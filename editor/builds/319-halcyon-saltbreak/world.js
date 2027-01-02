import { setGlooDamage, clearGlooShards, breakGloo, updateGlooShards } from './gloo-damage.js';
import { makeFriendWeather } from './friend-weather.js';
// World: scene, map, collision queries, zone, frost walls, spawn points.
import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;
import { A } from './assets.js';
import { RULES, MAPS } from './config.js';
import { makeVerdantCuller } from './verdant-scenery.js';
import { bakeVerdantScenery } from './verdant-light.js';
import { applyLagoonTerrain } from './lagoon-terrain.js';
import { makeLaunchBay } from './launch-bay.js';
import { SQUAD_ARENAS } from './squad-arenas.js';
import { PRECOMPUTED_SPAWNS, PRECOMPUTED_BRPOOL } from './precomputed-spawns.js';
import { composeCompact } from './compact-arenas.js';
import { composeCrossroads } from './crossroads-world.js';
import { composeBr2World } from './br2-water-preview.js';
import { composeFfWorld } from './ff-world.js';
import { indexStaticCollider } from './verdant-collision.js';
const legacyCollision = new URLSearchParams(location.search).has('test') && new URLSearchParams(location.search).has('legacyCollision');
let castVerdantStatic = null;

export const world = {
  scene: null, collision: null, walls: [],   // walls: {mesh, hp, ttl}
  bounds: null, center: new THREE.Vector3(),
  spawns: { blue: [], red: [] }, openingHeading: null,
  carProps: [],
  zone: { cx: 0, cz: 0, r0: 30, r: 30, target: 30, dps: 0, phase: 0, timer: 0, active: false, mesh: null },
};

const ray = new THREE.Raycaster();
ray.firstHitOnly = true;
function bvhify(root, preserve=false) {
  root.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.boundsTree) o.geometry.computeBoundsTree(preserve ? {indirect:true,maxLeafTris:16} : undefined); });
}
const DOWN = new THREE.Vector3(0, -1, 0);
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const viewFrustum = new THREE.Frustum(), viewProjection = new THREE.Matrix4();
let islandRenderBounds = [];
const verdantCullers = new WeakMap();
let cullVerdant = null;
export function cullVerdantScenery(camera) { cullVerdant?.(camera); }

// Debug-only culling: keep nearby collision surfaces visible so corners can be inspected on-device.
export function updateLocalColliderDebug(center) {
  const debug = world.localColliderDebug;
  if (!debug || world.mapId !== 'verdant') return;
  const im = new THREE.Matrix4();
  debug.mesh.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (mesh.isInstancedMesh) {
      if (!debug.origins) {
        debug.origins = new WeakMap();
      }
      let origins = debug.origins.get(mesh);
      if (!origins) {
        origins = [];
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, im);
          im.premultiply(mesh.matrixWorld);
          origins.push(mesh.geometry.boundingBox.clone().applyMatrix4(im).getCenter(new THREE.Vector3()));
        }
        debug.origins.set(mesh, origins);
      }
      let visible = 0;
      for (let i = 0; i < mesh.count; i++) {
        if (origins[i].distanceTo(center) <= debug.radius) {
          if (visible !== i) mesh.instanceMatrix.copyWithin(visible * 16, i * 16, i * 16 + 16);
          visible++;
        }
      }
      mesh.count = visible;
      mesh.visible = visible > 0;
      mesh.instanceMatrix.needsUpdate = true;
    } else {
      mesh.visible = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).distanceToPoint(center) <= debug.radius;
    }
  });
}

// Friend Island has large, irregular static meshes whose bounding spheres
// overlap the camera even when the geometry is off-screen. A tighter AABB
// filter is render-only; the independently loaded collider is never toggled.
export function cullFriendScenery(camera) {
  if (world.mapId !== 'friend') return;
  camera.updateMatrixWorld();
  viewFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const { mesh, box } of islandRenderBounds) mesh.visible = viewFrustum.intersectsBox(box);
}


