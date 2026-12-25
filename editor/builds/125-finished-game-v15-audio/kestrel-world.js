import { BRStaticVisuals } from './br2-static-visuals.js';
import { makePropDraws } from './br2-prop-draws.js';
import { makeTerrainClip } from './br2-terrain-clip.js';
import { makeHouseBatches } from './br2-house-batches.js';
import { collectWindows } from './window-crossing.js';
import * as THREE from 'three';
import { A } from './assets.js';
import { useTerrainLayerArrays } from './br2-terrain-array.js';
import { treeDetailGeometries } from './br2-tree-detail.js';
import { LITE, liteConvert } from './br2-lite.js';
const stKey = (name) => 'kestrel_st_' + name.replace(/[^A-Za-z0-9_-]/g, '-');
const TEX_FAMILY = (name) => {
  if (name.startsWith('roof')) return 'roof';
  if (name === 'trim' || name.startsWith('plaster')) return 'plaster';
  if (name.startsWith('wood')) return 'wood';
  if (name.startsWith('concrete')) return 'concrete';
  if (name.startsWith('metal')) return 'metal';
  return null;
};
const texColorKey = (name) => {
  if (name === 'roof_blue') return 'kestrel_tex_roof_blue';
  if (name.startsWith('roof')) return 'kestrel_tex_roof_terracotta';
  const f = TEX_FAMILY(name);
  return f ? 'kestrel_tex_' + f : null;
};
const texAuxKey = (name, suffix) => {
  const f = TEX_FAMILY(name);
  return f ? 'kestrel_tex_' + f + '_' + suffix : null;
};
const VARIED = new Set(['Blue-House', 'L-House', 'Shed', 'Stilt-House', 'Container', 'Warehouse', 'Townhouse', 'Corner-Shop',
  'Apartment-Block', 'Square-Hut', 'Two-Tone-Villa', 'Tower-Block', 'Tin-Shed', 'Courtyard-Villa']);
