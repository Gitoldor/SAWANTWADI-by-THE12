# From Sawantwadi card actions — design

## Intent
Add the map carousel's share and save actions to each card in the From Sawantwadi feed, with state staying consistent with the map's existing save system.

## Goals
- In 1× mode, show share and save beside the post title.
- In 2× mode, place the same two controls at the thumbnail's bottom-right.
- Animate the controls between those locations when the grid changes.
- Reuse the map page's existing save handler and shared-post link flow, including custom attribution/note behavior.

## Non-goals
- Do not alter the map carousel, map markers, or Explore search behavior.
- Do not create another saved-post database or a separate share-link format.
- Do not add message/reply features.

## Approaches
1. Render separate controls per layout. Rejected because two sets of buttons can drift out of sync and duplicate listeners/state.
2. Keep one action group per post and move that same DOM node between the caption row and thumbnail, using a FLIP animation. Chosen because the same controls and handlers survive 1×/2× transitions.
3. Copy the map's save/share implementations into the Bento feed. Rejected because it would duplicate IndexedDB/cloud-save and share-link logic.

## Design
Expose a small parent-page bridge for the existing card save state/handler and share handler. Bento cards delegate to that bridge, which keeps local/Max save state and share link behavior identical to the map. If a Bento page is opened without its map parent, it retains a safe local fallback for save/share. The action group is moved between the caption row and thumbnail when the grid mode changes; an inverse transform animation makes the controls travel between their old and new screen rectangles.

## Constraints
- Keep existing card IDs and dataset objects unchanged.
- Buttons must stop the card's normal navigation/selection event.
- Respect reduced-motion preferences.
- Do not add a new dependency or backend request.
