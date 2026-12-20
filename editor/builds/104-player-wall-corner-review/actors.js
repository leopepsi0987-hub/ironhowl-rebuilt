// Fighters: skinned operative characters (player body + bots), movement physics, animation control.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { A, playSound } from './assets.js';
import { getHealClip } from './self-heal.js';
import { MOVE, DEFAULT_OP, resolveOperative } from './config.js';
import { GOLD_TRANSLATION } from './gold-rig-offsets.js';
import { groundAt, rayHit, rayHitBlocking, movementWallSlices, world } from './world.js';
import { sweepDisk } from './swept-radius.js';

const tmpDir = new THREE.Vector3();
const tmpO = new THREE.Vector3();
const headOrigin = new THREE.Vector3(), headSweep = new THREE.Vector3();
const HEAD_GAP = 0.015;
const HEAD_OFFSETS = [[0,0], [1,0], [-1,0], [0,1], [0,-1],
  [Math.SQRT1_2,Math.SQRT1_2], [Math.SQRT1_2,-Math.SQRT1_2],
  [-Math.SQRT1_2,Math.SQRT1_2], [-Math.SQRT1_2,-Math.SQRT1_2]];
const hitMatrix = new THREE.Matrix4(), hitNormalMatrix = new THREE.Matrix3();

// Sample the front arc at both body heights. Sweeping the remaining motion
// after a slide is essential: it can head into a second face the first cast missed.
const WALL_SKIN = .008;
const WALL_RAILS = [0, -.72, .72, -.96, .96].map(side => [
  side * MOVE.radius, Math.sqrt(1 - side * side) * MOVE.radius,
]);
const wallNormal = new THREE.Vector3();
const STEP_UP_DIR = new THREE.Vector3(0, 1, 0);
function blockingWallFace(hit) {
  if (!hit.face) { wallNormal.copy(tmpDir).negate(); return true; }
  const o = hit.object;
  if (o.isInstancedMesh && hit.instanceId !== undefined) {
    o.getMatrixAt(hit.instanceId, hitMatrix);
    hitMatrix.premultiply(o.matrixWorld);
  } else hitMatrix.copy(o.matrixWorld);
  wallNormal.copy(hit.face.normal).applyNormalMatrix(hitNormalMatrix.getNormalMatrix(hitMatrix));
  if (Math.abs(wallNormal.y) >= .58) return false; // floor, ceiling or walkable ramp
  wallNormal.y = 0;
  wallNormal.normalize();
  const dot = wallNormal.dot(tmpDir);
  if (Math.abs(dot) < 1e-5) return false;
  if (dot > 0) wallNormal.negate(); // collider is double-sided
  return true;
}

function findStep(mover, h, hit, fx, fz) {
  if (!mover.grounded || mover.prone || -(fx * hit.nx + fz * hit.nz) < .24) return null;
  const x = hit.x - hit.nx * .07, z = hit.z - hit.nz * .07;
  const seek = MOVE.stepUp + .04;
  const top = groundAt(x, z, mover.pos.y + seek, seek);
  if (top === null || top - mover.pos.y <= .08 || top - mover.pos.y > MOVE.stepUp || hit.y > top + .015) return null;
  // Probe actual tread past the face, not a fixed distance from the old feet.
  // Verify depth and head clearance before removing the riser from the sweep.
  const farX = x - hit.nx * .10, farZ = z - hit.nz * .10;
  const far = groundAt(farX, farZ, mover.pos.y + seek, seek);
  if (far === null || Math.abs(far - top) > .035 ||
      rayHit(headOrigin.set(x, top + .02, z), STEP_UP_DIR, h) ||
      rayHit(headOrigin.set(farX, top + .02, farZ), STEP_UP_DIR, h)) return null;
  return { x: hit.x, z: hit.z, y: top, nx: hit.nx, nz: hit.nz };
}

