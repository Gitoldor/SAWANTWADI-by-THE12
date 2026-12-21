import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("From Sawantwadi uses the map page save state and save handler", async () => {
  const bento = await read("bento-posts.js");
  const mapActions = await read("main-interactions.js");

  assert.match(mapActions, /window\.Sho1re1CardActions\s*=/);
  assert.match(mapActions, /setupSave\s*:\s*setupCardSave/);
  assert.match(mapActions, /isSaved\s*:/);
  assert.match(mapActions, /Sho1re1CardActionsReady|readyResolve/);
  assert.ok(mapActions.indexOf("resolveCardActionsReady();", mapActions.indexOf("Sho1re1 D1 initialization failed:")) >= 0);
  assert.match(bento, /Sho1re1CardActions/);
  assert.match(bento, /setupSave\(/);
  assert.match(bento, /isSaved\(/);
});

test("From Sawantwadi shares posts through the same map share-link builder", async () => {
  const bento = await read("bento-posts.js");
  const universal = await read("Universal.js");

  assert.match(universal, /window\.Sho1re1SharePost\s*=\s*sharePost/);
  assert.match(bento, /Sho1re1SharePost/);
  assert.match(bento, /sho-bento-share-btn/);
  assert.match(bento, /stopPropagation/);
});

test("each Bento card has one share/save action group that moves between its two layouts", async () => {
  const bento = await read("bento-posts.js");
  const html = await read("bento-layout.html");

  assert.match(bento, /sho-bento-post-actions/);
  assert.match(bento, /sho-bento-save-btn/);
  assert.match(bento, /moveCardActionsForGridMode/);
  assert.match(bento, /actions\.animate\(/);
  const actionCapture = bento.slice(
    bento.indexOf("function captureActionOrigins"),
    bento.indexOf("function moveCardActionsForGridMode")
  );
  assert.match(actionCapture, /viewportHeight/);
  assert.match(actionCapture, /rect\.bottom/);
  assert.match(bento, /target\.left - cardAfter\.left/);
  assert.match(bento, /target\.top - cardAfter\.top/);
  assert.match(html, /\.sho-bento-post-caption-row/);
  assert.match(html, /background:\s*rgba\(0,0,0,\.72\)/);
  const savedStyleStart = html.indexOf(".sho-bento-save-btn.is-saved");
  const savedStyleEnd = html.indexOf("}", savedStyleStart);
  assert.ok(savedStyleStart >= 0 && savedStyleEnd > savedStyleStart);
  assert.ok(html.slice(savedStyleStart, savedStyleEnd).includes("background: rgba(255,255,255,.95)"));
  assert.match(html, /\.sho-bento-post-media > \.sho-bento-post-actions/);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
});


test("Bento share/save integration scripts are valid classic JavaScript", async () => {
  for (const path of ["bento-posts.js", "main-interactions.js", "Universal.js"]) {
    new vm.Script(await read(path), { filename: path });
  }
});
