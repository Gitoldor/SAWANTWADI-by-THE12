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


test("media share button uses the exact save-button circle and icon styling", async () => {
  const media = await read("media.html");
  const page = await read("media-page.js");
  assert.match(media, /\.save-btn\{[^}]*background:rgba\(0, 0, 0, 0\.6\)/s);
  assert.match(media, /\.media-analytics-actions button\{width:32px;height:32px;border:0;border-radius:50%;background:rgba\(0,0,0,\.6\)/);
  assert.match(media, /backdrop-filter:blur\(4px\)/);
  assert.match(media, /media-analytics-actions button:focus-visible\{outline:none;box-shadow:none\}/);
  assert.match(page, /class="post-share-btn" aria-label="Share post"><svg width="16" height="16"/);
  assert.doesNotMatch(media, /\.post-share-btn::before/);
});


test("Explore carousel share button matches the save button circle and icon size without shrinking its tap area", async () => {
  const popup = await read("product-popup.js");
  const index = await read("index.html");
  const universal = await read("Universal.js");
  assert.ok(popup.includes("#carousel .universal-share-btn,"), "share button must use the shared map-card button reset");
  assert.ok(popup.includes("#carousel .universal-share-btn::before,"), "share button must use the same 80% painted circle");
  assert.ok(popup.includes("#carousel .universal-share-btn svg{width:16px;height:16px;}"), "share glyph must use the save icon's 16px box");
  assert.ok(popup.includes("width:80%;"));
  assert.ok(popup.includes("height:80%;"));
  assert.ok(popup.includes("transform:scale(.76);"));
  assert.ok(index.includes("width: 38px;\n  height: 38px;"), "save button tap target is 38px");
  assert.ok(universal.includes("width: 38px;\n      height: 38px;"), "share button tap target stays 38px");
});
