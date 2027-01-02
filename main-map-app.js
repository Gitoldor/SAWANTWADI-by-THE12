
/* =========================
INDEXEDDB CONTROLLER (PERSISTENT METADATA & FOLDERS)
========================= */
const DB_NAME = 'Sho1re1DB_v4';
const STORE_PLACES = 'saved_places';
const STORE_FOLDERS = 'custom_folders';
let db = null;

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e) => {
      const dbInstance = e.target.result;
      if (!dbInstance.objectStoreNames.contains(STORE_PLACES)) {
        dbInstance.createObjectStore(STORE_PLACES, { keyPath: 'id' });
      }
      if (!dbInstance.objectStoreNames.contains(STORE_FOLDERS)) {
        dbInstance.createObjectStore(STORE_FOLDERS, { keyPath: 'name' });
      }
    };
    request.onsuccess = (e) => {
      db = e.target.result;
      resolve(db);
    };
    request.onerror = (e) => reject(e.target.error);
  });
}

function savePlaceToDB(place, folderArray = ['Default']) {
  return new Promise((resolve, reject) => {
    if (!db) return reject('DB not initialized');
    const tx = db.transaction(STORE_PLACES, 'readwrite');
    const store = tx.objectStore(STORE_PLACES);
    place.folders = Array.from(new Set(folderArray));
    store.put(place);
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

function removePlaceFromDB(id) {
  return new Promise((resolve, reject) => {
    if (!db) return reject('DB not initialized');
    const tx = db.transaction(STORE_PLACES, 'readwrite');
    const store = tx.objectStore(STORE_PLACES);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

function getSavedPlacesFromDB() {
  return new Promise((resolve, reject) => {
    if (!db) return reject('DB not initialized');
    const tx = db.transaction(STORE_PLACES, 'readonly');
    const store = tx.objectStore(STORE_PLACES);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = (e) => reject(e.target.error);
  });
}

function getFoldersFromDB() {
  return new Promise((resolve, reject) => {
    if (!db) return reject('DB not initialized');
    const tx = db.transaction(STORE_FOLDERS, 'readonly');
    const store = tx.objectStore(STORE_FOLDERS);
    const request = store.getAll();
    request.onsuccess = () => {
      const custom = request.result || [];
      const hasDefault = custom.some(f => f.name === 'Default');
      if (!hasDefault) {
        custom.unshift({ name: 'Default', cover: '' });
      }
      resolve(custom);
    };
    request.onerror = (e) => reject(e.target.error);
  });
}

function saveFolderToDB(folderObj, oldName = null) {
  return new Promise((resolve, reject) => {
    if (!db) return reject('DB not initialized');
    const tx = db.transaction([STORE_FOLDERS, STORE_PLACES], 'readwrite');
    const folderStore = tx.objectStore(STORE_FOLDERS);
    const placeStore = tx.objectStore(STORE_PLACES);

    if (oldName && oldName !== folderObj.name) {
      folderStore.delete(oldName);
      const placeReq = placeStore.getAll();
      placeReq.onsuccess = () => {
        placeReq.result.forEach(p => {
          if (p.folders && p.folders.includes(oldName)) {
            p.folders = p.folders.map(f => f === oldName ? folderObj.name : f);
            placeStore.put(p);
          }
        });
      };
    }

    folderStore.put(folderObj);
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

/* =========================
ELEMENTS & CACHE
========================= */
const carousel = document.getElementById('carousel');
const toggleBtn = document.getElementById('toggleBtn');
const savedFilterBtn = document.getElementById('savedFilterBtn');
const title = document.getElementById('locationTitle');
const searchBtn = document.getElementById('searchBtn');
const searchChipWrapper = document.getElementById('searchChipWrapper');
const searchInput = document.getElementById('searchInput');
const filterContainer = document.getElementById('filterContainer');

const folderPageOverlay = document.getElementById('folderPageOverlay');
const folderPageCloseBtn = document.getElementById('folderPageCloseBtn');
const folderPageHeaderTitle = document.getElementById('folderPageHeaderTitle');
const folderGrid = document.getElementById('folderGrid');
const fabNewFolderBtn = document.getElementById('fabNewFolderBtn');

const createFolderDialog = document.getElementById('createFolderDialog');
const modalDialogTitle = document.getElementById('modalDialogTitle');
const createFolderNameInput = document.getElementById('createFolderNameInput');
const createFolderCoverInput = document.getElementById('createFolderCoverInput');
const coverFileInput = document.getElementById('coverFileInput');
const coverPreviewBox = document.getElementById('coverPreviewBox');
const cancelFolderCreation = document.getElementById('cancelFolderCreation');
const confirmFolderCreation = document.getElementById('confirmFolderCreation');

let rawPlaces = [];
let savedPlacesMap = new Map();
let showOnlySaved = false;
let selectedViewFolder = 'ALL'; 
let targetSavePlace = null;
let isFolderViewMode = false;
let editingFolderOldName = null;
let currentBase64Cover = '';

let activePlaces = [];
let selectedFilter = 'All';
let searchQuery = '';

let cardRefs = [];
let carouselAnalyticsObservers = [];
let markerMap = new Map();
let activeIndex = -1;

rawPlaces.forEach((p, idx) => {
  if (!p.id) p.id = p.link || p.title || `place_${idx}_${p.lat}_${p.lng}`;
});

/* =========================
SWIPE ROUTES & LEFT-TO-RIGHT 50% DRAWER TOUCH HANDLERS
========================= */
const SWIPE_ROUTES = { top: '#', bottom: 'explore.html' };

function triggerPageTransition(direction, href){
  const body = document.body;
  if(body.classList.contains('page-transition-down') || body.classList.contains('page-transition')) return;
  body.classList.add(direction === 'down' ? 'page-transition-down' : 'page-transition-');
  setTimeout(() => { window.location.href = href; }, 360);
}

function bindEdgeSwipe(zoneEl, direction, href, threshold = 70){
  let startX = 0, startY = 0, active = false;

  zoneEl.addEventListener('pointerdown', (e) => {
    active = false;
    startX = e.clientX;
    startY = e.clientY;
  }, { passive: false });

  zoneEl.addEventListener('pointerup', (e) => {
    if(!active) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    active = false;

    if(direction === 'down' && dy > threshold && Math.abs(dy) > Math.abs(dx)){
      triggerPageTransition('down', href);
    } else if(direction === 'up' && dy < -threshold && Math.abs(dy) > Math.abs(dx)){
      triggerPageTransition('up', href);
    }
  });

  zoneEl.addEventListener('pointercancel', () => { active = false; });
}

bindEdgeSwipe(document.getElementById('swipeTop'), 'down', SWIPE_ROUTES.top, 60);
bindEdgeSwipe(document.getElementById('swipeBottom'), 'up', SWIPE_ROUTES.bottom, 60);

/* Horizontal left-edge drawer gesture.
   Ignore the map-card carousel completely: vertical carousel swipes must never
   reveal the embedded menu or shift the app wrapper. */
let hStartX = 0, hStartY = 0, hActive = false;

document.addEventListener('pointerdown', (e) => {
  const target = e.target;
  const inCarousel = target && typeof target.closest === 'function' && target.closest('#carousel');

  // A card-rail gesture must never leave the 70vw menu drawer open or
  // inherit its translated app-wrapper state. Close any stale drawer state
  // immediately, before the carousel handles the gesture.
  if (inCarousel) {
    hActive = false;
    document.body.classList.remove('drawer-open');
    return;
  }

  hActive = document.body.classList.contains('drawer-open') || e.clientX <= 28;
  hStartX = e.clientX;
  hStartY = e.clientY;
}, { passive: true, capture: true });

document.addEventListener('pointerup', (e) => {
  if (!hActive) return;
  const dx = e.clientX - hStartX;
  const dy = e.clientY - hStartY;
  hActive = false;

  // Require a clearly horizontal gesture; vertical movement cannot open the drawer.
  if (dx > 80 && dx > Math.abs(dy) * 1.35 && hStartX <= 28) {
    document.body.classList.add('drawer-open');
  } else if (dx < -80 && Math.abs(dx) > Math.abs(dy) * 1.35 && document.body.classList.contains('drawer-open')) {
    document.body.classList.remove('drawer-open');
  }
});

document.addEventListener('pointercancel', () => { hActive = false; });


/* Bento feed save bridge: route saves through the same map-card controller
   so local folders and MAX cloud saves keep one source of truth. */
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.source === window) return;
  const message = event.data || {};
  if (message.type !== 'sho-bento-save-state-query' &&
      message.type !== 'sho-bento-save-request') return;
  const ids = Array.isArray(message.ids) ? message.ids.map(String) : [String(message.id || '')];
  const states = {};
  ids.forEach(id => {
    const place = (activePlaces || []).find(item => String(item && item.id) === id) ||
      (rawPlaces || []).find(item => String(item && item.id) === id);
    if (place) states[id] = !!(savedPlacesMap.has(place.id) ||
      (typeof cloudSavedIds !== 'undefined' && cloudSavedIds.has(id)));
  });
  if (message.type === 'sho-bento-save-state-query') {
    event.source.postMessage({ type: 'sho-bento-save-state-result', requestId: message.requestId, states }, event.origin);
    return;
  }

  const id = ids[0];
  const card = Array.from(document.querySelectorAll('#carousel .card[data-post-id]'))
    .find(item => item.dataset.postId === id);
  const button = card && card.querySelector('.card-save-btn');
  if (!button) {
    event.source.postMessage({ type: 'sho-bento-save-result', id, available: false }, event.origin);
    return;
  }
  const onChanged = changeEvent => {
    const detail = changeEvent.detail || {};
    if (String(detail.id) !== id) return;
    window.removeEventListener('sho1re1:save-state-changed', onChanged);
    clearTimeout(timeout);
    event.source.postMessage({
      type: 'sho-bento-save-result',
      id,
      available: true,
      saved: !!detail.saved
    }, event.origin);
  };
  const timeout = setTimeout(() => {
    window.removeEventListener('sho1re1:save-state-changed', onChanged);
    event.source.postMessage({ type: 'sho-bento-save-result', id, available: false }, event.origin);
  }, 7000);
  window.addEventListener('sho1re1:save-state-changed', onChanged);
  button.click();
});

/* =========================
MAP INITIALIZATION & UI EVENTS
========================= */
// A flat toroidal world: one continuous Web-Mercator coordinate space with
// both X and Y periodic. Unlike a globe, it remains a flat map at every zoom.
const WORLD_RADIUS = 6378137;
const WORLD_PERIOD = 2 * Math.PI * WORLD_RADIUS;
const WORLD_HALF = WORLD_PERIOD / 2;
const periodicMercatorProjection = L.extend({}, L.Projection.SphericalMercator, {
  project(latlng) {
    const d = Math.PI / 180;
    const lat = Math.max(-89.999999, Math.min(89.999999, Number(latlng.lat))) * d;
    return L.point(WORLD_RADIUS * Number(latlng.lng) * d,
      WORLD_RADIUS * Math.log(Math.tan(Math.PI / 4 + lat / 2)));
  },
  unproject(point) {
    const d = 180 / Math.PI;
    const y = Number(point.y) / WORLD_RADIUS;
    const lat = y >= 0
      ? Math.PI / 2 - 2 * Math.atan(Math.exp(-y))
      : -Math.PI / 2 + 2 * Math.atan(Math.exp(y));
    return L.latLng(lat * d, Number(point.x) / WORLD_RADIUS * d);
  }
});
const periodicWorldCRS = L.extend({}, L.CRS.EPSG3857, {
  code: 'EPSG:3857-TORUS',
  infinite: true,
  projection: periodicMercatorProjection
});
const map = L.map('map', {
  crs: periodicWorldCRS,
  zoomControl: false,
  attributionControl: false,
  preferCanvas: true,
  doubleClickZoom: false,
  worldCopyJump: false,
  minZoom: 0,
  maxBounds: null
}).setView([15.9041, 73.8219], 15);
// Shared read-only handle for map recovery and UI modules.
window.Sho1re1Map = map;

function wrapWorldMeter(value) {
  return ((value + WORLD_HALF) % WORLD_PERIOD + WORLD_PERIOD) % WORLD_PERIOD - WORLD_HALF;
}
function nearestWorldMeter(value, reference) {
  return value + Math.round((reference - value) / WORLD_PERIOD) * WORLD_PERIOD;
}
const Sho1re1World = {
  period: WORLD_PERIOD,
  project(value) {
    const ll = Array.isArray(value) ? L.latLng(Number(value[0]), Number(value[1])) : L.latLng(value.lat, value.lng);
    return periodicMercatorProjection.project(ll);
  },
  unproject(point) {
    return periodicMercatorProjection.unproject(point);
  },
  canonical(value) {
    const p = this.project(value);
    return this.unproject({ x: wrapWorldMeter(p.x), y: wrapWorldMeter(p.y) });
  },
  nearestCopy(value, reference) {
    const p = this.project(value);
    const center = this.project(reference || map.getCenter());
    return this.unproject({
      x: nearestWorldMeter(p.x, center.x),
      y: nearestWorldMeter(p.y, center.y)
    });
  },
  unwrapPath(values, reference) {
    let previous = reference ? this.project(reference) : this.project(map.getCenter());
    return values.map(value => {
      const p = this.project(value);
      p.x = nearestWorldMeter(p.x, previous.x);
      p.y = nearestWorldMeter(p.y, previous.y);
      previous = p;
      return this.unproject(p);
    });
  },
  move(value, heading, meters) {
    const p = this.project(value), angle = Number(heading) * Math.PI / 180, distance = Number(meters) || 0;
    p.x = wrapWorldMeter(p.x + Math.sin(angle) * distance);
    p.y = wrapWorldMeter(p.y + Math.cos(angle) * distance);
    return this.unproject(p);
  },
  distance(a, b) {
    const p = this.project(a), q = this.project(this.nearestCopy(b, a));
    return Math.hypot(q.x - p.x, q.y - p.y);
  },
  distanceToSegment(point, start, end) {
    const p = this.project(point), path = this.unwrapPath([start, end], point);
    const a = this.project(path[0]), b = this.project(path[1]);
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }
};
window.Sho1re1World = Sho1re1World;

// Rebase the camera after crossing a seam. The tile matrix and all world
// markers are periodic, so this changes coordinates but not the visible map.
let rebasingWorldCenter = false;
function rebaseWorldCenter() {
  if (rebasingWorldCenter) return;
  const center = Sho1re1World.project(map.getCenter());
  const x = wrapWorldMeter(center.x), y = wrapWorldMeter(center.y);
  if (Math.abs(center.x - x) < 0.01 && Math.abs(center.y - y) < 0.01) return;
  rebasingWorldCenter = true;
  map.setView(Sho1re1World.unproject({ x, y }), map.getZoom(), { animate: false });
  rebasingWorldCenter = false;
}

// Keep at least one complete world wider and taller than the viewport.
function updateWorldMinZoom() {
  const size = map.getSize();
  if (!size.x || !size.y) return;
  map.setMinZoom(Math.max(0, Math.ceil(Math.log2(Math.max(size.x, size.y) / 256))));
}
map.whenReady(updateWorldMinZoom);
map.on('resize', updateWorldMinZoom);
map.on('moveend', rebaseWorldCenter);

// One logical marker per post. Its position is moved to the nearest periodic
// image as the camera moves; content, IDs, saves and API data stay singular.
function syncWorldPostMarkers() {
  if (!window.Sho1re1World || !markerMap || !markerMap.size) return;
  markerMap.forEach(marker => {
    const place = marker.options && marker.options.place;
    if (!place || !Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lng))) return;
    const target = Sho1re1World.nearestCopy([Number(place.lat), Number(place.lng)]);
    const current = marker.getLatLng();
    if (Math.abs(current.lat - target.lat) > 1e-7 || Math.abs(current.lng - target.lng) > 1e-7) {
      marker.setLatLng(target);
    }
  });
}
let worldMarkerSyncFrame = 0;
function queueWorldPostMarkerSync() {
  if (worldMarkerSyncFrame) return;
  worldMarkerSyncFrame = requestAnimationFrame(() => {
    worldMarkerSyncFrame = 0;
    syncWorldPostMarkers();
  });
}
map.on('moveend zoomend', queueWorldPostMarkerSync);

// Repeat both tile axes using modulo coordinates. This is one map matrix,
// not separately fetched or rendered duplicate map instances.
const TwoWayRepeatingTileLayer = L.TileLayer.extend({
  getTileUrl(coords) {
    const tileCount = Math.pow(2, coords.z);
    const wrap = value => ((value % tileCount) + tileCount) % tileCount;
    return L.TileLayer.prototype.getTileUrl.call(this, {
      x: wrap(coords.x),
      y: wrap(coords.y),
      z: coords.z
    });
  }
});
const tileEfficiency = {
  updateWhenIdle: true,
  updateWhenZooming: false,
  keepBuffer: 1,
  detectRetina: false
};
const normalMap = new TwoWayRepeatingTileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { ...tileEfficiency, maxZoom: 20, noWrap: false });
const satelliteMap = new TwoWayRepeatingTileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { ...tileEfficiency, maxZoom: 19, noWrap: false });
const darkMap = new TwoWayRepeatingTileLayer('https://{s.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { ...tileEfficiency, maxZoom: 20, noWrap: false });


satelliteMap.addTo(map);

const modes = [satelliteMap, normalMap, darkMap];
let currentMode = 0;

/* =========================================================
   MAP FILTER
========================================================= */

const mapFilters = [
  "normal",
  "vibrant",
  "cinematic"
];

let currentFilter = 1; // starts Vibrant

function applyMapFilter() {

  const container = map.getContainer();

  container.classList.remove(
    "vibrant-map",
    "cinematic-map"
  );

  if (mapFilters[currentFilter] === "vibrant") {
    container.classList.add("vibrant-map");
  }

  if (mapFilters[currentFilter] === "cinematic") {
    container.classList.add("cinematic-map");
  }
}

/* =========================================================
   MAP MODE BUTTON
========================================================= */

let mapSkinHoldTimer = null;
let mapSkinHoldTriggered = false;
let mapSkinPointerDown = false;

function toggleBlank3DMode() {
  const container = map.getContainer();
  const enabled = !container.classList.contains('sho-3d-placeholder-mode');
  container.classList.toggle('sho-3d-placeholder-mode', enabled);
  toggleBtn.setAttribute('aria-pressed', String(enabled));
  map.invalidateSize({ pan: false });
}

// MAX 3D iframe occupies the map layer only. Explore, Multiplayer and PhotoSwipe
// remain above it, while Leaflet layers and interactions are suspended for performance.
let max3DExperienceFrame = null;
let max3DSuspendedLayers = [];
let max3DHandlerStates = [];
function enterMax3DExperience() {
  if (max3DExperienceFrame) return;
  if (document.body.classList.contains('sho-explore-expanded') ||
      document.body.classList.contains('sho-map-only') ||
      document.body.classList.contains('sho-explore-dragging') ||
      document.body.classList.contains('sho-map-only-dragging')) return;

  const app = document.getElementById('appWrapper') || document.body;
  const mapContainer = map.getContainer();
  const previousMapDisplay = mapContainer.style.display;
  map.stop();
  max3DSuspendedLayers = [];
  map.eachLayer(layer => max3DSuspendedLayers.push(layer));
  max3DSuspendedLayers.forEach(layer => {
    try { if (map.hasLayer(layer)) map.removeLayer(layer); } catch (_) {}
  });
  max3DHandlerStates = ['dragging','touchZoom','doubleClickZoom','scrollWheelZoom','boxZoom','keyboard']
    .map(name => ({ name, enabled: !!(map[name] && map[name].enabled && map[name].enabled()) }));
  max3DHandlerStates.forEach(({name,enabled}) => {
    if (enabled && map[name] && map[name].disable) map[name].disable();
  });

  document.body.classList.add('sho-max-3d-experience');
  mapContainer.style.display = 'none';
  const overlay = document.createElement('div');
  overlay.id = 'sho-max-3d-experience';
  overlay.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;height:100vh;z-index:999998;background:#fff;overflow:hidden;margin:0;padding:0;opacity:0;transition:opacity .42s ease;pointer-events:auto;';
  const frame = document.createElement('iframe');
  frame.src = './multiplayer-game.html?v=20261206worldembed1';
  frame.title = 'Sawantwadi 3D Open World';
  frame.setAttribute('allow', 'fullscreen; accelerometer; gyroscope');
  frame.setAttribute('allowfullscreen', '');
  frame.style.cssText = 'display:block;border:0;width:100%;height:100%;margin:0;padding:0;background:#fff;';
  overlay.appendChild(frame);

  // 3D mode is landscape-only. Request a native orientation lock where supported;
  // if the browser refuses it, cover the game until the device is rotated.
  const orientationGate = document.createElement('div');
  orientationGate.setAttribute('role', 'status');
  orientationGate.setAttribute('aria-live', 'polite');
  orientationGate.textContent = 'ROTATE YOUR DEVICE TO LANDSCAPE';
  orientationGate.style.cssText = 'position:absolute;inset:0;z-index:2;display:none;align-items:center;justify-content:center;padding:28px;text-align:center;background:#000;color:#fff;font:700 14px/1.5 Inter,system-ui,sans-serif;letter-spacing:.12em;';
  overlay.appendChild(orientationGate);
  const photoSwipe = document.getElementById('photoSwipePlugin');
  const update3DOrientation = () => {
    const portrait = window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
    orientationGate.style.display = portrait ? 'flex' : 'none';
    frame.style.visibility = portrait ? 'hidden' : 'visible';

    // Keep PhotoSwipe active in portrait; fade and disable it only in landscape.
    document.body.classList.toggle('sho-max-3d-landscape', !portrait);
    if (photoSwipe) {
      if (portrait) {
        photoSwipe.removeAttribute('inert');
        photoSwipe.removeAttribute('aria-hidden');
      } else {
        photoSwipe.setAttribute('inert', '');
        photoSwipe.setAttribute('aria-hidden', 'true');
      }
    }
  };
  update3DOrientation();
  window.addEventListener('resize', update3DOrientation, { passive: true });
  window.addEventListener('orientationchange', update3DOrientation, { passive: true });
  try {
    if (screen.orientation && screen.orientation.lock) {
      const lockResult = screen.orientation.lock('landscape');
      if (lockResult && typeof lockResult.catch === 'function') lockResult.catch(() => {});
    }
  } catch (_) {}

  app.appendChild(overlay);
  max3DExperienceFrame = { overlay, frame, mapContainer, previousMapDisplay, update3DOrientation };

  let isolationStyle = document.getElementById('sho-max-3d-isolation-style');
  if (!isolationStyle) {
    isolationStyle = document.createElement('style');
    isolationStyle.id = 'sho-max-3d-isolation-style';
    isolationStyle.textContent = `
      body.sho-max-3d-experience #appWrapper > :not(#sho-max-3d-experience) {
        visibility:hidden !important; opacity:0 !important; pointer-events:none !important;
      }
      body.sho-max-3d-experience .left-drawer,
      body.sho-max-3d-experience > :not(#appWrapper):not(#photoSwipePlugin) {
        visibility:hidden !important; pointer-events:none !important;
      }
      body.sho-max-3d-experience #sho-max-3d-experience { visibility:visible !important; }
      body.sho-max-3d-experience #photoSwipePlugin {
        opacity:1 !important;
        transform:translate3d(0,0,0) !important;
        pointer-events:auto !important;
        transition:opacity .42s ease, transform .42s ease !important;
      }
      body.sho-max-3d-experience.sho-max-3d-landscape #photoSwipePlugin {
        opacity:0 !important;
        transform:translate3d(0,14px,0) !important;
        pointer-events:none !important;
      }
    `;
    document.head.appendChild(isolationStyle);
  }
  requestAnimationFrame(() => { if (overlay.isConnected) overlay.style.opacity = '1'; });

  max3DParentSwipeStart = null;
  document.addEventListener('pointerdown', onMax3DParentPointerDown, true);
  document.addEventListener('pointerup', onMax3DParentPointerUp, true);
  document.addEventListener('touchstart', onMax3DParentTouchStart, { capture: true, passive: true });
  document.addEventListener('touchend', onMax3DParentTouchEnd, { capture: true, passive: true });
  if (window.Sho1re1Drive && window.Sho1re1Drive.pauseFor3D) window.Sho1re1Drive.pauseFor3D();
}
let max3DParentSwipeStart = null;
function isMax3DSwipeDown(start, end) {
  if (!start || !end) return false;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return dy > 48 && dy > Math.abs(dx) * 1.12;
}
function onMax3DParentPointerDown(event) {
  if (event.isPrimary === false) return;
  max3DParentSwipeStart = { x: event.clientX, y: event.clientY };
}
function onMax3DParentPointerUp(event) {
  const start = max3DParentSwipeStart;
  max3DParentSwipeStart = null;
  if (max3DExperienceFrame && isMax3DSwipeDown(start, { x: event.clientX, y: event.clientY })) finishMax3DExit();
}
function onMax3DParentTouchStart(event) {
  if (event.touches.length !== 1) { max3DParentSwipeStart = null; return; }
  max3DParentSwipeStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
}
function onMax3DParentTouchEnd(event) {
  const start = max3DParentSwipeStart;
  max3DParentSwipeStart = null;
  if (!event.changedTouches.length || !max3DExperienceFrame) return;
  const touch = event.changedTouches[0];
  if (isMax3DSwipeDown(start, { x: touch.clientX, y: touch.clientY })) finishMax3DExit();
}
function exitMax3DExperience() {
  if (!max3DExperienceFrame) return;
  document.removeEventListener('pointerdown', onMax3DParentPointerDown, true);
  document.removeEventListener('pointerup', onMax3DParentPointerUp, true);
  document.removeEventListener('touchstart', onMax3DParentTouchStart, true);
  document.removeEventListener('touchend', onMax3DParentTouchEnd, true);
  max3DParentSwipeStart = null;
  window.removeEventListener('resize', max3DExperienceFrame.update3DOrientation);
  window.removeEventListener('orientationchange', max3DExperienceFrame.update3DOrientation);
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (_) {}
  max3DExperienceFrame.overlay.remove();
  const photoSwipe = document.getElementById('photoSwipePlugin');
  if (photoSwipe) {
    photoSwipe.removeAttribute('inert');
    photoSwipe.removeAttribute('aria-hidden');
  }
  max3DExperienceFrame.mapContainer.style.display = max3DExperienceFrame.previousMapDisplay;
  max3DSuspendedLayers.forEach(layer => {
    try { if (!map.hasLayer(layer)) map.addLayer(layer); } catch (_) {}
  });
  max3DSuspendedLayers = [];
  max3DHandlerStates.forEach(({name,enabled}) => {
    if (enabled && map[name] && map[name].enable) map[name].enable();
  });
  max3DHandlerStates = [];
  max3DExperienceFrame = null;
  document.body.classList.remove('sho-max-3d-experience', 'sho-max-3d-landscape');
  if (window.Sho1re1Drive && window.Sho1re1Drive.resumeFrom3D) window.Sho1re1Drive.resumeFrom3D();
  requestAnimationFrame(() => map.invalidateSize({ pan: false }));
}
function finishMax3DExit() {
  if (!max3DExperienceFrame) return;
  exitMax3DExperience();
  // Keep PhotoSwipe in sync with the restored map: return from the 3D slide
  // to the preceding normal MAX slide for every exit gesture.
  window.dispatchEvent(new Event('sho1re1:max3d-exit'));
}
// Let Drive recovery close a suspended 3D layer through its owner.
window.Sho1re1ExitMax3DExperience = finishMax3DExit;

window.addEventListener('message', event => {
  if (!max3DExperienceFrame || event.source !== max3DExperienceFrame.frame.contentWindow) return;
  if (!event.data || event.data.type !== 'sho1re1:max3d-exit') return;
  finishMax3DExit();
});

function cancelMapSkinHold() {
  clearTimeout(mapSkinHoldTimer);
  mapSkinHoldTimer = null;
  mapSkinPointerDown = false;
}

toggleBtn.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  mapSkinPointerDown = true;
  mapSkinHoldTriggered = false;
  clearTimeout(mapSkinHoldTimer);
  mapSkinHoldTimer = setTimeout(() => {
    if (!mapSkinPointerDown) return;
    mapSkinHoldTriggered = true;
    toggleBlank3DMode();
  }, 600);
});

['pointerup', 'pointercancel', 'pointerleave'].forEach(type => {
  toggleBtn.addEventListener(type, cancelMapSkinHold);
});

function cycleMapSkin() {
  map.removeLayer(modes[currentMode]);
  currentMode = (currentMode + 1) % modes.length;
  modes[currentMode].addTo(map);
  applyMapFilter();
}

window.Sho1re1MapSkin = {
  cycle: cycleMapSkin,
  toggleBlank3D: toggleBlank3DMode,
  enter3DExperience: enterMax3DExperience,
  exit3DExperience: exitMax3DExperience
};

toggleBtn.onclick = () => {
  if (mapSkinHoldTriggered) {
    mapSkinHoldTriggered = false;
    return;
  }
  cycleMapSkin();
};

applyMapFilter();

/* Load the YouTube player only when a media card is actually used. */
let youtubePlayerPromise = null;
function ensureYouTubePlayer() {
  if (window.Sho1re1PreviewYouTube && window.Sho1re1PlayYouTube) return Promise.resolve();
  if (youtubePlayerPromise) return youtubePlayerPromise;

  youtubePlayerPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './youtube-player.js?v=20261202watchpage1';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      youtubePlayerPromise = null;
      reject(new Error('YouTube player could not be loaded'));
    };
    document.head.appendChild(script);
  });

  return youtubePlayerPromise;
}

