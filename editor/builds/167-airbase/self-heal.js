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

// Prone healing reads as dead if he just lies there. Lift the chest off the ground so he is
// propped on his elbows with the kit in front of him, the way BR games show it.
const liftedCache = new WeakMap();
export function liftTorso(clip, deg=50) {
  if(!clip) return clip;
  if(liftedCache.has(clip)) return liftedCache.get(clip);
  const axis=new THREE.Vector3(1,0,0);
  const base=new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(deg));
  const weights={Spine:1, Spine1:0.6, Spine2:0.35};
  const tracks=clip.tracks.map(t=>{
    const m=/^(Spine\d*)\.quaternion$/.exec(t.name);
    if(!m||!weights[m[1]]) return t;
    const dq=new THREE.Quaternion().slerp(base, weights[m[1]]);
    const nt=t.clone(), v=nt.values, tmp=new THREE.Quaternion();
    for(let i=0;i<v.length;i+=4){
      tmp.set(v[i],v[i+1],v[i+2],v[i+3]).multiply(dq);
      v[i]=tmp.x;v[i+1]=tmp.y;v[i+2]=tmp.z;v[i+3]=tmp.w;
    }
    return nt;
  });
  const out=new THREE.AnimationClip(clip.name+'__propped', clip.duration, tracks);
  liftedCache.set(clip,out);
  return out;
}
