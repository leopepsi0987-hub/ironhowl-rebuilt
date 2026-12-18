import * as THREE from 'three';

// Keep the original vehicle hierarchy and wheel pivots. Only combine eligible
// stationary body pieces that share one material and one render state.
const sharedGeometry = new Map();
const attrTypes = {Int16Array, Uint16Array, Uint32Array, Uint8Array, Int8Array, Float32Array};
let packed = null, loading = null;
export function preloadParkedVisual() {
  if (!loading) loading = fetch(new URL('./parked-b85.bin',import.meta.url)).then(async r=>{
    if(!r.ok)throw Error(`pack status ${r.status}`);
    const bytes=await r.arrayBuffer(),length=new DataView(bytes).getUint32(0,true);
    if(length<2||length>65000||length+4>bytes.byteLength)throw Error('invalid packed vehicle header');
    const header=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,length)));
    if(header.version!==1)throw Error('unexpected packed vehicle version');
    packed={bytes,header,start:(4+length+3)&~3};
    return true;
  }).catch(()=>false);
  return loading;
}
function viewAttribute(d) {
  const Type=attrTypes[d.type];if(!Type||d.count<1||!Number.isInteger(d.count)||!Number.isInteger(d.offset)||d.offset<0)throw Error('invalid packed vehicle attribute');
  return new THREE.BufferAttribute(new Type(packed.bytes,packed.start+d.offset,d.count),d.itemSize,d.normalized);
}

export function buildParkedVisual(car) {
  const records = packed?.header?.models?.[car.key];
  if (!Array.isArray(records)) return [];
  const byKey = new Map(records.map(r=>[r.key,r]));
  const animated = new Set([...car.wheels, ...car.steering].map(r => r.node));
  const model = car.model, groups = new Map();
  model.updateWorldMatrix(true, true);
  const custom = THREE.Object3D.prototype;
  model.traverseVisible(mesh => {
    const g = mesh.geometry, m = mesh.material;
    if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.children.length || !g || !m || Array.isArray(m) ||
        m.transparent || m.transmission || !m.depthWrite || m.alphaTest || m.polygonOffset || mesh.renderOrder ||
        mesh.customDepthMaterial || mesh.customDistanceMaterial || !mesh.frustumCulled ||
        g.groups.length > 1 || g.drawRange.start !== 0 || g.drawRange.count !== Infinity ||
        Object.keys(g.morphAttributes).length ||
        mesh.onBeforeRender !== custom.onBeforeRender || mesh.onAfterRender !== custom.onAfterRender) return;
    const matrix = new THREE.Matrix4();
    for (let q = mesh; q !== model; q = q.parent) {
      if (animated.has(q)) return;
      matrix.premultiply(q.matrix);
    }
    if (matrix.determinant() <= 0) return;
    const attrs = Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b))
      .map(([k,a])=>`${k}:${a.array.constructor.name}:${a.itemSize}:${a.normalized}`);
    const key = [m.uuid, !!g.index, ...attrs, mesh.castShadow, mesh.receiveShadow, mesh.layers.mask].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({mesh,matrix});
  });
  const rows = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const first = group[0].mesh;
    const key=group.map(({mesh})=>mesh.name+'#'+mesh.geometry.attributes.position.count).join('|');
    const record=byKey.get(key);if(!record||record.count!==group.length)continue;
    const batchKey=car.key+'|'+key;
    let resource=sharedGeometry.get(batchKey);
    if(!resource){
      const geometry=new THREE.BufferGeometry();
      try {
        for(const [k,d] of Object.entries(record.attrs))geometry.setAttribute(k,viewAttribute(d));
        if(record.index)geometry.setIndex(viewAttribute(record.index));
        geometry.computeBoundingSphere();
      } catch {geometry.dispose();continue;}
      resource={geometry,uses:0};sharedGeometry.set(batchKey,resource);
    }
    resource.uses++;
    const rigid = new THREE.Mesh(resource.geometry, first.material);
    rigid.position.fromArray(record.center);rigid.scale.setScalar(record.scale);
    rigid.name = 'ParkedVehicleRigid';
    rigid.castShadow = first.castShadow;rigid.receiveShadow = first.receiveShadow;rigid.layers.mask = first.layers.mask;
    rigid.visible = false;
    model.add(rigid);
    rows.push({rigid, batchKey, original:group.map(r=>r.mesh)});
  }
  return rows;
}
export function showParkedVisual(car, on) {
  for (const {rigid, original} of car.parkedVisual || []) {
    rigid.visible = on;
    for (const node of original) node.visible = !on;
  }
}
export function disposeParkedVisual(car) {
  showParkedVisual(car, false);
  for (const {rigid,batchKey} of car.parkedVisual || []) {
    rigid.removeFromParent();
    const resource=sharedGeometry.get(batchKey);
    if(resource && --resource.uses===0){resource.geometry.dispose();sharedGeometry.delete(batchKey);}
  }
  car.parkedVisual = null;
}
