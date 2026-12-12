// Candidate filtering for static geometry only. Never consult the viewer.
import { Mesh, Matrix4, Vector3 } from 'three';

export function indexStaticCollider(root) {
  const leaves = [];
  const matrix = new Matrix4();
  const scratch = new Vector3();
  const support = [];
  const proxy = new Mesh();
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry?.boundsTree || mesh.isSkinnedMesh || mesh.isBatchedMesh) {
      if (mesh.isMesh) support.push(mesh);
      return;
    }
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const add = (mat, instanceId = undefined) => {
      const box = g.boundingBox.clone().applyMatrix4(mat).expandByScalar(1e-3);
      leaves.push({ mesh, mat, box, instanceId });
    };
    if (!mesh.isInstancedMesh) { add(mesh.matrixWorld); return; }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      add(new Matrix4().multiplyMatrices(mesh.matrixWorld, matrix), i);
    }
  });
  return (ray, hits) => {
    for (const {mesh, mat, box, instanceId} of leaves) {
      if (!box.containsPoint(ray.ray.origin) && !ray.ray.intersectBox(box, scratch)) continue;
      if (instanceId === undefined) { mesh.raycast(ray, hits); continue; }
      proxy.geometry = mesh.geometry;
      proxy.material = mesh.material;
      proxy.matrixWorld.copy(mat);
      const next = hits.length;
      proxy.raycast(ray, hits);
      for (let i = next; i < hits.length; i++) {
        hits[i].object = mesh;
        hits[i].instanceId = instanceId;
      }
    }
    for (const mesh of support) mesh.raycast(ray, hits);
    return hits;
  };
}
