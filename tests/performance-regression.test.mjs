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
    './youtube-player.js?v=20261202watchpage1',
    './pro-access.js?v=20261130identity1',
    'exploreapp.js?v=20261202mediaintegration1',
    './shared-by.js',
    'Universal.js?v=20261130lightpass1',
    './map-location-share.js?v=20261130syntaxfix2',
    './main-map-app.js?v=20261204defer1',
    './nearby-sort.js?v=20261128drivetapfix1',
    './carousel-focus.js?v=20261204activecenter3',
    './main-interactions.js?v=20261204defer1'
  ];
  let previous = -1;
  for (const src of ordered) {
    const index = html.indexOf('src="' + src + '"');
    assert.ok(index > previous, src + ' must retain dependency order');
    const tagEnd = html.indexOf('>', index);
    assert.match(html.slice(index, tagEnd), /\\bdefer\\b/, src + ' must be deferred');
    previous = index;
  }
  const inline = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi)]
    .filter(match => !/\\bsrc\\s*=/.test(match[1]));
  assert.equal(inline.length, 1);
  assert.ok(inline[0][2].length < 300, 'only the tiny shared-link flag remains inline');
});

test('extracted main map scripts preserve classic-script syntax', () => {
  for (const path of ['main-map-app.js', 'main-interactions.js']) {
    const source = read(path);
    assert.ok(source.length > 10000, path + ' should contain the extracted application code');
    assert.doesNotMatch(source, /document\\.currentScript/);
  }
});
