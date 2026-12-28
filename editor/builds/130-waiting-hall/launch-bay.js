import * as THREE from 'three';
import { A } from './assets.js';

// Saltbreak waiting hall: a modern coastal works terminal built for a 30-player
// queue. Same public surface as the old launch bay, so main.js does not change:
// visual / collision / show / step / frameDoor / dispose / applyTextures.
//
// Phone cost rules: every surface is a MeshBasicMaterial (no dynamic lights), all
// static geometry is merged per material, and the detail comes from real panel
// relief, trims, fittings and texture tiling rather than from extra shading work.

export const LAUNCH_SECONDS = 10;
const clamp = THREE.MathUtils.clamp;
export function launchTiming(elapsed, seconds = LAUNCH_SECONDS) {
  const t = clamp(elapsed, 0, seconds), doorAt = seconds - 5;
  const opening = clamp((t - doorAt) / 1.15, 0, 1);
  return { left: Math.ceil(seconds - t), door: opening * opening * (3 - 2 * opening), cinematic: t >= doorAt, done: t === seconds };
}

// +X is the departure axis, the same as the old bay, so the queue avatar, the
// door cinematic and the camera framing keep working.
export const HALL = Object.freeze({
  back: -2, front: 34, halfWidth: 17, ceiling: 9.4,
  doorX: 34, doorTop: 6.6, boardX: 29.2, boardY: 5.4,
});

