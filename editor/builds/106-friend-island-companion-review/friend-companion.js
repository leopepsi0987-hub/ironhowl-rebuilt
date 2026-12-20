import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const GAITS = {
  doberman: ['HoundALL_Idle', 'HoundALL_WalkLoop', 'HoundALL_RunLoop'],
  puppy: ['PuppyALL_IdleEnergetic', 'PuppyALL_Walk', 'PuppyALL_Run'],
};
const STEP = 1 / 30;
const DRY_FLOOR = .16;

export function makeFriendCompanion(scene, asset, id, groundAt, rayHit) {
  const model = cloneSkeleton(asset.scene);
  const companion = new THREE.Group();
  companion.name = 'friend-companion-' + id;
  companion.visible = false;
  const fitted = new THREE.Group();
  fitted.add(model);
  companion.add(fitted);
  companion.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(model, true);
  const dims = bounds.getSize(new THREE.Vector3());
  const size = Math.max(dims.x, dims.y, dims.z);
  if (!Number.isFinite(size) || size < .001) return null;
  fitted.scale.setScalar((GAITS[id] ? .75 : .52) / size);

  const mixer = new THREE.AnimationMixer(model);
  const clips = asset.animations || [];
  const [idle, walk, run] = (GAITS[id] || []).map(name => {
    const clip = clips.find(c => c.name === name);
    return clip ? mixer.clipAction(clip) : null;
  });
  let action = idle;
  idle?.play();
  mixer.update(0);
  companion.updateMatrixWorld(true);
  bounds.setFromObject(model, true);
  const center = bounds.getCenter(new THREE.Vector3());
  fitted.position.set(-center.x, .012 - bounds.min.y, -center.z);
  companion.updateMatrixWorld(true);
  bounds.setFromObject(model, true);
  const fittedSize = bounds.getSize(dims);
  if (![fittedSize.x,fittedSize.y,fittedSize.z].every(Number.isFinite) || Math.max(fittedSize.x,fittedSize.y,fittedSize.z)>1.1) {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    return null;
  }
  scene.add(companion);

  const origin = new THREE.Vector3(), direction = new THREE.Vector3();
  let elapsed = STEP, speed = 0;
  function clear(x, z, nx, nz, y) {
    const dx = nx - x, dz = nz - z, length = Math.hypot(dx,dz);
    if (length < .005) return true;
    direction.set(dx / length, 0, dz / length);
    for (const side of [0,-.12,.12]) {
      origin.set(x - direction.z*side, y + .22, z + direction.x*side);
      if (rayHit(origin,direction,length+.10)) return false;
    }
    return true;
  }

  function floorAt(x,z,sourceY) {
    const y = groundAt(x,z,sourceY+.38,1.0);
    return y !== null && y >= DRY_FLOOR && Math.abs(y-sourceY) < .36 ? y : null;
  }

  function advance(p,dt) {
    const {x,y,z} = p.pos;
    const ownerFloor = groundAt(x,z,y+.26,2.7);
    if (ownerFloor === null || ownerFloor < DRY_FLOOR) { companion.visible=false; return 0; }
    const rightX = Math.cos(p.yaw), rightZ = -Math.sin(p.yaw);
    const backX = -rightZ, backZ = rightX;
    const here = companion.position;
    const fromOwner = Math.hypot(x-here.x,z-here.z);
    if (fromOwner > 4.8 || Math.abs(here.y-ownerFloor) > .9) companion.visible = false;
    if (!companion.visible) {
      for (const side of [.72,-.72]) {
        const tx = x + rightX*side + backX*.85, tz = z + rightZ*side + backZ*.85;
        const ty = floorAt(tx,tz,ownerFloor);
        if (ty === null || !clear(x,z,tx,tz,Math.max(ownerFloor,ty))) continue;
        here.set(tx,ty,tz);
        companion.rotation.y = p.yaw + Math.PI;
        companion.visible = true;
        break;
      }
      return 0;
    }

    const dx = x + rightX*.72 + backX*.85 - here.x, dz = z + rightZ*.72 + backZ*.85 - here.z;
    const distance = Math.hypot(dx,dz);
    if (distance < .14) return 0;
    const step = Math.min(distance-.12, Math.min(7.8,1.15+distance*3.2)*dt);
    const nx = here.x + dx/distance*step, nz = here.z + dz/distance*step;
    if (Math.hypot(nx-x,nz-z)<.54) return 0;
    const ny = floorAt(nx,nz,here.y);
    if (ny === null || !clear(here.x,here.z,nx,nz,Math.max(ny,here.y))) return 0;
    here.set(nx,ny,nz);
    const angle = Math.atan2(dx,dz), turn = angle-companion.rotation.y;
    companion.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn)) * Math.min(1,dt*11);
    return step/dt;
  }

  return {
    update(player,dt,show) {
      if (!player || !show) { companion.visible=false; elapsed=STEP; speed=0; return; }
      elapsed += Math.min(dt,.05);
      if (elapsed >= STEP) {
        speed = advance(player,Math.min(elapsed,.065));
        elapsed = 0;
      }
      if (!companion.visible) return;
      const next = speed > 4.3 && run ? run : speed > .2 && walk ? walk : idle;
      if (next && next !== action) {
        next.reset().fadeIn(.14).play();
        action?.fadeOut(.14);
        action = next;
      }
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      companion.removeFromParent();
    },
  };
}
