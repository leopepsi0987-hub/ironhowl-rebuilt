import * as THREE from 'three';
import { A, ensureQuiet, loadBuildModel } from './assets.js';
import { parkPlane } from './livery.js';
import { world } from './world.js';

// IRONHOWL airport departure hall: the battle-royale waiting room.
//
// A big terminal departures hall that holds 30 operatives (30 standing plates
// in the centre), glass curtain walls and a central shutter that stays shut for
// the 25 s countdown. At zero the shutters slide open, the "GO GO GO" shout
// plays and a red/blue ground marker lights up on the apron at the parked
// transport's door. Reaching that marker boards the plane and the match
// continues on the normal path; miss the boarding window and the queue ends.
//
// +X is the departure axis (door end), same as every earlier bay, so the queue
// avatar, the door cinematic and the camera framing keep working.
//
// Geometry + collision come from ONE source list: every static piece goes
// through the same addBox/addCyl/addBar helpers; the textured visual buckets
// are welded + merged per material, and the pieces flagged solid are built
// again into ONE untextured collision mesh (same boxes, rotations, positions).
// Doors and stairs collide exactly where they are drawn; there is no separate
// hand-typed collider table to drift out of sync.
//
// Phone cost: every static surface is a real CC0 photo KTX2 tile (the repo's
// 1K/512 tiles) tinted to the Frostline Bay lobby's dark steel-blue palette,
// merged per material into one indexed draw call and rendered with unlit
// MeshBasicMaterial. The 2K garage-floor tile is NOT pulled by the hall (1K
// tiles only); extra tiles load in parallel with an 8 s timeout and fall back
// to the four bay tiles already loaded, so a slow phone never sits on a silent
// background download. Per-frame work is the two door leaves + their colliders,
// the status lamps, the pulsing ground marker and the door gust.
//
// Voice credit: audio/go-go-go.mp3 is "Go Go Go - (Version 2) Northern British
// Soldier" by theuncertainman, freesound.org/s/402643, CC BY 4.0.
// The hall sits inside the bay runtime's own walk box (x -20..26, |z| < 20) and
// reads the queue avatar from world.scene, so main.js and runtime/bay.js stay
// untouched.

export const LAUNCH_SECONDS = 25;
export const BOARD_SECONDS = 15;
const clamp = THREE.MathUtils.clamp;

// Never let a background model/tile fetch leave the hall waiting silently.
function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label + ' timed out')), ms);
    Promise.resolve(promise).then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

export function launchTiming(elapsed, seconds = LAUNCH_SECONDS, boardSeconds = BOARD_SECONDS) {
  const t = clamp(elapsed, 0, seconds + boardSeconds + 1);
  const left = Math.max(0, Math.ceil(seconds - t));
  const opening = clamp((t - (seconds - 0.9)) / 1.15, 0, 1);
  const door = opening * opening * (3 - 2 * opening);
  const open = t >= seconds;
  const boardLeft = Math.max(0, Math.ceil(seconds + boardSeconds - t));
  const phase = t < seconds ? 'wait' : t < seconds + boardSeconds ? 'board' : 'timeout';
  return { left, door, open, boardLeft, phase, done: t >= seconds + boardSeconds, cinematic: false };
}

export const HALL = Object.freeze({
  back: -18, front: 24, halfWidth: 18, ceiling: 13,
  doorTop: 9.5, doorHalf: 5, leafZ: 2.5,
  spawn: Object.freeze({ x: 10, z: 0 }),
});

// Red/blue ground marker on the apron, right where the parked plane meets the
// building. The plane is slid out until its near side sits just past this ring.
export const ZONE = Object.freeze({ x: 25.4, z: 0, r: 2.5 });

const TEX = (f) => new URL('./tex/' + f, import.meta.url).href;

