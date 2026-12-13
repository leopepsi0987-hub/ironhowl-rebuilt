import * as THREE from 'three';
import { A } from './assets.js';
import { clone, retargetClip } from 'three/addons/utils/SkeletonUtils.js';
const cache=new WeakMap();
const arm=/^(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand)$/;
export function getHealClip(operative,donor){
  if(!operative||!donor?.animations[0])return null;
  if(cache.has(operative))return cache.get(operative);
  const copy=clone(operative.scene);copy.updateMatrixWorld(true);
  let skin;copy.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton.getBoneByName('LeftForeArm'))skin??=o;});
  if(!skin)return null;
  const source=donor.scene.clone(true);
  const sourceBones=[];source.traverse(o=>{if(o.isBone||/^(Hips|Spine1|Spine2|Chest|LeftArm|RightArm|LeftForeArm|RightForeArm|LeftHand|RightHand|LeftShoulder|RightShoulder)$/.test(o.name))sourceBones.push(o);});
  source.skeleton=new THREE.Skeleton(sourceBones);
  const names={Spine:'Spine1',Spine1:'Spine2',Spine2:'Chest'};
  const src=retargetClip(skin,source,donor.animations[0],{names,fps:25,hip:'Hips',preserveHipPosition:true,useFirstFramePosition:true});
  const tracks=src.tracks.flatMap(t=>{
    const name=t.name.match(/^\.bones\[([^\]]+)\]\.quaternion$/)?.[1];
    return name&&arm.test(name)?[new THREE.QuaternionKeyframeTrack(name+'.quaternion',t.times,t.values)]:[];
  });
  if(!tracks.length)return null;
  const base=A.clips?.rifle_aiming_idle;
  if(base)for(const t of base.tracks){
    const bone=t.name.split('.')[0];
    if(arm.test(bone))continue;
    const size=t.getValueSize(),times=new Float32Array([0,src.duration]),values=new Float32Array(size*2);
    values.set(t.values.subarray(0,size),0);values.set(t.values.subarray(0,size),size);
    tracks.push(new t.constructor(t.name,times,values,t.getInterpolation()));
  }
  const full=new THREE.AnimationClip('self_bandage_full',src.duration,tracks);
  // Keep only the segment where the hands actually work together in front of
  // the body (the donor's raise/spread ending reads as a T-pose).
  const heal=THREE.AnimationUtils.subclip(full,'self_bandage',15,32,25);
  cache.set(operative,heal);return heal;
}
