import test from "node:test";
import assert from "node:assert/strict";
import { normalizeHashtags } from "./hashtags.js";

test("normalizes tags with or without a leading hash", () => {
  assert.equal(normalizeHashtags("#Sawantwadi food #LocalNews"), "#Sawantwadi #food #LocalNews");
});

test("splits comma-separated tags and removes duplicates case-insensitively", () => {
  assert.equal(normalizeHashtags("#Food, food, #Konkani"), "#Food #Konkani");
});

test("allows an empty hashtag field", () => {
  assert.equal(normalizeHashtags(""), "");
});

test("rejects malformed tags", () => {
  assert.throws(() => normalizeHashtags("#good #bad-tag"), /letters, numbers and underscores/);
});

test("rejects more than ten hashtags", () => {
  assert.throws(() => normalizeHashtags(Array.from({length:11},(_,i)=>"#tag"+i).join(" ")), /10 hashtags/);
});
