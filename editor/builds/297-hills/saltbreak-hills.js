// Saltbreak Coast — hills between the cities (Build 297).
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
    return y > HILLS.cap ? HILLS.cap : y;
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
