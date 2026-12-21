# Settings → Map Button Editor Design

## Intent
Give people a deliberate place to arrange map controls instead of an accidental triple-click gesture.

## User flow
1. The menu ends with a **Settings** item.
2. Settings opens a dedicated Settings page.
3. The first setting is **Buttons**.
4. Buttons opens the normal map with button edit mode already active.
5. A **Save** control appears at the top-left. Saving commits the current button positions and returns to Settings.

## Goals
- Remove the triple-click button trigger entirely.
- Start edit mode only when the map is opened with the Settings editor URL flag.
- Keep changes as an in-memory draft until Save.
- Keep the existing position storage key and saved positions compatible.
- Preserve existing draggable targets and the recenter control exclusion.

## Non-goals
- No backend, account sync, or new database.
- No redesign of normal map controls.
- No extra settings rows or cancel button.
- No change to the map carousel or Drive controls.

## Approach
Use a query flag on the existing map page (\`index.html?mapUiEdit=1\`) to enter edit mode. This reuses the real map and its existing controls; an embedded map would duplicate map state and add unnecessary complexity. The editor stages drag positions in memory, writes the existing localStorage key only after Save, then navigates to \`settings.html\`.

## Constraints
- Keep \`the12-map-ui-positions-v1\` as the persisted key.
- Only the Settings → Buttons route adds the editor flag.
- The map recenter control remains fixed and excluded.
- If storage fails, remain on the map and allow the user to retry saving.
- Leaving the editor without Save must not persist the draft.