export function buildWorld(mapId = 'garage', preparedBR = null) {
  if (!Object.hasOwn(MAPS, mapId)) throw new Error('Unknown map: ' + mapId);
  const cfg = MAPS[mapId];
  clearWalls();
  world.disposeBr2VisualBatches?.();
  world.launchBay?.dispose();
  world.friendWeather?.dispose();
  world.friendWeather=null;
  world.mapId = mapId; world.cfg = cfg;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.sky);
  scene.fog = new THREE.Fog(cfg.sky, cfg.fog[0], cfg.fog[1]);

  // baked-feel rig: lower ambient fill + stronger low sun for definition,
  // no dynamic shadow cost (pairs with ACES tone mapping set in main.js)
  if (mapId === 'br2' || mapId === 'ffbay') {
    // brighter rig, close to the intake preview lighting the pack was authored against
    const hemi = new THREE.HemisphereLight(0xd9e9ff, 0x8c8473, 1.6);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe6bd, 2.4);
    sun.position.set(-440, 590, 260);
    scene.add(sun);
  } else if (cfg.arenaSet) {
    scene.add(new THREE.HemisphereLight(0xd8e7f5,0x9b866e,1.45));
    const sun = new THREE.DirectionalLight(SQUAD_ARENAS[mapId].light,2.15);sun.position.set(-440,590,260);scene.add(sun);
  } else if (mapId !== 'verdant') {
    const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x2e3a47, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe8c8, 3.1);
    sun.position.set(42, 34, 18);
    scene.add(sun);
    if(mapId==='friend') {
      world.friendWeather=makeFriendWeather(scene,hemi,sun);
      let setting='day'; try { setting=localStorage.getItem('ih_friend_weather')||'day'; } catch {}
      world.friendWeather.set(setting);
    }
  }

  // br2 composes its scene + collision from the supplied pack's placements;
  // every other map is a single prebuilt GLB (optionally with a collider GLB).
  if(mapId==='saltbreakReview'&&!preparedBR)throw Error('Missing verified Saltbreak procedural bundle');
  const composed = mapId==='saltbreakReview' ? preparedBR : mapId === 'br2' ? preparedBR ?? composeBr2World() : mapId === 'ffbay' ? preparedBR ?? composeFfWorld(A) : null;
  world.saltbreakReview = mapId==='saltbreakReview' ? preparedBR : null;
  const launchBay = mapId === 'waiting' ? makeLaunchBay() : null;
  world.launchBay = launchBay;
  world.waterMixer = composed ? composed.waterMixer : null;
  world.cullBr2 = composed ? composed.cullBr2 : null;
  world.bigHouseLoot = composed?.bigHouseLoot ?? null;
  world.tunnelLoot = composed?.tunnelLoot ?? null;
  world.disposeBr2VisualBatches = composed?.disposeVisualBatches ?? null;
  world.brDiagTargets = composed?.diagTargets ?? null;
  world.terrainGroundAt = composed ? composed.terrainGroundAt : null;
  world.inStructureCell = composed ? composed.inStructureCell : null;
  world.brWindows = composed?.windows || [];
  const crossroads=cfg.arenaSet?(SQUAD_ARENAS[mapId].compactLayout?composeCompact(mapId):composeCrossroads(mapId)):null;
  const map = launchBay?.visual ?? crossroads?.visual ?? (composed ? composed.visual : A.gltf[cfg.mapKey].scene);
  if(mapId==='depot') for(const name of ['Character','spwan_point___blue_','spwan_point__red_'])map.getObjectByName(name)?.removeFromParent();
  scene.add(map);
  if(mapId==='friend')world.friendWeather?.attach(map);
  if (composed) console.log('[' + mapId + '] composed', JSON.stringify(composed.visual.userData.stats));
  islandRenderBounds = [];
  cullVerdant = null;
  if (mapId === 'verdant') {
    bakeVerdantScenery(map);
    if (!verdantCullers.has(map)) verdantCullers.set(map, makeVerdantCuller(map));
    cullVerdant = verdantCullers.get(map);
  }
  if (mapId === 'lagoon') {
    // Terrain textures come from custom export metadata; log what got applied
    // so a wrong-format export is visible instead of silently untextured.
    const applied = applyLagoonTerrain(map);
    console.log('[lagoon] terrain materials applied:', JSON.stringify(applied));
  }
  if (mapId === 'friend') {
    map.updateMatrixWorld(true);
    map.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.morphTargetInfluences?.length || !mesh.geometry) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      if (!box.isEmpty()) islandRenderBounds.push({mesh, box});
    });
  }

  // collision mesh: invisible, used for all raycasts
  const col = launchBay?.collision ?? crossroads?.collision ?? (composed ? composed.collision : (cfg.colKey ? A.gltf[cfg.colKey].scene : map.clone(true)));
  col.visible = false;
  if (mapId === 'verdant' && new URLSearchParams(location.search).has('localColliderDebug')) {
    // Local-only debug: show the actual player collision surfaces near the player.
    // One clone per subtree lets us restore the source assets after a debug visit.
    const debugCollision = col.clone(true);
    debugCollision.traverse(o => {
      if (o.isMesh) {
        o.visible = true;
        o.frustumCulled = false;
        o.material = new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
      }
    });
    debugCollision.visible = true;
    scene.add(debugCollision);
    world.localColliderDebug = { mesh: debugCollision, radius: 22 };
  }
  // double-sided so downward rays cannot slip through faces wound the wrong way
  col.traverse(o => { if (o.material) o.material.side = THREE.DoubleSide; });
  col.updateMatrixWorld(true);
  bvhify(col,mapId==='saltbreakReview');
  const useCollisionGrid = (mapId==='br2'||mapId==='ffbay'||mapId==='saltbreakReview'||cfg.arenaSet)&&!legacyCollision;
  castVerdantStatic = (mapId === 'verdant' || useCollisionGrid) && !legacyCollision ? indexStaticCollider(col, useCollisionGrid) : null;
  world.collisionBroadphase = castVerdantStatic ? (useCollisionGrid ? 'grid' : 'flat') : 'none';
  scene.add(col);
  world.collision = col;
  world.scene = scene;

  // bounds from collision
  const box = new THREE.Box3().setFromObject(col);
  world.bounds = box;
  box.getCenter(world.center);

  // zone ring visual
  const zg = new THREE.CylinderGeometry(1, 1, 30, 48, 1, true);
  const zm = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  world.zone.mesh = new THREE.Mesh(zg, zm);
  world.zone.mesh.visible = false;
  scene.add(world.zone.mesh);

  world.openingHeading=crossroads?.protectedStart?.heading??null;
  if (crossroads) {
    world.center.set(0,0,0);
    const squad=x=>[0,-4,4,8].map(z=>new THREE.Vector3(x,0,z));
    const spawnX=SQUAD_ARENAS[mapId].w/2-6;
    world.spawns=crossroads.protectedStart?.spawns??{blue:squad(-spawnX),red:squad(spawnX)};
    world.zone.cx=world.zone.cz=0;world.zone.r0=Math.hypot(SQUAD_ARENAS[mapId].w,SQUAD_ARENAS[mapId].h)/2*0.92;
  } else if (mapId==='saltbreakReview') {
    // Classic (unstretched) Saltbreak: the mill spawns are the base map's own
    // coordinates. The 2.5x stretch belonged to the spread module, which this
    // build does not use; scaling here sent every spawn probe to (-225, 557) and
    // beyond, off the 768 m island, where groundAt finds no tile and returns
    // null. The throw that followed is what the deploy path reported as
    // COULD NOT DEPLOY.
    const ground=(x,z)=>{const y=groundAt(x,z,42,65);if(y===null)throw Error('Saltbreak review spawn unsupported');return new THREE.Vector3(x,y,z);};
    world.spawns={blue:[ground(-90,223),ground(-88,223),ground(-93,224),ground(-96,225)],red:[ground(-88,198),ground(-95,198),ground(-101,199),ground(-83,202)]};
    world.openingHeading={blue:Math.PI,red:0};
  } else if (mapId !== 'waiting') findSpawns(cfg);
  world.carProps = [];
  return scene;
}

