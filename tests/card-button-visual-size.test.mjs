import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("map carousel Like button is top-right and matches the 38px control size", async () => {
  const popup = await read("product-popup.js");
  const html = await read("index.html");
  assert.doesNotMatch(popup, /#carousel \.card-(?:save|like)-btn/);
  assert.doesNotMatch(popup, /#carousel \.sho1re1-product-button/);
  assert.match(html, /\.card-save-btn\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px;/s);
  assert.match(html, /#appWrapper \.card-analytics-counts\s*\{[^}]*position:\s*absolute;[^}]*left:\s*14px;[^}]*bottom:\s*14px;/s);
  assert.match(html, /\.card-like-btn\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px;/s);
  assert.match(html, /\.card-save-btn svg\s*\{\s*width:\s*16px;\s*height:\s*16px;/);
  assert.match(html, /\.card-like-btn svg\s*\{\s*width:\s*16px;\s*height:\s*16px;/);
  const universal = await read("Universal.js");
  assert.match(universal, /right:\s*14px;\s*bottom:\s*14px;/);
  assert.match(html, /Universal\.js\?v=20261226cardactionpositions1/);
  assert.match(html, /product-popup\.js\?v=20261226originalbuttons1/);
});

test("all Bento pages load the restored popup script without stale cache", async () => {
  for (const path of ["bento-layout.html", "bento-long-form.html", "bento-shorts.html"]) {
    const html = await read(path);
    assert.match(html, /product-popup\.js\?v=20261226originalbuttons1/);
  }
});


test("map card analytics are stacked at bottom-left with icons and counts", async () => {
  const app = await read("main-map-app.js");
  const html = await read("index.html");
  assert.match(app, /sho1re1RenderCardAnalytics\(analyticsStats,\s*place\)/);
  assert.match(app, /sho1re1RenderCardAnalytics\(stats,\s*data\)/);
  assert.match(app, /sho1re1RenderCardAnalytics\(analyticsStats,\s*d\)/);
  assert.match(app, /sho-analytics-stat/);
  assert.match(html, /#appWrapper \.card-analytics-counts\s*\{[^}]*position:\s*absolute;[^}]*left:\s*14px;[^}]*bottom:\s*14px;/s);
  assert.match(html, /#appWrapper \.card-analytics-counts\s*\{[^}]*flex-direction:\s*column;/s);
  assert.match(html, /\.sho-analytics-stat\s*\{[^}]*display:\s*flex;/s);
  assert.match(html, /main-map-app\.js\?v=20261226analyticsbottomleft1/);
});

test("interacting with map cards minimizes the Explore bar without hijacking vertical gestures", async () => {
  const app = await read("exploreapp.js");
  const html = await read("index.html");
  assert.match(app, /function minimizeExploreForCarousel\s*\(/);
  assert.match(app, /document\.getElementById\(["']carousel["']\)/);
  assert.match(app, /pointerup/);
  assert.match(app, /Math\.abs\(deltaY\)\s*<=\s*10/);
  assert.match(app, /sideButtonsRoot\.classList\.add\(["']explore-is-minimized["']\)/);
  assert.match(html, /exploreapp\.js\?v=20261226carouselminimize1/);
});


test("product button styles are installed before map cards render", async () => {
  const popup = await read("product-popup.js");
  const install = popup.indexOf("installStyles();");
  const cardStyle = popup.indexOf(".sho1re1-product-button{position:absolute");
  const popupHandler = popup.indexOf("window.Sho1re1OpenProductPopup");
  assert.ok(install >= 0 && cardStyle >= 0 && popupHandler >= 0);
  assert.ok(install < popupHandler, "button styles must load during script initialization");
  assert.match(popup, /function installStyles\(\)\{if\(document\.getElementById\(["']sho1re1-product-styles["']\)\)return;/);
  assert.ok(popup.includes(".sho1re1-product-button{position:absolute;top:16px;left:60px;right:auto;z-index:10}"), "shop button sits immediately beside Save");
});


test("portrait and landscape video cards keep action icons visible without showing text overlays", async () => {
  const html = await read("index.html");
  assert.match(html, /\.card\.media-reel \.card-overlay,\s*\.card\.media-video \.card-overlay\s*\{\s*display:flex;/);
  for (const kind of ["media-reel", "media-video"]) {
    assert.match(html, new RegExp("\\.card\\." + kind + " \\.card-overlay > \\.card-title"));
    assert.match(html, new RegExp("\\.card\\." + kind + " \\.card-overlay > \\.card-type"));
    assert.match(html, new RegExp("\\.card\\." + kind + " \\.card-overlay > \\.card-sub"));
  }
  assert.match(html, /\.card-like-btn\{width:38px;height:38px;/);
  assert.match(html, /#appWrapper \.card-analytics-counts\s*\{[^}]*position:\s*absolute;/s);
});
