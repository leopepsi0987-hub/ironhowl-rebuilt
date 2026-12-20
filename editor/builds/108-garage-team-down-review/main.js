import { beginStockDown, beginStockRise, restoreStockMotion, stockDownPose, stockJumpPose } from './stock-motion.js';
import { resetLowHeal, poseLowHeal } from './garage-bandage.js';
import { fitProneContact, restoreProneContact } from './garage-rifle-crawl.js';
import { fitCrouchStride, fitRelaxedCrouchArms, fitCrouchSoles, protectCrouchLanes, restoreProne } from './garage-crouch-review.js';
import { stepPeekPose, stepPeekBoom, clampPeekBoom } from './garage-peek.js';
import { br2WithHiddenActorsSkipped } from './br2-hidden-visuals.js';
import { friendWeatherChoices } from './friend-weather.js';
import { BAY_DANCE_ICONS, bayDanceIcon } from "./bay-dance-icons.js";
// Ironhowl Rebuilt — main game orchestration.
import * as THREE from 'three';
import { buildParkedVisual, showParkedVisual, disposeParkedVisual } from './br-parked-visuals.js';
import { BAY_DANCE_IDS, loadAll, loadLobby, forceLoaded, glideWind, ensureKeys, ensureWithPrompt, dlDone, isLoaded, matchList, A, audioUnlock, playSound, musicStart, musicStop, musicSet, WEAPON_IDS , setSfxVolume, friendRainAudio } from './assets.js';
import { makeItems, throwNade, updateItems, useMedkit, cycleNade, NADE_INFO, NADE_KINDS } from './items.js';
import { buildWorld, cullFriendScenery, cullVerdantScenery, updateLocalColliderDebug, world, deployWall, previewWall, clearWallPreview, clearWalls, damageWall, updateWalls, zoneStart, zoneReset, updateZone, inZone, groundAt, rayHit, brSpawnPoints, placeCars, spawnClear, losClear } from './world.js';
import { makeCharacter, obtainCharacter, releaseCharacter, playAnim, playDance, unarmedGroundGait, Mover } from './actors.js';
import { findWindowCrossing, stepWindowCrossing, windowLean, plantWindowHand } from './window-crossing.js';
import { Weapon, hitscan, applySpread, Effects } from './combat.js';
import { Bot } from './bots.js';
import { flattenVerdantProp } from './verdant-light.js';
import { input, initInput, pollKeys, consumeLook, IS_TOUCH } from './input.js';
import { openCtlEditor, applyStoredLayout } from './ctledit.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ui, owns } from './ui.js';
import { composeBr2World } from './br2-water-preview.js';
import { makeQueueAvatar, tickQueue, makeDrop, tickDrop, prepareTransport } from './br-entry.js';
import { bodyPoint, trackBody } from './br-target.js';
import { makeCar, stepCar, carFooting, setCarFooting } from './br-vehicles.js';
import { BR_CAP, carryUsed, carryFit, gunWeight } from './br-carry.js';
import { SLOTS, initialSlots, slotForPickup, weaponSlotType, removeSlotWeapon } from './weapon-slots.js';
import { submitScore } from './online.js';
import { SQUAD_ARENAS, ARENA_ROTATION } from './squad-arenas.js';
import { RULES, SQUAD_ECON, WEAPONS, OPERATIVES, FEMALE_OPS, DEFAULT_OP, resolveOperative, BOT_NAMES, PETS, PACKS, MODES, MAPS, damageAt, MOVE, AMMO } from './config.js';

// ---------- renderer ----------
const canvas = document.getElementById('game');
const URLQ = new URLSearchParams(location.search);
const TESTMODE = URLQ.has('test');
const CROSSROADS_LINK = URLQ.has('crossroads') && !URLQ.has('br2') && URLQ.get('br') !== 'no-bots';
const BR2_SOLO = URLQ.has('br2'); // keep the original solo test entry
const BR_LEGACY = !BR2_SOLO && (URLQ.has('verdant') || URLQ.has('v4col') || URLQ.get('br') === 'no-bots');
const BR_NO_BOTS = URLQ.get('br') === 'no-bots' || BR2_SOLO;
let brDiag = null;
const HQ = URLQ.has('hq'); // real-GPU test captures (cloud browser): full quality
// real GPUs get MSAA; the local headless software renderer can't afford it
const savedQuality = (() => { try { return JSON.parse(localStorage.getItem('ih_settings') || '{}').quality; } catch (e) { return undefined; } })();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: (!TESTMODE || HQ) && !(IS_TOUCH && savedQuality === 'low'), powerPreference: 'high-performance' }); // review F4: low quality on touch skips MSAA
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
if (URLQ.has('brdiag')) import('./br-diagnostic.js').then(m => { brDiag=m.createBrDiagnostic(renderer); }).catch(e=>console.warn('[brdiag] unavailable',e));
let pmremGen = null;
const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.1, 400); // 0.1: depth precision for arena decal layers (review F16)
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (lobby.cam) { lobby.cam.aspect = camera.aspect; lobby.cam.updateProjectionMatrix(); }
  fitLobbyBg();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- state ----------
let savedSel = {};
try { savedSel = JSON.parse(localStorage.getItem('ih_sel') || '{}'); } catch (e) {}
const STOCK_MOTION = URLQ.get('stockmotion') !== '0';
const TEAM_DOWN_TRIAL = URLQ.get('teamdown') !== '0';
const TEAM_DOWN_ENTRY = TEAM_DOWN_TRIAL && URLQ.get('animation') !== '1' && !URLQ.has('garage') && !BR_NO_BOTS && !CROSSROADS_LINK;
const ANIMATION_LINK = !TEAM_DOWN_ENTRY && URLQ.get('animation')!=='0';
const GARAGE_LINK = (URLQ.has('garage') || ANIMATION_LINK) && !BR_NO_BOTS && !CROSSROADS_LINK;
const previousMode=savedSel.mode;
const savedMode = ['lonewolf','lonewolf2',...ARENA_ROTATION].includes(previousMode) ? 'ironclash' :
  (MODES.find(m=>m.id===previousMode&&!m.hiddenFromPicker)?.id || 'ironclash');
const rotations={ironclash:ARENA_ROTATION,crossroads2v2:['garage','crossroadsSmall']};
const nextArenaByMode={};
function nextArenaKey(id){return 'ih_rotation_next_'+id;}
for(const [id,arenas] of Object.entries(rotations)){
  nextArenaByMode[id]=arenas[0];
  if(TEAM_DOWN_ENTRY&&id==='crossroads2v2')continue;
  try{const value=localStorage.getItem(nextArenaKey(id));if(arenas.includes(value))nextArenaByMode[id]=value;}catch(e){}
}
function rotationOpenArena(id){return id==='ironclash'&&CROSSROADS_LINK?'crossroads':nextArenaByMode[id];}
function followingArena(id,map){const a=rotations[id];return a[(a.indexOf(map)+1)%a.length];}
function rememberFollowingArena(id,map){
  if((id==='ironclash'&&CROSSROADS_LINK)||!rotations[id]?.includes(map))return;
  nextArenaByMode[id]=followingArena(id,map);
  if(!(TEAM_DOWN_ENTRY&&id==='crossroads2v2'))try{localStorage.setItem(nextArenaKey(id),nextArenaByMode[id]);}catch(e){}
}
const G = {
  state: 'loading',          // loading | menu | countdown | live | roundEnd | matchEnd
  sel: { op: resolveOperative(savedSel.op).id, wep: WEAPON_IDS.includes(savedSel?.wep) ? savedSel.wep : 'ak47', pet: savedSel.pet || 'carrot', pack: savedSel.pack || 'pack_std', skin: savedSel.skin || null, mode: BR_NO_BOTS ? 'lasthowl' : CROSSROADS_LINK ? 'ironclash' : GARAGE_LINK ? 'test' : TEAM_DOWN_ENTRY ? 'crossroads2v2' : savedMode },
  fighters: [], bots: [],
  player: null,
  score: { blue: 0, red: 0 },
  roundT: 0, countT: 0,
  zoneTick: 0,
  menuChar: null, menuDance: false,
  effects: null,
  sens: 1, assist: true, assistWin: 'near', scopePull: false, musicOn: true,
  adsSens: 0.6, sfxVol: 1, showFps: true, quality: 'high', fov: 78, invertY: false,
};
try {
  const saved = JSON.parse(localStorage.getItem('ih_settings') || '{}');
  for (const k of ['sens','adsSens','assist','assistWin','scopePull','musicOn','sfxVol','showFps','quality','fov','invertY'])
    if (saved[k] !== undefined) G[k] = saved[k];
} catch (e) {}
function applyRenderScale(inMatch) {
  const low = G.quality === 'low';
  const ratio = low ? (inMatch && (world.mapId === 'verdant' || world.mapId === 'br2') ? 0.65 : 1) : Math.min(devicePixelRatio, 2);
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
}
applyRenderScale(false);
setSfxVolume(G.sfxVol);
function saveSettings() {
  try {
    localStorage.setItem('ih_settings', JSON.stringify({ sens: G.sens, adsSens: G.adsSens, assist: G.assist, assistWin: G.assistWin,
      scopePull: G.scopePull, musicOn: G.musicOn, sfxVol: G.sfxVol, showFps: G.showFps, quality: G.quality, fov: G.fov, invertY: G.invertY }));
  } catch (e) {}
}

// ---------- player ----------
function makePlayer() {
  return {
    name: 'YOU', team: 'blue', isPlayer: true,
    pos: new THREE.Vector3(), height: MOVE.standH, radius: MOVE.radius,
    hp: RULES.hp, alive: true,
    yaw: 0, pitch: 0, recoilP: 0,
    mover: null, weapon: new Weapon(G.sel.wep), slots: null, activeSlot: null,
    wallCd: 0, char: null, lastDmgDir: 0,
    downed: false, bleedOut: 0, beingRevived: 0, _proneT: 0, _knocker: null, _reviving: false,
  };
}

