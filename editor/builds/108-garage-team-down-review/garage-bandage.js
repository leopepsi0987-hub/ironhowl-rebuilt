// Private animation audition. Only the avatar's arms and two props are touched.
import * as T from 'three';
const states=new WeakMap();
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const get=(n)=>n.getWorldPosition(V());
const weight=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const axes={ y:V(0,1,0) };
let rollGeo,cuffGeo,cloth,cuffCloth;
function init(ch){
 const rig={};for(const s of ['Left','Right']){
  const find=n=>ch.inner.getObjectByName(s+n);
  const arm=find('Arm'),elbow=find('ForeArm'),hand=find('Hand'),middle=find('HandMiddle1'),index=find('HandIndex1'),pinky=find('HandPinky1');
  if(!arm||!elbow||!hand||!middle||!index||!pinky)return null;
  rig[s]={arm,elbow,hand,middle,index,pinky};
 }
 if(!rollGeo){
  // Open center and layered edges, like a small spool of gauze rather than a solid white block.
  const profile=[[.012,-.026],[.023,-.026],[.026,-.025],[.030,-.022],[.030,.023],[.027,.026],[.021,.026],[.012,.025],[.012,-.026]];
  rollGeo=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),20);
  const facing=new T.Vector3();const pts=Float32Array.from(rollGeo.attributes.position.array);const colors=new Float32Array(pts.length);
  for(let i=0;i<pts.length;i+=3){facing.fromArray(pts,i);const r=Math.hypot(facing.x,facing.z);const k=(r<.015?.56:1)*(1-(Math.abs(Math.sin(r*2780))**12)*.15);colors[i]=k*.67;colors[i+1]=k*.53;colors[i+2]=k*.39;}
  rollGeo.setAttribute('color',new T.BufferAttribute(colors,3));
  const cuffShape=[[.038,-.040],[.041,-.044],[.042,-.028],[.039,-.026],[.041,-.020],[.041,-.004],[.038,-.002],[.042,.004],[.041,.021],[.038,.023],[.040,.029],[.040,.039],[.036,.042]];
  cuffGeo=new T.LatheGeometry(cuffShape.map(([x,y])=>new T.Vector2(x,y)),18);
  cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
  cuffCloth=new T.MeshStandardMaterial({color:0xb9a07e,roughness:.94,side:T.DoubleSide});
 }
 const roll=new T.Mesh(rollGeo,cloth),cuff=new T.Mesh(cuffGeo,cuffCloth);roll.userData.healProp='roll';cuff.userData.healProp='wrap';
 roll.visible=cuff.visible=false;
 // The audition props are in world-sized actor coordinates rather than rig units.
 ch.group.add(roll,cuff);
 const st={rig,roll,cuff,base:[],active:false};states.set(ch,st);return st;
}
export function resetLowHeal(ch){
 const st=states.get(ch);if(!st?.active)return;
 for(const [bone,quat] of st.base)bone.quaternion.copy(quat);
 st.roll.visible=st.cuff.visible=false;st.base.length=0;st.active=false;
}
function aim(bone,tip,point,k){
 const d=get(tip).sub(get(bone)),v=point.clone().sub(get(bone));
 if(d.lengthSq()<1e-8||v.lengthSq()<1e-8)return;
 const q=bone.getWorldQuaternion(new T.Quaternion());
 const shift=new T.Quaternion().setFromUnitVectors(d.normalize(),v.normalize());
 bone.quaternion.slerp(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(shift).multiply(q),k);
 bone.updateWorldMatrix(false,true);
}
export function aimTwoBone(o,target,pole){
 const a=get(o.arm),el=get(o.elbow),hand=get(o.hand);
 const l1=el.distanceTo(a),l2=hand.distanceTo(el),dir=target.clone().sub(a);
 const d=T.MathUtils.clamp(dir.length(),Math.abs(l1-l2)+.002,l1+l2-.004);
 dir.normalize();const stretch=(l1*l1-l2*l2+d*d)/(2*d),bend=Math.sqrt(Math.max(0,l1*l1-stretch*stretch));
 const u=pole.clone().sub(a);u.addScaledVector(dir,-u.dot(dir)).normalize();
 aim(o.arm,o.elbow,a.clone().addScaledVector(dir,stretch).addScaledVector(u,bend),1);
 aim(o.elbow,o.hand,a.clone().addScaledVector(dir,d),1);
}
const propAt=(group,o,point,axis)=>{
 o.position.copy(group.worldToLocal(point));
 const inv=group.getWorldQuaternion(new T.Quaternion()).invert();
 o.quaternion.setFromUnitVectors(axes.y,axis.applyQuaternion(inv).normalize());
};
export function poseLowHeal(p,elapsed,duration,prone){
 const ch=p.char,st=states.get(ch)||init(ch);if(!st||duration<=0)return;
 const time=T.MathUtils.clamp(elapsed,0,duration),t=time/duration;
 const mix=weight(0,.18,t)*(1-weight(.82,1,t));if(mix<=.001)return;
 ch.group.updateMatrixWorld(true);st.active=true;
 const left=st.rig.Left,right=st.rig.Right;
 for(const o of [left,right])for(const b of [o.arm,o.elbow,o.hand])st.base.push([b,b.quaternion.clone()]);
 const fw=V(-Math.sin(p.yaw),0,-Math.cos(p.yaw)),side=V(Math.cos(p.yaw),0,-Math.sin(p.yaw));
 const point=(x,y,z)=>p.pos.clone().addScaledVector(side,x).addScaledVector(fw,z).add(V(0,y,0));
 const ls=prone?[-.075,.108,.96]:[-.075,.89,.418];
 const lp=prone?[-.20,.06,.83]:[-.34,.76,.30];
 aimTwoBone(left,get(left.hand).lerp(point(...ls),mix),get(left.elbow).lerp(point(...lp),mix));
 aim(left.hand,left.middle,get(left.hand).addScaledVector(fw,1).addScaledVector(side,.25),mix*.83);
 const elbow=get(left.elbow),wrist=get(left.hand),along=wrist.clone().sub(elbow).normalize();
 const wind=weight(.19,.79,t),phase=wind*Math.PI*4;
 const wrap=wrist.clone().lerp(elbow,.26+.24*wind);
 const touch=wrap.clone().addScaledVector(side,.058+.079*Math.cos(phase)).add(V(0,.070+.045*Math.sin(phase),0));
 // Lift the working hand on the take-out and put-away beats, wind twice in between.
 const away=1-weight(.12,.29,t)+weight(.76,.9,t);
 touch.addScaledVector(side,.17*away).add(V(0,.100*away,0));
 const rp=prone?[.50,.075,.66]:[.40,.77,.16];
 aimTwoBone(right,get(right.hand).lerp(touch,mix),get(right.elbow).lerp(point(...rp),mix));
 aim(right.hand,right.middle,wrap.clone().addScaledVector(fw,.055).add(V(0,.013,0)),mix*.87);
 const palm=get(right.middle).lerp(get(right.hand),.16),handAxis=get(right.index).sub(get(right.pinky));
 if(t>.10&&t<.91){propAt(ch.group,st.roll,palm.add(V(0,.020,0)),handAxis);st.roll.visible=true;}
 if(t>.44&&t<.98){propAt(ch.group,st.cuff,wrap,along);st.cuff.visible=true;}
}
