# Unified 3D world map — implementation plan

## Product target

The Drive map should feel like one continuous Sawantwadi world, not a separate 3D demo:
- A low, forward-looking camera with the ground and roads beneath the active vehicle.
- Real OSM building footprints extruded into buildings.
- App place records can be associated with real building footprints; media records remain image/media markers and are never treated as buildings.
- The Sawantwadi road graph becomes dark asphalt geometry with lane markings derived from OSM tags.
- The existing walking, vehicle, GPS, carousel selection, road snapping, junction, and multiplayer state remain authoritative and synchronized.
- 2D/3D presentation changes camera/style only; they must not replace the data store or recreate the app state.

## Renderer constraint discovered

The current `@maplibre/maplibre-gl-leaflet` adapter explicitly does not support pitch or bearing. A `setPitch(62)` call through that adapter cannot produce the requested true low-angle camera. The full target therefore requires a native MapLibre camera for the Drive renderer, not more pitch tweaks on the Leaflet bridge.

Reference: https://github.com/maplibre/maplibre-gl-leaflet

## Shared state contract

`window.Sho1re1MapState` is the shared presentation state. It must remain a single source of truth for:
- `mode`, `camera`, `basemapIndex`
- `places`, `buildingPlaces`, `mediaPlaces`
- `selectedPlaceId`
- `roadNetwork`
- `vehicle` (lat, lng, heading, vehicle id)

Leaflet remains the existing app's interaction/data compatibility layer during migration. The native GL renderer must mirror these state changes; it must not own a second copy of app data.

## Implementation stages

### Stage 1 — data and state foundation
- Preserve OSM way tags alongside the current road graph coordinates.
- Expose a GeoJSON FeatureCollection with highway, surface, lanes, lane_markings, bridge, tunnel, oneway, name, and smoothness properties.
- Keep the existing line-array API and version-1 IndexedDB cache readable.
- Separate place records from media records in shared map state.
- Synchronize selected place and active vehicle into that state.
- Add asphalt/casing/marking GL layers driven by the retained OSM geometry.

### Stage 2 — native Drive renderer
- Replace the Leaflet GL adapter only for the Drive basemap with one native MapLibre map in the existing map viewport.
- Keep the normal Explore map and its Leaflet behavior intact outside Drive.
- Synchronize center, zoom, bearing, camera mode, selected place, vehicle, and map interactions through the shared state.
- Forward native GL map taps to the existing Drive road-snap/jump handler.
- Do not create a second visible map, second place database, or duplicate controls.
- Keep a safe fallback to the existing Leaflet map if native GL fails to initialize.

### Stage 3 — real 3D city
- Use vector building footprints and fill-extrusion height/base values; avoid fake rectangular buildings generated from marker coordinates.
- Associate eligible non-media place records with the actual building footprint at/near their coordinates. Highlight/label those footprints without changing the underlying place records.
- Keep reels, videos, and media posts as image/media markers.
- Add terrain only when the native camera is active and the data is available.

### Stage 4 — roads and vehicles
- Render OSM road geometry as asphalt casing + asphalt surface.
- Draw lane markings only where OSM lane tags support them; do not invent markings on explicitly unmarked roads.
- Keep road snapping and junction selection attached to the same OSM graph.
- Mirror the existing vehicle model/heading/position from Drive state into the GL renderer. Vehicle changes must not create another movement loop.
- Keep route/branch overlays and plane mode compatible.

### Stage 5 — performance and validation
- Lazy-load the native renderer only for eligible MAX Drive sessions.
- Reuse one WebGL context and one tile source; remove the old GL bridge before enabling the native renderer.
- Bound visible marker count, simplify display-only road geometry, and update GeoJSON only when source data changes.
- Validate 2D fallback, 3D camera, media-vs-place separation, marker/card selection, vehicle switching, road snapping, junctions, plane transitions, stop/exit cleanup, and low-memory mobile behavior.
- Do not call the feature complete until it has been checked in a real browser and on a lower-end Android device.

## Current code delivered in Stage 1

- Road graph now retains OSM road tags and exports `getTownRoadGeoJSON()`.
- Existing version-1 road cache is still accepted; new snapshots store version-2 GeoJSON features.
- Unified map state separates `buildingPlaces` from `mediaPlaces`, tracks selection, road geometry, and active vehicle position.
- The existing GL layer can render dark asphalt and OSM-derived lane markings from the road GeoJSON.
- The old Leaflet road line remains the tap/snap interaction surface and is visually hidden only while the GL asphalt presentation is active.

## Not yet complete

The native MapLibre renderer migration is still required for the true pitched, ground-level 3D camera and correctly projected overlays. Building-footprint association and actual 3D vehicle rendering also remain follow-on stages. Do not describe the current Stage 1 changes as the finished 3D-world feature.
