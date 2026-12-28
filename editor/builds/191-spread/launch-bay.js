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
// Phone cost: every static surface is merged per material into one draw call
// and uses MeshBasicMaterial with hand-drawn Frostline Bay canvases (no dynamic
// lights on the room; grime, panel seams and lamp pools are painted in).
// Per-frame work is the two door leaves + their colliders, the status lamps,
// the pulsing ground marker and the door gust.
//
// Voice credit: audio/go-go-go.mp3 is "Go Go Go - (Version 2) Northern British
// Soldier" by theuncertainman, freesound.org/s/402643, CC BY 4.0.
// The hall sits inside the bay runtime's own walk box (x -20..26, |z| < 20) and
// reads the queue avatar from world.scene, so main.js and runtime/bay.js stay
// untouched.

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
  back: -18, front: 24, halfWidth: 18, ceiling: 13,
  doorTop: 9.5, doorHalf: 5, leafZ: 4.1,
  spawn: Object.freeze({ x: 10, z: 0 }),
});

// Red/blue ground marker on the apron, right where the parked plane meets the
// building. The plane is slid out until its near side sits just past this ring.
export const ZONE = Object.freeze({ x: 25.4, z: 0, r: 2.5 });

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

  // ---- Frostline Bay palette (the same art direction as the lobby,
  // editor/builds/125-finished-game-v15-audio/lobby-scene.js): dark steel-blue
  // hangar, hand-drawn grime canvases, panel seams and bolts, olive/amber
  // hazard chevrons, warm amber rim strips and painted lamp pools. The hall
  // stays unlit MeshBasicMaterial (no per-pixel light loop on the phone), so
  // the grime and the light pools are painted into the canvases and the floor
  // overlay instead of coming from dynamic lights.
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
  // worn slab floor: lobby floorCanvas tone with a steel-blue cast
  function floorCanvas() {
    const { c, x: g } = cv(1024, 1024); const r = rng(11);
    g.fillStyle = '#121615'; g.fillRect(0, 0, 1024, 1024);
    for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
      const x0 = px * 512, y0 = py * 512;
      const tone = 56 + Math.floor(r() * 14);
      g.fillStyle = `rgb(${tone - 8},${tone - 1},${tone + 4})`;
      g.fillRect(x0 + 5, y0 + 5, 502, 502);
      for (let i = 0; i < 130; i++) {
        const x = x0 + 8 + r() * 496, y = y0 + 8 + r() * 496, rad = r() * 30 + 5;
        g.fillStyle = r() < 0.5 ? `rgba(190,205,205,${(r() * 0.045).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.08).toFixed(3)})`;
        g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
      }
      for (let ry = y0 + 30; ry < y0 + 490; ry += 34) {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x0 + 30, ry, 452, 3);
        g.fillStyle = 'rgba(195,210,205,.11)'; g.fillRect(x0 + 30, ry + 3, 452, 2);
        g.fillStyle = 'rgba(185,200,195,.06)';
        for (let dx = x0 + 44; dx < x0 + 466; dx += 40) g.fillRect(dx, ry + 10, 14, 3);
      }
      g.fillStyle = 'rgba(195,210,205,.20)'; g.fillRect(x0 + 4, y0 + 4, 504, 3); g.fillRect(x0 + 4, y0 + 4, 3, 504);
      g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(x0 + 4, y0 + 506, 504, 5); g.fillRect(x0 + 506, y0 + 4, 5, 504);
      for (let i = 0; i < 22; i++) {
        const side = Math.floor(r() * 4);
        let x = x0 + r() * 512, y = y0 + r() * 512;
        if (side === 0) y = y0 + 8 + r() * 18; else if (side === 1) y = y0 + 486 + r() * 18;
        else if (side === 2) x = x0 + 8 + r() * 18; else x = x0 + 486 + r() * 18;
        g.strokeStyle = `rgba(205,215,205,${(0.08 + r() * 0.16).toFixed(2)})`; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() * 70 - 35), y + (r() * 10 - 5)); g.stroke();
      }
      for (const bx of [x0 + 22, x0 + 490]) for (const by of [y0 + 22, y0 + 490]) {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(bx + 1, by + 1, 5, 0, TAU); g.fill();
        g.fillStyle = 'rgba(180,190,185,.42)'; g.beginPath(); g.arc(bx, by, 4, 0, TAU); g.fill();
      }
    }
    for (let i = 0; i < 50; i++) {
      const x = r() * 1024, y = r() * 1024, len = 30 + r() * 160, a = (r() - 0.5) * 1.2;
      g.strokeStyle = r() < 0.5 ? `rgba(205,215,205,${(r() * 0.07).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.14).toFixed(3)})`;
      g.lineWidth = r() < 0.8 ? 1 : 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * 1024, y = r() * 1024;
      const rg = g.createRadialGradient(x, y, 4, x, y, 60 + r() * 90);
      rg.addColorStop(0, `rgba(6,10,14,${(0.10 + r() * 0.14).toFixed(2)})`); rg.addColorStop(1, 'rgba(6,10,14,0)');
      g.fillStyle = rg; g.fillRect(x - 160, y - 160, 320, 320);
    }
    return c;
  }
  // dark teal steel-panel walls (lobby wallCanvas: seams, recessed panels, bolts, stencils)
  function wallCanvas() {
    const { c, x: g } = cv(1024, 1024); const r = rng(21);
    g.fillStyle = '#2d3835'; g.fillRect(0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x += 256) {
      const lg = g.createLinearGradient(x, 0, x + 256, 0);
      lg.addColorStop(0, 'rgba(255,255,255,.07)'); lg.addColorStop(0.1, 'rgba(255,255,255,.015)');
      lg.addColorStop(0.85, 'rgba(0,0,0,.04)'); lg.addColorStop(1, 'rgba(0,0,0,.32)');
      g.fillStyle = lg; g.fillRect(x, 0, 256, 1024);
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x - 3, 0, 6, 1024);
      g.fillStyle = 'rgba(185,200,190,.14)'; g.fillRect(x + 3, 0, 2, 1024);
      for (let y = 36; y < 1024; y += 128) {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x + 22, y + 1, 4, 0, TAU); g.fill();
        g.fillStyle = 'rgba(180,190,180,.32)'; g.beginPath(); g.arc(x + 22, y, 3, 0, TAU); g.fill();
      }
    }
    for (const y of [0, 341, 682]) {
      g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(0, y, 1024, 5);
      g.fillStyle = 'rgba(185,200,190,.12)'; g.fillRect(0, y + 5, 1024, 2);
    }
    for (let x = 0; x < 1024; x += 256) for (const y0 of [44, 385, 726]) {
      const rg = g.createLinearGradient(0, y0, 0, y0 + 250);
      rg.addColorStop(0, 'rgba(255,255,255,.055)'); rg.addColorStop(0.12, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(0,0,0,.18)');
      g.fillStyle = rg; g.fillRect(x + 28, y0, 200, 250);
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(x + 28, y0, 200, 250);
      g.strokeStyle = 'rgba(185,200,190,.09)'; g.lineWidth = 1; g.strokeRect(x + 31, y0 + 3, 196, 244);
    }
    g.font = '900 44px "Arial Narrow", Arial, sans-serif';
    g.fillStyle = 'rgba(225,215,195,.10)';
    g.fillText('F-02', 64, 480); g.fillText('NO STEP', 580, 812); g.fillText('GATE 01', 300, 140);
    g.fillStyle = 'rgba(200,150,86,.24)'; g.fillRect(66, 500, 90, 10);
    for (let i = 0; i < 70; i++) {
      const x = r() * 1024, y = r() * 1024, len = 20 + r() * 120, a = (r() - 0.5) * 1.4;
      g.strokeStyle = r() < 0.5 ? `rgba(215,210,195,${(r() * 0.08).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.16).toFixed(3)})`;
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
  // brushed steel (lobby steelCanvas; tinted by each material's colour)
  function steelCanvas() {
    const { c, x: g } = cv(256, 256); const r = rng(41);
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
  // ribbed steel deck ceiling (lobby deckCanvas: 4x4 riveted panels)
  function deckCanvas() {
    const { c, x: g } = cv(1024, 1024); const r = rng(61); const P = 256;
    g.fillStyle = '#5f6660'; g.fillRect(0, 0, 1024, 1024);
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
      const x0 = px * P, y0 = py * P;
      const tone = 92 + Math.floor(r() * 18);
      g.fillStyle = `rgb(${tone + Math.floor((r() - 0.5) * 8)},${tone + 4},${tone})`;
      g.fillRect(x0, y0, P, P);
      for (let i = 0; i < 110; i++) {
        const y = y0 + r() * P, x = x0 + r() * P, len = 12 + r() * 90;
        g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${(r() * 0.05).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.07).toFixed(3)})`;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 3); g.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const side = Math.floor(r() * 4);
        let x = x0 + 8 + r() * (P - 16), y = y0 + 8 + r() * (P - 16);
        if (side === 0) y = y0 + 5 + r() * 12; else if (side === 1) y = y0 + P - 5 - r() * 12;
        else if (side === 2) x = x0 + 5 + r() * 12; else x = x0 + P - 5 - r() * 12;
        g.strokeStyle = r() < 0.5 ? `rgba(210,215,205,${(0.08 + r() * 0.10).toFixed(2)})` : `rgba(20,24,22,${(0.10 + r() * 0.12).toFixed(2)})`;
        g.lineWidth = 1 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() * 26 - 13), y + (r() * 10 - 5)); g.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const x = x0 + r() * P, y = y0 + r() * P, rad = 18 + r() * 44;
        const rg = g.createRadialGradient(x, y, 2, x, y, rad);
        rg.addColorStop(0, `rgba(18,22,20,${(0.06 + r() * 0.08).toFixed(2)})`); rg.addColorStop(1, 'rgba(18,22,20,0)');
        g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    for (let p = 0; p < 4; p++) {
      const q = p * P;
      g.fillStyle = 'rgba(9,12,10,.9)'; g.fillRect(q, 0, 4, 1024); g.fillRect(0, q, 1024, 4);
      g.fillStyle = 'rgba(214,220,212,.20)'; g.fillRect(q + 4, 0, 2, 1024); g.fillRect(0, q + 4, 1024, 2);
      for (let i = 16; i < 1024; i += 32) {
        for (const [x, y] of [[q + 2, i], [i, q + 2]]) {
          g.fillStyle = 'rgba(8,10,9,.78)'; g.beginPath(); g.arc(x + 0.8, y + 0.8, 3.6, 0, TAU); g.fill();
          g.fillStyle = '#7d857e'; g.beginPath(); g.arc(x, y, 2.9, 0, TAU); g.fill();
          g.fillStyle = 'rgba(228,234,228,.6)'; g.beginPath(); g.arc(x - 0.9, y - 0.9, 1.0, 0, TAU); g.fill();
        }
      }
    }
    return c;
  }
  // dark stained timber for the counters and planters
  function planksCanvas() {
    const { c, x: g } = cv(512, 512); const r = rng(71);
    g.fillStyle = '#231c15'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      const tone = 46 + Math.floor(r() * 16);
      g.fillStyle = `rgb(${tone + 12},${tone},${tone - 8})`;
      g.fillRect(0, y + 2, 512, 60);
      for (let i = 0; i < 26; i++) {
        const yy = y + 6 + r() * 50, len = 20 + r() * 120, xx = r() * 512;
        g.strokeStyle = r() < 0.5 ? `rgba(255,225,180,${(r() * 0.07).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.25).toFixed(3)})`;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + len, yy + (r() - 0.5) * 3); g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, y, 512, 3);
      g.fillStyle = 'rgba(220,190,140,.08)'; g.fillRect(0, y + 3, 512, 1);
    }
    return c;
  }
  // exterior concrete (apron, walkway, dock): worn grey with joints and cracks
  function concreteCanvas() {
    const { c, x: g } = cv(512, 512); const r = rng(83);
    g.fillStyle = '#5f6662'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) {
      const x = r() * 512, y = r() * 512, rad = 16 + r() * 70;
      g.fillStyle = r() < 0.5 ? `rgba(215,220,210,${(r() * 0.05).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.10).toFixed(3)})`;
      g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 3;
    g.strokeRect(0, 0, 512, 512); g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke();
    g.strokeStyle = 'rgba(210,215,205,.08)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(259, 0); g.lineTo(259, 512); g.moveTo(0, 259); g.lineTo(512, 259); g.stroke();
    for (let i = 0; i < 34; i++) {
      const x = r() * 512, y = r() * 512, len = 16 + r() * 90, a = (r() - 0.5) * 1.4;
      g.strokeStyle = r() < 0.5 ? `rgba(215,220,210,${(r() * 0.06).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.16).toFixed(3)})`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    return c;
  }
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

  const steelMap = ctex(steelCanvas());
  const M = (color, map) => new THREE.MeshBasicMaterial({ color, map });
  const colors = {
    floor: M(0xffffff, ctex(floorCanvas())),
    wall: M(0xffffff, ctex(wallCanvas())),
    panel: M(0x5c6862, steelMap),
    steel: M(0x8b958d, steelMap),
    deep: M(0x434c46, steelMap),
    dark: basic(0x141817),
    deck: M(0xb8c0ba, ctex(deckCanvas())),
    wood: M(0xffffff, ctex(planksCanvas())),
    apron: M(0xffffff, ctex(concreteCanvas())),
    field: basic(0x77856a),
    dirt: basic(0x9a8e76),
    dock: M(0xdfe3df, ctex(concreteCanvas())),
    seat: M(0x3c586c, steelMap),
    brick: basic(0x4a423a),
    door: M(0x68777a, steelMap),
    glass: new THREE.MeshBasicMaterial({ color: 0x7ea7bb, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide }),
    trim: basic(0xb9b3a2),
    inlay: basic(0x77807a),
    amber: new THREE.MeshBasicMaterial({ color: 0xd08a44, toneMapped: false }),
    light: new THREE.MeshBasicMaterial({ color: 0xffe7c2, toneMapped: false }),
    crate: basic(0x4c3f2c), crateTop: basic(0x392f20), bagR: basic(0x5a2b28), bagB: basic(0x253a52),
    bagG: basic(0x364a2c), chain: basic(0x5a625d),
    cyan: new THREE.MeshBasicMaterial({ color: 0xf5dfbf, toneMapped: false }),
    ring: basic(0x222a27), rock: basic(0x5c635f), leaf: basic(0x2f4a36), screen: basic(0x0b1c24),
    lampOpen: new THREE.MeshBasicMaterial({ color: 0x6fe0c8, toneMapped: false }),
    lampShut: new THREE.MeshBasicMaterial({ color: 0xe0893c, toneMapped: false }),
  };
  // the procedural art is the final look; applyTextures stays for main.js's
  // existing call contract
  function applyTextures() {
    for (const mat of Object.values(colors)) if (mat && mat.isMeshBasicMaterial) mat.needsUpdate = true;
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
  // steps drawn on a flat ramp: dark steel treads with a cream nosing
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
  // amber edge lines + hazard chevrons at the shutter mouth
  addBox('amber', .3, .02, 10.4, front - 2.6, .014, 0);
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
  chevStrip(10.2, 0.8, front - 5.4, 0);                  // shutter threshold
  for (const s of [-1, 1]) chevStrip(floorW - 3.5, 0.42, midX, s * (hw - 1.25)); // wall edge lanes
  chevStrip(10.0, 0.36, front + 7.5, 4.15);                // apron walkway edges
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
    // dark wall base all round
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
    // painted lamp pools: warm under the ceiling strips, cool at the windows and door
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
  // wall-base grime band (lobby wallBase): one gradient strip per inside wall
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
  for (const side of [-1, 1]) {
    const z = side * wallZ;
    // painted dado up to the window band
    addBox('wall', floorW, 4.5, .5, midX, 2.25, z, { tile: 5.2 });
    // big window band: you see the apron, trees and mountains through it
    addBox('glass', floorW - 1.2, 5.7, .12, midX, 7.55, z);
    for (let x = back + 2; x <= front - 2; x += 4) addBox('steel', .24, 6.0, .38, x, 7.55, z);
    addBox('steel', floorW, .3, .46, midX, 4.55, z);
    addBox('amber', floorW - 6, .07, .05, midX, 4.63, z - side * .25);
    addBox('steel', floorW, .3, .46, midX, 10.55, z);
    // upper band to the roof
    addBox('wall', floorW, ceiling - 10.7, .5, midX, 10.7 + (ceiling - 10.7) / 2, z, { tile: 5.2 });
    // horizontal cladding ribs
    for (let y = .9; y < 4.3; y += 1.1) addBox('steel', floorW - .8, .1, .12, midX, y, z - side * .28);
    for (let y = 11.3; y < ceiling - .5; y += 1.1) addBox('steel', floorW - .8, .1, .12, midX, y, z - side * .28);
    // structural columns on the inside face
    for (let x = back + 2; x <= front - 1; x += 6) {
      addBox('panel', .6, ceiling, .95, x, ceiling / 2, z - side * .5, { tile: 2.4 });
      addBox('deep', 1.0, .38, 1.5, x, ceiling - .2, z - side * .8);
    }
    // one solid collider for the whole side wall (glass included)
    col(floorW, ceiling, .5, midX, ceiling / 2, z);
    // wall banners carrying the plane's wolf art
    addPlane('banner', 18, 2.0, midX, ceiling - 1.6, z - side * .80, side > 0 ? Math.PI : 0);
    addPlane('banner', 8, .9, back + 8, ceiling - 1.8, z - side * .8, side > 0 ? Math.PI : 0);
    // service pipes along the dado
    for (const [py, pr] of [[1.15, .13], [1.62, .09]]) addCyl('chain', pr, floorW - 3, midX, py, z - side * .58, 'x', 8);
  }
  // back wall: painted concrete with the big wolf mural over check-in
  addBox('wall', .6, ceiling, floorD, back, ceiling / 2, 0, { tile: 5.2 });
  col(.6, ceiling, floorD, back, ceiling / 2, 0);
  for (let z = -hw + 3; z <= hw - 3; z += 5) addBox('steel', .5, ceiling, .35, back + .55, ceiling / 2, z);
  const muralTex = new THREE.TextureLoader().load(TEX('wall-wolf.webp'));
  muralTex.colorSpace = THREE.SRGBColorSpace; muralTex.anisotropy = 8;
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(15, 9.4),
    new THREE.MeshBasicMaterial({ map: muralTex, transparent: true, opacity: .97 }));
  mural.position.set(back + .74, 7.4, 0); mural.rotation.y = Math.PI / 2;
  visual.add(mural);
  const bannerTex = new THREE.TextureLoader().load(TEX('wall-banner.webp'));
  bannerTex.colorSpace = THREE.SRGBColorSpace; bannerTex.anisotropy = 8;
  colors.banner = new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, opacity: .95 });

  // ============================ roof =======================================
  addBox('deck', floorW, .5, floorD, midX, ceiling + .25, 0, { tile: 4.5 });
  for (let x = back + 4; x <= front - 2; x += 6) {
    for (const s of [-1, 1]) addBox('deep', .45, ceiling - .4, .45, x, (ceiling - .4) / 2, s * (hw - .8));
    addBox('steel', .4, .55, floorD - 1.2, x, ceiling - .55, 0, { tile: 3 });
    addBox('steel', .3, .4, floorD - 1.2, x, ceiling - .7, 0, { tile: 3 });
    for (let z = -(hw - 2); z < hw - 2; z += 3) {
      addBarYZ('deep', x, ceiling - .5, z, ceiling - .85, z + 1.5, .11);
      addBarYZ('deep', x, ceiling - .85, z + 1.5, ceiling - .5, z + 3, .11);
    }
  }
  for (const z of [-15, -10, -5, 0, 5, 10, 15]) addBox('deep', floorW - 2, .3, .3, midX, ceiling - .2, z);
  // strip lights down the hall
  for (const z of [-13, -8, -3, 2, 7, 12]) addBox('light', floorW - 10, .16, .85, midX, ceiling - 1.15, z);
  for (const x of [back + 6, back + 14, back + 22, back + 30]) addBox('light', .85, .16, floorD - 10, x, ceiling - 1.15, 0);

  // ============================ front wall + shutter =======================
  // header over the opening, and the track the leaves run on
  addBox('wall', .7, ceiling - doorTop, floorD, front, doorTop + (ceiling - doorTop) / 2, 0, { tile: 5.2 });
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
    const gz = 14.6, gx = front - .32;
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
    for (let i = 0; i < 7; i++) put(.42, .22, leafDepth, 0, .72 + i * 1.24, 0);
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
    leafArt.position.set(-.22, 6.4, right ? -leafDepth * 0.5 : leafDepth * 0.5); leafArt.rotation.y = -Math.PI / 2; mesh.add(leafArt);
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
  // check-in counters along the back wall with luggage belts and screens
  for (const cz of [-13, -6.5, 0, 6.5, 13]) {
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
  for (let z = -16; z <= 16; z += 4) {
    addCyl('steel', .05, .95, back + 6.6, .48, z, 'y', 8);
    addCyl('deep', .22, .05, back + 6.6, .025, z, 'y', 10);
  }
  addBox('deep', .05, .07, 32, back + 6.6, .92, 0);
  col(.26, .96, 32, back + 6.6, .48, 0);

  // airport seating: rows of benches on the right, looking at the windows
  const bench = (bx, bz) => {
    addBox('steel', .72, .12, 6.2, bx, .44, bz, { tile: 1.2 });
    for (const dz of [-2.7, 0, 2.7]) addBox('deep', .72, .42, .16, bx, .21, bz + dz);
    for (let i = 0; i < 4; i++) addBox('seat', .62, .1, 1.35, bx, .55, bz - 2.1 + i * 1.4, { tile: 1.2 });
    addBox('seat', .12, .6, 6.2, bx - .38, .92, bz, { tile: 1.2 });
    for (const dz of [-3.05, -.7, 1.4, 3.05]) addBox('steel', .78, .06, .1, bx, .78, bz + dz);
    col(.95, .6, 6.3, bx, .55, bz);
  };
  for (const bz of [10.8, 14.2]) for (const bx of [-15, -9.5]) bench(bx, bz);

  // planters with low-poly shrubs
  const planter = (px, pz) => {
    addBox('wood', 2.4, .85, 2.4, px, .425, pz, { tile: 1.6 });
    addBox('dirt', 2.1, .1, 2.1, px, .88, pz, { tile: 1.6 });
    addBall('leaf', .62, px - .35, 1.45, pz - .2, 1, 1.1, 1);
    addBall('leaf', .52, px + .42, 1.35, pz + .3, 1, 1.05, 1);
    addBall('leaf', .46, px + .1, 1.72, pz - .38, 1, 1, 1);
    col(2.5, 1.0, 2.5, px, .5, pz);
  };
  planter(-1, -15.2); planter(-1, 15.2); planter(13, -15.2); planter(13, 15.2);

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
  pile(back + 7.2, -15.4); pile(back + 7.2, 15.4); pile(-11.5, 8.8); pile(front - 3.6, -13);

  // gate-lounge mezzanine in the left corner, reached by a flat stair ramp
  {
    const px = -12.5, pz = -13.5; // platform x -16.5..-8.5, z -17.5..-9.5, top 3.0
    addBox('panel', 8, 2.84, 8, px, 1.42, pz, { tile: 3.2 });
    addBox('floor', 8.4, .16, 8.4, px, 2.92, pz, { tile: 4 });
    col(8.4, 3.0, 8.4, px, 1.5, pz);
    // stair ramp (flat, steps texture): run 5.2 m, rise 3.0 m, off the +X edge
    const ang = Math.atan2(3.0, 5.2), len = Math.hypot(5.2, 3.0);
    addBox('steps', len, .24, 3.6, -5.9, 1.5, -13.5, { rotZ: -ang, tile: 1.5 });
    for (const zz of [-15.4, -11.6]) {
      addBox('steel', len, .08, .1, -5.9, 2.5, zz, { rotZ: -ang });
      addCyl('steel', .05, 1.05, -8.4, 3.5, zz, 'y', 8);
      addCyl('steel', .05, 1.05, -3.4, .55, zz, 'y', 8);
    }
    // railing on the platform's open edges (gap left open for the stair)
    const posts = [];
    for (const zz of [-17.1, -15.7]) posts.push([-8.5, zz]);
    for (const zz of [-11.3, -9.9]) posts.push([-8.5, zz]);
    for (const xx of [-16.2, -13.4, -10.9]) posts.push([xx, -9.5]);
    for (const [xx, zz] of posts) addCyl('steel', .05, 1.05, xx, 3.52, zz, 'y', 8);
    addBox('steel', .1, .09, 2.0, -8.5, 4.02, -16.4);
    addBox('steel', .1, .09, 2.0, -8.5, 4.02, -10.6);
    addBox('steel', 8.0, .09, .1, -12.5, 4.02, -9.5);
    // departure monitor on the platform, facing the hall
    addBox('deep', .5, 1.3, .12, -12.5, 4.0, -9.44);
    addPlane('screen', 1.15, .62, -12.5, 4.1, -9.36, 0);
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
    // apron corridor: keeps runners between the shutter and the marker
    col(4, 4, 1, front + 2, 2, 11);
    col(4, 4, 1, front + 2, 2, -11);
    col(1, 4, 24, front + 2.6, 2, 0);
  }

  // ============================ mountains ==================================
  // ridge line ringing the whole airfield so nothing beyond it is reachable
  {
    const cx = 26, cz = 0, seg = 300, rings = 14, R0 = 118, R1 = 300;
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
  // GTA Vice City mission marker: one crisp glowing red/blue ring flat on the
  // apron at the plane door with a clean red/blue light column that fades out
  // at the top, instead of a wide blurry white cone. It fades in as the
  // shutter opens and pulses.
  const zoneGroup = new THREE.Group();
  zoneGroup.position.set(ZONE.x, -.005, ZONE.z);
  visual.add(zoneGroup);
  const ztex = (c) => ctex(c);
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
  const zoneRingRedMat = new THREE.MeshBasicMaterial({ color: 0xff3a5c, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide });
  const zoneRingRed = new THREE.Mesh(new THREE.RingGeometry(ZONE.r * .90, ZONE.r * .955, 72), zoneRingRedMat);
  zoneRingRed.rotation.x = -Math.PI / 2; zoneRingRed.position.y = .056; zoneGroup.add(zoneRingRed);
  const zoneRingBlueMat = new THREE.MeshBasicMaterial({ color: 0x4c9bff, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide });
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
  loadBuildModel(new URL('./plane-grey.glb', import.meta.url).href).then((g) => {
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
