import * as THREE from 'three';
import { A } from './assets.js';
let cached=null;
// Self-heal uses the recovered reload motion: hands working at chest level
// read as handling a medkit, and the clip is rig-native so there are no
// retarget artifacts. The weapon is hidden while it plays.
export function getHealClip(){
  if(cached)return cached;
  const src=A.clips?.reloading;
  if(!src)return null;
  cached=THREE.AnimationUtils.subclip(src,'self_bandage',9,99,30);
  return cached;
}

// Keep the recovered, rig-fitted crouch legs and hip position. The pack's
// medkit gesture supplies only upper-body rotations, never its root or stance.
const crouchHealCache = new WeakMap();
export function composeCrouchHeal(base, gesture) {
  if(!base||!gesture) return null;
  if(crouchHealCache.has(base)) return crouchHealCache.get(base);
  const upper=/^(Spine[0-9]*|Neck[0-9]*|Head|(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand)[^.]*)\.quaternion$/;
  const rotations=new Map(gesture.tracks.filter(t=>upper.test(t.name)).map(t=>[t.name,t]));
  const tracks=base.tracks.map(t=>{
    if(rotations.has(t.name)) { const src=rotations.get(t.name);rotations.delete(t.name);return src; }
    const constant=t.clone();constant.times=new Float32Array([0]);constant.values=t.values.slice(0,t.getValueSize());return constant;
  });
  tracks.push(...rotations.values());
  const clip=new THREE.AnimationClip('crouch_medkit',gesture.duration,tracks);
  crouchHealCache.set(base,clip);
  return clip;
}
