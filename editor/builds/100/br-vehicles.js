import * as THREE from 'three';
import { groundAt, rayHit, rayHitBlocking, world } from './world.js';
import { rollingFooting, carSweepClear } from './car-ground.js';
const dir=new THREE.Vector3(), side=new THREE.Vector3(), rear=new THREE.Vector3();
const box=new THREE.Box3(), size=new THREE.Vector3();
const tidyMaterial=new WeakMap();
function repairCar(model,key){
  const wheels=[],steering=[];
  const localWorldAxis=(n,axis)=>axis.clone().applyQuaternion(n.getWorldQuaternion(new THREE.Quaternion()).invert());
  if(key==='car_gtr'){
    // Recovered damage-rig variants are exported detached and enlarged.
    const detached=[];model.traverse(o=>{if(/^detach_bumper_[BF]_25$|^lights_position_front_and_back_glows/i.test(o.name))detached.push(o);});
    for(const o of detached)o.removeFromParent();
    for(const side of ['FL','FR','BL','BR']){
      const wheel=model.getObjectByName(`bone_wheel_${side}_rotation`);
      const yaw=model.getObjectByName(`bone_wheel_${side}_steer`);
      if(wheel)wheels.push({node:wheel,axis:localWorldAxis(wheel,new THREE.Vector3(1,0,0))});
      if(side[0]==='F'&&yaw)steering.push({node:yaw,rest:yaw.quaternion.clone(),axis:localWorldAxis(yaw,new THREE.Vector3(0,1,0))});
    }
  }
  // GLTF clones may not have current ancestor world matrices. Measure the axle after propagating them.
  if(key==='car_truck70')model.updateWorldMatrix(true,true);
  if(key==='car_truck70')for(const suffix of ['002','003']){
    const pair=[];model.traverse(o=>{if(new RegExp('^(fronttire|frontring)_low'+suffix+'$','i').test(o.name))pair.push(o);});
    if(pair.length!==2)continue;
    const parent=pair[0].parent;const pivot=new THREE.Group();parent.add(pivot);
    box.setFromObject(pair[0]);box.getCenter(size);pivot.position.copy(parent.worldToLocal(size));pivot.updateWorldMatrix(true,false);
    for(const node of pair)pivot.attach(node);
    wheels.push({node:pivot,axis:localWorldAxis(pivot,new THREE.Vector3(0,0,1))});
  }
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const glass=/glass_windows|windowback|passwindows|frontrigthw|backdoorwin|frontwindow/i.test(mesh.name+' '+mesh.parent?.name);
    if(glass){mesh.material=new THREE.MeshBasicMaterial({color:0x263542,side:THREE.DoubleSide});return;}
    const solid=src=>{
      if(!src||(!src.transparent&&!src.transmission))return src;
      if(!tidyMaterial.has(src)){
        const m=src.clone();m.transparent=false;m.opacity=1;m.depthWrite=true;
        if(m.transmission)m.transmission=0;
        tidyMaterial.set(src,m);
      }
      return tidyMaterial.get(src);
    };
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(solid):solid(mesh.material);
  });
  return {wheels,steering};
}
export function makeCar(source,p,yaw=0,key='') {
  const model=source.clone(true),mesh=new THREE.Group();
  const rig=repairCar(model,key);
  if(key==='car_gtr')model.rotation.y+=Math.PI; // modeled facing +Z, driving uses -Z
  if(key==='car_truck70')model.rotation.y-=Math.PI*.5; // modeled facing -X
  box.setFromObject(model);box.getSize(size);
  const scale=4.4/Math.max(size.x,size.z,.01);model.scale.multiplyScalar(scale);
  box.setFromObject(model);model.position.y-=box.min.y;mesh.add(model);mesh.position.copy(p);mesh.rotation.y=yaw;
  world.scene.add(mesh);return {mesh,model,yaw,speed:0,key,...rig};
}
export function carFooting(x,z,y,yaw){
  const s=Math.sin(yaw),c=Math.cos(yaw), ys=[];
  for(const [u,v] of [[-.74,-1.5],[.74,-1.5],[-.74,1.5],[.74,1.5]]){
    const h=groundAt(x+c*u+s*v,z-s*u+c*v,y+1.4,3.3);if(h===null)return null;ys.push(h);
  }
  const front=(ys[0]+ys[1])/2,rear=(ys[2]+ys[3])/2,left=(ys[0]+ys[2])/2,right=(ys[1]+ys[3])/2;
  if(Math.max(...ys)-Math.min(...ys)>.50||Math.abs(ys[0]+ys[3]-ys[1]-ys[2])>.28)return null;
  return {y:(front+rear)/2+.035,pitch:Math.atan2(front-rear,3),roll:Math.atan2(right-left,1.48)};
}
export function setCarFooting(car,foot){
  car.mesh.position.y=foot.y;car.mesh.rotation.set(foot.pitch,car.yaw,foot.roll,'YXZ');
}
function stepLegacyCar(car,dt,steer,throttle) {
  car.speed=THREE.MathUtils.damp(car.speed,throttle*(throttle<0?7:19),3.5,dt);
  car.yaw-=steer*dt*1.7*Math.min(1,Math.abs(car.speed)/4)*Math.sign(car.speed);
  const p=car.mesh.position,travel=car.speed*dt;
  dir.set(-Math.sin(car.yaw),0,-Math.cos(car.yaw));
  side.set(dir.z,0,-dir.x);
  const next=rear.copy(p).addScaledVector(dir,travel);const ground=groundAt(next.x,next.z,p.y+3,8);
  if(travel<0)dir.negate();
  const foot=ground===null?null:carFooting(next.x,next.z,ground,car.yaw);
  let blocked=!foot||Math.abs(ground-p.y)>Math.max(.65,Math.abs(travel)*1.1);
  if(!blocked&&Math.abs(travel)>.001)for(const x of [-.67,0,.67]) {
    const from=p.clone().addScaledVector(side,x).addScaledVector(dir,1.25);from.y+=.85;
    if(rayHit(from,dir,Math.abs(travel)+.72)){blocked=true;break;}
  }
  if(blocked)car.speed=0;
  else {p.set(next.x,ground,next.z);setCarFooting(car,foot);}
  for(const {node,axis} of car.wheels)node.rotateOnAxis(axis,blocked?0:travel/.34);
  for(const {node,axis,rest} of car.steering)node.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(axis,-steer*.38));
  if(blocked)car.mesh.rotation.y=car.yaw;
}

