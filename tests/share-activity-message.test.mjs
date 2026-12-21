import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const recorderSource = await readFile(new URL("../share-activity-local.js", import.meta.url), "utf8");

function harness(path = "/index.html", search = "") {
  const values = new Map();
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  const window = {};
  const replacements = [];
  const location = { href: "https://sawantwadi-by-the12.pages.dev" + path + search };
  const history = {
    state: null,
    replaceState: (_state, _title, nextUrl) => replacements.push(String(nextUrl))
  };
  vm.runInNewContext(recorderSource, {
    window, location, history, localStorage: storage, URL, URLSearchParams,
    Date, JSON, String, Array, Math
  });
  return { api: window.Sho1re1LocalShareActivity, replacements };
}

test("the recipient stores a custom note locally and removes it from map and preview URLs", () => {
  const picture = encodeURIComponent("https://lh3.googleusercontent.com/pic");
  const h = harness("/index.html", "?post=p42&by=Owais&byAvatar=" + picture + "&dm_note=" + encodeURIComponent("Meet me here"));
  const item = h.api.getConversation("Owais")[0];
  assert.equal(item.message, "Meet me here");
  const preview = new URL(item.href, "https://sawantwadi-by-the12.pages.dev");
  assert.equal(preview.searchParams.get("post"), "p42");
  assert.equal(preview.searchParams.has("dm_note"), false);
  assert.equal(preview.searchParams.has("by"), false);
  assert.equal(preview.searchParams.has("byAvatar"), false);
  assert.equal(h.replacements.length, 1);
  const visibleAddress = new URL(h.replacements[0], "https://sawantwadi-by-the12.pages.dev");
  assert.equal(visibleAddress.searchParams.get("post"), "p42");
  assert.equal(visibleAddress.searchParams.has("dm_note"), false);
});

test("different notes create separate entries while repeat opens of the same note deduplicate", () => {
  const h = harness();
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=p42&by=Owais&dm_note=First", 1000);
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=p42&by=Owais&dm_note=First", 2000);
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=p42&by=Owais&dm_note=Second", 3000);
  const items = h.api.getConversation("Owais");
  assert.equal(items.length, 2);
  assert.equal(JSON.stringify(items.map(item => item.message).sort()), JSON.stringify(["First", "Second"]));
  assert.equal(items.find(item => item.message === "First").openCount, 2);
});

test("shorts, long videos, map locations, profiles, and multiplayer invites are recorded", () => {
  const h = harness();
  const links = [
    ["?short=s1&by=Owais", "post", "s1"],
    ["?video=v1&by=Owais", "post", "v1"],
    ["?loc=16.1%2C73.7&by=Owais", "location", "16.1,73.7"],
    ["?profile=encoded-profile&by=Owais", "profile", "encoded-profile"],
    ["?server=room-7&by=Owais", "invite", "room-7"]
  ];
  links.forEach(([query]) => h.api.record("https://sawantwadi-by-the12.pages.dev/index.html" + query, 4000));
  const items = h.api.getConversation("Owais");
  for (const [, type, id] of links) {
    assert.ok(items.some(item => item.type === type && item.contentId === id), type + " " + id);
  }
});

test("direct Shorts player id links are stored as portrait posts", () => {
  const h = harness("/media-short-player.html", "?id=s91&by=Owais&dm_note=Watch%20this");
  const item = h.api.getConversation("Owais")[0];
  assert.equal(item.type, "post");
  assert.equal(item.contentId, "s91");
  assert.equal(item.message, "Watch this");
});

test("oversized or whitespace-only message metadata is safely normalized", () => {
  const h = harness();
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=p43&by=Owais&dm_note=" + encodeURIComponent("  " + "x".repeat(260) + "  "), 5000);
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=p44&by=Owais&dm_note=" + encodeURIComponent("   "), 6000);
  const items = h.api.getConversation("Owais");
  assert.equal(items.find(item => item.contentId === "p43").message.length, 180);
  assert.equal(items.find(item => item.contentId === "p44").message, "");
});

test("Shared Activity renders the note as text below an item preview", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /function buildMessageNote/);
  assert.match(page, /note\.textContent/);
  assert.match(page, /const messageNote = buildMessageNote\(item\.message\)/);
  assert.match(page, /if \(messageNote\) content\.appendChild\(messageNote\)/);
  assert.match(html, /\.message-note\{/);
});
