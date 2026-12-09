// Ironhowl Rebuilt — main game orchestration.
import * as THREE from 'three';
import { loadAll, A, audioUnlock, playSound, musicStart, musicStop, musicSet } from './assets.js';
import { buildWorld, world, deployWall, updateWalls, zoneStart, zoneReset, updateZone, inZone, groundAt, rayHit } from './world.js';
import { makeCharacter, playAnim, Mover } from './actors.js';
import { Weapon, hitscan, applySpread, Effects } from './combat.js';
import { Bot } from './bots.js';
import { input, initInput, pollKeys, consumeLook, IS_TOUCH } from './input.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ui } from './ui.js';
import { RULES, WEAPONS, OPERATIVES, BOT_NAMES, PETS, MODES, damageAt, MOVE } from './config.js';

// ---------- renderer ----------
const canvas = document.getElementById('game');
const URLQ = new URLSearchParams(location.search);
const TESTMODE = URLQ.has('test');
const HQ = URLQ.has('hq'); // real-GPU test captures (cloud browser): full quality
// real GPUs get MSAA; the local headless software renderer can't afford it
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TESTMODE || HQ, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.05, 400);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (lobby.cam) { lobby.cam.aspect = camera.aspect; lobby.cam.updateProjectionMatrix(); }
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- state ----------
let savedSel = {};
try { savedSel = JSON.parse(localStorage.getItem('ih_sel') || '{}'); } catch (e) {}
const G = {
  state: 'loading',          // loading | menu | countdown | live | roundEnd | matchEnd
  sel: { op: savedSel.op || 'body', wep: savedSel.wep || 'ak47', pet: savedSel.pet || 'carrot', mode: savedSel.mode || 'ironclash' },
  fighters: [], bots: [],
  player: null,
  score: { blue: 0, red: 0 },
  roundT: 0, countT: 0,
  zoneTick: 0,
  menuChar: null, menuDance: false,
  effects: null,
  sens: 1, assist: true, musicOn: true,
};

// ---------- player ----------
function makePlayer() {
  return {
    name: 'YOU', team: 'blue', isPlayer: true,
    pos: new THREE.Vector3(), height: MOVE.standH, radius: MOVE.radius,
    hp: RULES.hp, alive: true,
    yaw: 0, pitch: 0, recoilP: 0,
    mover: null, weapon: new Weapon(G.sel.wep),
    wallCd: 0, char: null, lastDmgDir: 0,
  };
}

// view model (only used for a first-person view; hidden in third person)
let viewModel = null, viewBase = new THREE.Vector3(0.28, -0.26, -0.5), vmKick = 0;
const THIRD_PERSON = true;
function weaponModel(wepId) { return A.weapons[wepId] || A.weapons.ak47 || Object.values(A.weapons)[0]; }
function setViewModel(wepId) {
  if (viewModel) camera.remove(viewModel);
  const src = weaponModel(wepId);
  viewModel = src.clone(true);
  viewModel.scale.setScalar(0.5);
  // normalize: lay roughly horizontal in front of camera
  viewModel.rotation.set(0, Math.PI, 0);
  const box = new THREE.Box3().setFromObject(viewModel);
  const size = box.getSize(new THREE.Vector3());
  const s = 0.85 / Math.max(size.x, size.y, size.z);
  viewModel.scale.multiplyScalar(s);
  viewModel.position.copy(viewBase);
  viewModel.visible = !THIRD_PERSON;
  camera.add(viewModel);
}

