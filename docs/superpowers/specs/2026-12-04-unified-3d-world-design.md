# Unified 3D world map — design

## Intent

Make MAX Drive feel like one continuous, grounded 3D Sawantwadi world while preserving the existing map, post carousel, filters, saved state, vehicle controls, and road navigation. The map must not become a second application or maintain a second copy of place/media data.

## Goals

- A low-angle camera with the road surface beneath the active vehicle.
- Real building footprints rendered as 3D buildings.
- Place records can be associated with actual building footprints; media records remain image/media markers and never become buildings.
- OSM roads render as dark asphalt with lane markings only where source tags justify them.
- Existing vehicle position, heading, model choice, road snapping, junction choices, selection, and multiplayer state remain synchronized.
- 2D/3D presentation changes only the camera and visual layers, not the data store or movement state.
- A reliable fallback preserves the existing Leaflet map if native GL initialization fails.

## Non-goals

- No new map page or independent 3D scene.
- No fake building boxes generated from place coordinates.
- No replacement of the existing carousel, saved places, search, or filters.
- No additional movement loop for the vehicle.
- No always-on 3D renderer for non-MAX visitors.

## Existing constraints and findings

- The app's Explore map is Leaflet with marker clustering and mixed place/media records.
- MAX Drive adds a MapLibre basemap through `@maplibre/maplibre-gl-leaflet`.
- The adapter documents that it does not support pitch or bearing. Therefore a true ground-level camera requires a native MapLibre map for Drive; changing pitch values on the adapter is not a solution.
- Existing OSM road graph coordinates are already used for road snapping and junction logic. Their display representation previously discarded OSM tags.

## Approaches

1. **Keep the Leaflet–MapLibre adapter and add more 3D layers.** Rejected: the adapter does not support pitch/bearing, so it cannot produce the requested camera.
2. **Create a separate full-screen 3D map/page.** Rejected: duplicates map state and causes the 2D/3D split the user explicitly wants to avoid.
3. **Use one native MapLibre renderer during MAX Drive, synchronized with the existing Leaflet app state.** Chosen: the visible Drive renderer can use a real pitched camera while Leaflet remains the compatibility/state layer during migration. Only one map is visible; all app data and movement state stay shared.

## State contract

`window.Sho1re1MapState` is the shared presentation state:
- `mode`, `camera`, `basemapIndex`
- `places`, `buildingPlaces`, `mediaPlaces`
- `selectedPlaceId`
- `roadNetwork` as GeoJSON FeatureCollection
- `vehicle` with lat, lng, heading, and vehicle id

Media is identified by `contentKind`. Place/building candidates must have valid coordinates and no `contentKind`. The original place records remain unchanged.

## Rendering decisions

- Native MapLibre is the only visible Drive map renderer. Leaflet remains the app interaction/state compatibility layer until each overlay is migrated.
- Road surfaces use OSM way geometries and tags. Draw casing, asphalt, and lane markings as separate GL line layers. Do not draw lane markings when OSM explicitly says `lane_markings=no`.
- Buildings use actual vector building footprints and height/base attributes. Do not invent geometry from marker coordinates.
- Place records are associated with nearby actual building footprints when the source exposes a stable feature ID; otherwise retain a normal place label/marker rather than inventing a building.
- Media records remain image-based media markers.
- Vehicle location and heading are mirrored from the existing Drive movement state; there is no second vehicle simulation.

## Performance and safety constraints

- Load native GL only after MAX access is confirmed and Drive starts.
- Reuse the existing MapLibre library download; do not load a second copy.
- Keep a single visible WebGL renderer and remove it cleanly on Drive stop.
- Bound marker count, simplify display-only road geometry, and update GeoJSON only when source data changes.
- If native GL fails, restore Leaflet visibility and leave Drive controls/data intact.
- Do not call this complete until real-browser and lower-end Android checks cover camera movement, markers, roads, vehicles, and exit cleanup.
