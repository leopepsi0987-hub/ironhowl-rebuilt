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
  const seenBits=new Uint8Array(nCells);
  function node(x,z,w,h){
    const box=new THREE.Box3();if(w<=3&&h<=3){const ids=[];for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){const k=j*grid+i;if(cells[k]){ids.push(k);box.union(cells[k]);}}return ids.length?{box,ids}:null;}
    const qw=w>3?Math.floor(w/2):w,qh=h>3?Math.floor(h/2):h;
    const kids=[];for(let j=z;j<z+h;j+=qh)for(let i=x;i<x+w;i+=qw){const child=node(i,j,Math.min(qw,x+w-i),Math.min(qh,z+h-j));if(child){kids.push(child);box.union(child.box);}}
    return kids.length?{box,kids}:null;
  }
  const tree=node(0,0,grid,grid);
  // A rejected ancestor cannot contain a visible cell. Surviving leaves
  // still use the original per-cell frustum test.
  function mark(f,n){
    if(!n||!f.intersectsBox(n.box))return;
    if(n.ids)for(const i of n.ids)seenBits[i]=+f.intersectsBox(cells[i]);
    else for(const k of n.kids)mark(f,k);
  }
  let dirty=true,count=0,overflow=false;
  return { surface, update(frustum){
    seenBits.fill(0);
    mark(frustum,tree);
    let first=nCells;
    for(let i=0;i<nCells;i++)if(seenBits[i]!==bits[i]){
      bits[i]=seenBits[i];dirty=true;if(first===nCells)first=i;
    }
    if(dirty){
      const wasOverflow=overflow;
      count=0;
      for(let i=0;i<nCells;i++)if(bits[i])count+=lengths[i];
      overflow=count>capacity;
      if(!overflow){
        // The selected cells before the first change still occupy the same prefix.
        // Rebuild from zero after the full-surface fallback.
        const start=wasOverflow||first===nCells?0:first;
        let offset=0;
        for(let i=0;i<start;i++)if(bits[i])offset+=lengths[i];
        const fixed=offset;
        for(let i=start;i<nCells;i++)if(bits[i]){compacted.array.set(spans[i],offset);offset+=lengths[i];}
        // Several camera updates can precede one renderer upload. Preserve any
        // earlier dirty prefix, but keep only one outstanding update range.
        const pending=compacted.updateRanges[0]?.start??Infinity;
        const uploadFrom=Math.min(pending,fixed);
        if(count>uploadFrom){
          compacted.clearUpdateRanges();compacted.addUpdateRange(uploadFrom,count-uploadFrom);compacted.needsUpdate=true;
        }
        g.setDrawRange(0,count);
      }
      dirty=false;
    }
    land.visible=overflow;
    surface.visible=!overflow&&count>0;
  }, dispose(){g.dispose();} };
}