// parked cars near the hangout spawn (props only, no driving)
const CAR_KEYS = ['car_corvette', 'car_gtr', 'car_monster', 'car_truck70'];
export function placeCars(base) {
  // clear any props from a previous visit
  for (const old of world.carProps) world.scene.remove(old);
  world.carProps = [];
  const by = base.y;
  let placed = 0;
  for (let i = 0; placed < CAR_KEYS.length && i < 24; i++) {
    const k = CAR_KEYS[placed];
    const g = A.gltf[k];
    if (!g) { placed++; continue; }
    const ang = i * 1.1 + 0.4;
    const r = 9 + (i % 3) * 5;
    const x = base.x + Math.cos(ang) * r, z = base.z + Math.sin(ang) * r;
    const gy = groundAt(x, z, by + 25, 90);
    if (gy === null || Math.abs(gy - by) > 4) continue;   // water or a roof: try the next spot
    const car = g.scene.clone(true);
    car.name = 'prop_' + k;
    car.position.set(x, 0, z);
    car.rotation.y = ang + Math.PI / 2;
    // normalize: real-car footprint ~4.6m long, wheels on the ground
    const bb = new THREE.Box3().setFromObject(car);
    const size = bb.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.z) || 4.6;
    const s = 4.6 / longest;
    if (s < 0.5 || s > 2) car.scale.setScalar(s);
    const bb2 = new THREE.Box3().setFromObject(car);
    car.position.y = gy - bb2.min.y;
    world.scene.add(car);
    world.carProps.push(car);
    placed++;
  }
}

