/* One shared map controller: Leaflet remains the app's 2D engine and MapLibre
   becomes its 3D renderer. Camera, filters, selected place and place records are
   shared; the 3D view is not a separate page or a second data application. */
(() => {
  'use strict';
  if (window.Sho1re1UnifiedMap) return;

  const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
  const BUILDINGS_URL = 'pmtiles://https://huggingface.co/buckets/alreadyopen/world-buildings/resolve/v/2026-09-23.1/r013.pmtiles';
  const TERRAIN_URL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
  const state = window.Sho1re1MapState = {
    mode: '2d',
    camera: { lat: 15.9041, lng: 73.8219, zoom: 15, pitch: 0, bearing: 0 },
    selectedPlaceId: null,
    basemapIndex: 0,
    places: [],
    terrain: true,
    buildings: true
  };

  let leaflet = null, gl = null, host = null, toggling = null;
  let active = false, syncingLeaflet = false, originals = null, inputStates = null;
  let placesById = new Map(), markersByLayer = new Map(), suspendedBaseLayers = [];
  let protocolRegistered = false, cssReady = false, stateListenerInstalled = false;
  let layerAddHandler = null, layerRemoveHandler = null;

  function addCss() {
    if (cssReady) return;
    cssReady = true;
    const style = document.createElement('style');
    style.id = 'sho1re1-unified-3d-style';
    style.textContent = [
      '#map.sho1re1-3d-active .leaflet-pane,#map.sho1re1-3d-active .leaflet-control-container{visibility:hidden!important;}',
      '.sho1re1-3d-host{position:absolute;inset:0;z-index:800;overflow:hidden;background:#0b1118;}',
      '.sho1re1-3d-host .maplibregl-canvas{outline:0;}',
      '.sho1re1-3d-pin{width:80px;height:80px;display:grid;place-items:center;pointer-events:auto;}',
      '.sho1re1-3d-pin .custom-marker{width:80px;height:80px;}',
      '.sho1re1-3d-pin .custom-marker img{width:100%;height:100%;object-fit:cover;}',
      '.sho1re1-3d-pin.sho1re1-user-pin{width:52px;height:52px;}',
      '.sho1re1-3d-pin.sho1re1-user-pin>*{max-width:100%;max-height:100%;}'
    ].join('');
    document.head.appendChild(style);
  }

  function loadScript(src, test) {
    if (test()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let tag = document.querySelector('script[data-sho-unified-src="' + src + '"]');
      if (tag) {
        if (tag.dataset.loaded === '1' || test()) return resolve();
        tag.addEventListener('load', resolve, { once: true });
        tag.addEventListener('error', () => reject(new Error('Could not load map library')), { once: true });
        return;
      }
      tag = document.createElement('script');
      tag.src = src; tag.async = true; tag.dataset.shoUnifiedSrc = src;
      tag.onload = () => { tag.dataset.loaded = '1'; resolve(); };
      tag.onerror = () => reject(new Error('Could not load map library: ' + src));
      document.head.appendChild(tag);
    });
  }

  async function ensureLibraries() {
    addCss();
    await loadScript('https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js', () => !!window.maplibregl);
    await loadScript('https://unpkg.com/pmtiles@4.3.0/dist/pmtiles.js', () => !!window.pmtiles);
    if (!window.maplibregl || !window.pmtiles) throw new Error('3D map libraries are unavailable');
    if (!protocolRegistered) {
      const protocol = new window.pmtiles.Protocol();
      window.maplibregl.addProtocol('pmtiles', protocol.tile);
      protocolRegistered = true;
    }
    if (!document.querySelector('link[data-sho-unified-3d-css]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css';
      link.dataset.shoUnified3dCss = '1';
      document.head.appendChild(link);
    }
  }

  function cameraFromLeaflet(map) {
    const c = map.getCenter();
    return { lat: c.lat, lng: c.lng, zoom: map.getZoom(), pitch: 0, bearing: 0 };
  }
  function updateStateFromGL() {
    if (!gl) return;
    const c = gl.getCenter();
    state.camera = { lat: c.lat, lng: c.lng, zoom: gl.getZoom(), pitch: gl.getPitch(), bearing: gl.getBearing() };
  }
  function updateStateFromLeaflet() {
    if (!leaflet || active || syncingLeaflet) return;
    state.camera = cameraFromLeaflet(leaflet);
  }
  function toLngLat(value) {
    if (Array.isArray(value)) return [Number(value[1]), Number(value[0])];
    if (value && typeof value === 'object') return [Number(value.lng), Number(value.lat)];
    return null;
  }
  function durationMs(options, fallback) {
    const seconds = Number(options && options.duration);
    return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : fallback;
  }

  function patchLeafletCamera(map) {
    if (originals) return;
    originals = {};
    const names = ['getCenter','getZoom','getBounds','setView','panTo','flyTo','fitBounds','flyToBounds','setZoom','zoomIn','zoomOut','panBy','stop','invalidateSize'];
    names.forEach(name => { if (typeof map[name] === 'function') originals[name] = map[name].bind(map); });
    map.getCenter = function() {
      if (active && gl && window.L) { const c = gl.getCenter(); return window.L.latLng(c.lat, c.lng); }
      return originals.getCenter();
    };
    map.getZoom = function() { return active && gl ? gl.getZoom() : originals.getZoom(); };
    map.getBounds = function() {
      if (active && gl && window.L) {
        const b = gl.getBounds(), sw = b.getSouthWest(), ne = b.getNorthEast();
        return window.L.latLngBounds([sw.lat, sw.lng], [ne.lat, ne.lng]);
      }
      return originals.getBounds();
    };
    map.setView = function(center, zoom, options) {
      if (!active || !gl || syncingLeaflet) return originals.setView(center, zoom, options);
      const ll = toLngLat(center);
      if (ll && ll.every(Number.isFinite)) {
        const target = { center: ll, zoom: Number.isFinite(Number(zoom)) ? Number(zoom) : gl.getZoom() };
        if (options && options.animate) gl.easeTo({ ...target, duration: durationMs(options, 450) });
        else gl.jumpTo(target);
      }
      return map;
    };
    map.panTo = function(center, options) {
      if (!active || !gl || syncingLeaflet) return originals.panTo(center, options);
      const ll = toLngLat(center);
      if (ll && ll.every(Number.isFinite)) gl.easeTo({ center: ll, duration: durationMs(options, 350) });
      return map;
    };
    map.flyTo = function(center, zoom, options) {
      if (!active || !gl || syncingLeaflet) return originals.flyTo(center, zoom, options);
      const ll = toLngLat(center);
      if (ll && ll.every(Number.isFinite)) gl.flyTo({ center: ll, zoom: Number.isFinite(Number(zoom)) ? Number(zoom) : gl.getZoom(), duration: durationMs(options, 900), essential: true });
      return map;
    };
    map.fitBounds = function(bounds, options) {
      if (!active || !gl || syncingLeaflet) return originals.fitBounds(bounds, options);
      let sw, ne;
      if (bounds && typeof bounds.getSouthWest === 'function') { sw = bounds.getSouthWest(); ne = bounds.getNorthEast(); }
      else if (Array.isArray(bounds) && bounds.length >= 2) {
        sw = { lat: Number(bounds[0][0]), lng: Number(bounds[0][1]) };
        ne = { lat: Number(bounds[1][0]), lng: Number(bounds[1][1]) };
      }
      if (sw && ne) gl.fitBounds([[sw.lng, sw.lat], [ne.lng, ne.lat]], {
        padding: options && options.padding ? options.padding : 40,
        maxZoom: options && options.maxZoom,
        duration: options && options.animate === false ? 0 : durationMs(options, 650)
      });
      return map;
    };
    map.flyToBounds = function(bounds, options) {
      if (!active || !gl || syncingLeaflet) {
        if (originals.flyToBounds) return originals.flyToBounds(bounds, options);
        return originals.fitBounds(bounds, options);
      }
      return map.fitBounds(bounds, options);
    };
    map.setZoom = function(zoom, options) {
      if (!active || !gl || syncingLeaflet) return originals.setZoom(zoom, options);
      gl.easeTo({ zoom: Number(zoom), duration: durationMs(options, 350) });
      return map;
    };
    map.zoomIn = function(delta, options) { return map.setZoom(map.getZoom() + (Number(delta) || 1), options); };
    map.zoomOut = function(delta, options) { return map.setZoom(map.getZoom() - (Number(delta) || 1), options); };
    map.panBy = function(offset, options) {
      if (!active || !gl || syncingLeaflet) return originals.panBy(offset, options);
      gl.panBy([Number(offset.x) || 0, Number(offset.y) || 0], { duration: durationMs(options, 250) });
      return map;
    };
    map.stop = function() {
      if (active && gl && !syncingLeaflet) { gl.stop(); return map; }
      return originals.stop();
    };
    map.invalidateSize = function(options) {
      const result = originals.invalidateSize(options);
      if (gl) gl.resize();
      return result;
    };
  }

  function setLeafletInteractions(enabled) {
    if (!leaflet) return;
    const names = ['dragging','touchZoom','scrollWheelZoom','doubleClickZoom','boxZoom','keyboard'];
    if (enabled) {
      names.forEach(name => {
        if (inputStates && inputStates[name] && leaflet[name] && leaflet[name].enable) leaflet[name].enable();
      });
      inputStates = null;
    } else {
      inputStates = {};
      names.forEach(name => {
        const handler = leaflet[name];
        inputStates[name] = !!(handler && handler.enabled && handler.enabled());
        if (handler && handler.disable) handler.disable();
      });
    }
  }

  function safeImage(value) {
    try {
      const url = new URL(String(value || ''), document.baseURI);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch (_) { return ''; }
  }

  function makePlaceMarker(place, index) {
    const outer = document.createElement('div');
    outer.className = 'sho1re1-3d-pin';
    const inner = document.createElement('div');
    inner.className = 'custom-marker';
    const imageUrl = safeImage(place.image);
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl; image.loading = 'lazy'; image.decoding = 'async'; image.alt = '';
      inner.appendChild(image);
    }
    outer.appendChild(inner);
    outer.addEventListener('click', event => {
      event.stopPropagation();
      state.selectedPlaceId = String(place.id ?? place.link ?? place.title ?? index);
      if (typeof setActive === 'function') setActive(index);
    });
    outer.addEventListener('dblclick', event => {
      if (!place.contentKind) return;
      event.preventDefault(); event.stopPropagation();
      if (typeof openPlaceLink === 'function') openPlaceLink(place);
    });
    return outer;
  }

  function setActiveIndexById(id) {
    for (const [key, record] of placesById) {
      const inner = record.element.querySelector('.custom-marker');
      if (inner) inner.classList.toggle('active', id != null && key === String(id));
    }
  }
  function setActiveIndex(index) {
    const place = state.places[index];
    state.selectedPlaceId = place ? String(place.id ?? place.link ?? place.title ?? index) : null;
    setActiveIndexById(state.selectedPlaceId);
  }

  function syncPlaces(items) {
    state.places = Array.isArray(items) ? items.slice() : [];
    if (!gl || !active) return;
    const incoming = new Map();
    state.places.forEach((place, index) => {
      const lat = Number(place && (place.lat ?? place.latitude));
      const lng = Number(place && (place.lng ?? place.longitude));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
      const id = String(place.id ?? place.link ?? place.title ?? index);
      incoming.set(id, { place, index, lat, lng });
    });
    for (const [id, record] of placesById) {
      if (!incoming.has(id)) { record.marker.remove(); placesById.delete(id); }
    }
    for (const [id, item] of incoming) {
      let record = placesById.get(id);
      if (!record) {
        const element = makePlaceMarker(item.place, item.index);
        const marker = new window.maplibregl.Marker({ element, anchor: 'center' })
          .setLngLat([item.lng, item.lat]).addTo(gl);
        record = { marker, element, place: item.place, index: item.index };
        placesById.set(id, record);
      } else {
        record.place = item.place; record.index = item.index;
        record.marker.setLngLat([item.lng, item.lat]);
      }
    }
    setActiveIndexById(state.selectedPlaceId);
  }

  function add3DLayers(map) {
    try {
      const style = map.getStyle();
      const before = (style.layers || []).find(layer => layer.type === 'symbol')?.id;
      map.addSource('sho1re1-global-height-buildings', {
        type: 'vector', url: BUILDINGS_URL,
        attribution: 'Building heights: Overture Maps / Milleleaf'
      });
      map.addLayer({
        id: 'sho1re1-global-height-buildings', type: 'fill-extrusion',
        source: 'sho1re1-global-height-buildings', 'source-layer': 'buildings',
        minzoom: 13,
        filter: ['>', ['to-number', ['get', 'height'], 0], 0],
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['to-number', ['get', 'height'], 0], 0, '#d8e4e8', 18, '#9db6bf', 60, '#647f8d', 150, '#405967'],
          'fill-extrusion-height': ['to-number', ['get', 'height'], 0],
          'fill-extrusion-base': ['to-number', ['coalesce', ['get', 'min_height'], 0]],
          'fill-extrusion-opacity': 0.94
        }
      }, before);
    } catch (error) { console.warn('3D building layer unavailable:', error); }
    try {
      map.addSource('sho1re1-terrain-dem', {
        type: 'raster-dem', tiles: [TERRAIN_URL], tileSize: 256,
        encoding: 'terrarium', maxzoom: 15
      });
      map.addLayer({
        id: 'sho1re1-terrain-shade', type: 'hillshade',
        source: 'sho1re1-terrain-dem',
        paint: { 'hillshade-exaggeration': 0.28 }
      });
      map.setTerrain({ source: 'sho1re1-terrain-dem', exaggeration: 1.15 });
      map.setFog({ range: [1, 10], color: '#d8e5eb', 'horizon-blend': 0.12 });
    } catch (error) { console.warn('3D terrain layer unavailable:', error); }
  }

  function mirrorLeafletMarker(layer) {
    if (!active || !gl || !window.L || !(layer instanceof window.L.Marker) || markersByLayer.has(layer)) return;
    const position = layer.getLatLng();
    if (!position || !Number.isFinite(position.lat) || !Number.isFinite(position.lng)) return;
    const source = layer.getElement && layer.getElement();
    if (!source) return;
    const originalInner = source.querySelector('.custom-marker');
    const element = document.createElement('div');
    element.className = 'sho1re1-3d-pin sho1re1-user-pin';
    const clone = (originalInner || source).cloneNode(true);
    clone.classList.remove('leaflet-marker-icon');
    clone.style.position = 'relative'; clone.style.left = 'auto'; clone.style.top = 'auto'; clone.style.transform = '';
    element.appendChild(clone);
    const marker = new window.maplibregl.Marker({ element, anchor: 'center' })
      .setLngLat([position.lng, position.lat]).addTo(gl);
    element.addEventListener('click', event => {
      event.stopPropagation();
      layer.fire('click', { latlng: layer.getLatLng(), originalEvent: event });
    });
    const update = () => {
      const p = layer.getLatLng();
      marker.setLngLat([p.lng, p.lat]);
    };
    layer.on('move', update);
    markersByLayer.set(layer, { marker, update });
  }
  function removeMirroredLayer(layer) {
    const record = markersByLayer.get(layer);
    if (!record) return;
    if (layer.off) layer.off('move', record.update);
    record.marker.remove();
    markersByLayer.delete(layer);
  }
  function mirrorExistingLeafletMarkers() {
    if (leaflet && gl) leaflet.eachLayer(layer => mirrorLeafletMarker(layer));
  }
  function suspendLeafletBasemap() {
    if (!leaflet || !window.L) return;
    suspendedBaseLayers = [];
    leaflet.eachLayer(layer => {
      if (layer instanceof window.L.TileLayer || typeof layer.getMaplibreMap === 'function') {
        suspendedBaseLayers.push(layer);
        leaflet.removeLayer(layer);
      }
    });
  }

  function restoreLeafletBasemap() {
    if (!leaflet) return;
    let selected = null;
    try {
      if (typeof modes !== 'undefined' && Array.isArray(modes) &&
          typeof currentMode !== 'undefined' && modes[currentMode]) selected = modes[currentMode];
    } catch (_) {}
    suspendedBaseLayers.forEach(layer => {
      const isRasterBase = layer instanceof window.L.TileLayer;
      if (isRasterBase && selected && layer !== selected) return;
      if (!leaflet.hasLayer(layer)) layer.addTo(leaflet);
    });
    if (selected && !leaflet.hasLayer(selected)) selected.addTo(leaflet);
    suspendedBaseLayers = [];
  }

  function syncLeafletFromGL() {
    if (!leaflet || !gl || !originals || !originals.setView) return;
    const c = gl.getCenter();
    syncingLeaflet = true;
    originals.setView([c.lat, c.lng], gl.getZoom(), { animate: false });
    syncingLeaflet = false;
    updateStateFromGL();
  }

  function installCameraBridge() {
    patchLeafletCamera(leaflet);
    gl.on('move', () => { updateStateFromGL(); leaflet.fire('move'); });
    gl.on('moveend', () => { syncLeafletFromGL(); leaflet.fire('moveend'); });
    layerAddHandler = event => mirrorLeafletMarker(event.layer);
    layerRemoveHandler = event => removeMirroredLayer(event.layer);
    leaflet.on('layeradd', layerAddHandler);
    leaflet.on('layerremove', layerRemoveHandler);
  }
  function removeCameraBridge() {
    if (!leaflet || !originals) return;
    if (layerAddHandler) leaflet.off('layeradd', layerAddHandler);
    if (layerRemoveHandler) leaflet.off('layerremove', layerRemoveHandler);
    Object.keys(originals).forEach(name => { leaflet[name] = originals[name]; });
    originals = null; layerAddHandler = null; layerRemoveHandler = null;
  }

  async function enable(map, items) {
    if (active) { syncPlaces(items || state.places); return true; }
    if (toggling) return toggling;
    toggling = (async () => {
      leaflet = map;
      if (!leaflet || !window.L) throw new Error('The main map is not ready');
      await ensureLibraries();
      const camera = cameraFromLeaflet(leaflet);
      const saved3D = state.last3DCamera || { pitch: 58, bearing: -18 };
      if (!stateListenerInstalled) {
        leaflet.on('moveend zoomend', updateStateFromLeaflet);
        stateListenerInstalled = true;
      }
      try { if (typeof currentMode !== 'undefined') state.basemapIndex = currentMode; } catch (_) {}
      host = document.createElement('div');
      host.className = 'sho1re1-3d-host';
      host.id = 'sho1re1-3d-map';
      leaflet.getContainer().appendChild(host);
      try {
        gl = new window.maplibregl.Map({
          container: host, style: STYLE_URL,
          center: [camera.lng, camera.lat], zoom: camera.zoom,
          pitch: saved3D.pitch, bearing: saved3D.bearing, maxPitch: 82,
          antialias: true, attributionControl: true,
          renderWorldCopies: true, fadeDuration: 0,
          refreshExpiredTiles: false, maxTileCacheSize: 128
        });
      } catch (error) {
        host.remove(); host = null; gl = null;
        throw error;
      }
      active = true;
      state.mode = '3d';
      state.camera = { ...camera, pitch: saved3D.pitch, bearing: saved3D.bearing };
      leaflet.getContainer().classList.add('sho1re1-3d-active');
      suspendLeafletBasemap();
      setLeafletInteractions(false);
      installCameraBridge();
      gl.once('load', () => {
        add3DLayers(gl);
        syncPlaces(items || state.places);
        mirrorExistingLeafletMarkers();
        updateStateFromGL();
      });
      gl.on('error', event => {
        if (event && event.error) console.warn('3D map resource:', event.error.message || event.error);
      });
      requestAnimationFrame(() => { if (gl) gl.resize(); });
      return true;
    })().catch(error => {
      console.error('Could not enter 3D map mode:', error);
      if (gl) { try { gl.remove(); } catch (_) {} }
      gl = null; active = false;
      if (host) host.remove();
      host = null;
      if (leaflet) {
        removeCameraBridge();
        leaflet.getContainer().classList.remove('sho1re1-3d-active');
        setLeafletInteractions(true);
        restoreLeafletBasemap();
        if (leaflet.invalidateSize) leaflet.invalidateSize({ pan: false });
      }
      state.mode = '2d';
      return false;
    }).finally(() => { toggling = null; });
    return toggling;
  }

  function disable() {
    if (!active || !gl) return false;
    updateStateFromGL();
    const c = gl.getCenter(), zoom = gl.getZoom();
    const pitch = gl.getPitch(), bearing = gl.getBearing();
    syncingLeaflet = true;
    if (originals && originals.setView) originals.setView([c.lat, c.lng], zoom, { animate: false });
    syncingLeaflet = false;
    for (const layer of Array.from(markersByLayer.keys())) removeMirroredLayer(layer);
    gl.remove(); gl = null; active = false;
    placesById.forEach(record => record.marker.remove());
    placesById.clear();
    if (host) host.remove();
    host = null;
    removeCameraBridge();
    leaflet.getContainer().classList.remove('sho1re1-3d-active');
    setLeafletInteractions(true);
    restoreLeafletBasemap();
    leaflet.invalidateSize({ pan: false });
    state.mode = '2d';
    state.camera = { lat: c.lat, lng: c.lng, zoom, pitch: 0, bearing: 0 };
    state.last3DCamera = { pitch, bearing };
    return true;
  }

  window.Sho1re1UnifiedMap = {
    toggle: (map, items) => active ? Promise.resolve(disable()) : enable(map, items),
    enable, disable,
    syncPlaces,
    setActiveIndex,
    setBasemapIndex(index) { state.basemapIndex = Number(index) || 0; },
    get active() { return active; },
    get maplibre() { return gl; },
    state
  };
})();