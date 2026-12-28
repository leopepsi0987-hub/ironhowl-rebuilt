import * as THREE from 'three';
import { A, ensureQuiet, loadBuildModel } from './assets.js';
import { parkPlane } from './livery.js';

// IRONHOWL airbase waiting room: an indoor military transport bay with the
// departure plane parked right outside the big door. Same public surface as the
// old launch bay, so main.js does not change:
// visual / collision / show / step / frameDoor / dispose / applyTextures.
//
// +X is the departure axis (the door end), the same as every earlier bay, so the
// queue avatar, the door cinematic and the camera framing keep working.
//
// Phone cost: static geometry is merged per material into a handful of draw
// calls and every surface is a MeshBasicMaterial (no dynamic lights). The only
// per-frame work is the two door leaves, the lamp and the door gust.

export const LAUNCH_SECONDS = 10;
const clamp = THREE.MathUtils.clamp;
export function launchTiming(elapsed, seconds = LAUNCH_SECONDS) {
  const t = clamp(elapsed, 0, seconds), doorAt = seconds - 5;
  const opening = clamp((t - doorAt) / 1.15, 0, 1);
  return { left: Math.ceil(seconds - t), door: opening * opening * (3 - 2 * opening), cinematic: t >= doorAt, done: t === seconds };
}