const spawnMemo = new Map(); // mapId -> deterministic spawn layout (review F5)
function findSpawns(cfg) {
  // Authored spawns for the recovered Depot warehouse and the dedicated Outpost sector.
  if(cfg.spawns){
    world.center.y=cfg.spawns.blue[0][1];
    if(cfg.sector)world.center.set(cfg.sector.x,world.center.y,cfg.sector.z);
    world.spawns=Object.fromEntries(Object.entries(cfg.spawns).map(([team,pts])=>[team,pts.map(p=>new THREE.Vector3(...p))]));
    const {min,max}=world.bounds;
    world.zone.cx=world.center.x;world.zone.cz=world.center.z;
    world.zone.r0=cfg.sector?.radius ?? Math.max(Math.min(max.x-min.x,max.z-min.z)*RULES.zoneStart*.5,...[...world.spawns.blue,...world.spawns.red].map(p=>Math.hypot(p.x-world.zone.cx,p.z-world.zone.cz)+9));
    return;
  }
  const memoKey = world.mapId || cfg.mapKey || 'unknown';
  if (!spawnMemo.has(memoKey) && PRECOMPUTED_SPAWNS[memoKey]) {
    const pc = PRECOMPUTED_SPAWNS[memoKey];
    spawnMemo.set(memoKey, {
      center: new THREE.Vector3(...pc.center),
      blue: pc.blue.map(a => new THREE.Vector3(...a)), red: pc.red.map(a => new THREE.Vector3(...a)),
      zoneCx: pc.cx, zoneCz: pc.cz, zoneR0: pc.r0,
    });
  }
  const memo = spawnMemo.get(memoKey);
  if (memo) {
    world.center.copy(memo.center);
    world.spawns = { blue: memo.blue.map(v => v.clone()), red: memo.red.map(v => v.clone()) };
    world.zone.cx = memo.zoneCx; world.zone.cz = memo.zoneCz; world.zone.r0 = memo.zoneR0;
    return;
  }
  const ARENA = cfg.arena;
  const b = world.bounds;
  // The map carries decorative geometry far outside the arena (stray ice
  // chunks hundreds of units out, an iceberg underside far below), so raw
  // bounds and even trimmed percentiles get fooled. Sample a ground grid,
  // take the modal floor level, then keep only the LARGEST CONNECTED
  // cluster of playable cells - that is the arena.
  const N = 61;
  const dx = (ARENA.x1 - ARENA.x0) / (N - 1), dz = (ARENA.z1 - ARENA.z0) / (N - 1);
  const ys = new Array(N * N).fill(null);
  const hist = new Map();
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const y = groundAt(ARENA.x0 + i * dx, ARENA.z0 + j * dz, b.max.y + 5, 600);
    ys[i * N + j] = y;
    if (y !== null) { const k = Math.round(y / 2) * 2; hist.set(k, (hist.get(k) || 0) + 1); }
  }
  const floorY = hist.size ? [...hist.entries()].sort((p, q) => q[1] - p[1])[0][0] : 0;
  const ok = (i, j) => { const y = ys[i * N + j]; return y !== null && Math.abs(y - floorY) <= 8; };
  // largest connected component over playable cells
  const label = new Int32Array(N * N).fill(-1);
  let best = [], cur = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (!ok(i, j) || label[i * N + j] >= 0) continue;
    const comp = [];
    const stack = [[i, j]];
    label[i * N + j] = cur;
    while (stack.length) {
      const [ci, cj] = stack.pop();
      comp.push([ci, cj]);
      for (const [ni, nj] of [[ci-1,cj],[ci+1,cj],[ci,cj-1],[ci,cj+1]]) {
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        if (ok(ni, nj) && label[ni * N + nj] < 0) { label[ni * N + nj] = cur; stack.push([ni, nj]); }
      }
    }
    cur++;
    if (comp.length > best.length) best = comp;
  }
  let sizeX, sizeZ;
  const c = world.center;
  if (best.length >= 8) {
    const xs = best.map(([i]) => ARENA.x0 + i * dx);
    const zs = best.map(([, j]) => ARENA.z0 + j * dz);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    sizeX = x1 - x0 + dx; sizeZ = z1 - z0 + dz;
    c.set((x0 + x1) / 2, floorY, (z0 + z1) / 2);
    // spawn cells: rows near each z edge of the cluster, but only from
    // ERODED cells (all 4 neighbours playable) so spawns never sit on a
    // ledge or next to a collision hole
    const inBest = new Set(best.map(([i, j]) => i * N + j));
    const solid = best.filter(([i, j]) =>
      inBest.has((i-1)*N+j) && inBest.has((i+1)*N+j) && inBest.has(i*N+j-1) && inBest.has(i*N+j+1));
    const open = solid.filter(([i, j]) => { const x = ARENA.x0 + i * dx, z = ARENA.z0 + j * dz; const y = groundAt(x, z, floorY + 20, 40); return y !== null && spawnClear(x, y, z); });
    const pool = open.length >= 8 ? open : (solid.length >= 8 ? solid : best);
    const zEdge = sizeZ * 0.15;
    const blueCells = pool.filter(([, j]) => ARENA.z0 + j * dz <= z0 + zEdge);
    const redCells = pool.filter(([, j]) => ARENA.z0 + j * dz >= z1 - zEdge);
    const spread = (cellsArr) => {
      const sorted = [...cellsArr].sort((p, q) => p[0] - q[0]);
      const out = [];
      for (let k = 0; k < 5 && sorted.length; k++) {
        // skip cells whose surface is a roof or crate top instead of the arena floor (review)
        for (let t = 0; t < sorted.length; t++) {
          const [i, j] = sorted[Math.floor((k + 0.5) / 5 * sorted.length + t) % sorted.length];
          const x = ARENA.x0 + i * dx, z = ARENA.z0 + j * dz;
          const y = groundAt(x, z, floorY + 20, 40);
          if (y !== null && Math.abs(y - floorY) > 1) continue;
          out.push(new THREE.Vector3(x, y !== null ? y : floorY, z));
          break;
        }
      }
      return out;
    };
    world.spawns = { blue: spread(blueCells.length ? blueCells : pool), red: spread(redCells.length ? redCells : pool) };
  } else {
    sizeX = b.max.x - b.min.x; sizeZ = b.max.z - b.min.z;
    c.y = floorY;
    world.spawns = {
      blue: [new THREE.Vector3(c.x, floorY, c.z - sizeZ * 0.35)],
      red: [new THREE.Vector3(c.x, floorY, c.z + sizeZ * 0.35)],
    };
  }
  world.zone.cx = c.x; world.zone.cz = c.z;
  world.zone.r0 = Math.min(sizeX, sizeZ) * RULES.zoneStart * 0.5;
  spawnMemo.set(memoKey, {
    center: world.center.clone(),
    blue: world.spawns.blue.map(v => v.clone()), red: world.spawns.red.map(v => v.clone()),
    zoneCx: world.zone.cx, zoneCz: world.zone.cz, zoneR0: world.zone.r0,
  });
}

