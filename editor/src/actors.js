// Fighters: skinned operative characters (player body + bots), movement physics, animation control.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { A, playSound } from './assets.js';
import { getHealClip } from './self-heal.js';
import { MOVE, OPERATIVES } from './config.js';
import { groundAt, rayHit, world } from './world.js';

const tmpDir = new THREE.Vector3();
const tmpO = new THREE.Vector3();
const headOrigin = new THREE.Vector3(), headSweep = new THREE.Vector3();
const HEAD_GAP = 0.015;
const HEAD_OFFSETS = [[0,0], [1,0], [-1,0], [0,1], [0,-1],
  [Math.SQRT1_2,Math.SQRT1_2], [Math.SQRT1_2,-Math.SQRT1_2],
  [-Math.SQRT1_2,Math.SQRT1_2], [-Math.SQRT1_2,-Math.SQRT1_2]];
const hitMatrix = new THREE.Matrix4(), hitNormalMatrix = new THREE.Matrix3();

export function makeCharacter(opId) {
  const op = OPERATIVES.find(o => o.id === opId);
  const src = A.gltf[opId] || (op && op.src && A.gltf[op.src]) || A.gltf.body;
  const obj = skClone(src.scene);
  obj.traverse((n) => {
    if (n.isMesh) {
      n.frustumCulled = false;
      // his request: HOWL is his self-insert, give the skin a dark tone
      if (n.material && n.material.name === 'Ch06_body') {
        n.material = n.material.clone();
        n.material.color.set(0x9e6b45);
      }
      // recolor variants tint the kit (hoodie/pants/shoes material)
      if (op && op.cloth && n.material && n.material.name === 'Ch06_body1') {
        n.material = n.material.clone();
        n.material.color.set(op.cloth);
      }
    }
  });
  const group = new THREE.Group();
  group.add(obj);
  const mixer = new THREE.AnimationMixer(obj);
  const actions = {};
  for (const [name, clip] of Object.entries(A.clips)) actions[name] = mixer.clipAction(clip);
  for (const clip of A.danceClips) actions['dance:' + clip.name] = mixer.clipAction(clip);
  return {group,inner:obj,mixer,actions,current:null,prepareHeal(){if(!actions.self_bandage){const clip=getHealClip();if(clip)actions.self_bandage=mixer.clipAction(clip);}return actions.self_bandage;}};
}

export function playAnim(ch, name, fade = 0.18, once = false) {
  const a = ch.actions[name];
  if (!a || ch.current === name) return;
  const prev = ch.actions[ch.current];
  a.reset();
  a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  a.clampWhenFinished = once;
  if (prev) { a.crossFadeFrom(prev, fade, false); }
  a.play();
  ch.current = name;
}

// capsule-based mover with acceleration, friction, coyote time and jump buffering
export class Mover {
  constructor(pos) {
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.grounded = false;
    this.coyote = 0; this.jumpBuf = 0;
    this.crouched = false;
    this.height = MOVE.standH;
    this.landedAt = 0;
    this.lastSafe = pos.clone();
  }
  heightNow() { return this.crouched ? MOVE.crouchH : MOVE.standH; }

