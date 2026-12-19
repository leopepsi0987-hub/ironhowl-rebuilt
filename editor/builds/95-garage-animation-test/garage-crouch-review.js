// Gold unarmed crouch stride, solo Garage animation test only.
import * as T from 'three';
const byChar=new WeakMap();
// Gold's checked prone-idle hand frame, in camera-relative axes at yaw zero.
const holdRight=new T.Quaternion(-.5033,-.4547,.4902,.5474).normalize();
const LAZY_UP=new T.Vector3(0,1,0);
function worldHand(bone,q,k){bone.quaternion.slerp(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q),k);bone.updateWorldMatrix(false,true);}
function alignKneeHinge(arm,knee,ankle,right){
 const pos=b=>b.getWorldPosition(new T.Vector3()),a=pos(knee).sub(pos(arm)).normalize(),b=pos(ankle).sub(pos(knee)).normalize();
 const normal=new T.Vector3().crossVectors(a,b);if(normal.lengthSq()<.001)return;
 const kneeWorld=knee.getWorldQuaternion(new T.Quaternion());
 normal.normalize();if(normal.dot(right)<0)normal.negate();
 for(const [j,d] of [[arm,a],[knee,b]]){
  const fromQ=j.getWorldQuaternion(new T.Quaternion()),current=new T.Vector3(1,0,0).applyQuaternion(fromQ);current.addScaledVector(d,-current.dot(d)).normalize();
  const turn=new T.Quaternion().setFromUnitVectors(current,normal);
  worldHand(j,fromQ.premultiply(turn),.8);
  if(j===arm)worldHand(knee,kneeWorld,1);
 }
}


const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const get=(n)=>n.getWorldPosition(V());
function aim(bone,tip,point,k){
 const d=get(tip).sub(get(bone)),v=point.clone().sub(get(bone));
 if(d.lengthSq()<1e-8||v.lengthSq()<1e-8)return;
 const q=bone.getWorldQuaternion(new T.Quaternion());
 const shift=new T.Quaternion().setFromUnitVectors(d.normalize(),v.normalize());
 bone.quaternion.slerp(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(shift).multiply(q),k);
 bone.updateWorldMatrix(false,true);
}
function aimTwoBone(o,target,pole){
 const a=get(o.arm),el=get(o.elbow),hand=get(o.hand);
 const l1=el.distanceTo(a),l2=hand.distanceTo(el),dir=target.clone().sub(a);
 const d=T.MathUtils.clamp(dir.length(),Math.abs(l1-l2)+.002,l1+l2-.004);
 dir.normalize();const stretch=(l1*l1-l2*l2+d*d)/(2*d),bend=Math.sqrt(Math.max(0,l1*l1-stretch*stretch));
 const u=pole.clone().sub(a);u.addScaledVector(dir,-u.dot(dir)).normalize();
 aim(o.arm,o.elbow,a.clone().addScaledVector(dir,stretch).addScaledVector(u,bend),1);
 aim(o.elbow,o.hand,a.clone().addScaledVector(dir,d),1);
}
function find(ch,side){const bone=(n)=>ch.inner.getObjectByName(side+n);const arm=bone('Arm'),elbow=bone('ForeArm'),hand=bone('Hand');return arm&&elbow&&hand?{arm,elbow,hand}:null;}
export function restoreProne(ch){const st=byChar.get(ch);if(!st)return;if(st.rootPose){const {h,q,xyz}=st.rootPose;h.quaternion.copy(q);h.position.copy(xyz);st.rootPose=null;}for(const v of st.backup)v.b.quaternion.copy(v.q);st.backup.length=0;}
function fitNeutralCrouchHips(p,st,rig,weight,phase){
 if(!rig)return;
 const h=p.char.inner.getObjectByName('Hips'),ref=rig.getObjectByName('Hips');if(!h?.parent||!ref)return;
 if(!st.rootPose)st.rootPose={h,q:h.quaternion.clone(),xyz:h.position.clone()};
 st.bindHip??=ref.getWorldQuaternion(new T.Quaternion());
 const rt=new T.Vector3(Math.cos(p.yaw),0,-Math.sin(p.yaw)),fw=new T.Vector3(-Math.sin(p.yaw),0,-Math.cos(p.yaw));
 const swell=Math.cos(phase*Math.PI*4),shift=Math.cos(phase*Math.PI*2)*.034;
 const target=p.pos.clone().addScaledVector(rt,shift).addScaledVector(fw,-.058);
 target.y+=.754+swell*.010;
 h.position.lerp(h.parent.worldToLocal(target),weight);
 const q=new T.Quaternion().setFromAxisAngle(rt,-.13).multiply(new T.Quaternion().setFromAxisAngle(LAZY_UP,p.yaw+Math.PI)).multiply(st.bindHip);
 worldHand(h,q,weight);
}