// ---- spawn clearance: no collider within ~0.9m at chest height ----
const CARDINALS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function spawnClear(x, y, z) {
  if (!world.collision) return true;
  for (const [dx, dz] of CARDINALS) {
    tmpV.set(x, y + 0.9, z);
    ray.set(tmpV, tmpV2.set(dx, 0, dz));
    ray.far = 0.9;
    if (tileHits().length) return false;
  }
  return true;
}

// ---- BR spawn sampler: n spread points across the playable cluster ----
const brPoolMemo = new Map(); // mapId -> precomputed candidate points (review F5)
function sampleBrPool(cfg, want) {
  const ARENA = cfg.arena;
  const c = world.center;
  const pts = [];
  let tries = 0;
  while (pts.length < want && tries < want * 40) {
    tries++;
    const x = ARENA.x0 + Math.random() * (ARENA.x1 - ARENA.x0);
    const z = ARENA.z0 + Math.random() * (ARENA.z1 - ARENA.z0);
    const y = groundAt(x, z, cfg.land ? 120 : c.y + 60, cfg.land ? 260 : 300);
    if (y === null) continue;
    if (cfg.land ? (y < cfg.land[0] || y > cfg.land[1]) : Math.abs(y - c.y) > 10) continue;
    if (pts.some(p => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < 18 * 18)) continue;
    if (world.terrainGroundAt) {
      const terrainY = world.terrainGroundAt(x, z);
      if (terrainY === null || y - terrainY > 2) continue; // reject roofs; keep low docks and steps
    }
    if (!spawnClear(x, y, z)) continue;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return pts;
}
export function brSpawnPoints(n) {
  const cfg = world.cfg || MAPS.br2;
  const c = world.center;
  const key = world.mapId || cfg.mapKey || 'unknown';
  let pool = brPoolMemo.get(key);
  if (!pool && PRECOMPUTED_BRPOOL[key]) { pool = PRECOMPUTED_BRPOOL[key].map(a => new THREE.Vector3(...a)); brPoolMemo.set(key, pool); }
  // sized to the ask, and regrown when a later ask is bigger (review F5):
  // a 1-spot hangout request must not leave crates and cars drawing from 24 candidates
  if (!pool || pool.length < Math.min(n, 20)) {
    const want = Math.max(24, Math.min(160, n * 4));
    if (!pool || pool.length < want) { pool = sampleBrPool(cfg, want); brPoolMemo.set(key, pool); }
  }
  // draw n spread points from a random offset, so layouts still vary per match
  const out = [];
  const start = pool.length ? (Math.random() * pool.length) | 0 : 0;
  for (let i = 0; i < pool.length && out.length < n; i++) {
    const p = pool[(start + i) % pool.length];
    if (out.some(q => (q.x - p.x) * (q.x - p.x) + (q.z - p.z) * (q.z - p.z) < 18 * 18)) continue;
    out.push(p.clone());
  }
  while (out.length < n) out.push(new THREE.Vector3(c.x + (Math.random() - 0.5) * 40, c.y, c.z + (Math.random() - 0.5) * 40));
  const mine = world.bigHouseLoot;
  if (mine && mine.length && out.length) {
    for (let i = 0; i < Math.min(mine.length, 4, out.length); i++) out[i] = mine[i].clone();
  }
  const tun = world.tunnelLoot;
  if (tun && tun.length && out.length) {
    for (let i = 0; i < Math.min(tun.length, 4, out.length); i++) out[out.length - 1 - i] = tun[i].clone();
  }
  return out;
}

// ---- collision queries ----
const closestFirst = (a, b) => a.distance - b.distance;
function tileHits(includeWalls = false) {
  if (!castVerdantStatic) {
    if (includeWalls && world.walls.length) return ray.intersectObjects([world.collision, ...world.walls.map(w => w.mesh)], true);
    return ray.intersectObject(world.collision, true);
  }
  const hits = castVerdantStatic(ray, []);
  if (includeWalls && world.walls.length) return ray.intersectObjects(world.walls.map(w => w.mesh), true, hits);
  return hits.sort(closestFirst);
}
export function groundAt(x, z, fromY = 50, maxDist = 200) {
  tmpV.set(x, fromY, z);
  ray.set(tmpV, DOWN);
  ray.far = maxDist;
  const hits = tileHits();
  return hits.length ? hits[0].point.y : null;
}

export function rayHit(origin, dir, far = 100) {
  ray.set(origin, dir);
  ray.far = far;
  const hits = tileHits(true);
  return hits.length ? hits[0] : null;
}

// The closest face may be rollable terrain. In that case keep looking,
// including for later faces of that same mesh and for real walls behind it.
export function rayHitBlocking(origin, dir, far, blocks) {
  const hit = rayHit(origin, dir, far);
  if (!hit || blocks(hit)) return hit;
  const old = ray.firstHitOnly;
  try {
    ray.firstHitOnly = false;
    return tileHits(true).find(blocks) ?? null;
  } finally { ray.firstHitOnly = old; }
}

export function losClear(a, b) {
  tmpV.copy(b).sub(a);
  const d = tmpV.length();
  tmpV.normalize();
  const hit = rayHit(a, tmpV, d);
  return !hit;
}

// ---- frost walls ----
// Contacts trace the curved foot of the recovered GLB in its +Y-up space.
const WALL_SCALE = 1.6, WALL_FORWARD = 2.2, WALL_BASE = -0.0091;
const WALL_CONTACTS = [[-1.95,-.25],[-1.5,.06],[-.92,.47],[0,.73],[.92,.46],[1.5,.04],[1.88,-.25]];
const wallOrigin = new THREE.Vector3(), wallDir = new THREE.Vector3();
const wallNormal = new THREE.Vector3(), wallNormalMatrix = new THREE.Matrix3();
function wallSupport(x, z, fromY, reach) {
  tmpV.set(x, fromY, z);
  ray.set(tmpV, DOWN);
  ray.far = reach;
  const hit = tileHits()[0]; // Static ground only, never another gloo wall.
  if (!hit?.face) return null;
  wallNormal.copy(hit.face.normal).applyMatrix3(wallNormalMatrix.getNormalMatrix(hit.object.matrixWorld)).normalize();
  return wallNormal.y >= .58 ? hit.point.y : null;
}
// Build 117: yaw here is the PLAYER yaw. Forward is (-sin, -cos), same as
// movement/shooting in main.js. The old call sites passed yaw+PI and this
// function used (sin, cos) — two flips that cancelled on paper but made the
// behind-the-player report impossible to reason about. One convention now,
// and the candidate is asserted in front of the player before it can place.
function wallPoint(pos, yaw, forwardDist = WALL_FORWARD) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  // Use the walkable layer under the player's current position, even mid-jump.
  const floor = wallSupport(pos.x, pos.z, pos.y + .25, 3.5);
  const px = pos.x + fx * forwardDist, pz = pos.z + fz * forwardDist;
  if ((px - pos.x) * fx + (pz - pos.z) * fz <= 0) return null; // never behind
  if (floor === null) return null; // No reliable floor for even a world-space preview.
  const center = wallSupport(px, pz, floor + .65, 1.9);
  let low = Infinity, high = -Infinity, unsupported = false;
  for (const [x, z] of WALL_CONTACTS) {
    const support = wallSupport(px + WALL_SCALE * (fz*x + fx*z), pz + WALL_SCALE * (-fx*x + fz*z), floor + .65, 1.9);
    if (support === null) { unsupported = true; continue; }
    low = Math.min(low, support); high = Math.max(high, support);
  }
  // Tolerance stays at 114's .48 (deliberate): .65 let the Echo lower ramp
  // accept a wall at downhill floor height with the ramp cutting through it.
  // Uneven ground refuses instead, and the red ghost marks the attempt.
  if (unsupported || high - low > .48) {
    // Rejected ghost sits at the player's floor height (on the surface the
    // player stands on), never buried under a ramp. Never inserted in
    // world.walls, has no collider and cannot be placed.
    return { px, pz, gy: floor, blocked: true };
  }
  // Base height = support at the wall centre (ramp surface mid-footprint),
  // not the downhill low contact. Fall back to low if centre probe missed.
  const gy = center !== null && center >= low && center <= high ? center : low;
  // Occupancy: ray from the player to every foot contact, not just centre.
  // A single centre ray let the closer fallback land inside the solid marble
  // spawn screen; any contact whose path is cut short by geometry blocks.
  let blocked = false;
  for (const [x, z] of WALL_CONTACTS) {
    const tx = px + WALL_SCALE * (fz*x + fx*z), tz = pz + WALL_SCALE * (-fx*x + fz*z);
    const dx = tx - pos.x, dz = tz - pos.z, dist = Math.hypot(dx, dz);
    if (dist < .01) continue;
    const hit = rayHit(wallOrigin.set(pos.x, Math.max(floor, gy) + .75, pos.z),
      wallDir.set(dx / dist, 0, dz / dist), dist + .8);
    // Low ground lip at the wall foot is not a blocker (last .25m ignored).
    if (hit && hit.distance < dist - .25) { blocked = true; break; }
  }
  return { px, pz, gy, blocked };
}
function setWallPose(mesh, yaw, point) {
  mesh.scale.setScalar(WALL_SCALE);
  mesh.rotation.y = yaw + Math.PI; // mesh faces the player, as before
  mesh.position.set(point.px, point.gy - WALL_BASE * WALL_SCALE - .045, point.pz);
}
let wallGhost = null;
export function clearWallPreview() {
  if (!wallGhost) return;
  wallGhost.removeFromParent();
  wallGhost.material.dispose();
  wallGhost = null;
}
export function previewWall(pos, yaw) {
  let point = wallPoint(pos, yaw);
  if (point?.blocked) for (const d of [1.9, 1.6, 2.5]) { const p = wallPoint(pos, yaw, d); if (p && !p.blocked) { point = p; break; } }
  if (!point) { clearWallPreview(); return false; }
  const valid = !point.blocked;
  // Build 117 ghost fix: buildWorld() makes a NEW scene per match, but the old
  // ghost stayed parented to the dead scene — preview silently gone after the
  // first map change. Re-create/re-add whenever it is not in the live scene.
  if (!wallGhost || wallGhost.parent !== world.scene) {
    if (wallGhost) { wallGhost.removeFromParent(); wallGhost.material?.dispose?.(); }
    if (!A.gltf.wall) return false;
    const material = new THREE.MeshBasicMaterial({transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide});
    wallGhost = A.gltf.wall.scene.clone(true);
    wallGhost.name = 'gloo-preview';
    wallGhost.traverse(o => { if (o.isMesh) { o.material = material; o.frustumCulled = false; } });
    wallGhost.material = material;
    wallGhost.frustumCulled = false;
    world.scene.add(wallGhost);
  }
  wallGhost.visible = true;
  wallGhost.material.color.setHex(valid ? 0x62bbff : 0xff282d);
  wallGhost.material.opacity = valid ? .49 : .60;
  // Restore 114 semantics: valid ghost depth-tested in-world; invalid (red)
  // ghost depthTest=false + renderOrder 8 so the refusal stays visible
  // through ramps/geometry instead of hiding under them.
  wallGhost.material.depthTest = valid;
  wallGhost.renderOrder = valid ? 0 : 8;
  setWallPose(wallGhost, yaw, point);
  return valid;
}
let glooIceMaterial=null;
export function deployWall(pos, yaw) {
  // Try the standard reach first, then closer/farther spots, so one bad
  // contact (ledge lip, prop) does not make the wall unplaceable everywhere.
  let point = null;
  for (const d of [WALL_FORWARD, 1.9, 1.6, 2.5]) { const p = wallPoint(pos, yaw, d); if (p && !p.blocked) { point = p; break; } }
  if (!point) return null;
  const mesh = A.gltf.wall.scene.clone(true);
  if(A.data.gloo_tex){
    if(!glooIceMaterial)glooIceMaterial=new THREE.MeshBasicMaterial({map:A.data.gloo_tex,color:0xb3d9f2,side:THREE.DoubleSide});
    mesh.traverse(o=>{if(o.isMesh)o.material=glooIceMaterial;});
  }
  setWallPose(mesh, yaw, point);
  world.scene.add(mesh);
  mesh.updateMatrixWorld(true);
  world.walls.push({ mesh, ttl: RULES.wallLifetime, hp: RULES.wallHp, stage: 0 });
  return mesh;
}