// ---------- match setup ----------
function spawnFighters() {
  // clear old
  for (const f of G.fighters) if (f.char) world.scene.remove(f.char.group);
  G.fighters = []; G.bots = [];

  const p = makePlayer();
  G.player = p;
  const bs = world.spawns.blue;
  p.pos.copy(bs[0]);
  p.mover = new Mover(p.pos);
  // camera forward is (-sin yaw, -cos yaw), so face the arena center this way
  p.yaw = Math.atan2(-(world.center.x - p.pos.x), -(world.center.z - p.pos.z));
  // third-person body
  p.char = makeCharacter(G.sel.op);
  world.scene.add(p.char.group);
  playAnim(p.char, 'breathing_idle');
  attachWeapon(p.char, G.sel.wep);
  G.fighters.push(p);

  const mode = MODES.find(m => m.id === G.sel.mode) || MODES[1];

  // teammate bots
  for (let i = 1; i < mode.blue; i++) {
    const mate = makeBotFighter(BOT_NAMES.blue[i - 1] || 'MATE', 'blue', OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id, 'm4a1');
    mate.pos.copy(bs[Math.min(i, bs.length - 1)]).x += 2;
    G.fighters.push(mate); G.bots.push(new Bot(mate));
  }

  const rs = world.spawns.red;
  const enemyPool = ['ak47', 'mp40', 'scar', 'ump', 'm1014', 'kar98k'];
  for (let i = 0; i < mode.red; i++) {
    const op = OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id;
    const e = makeBotFighter(BOT_NAMES.red[i] || 'FOE' + i, 'red', op, enemyPool[Math.floor(Math.random() * enemyPool.length)]);
    e.pos.copy(rs[Math.min(i, rs.length - 1)]).x += i * 2 - 1;
    G.fighters.push(e); G.bots.push(new Bot(e));
  }
}

function attachWeapon(char, wepId) {
  const w = weaponModel(wepId).clone(true);
  const box = new THREE.Box3().setFromObject(w);
  const size = box.getSize(new THREE.Vector3());
  w.scale.multiplyScalar(1.1 / Math.max(size.x, size.y, size.z));
  const hand = char.inner.getObjectByName('RightHand');
  if (hand) { w.rotation.set(Math.PI / 2, 0, 0); hand.add(w); }
}

function makeBotFighter(name, team, opId, wepId) {
  const char = makeCharacter(opId);
  world.scene.add(char.group);
  playAnim(char, 'breathing_idle');
  attachWeapon(char, wepId);
  return {
    name, team, isPlayer: false,
    pos: new THREE.Vector3(), height: MOVE.standH, radius: MOVE.radius,
    hp: RULES.hp, alive: true,
    weapon: new Weapon(wepId), char, wallCd: 0,
  };
}

function startMatch() {
  G.score.blue = 0; G.score.red = 0;
  musicStop();
  ui.showMenu(false);
  ui.showHud(true);
  // lobby scene stays alive in the background; we just stop rendering it
  startRound();
}

function startRound() {
  spawnFighters();
  for (const w of [...world.walls]) { world.scene.remove(w.mesh); }
  world.walls.length = 0;
  zoneReset();
  G.state = 'countdown';
  G.countT = RULES.buySeconds;
  G.roundT = RULES.roundSeconds;
  G.player.wallCd = 0;
  setViewModel(G.sel.wep);
  playSound('spawn', 0.5);
  ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), 'GET READY', 1800);
}

function endRound(winner) {
  if (winner) {
    G.score[winner]++;
    ui.banner(winner === 'blue' ? 'ROUND WON' : 'ROUND LOST', winner === 'blue' ? 'Nice work' : 'Regroup', 2500);
    if (winner === 'blue') playSound('buy', 0.5);
  } else {
    ui.banner('ROUND DRAW', '', 2000);
  }
  zoneReset();
  if (G.score.blue >= RULES.roundsToWin || G.score.red >= RULES.roundsToWin) {
    G.state = 'matchEnd';
    const won = G.score.blue > G.score.red;
    ui.banner(won ? 'VICTORY' : 'DEFEAT', `${G.score.blue} — ${G.score.red}`, 0);
    if (won) playSound('victory', 0.7);
    setTimeout(backToMenu, 5000);
  } else {
    G.state = 'roundEnd';
    G.countT = 4;
  }
}

