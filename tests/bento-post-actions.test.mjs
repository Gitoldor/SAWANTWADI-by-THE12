import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("From Sawantwadi cards expose share and save actions in both grid layouts", async () => {
  const script = await read("bento-posts.js");
  const layout = await read("bento-layout.html");

  assert.match(script, /sho-bento-post-actions/);
  assert.match(script, /sho-bento-post-save/);
  assert.match(script, /sho-bento-post-share/);
  assert.match(script, /Sho1re1DB_v4/);
  assert.match(script, /saved_places/);
  assert.match(script, /navigator\.share/);
  assert.match(script, /searchParams\.set\(["']post["']/);
  assert.match(layout, /\.bento-posts-list\.is-two-column \.sho-bento-post-actions/);
  assert.match(layout, /\.sho-bento-post-actions/);
});

test("card action placement follows 1x and 2x mode and animates between positions", async () => {
  const script = await read("bento-posts.js");
  const layout = await read("bento-layout.html");

  assert.match(script, /function moveCardActionBars\(/);
  assert.match(script, /getBoundingClientRect\(\)/);
  assert.match(script, /\.animate\(/);
  assert.match(script, /twoColumnMode \? media : captionRow/);
  assert.match(layout, /sho-bento-post-actions/);
  assert.match(layout, /prefers-reduced-motion/);
});

test("save buttons restore their saved state from the shared map IndexedDB", async () => {
  const script = await read("bento-posts.js");
  assert.match(script, /indexedDB\.open\(["']Sho1re1DB_v4["']/);
  assert.match(script, /saved_places/);
  assert.match(script, /aria-pressed/);
  assert.match(script, /is-saved/);
  assert.match(script, /objectStore\(["']saved_places["']\)\.put\(/);
  assert.match(script, /objectStore\(["']saved_places["']\)\.delete\(/);
});


test("Bento save actions use the map controller and keep its live state in sync", async () => {
  const map = await read("main-map-app.js");
  const interactions = await read("main-interactions.js");
  const script = await read("bento-posts.js");

  assert.match(map, /sho-bento-save-state-query/);
  assert.match(map, /sho-bento-save-request/);
  assert.match(map, /dataset\\.postId/);
  assert.match(interactions, /sho1re1:save-state-changed/);
  assert.match(script, /sho-bento-save-result/);
  assert.match(script, /sho-bento-save-state-result/);
});