/* Helper for navigating to place link */
function openPlaceLink(place) {
  if (!place) return;
  if (place.contentKind) {
    if (window.Sho1re1PlayYouTube &&
        window.Sho1re1PlayYouTube(place.link, place.title, place.contentKind)) return;
    if (!window.Sho1re1PlayYouTube) {
      ensureYouTubePlayer().then(() => {
        if (window.Sho1re1PlayYouTube &&
            window.Sho1re1PlayYouTube(place.link, place.title, place.contentKind)) return;
        if (place.link) window.location.href = place.link;
      }).catch(() => {
        if (place.link) window.location.href = place.link;
      });
      return;
    }
  }
  if (place.link) window.location.href = place.link;
}

/* =========================
RENDER MAP & CAROUSEL FUNCTION
========================= */
function sho1re1SafeImageUrl(value) {
  try {
    const url = new URL(String(value || ''), document.baseURI);
    return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
  } catch (_) {
    return '';
  }
}

function sho1re1EscapeAttribute(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function sho1re1RenderCardAnalytics(stats, data) {
  if (!stats) return;
  const values = [
    { key: 'views', value: data.views, path: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z' },
    { key: 'likes', value: data.likes, path: 'M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.8 2.4Z' },
    { key: 'shares', value: data.shares, path: 'M14 3l7 7-7 7v-4c-5 0-8 2-10 6 0-7 3-11 10-11V3Z' }
  ];
  stats.replaceChildren();
  values.forEach(item => {
    const row = document.createElement('span');
    row.className = 'sho-analytics-stat sho-analytics-' + item.key;
    row.setAttribute('aria-label', item.key);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', item.path);
    icon.appendChild(path);
    const count = document.createElement('span');
    count.textContent = Number(item.value || 0).toLocaleString();
    row.append(icon, count);
    stats.appendChild(row);
  });
}


/* =========================================================
   VIEWPORT-DRIVEN CAROUSEL FEED
   The map index supplies lightweight marker/filter data. Full
   post records are fetched from D1 in groups of ten only when
   their placeholder cards approach the carousel viewport.
========================================================= */
var SHO1RE1_CAROUSEL_BATCH_SIZE = 10;
var sho1re1FeedDetails = window.Sho1re1FeedDetails instanceof Map
  ? window.Sho1re1FeedDetails : new Map();
window.Sho1re1FeedDetails = sho1re1FeedDetails;
var sho1re1FeedBatchRequests = new Map();
var sho1re1FeedObserver = null;
var sho1re1FeedRenderToken = 0;

function sho1re1CreateFeedPlaceholder(place, index) {
  var card = document.createElement('div');
  card.className = 'card sho-card-loading';
  card.dataset.postId = String(place && place.id || '');
  card.dataset.feedIndex = String(index);
  card.setAttribute('role', 'status');
  card.setAttribute('aria-label', 'Loading post');
  card.setAttribute('aria-busy', 'true');

  var save = document.createElement('span');
  save.className = 'sho-card-load-save';
  var copy = document.createElement('span');
  copy.className = 'sho-card-load-copy';
  var line1 = document.createElement('span');
  line1.className = 'sho-card-load-line sho-card-load-line-title';
  var line2 = document.createElement('span');
  line2.className = 'sho-card-load-line';
  copy.append(line1, line2);
  card.append(save, copy);
  return card;
}

function sho1re1ObserveLoadedCard(card, place) {
  if (!card || !place || !window.Sho1re1PostAnalytics ||
      typeof window.Sho1re1PostAnalytics.observe !== 'function') return;
  var postId = String(place.analyticsPostId || place.id || '');
  if (!postId) return;
  var stats = card.querySelector('.card-analytics-counts');
  if (!stats) return;
  var observer = window.Sho1re1PostAnalytics.observe(card, postId, function(data) {
    sho1re1RenderCardAnalytics(stats, data);
  });
  if (observer) carouselAnalyticsObservers.push(observer);
}

function sho1re1BuildLoadedCarouselCard(fullRecord, index) {
  var base = activePlaces[index] || {};
  var place = Object.assign({}, base, fullRecord || {});
  place.id = String(base.id == null ? (fullRecord && fullRecord.id || '') : base.id);
  if (!place.contentKind && base.contentKind) place.contentKind = base.contentKind;

  var latitude = Number(place && place.lat);
  var longitude = Number(place && place.lng);
  var hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  var imageUrl = sho1re1SafeImageUrl(place && place.image);
  var titleText = String(place && place.title || '');
  var mediaClass = place.contentKind === 'reel' ? 'media-reel' :
    (place.contentKind === 'long_form' ? 'media-video' :
    (place.contentKind === 'post' ? 'media-post' : ''));

  var card = document.createElement('div');
  card.className = 'card' + (mediaClass ? ' ' + mediaClass : '');
  if (activeIndex === index) card.classList.add('active');
  card.dataset.postId = String(place.id);
  card.dataset.feedIndex = String(index);
  card.setAttribute('aria-busy', 'false');

  var saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'card-save-btn' + (savedPlacesMap.has(place.id) ? ' is-saved' : '');
  saveButton.setAttribute('aria-label', 'Save ' + (titleText || 'place'));
  saveButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>';

  var image = document.createElement('img');
  image.loading = 'lazy';
  image.decoding = 'async';
  image.fetchPriority = 'low';
  image.alt = titleText;
  if (imageUrl) image.src = imageUrl;
  var imageMask = document.createElement('div');
  imageMask.className = 'card-image-mask';
  imageMask.appendChild(image);

  var overlay = document.createElement('div');
  overlay.className = 'card-overlay';
  var titleNode = document.createElement('div');
  titleNode.className = 'card-title';
  titleNode.textContent = titleText;
  var typeNode = document.createElement('div');
  typeNode.className = 'card-type';
  typeNode.textContent = place.contentKind
    ? String(place.contentKind).replace('_', ' ')
    : String(place.type || '');
  var subtypeNode = document.createElement('div');
  subtypeNode.className = 'card-sub';
  subtypeNode.textContent = String(place.subtype || '');
  overlay.append(titleNode, typeNode, subtypeNode);

  var hasProduct = !!(place.product_title && place.product_image && place.product_link);
  if (hasProduct) {
    var productButton = document.createElement('button');
    productButton.type = 'button';
    productButton.className = 'sho1re1-product-button';
    productButton.setAttribute('aria-label', 'View attached product');
    productButton.title = 'View product';
    productButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    productButton.addEventListener('click', function(event) {
      event.preventDefault();
      event.stopPropagation();
      if (window.Sho1re1OpenProductPopup) {
        window.Sho1re1OpenProductPopup({
          title: place.product_title,
          image: place.product_image,
          link: place.product_link
        });
      }
    });
    card.appendChild(productButton);
  }

  var analyticsId = String(place.analyticsPostId || place.id || '');
  if (window.Sho1re1PostAnalytics && analyticsId) {
    var analyticsActions = document.createElement('div');
    analyticsActions.className = 'sho1re1-card-analytics';
    var likeButton = document.createElement('button');
    likeButton.type = 'button';
    likeButton.className = 'card-like-btn';
    likeButton.dataset.analyticsPostId = analyticsId;
    likeButton.setAttribute('aria-label', 'Like post');
    likeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.8 2.4Z"/></svg>';
    var analyticsStats = document.createElement('span');
    analyticsStats.className = 'card-analytics-counts';
    sho1re1RenderCardAnalytics(analyticsStats, place);
    likeButton.addEventListener('click', async function(event) {
      event.preventDefault();
      event.stopPropagation();
      likeButton.disabled = true;
      try {
        var data = await window.Sho1re1PostAnalytics.track(
          analyticsId,
          likeButton.classList.contains('is-liked') ? 'unlike' : 'like'
        );
        likeButton.classList.toggle('is-liked', !!Number(data.liked));
        likeButton.setAttribute('aria-label',
          (Number(data.liked) ? 'Unlike' : 'Like') + ' post · ' + Number(data.likes || 0));
        sho1re1RenderCardAnalytics(analyticsStats, data);
      } catch (_) {
      } finally {
        likeButton.disabled = false;
      }
    });
    analyticsActions.appendChild(likeButton);
    overlay.append(analyticsActions, analyticsStats);
  }

  card.append(saveButton, imageMask, overlay);

  var authorPicture = sho1re1SafeImageUrl(place && place.author_picture);
  var authorEmail = String(place && (
    place.email || place.author_email || place.authorEmail ||
    place.user_email || place.userEmail || place.creator_email || place.creatorEmail
  ) || '').trim();
  if (authorPicture && /^https:\/\//i.test(authorPicture)) {
    var authorAvatar = document.createElement('img');
    authorAvatar.className = 'card-author-avatar' +
      (window.Sho1re1NearbySort && window.Sho1re1NearbySort.isFollowed &&
        window.Sho1re1NearbySort.isFollowed(place) ? ' is-followed' : '');
    authorAvatar.src = authorPicture;
    authorAvatar.dataset.authorEmail = authorEmail.toLowerCase();
    authorAvatar.alt = String(place.author_name || place.authorName || 'Post author');
    authorAvatar.title = String(place.author_name || place.authorName || '');
    authorAvatar.loading = 'lazy';
    authorAvatar.decoding = 'async';
    authorAvatar.referrerPolicy = 'no-referrer';
    authorAvatar.addEventListener('error', function() {
      var button = authorAvatar.closest('.card-author-avatar-button');
      if (button) button.remove();
      else authorAvatar.remove();
    }, { once: true });

    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorEmail)) {
      var profileButton = document.createElement('button');
      profileButton.type = 'button';
      profileButton.className = 'card-author-avatar-button';
      profileButton.setAttribute('aria-label',
        'Open profile for ' + String(place.author_name || place.authorName || 'post author'));
      profileButton.appendChild(authorAvatar);
      profileButton.addEventListener('click', function(event) {
        event.preventDefault();
        event.stopPropagation();
        var profileUrl = new URL('./user-profile.html', window.location.href);
        profileUrl.searchParams.set('email', authorEmail);
        profileUrl.searchParams.set('picture', authorPicture);
        window.location.href = profileUrl.href;
      });
      card.appendChild(profileButton);
    } else {
      card.appendChild(authorAvatar);
    }
  }

  setupCardSave(saveButton, place);
  card.onclick = function(event) {
    if (event.target.closest('.card-save-btn,.card-like-btn,.card-author-avatar-button,.sho1re1-product-button')) return;
    setActive(index);

    if (place.contentKind) {
      var showPreview = function() {
        if (!card.isConnected || !card.classList.contains('active') ||
            !window.Sho1re1PreviewYouTube) return;
        var preview = card.querySelector('.sho1re1-card-preview');
        if (!preview) {
          preview = document.createElement('div');
          preview.className = 'sho1re1-card-preview';
          card.appendChild(preview);
        }
        window.Sho1re1PreviewYouTube(place.link, preview);
      };
      if (window.Sho1re1PreviewYouTube) showPreview();
      else ensureYouTubePlayer().then(showPreview).catch(function() {});
    } else if (window.Sho1re1StopYouTubePreview) {
      window.Sho1re1StopYouTubePreview();
    }

    var targetMarker = markerMap.get(index);
    if (targetMarker && hasCoordinates) {
      clusterLayer.zoomToShowLayer(targetMarker, function() {
        map.panTo(Sho1re1World.nearestCopy([latitude, longitude]), {
          animate: true, duration: 0.45
        });
      });
    } else if (hasCoordinates) {
      map.flyTo(Sho1re1World.nearestCopy([latitude, longitude]), 16, {
        animate: true, duration: 0.8
      });
    }
  };

  if (place.contentKind) {
    card.ondblclick = function(event) {
      if (event.target.closest('.card-save-btn,.card-like-btn,.card-author-avatar-button')) return;
      event.preventDefault();
      event.stopPropagation();
      openPlaceLink(place);
    };
  }
  return card;
}

