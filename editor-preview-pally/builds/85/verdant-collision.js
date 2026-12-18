// Candidate filtering for static geometry only. Never consult the viewer.
import { Mesh, Matrix4, Vector3 } from 'three';

export function indexStaticCollider(root, useGrid = false, stats = null) {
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
  const testLeaf = ({mesh, mat, box, instanceId}, ray, hits) => {
    if (!box.containsPoint(ray.ray.origin) && !ray.ray.intersectBox(box, scratch)) return;
    if (instanceId === undefined) { mesh.raycast(ray, hits); return; }
    proxy.geometry = mesh.geometry;
    proxy.material = mesh.material;
    proxy.matrixWorld.copy(mat);
    const next = hits.length;
    proxy.raycast(ray, hits);
    for (let i = next; i < hits.length; i++) {
      hits[i].object = mesh;
      hits[i].instanceId = instanceId;
    }
  };
  if (!useGrid) {
    if (stats) Object.assign(stats, { mode: 'flat', leaves: leaves.length, support: support.length, cells: 0, entries: 0 });
    return (ray, hits) => {
      for (const leaf of leaves) testLeaf(leaf, ray, hits);
      for (const mesh of support) mesh.raycast(ray, hits);
      return hits;
    };
  }
  // BR2-only broadphase grid: collision rays only test boxes near their
  // segment, not every instanced leaf on the island. Grid membership is only
  // a conservative candidate filter; the exact ray/box check stays in testLeaf.
  const CELL = 64;
  const cells = new Map();
  // Pally perf pass: numeric cell keys and one reused candidate list, so a
  // collision ray no longer builds strings and an array on every query.
  const cellKey = (x, z) => (x + 32768) * 65536 + (z + 32768);
  let entries = 0;
  for (const leaf of leaves) {
    const {box} = leaf;
    const x0 = Math.floor(box.min.x / CELL), x1 = Math.floor(box.max.x / CELL);
    const z0 = Math.floor(box.min.z / CELL), z1 = Math.floor(box.max.z / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const key = cellKey(x, z);
      let cell = cells.get(key);
      if (!cell) cells.set(key, cell = []);
      cell.push(leaf); entries++;
    }
  }
  if (stats) Object.assign(stats, { mode: 'grid', leaves: leaves.length, support: support.length, cells: cells.size, entries });
  let query = 0;
  const candidateCells = [];
  const testCell = (cell, ray, hits) => {
    for (let li = 0; li < cell.length; li++) {
      const leaf = cell[li];
      if (leaf.query === query) continue;
      leaf.query = query;
      testLeaf(leaf, ray, hits);
    }
  };
  return (ray, hits) => {
    const r = ray.ray, far = ray.far ?? Infinity;
    const ex = r.origin.x + r.direction.x * far, ez = r.origin.z + r.direction.z * far;
    const x0 = Math.floor(Math.min(r.origin.x, ex) / CELL), x1 = Math.floor(Math.max(r.origin.x, ex) / CELL);
    const z0 = Math.floor(Math.min(r.origin.z, ez) / CELL), z1 = Math.floor(Math.max(r.origin.z, ez) / CELL);
    query++;
    if (Number.isFinite(far) && (x1 - x0 + 1) * (z1 - z0 + 1) <= 4096) {
      candidateCells.length = 0;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const cell = cells.get(cellKey(x, z));
        if (cell) candidateCells.push(cell);
      }
      for (let ci = 0; ci < candidateCells.length; ci++) testCell(candidateCells[ci], ray, hits);
    } else {
      for (const cell of cells.values()) testCell(cell, ray, hits);
    }
    for (const mesh of support) mesh.raycast(ray, hits);
    return hits;
  };
}
