import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("map carousel card buttons keep full hitboxes while drawing smaller circles and icons", async () => {
  const popup = await read("product-popup.js");
  const html = await read("index.html");
  for (const selector of ["#carousel .card-save-btn", "#carousel .card-like-btn", "#carousel .sho1re1-product-button"]) {
    assert.ok(popup.includes(selector), "missing map-card selector " + selector);
  }
  assert.match(popup, /#carousel \.card-like-btn\{position:relative;\}/);
  assert.match(popup, /pointer-events:none/);
  assert.match(popup, /outline:none!important;/);
  assert.match(popup, /width:80%;/);
  assert.match(popup, /height:80%;/);
  assert.match(popup, /width:80%;/);
  assert.match(popup, /height:80%;/);
  assert.match(popup, /scale\(\.76\)/);
  assert.match(html, /product-popup\.js\?v=20261226buttonvisual3/);
});

test("Bento and long-form card controls also get smaller visuals without changing their button hitboxes", async () => {
  const popup = await read("product-popup.js");
  const layout = await read("bento-layout.html");
  const longForm = await read("bento-long-form.html");
  for (const selector of [".sho-bento-post-action", ".sho-bento-post-media .sho1re1-product-button", ".video-card > .sho1re1-product-button"]) {
    assert.ok(popup.includes(selector), "missing card selector " + selector);
  }
  assert.match(popup, /\.sho-bento-post-action::before/);
  assert.match(layout, /product-popup\.js\?v=20261226product4/);
  assert.match(longForm, /product-popup\.js\?v=20261226product4/);
  assert.doesNotMatch(popup, /\.sho-bento-post-action\s*\{[^}]*width\s*:/s);
});


test("media share action keeps its tap area while matching the smaller icon appearance", async () => {
  const media = await read("media.html");
  assert.match(media, /\.media-analytics-actions \.post-share-btn\{[^}]*font-size:18px/s);
  assert.match(media, /\.media-analytics-actions \.post-share-btn::before\{[^}]*width:100%;height:100%/s);
  assert.match(media, /\.media-analytics-actions button\{width:32px;height:32px/);
  assert.match(media, /post-share-btn:focus-visible\{outline:none;box-shadow:none\}/);
});
