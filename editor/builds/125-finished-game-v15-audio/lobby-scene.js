// Ironhowl — Frostline Bay lobby stage.
//
// Extracted from editor/lobby-pally.html (the standalone lobby preview, v6) so
// the game's own menu can build the same hangar bay inside its scene. What came
// across: the procedural canvases and materials, the panelled deck ceiling with
// its trusses, ducts and pendants, the deck floor and hazard strips, the wolf
// crest and wall decals, the character podium, the pet pad, the car turntable,
// the weapon rack and its wall arm, the opening to the Snowy Park 01 HDRI
// (CC0, Poly Haven) and the light rig.
//
// What stayed behind is only the page shell: its own renderer, camera controls
// and render loop. The caller passes its scene and renderer, and gets back the
// anchors to stand things on plus a frame hook that drives the scene, the
// camera and the render.
//
//   const stage = createLobbyStage(scene, { renderer });
//   stage.frame(dt, { lobby, renderer });
//
import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Stand-in for three/addons mergeGeometries: every geometry collected here is
// already non-indexed with the same position/normal/uv attributes, so joining
// the arrays is exactly what the addon would return, without pulling the whole
// BufferGeometryUtils addon into the game bundle.
function mergeGeometries(list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  let o = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, o * 3);
    if (n) nrm.set(n.array, o * 3);
    if (u) uvs.set(u.array, o * 2);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return out;
}

// Minimal Radiance .hdr reader (32-bit_rle_rgbe, flat or run-length rows), the
// same format RGBELoader parses, kept here so the lobby can pull the CC0 Snowy
// Park HDRI without a new import-map entry on the live page.
export function parseRGBEHdr(bytes) {
  let pos = 0;
  const readLine = () => {
    let s = '';
    while (pos < bytes.length) { const c = bytes[pos++]; if (c === 10) return s; s += String.fromCharCode(c); }
    return s;
  };
  if (!/^#\?/.test(readLine())) throw new Error('not a Radiance HDR');
  let width = 0, height = 0, format = '';
  for (let guard = 0; guard < 64; guard++) {
    const line = readLine();
    let m;
    if ((m = /^\s*FORMAT=(\S+)/.exec(line))) format = m[1];
    else if ((m = /^\s*-Y\s+(\d+)\s+\+X\s+(\d+)/.exec(line))) { height = +m[1]; width = +m[2]; }
    if (width && height) break;
    if (pos >= bytes.length) throw new Error('HDR header ended early');
  }
  if (!width || !height) throw new Error('HDR has no size');
  if (format && format.indexOf('32-bit_rle_rgbe') < 0) throw new Error('unsupported HDR format: ' + format);

  const out = new Uint8Array(width * height * 4);
  const scan = new Uint8Array(width * 4);
  const rle = width >= 8 && width <= 0x7fff;
  for (let y = 0; y < height; y++) {
    const rowRle = rle && bytes[pos] === 2 && bytes[pos + 1] === 2 && !(bytes[pos + 2] & 0x80);
    if (!rowRle) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        out[o] = bytes[pos++]; out[o + 1] = bytes[pos++]; out[o + 2] = bytes[pos++]; out[o + 3] = bytes[pos++];
      }
      continue;
    }
    if (((bytes[pos + 2] << 8) | bytes[pos + 3]) !== width) throw new Error('bad HDR scanline width');
    pos += 4;
    for (let c = 0; c < 4; c++) {
      let x = 0;
      while (x < width) {
        let count = bytes[pos++];
        if (count > 128) {
          count -= 128;
          const v = bytes[pos++];
          for (let i = 0; i < count; i++) scan[c * width + x++] = v;
        } else {
          for (let i = 0; i < count; i++) scan[c * width + x++] = bytes[pos++];
        }
      }
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      out[o] = scan[x]; out[o + 1] = scan[width + x]; out[o + 2] = scan[2 * width + x]; out[o + 3] = scan[3 * width + x];
    }
  }
  return { width, height, rgba: out };
}