// view model (only used for a first-person view; hidden in third person)
let viewModel = null, viewBase = new THREE.Vector3(0.28, -0.26, -0.5), vmKick = 0;
const THIRD_PERSON = true;
// Equipped weapon skins: recovered wrap textures in the weapon's own UV space,
// tinted per skin so the three AK variants read differently (Fares: an
// equipped skin must show in-game, not bare metal).
const SKIN_MAP = {
  'gold-ak':   { wep: 'ak47', map: 'art/skins/wrap-ak.png', em: 'art/skins/wrap-ak-em.png', tint: 0xffd24a },
  'carbon-ak': { wep: 'ak47', map: 'art/skins/wrap-ak.png', em: 'art/skins/wrap-ak-em.png', tint: 0x707a88 },
  'magma-ak':  { wep: 'ak47', map: 'art/skins/wrap-ak.png', em: 'art/skins/wrap-ak-em.png', tint: 0xff7a2a },
  'tiger-m4':  { wep: 'm4a1', map: 'art/skins/wrap-m4.png', em: 'art/skins/wrap-m4-em.png', tint: 0xd8a13a },
};
const skinTexCache = new Map();
function skinTexture(url, srgb = true) {
  if (skinTexCache.has(url)) return skinTexCache.get(url);
  const t = new THREE.TextureLoader().load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF UV convention
  skinTexCache.set(url, t);
  return t;
}
const SKIN_TEST = new URLSearchParams(location.search).has('skintest');
function applyWeaponSkin(root, wepId) {
  if (!SKIN_TEST) return; // Fares tests skins first; main route stays stock
  const id = G.sel.skin;
  const sk = id && SKIN_MAP[id];
  if (!sk || sk.wep !== wepId || !owns('skin', id)) return;
  const map = skinTexture(sk.map), em = sk.em ? skinTexture(sk.em) : null;
  root.traverse(o => {
    if (!o.isMesh) return;
    const conv = m => {
      const c = m.clone();
      c.map = map; c.color = new THREE.Color(sk.tint);
      if (em) { c.emissiveMap = em; c.emissive = new THREE.Color(0xffffff); c.emissiveIntensity = .9; }
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
}

function weaponModel(wepId) { if (wepId === 'fists') return null; return A.weapons[wepId] || A.weapons.ak47 || Object.values(A.weapons)[0] || null; }
function setViewModel(wepId) {
  if (viewModel) { camera.remove(viewModel); viewModel = null; }
  const src = weaponModel(wepId);
  if (!src) return;
  viewModel = src.clone(true);
  applyWeaponSkin(viewModel, wepId);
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

const BUILD = 108;
for (const id of ['buildtag', 'hudbuild']) {
  const tag = document.getElementById(id);
  if (tag && TEAM_DOWN_ENTRY) { tag.textContent = 'Build ' + BUILD; continue; }
  if (tag) tag.textContent = 'Build ' + BUILD + (ANIMATION_LINK ? ' Garage Downed Crawl Review' : ' Touch Response Test') + (BR_NO_BOTS ? (id === 'hudbuild' ? '\n0 bots' : ' · No-bot BR test') : '');
}

// ---------- match setup ----------
function faceCenter(bot, f) {
  bot.yaw = Math.atan2(world.center.x - f.pos.x, world.center.z - f.pos.z);
  if (f.char) f.char.group.rotation.y = bot.yaw;
}

function isGarageDuo(){return world.mapId==='garage'&&G.sel.mode==='crossroads2v2';}
function garagePeek(p){return isGarageDuo()&&G.sel.op===DEFAULT_OP&&p.weapon.id==='ak47';}
function matchTeamSpawns(){
  if(!isGarageDuo())return world.spawns;
  // Both pairs start in the open floor lane, not in a shipping container.
  const lane=x=>[0,4].map(z=>new THREE.Vector3(x,groundAt(x,z,8,12)??0,z));
  return {blue:lane(-15),red:lane(15)};
}

function spawnFighters(deployByAir = false) {
  // clear old: characters go back to the pool instead of the garbage collector (review F12)
  for (const f of G.fighters) { if (f.char) {restoreProne(f.char);restoreProneContact(f.char);resetLowHeal(f.char);restoreCrouchLook(f.char);if(f.char._crouchLook)f.char._crouchLook.angle=0; world.scene.remove(f.char.group); releaseCharacter(f.op || G.sel.op, f.char); f.char = null; } if (f._tag) { world.scene.remove(f._tag); f._tag = null; } }
  G.fighters = []; G.bots = [];

  const p = makePlayer();
  G.player = p;
  const spawns=matchTeamSpawns();
  const bs = spawns.blue;
  p.pos.copy(bs[0]);
  if(ANIMATION_LINK&&curMode().id==='test'&&world.mapId==='garage'){const y=groundAt(-3,-1.2,3,6);if(Number.isFinite(y))p.pos.set(-3,y,-1.2);}
  p.mover = new Mover(p.pos, new URLSearchParams(location.search).has('localColliderDebug'));
  // camera forward is (-sin yaw, -cos yaw), so face the arena center this way
  p.yaw = Math.atan2(-(world.center.x - p.pos.x), -(world.center.z - p.pos.z));
  if(ANIMATION_LINK&&curMode().id==='test'&&world.mapId==='garage')p.yaw=0;
  // third-person body
  p.char = obtainCharacter(G.sel.op);
  world.scene.add(p.char.group);
  playAnim(p.char, idleClip());
  const mode = curMode();
  // hangout is weapon-free: no gun in hand, no crosshair, no walls
  if (!mode.hangout) {
    Object.assign(p, initialSlots(ANIMATION_LINK&&mode.id==='test'&&world.mapId==='garage'?'fists':G.sel.wep, id => new Weapon(id)));
    p.weapon = p.slots[p.activeSlot];
    attachWeapon(p.char, p.weapon.id);
  }
  attachPack(p.char, G.sel.pack);
  G.fighters.push(p);

  if (mode.hangout) {
    const spots = brSpawnPoints(1);
    p.pos.copy(spots[0]); p.mover.pos.copy(spots[0]);
    p.yaw = Math.atan2(-(world.center.x - p.pos.x), -(world.center.z - p.pos.z));
    placeCars(p.pos);
    clearCrates();
    return;
  }
  if (mode.br) {
    // battle royale: 29 solo fighters, everyone for themselves
    const spots = brSpawnPoints(mode.red + 1);
    p.pos.copy(spots[0]);
    p.mover.pos.copy(spots[0]);
    p.ammoPool = Object.fromEntries(Object.keys(AMMO).map(k => [k, 0]));
    for (const w of Object.values(p.slots)) {
      if (!w) continue;
      w.ammoPool = p.ammoPool;
      if (w.ammoType) w.reserve += w.def.mag * 2;
    }
    if (deployByAir) { clearCrates(); G.pendingBRLoot = stageCrates(38); }
    else spawnCrates(38);
    spawnBRCars();
    p.yaw = Math.atan2(-(world.center.x - p.pos.x), -(world.center.z - p.pos.z));
    if (BR_NO_BOTS) return; // Same first spawn and crates, no opponents.
    if (deployByAir) {G.pendingBRSpawns=spots.slice(1);return;}
    spawnBRBots(spots.slice(1));
    return;
  }

  // teammate bots
  for (let i = 1; i < mode.blue; i++) {
    const mate = makeBotFighter(BOT_NAMES.blue[i - 1] || 'MATE', 'blue', OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id, 'm4a1');
    mate.pos.copy(bs[Math.min(i, bs.length - 1)]);if(!world.cfg.arenaSet&&!isGarageDuo())mate.pos.x+=2;
    const b = new Bot(mate); faceCenter(b, mate); G.fighters.push(mate); G.bots.push(b);
  }

  const rs = spawns.red;
  let enemyPool = ['ak47', 'mp40', 'scar', 'ump', 'm1014', 'kar98k'].filter(w => A.weapons[w]);
  if (!enemyPool.length) enemyPool = Object.keys(A.weapons).length ? Object.keys(A.weapons) : ['ak47'];
  for (let i = 0; i < mode.red; i++) {
    const op = OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id;
    const e = makeBotFighter(BOT_NAMES.red[i] || 'FOE' + i, 'red', op, enemyPool[Math.floor(Math.random() * enemyPool.length)]);
    e.pos.copy(rs[Math.min(i, rs.length - 1)]);if(!world.cfg.arenaSet&&!isGarageDuo())e.pos.x+=i*2-1;
    const b = new Bot(e); faceCenter(b, e); G.fighters.push(e); G.bots.push(b);
  }
}

// Per-weapon hand fits ported from the original game's tuned weapon table
// (its /weapon-lab values, bone-local on RightHand; same rig + models, so 1:1).
const WEAPON_FIT = {
  m4a1:   { p: [3.153, 23, 5.982],   q: [-.6474, -.7399, -.1488, .1066], s: 78.6 },
  ak47:   { p: [.967, 25, 3.796],    q: [-.3938, -.4834, -.5243, .5799], s: 100 },
  scar:   { p: [5.339, 25, 6.111],   q: [-.3507, -.5515, -.5574, .5119], s: 77.2 },
  mp40:   { p: [1.224, 23, 6.368],   q: [-.3165, -.4732, -.5759, .5867], s: 73.8 },
  ump:    { p: [2.767, 11.512, 2.767], q: [-.3416, -.4201, -.6098, .5788], s: 75.7 },
  m1014:  { p: [3.024, 25, 6.882],   q: [-.3451, -.4303, -.6199, .558], s: 70.9 },
  spas12: { p: [3.796, 22, 8.683],   q: [-.3432, -.4324, -.6011, .5779], s: 79.1 },
  awm:    { p: [7.397, 27, 10.097],  q: [-.3971, -.3835, -.6334, .5423], s: 76.7 },
  kar98k: { p: [4.182, 29, 9.84],    q: [-.3432, -.4324, -.6011, .5779], s: 72.8 },
  m249:   { p: [7.011, 20, 7.783],   q: [-.3758, -.4035, -.621, .5571], s: 84.4 },
  deagle: { p: [2.253, 14.984, 7.011], q: [-.3636, -.4148, -.595, .5845], s: 27 },
  axe:    { p: [56, 20, -4.049],     q: [.326, .092, -.4356, .834], s: 44.9, heldLength: .75 },
  katana: { p: [0, 0, 0], q: [.0179, .2162, -.7527, .6216], s: 47.5, grip: [.746, .009, .006], heldLength: 1.08 },
  knife:  { p: [6.013, 25, 10.458],  q: [-.4767, -.2818, -.5451, .6294], s: 44.6 },
};

function attachWeapon(char, wepId) {
  const wm = weaponModel(wepId);
  if (!wm) return;
  let w = wm.clone(true);
  applyWeaponSkin(w, wepId);
  const hand = char.inner.getObjectByName('RightHand');
  if (!hand) return;
  const fit = WEAPON_FIT[wepId];
  if (fit) {
    if (fit.grip) {
      // The source pivot is the middle of the sword. Its handle geometry
      // starts at x=.492 and ends at x=1; anchor that grip, not the blade.
      w.updateMatrix();
      const grip = new THREE.Vector3(...fit.grip).applyMatrix4(w.matrix);
      w.position.sub(grip);
      const parent = new THREE.Group(); parent.add(w); w = parent;
      w.userData.gripPivot = true;
    }
    w.position.set(fit.p[0], fit.p[1], fit.p[2]);
    w.quaternion.set(fit.q[0], fit.q[1], fit.q[2], fit.q[3]);
    w.scale.setScalar(fit.s);
  } else {
    // generic fallback for anything without a tuned fit
    const box = new THREE.Box3().setFromObject(w);
    const size = box.getSize(new THREE.Vector3());
    const s = 1.1 / Math.max(size.x, size.y, size.z);
    hand.updateWorldMatrix(true, false);
    const ws = new THREE.Vector3();
    hand.getWorldScale(ws);
    const k = ws.x || 1;
    w.scale.multiplyScalar(s / k);
    w.rotation.set(Math.PI / 2, 0, 0);
    w.position.set(0, 0.05 / k, 0.02 / k);
  }
  w.userData.handWeapon = true;
  w.userData.weaponId = wepId;
  hand.add(w);
  if (world.mapId === "verdant") flattenVerdantProp(w);
  if (fit?.heldLength) {
    // Recovered files do not share the operative rig's units. Size in scene
    // meters after parenting, then keep the recovered hand orientation.
    hand.updateWorldMatrix(true, true);
    const dims = new THREE.Box3().setFromObject(w, true).getSize(new THREE.Vector3());
    const span = Math.max(dims.x, dims.y, dims.z);
    if (span > .001) w.scale.multiplyScalar(fit.heldLength / span);
    const palm = new THREE.Vector3(); hand.getWorldPosition(palm);
    if (w.getWorldPosition(new THREE.Vector3()).distanceTo(palm) > .27) w.position.set(0, 0, 0);
  }
}

// swap to the backup slot: rebuild the hand model and view model
function reattachHandWeapon(p) {
  const hand = p.char && p.char.inner.getObjectByName('RightHand');
  if (!hand) return;
  // remove only the attached gun: the hand's own children are the rig's
  // finger bones, and detaching them leaves their skinned vertices frozen in
  // place, which rendered as a long spike from the weapon (Fares's report)
  for (const ch of [...hand.children]) if (ch.userData.handWeapon) hand.remove(ch);
  attachWeapon(p.char, p.weapon.id);
}
function equipSlot(p, slot, announce = true) {
  const w = p.slots?.[slot];
  if (!p.alive || !w) return;
  if (p.weapon !== w) {
    p.weapon.reloading = 0;
    p.weapon = w; p.activeSlot = slot;
    w.cd = Math.max(w.cd, 0.4);
    reattachHandWeapon(p);
    setViewModel(w.id);
    if (p.isPlayer) syncZoomButton(p);
  }
  if (announce) { playSound('equip', 0.5); ui.banner(w.def.name, '', 700); }
}
function swapWeapons(p) {
  if (!p.slots) return;
  const i = SLOTS.indexOf(p.activeSlot);
  for (let j = 1; j < SLOTS.length; j++) {
    const next = SLOTS[(i+j)%SLOTS.length];
    if (p.slots[next]) { equipSlot(p, next); break; }
  }
}

// wearable backpack on the spine; same 0.01 rig-scale compensation as the gun
function attachPack(char, packId) {
  const src = A.gltf.backpack;
  if (!src) return;
  const def = PACKS.find(p => p.id === packId) || PACKS[0];
  const w = src.scene.clone(true);
  w.traverse((n) => {
    if (n.isMesh && def.tint) {
      n.material = n.material.clone();
      n.material.color.multiply(new THREE.Color(def.tint));
    }
  });
  const spine = char.inner.getObjectByName('Spine2');
  if (!spine) return;
  spine.updateWorldMatrix(true, false);
  const ws = new THREE.Vector3();
  spine.getWorldScale(ws);
  const k = ws.x || 1;
  const box = new THREE.Box3().setFromObject(w);
  const size = box.getSize(new THREE.Vector3());
  const s = 0.42 / Math.max(size.x, size.y, size.z);
  w.scale.multiplyScalar(s / k);
  // spine-local: rig faces +Z, so the pack hangs on -Z with a slight rise
  w.position.set(0, 0.02 / k, -0.13 / k);
  char.pack = w;
  spine.add(w);
}

// Presentation only. Restore the previous mixer's pose before updating it again.
function restoreCrouchLook(char) {
  const look = char?._crouchLook;
  if (look?.applied) { look.head.quaternion.copy(look.base); look.applied = false; }
}
function poseCrouchLook(char, active, lateral, rightX, rightZ, dt) {
  if (!active && !char._crouchLook?.angle) return;
  if (!char._crouchLook) {
    const head = char.inner.getObjectByName('Head');
    if (!head?.parent) return;
    char._crouchLook = {head, base:new THREE.Quaternion(), tmp:new THREE.Quaternion(), parentInverse:new THREE.Quaternion(), axis:new THREE.Vector3(), angle:0, applied:false};
  }
  const look = char._crouchLook;
  // Camera-right is a negative rotation about up. Max turn is 16 degrees.
  const want = active ? -THREE.MathUtils.degToRad(16) * lateral : 0;
  look.angle = THREE.MathUtils.damp(look.angle, want, 15, dt);
  if (Math.abs(look.angle)<.0005) {look.angle=0;return;}
  look.base.copy(look.head.quaternion);
  look.head.parent.getWorldQuaternion(look.parentInverse).invert();
  // Lift the chin a little so the sideways glance reads on this low gait.
  look.axis.set(rightX,0,rightZ).applyQuaternion(look.parentInverse);
  look.head.quaternion.premultiply(look.tmp.setFromAxisAngle(look.axis,Math.abs(look.angle)*.55));
  look.axis.set(0,1,0).applyQuaternion(look.parentInverse);
  look.head.quaternion.premultiply(look.tmp.setFromAxisAngle(look.axis,look.angle));
  look.applied=true;
}

function makeBotFighter(name, team, opId, wepId, attach = true) {
  const char = obtainCharacter(opId);
  if (attach) world.scene.add(char.group);
  playAnim(char, (FEMALE_OPS.has(opId) && A.clips.breathing_idle_f) ? 'breathing_idle_f' : 'breathing_idle');
  attachWeapon(char, wepId);
  return {
    name, team, isPlayer: false, op: opId,
    pos: new THREE.Vector3(), height: MOVE.standH, radius: MOVE.radius,
    hp: RULES.hp, alive: true,
    weapon: new Weapon(wepId), char, wallCd: 0,
    downed: false, bleedOut: 0, beingRevived: 0, _proneT: 0, _knocker: null, _reviving: false,
  };
}

function makeBRRoster(spots) {
  return {spots, bots:[], buildFrame:0, warmedWeapons:new Set(), warm:[], queuedTextures:new Set()};
}
function prepareBRBot(roster, prewarm) {
  const i=roster.bots.length;
  const brPool=['ak47','mp40','scar','ump','m1014','kar98k','m4a1','spas12'].filter(w=>A.weapons[w]);
  const id=brPool[Math.floor(Math.random()*brPool.length)]||'ak47';
  const e=makeBotFighter(BOT_NAMES.red[i%BOT_NAMES.red.length]+'-'+(i+1),'e'+i,DEFAULT_OP,id,false);
  e.pos.copy(roster.spots[i]);e.hp=RULES.hp;
  const b=new Bot(e,{br:true});faceCenter(b,e);roster.bots.push(b);
  if(prewarm){
    // Prepare the name texture without adding a live name tag or opponent.
    queueWarmTexture(roster,nameTexture(e.name,'#ffffff'));
    if(!roster.warmedWeapons.has(id)){
      roster.warmedWeapons.add(id);
      if(i===0)queueWarmTextures(roster,e.char.group,true);
      queueWarmPrograms(roster,e.char.group);
    }
  }
}
function activateBRRoster(roster) {
  while(roster.bots.length<roster.spots.length)prepareBRBot(roster,false);
  for(const bot of roster.bots){world.scene.add(bot.f.char.group);G.fighters.push(bot.f);G.bots.push(bot);}
}
function spawnBRBots(spots) { activateBRRoster(makeBRRoster(spots)); }

const uploadedWarmTextures=new WeakSet();
function queueWarmTexture(prep,texture) {
  if(!texture?.isTexture||uploadedWarmTextures.has(texture)||prep.queuedTextures.has(texture))return;
  prep.queuedTextures.add(texture);
  prep.warm.push(()=>{renderer.initTexture(texture);uploadedWarmTextures.add(texture);});
}
function queueWarmTextures(prep,root,skinOnly=false) {
  root.traverse(o=>{
    if(!o.isMesh||(skinOnly&&!o.isSkinnedMesh))return;
    for(const mat of Array.isArray(o.material)?o.material:[o.material])
      if(mat)for(const v of Object.values(mat))if(v?.isTexture&&v.image?.width*v.image?.height<=1024*1024)queueWarmTexture(prep,v);
  });
}
function queueWarmPrograms(prep,root) {
  // Don't force blocking compile on drivers without parallel shader compilation.
  if(renderer.extensions.has('KHR_parallel_shader_compile'))prep.warm.push(()=>renderer.compile(root,camera,world.scene));
}
function runWarmJob(prep) {
  // Warming is optional. A driver that cannot warm ahead still renders the normal way.
  try{prep.warm.shift()?.();}catch(err){console.warn('[br] warm-up skipped',err);}
}

function startMatch(deployByAir = false) {
  clearTimeout(G._menuT);
  applyRenderScale(true);
  G._layoutApplied = false;
  applyStoredLayout();
  G.score.blue = 0; G.score.red = 0;
  G.playerKills = 0;
  const m0 = curMode();
  if(rotations[m0.id])rememberFollowingArena(m0.id,world.mapId);
  G.squad = world.cfg.arenaSet || m0.arenaSet ? {
    cash: SQUAD_ECON.start, kits: 2, nades: 0, wallsOwned: 0,
    owned: { primary: null, sidearm: null, melee: null },
    wonLast: false, roundsPlayed: 0, nextArena: null,
  } : null;
  musicStop();
  ui.hideLoading();
  ui.showMenu(false);
  ui.showHud(true, curMode().hangout);
  // lobby scene stays alive in the background; we just stop rendering it
  startRound(deployByAir);
}

function resetTouchModes() {
  input.weaponSlot = null;
  input.autoRun = input.wallSelectPressed = input.wallCancelPressed = input.placeWallPressed = input.fire = input.firePressed = false;
  if (G.player) G.player.wallMode = false;
  clearWallPreview();
  ui.touchModes(false, false, false);
}
function startRound(deployByAir = false) {
  resetTouchModes();
  if (G.items) {
    for (const n of G.items.live) world.scene.remove(n.mesh);
    for (const pf of G.items.puffs) { const sc = pf.mesh.parent; if (sc) sc.remove(pf.mesh); }
  }
  G.items = makeItems();
  G.items.walls = curMode().br ? 3 : null;
  const sq = G.squad && (curMode().arenaSet || world.cfg.arenaSet) ? G.squad : null;
  if (sq) {
    // gloo walls never carry; medkits and bombs do (capped), one free kit per round
    sq.wallsOwned = 0;
    if (sq.roundsPlayed > 0) sq.kits = Math.min(SQUAD_ECON.caps.kit, (sq.kits || 0) + 1); // free kit each new round (round 1 starts with 2)
    sq.nades = Math.min(SQUAD_ECON.caps.nade, sq.nades || 0);
    if (!sq.wonLast) { sq.owned.primary = null; sq.owned.sidearm = null; sq.owned.melee = null; }
    G.items.kits = sq.kits;
    G.items.nades = { frag: sq.nades, flash: 0, smoke: 0 };
    G.items.walls = sq.wallsOwned;
  }
  clearDeathLoot();clearBRCars();
  if (G.drops) for (const d of G.drops) world.scene.remove(d.mesh);
  G.drops = [];
  world.nadeProto = (A.gltf && A.gltf.nade) ? A.gltf.nade.scene : null;
  const mode = curMode();
  G.pendingBRSpawns = null;
  G.pendingBRLoot = null;
  spawnFighters(deployByAir);
  clearWalls();
  zoneReset();
  if (!mode.br) clearCrates();
  G.state = 'countdown';
  G._shopGrace = true; G._shopHideAt = 0;
  G.countT = ANIMATION_LINK&&mode.id==='test' ? 1 : (mode.br || mode.hangout) ? 3 : RULES.buySeconds;
  G.roundT = (mode.br || mode.hangout || !mode.red) ? 5999 : RULES.roundSeconds; // no enemies = open sandbox round
  if (sq) G.roundT = RULES.roundSeconds; // pacing display only: the round ends on a team wipe, not the clock
  G.player.wallCd = 0;
  if (sq) {
    const mk = id => new Weapon(id);
    const o = sq.owned;
    G.player.slots = { primary1: o.primary ? mk(o.primary) : null, primary2: null,
      sidearm: o.sidearm ? mk(o.sidearm) : null, melee: mk(o.melee || 'fists') };
    G.player.activeSlot = o.primary ? 'primary1' : o.sidearm ? 'sidearm' : 'melee';
    G.player.weapon = G.player.slots[G.player.activeSlot];
    reattachHandWeapon(G.player);
    makeCages();
  }
  G.onTarget = false; G.aimProbeT = 0; G.brAimTarget=null;
  ui.zoneTint(false);
  setViewModel(G.player.weapon.id);
  syncZoomButton(G.player);
  playSound('spawn', 0.5);
  if (mode.br) ui.banner('LAST HOWL', BR_NO_BOTS?'Solo test':'29 others. One survivor.', 2500);
  else if (mode.hangout) ui.banner('FRIEND ISLAND', 'No weapons. Just vibes.', 2500);
  else ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), 'GET READY', 1800);
}

// translucent animated buy-phase cage around each squad spawn; confinement is
// enforced in the countdown block below (Fares: not a real cage, a colored
// animated box, 20 seconds, shop while inside)
let cages = [];
function makeCages() {
  clearCages();
  const spawns=matchTeamSpawns(), garage=isGarageDuo();
  const width=garage?7:13,depth=garage?9:24;
  for (const team of ['blue', 'red']) {
    const pts = spawns[team];
    if (!pts || !pts.length) continue;
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    const mat = new THREE.MeshBasicMaterial({ color: team === 'blue' ? 0x3b82f6 : 0xef4444, transparent: true, opacity: .24, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, 3.4, depth), mat);
    m.position.set(cx, 1.7, cz);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: team === 'blue' ? 0x9cc8ff : 0xffb3ad }));
    m.add(edge);
    world.scene.add(m);
    cages.push({ mesh: m, team, cx, cz, xr:width*.5-.9, zr:depth*.5-1 });
  }
}
function clearCages() { for (const c of cages) world.scene.remove(c.mesh); cages = []; }
function confineToCages() {
  for (const f of G.fighters) {
    const c = cages.find(c => c.team === f.team);
    if (!c || !f.mover) continue;
    f.mover.pos.x = THREE.MathUtils.clamp(f.mover.pos.x, c.cx - c.xr, c.cx + c.xr);
    f.mover.pos.z = THREE.MathUtils.clamp(f.mover.pos.z, c.cz - c.zr, c.cz + c.zr);
    f.pos.x = f.mover.pos.x; f.pos.z = f.mover.pos.z;
  }
  for (const c of cages) c.mesh.material.opacity = .18 + .09 * Math.sin(performance.now() / 240);
}

function endRound(winner) {
  clearCages();
  const sq = G.squad && (curMode().arenaSet || world.cfg.arenaSet) ? G.squad : null;
  if (sq) {
    sq.wonLast = winner === 'blue';
    sq.cash += SQUAD_ECON.perRound + (sq.wonLast ? SQUAD_ECON.winBonus : 0);
    sq.roundsPlayed++;
    // Keep the established two-round cadence. Save the next arena across
    // matches so a short match cannot strand the later maps in the queue.
    const id=curMode().id;
    if(rotations[id]&&sq.roundsPlayed%2===0) sq.nextArena=followingArena(id,world.mapId);
  }
  if (winner) {
    G.score[winner]++;
    ui.banner(winner === 'blue' ? 'ROUND WON' : 'ROUND LOST', winner === 'blue' ? 'Nice work' : 'Regroup', 2500);
    if (winner === 'blue') playSound('buy', 0.5);
  } else {
    ui.banner('ROUND DRAW', '', 2000);
  }
  zoneReset();
  if (G.score.blue >= RULES.roundsToWin || G.score.red >= RULES.roundsToWin) {
    resetTouchModes();
    G.state = 'matchEnd';
    const won = G.score.blue > G.score.red;
    ui.banner(won ? 'VICTORY' : 'DEFEAT', `${G.score.blue} — ${G.score.red}`, 0);
    if (won) playSound('victory', 0.7);
    boardSubmit();
    G._menuT = setTimeout(backToMenu, 5000); // id stored so a new match can cancel it (review F14)
  } else {
    resetTouchModes();
    G.state = 'roundEnd';
    G.countT = 4;
  }
}

const scopeEl = document.getElementById('scope');
const adsButton = document.getElementById('btnAds');
function showScope(on, sniper = false) {
  if (G._scopeOn !== on) {
    G._scopeOn = on;
    scopeEl.hidden = !on;
    adsButton.setAttribute('aria-pressed', String(on));
  }
  if (on) scopeEl.classList.toggle('sniper', sniper);
}
function syncZoomButton(p) {
  const unavailable = !(p?.weapon?.def.zoom > 1);
  if (adsButton.hidden !== unavailable) adsButton.hidden = unavailable;
}
function clearScope() {
  input.ads = false;
  showScope(false);
  adsButton.classList.remove('on');
}

function togglePause(on) {
  if (G.state !== 'live' && G.state !== 'countdown') on = false;
  if (on) {resetTouchModes();hideLoot();clearScope();}

  G.paused = on;
  if(on&&world.mapId==='friend')friendRainAudio(0);
  const weatherBtn=document.getElementById('btnFriendWeather');
  weatherBtn.hidden=!on||world.mapId!=='friend'||!world.friendWeather;
  if(!weatherBtn.hidden)weatherBtn.textContent='WEATHER: '+world.friendWeather.current.toUpperCase();
  document.getElementById('pausemenu').style.display = on ? 'flex' : 'none';
}

function backToMenu() {
  clearScope();
  friendRainAudio(0);
  clearTimeout(G._menuT);
  applyRenderScale(false);
  resetTouchModes();
  G.paused = false;
  ui.zoneTint(false); clearDeathLoot();clearBRCars();
  const pm = document.getElementById('pausemenu'); if (pm) pm.style.display = 'none';
  G.state = 'menu';
  ui.showHud(false);
  ui.showMenu(true);
  ui.banner('', '', 1);
  for (const f of G.fighters) { if (f.char) world.scene.remove(f.char.group); if (f._tag) { world.scene.remove(f._tag); f._tag = null; } }
  G.fighters = []; G.bots = [];
  zoneReset();
  menuScene();
  if (G.musicOn) { musicStart(); }
}

// leaderboard: fire-and-forget; the board lives on the free Supabase tier
function boardSubmit() {
  const m = curMode();
  if (m.hangout || (m.br && BR_NO_BOTS)) return;
  const mode = m.br ? 'lasthowl' : m.id === 'duel' ? 'duel' : 'lonewolf';
  const name = (localStorage.getItem('ih_name') || 'HOWL').slice(0, 24);
  submitScore(name, mode, G.playerKills || 0);
}

function brEnd(won, place) {
  resetTouchModes();
  if (G.state === 'matchEnd') return;
  G.state = 'matchEnd';
  G.placement = place;
  if (BR_NO_BOTS) ui.banner('TEST ENDED', 'No-bot run on ' + curMode().map, 0);
  else ui.banner(won ? 'BOOYAH!' : 'PLACED #' + place, won ? 'Last one standing on ' + curMode().map : 'Better luck next drop', 0);
  if (won) playSound('victory', 0.7);
  boardSubmit();
  G._menuT = setTimeout(backToMenu, 6000);
}

function aliveCount(team) { return G.fighters.filter(f => f.team === team && f.alive).length; }

// ---------- damage ----------
function damageFighter(victim, amount, killer, head, source = 'combat') {
  if (!victim.alive || victim.downed || G.state !== 'live') return;
  victim.hp -= amount;
  if (victim.isPlayer) {
    if (source !== 'storm') { ui.damageFlash(); if (victim.hp > 0) playCombatHurt(victim); }
    playSound(victim._hurtTone ? 'hurt' : 'hurt2', source === 'storm' ? 0.38 : 0.72);
    victim._hurtTone = !victim._hurtTone;
  } else if(source!=='storm' && amount>0 && (!victim._hurtSfxAt || performance.now()-victim._hurtSfxAt>310)) {
    victim._hurtSfxAt=performance.now();playBotSound(victim,'hurt',.50,.95);if(victim.hp>0)playCombatHurt(victim);
  }
  if (victim.hp <= 0) {
    victim.hp = 0;
    // knockdown (from the original): lethal damage drops you to a downed,
    // bleeding-out state when a teammate is still up to revive you
    const canKnock = G.fighters.some(f => f !== victim && f.team === victim.team && f.alive && !f.downed);
    victim.knockCount = (victim.knockCount || 0) + 1;
    if (canKnock && victim.knockCount < 3) {
      victim.downed = true; victim.bleedOut = 20; victim.beingRevived = 0; victim._knocker = killer;
      if (victim.isPlayer) { resetTouchModes(); input.prone = false; }
      ui.killfeed(killer.name, killer.team, victim.name + ' · DOWN', victim.team, head);
      if (victim.isPlayer) { playSound('death', 0.6); ui.banner('YOU ARE DOWN', 'a teammate can still revive you', 2500); }
      if (victim.char) { if(stockDownEligible(victim)&&inStockDownPatch(victim))beginStockDown(victim);else playAnim(victim.char, 'knockdown', 0.15, true); }
      checkTeamElim();
    } else {
      finishDeath(victim, killer, head);
    }
  }
}

function playCombatHurt(victim){
  const ch=victim.char, action=ch?.actions.combat_hurt;
  if(!action||action.isRunning()||victim._landT>0)return;
  action.reset().setLoop(THREE.LoopOnce,1).setEffectiveWeight(.85).setEffectiveTimeScale(1);
  action.clampWhenFinished=false;action.play();
}

