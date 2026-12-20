export function stageRigidCarMerges(T,cars){
 const pieces=[];
 const matrix=new T.Matrix4(),point=new T.Vector3();
 const makeGeometry=(list,anchor)=>{
  const first=list[0].geometry,keys=Object.keys(first.attributes).sort();
  if(keys.some(k=>!['position','normal','uv','uv1','uv2','color','tangent'].includes(k)))return;
  const supported=g=>{const attrs=Object.keys(g.attributes).sort();return attrs.join()===keys.join()&&keys.every(k=>g.attributes[k].itemSize===first.attributes[k].itemSize)&&g.index&&g.index.count%3===0&&g.drawRange.start===0&&g.drawRange.count===Infinity;};
  if(!list.every(o=>supported(o.geometry)))return;
  const nv=list.reduce((a,o)=>a+o.geometry.attributes.position.count,0), ni=list.reduce((a,o)=>a+o.geometry.index.count,0);
  const out=Object.fromEntries(keys.map(k=>[k,new Float32Array(nv*first.attributes[k].itemSize)])),idx=new Uint32Array(ni);let base=0,it=0;
  const inv=anchor.matrixWorld.clone().invert(),normal=new T.Matrix3();
  for(const o of list){
   const g=o.geometry,m=matrix.multiplyMatrices(inv,o.matrixWorld);if(m.determinant()<=0)return;
   normal.getNormalMatrix(m);
   for(const k of keys){const a=g.attributes[k],dest=out[k],item=a.itemSize;
    for(let i=0;i<a.count;i++){
     const off=(base+i)*item;
     if(k==='position'||k==='normal'||k==='tangent'){
      point.set(a.getX(i),a.getY(i),a.getZ(i));if(k==='position')point.applyMatrix4(m);else if(k==='normal')point.applyNormalMatrix(normal);else point.transformDirection(m);
      dest[off]=point.x;dest[off+1]=point.y;dest[off+2]=point.z;if(item===4)dest[off+3]=a.getW(i);
     }else for(let n=0;n<item;n++)dest[off+n]=a.getComponent(i,n);
    }
   }
   for(let i=0;i<g.index.count;i++)idx[it++]=base+g.index.getX(i);
   base+=g.attributes.position.count;
  }
  const geom=new T.BufferGeometry();for(const k of keys)geom.setAttribute(k,new T.BufferAttribute(out[k],first.attributes[k].itemSize));geom.setIndex(new T.BufferAttribute(idx,1));geom.computeBoundingSphere();return geom;
 };
 for(const car of cars){
  car.mesh.updateWorldMatrix(true,true);const pivot=new Set([...car.wheels,...car.steering].map(x=>x.node)),groups=new Map();
  car.model.traverseVisible(o=>{if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.geometry.groups.length||o.morphTargetInfluences?.length)return;
   const m=o.material;if(Array.isArray(m)||m.transparent||m.transmission||m.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return;
   let a=o.parent;while(a!==car.model&&!pivot.has(a))a=a.parent;
   const key=[a.uuid,m.uuid,o.renderOrder,o.layers.mask,+o.receiveShadow,+o.castShadow,Object.entries(o.geometry.attributes).map(([k,v])=>k+v.itemSize).sort().join(',')].join(':');
   let g=groups.get(key);if(!g)groups.set(key,g={anchor:a,list:[]});g.list.push(o);
  });
  for(const {anchor,list} of groups.values()){
   if(list.length<2)continue;const geom=makeGeometry(list,anchor);if(!geom)continue;
   const o=list[0],m=new T.Mesh(geom,o.material);m.name='Rigid material merge';m.layers.mask=o.layers.mask;m.renderOrder=o.renderOrder;m.receiveShadow=o.receiveShadow;m.castShadow=o.castShadow;m.visible=false;anchor.add(m);pieces.push({m,list,car:car.key});
  }
 }
 return {activate(on){for(const {m,list} of pieces){m.visible=on;for(const x of list)x.visible=!on;}},groups:()=>pieces.map(p=>[p.car,p.list.length,p.m.geometry.index.count/3])};
}
