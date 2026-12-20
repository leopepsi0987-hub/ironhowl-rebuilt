// Two original compact layouts. Coordinates are metres, on a level floor.
// Every cover element is paired by a 180-degree rotation for equal spawn routes.
import * as THREE from 'three';
import { A } from './assets.js';
import { mergeGeometries } from '../../vendor/utils/BufferGeometryUtils.js';

// Each entry: [material, x, z, width, height, depth, yaw, baseY].
const layouts = {
  copperworks: {
    w: 54, h: 36, label:'COPPERWORKS', sky:0xc0aa98, light:0xffc89a,
    floor:0xa09486, wall:0x705b4f, body:0xb35734, trim:0x44535c, stripe:0xc07d36, panel:0xc98b57,
    cover: [
      ['body',-7,-3,9,2.65,2.2,.46], ['body',-13,6.7,5,2.65,2.2,-.24],
      ['wall',-5.8,-10.1,8,1.25,1.2,.11], ['wall',-12.0,-12.9,3.1,1.85,3.2],
      ['trim',-20.2,-12.8,1.5,3.6,1.5], ['trim',-17.9,-14.8,1.5,3.6,1.5],
      ['trim',-19.1,-13.8,4.2,.44,.65,-.72,3.15],
      ['wall',-3.8,13,3.1,1.6,2.1], ['trim',-15.9,.4,2.2,1.35,2.75],
    ],
    paths:[[0,0,48,2.5,.46],[-14,10,16,2.25,-.28],[14,-10,16,2.25,-.28]],
  },
  relayCourt: {
    w: 50, h: 42, label:'RELAY COURT', sky:0xa5c0cd, light:0xd8efff,
    floor:0x7d8a8d, wall:0x526d7c, body:0x5a9096, trim:0x375566, stripe:0x80aaac, panel:0x94c2c8,
    cover: [
      ['body',0,-5.0,14,2.7,1.5], ['body',-6.2,-8.1,1.6,2.7,5.0],
      ['wall',-12.8,-1.2,2.0,2.2,6.2], ['wall',-14.2,8.8,4.2,1.35,2.6,.22],
      ['trim',-10.0,-14.8,2.3,3.8,2.3], ['trim',-3.0,-14.8,2.3,3.8,2.3],
      ['wall',-6.5,-14.8,6.3,.58,1.1,0,3.18], ['body',-1.4,-17.9,3.4,1.9,2.8],
      ['wall',-15.8,-10.4,2.8,1.65,2.6],
    ],
    paths:[[0,0,42,3.5,0],[0,-12.3,39,2.1,0],[0,12.3,39,2.1,0]],
  },
};
export const compactProfiles = Object.fromEntries(Object.entries(layouts).map(([id,p])=>[id,{label:p.label,w:p.w,h:p.h,sky:p.sky,light:p.light,compactLayout:true}]));
export const COMPACT_KEYS = ['arena_tex_concrete','arena_tex_container','arena_tex_road'];

export function composeCompact(id) {
  const p=layouts[id],{w,h}=p, visual = new THREE.Group(), collision = new THREE.Group();
  visual.name=p.label;
  const mats={}, buckets={};
  for(const [tag,hex,tex] of [['floor',p.floor,'road'],['wall',p.wall,'concrete'],['body',p.body,'concrete'],['trim',p.trim,'container'],['stripe',p.stripe,null],['panel',p.panel,'concrete']]) {
    const map=tex?A.data['arena_tex_'+tex]:null;
    if(map) map.wrapS=map.wrapT=THREE.RepeatWrapping;
    mats[tag]=new THREE.MeshStandardMaterial({color:hex,map,roughness:.9,polygonOffset:tag==='stripe',polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    buckets[tag]=[];
  }
  const hidden=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  function directBox(a,b,c,x,y,z,angle) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),hidden);
    mesh.position.set(x,y,z);mesh.rotation.y=angle;collision.add(mesh);
  }
  function box(tag,x,z,a,b,c,angle=0,y=0,hit=true){
    const g=new THREE.BoxGeometry(a,b,c),uv=g.getAttribute('uv');
    const dims=[[c,b],[c,b],[a,c],[a,c],[a,b],[a,b]];
    for(let i=0;i<uv.count;i++){const [u,v]=dims[Math.floor(i/4)];uv.setXY(i,uv.getX(i)*u*.45,uv.getY(i)*v*.45);}
    g.rotateY(angle).translate(x,y+b/2,z);buckets[tag].push(g);
    if(hit)directBox(a,b,c,x,y+b/2,z,angle);
  }
  const base=new THREE.Mesh(new THREE.PlaneGeometry(w,h).rotateX(-Math.PI/2),hidden);collision.add(base);
  box('floor',0,0,w+12,.15,h+12,0,-.15,false);
  for(const [x,z,a,b,angle] of p.paths) {
    // Narrow twin guides rather than bright slabs across the entire walking lane.
    const c=Math.cos(angle),s=Math.sin(angle);
    for(const side of [-1,1]) {
      const d=side*b/2;
      for(let t=-a/2+1;t<a/2-1;t+=3.7) {
        box('stripe',x+c*t+s*d,z-s*t+c*d,2.25,.012,.105,angle,.006,false);
      }
    }
  }
  if(id==='copperworks') {
    // Central refinery baffle closes the direct spawn-to-spawn seam while
    // preserving the two paths around the staggered walls.
    box('body',0,0,3.5,2.75,3.0);
    box('panel',0,0,3.54,.14,3.04,0,2.67,false);
    box('trim',0,0,2.4,.36,2.1,0,2.74);
  }
  for(const sign of [-1,1]) {
    for(const [tag,x,z,a,b,c,angle=0,y=0] of p.cover){
      box(tag,sign*x,sign*z,a,b,c,angle,y);
      if(tag==='body') {
        const ca=Math.cos(angle),sa=Math.sin(angle);
        const panel=(u,v,w,h,d,e)=>box('panel',sign*x+ca*u+sa*v,sign*z-sa*u+ca*v,w,h,d,angle,e,false);
        panel(0,0,a+.025,.1,c+.025,y+b-.16);
        panel(0,0,a+.026,.08,c+.026,y+.31);
        if(a>3) for(const side of [-1,1]) for(let i=-a/2+.4;i<a/2-.2;i+=1.5)
          panel(i,side*(c/2+.011),.085,b-.55,.037,y+.49);
        else for(const side of [-1,1]) for(let i=-c/2+.4;i<c/2-.2;i+=1.35)
          panel(side*(a/2+.011),i,.037,b-.55,.085,y+.49);
      }
    }
    box('wall',0,sign*(h/2+.75),w+3,2.8,1.5,0,0,false);
    box('wall',sign*(w/2+.75),0,1.5,2.8,h+3,0,0,false);
    box('trim',0,sign*(h/2+.75),w+3,.13,1.62,0,2.8,false);
    box('trim',sign*(w/2+.75),0,1.62,.13,h+3,0,2.8,false);
    directBox(w+3,7,1.5,0,3.5,sign*(h/2+.75),0);
    directBox(1.5,7,h+3,sign*(w/2+.75),3.5,0,0);
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(6.5,19).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:sign===-1?0x347ce8:0xda5251,transparent:true,opacity:.24,depthWrite:false}));
    panel.position.set(sign*(w/2-5.8),.032,0);visual.add(panel);
  }
  for(const [tag,geos] of Object.entries(buckets))if(geos.length){const merged=mergeGeometries(geos);visual.add(new THREE.Mesh(merged,mats[tag]));for(const g of geos)g.dispose();}
  return {visual,collision};
}
