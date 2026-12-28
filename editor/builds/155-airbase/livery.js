// IRONHOWL livery: artwork projected onto the real hull skin, one ray per grid
// point, so the decal follows the curvature instead of floating off it.
// Works on any plane model: every size and position comes from the bounding box
// unless the caller overrides it.

export function applyLivery(THREE, root, opts = {}) {
  const base = opts.texBase || './tex/';
  const tex = {
    art: base + 'art.webp', artL: base + 'art-l.webp',
    word: base + 'word.webp', wordL: base + 'word-l.webp',
    fin: base + 'fin.webp', finL: base + 'fin-l.webp',
    ...(opts.tex || {}),
  };
  const ld = new THREE.TextureLoader();
  const load = (u) => { const t = ld.load(u); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const texR = load(tex.art), texL = load(tex.artL);
  const wordR = load(tex.word), wordL = load(tex.wordL);
  const finR = load(tex.fin), finL = load(tex.finL);

  const box = new THREE.Box3().setFromObject(root);
  const len = box.max.z - box.min.z, ht = box.max.y - box.min.y;
  const maxAx = opts.maxAx ?? Math.max(1.2, len * 0.16);

  const W = opts.w2 === null ? null : Object.assign({ w: len * 0.24, z: box.min.z + len * 0.75, y: box.min.y + ht * 0.33 }, opts.w2);
  const defY = W ? W.y + W.w / 8 + len * 0.07 + 0.2 : box.min.y + ht * 0.6;
  const S = Object.assign({ w: len * 0.13, z: box.min.z + len * 0.26, y: W ? W.y + len * 0.012 : defY }, opts.side);
  const finAR = opts.finAR ?? 1.0;

  const rc = new THREE.Raycaster();
  const cand = [];
  root.traverse(m => { if (m.isMesh) cand.push(m); });
  const rayHit = (sign, y, z, maxA) => {
    rc.set(new THREE.Vector3(sign * 25, y, z), new THREE.Vector3(-sign, 0, 0));
    const hits = rc.intersectObjects(cand, false);
    for (const h of hits) { const ax = Math.abs(h.point.x); if (ax > 0.05 && ax < maxA) return h; }
    return null;
  };
  const decal = (sign, z0, z1, y0, y1, nz, ny, t, maxA, flip) => {
    const pos = [], uv = [], idx = [], id = new Array((nz + 1) * (ny + 1)).fill(-1);
    for (let i = 0; i <= nz; i++) {
      const z = z0 + (z1 - z0) * i / nz;
      for (let j = 0; j <= ny; j++) {
        const y = y0 + (y1 - y0) * j / ny;
        const h = rayHit(sign, y, z, maxA);
        if (!h) continue;
        id[i * (ny + 1) + j] = pos.length / 3;
        pos.push(h.point.x + sign * 0.025, h.point.y, h.point.z);
        uv.push(flip ? 1 - i / nz : i / nz, j / ny);
      }
    }
    for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) {
      const a = id[i * (ny + 1) + j], b = id[i * (ny + 1) + j + 1],
            c = id[(i + 1) * (ny + 1) + j], d = id[(i + 1) * (ny + 1) + j + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      idx.push(a, b, d, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.25,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    root.add(new THREE.Mesh(g, m));
  };

  for (const sign of [1, -1]) {
    decal(sign, S.z - S.w / 2, S.z + S.w / 2, S.y - S.w / 2, S.y + S.w / 2,
      56, 10, sign > 0 ? texL : texR, maxAx, sign > 0);
  }
  if (W) {
    const wh = W.w / 4;
    for (const sign of [1, -1]) {
      decal(sign, W.z - W.w / 2, W.z + W.w / 2, W.y - wh / 2, W.y + wh / 2,
        56, 8, sign > 0 ? wordL : wordR, maxAx, sign > 0);
    }
  }
  // tail: biggest block that still fits inside the fin silhouette
  const MZ0 = box.min.z + len * 0.02, MZ1 = box.min.z + len * 0.2;
  const MY0 = box.min.y + ht * 0.62, MY1 = box.max.y, MS = 0.25;
  const mzN = Math.max(1, Math.round((MZ1 - MZ0) / MS)), myN = Math.max(1, Math.round((MY1 - MY0) / MS));
  const mask = [];
  for (let j = 0; j <= myN; j++) {
    const row = [];
    for (let i = 0; i <= mzN; i++) row.push(rayHit(1, MY0 + j * MS, MZ0 + i * MS, Math.max(0.5, maxAx * 0.4)) ? 1 : 0);
    mask.push(row);
  }
  let tail = null;
  for (const wm of [3.2, 2.8, 2.4, 2.0, 1.6, 1.2]) {
    const hm = wm / finAR, wi = Math.round(wm / MS), hi = Math.round(hm / MS);
    for (let j = myN - hi; j >= 0 && !tail; j--) {
      for (let i = 0; i + wi <= mzN && !tail; i++) {
        let ok = true;
        for (let b = 0; b <= hi && ok; b++) for (let a = 0; a <= wi && ok; a++) if (!mask[j + b] || !mask[j + b][i + a]) ok = false;
        if (ok) tail = [MZ0 + i * MS, MZ0 + (i + wi) * MS, MY0 + j * MS, MY0 + (j + hi) * MS];
      }
    }
    if (tail) break;
  }
  if (tail) {
    for (const sign of [1, -1]) {
      decal(sign, tail[0] + 0.06, tail[1] - 0.06, tail[2] + 0.06, tail[3] - 0.06, 34, 10,
        sign > 0 ? finL : finR, Math.max(0.4, maxAx * 0.3), sign > 0);
    }
  }
  return { box, side: S, word: W, tail };
}

// The grey transport ships a very dark basecolor; lift it to the light grey he
// approved. Same table for the parked plane and the plane he drops from.
export function liftPlanePaint(THREE, root) {
  const paint = {
    tire_rubber: 0x141618, prop_blade: 0x24262a, spinner: 0x71767a,
    wheel_hub: 0x8b8f93, oleo_chrome: 0xb9bec2, gear_paint: 0x9aa0a3,
    antenna_paint: 0x8d9296, nozzle_metal: 0x6b6f72, nozzle_inner: 0x3a3d40,
    cockpit_grey: 0x565b5f, window_frame: 0x9aa0a3, skin_plain: 0xb9bdbe,
    nav_light_red: 0x8e2b25, nav_light_green: 0x1f6b3d, strobe_light: 0xe8eef2,
    landing_light: 0xf2f6f8, display: 0x2a3f4a, seat_cushion: 0x3d3f42,
  };
  root.traverse((o) => {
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
}

// Turn a plane model into a parked plane: stand it on the ground, run its length
// along Z, put the livery on, then rotate and place it. Returns the holder group.
export function parkPlane(THREE, model, opts = {}) {
  const holder = new THREE.Group();
  holder.add(model);
  const b0 = new THREE.Box3().setFromObject(model);
  // a plane is wider than it is long, so the smaller horizontal extent is the
  // fuselage: put that along Z, which is the axis the decal rays assume
  if ((b0.max.x - b0.min.x) < (b0.max.z - b0.min.z)) model.rotation.y = -Math.PI / 2;
  holder.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(holder);
  const c = bb.getCenter(new THREE.Vector3());
  model.position.x -= c.x; model.position.z -= c.z;
  holder.updateMatrixWorld(true);
  if (opts.livery !== false) applyLivery(THREE, holder, opts);
  const bb2 = new THREE.Box3().setFromObject(holder);
  // stand it on the gear, not on whatever hangs lowest (an open ramp, a pitot)
  let gearY = null;
  holder.traverse((o) => {
    if (!o.isMesh || !/wheel|tire|tyre|gear|landing|strut/i.test(o.name)) return;
    const b = new THREE.Box3().setFromObject(o);
    if (gearY === null || b.min.y < gearY) gearY = b.min.y;
  });
  holder.position.set(opts.x ?? 0, -(gearY ?? bb2.min.y) + (opts.y ?? 0), opts.z ?? 0);
  holder.rotation.y = opts.rotY ?? 0;
  return holder;
}
