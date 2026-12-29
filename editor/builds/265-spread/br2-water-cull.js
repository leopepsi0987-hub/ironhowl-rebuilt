import * as THREE from 'three';

// Keep the authored water material and animated mesh. Only omit whole cells
// whose full wave envelope is outside the camera. Existing inputs and physics
// never see this visual-only index stream.
export function makeWaterCuller(mesh) {
  const src = mesh?.geometry, input = src?.index, pos = src?.attributes.position;
  const targets = src?.morphAttributes.position;
  if (!mesh?.isMesh || !input || !pos || input.count % 3 || !targets?.length || !src.morphTargetsRelative || src.groups.length || Array.isArray(mesh.material) || mesh.material.displacementMap || !mesh.morphTargetInfluences) return null;
  if (src.drawRange.start !== 0 || src.drawRange.count < input.count) return null;
  const cellWidth = 240, cells = new Map(), p = new THREE.Vector3();
  mesh.updateWorldMatrix(true, false);
  let waveY = 0;
  for (const target of targets) {
    let ymax = 0;
    for (let v=0;v<target.count;v++) {
      if (target.getX(v)!==0 || target.getZ(v)!==0) return null;
      ymax = Math.max(ymax,Math.abs(target.getY(v)));
    }
    if (!Number.isFinite(ymax)) return null;
    waveY += ymax;
  }
  const wx=new Float32Array(pos.count), wz=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);wx[i]=p.x;wz[i]=p.z;
  }
  // Preserve the exact index order: the water material is transparent.
  const runs=[];
  for(let t=0;t<input.count;t+=3){
    const a=input.getX(t),b=input.getX(t+1),c=input.getX(t+2);
    const key=Math.floor((wx[a]+wx[b]+wx[c])/(3*cellWidth))+':'+Math.floor((wz[a]+wz[b]+wz[c])/(3*cellWidth));
    let cell=cells.get(key);
    if (!cell) { cell={local:new THREE.Box3(),active:false};cells.set(key,cell); }
    for (const id of [a,b,c]) cell.local.expandByPoint(p.fromBufferAttribute(pos,id));
    const last=runs.at(-1);if(last?.cell===cell)last.end=t+3;else runs.push({cell,start:t,end:t+3});
  }
  if(cells.size<2) return null;
  for(const cell of cells.values()) {
    cell.local.min.y-=waveY;cell.local.max.y+=waveY;
    cell.world=cell.local.applyMatrix4(mesh.matrixWorld).expandByScalar(.02);

  }
  for(const run of runs) run.indices=input.array.subarray(run.start,run.end);
  const g=new THREE.BufferGeometry();
  for(const [key,attr] of Object.entries(src.attributes)) g.setAttribute(key,attr);
  g.morphAttributes=src.morphAttributes;g.morphTargetsRelative=src.morphTargetsRelative;
  if(!src.boundingSphere)src.computeBoundingSphere();g.boundingSphere=src.boundingSphere;
  g.setDrawRange(0,0);
  const packed=new THREE.BufferAttribute(new input.array.constructor(input.count),1);
  packed.setUsage(THREE.DynamicDrawUsage);g.setIndex(packed);
  let dirty=true, count=0;
  return {
    update(frustum){
      // Animation is authored at weights 0..1, but a debug override or future
      // clip beyond the precomputed envelope must keep all water visible.
      if(mesh.morphTargetInfluences.some(v=>!Number.isFinite(v)||Math.abs(v)>1)){
        mesh.geometry=src;mesh.visible=true;return;
      }
      mesh.geometry=g;
      for(const c of cells.values()){
        const active=frustum.intersectsBox(c.world);
        if(active!==c.active){c.active=active;dirty=true;}
      }
      if(dirty){
        count=0;
        for(const run of runs)if(run.cell.active){packed.array.set(run.indices,count);count+=run.indices.length;}
        if(count){packed.clearUpdateRanges();packed.addUpdateRange(0,count);packed.needsUpdate=true;}
        g.setDrawRange(0,count);dirty=false;
      }
      mesh.visible=count>0;
    },
    dispose(){g.dispose();},
  };
}
