import * as THREE from 'three';
import { groundAt, rayHit, world } from './world.js';
const dir=new THREE.Vector3(), side=new THREE.Vector3(), rear=new THREE.Vector3();
const box=new THREE.Box3(), size=new THREE.Vector3();
export function makeCar(source,p,yaw=0) {
  const model=source.clone(true),mesh=new THREE.Group();
  box.setFromObject(model);box.getSize(size);
  const scale=4.4/Math.max(size.x,size.z,.01);model.scale.multiplyScalar(scale);
  box.setFromObject(model);model.position.y-=box.min.y;mesh.add(model);mesh.position.copy(p);mesh.rotation.y=yaw;
  world.scene.add(mesh);return {mesh,yaw,speed:0};
}
export function stepCar(car,dt,steer,throttle) {
  car.speed=THREE.MathUtils.damp(car.speed,throttle*(throttle<0?7:19),3.5,dt);
  car.yaw-=steer*dt*1.7*Math.min(1,Math.abs(car.speed)/4)*Math.sign(car.speed);
  const p=car.mesh.position,travel=car.speed*dt;
  dir.set(-Math.sin(car.yaw),0,-Math.cos(car.yaw));
  side.set(dir.z,0,-dir.x);
  const next=rear.copy(p).addScaledVector(dir,travel);const ground=groundAt(next.x,next.z,p.y+3,8);
  if(travel<0)dir.negate();
  let blocked=ground===null||Math.abs(ground-p.y)>Math.max(.6,Math.abs(travel)*1.1);
  if(!blocked&&Math.abs(travel)>.001)for(const x of [-.67,0,.67]) {
    const from=p.clone().addScaledVector(side,x).addScaledVector(dir,1.25);from.y+=.85;
    if(rayHit(from,dir,Math.abs(travel)+.72)){blocked=true;break;}
  }
  if(blocked)car.speed=0;
  else p.set(next.x,ground,next.z);
  car.mesh.rotation.y=car.yaw;
}
