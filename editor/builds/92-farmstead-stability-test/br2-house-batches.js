import * as THREE from 'three';

// Only the static, repeated, opaque house assets. The per-placement GLTFs still
// supply the authored colliders and apertures, and stay in the distance culler.
export const REPEATED_HOUSES = new Set([
  'Breakwater-Cottage', 'Beacon-House', 'Saltcourt-House', 'Tidehouse', 'house-wood',
]);

export function makeHouseBatches(visual, houses, clipped = new Set(), useOriginalForSingle = new Set()) {
  const groups = new Map();
  for (const {root, type} of houses) root.traverseVisible(mesh => {
    const {geometry, material} = mesh;
    if (clipped.has(mesh) || !mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || !geometry || !material ||
      mesh.morphTargetInfluences?.length || Array.isArray(material) || material.transparent || !material.depthWrite ||
      material.alphaTest || mesh.renderOrder || mesh.matrixWorld.determinant() <= 0) return;
    // Avoid reordering through custom callbacks on any future asset.
    if (mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return;
    const key = [type, geometry.uuid, material.uuid, mesh.castShadow, mesh.receiveShadow, mesh.layers.mask].join('|');
    if (!groups.has(key)) groups.set(key, []);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    groups.get(key).push({root, mesh, type, matrix:mesh.matrixWorld.clone(), bound:geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld)});
  });
  const batches = [];
  for (const entries of groups.values()) {
    if (entries.length < 3) continue;
    const {mesh} = entries[0];
    const draw = new THREE.InstancedMesh(mesh.geometry, mesh.material, entries.length);
    draw.name = `BR2StaticHouseBatch:${mesh.name}`;
    draw.castShadow = mesh.castShadow; draw.receiveShadow = mesh.receiveShadow; draw.layers.mask = mesh.layers.mask;
    draw.frustumCulled = false; // tight per-instance bounds below
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    draw.visible = false;
    const individual=useOriginalForSingle.has(entries[0].type);
    if (!individual) for (const row of entries) row.mesh.visible = false;
    visual.add(draw);
    batches.push({draw, entries, prev:new Int16Array(entries.length).fill(-1), prevCount:0, individual, active:!individual});
  }
  function update(frustum) {
    for (const b of batches) {
      let count = 0, dirty = false;
      for (let i = 0; i < b.entries.length; i++) {
        const row = b.entries[i];
        if (!row.root.visible || !frustum.intersectsSphere(row.bound)) continue;
        if (b.prev[count] !== i) {
          b.draw.setMatrixAt(count, row.matrix);
          b.prev[count] = i; dirty = true;
        }
        count++;
      }
      if(b.individual){
        const active=count>1;
        if(active!==b.active){
          for(const row of b.entries)row.mesh.visible=!active;
          b.active=active;
          if(active) dirty=true;
        }
        b.draw.visible=active;
      } else b.draw.visible = count > 0;
      b.draw.count = count;
      if (dirty || count !== b.prevCount) {
        b.prevCount = count;
        if (!count || !b.draw.visible) continue;
        b.draw.instanceMatrix.clearUpdateRanges();
        b.draw.instanceMatrix.addUpdateRange(0, count * 16);
        b.draw.instanceMatrix.needsUpdate = true;
      }
    }
  }
  return {update, dispose:()=>{for(const b of batches){if(b.individual&&b.active)for(const row of b.entries)row.mesh.visible=true;b.draw.dispose();}}, draws:batches.map(b=>b.draw)};
}
