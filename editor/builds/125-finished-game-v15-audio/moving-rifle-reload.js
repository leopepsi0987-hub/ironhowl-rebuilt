// Local Garage trial. Existing mixers own gait/stock reload. The bridge owns arm rotations only.
import * as THREE from 'three';
const arm = /^(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand[A-Za-z0-9]*)\.quaternion$/;
const states = new WeakMap();
const sampled = new THREE.Quaternion();
const bridgeSeconds = .24;
function stateFor(ch) {
  const clip=ch.actions.reloading?.getClip();
  const joints=[];
  for (const track of clip?.tracks || []) {
    if (!arm.test(track.name)) continue;
    const bone=ch.inner.getObjectByName(track.name.slice(0,-11));
    if (bone?.isBone) joints.push({bone,sample:track.createInterpolant(new Float32Array(4)),base:new THREE.Quaternion(),shown:new THREE.Quaternion(),from:new THREE.Quaternion(),target:new THREE.Quaternion()});
  }
  const state={clip,joints,applied:false,mode:null,lastRemaining:0,bridge:-1};states.set(ch,state);return state;
}
export function restoreReloadBase(ch) {
  const state=states.get(ch);
  if (!state?.applied) return;
  for (const {bone,base} of state.joints) bone.quaternion.copy(base);
  state.applied=false;
}
export function clearReloadBridge(ch) {
  const state=states.get(ch);
  if (!state) return;
  state.mode=null;state.lastRemaining=0;state.bridge=-1;
}
export function stepMovingRifleReload(ch, remaining, total, moving, dt) {
  const active=remaining>0&&total>0;
  const state=states.get(ch)||(active?stateFor(ch):null);
  if (!state?.clip?.duration || !state.joints.length) return;
  if (active) {
    if (remaining>state.lastRemaining+1e-5) clearReloadBridge(ch);
    if (state.mode!==null && state.mode!==moving) {
      for (const joint of state.joints) joint.from.copy(joint.shown);
      state.bridge=0;
    }
    state.mode=moving;
  } else if (state.bridge<0) { clearReloadBridge(ch); return; }
  state.lastRemaining=remaining;
  const elapsed=total-remaining;
  const weight=active&&moving?Math.min(THREE.MathUtils.smoothstep(elapsed,0,.15),THREE.MathUtils.smoothstep(remaining,0,.19)):0;
  const phase=THREE.MathUtils.clamp(elapsed/total,0,1)*state.clip.duration;
  const blending=state.bridge>=0;
  const mix=blending?THREE.MathUtils.smoothstep(state.bridge,0,bridgeSeconds):1;
  for (const {bone,sample,base,shown,from,target} of state.joints) {
    base.copy(bone.quaternion);target.copy(base);
    if (weight) {
      sampled.fromArray(sample.evaluate(phase)).normalize();
      target.slerp(sampled,weight);
    }
    if (blending) bone.quaternion.copy(from).slerp(target,mix);
    else if (weight) bone.quaternion.copy(target);
    shown.copy(bone.quaternion);
  }
  state.applied=blending||weight>0;
  if (blending) {
    if (state.bridge>=bridgeSeconds) state.bridge=-1;
    else state.bridge=Math.min(bridgeSeconds,state.bridge+dt);
  }
}
