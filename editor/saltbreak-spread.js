// Saltbreak Coast — spread-out layout (Build 176).
//
// Fares, Dec 28: keep every city exactly as it is built, including the floor it
// stands on, and grow only the land between the cities. New roads reach the new
// city spots, small houses and trees fill the gaps, hills are real, and a
// khandaq (trench) links places underground with a way down and up.
//
// The map is a procedural bundle (saltbreak08-exact.mjs) that builds 64 ground
// tiles (13x13 verts, 96 m, world-space coords, world-scale UVs), a grass
// billboard sheet, a sea plane and 57 building/prop meshes plus 52 colliders,
// and hash-checks its own collision. We call it unchanged so the hash still
// passes, then reshape the result:
//
//   * Each district (building cluster) gets a PLATE: the terrain under it,
//     regenerated at 1:1 from the original heightfield with the original UVs
//     and terrain blend, and moved rigidly with the district. That is what
//     keeps each city's paving, pads and internal roads exactly as built.
//   * Everything outside the plates is NEW LAND: the original heightfield
//     stretched horizontally (heights untouched, so nothing floats), plus new
//     hills and the trench, with grass-density UVs so the old painted roads do
//     not follow the cities out into the gaps.
//   * A ring around each plate blends heights over 25 m so there is no seam.
//   * Buildings and their colliders move rigidly; sizes never change.
//
// Everything runs before world.js builds the collision BVH, so the broadphase
// is built on the final geometry.

import { composeSaltbreakEditor } from './saltbreak08-exact.mjs';
import { loadBuildModel } from './assets.js';

export const SPREAD = {
  k: 2.5,            // how much further apart the districts sit
  groundQuads: 24,   // quads per tile edge (was 12) — detail after the stretch
  ring: 26,          // metres of blend between a plate and the new land
  platePad: 16,      // plate margin around the buildings it carries
};

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- original map

// Bilinear samplers over the original 8x8 grid of 13x13 tiles.
function makeSamplers(tiles) {
  const index = new Map();
  for (const t of tiles) index.set(t.key, t);
  const at = (x, z, field) => {
    const tx = Math.floor((x + 384) / 96);
    const tz = Math.floor((z + 384) / 96);
    const t = index.get(tx + ',' + tz);
    if (!t) return null;
    const m = t.n - 2;
    const fx = clamp01((x - t.x0) / 96) * (t.n - 1);
    const fz = clamp01((z - t.z0) / 96) * (t.n - 1);
    const i0 = Math.min(m, Math.floor(fx)), j0 = Math.min(m, Math.floor(fz));
    const ax = fx - i0, az = fz - j0;
    const g = t[field];
    return lerp(lerp(g[j0][i0], g[j0][i0 + 1], ax), lerp(g[j0 + 1][i0], g[j0 + 1][i0 + 1], ax), az);
  };
  return {
    height: (x, z) => at(x, z, 'h'),
    uvU: (x, z) => at(x, z, 'u'),
    uvV: (x, z) => at(x, z, 'v'),
    kind: (x, z) => at(x, z, 'k'),
    bakeU: (x, z) => at(x, z, 'bu'),
    bakeV: (x, z) => at(x, z, 'bv'),
    colR: (x, z) => at(x, z, 'cr'),
    colG: (x, z) => at(x, z, 'cg'),
    colB: (x, z) => at(x, z, 'cb'),
    has: (x, z) => at(x, z, 'h') !== null,
  };
}