export const HALL = Object.freeze({
  back: -22, front: 28, halfWidth: 24, ceiling: 15,
  doorTop: 11.4, doorHalf: 11, leafZ: 5.5,
});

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
  // the room itself is unlit (basic materials); the streamed models are not, so
  // they get their own sky light or they read as black cut-outs
  const sky = new THREE.HemisphereLight(0xe8f0f6, 0x7a7f74, 1.25); sky.position.set(0, 30, 0);
  const sun = new THREE.DirectionalLight(0xfff4e2, 1.0); sun.position.set(60, 80, 40);
  const fill = new THREE.AmbientLight(0xffffff, 0.35);
  visual.add(sky, sun, fill);
  const collision = new THREE.Group();
  const { back, front, halfWidth: hw, ceiling, doorTop, doorHalf, leafZ } = HALL;
  const midX = (front + back) / 2, floorW = front - back, floorD = hw * 2;

  const basic = (color) => new THREE.MeshBasicMaterial({ color });
  // Bay palette: salt concrete, warm off-white corrugation, deep blue-grey
  // steelwork, dark glass, cyan showcase light, safety amber. No green, no
  // brick, no sterile white.
  const emblemTex = new THREE.TextureLoader().load(TEX('art.webp'));
  emblemTex.colorSpace = THREE.SRGBColorSpace; emblemTex.anisotropy = 8;
  const wordTex = new THREE.TextureLoader().load(TEX('word.webp'));
  wordTex.colorSpace = THREE.SRGBColorSpace; wordTex.anisotropy = 8;
  const colors = {
    floor: basic(0x74828e), apron: basic(0x74797c), inlay: basic(0xdcdcd6),
    steel: basic(0x8d959b), panel: basic(0xc9cdce), deep: basic(0x3a444c),
    dark: basic(0x3d454b), glass: basic(0xa9c9db), trim: basic(0xe4e1da),
    field: basic(0x767a5f), apronWide: basic(0x9a9fa1), dirt: basic(0x7c7259),
    amber: basic(0xd9a13a), light: basic(0xf4ead4), crate: basic(0x7a5c33),
    crateTop: basic(0x5e4626), bag: basic(0x7c2f2b), chain: basic(0x6b7278),
    cyan: basic(0x1f8b84), ring: basic(0x252b30), rock: basic(0x7d858c),
  };
  const tiled = {
    floor: ['concrete', 6, 6], apron: ['concrete', 6, 6], steel: ['bay-steel', 4, 2],
    panel: ['concrete', 3.6, 3.6], deep: ['concrete', 3, 3], dark: ['concrete', 3, 3],
    dirt: ['concrete', 3, 3],
  };
  function applyTextures() {
    for (const [label, [key]] of Object.entries(tiled)) {
      const t = A.data['arena_tex_' + key];
      if (!t || colors[label].map === t) continue;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
      colors[label].map = t; colors[label].needsUpdate = true;
    }
  }

  const buckets = new Map();
  const bucket = (label) => { if (!buckets.has(label)) buckets.set(label, []); return buckets.get(label); };
  const _m = new THREE.Matrix4(), _e = new THREE.Euler();
  function addBox(label, w, h, d, x, y, z, { tile = null, tileV = null, rotY = 0, rotX = 0 } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile) {
      const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
        const i = 4 * f + v;
        uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / (tileV ?? tile));
      }
    }
    _e.set(rotX, rotY, 0);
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
  const addPlane = (label, w, h, x, y, z, rotY = 0, rotX = 0) => {
    const g = new THREE.PlaneGeometry(w, h);
    _e.set(rotX, rotY, 0);
    _m.makeRotationFromEuler(_e); _m.setPosition(x, y, z);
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
  addBox('floor', floorW, .4, floorD, midX, -.2, 0, { tile: 5, tileV: 5 });
  col(floorW, .4, floorD, midX, -.2, 0);
  // the ground the base stands on: large enough that its edge is never in view
  addBox('field', 1100, .2, 1100, front + 180, -.12, 0);
  addBox('apronWide', 150, .18, 96, front + 66, -.07, 0, { tile: 12 });
  // dirt and gravel patches breaking up the apron edge
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = 52 + (i % 5) * 13;
    addBox('dirt', 9 + (i % 4) * 5, .06, 7 + (i % 3) * 6, front + 30 + Math.cos(a) * r, .01, Math.sin(a) * r * 1.6);
  }
  // perimeter fence out at the edge of the apron
  for (let z = -70; z <= 70; z += 6) {
    addBox('chain', .12, 1.9, .12, front + 128, .95, z);
    addBox('chain', .1, 1.7, .1, front + 132, .85, z + 3);
  }
  for (let z = -70; z < 70; z += 6) addBox('chain', .05, .05, 6, front + 128, 1.75, z + 3);
  // scattered boulders so the field is not a flat sheet
  for (let i = 0; i < 16; i++) {
    const a = i * 1.9, r = 70 + (i % 6) * 18;
    addBox('rock', 2 + (i % 3), 1.2 + (i % 2) * .8, 2.4 + (i % 4), front + 40 + Math.cos(a) * r, .5, Math.sin(a) * r * 1.4, { rotY: i });
  }
  // apron running out of the door toward the parked plane
  addBox('apron', 56, .3, 34, front + 28, -.15, 0, { tile: 6 });
  for (const z of [-12.5, 12.5]) addBox('inlay', 54, .02, .4, front + 27, .012, z);
  // hazard chevrons at the bay mouth
  for (let i = 0; i < 11; i++) {
    addBox('amber', .9, .02, 1.5, front - 1.2, .014, -10 + i * 2, { rotY: .5 });
  }
  addBox('amber', .3, .02, 21.6, front - 2.6, .014, 0);
  addBox('amber', .3, .02, 21.6, back + 2.2, .014, 0);
  // guide lines from the standing plates to the door
  for (const z of [-6.4, -2.2, 2.2, 6.4]) addBox('inlay', 24, .012, .18, 12, .012, z);
  // 30 standing plates: six rows of five, so a full queue has a place to stand
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k < 6; k++) {
      const x = 1.5 + row * 4.6, z = -12.5 + k * 5;
      addPlane('trim', 1.6, 1.6, x, .016, z, 0, -Math.PI / 2);
      addPlane('steel', 1.34, 1.34, x, .018, z, 0, -Math.PI / 2);
      addPlane('inlay', 1.14, 1.14, x, .02, z, 0, -Math.PI / 2);
    }
  }
  // rubber mats inside the bay mouth
  for (const z of [-5.4, 5.4]) addBox('dark', 3.4, .02, 7.2, front - 4.6, .022, z);

  // ============================ walls ======================================
  const wallZ = hw - .3;
  for (const side of [-1, 1]) {
    const z = side * wallZ;
    // corrugated dado up to the window band
    addBox('panel', floorW, 4.6, .5, midX, 2.3, z, { tile: 2.2 });
    // window band: sky shows through, steel mullions between the panes
    addBox('glass', floorW - 1.2, 4.2, .18, midX, 6.9, z);
    for (let x = back + 3; x <= front - 2; x += 4) addBox('steel', .22, 4.4, .34, x, 6.9, z);
    addBox('steel', floorW, .3, .42, midX, 4.75, z);
    addBox('steel', floorW, .3, .42, midX, 9.1, z);
    // upper corrugated band to the roof
    addBox('panel', floorW, 5.9, .5, midX, 12.05, z, { tile: 2.2 });
    // horizontal cladding ribs
    for (let y = .9; y < 4.5; y += 1.1) addBox('steel', floorW - .8, .1, .12, midX, y, z - side * .28);
    for (let y = 9.5; y < 14.8; y += 1.1) addBox('steel', floorW - .8, .1, .12, midX, y, z - side * .28);
    // structural columns on the inside face
    for (let x = back + 2; x <= front - 1; x += 6) {
      addBox('steel', .55, ceiling, .9, x, ceiling / 2, z - side * .5, { tile: 2 });
      col(.55, ceiling, .9, x, ceiling / 2, z - side * .5);
      addBox('deep', .9, .35, 1.4, x, ceiling - .2, z - side * .8);
    }
    // wall banners carrying the same wolf art as the plane
    addPlane('banner', 26, 2.9, midX + 2, 5.4, z - side * .78, side > 0 ? Math.PI : 0);
    addPlane('banner', 12, 1.35, back + 12, 3.1, z - side * .78, side > 0 ? Math.PI : 0);
    // service pipes along the dado
    for (const [py, pr] of [[1.1, .12], [1.55, .08]]) addCyl('chain', pr, floorW - 3, midX, py, z - side * .55, 'x', 8);
  }
  // back wall: dark steel so the wolf art is the bright thing in the room
  addBox('deep', .6, ceiling, floorD, back, ceiling / 2, 0, { tile: 3 });
  col(.6, ceiling, floorD, back, ceiling / 2, 0);
  addBox('dark', .25, ceiling, floorD, back + .45, ceiling / 2, 0);
  // structural ribs on the back wall
  for (let z = -hw + 3; z <= hw - 3; z += 5) addBox('steel', .5, ceiling, .35, back + .55, ceiling / 2, z);
  // the mural itself
  const muralTex = new THREE.TextureLoader().load(TEX('wall-wolf.webp'));
  muralTex.colorSpace = THREE.SRGBColorSpace; muralTex.anisotropy = 8;
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(20, 13.3),
    new THREE.MeshBasicMaterial({ map: muralTex, transparent: true, opacity: .97 }));
  mural.position.set(back + .72, 8.1, 0); mural.rotation.y = Math.PI / 2;
  visual.add(mural);
  // bay name stencilled over the door
  const bannerTex = new THREE.TextureLoader().load(TEX('wall-banner.webp'));
  bannerTex.colorSpace = THREE.SRGBColorSpace; bannerTex.anisotropy = 8;
  const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, opacity: .95 });
  colors.banner = bannerMat;

  // ============================ roof =======================================
  addBox('panel', floorW, .5, floorD, midX, ceiling + .25, 0, { tile: 4 });
  // portal frames with a truss between the chords
  for (let x = back + 4; x <= front - 2; x += 6) {
    for (const s of [-1, 1]) {
      addBox('deep', .45, ceiling - .4, .45, x, (ceiling - .4) / 2, s * (hw - .8));
    }
    addBox('steel', .4, .55, floorD - 1.2, x, ceiling - .55, 0, { tile: 3 });
    addBox('steel', .3, .4, floorD - 1.2, x, 11.4, 0, { tile: 3 });
    for (let z = -(hw - 2); z < hw - 2; z += 3) {
      addBarYZ('deep', x, 11.6, z, ceiling - .85, z + 1.5, .11);
      addBarYZ('deep', x, ceiling - .85, z + 1.5, 11.6, z + 3, .11);
    }
  }
  // purlins
  for (const z of [-20, -14, -8, -2, 4, 10, 16, 22]) addBox('deep', floorW - 2, .3, .3, midX, ceiling - .2, z);
  // strip lights down the bay, warm
  for (const z of [-16, -8, 0, 8, 16]) addBox('light', floorW - 8, .16, .7, midX, ceiling - 1.1, z);
  for (const x of [back + 6, back + 18, back + 30, back + 40]) addBox('light', .7, .16, floorD - 8, x, ceiling - 1.1, 0);

  // ============================ door end ===================================
  // header over the opening and the track the leaves run on
  addBox('panel', .7, ceiling - doorTop, floorD, front, doorTop + (ceiling - doorTop) / 2, 0, { tile: 3 });
  col(.7, ceiling - doorTop, floorD, front, doorTop + (ceiling - doorTop) / 2, 0);
  addBox('steel', .9, .5, floorD, front + .5, doorTop - .25, 0);
  addBox('steel', .35, .3, floorD, front + .5, doorTop - .75, 0);
  for (const s of [-1, 1]) {
    addBox('steel', .9, doorTop, 1.2, front, doorTop / 2, s * (doorHalf + .6));
    col(.9, doorTop, 1.2, front, doorTop / 2, s * (doorHalf + .6));
    addBox('amber', .95, .18, 1.25, front, doorTop - .2, s * (doorHalf + .6));
    // filler wall between the door jamb and the side wall
    const fw = hw - doorHalf - 1.2;
    addBox('panel', .7, doorTop, fw, front, doorTop / 2, s * (doorHalf + 1.2 + fw / 2), { tile: 2.2 });
    col(.7, doorTop, fw, front, doorTop / 2, s * (doorHalf + 1.2 + fw / 2));
  }
  // leaves: two steel shutters, each half the opening, built as one merged mesh
  const leafMeshes = [];
  for (const s of [-1, 1]) {
    const parts = [];
    const put = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      _m.makeTranslation(x, y, z); mergeInto(parts, g, _m);
    };
    put(.3, doorTop, doorHalf + .1, 0, doorTop / 2, 0);
    for (let i = 0; i < 9; i++) put(.42, .22, doorHalf + .1, 0, .8 + i * 1.24, 0);
    for (const zz of [-doorHalf / 2 + .5, 0, doorHalf / 2 - .5]) put(.5, doorTop - .4, .3, 0, doorTop / 2, zz);
    for (let i = 0; i < 3; i++) put(.36, 1.5, 2.4, 0, doorTop - 2.6, -doorHalf / 2 + 1.9 + i * 3.2);
    const mesh = new THREE.Mesh(mergedGeometry(parts), colors.steel);
    mesh.name = 'Bay door ' + (s > 0 ? 'south' : 'north');
    mesh.position.set(front + .55, 0, s * leafZ);
    visual.add(mesh); leafMeshes.push(mesh);
    // the wolf sits across the pair of leaves, so it only reads whole when shut
    const halfTex = (t, right) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(.5, 1); c.offset.set(right ? .5 : 0, 0); return c; };
    const right = s > 0;
    const leafArt = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.4),
      new THREE.MeshBasicMaterial({ map: halfTex(emblemTex, right), transparent: true, alphaTest: .06, opacity: .96, side: THREE.DoubleSide }));
    leafArt.position.set(-.22, 7.1, right ? -4.4 : 4.4); leafArt.rotation.y = -Math.PI / 2; mesh.add(leafArt);

  }
  // door track housing
  addBox('deep', 1.6, .5, floorD, front + .6, doorTop + .1, 0);
  // one whole wordmark at eye level on the door, hidden once the door starts to open
  const doorWord = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9),
    new THREE.MeshBasicMaterial({ map: wordTex, transparent: true, alphaTest: .06, opacity: .97, side: THREE.DoubleSide }));
  doorWord.position.set(front + .1, 3.4, 0); doorWord.rotation.y = -Math.PI / 2;
  visual.add(doorWord);
  // the wordmark, one piece, on the header over the door
  const headerWord = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.4),
    new THREE.MeshBasicMaterial({ map: wordTex, transparent: true, alphaTest: .06, opacity: .97, side: THREE.DoubleSide }));
  headerWord.position.set(front - .38, 13.1, 0); headerWord.rotation.y = -Math.PI / 2;
  visual.add(headerWord);
  // status lamp over the opening
  const statusLamp = new THREE.Mesh(new THREE.BoxGeometry(.7, .3, 2.6), colors.amber);
  statusLamp.position.set(front - .5, doorTop - 1.1, 0);
  visual.add(statusLamp);

  // ============================ showcase ring ==============================
  // flush with the floor so the queue avatar can stand on it: the light and the
  // emblem do the work, there is no step to trip on.
  const RING = { x: 6, z: 0 };
  const ringGroup = new THREE.Group();
  ringGroup.position.set(RING.x, 0, RING.z);
  visual.add(ringGroup);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.6, 56), colors.ring);
  disc.rotation.x = -Math.PI / 2; disc.position.y = .028; ringGroup.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.42, 4.58, 72), colors.cyan);
  ring.rotation.x = -Math.PI / 2; ring.position.y = .034; ringGroup.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(4.06, 4.13, 72), colors.cyan);
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = .034; ringGroup.add(ring2);
  const emblem = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 4.9),
    new THREE.MeshBasicMaterial({ map: emblemTex, transparent: true, alphaTest: .06, opacity: .95 }));
  emblem.rotation.x = -Math.PI / 2; emblem.position.y = .036; ringGroup.add(emblem);
  // light column: a soft open cone so the ring reads as lit from the roof
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.5, 11, 28, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xe8fbf7, transparent: true, opacity: .045, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 5.6; ringGroup.add(beam);
  const beamTop = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .5, 16), colors.light);
  beamTop.position.y = 11.2; ringGroup.add(beamTop);

  // ============================ props ======================================
  // crates: stackable, with real collision so players can jump on them
  const crateAt = (x, z, y, s = 1.5, ry = 0) => {
    addBox('crate', s, s, s, x, y + s / 2, z, { rotY: ry });
    addBox('crateTop', s + .04, .08, s + .04, x, y + s - .02, z, { rotY: ry });
    for (const o of [-s / 2 + .07, s / 2 - .07]) {
      addBox('steel', s + .06, .1, .1, x, y + s * .5, z + o, { rotY: ry });
      addBox('steel', .1, .1, s + .06, x + o, y + s * .5, z, { rotY: ry });
    }
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
      addBox('crateTop', .12, s, .12, x + cx * (s / 2 - .06), y + s / 2, z + cz * (s / 2 - .06), { rotY: ry });
    }
    col(s, s, s, x, y + s / 2, z);
  };
  const stacks = [
    [-14, -17, 2], [-14, -15.2, 1], [-12.2, -17, 1], [-12.2, -15.2, 2],
    [-16, 16, 1], [-14.2, 16, 2], [-16, 18, 2],
    [16, -17, 2], [17.8, -17, 1], [16, -15.2, 1],
    [20, 16, 2], [18.2, 16, 1], [20, 17.8, 1],
    [0, -18.5, 1], [1.8, -18.5, 2], [-1.8, -18.5, 2],
  ];
  for (const [x, z, n] of stacks) {
    for (let i = 0; i < n; i++) crateAt(x, z, i * 1.5, 1.5, (i % 2) * .06);
  }
  // a low step of crates near the ring, easy to hop onto
  crateAt(11.5, 4.4, 0, 1.2); crateAt(11.5, 5.7, 0, 1.2); crateAt(11.5, 5.05, 1.2, 1.1);
  crateAt(3.2, -8.6, 0, 1.3); crateAt(3.2, -7.2, 0, 1.3); crateAt(3.2, -7.9, 1.3, 1.2);
  crateAt(-6.5, 9.4, 0, 1.4); crateAt(-5.0, 9.4, 0, 1.4);
  // bags within reach of the queue
  for (const [bx, bz] of [[7.5, -9.2], [9.6, 10.4]]) {
    addCyl('chain', .045, 2.2, bx, 10.3, bz, 'y', 6);
    addCyl('bag', .46, 1.75, bx, 8.2, bz, 'y', 14);
    addCyl('chain', .2, .3, bx, 9.2, bz, 'y', 10);
    addCyl('chain', .2, .3, bx, 7.2, bz, 'y', 10);
    addCyl('steel', .5, .12, bx, 11.4, bz, 'y', 12);
    col(.9, 3, .9, bx, 9, bz);
  }
  // punching bags hanging from the roof truss
  for (const [bx, bz] of [[14.5, -7.5], [16.2, -9.4], [12.8, 8.6]]) {
    addCyl('chain', .045, 2.4, bx, 10.2, bz, 'y', 6);
    addCyl('bag', .46, 1.75, bx, 8.1, bz, 'y', 14);
    addCyl('chain', .2, .3, bx, 9.1, bz, 'y', 10);
    addCyl('chain', .2, .3, bx, 7.1, bz, 'y', 10);
    addCyl('steel', .5, .12, bx, 11.4, bz, 'y', 12);
    col(.9, 3, .9, bx, 9, bz);
  }
  // a few loose ammo crates and a tool trolley by the wall
  addBox('deep', 1.1, .55, .7, 22.5, .28, -19, { tile: 1.2 });
  addBox('steel', 1.1, .06, .7, 22.5, .58, -19);
  col(1.1, .6, .7, 22.5, .3, -19);

  // ============================ outside ====================================
  // ridge line ringing the base so the ground never just ends
  {
    const seg = 240, rings = 12, R0 = 130, R1 = 300;
    const pos = [], colr = [], idx = [];
    const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, rad = R0 + (R1 - R0) * t;
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2;
        const n = Math.sin(a * 3.1 + 1.7) * .5 + Math.sin(a * 7.3) * .28 + Math.sin(a * 13.7 + 2.1) * .16;
        const peak = (60 + n * 46 + rnd(i, r) * 10) * Math.pow(t, .55);
        pos.push(Math.cos(a) * rad, peak - 14, Math.sin(a) * rad + 60);
        const snow = clamp((peak - 52) / 40, 0, 1);
        const near = 1 - t;
        const c = new THREE.Color().setRGB(
          .40 + .16 * near + snow * .3, .44 + .15 * near + snow * .3, .47 + .14 * near + snow * .32);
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
    ridge.name = 'Ridge line';
    visual.add(ridge);
  }

  // ============================ merge ======================================
  const merged = [];
  for (const [label, list] of buckets) {
    if (!list.length || !colors[label]) continue;
    const mesh = new THREE.Mesh(mergedGeometry(list), colors[label]);
    mesh.name = 'Bay ' + label;
    visual.add(mesh); merged.push(mesh);
  }
  const colliderMat = basic(0x000000);
  for (const [w, h, d, x, y, z] of colliders) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), colliderMat);
    m.position.set(x, y, z); collision.add(m);
  }

  // ============================ streamed extras ============================
  // The plane players will board, parked right outside the door with the wolf on
  // it, and his own trees around the apron. Both stream in quietly after the
  // room is already on screen, so the queue never waits on them.
  const extras = [];
  let parkedPlane = null;
  loadBuildModel(new URL('./plane-grey.glb', import.meta.url).href).then((g) => {
    const holder = parkPlane(THREE, g.scene, {
      x: front + 20, z: 0, rotY: -.32,
      side: { w: 4.4, h: 4.4, z: 6.0, y: 3.55 }, w2: { w: 6.6, z: 5.6, y: 2.15 },
      texBase: new URL('./tex/', import.meta.url).href,
    });
    holder.name = 'Parked transport';
    // the model ships a very dark basecolor; lift it to the light grey he approved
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
    visual.add(holder); parkedPlane = holder; extras.push(holder);
  }).catch((e) => { console.warn('[bay] plane failed', e); });
  ensureQuiet(['br2_prop_tree']).then(() => {
    const tree = A.gltf.br2_prop_tree?.scene;
    if (!tree) return;
    for (let i = 0; i < 22; i++) {
      const t = tree.clone(true);
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      const tx = front + 30 + row * 11 + (i % 3) * 4, tz = side * (46 + (row % 3) * 12 + (i % 4) * 5);
      const tz2 = tz;
      t.position.set(tx, 0, tz2);
      t.rotation.y = i * .9; t.scale.setScalar(.9 + (i % 3) * .1);
      visual.add(t); extras.push(t);
    }
  }).catch(() => {});

  // ============================ status board ===============================
  const board = document.createElement('canvas'); board.width = 1024; board.height = 384;
  const ctx = board.getContext('2d');
  const texture = new THREE.CanvasTexture(board);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const boardMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.4), boardMat);
    b.position.set(18, 6.4, s * (hw - .85)); b.rotation.y = s > 0 ? Math.PI : 0;
    visual.add(b);
  }
  let last = '';
  function drawBoard({ phase = 'loading', progress = null, left = 0, solo = false } = {}) {
    const pct = progress == null ? null : Math.round(clamp(progress, 0, 1) * 100);
    const key = [phase, pct, left, solo].join(':');
    if (key === last) return;
    last = key;
    const launch = phase === 'launch', opening = launch && left <= 5;
    const accent = opening ? '#ffcf8a' : '#9df0e2';
    ctx.fillStyle = '#0d1418'; ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#16232a'; ctx.fillRect(0, 0, 1024, 64);
    ctx.fillStyle = accent; ctx.fillRect(0, 0, 6, 64);
    ctx.font = '800 26px system-ui'; ctx.fillStyle = '#eef4f2'; ctx.fillText('IRONHOWL', 28, 43);
    ctx.font = '700 18px system-ui'; ctx.fillStyle = '#9db6ba'; ctx.fillText('AIRBASE  ·  DEPARTURES', 232, 42);
    ctx.fillStyle = accent; ctx.font = '800 18px monospace'; ctx.fillText('BAY 01', 920, 42);
    const title = opening ? 'STAND CLEAR' : launch ? 'DEPARTING' : phase === 'build' ? 'BUILDING MAP' : 'PREPARING MAP';
    ctx.font = '800 26px system-ui'; ctx.fillStyle = '#bcd2d3'; ctx.fillText(title, 40, 122);
    ctx.font = launch ? '900 116px monospace' : '900 76px monospace'; ctx.fillStyle = accent;
    ctx.fillText(launch ? `T-${String(left).padStart(2, '0')}` : pct !== null ? `${pct}%` : 'STANDBY', 34, 240);
    ctx.fillStyle = '#8aa8ae'; ctx.font = '700 20px system-ui';
    ctx.fillText(opening ? 'BAY DOOR OPENING' : launch ? 'SECONDS TO TRANSFER' : solo ? 'SOLO TEST' : 'OFFLINE MATCH', 40, 278);
    ctx.strokeStyle = '#28424d'; ctx.lineWidth = 2; ctx.strokeRect(690, 96, 300, 190);
    ctx.strokeStyle = accent; ctx.strokeRect(736, 112, 208, 116);
    ctx.fillStyle = accent; ctx.globalAlpha = .28;
    const leaf = opening ? 26 : 96;
    ctx.fillRect(738, 114, leaf, 112); ctx.fillRect(942 - leaf, 114, leaf, 112); ctx.globalAlpha = 1;
    ctx.font = '800 17px monospace'; ctx.fillStyle = accent;
    ctx.fillText(opening ? 'BAY OPEN' : 'BAY SEALED', 782, 258);
    const amount = launch ? left / 10 : (pct ?? 0) / 100;
    for (let i = 0; i < 30; i++) { ctx.fillStyle = i < Math.ceil(amount * 30) ? accent : '#1f3540'; ctx.fillRect(40 + i * 31, 312, 26, 10); }
    ctx.fillStyle = '#93b0b6'; ctx.font = '700 17px system-ui'; ctx.fillText('LAST HOWL   /   SALTBREAK COAST', 40, 360);
    texture.needsUpdate = true;
  }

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
  const gust = new THREE.Mesh(gustGeo, gustMat); gust.name = 'Bay door gust';
  gust.frustumCulled = false; gust.visible = false; visual.add(gust);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const rnd = (i, k) => { const v = Math.sin(i * 91.7 + k * 43.1) * 21874.13; return v - Math.floor(v); };
  const streaks = Array.from({ length: streakCount }, (_, i) => ({
    y: .5 + rnd(i, 1) * 5.4, z: (rnd(i, 2) - .5) * 19, phase: rnd(i, 3),
    len: .7 + rnd(i, 4) * 1.2, rate: .8 + rnd(i, 5) * .5, phaseY: rnd(i, 6) * 6.28,
  }));
  function showGust(elapsed, open) {
    const t = elapsed - 5;
    const pulse = clamp((t - .15) / .5, 0, 1) * (1 - .85 * clamp((t - 1.5) / 2.6, 0, 1));
    gust.visible = open > .07 && elapsed < 9.6 && !reduceMotion.matches;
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

  // ============================ api ========================================
  function step(elapsed = 0, seconds = LAUNCH_SECONDS) {
    const timing = launchTiming(elapsed, seconds);
    const slide = timing.door * (leafZ + .4);
    leafMeshes[0].position.z = -leafZ - slide;
    leafMeshes[1].position.z = leafZ + slide;
    statusLamp.material = timing.door > .05 ? colors.cyan : colors.amber;
    doorWord.visible = timing.door < .02;
    ring.material = colors.cyan;
    showGust(elapsed, timing.door);
    return timing;
  }
  function frameDoor(camera) {
    // stand in the bay mouth looking out at the parked plane
    camera.position.set(front - 6.5, 1.95, 0);
    camera.lookAt(front + 34, 4.4, 1);
  }
  function dispose() {
    for (const t of [texture, muralTex, bannerTex, emblemTex, wordTex]) t.dispose();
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
  return { visual, collision, show: drawBoard, step, frameDoor, dispose, applyTextures };
}
