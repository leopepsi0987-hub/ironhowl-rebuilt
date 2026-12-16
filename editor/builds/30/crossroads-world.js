import * as THREE from 'three';
import { A } from './assets.js';
import { liteMaterial } from './br2-lite.js';
import { stageRigidCarMerges } from './rigid-wreck-merge.js';

export const CROSSROADS_KEYS = [
  ...['Wharf-Hall-worn-concrete','house-wood','Saltcourt-House','Breakwater-Cottage','Tidehouse'].map(k=>'br2_st_'+k),
  'br2_prop_tree','br2_prop_rock','car_truck70','crossroads_dust','crossroads_road','crossroads_plaster',
];
export function composeCrossroads() {
  const scene = new THREE.Group(), collision = new THREE.Group();
  const collider = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  function addCollision(root) {
    const solid = root.clone(true);
    solid.traverse(o=>{if(o.isMesh)o.material=collider;});
    collision.add(solid);
  }
  const M = (c, r = .9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  const yardM = M(0xe8decc), roadM = M(0x9ca0a0);
  const bagM = M(0xc2ab76);
  const contM = { B: M(0x4e6fa8), R: M(0xb0564a), G: M(0x6f9b62), O: M(0xd08a3e) };

  function box(w, h, d, mat, x, z, ry = 0, y = h / 2) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true;
    scene.add(m); addCollision(m); return m;
  }

  // All three surfaces share world-space UVs, keeping the asphalt cross seamless.
  function surface(w, d, tess, y, mat) {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv'), pos = g.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / tess, -pos.getZ(i) / tess);
    const o = new THREE.Mesh(g, mat);
    o.position.y = y; o.receiveShadow = true; scene.add(o);
  }
  surface(320, 320, 4.9, 0, yardM);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90,64).rotateX(-Math.PI/2), collider);
  collision.add(ground);
  surface(90, 7, 2.65, .03, roadM);
  surface(8, 64, 2.65, .04, roadM);

  // central warehouse: real recovered building (Wharf Hall, worn concrete)
  for (const [mat, key] of [[yardM, 'crossroads_dust'],[roadM, 'crossroads_road']]) {
    mat.map = A.data[key];
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
  }
  const full = new URLSearchParams(location.search).has('crossroadsfull');
  const plaster = A.data.crossroads_plaster;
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
  function building(url, tx, tz, tw, td) {
    const key = 'br2_st_' + url.split('/').pop().replace('.glb','');
    const o = A.gltf[key].scene.clone(true);
    const b = new THREE.Box3().setFromObject(o);
    const size = b.getSize(new THREE.Vector3());
    o.scale.setScalar(Math.min(tw / size.x, td / size.z));
    const b2 = new THREE.Box3().setFromObject(o);
    const c = b2.getCenter(new THREE.Vector3());
    o.position.set(tx - c.x, -b2.min.y, tz - c.z);
    scene.add(o); addCollision(o);wornPlaster(o);
  }
  building('./models/br2/st/Wharf-Hall-worn-concrete.glb', 0, -4, 17, 9.5);
  // 4 houses, one recovered model each for variety
  building('./models/br2/st/house-wood.glb', -27, -14, 11, 8.5);
  building('./models/br2/st/Saltcourt-House.glb', 27, -14, 11, 8.5);
  building('./models/br2/st/Breakwater-Cottage.glb', -27, 14, 11, 8.5);
  building('./models/br2/st/Tidehouse.glb', 27, 14, 11, 8.5);

  // containers 6x2.4 footprint, 2.6 tall, corrugated sides via canvas texture
  function corrugated(base) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const g = cv.getContext('2d');
    const c = new THREE.Color(base);
    for (let x = 0; x < 128; x += 8) {
      const l = .82 + .18 * ((x / 8) % 2);
      g.fillStyle = `rgb(${c.r * 255 * l | 0},${c.g * 255 * l | 0},${c.b * 255 * l | 0})`;
      g.fillRect(x, 0, 8, 64);
    }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 60, 128, 4);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const conts = [[-16, -8, 'B', .3], [-11, 9, 'R', -.2], [11, -9, 'G', .15], [17, 9, 'O', -.35], [-28, 4, 'R', .5], [28, -3, 'B', -.45], [-1, -19, 'O', .1], [1, 19, 'G', -.1]];
  for (const [x, z, c, r] of conts) {
    const col = contM[c].color.getHex();
    const mat = new THREE.MeshStandardMaterial({ map: corrugated(col), roughness: .75 });
    box(6, 2.6, 2.4, mat, x, z, r, 1.3);
  }

  // sandbag lines
  const bags = [[-10, -14, .2], [10, 14, .2], [-19, 12, -.3], [19, -12, -.3], [-32, -13, .1], [32, 13, .1]];
  for (const [x, z, r] of bags) box(8, 1.1, 1.2, bagM, x, z, r, .55);

  // boundary: low ridge so the arena reads enclosed
  for (const [w, d, x, z] of [[100, 2, 0, -33], [100, 2, 0, 33], [2, 68, -46, 0], [2, 68, 46, 0]])
    { box(w, 2.2, d, M(0x6d5b3d), x, z, 0, 1.1);
      const stop = new THREE.Mesh(new THREE.BoxGeometry(w,8,d),collider);stop.position.set(x,4,z);collision.add(stop); }

  // spawn pads
  for (const [x, c] of [[-38, 0x3b82f6], [38, 0xef4444]]) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(10, 22),
      new THREE.MeshStandardMaterial({ color: c, roughness: .6, transparent: true, opacity: .13 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(x, .06, 0); scene.add(pad);

  }

  // props from the real game assets
  { const t = A.gltf.br2_prop_tree.scene;
    const spots = [];
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 42; i++) {
      const x = (rnd() - .5) * 130, z = (rnd() - .5) * 100;
      if (Math.abs(x) < 42 && Math.abs(z) < 30 && rnd() < .7) continue; // keep the arena clear
      if (Math.abs(x) < 8 || Math.abs(z) < 6 || (Math.abs(x)>33 && Math.abs(x)<46 && Math.abs(z)<13)) continue;                  // keep roads clear
      spots.push([x, z]);
    }
    for (const [x, z] of spots) {
      const c = t.clone(true);
      const k = .8 + rnd() * .8;
      c.scale.setScalar(k); c.position.set(x, 0, z); c.rotation.y = rnd() * 6.28;
      c.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      scene.add(c);
      if (Math.abs(x) < 45 && Math.abs(z) < 32) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.34*k,.45*k,2.7,7), collider);
        post.position.set(x,1.35,z); collision.add(post);
      }
    }
  }
  { const r = A.gltf.br2_prop_rock.scene;
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 10; i++) {
      const c = r.clone(true);
      c.scale.setScalar(.5 + rnd());
      c.position.set((rnd() - .5) * 120, 0, (rnd() - .5) * 90);
      if (Math.abs(c.position.x) < 40 && Math.abs(c.position.z) < 28) c.position.x += 50;
      if (Math.abs(c.position.x)>33 && Math.abs(c.position.x)<47 && Math.abs(c.position.z)<13) c.position.x += Math.sign(c.position.x)*10;
      c.traverse(o => { if (o.isMesh) o.castShadow = true; });
      scene.add(c);
      if (Math.abs(c.position.x)<46 && Math.abs(c.position.z)<33) addCollision(c);
    }
  }
  { const c = A.gltf.car_truck70.scene.clone(true);
    const b = new THREE.Box3().setFromObject(c);
    const size = b.getSize(new THREE.Vector3());
    const k = 4.2 / Math.max(size.x, size.z);
    c.scale.setScalar(k);
    c.position.set(1.5, .1, 1.5); c.rotation.y = .5;
    c.traverse(o=>{if(o.isMesh){o.castShadow=true;o.userData.wreckSurface=true;}});
    scene.add(c);
    // Match the recovered paint while cutting static same-material draw calls.
    if(!new URLSearchParams(location.search).has('truckunbatched')){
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
