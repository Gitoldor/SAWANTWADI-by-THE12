import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../server.js", import.meta.url), "utf8");
const routeStart = source.indexOf('// Read-only share activity.');
const routeEnd = source.indexOf('if (req.method !== "GET" || !["/places"', routeStart);
const route = source.slice(routeStart, routeEnd);

test("API server source parses after removing ESM imports and listener startup", () => {
  const executable = source.replace(/^import .*;.*$/gm, "").replace(/server\.listen\(PORT,[\s\S]*?\);\s*$/, "");
  assert.doesNotThrow(() => new vm.Script(executable));
});

test("share ownership always comes from a verified session identity", () => {
  assert.match(route, /const identity = await resolveIdentity\(body\)/);
  assert.match(route, /\[identity\.email,/);
  assert.match(route, /s\.owner_email=\? COLLATE NOCASE/);
  assert.doesNotMatch(route, /body\.ownerEmail|body\.owner_email/);
});

test("repeat opens are deduplicated per share and verified visitor", () => {
  assert.match(route, /PRIMARY KEY \(share_id, visitor_email\)/);
  assert.match(route, /ON CONFLICT\(share_id,visitor_email\) DO UPDATE/);
  assert.match(route, /open_count=share_visits\.open_count\+1/);
});

test("anonymous opens are aggregated without storing network fingerprints", () => {
  assert.match(route, /visitor_email TEXT NOT NULL DEFAULT ''/);
  assert.match(route, /visitor_key TEXT NOT NULL DEFAULT ''/);
  assert.match(route, /v\.visitor_email=''/);
  assert.doesNotMatch(route, /ip_address|fingerprint|user_agent/i);
});

test("detail endpoint scopes visitor records to the signed-in sharer", () => {
  assert.match(route, /WHERE s\.owner_email=\? COLLATE NOCASE AND v\.visitor_email=\? COLLATE NOCASE/);
});
