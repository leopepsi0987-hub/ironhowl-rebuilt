// Candidate filtering for static geometry only. Never consult the viewer.
import { Box3, Mesh, Matrix4, Vector3 } from 'three';
import { appendWallSlices } from './swept-radius.js';

export function indexStaticCollider(root, useGrid = false, stats = null, cellSize = 64) {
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
    if (!box.containsPoint(ray.ray.origin)) {
      if (!ray.ray.intersectBox(box, scratch) || (cellSize !== 64 && scratch.distanceToSquared(ray.ray.origin) > (ray.far + .002) ** 2)) return;
    }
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
  // Static broadphase grid: collision rays only test boxes near their
  // segment, not every instanced leaf on the island. Grid membership is only
  // a conservative candidate filter; the exact ray/box check stays in testLeaf.
  const CELL = cellSize;
  const cells = new Map();
  let entries = 0;
  for (const leaf of leaves) {
    const {box} = leaf;
    const x0 = Math.floor(box.min.x / CELL), x1 = Math.floor(box.max.x / CELL);
    const z0 = Math.floor(box.min.z / CELL), z1 = Math.floor(box.max.z / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const key = x + ':' + z;
      let cell = cells.get(key);
      if (!cell) cells.set(key, cell = []);
      cell.push(leaf); entries++;
    }
  }
  if (stats) Object.assign(stats, { mode: 'grid', leaves: leaves.length, support: support.length, cells: cells.size, entries });
  let query = 0;
  const cast = (ray, hits) => {
    const r = ray.ray, far = ray.far ?? Infinity;
    const ex = r.origin.x + r.direction.x * far, ez = r.origin.z + r.direction.z * far;
    const x0 = Math.floor(Math.min(r.origin.x, ex) / CELL), x1 = Math.floor(Math.max(r.origin.x, ex) / CELL);
    const z0 = Math.floor(Math.min(r.origin.z, ez) / CELL), z1 = Math.floor(Math.max(r.origin.z, ez) / CELL);
    query++;
    let candidateCells = null;
    if (Number.isFinite(far) && (x1 - x0 + 1) * (z1 - z0 + 1) <= 4096) {
      candidateCells = [];
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const cell = cells.get(x + ':' + z);
        if (cell) candidateCells.push(cell);
      }
    } else candidateCells = cells.values();
    for (const cell of candidateCells) {
      for (const leaf of cell) {
        if (leaf.query === query) continue;
        leaf.query = query;
        testLeaf(leaf, ray, hits);
      }
    }
    for (const mesh of support) mesh.raycast(ray, hits);
    return hits;
  };
  // Slice only the indexed geometry within the body envelope. Working in a
  // containing local AABB may select extra triangles, never less.
  const localBox = new Box3();
  cast.collectWallSlices = (box, heights, out) => {
    if (support.length) return false;
    const x0 = Math.floor(box.min.x / CELL), x1 = Math.floor(box.max.x / CELL);
    const z0 = Math.floor(box.min.z / CELL), z1 = Math.floor(box.max.z / CELL);
    query++;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const cell = cells.get(x + ':' + z);
      if (!cell) continue;
      for (const leaf of cell) {
        if (leaf.query === query) continue;
        leaf.query = query;
        if (!leaf.box.intersectsBox(box)) continue;
        leaf.inverse ??= new Matrix4().copy(leaf.mat).invert();
        localBox.copy(box).applyMatrix4(leaf.inverse);
        leaf.mesh.geometry.boundsTree.shapecast({
          intersectsBounds: bounds => localBox.intersectsBox(bounds),
          intersectsTriangle: triangle => {
            if (localBox.intersectsTriangle(triangle)) appendWallSlices(triangle, leaf.mat, box, heights, out);
            return false;
          },
        });
      }
    }
    return true;
  };
  return cast;
}
