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

// A stance heal keeps the stance's own legs and hips exactly as authored and takes only the
// medkit gesture's upper-body rotations. The gesture clips carry their own hips, which is why
// the standing heal used to sink the character into a squat while his hand went to his mouth.
const stanceHealCache = new WeakMap();
export function composeStanceHeal(base, gesture, name='stance_medkit') {
  if(!base||!gesture) return null;
  if(stanceHealCache.has(base)) return stanceHealCache.get(base);
  const upper=/^(Spine[0-9]*|Neck[0-9]*|Head|(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand)[^.]*)\.quaternion$/;
  const rotations=new Map(gesture.tracks.filter(t=>upper.test(t.name)).map(t=>[t.name,t]));
  const tracks=base.tracks.map(t=>{
    const src=rotations.get(t.name);
    if(src){ rotations.delete(t.name); return src; }
    return t; // the stance keeps its own motion; freezing it at frame 0 collapsed the crouch
  });
  tracks.push(...rotations.values());
  const clip=new THREE.AnimationClip(name,gesture.duration,tracks);
  stanceHealCache.set(base,clip);
  return clip;
}

// Keep the recovered, rig-fitted crouch legs and hip position. The pack's
// medkit gesture supplies only upper-body rotations, never its root or stance.
export function composeCrouchHeal(base, gesture) {
  return composeStanceHeal(base, gesture, 'crouch_medkit');
}

// Prone healing reads as dead if he just lies there. The prone orientation lives on the Hips
// bone, so twisting the spine alone does nothing (build 167) and twisting the Hips alone buries
// his head. Build 168 uses the crawl clip, which is already propped on the elbows, with its root
// travel frozen so he works the kit in place.
export function freezeRoot(clip) {
  if(!clip) return clip;
  const tracks=clip.tracks.map(t=>{
    if(!/Hips\.position$/.test(t.name)) return t;
    const c=t.clone(); c.times=new Float32Array([0]); c.values=t.values.slice(0,t.getValueSize()); return c;
  });
  return new THREE.AnimationClip(clip.name+'__frozen', clip.duration, tracks);
}
