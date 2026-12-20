// Two original small-mode arenas. Model and collision are generated together;
// their shapes, surface textures and art are independent of recovered maps.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/utils/BufferGeometryUtils.js';

const specs={
  echoGallery:{label:'ECHO GALLERY',w:52,h:38,sky:0xc4b5d8,light:0xffe2bc,compactLayout:true},
  moonwell:{label:'MOONWELL',w:52,h:42,sky:0x254658,light:0x8acfda,compactLayout:true},
};
export const compactProfiles=specs;
export const COMPACT_KEYS=[];

function noiseTexture(hex) {
  const cv=document.createElement('canvas');cv.width=cv.height=64;
  const cx=cv.getContext('2d'), img=cx.createImageData(64,64);
  let seed=319;
  for(let i=0;i<4096;i++){
    seed=(1664525*seed+1013904223)>>>0;
    const light=.77+(seed>>>24)/1140;
    img.data.set([Math.round(((hex>>16)&255)*light),Math.round(((hex>>8)&255)*light),Math.round((hex&255)*light),255],i*4);
  }
  cx.putImageData(img,0,0);const tex=new THREE.CanvasTexture(cv);
  tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return tex;
}

const palettes={
  echoGallery:{paper:0xf2e4d4,stone:0xb29bad,blue:0x544977,metal:0xc09555,ink:0x302642,light:0xffdc80,glass:0xef9869,violet:0x8f5be6},
  moonwell:{paper:0x687f82,stone:0x4a656b,blue:0x2a6270,metal:0x637b70,ink:0x283906,light:0x9ee5d5,glass:0x81dddf,violet:0x8c85da},
};
const shared=new Map();
function materials(id){
  if(shared.has(id))return shared.get(id);
  const p=palettes[id],m={};
  for(const name of ['paper','stone','blue','metal','ink'])m[name]=new THREE.MeshStandardMaterial({map:noiseTexture(p[name]),roughness:.9,side:THREE.DoubleSide});
  for(const name of ['light','glass','violet'])m[name]=new THREE.MeshStandardMaterial({color:p[name],emissive:p[name],emissiveIntensity:id==='echoGallery'?.2:.33,roughness:.5,metalness:.17,side:THREE.DoubleSide});
  m.water=new THREE.MeshStandardMaterial({color:0x1f8c9f,emissive:0x12556c,emissiveIntensity:.55,roughness:.34,metalness:.2,transparent:true,opacity:.68,depthWrite:false,side:THREE.DoubleSide});
  shared.set(id,m);return m;
}
export function composeCompact(id){
  const {label,w,h}=specs[id],visual=new THREE.Group(),collision=new THREE.Group(),mats=materials(id),buckets={};
  visual.name=label;
  const hidden=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  function m(g,tag,hit){
    // Three's three primitives all arrive with indices for batching; our
    // custom surfaces use indexed quads as well.
    (buckets[tag]??=[]).push(g);if(hit)collision.add(new THREE.Mesh(g.clone(),hidden));
  }
  function box(tag,x,z,a,b,c,y=0,angle=0,hit=true){
    const g=new THREE.BoxGeometry(a,b,c),uv=g.getAttribute('uv'),dims=[[c,b],[c,b],[a,c],[a,c],[a,b],[a,b]];
    for(let i=0;i<uv.count;i++){const [u,v]=dims[Math.floor(i/4)];uv.setXY(i,uv.getX(i)*u/2,uv.getY(i)*v/2);}
    m(g.rotateY(angle).translate(x,y+b/2,z),tag,hit);
  }
  function cylinder(tag,x,z,y,r0,r1,l,n=10,hit=true){
    m(new THREE.CylinderGeometry(r0,r1,l,n).translate(x,y+l/2,z),tag,hit);
  }
  function slab(tag,x1,z1,y1,x2,z2,y2,b,hit=true){
    const h=Math.hypot(x2-x1,z2-z1),dx=(z2-z1)*b/(2*h),dz=-(x2-x1)*b/(2*h);
    const g=new THREE.BufferGeometry();g.setIndex([0,2,1,0,3,2]);
    g.setAttribute('position',new THREE.Float32BufferAttribute([x1-dx,y1,z1-dz,x1+dx,y1,z1+dz,x2+dx,y2,z2+dz,x2-dx,y2,z2-dz],3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,b/2,0,b/2,h/2,0,h/2],2));g.computeVertexNormals();m(g,tag,hit);
  }
  function rail(tag,x1,z1,x2,z2,y,t=.18,ht=.67,hit=true){
    const d=Math.hypot(x2-x1,z2-z1),a=-Math.atan2(z2-z1,x2-x1);
    box(tag,(x1+x2)/2,(z1+z2)/2,d,ht,t,y,a,hit);
  }
  function crystal(x,z,y,r,l,a){
    const g=new THREE.OctahedronGeometry(1,0);g.scale(r,l,r*.72);g.rotateZ(a);g.translate(x,y+l*.75,z);
    // Convert the open crystal's non-indexed geometry to indexed triangles.
    g.setIndex(Array.from({length:g.getAttribute('position').count},(_,k)=>k));m(g,'glass',false);
  }
  function ring(tag,x,z,y,r,th,ht,n){
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n,b=2*Math.PI*(i+1)/n;
      rail(tag,x+r*Math.cos(a),z+r*Math.sin(a),x+r*Math.cos(b),z+r*Math.sin(b),y,th,ht,false);
    }
  }
  function cutRock(tag,x,z,r,h,seed){
    const g=new THREE.CylinderGeometry(r*.68,r,h,7,2),v=g.getAttribute('position');
    for(let i=0;i<v.count;i++){
      const vx=v.getX(i),vy=v.getY(i),vz=v.getZ(i),a=Math.atan2(vz,vx);
      const f=1+.18*Math.cos(a*3+seed)+.12*Math.sin(a*5+seed*.7);
      v.setXYZ(i,vx*f+vy*.10*Math.cos(seed),vy+.57*Math.cos(a*2+seed),vz*f+vy*.12*Math.sin(seed));
    }
    g.computeVertexNormals();m(g.translate(x,h/2-.65,z),tag,false);
  }
  function moonPool(){
    const poly=[[-14,-9.5],[-11.6,-13.4],[-6.9,-12.7],[-2.4,-13.8],[6.4,-12.9],[11.0,-11.1],[14,-7.8],[13.2,-1.2],[14.0,5.6],[11.7,12.9],[6.25,12.5],[.6,13.8],[-6.3,13.0],[-11.3,11.1],[-14.0,6.9],[-12.8,1.8]];
    const shape=new THREE.Shape();shape.moveTo(...poly[0]);for(let i=1;i<poly.length;i++)shape.lineTo(...poly[i]);shape.closePath();
    const g=new THREE.ShapeGeometry(shape);g.rotateX(Math.PI/2).translate(0,-.49,0);m(g,'water',false);
    for(let j=0;j<poly.length;j++){
      const [x,z]=poly[j],[u,v]=poly[(j+1)%poly.length];
      rail('glass',x,z,u,v,-.493,.16,.009,false);
    }
  }
  function invisibleBox(x,z,a,b,c){const hit=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),hidden);hit.position.set(x,b/2-1,z);collision.add(hit);}
  if(id==='echoGallery'){
    // Sunlit museum with a curved central exhibit, open lower circuit, and
    // a genuine second lane. Each balcony has a ramp at both ends.
    slab('paper',-27,0,0,27,0,0,39);
    for(const [name,r] of [['metal',7.35],['blue',8.0],['metal',12.5]])ring(name,0,0,.011,r,.115,.017,36);
    for(const s of [-1,1]) {
      const z=s*14;
      box('stone',0,z,24,.36,6.4,2.8);
      rail('metal',-12,z-s*3.1,12,z-s*3.1,3.16,.12,.71);
      rail('stone',-12,z+s*3.15,12,z+s*3.15,3.16,.17,.75);
      slab('paper',s*22,z,0,s*12,z,3.16,5.4);
      slab('paper',-s*12,z,3.16,-s*22,z,0,5.4);
      // Four sculptural supports per side stay off the center walkways.
      for(const x of [-10,-3.6,3.6,10]){
        cylinder('paper',x,z+s*2.7,0,.49,.72,3.04,12);
        cylinder('metal',x,z+s*2.7,2.86,.74,.58,.28,12,true);
      }
      // Big side walls with light frames and triangular stained-glass inserts.
      box('blue',0,s*19.6,54,6.9,1.05,0,0,false);
      box('paper',0,s*19.0,54,.23,.5,4.65,0,false);
      for(const x of [-17,-8.5,0,8.5,17]){
        box('stone',x,s*18.93,4.4,3.85,.18,2.18,0,false);
        box('ink',x,s*18.79,3.9,3.39,.1,2.42,0,false);
        for(let j=-1;j<=1;j++)box(j===0?'glass':'violet',x+j*1.16,s*18.72,.95,2.6-j*j*.48,.06,2.74,0,false);
        box('light',x,s*18.66,3.55,.06,.03,3.48,0,false);
        cylinder('paper',x,s*18.3,0,.32,.4,6.8,10);
      }
      // Open arches and a perimeter roof frame keep the sky overhead.
      for(const x of [-18,-9,0,9,18])box('paper',x,s*11.75,.52,.28,15,6.7,0,false);
      box('metal',0,s*4.23,50,.18,.31,6.63,0,false);
      box('stone',0,s*17.65,54,.42,2.8,7.0,0,false);
      box('ink',0,s*15.6,53,.22,7.15,7.19,0,false);
      for(const x of [-18,0,18])box('light',x,s*13.7,2.2,.06,1.1,7.10,0,false);
      cylinder('stone',s*11.1,-s*5.4,0,1.4,2.05,1.25,12);
      cylinder('stone',s*14.5,s*5.6,0,1.35,1.75,1.11,12);
      crystal(s*14.5,s*5.6,1.34,.68,.78,s*.22);
    }
    // A center drum splits sightlines; openings on both sides still connect.
    cylinder('blue',0,0,0,3.07,3.68,1.03,22);
    cylinder('stone',0,0,1.03,2.33,2.82,1.77,18);
    ring('metal',0,0,2.72,2.35,.12,.15,24);
    crystal(0,0,2.98,1.6,1.8,.18);
    for(const x of [-1.48,1.48])crystal(x,0,2.94,.64,.81,x*.16);
    for(const s of [-1,1]){
      box('blue',s*26.4,0,.9,5.5,39,0,0,false);
      box('metal',s*26.0,0,.13,.15,38,3.3,0,false);
    }
  }else{
    // Limestone grotto: lower flooded floor, raised broken shelf, and two
    // navigable narrow crossings. Nothing uses placed asset-pack props.
    slab('stone',-27,0,-.72,27,0,-.72,43);
    moonPool();
    for(const s of [-1,1]){
      // Dry spawn shelves. Broad ramps continue into the walkable basin.
      box('paper',s*20.25,0,13.5,.72,43,-.72);
      slab('stone',s*13.5,0,0,s*10.1,0,-.72,23.2);
      const z=s*9;
      slab('metal',s*13.5,z,0,s*10,z,.44,4.65);
      box('stone',0,z,20,.25,4.65,.19);
      slab('metal',-s*10,z,.44,-s*13.5,z,0,4.65);
      for(const x of [-8,-4,0,4,8])cylinder('blue',x,z,-.72,.48,.86,.94,9);
      rail('metal',s*3,z+s*2.23,s*9.7,z+s*2.23,.44,.23,.65);
      rail('stone',-s*2,z-s*2.24,-s*8.6,z-s*2.24,.44,.28,.72);
      // Perimeter shelves remain a longer alternative to bridges or the basin.
      box('paper',0,s*16.6,28,.72,9,-.72);
      slab('stone',0,s*12.12,0,0,s*10.68,-.72,27.5);
      for(const [x,z,r,j] of [[6.3,15.0,1.7,0],[1.1,17.7,2.35,1],[10.3,18.1,1.7,2],[-15.0,5.0,1.4,3]]){
        cylinder('stone',s*x,s*z,0,r*.60,r,2.38+j*.25,7);
        crystal(s*(x+.3),s*z,2.08+j*.24,r*.44,1.21,s*.21);
      }
      for(let j=0;j<14;j++){
        const x=-26+j*4,z=s*(20.4+((j*3)%4)*.2);
        cutRock(j%3?'blue':'stone',x,z,2.7+((j*3)%4)*.26,5.45+((j*7)%5)*.68,j*1.29+s*.8);
        if(j%2===0)crystal(x,z-s*1.65,2.5,1.1,2.15,s*.23);
        if(j%2===0)cylinder('blue',x,z,6.4,2.15,1.12,1.6,7,false);
      }
      // The side rock continues above the crystals, rather than floating as
      // separate dark shapes against the upper opening.
      box('blue',0,s*20.65,52,2.1,6.35,6.8,0,false);
      for(const x of [-18,-9,0,9,18])cylinder('stone',x,s*17.4,6.27,2.15,.8,1.42,6,false);
      for(const x of [-8.5,-5.8,5.3,8.3])ring('light',x,s*4.65,-.47,.75,.035,.015,9);
      box('stone',s*26.45,0,1.1,5.8,43,-.6,0,false);
      crystal(s*25,3,0,1.65,2.4,-s*.43);
    }
    cylinder('blue',0,0,-.72,2.3,3.1,2.45,8);
    crystal(0,0,1.75,1.55,2.0,-.26);
    crystal(-1.8,1.5,1.48,.86,1.25,.4);
    crystal(1.9,-.9,1.45,.71,1.45,-.7);
  }
  for(const side of [-1,1]){
    invisibleBox(0,side*(h/2+.7),w+3,10,1.4);
    invisibleBox(side*(w/2+.7),0,1.4,10,h+3);
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(6.5,18).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:side===-1?0x64a8ee:0xdd7d91,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide}));
    pad.position.set(side*(w/2-5.8),.036,0);visual.add(pad);
  }
  for(const [tag,geos] of Object.entries(buckets)){
    if(!geos.length)continue;
    const merged=mergeGeometries(geos), mesh=new THREE.Mesh(merged,mats[tag]);
    if(tag==='water')mesh.renderOrder=1;
    visual.add(mesh);for(const g of geos)g.dispose();
  }
  return {visual,collision};
}