function mergeInto(target, geom, matrix) {
  if (matrix) geom.applyMatrix4(matrix);
  target.push(geom);
}
// Meshopt-style geometry pass: weld every bucket into ONE indexed buffer
// (positions + UVs for the unlit visual buckets; positions only for the
// untextured collision pass).
function mergedGeometry(list, withUV = true) {
  const pos = [], uvs = [], idx = [];
  const seen = new Map();
  let count = 0;
  for (const g of list) {
    const p = g.attributes.position, u = g.attributes.uv, index = g.index;
    const n = index ? index.count : p.count;
    for (let i = 0; i < n; i++) {
      const k = index ? index.getX(i) : i;
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
      const tu = withUV && u ? u.getX(k) : 0, tv = withUV && u ? u.getY(k) : 0;
      const key = withUV
        ? Math.round(x * 512) + ',' + Math.round(y * 512) + ',' + Math.round(z * 512) + ',' + Math.round(tu * 1024) + ',' + Math.round(tv * 1024)
        : Math.round(x * 512) + ',' + Math.round(y * 512) + ',' + Math.round(z * 512);
      let id = seen.get(key);
      if (id === undefined) {
        id = count++; seen.set(key, id);
        pos.push(x, y, z);
        if (withUV) uvs.push(tu, tv);
      }
      idx.push(id);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (withUV) out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

export function makeLaunchBay() {
  const visual = new THREE.Group();
  // the room itself is unlit (basic materials + photo tiles); the streamed
  // models (plane, trees) are lit, so they get a small sky rig
  const sky = new THREE.HemisphereLight(0xe8f2fa, 0x7f8674, 1.3); sky.position.set(0, 30, 0);
  const sun = new THREE.DirectionalLight(0xfff4e2, 1.05); sun.position.set(60, 80, 40);
  const fill = new THREE.AmbientLight(0xffffff, 0.35);
  visual.add(sky, sun, fill);
  const collision = new THREE.Group();
  const { back, front, halfWidth: hw, ceiling, doorTop, doorHalf, leafZ, spawn } = HALL;
  const midX = (front + back) / 2, floorW = front - back, floorD = hw * 2;

  const basic = (color) => new THREE.MeshBasicMaterial({ color });
  const emblemTex = new THREE.TextureLoader().load(TEX('art.webp'));
  emblemTex.colorSpace = THREE.SRGBColorSpace; emblemTex.anisotropy = 8;
  const wordTex = new THREE.TextureLoader().load(TEX('word.webp'));
  wordTex.colorSpace = THREE.SRGBColorSpace; wordTex.anisotropy = 8;

  const TAU = Math.PI * 2;
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, x: c.getContext('2d') }; };
  const rng = (seed) => { let a = seed; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hallTex = [];
  const ctex = (c, rx = 1, ry = 1) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 8;
    hallTex.push(t);
    return t;
  };
  // lobby hazard chevron (olive/amber diagonals on near-black)
  function chevronCanvas() {
    const { c, x: g } = cv(256, 64);
    g.fillStyle = '#181b19'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#8a7a49';
    for (let x = -64; x < 320; x += 64) {
      g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 28, 64); g.lineTo(x + 60, 0); g.lineTo(x + 32, 0); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(235,220,190,.08)';
    for (let x = -64; x < 320; x += 64) {
      g.beginPath(); g.moveTo(x + 2, 8); g.lineTo(x + 30, 8); g.lineTo(x + 56, 0); g.lineTo(x + 52, 0); g.lineTo(x + 28, 8); g.lineTo(x + 6, 8); g.closePath(); g.fill();
    }
    const r = rng(5);
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1;
    for (let i = 0; i < 12; i++) { const x = r() * 256, y = r() * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 26 - 13, y + r() * 8 - 4); g.stroke(); }
    return c;
  }

  // ---- real CC0 photo KTX2 tile materials (1K/512 repo tiles only), tinted to
  // the lobby's dark steel-blue palette. key: assets.js KTX2 key; fallback: a
  // bay tile already loaded by bayKeys so every face is textured on frame one
  // while the extra tiles stream in.
  const TILE = {
    floor:  ['ff_tex_plate', 0x7b8b86, 'arena_tex_bay-floor'],   // 1K plate (2K garage floor NOT used here)
    wall:   ['ff_tex_wall',  0x5f776f, 'arena_tex_bay-steel'],
    panel:  ['ff_tex_plate', 0x6a7871, 'arena_tex_bay-steel'],
    steel:  ['ff_tex_steel', 0x9aa39b, 'arena_tex_bay-steel'],
    deep:   ['ff_tex_steel', 0x4d5752, 'arena_tex_bay-steel'],
    dark:   ['arena_tex_concrete', 0x232927, 'arena_tex_concrete'],
    deck:   ['ff_tex_deck',  0xa9b2ab, 'arena_tex_bay-steel'],
    wood:   ['arena_tex_planks', 0x9a7c58, 'arena_tex_bay-floor'],
    apron:  ['arena_tex_concrete', 0xa4aba6, 'arena_tex_concrete'],
    field:  ['arena_tex_orchard', 0x93a878, 'arena_tex_bay-floor'],
    dirt:   ['arena_tex_dust', 0xb0a184, 'arena_tex_bay-floor'],
    dock:   ['arena_tex_dock', 0xb8bfba, 'arena_tex_bay-steel'],
    seat:   ['ff_tex_steel', 0x4a6b82, 'arena_tex_bay-steel'],
    brick:  ['arena_tex_bay-brick', 0x8a7666, 'arena_tex_bay-brick'],
    door:   ['arena_tex_bay-steel', 0x74827f, 'arena_tex_bay-steel'],
    trim:   ['ff_tex_plate', 0xb9b3a2, 'arena_tex_concrete'],
    inlay:  ['ff_tex_steel', 0x88908a, 'arena_tex_bay-steel'],
    bagR:   ['arena_tex_burlap', 0xb04a42, 'arena_tex_bay-floor'],
    bagB:   ['arena_tex_burlap', 0x43689e, 'arena_tex_bay-floor'],
    bagG:   ['arena_tex_burlap', 0x63864e, 'arena_tex_bay-floor'],
    chain:  ['ff_tex_steel', 0x6b746e, 'arena_tex_bay-steel'],
    ring:   ['ff_tex_steel', 0x2c3531, 'arena_tex_bay-steel'],
    rock:   ['arena_tex_concrete', 0x7f8782, 'arena_tex_bay-floor'],
    leaf:   ['arena_tex_orchard', 0x4f7a52, 'arena_tex_bay-floor'],
    screen: ['arena_tex_bay-steel', 0x2f5867, 'arena_tex_bay-steel'],
  };
  const TILE_SIZE = {
    floor: 6, wall: 5.4, panel: 2.4, steel: 2.4, deep: 2.4, dark: 1.6,
    deck: 4.5, wood: 2.0, apron: 9, field: 16, dirt: 5, dock: 3,
    seat: 1.2, brick: 3, door: 2.2, trim: 1.2, inlay: 1.4,
    bagR: 0.7, bagB: 0.7, bagG: 0.7, chain: 0.8, ring: 1.5,
    rock: 1.5, leaf: 0.9, screen: 0.7,
  };
  const tileMats = [];
  const colors = {};
  for (const [label, [key, tint, fallback]] of Object.entries(TILE)) {
    const mat = new THREE.MeshBasicMaterial({ color: tint });
    colors[label] = mat;
    tileMats.push({ mat, key, fallback });
  }
  colors.glass = new THREE.MeshBasicMaterial({ color: 0xa8cfe0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  colors.amber = new THREE.MeshBasicMaterial({ color: 0xffbe78, toneMapped: false });
  colors.light = new THREE.MeshBasicMaterial({ color: 0xfff3dd, toneMapped: false });
  colors.cyan = new THREE.MeshBasicMaterial({ color: 0xffe9c8, toneMapped: false });
  colors.lampOpen = new THREE.MeshBasicMaterial({ color: 0x8ff0db, toneMapped: false });
  colors.lampShut = new THREE.MeshBasicMaterial({ color: 0xffb066, toneMapped: false });
  for (const [mat, key, fallback] of [
    [colors.glass, 'ff_tex_steel', 'arena_tex_bay-steel'],
    [colors.amber, 'ff_tex_plate', 'arena_tex_bay-steel'],
    [colors.light, 'ff_tex_plate', 'arena_tex_concrete'],
    [colors.cyan, 'ff_tex_plate', 'arena_tex_bay-steel'],
    [colors.lampOpen, 'ff_tex_plate', 'arena_tex_bay-steel'],
    [colors.lampShut, 'ff_tex_plate', 'arena_tex_bay-steel'],
  ]) tileMats.push({ mat, key, fallback });
  const ridgeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  tileMats.push({ mat: ridgeMat, key: 'arena_tex_concrete', fallback: 'arena_tex_bay-floor' });
  const tilePrepared = new Set();
  function applyTextures() {
    for (const { mat, key, fallback } of tileMats) {
      const t = A.data[key] || (fallback ? A.data[fallback] : null) || null;
      if (!t) continue;
      if (!tilePrepared.has(t)) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (t.repeat && t.repeat.set) t.repeat.set(1, 1);
        t.needsUpdate = true;
        tilePrepared.add(t);
      }
      if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; }
    }
  }
  // main.js's bayKeys only guarantee the four arena bay tiles; quietly pull
  // the rest of the CC0 photo tiles in PARALLEL, each capped by a timeout and
  // falling back to an already-loaded bay tile if it never lands.
  const BAY_KEYS = ['arena_tex_concrete', 'arena_tex_bay-brick', 'arena_tex_bay-floor', 'arena_tex_bay-steel'];
  const EXTRA_TILES = [...new Set(Object.values(TILE).map((r) => r[0]))].filter((k) => !BAY_KEYS.includes(k));
  for (const key of EXTRA_TILES) {
    withTimeout(ensureQuiet([key]), 8000, key)
      .then(() => applyTextures())
      .catch((e) => { console.warn('[hall] tile fallback', key, e && e.message); });
  }

  // ---- tiny canvas textures (signage, departure screen, stair steps) ----
  const canvas2d = (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return { c, x: c.getContext('2d') };
  };
  function signTexture(text, { w = 512, h = 128, bg = '#0b1418', fg = '#e8e2d4', accent = '#c98a4e', size = 62 } = {}) {
    const { c, x } = canvas2d(w, h);
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.fillStyle = accent; x.fillRect(0, 0, Math.round(w * 0.022), h);
    x.strokeStyle = accent; x.lineWidth = 4; x.strokeRect(3, 3, w - 6, h - 6);
    x.fillStyle = fg; x.font = '800 ' + size + 'px system-ui,sans-serif';
    x.textBaseline = 'middle'; x.fillText(text, w * 0.065, h * 0.54, w * 0.9);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  // steps drawn on every stair tread: dark steel with a cream nosing
  const stepsTex = (() => {
    const { c, x } = canvas2d(256, 32);
    for (let i = 0; i < 4; i++) {
      const x0 = i * 64;
      x.fillStyle = '#3d4643'; x.fillRect(x0, 0, 52, 32);
      x.fillStyle = '#c9c2ae'; x.fillRect(x0, 0, 3, 32);
      x.fillStyle = '#58625e'; x.fillRect(x0 + 52, 0, 4, 32);
      x.fillStyle = '#1d2321'; x.fillRect(x0 + 56, 0, 8, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  })();
  colors.steps = new THREE.MeshBasicMaterial({ map: stepsTex });

  // ---- builders: one source list -> textured visual buckets + solid pass ----
  const buckets = new Map();
  const solidParts = [];
  const bucket = (label) => { if (!buckets.has(label)) buckets.set(label, []); return buckets.get(label); };
  const _m = new THREE.Matrix4(), _ms = new THREE.Matrix4(), _e = new THREE.Euler();
  const tileOf = (label, tile) => (tile ?? TILE_SIZE[label] ?? 1);
  function tileUV(g, w, h, d, tile, tileV) {
    const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
      const i = 4 * f + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / (tileV ?? tile));
    }
  }
  function matrixFor(x, y, z, opts) {
    _e.set(opts.rotX || 0, opts.rotY || 0, opts.rotZ || 0);
    _ms.makeRotationFromEuler(_e); _ms.setPosition(x, y, z);
    return _ms;
  }
  function addSolidBox(w, h, d, x, y, z, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.applyMatrix4(matrixFor(x, y, z, opts));
    solidParts.push(g);
  }
  function addBlocker(w, h, d, x, y, z, opts = {}) { addSolidBox(w, h, d, x, y, z, opts); }
  function addBox(label, w, h, d, x, y, z, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const tt = tileOf(label, opts.tile);
    tileUV(g, w, h, d, tt, opts.tileV);
    _e.set(opts.rotX || 0, opts.rotY || 0, opts.rotZ || 0);
    _m.makeRotationFromEuler(_e); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
    if (opts.solid) addSolidBox(w, h, d, x, y, z, opts);
  }
  function addCyl(label, r, len, x, y, z, axis = 'y', seg = 8, tile = null, opts = {}) {
    const build = () => {
      const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
      if (axis === 'x') g.rotateZ(Math.PI / 2);
      else if (axis === 'z') g.rotateX(Math.PI / 2);
      return g;
    };
    const g = build();
    const tt = tileOf(label, tile), uv = g.attributes.uv;
    if (uv) {
      const ru = Math.max(0.25, (2 * Math.PI * r) / tt), rv = Math.max(0.25, len / tt);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
    }
    _m.identity(); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
    if (opts.solid) {
      const cg = build();
      _ms.identity(); _ms.setPosition(x, y, z);
      cg.applyMatrix4(_ms);
      solidParts.push(cg);
    }
  }
  const addPlane = (label, w, h, x, y, z, rotY = 0, rotX = 0, rotZ = 0, tile = null) => {
    const g = new THREE.PlaneGeometry(w, h);
    if (label !== 'banner') {
      const tt = tileOf(label, tile), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tt, uv.getY(i) * h / tt);
    }
    _e.set(rotX, rotY, rotZ);
    _m.makeRotationFromEuler(_e); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
  };
  const addBall = (label, r, x, y, z, sx = 1, sy = 1, sz = 1, detail = 1, tile = null) => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const uv = g.attributes.uv, tt = tileOf(label, tile), sc = Math.max(0.5, (2 * r) / tt);
    if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sc, uv.getY(i) * sc);
    g.scale(sx, sy, sz);
    _m.identity(); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
  };
  // a bar between two points that both lie in a YZ plane at a fixed X
  function addBarYZ(label, x, y0, z0, y1, z1, t, opts = {}) {
    const len = Math.hypot(y1 - y0, z1 - z0);
    addBox(label, t, t, len, x, (y0 + y1) / 2, (z0 + z1) / 2, { ...opts, rotX: -Math.atan2(y1 - y0, z1 - z0) });
  }

  // ============================ floor ======================================
  addBox('floor', floorW, .4, floorD, midX, -.2, 0, { tile: 6, solid: true });
  addBox('field', 900, .2, 900, front + 40, -.2, 0, { tile: 16, solid: true });
  addBox('apron', 74, .3, 122, front + 36, -.16, 0, { tile: 9, solid: true });
  // door threshold flush with the hall floor (no lip, no seam, no hole)
  addBox('dock', 2.2, .06, 10.8, front + .2, -.03, 0, { tile: 3, solid: true });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, r = 46 + (i % 5) * 12;
    addBox('dirt', 10 + (i % 4) * 5, .06, 7 + (i % 3) * 5, front + 30 + Math.cos(a) * r, -.055, Math.sin(a) * r * 1.5, { tile: 5 });
  }
  // painted taxi walkway from the shutter to the glowing boarding zone
  addBox('dock', 7, .04, 26, front + 12, -.02, 0, { tile: 3, solid: true });
  for (const z of [-3.7, 3.7]) addBox('inlay', 27, .012, .2, front + 11.5, .004, z);
  addBox('amber', .3, .02, 10.4, front - 2.6, .014, 0);
  addBox('amber', .3, .02, floorD - 8, back + 2.0, .014, 0);
  for (const z of [-6.4, -2.2, 2.2, 6.4]) addBox('inlay', 26, .012, .18, 11, .012, z);
  // 30 standing plates: five rows of six, facing the gate
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k < 6; k++) {
      const x = -2 + row * 4.5, z = -12.5 + k * 5;
      addPlane('trim', 1.6, 1.6, x, .016, z, 0, -Math.PI / 2);
      addPlane('steel', 1.34, 1.34, x, .018, z, 0, -Math.PI / 2);
      addPlane('inlay', 1.14, 1.14, x, .02, z, 0, -Math.PI / 2);
    }
  }
  for (const z of [-2.8, 2.8]) addBox('dark', 3.2, .02, 5.0, front - 4.0, .022, z);

  // ---- Frostline Bay floor dressing: hazard chevron strips (lobby style),
  // a grime / wet / painted-light-pool overlay and the dark wall base. ----
  const chevBase = chevronCanvas();
  const chevZBase = (() => {
    const { c, x: g } = cv(64, 256);
    g.save(); g.translate(32, 128); g.rotate(Math.PI / 2); g.drawImage(chevBase, -128, -32); g.restore();
    return c;
  })();
  function chevStrip(len, thick, x, z, alongZ = false) {
    const t = new THREE.CanvasTexture(alongZ ? chevZBase : chevBase);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (alongZ) t.repeat.set(1, Math.max(1, Math.round(len / 1.1)));
    else t.repeat.set(Math.max(1, Math.round(len / 1.1)), 1);
    hallTex.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(alongZ ? thick : len, alongZ ? len : thick), new THREE.MeshBasicMaterial({ map: t }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .023, z); visual.add(m);
    return m;
  }
  chevStrip(10.2, 0.8, front - 5.4, 0);
  for (const s of [-1, 1]) chevStrip(floorW - 3.5, 0.42, midX, s * (hw - 1.25));
  chevStrip(10.0, 0.36, front + 7.5, 4.15);
  chevStrip(10.0, 0.36, front + 7.5, -4.15);

  const floorOverlay = (() => {
    const { c, x: g } = cv(1024, 1024); const r = rng(91);
    for (let i = 0; i < 26; i++) {
      const x = r() * 1024, y = r() * 1024, rad = 22 + r() * 110;
      const wet = r() < 0.4;
      const rg = g.createRadialGradient(x, y, rad * 0.15, x, y, rad);
      rg.addColorStop(0, wet ? 'rgba(36,50,58,0.42)' : 'rgba(8,10,9,0.5)');
      rg.addColorStop(0.65, wet ? 'rgba(36,50,58,0.20)' : 'rgba(8,10,9,0.22)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 70; i++) {
      const x = r() * 1024, y = r() * 1024, len = 20 + r() * 130, a = (r() - 0.5) * 2.4;
      g.strokeStyle = r() < 0.55 ? `rgba(10,12,11,${(0.12 + r() * 0.22).toFixed(2)})` : `rgba(210,212,200,${(0.04 + r() * 0.10).toFixed(2)})`;
      g.lineWidth = 1 + r() * 4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    let lg = g.createLinearGradient(0, 0, 64, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.62)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg; g.fillRect(0, 0, 64, 1024);
    lg = g.createLinearGradient(1024, 0, 960, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.62)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg; g.fillRect(960, 0, 64, 1024);
    lg = g.createLinearGradient(0, 0, 0, 64); lg.addColorStop(0, 'rgba(0,0,0,0.62)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg; g.fillRect(0, 0, 1024, 64);
    lg = g.createLinearGradient(0, 1024, 0, 960); lg.addColorStop(0, 'rgba(0,0,0,0.62)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg; g.fillRect(0, 960, 1024, 64);
    const pool = (x, z, rad, cr, cg, cb, a) => {
      const px = (x - back) / floorW * 1024, py = (z + hw) / floorD * 1024;
      const rx = rad / floorW * 1024, ry = rad / floorD * 1024;
      g.save(); g.translate(px, py); g.scale(1, ry / rx);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
      rg.addColorStop(0.45, `rgba(${cr},${cg},${cb},${+(a * 0.55).toFixed(3)})`);
      rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
      g.restore();
    };
    for (const z of [-13, -8, -3, 2, 7, 12]) for (const x of [-8, 4, 15]) pool(x, z, 6.2, 255, 188, 128, 0.075);
    for (const x of [-12, -4, 4, 12]) for (const z of [-9, 9]) pool(x, z, 5.6, 255, 188, 128, 0.055);
    for (const s of [-1, 1]) for (const x of [-10, 2, 14]) pool(x, s * 16.4, 5.2, 168, 204, 236, 0.075);
    pool(front - 2.5, 0, 8.0, 188, 214, 238, 0.07);
    pool(back + 4, 0, 9.0, 255, 165, 98, 0.05);
    return c;
  })();
  {
    const t = ctex(floorOverlay); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(floorW, floorD), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    overlay.rotation.x = -Math.PI / 2; overlay.position.set(midX, .006, 0); overlay.renderOrder = 0; visual.add(overlay);
  }
  {
    const { c, x: g } = cv(8, 64);
    const lg = g.createLinearGradient(0, 0, 0, 64);
    lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = lg; g.fillRect(0, 0, 8, 64);
    const gt = new THREE.CanvasTexture(c); gt.colorSpace = THREE.NoColorSpace; gt.wrapS = gt.wrapT = THREE.ClampToEdgeWrapping; hallTex.push(gt);
    const gm = new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0.8, depthWrite: false });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(floorW, 1.35), gm);
      m.position.set(midX, .67, s * (hw - .56)); m.rotation.y = s > 0 ? Math.PI : 0; visual.add(m);
    }
    const backM = new THREE.Mesh(new THREE.PlaneGeometry(floorD, 1.35), gm);
    backM.position.set(back + .31, .67, 0); backM.rotation.y = Math.PI / 2; visual.add(backM);
  }

  // ============================ walls ======================================
  const wallZ = hw - .3;
  const dadoTop = 4.55, glassTop = 10.45;
  for (const side of [-1, 1]) {
    const z = side * wallZ;
    addBox('wall', floorW, dadoTop, .5, midX, dadoTop / 2, z, { tile: 5.2, solid: true });
    addBox('glass', floorW, glassTop - dadoTop, .12, midX, (dadoTop + glassTop) / 2, z, { solid: true });
    addBox('wall', floorW, ceiling - glassTop, .5, midX, glassTop + (ceiling - glassTop) / 2, z, { tile: 5.2, solid: true });
    for (let x = back + 2; x <= front - 2; x += 4) addBox('steel', .24, glassTop - dadoTop, .4, x, (dadoTop + glassTop) / 2, z, { tile: 2 });
    addBox('steel', floorW, .32, .48, midX, dadoTop, z, { tile: 2 });
    addBox('amber', floorW - 6, .07, .05, midX, dadoTop + .08, z - side * .27);
    addBox('steel', floorW, .3, .48, midX, glassTop, z, { tile: 2 });
    for (let y = .95; y < 4.4; y += .85) addBox('steel', floorW - .8, .09, .12, midX, y, z - side * .28);
    for (let y = 11.1; y < ceiling - .4; y += .9) addBox('steel', floorW - .8, .09, .12, midX, y, z - side * .28);
    for (let x = back + 4; x < front - 2; x += 4) addBox('steel', .07, dadoTop - .4, .1, x, (dadoTop - .4) / 2 + .2, z - side * .28);
    // structural columns on the inside face (solid; kept clear of the mezzanine)
    for (const x of [-7, 0, 7, 14, 21]) {
      addBox('panel', .7, ceiling, .9, x, ceiling / 2, z - side * .45, { tile: 2.4, solid: true });
      addBox('deep', 1.1, .4, 1.4, x, ceiling - .2, z - side * .7);
      addBox('steel', .95, .34, 1.15, x, .17, z - side * .45, { tile: 2 });
    }
    addPlane('banner', 18, 2.0, midX, ceiling - 1.6, z - side * .80, side > 0 ? Math.PI : 0);
    addPlane('banner', 8, .9, back + 8, ceiling - 1.8, z - side * .8, side > 0 ? Math.PI : 0);
    for (const [py, pr] of [[1.15, .13], [1.62, .09]]) addCyl('chain', pr, floorW - 3, midX, py, z - side * .58, 'x', 8);
    for (const x of [-12, -4, 4, 12, 20]) for (const [py, pr] of [[1.15, .17], [1.62, .12]]) addBox('steel', .14, pr * 2.3, pr * 2.3, x, py, z - side * .58, { tile: 1.2 });
  }
  // back wall: painted concrete with the big wolf mural over check-in
  addBox('wall', .6, ceiling, floorD, back, ceiling / 2, 0, { tile: 5.2, solid: true });
  for (let z = -hw + 3; z <= hw - 3; z += 5) addBox('steel', .5, ceiling, .35, back + .55, ceiling / 2, z, { solid: true });
  const muralTex = new THREE.TextureLoader().load(TEX('wall-wolf.webp'));
  muralTex.colorSpace = THREE.SRGBColorSpace; muralTex.anisotropy = 8;
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(15, 9.4),
    new THREE.MeshBasicMaterial({ map: muralTex, transparent: true, opacity: .97 }));
  mural.position.set(back + .86, 7.4, 0); mural.rotation.y = Math.PI / 2;
  visual.add(mural);
  const bannerTex = new THREE.TextureLoader().load(TEX('wall-banner.webp'));
  bannerTex.colorSpace = THREE.SRGBColorSpace; bannerTex.anisotropy = 8;
  colors.banner = new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, opacity: .95 });

  // ============================ roof =======================================
  addBox('deck', floorW + .6, .5, floorD + .6, midX, ceiling + .25, 0, { tile: 4.5 });
  for (let x = back + 2; x <= front - 2; x += 4.4) addBox('steel', .16, .2, floorD - 1.2, x, ceiling - .1, 0, { tile: 3 });
  for (let z = -16; z <= 16; z += 4.2) addBox('steel', floorW - 1.2, .18, .16, midX, ceiling - .09, z, { tile: 3 });
  for (const tx of [-14, -7, 0, 7, 14, 21]) {
    addBox('deep', .34, .3, floorD - 1.0, tx, ceiling - .4, 0);
    addBox('steel', .26, .24, floorD - 1.0, tx, ceiling - 1.5, 0, { tile: 3 });
    const yB = ceiling - 1.5, yT = ceiling - .4;
    for (let z = -16; z <= 16; z += 4) addBox('deep', .16, yT - yB, .16, tx, (yB + yT) / 2, z);
    for (let z = -16; z < 16; z += 4) {
      addBarYZ('deep', tx, yB, z, yT, z + 2, .13);
      addBarYZ('deep', tx, yT, z + 2, yB, z + 4, .13);
    }
  }
  for (let z = -16; z <= 16; z += 4) addBox('deep', floorW - 1, .16, .16, midX, ceiling - .62, z);
  // service ducts with section collars, underside grilles and hanger rods
  for (const dz of [-8.5, 7.5]) {
    const dy = ceiling - 2.35;
    addBox('deep', floorW - 8, .62, 1.0, midX, dy, dz, { tile: 3 });
    for (let x = back + 4; x < front - 2; x += 3.4) addBox('steel', .12, .72, 1.1, x, dy, dz, { tile: 2 });
    for (let x = back + 6; x < front - 2; x += 6.8) addCyl('steel', .03, 1.2, x, dy + .9, dz, 'y', 6);
    for (let x = back + 5; x < front - 4; x += 2.2) addBox('dark', .9, .06, .86, x, dy - .35, dz);
  }
  // strip light fixtures
  const fixture = (len, x, z, alongX) => {
    const y = ceiling - 2.0;
    if (alongX) {
      addBox('steel', len, .12, .95, x, y, z, { tile: 3 });
      addBox('light', len - .2, .05, .72, x, y - .085, z);
      for (const s of [-1, 1]) addCyl('deep', .025, .55, x + s * (len / 2 - .4), y + .34, z, 'y', 5);
    } else {
      addBox('steel', .95, .12, len, x, y, z, { tile: 3 });
      addBox('light', .72, .05, len - .2, x, y - .085, z);
      for (const s of [-1, 1]) addCyl('deep', .025, .55, x, y + .34, z + s * (len / 2 - .4), 'y', 5);
    }
  };
  for (const z of [-13, -8, -3, 2, 7, 12]) fixture(floorW - 10, midX, z, true);
  for (const x of [back + 6, back + 14, back + 22, back + 30]) fixture(floorD - 10, x, 0, false);

  // ============================ front wall + shutter =======================
  addBox('wall', .7, ceiling - doorTop, floorD, front, doorTop + (ceiling - doorTop) / 2, 0, { tile: 5.2, solid: true });
  addBox('steel', .95, .42, floorD, front + .45, doorTop - .21, 0, { tile: 2.4 });
  addBox('deep', .38, .26, floorD, front + .48, doorTop - .62, 0);
  addBox('deep', 1.7, .5, floorD, front + .6, doorTop + .1, 0);
  for (const s of [-1, 1]) {
    const jc = s * (doorHalf + .85);
    addBox('steel', .95, doorTop, 1.7, front, doorTop / 2, jc, { solid: true });
    addBox('amber', 1.0, .18, 1.78, front, doorTop - .22, jc);
    const z0 = s * (doorHalf + 1.7), z1 = s * (hw - .25);
    const gz0 = Math.min(z0, z1), gz1 = Math.max(z0, z1), gw = gz1 - gz0, gzc = (gz0 + gz1) / 2;
    addBox('glass', .14, 10.3, gw, front, 5.3, gzc, { solid: true });
    addBox('panel', .42, .95, gw, front, .475, gzc, { tile: 2.2, solid: true });
    addBox('wall', .5, ceiling - 10.45, gw, front, 10.45 + (ceiling - 10.45) / 2, gzc, { tile: 5.2, solid: true });
    for (let z = gz0 + 1.6; z < gz1 - .7; z += 3.4) addBox('steel', .26, 10.4, .26, front, 5.3, z);
    addBox('steel', .3, .28, gw, front, 3.3, gzc);
    addBox('steel', .3, .28, gw, front, 6.9, gzc);
    addBox('steel', .34, .2, gw, front, 10.34, gzc);
  }
  // jet-bridge glass gate door in the right curtain (decor, "GATE 01")
  {
    const gz = 14.6, gx = front - .32;
    for (const dz of [-1.35, 1.35, 0]) addBox('steel', .16, 3.6, .16, gx, 1.9, gz + dz);
    addBox('steel', .2, .22, 3.0, gx, 3.6, gz);
    addBox('glass', .08, 3.3, 1.2, gx, 1.8, gz - .66);
    addBox('glass', .08, 3.3, 1.2, gx, 1.8, gz + .66);
    for (const dz of [-.2, .2]) addBox('steel', .1, .9, .08, gx - .12, 1.55, gz + dz);
    addBox('amber', .14, .1, 2.7, gx, 3.78, gz);
  }
  // leaf shutters: two steel leaves, each half the 10 m opening, one merged
  // mesh each; the collider leaves use the exact same size and slide distance.
  const leafMeshes = [];
  const leafDepth = doorHalf;
  const doorSlide = doorHalf + .35;
  for (const s of [-1, 1]) {
    const parts = [];
    const put = (w, h, d, x, y, z, rotX = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      tileUV(g, w, h, d, 2.2);
      _e.set(rotX, 0, 0); _m.makeRotationFromEuler(_e); _m.setPosition(x, y, z);
      mergeInto(parts, g, _m);
    };
    put(.3, doorTop, leafDepth, 0, doorTop / 2, 0);
    put(.46, .28, leafDepth, 0, .28, 0);
    put(.46, .28, leafDepth, 0, doorTop - .28, 0);
    for (const zz of [-leafDepth / 2 + .22, 0, leafDepth / 2 - .22]) put(.46, doorTop - .16, .24, 0, doorTop / 2, zz);
    for (let i = 0; i < 9; i++) put(.44, .18, leafDepth - .5, 0, 1.0 + i * 1.02, 0);
    const diag = Math.hypot(doorTop - 1.8, leafDepth - .8), diagA = -Math.atan2(doorTop - 1.8, leafDepth - .8);
    for (const side of [-1, 1]) {
      put(.1, .1, diag, side * .21, doorTop / 2, 0, diagA);
      put(.1, .1, diag, side * .21, doorTop / 2, 0, -diagA);
    }
    put(.14, .95, .14, -.27, 1.2, -s * (leafDepth / 2 - .38));
    put(.12, .12, .34, -.27, 1.55, -s * (leafDepth / 2 - .38));
    put(.12, .12, .34, -.27, .85, -s * (leafDepth / 2 - .38));
    const mesh = new THREE.Mesh(mergedGeometry(parts), colors.door);
    mesh.name = 'Hall door ' + (s > 0 ? 'south' : 'north');
    mesh.position.set(front + .55, 0, s * leafZ);
    visual.add(mesh); leafMeshes.push(mesh);
    const halfTex = (t, right) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(.5, 1); c.offset.set(right ? .5 : 0, 0); return c; };
    const right = s > 0;
    const leafArt = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.4),
      new THREE.MeshBasicMaterial({ map: halfTex(emblemTex, right), transparent: true, alphaTest: .06, opacity: .96, side: THREE.DoubleSide }));
    leafArt.position.set(-.22, 6.4, -s * (leafDepth / 2 - 1.1)); leafArt.rotation.y = -Math.PI / 2; mesh.add(leafArt);
  }
  const doorCols = [];
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.3, doorTop, leafDepth), basic(0x000000));
    m.position.set(front + .55, doorTop / 2, s * leafZ);
    collision.add(m); doorCols.push(m);
  }
  const doorWord = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9),
    new THREE.MeshBasicMaterial({ map: wordTex, transparent: true, alphaTest: .06, opacity: .97, side: THREE.DoubleSide }));
  doorWord.position.set(front + .1, 3.4, 0); doorWord.rotation.y = -Math.PI / 2;
  visual.add(doorWord);
  const headerWord = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.3),
    new THREE.MeshBasicMaterial({ map: wordTex, transparent: true, alphaTest: .06, opacity: .97, side: THREE.DoubleSide }));
  headerWord.position.set(front - .38, ceiling - 1.55, 0); headerWord.rotation.y = -Math.PI / 2;
  visual.add(headerWord);
  const statusLamp = new THREE.Mesh(new THREE.BoxGeometry(.7, .3, 2.6), colors.lampShut);
  statusLamp.position.set(front - .5, doorTop - 1.1, 0);
  visual.add(statusLamp);
  const gateLamp = new THREE.Mesh(new THREE.BoxGeometry(.25, .5, 2.2), colors.lampShut);
  gateLamp.position.set(front - .45, 4.4, 14.6);
  visual.add(gateLamp);

  // ============================ medallion at spawn =========================
  {
    const g = new THREE.Group(); g.position.set(spawn.x, 0, spawn.z); visual.add(g);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40), colors.ring);
    disc.rotation.x = -Math.PI / 2; disc.position.y = .028; g.add(disc);
    const ringA = new THREE.Mesh(new THREE.RingGeometry(1.48, 1.58, 48), colors.cyan);
    ringA.rotation.x = -Math.PI / 2; ringA.position.y = .034; g.add(ringA);
    const ringB = new THREE.Mesh(new THREE.RingGeometry(1.21, 1.265, 48), colors.amber);
    ringB.rotation.x = -Math.PI / 2; ringB.position.y = .036; g.add(ringB);
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ map: emblemTex, transparent: true, alphaTest: .06, opacity: .95 }));
    emblem.rotation.x = -Math.PI / 2; emblem.position.y = .036; g.add(emblem);
  }

  // ============================ props ======================================
  const suitcase = (x, z, ry, w, h, d, label, y0 = 0) => {
    const c = Math.cos(ry), sn = Math.sin(ry);
    const put = (lab, ww, hh, dd, lx, ly, lz, opts = {}) => {
      addBox(lab, ww, hh, dd, x + lx * c + lz * sn, y0 + ly, z - lx * sn + lz * c, { ...opts, rotY: ry });
    };
    for (const lx of [-w / 2 + .09, w / 2 - .09]) for (const lz of [-d / 2 + .1, d / 2 - .1]) put('dark', .09, .09, .09, lx, .045, lz);
    put(label, w, h, d, 0, .09 + h / 2, 0, { solid: true });
    for (const ly of [.09 + h * .3, .09 + h * .72]) put('trim', w + .03, .045, d + .03, 0, ly, 0);
    for (const lx of [-w / 2 + .04, w / 2 - .04]) for (const lz of [-d / 2 + .04, d / 2 - .04]) put('dark', .08, h * .22, .08, lx, .09 + h * .8, lz);
    for (const lx of [-w * .22, w * .22]) put('steel', .025, .34, .025, lx, .09 + h + .17, d / 2 - .08);
    put('steel', .22, .05, .06, 0, .09 + h + .33, d / 2 - .08);
    put('steel', .05, .05, .18, w / 2 + .02, .09 + h * .6, 0);
  };

  const counter = (cz) => {
    const cx = back + 3.6;
    addBox('wood', 1.4, .92, 7.3, cx, .5, cz, { tile: 2.2, solid: true });
    addBox('steel', 2.05, .1, 7.8, cx + .12, 1.11, cz, { tile: 2.4, solid: true });
    addBox('trim', .07, .2, 7.6, cx + .67, .96, cz, { tile: 1.2 });
    addBox('steel', .06, .2, 7.3, cx + .7, .12, cz, { tile: 1.2 });
    for (let i = 0; i < 12; i++) addBox('wood', .05, .62, .2, cx + .68, .58, cz - 3.3 + i * .6, { tile: 1.6 });
    addBox('dark', .45, .05, 6.4, cx - .45, 1.2, cz, { tile: 1.4 });
    addCyl('deep', .05, .26, cx - .15, 1.37, cz - 1.4, 'y', 6);
    addBox('deep', .26, .04, .26, cx - .15, 1.26, cz - 1.4);
    addBox('deep', .08, .56, .98, cx - .15, 1.7, cz - 1.4);
    addPlane('screen', .86, .46, cx - .1, 1.72, cz - 1.4, Math.PI / 2);
    addBox('dark', .34, .035, .78, cx + .35, 1.2, cz - 1.4, { tile: 1.2 });
    const bx = back + 1.9;
    addBox('deep', 1.15, .72, 6.2, bx, .5, cz, { tile: 2.2 });
    addBox('dark', 1.05, .07, 5.9, bx, .92, cz, { tile: 1.4 });
    for (const dz of [-3.0, 0, 3.0]) addBox('steel', .1, .42, .1, bx, .21, cz + dz, { tile: 1.2 });
    for (const dz of [-2.95, 2.95]) addCyl('steel', .11, 1.0, bx, .86, cz + dz, 'x', 8);
    for (const dz of [-1.6, 0, 1.6]) addBox('steel', .1, .22, .1, bx - .62, .95, cz + dz);
    suitcase(bx, cz + 1.4, 0, .44, .52, .74, 'bagR', .955);
    suitcase(bx, cz - 1.5, 0, .42, .46, .66, 'bagB', .955);
  };
  for (const cz of [-13, -6.5, 0, 6.5, 13]) counter(cz);

  {
    const sx = back + 6.6;
    const postZ = [];
    for (let z = -16; z <= 16; z += 4) {
      postZ.push(z);
      addCyl('deep', .22, .05, sx, .025, z, 'y', 10);
      addCyl('steel', .045, .92, sx, .5, z, 'y', 8);
      addCyl('steel', .07, .07, sx, .97, z, 'y', 8);
      addBox('steel', .07, .07, .12, sx, .9, z, { tile: 1.2 });
    }
    for (let i = 0; i < postZ.length - 1; i++) {
      addBox('deep', .045, .09, postZ[i + 1] - postZ[i] - .14, sx, .9, (postZ[i] + postZ[i + 1]) / 2, { tile: 1.2 });
    }
    addBlocker(.16, .96, 32, sx, .48, 0);
  }

  const bench = (bx, bz) => {
    for (const dz of [-2.45, 2.45]) {
      addBox('deep', .66, .07, .14, bx, .035, bz + dz);
      addBox('deep', .12, .4, .12, bx, .24, bz + dz);
      addBox('steel', .5, .08, .12, bx, .42, bz + dz, { tile: 1.2 });
    }
    addBox('deep', .16, .13, 5.8, bx, .36, bz);
    for (let i = 0; i < 4; i++) {
      const sz = bz - 2.1 + i * 1.4;
      addBox('steel', .58, .05, 1.32, bx, .45, sz, { tile: 1.2, solid: true });
      for (const k of [-.42, 0, .42]) addBox('seat', .5, .06, .34, bx, .505, sz + k, { tile: 1.2 });
      addBox('steel', .09, .28, .09, bx - .34, .58, sz, { tile: 1.2 });
    }
    addBox('deep', .07, .74, 6.2, bx - .4, .88, bz, { solid: true });
    for (const y of [.66, .88, 1.1]) addBox('seat', .08, .16, 6.0, bx - .44, y, bz, { tile: 1.2, solid: true });
    addBox('steel', .09, .08, 6.2, bx - .4, 1.24, bz, { tile: 1.2 });
    for (const dz of [-3.05, -1.4, 0, 1.4, 3.05]) {
      addBox('steel', .52, .055, .11, bx, .7, bz + dz, { tile: 1.2 });
      addBox('deep', .08, .18, .08, bx - .05, .59, bz + dz);
    }
  };
  for (const bz of [10.8, 14.2]) for (const bx of [-15, -9.5]) bench(bx, bz);

  const planter = (px, pz) => {
    addBox('wood', 2.4, .78, 2.4, px, .39, pz, { tile: 1.6, solid: true });
    for (const dx of [-1.1, 1.1]) for (const dz of [-1.1, 1.1]) addBox('steel', .18, .92, .18, px + dx, .46, pz + dz, { tile: 1.2, solid: true });
    addBox('dirt', 2.1, .08, 2.1, px, .82, pz, { tile: 1.6 });
    addBox('steel', 2.5, .09, .16, px, .92, pz - 1.18, { tile: 1.2, solid: true });
    addBox('steel', 2.5, .09, .16, px, .92, pz + 1.18, { tile: 1.2, solid: true });
    addBox('steel', .16, .09, 2.5, px - 1.18, .92, pz, { tile: 1.2, solid: true });
    addBox('steel', .16, .09, 2.5, px + 1.18, .92, pz, { tile: 1.2, solid: true });
    for (const [dx, dz, h] of [[-.35, -.2, 1.0], [.42, .3, .9], [.1, -.38, .8]]) addCyl('wood', .035, h, px + dx, .86 + h / 2, pz + dz, 'y', 5, 1.2);
    addBall('leaf', .62, px - .35, 1.45, pz - .2, 1, 1.1, 1, 1);
    addBall('leaf', .52, px + .42, 1.35, pz + .3, 1, 1.05, 1, 1);
    addBall('leaf', .46, px + .1, 1.72, pz - .38, 1, 1, 1, 0);
    addBall('leaf', .34, px - .5, 1.85, pz + .35, 1, 1.1, 1, 0);
  };
  planter(-1, -15.2); planter(-1, 15.2); planter(13, -15.2); planter(13, 15.2);

  const pile = (x, z) => {
    suitcase(x, z, .12, .62, .44, .28, 'bagR');
    suitcase(x + .52, z + .32, -.25, .68, .5, .3, 'bagB');
    suitcase(x + .08, z + .46, .55, .58, .42, .26, 'bagG', .47);
  };
  pile(back + 7.2, -15.4); pile(back + 7.2, 15.4); pile(-11.5, 8.8); pile(front - 3.6, -13);

  // gate-lounge mezzanine in the left corner, reached by 12 solid steps
  {
    const px = -12.5, pz = -13.5;
    addBox('panel', 8, 2.84, 8, px, 1.42, pz, { tile: 3.2, solid: true });
    addBox('floor', 8.4, .16, 8.4, px, 2.92, pz, { tile: 4, solid: true });
    addBox('amber', 8.2, .07, .1, px, 3.04, pz + 4.16);
    addBox('deep', 8.2, .22, .18, px, 2.72, pz + 4.05);
    addBox('deep', 8.2, .22, .18, px, 2.72, pz - 4.05);
    const stepRise = .25, stepRun = 5.2 / 12, stepW = 3.6, stepZ = -13.5;
    for (let i = 0; i < 12; i++) {
      const top = stepRise * (i + 1);
      const sx = -3.3 - (i + .5) * stepRun;
      addBox('steps', stepRun + .02, top, stepW, sx, top / 2, stepZ, { tile: 1.5, solid: true });
      addBox('steel', stepRun * .18, .05, stepW, sx + stepRun * .38, top + .025, stepZ, { tile: 1.2 });
    }
    const ang = Math.atan2(3.0, 5.2), len = Math.hypot(5.2, 3.0);
    for (const zz of [-15.36, -11.64]) {
      addBox('deep', len, .32, .12, -5.9, 1.42, zz, { rotZ: -ang });
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        addCyl('steel', .045, 1.0, -3.3 - 5.2 * t, 3.0 * t + .5, zz, 'y', 6);
      }
      addBox('steel', len, .08, .08, -5.9, 2.42, zz, { rotZ: -ang });
      addBox('steel', len, .055, .055, -5.9, 1.95, zz, { rotZ: -ang });
      // continuous side barrier along the flight so you cannot step off an edge
      addBox('deep', len, .98, .07, -5.9, 1.99, zz, { rotZ: -ang, solid: true });
    }
    const topRailY = 4.02, midY = 3.55;
    const railSeg = (x0, z0, x1, z1) => {
      const len2 = Math.hypot(x1 - x0, z1 - z0);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const alongZ = Math.abs(z1 - z0) > Math.abs(x1 - x0);
      if (alongZ) {
        addBox('steel', .07, .08, len2, cx, topRailY, cz, { tile: 1.2 });
        addBox('steel', .05, .06, len2, cx, midY, cz, { tile: 1.2 });
        addBox('steel', .06, .3, len2, cx, 3.15, cz, { tile: 1.2 });
        addBlocker(.1, 1.1, len2, cx, 3.55, cz); // continuous landing rail collider 3.0..4.1
      } else {
        addBox('steel', len2, .08, .07, cx, topRailY, cz, { tile: 1.2 });
        addBox('steel', len2, .06, .05, cx, midY, cz, { tile: 1.2 });
        addBox('steel', len2, .3, .06, cx, 3.15, cz, { tile: 1.2 });
        addBlocker(len2, 1.1, .1, cx, 3.55, cz);
      }
    };
    const post = (x, z) => addCyl('steel', .045, 1.04, x, 3.52, z, 'y', 6, null, { solid: true });
    for (const x of [-16.3, -14.37, -12.44, -10.51, -8.6]) post(x, -9.56);
    railSeg(-16.5, -9.56, -8.5, -9.56);
    for (const z of [-17.3, -15.4, -11.6, -9.7]) post(-8.56, z);
    railSeg(-8.56, -17.5, -8.56, -15.3);
    railSeg(-8.56, -11.7, -8.56, -9.5);
    for (const z of [-15.2, -13.5, -11.8]) post(-16.44, z);
    railSeg(-16.44, -17.5, -16.44, -9.5);
    addCyl('deep', .06, .95, -12.5, 3.47, -9.15, 'y', 6);
    addBox('deep', .5, 1.15, .12, -12.5, 4.28, -9.15);
    addPlane('screen', 1.0, .58, -12.5, 4.4, -9.08, 0);
  }

  // ============================ outside fence ==============================
  {
    const outerX = front + 68;
    for (let z = -56; z <= 56; z += 9) addBox('steel', .14, 1.25, .14, outerX, .62, z);
    addBox('steel', .1, .12, 112, outerX, 1.15, 0);
    addBox('steel', .1, .1, 112, outerX, .62, 0);
    for (const s of [-1, 1]) {
      for (let x = back - 2; x <= outerX; x += 9) addBox('steel', .14, 1.25, .14, x, .62, s * 56);
      addBox('steel', 130, .12, .1, 32, 1.15, s * 56);
      addBox('steel', 130, .1, .09, 32, .62, s * 56);
    }
    for (let z = -56; z <= 56; z += 9) addBox('steel', .14, 1.25, .14, back - 5, .62, z);
    addBox('steel', .1, .12, 112, back - 5, 1.15, 0);
    addBlocker(2, 8, 116, outerX + 1.5, 4, 0);
    addBlocker(136, 8, 2, 32, 4, 57.5);
    addBlocker(136, 8, 2, 32, 4, -57.5);
    addBlocker(2, 8, 116, back - 6, 4, 0);
    // NOTE: no blockers between the shutter and the marker — the doorway and
    // the apron walkway out to the boarding ring stay clear.
  }

  // ============================ mountains ==================================
  {
    const cx = 26, cz = 0, seg = 220, rings = 10, R0 = 118, R1 = 300;
    const pos = [], colr = [], uv = [], idx = [];
    const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, rad = R0 + (R1 - R0) * t;
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2;
        const ridge = Math.sin(a * 2.0 + .4) * .45 + Math.sin(a * 5.0 + 1.7) * .3 + Math.sin(a * 9.0 + 2.3) * .17 + Math.sin(a * 17.0) * .08;
        const peak = (62 + ridge * 46 + rnd(i % seg, r) * 9) * Math.pow(t, .62);
        const wob = 1 + .05 * Math.sin(a * 4 + r);
        const wx = cx + Math.cos(a) * rad * wob, wz = cz + Math.sin(a) * rad * wob;
        pos.push(wx, peak - 16, wz);
        uv.push(wx / 24, wz / 24);
        const snow = clamp((peak - 60) / 42, 0, 1);
        const near = 1 - t;
        const c = new THREE.Color().setRGB(
          .44 + .14 * near + snow * .62, .48 + .14 * near + snow * .62, .45 + .15 * near + snow * .66);
        colr.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r < rings; r++) for (let i = 0; i < seg; i++) {
      const a = r * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const ridge = new THREE.Mesh(g, ridgeMat);
    ridge.name = 'Mountain ring';
    visual.add(ridge);
  }

  // ============================ merge ======================================
  const merged = [];
  for (const [label, list] of buckets) {
    if (!list.length || !colors[label]) continue;
    const mesh = new THREE.Mesh(mergedGeometry(list), colors[label]);
    mesh.name = 'Hall ' + label;
    visual.add(mesh); merged.push(mesh);
  }
  const colliderMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  if (solidParts.length) {
    const cm = new THREE.Mesh(mergedGeometry(solidParts, false), colliderMat);
    cm.name = 'Hall collision';
    collision.add(cm);
  }

  // ============================ boarding zone ==============================
  // GTA Vice City mission marker: one crisp glowing red/blue ring flat on the
  // apron at the plane door with a clean red/blue light column that fades out
  // at the top, instead of a wide blurry white cone. It fades in as the
  // shutter opens and pulses.
  const zoneGroup = new THREE.Group();
  zoneGroup.position.set(ZONE.x, -.005, ZONE.z);
  visual.add(zoneGroup);
  const ztex = (c) => ctex(c);
  const ringGlowTex = (() => {
    const { c, x } = cv(32, 32);
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, 32, 32);
    const r = rng(7);
    for (let i = 0; i < 90; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.5)' : 'rgba(180,180,180,.35)'; x.fillRect(r() * 32, r() * 32, 2 + r() * 4, 1 + r() * 3); }
    const t = ctex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  })();
  // soft halo ring: thin bright band with a short falloff, for additive planes
  const radialBand = (cr, cg, cb, r0, r1, a) => {
    const { c, x } = cv(256, 256);
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
    g.addColorStop(Math.max(0, r0 - 0.1), `rgba(${cr},${cg},${cb},0)`);
    g.addColorStop(r0, `rgba(${cr},${cg},${cb},${(a * 0.25).toFixed(3)})`);
    g.addColorStop((r0 + r1) / 2, `rgba(${cr},${cg},${cb},${a})`);
    g.addColorStop(r1, `rgba(${cr},${cg},${cb},${(a * 0.3).toFixed(3)})`);
    g.addColorStop(Math.min(1, r1 + 0.1), `rgba(${cr},${cg},${cb},0)`);
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    return ztex(c);
  };
  const haloRedTex = radialBand(255, 62, 92, 0.73, 0.91, 0.95);
  const haloBlueTex = radialBand(72, 150, 255, 0.44, 0.59, 0.95);
  const haloSize = ZONE.r * 2 * 1.15;
  const zoneHaloRedMat = new THREE.MeshBasicMaterial({ map: haloRedTex, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending });
  const zoneHaloRed = new THREE.Mesh(new THREE.PlaneGeometry(haloSize, haloSize), zoneHaloRedMat);
  zoneHaloRed.rotation.x = -Math.PI / 2; zoneHaloRed.position.y = .052; zoneGroup.add(zoneHaloRed);
  const zoneHaloBlueMat = new THREE.MeshBasicMaterial({ map: haloBlueTex, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending });
  const zoneHaloBlue = new THREE.Mesh(new THREE.PlaneGeometry(haloSize, haloSize), zoneHaloBlueMat);
  zoneHaloBlue.rotation.x = -Math.PI / 2; zoneHaloBlue.position.y = .053; zoneGroup.add(zoneHaloBlue);
  // crisp solid rings on top of the halos (the marker's readable edge)
  const zoneRingRedMat = new THREE.MeshBasicMaterial({ map: ringGlowTex, color: 0xff3a5c, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide });
  const zoneRingRed = new THREE.Mesh(new THREE.RingGeometry(ZONE.r * .90, ZONE.r * .955, 72), zoneRingRedMat);
  zoneRingRed.rotation.x = -Math.PI / 2; zoneRingRed.position.y = .056; zoneGroup.add(zoneRingRed);
  const zoneRingBlueMat = new THREE.MeshBasicMaterial({ map: ringGlowTex, color: 0x4c9bff, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide });
  const zoneRingBlue = new THREE.Mesh(new THREE.RingGeometry(ZONE.r * .555, ZONE.r * .60, 72), zoneRingBlueMat);
  zoneRingBlue.rotation.x = -Math.PI / 2; zoneRingBlue.position.y = .056; zoneGroup.add(zoneRingBlue);
  // faint tinted disc inside the outer ring
  const zoneDiscTex = (() => {
    const { c, x } = cv(256, 256);
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(70,130,255,0.16)');
    g.addColorStop(0.55, 'rgba(60,110,255,0.11)');
    g.addColorStop(0.8, 'rgba(255,60,90,0.15)');
    g.addColorStop(1, 'rgba(255,50,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    return ztex(c);
  })();
  const zoneDiscMat = new THREE.MeshBasicMaterial({ map: zoneDiscTex, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending });
  const zoneDisc = new THREE.Mesh(new THREE.CircleGeometry(ZONE.r * .90, 56), zoneDiscMat);
  zoneDisc.rotation.x = -Math.PI / 2; zoneDisc.position.y = .050; zoneGroup.add(zoneDisc);
  // clean light column: vertical alpha gradient (bright at the floor, gone at
  // the top) so it reads as a beam, not a blurry cone
  const colGradTex = (() => {
    const { c, x } = cv(64, 256);
    const g = x.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.26)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 256);
    return ztex(c);
  })();
  const zoneColOuterMat = new THREE.MeshBasicMaterial({ map: colGradTex, color: 0xff3a5c, transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const zoneColOuter = new THREE.Mesh(new THREE.CylinderGeometry(ZONE.r * .80, ZONE.r * .93, 4.4, 48, 1, true), zoneColOuterMat);
  zoneColOuter.position.y = 2.2; zoneGroup.add(zoneColOuter);
  const zoneColInnerMat = new THREE.MeshBasicMaterial({ map: colGradTex, color: 0x3f8cff, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const zoneColInner = new THREE.Mesh(new THREE.CylinderGeometry(ZONE.r * .42, ZONE.r * .56, 3.1, 40, 1, true), zoneColInnerMat);
  zoneColInner.position.y = 1.55; zoneGroup.add(zoneColInner);
  zoneGroup.visible = false;

  // ============================ streamed extras ============================
  const extras = [];
  // the parked transport; slid out so its near side sits right past the zone
  // timeout-capped so a slow phone download can never leave the hall waiting
  // silently on a model (the zone and countdown work without it)
  withTimeout(loadBuildModel(new URL('./plane-grey.glb', import.meta.url).href), 15000, 'parked plane').then((g) => {
    const holder = parkPlane(THREE, g.scene, {
      x: ZONE.x + 8, z: ZONE.z, rotY: -.32,
      side: { w: 4.4, h: 4.4, z: 6.0, y: 3.55 }, w2: { w: 6.6, z: 5.6, y: 2.15 },
      texBase: new URL('./tex/', import.meta.url).href,
    });
    holder.name = 'Parked transport';
    const paint = {
      tire_rubber: 0x141618, prop_blade: 0x24262a, spinner: 0x71767a,
      wheel_hub: 0x8b8f93, oleo_chrome: 0xb9bec2, gear_paint: 0x9aa0a3,
      antenna_paint: 0x8d9296, nozzle_metal: 0x6b6f72, nozzle_inner: 0x3a3d40,
      cockpit_grey: 0x565b5f, window_frame: 0x9aa0a3, skin_plain: 0xb9bdbe,
      nav_light_red: 0x8e2b25, nav_light_green: 0x1f6b3d, strobe_light: 0xe8eef2,
      landing_light: 0xf2f6f8, display: 0x2a3f4a, seat_cushion: 0x3d3f42,
    };
    holder.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        const named = paint[m.name];
        if (m.color) {
          if (named != null) m.color.setHex(named);
          else if (m.map) m.color.setScalar(1);
        }
        if ('roughness' in m) m.roughness = named === 0xb9bec2 ? 0.3 : 0.82;
        if ('metalness' in m) m.metalness = named === 0xb9bec2 ? 0.75 : 0.05;
        if ('transmission' in m) m.transmission = 0;
        m.needsUpdate = true;
      }
    });
    holder.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(holder);
    holder.position.x += (ZONE.x + 2.0) - bb.min.x;
    visual.add(holder); extras.push(holder);
  }).catch((e) => { console.warn('[hall] plane failed', e); });
  withTimeout(ensureQuiet(['br2_prop_tree']), 8000, 'tree model').then(() => {
    const tree = A.gltf.br2_prop_tree?.scene;
    if (!tree) return;
    for (let i = 0; i < 26; i++) {
      const t = tree.clone(true);
      let tx, tz;
      if (i < 10) { tx = front + 72 + (i % 5) * 10; tz = -54 + i * 12; }
      else if (i < 18) { const side = (i % 2) ? 1 : -1; tx = front + 14 + ((i - 10) % 4) * 15; tz = side * (63 + ((i - 10) % 3) * 9); }
      else { tx = back - 14 - ((i - 18) % 3) * 9; tz = -42 + ((i - 18) * 13) % 84; }
      t.position.set(tx, -.05, tz);
      t.rotation.y = i * .9; t.scale.setScalar(.9 + (i % 3) * .12);
      visual.add(t); extras.push(t);
    }
  }).catch(() => {});

  // ============================ status board ===============================
  const board = document.createElement('canvas'); board.width = 1024; board.height = 384;
  const ctx = board.getContext('2d');
  const texture = new THREE.CanvasTexture(board);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const boardMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
  {
    const b1 = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 3.4), boardMat);
    b1.position.set(front - .62, 11.2, 0); b1.rotation.y = -Math.PI / 2;
    visual.add(b1);
    const b2 = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 2.8), boardMat);
    b2.position.set(-2, 11.1, -hw + .86); b2.rotation.y = 0;
    visual.add(b2);
  }
  let last = '';
  function drawBoard({ phase = 'loading', progress = null, left = 0, boardLeft = 0, open = false, solo = false } = {}) {
    const pct = progress == null ? null : Math.round(clamp(progress, 0, 1) * 100);
    const key = [phase, pct, left, boardLeft, open, solo].join(':');
    if (key === last) return;
    last = key;
    const launch = phase === 'launch';
    const accent = open ? '#ffb08c' : '#d9a15e';
    const hot = open ? '#ff7a66' : '#d9a15e';
    ctx.fillStyle = '#081116'; ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#12212a'; ctx.fillRect(0, 0, 1024, 60);
    ctx.fillStyle = hot; ctx.fillRect(0, 0, 6, 60);
    ctx.font = '800 26px system-ui'; ctx.fillStyle = '#e8e2d4'; ctx.fillText('IRONHOWL', 26, 41);
    ctx.font = '700 18px system-ui'; ctx.fillStyle = '#86a1a6'; ctx.fillText('INTERNATIONAL  ·  DEPARTURES', 220, 40);
    ctx.fillStyle = hot; ctx.font = '800 19px monospace'; ctx.fillText('GATE 01', 912, 40);
    // left: the live departure state
    const title = open ? 'GO GO GO' : launch ? 'DEPARTING IN' : phase === 'build' ? 'BUILDING MAP' : 'PREPARING MAP';
    ctx.font = '800 26px system-ui'; ctx.fillStyle = open ? '#ffb3a8' : '#c5bcab'; ctx.fillText(title, 40, 118);
    ctx.fillStyle = open ? '#ff7a66' : accent;
    if (open) {
      ctx.font = '900 96px monospace'; ctx.fillText('BOARD ' + String(boardLeft).padStart(2, '0'), 32, 226);
    } else {
      ctx.font = launch ? '900 116px monospace' : '900 72px monospace';
      ctx.fillText(launch ? `T-${String(left).padStart(2, '0')}` : pct !== null ? `${pct}%` : 'STANDBY', 34, 232);
    }
    ctx.fillStyle = '#86a1a6'; ctx.font = '700 19px system-ui';
    ctx.fillText(open ? 'SHUTTERS OPEN · RUN TO THE PLANE · GATE 01' : launch ? 'SHUTTERS SEALED · STAND BY' : solo ? 'SOLO TEST' : 'OFFLINE MATCH', 40, 276);
    // right: departures table
    ctx.strokeStyle = '#2c3f48'; ctx.lineWidth = 2; ctx.strokeRect(610, 80, 386, 200);
    const rows = [
      ['IH-125', 'SALTBREAK COAST', '01', open ? 'BOARDING' : 'ON TIME'],
      ['IH-207', 'FREEPORT', '02', 'DELAYED'],
      ['IH-310', 'NEW ISLAND', '04', 'BOARDING'],
      ['IH-441', 'FROSTLINE BAY', '06', 'CANCELLED'],
    ];
    ctx.fillStyle = '#c98a4e'; ctx.font = '700 14px monospace';
    ctx.fillText('FLIGHT', 622, 102); ctx.fillText('DESTINATION', 700, 102); ctx.fillText('GATE', 908, 102); ctx.fillText('STATUS', 950, 102);
    rows.forEach((r, i) => {
      const y = 132 + i * 38;
      if (i === 0 && open) { ctx.fillStyle = 'rgba(255,110,90,.26)'; ctx.fillRect(614, y - 20, 378, 30); }
      ctx.fillStyle = i === 0 ? '#f2ecde' : '#9bb0b3';
      ctx.font = '700 17px monospace';
      ctx.fillText(r[0], 620, y); ctx.fillText(r[1], 700, y); ctx.fillText(r[2], 910, y);
      ctx.fillStyle = i === 0 && open ? '#ffd2b8' : '#c9a36e';
      ctx.fillText(r[3], 950, y);
    });
    // bottom progress ticks
    const amount = launch ? (open ? 1 : left / 25) : (pct ?? 0) / 100;
    for (let i = 0; i < 30; i++) { ctx.fillStyle = i < Math.ceil(amount * 30) ? hot : '#1f3038'; ctx.fillRect(40 + i * 31, 316, 26, 10); }
    ctx.fillStyle = '#86a1a6'; ctx.font = '700 17px system-ui'; ctx.fillText('LAST HOWL   /   SALTBREAK COAST', 40, 362);
    texture.needsUpdate = true;
  }

  // ============================ signage ====================================
  // canvas text signs (real photo tiles do the surfaces; lettering is drawn)
  const signTexList = [];
  const addSign = (text, w, h, x, y, z, rotY, opts) => {
    const tex = signTexture(text, opts || {});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = rotY; visual.add(m);
    signTexList.push(tex);
  };
  addSign('CHECK-IN 1-6', 4.4, 1.0, back + .86, 3.0, -10.5, Math.PI / 2);
  addSign('CHECK-IN 1-6', 4.4, 1.0, back + .86, 3.0, 10.5, Math.PI / 2);
  addSign('GATE 01', 4.0, 1.0, front - .5, 4.9, 14.6, -Math.PI / 2, { accent: '#d9a15e' });
  addSign('BOARDING  >  GATE 01', 5.2, 1.25, front - 6.0, 8.3, 0, -Math.PI / 2, { accent: '#d9a15e' });

  // ============================ door gust ==================================
  const streakCount = 18, gustPos = new Float32Array(streakCount * 18), gustAlpha = new Float32Array(streakCount * 6);
  const gustGeo = new THREE.BufferGeometry();
  gustGeo.setAttribute('position', new THREE.BufferAttribute(gustPos, 3).setUsage(THREE.DynamicDrawUsage));
  gustGeo.setAttribute('aOpacity', new THREE.BufferAttribute(gustAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const gustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aOpacity; varying float vOpacity; void main(){ vOpacity=aOpacity; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float vOpacity; void main(){ gl_FragColor=vec4(.93,.97,1.,vOpacity); }',
  });
  const gust = new THREE.Mesh(gustGeo, gustMat); gust.name = 'Hall door gust';
  gust.frustumCulled = false; gust.visible = false; visual.add(gust);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const rnd = (i, k) => { const v = Math.sin(i * 91.7 + k * 43.1) * 21874.13; return v - Math.floor(v); };
  const streaks = Array.from({ length: streakCount }, (_, i) => ({
    y: .5 + rnd(i, 1) * 5.4, z: (rnd(i, 2) - .5) * 15, phase: rnd(i, 3),
    len: .7 + rnd(i, 4) * 1.2, rate: .8 + rnd(i, 5) * .5, phaseY: rnd(i, 6) * 6.28,
  }));
  function showGust(elapsed, open, seconds) {
    const t = elapsed - (seconds - .9);
    const pulse = clamp((t - .15) / .5, 0, 1) * (1 - .85 * clamp((t - 1.5) / 2.6, 0, 1));
    gust.visible = open > .07 && t < 4.6 && !reduceMotion.matches;
    if (!gust.visible) return;
    for (let i = 0; i < streakCount; i++) {
      const s = streaks[i], u = (s.phase + t * s.rate) % 1;
      const hx = front + 2.4 - 7.2 * u, tx = hx + s.len;
      const hz = s.z * (.7 + .4 * u), tz = s.z * (.7 + .4 * Math.max(0, u - .2));
      const hy = s.y + .1 * Math.sin(s.phaseY + t * 2.6), ty = hy + .09 * Math.sin(s.phaseY);
      const thick = .02 + .014 * rnd(i, 7);
      gustPos.set([hx, hy, hz, tx, ty, tz, hx + .36, hy - thick, hz,
        hx, hy, hz, hx + .36, hy + thick, hz, tx, ty, tz], i * 18);
      const a = .8 * pulse * Math.min(1, u * 7, (1 - u) * 8);
      gustAlpha.set([a, 0, a * .73, a, a * .73, 0], i * 6);
    }
    gustGeo.attributes.position.needsUpdate = true; gustGeo.attributes.aOpacity.needsUpdate = true;
  }

  // ============================ queue wiring ==============================
  // main.js stays exactly as Build 191 shipped it: it calls bay.step(elapsed)
  // every queue frame and bay.show({phase, progress, left, solo}), and the
  // normal deployment path (ensureWorld + startMatch + transport drop) sits
  // behind `timing.done`. This module drives the 25 s gate, the GO GO GO
  // shout, the red/blue marker, the HUD counter and the YOU LOST bounce
  // through that contract. The queue avatar is found in world.scene (the
  // skinned character the bay runtime adds); the runtime's own walk box
  // (x -20..26, |z| < 20) contains the whole hall, the shutter and the
  // marker, so the avatar is never bounced back while boarding.
  const doc = (typeof document !== 'undefined' && document.createElement) ? document : null;
  let hud = null, hudLab = null, hudBig = null, hudSub = null, hudKey = '';
  let goCue = false, lost = false, lostTimer = 0, lastStepAt = 0, lastT = 0;
  let shown = { phase: 'loading', progress: null, solo: false };
  let avatarGroup = null;
  let gogo = null;
  try {
    if (typeof Audio === 'function') {
      gogo = new Audio(new URL('./audio/go-go-go.mp3', import.meta.url).href);
      gogo.preload = 'auto';
    }
  } catch (e) {}
  const HUD_CSS =
    '#brHallHud{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:68;pointer-events:none;text-align:center;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;opacity:0;transition:opacity .18s}'
    + '#brHallHud.on{opacity:1}'
    + '#brHallHud .lab{font-size:12px;font-weight:800;letter-spacing:3px;color:#f8e7b8;background:#0c1622e0;border:1px solid #35506a;border-radius:10px 10px 0 0;padding:6px 16px 4px;display:inline-block}'
    + '#brHallHud .big{font-size:clamp(30px,7vw,52px);font-weight:900;letter-spacing:2px;line-height:1;color:#fff;background:#0c1622eb;border:1px solid #35506a;border-top:0;border-radius:0 0 12px 12px;padding:2px 22px 8px;text-shadow:0 2px 12px #000;min-width:130px;font-variant-numeric:tabular-nums}'
    + '#brHallHud .sub{font-size:11px;font-weight:800;letter-spacing:2px;color:#bcd2d3;margin-top:4px;text-shadow:0 1px 4px #000}'
    + '#brHallHud.go .lab{color:#fff;background:#7a1220f0;border-color:#ff6b7a}'
    + '#brHallHud.go .big{background:linear-gradient(180deg,#b7122a,#2a5cff);border-color:#ffd0d6;animation:brHallGo .4s infinite alternate}'
    + '#brHallHud.go .sub{color:#ffd0d6}'
    + '#brHallHud.warn .big{color:#ffd66b}'
    + '@keyframes brHallGo{from{filter:brightness(1);transform:scale(1)}to{filter:brightness(1.35);transform:scale(1.04)}}'
    + '#brHallLose{position:fixed;inset:0;z-index:95;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,#3a0a12e6,#05070aef);color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s}#brHallLose.on{opacity:1}'
    + '#brHallLose b{font-size:clamp(44px,11vw,110px);font-weight:900;letter-spacing:6px;color:#ff5266;text-shadow:0 4px 24px #000}'
    + '#brHallLose span{margin-top:8px;font-size:14px;font-weight:800;letter-spacing:3px;color:#d9c7c7}'
    + '#brHallToast{position:fixed;left:50%;bottom:14%;transform:translateX(-50%);z-index:69;background:#7a1220e8;border:1px solid #ff6b7a;color:#fff;font-weight:800;letter-spacing:2px;padding:10px 20px;border-radius:12px;font-family:system-ui,sans-serif;opacity:0;transition:opacity .3s;pointer-events:none}#brHallToast.on{opacity:1}';
  function ensureCss() {
    if (!doc || doc.getElementById('brHallCss')) return;
    const st = doc.createElement('style'); st.id = 'brHallCss';
    // the hall draws its own counter; main's small stage line is hidden while in the queue
    st.textContent = 'body.br-queue #brstage{display:none!important}' + HUD_CSS;
    doc.head.appendChild(st);
  }
  function hideHud() { if (hud) hud.classList.remove('on', 'go', 'warn'); hudKey = ''; }
  function ensureHud() {
    if (!doc) return;
    ensureCss();
    if (hud) return;
    hud = doc.createElement('div'); hud.id = 'brHallHud';
    hud.innerHTML = '<div class="lab"></div><div class="big"></div><div class="sub"></div>';
    doc.body.appendChild(hud);
    hudLab = hud.querySelector('.lab'); hudBig = hud.querySelector('.big'); hudSub = hud.querySelector('.sub');
    const stageEl = doc.getElementById('brstage');
    if (stageEl && typeof MutationObserver !== 'undefined' && !stageEl.__hallObs) {
      stageEl.__hallObs = new MutationObserver(() => { if (stageEl.hidden) hideHud(); });
      stageEl.__hallObs.observe(stageEl, { attributes: true, attributeFilter: ['hidden'] });
    }
  }
  function setHud(lab, big, sub, cls) {
    if (!doc) return;
    ensureHud();
    const key = lab + '|' + big + '|' + sub + '|' + cls;
    if (key !== hudKey) {
      hudKey = key; hudLab.textContent = lab; hudBig.textContent = big; hudSub.textContent = sub;
      hud.classList.toggle('go', cls === 'go'); hud.classList.toggle('warn', cls === 'warn');
    }
    hud.classList.add('on');
  }
  function ensureEl(id) {
    let el = doc.getElementById(id);
    if (!el) { el = doc.createElement('div'); el.id = id; doc.body.appendChild(el); }
    return el;
  }
  function triggerLost() {
    if (!doc) return;
    hideHud();
    const el = ensureEl('brHallLose');
    el.innerHTML = '<b>YOU LOST</b><span>YOU MISSED THE PLANE · BACK TO THE LOBBY</span>';
    el.classList.add('on');
    const token = ++lostTimer;
    setTimeout(() => {
      if (token !== lostTimer) return;
      el.classList.remove('on');
      const btn = doc.getElementById('brcancel');
      if (btn) btn.click();   // main's own cancel -> returnToPlay() -> lobby
      setTimeout(() => {
        if (token !== lostTimer) return;
        const t = ensureEl('brHallToast');
        t.textContent = 'YOU LOST · YOU MISSED THE PLANE'; t.classList.add('on');
        setTimeout(() => t.classList.remove('on'), 4600);
      }, 120);
    }, 2300);
  }
  function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  function hasSkinned(o) {
    let found = false;
    if (o && o.traverse) o.traverse((c) => { if (c.isSkinnedMesh) found = true; });
    return found;
  }
  function findAvatar() {
    if (avatarGroup && avatarGroup.parent) return avatarGroup;
    avatarGroup = null;
    const scene = world && world.scene;
    if (!scene) return null;
    for (const c of scene.children) {
      if (c === visual || c === collision) continue;
      if (!hasSkinned(c)) continue;
      const p = c.position;
      if (Math.abs(p.x) > 30 || Math.abs(p.z) > 24) continue;
      avatarGroup = c; break;
    }
    return avatarGroup;
  }
  function playGogo() {
    if (!gogo) return;
    try {
      gogo.currentTime = 0; gogo.volume = 1;
      const pr = gogo.play();
      if (pr && pr.catch) pr.catch(() => { console.warn('[hall] go-go-go playback blocked'); });
    } catch (e) { console.warn('[hall] go-go-go', e); }
  }
  function paintHud(t, timing) {
    if (!shown || shown.phase !== 'launch') {
      const lab = shown && shown.phase === 'build' ? 'BUILDING MAP' : 'PREPARING MAP';
      const pct = shown && shown.progress != null ? Math.round(clamp(shown.progress, 0, 1) * 100) + '%' : '...';
      setHud(lab, pct, 'IRONHOWL INTERNATIONAL · DEPARTURES', '');
    } else if (t < LAUNCH_SECONDS) {
      setHud('DEPARTURE IN', String(timing.left), 'IRONHOWL INTERNATIONAL · DEPARTURES', timing.left <= 5 ? 'warn' : '');
    } else if (t < LAUNCH_SECONDS + BOARD_SECONDS) {
      setHud('GO GO GO', String(timing.boardLeft), 'BOARD THE PLANE · GATE 01', 'go');
    }
  }

  // ============================ api ========================================
  function step(elapsed = 0, seconds = LAUNCH_SECONDS, boardSeconds = BOARD_SECONDS) {
    const now = nowMs();
    if (now - lastStepAt > 450) { goCue = false; lost = false; lostTimer++; avatarGroup = null; hideHud(); }
    lastStepAt = now;
    const t = Math.max(0, elapsed || 0);
    lastT = t;
    const timing = launchTiming(t, LAUNCH_SECONDS, BOARD_SECONDS);
    const slide = timing.door * (doorHalf + .35);   // leaves park clear of the 10 m opening
    leafMeshes[0].position.z = -leafZ - slide;
    leafMeshes[1].position.z = leafZ + slide;
    doorCols[0].position.z = -leafZ - slide; doorCols[0].updateMatrixWorld();
    doorCols[1].position.z = leafZ + slide; doorCols[1].updateMatrixWorld();
    statusLamp.material = timing.door > .05 ? colors.cyan : colors.lampShut;
    gateLamp.material = timing.open ? colors.lampOpen : colors.lampShut;
    doorWord.visible = timing.door < .02;
    // glowing red/blue boarding marker: appears as the shutters open, pulses
    const zt = clamp((t - (LAUNCH_SECONDS - .9)) / .7, 0, 1);
    zoneGroup.visible = zt > 0.01;
    if (zoneGroup.visible) {
      const pulse = .5 + .5 * Math.sin(t * 5.2);
      zoneHaloRed.scale.setScalar(.97 + .05 * pulse);
      zoneHaloBlue.scale.setScalar(1.02 - .05 * pulse);
      zoneRingRed.scale.setScalar(.98 + .03 * pulse);
      zoneRingBlue.scale.setScalar(1.01 - .03 * pulse);
      zoneHaloRedMat.opacity = zt * (.58 + .34 * pulse);
      zoneHaloBlueMat.opacity = zt * (.54 + .34 * (1 - pulse));
      zoneRingRedMat.opacity = zt * (.84 + .16 * pulse);
      zoneRingBlueMat.opacity = zt * (.84 + .16 * (1 - pulse));
      zoneDiscMat.opacity = zt * (.74 + .16 * pulse);
      zoneColOuterMat.opacity = zt * (.32 + .16 * pulse);
      zoneColInnerMat.opacity = zt * (.30 + .18 * (1 - pulse));
    }
    showGust(t, timing.door, LAUNCH_SECONDS);
    // ---- queue flow ----
    let done = false;
    const launched = shown && shown.phase === 'launch';
    if (launched && t >= LAUNCH_SECONDS && t < LAUNCH_SECONDS + BOARD_SECONDS && !lost) {
      const av = findAvatar();
      if (av && inZone(av.position.x, av.position.z)) { done = true; lost = true; hideHud(); }
    }
    if (launched && t >= LAUNCH_SECONDS + BOARD_SECONDS && !lost) {
      lost = true; hideHud(); triggerLost();
    }
    if (!lost) paintHud(t, timing);
    if (launched && t >= LAUNCH_SECONDS && !goCue) { goCue = true; playGogo(); }
    const left = t < LAUNCH_SECONDS ? timing.left : timing.boardLeft;
    return { left, door: timing.door, open: timing.open, boardLeft: timing.boardLeft, phase: timing.phase, done, cinematic: false };
  }
  function inZone(x, z) {
    if (x === undefined || z === undefined) return false;
    return Math.hypot(x - ZONE.x, z - ZONE.z) <= ZONE.r;
  }
  function show(opts) {
    shown = opts || { phase: 'loading', progress: null, solo: false };
    drawBoard(shown);
    const timing = launchTiming(lastT, LAUNCH_SECONDS, BOARD_SECONDS);
    if (!lost) paintHud(lastT, timing);
  }
  function frameDoor(camera) {
    // stand in the shutter mouth looking out at the parked plane
    camera.position.set(front - 6.5, 1.95, 0);
    camera.lookAt(front + 30, 4.4, 1);
  }
  function dispose() {
    for (const t of [texture, muralTex, bannerTex, emblemTex, wordTex, stepsTex, ...hallTex]) t.dispose();
    for (const t of signTexList) t.dispose();
    for (const e of extras) e.removeFromParent();
    const mats = new Set(), geos = new Set();
    for (const root of [visual, collision]) root.traverse((o) => {
      if (o.isMesh) { mats.add(o.material); geos.add(o.geometry); }
    });
    for (const geo of geos) { geo.disposeBoundsTree?.(); geo.dispose(); }
    for (const mat of mats) mat.dispose();
  }
  applyTextures();
  drawBoard();
  step();
  return { visual, collision, show, step, frameDoor, dispose, applyTextures, inZone, launchTiming, zone: ZONE, hall: HALL };
}
