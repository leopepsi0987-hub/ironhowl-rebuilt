// Ironhowl — the player's car on the Frostline Bay lobby turntable.
//
// Builds a lobby copy of a match car model (same 4.4 m footprint and glass
// cleanup as br-vehicles.js makeCar), grounds it on the turntable anchor and
// paints it with the starter car paints. The car is parented to anchor_car,
// which lives inside lobby-scene.js's `spin` group, so the turntable pad's
// slow rotation turns the car with it.
//
// Starter car skins (stock + the three corvette paints) come from car-skins.js
// so the lobby and the backpack/match share one definition and one paint path.
// Test override: ?car=stock | midnight | crimson | arctic (aliases accepted).
import * as THREE from 'three';
import { CAR_SKINS_BY_CAR, applyCarSkin, resolveCarSkin, isCarPaintSlot } from './car-skins.js';
export { isCarPaintSlot };

export const STARTER_CAR_SKINS = [
  { id: 'stock', name: 'STOCK', stock: true, aliases: ['default', 'paint'] },
  CAR_SKINS_BY_CAR.corvette[0],
  CAR_SKINS_BY_CAR.corvette[1],
  CAR_SKINS_BY_CAR.corvette[2],
];

export const STARTER_CAR_SKIN_IDS = STARTER_CAR_SKINS.map((s) => s.id);

export function resolveStarterCarSkin(value) {
  return resolveCarSkin('corvette', value) || STARTER_CAR_SKINS[0];
}

function prepareClone(model, key) {
  if (key === 'car_gtr') {
    const detached = [];
    model.traverse((o) => { if (/^detach_bumper_[BF]_25$|^lights_position_front_and_back_glows/i.test(o.name)) detached.push(o); });
    for (const o of detached) o.removeFromParent();
  }
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x263542, side: THREE.DoubleSide });
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const glass = /glass_windows|windowback|passwindows|frontrigthw|backdoorwin|frontwindow/i.test(mesh.name + ' ' + ((mesh.parent && mesh.parent.name) || ''));
    if (glass) { mesh.material = glassMat; return; }
    const solid = (src) => {
      if (!src || (!src.transparent && !src.transmission)) return src;
      const m = src.clone();
      m.transparent = false; m.opacity = 1; m.depthWrite = true;
      if (m.transmission) m.transmission = 0;
      return m;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(solid) : solid(mesh.material);
  });
}

export function makeLobbyCar(source, key, opts = {}) {
  const carId = opts.carId || String(key || '').replace(/^car_/, '');
  const skin = resolveCarSkin(carId, opts.skinId);
  const model = source.clone(true);
  prepareClone(model, key);
  if (key === 'car_gtr') model.rotation.y += Math.PI; // modeled facing +Z
  if (key === 'car_truck70') model.rotation.y -= Math.PI * 0.5; // modeled facing -X
  model.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const scale = 4.4 / Math.max(size.x, size.z, 0.01); // same 4.4 m footprint as makeCar
  model.scale.multiplyScalar(scale);
  model.rotation.y += Math.PI; // front toward the menu camera (+Z)
  model.updateWorldMatrix(true, true);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x; // centre on the turntable pad
  model.position.z -= center.z;
  model.position.y -= box.min.y; // tyres on the pad surface
  model.updateWorldMatrix(true, true);

  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const painted = applyCarSkin(model, carId, skin ? skin.id : null); // same paint path as match cars

  const group = new THREE.Group();
  group.name = 'lobby-car-' + carId;
  group.userData = { carId, skin: skin ? skin.id : 'stock', painted };
  group.add(model);
  return group;
}
