import { Vector3 } from 'three';
const point=new Vector3(),direction=new Vector3(),clip=new Vector3();
export function bodyPoint(f,out){return out.set(f.pos.x,f.pos.y+f.height*.58,f.pos.z);}
export function trackBody(lock,player,enemies,camera,cast,wide=false) {
  const cone=wide?.115:.078,release=wide?.61:.48;
  camera.updateMatrixWorld();
  const visible=(f,limit)=>{
    if(!f||!f.alive||f.downed||f.team===player.team)return false;
    bodyPoint(f,point);direction.copy(point).sub(camera.position);const d=direction.length();
    if(d<1||d>150)return false;
    clip.copy(point).project(camera);
    if(clip.z<0||clip.z>1||Math.hypot(clip.x,clip.y)>limit)return false;
    return !cast(camera.position,direction.multiplyScalar(1/d),Math.max(0,d-.4));
  };
  if(visible(lock,release))return lock;
  let best=null,bestScore=cone;
  for(const f of enemies){
    if(!f.alive||f.team===player.team||f.downed)continue;
    bodyPoint(f,point).project(camera);const score=Math.hypot(point.x,point.y);
    if(score<bestScore&&visible(f,cone)){best=f;bestScore=score;}
  }
  return best;
}