function finishDeath(victim, killer, head) {
  const teamBleed=!!(victim._wasDowned&&victim._stockDown&&victim.char&&teamDownTrial(victim));
  if(victim.char)restoreStockMotion(victim.char);victim._stockDown=null;victim._stockJump=null;
  victim.char?.actions.combat_hurt?.stop();
  victim.char?.actions.self_bandage?.stop();
  victim.alive = false; victim.downed = false; victim.beingRevived = 0;
  if (victim.isPlayer) {resetTouchModes();drivenCar=null;brCarBtn.hidden=true;}
  ui.killfeed(killer.name, killer.team, victim.name, victim.team, head);
  if (killer.isPlayer) { playSound('kill', 0.6); G.playerKills = (G.playerKills || 0) + 1;
    if (G.squad && (curMode().arenaSet || world.cfg.arenaSet)) { G.squad.cash += SQUAD_ECON.killReward; ui.toast('+$' + SQUAD_ECON.killReward, 900); } }
  if (victim.isPlayer) { playSound('death', 0.6); ui.banner('ELIMINATED', 'watching your teammate', 0); }
  if (victim.char) {
    const clip = victim._wasDowned ? 'prone_death' : (Math.random() < 0.5 ? 'death_back' : 'rifle_death');
    victim.char.pendingPoseTime = 0;
    if(teamBleed&&victim.char.actions[clip]){
      // The base mixer was still running standing locomotion underneath the
      // procedural downed pose. Do not crossfade through that standing action.
      victim.char.mixer.stopAllAction();
      victim.char.current=null;
      playAnim(victim.char,clip,0,true);
      victim.char.mixer.update(0);
      ui.hint('',0);
    }else playAnim(victim.char, clip, 0.10, true);
    victim.deathRemaining = (victim.char.actions[clip]?.getClip().duration || 0.85) + 0.10;
  }
  if (curMode().br) addDeathLoot(victim);
  if (victim.isPlayer) ui.zoneTint(false);
  victim._wasDowned = false;
  // check round end
  if (curMode().br) {
    if (victim.isPlayer) {
      const place = G.fighters.filter(f => f.alive && f.team !== 'blue').length + 1;
      brEnd(false, place);
    } else if (G.fighters.filter(f => f.alive && f.team !== 'blue').length === 0) brEnd(true, 1);
  }
  else checkTeamElim();
}

const lowJointPoints=['LeftForeArm','RightForeArm','LeftHand','RightHand','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase','Hips','Spine','Spine1','Spine2','LeftShoulder','RightShoulder'];
const LP = new THREE.Vector3();
function groundLowPlane(p,yaw){
  const {x,y,z}=p.pos,s=Math.sin(yaw),c=Math.cos(yaw),a=.65;
  const sample=(xx,zz)=>{const g=groundAt(xx,zz,y+.48,1.3);return Number.isFinite(g)&&Math.abs(g-y)<.33?g:null;};
  const f=sample(x-a*s,z-a*c),b=sample(x+a*s,z+a*c),r=sample(x+a*c,z-a*s),l=sample(x-a*c,z+a*s);
  if([f,b,r,l].some(n=>n===null))return null;
  const pitch=THREE.MathUtils.clamp(Math.atan2(f-b,2*a),-.27,.27),roll=THREE.MathUtils.clamp(Math.atan2(r-l,2*a),-.27,.27);
  return Math.hypot(pitch,roll)>.035?{pitch,roll}:null;
}
function inclineLowRig(p,plane,amount=1){if(plane){p.char.group.rotation.x-=plane.pitch*amount;p.char.group.rotation.z-=plane.roll*amount;}}
function settleLowPose(p,maxCorrection=.10,terrain=null,lower=true){
  const ch=p.char;ch.group.updateMatrixWorld(true);let residual=Infinity;
  for(const name of lowJointPoints){const n=ch.inner.getObjectByName(name);if(n){n.getWorldPosition(LP);const g=terrain?groundAt(LP.x,LP.z,p.pos.y+.51,1.3):null;const ref=Number.isFinite(g)&&Math.abs(g-p.pos.y)<.34?g:p.pos.y;residual=Math.min(residual,LP.y-ref);}}
  if(Number.isFinite(residual))ch.group.position.y-=THREE.MathUtils.clamp(residual-.065,-maxCorrection,lower?maxCorrection:0);
}
// a team with nobody left standing loses the round (downed fighters don't count)
function stockMotionEligible(p){return STOCK_MOTION&&p?.isPlayer&&world.mapId==='garage'&&curMode().id==='test'&&G.sel.op===DEFAULT_OP;}
function teamDownTrial(p){return TEAM_DOWN_TRIAL&&STOCK_MOTION&&p?.isPlayer&&isGarageDuo()&&G.sel.op===DEFAULT_OP;}
function stockDownEligible(p){return stockMotionEligible(p)||(teamDownTrial(p)&&p.mover.grounded);}
function inStockDownPatch(p){return Math.abs(p.pos.y)<.035&&Math.abs(p.pos.x)<4.75&&Math.abs(p.pos.z)<2.75;}
let stockRehearsal=null;
function canRehearseDown(p){
 return stockMotionEligible(p)&&G.state==='live'&&!G.paused&&p.alive&&!p.downed&&p.mover.grounded&&!stockRehearsal&&!(G.items.healing>0)&&Math.abs(p.pos.y)<.035&&Math.abs(p.pos.x)<4.75&&Math.abs(p.pos.z)<2.75;
}
function runDownRehearsal(){
 const p=G.player;if(!canRehearseDown(p))return;
 const mate={name:'Practice teammate',team:p.team,alive:true,downed:false,pos:p.pos.clone().add(new THREE.Vector3(12,0,0)),height:1.72,mover:{vel:new THREE.Vector3()}};
 const hit={name:'Practice hit',team:p.team==='blue'?'red':'blue',alive:true,downed:false,pos:p.pos.clone().add(new THREE.Vector3(-12,0,0)),height:1.72};
 stockRehearsal={p,mate,hit,t:0,oldKnock:p.knockCount||0};p.knockCount=0;
 G.fighters.push(mate,hit);damageFighter(p,Math.max(1,p.hp),hit,false,'rehearsal');
}
function updateRehearsal(dt){
 const r=stockRehearsal;if(!r)return;
 if(G.player!==r.p||G.state!=='live'||!r.p.alive||!r.p.downed){
  G.fighters=G.fighters.filter(f=>f!==r.mate&&f!==r.hit);r.p.knockCount=r.oldKnock;stockRehearsal=null;return;
 }
 r.t+=dt;if(r.t>4.25)r.mate.pos.copy(r.p.pos).add(new THREE.Vector3(1.1,0,0));
}

function upCount(team) { return G.fighters.filter(f => f.team === team && f.alive && !f.downed).length; }
function checkTeamElim() {
  if (curMode().br) return;
  if (upCount('blue') === 0) endRound('red');
  else if (upCount('red') === 0) endRound('blue');
}

// downed fighters bleed out; a teammate standing still within 2.5m revives them (3s channel)
const BLEED_OUT = 20, REVIVE_RANGE = 2.5, REVIVE_TIME = 3, REVIVE_HP = 100;
function updateDowned(dt) {
  let hintShown = false;
  for (const d of G.fighters) {
    d._reviving = false;
    if (!d.downed || !d.alive) continue;
    d.bleedOut -= dt;
    if (d.bleedOut <= 0) {
      d._wasDowned = true;
      const knocker = d._knocker || { name: 'THE STORM', team: 'red' };
      finishDeath(d, knocker, false);
      continue;
    }
    if (d._proneT > 0) d._proneT -= dt; // knockdown clip clamps on its last frame; no prone reuse
    let rev = null, best = REVIVE_RANGE;
    for (const f of G.fighters) {
      if (f === d || f.team !== d.team || !f.alive || f.downed) continue;
      const dist = f.pos.distanceTo(d.pos);
      if (dist < best && f.mover && Math.hypot(f.mover.vel.x, f.mover.vel.z) < 0.4) { best = dist; rev = f; }
    }
    if (rev) {
      d.beingRevived += dt;
      rev._reviving = true;
      if (d.beingRevived >= REVIVE_TIME) {
        d.downed = false; d.beingRevived = 0; d.hp = REVIVE_HP;
        playSound('equip', 0.6);
        ui.killfeed(rev.name, rev.team, d.name + ' · REVIVED', d.team, false);
        if (d.char) { if(d._stockDown)beginStockRise(d);else playAnim(d.char, 'revive', 0.2, true); }
        if (d.isPlayer) ui.banner('BACK UP', rev.name + ' picked you up', 1800);
        if (d._stockDown&&teamDownTrial(d)) { ui.hint('',0); continue; }
      }
    } else d.beingRevived = 0;
    // player-facing hints
    if (d.isPlayer) {
      ui.hint('DOWN · ' + Math.ceil(d.bleedOut) + (d.beingRevived > 0 ? ' · BEING REVIVED ' + Math.ceil(REVIVE_TIME - d.beingRevived) : d._stockDown?.phase === 'hold' && stockDownEligible(d) ? ' · USE MOVE TO CRAWL' : ' · a teammate can revive you'), 800);
      hintShown = true;
    } else if (rev && rev.isPlayer) {
      ui.hint('REVIVING ' + d.name + ' · ' + Math.ceil(REVIVE_TIME - d.beingRevived) + ' — STAY STILL', 800);
      hintShown = true;
    } else if (G.player && G.player.team === d.team) {
      const pd = G.player.pos.distanceTo(d.pos);
      if (pd < REVIVE_RANGE + 1.5 && G.player.alive && !G.player.downed) { ui.hint('STAY STILL TO REVIVE ' + d.name, 800); hintShown = true; }
    }
  }
  return hintShown;
}

// player shot with aim assist
const shotOrigin = new THREE.Vector3(), shotDir = new THREE.Vector3();
const nadeDir = new THREE.Vector3();
// hold-to-aim grenade indicator: dotted arc + landing ring, same arc constants as items.throwNade
let nadeAim = null;
function updateNadeAim(show, eye, dir, gAt) {
  if (!nadeAim) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.52, 24), new THREE.MeshBasicMaterial({ color: 0xffb04d, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    const dots = [];
    for (let i = 0; i < 16; i++) dots.push(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0.7, depthWrite: false })));
    nadeAim = { ring, dots, shown: false };
  }
  const a = nadeAim;
  if (!show) {
    if (a.shown) { a.ring.removeFromParent(); for (const d of a.dots) d.removeFromParent(); a.shown = false; }
    return;
  }
  if (!a.shown) { world.scene.add(a.ring); for (const d of a.dots) world.scene.add(d); a.shown = true; }
  const pos = eye.clone(); const v = dir.clone().normalize(); v.y += 0.22; v.normalize().multiplyScalar(14);
  const pts = []; let landed = null;
  for (let i = 0; i < 140; i++) {
    const dt = 0.045; v.y -= 22 * dt; pos.addScaledVector(v, dt);
    const g = gAt(pos.x, pos.z, pos.y);
    if (pos.y <= g + 0.09) { landed = pos.clone(); landed.y = g + 0.07; break; }
    pts.push(pos.clone());
  }
  for (let i = 0; i < a.dots.length; i++) {
    const q = pts[Math.floor((i + 1) * pts.length / (a.dots.length + 1))];
    if (q) { a.dots[i].position.copy(q); a.dots[i].visible = true; } else a.dots[i].visible = false;
  }
  if (landed) { a.ring.position.copy(landed); a.ring.visible = true; } else a.ring.visible = false;
}
function flashBlind() {
  const f = document.getElementById('flashvin'); if (!f) return;
  f.style.transition = 'none'; f.style.opacity = 1;
  requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 1.4s'; f.style.opacity = 0; }));
}
// ---------- backpack + ground drops ----------
const pack = { dropSel: null, dropN: 1 };
function packRows() {
  const p = G.player, it = G.items, rows = [];
  if (!p || !it) return rows;
  const wimg = id => `art/weapons/${id}.webp`;
  const cnt = w => (w.def.mag === 0 ? '—' : (Number.isFinite(w.reserve) ? `${w.ammo} / ${w.reserve}` : `${w.ammo}`));
  for (const slot of p.slots ? [p.activeSlot, ...SLOTS.filter(k => k !== p.activeSlot)] : []) {
    const w = p.slots[slot]; if (!w) continue;
    rows.push({img: w.id === 'fists' ? null : wimg(w.id), name: w.def.name + (slot === p.activeSlot ? ' · IN HAND' : ''), count: cnt(w), drop: w.id === 'fists' ? null : 'gun:' + slot, canDrop: w.id !== 'fists'});
  }
  rows.push({ img:'art/icons/medkit.png', round:1, name:'MEDKIT', count:'x'+it.kits, drop: p.ammoPool ? 'kit' : null, canDrop: !!p.ammoPool && it.kits>0 });
  if (p.ammoPool) rows.push({img:'art/icons/wall.png',round:1,name:'GLOO WALL',count:'x'+it.walls,drop:'wall',canDrop:it.walls>0});
  for (const k of NADE_KINDS) rows.push({ img: 'art/icons/nade.png', round: 1, name: NADE_INFO[k].name, count: 'x' + it.nades[k], drop: 'nade:' + k, canDrop: it.nades[k] > 0 });
  const w = p.weapon;
  if (p.ammoPool) {
    for (const [type, n] of Object.entries(p.ammoPool)) {
      if (n > 0 || Object.values(p.slots || {}).some(x => x?.ammoType === type)) rows.push({ img: 'art/icons/reload.png', round: 1, name: AMMO[type].label, count: 'x' + n, drop: 'ammo:' + type, canDrop: n > 0 });
    }
  } else if (w?.ammoType && Number.isFinite(w.reserve)) rows.push({ img: 'art/icons/reload.png', round: 1, name: w.def.name + ' AMMO', count: 'x' + w.reserve, drop: 'ammo', canDrop: w.reserve > 0 });
  return rows;
}
function dropMax(sel) {
  const p = G.player, it = G.items;
  if (sel === 'wall' || sel === 'kit') return sel === 'wall' ? it.walls : it.kits;
  if (sel.startsWith('nade:')) return it.nades[sel.slice(5)];
  if (sel.startsWith('ammo:')) return p.ammoPool?.[sel.slice(5)] || 0;
  if (sel === 'ammo') return (p.weapon?.ammoType && Number.isFinite(p.weapon.reserve)) ? p.weapon.reserve : 0;
  return 1; // guns drop whole
}
function dropLabel(sel) {
  const p = G.player;
  if (sel === 'wall' || sel === 'kit') return sel === 'wall' ? 'GLOO WALL' : 'MEDKIT';
  if (sel.startsWith('nade:')) return NADE_INFO[sel.slice(5)].name;
  if (sel.startsWith('ammo:')) return AMMO[sel.slice(5)].label;
  if (sel === 'ammo') return p.weapon.def.name + ' AMMO';
  return p.slots?.[sel.slice(4)]?.def.name || '';
}
function refreshPack() {
  document.getElementById('carrycap').textContent = G.player?.ammoPool ? `${+(carryUsed(G.player, G.items)/6).toFixed(1)} / 200` : '';
  ui.renderPack(packRows(), openDropper);
}
function openDropper(sel) {
  const max = dropMax(sel); if (max <= 0) return;
  pack.dropSel = sel; pack.dropN = 1;
  if (sel.startsWith('gun:')) { doDrop(); return; } // guns drop whole, no quantity picker
  ui.renderDropper({ label: dropLabel(sel), n: pack.dropN, max }, onDropper, () => { pack.dropSel = null; ui.renderDropper(null); });
}
function onDropper(cmd) {
  const max = dropMax(pack.dropSel);
  if (cmd === 'dec') pack.dropN = Math.max(1, pack.dropN - 1);
  else if (cmd === 'inc') pack.dropN = Math.min(max, pack.dropN + 1);
  else if (cmd === 'all') pack.dropN = max;
  else if (cmd === 'go') { doDrop(); return; }
  ui.dropperVal(pack.dropN + ' / ' + max);
}
const dropBox = new THREE.Box3(), dropSize = new THREE.Vector3();
function spawnDrop(d) {
  let mesh;
  if (d.kind === 'wall' && A.gltf.wall) { mesh = A.gltf.wall.scene.clone(true); mesh.scale.setScalar(.35); }
  else if (d.kind === 'nade' && world.nadeProto) { mesh = world.nadeProto.clone(true); mesh.scale.setScalar(0.14); }
  else if ((d.kind === 'gun' && A.weapons[d.gun.id]) || (d.kind === 'ammo' && A.gltf[AMMO[d.ammoType]?.key])) {
    const source = d.kind === 'gun' ? A.weapons[d.gun.id] : A.gltf[AMMO[d.ammoType].key].scene;
    mesh = source.clone(true);
    dropBox.setFromObject(mesh); dropBox.getSize(dropSize);
    const m = Math.max(dropSize.x, dropSize.y, dropSize.z) || 1;
    mesh.scale.multiplyScalar((d.kind==='ammo'?.26:.9) / m);
  } else {
    const col = d.kind === 'nade' ? 0x7dd3fc : 0xffca6b;
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }));
  }
  mesh.position.copy(d.pos);
  if(d.kind==='ammo'){
    const g=groundAt(d.pos.x,d.pos.z,d.pos.y+1.3,6)??d.pos.y;
    d.pos.y=g;mesh.position.y=g;dropBox.setFromObject(mesh);mesh.position.y+=g-dropBox.min.y+.018;
  }
  world.scene.add(mesh);
  d.mesh = mesh; d.baseY = mesh.position.y; d.spin = Math.random() * 6;
  d.entries = [d.kind==='gun'?{kind:'gun',id:d.gun.id,ammo:d.gun.ammo,count:1}:{kind:d.kind,id:d.ammoType||d.nadeKind,count:d.count}];
  G.drops.push(d);
}
function doDrop() {
  const p = G.player, it = G.items, sel = pack.dropSel;
  if (!sel || !p || !p.alive) return;
  const pos = p.pos.clone(); pos.y += 0.3;
  pos.addScaledVector(nadeDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), 1.15);
  if (sel === 'wall' || sel === 'kit') {
    const n = Math.min(pack.dropN, dropMax(sel)); if (!n) return;
    G.items[sel === 'wall' ? 'walls' : 'kits'] -= n; spawnDrop({kind:sel,count:n,pos,leaveRadius:true});
  } else if (sel.startsWith('nade:')) {
    const k = sel.slice(5), n = Math.min(pack.dropN, it.nades[k]);
    if (n <= 0) return;
    it.nades[k] -= n;
    spawnDrop({ kind:'nade',nadeKind:k,count:n,pos,leaveRadius:!!p.ammoPool });
    ui.toast('DROPPED ' + n + ' ' + NADE_INFO[k].name, 900);
  } else if (sel === 'ammo' || sel.startsWith('ammo:')) {
    const type = sel === 'ammo' ? p.weapon.ammoType : sel.slice(5);
    const n = Math.min(pack.dropN, dropMax(sel));
    if (!AMMO[type] || n <= 0) return;
    if (p.ammoPool) p.ammoPool[type] -= n; else p.weapon.reserve -= n;
    spawnDrop({ kind:'ammo',ammoType:type,count:n,pos,leaveRadius:!!p.ammoPool });
    ui.toast('DROPPED ' + n + ' ' + AMMO[type].label, 900);
  } else if (sel.startsWith('gun:') && p.slots) {
    const slot = sel.slice(4);
    const w = removeSlotWeapon(p.slots, slot, id => new Weapon(id));
    if (!w) return;
    dropWeapon(w, pos, !!p.ammoPool);
    if (slot === p.activeSlot) equipSlot(p, slot === 'melee' ? 'melee' : (SLOTS.find(k => p.slots[k]) || 'melee'), slot === 'melee');
    ui.toast('DROPPED ' + w.def.name, 900);
  }
  pack.dropSel = null; ui.renderDropper(null); refreshPack();
  playSound('click', 0.4);
}
function dropWeapon(w, pos, leaveRadius = false) {
  if (!w || w.id === 'fists') return;
  spawnDrop({kind:'gun', gun:{id:w.id,ammo:w.ammo,reserve:w._reserve}, count:1,pos:pos.clone(), leaveRadius});
}
function pickupSlotWeapon(p, id, pos, details, useCrateRules, requestedSlot = null) {
  if (!p.slots) return false;
  const type = weaponSlotType(id);
  const slot = requestedSlot || (p.ammoPool ? emptyLootSlot(p, id) : slotForPickup(p.slots, p.activeSlot, id, useCrateRules));
  if (requestedSlot && (!p.ammoPool || (type === 'primary' ? !['primary1','primary2'].includes(slot) : slot !== type) || p.slots[slot]?.id === id)) return false;
  if (!slot) return false;
  const w = new Weapon(id);
  if (details?.ammo != null) w.ammo = details.ammo;
  if (p.ammoPool) {
    w.ammoPool = p.ammoPool;
    if (carryUsed(p, G.items) - gunWeight(p.slots[slot]) + gunWeight(w) > BR_CAP) { ui.toast('BACKPACK FULL', 900); return false; }
  }
  else if (details?.reserve != null) w.reserve = details.reserve;
  dropWeapon(p.slots[slot], pos, true);
  p.slots[slot] = w;
  if (p.activeSlot === slot) equipSlot(p, slot, false);
  ui.toast('PICKED UP ' + w.def.name, 1000);
  return true;
}
function updateDrops(dt, t) {
  const p = G.player;
  if (!G.drops || !p) return;
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i];
    if(d.kind!=='ammo'){d.mesh.rotation.y += dt * 1.4;d.mesh.position.y = d.baseY + Math.sin(t * 2 + d.spin) * 0.05;}
    const distance = p.pos.distanceTo(d.pos);
    if (d.leaveRadius) { if (distance > (p.ammoPool ? 3.3 : 1.6)) d.leaveRadius = false; continue; }
    if (!p.alive || distance > 0.9) continue;
    if (p.ammoPool) continue; // BR nearby pickup is handled together in one panel.
    let taken = false;
    if (d.kind === 'nade') { G.items.nades[d.nadeKind] += d.count; ui.toast('+' + d.count + ' ' + NADE_INFO[d.nadeKind].name, 900); taken = true; }
    else if (d.kind === 'ammo') {
      const w = Object.values(p.slots || {}).find(x => x?.ammoType === d.ammoType && Number.isFinite(x.reserve));
      if (p.ammoPool) { p.ammoPool[d.ammoType] += d.count; taken = true; }
      else if (w) { w.reserve += d.count; taken = true; }
      if (taken) ui.toast('+' + d.count + ' ' + AMMO[d.ammoType].label, 900);
    } else if (d.kind === 'gun') {
      taken = pickupSlotWeapon(p, d.gun.id, d.pos, d.gun, false);
    }
    if (taken) { world.scene.remove(d.mesh); G.drops.splice(i, 1); if (packUIOpen()) refreshPack(); playSound('buy', 0.35); }
  }
}
function packUIOpen() { return document.getElementById('packui')?.classList.contains('open'); }
function togglePack() {
  const pu = document.getElementById('packui'); if (!pu) return;
  const opening = !pu.classList.contains('open');
  if (opening && !pu._bound) { pu._bound = 1; document.getElementById('pk-close').addEventListener('click', () => ui.togglePack(false)); }
  ui.togglePack(opening, opening ? refreshPack : null);
}

