import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../share-activity-local.js", import.meta.url), "utf8");

function harness(search = "") {
  const values = new Map();
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value))
  };
  const window = {};
  const location = { href: "https://sawantwadi-by-the12.pages.dev/index.html" + search, search };
  vm.runInNewContext(source, { window, location, localStorage: storage, URL, URLSearchParams, Date, JSON, String, Array, Math });
  return { api: window.Sho1re1LocalShareActivity, storage };
}

test("opening a post link stores the sharer's name and exact post ID locally", () => {
  const h = harness("?post=post-42&by=Owais");
  const list = h.api.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].name, "Owais");
  const items = h.api.getConversation("Owais");
  assert.equal(items.length, 1);
  assert.equal(items[0].contentId, "post-42");
  assert.equal(new URL(items[0].href, "https://sawantwadi-by-the12.pages.dev").searchParams.get("post"), "post-42");
});

test("shared activity keeps the sharer's profile photo and strips it from the preview URL", () => {
  const photo = "https://lh3.googleusercontent.com/profile-photo";
  const h = harness("?post=post-42&by=Owais&byAvatar=" + encodeURIComponent(photo));
  const item = h.api.getConversation("Owais")[0];
  assert.equal(item.sharerAvatar, photo);
  assert.equal(h.api.list()[0].avatar, photo);
  const previewUrl = new URL(item.href, "https://sawantwadi-by-the12.pages.dev");
  assert.equal(previewUrl.searchParams.has("by"), false);
  assert.equal(previewUrl.searchParams.has("byAvatar"), false);
});

test("custom share note is stored for the DM only and removed from the content URL", () => {
  const note = "Meet me here after lunch 🙂";
  const h = harness("?post=post-42&by=Owais&note=" + encodeURIComponent(note));
  const item = h.api.getConversation("Owais")[0];
  assert.equal(item.note, note);
  const previewUrl = new URL(item.href, "https://sawantwadi-by-the12.pages.dev");
  assert.equal(previewUrl.searchParams.has("note"), false);
});

test("custom share notes are limited to 180 characters", () => {
  const h = harness("?post=post-42&by=Owais&note=" + "x".repeat(240));
  assert.equal(h.api.getConversation("Owais")[0].note.length, 180);
});

test("repeat opens update one saved link instead of duplicating it", () => {
  const h = harness("?post=post-42&by=Owais");
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=post-42&by=Owais", 1000);
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?post=post-42&by=Owais", 2000);
  const items = h.api.getConversation("Owais");
  assert.equal(items.length, 1);
  assert.equal(items[0].openCount, 3);
  assert.equal(items[0].lastOpened, 2000);
});

test("collection and notification links are stored by sharer locally", () => {
  const h = harness("");
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?collection=abc123&by=Riya", 3000);
  h.api.record("https://sawantwadi-by-the12.pages.dev/index.html?notification=n11&by=Riya", 4000);
  const items = h.api.getConversation("Riya");
  assert.deepEqual(items.map(item => item.type).sort(), ["collection", "notification"]);
});

test("shared post preview is plain and uses media-specific thumbnail proportions", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /post-preview-media--" \+ mediaKind/);
  assert.doesNotMatch(page, /post-preview-card|message-bubble/);
  assert.match(html, /post-preview-media--short\{[^}]*aspect-ratio:9\/16/);
  assert.match(html, /post-preview-media--long\{[^}]*aspect-ratio:16\/9/);
  assert.match(html, /message-avatar\{width:52px;height:52px/);
});

test("links without a sharer name are ignored", () => {
  const h = harness("?post=post-42");
  assert.equal(h.api.list().length, 0);
});

test("saved preview links remove attribution so the embedded page is not recorded again", () => {
  const h = harness("?post=post-42&by=Owais");
  const item = h.api.getConversation("Owais")[0];
  const previewUrl = new URL(item.href, "https://sawantwadi-by-the12.pages.dev");
  assert.equal(previewUrl.searchParams.has("by"), false);
  assert.equal(previewUrl.searchParams.has("byAvatar"), false);
});

test("text-only share links store the sharer and message without a content preview", () => {
  const message = "Hey, check this out when you get a chance.";
  const photo = "https://lh3.googleusercontent.com/profile-photo";
  const h = harness("?by=Owais&byAvatar=" + encodeURIComponent(photo) + "&message=" + encodeURIComponent(message));
  const items = h.api.getConversation("Owais");
  assert.equal(items.length, 1);
  const item = items[0];
  assert.equal(item.type, "message");
  assert.equal(item.message, message);
  assert.equal(item.sharerAvatar, photo);
  const previewUrl = new URL(item.href, "https://sawantwadi-by-the12.pages.dev");
  assert.equal(previewUrl.searchParams.has("message"), false);
  assert.equal(previewUrl.searchParams.has("by"), false);
});

test("text-only shared messages are limited to 180 characters", () => {
  const h = harness("?by=Owais&message=" + "x".repeat(240));
  const items = h.api.getConversation("Owais");
  assert.equal(items.length, 1);
  assert.equal(items[0].message.length, 180);
});

test("text-only messages without a sharer name are ignored", () => {
  const h = harness("?message=Hello");
  assert.equal(h.api.list().length, 0);
});

test("shared activity page renders text messages as text-only content and supports composing", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /share-message-box/);
  assert.match(page, /messageBox\.textContent = item\.message/);
  assert.match(page, /openConversation\(person\.name, person\.key/);
  assert.match(html, /id="composeButton"/);
  assert.match(html, /maxlength="180"/);
});



