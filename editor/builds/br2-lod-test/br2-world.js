// BR2 (supplied full BR archipelago pack, Dec 14): terrain splat + world composition.
// Opt-in test map behind ?br2; Verdant stays the default BR map.
// The pack ships placements JSON + per-structure GLBs instead of one merged map GLB,
// so the world is composed at load time from already-registered assets (see assets.js).
import * as THREE from 'three';
import { A } from './assets.js';
import { BR2_STRUCTURES } from './br2-manifest.js';

const stKey = (name) => 'br2_st_' + name.replace(/[^A-Za-z0-9_-]/g, '-');

// ---- terrain splat ----
// Same metadata convention as Lagoon, but the pack's texture_indices point at
// glTF IMAGE indices (not texture entries), so images are pulled from their
// buffer views and decoded through the game's KTX2 loader. UV0 = splat atlas,
// UV1 = repeating ground tiles (wired through vMapUv by the loader).
export async function applyBr2Splat(gltf, ktx2Loader, anisotropy = 1) {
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

function stripToCollision(root, collision) {
  root.updateMatrixWorld(true);
  root.traverse(n => {
    if (!n.isMesh) return;
    const m = new THREE.Mesh(n.geometry, COL_MAT);
    m.matrixAutoUpdate = false;
    m.matrix.copy(n.matrixWorld);
    m.matrixWorld.copy(n.matrixWorld);
    collision.add(m);
  });
}

// Stand-ins reuse the largest static meshes and remove texture/PBR work.
// Paired with the original placement's bounds for a gap-free visibility swap.
function makeLandmarkStandIn(name, placed, model) {
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty() || box.getBoundingSphere(new THREE.Sphere()).radius < 25) return null;
  placed.updateMatrixWorld(true);
  const meshes = [], size = new THREE.Vector3();
  placed.traverse(n => {
    if (!n.isMesh || n.isSkinnedMesh || n.morphTargetInfluences?.length) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    n.geometry.boundingBox.getSize(size);
    size.multiply(n.getWorldScale(new THREE.Vector3()));
    meshes.push({n, vol: size.x * size.y * size.z});
  });
  meshes.sort((a, b) => b.vol - a.vol);
  if (!meshes.length) return null;
  const group = new THREE.Group();
  group.userData.br2Landmark = name;
  for (const {n, vol} of meshes.slice(0, 3)) {
    if (vol < meshes[0].vol * 0.05) continue;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    const simple = mats.map(m => new THREE.MeshLambertMaterial({color: m?.color ?? 0x8a8a8a, side: m?.side}));
    const mesh = new THREE.Mesh(n.geometry, Array.isArray(n.material) ? simple : simple[0]);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(n.matrixWorld);
    group.add(mesh);
  }
  group.visible = false;
  return group;
}

