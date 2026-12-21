# Share Activity — Design

**Date:** 2026-12-21

## Intent

Let a person who shares a Sho1re1 link see who opened it. The sharer sees a simple visitor-name list; tapping a visitor opens a DM-like activity view showing the shared item and that visitor's opens. This is activity only: no messages, chat composer, or messaging system.

## Current behavior

- Post links are created in `Universal.js` with `?post=ID` and optional `by=` attribution.
- Saved collections are encoded in `saved-page.js` and opened by `shared-collection-map.js` or the saved page.
- Notification links are created by `notification-share.js`.
- `shared-by.js` only displays the sharer's name; its `by` value is not a verified identity.
- The existing `sawantwadi-read-api` service runs from the `render-read-api` branch of this same repository. It already verifies Google credentials / signed Sho1re1 sessions and writes to Cloudflare D1 through its existing API configuration.

## Goals

- Add a unique opaque tracking ID to newly generated post, collection, and notification share links.
- Record a visit when the shared page opens, without changing the existing destination or map behavior.
- Identify a visitor by their verified signed-in account. Count anonymous opens separately; never guess a person's name.
- Show the sharer's visitor list, with last-opened time and visit count.
- Tapping a visitor opens a DM-like activity view: shared item preview on the left (or above on narrow screens), visit details on the right/below.
- Keep the feature read-only: no chat or messaging.
- Keep the front end lightweight and reuse the existing API/session/D1 setup.

## Non-goals

- No direct messages, chat composer, message storage, read receipts, or notifications.
- No IP address storage, device fingerprinting, or cross-site tracking.
- No forced sign-in to open a shared post. If the sharer is signed out when creating a link, the link still works but is not attributable to an account; if the visitor is anonymous, their open is anonymous.
- No retroactive tracking for old links that do not contain a tracking ID.

## Approaches

1. **Track directly on the existing destination page (chosen).** Add a tracking ID to the current URL and record the open in a small shared helper after the destination page loads. This preserves existing URLs, avoids an extra redirect, and fits the current app.
2. **Tracking redirect.** Route every share through a redirect service before opening the map. Rejected because it adds a navigation hop and risks disrupting current shared-post/collection behavior.
3. **Browser-only storage.** Rejected for cross-user activity: browser storage is scoped to the visitor's own browser/origin and cannot deliver the record to the sharer's device.

## Architecture and data

- Extend the existing `sawantwadi-read-api` on its current `render-read-api` branch; do not create a new service.
- Use the existing signed Sho1re1 session / verified Google credential to resolve account identity on the server. Never trust `by`, a client-supplied owner email, or a client-supplied visitor email.
- Add D1 tables for share links and visit aggregates. A share link stores an opaque ID, verified owner email, content type, content ID, a safe display title/image (where available), destination path/query, and creation time. A visit aggregate stores the share ID, verified visitor email (nullable for anonymous), display name/photo supplied from that visitor's signed-in Sho1re1 profile, first/last opened timestamps, and open count. Do not store IPs or device identifiers.
- API operations: create a share record (authenticated sharer); record a visit (anonymous or authenticated visitor); list visitor aggregates for the authenticated sharer's links; retrieve one visitor's shared-item activity for the authenticated sharer. Enforce ownership in SQL/API, not in the UI.
- Dedupe signed-in opens by share ID + verified visitor email and increment open count. Exclude the sharer opening their own link from visitor lists. Aggregate anonymous opens without exposing an identity.
- A share made while the sharer is signed out retains its current working URL but omits tracking. If the API is temporarily unavailable, fall back to the original untracked link rather than blocking sharing.

## UI

- Add a dedicated `share-activity.html` page and lightweight `share-activity.js`.
- Add a `Shared activity` entry to the existing menu's feed list.
- Main view: clean monochrome name list, avatar, last-opened time, and number of links viewed.
- Detail view: selected visitor's shared items and visit history, with the shared post/collection/notification preview in a left panel on wide screens and above the activity on mobile. Back returns to the name list.
- Show a clear empty state when no tracked visits exist. Anonymous opens are shown as a count, not as a fake person.

## Constraints and privacy

- Keep existing share destinations and query parameters intact; only append `share_id`.
- Existing links without `share_id` continue to work unchanged.
- Do not expose a sharer's visitor list to anyone except that authenticated sharer.
- Treat display name and profile photo as presentation data only; account identity comes from server-verified credentials.
- Keep requests small and avoid polling; load activity when the page opens and refresh on user action.
- Avoid counting the sharer's own opens. Bot/link-preview opens may still be imperfect; the event means the page's tracking code ran, not proof of human attention.