// Keep the trailing leg in its own lane even while the lateral clip blends out.
export function protectCrouchLanes(p,x,dt,shuffle=false,neutralStop=false,rig=null){
 const ch=p.char,st=byChar.get(ch);if(!st)return;
 const strideStop=!st.strideActive&&Math.abs(st.strideYaw||0)>.014&&Math.abs(x)<.12&&!!st.shuffleStop;
 const sideStep=false;
 if(p.weapon.id!=='fists'||!p.mover.crouched||p.mover.prone||!p.mover.grounded){st.laneT=0;st.shuffleStop=null;return;}
 if(shuffle&&!sideStep&&ch.current==='crouch_idle_unarmed'&&st.shuffleStop){
  const stop=st.shuffleStop;stop.t+=dt;
  if(neutralStop&&rig)fitNeutralCrouchHips(p,st,rig,1,.125);
  const blend=1-T.MathUtils.smoothstep(stop.t,0,neutralStop?.18:.30);
  if(blend>0||neutralStop){
   const yaw=p.yaw+(strideStop?st.strideYaw:0);
   const turn=new T.Quaternion().setFromAxisAngle(LAZY_UP,yaw-stop.yaw),rt=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),fw=new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
   for(const [i,v] of stop.legs.entries()){
    for(const b of [v.arm,v.elbow,v.hand])st.backup.push({b,q:b.quaternion.clone()});
    const sign=i===0?-1:1;
    const ankle=(neutralStop?p.pos.clone().addScaledVector(rt,sign*.221).addScaledVector(fw,-.055).add(new T.Vector3(0,.105,0)):v.hand.getWorldPosition(new T.Vector3())).lerp(v.ankle.clone().applyQuaternion(turn).add(p.pos),blend);
    const knee=(neutralStop?p.pos.clone().addScaledVector(rt,sign*.226).addScaledVector(fw,.43).add(new T.Vector3(0,.375,0)):v.elbow.getWorldPosition(new T.Vector3())).lerp(v.knee.clone().applyQuaternion(turn).add(p.pos),blend);
    const q=turn.clone().multiply(v.q);
    if(!neutralStop)q.copy(v.hand.getWorldQuaternion(new T.Quaternion()).slerp(q.clone(),blend));
    aimTwoBone(v,ankle,knee);if(neutralStop)alignKneeHinge(v.arm,v.elbow,v.hand,rt);worldHand(v.hand,q,1);
   }
  }else st.shuffleStop=null;
 }else if(!shuffle||!sideStep)st.shuffleStop=null;
 st.laneT=sideStep?(shuffle?.31:.23):Math.max(0,(st.laneT||0)-dt);if(!st.laneT&&!strideStop)return;
 const yaw=p.yaw+(strideStop?st.strideYaw:0);
 const rt=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),fw=new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 const pos=(b)=>b.getWorldPosition(new T.Vector3());
 for(const [label,sign] of [['Left',-1],['Right',1]]){
  const get=n=>ch.inner.getObjectByName(label+n),arm=get('UpLeg'),elbow=get('Leg'),hand=get('Foot'),toe=get('ToeBase');
  if(!arm||!elbow||!hand||!toe)continue;
  const ankle=pos(hand),tip=pos(toe),knee=pos(elbow);
  const side=(v)=>v.clone().sub(p.pos).dot(rt)*sign;
  const outer=Math.max(0,side(ankle)-.398,side(tip)-.407);
  const footPush=Math.max(0,.094-side(ankle),.094-side(tip))-outer;
  const kneePush=Math.max(0,.125-side(knee));
  if(Math.abs(footPush)<.0001&&kneePush<.0001)continue;
  for(const b of [arm,elbow,hand])if(!st.backup.some(v=>v.b===b))st.backup.push({b,q:b.quaternion.clone()});
  const saved=hand.getWorldQuaternion(new T.Quaternion());
  const d=tip.sub(ankle).normalize(),flat=fw.clone().add(new T.Vector3(0,d.y,0)).normalize();
  const q=new T.Quaternion().setFromUnitVectors(d,flat).multiply(saved);
  ankle.addScaledVector(rt,sign*footPush);
  knee.addScaledVector(rt,sign*(kneePush+.044)).addScaledVector(fw,.105);
  aimTwoBone({arm,elbow,hand},ankle,knee);worldHand(hand,q,1);
 }
}

