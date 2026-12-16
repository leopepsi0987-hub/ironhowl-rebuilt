// Offline queue and deployment state. The queue count is simulated; in online
// play this presentation must consume authoritative match/roster snapshots.
import * as THREE from 'three';
import { Mover, makeCharacter, playAnim } from './actors.js';
import { flattenVerdantProp } from './verdant-light.js';
import { LITE, liteConvert } from './br2-lite.js';
import { groundAt, rayHit, world } from './world.js';

const v = (x,y,z) => new THREE.Vector3(x,y,z);
const center = v(17,1,5);
export const WAIT_MIN = 15, WAIT_SOFT_MAX = 50, GLIDE_MAX = 20;
export function queueStatus(seconds, ready, solo = false) {
  if (solo) return `${ready?'READY':'LOADING'} · SOLO TEST`;
  const n = ready && seconds >= WAIT_MIN ? 30 : seconds < 14 ? Math.min(27,1+Math.floor(seconds*2)) : 27+(Math.floor(seconds*1.5)%2);
  return `${n}/30 · OFFLINE TEST`;
}
export function makeQueueAvatar(op) {
  const spawn = center.clone();spawn.y=groundAt(spawn.x,spawn.z,5,10) ?? 1;
  const char=makeCharacter(op);world.scene.add(char.group);
  const m=new Mover(spawn);m.grounded=true;return {char,m,spawn,yaw:.73,pitch:0};
}
export function tickQueue(q, dt, input, look, camera) {
  q.yaw-=look[0];q.pitch=THREE.MathUtils.clamp(q.pitch-look[1],-.95,.75);
  const sx=Math.sin(q.yaw),cz=Math.cos(q.yaw);
  q.m.update(dt,input.move.x*cz-input.move.y*sx,-input.move.x*sx-input.move.y*cz,false,false,input.jumpPressed,.8);
  input.jumpPressed=false;
  const p=q.m.pos;
  if(p.y<q.spawn.y-4||p.x<-1||p.x>29||Math.abs(p.z)>9){p.copy(q.spawn);q.m.vel.set(0,0,0);}
  q.char.group.position.copy(p);q.char.group.rotation.y=q.yaw+Math.PI;
  playAnim(q.char,!q.m.grounded?'jump_unarmed':Math.hypot(q.m.vel.x,q.m.vel.z)>0.6?'walk_unarmed':'breathing_idle');q.char.mixer.update(dt);
  const eye=p.clone().add(v(0,1.35,0));
  camera.rotation.set(q.pitch,q.yaw,0,'YXZ');
  const off=v(.45,.2,2.2).applyQuaternion(camera.quaternion);
  const max=off.length();off.normalize();const hit=rayHit(eye,off,max);camera.position.copy(eye).addScaledVector(off,hit?Math.max(.42,hit.distance-.18):max);
}
export function makeDrop(player, planeSource) {
  const route=player.pos.clone();
  const plane=planeSource.clone(true);flattenVerdantProp(plane);if(LITE)liteConvert(plane);plane.position.set(route.x,156,route.z-220);world.scene.add(plane);
  const gear=[];player.char.group.traverse(o=>{if(o.userData.handWeapon&&o.visible){gear.push(o);o.visible=false;}});
  return {route,plane,gear,propellers:plane.children.flatMap(n=>n.children).filter(n=>n.name.includes('propeller')),planeT:0,airT:0,phase:'plane',yaw:0,pitch:0};
}
export function tickDrop(drop,p,dt,input,look,camera) {
  const {route,plane}=drop;
  drop.yaw-=look[0];drop.pitch=THREE.MathUtils.clamp(drop.pitch-look[1],-1.1,.8);
  drop.planeT+=dt;plane.position.z=route.z-220+drop.planeT*35;
  for(const n of drop.propellers)n.rotateZ(dt*27);
  if(drop.phase==='plane') {
    camera.position.copy(plane.position).add(v(23,13,-32));camera.lookAt(plane.position.clone().add(v(0,2,0)));
    if(input.jumpPressed||drop.planeT>=12){drop.phase='glide';const a=world.cfg.arena;p.pos.set(plane.position.x,plane.position.y-7,THREE.MathUtils.clamp(plane.position.z-12,a.z0+1,a.z1-1));}
    input.jumpPressed=false;return false;
  }
  drop.airT+=dt;
  const x=drop.phase==='glide'?input.move.x:0,z=drop.phase==='glide'?input.move.y:0;
  const sy=Math.sin(drop.yaw),cy=Math.cos(drop.yaw);
  const arena=world.cfg.arena;
  p.pos.x=THREE.MathUtils.clamp(p.pos.x+(x*cy-z*sy)*18*dt,arena.x0+1,arena.x1-1);
  p.pos.z=THREE.MathUtils.clamp(p.pos.z+(-x*sy-z*cy)*18*dt,arena.z0+1,arena.z1-1);
  let ground=groundAt(p.pos.x,p.pos.z,p.pos.y+2,240);
  if(drop.phase==='glide'&&(drop.airT>=GLIDE_MAX||(ground!==null&&p.pos.y-ground<27)))drop.phase='descent';
  p.pos.y-=(drop.phase==='glide'?6.5:14)*dt;
  if(ground===null&&p.pos.y<5){p.pos.copy(route).y+=.2;ground=route.y;}
  p.char.group.visible=true;p.char.group.position.copy(p.pos);p.char.group.rotation.y=drop.yaw+Math.PI;
  playAnim(p.char,'freefall',.12);p.char.mixer.update(dt);
  camera.rotation.set(drop.pitch,drop.yaw,0,'YXZ');camera.position.copy(p.pos).add(v(.55,1.5,3.6).applyQuaternion(camera.quaternion));
  if(ground!==null&&p.pos.y<=ground+.45){
    p.pos.y=ground;p.mover.pos.copy(p.pos);p.mover.lastSafe.copy(p.pos);p.mover.vel.set(0,0,0);p.mover.grounded=true;p.yaw=drop.yaw;p.pitch=0;
    for(const o of drop.gear)o.visible=true;
    p._landT=.52;playAnim(p.char,'hard_landing',.08,true);plane.removeFromParent();return true;
  }
  return false;
}
