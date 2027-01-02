import * as THREE from 'three';
import { A } from './assets.js';
import { liteMaterial } from './br2-lite.js';
import { stageRigidCarMerges } from './rigid-wreck-merge.js';

import { SQUAD_ARENAS } from './squad-arenas.js';

export function composeCrossroads(id) {
  const profile=SQUAD_ARENAS[id];
  const {w,h,feature,small}=profile, sx=w/90, sz=h/64;
  const scene = new THREE.Group(), collision = new THREE.Group();
  const collider = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  function addCollision(root) {
    const solid = root.clone(true);
    solid.traverse(o=>{if(o.isMesh)o.material=collider;});
    collision.add(solid);
  }
  const M = (c, r = .9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  const yardM = M(profile.accent), roadM = M(0x9ca0a0);
  const tiled = (key, tint, rough = .92, metal = 0) => {
    const t = A.data['arena_tex_' + key]; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: rough, metalness: metal });
  };
  const bagM = tiled('burlap', 0xe6d3a3);
  const contM = { B: tiled('container', 0x6685c2, .6, 0), R: tiled('container', 0xc46658, .6, 0), G: tiled('container', 0x7fae72, .6, 0), O: tiled('container', 0xd99a4e, .6, 0) };

  function box(w, h, d, mat, x, z, ry = 0, y = h / 2, tile = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile > 0) {
      // World-scale UVs per face so tiled textures keep their density on any box size.
      // BoxGeometry face order: +x,-x (d x h), +y,-y (w x d), +z,-z (w x h).
      const uv = g.getAttribute('uv');
      const dims = [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
      for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
      }
    }
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true;
    scene.add(m); addCollision(m); return m;
  }

  // All three surfaces share world-space UVs, keeping the asphalt cross seamless.
  const decalCache = new Map(); // stacked decal layers get polygonOffset so they cannot z-fight (review F16)
  function decalMat(mat, y) {
    const key = mat.uuid + '@' + y;
    if (!decalCache.has(key)) {
      const m = mat.clone();
      m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -Math.max(2, Math.round(y * 1000));
      decalCache.set(key, { m, base: mat });
    }
    return decalCache.get(key).m;
  }
  function surface(w, d, tess, y, mat, x=0, z=0) {
    if (y > 0) mat = decalMat(mat, y);
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv'), pos = g.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / tess, -pos.getZ(i) / tess);
    const o = new THREE.Mesh(g, mat);
    o.position.set(x,y,z); o.receiveShadow = true; if (y > 0) o.renderOrder = 1; scene.add(o);
  }
  surface(320, 320, 4.9, 0, yardM);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(w,h).rotateX(-Math.PI/2), collider);
  collision.add(ground);
  if(feature==='cross'){
    surface(w,7,2.65,.03,roadM);surface(8,h,2.65,.04,roadM);
  } else if(feature==='rail') {
    surface(w,13,2.65,.03,roadM,0,-13);surface(w,13,2.65,.03,roadM,0,13);
    const steel=M(0x655953),stripe=M(0x916344);
    for(const z of [-15.6,-10.4,10.4,15.6])surface(w,.19,2.8,.059,steel,0,z);
    for(const z of [-13,13])for(let x=-54;x<=54;x+=4)surface(.22,6.1,2,.045,stripe,x,z);
  } else if(feature==='quay') {
    surface(w,11,2.65,.03,roadM,0,-22);surface(w,11,2.65,.03,roadM,0,22);
    const cl=h/2-15;surface(14,cl,2.65,.034,roadM,0,-(15+cl/2));surface(14,cl,2.65,.034,roadM,0,15+cl/2);
    // The pool is a real basin: stone floor below grade, rim ring, translucent water on top.
    surface(31,28,3,.012,M(0x3d5a55),0,0); // pool floor, 4cm under the yard plane look
    const rimM=tiled('concrete',0x7e918c);
    box(32.6,.16,.7,rimM,0,-14.35,0,.08,.7);box(32.6,.16,.7,rimM,0,14.35,0,.08,.7);
    box(.7,.16,28,rimM,-15.85,0,0,.08,.7);box(.7,.16,28,rimM,15.85,0,0,.08,.7);
    const waterM=new THREE.MeshStandardMaterial({color:0x5e968e,roughness:.25,metalness:0,transparent:true,opacity:.82});
    surface(30.6,27.6,3,.05,waterM,0,0);
  } else if(feature==='modern') {
    const rd=6,off=4,eo=h/2-off-rd/2,no=w/2-off-rd/2;
    surface(w,rd,2.65,.03,roadM,0,-eo);surface(w,rd,2.65,.03,roadM,0,eo);
    surface(rd,h-2*(off+rd),2.65,.035,roadM,-no,0);surface(rd,h-2*(off+rd),2.65,.035,roadM,no,0);
  } else {
    surface(12,h,2.65,.03,roadM);
    const soil=M(0xc29a67);soil.map=A.data.arena_tex_dust;soil.map.wrapS=soil.map.wrapT=THREE.RepeatWrapping;
    for(const z of [-24,-15,-6,6,15,24])surface(82,2.5,3,.04,soil,0,z);
  }

  // central warehouse: real recovered building (Wharf Hall, worn concrete)
  for (const [mat, key] of [[yardM,'arena_tex_'+profile.ground],[roadM,'arena_tex_road']]) {
    mat.map = A.data[key];
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
  }
  // Modern arena: one cooler grey concrete surface everywhere - yard, road ring and outer band.
  if(feature==='modern'){
    // Plain cool concrete: the arena texture reads as timber decking at eye level, so drop it.
    yardM.map=null; yardM.color.setHex(0x848a8d); yardM.roughness=.95; yardM.needsUpdate=true;
    roadM.map=null; roadM.color.setHex(0x757a7d); roadM.roughness=.95; roadM.needsUpdate=true;
    for(const {m,base} of decalCache.values()) if(base===roadM){ m.map=null; m.color.setHex(0x757a7d); m.needsUpdate=true; }
  }
  // Road maps are assigned after the strips are built: push them into the decal clones too.
  for (const { m, base } of decalCache.values()) if (base.map && m.map !== base.map) { m.map = base.map; m.needsUpdate = true; }
  const full = new URLSearchParams(location.search).has('crossroadsfull');
  const plaster = A.data.arena_tex_plaster;
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;
  const wallMaterial = new THREE.MeshStandardMaterial({map:plaster,color:0xffead2,roughness:.94});
  const vv=new THREE.Vector3(),nv=new THREE.Vector3(),nm=new THREE.Matrix3();
  function wornPlaster(root) {
    root.updateWorldMatrix(true,true);
    root.traverse(o=>{
      if(!o.isMesh || !/^plaster(?:_light)?$/i.test(o.material?.name || ''))return;
      const pos=o.geometry.getAttribute('position'),norm=o.geometry.getAttribute('normal');
      if(!pos||!norm)return;
      const uv=new Float32Array(pos.count*2);nm.getNormalMatrix(o.matrixWorld);
      for(let i=0;i<pos.count;i++){
        vv.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);nv.fromBufferAttribute(norm,i).applyNormalMatrix(nm);
        uv[2*i]=(Math.abs(nv.x)>Math.abs(nv.z)?vv.z:vv.x)/2.1;
        uv[2*i+1]=vv.y/2.1;
      }
      // Only visual UVs are copied. Positions, indices, and collision stay exact.
      const g=new THREE.BufferGeometry();for(const [name,attr] of Object.entries(o.geometry.attributes))g.setAttribute(name,attr);
      g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(o.geometry.index);
      g.groups=o.geometry.groups.map(v=>({...v}));g.drawRange={...o.geometry.drawRange};
      g.boundingBox=o.geometry.boundingBox;g.boundingSphere=o.geometry.boundingSphere;
      o.geometry=g;o.material=wallMaterial;
    });
  }
  function building(asset, tx, tz, tw, td, yaw=0) {
    const key = 'br2_st_' + asset;
    const o = A.gltf[key].scene.clone(true);
    const b = new THREE.Box3().setFromObject(o);
    const size = b.getSize(new THREE.Vector3());
    o.scale.setScalar(Math.min(tw / size.x, td / size.z));
    o.rotation.y=yaw;
    const b2 = new THREE.Box3().setFromObject(o);
    const c = b2.getCenter(new THREE.Vector3());
    o.position.set(tx - c.x, -b2.min.y, tz - c.z);
    scene.add(o); addCollision(o);wornPlaster(o);
  }
  const structures={
    cross:[['Wharf-Hall-worn-concrete',0,-4,17,9.5],['house-wood',-27,-14,11,8.5],['Saltcourt-House',27,-14,11,8.5],['Breakwater-Cottage',-27,14,11,8.5],['Tidehouse',27,14,11,8.5]],
    rail:[['Tideway-Service',-30,-25,17,10],['Tideway-Service',30,25,17,10,Math.PI],['Farmstead-Barn',0,0,20,15,Math.PI/2],['Portside-Provisions',-27,24,12,10],['Portside-Provisions',27,-24,12,10,Math.PI]],
    quay:[['Beacon-House',-32,-16,13,11],['Beacon-House',32,16,13,11,Math.PI],['Portside-Provisions',-30,22,15,12],['Portside-Provisions',30,-22,15,12,Math.PI],['Brinehook-Fishing-Shack',0,23,14,11],['Cliffgate-Watchtower',0,-32,12,9]],
    orchard:[['Farmstead-Barn',-28,-19,17,13],['Farmstead-Barn',28,19,17,13,Math.PI],['house-wood',-28,19,12,11],['Breakwater-Cottage',28,-19,12,11,Math.PI],['Farmstead-Silo',0,0,8,8]],
    modern:[],
  }[feature];
  for(const [asset,x,z,bw,bd,yaw] of structures)building(asset,feature==='cross'?x*sx:x,feature==='cross'?z*sz:z,bw,bd,yaw);

  // Modern Saltbreak-style buildings: pale concrete, big dark-framed windows, flat overhanging roofs.
  if(feature==='modern'){
    const wallA=tiled('plaster',0xe9e7e0,.92), wallB=tiled('plaster',0xd7d5cd,.92), concM=new THREE.MeshStandardMaterial({color:0x8a9094,roughness:.95,metalness:0});
    const glassM=new THREE.MeshStandardMaterial({color:0x4a677a,roughness:.06,metalness:.92});
    const frameM=new THREE.MeshStandardMaterial({color:0x3b444b,roughness:.5,metalness:.4});
    const roofM=new THREE.MeshStandardMaterial({color:0x9ea2a2,roughness:.88,metalness:.04});
    const mb=(mat,w,h,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;};
    const win=(x,y,z,w,h,d,axis)=>{ // dark frame + glass pane proud of the wall
      const t=0.16, fw=0.14;
      if(axis==='z'){ mb(frameM,w+fw*2,h+fw*2,t,x,y,z); mb(glassM,w,h,t+0.06,x,y,z+0.001);
        for(const u of [-w/3,w/3]) mb(frameM,0.11,h,t+0.1,x+u,y,z+0.002); }
      else { mb(frameM,t,h+fw*2,w+fw*2,x,y,z); mb(glassM,t+0.06,h,w,x+0.001,y,z);
        for(const u of [-w/3,w/3]) mb(frameM,t+0.1,h,0.11,x+0.002,y,z+u); }
    };
    const block=(x,z,bw,bd,floors,fh,tint,baseH=0.45)=>{
      const h=floors*fh, top=baseH+h, wall=tint?wallB:wallA;
      box(bw,h,bd,wall,x,z,0,baseH+h/2);
      box(bw+0.6,baseH,bd+0.6,concM,x,z,0,baseH/2);
      box(bw+1.5,0.35,bd+1.5,roofM,x,z,0,top+0.175);
      for(let f=0;f<floors;f++){
        const cy=baseH+f*fh+fh*0.52, wh=Math.min(fh*0.55,2.6), ww=bw*0.72, wd=bd*0.72;
        win(x,cy,z+bd/2+0.02,ww,wh,0.1,'z'); win(x,cy,z-bd/2-0.02,ww,wh,0.1,'z');
        win(x+bw/2+0.02,cy,z,wd,wh,0.1,'x'); win(x-bw/2-0.02,cy,z,wd,wh,0.1,'x');
      }
      return top;
    };
    // tower: 4 floors + glass-topped lantern
    const th=block(0,-11.5,7,7,4,4,1,2.2);
    mb(glassM,5.6,2.2,5.6,0,th+1.45,-11.5); mb(frameM,6.6,0.3,6.6,0,th+0.35,-11.5); mb(concM,7.6,0.35,7.6,0,th+2.75,-11.5);
    block(-14,-10,11,9,2,3.6,0);
    block(14,-10,11,9,2,3.6,1);
    block(-14,10,11,9,2,3.6,1);
    block(14,10,11,9,2,3.6,0);
    block(0,9.5,11,6,1,3.6,0);
    // outside stairs: straight flight up the east face of the west building to a raised stoop
    for(let i=0;i<5;i++) box(0.62,0.36*(i+1),2.6,concM,-9.1-0.62*(4-i),-10,0,0.18*(i+1),1.2);
    box(1.9,1.8,2.6,concM,-8.4,-10,0,0.9,1.2);
    box(2.6,0.22,3.2,concM,-8.4,-10,0,2.15,1.2);
    // low concrete cover walls
    const lowM=new THREE.MeshStandardMaterial({color:0x7f868a,roughness:.92,metalness:0});
    for(const [x,z,len,ry] of [[-7,-3,5,0],[7,-3,5,0],[0,-6,4,1.57],[-10,3,4,1.57],[10,3,4,1.57],[0,15,6,0]]) box(len,1.05,0.45,lowM,x,z,ry,0.525,1.2);
  }

  // containers 6x2.4 footprint, 2.6 tall, CC0 corrugated steel (KTX2), tinted per color
  const conts = [[-16, -8, 'B', .3], [-11, 9, 'R', -.2], [11, -9, 'G', .15], [17, 9, 'O', -.35], [-28, 4, 'R', .5], [28, -3, 'B', -.45], [-1, -19, 'O', .1], [1, 19, 'G', -.1]];
  const covers = feature==='modern' ? [] : feature==='cross' ? conts.map(([x,z,c,r])=>[x*sx,z*sz,c,r,6]) : feature==='rail' ?
    [[-34,-13,'R',0,12],[-15,-13,'O',0,14],[14,-13,'R',0,12],[33,-13,'G',0,12],[-33,13,'G',0,12],[-14,13,'R',0,12],[15,13,'O',0,14],[34,13,'R',0,12]] : feature==='quay' ?
    [[-17,-14,'B',1.57,7],[17,14,'B',1.57,7],[-14,17,'G',.15,6],[14,-17,'G',.15,6],[-34,3,'O',.4,6],[34,-3,'O',.4,6]] : [];
  // Shipping container: one merged mesh per container (single draw call), corrugated body,
  // protruding side ribs, corner posts, top/bottom rails, and a door end with lock rods.
  function tileUV(g, w, h, d, tile) {
    const uv = g.getAttribute('uv');
    const dims = [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
    }
  }
  function mergedBoxes(parts) {
    const geos = parts.map(([w,h,d,x,y,z,tile]) => {
      const g = new THREE.BoxGeometry(w,h,d);
      if (tile) tileUV(g,w,h,d,tile);
      const ng = g.toNonIndexed(); ng.translate(x,y,z); g.dispose(); return ng;
    });
    const out = new THREE.BufferGeometry();
    for (const a of ['position','normal','uv']) {
      const size = a === 'uv' ? 2 : 3;
      const tot = geos.reduce((n,g) => n + g.getAttribute(a).count, 0);
      const m = new Float32Array(tot * size); let o = 0;
      for (const g of geos) { m.set(g.getAttribute(a).array, o); o += g.getAttribute(a).array.length; }
      out.setAttribute(a, new THREE.BufferAttribute(m, size));
    }
    geos.forEach(g=>g.dispose());
    return out;
  }
  const contGeoCache = new Map();
  function containerGeo(len) {
    if (contGeoCache.has(len)) return contGeoCache.get(len);
    const parts = [[len - .06, 2.42, 2.26, 0, 1.3, 0, 1.3]];   // body, dense corrugation
    for (const ex of [-1,1]) for (const ez of [-1,1])
      parts.push([.2, 2.62, .2, ex*(len/2 - .1), 1.31, ez*1.11]);               // corner posts
    const n = Math.max(4, Math.round((len - .6) / .62));
    for (let i = 1; i < n; i++) {
      const x = -len/2 + (len/n) * i;
      for (const ez of [-1,1]) parts.push([.14, 2.3, .08, x, 1.32, ez*(1.13 + .045)]); // side ribs
    }
    for (const y of [2.54, .08]) parts.push([len, .16, 2.42, 0, y, 0]);           // top/bottom rails
    parts.push([.06, 2.34, .12, len/2 + .015, 1.31, 0]);                            // door split bar
    for (const z of [-.82, -.32, .32, .82]) parts.push([.07, 2.3, .07, len/2 + .03, 1.31, z]); // lock rods
    const g = mergedBoxes(parts);
    contGeoCache.set(len, g);
    return g;
  }
  for (const [x, z, c, r, len] of covers) {
    const m = new THREE.Mesh(containerGeo(len), contM[c]);
    m.position.set(x, 0, z); m.rotation.y = r;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const col = new THREE.Mesh(new THREE.BoxGeometry(len, 2.6, 2.4), collider);
    col.position.set(x, 1.3, z); col.rotation.y = r; collision.add(col);
  }

  // sandbag lines
  const bags = [[-10, -14, .2], [10, 14, .2], [-19, 12, -.3], [19, -12, -.3], [-32, -13, .1], [32, 13, .1]];
  if(feature==='cross') for(const [x,z,r] of bags)box(8,1.1,1.2,bagM,x*sx,z*sz,r,.55,1.2);
  if(feature==='rail')for(const [x,z] of [[-37,0],[-11,-25],[11,25],[37,0]])box(9,1.45,2.2,tiled('concrete',0x9d938f),x,z,.25,1.45/2,2);
  if(feature==='quay')for(const z of [-14,14])for(const x of [-8,8])box(12,1.2,1.35,tiled('concrete',0xa9b8b2),x,z,0,.6,2);
  if(feature==='orchard')for(const z of [-24,-15,-6,6,15,24])for(const x of [-17,17])box(15,.86,1.38,tiled('planks',0xffffff),x,z,0,.43,1.5);
  if(feature==='modern'){const barM=new THREE.MeshStandardMaterial({color:0x8a9094,roughness:.95,metalness:0});for(const [x,z] of [[-19,0],[19,0],[-19,-4],[19,4]])box(5,.95,1.1,barM,x,z,.15,.475,1.2);}
  if(feature==='cross'&&!small)for(const [x,z] of [[-45,-6],[45,6],[-14,29],[14,-29]])box(6,.98,1.25,bagM,x,z,.45,.49,1.2);

  // boundary: low ridge so the arena reads enclosed
  for (const [rw, rd, rx, rz] of [[w+2,2,0,-h/2-1],[w+2,2,0,h/2+1],[2,h+4,-w/2-1,0],[2,h+4,w/2+1,0]])
    { box(rw, 2.2, rd, tiled('concrete',feature==='modern'?0x8f9496:feature==='quay'?0x8fa5a6:feature==='rail'?0x8a8282:feature==='orchard'?0xa3906d:0xa5947e), rx, rz, 0, 1.1, 3);
      const stop = new THREE.Mesh(new THREE.BoxGeometry(rw,8,rd),collider);stop.position.set(rx,4,rz);collision.add(stop); }

  // spawn pads
  for (const [x, c] of [[-w/2+7,0x3b82f6],[w/2-7,0xef4444]]) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(10, 22),
      new THREE.MeshStandardMaterial({ color: c, roughness: .6, transparent: true, opacity: .13 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(x, .06, 0); scene.add(pad);

  }

  // props from the real game assets
  if(feature!=='modern'){ const t = A.gltf.br2_prop_tree.scene;
    const spots = [];
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 42; i++) {
      const x=(rnd()-.5)*(w+40),z=(rnd()-.5)*(h+36);
      if (Math.abs(x)<w/2-3 && Math.abs(z)<h/2-2 && rnd() < .7) continue; // keep the arena clear
      if (Math.abs(x) < 8 || Math.abs(z) < 6 || (Math.abs(x)>w/2-12 && Math.abs(x)<w/2+1 && Math.abs(z)<13)) continue;                  // keep roads clear
      if(feature==='rail'&&Math.abs(z)<h/2 || feature==='quay'&&Math.abs(z)<h/2-5)continue;
      spots.push([x,z]);
    }
    if(feature==='orchard')for(const z of [-24,-15,15,24])for(const x of [-9,9])spots.push([x,z]);
    for (const [x, z] of spots) {
      const c = t.clone(true);
      const k = .8 + rnd() * .8;
      c.scale.setScalar(k); c.position.set(x, 0, z); c.rotation.y = rnd() * 6.28;
      c.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      scene.add(c);
      if (Math.abs(x)<w/2 && Math.abs(z)<h/2) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.34*k,.45*k,2.7,7), collider);
        post.position.set(x,1.35,z); collision.add(post);
      }
    }
  }
  if(feature!=='modern'){ const r = A.gltf.br2_prop_rock.scene;
    // Recovered rock ships a very light granite map; tint it down so it reads as rock from play distance.
    let rockSrc=null;r.traverse(o=>{if(!rockSrc&&o.isMesh)rockSrc=o.material;});
    const arenaRock=rockSrc.clone();arenaRock.color.setHex(0xb3aca4);
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 10; i++) {
      const c = r.clone(true);
      c.traverse(o=>{if(o.isMesh)o.material=arenaRock;});
      c.scale.setScalar(.5 + rnd());
      c.position.set((rnd()-.5)*(w+30),0,(rnd()-.5)*(h+26));
      if (Math.abs(c.position.x)<w/2-5 && Math.abs(c.position.z)<h/2-4) c.position.x += 50;
      if (Math.abs(c.position.x)>w/2-12 && Math.abs(c.position.x)<w/2+2 && Math.abs(c.position.z)<13) c.position.x += Math.sign(c.position.x)*10;
      c.traverse(o => { if (o.isMesh) o.castShadow = true; });
      scene.add(c);
      if (Math.abs(c.position.x)<w/2+1 && Math.abs(c.position.z)<h/2+1) addCollision(c);
    }
  }
  if(profile.truck){ const c=A.gltf.car_truck70.scene.clone(true);
    const b = new THREE.Box3().setFromObject(c);
    const size = b.getSize(new THREE.Vector3());
    const k = 4.2 / Math.max(size.x, size.z);
    c.scale.setScalar(k);
    c.position.set(1.5, .1, 1.5); c.rotation.y = .5;
    c.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(c);
    if(profile.truck&&!new URLSearchParams(location.search).has('truckunbatched')){
      const merged=stageRigidCarMerges(THREE,[{mesh:c,model:c,wheels:[],steering:[],key:'truck70'}]);
      merged.activate(true);
      c.traverse(o=>{if(o.isMesh)o.userData.wreckSurface=true;});
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0,1.55,4.2),collider);
    body.position.set(1.5,.775,1.5);body.rotation.y=.5;collision.add(body);
  }

  if(!full)scene.traverse(o=>{
    if(!o.isMesh||(o.userData.wreckSurface&&new URLSearchParams(location.search).has('truckfull')))return;
    const convert=m=>liteMaterial(m,true);
    o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
  });
  return {visual:scene, collision};
}