function railFallback(mover, dt, h) {
  let dx = 0, dz = 0, ux = mover.vel.x * dt, uz = mover.vel.z * dt;
  const span = Math.hypot(ux, uz);
  if (mover.lightMode || span < 1e-6) return [ux, uz];
  let redirected = false;
  for (let pass = 0; pass < 4; pass++) {
    const len = Math.hypot(ux, uz);
    if (len < 1e-6) break;
    tmpDir.set(ux / len, 0, uz / len);
    const sx = mover.pos.x + dx, sz = mover.pos.z + dz;
    let travel = len, nx = 0, nz = 0, stepY = null;
    for (const [side, lead] of WALL_RAILS) {
      for (const height of [.35, h * .7]) {
        tmpO.set(sx - tmpDir.z * side, mover.pos.y + height, sz + tmpDir.x * side);
        const hit = rayHitBlocking(tmpO, tmpDir, travel + lead + WALL_SKIN, blockingWallFace, true);
        if (!hit) continue;
        const tread = findStep(mover, h, {
          x: hit.point.x, y: hit.point.y, z: hit.point.z, nx: wallNormal.x, nz: wallNormal.z,
        }, tmpDir.x, tmpDir.z);
        if (tread) { stepY = tread; continue; }
        const advance = Math.max(0, hit.distance - lead - WALL_SKIN);
        if (advance <= travel) { travel = advance; nx = wallNormal.x; nz = wallNormal.z; }
      }
    }
    if (stepY !== null && travel === len) {
      // Clear both the head rise and the horizontal body path at the new level.
      const rise = stepY.y - mover.pos.y;
      headOrigin.set(sx, mover.pos.y + h, sz);
      headSweep.set(0, 1, 0);
      if (!rayHit(headOrigin, headSweep, rise + HEAD_GAP)) {
        mover.pos.y = stepY.y;
        mover.stepLedge = stepY;
        continue;
      }
      break;
    }
    dx += tmpDir.x * travel;
    dz += tmpDir.z * travel;
    if (!nx && !nz) break;
    redirected = true;
    const inward = ux * nx + uz * nz;
    const left = 1 - travel / len;
    ux = (ux - nx * inward) * left;
    uz = (uz - nz * inward) * left;
    const vDot = mover.vel.x * nx + mover.vel.z * nz;
    if (vDot < 0) { mover.vel.x -= nx * vDot; mover.vel.z -= nz * vDot; }
  }
  // The mover (and ascending head sweep) applies a net displacement, not
  // the bent path above. Its straight chord must not cut through a solid tip.
  const total = Math.hypot(dx, dz);
  if (redirected && total > 1e-6 ) {
    tmpDir.set(dx / total, 0, dz / total);
    let advance = total;
    for (const height of [.35, h * .7]) {
      tmpO.set(mover.pos.x, mover.pos.y + height, mover.pos.z);
      const hit = rayHitBlocking(tmpO, tmpDir, advance, blockingWallFace, true);
      if (hit) advance = Math.max(0, hit.distance - WALL_SKIN);
    }
    dx *= advance / total;
    dz *= advance / total;
  }
  return [dx, dz];
}

