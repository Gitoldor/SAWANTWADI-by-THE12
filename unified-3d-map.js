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
  const placeMarkers = new Map();
  let placeMarkerMap = null;
  let vehicleMarker = null;
  let vehicleMarkerMap = null;
  let vehicleMarkerId = null;
  let highlightedBuildings = [];

  const markerStyle = document.createElement('style');
  markerStyle.textContent = `
    .sho1re1-gl-place-marker{width:44px;min-height:48px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;pointer-events:auto;filter:drop-shadow(0 3px 5px rgba(0,0,0,.28));transform-origin:50% 100%}
    .sho1re1-gl-place-marker svg{width:34px;height:38px;display:block}
    .sho1re1-gl-place-marker span{max-width:112px;padding:3px 6px;border-radius:7px;background:rgba(255,255,255,.94);color:#111;font:700 9px/1.2 Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sho1re1-gl-place-marker.is-active{transform:translateY(-3px) scale(1.12)}
    .sho1re1-gl-media-marker{width:54px;height:54px;border:2px solid #fff;border-radius:15px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.28);pointer-events:auto;background:#222}
    .sho1re1-gl-media-marker .custom-marker{width:100%;height:100%;border-radius:12px;overflow:hidden}
    .sho1re1-gl-media-marker img{width:100%;height:100%;display:block;object-fit:cover}
    .sho1re1-gl-media-marker.is-active{transform:scale(1.12);border-color:#111}
    .sho1re1-gl-vehicle-marker{width:44px;height:58px;display:grid;place-items:center;pointer-events:none;filter:drop-shadow(0 5px 7px rgba(0,0,0,.45))}
  `;
  document.head.appendChild(markerStyle);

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
              'case', ['boolean', ['feature-state', 'sho1re1Place'], false], '#d6a85f',
              ['interpolate', ['linear'], ['to-number', ['get', 'height'], 0],
              0, '#d8e4e8', 18, '#9db6bf', 60, '#647f8d', 150, '#405967'
              ]
            ],
            'fill-extrusion-height': ['to-number', ['get', 'height'], 0],
            'fill-extrusion-base': ['to-number', ['coalesce', ['get', 'min_height'], 0]],
            'fill-extrusion-opacity': 0.94
          }
        }, before);
      }
      map.once('idle', () => { if (active && map === maplibreMap) highlightPlaceBuildings(map); });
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



  function safeImageUrl(value) {
    try {
      const url = new URL(String(value || ''), document.baseURI);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch (_) { return ''; }
  }

  function clearPlaceMarkers() {
    placeMarkers.forEach(record => { try { record.marker.remove(); } catch (_) {} });
    placeMarkers.clear();
    placeMarkerMap = null;
  }

  function updateMarkerSelection() {
    placeMarkers.forEach(record => {
      const id = String(record.item.id ?? record.item.link ?? record.item.title ?? record.index);
      record.element.classList.toggle('is-active', id === state.selectedPlaceId);
    });
  }

  function renderPlaceMarkers(map) {
    if (!map || map._removed || !window.maplibregl) return false;
    if (placeMarkerMap !== map) clearPlaceMarkers();
    else clearPlaceMarkers();
    placeMarkerMap = map;

    state.places.forEach((item, index) => {
      if (!item) return;
      const lat = Number(item.lat), lng = Number(item.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
      const isMedia = !!item.contentKind;
      const element = document.createElement('div');
      const id = String(item.id ?? item.link ?? item.title ?? index);
      if (isMedia) {
        element.className = 'sho1re1-gl-media-marker';
        const inner = document.createElement('div');
        inner.className = 'custom-marker ' + (item.contentKind === 'reel' ? 'media-reel' : item.contentKind === 'long_form' ? 'media-video' : 'media-post');
        const imageUrl = safeImageUrl(item.image);
        if (imageUrl) {
          const img = document.createElement('img');
          img.src = imageUrl;
          img.alt = String(item.title || '');
          img.loading = 'lazy';
          img.decoding = 'async';
          img.fetchPriority = 'low';
          inner.appendChild(img);
        }
        element.appendChild(inner);
      } else {
        element.className = 'sho1re1-gl-place-marker';
        const icon = document.createElement('div');
        icon.innerHTML = '<svg viewBox="0 0 40 46" aria-hidden="true"><path d="M20 2 36 11 20 20 4 11Z" fill="#e9f0f3" stroke="#20272d" stroke-width="1.4"/><path d="M4 11 20 20V43L4 34Z" fill="#9fb2bc" stroke="#20272d" stroke-width="1.4"/><path d="M20 20 36 11V34L20 43Z" fill="#536c78" stroke="#20272d" stroke-width="1.4"/><path d="M13 24v8m14-8v8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
        const label = document.createElement('span');
        label.textContent = String(item.title || item.subtype || item.type || 'Place');
        element.append(icon, label);
      }
      element.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        window.dispatchEvent(new CustomEvent('sho1re1:map-marker-select', { detail: { index, id, place: item } }));
      });
      if (isMedia) element.addEventListener('dblclick', event => {
        event.preventDefault();
        event.stopPropagation();
        window.dispatchEvent(new CustomEvent('sho1re1:map-marker-open', { detail: { index, place: item } }));
      });
      const marker = new window.maplibregl.Marker({
        element,
        anchor: isMedia ? 'center' : 'bottom',
        pitchAlignment: 'viewport',
        rotationAlignment: 'viewport'
      }).setLngLat([lng, lat]).addTo(map);
      placeMarkers.set(id + ':' + index, { marker, element, item, index });
    });
    updateMarkerSelection();
    if (active) highlightPlaceBuildings(map);
    return true;
  }

  function clearVehicleMarker() {
    if (vehicleMarker) {
      try { vehicleMarker.remove(); } catch (_) {}
    }
    vehicleMarker = null;
    vehicleMarkerMap = null;
    vehicleMarkerId = null;
  }

  function renderVehicleMarker(map) {
    if (!map || map._removed || !window.maplibregl || !state.vehicle) {
      if (!state.vehicle) clearVehicleMarker();
      return false;
    }
    const vehicle = state.vehicle;
    if (vehicleMarkerMap !== map) clearVehicleMarker();
    if (!vehicleMarker) {
      const element = document.createElement('div');
      element.className = 'sho1re1-gl-vehicle-marker';
      vehicleMarker = new window.maplibregl.Marker({
        element,
        anchor: 'center',
        pitchAlignment: 'map',
        rotationAlignment: 'map'
      }).setLngLat([vehicle.lng, vehicle.lat]).addTo(map);
      vehicleMarkerMap = map;
    }
    const element = vehicleMarker.getElement();
    if (vehicleMarkerId !== vehicle.id || element.dataset.iconHtml !== (vehicle.html || '')) {
      element.innerHTML = vehicle.html || '<div style="width:28px;height:42px;border-radius:9px;background:#078cff;border:2px solid #fff"></div>';
      element.dataset.iconHtml = vehicle.html || '';
      vehicleMarkerId = vehicle.id;
    }
    vehicleMarker.setLngLat([vehicle.lng, vehicle.lat]);
    return true;
  }

  function highlightPlaceBuildings(map) {
    if (!map || map._removed || !map.getLayer(BUILDING_LAYER) || !state.buildingPlaces.length) return false;
    highlightedBuildings.forEach(target => {
      try { map.removeFeatureState(target, 'sho1re1Place'); } catch (_) {}
    });
    highlightedBuildings = [];
    state.buildingPlaces.forEach(place => {
      const lat = Number(place.lat), lng = Number(place.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      try {
        const features = map.queryRenderedFeatures(map.project([lng, lat]), { layers: [BUILDING_LAYER] });
        const feature = features && features[0];
        if (!feature) return;
        const id = feature.id ?? feature.properties?.id ?? feature.properties?.osm_id;
        if (id === undefined || id === null) return;
        const target = { source: BUILDING_SOURCE, sourceLayer: 'buildings', id };
        map.setFeatureState(target, { sho1re1Place: true });
        highlightedBuildings.push(target);
      } catch (_) {}
    });
    return highlightedBuildings.length > 0;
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
    renderPlaceMarkers(map);
    renderVehicleMarker(map);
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


  function setBasemapIndex(index) {
    const value = Number(index);
    const next = ((Number.isFinite(value) ? Math.trunc(value) : 0) % 3 + 3) % 3;
    state.basemapIndex = next;
    const map = maplibreMap || getRoadMap();
    const roadMap = window.Sho1re1RoadMap;
    if (!map || map._removed || !roadMap || typeof roadMap.getStyleForIndex !== 'function') return next;
    const style = roadMap.getStyleForIndex(next);
    if (!style) return next;
    map.setStyle(style, { diff: false });
    map.once('style.load', () => {
      if (map._removed || (maplibreMap && map !== maplibreMap)) return;
      if (active) {
        addTerrain(map);
        addBuildings(map);
        addRoadNetwork(map);
      }
      renderPlaceMarkers(map);
      renderVehicleMarker(map);
      if (typeof roadMap.syncLeafletLayers === 'function') roadMap.syncLeafletLayers();
    });
    return next;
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
    updateMarkerSelection();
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
    const map = maplibreMap || getRoadMap();
    if (map && !map._removed) renderPlaceMarkers(map);
    window.dispatchEvent(new CustomEvent('sho1re1:map-data-change', { detail: {
      places: state.places.length, buildingPlaces: state.buildingPlaces.length, mediaPlaces: state.mediaPlaces.length
    }}));
  }

  function syncVehicle(snapshot) {
    if (!snapshot || !Number.isFinite(Number(snapshot.lat)) || !Number.isFinite(Number(snapshot.lng))) {
      state.vehicle = null;
      return false;
    }
    state.vehicle = { lat: Number(snapshot.lat), lng: Number(snapshot.lng), heading: Number(snapshot.heading) || 0, id: String(snapshot.id || 'vehicle'), html: String(snapshot.html || '') };
    const map = maplibreMap || getRoadMap();
    if (map && !map._removed) renderVehicleMarker(map);
    return true;
  }

  window.Sho1re1UnifiedMap = {
    toggle, enable, disable, syncPlaces, syncRoadNetwork, syncVehicle, setActiveIndex, setBasemapIndex,
    get active() { return active; },
    get maplibre() { return maplibreMap; },
    state
  };

  window.addEventListener('sho1re1:native-map-ready', () => {
    const map = getRoadMap();
    if (map) { renderPlaceMarkers(map); renderVehicleMarker(map); }
  });
  window.addEventListener('sho1re1:map-selection-change', updateMarkerSelection);
  window.addEventListener('sho1re1:drive-stop', () => {
    if (active) disable();
    clearPlaceMarkers();
    clearVehicleMarker();
    state.vehicle = null;
  });
})();