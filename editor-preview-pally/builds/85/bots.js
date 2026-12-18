// Bot AI: seek, strafe, engage with reaction time and aim error, deploy walls, use cover-ish behavior.
import * as THREE from 'three';
import { Mover, playAnim } from './actors.js';
import { BOT_TUNING } from './config.js';
import { losClear, deployWall, inZone, world } from './world.js';
import { damageAt, WEAPONS, FEMALE_OPS } from './config.js';
import { A } from './assets.js';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export class Bot {
  constructor(fighter, opts = {}) {
    this.f = fighter;              // shared fighter entity (pos, hp, team, weapon, char)
    this.T = opts.br ? BOT_TUNING.br : BOT_TUNING;
    this.mover = new Mover(fighter.pos);
    fighter.mover = this.mover;   // alias: shared systems read f.mover
    this.state = 'seek';
    this.target = null;
    this.spottedAt = 0;
    this.burstT = 0; this.bursting = false;
    this.strafeDir = 1; this.strafeT = 0;
    this.thinkT = Math.random() * 0.2;
    this.wallCd = 5;
    this.wanderT = 0;
    this.wanderDir = new THREE.Vector3();
    this.yaw = 0;
    // Pally perf pass: one sound closure per bot instead of fresh hooks every frame.
    this._hooks = null;
    this._snd = (name, vol, rate) => { const h = this._hooks; if (h) h.sound(this.f, name, vol, rate); };
    this._nearE = new Array(4); this._nearD = new Float64Array(4);
  }

  update(dt, fighters, hooks) {
    const f = this.f;
    this._hooks = hooks;
    if (!f.alive) return;
    if (f.downed) {
      this.mover.update(dt, 0, 0, false, true, false, 1);
      f.pos.copy(this.mover.pos);
      if (f.char) { f.char.group.position.copy(f.pos); this.advancePose(dt, hooks); }
      return;
    }
    const perf = hooks.verdant;
    this.thinkT -= dt; this.wallCd -= dt;

    // pick nearest visible enemy (re-check periodically)
    if (this.thinkT <= 0 && (!perf || perf.think)) {
      this.thinkT = perf ? (perf.far ? 0.65 + Math.random() * 0.2 : 0.20 + Math.random() * 0.1) : 0.15 + Math.random() * 0.1;
      // Four nearest in sight, kept in order with no array sort or slice per think.
      const SIGHT = 150; // beyond this a bot can't spot anyone; skips pricey LOS rays
      const nearE = this._nearE, nearD = this._nearD;
      let nn = 0;
      for (let fi = 0; fi < fighters.length; fi++) {
        const e = fighters[fi];
        if (e === f || !e.alive || e.downed || e.team === f.team) continue;
        const d = f.pos.distanceTo(e.pos);
        if (d >= SIGHT) continue;
        if (nn < 4) {
          let j = nn++;
          while (j > 0 && nearD[j - 1] > d) { nearD[j] = nearD[j - 1]; nearE[j] = nearE[j - 1]; j--; }
          nearD[j] = d; nearE[j] = e;
        } else if (d < nearD[3]) {
          let j = 3;
          while (j > 0 && nearD[j - 1] > d) { nearD[j] = nearD[j - 1]; nearE[j] = nearE[j - 1]; j--; }
          nearD[j] = d; nearE[j] = e;
        }
      }
      let best = null, bestD = 1e9;
      for (let i = 0; i < nn; i++) {
        const d = nearD[i], e = nearE[i];
        if (d < bestD) {
          tmp.set(f.pos.x, f.pos.y + f.height - 0.2, f.pos.z);
          tmp2.set(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z);
          if (losClear(tmp, tmp2)) { best = e; bestD = d; }
        }
      }
      if (best && !this.target) this.spottedAt = performance.now() / 1000;
      this.target = best;
    }

    const T = this.T;
    let wx = 0, wz = 0, sprint = false, jump = false;

    if (this.target && this.target.downed) this.target = null;
    if (this.target && this.target.alive) {
      const e = this.target;
      tmp.set(e.pos.x - f.pos.x, 0, e.pos.z - f.pos.z);
      const dist = tmp.length();
      tmp.normalize();
      this.yaw = Math.atan2(tmp.x, tmp.z);

      // strafe perpendicular, flip sometimes
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = T.strafeFlip[0] + Math.random() * (T.strafeFlip[1] - T.strafeFlip[0]);
        this.strafeDir *= -1;
      }
      const perpX = -tmp.z * this.strafeDir, perpZ = tmp.x * this.strafeDir;
      const ideal = 12;
      const adv = dist > ideal + 6 ? 1 : dist < ideal - 6 ? -0.8 : 0;
      wx = perpX * 0.9 + tmp.x * adv;
      wz = perpZ * 0.9 + tmp.z * adv;
      if (Math.random() < dt * 0.25) jump = true;

      // shooting with reaction + bursts
      const now = performance.now() / 1000;
      const canSee = now - this.spottedAt > T.reaction;
      if (canSee) {
        this.burstT -= dt;
        if (this.burstT <= 0) {
          this.bursting = !this.bursting;
          this.burstT = this.bursting
            ? T.burstOn[0] + Math.random() * (T.burstOn[1] - T.burstOn[0])
            : T.burstOff[0] + Math.random() * (T.burstOff[1] - T.burstOff[0]);
        }
        if (this.bursting && f.weapon.canFire()) this.shoot(hooks);
      }
      if (f.weapon.def.mag > 0 && f.weapon.ammo === 0) f.weapon.startReload(this._snd);

      // defensive wall when hurt
      if (this.wallCd <= 0 && f.hp < 90 && Math.random() < dt * T.wallChance) {
        if (deployWall(f.pos, this.yaw)) this.wallCd = 18;
      }
    } else {
      // wander toward zone center
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = 2 + Math.random() * 2;
        const z = world.zone;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * z.r * 0.5;
        this.wanderDir.set(z.cx + Math.cos(a) * r - f.pos.x, 0, z.cz + Math.sin(a) * r - f.pos.z).normalize();
      }
      wx = this.wanderDir.x; wz = this.wanderDir.z;
      sprint = true;
      this.yaw = Math.atan2(wx, wz);
      if (f.weapon.ammo < f.weapon.def.mag) f.weapon.startReload(this._snd);
    }

    // stay in zone
    if (!inZone(f.pos)) {
      tmp2.set(world.zone.cx - f.pos.x, 0, world.zone.cz - f.pos.z).normalize();
      wx = tmp2.x; wz = tmp2.z; sprint = true;
    }

    // revive a downed teammate: path to them, then stand still to channel
    this.reviving = false;
    const dn = fighters.find(x => x !== f && x.team === f.team && x.downed && x.alive);
    if (dn) {
      const dd = f.pos.distanceTo(dn.pos);
      if (dd > 2.0) {
        tmp.set(dn.pos.x - f.pos.x, 0, dn.pos.z - f.pos.z).normalize();
        wx = tmp.x; wz = tmp.z; sprint = true; jump = false;
        this.yaw = Math.atan2(wx, wz);
      } else {
        wx = 0; wz = 0;
        this.reviving = true;
        this.yaw = Math.atan2(dn.pos.x - f.pos.x, dn.pos.z - f.pos.z);
      }
    }


    const x0=this.mover.pos.x,z0=this.mover.pos.z;
    this.mover.update(dt, wx, wz, sprint, false, jump, 0.92);
    if(this.mover.grounded){
      this.stepDistance=(this.stepDistance||0)+Math.hypot(this.mover.pos.x-x0,this.mover.pos.z-z0);
      const step=sprint?1.7:1.45;
      if(this.stepDistance>=step){this.stepDistance%=step;this._snd('step',.27,this.stepPitch?.95:1.06);this.stepPitch=!this.stepPitch;}
    }else this.stepDistance=0;
    f.pos.copy(this.mover.pos);
    f.weapon.update(dt);

    // animate
    const ch = f.char;
    if (ch) {
      ch.group.position.copy(f.pos);
      ch.group.rotation.y = this.yaw;
      const moving = Math.hypot(wx, wz) > 0.1;
      if (!this.mover.grounded) playAnim(ch, 'rifle_jump');
      else if (moving && sprint) playAnim(ch, 'run_unarmed');
      else if (moving) playAnim(ch, 'rifle_run');
      else if (this.reviving) playAnim(ch, 'revive');
      else playAnim(ch, this.target ? 'rifle_aiming_idle' : (FEMALE_OPS.has(f.op) && A.clips.breathing_idle_f ? 'breathing_idle_f' : 'breathing_idle'));
      this.advancePose(dt, hooks);
    }
  }

  advancePose(dt, hooks) {
    const ch = this.f.char;
    if (!hooks.verdant && !hooks.cullPose) { ch.mixer.update(dt); return; }
    if (ch.pendingPoseClip !== ch.current) {
      ch.pendingPoseClip = ch.current;
      ch.pendingPoseTime = 0;
    }
    ch.pendingPoseTime = (ch.pendingPoseTime || 0) + dt;
  }

  flushPose() {
    const ch = this.f.char;
    if (!ch?.pendingPoseTime) return;
    ch.mixer.update(ch.pendingPoseTime);
    ch.pendingPoseTime = 0;
  }

  shoot(hooks) {
    const f = this.f;
    const def = f.weapon.def;
    if (def.mag > 0 && f.weapon.ammo <= 0) return;
    f.weapon.startBurst();
    f.weapon.onShot(this._snd);
    const e = this.target;
    tmp.set(f.pos.x, f.pos.y + f.height - 0.25, f.pos.z);              // muzzle-ish
    tmp2.set(e.pos.x, e.pos.y + e.height * (Math.random() < 0.18 ? 0.92 : 0.6), e.pos.z);
    const dir = tmp2.sub(tmp).normalize();
    // aim error shrinks while target is still, grows with target speed
    const err = this.T.aimErr * (0.7 + Math.random() * 0.8);
    dir.x += (Math.random() - 0.5) * err * 2;
    dir.y += (Math.random() - 0.5) * err;
    dir.z += (Math.random() - 0.5) * err * 2;
    dir.normalize();
    this._snd(def.sound, 0.25, 0.95 + Math.random() * 0.1);
    hooks.botShot(f, tmp, dir);
    if (f.char) playAnim(f.char, 'firing_rifle', 0.08);
  }
}

export function botDamage(botFighter, victim, head, dist, weaponId) {
  return damageAt(weaponId, dist, head);
}