const itemCtx = {
  fighters: () => G.fighters, player: () => G.player, maxHp: () => RULES.hp,
  damage: damageFighter, thrower: () => G.player, uiFlash: flashBlind, playSnd: playSound,
  groundAt: (x, z, y) => { const g = groundAt(x, z, y + 0.6, 5); return g === null ? -999 : g; },
};
// female operatives idle with the recovered women's breathing clip
function idleClip() {
  return (FEMALE_OPS.has(G.sel.op) && A.clips.breathing_idle_f) ? 'breathing_idle_f' : 'breathing_idle';
}
const sniperAim = p => p.weapon.def.cls === 'Sniper';
function playerShoot() {
  const p = G.player, w = p.weapon;
  if (w.melee) {
    p._meleeT = Math.min(w.def.cycle, .5);
    p._meleeClip = w.id === 'fists' ? 'punch_combo' : 'melee_attack';
    p._turnT = 0; p._turnAcc = 0;
    p.char.actions[p._meleeClip]?.reset();
    if (p.char.current === p._meleeClip) p.char.current = null;
    const hit = hitscan(p, shotOrigin.copy(p.pos).addScaledVector(THREE.Object3D.DEFAULT_UP, p.height * .64), shotDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), G.fighters, 2.4);
    if (hit?.fighter) { const dmg = damageAt(w.id, hit.dist, hit.head); damageFighter(hit.fighter, dmg, p, hit.head); ui.hitmarker(hit.head, dmg); playSound('hit', .45); }
    else if (hit?.object) damageWall(hit.object, damageAt(w.id, hit.dist, false));
    playSound(w.def.sound, .5);
    w.onShot();
    return;
  }
  p._firingT = 0.22;
  if(garagePeek(p)) p._peekShot=0.13;
  camera.getWorldPosition(shotOrigin);
  camera.getWorldDirection(shotDir);

  const assistEnabled=IS_TOUCH&&G.assist&&!sniperAim(p);
  const sticky=curMode().br&&assistEnabled;
  const engaged=sticky&&trackBody(G.brAimTarget,p,G.fighters,camera,rayHit,G.assistWin==='wide');
  if(engaged)bodyPoint(engaged,shotDir).sub(shotOrigin).normalize();
  // Preserve the legacy nudge in other modes only.
  if (!sticky && assistEnabled) {
    let bestAng = G.assistWin === 'wide' ? 0.10 : 0.06, bestDir = null, closest = Infinity;
    for (const f of G.fighters) {
      if (f.team === 'blue' || !f.alive) continue;
      const to = new THREE.Vector3(f.pos.x, f.pos.y + f.height * 0.55, f.pos.z).sub(shotOrigin).normalize();
      const ang = to.angleTo(shotDir);
      if (ang < closest) closest = ang;
      if (ang < bestAng) { bestAng = ang; bestDir = to; }
    }
    if (bestDir) shotDir.lerp(bestDir, 0.55).normalize();
    window.__lastAssist = { closest, bent: !!bestDir, ads: !!input.ads, win: G.assistWin };
  } else if (IS_TOUCH) window.__lastAssist = null;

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
      ui.hitmarker(hit.head, dmg);
      playSound('hit', 0.45);
    } else if (hit?.object) damageWall(hit.object, damageAt(w.id, hit.dist, false));
  }
  playSound(def.sound, 0.5);
  vmKick = 1;
  p.recoilP += 0.011 * def.recoil;
  w.onShot();
}


// ---------- lobby background (his picked jungle-clearing image) + falling leaves ----------
function fitLobbyBg() {
  const tex = lobby.bgTex;
  if (!tex || !tex.image || !tex.image.width) return;
  const iw = tex.image.videoWidth || tex.image.width, ih = tex.image.videoHeight || tex.image.height;
  if (!iw || !ih) return;
  const ca = innerWidth / innerHeight, ia = iw / ih;
  if (ca > ia) { const r = ia / ca; tex.repeat.set(1, r); tex.offset.set(0, (1 - r) / 2); }
  else { const r = ca / ia; tex.repeat.set(r, 1); tex.offset.set((1 - r) / 2, 0); }
  tex.needsUpdate = true;
}

function leafTexture(hue, light, blurPx, yellow) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  if (blurPx && 'filter' in g) g.filter = `blur(${blurPx}px)`;
  // leaf body: pointed ellipse
  const grad = g.createLinearGradient(0, -22, 0, 22);
  grad.addColorStop(0, `hsl(${hue}, 62%, ${light + 14}%)`);
  grad.addColorStop(1, `hsl(${hue}, 58%, ${light}%)`);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, -22);
  g.bezierCurveTo(13, -12, 15, 8, 0, 24);
  g.bezierCurveTo(-15, 8, -13, -12, 0, -22);
  g.fill();
  // vein
  g.strokeStyle = yellow ? 'rgba(120,80,10,.55)' : 'rgba(20,60,20,.5)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 20); g.stroke();
  g.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    g.beginPath(); g.moveTo(0, i * 7); g.lineTo(8, i * 7 - 5); g.stroke();
    g.beginPath(); g.moveTo(0, i * 7); g.lineTo(-8, i * 7 - 5); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildLeaves(scene) {
  // a few varieties: two greens + a yellow, sharp for far, blurred for near (fake depth)
  const texFar = [leafTexture(105, 30, 0, false), leafTexture(85, 38, 0, false), leafTexture(48, 45, 0, true)];
  const texNear = [leafTexture(105, 32, 2.5, false), leafTexture(48, 48, 2.5, true)];
  const leaves = [];
  const N = 150;
  for (let i = 0; i < N; i++) {
    const near = i < 26; // a few big soft ones close to the camera
    const tex = near ? texNear[i % texNear.length] : texFar[i % texFar.length];
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false,
      color: 0xfff6dc, // warm backlit tint
      opacity: near ? 0.95 : 0.85 + Math.random() * 0.15,
    });
    const sp = new THREE.Sprite(mat);
    const size = near ? 0.22 + Math.random() * 0.22 : 0.06 + Math.random() * 0.12;
    const L = {
      sp, size,
      bx: (Math.random() * 2 - 1) * 5,
      y: Math.random() * 8,
      bz: near ? 1.2 + Math.random() * 1.6 : -4 + Math.random() * 4,
      fall: (0.28 + Math.random() * 0.45) * 0.24,  // slow per his notes
      swayA: 0.15 + Math.random() * 0.3,           // gentle side sway, mostly straight down
      swayF: (0.5 + Math.random() * 1.1) * 0.24,
      tilt0: (Math.random() - 0.5) * 0.7,          // slight tilt + small rock, no spin
      tiltA: 0.12 + Math.random() * 0.18,
      tiltF: (0.3 + Math.random() * 0.5) * 0.6,
      flipF: (1.2 + Math.random() * 2.2) * 0.24,
      ph: Math.random() * 10,
    };
    sp.position.set(L.bx, L.y, L.bz);
    sp.scale.set(size, size, 1);
    scene.add(sp);
    leaves.push(L);
  }
  return leaves;
}

function updateLeaves(leaves, dt, t) {
  const wind = 0.12 + Math.sin(t * 0.23) * 0.1 + Math.sin(t * 0.071) * 0.06; // faint breeze
  for (const L of leaves) {
    L.y -= L.fall * dt;
    if (L.y < -0.3) { L.y = 6.5 + Math.random() * 2; L.bx = (Math.random() * 2 - 1) * 5; }
    const x = L.bx + Math.sin(t * L.swayF + L.ph) * L.swayA + wind * (7 - L.y) * 0.1;
    L.sp.position.set(x, L.y, L.bz);
    L.sp.material.rotation = L.tilt0 + Math.sin(t * L.tiltF + L.ph) * L.tiltA; // slight tilt, no spin
    // subtle flutter: width breathes a little as the leaf rocks
    const flip = 0.8 + 0.2 * Math.abs(Math.sin(t * L.flipF + L.ph));
    L.sp.scale.set(L.size * flip, L.size, 1);
  }
}

// ---------- lobby scene (original-style dark studio + character + pet) ----------
const lobby = { scene: null, cam: null, char: null, pet: null, petBaseY: 0 };
function buildLobbyScene() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x0d1a10);
  // his picked background: jungle clearing (static) + falling-leaf sprites
  new THREE.TextureLoader().load('art/lobby-bg.webp', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    lobby.bgTex = tex;
    s.background = tex;
    fitLobbyBg();
  });
  lobby.leaves = buildLeaves(s);
  s.fog = null;
  // soft shadow blob under the character so he grounds on the image's grass
  const shC = document.createElement('canvas'); shC.width = shC.height = 128;
  const shG = shC.getContext('2d');
  const rad = shG.createRadialGradient(64, 64, 4, 64, 64, 62);
  rad.addColorStop(0, 'rgba(5,15,5,0.42)');
  rad.addColorStop(0.7, 'rgba(5,15,5,0.18)');
  rad.addColorStop(1, 'rgba(5,15,5,0)');
  shG.fillStyle = rad; shG.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  s.add(shadow);
  // daylight-ish rig to match the sunny jungle backdrop
  s.add(new THREE.AmbientLight(0xa8c4a0, 0.5));
  s.add(new THREE.HemisphereLight(0xcfe8ff, 0x3d5a2e, 0.75));
  const key = new THREE.SpotLight(0xfff7e7, 260, 34, Math.PI / 4.6, 0.55, 1.6);
  key.position.set(3.5, 7, 5);
  s.add(key);
  const rim = new THREE.PointLight(0xffe9d0, 35, 22, 1.8);
  rim.position.set(-2.5, 2.8, -2.5);
  s.add(rim);
  const fill = new THREE.PointLight(0xcfe6d5, 15, 16, 1.9);
  fill.position.set(2.5, 1.4, 2.5);
  s.add(fill);
  // sprite leaves are added only if the static fallback bg is used (the video has leaves baked in)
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
  playAnim(lobby.char, idleClip());
  // like the original lobby: no gun in hand here; weapons show in-match only
  attachPack(lobby.char, G.sel.pack);

  if (lobby.pet) { lobby.scene.remove(lobby.pet); lobby.pet = null; }
  const petDef = PETS.find(pt => pt.id === G.sel.pet);
  if (petDef && petDef.model && A.gltf[petDef.model]) {
    const pet = A.gltf[petDef.model].scene.clone(true);
    const box = new THREE.Box3().setFromObject(pet);
    const size = box.getSize(new THREE.Vector3());
    pet.scale.multiplyScalar(0.42 / Math.max(size.x, size.y, size.z));
    const box2 = new THREE.Box3().setFromObject(pet);
    // left of the character, clear of the mode card + START on the right
    pet.position.set(-0.95, -box2.min.y, 0.3);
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
  // falling leaves
  if (lobby.leaves) updateLeaves(lobby.leaves, dt, t);
  // slow cinematic sway
  const a = Math.sin(t * 0.12) * 0.22;
  lobby.cam.position.set(Math.sin(a) * 3.0, 1.5 + Math.sin(t * 0.2) * 0.05, Math.cos(a) * 3.0);
  lobby.cam.lookAt(0, 0.95, 0);
  renderer.render(lobby.scene, lobby.cam);
}

// ---- BR ammo crates ----
const crates = [];
function clearCrates() { for (const c of crates) c.mesh.parent && c.mesh.parent.remove(c.mesh); crates.length = 0; }
function advanceBRLoot(job, budget = 3, limit = 4) {
  const start = performance.now();
  for (let i = 0; i < limit; i++) {
    if (job.next().done) return true;
    if (performance.now() - start >= budget) break;
  }
  return false;
}
function spawnCrates(n) {
  clearCrates();
  advanceBRLoot(stageCrates(n), Infinity, Infinity);
}
function* stageCrates(n) {
  const types = Object.keys(AMMO).filter(k => A.gltf[AMMO[k].key]);
  // Shuffle positions, not eligibility: each recovered weapon appears once.
  const wpool = WEAPON_IDS.filter(w => A.weapons[w]);
  for (let i = wpool.length - 1; i > 0; --i) {
    const j = Math.floor(Math.random() * (i + 1));
    [wpool[i], wpool[j]] = [wpool[j], wpool[i]];
  }
  const nWep = wpool.length;
  const spots = brSpawnPoints(n + nWep + 22);
  const indoor = yield* scanIndoorLoot(Math.min(12, Math.ceil(spots.length/3)));
  indoor.forEach((spot,i)=>{spots[i*3]=spot;});
  for (const [i, s] of spots.entries()) {
    let mesh, wep = null, ammoType = null, extra = null;
    if (i < nWep) {
      wep = wpool[i];
      mesh = A.weapons[wep].clone(true);
      mesh.rotation.z = Math.PI / 2;
    } else if (i < nWep + n) {
      if (!types.length) continue;
      ammoType = types[(i - nWep) % types.length];
      mesh = A.gltf[AMMO[ammoType].key].scene.clone(true);
    } else {
      const j=i-nWep-n;
      extra=j<13?{kind:'wall',count:3}:j<18?{kind:'kit',count:1}:{kind:'nade',id:NADE_KINDS[j%3],count:1};
      const source=extra.kind==='wall'?A.gltf.wall?.scene:extra.kind==='kit'?A.gltf.ammo_pistol?.scene:A.gltf.nade?.scene;
      if(!source)continue;mesh=source.clone(true);
    }
    const bb = new THREE.Box3().setFromObject(mesh); const sz = bb.getSize(new THREE.Vector3());
    mesh.scale.multiplyScalar((ammoType?.26:.8) / Math.max(sz.x, sz.y, sz.z, .01));
    mesh.position.set(s.x,s.y+(ammoType?0:.6),s.z);
    if(ammoType){bb.setFromObject(mesh);mesh.position.y+=s.y-bb.min.y+.018;}
    world.scene.add(mesh);
    crates.push({mesh,base:mesh.position.y,wep,ammoType,pos:s.clone(),entries:[extra||(wep?{kind:'gun',id:wep,count:1}:{kind:'ammo',id:ammoType,count:AMMO[ammoType].count})]});
    yield;
  }
}
function indoorLootPoints(n) {
  const scan = scanIndoorLoot(n);
  let next; do { next = scan.next(); } while (!next.done);
  return next.value;
}
function* scanIndoorLoot(n) {
  const roof=[], coll=world.collision;
  if(!coll)return roof;
  const meters=new THREE.Vector3(), mx=new THREE.Matrix4();
  const a=world.cfg.arena, sources=[];
  coll.traverse(o=>{if(o.isInstancedMesh&&/(house|Mesh_65|Object_6|Object_0)/i.test(o.name))sources.push(o);});
  for(const o of sources){
    if(roof.length>=n) break;
    for(let i=0;i<o.count&&roof.length<n;i++){
      yield; // One candidate's ray queries per step, including rejected candidates.
      o.getMatrixAt(i,mx);meters.setFromMatrixPosition(mx).applyMatrix4(o.matrixWorld);
      if(meters.x<a.x0||meters.x>a.x1||meters.z<a.z0||meters.z>a.z1||Math.abs(meters.y)>80)continue;
      const outer=groundAt(meters.x,meters.z,115,200);if(outer===null)continue;
      const inner=groundAt(meters.x,meters.z,outer-.8,12);
      if(inner===null||outer-inner<2.3||outer-inner>9||!spawnClear(meters.x,inner,meters.z))continue;
      if(roof.some(v=>(v.x-meters.x)**2+(v.z-meters.z)**2<10))continue;
      roof.push(new THREE.Vector3(meters.x,inner,meters.z));
    }
  }
  return roof;
}
const brCars=[];let drivenCar=null, flyOn=false;
const brCarBtn=document.getElementById('brcar');
brCarBtn.onclick=()=>{input.vehiclePressed=true;};
function clearBRCars(){for(const c of brCars){disposeParkedVisual(c);c.mesh.removeFromParent();}brCars.length=0;drivenCar=null;brCarBtn.hidden=true;}
function spawnBRCars(){
  const models=['car_gtr','car_truck70'].filter(k=>A.gltf[k]?.scene);if(!models.length)return;
  for(const p of brSpawnPoints(30)){
    if(brCars.length>=8)break;
    const orig=p.clone();orig.y+=.7;
    const angles=[0,Math.PI*.5,Math.PI,Math.PI*1.5];
    let foot;
    const yaw=angles.find(a=>{
      const d=new THREE.Vector3(-Math.sin(a),0,-Math.cos(a));
      const next=p.clone().addScaledVector(d,5);
      const y=groundAt(next.x,next.z,p.y+2,6);
      return y!=null&&Math.abs(y-p.y)<1.8&&!rayHit(orig,d,6)&&!rayHit(orig,d.clone().negate(),3)&&(foot=carFooting(p.x,p.z,p.y,a));
    });
    if(yaw!==undefined){const key=models[brCars.length%models.length];const car=makeCar(A.gltf[key].scene,p,yaw,key);setCarFooting(car,foot);if(world.mapId==='br2'){car.parkedVisual=buildParkedVisual(car);showParkedVisual(car,true);}brCars.push(car);}
  }
}
function manageBRCars(p) {
  if(G.state!=='live'||!p.ammoPool){brCarBtn.hidden=true;input.vehiclePressed=false;return;}
  let nearby=null,best=4;
  if(!drivenCar)for(const c of brCars){const d=c.mesh.position.distanceTo(p.pos);if(d<best){nearby=c;best=d;}}
  if(input.vehiclePressed){
    if(drivenCar){
      const c=drivenCar,side=new THREE.Vector3(Math.cos(c.yaw),0,-Math.sin(c.yaw)),o=c.mesh.position.clone();o.y+=.7;
      for(const sign of [1,-1]){
        const dx=side.x*sign,dz=side.z*sign;
        const dest=c.mesh.position.clone().addScaledVector(side,sign*2.1);const y=groundAt(dest.x,dest.z,dest.y+2,5);
        if(y!=null&&!rayHit(o,new THREE.Vector3(dx,0,dz),2.1)&&spawnClear(dest.x,y,dest.z)){
          p.mover.pos.copy(dest).y=y;p.mover.vel.set(0,0,0);p.pos.copy(p.mover.pos);p.char.group.visible=true;c.speed=0;showParkedVisual(c,true);drivenCar=null;break;
        }
      }
      if(drivenCar)ui.toast('NO ROOM TO EXIT',800);
    } else if(nearby){showParkedVisual(nearby,false);drivenCar=nearby;p.mover.vel.set(0,0,0);input.fire=false;input.ads=false;resetTouchModes();}
  }
  input.vehiclePressed=false;brCarBtn.hidden=!(nearby||drivenCar);
  brCarBtn.textContent=drivenCar?'EXIT':'DRIVE';
}
function updateCrates(dt) {
  if (!G.player?.ammoPool) return;
  const t = performance.now() / 500;
  for (let i = 0; i < crates.length; i++) {
    const c = crates[i]; c.mesh.rotation.y += dt * 1.5; c.mesh.position.y = c.base + Math.sin(t + i) * .12;
  }
}

