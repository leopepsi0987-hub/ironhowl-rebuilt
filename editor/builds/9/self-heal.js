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
