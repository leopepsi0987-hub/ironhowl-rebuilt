// Build 116 (muse2): car + gloo wall skins.
// Catalog + procedural 512 tiling textures (no atlas, no external files, no new
// geometry/triangles). Meshopt/KTX2 rule (Fares, Dec 21): no new mesh, so
// meshopt is N/A (stock car/gloo GLBs already load via MeshoptDecoder); no
// texture files to KTX2-encode, and binary .ktx2 cannot land through the
// UTF-8-only GitHub connector anyway. Procedural canvas = 0 download bytes;
// 512 RGBA + mips is ~1.3 MB VRAM per equipped skin (1024 was ~5.3 MB). Paint swaps body materials only: glass, tyres, lights and
// chrome keep their stock materials. Selection persists in ih_sel
// (carskin / glooskin), ownership in ih_wallet (carskin / glooskin kinds),
// mirroring the Build 110/112 outfit-skin pattern.
import * as THREE from 'three';
export const CAR_SKINS = [
  { id:'midnight-carbon', name:'MIDNIGHT CARBON', sub:'CAR SKIN · EPIC', price:350, base:'#14171c', accent:'#3d4654', pattern:'carbon' },
  { id:'desert-stripe', name:'DESERT STRIPE', sub:'CAR SKIN · RARE', price:200, base:'#8a6b45', accent:'#2e2418', pattern:'stripes' },
  { id:'frostline-ice', name:'FROSTLINE ICE', sub:'CAR SKIN · EPIC', price:350, base:'#7fb6d9', accent:'#e8f6ff', pattern:'cracks' },
  { id:'crimson-racer', name:'CRIMSON RACER', sub:'CAR SKIN · RARE', price:200, base:'#7d1420', accent:'#f5c554', pattern:'stripes' },
  { id:'forest-camo', name:'FOREST CAMO', sub:'CAR SKIN · RARE', price:220, base:'#3c4a33', accent:'#20291c', pattern:'camo' },
  { id:'gold-rush', name:'GOLD RUSH', sub:'CAR SKIN · LEGENDARY', price:600, base:'#b8860b', accent:'#ffe9a8', pattern:'carbon' },
];
export const GLOO_SKINS = [
  { id:'glacier', name:'GLACIER', sub:'GLOO SKIN · RARE', price:180, base:'#9fd4f2', accent:'#ffffff', pattern:'cracks' },
  { id:'ember-wall', name:'EMBER WALL', sub:'GLOO SKIN · EPIC', price:320, base:'#5a2418', accent:'#ff8a3d', pattern:'cracks' },
  { id:'violet-void', name:'VIOLET VOID', sub:'GLOO SKIN · EPIC', price:320, base:'#3b2a63', accent:'#b79cff', pattern:'carbon' },
  { id:'sandstone', name:'SANDSTONE', sub:'GLOO SKIN · RARE', price:180, base:'#c2a06b', accent:'#8a6b45', pattern:'stripes' },
  { id:'toxic-frost', name:'TOXIC FROST', sub:'GLOO SKIN · LEGENDARY', price:500, base:'#2e5d3a', accent:'#9dff57', pattern:'camo' },
];
const texCache = new Map();
function skinTexture(skin) {
  if (texCache.has(skin.id)) return texCache.get(skin.id);
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'); x.scale(.5, .5); // patterns drawn in 1024 space
  x.fillStyle = skin.base; x.fillRect(0, 0, 1024, 1024);
  x.fillStyle = skin.accent; x.strokeStyle = skin.accent;
  if (skin.pattern === 'stripes') { for (let i = -2; i < 10; i++) { x.save(); x.translate(i * 160, 0); x.rotate(.5); x.globalAlpha = .55; x.fillRect(0, -300, 54, 1700); x.restore(); } }
  else if (skin.pattern === 'carbon') { x.globalAlpha = .5; for (let r = 0; r < 32; r++) for (let q = 0; q < 32; q++) if ((r + q) % 2) x.fillRect(q * 32, r * 32, 32, 16); }
  else if (skin.pattern === 'camo') { let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; x.globalAlpha = .65; for (let i = 0; i < 90; i++) { x.beginPath(); x.ellipse(rnd() * 1024, rnd() * 1024, 40 + rnd() * 130, 24 + rnd() * 70, rnd() * 3, 0, 7); x.fill(); } }
  else { x.globalAlpha = .8; x.lineWidth = 5; let seed = 13; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { let px = rnd() * 1024, py = rnd() * 1024; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 6; s++) { px += (rnd() - .5) * 260; py += (rnd() - .5) * 260; x.lineTo(px, py); } x.stroke(); } }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(skin.id, t); return t;
}
export function selectedSkin(kind) {
  try { const sel = JSON.parse(localStorage.getItem('ih_sel') || '{}'); return kind === 'car' ? sel.carskin : sel.glooskin; } catch (e) { return null; }
}
const KEEP = /glass|window|tire|tyre|wheel|rim|light|lamp|chrome|mirror|interior|seat|grille|exhaust/i;
export function applyCarSkin(root, skinId) {
  const skin = CAR_SKINS.find(s => s.id === skinId); if (!root || !skin) return false;
  const tex = skinTexture(skin); let painted = 0;
  root.traverse(o => {
    if (!o.isMesh || KEEP.test(o.name + ' ' + (o.parent?.name || ''))) return;
    const paint = m => { if (!m || KEEP.test(m.name || '')) return m; const n = m.clone(); n.map = tex; if (n.color) n.color.set('#ffffff'); n.needsUpdate = true; painted++; return n; };
    o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
  });
  return painted > 0;
}
export function glooSkinMaterial(skinId) {
  const skin = GLOO_SKINS.find(s => s.id === skinId); if (!skin) return null;
  return new THREE.MeshBasicMaterial({ map: skinTexture(skin), color: 0xffffff, side: THREE.DoubleSide });
}
