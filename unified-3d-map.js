/* 3D presentation for the existing MAX Drive MapLibre-in-Leaflet layer.
   It deliberately creates no second map, canvas, marker set, or data store. */
(() => {
  'use strict';
  if (window.Sho1re1UnifiedMap) return;

  const BUILDINGS_URL = 'pmtiles://https://huggingface.co/buckets/alreadyopen/world-buildings/resolve/v/2026-09-23.1/r013.pmtiles';
  const TERRAIN_URL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
  const BUILDING_SOURCE = 'sho1re1-drive-buildings';
  const BUILDING_LAYER = 'sho1re1-drive-buildings-3d';
  const TERRAIN_SOURCE = 'sho1re1-drive-terrain';
  const ROAD_SOURCE = 'sho1re1-drive-road-network';
  const ROAD_LAYERS = ['sho1re1-drive-road-casing', 'sho1re1-drive-road-asphalt', 'sho1re1-drive-road-markings'];
  let active = false;
  let maplibreMap = null;
  let pmtilesReady = null;

  const state = window.Sho1re1MapState = {
    mode: '2d',
    selectedPlaceId: null,
    places: [],
    basemapIndex: 0,
    camera: { pitch: 42, bearing: 0 },
    terrain: true,
    buildings: true,
    roadNetwork: null,
    buildingPlaces: [],
    mediaPlaces: [],
    selectedPlace: null,
    vehicle: null
  };

  function driveIsActive() {
    const drive = window.Sho1re1Drive;
    return !!(drive && typeof drive.isActive === 'function' && drive.isActive());
  }

  function getRoadMap() {
    const roadMap = window.Sho1re1RoadMap;
    if (!roadMap || typeof roadMap.getMaplibreMap !== 'function' ||
        (typeof roadMap.isEnabled === 'function' && !roadMap.isEnabled())) return null;
    const instance = roadMap.getMaplibreMap();
    return instance && !instance._removed ? instance : null;
  }

  function loadPmtiles() {
    if (window.pmtiles) return Promise.resolve(true);
    if (pmtilesReady) return pmtilesReady;
    pmtilesReady = new Promise((resolve, reject) => {
      const src = 'https://unpkg.com/pmtiles@4.3.0/dist/pmtiles.js';
      let script = document.querySelector('script[data-sho-drive-pmtiles]');
      if (script) {
        if (window.pmtiles) return resolve(true);
        script.addEventListener('load', () => resolve(!!window.pmtiles), { once: true });
        script.addEventListener('error', () => reject(new Error('PMTiles library failed to load')), { once: true });
        return;
      }
      script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.shoDrivePmtiles = '1';
      script.onload = () => resolve(!!window.pmtiles);
      script.onerror = () => reject(new Error('PMTiles library failed to load'));
      document.head.appendChild(script);
    }).then(ready => {
      if (!ready || !window.pmtiles) throw new Error('PMTiles library unavailable');
      if (!window.__shoDrivePmtilesProtocol) {
        const protocol = new window.pmtiles.Protocol();
        window.maplibregl.addProtocol('pmtiles', protocol.tile);
        window.__shoDrivePmtilesProtocol = protocol;
      }
      return true;
    }).catch(error => {
      pmtilesReady = null;
      throw error;
    });
    return pmtilesReady;
  }

  function waitForStyle(map) {
    if (map.isStyleLoaded && map.isStyleLoaded()) return Promise.resolve();
    return new Promise(resolve => {
      const done = () => resolve();
      map.once('load', done);
      map.once('idle', done);
      setTimeout(done, 5000);
    });
  }

  async function addBuildings(map) {
    try {
      await loadPmtiles();
      if (!active || map !== maplibreMap || map._removed) return;
      await waitForStyle(map);
      if (!map.getSource(BUILDING_SOURCE)) {
        map.addSource(BUILDING_SOURCE, {
          type: 'vector',
          url: BUILDINGS_URL,
          attribution: 'Building heights © Overture Maps'
        });
      }
      if (!map.getLayer(BUILDING_LAYER)) {
        const style = map.getStyle();
        const before = (style.layers || []).find(layer => layer.type === 'symbol')?.id;
        map.addLayer({
          id: BUILDING_LAYER,
          type: 'fill-extrusion',
          source: BUILDING_SOURCE,
          'source-layer': 'buildings',
          minzoom: 13,
          filter: ['>', ['to-number', ['get', 'height'], 0], 0],
          paint: {
            'fill-extrusion-color': [
              'interpolate', ['linear'], ['to-number', ['get', 'height'], 0],
              0, '#d8e4e8', 18, '#9db6bf', 60, '#647f8d', 150, '#405967'
            ],
            'fill-extrusion-height': ['to-number', ['get', 'height'], 0],
            'fill-extrusion-base': ['to-number', ['coalesce', ['get', 'min_height'], 0]],
            'fill-extrusion-opacity': 0.94
          }
        }, before);
      }
    } catch (error) {
      console.warn('3D building data unavailable; keeping the Drive map visible:', error);
    }
  }

  function addTerrain(map) {
    try {
      if (!map.getSource(TERRAIN_SOURCE)) {
        map.addSource(TERRAIN_SOURCE, {
          type: 'raster-dem',
          tiles: [TERRAIN_URL],
          tileSize: 256,
          encoding: 'terrarium',
          maxzoom: 15
        });
      }
      map.setTerrain({ source: TERRAIN_SOURCE, exaggeration: 1.1 });
      if (!map.getLayer('sho1re1-drive-terrain-shade')) {
        map.addLayer({
          id: 'sho1re1-drive-terrain-shade',
          type: 'hillshade',
          source: TERRAIN_SOURCE,
          paint: { 'hillshade-exaggeration': 0.22 }
        });
      }
    } catch (error) {
      console.warn('3D terrain unavailable; keeping the Drive map visible:', error);
    }
  }


  function addRoadNetwork(map) {
    const data = state.roadNetwork;
    if (!data || !Array.isArray(data.features) || !data.features.length) return false;
    try {
      if (!map.getSource(ROAD_SOURCE)) map.addSource(ROAD_SOURCE, { type: 'geojson', data, lineMetrics: false });
      else map.getSource(ROAD_SOURCE).setData(data);
      const firstSymbol = (map.getStyle().layers || []).find(layer => layer.type === 'symbol')?.id;
      if (!map.getLayer(ROAD_LAYERS[0])) map.addLayer({
        id: ROAD_LAYERS[0], type: 'line', source: ROAD_SOURCE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#15191e',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 15, 3.4, 18, 9],
          'line-opacity': 0.98
        }
      }, firstSymbol);
      if (!map.getLayer(ROAD_LAYERS[1])) map.addLayer({
        id: ROAD_LAYERS[1], type: 'line', source: ROAD_SOURCE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#343a40',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.9, 15, 2.6, 18, 7],
          'line-opacity': 1
        }
      }, firstSymbol);
      if (!map.getLayer(ROAD_LAYERS[2])) map.addLayer({
        id: ROAD_LAYERS[2], type: 'line', source: ROAD_SOURCE,
        filter: ['any', ['==', ['get', 'lane_markings'], 'yes'], ['>', ['to-number', ['get', 'lanes'], 1], 1], ['==', ['get', 'lane_markings'], 'unknown']],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': '#f4f4f0',
          'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.35, 17, 0.85, 19, 1.15],
          'line-dasharray': [1.6, 1.8],
          'line-opacity': 0.9
        }
      }, firstSymbol);
      return true;
    } catch (error) {
      console.warn('3D road surface rendering unavailable:', error);
      return false;
    }
  }

  function remove3DLayers(map) {
    if (!map || map._removed) return;
    try { if (map.getTerrain && map.getTerrain()) map.setTerrain(null); } catch (_) {}
    ['sho1re1-drive-terrain-shade', BUILDING_LAYER, ...ROAD_LAYERS].forEach(id => {
      try { if (map.getLayer(id)) map.removeLayer(id); } catch (_) {}
    });
    [TERRAIN_SOURCE, BUILDING_SOURCE, ROAD_SOURCE].forEach(id => {
      try { if (map.getSource(id)) map.removeSource(id); } catch (_) {}
    });
  }

  async function enable() {
    if (!driveIsActive()) return false;
    const map = getRoadMap();
    if (!map) return false;
    maplibreMap = map;
    await waitForStyle(map);
    if (!driveIsActive() || map._removed) return false;
    active = true;
    state.mode = '3d';
    state.camera = { pitch: 62, bearing: map.getBearing() };
    // Pitch the existing Drive map. The map and all Leaflet markers remain shared.
    try {
      map.easeTo({ pitch: 62, duration: 420, essential: true });
    } catch (_) {
      try { map.setPitch(62); } catch (_) {}
    }
    addTerrain(map);
    addBuildings(map);
    addRoadNetwork(map);
    window.dispatchEvent(new CustomEvent('sho1re1:3dmap-enabled'));
    return true;
  }

  function disable() {
    const map = maplibreMap || getRoadMap();
    active = false;
    state.mode = '2d';
    if (map && !map._removed) {
      remove3DLayers(map);
      try { map.easeTo({ pitch: 42, duration: 320, essential: true }); }
      catch (_) { try { map.setPitch(42); } catch (_) {} }
      state.camera = { pitch: 42, bearing: map.getBearing() };
    }
    maplibreMap = null;
    window.dispatchEvent(new CustomEvent('sho1re1:3dmap-disabled'));
    return true;
  }

  function toggle() {
    if (!driveIsActive()) return Promise.resolve(false);
    return Promise.resolve(active ? disable() : enable());
  }

  function syncRoadNetwork(data) {
    state.roadNetwork = data && data.type === 'FeatureCollection' ? data : null;
    const map = maplibreMap || getRoadMap();
    if (active && map && !map._removed) addRoadNetwork(map);
    return !!state.roadNetwork;
  }

  function setActiveIndex(index) {
    const place = state.places[Number(index)];
    state.selectedPlace = place || null;
    state.selectedPlaceId = place ? String(place.id ?? place.link ?? place.title ?? index) : null;
    window.dispatchEvent(new CustomEvent('sho1re1:map-selection-change', { detail: { id: state.selectedPlaceId, place: state.selectedPlace } }));
  }

  function syncPlaces(items) {
    state.places = Array.isArray(items) ? items.slice() : [];
    // Keep media records in their own channel. Only real place records are
    // candidates for matching to building footprints in the 3D renderer.
    state.mediaPlaces = state.places.filter(item => !!(item && item.contentKind));
    state.buildingPlaces = state.places.filter(item => {
      if (!item || item.contentKind) return false;
      const lat = Number(item.lat), lng = Number(item.lng);
      return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    });
    window.dispatchEvent(new CustomEvent('sho1re1:map-data-change', { detail: {
      places: state.places.length, buildingPlaces: state.buildingPlaces.length, mediaPlaces: state.mediaPlaces.length
    }}));
  }

  function syncVehicle(snapshot) {
    if (!snapshot || !Number.isFinite(Number(snapshot.lat)) || !Number.isFinite(Number(snapshot.lng))) {
      state.vehicle = null;
      return false;
    }
    state.vehicle = { lat: Number(snapshot.lat), lng: Number(snapshot.lng), heading: Number(snapshot.heading) || 0, id: String(snapshot.id || 'vehicle') };
    return true;
  }

  window.Sho1re1UnifiedMap = {
    toggle, enable, disable, syncPlaces, syncRoadNetwork, syncVehicle, setActiveIndex,
    get active() { return active; },
    get maplibre() { return maplibreMap; },
    state
  };

  window.addEventListener('sho1re1:drive-stop', () => {
    if (active) disable();
  });
})();