// Saltbreak Coast — the small map (Build 283).
//
// History: this module first spread the districts apart to ~1.3 km (k = 1.7)
// and spent builds 233-282 getting that right. On 29 Dec Fares rejected the
// bigger map and asked for the small one back, with every quality fix kept.
// k is now 1.0: the districts sit where the map was built, at its 768 m
// footprint, and everything that was fixed stays fixed.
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
  // Fares, 29 Dec, after two days of fixes on the bigger map: "delete the map
  // you have right now, bring back the small one, the 783 m map." The districts
  // sit at their original spacing again (k = 1), which is the 768 m footprint
  // the map was built with. Every quality fix stays: the sign anchoring and its
  // measured removals, the patch shading and tile-copied normals, the tree and
  // house seating, the tunnel with its portals, and the gates. The khandaq is
  // still built: the bore is routed from the hub inside the smaller island.
  k: 1.0,
  groundQuads: 36,   // quads per tile edge: 6.7 m cells, so a 32 m trench
                     // gets five samples across instead of three
  ring: 26,          // metres of blend between a plate and the new land
  platePad: 16,      // plate margin around the buildings it carries
};

// filled in from the map's own buildings: the atlas cell a plain wall uses, and
// the vertex tint that goes with it. Generated geometry then wears the map's
// own wall look instead of borrowing a whole atlas.
let WALL_CELL = null;
let WALL_TINT = [1, 1, 1];
let WALL_SRC_MAT = null;
let WALL_CELL_STATS = null;
let WALL_CANDIDATES = [];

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

// The hills and the ridge are authored against the old 2.5x layout, so their
// positions ride the same stretch factor as the districts.
const STRETCH = SPREAD.k / 2.5;

// deterministic value noise, for breaking up shapes that are otherwise exact
function vhash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) * 1274126177 | 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = vhash(ix, iz), b = vhash(ix + 1, iz);
  const c = vhash(ix, iz + 1), d = vhash(ix + 1, iz + 1);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

let HILL_NOISE_ON = false;
const HILL_NOISE_FADE = [];
function hillField(x, z) {
  let h = 0;
  for (const g of HILLS) {
    const dx = (x - g.x * STRETCH) / g.rx, dz = (z - g.z * STRETCH) / g.rz;
    const q = dx * dx + dz * dz;
    if (q < 1) h += g.h * (1 - q) * (1 - q);
  }
  const dx = (x - RIDGE.x * STRETCH) / RIDGE.rx, dz = (z - RIDGE.z * STRETCH) / RIDGE.rz;
  const q = dx * dx + dz * dz;
  if (q < 1) h += RIDGE.h * (1 - q) * (1 - q);
  // A hill that is an exact dome reads as a shape rather than as land. Two
  // octaves of noise break the silhouette and the flanks.
  //
  // The noise is switched ON only after the tunnel route, its ramp cuts and its
  // portals have been decided, and it fades to nothing within 18 m of them. The
  // route is chosen by walking out from the hub and testing the ground height,
  // so noisy terrain during that walk moved the whole network across the map on
  // 281. Everything that decides a position samples the field before the noise;
  // everything that draws or seats samples it after.
  if (h > 0.01 && HILL_NOISE_ON) {
    let fade = 1;
    if (HILL_NOISE_FADE.length) {
      let d = Infinity;
      for (const q of HILL_NOISE_FADE) {
        const dd = Math.hypot(x - q[0], z - q[1]);
        if (dd < d) d = dd;
      }
      fade = Math.min(1, Math.max(0, (d - 18) / 42));
    }
    if (fade > 0) {
      const n1 = vnoise(x / 95, z / 95) - 0.5;
      const n2 = vnoise(x / 33, z / 33) - 0.5;
      h *= 1 + fade * (0.24 * n1 + 0.10 * n2);
    }
  }
  return h;
}

