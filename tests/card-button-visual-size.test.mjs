import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("map carousel Like button matches the 38px control size and sits at the bottom-left", async () => {
  const popup = await read("product-popup.js");
  const html = await read("index.html");
  assert.doesNotMatch(popup, /#carousel \.card-(?:save|like)-btn/);
  assert.doesNotMatch(popup, /#carousel \.sho1re1-product-button/);
  assert.match(html, /\.card-save-btn\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px;/s);
  assert.match(html, /\.sho1re1-card-analytics\s*\{[^}]*position:\s*absolute;[^}]*left:\s*14px;[^}]*bottom:\s*14px;/s);
  assert.match(html, /\.card-like-btn\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px;/s);
  assert.match(html, /\.card-save-btn svg\s*\{\s*width:\s*16px;\s*height:\s*16px;/);
  assert.match(html, /\.card-like-btn svg\s*\{\s*width:\s*16px;\s*height:\s*16px;/);
  assert.match(html, /product-popup\.js\?v=20261226originalbuttons1/);
});

test("all Bento pages load the restored popup script without stale cache", async () => {
  for (const path of ["bento-layout.html", "bento-long-form.html", "bento-shorts.html"]) {
    const html = await read(path);
    assert.match(html, /product-popup\.js\?v=20261226originalbuttons1/);
  }
});
