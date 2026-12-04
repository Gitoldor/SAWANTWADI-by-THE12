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