function readTile(mesh) {
  const p = mesh.geometry.attributes.position;
  const a = mesh.geometry.attributes;
  const n = Math.round(Math.sqrt(p.count));
  const h = [], u = [], v = [], k = [], bu = [], bv = [], cr = [], cg = [], cb = [];
  for (let j = 0; j < n; j++) {
    h.push([]); u.push([]); v.push([]); k.push([]); bu.push([]); bv.push([]);
    cr.push([]); cg.push([]); cb.push([]);
    for (let i = 0; i < n; i++) {
      const idx = j * n + i;
      h[j].push(p.getY(idx));
      u[j].push(a.uv ? a.uv.getX(idx) : 0);
      v[j].push(a.uv ? a.uv.getY(idx) : 0);
      k[j].push(a.terrainKind ? a.terrainKind.getX(idx) : 0);
      bu[j].push(a.saltBakedUv ? a.saltBakedUv.getX(idx) : 0);
      bv[j].push(a.saltBakedUv ? a.saltBakedUv.getY(idx) : 0);
      cr[j].push(a.color ? a.color.getX(idx) : 1);
      cg[j].push(a.color ? a.color.getY(idx) : 1);
      cb[j].push(a.color ? a.color.getZ(idx) : 1);
    }
  }
  return { h, u, v, k, bu, bv, cr, cg, cb, n, x0: Math.round(p.getX(0)), z0: Math.round(p.getZ(0)) };
}

// ---------------------------------------------------------------- new relief

// hills in the gaps, in STRETCHED coordinates
const HILLS = [
  { x: -520, z: 60, rx: 170, rz: 200, h: 34 },
  { x: 430, z: -300, rx: 180, rz: 170, h: 30 },
  { x: -140, z: -560, rx: 200, rz: 150, h: 26 },
  { x: 330, z: 560, rx: 180, rz: 170, h: 32 },
  { x: -620, z: 430, rx: 160, rz: 150, h: 28 },
  { x: 600, z: 200, rx: 150, rz: 180, h: 24 },
  { x: 40, z: -180, rx: 130, rz: 130, h: 14 },
  { x: 260, z: -520, rx: 150, rz: 130, h: 26 },
  { x: -260, z: 720, rx: 150, rz: 140, h: 24 },
  { x: 720, z: -40, rx: 140, rz: 160, h: 22 },
];

// the ridge the trench cuts through (stretched coordinates, on the trench line)
const RIDGE = { x: -145, z: 430, rx: 140, rz: 130, h: 38 };

function hillField(x, z) {
  let h = 0;
  for (const g of HILLS) {
    const dx = (x - g.x) / g.rx, dz = (z - g.z) / g.rz;
    const q = dx * dx + dz * dz;
    if (q < 1) h += g.h * (1 - q) * (1 - q);
  }
  const dx = (x - RIDGE.x) / RIDGE.rx, dz = (z - RIDGE.z) / RIDGE.rz;
  const q = dx * dx + dz * dz;
  if (q < 1) h += RIDGE.h * (1 - q) * (1 - q);
  return h;
}

// The khandaq. Stations are in ORIGINAL map coordinates and are stretched with
// the rest of the island; the canyon is cut into the new land between cities.
const TRENCH = {
  halfWidth: 16,
  depth: 16,
  wallRun: 9,   // steep walls: this has to read as a trench, not a valley
  points: [
    [-118, 258], [-96, 226], [-70, 190], [-44, 158], [-18, 128],
    [4, 96], [16, 62], [10, 26], [-6, -4],
  ],
};

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const wx = px - ax, wz = pz - az;
  const L = vx * vx + vz * vz;
  const t = clamp01(L > 0 ? (wx * vx + wz * vz) / L : 0);
  return { d: Math.hypot(wx - vx * t, wz - vz * t), t };
}

function trenchField(x, z) {
  let best = { d: 1e9, t: 0, i: 0 };
  const pts = TRENCH.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const r = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (r.d < best.d) best = { d: r.d, t: r.t, i };
  }
  const along = (best.i + best.t) / (pts.length - 1);
  const wall = smooth((best.d - TRENCH.halfWidth) / TRENCH.wallRun);
  const ramp = Math.min(smooth(along / 0.10), smooth((1 - along) / 0.10));
  // the point on the centre line this sample projects to, so the floor can be
  // cut relative to the local rim instead of a constant depth
  const seg = pts[best.i];
  const seg2 = pts[best.i + 1];
  const px = seg[0] + (seg2[0] - seg[0]) * best.t;
  const pz = seg[1] + (seg2[1] - seg[1]) * best.t;
  return { cut: TRENCH.depth * (1 - wall) * ramp, wall, ramp, along, d: best.d, px, pz };
}

