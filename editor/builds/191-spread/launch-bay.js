import * as THREE from 'three';
import { A, ensureQuiet, loadBuildModel } from './assets.js';
import { parkPlane } from './livery.js';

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
// Phone cost: every static surface is merged per material into one draw call
// and uses MeshBasicMaterial with real photo KTX2 tiles (no dynamic lights on
// the room). Per-frame work is the two door leaves + their colliders, the
// status lamps, the pulsing ground marker and the door gust.
//
// Voice credit: audio/go-go-go.mp3 is "Go Go Go - (Version 2) Northern British
// Soldier" by theuncertainman, freesound.org/s/402643, CC BY 4.0.

export const LAUNCH_SECONDS = 25;
export const BOARD_SECONDS = 15;
const clamp = THREE.MathUtils.clamp;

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
  back: -30, front: 30, halfWidth: 28, ceiling: 15.5,
  doorTop: 11, doorHalf: 8.5, leafZ: 4.3,
  spawn: Object.freeze({ x: 12, z: 0 }),
});

// Red/blue ground marker on the apron, right where the parked plane meets the
// building. The plane is slid out until its near side sits just past this ring.
export const ZONE = Object.freeze({ x: 43, z: 0, r: 3.4 });

const TEX = (f) => new URL('./tex/' + f, import.meta.url).href;