function backToMenu() {
  G.state = 'menu';
  ui.showHud(false);
  ui.showMenu(true);
  ui.banner('', '', 1);
  for (const f of G.fighters) if (f.char) world.scene.remove(f.char.group);
  G.fighters = []; G.bots = [];
  zoneReset();
  menuScene();
  if (G.musicOn) { musicStart(); }
}

function aliveCount(team) { return G.fighters.filter(f => f.team === team && f.alive).length; }

// ---------- damage ----------
function damageFighter(victim, amount, killer, head) {
  if (!victim.alive || G.state !== 'live') return;
  victim.hp -= amount;
  if (victim.isPlayer) { ui.damageFlash(); playSound(Math.random() < 0.5 ? 'hurt' : 'hurt2', 0.4); }
  if (victim.hp <= 0) {
    victim.hp = 0; victim.alive = false;
    ui.killfeed(killer.name, killer.team, victim.name, victim.team, head);
    if (killer.isPlayer) { playSound('kill', 0.6); }
    if (victim.isPlayer) { playSound('death', 0.6); ui.banner('ELIMINATED', 'watching your teammate', 0); }
    if (victim.char) playAnim(victim.char, Math.random() < 0.5 ? 'death_back' : 'rifle_death', 0.1, true);
    // check round end
    if (aliveCount('blue') === 0) endRound('red');
    else if (aliveCount('red') === 0) endRound('blue');
  }
}

// player shot with aim assist
const shotOrigin = new THREE.Vector3(), shotDir = new THREE.Vector3();
function playerShoot() {
  const p = G.player, w = p.weapon;
  camera.getWorldPosition(shotOrigin);
  camera.getWorldDirection(shotDir);

  // touch aim assist: bend toward the closest enemy near the crosshair
  if (IS_TOUCH && G.assist) {
    let bestAng = 0.06, bestDir = null;
    for (const f of G.fighters) {
      if (f.team === 'blue' || !f.alive) continue;
      const to = new THREE.Vector3(f.pos.x, f.pos.y + f.height * 0.55, f.pos.z).sub(shotOrigin).normalize();
      const ang = to.angleTo(shotDir);
      if (ang < bestAng) { bestAng = ang; bestDir = to; }
    }
    if (bestDir) shotDir.lerp(bestDir, 0.55).normalize();
  }

  const def = w.def;
  const moving = p.mover && (Math.abs(p.mover.vel.x) + Math.abs(p.mover.vel.z)) > 1.5;
  let spread = def.spread * (input.ads ? 0.35 : 1) * (p.mover && p.mover.crouched ? 0.75 : 1) * (moving ? 1.5 : 1);
  spread += w.recoil * 0.012;

  const muzzle = new THREE.Vector3();
  if (viewModel) viewModel.getWorldPosition(muzzle); else muzzle.copy(shotOrigin);

  const shots = def.shots || 1;
  for (let i = 0; i < shots; i++) {
    const dir = applySpread(shotDir, spread);
    const hit = hitscan(p, shotOrigin, dir, G.fighters);
    const end = hit ? hit.point : shotOrigin.clone().addScaledVector(dir, 120);
    G.effects.tracer(muzzle, end);
    if (hit && hit.fighter) {
      const dmg = damageAt(w.id, hit.dist, hit.head);
      damageFighter(hit.fighter, dmg, p, hit.head);
      ui.hitmarker(hit.head);
      playSound('hit', 0.45);
    }
  }
  playSound(def.sound, 0.5);
  vmKick = 1;
  p.recoilP += 0.011 * def.recoil;
  w.onShot();
}