test("hold-to-share location links are saved as location items with their map details", () => {
  const title = "Quiet sunset point";
  const photo = "https://images.example.com/spot.jpg";
  const video = "https://videos.example.com/spot.mp4";
  const query = "?loc=16.003210,73.533210&t=" + encodeURIComponent(title) +
    "&i=" + encodeURIComponent(photo) + "&v=" + encodeURIComponent(video) +
    "&by=Owais&byAvatar=" + encodeURIComponent("https://lh3.googleusercontent.com/profile-photo");
  const h = harness(query);
  const item = h.api.getConversation("Owais")[0];

  assert.equal(item.type, "location");
  assert.equal(item.contentId, "16.003210,73.533210");
  assert.equal(item.locationTitle, title);
  assert.equal(item.locationImage, photo);
  assert.equal(item.locationVideo, video);
  assert.equal(item.sharerAvatar, "https://lh3.googleusercontent.com/profile-photo");

  const previewUrl = new URL(item.href, "https://sawantwadi-by-the12.pages.dev");
  assert.equal(previewUrl.searchParams.get("loc"), "16.003210,73.533210");
  assert.equal(previewUrl.searchParams.get("t"), title);
  assert.equal(previewUrl.searchParams.get("i"), photo);
  assert.equal(previewUrl.searchParams.get("v"), video);
  assert.equal(previewUrl.searchParams.has("by"), false);
  assert.equal(previewUrl.searchParams.has("byAvatar"), false);
});

test("hold-to-share links with invalid coordinates are ignored", () => {
  const h = harness("?loc=91,181&by=Owais");
  assert.equal(h.api.list().length, 0);
});

test("shared activity shows a pinned map preview that opens the original location link", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /function buildLocationPreview\(item\)/);
  assert.match(page, /location-map-pin/);
  assert.match(page, /openOriginalPost\(item\)/);
  assert.match(html, /\.location-map-preview/);
  assert.match(page, /© OpenStreetMap contributors/);
});

test("DM read position persists per sharer without changing shared item records", () => {
  const h = harness("?post=post-42&by=Owais");
  h.api.setConversationState("Owais", {
    lastViewedAt: 123456,
    lastViewedItemKey: "owais|post|post-42"
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(h.api.getConversationState("Owais"))),
    { lastViewedAt: 123456, lastViewedItemKey: "owais|post|post-42" }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(h.api.getConversationState("Someone else"))),
    { lastViewedAt: 0, lastViewedItemKey: "" }
  );
});

test("DM page labels every shared item and restores the saved thread position", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /function displayKind\(item\)/);
  assert.match(page, /newLabel\.textContent = "New " \+ displayKind\(newestUnseen\)/);
  assert.match(page, /person-new-label/);
  assert.doesNotMatch(page, /new-items-divider/);
  assert.match(html, /\.person-new-label\{font-weight:800/);
  assert.match(page, /getConversationState/);
  assert.match(page, /lastViewedItemKey/);
  assert.match(page, /row\.scrollIntoView\(\{ block: "start" \}\)/);
});

test("DM search filters the open conversation by message, note, location and post details", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /function filterConversationItems\(items, query\)/);
  assert.match(page, /item\.message/);
  assert.match(page, /item\.note/);
  assert.match(page, /item\.locationTitle/);
  assert.match(page, /getPostTitle\(post\)/);
  assert.match(page, /\$\("threadSearchInput"\)\.addEventListener\("input"/);
  assert.match(html, /id="threadSearchInput"/);
  assert.match(page, /searchFocus.*conversationView/s);
});


test("DM navigation uses lightweight compositor-only transitions on low-end devices", async () => {
  const page = await readFile(new URL("../share-activity-page.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../share-activity.html", import.meta.url), "utf8");
  assert.match(page, /function animateSharedAvatar\(fromElement, toElement\)/);
  assert.match(page, /function animateViewTransition\(fromView, toView, direction\)/);
  assert.match(page, /function animateMessageEntrance\(container\)/);
  assert.match(page, /function animateHeaderCopy\(title, subtitle\)/);
  assert.match(page, /function animateSearchPanel\(panel, button, opening\)/);
  assert.match(page, /function animateSearchIcon\(button, opening\)/);
  assert.doesNotMatch(page, /cloneNode\(true\)|position:\s*"fixed"/);
  assert.match(page, /dataset\.personKey/);
  assert.match(page, /animateSharedAvatar\(originElement/);
  assert.match(page, /animateSharedAvatar\(threadAvatar, returnAvatar\)/);
  assert.match(page, /animateViewTransition\(inboxView, conversationView, "forward"\)/);
  assert.match(page, /animateViewTransition\(conversationView, inboxView, "back"\)/);
  assert.match(page, /animateMessageEntrance\(\$\("threadItems"\)\)/);
  assert.match(page, /querySelectorAll\("\.message-row"\)\)\.slice\(0, 3\)/);
  const viewMotion = page.match(/function animateViewTransition\(fromView, toView, direction\) \{([\s\S]*?)\n  \}\n\n  function animateHeaderCopy/)[1];
  assert.doesNotMatch(viewMotion, /getBoundingClientRect|fromView\.animate|position:/);
  assert.match(viewMotion, /toView\.animate/);
  assert.match(viewMotion, /offsetX = direction === "forward" \? 24 : -20/);
  assert.match(viewMotion, /translate3d\(" \+ offsetX \+ "px,0,0\)/);
  const searchMotion = page.match(/function animateSearchPanel\(panel, button, opening\) \{([\s\S]*?)\n  \}\n\n  function safeUrl/)[1];
  assert.doesNotMatch(searchMotion, /width:/);
  assert.match(searchMotion, /scaleX/);
  assert.match(page, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(page, /clipPath|clip-path/);
  assert.match(html, /\.thread-search-box/);
  assert.match(html, /prefers-reduced-motion:reduce/);
});
