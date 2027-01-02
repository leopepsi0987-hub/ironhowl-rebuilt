import { applyLivery, liftPlanePaint } from './livery.js';
import { LITE, liteConvert } from './br2-lite.js';
import { prepareApprovedSkin, approvedSkinPlan, approvedSkinFor, applyApprovedSkin, releaseApprovedSkin, APPROVED_SKINS } from './approved-weapon-skins.js';

import { restoreReloadBase, stepMovingRifleReload, clearReloadBridge } from './moving-rifle-reload.js';
import { hudArt, gunArt, ammoArt, nadeArt, swapHudState } from './hud-art.js';
import { stepPeekPose, stepPeekBoom, clampPeekBoom } from './garage-peek.js';
import { br2WithHiddenActorsSkipped } from './br2-hidden-visuals.js';
import { friendWeatherChoices } from './friend-weather.js';
import { MUSE_DANCES } from './muse-dances.js';
import { BAY_DANCE_ICONS } from "./bay-dance-icons.js";
// Ironhowl Rebuilt — main game orchestration.
import * as THREE from 'three';
import { buildParkedVisual, showParkedVisual, disposeParkedVisual } from './br-parked-visuals.js';
import { gameMotion, confirmBRPlan, BAY_DANCE_IDS, loadAll, loadLobby, forceLoaded, glideWind, ensureKeys, ensureWithPrompt, ensureQuiet, dlDone, isLoaded, matchList, A, audioUnlock, playSound, musicStart, musicStop, musicSet, WEAPON_IDS , setSfxVolume, friendRainAudio, engineLoop } from './assets.js';
import { makeItems, throwNade, updateItems, useMedkit, cycleNade, NADE_INFO, NADE_KINDS } from './items.js';
import { buildWorld, cullFriendScenery, cullVerdantScenery, updateLocalColliderDebug, world, deployWall, previewWall, clearWallPreview, clearWalls, damageWall, updateWalls, zoneStart, zoneReset, updateZone, inZone, groundAt, rayHit, brSpawnPoints, placeCars, spawnClear, losClear } from './world.js';
import { makeCharacter, obtainCharacter, releaseCharacter, playAnim, playDance, unarmedGroundGait, seatCrouchShoes, Mover } from './actors.js';
import { findWindowCrossing, stepWindowCrossing, windowLean, plantWindowHand } from './window-crossing.js';
import { Weapon, hitscan, applySpread, Effects } from './combat.js';
import { Bot } from './bots.js';
import { flattenVerdantProp } from './verdant-light.js';
import { input, initInput, pollKeys, consumeLook, IS_TOUCH } from './input.js';
import { openCtlEditor, applyStoredLayout } from './ctledit.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ui, owns, ownedCars } from './ui.js';
import { AIM, createAimAssist } from './aim-assist.js';
import { setupLastHowlHud } from './last-howl-hud.js';
import { setupSquadTools } from './last-howl-squad.js';
import { playlistFor, checkParty, normalizeRoster } from './mode-picker.js';
import { CLASH, isLone, isArena, LONE_WEAPONS, CLASH_GOODS, makeArena, wallet, closeClashRound, arenaClockWinner, pickRound, CLASH_ZONE, LONE_ZONE } from './approved-arena.js';
import { showBuyView, closeBuyView, tickBuyView } from './clash-shop.js';
import { composeBr2World } from './br2-water-preview.js';
import { composeFfWorld } from './ff-world.js';
import { createLobbyStage } from './lobby-scene.js';
import { makeLobbyCar, resolveStarterCarSkin, STARTER_CAR_SKINS, disposeLobbyCar } from './lobby-car.js';
import { resolveRank, rankLabel } from './ranks.js';
import { createLobbyZoom } from './lobby-zoom.js';
import { createLobbyWheel } from './lobby-wheel.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

import { bodyPoint, trackBody } from './br-target.js';
import { makeCar, stepCar, carFooting, setCarFooting } from './br-vehicles.js';
import { carryUsed, carryFit, canCarryWeapon } from './br-carry.js';
import { isLastHowl, BR_WAIT_READY, BR_PLANE_SECONDS, BR_GLIDE_SECONDS, BR_STORM_SECONDS, LAST_HOWL_ZONE, brTeam, brOutcome, LIGHT_ARMOR } from './last-howl.js';
import { SLOTS, initialSlots, slotForPickup, weaponSlotType, removeSlotWeapon } from './weapon-slots.js';
import { submitScore } from './online.js';
import { SQUAD_ARENAS, ARENA_ROTATION, SMALL_ARENA_ROTATION } from './squad-arenas.js';
import { RULES, SQUAD_ECON, WEAPONS, OPERATIVES, FEMALE_OPS, DEFAULT_OP, resolveOperative, BOT_NAMES, PETS, PACKS, MODES, MAPS, damageAt, MOVE, AMMO } from './config.js';