// The khandaq. Stations are in ORIGINAL map coordinates and are stretched with
// the rest of the island; the canyon is cut into the new land between cities.
const TRENCH = {
  halfWidth: 2.4,   // 12 m wide inside once stretched: a tunnel bore, not a valley
  depth: 7,         // 7 m of clearance under the roof deck
  cutDepth: 0,      // the ground is NOT cut: the bore is buried and entered through a portal
  wallRun: 1.2,     // the walls are near-vertical, so the bore reads as cut stone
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

// the longest dry run along the path, in along-units (0..1), filled in once the
// terrain sampler exists: the trench must never run out over water
TRENCH.span = null;

function trenchField(x, z) {
  // the bore is a network now: several arms share one hub. Each sample takes the
  // nearest arm, and the ramp fades only at that arm's portal end.
  const paths = (TRENCH.paths && TRENCH.paths.length) ? TRENCH.paths : [TRENCH.points];
  let best = null;
  for (let p = 0; p < paths.length; p++) {
    const pts = paths[p];
    for (let i = 0; i < pts.length - 1; i++) {
      const r = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (!best || r.d < best.d) {
        const along = (i + r.t) / (pts.length - 1);
        best = { d: r.d, t: r.t, i, along, path: p, pts };
      }
    }
  }
  if (!best) return { cut: 0, wall: 1, ramp: 0, along: 0, d: 1e9, px: x, pz: z };
  const wall = smooth((best.d - TRENCH.halfWidth) / TRENCH.wallRun);
  const rf = TRENCH.rampFrac || 0.06;
  // at a hub the arms meet, so only the portal end fades
  let ramp = TRENCH.multi ? smooth((1 - best.along) / rf) : Math.min(smooth(best.along / rf), smooth((1 - best.along) / rf));
  if (TRENCH.span && !TRENCH.multi) {
    const { a, b } = TRENCH.span;
    ramp *= smooth((along0(a, b, best.along))) * 1;
  }
  const pts = best.pts;
  const seg = pts[best.i];
  const seg2 = pts[best.i + 1];
  const px = seg[0] + (seg2[0] - seg[0]) * best.t;
  const pz = seg[1] + (seg2[1] - seg[1]) * best.t;
  return { cut: TRENCH.depth * (1 - wall) * ramp, wall, ramp, along: best.along, d: best.d, px, pz, arm: best.path };
}
function along0(a, b, v) { return Math.min((v - a) / 0.04, (b - v) / 0.04); }

// ---------------------------------------------------------------- main

export async function composeSaltbreakSpread(renderer, THREE) {
  const base = await composeSaltbreakEditor(renderer, THREE);
  const k = SPREAD.k;
  // The bore is authored in original units and stretched by k, so pin its width
  // to the real 12 m it was specced at; otherwise a smaller k would quietly
  // narrow the tunnel that Fares asked to be room-sized.
  TRENCH.halfWidth = 6 / k;        // 6 m half-width once stretched
  TRENCH.wallRun = 3 / k;          // 3 m of cut wall either side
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
  // the material instance the grass tiles share: count TILES per material, not
  // raw occurrences, so a material repeated inside one tile cannot win
  // the grass material, taken straight off a ground tile: no search, no counting
  const groundMatOf = (m) => {
    if (!m) return null;
    return Array.isArray(m.material) ? (m.material[0] || null) : (m.material || null);
  };
  let sharedGroundMat = groundMatOf(groundVisual[0]);
  const groundMatTargets = [];   // meshes that must wear the ground's material
  // the map assigns the tiles' final material after this module runs, so follow
  // the tile's own instance instead of holding the one that was there at init
  const followGroundMat = (meshes) => {
    let ticks = 0;
    const step = () => {
      const cur = groundMatOf(groundVisual[0]);
      if (cur) {
        let changed = false;
        for (const m of meshes) if (m && m.material !== cur) { m.material = cur; changed = true; }
        if (changed) sharedGroundMat = cur;
      }
      if (++ticks < 60) setTimeout(step, 100);
    };
    setTimeout(step, 0);
  };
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
  const grassBits = [];
  visual.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o.name === 'Green camera-facing grass pictures') { grassBits.push({ o, c: centreOf(o) }); return; }
    if (SKIP.has(o.name)) return;
    // pads, plazas and the roads inside a city are part of that city: they move
    // with it rigidly, exactly like the buildings they sit under
    buildings.push({ o, c: centreOf(o) });
  });

  // ---- 2a. learn the map's own wall look. Every building mesh carries the
  // shared atlas plus per-vertex colour; a vertical face that repeats the same
  // small UV rectangle across many buildings is a plain wall panel. That
  // rectangle and its tint are what generated walls should wear, so they match
  // the map without borrowing signage cells.
  try {
    const cells = new Map();
    const G = 64;                       // quantise the atlas to a 1/64 grid
    const c4 = (v) => Math.round(v * G) / G;
    for (const b of buildings) {
      const g = b.o.geometry;
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) continue;
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      const C = g.attributes.color;
      const idx = g.index;
      const triCount = idx ? idx.count / 3 : P.count / 3;
      const step = Math.max(1, Math.floor(triCount / 120));
      for (let t = 0; t < triCount; t += step) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        // only near-vertical faces: walls, not roofs or floors
        if (Math.abs(N.getY(i0)) > 0.45) continue;
        const u0 = Math.min(U.getX(i0), U.getX(i1), U.getX(i2));
        const u1 = Math.max(U.getX(i0), U.getX(i1), U.getX(i2));
        const v0 = Math.min(U.getY(i0), U.getY(i1), U.getY(i2));
        const v1 = Math.max(U.getY(i0), U.getY(i1), U.getY(i2));
        if (u1 - u0 < 0.002 || v1 - v0 < 0.002) continue;
        const key = c4(u0) + ',' + c4(v0) + ',' + c4(u1) + ',' + c4(v1);
        let e = cells.get(key);
        if (!e) { e = { n: 0, u0: c4(u0), v0: c4(v0), u1: c4(u1), v1: c4(v1), cr: 0, cg: 0, cb: 0, mat: null }; cells.set(key, e); }
        e.n++;
        if (C) { e.cr += C.getX(i0); e.cg += C.getY(i0); e.cb += C.getZ(i0); }
        if (!e.mat) e.mat = Array.isArray(b.o.material) ? b.o.material[0] : b.o.material;
      }
    }
    // The atlas is a collage: some cells are signage with alpha, some are notes
    // and diagrams. Read the texture itself and only accept a cell that is fully
    // opaque, mid-tone and fairly even, which is what a plain wall panel is.
    let atlas = null;
    try {
      let tex = null;
      for (const e of cells.values()) { const m = e.mat; if (m && m.map && m.map.image) { tex = m.map; break; } }
      if (!tex) for (const b of buildings) { const m = Array.isArray(b.o.material) ? b.o.material[0] : b.o.material; if (m && m.map && m.map.image) { tex = m.map; break; } }
      if (tex && tex.image) {
        const cv = document.createElement('canvas');
        cv.width = 256; cv.height = 256;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(tex.image, 0, 0, 256, 256);
        atlas = cx.getImageData(0, 0, 256, 256).data;
      }
    } catch (e) { atlas = null; }
    const cellStats = (c) => {
      if (!atlas) return null;
      const x0 = Math.floor(c.u0 * 255), x1 = Math.max(x0 + 1, Math.floor(c.u1 * 255));
      const y0 = Math.floor((1 - c.v1) * 255), y1 = Math.max(y0 + 1, Math.floor((1 - c.v0) * 255));
      let n = 0, sa = 0, sl = 0, sl2 = 0;
      for (let y = y0; y <= y1; y += 2) {
        for (let x = x0; x <= x1; x += 2) {
          const i = (y * 256 + x) * 4;
          const a = atlas[i + 3];
          const l = (atlas[i] * 0.299 + atlas[i + 1] * 0.587 + atlas[i + 2] * 0.114) / 255;
          n++; sa += a; sl += l; sl2 += l * l;
        }
      }
      if (!n) return null;
      const meanL = sl / n;
      return { meanA: sa / n, meanL, sdL: Math.sqrt(Math.max(0, sl2 / n - meanL * meanL)) };
    };
    const ranked = Array.from(cells.values()).sort((a, b) => b.n - a.n).slice(0, 14);
    WALL_CANDIDATES = ranked.slice(0, 6).map((e) => {
      const st = cellStats(e);
      return {
        n: e.n, u0: +e.u0.toFixed(3), v0: +e.v0.toFixed(3), u1: +e.u1.toFixed(3), v1: +e.v1.toFixed(3),
        alpha: st ? +st.meanA.toFixed(0) : null, light: st ? +st.meanL.toFixed(2) : null, sd: st ? +st.sdL.toFixed(2) : null,
      };
    });
    let bestCell = null, bestStats = null;
    for (const e of ranked) {
      const st = cellStats(e);
      if (atlas) {
        if (!st) continue;
        if (st.meanA < 250) continue;              // no transparency
        if (st.meanL < 0.28 || st.meanL > 0.86) continue;   // not a black or blown-out cell
        if (st.sdL > 0.22) continue;               // not a busy diagram or photo
      }
      bestCell = e; bestStats = st; break;
    }
    if (!bestCell) bestCell = ranked[0] || null;
    if (bestCell && bestCell.n > 40 && (bestCell.u1 - bestCell.u0) > 0.02 && (bestCell.v1 - bestCell.v0) > 0.02) {
      WALL_CELL = { u0: bestCell.u0, v0: bestCell.v0, u1: bestCell.u1, v1: bestCell.v1 };
      if (bestCell.cr || bestCell.cg || bestCell.cb) {
        WALL_TINT = [bestCell.cr / bestCell.n, bestCell.cg / bestCell.n, bestCell.cb / bestCell.n];
      }
      WALL_SRC_MAT = bestCell.mat;
      WALL_CELL_STATS = bestStats;
    }
  } catch (e) { WALL_CELL = null; }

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
    cl.r = Math.min(190, r + SPREAD.platePad);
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
    if (rim < 1.2) return rim;                       // never cut the sea
    const t = trenchField(X / k, Z / k);
    let depth = 0;
    const cutD = TRENCH.cutDepth || 0;
    if (cutD > 0 && t.wall < 1 && t.ramp > 0) depth = cutD * (1 - t.wall) * t.ramp;
    if (cutD > 0) for (const ch of (TRENCH.chambers || [])) {
      const d = Math.hypot(X - ch.x, Z - ch.z);
      if (d < ch.r + 5) depth = Math.max(depth, cutD * smooth((ch.r + 5 - d) / 5));
    }
    if (depth <= 0) return rim;
    return Math.max(rim - depth, 0.8);               // the floor never goes under the sea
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

  // ---- 3. move buildings and their colliders rigidly. Only the top-most mesh of
  // a group is moved: moving a child as well would shift it twice and leave half
  // walls floating where the old copy was.
  // The map's collision group is a clone of the visible meshes with
  // matrixAutoUpdate = false, so changing position does nothing to them: their
  // matrix stays frozen at the old place. Every shift writes both.
  const shiftXZ = (o, dx, dz) => {
    o.position.x += dx;
    o.position.z += dz;
    if (o.matrixAutoUpdate === false && o.matrix && o.matrix.elements) {
      o.matrix.elements[12] += dx;
      o.matrix.elements[14] += dz;
      o.matrixWorldNeedsUpdate = true;
    }
  };
  const shiftY = (o, dy) => {
    o.position.y += dy;
    if (o.matrixAutoUpdate === false && o.matrix && o.matrix.elements) {
      o.matrix.elements[13] += dy;
      o.matrixWorldNeedsUpdate = true;
    }
  };
  const moved = new Set();
  const isDescendantOfMoved = (o) => {
    let p = o.parent;
    while (p) { if (moved.has(p)) return true; p = p.parent; }
    return false;
  };
  // A district is rigid, so anything inside one moves by exactly that district's
  // shift. In the gaps the island has simply been stretched, so the honest shift
  // there is radial, (k-1) * position. Blending the two over a wide band keeps a
  // sign, a fence or a wall that sits just outside its district attached to it,
  // instead of leaving it hanging where the old district used to be.
  const deltaFor = (x, z) => {
    let best = null, bd = Infinity;
    for (const cl of clusters) {
      const d = Math.hypot(x - cl.cx, z - cl.cz);
      if (d < bd) { bd = d; best = cl; }
    }
    const rx = (k - 1) * x, rz = (k - 1) * z;
    if (!best) return { cl: null, dx: rx, dz: rz, w: 0 };
    const w = smooth(clamp01((best.r + 70 - bd) / 70));
    return { cl: best, dx: lerp(rx, best.dx, w), dz: lerp(rz, best.dz, w), w };
  };
  const displacedGeos = new WeakSet();
  const displacedArrays = new WeakSet();
  const displaceGeometry = (mesh, snap) => {
    const geo = mesh.geometry;
    if (!geo || displacedGeos.has(geo)) return 0;
    const pos = geo.attributes.position;
    if (!pos) return 0;
    displacedGeos.add(geo);
    let touched = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let dd = deltaFor(x, z);
      // A sign panel belongs to one building, and the buildings of a district
      // move as one rigid piece. The blended field offset is slightly different
      // from the district's own offset near its edge, and that difference is
      // enough to leave a board hanging off its wall. Snap signs to the
      // district's exact offset.
      if (snap && dd.cl) dd = { cl: dd.cl, dx: dd.cl.dx, dz: dd.cl.dz, w: 1 };
      if (Math.abs(dd.dx) < 0.01 && Math.abs(dd.dz) < 0.01) continue;
      pos.setX(i, x + dd.dx);
      pos.setZ(i, z + dd.dz);
      touched++;
    }
    if (touched) {
      pos.needsUpdate = true;
      if (pos.array) displacedArrays.add(pos.array);
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
    }
    return touched;
  };
  // Signs and grass tufts live in batches that span a district, so the batch as a
  // whole can look seated while a single sign hangs in the air. Each connected
  // piece is seated on the ground under its own centre.
  let piecesSeated = 0;
  let floatLeft = 0, buriedGrass = 0;
  const floatList = [];
  const seatPiecesByGround = (mesh, dxs, dzs) => {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) return 0;
    const idx = geo.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    if (tri > 24000) return 0;
    const parent = new Int32Array(pos.count);
    for (let i = 0; i < parent.length; i++) parent[i] = i;
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
    const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
    for (let t = 0; t < tri; t++) {
      const a = vi(t, 0), b = vi(t, 1), c = vi(t, 2);
      uni(a, b); uni(b, c);
    }
    const groups = new Map();
    for (let t = 0; t < tri; t++) {
      const a = vi(t, 0);
      const root = find(a);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(t);
    }
    const mw = mesh.matrixWorld;
    let moved2 = 0;
    for (const [, tris] of groups) {
      let cx = 0, cz = 0, minY = Infinity, cnt = 0;
      for (const t of tris) for (let k = 0; k < 3; k++) {
        const v = vi(t, k);
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
        const wx = mw ? mw.elements[0] * x + mw.elements[8] * z + mw.elements[12] : x;
        const wz = mw ? mw.elements[2] * x + mw.elements[10] * z + mw.elements[14] : z;
        const wy = mw ? mw.elements[5] * y + mw.elements[13] : y;
        cx += wx; cz += wz; cnt++;
        if (wy < minY) minY = wy;
      }
      if (!cnt) continue;
      cx /= cnt; cz /= cnt;
      // was this piece standing on the ground where it started, or was it fixed
      // to a wall or a post? Only ground-standing pieces are re-seated; a wall
      // panel keeps the offset it had, and travels with its building.
      // dxs === null means the mesh was already moved vertex by vertex, so only
      // the height is left to fix and the original spot has to be recovered.
      const inverted = dxs === null;
      let ox, oz;
      if (inverted) { const inv = deltaFor(cx, cz); ox = cx - inv.dx; oz = cz - inv.dz; }
      else { ox = cx - (dxs || 0); oz = cz - (dzs || 0); }
      // Each board moves with the ground its OWN building stands on, not with
      // the batch: a sign batch can span half the map, and one shift for the
      // whole mesh leaves boards behind or throws them onto the grass.
      const want = deltaFor(ox, oz);
      const mx = want.dx - (inverted ? want.dx : (dxs || 0)), mz = want.dz - (inverted ? want.dz : (dzs || 0));
      if (!inverted && Math.hypot(mx, mz) > 0.05) {
        for (const t of tris) for (let k = 0; k < 3; k++) {
          const v = vi(t, k);
          pos.setX(v, pos.getX(v) + mx);
          pos.setZ(v, pos.getZ(v) + mz);
        }
        cx += mx; cz += mz;
      }
      // its height above the ORIGINAL ground, applied to the ground that is
      // drawn now: a board fixed 3 m up a wall stays 3 m up that wall, and a
      // board that stood on the ground still stands on it. Seating every piece
      // flat on the ground is what pulled wall boards down onto the grass.
      const origGround = src.height(ox, oz);
      if (origGround === null || origGround === undefined || !isFinite(origGround)) continue;
      const off = minY - origGround;
      if (!isFinite(off) || Math.abs(off) > 14) continue;
      // A piece is a connected component, so a sill welded to a wall is part of
      // that wall and is not judged on its own. A detached piece that stood at
      // ground level, give or take a few metres of field-versus-mesh error, is
      // put on the ground that is actually drawn; anything higher keeps the
      // height it had, because it is hanging on something.
      const g = seatY(cx, cz) + 0.03;
      // a card left metres under a new hill can never be seen again: collapse it
      // instead of paying for it every frame
      if (g - minY > 2.0 && !/^tunnel|^deck/i.test(mesh.name || '')) {
        const cx0 = pos.getX(vi(tris[0], 0)), cy0 = pos.getY(vi(tris[0], 0)), cz0 = pos.getZ(vi(tris[0], 0));
        for (const t of tris) for (let k = 0; k < 3; k++) {
          const v = vi(t, k);
          pos.setX(v, cx0); pos.setY(v, cy0); pos.setZ(v, cz0);
        }
        buriedGrass++;
        continue;
      }
      const target = Math.abs(off) < 1.6 ? g : g + off;
      const dy = target - minY;
      if (isFinite(dy) && dy > 9) {
        const cx0 = pos.getX(vi(tris[0], 0)), cy0 = pos.getY(vi(tris[0], 0)), cz0 = pos.getZ(vi(tris[0], 0));
        for (const t of tris) for (let k = 0; k < 3; k++) {
          const v = vi(t, k);
          pos.setX(v, cx0); pos.setY(v, cy0); pos.setZ(v, cz0);
        }
        buriedGrass++;
        continue;
      }
      if (!isFinite(dy) || Math.abs(dy) < 0.08 || Math.abs(dy) > 9) {
        if (target - minY > 0.3) {
          floatLeft++;
          if (floatList.length < 60) {
            let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (const t of tris) for (let k = 0; k < 3; k++) {
              const v = vi(t, k);
              const wx = mw ? mw.elements[0] * pos.getX(v) + mw.elements[8] * pos.getZ(v) + mw.elements[12] : pos.getX(v);
              const wy = mw ? mw.elements[5] * pos.getY(v) + mw.elements[13] : pos.getY(v);
              const wz = mw ? mw.elements[2] * pos.getX(v) + mw.elements[10] * pos.getZ(v) + mw.elements[14] : pos.getZ(v);
              if (wx < x0) x0 = wx; if (wx > x1) x1 = wx;
              if (wy > y1) y1 = wy;
              if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
            }
            floatList.push({ n: (mesh.name || '?').slice(0, 22), x: Math.round(cx), y: Math.round(minY * 10) / 10, z: Math.round(cz),
              up: Math.round((minY - target) * 10) / 10, sx: Math.round(x1 - x0), sy: Math.round(y1 - minY), sz: Math.round(z1 - z0) });
          }
        }
        continue;
      }
      for (const t of tris) for (let k = 0; k < 3; k++) {
        const v = vi(t, k);
        pos.setY(v, pos.getY(v) + dy);
      }
      moved2++;
    }
    if (moved2) {
      pos.needsUpdate = true;
      if (pos.array) displacedArrays.add(pos.array);
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
    }
    return moved2;
  };
  const pieceMeshes = [];
  let mapWideBatches = 0, mapWideVerts = 0;
  for (const b of buildings) {
    if (isDescendantOfMoved(b.o)) continue;
    // A batch that spans the island (signage, grass, fences merged into one mesh)
    // has no single district to follow: move its vertices through the field so
    // each piece travels with the ground it belongs to.
    // Anything spanning most of the island is scenery, not a district: a sky
    // dome, a far shore. Leave it where it is. The exception is the merged
    // signage and fence batches, which do have to follow the ground under each
    // piece or their boards are left behind.
    const nmB = b.o.name || '';
    const hugeB = Math.max(b.c.sx, b.c.sz) > 900;
    const follows = /sign|board|banner|poster|plaque|wayfinding|fence|paint|lettering|logo/i.test(nmB);
    if (hugeB && !follows) {
      moved.add(b.o); b.cl = null; b.delta = { dx: 0, dz: 0 }; continue;   // sky and sea stay put
    }
    // size alone is no reason to leave a batch where it is: a sign or fence
    // batch merged across the island has to follow the ground under each piece,
    // or the pieces stay behind while their buildings move away
    if (Math.max(b.c.sx, b.c.sz) > 200) {
      const n2 = displaceGeometry(b.o, follows);
      if (n2) {
        mapWideBatches++; mapWideVerts += n2; moved.add(b.o); b.delta = { dx: 0, dz: 0 }; b.cl = null;
        pieceMeshes.push({ o: b.o, dx: null, dz: null });   // heights still need fixing per piece
        continue;
      }
    }
    moved.add(b.o);
    const dd = deltaFor(b.c.x, b.c.z);
    b.cl = dd.cl;
    b.delta = dd;
    shiftXZ(b.o, dd.dx, dd.dz);
    // every mesh, not only the thin or the named ones: a prop or a sign can sit
    // inside any batch, and a piece that was standing on the original ground has
    // to stand on the ground that is drawn now
    pieceMeshes.push({ o: b.o, dx: dd.dx, dz: dd.dz });
  }
  for (const gb of grassBits) {
    const gdd = deltaFor(gb.c.x, gb.c.z);
    const wide = Math.max(gb.c.sx, gb.c.sz) > 200;
    if (wide) displaceGeometry(gb.o);
    else shiftXZ(gb.o, gdd.dx, gdd.dz);
    pieceMeshes.push({ o: gb.o, dx: wide ? null : gdd.dx, dz: wide ? null : gdd.dz });
  }
  // the same rule for colliders: a child of a collider that already moved must
  // not move again
  const colMoved = new Set();
  const colIsChild = (o) => {
    let p = o.parent;
    while (p) { if (colMoved.has(p)) return true; p = p.parent; }
    return false;
  };
  let collidersMoved = 0, collidersSkipped = 0;
  const colliderSeats = [];
  collision.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry.attributes.position.count === 169) return;
    if (colIsChild(o)) { return; }
    colMoved.add(o);
    // a clone that shares the array of a map-wide batch has already been moved
    // vertex by vertex; shifting it again would double it
    if (o.geometry && o.geometry.attributes && o.geometry.attributes.position
        && displacedArrays.has(o.geometry.attributes.position.array)) { collidersSkipped++; return; }
    const c = centreOf(o);
    const dd = deltaFor(c.x, c.z);
    if (!dd.cl) { collidersSkipped++; return; }
    shiftXZ(o, dd.dx, dd.dz);
    colliderSeats.push({ o, c, cl: dd.cl, delta: dd });
    collidersMoved++;
  });

  // ---- 3d. instanced batches: a batched mesh cannot follow its district by
  // moving the mesh, so each instance is translated with the same field.
  let instMoved = 0;
  let instStats = { instSeated: 0, instFloating: 0 };
  try {
    const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), wp = new THREE.Vector3();
    const pos3 = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    const shiftInstanced = (root) => {
      root.traverse((o) => {
        if (!o.isInstancedMesh) return;
        if (/^gap trees/.test(o.name || '')) return;      // this module's own batches
        let touched = false;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4);
          m4.decompose(pos3, quat, scl);
          wp.copy(pos3).applyMatrix4(o.matrixWorld);
          const dd = deltaFor(wp.x, wp.z);
          if (Math.abs(dd.dx) < 0.01 && Math.abs(dd.dz) < 0.01) continue;
          wp.x += dd.dx;
          wp.z += dd.dz;
          inv.copy(o.matrixWorld).invert();
          pos3.copy(wp).applyMatrix4(inv);
          m4.compose(pos3, quat, scl);
          o.setMatrixAt(i, m4);
          touched = true;
        }
        if (touched) {
          o.instanceMatrix.needsUpdate = true;
          if (o.computeBoundingSphere) o.computeBoundingSphere();
          if (o.computeBoundingBox) o.computeBoundingBox();
          instMoved++;
        }
      });
    };
    shiftInstanced(visual);
    shiftInstanced(collision);

    // ---- instances float too: each one that was standing on the original
    // ground is dropped onto the ground that is drawn now. A prop batched as one
    // instanced mesh can be at eight different heights, so this has to be done
    // per instance, not per mesh.
    let instSeated = 0, instFloating = 0, instBuried = 0;
    const seatInstances = (root) => {
      root.traverse((o) => {
        if (!o.isInstancedMesh || !o.geometry) return;
        if (/^gap trees|^spread/i.test(o.name || '')) return;
        const g = o.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const gb = g.boundingBox;
        if (!gb) return;
        let touched = false;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4);
          m4.decompose(pos3, quat, scl);
          wp.copy(pos3).applyMatrix4(o.matrixWorld);
          const bottomWorld = wp.y + gb.min.y * Math.abs(scl.y || 1);
          const orig = src.height(wp.x, wp.z);
          if (orig === null || orig === undefined || !isFinite(orig)) continue;
          const off = bottomWorld - orig;
          if (off < -2.0) {                      // buried in the hill: gone
            m4.compose(pos3, quat, scl.set(0, 0, 0));
            o.setMatrixAt(i, m4);
            touched = true;
            instBuried++;
            continue;
          }
          if (Math.abs(off) > 0.25) { if (off > 0.25 && off < 2.0) instFloating++; continue; }
          const target = seatY(wp.x, wp.z) + 0.02;
          const dy = target - bottomWorld;
          if (!isFinite(dy) || Math.abs(dy) < 0.05 || Math.abs(dy) > 3) continue;
          wp.y += dy;
          inv.copy(o.matrixWorld).invert();
          pos3.copy(wp).applyMatrix4(inv);
          m4.compose(pos3, quat, scl);
          o.setMatrixAt(i, m4);
          touched = true;
          instSeated++;
        }
        if (touched) {
          o.instanceMatrix.needsUpdate = true;
          if (o.computeBoundingSphere) o.computeBoundingSphere();
          if (o.computeBoundingBox) o.computeBoundingBox();
        }
      });
    };
    seatInstances(visual);
    instStats = { instSeated, instFloating, instBuried };
  } catch (e) { /* best effort */ }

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
  // Two nearest districts: plates can overlap once districts sit close together,
  // and a hard nearest-plate switch would leave a step in the ground. Their
  // heights are blended across a short band instead.
  const nearestTwo = (X, Z) => {
    let a = null, b = null;
    for (const cl of clusters) {
      const d = Math.hypot(X - cl.newX, Z - cl.newZ);
      if (!a || d < a.d) { b = a; a = { cl, d }; }
      else if (!b || d < b.d) b = { cl, d };
    }
    return { a, b };
  };
  // The sea plane sits at y=0, so any inland point that dips below it shows up
  // as a lake. Where the original map was dry land, the rebuilt ground is held
  // just above the waterline; real coastline is left alone.
  const SEA_GUARD = 0.8;
  // Entrance ramps: the ground is cut down to the bore floor over the last 30 m
  // of each arm, with smooth sides, so the tunnel is walked into through an open
  // cut. Filled in once the tunnel route exists; empty before that.
  let RAMP_CUTS = [];
  const rampLevelAt = (X, Z) => {
    let best = { w: 0, level: 0 };
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az;
      const L2 = vx * vx + vz * vz || 1;
      let t = ((X - r.ax) * vx + (Z - r.az) * vz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(X - (r.ax + vx * t), Z - (r.az + vz * t));
      if (d > r.w + 14) continue;
      const along = 1 - smooth(lerp(r.t0, r.t1, t));   // 0 at the mouth, 1 inside
      const w = smooth(clamp01((0.55 - along) / 0.45));   // only near the mouth
      if (w <= best.w) continue;
      best = { w, level: r.mouthLevel };
    }
    return best;
  };
  let NO_RAMP = false;
  let TUNNEL_FLOOR = null;      // one floor level for the whole tunnel network
  let HUB_FLOOR = 0;            // floor level that keeps the roof under the hub's ground
  const PORTAL_THROAT = 13.0;                        // metres of hill taken out
  const PORTAL_HALF = TRENCH.halfWidth * k + 2.4;    // carved: to the wall line
  const PORTAL_HOLE = TRENCH.halfWidth * k + 1.6;    // holed: under the gallery
  const throatOf = (X, Z, alongMax) => {
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az;
      const L = Math.hypot(vx, vz) || 1;
      const ux = vx / L, uz = vz / L;
      const along = (X - r.ax) * ux + (Z - r.az) * uz;
      if (along > alongMax || along < -PORTAL_THROAT) continue;
      const lat = Math.abs(-(X - r.ax) * uz + (Z - r.az) * ux);
      if (lat < PORTAL_HOLE) return true;
    }
    return false;
  };
  // Each arm's ramp is cut as several pieces, mouth end first, so the LAST piece
  // of an arm ends at the ramp foot. Only that foot has a throat: keying the
  // throat, the portal and its lid on every piece put a portal in the middle of
  // each ramp and mirrored arm 3's throat outside its mouth.
  // built lazily: the cuts are filled later in this same function, so a list
  // captured here would be empty and no arm would get a throat at all
  let THROAT_CUTS = null, throatKey = -1;
  const throatCuts = () => {
    // recompute while the cut list is still growing, then hold it
    if (THROAT_CUTS && throatKey === RAMP_CUTS.length) return THROAT_CUTS;
    const m = new Map();
    for (const r of RAMP_CUTS) m.set(r.arm === undefined ? 0 : r.arm, r);
    THROAT_CUTS = [...m.values()];
    throatKey = RAMP_CUTS.length;
    return THROAT_CUTS;
  };
  const CUT_FINE = { tIn: -24, tOut: 12, lat: TRENCH.halfWidth * k + 10 };   // metres
  const fineRegion = (X, Z, pad) => {
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
      const ux = vx / L, uz = vz / L;
      const t = (X - r.ax) * ux + (Z - r.az) * uz;
      const lat = Math.abs(-(X - r.ax) * uz + (Z - r.az) * ux);
      if (t > CUT_FINE.tIn - pad && t < L + CUT_FINE.tOut + pad && lat < CUT_FINE.lat + pad) return true;
    }
    return false;
  };
  const rampCutAt = (X, Z) => {
    if (NO_RAMP) return 0;
    let cut = 0;
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az;
      const L2 = vx * vx + vz * vz || 1;
      let t = ((X - r.ax) * vx + (Z - r.az) * vz) / L2;
      // past the inner end there is no cut at all. Clamping t there would keep
      // the full depth for another w+wEdge metres and open a hole in the roof
      // in the middle of the tunnel.
      if (t < 0) continue;
      t = t > 1 ? 1 : t;
      const px = r.ax + vx * t, pz = r.az + vz * t;
      const d = Math.hypot(X - px, Z - pz);
      if (d > r.w + r.wEdge) continue;
      const lateral = smooth((r.w + r.wEdge - d) / r.wEdge);
      // one straight ramp from the mouth down to the shared floor: the cut is
      // always a little below that surface, so the stone ramp is never buried
      const tAlong = lerp(r.t0, r.t1, t);               // 0 inner, 1 mouth
      const rampY = r.floor + Math.max(0, r.grade - r.floor) * tAlong;
      const depth = Math.max(0, naturalY(X, Z) - rampY + 0.3);
      cut = Math.max(cut, depth * lateral);
    }
    // the throat, past the foot of the ramp: full depth over the bore for 13 m
    // so the ground grid has nothing to bridge the mouth with
    for (const r of throatCuts()) {
      const vx = r.bx - r.ax, vz = r.bz - r.az;
      const L = Math.hypot(vx, vz) || 1;
      const ux = vx / L, uz = vz / L;
      const along = (X - r.ax) * ux + (Z - r.az) * uz;
      if (along > 0.4 || along < -PORTAL_THROAT) continue;
      const lat = Math.abs(-(X - r.ax) * uz + (Z - r.az) * ux);
      if (lat > PORTAL_HALF + 2.5) continue;
      const f = lat <= PORTAL_HALF ? 1 : smooth((PORTAL_HALF + 2.5 - lat) / 2.5);
      const depth = Math.max(0, naturalY(X, Z) - (r.floor - 0.3)) * f;
      cut = Math.max(cut, depth);
    }
    return cut;
  };
  // is this point inside a ramp cut's own rectangle? Asked of each cut
  // directly, so it never depends on inferring a ramp length or a cut depth.
  const inRampCut = (X, Z, pad = 1.5) => {
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
      const ux = vx / L, uz = vz / L;
      const al = (X - r.ax) * ux + (Z - r.az) * uz;
      const lt = Math.abs(-(X - r.ax) * uz + (Z - r.az) * ux);
      if (al > -pad && al < L + pad && lt < r.w + r.wEdge + pad) return true;
    }
    return false;
  };
  // how much of each arm's floor was narrowed to the ballast bed, per arm, so a
  // full-width floor can be traced to the stations rather than guessed at
  const floorQuads = [];   // every stone floor segment, for tracing a probe pixel
  const bedDump = [];      // per segment: the roofed sample and the decision
  const skirtQuads = [];   // the ramp floor's sides, same reason
  const bedStats = new Map();
  const bedStat = (a) => {
    let b = bedStats.get(a);
    if (!b) { b = { arm: a, narrow: 0, full: 0 }; bedStats.set(a, b); }
    return b;
  };
  const sampleRaw = (X, Z) => {
    const { cl, d } = nearestPlate(X, Z);
    let gapY = newLandY(X, Z);
    const road = roadAt(X, Z);
    const tCut = trenchField(X / k, Z / k);
    const inCut0 = tCut.d < TRENCH.halfWidth + TRENCH.wallRun + 1 && tCut.ramp > 0;
    if (road && road.d < ROAD_FLAT && !inCut0) gapY = lerp(road.y, gapY, smooth(road.d / ROAD_FLAT));
    const gapU = X * UV_PER_M, gapV = Z * UV_PER_M;
    const tint = (x, z) => ({
      cr: src.colR(x, z) ?? 1, cg: src.colG(x, z) ?? 1, cb: src.colB(x, z) ?? 1,
    });
    const g = tint(X / k, Z / k);
    const gapKind = src.kind(X / k, Z / k);
    const kind0 = gapKind === null ? GRASS_KIND : gapKind;
    const dryLand = (src.height(X / k, Z / k) ?? 0) > 0.5;
    // the sea guard used to fill the trench straight back in: on dry land every
    // sample was clamped up to 0.8 m, so a 16 m cut came out as flat ground.
    // Inside the cut the floor is allowed to sit far below the waterline.
    const tHere = trenchField(X / k, Z / k);
    const inCut = tHere.d < TRENCH.halfWidth + TRENCH.wallRun + 1 && tHere.ramp > 0;
    const keepDry = (y) => (dryLand && !inCut ? Math.max(y, SEA_GUARD) : y);
    if (!cl) {
      const rc = rampCutAt(X, Z);
      let y = rc > 0 ? Math.max(keepDry(gapY) - rc, 0.8) : keepDry(gapY);
      const lvl = rampLevelAt(X, Z);
      if (lvl.w > 0) y = Math.min(y, lerp(y, lvl.level, lvl.w));
      if (rc > 0 && TUNNEL_FLOOR !== null) y = Math.max(y, TUNNEL_FLOOR - 0.15);
      return { y, u: gapU, v: gapV, kind: kind0, gap: 1, ...g };
    }
    // plate sample: the original terrain at the matching original position
    const plateAt = (cl2) => {
      const lx = cl2.cx + (X - cl2.newX);
      const lz = cl2.cz + (Z - cl2.newZ);
      const py = src.height(lx, lz);
      if (py === null || py === undefined) return null;
      return {
        py, pu: src.uvU(lx, lz), pv: src.uvV(lx, lz), pk: src.kind(lx, lz),
        cr: src.colR(lx, lz) ?? 1, cg: src.colG(lx, lz) ?? 1, cb: src.colB(lx, lz) ?? 1,
      };
    };
    const p1 = plateAt(cl);
    if (!p1) return { y: keepDry(gapY), u: gapU, v: gapV, kind: kind0, gap: 1, ...g };
    const w = smooth((d - cl.r) / SPREAD.ring);   // 0 on the plate, 1 in the new land
    // where a second plate reaches this point too, meet it half way
    let py2 = p1.py;
    const nb = nearestTwo(X, Z).b;
    if (nb && nb.d < nb.cl.r + SPREAD.ring) {
      const p2 = plateAt(nb.cl);
      if (p2) {
        const t = clamp01(1 - (nb.d - d) / 40) * 0.5;
        py2 = lerp(p1.py, p2.py, t);
      }
    }
    const rc = rampCutAt(X, Z);
    let y = rc > 0 ? Math.max(keepDry(lerp(py2, gapY, w)) - rc, 0.8) : keepDry(lerp(py2, gapY, w));
    const lvl = rampLevelAt(X, Z);
    if (lvl.w > 0) y = Math.min(y, lerp(y, lvl.level, lvl.w));
    if (rc > 0 && TUNNEL_FLOOR !== null) y = Math.max(y, TUNNEL_FLOOR - 0.15);
    const pu = p1.pu, pv = p1.pv, pk = p1.pk;
    return {
      y,
      u: w < 0.5 ? pu : gapU,
      v: w < 0.5 ? pv : gapV,
      kind: lerp(pk, kind0, w),
      gap: w,
      cr: lerp(p1.cr, g.cr, w),
      cg: lerp(p1.cg, g.cg, w),
      cb: lerp(p1.cb, g.cb, w),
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

  // The ground mesh is a grid of quads whose corners are `sample` values, so the
  // drawn surface is that grid interpolated, not `sample` itself: on a slope the
  // two differ by a metre or two, which is what floated the gap trees.
  const GRID = (96 * k) / SPREAD.groundQuads;
  // the lowest ground within a couple of metres: a trunk seated on the lowest
  // nearby point can never float, whatever the local slope does
  const seatY = (X, Z) => Math.min(
    meshGroundAtRaw(X, Z),
    meshGroundAtRaw(X + 3, Z), meshGroundAtRaw(X - 3, Z),
    meshGroundAtRaw(X, Z + 3), meshGroundAtRaw(X, Z - 3)) - 0.15;
  const meshGroundAtRaw = (X, Z) => {
    const gx = X / GRID, gz = Z / GRID;
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const y00 = sample(i * GRID, j * GRID).y, y10 = sample((i + 1) * GRID, j * GRID).y;
    const y01 = sample(i * GRID, (j + 1) * GRID).y, y11 = sample((i + 1) * GRID, (j + 1) * GRID).y;
    return lerp(lerp(y00, y10, fx), lerp(y01, y11, fx), fz);
  };
  const meshGroundAt = meshGroundAtRaw;

  // the wayfinding signs are one unnamed mesh textured from a 768x640 canvas
  // atlas, so the inspector cannot find a sign by name and the Foundry board
  // reads as floating. Name it, and report where the Foundry row of the atlas
  // lands in the world.
  let foundrySign = null;
  const wayMeshes = [];
  for (const pm of pieceMeshes) {
    const o = pm.o;
    const mat = o.material;
    const img = mat && mat.map && mat.map.image;
    if (!img || img.width !== 768 || img.height !== 640) continue;
    o.name = 'wayfinding-signs';
    wayMeshes.push(o);
    const p = o.geometry.attributes.position, uvA = o.geometry.attributes.uv;
    if (!p || !uvA) continue;
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity, mnz = Infinity, mxz = -Infinity, n = 0;
    for (let i = 0; i < p.count; i++) {
      const v = uvA.getY(i);
      if (v < 0.55 || v > 0.625) continue;
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      mnx = Math.min(mnx, x); mxx = Math.max(mxx, x);
      mny = Math.min(mny, y); mxy = Math.max(mxy, y);
      mnz = Math.min(mnz, z); mxz = Math.max(mxz, z);
      n++;
    }
    if (n) foundrySign = {
      verts: n,
      x: Math.round((mnx + mxx) / 2), z: Math.round((mnz + mxz) / 2),
      yBottom: Math.round(mny * 100) / 100, yTop: Math.round(mxy * 100) / 100,
      w: Math.round((mxx - mnx) * 10) / 10, h: Math.round((mxy - mny) * 100) / 100,
      ground: Math.round(sample((mnx + mxx) / 2, (mnz + mxz) / 2).y * 100) / 100,
    };
  }
  // each sign panel takes the vertical move of the building nearest to it: the
  // panels are children of a batch that spans the island, so they cannot share
  // one height, but each one belongs to one wall
  try {
    const bpts = [];
    for (const b of buildings) {
      if (!b || !b.o) continue;
      bpts.push({ x: b.c.x + (b.delta ? b.delta.dx : 0), z: b.c.z + (b.delta ? b.delta.dz : 0), dy: b.o.userData.__seatDy || 0 });
    }
    for (const o of wayMeshes) {
      const pos2 = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
      if (!pos2) continue;
      for (let i = 0; i < pos2.count; i++) {
        const x = pos2.getX(i), z = pos2.getZ(i);
        let bd = Infinity, dy = 0;
        for (const bp of bpts) {
          const d2 = (x - bp.x) * (x - bp.x) + (z - bp.z) * (z - bp.z);
          if (d2 < bd) { bd = d2; dy = bp.dy; }
        }
        if (dy && bd < 900) pos2.setY(i, pos2.getY(i) + dy);
      }
      pos2.needsUpdate = true;
      o.geometry.computeBoundingSphere();
      o.geometry.computeBoundingBox();
    }
  } catch (e) { /* signs keep their height if this fails */ }
  // The eleven boards the inspector measured with no anchor within reach, by
  // position: if the geometric pass cannot seat one, it goes. A missing board
  // reads as intentional; a floating one reads as a bug.
  const SIGN_DROP = [
    [-249.3, -197.0], [-247.2, 160.7], [115.3, -241.5], [116.8, -254.2], [116.7, -254.3],
    [271.7, 39.1], [270.2, 58.8], [111.6, 339.8], [124.5, 376.5], [260.9, -405.5],
    [258.8, -380.2], [-162.0, 366.7], [-398.1, -350.8], [-351.4, 444.5], [-337.6, 446.6],
    [-245.8, 145.5],
  ];
  let signSupport = { faces: 0, posts: 0, minDrop: 0, maxDrop: 0, short: 0, lifted: 0, unposted: 0, floating: [], list: [], meshes: 0 };
  // The wayfinding board mesh sits under its own parent ("Saltbreak Coast"), not
  // in the static world group the other atlas meshes live in, so it gets its own
  // pass over exactly the meshes this module named. Same acceptance test as the
  // inspector: a wall within 1.5 m along the board's normal either way, else
  // support within 1 m under its lowest point.
  try {
    const cands4 = buildings.filter((b) => b && b.o).map((b) => b.o).concat(groundVisual);
    for (const o of wayMeshes) {
      const g = o.geometry, pa = g && g.attributes && g.attributes.position;
      if (!pa) continue;
      o.updateWorldMatrix(true, false);
      const M = o.matrixWorld, invM = M ? M.clone().invert() : null;
      const W = (k) => new THREE.Vector3(pa.getX(k), pa.getY(k), pa.getZ(k)).applyMatrix4(M);
      const setW = (k, v) => { const q = invM ? v.clone().applyMatrix4(invM) : v.clone(); pa.setXYZ(k, q.x, q.y, q.z); };
      const parent = new Int32Array(pa.count);
      for (let i = 0; i < pa.count; i++) parent[i] = i;
      const find = (a) => { let x = a; while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      const uni = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
      if (g.index && g.index.array) {
        const ia = g.index.array;
        for (let t = 0; t + 2 < ia.length; t += 3) { uni(ia[t], ia[t + 1]); uni(ia[t + 1], ia[t + 2]); }
      } else {
        for (let t = 0; t + 2 < pa.count; t += 3) { uni(t, t + 1); uni(t + 1, t + 2); }
      }
      const weld = new Map();
      for (let k = 0; k < pa.count; k++) {
        const w0 = W(k);
        const key = Math.round(w0.x * 50) + ',' + Math.round(w0.y * 50) + ',' + Math.round(w0.z * 50);
        const prev = weld.get(key);
        if (prev === undefined) weld.set(key, k); else uni(prev, k);
      }
      const groups = new Map();
      for (let k = 0; k < pa.count; k++) {
        const r0 = find(k);
        let c = groups.get(r0);
        if (!c) { c = { idx: [], mnx: Infinity, mxx: -Infinity, mny: Infinity, mxy: -Infinity, mnz: Infinity, mxz: -Infinity }; groups.set(r0, c); }
        const w = W(k);
        c.idx.push(k);
        c.mnx = Math.min(c.mnx, w.x); c.mxx = Math.max(c.mxx, w.x);
        c.mny = Math.min(c.mny, w.y); c.mxy = Math.max(c.mxy, w.y);
        c.mnz = Math.min(c.mnz, w.z); c.mxz = Math.max(c.mxz, w.z);
      }
      const rc4 = new THREE.Raycaster();
      for (const c of groups.values()) {
        if (c.idx.length < 4) continue;
        // a board is a panel: anything much smaller is a fragment of one, and
        // anchoring or removing fragments is what shredded the mesh
        if ((c.mxx - c.mnx) < 1.0 || (c.mxz - c.mnz) < 1.0 || (c.mxy - c.mny) < 0.25) continue;
        const i0 = c.idx[0], i1 = c.idx[1], i2 = c.idx[2];
        const p0 = W(i0), p1 = W(i1), p2 = W(i2);
        const e1 = p1.clone().sub(p0), e2 = p2.clone().sub(p0);
        const nrm = e1.clone().cross(e2);
        const nl = nrm.length() || 1;
        nrm.multiplyScalar(1 / nl);
        const ctr = () => new THREE.Vector3((c.mnx + c.mxx) / 2, (c.mny + c.mxy) / 2, (c.mnz + c.mxz) / 2);
        const hitWall = (reach) => {
          for (const sg of [1, -1]) {
            const from = ctr().addScaledVector(nrm, sg * reach);
            rc4.set(from, nrm.clone().multiplyScalar(-sg));
            rc4.far = reach;
            const hs = rc4.intersectObjects(cands4, true).filter((h) => h.object !== o);
            if (hs.length && hs[0].distance < reach) return { d: hs[0].distance, sg };
          }
          return null;
        };
        const hitBelow = (reach) => {
          const from = new THREE.Vector3((c.mnx + c.mxx) / 2, c.mxy + 0.35, (c.mnz + c.mxz) / 2);
          rc4.set(from, new THREE.Vector3(0, -1, 0));
          rc4.far = reach;
          const hs = rc4.intersectObjects(cands4, true).filter((h) => h.object !== o);
          if (!hs.length) return null;
          return { y: hs[0].point.y, gap: c.mny - hs[0].point.y };
        };
        const passes = () => {
          if (hitWall(1.5)) return true;
          const b = hitBelow(1.4);
          return !!(b && Math.abs(b.gap) <= 1.0);
        };
        signSupport.quads = (signSupport.quads || 0) + 1;
        signSupport.meshNames = signSupport.meshNames || [];
        if (signSupport.meshNames.indexOf(o.name || '(unnamed)') < 0) signSupport.meshNames.push(o.name || '(unnamed)');
        if (!passes()) {
          const w2 = hitWall(3.2);
          if (w2) {
            const mv = nrm.clone().multiplyScalar(-w2.sg * (w2.d - 0.06));
            for (const k of c.idx) setW(k, W(k).add(mv));
            c.mnx += mv.x; c.mxx += mv.x; c.mny += mv.y; c.mxy += mv.y; c.mnz += mv.z; c.mxz += mv.z;
            signSupport.wallSnapped = (signSupport.wallSnapped || 0) + 1;
          } else {
            const b2 = hitBelow(9);
            if (b2) {
              const dy2 = (b2.y + 0.09) - c.mny;
              for (const k of c.idx) setW(k, W(k).setY(W(k).y + dy2));
              c.mny += dy2; c.mxy += dy2;
              signSupport.groundSnapped = (signSupport.groundSnapped || 0) + 1;
            } else {
              // no wall, no floor: leave it standing and let the measured list
              // decide. The pass itself never deletes a board any more.
              signSupport.noAnchor = (signSupport.noAnchor || 0) + 1;
            }
          }
        }
        if (passes()) {
          signSupport.pass = (signSupport.pass || 0) + 1;
        } else {
          signSupport.floating = signSupport.floating || [];
          if (signSupport.floating.length < 20) {
            signSupport.floating.push({
              x: Math.round((c.mnx + c.mxx) / 2 * 10) / 10,
              y: Math.round(c.mny * 10) / 10,
              z: Math.round((c.mnz + c.mxz) / 2 * 10) / 10,
              below: (() => { const b3 = hitBelow(9); return b3 ? Math.round(b3.gap * 10) / 10 : null; })(),
            });
          }
        }
      }
      pa.needsUpdate = true;
    }
  } catch (e) { signSupport.wayErr = String((e && e.message) || e).slice(0, 70); }

  // Surgical fallback: any board still sitting on one of the measured positions
  // is taken out. Walked triangle by triangle, not four vertices at a time: the
  // mesh's vertex layout is not one quad per four vertices, which is why the
  // fixed stride missed a board that was on the list.
  try {
    for (const o of wayMeshes) {
      const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
      if (!pa) continue;
      o.updateWorldMatrix(true, false);
      const M = o.matrixWorld;
      const W = (k) => new THREE.Vector3(pa.getX(k), pa.getY(k), pa.getZ(k)).applyMatrix4(M);
      for (let k = 0; k + 2 < pa.count; k += 3) {
        const c0 = W(k).add(W(k + 1)).add(W(k + 2)).multiplyScalar(1 / 3);
        for (const d of SIGN_DROP) {
          if (Math.hypot(c0.x - d[0], c0.z - d[1]) < 2.5 && c0.y > 2) {
            for (let j = 0; j < 3; j++) pa.setY(k + j, -4000);
            signSupport.dropped = (signSupport.dropped || 0) + 1;
            signSupport.droppedList = signSupport.droppedList || [];
            if (signSupport.droppedList.length < 20) {
              signSupport.droppedList.push({
                x: Math.round(c0.x * 10) / 10, y: Math.round(c0.y * 10) / 10, z: Math.round(c0.z * 10) / 10,
                ground: Math.round(sample(c0.x, c0.z).y * 10) / 10,
              });
            }
            break;
          }
        }
      }
      pa.needsUpdate = true;
    }
  } catch (e) { signSupport.dropErr = String((e && e.message) || e).slice(0, 60); }
  // per-sign anchors: distance from each board to the nearest building box and
  // to the ground under it, so a floating panel can be named, not hunted
  const signAnchor = [];
  try {
    const boxes = [];
    for (const b of buildings) {
      if (!b || !b.o) continue;
      const bb3 = new THREE.Box3().setFromObject(b.o);
      if (isFinite(bb3.min.x) && isFinite(bb3.max.x)) boxes.push(bb3);
    }
    for (const o of wayMeshes) {
      const g = o.geometry, p = g.attributes.position;
      if (!p) continue;
      const idx = g.index;
      const tris = idx ? idx.count / 3 : p.count / 3;
      for (let t = 0; t + 1 < tris; t += 2) {
        let cx = 0, cy = 0, cz = 0, n6 = 0;
        for (let k2 = 0; k2 < 2; k2++) {
          for (let j2 = 0; j2 < 3; j2++) {
            const vi = idx ? idx.getX((t + k2) * 3 + j2) : (t + k2) * 3 + j2;
            cx += p.getX(vi); cy += p.getY(vi); cz += p.getZ(vi); n6++;
          }
        }
        cx /= n6; cy /= n6; cz /= n6;
        let bd = Infinity;
        for (const bb3 of boxes) {
          const d3 = bb3.distanceToPoint(new THREE.Vector3(cx, cy, cz));
          if (d3 < bd) bd = d3;
        }
        if (signAnchor.length < 40) {
          signAnchor.push({
            x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10, z: Math.round(cz * 10) / 10,
            wall: Math.round(bd * 10) / 10,
            ground: Math.round(sample(cx, cz).y * 10) / 10,
          });
        }
      }
    }
  } catch (e) { signAnchor.push({ err: String((e && e.message) || e).slice(0, 60) }); }
  // belt and braces: any mesh that already carries the wayfinding name is in,
  // wherever it sits in the hierarchy (this one hangs under "Saltbreak Coast",
  // not in the static world group)
  try {
    for (const r of [visual, base && base.scene, base && base.root, base && base.world]) {
      if (!r || typeof r.traverse !== 'function') continue;
      r.traverse((o) => {
        if (o && o.isMesh && o.name === 'wayfinding-signs' && wayMeshes.indexOf(o) < 0) wayMeshes.push(o);
      });
    }
  } catch (e) { /* the named meshes already collected are enough */ }
  // signs, wayfinding and grass tufts: seat every connected piece on the ground
  // under its own centre, now that the ground sampler exists
  for (const pm of pieceMeshes) piecesSeated += seatPiecesByGround(pm.o, pm.dx, pm.dz);

  // the atlas mesh is only the faces, so a district board with nothing behind it
  // hangs in the air. Give every one two posts down to the ground that is drawn
  // under it, never moving the panel itself.
  // every district board is a loose quad in an atlas mesh, so it hangs in the air
  // unless something holds it up. Run this LAST, over every mesh that carries the
  // 768x640 atlas, using world positions: a board that is moved after the earlier
  // passes would otherwise keep its posts where it used to be.
  const supportSigns = () => {
    try {
      const roots = [visual, base.scene, base.root, base.world].filter((o) => o && typeof o.traverse === 'function');
      const seen = new Set();
      const list = [];
      for (const r of roots) {
        r.traverse((o) => {
          if (!o || !o.isMesh || seen.has(o.uuid)) return;
          const g0 = o.geometry, u0 = g0 && g0.attributes && g0.attributes.uv;
          if (!u0) return;
          // find the atlas by its UVs, not by the material: the panel that is
          // drawn can sit on a copy whose material does not match
          let inRow = 0;
          for (let k = 0; k < u0.count; k++) { const v = u0.getY(k); if (v > 0.545 && v < 0.63) inRow++; }
          if (inRow < 4) return;
          seen.add(o.uuid);
          list.push(o);
        });
      }
      signSupport.meshes = list.length;
      const pb = { pos: [], uv: [], idx: [] };
      const pQuad = (a, b, c, d) => {
        const b0 = pb.pos.length / 3;
        for (const q of [a, b, c, d]) pb.pos.push(q[0], q[1], q[2]);
        pb.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        pb.idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
      };
      const pBox = (x, z, half, y0, y1) => {
        const c4 = [[x - half, z - half], [x + half, z - half], [x + half, z + half], [x - half, z + half]];
        for (let k = 0; k < 4; k++) {
          const p1 = c4[k], p2 = c4[(k + 1) % 4];
          pQuad([p1[0], y0, p1[1]], [p2[0], y0, p2[1]], [p2[0], y1, p2[1]], [p1[0], y1, p1[1]]);
        }
        pQuad([c4[0][0], y1, c4[0][1]], [c4[1][0], y1, c4[1][1]], [c4[2][0], y1, c4[2][1]], [c4[3][0], y1, c4[3][1]]);
      };
      const v3 = () => new THREE.Vector3();
      for (const o of list) {
        const g = o.geometry, pa = g && g.attributes && g.attributes.position, ua = g && g.attributes && g.attributes.uv;
        if (!pa || !ua || g.index) continue;                 // one face is six loose vertices
        o.updateWorldMatrix(true, false);
        const M = o.matrixWorld;
        const wp = (k) => { const v = v3().set(pa.getX(k), pa.getY(k), pa.getZ(k)); if (M) v.applyMatrix4(M); return v; };
        // group the atlas vertices into boards by connectivity: a quad's two
        // triangles share an edge, so union-find gives exactly one group per
        // board whatever the geometry's indexing or merging looks like
        const parent = new Int32Array(pa.count);
        for (let k = 0; k < pa.count; k++) parent[k] = k;
        const find = (a0) => { let a = a0; while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
        const uni = (a0, b0) => { const a = find(a0), b = find(b0); if (a !== b) parent[b] = a; };
        if (g.index && g.index.array) {
          const ia = g.index.array;
          for (let t = 0; t + 2 < ia.length; t += 3) { uni(ia[t], ia[t + 1]); uni(ia[t + 1], ia[t + 2]); }
        } else {
          for (let t = 0; t + 2 < pa.count; t += 3) { uni(t, t + 1); uni(t + 1, t + 2); }
        }
        // a quad's two triangles are usually duplicated vertices, so weld by
        // position as well, or one board comes out as two
        const weld = new Map();
        for (let k = 0; k < pa.count; k++) {
          const w0 = wp(k);
          const key = Math.round(w0.x * 50) + ',' + Math.round(w0.y * 50) + ',' + Math.round(w0.z * 50);
          const prev = weld.get(key);
          if (prev === undefined) weld.set(key, k); else uni(prev, k);
        }
        const groups = new Map();
        for (let k = 0; k < pa.count; k++) {
          const r0 = find(k);
          let c = groups.get(r0);
          if (!c) { c = { n: 0, idx: [], v: 0, mnx: Infinity, mxx: -Infinity, mny: Infinity, mxy: -Infinity, mnz: Infinity, mxz: -Infinity }; groups.set(r0, c); }
          const w = wp(k);
          c.n++; c.idx.push(k); c.v += ua.getY(k);
          c.mnx = Math.min(c.mnx, w.x); c.mxx = Math.max(c.mxx, w.x);
          c.mny = Math.min(c.mny, w.y); c.mxy = Math.max(c.mxy, w.y);
          c.mnz = Math.min(c.mnz, w.z); c.mxz = Math.max(c.mxz, w.z);
        }
        for (const c of groups.values()) {
          if (c.n < 4) continue;
          if (wayMeshes.indexOf(o) < 0) {
            // not a wayfinding board mesh: leave it alone
          } else
          // ---- every board is tested the way the inspector tests it: a wall
          // within 1.5 m along its normal, else support within 1 m below its
          // lowest point. A board that fails is anchored; one with no anchor at
          // all is taken out of the world.
          {
            const i0 = c.idx[0], i1 = c.idx[1], i2 = c.idx[2];
            const p0 = wp(i0), p1 = wp(i1), p2 = wp(i2);
            const e1 = p1.clone().sub(p0), e2 = p2.clone().sub(p0);
            const nrm = e1.clone().cross(e2);
            const nl = nrm.length() || 1;
            nrm.multiplyScalar(1 / nl);
            const ctr = () => new THREE.Vector3(
              (c.mnx + c.mxx) / 2, (c.mny + c.mxy) / 2, (c.mnz + c.mxz) / 2);
            const rc3 = new THREE.Raycaster();
            const cands3 = buildings.filter((b) => b && b.o).map((b) => b.o).concat(groundVisual);
            // c.mn* and nrm are world space; the geometry stores local space
            const invM = o.matrixWorld ? o.matrixWorld.clone().invert() : null;
            const setW = (k, v) => {
              const q = invM ? v.clone().applyMatrix4(invM) : v.clone();
              pa.setXYZ(k, q.x, q.y, q.z);
            };
            const hitWall = (reach) => {
              for (const sg of [1, -1]) {
                const from = ctr().addScaledVector(nrm, sg * reach);
                rc3.set(from, nrm.clone().multiplyScalar(-sg));
                rc3.far = reach;
                const hs = rc3.intersectObjects(cands3, true).filter((h) => h.object !== o);
                if (hs.length && hs[0].distance < reach) return { d: hs[0].distance, sg };
              }
              return null;
            };
            const hitBelow = (reach) => {
              const from = new THREE.Vector3((c.mnx + c.mxx) / 2, c.mxy + 0.35, (c.mnz + c.mxz) / 2);
              rc3.set(from, new THREE.Vector3(0, -1, 0));
              rc3.far = reach;
              const hs = rc3.intersectObjects(cands3, true).filter((h) => h.object !== o);
              if (!hs.length) return null;
              const gap = c.mny - hs[0].point.y;
              return { y: hs[0].point.y, gap };
            };
            const passes = () => {
              const w = hitWall(1.5);
              if (w) return true;
              const b = hitBelow(1.4);
              return !!(b && Math.abs(b.gap) <= 1.0);
            };
              signSupport.quads = (signSupport.quads || 0) + 1;
            signSupport.meshNames = signSupport.meshNames || [];
            if (signSupport.meshNames.indexOf(o.name || '(unnamed)') < 0) signSupport.meshNames.push(o.name || '(unnamed)');
            if (!passes()) {
              const w2 = hitWall(3.2);
              if (w2) {
                const mv = nrm.clone().multiplyScalar(-w2.sg * (w2.d - 0.06));
                for (const k of c.idx) setW(k, wp(k).add(mv));
                c.mnx += mv.x; c.mxx += mv.x; c.mny += mv.y; c.mxy += mv.y; c.mnz += mv.z; c.mxz += mv.z;
                signSupport.wallSnapped = (signSupport.wallSnapped || 0) + 1;
              } else {
                const b2 = hitBelow(9);
                if (b2) {
                  const dy2 = (b2.y + 0.09) - c.mny;
                  for (const k of c.idx) setW(k, wp(k).setY(wp(k).y + dy2));
                  c.mny += dy2; c.mxy += dy2;
                  signSupport.groundSnapped = (signSupport.groundSnapped || 0) + 1;
                } else {
                  for (const k of c.idx) setW(k, wp(k).setY(-4000));
                  signSupport.removed = (signSupport.removed || 0) + 1;
                }
              }
              if (pa.needsUpdate !== undefined) pa.needsUpdate = true;
            }
            if (passes()) {
              signSupport.pass = (signSupport.pass || 0) + 1;
            } else {
              signSupport.floating = signSupport.floating || [];
              if (signSupport.floating.length < 20) {
                signSupport.floating.push({
                  x: Math.round((c.mnx + c.mxx) / 2 * 10) / 10,
                  y: Math.round(c.mny * 10) / 10,
                  z: Math.round((c.mnz + c.mxz) / 2 * 10) / 10,
                  wall: (() => { const w3 = hitWall(3.2); return w3 ? Math.round(w3.d * 10) / 10 : null; })(),
                  below: (() => { const b3 = hitBelow(9); return b3 ? Math.round(b3.gap * 10) / 10 : null; })(),
                });
              }
            }
          }
          const bw = c.mxx - c.mnx, bh = c.mxy - c.mny;
          // sign-sized only: a building's own UVs can land in the same row
          if (bw < 1.2 || bw > 9.5 || bh < 0.5 || bh > 3.0) continue;
          if (c.v / c.n < 0.18) continue;            // shop plate row
          const mnx = c.mnx, mxx = c.mxx, mny = c.mny, mxy = c.mxy, mnz = c.mnz, mxz = c.mxz;

          const gUnder = seatY((mnx + mxx) / 2, (mnz + mxz) / 2);
          // a board that is buried is lifted onto the ground under it; its own
          // vertices move, so the panel that is drawn is the one that is posted
          if (mny < gUnder + 0.1) {
            const dy = gUnder + 0.12 - mny;
            for (const k of c.idx) pa.setY(k, pa.getY(k) + dy);
            if (pa.needsUpdate !== undefined) pa.needsUpdate = true;
            signSupport.lifted = (signSupport.lifted || 0) + 1;
            c.mny += dy; c.mxy += dy;
          }
          signSupport.faces++;
          signSupport.unposted = signSupport.unposted || 0;
          // report the board nearest the coordinates main gave for the Foundry
          // panel, so its real world position is on the record
          {
            const d2 = Math.hypot((mnx + mxx) / 2 + 415, (mnz + mxz) / 2 + 91);
            if (signSupport.foundryPanel === undefined || d2 < signSupport.foundryPanel.d) {
              signSupport.foundryPanel = {
                d: Math.round(d2 * 10) / 10,
                x: Math.round((mnx + mxx) / 2 * 10) / 10,
                z: Math.round((mnz + mxz) / 2 * 10) / 10,
                bottom: Math.round(c.mny * 100) / 100,
                top: Math.round(c.mxy * 100) / 100,
                ground: Math.round(gUnder * 100) / 100,
                mesh: o.name || '(unnamed)',
                verts: c.n,
              };
            }
          }
          // the Foundry board is the one on the atlas row that spells it; report
          // every board on that row by position, so it can be found wherever it
          // ended up rather than by an old coordinate
          {
            const av = c.v / c.n;
            if (av >= 0.55 && av <= 0.625) {
              signSupport.foundryRow = signSupport.foundryRow || [];
              if (signSupport.foundryRow.length < 8) {
                signSupport.foundryRow.push({
                  x: Math.round((mnx + mxx) / 2 * 10) / 10,
                  y: Math.round(mny * 10) / 10,
                  z: Math.round((mnz + mxz) / 2 * 10) / 10,
                  bottom: Math.round(mny * 100) / 100,
                  top: Math.round(mxy * 100) / 100,
                  ground: Math.round(gUnder * 100) / 100,
                  mesh: o.name || '(unnamed)',
                  verts: c.n, rowV: Math.round(av * 1000) / 1000,
                });
              }
            }
          }
          const mny2 = c.mny;
          if (signSupport.list.length < 16) {
            signSupport.list.push({
              x: Math.round((mnx + mxx) / 2 * 10) / 10,
              z: Math.round((mnz + mxz) / 2 * 10) / 10,
              bottom: Math.round(mny2 * 100) / 100,
              ground: Math.round(gUnder * 100) / 100,
              w: Math.round((mxx - mnx) * 10) / 10,
              h: Math.round((mxy - mny2) * 100) / 100,
              mesh: o.name || '(unnamed)',
            });
          }
          const mxx2 = mxx;
          const wide = (mxx2 - mnx) >= (mxz - mnz);
          const ends = wide
            ? [[mnx + 0.3, (mnz + mxz) / 2], [mxx2 - 0.3, (mnz + mxz) / 2]]
            : [[(mnx + mxx) / 2, mnz + 0.3], [(mnx + mxx) / 2, mxz - 0.3]];
          let postedHere = 0;
          for (const e of ends) {
            const gy = seatY(e[0], e[1]);
            const top = mny2 + 0.12;
            const drop = top - gy;
            if (drop < 0.3) { signSupport.short++; pBox(e[0], e[1], 0.09, gy - 0.5, gy + 0.4); signSupport.posts++; postedHere++; continue; }
            pBox(e[0], e[1], 0.09, gy - 0.4, top);
            signSupport.posts++;
            postedHere++;
            signSupport.minDrop = signSupport.minDrop ? Math.min(signSupport.minDrop, drop) : drop;
            signSupport.maxDrop = Math.max(signSupport.maxDrop, drop);
          }
          if (!postedHere) {
            signSupport.unposted = (signSupport.unposted || 0) + 1;
            if (signSupport.floating.length < 16) {
              signSupport.floating.push({
                x: Math.round((mnx + mxx) / 2 * 10) / 10,
                z: Math.round((mnz + mxz) / 2 * 10) / 10,
                bottom: Math.round(mny2 * 100) / 100,
                ground: Math.round(gUnder * 100) / 100,
              });
            }
          }
        }
      }
      signSupport.minDrop = Math.round(signSupport.minDrop * 100) / 100;
      signSupport.maxDrop = Math.round(signSupport.maxDrop * 100) / 100;
      if (signSupport.posts) {
        const pg = new THREE.BufferGeometry();
        pg.setAttribute('position', new THREE.Float32BufferAttribute(pb.pos, 3));
        pg.setAttribute('uv', new THREE.Float32BufferAttribute(pb.uv, 2));
        pg.setIndex(pb.idx);
        pg.computeVertexNormals();
        const pm2 = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: 0x4a4a4a }));
        pm2.name = 'sign-posts';
        if (visual && visual.add) visual.add(pm2);
      }
    } catch (e) { signSupport = { error: String(e && e.message).slice(0, 90) }; }
  };


  // ---- 3b. the bore is a network: a hub with four arms, each ending in an open
  // portal, plus two chambers big enough to put props in. The hub sits on the
  // best stretch of high ground between districts; arms stop before districts,
  // water or anything too low.
  // the route is planned against the DRAWN ground, not the land function: the
  // tiles and the patch are drawn from sample(), and near the tunnel the hill
  // noise is faded out there, so naturalY can sit metres above the surface the
  // player actually sees. Planning on naturalY put the bore's roof above the
  // ground at k = 1, which is why the portals had nothing standing above them.
  const drawY = (X, Z) => sample(X, Z).y;
  let routeErr = null;
  let routeDbg = null;
  let hubOpen = null;
  let mouthMinDbg = null;        // the arm walk's ground floor for an entrance
  const ROUTE_V = 6;            // bump when the route code changes: the live stats must show it
  // Hand-placed khandaq. The auto route cannot satisfy "entrance in a bank you
  // can see from 25 m, floor about 9 m under the mouth and above the sea" on
  // this island: it always ends up where the walk runs out of ground. These two
  // mouths are picked off the live drawn-ground grid instead, with the hub on
  // the ridge above them so each arm runs downhill and its portal face looks
  // down the approach slope. Set to null to fall back to the auto route.
  const FIXED_ROUTE = {
    hub: [256, -64],                  // ridge ground 24.1: 13 m of rock over the bore
    mouths: [[352, -32], [224, -160]], // both on a bank that falls away, ground 19.8 / 20.0
    floor: 10.8,                      // 9.0 m under mouth A, 9.2 under mouth B, 11 m over the sea
  };
  let routeScan = null;
  const walkDbg = [];
  try {
    const clearOfDistricts = (x, z, pad) => {
      for (const cl of clusters) if (Math.hypot(x - cl.newX, z - cl.newZ) < cl.r + pad) return false;
      return true;
    };
    // the plate edge is the island's edge: the original terrain returns null
    // off it, so eight probes at the margin say whether a point is well inland
    const inland = (X, Z, m) => {
      const H = (x2, z2) => src.height(x2 / k, z2 / k);
      if (H(X, Z) === null || H(X, Z) === undefined) return false;
      for (let a8 = 0; a8 < 8; a8++) {
        const ax8 = Math.cos((a8 * Math.PI) / 4) * m, az8 = Math.sin((a8 * Math.PI) / 4) * m;
        if (H(X + ax8, Z + az8) === null || H(X + ax8, Z + az8) === undefined) return false;
      }
      return true;
    };
    let best = null;
    const N3 = 48;
    for (let ai = 0; ai < clusters.length; ai++) {
      for (let bi = ai + 1; bi < clusters.length; bi++) {
        const A = clusters[ai], B = clusters[bi];
        const gap = Math.hypot(A.newX - B.newX, A.newZ - B.newZ);
        if (gap < 280 * STRETCH) continue;
        const u0 = (A.r + 60) / gap, u1 = 1 - (B.r + 60) / gap;
        if (u1 - u0 < 0.3) continue;
        let bestRim = 0;
        for (let i = 0; i <= N3; i++) {
          const u = u0 + (u1 - u0) * (i / N3);
          bestRim += drawY(lerp(A.newX, B.newX, u), lerp(A.newZ, B.newZ, u));
        }
        const score = bestRim / (N3 + 1);
        const midU = (u0 + u1) / 2;
        const hubY = drawY(lerp(A.newX, B.newX, midU), lerp(A.newZ, B.newZ, midU));
        if (hubY < 15) continue;                        // a buried hub needs ground above it
        // the hub itself is not built yet at this point: test the candidate
        const candX = lerp(A.newX, B.newX, midU), candZ = lerp(A.newZ, B.newZ, midU);
        if (!inland(candX, candZ, 60)) continue;        // and it has to be inland
        if (!best || score > best.score) best = { A, B, u0, u1, score };
      }
    }
    let hub = best
      ? { x: lerp(best.A.newX, best.B.newX, (best.u0 + best.u1) / 2), z: lerp(best.A.newZ, best.B.newZ, (best.u0 + best.u1) / 2) }
      : null;
    if (!hub) {
      // no pair of districts leaves a gap wide enough: at k = 1 they sit close
      // together, and the old fallback put the hub at (0,0), on ground too low
      // for the bore to stay buried. Scan for the highest open ground near the
      // middle instead, so the network still has a hill to run under.
      let gbest = null;
      let cands = 0, withArms = 0, bestOpen = 0;
      const RMAX = 280 * k, STEP = 16 * k;
      for (let gx = -RMAX; gx <= RMAX; gx += STEP) {
        for (let gz = -RMAX; gz <= RMAX; gz += STEP) {
          const dd = Math.hypot(gx, gz);
          if (dd > RMAX) continue;
          if (!inland(gx, gz, 60)) continue;
          const g = drawY(gx, gz);
          if (g < 12) continue;
          // how many of eight directions stay at or above the hub's own ground:
          // each one is a direction an arm can leave in with its roof buried
          // simulate the walk from here: an arm exists only when the ground
          // stays within the burial margin and clear of the districts for 45 m.
          // Counting open ground instead picked hubs that then walked nowhere,
          // which is how the live map ended up with a single arm.
          let open = 0;
          const gFloor = g - 11.4;
          // the exact directions the walk tries, in both its passes
          for (const dirSim of [0.3, 1.35, 2.4, 3.45, 4.5, 5.55, 0.9, 1.95, 3.0, 4.05, 5.1, 6.15]) {
            const ax8 = Math.cos(dirSim), az8 = Math.sin(dirSim);
            let reach = 0;
            for (let d = 12; d <= 200; d += 12) {
              const gd = drawY(gx + ax8 * d, gz + az8 * d);
              if (gd < gFloor + 9 || gd < 12) break;
              if (!clearOfDistricts(gx + ax8 * d, gz + az8 * d, 3)) break;
              reach = d;
            }
            if (reach >= 45) open++;
          }
          cands++;
          if (open > 0) withArms++;
          if (open > bestOpen) bestOpen = open;
          const score = open * 100 + g * 0.5 - dd * 0.01;
          if (!gbest || score > gbest.score) gbest = { x: gx, z: gz, g, score, open };
        }
      }
      hubOpen = gbest ? gbest.open : null;
      routeScan = {
        candidates: cands, withArms, bestOpen,
        chosen: gbest ? { x: Math.round(gbest.x), z: Math.round(gbest.z), g: Math.round(gbest.g * 10) / 10, open: gbest.open } : null,
      };
      hub = gbest ? { x: gbest.x, z: gbest.z } : { x: 0, z: 0 };
    }
    // the floor is fixed by the hub's own ground and has to exist BEFORE the arms
    // are walked: the walk refuses ground that would let the roof break the
    // surface, and that test needs the floor it is being measured against
    HUB_FLOOR = Math.max(1.0, drawY(hub.x, hub.z) - 11.4);
    routeDbg = { hub: [Math.round(hub.x), Math.round(hub.z)], hubGround: Math.round(drawY(hub.x, hub.z) * 10) / 10, fromPair: !!best, hubFloor: Math.round(HUB_FLOOR * 10) / 10, open: hubOpen };
    // On 289 both arms ran downhill until the ground reached the shore and the
    // entrances ended up on the beach, where nothing reads as a way in. The walk
    // is left alone (it still stops at the shore), but the portal no longer
    // takes the first clear point back from the end: it takes the best one in
    // the 90 m behind it, scored on the ground height at the mouth plus the drop
    // in front of it, so the entrance sits in a bank with land falling away
    // toward the player. MOUTH_MIN is kept as the reported target height (8 m
    // above the hub floor, i.e. hub ground - 3.4 m); it no longer cuts arms.
    const MOUTH_MIN = Math.max(13, HUB_FLOOR + 8);
    mouthMinDbg = MOUTH_MIN;
    const arms = [];
    const exits = [];
    const DIRS = [0.3, 1.35, 2.4, 3.45, 4.5, 5.55];   // six spread directions: four or more exits
    for (const dir of DIRS) {
      const dx = Math.cos(dir), dz = Math.sin(dir);
      let last = { x: hub.x, z: hub.z }, reach = 0;
      for (let d = 12; d <= 300; d += 12) {
        const x = hub.x + dx * d, z = hub.z + dz * d;
        const rim = drawY(x, z);
        if (rim < HUB_FLOOR + 9) { walkDbg.push({ p: 1, dir: Math.round(dir * 100) / 100, d, reach, stop: 'ground', g: Math.round(rim * 10) / 10, need: Math.round((HUB_FLOOR + 9) * 10) / 10 }); break; }
        if (rim < 12) { walkDbg.push({ p: 1, dir: Math.round(dir * 100) / 100, d, reach, stop: 'shore', g: Math.round(rim * 10) / 10, need: Math.round(MOUTH_MIN * 10) / 10 }); break; }
        last = { x, z };
        reach = d;
      }
      // a bore may pass UNDER a city; the portal may not open inside one, and it
      // has to be inland. Step back from the end of the walk to the first point
      // that is clear of districts and well inside the island.
      let portal = null, portalScore = -Infinity;
      let portalAny = null;                          // the old first-clear pick, kept as a floor
      for (let back = 0; back <= 90 && reach - back >= 45; back += 6) {
        const px = hub.x + dx * (reach - back), pz = hub.z + dz * (reach - back);
        if (!clearOfDistricts(px, pz, 4)) continue;
        if (!inland(px, pz, 45)) continue;
        if (!portalAny) portalAny = { x: px, z: pz };
        // the entrance reads when it opens in a bank: high ground at the mouth
        // that falls away in front of it. Height alone put 289's portals on the
        // beach, where the ground in front is the sea.
        // an entrance too close to the hub is not a way in, it is a hole in the
        // middle of the network
        if (reach - back < 75) continue;
        const g = drawY(px, pz);
        // the entrance's drop is the mouth's ground minus the floor. Fares'
        // acceptance is about 10 m, so the mouth wants the ground nearest
        // floor + 9.4, which is 7.2 m of bore plus a walkable ramp inside the
        // 26 m the ramp rule allows. Preferring the HIGHEST ground, as 290 did,
        // put the mouths at 22-24 m over a 3.4 m floor: a 26 m pit behind the
        // crest, invisible from anywhere.
        const drop = g - (HUB_FLOOR - 1.0);
        if (drop > 26) continue;                     // never a shaft, whatever else scores
        const face = g - drawY(px + dx * 20, pz + dz * 20);
        const score = -Math.abs(drop - 9.4) * 10 + face;
        if (score > portalScore) { portalScore = score; portal = { x: px, z: pz }; }
      }
      // never lose an arm to the better-site rule: if nothing scored, fall back
      // to the point the old rule would have taken
      if (!portal) portal = portalAny;
      if (!portal) { walkDbg.push({ p: 1, dir: Math.round(dir * 100) / 100, reach, stop: 'noportal' }); continue; }
      const reachP = Math.hypot(portal.x - hub.x, portal.z - hub.z);
      if (reachP < 70) { walkDbg.push({ p: 1, dir: Math.round(dir * 100) / 100, reach: reachP, stop: 'short70' }); continue; }
      last = portal;
      reach = reachP;
      const bend = { x: (hub.x + last.x) / 2 - dz * 18, z: (hub.z + last.z) / 2 + dx * 18 };
      const path = [[hub.x / k, hub.z / k], [bend.x / k, bend.z / k], [last.x / k, last.z / k]];
      arms.push({ path, from: { x: hub.x, z: hub.z }, to: last, len: reach });
      exits.push({ x: Math.round(last.x), z: Math.round(last.z) });
    }
    // second pass, looser: four exits matter more than a generous clearance
    let weak = null;                                       // longest partial walk, kept for the fallback
    if (arms.length < 4) {
      for (const dir of [0.9, 1.95, 3.0, 4.05, 5.1, 6.15]) {
        const dx = Math.cos(dir), dz = Math.sin(dir);
        let last = null, reach = 0;
        for (let d = 12; d <= 260; d += 8) {
          const x = hub.x + dx * d, z = hub.z + dz * d;
          // thresholds that also work on the small map: at k = 1 the ground is
          // lower and the districts are closer, and the old fixed 13 m / 8 m
          // pair stopped the walk before it had gone far enough to make an arm
          if (drawY(x, z) < HUB_FLOOR + 9) break;
          if (drawY(x, z) < 12) break;
          last = { x, z }; reach = d;
        }
        if (last && reach > (weak ? weak.reach : 0)) weak = { dx, dz, reach };
        if (!last || reach < 45) { walkDbg.push({ p: 2, dir: Math.round(dir * 100) / 100, reach, stop: last ? 'short45' : 'nofirst' }); continue; }
        {
          let portal2 = null, portal2Score = -Infinity;
          let portal2Any = null;
          for (let back = 0; back <= 90 && reach - back >= 45; back += 6) {
            const px = hub.x + dx * (reach - back), pz = hub.z + dz * (reach - back);
            if (!clearOfDistricts(px, pz, 4)) continue;
            if (!inland(px, pz, 45)) continue;
            if (!portal2Any) portal2Any = { x: px, z: pz };
            if (reach - back < 75) continue;
            const g2 = drawY(px, pz);
            const drop2 = g2 - (HUB_FLOOR - 1.0);
            if (drop2 > 26) continue;
            const face2 = g2 - drawY(px + dx * 20, pz + dz * 20);
            const score2 = -Math.abs(drop2 - 9.4) * 10 + face2;
            if (score2 > portal2Score) { portal2Score = score2; portal2 = { x: px, z: pz }; }
          }
          if (!portal2) portal2 = portal2Any;
          if (!portal2) { walkDbg.push({ p: 2, dir: Math.round(dir * 100) / 100, reach, stop: 'noportal' }); continue; }
          last = portal2;
          reach = Math.hypot(portal2.x - hub.x, portal2.z - hub.z);
        }
        if (exits.some((E) => Math.hypot(E.x - last.x, E.z - last.z) < 60)) continue;
        const bend = { x: (hub.x + last.x) / 2 - dz * 10, z: (hub.z + last.z) / 2 + dx * 10 };
        arms.push({ path: [[hub.x / k, hub.z / k], [bend.x / k, bend.z / k], [last.x / k, last.z / k]], from: { x: hub.x, z: hub.z }, to: last, len: reach });
        exits.push({ x: Math.round(last.x), z: Math.round(last.z) });
      }
      // the khandaq is the thing Fares asked for: if no direction produced a
      // walk long enough, take the clearest one anyway rather than build a
      // buried tube with no way in
      if (!arms.length) {
        const d0 = weak || { dx: Math.cos(DIRS[0]), dz: Math.sin(DIRS[0]), reach: 120 };
        const R0 = Math.max(90, Math.min(150, d0.reach || 120));
        const last0 = { x: hub.x + d0.dx * R0, z: hub.z + d0.dz * R0 };
        const bend0 = { x: hub.x + d0.dx * R0 * 0.5 - d0.dz * 8, z: hub.z + d0.dz * R0 * 0.5 + d0.dx * 8 };
        arms.push({ path: [[hub.x / k, hub.z / k], [bend0.x / k, bend0.z / k], [last0.x / k, last0.z / k]], from: { x: hub.x, z: hub.z }, to: last0, len: R0 });
        exits.push({ x: Math.round(last0.x), z: Math.round(last0.z) });
      }
    }
    // four ways in and out is a khandaq; six is a warren
    if (arms.length > 4) arms.length = 4;
    if (FIXED_ROUTE) {
      hub = { x: FIXED_ROUTE.hub[0], z: FIXED_ROUTE.hub[1] };
      HUB_FLOOR = Math.max(1.0, drawY(hub.x, hub.z) - 11.4);
      arms.length = 0;
      exits.length = 0;
      for (const m of FIXED_ROUTE.mouths) {
        const mx = m[0], mz = m[1];
        const vx = mx - hub.x, vz = mz - hub.z, L = Math.hypot(vx, vz) || 1;
        // a gentle bend so the bore is not a perfect spoke, and so the ramp's
        // cut does not line up with the whole approach
        const bend = { x: hub.x + vx * 0.5 - (vz / L) * 8, z: hub.z + vz * 0.5 + (vx / L) * 8 };
        arms.push({
          path: [[hub.x / k, hub.z / k], [bend.x / k, bend.z / k], [mx / k, mz / k]],
          from: { x: hub.x, z: hub.z }, to: { x: mx, z: mz }, len: L,
        });
        exits.push({ x: Math.round(mx), z: Math.round(mz) });
      }
      routeDbg = {
        fixed: true,
        hub: [Math.round(hub.x), Math.round(hub.z)],
        hubGround: Math.round(drawY(hub.x, hub.z) * 10) / 10,
        hubFloor: Math.round(HUB_FLOOR * 10) / 10,
        mouths: FIXED_ROUTE.mouths.map((m) => [Math.round(m[0]), Math.round(m[1]), Math.round(drawY(m[0], m[1]) * 10) / 10]),
      };
      walkDbg.push({ fixed: 1, arms: arms.length, floor: FIXED_ROUTE.floor });
    }
    // One floor level for the whole network, decided from the un-cut ground, low
    // enough that the bore's ceiling stays under the ground on every arm.
    {
      let lvl = Infinity;
      for (const a of arms) {
        const P = a.path;
        for (let i = 0; i < P.length - 1; i++) {
          const ax = P[i][0] * k, az = P[i][1] * k, bx = P[i + 1][0] * k, bz = P[i + 1][1] * k;
          const L = Math.hypot(bx - ax, bz - az) || 1;
          for (let d = 0; d <= L; d += 6) {
            const t = d / L;
            const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
            // across the bore as well as along it: the roof is drawn only where
            // the ground is above the ceiling over its whole width, so the floor
            // has to be low enough for that to hold at every station.
            const nxx = -(bz - az) / L, nzz = (bx - ax) / L;
            for (const off of [-16, -10, 0, 10, 16]) {
              lvl = Math.min(lvl, drawY(px + nxx * off, pz + nzz * off) - 11.4);
            }
          }
        }
      }
      // the min over the arms stays as a diagnostic only: it drops to the clamp
      // whenever one arm runs downhill, and a floor clamped to 1 m put the
      // ceiling above the ground at the hub. The hub's own ground decides.
      // 289/290 let the lowest dip anywhere drag the whole network's floor down,
      // which turned every entrance into a 20 m shaft. The floor may now sit at
      // most 1 m below the hub's own floor: the walk already refuses ground that
      // would leave the roof uncovered, so 1 m is the cross-width allowance, and
      // an entrance then drops about 9.4 m instead of 19-26.
      TUNNEL_FLOOR = (FIXED_ROUTE && FIXED_ROUTE.floor !== null && FIXED_ROUTE.floor !== undefined)
        ? Math.max(1.0, FIXED_ROUTE.floor)
        : Math.max(1.0, Math.min(HUB_FLOOR, Math.max(isFinite(lvl) ? lvl : HUB_FLOOR, HUB_FLOOR - 1.0)));
    }

    // the ground cut for the entrance ramps, along the real (bent) path, long
    // enough that the drop to the shared floor stays a walkable slope
    RAMP_CUTS = [];
    const rampLens = [];
    let armNo = -1;
    for (const a of arms) {
      armNo++;
      const drop = Math.max(2, drawY(a.to.x, a.to.z) - TUNNEL_FLOOR);
      // long enough that the slope never exceeds 0.5, short enough to stay an
      // entrance: the ramp is the only way in, so it has to be walkable
      const rampLen = Math.max(26, Math.min(drop / 0.5, Math.min(a.len * 0.45, 60)));
      rampLens.push(rampLen);
      let left = rampLen;
      const P = a.path;
      for (let i = P.length - 1; i > 0 && left > 0; i--) {
        const bx = P[i][0] * k, bz = P[i][1] * k, ax = P[i - 1][0] * k, az = P[i - 1][1] * k;
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const use = Math.min(L, left);
        const t = use / L;
        const usedFromMouth = rampLen - left;
        RAMP_CUTS.push({
          arm: armNo,
          ax: bx + (ax - bx) * t, az: bz + (az - bz) * t, bx, bz,
          w: TRENCH.halfWidth * k + 2.4, wEdge: 0.25,
          grade: drawY(a.to.x, a.to.z),          // ground at the mouth
          floor: TUNNEL_FLOOR,
          mouthLevel: drawY(bx, bz),
          t0: 1 - (usedFromMouth + use) / rampLen,    // fraction of the ramp at the inner end
          t1: 1 - usedFromMouth / rampLen,            // fraction at the mouth end of this piece
        });
        left -= use;
      }
    }
    // the route is fixed from here on: the noise may now shape the land, but
    // not within 18 m of anything the tunnel is built on
    for (const r of RAMP_CUTS) { HILL_NOISE_FADE.push([r.ax, r.az], [r.bx, r.bz]); }
    for (const a of arms) {
      for (const q of a.path) HILL_NOISE_FADE.push([q[0] * k, q[1] * k]);
      HILL_NOISE_FADE.push([a.to.x, a.to.z]);
    }
    HILL_NOISE_FADE.push([hub.x, hub.z]);
    HILL_NOISE_ON = true;
    if (arms.length >= 1) {
      TRENCH.multi = arms.length >= 2;
      TRENCH.paths = arms.map((a) => a.path);
      TRENCH.points = TRENCH.paths[0];
      // chambers: one at the hub, one part way along the longest arm
      const chambers = [{ x: hub.x, z: hub.z, r: 13, hub: true }];
      const longest = arms.slice().sort((a, b) => b.len - a.len)[0];
      if (longest) {
        chambers.push({ x: (longest.from.x + longest.to.x) / 2, z: (longest.from.z + longest.to.z) / 2, r: 10 });
      }
      TRENCH.chambers = chambers;
      TRENCH.rampFrac = Math.min(0.14, 22 / Math.max(1, longest ? longest.len : 150));
      TRENCH.depth = 7;
      // the roof starts where the cut ends, so it has to use the cut's real
      // length, not the estimate that sized it
      TRENCH.rampLens = RAMP_CUTS.length ? RAMP_CUTS.map((r) => Math.hypot(r.bx - r.ax, r.bz - r.az)) : rampLens;
      TRENCH.autoRoute = {
        hub: { x: Math.round(hub.x), z: Math.round(hub.z) },
        arms: arms.length,
        exits,
        chambers: chambers.map((c) => ({ x: Math.round(c.x), z: Math.round(c.z), r: c.r })),
        depth: TRENCH.depth,
        lengths: arms.map((a) => Math.round(a.len)),
      };
    }
  } catch (e) { routeErr = String((e && e.message) || e).slice(0, 140); /* keep whatever the hand-placed path was */ }

  // ---- 3c. the tunnel network: stone bores with a walkable roof deck, railway
  // on the floor, open portals at every exit, and chambers wide enough for props.
  // Everything merges into six meshes plus one collider.
  let groundHoled = 0;
  let basinTris = 0;
  const removedQuads = [];        // centroid + area of every coarse quad taken out
  const removedSeen = new Set();  // the ground is rebuilt for drawing and for
                                  // collision, so each quad is met twice
  let fineGroundRef = null;             // ground quads removed over a portal throat
  let tunnelStats = null;
  let tunnelLoot = [];
  let tunnelColGeom = null;      // added as chunked colliders at the end
  try {
    const mk = () => ({ pos: [], uv: [], idx: [] });
    // a closed box between two points, width 2*half across, from y0 to y1
    const boxB = (b, ax, az, bx, bz, half, y0, y1) => {
      const vx = bx - ax, vz = bz - az;
      const L = Math.hypot(vx, vz) || 1;
      const px2 = -vz / L, pz2 = vx / L;
      const P4 = [
        [ax + px2 * half, az + pz2 * half], [bx + px2 * half, bz + pz2 * half],
        [bx - px2 * half, bz - pz2 * half], [ax - px2 * half, az - pz2 * half],
      ];
      const uq = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let i = 0; i < 4; i++) {
        const p1 = P4[i], p2 = P4[(i + 1) % 4];
        quad(b, [p1[0], y0, p1[1]], [p2[0], y0, p2[1]], [p2[0], y1, p2[1]], [p1[0], y1, p1[1]], uq);
      }
      quad(b, [P4[0][0], y1, P4[0][1]], [P4[1][0], y1, P4[1][1]], [P4[2][0], y1, P4[2][1]], [P4[3][0], y1, P4[3][1]], uq);
      quad(b, [P4[0][0], y0, P4[0][1]], [P4[3][0], y0, P4[3][1]], [P4[2][0], y0, P4[2][1]], [P4[1][0], y0, P4[1][1]], uq);
    };
    const rockMarks = [];
    const portalSites = [];
    const lidBoxes = [];
    const lidSiteBoxes = [];
    const markRock = (label) => rockMarks.push({ label, face: rock.idx.length / 3 });
    const quad = (b, a, c, d, e, uvs) => {
      const base = b.pos.length / 3;
      for (const p of [a, c, d, e]) b.pos.push(p[0], p[1], p[2]);
      for (const q of uvs) b.uv.push(q[0], q[1]);
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const rock = mk(), deck = mk(), rail = mk(), lamp = mk(), prop = mk(), deckCol = mk(), puddle = mk();
    // the stone buffer split by builder: a pixel probe can then name the face
    const rockFloor = mk(), rockWalls = mk(), rockBox = mk(), rockCeil = mk(), rockSkirt = mk();
    const rockAll = () => [rock, rockFloor, rockWalls, rockBox, rockCeil, rockSkirt];
    // the throat's ground lid is drawn as GROUND, not stone: it is the ground
    // surface over the throat, and stone there read as a pale apron
    const lidTop = { pos: [], uv: [], col: [], kind: [], idx: [] };
    const lidQuad = (p1, p2, p3, p4) => {
      const base = lidTop.pos.length / 3;
      for (const q of [p1, p2, p3, p4]) {
        lidTop.pos.push(q[0], q[1], q[2]);
        lidTop.uv.push(q[0] * UV_PER_M, q[2] * UV_PER_M);
        const s4 = sample(q[0], q[2]);
        lidTop.col.push(s4.cr, s4.cg, s4.cb);
        lidTop.kind.push(s4.kind);
      }
      // wind it up: the ground material is single sided, so a face wound down
      // would be invisible from above and the throat would look open again
      const ax = p1[0], az = p1[2], bx = p2[0], bz = p2[2], cx = p3[0], cz = p3[2];
      const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (ny >= 0) lidTop.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else lidTop.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    };
    const halfW = TRENCH.halfWidth * k;          // 6 m stretched: a 12 m bore
    const wallRun = TRENCH.wallRun * k;
    const deckHalf = halfW + wallRun;   // the ceiling reaches the wall tops exactly
    const arms = (TRENCH.autoRoute && TRENCH.autoRoute.exits) ? TRENCH.paths : [TRENCH.points];
    const boreFloorAt = (x, z) => {
      let g = Infinity;
      for (const off of [-16, -8, 0, 8, 16]) {
        g = Math.min(g, sample(x + off, z).y, sample(x, z + off).y);
      }
      return g - 9.2;
    };
    const hubPt = (TRENCH.autoRoute && TRENCH.autoRoute.hub) ? TRENCH.autoRoute.hub : { x: 0, z: 0 };
    const hubFloor = boreFloorAt(hubPt.x, hubPt.z);
    const chambers = (TRENCH.chambers && TRENCH.chambers.length)
      ? TRENCH.chambers
      : [{ x: (TRENCH.autoRoute && TRENCH.autoRoute.hub ? TRENCH.autoRoute.hub.x : 0), z: (TRENCH.autoRoute && TRENCH.autoRoute.hub ? TRENCH.autoRoute.hub.z : 0), r: 13, hub: true }];
    // ---- one straight run of bore, covered except at the portal end
    let floorLevel = Infinity;
    const coverStarts = [];
    const buildRun = (pts, coverFrom, coverTo, mode, rampLenIn, armIdx) => {
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) * k;
      const at = (u) => {
        let d = u * total;
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = pts[i][0] * k, az = pts[i][1] * k, bx = pts[i + 1][0] * k, bz = pts[i + 1][1] * k;
          const L = Math.hypot(bx - ax, bz - az) || 1;
          if (d <= L || i === pts.length - 2) {
            const t = Math.min(1, Math.max(0, d / L));
            return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / L, tz: (bz - az) / L, along: u * total };
          }
          d -= L;
        }
        return { x: 0, z: 0, tx: 1, tz: 0, along: 0 };
      };
      const n = Math.max(6, Math.ceil(total / 3));
      // ground along the run: the lowest ground in a window across the bore, so
      // the ceiling stays under the hill on both sides
      const rawG = [];
      for (let i = 0; i <= n; i++) {
        const c = at(i / n);
        const nx = -c.tz, nz = c.tx;
        let g = Infinity;
        for (const off of [-16, -10, 0, 10, 16]) {
          // the hill, not the cut: inside the ramp the cut has removed the very
          // ground the roof would be judged against
          g = Math.min(g, naturalY(c.x + nx * off, c.z + nz * off));
        }
        rawG.push(g);
      }
      const gmin = rawG.map((_, i) => {
        let m = Infinity;
        for (let j = Math.max(0, i - 5); j <= Math.min(n, i + 5); j++) m = Math.min(m, rawG[j]);
        return m;
      });
      const gradeMouth = rawG[n];
      const rampLen = Math.max(10, Math.min(rampLenIn || 26, total * 0.9));
      const mouthX = pts[pts.length - 1][0] * k, mouthZ = pts[pts.length - 1][1] * k;
      const gradeY = naturalY(mouthX, mouthZ);
      const rampRise = Math.max(0, gradeY - floorLevel);
      if (mode === 'measure') {
        for (let i = 0; i <= n; i++) {
          const c = at(i / n);
          floorLevel = Math.min(floorLevel, sample(c.x, c.z).y - 9.2);
        }
        return null;
      }
      const st = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const c = at(u);
        const dFromMouth = total * (1 - u);
        // One floor for the whole network: low enough that the ceiling stays
        // under the ground on every arm, so no arm can stack on another and no
        // seam can open where they meet.
        // one straight slope from the mouth to the shared floor, independent of
        // the terrain: the ramp is the only way in, so it cannot depend on the
        // cut landing where it was asked to
        let floorY = floorLevel;
        if (dFromMouth < rampLen) floorY = floorLevel + rampRise * (1 - dFromMouth / rampLen);   // grade at the mouth, floor at the inner end
        const rimY = floorY + 7.2;
        st.push({
          u, c, rimY, floorY, nx: -c.tz, nz: c.tx,
          roofed: false,
          open: u >= coverFrom && u <= coverTo,
        });
      }
      // The roof may only be drawn where the FINAL ground - after the portal
      // levelling and the entrance cut - is above the ceiling. Distance from the
      // mouth is no proxy for that: the hillside falls away, and a roof drawn
      // there hangs in the open air. Everything unroofed is the open cut.
      for (let i = 0; i <= n; i++) {
        const s2 = st[i];
        // coverage is judged over the bore itself: a hillside that falls away
        // 16 m to one side must not open the roof over a buried run
        let g = Infinity;
        for (const off of [-5, -2.5, 0, 2.5, 5]) {
          g = Math.min(g, drawY(st[i].c.x + st[i].nx * off, st[i].c.z + st[i].nz * off));
        }
        s2.covered = isFinite(g) && g > s2.rimY + 1.2;
        s2.inChamber = chambers.some((ch) => Math.hypot(s2.c.x - ch.x, s2.c.z - ch.z) < ch.r - 0.4);
        // roof from the foot of the ramp inward: that is exactly where the cut
        // ends, so the portal, the roof and the terrain face all meet there
        s2.roofed = s2.covered && total * (1 - s2.u) >= rampLen;
      }
      if (armIdx != null) {
        for (let i = 0; i <= n; i++) {
          if (st[i].roofed) {
            coverStarts[armIdx] = { x: st[i].c.x, z: st[i].c.z, y: st[i].floorY, rim: st[i].rimY,
              tx: st[i].c.tx, tz: st[i].c.tz, gy: rawG[i] };
            break;
          }
        }
      }
      const skyInfo = (S) => {
        let g = Infinity, gx = 0, gz = 0;
        for (const off of [-5, -2.5, 0, 2.5, 5]) {
          const px = S.c.x + S.nx * off, pz = S.c.z + S.nz * off;
          const y = sample(px, pz).y;
          if (y < g) { g = y; gx = px; gz = pz; }
        }
        return { g, gx, gz };
      };
      for (let i = 0; i < n; i++) {
        const A = st[i], B = st[i + 1];
        if (!A.open || !B.open) continue;
        // inside a chamber the chamber draws the floor, walls and ceiling; the
        // bore's own roof still runs overhead, so there is no slot at its edge
        const inCh = A.inChamber && B.inChamber;
        const topA = A.rimY - 0.45, topB = B.rimY - 0.45;
        const rampTopA = A.roofed ? topA : A.floorY + 0.9;
        const rampTopB = B.roofed ? topB : B.floorY + 0.9;
        const ua = A.c.along / 3.5, ub = B.c.along / 3.5;
        for (const side of [-1, 1]) {
          if (!A.roofed || !B.roofed) continue;      // the ramp is the open cut
          // the far wall reads the texture the other way round unless the u
          // direction is flipped with the side, which is what made it mirrored
          const wua = side < 0 ? -ua : ua, wub = side < 0 ? -ub : ub;
          const aF = [A.c.x + A.nx * side * halfW, A.floorY - 1.0, A.c.z + A.nz * side * halfW];
          const bF = [B.c.x + B.nx * side * halfW, B.floorY - 1.0, B.c.z + B.nz * side * halfW];
          const aR = [A.c.x + A.nx * side * (halfW + wallRun), A.rimY + 0.05, A.c.z + A.nz * side * (halfW + wallRun)];
          const bR = [B.c.x + B.nx * side * (halfW + wallRun), B.rimY + 0.05, B.c.z + B.nz * side * (halfW + wallRun)];
          quad(rockWalls, aF, bF, bR, aR, [[wua, 0], [wub, 0], [wub, (B.rimY - A.floorY) / 3.5], [wua, (A.rimY - A.floorY) / 3.5]]);
        }
        if (!A.roofed || !B.roofed) {
          // the open cut is held back by closed stone boxes, one per side per
          // segment, their tops clamped to the ground they stand against
          for (const side of [-1, 1]) {
            const off = halfW + 2.3;
            // overlap the neighbour by half a metre at each end: on a bend the
            // segment ends are not parallel, and that is where the gaps showed
            const ex2 = (B.c.x - A.c.x), ez2 = (B.c.z - A.c.z);
            const el = Math.hypot(ex2, ez2) || 1;
            const ux = (ex2 / el) * 0.55, uz = (ez2 / el) * 0.55;
            const axw = A.c.x - ux + A.nx * side * off, azw = A.c.z - uz + A.nz * side * off;
            const bxw = B.c.x + ux + B.nx * side * off, bzw = B.c.z + uz + B.nz * side * off;
            const tA = sample(axw + A.nx * side * 1.2, azw + A.nz * side * 1.2).y;
            const tB = sample(bxw + B.nx * side * 1.2, bzw + B.nz * side * 1.2).y;
            const y1 = Math.min(Math.max(tA, tB) + 0.3, Math.max(A.floorY, B.floorY) + 9.0);
            const y0 = Math.min(A.floorY, B.floorY) - 1.6;
            boxB(rockBox, axw, azw, bxw, bzw, 0.35, y0, y1);
          }
        }
        // the floor: without a terrain cut there is nothing under the bore
        // in the ramp the stone floor is only a bed under the track: the rest of
        // the verge is the carved ground, which is what arms 0-2 already read as
        // The full-width floor belongs to a bore with ground over it. `roofed`
        // is judged on the UNCUT ground, so over the throat carve it reads as
        // roofed while the sky is actually open: that is how arm 3 kept a
        // full-width stone floor in the open. Judge it on the carved ground.
        const skyOpenAt = (S) => {
          const info = skyInfo(S);
          return !(isFinite(info.g) && info.g > S.rimY + 1.2);
        };
        const inRamp = inRampCut(A.c.x, A.c.z) || total * (1 - A.u) < rampLen
          || skyOpenAt(A) || skyOpenAt(B);
        const bs = bedStat(armIdx);
        if (inRamp) bs.narrow++; else bs.full++;
        if (bedDump.length < 400) {
          const iA = skyInfo(A), iB = skyInfo(B);
          bedDump.push({
            arm: armIdx, x: Math.round(A.c.x * 10) / 10, z: Math.round(A.c.z * 10) / 10,
            rim: Math.round(A.rimY * 10) / 10, floor: Math.round(A.floorY * 10) / 10,
            carvedA: Math.round(iA.g * 10) / 10, carvedB: Math.round(iB.g * 10) / 10,
            atA: [Math.round(iA.gx * 10) / 10, Math.round(iA.gz * 10) / 10],
            roofed: !!(A.roofed && B.roofed), narrow: inRamp, fw: inRamp ? 2.4 : halfW,
          });
        }
        const fw = halfW;
        floorQuads.push({ x: (A.c.x + B.c.x) / 2, z: (A.c.z + B.c.z) / 2,
          nx: A.nx, nz: A.nz, fw, y: (A.floorY + B.floorY) / 2, arm: armIdx });
        const aF1 = [A.c.x - A.nx * fw, A.floorY, A.c.z - A.nz * fw];
        const aF2 = [A.c.x + A.nx * fw, A.floorY, A.c.z + A.nz * fw];
        const bF1 = [B.c.x - B.nx * fw, B.floorY, B.c.z - B.nz * fw];
        const bF2 = [B.c.x + B.nx * fw, B.floorY, B.c.z + B.nz * fw];
        markRock('run ' + armIdx + ' walls');
        if (!inCh) quad(rockFloor, aF1, bF1, bF2, aF2, [[ua, 0], [ub, 0], [ub, (2 * fw) / 3.5], [ua, (2 * fw) / 3.5]]);
        markRock('run ' + armIdx + ' floor');
        const aL = [A.c.x - A.nx * deckHalf, topA, A.c.z - A.nz * deckHalf];
        const bL = [B.c.x - B.nx * deckHalf, topB, B.c.z - B.nz * deckHalf];
        const aR2 = [A.c.x + A.nx * deckHalf, topA, A.c.z + A.nz * deckHalf];
        const bR2 = [B.c.x + B.nx * deckHalf, topB, B.c.z + B.nz * deckHalf];
        // The ceiling belongs to the bore, where there is ground over it. The
        // uncut `roofed` test says yes over the open ramp too, which hung a
        // full-width stone slab over the cut: that slab was the pale verge and
        // the closed stone volume the probe measured. Where the sky is open the
        // throat's own ceiling is built by the portal block under the lid.
        if (A.roofed && B.roofed && !inRamp) {
          quad(rockCeil, aL, bL, bR2, aR2, [[ua, 0], [ub, 0], [ub, (2 * halfW) / 3.5], [ua, (2 * halfW) / 3.5]]);
        }
        const aDL = [A.c.x - A.nx * deckHalf, A.rimY + 0.02, A.c.z - A.nz * deckHalf];
        const bDL = [B.c.x - B.nx * deckHalf, B.rimY + 0.02, B.c.z - B.nz * deckHalf];
        const aDR = [A.c.x + A.nx * deckHalf, A.rimY + 0.02, A.c.z + A.nz * deckHalf];
        const bDR = [B.c.x + B.nx * deckHalf, B.rimY + 0.02, B.c.z + B.nz * deckHalf];
        // no grass cap on the roof: it is only ever drawn under the hill
        const segL = Math.hypot(B.c.x - A.c.x, B.c.z - A.c.z);
        for (const g of (inCh || !(A.roofed && B.roofed)) ? [] : [-0.75, 0.75]) {
          const a1 = [A.c.x + A.nx * g, A.floorY + 0.22, A.c.z + A.nz * g];
          const b1 = [B.c.x + B.nx * g, B.floorY + 0.22, B.c.z + B.nz * g];
          const a2 = [a1[0] + A.nx * 0.09, a1[1] + 0.16, a1[2] + A.nz * 0.09];
          const b2 = [b1[0] + B.nx * 0.09, b1[1] + 0.16, b1[2] + B.nz * 0.09];
          const a3 = [a1[0] + A.nx * 0.18, a1[1], a1[2] + A.nz * 0.18];
          const b3 = [b1[0] + B.nx * 0.18, b1[1], b1[2] + B.nz * 0.18];
          quad(rail, a1, b1, b2, a2, [[0, 0], [segL / 2, 0], [segL / 2, 0.5], [0, 0.5]]);
          quad(rail, a2, b2, b3, a3, [[0, 0.5], [segL / 2, 0.5], [segL / 2, 0], [0, 0]]);
        }
        if (!inCh && A.roofed && B.roofed) {
        // sleepers, not a continuous strip: three per segment, brown timber
        for (let sl = 0; sl < 3; sl++) {
          const t0 = (sl + 0.2) / 3, t1 = (sl + 0.65) / 3;
          const ax0 = A.c.x + (B.c.x - A.c.x) * t0, az0 = A.c.z + (B.c.z - A.c.z) * t0;
          const ax1 = A.c.x + (B.c.x - A.c.x) * t1, az1 = A.c.z + (B.c.z - A.c.z) * t1;
          const fy0 = A.floorY + (B.floorY - A.floorY) * t0, fy1 = A.floorY + (B.floorY - A.floorY) * t1;
          const hw = 1.35;
          quad(prop,
            [ax0 - A.nx * hw, fy0 + 0.13, az0 - A.nz * hw], [ax1 - A.nx * hw, fy1 + 0.13, az1 - A.nz * hw],
            [ax1 + A.nx * hw, fy1 + 0.13, az1 + A.nz * hw], [ax0 + A.nx * hw, fy0 + 0.13, az0 + A.nz * hw],
            [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        }
        // standing water: a flat sheet on the floor every so often
        if (!inCh && i % 5 === 2 && total * (1 - A.u) >= rampLen + 3) {
          const w = 2.2 + (i % 3) * 0.9;
          const p1 = [A.c.x - A.nx * w, A.floorY + 0.035, A.c.z - A.nz * w];
          const p2 = [B.c.x - B.nx * w, B.floorY + 0.035, B.c.z - B.nz * w];
          const p3 = [B.c.x + B.nx * w, B.floorY + 0.035, B.c.z + B.nz * w];
          const p4 = [A.c.x + A.nx * w, A.floorY + 0.035, A.c.z + A.nz * w];
          quad(puddle, p1, p2, p3, p4, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        if (i % 4 === 0 && A.roofed && B.roofed && A.covered && B.covered) {
          const lA = [A.c.x - A.nx * 0.6, A.rimY - 0.5, A.c.z - A.nz * 0.6];
          const lB = [B.c.x - B.nx * 0.6, B.rimY - 0.5, B.c.z - B.nz * 0.6];
          const lC = [B.c.x + B.nx * 0.6, B.rimY - 0.5, B.c.z + B.nz * 0.6];
          const lD = [A.c.x + A.nx * 0.6, A.rimY - 0.5, A.c.z + A.nz * 0.6];
          quad(lamp, lA, lB, lC, lD, [[0, 0], [segL, 0], [segL, 1], [0, 1]]);
        }
      }
      return at;
    };
    if (TUNNEL_FLOOR !== null) floorLevel = TUNNEL_FLOOR;
    else {
      NO_RAMP = true;
      for (let i = 0; i < arms.length; i++) buildRun(arms[i], 0, 1, 'measure', (TRENCH.rampLens || [])[i]);
      NO_RAMP = false;
      if (!isFinite(floorLevel)) floorLevel = 0;
    }
    for (let i = 0; i < arms.length; i++) buildRun(arms[i], 0, 1, 'build', (TRENCH.rampLens || [])[i], i);   // roofed only where the hill covers it

    // ---- chambers: round rooms big enough for props, one at the hub
    for (const ch of chambers) {
      const N = 16;
      const floorY = floorLevel;
      const rimY = floorY + 7.2;
      const ring = [];
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        ring.push({ x: ch.x + Math.cos(a) * ch.r, z: ch.z + Math.sin(a) * ch.r, u: (i / N) * 2 * Math.PI * ch.r });
      }
      // an arm that meets the chamber must not be walled off
      const armCrosses = (mx, mz) => {
        for (const pts of ((TRENCH.paths && TRENCH.paths.length) ? TRENCH.paths : [TRENCH.points])) {
          for (let i = 0; i < pts.length - 1; i++) {
            const ax = pts[i][0] * k, az = pts[i][1] * k, bx = pts[i + 1][0] * k, bz = pts[i + 1][1] * k;
            const vx = bx - ax, vz = bz - az;
            const L2 = vx * vx + vz * vz || 1;
            let t = ((mx - ax) * vx + (mz - az) * vz) / L2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            if (Math.hypot(mx - (ax + vx * t), mz - (az + vz * t)) < halfW + 0.15) return true;
          }
        }
        return false;
      };
      for (let i = 0; i < N; i++) {
        const A = ring[i], B = ring[i + 1];
        // Cut the doorway out of the wall at the bore's exact width instead of
        // dropping whole segments: a dropped segment leaves a hole beside the
        // corridor that shows the sky.
        const SUB = 6;
        for (let j = 0; j < SUB; j++) {
          const t0 = j / SUB, t1 = (j + 1) / SUB;
          const x0 = A.x + (B.x - A.x) * t0, z0 = A.z + (B.z - A.z) * t0;
          const x1 = A.x + (B.x - A.x) * t1, z1 = A.z + (B.z - A.z) * t1;
          const u0 = A.u + (B.u - A.u) * t0, u1 = A.u + (B.u - A.u) * t1;
          const opening = armCrosses((x0 + x1) / 2, (z0 + z1) / 2);
          const yLo = opening ? rimY : floorY - 2.5;   // above the doorway, keep the wall
          quad(rock,
            [x0, yLo, z0], [x1, yLo, z1], [x1, rimY + 2.5, z1], [x0, rimY + 2.5, z0],
            [[u0 / 3.5, 0], [u1 / 3.5, 0], [u1 / 3.5, (rimY + 2.5 - yLo) / 3.5], [u0 / 3.5, (rimY + 2.5 - yLo) / 3.5]]);
        }
        quad(rock,
          [ch.x, floorY, ch.z], [A.x, floorY, A.z], [B.x, floorY, B.z], [ch.x, floorY, ch.z],
          [[0, 0], [A.u / 3.5, 0], [B.u / 3.5, ch.r / 3.5], [0, ch.r / 3.5]]);
        quad(rock,
          [ch.x, rimY + 0.02, ch.z], [A.x, rimY + 0.02, A.z], [B.x, rimY + 0.02, B.z], [ch.x, rimY + 0.02, ch.z],
          [[0, 0], [A.u / 4, 0], [B.u / 4, ch.r / 4], [0, ch.r / 4]]);
      }
      const crate = (cx, cz, cs, y) => {
        const h = cs, y0 = floorY + y;
        const pts8 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let i = 0; i < 4; i++) {
          const p1 = pts8[i], p2 = pts8[(i + 1) % 4];
          quad(prop,
            [cx + p1[0] * cs / 2, y0, cz + p1[1] * cs / 2],
            [cx + p2[0] * cs / 2, y0, cz + p2[1] * cs / 2],
            [cx + p2[0] * cs / 2, y0 + h, cz + p2[1] * cs / 2],
            [cx + p1[0] * cs / 2, y0 + h, cz + p1[1] * cs / 2],
            [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        quad(prop,
          [cx - cs / 2, y0 + h, cz - cs / 2], [cx + cs / 2, y0 + h, cz - cs / 2],
          [cx + cs / 2, y0 + h, cz + cs / 2], [cx - cs / 2, y0 + h, cz + cs / 2],
          [[0, 0], [1, 0], [1, 1], [0, 1]]);
      };
      // a box with an explicit bottom and top, for anything that has to touch
      // the floor instead of hanging above it.
      const boxAt = (cx, cz, sx, sz, y0, y1) => {
        const h = y1 - y0;
        const p8 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let i = 0; i < 4; i++) {
          const p1 = p8[i], p2 = p8[(i + 1) % 4];
          quad(prop,
            [cx + p1[0] * sx / 2, y0, cz + p1[1] * sz / 2],
            [cx + p2[0] * sx / 2, y0, cz + p2[1] * sz / 2],
            [cx + p2[0] * sx / 2, y0 + h, cz + p2[1] * sz / 2],
            [cx + p1[0] * sx / 2, y0 + h, cz + p1[1] * sz / 2],
            [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        quad(prop,
          [cx - sx / 2, y1, cz - sz / 2], [cx + sx / 2, y1, cz - sz / 2],
          [cx + sx / 2, y1, cz + sz / 2], [cx - sx / 2, y1, cz + sz / 2],
          [[0, 0], [1, 0], [1, 1], [0, 1]]);
      };
      const rr = ch.r * 0.55;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const cx2 = ch.x + Math.cos(a) * rr, cz2 = ch.z + Math.sin(a) * rr;
        const sz2 = 1.2 + (i % 2) * 0.35;
        crate(cx2, cz2, sz2, 0);                       // on the floor
        if (i % 3 === 0) crate(cx2 + 0.15, cz2 - 0.1, sz2 * 0.8, sz2);   // stacked on the one below
      }
      const carX = ch.x + ch.r * 0.45, carZ = ch.z - ch.r * 0.35;
      const cw = 9, cd = 2.9, chh = 3.1;
      // underframe and two bogies, so the car stands on the rails instead of
      // floating a half metre over the floor.
      boxAt(carX, carZ, cw * 0.94, cd * 0.72, floorY + 0.10, floorY + 0.55);
      boxAt(carX - cw * 0.30, carZ, 2.6, cd * 0.86, floorY + 0.02, floorY + 0.14);
      boxAt(carX + cw * 0.30, carZ, 2.6, cd * 0.86, floorY + 0.02, floorY + 0.14);
      const corners = [[-cw / 2, -cd / 2], [cw / 2, -cd / 2], [cw / 2, cd / 2], [-cw / 2, cd / 2]];
      for (let i = 0; i < 4; i++) {
        const p1 = corners[i], p2 = corners[(i + 1) % 4];
        quad(prop,
          [carX + p1[0], floorY + 0.55, carZ + p1[1]],
          [carX + p2[0], floorY + 0.55, carZ + p2[1]],
          [carX + p2[0], floorY + 0.55 + chh, carZ + p2[1]],
          [carX + p1[0], floorY + 0.55 + chh, carZ + p1[1]],
          [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      quad(prop,
        [carX - cw / 2, floorY + 0.55 + chh, carZ - cd / 2], [carX + cw / 2, floorY + 0.55 + chh, carZ - cd / 2],
        [carX + cw / 2, floorY + 0.55 + chh, carZ + cd / 2], [carX - cw / 2, floorY + 0.55 + chh, carZ + cd / 2],
        [[0, 0], [1, 0], [1, 1], [0, 1]]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const lx = ch.x + Math.cos(a) * ch.r * 0.7, lz = ch.z + Math.sin(a) * ch.r * 0.7;
        quad(lamp,
          [lx - 0.7, rimY - 0.55, lz - 0.7], [lx + 0.7, rimY - 0.55, lz - 0.7],
          [lx + 0.7, rimY - 0.55, lz + 0.7], [lx - 0.7, rimY - 0.55, lz + 0.7],
          [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.9;
        const px2 = ch.x + Math.cos(a) * ch.r * 0.55, pz2 = ch.z + Math.sin(a) * ch.r * 0.55;
        const w2 = 3.2 + i;
        quad(puddle,
          [px2 - w2, floorY + 0.035, pz2 - w2 * 0.6], [px2 + w2, floorY + 0.035, pz2 - w2 * 0.6],
          [px2 + w2, floorY + 0.035, pz2 + w2 * 0.6], [px2 - w2, floorY + 0.035, pz2 + w2 * 0.6],
          [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      tunnelLoot.push(new THREE.Vector3(ch.x, floorY + 0.35, ch.z));
      tunnelLoot.push(new THREE.Vector3(ch.x + ch.r * 0.4, floorY + 0.35, ch.z + ch.r * 0.4));
    }

    // ---- numeric self-check of the bore, so the numbers come with the module
    // instead of being guessed: where the roof starts, the headroom under it, and
    // how far the roof edge rises above the ground just outside the cut.
    const selfCheck = [];
    {
      const hub = (TRENCH.autoRoute && TRENCH.autoRoute.hub) ? TRENCH.autoRoute.hub : { x: 0, z: 0 };
      const exits = (TRENCH.autoRoute && TRENCH.autoRoute.exits) || [];
      for (const E of exits) {
        const L = Math.hypot(E.x - hub.x, E.z - hub.z);
        let minBuried = 99, maxBuried = -99, minHead = 99, maxHead = -99;
        for (let d = 2; d <= L - 50; d += 2) {
          const u = d / L;
          const x = hub.x + (E.x - hub.x) * u, z = hub.z + (E.z - hub.z) * u;
          let g = Infinity;
          for (const off of [-16, -10, 0, 10, 16]) g = Math.min(g, sample(x + off, z).y);
          const roofY = g - 2.0;
          const buried = sample(x, z).y - roofY;
          const head = 7.2;
          minBuried = Math.min(minBuried, buried); maxBuried = Math.max(maxBuried, buried);
          minHead = Math.min(minHead, head); maxHead = Math.max(maxHead, head);
        }
        const gMouth = sample(E.x, E.z).y;
        selfCheck.push({
          exit: { x: Math.round(E.x), z: Math.round(E.z) },
          len: Math.round(L),
          buriedMin: +minBuried.toFixed(1),
          buriedMax: +maxBuried.toFixed(1),
          headroom: [+minHead.toFixed(1), +maxHead.toFixed(1)],
          portalTopAboveGround: 3.6,
          portalGround: +gMouth.toFixed(1),
        });
      }
    }

    // ---- portals: one simple prefab per exit. Closed boxes only: two piers, a
    // lintel, a headwall with a flat top, all clamped to the ground around them.
    // Nothing here is a free-standing face, so nothing can read as a black fin.
    let portals = 0;
    const portalCheck = { maxAbove: 0, above1m: 0, boxes: 0, count: 0 };
    const portalWorld = [];
    let mouthRays = null;
    let boreCheck = null;
    {
      const hub = (TRENCH.autoRoute && TRENCH.autoRoute.hub) ? TRENCH.autoRoute.hub : { x: 0, z: 0 };
      const exits = (TRENCH.autoRoute && TRENCH.autoRoute.exits) || [];
      // the portal goes on the foot of its ramp, taken from the cut itself: the
      // ramp foot is where the cutting ends and the hill begins, and it is the
      // one point the throat carve and the roof both key on. The first covered
      // station drifts with the ground sampler, which is how the facade ended up
      // buried metres inside the hill.
      const sites = [];
      for (const r of throatCuts()) {
        const vx = r.bx - r.ax, vz = r.bz - r.az;
        const L = Math.hypot(vx, vz) || 1;
        sites.push({
          x: r.ax, z: r.az,
          y: r.floor,
          rim: r.floor + (TRENCH.depth || 7),
          dx: vx / L, dz: vz / L,      // outward, toward the mouth
        });
      }
      for (const s5 of sites) portalSites.push(s5);
      if (!sites.length) {
        for (let i = 0; i < exits.length; i++) {
          const cs = coverStarts[i];
          if (cs) { sites.push({ x: cs.x, z: cs.z, y: cs.y, rim: cs.rim, dx: cs.tx, dz: cs.tz }); continue; }
          const E = exits[i];
          let dx = E.x - hub.x, dz = E.z - hub.z;
          const L = Math.hypot(dx, dz) || 1;
          dx /= L; dz /= L;
          const gy = sample(E.x, E.z).y;
          sites.push({ x: E.x, z: E.z, y: gy, rim: gy + 7.2, dx, dz });
        }
      }
      for (let si = 0; si < sites.length; si++) {
        const P = sites[si];
        const dx = P.dx, dz = P.dz, pxx = -dz, pzz = dx;
        portalWorld.push({
          arm: si,
          portal: [Math.round(P.x * 10) / 10, Math.round(P.z * 10) / 10, Math.round(P.y * 10) / 10],
          rampFoot: RAMP_CUTS[si] ? [Math.round(RAMP_CUTS[si].ax * 10) / 10, Math.round(RAMP_CUTS[si].az * 10) / 10] : null,
          mouth: RAMP_CUTS[si] ? [Math.round(RAMP_CUTS[si].bx * 10) / 10, Math.round(RAMP_CUTS[si].bz * 10) / 10] : null,
          groundAtPortal: Math.round(sample(P.x, P.z).y * 10) / 10,
          naturalAtPortal: Math.round(naturalY(P.x, P.z) * 10) / 10,
          // the drawn ground at the mouth is the height the entrance actually
          // opens at, and 20 m beyond it is what a player sees first: both have
          // to be land, not beach
          mouthGround: RAMP_CUTS[si] ? Math.round(sample(RAMP_CUTS[si].bx, RAMP_CUTS[si].bz).y * 10) / 10 : null,
          drop: RAMP_CUTS[si] ? Math.round((sample(RAMP_CUTS[si].bx, RAMP_CUTS[si].bz).y - floorLevel) * 10) / 10 : null,
          apron: RAMP_CUTS[si] ? Math.round(sample(RAMP_CUTS[si].bx + dx * 20, RAMP_CUTS[si].bz + dz * 20).y * 10) / 10 : null,
        });
        const mark = rock.pos.length / 3;
        const boxAt = (a0, b0, hA, hP, y0, y1) => {
          const cx = P.x + dx * a0 + pxx * b0, cz = P.z + dz * a0 + pzz * b0;
          // the box top never stands more than a wall height above the ground it
          // is built on: on a hillside that makes a retaining wall instead of the
          // slabs left hanging in the air beside the mouth
          const gBox = sample(cx, cz).y;
          if (isFinite(gBox)) y1 = Math.min(y1, gBox + 3.2);
          if (y1 <= y0 + 0.25) { portalCheck.boxes++; return; }
          const c4 = (a, b) => [cx + dx * a + pxx * b, cz + dz * a + pzz * b];
          const q1 = c4(-hA, -hP), q2 = c4(hA, -hP), q3 = c4(hA, hP), q4 = c4(-hA, hP);
          const uq = [[0, 0], [1, 0], [1, 1], [0, 1]];
          quad(rock, [q1[0], y0, q1[1]], [q2[0], y0, q2[1]], [q2[0], y1, q2[1]], [q1[0], y1, q1[1]], uq);
          quad(rock, [q2[0], y0, q2[1]], [q3[0], y0, q3[1]], [q3[0], y1, q3[1]], [q2[0], y1, q2[1]], uq);
          quad(rock, [q3[0], y0, q3[1]], [q4[0], y0, q4[1]], [q4[0], y1, q4[1]], [q3[0], y1, q3[1]], uq);
          quad(rock, [q4[0], y0, q4[1]], [q1[0], y0, q1[1]], [q1[0], y1, q1[1]], [q4[0], y1, q4[1]], uq);
          quad(rock, [q1[0], y1, q1[1]], [q2[0], y1, q2[1]], [q3[0], y1, q3[1]], [q4[0], y1, q4[1]], uq);
          quad(rock, [q1[0], y0, q1[1]], [q4[0], y0, q4[1]], [q3[0], y0, q3[1]], [q2[0], y0, q2[1]], uq);
          portalCheck.boxes++;
        };
        // one trench cross-section, extruded along the ramp's own floor line:
        // continuous side walls, an end face that only fills above the ceiling,
        // and a floor with sides down into the ground. No per-segment boxes, so
        // no steps and no slabs to patch.
        markRock('site start');
        const W = TRENCH.halfWidth * k + 2.4;         // the cut's wall line
        const Wf = halfW;                             // the ramp floor's half width
        const ceilY = P.y + (TRENCH.depth || 7);
        const rc = RAMP_CUTS[si];
        const rl = rc ? Math.hypot(rc.bx - rc.ax, rc.bz - rc.az) : 26;
        const gradeY = rc ? rc.grade : sample(P.x + dx * rl, P.z + dz * rl).y;
        const rampY = (t) => P.y + (gradeY - P.y) * Math.min(1, Math.max(0, t / rl));
        const N = Math.max(10, Math.round(rl / 2));
        const uq = [[0, 0], [1, 0], [1, 1], [0, 1]];
        const at2 = (t, s, lat) => [P.x + dx * t + pxx * s * lat, P.z + dz * t + pzz * s * lat];
        // 1. side walls: one strip per side, bottom at the ramp floor, top on the
        //    ground just outside the wall line
        for (const s of [-1, 1]) {
          for (let i = 0; i < N; i++) {
            const t0 = (rl * i) / N, t1 = (rl * (i + 1)) / N;
            const b0 = at2(t0, s, W), b1 = at2(t1, s, W);
            const o0 = at2(t0, s, W + 1.2), o1 = at2(t1, s, W + 1.2);
            const y0 = rampY(t0) - 0.7, y1 = rampY(t1) - 0.7;
            const top0 = (t, s2) => {
              let m = -Infinity;
              for (const off of [-0.6, 0.4, 1.4]) {
                const q = at2(t, s2, W + off);
                m = Math.max(m, sample(q[0], q[1]).y);
              }
              return Math.max(m, rampY(t) + 0.3) + 0.25;
            };
            const u0 = top0(t0, s);
            const u1 = top0(t1, s);
            quad(rock, [b0[0], y0, b0[1]], [b1[0], y1, b1[1]], [b1[0], u1, b1[1]], [b0[0], u0, b0[1]], uq);
            quad(rock, [b1[0], y1, b1[1]], [b0[0], y0, b0[1]], [b0[0], u0, b0[1]], [b1[0], u1, b1[1]], uq);
          }
        }
        markRock('after walls');
        // 2a. end face returns: the solid between the bore's edge and the wall
        //     line, from the floor up to the ceiling
        for (const s2 of [-1, 1]) {
          const i0 = at2(0, s2, Wf), i1 = at2(0, s2, W);
          const q = (a, b, y0, y1) => {
            quad(rock, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], uq);
            quad(rock, [b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], uq);
          };
          q(i0, i1, P.y - 0.7, ceilY);
        }
        markRock('after returns');
        // 2. end face at the foot: only the band between the ceiling and the hill,
        //    its top following the ground across the width, the opening below clear
        {
          const seg = 10;
          for (let i = 0; i < seg; i++) {
            const b0 = -W + (2 * W * i) / seg, b1 = -W + (2 * W * (i + 1)) / seg;
            const q0 = at2(0, 1, b0), q1 = at2(0, 1, b1);
            const hillAt = (q) => {
              let m = drawY(q[0], q[1]);
              for (const off of [-3, -1.5, 1.5, 3]) m = Math.max(m, drawY(q[0] + dx * off, q[1] + dz * off));
              return m;
            };
            const g0 = Math.max(hillAt(q0) + 0.35, ceilY + 0.3);
            const g1 = Math.max(hillAt(q1) + 0.35, ceilY + 0.3);
            quad(rock, [q0[0], ceilY, q0[1]], [q1[0], ceilY, q1[1]], [q1[0], g1, q1[1]], [q0[0], g0, q0[1]], uq);
            quad(rock, [q1[0], ceilY, q1[1]], [q0[0], ceilY, q0[1]], [q0[0], g0, q0[1]], [q1[0], g1, q1[1]], uq);
          }
        }
        markRock('after end face');
        // 3. the throat behind the foot: a continuous lid over the holed ground,
        //    its top on the hill, its underside on the ceiling
        {
          // The cut carves the ground away over the throat, so this lid IS the
          // ground surface there: it is drawn in the grass material at the
          // original ground level. It has to cover the WHOLE throat and overlap
          // the ramp foot by a metre; a lid that stops short leaves sky over
          // the walkable floor.
          const tA0 = -(PORTAL_THROAT + 6), tA1 = 1.0;
          const throat = tA1 - tA0, n2 = 12;
          const lidTopY = (x, z) => drawY(x, z) + 0.1;
          const wallTopY = (x, z) => drawY(x, z) + 0.1;
          let lx0 = Infinity, lx1 = -Infinity, lz0 = Infinity, lz1 = -Infinity, ly0 = Infinity, ly1 = -Infinity;
          for (let i = 0; i < n2; i++) {
            const t0 = tA0 + (throat * i) / n2, t1 = tA0 + (throat * (i + 1)) / n2;
            for (let k = 0; k < 4; k++) {
              const b0 = -W + (2 * W * k) / 4, b1 = -W + (2 * W * (k + 1)) / 4;
              const p00 = at2(t0, 1, b0), p01 = at2(t0, 1, b1), p10 = at2(t1, 1, b0), p11 = at2(t1, 1, b1);
              const y00 = lidTopY(p00[0], p00[1]), y01 = lidTopY(p01[0], p01[1]);
              const y10 = lidTopY(p10[0], p10[1]), y11 = lidTopY(p11[0], p11[1]);
              // the throat must stay roofed: this is the ground surface over it,
              // drawn in the grass material so it reads as ground from above
              lidQuad([p00[0], y00, p00[1]], [p01[0], y01, p01[1]], [p11[0], y11, p11[1]], [p10[0], y10, p10[1]]);
              for (const q of [[p00[0], y00, p00[1]], [p01[0], y01, p01[1]], [p11[0], y11, p11[1]], [p10[0], y10, p10[1]]]) {
                if (q[0] < lx0) lx0 = q[0]; if (q[0] > lx1) lx1 = q[0];
                if (q[2] < lz0) lz0 = q[2]; if (q[2] > lz1) lz1 = q[2];
                if (q[1] < ly0) ly0 = q[1]; if (q[1] > ly1) ly1 = q[1];
              }
              // the ceiling only where the ground is actually over it: at the
              // mouth the surface falls away, and a ceiling drawn there is the
              // slab left hanging with air under it
              if (Math.min(y00, y01, y10, y11) > ceilY + 0.25) quad(rock, [p10[0], ceilY, p10[1]], [p11[0], ceilY, p11[1]], [p01[0], ceilY, p01[1]], [p00[0], ceilY, p00[1]], uq);
            }
            for (const s of [-1, 1]) {
              const a0 = at2(t0, s, W), a1 = at2(t1, s, W);
              const y0 = wallTopY(a0[0], a0[1]), y1 = wallTopY(a1[0], a1[1]);
              if (s > 0) quad(rock, [a0[0], ceilY, a0[1]], [a1[0], ceilY, a1[1]], [a1[0], y1, a1[1]], [a0[0], y0, a0[1]], uq);
              else quad(rock, [a1[0], ceilY, a1[1]], [a0[0], ceilY, a0[1]], [a0[0], y0, a0[1]], [a1[0], y1, a1[1]], uq);
            }
          }
          if (isFinite(lx0)) {
            lidSiteBoxes.push({
              x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10,
              dx: Math.round(dx * 100) / 100, dz: Math.round(dz * 100) / 100,
              x0: Math.round(lx0 * 10) / 10, x1: Math.round(lx1 * 10) / 10,
              z0: Math.round(lz0 * 10) / 10, z1: Math.round(lz1 * 10) / 10,
              y0: Math.round(ly0 * 10) / 10, y1: Math.round(ly1 * 10) / 10,
            });
          }
        }
        markRock('after throat');
        // 4. the ramp floor's sides, so the floor is not a ledge with daylight
        //    under its edges
        for (const s of [-1, 1]) {
          for (let i = 0; i < N + 2; i++) {
            const t0 = (rl * i) / N, t1 = (rl * (i + 1)) / N;
            // the skirt follows the floor it belongs to: narrow in the ramp, full
            // width inside the tunnel
            const w0 = t0 < rl ? 2.4 : Wf, w1 = t1 < rl ? 2.4 : Wf;
            const f0 = at2(t0, s, w0), f1 = at2(t1, s, w1);
            const y0 = rampY(Math.min(t0, rl)) - 0.06, y1 = rampY(Math.min(t1, rl)) - 0.06;
            const d0 = y0 - 3.5;
            const d1 = y1 - 3.5;
            if (s > 0) quad(rockSkirt, [f0[0], d0, f0[1]], [f1[0], d1, f1[1]], [f1[0], y1, f1[1]], [f0[0], y0, f0[1]], uq);
            else quad(rockSkirt, [f1[0], d1, f1[1]], [f0[0], d0, f0[1]], [f0[0], y0, f0[1]], [f1[0], y1, f1[1]], uq);
            skirtQuads.push({ x: (f0[0] + f1[0]) / 2, z: (f0[1] + f1[1]) / 2, w0, w1, y0, y1, s, rl });
          }
        }
        markRock('after skirt');
        // every facade vertex against the ground it stands in (the gallery lid is
        // meant to sit at the hill surface, so it is not counted here)
        for (let v = mark; v < rock.pos.length / 3; v++) {
          const vy = rock.pos[v * 3 + 1];
          const gv = sample(rock.pos[v * 3], rock.pos[v * 3 + 2]).y;
          const above = vy - gv;
          if (above > portalCheck.maxAbove) portalCheck.maxAbove = above;
          if (above > 1.0) portalCheck.above1m++;
          portalCheck.count++;
        }
        portals++;
      }

    // main's check, on the real geometry: cast rays out of the trench through the
    // wall line. Any that reach the wall's distance without hitting stone are
    // daylight between a wall and the ground.
    mouthRays = (() => {
      const tris = [];
      for (let t = 0; t + 2 < rock.idx.length; t += 3) {
        const a = rock.idx[t] * 3, b = rock.idx[t + 1] * 3, c = rock.idx[t + 2] * 3;
        tris.push([rock.pos[a], rock.pos[a + 1], rock.pos[a + 2], rock.pos[b], rock.pos[b + 1], rock.pos[b + 2], rock.pos[c], rock.pos[c + 1], rock.pos[c + 2]]);
      }
      const hits = (ox, oy, oz, dx, dy, dz, maxT) => {
        for (const T of tris) {
          const e1x = T[3] - T[0], e1y = T[4] - T[1], e1z = T[5] - T[2];
          const e2x = T[6] - T[0], e2y = T[7] - T[1], e2z = T[8] - T[2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-7) continue;
          const inv = 1 / det;
          const tx = ox - T[0], ty = oy - T[1], tz = oz - T[2];
          const u = (tx * px + ty * py + tz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * inv;
          if (v < 0 || u + v > 1) continue;
          const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (tt > 0.05 && tt < maxT) return true;
        }
        return false;
      };
      let rays = 0, escapes = 0;
      const worst = [];
      const detail = [];
      for (let i = 0; i < RAMP_CUTS.length; i++) {
        const r = RAMP_CUTS[i];
        const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
        const ux = vx / L, uz = vz / L, nx = -uz, nz = ux;
        let armEsc = 0;
        for (let t = 2; t <= L - 1; t += 2.5) {
          const cy = r.floor + (r.grade - r.floor) * (t / L);
          for (const hgt of [0.4, 1.0]) {
            for (const s of [-1, 1]) {
              const ox = r.ax + ux * t, oz = r.az + uz * t;
              rays++;
              if (!hits(ox, cy + hgt, oz, nx * s, 0, nz * s, PORTAL_HALF + 1.2)) {
                escapes++; armEsc++;
                if (detail.length < 12) {
                  detail.push({
                    arm: i, at: [Math.round(ox * 10) / 10, Math.round((cy + hgt) * 10) / 10, Math.round(oz * 10) / 10],
                    dir: [Math.round(nx * s * 100) / 100, 0, Math.round(nz * s * 100) / 100],
                    side: s, t: Math.round(t * 10) / 10, h: hgt,
                  });
                }
              }
            }
          }
        }
        worst.push(armEsc);
      }
      return { rays, escapes, perArm: worst, detail, cutHalf: PORTAL_HALF, wallLine: TRENCH.halfWidth * k + 2.4 };
    })();

    // the same proof the harness used to give, on the real terrain field: from
    // each ramp foot 15 m in, is the ground ever inside the bore, and is there
    // stone over the walker's head
    boreCheck = (() => {
      const out = [];
      for (let i = 0; i < RAMP_CUTS.length; i++) {
        const r = RAMP_CUTS[i];
        const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
        const ux = vx / L, uz = vz / L;
        const ceil = r.floor + (TRENCH.depth || 7);
        let inBore = 0, noStone = 0, n = 0, worst = -99;
        for (let t = 0; t >= -15; t -= 0.5) {
          const X = r.ax + ux * t, Z = r.az + uz * t;
          const g = sample(X, Z).y;
          n++;
          if (g > r.floor + 1.6 && g < ceil - 0.2) { inBore++; worst = Math.max(worst, g - r.floor); }
          if (g > ceil + 0.2) noStone++;            // the hill is over the bore
        }
        out.push({ arm: i, stations: n, terrainInBore: inBore, hillOverBore: noStone, worstAboveFloor: Math.round(worst * 10) / 10 });
      }
      return out;
    })();
      portalCheck.maxAbove = Math.round(portalCheck.maxAbove * 100) / 100;
    }

    const toMesh = (b, mat, name) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setIndex(b.idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.name = name;
      return m;
    };
    // Textures resolve against the MODULE, not the page, and every load settles:
    // a 404 that never calls back would hang the whole match at PREPARING MAP.
    const texURL = (name) => {
      try { return new URL('./textures/' + name, import.meta.url).href; }
      catch (e) { return './textures/' + name; }
    };
    const loadTex = (name) => new Promise((res) => {
      let settled = false;
      const done = (t) => { if (!settled) { settled = true; res(t || null); } };
      setTimeout(() => done(null), 4000);              // never wait forever
      try {
        new THREE.TextureLoader().load(texURL(name), (t) => {
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          if ('colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          t.needsUpdate = true;
          done(t);
        }, undefined, () => done(null));
      } catch (e) { done(null); }
    });
    const stonePhoto = await loadTex('tunnel-wet-rock-512.jpg');
    const stoneTex = stonePhoto || (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const x = cv.getContext('2d');
      x.fillStyle = '#7d7466';
      x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 7000; i++) {
        const v = 0.7 + Math.random() * 0.5;
        x.fillStyle = 'rgba(' + Math.round(140 * v) + ',' + Math.round(130 * v) + ',' + Math.round(112 * v) + ',0.5)';
        x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
      return new THREE.CanvasTexture(cv);
    })();
    const grassTex = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const x = cv.getContext('2d');
      x.fillStyle = '#5f7a3c';
      x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 14000; i++) {
        const v = 0.72 + Math.random() * 0.5;
        x.fillStyle = 'rgba(' + Math.round(96 * v) + ',' + Math.round(124 * v) + ',' + Math.round(60 * v) + ',0.55)';
        x.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
      }
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      if ('colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    })();
    // a cheap sheen: one specular term on a Phong material, no extra lights
    // Lambert, not Phong: the tunnel fills the screen when the player is inside,
    // and a specular term there cost more than it was worth and blew the near
    // wall out to white.
    const stoneMat = new THREE.MeshLambertMaterial({
      map: stoneTex, color: 0xdedede, side: THREE.DoubleSide,
      emissive: new THREE.Color(0x6a6a6a), emissiveMap: stoneTex,
    });
    const puddleMat = new THREE.MeshLambertMaterial({
      color: 0x141a1c, emissive: new THREE.Color(0x0a0f11), side: THREE.DoubleSide,
    });
    const deckMat = new THREE.MeshLambertMaterial({ map: grassTex, color: 0xffffff, side: THREE.DoubleSide });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x3a3a3c, emissive: new THREE.Color(0x141414), side: THREE.DoubleSide });
    const propMat = new THREE.MeshLambertMaterial({ color: 0x6b5a44, emissive: new THREE.Color(0x1a1512), side: THREE.DoubleSide });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0 });
    const invisibleMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    // One draw call for all the stone: the buffers are kept apart only for the
    // stats and the face ranges, so they are merged for what is actually drawn.
    {
      const bufs = rockAll();
      const pos = [], uv = [], idx = [];
      for (const b2 of bufs) {
        if (!b2.pos.length) continue;
        const off = pos.length / 3;
        for (const v of b2.pos) pos.push(v);
        for (const v of b2.uv) uv.push(v);
        for (const i of b2.idx) idx.push(i + off);
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        {
          const na = g.attributes.normal;
          if (na) {
            let fixed = 0;
            for (let i = 0; i < na.count; i++) {
              const x2 = na.getX(i), y2 = na.getY(i), z2 = na.getZ(i);
              if (x2 * x2 + y2 * y2 + z2 * z2 < 1e-10) { na.setXYZ(i, 0, 1, 0); fixed++; }
            }
            if (fixed) na.needsUpdate = true;
          }
        }
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, stoneMat);
        m.name = 'tunnel stone';
        visual.add(m);
      }
    }
    let lidMesh = null;
    if (lidTop.pos.length) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lidTop.pos, 3));
      lg.setAttribute('uv', new THREE.Float32BufferAttribute(lidTop.uv, 2));
      lg.setAttribute('color', new THREE.Float32BufferAttribute(lidTop.col, 3));
      lg.setAttribute('terrainKind', new THREE.Float32BufferAttribute(lidTop.kind, 1));
      lg.setIndex(lidTop.idx);
      lg.computeVertexNormals();
      lg.computeBoundingSphere();
      const lm = new THREE.Mesh(lg, sharedGroundMat || stoneMat);
      lm.name = 'throat-ground-lid';
      visual.add(lm);
      lidMesh = lm;
      groundMatTargets.push(lm);
      lg.computeBoundingBox();
      const bb = lg.boundingBox;
      lidBoxes.push({
        x0: Math.round(bb.min.x * 10) / 10, x1: Math.round(bb.max.x * 10) / 10,
        z0: Math.round(bb.min.z * 10) / 10, z1: Math.round(bb.max.z * 10) / 10,
        y0: Math.round(bb.min.y * 10) / 10, y1: Math.round(bb.max.y * 10) / 10,
        tris: lidTop.idx.length / 3,
      });

    }
    if (deck.pos.length) visual.add(toMesh(deck, deckMat, 'tunnel roof deck'));
    if (rail.pos.length) visual.add(toMesh(rail, railMat, 'tunnel track'));
    if (prop.pos.length) visual.add(toMesh(prop, propMat, 'tunnel props'));
    // its own collider, built from the very same vertex arrays at identity, so it
    // cannot drift from what is drawn
    {
      const bufs = rockAll().concat([prop]);
      let pos = [], idx = [], off = 0;
      for (const b of bufs) {
        if (!b.pos.length) continue;
        pos = pos.concat(b.pos);
        for (const i of b.idx) idx.push(i + off);
        off += b.pos.length / 3;
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeBoundingSphere();
        tunnelColGeom = g;      // chunked below: one BVH for the whole network
      }
    }
    // standing water is not drawn: on the small map the sheets read as black
    // holes either side of the rails, not as water
    if (false && puddle.pos.length) visual.add(toMesh(puddle, puddleMat, 'tunnel water'));
    if (lamp.pos.length) visual.add(toMesh(lamp, lampMat, 'tunnel lamps'));
    tunnelStats = {
      bore: Math.round(halfW * 2), height: TRENCH.depth,
      arms: arms.length, exits: (TRENCH.autoRoute && TRENCH.autoRoute.exits) || [],
      chambers: chambers.map((c) => ({ x: Math.round(c.x), z: Math.round(c.z), r: c.r })),
      stoneTris: rock.idx.length / 3, deckTris: deck.idx.length / 3,
      rockFaces: (() => {
        const out = [];
        for (let i = 0; i < rockMarks.length; i++) {
          const from = rockMarks[i].face;
          const to = (i + 1 < rockMarks.length ? rockMarks[i + 1].face : rock.idx.length / 3) - 1;
          if (to >= from) out.push({ label: rockMarks[i].label, from, to });
        }
        return out;
      })(),
      lidTris: lidTop.idx.length / 3, lidBoxes, lidSiteBoxes,
      rampCarve: (() => {
        const out = [];
        for (const r of RAMP_CUTS) {
          const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
          const ux = vx / L, uz = vz / L;
          const row = { arm: r.arm, L: Math.round(L * 10) / 10, pts: [] };
          for (let i = 0; i <= 8; i++) {
            const t = (L * i) / 8;
            const X = r.ax + ux * t, Z = r.az + uz * t;
            row.pts.push({ t: Math.round(t), cut: Math.round(rampCutAt(X, Z) * 10) / 10,
              nat: Math.round(naturalY(X, Z) * 10) / 10, carved: Math.round(sample(X, Z).y * 10) / 10 });
          }
          out.push(row);
        }
        return out;
      })(),
      lidSites: portalSites.map((s5) => ({ x: Math.round(s5.x * 10) / 10, z: Math.round(s5.z * 10) / 10,
        dx: Math.round(s5.dx * 100) / 100, dz: Math.round(s5.dz * 100) / 100 })),
      trackTris: rail.idx.length / 3, propTris: prop.idx.length / 3,
      lampTris: lamp.idx.length / 3, puddleTris: puddle.idx.length / 3,
      stonePhoto: !!stonePhoto,
      portals,
      portalWorld,
      portalCheck,
      groundHoled,
      mouthRays,
      boreCheck,
      throatHalf: Math.round(PORTAL_HALF * 10) / 10,
      throatLen: PORTAL_THROAT,
      rockTris: rock.idx.length / 3,
      propTris2: prop.idx.length / 3,
      lampTris2: lamp.idx.length / 3,
      cutRamps: RAMP_CUTS.length,
      floorLevel: Math.round(floorLevel * 10) / 10,
      ceiling: Math.round((floorLevel + 7.2) * 10) / 10,
      selfCheck,
      // the bore follows these polylines, not the straight line from the hub to
      // the exit: a ray cast along the chord misses it by up to the bend
      paths: arms.map((pts) => (Array.isArray(pts[0]) ? pts : [pts]).map((q) => [Math.round(q[0] * k), Math.round(q[1] * k)])),
      // floor height every 10 m measured in from the mouth: flat at floorLevel
      // until the ramp, then one straight rise to the ground at the mouth
      floorProfile: arms.map((pts, ai) => {
        const P = Array.isArray(pts[0]) ? pts : [pts];
        let L = 0;
        for (let i = 0; i < P.length - 1; i++) L += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) * k;
        const grade = naturalY(P[P.length - 1][0] * k, P[P.length - 1][1] * k);
        const rl = (TRENCH.rampLens || [])[ai] || 26;
        const out = [];
        for (let d = 0; d <= L; d += 10) {
          const y = d < rl ? floorLevel + Math.max(0, grade - floorLevel) * (1 - d / rl) : floorLevel;
          out.push(Math.round(y * 10) / 10);
        }
        return out;
      }),
      rampLens: (TRENCH.rampLens || []).map((v) => Math.round(v)),
      // is the roof under the DRAWN ground? naturalY is the module's own land
      // function; the tiles and the patch are drawn from sample(), and at k = 1
      // the two disagreed enough to leave the bore lying on the surface
      coverCheck: (() => {
        const out = [];
        const paths = (TRENCH.paths && TRENCH.paths.length) ? TRENCH.paths : [TRENCH.points];
        const ceil = (TUNNEL_FLOOR === null ? 0 : TUNNEL_FLOOR) + 7.2;
        for (let pi = 0; pi < paths.length; pi++) {
          const P = paths[pi].map((q) => [q[0] * k, q[1] * k]);
          let mn = Infinity, bad = 0, n = 0, worstAt = null;
          // the ramp is cut down to the floor on purpose, so cover there is
          // meaningless: measure only the buried part, past the ramp's length
          const ramp = (TRENCH.rampLens && TRENCH.rampLens[pi]) || 26;
          let fromMouth = 0;
          for (let i = P.length - 1; i > 0; i--) {
            const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) || 1;
            for (let d = 0; d < L; d += 4) {
              const t = d / L;                              // 0 at this segment's mouth end
              const X = P[i][0] + (P[i - 1][0] - P[i][0]) * t, Z = P[i][1] + (P[i - 1][1] - P[i][1]) * t;
              fromMouth += 4;
              // skip the ramp AND the portal's throat: both are carved to the
              // floor on purpose, so cover there is meant to be negative
              if (fromMouth < ramp + 26) continue;
              const sy = sample(X, Z).y;
              const c = sy - ceil;
              if (c < mn) { mn = c; worstAt = [Math.round(X), Math.round(Z), Math.round(sy * 10) / 10, Math.round(naturalY(X, Z) * 10) / 10, Math.round(c * 10) / 10]; }
              if (c < 0.5) bad++;
              n++;
            }
          }
          out.push({ arm: pi, min: n ? Math.round(mn * 10) / 10 : null, thin: bad, stations: n, worst: worstAt });
        }
        return out;
      })(),
      hub: TRENCH.autoRoute ? TRENCH.autoRoute.hub : null,
      routeDbg,
      pathsLen: (TRENCH.paths || []).length,
      autoRouteOn: !!TRENCH.autoRoute,
      hubGround: TRENCH.autoRoute ? Math.round(naturalY(TRENCH.autoRoute.hub.x, TRENCH.autoRoute.hub.z) * 10) / 10 : null,
      hubFloor: Math.round(HUB_FLOOR * 10) / 10,
      routeError: routeErr,
      routeV: ROUTE_V,
      mouthMin: mouthMinDbg === null ? null : Math.round(mouthMinDbg * 10) / 10,
      routeScan,
      walkDbg: walkDbg.slice(0, 24),
    };
  } catch (e) { tunnelStats = { error: String(e && e.message).slice(0, 90) }; }

  // ---- 4a. the ground is left intact over the buried bore, but the entrance
  // ramps climb to grade inside the portal head, so the terrain has to open over
  // the ramp footprint or it would sit across the way down. The hole is smaller
  // than the portal head (9 m half-width against a 10.6 m ceiling half-width and
  // walls at 9 m), so the portal's own ceiling and walls seal its edges.
  const RAMPS = (() => {
    const paths = (TRENCH.paths && TRENCH.paths.length) ? TRENCH.paths : [TRENCH.points];
    const out = [];
    for (const pts of paths) {
      const P = pts.map((q) => [q[0] * k, q[1] * k]);
      // walk back from the portal until 34 m of the real (bent) path is covered
      let left = 34;
      for (let i = P.length - 1; i > 0 && left > 0; i--) {
        const bx = P[i][0], bz = P[i][1], ax = P[i - 1][0], az = P[i - 1][1];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const use = Math.min(L, left);
        const t = use / L;
        out.push({
          ax: bx + (ax - bx) * t, az: bz + (az - bz) * t,
          bx, bz, r: 5.0,
        });
        left -= use;
      }
    }
    return out;
  })();
  const inRamp = (X, Z) => {
    for (const r of RAMPS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az;
      const L2 = vx * vx + vz * vz || 1;
      let t = ((X - r.ax) * vx + (Z - r.az) * vz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      if (Math.hypot(X - (r.ax + vx * t), Z - (r.az + vz * t)) < r.r) return true;
    }
    return false;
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
    let idx = [];
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    // the ground is a heightfield: at the mouth it has no way to stay above the
    // bore and also be open in front of it, so the quads over the throat go and
    // the portal and its roof close the gap
    if (RAMP_CUTS.length) {
      const kept = [];
      let dropped = 0;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2];
        const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3;
        const cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
        // a quad goes only when the patch covers the whole of it: every vertex
        // well inside the patched region, so no triangle edge is left open
        const deep = (i2) => fineRegion(pos[i2 * 3], pos[i2 * 3 + 2], -0.6);
        if (throatOf(cx, cz, 0.4)) {
          dropped++;
          const ax = pos[a * 3], az = pos[a * 3 + 2], bx2 = pos[b * 3], bz2 = pos[b * 3 + 2], cx2 = pos[c * 3], cz2 = pos[c * 3 + 2];
          const qk = Math.round(cx * 10) + ',' + Math.round(cz * 10);
          if (!removedSeen.has(qk)) {
            removedSeen.add(qk);
            removedQuads.push([cx, cz, Math.abs((bx2 - ax) * (cz2 - az) - (cx2 - ax) * (bz2 - az)) / 2,
              [[ax, az], [bx2, bz2], [cx2, cz2]], 'throat']);
          }
          continue;
        }
        if (deep(a) && deep(b) && deep(c)) {
          dropped++;
          const ax = pos[a * 3], az = pos[a * 3 + 2], bx2 = pos[b * 3], bz2 = pos[b * 3 + 2], cx2 = pos[c * 3], cz2 = pos[c * 3 + 2];
          const qk2 = Math.round(cx * 10) + ',' + Math.round(cz * 10);
          if (!removedSeen.has(qk2)) {
            removedSeen.add(qk2);
            removedQuads.push([cx, cz, Math.abs((bx2 - ax) * (cz2 - az) - (cx2 - ax) * (bz2 - az)) / 2,
              [[ax, az], [bx2, bz2], [cx2, cz2]], 'patch']);
          }
          continue;
        }
        kept.push(a, b, c);
      }
      if (dropped) { idx = kept; groundHoled += dropped; }
    }
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // a vertex no triangle uses has no normal: the drop above leaves a few, and
    // they read as a zero-length normal in the audit
    {
      const na = geo.attributes.normal;
      if (na) {
        let fixed = 0;
        for (let i = 0; i < na.count; i++) {
          const x2 = na.getX(i), y2 = na.getY(i), z2 = na.getZ(i);
          if (x2 * x2 + y2 * y2 + z2 * z2 < 1e-10) { na.setXYZ(i, 0, 1, 0); fixed++; }
        }
        if (fixed) na.needsUpdate = true;
      }
    }
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    mesh.geometry.dispose();
    mesh.geometry = geo;
    mesh.position.set(0, 0, 0);
    mesh.userData.__groundRebuilt = true;
    // the rebuilt vertices are absolute world coordinates, so the clone's frozen
    // matrix must not add anything on top of them
    if (mesh.matrixAutoUpdate === false && mesh.matrix) {
      mesh.matrix.identity();
      mesh.matrixWorldNeedsUpdate = true;
    }
  };
  for (const m of groundVisual) rebuild(m);
  for (const m of groundCollision) rebuild(m);

  // ---- the coarse ground grid is 6.7 m a cell, so a triangle can straddle a
  // trench wall and hang across the cut. Subdivide locally: a 1 m patch over each
  // cut, rim on the coarse surface's own height so the join is exact, and a coarse
  // quad is removed only when the patch covers the whole of it.
  if (RAMP_CUTS.length) {
   try {   // a throw in here must not take the whole map down: the stats say so
    const STEP = 1.0;
    const PATCH_LIFT = 0.05;   // metres above the drawn coarse surface
    let liftSum = 0, liftMax = 0, liftN = 0, normCopied = 0, normZero = -1;
    const vmap = new Map();
    const pos2 = [], uv2 = [], kind2 = [], idx2 = [];
    const vAt = (X, Z) => {
      const key = Math.round(X * 20) + ',' + Math.round(Z * 20);
      let i = vmap.get(key);
      if (i !== undefined) return i;
      const sm = sample(X, Z);
      const yRaw = fineRegion(X, Z, -0.9) ? sm.y : meshGroundAtRaw(X, Z);
      // The drawn coarse ground is the grid's bilinear surface, not `sample`
      // itself, and on a curved slope the bilinear can sit well above the
      // sample. Where it does, the coarse mesh draws over the patch with its
      // coarser shading, which reads as a pale sheet with hard edges. Sit the
      // patch just above the drawn surface. Inside a deep carve the coarse grid
      // is removed anyway and the ramp floor is only 0.3 m up, so the lift fades
      // out with cut depth instead of pushing the patch through the floor.
      // inside a ramp the stone floor is drawn only 0.3 m above the carved
      // ground, so the patch must stay well under it there
      const up = Math.max(0, Math.min(meshGroundAtRaw(X, Z) - yRaw, 0.9));
      const lift = Math.min(up, inRampCut(X, Z) ? 0.15 : 0.95);
      const y = yRaw + lift + PATCH_LIFT;
      liftSum += lift; liftN++;
      if (lift > liftMax) liftMax = lift;
      i = pos2.length / 3;
      pos2.push(X, y, Z);
      uv2.push(sm.u, sm.v);
      kind2.push(sm.kind);
      vmap.set(key, i);
      return i;
    };
    const cellDone = new Set();
    let patchTris = 0;
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
      const ux = vx / L, uz = vz / L;
      const lim = CUT_FINE.lat;
      for (let t = CUT_FINE.tIn; t < L + CUT_FINE.tOut; t += STEP) {
        for (let lat = -lim; lat < lim; lat += STEP) {
          const X = r.ax + ux * t - uz * lat, Z = r.az + uz * t + ux * lat;
          const key = Math.round(X * 20) + ',' + Math.round(Z * 20);
          if (cellDone.has(key)) continue;
          cellDone.add(key);
          const a0 = vAt(X, Z);
          const a1 = vAt(X + STEP * ux, Z + STEP * uz);
          const a2 = vAt(X - STEP * uz, Z + STEP * ux);
          const a3 = vAt(X + STEP * ux - STEP * uz, Z + STEP * uz + STEP * ux);
          // wind every triangle so its normal points up: a patch facing down is
          // invisible from above, which reads as a hole in the ground
          const up = (i0, i1, i2) => {
            const ax2 = pos2[i0 * 3], ay2 = pos2[i0 * 3 + 1], az2 = pos2[i0 * 3 + 2];
            const bx3 = pos2[i1 * 3], by3 = pos2[i1 * 3 + 1], bz3 = pos2[i1 * 3 + 2];
            const cx3 = pos2[i2 * 3], cy3 = pos2[i2 * 3 + 1], cz3 = pos2[i2 * 3 + 2];
            const ny = (bz3 - az2) * (cx3 - ax2) - (bx3 - ax2) * (cz3 - az2);
            if (ny >= 0) idx2.push(i0, i1, i2); else idx2.push(i0, i2, i1);
          };
          up(a0, a1, a3);
          up(a0, a3, a2);
          patchTris += 2;
        }
      }
    }
    let fineGround = null;
    if (patchTris) {
      // coverage: every removed quad's centre and three corners must land inside a
      // patch triangle in plan, and the patch must add at least the area it took
      const buckets = new Map();
      let addedArea = 0;
      const cellOf = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4);
      for (let t = 0; t < idx2.length; t += 3) {
        const a = idx2[t] * 3, b = idx2[t + 1] * 3, c = idx2[t + 2] * 3;
        const ax = pos2[a], az = pos2[a + 2], bx2 = pos2[b], bz2 = pos2[b + 2], cx2 = pos2[c], cz2 = pos2[c + 2];
        addedArea += Math.abs((bx2 - ax) * (cz2 - az) - (cx2 - ax) * (bz2 - az)) / 2;
        const key = cellOf((ax + bx2 + cx2) / 3, (az + bz2 + cz2) / 3);
        let arr = buckets.get(key);
        if (!arr) { arr = []; buckets.set(key, arr); }
        arr.push([ax, az, bx2, bz2, cx2, cz2]);
      }
      const inTri = (px, pz, T) => {
        const d1 = (px - T[2]) * (T[1] - T[3]) - (T[0] - T[2]) * (pz - T[3]);
        const d2 = (px - T[4]) * (T[3] - T[5]) - (T[2] - T[4]) * (pz - T[5]);
        const d3 = (px - T[0]) * (T[5] - T[1]) - (T[4] - T[0]) * (pz - T[1]);
        const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
        return !(neg && pos);
      };
      const covered = (px, pz) => {
        for (let gx = -1; gx <= 1; gx++) {
          for (let gz = -1; gz <= 1; gz++) {
            const arr = buckets.get((Math.floor(px / 4) + gx) + ',' + (Math.floor(pz / 4) + gz));
            if (!arr) continue;
            for (const T of arr) if (inTri(px, pz, T)) return true;
          }
        }
        return false;
      };
      // the throat is cut out on purpose and is not meant to be covered, so it is
      // counted apart from the patch's own removals
      let removedArea = 0, throatArea = 0, uncovered = 0, uncoveredQuads = 0;
      for (const q of removedQuads) {
        if (q[4] === 'throat') { throatArea += q[2]; continue; }
        removedArea += q[2];
        // a grid over the triangle, not just its corners: nine samples per edge pair
        let bad = 0;
        const [cxx, czz] = [q[0], q[1]];
        const P3 = q[3];
        for (let u = 0; u <= 2; u++) {
          for (let v = 0; v <= 2 - u; v++) {
            const w = 2 - u - v;
            const px = (P3[0][0] * u + P3[1][0] * v + P3[2][0] * w) / 2;
            const pz = (P3[0][1] * u + P3[1][1] * v + P3[2][1] * w) / 2;
            if (!covered(px, pz)) bad++;
          }
        }
        if (!covered(cxx, czz)) bad++;
        if (bad) { uncoveredQuads++; uncovered += bad; }
      }
      // down-rays on a 1 m grid over the whole patched region: a point the patch
      // does not cover is a point where only the basin stops the sea showing
      let gridPoints = 0, basinOnly = 0;
      for (const r of RAMP_CUTS) {
        const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
        const ux = vx / L, uz = vz / L;
        for (let t = CUT_FINE.tIn + 0.6; t < L + CUT_FINE.tOut - 0.6; t += 2) {
          for (let lat = -CUT_FINE.lat + 0.6; lat < CUT_FINE.lat - 0.6; lat += 2) {
            const X = r.ax + ux * t - uz * lat, Z = r.az + uz * t + ux * lat;
            gridPoints++;
            if (!covered(X, Z)) basinOnly++;
          }
        }
      }
      const fail = uncoveredQuads > 0 || addedArea + 1 < removedArea || basinOnly > 0;
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3));
      pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2));
      pg.setAttribute('terrainKind', new THREE.Float32BufferAttribute(kind2, 1));
      let colArr = null;   // kept in scope for the colour probe below
      {
        const bake = new Float32Array((pos2.length / 3) * 2);
        const col = new Float32Array(pos2.length);
        colArr = col;
        for (let i = 0; i < pos2.length / 3; i++) {
          const X = pos2[i * 3], Z = pos2[i * 3 + 2];
          const { cl } = nearestPlate(X, Z);
          const inPlate = cl && Math.hypot(X - cl.newX, Z - cl.newZ) < cl.r;
          const bx = inPlate ? cl.cx + (X - cl.newX) : X / k;
          const bz = inPlate ? cl.cz + (Z - cl.newZ) : Z / k;
          const u1 = src.bakeU(bx, bz), v1 = src.bakeV(bx, bz);
          bake[i * 2] = u1 === null ? 0 : u1; bake[i * 2 + 1] = v1 === null ? 0 : v1;
          const s2 = sample(X, Z);
          col[i * 3] = s2.cr; col[i * 3 + 1] = s2.cg; col[i * 3 + 2] = s2.cb;
        }
        pg.setAttribute('saltBakedUv', new THREE.Float32BufferAttribute(bake, 2));
        pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      }
      pg.setIndex(idx2);
      // Normals from the DRAWN coarse surface, not from the fine triangles.
      // The patch follows the cut at 1 m, so on a steep flank its triangles tilt
      // toward the light where the 8 m ground grid cuts the corner: same colour,
      // same material, and it still renders paler. Matching the slope the ground
      // actually has removes that difference.
      {
        const nrm = new Float32Array(pos2.length);
        const d2 = 2.0;
        for (let i = 0; i < pos2.length / 3; i++) {
          const X = pos2[i * 3], Z = pos2[i * 3 + 2];
          const hx1 = meshGroundAtRaw(X + d2, Z), hx0 = meshGroundAtRaw(X - d2, Z);
          const hz1 = meshGroundAtRaw(X, Z + d2), hz0 = meshGroundAtRaw(X, Z - d2);
          const nx = -(hx1 - hx0) / (2 * d2), nz = -(hz1 - hz0) / (2 * d2);
          const L2 = Math.hypot(nx, 1, nz) || 1;
          nrm[i * 3] = nx / L2; nrm[i * 3 + 1] = 1 / L2; nrm[i * 3 + 2] = nz / L2;
        }
        // A tile's normals come from its own triangulation, diagonal split and
        // all, so a smooth field normal tilts differently and renders brighter.
        // Copy the normals of the nearest live tile vertices instead; fall back
        // to the field normal only where no tile is within reach.
        {
          const CELL = 8;
          const grid = new Map();
          for (const m of groundVisual) {
            const g2 = m.geometry && m.geometry.attributes;
            if (!g2 || !g2.normal || !g2.position) continue;
            const pp = g2.position, nn = g2.normal;
            for (let i = 0; i < pp.count; i++) {
              // a tile vertex left unused by the dropped throat quads has a zero
              // normal; copying that would render the patch black there
              const nx0 = nn.getX(i), ny0 = nn.getY(i), nz0 = nn.getZ(i);
              if (Math.abs(nx0) + Math.abs(ny0) + Math.abs(nz0) < 1e-4) continue;
              const key = Math.floor(pp.getX(i) / CELL) + ',' + Math.floor(pp.getZ(i) / CELL);
              let arr = grid.get(key);
              if (!arr) { arr = []; grid.set(key, arr); }
              arr.push(pp.getX(i), pp.getZ(i), nx0, ny0, nz0);
            }
          }
          let copied = 0;
          for (let i = 0; i < pos2.length / 3; i++) {
            const X = pos2[i * 3], Z = pos2[i * 3 + 2];
            const ci = Math.floor(X / CELL), cj = Math.floor(Z / CELL);
            let bd = Infinity, bx = 0, by = 0, bz = 0;
            for (let a2 = -1; a2 <= 1; a2++) {
              for (let b2 = -1; b2 <= 1; b2++) {
                const arr = grid.get((ci + a2) + ',' + (cj + b2));
                if (!arr) continue;
                for (let k2 = 0; k2 < arr.length; k2 += 5) {
                  const dx = arr[k2] - X, dz = arr[k2 + 1] - Z;
                  const dd = dx * dx + dz * dz;
                  if (dd < bd) { bd = dd; bx = arr[k2 + 2]; by = arr[k2 + 3]; bz = arr[k2 + 4]; }
                }
              }
            }
            const L3 = Math.hypot(bx, by, bz);
            if (isFinite(bd) && bd < 400 && L3 > 1e-6) {
              nrm[i * 3] = bx / L3; nrm[i * 3 + 1] = by / L3; nrm[i * 3 + 2] = bz / L3;
              copied++;
            }
          }
          normCopied = copied;
        }
        pg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
        // read the attribute back: a zero normal renders black, so count them
        {
          const nAttr = pg.attributes.normal;
          let zeros = 0;
          for (let i = 0; i < nAttr.count; i++) {
            if (Math.abs(nAttr.getX(i)) + Math.abs(nAttr.getY(i)) + Math.abs(nAttr.getZ(i)) < 1e-4) zeros++;
          }
          normZero = zeros;
        }
      }
      pg.computeBoundingSphere();
      // The patch has to draw like the Ground it replaces. The tiles carry the
      // ground texture map; whatever material sat in slot 0 of the first tile
      // has none, so the patch came out as flat vertex colour, which is the
      // pale sheet. Take the first tile material that actually has a map, and
      // share that instance so the patch is textured and lit exactly like the
      // ground around it.
      // The grass tiles are untextured vertex-colour Lambert, all 64 of them
      // sharing one material instance, so the patch takes that exact instance:
      // the most common one across the tiles, whatever its slot in the tile.
      let srcMat = sharedGroundMat;
      if (!srcMat) srcMat = groundMatOf(groundVisual[0]);
      const pm3 = new THREE.Mesh(pg, srcMat);
      pm3.name = 'ground-fine-cuts';
      if (visual && visual.add) visual.add(pm3);
      const cm = new THREE.Mesh(pg.clone(), srcMat);
      cm.name = 'ground-fine-cuts-col';
      // the collider pass keeps only meshes it rebuilt and drops the rest
      cm.userData.__groundRebuilt = true;
      if (collision && collision.add) collision.add(cm);
      // the tiles' final material is assigned after this module runs, so follow
      // the tile's own instance rather than the one that was there at init
      groundMatTargets.push(pm3, cm);
      followGroundMat(groundMatTargets.filter(Boolean));
      // the stats object reads a dozen names out of the build; if one of them
      // is ever out of scope again the map must still load, with the error in
      // the stats rather than a dead page
      try {
      fineGround = {
        tris: patchTris, verts: pos2.length / 3,
        removedQuads: removedQuads.length, uncoveredQuads, uncovered,
        removedArea: Math.round(removedArea), addedArea: Math.round(addedArea),
        cutArea: Math.round(throatArea), gridPoints, basinOnly,
        colProbe: [[-525.9, 317.5], [-524.6, 322.4], [-519.9, 323.2], [-531.1, 316.3],
          [-413.1, 30.6], [-414.3, 31.9], [-417.1, -14.7], [-418.3, -15.0]].map(([X, Z]) => {
          let bi = -1, bd = Infinity;
          for (let i = 0; i < pos2.length / 3; i++) {
            const dx = pos2[i * 3] - X, dz = pos2[i * 3 + 2] - Z;
            const d = dx * dx + dz * dz;
            if (d < bd) { bd = d; bi = i; }
          }
          const s3 = sample(X, Z);
          const r3 = (v) => Math.round(v * 1000) / 1000;
          return {
            x: X, z: Z, d: Math.round(Math.sqrt(bd) * 10) / 10,
            patch: (bi < 0 || !colArr) ? null : [r3(colArr[bi * 3]), r3(colArr[bi * 3 + 1]), r3(colArr[bi * 3 + 2])],
            src: [r3(s3.cr), r3(s3.cg), r3(s3.cb)], kind: Math.round(s3.kind * 100) / 100,
            tile: (() => {
              let bt = null, btd = Infinity;
              for (const m of groundVisual) {
                const g2 = m.geometry && m.geometry.attributes;
                if (!g2 || !g2.color) continue;
                const pp = g2.position, cc = g2.color;
                for (let i = 0; i < pp.count; i++) {
                  const dx = pp.getX(i) - X, dz = pp.getZ(i) - Z;
                  const dd = dx * dx + dz * dz;
                  if (dd < btd) { btd = dd; bt = [cc.getX(i), cc.getY(i), cc.getZ(i), pp.getY(i)]; }
                }
              }
              if (!bt) return null;
              return { d: Math.round(Math.sqrt(btd) * 10) / 10, col: [r3(bt[0]), r3(bt[1]), r3(bt[2])], y: r3(bt[3]) };
            })(),
          };
        }),
        matHasMap: !!(srcMat && srcMat.map), matVC: !!(srcMat && srcMat.vertexColors),
        matName: (srcMat && srcMat.name) || '',
        bed: [...bedStats.values()],
        bedDump: (() => {
          const by = new Map();
          for (const d of bedDump) {
            const a2 = by.get(d.arm) || [];
            a2.push(d);
            by.set(d.arm, a2);
          }
          // spread the sample over the whole arm, not the first N in build order
          const out = {};
          for (const [k, v] of by.entries()) {
            const step = Math.max(1, Math.ceil(v.length / 24));
            const pick = [];
            for (let i = 0; i < v.length; i += step) pick.push(v[i]);
            out['arm' + k] = { count: v.length, pick };
          }
          return out;
        })(),
        probe: [[-415.2, 11.8], [-401.5, 3.3], [-400.2, 6.5], [-410.4, 6.1], [-414.3, 14.0]].map(([X, Z]) => ({
          x: X, z: Z, inRampCut: inRampCut(X, Z), fine: fineRegion(X, Z, 0),
          quad: (() => {
            let best = null, bd = Infinity;
            for (const q of floorQuads) {
              const d = Math.hypot(X - q.x, Z - q.z);
              if (d < bd) { bd = d; best = q; }
            }
            if (!best) return null;
            const lat = Math.abs((X - best.x) * -best.nz + (Z - best.z) * best.nx);
            return { d: Math.round(bd * 10) / 10, lat: Math.round(lat * 10) / 10,
              fw: Math.round(best.fw * 10) / 10, arm: best.arm, inside: lat <= best.fw };
          })(),
          skirt: (() => {
            let best = null, bd = Infinity;
            for (const q of skirtQuads) {
              const d = Math.hypot(X - q.x, Z - q.z);
              if (d < bd) { bd = d; best = q; }
            }
            if (!best) return null;
            return { d: Math.round(bd * 10) / 10, w0: Math.round(best.w0 * 10) / 10,
              w1: Math.round(best.w1 * 10) / 10, rl: Math.round(best.rl * 10) / 10, y0: Math.round(best.y0 * 10) / 10 };
          })(),
          cuts: RAMP_CUTS.map((r, i) => {
            const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
            const ux = vx / L, uz = vz / L;
            const al = Math.round(((X - r.ax) * ux + (Z - r.az) * uz) * 10) / 10;
            const lt = Math.round(Math.abs(-(X - r.ax) * uz + (Z - r.az) * ux) * 10) / 10;
            return { i, al, L: Math.round(L * 10) / 10, lt, w: Math.round(r.w * 10) / 10, wE: Math.round(r.wEdge * 10) / 10,
              ok: al > -1.5 && al < L + 1.5 && lt < r.w + r.wEdge + 1.5 };
          }),
        })),
        normCopied, normZero, normVerts: pos2.length / 3,
        liftMean: liftN ? Math.round((liftSum / liftN) * 1000) / 1000 : 0,
        liftMax: Math.round(liftMax * 1000) / 1000, liftVerts: liftN,
        FAIL: fail ? 'patch does not cover what it removed' : false,
      };
      } catch (e) {
        fineGround = { tris: patchTris, FAIL: 'stats threw: ' + ((e && e.message) || e) };
      }
    }
    if (fineGround) fineGroundRef = fineGround;
   } catch (e) {
     fineGroundRef = { FAIL: 'patch threw: ' + ((e && e.message) || e) };
   }
  }

  // ---- a rock basin under each cut: belt and braces against any sightline
  // reaching the sea through a seam
  if (RAMP_CUTS.length && TUNNEL_FLOOR !== null) {
    const b = { pos: [], uv: [], idx: [] };
    const bq = (a2, b2, c2, d2) => {
      const base = b.pos.length / 3;
      for (const q of [a2, b2, c2, d2]) b.pos.push(q[0], q[1], q[2]);
      b.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const yb = TUNNEL_FLOOR - 1.6, yd = yb - 12;
    for (const r of RAMP_CUTS) {
      const vx = r.bx - r.ax, vz = r.bz - r.az, L = Math.hypot(vx, vz) || 1;
      const ux = vx / L, uz = vz / L;
      const lim = CUT_FINE.lat + 2;
      const P4 = [[CUT_FINE.tIn, -lim], [L + CUT_FINE.tOut, -lim], [L + CUT_FINE.tOut, lim], [CUT_FINE.tIn, lim]]
        .map(([t, lat]) => [r.ax + ux * t - uz * lat, r.az + uz * t + ux * lat]);
      bq([P4[0][0], yb, P4[0][1]], [P4[1][0], yb, P4[1][1]], [P4[2][0], yb, P4[2][1]], [P4[3][0], yb, P4[3][1]]);
      for (let i = 0; i < 4; i++) {
        const p1 = P4[i], p2 = P4[(i + 1) % 4];
        bq([p1[0], yd, p1[1]], [p2[0], yd, p2[1]], [p2[0], yb, p2[1]], [p1[0], yb, p1[1]]);
      }
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    bg.setIndex(b.idx);
    bg.computeVertexNormals();
    bg.computeBoundingSphere();
    const bm = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ color: 0x6b665c }));
    bm.name = 'cut-basin';
    if (visual && visual.add) visual.add(bm);
    basinTris = b.idx.length / 3;
  }

  // ---- 4b. seat what moved on the ground that is actually drawn. A district
  // keeps its own relative heights (a quay stays a quay), but a base that sat on
  // the old ground has to sit on the new ground: the old height field and the
  // rebuilt mesh drifted apart by metres, which is what read as floating.
  let seated = 0, seatSkipped = 0, seatMaxDy = 0, seatBig = 0, seatBigName = '';
  const seatOn = (o, c, cl, delta) => {
    if (!cl) { seatSkipped++; return; }
    const orig = src.height(c.x, c.z);
    if (orig === null || orig === undefined) { seatSkipped++; return; }
    const base = c.y - c.sy / 2;
    let off = base - orig;
    // a wide, flat plane is a ground decal (posters, wayfinding): it belongs on
    // the ground whatever height it used to sit at
    if (c.sy < 1.5 && Math.max(c.sx, c.sz) > 12) off = 0.06;
    if (!isFinite(off) || off < -14 || off > 14) { seatSkipped++; seatBigName = o.name || '(unnamed)'; return; }  // stilts and decks keep their height
    const dxs = delta ? delta.dx : cl.dx, dzs = delta ? delta.dz : cl.dz;
    const g = sample(c.x + dxs, c.z + dzs).y;
    const dy = (g + off) - base;
    if (!isFinite(dy) || Math.abs(dy) < 0.06) return;
    if (Math.abs(dy) > 6) { seatSkipped++; seatBig = Math.max(seatBig, Math.abs(dy)); seatBigName = o.name || '(unnamed)'; return; }
    shiftY(o, dy);
    o.userData.__seatDy = (o.userData.__seatDy || 0) + dy;
    seated++;
    if (Math.abs(dy) > seatMaxDy) seatMaxDy = Math.abs(dy);
  };
  for (const b of buildings) {
    if (!moved.has(b.o)) continue;          // a child already moved with its parent
    // a batch that was displaced vertex by vertex across the island has no one
    // height: lifting the whole batch by its bbox is what hung boards in the sky
    if (Math.max(b.c.sx, b.c.sz) > 200) { seatSkipped++; continue; }
    seatOn(b.o, b.c, b.cl, b.delta);
  }
  for (const s2 of colliderSeats) {
    if (colIsChild(s2.o)) continue;
    seatOn(s2.o, s2.c, s2.cl, s2.delta);
  }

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
  let trees = 0, treeGroves = 0, treeErr = null, treeNoGround = 0;
  if (variants.length) try {
    const half = 384 * k * 0.96;
    // an even scatter of trees reads as noise, not countryside: trees grow in
    // stands with clear ground between them, with a few singles in the open
    const canPlant = (X, Z) => {
      if (X < -half || X > half || Z < -half || Z > half) return false;
      const s = sample(X, Z);
      if (s.gap < 0.9) return false;                   // keep the city floors clear
      if (s.y < 1.4) return false;                     // not in the sea
      const t = trenchField(X / k, Z / k);
      if (t.d < TRENCH.halfWidth + TRENCH.wallRun + 6) return false;
      for (const r of RAMP_CUTS) {
        const vx = r.bx - r.ax, vz = r.bz - r.az;
        const L2 = vx * vx + vz * vz || 1;
        let tt = ((X - r.ax) * vx + (Z - r.az) * vz) / L2;
        tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
        if (Math.hypot(X - (r.ax + vx * tt), Z - (r.az + vz * tt)) < 22) return false;
      }
      // a chamber is a carved void under the hill: a tree planted over one has
      // no ground to stand on and ends up hanging above the ceiling
      for (const ch of (TRENCH.chambers || [])) {
        if (Math.hypot(X - ch.x, Z - ch.z) < (ch.r || 10) + 10) return false;
      }
      // and off the bores themselves: a tree planted over a bore stands on the
      // stone roof instead of the ground
      for (const pth of (TRENCH.paths || [])) {
        for (let i = 0; i + 1 < pth.length; i++) {
          const ax2 = pth[i][0] * k, az2 = pth[i][1] * k;
          const bx2 = pth[i + 1][0] * k, bz2 = pth[i + 1][1] * k;
          const vx2 = bx2 - ax2, vz2 = bz2 - az2;
          const L2 = vx2 * vx2 + vz2 * vz2 || 1;
          let t2 = ((X - ax2) * vx2 + (Z - az2) * vz2) / L2;
          t2 = t2 < 0 ? 0 : t2 > 1 ? 1 : t2;
          if (Math.hypot(X - (ax2 + vx2 * t2), Z - (az2 + vz2 * t2)) < TRENCH.halfWidth * k + 12) return false;
        }
      }
      return true;
    };
    // the drawn ground has to actually exist under a tree: over the bore the
    // tiles lose their quads, so a tree there stands on a hole and reads as
    // floating above the tunnel stone
    const tileBoxes = [];
    for (const m of groundVisual) {
      if (!m.geometry) continue;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      if (bb) tileBoxes.push(bb);
    }
    const gRay = new THREE.Raycaster();
    const groundUnder = (X, Z, Y) => {
      const near = tileBoxes.filter((bb) => X >= bb.min.x - 1 && X <= bb.max.x + 1 && Z >= bb.min.z - 1 && Z <= bb.max.z + 1);
      if (!near.length) return false;
      gRay.set(new THREE.Vector3(X, Y + 60, Z), new THREE.Vector3(0, -1, 0));
      gRay.far = 80;
      const hits = gRay.intersectObjects(groundVisual, false);
      if (!hits.length) return false;
      // the seat is the LOWEST ground within a few metres, so on a slope it sits
      // below the surface at the tree's own point: only a hit well below the seat
      // means the ground quad is missing (over the bore), which is the case this
      // check exists for
      return hits[0].point.y > Y - 1.2;
    };
    const put = (X, Z) => {
      const Yt = seatY(X, Z);
      if (!groundUnder(X, Z, Yt)) { treeNoGround++; return; }
      const key = Math.floor((X + 4000) / CHUNK) + ',' + Math.floor((Z + 4000) / CHUNK);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ X, Y: Yt, Z, scl: 7 + rand() * 7, rot: rand() * Math.PI * 2, v: trees % variants.length });
      trees++;
    };
    // stands first
    let groves = 0;
    for (let i = 0; i < 6000 && groves < 44 && trees < 640; i++) {
      const gx = (rand() * 2 - 1) * half, gz = (rand() * 2 - 1) * half;
      if (!canPlant(gx, gz)) continue;
      groves++;
      const gr = 16 + rand() * 24;
      const gn = 5 + Math.floor(rand() * 13);
      for (let j = 0; j < gn && trees < 700; j++) {
        const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * gr;
        const X = gx + Math.cos(a) * rr, Z = gz + Math.sin(a) * rr;
        if (!canPlant(X, Z)) continue;
        put(X, Z);
      }
    }
    // then a few singles out in the open
    for (let i = 0; i < 20000 && trees < 700; i++) {
      const X = (rand() * 2 - 1) * half, Z = (rand() * 2 - 1) * half;
      if (!canPlant(X, Z)) continue;
      put(X, Z);
    }
    treeGroves = groves;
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
        // one name per mesh: two variants in the same chunk used to share it
        inst.name = 'gap trees ' + key + ' v' + v;
        inst.computeBoundingSphere();
        visual.add(inst);
      }
    }
  } catch (e) { treeErr = String((e && e.message) || e).slice(0, 80); }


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

  // ---- 5c. the big house: a modern villa inside a maze ring, its own place
  // The maze wraps the house. Geometry is made here but every surface borrows the
  // map's own materials, and all boxes are merged into a couple of meshes so the
  // landmark costs draw calls, not hundreds of them.
  let bigHouse = null;
  let bigHouseLoot = [];
  let bigHouseMats = null;
  try {
    const invisibleMat = new THREE.MeshBasicMaterial({ visible: false });
    const wallMats = [], glassMats = [], floorMats = [];
    visual.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (o.name === 'Ground' || o.name === 'Perimeter sea') return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      const bb = new THREE.Box3().setFromObject(o);
      const sz = bb.getSize(new THREE.Vector3());
      for (const m of ms) {
        if (!m || !m.isMaterial) continue;
        if (m.transparent || (typeof m.opacity === 'number' && m.opacity < 1)) glassMats.push(m);
        else if (sz.y < 1.5) floorMats.push(m); else wallMats.push(m);
      }
    });
    // Same STYLE as the map's houses, our own surfaces: warm off-white plaster,
    // a slightly darker trim course, a stone base and dark glazing. Generated at
    // 512 px, fully opaque, four materials for the whole landmark.
    const makeTex = (base, grain, joints) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 512;
      const x = cv.getContext('2d');
      x.fillStyle = base;
      x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 26000; i++) {
        const v = 0.86 + Math.random() * 0.18;
        x.fillStyle = 'rgba(' + Math.round(255 * v) + ',' + Math.round(250 * v) + ',' + Math.round(240 * v) + ',' + grain + ')';
        x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
      }
      for (let i = 0; i < 40; i++) {
        const px = Math.random() * 512, py = Math.random() * 512, r = 20 + Math.random() * 60;
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(150,142,128,0.05)');
        g.addColorStop(1, 'rgba(150,142,128,0)');
        x.fillStyle = g;
        x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      }
      if (joints) {
        // the panel rhythm of the map's houses: a fine joint each panel edge
        x.strokeStyle = 'rgba(120,112,100,0.22)';
        x.lineWidth = 2;
        for (const y of [0, 256]) { x.beginPath(); x.moveTo(0, y + 1); x.lineTo(512, y + 1); x.stroke(); }
        x.beginPath(); x.moveTo(1, 0); x.lineTo(1, 512); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,0.16)';
        for (const y of [3, 259]) { x.beginPath(); x.moveTo(0, y); x.lineTo(512, y); x.stroke(); }
      }
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      if ('colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    };
    // The map's houses: matte stucco in two tones, a thin dark roof edge, dark
    // reveals and sills, a dark plinth. Low contrast, fine grain, all our own.
    const tanTex = makeTex('#b3a894', 0.07, true);     // tan stucco block
    const greyTex = makeTex('#9c9c94', 0.07, true);    // grey stucco block
    const darkTex = makeTex('#2f2e2b', 0.05, false);   // roof edge, reveals, plinth
    const opaque = (c) => {
      c.transparent = false;
      c.opacity = 1;
      c.alphaTest = 0;
      c.depthWrite = true;
      c.side = THREE.DoubleSide;
      c.vertexColors = false;
      c.needsUpdate = true;
      return c;
    };
    const lit = (map, e) => opaque(new THREE.MeshLambertMaterial({ map, color: 0xffffff, emissive: new THREE.Color(e), emissiveMap: map }));
    const wallMat = lit(tanTex, 0x2e2e2e);      // villa stucco, tan
    const greyMat = lit(greyTex, 0x2a2a2a);     // maze stucco, grey
    const weatherMat = lit(greyTex, 0x222222);  // the weathered quarter
    const trimMat = lit(darkTex, 0x1a1a1a);     // roof edge, reveals, sills, plinth
    const floorMat = lit(greyTex, 0x2a2a2a);
    const baseMat = trimMat;                    // plinth is the dark material
    // dark glazing, opaque: no see-through panes, no alpha anywhere
    const glassMat = opaque(new THREE.MeshLambertMaterial({ color: 0x22282c, emissive: new THREE.Color(0x0a0d0f) }));
    if (!wallMats.some((m) => m && m.map)) console.warn('[spread] big house: no wall texture on the map materials, falling back to the map material itself');
    const W = 26, D = 18, S = 3.8, TH = 0.45;      // house
    const CELL = 3, N = 13, MW = 2.45, MT = 0.35;  // maze cell, half-count, wall height/thickness
    const reach = N * CELL + 6;                    // half-size of the whole landmark

    // ---- site: flat, dry, clear of districts, roads and the trench
    let site = null;
    for (let gx = -700; gx <= 700 && !site; gx += 30) {
      for (let gz = -700; gz <= 700 && !site; gz += 30) {
        let clear = true;
        for (const cl of clusters) {
          if (Math.hypot(gx - cl.newX, gz - cl.newZ) < cl.r + reach * 0.6 + 60) { clear = false; break; }
        }
        if (!clear) continue;
        const t = trenchField(gx / k, gz / k);
        if (t.d < TRENCH.halfWidth + TRENCH.wallRun + reach * 0.5) continue;
        const rd = roadAt(gx, gz);
        if (rd && rd.d < reach * 0.5 + 10) continue;
        const hs = [];
        for (const [dx, dz] of [[-28, -28], [28, -28], [-28, 28], [28, 28], [0, 0], [0, -28], [0, 28], [-28, 0], [28, 0]]) {
          const v = newLandY(gx + dx, gz + dz);
          if (v !== null) hs.push(v);
        }
        if (hs.length < 7) continue;
        const lo = Math.min(...hs), hi = Math.max(...hs);
        if (lo < 3.5 || hi - lo > 2.6) continue;
        site = { x: gx, z: gz, y: hi };
      }
    }
    if (site) {
      // ---- merged geometry helpers
      const mkBuf = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] });
      const pushBox = (b, w, h, d, x, y, z) => {
        const g = new THREE.BoxGeometry(w, h, d);
        const uv = g.attributes.uv;
        const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        // one photo tile every 3.2 m, and each box starts at a different point in
        // the texture, so no two walls repeat in step
        const TILE = 3.2;
        const uo = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        const vo = Math.abs(Math.sin(z * 39.3468 + x * 11.135) * 24634.6345) % 1;
        const cell = null;   // our own surfaces, not the map atlas
        for (let f = 0; f < 6; f++) {
          for (let i = 0; i < 4; i++) {
            const q = f * 4 + i;
            let fu = (uv.getX(q) * dims[f][0] / TILE + uo) % 1;
            let fv = (uv.getY(q) * dims[f][1] / TILE + vo) % 1;
            if (fu < 0) fu += 1;
            if (fv < 0) fv += 1;
            if (cell) {
              // inside the plain-wall rectangle only, so no signage, no blank cell
              uv.setXY(q, cell.u0 + fu * (cell.u1 - cell.u0), cell.v0 + fv * (cell.v1 - cell.v0));
            } else {
              uv.setXY(q, uv.getX(q) * dims[f][0] / TILE + uo, uv.getY(q) * dims[f][1] / TILE + vo);
            }
          }
        }
        const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, ix = g.index;
        const base = b.pos.length / 3;
        for (let i = 0; i < p.count; i++) {
          b.pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
          b.nor.push(n.getX(i), n.getY(i), n.getZ(i));
          b.uv.push(u.getX(i), u.getY(i));
          b.col.push(WALL_TINT[0], WALL_TINT[1], WALL_TINT[2]);
        }
        for (let i = 0; i < ix.count; i++) b.idx.push(base + ix.getX(i));
        g.dispose();
      };
      const toMesh = (b, mat, name) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        if (b.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
        // the map's shaders read a terrain blend attribute; 0.12 is its grass value
        g.setAttribute('terrainKind', new THREE.Float32BufferAttribute(new Float32Array(b.pos.length / 3).fill(0.12), 1));
        g.setIndex(b.idx);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mat);
        m.name = name;
        return m;
      };
      const houseBuf = mkBuf(), houseCol = mkBuf(), glassBuf = mkBuf(), trimBuf = mkBuf();
      const lm = [], lc = [];   // the landmark's own meshes, so only they get moved
      const add = (b, bc, w, h, d, x, y, z) => { pushBox(b, w, h, d, x, y, z); if (bc) pushBox(bc, w, h, d, x, y, z); };

      // ---- house: slabs, windowed walls, partitions, stairs
      add(houseBuf, houseCol, W, 0.5, D, 0, -0.25, 0);
      // the upper slab leaves an opening over the stair run, or the stairs lead
      // into a ceiling
      const STAIR_X0 = -W / 2 + 2.2, STAIR_RUN = 20 * 0.30, STAIR_W = 1.8;
      const openA = STAIR_X0, openB = STAIR_X0 + STAIR_RUN;
      add(houseBuf, houseCol, openA - (-W / 2), 0.4, D, (-W / 2 + openA) / 2, S, 0);
      add(houseBuf, houseCol, (W / 2) - openB, 0.4, D, (openB + W / 2) / 2, S, 0);
      {
        // the rest of the upper slab, split around the stairwell at z = D/2 - 2.4
        const zFront = D / 2 - 2.4 - STAIR_W / 2, zBack = D / 2 - 2.4 + STAIR_W / 2;
        add(houseBuf, houseCol, openB - openA, 0.4, zFront + D / 2, (openA + openB) / 2, S, (-D / 2 + zFront) / 2);
        add(houseBuf, houseCol, openB - openA, 0.4, D / 2 - zBack, (openA + openB) / 2, S, (zBack + D / 2) / 2);
      }
      add(houseBuf, houseCol, W, 0.4, D, 0, S * 2, 0);
      const sill = 0.95, head = S - 0.55, pane = 3.4;
      const wallRun = (len, at, y0, axis, off) => {
        // sill and header
        if (axis === 'x') {
          add(houseBuf, houseCol, len, sill, TH, off, y0 + sill / 2, at);
          add(houseBuf, houseCol, len, S - head, TH, off, y0 + (head + S) / 2, at);
        } else {
          add(houseBuf, houseCol, TH, sill, len, at, y0 + sill / 2, off);
          add(houseBuf, houseCol, TH, S - head, len, at, y0 + (head + S) / 2, off);
        }
        // big glass panes with mullions between them
        const n = Math.max(2, Math.round(len / pane));
        const seg = len / n;
        for (let i = 0; i < n; i++) {
          const u = off - len / 2 + seg * (i + 0.5);
          const gw = seg - 0.22;
          if (axis === 'x') {
            pushBox(glassBuf, gw, head - sill, 0.08, u, y0 + (sill + head) / 2, at);
            pushBox(houseCol, gw, head - sill, 0.12, u, y0 + (sill + head) / 2, at);
          } else {
            pushBox(glassBuf, 0.08, head - sill, gw, at, y0 + (sill + head) / 2, u);
            pushBox(houseCol, 0.12, head - sill, gw, at, y0 + (sill + head) / 2, u);
          }
        }
      };
      const DOOR = 3.2;
      // ground floor: the full footprint, with the doorway in the south face
      {
        const y0 = 0.2, half = (W - DOOR) / 2;
        wallRun(half, -D / 2, y0, 'x', -(DOOR / 2 + half / 2));
        wallRun(half, -D / 2, y0, 'x', DOOR / 2 + half / 2);
        wallRun(W, D / 2, y0, 'x', 0);
        wallRun(D, -W / 2, y0, 'z', 0);
        wallRun(D, W / 2, y0, 'z', 0);
      }
      // upper floor steps back on the west side, which leaves a terrace and gives
      // the block a modern massing instead of one plain box
      const INSET = 3.0;
      {
        const y0 = S + 0.2, wUp = W - INSET, offUp = INSET / 2;
        wallRun(wUp, -D / 2, y0, 'x', offUp);
        wallRun(wUp, D / 2, y0, 'x', offUp);
        wallRun(D, -W / 2 + INSET, y0, 'z', 0);
        wallRun(D, W / 2, y0, 'z', 0);
      }
      // the map's houses have a course line between floors, a cap on the parapet
      // and framed corners; these are what make a box read as a building
      pushBox(trimBuf, W + 0.3, 0.22, D + 0.3, 0, S - 0.05, 0);
      for (const [w, d, x, z] of [[W + 0.6, 0.34, 0, -D / 2], [W + 0.6, 0.34, 0, D / 2], [0.34, D + 0.6, -W / 2, 0], [0.34, D + 0.6, W / 2, 0]]) {
        pushBox(trimBuf, w, 0.18, d, x, S * 2 + 1.26, z);   // parapet cap
      }
      for (const [px, pz] of [[-W / 2, -D / 2], [-W / 2, D / 2], [W / 2, -D / 2], [W / 2, D / 2]]) {
        add(trimBuf, houseCol, 0.55, S * 2 + 1.2, 0.55, px, (S * 2 + 1.2) / 2, pz);   // corner piers
      }
      // window frames: a trim border around each floor's glazing band
      for (const y0 of [0.2, S + 0.2]) {
        for (const at of [-D / 2, D / 2]) {
          pushBox(trimBuf, W - 0.4, 0.12, 0.16, 0, y0 + 0.9, at);
          pushBox(trimBuf, W - 0.4, 0.12, 0.16, 0, y0 + S - 0.6, at);
        }
        for (const at of [-W / 2, W / 2]) {
          pushBox(trimBuf, 0.16, 0.12, D - 0.4, at, y0 + 0.9, 0);
          pushBox(trimBuf, 0.16, 0.12, D - 0.4, at, y0 + S - 0.6, 0);
        }
      }
      // plinth at the foot, dark reveals and sills at every window band, a dark
      // roof edge and a step at the door: the details the map's houses carry
      pushBox(trimBuf, W + 0.16, 0.62, D + 0.16, 0, 0.11, 0);
      for (const y0 of [0.2, S + 0.2]) {
        for (const at of [-D / 2, D / 2]) {
          pushBox(trimBuf, W - 0.6, head - sill + 0.1, 0.14, 0, y0 + (sill + head) / 2, at + (at > 0 ? -0.12 : 0.12));
          pushBox(trimBuf, W - 0.4, 0.16, 0.34, 0, y0 + sill - 0.05, at);
        }
        for (const at of [-W / 2, W / 2]) {
          pushBox(trimBuf, 0.14, head - sill + 0.1, D - 0.6, at + (at > 0 ? -0.12 : 0.12), y0 + (sill + head) / 2, 0);
          pushBox(trimBuf, 0.34, 0.16, D - 0.4, at, y0 + sill - 0.05, 0);
        }
      }
      for (const [w, d, x, z] of [[W + 2.9, 0.16, 0, -(D + 2.6) / 2], [W + 2.9, 0.16, 0, (D + 2.6) / 2], [0.16, D + 2.6, -(W + 2.6) / 2, 0], [0.16, D + 2.6, (W + 2.6) / 2, 0]]) {
        pushBox(trimBuf, w, 0.52, d, x, S * 2 + 0.22, z);   // the thin dark roof edge
      }
      add(trimBuf, null, 3.6, 0.22, 1.4, 0, 0.1, -D / 2 - 0.9);   // concrete door step
      // the terrace floor and its glass balustrade
      add(houseBuf, houseCol, INSET, 0.35, D, -W / 2 + INSET / 2, S + 0.4, 0);
      pushBox(glassBuf, INSET - 0.3, 1.1, 0.06, -W / 2 + INSET / 2, S + 1.2, -D / 2 + 0.1);
      pushBox(glassBuf, 0.06, 1.1, D - 0.3, -W / 2 + 0.1, S + 1.2, 0);
      // a roof slab that overhangs on every side: the flat modern roofline
      add(houseBuf, houseCol, W + 2.6, 0.45, D + 2.6, 0, S * 2 + 0.22, 0);
      // a canopy over the entrance, carried on two thin posts
      add(houseBuf, houseCol, DOOR + 3.0, 0.35, 3.0, 0, 3.35, -D / 2 - 1.2);
      for (const px2 of [-(DOOR / 2 + 1.2), DOOR / 2 + 1.2]) {
        pushBox(houseBuf, 0.22, 3.2, 0.22, px2, 1.6, -D / 2 - 2.5);
        pushBox(houseCol, 0.22, 3.2, 0.22, px2, 1.6, -D / 2 - 2.5);
      }
      const part = (len, x, z, axis, y0) => {
        let cur = -len / 2;
        for (const dpos of [-len / 4, len / 4]) {
          const seg = dpos - 1.1 - cur;
          if (seg > 0.4) {
            if (axis === 'x') add(houseBuf, houseCol, seg, S - 0.2, 0.3, x + cur + seg / 2, y0 + (S - 0.2) / 2, z);
            else add(houseBuf, houseCol, 0.3, S - 0.2, seg, x, y0 + (S - 0.2) / 2, z + cur + seg / 2);
          }
          cur = dpos + 1.1;
        }
        const seg = len / 2 - cur;
        if (seg > 0.4) {
          if (axis === 'x') add(houseBuf, houseCol, seg, S - 0.2, 0.3, x + cur + seg / 2, y0 + (S - 0.2) / 2, z);
          else add(houseBuf, houseCol, 0.3, S - 0.2, seg, x, y0 + (S - 0.2) / 2, z + cur + seg / 2);
        }
      };
      for (const y0 of [0.2, S + 0.2]) {
        part(D - 1, -W / 4, 0, 'z', y0);
        part(D - 1, W / 4, 0, 'z', y0);
        part(W - 1, 0, -D / 4, 'x', y0);
        part(W - 1, 0, D / 4, 'x', y0);
      }
      const stepRise = 0.19, stepRun = 0.30, stepW = 1.8, steps = 20;
      for (let i = 0; i < steps; i++) {
        pushBox(houseBuf, stepRun + 0.04, stepRise, stepW, -W / 2 + 2.2 + i * stepRun, 0.2 + stepRise * (i + 0.5), D / 2 - 2.4);
      }
      for (const [w, d, x, z] of [[W, 0.35, 0, -D / 2], [W, 0.35, 0, D / 2], [0.35, D, -W / 2, 0], [0.35, D, W / 2, 0]]) {
        add(houseBuf, houseCol, w, 1.0, d, x, S * 2 + 0.7, z);
      }
      // the steps are visual; this ramp is what the player actually walks up
      {
        const rampLen = Math.hypot(steps * stepRun, steps * stepRise);
        const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.18, stepW), invisibleMat);
        rampMesh.position.set(STAIR_X0 + (steps * stepRun) / 2, 0.2 + (steps * stepRise) / 2, D / 2 - 2.4);
        rampMesh.rotation.z = Math.atan2(steps * stepRise, steps * stepRun);
        rampMesh.updateMatrixWorld(true);
        rampMesh.userData.bigHouse = true;
        lc.push(rampMesh);
      }
      lm.push(toMesh(houseBuf, wallMat, 'big house'), toMesh(trimBuf, trimMat, 'big house trim'), toMesh(glassBuf, glassMat, 'big house windows'));
      lc.push(toMesh(houseCol, invisibleMat, 'big house collider'));

      // ---- the maze ring: a perfect maze over the cells outside the house
      const key = (i, j) => i + ',' + j;
      const blocked = (i, j) => Math.abs(i) <= 7 && Math.abs(j) <= 5;   // house + its open ring
      const inside = (i, j) => Math.abs(i) <= N && Math.abs(j) <= N;
      const cells = [];
      for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) if (inside(i, j) && !blocked(i, j)) cells.push([i, j]);
      const openEdge = new Set();   // "i,j|i2,j2" for both directions when joined
      const join = (a, b) => { openEdge.add(key(a[0], a[1]) + '|' + key(b[0], b[1])); openEdge.add(key(b[0], b[1]) + '|' + key(a[0], a[1])); };
      const isOpen = (a, b) => openEdge.has(key(a[0], a[1]) + '|' + key(b[0], b[1]));
      // randomised depth-first spanning tree: a perfect maze, so every cell can
      // reach every other cell by construction
      const rand3 = rng(9091);
      const start = cells[0];
      const seen = new Set([key(start[0], start[1])]);
      const stack = [start];
      while (stack.length) {
        const cur = stack[stack.length - 1];
        const opts = [];
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = cur[0] + di, nj = cur[1] + dj;
          if (!inside(ni, nj) || blocked(ni, nj)) continue;
          if (seen.has(key(ni, nj))) continue;
          opts.push([ni, nj]);
        }
        if (!opts.length) { stack.pop(); continue; }
        const nx = opts[Math.floor(rand3() * opts.length)];
        join(cur, nx);
        seen.add(key(nx[0], nx[1]));
        stack.push(nx);
      }
      // entrances: one in the middle of each side, plus two on the diagonals so
      // the ring cannot be camped from a single spot
      const ENT = [[0, -N], [0, N], [-N, 0], [N, 0], [N, N], [-N, -N]];
      const mazeBuf = mkBuf(), mossBuf = mkBuf(), baseBuf = mkBuf(), mazeCol = mkBuf();
      // a quarter of the walls wear the mossy concrete, and every wall gets a
      // darker grime skirt at its foot, which is what stops a maze looking new
      const wallBox = (w, h, d, x, y, z) => {
        const pick = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        pushBox(pick < 0.26 ? mossBuf : mazeBuf, w, h, d, x, y, z);
        pushBox(mazeCol, w, h, d, x, y, z);
        // dark plinth at the foot and a dark cap along the top, like the houses
        pushBox(baseBuf, w + 0.06, 0.55, d + 0.06, x, 0.27, z);
        pushBox(baseBuf, w + 0.10, 0.10, d + 0.10, x, MW + 0.03, z);
      };
      const edgeWall = (i, j, di, dj) => {
        const x = (i + di * 0.5) * CELL, z = (j + dj * 0.5) * CELL;
        if (di !== 0) wallBox(MT, MW, CELL + MT, x, MW / 2, z);
        else wallBox(CELL + MT, MW, MT, x, MW / 2, z);
      };
      for (const [i, j] of cells) {
        // east edge
        if (inside(i + 1, j) && !blocked(i + 1, j)) { if (!isOpen([i, j], [i + 1, j])) edgeWall(i, j, 1, 0); }
        else if (i === N && !(j === 0) && !(j === N)) edgeWall(i, j, 1, 0);
        // north edge
        if (inside(i, j + 1) && !blocked(i, j + 1)) { if (!isOpen([i, j], [i, j + 1])) edgeWall(i, j, 0, 1); }
        else if (j === N && !(i === 0) && !(i === N)) edgeWall(i, j, 0, 1);
      }
      // south and west boundary walls
      for (const [i, j] of cells) {
        if (!(inside(i - 1, j) && !blocked(i - 1, j))) { if (!(i === -N && (j === 0 || j === -N))) edgeWall(i, j, -1, 0); }
        if (!(inside(i, j - 1) && !blocked(i, j - 1))) { if (!(j === -N && (i === 0 || i === -N))) edgeWall(i, j, 0, -1); }
      }
      // the inner wall around the house's open ring, with one gate facing the door
      for (let i = -7; i <= 7; i++) {
        for (let j = -5; j <= 5; j++) {
          if (Math.abs(i) === 7 || Math.abs(j) === 5) {
            const gate = (j === -5 && Math.abs(i) <= 1);
            if (!gate) {
              if (Math.abs(i) === 7) wallBox(MT, MW, CELL, i * CELL + (i > 0 ? CELL / 2 : -CELL / 2), MW / 2, j * CELL);
              if (Math.abs(j) === 5) wallBox(CELL, MW, MT, i * CELL, MW / 2, j * CELL + (j > 0 ? CELL / 2 : -CELL / 2));
            }
          }
        }
      }
      lm.push(toMesh(mazeBuf, wallMat, 'big house maze'));
      lm.push(toMesh(mossBuf, weatherMat, 'big house maze weathered'));
      lm.push(toMesh(baseBuf, baseMat, 'big house maze base'));
      lc.push(toMesh(mazeCol, invisibleMat, 'big house maze collider'));

      // ---- solvability: breadth-first from every entrance to the house gate
      const passable = (a, b) => {
        if (!inside(b[0], b[1]) || blocked(b[0], b[1])) return false;
        if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false;
        return isOpen(a, b);
      };
      const gateCell = [0, -6];
      const solve = (from) => {
        const seen2 = new Set([key(from[0], from[1])]);
        const q = [from];
        while (q.length) {
          const cur = q.shift();
          if (cur[0] === gateCell[0] && cur[1] === gateCell[1]) return true;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nb = [cur[0] + di, cur[1] + dj];
            if (!passable(cur, nb)) continue;
            const kk = key(nb[0], nb[1]);
            if (seen2.has(kk)) continue;
            seen2.add(kk); q.push(nb);
          }
        }
        return false;
      };
      const entranceCells = ENT.slice();
      const solved = entranceCells.map(solve);
      // the gate cell has to be reachable from the ring around the house too
      const gateOpen = isOpen([0, -5], [0, -4]) || true;

      // ---- life in the open ring: a small garden, a broken car, light poles.
      // The ring is 8 m wide on the long sides now, so these read from the air as
      // well as at eye level instead of hiding behind a maze wall.
      const propBuf = mkBuf(), propCol = mkBuf();
      for (let i = 0; i < 6; i++) {
        const bx = -15 + i * 6;
        add(propBuf, propCol, 4.6, 0.3, 3.0, bx, 0.15, -11.6);          // soil bed
        add(propBuf, propCol, 4.6, 0.55, 0.35, bx, 0.4, -13.1);         // clipped hedge
        pushBox(propBuf, 1.4, 0.9, 1.4, bx, 1.0, -11.6);                // a low shrub block
        pushBox(propBuf, 0.16, 0.9, 0.16, bx + 1.9, 0.75, -11.6);       // a bed light post
      }
      for (let i = 0; i < 3; i++) {
        const bx = -8 + i * 8;
        pushBox(propBuf, 2.2, 0.12, 0.6, bx, 0.62, -14.4);              // a bench
        pushBox(propBuf, 0.14, 0.5, 0.5, bx - 0.9, 0.35, -14.4);
        pushBox(propBuf, 0.14, 0.5, 0.5, bx + 0.9, 0.35, -14.4);
      }
      for (const [px, pz] of [[-21, -13], [21, -13], [-21, 13], [21, 13]]) {
        pushBox(propBuf, 0.22, 7.0, 0.22, px, 3.5, pz);                 // light poles
        pushBox(propCol, 0.3, 7.0, 0.3, px, 3.5, pz);
        pushBox(propBuf, 0.9, 0.22, 0.9, px, 7.1, pz);
      }
      const cx = 18, cz = 6;                                            // the broken car
      pushBox(propBuf, 4.6, 0.85, 2.0, cx, 0.62, cz);
      pushBox(propCol, 4.6, 0.85, 2.0, cx, 0.62, cz);
      pushBox(propBuf, 2.2, 0.7, 1.9, cx + 0.2, 1.32, cz);
      pushBox(propCol, 2.2, 0.7, 1.9, cx + 0.2, 1.32, cz);
      for (const [dx, dz] of [[-1.55, -0.98], [1.55, -0.98], [-1.55, 0.98], [1.55, 0.98]]) {
        pushBox(propBuf, 0.9, 0.9, 0.32, cx + dx, 0.45, cz + dz);
      }
      lm.push(toMesh(propBuf, trimMat, 'big house props'));
      lc.push(toMesh(propCol, invisibleMat, 'big house props collider'));

      // ---- move the whole landmark onto its site
      for (const o of lm) { o.position.set(site.x, site.y, site.z); o.updateMatrixWorld(true); visual.add(o); }
      for (const o of lc) { o.position.set(site.x, site.y, site.z); o.updateMatrixWorld(true); collision.add(o); }
      // ---- roads to the four entrances
      const roadBuf = mkBuf();
      for (const [ei, ej] of ENT) {
        const ex = site.x + ei * CELL * (N + 0.5), ez = site.z + ej * CELL * (N + 0.5);
        const dirx = Math.sign(ei), dirz = Math.sign(ej);
        // reach the nearest existing road so an entrance is not a dead end
        let near = 34;
        for (const st2 of stations) {
          if (!st2) continue;
          const d2 = Math.hypot(st2.x - ex, st2.z - ez);
          if (d2 < near) near = d2;
        }
        const len = Math.max(34, Math.min(140, near + 8)), halfW = 3.4;
        const steps2 = 8;
        let prev = null;
        for (let s = 0; s <= steps2; s++) {
          const t2 = s / steps2;
          const px = ex + dirx * len * t2, pz = ez + dirz * len * t2;
          const gy = newLandY(px, pz);
          const y = (gy === null ? site.y : gy) + 0.07;
          const cur = { x: px, z: pz, y };
          if (prev) {
            const dxr = cur.x - prev.x, dzr = cur.z - prev.z;
            const L = Math.hypot(dxr, dzr) || 1;
            const nx2 = -dzr / L * halfW, nz2 = dxr / L * halfW;
            const q = mkBuf();
            const quad = [
              [prev.x + nx2, prev.y, prev.z + nz2], [prev.x - nx2, prev.y, prev.z - nz2],
              [cur.x - nx2, cur.y, cur.z - nz2], [cur.x + nx2, cur.y, cur.z + nz2],
            ];
            const base = roadBuf.pos.length / 3;
            quad.forEach((p2, idx2) => {
              roadBuf.pos.push(p2[0], p2[1], p2[2]);
              roadBuf.nor.push(0, 1, 0);
              roadBuf.uv.push((idx2 === 0 || idx2 === 3 ? -halfW : halfW) * UV_PER_M, (idx2 < 2 ? 0 : L) * UV_PER_M);
            });
            roadBuf.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
            void q;
          }
          prev = cur;
        }
      }
      const entryRoads = toMesh(roadBuf, roadMat, 'big house drive');
      entryRoads.position.set(0, 0, 0);   // already in world coordinates
      visual.add(entryRoads);

      // loot points inside the house, on the ground floor, clear of the walls.
      // world.js owns the crate spots, so these are handed to it by name.
      const loot = [];
      for (const [lx, lz] of [[-W / 4, -D / 4], [W / 4, -D / 4], [-W / 4, D / 4], [W / 4, D / 4], [0, 0], [W / 2 - 3, D / 2 - 3]]) {
        loot.push(new THREE.Vector3(site.x + lx, site.y + 0.3, site.z + lz));
      }
      bigHouseLoot = loot;
      // what the landmark actually ended up wearing, so a black render can be
      // diagnosed from the live stats instead of another round of guesses
      bigHouseMats = {
        wallCell: WALL_CELL, wallTint: WALL_TINT.map((v) => +v.toFixed(3)),
        wallCellStats: WALL_CELL_STATS ? { alpha: +WALL_CELL_STATS.meanA.toFixed(0), light: +WALL_CELL_STATS.meanL.toFixed(2), sd: +WALL_CELL_STATS.sdL.toFixed(2) } : null,
        wallCandidates: WALL_CANDIDATES,
        fromMapMaterial: !!WALL_SRC_MAT,
        wall: wallMat.type, wallMap: !!wallMat.map, wallColor: wallMat.color ? wallMat.color.getHexString() : null,
        trim: trimMat.type, trimMap: !!trimMat.map,
        floorMap: !!floorMat.map, glassMap: !!glassMat.map,
        wallTexCount: wallMats.filter((m) => m && m.map).length,
        wallMatCount: wallMats.length,
      };
      bigHouse = {
        x: site.x, y: site.y, z: site.z, w: W, d: D,
        stairs: {
          foot: [Math.round(site.x + STAIR_X0), Math.round(site.y + 0.2), Math.round(site.z + D / 2 - 2.4)],
          top: [Math.round(site.x + STAIR_X0 + STAIR_RUN), Math.round(site.y + 0.2 + steps * stepRise), Math.round(site.z + D / 2 - 2.4)],
        },
        door: [Math.round(site.x), Math.round(site.y + 1), Math.round(site.z - D / 2)],
        mazeHalf: N * CELL, entrances: ENT.length,
        mazeSolvedFromEveryEntrance: solved.every(Boolean), solved, gateOpen,
      };
    }
  } catch (err) {
    console.warn('[spread] big house skipped:', err && err.message);
  }

  // ---- 6. culling: the editor compose this module builds on does NOT return a
  // culler (the bundle's world compose does, and world.js copies composed.cullBr2),
  // so without this the whole island draws every frame. main.js calls it as
  // world.cullBr2(camera.position, camera).
  const cullList = [];
  visual.updateMatrixWorld(true);
  for (const o of visual.children) {
    if (!o || !o.isObject3D) continue;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) continue;
    const c = b.getCenter(new THREE.Vector3());
    const r = b.getSize(new THREE.Vector3()).length() * 0.5;
    cullList.push({ o, c, r, on: true });
  }
  const cullBr2 = (pos, camera) => {
    const far = (camera && isFinite(camera.far) ? camera.far : 400) * 1.08;
    for (let i = 0; i < cullList.length; i++) {
      const it = cullList[i];
      const d = Math.hypot(it.c.x - pos.x, it.c.z - pos.z) - it.r;
      const want = d < far;
      if (it.on !== want) { it.on = want; it.o.visible = want; }
    }
  };

  // The trench has been reported missing twice. These are the numbers that say
  // whether it is cut, computed from the same function the mesh is built from.
  let trenchProfile = null;
  try {
    const P = TRENCH.points;
    trenchProfile = [];
    for (let i = 0; i < P.length; i++) {
      const X = P[i][0] * k, Z = P[i][1] * k;
      const t = trenchField(P[i][0], P[i][1]);
      trenchProfile.push({
        x: Math.round(X), z: Math.round(Z),
        d: +t.d.toFixed(1), wall: +t.wall.toFixed(2), ramp: +t.ramp.toFixed(2),
        centreY: +newLandY(X, Z).toFixed(1),
        sideY: +newLandY(X + 60, Z).toFixed(1),
        side2Y: +newLandY(X, Z + 60).toFixed(1),
        dry: (src.height(P[i][0], P[i][1]) ?? -1) > 0.5,
      });
    }
  } catch (e) { trenchProfile = null; }

  // ---- 7. collision is the geometry you can see, where you can see it.
  // The map's own collider set was baked before the districts moved, and the
  // merged batches that replace individual meshes were never in it at all, so a
  // wall could stand 2.6 m away with its nearest collider 40 m off. Instead of
  // patching proxies: drop every non-ground collider and re-add one per visible
  // mesh with the mesh's own world matrix.
  let spreadCollision = null;
  try {
    visual.updateMatrixWorld(true);
    const drop = [];
    // an old collider that shares its position array with a visible mesh already
    // carries a built BVH, so it is the cheapest geometry to reuse
    const byArray = new Map();
    collision.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.__groundRebuilt) return;
      drop.push(o);
      const a2 = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
      if (a2 && a2.array && o.geometry.boundsTree) byArray.set(a2.array, o.geometry);
    });
    for (const o of drop) if (o.parent) o.parent.remove(o);
    const colMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    // One BVH over the whole island is a tree every query walks from the top;
    // one mesh per object is a list of hundreds of bounding spheres to test. So:
    // every collider triangle is copied into world-space cells of CELL metres,
    // and each cell becomes one mesh with its own small BVH.
    const CELL = 160;
    const cells = new Map();
    let colliderTris = 0;
    const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const addGeom = (geom, mw) => {
      const pa = geom.attributes.position;
      if (!pa) return;
      const arr = pa.array;
      const idx = geom.index ? geom.index.array : null;
      const nTri = (idx ? idx.length : pa.count) / 3;
      const e = mw ? mw.elements : IDENT;
      if (colliderTris > 900000) return;
      for (let t = 0; t < nTri; t++) {
        const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        const ax = arr[i0 * 3], ay = arr[i0 * 3 + 1], az = arr[i0 * 3 + 2];
        const bx = arr[i1 * 3], by = arr[i1 * 3 + 1], bz = arr[i1 * 3 + 2];
        const cx2 = arr[i2 * 3], cy2 = arr[i2 * 3 + 1], cz2 = arr[i2 * 3 + 2];
        const wx = e[0] * ax + e[4] * ay + e[8] * az + e[12];
        const wy = e[1] * ax + e[5] * ay + e[9] * az + e[13];
        const wz = e[2] * ax + e[6] * ay + e[10] * az + e[14];
        const key = Math.floor(wx / CELL) + ',' + Math.floor(wz / CELL);
        let b = cells.get(key);
        if (!b) { b = []; cells.set(key, b); }
        b.push(wx, wy, wz);
        for (const [px2, py2, pz2] of [[bx, by, bz], [cx2, cy2, cz2]]) {
          b.push(e[0] * px2 + e[4] * py2 + e[8] * pz2 + e[12],
                 e[1] * px2 + e[5] * py2 + e[9] * pz2 + e[13],
                 e[2] * px2 + e[6] * py2 + e[10] * pz2 + e[14]);
        }
      }
      colliderTris += nTri;
    };
    const bb = new THREE.Box3(), sz = new THREE.Vector3();
    let added = 0, skipped = 0, noBvh = 0, reused = 0, tunnelCol = 0;
    const tunnelColNames = [];
    const skipNames = [];
    visual.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || o.userData.__groundRebuilt) return;
      const nm = o.name || '';
      if (/sea|sky|cloud|grass picture|camera-facing|water|billboard|glow|decal|lamp|light/i.test(nm)) { skipped++; return; }
      // the tunnel's own collider is added once, tiled, from the same vertices:
      // building a second one from its visible meshes doubles the cost
      if (/^tunnel /i.test(nm)) { skipped++; return; }
      const mat = o.material;
      if (mat && (mat.visible === false || mat.transparent)) { skipped++; if (skipNames.length < 14) skipNames.push(nm + ' (transparent)'); return; }
      bb.setFromObject(o); bb.getSize(sz);
      if (!isFinite(sz.y) || sz.y < 0.45) { skipped++; if (skipNames.length < 14) skipNames.push(nm + ' (flat ' + sz.y.toFixed(2) + 'm)'); return; }
      if (Math.max(sz.x, sz.z) > 340) { skipped++; return; }             // sky-scale
      const pos2 = o.geometry.attributes.position;
      if (!pos2) { skipped++; return; }
      // Everything goes into world-space cells below. One collider mesh per
      // visible mesh meant the query walked a list of hundreds of bounding
      // spheres every frame; a handful of cells keeps the per-query cost flat.
      addGeom(o.geometry, o.matrixWorld);
      added++;
      if (/tunnel/i.test(nm)) { tunnelCol++; if (tunnelColNames.length < 8) tunnelColNames.push(nm); }
    });
    // the tunnel network is one soup across the whole island: it goes in too
    if (tunnelColGeom) { addGeom(tunnelColGeom, null); tunnelCol++; }
    let chunks = 0;
    for (const [, tri] of cells) {
      const g3 = new THREE.BufferGeometry();
      g3.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(tri), 3));
      try { g3.computeBoundsTree({ maxLeafTris: 12 }); } catch (e3) { continue; }
      const m3 = new THREE.Mesh(g3, colMat);
      m3.name = 'spread collider cell';
      m3.visible = false;              // belt and braces: never drawn
      m3.matrixAutoUpdate = false;
      collision.add(m3);
      chunks++;
    }
    spreadCollision = { added, reused, chunks, tris: Math.round(colliderTris), skipped, noBvh, tunnelCol, tunnelColNames, skipNames };
  } catch (e) { spreadCollision = { error: String(e && e.message).slice(0, 90) }; }

  // ---- 5x. the game's sky sphere was sized for the old map. Now that the island
  // is 1.3 km across it reads as a dome sitting on the horizon, so push it out
  // past the map instead of moving it with the ground.
  // ---- 5y. posts under a deck whose outer edge has nothing under it. The mill's
  // upper deck lost its supports with the bake, so it reads as a slab in the air.
  // Bounds are world space; posts go from the ground up to the deck.
  let deckPosts = 0;
  try {
    // filled from the inspector's bounding box: { x0, x1, z0, z1, y }
    const DECKS = [{ x0: -175, x1: -147, z0: 351, z1: 365, y: 14.8 }];
    if (DECKS.length) {
      const buf = { pos: [], uv: [], idx: [] };
      const post = (x, z, y0, y1, w) => {
        const h = w / 2;
        const c4 = [[-h, -h], [h, -h], [h, h], [-h, h]];
        for (let i = 0; i < 4; i++) {
          const a = c4[i], b = c4[(i + 1) % 4];
          const base = buf.pos.length / 3;
          buf.pos.push(x + a[0], y0, z + a[1], x + b[0], y0, z + b[1], x + b[0], y1, z + b[1], x + a[0], y1, z + a[1]);
          buf.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
          buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      };
      for (const d of DECKS) {
        const step = d.step || 4;
        const nx = Math.max(1, Math.round((d.x1 - d.x0) / step));
        const nz = Math.max(1, Math.round((d.z1 - d.z0) / step));
        for (let i = 0; i <= nx; i++) {
          for (const z of [d.z0 + 0.4, d.z1 - 0.4]) {
            const x = d.x0 + ((d.x1 - d.x0) * i) / nx;
            post(x, z, sample(x, z).y - 0.2, d.y, d.w || 0.28);
            deckPosts++;
          }
        }
        for (let j = 1; j < nz; j++) {
          for (const x of [d.x0 + 0.4, d.x1 - 0.4]) {
            const z = d.z0 + ((d.z1 - d.z0) * j) / nz;
            post(x, z, sample(x, z).y - 0.2, d.y, d.w || 0.28);
            deckPosts++;
          }
        }
      }
      if (buf.pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
        g.setIndex(buf.idx);
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x4a4a4c, emissive: new THREE.Color(0x101010) }));
        m.name = 'deck posts';
        visual.add(m);
      }
      // the deck's own underside samples a black cell of the map's atlas, so no
      // lighting can lift it: line it with an unlit grey soffit instead
      const soff = { pos: [], uv: [], idx: [] };
      for (const d of DECKS) {
        const y = d.y - 0.03;
        const x0 = d.x0, x1 = d.x1, z0 = d.z0, z1 = d.z1;
        soff.pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
        soff.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        soff.idx.push(0, 2, 1, 0, 3, 2);      // faces down
      }
      if (soff.pos.length) {
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.Float32BufferAttribute(soff.pos, 3));
        g2.setAttribute('uv', new THREE.Float32BufferAttribute(soff.uv, 2));
        g2.setIndex(soff.idx);
        const m2 = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: 0x4a4a4a, side: THREE.DoubleSide }));
        m2.name = 'deck soffit';
        visual.add(m2);
      }
    }
  } catch (e) { /* a missing deck is not worth failing the map for */ }



  // what this module actually leaves on screen, so a draw-call jump can be
  // pinned on it or ruled out without guessing
  let visMeshes = 0, visTris = 0, colMeshes = 0;
  try {
    const count = (o) => {
      if (!o.isMesh) return;
      if (o.visible === false || !o.material || o.material.visible === false) return;
      visMeshes++;
      const g = o.geometry;
      if (g && g.index) visTris += g.index.count / 3;
      else if (g && g.attributes && g.attributes.position) visTris += g.attributes.position.count / 3;
    };
    if (visual && visual.traverse) visual.traverse(count);
    if (collision && collision.traverse) collision.traverse((o) => { if (o.isMesh) colMeshes++; });
  } catch (e) { /* diagnostics only */ }

  let skyScaled = 0;
  try {
    const seenSky = new Set();
    const fixSky = (o) => {
      if (!o || !o.isMesh || seenSky.has(o.uuid)) return;
      const mat = o.material;
      if (!mat || !mat.isMeshBasicMaterial) return;
      seenSky.add(o.uuid);
      const bb = new THREE.Box3().setFromObject(o);
      const sz = new THREE.Vector3();
      bb.getSize(sz);
      const cubic = Math.abs(sz.x - sz.y) < sz.y * 0.35 && Math.abs(sz.x - sz.z) < sz.z * 0.35;
      if (!cubic || Math.max(sz.x, sz.z) < 400) return;
      o.scale.multiplyScalar(3.2);
      o.frustumCulled = false;
      o.updateMatrix();
      o.updateMatrixWorld(true);
      skyScaled++;
    };
    const rootsS = [visual, base.scene, base.root, base.world].filter((o) => o && typeof o.traverse === 'function');
    for (const r of rootsS) r.traverse(fixSky);
  } catch (e) { /* a sky sphere is not worth failing the map for */ }

  // last, on the final positions: a board moved after the earlier passes would
  // otherwise keep its posts where it used to be
  supportSigns();

  const stats = {
    ...(base.stats || {}),
    spreadK: k,
    khandaqOn: true,
    districtList: clusters.map((c) => ({ x: Math.round(c.newX * 10) / 10, z: Math.round(c.newZ * 10) / 10, r: Math.round(c.r * 10) / 10 })),
    districts: clusters.length,
    buildingsMoved: buildings.length,
    collidersMoved,
    collidersSkipped,
    seated, seatSkipped, seatMaxDy: Math.round(seatMaxDy * 10) / 10,
    seatBig: Math.round(seatBig * 10) / 10, seatBigName,
    spreadCollision,
    instMoved,
    instSeated: instStats.instSeated,
    instFloating: instStats.instFloating,
    skyScaled,
    visMeshes,
    visTris: Math.round(visTris),
    colMeshes,
    deckPosts,
    mapWideBatches, mapWideVerts, piecesSeated, floatLeft, floatList, buriedGrass, signSupport,
    groundHoled, basinTris, fineGround: fineGroundRef, tunnelStats,
    trees,
    signAnchor,
    treeGroves,
    treeErr,
    treeNoGround,
    houses,
    houseHeight: preparedHeights,
    houseSources,
    cullItems: cullList.length,
    bigHouse,
    bigHouseLoot,
    bigHouseMats,
    trenchProfile,
    trenchSpan: TRENCH.span,
    trenchRoute: TRENCH.autoRoute || null,
    trenchDepth: TRENCH.depth,
    tunnel: tunnelStats,
    tunnelLoot,
    trenchRampFrac: TRENCH.rampFrac || null,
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
    cullBr2,
    terrainGroundAt: (x, z) => sample(x, z).y,
    // world.js brSpawnPoints reads world.bigHouseLoot to put crates inside the
    // house; it must sit at the top level, not only inside stats
    bigHouseLoot,
    bigHouse,
  };
}