const sweepOrigin=new THREE.Vector3(),sweepDirection=new THREE.Vector3();
const slopeNormal=new THREE.Vector3(), slopeMatrix=new THREE.Matrix3();
function blocker(hit){
  // An uphill apron can meet the low horizontal bumper ray before the
  // wheels reach the grade. Only disregard shallow faces of the actual land
  // mesh and only for those low probes. Rock, rail and wall meshes still hit.
  if(!hit.object.userData.br2Land||!hit.face)return true;
  slopeMatrix.getNormalMatrix(hit.object.matrixWorld);
  return slopeNormal.copy(hit.face.normal).applyNormalMatrix(slopeMatrix).y<.90;
}
let sweepBaseY=0;
const probe=(x,y,z,dx,dz,far)=>{
  const o=sweepOrigin.set(x,y,z),d=sweepDirection.set(dx,0,dz);
  const hit=y-sweepBaseY<.35?rayHitBlocking(o,d,far,blocker):rayHit(o,d,far);
  return hit?.point||null;
};
export function stepCar(car,dt,steer,throttle) {
  if(world.mapId!=='br2')return stepLegacyCar(car,dt,steer,throttle);
  for(const {node,axis,rest} of car.steering)node.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(axis,-steer*.38));
  car.speed=THREE.MathUtils.damp(car.speed,throttle*(throttle<0?7:19),3.5,dt);
  const yaw=car.yaw,nextYaw=yaw-steer*dt*1.7*Math.min(1,Math.abs(car.speed)/4)*Math.sign(car.speed);
  const p=car.mesh.position, travel=car.speed*dt;
  if(Math.abs(travel)<.001)return;
  const nx=p.x-Math.sin(nextYaw)*travel,nz=p.z-Math.cos(nextYaw)*travel;
  const foot=rollingFooting(groundAt,nx,nz,p.y,nextYaw);
  sweepBaseY=p.y;
  const blocked=!foot||!carSweepClear(probe,groundAt,{x:p.x,y:p.y,z:p.z,nx,nz,yaw,nextYaw,travel});
  if(blocked)car.speed=0;
  else {car.yaw=nextYaw;p.set(nx,foot.base,nz);setCarFooting(car,foot);}
  for(const {node,axis} of car.wheels)node.rotateOnAxis(axis,blocked?0:travel/.34);
}