export function damageWall(object, damage) {
  let root = object;
  while (root && root.parent !== world.scene) root = root.parent;
  const n = world.walls.findIndex(w => w.mesh === root);
  if (n < 0) return false;
  const w = world.walls[n];
  w.hp -= damage;
  if (w.hp <= 0) removeWall(n, false);
  else setGlooDamage(w, w.hp <= RULES.wallHp * .34 ? 2 : w.hp <= RULES.wallHp * .70 ? 1 : 0);
  return true;
}

function removeWall(i, expired) {
  const [w] = world.walls.splice(i, 1);
  w.mesh.removeFromParent();
  breakGloo(world.scene, w.mesh, expired);
}
export function clearWalls() {
  for (const w of world.walls) w.mesh.removeFromParent();
  world.walls.length = 0;
  clearWallPreview();
  clearGlooShards();
}
export function updateWalls(dt) {
  updateGlooShards(dt);
  for (let i = world.walls.length - 1; i >= 0; i--) {
    const w = world.walls[i];
    w.ttl -= dt;
    // Visual barrier and collision stay exactly aligned through the final frame.
    if (w.ttl <= 0) removeWall(i, true);
  }
}

// ---- zone ----
export function zoneStart(phases, timeline=null) {
  const z = world.zone;
  z.phases = phases || RULES.zone;
  z.timeline=timeline;z.elapsed=0;
  z.phase = 0; z.timer = z.phases[0].delay;
  z.r = z.r0; z.target = z.r0; z.dps = timeline?.boundaryDps || 0; z.speed = 0; z.active = true;
  z.mesh.visible = true;
}
export function zoneReset() {
  const z = world.zone;
  z.active = false; z.dps = 0; z.r = z.r0; z.mesh.visible = false;
}
export function updateZone(dt) {
  const z = world.zone;
  if (!z.active) return;
  if(z.timeline){
    z.elapsed+=dt; let t=z.elapsed,r=z.r0,damage=z.timeline.boundaryDps || 0;
    const final=z.timeline.final ?? RULES.zoneFinal/RULES.zoneStart;
    for(const [i,p] of z.phases.entries()){
      if(t<p.delay)break;
      t-=p.delay; damage=p.dps;
      r=z.r0*THREE.MathUtils.lerp(1,final,(i+Math.min(1,t/p.shrink))/z.phases.length);
      if(t<p.shrink)break;t-=p.shrink;
    }
    z.r=r;z.dps=damage;z.mesh.scale.set(Math.max(.001,r),1,Math.max(.001,r));z.mesh.position.set(z.cx,world.center.y+15,z.cz);return;
  }
  z.timer -= dt;
  const phases = z.phases || RULES.zone;
  if (z.timer <= 0 && z.phase < phases.length) {
    const p = phases[z.phase];
    if (z.target === z.r && z.phase < phases.length) {
      // begin shrink toward next radius
      z.target = z.r0 * THREE.MathUtils.lerp(1, RULES.zoneFinal / RULES.zoneStart, (z.phase + 1) / phases.length);
      z.dps = p.dps;
      z.speed = p.speed || 0;
      z.timer = p.shrink;
      // close the gap across this phase's own shrink window unless a speed is given (review F6)
      z.rate = z.speed > 0 ? z.speed : (z.r - z.target) / Math.max(0.1, p.shrink);
      z.phase++;
    }
  }
  if (z.r > z.target) {
    z.r = Math.max(z.target, z.r - dt * (z.rate > 0 ? z.rate : (z.r0 * 0.5 / 12) * 2));
  }
  z.mesh.scale.set(z.r, 1, z.r);
  z.mesh.position.set(z.cx, world.center.y + 15, z.cz);
}
export function inZone(pos) {
  const z = world.zone;
  if (!z.active) return true;
  const dx = pos.x - z.cx, dz = pos.z - z.cz;
  return dx * dx + dz * dz <= z.r * z.r;
}
