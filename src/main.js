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
import { RULES, WEAPONS, OPERATIVES, BOT_NAMES, damageAt, MOVE } from './config.js';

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
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- state ----------
const G = {
  state: 'loading',          // loading | menu | countdown | live | roundEnd | matchEnd
  sel: { op: 'body', wep: 'ak47' },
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

  // teammate bot
  const mate = makeBotFighter('MATE', 'blue', OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id, 'm4a1');
  mate.pos.copy(bs[Math.min(1, bs.length - 1)]).x += 2;
  G.fighters.push(mate); G.bots.push(new Bot(mate));

  const rs = world.spawns.red;
  const enemyPool = ['ak47', 'mp40', 'scar', 'ump', 'm1014', 'kar98k'];
  for (let i = 0; i < 2; i++) {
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
  if (G.menuChar) { world.scene.remove(G.menuChar.group); G.menuChar = null; }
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

// ---------- menu scene ----------
function menuScene() {
  if (G.menuChar) world.scene.remove(G.menuChar.group);
  G.menuChar = makeCharacter(G.sel.op);
  const c = world.center;
  const gy = groundAt(c.x, c.z, world.bounds.max.y + 5);
  G.menuChar.group.position.set(c.x, gy !== null ? gy : c.y, c.z);
  world.scene.add(G.menuChar.group);
  playAnim(G.menuChar, 'breathing_idle');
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
  ui.showMenu(true);
  ui.buildMenu(G.sel, () => { if (G.state === 'menu') menuScene(); });
  menuScene();

  document.getElementById('sens').oninput = (e) => { G.sens = e.target.value / 100; };
  document.getElementById('assist').onchange = (e) => { G.assist = e.target.checked; };
  document.getElementById('music').onchange = (e) => { G.musicOn = e.target.checked; if (!G.musicOn) musicStop(); else if (G.state === 'menu') musicStart(); };
  document.getElementById('playbtn').onclick = () => { audioUnlock(); startMatch(); };
  addEventListener('pointerdown', audioUnlock, { once: true });
  addEventListener('touchstart', audioUnlock, { once: true });

  initInput(canvas, { canLock: () => G.state === 'live' || G.state === 'countdown' });
  if (G.musicOn) { /* starts after first gesture */ }
  if (!new URLSearchParams(location.search).has('test')) requestAnimationFrame(loop);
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
    if (G.menuChar) {
      G.menuChar.mixer.update(dt);
      const t = performance.now() / 1000 * 0.25;
      const gp = G.menuChar.group.position;
      camera.position.set(gp.x + Math.sin(t) * 4.2, gp.y + 1.7, gp.z + Math.cos(t) * 4.2);
      camera.lookAt(gp.x, gp.y + 1.1, gp.z);
    }
    if (doRender) renderer.render(world.scene, camera);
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
        const back = input.ads ? 1.7 : 3.6;
        const up = (input.ads ? 1.45 : 1.7) - eyeH;
        const side = input.ads ? 0.45 : 0.7;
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
  window.__W = world;
  window.__CAM = camera;
  window.__THREE = THREE;
  window.__groundAt = groundAt;
  window.__input = input;
  window.__start = () => startMatch();
  window.__update = (dt) => frame(dt, false);
  window.__render = () => renderer.render(world.scene, camera);
}
