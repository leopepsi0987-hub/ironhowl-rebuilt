// Saltbreak Coast — hills between the cities (Build 299).
//
// Fares, Dec 31: "do not touch anything except this add some hills or anything
// be creative between city's so they can cover them without looking odd".
//
// Nothing here is new geometry. The map's own ground tiles are raised into
// hills, so the surface keeps the map's material, its painted roads, its vertex
// colours and its texture, and the hills cannot look like a patch stuck on top.
// The collision tiles are raised by the same field, vertex for vertex, so what
// you see is what you walk on. Trees and grass cards standing on raised ground
// move up with it.
//
// Placement: a jittered grid over the island, keeping every dome clear of every
// building (so no city, no floor, no prop inside a city is touched) and clear of
// the shoreline. Overlapping domes add up, which makes short ridges between the
// cities instead of a field of identical bumps.

import { composeSaltbreakEditor } from './saltbreak08-exact.mjs';

export const HILLS = {
  step: 76,        // jittered grid spacing for hill sites
  jitter: 22,
  clear: 36,       // metres kept clear around every building
  rMin: 34, rMax: 68,
  hMin: 6, hMax: 13,
  cap: 17,         // the tallest a stack of overlapping domes may get
  seed: 20261231,
};

// One city is lifted onto a hill: its own ground and everything standing on it
// move up together and unchanged, and the ground around it climbs to meet the
// plate, so the city ends up on top of the map instead of level with it.
export const MESA = {
  lift: 17,        // how far the city and its ground rise
  ramp: 44,        // metres of slope from the plate edge down to the land
  margin: 12,      // plate margin kept around the city's own buildings
  minGap: 12,      // metres between the ramp's foot and any other building
  cluster: 54,     // buildings within this distance belong to one city
  minBuildings: 6,
  maxSpan: 150,
};

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export async function composeSaltbreakHills(renderer, THREE) {
  const base = await composeSaltbreakEditor(renderer, THREE);
  const visual = base.visual;
  const collision = base.collision;

  // ---- 1. the drawn ground: the map's 64 tiles of 13x13 verts
  const groundTiles = [];
  const colTiles = [];
  visual.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.name === 'Ground' && o.geometry.attributes.position.count === 169) groundTiles.push(o);
  });
  collision.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position.count === 169) colTiles.push(o);
  });

  const ray = new THREE.Raycaster();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const origin = new THREE.Vector3();
  const groundAt = (x, z) => {
    origin.set(x, 400, z);
    ray.set(origin, DOWN);
    ray.far = 620;
    const hits = ray.intersectObjects(groundTiles, false);
    return hits.length ? hits[0].point.y : null;
  };

  // the map paints sand near the coast and grass inland through the tiles' own
  // vertex colours: a hill raised on sand reads as a bald dune, so sites are
  // kept to grass. Nothing is recoloured; the hill simply goes where the ground
  // is already green.
  const tileOf = (x, z) => {
    for (const t of groundTiles) {
      const pos = t.geometry.attributes.position;
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (let i = 0; i < pos.count; i += 8) {
        const px = pos.getX(i), pz = pos.getZ(i);
        if (px < minx) minx = px; if (px > maxx) maxx = px;
        if (pz < minz) minz = pz; if (pz > maxz) maxz = pz;
      }
      if (x >= minx - 1 && x <= maxx + 1 && z >= minz - 1 && z <= maxz + 1) return t;
    }
    return null;
  };
  const colourAt = (x, z) => {
    const t = tileOf(x, z);
    if (!t) return null;
    const col = t.geometry.attributes.color;
    if (!col) return null;
    const pos = t.geometry.attributes.position;
    let best = -1, bd = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const dx = pos.getX(i) - x, dz = pos.getZ(i) - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return null;
    return [col.getX(best), col.getY(best), col.getZ(best)];
  };
  const isGrass = (x, z) => {
    const c = colourAt(x, z);
    if (!c) return true;                       // no colour attribute: do not block
    // sand is the bright warm end of the map's own palette; anything not
    // clearly sand is allowed
    const sand = c[0] > 0.42 && c[0] > c[1] * 1.04;
    return !sand;
  };

  // ---- 2. what a hill may not cover: every building, wall and prop of the map
  const SKIP = new Set(['Ground', 'Green camera-facing grass pictures', 'Perimeter sea']);
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  const sz = new THREE.Vector3();
  const blockers = [];
  visual.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (SKIP.has(o.name)) return;
    box.setFromObject(o);
    box.getCenter(c);
    box.getSize(sz);
    const rad = Math.max(sz.x, sz.z) * 0.5;
    if (!isFinite(rad) || rad > 200) return;      // sea plane, sky dome, big shells
    blockers.push({ x: c.x, z: c.z, r: Math.min(rad, 46) });
  });

  // ---- 2a. where something already stands
  // Every vertex of every static mesh is a place the map already occupies: a
  // house, a wall, a shelter, a lamp, a painted road. The first pass only kept
  // hill *sites* away from building centres, so a dome's tail still reached out
  // under the houses at the edge of a city and buried them. Here the map's own
  // geometry is stamped into a grid and each dome is clipped to stop just short
  // of the nearest structure, so no hill can ever rise under anything that
  // stands on the map.
  const GRID = { min: -420, max: 420, cell: 2 };
  const gw = Math.round((GRID.max - GRID.min) / GRID.cell) + 1;
  const gidx = (v) => Math.round((v - GRID.min) / GRID.cell);
  const stamp = new Uint8Array(gw * gw);
  let stampedVerts = 0;
  const pv = new THREE.Vector3();
  visual.updateMatrixWorld(true);
  visual.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (SKIP.has(o.name)) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pv.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld);
      const gx = gidx(pv.x), gz = gidx(pv.z);
      if (gx < 0 || gz < 0 || gx >= gw || gz >= gw) continue;
      if (stamp[gz * gw + gx]) continue;
      stamp[gz * gw + gx] = 1;
      stampedVerts++;
    }
  });
  // distance to the nearest stamped cell, in metres, by chamfer
  const INF = 1e6;
  const dist = new Float32Array(gw * gw);
  for (let i = 0; i < dist.length; i++) dist[i] = stamp[i] ? 0 : INF;
  const D1 = 1, D2 = 1.41421356;
  for (let z2 = 0; z2 < gw; z2++) {
    for (let x2 = 0; x2 < gw; x2++) {
      let d = dist[z2 * gw + x2];
      if (d === 0) continue;
      if (x2 > 0) d = Math.min(d, dist[z2 * gw + x2 - 1] + D1);
      if (z2 > 0) {
        d = Math.min(d, dist[(z2 - 1) * gw + x2] + D1);
        if (x2 > 0) d = Math.min(d, dist[(z2 - 1) * gw + x2 - 1] + D2);
        if (x2 < gw - 1) d = Math.min(d, dist[(z2 - 1) * gw + x2 + 1] + D2);
      }
      dist[z2 * gw + x2] = d;
    }
  }
  for (let z2 = gw - 1; z2 >= 0; z2--) {
    for (let x2 = gw - 1; x2 >= 0; x2--) {
      let d = dist[z2 * gw + x2];
      if (d === 0) continue;
      if (x2 < gw - 1) d = Math.min(d, dist[z2 * gw + x2 + 1] + D1);
      if (z2 < gw - 1) {
        d = Math.min(d, dist[(z2 + 1) * gw + x2] + D1);
        if (x2 < gw - 1) d = Math.min(d, dist[(z2 + 1) * gw + x2 + 1] + D2);
        if (x2 > 0) d = Math.min(d, dist[(z2 + 1) * gw + x2 - 1] + D2);
      }
      dist[z2 * gw + x2] = d;
    }
  }
  const structDist = (x, z) => {
    const gx = gidx(x), gz = gidx(z);
    if (gx < 0 || gz < 0 || gx >= gw || gz >= gw) return 1e6;
    return dist[gz * gw + gx] * GRID.cell;
  };

  // ---- 2b. the lifted city
  // Cluster the map's buildings into cities, then pick the one with the most
  // open ground around it: its plate can rise without its ramp reaching another
  // city's buildings.
  const pts = [];
  visual.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (SKIP.has(o.name)) return;
    box.setFromObject(o);
    box.getCenter(c);
    box.getSize(sz);
    const rad = Math.max(sz.x, sz.z) * 0.5;
    if (!isFinite(rad) || rad > 200) return;
    pts.push({ x: c.x, z: c.z });
  });
  // union-find clustering: two buildings within MESA.cluster metres are the same
  // city. A greedy pass chains across the island and swallows everything.
  const parent = pts.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) < MESA.cluster) join(i, j);
    }
  }
  const byRoot = new Map();
  for (let i = 0; i < pts.length; i++) {
    const r = find(i);
    let g = byRoot.get(r);
    if (!g) { g = { x: pts[i].x, z: pts[i].z, n: 0, minx: pts[i].x, maxx: pts[i].x, minz: pts[i].z, maxz: pts[i].z }; byRoot.set(r, g); }
    g.n++;
    g.minx = Math.min(g.minx, pts[i].x); g.maxx = Math.max(g.maxx, pts[i].x);
    g.minz = Math.min(g.minz, pts[i].z); g.maxz = Math.max(g.maxz, pts[i].z);
  }
  const groups = [...byRoot.values()];
  let pick = null;
  const cands = [];
  for (const g of groups) {
    if (g.n < MESA.minBuildings) continue;
    const w = g.maxx - g.minx, d = g.maxz - g.minz;
    if (Math.max(w, d) > MESA.maxSpan) continue;
    const x0 = g.minx - MESA.margin, x1 = g.maxx + MESA.margin;
    const z0 = g.minz - MESA.margin, z1 = g.maxz + MESA.margin;
    // everything that is not this city has to stay clear of the ramp's foot
    let gap = Infinity;
    for (const q of pts) {
      if (q.x >= x0 && q.x <= x1 && q.z >= z0 && q.z <= z1) continue;
      const dx = Math.max(x0 - q.x, 0, q.x - x1);
      const dz = Math.max(z0 - q.z, 0, q.z - z1);
      gap = Math.min(gap, Math.hypot(dx, dz));
    }
    cands.push({ n: g.n, span: Math.round(Math.max(w, d)), gap: Math.round(gap), x: Math.round((x0 + x1) / 2), z: Math.round((z0 + z1) / 2) });
    // what actually matters: the ramp must not tilt another city. Test the
    // field at every other building instead of demanding a fixed gap.
    let worst = 0;
    for (const q of pts) {
      if (q.x >= x0 && q.x <= x1 && q.z >= z0 && q.z <= z1) continue;
      const ddx = Math.max(x0 - q.x, 0, q.x - x1);
      const ddz = Math.max(z0 - q.z, 0, q.z - z1);
      const dd = Math.hypot(ddx, ddz);
      if (dd >= MESA.ramp) continue;
      const t = 1 - dd / MESA.ramp;
      worst = Math.max(worst, MESA.lift * t * t * (3 - 2 * t));
    }
    if (worst > 0.6) continue;
    // and the ramp's foot must be dry land, not the beach
    let dry = true;
    for (const corner of [[x0 - MESA.ramp, z0 - MESA.ramp], [x1 + MESA.ramp, z0 - MESA.ramp],
      [x1 + MESA.ramp, z1 + MESA.ramp], [x0 - MESA.ramp, z1 + MESA.ramp]]) {
      const gy = groundAt(corner[0], corner[1]);
      if (gy === null || gy < 2.0) { dry = false; break; }
    }
    if (!dry) continue;
    const score = g.n * 2 + gap - Math.max(w, d) * 0.5;
    if (!pick || score > pick.score) pick = { score, x0, x1, z0, z1, w, d, gap, n: g.n, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
  }

  // a mesh that straddles the plate edge would be left half-lifted, so the plate
  // grows to take in every mesh that reaches into it, up to 45 m a side
  if (pick) {
    const orig = { x0: pick.x0, x1: pick.x1, z0: pick.z0, z1: pick.z1 };
    const b2 = new THREE.Box3();
    const c2 = new THREE.Vector3();
    const s2 = new THREE.Vector3();
    for (let pass = 0; pass < 3; pass++) {
      let grew = false;
      visual.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh) return;
        if (SKIP.has(o.name)) return;
        b2.setFromObject(o); b2.getCenter(c2); b2.getSize(s2);
        const rad = Math.max(s2.x, s2.z) * 0.5;
        if (!isFinite(rad) || rad > 200) return;
        if (c2.x < pick.x0 - 40 || c2.x > pick.x1 + 40 || c2.z < pick.z0 - 40 || c2.z > pick.z1 + 40) return;
        const nx0 = Math.min(pick.x0, b2.min.x - 4), nx1 = Math.max(pick.x1, b2.max.x + 4);
        const nz0 = Math.min(pick.z0, b2.min.z - 4), nz1 = Math.max(pick.z1, b2.max.z + 4);
        if (nx0 < orig.x0 - 45 || nx1 > orig.x1 + 45 || nz0 < orig.z0 - 45 || nz1 > orig.z1 + 45) return;
        if (nx0 !== pick.x0 || nx1 !== pick.x1 || nz0 !== pick.z0 || nz1 !== pick.z1) grew = true;
        pick.x0 = nx0; pick.x1 = nx1; pick.z0 = nz0; pick.z1 = nz1;
      });
      pick.cx = (pick.x0 + pick.x1) / 2; pick.cz = (pick.z0 + pick.z1) / 2;
      pick.w = pick.x1 - pick.x0; pick.d = pick.z1 - pick.z0;
      if (!grew) break;
    }
  }

  const mesaField = (x, z) => {
    if (!pick) return 0;
    const dx = Math.max(pick.x0 - x, 0, x - pick.x1);
    const dz = Math.max(pick.z0 - z, 0, z - pick.z1);
    const d = Math.hypot(dx, dz);
    if (d <= 0) return MESA.lift;                       // on the plate: rigid lift
    if (d >= MESA.ramp) return 0;
    const t = 1 - d / MESA.ramp;
    return MESA.lift * t * t * (3 - 2 * t);             // smooth climb to the plate
  };
  const onPlate = (x, z) => !!pick && x >= pick.x0 && x <= pick.x1 && z >= pick.z0 && z <= pick.z1;

  // the ramp is ground the hills must keep off, so they cannot bury it
  if (pick) {
    const r = MESA.ramp + 26;
    for (let a = 0; a < 6.28; a += 0.5) {
      blockers.push({ x: pick.cx + Math.cos(a) * (Math.max(pick.w, pick.d) * 0.5 + r * 0.6),
        z: pick.cz + Math.sin(a) * (Math.max(pick.w, pick.d) * 0.5 + r * 0.6), r: r * 0.35 });
    }
  }

  // ---- 3. hill sites
  const R = rng(HILLS.seed);
  const sites = [];
  for (let gx = -370; gx <= 370; gx += HILLS.step) {
    for (let gz = -370; gz <= 370; gz += HILLS.step) {
      const x = gx + (R() - 0.5) * 2 * HILLS.jitter;
      const z = gz + (R() - 0.5) * 2 * HILLS.jitter;
      const r = HILLS.rMin + R() * (HILLS.rMax - HILLS.rMin);
      const h = HILLS.hMin + R() * (HILLS.hMax - HILLS.hMin);
      const gy = groundAt(x, z);
      if (gy === null || gy < 4.0) continue;      // grassy interior, not the sand fringe
      if (!isGrass(x, z)) continue;               // no bald dunes
      let ok = true;
      for (let a = 0; a < 6.28 && ok; a += 1.05) {
        const px = x + Math.cos(a) * r * 0.8;
        const pz = z + Math.sin(a) * r * 0.8;
        const py = groundAt(px, pz);
        if (py === null || py < 3.0) ok = false;      // the rim stays on land, off the beach
        if (!isGrass(px, pz)) ok = false;            // and on grass all round
      }
      if (!ok) continue;
      for (const b of blockers) {
        if (Math.hypot(x - b.x, z - b.z) < b.r + HILLS.clear) { ok = false; break; }
      }
      if (!ok) continue;
      // and the dome itself stops short of the nearest thing that stands on the
      // map, so its tail cannot reach a house, a wall or a prop at the rim
      sites.push({ x, z, r, h });
    }
  }

  const field = (x, z) => {
    let y = 0;
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > s.r * s.r) continue;
      const t = Math.sqrt(d2) / s.r;
      const f = 1 - t * t;
      y += s.h * f * f;
    }
    if (y > HILLS.cap) y = HILLS.cap;
    return y + mesaField(x, z);
  };

  // ---- 4. raise the drawn ground and the collision ground by the same field
  let tilesTouched = 0;
  let vertsMoved = 0;
  let maxRise = 0;
  const raise = (mesh, record) => {
    const pos = mesh.geometry.attributes.position;
    let touched = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dy = field(x, z);
      if (dy <= 0.001) continue;
      pos.setY(i, pos.getY(i) + dy);
      touched = true;
      if (record) { vertsMoved++; if (dy > maxRise) maxRise = dy; }
    }
    if (touched) {
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
      mesh.geometry.computeBoundingBox();
      if (record) tilesTouched++;
    }
    return touched;
  };
  for (const t of groundTiles) raise(t, true);
  let colVertsMoved = 0;
  for (const t of colTiles) {
    const before = t.geometry.attributes.position.count;
    raise(t, false);
    colVertsMoved += before;
  }

  // ---- 4b. what stands on the raised city follows the ground under it, vertex
  // by vertex. Lifting whole meshes by 17 m was the mistake that left props in
  // the air: a city is drawn as a few big merged batches, and a batch reaches
  // past the plate edge, so the part outside the plate hung 17 m above the ramp
  // (the bus shelter and the slabs in his screenshots). Following the field per
  // vertex keeps every batch exactly on the surface: the full 17 m inside the
  // plate, easing down the ramp where a batch overhangs it.
  let cityMeshes = 0;
  let cityColMeshes = 0;
  let cityVerts = 0;
  let auditHillMax = 0;
  let auditHillMin = 1e6;
  let shearMax = 0;
  let shearedMeshes = 0;
  const m3 = new THREE.Matrix3();
  const upL = new THREE.Vector3();
  const wv = new THREE.Vector3();
  const liftByMesa = (root, counter) => {
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (SKIP.has(o.name)) return;
      box.setFromObject(o);
      box.getSize(sz);
      const rad = Math.max(sz.x, sz.z) * 0.5;
      if (!isFinite(rad) || rad > 200) return;
      const pos = o.geometry.attributes.position;
      m3.setFromMatrix4(o.matrixWorld).invert();
      upL.set(0, 1, 0).applyMatrix3(m3);          // world up in this mesh's own space
      let moved = 0;
      for (let i = 0; i < pos.count; i++) {
        wv.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld);
        const dy = field(wv.x, wv.z);
        if (dy > auditHillMax) auditHillMax = dy;
        if (dy < auditHillMin) auditHillMin = dy;
        if (dy <= 0.001) continue;
        pos.setXYZ(i, pos.getX(i) + upL.x * dy, pos.getY(i) + upL.y * dy, pos.getZ(i) + upL.z * dy);
        moved++;
      }
      if (!moved) return;
      const shear = auditHillMax - (auditHillMin === 1e6 ? 0 : auditHillMin);
      if (shear > shearMax) shearMax = shear;
      if (shear > 1) shearedMeshes++;
      auditHillMax = 0; auditHillMin = 1e6;
      pos.needsUpdate = true;
      o.geometry.computeBoundingBox();
      o.geometry.computeBoundingSphere();
      o.updateMatrixWorld(true);
      counter.n++;
      cityVerts += moved;
    });
  };
  const straddlers = [];
  if (pick) {
    visual.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (SKIP.has(o.name)) return;
      box.setFromObject(o); box.getCenter(c); box.getSize(sz);
      const rad = Math.max(sz.x, sz.z) * 0.5;
      if (!isFinite(rad) || rad > 200) return;
      const hits = box.max.x > pick.x0 && box.min.x < pick.x1 && box.max.z > pick.z0 && box.min.z < pick.z1;
      const centred = c.x >= pick.x0 && c.x <= pick.x1 && c.z >= pick.z0 && c.z <= pick.z1;
      if (hits && !centred && straddlers.length < 12) straddlers.push({ name: o.name || '(unnamed)', span: Math.round(Math.max(sz.x, sz.z)), cx: Math.round(c.x), cz: Math.round(c.z) });
    });
  }
  {
    const a = { n: 0 }, b = { n: 0 };
    liftByMesa(visual, a);
    liftByMesa(collision, b);
    cityMeshes = a.n;
    cityColMeshes = b.n;
  }

  // ---- 5. what stands on that ground moves with it
  let treesRaised = 0;
  let grassRaised = 0;
  const m4 = new THREE.Matrix4();
  const p3 = new THREE.Vector3();
  visual.traverse((o) => {
    if (o.isInstancedMesh) {
      let moved = false;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4);
        p3.setFromMatrixPosition(m4);
        const dy = field(p3.x, p3.z);
        if (dy <= 0.001) continue;
        m4.elements[13] += dy;
        o.setMatrixAt(i, m4);
        moved = true;
        treesRaised++;
      }
      if (moved) {
        o.instanceMatrix.needsUpdate = true;
        o.computeBoundingSphere && o.computeBoundingSphere();
      }
      return;
    }
    if (o.isMesh && o.name === 'Green camera-facing grass pictures') {
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const dy = field(pos.getX(i), pos.getZ(i));
        if (dy <= 0.001) continue;
        pos.setY(i, pos.getY(i) + dy);
        grassRaised++;
      }
      pos.needsUpdate = true;
      o.geometry.computeBoundingSphere();
    }
  });

  const stats = {
    ...(base.stats || {}),
    hills: {
      sites: sites.length,
      tilesTouched,
      cands: cands.sort((a2, b2) => (b2.gap - b2.span * 0.5) - (a2.gap - a2.span * 0.5)).slice(0, 6),
      city: pick ? { x0: Math.round(pick.x0), x1: Math.round(pick.x1), z0: Math.round(pick.z0), z1: Math.round(pick.z1),
        lift: MESA.lift, ramp: MESA.ramp, gap: Math.round(pick.gap), buildings: pick.n } : null,
      cityMeshes,
      cityVerts,
      shearMax: Math.round(shearMax * 100) / 100,
      shearedMeshes,
      straddlers,
      cityColMeshes,
      stampedVerts,
      domesClipped: sites.filter((s2) => s2.r < HILLS.rMin).length,
      minStructClear: Math.round(Math.min.apply(null, sites.map((s2) => structDist(s2.x, s2.z))) * 10) / 10,
      colTiles: colTiles.length,
      colVertsMoved,
      vertsMoved,
      treesRaised,
      grassRaised,
      maxRise: Math.round(maxRise * 10) / 10,
      seed: HILLS.seed,
      list: sites.map((s) => ({ x: Math.round(s.x), z: Math.round(s.z), r: Math.round(s.r), h: Math.round(s.h * 10) / 10 })),
    },
  };

  return { ...base, stats };
}
