# Local Share Activity Implementation Plan

**Goal:** Save links a person opens on this device, grouped by the sharer's name, and show each sharer's shared content in a read-only DM-style view.

**Architecture:** The existing `by` query parameter supplies the sharer name; `post`, `collection`, or `notification` supplies the content ID. A small frontend script stores records in localStorage. The activity page groups records by sharer and previews the selected original link in an iframe with the `by` parameter removed, preventing duplicate recording.

**Tech Stack:** Existing HTML, CSS, vanilla JavaScript, localStorage; no backend, API, database, network tracking, or messaging.

**Spec:** User's clarification in the conversation on 2026-12-21.

## Global Constraints
- Store activity only in the current browser's localStorage.
- Do not add API requests or backend code.
- Do not change how existing share links resolve their content IDs.
- Keep the detail view read-only; no message composer.

## Review Focus
- Missing `by` name or missing content ID: ignore the link.
- Reopening the same link: update its open count and last-opened time without duplicating the item.
- Different content types: retain the exact post, collection, or notification ID.
- Preview iframe: remove `by` so it does not record itself again.
- Invalid or full localStorage: fail safely without breaking the shared post page.

## Files
- Create `share-activity-local.js`: parse incoming links, store locally, group by sharer, and return each sharer's items.
- Create `share-activity.html` and `share-activity-page.js`: list sharers and render the read-only two-panel conversation view.
- Modify `index.html`: load the local recorder on shared-link opens.
- Modify `menu.html`: add the Shared activity entry.
- Create `tests/share-activity-local.test.mjs`: cover storage, deduplication, content types, missing attribution, and preview loop prevention.
