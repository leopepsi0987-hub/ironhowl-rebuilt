import * as THREE from 'three';

// Only the named heavy static draw meshes, measured before selection. No
// authored detail, placement, material, or separate collider is edited.
export const LARGE_STATIC_MESHES=new Map([
  ['Breakers-Point-Signal-Station',new Set(['Breakers_Point_Signal_Station'])],
  ['Windward-Court',new Set(['blue_front_frame_header_1042','sand_balcony_support_1000'])],
  ['03-Copper-Pump-Market',new Set(['03-Copper-Pump-Market_23'])],
  ['01-Cinder-Railworks',new Set(['01-Cinder-Railworks_26'])],
]);

const prepared=new WeakMap();

function indexCells(g){
  const p=g.attributes.position,index=g.index;
  if(!g.boundingBox)g.computeBoundingBox();
  const a=g.boundingBox.min,size=g.boundingBox.getSize(new THREE.Vector3()),max=Math.max(size.x,size.y,size.z);
  if(!Number.isFinite(max)||max<=0)return null;
  const ext=[size.x,size.y,size.z],min=a.toArray(),n=ext.map(v=>v/max<.08?1:v/max<.25?2:6),step=ext.map((v,i)=>v/n[i]||1);
  const maxCells=n[0]*n[1]*n[2], ix=(v,k)=>Math.min(n[k]-1,Math.max(0,Math.floor((v-min[k])/step[k])));
  const pos=new Float64Array(p.count*3);
  for(let i=0,k=0;i<p.count;i++,k+=3){pos[k]=p.getX(i);pos[k+1]=p.getY(i);pos[k+2]=p.getZ(i);}
  const ranges=new Float64Array(maxCells*6), valid=new Uint8Array(maxCells), ordered=[];
  for(let k=0;k<maxCells;k++){ranges.fill(Infinity,k*6,k*6+3);ranges.fill(-Infinity,k*6+3,k*6+6);}
  const indexArray=index.array;
  for(let t=0;t<index.count;t+=3){
    const a=indexArray[t]*3,b=indexArray[t+1]*3,c=indexArray[t+2]*3;
    const x=ix((pos[a]+pos[b]+pos[c])/3,0),y=ix((pos[a+1]+pos[b+1]+pos[c+1])/3,1),z=ix((pos[a+2]+pos[b+2]+pos[c+2])/3,2);
    const id=x+n[0]*(y+n[1]*z),k=id*6;valid[id]=1;
    for(let j=0;j<3;j++){
      const p0=pos[a+j],p1=pos[b+j],p2=pos[c+j];
      ranges[k+j]=Math.min(ranges[k+j],p0,p1,p2);
      ranges[k+j+3]=Math.max(ranges[k+j+3],p0,p1,p2);
    }
    const tail=ordered.at(-1);if(tail?.id===id)tail.end=t+3;else ordered.push({id,start:t,end:t+3});
  }
  const cells=[],compactId=new Uint16Array(maxCells);
  for(let id=0;id<maxCells;id++)if(valid[id]){
    compactId[id]=cells.length;
    cells.push(new THREE.Box3(new THREE.Vector3().fromArray(ranges,id*6),new THREE.Vector3().fromArray(ranges,id*6+3)));
  }
  if(cells.length<2)return null;
  // Snapshot after the BVH build, since fallback colliders may reorder the
  // shared index. Compact in this exact draw order, including coplanar faces.
  const source=indexArray.slice();
  for(const r of ordered){r.indices=source.subarray(r.start,r.end);r.id=compactId[r.id];}
  return {cells,ordered};
}

export function makeStructureClip(targets){
  const rows=[];
  for(const {root,mesh} of targets){
    const source=mesh.geometry, index=source.index,m=mesh.material;
    if(!index||index.count%3||!source.attributes.position||source.groups.length||!m||Array.isArray(m)||m.transparent||!m.depthWrite||m.displacementMap||
      mesh.children.length||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.morphTargetInfluences?.length||!mesh.visible||
      source.drawRange.start!==0||source.drawRange.count<index.count)continue;
    let cached=prepared.get(source);
    if(!cached||cached.index!==index||cached.version!==index.version||cached.tree!==source.boundsTree){
      cached={index,version:index.version,tree:source.boundsTree,clip:indexCells(source)};prepared.set(source,cached);
    }
    const template=cached.clip;if(!template)continue;
    const {cells,ordered}=template;
    const matrix=mesh.matrixWorld.clone();
    if(!source.boundingSphere)source.computeBoundingSphere();
    rows.push({root,mesh,source,matrix,bound:source.boundingSphere.clone().applyMatrix4(matrix),
      cells:cells.map(c=>c.clone().applyMatrix4(matrix).expandByScalar(.02)),ordered,bits:new Uint8Array(cells.length),g:null,dirty:true});
  }
  const restore=r=>{r.mesh.geometry=r.source;r.mesh.visible=true;};
  function create(r){
    const g=new THREE.BufferGeometry();for(const [key,value] of Object.entries(r.source.attributes))g.setAttribute(key,value);
    g.boundingSphere=r.source.boundingSphere;
    const i=r.source.index;g.setIndex(new THREE.BufferAttribute(new i.array.constructor(i.count),1).setUsage(THREE.DynamicDrawUsage));return g;
  }
  return {
    update(frustum){
      for(const r of rows){
        if(!r.root.visible)continue;
        if(!r.matrix.equals(r.mesh.matrixWorld)||!frustum.intersectsSphere(r.bound)){restore(r);continue;}
        let n=0;
        for(let i=0;i<r.cells.length;i++){
          const seen=+frustum.intersectsBox(r.cells[i]);n+=seen;
          if(seen!==r.bits[i]){r.bits[i]=seen;r.dirty=true;}
        }
        if(n===r.cells.length){restore(r);continue;}
        if(!n){r.mesh.visible=false;continue;}
        r.g??=create(r);r.mesh.geometry=r.g;r.mesh.visible=true;
        if(r.dirty){
          const ix=r.g.index;let offset=0;
          for(const run of r.ordered)if(r.bits[run.id]){const a=run.indices;ix.array.set(a,offset);offset+=a.length;}
          ix.clearUpdateRanges();ix.addUpdateRange(0,offset);ix.needsUpdate=true;r.g.setDrawRange(0,offset);r.dirty=false;
        }
      }
    }, dispose(){for(const r of rows)r.g?.dispose();},
  };
}
