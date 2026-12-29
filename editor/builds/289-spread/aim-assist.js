// Ironhowl aim assist + Free Fire style reticle.
// Ported from the capsules aim test (ironhowl-aim-test/caps2.html) and PR #78
// (Build 123) to the live Build 125 folder: one assist path, acquire/release
// hysteresis, torso attraction, lift stored apart with slow climb, 0.4x drag on
// FIRE, occlusion check, scoped sensitivity path, FF reticle and a zoomed
// reticle for scope mode. The #78 ?debug readout is dropped (Build 125 has no
// ?debug state to read).
import * as THREE from 'three';
import { rayHit } from './world.js';

export const AIM = {
  hip: 0.0028, scope: 0.00155, cone: 0.105, release: 0.19,
  friction: 0.7, pull: 15, liftMax: 0.30, liftDamp: 3.5, range: 50, interval: 0.11,
};

const PITCH_LIMIT = 1.45;
const TORSO = 0.55;
const _origin = new THREE.Vector3();
const _torso = new THREE.Vector3();
const _dir = new THREE.Vector3();

function angDelta(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }

export function createAimAssist() {
  const state = { locked: null, lift: 0, visible: false };
  let canvas = null, g = null, dpr = 1;

  function ensureDom() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.id = 'ffreticle';
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:31;display:none;';
    document.body.appendChild(canvas);
    g = canvas.getContext('2d');
  }

  function sizeCanvas() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const w = innerWidth, h = innerHeight;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [w, h];
  }

  // Angles from the camera's aim origin to a fighter's torso.
  function anglesTo(f) {
    const h = f.height || 1.8;
    _torso.set(f.pos.x, f.pos.y + h * TORSO, f.pos.z);
    const dx = _torso.x - _origin.x, dy = _torso.y - _origin.y, dz = _torso.z - _origin.z;
    const flat = Math.hypot(dx, dz) || 1e-6;
    const dist = Math.hypot(dx, dy, dz) || 1e-6;
    return { yawT: Math.atan2(-dx, -dz), pitchT: Math.atan2(dy, flat), dist };
  }

  function angErr(a, yaw, pitch) {
    return Math.hypot(angDelta(a.yawT, yaw), a.pitchT - pitch);
  }

  // World occlusion check along the line to the torso (torso already in _torso).
  function visibleTo() {
    const dx = _torso.x - _origin.x, dy = _torso.y - _origin.y, dz = _torso.z - _origin.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    _dir.set(dx / d, dy / d, dz / d);
    return !rayHit(_origin, _dir, Math.max(0, d - 0.6));
  }

  function addLift(v) {
    state.lift = THREE.MathUtils.clamp(state.lift + v, -AIM.liftMax, AIM.liftMax);
  }

  // One assist step per frame: acquire/release hysteresis, torso pull, stored lift.
  function step(dt, o) {
    const p = o && o.p;
    if (!o || !o.enabled || !p) {
      state.locked = null; state.visible = false;
      if (!o || !o.firing) state.lift *= Math.exp(-AIM.liftDamp * dt);
      return;
    }
    o.camera.getWorldPosition(_origin);
    let locked = null;
    if (state.locked) {
      const f = state.locked;
      if (f.alive && !f.downed) {
        const a = anglesTo(f);
        const e = angErr(a, p.yaw, p.pitch + state.lift);
        const vis = e < AIM.release && a.dist <= AIM.range && visibleTo();
        state.visible = vis;
        if (vis) locked = f;
      }
    }
    if (!locked) {
      let best = null;
      for (const f of (o.fighters || [])) {
        if (!f || f === p || !f.alive || f.downed || f.team === p.team) continue;
        const a = anglesTo(f);
        if (a.dist > AIM.range) continue;
        const e = angErr(a, p.yaw, p.pitch + state.lift);
        if (e >= AIM.cone) continue;
        if (!visibleTo()) continue;
        if (!best || e < best.e) best = { f, e };
      }
      if (best) { locked = best.f; state.visible = true; }
      else if (!locked) state.visible = false;
    }
    state.locked = locked;
    if (locked) {
      const a = anglesTo(locked);
      const k = 1 - Math.exp(-AIM.pull * dt);
      p.yaw += angDelta(a.yawT, p.yaw) * k;
      p.pitch += (a.pitchT + state.lift - p.pitch) * k;
      if (o.firing) state.lift *= Math.exp(-AIM.liftDamp * dt);
    } else if (!o.firing) {
      state.lift *= Math.exp(-AIM.liftDamp * dt);
    }
    p.pitch = THREE.MathUtils.clamp(p.pitch, -PITCH_LIMIT, PITCH_LIMIT);
  }

  function reset() { state.locked = null; state.lift = 0; state.visible = false; }
  function hide() {
    if (canvas) canvas.style.display = 'none';
  }

  // Build 140: the reticle was a 116 px ring with 20 px ticks, far too big on a phone.
  // Same shape, scaled down to a 26 px ring with short ticks, so it marks the aim point
  // without covering what you are shooting at.
  function drawReticle(W, H, col, alpha, scale, lock) {
    const cx = W / 2, cy = H / 2;
    g.save();
    g.globalAlpha = alpha;
    // outer ring + faint halo
    g.beginPath(); g.arc(cx, cy, 13 * scale, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = 1.6 * scale; g.stroke();
    g.beginPath(); g.arc(cx, cy, 16.5 * scale, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1 * scale; g.stroke();
    // 4 short ticks outside the ring
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * 17 * scale, cy - Math.cos(a) * 17 * scale);
      g.lineTo(cx + Math.sin(a) * 24 * scale, cy - Math.cos(a) * 24 * scale);
      g.strokeStyle = col; g.lineWidth = 1.8 * scale; g.stroke();
    }
    // centre dot
    g.beginPath(); g.arc(cx, cy, 1.7 * scale, 0, Math.PI * 2); g.fillStyle = lock ? '#ffc440' : '#fff'; g.fill();
    g.restore();
  }

  function drawLockRing(W, H, f, camera) {
    camera.updateMatrixWorld();
    const h = f.height || 1.8;
    const feet = new THREE.Vector3(f.pos.x, f.pos.y, f.pos.z).project(camera);
    const head = new THREE.Vector3(f.pos.x, f.pos.y + h, f.pos.z).project(camera);
    if (Math.abs(feet.z) > 1 || Math.abs(head.z) > 1) return;
    const bodyPx = Math.abs((head.y - feet.y) * H / 2);
    if (bodyPx < 2) return;
    const cx = W / 2 + (feet.x) * W / 2;
    const cy = H / 2 - ((feet.y + head.y) / 2) * H / 2;
    const r = Math.max(10, bodyPx * 0.42);
    g.save();
    g.strokeStyle = 'rgba(255,196,64,.9)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  function drawHud(o) {
    if (!o || !o.p) { hide(); return; }
    ensureDom();
    if (!o.visible) { hide(); return; }
    const [W, H] = sizeCanvas();
    canvas.style.display = 'block';
    g.clearRect(0, 0, W, H);
    const lock = !!state.locked;
    const col = lock ? '#ffc440' : '#ffffff';
    const alpha = lock ? 0.95 : 0.8;
    if (o.scopeOn) {
      // scoped reticle, zoomed for scope mode
      const zoom = o.p?.weapon?.def.zoom || 1;
      const scale = Math.min(2.4, Math.max(1.3, zoom * 0.55));
      drawReticle(W, H, col, alpha, scale, lock);
    } else if (!o.sniper) {
      drawReticle(W, H, col, alpha, 1, lock);
    } else {
      // bolt-action sniper outside scope keeps a minimal FF dot ring
      drawReticle(W, H, col, alpha, 0.6, lock);
    }
    if (lock) drawLockRing(W, H, state.locked, o.camera);
  }

  return { state, step, addLift, reset, hide, drawHud };
}