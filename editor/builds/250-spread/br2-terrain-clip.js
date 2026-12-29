import * as THREE from 'three';

// Render-only index stream over the unmodified terrain grid. Keep the original
// mesh and index for the collider and the separate bot height raycast.
export function makeTerrainClip(land) {
  const src=land.geometry,p=src.attributes.position,input=src.index;
  if(!land.parent||!p||!input||input.count%3||land.material.transparent||Array.isArray(land.material)||src.groups.length||Object.keys(src.morphAttributes).length) return null;
  if(src.drawRange.start!==0||src.drawRange.count<input.count) return null;
  const grid=24, edge=1000, step=edge*2/grid;
  const cells=new Array(grid*grid), point=new THREE.Vector3(), world=new Float64Array(p.count*3);
  land.updateWorldMatrix(true,false);
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(land.matrixWorld);
    world[3*i]=point.x;world[3*i+1]=point.y;world[3*i+2]=point.z;
  }
  const lower=(a,b,c)=>Math.floor(((a+b+c)/3+edge)/step);
  const ids=new Uint16Array(input.count/3);
  for(let t=0;t<input.count;t+=3){
    const a=input.getX(t)*3,b=input.getX(t+1)*3,c=input.getX(t+2)*3;
    const x=lower(world[a],world[b],world[c]),z=lower(world[a+2],world[b+2],world[c+2]);
    if(x<0||z<0||x>=grid||z>=grid)return null;
    const id=x+z*grid;ids[t/3]=id;
    const cell=cells[id]??=(new THREE.Box3());
    for(const at of [a,b,c])cell.expandByPoint(point.fromArray(world,at));
  }
  // Freeze render input before the collision BVH reorders the original index.
  // Keep triangles and their winding intact, with one contiguous span per cell.
  const nCells=cells.length;
  const lengths=new Uint32Array(nCells),ends=new Uint32Array(nCells+1);
  for(const id of ids)lengths[id]+=3;
  for(let i=0;i<nCells;i++)ends[i+1]=ends[i]+lengths[i];
  const cursor=ends.slice(0,nCells),sourceIndex=new input.array.constructor(input.count);
  for(let i=0;i<ids.length;i++){
    const id=ids[i],start=cursor[id],j=i*3;
    sourceIndex[start]=input.getX(j);sourceIndex[start+1]=input.getX(j+1);sourceIndex[start+2]=input.getX(j+2);
    cursor[id]=start+3;
  }
  const spans=cells.map((_,i)=>sourceIndex.subarray(ends[i],ends[i+1]));
  // Above the tested camera's needs by more than 2x. An unusual wide view that
  // exceeds this uploads nothing and uses the authored surface without culling.
  const capacity=Math.min(input.count,393216);
  const compacted=new THREE.BufferAttribute(new input.array.constructor(capacity),1);
  compacted.setUsage(THREE.DynamicDrawUsage);
  const g=new THREE.BufferGeometry();
  for(const [name,a] of Object.entries(src.attributes))g.setAttribute(name,a);
  g.setIndex(compacted);g.setDrawRange(0,0);
  if(!src.boundingSphere)src.computeBoundingSphere();g.boundingSphere=src.boundingSphere;
  const surface=new THREE.Mesh(g,land.material);
  surface.name='BR2TerrainClip';surface.matrixAutoUpdate=false;surface.matrix.copy(land.matrix);
  surface.visible=false;surface.frustumCulled=false;
  surface.castShadow=land.castShadow;surface.receiveShadow=land.receiveShadow;
  surface.renderOrder=land.renderOrder;surface.layers.mask=land.layers.mask;
  land.parent.add(surface);land.visible=false;
  const bits=new Uint8Array(nCells);
  let dirty=true,count=0,overflow=false;
  return { surface, update(frustum){
    for(let i=0;i<nCells;i++)if(cells[i]){
      const seen=+frustum.intersectsBox(cells[i]);
      if(seen!==bits[i]){bits[i]=seen;dirty=true;}
    }
    if(dirty){
      count=0;
      for(let i=0;i<nCells;i++)if(bits[i])count+=lengths[i];
      overflow=count>capacity;
      if(!overflow){
        let offset=0;
        for(let i=0;i<nCells;i++)if(bits[i]){compacted.array.set(spans[i],offset);offset+=lengths[i];}
        if(count){compacted.clearUpdateRanges();compacted.addUpdateRange(0,count);compacted.needsUpdate=true;}
        g.setDrawRange(0,count);
      }
      dirty=false;
    }
    land.visible=overflow;
    surface.visible=!overflow&&count>0;
  }, dispose(){g.dispose();} };
}
