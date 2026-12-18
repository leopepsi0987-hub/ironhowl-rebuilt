// Combat: weapon runtime, firing, damage, tracers, hit feedback.
import * as THREE from 'three';
import { A, playSound } from './assets.js';
import { WEAPONS, damageAt, ammoType } from './config.js';
import { rayHit } from './world.js';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const SEG = new THREE.Vector3();

export class Weapon {
  constructor(id) {
    this.set(id);
    this.ammo = this.def.mag;
    this.cd = 0;            // time until next allowed shot
    this.burstLeft = 0;
    this.reloading = 0;
    this.recoil = 0;        // accumulated recoil 0..1
    this.reserve = Infinity; // spare rounds (finite in battle royale)
  }
  set(id) { this.id = id; this.def = WEAPONS[id]; }
  get ammoType() { return ammoType(this.def); }
  get reserve() { return this.ammoPool && this.ammoType ? this.ammoPool[this.ammoType] || 0 : this._reserve; }
  set reserve(n) { if (this.ammoPool && this.ammoType) this.ammoPool[this.ammoType] = n; else this._reserve = n; }
  get melee() { return this.def.mode === 'melee'; }
  canFire() { return this.cd <= 0 && this.reloading <= 0 && (this.def.mag === 0 || this.ammo > 0); }
  startReload(sound = playSound) {
    if (this.reloading > 0 || this.def.mag === 0 || this.ammo >= this.def.mag || this.reserve <= 0) return false;
    this.reloading = this.def.reload;
    sound('reload', 0.5);
    return true;
  }
  update(dt) {
    this.cd -= dt;
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) { const take = Math.min(this.def.mag - this.ammo, this.reserve); this.ammo += take; this.reserve -= take; }
    }
    this.recoil = Math.max(0, this.recoil - dt * 3.2);
  }
  onShot(sound = playSound) {
    if (this.def.mag > 0) this.ammo--;
    if (this.def.mode === 'auto') this.cd = this.def.interval;
    else if (this.def.mode === 'burst') {
      if (this.burstLeft > 0) { this.burstLeft--; this.cd = this.def.interval; }
      if (this.burstLeft === 0) this.cd = this.def.cycle;
    }
    else this.cd = this.def.cycle;
    this.recoil = Math.min(1, this.recoil + 0.16 * this.def.recoil);
    if (this.def.mag > 0 && this.ammo === 0) setTimeout(() => sound('dryfire', 0.4), 60);
  }
  startBurst() { if (this.def.mode === 'burst') this.burstLeft = this.def.shots; }
}

// ray vs vertical capsule (feet at pos, radius r, height h). Returns {t, head} or null.
const capsuleHit = { t: 0, head: false }; // Pally perf pass: shared result, no per-fighter object
export function rayCapsule(origin, dir, pos, r, h, headR = 0.22, out = null) {
  if (out) out.t = 0;
  // head sphere first
  tmp.set(pos.x, pos.y + h - headR, pos.z).sub(origin);
  const tHead = tmp.dot(dir);
  if (tHead > 0) {
    tmp2.copy(origin).addScaledVector(dir, tHead);
    const dx = tmp2.x - pos.x, dy = tmp2.y - (pos.y + h - headR), dz = tmp2.z - pos.z;
    if (dx * dx + dy * dy + dz * dz <= headR * headR * 1.7) {
      if (out) { out.t = tHead; out.head = true; return out; }
      return { t: tHead, head: true };
    }
  }
  // body cylinder (infinite in y, then clamp)
  const ox = origin.x - pos.x, oz = origin.z - pos.z;
  const dx = dir.x, dz = dir.z;
  const a = dx * dx + dz * dz;
  if (a < 1e-8) return null;
  const b = 2 * (ox * dx + oz * dz);
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0) return null;
  const y = origin.y + dir.y * t;
  if (y < pos.y || y > pos.y + h - headR * 0.5) return null;
  if (out) { out.t = t; out.head = false; return out; }
  return { t, head: false };
}

