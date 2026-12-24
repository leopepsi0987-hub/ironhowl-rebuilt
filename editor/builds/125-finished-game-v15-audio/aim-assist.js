// Ironhowl aim assist + Free Fire style reticle.
// Ported from the capsules aim test (ironhowl-aim-test/caps2.html) and PR #78
// (Build 123) to the live Build 125 folder: one assist path, acquire/release
// hysteresis, torso attraction, lift stored apart with slow climb, 0.4x drag on
// FIRE, occlusion check, scoped sensitivity path, FF reticle and a zoomed
// reticle for scope mode. The #78 ?debug readout is dropped (Build 125 has no
// ?debug state to read).
// Review pass (24 Dec): the acquire/release test is a true angular cone (dot of
// unit vectors, so it stays a real cone at any pitch), occlusion samples head /
// torso / lower body so a head over cover still counts, scoped lock has its own
// friction constant (wired in main.js), and the reticle plus lock ring are
// small and tight instead of the old 58px circle. Exported API unchanged.
import * as THREE from 'three';
import { rayHit } from './world.js';

export const AIM = {
  hip: 0.0028, scope: 0.00155, cone: 0.105, release: 0.19,
  friction: 0.7, scopeFriction: 0.5, pull: 15, liftMax: 0.30, liftDamp: 3.5, range: 50, interval: 0.11,
};

const COS_CONE = Math.cos(AIM.cone);
const COS_RELEASE = Math.cos(AIM.release);
const PITCH_LIMIT = 1.45;
const TORSO = 0.55;
// visible-test samples as a fraction of the fighter's height: head, upper torso, lower body
const VIS_SAMPLES = [0.92, TORSO, 0.35];
const _origin = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _dir = new THREE.Vector3();

function angDelta(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }

// Camera aim direction from yaw/pitch, exactly as main.js builds the camera
// (camera.rotation.set(0,0,0); camera.rotateY(yaw); camera.rotateX(pitch)): the
// -Z forward axis maps to (-sin(yaw)cos(pitch), sin(pitch), -cos(yaw)cos(pitch)).
// Same convention as shotDir (-sin(yaw), 0, -cos(yaw)) and atan2(-dx, -dz).
function aimDir(yaw, pitch, out) {
  const cp = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
}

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

  // Angles from the camera's aim origin to a fighter's torso (for the pull).
  function anglesTo(f) {
    const h = f.height || 1.8;
    const tx = f.pos.x - _origin.x, ty = f.pos.y + h * TORSO - _origin.y, tz = f.pos.z - _origin.z;
    const flat = Math.hypot(tx, tz) || 1e-6;
    const dist = Math.hypot(tx, ty, tz) || 1e-6;
    return { yawT: Math.atan2(-tx, -tz), pitchT: Math.atan2(ty, flat), dist };
  }

  // cos of the real angle between the aim direction and the direction to the
  // fighter's torso: 1 = dead on. Comparing this against cos(cone) / cos(release)
  // makes the acquisition cone a true cone at any pitch.
  function aimCos(f, yaw, pitch) {
    const h = f.height || 1.8;
    const tx = f.pos.x - _origin.x, ty = f.pos.y + h * TORSO - _origin.y, tz = f.pos.z - _origin.z;
    const dist = Math.hypot(tx, ty, tz) || 1e-6;
    aimDir(yaw, pitch, _aim);
    return (_aim.x * tx + _aim.y * ty + _aim.z * tz) / dist;
  }

  // World occlusion check: visible if ANY sample (head over cover, upper torso,
  // lower body) is clear, each along its own line with the same d - 0.6 margin.
  function visibleTo(f) {
    const h = f.height || 1.8;
    for (const s of VIS_SAMPLES) {
      const dx = f.pos.x - _origin.x, dy = f.pos.y + h * s - _origin.y, dz = f.pos.z - _origin.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      _dir.set(dx / d, dy / d, dz / d);
      if (!rayHit(_origin, _dir, Math.max(0, d - 0.6))) return true;
    }
    return false;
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
        const c = aimCos(f, p.yaw, p.pitch + state.lift);
        const vis = c >= COS_RELEASE && a.dist <= AIM.range && visibleTo(f);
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
        const c = aimCos(f, p.yaw, p.pitch + state.lift);
        if (c < COS_CONE) continue;
        if (!visibleTo(f)) continue;
        if (!best || c > best.c) best = { f, c };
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

  // Small, tight FF reticle: nothing like the old 58px circle that swallowed the
  // target. Base scale 1 is a 14px outer ring, 18px faint halo, 8-14px ticks and
  // a 1.8px dot; the scope/sniper scales are capped so it never grows big again.
  function drawReticle(W, H, col, alpha, scale, lock) {
    const cx = W / 2, cy = H / 2;
    g.save();
    g.globalAlpha = alpha;
    // faint halo just outside the ring
    g.beginPath(); g.arc(cx, cy, 18 * scale, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1 * scale; g.stroke();
    // outer ring
    g.beginPath(); g.arc(cx, cy, 14 * scale, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = 1.6 * scale; g.stroke();
    // 4 short ticks
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * 8 * scale, cy - Math.cos(a) * 8 * scale);
      g.lineTo(cx + Math.sin(a) * 14 * scale, cy - Math.cos(a) * 14 * scale);
      g.strokeStyle = col; g.lineWidth = 1.6 * scale; g.stroke();
    }
    // centre dot
    g.beginPath(); g.arc(cx, cy, 1.8 * scale, 0, Math.PI * 2); g.fillStyle = lock ? '#ffc440' : '#fff'; g.fill();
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
    // the target's own projected body radius, but kept small and thin
    const r = THREE.MathUtils.clamp(bodyPx * 0.42, 8, 26);
    g.save();
    g.strokeStyle = 'rgba(255,196,64,.9)';
    g.lineWidth = 1.5;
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
      const scale = Math.min(1.55, Math.max(1.05, zoom * 0.35)); // outer ring tops out at ~22px
      drawReticle(W, H, col, alpha, scale, lock);
    } else if (!o.sniper) {
      drawReticle(W, H, col, alpha, 1, lock);
    } else {
      // bolt-action sniper outside scope keeps a minimal FF dot ring
      drawReticle(W, H, col, alpha, 0.8, lock);
    }
    if (lock) drawLockRing(W, H, state.locked, o.camera);
  }

  return { state, step, addLift, reset, hide, drawHud };
}