const VARIED3 = new Set(['Townhouse', 'Corner-Shop', 'Two-Tone-Villa', 'Apartment-Block', 'Tower-Block', 'Tin-Shed', 'Square-Hut', 'Shed', 'L-House']);
const TINTS = {
  plaster: [[0.94, 0.99, 1.03], [1.02, 0.96, 0.88]],
  roof_blue: [[0.9, 0.96, 1.05], [1.02, 0.96, 0.94]],
  roof_terracotta: [[1.06, 0.93, 0.86], [0.96, 0.93, 0.88]],
  wood: [[0.93, 0.96, 1.02], [1.05, 0.98, 0.9]],
  concrete: [[0.95, 0.97, 1.0], [1.03, 1.0, 0.95]],
  metal: [[0.95, 0.98, 1.03], [1.04, 0.96, 0.9]],
  trim: [[1.0, 1.0, 1.0], [1.0, 0.98, 0.94]],
};
function placementVariant(name, o) {
  const n = VARIED3.has(name) ? 3 : (VARIED.has(name) ? 2 : 0);
  if (!n) return 0;
  return ((Math.floor(Math.abs((o.x || 0) * 0.37 + (o.y || 0) * 0.61)) % n) + n) % n;
}
const SPLAT_ORDER = ['grass', 'grass_normal', 'rock', 'rock_normal', 'sand', 'sand_normal', 'paving', 'paving_normal'];
const CHOOSE_LAYERS = `
  vec4 weights = max(texture2D(aSplat,blendUV),0.0);
  weights /= max(0.0001,dot(weights,vec4(1.0)));
  bool pair01=weights.r>=weights.g,pair23=weights.b>=weights.a;
  float va=pair01?weights.r:weights.g,vb=pair23?weights.b:weights.a;
  float va2=pair01?weights.g:weights.r,vb2=pair23?weights.a:weights.b;
  bool aWins=va>=vb;
  float i0=aWins?(pair01?0.0:1.0):(pair23?2.0:3.0);
  float w0=max(va,vb),w1=aWins?max(va2,vb):max(va,vb2);
  float i1=aWins?(va2>=vb?(pair01?1.0:0.0):(pair23?2.0:3.0)):(va>=vb2?(pair01?0.0:1.0):(pair23?3.0:2.0));
  float ratio=w0/max(.0001,w0+w1);
  bool two=(w0+w1)>=.995;
`;
const BLEND_TC = `(two?(texture(tc,vec3(vMapUv,i0)).rgb*ratio + texture(tc,vec3(vMapUv,i1)).rgb*(1.0-ratio)):(texture(tc,vec3(vMapUv,0.0)).rgb*weights[0]+texture(tc,vec3(vMapUv,1.0)).rgb*weights[1]+texture(tc,vec3(vMapUv,2.0)).rgb*weights[2]+texture(tc,vec3(vMapUv,3.0)).rgb*weights[3]))`;
function imagePixels(image, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}
function packDataArray(images, colorSpace) {
  const w = images[0].width || images[0].naturalWidth, h = images[0].height || images[0].naturalHeight;
  if (!w || !h) return null;
  const data = new Uint8Array(w * h * 4 * 4);
  for (let l = 0; l < 4; l++) data.set(imagePixels(images[l], w, h), l * w * h * 4);
  const t = new THREE.DataArrayTexture(data, w, h, 4);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.colorSpace = colorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true;
  return t;
}
export async function applyKestrelSplat(gltf, ktx2Loader, anisotropy = 1, renderer = null) {
  const terrain = gltf.scene.getObjectByName('terrain');
  const mat = terrain?.material;
  const data = mat?.userData;
  if (!terrain || !data?.texture_indices || !Number.isInteger(data.splatmap_texture)) throw new Error('kestrel terrain splat metadata missing');
  if (mat.map?.channel !== 1 || !terrain.geometry.attributes.uv1) throw new Error('kestrel terrain expects UV0 splat + UV1 tiles');
  const parser = gltf.parser;
  const loadImage = async (i) => {
    const img = parser.json.images[i];
    if (!img || img.bufferView === undefined) throw new Error('kestrel terrain embedded image ' + i + ' missing');
    const bytes = await parser.getDependency('bufferView', img.bufferView);
    const url = URL.createObjectURL(new Blob([bytes], { type: img.mimeType }));
    try {
      const tex = await new THREE.TextureLoader().loadAsync(url);
      tex.flipY = false;
      return tex;
    } finally { URL.revokeObjectURL(url); }
  };
  const keys = SPLAT_ORDER.map(k => data.texture_indices[k]);
  if (keys.some(k => !Number.isInteger(k))) throw new Error('kestrel terrain texture set incomplete: ' + JSON.stringify(data.texture_indices));
  const tex = await Promise.all([...keys, data.splatmap_texture].map(loadImage));
  for (const [n, t] of tex.entries()) {
    t.anisotropy = anisotropy;
    if (n % 2 === 0 && n < 8) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    else if (n < 8) { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    else t.colorSpace = THREE.NoColorSpace;
  }
  if (renderer && useTerrainLayerArrays(mat, tex, renderer)) return { terrain, mat };
  const [aGrass, aGrassN, aRock, aRockN, aSand, aSandN, aAsphalt, aAsphaltN, aSplat] = tex;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { aGrass: { value: aGrass }, aGrassN: { value: aGrassN }, aRock: { value: aRock }, aRockN: { value: aRockN }, aSand: { value: aSand }, aSandN: { value: aSandN }, aAsphalt: { value: aAsphalt }, aAsphaltN: { value: aAsphaltN }, aSplat: { value: aSplat } });
    sh.vertexShader = 'varying vec2 blendUV;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nblendUV = uv;');
    sh.fragmentShader = ('varying vec2 blendUV;\nuniform sampler2D aGrass,aGrassN,aRock,aRockN,aSand,aSandN,aAsphalt,aAsphaltN,aSplat;\n' + sh.fragmentShader)
      .replace('#include <map_fragment>', `vec4 weights = max(texture2D(aSplat,blendUV),0.0); weights /= max(0.0001,dot(weights,vec4(1.0))); diffuseColor.rgb *= texture2D(aGrass,vMapUv).rgb*weights.r + texture2D(aRock,vMapUv).rgb*weights.g + texture2D(aSand,vMapUv).rgb*weights.b + texture2D(aAsphalt,vMapUv).rgb*weights.a;`)
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE\nvec3 mapN=texture2D(aGrassN,vMapUv).xyz*weights.r+texture2D(aRockN,vMapUv).xyz*weights.g+texture2D(aSandN,vMapUv).xyz*weights.b+texture2D(aAsphaltN,vMapUv).xyz*weights.a; mapN=mapN*2.0-1.0; mapN.xy*=normalScale; normal=normalize(tbn*mapN);\n#else\n#include <normal_fragment_maps>\n#endif`);
  };
  mat.customProgramCacheKey = () => 'kestrel-splat-v1';
  mat.needsUpdate = true;
  try {
    const colors = packDataArray([tex[0].image, tex[2].image, tex[4].image, tex[6].image], THREE.SRGBColorSpace);
    const normals = packDataArray([tex[1].image, tex[3].image, tex[5].image, tex[7].image], THREE.NoColorSpace);
    if (colors && normals) {
      normals.anisotropy = anisotropy; colors.anisotropy = anisotropy;
      mat.userData.liteLayers = { tc: colors, aSplat: tex[8], splatCode: CHOOSE_LAYERS + '\n diffuseColor.rgb *= ' + BLEND_TC + ';' };
    }
  } catch (e) { console.warn('[kestrel] terrain lite layers unavailable', e); }
  return { terrain, mat };
}
const COL_MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
function stripToCollision(root, collision, land = false) {
  root.updateMatrixWorld(true);
  root.traverse(n => {
    if (!n.isMesh) return;
    const m = new THREE.Mesh(n.geometry, COL_MAT);
    if (land) m.userData.br2Land = true;
    m.matrixAutoUpdate = false;
    m.matrix.copy(n.matrixWorld);
    m.matrixWorld.copy(n.matrixWorld);
    collision.add(m);
  });
}
function makeTerrainChunks(land) {
  const g = land.geometry, p = g.getAttribute('position'), input = g.index;
  if (!land.parent || !p || !input || input.count % 3 || Array.isArray(land.material)) return [];
  const cells = new Map(), worldXZ = new Float64Array(p.count * 2);
  const point = new THREE.Vector3(), scratch = new THREE.Vector3();
  const edge = 1000, step = 2000 / 6;
  land.updateWorldMatrix(true, false);
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).applyMatrix4(land.matrixWorld);
    worldXZ[2*i] = point.x; worldXZ[2*i + 1] = point.z;
  }
  for (let t = 0; t < input.count; t += 3) {
    const a = input.getX(t)*2, b = input.getX(t+1)*2, c = input.getX(t+2)*2;
    const x = Math.floor(((worldXZ[a]+worldXZ[b]+worldXZ[c])/3 + edge)/step);
    const z = Math.floor(((worldXZ[a+1]+worldXZ[b+1]+worldXZ[c+1])/3 + edge)/step);
    const key = x + ':' + z;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(t);
  }
  const sorted = new THREE.BufferAttribute(new input.array.constructor(input.count), 1);
  let offset = 0; const out = [];
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const [key, ts] of cells) {
    const local = new THREE.Box3();
    const begin = offset;
    for (const t of ts) for (let j = 0; j < 3; j++) {
      const id = input.getX(t+j);
      sorted.array[offset++] = id;
      local.expandByPoint(scratch.fromBufferAttribute(p, id).applyMatrix4(land.matrixWorld));
    }
    const geom = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) geom.setAttribute(name, attr);
    geom.setIndex(sorted); geom.setDrawRange(begin, offset-begin);
    geom.boundingBox = local;
    geom.boundingSphere = g.boundingSphere;
    const mesh = new THREE.Mesh(geom, land.material);
    mesh.name = 'KestrelTerrainChunk:' + key;
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(land.matrix);
    mesh.frustumCulled = false;
    mesh.castShadow = land.castShadow; mesh.receiveShadow = land.receiveShadow;
    mesh.renderOrder = land.renderOrder; mesh.layers.mask = land.layers.mask;
    land.parent.add(mesh);
    out.push({ mesh, box: local.clone().applyMatrix4(land.matrixWorld) });
  }
  if (out.length) land.visible = false;
  return out;
}
export function composeKestrelWorld() {
  const params = new URLSearchParams(location.search);
  const noCull = params.has('br2nocull');
  const measure = params.has('brdiag');
  const useTreeDetail = !params.has('br2notreelod');
  const clipProps = !noCull;
  const propBatches = [];
  const visual = new BRStaticVisuals();
  const collision = new THREE.Group();
  const terrainGltf = A.gltf.kestrel_terrain;
  if (!terrainGltf) throw new Error('kestrel terrain not loaded');
  const terrainScene = terrainGltf.scene.clone(true);
  // Road ribbons and paved plazas sit a few cm above the terrain: bias their depth
  // so they never z-fight the smoothed ground under them.
  terrainScene.traverse(n => {
    if (!n.isMesh || (n.name !== 'roads' && n.name !== 'paving')) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (!m) continue;
      m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
      m.depthWrite = true; m.needsUpdate = true;
    }
  });
  visual.add(terrainScene);
  visual.updateMatrixWorld(true);
  const land = terrainScene.getObjectByName('terrain');
  if (!land) throw new Error('kestrel terrain mesh missing');
  stripToCollision(land, collision, true);
  const terrainClip = clipProps && LITE && !measure ? makeTerrainClip(land) : null;
  const tiles = clipProps && !terrainClip ? makeTerrainChunks(land) : [];
  const list = A.data.kestrel_data_placements || [];
  let placed = 0;
  const missing = [];
  const windows = [], visualHouses = [], largeDraws = [];
  const shared = new Map();
  const sharedMat = (src, variant = 0) => {
    const texKey = texColorKey(src.name);
    const map = texKey ? A.data[texKey] : null;
    const nKey = texAuxKey(src.name, 'n');
    const rKey = texAuxKey(src.name, 'r');
    const normalMap = nKey ? A.data[nKey] || null : null;
    const roughnessMap = rKey ? A.data[rKey] || null : null;
    let col;
    if (!variant) col = src.color.clone();
    else if (src.name === 'Container') col = new THREE.Color(0.24, 0.46, 0.84);
    else {
      const list = TINTS[src.name] || [[1, 1, 1]];
      const t = list[(variant - 1) % list.length];
      col = src.color.clone().multiply(new THREE.Color(t[0], t[1], t[2]));
    }
    const key = [src.name, src.color.r.toFixed(3), src.color.g.toFixed(3), src.color.b.toFixed(3), (src.roughness ?? 0.85).toFixed(2), map ? 't' : 'f', normalMap ? 'n' : 'f', roughnessMap ? 'r' : 'f', variant, src.transparent ? 1 : 0, src.side, src.metalness || 0].join('|');
    let m = shared.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ name: src.name, color: col, roughness: roughnessMap ? 1 : (src.roughness ?? 0.85), metalness: src.metalness || 0, map: map || null, normalMap: normalMap || null, roughnessMap: roughnessMap || null, transparent: !!src.transparent, side: src.side ?? THREE.FrontSide });
      if (normalMap) m.normalScale.set(0.8, 0.8);
      shared.set(key, m);
    }
    return m;
  };
  for (const o of list) {
    const name = o.house || o.building || (o.file ? o.file.split('/').at(-1).replace(/\.glb$/, '') : '');
    const g = A.gltf[stKey(name)];
    if (!g) { missing.push(name); continue; }
    const inst = g.scene.clone(true);
    const variant = placementVariant(name, o);
    const scale = o.scale ?? 1;
    if (scale !== 1) inst.scale.multiplyScalar(scale);
    inst.position.set(o.x, o.pad_z ?? o.z, -o.y);
    inst.rotation.y = o.rot || 0;
    inst.traverse(n => { if (n.isMesh && n.material && !Array.isArray(n.material)) n.material = sharedMat(n.material, variant); });
    visual.add(inst);
    inst.updateMatrixWorld(true);
    const firstWindow = windows.length;
    collectWindows(windows, name, inst.matrixWorld);
    if (scale !== 1) for (let k = firstWindow; k < windows.length; k++) windows[k].opening *= scale;
    if (!noCull && LITE) visualHouses.push({ root: inst, type: name });
    placed++;
    stripToCollision(inst, collision);
  }
  const scatter = A.data.kestrel_data_scatter;
  let kestrelPropCount = 0;
  if (scatter?.instances?.length) {
    const tmp = new THREE.Object3D();
    const CELL = 250;
    const cellKey = (x, z) => Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
    for (const type of ['tree', 'rock']) {
      const entries = scatter.instances.filter(v => v.type === type);
      const proto = A.gltf['kestrel_prop_' + type];
      if (!entries.length || !proto) continue;
      proto.scene.updateMatrixWorld(true);
      const cells = new Map();
      for (const o of entries) {
        const k = noCull ? 'all' : cellKey(o.x, -o.y);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(o);
      }
      const leafMode = params.get('br2leaf') || 'lit';
      const flatLeaves = new Map();
      const leafMaterial = src => {
        if (leafMode === 'lit') return src;
        if (!flatLeaves.has(src)) {
          const common = { color: src.color || 0xffffff, map: src.map || null, alphaMap: src.alphaMap || null,
            alphaTest: src.alphaTest, alphaToCoverage: src.alphaToCoverage, opacity: src.opacity,
            transparent: src.transparent, side: src.side, forceSinglePass: src.forceSinglePass,
            depthTest: src.depthTest, depthWrite: src.depthWrite, fog: src.fog,
            vertexColors: src.vertexColors, blending: src.blending, toneMapped: src.toneMapped,
            premultipliedAlpha: src.premultipliedAlpha };
          let mat;
          if (leafMode === 'lambert') {
            mat = new THREE.MeshLambertMaterial({ ...common,
              normalMap: src.normalMap || null, normalScale: src.normalScale?.clone(),
              aoMap: src.aoMap || null, aoMapIntensity: src.aoMapIntensity, emissive: src.emissive?.clone(),
              emissiveMap: src.emissiveMap || null, emissiveIntensity: src.emissiveIntensity,
              specularMap: src.specularMap || null });
            const amb = (params.get('br2amb') || '0.87,0.73,1.29').split(',').map(Number);
            mat.onBeforeCompile = sh => {
              sh.uniforms.uLeafAmbient = { value: new THREE.Color(...amb) };
              sh.fragmentShader = sh.fragmentShader
                .replace('#include <common>', '#include <common>\nuniform vec3 uLeafAmbient;')
                .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
                  'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance + uLeafAmbient * diffuseColor.rgb;');
            };
          } else mat = new THREE.MeshBasicMaterial(common);
          flatLeaves.set(src, mat);
        }
        return flatLeaves.get(src);
      };
      proto.scene.traverse(n => {
        if (!n.isMesh) return;
        const material = type === 'tree' && n.material.alphaTest > 0 ? leafMaterial(n.material) : n.material;
        const detail = clipProps && useTreeDetail && type === 'tree' ? treeDetailGeometries(n) : [];
        for (const entriesCell of cells.values()) {
          const inst = new THREE.InstancedMesh(n.geometry, material, entriesCell.length);
          entriesCell.forEach((o, i) => {
            tmp.position.set(o.x, o.z - (type === 'tree' ? 0.35 : 0.45 * o.scale), -o.y);
            tmp.rotation.set(0, THREE.MathUtils.degToRad(o.rotation_deg), 0);
            tmp.scale.setScalar(o.scale);
            tmp.updateMatrix();
            inst.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(tmp.matrix, n.matrixWorld));
          });
          inst.computeBoundingSphere();
          if (measure) inst.userData.brDiagKind = type;
          if (clipProps) {
            if (!n.geometry.boundingSphere) n.geometry.computeBoundingSphere();
            const matrix = new THREE.Matrix4();
            const spheres = entriesCell.map((_,i)=>{inst.getMatrixAt(i,matrix);return n.geometry.boundingSphere.clone().applyMatrix4(matrix);});
            inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            const groups = [inst, ...detail.map(geo => {
              const reduced = new THREE.InstancedMesh(geo, material, entriesCell.length);
              reduced.boundingSphere = inst.boundingSphere;
              reduced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
              reduced.visible = false;
              if (measure) reduced.userData.brDiagKind = type;
              return reduced;
            })].map((mesh,k) => ({ mesh, subset: new Uint16Array(entriesCell.length),
              last: k === 0 ? Uint16Array.from(entriesCell,(_,i)=>i) : new Uint16Array(entriesCell.length),
              lastCount: k === 0 ? entriesCell.length : 0, count: 0, changed: false }));
            propBatches.push({inst, spheres, original:inst.instanceMatrix.array.slice(), groups});
            for (let k=1;k<groups.length;k++) visual.add(groups[k].mesh);
          }
          visual.add(inst);
        }
      });
    }
    // Kestrel detail props (crates, barrels, lamps, benches, fences, stalls):
    // shared geometry per instance, grouped by makeHouseBatches into one
    // instanced draw per prop mesh/material, culled per instance.
    const propRoots = [];
    const propTypes = new Set(scatter.instances.map(v => v.type));
    for (const type of propTypes) {
      if (type === 'tree' || type === 'rock') continue;
      const proto = A.gltf['kestrel_prop_' + type];
      const entries = scatter.instances.filter(v => v.type === type);
      if (!entries.length || !proto) continue;
      proto.scene.updateMatrixWorld(true);
      const srcMeshes = [];
      proto.scene.traverse(n => { if (n.isMesh && n.material && !Array.isArray(n.material)) srcMeshes.push({ geo: n.geometry, mat: sharedMat(n.material, 0), mw: n.matrixWorld.clone() }); });
      if (!srcMeshes.length) continue;
      for (const o of entries) {
        const root = new THREE.Group();
        root.name = 'KestrelProp:' + type;
        root.position.set(o.x, o.z, -o.y);
        root.rotation.y = THREE.MathUtils.degToRad(o.rotation_deg || 0);
        root.scale.setScalar(o.scale ?? 1);
        for (const sm of srcMeshes) {
          const mesh = new THREE.Mesh(sm.geo, sm.mat);
          mesh.matrixAutoUpdate = false;
          mesh.matrix.copy(sm.mw);
          root.add(mesh);
        }
        visual.add(root);
        root.updateMatrixWorld(true);
        if (!noCull && LITE) visualHouses.push({ root, type: 'prop:' + type });
        propRoots.push(root);
      }
    }
    kestrelPropCount = propRoots.length;
  }
  const combinedProps = LITE && clipProps ? makePropDraws(visual, propBatches) : null;
  const water = terrainScene.getObjectByName('water');
  let waterMixer = null;
  if (water) {
    water.material = water.material.clone();
    water.material.emissive = new THREE.Color(0x195c76);
    water.material.emissiveIntensity = 1;
  }
  visual.userData.stats = { placed, suppliedColliders: 0, visualColliders: placed, props: kestrelPropCount, missing: [...new Set(missing)] };
  const cullList = [];
  for (const child of visual.children) {
    if (child === terrainScene || child.isInstancedMesh) continue;
    child.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) continue;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    cullList.push({ obj: child, center: sphere.center, radius: sphere.radius });
  }
  const houseBatches = makeHouseBatches(visual, visualHouses);
  const terrainRay = new THREE.Raycaster();
  terrainRay.firstHitOnly = true;
  const terrainGroundAt = (x, z, fromY = 120, maxDist = 260) => {
    terrainRay.set(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
    terrainRay.far = maxDist;
    const hit = terrainRay.intersectObject(land, false)[0];
    return hit ? hit.point.y : null;
  };
  const STRUCT_CELL = 20, structCells = new Set();
  for (const o of list) {
    const gx = Math.floor(o.x / STRUCT_CELL), gz = Math.floor(-o.y / STRUCT_CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) structCells.add((gx + a) + ':' + (gz + b));
  }
  const inStructureCell = (x, z) => structCells.has(Math.floor(x / STRUCT_CELL) + ':' + Math.floor(z / STRUCT_CELL));
  const CULL_DIST = 580;
  const propFrustum = new THREE.Frustum(), camProjection = new THREE.Matrix4();
  const cullBr2 = noCull ? null : (camPos, camera) => {
    for (const e of cullList) e.obj.visible = camPos.distanceTo(e.center) - e.radius < CULL_DIST;
    if (camera) {
      camera.updateMatrixWorld();
      propFrustum.setFromProjectionMatrix(camProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      houseBatches.update(propFrustum);
      combinedProps?.begin();
      for (const b of propBatches) {
        const groups=b.groups, levels=groups.length;
        if (!propFrustum.intersectsSphere(b.inst.boundingSphere)) {
          for (const g of groups) g.mesh.visible=false;
          continue;
        }
        for (const g of groups) {g.count=0; g.changed=false;}
        for(let i=0;i<b.spheres.length;i++) if(propFrustum.intersectsSphere(b.spheres[i])) {
          let tier=0;
          if(levels>1) {
            const off=i*16, a=b.original, dx=a[off+12]-camPos.x, dy=a[off+13]-camPos.y, dz=a[off+14]-camPos.z;
            const d2=dx*dx+dy*dy+dz*dz;
            tier=d2<135*135?0:levels===3&&d2>=220*220?2:1;
          }
          const g=groups[tier], k=g.count++;
          if(g.last[k]!==i) g.changed=true;
          g.subset[k]=i;
        }
        for (const g of groups) {
          const n=g.count, mesh=g.mesh;
          if(g.combined){if(n)combinedProps.add(g,b.original);continue;}
          mesh.visible=n>0;
          if(n && (g.changed || n!==g.lastCount)) {
            const arr=mesh.instanceMatrix.array;
            for(let i=0;i<n;i++) {const off=g.subset[i]*16; for(let j=0;j<16;j++) arr[i*16+j]=b.original[off+j]; g.last[i]=g.subset[i];}
            mesh.instanceMatrix.clearUpdateRanges();
            mesh.instanceMatrix.addUpdateRange(0,n*16);
            mesh.instanceMatrix.needsUpdate=true;
            mesh.count=n; g.lastCount=n;
          }
        }
      }
      combinedProps?.end();
      if(terrainClip)terrainClip.update(propFrustum);
      else for (const {mesh, box} of tiles) mesh.visible=propFrustum.intersectsBox(box);
    }
  };
  if (LITE) liteConvert(visual);
  cullBr2?.(new THREE.Vector3());
  if (LITE) visual.setCached(true);
  return { visual, collision, waterMixer, cullBr2,
    disposeVisualBatches:()=>{houseBatches.dispose();terrainClip?.dispose();combinedProps?.dispose();},
    terrainGroundAt, inStructureCell, windows,
    diagTargets: measure ? { visual, tiles, water, land, buildings:[...cullList.map(x=>x.obj), ...houseBatches.draws] } : null };
}
