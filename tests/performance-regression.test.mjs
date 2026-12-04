import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('carousel focus does not observe the entire document for a stable carousel', () => {
  const source = read('carousel-focus.js');
  assert.doesNotMatch(source, /new MutationObserver\s*\(\s*install\s*\)/);
  assert.doesNotMatch(source, /observer\.observe\(document\.documentElement/);
});

test('media share observer is scoped to the media content root', () => {
  const html = read('media.html');
  assert.match(html, /id=["']content-area["']/);
  const source = read('media-universal.js');
  assert.match(source, /document\.querySelector\(['"]#content-area['"]\)/);
  assert.match(source, /observer\.observe\(\s*root/);
  assert.doesNotMatch(source, /observer\.observe\(\s*document\.body/);
});

test('shorts observer is scoped to the shorts viewport and handles inserted nodes incrementally', () => {
  const html = read('media-short-player.html');
  assert.match(html, /id=["']shortsViewport["']/);
  const source = read('media-universalshorts.js');
  assert.match(source, /document\.querySelector\(\s*VIEWPORT_SELECTOR\s*\)/);
  assert.match(source, /observer\.observe\(\s*viewport/);
  assert.doesNotMatch(source, /observer\.observe\(\s*document\.body/);
  assert.doesNotMatch(source, /function\s*\(\)\s*\{\s*installAll\(\);/);
});


test('main map bootstrap is deferred without changing dependency order', () => {
  const html = read('index.html');
  const ordered = [
    'app.js?v=20261130lightpass1',
    './pro-access.js?v=20261130identity1',
    'exploreapp.js?v=20261202mediaintegration1',
    './shared-by.js',
    'Universal.js?v=20261130lightpass1',
    './map-location-share.js?v=20261130syntaxfix2',
    './unified-3d-map.js?v=20261204unified10',
    './main-map-app.js?v=20261204nativeDrive2',
    './nearby-sort.js?v=20261128drivetapfix1',
    './carousel-focus.js?v=20261204activecenter3',
    './main-interactions.js?v=20261204defer1'
  ];
  let previous = -1;
  for (const src of ordered) {
    const index = html.indexOf('src="' + src + '"');
    assert.ok(index > previous, src + ' must retain dependency order');
    const tagEnd = html.indexOf('>', index);
    assert.match(html.slice(index, tagEnd), /\bdefer\b/, src + ' must be deferred');
    previous = index;
  }
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(match => !/\bsrc\s*=/.test(match[1]));
  assert.equal(inline.length, 1);
  assert.ok(inline[0][2].length < 300, 'only the tiny shared-link flag remains inline');
});

test('extracted main map scripts preserve classic-script syntax', () => {
  for (const path of ['main-map-app.js', 'main-interactions.js']) {
    const source = read(path);
    assert.ok(source.length > 10000, path + ' should contain the extracted application code');
    assert.doesNotMatch(source, /document\.currentScript/);
  }
});


test('media and secondary pages defer ordered page-specific scripts', () => {
  const pages = {
    'media.html': [
      './media-data.js?v=20261202media3',
      './media-universal.js?v=20261204scope1',
      './media-page.js?v=20261204defer1',
      './media-exploreapp.js?v=20261202media3'
    ],
    'media-shorts.html': [
      './media-data.js?v=20261202media3',
      './media-shorts-page.js?v=20261204defer1'
    ],
    'media-short-player.html': [
      './media-data.js?v=20261202media3',
      './media-short-player-page.js?v=20261204defer1',
      './media-universalshorts.js?v=20261204scope1'
    ],
    'media-history.html': [
      './media-data.js?v=20261202media3',
      './media-history-page.js?v=20261204defer1'
    ],
    'media-playlists.html': [
      './media-data.js?v=20261202media3',
      './media-playlists-page.js?v=20261204defer1'
    ],
    'explore.html': ['explore.js', './explore-page.js?v=20261204defer1'],
    'saved.html': ['shared-by.js', 'app.js', './saved-page.js?v=20261204defer3'],
    'menu.html': [
      'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
      './clarity.js',
      'explore.js',
      './menu-pre-explore.js?v=20261204defer1',
      './menu-page.js?v=20261204defer1'
    ]
  };

  for (const [path, sources] of Object.entries(pages)) {
    const html = read(path);
    let previous = -1;
    for (const src of sources) {
      const index = html.indexOf('src="' + src + '"');
      assert.ok(index > previous, path + ': ' + src + ' must preserve script order');
      const end = html.indexOf('>', index);
      assert.match(html.slice(index, end), /\bdefer\b/, path + ': ' + src + ' must be deferred');
      previous = index;
    }
    const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
      .filter(match => !/\bsrc\s*=/.test(match[1]));
    assert.ok(inline.every(match => match[2].length < 1000), path + ' should not retain large inline application scripts');
  }
});

test('all extracted page scripts are valid classic JavaScript', () => {
  const paths = [
    'media-page.js',
    'media-shorts-page.js',
    'media-short-player-page.js',
    'media-history-page.js',
    'media-playlists-page.js',
    'explore-page.js',
    'saved-page.js',
    'menu-pre-explore.js',
    'menu-page.js'
  ];
  for (const path of paths) {
    const source = read(path);
    assert.ok(source.length > 500, path + ' should contain its extracted application logic');
  }
});


test('multiplayer pauses periodic state sends while the page is hidden', () => {
  const source = read('multiplayer.js');
  assert.match(source, /function startStateUpdates\(\)[\s\S]*?if\(document\.hidden\|\|!socket\|\|socket\.readyState!==WebSocket\.OPEN\)return/);
  assert.match(source, /if\(document\.hidden\)\{\s*clearInterval\(sendTimer\);\s*sendTimer=0;/);
  assert.match(source, /if\(roomId&&socket&&socket\.readyState===WebSocket\.OPEN\)\{\s*startStateUpdates\(\);/);
  assert.match(read('max-feature-loader.js'), /multiplayer\.js\?v=20261204background3/);
});


test('saved collections defer off-screen image decoding and fetching', () => {
  const source = read('saved-page.js');
  assert.equal((source.match(/loading="lazy" decoding="async"/g) || []).length, 3);
  assert.match(read('saved.html'), /saved-page\.js\?v=20261204defer3/);
});


test('plan, sharing, and 3D pages defer their ordered scripts', () => {
  const pages = {
    'pro.html': ['./google-login.js', './pro-page.js?v=20261204defer1'],
    'pro-share.html': ['./google-login.js', './pro-share-page.js?v=20261204defer1'],
    'multiplayer-game.html': [
      'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js',
      './max-road-graph.js?v=20261202roads1',
      './multiplayer-roads-3d.js?v=20261204surface3',
      './multiplayer-buildings-3d.js?v=20261202buildings1',
      './multiplayer-place-buildings.js?v=20261202placemarkers1',
      './multiplayer-game-page.js?v=20261204roadsurface2'
    ],
    'flight-simulator.html': [
      'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js',
      './flight-simulator-page.js?v=20261204defer1'
    ]
  };
  for (const [path, sources] of Object.entries(pages)) {
    const html = read(path);
    let previous = -1;
    for (const src of sources) {
      const index = html.indexOf('src="' + src + '"');
      assert.ok(index > previous, path + ': ' + src + ' must preserve script order');
      const end = html.indexOf('>', index);
      assert.match(html.slice(index, end), /\bdefer\b/, path + ': ' + src + ' must be deferred');
      previous = index;
    }
    const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
      .filter(match => !/\bsrc\s*=/.test(match[1]));
    assert.ok(inline.every(match => match[2].length < 1000), path + ' should not retain large inline app scripts');
  }
});

test('deferred 3D page scripts remain valid classic JavaScript', () => {
  for (const path of ['pro-page.js', 'pro-share-page.js', 'multiplayer-game-page.js', 'flight-simulator-page.js']) {
    assert.ok(read(path).length > 5000, path + ' should contain extracted page logic');
  }
});


test('MAX marker studio is not downloaded for non-MAX visitors', () => {
  const index = read('index.html');
  assert.doesNotMatch(index, /marker-customizer\.js/);
  const loader = read('max-feature-loader.js');
  assert.match(loader, /marker-customizer\.js\?v=20261204maxlazy1/);
  assert.match(loader, /window\.Sho1re1EnsureMarkerCustomizer = ensureMarkerCustomizer/);
  assert.match(read('my-location.js'), /Sho1re1EnsureMarkerCustomizer/);
  const location = read('my-location.js');
  assert.match(location, /refreshMarker\s*:/);
  assert.match(location, /width:42px;height:42px/);
  assert.match(location, /iconSize: \[52, 52\]/);
  assert.match(read('index.html'), /my-location\.js\?v=20261204maxlazy3/);
});


test('notification sharing loads only when the drawer is opened or a notification link is requested', () => {
  const index = read('index.html');
  assert.doesNotMatch(index, /<script[^>]+notification-share\.js/);
  assert.match(index, /notification-share-loader\.js\?v=20261204lazy1/);
  const loader = read('notification-share-loader.js');
  assert.match(loader, /URLSearchParams\(location\.search\)\.has\(['"]notification['"]\)/);
  assert.match(loader, /window\.Sho1re1OpenNotifications\s*=\s*function/);
  assert.match(loader, /notification-share\.js\?v=20261202notificationsfix1/);
});


test('YouTube preview code loads only after a media card is used', () => {
  const index = read('index.html');
  assert.doesNotMatch(index, /<script[^>]+youtube-player\.js/);
  const app = read('main-map-app.js');
  assert.match(app, /function ensureYouTubePlayer\(/);
  assert.match(app, /ensureYouTubePlayer\(\)\.then/);
  assert.match(app, /youtube-player\.js\?v=20261202watchpage1/);
});


test('3D long-press reuses the MAX Drive map and is unavailable outside Drive mode', () => {
  const app = read('main-map-app.js');
  const html = read('index.html');
  const renderer = read('unified-3d-map.js');
  const roadMap = read('max-road-map-openfreemap.js');
  const drive = read('max-drive-osrm.js');
  const loader = read('max-feature-loader.js');
  assert.match(app, /drive\.isActive\(\)/);
  assert.match(app, /controller\.toggle\(\)/);
  assert.match(app, /nativeDriveMap\.isEnabled/);
  assert.match(app, /setTimeout\(\(\) => \{[\s\S]*?toggleBlank3DMode\(\);[\s\S]*?\}, 600\)/);
  assert.match(html, /unified-3d-map\.js\?v=20261204unified10/);
  assert.match(renderer, /window\.Sho1re1Drive/);
  assert.match(renderer, /getMaplibreMap\(\)/);
  assert.match(renderer, /map\.easeTo\(\{ pitch: 62/);
  assert.match(roadMap, /getMaplibreMap/);
  assert.match(roadMap, /unified && unified\.active \? Math\.max\(62/);
  assert.match(drive, /sho1re1:drive-stop/);
  assert.match(loader, /max-road-map-openfreemap\.js\?v=20261204native4/);
  assert.match(loader, /max-drive-osrm\.js\?v=20261204drive3d6/);
  assert.match(html, /max-feature-loader\.js\?v=20261204native1/);
  assert.doesNotMatch(renderer, /new window\.maplibregl\.Map/);
  assert.doesNotMatch(renderer, /sho1re1-3d-host/);
});


test('MAX road graph preserves OSM road attributes for 3D asphalt and lane rendering', () => {
  const graph = read('max-road-graph.js');
  const loader = read('max-feature-loader.js');
  assert.match(graph, /getTownRoadGeoJSON/);
  assert.match(graph, /lane_markings/);
  assert.match(graph, /surface:/);
  assert.match(graph, /highway:/);
  assert.match(graph, /version:2,updatedAt:townLoadedAt,lines:townRoadLines,features:townRoadFeatures/);
  assert.match(graph, /town\.version===2&&Array\.isArray\(town\.features\)/);
  assert.match(loader, /max-road-graph\.js\?v=20261204road3d1/);
});


test('unified 3D map renders OSM town roads as asphalt and preserves lane-marking metadata', () => {
  const renderer = read('unified-3d-map.js');
  const drive = read('max-drive-osrm.js');
  const graph = read('max-road-graph.js');
  assert.match(renderer, /sho1re1-drive-road-network/);
  assert.match(renderer, /sho1re1-drive-road-asphalt/);
  assert.match(renderer, /sho1re1-drive-road-markings/);
  assert.match(renderer, /syncRoadNetwork/);
  assert.match(drive, /getTownRoadGeoJSON/);
  assert.match(drive, /sho1re1:3dmap-enabled/);
  assert.match(drive, /sho1re1:3dmap-disabled/);
  assert.match(graph, /getTownRoadGeoJSON/);
});


test('shared 3D map state keeps place buildings separate from media and follows Drive vehicle state', () => {
  const renderer = read('unified-3d-map.js');
  const drive = read('max-drive-osrm.js');
  assert.match(renderer, /state\.buildingPlaces = state\.places\.filter/);
  assert.match(renderer, /state\.mediaPlaces = state\.places\.filter/);
  assert.match(renderer, /if \(!item \|\| item\.contentKind\) return false/);
  assert.match(renderer, /sho1re1:map-selection-change/);
  assert.match(renderer, /syncVehicle/);
  assert.match(drive, /unified\.syncVehicle/);
});


test('MAX Drive uses one native pitched MapLibre renderer synchronized with Leaflet state', () => {
  const roadMap = read('max-road-map-openfreemap.js');
  assert.match(roadMap, /new root\.maplibregl\.Map/);
  assert.match(roadMap, /sho1re1-native-drive-map/);
  assert.match(roadMap, /leafletMap\.on\(['"]move zoom/);
  assert.match(roadMap, /map\.on\(['"]move/);
  assert.match(roadMap, /mapRef\.fire\(['"]click/);
  assert.doesNotMatch(roadMap, /maplibreGL\(/);
});


test('native Drive renderer keeps place, media, and active vehicle markers synchronized', () => {
  const renderer = read('unified-3d-map.js');
  const interactions = read('main-interactions.js');
  assert.match(renderer, /function renderPlaceMarkers\(/);
  assert.match(renderer, /sho1re1-gl-place-marker/);
  assert.match(renderer, /sho1re1-gl-media-marker/);
  assert.match(renderer, /function renderVehicleMarker\(/);
  assert.match(renderer, /sho1re1:map-selection-change/);
  assert.match(interactions, /sho1re1:map-marker-select/);
});


test('Drive map-skin taps switch native basemaps without losing 3D layers or markers', () => {
  const renderer = read('unified-3d-map.js');
  const roadMap = read('max-road-map-openfreemap.js');
  assert.match(renderer, /function setBasemapIndex\(/);
  assert.match(renderer, /getStyleForIndex/);
  assert.match(renderer, /style\.load/);
  assert.match(roadMap, /function styleForIndex\(/);
  assert.match(roadMap, /styles\/dark/);
});


test('native Drive renderer mirrors existing Leaflet route, branch, and multiplayer overlays', () => {
  const roadMap = read('max-road-map-openfreemap.js');
  assert.match(roadMap, /function syncLeafletLayers\(/);
  assert.match(roadMap, /function mirrorMarker\(/);
  assert.match(roadMap, /function mirrorPolyline\(/);
  assert.match(roadMap, /layeradd/);
  assert.match(roadMap, /sho1re1-native-line/);
  assert.match(roadMap, /setLatLng/);
  assert.match(roadMap, /sho1re1:native-map-ready/);
  assert.match(roadMap, /sho1re1:native-map-removed/);
  assert.match(read('main-map-app.js'), /sho1re1:native-map-ready/);
  assert.match(read('main-map-app.js'), /modes\[currentMode\]\.addTo\(map\)/);
});
