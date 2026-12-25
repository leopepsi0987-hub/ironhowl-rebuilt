import {Vector3,Quaternion} from 'three';
// Apertures measured against each exact asset, never a blanket wall bypass.
// Rows: [normal axis, wall plane, center on other axis, lower edge, upper edge].
const prototypes = Object.freeze({
  'Breakwater-Cottage': [['x',-5.35,-.578,.95,2.275],['x',1.75,1.822,1,2.2],['z',-3,-.293,1.075,2.3],['z',-3,3.607,.925,2.175],['z',3,-3.493,.975,2.275]],
  'Tidehouse': [['x',-4.8,-1.8,1.11,2.36],['x',-4.8,1.8,1.11,2.36],['x',4.8,-1.8,1.11,2.36],['x',4.8,1.8,1.11,2.36]],
  'Beacon-House': [['x',2.825,-1.487,1.175,2.225],['z',-3.71,1.332,1.025,2.225],['z',3.71,1.332,1.075,2.3]],
  'Saltcourt-House': [['z',2.15,-3.58,1.05,2.25],['z',2.15,3.12,1.05,2.25]],
  // KESTREL-ROWS-BEGIN
  'Blue-House': [["z",-4.0,-2.6,1.0,2.25],["z",-4.0,2.6,1.0,2.25],["z",4.0,-2.6,1.0,2.25],["z",4.0,2.6,1.0,2.25],["x",-4.5,0.0,1.0,2.25],["x",4.5,0.0,1.0,2.25],["z",-4.0,-2.6,4.25,5.5],["z",-4.0,2.6,4.25,5.5],["z",4.0,-2.6,4.25,5.5],["z",4.0,2.6,4.25,5.5],["x",-4.5,0.0,4.25,5.5],["x",4.5,0.0,4.25,5.5]],
  'L-House': [["z",-4.5,-3.2,1.0,2.25],["z",-4.5,3.2,1.0,2.25],["x",5.5,-1.0,1.0,2.25],["z",4.5,2.4,1.0,2.25],["z",1.5,-3.0,1.0,2.25],["x",-5.5,-1.5,1.0,2.25]],
  'Stilt-House': [["z",-3.0,1.8,2.3,3.55],["z",3.0,0.0,2.3,3.55],["x",-3.5,0.0,2.3,3.55]],
  'Courtyard-Villa': [["z",-5.0,-4.5,1.0,2.3],["z",-5.0,4.5,1.0,2.3],["z",5.0,-3.5,1.0,2.3],["z",5.0,0.0,1.0,2.3],["z",5.0,3.5,1.0,2.3],["x",-7.0,0.0,1.0,2.3],["x",7.0,0.0,1.0,2.3],["z",-5.0,-4.5,4.45,5.75],["z",-5.0,4.5,4.45,5.75],["z",5.0,-3.5,4.45,5.75],["z",5.0,0.0,4.45,5.75],["z",5.0,3.5,4.45,5.75],["x",-7.0,0.0,4.45,5.75],["x",7.0,0.0,4.45,5.75]],
  'Factory-Hall': [["z",-8.0,0.0,1.0,2.3],["z",8.0,0.0,1.0,2.3],["x",-13.0,-4.0,1.0,2.3],["x",13.0,4.0,1.0,2.3]],
  'Warehouse': [["z",6.0,-4.0,1.0,2.25],["z",6.0,4.0,1.0,2.25],["x",-9.0,0.0,1.0,2.25],["x",9.0,0.0,1.0,2.25]],
  'Shed': [["z",-2.5,1.4,1.0,2.25]],
  'Tower': [["x",-2.5,0.0,1.0,2.25],["x",2.5,0.0,1.0,2.25],["x",-2.5,0.0,4.5,5.75],["x",2.5,0.0,4.5,5.75],["x",-2.5,0.0,8.0,9.25],["x",2.5,0.0,8.0,9.25]],
  'Townhouse': [["z",-4.2,-3.4,1.0,2.25],["z",-4.2,2.6,1.0,2.25],["z",4.2,-2.6,1.0,2.25],["z",4.2,2.6,1.0,2.25],["x",-5.5,0.0,1.0,2.25],["x",5.5,0.0,1.0,2.25],["z",-4.2,-3.4,4.25,5.5],["z",-4.2,-0.2,4.25,5.5],["z",-4.2,2.6,4.25,5.5],["z",4.2,-2.6,4.25,5.5],["z",4.2,2.6,4.25,5.5],["x",-5.5,0.0,4.25,5.5],["x",5.5,0.0,4.25,5.5]],
  'Corner-Shop': [["z",-4.6,-2.3,1.0,2.25],["z",-4.6,3.6,1.0,2.25],["z",4.6,-2.0,1.0,2.25],["x",-6.5,0.0,1.0,2.25],["x",6.5,0.0,1.0,2.25]],
  'Apartment-Block': [["z",-5.4,-11.2,1.0,2.25],["z",-5.4,-5.6,1.0,2.25],["z",-5.4,5.6,1.0,2.25],["z",-5.4,11.2,1.0,2.25],["z",5.4,-9.6,1.0,2.25],["z",5.4,-3.2,1.0,2.25],["z",5.4,9.6,1.0,2.25],["x",-13.5,-2.4,1.0,2.25],["x",-13.5,2.4,1.0,2.25],["x",13.5,-2.4,1.0,2.25],["x",13.5,2.4,1.0,2.25],["z",-5.4,-11.2,4.2,5.45],["z",-5.4,-5.6,4.2,5.45],["z",-5.4,0.0,4.2,5.45],["z",-5.4,5.6,4.2,5.45],["z",-5.4,11.2,4.2,5.45],["z",5.4,-9.6,4.2,5.45],["z",5.4,-3.2,4.2,5.45],["z",5.4,3.2,4.2,5.45],["z",5.4,9.6,4.2,5.45],["x",-13.5,-2.4,4.2,5.45],["x",-13.5,2.4,4.2,5.45],["x",13.5,-2.4,4.2,5.45],["x",13.5,2.4,4.2,5.45],["z",-5.4,-11.2,7.4,8.65],["z",-5.4,-5.6,7.4,8.65],["z",-5.4,0.0,7.4,8.65],["z",-5.4,5.6,7.4,8.65],["z",-5.4,11.2,7.4,8.65],["z",5.4,-9.6,7.4,8.65],["z",5.4,-3.2,7.4,8.65],["z",5.4,3.2,7.4,8.65],["z",5.4,9.6,7.4,8.65],["x",-13.5,-2.4,7.4,8.65],["x",-13.5,2.4,7.4,8.65],["x",13.5,-2.4,7.4,8.65],["x",13.5,2.4,7.4,8.65]],
  'Square-Hut': [["z",-2.4,0.95,1.0,2.25],["z",2.4,0.0,1.0,2.25]],
  'Two-Tone-Villa': [["z",-5.6,-4.5,1.0,2.25],["z",-5.6,4.5,1.0,2.25],["z",5.6,-4.0,1.0,2.25],["z",5.6,4.0,1.0,2.25],["x",-8.2,0.0,1.0,2.25],["x",8.2,0.0,1.0,2.25],["z",-5.6,-4.5,4.4,5.65],["z",-5.6,4.5,4.4,5.65],["z",5.6,-4.0,4.4,5.65],["z",5.6,4.0,4.4,5.65],["x",-8.2,0.0,4.4,5.65],["x",8.2,0.0,4.4,5.65]],
  'Tower-Block': [["z",-5.6,-3.2,1.0,2.25],["z",-5.6,3.2,1.0,2.25],["z",5.6,-3.2,1.0,2.25],["z",5.6,0.0,1.0,2.25],["z",5.6,3.2,1.0,2.25],["x",-5.6,0.0,1.0,2.25],["x",5.6,0.0,1.0,2.25],["z",-5.6,-3.2,4.2,5.45],["z",-5.6,0.0,4.2,5.45],["z",-5.6,3.2,4.2,5.45],["z",5.6,-3.2,4.2,5.45],["z",5.6,0.0,4.2,5.45],["z",5.6,3.2,4.2,5.45],["x",-5.6,0.0,4.2,5.45],["x",5.6,0.0,4.2,5.45],["z",-5.6,-3.2,7.4,8.65],["z",-5.6,0.0,7.4,8.65],["z",-5.6,3.2,7.4,8.65],["z",5.6,-3.2,7.4,8.65],["z",5.6,0.0,7.4,8.65],["z",5.6,3.2,7.4,8.65],["x",-5.6,0.0,7.4,8.65],["x",5.6,0.0,7.4,8.65],["z",-5.6,-3.2,10.6,11.85],["z",-5.6,0.0,10.6,11.85],["z",-5.6,3.2,10.6,11.85],["z",5.6,-3.2,10.6,11.85],["z",5.6,0.0,10.6,11.85],["z",5.6,3.2,10.6,11.85],["x",-5.6,0.0,10.6,11.85],["x",5.6,0.0,10.6,11.85]],
  'Tin-Shed': [["z",-7.2,4.2,1.0,2.25],["z",7.2,-4.0,1.0,2.25],["z",7.2,3.6,1.0,2.25],["x",-10.5,-2.4,1.0,2.25],["x",-10.5,2.4,1.0,2.25],["x",10.5,0.0,1.0,2.25]],
  'Clock-Tower': [["z",3.1,0.0,1.0,2.25],["x",-3.1,0.0,1.0,2.25]],
  'Grand-Mansion': [["z",-6.0,-6.9,1.0,2.25],["z",-6.0,-3.5,1.0,2.25],["z",-6.0,3.9,1.0,2.25],["z",-6.0,7.3,1.0,2.25],["z",6.0,-5.5,1.0,2.25],["z",6.0,0.0,1.0,2.25],["z",6.0,5.5,1.0,2.25],["x",-10.0,-2.4,1.0,2.25],["x",-10.0,2.4,1.0,2.25],["x",10.0,-2.4,1.0,2.25],["x",10.0,2.4,1.0,2.25],["z",-6.0,-6.9,5.2,6.65],["z",-6.0,-3.5,5.2,6.65],["z",-6.0,3.5,5.2,6.65],["z",-6.0,6.9,5.2,6.65],["z",6.0,-5.5,5.2,6.65],["z",6.0,0.0,5.2,6.65],["z",6.0,5.5,5.2,6.65],["x",-10.0,-2.4,5.2,6.65],["x",-10.0,2.4,5.2,6.65],["x",10.0,-2.4,5.2,6.65],["x",10.0,2.4,5.2,6.65],["z",-6.0,-5.8,9.2,10.65],["z",-6.0,0.0,9.2,10.65],["z",-6.0,5.8,9.2,10.65],["z",6.0,-5.5,9.2,10.65],["z",6.0,0.0,9.2,10.65],["z",6.0,5.5,9.2,10.65],["x",-10.0,0.0,9.2,10.65],["x",10.0,0.0,9.2,10.65],["z",-4.5,-16.45,1.0,2.25],["z",-4.5,-12.05,1.0,2.25],["z",4.5,-14.25,1.0,2.25],["x",-18.5,0.0,1.0,2.25],["z",-4.5,-16.45,5.15,6.6],["z",-4.5,-12.05,5.15,6.6],["z",4.5,-14.25,5.15,6.6],["x",-18.5,0.0,5.15,6.6],["z",-4.5,12.05,1.0,2.25],["z",-4.5,16.45,1.0,2.25],["z",4.5,14.25,1.0,2.25],["x",18.5,0.0,1.0,2.25],["z",-4.5,12.05,5.15,6.6],["z",-4.5,16.45,5.15,6.6],["z",4.5,14.25,5.15,6.6],["x",18.5,0.0,5.15,6.6],["z",-3.0,0.0,12.4,13.65],["z",3.0,0.0,12.4,13.65],["x",-3.0,0.0,12.4,13.65],["x",3.0,0.0,12.4,13.65]],
  // KESTREL-ROWS-END
});
export function collectWindows(list, structure, matrix) {
  for (const [axis,wall,span,low,top] of prototypes[structure] || []) {
    const center=(axis==='x'?new Vector3(wall,low,span):new Vector3(span,low,wall)).applyMatrix4(matrix);
    const normal=(axis==='x'?new Vector3(1,0,0):new Vector3(0,0,1)).transformDirection(matrix);
    const tangent=new Vector3(normal.z,0,-normal.x);
    list.push({center,normal,tangent,structure,opening:top-low});
  }
}
function capsuleSweep(from,to,lateral,rayHit) {
  const direction=to.clone().sub(from),len=direction.length();
  if(len<.00001)return true;
  direction.multiplyScalar(1/len);
  // A shortened body only for the authored gap; test at both shoulders and
  // three heights, against real collision and player-built walls.
  for(const w of [-.31,0,.31])for(const h of [.06,.48,.94]) {
    const src=from.clone().addScaledVector(lateral,w);src.y+=h;
    if(rayHit(src,direction,len+.01))return false;
  }
  return true;
}
function makePath(pos,portal,travel,groundAt,rayHit) {
  const {center,tangent,opening}=portal;
  const crossY=center.y+.07;
  if(opening<1.02||crossY-pos.y<.36||crossY-pos.y>1.48)return null;
  const a=center.clone().addScaledVector(travel,-.61);a.y=crossY;
  const b=center.clone().addScaledVector(travel,.66);b.y=crossY;
  const end=center.clone().addScaledVector(travel,1.06);
  const landing=groundAt(end.x,end.z,crossY+.04,2.65);
  if(landing===null||crossY-landing<.29||crossY-landing>2.55)return null;
  end.y=landing;
  const brace=center.clone().addScaledVector(travel,-.49);brace.y=pos.y;
  const pts=[pos.clone(),brace,a,b,end];
  if(!pts.slice(1).every((next,i)=>capsuleSweep(pts[i],next,tangent,rayHit)))return null;
  // Plant the palm on the measured ledge, not on the estimated window height.
  const handed=new Vector3(travel.z,0,-travel.x);
  const ledge=center.clone().addScaledVector(handed,.21);
  let palm=null;
  for(const offset of [-.18,-.12,-.06,0,.06,.12]){
    const sample=ledge.clone().addScaledVector(travel,offset);
    const y=groundAt(sample.x,sample.z,center.y+.31,.50);
    if(y===null||Math.abs(y-center.y)>.19)continue;
    sample.y=y+.035;palm=sample;break;
  }
  if(!palm)return null;
  return {pts,tangent,travel,palm,yaw:Math.atan2(-travel.x,-travel.z),elapsed:0};
}
export function findWindowCrossing(windows,pos,wx,wz,groundAt,rayHit) {
  const mag=Math.hypot(wx,wz);if(mag<.44)return null;
  for(const portal of windows||[]) {
    const dx=pos.x-portal.center.x,dz=pos.z-portal.center.z;
    const n=dx*portal.normal.x+dz*portal.normal.z;
    if(Math.abs(n)<.43||Math.abs(n)>1.2||Math.abs(dx*portal.tangent.x+dz*portal.tangent.z)>.26)continue;
    const travel=portal.normal.clone().multiplyScalar(n<0?1:-1);
    if((travel.x*wx+travel.z*wz)/mag<.75)continue;
    const crossing=makePath(pos,portal,travel,groundAt,rayHit);if(crossing)return crossing;
  }
  return null;
}
export function stepWindowCrossing(state,mover,dt,rayHit) {
  state.elapsed+=dt;
  const t=state.elapsed/.72;
  const [i,u]=t<.15?[0,t/.15]:t<.22?[1,0]:t<.42?[1,(t-.22)/.20]:t<.68?[2,(t-.42)/.26]:[3,Math.min(1,(t-.68)/.32)];
  const next=state.pts[i].clone().lerp(state.pts[i+1],u);
  if(!capsuleSweep(mover.pos,next,state.tangent,rayHit))return false;
  mover.pos.copy(next);
  mover.vel.set(0,0,0);mover.crouched=true;mover.prone=false;
  mover.jumpBuf=0;mover.coyote=0;mover.grounded=t>=1;
  if(t>=1)mover.lastSafe.copy(next);
  return t<1;
}

