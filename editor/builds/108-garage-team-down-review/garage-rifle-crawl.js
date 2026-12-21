import * as T from 'three';
import { aimTwoBone } from './garage-bandage.js';
const byChar=new WeakMap();
// Gold's checked prone-idle hand frame, in camera-relative axes at yaw zero.
const holdRight=new T.Quaternion(-.5033,-.4547,.4902,.5474).normalize();
const LAZY_UP=new T.Vector3(0,1,0);
function worldHand(bone,q,k){bone.quaternion.slerp(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q),k);bone.updateWorldMatrix(false,true);}
const test=(cl)=>cl==='garage_prone_forward'||cl==='garage_prone_back';
function find(ch,side){const bone=(n)=>ch.inner.getObjectByName(side+n);const arm=bone('Arm'),elbow=bone('ForeArm'),hand=bone('Hand');return arm&&elbow&&hand?{arm,elbow,hand}:null;}
export function restoreProneContact(ch){const st=byChar.get(ch);if(!st)return;if(st.rootPose){const {h,q,xyz}=st.rootPose;h.quaternion.copy(q);h.position.copy(xyz);st.rootPose=null;}for(const v of st.backup)v.b.quaternion.copy(v.q);st.backup.length=0;}
export function fitProneContact(p,an,groundAt,dt,lateral,loadout,plane){
 const ch=p.char;let st=byChar.get(ch);
 const rifle=loadout==='rifle',idle=an==='prone_idle';
 if(!test(an)&&!(idle&&(rifle||plane))){if(st)st.last=null;return;}
 if(!st){st={backup:[],arms:[find(ch,'Left'),find(ch,'Right')],last:null,phase:0,blend:0,lastClip:null};byChar.set(ch,st);}
 if(!st.arms.every(Boolean))return;
 const action=lateral?`lateral/${lateral}`:an;
 const gait=`${action}/${loadout}`;
 const stride=lateral?.58:.96;
 const travel=st.last?st.last.distanceTo(p.pos):0;
 if(!st.last||travel>.20||st.lastClip!==gait){st.phase=0;st.blend=0;}
 else {st.phase=(st.phase+travel/stride)%1;st.blend=Math.min(1,st.blend+dt/.25);}
 st.last=p.pos.clone();st.lastClip=gait;
 const right=new T.Vector3(Math.cos(p.yaw),0,-Math.sin(p.yaw)),fw=new T.Vector3(-Math.sin(p.yaw),0,-Math.cos(p.yaw));
 if(lateral&&!rifle){
  // Shift weight over a bent forearm while the leading elbow and wrist reach sideways.
  const spine=ch.inner.getObjectByName('Spine1');
  if(spine){st.backup.push({b:spine,q:spine.quaternion.clone()});spine.rotateZ(lateral*.115*Math.sin(st.phase*2*Math.PI)*st.blend);}
 }
 const yawQ=new T.Quaternion().setFromAxisAngle(LAZY_UP,p.yaw);
 // Toe the barrel in slightly and carry the stock outside the shoulder silhouette.
 // Use one protected carry through directional changes and prone stops so the
 // lower-body blend cannot sweep the stock back through the chest.
 const carryAngle=rifle?.32:0;
 const gripYaw=yawQ.clone().multiply(new T.Quaternion().setFromAxisAngle(LAZY_UP,carryAngle));
 const picturedQ=gripYaw.multiply(holdRight);
 const stroke=idle?0:Math.sin(st.phase*Math.PI*2);
 const rightWrist=p.pos.clone().addScaledVector(right,(rifle?.252:.103)+(rifle?.013:.023)*stroke).addScaledVector(fw,(rifle?.805:.769)+(idle?0:(rifle?.012:.031)*Math.cos(st.phase*Math.PI*2)));
 const backward=an==='garage_prone_back',sign=backward?-1:1;
 // Ignore wide drops/steps just outside the game capsule. They aren't crawl surfaces.
 const ground=(v)=>{const y=groundAt(v.x,v.z,p.pos.y+.35,1.1);return y!==null&&Number.isFinite(y)&&Math.abs(y-p.pos.y)<.22?y:p.pos.y;};
 // Keep the low carry above the floor. This does not control where shots go.
 const carryTerrain=loadout?Math.max(ground(rightWrist),ground(rightWrist.clone().addScaledVector(fw,rifle?.62:.27))):p.pos.y;
 rightWrist.y=carryTerrain+(loadout==='rifle'?.190:.112)+(idle?0:.008*Math.sin(st.phase*Math.PI*4));
 for(const i of [1,0]){
  const a=st.arms[i],s=i===0?-1:1,u=(st.phase+i*.5)%1;
  const hold=.36;
  const reach=u<hold?-(stride*u-stride*hold/2):stride*hold*(.5-Math.cos((u-hold)/(1-hold)*Math.PI)*.5)-stride*hold*.5;
  const lift=u>hold?.105*Math.sin((u-hold)/(1-hold)*Math.PI):0;
  const wrist=p.pos.clone().addScaledVector(right,s*.19+(lateral?lateral*(reach+.035):0)).addScaledVector(fw,lateral?.72:.735+sign*reach);wrist.y=ground(wrist)+.070+lift;
  const pole=p.pos.clone().addScaledVector(right,s*.40+(lateral?lateral*reach*.70:0)).addScaledVector(fw,lateral?.55:.57);pole.y=ground(pole)+.053;
  if(lateral||(rifle&&!idle)){
   const leg=s<0?'Left':'Right',bone=n=>ch.inner.getObjectByName(leg+n),thigh=bone('UpLeg'),knee=bone('Leg'),ankle=bone('Foot');
   if(thigh&&knee&&ankle){
    st.backup.push({b:thigh,q:thigh.quaternion.clone()},{b:knee,q:knee.quaternion.clone()});
    const foot=p.pos.clone().addScaledVector(right,s*.21+lateral*reach*.85).addScaledVector(fw,-.52-(s===lateral?.025:.085)+(lateral?0:sign*reach));foot.y=ground(foot)+.066+lift*.55;
    const bend=p.pos.clone().addScaledVector(right,s*.44+lateral*.045).addScaledVector(fw,-.33);bend.y=ground(bend)+.037;
    foot.lerp(ankle.getWorldPosition(new T.Vector3()),1-st.blend*.85);
    bend.lerp(knee.getWorldPosition(new T.Vector3()),1-st.blend*.88);
    aimTwoBone({arm:thigh,elbow:knee,hand:ankle},foot,bend);
   }
  }
  const carries=i===1&&loadout;
  const holdsForegrip=i===0&&loadout==='rifle';
  if(carries){wrist.copy(rightWrist);pole.copy(p.pos).addScaledVector(right,rifle?.31:.34).addScaledVector(fw,rifle?.53:.63);pole.y=ground(pole)+(rifle?.040:.052);}
  if(holdsForegrip){
   // Keep the supporting palm with the modeled handguard rather than dragging it through the floor.
   const current=st.arms[1].hand.getWorldPosition(new T.Vector3());
   wrist.copy(current).addScaledVector(right,-.17*Math.cos(carryAngle)-.312*Math.sin(carryAngle)).addScaledVector(fw,.312*Math.cos(carryAngle)-.17*Math.sin(carryAngle));wrist.y+=.018;
   pole.copy(p.pos).addScaledVector(right,-.33).addScaledVector(fw,.71);pole.y=ground(pole)+.052;
  }
  for(const b of [a.arm,a.elbow,a.hand])st.backup.push({b,q:b.quaternion.clone()});
  const strength=rifle||idle&&plane?1:loadout?Math.max(.66,st.blend):.86*st.blend;
  wrist.lerp(a.hand.getWorldPosition(new T.Vector3()),1-strength);
  pole.lerp(a.elbow.getWorldPosition(new T.Vector3()),1-strength);
  aimTwoBone(a,wrist,pole);
  if(carries)worldHand(a.hand,picturedQ,rifle||idle&&plane?1:Math.max(.80,st.blend));

 }
}