// One hitscan shot. fighters: [{id, team, pos(feet), height, radius, alive}]; selfId excluded.
// Returns {fighter, point, head, dist} or {point} (world hit) or null.
export function hitscan(shooter, origin, dir, fighters, maxDist = 250) {
  const wall = rayHit(origin, dir, maxDist);
  const wallT = wall ? origin.distanceTo(wall.point) : maxDist;
  let bestF = null, bestT = 0, bestHead = false;
  for (const f of fighters) {
    if (f === shooter || !f.alive || f.team === shooter.team) continue;
    const hit = rayCapsule(origin, dir, f.pos, f.radius + 0.08, f.height, 0.22, capsuleHit);
    if (hit && hit.t < wallT && (!bestF || hit.t < bestT)) { bestF = f; bestT = hit.t; bestHead = hit.head; }
  }
  if (bestF) {
    tmp.copy(origin).addScaledVector(dir, bestT);
    return { fighter: bestF, point: tmp.clone(), head: bestHead, dist: bestT };
  }
  if (wall) return { point: wall.point, dist: wallT, object: wall.object };
  return null;
}

// spread direction: cone around dir
const spreadT1 = new THREE.Vector3(), spreadT2 = new THREE.Vector3(), spreadOut = new THREE.Vector3();
export function applySpread(dir, rad) {
  if (rad <= 0) return dir;
  const a = Math.random() * Math.PI * 2;
  const r = (Math.random() + Math.random()) * 0.5 * rad;
  const up = Math.abs(dir.y) > 0.95 ? tmp2.set(1, 0, 0) : tmp2.set(0, 1, 0);
  const t1 = spreadT1.crossVectors(dir, up).normalize();
  const t2 = spreadT2.crossVectors(dir, t1).normalize();
  return spreadOut.copy(dir).addScaledVector(t1, Math.cos(a) * r).addScaledVector(t2, Math.sin(a) * r).normalize();
}

// ---- tracers & impacts ----
export class Effects {
  // Fixed pools (review F8): no per-shot geometry/material allocation, and the shared
  // impact geometry is never disposed (the old update() did both).
  constructor(scene) {
    this.scene = scene;
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9 });
    this.impactGeo = new THREE.SphereGeometry(0.06, 6, 6);
    this.impactMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
    this.pool = [];
    for (let i = 0; i < 64; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(g, this.tracerMat.clone()); // one material per slot, so the fade stays
      line.visible = false; line.frustumCulled = false;
      scene.add(line);
      const flash = new THREE.Mesh(this.impactGeo, this.impactMat);
      flash.visible = false;
      scene.add(flash);
      this.pool.push({ line, flash, ttl: 0, fttl: 0 });
    }
    this.next = 0;
  }
  dispose() {
    for (const it of this.pool) { it.line.geometry.dispose(); it.line.material.dispose(); }
    this.tracerMat.dispose(); this.impactGeo.dispose(); this.impactMat.dispose();
    this.pool.length = 0;
  }
  tracer(from, to) {
    const it = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    const a = it.line.geometry.getAttribute('position');
    a.setXYZ(0, from.x, from.y, from.z); a.setXYZ(1, to.x, to.y, to.z); a.needsUpdate = true;
    it.line.material.opacity = 0.9; it.line.visible = true;
    it.flash.position.copy(to); it.flash.scale.setScalar(1); it.flash.visible = true;
    it.ttl = 0.06; it.fttl = 0.08;
  }
  update(dt) {
    for (const it of this.pool) {
      if (it.ttl > 0) { it.ttl -= dt; it.line.material.opacity = Math.max(0, it.ttl / 0.06) * 0.9; if (it.ttl <= 0) it.line.visible = false; }
      if (it.fttl > 0) { it.fttl -= dt; it.flash.scale.multiplyScalar(1 + 6 * dt); if (it.fttl <= 0) it.flash.visible = false; }
    }
  }
}