  update(dt, wishX, wishZ, sprint, wantCrouch, jump, speedMul = 1) {
    this.crouched = wantCrouch;
    const speed = (this.crouched ? MOVE.crouch : sprint ? MOVE.sprint : MOVE.walk) * speedMul;

    // horizontal accel toward wish velocity
    const hv = new THREE.Vector3(wishX, 0, wishZ);
    if (hv.lengthSq() > 1) hv.normalize();
    hv.multiplyScalar(speed);
    const accel = this.grounded ? MOVE.accel : MOVE.airAccel;
    this.vel.x = THREE.MathUtils.damp(this.vel.x, hv.x, accel / speed * 4, dt);
    this.vel.z = THREE.MathUtils.damp(this.vel.z, hv.z, accel / speed * 4, dt);
    if (this.grounded && hv.lengthSq() < 0.01) {
      const f = Math.max(0, 1 - MOVE.friction * dt);
      this.vel.x *= f; this.vel.z *= f;
    }

    // timers
    this.coyote -= dt; this.jumpBuf -= dt;
    if (jump) this.jumpBuf = MOVE.jumpBuffer;
    if (this.grounded) this.coyote = MOVE.coyote;
    if (this.jumpBuf > 0 && this.coyote > 0) {
      this.vel.y = MOVE.jumpVel;
      this.grounded = false; this.coyote = 0; this.jumpBuf = 0;
      playSound('jump', 0.4);
    }
    this.vel.y -= MOVE.gravity * dt;
    if (this.vel.y < -40) this.vel.y = -40;

    // integrate + resolve against collision mesh
    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.z * dt;
    const h = this.heightNow();

    // wall check at knee and chest height
    const step = Math.hypot(this.vel.x * dt, this.vel.z * dt);
    if (step > 1e-5) {
      tmpDir.set(this.vel.x, 0, this.vel.z).normalize();
      for (const hy of [0.35, h * 0.7]) {
        tmpO.set(this.pos.x, this.pos.y + hy, this.pos.z);
        const hit = rayHit(tmpO, tmpDir, MOVE.radius + step + 0.05);
        if (hit) {
          // try step-up: is there ground just above the blocker?
          const gUp = groundAt(nx + tmpDir.x * 0.15, nz + tmpDir.z * 0.15, this.pos.y + MOVE.stepUp + 0.4, 3);
          // real steps rise above current feet; same-level ground past the
          // blocker means a wall, and "stepping" onto it tunnels through thin
          // walls (garage perimeter walls are 0.4m thick)
          if (gUp !== null && gUp - this.pos.y > 0.08 && gUp - this.pos.y <= MOVE.stepUp && this.grounded) {
            this.pos.y = gUp; continue;
          }
          // slide along wall
          const n = hit.face ? hit.face.normal.clone() : tmpDir.clone().negate();
          if (hit.face) {
            const o = hit.object;
            if (o.isInstancedMesh && hit.instanceId !== undefined) {
              o.getMatrixAt(hit.instanceId, hitMatrix);
              hitMatrix.premultiply(o.matrixWorld);
            } else hitMatrix.copy(o.matrixWorld);
            n.applyNormalMatrix(hitNormalMatrix.getNormalMatrix(hitMatrix));
            // Collision meshes are double sided. A ray can hit their back
            // face, so orient the normal against approach before sliding.
            if (n.dot(tmpDir) > 0) n.negate();
          }
          n.y = 0; n.normalize();
          const vDot = this.vel.x * n.x + this.vel.z * n.z;
          if (vDot < 0) { this.vel.x -= n.x * vDot; this.vel.z -= n.z * vDot; }
          break;
        }
      }
    }
    const dx = this.vel.x * dt, dz = this.vel.z * dt;
    const beforeY = this.pos.y;
    let dy = this.vel.y * dt;
    if (dy > 0) {
      // Sweep the head from its old position to the proposed position. A
      // floor ray cast from the feet cannot prevent crossing a low ceiling.
      headSweep.set(dx, dy, dz);
      const distance = headSweep.length();
      headSweep.multiplyScalar(1 / distance);
      let fraction = 1;
      for (const [ox, oz] of HEAD_OFFSETS) {
        headOrigin.set(this.pos.x + ox * MOVE.radius * 0.9,
          beforeY + h, this.pos.z + oz * MOVE.radius * 0.9);
        const hit = rayHit(headOrigin, headSweep, distance + HEAD_GAP);
        if (hit) fraction = Math.min(fraction, Math.max(0, (hit.distance - HEAD_GAP) / distance));
      }
      if (fraction < 1) { dy *= fraction; this.vel.y = 0; }
      this.pos.x += dx * fraction;
      this.pos.z += dz * fraction;
    } else {
      this.pos.x += dx;
      this.pos.z += dz;
    }
    this.pos.y += dy;

    // ground snap
    const g = groundAt(this.pos.x, this.pos.z, this.pos.y + Math.max(0.5, MOVE.stepUp), 8);
    const wasAir = !this.grounded;
    if (g !== null && this.pos.y <= g + 0.02 && this.vel.y <= 0.01) {
      this.pos.y = g;
      if (wasAir && this.vel.y < -9) playSound('land', 0.35);
      this.vel.y = 0;
      this.grounded = true;
      this.lastSafe.copy(this.pos);
    } else if (g === null && this.pos.y < world.center.y - 60) {
      // fell through a hole in the collision floor: back to last solid ground
      this.pos.copy(this.lastSafe);
      this.vel.set(0, 0, 0);
    } else if (this.vel.y > 0 || g === null || this.pos.y > g + 0.05) {
      this.grounded = false;
    }
  }
}
