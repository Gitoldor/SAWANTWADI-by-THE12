/* 3D multiplayer road overlay for Sawantwadi.
   Builds lightweight asphalt roads and painted markings from the shared OSM road graph. */
(() => {
  'use strict';
  if (window.__sho1re1MultiplayerRoads3D) return;
  window.__sho1re1MultiplayerRoads3D = true;

  let api = null, roadGroup = null, roadLines = [], roadSegments = [], roadCells = new Map();
  const CELL = 0.0015, MAX_SNAP_METERS = 24;
  const rad = n => n * Math.PI / 180;
  const cellKey = (lat, lng) => Math.floor(lat / CELL) + ':' + Math.floor(lng / CELL);

  function clearGroup() {
    if (!roadGroup || !api) return;
    api.scene.remove(roadGroup);
    roadGroup.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
    roadGroup = null;
  }

  // Smooth only small terrain-height noise along each OSM way. The road still
  // follows the actual terrain profile instead of becoming a flat bridge.
  function ribbonGeometry(lines, halfWidth, lift) {
    const positions = [], indices = [];
    for (const line of lines) {
      if (!Array.isArray(line) || line.length < 2) continue;
      const points = [];
      for (const pair of line) {
        if (!pair || !Number.isFinite(Number(pair[0])) || !Number.isFinite(Number(pair[1]))) continue;
        const lat = Number(pair[0]), lng = Number(pair[1]), p = api.localPoint(lat, lng);
        points.push({ x: p.x, z: p.z, rawY: (api.sampleTerrainSurfaceHeight || api.sampleHeight)(lat, lng) });
      }
      if (points.length < 2) continue;
      const heights = points.map((p, i) => {
        const a = points[Math.max(0, i - 1)].rawY;
        const b = p.rawY;
        const c = points[Math.min(points.length - 1, i + 1)].rawY;
        return (a + 2 * b + c) * 0.25 + lift;
      });
      const base = positions.length / 3;
      for (let i = 0; i < points.length; i++) {
        const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
        let dx = next.x - prev.x, dz = next.z - prev.z;
        const len = Math.hypot(dx, dz) || 1;
        const nx = dz / len, nz = -dx / len, p = points[i], y = heights[i];
        positions.push(p.x + nx * halfWidth, y, p.z + nz * halfWidth);
        positions.push(p.x - nx * halfWidth, y, p.z - nz * halfWidth);
      }
      for (let i = 0; i < points.length - 1; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geometry = new api.THREE.BufferGeometry();
    geometry.setAttribute('position', new api.THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  // Make short centre-line dashes in local metre space, following every bend.
  function makeCentreDashes(lines) {
    const dashed = [];
    for (const line of lines) {
      if (!Array.isArray(line) || line.length < 2) continue;
      let carry = 0, drawing = false, dash = [];
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        if (!a || !b) continue;
        const pa = api.localPoint(Number(a[0]), Number(a[1]));
        const pb = api.localPoint(Number(b[0]), Number(b[1]));
        const dx = pb.x - pa.x, dz = pb.z - pa.z, len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        let at = 0;
        while (at < len) {
          const phase = carry % 8;
          const isDash = phase < 3;
          const step = Math.min(len - at, isDash ? 3 - phase : 8 - phase);
          if (isDash) {
            const t0 = at / len, t1 = (at + step) / len;
            const p0 = [Number(a[0]) + (Number(b[0]) - Number(a[0])) * t0, Number(a[1]) + (Number(b[1]) - Number(a[1])) * t0];
            const p1 = [Number(a[0]) + (Number(b[0]) - Number(a[0])) * t1, Number(a[1]) + (Number(b[1]) - Number(a[1])) * t1];
            dashed.push([p0, p1]);
          }
          at += step;
          carry += step;
        }
      }
    }
    return dashed;
  }

  function rebuildSnapIndex(lines) {
    roadSegments = [];
    roadCells = new Map();
    for (const line of lines) {
      if (!Array.isArray(line) || line.length < 2) continue;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        if (!a || !b) continue;
        const segment = { a: { lat: Number(a[0]), lng: Number(a[1]) }, b: { lat: Number(b[0]), lng: Number(b[1]) } };
        if (![segment.a.lat, segment.a.lng, segment.b.lat, segment.b.lng].every(Number.isFinite)) continue;
        const id = roadSegments.length;
        roadSegments.push(segment);
        const minRow = Math.floor(Math.min(segment.a.lat, segment.b.lat) / CELL) - 1;
        const maxRow = Math.floor(Math.max(segment.a.lat, segment.b.lat) / CELL) + 1;
        const minCol = Math.floor(Math.min(segment.a.lng, segment.b.lng) / CELL) - 1;
        const maxCol = Math.floor(Math.max(segment.a.lng, segment.b.lng) / CELL) + 1;
        for (let row = minRow; row <= maxRow; row++) for (let col = minCol; col <= maxCol; col++) {
          const key = row + ':' + col;
          let bucket = roadCells.get(key);
          if (!bucket) roadCells.set(key, bucket = []);
          bucket.push(id);
        }
      }
    }
  }

  function draw(lines) {
    if (!api || !Array.isArray(lines) || !lines.length) return false;
    roadLines = lines;
    clearGroup();
    roadGroup = new api.THREE.Group();

    // Asphalt body: dark, matte, and just above the terrain to avoid z-fighting.
    const asphalt = new api.THREE.Mesh(
      ribbonGeometry(lines, 2.85, 0.48),
      new api.THREE.MeshStandardMaterial({
        color: 0x25282c, roughness: 1, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        side: api.THREE.DoubleSide
      })
    );
    asphalt.renderOrder = 4;

    // Continuous thin white edge lines make the road read as a proper carriageway.
    const edges = new api.THREE.Mesh(
      ribbonGeometry(lines, 2.62, 0.54),
      new api.THREE.MeshBasicMaterial({ color: 0xe8edf0, side: api.THREE.DoubleSide, depthWrite: false })
    );
    // Keep edge paint as two narrow strips by masking the centre with asphalt.
    const edgeInner = new api.THREE.Mesh(
      ribbonGeometry(lines, 2.48, 0.56),
      new api.THREE.MeshBasicMaterial({ color: 0x25282c, side: api.THREE.DoubleSide, depthWrite: false })
    );
    edges.renderOrder = 5;
    edgeInner.renderOrder = 6;

    // Broken centre markings are lighter and sparse, avoiding a glowing route look.
    const centre = new api.THREE.Mesh(
      ribbonGeometry(makeCentreDashes(lines), 0.065, 0.59),
      new api.THREE.MeshBasicMaterial({ color: 0xf5f5ed, side: api.THREE.DoubleSide, depthWrite: false })
    );
    centre.renderOrder = 7;

    roadGroup.add(asphalt, edges, edgeInner, centre);
    api.scene.add(roadGroup);
    rebuildSnapIndex(lines);
    return true;
  }

  function angleDiff(a, b) { return ((a - b + 540) % 360) - 180; }
  function snap(lat, lng, heading) {
    if (!roadSegments.length) return null;
    const row = Math.floor(lat / CELL), col = Math.floor(lng / CELL), candidates = new Set();
    for (let r = row - 1; r <= row + 1; r++) for (let c = col - 1; c <= col + 1; c++) {
      const bucket = roadCells.get(r + ':' + c);
      if (bucket) for (const id of bucket) candidates.add(id);
    }
    const cos = Math.cos(rad(lat));
    let best = null, bestSq = MAX_SNAP_METERS * MAX_SNAP_METERS;
    for (const id of candidates) {
      const s = roadSegments[id], ax = (s.a.lng - lng) * 111320 * cos, ay = (s.a.lat - lat) * 110540;
      const bx = (s.b.lng - lng) * 111320 * cos, by = (s.b.lat - lat) * 110540;
      const dx = bx - ax, dy = by - ay, den = dx * dx + dy * dy;
      if (den < 0.01) continue;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / den));
      const x = ax + t * dx, y = ay + t * dy, sq = x * x + y * y;
      if (sq >= bestSq) continue;
      let roadHeading = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
      if (Math.abs(angleDiff(roadHeading, heading)) > 90) roadHeading = (roadHeading + 180) % 360;
      bestSq = sq;
      best = { lat: lat + y / 110540, lng: lng + x / (111320 * cos), heading: roadHeading, distance: Math.sqrt(sq) };
    }
    return best;
  }

  async function init(context) {
    api = context;
    const graph = window.Sho1re1RoadGraph;
    if (!graph) { console.warn('Sawantwadi 3D roads: shared road graph script unavailable'); return; }
    try {
      await graph.preload();
      let lines = graph.getTownRoadLines();
      if (lines && lines.length) draw(lines);
      await graph.loadTown(api.getAnchor());
      lines = graph.getTownRoadLines();
      if (lines && lines.length) {
        draw(lines);
        if (api.notify) api.notify('Sawantwadi 3D roads ready · ' + roadSegments.length.toLocaleString() + ' segments');
      }
    } catch (error) {
      console.warn('Sawantwadi 3D road network:', error);
      if (!roadLines.length && api.notify) api.notify('Road overlay unavailable · check connection and reload');
    }
  }

  window.Sho1re1Roads3D = {
    init,
    redraw: () => { if (roadLines.length) draw(roadLines); },
    snap,
    stats: () => ({ ways: roadLines.length, segments: roadSegments.length, indexedCells: roadCells.size })
  };
})();
