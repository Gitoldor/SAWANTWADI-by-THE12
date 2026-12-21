# Share Custom Message Design

## Intent
Let people attach a short personal note when sharing any Sho1re1 content or invite link. The note travels inside the share URL, but it is shown only in the recipient's local Shared Activity conversation, beneath the shared item.

## Goals
- Use one shared optional-message composer across all share controls.
- Limit the message to 180 Unicode characters.
- Encode it in the URL as `dm_note`; use the existing `by` and `byAvatar` metadata for the sharer.
- Save the note on the recipient's device in the existing local-only activity store.
- Render the note as a small, plain text box below the shared preview in Shared Activity.
- Remove message and sharer metadata from the stored preview URL and remove `dm_note` from the visible destination URL after recording.

## Non-goals
- No server, API, database, or cross-device synchronization.
- Do not show the note on the map, media pages, location popup, profile page, or multiplayer UI.
- Do not turn the note into a chat message or add replies.

## Approaches
1. Add a reusable share composer/helper and update each share URL creator to use it (chosen). This keeps the UI and URL rules consistent while preserving each feature's existing native-share or copy behavior.
2. Duplicate a message input in every share flow. Rejected because different controls would drift in styling, length limits, and cancellation behavior.
3. Intercept browser share and clipboard APIs globally. Rejected because it would affect unrelated copy/share actions and is less predictable on pages with independent handlers.

## Scope
Apply to map posts, saved collections, notifications, Shorts, long-form videos, shared map locations, PRO profile links, and multiplayer invite links. Leave unrelated ordinary clipboard actions untouched.

## Behavior
- Opening a share action first displays one small message composer. Cancel stops the share; Continue proceeds. An empty message is allowed.
- The composer trims surrounding whitespace and keeps at most 180 Unicode characters.
- The generated URL carries `dm_note` only when the message is non-empty.
- The local activity recorder captures `dm_note`, then removes `dm_note`, `by`, and `byAvatar` from the preview URL it stores. It also removes only `dm_note` from the destination browser URL after recording, preserving the existing deep-link parameters.
- A repeated opening of the same link increments its open count. A new note for the same sharer and content creates a distinct conversation entry.
- Shared Activity renders the note as escaped text via `textContent`, inside a small text box below that item's post/link preview. No other page renders the note.

## Constraints
- Keep the existing frontend-only local activity architecture.
- Preserve the existing share targets, deep-link parameters, copy fallbacks, and native share behavior.
- Use plain monochrome UI and no extra network requests.
