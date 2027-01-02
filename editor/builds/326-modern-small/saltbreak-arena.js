// Saltbreak district buildings reused inside a 4v4 arena.
// The modern big-window buildings (glass-topped tower, glazed pavilion) live only in
// the Saltbreak procedural bundle; this composes it once and clones the chosen
// district groups into the arena, centred on the origin.
import * as THREE from 'three';
import { composeSaltbreakEditor } from './saltbreak08-exact.mjs';
import { computeBoundsTree } from 'three-mesh-bvh';

let base = null, promise = null;
export function prepareSaltbreakArena(renderer) {
  if (!promise) promise = composeSaltbreakEditor(renderer, THREE).then((b) => { base = b; return b; }).catch((e) => { promise = null; throw e; });
  return promise;
}
export function saltbreakDistrict(spec) {
  if (!base) return null;
  const ids = Array.isArray(spec) ? spec : (spec && spec.ids) || [];
  const sc = base.visual.children.find((c) => c.name === 'Saltbreak Coast');
  if (!sc) return null;
  const visual = new THREE.Group(); const collision = new THREE.Group();
  const box = new THREE.Box3();
  for (const i of ids) { const c = sc.children[i]; if (!c) continue; const g = c.clone(true); visual.add(g); box.expandByObject(g); }
  if (box.isEmpty()) return null;
  const cx = spec && spec.cx != null ? spec.cx : (box.min.x + box.max.x) / 2;
  const cz = spec && spec.cz != null ? spec.cz : (box.min.z + box.max.z) / 2;
  const y0 = spec && spec.drop != null ? box.min.y + spec.drop : box.min.y;
  visual.position.set(-cx, -y0, -cz);
  visual.updateMatrixWorld(true);
  const colliderMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  // Saltbreak ships its own three copy, so these geometries miss the BVH prototype patch
  // that world.js installs on the app's THREE. Give each one the real accelerator.
  const ensureBvh = (g) => { if (g && typeof g.computeBoundsTree !== 'function') g.computeBoundsTree = computeBoundsTree; };
  visual.traverse((o) => { if (o.isMesh) { ensureBvh(o.geometry); const m = new THREE.Mesh(o.geometry, colliderMat); m.applyMatrix4(o.matrixWorld); collision.add(m); } });
  return { visual, collision, w: box.max.x - box.min.x, d: box.max.z - box.min.z, h: box.max.y - box.min.y };
}