function sho1re1ReplaceFeedPlaceholder(index, renderToken) {
  if (renderToken !== sho1re1FeedRenderToken) return;
  var details = sho1re1FeedDetails.get(String(activePlaces[index] && activePlaces[index].id || ''));
  var placeholder = cardRefs[index];
  if (!details || !placeholder || !placeholder.isConnected ||
      !placeholder.classList.contains('sho-card-loading')) return;

  var card = sho1re1BuildLoadedCarouselCard(details, index);
  if (sho1re1FeedObserver) {
    try { sho1re1FeedObserver.unobserve(placeholder); } catch (_) {}
  }
  placeholder.replaceWith(card);
  cardRefs[index] = card;
  sho1re1ObserveLoadedCard(card, details);
}

function sho1re1EnsureCarouselBatch(startIndex, renderToken) {
  var ids = activePlaces.slice(startIndex, startIndex + SHO1RE1_CAROUSEL_BATCH_SIZE)
    .map(function(place) { return String(place && place.id || ''); })
    .filter(Boolean);
  if (!ids.length) return Promise.resolve([]);

  var missing = ids.filter(function(id) { return !sho1re1FeedDetails.has(id); });
  var requestKey = missing.join('\u001f');
  var request = Promise.resolve();

  if (missing.length) {
    request = sho1re1FeedBatchRequests.get(requestKey);
    if (!request) {
      if (typeof window.Sho1re1FetchFeedByIds !== 'function') {
        return Promise.reject(new Error('The batched feed API is not available yet.'));
      }
      request = window.Sho1re1FetchFeedByIds(missing).then(function(items) {
        items.forEach(function(item) {
          if (item && item.id != null) sho1re1FeedDetails.set(String(item.id), item);
        });
        return items;
      }).finally(function() {
        sho1re1FeedBatchRequests.delete(requestKey);
      });
      sho1re1FeedBatchRequests.set(requestKey, request);
    }
  }

  return request.then(function() {
    if (renderToken !== sho1re1FeedRenderToken) return [];
    for (var offset = 0; offset < ids.length; offset++) {
      sho1re1ReplaceFeedPlaceholder(startIndex + offset, renderToken);
    }
    return ids;
  }).catch(function(error) {
    if (renderToken === sho1re1FeedRenderToken) {
      for (var offset = 0; offset < ids.length; offset++) {
        var placeholder = cardRefs[startIndex + offset];
        if (placeholder && placeholder.classList.contains('sho-card-loading')) {
          placeholder.setAttribute('aria-label', 'Post could not load. Tap to retry.');
          placeholder.replaceChildren();
          var retryButton = document.createElement('button');
          retryButton.type = 'button';
          retryButton.className = 'sho-card-load-retry';
          retryButton.textContent = 'Tap to retry';
          retryButton.addEventListener('click', function(event) {
            event.preventDefault();
            event.stopPropagation();
            sho1re1EnsureCarouselBatch(
              Math.floor((startIndex + offset) / SHO1RE1_CAROUSEL_BATCH_SIZE) * SHO1RE1_CAROUSEL_BATCH_SIZE,
              renderToken
            );
          });
          placeholder.appendChild(retryButton);
        }
      }
    }
    console.warn('Sho1re1 carousel batch could not be loaded:', error);
    return [];
  });
}

