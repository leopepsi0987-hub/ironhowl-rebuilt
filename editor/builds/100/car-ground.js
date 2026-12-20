// Steering support is more forgiving than spawn support. A single tyre can
// momentarily roll over a stone or shallow curb without rejecting the frame.
const offsets=[[-.74,-1.5],[.74,-1.5],[-.74,1.5],[.74,1.5]];
export const CAR_BUMP=.32;
export function rollingFooting(groundAt,x,z,currentY,yaw){
  const s=Math.sin(yaw),c=Math.cos(yaw), h=[];
  const check=(x,z)=>groundAt(x,z,currentY+1.25,2.45);
  const center=check(x,z);
  if(center===null||center-currentY>.61||currentY-center>.61)return null;
  for(const [u,v] of offsets){
    const px=x+c*u+s*v,pz=z-s*u+c*v;
    let y=check(px,pz);
    // Narrow seams can miss a ray exactly at the tyre center. Bridge only
    // when BOTH adjacent samples are valid and agree; one edge is not enough.
    if(y===null||center-y>.56){
      const a=check(px+s*.095,pz+c*.095),b=check(px-s*.095,pz-c*.095);
      if(a!==null&&b!==null&&Math.abs(a-b)<.10&&Math.abs((a+b)/2-center)<.50)y=(a+b)/2;
    }
    if(y===null||Math.abs(y-center)>.64)return null;
    h.push(y);
  }
  if(Math.max(...h)-Math.min(...h)>.78)return null;
  const [a,b,d,e]=h;
  const front=(a+b)/2,back=(d+e)/2,left=(a+d)/2,right=(b+e)/2;
  if(Math.abs(front-back)>.66||Math.abs(right-left)>.48)return null;
  return {y:Math.max(center-.05,(front+back)/2)+.035,base:center,pitch:Math.atan2(front-back,3),roll:Math.atan2(right-left,1.48)};
}

// Stays a separate policy from steering support: even when wheel height is
// accepted, a wall is solid. Probe the bumper across the car's width, then
// the swept outside corners as the car turns.
export function carSweepClear(rayHit,groundAt,{x,y,z,nx,nz,yaw,nextYaw,travel}){
  const face=Math.sign(travel)||1;
  const f=[-Math.sin(nextYaw)*face,-Math.cos(nextYaw)*face],side=[f[1],-f[0]];
  const len=Math.abs(travel);
  const surfaceGap=(x,z)=>groundAt(x,z,y+1.25,2.45);
  const blocks=(ox,oz,dx,dz,distance,fillGap=false)=>{
    if(distance<.001)return false;
    if(rayHit(ox,y+.48,oz,dx,dz,distance))return true;
    const low=rayHit(ox,y+.16,oz,dx,dz,distance);
    // The bumper must also catch a raised rail between the low and high
    // probes, particularly when the truck is pointing uphill.
    if(!low)return fillGap&&!!rayHit(ox,y+.32,oz,dx,dz,distance);
    const bottom=rayHit(ox,y+.018,oz,dx,dz,distance);
    if(!bottom||Math.hypot(bottom.x-low.x,bottom.z-low.z)>.18)return true;
    const top=surfaceGap(low.x+dx*.04,low.z+dz*.04);
    // A missing or ground-level hit does not mean the obstacle was short:
    // a low rail may be suspended with clear ground beneath it.
    return top===null||top-(y-.035)>CAR_BUMP||top-y<.08;
  };
  for(const width of [-.82,0,.82]){
    const nose=1.95;
    if(blocks(x+f[0]*nose+side[0]*width,z+f[1]*nose+side[1]*width,f[0],f[1],len+.22,true))return false;
  }
  const prevS=Math.sin(yaw),prevC=Math.cos(yaw),nextS=Math.sin(nextYaw),nextC=Math.cos(nextYaw);
  for(const sideSign of [-1,1])for(const frontSign of [-1,1]){
    const u=sideSign*.82,v=frontSign*1.95;
    const ax=x+prevC*u+prevS*v,az=z-prevS*u+prevC*v;
    const bx=nx+nextC*u+nextS*v,bz=nz-nextS*u+nextC*v;
    const dx=bx-ax,dz=bz-az,dist=Math.hypot(dx,dz);
    if(dist>.001&&blocks(ax,az,dx/dist,dz/dist,dist+.08))return false;
  }
  return true;
}
