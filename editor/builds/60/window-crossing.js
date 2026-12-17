import {Vector3} from 'three';
// Apertures measured against each exact asset, never a blanket wall bypass.
// Rows: [normal axis, wall plane, center on other axis, lower edge, upper edge].
const prototypes = Object.freeze({
  'Breakwater-Cottage': [['x',-5.35,-.578,.95,2.275],['x',1.75,1.822,1,2.2],['z',-3,-.293,1.075,2.3],['z',-3,3.607,.925,2.175],['z',3,-3.493,.975,2.275]],
  'Beacon-House': [['x',2.825,-1.487,1.175,2.225],['z',-3.71,1.332,1.025,2.225],['z',3.71,1.332,1.075,2.3]],
  'Saltcourt-House': [['z',2.15,-3.58,1.05,2.25],['z',2.15,3.12,1.05,2.25]],
});
export function collectWindows(list, structure, matrix) {
  for (const [axis,wall,span,low,top] of prototypes[structure] || []) {
    const center=(axis==='x'?new Vector3(wall,low,span):new Vector3(span,low,wall)).applyMatrix4(matrix);
    const normal=(axis==='x'?new Vector3(1,0,0):new Vector3(0,0,1)).transformDirection(matrix);
    const tangent=new Vector3(normal.z,0,-normal.x);
    list.push({center,normal,tangent,opening:top-low});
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
  const pts=[pos.clone(),a,b,end];
  if(!pts.slice(1).every((next,i)=>capsuleSweep(pts[i],next,tangent,rayHit)))return null;
  return {pts,tangent,travel,yaw:Math.atan2(-travel.x,-travel.z),elapsed:0};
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
  const [i,u]=t<.35?[0,t/.35]:t<.65?[1,(t-.35)/.30]:[2,Math.min(1,(t-.65)/.35)];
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
  return ease(.16,.37)*(1-ease(.64,.91));
}