const deathLoot = [], lootUI = {key:'',page:0,swap:null};
function clearDeathLoot() { for (const box of deathLoot) box.mesh.removeFromParent();deathLoot.length=0;hideLoot(); }
function hideLoot() {
  lootUI.key='';lootUI.page=0;lootUI.swap=null;
  document.getElementById('nearloot').hidden=true;
}
function addDeathLoot(f) {
  const entries = [];
  for (const w of f.slots ? Object.values(f.slots) : [f.weapon]) if (w?.id && w.id!=='fists') {
    entries.push({kind:'gun', id:w.id, ammo:w.ammo, count:1});
    if (!f.ammoPool && w.ammoType) entries.push({kind:'ammo',id:w.ammoType,count:AMMO[w.ammoType].count});
  }
  for (const [id,count] of Object.entries(f.ammoPool || {})) if (count>0) entries.push({kind:'ammo',id,count});
  if (f.isPlayer && G.items) {
    for (const [kind,count] of [['wall',G.items.walls],['kit',G.items.kits]]) if (count>0) entries.push({kind,count});
    for (const [id,count] of Object.entries(G.items.nades)) if(count>0) entries.push({kind:'nade',id,count});
  }
  if (!entries.length || !A.gltf.ammo_heavy) return;
  // Reuse a recovered supply crate as the temporary death-loot container.
  const mesh=A.gltf.ammo_heavy.scene.clone(true);
  dropBox.setFromObject(mesh);dropBox.getSize(dropSize);
  mesh.scale.multiplyScalar(1.05/Math.max(dropSize.x,dropSize.y,dropSize.z,.01));
  mesh.position.copy(f.pos);mesh.position.y+=.18;world.scene.add(mesh);
  deathLoot.push({mesh,entries,pos:f.pos.clone()});
}
function emptyLootSlot(p,id) {
  if (Object.values(p.slots).some(w=>w?.id===id)) return null;
  const k=weaponSlotType(id);
  return k==='primary' ? ['primary1','primary2'].find(slot=>!p.slots[slot]) : (!p.slots[k]||p.slots[k]?.id==='fists') ? k : null;
}
function lootAmount(p,e) {
  if(e.kind==='ammo')return p.ammoPool[e.id]||0;
  if(e.kind==='nade')return G.items.nades[e.id]||0;
  return G.items[e.kind==='wall'?'walls':'kits']||0;
}
function lootLabel(e) {return e.kind==='gun'?WEAPONS[e.id].name:e.kind==='ammo'?AMMO[e.id].label:e.kind==='nade'?NADE_INFO[e.id].name:e.kind==='wall'?'GLOO WALL':'MEDKIT';}
function lootIcon(e) {return e.kind==='gun'?`art/weapons/${e.id}.webp`:e.kind==='ammo'?`art/ammo/${e.id}.png`:`art/icons/${e.kind==='wall'?'wall':e.kind==='kit'?'medkit':'nade'}.png`;}
function takeNearby(p,c,e,slot=null) {
  if (p.pos.distanceTo(c.pos)>3.2 || !p.alive || G.state!=='live' || !c.entries.includes(e) || e.count<=0) return false;
  if (e.kind==='gun') {
    if(!pickupSlotWeapon(p,e.id,c.pos,e,false,slot))return false;
    e.count=0;
  } else {
    const n=carryFit(p,G.items,e.kind,e.count);
    if(!n){ui.toast('BACKPACK FULL',900);return false;}
    const bag=e.kind==='ammo'?p.ammoPool:e.kind==='nade'?G.items.nades:G.items;
    const name=e.kind==='ammo'||e.kind==='nade'?e.id:e.kind==='wall'?'walls':'kits';
    bag[name]=(bag[name]||0)+n;e.count-=n;ui.toast('+'+n+' '+lootLabel(e),900);
  }
  if(!c.entries.some(entry=>entry.count>0))removeLootSource(c);
  playSound('buy',.35); if(packUIOpen())refreshPack();return true;
}
function removeLootSource(source){
  source.mesh.removeFromParent();
  for(const list of [deathLoot,crates,G.drops]){const i=list.indexOf(source);if(i>=0)list.splice(i,1);}
}
function layoutNearbyLoot(node) {
  const width=node.offsetWidth, height=node.offsetHeight;
  const obstacles=['btnFire','btnJump','btnCrouch','btnReload','btnWall','btnAds','btnSwap','brcar']
    .map(id=>document.getElementById(id)?.getBoundingClientRect()).filter(r=>r?.width&&r?.height);
  let best=Infinity, placement=[8,100];
  // Choose an edge-adjacent column in the free space left by the user's HUD.
  for(let right=8;right<=Math.max(8,innerWidth*.36);right+=16)for(let top=6;top+height<innerHeight-4;top+=9){
    const left=innerWidth-right-width;
    const overlap=obstacles.reduce((sum,r)=>sum+Math.max(0,Math.min(left+width+4,r.right)-Math.max(left-4,r.left))*Math.max(0,Math.min(top+height+4,r.bottom)-Math.max(top-4,r.top)),0);
    const score=overlap*20+right*2+Math.abs(top+height/2-innerHeight/2);
    if(score<best){best=score;placement=[right,top];}
  }
  node.style.right=placement[0]+'px';node.style.top=placement[1]+'px';
}
window.addEventListener('resize',()=>{const node=document.getElementById('nearloot');if(!node.hidden)layoutNearbyLoot(node);});
function updateNearbyLoot() {
  const p=G.player;
  if(drivenCar || !p?.ammoPool || !p.alive || p.downed || G.state!=='live' || G.paused || packUIOpen()){hideLoot();return;}
  let c=null, distance=3;
  const consider=obj=>{const d=p.pos.distanceTo(obj.pos);if(d<distance){c=obj;distance=d;}};
  for(const box of deathLoot)if(box.entries.some(e=>e.count>0))consider(box);
  for(const box of crates)if(box.entries[0]?.count>0)consider(box);
  for(const d of G.drops){if(d.leaveRadius){if(p.pos.distanceTo(d.pos)>3.3)d.leaveRadius=false;continue;}if(d.entries?.[0]?.count>0)consider(d);}
  if(!c){hideLoot();return;}
  let entries=c.entries.filter(e=>e.count>0);
  for(const e of entries) if(e.kind==='gun' ? !!emptyLootSlot(p,e.id) : lootAmount(p,e)===0 && carryFit(p,G.items,e.kind,e.count)>0) takeNearby(p,c,e);
  entries=c.entries.filter(e=>e.count>0);
  if(!entries.length) {
    hideLoot();return;
  }
  const key=c.mesh.uuid;
  if (lootUI.key!==key){lootUI.key=key;lootUI.page=0;lootUI.swap=null;}
  const node=document.getElementById('nearloot');node.hidden=false;
  const max=Math.ceil(entries.length/4)-1;lootUI.page=Math.min(max,lootUI.page);
  const visible=entries.slice(lootUI.page*4,lootUI.page*4+4);
  const signature=JSON.stringify([key,lootUI.page,lootUI.swap?.id,visible.map(e=>[e.kind,e.id,e.count])]);
  if(node.dataset.signature===signature)return;node.dataset.signature=signature;node.replaceChildren();
  const button=(label,fn,img)=>{const b=document.createElement('button');b.type='button';if(img){const icon=document.createElement('img');icon.alt='';icon.src=img;b.append(icon);}b.append(label);b.onclick=fn;return b;};
  if(lootUI.swap){
    const e=lootUI.swap;
    for(const slot of ['primary1','primary2'])node.append(button('Swap '+(p.slots[slot]?.def.name||slot),()=>{takeNearby(p,c,e,slot);lootUI.swap=null;updateNearbyLoot();}));
    node.append(button('Back',()=>{lootUI.swap=null;updateNearbyLoot();}));
  } else {
    for(const e of visible)node.append(button(lootLabel(e)+(e.count>1?' ×'+e.count:''),()=>{
      const type=e.kind==='gun'?weaponSlotType(e.id):null;
      if(type==='primary'&&!emptyLootSlot(p,e.id)){if(!Object.values(p.slots).some(w=>w?.id===e.id))lootUI.swap=e;else ui.toast('ALREADY EQUIPPED',900);}
      else takeNearby(p,c,e,type&&type!=='primary'?type:null);
      updateNearbyLoot();
    },lootIcon(e)));
    if(max){const nav=document.createElement('div');nav.className='loot-nav';nav.append(button('‹',()=>{lootUI.page=Math.max(0,lootUI.page-1);updateNearbyLoot();}),button('›',()=>{lootUI.page=Math.min(max,lootUI.page+1);updateNearbyLoot();}));node.append(nav);}
  }
  layoutNearbyLoot(node);
}

const rotationModeCache={};
function routeMode(m) {
  if (!m) return MODES.find(mode=>mode.id==='ironclash');
  if(rotations[m.id]){
    const mapKey=rotationOpenArena(m.id);
    if(rotationModeCache[m.id]?.mapKey!==mapKey)rotationModeCache[m.id]={...m,mapKey};
    return rotationModeCache[m.id];
  }
  if (!m.br || BR_LEGACY) return m;
  return { ...m, mapKey: 'br2', map: BR2_SOLO ? 'NEW ISLAND (TEST)' : 'NEW ISLAND', card: 'art/card-new-island-v57.webp' };
}
function curMode() { return routeMode(MODES.find(md => md.id === G.sel.mode)); }

// deferred match world: built on first START, not at boot
let worldBuilt = false;
let matchFill = null;
function ensureWorld(mapKey, preparedBR = null) {
  if (worldBuilt && world.mapId === mapKey) return;
  worldBuilt = false;
  camera.far = (MAPS[mapKey] || MAPS.frostline).camFar;
  camera.updateProjectionMatrix();
  buildWorld(mapKey, preparedBR);
  world.scene.add(camera);   // so the view model (camera child) renders
  if (matchFill) { camera.remove(matchFill); matchFill = null; }
  if (mapKey !== 'verdant') {
    matchFill = new THREE.PointLight(0xd8ecff, 30, 12, 1.6);
    matchFill.position.set(0.4, 0.8, 1.2);
    camera.add(matchFill);
    if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer); // reused, old env disposed below (review F12)
    if (world.scene.environment) world.scene.environment.dispose();
    world.scene.environment = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
    world.scene.environmentIntensity = 0.8;
  }
  if (G.effects) G.effects.dispose();
  G.effects = new Effects(world.scene);
  worldBuilt = true;
}

const glideFX = document.getElementById('glidewind');
for(let i=0;i<10;i++){const line=document.createElement('i');line.style.setProperty('--a',i*36+10+'deg');line.style.setProperty('--d',(-i*.193)+'s');glideFX.append(line);}
const brStage = document.getElementById('brstage'), brJump=document.getElementById('brjump'), brCancel=document.getElementById('brcancel');
let brQueue=null, brDrop=null, playAttempt=null;
const danceButton=document.getElementById('brdance');
const danceWheel=document.getElementById('brdancewheel');
const danceChoices=document.getElementById('brdancechoices');
function closeBayDance(){danceWheel.hidden=true;danceButton.setAttribute('aria-expanded','false');}
const DANCE_SLOTS=8;
function dancePolar(a,r){return [50+r*Math.sin(a),50-r*Math.cos(a)];}
function danceSector(a){
  const half=Math.PI/DANCE_SLOTS-.011,points=[];
  for(let i=0;i<=12;i++)points.push(dancePolar(a-half+2*half*i/12,49.8));
  for(let i=12;i>=0;i--)points.push(dancePolar(a-half+2*half*i/12,28.5));
  return `polygon(${points.map(([x,y])=>`${x.toFixed(3)}% ${y.toFixed(3)}%`).join(',')})`;
}
function bayDanceAvailable(q) {return !!q&&G.state==='brQueue'&&q.elapsed<5;}
function showBayDance(){
  const q=brQueue;if(!bayDanceAvailable(q))return;
  if(!danceWheel.hidden){closeBayDance();return;}
  danceChoices.replaceChildren();
  for(let i=0;i<DANCE_SLOTS;i++){
    const id=BAY_DANCE_IDS[i], a=i*2*Math.PI/DANCE_SLOTS;
    const active=!!id&&(i<2||owns('dance',id));
    const b=document.createElement(active?'button':'i');
    b.className=active?'brdancechoice':'brdanceslot';
    b.style.clipPath=danceSector(a);
    if(!active){b.setAttribute('aria-hidden','true');danceChoices.append(b);continue;}
    const [name]=BAY_DANCE_ICONS[id];b.type='button';b.setAttribute('aria-label',name);b.dataset.dance=id;
    b.innerHTML=bayDanceIcon(id);
    const [x,y]=dancePolar(a,39.25);b.style.setProperty('--dx',`${x}%`);b.style.setProperty('--dy',`${y}%`);
    b.onclick=async()=>{
      if(!bayDanceAvailable(q))return;
      closeBayDance();
      const request={id};q.danceRequest=request;
      try{
        const key='bay_dance_'+id;
        let clip=A.danceClips.find(c=>c.name===id);
        if(!clip&&await ensureKeys([key],{signal:q.controller.signal,silent:true,onProgress(){}}))clip=A.gltf[key]?.animations[0];
        if(q!==brQueue||!bayDanceAvailable(q)||q.danceRequest!==request)return;
        if(!clip){ui.toast('COULD NOT LOAD '+name.toUpperCase()+'. TRY AGAIN.');return;}
        playDance(q.avatar.char,clip);q.avatar.dancing=true;
      }catch(e){if(q===brQueue&&q.danceRequest===request&&!q.controller.signal.aborted)ui.toast('COULD NOT LOAD '+name.toUpperCase()+'. TRY AGAIN.');}
      finally{if(q.danceRequest===request)q.danceRequest=null;}
    };
    danceChoices.append(b);
  }
  danceWheel.hidden=false;danceButton.setAttribute('aria-expanded','true');
}
danceButton.onclick=()=>{audioUnlock();showBayDance();};
danceWheel.addEventListener('click',e=>{if(!e.target.closest('.brdancechoice'))closeBayDance();});
const danceClose=document.getElementById('brdanceclose');
danceClose.onclick=()=>{closeBayDance();if(!danceButton.hidden)danceButton.focus();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!danceWheel.hidden){e.preventDefault();e.stopPropagation();closeBayDance();if(!danceButton.hidden)danceButton.focus();}});

brJump.onclick=()=>{input.jumpPressed=true;};
function returnToPlay(message) {
  const q=brQueue, attempt=playAttempt;
  // Invalidate before aborting so late callbacks cannot deploy a canceled match.
  if(brDrop)clearCrates();
  G.pendingBRLoot=null;
  closeBayDance();danceButton.hidden=true;
  brQueue=null; brDrop=null; playAttempt=null;
  q?.controller.abort(); attempt?.controller.abort();
  resetTouchModes();
  if(q?.avatar){q.avatar.char.mixer.stopAllAction();q.avatar.char.group.removeFromParent();}
  G.state='menu'; G.paused=false;
  showBRStage(); dlDone(); ui.hideLoading(); ui.showHud(false); ui.showMenu(true);
  if (message) ui.toast(message, 5500);
}
brCancel.onclick=()=>{if(brQueue)returnToPlay();};

function showBRStage(text='',stage='') {
  brStage.hidden=!text;if(brStage.textContent!==text)brStage.textContent=text;
  const cinematic=stage==='cinematic';
  const inAir=stage==='air'&&brDrop?.phase!=='plane';
  glideFX.classList.toggle('active',!!inAir);glideFX.classList.toggle('dive',inAir&&brDrop?.phase==='descent');
  glideWind(inAir?(brDrop?.phase==='descent'?1:.66):0);
  document.body.classList.toggle('br-cinematic',cinematic);
  document.body.classList.toggle('br-queue',stage==='queue'||cinematic);document.body.classList.toggle('br-air',stage==='air');
  brJump.hidden=!(stage==='air'&&brDrop?.phase==='plane');brCancel.hidden=stage!=='queue';
}
async function enterBRQueue(mapKey=curMode().mapKey,keys=matchList(G.sel,mapKey),attempt=null) {
  const q={ready:false,avatar:null,mapKey,elapsed:0,progress:null,preparing:false,controller:attempt?.controller||new AbortController()};brQueue=q;
  const {signal}=q.controller;
  try {
    ui.showMenu(false);ensureWorld('waiting');
    if(G.musicOn)musicStart();
    world.launchBay.step();world.launchBay.show({solo:BR_NO_BOTS});
    q.avatar=makeQueueAvatar(G.sel.op);G.state='brQueue';resetTouchModes();ui.hideLoading();ui.showHud(true);
    showBRStage('PREPARING MAP', 'queue');
    const bay = world.launchBay;
    const bayKeys = ['arena_tex_concrete','arena_tex_bay-brick','arena_tex_bay-floor','arena_tex_bay-steel'];
    try { await ensureKeys(bayKeys,{signal,onProgress(){}}); } catch(e) { if(signal.aborted)throw e; }
    if(brQueue!==q)return;
    bay.applyTextures();
    let declined=false;
    const built=await ensureKeys(keys,{signal,title:curMode().name+' · '+curMode().map,confirmNetwork:!TESTMODE,onDecline:()=>{declined=true;},onProgress:(f)=>{q.progress=f;}});
    if(brQueue!==q)return;
    if(!built){returnToPlay(declined?undefined:'COULD NOT OPEN MAP. TAP PLAY TO RETRY.');return;}
    q.preparing=true;
    // Let the new status paint before the synchronous scene build. The offline
    // roster is fixed, so no invented player-join count or network wait.
    if (!TESTMODE) await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(brQueue!==q)return;
    if(mapKey==='br2')q.preparedBR=composeBr2World();
    q.ready=true;
    if(mapKey==='br2'&&A.gltf.transport){
      const prep={warm:[],queuedTextures:new Set()};q.transportWarm=prep;
      prep.warm.push(()=>{
        q.preparedPlane=prepareTransport(A.gltf.transport.scene);
        queueWarmTextures(prep,q.preparedPlane);
        // This is the actual plane instance, but it isn't attached to either scene yet.
        queueWarmPrograms(prep,q.preparedPlane);
      });
    }
  } catch (e) {
    if(brQueue===q){console.warn('[play] launch bay or map failed',e);returnToPlay('COULD NOT JOIN. TAP PLAY TO RETRY.');}
  }
}
function stepBRQueue(dt,rawDt,draw) {
  const q=brQueue;if(!q?.avatar)return;
  const bay=world.launchBay;
  if(q.ready)q.elapsed+=Math.min(.25,rawDt??dt);
  const timing=bay.step(q.elapsed);
  const showDance=bayDanceAvailable(q);
  danceButton.hidden=!showDance;
  if(!showDance&&!danceWheel.hidden)closeBayDance();
  if(q.ready&&timing.left>=1&&timing.left<=3&&q.lastCue!==timing.left){
    q.lastCue=timing.left;playSound('spawn',timing.left===1?.8:.65,1.25-.12*timing.left);
  }
  const phase=q.ready?'launch':q.preparing?'build':'loading';
  bay.show({phase,progress:q.progress,left:timing.left,solo:BR_NO_BOTS});
  pollKeys();const look=consumeLook(lookSensBase*G.sens);
  const acts=input.autoRun||input.jumpPressed||input.medkitPressed||Math.hypot(input.move.x,input.move.y)>.15;
  if(timing.cinematic)input.autoRun=false;
  if(IS_TOUCH)ui.touchModes(input.autoRun,false,false);
  if(timing.cinematic||acts){q.danceRequest=null;q.avatar.dancing=false;}
  if(timing.cinematic) {
    input.jumpPressed=false;
    if(q.avatar.char.current?.startsWith('dance:')){q.avatar.char.mixer.stopAllAction();q.avatar.char.current=null;}
    // Show just the shutter opening from inside. No avatar exit or fly-through.
    q.avatar.char.group.visible=false;
    bay.frameDoor(camera);
  } else if(!danceWheel.hidden) {tickQueue(q.avatar,dt,{move:{x:0,y:0},jumpPressed:false},[0,0],camera);input.jumpPressed=false;}
  else tickQueue(q.avatar,dt,input,look,camera);
  input.medkitPressed=false; // The staging room has no usable inventory.
  const pct=q.progress==null?'':' · '+Math.min(99,Math.round(100*q.progress))+'%';
  const status=q.ready?(timing.cinematic?'BAY OPENING · ':'DEPLOYING IN ')+timing.left:q.preparing?'BUILDING MAP':'PREPARING MAP'+pct;
  showBRStage(status,timing.cinematic?'cinematic':'queue');
  if(timing.done){
    try {
      input.jumpPressed=false;
      q.avatar.char.group.removeFromParent();ensureWorld(q.mapKey,q.preparedBR);startMatch(!!A.gltf.transport);
      if(A.gltf.transport){brDrop=makeDrop(G.player,A.gltf.transport.scene,q.preparedPlane);brDrop.loot=G.pendingBRLoot;G.pendingBRLoot=null;if(G.pendingBRSpawns)brDrop.roster=makeBRRoster(G.pendingBRSpawns);G.player.char.group.visible=false;G.state='brDrop';showBRStage(IS_TOUCH?'ON THE TRANSPORT · TAP JUMP':'ON THE TRANSPORT · SPACE TO JUMP','air');}
      else showBRStage();
      brQueue=null;
    } catch (e) {console.warn('[play] deployment failed',e);returnToPlay('COULD NOT DEPLOY. TAP PLAY TO RETRY.');}
    return;
  }
  if(draw)renderer.render(world.scene,camera);
  if(q.transportWarm?.warm.length&&(rawDt??dt)<.05)runWarmJob(q.transportWarm);
}
function stepBRDrop(dt,draw,rawDt){
  const d=brDrop;if(!d)return;pollKeys();
  // Dedicate at most a small fixed number of steps to deployment physics.
  // Vertical travel tests the floor every step, even on an especially slow frame.
  const look=consumeLook(lookSensBase*G.sens);
  let remaining=Math.min(rawDt??dt,1.25),landed=false,first=true;
  while(remaining>1e-4&&!landed){
    const step=Math.min(.15,remaining);remaining-=step;
    landed=tickDrop(d,G.player,step,input,first?look:[0,0],camera);first=false;
  }
  if(landed){
    // Preserve every item even on the shortest drop or after a long frame.
    if(d.loot){advanceBRLoot(d.loot,Infinity,Infinity);d.loot=null;}
    if(d.roster)activateBRRoster(d.roster);
    else if(G.pendingBRSpawns)spawnBRBots(G.pendingBRSpawns);
    G.pendingBRSpawns=null;
    brDrop=null;showBRStage();G.state='live';zoneStart(RULES.zoneBR);resetTouchModes();ui.banner('LAST HOWL','',1100);
  }
  else showBRStage(d.phase==='plane'?(IS_TOUCH?'ON THE TRANSPORT · TAP JUMP':'ON THE TRANSPORT · SPACE TO JUMP'):d.phase==='glide'?`GLIDING · ${Math.max(0,Math.ceil(20-d.airT))}s`:'LANDING','air');
  if(draw)renderMatch();
  if(!landed){
    const t=performance.now();
    if(d.loot&&advanceBRLoot(d.loot))d.loot=null;
    if(d.roster&&performance.now()-t<3){
    const r=d.roster;
    // Do at most one construction and one upload/compile per completed air frame.
    // If a unit overruns the budget, don't start another unit in that frame.
    if(r.bots.length<r.spots.length&&r.buildFrame++%2===0)prepareBRBot(r,true);
    if(r.warm.length&&performance.now()-t<3&&(rawDt??dt)<.05)runWarmJob(r);
    }
  }
}

