# Share Custom Message Implementation Plan

> **For agentic workers:** Implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Attach an optional 180-character note to all app content share links and show it only in the recipient's local Shared Activity conversation.

**Architecture:** Add one reusable `share-message.js` helper that provides the composer and decorates URLs with sharer metadata and `dm_note`. Extend the local activity recorder to store notes and supported share types, and render note boxes only in the Shared Activity page. Update existing share generators and destination page script loading without changing their deep-link behavior.

**Tech Stack:** Existing browser JavaScript, URL/URLSearchParams, DOM, localStorage, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-21-share-custom-message-design.md`

## Global Constraints
- No server, API, database, or cross-device synchronization.
- Message limit is 180 Unicode characters.
- The note is stored in `dm_note`.
- Only Shared Activity renders the note.
- Remove `dm_note`, `by`, and `byAvatar` from saved preview URLs; remove `dm_note` from the address bar after recording.
- Preserve existing content deep-link parameters and share fallbacks.

## Review Focus
- Empty, whitespace-only, and emoji messages at the 180-character limit.
- Same sharer sharing the same item with two different notes versus opening the same link repeatedly.
- Incoming links on alternate media pages and links with no `dm_note`.
- Malformed/oversized/unsafe message URL values and profile image URLs.
- Canceling the composer before native share or clipboard fallback.

---

### Task 1: Shared composer and URL helper

**Files:**
- Create: `share-message.js`
- Create: `tests/share-message.test.mjs`
- Modify: `index.html`, `saved.html`, `media.html`, `media-shorts.html`, `media-short-player.html`, `bento-shorts.html`, `pro-share.html`

**Interfaces:**
- Produces `Sho1re1ShareMessage.ask()` which resolves to a message string or `null` on cancel.
- Produces `Sho1re1ShareMessage.normalize(value)`, `decorateUrl(url, message)`, and `MAX_LENGTH = 180`.

- [ ] Write tests for trimming/capping Unicode text and for adding `by`, `byAvatar`, and `dm_note` to a URL without disturbing existing content parameters.
- [ ] Run the tests and confirm they fail because `share-message.js` is absent.
- [ ] Implement the modal composer and helper API.
- [ ] Add the helper to each page before the relevant share-handler scripts; add shared attribution and local activity recorder on pages which receive share links.
- [ ] Run the focused tests and JavaScript syntax checks.

### Task 2: Local activity and DM-only note display

**Files:**
- Modify: `share-activity-local.js`
- Modify: `share-activity-page.js`
- Modify: `share-activity.html`
- Modify: `tests/share-activity-local.test.mjs`

**Interfaces:**
- Activity records add `message` and support `post`, `collection`, `notification`, `location`, `profile`, and `invite`.
- Distinct non-empty messages create distinct entries; repeated same link increments its open count.
- A preview URL excludes `by`, `byAvatar`, and `dm_note`.

- [ ] Write tests for note storage, URL stripping, message-specific deduplication, generic share kinds, and note rendering.
- [ ] Run the tests and confirm they fail before changing production code.
- [ ] Extend parsing/storage and remove `dm_note` from the visible URL after recording.
- [ ] Render a plain note box only beneath the relevant item in Shared Activity.
- [ ] Run focused tests and syntax checks.

### Task 3: Apply composer to all share generators

**Files:**
- Modify: `Universal.js`, `saved-page.js`, `notification-share.js`, `media-universal.js`, `media-universalshorts.js`, `media-shorts-page.js`, `map-location-share.js`, `pro-share-page.js`, `multiplayer.js`
- Modify: `tests/share-message.test.mjs`, `tests/performance-regression.test.mjs`

- [ ] Add a test asserting every share generator calls the shared composer and URL decorator.
- [ ] Run it and confirm it fails before updating share handlers.
- [ ] Update each share action, including copy and native-share paths, to ask for the note and decorate its URL.
- [ ] Preserve Cancel behavior and existing deep-link parameters.
- [ ] Run targeted tests, all existing tests, and syntax checks on every changed JavaScript file.

### Task 4: Review and deployment verification

**Files:**
- Review all changed files and the final diff.

- [ ] Check for unintended API/backend calls and confirm only the DM page renders `dm_note`.
- [ ] Verify every supported share target loads the local activity recorder.
- [ ] Run the complete available test suite.
- [ ] Create a PR, review the diff, merge it, and verify the Cloudflare Pages production deployment.
