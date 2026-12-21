// Local visual trial derived entirely from fitted, already shipped game clips.
import * as T from 'three';
import { MOVE } from './config.js';
import { aimTwoBone } from './garage-bandage.js';
const state=new WeakMap(), clamp=T.MathUtils.clamp, mix=T.MathUtils.lerp;
const smooth=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
const v=new T.Vector3(),q=new T.Quaternion(),toe=new T.Vector3();
const shoeBone=/^(?:Left|Right)(?:Foot|Toe)/;
const lower=/^(?:Hips|(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase))$/;
const jumps={fists:['jump_unarmed',.37,.50,.645],pistol:['pistol_jump',.015,.40,.76],rifle:['rifle_jump',.0,.48,.975]};
const FALL_KNEEL=.245,FALL_PRONE=.52,RISE_PRONE=.47,RISE_STAND=.28;
function rig(ch){
 if(state.has(ch))return state.get(ch);
 const s={ch,bones:new Map(),clips:new Map(),previous:[],shoe:[],shell:[],toes:[]};
 ch.inner.traverse(o=>{if(o.isBone)s.bones.set(o.name,o);});
 for(const name of ['LeftToeBase','RightToeBase'])if(s.bones.has(name))s.toes.push(s.bones.get(name));
 state.set(ch,s);return s;
}
function probeShell(s){
 if(s.shoe.length)return;
 s.ch.inner.traverse(m=>{if(!m.isSkinnedMesh||!m.geometry.attributes.skinIndex)return;
  const {position,skinIndex,skinWeight}=m.geometry.attributes;const rows=[],shell=[];const mask=m.skeleton.bones.map(b=>shoeBone.test(b.name));
  for(let i=0;i<position.count;i++){
   let w=0;for(let j=0;j<4;j++)if(mask[skinIndex.getComponent(i,j)])w+=skinWeight.getComponent(i,j);
   if(w>.60)rows.push(i);
   if(i%4===0)shell.push(i);
  }
  if(rows.length)s.shoe.push([m,rows]);
  if(shell.length)s.shell.push([m,shell]);
 });
}
export function restoreStockMotion(ch){
 const s=state.get(ch);if(!s)return;
 for(let i=s.previous.length-1;i>=0;i--){const [b,k,value]=s.previous[i];b[k].copy(value);}
 s.previous.length=0;
}
function clip(s,name){
 if(!s.clips.has(name)){
  const action=s.ch.actions[name];if(!action)return;
  const c=action.getClip(), data=new Map();
  for(const track of c.tracks){
   const [bone,prop]=track.name.split('.');const b=s.bones.get(bone);
   if(b&&(prop==='position'||prop==='quaternion'))data.set(track.name,{b,prop,bone,i:track.createInterpolant()});
  }
  s.clips.set(name,{duration:c.duration,data});
 }
 return s.clips.get(name);
}
function pose(p,name,phase,strength=1,targetName=null,targetPhase=0,cross=0,legs=false,injured=false){
 if(strength<=1e-5)return;
 const s=rig(p.char),a=clip(s,name),b=targetName&&clip(s,targetName);if(!a)return;
 for(const [key,{b:bone,prop,bone:boneName,i}] of a.data){
  if(legs&&!lower.test(boneName))continue;
  if(legs&&boneName==='Hips'&&prop==='quaternion')continue;
  // Keep the right side braced while the left brings the weight forward.
  const blend=injured?strength*(boneName==='Hips'?.18:lower.test(boneName)?(boneName.startsWith('Left')?.32:.12):boneName.startsWith('Right')?.14:.58):strength;
  const original=bone[prop];s.previous.push([bone,prop,original.clone()]);
  const arr=i.evaluate(clamp(phase,0,1)*a.duration),other=b?.data.get(key);
  if(prop==='quaternion'){
   q.fromArray(arr);if(other&&cross>0)q.slerp(new T.Quaternion().fromArray(other.i.evaluate(clamp(targetPhase,0,1)*b.duration)),cross);
   original.slerp(q,blend);
  }else{
   v.fromArray(arr);if(other&&cross>0)v.lerp(new T.Vector3().fromArray(other.i.evaluate(clamp(targetPhase,0,1)*b.duration)),cross);
   original.lerp(v,blend);
  }
 }
}
function carry(p){
 const s=rig(p.char),right=s.bones.get('RightHand');
 const gun=right?.children.find(o=>o.userData?.handWeapon),hand=s.bones.get('LeftHand'),elbow=s.bones.get('LeftForeArm'),arm=s.bones.get('LeftArm');
 return gun&&hand&&elbow&&arm?{s,gun,hand,elbow,arm}:null;
}
function saveGrip(p,st){
 const o=carry(p);if(!o)return;
 p.char.group.updateMatrixWorld(true);
 st.grip={weapon:p.weapon.id,at:o.gun.worldToLocal(o.hand.getWorldPosition(new T.Vector3())),q:o.gun.getWorldQuaternion(new T.Quaternion()).invert().multiply(o.hand.getWorldQuaternion(new T.Quaternion()))};
}
function supportGrip(p,st,mix){
 if(!st.grip||st.grip.weapon!==p.weapon.id||mix<=.001)return;
 const o=carry(p);if(!o)return;
 p.char.group.updateMatrixWorld(true);
 const goal=o.gun.localToWorld(st.grip.at.clone()),wrist=o.hand.getWorldPosition(new T.Vector3()),bend=o.elbow.getWorldPosition(new T.Vector3());
 if(wrist.distanceTo(goal)>.43)return;
 const worldQ=o.gun.getWorldQuaternion(new T.Quaternion()).multiply(st.grip.q);
 for(const bone of [o.arm,o.elbow,o.hand])o.s.previous.push([bone,'quaternion',bone.quaternion.clone()]);
 aimTwoBone(o,wrist.lerp(goal,mix),bend);
 o.hand.quaternion.slerp(o.hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(worldQ),mix);
}
function floorPlane(p,groundAt,body=false){
 const s=rig(p.char);probeShell(s);p.char.group.updateMatrixWorld(true);
 // Flat-lane lab only. Sample the rendered soles, and a skeleton-mesh subset
 // for downed poses. No terrain lookup per vertex and no collision changes.
 const y0=p.pos.y,floor=groundAt(p.pos.x,p.pos.z,y0+.38,1.25);let low=Infinity;if(floor===null||Math.abs(floor-y0)>.035)return null;
 for(const [m,rows] of body?[...s.shoe,...s.shell]:s.shoe)for(const idx of rows){
  m.getVertexPosition(idx,v).applyMatrix4(m.matrixWorld);
  low=Math.min(low,v.y-floor);
 }
 return Number.isFinite(low)?low:null;
}
export function stockJumpPose(p,dt,enabled,groundAt){
 if(!enabled){p._stockJump=null;return;}
 const m=p.mover;
 let st=p._stockJump;
 if(!m.grounded&&m.vel.y>=MOVE.jumpVel-MOVE.gravity*dt-.025){
  st=p._stockJump={phase:'air',elapsed:0,kind:p.weapon.id==='fists'?'fists':p.weapon.def.cls==='Pistol'?'pistol':'rifle'};
  if(st.kind==='rifle')saveGrip(p,st);
 }
 if(!st)return;
 if(!m.grounded){
  if(st.phase!=='air'||m.vel.y<-9.35){p._stockJump=null;return;}
  st.elapsed+=dt;
  const [name,start,apex,contact]=jumps[st.kind];
  const t=clamp(1-Math.abs(m.vel.y)/MOVE.jumpVel,0,1);
  const phase=m.vel.y>0?mix(start,apex,t):mix(contact,apex,t);
  pose(p,name,phase,smooth(st.elapsed,0,.10));
  if(st.kind==='pistol'&&!st.grip&&t>.91)saveGrip(p,st);
  supportGrip(p,st,st.kind==='pistol'?smooth(st.elapsed,.335,.455):smooth(st.elapsed,0,.12));
  const s=rig(p.char);p.char.group.updateMatrixWorld(true);
  const toeY=Math.min(...s.toes.map(b=>b.getWorldPosition(toe).y));
  if(st.elapsed>0&&Number.isFinite(toeY)){
   const authored=toeY-p.pos.y,desired=.035+t*.18;
   p.char.group.position.y-=clamp(authored-desired,-.04,.53)*smooth(st.elapsed,0,.115);
  }
  return;
 }
 if(st.phase==='air'){st.phase='land';st.elapsed=0;}
 else st.elapsed+=dt;
 const duration=Math.hypot(m.vel.x,m.vel.z)>1.5?.21:.27;
 if(st.elapsed>=duration){p._stockJump=null;return;}
 const t=st.elapsed/duration;
 const kneeTime=mix(.652,.92,smooth(t,0,1));
 pose(p,'jump_unarmed',kneeTime,1-smooth(t,.56,1),null,0,0,true);
 supportGrip(p,st,1-smooth(t,.57,1));
 const clearance=floorPlane(p,groundAt);
 if(clearance!==null)p.char.group.position.y+=clamp(.010-clearance,-.12,.22)*(1-smooth(t,.74,1));
}
// Keep the skin on top of the flat test floor without lifting the entire
// character just because the stock clip puts one elbow or finger below it.
function settleDownedLegs(p){
 const s=rig(p.char),floor=p.pos.y;
 if(!s.downLegs){
  s.downClothes=[];p.char.inner.traverse(m=>{if(m.isSkinnedMesh&&/Jeans|Shoes/.test(m.name))s.downClothes.push(m);});
  s.downLegs=['Left','Right'].flatMap(side=>{
   const arm=s.bones.get(side+'UpLeg'),elbow=s.bones.get(side+'Leg'),hand=s.bones.get(side+'Foot');
   if(!arm||!elbow||!hand)return [];
   const rows=[];for(const m of s.downClothes){
    if(!m.name.includes('Shoes'))continue;
    const {position,skinIndex,skinWeight}=m.geometry.attributes;
    const mask=m.skeleton.bones.map(b=>b.name.startsWith(side+'Foot')||b.name.startsWith(side+'Toe'));
    for(let i=0;i<position.count;i++){
     let w=0;for(let j=0;j<4;j++)if(mask[skinIndex.getComponent(i,j)])w+=skinWeight.getComponent(i,j);
     if(w>.65)rows.push([m,i]);
    }
   }
   return [{arm,elbow,hand,rows}];
  });
 }
 for(const o of s.downLegs){
  p.char.group.updateMatrixWorld(true);
  let low=Infinity;for(const [m,i] of o.rows){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);low=Math.min(low,v.y-floor);}
  if(low>.028&&low<.20){
   for(const b of [o.arm,o.elbow,o.hand])s.previous.push([b,'quaternion',b.quaternion.clone()]);
   const ankle=o.hand.getWorldPosition(new T.Vector3()),bend=o.elbow.getWorldPosition(new T.Vector3());
   const footQ=o.hand.getWorldQuaternion(new T.Quaternion());
   ankle.y-=Math.min(.055,low-.025);
   aimTwoBone(o,ankle,bend);
   o.hand.quaternion.copy(o.hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(footQ));
  }
 }
 p.char.group.updateMatrixWorld(true);
 let low=Infinity;for(const m of s.downClothes)for(let i=0;i<m.geometry.attributes.position.count;i++){
  m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);low=Math.min(low,v.y-floor);
 }
 if(low<.002)p.char.group.position.y+=clamp(.004-low,0,.060);
}
function supportDownedArms(p){
 const s=rig(p.char);
 if(!s.downArms){
  s.downArms=['Left','Right'].flatMap(side=>{
   const arm=s.bones.get(side+'Arm'),elbow=s.bones.get(side+'ForeArm'),hand=s.bones.get(side+'Hand');
   if(!arm||!elbow||!hand)return [];
   const samples=[];
   p.char.inner.traverse(m=>{
    if(!m.isSkinnedMesh||!m.geometry.attributes.skinWeight)return;
    const {position,skinIndex,skinWeight}=m.geometry.attributes;
    const usable=m.skeleton.bones.map(b=>b.name===side+'Arm'||b.name===side+'ForeArm'||b.name.startsWith(side+'Hand'));
    const rows=[];for(let i=0;i<position.count;i++){
     let w=0;for(let j=0;j<4;j++)if(usable[skinIndex.getComponent(i,j)])w+=skinWeight.getComponent(i,j);
     if(w>.58)rows.push(i);
    }
    if(rows.length)samples.push([m,rows]);
   });
   return [{arm,elbow,hand,samples,side:side==='Left'?-1:1}];
  });
 }
 const plane=p.pos.y;
 for(const o of s.downArms){
  let saved=false;
  for(let pass=0;pass<3;pass++){
   p.char.group.updateMatrixWorld(true);
   let min=Infinity;
   for(const [m,rows] of o.samples)for(const idx of rows){m.getVertexPosition(idx,v).applyMatrix4(m.matrixWorld);min=Math.min(min,v.y-plane);}
   if(min>=.003)break;
   if(!saved){for(const b of [o.arm,o.elbow,o.hand])s.previous.push([b,'quaternion',b.quaternion.clone()]);saved=true;}
   const lift=clamp(.012-min,0,.26),wrist=o.hand.getWorldPosition(new T.Vector3()),elbow=o.elbow.getWorldPosition(new T.Vector3());
   const worldQ=o.hand.getWorldQuaternion(new T.Quaternion());
   const yaw=p.char.group.rotation.y-Math.PI,side=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
   wrist.y+=lift;elbow.y+=lift*1.35;
   if(pass>0){const shoulder=o.arm.getWorldPosition(new T.Vector3());wrist.lerp(shoulder,Math.min(.31,lift*2));elbow.addScaledVector(side,o.side*lift*1.55);}
   aimTwoBone(o,wrist,elbow);
   o.hand.quaternion.copy(o.hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(worldQ));
  }
 }
}
export function beginStockDown(p){p._stockJump=null;p._stockDown={phase:'fall',t:0};}
export function beginStockRise(p){if(p._stockDown)p._stockDown={phase:'rise',t:0,yaw:p._stockDown.yaw};}
export function stockDownPose(p,dt,groundAt){
 const st=p._stockDown;if(!st)return;
 st.t+=dt;
 if(st.phase==='fall'){
  if(st.t<FALL_KNEEL){const k=st.t/FALL_KNEEL;
   pose(p,'stand_to_crouch',mix(.23,.99,k),smooth(k,0,.34),'crouch_to_prone',0,smooth(k,.55,1));
  }else if(st.t<FALL_KNEEL+FALL_PRONE){const t=(st.t-FALL_KNEEL)/FALL_PRONE;pose(p,'crouch_to_prone',smooth(t,0,1));}
  else{st.phase='hold';st.t=0;pose(p,'prone_idle',0);}
 }else if(st.phase==='hold'){
  const speed=(st.travel||0)/Math.max(dt,1e-5);
  st.crawlMix=mix(st.crawlMix||0,smooth(speed,.025,.52),1-Math.exp(-dt*9));
  st.crawlDistance=(st.crawlDistance||0)+(st.travel||0);
  pose(p,'prone_idle',(st.t/5)%1);
  if(st.crawlMix>.001)pose(p,'prone_crawl',(st.crawlDistance/.62)%1,st.crawlMix,null,0,0,false,true);
 }
 else if(st.t<RISE_PRONE){const t=st.t/RISE_PRONE;pose(p,'crouch_to_prone',1-smooth(t,0,1),1,'stand_to_crouch',.99,smooth(t,.72,1));}
 else if(st.t<RISE_PRONE+RISE_STAND){const t=(st.t-RISE_PRONE)/RISE_STAND;pose(p,'stand_to_crouch',mix(.99,.07,smooth(t,0,1)),1-smooth(t,.66,1));}
 else p._stockDown=null;
 if(p._stockDown){
  const clearance=floorPlane(p,groundAt,true);
  if(clearance!==null&&clearance<.006){const strength=st.phase==='rise'?1-smooth(st.t,.64,RISE_PRONE+RISE_STAND):1;p.char.group.position.y+=clamp(.006-clearance,0,.105)*strength;}
  if(clearance!==null&&st.phase==='hold'){settleDownedLegs(p);supportDownedArms(p);}
 }
}