const PET_KEYS = new Set(['pet_carrot', 'pet_leminha', 'pet_puppy', 'pet_doberman']);
const DEFS_PET_OK = (k) => PET_KEYS.has(k);

// ---------- boot ----------
(async () => {
  const params = new URLSearchParams(location.search);
  function bootError(e) {
    console.warn('[boot] failed', e); // fail loud, never a silent black page (review F9)
    const l = document.getElementById('loading') || document.body;
    l.style.display = 'flex';
    // the run cannot continue without the default operative or its animations;
    // anything else (pet, music, a lobby weapon) gets a skip option
    // only cosmetics may be skipped; a failed weapon or character still gets RETRY only,
    // because forceLoaded on a real asset would crash its first use
    const SKIPPABLE = new Set([...PET_KEYS, 'music']); // cosmetic only; a failed weapon or character still gets RETRY
    const critical = !(e && e.keys && e.keys.length) || e.keys.some(k => !SKIPPABLE.has(k));
    l.innerHTML = '<div style="text-align:center;font-family:inherit;color:#fff;padding:24px">'
      + '<b>COULD NOT LOAD THE GAME</b><br><small style="opacity:.7">' + String(e && e.message || e).replace(/[<>&]/g, '') + '</small><br><br>'
      + '<button id="bootretry" style="font:inherit;padding:10px 26px;cursor:pointer">RETRY</button>'
      + (critical ? '' : ' <button id="bootskip" style="font:inherit;padding:10px 26px;cursor:pointer">PLAY WITHOUT IT</button>') + '</div>';
    const b = document.getElementById('bootretry');
    if (b) b.onclick = () => location.reload();
    const sk = document.getElementById('bootskip');
    if (sk) sk.onclick = () => { forceLoaded(e.keys || []); bootContinue(); };
  }
  const testMode = params.has('test');
  if (testMode || params.has('lite')) {
    // headless capture path: small fixed set, world built up front
    await loadAll(ui.showLoading, renderer, testMode, true);
    ensureWorld();
  } else {
    // light first load: lobby only (character + pet + music + bg)
    try { await loadLobby(ui.showLoading, renderer, G.sel); }
    catch (e) { bootError(e); return; }
  }
  bootContinue();
  async function bootContinue() {
  if (!isLoaded(DEFAULT_OP) && !await ensureKeys([DEFAULT_OP], {title:'GOLD DEFAULT CHARACTER'})) { bootError(Object.assign(new Error('Gold default character'), {keys:[DEFAULT_OP]})); return; }
  ui.hideLoading();
  G.state = 'menu';
  ui.showMenu(true);
  buildLobbyScene();
  const saveSel = () => { try { localStorage.setItem('ih_sel', JSON.stringify({ ...savedSel, ...G.sel, ...((BR_NO_BOTS || CROSSROADS_LINK || GARAGE_LINK || TEAM_DOWN_ENTRY) ? { mode: savedMode } : {}) })); } catch (e) {} };
  // a retired saved character id stays in storage until something else writes;
  // persist the normalized Gold selection once, keeping unrelated saved fields
  if (savedSel.op && savedSel.op !== G.sel.op) saveSel();
  let lastWep = G.sel.wep, lastPet = G.sel.pet, lastPack = G.sel.pack;
  const lobbyActions = {
    brNoBots: BR_NO_BOTS,
    routeMode,
    get dances() { return A.danceClips.map(c => c.name); },
    ensureDances: async () => {
      if (isLoaded('dances')) return true;
      return await ensureKeys(['dances'], { title: 'DANCE PACK' });
    },
    onSkin: () => { saveSel(); playSound('select', 0.55); },
    onOp: () => {
      G.sel.op = resolveOperative(G.sel.op).id;
      saveSel(); playSound('select', 0.55);
      if (G.state === 'menu') menuScene();
    },
    onWep: async () => {
      if (!isLoaded(G.sel.wep)) {
        const ok = await ensureKeys([G.sel.wep], { title: (WEAPONS[G.sel.wep] ? WEAPONS[G.sel.wep].name : G.sel.wep.toUpperCase()) });
        if (!ok) { G.sel.wep = lastWep; ui.buildLobby(G.sel, lobbyActions); return; }
      }
      lastWep = G.sel.wep; saveSel(); if (G.state === 'menu') menuScene();
    },
    onPet: async () => {
      const pk = (G.sel.pet && G.sel.pet !== 'none') ? 'pet_' + G.sel.pet : null;
      if (pk && DEFS_PET_OK(pk) && !isLoaded(pk)) {
        const ok = await ensureKeys([pk], { title: G.sel.pet.toUpperCase() + ' · PET' });
        if (!ok) { G.sel.pet = lastPet; ui.buildLobby(G.sel, lobbyActions); return; }
      }
      lastPet = G.sel.pet; saveSel(); if (G.state === 'menu') menuScene();
    },
    onPack: async () => {
      if (!isLoaded('backpack')) {
        const ok = await ensureKeys(['backpack'], { title: 'BACKPACK' });
        if (!ok) { G.sel.pack = lastPack; ui.buildLobby(G.sel, lobbyActions); return; }
      }
      lastPack = G.sel.pack; saveSel(); if (G.state === 'menu') menuScene();
    },
    onMode: () => {
      saveSel(); ui.buildLobby(G.sel, lobbyActions);
      // Picking a mode tells him right away what it costs to download (Fares, Dec 14).
      const m = curMode();
      if (m.playable && !m.br && !TESTMODE) {
        void ensureWithPrompt(m.name+' · '+m.map,matchList(G.sel,m.mapKey||'frostline')).catch(e=>console.warn('[play] map preview failed',e));
      }
    },
    onDance: async (name) => {
      if (!isLoaded('dances')) {
        const ok = await ensureKeys(['dances'], { title: 'DANCE PACK' });
        if (!ok) return;
        ui.buildLobby(G.sel, lobbyActions);
        if (G.state === 'menu') menuScene();
      }
      if (lobby.char) playAnim(lobby.char, name);
    },
    onPlay: async () => {
      if(playAttempt||G.state!=='menu')return;
      const attempt={controller:new AbortController()};playAttempt=attempt;
      const {signal}=attempt.controller;
      audioUnlock();
      // phone browsers need a real fullscreen request from a user gesture
      if (IS_TOUCH) { try { const de = document.documentElement; if (!document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().catch(() => {}); } catch (e) {} }
      const mode = curMode(), mk = mode.mapKey || 'frostline', keys=matchList(G.sel,mk);
      const back=()=>{if(playAttempt===attempt)returnToPlay();};
      ui.showSplash('PREPARING '+mode.name,mode.card,back);
      ui.showMenu(false);G.state='loading';
      try {
        if(mode.br&&!TESTMODE){await enterBRQueue(mk,keys,attempt);return;}
        const ok=await ensureKeys(keys,{signal,onProgress:(f,k)=>{if(playAttempt===attempt)ui.showLoading(f,mode.name+' · '+k.replace(/^snd_/,'').replace(/_/g,' '));}});
        if(playAttempt!==attempt)return;
        if(!ok){returnToPlay('COULD NOT OPEN MAP. TAP PLAY TO RETRY.');return;}
        ui.showLoading(1,'DEPLOYING');ensureWorld(mk);startMatch();
      } catch (e) {
        if(playAttempt===attempt){console.warn('[play] startup failed',e);returnToPlay('COULD NOT START. TAP PLAY TO RETRY.');}
      } finally { if(playAttempt===attempt)playAttempt=null; }
    },
    onSetting: (k, v) => {
      if (k === 'sens') G.sens = v;
      if (k === 'adssens') G.adsSens = v;
      if (k === 'assist') { G.assist = v !== 'off' && v !== false; G.assistWin = v === 'wide' ? 'wide' : 'near'; }
      if (k === 'scopepull') G.scopePull = !!v;
      if (k === 'inverty') G.invertY = !!v;
      if (k === 'fov') G.fov = Math.max(65, Math.min(100, v));
      if (k === 'sfxvol') { G.sfxVol = v; setSfxVolume(v); }
      if (k === 'showfps') { G.showFps = !!v; const f = document.getElementById('fps'); if (f) f.style.display = G.showFps ? 'block' : 'none'; }
      if (k === 'quality') { G.quality = v === 'low' ? 'low' : 'high'; applyRenderScale(G.state !== 'menu'); }
      if (k === 'music') { G.musicOn = v; if (!v) musicStop(); else if (G.state === 'menu') musicStart(); }
      saveSettings();
    },
    getSettings: () => G,
  };
  ui.buildLobby(G.sel, lobbyActions);
  menuScene();
  // not once: every tap retries the unlock, so music that was still downloading
  // during the first tap starts as soon as its decode lands
  const firstGesture = () => { audioUnlock(); if (G.musicOn && G.state === 'menu') musicStart(); };
  addEventListener('pointerdown', firstGesture);
  addEventListener('touchstart', firstGesture);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) audioUnlock(); });
  // lobby UI click blips (menu only, not in-match)
  document.addEventListener('click', (e) => {
    if (G.state !== 'menu') return;
    if (e.target.closest && e.target.closest('#menu button, #sheet button, #sheet .pick')) playSound('click', 0.5);
  });

  initInput(canvas, { canLock: () => G.state === 'live' || G.state === 'countdown' || G.state === 'brQueue' || G.state === 'brDrop' });
  document.getElementById('bandageDemo').onclick = () => {
    const p=G.player;
    if(!ANIMATION_LINK||curMode().id!=='test'||world.mapId!=='garage'||G.state!=='live'||G.paused||!p?.alive||p.downed||G.items.healing>0)return;
    p.hp=RULES.hp-G.items.kitHeal;G.items.kits=Math.max(1,G.items.kits);
    ui.toast('Crouch or lie down, then use the medkit.',2000);
  };
  document.getElementById('knockDemo').onclick=runDownRehearsal;
  document.getElementById('btnResume').onclick = () => togglePause(false);
const bc = document.getElementById('btnCtls');
if (IS_TOUCH) bc.onclick = () => openCtlEditor(); else bc.style.display = 'none';
  document.getElementById('btnFriendWeather').onclick=(e)=>{
    if(world.mapId!=='friend'||!world.friendWeather)return;
    const next=friendWeatherChoices[(friendWeatherChoices.indexOf(world.friendWeather.current)+1)%friendWeatherChoices.length];
    world.friendWeather.set(next);
    e.currentTarget.textContent='WEATHER: '+next.toUpperCase();
    try{localStorage.setItem('ih_friend_weather',next);}catch{}
  };
  document.getElementById('btnQuit').onclick = () => { togglePause(false); backToMenu(); };
  document.getElementById('btnPauseSettings').onclick = () => ui.openSettings(lobbyActions);
  G.settingsHook = () => ui.openSettings(lobbyActions);
  if (G.musicOn) { /* starts after first gesture */ }
  if (!URLQ.has('test') || URLQ.has('hq')) requestAnimationFrame(loop);
  }
})();

// ---------- frame loop ----------
const clock = new THREE.Clock();
const lookSensBase = 0.0023;

function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta();
  frame(Math.min(raw, 0.05), true, raw);
}

