/* MAX Drive native MapLibre renderer.
   Leaflet remains the app state/interaction compatibility layer; only one
   map is visible. Native MapLibre owns the Drive camera so pitch/bearing work. */
(function (root) {
  "use strict";
  if (root.Sho1re1RoadMap) return;

  const SATELLITE_STYLE = {
    version: 8,
    sources: {
      imagery: {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagery © Esri"
      }
    },
    layers: [{ id: "satellite-imagery", type: "raster", source: "imagery" }]
  };
  const STYLES = [
    SATELLITE_STYLE,
    "https://tiles.openfreemap.org/styles/liberty",
    "https://tiles.openfreemap.org/styles/dark"
  ];
  function styleForIndex(index) {
    const value = Number(index);
    return STYLES[((Number.isFinite(value) ? value : 0) % STYLES.length + STYLES.length) % STYLES.length];
  }
  const CSS = "https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.css";
  const MAPLIBRE = "https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.js";
  let glMap = null, host = null, enabled = false, loading = null, preloadPromise = null;
  let mapRef = null, syncingFromLeaflet = false, syncingFromGL = false;
  let onLeafletMove = null, onLeafletResize = null, onGLMove = null, onGLClick = null;

  const style = document.createElement("style");
  style.textContent = `
    #sho1re1-native-drive-map{
      position:absolute;inset:0;z-index:800;overflow:hidden;
      width:100%;height:100%;background:#e9edf0;touch-action:pan-x pan-y
    }
    #sho1re1-native-drive-map .maplibregl-canvas{outline:0}
    .sho1re1-native-drive-active .leaflet-pane{visibility:hidden!important}
  `;
  document.head.appendChild(style);

  function loadCss() {
    if (document.querySelector('link[data-sho-road-css]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = CSS;
    link.dataset.shoRoadCss = "1";
    document.head.appendChild(link);
  }

  function loadMapLibre() {
    if (root.maplibregl && root.maplibregl.Map) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      let tag = document.querySelector('script[data-sho-road-maplibre]');
      if (tag) {
        if (tag.dataset.loaded === "1" && root.maplibregl) return resolve(true);
        tag.addEventListener("load", () => resolve(!!(root.maplibregl && root.maplibregl.Map)), { once: true });
        tag.addEventListener("error", () => reject(new Error("Could not load MapLibre GL JS")), { once: true });
        return;
      }
      tag = document.createElement("script");
      tag.src = MAPLIBRE;
      tag.async = true;
      tag.dataset.shoRoadMaplibre = "1";
      tag.onload = () => {
        tag.dataset.loaded = "1";
        if (root.maplibregl && root.maplibregl.Map) resolve(true);
        else reject(new Error("MapLibre GL JS loaded without its Map constructor"));
      };
      tag.onerror = () => {
        tag.remove();
        reject(new Error("Could not load MapLibre GL JS"));
      };
      document.head.appendChild(tag);
    });
  }

  function preload() {
    if (root.maplibregl && root.maplibregl.Map) return Promise.resolve(true);
    if (preloadPromise) return preloadPromise;
    loadCss();
    preloadPromise = loadMapLibre().catch(error => {
      preloadPromise = null;
      throw error;
    });
    return preloadPromise;
  }

  function removeRenderer() {
    const previousMap = glMap;
    const previousHost = host;
    const previousLeaflet = mapRef;
    if (previousLeaflet) {
      if (onLeafletMove) previousLeaflet.off("move zoom", onLeafletMove);
      if (onLeafletResize) previousLeaflet.off("resize", onLeafletResize);
      previousLeaflet.getContainer().classList.remove("sho1re1-native-drive-active");
    }
    if (previousMap) {
      if (onGLMove) previousMap.off("move", onGLMove);
      if (onGLClick) previousMap.off("click", onGLClick);
      try { previousMap.remove(); } catch (_) {}
    }
    if (previousHost && previousHost.isConnected) previousHost.remove();
    glMap = null;
    host = null;
    mapRef = null;
    onLeafletMove = onLeafletResize = onGLMove = onGLClick = null;
    syncingFromLeaflet = syncingFromGL = false;
    if (previousLeaflet && typeof previousLeaflet.invalidateSize === "function") {
      try { previousLeaflet.invalidateSize({ pan: false }); } catch (_) {}
    }
  }

  function syncFromLeaflet() {
    if (!glMap || !mapRef || syncingFromGL || glMap._removed) return;
    const center = mapRef.getCenter();
    const targetZoom = mapRef.getZoom();
    const current = glMap.getCenter();
    if (Math.abs(current.lat - center.lat) < 1e-8 &&
        Math.abs(current.lng - center.lng) < 1e-8 &&
        Math.abs(glMap.getZoom() - targetZoom) < 0.001) return;
    syncingFromLeaflet = true;
    try { glMap.jumpTo({ center: [center.lng, center.lat], zoom: targetZoom }); }
    finally { syncingFromLeaflet = false; }
  }

  function syncFromGL() {
    if (!glMap || !mapRef || syncingFromLeaflet || glMap._removed) return;
    const center = glMap.getCenter();
    const current = mapRef.getCenter();
    const targetZoom = glMap.getZoom();
    if (Math.abs(current.lat - center.lat) < 1e-8 &&
        Math.abs(current.lng - center.lng) < 1e-8 &&
        Math.abs(mapRef.getZoom() - targetZoom) < 0.001) return;
    syncingFromGL = true;
    try { mapRef.setView([center.lat, center.lng], targetZoom, { animate: false }); }
    finally { syncingFromGL = false; }
  }

  async function enable(leafletMap) {
    enabled = true;
    if (!leafletMap || !root.L) throw new Error("Leaflet map is not ready");
    if (glMap && !glMap._removed) {
      if (mapRef !== leafletMap) removeRenderer();
      else return glMap;
    }
    if (loading) return loading;
    mapRef = leafletMap;
    loading = (async () => {
      await preload();
      if (!enabled) return null;
      const center = leafletMap.getCenter();
      host = document.createElement("div");
      host.id = "sho1re1-native-drive-map";
      leafletMap.getContainer().appendChild(host);
      leafletMap.getContainer().classList.add("sho1re1-native-drive-active");

      const map = new root.maplibregl.Map({
        container: host,
        style: styleForIndex(root.Sho1re1MapState && root.Sho1re1MapState.basemapIndex || 0),
        center: [center.lng, center.lat],
        zoom: leafletMap.getZoom(),
        pitch: 42,
        bearing: 0,
        maxPitch: 65,
        attributionControl: false,
        interactive: true,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        canvasContextAttributes: { antialias: false, alpha: false }
      });
      glMap = map;

      await new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => finish(new Error("Native Drive map style timed out")), 15000);
        const finish = error => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (error) reject(error);
          else resolve(true);
        };
        map.once("load", () => finish());
        map.once("error", event => {
          if (!map.isStyleLoaded() && event && event.error && /style|source|json/i.test(String(event.error.message || ""))) {
            finish(event.error);
          }
        });
      });

      if (!enabled || map._removed) {
        removeRenderer();
        return null;
      }

      onLeafletMove = syncFromLeaflet;
      onLeafletResize = () => { if (glMap && !glMap._removed) glMap.resize(); };
      onGLMove = syncFromGL;
      onGLClick = event => {
        if (!mapRef || !root.L || !event || !event.lngLat) return;
        mapRef.fire("click", {
          latlng: root.L.latLng(event.lngLat.lat, event.lngLat.lng),
          originalEvent: event.originalEvent
        });
      };
      leafletMap.on("move zoom", onLeafletMove);
      leafletMap.on("resize", onLeafletResize);
      map.on("move", onGLMove);
      map.on("click", onGLClick);
      map.resize();
      root.dispatchEvent(new CustomEvent('sho1re1:native-map-ready'));
      return map;
    })().catch(error => {
      removeRenderer();
      throw error;
    }).finally(() => { loading = null; });
    return loading;
  }

  function setCamera(bearing, pitch) {
    if (!glMap || glMap._removed) return false;
    const unified = root.Sho1re1UnifiedMap;
    const requestedPitch = Math.max(0, Math.min(65, Number(pitch) || 0));
    const finalPitch = unified && unified.active ? Math.max(62, requestedPitch) : requestedPitch;
    glMap.easeTo({
      bearing: ((Number(bearing) % 360) + 360) % 360,
      pitch: finalPitch,
      duration: 180,
      essential: true
    });
    return true;
  }

  function resetCamera() { return setCamera(0, 0); }

  function disable(leafletMap) {
    enabled = false;
    if (leafletMap && mapRef && leafletMap !== mapRef) {
      removeRenderer();
      return;
    }
    removeRenderer();
  }

  function getMaplibreMap() { return glMap && !glMap._removed ? glMap : null; }
  function isEnabled() { return !!(enabled && glMap && !glMap._removed); }

  root.Sho1re1RoadMap = { preload, enable, disable, setCamera, resetCamera, getMaplibreMap, isEnabled, styleForIndex, getStyleForIndex: styleForIndex, style: STYLES[1] };
})(window);