// ---------------------------------------------------------------- main

export async function composeSaltbreakSpread(renderer, THREE) {
  const base = await composeSaltbreakEditor(renderer, THREE);
  const k = SPREAD.k;
  const visual = base.visual;
  const collision = base.collision;

  // ---- 1. read the original ground
  const groundVisual = [], groundCollision = [];
  visual.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.name === 'Ground' && o.geometry.attributes.position.count === 169) groundVisual.push(o);
  });
  collision.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position.count === 169) groundCollision.push(o);
  });
  const tiles = groundVisual.map((m) => {
    const t = readTile(m);
    // the sampler indexes tiles the same way it looks them up: (x+384)/96
    return { ...t, key: Math.floor((t.x0 + 384) / 96) + ',' + Math.floor((t.z0 + 384) / 96) };
  });
  const src = makeSamplers(tiles);

  // ---- 2. districts
  const SKIP = new Set(['Ground', 'Green camera-facing grass pictures', 'Perimeter sea']);
  const box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
  const centreOf = (o) => {
    box.setFromObject(o); box.getCenter(mid); box.getSize(size);
    return { x: mid.x, y: mid.y, z: mid.z, sx: size.x, sy: size.y, sz: size.z };
  };
  const buildings = [];
  visual.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || SKIP.has(o.name)) return;
    // pads, plazas and the roads inside a city are part of that city: they move
    // with it rigidly, exactly like the buildings they sit under
    buildings.push({ o, c: centreOf(o) });
  });

  // greedy clustering on the old positions
  const clusters = [];
  for (const b of buildings.slice().sort((a, b) => b.c.sx * b.c.sz - a.c.sx * a.c.sz)) {
    let home = null;
    for (const cl of clusters) {
      if (Math.hypot(b.c.x - cl.cx, b.c.z - cl.cz) < 78) { home = cl; break; }
    }
    if (!home) { home = { cx: b.c.x, cz: b.c.z, members: [] }; clusters.push(home); }
    home.members.push(b);
    home.cx = home.members.reduce((s, m) => s + m.c.x, 0) / home.members.length;
    home.cz = home.members.reduce((s, m) => s + m.c.z, 0) / home.members.length;
  }
  for (const cl of clusters) {
    let r = 24;
    for (const m of cl.members) r = Math.max(r, Math.hypot(m.c.x - cl.cx, m.c.z - cl.cz) + Math.max(m.c.sx, m.c.sz) * 0.5);
    cl.r = Math.min(112, r + SPREAD.platePad);
    cl.newX = cl.cx * k;
    cl.newZ = cl.cz * k;
    cl.dx = (k - 1) * cl.cx;
    cl.dz = (k - 1) * cl.cz;
  }
  // Plates may overlap slightly at the closest pair; nearestPlate always picks
  // one, and a building is always nearest its own centre, so it stands on its
  // own floor. Radius is deliberately never shrunk below the buildings' extent.

  // Hills stop short of the cities: a mound rising inside a district would
  // swallow the buildings, which is exactly the "looks off" we are hunting.
  const hillMask = (x, z) => {
    let m = 1;
    for (const cl of clusters) {
      const d = Math.hypot(x - cl.newX, z - cl.newZ);
      m = Math.min(m, smooth((d - (cl.r + 30)) / 50));
    }
    return m;
  };

  // ground height in stretched coordinates
  const naturalY = (X, Z) => {
    const h = src.height(X / k, Z / k);
    return (h === null ? 0 : h) + hillField(X, Z) * hillMask(X, Z);
  };
  const newLandY = (X, Z) => {
    const rim = naturalY(X, Z);
    const t = trenchField(X / k, Z / k);
    if (t.wall >= 1 || t.ramp <= 0) return rim;
    // floor sits a fixed depth under the rim of this station, so the trench also
    // cuts through hills instead of being filled in by them
    // the floor follows the BASE terrain, not the hills: that is what lets the
    // trench cut through a ridge instead of climbing over it
    const baseAtCentre = src.height(t.px, t.pz);
    const floor = (baseAtCentre === null ? rim - TRENCH.depth : baseAtCentre - TRENCH.depth);
    const cut = lerp(rim, lerp(floor, rim, t.wall), t.ramp);
    return cut;
  };

  // ---- 2b. roads between the districts, at their new positions
  const edges = new Map();
  for (const a of clusters) {
    const near = clusters
      .filter((b) => b !== a)
      .map((b) => ({ b, d: Math.hypot(a.newX - b.newX, a.newZ - b.newZ) }))
      .sort((p, q) => p.d - q.d)
      .slice(0, 2);
    for (const { b } of near) {
      const key = a.newX < b.newX ? `${a.newX},${a.newZ}|${b.newX},${b.newZ}` : `${b.newX},${b.newZ}|${a.newX},${a.newZ}`;
      if (!edges.has(key)) edges.set(key, { a, b });
    }
  }
  const stations = [];   // {x,z,y}
  for (const { a, b } of edges.values()) {
    const len = Math.hypot(b.newX - a.newX, b.newZ - a.newZ);
    const steps = Math.max(4, Math.ceil(len / 14));
    const run = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      run.push({ x: lerp(a.newX, b.newX, t), z: lerp(a.newZ, b.newZ, t) });
    }
    // height: sample the new land, then smooth along the run so the road rolls
    const raw = run.map((p) => newLandY(p.x, p.z));
    for (let i = 0; i < run.length; i++) {
      let sum = 0, n = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(run.length - 1, i + 2); j++) { sum += raw[j]; n++; }
      stations.push({ x: run[i].x, z: run[i].z, y: sum / n });
    }
    stations.push(null); // break between roads
  }
  // spatial bucket for fast "how far is the nearest road" during ground build
  const RB = 120, roadGrid = new Map();
  for (const st of stations) {
    if (!st) continue;
    const key = Math.floor(st.x / RB) + ',' + Math.floor(st.z / RB);
    if (!roadGrid.has(key)) roadGrid.set(key, []);
    roadGrid.get(key).push(st);
  }
  const ROAD_HALF = 5.6, ROAD_FLAT = 15;
  const roadAt = (X, Z) => {
    const gx = Math.floor(X / RB), gz = Math.floor(Z / RB);
    let best = null, bd = Infinity;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const cell = roadGrid.get((gx + i) + ',' + (gz + j));
        if (!cell) continue;
        for (const st of cell) {
          const d = (st.x - X) ** 2 + (st.z - Z) ** 2;
          if (d < bd) { bd = d; best = st; }
        }
      }
    }
    return best ? { d: Math.sqrt(bd), y: best.y } : null;
  };

  // ---- 3. move buildings and their colliders rigidly
  for (const b of buildings) {
    let best = null, bd = Infinity;
    for (const cl of clusters) {
      const d = Math.hypot(b.c.x - cl.cx, b.c.z - cl.cz);
      if (d < bd) { bd = d; best = cl; }
    }
    b.cl = best;
    b.o.position.x += best.dx;
    b.o.position.z += best.dz;
  }
  let collidersMoved = 0, collidersSkipped = 0;
  collision.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry.attributes.position.count === 169) return;
    const c = centreOf(o);
    let best = null, bd = Infinity;
    for (const cl of clusters) {
      const d = Math.hypot(c.x - cl.cx, c.z - cl.cz);
      if (d < bd) { bd = d; best = cl; }
    }
    if (!best) { collidersSkipped++; return; }
    o.position.x += best.dx;
    o.position.z += best.dz;
    collidersMoved++;
  });

  // ---- 4. ground: plates + new land
  const GRASS_KIND = 0.12;         // the map's own grass blend value
  const UV_PER_M = 0.986;          // measured from the original tiles
  const nearestPlate = (X, Z) => {
    let best = null, bd = Infinity;
    for (const cl of clusters) {
      const d = Math.hypot(X - cl.newX, Z - cl.newZ);
      if (d < bd) { bd = d; best = cl; }
    }
    return { cl: best, d: bd };
  };
  // The sea plane sits at y=0, so any inland point that dips below it shows up
  // as a lake. Where the original map was dry land, the rebuilt ground is held
  // just above the waterline; real coastline is left alone.
  const SEA_GUARD = 0.8;
  const sampleRaw = (X, Z) => {
    const { cl, d } = nearestPlate(X, Z);
    let gapY = newLandY(X, Z);
    const road = roadAt(X, Z);
    if (road && road.d < ROAD_FLAT) gapY = lerp(road.y, gapY, smooth(road.d / ROAD_FLAT));
    const gapU = X * UV_PER_M, gapV = Z * UV_PER_M;
    const tint = (x, z) => ({
      cr: src.colR(x, z) ?? 1, cg: src.colG(x, z) ?? 1, cb: src.colB(x, z) ?? 1,
    });
    const g = tint(X / k, Z / k);
    const gapKind = src.kind(X / k, Z / k);
    const kind0 = gapKind === null ? GRASS_KIND : gapKind;
    const dryLand = (src.height(X / k, Z / k) ?? 0) > 0.5;
    const keepDry = (y) => (dryLand ? Math.max(y, SEA_GUARD) : y);
    if (!cl) return { y: keepDry(gapY), u: gapU, v: gapV, kind: kind0, gap: 1, ...g };
    // plate sample: the original terrain at the matching original position
    const lx = cl.cx + (X - cl.newX);
    const lz = cl.cz + (Z - cl.newZ);
    const py = src.height(lx, lz);
    const pu = src.uvU(lx, lz);
    const pv = src.uvV(lx, lz);
    const pk = src.kind(lx, lz);
    if (py === null) return { y: keepDry(gapY), u: gapU, v: gapV, kind: kind0, gap: 1, ...g };
    const w = smooth((d - cl.r) / SPREAD.ring);   // 0 on the plate, 1 in the new land
    const y = keepDry(lerp(py, gapY, w));
    return {
      y,
      u: w < 0.5 ? pu : gapU,
      v: w < 0.5 ? pv : gapV,
      kind: lerp(pk, kind0, w),
      gap: w,
      cr: lerp(src.colR(lx, lz) ?? 1, g.cr, w),
      cg: lerp(src.colG(lx, lz) ?? 1, g.cg, w),
      cb: lerp(src.colB(lx, lz) ?? 1, g.cb, w),
    };
  };

  // Trench walls are near-vertical, and a top-down UV smears the ground texture
  // into vertical stripes on them. On the wall faces the texture is projected
  // along the trench by height instead, so rock and earth keep the same density
  // they have on the ground: the inside reads as cut earth, not a stretched
  // colour. The floor is flat, so it keeps the world UVs.
  const sample = (X, Z) => {
    const r = sampleRaw(X, Z);
    const t = trenchField(X / k, Z / k);
    if (t.d < TRENCH.halfWidth + TRENCH.wallRun + 1 && t.wall > 0.02 && t.wall < 0.98) {
      r.u = t.along * k * UV_PER_M;
      r.v = r.y * UV_PER_M;
    }
    return r;
  };

  const rebuild = (mesh) => {
    const old = mesh.geometry.attributes;
    const p0 = old.position;
    const n = SPREAD.groundQuads + 1;
    const x0 = Math.round(p0.getX(0)) * k, z0 = Math.round(p0.getZ(0)) * k;
    const step = (96 * k) / (n - 1);
    const pos = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const kind = new Float32Array(n * n);
    const bake = old.saltBakedUv ? new Float32Array(n * n * 2) : null;
    const col = old.color ? new Float32Array(n * n * 3) : null;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const X = x0 + i * step, Z = z0 + j * step;
        const s = sample(X, Z);
        const o = (j * n + i) * 3;
        pos[o] = X; pos[o + 1] = s.y; pos[o + 2] = Z;
        const q = (j * n + i) * 2;
        uv[q] = s.u; uv[q + 1] = s.v;
        kind[j * n + i] = s.kind;
        if (bake) {
          // baked light coordinates come from the original map at the matching
          // spot; the new land reuses the stretched position, which keeps the
          // sun direction consistent if the bake is ever switched back on
          const { cl } = nearestPlate(X, Z);
          const inPlate = cl && Math.hypot(X - cl.newX, Z - cl.newZ) < cl.r;
          const bx = inPlate ? cl.cx + (X - cl.newX) : X / k;
          const bz = inPlate ? cl.cz + (Z - cl.newZ) : Z / k;
          const u1 = src.bakeU(bx, bz), v1 = src.bakeV(bx, bz);
          bake[q] = u1 === null ? 0 : u1; bake[q + 1] = v1 === null ? 0 : v1;
        }
        if (col) { col[o] = s.cr; col[o + 1] = s.cg; col[o + 2] = s.cb; }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('terrainKind', new THREE.BufferAttribute(kind, 1));
    if (bake) geo.setAttribute('saltBakedUv', new THREE.BufferAttribute(bake, 2));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = [];
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    mesh.geometry.dispose();
    mesh.geometry = geo;
    mesh.position.set(0, 0, 0);
  };
  for (const m of groundVisual) rebuild(m);
  for (const m of groundCollision) rebuild(m);

  // the bake was made for the old layout, so it cannot describe the new land
  try { base.setBake(false); } catch { /* keep whatever the bundle chose */ }

  // ---- 4c. road surface
  const roadTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#7d766a';
    x.fillRect(0, 0, 64, 64);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 900; i++) {
      const g = 90 + Math.floor(rnd() * 70);
      x.fillStyle = `rgba(${g},${g - 6},${g - 16},${0.25 + rnd() * 0.5})`;
      x.fillRect(rnd() * 64, rnd() * 64, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex, color: 0xcfc8bb });
  const roadGroup = new THREE.Group();
  roadGroup.name = 'gap roads';
  let roadVerts = 0;
  {
    let run = [];
    const flush = () => {
      if (run.length < 2) { run = []; return; }
      const pos = [], uv = [];
      let dist = 0;
      for (let i = 0; i < run.length; i++) {
        const p = run[i];
        const prev = run[Math.max(0, i - 1)], next = run[Math.min(run.length - 1, i + 1)];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const nx = -tz, nz = tx;
        if (i > 0) dist += Math.hypot(p.x - run[i - 1].x, p.z - run[i - 1].z);
        pos.push(p.x + nx * ROAD_HALF, p.y + 0.07, p.z + nz * ROAD_HALF);
        pos.push(p.x - nx * ROAD_HALF, p.y + 0.07, p.z - nz * ROAD_HALF);
        uv.push(0, dist / 9, 1, dist / 9);
      }
      const idx = [];
      for (let i = 0; i < run.length - 1; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      roadVerts += pos.length / 3;
      roadGroup.add(new THREE.Mesh(g, roadMat));
      run = [];
    };
    for (const st of stations) {
      if (!st) { flush(); continue; }
      const t = trenchField(st.x / k, st.z / k);
      if (t.d < TRENCH.halfWidth + TRENCH.wallRun - 4) { flush(); continue; } // the canyon interrupts the road
      if (st.y < 1.0) { flush(); continue; }                                 // never lay road over water
      let inTown = false;
      for (const cl of clusters) {
        if (Math.hypot(st.x - cl.newX, st.z - cl.newZ) < cl.r + 8) { inTown = true; break; }
      }
      if (inTown) { flush(); continue; }                                     // the city keeps its own floor
      run.push(st);
    }
    flush();
    if (roadGroup.children.length) visual.add(roadGroup);
  }

  // ---- 5. trees in the gaps (the map's own two tree models, instanced)
  const variants = [];
  visual.traverse((o) => {
    if (o.isInstancedMesh && /^Saltbreak trees/.test(o.name || '')) variants.push(o);
  });
  const CHUNK = 150;   // small chunks so the 190 m view can skip them
  const buckets = new Map();
  const rand = rng(176176);
  let trees = 0;
  if (variants.length) {
    const half = 384 * k * 0.96;
    for (let i = 0; i < 20000 && trees < 700; i++) {
      const X = (rand() * 2 - 1) * half;
      const Z = (rand() * 2 - 1) * half;
      const s = sample(X, Z);
      if (s.gap < 0.9) continue;                       // keep the city floors clear
      if (s.y < 1.4) continue;                         // not in the sea
      const t = trenchField(X / k, Z / k);
      if (t.d < TRENCH.halfWidth + TRENCH.wallRun + 6) continue;
      const key = Math.floor((X + 4000) / CHUNK) + ',' + Math.floor((Z + 4000) / CHUNK);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ X, Y: s.y, Z, scl: 7 + rand() * 7, rot: rand() * Math.PI * 2, v: trees % variants.length });
      trees++;
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), pv = new THREE.Vector3();
    for (const [key, list] of buckets) {
      for (let v = 0; v < variants.length; v++) {
        const mine = list.filter((t) => t.v === v);
        if (!mine.length) continue;
        const vv = variants[v];
        const inst = new THREE.InstancedMesh(vv.geometry, vv.material, mine.length);
        mine.forEach((t, i) => {
          q.setFromAxisAngle(up, t.rot);
          sc.set(t.scl, t.scl, t.scl);
          pv.set(t.X, t.Y, t.Z);
          m4.compose(pv, q, sc);
          inst.setMatrixAt(i, m4);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.name = 'gap trees ' + key;
        inst.computeBoundingSphere();
        visual.add(inst);
      }
    }
  }


  // ---- 5b. small houses in the gaps, cloned from the map's own buildings
  // Nothing imported and nothing rescaled: a house is one of the map's own
  // smaller structures, copied at 1:1 with its own textures and collider, so it
  // reads as the same city as everything around it.
  let houses = 0;
  let preparedHeights = [];
  let houseSources = [];
  try {
    const cands = buildings
      .filter((b) => {
        const { sx, sy, sz } = b.c;
        if (sy < 3.2 || sy > 9.5) return false;
        if (sx > 20 || sz > 20) return false;
        const area = sx * sz;
        return area >= 40 && area <= 240;
      })
      .sort((p, q) => (p.c.sx * p.c.sz) - (q.c.sx * q.c.sz))
      .slice(0, 10);
    if (cands.length) {
      visual.updateMatrixWorld(true);
      collision.updateMatrixWorld(true);
      const colliders = [];
      collision.traverse((o) => {
        if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position.count !== 169) colliders.push(o);
      });
      const protoFor = (b) => {
        b.o.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(b.o);
        const ctr = bb.getCenter(new THREE.Vector3());
        const size = bb.getSize(new THREE.Vector3());
        const reach = Math.max(size.x, size.z) * 0.8 + 2;
        const cols = [];
        for (const o of colliders) {
          const cb = new THREE.Box3().setFromObject(o);
          const cc = cb.getCenter(new THREE.Vector3());
          if (Math.hypot(cc.x - ctr.x, cc.z - ctr.z) < reach) cols.push(o);
        }
        return { obj: b.o, cols, ctr, size, name: b.o.name || 'building' };
      };
      const protos = cands.map(protoFor).filter((p) => p.size.y > 2.5);
      preparedHeights = protos.map((p) => +p.size.y.toFixed(1));
      houseSources = protos.map((p) => p.name);
      // one clone: the visual on the visual root, its colliders on the collision
      // root, both under the same transform so the walls that stop you are the
      // walls you can see
      const build = (src, X, Y, Z, rot) => {
        const vis = new THREE.Group();
        const col = new THREE.Group();
        const m = src.obj.clone(true);
        m.matrixAutoUpdate = true;
        src.obj.matrixWorld.decompose(m.position, m.quaternion, m.scale);
        m.position.x -= src.ctr.x;
        m.position.z -= src.ctr.z;
        vis.add(m);
        const cs = [];
        for (const co of src.cols) {
          const c = co.clone(true);
          c.matrixAutoUpdate = true;
          co.matrixWorld.decompose(c.position, c.quaternion, c.scale);
          c.position.x -= src.ctr.x;
          c.position.z -= src.ctr.z;
          c.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ visible: false }); });
          col.add(c);
          cs.push(c);
        }
        // seat it: drop the whole clone so its lowest point meets the ground
        vis.updateMatrixWorld(true);
        const bb2 = new THREE.Box3().setFromObject(m);
        const dy = -bb2.min.y;
        m.position.y += dy;
        for (const c of cs) c.position.y += dy;
        for (const h of [vis, col]) {
          h.position.set(X, Y, Z);
          h.rotation.y = rot;
          h.updateMatrixWorld(true);
        }
        return { vis, col };
      };
      visual.updateMatrixWorld(true);
      const gRay = new THREE.Raycaster();
      const gDown = new THREE.Vector3(0, -1, 0);
      const realGround = (X, Z, fromY) => {
        gRay.set(new THREE.Vector3(X, fromY, Z), gDown);
        const h = gRay.intersectObjects(groundVisual, false);
        return h.length ? h[0].point.y : null;
      };
      const rand2 = rng(4242);
      const placed = [];
      const tooClose = (x, z, r) => placed.some((p) => Math.hypot(p.x - x, p.z - z) < r);
      for (let i = 3; i < stations.length - 3; i += 3) {
        const st = stations[i];
        if (!st || st.y < 2) continue;
        const near = nearestPlate(st.x, st.z);
        if (near.cl && near.d < near.cl.r + 18) continue;
        for (const side of [-1, 1]) {
          if (houses >= 26) break;
          const jitter = 0.6 + rand2() * 0.8;
          const ang = rand2() * Math.PI * 2;
          const off = 17 + rand2() * 18;
          const X = st.x + Math.cos(ang) * off * side * jitter;
          const Z = st.z + Math.sin(ang) * off * side * jitter;
          if (tooClose(X, Z, 34)) continue;
          const near2 = nearestPlate(X, Z);
          if (near2.cl && near2.d < near2.cl.r + 14) continue;
          let Y = newLandY(X, Z);
          if (Y < 1.6) continue;
          const probe = [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]
            .map(([dx, dz]) => realGround(X + dx, Z + dz, Y + 90))
            .filter((v) => v !== null);
          if (probe.length < 4) continue;
          const gMax = Math.max(...probe), gMin = Math.min(...probe);
          if (gMax < 1.6) continue;         // never out in the sea
          if (gMax - gMin > 2.2) continue;  // never half-buried in a slope
          Y = gMax;                         // stand on the highest ground: never floating
          const src = protos[Math.floor(rand2() * protos.length)];
          const rot = Math.floor(rand2() * 4) * (Math.PI / 2) + (rand2() - 0.5) * 0.25;
          const made = build(src, X, Y, Z, rot);
          made.vis.name = 'gap house';
          visual.add(made.vis);
          collision.add(made.col);
          placed.push({ x: X, z: Z });
          houses++;
        }
      }
    }
  } catch (err) {
    console.warn('[spread] houses skipped:', err && err.message);
  }

  const stats = {
    ...(base.stats || {}),
    spreadK: k,
    districts: clusters.length,
    buildingsMoved: buildings.length,
    collidersMoved,
    collidersSkipped,
    trees,
    houses,
    houseHeight: preparedHeights,
    houseSources,
    roadSegments: roadGroup.children.length,
    roadVerts,
  };
  // Keep every field the bundle exposes. Building this object by hand dropped
  // cullBr2 and terrainGroundAt, which silently switched distance culling off on
  // this map: the whole island was drawn every frame.
  return {
    ...base,
    visual,
    collision,
    windows: base.windows,
    stats,
    get active() { return base.active; },
    setBake: (on) => base.setBake(on),
    update: (camera, pos) => base.update(camera, pos),
  };
}