function horizontalSweep(mover, dt, h) {
  let ux = mover.vel.x * dt, uz = mover.vel.z * dt;
  const span = Math.hypot(ux, uz), radius = MOVE.radius + WALL_SKIN;
  if (mover.lightMode || span < 1e-6) return [ux, uz];
  // One conservative candidate query covers both the original move and any
  // redirected remainder. A clear center ray is not an early-out.
  let cuts = movementWallSlices(mover.pos, span, h, radius + .002);
  if (cuts === null) return railFallback(mover, dt, h);
  let dx = 0, dz = 0, redirected = false;
  for (let pass = 0; pass < 4; pass++) {
    if (!cuts.length) { dx += ux; dz += uz; break; }
    const len = Math.hypot(ux, uz);
    if (len < 1e-6) break;
    const fx = ux / len, fz = uz / len, sx = mover.pos.x + dx, sz = mover.pos.z + dz;
    let stepY = null;
    const hit = sweepDisk(sx, sz, fx, fz, len, radius, cuts, mover.grounded && !mover.prone ? q => {
      const tread = findStep(mover, h, q, fx, fz);
      if (!tread) return true;
      if (!stepY || tread.y < stepY.y) stepY = tread;
      return false;
    } : null);
    if (!hit) {
      if (stepY !== null) {
        if (rayHit(headOrigin.set(sx, mover.pos.y + h, sz), STEP_UP_DIR, stepY.y - mover.pos.y + HEAD_GAP)) break;
        mover.pos.y = stepY.y;
        mover.stepLedge = stepY;
        cuts = movementWallSlices(mover.pos, span, h, radius + .002);
        if (cuts === null) break;
        continue;
      }
      dx += ux; dz += uz; break;
    }
    const advance = Math.max(0, hit.t - .0001);
    dx += fx * advance; dz += fz * advance;
    const inward = ux * hit.nx + uz * hit.nz, left = 1 - advance / len;
    ux = (ux - hit.nx * inward) * left;
    uz = (uz - hit.nz * inward) * left;
    const vDot = mover.vel.x * hit.nx + mover.vel.z * hit.nz;
    if (vDot < 0) { mover.vel.x -= hit.nx * vDot; mover.vel.z -= hit.nz * vDot; }
    redirected = true;
  }
  const total = Math.hypot(dx, dz);
  if (redirected && total > 1e-6 && cuts?.length) {
    // The physics step applies a straight net displacement, not the bent
    // subpath above. Validate its entire radius against the same sections.
    const hit = sweepDisk(mover.pos.x, mover.pos.z, dx / total, dz / total, total, radius, cuts);
    if (hit) { const f = Math.max(0, hit.t - .0001) / total; dx *= f; dz *= f; }
  }
  return [dx, dz];
}

const fittedClips = new WeakMap();
function fitClip(clip) {
  if (fittedClips.has(clip)) return fittedClips.get(clip);
  const tracks = clip.tracks.map(source => {
    if (!source.name.endsWith('.position')) return source;
    const joint = source.name.slice(0, -9);
    const offset = GOLD_TRANSLATION[joint];
    if (!offset || offset.every(v => Math.abs(v) < 0.0001)) return source;
    const track = source.clone();
    for (let i = 0; i < track.values.length; i++) track.values[i] += offset[i % 3];
    return track;
  });
  const fitted = new THREE.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
  fittedClips.set(clip, fitted);
  return fitted;
}

const preparedActorBounds = new WeakSet();
export function makeCharacter(opId) {
  const src = A.gltf[resolveOperative(opId).id] || A.gltf[DEFAULT_OP];
  if (!src) throw new Error('Gold default character is not loaded');
  const obj = skClone(src.scene);
  obj.traverse((n) => { if (n.isMesh && !preparedActorBounds.has(n.geometry)) { n.geometry.computeBoundingSphere(); n.geometry.boundingSphere.radius *= 3; preparedActorBounds.add(n.geometry); } }); // generous bound: skinned poses exceed the bind pose; replaces frustumCulled=false
  const group = new THREE.Group();
  group.add(obj);
  const mixer = new THREE.AnimationMixer(obj);
  const actions = {};
  for (const [name, clip] of Object.entries(A.clips)) actions[name] = mixer.clipAction(fitClip(clip));
  for (const clip of A.danceClips) actions['dance:' + clip.name] = mixer.clipAction(fitClip(clip));
  return {group,inner:obj,mixer,actions,current:null,prepareHeal(){if(!actions.self_bandage){const clip=getHealClip();if(clip)actions.self_bandage=mixer.clipAction(fitClip(clip));}return actions.self_bandage;}};
}

