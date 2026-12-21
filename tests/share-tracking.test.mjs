import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../share-tracking.js", import.meta.url), "utf8");
const makeHarness = ({ user = { displayName: "Test Visitor", picture: "https://example.com/p.png" }, sessionToken = "test-session", search = "", fetchImpl } = {}) => {
  const requests = [];
  const listeners = {};
  const window = {
    Sho1re1Auth: user ? {
      getUser: () => user,
      getSessionToken: () => sessionToken,
      ensureSessionToken: async () => sessionToken,
      getCredential: () => ""
    } : null
  };
  const document = {
    readyState: "loading",
    addEventListener: (name, fn) => { listeners[name] = fn; }
  };
  const sandbox = {
    window,
    document,
    location: { href: "https://sawantwadi-by-the12.pages.dev/index.html" + search, search, },
    URL,
    URLSearchParams,
    Promise,
    JSON,
    String,
    fetch: async (url, options) => {
      requests.push({ url, options, body: JSON.parse(options.body) });
      if (fetchImpl) return fetchImpl(url, options);
      return { ok: true, json: async () => ({ success: true, shareId: "11111111-1111-4111-8111-111111111111" }) };
    },
    console: { warn() {} }
  };
  vm.runInNewContext(source, sandbox);
  return { tracking: window.Sho1re1ShareTracking, requests, document, listeners };
};

test("createShareLink preserves the original post URL and appends share_id", async () => {
  const h = makeHarness();
  const result = await h.tracking.createShareLink({
    url: "https://sawantwadi-by-the12.pages.dev/index.html?post=p-22&by=Sawantwadi",
    contentType: "post",
    contentId: "p-22",
    title: "A post"
  });
  const parsed = new URL(result);
  assert.equal(parsed.searchParams.get("post"), "p-22");
  assert.equal(parsed.searchParams.get("by"), "Sawantwadi");
  assert.equal(parsed.searchParams.get("share_id"), "11111111-1111-4111-8111-111111111111");
  assert.equal(h.requests[0].body.action, "create");
});

test("createShareLink falls back to the normal link when the API is unavailable", async () => {
  const original = "https://sawantwadi-by-the12.pages.dev/index.html?post=p-22";
  const h = makeHarness({ fetchImpl: async () => { throw new Error("offline"); } });
  assert.equal(await h.tracking.createShareLink({ url: original, contentType: "post", contentId: "p-22" }), original);
});

test("opening a tracked link records one visit without forcing session refresh", async () => {
  const h = makeHarness({ search: "?share_id=11111111-1111-4111-8111-111111111111" });
  h.document.readyState = "complete";
  // The harness is already initialized; call explicitly to exercise the same load hook.
  await h.tracking.recordCurrentVisit();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].body.action, "visit");
  assert.equal(h.requests[0].body.shareId, "11111111-1111-4111-8111-111111111111");
  assert.equal(h.requests[0].body.sessionToken, "test-session");
});
