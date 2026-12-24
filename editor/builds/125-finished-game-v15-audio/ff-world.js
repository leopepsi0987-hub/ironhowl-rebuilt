import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/utils/BufferGeometryUtils.js';
import { BRStaticVisuals } from './br2-static-visuals.js';
import { LITE, liteConvert } from './br2-lite.js';

// Freeport (ffbay): a Free Fire-style BR island built from original procedural
// geometry (batched boxes per chunk + material) and our own CC0 PBR textures.
// Layout follows the FF Bermuda formula - clock tower compound in the middle,
// factory/Mill north, shipyard east on the sea, mansion and graveyard west,
// village south-west, hangar south-east, Katulistiwa south, Peak on the rise -
// but the playable ground is one solid island: water only at the map edge.
// Feet are flat y=0 inside the arena so sight lines, bots and colliders stay
// simple; the shoreline drops to the sea outside the playable square.

const ARENA_HALF = 260;
const LAND_HALF = 330;
const MAP_HALF = 345;
const CHUNK = 230;
const CULL_DIST = 540;

// ---- island height: 0 playable plateau, rounded-square shore into the sea ----
export function ffLandHeight(x, z) {
  const r = 70, half = LAND_HALF - 14;
  const qx = Math.abs(x) - (half - r), qz = Math.abs(z) - (half - r);
  const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
  if (d <= -18) return 0;
  if (d >= 24) return -4.6;
  const t = (d + 18) / 42;
  return -4.6 * (t * t * (3 - 2 * t));
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxGeo(w, h, d, tile = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile > 0) {
    const uv = g.getAttribute('uv');
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
    }
  }
  return g;
}

