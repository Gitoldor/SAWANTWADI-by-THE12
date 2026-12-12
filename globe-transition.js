/* Sho1re1 2D-to-globe transition.
   Leaflet remains the close-up map. MapLibre is loaded only when zooming
   far enough out, then takes over as a spherical world view. */
(() => {
  'use strict';
  if (window.__sho1re1GlobeTransitionLoaded) return;
  window.__sho1re1GlobeTransitionLoaded = true;

  const leaflet = window.Sho1re1LeafletMap;
  if (!leaflet || typeof leaflet.getCenter !== 'function') {
    console.warn('Sho1re1 globe: Leaflet map bridge was not available.');
    return;
  }

  const ENTER_AT = 4.5;
  const EXIT_AT = 4.45;
  const LEAFLET_TO_GLOBE_ZOOM = 1.4;
  const GLOBE_MIN_ZOOM = 0.2;
  const GLOBE_MAX_ZOOM = 18;
  const CDN = 'https://unpkg.com/maplibre-gl@6.22.0/dist/';

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = CDN + 'maplibre-gl.css';
  document.head.appendChild(css);

  const style = document.createElement('style');
  style.textContent =
    '#sho1re1-globe-stage{position:fixed;inset:0;z-index:2147483000;display:none;opacity:0;overflow:hidden;background:#020713;transition:opacity .48s cubic-bezier(.22,.78,.25,1);contain:layout paint style;}' +
    '#sho1re1-globe-canvas{position:absolute;inset:0;width:100%;height:100%;}' +
    '#sho1re1-globe-stage .maplibregl-ctrl-attrib{font:10px/1.3 system-ui,sans-serif;}' +
    'body.sho1re1-globe-active #map{visibility:hidden!important;}' +
    'body.sho1re1-globe-active .app-wrapper{visibility:hidden!important;}' +
    'body.sho1re1-globe-loading #sho1re1-globe-stage{display:block;}' +
    '@media(prefers-reduced-motion:reduce){#sho1re1-globe-stage{transition-duration:.01ms;}}';
  document.head.appendChild(style);

  const stage = document.createElement('div');
  stage.id = 'sho1re1-globe-stage';
  stage.setAttribute('aria-label', 'Interactive 3D Earth globe');
  const canvas = document.createElement('div');
  canvas.id = 'sho1re1-globe-canvas';
  stage.appendChild(canvas);
  document.body.appendChild(stage);

  let libraryPromise = null;
  let globe = null;
  let globeReady = false;
  let entering = false;
  let active = false;
  let cameraSync = false;
  let hideTimer = 0;
  let lastFeaturesKey = '';

  function loadMapLibre() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (libraryPromise) return libraryPromise;
    libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CDN + 'maplibre-gl.js';
      script.async = true;
      script.onload = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error('MapLibre did not initialize'));
      script.onerror = () => { libraryPromise = null; reject(new Error('MapLibre could not be loaded')); };
      document.head.appendChild(script);
    });
    return libraryPromise;
  }

  function normalizedCenter(center) {
    let lng = Number(center.lng);
    while (lng > 180) lng -= 360;
    while (lng < -180) lng += 360;
    return [lng, Math.max(-85.0511, Math.min(85.0511, Number(center.lat)))];
  }

  function getPlaceFeatures() {
    const places = Array.isArray(window.Sho1re1VisiblePlaces)
      ? window.Sho1re1VisiblePlaces
      : (Array.isArray(window.Sho1re1Places) ? window.Sho1re1Places : []);
    const community = Array.isArray(window.Sho1re1LocalMarkers) ? window.Sho1re1LocalMarkers : [];
    const features = [];
    const seen = new Set();
    places.concat(community).forEach((place, index) => {
      if (!place) return;
      const lat = Number(place.lat);
      const lng = Number(place.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 540) return;
      const id = String(place.id || place.link || place.title || index);
      if (seen.has(id)) return;
      seen.add(id);
      features.push({
        type: 'Feature',
        id: id,
        geometry: { type: 'Point', coordinates: [((lng + 180) % 360 + 360) % 360 - 180, lat] },
        properties: {
          title: String(place.title || place.name || 'Place').slice(0, 80),
          category: String(place.category || place.type || 'Place').slice(0, 48)
        }
      });
    });
    return { type: 'FeatureCollection', features: features };
  }

  function refreshPlaceFeatures() {
    if (!globe || !globeReady) return;
    const data = getPlaceFeatures();
    const key = data.features.map(f => f.id + ':' + f.geometry.coordinates.join(',')).join('|');
    if (key === lastFeaturesKey) return;
    lastFeaturesKey = key;
    const source = globe.getSource('sho1re1-places');
    if (source) source.setData(data);
  }

  function createGlobe(lib) {
    if (globe) return Promise.resolve(globe);
    globe = new lib.Map({
      container: canvas,
      attributionControl: true,
      logoPosition: 'bottom-left',
      center: normalizedCenter(leaflet.getCenter()),
      zoom: Math.max(GLOBE_MIN_ZOOM, leaflet.getZoom() - LEAFLET_TO_GLOBE_ZOOM),
      minZoom: GLOBE_MIN_ZOOM,
      maxZoom: GLOBE_MAX_ZOOM,
      maxPitch: 0,
      pitch: 0,
      dragRotate: true,
      touchZoomRotate: true,
      style: {
        version: 8,
        glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        projection: { type: 'globe' },
        sources: {
          imagery: {
            type: 'raster',
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            tileSize: 256,
            minzoom: 0,
            maxzoom: 18,
            attribution: 'Imagery © Esri'
          },
          'sho1re1-places': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] }
          }
        },
        layers: [
          { id: 'earth-background', type: 'background', paint: { 'background-color': '#020713' } },
          { id: 'earth-imagery', type: 'raster', source: 'imagery', paint: { 'raster-fade-duration': 180 } },
          {
            id: 'sho1re1-place-dots',
            type: 'circle',
            source: 'sho1re1-places',
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2.2, 5, 4.5, 10, 6],
              'circle-color': '#ffffff',
              'circle-stroke-color': '#111827',
              'circle-stroke-width': 1.5,
              'circle-opacity': 0.96
            }
          },
          {
            id: 'sho1re1-place-labels',
            type: 'symbol',
            source: 'sho1re1-places',
            minzoom: 3.2,
            layout: {
              'text-field': ['get', 'title'],
              'text-font': ['Open Sans Regular'],
              'text-size': 11,
              'text-offset': [0, 1.15],
              'text-anchor': 'top',
              'text-max-width': 9
            },
            paint: {
              'text-color': '#ffffff',
              'text-halo-color': 'rgba(0,0,0,.82)',
              'text-halo-width': 1.3
            }
          }
        ],
        sky: {
          'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0]
        },
        light: { anchor: 'map', position: [1.5, 90, 80] }
      }
    });

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Globe renderer timed out')), 18000);
      globe.once('load', () => {
        clearTimeout(timeout);
        globeReady = true;
        try {
          if (globe.touchZoomRotate && globe.touchZoomRotate.enableRotation) globe.touchZoomRotate.enableRotation();
          refreshPlaceFeatures();
        } catch (_) {}
        resolve(globe);
      });
      globe.once('error', event => {
        if (!globeReady) {
          clearTimeout(timeout);
          reject(event && event.error ? event.error : new Error('Globe renderer failed'));
        }
      });
      globe.on('zoomend', () => {
        if (!active || cameraSync) return;
        if (globe.getZoom() >= EXIT_AT) exitToFlatMap();
      });
    });
  }

  async function enterGlobe() {
    if (active || entering || document.body.classList.contains('sho-max-3d-experience') || document.body.classList.contains('sho1re1-driving')) return;
    entering = true;
    document.body.classList.add('sho1re1-globe-loading');
    stage.style.display = 'block';
    stage.style.opacity = '0';
    try {
      const lib = await loadMapLibre();
      await createGlobe(lib);
      if (leaflet.getZoom() > ENTER_AT + 0.35) {
        stage.style.display = 'none';
        document.body.classList.remove('sho1re1-globe-loading');
        entering = false;
        return;
      }
      cameraSync = true;
      globe.jumpTo({
        center: normalizedCenter(leaflet.getCenter()),
        zoom: Math.max(GLOBE_MIN_ZOOM, leaflet.getZoom() - LEAFLET_TO_GLOBE_ZOOM),
        bearing: 0,
        pitch: 0
      });
      globe.resize();
      refreshPlaceFeatures();
      active = true;
      requestAnimationFrame(() => {
        stage.style.opacity = '1';
        setTimeout(() => {
          cameraSync = false;
          if (active) document.body.classList.add('sho1re1-globe-active');
        }, 500);
      });
    } catch (error) {
      if (globe && !globeReady) {
        try { globe.remove(); } catch (_) {}
        globe = null;
      }
      stage.style.display = 'none';
      document.body.classList.remove('sho1re1-globe-loading', 'sho1re1-globe-active');
      console.warn('Sho1re1 globe unavailable; the normal map remains active.', error);
    } finally {
      entering = false;
    }
  }

  function exitToFlatMap() {
    if (!active || !globe) return;
    const center = globe.getCenter();
    const zoom = Math.max(ENTER_AT + 0.6, globe.getZoom() + LEAFLET_TO_GLOBE_ZOOM);
    cameraSync = true;
    leaflet.setView([center.lat, center.lng], zoom, { animate: false });
    active = false;
    stage.style.opacity = '0';
    document.body.classList.remove('sho1re1-globe-active', 'sho1re1-globe-loading');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!active) stage.style.display = 'none';
      cameraSync = false;
      leaflet.invalidateSize({ pan: false });
    }, 500);
  }

  function checkLeafletZoom() {
    if (active || entering) return;
    if (leaflet.getZoom() <= ENTER_AT) enterGlobe();
  }
  // Listen during the gesture as well as at its end so fast pinch/wheel zooms cannot miss the threshold.
  leaflet.on('zoom', checkLeafletZoom);
  leaflet.on('zoomend', checkLeafletZoom);
  // Also handle a map that was restored or initialized already at world zoom.
  requestAnimationFrame(checkLeafletZoom);

  window.addEventListener('Sho1re1DataLoaded', refreshPlaceFeatures);
  window.addEventListener('Sho1re1VisibilityChanged', refreshPlaceFeatures);
  window.addEventListener('resize', () => {
    if (globe && active) globe.resize();
  }, { passive: true });

  window.Sho1re1Globe = {
    enter: enterGlobe,
    exit: exitToFlatMap,
    isActive: () => active,
    getMap: () => globe
  };
})();