export function composeBr2World() {
  const noCull = new URLSearchParams(location.search).has('br2nocull');
  const lodMode = !noCull && new URLSearchParams(location.search).has('br2lod');
  const landmarkByFull = new Map(), foliagePairs = [];
  const visual = new THREE.Group();
  const collision = new THREE.Group();
  const terrainGltf = A.gltf.br2_terrain;
  if (!terrainGltf) throw new Error('br2 terrain not loaded');
  visual.add(terrainGltf.scene);
  visual.updateMatrixWorld(true);
  const land = terrainGltf.scene.getObjectByName('terrain');
  if (!land) throw new Error('br2 terrain mesh missing');
  // Water stays visual-only; the land mesh (islands + seabed) is the ground collider.
  stripToCollision(land, collision);

  // Structures: supplied placements. A matching -Collision GLB wins when the
  // pack has one; otherwise the visual mesh is the collider (Breakers Point
  // and the small houses ship no separate collider).
  const files = ['padded', 'pack02', 'breakers', 'compounds', 'compounds-big'];
  let placed = 0, suppliedColliders = 0, visualColliders = 0;
  const missing = [];
  for (const f of files) {
    const list = A.data['br2_data_placements_' + f] || [];
    for (const o of list) {
      const name = o.house || o.folder || o.file.split('/').at(-1).replace(/\.glb$/, '');
      const g = A.gltf[stKey(name)];
      if (!g) { missing.push(name); continue; }
      const inst = g.scene.clone(true);
      inst.position.set(o.x, o.pad_z ?? o.z, -o.y);
      inst.rotation.y = o.rot;
      visual.add(inst);
      placed++;
      if (lodMode) {
        const proxy = makeLandmarkStandIn(name, inst, g.scene);
        if (proxy) { visual.add(proxy); landmarkByFull.set(inst, proxy); }
      }
      const col = A.gltf[stKey(name + '-Collision')];
      if (col) {
        const c = col.scene.clone(true);
        c.position.copy(inst.position);
        c.rotation.y = o.rot;
        stripToCollision(c, collision);
        suppliedColliders++;
      } else {
        stripToCollision(inst, collision);
        visualColliders++;
      }
    }
  }

  // Same placements and near meshes as the live preview. Each species/cell
  // shares one transition sphere across all primitives of both levels.
  const scatter = A.data.br2_data_scatter;
  if (scatter?.instances?.length) {
    const tmp = new THREE.Object3D();
    const CELL = 250;
    for (const type of ['tree', 'rock']) {
      const nearModel = A.gltf['br2_prop_' + type]?.scene;
      if (!nearModel) continue;
      const farModel = lodMode ? A.gltf['br2_prop_' + type + '_lod2']?.scene : null;
      const cells = new Map();
      for (const o of scatter.instances) {
        if (o.type !== type) continue;
        const k = noCull ? 'all' : Math.floor(o.x / CELL) + ':' + Math.floor(-o.y / CELL);
        if (!cells.has(k)) cells.set(k, []);
        tmp.position.set(o.x, o.z - (type === 'tree' ? 0.35 : 0.45 * o.scale), -o.y);
        tmp.rotation.set(0, THREE.MathUtils.degToRad(o.rotation_deg), 0);
        tmp.scale.setScalar(o.scale);
        tmp.updateMatrix();
        cells.get(k).push(tmp.matrix.clone());
      }
      const build = (model, placements, lod) => {
        if (!model) return [];
        model.updateMatrixWorld(true);
        const result = [];
        model.traverse(n => {
          if (!n.isMesh) return;
          const im = new THREE.InstancedMesh(n.geometry, n.material, placements.length);
          const m = new THREE.Matrix4();
          placements.forEach((pose, i) => im.setMatrixAt(i, m.multiplyMatrices(pose, n.matrixWorld)));
          im.computeBoundingSphere();
          im.userData.br2Foliage = {type, lod};
          im.visible = lod === 1;
          visual.add(im);
          result.push(im);
        });
        return result;
      };
      for (const [cell, placements] of cells) {
        const near = build(nearModel, placements, 1), far = build(farModel, placements, 2);
        if (!near.length || !far.length) continue;
        const sphere = near[0].boundingSphere.clone();
        for (const mesh of [...near, ...far]) sphere.union(mesh.boundingSphere);
        foliagePairs.push({type, cell, sphere, near, far});
      }
    }
  }

  // Prop colliders: one pre-baked world-space mesh from the pack.
  if (A.gltf.br2_prop_col) stripToCollision(A.gltf.br2_prop_col.scene, collision);

  // Water: the pack's PBR blue goes black under the game's dimmer match rig on
  // some phones (Fares, Dec 14). Give it a soft self-lit component so it keeps
  // its color regardless of environment, and play the baked waves clip.
  const water = terrainGltf.scene.getObjectByName('water');
  let waterMixer = null;
  if (water) {
    water.material = water.material.clone();
    water.material.emissive = new THREE.Color(0x0d2836);
    water.material.emissiveIntensity = 1;
    const clip = terrainGltf.animations.find(a => a.name === 'waves');
    if (clip) { waterMixer = new THREE.AnimationMixer(water); waterMixer.clipAction(clip).play(); }
  }

  // No grass tufts: the pack has grass placement records but no grass model.
  visual.userData.stats = { placed, suppliedColliders, visualColliders, missing: [...new Set(missing)] };

  // Distance culling for placed structures: fog hides them past ~450 m, so skip
  // the draw entirely (radius-aware so big compounds don't pop at the edge).
  const cullList = [];
  for (const child of visual.children) {
    if (child === terrainGltf.scene || child.isInstancedMesh || child.userData.br2Landmark) continue;
    child.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) continue;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    cullList.push({ obj: child, center: sphere.center, radius: sphere.radius, proxy: landmarkByFull.get(child) });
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
  const cullBr2 = noCull ? null : (camPos) => {
    for (const e of cullList) {
      e.obj.visible = camPos.distanceTo(e.center) - e.radius < CULL_DIST;
      if (e.proxy) e.proxy.visible = !e.obj.visible;
    }
    for (const {sphere, near, far} of foliagePairs) {
      const detail = camPos.distanceTo(sphere.center) - sphere.radius < 500;
      for (const im of near) im.visible = detail;
      for (const im of far) im.visible = !detail;
    }
  };
  if (new URLSearchParams(location.search).has('test')) visual.userData.lodTest = { foliagePairs, landmarks: cullList.filter(e => e.proxy) };
  if (cullBr2) cullBr2(new THREE.Vector3(0, 0, 0));
  return { visual, collision, waterMixer, cullBr2, terrainGroundAt, inStructureCell };
}