// --- tiny geometry merge: one draw call per material -------------------------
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
  const collision = new THREE.Group();
  const { back, front, halfWidth: hw, ceiling, doorTop } = HALL;
  const midX = (front + back) / 2, floorW = front - back, floorD = hw * 2;

  const basic = (color) => new THREE.MeshBasicMaterial({ color });
  // Coastal works palette: pale salt concrete, brushed steel, deep blue-grey
  // steelwork, dark glass, salt-white trim, safety orange, cool white light.
  const colors = {
    floor: basic(0xb4b8ba), apron: basic(0x6b7175), inlay: basic(0xdde2e0),
    steel: basic(0x9aa1a7), panel: basic(0x9aa0a0), deep: basic(0x3c454b),
    base: basic(0x222a30), glass: basic(0x1d3a45), trim: basic(0xdfe3e1),
    orange: basic(0xd98a2e), light: basic(0xc6f4ec), deck: basic(0x6f777c),
    rubber: basic(0x1c2023), duct: basic(0x8a9196), white: basic(0xe8ecea),
    shutter: basic(0x7d868d), lamp: basic(0x9fe8d8),
  };
  const tiled = {
    floor: ['bay-floor', 5, 5], apron: ['concrete', 4, 4], steel: ['bay-steel', 4, 2],
    panel: ['concrete', 2.4, 2.4], deep: ['concrete', 3, 3], base: ['concrete', 3, 3],
    deck: ['concrete', 4, 4], duct: ['bay-steel', 2, 2], 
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
  function addCyl(label, r, len, x, y, z, axis = 'x', seg = 10) {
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
  const colliders = [];
  const col = (w, h, d, x, y, z) => { colliders.push([w, h, d, x, y, z]); };

  // ============================ floor ======================================
  addBox('floor', floorW, .4, floorD, midX, -.2, 0, { tile: 5, tileV: 5 });
  col(floorW, .4, floorD, midX, -.2, 0);
  // working apron in front of the doors, with a kerb line
  addBox('apron', 8, .03, floorD - 2, front - 4.6, .014, 0, { tile: 4 });
  addBox('trim', 8, .05, .22, front - 4.6, .03, -(hw - 1.6));
  addBox('trim', 8, .05, .22, front - 4.6, .03, hw - 1.6);
  // drainage grates across the apron
  for (const z of [-8.4, -2.8, 2.8, 8.4]) {
    addBox('deep', 5.4, .04, .5, 29.4, .028, z);
    for (let i = 0; i < 11; i++) addBox('rubber', .06, .05, .42, 27.1 + i * .46, .034, z);
  }
  // salt-white inlay ring and the room's big works marking
  for (const z of [-11.6, 11.6]) addBox('inlay', 30, .016, .5, 14, .012, z);
  for (const x of [-0.6, 28.6]) addBox('inlay', .5, .016, 23.7, x, .012, 0);
  addBox('inlay', 12, .016, .34, 14, .012, -11.6);
  // guide lines and lane markings toward the bay mouth
  for (const z of [-6.2, -2.1, 2.1, 6.2]) addBox('orange', 23, .012, .16, 12.5, .014, z);
  for (const z of [-13.4, 13.4]) addBox('orange', 30, .012, .18, 14, .014, z);
  // 30 standing plates: six rows of five, so a full queue has a place to stand
  for (let row = 0; row < 6; row++) {
    for (let k = 0; k < 5; k++) {
      const x = 4.5 + row * 3.4, z = -10 + k * 5;
      addPlane('trim', 1.5, 1.5, x, .016, z, 0, -Math.PI / 2);
      addPlane('deep', 1.24, 1.24, x, .018, z, 0, -Math.PI / 2);
      addPlane('apron', 1.06, 1.06, x, .02, z, 0, -Math.PI / 2);
    }
  }
  // rubber entry mats inside the bay mouth
  for (const z of [-5.2, 5.2]) addBox('rubber', 3.2, .02, 6.4, 31.6, .022, z);

  // ============================ side walls ================================
  for (const side of [-1, 1]) {
    const zw = side * (hw - .25);
    // plinth, kick rail
    addBox('base', floorW, .9, .6, midX, .45, zw, { tile: 3 });
    addBox('trim', floorW, .07, .68, midX, .93, side * (hw - .3));
    for (let x = back + 1; x < front - 1; x += 2.4) addBox('orange', .9, .16, .06, x + .6, .78, side * (hw - .58));
    // lower panel band with vertical joints and a rail on top
    addBox('panel', floorW, 1.5, .44, midX, 1.75, zw, { tile: 2.4, tileV: 2.4 });
    for (let x = back + 1.2; x < front; x += 2.4) addBox('deep', .09, 1.5, .1, x, 1.75, side * (hw - .5));
    addBox('steel', floorW, .16, .56, midX, 2.56, side * (hw - .28));
    // mid steel band with stud rows at panel corners
    addBox('steel', floorW, 2.6, .44, midX, 3.94, zw, { tile: 4, tileV: 2 });
    for (let x = back + 2; x < front; x += 4) {
      addBox('deep', .12, 2.6, .1, x, 3.94, side * (hw - .5));
      for (const y of [2.72, 5.16]) {
        addBox('trim', .2, .06, .16, x - .5, y, side * (hw - .52));
        addBox('trim', .2, .06, .16, x + .5, y, side * (hw - .52));
      }
    }
    // handrail on brackets along the walkway
    addCyl('trim', .055, floorW - 4, midX, 1.08, side * (hw - .95), 'x', 8);
    for (let x = back + 4; x < front - 1; x += 4) addBox('deep', .1, .26, .5, x, 1.08, side * (hw - .95));
    // glass band, mullions and sill
    addBox('deep', floorW, .2, .56, midX, 5.38, zw, { tile: 3 });
    addBox('glass', floorW - 1, 2.5, .26, midX, 6.73, zw);
    for (let x = back + 1; x <= front - 1; x += 3) addBox('deep', .14, 2.5, .34, x, 6.73, side * (hw - .34));
    addBox('trim', floorW - 1, .1, .34, midX, 5.5, side * (hw - .34));
    addBox('trim', floorW - 1, .1, .34, midX, 7.98, side * (hw - .34));
    // cable tray and pipe runs above the glass
    addBox('deep', floorW - 2, .12, .42, midX, 8.2, side * (hw - .8));
    for (let x = back + 3; x < front; x += 5) addBox('deep', .1, .34, .1, x, 8.05, side * (hw - .8));
    addCyl('steel', .09, floorW - 2, midX, 8.55, side * (hw - 1.0), 'x', 8);
    addCyl('orange', .06, floorW - 2, midX, 8.55, side * (hw - 1.3), 'x', 8);
    // upper band and ceiling junction
    addBox('deck', floorW, 1.5, .5, midX, 8.65, zw, { tile: 4 });
    addBox('deep', floorW, .5, .54, midX, 8.05, side * (hw - .3), { tile: 3 });
    // columns with capitals and feet
    for (let x = back + 6; x < front - 2; x += 8) {
      addBox('steel', .58, ceiling, .58, x, ceiling / 2, side * (hw - 1.5), { tile: 3 });
      addBox('deep', .22, ceiling, .22, x, ceiling / 2, side * (hw - 1.5));
      addBox('steel', 1.05, .26, 1.05, x, .13, side * (hw - 1.5), { tile: 2 });
      addBox('steel', .95, .24, .95, x, ceiling - .12, side * (hw - 1.5), { tile: 2 });
    }
    col(floorW, ceiling, .6, midX, ceiling / 2, zw);
  }

  // ============================ back wall =================================
  addBox('base', floorD, .9, .6, back + .3, .45, 0, { tile: 3, rotY: Math.PI / 2 });
  addBox('panel', floorD, 3.3, .44, back + .3, 2.55, 0, { tile: 3, tileV: 3, rotY: Math.PI / 2 });
  addBox('steel', floorD, .16, .56, back + .34, 4.26, 0, { rotY: Math.PI / 2 });
  addBox('steel', floorD, 2.2, .44, back + .3, 5.44, 0, { tile: 4, tileV: 2, rotY: Math.PI / 2 });
  for (let z = -hw + 2; z < hw; z += 4) addBox('deep', .1, 3.3, .12, back + .52, 2.55, z);
  addBox('deep', floorD, 2.0, .5, back + .3, 7.55, 0, { tile: 3, rotY: Math.PI / 2 });
  addBox('trim', floorD - 2, .1, .58, back + .34, 6.6, 0, { rotY: Math.PI / 2 });
  col(.6, ceiling, floorD, back + .3, ceiling / 2, 0);

  // locker banks along the back wall
  for (const cz of [-8.4, 8.4]) {
    for (let i = 0; i < 6; i++) {
      const z = cz + (i - 2.5) * 1.25;
      addBox('deep', .5, 2.0, 1.16, back + .85, 1.0, z);
      addBox('panel', .12, 1.86, 1.06, back + 1.14, 1.02, z, { tile: 1 });
      addBox('trim', .06, .08, .5, back + 1.2, 1.6, z);
      addBox('trim', .05, .1, .1, back + 1.22, 1.72, z);
      for (let v = 0; v < 3; v++) addBox('deep', .04, .04, .07, back + 1.22, 1.86 - v * .1, z + .38);
    }
    addBox('steel', .62, .1, 7.8, back + .9, 2.05, cz, { tile: 2 });
    col(.7, 2.1, 7.8, back + .9, 1.05, cz);
  }

  // ============================ ceiling ===================================
  addBox('deck', floorW, .5, floorD, midX, ceiling + .25, 0, { tile: 4 });
  for (let x = back + 4; x < front; x += 6) addBox('steel', .28, .32, floorD - .6, x, ceiling - .08, 0, { tile: 3 });
  // skylight bays with mullions
  for (let x = back + 6; x < front - 3; x += 9) {
    addBox('light', 5.2, .05, 2.4, x, ceiling - .04, 0);
    for (const z of [-1.2, 0, 1.2]) addBox('trim', 5.3, .05, .12, x, ceiling - .07, z);
    addBox('trim', 5.3, .05, .12, x, ceiling - .07, -1.2);
    addBox('trim', .12, .05, 2.5, x - 2.6, ceiling - .07, 0);
    addBox('trim', .12, .05, 2.5, x + 2.6, ceiling - .07, 0);
  }
  // linear fixtures over the queue, with housings
  for (let x = back + 5; x < front - 2; x += 7) {
    for (const s of [-1, 1]) {
      addBox('deep', 2.6, .16, .34, x, ceiling - .85, s * 6.4);
      addBox('light', 2.4, .06, .22, x, ceiling - .95, s * 6.4);
      addBox('deep', .06, .8, .06, x - 1.1, ceiling - .45, s * 6.4);
      addBox('deep', .06, .8, .06, x + 1.1, ceiling - .45, s * 6.4);
    }
  }
  // duct runs with ribs
  for (const z of [-9.4, 9.4]) {
    addBox('duct', floorW - 6, .78, 1.1, midX, ceiling - 1.5, z, { tile: 2, tileV: 2 });
    for (let x = back + 4; x < front - 2; x += 1.6) addBox('deep', .07, .84, 1.16, x, ceiling - 1.5, z);
    for (let x = back + 5; x < front - 2; x += 5) addBox('deep', .1, .5, .1, x, ceiling - .95, z);
  }

  // ============================ bay mouth =================================
  addBox('deep', .9, 1.6, floorD, front + .4, doorTop + .8, 0, { tile: 3 });
  addBox('trim', .95, .12, floorD, front + .42, doorTop + .06, 0);
  // door frame: jambs, head, gasket, warning stripe
  for (const side of [-1, 1]) {
    addBox('deep', 1.1, doorTop + .4, 2.2, front + .5, (doorTop + .4) / 2, side * (hw - 1.15));
    addBox('steel', .5, doorTop, 1.5, front + .1, doorTop / 2, side * (hw - 1.15), { tile: 3 });
    addBox('rubber', .1, doorTop - .1, .18, front - .1, doorTop / 2, side * (hw - 2.0));
    for (let y = .6; y < doorTop; y += .8) addBox('trim', .06, .1, .1, front - .16, y, side * (hw - 1.9));
  }
  addBox('rubber', .1, .16, floorD - 4, front - .1, doorTop - .12, 0);
  // mouth lining so no gap reads as sky
  for (const side of [-1, 1]) addBox('deep', 2.8, doorTop + .3, .5, front + 1.4, (doorTop + .3) / 2, side * (hw - .25));
  addBox('deep', 2.8, .5, floorD, front + 1.4, doorTop + .55, 0);
  // status lamp over the mouth
  addBox('deep', .5, .5, 1.4, front - .35, doorTop + .5, 0);
  col(.8, ceiling, floorD, front + .5, ceiling / 2, 0);
  const statusLamp = new THREE.Mesh(new THREE.BoxGeometry(.16, .3, 1.1), colors.lamp);
  statusLamp.position.set(front - .62, doorTop + .5, 0); visual.add(statusLamp);

  const shutters = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group(); g.position.x = front + .35; visual.add(g);
    const w = hw - 1.9; // one leaf spans half the mouth and laps the jamb
    const add = (label, bw, bh, bd, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), colors[label]);
      m.position.set(x, y, z); g.add(m);
    };
    add('deep', .34, doorTop - .1, w, 0, doorTop / 2, 0);
    add('shutter', .2, doorTop - .45, w - .22, .2, doorTop / 2, 0);
    for (const y of [.75, 1.9, 3.05, 4.2, 5.35]) add('trim', .06, .07, w - .5, .32, y, 0);
    add('steel', .07, .5, w - .4, .33, .32, 0);            // kick plate
    add('orange', .07, .28, w - .6, .33, .72, 0);          // warning stripe
    for (const s of [-1, 1]) {
      add('deep', .14, doorTop - .5, .2, .33, doorTop / 2, s * (w / 2 - .3));
      add('orange', .09, 1.4, .46, .33, doorTop - 1.0, s * (w / 2 - 1.1));
      for (let y = 1.1; y < doorTop - .5; y += .9) add('trim', .05, .09, .09, .34, y, s * (w / 2 - .05));
    }
    shutters.push({ g, side });
  }

  // ============================ exterior ==================================
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(320, 150), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv;
      float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*(3.-2.*f);
        return mix(mix(hash2(i),hash2(i+vec2(1,0)),u.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),u.x),u.y); }
      void main(){
        float y=vUv.y;
        vec3 sky=mix(vec3(.90,.94,.95),vec3(.55,.70,.80),smoothstep(.5,1.,y));
        float cloud=smoothstep(.52,.72,.6*noise2(vUv*vec2(9.,14.))+.4*noise2(vUv*vec2(19.,26.)));
        sky=mix(sky,vec3(.98,.98,.96),cloud*.75*smoothstep(.52,.7,y));
        vec3 sea=mix(vec3(.34,.43,.46),vec3(.50,.60,.62),smoothstep(.30,.5,y));
        vec3 land=mix(vec3(.46,.45,.40),vec3(.60,.60,.54),smoothstep(.28,.34,y));
        vec3 c = y<.29 ? sea : (y<.335 ? land : sky);
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  outside.name = 'Hall exterior'; outside.position.set(96, 29.5, 0); outside.rotation.y = -Math.PI / 2; visual.add(outside);

  // ============================ coastal view ==============================
  const view = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.4), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv;
      float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*(3.-2.*f);
        return mix(mix(hash2(i),hash2(i+vec2(1,0)),u.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),u.x),u.y); }
      void main(){
        float y=vUv.y;
        vec3 sky=mix(vec3(.86,.91,.93),vec3(.52,.68,.79),smoothstep(.45,1.,y));
        float cloud=smoothstep(.5,.74,noise2(vUv*vec2(7.,11.))*.7+noise2(vUv*vec2(17.,23.))*.4);
        sky=mix(sky,vec3(.97,.97,.95),cloud*.6*smoothstep(.5,.72,y));
        vec3 sea=mix(vec3(.32,.41,.44),vec3(.46,.56,.58),smoothstep(.24,.46,y));
        vec3 c = y<.44 ? sea : sky;
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  view.name = 'Hall coastal view';
  view.position.set(14, 6.75, -hw + .1); visual.add(view);

  // ============================ fittings ==================================
  // benches along both walls, clear of the 30 standing spots
  for (const side of [-1, 1]) {
    for (const bx of [8, 15.5, 23]) {
      const z = side * (hw - 2.3);
      addBox('steel', 4.4, .12, .64, bx, .44, z, { tile: 2 });
      for (const lx of [-1.95, 1.95]) addBox('deep', .12, .44, .58, bx + lx, .22, z);
      for (const lx of [-1.1, 1.1]) addBox('deep', .1, .44, .5, bx + lx, .22, z);
      addBox('deep', 4.4, .08, .12, bx, .30, z + side * .22);
      addBox('deep', .1, .46, .1, bx - 1.9, .67, z + side * .42);
      addBox('deep', .1, .46, .1, bx + 1.9, .67, z + side * .42);
      addBox('steel', 4.4, .12, .1, bx, .92, z + side * .42, { tile: 2 });
      addBox('steel', 4.4, .12, .1, bx, .7, z + side * .42, { tile: 2 });
      col(4.4, 1.0, .7, bx, .5, z);
    }
    // crate stacks in the corners
    for (const [cx, cz, n] of [[2.2, side * 14.2, 3], [3.4, side * 15.4, 2]]) {
      for (let i = 0; i < n; i++) {
        const y = .55 + i * 1.05;
        addBox('panel', 1.5, .95, 1.5, cx, y, cz, { tile: 1.4 });
        addBox('deep', 1.56, .1, 1.56, cx, y + .42, cz);
        addBox('deep', 1.56, .1, 1.56, cx, y - .42, cz);
        addBox('orange', .5, .12, .06, cx + .78, y, cz);
      }
      col(1.6, 3, 1.6, cx, 1.4, cz);
    }
  }
  // info kiosks by the bay mouth
  for (const side of [-1, 1]) {
    const z = side * 12.2;
    addBox('deep', 1.5, .12, .9, 27.6, .06, z);
    addBox('steel', .4, 1.15, .5, 27.6, .68, z, { tile: 1 });
    addBox('deep', .9, .62, .1, 27.6, 1.5, z, { rotX: -.16 });
    addBox('lamp', .8, .5, .04, 27.6, 1.5, z + .07, { rotX: -.16 });
    col(1.5, 1.8, .9, 27.6, .9, z);
  }

  // ============================ board =====================================
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 384;
  const ctx = cv.getContext('2d');
  const texture = new THREE.CanvasTexture(cv); texture.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Group(); board.position.set(HALL.boardX, HALL.boardY, 0); board.rotation.y = -Math.PI / 2; visual.add(board);
  board.add(new THREE.Mesh(new THREE.BoxGeometry(9.4, 3.9, .22), colors.deep));
  const lip = new THREE.Mesh(new THREE.BoxGeometry(9.6, .12, .3), colors.trim); lip.position.y = -2.02; board.add(lip);
  for (const s of [-1, 1]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(.14, .5, .3), colors.deep);
    br.position.set(s * 3.6, 2.05, 0); board.add(br);
  }
  const display = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 3.6), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  display.position.z = .13; board.add(display);
  let last = '';
  function show({ phase = 'loading', progress, left, solo = false } = {}) {
    const pct = Number.isFinite(progress) ? Math.min(99, Math.floor(progress * 100)) : null;
    const key = [phase, pct, left, solo].join(':'); if (key === last) return; last = key;
    const launch = phase === 'launch', opening = launch && left <= 5;
    const accent = opening ? '#ffcf8a' : '#9df0e2';
    ctx.fillStyle = '#0b151b'; ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#132833'; ctx.fillRect(0, 0, 1024, 64);
    ctx.fillStyle = accent; ctx.fillRect(0, 0, 6, 64);
    ctx.font = '800 26px system-ui'; ctx.fillStyle = '#eef4f2'; ctx.fillText('IRONHOWL', 28, 43);
    ctx.font = '700 18px system-ui'; ctx.fillStyle = '#9db6ba'; ctx.fillText('SALTBREAK WORKS  ·  DEPARTURES', 232, 42);
    ctx.fillStyle = accent; ctx.font = '800 18px monospace'; ctx.fillText('GATE 01', 918, 42);
    const title = opening ? 'STAND CLEAR' : launch ? 'DEPARTING' : phase === 'build' ? 'BUILDING MAP' : 'PREPARING MAP';
    ctx.font = '800 26px system-ui'; ctx.fillStyle = '#bcd2d3'; ctx.fillText(title, 40, 122);
    ctx.font = launch ? '900 116px monospace' : '900 76px monospace'; ctx.fillStyle = accent;
    ctx.fillText(launch ? `T–${String(left).padStart(2, '0')}` : pct !== null ? `${pct}%` : 'STANDBY', 34, 240);
    ctx.fillStyle = '#8aa8ae'; ctx.font = '700 20px system-ui';
    ctx.fillText(opening ? 'SHUTTER OPENING' : launch ? 'SECONDS TO TRANSFER' : solo ? 'SOLO TEST' : 'OFFLINE MATCH', 40, 278);
    ctx.strokeStyle = '#28424d'; ctx.lineWidth = 2; ctx.strokeRect(690, 96, 300, 190);
    ctx.strokeStyle = accent; ctx.strokeRect(736, 112, 208, 116);
    ctx.fillStyle = accent; ctx.globalAlpha = .28;
    const leaf = opening ? 26 : 96;
    ctx.fillRect(738, 114, leaf, 112); ctx.fillRect(942 - leaf, 114, leaf, 112); ctx.globalAlpha = 1;
    ctx.font = '800 17px monospace'; ctx.fillStyle = accent; ctx.fillText(opening ? 'BAY OPENING' : 'BAY SEALED', 762, 258);
    const amount = launch ? left / 10 : (pct ?? 0) / 100;
    for (let i = 0; i < 30; i++) { ctx.fillStyle = i < Math.ceil(amount * 30) ? accent : '#1f3540'; ctx.fillRect(40 + i * 31, 312, 26, 10); }
    ctx.fillStyle = '#93b0b6'; ctx.font = '700 17px system-ui'; ctx.fillText('LAST HOWL   /   SALTBREAK COAST', 40, 360);
    texture.needsUpdate = true;
  }

  // ============================ gust ======================================
  const streakCount = 21, gustPos = new Float32Array(streakCount * 18), gustAlpha = new Float32Array(streakCount * 6);
  const gustGeo = new THREE.BufferGeometry();
  gustGeo.setAttribute('position', new THREE.BufferAttribute(gustPos, 3).setUsage(THREE.DynamicDrawUsage));
  gustGeo.setAttribute('aOpacity', new THREE.BufferAttribute(gustAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const gustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aOpacity; varying float vOpacity; void main(){ vOpacity=aOpacity; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float vOpacity; void main(){ gl_FragColor=vec4(.91,.985,1.,vOpacity); }',
  });
  const gust = new THREE.Mesh(gustGeo, gustMat); gust.name = 'Shutter gust'; gust.frustumCulled = false; gust.visible = false; visual.add(gust);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const gustRand = (i, k) => { const v = Math.sin(i * 83.17 + k * 29.21) * 21784.971; return v - Math.floor(v); };
  const streaks = Array.from({ length: streakCount }, (_, i) => ({
    y: .55 + gustRand(i, 1) * 2.8, z: (gustRand(i, 2) - .5) * 4.8, phase: gustRand(i, 3),
    len: .65 + gustRand(i, 4) * 1.1, rate: .83 + gustRand(i, 5) * .55, phaseY: gustRand(i, 6) * 6.28,
  }));
  function showGust(elapsed, open) {
    const t = elapsed - 5;
    const pulse = clamp((t - .17) / .49, 0, 1) * (1 - .85 * clamp((t - 1.55) / 2.5, 0, 1));
    gust.visible = open > .07 && elapsed < 9.65 && !reduceMotion.matches;
    if (!gust.visible) return;
    for (let i = 0; i < streakCount; i++) {
      const s = streaks[i], u = (s.phase + t * s.rate) % 1;
      const hx = 38.4 - 6.62 * u, tx = hx + s.len, hz = s.z * (.72 + .42 * u), tz = s.z * (.72 + .42 * Math.max(0, u - .2));
      const hy = s.y + .1 * Math.sin(s.phaseY + t * 2.7), ty = hy + .09 * Math.sin(s.phaseY);
      const thick = .017 + .012 * gustRand(i, 7);
      gustPos.set([hx, hy, hz, tx, ty, tz, hx + .36, hy - thick, hz,
        hx, hy, hz, hx + .36, hy + thick, hz, tx, ty, tz], i * 18);
      const a = .8 * pulse * Math.min(1, u * 7, (1 - u) * 8);
      gustAlpha.set([a, 0, a * .73, a, a * .73, 0], i * 6);
    }
    gustGeo.attributes.position.needsUpdate = true; gustGeo.attributes.aOpacity.needsUpdate = true;
  }

  // ============================ merge =====================================
  const merged = [];
  for (const [label, list] of buckets) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergedGeometry(list), colors[label]);
    mesh.name = 'Hall ' + label;
    visual.add(mesh); merged.push(mesh);
  }
  const colliderMat = basic(0x000000);
  for (const [w, h, d, x, y, z] of colliders) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), colliderMat);
    m.position.set(x, y, z); collision.add(m);
  }

  function step(elapsed = 0, seconds = LAUNCH_SECONDS) {
    const timing = launchTiming(elapsed, seconds);
    for (const { side, g } of shutters) g.position.z = side * (7.2 + timing.door * 3.3);
    statusLamp.material = timing.door > .05 ? colors.lamp : colors.orange;
    showGust(elapsed, timing.door);
    return timing;
  }
  function frameDoor(camera) {
    camera.position.set(31.2, 1.95, 0);
    camera.lookAt(60, 2.7, 0);
  }
  function dispose() {
    texture.dispose();
    const mats = new Set(), geos = new Set();
    for (const root of [visual, collision]) root.traverse((o) => {
      if (o.isMesh) { mats.add(o.material); geos.add(o.geometry); }
    });
    for (const geo of geos) { geo.disposeBoundsTree?.(); geo.dispose(); }
    for (const mat of mats) mat.dispose();
  }
  applyTextures(); show(); step();
  return { visual, collision, show, step, frameDoor, dispose, applyTextures };
}