// Use the authored crouch-walk gait with a visual turn into the sidestep.
// This only rotates the render rig, never the mover or aim direction.
export function fitCrouchStride(p,x,z,dt,walking){
 const ch=p.char;let st=byChar.get(ch);
 if(!st){if(!walking)return;st={backup:[],arms:[find(ch,'Left'),find(ch,'Right')],last:null,phase:0,blend:0,lastClip:null};byChar.set(ch,st);}
 const canSettle=p.weapon.id==='fists'&&p.mover.crouched&&!p.mover.prone&&p.mover.grounded;
 if(!canSettle){st.strideYaw=0;st.strideActive=false;return;}
 const bias=walking?-Math.sign(x)*T.MathUtils.degToRad(73)*(1-.51*Math.abs(z)):0;
 st.strideYaw=T.MathUtils.damp(st.strideYaw||0,bias,15,dt);
 st.strideActive=walking;
 if(Math.abs(st.strideYaw)>.0001){ch.group.rotation.y+=st.strideYaw;ch.group.updateMatrixWorld(true);}
 if(!walking)return;
 const a=p.yaw+st.strideYaw,rt=new T.Vector3(Math.cos(a),0,-Math.sin(a)),fw=new T.Vector3(-Math.sin(a),0,-Math.cos(a));
 const legs=[];
 const travel=new T.Vector3(p.mover.vel.x,0,p.mover.vel.z).normalize();
 const strideGain=T.MathUtils.smoothstep(Math.abs(st.strideYaw),.18,.64)*T.MathUtils.smoothstep(Math.hypot(p.mover.vel.x,p.mover.vel.z),1.0,3.5);
 const warp=travel.clone().multiplyScalar(1.34).sub(fw).multiplyScalar(strideGain*.85);
 for(const [i,name] of ['Left','Right'].entries()){
  const get=n=>ch.inner.getObjectByName(name+n),arm=get('UpLeg'),elbow=get('Leg'),hand=get('Foot'),toe=get('ToeBase');
  if(!arm||!elbow||!hand||!toe)continue;
  const q=hand.getWorldQuaternion(new T.Quaternion()),ankle=hand.getWorldPosition(new T.Vector3()),knee=elbow.getWorldPosition(new T.Vector3());
  const tip=toe.getWorldPosition(new T.Vector3());
  const d=tip.clone().sub(ankle).normalize(), toned=d.clone();
  toned.y*=.70;toned.normalize();
  q.premultiply(new T.Quaternion().setFromUnitVectors(d,toned));
  const sign=i===0?-1:1,hip=ch.inner.getObjectByName('Hips').getWorldPosition(new T.Vector3());
  const side=v=>v.clone().sub(hip).dot(rt)*sign;
  const length=ankle.clone().sub(p.pos).dot(fw)-.015;
  const adjust=warp.clone().multiplyScalar(T.MathUtils.clamp(length,-.32,.34));
  ankle.add(adjust);tip.add(adjust);knee.addScaledVector(adjust,.24);
  const footPush=Math.max(0,.080-side(ankle),.077-side(tip)),kneePush=Math.max(0,.081-side(knee));
  if(adjust.lengthSq()>1e-6||footPush>.001||kneePush>.001){
   for(const b of [arm,elbow,hand])if(!st.backup.some(v=>v.b===b))st.backup.push({b,q:b.quaternion.clone()});
   ankle.addScaledVector(rt,sign*footPush);knee.addScaledVector(rt,sign*kneePush).addScaledVector(fw,.026);
   aimTwoBone({arm,elbow,hand},ankle,knee);
  }
  if(!st.backup.some(v=>v.b===hand))st.backup.push({b:hand,q:hand.quaternion.clone()});
  worldHand(hand,q,1);
  legs.push({arm,elbow,hand,ankle:hand.getWorldPosition(new T.Vector3()).sub(p.pos),knee:elbow.getWorldPosition(new T.Vector3()).sub(p.pos),q});
 }
 if(legs.length===2)st.shuffleStop={yaw:a,t:0,legs};
 const torso=ch.inner.getObjectByName('Spine1');
 if(torso){
  st.backup.push({b:torso,q:torso.quaternion.clone()});
  const q=torso.getWorldQuaternion(new T.Quaternion());
  q.premultiply(new T.Quaternion().setFromAxisAngle(LAZY_UP,-st.strideYaw*.50));
  worldHand(torso,q,1);
 }
}