export function windowLean(state) {
  const t=state.elapsed/.72;
  const ease=(a,b)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x);};
  return (.30*ease(.02,.15)+.70*ease(.21,.42))*(1-ease(.68,.94));
}


const pointA=new Vector3(), pointB=new Vector3(), pointC=new Vector3(), baseline=new Vector3();
const axis=new Vector3(), aVector=new Vector3(), bVector=new Vector3(), bend=new Vector3(), dVector=new Vector3();
const goal=new Vector3(), elbowGoal=new Vector3(), pole=new Vector3();
const delta=new Quaternion(), oldWorld=new Quaternion(), parentWorld=new Quaternion(), staged=new Quaternion();
const contactBones=new WeakMap();
function pointBone(bone,from,to){
  if(from.lengthSq()<1e-7||to.lengthSq()<1e-7)return;
  delta.setFromUnitVectors(from.normalize(),to.normalize());
  bone.getWorldQuaternion(oldWorld);bone.parent.getWorldQuaternion(parentWorld);
  bone.quaternion.copy(staged.copy(parentWorld).invert().multiply(delta).multiply(oldWorld));
  bone.updateWorldMatrix(false,true);
}
const ease=(a,b,t)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x);};
export function plantWindowHand(character,state) {
  if(!state.palm)return;
  const t=state.elapsed/.72;
  const weight=ease(.06,.15,t)*(1-ease(.22,.31,t));
  if(weight<=.001)return;
  let rig=contactBones.get(character.inner);
  if(!rig){
    rig=['LeftArm','LeftForeArm','LeftHand','LeftHandMiddle1'].map(n=>character.inner.getObjectByName(n));
    if(rig.some(n=>!n))return;
    contactBones.set(character.inner,rig);
  }
  const [upper,lower,hand,knuckle]=rig;
  upper.getWorldPosition(pointA);lower.getWorldPosition(pointB);hand.getWorldPosition(pointC);
  const lenA=pointA.distanceTo(pointB),lenB=pointB.distanceTo(pointC);
  const palmLength=knuckle.getWorldPosition(baseline).distanceTo(pointC);
  if(lenA<.05||lenB<.05||palmLength<.01)return;
  // Wrist sits a little behind the palm, on the approach side of the sill.
  goal.copy(state.palm).addScaledVector(state.travel,-palmLength*.92);goal.y+=.014;
  const reach=goal.distanceTo(pointA);
  const influence=weight*(1-ease(lenA+lenB-.015,lenA+lenB+.17,reach));
  if(influence<=.001)return;
  goal.lerp(pointC,1-influence);
  const d=axis.copy(goal).sub(pointA).length();if(d<.015)return;
  axis.multiplyScalar(1/d);
  const span=Math.max(Math.abs(lenA-lenB)+.006,Math.min(lenA+lenB-.004,d));
  const projection=(lenA*lenA-lenB*lenB+span*span)/(2*span);
  bend.copy(pointB).sub(pointA);bend.addScaledVector(axis,-axis.dot(bend));
  if(bend.lengthSq()<.0001){pole.set(-state.travel.z,0,state.travel.x);bend.copy(pole).addScaledVector(axis,-axis.dot(pole));}
  bend.normalize();
  elbowGoal.copy(pointA).addScaledVector(axis,projection).addScaledVector(bend,Math.sqrt(Math.max(0,lenA*lenA-projection*projection)));
  pointBone(upper,aVector.copy(pointB).sub(pointA),bVector.copy(elbowGoal).sub(pointA));
  lower.getWorldPosition(pointB);hand.getWorldPosition(pointC);
  goal.copy(pointA).addScaledVector(axis,span);
  pointBone(lower,aVector.copy(pointC).sub(pointB),bVector.copy(goal).sub(pointB));
  hand.getWorldPosition(pointC);knuckle.getWorldPosition(baseline);
  aVector.copy(baseline).sub(pointC);
  dVector.copy(state.palm).sub(pointC).normalize().multiplyScalar(palmLength);
  bVector.copy(aVector).lerp(dVector,influence);
  pointBone(hand,aVector,bVector);
}
