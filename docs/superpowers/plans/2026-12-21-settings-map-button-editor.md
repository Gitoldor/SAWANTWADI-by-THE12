# Settings → Map Button Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (\`- [ ]\`) syntax for tracking.

**Goal:** Replace the triple-click map-button editor trigger with a Settings → Buttons → Map editor → Save → Settings flow.

**Architecture:** Add a small standalone Settings page and a menu link. Reuse the existing map page with \`mapUiEdit=1\`; the existing arranger stages positions in memory and commits them only when its top-left Save control is clicked.

**Tech Stack:** Existing HTML, CSS, classic JavaScript, localStorage, Node.js built-in test runner.

**Spec:** \`docs/superpowers/specs/2026-12-21-settings-map-button-editor-design.md\`

## Global Constraints
- Preserve localStorage key \`the12-map-ui-positions-v1\`.
- Keep the existing map control target selector and recenter exclusion.
- Do not add a backend, database, dependency, or new map instance.
- Do not persist drag changes until Save.
- Remove the triple-click trigger completely.

## Review Focus
- Opening the map without the editor flag must not start edit mode.
- Leaving the editor without saving must leave persisted positions unchanged.
- A storage write failure must not navigate away from the map.
- Controls inserted after map startup must still be available to arrange.
- The recenter control must remain excluded from arrangement.

---

### Task 1: Build and verify the Settings-driven map button editor

**Files:**
- Create: \`tests/map-ui-arrange.test.mjs\`
- Create: \`settings.html\`
- Modify: \`menu.html\`
- Modify: \`map-ui-arrange.js\`
- Modify: \`index.html\`

**Interfaces:**
- Settings → Buttons navigates to \`index.html?mapUiEdit=1\`.
- The arranger reads \`mapUiEdit\` from \`window.location.search\`.
- Save writes the current \`positions\` object to \`the12-map-ui-positions-v1\` and returns to \`settings.html\`.

- [ ] **Step 1: Write the failing tests**
  - Test that the menu has a Settings item after Login / Account.
  - Test that Settings has a Buttons item linking to \`index.html?mapUiEdit=1\`.
  - Test that the map editor starts only from the URL flag and has no triple-click counter/toggle.
  - Test that drag completion does not write localStorage and that the Save handler does.
  - Test that Save control is fixed at the top-left and returns to Settings.
  - Test that index.html loads the updated editor script version.

- [ ] **Step 2: Run tests to verify RED**

Run: \`node --test tests/map-ui-arrange.test.mjs\`

Expected: FAIL because the Settings page and Save flow do not exist yet, and the editor still contains the triple-click trigger.

- [ ] **Step 3: Implement the Settings entry and page**
  - Append Settings after the existing Login / Account item in \`menu.html\`.
  - Create \`settings.html\` with a Settings header, a return link to \`menu.html\`, and Buttons as its first and only setting.

- [ ] **Step 4: Implement the editor save flow**
  - Remove \`lastButtonClick\` and the click-count listener.
  - Start editing only when \`mapUiEdit=1\`.
  - Keep pointer-up changes in the in-memory \`positions\` object.
  - Add the top-left Save control; persist on click, and navigate to \`settings.html\` only if storage succeeds.

- [ ] **Step 5: Update the map script cache version**

Bump the \`map-ui-arrange.js\` query version in \`index.html\` so clients load the new logic.

- [ ] **Step 6: Run the focused and full test suites**

Run: \`node --test tests/map-ui-arrange.test.mjs\`

Expected: PASS.

Run: \`node --test tests/*.test.mjs\`

Expected: PASS for all repository tests.

Run: \`find . -name '*.js' -not -path './.git/*' -not -path './cloudflare-multiplayer/worker.js' -print0 | xargs -0 -n1 node --check\`

Expected: no syntax errors.

- [ ] **Step 7: Commit the change**

Commit with message: \`Add Settings flow for map button arrangement\`.