function sho1re1RenderMapAndCarouselLazy() {
  sho1re1FeedRenderToken++;
  var renderToken = sho1re1FeedRenderToken;
  if (sho1re1FeedObserver) {
    try { sho1re1FeedObserver.disconnect(); } catch (_) {}
    sho1re1FeedObserver = null;
  }
  carouselAnalyticsObservers.forEach(function(observer) {
    try { observer.disconnect(); } catch (_) {}
  });
  carouselAnalyticsObservers = [];
  if (window.Sho1re1StopYouTubePreview) window.Sho1re1StopYouTubePreview();
  carousel.replaceChildren();
  clusterLayer.clearLayers();
  cardRefs = new Array(activePlaces.length);
  markerMap.clear();
  activeIndex = -1;

  if (!activePlaces.length) return;

  var fragment = document.createDocumentFragment();
  var markersToAdd = [];

  activePlaces.forEach(function(place, index) {
    var placeholder = sho1re1CreateFeedPlaceholder(place, index);
    cardRefs[index] = placeholder;
    fragment.appendChild(placeholder);

    var latitude = Number(place && place.lat);
    var longitude = Number(place && place.lng);
    var hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
    if (!hasCoordinates) return;

    var imageUrl = sho1re1SafeImageUrl(place && place.image);
    var mediaClass = place.contentKind === 'reel' ? 'media-reel' :
      (place.contentKind === 'long_form' ? 'media-video' :
      (place.contentKind === 'post' ? 'media-post' : ''));
    var hasProduct = !!(place.product_title && place.product_image && place.product_link);
    var markerWidth = place.contentKind === 'reel' ? 45 : 80;
    var markerHeight = place.contentKind === 'long_form' ? 45 : 80;
    var markerImage = imageUrl
      ? '<img src="' + sho1re1EscapeAttribute(imageUrl) + '" loading="lazy" decoding="async" fetchpriority="low" alt="">'
      : '';
    var markerProductButton = hasProduct
      ? '<button type="button" class="sho1re1-product-marker-button" aria-label="View attached product" title="View product" data-product-title="' + sho1re1EscapeAttribute(place.product_title) + '" data-product-image="' + sho1re1EscapeAttribute(place.product_image) + '" data-product-link="' + sho1re1EscapeAttribute(place.product_link) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>'
      : '';
    var customIcon = L.divIcon({
      html: '<div class="custom-marker ' + mediaClass + '">' + markerImage + markerProductButton + '</div>',
      className: 'sho-map-post-marker',
      iconSize: [markerWidth, markerHeight],
      iconAnchor: [markerWidth / 2, markerHeight / 2]
    });
    var marker = L.marker(
      Sho1re1World.nearestCopy([latitude, longitude]),
      { icon: customIcon, place: place }
    );

    marker.on('add', function() {
      var element = marker.getElement();
      var button = element && element.querySelector('.sho1re1-product-marker-button');
      if (button && !button.dataset.bound) {
        button.dataset.bound = '1';
        button.addEventListener('click', function(event) {
          event.preventDefault();
          event.stopPropagation();
          if (window.Sho1re1OpenProductPopup) {
            window.Sho1re1OpenProductPopup({
              title: button.dataset.productTitle,
              image: button.dataset.productImage,
              link: button.dataset.productLink
            });
          }
        });
        if (L.DomEvent) L.DomEvent.disableClickPropagation(button);
      }
    });
    marker.on('click', function(event) {
      if (L.DomEvent) L.DomEvent.stopPropagation(event);
      if (event.originalEvent && event.originalEvent.target &&
          event.originalEvent.target.closest('.sho1re1-product-marker-button')) return;
      setActive(index);
      if (place.contentKind) return;
      if (!document.body.classList.contains('sho-map-only')) {
        var targetCard = cardRefs[index];
        if (targetCard) targetCard.scrollIntoView({
          behavior: 'smooth', block: 'nearest', inline: 'center'
        });
      }
    });

    markersToAdd.push(marker);
    markerMap.set(index, marker);
  });

  carousel.appendChild(fragment);
  if (markersToAdd.length) clusterLayer.addLayers(markersToAdd);

  if ('IntersectionObserver' in window) {
    sho1re1FeedObserver = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (!entry.isIntersecting) return;
        var index = Number(entry.target.dataset.feedIndex);
        if (!Number.isInteger(index) || index < 0) return;
        var batchStart = Math.floor(index / SHO1RE1_CAROUSEL_BATCH_SIZE) * SHO1RE1_CAROUSEL_BATCH_SIZE;
        sho1re1EnsureCarouselBatch(batchStart, renderToken);
      });
    }, {
      root: carousel,
      rootMargin: '0px 320px 0px 320px',
      threshold: 0.01
    });
    cardRefs.forEach(function(card) { sho1re1FeedObserver.observe(card); });
  } else {
    sho1re1EnsureCarouselBatch(0, renderToken);
  }

  // Always hydrate the first ten posts. Later ten-post slices are triggered
  // by their placeholders entering the horizontal carousel's preload window.
  sho1re1EnsureCarouselBatch(0, renderToken);
  setActive(0);
}

