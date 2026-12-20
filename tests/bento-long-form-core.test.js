const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../bento-long-form-core.js");

test("getVideos includes only normalized long-form video records", () => {
  const items = [
    { id: "long-1", type: "video" },
    { id: "short-1", type: "shorts" },
    { id: "post-1", type: "post" },
    null
  ];
  assert.deepEqual(core.getVideos(items).map((item) => item.id), ["long-1"]);
});

test("getVideoMeta formats only metadata supplied by the source", () => {
  const meta = core.getVideoMeta({
    views: 1250,
    published_at: "2026-12-19T00:00:00.000Z"
  }, new Date("2026-12-21T00:00:00.000Z"));
  assert.deepEqual(meta, ["1.3K views", "2 days ago"]);
  assert.deepEqual(core.getVideoMeta({ title: "No metadata" }), []);
  assert.deepEqual(
    core.getVideoMeta({ createdOn: "2026-12-19T00:00:00.000Z" }, new Date("2026-12-21T00:00:00.000Z")),
    ["2 days ago"]
  );
});

test("safeVideoUrl accepts HTTP(S) and rejects unsafe or empty values", () => {
  assert.equal(core.safeVideoUrl("https://youtu.be/example"), "https://youtu.be/example");
  assert.equal(core.safeVideoUrl("javascript:alert(1)"), "");
  assert.equal(core.safeVideoUrl(""), "");
});
