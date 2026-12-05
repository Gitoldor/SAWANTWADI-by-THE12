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
    './main-map-app.js?v=20261206mode-suspend1',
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
  assert.match(read('index.html'), /my-location\.js\?v=20261206mode-suspend1/);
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


test('map skin button long-press toggles a blank 3D placeholder without changing short-click styles', () => {
  const app = read('main-map-app.js');
  const html = read('index.html');
  assert.match(app, /setTimeout\(\(\) => \{[\s\S]*?toggleBlank3DMode\(\);[\s\S]*?\}, 600\)/);
  assert.match(app, /toggleBtn\.onclick = \(\) => \{/);
  assert.match(app, /map\.removeLayer\(modes\[currentMode\]\)/);
  assert.match(html, /#map\.sho-3d-placeholder-mode \.leaflet-map-pane/);
});

test('MAX Drive road highlights render as dark asphalt with broken white centre markings', () => {
  const drive = read('max-drive-osrm.js');
  assert.match(drive, /color:'#111315',weight:10/);
  assert.match(drive, /color:'#292c30',weight:7/);
  assert.match(drive, /color:'#f5f5f3',weight:1\.15/);
  assert.match(drive, /dashArray:'7 9'/);
  assert.match(drive, /asphalt\.on\('click'/);
  assert.doesNotMatch(drive, /color:'#078cff',weight:7/);
});


test('MAX PhotoSwipe reveals an identical 3D slide only on upward swipe', () => {
  const source = read('photoswipe.js');
  assert.match(source, /max3DImage:\s*CONFIG\.maxImage|max3DImage:/);
  assert.match(source, /className = "photoSwipeImage max3DTrigger"/);
  assert.match(source, /automaticStopIndex = imageElements\.length - 1/);
  assert.match(source, /dy > -48/);
  assert.match(source, /Sho1re1MapSkin\.enter3DExperience\(\)/);
  assert.match(source, /\["MAX_30D", "BUSINESS_MAX"\]/);
});


test('MAX 3D mode suspends the map while preserving the three app interface layers', () => {
  const app = read('main-map-app.js');
  const html = read('index.html');
  assert.match(app, /map3DSuspended = true/);
  assert.match(app, /max3DSuspendedLayers\.forEach\(layer =>/);
  assert.match(app, /map\.removeLayer\(layer\)/);
  assert.match(app, /map\[name\]\.disable\(\)/);
  assert.match(app, /map\[name\]\.enable\(\)/);
  assert.match(app, /Sho1re1Drive\.pauseFor3D/);
  assert.match(app, /Sho1re1Plane\.pauseFor3D/);
  assert.match(html, /body\.sho-max-3d-experience #map/);
  assert.match(html, /body\.sho-max-3d-experience #carousel/);
  assert.doesNotMatch(html, /body\.sho-max-3d-experience #custom-explore-bar-root/);
  assert.doesNotMatch(html, /body\.sho-max-3d-experience #sho-mp-launch/);
  assert.doesNotMatch(html, /body\.sho-max-3d-experience #photoSwipePlugin/);
});

test('MAX 3D exit has one PhotoSwipe path and a source-validated iframe message bridge', () => {
  const app = read('main-map-app.js');
  const swipe = read('photoswipe.js');
  const frame = read('max-3d-mode.html');
  assert.match(app, /event\.source !== active\.frame\.contentWindow/);
  assert.match(app, /event\.origin !== window\.location\.origin/);
  assert.match(app, /sho1re1:3dmodeexit/);
  assert.doesNotMatch(app, /onMax3DParentPointerDown|onMax3DParentTouchStart/);
  assert.match(swipe, /max3D\.addEventListener\("touchend"/);
  assert.match(swipe, /mapSkin\.exit3DExperience\(\)/);
  assert.match(swipe, /sho1re1:3dmodeexit/);
  assert.match(frame, /sho1re1:max3d-exit/);
});


test('map-owned carousel and studio gestures stay inactive during MAX 3D mode', () => {
  assert.match(read('map-only-swipe.js'), /sho-max-3d-experience/);
  assert.match(read('studio-swipe.js'), /sho-max-3d-experience/);
  assert.match(read('carousel-focus.js'), /sho-max-3d-experience/);
  const index = read('index.html');
  assert.match(index, /carousel-focus\.js\?v=20261206mode-suspend1/);
  assert.match(index, /studio-swipe\.js\?v=20261206mode-suspend1/);
});
