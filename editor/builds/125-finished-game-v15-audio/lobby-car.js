// Ironhowl — the player's car on the Frostline Bay lobby turntable.
//
// Builds a lobby copy of a match car model (same 4.4 m footprint and glass
// cleanup as br-vehicles.js makeCar), grounds it on the turntable anchor and
// paints it with the starter car paints. The car is parented to anchor_car,
// which lives inside lobby-scene.js's `spin` group, so the turntable pad's
// slow rotation turns the car with it.
//
// Four starter car skins (stock + three paints). Stock keeps the model's
// original paint; the other three follow the paint allowlist proven in Build
// 116 (PR #44/#49/#92): body shells only, glass/tyres/rims/lights/chrome/
// interior/plate/badges/trim stay stock. Textures are procedural 512 px
// canvases (0 download bytes); real car-skin textures are not wired on main.
// Test override: ?car=stock | midnight | crimson | arctic (aliases accepted).
import * as THREE from 'three';

export const STARTER_CAR_SKINS = [
  { id: 'stock', name: 'STOCK', stock: true, aliases: ['default', 'paint'] },
  { id: 'midnight', name: 'MIDNIGHT FLAKE', pattern: 'flake', base: '#101318', accent: '#3a4356', roughness: 0.32, metallic: 0.65, aliases: ['vette-01-midnight-flake'] },
  { id: 'crimson', name: 'CRIMSON CARBON', pattern: 'carbon', base: '#6d1019', accent: '#1a1a1e', roughness: 0.38, metallic: 0.45, aliases: ['vette-02-crimson-carbon'] },
  { id: 'arctic', name: 'ARCTIC STRIPE', pattern: 'stripes', base: '#dfe6ea', accent: '#1d4e79', roughness: 0.28, metallic: 0.35, aliases: ['vette-03-arctic-stripe'] },
];

export const STARTER_CAR_SKIN_IDS = STARTER_CAR_SKINS.map((s) => s.id);

export function resolveStarterCarSkin(value) {
  const v = String(value || '').toLowerCase().trim();
  if (v) for (const s of STARTER_CAR_SKINS) if (s.id === v || (s.aliases || []).includes(v)) return s;
  return STARTER_CAR_SKINS[0];
}

const texCache = new Map();
function skinTexture(skin) {
  if (texCache.has(skin.id)) return texCache.get(skin.id);
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = skin.base; x.fillRect(0, 0, 512, 512);
  x.fillStyle = skin.accent; x.strokeStyle = skin.accent;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (skin.pattern === 'stripes') {
    for (let i = -1; i < 5; i++) { x.save(); x.translate(i * 80, 0); x.rotate(0.5); x.globalAlpha = 0.78; x.fillRect(0, -200, 26, 900); x.restore(); }
  } else if (skin.pattern === 'carbon') {
    x.globalAlpha = 0.55;
    for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) if ((r + q) % 2) x.fillRect(q * 32, r * 32, 32, 16);
  } else {
    x.globalAlpha = 0.85;
    for (let i = 0; i < 700; i++) x.fillRect(rnd() * 512, rnd() * 512, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  texCache.set(skin.id, t);
  return t;
}

// Same allowlist proven on the real GLBs (Dec 21, PR #44 reviews): default KEEP,
// node AND material slot must both match.
const KEEP_MAT = /glass|window|tire|tyre|wheel|rim|light|lamp|chrome|mirror|interior|seat|grille|exhaust|plate|badge|emblem|trim/i;
export function isCarPaintSlot(o, m) {
  if (!m || KEEP_MAT.test(m.name || '')) return false;
  const parent = (o.parent && o.parent.name) || '';
  if (/carpaint/i.test(m.name || '')) return true; // corvette: CM_CarPaint_Max1 (19 prims)
  if (m.name === 'DrawCall_1Shape') return true; // monster body shell
  if (/(^|_)carpaint$/i.test(parent) && m.name === 'Material.001') return true; // gtr
  if (/^(body|hood|frontdoors|passdoors|backdoor)_low/i.test(parent) && (m.name === 'Material' || m.name === 'Material2')) return true; // truck70
  return false;
}

function prepareClone(model, key, ownedMats) {
  if (key === 'car_gtr') {
    const detached = [];
    model.traverse((o) => { if (/^detach_bumper_[BF]_25$|^lights_position_front_and_back_glows/i.test(o.name)) detached.push(o); });
    for (const o of detached) o.removeFromParent();
  }
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x263542, side: THREE.DoubleSide });
  ownedMats.push(glassMat);
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const glass = /glass_windows|windowback|passwindows|frontrigthw|backdoorwin|frontwindow/i.test(mesh.name + ' ' + ((mesh.parent && mesh.parent.name) || ''));
    if (glass) { mesh.material = glassMat; return; }
    const solid = (src) => {
      if (!src || (!src.transparent && !src.transmission)) return src;
      const m = src.clone();
      m.transparent = false; m.opacity = 1; m.depthWrite = true;
      if (m.transmission) m.transmission = 0;
      ownedMats.push(m);
      return m;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(solid) : solid(mesh.material);
  });
}

export function makeLobbyCar(source, key, opts = {}) {
  const carId = opts.carId || String(key || '').replace(/^car_/, '');
  const skin = resolveStarterCarSkin(opts.skinId);
  const model = source.clone(true);
  const ownedMats = [];
  prepareClone(model, key, ownedMats);
  if (key === 'car_gtr') model.rotation.y += Math.PI; // modeled facing +Z
  if (key === 'car_truck70') model.rotation.y -= Math.PI * 0.5; // modeled facing -X
  model.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const scale = 4.4 / Math.max(size.x, size.z, 0.01); // same 4.4 m footprint as makeCar
  model.scale.multiplyScalar(scale);
  model.rotation.y += Math.PI; // front toward the menu camera (+Z)
  model.updateWorldMatrix(true, true);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x; // centre on the turntable pad
  model.position.z -= center.z;
  model.position.y -= box.min.y; // tyres on the pad surface
  model.updateWorldMatrix(true, true);

  const tex = skin.stock ? null : skinTexture(skin);
  let painted = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    if (!tex) return; // stock keeps the model's own paint untouched
    const paint = (m) => {
      if (!isCarPaintSlot(o, m)) return m;
      painted++;
      const n = m.clone();
      ownedMats.push(n);
      n.map = tex;
      if (n.color) n.color.set('#ffffff');
      if (n.emissive) n.emissive.set('#000000'); // truck70 body atlas is emissive-white
      if ('roughness' in n) n.roughness = skin.roughness;
      if ('metalness' in n) n.metalness = skin.metallic;
      n.transparent = false; n.opacity = 1;
      n.needsUpdate = true;
      return n;
    };
    o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
  });

  const group = new THREE.Group();
  group.name = 'lobby-car-' + carId;
  // ownedMats = the materials cloned for this lobby copy only (glass/paint);
  // disposeLobbyCar frees those on a paint swap without touching the cached
  // source model or the shared skin textures.
  group.userData = { carId, skin: skin.id, painted, ownedMats };
  group.add(model);
  return group;
}

export function disposeLobbyCar(group) {
  if (!group) return;
  const mats = group.userData && group.userData.ownedMats;
  if (mats) for (const m of mats) { try { m.dispose(); } catch (e) {} }
  if (group.userData) group.userData.ownedMats = null;
  group.removeFromParent();
}