// A 256px clock dial drawn at runtime (our own art, no copied game asset).
function clockTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#efe8d6'; x.beginPath(); x.arc(128, 128, 120, 0, Math.PI * 2); x.fill();
  x.lineWidth = 14; x.strokeStyle = '#3b3830'; x.stroke();
  x.fillStyle = '#3b3830';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    x.save(); x.translate(128, 128); x.rotate(a);
    x.fillRect(-4, -108, 8, i % 3 === 0 ? 28 : 18);
    x.restore();
  }
  x.lineCap = 'round';
  x.lineWidth = 12; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + 50, 128 - 34); x.stroke();
  x.lineWidth = 7; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 - 26, 128 - 82); x.stroke();
  x.beginPath(); x.arc(128, 128, 10, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function composeFfWorld(env = {}) {
  const data = env?.data || {};
  const gltf = env?.gltf || {};

  const visual = new BRStaticVisuals();
  visual.name = 'FREEPORT';
  const collision = new THREE.Group();
  collision.name = 'FREEPORT-COLLISION';
  const COL_MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

  const windows = [];
  const buckets = new Map();      // "i:j|tag" -> [geometry]
  const colGeoms = [];
  const blocks = [];              // {x,z,r} footprints/sight-blockers
  const structCells = new Set();  // 20m grid cells near structures (for bots)
  const created = [];             // geometries we own and can dispose

  // ---- materials: our own photo tiles tinted per surface ----
  const tex = (key) => {
    const t = data[key] || null;
    if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  };
  const T = (key, tint, rough = 0.92, metal = 0) => new THREE.MeshStandardMaterial({
    map: tex(key), color: tint, roughness: rough, metalness: metal,
  });
  const mats = {
    plasterA: T('arena_tex_plaster', 0xf1e4cf, 0.95),
    plasterB: T('arena_tex_plaster', 0xe2ad88, 0.95),
    plasterC: T('arena_tex_plaster', 0xbccad0, 0.95),
    concrete: T('arena_tex_concrete', 0xd2d5d1, 0.93),
    floor: T('ff_tex_floor', 0xc9ccc9, 0.86),
    brick: T('arena_tex_bay-brick', 0xd2ad95, 0.92),
    wood: T('arena_tex_planks', 0xc6a273, 0.9),
    tin: T('ff_tex_deck', 0xd2d8dc, 0.62, 0.4),
    rusty: T('ff_tex_wall', 0xa8b7bc, 0.7, 0.42),
    steel: T('ff_tex_steel', 0xb9bdc1, 0.52, 0.72),
    plate: T('ff_tex_plate', 0x9ea4aa, 0.58, 0.62),
    trim: T('arena_tex_plaster', 0xd8d1c3, 0.92),
    road: T('arena_tex_road', 0xb5b5b3, 0.96),
    path: T('arena_tex_dust', 0xc4ab8c, 0.97),
    grass: T('arena_tex_orchard', 0x93a878, 0.97),
    paving: T('arena_tex_dock', 0xc9cdc5, 0.94),
    containerB: T('arena_tex_container', 0x5f80bd, 0.62, 0.12),
    containerR: T('arena_tex_container', 0xb95f52, 0.62, 0.12),
    containerG: T('arena_tex_container', 0x779e6d, 0.62, 0.12),
    containerO: T('arena_tex_container', 0xd0924a, 0.62, 0.12),
  };
  const clockMap = clockTexture();
  mats.clock = clockMap
    ? new THREE.MeshBasicMaterial({ map: clockMap, side: THREE.DoubleSide, toneMapped: false })
    : new THREE.MeshBasicMaterial({ color: 0xefe8d6, side: THREE.DoubleSide });
  mats.paint = new THREE.MeshStandardMaterial({ color: 0xe6e2d4, roughness: 0.92 });

  // ---- geometry bucket helpers ----
  const chunkIndex = (v) => Math.max(0, Math.min(2, Math.floor((v + MAP_HALF) / CHUNK)));
  const chunkKeyOf = (x, z) => chunkIndex(x) + ':' + chunkIndex(z);

  function addGeo(tag, g, collide = true) {
    if (!mats[tag]) tag = 'concrete';
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    const key = chunkKeyOf(cx, cz) + '|' + tag;
    let arr = buckets.get(key);
    if (!arr) buckets.set(key, arr = []);
    arr.push(g);
    if (collide) {
      colGeoms.push(g.clone());
      const gx = Math.floor(cx / 20), gz = Math.floor(cz / 20);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) structCells.add((gx + a) + ':' + (gz + b));
    }
  }
  function addColBox(w, h, d, x, y, z, rot = 0) {
    const g = boxGeo(w, h, d, 0);
    if (rot) g.rotateY(rot);
    g.translate(x, y + h / 2, z);
    colGeoms.push(g);
  }
  function reserve(x, z, r) { blocks.push({ x, z, r }); }

  // local frame: rotates around Y so every building is authored in local X/Z
  function makeFrame(ox, oz, rot = 0, baseY = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
    const D = (dx, dz) => [dx * c + dz * s, -dx * s + dz * c];
    const box = (tag, lx, y, lz, w, h, d, tile = 2.2, collide = true) => {
      const [wx, wz] = P(lx, lz);
      const g = boxGeo(w, h, d, tile);
      if (rot) g.rotateY(rot);
      g.translate(wx, baseY + y + h / 2, wz);
      addGeo(tag, g, collide);
    };
    return { ox, oz, rot, baseY, P, D, box };
  }

  function registerWindow(fr, axis, mid, plane, sill, top) {
    const [wx, wz] = axis === 'x' ? fr.P(mid, plane) : fr.P(plane, mid);
    const n = axis === 'x' ? fr.D(0, 1) : fr.D(1, 0);
    const normal = new THREE.Vector3(n[0], 0, n[1]);
    windows.push({
      center: new THREE.Vector3(wx, fr.baseY + sill, wz),
      normal,
      tangent: new THREE.Vector3(normal.z, 0, -normal.x),
      structure: 'FFHouse',
      opening: top - sill,
    });
  }

  // A wall along local X at z=zc, with FF-style big window / door openings.
  function wallX(fr, tag, xa, xb, zc, y0, y1, t, openings = [], tile = 2.2, opts = {}) {
    const trim = opts.trim || 'trim';
    const ops = openings.map(o => ({
      a: Math.max(xa, o.at - o.w / 2), b: Math.min(xb, o.at + o.w / 2),
      w: o.w, sill: o.sill, top: o.top,
    })).sort((p, q) => p.a - q.a);
    let cur = xa;
    for (const o of ops) {
      if (o.a > cur + 1e-3) fr.box(tag, (cur + o.a) / 2, y0, zc, o.a - cur, y1 - y0, t, tile);
      if (o.sill > y0 + 1e-3) fr.box(tag, (o.a + o.b) / 2, y0, zc, o.b - o.a, o.sill - y0, t, tile);
      if (o.top < y1 - 1e-3) fr.box(tag, (o.a + o.b) / 2, o.top, zc, o.b - o.a, y1 - o.top, t, tile);
      const fw = 0.12, ft = t + 0.1;
      fr.box(trim, o.a - fw / 2, o.sill, zc, fw, o.top - o.sill, ft, 2.4, false);
      fr.box(trim, o.b + fw / 2, o.sill, zc, fw, o.top - o.sill, ft, 2.4, false);
      fr.box(trim, (o.a + o.b) / 2, o.top, zc, o.b - o.a + fw * 2, 0.14, ft, 2.4, false);
      if (o.sill > y0 + 0.02) fr.box(trim, (o.a + o.b) / 2, o.sill - 0.11, zc, o.b - o.a + fw * 2, 0.11, ft + 0.1, 2.4, false);
      const rel = o.sill - y0;
      if (opts.windows !== false && rel >= 0.35 && rel <= 1.3 && o.top - o.sill >= 1.05 && o.w >= 1.25) {
        registerWindow(fr, 'x', (o.a + o.b) / 2, zc, o.sill, o.top);
      }
      cur = o.b;
    }
    if (cur < xb - 1e-3) fr.box(tag, (cur + xb) / 2, y0, zc, xb - cur, y1 - y0, t, tile);
  }

  // A wall along local Z at x=xc, with openings measured on local Z.
  function wallZ(fr, tag, xc, za, zb, y0, y1, t, openings = [], tile = 2.2, opts = {}) {
    const trim = opts.trim || 'trim';
    const ops = openings.map(o => ({
      a: Math.max(za, o.at - o.w / 2), b: Math.min(zb, o.at + o.w / 2),
      w: o.w, sill: o.sill, top: o.top,
    })).sort((p, q) => p.a - q.a);
    let cur = za;
    for (const o of ops) {
      if (o.a > cur + 1e-3) fr.box(tag, xc, y0, (cur + o.a) / 2, t, y1 - y0, o.a - cur, tile);
      if (o.sill > y0 + 1e-3) fr.box(tag, xc, y0, (o.a + o.b) / 2, t, o.sill - y0, o.b - o.a, tile);
      if (o.top < y1 - 1e-3) fr.box(tag, xc, o.top, (o.a + o.b) / 2, t, y1 - o.top, o.b - o.a, tile);
      const fw = 0.12, ft = t + 0.1;
      fr.box(trim, xc, o.sill, o.a - fw / 2, ft, o.top - o.sill, fw, 2.4, false);
      fr.box(trim, xc, o.sill, o.b + fw / 2, ft, o.top - o.sill, fw, 2.4, false);
      fr.box(trim, xc, o.top, (o.a + o.b) / 2, ft, 0.14, o.b - o.a + fw * 2, 2.4, false);
      if (o.sill > y0 + 0.02) fr.box(trim, xc, o.sill - 0.11, (o.a + o.b) / 2, ft + 0.1, 0.11, o.b - o.a + fw * 2, 2.4, false);
      const rel = o.sill - y0;
      if (opts.windows !== false && rel >= 0.35 && rel <= 1.3 && o.top - o.sill >= 1.05 && o.w >= 1.25) {
        registerWindow(fr, 'z', (o.a + o.b) / 2, xc, o.sill, o.top);
      }
      cur = o.b;
    }
    if (cur < zb - 1e-3) fr.box(tag, xc, y0, (cur + zb) / 2, t, y1 - y0, zb - cur, tile);
  }

  // thin raised slab road/path/plaza (top is walkable, no z-fighting with land)
  function addSlab(tag, x1, z1, x2, z2, width, height = 0.12, tile = 5.5) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const g = boxGeo(width, height, len, tile);
    g.rotateY(Math.atan2(dx, dz));
    g.translate((x1 + x2) / 2, height / 2, (z1 + z2) / 2);
    addGeo(tag, g, true);
  }

  // ---- terrain + sea ----
  (function terrain() {
    const SIZE = 720, N = 40;
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = -SIZE / 2 + SIZE * i / N, z = -SIZE / 2 + SIZE * j / N;
      pos.push(x, ffLandHeight(x, z), z);
      uv.push(x / 9, z / 9);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const land = new THREE.Mesh(g, mats.grass);
    land.name = 'FF:terrain'; land.receiveShadow = true;
    visual.add(land); created.push(g);
    const col = new THREE.Mesh(g.clone(), COL_MAT);
    col.name = 'FF:terrain-col';
    collision.add(col);
  })();

  const water = (function sea() {
    const g = new THREE.PlaneGeometry(1700, 1700).rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({
      color: 0x2b7d97, roughness: 0.2, metalness: 0.15,
      emissive: 0x0d3345, emissiveIntensity: 1,
      transparent: true, opacity: 0.9, depthWrite: false,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'ff_water'; mesh.position.y = -1.25; mesh.renderOrder = 1;
    visual.add(mesh); created.push(g);
    return mesh;
  })();

  // ---- building archetypes (FF-style: big wide windows, flat/tin roofs) ----

  // single-storey shack
  function ffShack(x, z, rot = 0, variant = 0, baseY = 0) {
    const fr = makeFrame(x, z, rot, baseY);
    const W = 7.6, D = 5.8, H = 2.95, t = 0.24;
    const wall = ['plasterA', 'plasterB', 'plasterC', 'concrete'][variant & 3];
    const roof = (variant & 1) ? 'tin' : 'concrete';
    fr.box('floor', 0, 0, 0, W - 0.5, 0.08, D - 0.5, 2.6);
    wallX(fr, wall, -W / 2, W / 2, D / 2, 0, H, t, [
      { at: -2.0, w: 1.25, sill: 0, top: 2.15 },
      { at: 1.35, w: 2.8, sill: 0.78, top: 2.2 },
    ], 2.2);
    wallX(fr, wall, -W / 2, W / 2, -D / 2, 0, H, t, [
      { at: -1.9, w: 2.5, sill: 0.78, top: 2.2 },
      { at: 1.9, w: 2.5, sill: 0.78, top: 2.2 },
    ], 2.2);
    wallZ(fr, wall, -W / 2, -D / 2, D / 2, 0, H, t, [{ at: 0, w: 2.4, sill: 0.85, top: 2.2 }], 2.2);
    wallZ(fr, wall, W / 2, -D / 2, D / 2, 0, H, t, [{ at: 0, w: 2.4, sill: 0.85, top: 2.2 }], 2.2);
    fr.box(roof, 0, H, 0, W + 0.7, 0.2, D + 0.7, 2.4);
    if (roof === 'tin') {
      fr.box('steel', 0, H + 0.2, 0, W + 0.8, 0.08, 0.3, 2.4, false);
      fr.box('steel', 0, H + 0.2, D / 2 + 0.15, W + 0.8, 0.16, 0.16, 2.4, false);
    } else {
      fr.box('concrete', 0, H + 0.2, D / 2 + 0.2, W + 0.7, 0.34, 0.22, 2.4, false);
      fr.box('concrete', 0, H + 0.2, -D / 2 - 0.2, W + 0.7, 0.34, 0.22, 2.4, false);
    }
    // small tin awning over the door
    fr.box('wood', 0.4, 2.45, D / 2 + 0.55, 4.2, 0.1, 1.0, 2.2, false);
    fr.box('wood', -1.5, 0, D / 2 + 0.95, 0.14, 2.45, 0.14, 2.2, true);
    fr.box('wood', 2.3, 0, D / 2 + 0.95, 0.14, 2.45, 0.14, 2.2, true);
    reserve(x, z, Math.hypot(W, D) / 2 + 2.5);
  }

  // two-storey FF concrete house with balcony and exterior stair
  function ffHouse2(x, z, rot = 0, variant = 0, baseY = 0) {
    const fr = makeFrame(x, z, rot, baseY);
    const W = 9.4, D = 7.4, F = 3.15, t = 0.26;
    const wall = ['plasterA', 'concrete', 'plasterB', 'plasterC'][variant & 3];
    fr.box('floor', 0, 0, 0, W - 0.9, 0.08, D - 0.9, 2.8);
    // ground floor
    wallX(fr, wall, -W / 2, W / 2, D / 2, 0, F, t, [
      { at: -0.2, w: 1.3, sill: 0, top: 2.2 },
      { at: -3.0, w: 2.2, sill: 0.8, top: 2.2 },
      { at: 2.9, w: 2.2, sill: 0.8, top: 2.2 },
    ], 2.6);
    wallX(fr, wall, -W / 2, W / 2, -D / 2, 0, F, t, [
      { at: -2.4, w: 2.5, sill: 0.8, top: 2.2 },
      { at: 2.4, w: 2.5, sill: 0.8, top: 2.2 },
    ], 2.6);
    wallZ(fr, wall, -W / 2, -D / 2, D / 2, 0, F, t, [{ at: 1.4, w: 2.3, sill: 0.82, top: 2.2 }], 2.6);
    wallZ(fr, wall, W / 2, -D / 2, D / 2, 0, F, t, [{ at: 0, w: 2.3, sill: 0.82, top: 2.2 }], 2.6);
    // slab between floors (top at F)
    fr.box('concrete', 0, F - 0.24, 0, W - 2 * t, 0.24, D - 2 * t, 2.8);
    // upper floor
    wallX(fr, wall, -W / 2, W / 2, D / 2, F, F * 2, t, [
      { at: 0, w: 1.3, sill: F, top: F + 2.15 },
      { at: -3.0, w: 2.4, sill: F + 0.85, top: F + 2.3 },
      { at: 3.0, w: 2.4, sill: F + 0.85, top: F + 2.3 },
    ], 2.6, { windows: false });
    wallX(fr, wall, -W / 2, W / 2, -D / 2, F, F * 2, t, [
      { at: -2.4, w: 2.5, sill: F + 0.85, top: F + 2.3 },
      { at: 2.4, w: 2.5, sill: F + 0.85, top: F + 2.3 },
    ], 2.6, { windows: false });
    wallZ(fr, wall, -W / 2, -D / 2, D / 2, F, F * 2, t, [
      { at: -1.9, w: 1.25, sill: F, top: F + 2.15 },
      { at: 1.6, w: 2.1, sill: F + 0.85, top: F + 2.3 },
    ], 2.6, { windows: false });
    wallZ(fr, wall, W / 2, -D / 2, D / 2, F, F * 2, t, [{ at: 0, w: 2.3, sill: F + 0.85, top: F + 2.3 }], 2.6, { windows: false });
    // roof + parapet
    fr.box('concrete', 0, F * 2, 0, W + 0.8, 0.26, D + 0.8, 2.8);
    fr.box('concrete', 0, F * 2 + 0.26, D / 2 + 0.28, W + 0.8, 0.36, 0.22, 2.6, false);
    fr.box('concrete', 0, F * 2 + 0.26, -D / 2 - 0.28, W + 0.8, 0.36, 0.22, 2.6, false);
    fr.box('concrete', W / 2 + 0.28, F * 2 + 0.26, 0, 0.22, 0.36, D + 0.8, 2.6, false);
    fr.box('concrete', -W / 2 - 0.28, F * 2 + 0.26, 0, 0.22, 0.36, D + 0.8, 2.6, false);
    // front balcony with low wall
    fr.box('concrete', 0, F - 0.18, D / 2 + 0.85, W * 0.72, 0.18, 1.7, 2.6);
    fr.box('concrete', 0, F, D / 2 + 1.68, W * 0.72, 0.95, 0.16, 2.4, false);
    fr.box('concrete', -W * 0.36 + 0.08, F, D / 2 + 0.85, 0.16, 0.95, 1.7, 2.4, false);
    fr.box('concrete', W * 0.36 - 0.08, F, D / 2 + 0.85, 0.16, 0.95, 1.7, 2.4, false);
    // exterior concrete stair on the left side up to the landing door
    const sx = -W / 2 - 0.95, sw = 1.5, steps = 9;
    const zStart = 2.2, zEnd = -1.1, stepD = (zStart - zEnd) / steps;
    for (let i = 0; i < steps; i++) {
      const h = F * (i + 1) / steps;
      fr.box('concrete', sx, 0, zStart - (i + 0.5) * stepD, sw, h, stepD + 0.01, 2.6);
    }
    fr.box('concrete', sx, 0, -1.9, sw, F, 1.6, 2.6);
    reserve(x, z, Math.hypot(W + 2, D + 2) / 2 + 2.5);
  }

  function ffWarehouse(x, z, rot = 0, opts = {}) {
    const fr = makeFrame(x, z, rot, opts.baseY || 0);
    const W = opts.w || 24, D = opts.d || 14, H = opts.h || 7.4, t = 0.3;
    fr.box('floor', 0, 0, 0, W - 0.6, 0.08, D - 0.6, 3.0);
    wallX(fr, 'rusty', -W / 2, W / 2, D / 2, 0, H, t, [
      { at: 0, w: opts.doorW || 7.5, sill: 0, top: 4.8 },
      { at: -W / 2 + 4, w: 2.6, sill: 5.0, top: 6.2 },
      { at: W / 2 - 4, w: 2.6, sill: 5.0, top: 6.2 },
    ], 3.0, { windows: false });
    wallX(fr, 'rusty', -W / 2, W / 2, -D / 2, 0, H, t, [
      { at: -W / 4, w: 2.6, sill: 4.8, top: 6.2 },
      { at: W / 4, w: 2.6, sill: 4.8, top: 6.2 },
    ], 3.0, { windows: false });
    wallZ(fr, 'rusty', -W / 2, -D / 2, D / 2, 0, H, t, [
      { at: -D / 2 + 2.1, w: 1.25, sill: 0, top: 2.25 },
      { at: D / 2 - 3.2, w: 2.8, sill: 4.8, top: 6.1 },
    ], 3.0, { windows: false });
    wallZ(fr, 'rusty', W / 2, -D / 2, D / 2, 0, H, t, [{ at: 0, w: 3.4, sill: 4.8, top: 6.1 }], 3.0, { windows: false });
    fr.box('tin', 0, H, 0, W + 1.0, 0.28, D + 1.0, 3.0);
    for (const lx of [-W / 4, 0, W / 4]) fr.box('steel', lx, H + 0.28, 0, 1.6, 0.7, 2.2, 2.4, false);
    for (const lx of [-W / 4, W / 4]) for (const lz of [-D / 4, D / 4]) fr.box('steel', lx, 0.08, lz, 0.4, H - 0.08, 0.4, 2.0);
    if (opts.chimney) {
      fr.box('brick', -W / 2 - 1.6, 0, -D / 4, 2.2, H + 6.5, 2.2, 2.6);
      fr.box('concrete', -W / 2 - 1.6, H + 6.5, -D / 4, 2.6, 0.4, 2.6, 2.6, false);
    }
    reserve(x, z, Math.hypot(W + 2, D + 2) / 2 + 3);
  }

  function ffMansion(x, z, rot = 0) {
    const fr = makeFrame(x, z, rot);
    const W = 16, D = 11, F = 3.5, t = 0.32;
    fr.box('floor', 0, 0, 0, W - 0.9, 0.08, D - 0.9, 3.0);
    wallX(fr, 'plasterA', -W / 2, W / 2, D / 2, 0, F, t, [
      { at: 0, w: 2.2, sill: 0, top: 2.55 },
      { at: -5.4, w: 2.6, sill: 0.85, top: 2.55 },
      { at: 5.4, w: 2.6, sill: 0.85, top: 2.55 },
    ], 2.8);
    wallX(fr, 'plasterA', -W / 2, W / 2, -D / 2, 0, F, t, [
      { at: -4.8, w: 2.5, sill: 0.85, top: 2.55 },
      { at: 0, w: 2.5, sill: 0.85, top: 2.55 },
      { at: 4.8, w: 2.5, sill: 0.85, top: 2.55 },
    ], 2.8);
    wallZ(fr, 'plasterA', -W / 2, -D / 2, D / 2, 0, F, t, [
      { at: -2.4, w: 2.3, sill: 0.85, top: 2.55 }, { at: 2.4, w: 2.3, sill: 0.85, top: 2.55 },
    ], 2.8);
    wallZ(fr, 'plasterA', W / 2, -D / 2, D / 2, 0, F, t, [
      { at: -2.4, w: 2.3, sill: 0.85, top: 2.55 }, { at: 2.4, w: 2.3, sill: 0.85, top: 2.55 },
    ], 2.8);
    fr.box('concrete', 0, F - 0.26, 0, W - 2 * t, 0.26, D - 2 * t, 3.0);
    wallX(fr, 'plasterA', -W / 2, W / 2, D / 2, F, F * 2, t, [
      { at: 0, w: 1.4, sill: F, top: F + 2.3 },
      { at: -5.2, w: 2.6, sill: F + 0.9, top: F + 2.55 },
      { at: 5.2, w: 2.6, sill: F + 0.9, top: F + 2.55 },
    ], 2.8, { windows: false });
    wallX(fr, 'plasterA', -W / 2, W / 2, -D / 2, F, F * 2, t, [
      { at: -4.8, w: 2.5, sill: F + 0.9, top: F + 2.55 }, { at: 0, w: 2.5, sill: F + 0.9, top: F + 2.55 },
      { at: 4.8, w: 2.5, sill: F + 0.9, top: F + 2.55 },
    ], 2.8, { windows: false });
    wallZ(fr, 'plasterA', -W / 2, -D / 2, D / 2, F, F * 2, t, [
      { at: -2.4, w: 2.3, sill: F + 0.9, top: F + 2.55 }, { at: 2.4, w: 2.3, sill: F + 0.9, top: F + 2.55 },
    ], 2.8, { windows: false });
    wallZ(fr, 'plasterA', W / 2, -D / 2, D / 2, F, F * 2, t, [
      { at: -2.4, w: 2.3, sill: F + 0.9, top: F + 2.55 }, { at: 2.4, w: 2.3, sill: F + 0.9, top: F + 2.55 },
    ], 2.8, { windows: false });
    fr.box('concrete', 0, F * 2, 0, W + 1.2, 0.3, D + 1.2, 3.0);
    // front porch and balcony
    fr.box('concrete', 0, F - 0.2, D / 2 + 1.8, W * 0.6, 0.2, 3.6, 3.0);
    for (const lx of [-W * 0.27, -W * 0.09, W * 0.09, W * 0.27]) {
      fr.box('plasterA', lx, 0.08, D / 2 + 3.2, 0.55, F - 0.28, 0.55, 2.4);
    }
    fr.box('concrete', 0, F, D / 2 + 3.55, W * 0.6, 1.0, 0.18, 2.6, false);
    fr.box('concrete', -W * 0.3, F, D / 2 + 1.8, 0.18, 1.0, 3.4, 2.6, false);
    fr.box('concrete', W * 0.3, F, D / 2 + 1.8, 0.18, 1.0, 3.4, 2.6, false);
    // walled yard 26 x 20 with a 5 m front gate
    const yw = 1.8, yt = 0.34, yx = 13, yz0 = -10, yz1 = 10.5;
    fr.box('concrete', -9, 0, yz1, 8, yw, yt, 2.6);
    fr.box('concrete', 9, 0, yz1, 8, yw, yt, 2.6);
    fr.box('concrete', -yx, 0, (yz0 + yz1) / 2, yt, yw, yz1 - yz0, 2.6);
    fr.box('concrete', yx, 0, (yz0 + yz1) / 2, yt, yw, yz1 - yz0, 2.6);
    fr.box('concrete', 0, 0, yz0, yx * 2, yw, yt, 2.6);
    fr.box('concrete', -2.6, 0, yz1, 0.6, 2.3, 0.6, 2.4);
    fr.box('concrete', 2.6, 0, yz1, 0.6, 2.3, 0.6, 2.4);
    reserve(x, z, 19);
  }

  function addClockFace(fr, lx, lz, ry, y, size = 4.2) {
    const [wx, wz] = fr.P(lx, lz);
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateY(fr.rot + ry);
    g.translate(wx, fr.baseY + y, wz);
    addGeo('clock', g, false);
  }

  function ffTower(x, z) {
    const fr = makeFrame(x, z, 0);
    const S = 7.2, H = 27, t = 0.45;
    fr.box('floor', 0, 0, 0, S - 1.0, 0.08, S - 1.0, 3.0);
    wallX(fr, 'plasterA', -S / 2, S / 2, S / 2, 0, H, t, [
      { at: 0, w: 2.2, sill: 0, top: 2.7 },
      { at: 0, w: 1.6, sill: 12.5, top: 14.3 },
      { at: 0, w: 1.8, sill: 18.4, top: 20.2 },
    ], 2.8, { windows: false });
    wallX(fr, 'plasterA', -S / 2, S / 2, -S / 2, 0, H, t, [
      { at: 0, w: 1.6, sill: 12.5, top: 14.3 }, { at: 0, w: 1.8, sill: 18.4, top: 20.2 },
    ], 2.8, { windows: false });
    wallZ(fr, 'plasterA', -S / 2, -S / 2, S / 2, 0, H, t, [
      { at: 0, w: 1.6, sill: 12.5, top: 14.3 }, { at: 0, w: 1.8, sill: 18.4, top: 20.2 },
    ], 2.8, { windows: false });
    wallZ(fr, 'plasterA', S / 2, -S / 2, S / 2, 0, H, t, [
      { at: 0, w: 1.6, sill: 12.5, top: 14.3 }, { at: 0, w: 1.8, sill: 18.4, top: 20.2 },
    ], 2.8, { windows: false });
    for (const y of [8.4, 17.6, 25.6]) fr.box('concrete', 0, y, 0, S + 0.5, 0.5, S + 0.5, 2.8, false);
    const cy = 22.2, off = S / 2 + 0.1;
    addClockFace(fr, 0, off, 0, cy);
    addClockFace(fr, 0, -off, Math.PI, cy);
    addClockFace(fr, off, 0, Math.PI / 2, cy);
    addClockFace(fr, -off, 0, -Math.PI / 2, cy);
    // belfry: four corner posts + pyramid roof
    for (const lx of [-S / 2 + 0.6, S / 2 - 0.6]) for (const lz of [-S / 2 + 0.6, S / 2 - 0.6]) {
      fr.box('plasterA', lx, H, lz, 0.7, 3.6, 0.7, 2.4, false);
    }
    const roof = new THREE.ConeGeometry(S * 0.82, 5.2, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(x, H + 3.6 + 2.6, z);
    addGeo('tin', roof, false);
    reserve(x, z, 9.5);
  }

  function ffHangar(x, z, rot = 0) {
    const fr = makeFrame(x, z, rot);
    const W = 26, D = 20, H = 8.4, t = 0.35;
    fr.box('floor', 0, 0, 0, W - 0.7, 0.09, D - 0.7, 3.4);
    wallX(fr, 'rusty', -W / 2, W / 2, D / 2, 0, H, t, [
      { at: 0, w: 18, sill: 0, top: 5.8 },
      { at: -W / 2 + 2.6, w: 2.2, sill: 6.3, top: 7.5 },
      { at: W / 2 - 2.6, w: 2.2, sill: 6.3, top: 7.5 },
    ], 3.4, { windows: false });
    wallX(fr, 'rusty', -W / 2, W / 2, -D / 2, 0, H, t, [], 3.4, { windows: false });
    wallZ(fr, 'rusty', -W / 2, -D / 2, D / 2, 0, H, t, [{ at: -3.5, w: 5.5, sill: 2.0, top: 5.5 }], 3.4, { windows: false });
    wallZ(fr, 'rusty', W / 2, -D / 2, D / 2, 0, H, t, [{ at: 3.5, w: 5.5, sill: 2.0, top: 5.5 }], 3.4, { windows: false });
    fr.box('tin', 0, H, 0, W + 1.4, 0.32, D + 1.4, 3.4);
    for (const lx of [-W / 3, 0, W / 3]) fr.box('steel', lx, H + 0.32, 0, 0.3, 0.35, D + 1.2, 2.4, false);
    fr.box('wood', -6, 0.09, 4, 2.4, 2.0, 2.4, 2.0);
    fr.box('wood', 5.5, 0.09, -5, 2.8, 2.2, 2.0, 2.0);
    // attached control tower
    const tx = W / 2 + 3.4, tz = -D / 2 + 4;
    fr.box('concrete', tx, 0, tz, 5.2, 13.5, 5.2, 3.0);
    fr.box('plasterC', tx, 13.5, tz, 5.8, 2.2, 5.8, 2.8);
    fr.box('steel', tx, 15.7, tz, 6.2, 0.3, 6.2, 2.8, false);
    reserve(x, z, Math.hypot(W + 8, D + 8) / 2 + 2.5);
  }

  function ffGraveyard(x, z, rot = 0) {
    const fr = makeFrame(x, z, rot);
    const W = 30, D = 24;
    wallX(fr, 'plasterC', -W / 2, W / 2, D / 2, 0, 1.6, 0.36, [{ at: 0, w: 5, sill: 0, top: 1.6 }], 2.6, { windows: false });
    wallX(fr, 'plasterC', -W / 2, W / 2, -D / 2, 0, 1.6, 0.36, [], 2.6, { windows: false });
    wallZ(fr, 'plasterC', -W / 2, -D / 2, D / 2, 0, 1.6, 0.36, [], 2.6, { windows: false });
    wallZ(fr, 'plasterC', W / 2, -D / 2, D / 2, 0, 1.6, 0.36, [], 2.6, { windows: false });
    let k = 0;
    for (let iz = 0; iz < 8; iz++) for (let ix = 0; ix < 5; ix++) {
      const px = 2.6 + ix * 2.15, pz = -8 + iz * 2.35;
      fr.box('concrete', px, 0, pz, 0.72, 1.02 + (k % 3) * 0.12, 0.18, 2.0);
      if (k % 4 === 0) fr.box('concrete', px, 0.5, pz, 0.46, 0.1, 0.2, 2.0, false);
      k++;
    }
    const [wx, wz] = fr.P(-W / 2 + 6.6, -D / 2 + 5.6);
    const ch = makeFrame(wx, wz, rot);
    wallX(ch, 'plasterC', -3.5, 3.5, 2.75, 0, 3.4, 0.28, [
      { at: 0, w: 1.3, sill: 0, top: 2.2 }, { at: -2.3, w: 0.8, sill: 1.1, top: 2.2 }, { at: 2.3, w: 0.8, sill: 1.1, top: 2.2 },
    ], 2.4, { windows: false });
    wallX(ch, 'plasterC', -3.5, 3.5, -2.75, 0, 3.4, 0.28, [{ at: 0, w: 0.9, sill: 1.2, top: 2.2 }], 2.4, { windows: false });
    wallZ(ch, 'plasterC', -3.5, -2.75, 2.75, 0, 3.4, 0.28, [{ at: 0, w: 0.9, sill: 1.2, top: 2.2 }], 2.4, { windows: false });
    wallZ(ch, 'plasterC', 3.5, -2.75, 2.75, 0, 3.4, 0.28, [{ at: 0, w: 0.9, sill: 1.2, top: 2.2 }], 2.4, { windows: false });
    ch.box('tin', 0, 3.4, 0, 7.6, 0.22, 6.2, 2.4);
    ch.box('concrete', 0, 0, 0, 6.4, 0.08, 4.9, 2.4);
    reserve(x, z, Math.hypot(W, D) / 2 + 3);
  }

  function ffPeak(x, z, rot = 0) {
    const fr = makeFrame(x, z, rot);
    const S = 22, H = 2.4;
    fr.box('brick', 0, 0, 0, S, H, S, 3.0);
    fr.box('paving', 0, H - 0.04, 0, S + 0.7, 0.04, S + 0.7, 3.0, false);
    const steps = 8, run = 0.42, sw = 4.2;
    for (let i = 0; i < steps; i++) {
      const h = H * (i + 1) / steps;
      const off = S / 2 + (steps - i - 0.5) * run;
      fr.box('concrete', 0, 0, off, sw, h, run + 0.02, 2.6);
      fr.box('concrete', -off, 0, 0, run + 0.02, h, sw, 2.6);
    }
    ffHouse2(x, z, rot, 1, H);
    reserve(x, z, S * 0.72 + 3);
  }

  function ffContainer(x, z, rot, color = 'containerB', stack = 1, baseY = 0) {
    const fr = makeFrame(x, z, rot, baseY);
    for (let i = 0; i < stack; i++) fr.box(color, 0, i * 2.6, 0, 6.0, 2.55, 2.5, 2.6);
    reserve(x, z, 5.5);
  }
  function ffCrate(x, z, rot = 0, size = 1.3) {
    const fr = makeFrame(x, z, rot);
    fr.box('wood', 0, 0, 0, size, size, size, 1.8);
    reserve(x, z, 2.2);
  }
  function ffLowWall(x, z, rot = 0, len = 4.5, tag = 'concrete') {
    const fr = makeFrame(x, z, rot);
    fr.box(tag, 0, 0, 0, len, 1.15, 0.32, 2.2);
    reserve(x, z, len / 2 + 1.5);
  }

  // ---- layout (Free Fire Bermuda-inspired districts) ----
  // Roads: main cross + broken ring, all raised slabs on the flat island.
  addSlab('road', 0, -315, 0, 315, 9, 0.12);            // N-S
  addSlab('road', -315, 0, 315, 0, 9, 0.12);            // E-W
  for (const s of [-1, 1]) {
    addSlab('road', -118, s * 115, -5, s * 115, 7, 0.12);   // ring N/S segments (clear of main road)
    addSlab('road', 5, s * 115, 118, s * 115, 7, 0.12);
    addSlab('road', s * 115, -118, s * 115, -5, 7, 0.12);   // ring W/E segments
    addSlab('road', s * 115, 5, s * 115, 118, 7, 0.12);
  }
  // centre line dashes on the main roads
  for (let i = -300; i <= 300; i += 12) {
    if (Math.abs(i) > 4 && Math.abs(Math.abs(i) - 115) > 4) {
      const g1 = boxGeo(0.28, 0.03, 2.4, 0); g1.translate(0, 0.145, i); addGeo('paint', g1, false);
      const g2 = boxGeo(2.4, 0.03, 0.28, 0); g2.translate(i, 0.145, 0); addGeo('paint', g2, false);
    }
  }
  // dirt connectors from the ring to each district
  const paths = [
    [0, 118, -85, 168], [-118, -50, -165, -75], [0, -118, -85, -165],
    [0, -118, 105, -172], [118, 0, 190, 42], [118, 0, 170, -52],
    [118, 118, 150, 150], [0, 118, 20, 195], [-118, 115, -155, 155],
    [118, -115, 105, -170], [-115, 115, -100, 150],
  ];
  for (const [x1, z1, x2, z2] of paths) addSlab('path', x1, z1, x2, z2, 5.5, 0.1, 4.6);
  addSlab('paving', 9, -28, 35, -28, 26, 0.1, 4.2);   // clocktower plaza
  addSlab('paving', 22, -17, 22, -1, 5, 0.1, 4.2);    // plaza link to main road

  // --- central Clocktower Square ---
  ffTower(22, -30);
  ffHouse2(-28, -32, 0.08, 0);
  ffHouse2(55, -28, -Math.PI / 2, 1);
  ffShack(30, 13, 0.06, 0);
  ffWarehouse(47, 18, 0, { w: 13, d: 8, h: 4.6, doorW: 4.2 });   // small market shed
  ffLowWall(32, -8, 0, 5, 'concrete');
  ffLowWall(12, -44, Math.PI / 2, 5, 'concrete');
  ffCrate(30, -44, 0.3); ffCrate(36, -43, -0.2); ffCrate(33, -40, 0.7);

  // --- North: Factory (NW) ---
  ffWarehouse(-85, -168, 0.12, { chimney: true });
  ffWarehouse(-42, -192, -0.2, { w: 18, d: 12, h: 6.4, doorW: 6 });
  ffContainer(-60, -148, 0.1, 'containerO', 2);
  ffContainer(-52, -148, 0.1, 'containerB', 1);
  ffContainer(-70, -188, 1.3, 'containerR', 1);
  ffContainer(-108, -152, 0.4, 'containerG', 2);
  ffCrate(-96, -142, 0.2); ffCrate(-99, -146, 0.6); ffCrate(-73, -140, 0.1);
  ffLowWall(-70, -150, 0, 5, 'concrete'); ffLowWall(-100, -166, Math.PI / 2, 5, 'concrete');

  // --- North-east: Mill ---
  ffWarehouse(105, -172, 0, { w: 26, d: 15, h: 8, doorW: 8 });
  {
    const fr = makeFrame(140, -170, 0);
    fr.box('concrete', 0, 0, 0, 8.2, 9, 8.2, 3.0);
    fr.box('steel', 0, 9, 0, 9.0, 0.4, 9.0, 2.8, false);
    const cone = new THREE.ConeGeometry(4.6, 3.6, 10);
    cone.translate(140, 12.6, -170); addGeo('tin', cone, false);
    reserve(140, -170, 7);
  }
  ffShack(70, -160, 0.1, 1);
  ffShack(126, -142, -0.4, 2);
  ffContainer(94, -150, 0.2, 'containerB', 1); ffContainer(87, -152, 0.2, 'containerR', 2);
  ffCrate(118, -155, 0.4); ffCrate(121, -151, 0.1);

  // --- East: Peak (raised compound with the big house on top) ---
  ffPeak(175, -55, 0.05);
  ffShack(148, -78, 0.3, 3);
  ffCrate(158, -38, 0.2); ffCrate(192, -40, 0.5);

  // --- East: Shipyard / waterfront (sea at the edge) ---
  ffWarehouse(205, 55, -0.05, { w: 22, d: 13, h: 7, doorW: 6.5 });
  ffShack(182, 88, 0.08, 2);
  ffShack(224, 30, -0.15, 0);
  ffContainer(186, 24, 0.2, 'containerB', 2);
  ffContainer(194, 26, 0.2, 'containerO', 1);
  ffContainer(214, 88, 1.4, 'containerG', 1);
  ffContainer(222, 84, 1.4, 'containerR', 2);
  ffCrate(205, 78, 0.2); ffCrate(208, 82, 0.7);
  // wooden pier from the shore out over the sea
  {
    const fr = makeFrame(308, 55, 0);
    for (let i = 0; i < 12; i++) fr.box('wood', i * 3.0, 0.25, 0, 2.8, 0.28, 8.4, 2.4);
    for (const lx of [2, 12, 22, 32]) for (const lz of [-3.8, 3.8]) fr.box('wood', lx, -2.2, lz, 0.35, 2.7, 0.35, 2.0);
  }
  ffLowWall(196, 40, 0.1, 5, 'concrete');

  // --- West: Mansion ---
  ffMansion(-180, 40, 0);
  ffShack(-140, 18, 0.4, 1);
  ffShack(-214, 78, -0.2, 3);
  ffCrate(-210, 20, 0.2); ffCrate(-150, 62, 0.5);

  // --- North-west: Graveyard ---
  ffGraveyard(-165, -95, 0.04);
  ffHouse2(-205, -120, 0.2, 2);
  ffShack(-130, -130, 0.1, 0);

  // --- South-west: Pochinok village ---
  ffHouse2(-185, 150, 0.06, 3);
  ffHouse2(-140, 150, -0.05, 0);
  ffShack(-185, 185, 0.1, 1);
  ffShack(-138, 184, -0.12, 2);
  ffHouse2(-160, 210, 0.04, 1);
  ffShack(-200, 212, 0.2, 0);
  ffLowWall(-162, 168, 0, 4.5, 'concrete');
  ffCrate(-150, 172, 0.3); ffCrate(-170, 168, 0.5);
  ffContainer(-120, 205, 0.3, 'containerO', 1);

  // --- South-east: Hangar / airfield ---
  ffHangar(150, 160, 0);
  addSlab('road', 80, 222, 250, 222, 14, 0.12, 6);     // runway
  for (let i = 90; i <= 240; i += 10) {
    const g = boxGeo(4, 0.03, 0.35, 0); g.translate(i, 0.145, 222); addGeo('paint', g, false);
  }
  ffShack(95, 165, 0.1, 1);
  ffShack(205, 180, -0.2, 3);
  ffContainer(190, 205, 0.05, 'containerB', 1);
  ffContainer(197, 205, 0.05, 'containerG', 2);
  ffCrate(168, 188, 0.3); ffCrate(112, 190, 0.6);
  ffLowWall(130, 188, 0, 5, 'concrete');

  // --- South: Katulistiwa ---
  ffHouse2(20, 198, 0.05, 2);
  ffShack(45, 205, -0.1, 0);
  ffShack(-18, 210, 0.15, 1);
  ffContainer(58, 190, 0.4, 'containerR', 1);
  ffContainer(64, 196, 0.4, 'containerB', 2);
  ffLowWall(14, 188, 0, 5, 'concrete');
  ffCrate(36, 188, 0.2);

  // --- scattered road shacks / cover ---
  ffShack(-45, -45, 0.2, 2);
  ffShack(45, 52, -0.15, 3);
  ffHouse2(58, -72, 0.05, 1);
  ffHouse2(-60, 72, -0.08, 0);
  ffShack(95, 95, 0.3, 1);
  ffShack(-95, 95, -0.25, 0);
  ffShack(-92, -45, 0.1, 3);
  ffShack(75, -40, -0.1, 2);
  ffHouse2(-50, -95, 0.02, 3);
  ffShack(88, 40, 0.2, 0);
  ffLowWall(-22, 30, 0.3, 4, 'concrete');
  ffLowWall(22, -92, 1.2, 4, 'concrete');
  ffCrate(-35, 12, 0.3); ffCrate(38, 90, 0.7); ffCrate(-38, -18, 0.1);

  // ---- trees and rocks (instanced, from the shared BR2 prop GLBs) ----
  const rnd = mulberry32(0x5f3759df);
  const scattered = [];
  function freeSpot(x, z, pad = 3) {
    if (Math.abs(Math.abs(x) - 115) < 8 || Math.abs(Math.abs(z) - 115) < 8) return false;
    if (Math.abs(x) < 9 || Math.abs(z) < 9) return false;
    for (const b of blocks) {
      const rr = b.r + pad;
      if ((x - b.x) * (x - b.x) + (z - b.z) * (z - b.z) < rr * rr) return false;
    }
    return true;
  }
  let tries = 0;
  while (scattered.length < 190 && tries < 4000) {
    tries++;
    const x = (rnd() * 2 - 1) * 305, z = (rnd() * 2 - 1) * 305;
    if (ffLandHeight(x, z) < -0.35) continue;
    if (!freeSpot(x, z, 5.5)) continue;
    if (scattered.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < 56)) continue;
    const inArena = Math.abs(x) <= ARENA_HALF && Math.abs(z) <= ARENA_HALF;
    scattered.push({ x, z, y: ffLandHeight(x, z) - 0.15, rot: rnd() * Math.PI * 2, scale: 0.85 + rnd() * 0.65 });
    if (inArena) addColBox(0.55, 2.6, 0.55, x, ffLandHeight(x, z), z, rnd() * 1.5);
  }
  const rocks = [];
  let rt = 0;
  while (rocks.length < 46 && rt < 1200) {
    rt++;
    const x = (rnd() * 2 - 1) * 312, z = (rnd() * 2 - 1) * 312;
    if (ffLandHeight(x, z) < -0.5) continue;
    if (!freeSpot(x, z, 6)) continue;
    if (scattered.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < 30)) continue;
    rocks.push({ x, z, y: ffLandHeight(x, z) - 0.55, rot: rnd() * Math.PI * 2, scale: 0.55 + rnd() * 0.9 });
  }
  function addScatter(protoKey, spots) {
    const proto = gltf[protoKey];
    if (!proto?.scene || !spots.length) return 0;
    proto.scene.updateMatrixWorld(true);
    const meshes = [];
    proto.scene.traverse(n => { if (n.isMesh) meshes.push(n); });
    if (!meshes.length) return 0;
    const dummy = new THREE.Object3D();
    for (const m of meshes) {
      const inst = new THREE.InstancedMesh(m.geometry, m.material, spots.length);
      inst.name = 'FF:scatter:' + protoKey + ':' + (m.name || 'mesh');
      spots.forEach((sp, i) => {
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(0, sp.rot, 0);
        dummy.scale.setScalar(sp.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      visual.add(inst);
    }
    return meshes.length;
  }
  const scatterDraws = addScatter('br2_prop_tree', scattered) + addScatter('br2_prop_rock', rocks);

  // ---- merge buckets into chunk meshes (one draw per chunk+material) ----
  const chunks = new Map(); // chunkKey -> { center, radius, meshes }
  let tris = 0, draws = 0;
  for (const [key, geos] of buckets) {
    const [ck, tag] = key.split('|');
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[tag] || mats.concrete);
    mesh.name = 'FF:' + ck + ':' + tag;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = true;
    merged.computeBoundingSphere();
    visual.add(mesh); created.push(merged); draws++;
    const idx = merged.getIndex();
    tris += idx ? idx.count / 3 : merged.getAttribute('position').count / 3;
    merged.computeBoundingBox();
    const bb = merged.boundingBox;
    let ch = chunks.get(ck);
    if (!ch) chunks.set(ck, ch = { box: new THREE.Box3(), meshes: [] });
    ch.box.union(bb);
    ch.meshes.push(mesh);
  }
  const chunkList = [];
  for (const ch of chunks.values()) {
    const sphere = ch.box.getBoundingSphere(new THREE.Sphere());
    chunkList.push({ center: sphere.center.clone(), radius: sphere.radius, meshes: ch.meshes });
  }
  // collision mesh: one merged, hidden, double-sided mesh for the BVH / grid
  if (colGeoms.length) {
    const colGeo = mergeGeometries(colGeoms, false);
    for (const g of colGeoms) g.dispose();
    if (colGeo) {
      const col = new THREE.Mesh(colGeo, COL_MAT);
      col.name = 'FF:collision';
      collision.add(col);
    }
  }
  collision.visible = false;

  // ---- culling / ground / bot helpers ----
  const cullBr2 = (camPos) => {
    for (const c of chunkList) {
      const dx = camPos.x - c.center.x, dy = camPos.y - c.center.y, dz = camPos.z - c.center.z;
      const visible = Math.sqrt(dx * dx + dy * dy + dz * dz) - c.radius < CULL_DIST;
      for (const m of c.meshes) m.visible = visible;
      if (c.instances) for (const m of c.instances) m.visible = visible;
    }
    water.visible = true;
  };
  const terrainGroundAt = (x, z) => ffLandHeight(x, z);
  const inStructureCell = (x, z) => structCells.has(Math.floor(x / 20) + ':' + Math.floor(z / 20));

  visual.userData.stats = {
    map: 'ffbay', blocks: blocks.length, trees: scattered.length, rocks: rocks.length,
    windows: windows.length, drawCalls: draws + scatterDraws + 3, triangles: Math.round(tris),
  };

  if (LITE) { liteConvert(visual); visual.setCached(true); }
  cullBr2(new THREE.Vector3());

  return {
    visual, collision, waterMixer: null, cullBr2, terrainGroundAt, inStructureCell, windows,
    disposeVisualBatches: () => {
      for (const m of chunkList) for (const mesh of m.meshes) { mesh.geometry?.dispose?.(); }
      for (const g of created) g.dispose?.();
    },
  };
}
