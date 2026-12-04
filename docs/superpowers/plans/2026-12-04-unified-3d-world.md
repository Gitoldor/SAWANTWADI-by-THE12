# Unified 3D World Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make MAX Drive one continuous ground-level 3D Sawantwadi map with real buildings, asphalt roads, media-safe markers, and synchronized vehicle state.

**Architecture:** Use one native MapLibre renderer as the visible Drive map. Keep Leaflet as the existing app compatibility/state layer during migration, synchronizing camera center, zoom, taps, places, media, road geometry, selection, and vehicle position through `window.Sho1re1MapState`. Do not create a second visible map or a second data store.

**Tech Stack:** Existing Leaflet 1.9.4, MapLibre GL JS 5, OpenFreeMap vector tiles, OSM Overpass road graph, existing browser JavaScript and Node test suite.

**Spec:** `docs/superpowers/specs/2026-12-04-unified-3d-world-design.md`

## Global Constraints

- Only MAX Drive may load the native GL renderer.
- Keep existing Explore map behavior, carousel, filters, saved posts, and account/plan rules unchanged.
- Preserve the existing OSM road graph for snapping and junction decisions.
- Media records are identified by `contentKind` and must never be rendered as buildings.
- Never generate fake building footprints from point coordinates.
- Keep one visible WebGL map and one vehicle movement loop.
- Retain a Leaflet fallback if native GL fails.
- No claim of completion before real-browser and lower-end Android validation.

## Review Focus

- A failed MapLibre style load must restore Leaflet panes and leave Drive usable.
- A filter change while 3D is active must remove stale markers without losing selected card state.
- A media record with valid coordinates must remain a media marker, not a building candidate.
- Vehicle movement at high update frequency must not trigger expensive full marker or road-source rebuilds.
- Leaving Drive during an in-flight style/building/terrain request must not resurrect the GL host or leak layers.

---

### Task 1: Preserve map data and shared state (implemented foundation)

**Files:**
- Modify: `max-road-graph.js`
- Modify: `unified-3d-map.js`
- Modify: `max-drive-osrm.js`
- Modify: `max-feature-loader.js`
- Test: `tests/performance-regression.test.mjs`

**Interfaces:**
- Produces `Sho1re1RoadGraph.getTownRoadGeoJSON() -> FeatureCollection`.
- Produces `Sho1re1UnifiedMap.syncPlaces(items)`, `syncRoadNetwork(data)`, `syncVehicle(snapshot)`, and shared `Sho1re1MapState`.

- [x] Preserve OSM way tags and keep version-1 cache readable.
- [x] Separate `buildingPlaces` from `mediaPlaces`.
- [x] Synchronize selected place and vehicle position.
- [x] Render asphalt casing/surface/markings from OSM GeoJSON.
- [x] Add regression coverage; quality checks passed at commit `3682f5f5`.

### Task 2: Native MapLibre Drive renderer

**Files:**
- Modify: `max-road-map-openfreemap.js`
- Modify: `unified-3d-map.js`
- Modify: `max-drive-osrm.js`
- Test: `tests/performance-regression.test.mjs`

**Interfaces:**
- `Sho1re1RoadMap.enable(leafletMap)` creates one native MapLibre map in the existing map viewport and synchronizes it with the supplied Leaflet map.
- `Sho1re1RoadMap.getMaplibreMap()` returns that native MapLibre map.
- `Sho1re1RoadMap.setCamera(bearing, pitch)` updates native camera.
- `Sho1re1RoadMap.disable(leafletMap)` removes native GL and restores Leaflet visibility.

- [ ] Write failing tests proving the Drive renderer no longer uses the Leaflet GL adapter.
- [ ] Verify the tests fail because native map creation/synchronization is absent.
- [ ] Implement native map host, center/zoom synchronization, GL-to-Leaflet tap forwarding, and cleanup.
- [ ] Add fallback handling for MapLibre load/style errors.
- [ ] Run the full Node suite and JavaScript syntax checks.

### Task 3: Render real buildings and distinguish media

**Files:**
- Modify: `unified-3d-map.js`
- Modify: `main-interactions.js`
- Test: `tests/performance-regression.test.mjs`

**Interfaces:**
- `Sho1re1UnifiedMap.syncPlaces(items)` updates MapLibre place/media marker collections.
- `Sho1re1UnifiedMap.setActiveIndex(index)` updates selected marker and dispatches `sho1re1:map-selection-change`.

- [ ] Test that media records remain media markers and are excluded from building matching.
- [ ] Add OSM building-footprint extrusion using actual source geometry and height/base attributes.
- [ ] Associate eligible place records with nearby actual building features only when feature identity is stable.
- [ ] Keep media thumbnails and click behavior as media markers.
- [ ] Test selection synchronization with the carousel.

### Task 4: Grounded asphalt roads and vehicle rendering

**Files:**
- Modify: `unified-3d-map.js`
- Modify: `max-drive-osrm.js`
- Modify: `max-plane.js` only if required for vehicle continuity
- Test: `tests/performance-regression.test.mjs`

**Interfaces:**
- `syncRoadNetwork(data)` updates one GeoJSON source without rebuilding unchanged data.
- `syncVehicle(snapshot)` updates one active vehicle marker/model from Drive state.

- [ ] Test lane marking behavior for `lane_markings=yes`, `lane_markings=no`, and multi-lane roads.
- [ ] Render road casing, dark asphalt surface, and OSM-supported white markings.
- [ ] Render the active vehicle from the existing Drive vehicle state; do not create a second movement loop.
- [ ] Preserve route, branch selection, road snapping, and plane transitions.

### Task 5: State transitions, performance, and validation

**Files:**
- Modify: `unified-3d-map.js`
- Modify: `max-road-map-openfreemap.js`
- Modify: `max-drive-osrm.js`
- Test: `tests/performance-regression.test.mjs`

- [ ] Test repeated Drive start/stop and style-load races.
- [ ] Test 2D/3D camera switching without losing selected place, center, zoom, or vehicle.
- [ ] Test low-memory fallback and source-update throttling.
- [ ] Run full quality checks and deployment build.
- [ ] Verify in a real browser and on a lower-end Android device before calling the feature complete.