// Shoe clearance is measured on skin vertices, not ankle or toe-bone height.
// This pass stays behind a separate private review flag.
function shoeVertices(ch){
 const shoes=[[],[]];
 ch.inner.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!mesh.geometry.attributes.skinIndex)return;
  const {skinIndex,skinWeight,position}=mesh.geometry.attributes;
  const foot=mesh.skeleton.bones.map(b=>/^Left(?:Foot|Toe)/.test(b.name)?0:/^Right(?:Foot|Toe)/.test(b.name)?1:-1);
  const candidates=[[],[]];
  for(let i=0;i<position.count;i++){
   const weights=[0,0];for(let j=0;j<4;j++){const k=foot[skinIndex.getComponent(i,j)];if(k>=0)weights[k]+=skinWeight.getComponent(i,j);}
   for(let k=0;k<2;k++)if(weights[k]>=.60)candidates[k].push(i);
  }
  for(let k=0;k<2;k++)if(candidates[k].length){
   const values=candidates[k].map(i=>[i,position.getX(i),position.getY(i),position.getZ(i)]);
   const x0=Math.min(...values.map(v=>v[1])),x1=Math.max(...values.map(v=>v[1]));
   const z0=Math.min(...values.map(v=>v[3])),z1=Math.max(...values.map(v=>v[3]));
   const bins=new Map();
   for(const v of values){
    const x=Math.min(3,Math.floor(4*(v[1]-x0)/Math.max(.0001,x1-x0)));
    const z=Math.min(5,Math.floor(6*(v[3]-z0)/Math.max(.0001,z1-z0)));
    const key=x*6+z, prev=bins.get(key);
    if(!prev||v[2]<prev[2])bins.set(key,v);
   }
   shoes[k].push({mesh,indices:[...bins.values()].map(v=>v[0])});
  }
 });
 return shoes;
}
export function fitCrouchSoles(p,groundAt,inputX,capLift=false){
 const ch=p.char,st=byChar.get(ch);if(!st||p.weapon.id!=='fists'||!p.mover.crouched||!p.mover.grounded||p.mover.prone)return;
 const gait=st.strideActive;
 if(!gait&&ch.current!=='crouch_idle_unarmed')return;
 st.shoes??=shoeVertices(ch);
 const v=new T.Vector3(),surface=v=>{
  // The preview lives on the surveyed Garage center strip. The painted
  // 20 mm center mark has a shallow collision lip; keep a margin over it.
  if(v.x>-5.65&&v.x<5.65&&Math.abs(v.z)<3.65)return v.x>-1.12&&v.x<.82?.0205:-.00063;
  const y=groundAt(v.x,v.z,p.pos.y+.38,1.25);
  return Number.isFinite(y)&&Math.abs(y-p.pos.y)<.27?y:p.pos.y;
 };
 const clearance=list=>{let gap=Infinity;for(const {mesh,indices} of list)for(const i of indices){mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);gap=Math.min(gap,v.y-surface(v));}return gap;};
 ch.group.updateMatrixWorld(true);
 const measured=st.shoes.map(clearance);
 const support=measured[0]<measured[1]?0:1;
 for(const [i,n] of ['Left','Right'].entries()){
  const bone=name=>ch.inner.getObjectByName(n+name),arm=bone('UpLeg'),elbow=bone('Leg'),hand=bone('Foot');
  if(!arm||!elbow||!hand)continue;
  let gap=measured[i];if(!Number.isFinite(gap))continue;
  const still=st.shuffleStop?.t>0 && (Math.abs(inputX)<.12||!gait);
  const excess=st.strideActive?(support===i?.014:.075):capLift?(still?.013:.014+(st.soleLift?.[i]||0)):still?.021:Infinity;
  for(let retry=0;retry<3&&(gap<.009||gap>excess);retry++){
   for(const b of [arm,elbow,hand])if(!st.backup.some(v=>v.b===b))st.backup.push({b,q:b.quaternion.clone()});
   const ankle=hand.getWorldPosition(new T.Vector3()),knee=elbow.getWorldPosition(new T.Vector3()),q=hand.getWorldQuaternion(new T.Quaternion());
   const target=gap>excess?excess-.002:.012,delta=target-gap;
   ankle.y+=T.MathUtils.clamp(delta,-.14,.14);knee.y+=T.MathUtils.clamp(delta*.22,-.035,.04);
   aimTwoBone({arm,elbow,hand},ankle,knee);worldHand(hand,q,1);
   gap=clearance(st.shoes[i]);
  }
 }
}

