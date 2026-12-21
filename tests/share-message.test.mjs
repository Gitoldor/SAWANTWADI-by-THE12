import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../share-message.js", import.meta.url), "utf8");

function loadHelper({ name = "Owais", picture = "https://lh3.googleusercontent.com/profile" } = {}) {
  const window = {
    Sho1re1SharedBy: {
      getName: () => name,
      getPicture: () => picture
    }
  };
  const location = { href: "https://sawantwadi-by-the12.pages.dev/index.html" };
  vm.runInNewContext(source, {
    window,
    location,
    URL,
    URLSearchParams,
    String,
    Array,
    Promise,
    Math,
    document: undefined
  });
  return window.Sho1re1ShareMessage;
}

test("normalize trims a note and caps it at 180 Unicode characters", () => {
  const helper = loadHelper();
  const longEmojiNote = "  " + "🙂".repeat(190) + "  ";
  const note = helper.normalize(longEmojiNote);
  assert.equal(Array.from(note).length, 180);
  assert.equal(note, "🙂".repeat(180));
});

test("normalize turns an empty or whitespace-only note into an empty string", () => {
  const helper = loadHelper();
  assert.equal(helper.normalize("   \n  "), "");
  assert.equal(helper.normalize(""), "");
});

test("decorateUrl adds sharer, avatar, and note without changing the content deep link", () => {
  const helper = loadHelper();
  const result = new URL(helper.decorateUrl(
    "https://sawantwadi-by-the12.pages.dev/index.html?post=p42",
    "  Check this place!  "
  ));
  assert.equal(result.searchParams.get("post"), "p42");
  assert.equal(result.searchParams.get("by"), "Owais");
  assert.equal(result.searchParams.get("byAvatar"), "https://lh3.googleusercontent.com/profile");
  assert.equal(result.searchParams.get("dm_note"), "Check this place!");
});

test("decorateUrl omits empty notes and invalid avatars", () => {
  const helper = loadHelper({ picture: "javascript:alert(1)" });
  const result = new URL(helper.decorateUrl(
    "https://sawantwadi-by-the12.pages.dev/media.html?short=s4",
    "   "
  ));
  assert.equal(result.searchParams.get("short"), "s4");
  assert.equal(result.searchParams.get("by"), "Owais");
  assert.equal(result.searchParams.has("byAvatar"), false);
  assert.equal(result.searchParams.has("dm_note"), false);
});

test("decorateUrl does not attach a message when the sharer has no display name", () => {
  const helper = loadHelper({ name: "", picture: "" });
  const result = new URL(helper.decorateUrl(
    "https://sawantwadi-by-the12.pages.dev/index.html?post=p42",
    "This needs an attributed DM"
  ));
  assert.equal(result.searchParams.has("dm_note"), false);
  assert.equal(result.searchParams.has("by"), false);
});

test("location sharing clears conflicting deep-link parameters before adding loc", async () => {
  const source = await readFile(new URL("../map-location-share.js", import.meta.url), "utf8");
  assert.match(source, /\['post','collection','notification','short','video','id','profile','server','loc'/);
});

test("every content share generator asks for a note and decorates its outgoing URL", async () => {
  const paths = [
    "Universal.js",
    "saved-page.js",
    "notification-share.js",
    "media-universal.js",
    "media-universalshorts.js",
    "media-shorts-page.js",
    "map-location-share.js",
    "pro-share-page.js",
    "multiplayer.js"
  ];
  for (const path of paths) {
    const source = await readFile(new URL("../" + path, import.meta.url), "utf8");
    assert.match(source, /Sho1re1ShareMessage/, path + " should use shared message helper");
    assert.match(source, /\.ask\(/, path + " should open the message composer");
    assert.match(source, /decorateUrl/, path + " should encode the note and sharer");
  }
});
