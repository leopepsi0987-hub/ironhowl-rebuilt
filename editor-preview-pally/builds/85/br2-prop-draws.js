import * as THREE from 'three';

// Existing spatial cells still decide which instance and LOD tier to use.
// Combine only identical opaque pipeline states after, not before, that step.
export function makePropDraws(visual, propBatches) {
  const candidates=new Map(), draws=[];
  for(const b of propBatches) for(const g of b.groups){
    const m=g.mesh,mat=m.material;
    if(Array.isArray(mat)||mat.transparent||!mat.depthWrite||!mat.depthTest||mat.displacementMap||
      mat.blending!==THREE.NormalBlending||m.renderOrder||m.morphTexture||m.instanceColor||
      m.geometry.morphAttributes.position?.length)continue;
    const key=[m.geometry.uuid,mat.uuid,m.castShadow,m.receiveShadow,m.layers.mask,m.userData.brDiagKind].join('|');
    if(!candidates.has(key))candidates.set(key,[]);
    candidates.get(key).push(g);
  }
  for(const entries of candidates.values()){
    if(entries.length<2)continue;
    const m=entries[0].mesh,capacity=entries.reduce((n,g)=>n+g.mesh.instanceMatrix.count,0);
    const draw=new THREE.InstancedMesh(m.geometry,m.material,capacity);
    draw.name='BR2CombinedPropDraw';draw.frustumCulled=false;draw.visible=false;draw.count=0;
    draw.castShadow=m.castShadow;draw.receiveShadow=m.receiveShadow;draw.layers.mask=m.layers.mask;
    draw.userData.brDiagKind=m.userData.brDiagKind;
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);visual.add(draw);
    const d={draw,last:new Int32Array(capacity).fill(-1),count:0,dirty:false};draws.push(d);
    let base=0;for(const g of entries){g.combined=d;g.combinedBase=base;base+=g.mesh.instanceMatrix.count;g.mesh.removeFromParent();}
  }
  return {
    begin(){for(const d of draws){d.count=0;d.dirty=false;}},
    add(g,source){
      const d=g.combined,matrices=d.draw.instanceMatrix.array;
      for(let j=0;j<g.count;j++){
        const i=g.subset[j],dst=d.count++,key=g.combinedBase+i;
        if(d.last[dst]===key)continue;
        const o=i*16,t=dst*16;
        for(let k=0;k<16;k++)matrices[t+k]=source[o+k];
        d.last[dst]=key;d.dirty=true;
      }
    },
    end(){for(const d of draws){const {draw,count}=d;draw.visible=count>0;draw.count=count;
      if(d.dirty&&count){draw.instanceMatrix.clearUpdateRanges();draw.instanceMatrix.addUpdateRange(0,count*16);draw.instanceMatrix.needsUpdate=true;}
    }},
    dispose(){for(const {draw} of draws)draw.dispose();},
  };
}
