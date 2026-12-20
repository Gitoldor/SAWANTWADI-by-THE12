# Bento Long Form Feed Implementation Plan

> **For agentic workers:** Implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace the Bento Long form placeholder with a mobile-first YouTube-style feed of live long-form videos.

**Architecture:** The Bento tile points to a new standalone HTML page. The page consumes `media-data.js`, while a small pure helper filters video records, safely validates links, and formats optional metadata.

**Tech Stack:** Static HTML, CSS, browser JavaScript, existing media adapter, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-21-bento-long-form-feed-design.md`

## Global Constraints
- Only normalized `type: "video"` records appear.
- Reuse the existing `Sho1re1MediaReady` promise and `media-data.js`; do not add an independent fetch.
- Preserve Shorts and From Sawantwadi posts.
- Never fabricate missing creator, views, date, thumbnail, or URL data.
- Open only validated HTTP(S) video URLs.

## Review Focus
- Empty or malformed feed: show a stable empty state and remove the skeleton.
- Missing thumbnail: retain a usable text-based video entry.
- Missing or invalid URL: disable video-opening actions and never navigate to unsafe schemes.
- Search with no matches: show a no-results state without re-fetching.
- Missing optional metadata or creator avatar: omit it cleanly without layout breakage.

---

### Task 1: Feed data helpers

**Files:**
- Create: `bento-long-form-core.js`
- Test: `tests/bento-long-form-core.test.js`

**Interfaces:**
- Produces: `Sho1re1LongFormCore.getVideos(items)`, `getVideoMeta(item, now)`, and `safeVideoUrl(value, base)`.

- [ ] Write tests that prove Shorts are excluded, available metadata is formatted, and unsafe URLs are rejected.
- [ ] Run `node --test tests/bento-long-form-core.test.js`; confirm the tests fail because the helper module is not yet implemented.
- [ ] Implement the three pure helper functions in `bento-long-form-core.js`.
- [ ] Run `node --test tests/bento-long-form-core.test.js`; confirm all tests pass.

### Task 2: YouTube-style Long Form page

**Files:**
- Create: `bento-long-form.html`
- Create: `bento-long-form.js`
- Modify: `bento-layout.html`

**Interfaces:**
- Consumes: `window.Sho1re1MediaReady`, `window.Sho1re1MediaItems`, and the helpers in `Sho1re1LongFormCore`.
- Produces: a standalone list page with local search, per-video overflow menu, loading skeleton, and empty/no-results states.

- [ ] Add the new page and client script, using the shared media adapter.
- [ ] Change only the Long form tile destination to `./bento-long-form.html`.
- [ ] Verify the scripts, path, data filtering, and menu/search handlers with syntax and structural checks.
- [ ] Re-fetch all changed files from the feature branch and compare the resulting content.

## Verification
Run `node --test tests/bento-long-form-core.test.js` and `node --check bento-long-form-core.js`, `node --check bento-long-form.js`. Also inspect the GitHub branch diff to ensure Shorts, `bento-posts.js`, and the media adapter remain unchanged.
