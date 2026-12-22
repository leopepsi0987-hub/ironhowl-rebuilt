// Build 119 gun skins (muse2): 5 finishes x every weapon, per-weapon equip.
// Procedural 512 tiling canvas textures, no atlas (Fares rule: a later
// KTX2+meshopt pass wrecks atlases). No new geometry -> meshopt N/A; real
// .ktx2 binaries cannot land through the UTF-8 GitHub connector, so these
// ship procedural (0 download bytes, ~1.3MB VRAM per equipped finish) until
// a binary route lands baked KTX2. Weapon GLBs are single mesh/material
// with generic names, so the swap is whole-weapon; player-only (bots stock).
import { WEAPONS } from './config.js';

export const GUN_FINISHES = [
  { id: 'gold',   name: 'GOLD',   tier: 'LEGENDARY', price: 200, base: '#c9962e', dark: '#7a5510', light: '#ffe9a8', rough: 0.28, metal: 0.9,  em: 0x332200 },
  { id: 'carbon', name: 'CARBON', tier: 'RARE',      price: 80,  base: '#23272d', dark: '#0d0f12', light: '#5b6672', rough: 0.45, metal: 0.6,  em: 0x000000 },
  { id: 'magma',  name: 'MAGMA',  tier: 'LEGENDARY', price: 240, base: '#3a1408', dark: '#120604', light: '#ff7a2a', rough: 0.55, metal: 0.3,  em: 0x571f00 },
  { id: 'frost',  name: 'FROST',  tier: 'EPIC',      price: 150, base: '#9fd4e8', dark: '#3d7ea6', light: '#ffffff', rough: 0.35, metal: 0.4,  em: 0x0a2a3a },
  { id: 'tiger',  name: 'TIGER',  tier: 'RARE',      price: 90,  base: '#c47b24', dark: '#1c1206', light: '#f2c14e', rough: 0.6,  metal: 0.2,  em: 0x000000 },
];

// legacy Build <=112 ids -> uniform ids (ownership/equip migration)
export const LEGACY_SKIN_IDS = {
  'gold-ak': 'gold-ak47', 'carbon-ak': 'carbon-ak47',
  'magma-ak': 'magma-ak47', 'tiger-m4': 'tiger-m4a1',
};
export const LEGACY_SKIN_WEP = {
  'gold-ak': 'ak47', 'carbon-ak': 'ak47', 'magma-ak': 'ak47', 'tiger-m4': 'm4a1',
};

export const GUN_SKIN_CATALOG = [];
for (const [wep, def] of Object.entries(WEAPONS)) {
  if (wep === 'fists') continue;
  for (const f of GUN_FINISHES) {
    GUN_SKIN_CATALOG.push({
      id: `${f.id}-${wep}`, wep, finish: f.id,
      name: `${f.name} ${def.name}`, sub: `${f.tier} · ${def.name}`,
      price: f.price, img: `art/weapons/${wep}.png`,
    });
  }
}
export const GUN_SKIN_BY_ID = Object.fromEntries(GUN_SKIN_CATALOG.map(s => [s.id, s]));

const texCache = new Map();
function finishTexture(THREE, finish) {
  if (texCache.has(finish.id)) return texCache.get(finish.id);
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const x = cv.getContext('2d');
  x.fillStyle = finish.base; x.fillRect(0, 0, S, S);
  // deterministic tiling pattern per finish (drawn in 512 space, wraps)
  let seed = [...finish.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  if (finish.id === 'carbon') { // checker weave
    const c = 32;
    for (let i = 0; i < S / c; i++) for (let j = 0; j < S / c; j++) {
      x.fillStyle = (i + j) % 2 ? finish.dark : finish.light;
      x.globalAlpha = (i + j) % 2 ? 0.85 : 0.35;
      x.fillRect(i * c, j * c, c, c);
    }
  } else if (finish.id === 'tiger') { // diagonal stripes
    x.fillStyle = finish.dark;
    for (let i = -S; i < S * 2; i += 64) {
      x.beginPath();
      x.moveTo(i, 0); x.lineTo(i + 26, 0); x.lineTo(i + 26 - S / 2, S); x.lineTo(i - S / 2, S);
      x.closePath(); x.fill();
    }
  } else { // gold / magma / frost: fractured shards + veins
    for (let n = 0; n < 90; n++) {
      const px = rnd() * S, py = rnd() * S, r = 18 + rnd() * 70;
      x.fillStyle = rnd() > 0.5 ? finish.dark : finish.light;
      x.globalAlpha = 0.16 + rnd() * 0.3;
      x.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + rnd();
        const vx = px + Math.cos(a) * r, vy = py + Math.sin(a) * r;
        k ? x.lineTo(vx, vy) : x.moveTo(vx, vy);
      }
      x.closePath(); x.fill();
    }
    x.globalAlpha = 0.8; x.strokeStyle = finish.light; x.lineWidth = 3;
    for (let n = 0; n < 26; n++) {
      let px = rnd() * S, py = rnd() * S;
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += (rnd() - 0.5) * 160; py += (rnd() - 0.5) * 160; x.lineTo(px, py); }
      x.stroke();
    }
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = false; // glTF UV convention
  t.anisotropy = 4;
  texCache.set(finish.id, t);
  return t;
}

// Swap every mesh material on the (single-material) weapon to the finish.
export function applyGunSkin(THREE, root, skinId) {
  const skin = GUN_SKIN_BY_ID[skinId];
  if (!skin || !root) return false;
  const finish = GUN_FINISHES.find(f => f.id === skin.finish);
  const map = finishTexture(THREE, finish);
  root.traverse(o => {
    if (!o.isMesh) return;
    const conv = m => {
      const c = m.clone();
      c.map = map;
      if (c.color) c.color.set(0xffffff);
      c.roughness = finish.rough;
      c.metalness = finish.metal;
      if (c.emissive) { c.emissive.set(finish.em); c.emissiveMap = map; }
      c.needsUpdate = true;
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return true;
}
