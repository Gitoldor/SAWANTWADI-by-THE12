# Share Activity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add share-open tracking and a private, read-only visitor activity inbox for shared Sho1re1 content.

**Architecture:** Reuse the existing `sawantwadi-read-api` service on branch `render-read-api` and its Cloudflare D1 connection. Add a small front-end tracker that appends a `share_id` to existing share URLs and records opens; add a separate activity page with a visitor list and DM-like read-only detail view.

**Tech Stack:** Existing vanilla JavaScript, HTML/CSS, Node.js HTTP API, Cloudflare D1 via the existing API helper, existing Sho1re1 signed sessions / Google credential validation.

**Spec:** `docs/superpowers/specs/2026-12-21-share-activity-design.md`

## Global Constraints

- Keep current post, collection, and notification share destinations working.
- No messaging, IP logging, device fingerprinting, or forced login to open a share.
- Use verified identity from the existing API; never trust URL `by` or client-provided email as identity.
- Anonymous opens remain anonymous and are not shown as named people.
- Reuse the existing API service and D1 configuration; do not create another backend service.
- If tracking fails, share/open behavior must fall back gracefully to the current untracked link.

## Review Focus

- Signed-out sharer: share still works, but no named owner tracking is created.
- Signed-out visitor: anonymous count increments without a visitor identity.
- Sharer opens their own link: do not add the sharer to their own visitor list.
- Invalid or unknown share ID: ignore tracking and preserve the existing destination.
- Repeated opens by one signed-in visitor: one visitor row with incremented count and updated last-opened time.
- Unauthorized account requests another sharer's activity: return 403 / no data.

---

### Task 1: Add share tracking endpoints to the existing API

**Files:**
- Modify: `server.js` on branch `render-read-api`
- Modify/Create: `tests/share-activity-api.test.mjs` on branch `render-read-api`

**Interfaces:**
- `POST /share-links`: authenticated; accepts `contentType`, `contentId`, `title`, `image`, `destination`; derives owner from verified identity and returns `shareId`.
- `POST /share-visits`: accepts `shareId` and optional auth; derives visitor identity only from verified session/Google credential; returns recorded/anonymous status.
- `POST /share-activity`: authenticated; action `list` returns visitors and anonymous count for the owner; action `detail` accepts a verified visitor email and returns only that visitor's shared items for the owner.
- D1 tables are created idempotently by the API, following existing `ensureImageUploadsTable` conventions.

- [ ] **Step 1: Write failing API tests** for table creation, authenticated share creation, anonymous visit, signed-in visit, self-open exclusion, deduplication, list/detail ownership, and invalid IDs.
- [ ] **Step 2: Run** `node --test tests/share-activity-api.test.mjs`; confirm expected failures.
- [ ] **Step 3: Implement** input validation, D1 schema helpers, signed identity resolution, and the three routes in `server.js`. Export or isolate the server startup only as needed for the built-in Node test runner.
- [ ] **Step 4: Run** `node --test tests/share-activity-api.test.mjs`; all tests must pass.
- [ ] **Step 5: Commit** API and tests on `render-read-api`.

### Task 2: Add the reusable front-end tracking helper

**Files:**
- Create: `share-tracking.js` on the default branch
- Modify: `Universal.js`
- Modify: `saved-page.js`
- Modify: `notification-share.js`
- Modify: `index.html` and the relevant saved/notification page script includes

**Interfaces:**
- `Sho1re1ShareTracking.createShareLink({ url, contentType, contentId, title, image })` returns a tracked URL when signed-in API creation succeeds, otherwise the unchanged URL.
- `Sho1re1ShareTracking.recordCurrentVisit()` reads `share_id`, resolves the current authenticated session if available, and posts a lightweight visit event without blocking page rendering.

- [ ] **Step 1: Add tests** for URL preservation, query parameter preservation, API-failure fallback, and visit recording with/without auth.
- [ ] **Step 2: Run** the focused helper tests and confirm failures.
- [ ] **Step 3: Implement** the helper using the existing `Sho1re1Auth` methods and `https://sawantwadi-read-api.onrender.com`.
- [ ] **Step 4: Integrate** the helper into post, collection, and notification share generation without changing their destination parameters.
- [ ] **Step 5: Record** visits after the target page has loaded; do not delay opening the post/map.
- [ ] **Step 6: Run** focused tests and the existing `tests/performance-regression.test.mjs`.
- [ ] **Step 7: Commit** front-end tracker and integrations.

### Task 3: Build the Share Activity page

**Files:**
- Create: `share-activity.html`
- Create: `share-activity.js`
- Modify: `menu.html`

**Interfaces:**
- Page uses existing `Sho1re1Auth` session and `POST /share-activity`.
- List mode renders visitors, last-opened time, view count, and anonymous count.
- Detail mode renders the visitor's shared-item timeline and a read-only item preview; no composer or message send controls.

- [ ] **Step 1: Add UI tests** for empty state, visitor rows, anonymous aggregate, visitor selection, and back navigation.
- [ ] **Step 2: Implement** responsive monochrome UI and API loading/error states.
- [ ] **Step 3: Add** a `Shared activity` menu entry.
- [ ] **Step 4: Run** UI/helper tests and check mobile layout at narrow viewport sizes.
- [ ] **Step 5: Commit** page and menu integration.

### Task 4: End-to-end verification

**Files:**
- Test: API and front-end tests from Tasks 1–3.

- [ ] Verify a new post link retains `?post=ID` and adds `share_id`.
- [ ] Verify collection and notification links retain their original destination parameters.
- [ ] Verify a second signed-in account appears by name after opening a tracked link.
- [ ] Verify tapping that name opens the read-only activity detail with the correct shared item.
- [ ] Verify anonymous opens only affect the anonymous count.
- [ ] Verify old links still open normally and are not retroactively tracked.
- [ ] Verify activity APIs reject requests from a different sharer account.
- [ ] Run `node --test` for the API tests and `node --test tests/performance-regression.test.mjs` on the default branch.