// ---------- lobby scene (original-style dark studio + character + pet) ----------
const lobby = { scene: null, cam: null, char: null, pet: null, petBaseY: 0 };
function buildLobbyScene() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x070b12);
  s.fog = new THREE.Fog(0x070b12, 9, 26);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(16, 48),
    new THREE.MeshStandardMaterial({ color: 0x131924, roughness: 0.5, metalness: 0.15 })
  );
  ground.rotation.x = -Math.PI / 2;
  s.add(ground);
  // faint emissive floor ring for depth
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 2.55, 48),
    new THREE.MeshBasicMaterial({ color: 0x1c3a4d, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01;
  s.add(ring);
  s.add(new THREE.AmbientLight(0x53677f, 0.35));
  s.add(new THREE.HemisphereLight(0x8fb6d9, 0x141a26, 0.25));
  const key = new THREE.SpotLight(0xfff1dd, 700, 30, Math.PI / 5, 0.45, 1.6);
  key.position.set(2.5, 6.5, 4.5);
  s.add(key);
  const rim = new THREE.PointLight(0x38bdf8, 120, 20, 1.8);
  rim.position.set(-2.5, 2.6, -2.5);
  s.add(rim);
  const warm = new THREE.PointLight(0xf59e0b, 60, 16, 1.9);
  warm.position.set(3.5, 1.2, -1.5);
  s.add(warm);
  // falling snow: one Points cloud, recycled flakes (cheap on phones)
  const SNOW_N = 650;
  const pos = new Float32Array(SNOW_N * 3);
  const spd = new Float32Array(SNOW_N);
  for (let i = 0; i < SNOW_N; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * 8;
    pos[i * 3 + 1] = Math.random() * 9;
    pos[i * 3 + 2] = (Math.random() * 2 - 1) * 8;
    spd[i] = 0.5 + Math.random() * 0.9;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g2 = cv.getContext('2d');
  const grad = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(230,240,255,0.7)');
  grad.addColorStop(1, 'rgba(230,240,255,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(cv), color: 0xe6f0ff, size: 0.055,
    sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  snow.frustumCulled = false;
  s.add(snow);
  lobby.snow = snow;
  lobby.snowSpd = spd;
  lobby.scene = s;
  lobby.cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 100);
}

function menuScene() {
  // (re)spawn the lobby character + pet from current selection
  if (lobby.char) lobby.scene.remove(lobby.char.group);
  lobby.char = makeCharacter(G.sel.op);
  lobby.char.group.position.set(0, 0, 0);
  lobby.char.group.rotation.y = 0; // model faces +Z, toward the camera
  lobby.scene.add(lobby.char.group);
  playAnim(lobby.char, 'breathing_idle');
  attachWeapon(lobby.char, G.sel.wep);

  if (lobby.pet) { lobby.scene.remove(lobby.pet); lobby.pet = null; }
  const petDef = PETS.find(pt => pt.id === G.sel.pet);
  if (petDef && petDef.model && A.gltf[petDef.model]) {
    const pet = A.gltf[petDef.model].scene.clone(true);
    const box = new THREE.Box3().setFromObject(pet);
    const size = box.getSize(new THREE.Vector3());
    pet.scale.multiplyScalar(0.42 / Math.max(size.x, size.y, size.z));
    const box2 = new THREE.Box3().setFromObject(pet);
    pet.position.set(0.95, -box2.min.y, -0.15);
    lobby.petBaseY = pet.position.y;
    lobby.scene.add(pet);
    lobby.pet = pet;
  }
}

function lobbyFrame(dt) {
  if (lobby.char) lobby.char.mixer.update(dt);
  const t = performance.now() / 1000;
  if (lobby.pet) {
    lobby.pet.position.y = lobby.petBaseY + Math.sin(t * 2.2) * 0.03;
    lobby.pet.rotation.y = Math.sin(t * 0.6) * 0.5;
  }
  // snow fall + drift
  if (lobby.snow) {
    const arr = lobby.snow.geometry.attributes.position.array;
    for (let i = 0; i < lobby.snowSpd.length; i++) {
      arr[i * 3 + 1] -= lobby.snowSpd[i] * dt;
      arr[i * 3] += Math.sin(t * 0.8 + i * 1.7) * dt * 0.12;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 9;
    }
    lobby.snow.geometry.attributes.position.needsUpdate = true;
  }
  // slow cinematic sway
  const a = Math.sin(t * 0.12) * 0.22;
  lobby.cam.position.set(Math.sin(a) * 3.0, 1.5 + Math.sin(t * 0.2) * 0.05, Math.cos(a) * 3.0);
  lobby.cam.lookAt(0, 0.95, 0);
  renderer.render(lobby.scene, lobby.cam);
}

// ---------- boot ----------
(async () => {
  const params = new URLSearchParams(location.search);
  const testMode = params.has('test');
  await loadAll(ui.showLoading, renderer, testMode, params.has('lite'));
  buildWorld();
  world.scene.add(camera);   // so the view model (camera child) renders
  // soft fill that follows the camera so the player's back is not in shadow
  const fill = new THREE.PointLight(0xd8ecff, 30, 12, 1.6);
  fill.position.set(0.4, 0.8, 1.2);
  camera.add(fill);
  // image-based lighting so metallic/textured materials do not render black
  const pmrem = new THREE.PMREMGenerator(renderer);
  world.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  world.scene.environmentIntensity = 0.8;
  G.effects = new Effects(world.scene);
  ui.hideLoading();
  G.state = 'menu';
  ui.showMenu(true);
  buildLobbyScene();
  const saveSel = () => { try { localStorage.setItem('ih_sel', JSON.stringify(G.sel)); } catch (e) {} };
  const lobbyActions = {
    dances: A.danceClips.map(c => c.name),
    onOp: () => { saveSel(); if (G.state === 'menu') menuScene(); },
    onWep: () => { saveSel(); if (G.state === 'menu') menuScene(); },
    onPet: () => { saveSel(); if (G.state === 'menu') menuScene(); },
    onMode: () => { saveSel(); ui.buildLobby(G.sel, lobbyActions); },
    onDance: (name) => { if (lobby.char) playAnim(lobby.char, name); },
    onPlay: () => { audioUnlock(); startMatch(); },
    onSetting: (k, v) => {
      if (k === 'sens') G.sens = v;
      if (k === 'assist') G.assist = v;
      if (k === 'music') { G.musicOn = v; if (!v) musicStop(); else if (G.state === 'menu') musicStart(); }
    },
  };
  ui.buildLobby(G.sel, lobbyActions);
  menuScene();
  const firstGesture = () => { audioUnlock(); if (G.musicOn && G.state === 'menu') musicStart(); };
  addEventListener('pointerdown', firstGesture, { once: true });
  addEventListener('touchstart', firstGesture, { once: true });
  // lobby UI click blips (menu only, not in-match)
  document.addEventListener('click', (e) => {
    if (G.state !== 'menu') return;
    if (e.target.closest && e.target.closest('#menu button, #sheet button, #sheet .pick')) playSound('click', 0.5);
  });

  initInput(canvas, { canLock: () => G.state === 'live' || G.state === 'countdown' });
  if (G.musicOn) { /* starts after first gesture */ }
  if (!URLQ.has('test') || URLQ.has('hq')) requestAnimationFrame(loop);
})();

// ---------- frame loop ----------
const clock = new THREE.Clock();
const lookSensBase = 0.0023;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  frame(dt, true);
}

function frame(dt, doRender) {
  const p = G.player;

  if (G.state === 'menu') {
    if (doRender) lobbyFrame(dt);
    return;
  }

  pollKeys();

  // ---- countdown ----
  if (G.state === 'countdown') {
    G.countT -= dt;
    ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), 'Starting in ' + Math.ceil(G.countT), 300);
    if (G.countT <= 0) {
      G.state = 'live';
      zoneStart();
      ui.banner('FIGHT', '', 900);
    }
  }
  if (G.state === 'roundEnd') {
    G.countT -= dt;
    if (G.countT <= 0) startRound();
  }

  // ---- player ----
  const alive = p && p.alive;
  if (p && (G.state === 'live' || G.state === 'countdown')) {
    if (alive) {
      // look
      const [dx, dy] = consumeLook(lookSensBase * G.sens * (input.ads ? 0.6 : 1));
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy, -1.45, 1.45);
      p.recoilP = Math.max(0, p.recoilP - dt * 0.35);

      // move (camera-relative)
      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
      const wx = input.move.x * cos - input.move.y * sin;
      const wz = -input.move.x * sin - input.move.y * cos;
      const speedMul = input.ads ? MOVE.adsMul : 1;
      p.mover.update(dt, wx, wz, input.sprint && !input.ads, input.crouch, input.jumpPressed, speedMul);
      p.pos.copy(p.mover.pos);
      p.height = p.mover.heightNow();
      p.weapon.update(dt);
      p.wallCd -= dt;

      // actions
      if (input.reloadPressed) p.weapon.startReload();
      if (input.wallPressed && p.wallCd <= 0) {
        deployWall(p.pos, p.yaw + Math.PI);
        p.wallCd = RULES.wallCooldown;
        playSound('buy', 0.4);
      }
      if (G.state === 'live') {
        const def = p.weapon.def;
        const semiOk = !p._fireHeld || (def.mode === 'burst' && p.weapon.burstLeft > 0);
        if (input.fire && p.weapon.canFire() && (def.mode === 'auto' || semiOk)) {
          if (def.mode === 'burst' && p.weapon.burstLeft === 0) p.weapon.startBurst();
          playerShoot();
        }
        if (input.fire && p.weapon.def.mag > 0 && p.weapon.ammo === 0 && p.weapon.reloading <= 0) p.weapon.startReload();
      }
      p._fireHeld = input.fire;

      // zone damage
      G.zoneTick -= dt;
      if (G.zoneTick <= 0) {
        G.zoneTick = 0.5;
        if (!inZone(p.pos) && world.zone.dps > 0) {
          damageFighter(p, world.zone.dps * 0.5, { name: 'THE STORM', team: 'red' }, false);
          ui.zoneTint(true);
        } else ui.zoneTint(false);
      }

      // third-person body follows the mover
      if (p.char) {
        p.char.group.position.copy(p.pos);
        p.char.group.rotation.y = p.yaw + Math.PI;
        const hSpeed = Math.hypot(p.mover.vel.x, p.mover.vel.z);
        if (!p.alive) { /* death anim handled in damageFighter */ }
        else if (!p.mover.grounded) playAnim(p.char, 'rifle_jump');
        else if (p.mover.crouched) playAnim(p.char, hSpeed > 1 ? 'crouch_walk' : 'crouch_idle');
        else if (hSpeed > 1) playAnim(p.char, input.sprint && !input.ads ? 'run_unarmed' : 'rifle_run');
        else playAnim(p.char, 'rifle_aiming_idle');
        p.char.mixer.update(dt);
      }

      // camera: third-person boom over the right shoulder, wall-clamped
      const eyeH = p.height - MOVE.eyeOff;
      camera.rotation.set(0, 0, 0);
      camera.rotateY(p.yaw);
      camera.rotateX(p.pitch + p.recoilP);
      if (THIRD_PERSON) {
        const back = input.ads ? 1.35 : 2.5;
        const up = (input.ads ? 1.3 : 1.55) - eyeH;
        const side = input.ads ? 0.42 : 0.65;
        const eye = new THREE.Vector3(p.pos.x, p.pos.y + eyeH, p.pos.z);
        const off = new THREE.Vector3(side, up, back).applyQuaternion(camera.quaternion);
        const desired = eye.clone().add(off);
        const dir = desired.clone().sub(eye);
        const len = dir.length();
        dir.normalize();
        const hit = rayHit(eye, dir, len + 0.3);
        if (hit) desired.copy(eye).addScaledVector(dir, Math.max(0.35, hit.distance - 0.3));
        camera.position.copy(desired);
      } else {
        camera.position.set(p.pos.x, p.pos.y + eyeH, p.pos.z);
      }

      // fov / ads
      const targetFov = 78 / (input.ads ? p.weapon.def.zoom : 1);
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
      camera.updateProjectionMatrix();

      // view model sway/kick
      if (viewModel) {
        vmKick = Math.max(0, vmKick - dt * 6);
        const bob = p.mover.grounded && (Math.abs(p.mover.vel.x) + Math.abs(p.mover.vel.z)) > 1 ? Math.sin(performance.now() / 90) * 0.012 : 0;
        const adsPos = input.ads ? new THREE.Vector3(0, -0.175, -0.42) : viewBase;
        viewModel.position.lerp(new THREE.Vector3(adsPos.x, adsPos.y + bob, adsPos.z + vmKick * 0.06), 0.35);
        viewModel.rotation.set(vmKick * 0.09, Math.PI, 0);
      }
      ui.crosshair(p.weapon.def.spread * 2200 * (input.ads ? 0.4 : 1) + p.weapon.recoil * 26, !input.ads || p.weapon.def.zoom < 2);
    } else {
      consumeLook(1);
      // spectate teammate
      const mate = G.fighters.find(f => f.team === 'blue' && f.alive && !f.isPlayer);
      if (mate) {
        camera.position.set(mate.pos.x - Math.sin(performance.now() / 3000) * 6, mate.pos.y + 4.5, mate.pos.z - Math.cos(performance.now() / 3000) * 6);
        camera.lookAt(mate.pos.x, mate.pos.y + 1, mate.pos.z);
      }
    }
  }

  // ---- bots ----
  if (G.state === 'live' || G.state === 'countdown') {
    for (const b of G.bots) {
      if (G.state !== 'live') { b.f.char && b.f.char.mixer.update(dt); continue; }
      b.update(dt, G.fighters, {
        botShot: (botF, origin, dir) => {
          const hit = hitscan(botF, origin, dir, G.fighters);
          const end = hit ? hit.point : origin.clone().addScaledVector(dir, 120);
          G.effects.tracer(origin, end);
          if (hit && hit.fighter) {
            damageFighter(hit.fighter, damageAt(botF.weapon.id, hit.dist, hit.head), botF, hit.head);
          }
        },
      });
    }
  }

  // ---- world systems ----
  if (G.state === 'live') {
    G.roundT -= dt;
    updateZone(dt);
    // bot zone damage
    G.zoneTick2 = (G.zoneTick2 || 0) - dt;
    if (G.zoneTick2 <= 0) {
      G.zoneTick2 = 0.5;
      for (const f of G.fighters) {
        if (!f.isPlayer && f.alive && !inZone(f.pos) && world.zone.dps > 0) {
          damageFighter(f, world.zone.dps * 0.5, { name: 'THE STORM', team: f.team === 'blue' ? 'red' : 'blue' }, false);
        }
      }
    }
    if (G.roundT <= 0) {
      const bHp = G.fighters.filter(f => f.team === 'blue' && f.alive).reduce((s, f) => s + f.hp, 0);
      const rHp = G.fighters.filter(f => f.team === 'red' && f.alive).reduce((s, f) => s + f.hp, 0);
      endRound(bHp === rHp ? null : bHp > rHp ? 'blue' : 'red');
    }
  }
  updateWalls(dt);
  G.effects.update(dt);

  // ---- HUD ----
  if (p && G.state !== 'menu') {
    ui.hud(p.hp, RULES.hp, p.weapon.ammo, p.weapon.def.mag, p.weapon.def.name, p.wallCd, G.score.blue, G.score.red, G.state === 'live' ? G.roundT : G.countT);
  }

  renderer.render(world.scene, camera);
}

// ---------- test hooks (headless verification; harmless in production) ----------
const TEST = new URLSearchParams(location.search).has('test');
if (TEST) {
  window.__G = G;
  window.__LOBBY = lobby;
  window.__W = world;
  window.__CAM = camera;
  window.__THREE = THREE;
  window.__groundAt = groundAt;
  window.__input = input;
  window.__start = () => startMatch();
  window.__update = (dt) => frame(dt, false);
  window.__render = () => {
    if (G.state === 'menu') { lobbyFrame(0.016); }
    else renderer.render(world.scene, camera);
  };
}
