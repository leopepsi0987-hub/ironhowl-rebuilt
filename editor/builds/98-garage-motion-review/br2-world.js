import { makeTerrainOcclusion } from './br2-terrain-occlusion.js';
import { LARGE_STATIC_MESHES, makeStructureClip } from './br2-structure-clip.js';
import { BRStaticVisuals } from './br2-static-visuals.js';
import { makePropDraws } from './br2-prop-draws.js';
import { makeTerrainClip } from './br2-terrain-clip.js';
import { makeWaterCuller } from './br2-water-cull.js';
import { makeHouseBatches, REPEATED_HOUSES } from './br2-house-batches.js';
import { collectWindows } from './window-crossing.js';
// BR2 (supplied full BR archipelago pack, Dec 14): terrain splat + world composition.
// Opt-in test map behind ?br2; Verdant stays the default BR map.
// The pack ships placements JSON + per-structure GLBs instead of one merged map GLB,
// so the world is composed at load time from already-registered assets (see assets.js).
import * as THREE from 'three';
import { A } from './assets.js';
import { BR2_STRUCTURES } from './br2-manifest.js';
import { useTerrainLayerArrays } from './br2-terrain-array.js';
import { treeDetailGeometries } from './br2-tree-detail.js';
import { LITE, liteConvert } from './br2-lite.js';

const EXTRA_BATCHES=new Set(['Windward-Court']);
const stKey = (name) => 'br2_st_' + name.replace(/[^A-Za-z0-9_-]/g, '-');

// ---- terrain splat ----
// Same metadata convention as Lagoon, but the pack's texture_indices point at
// glTF IMAGE indices (not texture entries), so images are pulled from their
// buffer views and decoded through the game's KTX2 loader. UV0 = splat atlas,
// UV1 = repeating ground tiles (wired through vMapUv by the loader).
export async function applyBr2Splat(gltf, ktx2Loader, anisotropy = 1, renderer = null) {
  const terrain = gltf.scene.getObjectByName('terrain');
  const mat = terrain?.material;
  const data = mat?.userData;
  if (!terrain || !data?.texture_indices || !Number.isInteger(data.splatmap_texture)) throw new Error('br2 terrain splat metadata missing');
  if (mat.map?.channel !== 1 || !terrain.geometry.attributes.uv1) throw new Error('br2 terrain expects UV0 splat + UV1 tiles');
  const parser = gltf.parser;
  const loadImage = async (i) => {
    const img = parser.json.images[i];
    if (!img || img.bufferView === undefined) throw new Error('br2 terrain embedded image ' + i + ' missing');
    const bytes = await parser.getDependency('bufferView', img.bufferView);
    const url = URL.createObjectURL(new Blob([bytes], { type: img.mimeType }));
    try {
      const tex = await (img.mimeType === 'image/ktx2' ? ktx2Loader : new THREE.TextureLoader()).loadAsync(url);
      tex.flipY = false;
      return tex;
    } finally { URL.revokeObjectURL(url); }
  };
  const order = ['grass', 'grass_normal', 'rock', 'rock_normal', 'sand', 'sand_normal', 'asphalt', 'asphalt_normal'];
  const keys = order.map(k => data.texture_indices[k]);
  if (keys.some(k => !Number.isInteger(k))) throw new Error('br2 terrain texture set incomplete: ' + JSON.stringify(data.texture_indices));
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
  mat.customProgramCacheKey = () => 'br2-splat-v1';
  mat.needsUpdate = true;
  return { terrain, mat };
}

// ---- world composition ----
// One shared double-sided material for every collision surface: raycasts only
// care about side, and this avoids mutating materials shared with the visuals.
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

// Exact visual tiles for the existing 2 km terrain. Preserve the input mesh for
// collision and height queries; split only the renderer's index stream.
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
  // Geometry groups point into the same shared vertex/index buffers. Whole
  // triangles retain their original corner order, including at each boundary.
  let offset = 0; const out = [];
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const [key, ts] of cells) {
    const local = new THREE.Box3();
    const begin = offset;
    for (const t of ts) for (let j = 0; j < 3; j++) {
      const id = input.getX(t+j);
      sorted.array[offset++] = id;
      local.expandByPoint(scratch.fromBufferAttribute(p, id));
    }
    const geom = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) geom.setAttribute(name, attr);
    geom.setIndex(sorted); geom.setDrawRange(begin, offset-begin);
    geom.boundingBox = local;
    // Use the original draw sort depth. Actual culling uses a tighter world box.
    geom.boundingSphere = g.boundingSphere;
    const mesh = new THREE.Mesh(geom, land.material);
    mesh.name = 'BR2TerrainChunk:' + key;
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

