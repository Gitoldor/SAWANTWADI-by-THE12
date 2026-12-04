# Sawantwadi Stability and Performance Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Improve stability and low-end-device performance without changing existing UI, UX, or functionality.

**Architecture:** Keep the current vanilla JS pages and script order. Fix concrete lifecycle/performance issues at their source, preserve public interfaces, and add lightweight repository-level verification.

**Tech Stack:** HTML, CSS, vanilla JavaScript, GitHub Pages, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-04-app-stability-performance-design.md`

## Global Constraints
- Preserve all current visual and interaction behavior.
- Do not change APIs, data formats, auth, payment, plan access, map engine, or feature scope.
- Do not eager-load MAX-only modules.
- Avoid new runtime dependencies.
- Never claim real-device performance without a device trace.

## Review Focus
- Repeated DOM mutations outside the active media view must not trigger expensive full-feed rescans.
- Re-rendering carousel cards must not duplicate listeners or lose focus behavior.
- Hidden/background tabs must not accumulate timers or animation work.
- Script ordering and globals must remain intact.
- Slow network/API failures must continue to use existing cache/fallback behavior.

---

### Task 1: Baseline and dependency map

**Files:** repository HTML/JS/CSS, workflow files.

- [ ] Inventory all entry pages, script references, external libraries, observers, timers, animation loops, and network calls.
- [ ] Record current script ordering and lazy-loaded feature boundaries.
- [ ] Identify the highest-impact verified defects; do not change code during inventory.
- [ ] Record unavailable browser/device measurements.

**Verification:** repository tree and source review; no claims about runtime metrics.

### Task 2: Remove unnecessary global observer work

**Files:** `carousel-focus.js`, `media-universal.js`, `media-universalshorts.js` only where the active view roots are confirmed.

- [ ] Add focused regression checks for observer scope and one-time installation.
- [ ] Confirm the carousel element is stable and does not require a document-wide observer.
- [ ] Scope media mutation handling to the actual dynamic feed/shorts root and process only inserted nodes.
- [ ] Preserve deep-link opening and dynamically inserted share controls.

**Verification:** regression checks plus syntax checks; compare observer target and callback work before/after.

### Task 3: Main map and data lifecycle review

**Files:** `index.html`, `app.js`, `map-only-swipe.js`, `nearby-sort.js`, `my-location.js`, `carousel-focus.js`.

- [ ] Trace map/card rendering, marker updates, filtering, saved-post reconciliation, and location events.
- [ ] Fix only proven duplicate work, stale state, unbounded callbacks, or error paths.
- [ ] Preserve map gestures, card focus, map modes, and data fallback behavior.

**Verification:** focused regression checks and full JS syntax check.

### Task 4: Media, notifications, and account lifecycle review

**Files:** media pages/modules, `notification.js`, `google-login.js`, `pro-access.js`, `cloud-saves.js`.

- [ ] Review feed observer/timer lifecycles, media playback cleanup, fetch cancellation, and event listener duplication.
- [ ] Preserve login persistence, plan gating, save behavior, and notification presentation.
- [ ] Fix only evidenced lifecycle leaks or repeated work.

**Verification:** focused checks and full JS syntax check.

### Task 5: MAX drive and multiplayer review

**Files:** `max-feature-loader.js`, `max-drive-osrm.js`, `max-plane.js`, `multiplayer.js`, `cloudflare-multiplayer/worker.js`.

- [ ] Confirm MAX modules remain lazy-loaded.
- [ ] Review RAF loops, route request throttling/cancellation, marker redraws, reconnect behavior, and teardown.
- [ ] Preserve drive controls, vehicle behavior, paid access, server persistence, and multiplayer protocol.

**Verification:** focused static checks and syntax checks; no live multiplayer claim without runtime testing.

### Task 6: Quality gates and final review

**Files:** `.github/workflows/quality-checks.yml` and any focused tests added.

- [ ] Add a dependency-free JavaScript syntax check for all repository JS.
- [ ] Run the repository checks on the updated branch.
- [ ] Review the final diff for unintended UI/API/behavior changes.
- [ ] Report verified fixes separately from untested runtime risks.

**Verification:** GitHub Actions success and final source re-fetch.
