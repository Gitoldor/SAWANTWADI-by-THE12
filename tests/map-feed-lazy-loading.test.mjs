import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('main map loads a lightweight index and exposes bounded full-post requests', () => {
  const app = read('app.js');
  assert.match(app, /Sho1re1FetchJSON\("\/map-index"/);
  assert.match(app, /Sho1re1FetchFeedByIds\s*=\s*function/);
  assert.match(app, /clean\.length\s*>\s*10/);
  assert.match(app, /Sho1re1LoadLegacyFullData/);
  assert.match(app, /window\.Sho1re1MapIndexMode\s*=\s*mapIndexMode\s*===\s*true/);
});

test('carousel hydrates full cards in ten-post slices when their placeholders approach the viewport', () => {
  const source = read('main-map-app.js');
  assert.match(source, /SHO1RE1_CAROUSEL_BATCH_SIZE\s*=\s*10/);
  assert.match(source, /function sho1re1EnsureCarouselBatch\(/);
  assert.match(source, /window\.Sho1re1FetchFeedByIds\(missing\)/);
  assert.match(source, /new IntersectionObserver\(/);
  assert.match(source, /root:\s*carousel/);
  assert.match(source, /rootMargin:\s*'0px 320px 0px 320px'/);
  assert.match(source, /sho1re1RenderMapAndCarouselLazy/);
});

test('map markers are still built from index records while card details remain lazy', () => {
  const source = read('main-map-app.js');
  const lazyRenderer = source.slice(
    source.indexOf('function sho1re1RenderMapAndCarouselLazy()'),
    source.indexOf('function renderMapAndCarousel()')
  );
  assert.match(lazyRenderer, /activePlaces\.forEach/);
  assert.match(lazyRenderer, /markersToAdd\.push\(marker\)/);
  assert.match(lazyRenderer, /sho1re1CreateFeedPlaceholder/);
  assert.doesNotMatch(lazyRenderer, /Sho1re1FetchFeedByIds\(activePlaces/);
});

test('main page points to the versioned map index and lazy renderer', () => {
  const html = read('index.html');
  assert.match(html, /app\.js\?v=20270101mapbatch1/);
  assert.match(html, /main-map-app\.js\?v=20270101mapbatch2/);
  assert.match(html, /sho-card-loading/);
});

test('changed main-map browser scripts parse as classic JavaScript', () => {
  for (const path of ['app.js', 'main-map-app.js', 'main-interactions.js']) {
    assert.doesNotThrow(() => new vm.Script(read(path), { filename: path }), path + ' syntax');
  }
});