// Character pool (review F12): a round no longer builds 8 fresh skeletons and ~440 clip
// actions; fighters reuse clones with every per-round trace reset.
const charPool = new Map(); // operative id -> released characters
function resetChar(ch) {
  ch.mixer.stopAllAction();
  ch.current = null;
  ch.pendingPoseTime = 0;
  ch.group.position.set(0, 0, 0); ch.group.rotation.set(0, 0, 0); ch.group.scale.setScalar(1);
  ch.group.visible = true;
  // strip anything attached to the hands during the round (weapons, heals, pets)
  const held = [];
  ch.inner.traverse(o => { if (o.userData && o.userData.handWeapon) held.push(o); });
  for (const o of held) o.removeFromParent();
  if (ch.pack) { ch.pack.removeFromParent(); ch.pack = null; }
}
export function obtainCharacter(opId) {
  const id = resolveOperative(opId).id;
  const pool = charPool.get(id);
  if (pool && pool.length) {
    const ch = pool.pop(); resetChar(ch);
    const down=A.clips.mx_window_down;
    if(down&&!ch.actions.mx_window_down)ch.actions.mx_window_down=ch.mixer.clipAction(fitClip(down));
    return ch;
  }
  return makeCharacter(opId);
}
export function releaseCharacter(opId, ch) {
  if (!ch) return;
  resetChar(ch);
  const id = resolveOperative(opId).id;
  if (!charPool.has(id)) charPool.set(id, []);
  charPool.get(id).push(ch);
}