function mergeInto(target, geom, matrix) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (matrix) g.applyMatrix4(matrix);
  target.push(g);
}
function mergedGeometry(list) {
  let count = 0;
  for (const g of list) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let o = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, n * 3), o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array.subarray(0, n * 3), o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, n * 2), o * 2);
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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

  // Airport departure-hall palette. Everything structural is mapped to a real
  // photo tile (CC0 KTX2 already in the repo): worn concrete floor, painted
  // plaster, blue steel panels, galvanised steel, corrugated deck, timber desk.
  const colors = {
    floor: basic(0xd9dee1), wall: basic(0xe9e8e3), panel: basic(0xc6d0d7), steel: basic(0xc6cbcf),
    deep: basic(0x59666f), dark: basic(0x3d454b), deck: basic(0xd4dade), wood: basic(0xd8bd94),
    apron: basic(0xc6cac7), field: basic(0x9eab81), dirt: basic(0xb9a98c), dock: basic(0xc9cdc4),
    seat: basic(0x4f6b8b), brick: basic(0xc7a88f), door: basic(0xbfc8ce),
    glass: new THREE.MeshBasicMaterial({ color: 0xa9d3e6, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    trim: basic(0xe9e6df), inlay: basic(0xe2e5e2), amber: basic(0xdca63b), light: basic(0xf7f0db),
    crate: basic(0x7a5c33), crateTop: basic(0x5e4626), bagR: basic(0x7c322d), bagB: basic(0x2f4f7c),
    bagG: basic(0x4a6b3c), chain: basic(0x6d747a), cyan: basic(0x1fd6c0), ring: basic(0x2c343a),
    rock: basic(0x7f878d), leaf: basic(0x3f6b45), screen: basic(0x0f2a33),
    lampOpen: basic(0x2bd6bf), lampShut: basic(0xe3a93c),
  };
  const tiled = {
    floor: 'ff_tex_floor', wall: 'arena_tex_plaster', panel: 'arena_tex_bay-steel', steel: 'ff_tex_steel',
    deep: 'arena_tex_bay-steel', dark: 'arena_tex_concrete', deck: 'ff_tex_deck', wood: 'arena_tex_planks',
    apron: 'arena_tex_concrete', field: 'arena_tex_orchard', dirt: 'arena_tex_dust', dock: 'arena_tex_dock',
    seat: 'arena_tex_bay-steel', brick: 'arena_tex_bay-brick', door: 'arena_tex_bay-steel',
  };
  function applyTextures() {
    for (const [label, key] of Object.entries(tiled)) {
      const t = A.data[key];
      if (!t || colors[label].map === t) continue;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
      colors[label].map = t; colors[label].needsUpdate = true;
    }
  }

  // ---- tiny canvas textures (signage, departure screen, stair steps) ----
  const canvas2d = (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return { c, x: c.getContext('2d') };
  };
  function signTexture(text, { w = 512, h = 128, bg = '#0f1d26', fg = '#eef5f7', accent = '#8fe9dc', size = 62 } = {}) {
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
  // steps drawn on a flat ramp: repeating horizontal band = one stair's visible
  // face, with a bright nosing and a dark riser line (Fares: flat, textured)
  const stepsTex = (() => {
    const { c, x } = canvas2d(256, 32);
    for (let i = 0; i < 4; i++) {
      const x0 = i * 64;
      x.fillStyle = '#b8bcbb'; x.fillRect(x0, 0, 52, 32);
      x.fillStyle = '#e7e9e6'; x.fillRect(x0, 0, 3, 32);
      x.fillStyle = '#8e9394'; x.fillRect(x0 + 52, 0, 4, 32);
      x.fillStyle = '#5d6266'; x.fillRect(x0 + 56, 0, 8, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  })();
  colors.steps = new THREE.MeshBasicMaterial({ map: stepsTex });

  // ---- merge bucket helpers ----
  const buckets = new Map();
  const bucket = (label) => { if (!buckets.has(label)) buckets.set(label, []); return buckets.get(label); };
  const _m = new THREE.Matrix4(), _e = new THREE.Euler();
  function tileUV(g, w, h, d, tile, tileV) {
    const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
      const i = 4 * f + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / (tileV ?? tile));
    }
  }
  function addBox(label, w, h, d, x, y, z, { tile = null, tileV = null, rotY = 0, rotX = 0, rotZ = 0 } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile) tileUV(g, w, h, d, tile, tileV);
    _e.set(rotX, rotY, rotZ);
    _m.makeRotationFromEuler(_e); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
  }
  function addCyl(label, r, len, x, y, z, axis = 'y', seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    else if (axis === 'z') g.rotateX(Math.PI / 2);
    _m.identity(); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
  }
  const addPlane = (label, w, h, x, y, z, rotY = 0, rotX = 0, rotZ = 0) => {
    const g = new THREE.PlaneGeometry(w, h);
    _e.set(rotX, rotY, rotZ);
    _m.makeRotationFromEuler(_e); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
  };
  const addBall = (label, r, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(sx, sy, sz);
    _m.identity(); _m.setPosition(x, y, z);
    mergeInto(bucket(label), g, _m);
  };
  // a bar between two points that both lie in a YZ plane at a fixed X
  function addBarYZ(label, x, y0, z0, y1, z1, t) {
    const len = Math.hypot(y1 - y0, z1 - z0);
    addBox(label, t, t, len, x, (y0 + y1) / 2, (z0 + z1) / 2, { rotX: -Math.atan2(y1 - y0, z1 - z0) });
  }
  const colliders = [];
  const col = (w, h, d, x, y, z) => { colliders.push([w, h, d, x, y, z]); };

  // ============================ floor ======================================
  addBox('floor', floorW, .4, floorD, midX, -.2, 0, { tile: 6 });
  col(floorW, .4, floorD, midX, -.2, 0);

  // outside: grass field, concrete apron from the door out to the plane
  addBox('field', 900, .2, 900, front + 40, -.2, 0, { tile: 16 });
  addBox('apron', 74, .3, 122, front + 36, -.16, 0, { tile: 9 });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, r = 46 + (i % 5) * 12;
    addBox('dirt', 10 + (i % 4) * 5, .06, 7 + (i % 3) * 5, front + 30 + Math.cos(a) * r, -.055, Math.sin(a) * r * 1.5, { tile: 5 });
  }
  // painted taxi walkway from the shutter to the glowing boarding zone
  addBox('dock', 7, .04, 26, front + 12, -.02, 0, { tile: 3 });
  for (const z of [-3.7, 3.7]) addBox('inlay', 27, .012, .2, front + 11.5, .004, z);
  // hazard chevrons at the shutter mouth
  for (let i = 0; i < 9; i++) addBox('amber', .9, .02, 1.5, front - 1.2, .014, -8 + i * 2, { rotY: .5 });
  addBox('amber', .3, .02, 17.2, front - 2.6, .014, 0);
  addBox('amber', .3, .02, floorD - 8, back + 2.0, .014, 0);
  // guide lines from the standing plates to the door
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
  // rubber mats inside the shutter mouth
  for (const z of [-5.4, 5.4]) addBox('dark', 3.4, .02, 7.2, front - 4.6, .022, z);

  // ============================ walls ======================================
  const wallZ = hw - .3;
  for (const side of [-1, 1]) {
    const z = side * wallZ;
    // painted dado up to the window band
    addBox('wall', floorW, 4.5, .5, midX, 2.25, z, { tile: 3.4 });
    // big window band: you see the apron, trees and mountains through it
    addBox('glass', floorW - 1.2, 5.7, .12, midX, 7.55, z);
    for (let x = back + 2; x <= front - 2; x += 4) addBox('steel', .24, 6.0, .38, x, 7.55, z);
    addBox('steel', floorW, .3, .46, midX, 4.55, z);
    addBox('steel', floorW, .3, .46, midX, 10.55, z);
    // upper band to the roof
    addBox('wall', floorW, 5.1, .5, midX, 13.05, z, { tile: 3.4 });
    // horizontal cladding ribs
    for (let y = .9; y < 4.3; y += 1.1) addBox('steel', floorW - .8, .1, .12, midX, y, z - side * .28);
    for (let y = 11.4; y < 15.4; y += 1.2) addBox('steel', floorW - .8, .1, .12, midX, y, z - side * .28);
    // structural columns on the inside face
    for (let x = back + 2; x <= front - 1; x += 6) {
      addBox('panel', .6, ceiling, .95, x, ceiling / 2, z - side * .5, { tile: 2.4 });
      addBox('deep', 1.0, .38, 1.5, x, ceiling - .2, z - side * .8);
    }
    // one solid collider for the whole side wall (glass included)
    col(floorW, ceiling, .5, midX, ceiling / 2, z);
    // wall banners carrying the plane's wolf art
    addPlane('banner', 20, 2.2, midX, 13.1, z - side * .80, side > 0 ? Math.PI : 0);
    addPlane('banner', 9, 1.0, back + 9, 12.9, z - side * .8, side > 0 ? Math.PI : 0);
    // service pipes along the dado
    for (const [py, pr] of [[1.15, .13], [1.62, .09]]) addCyl('chain', pr, floorW - 3, midX, py, z - side * .58, 'x', 8);
  }
  // back wall: painted concrete with the big wolf mural over check-in
  addBox('wall', .6, ceiling, floorD, back, ceiling / 2, 0, { tile: 3.4 });
  col(.6, ceiling, floorD, back, ceiling / 2, 0);
  for (let z = -hw + 3; z <= hw - 3; z += 5) addBox('steel', .5, ceiling, .35, back + .55, ceiling / 2, z);
  const muralTex = new THREE.TextureLoader().load(TEX('wall-wolf.webp'));
  muralTex.colorSpace = THREE.SRGBColorSpace; muralTex.anisotropy = 8;
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(16, 10.6),
    new THREE.MeshBasicMaterial({ map: muralTex, transparent: true, opacity: .97 }));
  mural.position.set(back + .74, 8.0, 0); mural.rotation.y = Math.PI / 2;
  visual.add(mural);
  const bannerTex = new THREE.TextureLoader().load(TEX('wall-banner.webp'));
  bannerTex.colorSpace = THREE.SRGBColorSpace; bannerTex.anisotropy = 8;
  colors.banner = new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, opacity: .95 });

  // ============================ roof =======================================
  addBox('deck', floorW, .5, floorD, midX, ceiling + .25, 0, { tile: 4.5 });
  for (let x = back + 4; x <= front - 2; x += 6) {
    for (const s of [-1, 1]) addBox('deep', .45, ceiling - .4, .45, x, (ceiling - .4) / 2, s * (hw - .8));
    addBox('steel', .4, .55, floorD - 1.2, x, ceiling - .55, 0, { tile: 3 });
    addBox('steel', .3, .4, floorD - 1.2, x, 12.3, 0, { tile: 3 });
    for (let z = -(hw - 2); z < hw - 2; z += 3) {
      addBarYZ('deep', x, 12.5, z, ceiling - .85, z + 1.5, .11);
      addBarYZ('deep', x, ceiling - .85, z + 1.5, 12.5, z + 3, .11);
    }
  }
  for (const z of [-24, -18, -12, -6, 0, 6, 12, 18, 24]) addBox('deep', floorW - 2, .3, .3, midX, ceiling - .2, z);
  // strip lights down the hall
  for (const z of [-18, -10, -2, 6, 14, 22]) addBox('light', floorW - 10, .16, .85, midX, ceiling - 1.15, z);
  for (const x of [back + 6, back + 16, back + 26, back + 40]) addBox('light', .85, .16, floorD - 10, x, ceiling - 1.15, 0);

  // ============================ front wall + shutter =======================
  // header over the opening, and the track the leaves run on
  addBox('wall', .7, ceiling - doorTop, floorD, front, doorTop + (ceiling - doorTop) / 2, 0, { tile: 3.4 });
  col(.7, ceiling - doorTop, floorD, front, doorTop + (ceiling - doorTop) / 2, 0);
  addBox('steel', .9, .5, floorD, front + .5, doorTop - .25, 0);
  addBox('steel', .35, .3, floorD, front + .5, doorTop - .75, 0);
  for (const s of [-1, 1]) {
    // jamb + filler to the corner
    addBox('steel', .9, doorTop, 1.2, front, doorTop / 2, s * (doorHalf + .6));
    col(.9, doorTop, 1.2, front, doorTop / 2, s * (doorHalf + .6));
    addBox('amber', .95, .18, 1.25, front, doorTop - .2, s * (doorHalf + .6));
    // glass curtain between the jamb and the corner (see the apron through it)
    const z0 = s * (doorHalf + 1.7), z1 = s * (hw - 1.2);
    const gz0 = Math.min(z0, z1), gz1 = Math.max(z0, z1);
    const gw = gz1 - gz0, gzc = (gz0 + gz1) / 2;
    addBox('glass', .14, 10.3, gw, front, 5.3, gzc);
    for (let z = gz0 + 1.4; z < gz1 - .6; z += 3.6) addBox('steel', .26, 10.4, .26, front, 5.3, z);
    addBox('steel', .3, .28, gw, front, 3.3, gzc);
    addBox('steel', .3, .28, gw, front, 6.9, gzc);
    addBox('panel', .42, .95, gw, front, .475, gzc, { tile: 2.2 });
    col(.42, ceiling, gw, front, ceiling / 2, gzc);
  }
  // jet-bridge glass gate door in the right curtain (decor, "GATE 01")
  {
    const gz = 15.2, gx = front - .32;
    for (const dz of [-1.35, 1.35, 0]) addBox('steel', .16, 3.6, .16, gx, 1.9, gz + dz);
    addBox('steel', .2, .22, 3.0, gx, 3.6, gz);
    addBox('glass', .08, 3.3, 1.2, gx, 1.8, gz - .66);
    addBox('glass', .08, 3.3, 1.2, gx, 1.8, gz + .66);
    for (const dz of [-.2, .2]) addBox('steel', .1, .9, .08, gx - .12, 1.55, gz + dz);
    addBox('amber', .14, .1, 2.7, gx, 3.78, gz);
  }
  // leaf shutters: two steel leaves, each half the opening, one merged mesh each
  const leafMeshes = [];
  const leafDepth = doorHalf + .1;
  for (const s of [-1, 1]) {
    const parts = [];
    const put = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      tileUV(g, w, h, d, 2.2);
      _m.makeTranslation(x, y, z); mergeInto(parts, g, _m);
    };
    put(.3, doorTop, leafDepth, 0, doorTop / 2, 0);
    for (let i = 0; i < 8; i++) put(.42, .22, leafDepth, 0, .8 + i * 1.32, 0);
    for (const zz of [-leafDepth / 2 + .5, 0, leafDepth / 2 - .5]) put(.5, doorTop - .4, .3, 0, doorTop / 2, zz);
    for (let i = 0; i < 3; i++) put(.36, 1.4, 2.3, 0, doorTop - 2.4, -leafDepth / 2 + 1.7 + i * 3.0);
    const mesh = new THREE.Mesh(mergedGeometry(parts), colors.door);
    mesh.name = 'Hall door ' + (s > 0 ? 'south' : 'north');
    mesh.position.set(front + .55, 0, s * leafZ);
    visual.add(mesh); leafMeshes.push(mesh);
    // the wolf sits across the pair of leaves, so it only reads whole when shut
    const halfTex = (t, right) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(.5, 1); c.offset.set(right ? .5 : 0, 0); return c; };
    const right = s > 0;
    const leafArt = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.4),
      new THREE.MeshBasicMaterial({ map: halfTex(emblemTex, right), transparent: true, alphaTest: .06, opacity: .96, side: THREE.DoubleSide }));
    leafArt.position.set(-.22, 7.1, right ? -leafDepth * 0.5 : leafDepth * 0.5); leafArt.rotation.y = -Math.PI / 2; mesh.add(leafArt);
  }
  // door colliders (moved with the leaves in step() so the shut gate blocks)
  const doorCols = [];
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.3, doorTop, leafDepth), basic(0x000000));
    m.position.set(front + .55, doorTop / 2, s * leafZ);
    collision.add(m); doorCols.push(m);
  }
  addBox('deep', 1.6, .5, floorD, front + .6, doorTop + .1, 0);
  // wordmark on the closed door (hidden once it opens) and over the header
  const doorWord = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9),
    new THREE.MeshBasicMaterial({ map: wordTex, transparent: true, alphaTest: .06, opacity: .97, side: THREE.DoubleSide }));
  doorWord.position.set(front + .1, 3.4, 0); doorWord.rotation.y = -Math.PI / 2;
  visual.add(doorWord);
  const headerWord = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.0),
    new THREE.MeshBasicMaterial({ map: wordTex, transparent: true, alphaTest: .06, opacity: .97, side: THREE.DoubleSide }));
  headerWord.position.set(front - .38, 12.9, 0); headerWord.rotation.y = -Math.PI / 2;
  visual.add(headerWord);
  const statusLamp = new THREE.Mesh(new THREE.BoxGeometry(.7, .3, 2.6), colors.lampShut);
  statusLamp.position.set(front - .5, doorTop - 1.1, 0);
  visual.add(statusLamp);
  const gateLamp = new THREE.Mesh(new THREE.BoxGeometry(.25, .5, 2.2), colors.lampShut);
  gateLamp.position.set(front - .45, 4.5, 15.2);
  visual.add(gateLamp);

  // ============================ medallion at spawn =========================
  {
    const g = new THREE.Group(); g.position.set(spawn.x, 0, spawn.z); visual.add(g);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40), colors.ring);
    disc.rotation.x = -Math.PI / 2; disc.position.y = .028; g.add(disc);
    const ringA = new THREE.Mesh(new THREE.RingGeometry(1.48, 1.58, 48), colors.cyan);
    ringA.rotation.x = -Math.PI / 2; ringA.position.y = .034; g.add(ringA);
    const ringB = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.26, 48), colors.cyan);
    ringB.rotation.x = -Math.PI / 2; ringB.position.y = .034; g.add(ringB);
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ map: emblemTex, transparent: true, alphaTest: .06, opacity: .95 }));
    emblem.rotation.x = -Math.PI / 2; emblem.position.y = .036; g.add(emblem);
  }

  // ============================ props ======================================
  // check-in counters along the back wall with luggage belts and screens
  for (const cz of [-20, -10, 0, 10, 20]) {
    addBox('wood', 1.5, 1.05, 7.6, back + 3.6, .525, cz, { tile: 2.2 });
    addBox('steel', 2.6, .12, 8.0, back + 3.5, 1.11, cz, { tile: 2.4 });
    addBox('deep', 1.3, .7, 6.4, back + 1.75, .68, cz, { tile: 2.2 });
    addBox('dark', 1.1, .07, 6.0, back + 1.75, 1.05, cz, { tile: 1.4 });
    addBox('deep', .12, .5, .8, back + 4.05, 1.55, cz - 1.3);
    addPlane('screen', .72, .42, back + 4.12, 1.58, cz - 1.3, Math.PI / 2);
    addBox('bagR', .52, .72, .34, back + 1.75, 1.44, cz + 1.6);
    addBox('bagB', .56, .64, .36, back + 1.75, 1.4, cz + 2.4);
    addBox('steel', .1, .05, .06, back + 1.75, 1.83, cz + 1.6);
    col(2.8, 1.2, 8.0, back + 3.5, .6, cz);
  }
  // queue belt stanchions in front of the check-in line
  for (let z = -22; z <= 22; z += 4) {
    addCyl('steel', .05, .95, back + 6.6, .48, z, 'y', 8);
    addCyl('deep', .22, .05, back + 6.6, .025, z, 'y', 10);
  }
  addBox('deep', .05, .07, 44, back + 6.6, .92, 0);
  col(.26, .96, 44, back + 6.6, .48, 0);

  // airport seating: rows of benches on the right, looking at the windows
  const bench = (bx, bz) => {
    addBox('steel', .72, .12, 6.2, bx, .44, bz, { tile: 1.2 });
    for (const dz of [-2.7, 0, 2.7]) addBox('deep', .72, .42, .16, bx, .21, bz + dz);
    for (let i = 0; i < 4; i++) addBox('seat', .62, .1, 1.35, bx, .55, bz - 2.1 + i * 1.4, { tile: 1.2 });
    addBox('seat', .12, .6, 6.2, bx - .38, .92, bz, { tile: 1.2 });
    for (const dz of [-3.05, -.7, 1.4, 3.05]) addBox('steel', .78, .06, .1, bx, .78, bz + dz);
    col(.95, .6, 6.3, bx, .55, bz);
  };
  for (const bz of [13.5, 19.5]) for (const bx of [-22, -16.5]) bench(bx, bz);

  // planters with low-poly shrubs
  const planter = (px, pz) => {
    addBox('wood', 2.4, .85, 2.4, px, .425, pz, { tile: 1.6 });
    addBox('dirt', 2.1, .1, 2.1, px, .88, pz, { tile: 1.6 });
    addBall('leaf', .62, px - .35, 1.45, pz - .2, 1, 1.1, 1);
    addBall('leaf', .52, px + .42, 1.35, pz + .3, 1, 1.05, 1);
    addBall('leaf', .46, px + .1, 1.72, pz - .38, 1, 1, 1);
    col(2.5, 1.0, 2.5, px, .5, pz);
  };
  planter(24, -10.6); planter(24, 10.6); planter(-4, 22); planter(-4, -22);

  // luggage piles
  const caseAt = (x, z, ry, w, h, d, label, y = 0) => {
    addBox(label, w, h, d, x, y + h / 2, z, { rotY: ry });
    addBox('steel', .12, .05, .06, x, y + h + .03, z, { rotY: ry });
  };
  const pile = (x, z) => {
    caseAt(x, z, .12, .62, .44, .26, 'bagR');
    caseAt(x + .52, z + .32, -.25, .68, .5, .3, 'bagB');
    caseAt(x + .08, z + .46, .55, .58, .42, .26, 'bagG', .44);
    col(1.4, .8, 1.3, x + .25, .4, z + .22);
  };
  pile(back + 7.8, -21.5); pile(back + 7.8, 21.5); pile(-11.5, 8.8); pile(25.5, -18);

  // gate-lounge mezzanine in the left corner, reached by a flat stair ramp
  {
    const px = -4, pz = -20; // platform x -10..2, z -26..-14, top 3.2
    addBox('panel', 12, 3.04, 12, px, 1.52, pz, { tile: 3.2 });
    addBox('floor', 12.4, .16, 12.4, px, 3.12, pz, { tile: 4 });
    col(12.4, 3.2, 12.4, px, 1.6, pz);
    // stair ramp (flat, steps texture): run 6.5 m, rise 3.2 m, off the +X edge
    const ang = Math.atan2(3.2, 6.5), len = Math.hypot(6.5, 3.2);
    addBox('steps', len, .26, 4.6, 5.25, 1.6, -20, { rotZ: -ang, tile: 1.81 });
    for (const zz of [-22.5, -17.5]) {
      addBox('steel', len, .08, .1, 5.25, 2.62, zz, { rotZ: -ang });
      addCyl('steel', .05, 1.05, 2.2, 3.72, zz, 'y', 8);
      addCyl('steel', .05, 1.05, 8.3, .55, zz, 'y', 8);
    }
    // railing on the platform's open edges (gap left open for the stair)
    const posts = [];
    for (const zz of [-25.7, -23.5]) posts.push([2.0, zz]);
    for (const zz of [-16.8, -14.4, -13.2]) posts.push([2.0, zz]);
    for (const xx of [-9.8, -6.2, -2.0, 1.8]) posts.push([xx, -14.0]);
    for (const [xx, zz] of posts) addCyl('steel', .05, 1.05, xx, 3.72, zz, 'y', 8);
    addBox('steel', .1, .09, 3.4, 2.0, 4.25, -24.5);
    addBox('steel', .1, .09, 3.4, 2.0, 4.25, -15.6);
    addBox('steel', 12.0, .09, .1, -4, 4.25, -14.0);
    // departure monitor on the platform, facing the hall
    addBox('deep', .5, 1.3, .12, -4, 4.2, -14.45);
    addPlane('screen', 1.15, .62, -4, 4.3, -14.36, 0);
  }

  // ============================ outside fence ==============================
  // low steel perimeter barrier marking where the invisible walls start
  {
    const outerX = front + 68;
    for (let z = -56; z <= 56; z += 7) addBox('steel', .14, 1.25, .14, outerX, .62, z);
    addBox('steel', .1, .12, 112, outerX, 1.15, 0);
    addBox('steel', .1, .1, 112, outerX, .62, 0);
    for (const s of [-1, 1]) {
      for (let x = back - 2; x <= outerX; x += 9) addBox('steel', .14, 1.25, .14, x, .62, s * 56);
      addBox('steel', 130, .12, .1, 32, 1.15, s * 56);
    }
    for (let z = -56; z <= 56; z += 9) addBox('steel', .14, 1.25, .14, back - 5, .62, z);
    addBox('steel', .1, .12, 112, back - 5, 1.15, 0);
    // invisible walls behind the barrier line (the only way out is the plane)
    col(2, 8, 116, outerX + 1.5, 4, 0);
    col(136, 8, 2, 32, 4, 57.5);
    col(136, 8, 2, 32, 4, -57.5);
    col(2, 8, 116, back - 6, 4, 0);
  }

  // ============================ mountains ==================================
  // ridge line ringing the whole airfield so nothing beyond it is reachable
  {
    const cx = 35, cz = 0, seg = 300, rings = 14, R0 = 128, R1 = 340;
    const pos = [], colr = [], idx = [];
    const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, rad = R0 + (R1 - R0) * t;
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2;
        const ridge = Math.sin(a * 2.0 + .4) * .45 + Math.sin(a * 5.0 + 1.7) * .3 + Math.sin(a * 9.0 + 2.3) * .17 + Math.sin(a * 17.0) * .08;
        const peak = (62 + ridge * 46 + rnd(i % seg, r) * 9) * Math.pow(t, .62);
        const wob = 1 + .05 * Math.sin(a * 4 + r);
        pos.push(cx + Math.cos(a) * rad * wob, peak - 16, cz + Math.sin(a) * rad * wob);
        const snow = clamp((peak - 60) / 42, 0, 1);
        const near = 1 - t;
        const c = new THREE.Color().setRGB(
          .30 + .10 * near + snow * .58, .34 + .10 * near + snow * .58, .32 + .11 * near + snow * .62);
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
    g.setIndex(idx); g.computeVertexNormals();
    const ridge = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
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
  const colliderMat = basic(0x000000);
  for (const [w, h, d, x, y, z] of colliders) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), colliderMat);
    m.position.set(x, y, z); collision.add(m);
  }

  // ============================ boarding zone ==============================
  // GTA-Vice-City-style mission marker: glowing red/blue light on the ground
  // at the plane door, with a low light column.
  const zoneGroup = new THREE.Group();
  zoneGroup.position.set(ZONE.x, -.005, ZONE.z);
  visual.add(zoneGroup);
  const zoneTex = (() => {
    const { c, x } = canvas2d(256, 256);
    const g = x.createRadialGradient(128, 128, 8, 128, 128, 126);
    g.addColorStop(0, 'rgba(130,200,255,0.95)');
    g.addColorStop(0.42, 'rgba(40,120,255,0.62)');
    g.addColorStop(0.72, 'rgba(255,50,80,0.5)');
    g.addColorStop(1, 'rgba(255,40,70,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const zoneMat = new THREE.MeshBasicMaterial({ map: zoneTex, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending });
  const zoneDisc = new THREE.Mesh(new THREE.CircleGeometry(ZONE.r, 48), zoneMat);
  zoneDisc.rotation.x = -Math.PI / 2; zoneDisc.position.y = .055; zoneGroup.add(zoneDisc);
  const zoneRingRedMat = new THREE.MeshBasicMaterial({ color: 0xff3149, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const zoneRingA = new THREE.Mesh(new THREE.RingGeometry(ZONE.r * .93, ZONE.r * 1.0, 72), zoneRingRedMat);
  zoneRingA.rotation.x = -Math.PI / 2; zoneRingA.position.y = .06; zoneGroup.add(zoneRingA);
  const zoneRingBlueMat = new THREE.MeshBasicMaterial({ color: 0x2f8dff, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const zoneRingB = new THREE.Mesh(new THREE.RingGeometry(ZONE.r * .6, ZONE.r * .68, 72), zoneRingBlueMat);
  zoneRingB.rotation.x = -Math.PI / 2; zoneRingB.position.y = .06; zoneGroup.add(zoneRingB);
  const zoneSpin = new THREE.Group(); zoneGroup.add(zoneSpin);
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(ZONE.r * .82, .3), zoneRingBlueMat);
    bar.rotation.x = -Math.PI / 2; bar.rotation.z = i * Math.PI / 4 + Math.PI / 8;
    bar.position.y = .058; zoneSpin.add(bar);
  }
  const zoneBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, ZONE.r * .96, 5.2, 28, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7cbcff, transparent: true, opacity: .07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  zoneBeam.position.y = 2.6; zoneGroup.add(zoneBeam);
  zoneGroup.visible = false;

  // ============================ streamed extras ============================
  const extras = [];
  // the parked transport; slid out so its near side sits right past the zone
  loadBuildModel(new URL('./plane-grey.glb', import.meta.url).href).then((g) => {
    const holder = parkPlane(THREE, g.scene, {
      x: ZONE.x + 10, z: ZONE.z, rotY: -.32,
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
    holder.position.x += (ZONE.x + 2.6) - bb.min.x;
    visual.add(holder); extras.push(holder);
  }).catch((e) => { console.warn('[hall] plane failed', e); });
  ensureQuiet(['br2_prop_tree']).then(() => {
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
    const b1 = new THREE.Mesh(new THREE.PlaneGeometry(15, 5.6), boardMat);
    b1.position.set(front - .62, 13.15, 0); b1.rotation.y = -Math.PI / 2;
    visual.add(b1);
    const b2 = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.1), boardMat);
    b2.position.set(-2, 13.0, -hw + .86); b2.rotation.y = 0;
    visual.add(b2);
  }
  let last = '';
  function drawBoard({ phase = 'loading', progress = null, left = 0, boardLeft = 0, open = false, solo = false } = {}) {
    const pct = progress == null ? null : Math.round(clamp(progress, 0, 1) * 100);
    const key = [phase, pct, left, boardLeft, open, solo].join(':');
    if (key === last) return;
    last = key;
    const launch = phase === 'launch';
    const accent = open ? '#ffd0d6' : '#9df0e2';
    const hot = open ? '#ff5d6d' : '#9df0e2';
    ctx.fillStyle = '#0c1418'; ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#16242b'; ctx.fillRect(0, 0, 1024, 60);
    ctx.fillStyle = hot; ctx.fillRect(0, 0, 6, 60);
    ctx.font = '800 26px system-ui'; ctx.fillStyle = '#eef4f2'; ctx.fillText('IRONHOWL', 26, 41);
    ctx.font = '700 18px system-ui'; ctx.fillStyle = '#9db6ba'; ctx.fillText('INTERNATIONAL  ·  DEPARTURES', 220, 40);
    ctx.fillStyle = hot; ctx.font = '800 19px monospace'; ctx.fillText('GATE 01', 912, 40);
    // left: the live departure state
    const title = open ? 'GO GO GO' : launch ? 'DEPARTING IN' : phase === 'build' ? 'BUILDING MAP' : 'PREPARING MAP';
    ctx.font = '800 26px system-ui'; ctx.fillStyle = open ? '#ffb3bc' : '#bcd2d3'; ctx.fillText(title, 40, 118);
    ctx.fillStyle = open ? '#ff6d7c' : accent;
    if (open) {
      ctx.font = '900 96px monospace'; ctx.fillText('BOARD ' + String(boardLeft).padStart(2, '0'), 32, 226);
    } else {
      ctx.font = launch ? '900 116px monospace' : '900 72px monospace';
      ctx.fillText(launch ? `T-${String(left).padStart(2, '0')}` : pct !== null ? `${pct}%` : 'STANDBY', 34, 232);
    }
    ctx.fillStyle = '#8aa8ae'; ctx.font = '700 19px system-ui';
    ctx.fillText(open ? 'SHUTTERS OPEN · RUN TO THE PLANE · GATE 01' : launch ? 'SHUTTERS SEALED · STAND BY' : solo ? 'SOLO TEST' : 'OFFLINE MATCH', 40, 276);
    // right: departures table
    ctx.strokeStyle = '#28424d'; ctx.lineWidth = 2; ctx.strokeRect(610, 80, 386, 200);
    const rows = [
      ['IH-125', 'SALTBREAK COAST', '01', open ? 'BOARDING' : 'ON TIME'],
      ['IH-207', 'FREEPORT', '02', 'DELAYED'],
      ['IH-310', 'NEW ISLAND', '04', 'BOARDING'],
      ['IH-441', 'FROSTLINE BAY', '06', 'CANCELLED'],
    ];
    ctx.fillStyle = '#7fd8cc'; ctx.font = '700 14px monospace';
    ctx.fillText('FLIGHT', 622, 102); ctx.fillText('DESTINATION', 700, 102); ctx.fillText('GATE', 908, 102); ctx.fillText('STATUS', 950, 102);
    rows.forEach((r, i) => {
      const y = 132 + i * 38;
      if (i === 0 && open) { ctx.fillStyle = 'rgba(255,70,90,.28)'; ctx.fillRect(614, y - 20, 378, 30); }
      ctx.fillStyle = i === 0 ? '#f4f8f7' : '#a9bdbf';
      ctx.font = '700 17px monospace';
      ctx.fillText(r[0], 620, y); ctx.fillText(r[1], 700, y); ctx.fillText(r[2], 910, y);
      ctx.fillStyle = i === 0 && open ? '#ffd0d6' : '#8fc7c0';
      ctx.fillText(r[3], 950, y);
    });
    // bottom progress ticks
    const amount = launch ? (open ? 1 : left / 25) : (pct ?? 0) / 100;
    for (let i = 0; i < 30; i++) { ctx.fillStyle = i < Math.ceil(amount * 30) ? hot : '#1f3540'; ctx.fillRect(40 + i * 31, 316, 26, 10); }
    ctx.fillStyle = '#93b0b6'; ctx.font = '700 17px system-ui'; ctx.fillText('LAST HOWL   /   SALTBREAK COAST', 40, 362);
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
  addSign('CHECK-IN 1-6', 4.6, 1.05, back + .86, 3.0, -14, Math.PI / 2);
  addSign('CHECK-IN 1-6', 4.6, 1.05, back + .86, 3.0, 14, Math.PI / 2);
  addSign('GATE 01', 4.2, 1.05, front - .5, 4.95, 15.2, -Math.PI / 2, { accent: '#ffd479' });
  addSign('BOARDING  >  GATE 01', 5.6, 1.35, front - 6.0, 8.6, 0, -Math.PI / 2, { accent: '#ffd479' });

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
  // every queue frame and already has the normal deployment path behind
  // `timing.done` (ensureWorld + startMatch + transport drop). This module
  // drives the 25 s gate, the GO GO GO shout, the red/blue marker, the HUD
  // counter and the YOU LOST bounce through that contract, and reaches the
  // local queue avatar through main's own hook (window.__entryTest.queue).
  const doc = (typeof document !== 'undefined' && document.createElement) ? document : null;
  const win = (typeof window !== 'undefined') ? window : null;
  let hud = null, hudLab = null, hudBig = null, hudSub = null, hudKey = '';
  let goCue = false, lost = false, lostTimer = 0, lastQ = null;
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
      const cur = win && win.__entryTest && win.__entryTest.queue;
      if (btn && cur) btn.click();   // main's own cancel -> returnToPlay() -> lobby
      setTimeout(() => {
        if (token !== lostTimer) return;
        const t = ensureEl('brHallToast');
        t.textContent = 'YOU LOST · YOU MISSED THE PLANE'; t.classList.add('on');
        setTimeout(() => t.classList.remove('on'), 4600);
      }, 120);
    }, 2300);
  }
  // runtime/bay.js bounces the queue avatar back inside the old 46 m airbase box
  // (p.copy(q.spawn) then q.m.vel.set(0,0,0)). The hall needs the whole airfield,
  // so those two calls are swallowed and the position is clamped by hand below.
  function guardAvatar(q, av) {
    if (!av || !av.m || !av.m.pos) return;
    const sp = av.spawn;
    if (sp && typeof THREE.Vector3 === 'function') {
      const NP = class extends THREE.Vector3 {
        copy(v) { if (v === sp) { this._hallBlocked = true; return this; } return super.copy(v); }
      };
      const np = new NP(av.m.pos.x, av.m.pos.y, av.m.pos.z);
      const NV = class extends THREE.Vector3 {
        set(x, y, z) { if (np._hallBlocked) { np._hallBlocked = false; return this; } return super.set(x, y, z); }
      };
      const nv = new NV(av.m.vel.x, av.m.vel.y, av.m.vel.z);
      if (isFinite(np.x) && isFinite(np.z)) { av.m.pos = np; av.m.vel = nv; }
    }
    // start on the medallion in the middle of the hall, facing the shutter
    if (isFinite(av.m.pos.x) && isFinite(av.m.pos.z)) { av.m.pos.x = spawn.x; av.m.pos.z = spawn.z; }
    if (sp && sp.set) sp.set(spawn.x, isFinite(av.m.pos.y) ? av.m.pos.y : (sp.y || 0), spawn.z);
  }
  function readQueue() {
    const q = (win && win.__entryTest && win.__entryTest.queue) || null;
    if (!q) { if (lastQ) { lastQ = null; hideHud(); } return null; }
    if (q !== lastQ) {
      lastQ = q; goCue = false; lost = false; lostTimer++; hideHud();
      if (q.avatar) { q.__hallGuard = true; guardAvatar(q, q.avatar); }
      return q;
    }
    if (q.avatar && !q.__hallGuard) { q.__hallGuard = true; guardAvatar(q, q.avatar); }
    return q;
  }
  function playGogo() {
    if (!gogo) return;
    try {
      gogo.currentTime = 0; gogo.volume = 1;
      const pr = gogo.play();
      if (pr && pr.catch) pr.catch(() => { console.warn('[hall] go-go-go playback blocked'); });
    } catch (e) { console.warn('[hall] go-go-go', e); }
  }

  // ============================ api ========================================
  function step(elapsed = 0, seconds = LAUNCH_SECONDS, boardSeconds = BOARD_SECONDS) {
    const q = readQueue();
    const t = Math.max(0, elapsed || 0);
    const timing = launchTiming(t, LAUNCH_SECONDS, BOARD_SECONDS);
    const slide = timing.door * (leafZ + doorHalf + 1.2);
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
      const pulse = .5 + .5 * Math.sin(t * 6.2);
      zoneDisc.scale.setScalar(.95 + .06 * pulse);
      zoneRingA.scale.setScalar(.96 + .05 * pulse);
      zoneRingB.scale.setScalar(1.03 + .08 * pulse);
      zoneSpin.rotation.y = t * .55;
      zoneMat.opacity = zt * (.72 + .22 * pulse);
      zoneRingRedMat.opacity = zt * (.72 + .28 * pulse);
      zoneRingBlueMat.opacity = zt * (.7 + .3 * (1 - pulse));
      zoneBeam.material.opacity = zt * (.05 + .04 * pulse);
    }
    showGust(t, timing.door, LAUNCH_SECONDS);
    // ---- queue avatar: airfield clamp, boarding zone, timeout ----
    let done = false;
    const av = q && q.avatar;
    if (av && av.m && av.m.pos) {
      const p = av.m.pos;
      if (!isFinite(p.x) || !isFinite(p.z) || p.y < -9) {
        p.x = spawn.x; p.z = spawn.z;
        if (av.spawn && isFinite(av.spawn.y)) p.y = av.spawn.y;
        if (av.m.vel) av.m.vel.set(0, 0, 0);
      } else if (p.x < -34 || p.x > 100 || Math.abs(p.z) > 59) {
        p.x = clamp(p.x, -34, 100); p.z = clamp(p.z, -59, 59);
        if (av.m.vel) { av.m.vel.x = 0; av.m.vel.z = 0; }
      }
    }
    if (q) {
      if (q.ready && timing.open && !lost && av && av.m && av.m.pos && inZone(av.m.pos.x, av.m.pos.z)) {
        done = true; lost = true; hideHud();
      } else if (q.ready && timing.phase === 'timeout' && !lost) {
        lost = true; hideHud(); triggerLost();
      } else if (!lost) {
        if (!q.ready) {
          setHud(q.preparing ? 'BUILDING MAP' : 'PREPARING MAP',
            q.progress == null ? '...' : Math.round(clamp(q.progress, 0, 1) * 100) + '%',
            'IRONHOWL INTERNATIONAL · DEPARTURES', '');
        } else if (timing.phase === 'wait') {
          setHud('DEPARTURE IN', String(timing.left), 'IRONHOWL INTERNATIONAL · DEPARTURES', timing.left <= 5 ? 'warn' : '');
        } else if (timing.phase === 'board') {
          setHud('GO GO GO', String(timing.boardLeft), 'BOARD THE PLANE · GATE 01', 'go');
        }
      }
      if (q.ready && timing.open && !goCue) { goCue = true; playGogo(); }
    } else hideHud();
    const left = timing.phase === 'wait' ? timing.left : timing.phase === 'board' ? timing.boardLeft : 0;
    return { left, door: timing.door, open: timing.open, boardLeft: timing.boardLeft, phase: timing.phase, done, cinematic: false };
  }
  function inZone(x, z) {
    if (x === undefined || z === undefined) return false;
    return Math.hypot(x - ZONE.x, z - ZONE.z) <= ZONE.r;
  }
  function frameDoor(camera) {
    // stand in the shutter mouth looking out at the parked plane
    camera.position.set(front - 6.5, 1.95, 0);
    camera.lookAt(front + 34, 4.4, 1);
  }
  function dispose() {
    for (const t of [texture, muralTex, bannerTex, emblemTex, wordTex, stepsTex, zoneTex]) t.dispose();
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
  return { visual, collision, show: drawBoard, step, frameDoor, dispose, applyTextures, inZone, launchTiming, zone: ZONE, hall: HALL };
}