// ---------- renderer ----------
const canvas = document.getElementById('game');
const URLQ = new URLSearchParams(location.search);
// ?view=190 clips the match to that many metres with the fog pulled in to match, so the same
// build can be compared with and without the long draw on a phone.
const VIEW_M = Math.max(0, Number(URLQ.get('view')) || 0);
// ?ratio=1.45 pins the render pixel ratio in a match, for judging sharpness on a phone.
const RATIO_Q = (()=>{const r=parseFloat(URLQ.get('ratio')||'');return Number.isFinite(r)&&r>=0.5&&r<=3?r:0;})();
const SALT_REVIEW=true; // Dedicated Saltbreak preview; do not publish as a standard mode.
let saltMode=null,saltReady=null;
// classic map: the mill, gannet and crown review spots are the base map's own
// coordinates, not the spread build's 2.5x positions (those put every spot off
// the island, so saltAt() found no ground and the review camera never moved)
const saltSpots={mill:[-90,223,-89,207],gannet:[141,35,143,30],crown:[-7,35.5,-8,25]};
const TESTMODE = URLQ.has('test');
// ?mode=last_howl | 4v4 | 2v2 | 1v1 picks the mode at boot (rank / lobby test override)
const MODE_QUERY = (() => {
  const v = (URLQ.get('mode') || '').toLowerCase().replace(/-/g, '_');
  if (!v) return null;
  if (v === 'last_howl' || v === 'lasthowl' || v === 'br') return 'last-howl-1';
  if (v === '2v2' || v === 'lone_wolf_2') return 'lone-wolf-2';
  if (v === '4v4' || v === 'clash' || v === 'clash_squad_4') return 'clash-squad-4';
  if (v === '1v1' || v === 'duel' || v === 'lone_wolf_1') return 'lone-wolf-1';
  return null;
})();
const BR_NO_BOTS = false;
// ?map=ffbay (or ?ffbay) opens the Free Fire-style island in Last Howl mode.
const MAP_QUERY = (URLQ.get('map') || '').toLowerCase();
const FF_MAP = MAP_QUERY === 'ffbay' || URLQ.has('ffbay');
const BR_LINK = URLQ.has('br2') || URLQ.has('verdant') || URLQ.has('v4col') || URLQ.has('br') || FF_MAP;
const CROSSROADS_LINK = URLQ.has('crossroads') && !BR_LINK;
let brDiag = null;
const HQ = URLQ.has('hq'); // real-GPU test captures (cloud browser): full quality
// Build 125 phone perf A/B flags (URL-only; unset = unchanged behaviour)
const PERF_SHADOW_Q = (() => { const v = (URLQ.get('lowshadow') || '').toLowerCase(); return v === 'off' || v === '512' || v === '1024' ? v : null; })();
const PERF_ENV_OFF_Q = (URLQ.get('lowenv') || '').toLowerCase() === 'off';
const PERF_DYNRES_Q = URLQ.get('dynres') === '1';
const PERF_LOWFX_Q = URLQ.get('lowfx') === '1';
// real GPUs get MSAA; the local headless software renderer can't afford it
const savedQuality = (() => { try { return JSON.parse(localStorage.getItem('ih_settings') || '{}').quality; } catch (e) { return undefined; } })();
// Max win 1: at 1.75x and 2x device pixels the screen already has 3-4x the pixels of CSS, so MSAA
// buys little and costs a multisampled framebuffer every frame. MSAA stays on below 1.5x.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: (!RATIO_Q || RATIO_Q < 1.5) && (!TESTMODE || HQ) && !(IS_TOUCH && savedQuality === 'low'), powerPreference: 'high-performance' }); // review F4: low quality on touch skips MSAA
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
const GARAGE_LINK = URLQ.has('garage') && !BR_LINK && !CROSSROADS_LINK;
const previousMode=savedSel.mode;
const savedReviewMode=localStorage.getItem('ih_mode_build125');
const APPROVED_SKIN_SAVE='ih_skin_build125';
let savedFinishes={};
try { savedFinishes=JSON.parse(localStorage.getItem(APPROVED_SKIN_SAVE)||'{}')||{}; } catch(e){}
const equippedFinishes=Object.fromEntries(Object.entries(savedFinishes).filter(([wep,id])=>approvedSkinFor(id,wep)));
const legacyModes={lasthowl:'last-howl-1','lasthowl-verdant':'last-howl-1',duel:'lone-wolf-1',crossroads1v1:'lone-wolf-1',crossroads2v2:'lone-wolf-2',lonewolf:'lone-wolf-1',lonewolf2:'lone-wolf-2',ironclash:'clash-squad-4',frostline:'clash-squad-4',outpost:'clash-squad-4',hangout:'lone-wolf-2',lagoonwalk:'last-howl-1',depot:'lone-wolf-2',verdant:'last-howl-1',friend:'lone-wolf-2',lagoon:'last-howl-1'};
const supportedMode=id=>playlistFor(id)?id:Object.hasOwn(legacyModes,id)?legacyModes[id]:ARENA_ROTATION.includes(id)?'clash-squad-4':null;
const rotations={'clash-squad-4':ARENA_ROTATION,'lone-wolf-2':SMALL_ARENA_ROTATION,'lone-wolf-1':SMALL_ARENA_ROTATION};
const nextArenaByMode={};
function nextArenaKey(id){return 'ih_rotation_next_'+id;}
for(const [id,arenas] of Object.entries(rotations)){
  nextArenaByMode[id]=arenas[0];
  try{const value=localStorage.getItem(nextArenaKey(id));if(arenas.includes(value))nextArenaByMode[id]=value;}catch(e){}
}
function rotationOpenArena(id){return id===CLASH&&CROSSROADS_LINK?'crossroads':isLone(id)&&GARAGE_LINK?'garage':nextArenaByMode[id];}
function followingArena(id,map){const a=rotations[id];return a[(a.indexOf(map)+1)%a.length];}
function rememberFollowingArena(id,map){
  if((id===CLASH&&CROSSROADS_LINK)||!rotations[id]?.includes(map))return;
  nextArenaByMode[id]=followingArena(id,map);
  try{localStorage.setItem(nextArenaKey(id),nextArenaByMode[id]);}catch(e){}
}
const G = {
  state: 'loading',          // loading | menu | countdown | live | roundEnd | matchEnd
  sel: { op: resolveOperative(savedSel.op).id, wep: WEAPON_IDS.includes(savedSel?.wep) ? savedSel.wep : 'ak47', pet: savedSel.pet || 'carrot', pack: savedSel.pack || 'pack_std', skin: savedSel.skin || null, skinByWeapon:equippedFinishes, carSkin: savedSel.carSkin || null, mode: MODE_QUERY || (BR_LINK ? 'last-howl-1' : CROSSROADS_LINK ? 'clash-squad-4' : GARAGE_LINK ? 'lone-wolf-1' : supportedMode(savedReviewMode) || supportedMode(previousMode) || 'lone-wolf-2') },
  party: [], // joined guests only; local player is counted separately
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
// Dynamic resolution (?dynres=1): frame-time driven, layered on top of the
// quality preset's base ratio from applyRenderScale. Reset on match exit or
// quality change (both go through applyRenderScale again).
const DYN_MIN_RATIO = 0.55;
const dynRes = { base: 1, mult: 1, active: false, samples: [], overT: 0, underT: 0 };
function dynResEffective() { return dynRes.mult >= 1 ? dynRes.base : Math.max(DYN_MIN_RATIO, dynRes.base * dynRes.mult); }
function dynResReset() { dynRes.mult = 1; dynRes.samples.length = 0; dynRes.overT = 0; dynRes.underT = 0; }
function setRenderRatio(r) {
  if (Math.abs(renderer.getPixelRatio() - r) < 1e-4) return;
  renderer.setPixelRatio(r);
  if (PERF_DYNRES_Q) console.info('[dynres]', +r.toFixed(3));
}
function dynResSample(dtMs) {
  if (!PERF_DYNRES_Q || !dynRes.active) return;
  if (!(dtMs > 0) || dtMs > 500) return; // ignore tab switches and one-off stalls
  const arr = dynRes.samples;
  arr.push(dtMs);
  if (arr.length > 60) arr.shift();
  if (arr.length < 20) return;
  const sorted = arr.slice().sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  if (median > 20) {
    dynRes.overT += dtMs / 1000; dynRes.underT = 0;
    if (dynRes.overT >= 2) {
      dynRes.overT = 0;
      if (dynResEffective() > DYN_MIN_RATIO + 1e-3) {
        dynRes.mult = Math.max(DYN_MIN_RATIO / dynRes.base, dynRes.mult * 0.8);
        arr.length = 0;
        setRenderRatio(dynResEffective());
      }
    }
  } else if (median < 14) {
    dynRes.underT += dtMs / 1000; dynRes.overT = 0;
    if (dynRes.underT >= 4) {
      dynRes.underT = 0;
      if (dynRes.mult < 1) {
        dynRes.mult = Math.min(1, dynRes.mult / 0.8);
        arr.length = 0;
        setRenderRatio(dynResEffective());
      }
    }
  } else { dynRes.overT = 0; dynRes.underT = 0; }
}
function applyRenderScale(inMatch) {
  if (RATIO_Q && inMatch) { if (renderer.getPixelRatio() !== RATIO_Q) renderer.setPixelRatio(RATIO_Q); return; }
  const low = G.quality === 'low';
  const normal = G.quality === 'normal';
  // Normal sits between Low and High: on the Saltbreak map it renders at 1.75 device pixels per
  // CSS pixel in a match, which is the ratio Fares picked on his phone; outside a match it uses
  // the same full-quality ratio as High.
  const ratio = low ? (inMatch && (world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay') ? 0.65 : 1)
    : normal ? (inMatch && world.mapId === "saltbreakReview" ? 1.75 : Math.min(devicePixelRatio, 2))
    : Math.min(devicePixelRatio, 2);
  dynRes.base = ratio;
  dynResReset();
  dynRes.active = PERF_DYNRES_Q && inMatch;
  setRenderRatio(dynRes.active ? dynResEffective() : ratio);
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
// Approved finishes are opt-in cosmetics in the normal private Build 125 route.
function selectedFinish(wepId){
  const id=G.sel.skinByWeapon?.[wepId];
  return approvedSkinFor(id,wepId)?id:null;
}
function weaponModel(wepId) { if (wepId === 'fists') return null; return A.weapons[wepId] || null; }
function setViewModel(wepId) {
  if (viewModel) { releaseApprovedSkin(viewModel); camera.remove(viewModel); viewModel = null; }
  const src = weaponModel(wepId);
  if (!src) return;
  viewModel = src.clone(true);
  if(!THIRD_PERSON)applyApprovedSkin(viewModel,selectedFinish(wepId),wepId,camera);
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

const BUILD = 327;
for (const id of ['buildtag', 'hudbuild']) {
  const tag = document.getElementById(id);
  if (tag) tag.textContent = 'Build ' + BUILD + (BR_NO_BOTS ? (id === 'hudbuild' ? '\n0 bots' : ' · No-bot BR test') : '');
}

// ---------- match setup ----------
function faceCenter(bot, f) {
  bot.yaw = Math.atan2(world.center.x - f.pos.x, world.center.z - f.pos.z);
  if (f.char) f.char.group.rotation.y = bot.yaw;
}
function faceOpening(bot, f) {
  const heading=G.arena?undefined:world.openingHeading?.[f.team];
  if(heading===undefined){faceCenter(bot,f);return;}
  bot.yaw=heading;
  if(f.char)f.char.group.rotation.y=heading;
}

function isGarageDuo(){return world.mapId==='garage'&&G.sel.mode==='lone-wolf-2';}
function garagePeek(p){return isGarageDuo()&&G.sel.op===DEFAULT_OP&&p.weapon.id==='ak47';}
function matchTeamSpawns(){
  if(G.arena){
    const reverse=G.arena.played%2===1;
    const lane=x=>(G.arena.id==='lone-wolf-2'?[0,3]:[0]).map(z=>new THREE.Vector3(x,groundAt(x,z,8,12)??0,z));
    const sp=world.mapId==='garage'?{blue:lane(-15),red:lane(15)}:world.spawns;
    return reverse?{blue:sp.red,red:sp.blue}:sp;
  }
  if(!isGarageDuo())return world.spawns;
  // Both pairs start in the open floor lane, not in a shipping container.
  const lane=x=>[0,4].map(z=>new THREE.Vector3(x,groundAt(x,z,8,12)??0,z));
  return {blue:lane(-15),red:lane(15)};
}

function spawnFighters(deployByAir = false) {
  // clear old: characters go back to the pool instead of the garbage collector (review F12)
  for (const f of G.fighters) { if (f.char) { world.scene.remove(f.char.group); releaseCharacter(f.op || G.sel.op, f.char); f.char = null; } if (f._tag) { world.scene.remove(f._tag); f._tag = null; } }
  G.fighters = []; G.bots = [];

  const p = makePlayer();
  G.player = p;
  const spawns=matchTeamSpawns();
  const bs = spawns.blue;
  p.pos.copy(bs[0]);
  p.mover = new Mover(p.pos, new URLSearchParams(location.search).has('localColliderDebug'));
  // The camera uses -Z forward, opposite the Bot/operative heading convention.
  // Only the two authored covered starts override the default center heading.
  const heading=G.arena?undefined:world.openingHeading?.blue;
  p.yaw = heading===undefined?Math.atan2(p.pos.x-world.center.x,p.pos.z-world.center.z):heading+Math.PI;
  // third-person body
  p.char = obtainCharacter(G.sel.op);
  world.scene.add(p.char.group);
  playAnim(p.char, idleClip());
  const mode = curMode();
  // hangout is weapon-free: no gun in hand, no crosshair, no walls
  if (!mode.hangout) {
    Object.assign(p, initialSlots(G.sel.wep, id => new Weapon(id)));
    p.weapon = p.slots[p.activeSlot];
    attachWeapon(p.char, p.weapon.id,true);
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
    const modern=isLastHowl(mode.id);
    p.approvedBR=modern;
    if(modern){p.slots={primary1:null,primary2:null,sidearm:null,melee:new Weapon('fists')};p.activeSlot='melee';p.weapon=p.slots.melee;reattachHandWeapon(p);}
    const spots = brSpawnPoints(mode.red + (modern?mode.blue:1));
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
    const mate = makeBotFighter(BOT_NAMES.blue[i - 1] || 'MATE', 'blue', G.arena ? DEFAULT_OP : OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id, G.arena ? 'deagle' : 'm4a1');
    mate.pos.copy(bs[Math.min(i, bs.length - 1)]);if(!G.arena&&!world.cfg.arenaSet&&!isGarageDuo())mate.pos.x+=2;
    const b = new Bot(mate); faceOpening(b, mate); G.fighters.push(mate); G.bots.push(b);
  }

  const rs = spawns.red;
  let enemyPool = ['ak47', 'mp40', 'scar', 'ump', 'm1014', 'kar98k'].filter(w => A.weapons[w]);
  if (!enemyPool.length) enemyPool = Object.keys(A.weapons).length ? Object.keys(A.weapons) : ['ak47'];
  for (let i = 0; i < mode.red; i++) {
    const op = OPERATIVES[Math.floor(Math.random() * OPERATIVES.length)].id;
    const e = makeBotFighter(BOT_NAMES.red[i] || 'FOE' + i, 'red', G.arena ? DEFAULT_OP : op, G.arena ? 'deagle' : enemyPool[Math.floor(Math.random() * enemyPool.length)]);
    e.pos.copy(rs[Math.min(i, rs.length - 1)]);if(!G.arena&&!world.cfg.arenaSet&&!isGarageDuo())e.pos.x+=i*2-1;
    const b = new Bot(e); faceOpening(b, e); G.fighters.push(e); G.bots.push(b);
  }
}

// Per-weapon hand fits ported from the original game's tuned weapon table
// (its /weapon-lab values, bone-local on RightHand; same rig + models, so 1:1).
const WEAPON_FIT = {
  m4a1:   { p: [3.153, 23, 5.982],   q: [-.6474, -.7399, -.1488, .1066], s: 78.6 },
  ak47:   { p: [.967, 25, 3.796],    q: [-.3938, -.4834, -.5243, .5799], s: 85 },
  scar:   { p: [5.339, 25, 6.111],   q: [-.3507, -.5515, -.5574, .5119], s: 77.2 },
  mp40:   { p: [1.224, 23, 6.368],   q: [-.3165, -.4732, -.5759, .5867], s: 73.8 },
  ump:    { p: [2.767, 11.512, 2.767], q: [-.3416, -.4201, -.6098, .5788], s: 75.7 },
  m1014:  { p: [3.024, 25, 6.882],   q: [-.3451, -.4303, -.6199, .558], s: 70.9 },
  spas12: { p: [3.796, 22, 8.683],   q: [-.3432, -.4324, -.6011, .5779], s: 79.1 },
  awm:    { p: [7.397, 27, 10.097],  q: [-.3971, -.3835, -.6334, .5423], s: 76.7 },
  kar98k: { p: [4.182, 29, 9.84],    q: [-.3432, -.4324, -.6011, .5779], s: 72.8 },
  m249:   { p: [7.011, 20, 7.783],   q: [-.3758, -.4035, -.621, .5571], s: 84.4 },
  deagle: { p: [2.253, 14.984, 7.011], q: [-.3636, -.4148, -.595, .5845], s: 27 },
  // Shaft grip in source-model coordinates, measured at the center of the handle.
  // Normalize by its own long axis, so equipping mid-pose cannot change its size.
  // p carries the measured hand-space offset that closes the fist around the haft
  // (haft sat 6.6 cm outside the palm centre on the live rig before this).
  // Build 304: the grip pivot already puts the handle centre at the model origin,
  // so the old ~26 cm hand-space offset left the fist beside the haft instead of
  // on it. Keep the model on the palm.
  // Build 306: the grip point is the butt end of the haft, not the middle, so the
  // fist closes near the bottom and the head rides high (Fares: he was holding it
  // from the very top). heldLength doubled: at the old size it read as a knife.
  axe:    { p: [0, 0, 0], q: [-.6286, -.1959, -.5243, .54], s: 1, palmAlign: true,
            // Build 309: solved in an offline three.js harness with the real character + axe GLBs:
            // the haft direction is rotated onto the knuckle line (Index1 - Pinky1) so the fingers can
            // wrap it, then the haft is slid until its 15% point sits on the palm (0.9 cm off the
            // centre of the curled fingers (Index2/Middle2/Ring2/Pinky2 centroid), 0.4 cm off. palmOffset is
            // that offset from the palm anchor, in hand-local cm, with the original rotation kept: the
            // rotation change was not needed once the offset targeted where the fingers actually close.
            // Build 312: the authored palmOffset was measured in a scaled space and
            // pushed the haft 30-36 cm off the hand in live, so it is dropped: the
            // wrapper now sits on the palm anchor itself and the pivot is derived
            // from the attached mesh (deriveGrip below).
            palmOffset: [1.31, 0.84, 1.65], palmFactor: 1, deriveGrip: true,
            // Build 308: the grip point is measured off the model file itself (axe.glb, scene space):
            // the haft centreline 15% up from the butt end (butt y=-4.04, 15% -> y=-2.84), where the
            // haft sits at x=-0.28, z=-0.45. On the haft axis, so palmAlign lands the shaft in the palm.
            grip: [-0.28, -2.84, -0.45], shaftLength: 4.76, heldLength: 1.43, lean: 32 },
  katana: { p: [0, 0, 0], q: [.0179, .2162, -.7527, .6216], s: 47.5, grip: [.746, .009, .006], heldLength: 1.08 },
  // Build 314: the knife never had a pivot derivation, so the model origin (the blade root)
  // sat on the palm and the handle plus pommel ran off along the forearm. Measured live: the
  // model is one mesh, long axis = wrapper Z, handle spans z -0.50..-0.13 and the blade
  // -0.08..+0.50 (x thickness 0.017 on the blade vs 0.09 on the handle). palmFactor 1 anchors
  // the wrapper on the knuckle roots and slide +0.40 Z brings the handle centre into the fist
  // with the pommel just above it.
  knife:  { p: [0, 0, 0], q: [-.4767, -.2818, -.5451, .6294], s: 44.6, palmAlign: true, palmFactor: 1, slide: [0, 0, 0.40] },
};


// Melee grip pose: the Gold rig has real finger bones, so close the fist around
// the haft while a melee weapon is held. Runs after mixer.update each frame, so
// it layers on top of whatever clip is playing and never accumulates.
const GRIP_CURL = { amt: 2.8, thumb: 1.6 };
// Build 307: the curl axis was +X, which drove the fingertips AWAY from the palm
// (measured on the live rig: dot(move, toPalm) = -0.69). -X closes the fist.
const _curlAxis = new THREE.Vector3(-1, 0, 0);
const _curlQ = new THREE.Quaternion();
function applyMeleeGrip(char) {
  if (!char || !char.inner) return;
  const hand = char.inner.getObjectByName('RightHand');
  if (!hand) return;
  const k = GRIP_CURL.amt, t = GRIP_CURL.thumb;
  for (const [n, a] of [['Index1',1],['Index2',1],['Index3',.8],['Middle1',1],['Middle2',1],['Middle3',.8],
                        ['Ring1',1],['Ring2',1],['Ring3',.8],['Pinky1',.9],['Pinky2',.9],['Pinky3',.7]]) {
    const b = hand.getObjectByName('RightHand' + n);
    if (!b) continue;
    _curlQ.setFromAxisAngle(_curlAxis, a * k * 1.05);
    b.quaternion.multiply(_curlQ);
  }
  for (const n of ['Thumb1','Thumb2','Thumb3']) {
    const b = hand.getObjectByName('RightHand' + n);
    if (!b) continue;
    _curlQ.setFromAxisAngle(_curlAxis, t);
    b.quaternion.multiply(_curlQ);
  }
}
const MELEE_IDS = new Set(['axe', 'knife', 'katana']);

function attachWeapon(char, wepId, own=false) {
  const wm = weaponModel(wepId);
  if (!wm) {
    // Build 302: a melee weapon equipped before its model loaded attached
    // nothing and never retried, so the axe and knife were invisible in hand.
    // Pull the asset in and re-fit the hand once it lands.
    if (wepId && wepId !== 'fists') {
      // Never leave the previous weapon in his hand while this one streams in.
      const handNow = char.inner && char.inner.getObjectByName('RightHand');
      if (handNow) for (const ch of [...handNow.children]) if (ch.userData.handWeapon) { releaseApprovedSkin(ch); handNow.remove(ch); }
      char._wepLoad = char._wepLoad || {};
      if (!char._wepLoad[wepId]) {
        char._wepLoad[wepId] = true;
        ensureKeys([wepId], { silent: true }).then(() => {
          delete char._wepLoad[wepId];
          const pl = G.player;
          if (pl && pl.char === char && pl.weapon && pl.weapon.id === wepId) reattachHandWeapon(pl);
        }).catch(() => { delete char._wepLoad[wepId]; });
      }
    }
    return;
  }
  let w = wm.clone(true);
  if(own)applyApprovedSkin(w,selectedFinish(wepId),wepId,camera);
  const hand = char.inner.getObjectByName('RightHand');
  if (!hand) return;
  const fit = WEAPON_FIT[wepId];
  if (fit) {
    if (fit.grip) {
      // Move the source pivot onto the authored shaft grip before scaling,
      // so the shaft stays in the palm rather than sliding out as it grows.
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
  // Build 305: put the handle centre on the palm, not on the wrist bone.
  // The grip pivot already sits on the haft, so aligning the model origin with
  // the average of the knuckle roots closes the gap in every hand pose.
  if (fit && fit.palmAlign) {
    hand.updateWorldMatrix(true, true);
    const palm = new THREE.Vector3(); let n = 0;
    for (const b of ['Index1', 'Middle1', 'Ring1', 'Pinky1']) {
      const o = hand.getObjectByName('RightHand' + b);
      if (o) { palm.add(o.getWorldPosition(new THREE.Vector3())); n++; }
    }
    if (n) {
      palm.divideScalar(n);
      hand.worldToLocal(palm);
      w.position.copy(palm.multiplyScalar(fit.palmFactor ?? 0.62));
      if (fit.p && (fit.p[0] || fit.p[1] || fit.p[2])) w.position.add(new THREE.Vector3(fit.p[0] * .01, fit.p[1] * .01, fit.p[2] * .01));
      if (fit.palmOffset) w.position.add(new THREE.Vector3(fit.palmOffset[0], fit.palmOffset[1], fit.palmOffset[2]));
    }
  }
  if (fit && fit.slide) { const m = w.children[0] || w; m.position.add(new THREE.Vector3(fit.slide[0], fit.slide[1], fit.slide[2])); }
  if(own)char.heldFinish=w.userData.approvedSkin?w:null;
  if (world.mapId === "verdant") flattenVerdantProp(w);
  if (fit?.shaftLength) {
    const handScale=hand.getWorldScale(new THREE.Vector3()).x;
    if(handScale>1e-5)w.scale.setScalar(fit.heldLength/(fit.shaftLength*handScale));
    // Build 312: the authored grip constant is in axe.glb's own units and, once the
    // wrapper is scaled, lands the pivot about 30x too far along the haft - which is
    // why every build since 307 showed the haft beside the fist. Derive the pivot from
    // the attached mesh instead: the haft centre 15% up from the butt goes to the origin.
    if (fit.deriveGrip) {
      w.updateWorldMatrix(true, true);
      const model = w.children[0] || w;
      const v = new THREE.Vector3(); const xs = [];
      let minY = Infinity, maxY = -Infinity;
      model.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const pos = o.geometry.attributes.position; const m = o.matrixWorld;
        const step = Math.max(1, Math.floor(pos.count / 3000));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m); w.worldToLocal(v);
          xs.push(v.x, v.y, v.z);
          if (v.y < minY) minY = v.y;
          if (v.y > maxY) maxY = v.y;
        }
      });
      if (isFinite(minY) && xs.length) {
        const yT = minY + 0.30 * (maxY - minY);
        let sx = 0, sz = 0, n = 0;
        for (let i = 0; i < xs.length; i += 3) {
          if (Math.abs(xs[i + 1] - yT) < 0.06) { sx += xs[i]; sz += xs[i + 2]; n++; }
        }
        if (n) model.position.sub(new THREE.Vector3(sx / n, yT, sz / n));
      }
    }
    // Build 315: Fares asked for the axe to lean out to his right, so the haft and
    // blade stop rising across his body and head. Tip the haft toward the character's
    // right by fit.lean degrees; the axis is measured in the hand's own frame, so the
    // lean rides with every hand pose. The pivot is the 30% haft point, so the grip
    // stays put while the head swings out.
    if (fit.lean) {
      const rs = char.inner.getObjectByName('RightShoulder'), ls = char.inner.getObjectByName('LeftShoulder');
      if (rs && ls) {
        const rW = rs.getWorldPosition(new THREE.Vector3()).sub(ls.getWorldPosition(new THREE.Vector3()));
        rW.y = 0;
        if (rW.lengthSq() > 1e-6) {
          rW.normalize();
          const handQ = hand.getWorldQuaternion(new THREE.Quaternion());
          const rH = rW.applyQuaternion(handQ.invert()).normalize();
          const dH = new THREE.Vector3(0, 1, 0).applyQuaternion(w.quaternion).normalize();
          const axis = dH.cross(rH);
          if (axis.lengthSq() > 1e-6) {
            axis.normalize();
            w.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, fit.lean * Math.PI / 180));
          }
        }
      }
    }
  } else if (fit?.heldLength) {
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
  for (const ch of [...hand.children]) if (ch.userData.handWeapon) {releaseApprovedSkin(ch);hand.remove(ch);}
  p.char.heldFinish=null;
  attachWeapon(p.char, p.weapon.id,p.isPlayer);
}
function equipSlot(p, slot, announce = true) {
  const w = p.slots?.[slot];
  if (!p.alive || !w) return;
  if (p.weapon !== w) {
    const prev=p.weapon.def;
    p.weapon.reloading = 0;
    if(p.isPlayer&&G.state==='live'&&p.mover.grounded&&!p.mover.crouched&&!p.mover.prone&&!curMode().hangout){
      const clip=w.def.mag>0?(w.def.cls==='Pistol'?'mx_draw_pistol':'mx_draw_rifle'):
        prev.mag>0?(prev.cls==='Pistol'?'mx_holster_pistol':'mx_put_rifle'):null;
      p._drawClip=A.clips[clip]?clip:null;p._drawT=clip?.startsWith('mx_draw') ? .34 : .24;
    }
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
  const mode=curMode(),modern=isLastHowl(mode.id),team=modern?brTeam(i+1,mode.blue):'e'+i;
  const e=makeBotFighter(BOT_NAMES.red[i%BOT_NAMES.red.length]+'-'+(i+1),team,DEFAULT_OP,modern?'fists':id,false);
  if(modern){e.approvedBR=true;e.utilityWalls=0;}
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
  if (lobbyWheel) lobbyWheel.close();
  if (lobbyZoom) lobbyZoom.cancel();
  applyRenderScale(true);
  if (renderer.shadowMap) renderer.shadowMap.autoUpdate = true; // lobby bakes its static shadow map with autoUpdate off
  G._layoutApplied = false;
  applyStoredLayout();
  G.score.blue = 0; G.score.red = 0;
  G.playerKills = 0;
  const m0 = curMode();
  G.arena=isArena(m0.id)?makeArena(m0.id):null;
  G.squad = !G.arena && m0.id !== 'crossroads1v1' && (world.cfg.arenaSet || m0.arenaSet) ? {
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
  input.autoRun = input.wallSelectPressed = input.wallCancelPressed = input.placeWallPressed = input.fire = false;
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
  G.items = makeItems({ lowFx: PERF_LOWFX_Q });
  const br=isLastHowl(curMode().id);
  G.items.walls = br ? 0 : curMode().br ? 3 : null;
  if(br){G.items.kits=0;G.items.nades={frag:0,flash:0,smoke:0};G.brFinishDirty=false;G.brDropWindow=0;G.brZoneStarted=false;}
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
  if(G.arena){const z=world.zone;z.r0=Math.max(z.r0,...G.fighters.map(f=>Math.hypot(f.pos.x-z.cx,f.pos.z-z.cz)+5));}
  clearWalls();
  zoneReset();
  if (!mode.br) clearCrates();
  G.state = 'countdown';
  G._shopGrace = true; G._shopHideAt = 0;
  G.countT = (mode.br || mode.hangout) ? 3 : RULES.buySeconds;
  G.roundT = (mode.br || mode.hangout || !mode.red) ? 5999 : RULES.roundSeconds; // no enemies = open sandbox round
  if (sq) G.roundT = RULES.roundSeconds; // pacing display only: the round ends on a team wipe, not the clock
  G.player.wallCd = 0;
  if(G.arena)startApprovedArenaRound(mode);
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
  aim.reset();
  ui.zoneTint(false);
  setViewModel(G.player.weapon.id);
  syncZoomButton(G.player);
  playSound('spawn', 0.5);
  if (mode.br) ui.banner('LAST HOWL',isLastHowl(mode.id)?'OFFLINE PRACTICE · '+(mode.blue+mode.red)+' WITH BOTS':BR_NO_BOTS?'Solo test':'29 others. One survivor.',2500);
  else if (mode.hangout) ui.banner(mode.map, 'No weapons. Just vibes.', 2500);
  else ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), 'GET READY', 1800);
}

function startApprovedBRZone(){
  if(!G.brZoneStarted){G.brZoneStarted=true;zoneStart(LAST_HOWL_ZONE,{final:0});}
}
function approvedAssets(mode, keys){
  const guns=mode.id===CLASH?CLASH_GOODS.map(x=>x.id).filter(id=>WEAPONS[id]):isLone(mode.id)?LONE_WEAPONS:[];
  // Build 303: the Armoury melee pick loads with the match, so the axe or knife
  // model is in memory before he ever switches to the melee slot.
  const melee=WEAPONS[G.sel.wep]&&WEAPONS[G.sel.wep].mode==='melee'&&G.sel.wep!=='fists'?[G.sel.wep]:[];
  return [...new Set([...keys,...guns,...melee])];
}
function equipArenaFighter(f,primary=null){
  if(f.isPlayer){
    // Build 302: an Armoury melee pick (war axe / combat knife) now reaches the
    // match instead of always starting with fists.
    const meleePick=WEAPONS[G.sel.wep]&&WEAPONS[G.sel.wep].mode==='melee'&&G.sel.wep!=='fists'?G.sel.wep:'fists';
    f.slots={primary1:primary?new Weapon(primary):null,primary2:null,sidearm:new Weapon('deagle'),melee:new Weapon(meleePick)};
    f.activeSlot=primary?'primary1':'sidearm';f.weapon=f.slots[f.activeSlot];
  }else{
    f.clashPrimary=primary;f.weapon=new Weapon(primary||'deagle');
  }
  reattachHandWeapon(f);
  if(f.isPlayer){
    const mp=f.slots.melee&&f.slots.melee.id;
    if(mp&&mp!=='fists'&&!isLoaded(mp))ensureKeys([mp],{silent:true}).then(()=>{if(f.weapon&&f.weapon.id===mp)reattachHandWeapon(f);}).catch(()=>{});
    setViewModel(f.weapon.id);syncZoomButton(f);}
}
function applyLoneKit(){for(const f of G.fighters)equipArenaFighter(f,G.arena.kit);}
function startApprovedArenaRound(mode){
  const a=G.arena;let idx={blue:0,red:0};
  for(const f of G.fighters)f.arenaKey=f.team+':'+idx[f.team]++;
  G.items.kits=0;G.items.walls=0;G.items.nades={frag:0,flash:0,smoke:0};
  if(mode.id===CLASH){
    G.countT=20;G.roundT=75;
    for(const f of G.fighters){
      const row=wallet(a,f.arenaKey); f.armor=row.armor;
      // Local practice bots use their own actual match credits.
      if(!f.isPlayer&&a.played>0&&!row.primary){
        const pick=CLASH_GOODS.find(x=>x.id===(row.cash>=850?'ak47':'mp40'));
        if(row.cash>=pick.price){row.cash-=pick.price;row.primary=pick.id;}
      }
      equipArenaFighter(f,row.primary);
    }
  }else{
    G.items.kits=1;G.items.walls=1;
    a.choosing=pickRound(a,G.score);G.countT=a.choosing?10:5;G.roundT=90;
    applyLoneKit();
    if(a.choosing && a.picker==='red'){
      a.kit=LONE_WEAPONS[Math.floor(Math.random()*LONE_WEAPONS.length)];
      ui.banner('OPPONENT PICKS', 'Both teams get the same weapon', 1800);
    }
  }
  makeCages(); confineToCages();
  if(mode.id===CLASH) ui.shopButton(true,true);
  else if(a.choosing&&a.picker==='blue') openApprovedBuy();
}
function insideBuyZone(f){
  const z=cages.find(c=>c.team===f.team);return !!z&&Math.abs(f.pos.x-z.cx)<=z.xr+.01&&Math.abs(f.pos.z-z.cz)<=z.zr+.01;
}
function purchaseApproved(id){
  const a=G.arena,p=G.player;
  if(!a||G.state!=='countdown'||G.countT<=0||G.paused)return 'closed';
  if(isLone(a.id)){
    if(!a.choosing||a.picker!=='blue'||!LONE_WEAPONS.includes(id)||!isLoaded(id))return 'closed';
    a.choosing=false;a.kit=id;applyLoneKit();G.countT=5;closeBuyView();return 'ok';
  }
  if(!insideBuyZone(p))return 'closed';
  const item=CLASH_GOODS.find(x=>x.id===id);if(!item)return 'no';
  const row=wallet(a,p.arenaKey);
  const owned=id==='armor'?p.armor>0:item.cap?row[id]>=item.cap:p.slots.primary1?.id===id;
  if(owned)return 'max';
  if(row.cash<item.price)return 'broke';
  if(WEAPONS[id]&&!isLoaded(id))return 'asset';
  row.cash-=item.price;
  if(id==='armor')p.armor=50;
  else if(id==='kit'){row.kit++;G.items.kits++;}
  else if(id==='wall'){row.wall++;G.items.walls++;}
  else equipArenaFighter(p,id);
  playSound('buy',.55);openApprovedBuy();return 'ok';
}
function openApprovedBuy(){
  const a=G.arena;if(!a||G.state!=='countdown'||G.paused)return;
  if(isLone(a.id)&&(!a.choosing||a.picker!=='blue'))return;
  const p=G.player,row=a.id===CLASH?wallet(a,p.arenaKey):null;
  const state=row?{cash:row.cash,...Object.fromEntries(CLASH_GOODS.map(x=>[x.id,{max:x.id==='armor'?p.armor>0:x.cap?row[x.id]>=x.cap:p.slots.primary1?.id===x.id}]))}:{};
  showBuyView({lone:isLone(a.id),roster:G.fighters.filter(f=>f.team==='blue').map(f=>({name:f.name,weapon:f.weapon.id,cash:row?wallet(a,f.arenaKey).cash:0})),goodsState:state,buy:purchaseApproved,clock:G.countT});
}

// translucent animated buy-phase cage around each squad spawn; confinement is
// enforced in the countdown block below (Fares: not a real cage, a colored
// animated box, 20 seconds, shop while inside)
let cages = [];
let cageCrestTexture;
function addCageEffects(mesh,w,d,tint,exitDir,lowFx=false){
  // Four faces in one batch. The UV field draws refraction, current and frost
  // motes on the glass without a particle emitter or bloom pass.
  const verts=[],uvs=[],indices=[];
  const corners=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
  for(let i=0;i<4;i++){
    const [ax,az]=corners[i], [bx,bz]=corners[(i+1)%4], b=verts.length/3;
    verts.push(ax,-1.7,az,bx,-1.7,bz,bx,1.7,bz,ax,1.7,az);
    uvs.push(i,0,i+1,0,i+1,1,i,1);indices.push(b,b+1,b+2,b,b+2,b+3);
  }
  const shell=new THREE.BufferGeometry();shell.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  shell.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));shell.setIndex(indices);
  const cageFxFull=`uniform float clock,release;uniform vec3 teamColor;varying vec2 shellUV;
      float strand(float d,float w){return 1.-smoothstep(w,w*2.3,abs(d));}
      float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        float cycle=mod(shellUV.x,4.)*1.570796;
        float y=shellUV.y, t=clock;
        float edge=min(y,1.-y);
        float drift=sin(cycle*3.-t*1.4)*.055+sin(cycle*7.+t*1.7)*.019;
        float tear=sin(cycle*28.-t*3.4)*.019+sin(cycle*63.+t*3.1)*.010;
        float spine=.19+drift+tear;
        float lower=strand(y-spine,.012);
        float upper=strand(y-(1.-spine+.045*sin(cycle*11.+t)),.008);
        float fork=strand(y-(spine+.13+.055*sin(cycle*17.+t*2.3)),.008)*pow(.5+.5*sin(cycle*6.+t),4.);
        float haze=strand(y-spine,.084)*.33+strand(y-(1.-spine),.070)*.22;
        float trace=strand(y-(.38+.15*sin(cycle-t*.82)),.040)*(.2+.26*release);
        vec2 tile=vec2(shellUV.x*19.,y*9.-t*1.4);
        vec2 cell=floor(tile), pt=fract(tile);
        float seed=hash(cell);
        float speck=1.-smoothstep(.045,.22,length((pt-vec2(.19+seed*.55,.38+seed*.21))*vec2(1.,.75)));
        float glint=speck*step(.59,seed)*(.43+.57*sin(t*4.+seed*17.));
        float neon=max(max(lower,upper*.73),fork*.7);
        float frame=strand(edge,.011);
        float alpha=clamp(.028+.28*haze+.25*trace+.80*neon+.55*frame+.41*glint,0.,.91);
        vec3 color=mix(teamColor*.72,vec3(.88,.97,1.),clamp(neon*.79+glint*.76+frame*.43,0.,1.));
        gl_FragColor=vec4(color,alpha*(1.-.63*release));
        #include <colorspace_fragment>
      }`;
  // ?lowfx=1: fewer per-pixel sin calls, no hash/speck glints, no fork/trace layers
  const cageFxCheap=`uniform float clock,release;uniform vec3 teamColor;varying vec2 shellUV;
      float strand(float d,float w){return 1.-smoothstep(w,w*2.3,abs(d));}
      void main(){
        float cycle=mod(shellUV.x,4.)*1.570796;
        float y=shellUV.y, t=clock;
        float edge=min(y,1.-y);
        float spine=.19+sin(cycle*3.-t*1.4)*.055;
        float lower=strand(y-spine,.012);
        float upper=strand(y-(1.-spine),.008);
        float haze=strand(y-spine,.084)*.33+strand(y-(1.-spine),.070)*.22;
        float neon=max(lower,upper*.73);
        float frame=strand(edge,.011);
        float alpha=clamp(.028+.28*haze+.80*neon+.55*frame,0.,.91);
        vec3 color=mix(teamColor*.72,vec3(.88,.97,1.),clamp(neon*.79+frame*.43,0.,1.));
        gl_FragColor=vec4(color,alpha*(1.-.63*release));
        #include <colorspace_fragment>
      }`;
  const fx=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{clock:{value:0},release:{value:0},teamColor:{value:new THREE.Color(tint)}},
    vertexShader:`varying vec2 shellUV;void main(){shellUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:lowFx?cageFxCheap:cageFxFull});
  const shellMesh=new THREE.Mesh(shell,fx);shellMesh.name='cage-energy';shellMesh.renderOrder=2;mesh.add(shellMesh);
  // A single set of eight phase crystals, instanced so they cost one draw.
  const crystalMat=new THREE.MeshBasicMaterial({color:new THREE.Color(tint).lerp(new THREE.Color(0xffffff),.54)});
  const pylons=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),crystalMat,8);
  const matrix=new THREE.Matrix4(), rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/4);
  for(let i=0;i<8;i++){
    const [x,z]=corners[i%4]; const high=i>=4;
    matrix.compose(new THREE.Vector3(x,high?1.50:-1.42,z),rotation,new THREE.Vector3(high?.12:.19,high?.26:.37,high?.12:.19));
    pylons.setMatrixAt(i,matrix);
  }
  mesh.add(pylons);
  if(!cageCrestTexture){
    cageCrestTexture=new THREE.TextureLoader().load('builds/304-melee-grip-dl/icons/containment-crest.webp');
    cageCrestTexture.colorSpace=THREE.SRGBColorSpace;
  }
  const crest=new THREE.Sprite(new THREE.SpriteMaterial({map:cageCrestTexture,color:new THREE.Color(tint).lerp(new THREE.Color(0xffffff),.48),transparent:true,depthWrite:false}));
  crest.name='cage-wolf-crest';crest.renderOrder=4;
  crest.position.set(-1.62*exitDir,1.42,exitDir*(d*.5-.17));crest.scale.set(2.02,2.02,1);mesh.add(crest);
  return {fx,crest};
}
function makeCages() {
  clearCages();
  const spawns=matchTeamSpawns(), garage=isGarageDuo();
  const compact=!!SQUAD_ARENAS[world.mapId]?.compactLayout;
  const sector=G.arena?.id===CLASH;
  const width=sector?9:garage?7:compact?8:13,depth=sector?10:garage?9:compact?21:24;
  for (const team of ['blue', 'red']) {
    const pts = G.arena ? spawns[team]?.slice(0,curMode()[team]) : spawns[team];
    if (!pts || !pts.length) continue;
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    const modern=G.arena?.id===CLASH;
    const tint=team==='blue'?0x81dbff:0xf3a472;
    const mat = new THREE.MeshBasicMaterial({ color: modern?tint:team==='blue'?0x3b82f6:0xef4444, transparent:true,opacity:modern?.050:.24,side:THREE.DoubleSide,depthWrite:false });
    const effectiveW=G.arena?Math.max(width,2.5+Math.max(...pts.map(p=>Math.abs(p.x-cx)))*2):width;
    const effectiveD=G.arena?Math.max(depth,2.5+Math.max(...pts.map(p=>Math.abs(p.z-cz)))*2):depth;
    const m = new THREE.Mesh(new THREE.BoxGeometry(effectiveW, 3.4, effectiveD), mat);
    m.position.set(cx, (groundAt(cx,cz,Math.max(...pts.map(p=>p.y))+3,10)??pts[0].y)+1.7, cz);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color:team==='blue'?0xa8ebff:0xffc1a0,transparent:modern,opacity:modern?.51:1 }));
    m.add(edge);
    const effects=modern?addCageEffects(m,effectiveW,effectiveD,tint,Math.sign(world.center.z-cz)||1,PERF_LOWFX_Q):null;
    if(modern&&!PERF_LOWFX_Q){
      const floor=new THREE.Mesh(new THREE.PlaneGeometry(effectiveW,effectiveD),new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.060,depthWrite:false,side:THREE.DoubleSide}));
      floor.rotation.x=-Math.PI/2; floor.position.y=-1.56; m.add(floor);
      // Lightweight emissive-looking strips mark the transparent boundary where it meets the floor.
      for(const isX of [true,false])for(const sign of [-1,1]){
        const g=new THREE.PlaneGeometry(isX?effectiveW:.16,isX?.16:effectiveD);
        const mark=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.70,depthWrite:false,side:THREE.DoubleSide}));
        mark.rotation.x=-Math.PI/2;mark.position.set(isX?0:(effectiveW/2-.09)*sign,-1.545,isX?(effectiveD/2-.09)*sign:0);m.add(mark);
      }
    }
    world.scene.add(m);
    cages.push({ mesh: m, effects, team, cx, cz, xr:effectiveW*.5-.9, zr:effectiveD*.5-1 });
  }
}
function clearCages(){
  for(const c of cages){
    const materials=new Set();c.mesh.removeFromParent();
    c.mesh.traverse(o=>{if(!o.isSprite)o.geometry?.dispose();if(o.material)materials.add(o.material);});
    for(const material of materials)material.dispose();
  }
  cages=[];
}
function confineToCages() {
  for (const f of G.fighters) {
    const c = cages.find(c => c.team === f.team);
    if (!c || !f.mover) continue;
    f.mover.pos.x = THREE.MathUtils.clamp(f.mover.pos.x, c.cx - c.xr, c.cx + c.xr);
    f.mover.pos.z = THREE.MathUtils.clamp(f.mover.pos.z, c.cz - c.zr, c.cz + c.zr);
    f.pos.x = f.mover.pos.x; f.pos.z = f.mover.pos.z;
  }
  const clock=performance.now()/1000;
  for(const c of cages){
    c.mesh.material.opacity=c.effects ? .043+.009*Math.sin(clock*3):.18+.09*Math.sin(clock*4.2);
    if(!c.effects)continue;
    const release=THREE.MathUtils.smoothstep(.8-G.countT,0,.8);
    const {fx,crest}=c.effects;
    fx.uniforms.clock.value=clock;fx.uniforms.release.value=release;
    crest.position.y=1.41+Math.sin(clock*2.8)*.15+release*.38;
    const scale=2.02+Math.sin(clock*2.3)*.09-release*.54;
    crest.scale.set(scale,scale,1);
    crest.material.opacity=(.88+.12*Math.sin(clock*2.8))*(1.-.82*release);

  }
}

function endRound(winner) {
  if (G.arena && G.state!=='live') return;
  closeBuyView(); clearCages();
  const cfg=G.arena;
  if(cfg){
    if(cfg.id===CLASH)closeClashRound(cfg,G.fighters,winner);
    cfg.played++;cfg.replay=!winner;
    if(winner)cfg.scored++;else cfg.ties++;
  }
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
  const target=cfg?.id===CLASH?4:RULES.roundsToWin;
  if (G.score.blue >= target || G.score.red >= target || cfg?.ties>=2) {
    resetTouchModes();
    G.state = 'matchEnd';
    if(cfg&&rotations[curMode().id])rememberFollowingArena(curMode().id,world.mapId);
    const won = G.score.blue > G.score.red;
    const draw=(cfg && isLone(cfg.id) && cfg.ties>=2)||G.score.blue===G.score.red;
    ui.banner(draw?'MATCH DRAW':won?'VICTORY':'DEFEAT', `${G.score.blue} — ${G.score.red}`, 0);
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
  if (on) {resetTouchModes();hideLoot();clearScope();closeBuyView();closeBayDance();lastHowlHud.closeCars();squadTools.closeOverlays();if(G.player)G.player._matchDance=false;}

  G.paused = on;
  if(on&&world.mapId==='friend')friendRainAudio(0);
  const weatherBtn=document.getElementById('btnFriendWeather');
  weatherBtn.hidden=!on||world.mapId!=='friend'||!world.friendWeather;
  if(!weatherBtn.hidden)weatherBtn.textContent='WEATHER: '+world.friendWeather.current.toUpperCase();
  document.getElementById('pausemenu').style.display = on ? 'flex' : 'none';
}

function backToMenu() {
  saltMode=null;
  aim.reset(); aim.hide();
  closeBuyView();clearCages();
  closeBayDance();lastHowlHud.reset();squadTools.reset();clearScope();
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
  if (saltMode || m.hangout || playlistFor(m.id) || TESTMODE || (m.br && BR_NO_BOTS)) return;
  const mode = m.br ? 'lasthowl' : m.id === 'duel' ? 'duel' : 'lonewolf';
  const name = (localStorage.getItem('ih_name') || 'HOWL').slice(0, 24);
  submitScore(name, mode, G.playerKills || 0);
}

function brEnd(won, place, draw=false) {
  resetTouchModes();
  if (G.state === 'matchEnd') return;
  G.state = 'matchEnd';
  G.placement = place;
  if (BR_NO_BOTS) ui.banner('TEST ENDED', 'No-bot run on ' + curMode().map, 0);
  else ui.banner(draw?'MATCH DRAW':won?'BOOYAH!':'PLACED #'+place,draw?'No teams left':won?'Last team standing on '+curMode().map:'Better luck next drop',0);
  if (won) playSound('victory', 0.7);
  boardSubmit();
  G._menuT = setTimeout(backToMenu, 6000);
}

function aliveCount(team) { return G.fighters.filter(f => f.team === team && f.alive).length; }

// ---------- damage ----------
function damageFighter(victim, amount, killer, head, source = 'combat') {
  if (!victim.alive || victim.downed || G.state !== 'live') return;
  if((G.arena?.id===CLASH||victim.approvedBR)&&victim.armor>0&&source!=='storm'&&!head){
    const saved=Math.min(victim.armor,amount*.25);victim.armor-=saved;amount-=saved;
  }
  if(amount>0)victim._damagedT=0.25;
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
    const canKnock = !isLone(curMode().id) && G.fighters.some(f => f !== victim && f.team === victim.team && f.alive && !f.downed);
    victim.knockCount = (victim.knockCount || 0) + 1;
    if (canKnock && (G.arena || victim.approvedBR || victim.knockCount < 3)) {
      victim.downed = true; victim.bleedOut = 20; victim.beingRevived = 0; victim._knocker = killer;
      if (victim.isPlayer) { resetTouchModes(); input.prone = false; if(G.items)G.items.healing=0; victim._healAction?.stop(); victim._healAction=null; }
      ui.killfeed(killer.name, killer.team, victim.name + ' · DOWN', victim.team, head);
      if (victim.isPlayer) { playSound('death', 0.6); ui.banner('YOU ARE DOWN', 'a teammate can still revive you', 2500); }
      victim._getUpT=0;
      if (victim.char) {
        const clip=A.clips.mx_knockdown?'mx_knockdown':'knockdown';
        playAnim(victim.char,clip,.14,true);
        if(clip==='mx_knockdown') victim.char.actions[clip].setEffectiveTimeScale(A.clips[clip].duration/1.1);
      }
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
  victim.char?.actions.combat_hurt?.stop();
  victim.char?.actions.self_bandage?.stop();
  victim.alive = false; victim.downed = false; victim.beingRevived = 0;
  if (victim.isPlayer) {resetTouchModes();drivenCar=null;engineLoop(false);brCarBtn.hidden=true;if(G.items)G.items.healing=0;victim._healAction?.stop();victim._healAction=null;}
  ui.killfeed(killer.name, killer.team, victim.name, victim.team, head);
  if(G.arena?.id===CLASH&&killer.arenaKey&&victim.team!==killer.team)wallet(G.arena,killer.arenaKey).kills++;
  if (killer.isPlayer) { playSound('kill', 0.6); G.playerKills = (G.playerKills || 0) + 1;
    if (G.squad && (curMode().arenaSet || world.cfg.arenaSet)) { G.squad.cash += SQUAD_ECON.killReward; ui.toast('+$' + SQUAD_ECON.killReward, 900); } }
  if (victim.isPlayer) { playSound('death', 0.6); ui.banner('ELIMINATED', 'watching your teammate', 0); }
  if (victim.char) {
    const clip = victim._wasDowned ? 'prone_death' : (Math.random() < 0.5 ? 'death_back' : 'rifle_death');
    victim.char.pendingPoseTime = 0;
    playAnim(victim.char, clip, 0.10, true);
    victim.deathRemaining = (victim.char.actions[clip]?.getClip().duration || 0.85) + 0.10;
  }
  if (curMode().br) addDeathLoot(victim);
  if (victim.isPlayer) ui.zoneTint(false);
  victim._wasDowned = false;
  // check round end
  if (isLastHowl(curMode().id)) G.brFinishDirty=true;
  else if (curMode().br) {
    if (victim.isPlayer) {
      const place = G.fighters.filter(f => f.alive && f.team !== 'blue').length + 1;
      brEnd(false, place);
    } else if (G.fighters.filter(f => f.alive && f.team !== 'blue').length === 0) brEnd(true, 1);
  }
  else checkTeamElim();
}

// a team with nobody left standing loses the round (downed fighters don't count)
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
  const modern=G.arena?.id===CLASH || isLastHowl(curMode().id);
  const need=modern?4:REVIVE_TIME, health=modern?30:REVIVE_HP;
  for(const f of G.fighters)f._damagedT=Math.max(0,(f._damagedT||0)-dt);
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
    if (d._proneT > 0) d._proneT -= dt;
    // Wait for the fall's one-shot to finish, then crawl in place until revive.
    const downChar=d.char;
    if(A.clips.mx_down_crawl&&downChar&&(downChar.current==='mx_knockdown'||downChar.current==='knockdown')) {
      const fall=downChar.actions[downChar.current];
      if(fall?.paused&&fall.time>=fall.getClip().duration-.001) {
        playAnim(downChar,'mx_down_crawl',.25);
        downChar.actions.mx_down_crawl.setEffectiveTimeScale(1.4);
      }
    }
    let rev = null, best = REVIVE_RANGE;
    for (const f of G.fighters) {
      if (f === d || f.team !== d.team || !f.alive || f.downed || (modern&&f._damagedT>0)) continue;
      const dist = f.pos.distanceTo(d.pos);
      if (dist < best && f.mover && Math.hypot(f.mover.vel.x, f.mover.vel.z) < 0.4) { best = dist; rev = f; }
    }
    if (rev) {
      if(d._reviver!==rev){d.beingRevived=0;d._reviver=rev;}
      d.beingRevived += dt;
      rev._reviving = true;
      if (d.beingRevived >= need) {
        d.downed = false; d.beingRevived = 0; d.hp = health;
        playSound('equip', 0.6);
        ui.killfeed(rev.name, rev.team, d.name + ' · REVIVED', d.team, false);
        if(d.char && A.clips.mx_get_up){
          d._getUpT=1.0;
          playAnim(d.char,'mx_get_up',.18,true);
          d.char.actions.mx_get_up.setEffectiveTimeScale(A.clips.mx_get_up.duration/d._getUpT);
        } else if(d.char) playAnim(d.char,'revive',.2,true);
        if (d.isPlayer) ui.banner('BACK UP', rev.name + ' picked you up', 1800);
      }
    } else {d.beingRevived=0;d._reviver=null;}
    // player-facing hints
    if (d.isPlayer) {
      ui.hint('DOWN · ' + Math.ceil(d.bleedOut) + (d.beingRevived > 0 ? ' · BEING REVIVED ' + Math.ceil(need - d.beingRevived) : ' — a teammate can revive you'), 800);
      hintShown = true;
    } else if (rev && rev.isPlayer) {
      ui.hint('REVIVING ' + d.name + ' · ' + Math.ceil(need - d.beingRevived) + ' — STAY STILL', 800);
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
  const wimg = gunArt;
  const cnt = w => (w.def.mag === 0 ? '—' : (Number.isFinite(w.reserve) ? `${w.ammo} / ${w.reserve}` : `${w.ammo}`));
  for (const slot of p.slots ? [p.activeSlot, ...SLOTS.filter(k => k !== p.activeSlot)] : []) {
    const w = p.slots[slot]; if (!w) continue;
    rows.push({img: wimg(w.id), name: w.def.name + (slot === p.activeSlot ? ' · IN HAND' : ''), count: cnt(w), drop: w.id === 'fists' ? null : 'gun:' + slot, canDrop: w.id !== 'fists'});
  }
  rows.push({ img:hudArt('medkit'), round:1, name:'MEDKIT', count:'x'+it.kits, drop: p.ammoPool ? 'kit' : null, canDrop: !!p.ammoPool && it.kits>0 });
  if (p.ammoPool) rows.push({img:hudArt('wall'),round:1,name:'GLOO WALL',count:'x'+it.walls,drop:'wall',canDrop:it.walls>0});
  for (const k of NADE_KINDS) rows.push({ img:nadeArt(k), round: 1, name: NADE_INFO[k].name, count: 'x' + it.nades[k], drop: 'nade:' + k, canDrop: it.nades[k] > 0 });
  const w = p.weapon;
  if (p.ammoPool) {
    for (const [type, n] of Object.entries(p.ammoPool)) {
      if (n > 0 || Object.values(p.slots || {}).some(x => x?.ammoType === type)) rows.push({ img: ammoArt(type), round: 1, name: AMMO[type].label, count: 'x' + n, drop: 'ammo:' + type, canDrop: n > 0 });
    }
  } else if (w?.ammoType && Number.isFinite(w.reserve)) rows.push({ img: ammoArt(w.ammoType), round: 1, name: w.def.name + ' AMMO', count: 'x' + w.reserve, drop: 'ammo', canDrop: w.reserve > 0 });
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
  // a weapon picked up before its model has loaded would otherwise be fitted with
  // whatever the fallback returns; pull the asset in and re-fit once it lands
  if(!isLoaded(id)) ensureKeys([id],{silent:true}).then(()=>{ if(p.weapon&&p.weapon.id===id) reattachHandWeapon(p); }).catch(()=>{});
  if (details?.ammo != null) w.ammo = details.ammo;
  if (p.ammoPool) {
    w.ammoPool = p.ammoPool;
    if (!canCarryWeapon(p,G.items,slot,w)) { ui.toast('BACKPACK FULL', 900); return false; }
  }
  else if (details?.reserve != null) w.reserve = details.reserve;
  dropWeapon(p.slots[slot], pos, true);
  p.slots[slot] = w;
  if (p.activeSlot === slot || (p.approvedBR&&p.activeSlot==='melee'&&type!=='melee')) equipSlot(p, slot, false);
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
    const authored=w.id==='axe'?'mx_axe_swing':w.id==='knife'?'mx_stab':null;
    p._meleeClip = w.id==='fists'?'punch_combo':(authored&&A.clips[authored])?authored:'melee_attack';
    p._meleeT = p._meleeClip===authored ? w.def.cycle : Math.min(w.def.cycle,.5);
    p._meleePlayback=p._meleeT;
    // Hold the swing pose for the clip's own length even when the hit window is
    // shorter, so the animation is never chopped mid-swing.
    p._meleeHold=Math.max(p._meleeT, A.clips[p._meleeClip]?.duration || 0);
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
  p._shotVisualSeq=(p._shotVisualSeq||0)+1;
  if(garagePeek(p)) p._peekShot=0.13;
  camera.getWorldPosition(shotOrigin);
  camera.getWorldDirection(shotDir);

  // Single aim-assist path: aim-assist.js pulled the view each frame (step).
  // Keep our world hitscan + spread/recoil; no second correction on the shot.
  window.__lastAssist = aim.state.locked ? { locked: true, lift: aim.state.lift } : null;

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
const lobby = { scene: null, cam: null, char: null, pet: null, petBaseY: 0, guests:[], project:new THREE.Vector3(), stage: null, car: null, carId: null, carSkin: null, showcase: null, rackGuns: [] };
let lobbyZoom = null;
let lobbyWheel = null;

// ---- lobby animation wheel: pet idle clips + player/pet pick wheels (2026-12-28) ----
// Fares: pets do a random animation from what the game already has every ~30 s
// (once, then back to idle), tapping the pet or the operative opens a radial
// icon-only wheel (max 12 slices, close button in the middle), a slice makes
// them perform it, and the pet wheel keeps a small PETS button for swapping.
const LOBBY_WHEEL_ICON = 'builds/304-melee-grip-dl/icons/wheel/';
// Each pet wheel lists only the clips its own GLB carries (same filter as the
// renderer: T-pose and the redundant DieLoop skipped). Names match the rendered
// icon files in icons/wheel/.
const LOBBY_PET_CLIP_ICONS = {
  pet_carrot: ['pet-carrot-1', 'pet-carrot-2'],
  pet_leminha: ['pet-leminha-idle'],
  pet_puppy: ['pet-puppy-walk', 'pet-puppy-run', 'pet-puppy-idle-lay-down', 'pet-puppy-idle-energetic'],
  pet_doberman: ['pet-doberman-walk', 'pet-doberman-sniff', 'pet-doberman-run', 'pet-doberman-restless', 'pet-doberman-ready', 'pet-doberman-idle', 'pet-doberman-hit', 'pet-doberman-getup', 'pet-doberman-die', 'pet-doberman-barking', 'pet-doberman-bark', 'pet-doberman-attack'],
};
const LOBBY_PET_SKIP_CLIP = /tpose|t_pose|^HoundALL_DieLoop$/i;
function lobbyPetClipLabel(name, index) {
  const raw = String(name || '').replace(/^[^|]*\|/, '').replace(/[A-Za-z0-9]+ALL_/i, '')
    .replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').trim();
  if (!raw || /^armature ?action$/i.test(raw)) return 'Idle';
  if (/^animation \d+$/i.test(raw)) return 'Animation ' + (index + 1);
  return raw;
}
function lobbyPetClipIcon(modelKey, index) {
  const names = LOBBY_PET_CLIP_ICONS[modelKey] || [];
  const base = names[index] || `${String(modelKey || 'pet').replace(/^pet_/, 'pet-')}-${index + 1}`;
  return `${LOBBY_WHEEL_ICON}${base}.webp`;
}
function lobbyDanceEntries() {
  const out = [];
  for (const id of BAY_DANCE_IDS) {
    const meta = BAY_DANCE_ICONS[id];
    out.push({ id, kind: 'bay', name: meta ? meta[0] : id, icon: `builds/304-melee-grip-dl/icons/hud/emote-${id}.webp` });
  }
  for (const [id, name] of MUSE_DANCES) {
    out.push({ id, kind: 'muse', name, icon: `${LOBBY_WHEEL_ICON}muse-${id.replace(/^muse_/, '')}.webp` });
  }
  return out.slice(0, 12); // Fares: 12 slices at most
}
function lobbyPetEntries() {
  return lobby.petAnim ? lobby.petAnim.entries.slice(0, 12) : [];
}
function setupLobbyPetAnim(pet, modelKey, inner, norm) {
  const gltf = A.gltf[modelKey];
  const rawClips = (gltf && gltf.animations) || [];
  const clips = [];
  for (const clip of rawClips) {
    if (!clip || !(clip.duration > 0)) continue;
    if (LOBBY_PET_SKIP_CLIP.test(String(clip.name || ''))) continue;
    if (!clips.includes(clip)) clips.push(clip);
  }
  let baseClip = null, baseScore = -1;
  for (const clip of clips) {
    const n = String(clip.name || '').toLowerCase();
    let sc = -1;
    if (n.includes('idleenergetic')) sc = 10;
    else if (/_idle$/.test(n) || /hounds?idle/.test(n)) sc = 9;
    else if (n.includes('idle') && !n.includes('lay')) sc = 7;
    else if (n.includes('idle')) sc = 3;
    if (sc > baseScore) { baseScore = sc; baseClip = clip; }
  }
  if (!baseClip && clips.length) baseClip = clips[0];
  const mixer = new THREE.AnimationMixer(inner);
  const actions = new Map();
  const actionFor = (clip) => {
    let a = actions.get(clip);
    if (!a) { a = mixer.clipAction(clip); actions.set(clip, a); }
    return a;
  };
  let baseAction = null;
  if (baseClip) {
    baseAction = actionFor(baseClip);
    baseAction.setLoop(THREE.LoopRepeat, Infinity);
    baseAction.clampWhenFinished = false;
    baseAction.play();
  }
  // Only this pet's own GLB clips go in its wheel; no shared procedural moves.
  const entries = clips.slice(0, 12).map((clip, i) => ({
    id: 'clip-' + i, kind: 'clip', clip,
    name: lobbyPetClipLabel(clip.name, i),
    icon: lobbyPetClipIcon(modelKey, i),
  }));
  const pa = {
    modelKey, mixer, actions, baseAction, baseClip, activeAction: null,
    inner, height: (pet.userData.lobbyBox && pet.userData.lobbyBox.y1) || 0.45,
    entries, timer: 25 + Math.random() * 15, lastId: null,
  };
  mixer.addEventListener('finished', (e) => {
    if (lobby.petAnim !== pa || pa.activeAction !== e.action) return;
    pa.activeAction = null;
    if (pa.baseAction) {
      pa.baseAction.enabled = true;
      pa.baseAction.play();
      pa.baseAction.crossFadeFrom(e.action, 0.28, false);
    } else {
      e.action.stop();
    }
    pa.timer = 25 + Math.random() * 15;
  });
  lobby.petAnim = pa;
}
function playLobbyPetClip(pa, entry) {
  if (pa.activeAction) { pa.activeAction.stop(); pa.activeAction = null; }
  const a = pa.actions.get(entry.clip) || pa.mixer.clipAction(entry.clip);
  pa.actions.set(entry.clip, a);
  a.reset();
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.enabled = true;
  a.setEffectiveTimeScale(1);
  a.setEffectiveWeight(1);
  a.play();
  if (pa.baseAction) a.crossFadeFrom(pa.baseAction, 0.2, false);
  pa.activeAction = a;
  pa.lastId = entry.id;
}
function playLobbyPetEntry(entry) {
  const pa = lobby.petAnim;
  if (!pa || !entry) return;
  if (entry.kind === 'clip' && entry.clip) {
    if (entry.clip === pa.baseClip) {
      if (pa.activeAction) { pa.activeAction.stop(); pa.activeAction = null; }
      if (pa.baseAction) {
        pa.baseAction.reset();
        pa.baseAction.setLoop(THREE.LoopRepeat, Infinity);
        pa.baseAction.enabled = true;
        pa.baseAction.setEffectiveWeight(1);
        pa.baseAction.play();
      }
    } else {
      playLobbyPetClip(pa, entry);
    }
  }
  pa.timer = 25 + Math.random() * 15;
}
function triggerRandomLobbyPetAnim(pa) {
  const pool = pa.entries.filter((e) => e.clip !== pa.baseClip && e.id !== pa.lastId);
  if (!pool.length) return;
  playLobbyPetEntry(pool[Math.floor(Math.random() * pool.length)]);
}
function stepLobbyPetAnim(dt) {
  const pa = lobby.petAnim;
  if (!pa) return;
  pa.mixer.update(dt);
  if (!pa.activeAction) {
    pa.timer -= dt;
    if (pa.timer <= 0) {
      const busy = (lobbyWheel && lobbyWheel.isOpen()) || (lobbyZoom && lobbyZoom.active);
      if (!busy) triggerRandomLobbyPetAnim(pa);
      else pa.timer = 1.5;
    }
  }
}
async function playLobbyDanceEntry(entry) {
  if (!entry) return;
  audioUnlock();
  const key = 'bay_dance_' + entry.id;
  try {
    if (!isLoaded(key)) {
      const ok = await ensureKeys([key], { silent: true, onProgress: () => {}, title: 'DANCE' });
      if (!ok) { ui.toast('COULD NOT LOAD DANCE', 1400); return; }
    }
    if (G.state !== 'menu') return;
    const clip = A.gltf[key] && A.gltf[key].animations && A.gltf[key].animations[0];
    if (!clip || !lobby.char) { ui.toast('DANCE UNAVAILABLE', 1200); return; }
    const actName = 'dance:' + clip.name;
    if (lobby.char.current === actName) { lobby.char.actions[actName]?.stop(); lobby.char.current = null; }
    playDance(lobby.char, clip, true);
  } catch (e) {
    console.warn('[lobby dance]', e);
    ui.toast('COULD NOT LOAD DANCE', 1400);
  }
}

// menu scene = the Frostline Bay hangar from editor/lobby-pally.html, built by
// lobby-scene.js. If that stage ever fails to build, the old backdrop takes over.
function buildLobbyScene() {
  const s = new THREE.Scene();
  lobby.scene = s;
  lobby.cam = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.25, 340);
  try {
    lobby.stage = createLobbyStage(s, { renderer, lowShadow: PERF_SHADOW_Q, lowEnv: PERF_ENV_OFF_Q, lowFx: PERF_LOWFX_Q });
    // the stage's contact shade doubles as the party guests' shadow source
    lobby.partyShadow = lobby.stage.shadow;
  } catch (err) {
    console.warn('[lobby] hangar stage failed to build, using the old menu backdrop', err);
    lobby.stage = null;
    buildLobbyBackdrop(s);
  }
}

// the pre-hangar menu backdrop (jungle photo, falling leaves, studio lights)
function buildLobbyBackdrop(s) {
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
  s.add(shadow); lobby.partyShadow = shadow;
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
}

// ---- rank badge on the lobby podium (per-mode; see ranks.js) ----
// The podium stayed free for it (PZ 4.2, the operative stands on the wolf emblem).
let rankRoot = null, rankShown = null;
const RANK_BADGE_HEIGHT = 0.95; // metres tall, standing on the podium top
const RANK_BADGE_OFFSET_X = 1.8; // metres right of podium centre, so the operative does not hide the badge from the menu camera
function lobbyRankTier() { return resolveRank(G.sel.mode); }
async function stageRankBadge() {
  const tier = lobbyRankTier();
  ui.setRank(tier);
  if (!lobby.stage || !lobby.scene) return;
  if (rankRoot && rankShown === tier) return;
  const key = 'rank_' + tier;
  if (!isLoaded(key)) {
    const ok = await ensureQuiet([key]);
    if (!ok || lobbyRankTier() !== tier) return;
  }
  const src = A.gltf[key];
  if (!src || !src.scene) return;
  if (rankRoot) { lobby.scene.remove(rankRoot); rankRoot = null; }
  const root = src.scene.clone(true);
  root.name = 'lobby-rank-' + tier;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; o.receiveShadow = true; // static shadow map is baked before the badge arrives
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if (m) { m.envMapIntensity = 1.2; m.needsUpdate = true; }
  });
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  root.scale.setScalar(RANK_BADGE_HEIGHT / Math.max(0.001, size.y));
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  const pod = lobby.stage.podium; // { x: 0, y: 0.28, z: 4.2 }
  root.position.x += pod.x + RANK_BADGE_OFFSET_X - c.x;
  root.position.z += pod.z - c.z;
  root.position.y += (pod.y - 0.005) - box.min.y; // base sits on the podium top
  root.rotation.y = 0; // relief faces +Z, toward the menu camera
  lobby.scene.add(root);
  rankRoot = root; rankShown = tier;
}

// ---- player's car on the bay turntable (default corvette; ?carmodel= and ?car= for tests) ----
const LOBBY_CAR_MODELS = ['corvette', 'gtr', 'monster', 'truck70'];
const LOBBY_CAR_MODEL_QUERY = (URLQ.get('carmodel') || '').toLowerCase();
let LOBBY_CAR_SKIN_QUERY = (URLQ.get('car') || '').toLowerCase();
function ownedLobbyCarId() {
  if (LOBBY_CAR_MODELS.includes(LOBBY_CAR_MODEL_QUERY)) return LOBBY_CAR_MODEL_QUERY;
  const owned = ownedCars();
  return owned.length ? owned[0].id : 'corvette';
}
function lobbyCarSkinId() {
  const wanted = LOBBY_CAR_SKIN_QUERY || G.sel.carSkin || lobby.carSkin || null;
  return resolveStarterCarSkin(wanted).id;
}

// ---- lobby rack showcase, pet and car rebuild helpers ----
// Each helper swaps one item in place so the lobby zoom panel updates the
// displayed item without rebuilding the whole menu scene; old copies dispose.
const RACK_SLOTS = [[4.552, 3.12, 3.219], [4.552, 2.44, 3.219], [4.552, 1.76, 3.219]];
const RACK_SHOWCASE_GUNS = ['ak47', 'm4a1', 'awm'];
function rackSkinFor(id) {
  const chosen = G.sel.skinByWeapon?.[id];
  return approvedSkinFor(chosen, id) ? chosen : null;
}
function clearShowcase() {
  for (const g of lobby.rackGuns) if (g.model) releaseApprovedSkin(g.model);
  lobby.rackGuns.length = 0;
  if (lobby.showcase) { lobby.showcase.removeFromParent(); lobby.showcase = null; }
}
function makeRackGun(id, i, show) {
  const src = A.weapons && A.weapons[id];
  if (!src) return null;
  const m = src.clone(true);
  m.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const box = new THREE.Box3().setFromObject(m);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  m.position.sub(c);
  const pivot = new THREE.Group();
  pivot.add(m);
  const s = 1.05 / Math.max(size.x, size.y, size.z);
  m.scale.setScalar(s);
  m.position.multiplyScalar(s);
  // armory wall rack slots: rack matrix (4.65, 2.44, 3.0) ry -0.42, slots local (0, +0.68/0/-0.68, 0.24)
  pivot.position.set(RACK_SLOTS[i][0], RACK_SLOTS[i][1], RACK_SLOTS[i][2]);
  pivot.rotation.set(0, i === 1 ? 2.7216 : 1.1508, 0); // M4A1 model points along Z, turn it to lie along the rack like the AK
  pivot.scale.setScalar(1); // AWM is a full rifle, same length class as the AK/M4
  show.add(pivot);
  const entry = { id, pivot, model: m, skin: null };
  const skin = rackSkinFor(id);
  if (skin) {
    entry.skin = skin;
    prepareApprovedSkin(skin).then((ok) => {
      if (!ok || !lobby.rackGuns.includes(entry) || entry.model !== m) return;
      applyApprovedSkin(m, skin, id, lobby.cam);
    }).catch(() => {});
  }
  return entry;
}
function buildShowcase(charAnchor) {
  clearShowcase();
  if (!lobby.stage || !charAnchor) return;
  const show = new THREE.Group();
  show.name = 'lobby-showcase';
  lobby.scene.add(show);
  lobby.showcase = show;
  const haveAll = RACK_SHOWCASE_GUNS.every((id) => A.weapons && A.weapons[id]);
  if (!haveAll) {
    ensureKeys(RACK_SHOWCASE_GUNS, { silent: true }).then(() => {
      if (lobby.showcase === show) menuScene();
    }).catch(() => {});
    return;
  }
  RACK_SHOWCASE_GUNS.forEach((id, i) => {
    const entry = makeRackGun(id, i, show);
    if (entry) lobby.rackGuns.push(entry);
  });
}
function refreshRackGun(id) {
  const i = RACK_SHOWCASE_GUNS.indexOf(id);
  if (i < 0 || !lobby.showcase) return;
  const old = lobby.rackGuns.find((g) => g.id === id);
  if (old) {
    if (old.model) releaseApprovedSkin(old.model);
    old.pivot.removeFromParent();
    const idx = lobby.rackGuns.indexOf(old);
    if (idx >= 0) lobby.rackGuns.splice(idx, 1);
  }
  const entry = makeRackGun(id, i, lobby.showcase);
  if (entry) lobby.rackGuns.push(entry);
}
// ---- lobby pet sizing (2026-12-28) ----
// Pets are cloned with SkeletonUtils so a skinned pet (puppy, doberman, the
// leminha snail) binds to its OWN cloned bones: a plain clone(true) keeps the
// source skeleton, so the skinned body rendered at the source bones' origin
// (huge for the two dogs, body missing on the snail) and ignored the pet
// transform. Each pet is then sized from its own bound box to a lobby
// envelope (<= 0.8 m tall, <= 0.9 m footprint), base on the pad, centred.
// Nibbles (carrot) is the exception: it keeps its pre-refit size (longest
// side 0.42 m) and only the oversized skinned pets are pulled down.
const PET_LOBBY_MAX_H = 0.8;
const PET_LOBBY_MAX_FOOT = 0.9;
// Nibbles (carrot) keeps its old 0.42 m size (Fares: the only pet that
// already looked normal). Only the oversized skinned pets (leminha, puppy,
// doberman) get pulled down to the lobby envelope.
const PET_CARROT_SIZE = 0.42;
const petNormCache = new Map();
function petLobbyNorm(modelKey) {
  if (petNormCache.has(modelKey)) return petNormCache.get(modelKey);
  const gltf = A.gltf[modelKey];
  const src = gltf && gltf.scene;
  if (!src) return null;
  const probe = skClone(src);
  probe.position.set(0, 0, 0); probe.rotation.set(0, 0, 0); probe.scale.set(1, 1, 1);
  probe.updateMatrixWorld(true);
  probe.traverse((o) => {
    if (o.isSkinnedMesh) { o.boundingBox = null; o.boundingSphere = null; }
  });
  const box = new THREE.Box3().setFromObject(probe);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const h = Math.max(size.y, 1e-3);
  const foot = Math.max(size.x, size.z, 1e-3);
  const s = modelKey === 'pet_carrot'
    ? PET_CARROT_SIZE / Math.max(size.x, size.y, size.z, 1e-3)
    : Math.min(PET_LOBBY_MAX_H / h, PET_LOBBY_MAX_FOOT / foot);
  const norm = { s, cx: center.x, minY: box.min.y, cz: center.z, h: size.y, w: size.x, d: size.z };
  petNormCache.set(modelKey, norm);
  return norm;
}
function refreshLobbyPet() {
  if (!lobby.scene) return;
  if (lobby.petAnim) { if (lobby.petAnim.mixer) lobby.petAnim.mixer.stopAllAction(); lobby.petAnim = null; }
  if (lobby.pet) { lobby.pet.removeFromParent(); lobby.pet = null; }
  const charAnchor = lobby.stage ? lobby.stage.anchorPos('character') : null;
  const petAnchor = lobby.stage ? lobby.stage.anchorPos('pet') : null;
  const petDef = PETS.find(pt => pt.id === G.sel.pet);
  if (petDef && petDef.model && A.gltf[petDef.model]) {
    const src = A.gltf[petDef.model].scene;
    const norm = petLobbyNorm(petDef.model);
    const inner = skClone(src);
    inner.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.frustumCulled = false; // skinned bounds are bind-pose; never cull a posing pet
      if (o.isSkinnedMesh) { o.boundingBox = null; o.boundingSphere = null; }
    });
    if (norm) {
      inner.scale.multiplyScalar(norm.s);
      inner.position.set(-norm.cx * norm.s, -norm.minY * norm.s, -norm.cz * norm.s);
    }
    const pet = new THREE.Group();
    pet.name = 'lobby-pet';
    if (norm) pet.userData.lobbyBox = { hx: (norm.w * norm.s) * 0.5, y0: 0, y1: norm.h * norm.s, hz: (norm.d * norm.s) * 0.5 };
    pet.add(inner);
    // on the pet pad in the bay; on the old backdrop, left of the character
    if (petAnchor && charAnchor) pet.position.set(charAnchor.x + 1.05, petAnchor.y, charAnchor.z - 0.75);
    else if (petAnchor) pet.position.set(petAnchor.x, petAnchor.y, petAnchor.z);
    else pet.position.set(-0.95, 0, 0.3);
    pet.updateMatrixWorld(true);
    lobby.petBaseY = pet.position.y; lobby.petBaseX = pet.position.x;
    lobby.scene.add(pet);
    lobby.pet = pet; lobby.petBaseScale = pet.scale.clone();
    setupLobbyPetAnim(pet, petDef.model, inner, norm);
  }
}
function refreshLobbyCar() {
  if (!lobby.scene) return;
  const carAnchor = lobby.stage && lobby.stage.anchors ? lobby.stage.anchors.car : null;
  if (!carAnchor) return;
  if (lobby.car) { disposeLobbyCar(lobby.car); lobby.car = null; }
  const carId = ownedLobbyCarId();
  const key = 'car_' + carId;
  const skinId = lobbyCarSkinId();
  lobby.carId = carId; lobby.carSkin = skinId;
  const placeCar = () => {
    if (!lobby.scene || !carAnchor.parent) return;
    const src = A.gltf[key];
    if (!src || !src.scene) return;
    if (lobby.car) { disposeLobbyCar(lobby.car); lobby.car = null; }
    const car = makeLobbyCar(src.scene, key, { carId, skinId });
    car.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    car.position.set(0, -0.018, 0); // tyres sit on the turntable plate, 1.8 cm below the anchor origin
    carAnchor.add(car);
    lobby.car = car;
  };
  if (isLoaded(key)) placeCar();
  else ensureQuiet([key]).then((ok) => { if (ok && G.state === 'menu') menuScene(); }).catch(() => {});
}

function menuScene() {
  if (lobbyWheel) lobbyWheel.close();
  if (lobbyZoom) lobbyZoom.cancel();
  // (re)spawn the lobby character + pet from current selection
  const charAnchor = lobby.stage ? lobby.stage.anchorPos('character') : null;
  const petAnchor = lobby.stage ? lobby.stage.anchorPos('pet') : null;
  if (lobby.char) lobby.scene.remove(lobby.char.group);
  lobby.char = makeCharacter(G.sel.op);
  if (charAnchor) lobby.char.group.position.copy(charAnchor); // on the podium
  else lobby.char.group.position.set(0, 0, 0);
  lobby.char.group.rotation.y = 0; // model faces +Z, toward the camera
  lobby.scene.add(lobby.char.group);
  // the sun's shadow map is baked once for the static hangar: animated lobby
  // extras keep their blob contact shadows and cast nothing dynamic
  lobby.char.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  // generous pick box for the lobby-wheel tap on the operative (w x h x d)
  lobby.char.group.userData.lobbyBox = { hx: 0.42, y0: 0, y1: 1.82, hz: 0.42 };
  // a chosen lobby dance plays one full cycle, then the operative settles back to idle
  lobby.char.mixer.addEventListener('finished', (e) => {
    if (!lobby.char || !e.action) return;
    if (lobby.char.current && lobby.char.current.startsWith('dance:') && e.action === lobby.char.actions[lobby.char.current]) {
      playAnim(lobby.char, idleClip());
    }
  });
  playAnim(lobby.char, idleClip());
  // like the original lobby: no gun in hand here; weapons show in-match only
  attachPack(lobby.char, G.sel.pack);

  refreshLobbyPet();
  // ---- player's car on the turntable (child of anchor_car -> spin, so it turns with the pad) ----
  refreshLobbyCar();
  // ---- lobby showcase: three best guns standing on the rack in local coordinates ----
  buildShowcase(charAnchor);
  refreshGuestStage();
  void stageRankBadge();
  if (lobby.stage && lobby.stage.bakeShadow) lobby.stage.bakeShadow();
}

function refreshGuestStage(){
  if(!lobby.scene)return;
  const labels=document.getElementById('party-stage-names'); labels.replaceChildren();
  for(const g of lobby.guests){g.char.group.removeFromParent();g.pet?.removeFromParent();g.shadow.removeFromParent();g.char.mixer.stopAllAction();}
  document.getElementById('menu').classList.toggle('party-filled',G.party.length>0);
  lobby.localLabel=null;
  if(G.party.length){lobby.localLabel=document.createElement('span');lobby.localLabel.textContent='YOU';labels.append(lobby.localLabel);}
  lobby.guests=G.party.map((member)=>{
    // Render the selected operative when loaded. Local review guests fall back to Gold.
    const op=resolveOperative(member.op).id;
    const char=makeCharacter(isLoaded(op)?op:DEFAULT_OP); char.group.rotation.y=0;
    playAnim(char,idleClip());lobby.scene.add(char.group);
    const pet=lobby.pet?skClone(lobby.pet):null;
    if(pet){pet.traverse((o)=>{if(o.isMesh)o.frustumCulled=false;});lobby.scene.add(pet);}
    const shadow=lobby.partyShadow.clone();lobby.scene.add(shadow);
    const label=document.createElement('span'); label.textContent=member.name;labels.append(label);
    return {char,pet,shadow,label};
  });
}

function lobbyFrame(dt) {
  if (lobby.stage) {
    stepLobbyPetAnim(dt);
    const zoom = lobbyZoom ? lobbyZoom.frame(dt) : null;
    lobby.stage.frame(dt, { lobby, G, renderer, zoom });
    return;
  }
  gameMotion('lobby')?.lobbyFrame(dt,{THREE,lobby,G,playlistFor,updateLeaves,renderer});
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
      extra=j<13?{kind:'wall',count:3}:j<18?{kind:'kit',count:1}:isLastHowl(curMode().id)?{kind:'armor',count:1}:{kind:'nade',id:NADE_KINDS[j%3],count:1};
      const source=extra.kind==='wall'?A.gltf.wall?.scene:extra.kind==='kit'?A.gltf.ammo_pistol?.scene:extra.kind==='armor'?A.gltf.ammo_heavy?.scene:A.gltf.nade?.scene;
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
const brCars=[];let drivenCar=null, calledCar=null, carCallRequest=null;
const brCarBtn=document.getElementById('brcar');
brCarBtn.onclick=()=>{input.vehiclePressed=true;};
function clearBRCars(){for(const c of brCars){disposeParkedVisual(c);c.mesh.removeFromParent();}brCars.length=0;drivenCar=calledCar=null;carCallRequest=null;engineLoop(false);brCarBtn.hidden=true;}
async function callOwnedCar(id){
  if(!owns('car',id)||!canUseLastHowlControl()||carCallRequest)return;
  const key='car_'+id, scene=world.scene, p=G.player, request={};carCallRequest=request;
  try{
    if(!isLoaded(key)&&!await ensureKeys([key],{title:id.toUpperCase()+' · OWNED CAR'}))return;
    if(request!==carCallRequest||scene!==world.scene||p!==G.player||!canUseLastHowlControl()||!owns('car',id))return;
    const source=A.gltf[key]?.scene;if(!source){ui.toast('CAR NOT AVAILABLE');return;}
    const origin=p.pos.clone().add(new THREE.Vector3(0,.85,0));
    let spot=null;
    parking: for(const range of [6,8,10])for(const offset of [0,1,-1,2,-2,3,-3,4]){
      const a=p.yaw+offset*Math.PI/4, dir=new THREE.Vector3(-Math.sin(a),0,-Math.cos(a));
      if(rayHit(origin,dir,range+1.2))continue;
      const dest=p.pos.clone().addScaledVector(dir,range);
      const y=groundAt(dest.x,dest.z,p.pos.y+2,5);
      if(y==null||Math.abs(y-p.pos.y)>1.4||!spawnClear(dest.x,y,dest.z))continue;
      dest.y=y;
      if(brCars.some(c=>c!==calledCar&&c.mesh.position.distanceTo(dest)<5)||G.fighters.some(f=>f.alive&&f.pos.distanceTo(dest)<3))continue;
      for(const yaw of [a,a+Math.PI/2]){
        const footing=carFooting(dest.x,dest.z,y,yaw);if(!footing)continue;
        const probe=dest.clone().add(new THREE.Vector3(0,.75,0));
        if([0,Math.PI/2,Math.PI,Math.PI*1.5].some((delta,i)=>rayHit(probe,new THREE.Vector3(-Math.sin(yaw+delta),0,-Math.cos(yaw+delta)),i%2?1.4:2.7)))continue;
        spot={dest,yaw,footing};break parking;
      }
    }
    if(!spot){ui.toast('NO ROOM TO CALL YOUR CAR. MOVE TO OPEN GROUND.',2000);return;}
    if(calledCar?.key===key){calledCar.yaw=spot.yaw;calledCar.speed=0;calledCar.mesh.position.copy(spot.dest);}
    else{
      const next=makeCar(source,spot.dest,spot.yaw,key);
      if(calledCar){disposeParkedVisual(calledCar);calledCar.mesh.removeFromParent();const i=brCars.indexOf(calledCar);if(i>=0)brCars.splice(i,1);}
      calledCar=next;brCars.push(next);
    }
    setCarFooting(calledCar,spot.footing);ui.toast('CAR CALLED',1300);
  } finally {if(carCallRequest===request)carCallRequest=null;}
}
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
const lastHowlHud=setupLastHowlHud({cars:ownedCars,canUse:canUseLastHowlControl,pause:()=>togglePause(true),settings:()=>{togglePause(true);G.settingsHook?.();},dance:()=>{audioUnlock();showBayDance(true);},call:callOwnedCar,toast:(...a)=>ui.toast(...a),rank:()=>ui.rankTier});
function mapGroundPoint(x,z){
  const a=world.cfg?.arena;if(!a||x<a.x0||x>a.x1||z<a.z0||z>a.z1)return null;
  const y=groundAt(x,z,135,190);return y==null?null:new THREE.Vector3(x,y,z);
}
function squadViewTarget(x,y,terrainKind){
  const rect=renderer.domElement.getBoundingClientRect();if(!rect.width||!rect.height||G.state!=='live'||G.paused)return null;
  const rc=new THREE.Raycaster();camera.updateMatrixWorld();rc.setFromCamera(new THREE.Vector2((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height),camera);
  const {origin,direction}=rc.ray, collision=rayHit(origin,direction,175);let best=collision?.distance??175, target=null;
  function candidate(pos,radius,kind,yOffset=0){
    const p=pos.clone();p.y+=yOffset;const along=p.clone().sub(origin).dot(direction);
    if(along<.4||along>best+.32||rc.ray.distanceSqToPoint(p)>radius*radius)return;
    if(best>along||!target){best=along;target={position:pos.clone(),kind};}
  }
  for(const row of [...crates,...deathLoot,...(G.drops||[])]){
    const item=row.entries?.find(e=>e.count>0);if(!item)continue;
    candidate(row.pos,.76,({gun:'gun',ammo:'ammo',armor:'armor',kit:'kit',wall:'wall',nade:'nade'})[item.kind]||'loot',.48);
  }
  for(const c of brCars)candidate(c.mesh.position,1.5,'car',.52);
  for(const f of G.fighters)if(f.alive&&f!==G.player)candidate(f.pos,f.downed?.66:.74,f.team!==G.player.team?'enemy':f.downed?'down':'ally',f.downed?.42:.85);
  if(target)return target;
  if(!collision)return null;
  const pos=collision.point, type=terrainKind(pos.x,pos.z),n=(collision.object.name+' '+collision.object.parent?.name);
  const kind=type==='house'||/house|building|tunnelportal/i.test(n)?'house':type||(/wall|stone|rock/i.test(n)?'cover':'place');
  return {position:pos.clone(),kind};
}
const squadTools=setupSquadTools({worldMap:'builds/304-melee-grip-dl/local-art/new-island-tactical.webp',pickWorld:squadViewTarget,groundPoint:mapGroundPoint,camera});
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
          p.mover.pos.copy(dest).y=y;p.mover.vel.set(0,0,0);p.pos.copy(p.mover.pos);p.char.group.visible=true;c.speed=0;showParkedVisual(c,true);drivenCar=null;engineLoop(false);break;
        }
      }
      if(drivenCar)ui.toast('NO ROOM TO EXIT',800);
    } else if(nearby){showParkedVisual(nearby,false);drivenCar=nearby;p.mover.vel.set(0,0,0);input.fire=false;input.ads=false;resetTouchModes();engineLoop(true, .3);}
  }
  input.vehiclePressed=false;brCarBtn.hidden=!(nearby||drivenCar);
  swapHudState(brCarBtn,drivenCar?'exit-car':'drive');
  const driveLabel=brCarBtn.querySelector('span');const caption=drivenCar?'EXIT':'DRIVE';
  if(driveLabel.textContent!==caption)driveLabel.textContent=caption;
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
  if(f.approvedBR&&f.armor>0)entries.push({kind:'armor',count:1,durability:f.armor});
  if ((!entries.length&&!f.approvedBR) || !A.gltf.ammo_heavy) return;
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
  if(e.kind==='armor')return p.armor||0;
  if(e.kind==='ammo')return p.ammoPool[e.id]||0;
  if(e.kind==='nade')return G.items.nades[e.id]||0;
  return G.items[e.kind==='wall'?'walls':'kits']||0;
}
function lootLabel(e) {return e.kind==='armor'?'LIGHT ARMOR':e.kind==='gun'?WEAPONS[e.id].name:e.kind==='ammo'?AMMO[e.id].label:e.kind==='nade'?NADE_INFO[e.id].name:e.kind==='wall'?'GLOO WALL':'MEDKIT';}
function lootIcon(e) {return e.kind==='armor'?'builds/304-melee-grip-dl/icons/armor.webp':e.kind==='gun'?gunArt(e.id):e.kind==='ammo'?ammoArt(e.id):e.kind==='nade'?nadeArt(e.id):hudArt(e.kind==='wall'?'wall':'medkit');}
function takeNearby(p,c,e,slot=null) {
  if (p.pos.distanceTo(c.pos)>3.2 || !p.alive || G.state!=='live' || !c.entries.includes(e) || e.count<=0) return false;
  if (e.kind==='gun') {
    if(!pickupSlotWeapon(p,e.id,c.pos,e,false,slot))return false;
    e.count=0;
  } else {
    const n=carryFit(p,G.items,e.kind,e.count,e.id);
    if(!n){ui.toast('BACKPACK FULL',900);return false;}
    if(e.kind==='armor'){p.armor=e.durability??LIGHT_ARMOR;e.count=0;ui.toast('LIGHT ARMOR EQUIPPED',900);}
    else {
    const bag=e.kind==='ammo'?p.ammoPool:e.kind==='nade'?G.items.nades:G.items;
    const name=e.kind==='ammo'||e.kind==='nade'?e.id:e.kind==='wall'?'walls':'kits';
    bag[name]=(bag[name]||0)+n;e.count-=n;ui.toast('+'+n+' '+lootLabel(e),900);
    }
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
function botSeekBRLoot(f){
  if(f.downed||!f.alive)return null;
  // Local practice, not a human fill. The bots actually take nearby guns from
  // the same floor-loot pool; nothing is granted on landing.
  const timer=performance.now();
  if(f._lootGoal && f._lootGoal.entry.count<=0)f._lootGoal=null;
  if(timer>=(f._lootScan||0)){
    f._lootScan=timer+650;
    let best=null,bestD=180*180;
    for(const source of crates){
      const entry=source.entries.find(x=>x.kind==='gun'&&x.count>0&&WEAPONS[x.id]?.mode!=='melee');
      if(!entry)continue;const d=source.pos.distanceToSquared(f.pos);
      if(d<bestD){bestD=d;best={source,entry};}
    }
    f._lootGoal=best;
  }
  if(!f._lootGoal)return null;
  const {source,entry}=f._lootGoal;
  if(f.pos.distanceToSquared(source.pos)<3.2*3.2&&entry.count>0){
    f.weapon=new Weapon(entry.id);if(entry.ammo!=null)f.weapon.ammo=entry.ammo;
    f.weapon.reserve=f.weapon.def.mag*2;reattachHandWeapon(f);
    entry.count=0;if(!source.entries.some(x=>x.count>0))removeLootSource(source);f._lootGoal=null;return null;
  }
  return source.pos;
}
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
  for(const e of entries) if(e.kind==='gun' ? !!emptyLootSlot(p,e.id) : (p.approvedBR||lootAmount(p,e)===0) && carryFit(p,G.items,e.kind,e.count,e.id)>0) takeNearby(p,c,e);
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
    if(max){const nav=document.createElement('div');nav.className='loot-nav';nav.append(button('Prev',()=>{lootUI.page=Math.max(0,lootUI.page-1);updateNearbyLoot();},hudArt('back')),button('Next',()=>{lootUI.page=Math.min(max,lootUI.page+1);updateNearbyLoot();},hudArt('next')));node.append(nav);}
  }
  layoutNearbyLoot(node);
}

const rotationModeCache={};
function routeMode(m) {
  if (!m) return MODES.find(mode=>mode.id==='lone-wolf-2');
  if(rotations[m.id]){
    const mapKey=rotationOpenArena(m.id);
    if(rotationModeCache[m.id]?.mapKey!==mapKey)rotationModeCache[m.id]={...m,mapKey};
    return rotationModeCache[m.id];
  }
  return m;
}
function curMode() {
  if(saltMode)return saltMode;
  const m = routeMode(MODES.find(md => md.id === G.sel.mode));
  if (FF_MAP && m) {
    if (rotationModeCache.ffbayMap !== m) rotationModeCache.ffbayMap = { ...m, mapKey: 'ffbay', map: 'FREEPORT' };
    return rotationModeCache.ffbayMap;
  }
  return m;
}

// deferred match world: built on first START, not at boot
let worldBuilt = false;
let matchFill = null;
function ensureWorld(mapKey = 'garage', preparedBR = null) {
  if (!Object.hasOwn(MAPS, mapKey)) throw new Error('Unknown map: ' + mapKey);
  if (worldBuilt && world.mapId === mapKey) return;
  worldBuilt = false;
  camera.far = VIEW_M || MAPS[mapKey].camFar;
  camera.updateProjectionMatrix();
  buildWorld(mapKey, preparedBR);
  if (VIEW_M && world.scene && world.scene.fog) {
    world.scene.fog.far = VIEW_M * .97;
    world.scene.fog.near = Math.min(world.scene.fog.near, VIEW_M * .3);
  }
  if(mapKey==='br2'){const z=world.zone;z.cx=z.cz=0;z.r0=Math.hypot(1000,1000);}
  else if(mapKey==='saltbreakReview'){
    const z=world.zone;z.cx=0;z.cz=-11;z.r0=Math.hypot(1000,1000);
    // The map's own 468 m sky dome carries the cloud sky, but it stands at a fixed spot on the map.
    // From a spawn off to one side its surface is ~650 m away, past the 570 m far plane, so the far
    // plane clips the part ahead of the view and the sky colour shows through as a pale disc.
    // Keep the dome centred on the camera: every point then sits 468 m away, inside far, and the
    // cloud sky reads the same from anywhere.
    const skyV=new THREE.Vector3();
    world.scene.traverse((o)=>{
      if(!(o.isMesh&&o.material&&o.material.isMeshBasicMaterial&&o.material.map))return;
      const pos=o.geometry&&o.geometry.attributes&&o.geometry.attributes.position;
      if(!pos||pos.count!==1225)return;
      o.frustumCulled=false;
      o.onBeforeRender=function(r,sc,cam){
        if(!this.parent)return;
        cam.getWorldPosition(skyV);
        this.position.copy(skyV);
        this.parent.worldToLocal(this.position);
        this.updateMatrixWorld(true);
      };
    });
  }
  else if(mapKey==='ffbay'){const z=world.zone;z.cx=z.cz=0;z.r0=Math.hypot(MAPS.ffbay.arena.x1,MAPS.ffbay.arena.z1);}
  world.scene.add(camera);   // so the view model (camera child) renders
  if (matchFill) { camera.remove(matchFill); matchFill = null; }
  if (mapKey !== 'verdant') {
    matchFill = new THREE.PointLight(0xd8ecff, 30, 12, 1.6);
    matchFill.position.set(0.4, 0.8, 1.2);
    camera.add(matchFill);
    if (PERF_ENV_OFF_Q) {
      // ?lowenv=off: skip PMREM generation and env sampling
      if (world.scene.environment) world.scene.environment.dispose();
      world.scene.environment = null;
      world.scene.environmentIntensity = 0;
    } else {
      if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer); // reused, old env disposed below (review F12)
      if (world.scene.environment) world.scene.environment.dispose();
      world.scene.environment = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
      world.scene.environmentIntensity = 0.8;
    }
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
function closeBayDance(){danceWheel.hidden=true;danceButton.setAttribute('aria-expanded','false');document.getElementById('lh-dance').setAttribute('aria-expanded','false');}
function dancePolar(a,r){return [50+r*Math.sin(a),50-r*Math.cos(a)];}
function danceSector(a,count,inset,outset){
  const half=Math.PI/count-.014,points=[];
  for(let i=0;i<=12;i++)points.push(dancePolar(a-half+2*half*i/12,outset));
  for(let i=12;i>=0;i--)points.push(dancePolar(a-half+2*half*i/12,inset));
  return `polygon(${points.map(([x,y])=>`${x.toFixed(3)}% ${y.toFixed(3)}%`).join(',')})`;
}
const danceShort={breakdance_1:'Break\nDance 1',breakdance_3:'Break\nDance 3',gangnam_style:'Gangnam\nStyle',robot_hip_hop:'Robot\nClassic',muse_step_hip_hop:'Step\nHip-Hop',muse_chicken:'Chicken\nDance',muse_robot_hip_hop:'Robot\nMuse',muse_northern_soul:'Northern\nSoul'};
function bayDanceAvailable(q) {return !!q&&G.state==='brQueue'&&q.elapsed<5;}
function canUseLastHowlControl(){
  const p=G.player;return isLastHowl(G.sel.mode)&&G.state==='live'&&p?.alive&&!p.downed&&!G.paused&&!drivenCar&&p.mover.grounded&&!p.mover.prone&&!p.mover.crouched&&!p._reviving&&!G.items.healing;
}
function holdStillToDance(){return canUseLastHowlControl()&&!input.autoRun&&!input.fire&&!input.ads&&Math.hypot(input.move.x,input.move.y)<.17;}
function showBayDance(live=false){
  const q=brQueue,p=G.player,allowed=()=>live?p===G.player&&holdStillToDance():q===brQueue&&bayDanceAvailable(q);
  if(!allowed()){if(live)ui.toast('STAND STILL TO DANCE',1200);return;}
  if(!danceWheel.hidden){closeBayDance();return;}
  const play=async(id,name,once)=>{
    if(!allowed())return;
    closeBayDance();
    const host=live?p:q,request={id,hp:p?.hp},signal=live?undefined:q.controller.signal;host.danceRequest=request;
    try{
      const key='bay_dance_'+id;
      let clip=once?null:A.danceClips.find(c=>c.name===id);
      if(!clip&&await ensureKeys([key],{signal,silent:!live,onProgress:()=>{},title:'DANCE · '+name}))clip=A.gltf[key]?.animations[0];
      if(!allowed()||host.danceRequest!==request)return;
      if(!clip){ui.toast('COULD NOT LOAD '+name.toUpperCase()+'. TRY AGAIN.');return;}
      gameMotion(once?'muse':'classic').applyEmote({playDance,live,p,q,clip,once});
    }catch(e){if(allowed()&&host.danceRequest===request&&!signal?.aborted)ui.toast('COULD NOT LOAD '+name.toUpperCase()+'. TRY AGAIN.');}
    finally{if(host.danceRequest===request)host.danceRequest=null;}
  };
  danceChoices.replaceChildren();
  const addRing=(list,isMuse,r0,r1)=>list.forEach(([id,name],i)=>{
    const a=(i+(isMuse?0:.5))*2*Math.PI/list.length;
    const b=document.createElement('button');b.type='button';b.className='brdancechoice'+(isMuse?' muse':'');b.dataset.dance=id;
    b.style.clipPath=danceSector(a,list.length,r0,r1);
    b.setAttribute('aria-label',id==='muse_robot_hip_hop'?name+' (Muse)':id==='robot_hip_hop'?name+' (Original)':name);
    const tag=document.createElement('span');tag.className='brdance-label';tag.textContent=danceShort[id]||name;
    const [x,y]=dancePolar(a,(r0+r1)/2);tag.style.setProperty('--dx',`${x}%`);tag.style.setProperty('--dy',`${y}%`);
    b.append(tag);b.onclick=()=>play(id,name,isMuse);danceChoices.append(b);
  });
  addRing(BAY_DANCE_IDS.map(id=>[id,BAY_DANCE_ICONS[id][0]]),false,16.7,33.8);
  addRing(MUSE_DANCES,true,34.6,49.8);
  danceWheel.hidden=false;danceWheel.setAttribute('aria-label',live?'Match dances':'Waiting room dances');(live?document.getElementById('lh-dance'):danceButton).setAttribute('aria-expanded','true');
}
danceButton.onclick=()=>{audioUnlock();showBayDance();};
danceWheel.addEventListener('click',e=>{if(e.target===danceWheel||e.target.id==='brdancedial')closeBayDance();});
const closeAndFocus=()=>{closeBayDance();(danceButton.hidden?document.getElementById('lh-dance'):danceButton).focus();};
document.getElementById('brdanceclose').onclick=closeAndFocus;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!danceWheel.hidden){e.preventDefault();e.stopPropagation();closeAndFocus();}});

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
async function enterBRQueue(mapKey=curMode().mapKey,keys=matchList(G.sel,mapKey),attempt=null,finishes=new Set()) {
  const q={ready:false,avatar:null,mapKey,elapsed:0,progress:null,preparing:false,controller:attempt?.controller||new AbortController()};brQueue=q;
  const {signal}=q.controller;
  try {
    const bayKeys=['anims_bay','animsx','arena_tex_concrete','arena_tex_bay-brick','arena_tex_bay-floor','arena_tex_bay-steel'];
    const title=curMode().name+' · '+curMode().map;
    if(!TESTMODE&&!await confirmBRPlan([...bayKeys,...keys],[...approvedSkinPlan(finishes),squadTools.pendingMapAsset()].filter(Boolean),title,signal)){if(brQueue===q)returnToPlay();return;}
    if(brQueue!==q)return;
    const bayReady=await ensureKeys(bayKeys,{signal,onProgress(){}});
    if(brQueue!==q)return;
    if(!bayReady){returnToPlay('COULD NOT OPEN LAUNCH BAY. TAP PLAY TO RETRY.');return;}
    ui.showMenu(false);ensureWorld('waiting');
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = true; // lobby bakes its static shadow map with autoUpdate off
    if(G.musicOn)musicStart();
    world.launchBay.applyTextures();world.launchBay.step();world.launchBay.show({solo:BR_NO_BOTS});
    q.entry=gameMotion('bay').setupEntry({THREE,Mover,makeCharacter,playAnim,unarmedGroundGait,flattenVerdantProp,LITE,liteConvert,groundAt,rayHit,world,applyLivery,liftPlanePaint,liveryTexBase:'builds/304-melee-grip-dl/tex/'});
    q.avatar=q.entry.makeQueueAvatar(G.sel.op);G.state='brQueue';resetTouchModes();ui.hideLoading();ui.showHud(true);
    showBRStage('PREPARING MAP','queue');
    const built=await ensureKeys(keys,{signal,title,onProgress:(f)=>{q.progress=f;}});
    if(brQueue!==q)return;
    if(!built){returnToPlay('COULD NOT OPEN MAP. TAP PLAY TO RETRY.');return;}
    // A cosmetic finish must never block the match. Load what we can; anything that fails
    // simply plays without its finish, and the match goes ahead.
    const finishIds=[...finishes];
    const finishOk=await Promise.all(finishIds.map((id)=>prepareApprovedSkin(id).catch(()=>false)));
    if(finishOk.some((ok)=>!ok))console.warn('[finish] continuing without',finishIds.filter((id,i)=>!finishOk[i]).join(','));
    if(brQueue!==q)return;
    if(brQueue!==q)return;
    q.preparing=true;
    // Let the new status paint before the synchronous scene build. The offline
    // roster is fixed, so no invented player-join count or network wait.
    if (!TESTMODE) await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(brQueue!==q)return;
    if(mapKey==='br2')q.preparedBR=composeBr2World();
    else if(mapKey==='ffbay')q.preparedBR=composeFfWorld(A);
    else if(mapKey==='saltbreakReview'){
      // Build 126: Last Howl runs on the Saltbreak coast, whose geometry is composed from the
      // procedural bundle rather than the br2/ffbay builders.
      if(!saltReady)saltReady=import('./saltbreak-hills.js').then(({composeSaltbreakHills})=>composeSaltbreakHills(renderer,THREE)).catch(e=>{saltReady=null;throw e;});
      q.preparedBR=await saltReady;
    }
    q.ready=true;
    if((mapKey==='br2'||mapKey==='ffbay'||mapKey==='saltbreakReview')&&A.gltf.transport){
      const prep={warm:[],queuedTextures:new Set()};q.transportWarm=prep;
      prep.warm.push(()=>{
        q.preparedPlane=q.entry.prepareTransport(A.gltf.transport.scene);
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
  const modern=isLastHowl(curMode().id);
  const timing=bay.step(q.elapsed,modern?BR_WAIT_READY:undefined);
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
  if(q.avatar.museDance?.paused){q.avatar.dancing=false;q.avatar.museDance=null;}
  if(timing.cinematic) {
    input.jumpPressed=false;
    if(q.avatar.char.current?.startsWith('dance:')){q.avatar.char.mixer.stopAllAction();q.avatar.char.current=null;}
    // Show just the shutter opening from inside. No avatar exit or fly-through.
    q.avatar.char.group.visible=false;
    bay.frameDoor(camera);
  } else if(!danceWheel.hidden) {q.entry.tickQueue(q.avatar,dt,{move:{x:0,y:0},jumpPressed:false},[0,0],camera);input.jumpPressed=false;}
  else q.entry.tickQueue(q.avatar,dt,input,look,camera);
  input.medkitPressed=false; // The staging room has no usable inventory.
  const pct=q.progress==null?'':' · '+Math.min(99,Math.round(100*q.progress))+'%';
  const status=q.ready?(timing.cinematic?'BAY OPENING · ':modern?'PRACTICE · DEPARTING IN ':'DEPLOYING IN ')+timing.left:q.preparing?'BUILDING MAP':'PREPARING MAP'+pct;
  showBRStage(status,timing.cinematic?'cinematic':'queue');
  if(timing.done){
    try {
      input.jumpPressed=false;
      q.avatar.char.group.removeFromParent();ensureWorld(q.mapKey,q.preparedBR);startMatch(!!A.gltf.transport);
      if(A.gltf.transport){brDrop=q.entry.makeDrop(G.player,A.gltf.transport.scene,q.preparedPlane,modern?{plane:BR_PLANE_SECONDS,glide:BR_GLIDE_SECONDS}:null);brDrop.entry=q.entry;brDrop.loot=G.pendingBRLoot;G.pendingBRLoot=null;if(G.pendingBRSpawns)brDrop.roster=makeBRRoster(G.pendingBRSpawns);G.player.char.group.visible=false;G.state='brDrop';showBRStage(IS_TOUCH?'ON THE TRANSPORT · TAP JUMP':'ON THE TRANSPORT · SPACE TO JUMP','air');}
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
    landed=d.entry.tickDrop(d,G.player,step,input,first?look:[0,0],camera);first=false;
  }
  if(isLastHowl(curMode().id)){
    G.brDropWindow=d.planeT;
    if(d.planeT>=BR_PLANE_SECONDS)startApprovedBRZone();
    if(G.brZoneStarted)updateZone(rawDt??dt);
  }
  if(landed){
    // Preserve every item even on the shortest drop or after a long frame.
    if(d.loot){advanceBRLoot(d.loot,Infinity,Infinity);d.loot=null;}
    if(d.roster)activateBRRoster(d.roster);
    else if(G.pendingBRSpawns)spawnBRBots(G.pendingBRSpawns);
    G.pendingBRSpawns=null;
    brDrop=null;showBRStage();G.state='live';if(!isLastHowl(curMode().id))zoneStart(RULES.zoneBR);resetTouchModes();ui.banner('LAST HOWL','',1100);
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
    // light first load: lobby only (character + pet + car + music + bg)
    G.sel.car = ownedLobbyCarId();
    const petQuery = (URLQ.get('pet') || '').toLowerCase();
    if (petQuery && PETS.some((pt) => pt.id === petQuery)) G.sel.pet = petQuery;
    try { await loadLobby(ui.showLoading, renderer, G.sel); }
    catch (e) { bootError(e); return; }
  }
  bootContinue();
  async function bootContinue() {
  if (!isLoaded(DEFAULT_OP) && !await ensureKeys([DEFAULT_OP], {title:'GOLD DEFAULT CHARACTER'})) { bootError(Object.assign(new Error('Gold default character'), {keys:[DEFAULT_OP]})); return; }
  G.state = 'menu';
  buildLobbyScene();   // the hangar textures take a beat; keep the loading screen up for it
  ui.hideLoading();
  ui.showMenu(true);
  const saveSel = (chosenMode=null) => {
    const {skinByWeapon,mode,...choices}=G.sel;
    try {
      const stored=JSON.parse(localStorage.getItem('ih_sel')||'{}')||{};
      localStorage.setItem('ih_sel',JSON.stringify({...stored,...choices,...(chosenMode?{mode:chosenMode}:{})}));
    } catch(e){ui.toast('SELECTION COULD NOT BE SAVED',2400);}
  };
  // a retired saved character id stays in storage until something else writes;
  // persist the normalized Gold selection once, keeping unrelated saved fields
  if (savedSel.op && savedSel.op !== G.sel.op) saveSel();
  let lastWep = G.sel.wep, lastPet = G.sel.pet, lastPack = G.sel.pack;
  const lobbyActions = {
    brNoBots: BR_NO_BOTS,
    routeMode,
    getParty: () => G.party,
    setParty: TESTMODE ? (players) => { G.party=normalizeRoster(players).slice(0,3); refreshGuestStage(); ui.buildLobby(G.sel,lobbyActions); } : undefined,
    onInvite: () => ui.toast('Friend invites need online parties. This is a local review build.', 4500),
    selectMode: (mode, size) => {
      const why=checkParty(1 + G.party.length,size);
      if (why) return why;
      G.sel.mode=mode;
      try { localStorage.setItem('ih_mode_build125',mode); } catch (e) {}
      lobbyActions.onMode();
      return null;
    },
    get dances() { return A.danceClips.map(c => c.name); },
    ensureDances: async () => {
      if (isLoaded('dances')) return true;
      return await ensureKeys(['dances'], { title: 'DANCE PACK' });
    },
    onSkin: async (wep,id) => {
      if(id&&!approvedSkinFor(id,wep))return false;
      if(id&&!await prepareApprovedSkin(id)){ui.toast('FINISH NOT LOADED. TRY AGAIN.',2600);return false;}
      const finishes={...G.sel.skinByWeapon};if(id)finishes[wep]=id;else delete finishes[wep];
      try{localStorage.setItem(APPROVED_SKIN_SAVE,JSON.stringify(finishes));}catch(e){ui.toast('FINISH COULD NOT BE SAVED',2400);return false;}
      G.sel.skinByWeapon=finishes;playSound('select',.55);return true;
    },
    onOp: () => {
      G.sel.op = resolveOperative(G.sel.op).id;
      saveSel(); playSound('select', 0.55);
      if (G.state === 'menu') menuScene();
    },
    onWep: async () => {
      const choice=G.sel.wep;
      if (!isLoaded(G.sel.wep)) {
        const ok = await ensureKeys([G.sel.wep], { title: (WEAPONS[G.sel.wep] ? WEAPONS[G.sel.wep].name : G.sel.wep.toUpperCase()) });
        if(G.sel.wep!==choice)return;
        if (!ok) { G.sel.wep = lastWep; ui.buildLobby(G.sel, lobbyActions); return; }
      }
      lastWep = G.sel.wep; saveSel(); if (G.state === 'menu') menuScene();
    },
    onPet: async () => {
      const choice=G.sel.pet;
      const pk = (G.sel.pet && G.sel.pet !== 'none') ? 'pet_' + G.sel.pet : null;
      if (pk && DEFS_PET_OK(pk) && !isLoaded(pk)) {
        const ok = await ensureKeys([pk], { title: G.sel.pet.toUpperCase() + ' · PET' });
        if(G.sel.pet!==choice)return false;
        if (!ok) { G.sel.pet = lastPet; ui.buildLobby(G.sel, lobbyActions); if (lobbyZoom) lobbyZoom.refresh(); return false; }
      }
      lastPet = G.sel.pet; saveSel();
      if (G.state === 'menu') { refreshLobbyPet(); if (G.party.length || lobby.guests.length) refreshGuestStage(); }
      if (lobbyZoom) lobbyZoom.refresh();
      return true;
    },
    onPack: async () => {
      const choice=G.sel.pack;
      if (!isLoaded('backpack')) {
        const ok = await ensureKeys(['backpack'], { title: 'BACKPACK' });
        if(G.sel.pack!==choice)return;
        if (!ok) { G.sel.pack = lastPack; ui.buildLobby(G.sel, lobbyActions); return; }
      }
      lastPack = G.sel.pack; saveSel(); if (G.state === 'menu') menuScene();
    },
    onMode: () => {
      saveSel(G.sel.mode); ui.buildLobby(G.sel, lobbyActions);
      void stageRankBadge();
      // Picking a mode tells him right away what it costs to download (Fares, Dec 14).
      const m = curMode();
      if (m.playable && !m.br && !TESTMODE && !m.reviewLocked) {
        void ensureWithPrompt(m.name+' · '+m.map,matchList(G.sel,m.mapKey)).catch(e=>console.warn('[play] map preview failed',e));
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
      const why=checkParty(1 + G.party.length, playlistFor(G.sel.mode)?.size || 1);
      if (why) { ui.toast(why,4800); return; }
      if (G.party.length && playlistFor(G.sel.mode)) { ui.toast('Online party play is not connected. Leave the party for local practice.',4500); return; }
      const attempt={controller:new AbortController()};playAttempt=attempt;
      const {signal}=attempt.controller;
      audioUnlock();
      // phone browsers need a real fullscreen request from a user gesture
      if (IS_TOUCH) { try { const de = document.documentElement; if (!document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().catch(() => {}); } catch (e) {} }
      const mode = curMode(), mk = mode.mapKey, keys=approvedAssets(mode,matchList(G.sel,mk));
      const back=()=>{if(playAttempt===attempt)returnToPlay();};
      ui.showSplash('PREPARING '+mode.name,mode.card,back);
      ui.showMenu(false);G.state='loading';
      try {
        // Load only finishes the player actually selected, never the whole catalog at boot.
        const finishes=new Set(Object.entries(G.sel.skinByWeapon||{}).filter(([wep,id])=>approvedSkinFor(id,wep)).map(([,id])=>id));
        if(mode.br&&(!TESTMODE||URLQ.has('testair'))){await enterBRQueue(mk,keys,attempt,finishes);return;}
        if(!await Promise.all([...finishes].map(prepareApprovedSkin)).then(x=>x.every(Boolean))){returnToPlay('COULD NOT LOAD EQUIPPED FINISH. TAP PLAY TO RETRY.');return;}
        signal.throwIfAborted();
        const ok=await ensureKeys(keys,{signal,onProgress:(f,k)=>{if(playAttempt===attempt)ui.showLoading(f,mode.name+' · '+k.replace(/^snd_/,'').replace(/_/g,' '));}});
        if(playAttempt!==attempt)return;
        if(!ok){returnToPlay('COULD NOT OPEN MAP. TAP PLAY TO RETRY.');return;}
        const sbSpec=SQUAD_ARENAS[mk]?.saltbreak;if(sbSpec&&((sbSpec.ids&&sbSpec.ids.length)||sbSpec.length)){ui.showLoading(1,'BUILDING '+mode.name);const {prepareSaltbreakArena}=await import('./saltbreak-arena.js');await prepareSaltbreakArena(renderer);}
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
      if (k === 'quality') { G.quality = v === 'low' ? 'low' : (v === 'normal' ? 'normal' : 'high'); applyRenderScale(G.state !== 'menu'); }
      if (k === 'music') { G.musicOn = v; if (!v) musicStop(); else if (G.state === 'menu') musicStart(); }
      saveSettings();
    },
    getSettings: () => G,
  };
  if (TESTMODE) window.__partyForReview = lobbyActions.setParty;
  ui.buildLobby(G.sel, lobbyActions);
  menuScene();
  // ---- Frostline Bay lobby item zoom + swap (?zoom=car|pet|badge|gun1|gun2|gun3|ak47|m4a1|awm) ----
  lobbyZoom = createLobbyZoom({
    canvas,
    getStage: () => lobby.stage,
    getCam: () => lobby.cam,
    getState: () => G.state,
    getRackGuns: () => lobby.rackGuns,
    getWeapons: () => RACK_SHOWCASE_GUNS
      .filter((id) => lobby.rackGuns.some((g) => g && g.id === id))
      .map((id) => ({ id, slot: id, name: WEAPONS[id] ? WEAPONS[id].name : '' })),
    getBadge: () => rankRoot,
    getPet: () => lobby.pet,
    getChar: () => (lobby.char ? lobby.char.group : null),
    getCar: () => lobby.car,
    onOpenWheel: (kind) => { if (lobbyWheel) lobbyWheel.open(kind); },
    getWeaponName: (id) => (WEAPONS[id] ? WEAPONS[id].name : String(id).toUpperCase()),
    getWeaponSkins: (wep) => {
      const current = G.sel.skinByWeapon?.[wep] || null;
      const list = [{ id: null, name: 'STANDARD', sub: 'NO FINISH', img: null, current: !current }];
      for (const sk of APPROVED_SKINS) if (sk.wep === wep) list.push({ id: sk.id, name: sk.name, sub: sk.sub || 'FINISH', img: sk.img, current: current === sk.id });
      return list;
    },
    onSkin: async (wep, id) => {
      const ok = await lobbyActions.onSkin(wep, id);
      if (!ok) return false;
      refreshRackGun(wep);
      return true;
    },
    getCarChoices: () => STARTER_CAR_SKINS.map((s) => ({
      id: s.id, name: s.name, current: lobbyCarSkinId() === s.id,
      swatch: s.stock ? 'linear-gradient(135deg,#9aa1a8,#3c434b)' : 'linear-gradient(135deg,' + s.base + ',' + s.accent + ')',
    })),
    onCarSkin: (id) => {
      G.sel.carSkin = resolveStarterCarSkin(id).id;
      LOBBY_CAR_SKIN_QUERY = '';
      saveSel();
      refreshLobbyCar();
      return true;
    },
    getPetChoices: () => PETS
      .filter((pt) => pt.id === 'none' || pt.id === 'carrot' || owns('pet', pt.id))
      .map((pt) => ({ id: pt.id, name: pt.name, img: pt.id === 'none' ? null : `art/pets/${pt.id}.webp`, current: G.sel.pet === pt.id })),
    onPet: async (id) => {
      if (G.sel.pet === id) return true;
      G.sel.pet = id;
      return await lobbyActions.onPet();
    },
    getBadgeInfo: () => {
      const tier = resolveRank(G.sel.mode);
      return { tier, label: rankLabel(tier), mode: curMode() ? curMode().name : '' };
    },
    isBlocked: () => {
      if (G.state !== 'menu' || !lobby.stage) return true;
      if (lobbyWheel && lobbyWheel.isOpen()) return true;
      const sheet = document.getElementById('sheet');
      if (sheet && sheet.classList.contains('open')) return true;
      const loading = document.getElementById('loading');
      if (loading && loading.style.display !== 'none') return true;
      const pause = document.getElementById('pausemenu');
      if (pause && pause.style.display === 'flex') return true;
      return false;
    },
  });
  window.__lobbyZoom = lobbyZoom;
  lobbyWheel = createLobbyWheel({
    getDanceEntries: () => lobbyDanceEntries(),
    getPetEntries: () => lobbyPetEntries(),
    pawIcon: LOBBY_WHEEL_ICON + 'pet-leminha-idle.webp',
    getPetIcon: () => (lobby.petAnim && lobby.petAnim.entries && lobby.petAnim.entries[0] ? lobby.petAnim.entries[0].icon : LOBBY_WHEEL_ICON + 'pet-leminha-idle.webp'),
    onDance: (entry) => { void playLobbyDanceEntry(entry); },
    onPetAnim: (entry) => { playLobbyPetEntry(entry); },
    onPetSwap: () => { if (lobbyWheel) lobbyWheel.close(); if (lobbyZoom) lobbyZoom.openPet(); },
    canOpen: () => G.state === 'menu' && !!lobby.stage && !(lobbyZoom && lobbyZoom.active),
  });
  window.__lobbyWheel = lobbyWheel;
  const zoomQuery = (URLQ.get('zoom') || '').toLowerCase();
  if (zoomQuery) lobbyZoom.debugFocus(zoomQuery);
  const wheelQuery = (URLQ.get('wheel') || '').toLowerCase();
  if (wheelQuery === 'pet' || wheelQuery === 'dance') {
    let wheelTries = 0;
    const openWheelWhenReady = () => {
      if (G.state === 'menu' && lobby.stage && !(lobbyZoom && lobbyZoom.active) && lobbyWheel.open(wheelQuery)) return;
      wheelTries++;
      if (wheelTries < 900 && typeof requestAnimationFrame === 'function') requestAnimationFrame(openWheelWhenReady);
    };
    requestAnimationFrame(openWheelWhenReady);
  }

  if(SALT_REVIEW)mountSaltbreakReview();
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
const aim = createAimAssist();

function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta();
  if (PERF_DYNRES_Q) dynResSample(raw * 1000);
  frame(Math.min(raw, 0.05), true, raw);
}

let fpsAcc = 0, fpsT = 0;
const fpsEl = () => document.getElementById('fps');
let _viewFar = -1;
// ?view= keeps the short draw on foot but opens it back up on the transport and during the
// drop, otherwise the spread-out map shows nothing but fog from the plane.
function applyViewDistance() {
  if (!VIEW_M) return;
  const cfg = MAPS[world.mapId];
  const airborne = G.state === 'brDrop';
  const far = airborne ? (cfg?.camFar || 570) : VIEW_M;
  if (far === _viewFar) return;
  _viewFar = far;
  camera.far = far;
  camera.updateProjectionMatrix();
  if (world.scene && world.scene.fog) {
    if (airborne) { world.scene.fog.near = cfg?.fog?.[0] ?? 105; world.scene.fog.far = cfg?.fog?.[1] ?? 387; }
    else { world.scene.fog.near = Math.min(world.scene.fog.near, VIEW_M * .3); world.scene.fog.far = VIEW_M * .97; }
  }
}

function frame(dt, doRender, rawDt) {
  // the counter uses real elapsed time, not the 50 ms sim cap, so a slow
  // frame rate reads as the true FPS instead of a floored 20
  fpsAcc++; fpsT += (rawDt ?? dt);
  if (fpsT >= 0.5) { const f = fpsEl(); if (f) { f.textContent = Math.round(fpsAcc / fpsT) + ' FPS · ' + Math.round(1000 * fpsT / fpsAcc) + ' ms'; f.style.display = G.showFps ? 'block' : 'none'; } fpsAcc = 0; fpsT = 0; }
  applyViewDistance();
  const p = G.player;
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
  if(p?.char)restoreReloadBase(p.char);

  pollKeys();

  // ---- countdown ----
  if (G.state === 'countdown') {
    G.countT -= dt;
    const sq = G.squad && (curMode().arenaSet || world.cfg.arenaSet) ? G.squad : null;
    if(G.arena){
      confineToCages(); tickBuyView(G.countT);
      if(G.arena.choosing && G.countT<=0){
        G.arena.choosing=false; G.countT=5; closeBuyView(); applyLoneKit();
      }
    }
    if (sq) {
      confineToCages();
      ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), Math.ceil(G.countT) + 's · $' + sq.cash, 300);
    } else { const bn = Math.ceil(G.countT); if (bn !== G._bannerN) { G._bannerN = bn; ui.banner('ROUND ' + (G.score.blue + G.score.red + 1), 'Starting in ' + bn, 300); } } // redraw only on change (review F3)
    if (G.countT <= 0) {
      G.state = 'live';
      closeBuyView(); clearCages();
      if(isLastHowl(curMode().id)){G.brDropWindow=BR_PLANE_SECONDS;startApprovedBRZone();}
      else if (!curMode().hangout) zoneStart(G.arena ? (G.arena.id===CLASH?CLASH_ZONE:LONE_ZONE) : curMode().br ? RULES.zoneBR : (sq ? RULES.zoneSquad : RULES.zone),G.arena?(G.arena.id===CLASH?{boundaryDps:12}:{}):null);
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
            const label=SQUAD_ARENAS[nx]?.label || ({garage:'GARAGE'})[nx] || nx;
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

  if (G.state === 'live') updateDowned(dt);

  // ---- player ----
  const alive = p && p.alive;
  if (p && (G.state === 'live' || G.state === 'countdown')) {
    if (alive && p.downed) {
      // downed: can look around, prone low camera, no movement or actions
      p._windowCross=null;
      aim.state.locked = null; aim.hide();
      const [dx, dy] = consumeLook(lookSensBase * G.sens);
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy * (G.invertY ? -1 : 1), -1.45, 1.45);
      p.mover.update(dt, 0, 0, false, true, false, 1);
      p.pos.copy(p.mover.pos);
      if (p.char) { p.char.group.position.copy(p.pos); p.char.group.rotation.y = p.yaw + Math.PI; p.char.mixer.update(dt); }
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
      // look: scoped keeps the game's ADS sensitivity path; hip drag gets the aim-test
      // friction (0.7 while locked) and 0.4x while dragging on FIRE.
      const aimZoom = Math.max(1, p.weapon.def.zoom || 1);
      const aimScoped = !!input.ads && aimZoom > 1;
      let aimLookSens = lookSensBase * G.sens * (input.ads ? G.adsSens / aimZoom : 1); // pixel-matched ADS (review F2)
      if (IS_TOUCH && input.fire) aimLookSens *= 0.4;
      if (!aimScoped && aim.state.locked) aimLookSens *= AIM.friction;
      const aimRawDY = input.lookDY;
      const [dx, dy] = consumeLook(aimLookSens);
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy * (G.invertY ? -1 : 1), -1.45, 1.45);
      if (aim.state.locked && input.fire) aim.addLift(-aimRawDY * AIM.hip * (IS_TOUCH ? 0.35 : 1.6));
      p.recoilP = Math.max(0, p.recoilP - dt * 0.35);

      if (!p._windowCross) manageBRCars(p);
      // move (camera-relative)
      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
      const forward = input.autoRun ? 1 : input.move.y;
      const wx = input.move.x * cos - forward * sin;
      const wz = -input.move.x * sin - forward * cos;
      const speedMul = input.ads ? MOVE.adsMul : 1;
      const canSprintArmed = p.weapon.id === 'fists' || p.weapon.id === 'axe';
      const sprinting = (input.sprint || input.autoRun) && canSprintArmed && !input.ads && !input.fire && (p._firingT || 0) <= 0;
      const beforeX = p.mover.pos.x, beforeZ = p.mover.pos.z;
      if(drivenCar){
        stepCar(drivenCar,dt,input.move.x,input.move.y);
        p.yaw=drivenCar.yaw;p.mover.pos.copy(drivenCar.mesh.position);p.mover.grounded=true;
      } else {
        p.mover.prone = input.prone && p.alive && !p.downed;
        if (p.mover.prone && !p._wasProne && p.mover.grounded) { playAnim(p.char, 'crouch_to_prone', 0.12, true); p._proneEnter = 0.7; }
        if(!p.mover.prone){
          p._proneEnter=0;
          if(p._wasProne&&input.crouch&&p.mover.grounded&&!curMode().hangout&&A.clips.mx_prone_to_crouch){
            p._proneExitT=.42;playAnim(p.char,'mx_prone_to_crouch',.12,true);
            p.char.actions.mx_prone_to_crouch.setEffectiveTimeScale(A.clips.mx_prone_to_crouch.duration/.42);
          }
        }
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
        if (p.stepDistance >= stride) { p.stepDistance %= stride; playSound((world.mapId==='verdant'||world.mapId==='br2'||world.mapId==='ffbay')?'step':'step_hard', input.crouch ? .33 : .55, p._stepPitch ? .95 : 1.06); p._stepPitch = !p._stepPitch; }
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
      if (input.wallSelectPressed && wallReady) { p.wallMode = !p.wallMode; input.fire = false; }
      if (input.wallCancelPressed || input.swapPressed || input.reloadPressed || !wallReady) p.wallMode = false;
      const validWall = p.wallMode && previewWall(p.pos, p.yaw);
      if (validWall && input.placeWallPressed && deployWall(p.pos, p.yaw)) {
        if (p.ammoPool) G.items.walls--;
        p.wallCd = RULES.wallCooldown;
        p.wallMode = false;
        playSound('jingle', 0.5);
        if(!curMode().hangout&&p.mover.grounded&&!p.mover.crouched&&!p.mover.prone&&A.clips.mx_deploy)p._deployT=.35;
      }
      if (!p.wallMode) clearWallPreview();
      if (IS_TOUCH) ui.touchModes(input.autoRun, p.wallMode, validWall);
      input.wallSelectPressed = input.wallCancelPressed = input.placeWallPressed = false;
      if (input.wallPressed && wallReady && p.wallCd <= 0 && deployWall(p.pos, p.yaw)) {
        if (p.ammoPool) G.items.walls--;
        p.wallCd = RULES.wallCooldown;
        playSound('jingle', 0.5);
        if(!curMode().hangout&&p.mover.grounded&&!p.mover.crouched&&!p.mover.prone&&A.clips.mx_deploy)p._deployT=.35;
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
          const clip=p.mover.prone?'mx_nade_prone':p.mover.crouched?'mx_nade_crouch':'mx_nade_stand';
          p._throwClip=A.clips[clip]?clip:'toss_grenade';
          if(p.char?.current===p._throwClip)p.char.current=null;
          p.char?.actions[p._throwClip]?.stop();
        }
        else ui.toast('OUT OF ' + NADE_INFO[G.items.sel].name, 900);
      }
      if (input.medkitPressed && G.state === 'live' && !drivenCar && !curMode().hangout && p.alive) {
        if (p.hp >= RULES.hp) ui.toast('HEALTH FULL', 900);
        else if (useMedkit(G) === 'ok') {
          ui.toast('HEALING...',1000);
        }
        else ui.toast('NO MEDKITS', 900);
      }
      if (input.packPressed) togglePack();
      input.medkitPressed = input.nadePressed = input.nadeCyclePressed = input.packPressed = false;
      if (G.state === 'live' && !curMode().hangout && !drivenCar) {
        const def = p.weapon.def;
        const semiOk = !p._fireHeld || p.weapon.burstLeft > 0; // a started burst always completes (review F14)
        if (!p.wallMode && input.fire && p.weapon.canFire() && (def.mode === 'auto' || semiOk)) {
          if (def.mode === 'burst' && p.weapon.burstLeft === 0) p.weapon.startBurst();
          playerShoot();
        }
        if (!p.wallMode && input.fire && p.weapon.def.mag > 0 && p.weapon.ammo === 0 && p.weapon.reloading <= 0) p.weapon.startReload();
      }
      p._fireHeld = input.fire;
      if(p.danceRequest&&(!holdStillToDance()||p.hp!==p.danceRequest.hp||input.jumpPressed||input.medkitPressed||input.interactPressed))p.danceRequest=null;
      if(p._museDance?.paused){p._matchDance=false;p._museDance=null;}
      if(p._matchDance&&(!holdStillToDance()||input.jumpPressed||p.hp!==p._danceHP||p.weapon.reloading>0||p._firingT>0||p._throwT>0||p._meleeT>0||p._drawT>0||p.wallMode))p._matchDance=false;
      // edge-triggered inputs are consumed each frame (latching these kept the
      // player jumping forever after one tap)
      input.jumpPressed = input.reloadPressed = input.wallPressed = input.swapPressed = false;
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
        const stance = drivenCar ? 'seated' : p.mover.prone ? 'prone' : p.mover.crouched ? 'crouch' : 'stand';
        const crouched = stance === 'crouch';
        const justCrouched = crouched && p._poseStance === 'stand';
        p._poseStance = stance;
        const un = curMode().hangout || (p.weapon && p.weapon.id === 'fists');
        const pistol = p.weapon && p.weapon.def.cls === 'Pistol';
        if (p._firingT > 0) p._firingT -= dt;
        if (p._meleeT > 0) p._meleeT -= dt;
        if (p._meleeHold > 0) p._meleeHold -= dt;
        if (p._throwT > 0) p._throwT -= dt;
        const combat=!curMode().hangout;
        const choose=(name,stock)=>combat&&A.clips[name]?name:stock;
        const one=(clip,span,fade=.10)=>{playAnim(p.char,clip,fade,true);const a=p.char.actions[clip];if(a&&span>0)a.setEffectiveTimeScale(a.getClip().duration/span);};
        for(const key of ['_drawT','_proneExitT','_aimUpT','_deployT'])if(p[key]>0)p[key]=Math.max(0,p[key]-dt);
        if(input.ads&&!p._wasAds&&combat&&p.mover.grounded&&!p.mover.crouched&&!p.mover.prone&&!pistol&&!p.weapon.melee&&hSpeed<.6)p._aimUpT=.27;
        p._wasAds=!!input.ads;
        const bridgeReload=(G.sel.mode==='test'||G.sel.mode==='lone-wolf-1')&&world.mapId==='garage'&&G.sel.op===DEFAULT_OP&&p.weapon.id==='ak47';
        if (p._getUpT > 0) p._getUpT = (hSpeed>1 || !p.mover.grounded || input.fire) ? 0 : Math.max(0,p._getUpT-dt);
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
        if (!p.mover.grounded) { p._minVy = Math.min(p._minVy || 0, p.mover.vel.y); p._airT = (p._airT || 0) + dt; }
        else {
          if((p._minVy||0)<-10){p._landT=.50;one(choose(un?'mx_land_unarmed':'mx_land_pistol','hard_landing'),.50,.08);}
          p._minVy=0; p._airT=0;
        }
        // Build 300: the ground gait is computed once so a one-shot upper-body
        // action can ride over it instead of stopping his legs. Fares, Dec 31:
        // "hitting someone doesn't have to stop ur legs while running".
        const groundGait = () => {
          if (p.mover.prone || p.mover.crouched || !p.mover.grounded || hSpeed <= 1) return null;
          if (un) return unarmedGroundGait(p.char, input.move.x, input.move.y, sprinting);
          // Build 302: a knife or axe swings with an unarmed gait, not the rifle carry.
          if (p.weapon.melee) return unarmedGroundGait(p.char, input.move.x, input.move.y, sprinting);
          if (pistol) {
            const { x, y } = input.move;
            return choose(Math.abs(x) > Math.abs(y) && Math.abs(x) > .05 ? (x < 0 ? 'mx_pistol_strafe_left' : 'mx_pistol_strafe_right') : y < -.05 ? 'mx_pistol_back' : 'mx_pistol_walk', 'pistol_walk');
          }
          if (input.move.y < 0 && Math.abs(input.move.y) >= Math.abs(input.move.x)) return sprinting ? 'run_backwards' : 'walking_backwards';
          if (input.move.x !== 0 && Math.abs(input.move.x) > Math.abs(input.move.y)) return input.move.x < 0 ? 'strafe_left' : 'strafe_right';
          return 'walk_forward_rifle';
        };
        // The composite keeps the gait's legs; the action supplies the upper body.
        const layered = (action, window) => {
          const g = groundGait();
          if (!g || !action || !A.clips[g] || !A.clips[action]) return null;
          const span = Math.max(0.1, window || 0, A.clips[action].duration || 0);
          const name = g + '__up__' + action + (window ? '__' + Math.round(span * 20) : '');
          if (!A.clips[name]) {
            const built = A.mixUpper ? A.mixUpper(A.clips[g], A.clips[action], name, span) : null;
            if (!built) return null;
            A.clips[name] = built;
          }
          // playAnim only auto-registers native Gold clips, so give this character
          // its own action for the composite the first time it is used.
          if (p.char && !p.char.actions[name]) p.char.actions[name] = p.char.mixer.clipAction(A.clips[name]);
          return name;
        };
        let an = null;
        if(drivenCar) {p.char.group.position.y+=.55;an='sit_car';}
        else if (!p.alive) { /* death anim handled in damageFighter */ }
        else if (p._windowCross) an = 'mx_window_down';
        else if(p._matchDance&&p.char.current?.startsWith('dance:')) { /* Keep the selected match dance until interrupted. */ }
        else if (p._getUpT > 0 && p.char.current==='mx_get_up') { /* Keep the recovery pose until it finishes or input takes over. */ }
        else if (p._landT > 0) { /* hard_landing one-shot already playing */ }
        else if (p._reviving) an = 'revive';
        else if(p._throwT>0){const clip=p._throwClip||'toss_grenade';one(layered(clip)||clip,.75);}
        else if (p.weapon.melee && (p._meleeT > 0 || (p._meleeHold || 0) > 0)) {
          // Build 301: the swing owns the whole pose window, not just the hit
          // window, so a 0.5 s punch is not cut mid-swing; the legs keep cycling
          // through the whole clip instead of freezing on its last frame.
          const clip=p._meleeClip||'melee_attack';
          const win=Math.max(.2, p._meleePlayback || 0, A.clips[clip]?.duration || 0);
          const mixed=layered(clip,win);
          const name=mixed||clip;
          playAnim(p.char,name,.08,true);
          const act=p.char.actions[name];
          if(act)act.setEffectiveTimeScale((A.clips[name]?.duration||win)/win);
        }
        else if (!un && p.weapon.melee && p.mover.grounded && hSpeed <= 1 && !p.mover.crouched && !p.mover.prone) an = p.weapon.id==='axe'&&A.clips.mx_axe_idle?'mx_axe_idle':'melee_idle';
        else if(!p.mover.grounded){
          const forward=hSpeed>2.5&&input.move.y>.20;
          an=un?choose((p._airT||0)>1.4?'mx_fall_unarmed':'mx_jump_unarmed','jump_unarmed'):
            (p._airT||0)>1.4?'freefall':pistol?choose(forward?'mx_pistol_jump_run':'mx_pistol_jump','pistol_jump'):
            choose(forward?'mx_jump_forward':'mx_rifle_jump','rifle_jump');
        }
        else if (!un && p.weapon.reloading > 0 && hSpeed <= (p.mover.prone ? .15 : 1)) an = (p.mover.prone && A.clips.prone_reload) ? 'prone_reload' : (bridgeReload||crouched||pistol?'reloading':choose('mx_reload','reloading'));
        else if(p._proneExitT>0&&crouched&&hSpeed<.6){ /* prone exit one-shot */ }
        else if (p._proneEnter > 0) { p._proneEnter -= dt; }
        else if (p.mover.prone) {
          // Use resolved velocity, so half-stick and ADS crawl still animate.
          const v=p.mover.vel;
          an=gameMotion('match')?.proneGait(A.clips,v.x*cos-v.z*sin,-v.x*sin-v.z*cos,hSpeed,!curMode().hangout)??'prone_crawl';
        }
        else if (crouched) {
          const entry=p.char.actions.stand_to_crouch;
          // A stationary entry is a one-shot. Movement or another stance can
          // interrupt it immediately, and holding crouch never starts it again.
          if (hSpeed > 1) an = (gameMotion('match')?.crouchGait(A.clips,input.move.x,input.move.y,un) ?? 'crouch_walk');
          else if (justCrouched && entry) playAnim(p.char, 'stand_to_crouch', .12, true);
          else if (p.char.current !== 'stand_to_crouch' || !entry?.isRunning()) an = un?'crouch_idle_unarmed':p._firingT>0&&!pistol?choose('mx_crouch_fire','crouch_idle'):choose('mx_crouch_idle','crouch_idle');
        }
        else if (hSpeed > 1) {
          an = groundGait() || (pistol ? 'pistol_walk' : 'walk_forward_rifle');
        }
        else if(!peek&&!un&&p._firingT>0)an=pistol?choose('mx_pistol_fire','rifle_aiming_idle'):
          p.weapon.def.cls==='Shotgun'?choose('mx_shotgun_fire','firing_rifle'):'firing_rifle';
        else if(p._deployT>0&&combat&&A.clips.mx_deploy&&!input.fire)an='mx_deploy';
        else if(p._aimUpT>0&&input.ads&&combat&&A.clips.mx_rifle_aim_up)an='mx_rifle_aim_up';
        else if(p._drawT>0&&p._drawClip&&combat&&!input.fire)an=p._drawClip;
        else if (p._turnT > 0) playAnim(p.char, p._turnDir > 0 ? 'turn_left' : 'turning_right_45_degrees', .12, true);
        else an=un?idleClip():pistol?choose('mx_pistol_idle','rifle_aiming_idle'):'rifle_aiming_idle';
        const channel=G.items.healing>0&&!p.downed;
        const wantedHeal=channel&&(stance==='stand'||stance==='crouch'||stance==='prone')?p.char.prepareHeal(crouched,stance==='prone'):null;
        if(wantedHeal&&wantedHeal!==p._healAction){
          p._healAction?.stop();p._healAction=wantedHeal;
          const dur=wantedHeal.getClip().duration, total=G.items.kitTime;
          for(const act of Object.values(p.char.actions))if(act!==wantedHeal&&act!==p.char.actions.combat_hurt)act.stop();
          wantedHeal.reset().setLoop(THREE.LoopOnce,1).setEffectiveWeight(1).setEffectiveTimeScale(dur/total);
          wantedHeal.clampWhenFinished=true;
          wantedHeal.time=dur*Math.max(0,1-G.items.healing/total);
          wantedHeal.play();p.char.current=null;
        }
        const heal=p._healAction;
        const healingAnim=!!wantedHeal;
        const hand=p.char.inner.getObjectByName('RightHand');
        for(const o of hand?.children||[])if(o.userData.handWeapon)o.visible=!p._windowCross&&!healingAnim&&!p._matchDance&&!(p._throwT>0);
        if(p.char.healProp)p.char.healProp.visible=healingAnim;
        if(healingAnim){for(const act of Object.values(p.char.actions))if(act!==heal&&act!==p.char.actions.combat_hurt)act.stop();}
        else {
          if(heal){
            const base=an&&(p.char.actions[an]||(A.clips[an]&&p.char.mixer.clipAction(A.clips[an])));
            if(base){p.char.actions[an]=base;p.char.current=null;playAnim(p.char,an);base.crossFadeFrom(heal,.16,false);}
            else heal.stop();
            p._healAction=null;
          }
        }
        if(!healingAnim&&an) {
          if(an==='mx_reload'){
            one(an,p.weapon.def.reload);
            const a=p.char.actions[an];a.time=a.getClip().duration*(1-p.weapon.reloading/p.weapon.def.reload);
          }else if(/^mx_(draw|put|holster)/.test(an)||an==='mx_deploy'||an==='mx_rifle_aim_up'){
            const span=an==='mx_deploy' ? .35 : an==='mx_rifle_aim_up' ? .27 : an.startsWith('mx_draw') ? .34 : .24;
            one(an,span,.09);
          }else if(/^mx_(jump|pistol_jump|rifle_jump|fall)/.test(an)){
            one(an,an==='mx_fall_unarmed' ? .32 : .60,.10);
          }else if(/^(mx_pistol_fire|mx_shotgun_fire|mx_crouch_fire)$/.test(an)){
            if(p._playedShotVisual!==p._shotVisualSeq){if(p.char.current===an)p.char.current=null;p._playedShotVisual=p._shotVisualSeq;}
            one(an,.22,.07);
          }else if(!p.weapon.melee && p.mover.grounded && hSpeed>1 && p._firingT>0 && !/__up__|__fire$/.test(an) &&
                   (A.clips[an+'__fire'] || layered(pistol?'mx_pistol_fire':'firing_rifle'))) {
            // Build 300: firing while running keeps the gait's legs in every mode,
            // not only Battle Royale, and now for the pistol too.
            const from=an;
            an = A.clips[an+'__fire'] ? an+'__fire' : layered(pistol?'mx_pistol_fire':'firing_rifle');
            playAnim(p.char,an,.10);
            if(p.char._lastFireGait!==an && p.char.actions[from] && p.char.actions[an])p.char.actions[an].time=p.char.actions[from].time%A.clips[an].duration;
            p.char._lastFireGait=an;
          } else {
            const previous=p.char._lastFireGait;
            if(previous===an+'__fire'&&p.char.actions[an]) {
              const phase=p.char.actions[previous].time;playAnim(p.char,an,.10);p.char.actions[an].time=phase;
            }else if (an==='mx_window_down') {
              playAnim(p.char,an,.09,true);
              const a=p.char.actions[an];
              if (a) a.timeScale=a.getClip().duration/.72;
            }else playAnim(p.char,an);
            p.char._lastFireGait=null;
          }
          if (an === 'rifle_jump' || an === 'jump_unarmed' || an === 'pistol_jump') { const ja = p.char.actions[an]; if (ja) ja.timeScale = 2; }
        }
        if(window.__animDebugOn){window.__animDebug={an,current:p.char.current,stance,hs:+hSpeed.toFixed(2),acts:Object.entries(p.char.actions).filter(([,a])=>a.isRunning()).map(([n,a])=>[n,+a.getEffectiveWeight().toFixed(2),+a.time.toFixed(2)])};
          window.__dbg={char:p.char,weapon:p.weapon&&p.weapon.id,
            setCurl:(k,t,ax,ay,az)=>{if(k!==undefined)GRIP_CURL.amt=k;if(t!==undefined)GRIP_CURL.thumb=t;if(ax!==undefined)_curlAxis.set(ax,ay,az).normalize();return {...GRIP_CURL,axis:_curlAxis.toArray()};},
            fit:()=>{const h=p.char.inner.getObjectByName('RightHand');const w=h&&h.children.find(c=>c.userData.handWeapon);
              return w?{pos:[w.position.x,w.position.y,w.position.z],quat:[w.quaternion.x,w.quaternion.y,w.quaternion.z,w.quaternion.w],scale:w.scale.x}:null;},
            setFit:(px,py,pz,qx,qy,qz,qw,sc)=>{const h=p.char.inner.getObjectByName('RightHand');const w=h&&h.children.find(c=>c.userData.handWeapon);
              if(!w)return null;w.position.set(px,py,pz);w.quaternion.set(qx,qy,qz,qw);if(sc)w.scale.setScalar(sc);return 'ok';}};}
        p.char.mixer.update(dt);
        { const _h = p.char.inner && p.char.inner.getObjectByName('RightHand');
          const _mw = _h && [..._h.children].find(c => c.userData.handWeapon && MELEE_IDS.has(c.userData.weaponId));
          if (_mw) applyMeleeGrip(p.char); }
        if(crouched||p.char._crouchSoleLift>1e-4)seatCrouchShoes(p.char,p.pos.y,dt,p.mover.grounded&&crouched);
        if (peek || p._peekBoomAim !== undefined) stepPeekPose(p, peek && !drivenCar && p.mover.grounded && !p.mover.prone &&
          !p.mover.crouched && !healingAnim && !(p._throwT > 0) && p.weapon.reloading <= 0 && !(p._landT > 0), input.ads, dt);
        if(p._windowCross)plantWindowHand(p.char,p._windowCross);
        // Port of the proven #61 arm-only blend. The new picker names the
        // solo-size Garage playlist Lone Wolf 1v1; keep the old sandbox too.
        if (bridgeReload &&
            G.state==='live' && p.mover.grounded && !crouched && !p.mover.prone && !input.ads &&
            !drivenCar && !healingAnim && !p._windowCross && !p._reviving && !(p._throwT>0) && !(p._landT>0) && !(p._getUpT>0)) {
          stepMovingRifleReload(p.char,p.weapon.reloading,p.weapon.def.reload,hSpeed>1,dt);
        } else clearReloadBridge(p.char);
      }

      // Single aim-assist path (capsules aim test): hysteresis, torso attraction,
      // stored lift, occlusion check. Applies on touch and desktop, hip and scope.
      aim.step(dt, {
        p, camera, fighters: G.fighters, firing: !!input.fire, ads: !!input.ads,
        scope: aimScoped, enabled: G.assist !== false && G.state === 'live' && !drivenCar &&
          !curMode().hangout && !p.weapon.melee && p.alive && !p.downed,
      });
      window.__lastPull = aim.state.locked ? { locked: true, visible: aim.state.visible } : null;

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
      const spreadPx = p.weapon.def.spread*420*(input.ads?.4:1)+p.weapon.recoil*7;
      G.onTarget = !!aim.state.locked;
      ui.crosshair(spreadPx, false, !!aim.state.locked, null, sniper);
      showScope(scopeOn, sniper);
      if (scopeOn) scopeEl.classList.toggle('on-target', !!aim.state.locked);
      aim.drawHud({
        p, camera, scopeOn, sniper, spreadPx,
        visible: !drivenCar && !hg && G.state === 'live' && p.alive,
      });

    } else {
      consumeLook(1);
      aim.hide();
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
    const verdant = world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay';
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
      const farLight = (world.mapId === 'br2' || world.mapId === 'ffbay') && world.terrainGroundAt && b.f.alive && !b.f.downed && !b.target
        && b.f.pos.distanceToSquared(G.player.pos) > 250 * 250
        && !world.inStructureCell(b.f.pos.x, b.f.pos.z);
      b.mover.lightMode = farLight;
      if (farLight && phase !== 0) { if (b.f.char) b.advancePose(dt, { verdant }); continue; }
      if (!verdant && far && phase !== 0) continue;
      b.update(farLight ? dt * 4 : (!verdant && far ? dt * 4 : dt), G.fighters, {
        verdant: verdant ? { far, think: phase === 0 } : null,cullPose,
        seekLoot: b.f.approvedBR ? () => botSeekBRLoot(b.f) : null,
        sound: (name, volume, rate) => playBotSound(b.f, name, volume, rate),
        botShot: (botF, origin, dir) => {
          const hit = hitscan(botF, origin, dir, G.fighters,botF.weapon.melee?2.2:undefined);
          const end = hit ? hit.point : origin.clone().addScaledVector(dir, 120);
          if(!botF.weapon.melee)G.effects.tracer(origin,end);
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
    if (f.char.group.visible || (world.mapId !== 'verdant' && world.mapId !== 'br2' && world.mapId !== 'ffbay' && !world.cfg.arenaSet) || f.isPlayer) f.char.mixer.update(dt);
    else f.char.pendingPoseTime = (f.char.pendingPoseTime || 0) + dt;
    if (f.deathRemaining <= 0 && curMode().br) f.char.group.removeFromParent();
  }

  // Scope overlay safety (review F2): the per-frame toggle only runs while the player is alive,
  // so death, spectate, results and menu all force it off here (build-36 review).
  if (G._scopeOn && (G.state !== 'live' || !p?.alive || p.downed || G.paused)) clearScope();

  // ---- world systems ----
  if (G.state === 'live') {
    G.roundT -= dt;
    if(isLastHowl(curMode().id)&&!G.brZoneStarted){G.brDropWindow+=dt;if(G.brDropWindow>=BR_PLANE_SECONDS)startApprovedBRZone();}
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
      if(G.arena)endRound(arenaClockWinner(G.fighters));
      else {
      const bHp = G.fighters.filter(f => f.team === 'blue' && f.alive).reduce((s, f) => s + f.hp, 0);
      const rHp = G.fighters.filter(f => f.team === 'red' && f.alive).reduce((s, f) => s + f.hp, 0);
      endRound(bHp === rHp ? null : bHp > rHp ? 'blue' : 'red');
      }
    }
  }
  if(G.brFinishDirty&&G.state==='live'&&isLastHowl(curMode().id)){
    // Settle the complete sim tick together. Those left down without a standing
    // teammate can no longer revive; complete their death and drop their loot.
    const standing=new Set(G.fighters.filter(f=>f.alive&&!f.downed).map(f=>f.team));
    for(const f of G.fighters){
      if(!f.alive||!f.downed||standing.has(f.team))continue;
      f._wasDowned=true;finishDeath(f,f._knocker||{name:'THE STORM',team:'storm'},false);
    }
    G.brFinishDirty=false;const result=brOutcome(G.fighters,'blue');
    if(result)brEnd(result.kind==='win',result.place,result.kind==='draw');
  }
  updateWalls(dt);
  if (G.items && G.items.healing > 0 && p && p.alive && Math.hypot(p.mover.vel.x, p.mover.vel.z) > 0.6) {
    G.items.healing = 0; // Fares: moving cancels the medkit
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
    const brClock=G.state==='live'&&isLastHowl(curMode().id);
    const displayTime=brClock?Math.max(0,BR_STORM_SECONDS-(world.zone.elapsed||0)):G.state==='live'?G.roundT:G.countT;
    ui.hud(p.hp, RULES.hp, hg ? '' : (Number.isFinite(p.weapon.reserve) ? p.weapon.ammo + ' / ' + p.weapon.reserve : p.weapon.ammo), hg ? 0 : p.weapon.def.mag, hg ? '' : p.weapon.def.name, hg ? null : p.wallCd, G.score.blue, G.score.red, displayTime,brClock?'STORM':'');
    ui.shopButton((G.arena?.id===CLASH&&G.state==='countdown') || (!!G.squad && (curMode().arenaSet || world.cfg.arenaSet) && (G.state === 'countdown' || (G.state === 'live' && G._shopGrace !== false && performance.now() < (G._shopHideAt || 0)))),G.arena?.id===CLASH);
    G._hudTick = (G._hudTick || 0) - dt;
    if (G._hudTick <= 0) { G._hudTick = 0.2; const modern=isLastHowl(G.sel.mode);lastHowlHud.update(modern,G.state,G.fighters,p,G.playerKills,RULES.hp);squadTools.tick(modern&&G.state==='live',world.scene,G.fighters,p,world.zone);if(!modern){ui.teamList(G.fighters);ui.minimap(world,p,G.fighters);} }
  }

  if (doRender) renderMatch(rawDt ?? dt);
}

// Use the viewer position so spectating keeps the same audible ranges.
function playBotSound(fighter, name, volume, rate) {
  if (G.state !== 'live' || G.paused || !G.fighters.includes(fighter)) return;
  const step=name==='step'; const quiet = step || name === 'reload' || name === 'dryfire' || name === 'hurt' || name === 'mag_out' || name === 'mag_in' || name === 'bolt_pull';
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
  if(saltMode&&world.saltbreakReview){world.saltbreakReview.update(camera,G.player?.pos);}
  squadTools.positionPin();
  const ownFinish=G.player?.char?.heldFinish;
  ownFinish?.userData.cinder?.update(Math.min(rawDt||0,.05),ownFinish.visible&&G.player.alive);
  if(!THIRD_PERSON)viewModel?.userData.cinder?.update(Math.min(rawDt||0,.05),viewModel.visible);
  if (world.waterMixer) world.waterMixer.update(1 / 60);
  if (world.cullBr2) world.cullBr2(camera.position,camera,(VIEW_M && G.state!=='brDrop') ? VIEW_M+10 : 0);
  cullFriendScenery(camera);
  if(world.mapId==='friend'&&world.friendWeather){
    world.friendWeather.frame(rawDt,camera,G.player?.pos,rayHit);
    friendRainAudio(G.paused?0:world.friendWeather.rainSound);
  } else friendRainAudio(0);
  cullVerdantScenery(camera);
  updateLocalColliderDebug(G.player?.pos);
  if (world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay' || world.cfg.arenaSet) cullVerdantActors();
  if (world.mapId === 'verdant') {
    flattenVerdantProp(viewModel);
    for (const root of world.scene.children) if (root !== camera && root !== world.collision) flattenVerdantProp(root);
  }
  updateNameTags();
  if((world.mapId==='br2'||world.mapId==='ffbay')&&!URLQ.has('br2full')&&G.bots.length)br2WithHiddenActorsSkipped(G.bots,world.scene,drawMatchScene,rawDt);
  else drawMatchScene(rawDt);
  if(saltMode) saltStats();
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
function openSquadShop() { if(G.arena?.id===CLASH)openApprovedBuy();else ui.openSquadShop(G, WEAPONS, squadBuy); }
ui._openSquadShop = openSquadShop;

// ---------- test hooks (headless verification; harmless in production) ----------
const TEST = new URLSearchParams(location.search).has('test');
if (TEST) {
  window.__G = G;
window.__renderer = renderer;
window.__damage = (i, amt) => { const f = G.fighters[i]; if (f) damageFighter(f, amt, G.player, false); };
  window.__LOBBY = lobby;
  window.__BR_MODE_TEST={damageFighter,startApprovedBRZone};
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
  window.__ARENA_BUY = (id) => purchaseApproved(id);
  window.__endRound = endRound;
  window.__play = async (modeId) => {
    G.sel.mode = modeId;
    const mk = curMode().mapKey;
    await ensureKeys(approvedAssets(curMode(),matchList(G.sel, mk)), {});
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
  window.__squadCommsTest=()=>squadTools.inspect();
  window.__spawnCrates = spawnCrates;
  window.__spawnClear = spawnClear;
  window.__update = (dt) => frame(dt, false);
  window.__bgRate = (r) => { if (lobby.bgVideo) lobby.bgVideo.playbackRate = r; };
  window.__render = (dt = 0.016) => {
    if (G.state === 'menu') { lobbyFrame(dt); }
    else renderMatch(dt);
  };
}

// This panel and mode are deliberately excluded from public playlists and normal boot.
let saltPanel=null,saltMessage=null,saltCtrls=null,saltLobbyBtns=null,saltToggle=null,saltReadout=null,saltTime=0,saltFrames=0;

// ?saltDiag=1: a "Ground: normal / cheap" button plus an fps/ms readout, for measuring the
// ground's cost on a phone. "cheap" bakes the ground shader once into a texture and draws the
// ground with a single-sample projected material; "normal" puts the original materials back.
// Only meshes named Ground are touched, and the strip is hidden outside a match.
if (URLQ.has('saltDiag') || RATIO_Q) {
  const diagBox=document.createElement('div');
  diagBox.style.cssText='position:fixed;left:50%;top:52px;transform:translateX(-50%);z-index:99999;display:none;gap:8px;align-items:center;font:700 12px system-ui;color:#fff;background:rgba(0,0,0,.72);padding:4px 8px;border-radius:8px;pointer-events:auto;white-space:nowrap;max-width:96vw';
  const groundBtn=document.createElement('button');
  groundBtn.type='button';groundBtn.textContent='Ground: normal';
  groundBtn.style.cssText='font:700 12px system-ui;padding:3px 7px;border-radius:6px;border:1px solid #fff8;background:#ffffff26;color:#fff';
  const diagRead=document.createElement('span');diagRead.textContent='-- fps';const diagView=document.createElement('span');diagView.style.cssText='font:600 11px system-ui;opacity:.85';diagView.textContent='';
  if(URLQ.has('saltDiag'))diagBox.append(groundBtn);
  diagBox.append(diagRead,diagView);document.body.append(diagBox);
  const diagGrounds=()=>{const a=[];world.scene.traverse(o=>{if(o.isMesh&&o.name==='Ground')a.push(o);});return a;};
  const diagSaved=new Map();let diagCheap=false,diagBaked=null;
  // Cheap ground: the same Lambert material with its injected ground shader thinned out.
  // One saltSurface sample instead of two, and the sin-based skew/warp set to zero; every
  // colour, sample and block that shapes the look is kept.
  const diagCheapMats=new Map();
  const diagCheapFor=(orig)=>{
    if(diagCheapMats.has(orig))return diagCheapMats.get(orig);
    const clone=orig.clone();
    clone.onBeforeCompile=(shader,rend)=>{
      if(orig.onBeforeCompile)orig.onBeforeCompile.call(clone,shader,rend);
      let f=shader.fragmentShader;
      f=f.replace('b=saltSurface(min(6.,base+1.),detail,dx,dy)','b=a');
      f=f.replace(/vec2 skew=vec2\([^;]*;/,'vec2 skew=vec2(0.);');
      f=f.replace(/vec2 warp=vec2\([^;]*;/,'vec2 warp=vec2(0.);');
      shader.fragmentShader=f;
    };
    clone.customProgramCacheKey=()=>'sbgroundcheap';
    diagCheapMats.set(orig,clone);
    return clone;
  };
  const diagFlat=new THREE.MeshLambertMaterial({color:0x6d7c66});
  const diagTrees=()=>{const a=[];world.scene.traverse(o=>{if(o.name&&o.name.indexOf('Saltbreak trees')===0)a.push(o);});return a;};
  groundBtn.onclick=()=>{
    diagCheap=!diagCheap;
    for(const m of diagGrounds()){
      if(diagCheap){if(!diagSaved.has(m)){diagSaved.set(m,m.material);m.material=diagCheapFor(m.material);}}
      else if(diagSaved.has(m)){m.material=diagSaved.get(m);diagSaved.delete(m);}
    }
    groundBtn.textContent='Ground: '+(diagCheap?'cheap':'normal');
  };
  const treesBtn=document.createElement('button');
  treesBtn.type='button';treesBtn.textContent='Trees: on';
  treesBtn.style.cssText=groundBtn.style.cssText;
  if(URLQ.has('saltDiag'))diagBox.insertBefore(treesBtn,diagRead);
  let diagTreesOff=false;
  const diagTreeSaved=new Map();
  treesBtn.onclick=()=>{
    diagTreesOff=!diagTreesOff;
    for(const o of diagTrees()){
      if(diagTreesOff){if(!diagTreeSaved.has(o)){diagTreeSaved.set(o,o.visible);o.visible=false;}}
      else if(diagTreeSaved.has(o)){o.visible=diagTreeSaved.get(o);diagTreeSaved.delete(o);}
    }
    treesBtn.textContent='Trees: '+(diagTreesOff?'off':'on');
  };
  let diagFrames=0,diagT0=performance.now();
  const diagTick=()=>{
    diagBox.style.display=(G.state==='live'||G.state==='countdown'||G.state==='air')?'flex':'none';
    diagFrames++;const now=performance.now();const dt=now-diagT0;
    if(dt>=500){diagRead.textContent=(diagFrames*1000/dt).toFixed(0)+' fps · '+(dt/diagFrames).toFixed(1)+' ms';const cv=renderer.domElement;diagView.textContent=' · ratio '+renderer.getPixelRatio().toFixed(2)+' · '+cv.width+'x'+cv.height+' · view '+(VIEW_M?VIEW_M+'m':'full');diagFrames=0;diagT0=now;}
    requestAnimationFrame(diagTick);
  };
  requestAnimationFrame(diagTick);
}
function saltAt(spot){
 const p=G.player,s=saltSpots[spot];if(!p||!s||world.mapId!=='saltbreakReview')return false;
 const y=groundAt(s[0],s[1],43,70);if(y===null)return false;
 p.pos.set(s[0],y,s[1]);p.mover.pos.copy(p.pos);p.mover.vel?.set(0,0,0);p.mover.grounded=true;
 p.yaw=Math.atan2(-(s[2]-s[0]),-(s[3]-s[1]));p.pitch=0;p.mover.lastSafe?.copy(p.pos);p.mover.lastSafePos?.copy(p.pos);
 return true;
}
async function saltEnter(bots){
 if(saltMode||G.state!=='menu')return;
 for(const b of saltLobbyBtns.children)b.disabled=true;
 saltMessage.textContent='Loading Saltbreak review…';
 audioUnlock();
 try{
  if(!saltReady)saltReady=import('./saltbreak-hills.js').then(({composeSaltbreakHills})=>composeSaltbreakHills(renderer,THREE)).catch(e=>{saltReady=null;throw e;});
  const [asset,ready]=await Promise.all([saltReady,ensureKeys(matchList(G.sel,'saltbreakReview'),{onProgress:()=>{}})]);
  if(!ready)throw Error('Match audio, actors or gear could not load.');
  saltMode={id:'saltbreak-private',name:'SALTBREAK PRIVATE',map:'SALTBREAK COAST',mapKey:'saltbreakReview',playable:true,blue:bots?4:1,red:bots?4:0};
  ensureWorld('saltbreakReview',asset);
  startMatch();G.countT=.18;saltAt('mill');saltReviewStatus(asset);
 }catch(e){saltMode=null;saltMessage.textContent=e.message||String(e);console.error(e);for(const b of saltLobbyBtns.children)b.disabled=false;ui.hideLoading();ui.showMenu(true);}
}
function saltReviewStatus(asset){
 saltMessage.textContent=asset.stats.failure||'Saltbreak private editor review';
 saltMessage.toggleAttribute('data-review-error',!!asset.stats.failure);
 saltToggle.disabled=!!asset.stats.failure;
 saltToggle.textContent='Static light: '+(asset.active?'Baked':'Original');
 saltLobbyBtns.hidden=true;saltCtrls.hidden=false;
}
function saltStats(){
 if(!saltReadout)return;
 let now=performance.now();saltFrames++;
 if(!saltTime)saltTime=now;
 if(now-saltTime>=1000){const r=renderer.info.render;const f=Math.round(saltFrames*1000/(now-saltTime));saltReadout.textContent=f+' FPS · '+r.calls+' draws · '+r.triangles+' tris · '+renderer.domElement.width+' × '+renderer.domElement.height;saltFrames=0;saltTime=now;}
}
function mountSaltbreakReview(){
 saltPanel=document.createElement('aside');saltPanel.id='sb-private';saltPanel.setAttribute('aria-label','Private Saltbreak review');
 saltPanel.innerHTML='<p>Saltbreak private editor review</p><div class="sb-entry"><button type="button">Solo review</button><button type="button">8 fighters</button></div><div class="sb-test" hidden><button type="button">Static light: Baked</button><select aria-label="Review landmark"><option value="mill">Mill</option><option value="gannet">Gannet</option><option value="crown">Crown</option></select><button type="button" class="sb-back">Lobby</button></div><small></small>';
 saltPanel.querySelectorAll('div[hidden]').forEach(x=>x.style.display='none');
 saltMessage=saltPanel.querySelector('p');saltLobbyBtns=saltPanel.querySelector('.sb-entry');saltCtrls=saltPanel.querySelector('.sb-test');saltToggle=saltCtrls.firstElementChild;saltReadout=saltPanel.querySelector('small');
 saltLobbyBtns.children[0].onclick=()=>saltEnter(false);saltLobbyBtns.children[1].onclick=()=>saltEnter(true);
 saltToggle.onclick=()=>{const a=world.saltbreakReview;if(a){a.setBake(!a.active);saltToggle.textContent='Static light: '+(a.active?'Baked':'Original');saltTime=0;saltFrames=0;}};
 saltCtrls.querySelector('select').onchange=e=>saltAt(e.target.value);
 saltCtrls.querySelector('.sb-back').onclick=()=>{togglePause(false);backToMenu();};
 const sync=()=>{const match=!!saltMode;saltPanel.toggleAttribute('data-review-match',match);saltLobbyBtns.style.display=match?'none':'flex';saltCtrls.style.display=match?'flex':'none';if(!match&&saltLobbyBtns.hidden){saltLobbyBtns.hidden=false;for(const b of saltLobbyBtns.children)b.disabled=false;saltReadout.textContent='';}requestAnimationFrame(sync);};
 /* review panel removed for the airbase build */ sync();
 if(URLQ.has('saltDiag'))window.__saltEditor={get world(){return world;},get game(){return G;},get vm(){return viewModel;},get camera(){return camera;},renderer,groundAt,saltAt,enter:saltEnter,THREE};
}
