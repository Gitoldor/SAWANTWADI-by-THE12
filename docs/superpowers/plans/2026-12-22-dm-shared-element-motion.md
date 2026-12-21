# Shared activity DM shared-element motion implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Replace the circular DM reveal with a continuous profile-avatar transition, natural view movement, staggered content entrance, and a refined search morph.

**Architecture:** Keep the current inbox and conversation DOM. Use the Web Animations API for transform/opacity, a temporary fixed-position avatar clone for shared-element FLIP, and small CSS states for search. No new library.

**Tech Stack:** Existing HTML/CSS/vanilla JavaScript, Web Animations API, Node test suite.

**Spec:** `docs/superpowers/specs/2026-12-22-dm-shared-element-motion-design.md`

## Global Constraints
- DM / Shared activity only.
- No new dependencies or backend calls.
- Preserve unread labels, read-position, share previews and search filtering.
- Respect `prefers-reduced-motion`.
- Keep animations transform/opacity-based and short enough for low-end phones.

## Review Focus
- Direct incoming-message open without a tapped row uses a safe fallback.
- Back after a filtered inbox still locates the correct sharer row.
- Rapid open/back taps do not leave duplicate overlay avatars or hidden controls.
- Missing profile photos still animate using the initials avatar.
- Reduced-motion users get no motion and all views remain visible.

---

### Task 1: Motion regression tests

**Files:**
- Modify: `tests/share-activity-local.test.mjs`

**Interfaces:**
- Produces: regression checks for shared avatar FLIP, view transitions, staggered item entrance, search morph and reduced-motion behavior.

- [ ] Add tests that require a shared-avatar helper and reversible open/close calls.
- [ ] Add tests for view transition and staggered conversation content.
- [ ] Add tests that prohibit the old circular clip-path reveal.
- [ ] Run the existing test file and confirm the new checks fail because the motion implementation is missing.

### Task 2: Shared-element DM transitions

**Files:**
- Modify: `share-activity-page.js`
- Modify: `share-activity.html`

**Interfaces:**
- Consumes: person row, row avatar, topbar avatar, inbox/conversation views and thread search panel.
- Produces: `animateSharedAvatar(fromElement, toElement)`, `animateViewTransition(fromView, toView, direction)`, and reversible search entrance behavior.

- [ ] Add stable person keys to inbox rows and a safe avatar-clone FLIP helper.
- [ ] Replace the circular reveal with an inbox-to-chat slide/fade and reverse it on back.
- [ ] Move the sender avatar between the tapped row and chat header; reverse it to the matching row on back.
- [ ] Stagger the first visible message rows with small opacity/translate transitions.
- [ ] Refine search open/close to a short icon-led expand/collapse.
- [ ] Add safe fallbacks and reduced-motion handling.
- [ ] Bump the page script cache key.
- [ ] Run the full Node test suite and syntax-check the page script.
