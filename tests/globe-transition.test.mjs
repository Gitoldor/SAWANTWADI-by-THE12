import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('globe renderer loads after the existing Leaflet map bootstrap', () => {
  const html = read('index.html');
  const mapScript = html.indexOf('src="./main-map-app.js?v=20261207portrait-photoswipe2"');
  const globeScript = html.indexOf('src="./globe-transition.js?v=1"');
  assert.ok(mapScript >= 0, 'existing map bootstrap remains present');
  assert.ok(globeScript > mapScript, 'globe script loads after Leaflet initialization');
  assert.match(html.slice(globeScript, html.indexOf('>', globeScript)), /\bdefer\b/);
});

test('globe renderer uses a separate lazy-loaded MapLibre globe and the existing imagery source', () => {
  const source = read('globe-transition.js');
  assert.match(source, /window\.Sho1re1LeafletMap/);
  assert.match(source, /if \(window\.maplibregl\) return Promise\.resolve/);
  assert.match(source, /projection: \{ type: 'globe' \}/);
  assert.match(source, /World_Imagery\/MapServer\/tile/);
  assert.match(source, /Sho1re1VisiblePlaces/);
  assert.match(source, /Sho1re1LocalMarkers/);
});

test('globe transition has a close-up return path and does not start during Drive or MAX 3D', () => {
  const source = read('globe-transition.js');
  assert.match(source, /const ENTER_AT = 4\.5/);
  assert.match(source, /const EXIT_AT = 4\.45/);
  assert.match(source, /function exitToFlatMap\(\)/);
  assert.match(source, /leaflet\.setView\(\[center\.lat, center\.lng\], zoom/);
  assert.match(source, /sho-max-3d-experience/);
  assert.match(source, /sho1re1-driving/);
});

test('Leaflet remains the primary map and exposes only a read-only bridge', () => {
  const source = read('main-map-app.js');
  assert.match(source, /window\.Sho1re1LeafletMap = map/);
  assert.match(source, /const map = L\.map\('map'/);
  assert.match(source, /new TwoWayRepeatingTileLayer/);
});

test('new globe and existing map scripts remain valid classic JavaScript', () => {
  assert.doesNotThrow(() => new Function(read('globe-transition.js')));
  assert.doesNotThrow(() => new Function(read('main-map-app.js')));
});
