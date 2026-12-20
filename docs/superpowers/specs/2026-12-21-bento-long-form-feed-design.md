# Bento Long Form Feed — Design

## Intent
Replace the Bento Long form placeholder with a dedicated, YouTube-style long-form video feed so people can browse the available longer videos without seeing Shorts mixed in.

## Goals
- Open a dedicated page from the Long form Bento tile.
- Display each long-form video in a familiar mobile feed: wide 16:9 thumbnail, title, creator avatar/name, and only metadata actually supplied by the media record.
- Provide a working search control, per-video overflow menu, and clear loading/empty states.
- Reuse the existing Sho1re1 media adapter and its cache; do not add another API endpoint or database request path.

## Non-goals
- Do not change Shorts, the existing From Sawantwadi posts feed, map code, or the media API.
- Do not invent view counts, dates, creator images, or other missing metadata.
- Do not add a new video player; selecting a video opens its supplied HTTP(S) URL.

## Constraints
- Use the existing static HTML/CSS/JavaScript approach.
- Keep the existing white, minimal Sawantwadi styling and mobile-first behavior.
- Only items normalized by the adapter as `type: "video"` belong in this feed; Shorts are `type: "shorts"`.

## Approaches
1. **Dedicated page using the existing media adapter (chosen):** isolated page, one shared feed source, no cross-effects on other Bento sections.
2. **Extend the mock preview page:** less new markup but would mix a live feed into a placeholder page used by other categories.
3. **Reuse the Shorts page:** rejected because its vertical-video interaction and layout are intentionally different.

## Design
The Long form tile navigates to `bento-long-form.html`. That page loads `media-data.js`, then renders only the normalized long-form items. Each entry has a 16:9 thumbnail and an information row with creator avatar, title, creator name, optional views/date, and a three-dot menu for opening or copying the video link. Search filters the already-loaded list locally. A skeleton remains visible until the list or empty state has been inserted.
