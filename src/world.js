// World: scene, map, collision queries, zone, frost walls, spawn points.
import * as THREE from 'three';
import { A } from './assets.js';
import { RULES } from './config.js';

export const world = {
  scene: null, collision: null, walls: [],   // walls: {mesh, hp, ttl}
  bounds: null, center: new THREE.Vector3(),
  spawns: { blue: [], red: [] },
  zone: { cx: 0, cz: 0, r0: 30, r: 30, target: 30, dps: 0, phase: 0, timer: 0, active: false, mesh: null },
};

const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);
const tmpV = new THREE.Vector3();

export function buildWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1620);
  scene.fog = new THREE.Fog(0x0e1620, 40, 140);

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x2a3140, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2df, 1.6);
  sun.position.set(30, 60, 20);
  scene.add(sun);

  const map = A.gltf.map.scene;
  scene.add(map);

  // collision mesh: invisible, used for all raycasts
  const col = A.gltf.collision.scene;
  col.visible = false;
  col.updateMatrixWorld(true);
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

  findSpawns();
  return scene;
}

function findSpawns() {
  const c = world.center, b = world.bounds;
  const sizeX = b.max.x - b.min.x, sizeZ = b.max.z - b.min.z;
  world.zone.cx = c.x; world.zone.cz = c.z;
  world.zone.r0 = Math.min(sizeX, sizeZ) * RULES.zoneStart * 0.5;

  const candidates = { blue: [], red: [] };
  const tryPoint = (x, z, out) => {
    const y = groundAt(x, z, b.max.y + 5);
    if (y !== null) out.push(new THREE.Vector3(x, y, z));
  };
  // sample along two opposite edges
  for (let i = -2; i <= 2; i++) {
    tryPoint(c.x + i * sizeX * 0.08, b.min.z + sizeZ * 0.12, candidates.blue);
    tryPoint(c.x + i * sizeX * 0.08, b.max.z - sizeZ * 0.12, candidates.red);
  }
  // fallback
  if (!candidates.blue.length) candidates.blue.push(new THREE.Vector3(c.x, c.y + 2, c.z - sizeZ * 0.35));
  if (!candidates.red.length) candidates.red.push(new THREE.Vector3(c.x, c.y + 2, c.z + sizeZ * 0.35));
  world.spawns = candidates;
}

// ---- collision queries ----
export function groundAt(x, z, fromY = 50, maxDist = 200) {
  tmpV.set(x, fromY, z);
  ray.set(tmpV, DOWN);
  ray.far = maxDist;
  const hits = ray.intersectObject(world.collision, true);
  return hits.length ? hits[0].point.y : null;
}

export function rayHit(origin, dir, far = 100) {
  ray.set(origin, dir);
  ray.far = far;
  const targets = [world.collision, ...world.walls.map(w => w.mesh)];
  const hits = ray.intersectObjects(targets, true);
  return hits.length ? hits[0] : null;
}

export function losClear(a, b) {
  tmpV.copy(b).sub(a);
  const d = tmpV.length();
  tmpV.normalize();
  const hit = rayHit(a, tmpV, d);
  return !hit;
}

// ---- frost walls ----
export function deployWall(pos, yaw) {
  const mesh = A.gltf.wall.scene.clone(true);
  mesh.scale.setScalar(1.6);
  mesh.rotation.y = yaw;
  // sit on ground in front of the deployer
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const px = pos.x + fwd.x * 2.2, pz = pos.z + fwd.z * 2.2;
  const gy = groundAt(px, pz, pos.y + 3);
  mesh.position.set(px, (gy !== null ? gy : pos.y) + 1.0, pz);
  world.scene.add(mesh);
  world.walls.push({ mesh, ttl: RULES.wallLifetime });
  return mesh;
}

export function updateWalls(dt) {
  for (let i = world.walls.length - 1; i >= 0; i--) {
    const w = world.walls[i];
    w.ttl -= dt;
    if (w.ttl < 2) w.mesh.position.y -= dt * 1.2;
    if (w.ttl <= 0) { world.scene.remove(w.mesh); world.walls.splice(i, 1); }
  }
}

// ---- zone ----
export function zoneStart() {
  const z = world.zone;
  z.phase = 0; z.timer = RULES.zone[0].delay;
  z.r = z.r0; z.target = z.r0; z.dps = 0; z.active = true;
  z.mesh.visible = true;
}
export function zoneReset() {
  const z = world.zone;
  z.active = false; z.dps = 0; z.r = z.r0; z.mesh.visible = false;
}
export function updateZone(dt) {
  const z = world.zone;
  if (!z.active) return;
  z.timer -= dt;
  const phases = RULES.zone;
  if (z.timer <= 0 && z.phase < phases.length) {
    const p = phases[z.phase];
    if (z.target === z.r && z.phase < phases.length) {
      // begin shrink toward next radius
      z.target = z.r0 * (RULES.zoneStart + (RULES.zoneFinal - RULES.zoneStart) * ((z.phase + 1) / phases.length)) / RULES.zoneStart * RULES.zoneStart;
      z.target = z.r0 * THREE.MathUtils.lerp(1, RULES.zoneFinal / RULES.zoneStart, (z.phase + 1) / phases.length);
      z.dps = p.dps;
      z.timer = p.shrink;
      z.phase++;
    }
  }
  if (z.r > z.target) {
    z.r = Math.max(z.target, z.r - dt * (z.r0 * 0.5 / 12) * 2);
  }
  z.mesh.scale.set(z.r, 1, z.r);
  z.mesh.position.set(z.cx, world.bounds.min.y + 15, z.cz);
}
export function inZone(pos) {
  const z = world.zone;
  if (!z.active) return true;
  const dx = pos.x - z.cx, dz = pos.z - z.cz;
  return dx * dx + dz * dz <= z.r * z.r;
}