export function composeBr2World() {
  const params = new URLSearchParams(location.search);
  const noCull = params.has('br2nocull');
  const measure = params.has('brdiag');
  const useTreeDetail = !params.has('br2notreelod');
  // Conservative culling removes only triangles and instances wholly outside the view.
  const clipProps = !noCull;
  const propBatches = [];
  const visual = new BRStaticVisuals();
  const collision = new THREE.Group();
  const terrainGltf = A.gltf.br2_terrain;
  if (!terrainGltf) throw new Error('br2 terrain not loaded');
  // The GLTF is cached. Give this match its own node tree, while sharing buffers
  // and materials, so hidden originals and chunks never carry into a new match.
  const terrainScene = terrainGltf.scene.clone(true);
  visual.add(terrainScene);
  visual.updateMatrixWorld(true);
  const land = terrainScene.getObjectByName('terrain');
  if (!land) throw new Error('br2 terrain mesh missing');
  // Water stays visual-only; the land mesh (islands + seabed) is the ground collider.
  stripToCollision(land, collision, true);
  const terrainClip=clipProps&&LITE&&!measure?makeTerrainClip(land):null;
  const tiles=clipProps&&!terrainClip?makeTerrainChunks(land):[];

  // Structures: supplied placements. A matching -Collision GLB wins when the
  // pack has one; otherwise the visual mesh is the collider (Breakers Point
  // and the small houses ship no separate collider).
  const files = ['padded', 'pack02', 'breakers', 'compounds', 'compounds-big'];
  let placed = 0, suppliedColliders = 0, visualColliders = 0;
  const missing = [];
  const windows = [], visualHouses = [], largeDraws=[], namedStatics=new Set();
  for (const f of files) {
    const list = A.data['br2_data_placements_' + f] || [];
    for (const o of list) {
      const name = o.house || o.folder || o.file.split('/').at(-1).replace(/\.glb$/, '');
      const g = A.gltf[stKey(name)];
      if (!g) { missing.push(name); continue; }
      const inst = g.scene.clone(true);
      inst.position.set(o.x, o.pad_z ?? o.z, -o.y);
      const houseScale = f === 'padded' && REPEATED_HOUSES.has(name) && o.scale === 1.2 ? 1.2 : 1;
      if (houseScale !== 1) inst.scale.multiplyScalar(houseScale);
      inst.rotation.y = o.rot;
      visual.add(inst);
      if(f!=='padded')namedStatics.add(inst);
      inst.updateMatrixWorld(true);
      const firstWindow=windows.length;
      collectWindows(windows,name,inst.matrixWorld);
      if (houseScale !== 1) for(let k=firstWindow;k<windows.length;k++) windows[k].opening *= houseScale;
      const largeMeshes=LITE&&clipProps&&LARGE_STATIC_MESHES.get(name);
      if(largeMeshes)inst.traverseVisible(mesh=>{if(mesh.isMesh&&largeMeshes.has(mesh.name))largeDraws.push({root:inst,mesh});});
      if (!noCull && LITE && (REPEATED_HOUSES.has(name) || (clipProps && !measure && EXTRA_BATCHES.has(name)))) visualHouses.push({root:inst,type:name});
      placed++;
      const col = A.gltf[stKey(name + '-Collision')];
      if (col) {
        const c = col.scene.clone(true);
        c.position.copy(inst.position);
        c.rotation.y = o.rot;
        if (houseScale !== 1) c.scale.multiplyScalar(houseScale);
        stripToCollision(c, collision);
        suppliedColliders++;
      } else {
        stripToCollision(inst, collision);
        visualColliders++;
      }
    }
  }

  // Trees/rocks: instanced from the supplied scatter (lod1 keeps phone cost down),
  // sliced into spatial cells. One map-wide InstancedMesh never frustum-culls, so
  // every tree rendered in every view (measured ~3.4M tris); cells cull cleanly.
  const scatter = A.data.br2_data_scatter;
  if (scatter?.instances?.length) {
    const tmp = new THREE.Object3D();
    const CELL = 250;
    const cellKey = (x, z) => Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
    for (const type of ['tree', 'rock']) {
      const entries = scatter.instances.filter(v => v.type === type);
      const proto = A.gltf['br2_prop_' + type];
      if (!entries.length || !proto) continue;
      proto.scene.updateMatrixWorld(true);
      const cells = new Map();
      for (const o of entries) {
        const k = noCull ? 'all' : cellKey(o.x, -o.y);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(o);
      }
      // Leaves get a cheaper shading model: their cost on phones is per-fragment
      // shading over ~22x overdraw (Realme A/B, Dec 15: flat leaves doubled FPS).
      // 'basic' is unlit, 'lambert' keeps directional shading without PBR cost,
      // 'lit' keeps the stock material. Color, alpha map/cutoff, fog, depth and
      // tone mapping all match the lit material.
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
            // Lambert skips the scene's environment irradiance that the stock PBR
            // material receives; inject it as a constant so canopy brightness matches.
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
        for (const list of cells.values()) {
          const inst = new THREE.InstancedMesh(n.geometry, material, list.length);
          list.forEach((o, i) => {
            tmp.position.set(o.x, o.z - (type === 'tree' ? 0.35 : 0.45 * o.scale), -o.y);
            tmp.rotation.set(0, THREE.MathUtils.degToRad(o.rotation_deg), 0);
            tmp.scale.setScalar(o.scale);
            tmp.updateMatrix();
            inst.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(tmp.matrix, n.matrixWorld));
          });
          inst.computeBoundingSphere();
          if (measure) inst.userData.brDiagKind = type;
          // Bounds use the same stored Float32 transforms that the GPU receives.
          if (clipProps) {
            if (!n.geometry.boundingSphere) n.geometry.computeBoundingSphere();
            const matrix = new THREE.Matrix4();
            const spheres = list.map((_,i)=>{inst.getMatrixAt(i,matrix);return n.geometry.boundingSphere.clone().applyMatrix4(matrix);});
            inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            const groups = [inst, ...detail.map(geo => {
              const reduced = new THREE.InstancedMesh(geo, material, list.length);
              reduced.boundingSphere = inst.boundingSphere;
              reduced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
              reduced.visible = false;
              if (measure) reduced.userData.brDiagKind = type;
              return reduced;
            })].map((mesh,k) => ({ mesh, subset: new Uint16Array(list.length),
              last: k === 0 ? Uint16Array.from(list,(_,i)=>i) : new Uint16Array(list.length),
              lastCount: k === 0 ? list.length : 0, count: 0, changed: false }));
            if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();
            const boxes=list.map((_,i)=>{inst.getMatrixAt(i,matrix);return n.geometry.boundingBox.clone().applyMatrix4(matrix);});
            for(const g of groups){const pos=g.mesh.geometry.attributes.position;g.proofPosition=pos;g.proofVersion=pos.version??pos.data?.version;}
            propBatches.push({inst, spheres, boxes, original:inst.instanceMatrix.array.slice(), groups});
            for (let k=1;k<groups.length;k++) visual.add(groups[k].mesh);
          }
          visual.add(inst);
        }
      });
    }
  }

  const combinedProps=LITE&&clipProps?makePropDraws(visual,propBatches):null;

  // Prop colliders: one pre-baked world-space mesh from the pack.
  if (A.gltf.br2_prop_col) stripToCollision(A.gltf.br2_prop_col.scene, collision);

  // Water: the pack's PBR blue goes black under the game's dimmer match rig on
  // some phones (Fares, Dec 14). Give it a soft self-lit component so it keeps
  // its color regardless of environment, and play the baked waves clip.
  const water = terrainScene.getObjectByName('water');
  let waterMixer = null, staticTransforms = true;
  if (water) {
    water.material = water.material.clone();
    water.material.emissive = new THREE.Color(0x0d2836);
    water.material.emissiveIntensity = 1;
    const clip = terrainGltf.animations.find(a => a.name === 'waves');
    if (clip) {
      staticTransforms=clip.tracks.every(track=>track.name.endsWith('.morphTargetInfluences'));
      waterMixer = new THREE.AnimationMixer(water); waterMixer.clipAction(clip).play();
    }
  }

  const waterCuller = clipProps && LITE ? makeWaterCuller(water) : null;

  // No grass tufts: the pack has grass placement records but no grass model.
  visual.userData.stats = { placed, suppliedColliders, visualColliders, missing: [...new Set(missing)] };

  // Distance culling for placed structures: fog hides them past ~450 m, so skip
  // the draw entirely (radius-aware so big compounds don't pop at the edge).
  const cullList = [];
  const materialDepth=m=>!!m?.depthTest&&!m.polygonOffset&&(m.depthFunc===THREE.LessEqualDepth||m.depthFunc===THREE.LessDepth);
  const depthOccludable=m=>Array.isArray(m)?m.every(materialDepth):materialDepth(m);
  const stillStatic=f=>{
    const n=f.node, p=n.geometry?.attributes.position;
    return n.parent===f.parent&&n.children.length===f.childCount&&n.position.equals(f.t)&&n.quaternion.equals(f.r)&&n.scale.equals(f.s)&&
      (f.matrix?!n.matrixAutoUpdate&&n.matrix.equals(f.matrix):n.matrixAutoUpdate)&&p===f.position&&(p?.version??p?.data?.version)===f.positionVersion&&
      (!n.isMesh||(!n.castShadow&&n.onBeforeRender===THREE.Object3D.prototype.onBeforeRender&&n.onAfterRender===THREE.Object3D.prototype.onAfterRender&&depthOccludable(n.material)));
  };
  const terrainOcclusion=clipProps&&LITE&&!measure&&!params.has('localColliderDebug')?makeTerrainOcclusion(land):null;
  for (const child of visual.children) {
    if (child === terrainScene || child.isInstancedMesh) continue;
    child.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) continue;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    let eligible=!!terrainOcclusion&&namedStatics.has(child), frozen=[];
    if(eligible) child.traverse(node=>{
      const isMesh=node.isMesh,position=node.geometry?.attributes.position;
      if(isMesh&&(node.isSkinnedMesh||node.isInstancedMesh||node.castShadow||node.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender||node.onAfterRender!==THREE.Object3D.prototype.onAfterRender||node.morphTargetInfluences?.length||!depthOccludable(node.material)))eligible=false;
      frozen.push({node,parent:node.parent,childCount:node.children.length,t:node.position.clone(),r:node.quaternion.clone(),s:node.scale.clone(),matrix:node.matrixAutoUpdate?null:node.matrix.clone(),position,positionVersion:position?.version??position?.data?.version});
    });
    cullList.push({ obj: child, center: sphere.center, radius: sphere.radius, box, eligible, frozen:eligible?frozen:null, original:eligible?child.matrixWorld.clone():null });
  }
  const houseBatches = makeHouseBatches(visual, visualHouses, new Set(largeDraws.map(x=>x.mesh)), EXTRA_BATCHES);
  // Finish any shared BVHs needed by the selected draws while the engine is
  // already preparing the map. The normal collision setup reuses these exact
  // trees later; this keeps index packing out of the transport frame.
  let structureClip=null;
  if(largeDraws.length){
    const sources=new Set(largeDraws.map(x=>x.mesh.geometry));
    collision.traverse(o=>{
      const g=o.geometry;
      if(o.isMesh&&sources.has(g)&&!g.boundsTree)g.computeBoundsTree();
    });
    structureClip=makeStructureClip(largeDraws);
  }
  // Fast terrain ground query for distant bots: one raycast against the land
  // mesh only, instead of the full collision set (hundreds of structure meshes).
  const terrainRay = new THREE.Raycaster();
  terrainRay.firstHitOnly = true;
  const terrainGroundAt = (x, z, fromY = 120, maxDist = 260) => {
    terrainRay.set(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
    terrainRay.far = maxDist;
    const hit = terrainRay.intersectObject(land, false)[0];
    return hit ? hit.point.y : null;
  };
  // Cells containing structure footprints: distant bots keep full physics there.
  const STRUCT_CELL = 20, structCells = new Set();
  for (const f of files) {
    for (const o of (A.data['br2_data_placements_' + f] || [])) {
      const gx = Math.floor(o.x / STRUCT_CELL), gz = Math.floor(-o.y / STRUCT_CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) structCells.add((gx + a) + ':' + (gz + b));
    }
  }
  const inStructureCell = (x, z) => structCells.has(Math.floor(x / STRUCT_CELL) + ':' + Math.floor(z / STRUCT_CELL));

  const CULL_DIST = 580; // fog far (450) + max entry-center-to-mesh offset (~100) + margin; visuals only, collision untouched
  const propFrustum = new THREE.Frustum(), camProjection = new THREE.Matrix4(), identity=new THREE.Matrix4();
  const cullBr2 = noCull ? null : (camPos,camera) => {
    if (camera) {
      camera.updateMatrixWorld();
      propFrustum.setFromProjectionMatrix(camProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    const me=camera?.matrixWorld.elements;
    const canProbe=terrainOcclusion?.valid()&&camera?.isPerspectiveCamera&&camera.near<1&&me?.[12]===camPos.x&&me[13]===camPos.y&&me[14]===camPos.z&&camPos.x>-1000&&camPos.x<1000&&camPos.z>-1000&&camPos.z<1000;
    // Limit this extra per-instance work to the Port Town ridge around Wharf Hall.
    // Outside it the existing culler remains unchanged; crossing the boundary can
    // only restore geometry already completely hidden by the same terrain.
    const propProofHere=canProbe&&camPos.x>-700&&camPos.x<-470&&camPos.z>-235&&camPos.z<-65&&camPos.y<85&&visual.matrixWorld.equals(identity);
    let above;
    const eyeAbove=()=>{if(above===undefined){const surface=terrainGroundAt(camPos.x,camPos.z);above=surface!==null&&camPos.y>surface+.45;}return above;};
    for (const e of cullList) {
      e.obj.visible = camPos.distanceTo(e.center) - e.radius < CULL_DIST;
      if(canProbe&&above!==false&&e.obj.visible&&e.eligible&&e.obj.parent===visual&&e.obj.matrixWorld.equals(e.original)&&propFrustum.intersectsBox(e.box)&&terrainOcclusion.hidden(camPos,e.box)){
        if(eyeAbove()&&e.frozen.every(stillStatic))e.obj.visible=false;
      }
    }
    if (camera) {
      houseBatches.update(propFrustum);
      structureClip?.update(propFrustum);
      waterCuller?.update(propFrustum);
      combinedProps?.begin();
      // Partition the visible instances into mutually exclusive detail buckets.
      // Keep source order within each bucket and upload only changed prefixes.
      for (const b of propBatches) {
        const groups=b.groups, levels=groups.length;
        if (!propFrustum.intersectsSphere(b.inst.boundingSphere)) {
          for (const g of groups) g.mesh.visible=false;
          continue;
        }
        for (const g of groups) {g.count=0; g.changed=false;}
        const usePropProof=propProofHere&&above!==false&&b.groups.every(g=>{
          const m=g.combined?.draw||g.mesh,p=m.geometry.attributes.position;
          return m.parent===visual&&m.isInstancedMesh&&m.material.customProgramCacheKey()==='br2-lite-basic-v1'&&p===g.proofPosition&&(p.version??p.data?.version)===g.proofVersion&&!m.castShadow&&!m.morphTexture&&!m.geometry.morphAttributes.position?.length&&
            m.matrixWorld.equals(visual.matrixWorld)&&depthOccludable(m.material)&&!m.material.displacementMap&&
            m.onBeforeRender===THREE.Object3D.prototype.onBeforeRender&&m.onAfterRender===THREE.Object3D.prototype.onAfterRender;
        });
        for(let i=0;i<b.spheres.length;i++) if(propFrustum.intersectsSphere(b.spheres[i])) {
          if(usePropProof&&above!==false&&terrainOcclusion.hidden(camPos,b.boxes[i])&&eyeAbove())continue;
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
    }
    if (camera) {
      combinedProps?.end();
      if(terrainClip)terrainClip.update(propFrustum);
      else for (const {mesh, box} of tiles) mesh.visible=propFrustum.intersectsBox(box);
    }
  };
  if (LITE) liteConvert(visual);
  cullBr2?.(new THREE.Vector3());
  if (LITE && staticTransforms) visual.setCached(true);
  return { visual, collision, waterMixer, cullBr2, disposeVisualBatches:()=>{houseBatches.dispose();waterCuller?.dispose();terrainClip?.dispose();combinedProps?.dispose();structureClip?.dispose();}, terrainGroundAt, inStructureCell, windows,
    diagTargets: measure ? { visual, tiles, water, land, buildings:[...cullList.map(x=>x.obj), ...houseBatches.draws] } : null };
}
