# Shared activity DM motion design

## Intent
Make the Shared activity inbox and read-only DM feel like one continuous interface, replacing the current circular reveal with natural, polished transitions.

## Goals
- Tapping a person row transitions into the conversation with the row's avatar and identity visually carrying into the chat header.
- Returning to the inbox reverses the same transition toward the originating row.
- The conversation content enters with a restrained stagger/fade, not a full-screen pop.
- The chat search control morphs between its icon and the search field; close reverses the same motion.
- Switching conversations and direct incoming-message opens remain stable.
- Honor reduced-motion preferences and avoid new dependencies.

## Non-goals and constraints
- DM / Shared activity page only; do not alter app-wide navigation, map, Drive, or other pages.
- Preserve unread labels, saved scroll position, local-only data, and existing search behavior.
- Keep motion lightweight for low-end phones; animate transforms and opacity where possible.
- If a shared-element transition cannot be safely performed, use a short fade/slide fallback.

## Approaches
1. Shared-element FLIP using the tapped row avatar and chat header avatar, with a reversible view transition and staggered content entrance. Chosen: it gives the requested continuity without requiring a new library.
2. CSS-only page fade/slide: cheaper but does not carry the person's identity between screens.
3. Full View Transitions API: elegant where supported, but inconsistent browser support and less control over the avatar's movement.

## Builder decisions
Use the existing DOM, CSS and Web Animations API. Capture the tapped row and avatar geometry before changing views; animate the header avatar from the row's position to its final position; animate view opacity/transform and content rows with short, subtle timing. Reverse toward the same row on back. Use a safe fade fallback when geometry is unavailable, and disable motion under prefers-reduced-motion.
