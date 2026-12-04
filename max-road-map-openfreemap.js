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
  let onLeafletLayerChange = null, syncFrame = 0, nextOverlayId = 1, lastOverlayClick = 0;
  const mirroredLayers = new Map(), observedGroups = new Map();
  let originalMarkerSetLatLng = null, originalPolylineSetLatLngs = null, originalPolylineSetStyle = null;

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


  function removeMirroredLayer(layer) {
    const record = mirroredLayers.get(layer);
    if (!record) return;
    if (record.type === "marker") {
      try { record.marker.remove(); } catch (_) {}
    } else if (record.type === "line" && glMap && !glMap._removed) {
      try { if (record.handler) glMap.off("click", record.layerId, record.handler); } catch (_) {}
      try { if (glMap.getLayer(record.layerId)) glMap.removeLayer(record.layerId); } catch (_) {}
      try { if (glMap.getSource(record.sourceId)) glMap.removeSource(record.sourceId); } catch (_) {}
    }
    mirroredLayers.delete(layer);
  }

  function mirrorMarker(layer) {
    if (!glMap || !root.L || layer._shoNativeMirrorSkip) return;
    const icon = layer.getIcon && layer.getIcon();
    const options = icon && icon.options || {};
    const html = options.html;
    if (layer.options && layer.options.place || (typeof html === "string" && html.includes("custom-marker"))) return;
    const latlng = layer.getLatLng && layer.getLatLng();
    if (!latlng || !Number.isFinite(latlng.lat) || !Number.isFinite(latlng.lng)) return;
    let record = mirroredLayers.get(layer);
    if (record && record.type === "marker") {
      record.marker.setLngLat([latlng.lng, latlng.lat]);
      return;
    }
    if (record) removeMirroredLayer(layer);
    let element = layer.getElement && layer.getElement();
    element = element ? element.cloneNode(true) : document.createElement("div");
    if (!element.innerHTML && html) {
      if (typeof html === "string") element.innerHTML = html;
      else if (html.cloneNode) element.appendChild(html.cloneNode(true));
    }
    element.classList.remove("leaflet-marker-icon");
    element.classList.add("sho1re1-native-mirror-marker");
    element.style.position = "";
    element.style.left = "";
    element.style.top = "";
    element.style.transform = "";
    element.style.margin = "0";
    if (Array.isArray(options.iconSize)) {
      element.style.width = options.iconSize[0] + "px";
      element.style.height = options.iconSize[1] + "px";
    }
    element.addEventListener("click", event => {
      event.stopPropagation();
      lastOverlayClick = Date.now();
      const point = layer.getLatLng();
      layer.fire("click", { latlng: point, originalEvent: event });
    });
    const marker = new root.maplibregl.Marker({
      element,
      anchor: "center",
      pitchAlignment: "viewport",
      rotationAlignment: "viewport"
    }).setLngLat([latlng.lng, latlng.lat]).addTo(glMap);
    mirroredLayers.set(layer, { type: "marker", marker, element });
  }

  function collectLatLngs(value, output) {
    if (Array.isArray(value)) {
      value.forEach(item => collectLatLngs(item, output));
    } else if (value && Number.isFinite(value.lat) && Number.isFinite(value.lng)) {
      output.push([value.lng, value.lat]);
    }
  }

  function mirrorPolyline(layer) {
    if (!glMap || !root.L || layer._shoGLManaged) return;
    const points = [];
    collectLatLngs(layer.getLatLngs && layer.getLatLngs(), points);
    if (points.length < 2) return;
    let record = mirroredLayers.get(layer);
    const sourceId = record && record.sourceId || "sho1re1-native-line-source-" + (layer._shoNativeGlId || (layer._shoNativeGlId = nextOverlayId++));
    const layerId = record && record.layerId || "sho1re1-native-line-" + layer._shoNativeGlId;
    if (record && record.type === "line" && glMap.getSource(sourceId) && glMap.getLayer(layerId)) {
      glMap.getSource(sourceId).setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points } });
      return;
    }
    if (record) removeMirroredLayer(layer);
    const options = layer.options || {};
    const dash = String(options.dashArray || "").split(/[ ,]+/).map(Number).filter(value => Number.isFinite(value) && value > 0);
    const data = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points } };
    try {
      if (!glMap.getSource(sourceId)) glMap.addSource(sourceId, { type: "geojson", data });
      const paint = {
        "line-color": options.color || "#3388ff",
        "line-width": Math.max(1, Number(options.weight) || 3),
        "line-opacity": Math.max(0, Math.min(1, Number(options.opacity ?? 0.85)))
      };
      if (dash.length) paint["line-dasharray"] = dash;
      if (!glMap.getLayer(layerId)) glMap.addLayer({
        id: layerId, type: "line", source: sourceId,
        layout: { "line-cap": "round", "line-join": "round" },
        paint
      });
      const handler = event => {
        lastOverlayClick = Date.now();
        layer.fire("click", {
          latlng: root.L.latLng(event.lngLat.lat, event.lngLat.lng),
          originalEvent: event.originalEvent
        });
      };
      if (options.interactive !== false) glMap.on("click", layerId, handler);
      mirroredLayers.set(layer, { type: "line", sourceId, layerId, handler });
    } catch (error) {
      console.warn("Could not mirror a Drive overlay:", error);
    }
  }

  function observeGroup(group) {
    if (!group || !group.on || observedGroups.has(group)) return;
    const handler = () => queueSyncLeafletLayers();
    group.on("layeradd layerremove", handler);
    observedGroups.set(group, handler);
  }

  function syncLeafletLayers() {
    if (!glMap || glMap._removed || !mapRef || !root.L) return false;
    const seen = new Set();
    const visit = layer => {
      if (!layer) return;
      if (layer instanceof root.L.Marker) {
        if (layer._shoNativeMirrorSkip || (layer.options && layer.options.place)) return;
        const icon = layer.getIcon && layer.getIcon();
        const html = icon && icon.options && icon.options.html;
        if (typeof html === "string" && html.includes("custom-marker")) return;
        seen.add(layer);
        mirrorMarker(layer);
        return;
      }
      if (layer instanceof root.L.Polyline) {
        if (layer._shoGLManaged) return;
        seen.add(layer);
        mirrorPolyline(layer);
        return;
      }
      if (typeof layer.getLayers === "function") {
        observeGroup(layer);
        layer.getLayers().forEach(visit);
      }
    };
    mapRef.eachLayer(visit);
    Array.from(mirroredLayers.keys()).forEach(layer => { if (!seen.has(layer)) removeMirroredLayer(layer); });
    return true;
  }

  function queueSyncLeafletLayers() {
    if (syncFrame || !glMap) return;
    syncFrame = root.requestAnimationFrame(() => {
      syncFrame = 0;
      syncLeafletLayers();
    });
  }

  function patchLeafletMethods() {
    if (!root.L || originalMarkerSetLatLng) return;
    const markerProto = root.L.Marker.prototype;
    const polylineProto = root.L.Polyline.prototype;
    originalMarkerSetLatLng = markerProto.setLatLng;
    markerProto.setLatLng = function () {
      const result = originalMarkerSetLatLng.apply(this, arguments);
      const record = mirroredLayers.get(this);
      if (record && record.type === "marker") mirrorMarker(this);
      return result;
    };
    originalPolylineSetLatLngs = polylineProto.setLatLngs;
    polylineProto.setLatLngs = function () {
      const result = originalPolylineSetLatLngs.apply(this, arguments);
      const record = mirroredLayers.get(this);
      if (record && record.type === "line") mirrorPolyline(this);
      return result;
    };
    originalPolylineSetStyle = polylineProto.setStyle;
    polylineProto.setStyle = function () {
      const result = originalPolylineSetStyle.apply(this, arguments);
      const record = mirroredLayers.get(this);
      if (record && record.type === "line") {
        removeMirroredLayer(this);
        mirrorPolyline(this);
      }
      return result;
    };
  }

  function restoreLeafletMethods() {
    if (!root.L || !originalMarkerSetLatLng) return;
    root.L.Marker.prototype.setLatLng = originalMarkerSetLatLng;
    root.L.Polyline.prototype.setLatLngs = originalPolylineSetLatLngs;
    root.L.Polyline.prototype.setStyle = originalPolylineSetStyle;
    originalMarkerSetLatLng = originalPolylineSetLatLngs = originalPolylineSetStyle = null;
  }

  function clearMirroredLayers() {
    Array.from(mirroredLayers.keys()).forEach(removeMirroredLayer);
    observedGroups.forEach((handler, group) => {
      try { group.off("layeradd layerremove", handler); } catch (_) {}
    });
    observedGroups.clear();
    if (syncFrame) root.cancelAnimationFrame(syncFrame);
    syncFrame = 0;
    restoreLeafletMethods();
  }

  function removeRenderer() {
    const previousMap = glMap;
    const previousHost = host;
    clearMirroredLayers();
    const previousLeaflet = mapRef;
    if (previousLeaflet) {
      if (onLeafletMove) previousLeaflet.off("move zoom", onLeafletMove);
      if (onLeafletResize) previousLeaflet.off("resize", onLeafletResize);
      if (onLeafletLayerChange) previousLeaflet.off("layeradd layerremove", onLeafletLayerChange);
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
    onLeafletMove = onLeafletResize = onGLMove = onGLClick = onLeafletLayerChange = null;
    syncingFromLeaflet = syncingFromGL = false;
    if (previousLeaflet && typeof previousLeaflet.invalidateSize === "function") {
      try { previousLeaflet.invalidateSize({ pan: false }); } catch (_) {}
    }
    if (previousHost) root.dispatchEvent(new CustomEvent('sho1re1:native-map-removed'));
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
        if (!mapRef || !root.L || !event || !event.lngLat || Date.now() - lastOverlayClick < 50) return;
        mapRef.fire("click", {
          latlng: root.L.latLng(event.lngLat.lat, event.lngLat.lng),
          originalEvent: event.originalEvent
        });
      };
      leafletMap.on("move zoom", onLeafletMove);
      leafletMap.on("resize", onLeafletResize);
      map.on("move", onGLMove);
      map.on("click", onGLClick);
      onLeafletLayerChange = queueSyncLeafletLayers;
      leafletMap.on("layeradd layerremove", onLeafletLayerChange);
      patchLeafletMethods();
      map.resize();
      syncLeafletLayers();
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

  root.Sho1re1RoadMap = { preload, enable, disable, setCamera, resetCamera, getMaplibreMap, isEnabled, styleForIndex, getStyleForIndex: styleForIndex, syncLeafletLayers, style: STYLES[1] };
})(window);