// RGBE bytes -> half-float DataTexture (linear, equirect).
export function hdrTextureFromBytes(bytes) {
  const { width, height, rgba } = parseRGBEHdr(bytes);
  const half = new Uint16Array(width * height * 4);
  const toHalf = THREE.DataUtils && THREE.DataUtils.toHalfFloat
    ? THREE.DataUtils.toHalfFloat
    : (v) => v;
  for (let i = 0; i < width * height; i++) {
    const e = rgba[i * 4 + 3];
    if (!e) continue;
    const scale = Math.pow(2, e - 128) / 255;
    half[i * 4] = toHalf(Math.min(rgba[i * 4] * scale, 65504));
    half[i * 4 + 1] = toHalf(Math.min(rgba[i * 4 + 1] * scale, 65504));
    half[i * 4 + 2] = toHalf(Math.min(rgba[i * 4 + 2] * scale, 65504));
    half[i * 4 + 3] = toHalf(1);
  }
  const tex = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

export function createLobbyStage(scene, opts = {}) {
  const renderer = opts.renderer || null;
  // Phone perf A/B flags from main.js (?lowshadow=off|512|1024, ?lowenv=off, ?lowfx=1)
  const LOW_SHADOW = opts.lowShadow || null;
  const LOW_ENV_OFF = !!opts.lowEnv;
  const LOW_FX = !!opts.lowFx;
  if (renderer && renderer.shadowMap) {
    if (LOW_SHADOW === 'off') {
      renderer.shadowMap.enabled = false;
    } else {
      renderer.shadowMap.enabled = true;
      // Baked static shadow (Fares 27 Dec): the hangar rig never moves, so the
      // sun's shadow map is drawn once (autoUpdate off, needsUpdate one frame)
      // instead of re-rendering the whole room every menu frame, with the
      // cheaper 4-tap PCF filter instead of PCFSoft.
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }
  }
  // Re-run the one-off shadow bake (the renderer is shared with the match).
  function bakeShadow() {
    if (!renderer || !renderer.shadowMap || !renderer.shadowMap.enabled) return;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }
  const ANISO = renderer && renderer.capabilities ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  let photoLoaded = false;
  let photoError = null;
  let photoReady = Promise.resolve(false);

// ---------- procedural canvas textures ----------
function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function C(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function T(c, rx = 1, ry = 1, clampEdge = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = ANISO;
  return t;
}
function TR(c, rx = 1, ry = 1, clampEdge = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = ANISO;
  return t;
}
function poly(g, pts, fill, stroke, lw) {
  g.beginPath();
  pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); }
}

function floorCanvas() {
  const [c, g] = C(1024, 1024);
  const r = mulberry(11);
  g.fillStyle = '#141816'; g.fillRect(0, 0, 1024, 1024);
  for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
    const x0 = px * 512, y0 = py * 512;
    const tone = 42 + Math.floor(r() * 12);
    g.fillStyle = `rgb(${tone - 4},${tone},${tone - 3})`;
    g.fillRect(x0 + 5, y0 + 5, 502, 502);
    for (let i = 0; i < 130; i++) {
      const x = x0 + 8 + r() * 496, y = y0 + 8 + r() * 496, rad = r() * 30 + 5;
      g.fillStyle = r() < 0.5 ? `rgba(205,205,190,${(r() * 0.045).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.07).toFixed(3)})`;
      g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    }
    for (let ry = y0 + 30; ry < y0 + 490; ry += 34) {
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x0 + 30, ry, 452, 3);
      g.fillStyle = 'rgba(215,210,195,.12)'; g.fillRect(x0 + 30, ry + 3, 452, 2);
      g.fillStyle = 'rgba(205,200,185,.07)';
      for (let dx = x0 + 44; dx < x0 + 466; dx += 40) g.fillRect(dx, ry + 10, 14, 3);
    }
    g.fillStyle = 'rgba(215,210,195,.22)'; g.fillRect(x0 + 4, y0 + 4, 504, 3); g.fillRect(x0 + 4, y0 + 4, 3, 504);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x0 + 4, y0 + 506, 504, 5); g.fillRect(x0 + 506, y0 + 4, 5, 504);
    for (let i = 0; i < 22; i++) {
      const side = Math.floor(r() * 4);
      let x = x0 + r() * 512, y = y0 + r() * 512;
      if (side === 0) y = y0 + 8 + r() * 18; else if (side === 1) y = y0 + 486 + r() * 18;
      else if (side === 2) x = x0 + 8 + r() * 18; else x = x0 + 486 + r() * 18;
      g.strokeStyle = `rgba(225,220,205,${(0.08 + r() * 0.16).toFixed(2)})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() * 70 - 35), y + (r() * 10 - 5)); g.stroke();
    }
    for (const bx of [x0 + 22, x0 + 490]) for (const by of [y0 + 22, y0 + 490]) {
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(bx + 1, by + 1, 5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(195,195,180,.45)'; g.beginPath(); g.arc(bx, by, 4, 0, TAU); g.fill();
    }
  }
  for (let i = 0; i < 50; i++) {
    const x = r() * 1024, y = r() * 1024, len = 30 + r() * 160, a = (r() - 0.5) * 1.2;
    g.strokeStyle = r() < 0.5 ? `rgba(225,220,205,${(r() * 0.07).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.14).toFixed(3)})`;
    g.lineWidth = r() < 0.8 ? 1 : 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const x = r() * 1024, y = r() * 1024;
    const rg = g.createRadialGradient(x, y, 4, x, y, 60 + r() * 90);
    rg.addColorStop(0, `rgba(6,10,14,${(0.10 + r() * 0.12).toFixed(2)})`); rg.addColorStop(1, 'rgba(6,10,14,0)');
    g.fillStyle = rg; g.fillRect(x - 160, y - 160, 320, 320);
  }
  return c;
}
function floorRoughCanvas() {
  const [c, g] = C(512, 512);
  const r = mulberry(77);
  g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    const x = r() * 512, y = r() * 512, rad = 20 + r() * 90;
    const v = r() < 0.5 ? 110 + Math.floor(r() * 50) : 160 + Math.floor(r() * 60);
    const rg = g.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, `rgba(${v},${v},${v},.5)`); rg.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 26; i++) {
    const v = r() < 0.5 ? 85 : 205;
    g.strokeStyle = `rgba(${v},${v},${v},.35)`; g.lineWidth = 1 + r() * 3;
    const x = r() * 512, y = r() * 512, len = 30 + r() * 140, a = (r() - 0.5) * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  return c;
}
function wallCanvas() {
  const [c, g] = C(1024, 1024);
  const r = mulberry(21);
  g.fillStyle = '#252e2a'; g.fillRect(0, 0, 1024, 1024);
  for (let x = 0; x < 1024; x += 256) {
    const lg = g.createLinearGradient(x, 0, x + 256, 0);
    lg.addColorStop(0, 'rgba(255,255,255,.07)'); lg.addColorStop(0.1, 'rgba(255,255,255,.015)');
    lg.addColorStop(0.85, 'rgba(0,0,0,.03)'); lg.addColorStop(1, 'rgba(0,0,0,.3)');
    g.fillStyle = lg; g.fillRect(x, 0, 256, 1024);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - 3, 0, 6, 1024);
    g.fillStyle = 'rgba(205,205,190,.14)'; g.fillRect(x + 3, 0, 2, 1024);
    for (let y = 36; y < 1024; y += 128) {
      g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x + 22, y + 1, 4, 0, TAU); g.fill();
      g.fillStyle = 'rgba(200,195,180,.3)'; g.beginPath(); g.arc(x + 22, y, 3, 0, TAU); g.fill();
    }
  }
  for (const y of [0, 341, 682]) {
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, y, 1024, 5);
    g.fillStyle = 'rgba(205,200,185,.12)'; g.fillRect(0, y + 5, 1024, 2);
  }
  for (let x = 0; x < 1024; x += 256) for (const y0 of [44, 385, 726]) {
    const rg = g.createLinearGradient(0, y0, 0, y0 + 250);
    rg.addColorStop(0, 'rgba(255,255,255,.05)'); rg.addColorStop(0.12, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(0,0,0,.16)');
    g.fillStyle = rg; g.fillRect(x + 28, y0, 200, 250);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(x + 28, y0, 200, 250);
    g.strokeStyle = 'rgba(205,200,185,.08)'; g.lineWidth = 1; g.strokeRect(x + 31, y0 + 3, 196, 244);
  }
  g.font = '900 44px "Arial Narrow", Arial, sans-serif';
  g.fillStyle = 'rgba(225,215,195,.10)';
  g.fillText('F-02', 64, 480); g.fillText('NO STEP', 580, 812); g.fillText('B-02', 320, 140);
  g.fillStyle = 'rgba(200,150,86,.2)'; g.fillRect(66, 500, 90, 10);
  for (let i = 0; i < 70; i++) {
    const x = r() * 1024, y = r() * 1024, len = 20 + r() * 120, a = (r() - 0.5) * 1.4;
    g.strokeStyle = r() < 0.5 ? `rgba(225,215,195,${(r() * 0.08).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.16).toFixed(3)})`;
    g.lineWidth = r() < 0.8 ? 1 : 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = r() * 1024, y = r() * 1024;
    const rg = g.createRadialGradient(x, y, 4, x, y, 50 + r() * 80);
    rg.addColorStop(0, `rgba(5,9,14,${(0.08 + r() * 0.12).toFixed(2)})`); rg.addColorStop(1, 'rgba(5,9,14,0)');
    g.fillStyle = rg; g.fillRect(x - 140, y - 140, 280, 280);
  }
  return c;
}
function wallRoughCanvas() {
  const [c, g] = C(512, 512);
  const r = mulberry(31);
  g.fillStyle = '#ababab'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 50; i++) {
    const x = r() * 512, y = r() * 512, rad = 20 + r() * 80;
    const v = r() < 0.5 ? 125 + Math.floor(r() * 40) : 175 + Math.floor(r() * 55);
    const rg = g.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, `rgba(${v},${v},${v},.5)`); rg.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 30; i++) {
    const v = r() < 0.5 ? 95 : 210;
    g.strokeStyle = `rgba(${v},${v},${v},.3)`; g.lineWidth = 1 + r() * 3;
    const x = r() * 512, y = r() * 512, len = 20 + r() * 120, a = (r() - 0.5) * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  return c;
}
function slatsCanvas() {
  const [c, g] = C(512, 512);
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#2c3330'); grd.addColorStop(0.5, '#202624'); grd.addColorStop(1, '#282f2c');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
  for (let y = 14; y < 512; y += 42) {
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y, 512, 4);
    g.fillStyle = 'rgba(205,205,190,.14)'; g.fillRect(0, y + 4, 512, 2);
    g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, y + 6, 512, 28);
  }
  const r = mulberry(31);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = `rgba(220,220,210,${(r() * 0.05).toFixed(3)})`;
    g.beginPath(); g.ellipse(r() * 512, r() * 512, r() * 70 + 20, r() * 10 + 4, 0, 0, TAU); g.fill();
  }
  g.fillStyle = 'rgba(200,200,185,.32)';
  for (let y = 30; y < 512; y += 84) for (const x of [18, 494]) { g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); }
  return c;
}
function chevronCanvas() {
  const [c, g] = C(256, 64);
  g.fillStyle = '#1b1d1b'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#8a7a49';
  for (let x = -64; x < 320; x += 64) {
    g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 28, 64); g.lineTo(x + 60, 0); g.lineTo(x + 32, 0); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(235,220,190,.08)';
  for (let x = -64; x < 320; x += 64) {
    g.beginPath(); g.moveTo(x + 2, 8); g.lineTo(x + 30, 8); g.lineTo(x + 56, 0); g.lineTo(x + 52, 0); g.lineTo(x + 28, 8); g.lineTo(x + 6, 8); g.closePath(); g.fill();
  }
  const r = mulberry(5);
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1;
  for (let i = 0; i < 12; i++) { const x = r() * 256, y = r() * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 26 - 13, y + r() * 8 - 4); g.stroke(); }
  return c;
}
function podiumCanvas() {
  const [c, g] = C(512, 512);
  const cx = 256, cy = 256;
  g.fillStyle = '#161a18'; g.fillRect(0, 0, 512, 512);
  const rg = g.createRadialGradient(cx, cy, 8, cx, cy, 252);
  rg.addColorStop(0, '#333a36'); rg.addColorStop(0.5, '#232825'); rg.addColorStop(0.82, '#171a18'); rg.addColorStop(1, '#3a403c');
  g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, 252, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(200,190,165,.35)'; g.lineWidth = 3;
  for (const r of [242, 152, 74]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
  g.strokeStyle = 'rgba(240,228,205,.75)'; g.lineWidth = 5;
  g.beginPath(); g.arc(cx, cy, 226, 0, TAU); g.stroke();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU + (i % 2) * 0.05;
    const r1 = 152 + (i % 3) * 9, r2 = 212, w = 0.036;
    g.fillStyle = i % 4 === 0 ? 'rgba(230,238,240,.6)' : 'rgba(180,195,200,.35)';
    g.beginPath();
    g.moveTo(cx + Math.cos(a - w) * r1, cy + Math.sin(a - w) * r1);
    g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    g.lineTo(cx + Math.cos(a + w) * r1, cy + Math.sin(a + w) * r1);
    g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(235,225,205,.65)'; g.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18); g.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); g.stroke();
  }
  g.fillStyle = '#c98a4e';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    g.save(); g.translate(cx + Math.cos(a) * 188, cy + Math.sin(a) * 188); g.rotate(a + Math.PI / 2); g.fillRect(-10, -3, 20, 6); g.restore();
  }
  return c;
}
function turntableCanvas() {
  const [c, g] = C(512, 512);
  const cx = 256, cy = 256;
  g.fillStyle = '#141816'; g.fillRect(0, 0, 512, 512);
  const rg = g.createRadialGradient(cx, cy, 6, cx, cy, 254);
  rg.addColorStop(0, '#353b37'); rg.addColorStop(0.55, '#252a27'); rg.addColorStop(0.8, '#1d211f'); rg.addColorStop(1, '#3c423e');
  g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, 254, 0, TAU); g.fill();
  for (let i = 0; i < 44; i++) {
    const a0 = (i / 44) * TAU, a1 = a0 + (TAU / 44) * 0.62;
    g.fillStyle = i % 2 ? '#4a504b' : '#1f2422';
    g.beginPath(); g.arc(cx, cy, 250, a0, a1); g.arc(cx, cy, 192, a1, a0, true); g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 4;
  for (const r of [252, 191, 122]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
  g.strokeStyle = 'rgba(200,195,180,.25)'; g.lineWidth = 2;
  for (const r of [247, 196, 126]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
  const inner = g.createRadialGradient(cx - 30, cy - 30, 8, cx, cy, 120);
  inner.addColorStop(0, '#3c423e'); inner.addColorStop(1, '#1c211f');
  g.fillStyle = inner; g.beginPath(); g.arc(cx, cy, 120, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(200,190,170,.35)'; g.lineWidth = 2;
  for (const r of [104, 82, 34]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
  g.strokeStyle = '#d8cfb8'; g.lineWidth = 6;
  for (const [a0, a1] of [[0.35, 0.9], [2.44, 2.98], [4.55, 5.1]]) { g.beginPath(); g.arc(cx, cy, 164, a0, a1); g.stroke(); }
  g.strokeStyle = '#c98a4e'; g.lineWidth = 6;
  g.beginPath(); g.arc(cx, cy, 164, 1.55, 1.82); g.stroke();
  g.fillStyle = 'rgba(220,210,190,.4)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.1;
    g.save(); g.translate(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92); g.rotate(a + Math.PI / 2);
    g.fillRect(-2, -9, 4, 18); g.restore();
  }
  g.strokeStyle = 'rgba(228,220,200,.7)'; g.lineWidth = 4;
  poly(g, [[cx, cy - 26], [cx + 18, cy + 16], [cx, cy + 6], [cx - 18, cy + 16]], 'rgba(180,175,158,.35)', 'rgba(228,220,200,.7)', 3);
  return c;
}
function drawWolf(g, tx, ty, s, glow, shieldFill) {
  g.save(); g.translate(tx, ty); g.scale(s, s);
  poly(g, [[256, 34], [452, 122], [452, 392], [256, 478], [60, 392], [60, 122]], shieldFill || 'rgba(8,15,24,.82)', glow ? '#b9995e' : '#e2ddd2', 7);
  poly(g, [[256, 66], [418, 140], [418, 378], [256, 446], [94, 378], [94, 140]], null, 'rgba(210,205,190,.35)', 3);
  poly(g, [[154, 126], [200, 192], [134, 208]], '#e6e1d6');
  poly(g, [[358, 126], [312, 192], [378, 208]], '#e6e1d6');
  poly(g, [[170, 152], [198, 188], [160, 196]], '#9aa6a2');
  poly(g, [[342, 152], [314, 188], [352, 196]], '#9aa6a2');
  poly(g, [[256, 178], [204, 196], [160, 252], [200, 236], [256, 250], [312, 236], [352, 252], [308, 196]], '#eeeae0');
  poly(g, [[160, 252], [184, 326], [238, 388], [256, 420], [274, 388], [328, 326], [352, 252], [312, 236], [256, 250], [200, 236]], '#d6d2c8');
  poly(g, [[160, 252], [122, 288], [176, 302]], '#c2bdb1');
  poly(g, [[352, 252], [390, 288], [336, 302]], '#c2bdb1');
  poly(g, [[238, 388], [210, 434], [256, 406]], '#d6d2c8');
  poly(g, [[274, 388], [302, 434], [256, 406]], '#d6d2c8');
  poly(g, [[256, 308], [232, 352], [256, 402], [280, 352]], '#9fa6a0');
  poly(g, [[244, 350], [268, 350], [256, 372]], '#1c1e1c');
  g.lineWidth = 4; g.strokeStyle = 'rgba(25,28,26,.8)';
  g.beginPath(); g.moveTo(256, 372); g.lineTo(256, 392); g.stroke();
  g.beginPath(); g.moveTo(256, 392); g.lineTo(240, 398); g.moveTo(256, 392); g.lineTo(272, 398); g.stroke();
  g.shadowColor = '#ffb26e'; g.shadowBlur = 12;
  poly(g, [[192, 276], [236, 268], [230, 288], [198, 294]], '#e0a060');
  poly(g, [[320, 276], [276, 268], [282, 288], [314, 294]], '#e0a060');
  g.shadowBlur = 0;
  g.restore();
}
function crestCanvas() {
  const [c, g] = C(512, 512);
  drawWolf(g, 0, 0, 1, true);
  return c;
}
function arcText(g, text, cx, cy, r, a0, a1, size, color, bottom) {
  g.save();
  g.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i / (n - 1));
    g.save();
    g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.rotate(a + (bottom ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(text[i], 0, 0);
    g.restore();
  }
  g.restore();
}
function floorEmblemCanvas() {
  const [c, g] = C(512, 512);
  const cx = 256, cy = 256;
  g.strokeStyle = 'rgba(232,224,206,.82)'; g.lineWidth = 8;
  g.beginPath(); g.arc(cx, cy, 244, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(232,224,206,.45)'; g.lineWidth = 4;
  g.beginPath(); g.arc(cx, cy, 220, 0, TAU); g.stroke();
  g.beginPath(); g.arc(cx, cy, 180, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(232,224,206,.35)'; g.lineWidth = 3;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const r1 = i % 4 === 0 ? 224 : 232;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * 242, cy + Math.sin(a) * 242); g.stroke();
  }
  arcText(g, 'IRONHOWL', cx, cy, 200, -Math.PI * 0.85, -Math.PI * 0.15, 40, 'rgba(240,232,215,.92)', false);
  arcText(g, 'FROSTLINE DIVISION', cx, cy, 200, Math.PI * 0.86, Math.PI * 0.14, 31, 'rgba(205,160,100,.9)', true);
  drawWolf(g, cx - 122, cy - 122, 0.48, false, 'rgba(12,16,14,.35)');
  return c;
}
function textCanvas(main, sub) {
  const [c, g] = C(1024, 256);
  g.clearRect(0, 0, 1024, 256);
  g.fillStyle = '#c7ae82'; g.font = '700 27px "Arial Narrow", Arial, sans-serif';
  g.fillText(sub, 12, 40);
  let size = 150, sp = 14;
  g.font = `900 ${size}px Impact, "Arial Narrow", Arial, sans-serif`;
  let total = 0; for (const ch of main) total += g.measureText(ch).width + sp;
  total -= sp;
  if (total > 990) { const k = 990 / total; size = Math.floor(size * k); sp = Math.max(4, sp * k); g.font = `900 ${size}px Impact, "Arial Narrow", Arial, sans-serif`; }
  g.save();
  g.fillStyle = '#efeadf'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14;
  let x = 10;
  for (const ch of main) { g.fillText(ch, x, 196); x += g.measureText(ch).width + sp; }
  g.restore();
  g.fillStyle = '#b9995e'; g.fillRect(10, 222, 400, 9);
  g.fillStyle = '#c07a3f'; g.fillRect(420, 222, 76, 9);
  g.fillStyle = 'rgba(220,210,190,.25)'; g.fillRect(506, 222, 380, 9);
  return c;
}
function smallLabelCanvas(text) {
  const [c, g] = C(512, 128);
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = '#c07a3f'; g.fillRect(6, 14, 8, 96);
  g.fillStyle = '#e8e2d4'; g.font = '800 62px "Arial Narrow", Arial, sans-serif';
  g.fillText(text, 28, 86);
  return c;
}
function slotMarkerCanvas() {
  const [c, g] = C(512, 128);
  g.clearRect(0, 0, 512, 128);
  function rr(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(236,229,214,.8)'; g.lineWidth = 6; rr(12, 16, 488, 96, 14); g.stroke();
  g.globalAlpha = 0.45; g.lineWidth = 3; rr(28, 32, 456, 64, 8); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = 'rgba(236,229,214,.75)';
  for (const [x, d] of [[58, 1], [454, -1]]) {
    g.beginPath(); g.moveTo(x, 44); g.lineTo(x + d * 20, 64); g.lineTo(x, 84); g.lineTo(x + d * 9, 64); g.closePath(); g.fill();
  }
  g.fillStyle = '#e8e2d4'; g.fillRect(248, 56, 16, 4); g.fillRect(254, 50, 4, 16);
  g.strokeStyle = 'rgba(230,220,200,.28)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(150, 64); g.lineTo(210, 64); g.moveTo(302, 64); g.lineTo(362, 64); g.stroke();
  return c;
}
function pawCanvas() {
  const [c, g] = C(256, 256);
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#1a1d1b'; g.beginPath(); g.arc(128, 128, 118, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(235,225,205,.5)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 108, 0, TAU); g.stroke();
  g.fillStyle = '#e6dcc8'; g.shadowBlur = 0;
  g.beginPath(); g.ellipse(128, 156, 34, 28, 0, 0, TAU); g.fill();
  for (const [x, y, r, rot] of [[88, 120, 13, -0.3], [116, 96, 13, -0.1], [146, 96, 13, 0.1], [172, 120, 13, 0.3]]) {
    g.beginPath(); g.ellipse(x, y, r * 0.75, r * 1.25, rot, 0, TAU); g.fill();
  }
  return c;
}
function glowCanvas() {
  const [c, g] = C(256, 256);
  const rg = g.createRadialGradient(128, 128, 4, 128, 128, 126);
  rg.addColorStop(0, 'rgba(255,255,255,.95)'); rg.addColorStop(0.35, 'rgba(255,255,255,.5)'); rg.addColorStop(0.7, 'rgba(255,255,255,.14)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  return c;
}
function skyCanvas() {
  const [c, g] = C(1024, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#162433'); gr.addColorStop(0.32, '#33495c'); gr.addColorStop(0.46, '#7b94a3');
  gr.addColorStop(0.5, '#c9d3d2'); gr.addColorStop(0.55, '#9da6a2'); gr.addColorStop(0.8, '#4e5854'); gr.addColorStop(1, '#2a302d');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  return c;
}
function steelCanvas() {
  const [c, g] = C(256, 256);
  const r = mulberry(41);
  g.fillStyle = '#ced0cb'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${(r() * 0.08).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.08).toFixed(3)})`;
    g.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 26; i++) {
    const v = r() < 0.5 ? '255,255,255' : '0,0,0';
    g.strokeStyle = `rgba(${v},${(0.05 + r() * 0.10).toFixed(2)})`; g.lineWidth = 1;
    const x = r() * 256, y = r() * 256, len = 20 + r() * 90, a = (r() - 0.5) * 0.9;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = r() * 256, y = r() * 256, rad = 14 + r() * 40;
    const rg = g.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, `rgba(26,30,28,${(0.06 + r() * 0.10).toFixed(2)})`); rg.addColorStop(1, 'rgba(26,30,28,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return c;
}
function steelRoughCanvas() {
  const [c, g] = C(256, 256);
  const r = mulberry(43);
  g.fillStyle = '#8f8f8f'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    const x = r() * 256, y = r() * 256, rad = 12 + r() * 46;
    const v = r() < 0.5 ? 95 + Math.floor(r() * 40) : 160 + Math.floor(r() * 60);
    const rg = g.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, `rgba(${v},${v},${v},.5)`); rg.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 30; i++) {
    const v = r() < 0.5 ? 80 : 190;
    g.strokeStyle = `rgba(${v},${v},${v},.35)`; g.lineWidth = 1 + r() * 2;
    const x = r() * 256, y = r() * 256, len = 12 + r() * 70, a = (r() - 0.5) * 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  return c;
}
function iceCanvas() {
  return C(8, 8)[0];
}
function deckCanvas() {
  const [c, g] = C(1024, 1024);
  const r = mulberry(61);
  const P = 256;
  g.fillStyle = '#69706a'; g.fillRect(0, 0, 1024, 1024);
  for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
    const x0 = px * P, y0 = py * P;
    const tone = 104 + Math.floor(r() * 20);
    g.fillStyle = `rgb(${tone + Math.floor((r() - 0.5) * 8)},${tone + 4},${tone - 2})`;
    g.fillRect(x0, y0, P, P);
    // rolled steel grain
    for (let i = 0; i < 120; i++) {
      const y = y0 + r() * P, x = x0 + r() * P, len = 12 + r() * 90;
      g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${(r() * 0.05).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.07).toFixed(3)})`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 3); g.stroke();
    }
    // edge wear and scuffs
    for (let i = 0; i < 14; i++) {
      const side = Math.floor(r() * 4);
      let x = x0 + 8 + r() * (P - 16), y = y0 + 8 + r() * (P - 16);
      if (side === 0) y = y0 + 5 + r() * 12; else if (side === 1) y = y0 + P - 5 - r() * 12;
      else if (side === 2) x = x0 + 5 + r() * 12; else x = x0 + P - 5 - r() * 12;
      g.strokeStyle = r() < 0.5 ? `rgba(214,216,206,${(0.08 + r() * 0.10).toFixed(2)})` : `rgba(20,24,22,${(0.10 + r() * 0.12).toFixed(2)})`;
      g.lineWidth = 1 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() * 26 - 13), y + (r() * 10 - 5)); g.stroke();
    }
    // oil stains
    for (let i = 0; i < 4; i++) {
      const x = x0 + r() * P, y = y0 + r() * P, rad = 18 + r() * 44;
      const rg = g.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, `rgba(18,22,20,${(0.06 + r() * 0.08).toFixed(2)})`); rg.addColorStop(1, 'rgba(18,22,20,0)');
      g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  // recessed panel seams with lit lip and rivet rows on top
  for (let p = 0; p < 4; p++) {
    const q = p * P;
    g.fillStyle = 'rgba(9,12,10,.9)'; g.fillRect(q, 0, 4, 1024); g.fillRect(0, q, 1024, 4);
    g.fillStyle = 'rgba(228,230,222,.20)'; g.fillRect(q + 4, 0, 2, 1024); g.fillRect(0, q + 4, 1024, 2);
    for (let i = 16; i < 1024; i += 32) {
      for (const [x, y] of [[q + 2, i], [i, q + 2]]) {
        g.fillStyle = 'rgba(8,10,9,.75)'; g.beginPath(); g.arc(x + 0.8, y + 0.8, 3.6, 0, TAU); g.fill();
        g.fillStyle = '#8b928a'; g.beginPath(); g.arc(x, y, 2.9, 0, TAU); g.fill();
        g.fillStyle = 'rgba(238,240,232,.65)'; g.beginPath(); g.arc(x - 0.9, y - 0.9, 1.0, 0, TAU); g.fill();
      }
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * 1024, y = r() * 1024, len = 30 + r() * 150, a = (r() - 0.5) * 1.1;
    g.strokeStyle = r() < 0.5 ? `rgba(225,228,218,${(r() * 0.08).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.14).toFixed(3)})`;
    g.lineWidth = r() < 0.8 ? 1 : 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  return c;
}
function deckRoughCanvas() {
  const [c, g] = C(512, 512);
  const r = mulberry(67);
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 512, 512);
  for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
    const v = 132 + Math.floor(r() * 34);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(px * 128, py * 128, 128, 128);
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * 512, y = r() * 512, rad = 10 + r() * 46;
    const v = r() < 0.5 ? 96 + Math.floor(r() * 30) : 176 + Math.floor(r() * 44);
    const rg = g.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, `rgba(${v},${v},${v},.45)`); rg.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let p = 0; p < 4; p++) {
    const q = p * 128;
    g.fillStyle = 'rgba(225,225,225,.75)'; g.fillRect(q, 0, 3, 512); g.fillRect(0, q, 512, 3);
  }
  for (let i = 0; i < 40; i++) {
    const v = r() < 0.5 ? 82 : 198;
    g.strokeStyle = `rgba(${v},${v},${v},.4)`; g.lineWidth = 1 + r() * 2;
    const x = r() * 512, y = r() * 512, len = 14 + r() * 80, a = (r() - 0.5) * 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  return c;
}
function deckHeightCanvas() {
  const [c, g] = C(512, 512);
  const r = mulberry(63);
  const P = 128;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const x = r() * 512, y = r() * 512, v = 118 + Math.floor(r() * 18);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1 + r() * 3, 1);
  }
  for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
    const x0 = px * P, y0 = py * P;
    const rg = g.createLinearGradient(x0, y0, x0 + P, y0 + P);
    rg.addColorStop(0, 'rgba(0,0,0,.07)'); rg.addColorStop(0.5, 'rgba(255,255,255,.06)'); rg.addColorStop(1, 'rgba(0,0,0,.08)');
    g.fillStyle = rg; g.fillRect(x0, y0, P, P);
  }
  for (let p = 0; p < 4; p++) {
    const q = p * P;
    g.fillStyle = '#1c1c1c'; g.fillRect(q, 0, 3, 512); g.fillRect(0, q, 512, 3);
    g.fillStyle = '#a8a8a8'; g.fillRect(q + 3, 0, 2, 512); g.fillRect(0, q + 3, 512, 2);
    for (let i = 8; i < 512; i += 16) {
      for (const [x, y] of [[q + 1, i], [i, q + 1]]) {
        const rg = g.createRadialGradient(x, y, 0.4, x, y, 3);
        rg.addColorStop(0, '#f2f2f2'); rg.addColorStop(0.65, '#aaaaaa'); rg.addColorStop(1, 'rgba(90,90,90,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill();
      }
    }
  }
  return c;
}
function normalMapFromCanvas(heightCanvas, strength) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, g] = C(w, h);
  const out = g.createImageData(w, h), d = out.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
    const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const nx = -dx, ny = -dy, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * w + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255;
    d[i + 2] = (nz / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return c;
}

// ---------- build textures & materials ----------
const floorTex = T(floorCanvas(), 4.0, 4.0);
const floorRoughTex = TR(floorRoughCanvas(), 4.0, 4.0);
const wallTex = T(wallCanvas(), 3.2, 1.6);
const wallRoughTex = TR(wallRoughCanvas(), 3.2, 1.6);
const steelMap = T(steelCanvas(), 2, 2);
const steelRoughTex = TR(steelRoughCanvas(), 2, 2);
const slatsTex = T(slatsCanvas(), 1, 1, true);
const podiumTex = T(podiumCanvas(), 1, 1, true);
const turntableTex = T(turntableCanvas(), 1, 1, true);
const glowTex = T(glowCanvas(), 1, 1, true);
const skyTex = T(skyCanvas(), 1, 1, true);
const deckTex = T(deckCanvas(), 5, 5);
const deckRoughTex = TR(deckRoughCanvas(), 5, 5);
const deckNormalTex = TR(normalMapFromCanvas(deckHeightCanvas(), 2.0), 5, 5);
const chevCan = chevronCanvas();

const M_FLOOR = new THREE.MeshStandardMaterial({ map: floorTex, roughnessMap: floorRoughTex, roughness: 1.0, metalness: 0.3 });
const M_WALL = new THREE.MeshStandardMaterial({ map: wallTex, roughnessMap: wallRoughTex, roughness: 1.0, metalness: 0.25 });
const M_DECK = new THREE.MeshStandardMaterial({ map: deckTex, roughnessMap: deckRoughTex, normalMap: deckNormalTex, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1.0, metalness: 0.32 });
const M_LAMP_SHADE = new THREE.MeshStandardMaterial({ color: 0x4a524e, map: steelMap, roughnessMap: steelRoughTex, roughness: 0.62, metalness: 0.6, side: THREE.DoubleSide });
const M_STEEL_D = new THREE.MeshStandardMaterial({ color: 0x4a524e, map: steelMap, roughnessMap: steelRoughTex, roughness: 0.95, metalness: 0.55 });
const M_STEEL_M = new THREE.MeshStandardMaterial({ color: 0x6e7770, map: steelMap, roughnessMap: steelRoughTex, roughness: 0.9, metalness: 0.5 });
const M_STEEL_L = new THREE.MeshStandardMaterial({ color: 0xa3aaa3, map: steelMap, roughnessMap: steelRoughTex, roughness: 0.78, metalness: 0.6 });
const M_ICE = new THREE.MeshStandardMaterial({ color: 0xd6dee0, roughness: 0.4, metalness: 0.1, emissive: 0x18231f, emissiveIntensity: 0.25 });
const M_ICE_BRIGHT = new THREE.MeshStandardMaterial({ color: 0xeef0ec, roughness: 0.3, metalness: 0.06, emissive: 0x2a332c, emissiveIntensity: 0.25 });
const M_CYAN = new THREE.MeshBasicMaterial({ color: 0xf5dfbf, toneMapped: false });
const M_EMBER = new THREE.MeshBasicMaterial({ color: 0xffb26e, toneMapped: false });
const M_BLUE = new THREE.MeshBasicMaterial({ color: 0x4b544f });
const M_COOL = new THREE.MeshBasicMaterial({ color: 0xfff0d8, toneMapped: false });
const M_DEEP = new THREE.MeshBasicMaterial({ color: 0x07090a });
const M_RIG = new THREE.MeshBasicMaterial({ color: 0x1a1e1c });
const M_FLOE = new THREE.MeshStandardMaterial({ color: 0xd6dee0, roughness: 0.5, metalness: 0.02 });
const M_SLOT = new THREE.MeshBasicMaterial({ map: T(slotMarkerCanvas(), 1, 1, true), transparent: true, depthWrite: false, toneMapped: false });

// ---------- merge helper ----------
const M = new THREE.Matrix4();
const mStack = [];
const buckets = new Map();
function push(m) { mStack.push(M.clone()); M.multiply(m); }
function pop() { M.copy(mStack.pop()); }
function lm(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')), new THREE.Vector3(sx, sy, sz));
  return m;
}
function addGeo(geo, mat, local) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(local ? M.clone().multiply(local) : M);
  let a = buckets.get(mat); if (!a) { a = []; buckets.set(mat, a); }
  a.push(g);
}
const box = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => addGeo(new THREE.BoxGeometry(w, h, d), mat, lm(x, y, z, rx, ry, rz));
const cyl = (rt, rb, h, seg, x, y, z, mat, rx = 0, ry = 0, rz = 0) => addGeo(new THREE.CylinderGeometry(rt, rb, h, seg), mat, lm(x, y, z, rx, ry, rz));
const torus = (r, t, rseg, tseg, x, y, z, mat, rx = Math.PI / 2, ry = 0, rz = 0) => addGeo(new THREE.TorusGeometry(r, t, rseg, tseg), mat, lm(x, y, z, rx, ry, rz));
function lathe(pts, seg, x, y, z, mat, ry = 0) {
  addGeo(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), mat, lm(x, y, z, 0, ry, 0));
}
function beam(a, b, r, mat, seg = 6) {
  const p1 = new THREE.Vector3(a[0], a[1], a[2]), p2 = new THREE.Vector3(b[0], b[1], b[2]);
  const d = p2.clone().sub(p1), len = d.length(), mid = p1.clone().add(p2).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  addGeo(new THREE.CylinderGeometry(r, r, len, seg), mat, m);
}
function addDecal(canvas, w, h, x, y, z, rx = 0, ry = 0, opts = {}) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  if (opts.flipX) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
  const mat = new THREE.MeshBasicMaterial({
    map: t, transparent: true, depthWrite: false, toneMapped: false,
    opacity: opts.opacity == null ? 1 : opts.opacity,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'XYZ');
  m.renderOrder = opts.order || 2;
  scene.add(m);
  return m;
}
function glowPlane(size, x, z, color, opacity) {
  if (LOW_FX) return null; // ?lowfx=1: skip the additive floor-glow overdraw planes
  const mm = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({
    map: glowTex, color: 0xffc796, transparent: true, opacity: opacity * 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  }));
  mm.rotation.x = -Math.PI / 2; mm.position.set(x, 0.028, z); mm.renderOrder = 1;
  scene.add(mm);
  return mm;
}

// ---------- floor & room shell ----------
// Fares 24 Dec: studio too long, rack too far. Far wall 5 m closer, room
// shorter, ceiling 1.41 m taller, rack 2.78 m closer; anchors, podium, pet
// pad, turntable, operative z=8.0 and the camera numbers untouched.
const FAR_Z = -4.0;
const BACK_Z = 13.6;
const ROOM_LEN = BACK_Z - (FAR_Z - 0.5);
const ROOM_MID = (BACK_Z + FAR_Z - 0.5) / 2;
const WALL_H = 8.35;
const CEIL_Y = 8.2;
const CEIL_DY = CEIL_Y - 6.79;
const OPEN_H = WALL_H - 1.6;
const RACK_Z = 3.0;
const RACK_DZ = RACK_Z - 0.22;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(22.4, ROOM_LEN), M_FLOOR);
floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, ROOM_MID); scene.add(floor);

const chevMat = (rx, ry) => new THREE.MeshBasicMaterial({ map: T(chevCan, rx, ry) });
function chevStrip(w, h, x, z, rx, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), chevMat(rx, ry));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.022, z); scene.add(m);
  return m;
}
chevStrip(11.0, 0.55, 0, FAR_Z + 0.65, 12, 1);      // opening threshold
chevStrip(0.42, 9.4, -3.65, 0.8, 1, 16);   // left hazard lane
chevStrip(0.42, 9.4, 3.65, 0.8, 1, 16);    // right hazard lane
chevStrip(0.4, 10.0, -9.7, 2.2, 1, 14);      // wall edge left (past the bay door)
chevStrip(0.4, 16.0, 9.7, 1.5, 1, 18);       // wall edge right
// ribbed deck hatch plates
const plates = [[7.9, 3.4, 2.9, 2.3], [7.9, 6.4, 2.9, 2.3], [-8.6, 7.4, 2.4, 2.6], [5.2, 9.2, 3.2, 2.0]];
for (const [x, z, w, d] of plates) {
  box(w, 0.03, d, x, 0.016, z, M_STEEL_M);
  const n = Math.max(3, Math.round(d / 0.44));
  for (let i = 0; i < n; i++) box(w * 0.86, 0.024, 0.075, x, 0.038, z - d / 2 + (i + 0.5) * (d / n), M_STEEL_D);
  box(w + 0.14, 0.02, 0.1, x, 0.011, z - d / 2 - 0.04, M_STEEL_D);
  box(w + 0.14, 0.02, 0.1, x, 0.011, z + d / 2 + 0.04, M_STEEL_D);
  box(0.1, 0.02, d, x - w / 2 - 0.04, 0.011, z, M_STEEL_D);
  box(0.1, 0.02, d, x + w / 2 + 0.04, 0.011, z, M_STEEL_D);
}

// walls
const WALL_X = 10.5;
box(0.6, WALL_H, ROOM_LEN, -WALL_X, WALL_H / 2, ROOM_MID, M_WALL);
box(0.6, WALL_H, ROOM_LEN, WALL_X, WALL_H / 2, ROOM_MID, M_WALL);
box(4.6, WALL_H, 0.5, -7.9, WALL_H / 2, FAR_Z - 0.25, M_WALL);
box(4.6, WALL_H, 0.5, 7.9, WALL_H / 2, FAR_Z - 0.25, M_WALL);
box(11.2, 1.6, 0.5, 0, OPEN_H + 0.8, FAR_Z - 0.25, M_WALL);
box(22.4, 0.5, ROOM_LEN, 0, CEIL_Y + 0.40, ROOM_MID, M_WALL);
// wall ribs, rails, skirting
// Fares 24 Dec 15:19: z-fighting at the bottom of the side walls. The skirting
// board and the five ribs per side put their room-facing face on the same
// plane (x = +-9.91, 0 mm apart, y 0-0.4 at every rib); the rail and the two
// bay-door posts also shared x = +-9.96 at y 2.5. Skirting now stands 12 cm
// proud of the ribs (front 9.79); the rail is 4 cm off the posts (front 10.0).
for (const s of [-1, 1]) {
  for (const z of [-3.4, 0.2, 3.8, 7.4, 11.0]) box(0.28, WALL_H - 0.02, 0.5, s * 10.05, (WALL_H - 0.02) / 2, z, M_STEEL_M);
  box(0.16, 0.32, 18.1, s * 10.08, 2.5, ROOM_MID, M_STEEL_M);
  box(0.26, 0.4, 18.5, s * 9.92, 0.2, ROOM_MID, M_STEEL_D);
}
// ---------- ceiling: panelled deck, steel trusses, purlins, duct, conduit, hanging downlights ----------
const ceilDeck = new THREE.Mesh(new THREE.PlaneGeometry(22.4, ROOM_LEN), M_DECK);
ceilDeck.rotation.x = Math.PI / 2; ceilDeck.position.set(0, CEIL_Y, ROOM_MID); scene.add(ceilDeck);

// ceiling rig rides this lift and keeps its local numbers
push(lm(0, CEIL_DY, 0));
const TRUSS_Z = [-3.4, 0.2, 3.8, 7.4, 11.0];
// longitudinal purlins running front-to-back under the deck (small I-section)
for (const x of [-8.4, -5.6, -2.8, 0, 2.8, 5.6, 8.4]) {
  box(0.15, 0.03, 18.0, x, 6.755, 4.5, M_STEEL_M);
  box(0.045, 0.10, 18.0, x, 6.69, 4.5, M_STEEL_D);
  box(0.15, 0.03, 18.0, x, 6.625, 4.5, M_STEEL_M);
}
// cross trusses: I-beam profile, web stiffeners, wall gussets, bolt rows
for (const z of TRUSS_Z) {
  box(21.0, 0.06, 0.44, 0, 6.60, z, M_STEEL_M);
  box(21.0, 0.22, 0.08, 0, 6.46, z, M_STEEL_D);
  box(21.0, 0.08, 0.38, 0, 6.31, z, M_STEEL_D);
  for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) box(0.055, 0.2, 0.2, x, 6.46, z, M_STEEL_D);
  for (const s of [-1, 1]) {
    box(0.5, 0.34, 0.07, s * 9.95, 6.45, z, M_STEEL_D);
    for (let i = 0; i < 3; i++) {
      const bx = s * (9.72 + i * 0.16);
      for (const by of [6.4, 6.53]) {
        cyl(0.036, 0.036, 0.05, 6, bx, by, z + 0.055, M_STEEL_L, Math.PI / 2, 0, 0);
        cyl(0.036, 0.036, 0.05, 6, bx, by, z - 0.055, M_STEEL_L, Math.PI / 2, 0, 0);
      }
    }
  }
  for (const x of [-8.4, -5.6, -2.8, 0, 2.8, 5.6, 8.4]) cyl(0.042, 0.042, 0.02, 6, x, 6.267, z, M_STEEL_L);
}
// horizontal tie-rod X bracing between alternating trusses
for (const b of [0, 2]) {
  const z0 = TRUSS_Z[b], z1 = TRUSS_Z[b + 1];
  for (const s of [-1, 1]) {
    beam([s * 8.4, 6.49, z0], [s * 5.6, 6.49, z1], 0.028, M_STEEL_D, 5);
    beam([s * 5.6, 6.49, z0], [s * 8.4, 6.49, z1], 0.028, M_STEEL_D, 5);
  }
}
// rectangular HVAC duct on the left: flanges, hanger rods, slatted vents
box(0.92, 0.44, 17.2, -8.3, 5.92, 4.5, M_STEEL_L);
for (const z of [-2.8, -0.4, 2.0, 4.4, 6.8, 9.2, 11.6]) {
  box(1.0, 0.5, 0.06, -8.3, 5.92, z, M_STEEL_M);
  for (const dx of [-0.34, 0.34]) cyl(0.018, 0.018, 0.46, 5, -8.3 + dx, 6.36, z, M_STEEL_D);
}
for (const z of [1.2, 8.2]) {
  box(0.64, 0.035, 0.72, -8.3, 5.69, z, M_DEEP);
  for (let i = 0; i < 4; i++) box(0.64, 0.018, 0.05, -8.3, 5.665, z - 0.27 + i * 0.18, M_STEEL_D);
}
// round duct and conduit bundle on the right, with clamps and a junction box
cyl(0.17, 0.17, 17.4, 10, 7.9, 6.08, 4.5, M_STEEL_M, Math.PI / 2, 0, 0);
for (const z of TRUSS_Z) {
  box(0.46, 0.05, 0.08, 7.9, 6.26, z, M_STEEL_D);
  cyl(0.19, 0.19, 0.05, 10, 7.9, 6.08, z + 1.1, M_STEEL_D, Math.PI / 2, 0, 0);
}
for (const [x, r] of [[6.55, 0.032], [6.64, 0.026], [6.73, 0.04], [6.84, 0.024]]) cyl(r, r, 17.4, 6, x, 6.10, 4.5, M_STEEL_D, Math.PI / 2, 0, 0);
for (const z of TRUSS_Z) {
  box(0.46, 0.03, 0.06, 6.7, 6.05, z, M_STEEL_M);
  cyl(0.012, 0.012, 0.22, 4, 6.5, 6.17, z, M_STEEL_D);
  cyl(0.012, 0.012, 0.22, 4, 6.9, 6.17, z, M_STEEL_D);
}
box(0.34, 0.26, 0.5, 6.7, 6.16, 3.8, M_STEEL_M);
box(0.28, 0.03, 0.44, 6.7, 6.3, 3.8, M_STEEL_D);
for (const [x, r] of [[-3.15, 0.03], [-3.05, 0.024]]) cyl(r, r, 17.6, 6, x, 6.12, 4.6, M_STEEL_D, Math.PI / 2, 0, 0);
for (const z of TRUSS_Z) {
  box(0.3, 0.03, 0.05, -3.1, 6.07, z, M_STEEL_M);
  cyl(0.01, 0.01, 0.22, 4, -3.1, 6.18, z, M_STEEL_D);
}
// hanging warm downlights (shade, bulb, rod, ceiling rose)
function pendant(x, z, bulbY) {
  const rimY = bulbY - 0.06, shadeTop = rimY + 0.25;
  const rodLen = 6.73 - shadeTop;
  cyl(0.016, 0.016, rodLen, 5, x, shadeTop + rodLen / 2, z, M_STEEL_D);
  cyl(0.085, 0.085, 0.05, 10, x, 6.75, z, M_STEEL_D);
  lathe([[0.02, 0.25], [0.065, 0.25], [0.08, 0.21], [0.33, 0.02], [0.355, 0.0], [0.345, 0.0], [0.09, 0.20], [0.07, 0.235], [0.02, 0.235]], 20, x, rimY, z, M_LAMP_SHADE);
  torus(0.35, 0.012, 5, 20, x, rimY + 0.005, z, M_STEEL_D, Math.PI / 2, 0, 0);
  addGeo(new THREE.SphereGeometry(0.06, 10, 8), M_COOL, lm(x, bulbY, z));
  torus(0.06, 0.012, 5, 12, x, rimY + 0.25, z, M_STEEL_D, Math.PI / 2, 0, 0);
}
pendant(0, 2.5, 5.8);
pendant(-6.5, 6.0, 5.4);
pendant(6.5, -1.6, 5.0);
pendant(-3.0, -1.0, 5.95);
pendant(4.6, 8.6, 5.7);
pop();

// hangar opening frame rides the far wall; opening 1.55 m taller
const OPEN_DY = OPEN_H - 5.2;
for (const s of [-1, 1]) {
  box(0.85, 5.9 + OPEN_DY, 0.95, s * 6.02, (5.9 + OPEN_DY) / 2, FAR_Z - 0.08, M_STEEL_D);
  box(1.0, 0.28, 1.05, s * 6.02, 5.72 + OPEN_DY, FAR_Z - 0.08, M_STEEL_M);
  box(0.95, 0.22, 1.0, s * 6.02, 0.11, FAR_Z - 0.08, M_STEEL_M);
  box(0.08, 1.05, 0.09, s * 5.56, 2.7, FAR_Z + 0.03, s < 0 ? M_EMBER : M_CYAN);
  box(0.16, 5.3 + OPEN_DY, 0.14, s * 5.68, (5.3 + OPEN_DY) / 2, FAR_Z + 0.1, M_STEEL_L);
  box(0.7, 0.7, 0.97, s * 5.38, 5.02 + OPEN_DY, FAR_Z - 0.08, M_STEEL_D, 0, 0, s * Math.PI / 4);
}
box(12.9, 0.72, 0.95, 0, 5.84 + OPEN_DY, FAR_Z - 0.08, M_STEEL_D);
box(12.5, 0.3, 1.02, 0, 5.58 + OPEN_DY, FAR_Z - 0.06, M_STEEL_M);
// launch apron outside the opening
box(11.4, 0.7, 0.35, 0, -0.36, FAR_Z - 0.65, M_STEEL_D);
box(11.2, 0.12, 1.55, 0, -0.06, FAR_Z - 1.6, M_STEEL_M);
box(11.2, 0.045, 0.09, 0, 0.03, FAR_Z - 2.3, M_STEEL_L);
// back wall accent bands
for (const s of [-1, 1]) {
  box(4.6, 0.16, 0.1, s * 7.9, 2.2, FAR_Z + 0.03, M_STEEL_M);
  box(4.6, 0.5, 0.14, s * 7.9, 0.38, FAR_Z + 0.05, M_STEEL_D);
}
box(1.1, 0.06, 0.06, -8.35, 2.2, FAR_Z + 0.1, M_EMBER);
box(1.1, 0.06, 0.06, 8.35, 2.2, FAR_Z + 0.1, M_STEEL_L);
glowPlane(4.0, -6.2, -2.6, 0xff7a35, 0.2);

// ---------- left wall: ember bay door ----------
{
  box(0.12, 3.7, 2.6, -10.18, 1.85, 1.9, M_DEEP);
  box(0.24, 3.9, 0.24, -10.08, 1.95, 0.5, M_STEEL_M);
  box(0.24, 3.9, 0.24, -10.08, 1.95, 3.3, M_STEEL_M);
  box(0.24, 0.3, 3.04, -10.08, 3.9, 1.9, M_STEEL_M);
  box(0.24, 0.16, 2.6, -10.08, 0.08, 1.9, M_STEEL_D);
  box(0.08, 2.7, 0.14, -10.1, 1.85, 0.86, M_EMBER);
  box(0.08, 2.7, 0.14, -10.1, 1.85, 2.94, M_EMBER);
  box(0.08, 0.12, 1.5, -10.1, 3.3, 1.9, M_EMBER);
  // inner slats / hazard apron on the door
  box(0.06, 0.12, 2.0, -10.11, 0.55, 1.9, M_STEEL_D);
  // floor spill + label
  glowPlane(5.2, -8.3, 1.9, 0xff7a35, 0.24);
  addDecal(smallLabelCanvas('BAY 02'), 1.7, 0.425, -10.06, 4.42, 1.9, 0, Math.PI / 2);
}
// right wall pipes and markers
for (const [y, r] of [[4.9, 0.09], [4.62, 0.07], [5.2, 0.06]]) cyl(r, r, 18.5, 8, 9.9, y, 2.6, M_STEEL_M, Math.PI / 2, 0, 0);
for (const z of [-5.0, -1.2, 2.6, 6.4, 10.2]) box(0.2, 0.44, 0.2, 9.88, 4.76, z, M_STEEL_D);
for (const z of [-2.4, 6.2]) box(0.05, 2.1, 0.09, 10.16, 2.75, z, M_STEEL_L);
addDecal(smallLabelCanvas('ARMORY'), 1.6, 0.4, 10.16, 4.15, -1.2 + RACK_DZ, 0, -Math.PI / 2);

// ---------- back wall identity decals ----------
// ---------- game logo sign on the back wall (editor/branding/logo.png) ----------

// bevelled Ironhowl wolf crest (real 3D emblem on back wall)
function emblemPart(pts, depth, bevel, mat, z) {
  const sh = new THREE.Shape();
  pts.forEach((p, i) => {
    const x = (p[0] - 256) * 0.00395, y = (256 - p[1]) * 0.00395;
    if (i) sh.lineTo(x, y); else sh.moveTo(x, y);
  });
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -depth / 2);
  addGeo(geo, mat, lm(-8.33, 5.28, z));
}
addDecal(textCanvas('FROSTLINE', 'FROZEN FRONTIER DIVISION'), 3.5, 0.875, 8.35, 4.7, FAR_Z + 0.04);
const backHaz = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.26), chevMat(9, 1));
backHaz.position.set(8.35, 4.05, FAR_Z + 0.04); scene.add(backHaz);
addDecal(floorEmblemCanvas(), 4.6, 4.6, 0, 0.034, 8.0, -Math.PI / 2, 0, { opacity: 0.86 });

// ---------- character podium (centre) ----------
const PX = 0, PZ = 4.2;
const CHAR_Z = 8.0; // character stands on the floor wolf emblem; the podium (PZ) stays free for the rank display
lathe([[0, 0], [1.92, 0], [1.92, 0.1], [1.82, 0.2], [1.5, 0.255], [0.7, 0.255], [0, 0.255]], 48, PX, 0, PZ, M_STEEL_D);
torus(1.88, 0.05, 6, 56, PX, 0.13, PZ, M_STEEL_L);
torus(1.71, 0.03, 6, 56, PX, 0.235, PZ, M_CYAN);
torus(1.9, 0.028, 5, 56, PX, 0.03, PZ, M_STEEL_D);
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * TAU + 0.26;
  const len = i % 2 ? 0.82 : 0.6;
  const g = new THREE.ConeGeometry(0.14, len, 4);
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-Math.PI / 2 + 0.12));
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(-a));
  const rr = 1.7 + len * 0.5;
  addGeo(g, i % 3 ? M_ICE : M_ICE_BRIGHT, lm(PX + Math.cos(a) * rr, 0.275, PZ + Math.sin(a) * rr));
}
const podiumTop = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshStandardMaterial({
  map: podiumTex, roughness: 0.42, metalness: 0.45, emissive: 0x2c261c, emissiveMap: podiumTex, emissiveIntensity: 0.22
}));
podiumTop.rotation.x = -Math.PI / 2; podiumTop.position.set(PX, 0.273, PZ); scene.add(podiumTop);
glowPlane(6.8, PX, PZ, 0x2f9be0, 0.22);

// ---------- pet pad (beside podium) ----------
const PetX = 1.2, PetZ = 7.1; // pet pad beside the operative on the wolf emblem
lathe([[0, 0], [0.64, 0], [0.64, 0.045], [0.55, 0.068], [0, 0.068]], 32, PetX, 0, PetZ, M_STEEL_D);
torus(0.585, 0.024, 5, 36, PetX, 0.075, PetZ, M_CYAN);
const pawTop = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshStandardMaterial({
  map: T(pawCanvas(), 1, 1, true), roughness: 0.45, metalness: 0.3, emissive: 0x20221c, emissiveIntensity: 0.3
}));
pawTop.rotation.x = -Math.PI / 2; pawTop.position.set(PetX, 0.082, PetZ); scene.add(pawTop);
glowPlane(2.6, PetX, PetZ, 0x2c9fe0, 0.16);

// ---------- car turntable (left) ----------
const TX = -4.95, TZ = 0.55;
lathe([[0, 0], [2.5, 0], [2.5, 0.14], [2.38, 0.3], [2.05, 0.35], [0, 0.35]], 56, TX, 0, TZ, M_STEEL_D);
torus(2.42, 0.04, 6, 64, TX, 0.12, TZ, M_STEEL_L);
torus(2.52, 0.03, 5, 64, TX, 0.035, TZ, M_STEEL_D);
for (let i = 0; i < 48; i++) {
  const a = (i / 48) * TAU;
  box(0.36, 0.045, 0.075, TX + Math.cos(a) * 2.22, 0.31, TZ + Math.sin(a) * 2.22, i % 2 ? M_STEEL_M : M_STEEL_D, 0, -a, 0);
}
for (const [a, mat] of [[0.65, M_CYAN], [1.9, M_STEEL_L], [3.8, M_CYAN], [5.2, M_STEEL_L], [2.95, M_EMBER], [4.85, M_EMBER]]) {
  box(0.36, 0.1, 0.16, TX + Math.cos(a) * 2.5, 0.22, TZ + Math.sin(a) * 2.5, mat, 0, -(a + Math.PI / 2), 0);
}
box(1.15, 0.13, 0.5, TX, 0.065, TZ + 2.72, M_STEEL_M);
box(1.0, 0.045, 0.06, TX, 0.14, TZ + 2.47, M_STEEL_L);
glowPlane(8.4, TX, TZ, 0x2f6fe8, 0.26);
const spin = new THREE.Group(); spin.position.set(TX, 0.415, TZ); scene.add(spin);
const plateMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.96, 2.0, 0.06, 48), M_STEEL_M);
plateMesh.position.y = -0.04; spin.add(plateMesh);
const ttTop = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), new THREE.MeshStandardMaterial({ map: turntableTex, roughness: 0.44, metalness: 0.45 }));
ttTop.rotation.x = -Math.PI / 2; ttTop.position.y = 0.002; spin.add(ttTop);
const carAnchor = new THREE.Object3D(); carAnchor.name = 'anchor_car'; carAnchor.position.set(0, 0.02, 0); spin.add(carAnchor);

// ---------- weapon rack + arm (right) ----------
const W = new THREE.Matrix4().compose(
  new THREE.Vector3(4.65, 2.44, RACK_Z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.42, 0)),
  new THREE.Vector3(1, 1, 1)
);
function roundRectShape(w, h, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const frameShape = roundRectShape(3.0, 2.38, 0.18);
const hole = new THREE.Path(); const hw = 2.64, hh = 2.02, hr = 0.1, hx = -hw / 2, hy = -hh / 2;
hole.moveTo(hx + hr, hy); hole.lineTo(hx + hw - hr, hy); hole.quadraticCurveTo(hx + hw, hy, hx + hw, hy + hr);
hole.lineTo(hx + hw, hy + hh - hr); hole.quadraticCurveTo(hx + hw, hy + hh, hx + hw - hr, hy + hh);
hole.lineTo(hx + hr, hy + hh); hole.quadraticCurveTo(hx, hy + hh, hx, hy + hh - hr);
hole.lineTo(hx, hy + hr); hole.quadraticCurveTo(hx, hy, hx + hr, hy);
frameShape.holes.push(hole);
const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.045, bevelSegments: 2, curveSegments: 8 });
frameGeo.translate(0, 0, -0.07);
const frameMesh = new THREE.Mesh(frameGeo, M_STEEL_M);
frameMesh.applyMatrix4(W); scene.add(frameMesh);
const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.06), new THREE.MeshStandardMaterial({ map: slatsTex, roughness: 0.55, metalness: 0.45 }));
backPlate.applyMatrix4(W.clone().multiply(lm(0, 0, 0.03))); scene.add(backPlate);

push(W);
for (const [, cy] of [[1, 0.68], [2, 0], [3, -0.68]]) {
  addGeo(new THREE.PlaneGeometry(1.95, 0.46), M_SLOT, lm(0, cy, 0.065));
  box(2.05, 0.075, 0.2, 0, cy - 0.27, 0.07, M_STEEL_D);
  box(1.4, 0.045, 0.05, 0, cy - 0.27, 0.18, M_STEEL_M);
  box(0.36, 0.03, 0.03, 0, cy - 0.27, 0.205, M_STEEL_L);
  box(0.12, 0.22, 0.2, -0.78, cy - 0.2, 0.08, M_STEEL_M);
  box(0.12, 0.22, 0.2, 0.78, cy - 0.2, 0.08, M_STEEL_M);
}
for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
  box(0.46, 0.46, 0.3, sx * 1.42, sy * 1.12, 0.06, M_STEEL_D);
  box(0.28, 0.28, 0.34, sx * 1.42, sy * 1.12, 0.09, M_STEEL_M);
  box(0.2, 0.05, 0.36, sx * 1.42, sy * 1.27, 0.08, M_STEEL_M);
}
box(0.1, 1.55, 0.14, -1.56, 0, 0.05, M_STEEL_L);
box(0.1, 1.55, 0.14, 1.56, 0, 0.05, M_STEEL_L);
box(0.52, 0.055, 0.05, 0, 1.2, 0.14, M_STEEL_L);
box(0.52, 0.055, 0.05, 0, -1.2, 0.14, M_STEEL_L);
box(0.06, 0.42, 0.05, -1.6, 0.5, 0.13, M_EMBER);
box(0.06, 0.42, 0.05, 1.6, -0.5, 0.13, M_EMBER);
pop();

// rack arm from the right wall
const elbow = new THREE.Vector3(7.55, 3.62, 0.05 + RACK_DZ);
const cornerHi = new THREE.Vector3(1.05, 0.92, -0.12).applyMatrix4(W);
const cornerLo = new THREE.Vector3(1.05, -0.9, -0.12).applyMatrix4(W);
cyl(0.42, 0.42, 0.5, 12, 9.95, 3.35, -0.5 + RACK_DZ, M_STEEL_D, 0, 0, Math.PI / 2);
torus(0.34, 0.06, 6, 24, 9.7, 3.35, -0.5 + RACK_DZ, M_STEEL_M, 0, Math.PI / 2, 0);
beam([9.55, 3.4, -0.42 + RACK_DZ], [7.85, 3.6, -0.05 + RACK_DZ], 0.2, M_STEEL_M, 8);
beam([9.55, 3.1, -0.18 + RACK_DZ], [7.85, 3.38, 0.16 + RACK_DZ], 0.12, M_STEEL_D, 8);
cyl(0.34, 0.34, 0.5, 12, elbow.x, elbow.y, elbow.z, M_STEEL_D, Math.PI / 2, 0, 0);
torus(0.36, 0.045, 6, 24, elbow.x, elbow.y + 0.02, elbow.z + 0.25, M_STEEL_L, 0, 0, 0);
beam([7.45, 3.55, 0.12 + RACK_DZ], [cornerHi.x + 0.1, cornerHi.y, cornerHi.z], 0.16, M_STEEL_M, 8);
beam([7.5, 3.85, 0.0 + RACK_DZ], [cornerHi.x, cornerHi.y + 0.15, cornerHi.z - 0.05], 0.09, M_STEEL_D, 8);
beam([9.75, 1.85, 0.4 + RACK_DZ], [cornerLo.x + 0.1, cornerLo.y, cornerLo.z], 0.11, M_STEEL_D, 8);
cyl(0.22, 0.22, 0.34, 10, 9.8, 1.8, 0.45 + RACK_DZ, M_STEEL_D, 0, 0, Math.PI / 2);
torus(0.24, 0.045, 6, 20, 9.62, 1.8, 0.45 + RACK_DZ, M_STEEL_L, 0, Math.PI / 2, 0);
glowPlane(4.6, 4.65, 0.6 + RACK_DZ, 0x27b9e8, 0.14);

// ---------- anchors ----------
const anchors = {};
function makeAnchor(name, x, y, z, parentM = null, ry = 0) {
  const o = new THREE.Object3D(); o.name = 'anchor_' + name;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
  const wm = parentM ? parentM.clone().multiply(m) : m;
  wm.decompose(o.position, o.quaternion, o.scale);
  scene.add(o); anchors[name] = o; return o;
}
anchors.car = carAnchor;
const CHAR_Y = 0.28; // podium top surface
makeAnchor('character', PX, CHAR_Y, CHAR_Z);
makeAnchor('pet', PetX, 0.09, PetZ);
for (const [n, cy] of [['weapon_1', 0.68], ['weapon_2', 0.0], ['weapon_3', -0.68]]) makeAnchor(n, 0, cy, 0.24, W);
const petMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), M_CYAN);
petMark.position.set(PetX, 0.62, PetZ); scene.add(petMark);

// ---------- real vista: Poly Haven HDRI "Snowy Park 01" (CC0) at 2k with timeout/retry + fallback ----------
scene.background = new THREE.Color(0x9fb8cc);
if (!scene.fog) scene.fog = new THREE.Fog(0x8b9698, 28, 105);
const vistaMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false, toneMapped: true });
const vista = new THREE.Mesh(new THREE.PlaneGeometry(58, 15), vistaMat);
vista.position.set(0, 3.4, -30);
scene.add(vista);
vista.visible = false;
vistaMat.color.setRGB(1.08, 1.08, 1.08);
vistaMat.needsUpdate = true;
const PHOTO_URL = 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/german_town_street_2k.hdr';
const PHOTO_FALLBACK_URL = 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/german_town_street_2k.hdr';
const PHOTO_TIMEOUT_MS = 12000;
function applyVistaPhoto(hdr) {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const crop = hdr.clone();
  crop.mapping = THREE.UVMapping;
  crop.wrapS = crop.wrapT = THREE.ClampToEdgeWrapping;
  crop.repeat.set(0.36, 0.189);
  crop.offset.set(0.2, 0.361);
  crop.needsUpdate = true;
  vistaMat.map = crop;
  vistaMat.color.setRGB(1.08, 1.08, 1.08);
  vistaMat.needsUpdate = true;
  if (renderer && !LOW_ENV_OFF) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(hdr);
    scene.environment = rt.texture;
    pmrem.dispose();
  } else if (LOW_ENV_OFF) {
    scene.environment = null;
  }
  photoLoaded = true;
}
if (scene.environment == null && skyTex && !LOW_ENV_OFF) { skyTex.mapping = THREE.EquirectangularReflectionMapping; scene.environment = skyTex; }
function loadPhotoWithTimeout(url, timeoutMs) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  return fetch(url, { signal: ctl.signal, mode: 'cors', credentials: 'omit' })
    .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.arrayBuffer(); })
    .then((buf) => hdrTextureFromBytes(new Uint8Array(buf)))
    .finally(() => clearTimeout(timer));
}
photoReady = (async () => {
  const attempts = [PHOTO_URL, PHOTO_URL, PHOTO_FALLBACK_URL];
  for (let i = 0; i < attempts.length; i++) {
    try {
      applyVistaPhoto(await loadPhotoWithTimeout(attempts[i], PHOTO_TIMEOUT_MS));
      return true;
    } catch (err) {
      photoError = String((err && err.message) || err);
      if (i < attempts.length - 1) await new Promise((r) => setTimeout(r, 700));
    }
  }
  return false;
})();

// ---------- graffiti tags through the opening (editor/branding/graffiti.png) ----------
(function () {
  const GT = new THREE.TextureLoader().setCrossOrigin('anonymous');
  GT.load('./branding/graffiti.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = ANISO;
    tex.needsUpdate = true;
    const board = (sx, sy, ox, oy, w, h, x, y, z) => {
      const t = tex.clone();
      t.needsUpdate = true;
      t.wrapS = (sx > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping);
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(sx, sy);
      t.offset.set(ox, oy);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: true }));
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    };



    // Fares 28 Dec: "there's literally a missing wall in the lobby". The 24 Dec
    // room-shortening moved the far wall from z -9 to -4 and raised the bay
    // opening to 6.75 m, but the graffiti backdrop wall stayed at z -14, so
    // through the opening it no longer fills it: a 2-3 m band of flat background
    // showed above and beside the sheet (worst on a portrait phone, where the
    // bay fills the screen). The wall now stands just behind the bay (z -4.9,
    // clear of the wall at -4.5 and the apron boxes from -4.825 outward),
    // 13.2 x 9.86 m on the same 1200x896 sheet aspect, so the whole opening from
    // every menu and zoom camera (landscape 16:9, portrait 0.4-0.56, yaw drift,
    // car/badge/pet/gun zooms) lands inside the concrete sheet.
    board(1, 1, 0, 0, 13.2, 9.86, 0.0, 3.50, -4.9);
    vista.visible = false;
  });
})();
// ---------- lights: hard daylight key through the opening + warm practicals ----------
const sunL = new THREE.DirectionalLight(0xffe7cc, 2.6);
sunL.position.set(-6, 4.6, -17); sunL.target.position.set(1.0, 0.1, 3.0);
if (LOW_SHADOW === 'off') {
  sunL.castShadow = false;
} else {
  sunL.castShadow = true;
  const shadowSize = LOW_SHADOW === '512' ? 512 : 1024;
  sunL.shadow.mapSize.set(shadowSize, shadowSize);
}
sunL.shadow.camera.left = -18; sunL.shadow.camera.right = 18; sunL.shadow.camera.top = 18; sunL.shadow.camera.bottom = -18;
sunL.shadow.camera.near = 1; sunL.shadow.camera.far = 70;
sunL.shadow.bias = -0.0006; sunL.shadow.normalBias = 0.02; sunL.shadow.radius = 3;
scene.add(sunL, sunL.target);
// Baked lighting (Fares 27 Dec: "if it's lighting problem bake the lighting into it").
// Sun (static shadow map, rendered once) + one hemisphere fill is the whole rig.
// The old fill light, ambient, five point practicals and two pendant spot pools
// were 9 extra lights evaluated per fragment on every standard material; their
// spill is now baked into the floor overlay canvas (floorGrimeCanvas) and the
// pendant bulbs stay emissive (M_COOL). One-directional-light + hemisphere
// keeps the hangar's look without flattening it into unlit colour.
scene.add(new THREE.HemisphereLight(0xdfe8ef, 0x2a2d29, 0.46));

// ---------- contact shading: soft discs under props, grime at wall base, floor oil and wet patches ----------
function shadowCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  rg.addColorStop(0, 'rgba(0,0,0,0.78)'); rg.addColorStop(0.55, 'rgba(0,0,0,0.42)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  return c;
}
const shadowTex = T(shadowCanvas(), 1, 1, true);
function contactShadow(size, x, z, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.024, z); m.renderOrder = 0;
  scene.add(m);
  return m;
}
contactShadow(8.0, TX, TZ, 0.72);
contactShadow(5.4, PX, PZ, 0.62);
contactShadow(2.3, PetX, PetZ, 0.56);
function wallBaseCanvas() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 64;
  const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, 64);
  lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.62)');
  g.fillStyle = lg; g.fillRect(0, 0, 8, 64);
  return c;
}
const wallBaseTex = T(wallBaseCanvas(), 1, 1, true);
function wallBase(w, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.35), new THREE.MeshBasicMaterial({ map: wallBaseTex, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
  m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 1; scene.add(m); return m;
}
wallBase(17.7, -10.15, 0.67, ROOM_MID, Math.PI / 2);
wallBase(17.7, 10.15, 0.67, ROOM_MID, -Math.PI / 2);
wallBase(4.6, -7.9, 0.67, FAR_Z + 0.03, 0);
wallBase(4.6, 7.9, 0.67, FAR_Z + 0.03, 0);
function floorGrimeCanvas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d'); const r = mulberry(91);
  for (let i = 0; i < 26; i++) {
    const x = r() * 1024, y = r() * 1024, rad = 24 + r() * 120;
    const wet = r() < 0.35;
    const rg = g.createRadialGradient(x, y, rad * 0.15, x, y, rad);
    rg.addColorStop(0, wet ? 'rgba(38,52,60,0.42)' : 'rgba(10,12,10,0.5)');
    rg.addColorStop(0.65, wet ? 'rgba(38,52,60,0.22)' : 'rgba(10,12,10,0.22)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * 1024, y = r() * 1024, len = 20 + r() * 150, a = (r() - 0.5) * 2.4;
    g.strokeStyle = r() < 0.55 ? `rgba(12,14,12,${(0.12 + r() * 0.22).toFixed(2)})` : `rgba(225,222,210,${(0.05 + r() * 0.12).toFixed(2)})`;
    g.lineWidth = 1 + r() * 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = r() * 1024, y = r() * 1024, rad = 60 + r() * 120;
    const rg = g.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, 'rgba(230,228,220,0.09)'); rg.addColorStop(1, 'rgba(230,228,220,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Baked practicals (Fares 27 Dec, lobby lag): the five warm/cool point lights
  // and two pendant SpotLight pools that used to cost a 9-light loop per
  // fragment on every standard material are painted here as soft pools on this
  // same floor overlay, so the lobby runs on the sun + one hemisphere light.
  // Canvas -> world: overlay plane is x -11.15..11.15, z ROOM_MID +- (ROOM_LEN-0.1)/2.
  const Z0 = ROOM_MID - (ROOM_LEN - 0.1) / 2;
  const sPool = (x, z, rad, cr, cg, cb, a) => {
    const cx = (x + 11.15) / 22.3 * 1024, cy = (z - Z0) / (ROOM_LEN - 0.1) * 1024;
    const rx = rad / 22.3 * 1024, ry = rad / (ROOM_LEN - 0.1) * 1024;
    g.save();
    g.translate(cx, cy); g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    rg.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
    rg.addColorStop(0.45, `rgba(${cr},${cg},${cb},${+(a * 0.55).toFixed(3)})`);
    rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  };
  sPool(0, 2.5, 5.2, 255, 190, 130, 0.18);      // pendant pool 1 + lamp1 (was SpotLight 68 + Point 7)
  sPool(-6.5, 6.0, 4.4, 255, 190, 130, 0.14);   // pendant pool 2 + lamp2 (was SpotLight 30 + Point 6)
  sPool(6.5, -1.6, 4.0, 255, 190, 130, 0.10);   // lamp3 (was Point 6)
  sPool(0, -2.4, 5.6, 205, 224, 255, 0.12);     // daylight spill at the opening (was Point 5)
  sPool(-8.8, 1.9, 3.4, 255, 168, 105, 0.16);   // ember bay-door lamp (was Point 7)
  return c;
}
const grimeTex = T(floorGrimeCanvas(), 1, 1, true);
const grime = new THREE.Mesh(new THREE.PlaneGeometry(22.3, ROOM_LEN - 0.1), new THREE.MeshBasicMaterial({ map: grimeTex, transparent: true, depthWrite: false, toneMapped: false }));
grime.rotation.x = -Math.PI / 2; grime.position.set(0, 0.008, ROOM_MID); grime.renderOrder = 0; scene.add(grime);

// ---------- real CC0 photo textures (Poly Haven; editor/lobby-tex/SOURCES.md) ----------
// Swap the hand-painted canvases for real photo PBR sets once they arrive; the
// procedural maps stay as the fallback while loading and if a file is missing.
const PHOTO_BASE = opts.texBase || new URL('../../lobby-tex/', import.meta.url).href;
const textureState = { loaded: 0, total: 5, failed: [] };
const textureReady = (async () => {
  const loader = new THREE.TextureLoader().setCrossOrigin('anonymous');
  const ktx2Loader = renderer ? new KTX2Loader().setTranscoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/basis/').detectSupport(renderer) : null;
  const loadOne = (url) => new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(null); } }, 12000);
    const ok = (t) => { if (done) { t.dispose(); return; } done = true; clearTimeout(timer); resolve(t); };
    const jpg = () => loader.load(url, ok, undefined, () => { if (done) { done = true; clearTimeout(timer); resolve(null); } });
    if (ktx2Loader) ktx2Loader.load(url.replace(/\.jpg$/i, '.ktx2'), ok, undefined, jpg); else jpg();
  });
  const prep = (t, rx, ry, srgb) => {
    if (!t) return null;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = ANISO;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const loadSet = async (name, rx, ry) => {
    const [d, n, r] = await Promise.all([loadOne(PHOTO_BASE + name + '_diff.jpg'), loadOne(PHOTO_BASE + name + '_nor.jpg'), loadOne(PHOTO_BASE + name + '_rough.jpg')]);
    if (!d) { textureState.failed.push(name); return null; }
    textureState.loaded++;
    return { diff: prep(d, rx, ry, true), nor: prep(n, rx, ry, false), rough: prep(r, rx, ry, false) };
  };
  const [floor, wall, deck, plate, steel] = await Promise.all([
    loadSet('floor', 4, 4), loadSet('wall', 3.2, 1.6), loadSet('deck', 5, 5), loadSet('plate', 2.4, 2.4), loadSet('steel', 2, 2),
  ]);
  if (floor) { M_FLOOR.map = floor.diff; M_FLOOR.normalMap = floor.nor; M_FLOOR.normalScale.set(1.35, 1.35); M_FLOOR.roughnessMap = floor.rough; M_FLOOR.metalness = 0.05; M_FLOOR.color.setHex(0xc4d0d8); M_FLOOR.envMapIntensity = 0.45; M_FLOOR.needsUpdate = true; }
  if (wall) { M_WALL.map = wall.diff; M_WALL.normalMap = wall.nor; M_WALL.normalScale.set(1.25, 1.25); M_WALL.roughnessMap = wall.rough; M_WALL.metalness = 0.45; M_WALL.color.setHex(0xe8ece4); M_WALL.envMapIntensity = 1.05; M_WALL.needsUpdate = true; }
  if (deck) { M_DECK.map = deck.diff; M_DECK.normalMap = deck.nor; M_DECK.normalScale.set(1.4, 1.4); M_DECK.roughnessMap = deck.rough; M_DECK.metalness = 0.5; M_DECK.color.setHex(0xd4dcd8); M_DECK.envMapIntensity = 0.95; M_DECK.needsUpdate = true; }
  if (steel) {
    for (const m of [M_LAMP_SHADE, M_STEEL_D, M_STEEL_M, M_STEEL_L]) { m.map = steel.diff; m.normalMap = steel.nor; m.normalScale.set(0.9, 0.9); m.roughnessMap = steel.rough; m.metalness = 0.85; m.envMapIntensity = 1.5; m.needsUpdate = true; }
  }
  if (plate) {
    const comp = (baseCan, tiles) => {
      const c = document.createElement('canvas'); c.width = c.height = baseCan.width;
      const g = c.getContext('2d'); const s = c.width / tiles;
      if (!(plate.diff.image instanceof HTMLImageElement) && !(plate.diff.image instanceof HTMLCanvasElement)) return baseCan;
      for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) g.drawImage(plate.diff.image, x * s, y * s, s, s);
      g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 1.0; g.drawImage(baseCan, 0, 0, c.width, c.height); g.restore();
      return c;
    };
    const mk = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    const podMap = mk(comp(podiumCanvas(), 2.4));
    podiumTop.material.map = podMap; podiumTop.material.emissiveMap = podMap; podiumTop.material.normalMap = plate.nor; podiumTop.material.normalScale.set(0.6, 0.6); podiumTop.material.roughnessMap = plate.rough; podiumTop.material.roughness = 0.5; podiumTop.material.metalness = 0.45; podiumTop.material.color.setHex(0x8f9a97); podiumTop.material.emissiveIntensity = 0.24; podiumTop.material.envMapIntensity = 0.85; podiumTop.material.needsUpdate = true;
    const ttMap = mk(comp(turntableCanvas(), 2.4));
    ttTop.material.map = ttMap; ttTop.material.normalMap = plate.nor; ttTop.material.normalScale.set(0.6, 0.6); ttTop.material.roughnessMap = plate.rough; ttTop.material.roughness = 0.5; ttTop.material.metalness = 0.45; ttTop.material.color.setHex(0x8f9a97); ttTop.material.envMapIntensity = 0.85; ttTop.material.needsUpdate = true;
  }
  return textureState.loaded;
})();

// ---------- merge static geometry by material ----------
for (const [mat, arr] of buckets) {
  const geo = arr.length === 1 ? arr[0] : mergeGeometries(arr);
  if (!geo) { arr.forEach(g => scene.add(new THREE.Mesh(g, mat))); continue; }
  scene.add(new THREE.Mesh(geo, mat));
}
// real shadows: standard meshes cast and receive, floor only receives
scene.traverse((o) => {
  if (!o.isMesh) return;
  const m = o.material;
  if (!m || m.isMeshBasicMaterial) return;
  o.castShadow = true; o.receiveShadow = true;
});
floor.castShadow = false;

  // ---------- soft contact shade under the menu character ----------
  // The old menu drew one on the backdrop image; the podium top is a bright
  // disc, so keep it subtle. Exposed as `shadow` so the game can move it.
  const shadow = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rad.addColorStop(0, 'rgba(4,8,10,0.34)');
    rad.addColorStop(0.7, 'rgba(4,8,10,0.14)');
    rad.addColorStop(1, 'rgba(4,8,10,0)');
    g.fillStyle = rad; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(PX, 0.282, CHAR_Z);
    m.renderOrder = 3;
    scene.add(m);
    return m;
  })();

  // ---------- camera rig: the standalone framing ----------
  // fov 48 (68 on portrait), eye level 1.92 m, aimed slightly past the podium so
  // the hangar opening sits behind the character.
  const camTarget = new THREE.Vector3(0, 1.15, 4.30);
  // 12.1 is the standalone preview's distance; a menu also has an operative
  // standing on the podium, so the same rig sits a little closer and keeps the
  // turntable, rack and opening in frame. Portrait still pulls back for width.
  const LOBBY_CAM_RADIUS = 5.15; // Fares's numbers 20:19 (radius 5.15, fov 80, pitch 0.075, target 1.15/4.30)
  const camTargetBase = camTarget.clone();
  const state = { t: 0, fov: 0, spin: 0 };
  const proj = new THREE.Vector3();
  // Reused output for the base menu camera (no per-frame allocation).
  const baseCam = { x: 0, y: 0, z: 0, tx: 0, ty: 1.15, tz: 4.30, fov: 80 };

  function update(dt, spinSpeed) {
    state.t += dt;
    const t = state.t;
    // Turntable spin is integrated so the spy view can slow it without a jump
    // (idle speed 0.1 rad/s is identical to the old t * 0.1).
    state.spin += dt * (spinSpeed == null ? 0.1 : spinSpeed);
    spin.rotation.y = state.spin;
    petMark.rotation.y = t * 1.1;
    petMark.rotation.x = Math.sin(t * 0.7) * 0.25;
    petMark.position.y = 0.6 + Math.sin(t * 1.8) * 0.045;
  }

  // Fares's menu camera numbers: radius 5.15, fov 80, pitch 0.075, target
  // y 1.15 / z 4.30; portrait pulls back for width, slow idle yaw drift.
  // Shared by the menu frame, the zoom fly-back target and visual picking.
  function computeBaseCam(cam, t, out) {
    const aspect = cam.aspect || 1;
    const OC = window.__LOBBY_CAM;
    const fov = OC ? OC.fov : 80;
    const radius = (OC ? OC.radius : LOBBY_CAM_RADIUS) * (OC ? 1 : (aspect < 1 ? 1 + (1 - aspect) * 0.9 : 1));
    const yaw = Math.sin(t * 0.12) * 0.06; // slow drift, the standalone's idle sway
    const pitch = OC ? OC.pitch : 0.075;
    const cp = Math.cos(pitch);
    const ty = OC ? OC.ty : camTargetBase.y;
    const tz = OC ? OC.tz : camTargetBase.z;
    out.x = Math.sin(yaw) * cp * radius;
    out.y = ty + Math.sin(pitch) * radius;
    out.z = tz + Math.cos(yaw) * cp * radius;
    out.tx = 0; out.ty = ty; out.tz = tz;
    out.fov = fov;
    return out;
  }

  function placeLabels(lobby, cam) {
    const put = (el, x, y, z) => {
      if (!el) return;
      proj.set(x, y, z).project(cam);
      el.style.left = ((proj.x + 1) * 50) + '%';
      el.style.top = ((1 - proj.y) * 50) + '%';
    };
    if (lobby.localLabel) put(lobby.localLabel, PX, 0.28 + 1.98, CHAR_Z);
    for (const g of lobby.guests || []) {
      const p = g.char.group.position;
      put(g.label, p.x, p.y + 1.45, p.z);
    }
  }

  // One menu frame: scene life, characters, petals on anchors, camera, render.
  // Everything it needs from the game comes in `ctx` so the module stays free
  // of game state.
  function frame(dt, ctx) {
    const zoom = ctx && ctx.zoom;
    update(dt, zoom && zoom.active ? zoom.spin : 0.1);
    const t = state.t;
    const lobby = ctx && ctx.lobby;
    if (!lobby) return;
    if (lobby.char) {
      lobby.char.mixer.update(dt);
      lobby.char.group.position.set(PX, CHAR_Y, CHAR_Z);
      lobby.char.group.rotation.y = 0; // model faces +Z, toward the camera
      lobby.char.group.scale.setScalar(1);
    }
    shadow.position.set(PX, 0.282, CHAR_Z);
    shadow.scale.setScalar(1);
    if (lobby.pet) {
      if (lobby.petBaseScale) lobby.pet.scale.copy(lobby.petBaseScale);
      lobby.pet.position.set(PetX, lobby.petBaseY + Math.sin(t * 2.2) * 0.02, PetZ);
      lobby.pet.rotation.y = Math.sin(t * 0.6) * 0.5;
    }
    // party guests stand on the same podium, flanking the local operative
    (lobby.guests || []).forEach((g, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const x = PX + side * 0.62 * Math.ceil((i + 1) / 2);
      g.char.group.position.set(x, CHAR_Y, CHAR_Z);
      g.char.group.rotation.y = 0;
      g.char.group.scale.setScalar(0.72);
      g.char.mixer.update(dt);
      if (g.pet) {
        if (lobby.petBaseScale) g.pet.scale.copy(lobby.petBaseScale).multiplyScalar(0.68);
        g.pet.position.set(x + 0.32, 0.09, CHAR_Z + 0.52);
        g.pet.rotation.y = Math.sin(t * 0.6 + i + 1) * 0.5;
      }
      if (g.shadow) { g.shadow.position.set(x, 0.282, CHAR_Z); g.shadow.scale.setScalar(0.38); }
    });
    const cam = lobby.cam;
    if (cam) {
      const tgt = camTarget; // reused: no per-frame Vector3 allocation
      if (zoom && zoom.active) {
        // Lobby item zoom (lobby-zoom.js): the close-up pose is computed there
        // and handed in each frame; no allocation on this path either.
        if (zoom.fov !== state.fov) { state.fov = zoom.fov; cam.fov = zoom.fov; cam.updateProjectionMatrix(); }
        cam.position.set(zoom.x, zoom.y, zoom.z);
        tgt.set(zoom.tx, zoom.ty, zoom.tz);
        // lobby-zoom.js may roll the close-up (portrait rack gun); base view is upright
        cam.up.set(zoom.upx == null ? 0 : zoom.upx, zoom.upy == null ? 1 : zoom.upy, zoom.upz == null ? 0 : zoom.upz);
      } else {
        computeBaseCam(cam, t, baseCam);
        if (baseCam.fov !== state.fov) { state.fov = baseCam.fov; cam.fov = baseCam.fov; cam.updateProjectionMatrix(); }
        cam.position.set(baseCam.x, baseCam.y, baseCam.z);
        tgt.set(baseCam.tx, baseCam.ty, baseCam.tz);
        cam.up.set(0, 1, 0);
      }
      cam.lookAt(tgt);
      cam.updateMatrixWorld();
      placeLabels(lobby, cam);
    }
    const view = (ctx && ctx.renderer) || renderer;
    if (view && lobby.scene && cam) view.render(lobby.scene, cam);
  }

  function dispose() {
    scene.traverse((o) => {
      if (!o.isMesh && !o.isSprite && !o.isLine) return;
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        for (const k of Object.keys(m)) { const v = m[k]; if (v && v.isTexture) v.dispose(); }
        m.dispose();
      }
    });
  }

  const world = new THREE.Vector3();
  function anchorPos(name) {
    const a = anchors[name];
    if (!a) return null;
    a.getWorldPosition(world);
    return world.clone();
  }

  function info() {
    return {
      photoLoaded,
      photoError,
      textures: { loaded: textureState.loaded, total: textureState.total, failed: textureState.failed.slice() },
      anchors: Object.fromEntries(Object.entries(anchors).map(([k, o]) => {
        const v = new THREE.Vector3(); o.getWorldPosition(v);
        return [k, [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)]];
      })),
    };
  }

  return {
    anchors,
    shadow,
    bakeShadow,
    frame,
    update,
    dispose,
    info,
    anchorPos,
    basePose(cam, out) { return computeBaseCam(cam, state.t, out); },
    photoReady,
    textureReady,
    get texturesLoaded() { return textureState.loaded; },
    get photoLoaded() { return photoLoaded; },
    get photoError() { return photoError; },
    podium: { x: PX, y: CHAR_Y, z: PZ },
    petPad: { x: PetX, y: 0.09, z: PetZ },
    turntable: { x: TX, y: 0.415, z: TZ },
  };
}


// ---- camera debug overlay: open the page with ?cam=1 ----
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('cam')) {
  const cfg = { radius: 5.15, fov: 80, pitch: 0.075, ty: 1.15, tz: 4.30 };
  window.__LOBBY_CAM = cfg;
  const mk = () => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:10px;top:120px;z-index:99999;background:rgba(0,0,0,.85);color:#eee;font:12px/1.4 monospace;padding:10px;border-radius:8px;width:240px';
    box.innerHTML = '<div style="font-weight:700;margin-bottom:6px">CAM DEBUG - wheel zooms radius</div>';
    const defs = [['radius', 4, 60, 0.05], ['fov', 20, 80, 1], ['pitch', -0.4, 0.5, 0.005], ['ty', 0, 4, 0.05], ['tz', 0, 14, 0.1]];
    const outs = {};
    let sync = () => {};
    for (const [k, mn, mx, st] of defs) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:3px 0';
      const nm = document.createElement('span'); nm.textContent = k; nm.style.cssText = 'width:48px';
      const sl = document.createElement('input'); sl.type = 'range'; sl.min = mn; sl.max = mx; sl.step = st; sl.value = cfg[k]; sl.style.cssText = 'flex:1';
      const vl = document.createElement('span'); vl.style.cssText = 'width:44px;text-align:right';
      vl.textContent = k === 'pitch' ? cfg[k].toFixed(3) : (+cfg[k]).toFixed(2);
      sl.oninput = () => { cfg[k] = +sl.value; vl.textContent = k === 'pitch' ? cfg[k].toFixed(3) : (+cfg[k]).toFixed(2); sync(); };
      row.append(nm, sl, vl); box.append(row);
      outs[k] = sl;
    }
    const ta = document.createElement('textarea');
    ta.readOnly = true;
    ta.style.cssText = 'width:100%;height:44px;margin-top:6px;font:11px monospace;background:#111;color:#7f7;border:1px solid #444';
    const btn = document.createElement('button');
    btn.textContent = 'COPY NUMBERS';
    btn.style.cssText = 'width:100%;margin-top:6px;padding:6px;font:700 12px monospace;background:#e2851f;color:#111;border:0;border-radius:5px';
    sync = () => {
      ta.value = 'radius=' + cfg.radius.toFixed(2) + ' fov=' + Math.round(cfg.fov) + ' pitch=' + cfg.pitch.toFixed(3) + ' ty=' + cfg.ty.toFixed(2) + ' tz=' + cfg.tz.toFixed(2);
    };
    btn.onclick = () => { ta.select(); try { navigator.clipboard.writeText(ta.value); } catch (e) {} btn.textContent = 'COPIED'; setTimeout(() => { btn.textContent = 'COPY NUMBERS'; }, 900); };
    box.append(ta, btn);
    document.body.append(box);
    document.addEventListener('wheel', () => {}, { passive: true });
    window.addEventListener('wheel', (e) => {
      cfg.radius = clamp(cfg.radius + (e.deltaY > 0 ? 0.25 : -0.25), 4, 60);
      outs.radius.value = cfg.radius;
      sync();
    }, { passive: true });
    sync();
  };
  if (document.body) mk(); else document.addEventListener('DOMContentLoaded', mk);
}