export function unarmedGroundGait(ch, x, y, sprint = false) {
  if(y<0&&Math.abs(y)>=Math.abs(x)&&ch.actions.run_backward_unarmed)return 'run_backward_unarmed';
  const side=x<0?'strafe_left_unarmed':'strafe_right_unarmed';
  if(Math.abs(x)>Math.abs(y)&&ch.actions[side])return side;
  return sprint?'run_unarmed':'walk_unarmed';
}
export function playDance(ch,clip) {
  const name='dance:'+clip.name;
  ch.actions[name]??=ch.mixer.clipAction(fitClip(clip));
  if(ch.current===name){ch.actions[name].stop();ch.current=null;}
  playAnim(ch,name,.12);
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
  constructor(pos, useWallSweep = false, useFullRadiusWalls = false) {
    this.useWallSweep = useWallSweep;
    this.useFullRadiusWalls = useFullRadiusWalls;
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.grounded = false;
    this.coyote = 0; this.jumpBuf = 0;
    this.crouched = false;
    this.prone = false;
    this.height = MOVE.standH;
    this.landedAt = 0;
    this.lastSafe = pos.clone();
  }
  heightNow() { return this.prone ? MOVE.proneH : this.crouched ? MOVE.crouchH : MOVE.standH; }

  update(dt, wishX, wishZ, sprint, wantCrouch, jump, speedMul = 1) {
    this.crouched = wantCrouch && !this.prone;
    const speed = (this.prone ? MOVE.prone : this.crouched ? MOVE.crouch : sprint ? MOVE.sprint : MOVE.walk) * speedMul;

    // horizontal accel toward wish velocity
    const hv = new THREE.Vector3(wishX, 0, wishZ);
    if (hv.lengthSq() > 1) hv.normalize();
    hv.multiplyScalar(speed);
    const accel = this.grounded ? MOVE.accel : MOVE.airAccel;
    const accelStep = accel * dt; // one acceleration limit for every stance (review F10)
    this.vel.x += THREE.MathUtils.clamp(hv.x - this.vel.x, -accelStep, accelStep);
    this.vel.z += THREE.MathUtils.clamp(hv.z - this.vel.z, -accelStep, accelStep);
    if (this.grounded && hv.lengthSq() < 0.01) {
      const f = Math.max(0, 1 - MOVE.friction * dt);
      this.vel.x *= f; this.vel.z *= f;
    }

    // timers
    this.coyote -= dt; this.jumpBuf -= dt;
    if (jump && !this.prone) this.jumpBuf = MOVE.jumpBuffer;
    if (this.grounded) this.coyote = MOVE.coyote;
    if (this.jumpBuf > 0 && this.coyote > 0) {
      this.vel.y = MOVE.jumpVel;
      this.grounded = false; this.coyote = 0; this.jumpBuf = 0;
      playSound('jump', 0.4);
    }
    this.vel.y -= MOVE.gravity * dt;
    if (this.vel.y < -40) this.vel.y = -40;

    // Keep NPC and staging movement on their existing resolver.
    const h = this.heightNow();
    const step = Math.hypot(this.vel.x * dt, this.vel.z * dt);
    let dx, dz;
    if (this.useFullRadiusWalls) {
      [dx, dz] = horizontalSweep(this, dt, h);
    } else {
      const nx = this.pos.x + this.vel.x * dt;
      const nz = this.pos.z + this.vel.z * dt;

      // wall check at knee and chest height (skipped in far-bot light mode:
      // open terrain only, guaranteed by the caller's structure-cell test)
      if (step > 1e-5 && !this.lightMode) {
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
      const dx0 = this.vel.x * dt, dz0 = this.vel.z * dt;
      dx = dx0; dz = dz0;
      // Narrow A/B fallback: re-check only when the legacy wall resolver redirects motion.
      if (world.mapId === 'verdant' && this.useWallSweep && Math.abs(dx * (nz-this.pos.z) - dz * (nx-this.pos.x)) > 1e-6) {
        let ox=0,oz=0,ux=dx,uz=dz;
        for(let iter=0;iter<3;iter++){
          const len=Math.hypot(ux,uz);
          if(len<1e-6){ux=0;uz=0;break;}
          tmpDir.set(ux/len,0,uz/len);
          let advance=len,hitFace=null;
          for(const hy of [.35,h*.7]){
            tmpO.set(this.pos.x+ox,this.pos.y+hy,this.pos.z+oz);
            const hit=rayHit(tmpO,tmpDir,len);
            if(!hit)continue;
            // clearance-checked step-over: a blocker whose far side is a legal
            // step is handled by the normal step-up/ground snap, not clamped.
            const gUp=groundAt(hit.point.x+tmpDir.x*.15,hit.point.z+tmpDir.z*.15,this.pos.y+MOVE.stepUp+.4,3);
            if(this.grounded&&gUp!==null&&gUp-this.pos.y>.08&&gUp-this.pos.y<=MOVE.stepUp)continue;
            if(hit.distance<advance){advance=hit.distance;hitFace=hit;}
          }
          ox+=tmpDir.x*Math.max(0,advance-.006);oz+=tmpDir.z*Math.max(0,advance-.006);
          if(!hitFace){ux=0;uz=0;break;}
          const rest=len-advance;
          const n=hitFace.face?hitFace.face.normal.clone().transformDirection(hitFace.object.matrixWorld):tmpDir.clone().negate();
          n.y=0;if(n.lengthSq()<1e-8){ux=0;uz=0;break;}
          n.normalize();if(n.dot(tmpDir)>0)n.negate();
          const d=tmpDir.x*n.x+tmpDir.z*n.z;
          ux=(tmpDir.x-n.x*d)*rest;uz=(tmpDir.z-n.z*d)*rest;
        }
        dx=ox;dz=oz;
      }
    }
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

    // ground snap (far-bot light mode: terrain-only raycast, much cheaper)
    let g = this.lightMode && world.terrainGroundAt
      ? world.terrainGroundAt(this.pos.x, this.pos.z, this.pos.y + Math.max(0.5, MOVE.stepUp), 8)
      : groundAt(this.pos.x, this.pos.z, this.pos.y + Math.max(0.5, MOVE.stepUp), 8);
    const ledge = this.useFullRadiusWalls ? this.stepLedge : null;
    if (ledge) {
      // Support verified at the rim stays only while the body still overlaps
      // the tread. Sample the ledge at the current tangent position so the
      // player can stop or back away without falling into the same riser.
      const edge = (this.pos.x - ledge.x) * ledge.nx + (this.pos.z - ledge.z) * ledge.nz;
      if (this.prone || this.vel.y > .01 || (g !== null && g >= ledge.y - .015) || Math.abs(edge) > MOVE.radius + .012) {
        this.stepLedge = null;
      } else {
        const intoTread = edge + .07;
        const support = groundAt(this.pos.x - ledge.nx * intoTread, this.pos.z - ledge.nz * intoTread, ledge.y + .035, .07);
        if (support !== null && Math.abs(ledge.y - support) < .025) g = ledge.y;
        else this.stepLedge = null;
      }
    }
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

    // pushout: keep the body radius off near-vertical faces, so glancing
    // contact cannot sink the avatar into a wall the centerline rays miss.
    if (!this.useFullRadiusWalls && this.grounded && step > 1e-5 && world.mapId === 'verdant' && this.useWallSweep) {
      const prePushX = this.pos.x, prePushZ = this.pos.z;
      for (let pass = 0; pass < 2; pass++) {
        let moved = false;
        for (const hy of [h * 0.7]) {
          for (let k = 0; k < 8; k++) {
            const ang = k * Math.PI / 4;
            tmpDir.set(Math.cos(ang), 0, Math.sin(ang));
            tmpO.set(this.pos.x, this.pos.y + hy, this.pos.z);
            const hit = rayHit(tmpO, tmpDir, MOVE.radius);
            if (!hit || !hit.face) continue;
            const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
            if (Math.abs(n.y) > .15) continue;
            n.y = 0;
            if (n.lengthSq() < 0.25) continue;
            n.normalize();
            if (n.dot(tmpDir) > 0) n.negate();
            const inward = -(wishX*n.x + wishZ*n.z)/Math.max(1e-5,Math.hypot(wishX,wishZ));
            if (inward < 0.045 || inward > 0.55) continue;
            const perp = hit.distance * Math.max(0, -(tmpDir.x * n.x + tmpDir.z * n.z));
            if (perp >= MOVE.radius) continue;
            // don't fight risers the mover is allowed to step up
            const gUp = groundAt(hit.point.x + tmpDir.x * 0.15, hit.point.z + tmpDir.z * 0.15, this.pos.y + MOVE.stepUp + 0.4, 3);
            if (gUp !== null && gUp - this.pos.y > 0.08 && gUp - this.pos.y <= MOVE.stepUp) continue;
            // gradual separation, and never into another wall or off an edge
            const push = Math.min(MOVE.radius - perp, 0.06);
            const tx2 = this.pos.x + n.x * push, tz2 = this.pos.z + n.z * push;
            const destGround = groundAt(tx2, tz2, this.pos.y + MOVE.stepUp + 0.4, 3);
            if (destGround === null || Math.abs(destGround - this.pos.y) > .035) continue;
            tmpO.set(this.pos.x, this.pos.y + hy, this.pos.z);
            if (rayHit(tmpO, n, push + 0.01)) continue;
            this.pos.x = tx2;
            this.pos.z = tz2;
            moved = true;
          }
        }
        if (!moved) break;
      }
      // the nudge itself must not cross another face; if it does, undo it
      const px = this.pos.x - prePushX, pz = this.pos.z - prePushZ;
      const pl = Math.hypot(px, pz);
      if (pl > 1e-6) {
        tmpDir.set(px / pl, 0, pz / pl);
        for (const hy of [0.35, this.heightNow() * 0.7]) {
          tmpO.set(prePushX, this.pos.y + hy, prePushZ);
          if (rayHit(tmpO, tmpDir, pl)) { this.pos.x = prePushX; this.pos.z = prePushZ; break; }
        }
      }
    }
  }
}
