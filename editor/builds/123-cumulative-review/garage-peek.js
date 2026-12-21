// Local pilot: keep the base mixer and all leg tracks running. Overlay a
// sampled recovered ready pose and a single shot pulse on the upper body.
import * as THREE from 'three';

const upper = /^(Spine[12]?|Neck|Head|(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand))\.quaternion$/;
const poses = new WeakMap();
const right = new THREE.Vector3();
const parent = new THREE.Quaternion(), tilt = new THREE.Quaternion();

function buildPose(char) {
  const clip = char.actions.rifle_aiming_idle?.getClip();
  const joints = [];
  for (const t of clip?.tracks || []) {
    if (!upper.test(t.name)) continue;
    const bone = char.inner.getObjectByName(t.name.split('.')[0]);
    if (!bone) continue;
    const pose = new THREE.Quaternion().fromArray(t.createInterpolant().evaluate(clip.duration * 0.23)).normalize();
    joints.push([bone, pose]);
  }
  return { joints, torso:char.inner.getObjectByName('Spine1'), weight:0, pitch:0 };
}

export function stepPeekPose(p, ready, ads, dt) {
  const ch = p.char;
  if (!ready) {
    poses.delete(ch); p._peekShot = 0;
    return;
  }
  let state = poses.get(ch);
  if (!state) poses.set(ch, state = buildPose(ch));
  const t = p._peekShot || 0;
  p._peekShot = Math.max(0, t - dt);
  // Snappy attack and continuous release. No animation events gate fire/move.
  const weight = ads ? 0.93 : t > 0 ? 0.72 : 0;
  state.weight = THREE.MathUtils.damp(state.weight, weight, ads || t ? 29 : 19, dt);
  const pitch = THREE.MathUtils.clamp(p.pitch, -0.48, 0.48);
  state.pitch = THREE.MathUtils.damp(state.pitch, pitch, 26, dt);
  if (state.weight > 0.001) for (const [bone, pose] of state.joints) bone.quaternion.slerp(pose, state.weight);
  if (!state.torso || (!t && state.weight < 0.001)) return;
  // Turn both arms together about the camera's horizontal right axis, without
  // changing root/hips or the recovered muzzle/hand socket. The kick peaks on
  // the shot frame and settles well before the next idle transition.
  const a = state.pitch * state.weight + 0.095 * Math.pow(t / 0.13, 2);
  state.torso.parent.getWorldQuaternion(parent).invert();
  right.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)).applyQuaternion(parent);
  state.torso.quaternion.premultiply(tilt.setFromAxisAngle(right, a));
}

export function stepPeekBoom(p, ads, dt) {
  return p._peekBoomAim = THREE.MathUtils.damp(p._peekBoomAim ?? 0, ads ? 1 : 0, 20, dt);
}

export function clampPeekBoom(p, len, hit, dt) {
  // Changes to the desired offset are eased separately from collision. A
  // newly obstructed boom always contracts immediately, with no wall lag.
  const cap = hit ? Math.min(len, Math.max(0, hit.distance - 0.30)) : len;
  const ratio = len > 0 ? cap / len : 0;
  const last = p._peekWallRatio ?? 1;
  p._peekWallRatio = ratio <= last ? ratio : THREE.MathUtils.damp(last, ratio, 24, dt);
  return len * p._peekWallRatio;
}
