import * as THREE from 'three';

// Compact only the tagged static scenery into each original instance buffer.
// No extra draw calls, no collision edits, and no distance cutoff for cover.
export function makeVerdantCuller(map) {
  map.updateMatrixWorld(true);
  const groups = [], local = new THREE.Matrix4(), matrix = new THREE.Matrix4(), p = new THREE.Vector3();
  map.traverseVisible(mesh => {
    if (!mesh.isInstancedMesh || !(mesh.userData.verdantCull || mesh.parent?.userData.verdantCull)) return;
    const matrices = mesh.instanceMatrix.array.slice(), n = mesh.count;
    // Current tags are on uncolored foliage/rock instances only. Leave any
    // future instance-color/custom-attribute additions to Three's culling.
    if (mesh.instanceColor || Object.keys(mesh.geometry.attributes).some(k => mesh.geometry.attributes[k].isInstancedBufferAttribute)) return;
    mesh.geometry.computeBoundingBox();
    const sphere = mesh.geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    const bounds = new Float32Array(n * 4), rows = new Array(n);
    for (let i = 0; i < n; i++) {
      rows[i] = matrices.subarray(i * 16, i * 16 + 16);
      matrix.multiplyMatrices(mesh.matrixWorld, local.fromArray(matrices, i * 16));
      p.copy(sphere.center).applyMatrix4(matrix);
      // A sphere scaled by just the largest axis can under-bound
      // a sheared transform. The Frobenius norm bounds that stretch.
      const e = matrix.elements;
      bounds.set([p.x, p.y, p.z, sphere.radius * Math.hypot(e[0],e[1],e[2],e[4],e[5],e[6],e[8],e[9],e[10]) + 0.25], i * 4);
    }
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    groups.push({mesh, rows, bounds, ids: new Int32Array(n).fill(-1)});
  });
  const pv = new THREE.Matrix4(), prev = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  let valid = false;
  return camera => {
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (valid && pv.equals(prev)) return;
    valid = true; prev.copy(pv); frustum.setFromProjectionMatrix(pv);
    const planes = frustum.planes;
    for (const {mesh, rows, bounds, ids} of groups) {
      let count = 0, dirty = false;
      const dst = mesh.instanceMatrix.array;
      outer: for (let i = 0, j = 0; j < bounds.length; i++, j += 4) {
        const x = bounds[j], y = bounds[j+1], z = bounds[j+2], r = bounds[j+3];
        for (const {normal, constant} of planes) {
          if (normal.x*x + normal.y*y + normal.z*z + constant < -r) continue outer;
        }
        if (ids[count] !== i) {
          ids[count] = i;
          dst.set(rows[i], count * 16);
          dirty = true;
        }
        count++;
      }
      mesh.count = count;
      if (dirty) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
