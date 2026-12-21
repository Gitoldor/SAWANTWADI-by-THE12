# From Sawantwadi card actions Implementation Plan

> **For agentic workers:** Execute natively in this session, task by task. Steps use checkbox syntax for tracking.

**Goal:** Add map-equivalent share and save actions to From Sawantwadi cards in both layouts, with one shared control group animated between positions.

**Architecture:** A small bridge exposes the map page's existing save/share handlers to the Bento iframe. Each Bento card owns one action group; the grid toggle reparents that group and animates its viewport displacement.

**Tech Stack:** Existing classic JavaScript, DOM APIs, IndexedDB save handler, Web Share/clipboard, CSS and Web Animations API.

**Spec:** `docs/superpowers/specs/2026-12-21-bento-card-actions-design.md`

## Global Constraints
- Reuse `Sho1re1DB_v4` / the map save handler; do not create another save store.
- Reuse the map share-link builder, including sender attribution and optional note.
- Keep the existing Bento search, card order, thumbnails, and grid flip behavior.
- Respect `prefers-reduced-motion: reduce`.

## Review Focus
- Save state is loaded before initial buttons are painted; verify a previously saved item appears active.
- Save/unsave in Bento is visible to the map handler; verify the shared handler is delegated.
- Share/save clicks must not trigger card navigation.
- Repeated 1×/2× switching must not duplicate controls or listeners.
- Reduced-motion users get no button travel animation.

---

### Task 1: Parent action bridge

**Files:**
- Modify: `main-interactions.js`
- Modify: `Universal.js`
- Test: `tests/bento-posts-actions.test.mjs`

**Interfaces:**
- Produces: `window.Sho1re1CardActions = { setupSave(button, item), isSaved(item), ready }`
- Produces: `window.Sho1re1SharePost(item)`

- [ ] Add failing bridge exposure assertions.
- [ ] Run the focused test and confirm it fails because the bridge is absent.
- [ ] Export the existing save handler/state and share handler without changing their internal behavior.
- [ ] Resolve `ready` after the existing saved-post reconciliation completes.
- [ ] Re-run the focused test.

### Task 2: Bento card controls and layout movement

**Files:**
- Modify: `bento-posts.js`
- Modify: `bento-layout.html`
- Test: `tests/bento-posts-actions.test.mjs`

**Interfaces:**
- Consumes: parent card action bridge from Task 1.
- Each card contains one `.sho-bento-post-actions` group with `.sho-bento-share-btn` and `.sho-bento-save-btn`.
- `moveCardActionsForGridMode()` reparents the group into the thumbnail in 2× and into the caption row in 1×.

- [ ] Add failing UI/transition assertions.
- [ ] Run focused test and confirm it fails because card controls and layout styles are absent.
- [ ] Add controls, parent delegation, standalone fallback and initial saved-state loading.
- [ ] Animate the controls between the title row and thumbnail bottom-right; honor reduced motion.
- [ ] Re-run focused and full tests.

### Task 3: Final verification

- [ ] Run all `tests/*.test.mjs` checks.
- [ ] Inspect the PR diff for unrelated edits and verify the existing Bento search/grid flow is untouched.
- [ ] Check CI logs and report any remaining baseline failures accurately.