// Arms stay near the ribs, with a small counter-movement at walking speed.
// The pose is only used for Gold's unarmed, grounded sidestep and its settle.
export function fitRelaxedCrouchArms(p,x,dt){
 const ch=p.char,st=byChar.get(ch);
 if(!st)return;
 const active=!!st.strideActive;
 const settle=!!st.shuffleStop&&ch.current==='crouch_idle_unarmed';
 st.armMix=T.MathUtils.damp(st.armMix||0,active||settle?1:0,18,dt);
 if(st.armMix<.008)return;
 const a=p.yaw+(st.strideYaw||0)*(st.strideActive?.50:1),rt=new T.Vector3(Math.cos(a),0,-Math.sin(a)),fw=new T.Vector3(-Math.sin(a),0,-Math.cos(a));
 const movingPhase=st.strideActive?(ch.actions.review_crouch_stride.time/ch.actions.review_crouch_stride.getClip().duration):st.cstep?.u||0;
 const step=active ? Math.sin(movingPhase*Math.PI*2)*T.MathUtils.smoothstep(Math.abs(x),.2,.85):0;
 for(const [i,bones] of st.arms.entries()){
  if(!bones)continue;
  const {arm,elbow,hand}=bones,side=i===0?-1:1,n=i===0?'Left':'Right';
  const shoulder=arm.getWorldPosition(new T.Vector3());
  const wrist=shoulder.clone().addScaledVector(rt,side*(st.strideActive?.076:.061)).addScaledVector(fw,(st.strideActive?.152:.194)+side*step*.043);
  wrist.y-=(st.strideActive?.385:.346)-side*step*.025;
  const pole=shoulder.clone().addScaledVector(rt,side*.060).addScaledVector(fw,-.162);pole.y-=.25;
  const gain=.97*st.armMix;
  wrist.lerp(hand.getWorldPosition(new T.Vector3()),1-gain);
  pole.lerp(elbow.getWorldPosition(new T.Vector3()),1-gain);
  for(const b of [arm,elbow,hand])if(!st.backup.some(v=>v.b===b))st.backup.push({b,q:b.quaternion.clone()});
  aimTwoBone(bones,wrist,pole);
  const finger=ch.inner.getObjectByName(n+'HandMiddle1');if(!finger)continue;
  const v=hand.getWorldPosition(new T.Vector3()),axis=finger.getWorldPosition(new T.Vector3()).sub(v).normalize();
  const target=v.clone().sub(elbow.getWorldPosition(new T.Vector3())).normalize().add(new T.Vector3(0,-.30,0)).normalize();
  const q=new T.Quaternion().setFromUnitVectors(axis,target).multiply(hand.getWorldQuaternion(new T.Quaternion()));
  worldHand(hand,q,.77*gain);
  if(st.strideActive){
   const index=ch.inner.getObjectByName(n+'HandIndex1'),pinky=ch.inner.getObjectByName(n+'HandPinky1');
   if(index&&pinky){
    const line=finger.getWorldPosition(new T.Vector3()).sub(hand.getWorldPosition(new T.Vector3())).normalize();
    const across=index.getWorldPosition(new T.Vector3()).sub(pinky.getWorldPosition(new T.Vector3()));
    across.addScaledVector(line,-across.dot(line)).normalize();
    const thumb=fw.clone().addScaledVector(line,-fw.dot(line)).normalize();
    const turn=new T.Quaternion().setFromUnitVectors(across,thumb);
    worldHand(hand,turn.multiply(hand.getWorldQuaternion(new T.Quaternion())),.30*gain);
   }
  }
 }
}