function renderMapAndCarousel() {
  if (window.Sho1re1MapIndexMode === true) return sho1re1RenderMapAndCarouselLazy();
  // Release view observers before replacing carousel cards. Marker cards never
  // receive observers; analytics views belong only to visible carousel cards.
  carouselAnalyticsObservers.forEach(observer => {
    try { observer.disconnect(); } catch (_) {}
  });
  carouselAnalyticsObservers = [];
  // Release any selected media player before its card host is discarded.
  if (window.Sho1re1StopYouTubePreview) window.Sho1re1StopYouTubePreview();
  carousel.replaceChildren();
  clusterLayer.clearLayers();
  cardRefs = [];
  markerMap.clear();
  activeIndex = -1;

  if (activePlaces.length === 0) return;

  // Batch DOM insertion and MarkerCluster work to avoid repeated layout and
  // cluster recalculation while rendering large place/media collections.
  const cardFragment = document.createDocumentFragment();
  const markersToAdd = [];

  activePlaces.forEach((place, idx) => {
    const latitude = Number(place && place.lat);
    const longitude = Number(place && place.lng);
    const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
    const imageUrl = sho1re1SafeImageUrl(place && place.image);
    const title = String(place && place.title || '');
    const mediaClass = place.contentKind === 'reel' ? 'media-reel' :
      (place.contentKind === 'long_form' ? 'media-video' :
      (place.contentKind === 'post' ? 'media-post' : ''));

    // Build user-controlled text with textContent instead of interpolating
    // database values into HTML attributes or markup.
    const card = document.createElement('div');
    card.className = 'card' + (mediaClass ? ' ' + mediaClass : '');
    card.dataset.postId = String(place.id);

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'card-save-btn' + (savedPlacesMap.has(place.id) ? ' is-saved' : '');
    saveButton.setAttribute('aria-label', 'Save ' + (title || 'place'));
    saveButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>';

    const image = document.createElement('img');
    if (imageUrl) image.src = imageUrl;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.alt = title;
    const imageMask = document.createElement('div');
    imageMask.className = 'card-image-mask';
    imageMask.appendChild(image);

    const overlay = document.createElement('div');
    overlay.className = 'card-overlay';
    const titleNode = document.createElement('div');
    titleNode.className = 'card-title';
    titleNode.textContent = title;
    const typeNode = document.createElement('div');
    typeNode.className = 'card-type';
    typeNode.textContent = place.contentKind
      ? String(place.contentKind).replace('_', ' ')
      : String(place.type || '');
    const subtypeNode = document.createElement('div');
    subtypeNode.className = 'card-sub';
    subtypeNode.textContent = String(place.subtype || '');
    overlay.append(titleNode, typeNode, subtypeNode);
    const hasProduct=!!(place.product_title&&place.product_image&&place.product_link);
    if(hasProduct){const productButton=document.createElement('button');productButton.type='button';productButton.className='sho1re1-product-button';productButton.setAttribute('aria-label','View attached product');productButton.title='View product';productButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';productButton.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();if(window.Sho1re1OpenProductPopup)window.Sho1re1OpenProductPopup({title:place.product_title,image:place.product_image,link:place.product_link});});card.appendChild(productButton);}
    const analyticsId=String(place.analyticsPostId||place.id||"");
    let analyticsStats=null;
    if(window.Sho1re1PostAnalytics&&analyticsId){
      const analyticsActions=document.createElement('div');
      analyticsActions.className='sho1re1-card-analytics';
      const likeButton=document.createElement('button');
      likeButton.type='button';likeButton.className='card-like-btn';likeButton.dataset.analyticsPostId=analyticsId;likeButton.setAttribute('aria-label','Like post');
      likeButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.8 2.4Z"/></svg>';
      likeButton.addEventListener('click',async e=>{
        e.preventDefault();e.stopPropagation();likeButton.disabled=true;
        try{const d=await window.Sho1re1PostAnalytics.track(analyticsId,likeButton.classList.contains('is-liked')?'unlike':'like');likeButton.classList.toggle('is-liked',!!Number(d.liked));likeButton.setAttribute('aria-label',(Number(d.liked)?'Unlike':'Like')+' post · '+Number(d.likes||0));if(analyticsStats)sho1re1RenderCardAnalytics(analyticsStats,d);}catch(_){ }finally{likeButton.disabled=false;}
      });
      analyticsStats=document.createElement('span');analyticsStats.className='card-analytics-counts';
      sho1re1RenderCardAnalytics(analyticsStats,place);
      analyticsActions.appendChild(likeButton);
      overlay.append(analyticsActions,analyticsStats);
    }
    card.append(saveButton, imageMask, overlay);
    const authorPicture = sho1re1SafeImageUrl(place && place.author_picture);
    const authorEmail = String(place && (place.email || place.author_email || place.authorEmail || place.user_email || place.userEmail || place.creator_email || place.creatorEmail) || '').trim();
    if (authorPicture && /^https:\/\//i.test(authorPicture)) {
      const authorAvatar = document.createElement('img');
      authorAvatar.className = 'card-author-avatar' +
        (window.Sho1re1NearbySort && window.Sho1re1NearbySort.isFollowed &&
          window.Sho1re1NearbySort.isFollowed(place) ? ' is-followed' : '');
      authorAvatar.src = authorPicture;
      authorAvatar.dataset.authorEmail = authorEmail.toLowerCase();
      authorAvatar.alt = String(place.author_name || place.authorName || 'Post author');
      authorAvatar.title = String(place.author_name || place.authorName || '');
      authorAvatar.loading = 'lazy';
      authorAvatar.decoding = 'async';
      authorAvatar.referrerPolicy = 'no-referrer';
      authorAvatar.addEventListener('error', () => {
        const button = authorAvatar.closest('.card-author-avatar-button');
        if (button) button.remove();
        else authorAvatar.remove();
      }, { once: true });

      // Keep profile navigation separate from the map card's normal selection.
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorEmail)) {
        const profileButton = document.createElement('button');
        profileButton.type = 'button';
        profileButton.className = 'card-author-avatar-button';
        profileButton.setAttribute('aria-label', 'Open profile for ' + String(place.author_name || place.authorName || 'post author'));
        profileButton.appendChild(authorAvatar);
        profileButton.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          const profileUrl = new URL('./user-profile.html', window.location.href);
          profileUrl.searchParams.set('email', authorEmail);
          profileUrl.searchParams.set('picture', authorPicture);
          window.location.href = profileUrl.href;
        });
        card.appendChild(profileButton);
      } else {
        card.appendChild(authorAvatar);
      }
    }

    setupCardSave(saveButton, place);

    // A single click selects/focuses every card just like a place card.
    card.onclick = (e) => {
      if (e.target.closest('.card-save-btn,.card-like-btn,.card-author-avatar-button')) return;
      setActive(idx);

      if (place.contentKind) {
        const showPreview = () => {
          if (!card.isConnected || !card.classList.contains('active') ||
              !window.Sho1re1PreviewYouTube) return;
          let preview = card.querySelector('.sho1re1-card-preview');
          if (!preview) {
            preview = document.createElement('div');
            preview.className = 'sho1re1-card-preview';
            card.appendChild(preview);
          }
          window.Sho1re1PreviewYouTube(place.link, preview);
        };
        if (window.Sho1re1PreviewYouTube) showPreview();
        else ensureYouTubePlayer().then(showPreview).catch(() => {});
      } else if (window.Sho1re1StopYouTubePreview) {
        window.Sho1re1StopYouTubePreview();
      }

      const targetMarker = markerMap.get(idx);
      if (targetMarker && hasCoordinates) {
        // Reveal the exact marker even when it is buried inside a dense cluster.
        clusterLayer.zoomToShowLayer(targetMarker, () => {
          map.panTo(Sho1re1World.nearestCopy([latitude, longitude]), { animate: true, duration: 0.45 });
        });
      } else if (hasCoordinates) {
        map.flyTo(Sho1re1World.nearestCopy([latitude, longitude]), 16, { animate: true, duration: 0.8 });
      }
    };

    // Media opens only on a deliberate double click.
    if (place.contentKind) {
      card.ondblclick = (e) => {
        if (e.target.closest('.card-save-btn,.card-like-btn,.card-author-avatar-button')) return;
        e.preventDefault();
        e.stopPropagation();
        openPlaceLink(place);
      };
    }

    cardFragment.appendChild(card);
    cardRefs.push(card);

    // Records without valid coordinates remain available as cards/media but
    // are excluded from Leaflet markers to avoid invalid map positions.
    if (hasCoordinates) {
      const markerWidth = place.contentKind === 'reel' ? 45 : 80;
      const markerHeight = place.contentKind === 'long_form' ? 45 : 80;
      const markerMediaClass = place.contentKind === 'reel' ? 'media-reel' :
        (place.contentKind === 'long_form' ? 'media-video' :
        (place.contentKind === 'post' ? 'media-post' : ''));
      const markerImage = imageUrl
        ? '<img src="' + sho1re1EscapeAttribute(imageUrl) + '" loading="lazy" decoding="async" fetchpriority="low" alt="">'
        : '';
      const markerProductButton=hasProduct?'<button type="button" class="sho1re1-product-marker-button" aria-label="View attached product" title="View product" data-product-title="'+sho1re1EscapeAttribute(place.product_title)+'" data-product-image="'+sho1re1EscapeAttribute(place.product_image)+'" data-product-link="'+sho1re1EscapeAttribute(place.product_link)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>':'';
      const customIcon = L.divIcon({
        html: '<div class="custom-marker ' + markerMediaClass + '">' + markerImage + markerProductButton + '</div>',
        className: 'sho-map-post-marker',
        iconSize: [markerWidth, markerHeight],
        iconAnchor: [markerWidth / 2, markerHeight / 2]
      });

      const marker = L.marker(
        Sho1re1World.nearestCopy([latitude, longitude]),
        { icon: customIcon, place: place }
      );

      marker.on('add',function(){const markerElement=marker.getElement(),button=markerElement&&markerElement.querySelector('.sho1re1-product-marker-button');if(button&&!button.dataset.bound){button.dataset.bound='1';button.addEventListener('click',function(event){event.preventDefault();event.stopPropagation();if(window.Sho1re1OpenProductPopup)window.Sho1re1OpenProductPopup({title:button.dataset.productTitle,image:button.dataset.productImage,link:button.dataset.productLink});});if(L.DomEvent)L.DomEvent.disableClickPropagation(button);}});
      marker.on('click', (e) => {
        if (L.DomEvent) L.DomEvent.stopPropagation(e);
        if(e.originalEvent&&e.originalEvent.target&&e.originalEvent.target.closest('.sho1re1-product-marker-button'))return;
        setActive(idx);
        if (place.contentKind) return;
        if (!document.body.classList.contains('sho-map-only')) {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      });

      markersToAdd.push(marker);
      markerMap.set(idx, marker);
    }
  });

  carousel.appendChild(cardFragment);

  // Count a view only after a post card is actually visible in the Explore
  // carousel. Do not observe Leaflet markers or marker popups.
  if (window.Sho1re1PostAnalytics && typeof window.Sho1re1PostAnalytics.observe === 'function') {
    cardRefs.forEach((card, index) => {
      const place = activePlaces[index];
      const postId = String(place && (place.analyticsPostId || place.id) || '');
      if (!postId) return;
      const stats = card.querySelector('.card-analytics-counts');
      const observer = window.Sho1re1PostAnalytics.observe(card, postId, data => {
        sho1re1RenderCardAnalytics(stats,data);
      });
      if (observer) carouselAnalyticsObservers.push(observer);
    });
  }

  if (markersToAdd.length) clusterLayer.addLayers(markersToAdd);

  // Activate first card only after its markers have entered the cluster layer.
  setActive(0);
}