let fpsAcc = 0, fpsT = 0;
const fpsEl = () => document.getElementById('fps');
function frame(dt, doRender, rawDt) {
  // the counter uses real elapsed time, not the 50 ms sim cap, so a slow
  // frame rate reads as the true FPS instead of a floored 20
  fpsAcc++; fpsT += (rawDt ?? dt);
  if (fpsT >= 0.5) { const f = fpsEl(); if (f) { f.textContent = Math.round(fpsAcc / fpsT) + ' FPS · ' + Math.round(1000 * fpsT / fpsAcc) + ' ms'; f.style.display = G.showFps ? 'block' : 'none'; } fpsAcc = 0; fpsT = 0; }
  const p = G.player;
  if(ANIMATION_LINK){
    const demo=document.getElementById('bandageDemo');
    const visible=G.state==='live'&&curMode().id==='test'&&world.mapId==='garage'&&!G.paused&&p?.alive&&!p.downed&&!(G.items.healing>0);
    if(demo.hidden===!!visible)demo.hidden=!visible;
  }
  if (p) syncZoomButton(p);
  if (brDiag && (G.state!=='live'||G.paused||world.mapId!=='br2')) brDiag.hide();
  if(G.state==='brQueue'){stepBRQueue(dt,rawDt,doRender);return;}
  if(G.state==='brDrop'){stepBRDrop(dt,doRender,rawDt);return;}
  if(G.state==='loading')return;

  if (G.state === 'menu') {
    if (doRender) lobbyFrame(dt);
    return;
  }

  // paused: freeze the sim, keep the last frame on screen
  // Clear before any early return, including pause and BR staging.
  if (G.state !== 'live' || !p?.alive || p.downed || G.paused || drivenCar || curMode().hangout) clearScope();
  // FOV recovery: the damp below lives in the alive branch, so dead/downed/paused frames
  // still relax the view back to the hip field (a scoped knockdown held 12 deg otherwise)
  if (G.player && (!G.player.alive || G.player.downed || G.paused || !input.ads) && Math.abs(camera.fov - G.fov) > 0.01) {
    camera.fov = THREE.MathUtils.damp(camera.fov, G.fov, 14, dt); camera.updateProjectionMatrix();
  }
  if (G.paused) return;

  pollKeys();
  // A short touch can start and end between frames. Consume its edge once,
  // independently of whether the player is still holding the button.
  let fireTap=input.firePressed&&!input.pausePressed&&!input.settingsPressed;
  input.firePressed=false;

  // ---- countdown ----
  if (G.state === 'countdown') {
    G.countT -= dt;
    const sq = G.squad && (curMode().arenaSet || world.cfg.arenaSet) ? G.squad : null;
    if (sq) {
      confineToCages();
      ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), Math.ceil(G.countT) + 's · $' + sq.cash, 300);
    } else { const bn = Math.ceil(G.countT); if (bn !== G._bannerN) { G._bannerN = bn; ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), 'Starting in ' + bn, 300); } } // redraw only on change (review F3)
    if (G.countT <= 0) {
      G.state = 'live';
      clearCages();
      if (!curMode().hangout) zoneStart(curMode().br ? RULES.zoneBR : (sq ? RULES.zoneSquad : RULES.zone));
      ui.banner('FIGHT', '', 900);
      if (sq) { G._shopHideAt = performance.now() + 3000; setTimeout(() => { G._shopGrace = false; ui.shopButton(false); }, 3000); } // shop icon hides 3s after the cage opens
    }
  }
  if (G.state === 'roundEnd') {
    G.countT -= dt;
    if (G.countT <= 0) {
      const sq = G.squad, nx = sq && sq.nextArena;
      if (nx && (curMode().arenaSet || world.cfg.arenaSet)) {
        sq.nextArena = null;
        G.state = 'loading';
        (async () => {
          try {
            const label=(SQUAD_ARENAS[nx]||{}).label||({outpost:'OUTPOST',frostline:'FROSTLINE ARENA',garage:'GARAGE'})[nx];
            const loaded=await ensureKeys(matchList(G.sel,nx),{title:label});
            if(G.squad!==sq||G.state!=='loading')return;
            if(loaded){ensureWorld(nx);rememberFollowingArena(curMode().id,nx);}
            else ui.toast('NEXT ARENA COULD NOT LOAD. STAYING HERE.');
            startRound();
          } catch(e) {
            if(G.squad!==sq||G.state!=='loading')return;
            console.warn('[rotation] next arena failed',e);
            returnToPlay('COULD NOT OPEN NEXT ARENA. TAP PLAY TO RETRY.');
          }
        })();
      } else startRound();
    }
  }

  if(STOCK_MOTION){const demo=document.getElementById('knockDemo');const show=canRehearseDown(p);if(demo.hidden===!!show)demo.hidden=!show;updateRehearsal(dt);}
  if (G.state === 'live') updateDowned(dt);

  // ---- player ----
  const alive = p && p.alive;
  if (p && (G.state === 'live' || G.state === 'countdown')) {
    if (alive && p.downed) {
      if(ANIMATION_LINK&&p._garageLowHeal){p._garageLowHeal=false;G.items.healing=0;resetLowHeal(p.char);}
      // Separate Garage-only trial. Preserve the camera and collider, and never send
      // downed inputs into the normal shooting, medkit, jump or equipment paths.
      p._windowCross=null;
      const [dx, dy] = consumeLook(lookSensBase * G.sens);
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy * (G.invertY ? -1 : 1), -1.45, 1.45);
      const st = p._stockDown, crawl = stockDownEligible(p) && st?.phase==='hold';
      if (st) {
        p.mover.jumpBuf=0;
        input.fire=input.firePressed=input.ads=input.autoRun=input.jumpHeld=input.jumpPressed=false;
        input.reloadPressed=input.wallPressed=input.swapPressed=input.flyPressed=input.wallSelectPressed=input.wallCancelPressed=input.placeWallPressed=false;
        input.packPressed=input.medkitPressed=input.nadePressed=input.nadeCyclePressed=input.nadeHeld=input.vehiclePressed=false;
        input.weaponSlot=null;
        if(teamDownTrial(p)){input.prone=input.crouch=false;}
      }
      let x=0,z=0;
      if(crawl && p.beingRevived<=0 && p.mover.grounded && Math.hypot(input.move.x,input.move.y)>.12){
        const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
        x=input.move.x*cs-input.move.y*sn;z=-input.move.x*sn-input.move.y*cs;
        const probeX=p.pos.x+x*.32,probeZ=p.pos.z+z*.32;
        const floor=groundAt(probeX,probeZ,p.pos.y+.33,.65);
        if(floor===null||Math.abs(floor-p.pos.y)>.035||Math.abs(probeX)>=4.75||Math.abs(probeZ)>=2.75){x=0;z=0;}
        else{
          const target=Math.atan2(-x,-z),from=st.yaw??p.yaw;
          const delta=Math.atan2(Math.sin(target-from),Math.cos(target-from));
          st.yaw=from+THREE.MathUtils.clamp(delta,-dt*7,dt*7);
          if(Math.abs(delta)>.7){x=0;z=0;}
        }
      }
      const oldX=p.pos.x,oldZ=p.pos.z;
      if(st&&p.beingRevived>0){p.mover.vel.x=0;p.mover.vel.z=0;}
      p.mover.update(dt,x,z,false,true,false,crawl?.72/MOVE.crouch:1);
      p.pos.copy(p.mover.pos);
      if(st)st.travel=Math.hypot(p.pos.x-oldX,p.pos.z-oldZ);
      if(p.char){
        restoreCrouchLook(p.char);restoreProne(p.char);restoreProneContact(p.char);resetLowHeal(p.char);
        p.char.group.position.copy(p.pos);p.char.group.rotation.set(0,(st?.yaw??p.yaw)+Math.PI,0);
        restoreStockMotion(p.char);p.char.mixer.update(dt);
        if(st){stockDownPose(p,dt,groundAt);for(const item of p.char.inner.getObjectByName('RightHand')?.children||[])if(item.userData.handWeapon)item.visible=false;}
      }
      camera.rotation.set(0, 0, 0);
      camera.rotateY(p.yaw);
      camera.rotateX(p.pitch);
      const eye = new THREE.Vector3(p.pos.x, p.pos.y + 0.45, p.pos.z);
      const off = new THREE.Vector3(0.4, 0.85, 1.6).applyQuaternion(camera.quaternion);
      const desired = eye.clone().add(off);
      const dir = desired.clone().sub(eye); const len = dir.length(); dir.normalize();
      const hit = rayHit(eye, dir, len + 0.3);
      if (hit) desired.copy(eye).addScaledVector(dir, Math.max(0.35, hit.distance - 0.3));
      camera.position.copy(desired);
    } else if (alive) {
      if (p.weapon.def.zoom <= 1) clearScope();
      // look
      const [dx, dy] = consumeLook(lookSensBase * G.sens * (input.ads ? G.adsSens / Math.max(1, p.weapon.def.zoom || 1) : 1)); // pixel-matched ADS (review F2)
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy * (G.invertY ? -1 : 1), -1.45, 1.45);
      const _magA = new THREE.Vector3(), _magB = new THREE.Vector3();
      // Scope magnet (the scopePull setting): while aiming on touch, drift the view
      // toward the nearest visible enemy inside a small cone.
      if (IS_TOUCH && input.ads && G.scopePull && G.state === 'live' && !p.weapon.melee && !sniperAim(p)) {
        let bestA = 0.07, bestT = null;
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        for (const f of G.fighters) {
          if (!f.alive || f.team === p.team) continue;
          const vx = f.pos.x - p.pos.x, vz = f.pos.z - p.pos.z;
          const d = Math.hypot(vx, vz) || 1;
          const ang = Math.acos(THREE.MathUtils.clamp((fx * vx + fz * vz) / d, -1, 1));
          if (ang < bestA) { _magA.set(p.pos.x, p.pos.y + p.height * .8, p.pos.z); _magB.set(f.pos.x, f.pos.y + f.height * .6, f.pos.z); if (losClear(_magA, _magB)) { bestA = ang; bestT = f; } }
        }
        if (bestT) {
          const wantYaw = Math.atan2(-(bestT.pos.x - p.pos.x), -(bestT.pos.z - p.pos.z));
          let dyaw = wantYaw - p.yaw;
          while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
          p.yaw += THREE.MathUtils.clamp(dyaw, -1.2 * dt, 1.2 * dt);
          const wantPitch = Math.atan2((bestT.pos.y + bestT.height * .6) - (p.pos.y + p.height * .8), Math.hypot(bestT.pos.x - p.pos.x, bestT.pos.z - p.pos.z));
          p.pitch = THREE.MathUtils.clamp(p.pitch + THREE.MathUtils.clamp(wantPitch - p.pitch, -0.9 * dt, 0.9 * dt), -1.45, 1.45);
        }
      }
      p.recoilP = Math.max(0, p.recoilP - dt * 0.35);

      if (!p._windowCross) manageBRCars(p);
      // move (camera-relative)
      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
      if(p._stockDown?.phase==='rise'&&teamDownTrial(p)&&(Math.hypot(input.move.x,input.move.y)>.12||input.fire||fireTap||input.jumpPressed||input.prone||input.crouch))p._stockDown=null;
      const recoveringDown = p._stockDown?.phase === 'rise';
      if(recoveringDown){
        p.mover.vel.x=0;p.mover.vel.z=0;
        input.fire=input.firePressed=input.jumpPressed=input.autoRun=false;
      }
      const forward = recoveringDown ? 0 : input.autoRun ? 1 : input.move.y;
      const strafe = recoveringDown ? 0 : input.move.x;
      const wx = strafe * cos - forward * sin;
      const wz = -strafe * sin - forward * cos;
      const speedMul = input.ads ? MOVE.adsMul : 1;
      const canSprintArmed = p.weapon.id === 'fists' || p.weapon.id === 'axe';
      const sprinting = (input.sprint || input.autoRun) && canSprintArmed && !input.ads && !input.fire && !fireTap && (p._firingT || 0) <= 0;
      input.flyPressed = false; // fly button removed on Fares's request
      const beforeX = p.mover.pos.x, beforeZ = p.mover.pos.z;
      if(drivenCar){
        stepCar(drivenCar,dt,input.move.x,input.move.y);
        p.yaw=drivenCar.yaw;p.mover.pos.copy(drivenCar.mesh.position);p.mover.grounded=true;
      } else if (flyOn && world.mapId === 'lagoon') {
        // Lagoon explore fly mode: camera-relative free flight, terrain-clamped below
        const spd = (input.sprint || input.autoRun) ? 45 : 20;
        const f = input.autoRun ? 1 : input.move.y;
        const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
        const fx = -sin, fz = -cos;
        let mx = fx * f * cp + input.move.x * cos, my = f * sp + (input.jumpHeld ? 1 : 0) - (input.crouch ? 1 : 0), mz = fz * f * cp - input.move.x * sin;
        const ml = Math.hypot(mx, my, mz);
        if (ml > 1e-4) { const k = spd * dt / Math.max(1, ml); p.pos.x += mx * k; p.pos.y += my * k; p.pos.z += mz * k; }
        const gFly = groundAt(p.pos.x, p.pos.z, p.pos.y + 2, 600);
        p.pos.y = Math.min(320, Math.max((gFly === null ? 0 : gFly) + 0.4, p.pos.y));
        p.mover.pos.copy(p.pos); p.mover.vel.set(0, 0, 0); p.mover.grounded = false;
      } else {
        p.mover.prone = input.prone && p.alive && !p.downed;
        if (p.mover.prone && !p._wasProne && p.mover.grounded) { playAnim(p.char, 'crouch_to_prone', 0.12, true); p._proneEnter = 0.7; }
        p._wasProne = p.mover.prone;
        const windowPose=p.char?.actions.mx_window_down;
        if (!p._windowCross && windowPose && G.state==='live' && curMode().br && input.jumpPressed && p.mover.grounded && !p.mover.prone) {
          p._windowCross=findWindowCrossing(world.brWindows,p.mover.pos,wx,wz,groundAt,rayHit);
          if(p._windowCross) p._minVy=0;
        }
        if(p._windowCross) {
          if(!stepWindowCrossing(p._windowCross,p.mover,dt,rayHit))p._windowCross=null;
        } else p.mover.update(dt, wx, wz, sprinting && !p.mover.prone, input.crouch, input.jumpPressed, speedMul);

      }
      if (p.mover.grounded && G.state==='live' && !curMode().hangout && !drivenCar) {
        p.stepDistance = (p.stepDistance || 0) + Math.hypot(p.mover.pos.x - beforeX, p.mover.pos.z - beforeZ);
        const stride = input.crouch ? 1.35 : sprinting ? 1.65 : 1.55;
        if (p.stepDistance >= stride) { p.stepDistance %= stride; playSound(world.mapId==='verdant'||world.mapId==='br2'?'step':'step_hard', input.crouch ? .33 : .55, p._stepPitch ? .95 : 1.06); p._stepPitch = !p._stepPitch; }
      } else p.stepDistance = 0;
      p.pos.copy(p.mover.pos);
      p.height = p.mover.heightNow();
      p.weapon.update(dt);
      p.wallCd -= dt;

      // actions
      if (input.reloadPressed) p.weapon.startReload();
      if (input.weaponSlot) {
        if (input.weaponSlot === p.activeSlot) p.weapon.startReload();
        else equipSlot(p, input.weaponSlot);
        input.weaponSlot = null;
      }
      if (input.swapPressed) swapWeapons(p);
      if (input.ads && p.weapon.def.zoom <= 1) clearScope();
      const wallReady = p.wallCd <= 0 && !drivenCar && !curMode().hangout && (!p.ammoPool || G.items.walls > 0);
      if (input.wallSelectPressed && wallReady) { p.wallMode = !p.wallMode; input.fire = fireTap = false; }
      if (input.wallCancelPressed || input.swapPressed || input.reloadPressed || !wallReady) p.wallMode = false;
      const validWall = p.wallMode && previewWall(p.pos, p.yaw + Math.PI);
      if (validWall && input.placeWallPressed && deployWall(p.pos, p.yaw + Math.PI)) {
        if (p.ammoPool) G.items.walls--;
        p.wallCd = RULES.wallCooldown;
        p.wallMode = false;
        playSound('buy', 0.4);
      }
      if (!p.wallMode) clearWallPreview();
      if (IS_TOUCH) ui.touchModes(input.autoRun, p.wallMode, validWall);
      input.wallSelectPressed = input.wallCancelPressed = input.placeWallPressed = false;
      if (input.wallPressed && wallReady && p.wallCd <= 0 && deployWall(p.pos, p.yaw + Math.PI)) {
        if (p.ammoPool) G.items.walls--;
        p.wallCd = RULES.wallCooldown;
        playSound('buy', 0.4);
      }
      if (input.nadeCyclePressed && !curMode().hangout) ui.toast(NADE_INFO[cycleNade(G)].name + ' SELECTED', 900);
      const nadeAiming = input.nadeHeld && G.state === 'live' && !curMode().hangout && p.alive && G.items && G.items.nades[G.items.sel] > 0;
      if (nadeAiming || (nadeAim && nadeAim.shown)) {
        const eye = p.pos.clone(); eye.y += p.height * 0.9;
        camera.getWorldDirection(nadeDir);
        updateNadeAim(nadeAiming, eye, nadeDir, itemCtx.groundAt);
      }
      if (input.nadeHeld && (G.state !== 'live' || !p.alive)) input.nadeHeld = false;
      if (input.nadePressed && G.state === 'live' && !drivenCar && !curMode().hangout && p.alive) {
        const eye = p.pos.clone(); eye.y += p.height * 0.9;
        camera.getWorldDirection(nadeDir);
        if (throwNade(G, world, eye, nadeDir)) {
          playSound('click', 0.4);
          p._throwT = 0.75;
          if (p.char) { p.char.actions.toss_grenade?.reset(); if (p.char.current === 'toss_grenade') p.char.current = null; }
        }
        else ui.toast('OUT OF ' + NADE_INFO[G.items.sel].name, 900);
      }
      if (input.medkitPressed && G.state === 'live' && !drivenCar && !curMode().hangout && p.alive) {
        if (p.hp >= RULES.hp) ui.toast('HEALTH FULL', 900);
        else if (useMedkit(G) === 'ok') {
          const lowHeal=ANIMATION_LINK&&curMode().id==='test'&&world.mapId==='garage'&&G.sel.op===DEFAULT_OP&&(p.mover.prone||p.mover.crouched);
          const a=lowHeal?null:p.char?.prepareHeal();
          p._garageLowHeal=lowHeal;
          if(lowHeal){p.char?.actions.self_bandage?.stop();p._healEnding=false;}
          if(a){p._healEnding=false;a.reset().setLoop(THREE.LoopOnce,1).setEffectiveWeight(1);a.fadeIn(0.15).play();
            for(const act of Object.values(p.char.actions))if(act!==a&&act!==p.char.actions.combat_hurt)act.stop();
            p.char.current=null;
          }
          ui.toast('HEALING...',1000);
        }
        else ui.toast('NO MEDKITS', 900);
      }
      if (input.packPressed) togglePack();
      input.medkitPressed = input.nadePressed = input.nadeCyclePressed = input.packPressed = false;
      if (G.state === 'live' && !curMode().hangout && !drivenCar) {
        const def = p.weapon.def;
        const fireWanted=input.fire||fireTap;
        const semiOk = fireTap || !p._fireHeld || p.weapon.burstLeft > 0; // a started burst always completes (review F14)
        if (!p.wallMode && fireWanted && p.weapon.canFire() && (def.mode === 'auto' || semiOk)) {
          if (def.mode === 'burst' && p.weapon.burstLeft === 0) p.weapon.startBurst();
          playerShoot();
        }
        if (!p.wallMode && fireWanted && p.weapon.def.mag > 0 && p.weapon.ammo === 0 && p.weapon.reloading <= 0) p.weapon.startReload();
      }
      p._fireHeld = input.fire;
      // edge-triggered inputs are consumed each frame (latching these kept the
      // player jumping forever after one tap)
      input.jumpPressed = input.reloadPressed = input.wallPressed = input.swapPressed = input.flyPressed = false;
      if (input.pausePressed) { input.pausePressed = false; togglePause(true); }
      if (input.settingsPressed) { input.settingsPressed = false; togglePause(true); if (G.settingsHook) G.settingsHook(); }

      // Storm damage never takes the player's movement pose.
      const outsideStorm = G.state === 'live' && world.zone.active && !inZone(p.pos);
      ui.zoneTint(outsideStorm);
      G.zoneTick -= dt;
      if (G.zoneTick <= 0) {
        G.zoneTick = 0.5;
        if (outsideStorm && world.zone.dps > 0) damageFighter(p, world.zone.dps * 0.5, { name: 'THE STORM', team: 'red' }, false, 'storm');
      }

      // re-apply the control layout once the touch layer is actually visible
      if (!G._layoutApplied) { G._layoutApplied = true; applyStoredLayout(); }

      const peek = garagePeek(p);
      // third-person body follows the mover
      if (p.char) {
        p.char.group.position.copy(p.pos);
        const lean=p._windowCross ? windowLean(p._windowCross) : 0;
        // Tilt the avatar through the frame without shifting the physics body.
        // The FBX's root travel is intentionally excluded from the Gold clip.
        if(lean) p.char.group.position.y += .27*lean;
        p.char.group.rotation.set(1.22*lean,(p._windowCross?.yaw ?? p.yaw)+Math.PI,0,'YXZ');
        const hSpeed = Math.hypot(p.mover.vel.x, p.mover.vel.z);
        const un = curMode().hangout || (p.weapon && p.weapon.id === 'fists');
        const pistol = p.weapon && p.weapon.def.cls === 'Pistol';
        if (p._firingT > 0) p._firingT -= dt;
        if (p._meleeT > 0) p._meleeT -= dt;
        if (p._throwT > 0) p._throwT -= dt;
        if (p._turnT > 0) p._turnT -= dt;
        // stationary yaw swings trigger the recovered turn-in-place clips
        if (p.mover.grounded && hSpeed <= 1) {
          if (p._lastYaw === undefined) p._lastYaw = p.yaw;
          let d = p.yaw - p._lastYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          p._lastYaw = p.yaw;
          p._turnAcc = (p._turnAcc || 0) + d;
          if (Math.abs(p._turnAcc) > 0.7 && (p._turnT || 0) <= 0) { p._turnT = 0.5; p._turnDir = Math.sign(p._turnAcc); p._turnAcc = 0; }
          if (Math.abs(p._turnAcc) > 1.6) p._turnAcc = 0;
        } else { p._turnAcc = 0; p._lastYaw = p.yaw; }
        if (p._landT > 0) p._landT -= dt;
        if (!p.mover.grounded) p._minVy = Math.min(p._minVy || 0, p.mover.vel.y);
        else { if ((p._minVy || 0) < -10) { p._landT = 0.5; playAnim(p.char, 'hard_landing', 0.08, true); } p._minVy = 0; }
        // Never apply this review gait in BR, on ramps, or outside the solo Garage.
        const strideEligible=ANIMATION_LINK&&world.mapId==='garage'&&curMode().id==='test'&&G.sel.op===DEFAULT_OP&&p.weapon.id==='fists'&&p.mover.grounded&&p.mover.crouched&&!p.mover.prone&&!input.ads&&!p._windowCross&&!drivenCar&&G.items.healing<=0&&!(p._throwT>0)&&!(p._meleeT>0)&&Math.abs(p.pos.y)<.035&&p.pos.x>-4.95&&p.pos.x<4.95&&Math.abs(p.pos.z)<2.90;
        let an = null;
        if(drivenCar) {p.char.group.position.y+=.55;an='sit_car';}
        else if (!p.alive) { /* death anim handled in damageFighter */ }
        else if (p._windowCross) an = 'mx_window_down';
        else if (p._landT > 0) { /* hard_landing one-shot already playing */ }
        else if (p._reviving) an = 'revive';
        else if (p._throwT > 0) playAnim(p.char, 'toss_grenade', .10, true);
        else if (p.weapon.melee && p._meleeT > 0) playAnim(p.char, p._meleeClip || 'melee_attack', .10, true);
        else if (!un && p.weapon.melee && p.mover.grounded && hSpeed <= 1 && !p.mover.crouched) an = 'melee_idle';
        else if (!p.mover.grounded) an = (p.mover.vel.y < -8 && !un) ? 'freefall' : (un ? 'jump_unarmed' : (pistol ? 'pistol_jump' : 'rifle_jump'));
        else if (!un && p.weapon.reloading > 0 && hSpeed <= 1) an = 'reloading';
        else if (p._proneEnter > 0) { p._proneEnter -= dt; }
        else if (p.mover.prone) an = hSpeed > 1 ? 'prone_crawl' : 'prone_idle';
        else if (p.mover.crouched) {
          const stop=strideEligible&&Math.hypot(input.move.x,input.move.y)<.12;
          an=hSpeed>1&&!stop?(strideEligible&&Math.abs(input.move.x)>.20&&p.char.actions.review_crouch_stride?'review_crouch_stride':'crouch_walk'):(un?'crouch_idle_unarmed':'crouch_idle');
        }
        else if (hSpeed > 1) {
          if (un) an = unarmedGroundGait(p.char,input.move.x,input.move.y,sprinting);
          else if (p.weapon.id === 'axe' && sprinting) an = 'run_unarmed';
          else if (input.move.y < 0 && Math.abs(input.move.y) >= Math.abs(input.move.x)) an = sprinting ? 'run_backwards' : 'walking_backwards';
          else if (input.move.x !== 0 && Math.abs(input.move.x) > Math.abs(input.move.y)) an = input.move.x < 0 ? 'strafe_left' : 'strafe_right';
          else an = pistol ? 'pistol_walk' : 'walk_forward_rifle';
        }
        else if (!peek && !un && p._firingT > 0 && !pistol) an = 'firing_rifle';
        else if (p._turnT > 0) playAnim(p.char, p._turnDir > 0 ? 'turn_left' : 'turning_right_45_degrees', .12, true);
        else an = un ? idleClip() : 'rifle_aiming_idle';
        const lowHeal=p._garageLowHeal&&G.items.healing>0&&!p.downed;
        const lowPose=lowHeal&&(p.mover.prone||p.mover.crouched)&&p.mover.grounded&&!p._windowCross&&!(p._throwT>0)&&!(p._meleeT>0);
        if(lowPose)an=p.mover.prone?'prone_idle':'crouch_idle_unarmed';
        if(!lowHeal)p._garageLowHeal=false;
        const rifleDemo=ANIMATION_LINK&&curMode().id==='test'&&world.mapId==='garage'&&G.sel.op===DEFAULT_OP&&p.weapon.id==='ak47'&&p.mover.prone&&p.mover.grounded&&!lowPose&&!p._windowCross;
        const side=rifleDemo&&Math.abs(input.move.x)>.20&&Math.abs(input.move.x)>Math.abs(input.move.y)?Math.sign(input.move.x):0;
        const crawl=rifleDemo&&hSpeed>.25&&(an==='prone_crawl'||an==='prone_idle')&&(side||Math.abs(input.move.y)>.2)?(side||input.move.y>0?'garage_prone_forward':'garage_prone_back'):null;
        const heal=p.char.actions.self_bandage;
        if(heal&&(G.items.healing<=0||p.downed)&&heal.isRunning()&&!p._healEnding){p._healEnding=true;p.char.current=null;}
        const hand=p.char.inner.getObjectByName('RightHand');
        for(const o of hand?.children||[])if(o.userData.handWeapon)o.visible=!p._windowCross&&!(p._stockDown?.phase==='rise'&&p._stockDown.t<.54)&&!lowHeal&&!(G.items.healing>0&&heal&&heal.isRunning());
        const healingAnim=heal&&heal.isRunning()&&G.items.healing>0&&!p.downed;
        if(healingAnim){for(const act of Object.values(p.char.actions))if(act!==heal&&act!==p.char.actions.combat_hurt)act.stop();}
        else if (an) {
          if(heal&&heal.isRunning()&&heal.getEffectiveWeight()<=0.01)heal.stop();
          if(p._healEnding&&heal&&heal.isRunning()){
            const base=p.char.actions[an];
            if(base){base.reset();base.crossFadeFrom(heal,0.22,false);base.play();p.char.current=an;}
            p._healEnding=false;
          }
          if(curMode().br && !pistol && !p.weapon.melee && p.mover.grounded && hSpeed>1 && p._firingT>0 && A.clips[an+'__fire']) {
            const from=an;an+='__fire';playAnim(p.char,an,.10);
            if(p.char._lastFireGait!==an && p.char.actions[from])p.char.actions[an].time=p.char.actions[from].time;
            p.char._lastFireGait=an;
          } else {
            const previous=p.char._lastFireGait;
            if(previous===an+'__fire'&&p.char.actions[an]) {
              const phase=p.char.actions[previous].time;playAnim(p.char,an,.10);p.char.actions[an].time=phase;
            }else if (an==='mx_window_down') {
              playAnim(p.char,an,.09,true);
              const a=p.char.actions[an];
              if (a) a.timeScale=a.getClip().duration/.72;
            }else playAnim(p.char,crawl?'prone_idle':an);
            p.char._lastFireGait=null;
          }
          if (an === 'rifle_jump' || an === 'jump_unarmed' || an === 'pistol_jump') { const ja = p.char.actions[an]; if (ja) ja.timeScale = 2; }
        }
        const strideWalking=strideEligible&&an==='review_crouch_stride';
        if(strideEligible&&p.char.actions.review_crouch_stride)p.char.actions.review_crouch_stride.setEffectiveTimeScale(strideWalking?THREE.MathUtils.clamp(hSpeed*.755,.78,2.72):1);
        restoreCrouchLook(p.char);restoreProne(p.char);restoreProneContact(p.char);resetLowHeal(p.char);restoreStockMotion(p.char);
        p.char.mixer.update(dt);
        if(p._stockDown&&p._stockDown.phase==='rise'&&(hSpeed>1.1||input.fire||fireTap||!p.mover.grounded))p._stockDown=null;
        if(p._stockDown){
          const st=p._stockDown;
          if(st.phase==='rise'&&st.yaw!==undefined){const d=st.yaw-p.yaw;p.char.group.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*(1-THREE.MathUtils.smoothstep(st.t,0,.42));}
          stockDownPose(p,dt,groundAt);
        }
        else if(STOCK_MOTION)stockJumpPose(p,dt,stockMotionEligible(p)&&Math.abs(p.pos.x)<4.75&&Math.abs(p.pos.z)<2.75&&!p.mover.prone&&!p._windowCross&&!drivenCar&&!healingAnim&&!input.ads&&!(p._throwT>0)&&(un||pistol||p.weapon.id==='ak47'),groundAt);
        if(lowPose)poseLowHeal(p,G.items.kitTime-G.items.healing,G.items.kitTime,p.mover.prone);
        if(rifleDemo){
          const plane=groundLowPlane(p,p.yaw);
          inclineLowRig(p,plane);
          fitProneContact(p,crawl||(an==='prone_idle'?an:null),groundAt,dt,side,'rifle',plane);
          if(plane)settleLowPose(p,.14,plane,false);
        }
        if(strideEligible){
          const rig=A.gltf[DEFAULT_OP]?.scene;
          fitCrouchStride(p,input.move.x,input.move.y,dt,strideWalking);
          if(!strideWalking)protectCrouchLanes(p,input.move.x,dt,true,Math.hypot(input.move.x,input.move.y)<.12,rig);
          fitCrouchSoles(p,groundAt,input.move.x,true);
          fitRelaxedCrouchArms(p,input.move.x,dt);
          const lateralSpeed=p.mover.vel.x*cos-p.mover.vel.z*sin;
          const lateral=Math.abs(input.move.x)>.12&&lateralSpeed*input.move.x>0&&hSpeed>1&&strideWalking;
          const strength=THREE.MathUtils.clamp(lateralSpeed/Math.max(1,hSpeed),-1,1)*THREE.MathUtils.smoothstep(Math.abs(input.move.x),.12,.8);
          poseCrouchLook(p.char,lateral,strength*.55,cos,-sin,dt);
        }else if(p.char._crouchLook)p.char._crouchLook.angle=0;
        if (peek || p._peekBoomAim !== undefined) stepPeekPose(p, peek && !drivenCar && p.mover.grounded && !p.mover.prone &&
          !p.mover.crouched && !healingAnim && !(p._throwT > 0) && p.weapon.reloading <= 0 && !(p._landT > 0), input.ads, dt);
        if(p._windowCross)plantWindowHand(p.char,p._windowCross);
      }

      // Player-controlled assist, with mode-specific settings and an occlusion check.
      if (!curMode().br && IS_TOUCH && !drivenCar && p.alive && G.scopePull && input.ads && !sniperAim(p)) {
        camera.getWorldPosition(shotOrigin); camera.getWorldDirection(shotDir);
        let bestA = .15, bt = null, bd = 0;
        for (const f of G.fighters) {
          if (f.team === p.team || !f.alive) continue;
          const to = new THREE.Vector3(f.pos.x,f.pos.y+f.height*.55,f.pos.z).sub(shotOrigin), dist=to.length();
          if(dist>Math.min(camera.far,160))continue;
          to.normalize();const ang=to.angleTo(shotDir);
          if (ang < bestA) { bestA=ang;bt=to;bd=dist; }
        }
        if (bt && !rayHit(shotOrigin,bt,Math.max(0,bd-.6))) {
          const want = Math.atan2(-bt.x, -bt.z);
          let dy = want - p.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
          const flat = Math.hypot(bt.x, bt.z);
          const wantP = Math.atan2(bt.y, flat);
          const k = 1 - Math.exp(-7 * dt);
          p.yaw += dy * k;
          p.pitch += THREE.MathUtils.clamp(wantP - p.pitch, -0.6, 0.6) * k;
          window.__lastPull = { ang: bestA, pulled: true };
        } else window.__lastPull = { ang: Infinity, pulled: false };
      } else window.__lastPull = null;

      // Ease the optic to the eye along the same wall-clamped path as the shoulder camera.
      // Both views use one world render and the existing aiming direction.
      const hg = curMode().hangout;
      const scopeOn = !!input.ads && p.weapon.def.zoom > 1 && !hg && !drivenCar && G.state === 'live' && !G.paused;
      const optic = p._opticBlend = THREE.MathUtils.damp(p._opticBlend || 0, Number(scopeOn), 11, dt);
      const eyeH = p.height - MOVE.eyeOff;
      camera.rotation.set(0, 0, 0);
      camera.rotateY(p.yaw);
      camera.rotateX(p.pitch + p.recoilP);
      if (THIRD_PERSON) {
        const blend = peek ? stepPeekBoom(p, input.ads, dt) : Number(!!input.ads);
        if (!peek) p._peekBoomAim = p._peekWallRatio = undefined;
        const back = drivenCar ? 6.5 : THREE.MathUtils.lerp(1.85, 1.15, blend);
        const up = (drivenCar ? 3.3 : THREE.MathUtils.lerp(1.45, 1.25, blend)) - eyeH;
        const side = THREE.MathUtils.lerp(0.55, 0.38, blend);
        const eye = new THREE.Vector3(p.pos.x, p.pos.y + eyeH, p.pos.z);
        const off = new THREE.Vector3(side, up, back).multiplyScalar(1 - optic).applyQuaternion(camera.quaternion);
        const desired = eye.clone().add(off);
        const dir = desired.clone().sub(eye);
        const len = dir.length();
        if (len > 0.001) {
          dir.multiplyScalar(1 / len);
          const hit = rayHit(eye, dir, len + 0.3);
          if (peek) desired.copy(eye).addScaledVector(dir, clampPeekBoom(p, len, hit, dt));
          else if (hit) desired.copy(eye).addScaledVector(dir, Math.min(len, Math.max(0, hit.distance - 0.3)));
        }
        camera.position.copy(desired);
      } else {
        camera.position.set(p.pos.x, p.pos.y + eyeH, p.pos.z);
      }

      // fov / ads
      const targetFov = G.fov / (input.ads ? p.weapon.def.zoom : 1);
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
      const sniper = sniperAim(p);
      const canTrack=IS_TOUCH&&curMode().br&&G.assist&&!drivenCar&&!p.weapon.melee&&!sniper&&G.state==='live';
      let targetPoint=null;
      if(canTrack){
        G.brAimTarget=trackBody(G.brAimTarget,p,G.fighters,camera,rayHit,G.assistWin==='wide');
        if(G.brAimTarget){const v=bodyPoint(G.brAimTarget,new THREE.Vector3()).project(camera);targetPoint=[v.x,v.y];}
      } else G.brAimTarget=null;
      G.aimProbeT=(G.aimProbeT||0)-dt;
      if(G.aimProbeT<=0&&!targetPoint){
        G.aimProbeT=.085;
        camera.getWorldPosition(shotOrigin);camera.getWorldDirection(shotDir);
        G.onTarget=!hg&&!drivenCar&&G.fighters.some(f=>f.alive&&f.team!==p.team)&&!!hitscan(p,shotOrigin,shotDir,G.fighters,200)?.fighter;
      }
      ui.crosshair(p.weapon.def.spread*420*(input.ads?.4:1)+p.weapon.recoil*7,!drivenCar&&!hg&&!scopeOn,!!targetPoint||G.onTarget,targetPoint,sniper);
      showScope(scopeOn, sniper);
      if (scopeOn) scopeEl.classList.toggle('on-target', !!targetPoint || G.onTarget);

    } else {
      if(ANIMATION_LINK&&p._garageLowHeal){p._garageLowHeal=false;G.items.healing=0;resetLowHeal(p.char);}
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
    G._botTick = (G._botTick || 0) + 1;
    const verdant = world.mapId === 'verdant' || world.mapId === 'br2';
    const cullPose = world.cfg.arenaSet;
    let botPhase = 0;
    for (const b of G.bots) {
      botPhase++;
      if (G.state !== 'live') { if (b.f.char) b.advancePose(dt, {verdant,cullPose}); continue; }
      // Verdant spreads due target/LOS work across four phases. Movement and
      // weapons still advance every simulation frame, regardless of camera.
      const far = b.f.alive && !b.f.downed && b.f.pos.distanceToSquared(G.player.pos) > 80 * 80;
      const phase = (G._botTick + botPhase) % 4;
      // br2 distant-bot light path: beyond 250 m, with no target and outside
      // structure cells, bots run terrain-only physics every 4th frame. Full
      // fidelity resumes automatically inside 250 m, in towns, or on contact.
      const farLight = world.mapId === 'br2' && world.terrainGroundAt && b.f.alive && !b.f.downed && !b.target
        && b.f.pos.distanceToSquared(G.player.pos) > 250 * 250
        && !world.inStructureCell(b.f.pos.x, b.f.pos.z);
      b.mover.lightMode = farLight;
      if (farLight && phase !== 0) { if (b.f.char) b.advancePose(dt, { verdant }); continue; }
      if (!verdant && far && phase !== 0) continue;
      b.update(farLight ? dt * 4 : (!verdant && far ? dt * 4 : dt), G.fighters, {
        verdant: verdant ? { far, think: phase === 0 } : null,cullPose,
        sound: (name, volume, rate) => playBotSound(b.f, name, volume, rate),
        botShot: (botF, origin, dir) => {
          const hit = hitscan(botF, origin, dir, G.fighters);
          const end = hit ? hit.point : origin.clone().addScaledVector(dir, 120);
          G.effects.tracer(origin, end);
          if (hit && hit.fighter) {
            // in BR, bot-vs-bot damage is damped so fights breathe
            const damp = curMode().br && !hit.fighter.isPlayer ? 0.55 : 1;
            damageFighter(hit.fighter, damageAt(botF.weapon.id, hit.dist, hit.head) * damp, botF, hit.head);
          } else if (hit?.object) damageWall(hit.object, damageAt(botF.weapon.id, hit.dist, false));
        },
      });
    }
  }

  // Death continues even after the fighter leaves the AI loop or ends the round.
  for (const f of G.fighters) if (f.deathRemaining > 0 && f.char) {
    f.deathRemaining -= dt;
    if (f.char.group.visible || (world.mapId !== 'verdant' && world.mapId !== 'br2' && !world.cfg.arenaSet) || f.isPlayer) f.char.mixer.update(dt);
    else f.char.pendingPoseTime = (f.char.pendingPoseTime || 0) + dt;
    if (f.deathRemaining <= 0 && curMode().br) f.char.group.removeFromParent();
  }

  // Scope overlay safety (review F2): the per-frame toggle only runs while the player is alive,
  // so death, spectate, results and menu all force it off here (build-36 review).
  if (G._scopeOn && (G.state !== 'live' || !p?.alive || p.downed || G.paused)) clearScope();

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
          damageFighter(f, world.zone.dps * 0.5, { name: 'THE STORM', team: f.team === 'blue' ? 'red' : 'blue' }, false, 'storm');
        }
      }
    }
    if (G.roundT <= 0 && !curMode().br && !curMode().hangout && !(G.squad && (curMode().arenaSet || world.cfg.arenaSet))) {
      const bHp = G.fighters.filter(f => f.team === 'blue' && f.alive).reduce((s, f) => s + f.hp, 0);
      const rHp = G.fighters.filter(f => f.team === 'red' && f.alive).reduce((s, f) => s + f.hp, 0);
      endRound(bHp === rHp ? null : bHp > rHp ? 'blue' : 'red');
    }
  }
  updateWalls(dt);
  if (G.items && G.items.healing > 0 && p && p.alive && Math.hypot(p.mover.vel.x, p.mover.vel.z) > 0.6) {
    G.items.healing = 0; // Fares: moving cancels the medkit
    const ha = p.char?.actions.self_bandage; if (ha) ha.fadeOut(0.12);
    ui.toast('MEDKIT CANCELLED', 900);
  }
  if (G.items) updateItems(G, world, dt, itemCtx);
  if (G.drops) updateDrops(dt, performance.now() / 1000);
  if (crates.length && G.state === 'live') updateCrates(dt);
  if (G.player?.ammoPool) {
    G.lootTimer=(G.lootTimer||0)-dt;
    if(G.lootTimer<=0){G.lootTimer=.12;updateNearbyLoot();}
  }
  G.effects.update(dt);

  // ---- HUD ----
  if (p && G.state !== 'menu') {
    const hg = curMode().hangout;
    if (IS_TOUCH && !hg) { ui.touchSlots(p.slots, p.activeSlot, p.wallCd); ui.touchItems(G.items); }
    const heal=document.getElementById('healprogress');
    const healing=p.alive&&G.state==='live'&&(G.items?.healing||0)>0;
    heal.hidden=!healing;if(healing)heal.textContent=`HEALING · ${G.items.healing.toFixed(1)}s`;
    ui.hud(p.hp, RULES.hp, hg ? '' : (Number.isFinite(p.weapon.reserve) ? p.weapon.ammo + ' / ' + p.weapon.reserve : p.weapon.ammo), hg ? 0 : p.weapon.def.mag, hg ? '' : p.weapon.def.name, hg ? null : p.wallCd, G.score.blue, G.score.red, G.state === 'live' ? G.roundT : G.countT);
    ui.shopButton(!!G.squad && (curMode().arenaSet || world.cfg.arenaSet) && (G.state === 'countdown' || (G.state === 'live' && G._shopGrace !== false && performance.now() < (G._shopHideAt || 0))));
    G._hudTick = (G._hudTick || 0) - dt;
    if (G._hudTick <= 0) { G._hudTick = 0.2; ui.teamList(G.fighters); ui.minimap(world, G.player, G.fighters); }
  }

  if (doRender) renderMatch(rawDt ?? dt);
}

