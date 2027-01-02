import * as THREE from 'three';

const flat = new WeakMap(), done = new WeakSet();
const lightDir = new THREE.Vector3(42,34,18).normalize();
const normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
const sun = new THREE.Color(0xffe8c8), sky = new THREE.Color(0xcfe4ff), ground = new THREE.Color(0x81919d);
const light = new THREE.Color();
const access = ['getX','getY','getZ'];
const channels = ['r','g','b'];

function cheapMaterial(src, baked) {
  if (!src || !(src.isMeshStandardMaterial || src.isMeshPhongMaterial || src.isMeshLambertMaterial)) return src;
  let variants = flat.get(src);
  if (!variants) flat.set(src, variants = []);
  const i = baked ? 1 : 0;
  const glass = (src.transmission || 0) > 0;
  if (!variants[i]) variants[i] = new THREE.MeshBasicMaterial({
    color: src.color.clone().multiplyScalar(baked ? 1.2 : 1.05), map: src.map, alphaMap: src.alphaMap,
    side: src.side, alphaTest: src.alphaTest, transparent: glass || src.transparent, opacity: glass ? src.opacity * (1 - src.transmission * .42) : src.opacity,
    depthWrite: !glass && src.depthWrite, depthTest: src.depthTest, fog: src.fog,
    vertexColors: baked || src.vertexColors, toneMapped: src.toneMapped,
  });
  return variants[i];
}

// Preserve source geometry and attributes. Static scenery gets lighting stored
// in RGB vertex colors; repeated tree instances share a rotation-neutral bake.
export function bakeVerdantScenery(root) {
  if (done.has(root)) return;
  root.updateWorldMatrix(true, true);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const src = mesh.geometry, norms = src.getAttribute('normal'), rgb = src.getAttribute('color');
    if (!norms) { convert(mesh); return; }
    const instanced = mesh.isInstancedMesh;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    const stride = rgb?.itemSize === 4 ? 4 : 3, output = new Uint8Array(norms.count * stride);
    for (let i = 0; i < norms.count; i++) {
      normal.fromBufferAttribute(norms,i).applyNormalMatrix(normalMatrix);
      const nDot = instanced ? Math.max(0, normal.y) * .55 + .18 : Math.max(0, normal.dot(lightDir));
      light.copy(ground).lerp(sky, (normal.y + 1) * .5).multiplyScalar(.70);

      for (let c = 0; c < 3; c++) output[i*stride+c] = Math.round(255 * Math.min(1, (rgb ? rgb[access[c]](i) : 1) * (light[channels[c]] + nDot * .68 * sun[channels[c]] + .10)));
      if (stride === 4) output[i*stride+3] = Math.round(255 * rgb.getW(i));
    }
    // Share immutable positions/indices rather than copying millions of vertices.
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) g.setAttribute(name, attr);
    g.setAttribute('color',new THREE.BufferAttribute(output,stride,true));
    g.setIndex(src.index); g.groups = src.groups.slice(); g.drawRange = {...src.drawRange};
    g.boundingBox = src.boundingBox; g.boundingSphere = src.boundingSphere;
    mesh.geometry = g;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m=>cheapMaterial(m,true)) : cheapMaterial(mesh.material,true);
  });
  done.add(root);
}

function convert(mesh) {
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m=>cheapMaterial(m,false)) : cheapMaterial(mesh.material,false);
}

export function flattenVerdantProp(root) {
  if (!root || done.has(root)) return;
  root.traverse(mesh=>{if(mesh.isMesh&&!mesh.userData.preserveApprovedSkin) convert(mesh);});
  done.add(root);
}