// Use the viewer position so spectating keeps the same audible ranges.
function playBotSound(fighter, name, volume, rate) {
  if (G.state !== 'live' || G.paused || !G.fighters.includes(fighter)) return;
  const step=name==='step'; const quiet = step || name === 'reload' || name === 'dryfire' || name === 'hurt';
  const near = step ? 4 : quiet ? 5 : 10, far = step ? 17 : quiet ? 24 : 90;
  const d2 = fighter.pos.distanceToSquared(camera.position);
  if (d2 >= far * far) return;
  const t = THREE.MathUtils.clamp((far - Math.sqrt(d2)) / (far - near), 0, 1);
  playSound(name, volume * t * t, rate);
}

const actorFrustum = new THREE.Frustum(), actorPV = new THREE.Matrix4();
const actorBounds = new THREE.Sphere(new THREE.Vector3(), 5);
let actorTick = 0;
function cullVerdantActors() {
  camera.updateMatrixWorld();
  actorFrustum.setFromProjectionMatrix(actorPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  actorTick++;
  // Cull visual pose work, not movement, combat, or capsule hitboxes. Visible
  // bots beyond 80 m sample their animation at a lower rate: pose time keeps
  // accumulating, so the motion stays continuous, just evaluated less often.
  let index = 0;
  for (const bot of G.bots) if (bot.f.char) {
    index++;
    actorBounds.center.copy(bot.f.pos);
    actorBounds.center.y += 1;
    const vis = actorFrustum.intersectsSphere(actorBounds);
    bot.f.char.group.visible = vis;
    if (!vis) continue;
    const d2 = bot.f.pos.distanceToSquared(camera.position);
    const interval = world.cfg.arenaSet?(d2>40*40?3:d2>20*20?2:1):(d2>250*250?6:d2>80*80?3:1);
    if ((actorTick + index) % interval === 0) bot.flushPose();
  }
}

// overhead name tags: white, red while knocked down (Fares, Dec 16)
const tagTextures = new Map();
function nameTexture(name, color) {
  const key = name + '|' + color;
  if (tagTextures.has(key)) return tagTextures.get(key);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 56;
  const g = cv.getContext('2d');
  g.font = '700 30px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 7;
  g.fillStyle = color; g.fillText(name.slice(0, 14), 128, 29);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  tagTextures.set(key, t);
  return t;
}
function updateNameTags() {
  if (!G.fighters) return;
  for (const f of G.fighters) {
    if (f.isPlayer) continue;
    if (!f._tag) {
      f._tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTexture(f.name || 'BOT', '#ffffff'), transparent: true, depthTest: false }));
      f._tag.scale.set(1.9, 0.42, 1);
      f._tagColor = '#ffffff';
      world.scene.add(f._tag);
    }
    const col = f.downed ? '#ff5252' : '#ffffff';
    if (f._tagColor !== col) { f._tag.material.map = nameTexture(f.name || 'BOT', col); f._tagColor = col; }
    f._tag.position.set(f.pos.x, f.pos.y + 2.15, f.pos.z);
    f._tag.visible = !!f.alive;
  }
}

function drawMatchScene(rawDt) {
  // The local avatar is hidden only from this draw, not from the rig or game state.
  const p = G.player, own = p?.char?.group;
  const hideOwn = own?.visible && G.state === 'live' && p.alive && !p.downed && (G._scopeOn || p._opticBlend > .55);
  if (hideOwn) own.visible = false;
  try {
    if(brDiag&&world.brDiagTargets&&G.state==='live')brDiag.render(world.brDiagTargets,world.scene,camera,rawDt);
    else renderer.render(world.scene,camera);
  } finally { if (hideOwn) own.visible = true; }
}
function renderMatch(rawDt) {
  if (world.waterMixer) world.waterMixer.update(1 / 60);
  if (world.cullBr2) world.cullBr2(camera.position,camera);
  cullFriendScenery(camera);
  if(world.mapId==='friend'&&world.friendWeather){
    world.friendWeather.frame(rawDt,camera,G.player?.pos,rayHit);
    friendRainAudio(G.paused?0:world.friendWeather.rainSound);
  } else friendRainAudio(0);
  cullVerdantScenery(camera);
  updateLocalColliderDebug(G.player?.pos);
  if (world.mapId === 'verdant' || world.mapId === 'br2' || world.cfg.arenaSet) cullVerdantActors();
  if (world.mapId === 'verdant') {
    flattenVerdantProp(viewModel);
    for (const root of world.scene.children) if (root !== camera && root !== world.collision) flattenVerdantProp(root);
  }
  updateNameTags();
  if(world.mapId==='br2'&&!URLQ.has('br2full')&&G.bots.length)br2WithHiddenActorsSkipped(G.bots,world.scene,drawMatchScene,rawDt);
  else drawMatchScene(rawDt);
}

// ---------- squad shop (buy phase) ----------
async function squadBuy(kind, id) {
  const sq = G.squad; if (!sq || G.state !== 'countdown') return 'closed';
  const p = G.player;
  if (kind === 'gun') {
    const def = WEAPONS[id]; if (!def) return 'no';
    const price = SQUAD_ECON.prices[id] ?? SQUAD_ECON.classPrices[def.cls] ?? 1000;
    const type = weaponSlotType(id);
    const slot = type === 'primary' ? 'primary' : type;
    if (sq.owned[slot === 'melee' ? 'melee' : slot] === id) return 'owned';
    if (sq.cash < price) return 'broke';
    await ensureKeys([id], { title: def.name });
    if (G.state !== 'countdown') return 'closed';
    sq.cash -= price;
    if (type === 'melee') sq.owned.melee = id;
    else if (type === 'sidearm') sq.owned.sidearm = id;
    else sq.owned.primary = id;
    const mk = wid => new Weapon(wid);
    if (type === 'melee') p.slots.melee = mk(id);
    else if (type === 'sidearm') p.slots.sidearm = mk(id);
    else p.slots.primary1 = mk(id);
    p.activeSlot = type === 'primary' ? 'primary1' : type;
    p.weapon = p.slots[p.activeSlot];
    reattachHandWeapon(p);
    setViewModel(id);
    playSound('buy', 0.55);
    return 'ok';
  }
  const caps = SQUAD_ECON.caps;
  if (kind === 'wall') {
    if (sq.wallsOwned >= caps.wall) return 'max';
    if (sq.cash < SQUAD_ECON.prices.wall) return 'broke';
    sq.cash -= SQUAD_ECON.prices.wall; sq.wallsOwned++; G.items.walls = sq.wallsOwned;
  } else if (kind === 'nade') {
    if (sq.nades >= caps.nade) return 'max';
    if (sq.cash < SQUAD_ECON.prices.nade) return 'broke';
    sq.cash -= SQUAD_ECON.prices.nade; sq.nades++; G.items.nades.frag = sq.nades;
  } else if (kind === 'kit') {
    if (sq.kits >= caps.kit) return 'max';
    if (sq.cash < SQUAD_ECON.prices.kit) return 'broke';
    sq.cash -= SQUAD_ECON.prices.kit; sq.kits++; G.items.kits = sq.kits;
  }
  playSound('buy', 0.55);
  return 'ok';
}
function openSquadShop() { ui.openSquadShop(G, WEAPONS, squadBuy); }
ui._openSquadShop = openSquadShop;

// ---------- test hooks (headless verification; harmless in production) ----------
const TEST = new URLSearchParams(location.search).has('test');
if (TEST) {
  window.__G = G;
  window.__qaKnock=(killer)=>damageFighter(G.player,1000,killer,false);
window.__renderer = renderer;
window.__damage = (i, amt) => { const f = G.fighters[i]; if (f) damageFighter(f, amt, G.player, false); };
  window.__LOBBY = lobby;
  window.__W = world;
  window.__CAM = camera;
  window.__THREE = THREE;
  window.__groundAt = groundAt;
  window.__camera = camera;
  window.__nadeAimVisible = () => !!(nadeAim && nadeAim.shown);
  window.__input = input;
  window.__start = () => startMatch();
  window.__SQUAD = () => G.squad;
  window.__BUY = squadBuy;
  window.__endRound = endRound;
  window.__play = async (modeId) => {
    G.sel.mode = modeId;
    const mk = curMode().mapKey;
    await ensureKeys(matchList(G.sel, mk), {});
    ensureWorld(mk);
    startMatch();
  };
  window.__slotTest = { spawnDrop, refreshPack };
  window.__playBotSound = playBotSound;
  window.__aimTargetTest=()=>G.brAimTarget;
  window.__entryTest={enterBRQueue,get queue(){return brQueue;},get drop(){return brDrop;}};
  window.__crates = crates;
  window.__lootTest = {deathLoot,addDeathLoot,updateNearbyLoot,carryUsed,carryFit,indoorLootPoints,takeNearby};
  window.__carTest={brCars,get driven(){return drivenCar;}};
  window.__spawnCrates = spawnCrates;
  window.__spawnClear = spawnClear;
  window.__update = (dt) => frame(dt, false);
  window.__bgRate = (r) => { if (lobby.bgVideo) lobby.bgVideo.playbackRate = r; };
  window.__render = (dt = 0.016) => {
    if (G.state === 'menu') { lobbyFrame(dt); }
    else renderMatch(dt);
  };
}
