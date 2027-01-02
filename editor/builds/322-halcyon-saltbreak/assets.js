import { INVENTORY,SIDECARS } from './delivery-inventory.js';
import { MUSE_DANCES } from './muse-dances.js';
// Asset loading: light lobby boot + on-demand bundles with size/progress prompts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BR2_STRUCTURES } from './br2-manifest.js';
import { FF_TEX, FF_KEYS } from './ff-manifest.js';
import { arenaAssets, SQUAD_ARENAS } from './squad-arenas.js';
import { RANK_TIERS, RANK_MODELS, resolveRank } from './ranks.js';

// ---- asset registry ----
export const BAY_DANCE_IDS=['bboy','breakdance_1','breakdance_3','gangnam_style','hip_hop_dancing','robot_hip_hop','thriller'];
import { COMBAT_ANIMATION_USE, combatAnimationKey, isNativeGoldClip } from './combat-animation-packs.js';
import { GOLD_TRANSLATION } from './gold-rig-offsets.js';
const COMBAT_ANIMATION_KEYS=Object.keys(COMBAT_ANIMATION_USE).map(combatAnimationKey);
const combatClips={};

export const WEAPON_IDS = ['ak47','m4a1','scar','mp40','ump','m1014','spas12','awm','kar98k','m249','deagle','knife','axe'];
const SOUND_IDS = ['rifle','carbine','smg','mg','shotgun','sniper','pistol','deagle','knife','dryfire','reload','pump','kill','death','hurt','hurt2','jump','land','step','step_hard','br_wind','spawn','victory','buy','hit','click','medkit','equip','select','engine','mag_out','mag_in','bolt_pull','jingle'];
const CAR_IDS = ['corvette','gtr','monster','truck70'];
const DEFS = {
  transport: { url:'builds/304-melee-grip-dl/plane-grey.glb',kind:'gltf' },
  gloo_tex:  { url: 'models/gloo/frost.ktx2', kind:'ktx2' },
  wall:      { url: 'models/frost_wall.glb', kind: 'gltf' },
  nade:      { url: 'models/bomb.glb', kind: 'gltf' },
  backpack:  { url: 'models/backpack.glb', kind: 'gltf' },
  [DEFAULT_OP]: { url: 'models/operative-gold-v1.glb', kind: 'gltf' },
  pet_carrot:  { url: 'models/pets/carrot.glb', kind: 'gltf' },
  pet_leminha: { url: 'models/pets/leminha.glb', kind: 'gltf' },
  pet_puppy:   { url: 'models/pets/puppy.glb', kind: 'gltf' },
  pet_doberman: { url: 'models/pets/doberman.glb', kind: 'gltf' },
  garage:    { url: 'models/garage.glb', kind: 'gltf' },
  garagecol: { url: 'models/garage-collision.glb', kind: 'gltf' },
  ammo_light:   { url: 'models/ammo-light.glb', kind: 'gltf' },
  ammo_heavy:   { url: 'models/ammo-heavy.glb', kind: 'gltf' },
  ammo_pistol:  { url: 'models/ammo-pistol.glb', kind: 'gltf' },
  ammo_shotgun: { url: 'models/ammo-shotgun.glb', kind: 'gltf' },
  ammo_sniper:  { url: 'models/ammo-sniper.glb', kind: 'gltf' },
  music:     { url: 'audio/lobby.mp3', kind: 'music' },
};
const motionPaths=Object.freeze({"lobby":"builds/304-melee-grip-dl/runtime/lobby.js","bay":"builds/304-melee-grip-dl/runtime/bay.js","match":"builds/304-melee-grip-dl/runtime/match.js","classic":"builds/304-melee-grip-dl/runtime/classic.js","muse":"builds/304-melee-grip-dl/runtime/muse.js"});
const motionGroups=Object.freeze({"lobby":["anims"],"bay":["anims_bay","animsx"],"match":["anims_combat","idlef","operative_jumps","mixamo_1","mixamo_2","mixamo_3","mixamo_4","mixamo_5","mixamo_6","mixamo_7","mixamo_8"],"classic":["dances","bay_dance_bboy","bay_dance_breakdance_1","bay_dance_breakdance_3","bay_dance_gangnam_style","bay_dance_hip_hop_dancing","bay_dance_robot_hip_hop","bay_dance_thriller"],"muse":["bay_dance_muse_chicken","bay_dance_muse_house","bay_dance_muse_macarena","bay_dance_muse_northern_soul","bay_dance_muse_robot_hip_hop","bay_dance_muse_samba","bay_dance_muse_step_hip_hop","bay_dance_muse_swing","bay_dance_muse_twist","bay_dance_muse_ymca"]});
const motionRuntime=new Map(), motionInflight=new Map();
export const gameMotion=n=>motionRuntime.get(n);
for(const [stage,names] of Object.entries(motionGroups))for(const key of names)
  DEFS[key]={url:motionPaths[stage],stage,kind:'motion'};
for (const k of ['dust','road','plaster','rail','dock','orchard','container','concrete','planks','burlap','bay-brick','bay-floor','bay-steel']) DEFS['arena_tex_'+k]={url:`models/arenas/tex/${k}.ktx2`,kind:'ktx2'};
for (const [k,url] of Object.entries(FF_TEX)) DEFS[k]={url,kind:'ktx2'};
for (const w of WEAPON_IDS) DEFS[w] = { url: `models/weapons/${w}.glb`, kind: 'weapon' };
// rank badge models on the lobby podium (ranks.js: RANK_MODELS)
for (const t of RANK_TIERS) DEFS['rank_' + t] = { url: RANK_MODELS[t], kind: 'gltf' };

// Supplied full BR archipelago pack (Dec 14), opt-in via ?br2. Composed into a
// world by br2-world.js instead of shipping as one merged map GLB.
DEFS.br2_terrain = { url: 'models/br2/terrain-verdant-grass-v1.glb', kind: 'gltf' };
DEFS.br2_prop_tree = { url: 'models/br2/props/tree.glb', kind: 'gltf' };
DEFS.br2_prop_rock = { url: 'models/br2/props/rock.glb', kind: 'gltf' };
DEFS.br2_prop_col = { url: 'builds/88-new-island-layout-v2/prop-colliders.glb', kind: 'gltf' };
for (const s of BR2_STRUCTURES) DEFS['br2_st_' + s.name.replace(/[^A-Za-z0-9_-]/g, '-')] = { url: s.url, kind: 'gltf' };
for (const d of ['scatter', 'placements_padded', 'placements_pack02', 'placements_breakers', 'placements_compounds', 'placements_compounds-big']) {
  DEFS['br2_data_' + d] = { url: `models/br2/data/${d.replace(/_/g, '-')}.json`, kind: 'json' };
}
DEFS.br2_data_scatter.url='builds/88-new-island-layout-v2/scatter.json';
DEFS.br2_data_placements_padded.url='builds/88-new-island-layout-v2/houses.json';
export const BR2_KEYS = Object.keys(DEFS).filter(k => k.startsWith('br2_'));
DEFS.br2_parked = { url: 'builds/88/parked-b85.bin', kind: 'optionalParked' };
const alternateAudio = {step:'118/step-soft.ogg',step_hard:'118/step-hard.ogg',br_wind:'118/br-wind.ogg',equip:'118/equip.mp3',select:'118/select.mp3',engine:'118/engine-loop-v2.ogg',mag_out:'118/mag-out.ogg',mag_in:'118/mag-in.mp3',bolt_pull:'118/bolt-pull.mp3',jingle:'118/click-thud-bolt.mp3'};
for (const s of SOUND_IDS) DEFS['snd_' + s] = { url: 'audio/'+(alternateAudio[s]||`${s}.mp3`), kind:'sound', snd:s };
for (const c of CAR_IDS) DEFS['car_' + c] = { url: `models/cars/${c}.glb`, kind: 'gltf' };

const PET_KEY = { carrot: 'pet_carrot', leminha: 'pet_leminha', puppy: 'pet_puppy', doberman: 'pet_doberman' };

// bundle lists (keys into DEFS)
export function lobbyList(sel) {
  const l = [DEFAULT_OP, 'anims', 'music', 'snd_click', 'ak47', 'm4a1', 'awm'];
  const pk = PET_KEY[sel.pet || 'carrot'];
  if (pk) l.push(pk);
  const rk = 'rank_' + resolveRank(sel.mode);
  if (!l.includes(rk)) l.push(rk);
  const car = CAR_IDS.includes(sel.car) ? sel.car : 'corvette';
  const ck = 'car_' + car;
  if (!l.includes(ck)) l.push(ck);
  return l;
}
import { AMMO, DEFAULT_OP } from './config.js';

export function matchList(sel, mapKey) {
  const explore = mapKey === 'lagoon';
  const EXPLORE_SOUNDS = ['jump', 'land', 'step', 'step_hard', 'spawn', 'click', 'select'];
  const l = explore ? [] : ['anims_bay','animsx','anims_combat','wall','gloo_tex','nade','ak47','m4a1','deagle'];
  if(!explore&&mapKey!=='friend') l.push(...COMBAT_ANIMATION_KEYS);
  if (mapKey==='br2' || mapKey==='ffbay') l.push('operative_jumps');
  if (mapKey === 'br2') l.push(...BR2_KEYS, 'transport', 'car_gtr', 'car_truck70', 'br2_parked', ...WEAPON_IDS.filter(id => !l.includes(id)), ...Object.values(AMMO).map(a => a.key));
  else if (mapKey === 'ffbay') l.push(...FF_KEYS, 'transport', 'car_gtr', 'car_truck70', ...WEAPON_IDS.filter(id => !l.includes(id)), ...Object.values(AMMO).map(a => a.key));
  else if (Object.hasOwn(SQUAD_ARENAS,mapKey)) l.push(...arenaAssets(mapKey));
  else if (mapKey === 'garage') l.push('garage','garagecol');
  else if (mapKey === 'saltbreakReview') l.push('transport');
  else throw new Error('Unknown match map: ' + mapKey);
  for (const s of SOUND_IDS) if (!explore || EXPLORE_SOUNDS.includes(s)) l.push('snd_' + s);
  if (sel.wep && !explore && !l.includes(sel.wep)) l.push(sel.wep);
  // the backup slot (SWAP) needs its own model in hand, otherwise the fallback shows an AK
  const bk = sel.wep === 'deagle' ? 'ump' : 'deagle';
  if (!explore && !l.includes(bk)) l.push(bk);
  const pk = PET_KEY[sel.pet || 'carrot'];
  if (pk && !l.includes(pk)) l.push(pk);
  return l;
}

export const A = { gltf: {}, weapons: {}, clips: {}, danceClips: [], sounds: {}, music: null, data: {} };

const loaded = new Set();         // keys parsed/ready this session
export const isLoaded = (k) => loaded.has(k);

let R = null;                     // renderer for anisotropy bumps
let ktx2 = null;
const brSidecarTextures = new Map();
let basisReady = false;
// One download/decode for each unchanged New Island sidecar, even on an
// HTTP server that never caches. Each glTF parser gets its own Texture so its
// sampler, color-space, UVs and transforms stay independent.
class IslandKTX2Loader extends KTX2Loader {
  init() {
    const ready=super.init();
    if(!basisReady)ready.then(()=>{basisReady=true;},()=>{});
    return ready;
  }
  load(url,onLoad,onProgress,onError) {
    const root=new URL('models/br2/tex/',location.href).href;
    const href=new URL(url,location.href).href;
    if(!href.startsWith(root)||!href.endsWith('.ktx2'))return super.load(url,onLoad,onProgress,onError);
    let ready=brSidecarTextures.get(href);
    if(!ready){
      ready=new Promise((resolve,reject)=>super.load(url,resolve,onProgress,reject)).catch(error=>{brSidecarTextures.delete(href);throw error;});
      brSidecarTextures.set(href,ready);
    }
    ready.then(texture=>onLoad?.(texture.clone())).catch(error=>onError?.(error));
  }
}

function gltfLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (R) {
    if (!ktx2) ktx2 = new IslandKTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(R);
    loader.setKTX2Loader(ktx2);
  }
  return loader;
}
// load a one-off model that is not in the shared manifest (the waiting room's
// parked plane lives inside its own build folder)
export function loadBuildModel(url) {
  return gltfLoader().loadAsync(url).then((g) => { bumpAniso(g.scene); return g; });
}
function bumpAniso(root) {
  if (!R || !root || !root.traverse) return;
  const q = new URLSearchParams(location.search);
  const maxAniso = (q.has('test') && !q.has('hq')) ? 4 : R.capabilities.getMaxAnisotropy();
  const seen = new Set();
  root.traverse(o => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) for (const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']) {
      const t = m[k];
      if (t && !seen.has(t)) { seen.add(t); t.anisotropy = maxAniso; t.needsUpdate = true; }
    }
  });
}
function refreshClips() {
  A.clips = {};
  // looping locomotion clips carry baked-in root motion: the visual character
  // drifted up to ~2 m ahead of its physics position, then snapped back every
  // loop (his "walking snaps back" report). Strip the net linear drift from
  // the Hips position track and keep the bob and sway. One-shot clips
  // (deaths, jumps, transitions) keep their root motion.
  const LOCO = new Set(['walking', 'rifle_run', 'run_unarmed', 'run_backwards', 'walking_backwards',
    'crouch_walk', 'strafe', 'strafe_left', 'strafe_right', 'strafe_2', 'firing_rifle_walking',
    'walk_unarmed', 'walk_forward_rifle', 'pistol_walk', 'walk_backward_unarmed', 'run_backward_unarmed',
    'walk_unarmed_v2', 'strafe_left_unarmed', 'strafe_right_unarmed',
    'prone_crawl', 'prone_forward', 'prone_turn', 'prone_reload', 'breathing_idle', 'rifle_aiming_idle', 'crouch_idle',
    'crouch_idle_unarmed', 'melee_idle', 'prone_idle', 'breathing_idle_f']);
  const animSources = [A.gltf.anims,A.gltf.anims_bay,A.gltf.animsx,A.gltf.anims_combat,A.gltf.idlef].filter(Boolean);
  for (const clip of animSources.flatMap(g => g.animations)) {
    if (LOCO.has(clip.name)) {
      for (const tr of clip.tracks) {
        if (!tr.name.endsWith('.position') || tr.name.split('.')[0] !== 'Hips') continue;
        const times = tr.times, v = tr.values, n = times.length, T = times[n - 1] - times[0];
        if (T <= 0) continue;
        for (let a = 0; a < 3; a++) {
          const drift = v[(n - 1) * 3 + a] - v[a];
          if (Math.abs(drift) < 20) continue;   // rig centimeters: only real travel, not sway
          for (let i = 0; i < n; i++) v[i * 3 + a] -= drift * (times[i] - times[0]) / T;
        }
      }
    }
    if (clip.name === 'breathing_idle_f') clip.tracks = clip.tracks.filter(t => !/^(Cloak|Neck1)/.test(t.name));
    A.clips[clip.name] = clip;
  }
  // Distinct knockdown: the first fall of the recovered death_back clip, held
  // on its last frame. The old path reused crouch_to_prone into prone_idle,
  // which read as the prone animation (Fares called this out).
  const db = A.clips.death_back;
  if (db && !A.clips.knockdown) A.clips.knockdown = THREE.AnimationUtils.subclip(db, 'knockdown', 0, 34, 30);
  // Compose recovered upper-body firing over direction-specific lower-body
  // motion. Legs keep their original gait; the arms loop a firing motion.
  const fire = A.clips.firing_rifle;
  if (fire) for (const gait of ['walk_forward_rifle','walking_backwards','strafe_left','strafe_right','crouch_walk']) {
    const base = A.clips[gait]; if (!base) continue;
    const upper = name => /^(Spine[12]?|Neck|Head|(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand))/.test(name);
    const fireTracks = new Map(fire.tracks.filter(t=>upper(t.name)).map(t=>[t.name,t]));
    const tracks = base.tracks.map(t=>{
      const f=fireTracks.get(t.name);if(!f||!fire.duration)return t;
      const q=t.clone(), sample=f.createInterpolant(new Float32Array(f.getValueSize()));
      const count=Math.max(2,Math.round(base.duration*30)+1), size=f.getValueSize();
      const times=new Float32Array(count), values=new Float32Array(count*size);
      const loop=Math.max(1,Math.round(base.duration/fire.duration));
      for(let i=0;i<count;i++){
        times[i]=i*base.duration/(count-1);
        const phase=(i*loop/(count-1))%1;
        values.set(sample.evaluate(phase*fire.duration),i*size);
      }
      return new q.constructor(q.name,times,values,q.getInterpolation());
    });
    A.clips[gait+'__fire']=new THREE.AnimationClip(gait+'__fire',base.duration,tracks);
  }
  // Build 300 (Fares, Dec 31: "hitting someone doesn't have to stop ur legs while
  // running and mix the rest"): one-shot upper-body actions - punch, axe swing,
  // knife stab, grenade throw, shot - ride over the ground gait instead of
  // replacing it. The gait's own tracks are resampled across the action's
  // duration so the stride keeps cycling, and the chest/neck/head/arms come
  // from the action clip untouched. Built lazily per (gait, action) pair.
  A.mixUpper = (base, action, name, duration) => {
    if (!base || !action || !action.tracks || !action.tracks.length) return null;
    const UPPER = /^(Spine[0-9]*|Neck[0-9]*|Head|(?:Left|Right)(?:Shoulder|Clavicle|Arm|ForeArm|Hand)[^.]*)\.(?:quaternion|position)$/;
    const upper = new Map(action.tracks.filter(t => UPPER.test(t.name)).map(t => [t.name, t]));
    if (!upper.size) return null;
    // Build 301: the caller may ask for a longer window than the action clip
    // (a short punch over a 0.5 s melee window froze the legs on its last
    // resampled frame). The gait always cycles across the whole window.
    const dur = Math.max(0.1, duration || action.duration || base.duration || 1);
    const count = Math.max(2, Math.round(dur * 30) + 1);
    const times = new Float32Array(count);
    for (let i = 0; i < count; i++) times[i] = i * dur / (count - 1);
    const loop = Math.max(0.05, base.duration || dur);
    const goldBase = isNativeGoldClip(base.name);   // fitted clips carry no extra offset
    const tracks = [];
    for (const t of base.tracks) {
      if (upper.has(t.name)) continue;              // the arms come from the action
      const size = t.getValueSize();
      const sample = t.createInterpolant(new Float32Array(size));
      const values = new Float32Array(count * size);
      for (let i = 0; i < count; i++) values.set(sample.evaluate(times[i] % loop), i * size);
      // Same fitted-rig translation the mixer gets from fitClip(), so the hips
      // do not jump when the composite takes over from the plain gait.
      if (!goldBase && t.name.endsWith('.position')) {
        const offset = GOLD_TRANSLATION[t.name.slice(0, -9)];
        if (offset && !offset.every(v => Math.abs(v) < 0.0001)) {
          for (let i = 0; i < values.length; i++) values[i] += offset[i % 3];
        }
      }
      const copy = t.clone();
      tracks.push(new copy.constructor(copy.name, times, values, copy.getInterpolation()));
    }
    tracks.push(...upper.values());
    return new THREE.AnimationClip(name, dur, tracks);
  };
  if(A.clips.hit_reaction){
    const src=A.clips.hit_reaction, ref=src.clone();
    const tracks=src.tracks.filter(t=>/^(Spine[12]?|Neck|Head|(?:Left|Right)(?:Shoulder|Arm|ForeArm))\.quaternion$/.test(t.name)).map(t=>t.clone());
    const hit=new THREE.AnimationClip('combat_hurt',src.duration,tracks);
    THREE.AnimationUtils.makeClipAdditive(hit,0,ref,30);A.clips.combat_hurt=hit;
  }
  Object.assign(A.clips,combatClips);
  for(const clip of A.gltf.operative_jumps?.animations || []) A.clips[clip.name] = clip;
  A.danceClips = A.gltf.dances ? A.gltf.dances.animations : [];
}

// ---- manifest (file sizes, for the download prompt) ----
let MANIFEST = null;
async function manifest() {
  if (!MANIFEST) {
    MANIFEST={files:{...INVENTORY}};
  }
  return MANIFEST;
}
const fmtMB = (b) => (b / 1000000).toFixed(1) + ' MB';

// ---- persistent cache (Cache API) ----
const CACHE_NAME = 'ih-assets-v1';
const RESIZED_LOOT = new Set(['scar','awm','m1014','mp40','spas12','ump','m249'].map(w => `models/weapons/${w}.glb`));
const cacheURL = url => RESIZED_LOOT.has(url) ? url + '?v=loot-1k' : url;
async function cacheGet(url) {
  try { const c = await caches.open(CACHE_NAME); const hit = await c.match(cacheURL(url)); return hit ? await hit.arrayBuffer() : null; }
  catch (e) { return null; }
}
async function cachePut(url, buf) {
  try { const c = await caches.open(CACHE_NAME); await c.put(cacheURL(url), new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); }
  catch (e) {}
}
async function cachedKeys(keys) {
  const out = new Set();
  try {
    const c = await caches.open(CACHE_NAME);
    // Parallel, not one key at a time: a serial walk of a few hundred keys on a cold
    // cache can blow the caller's wait and kill the whole launch.
    await Promise.all(keys.map(async (k) => {
      if (motionRuntime.has(DEFS[k].stage)) { out.add(k); return; }
      if (await c.match(cacheURL(DEFS[k].url))) out.add(k);
    }));
  } catch (e) {}
  return out;
}

// Keep Play responsive if Android's cache or one parse never settles. Do not
// throw away the cache: a canceled read/download can be reused on the next tap.
function entryWait(value, signal, ms, label) {
  if (!signal && !ms) return value;
  if (signal?.aborted) { Promise.resolve(value).catch(()=>{}); return Promise.reject(signal.reason); }
  return new Promise((resolve, reject) => {
    const finish = (fn, result) => { clearTimeout(timer); signal?.removeEventListener('abort', abort); fn(result); };
    const abort = () => finish(reject, signal.reason);
    const timer = ms ? setTimeout(() => finish(reject, new Error(label + ' took too long')), ms) : null;
    signal?.addEventListener('abort', abort, { once: true });
    Promise.resolve(value).then(v => finish(resolve, v), e => finish(reject, e));
  });
}
// Optional immutable BR2 visual bundle: content-length is the gzip size on Pages.
async function loadOptionalParked(url, signal) {
  const expected=MANIFEST.files[url];
  if(!Number.isInteger(expected)||expected<1)throw Error('Missing parked visual size');
  const { prepareParkedVisual }=await import('./br-parked-visuals.js');
  const hit=await entryWait(cacheGet(url),signal,3000,'Reading parked car visuals');
  if(hit?.byteLength===expected){try{prepareParkedVisual(hit);return;}catch{}}
  const request=new AbortController();
  const abort=()=>request.abort(signal.reason);
  signal?.addEventListener('abort',abort,{once:true});
  try {
    signal?.throwIfAborted();
    const bytes=await entryWait((async()=>{
      const response=await fetch(url,{signal:request.signal});
      if(!response.ok)throw Error('Parked car visuals HTTP '+response.status);
      return response.arrayBuffer();
    })(),signal,15000,'Downloading parked car visuals');
    if(bytes.byteLength!==expected)throw Error('Wrong parked visual size');
    prepareParkedVisual(bytes);
    void cachePut(url,bytes);
  } finally { signal?.removeEventListener('abort',abort);request.abort(); }
}
// ---- download one file with byte progress; partial progress survives stalls ----
const partURL = url => { const u = cacheURL(url); return u + (u.includes('?') ? '&' : '?') + 'ihpart=1'; };
async function partGet(url) {
  try {
    const c = await caches.open(CACHE_NAME); const hit = await c.match(partURL(url));
    if (!hit) return null;
    return { buf: await hit.arrayBuffer(), total: +hit.headers.get('x-ih-total') || 0, etag: hit.headers.get('x-ih-etag') || '', lastMod: hit.headers.get('x-ih-mod') || '' };
  } catch (e) { return null; }
}
async function partPut(url, chunks, got, total, etag, lastMod) {
  try {
    const buf = new Uint8Array(got); let off = 0;
    for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
    const c = await caches.open(CACHE_NAME);
    await c.put(partURL(url), new Response(buf, { headers: { 'content-type': 'application/octet-stream', 'x-ih-total': String(total), 'x-ih-etag': etag || '', 'x-ih-mod': lastMod || '' } }));
  } catch (e) {}
}
async function partDel(url) { try { const c = await caches.open(CACHE_NAME); await c.delete(partURL(url)); } catch (e) {} }
async function dlBytes(url, onprog, signal) {
  signal?.throwIfAborted();
  const hit = await entryWait(cacheGet(url), signal, signal ? 30000 : 0, 'Reading saved asset');
  if (hit) { if (onprog) onprog(hit.byteLength, hit.byteLength); return hit; }
  const known = (MANIFEST && MANIFEST.files[url]) || 0;
  const saved = known > 262144 ? await entryWait(partGet(url), signal, signal ? 30000 : 0, 'Reading saved progress') : null;
  let got = saved ? saved.buf.byteLength : 0;
  // Saved bytes already cover the expected file: never ask for a range past the end.
  if (saved && known && got >= known) {
    const done = new Uint8Array(got); done.set(new Uint8Array(saved.buf), 0);
    void cachePut(url, done.slice(0)); void partDel(url);
    if (onprog) onprog(got, got);
    return done.buffer;
  }
  let etag = saved?.etag || '', lastMod = saved?.lastMod || '';
  // Assembled bytes so far; kept across attempts so each retry resumes where the
  // last one stalled instead of starting over.
  let base = saved ? [new Uint8Array(saved.buf)] : null;
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const request = signal && new AbortController();
    const abort = () => request?.abort(signal.reason);
    signal?.addEventListener('abort', abort, { once: true });
    const chunks = [];
    try {
      if (attempt) await new Promise(r => setTimeout(r, 600 * attempt * attempt));
      signal?.throwIfAborted();
      const headers = {};
      if (got) { headers.range = 'bytes=' + got + '-'; if (etag || lastMod) headers['if-range'] = etag || lastMod; }
      const resp = await entryWait(fetch(cacheURL(url), { signal: request?.signal, headers }), signal, signal ? 35000 : 0, 'Waiting for download');
      if (resp.status === 416) { await partDel(url); got = 0; base = null; lastErr = new Error('HTTP 416 ' + url); continue; }
      if (resp.status !== 200 && resp.status !== 206) throw new Error('HTTP ' + resp.status + ' ' + url);
      if (resp.status === 206) {
        const m = (resp.headers.get('content-range') || '').match(/^bytes\s+(\d+)-\d+\/(\d+)$/);
        if (!m || +m[1] !== got) throw new Error('Bad partial response ' + url);
        if (known && +m[2] !== known) throw new Error('File changed during download ' + url);
      } else {
        // Server declined the resume (or no partial was sent): start fresh.
        got = 0; base = null;
        etag = resp.headers.get('etag') || etag;
        lastMod = resp.headers.get('last-modified') || lastMod;
      }
      // A proxy can gzip the response, so content-length may be the compressed
      // size while fetch hands us the decoded body (and the encoding header can
      // be stripped). The only trustworthy total is the manifest's exact size.
      const total = known || 0;
      const reader = resp.body.getReader();
      for (;;) {
        const { done, value } = await entryWait(reader.read(), signal, signal ? 35000 : 0, 'Receiving download');
        if (done) break;
        chunks.push(value); got += value.byteLength;
        if (onprog) onprog(got, total);
      }
      if (total && got !== total) throw new Error('Incomplete download ' + url);
      const all = base ? [...base, ...chunks] : chunks;
      const buf = new Uint8Array(got); let off = 0;
      for (const c of all) { buf.set(c, off); off += c.byteLength; }
      cachePut(url, buf.slice(0));
      partDel(url);
      return buf.buffer;
    } catch (e) {
      request?.abort();
      signal?.throwIfAborted();
      lastErr = e;
      if (chunks.length) base = base ? [...base, ...chunks] : chunks;
      if (got > 65536 && known && base) await partPut(url, base, got, known, etag, lastMod);
      console.warn('[dl] retry ' + (attempt + 1) + '/3 ' + url + ' ' + (e && e.message || e));
    } finally { signal?.removeEventListener('abort', abort); }
  }
  throw lastErr;
}

// ---- download prompt overlay ----
const AUTO = new URLSearchParams(location.search).has('test');
let dlEl = null;
function dlUi() {
  if (dlEl) return dlEl;
  const st = document.createElement('style');
  st.textContent = `
#dl{position:fixed;inset:0;background:rgba(4,8,6,.72);display:flex;align-items:center;justify-content:center;z-index:90;font-family:inherit}
#dl .box{background:#101827;border:1px solid #2a3a4d;border-radius:14px;padding:22px 24px;width:min(340px,86vw);text-align:center;color:#e8eef4}
#dl .t{font-weight:800;letter-spacing:.08em;font-size:15px;margin-bottom:6px}
#dl .s{color:#9fb2c5;font-size:12.5px;margin-bottom:14px}
#dl .bar{height:8px;background:#1e2b3a;border-radius:6px;overflow:hidden;margin-bottom:8px;display:none}
#dl .bar i{display:block;height:100%;width:0;background:#f5a623;border-radius:6px;transition:width .15s}
#dl .pct{font-size:12px;color:#9fb2c5;margin-bottom:12px;display:none}
#dl button{background:#f5a623;color:#1a1206;border:0;border-radius:10px;font-weight:800;letter-spacing:.06em;padding:11px 26px;font-size:14px;cursor:pointer}
#dl .x{background:none;color:#8a9aac;font-weight:600;margin-left:10px;padding:11px 10px;font-size:13px}`;
  document.head.appendChild(st);
  const el = document.createElement('div');
  el.id = 'dl'; el.style.display = 'none';
  el.innerHTML = `<div class="box"><div class="t"></div><div class="s"></div><div class="bar"><i></i></div><div class="pct"></div><button class="go">DOWNLOAD</button><button class="x">NOT NOW</button></div>`;
  document.body.appendChild(el);
  dlEl = { el, t: el.querySelector('.t'), s: el.querySelector('.s'), bar: el.querySelector('.bar'), fill: el.querySelector('.bar i'), pct: el.querySelector('.pct'), go: el.querySelector('.go'), x: el.querySelector('.x') };
  return dlEl;
}
function dlConfirm(title, bytes, wireBytes, signal, planned=null) {
  const u = dlUi();
  return new Promise((res) => {
    u.t.textContent = title;
    // Raw file size is exact; data use is the measured compressed size when we
    // have it for every file, labeled as an estimate since caches/networks vary.
    u.s.textContent = planned ? (planned.unknown ? 'At least ' : 'About ') + (Math.ceil(bytes/100000)/10).toFixed(1) + ' MB of files planned · includes map textures' + (planned.unknown ? ' · some sizes unknown' : '') + ' · cache, compression and retries affect data use' : (wireBytes ? fmtMB(bytes) + ' of game files · about ' + fmtMB(wireBytes) + ' of data' : 'Extra content · ' + fmtMB(bytes) + ' of game files (before compression)');
    u.bar.style.display = 'none'; u.pct.style.display = 'none';
    u.go.style.display = ''; u.x.style.display = ''; u.x.textContent = 'NOT NOW';
    u.el.style.display = 'flex';
    const done = ok => { signal?.removeEventListener('abort', abort); if (!ok) dlDone(); res(ok); };
    const abort = () => done(false);
    signal?.addEventListener('abort', abort, { once: true });
    u.cancel = abort;
    u.go.onclick = () => done(true);
    u.x.onclick = () => done(false);
  });
}
function dlProgress(frac, label, got, total) {
  const u = dlUi();
  u.go.style.display = 'none'; u.x.style.display = 'none';
  // Build 304: the stylesheet hides .bar and .pct (display:none); resetting to ''
  // brought that back, so a long download showed no bar, no percentage and no way
  // out. Show real progress and keep an escape hatch.
  u.bar.style.display = 'block'; u.pct.style.display = 'block';
  u.x.style.display = ''; u.x.textContent = 'CANCEL'; u.x.onclick = () => u.cancel && u.cancel();
  u.fill.style.width = Math.round(frac * 100) + '%';
  const mb = (typeof got === 'number' && total) ? fmtMB(Math.min(got, total)) + ' / ' + fmtMB(total) + ' · ' : '';
  u.pct.textContent = mb + Math.round(frac * 100) + '% · ' + label;
}
export function dlDone() { if (dlEl) dlEl.el.style.display = 'none'; }
function dlError(label, msg, signal) {
  const u = dlUi();
  return new Promise((res) => {
    u.t.textContent = 'DOWNLOAD FAILED';
    u.s.textContent = label + ' - ' + msg + ' - check connection, then retry';
    u.bar.style.display = 'none'; u.pct.style.display = 'none';
    u.go.textContent = 'RETRY'; u.go.style.display = ''; u.x.style.display = '';
    u.el.style.display = 'flex';
    const done = ok => { signal?.removeEventListener('abort', abort); u.go.textContent = 'DOWNLOAD'; dlDone(); res(ok); };
    const abort = () => done(false);
    signal?.addEventListener('abort', abort, { once: true });
    u.go.onclick = () => done(true);
    u.x.onclick = () => done(false);
  });
}

async function prepareGameMotion(d,onProgress,signal){
  if(motionRuntime.has(d.stage))return motionRuntime.get(d.stage);
  let active=motionInflight.get(d.stage);
  if(!active){
    active=(async()=>{
      const buf=await dlBytes(d.url,onProgress,signal);
      const url=URL.createObjectURL(new Blob([buf],{type:'text/javascript'}));
      try{
        const mod=await import(url);
        if(typeof mod.createMotion!=='function')throw new Error('Invalid game runtime '+d.stage);
        motionRuntime.set(d.stage,mod);return mod;
      }finally{URL.revokeObjectURL(url);}
    })().finally(()=>motionInflight.delete(d.stage));
    motionInflight.set(d.stage,active);
  }
  return await entryWait(active,signal,signal?120000:0,'Preparing '+d.stage);
}
async function loadKey(key,onProgress,signal){
  const d=DEFS[key];
  if(d.kind==='motion'){
    const runtime=await prepareGameMotion(d,onProgress,signal);
    const animations=await entryWait(runtime.createMotion(THREE,key),signal,signal?90000:0,'Preparing '+key);
    signal?.throwIfAborted();
    if(loaded.has(key))return;
    if(key.startsWith('mixamo_')){
      const names=COMBAT_ANIMATION_USE[key.split('_')[1]],clips=new Map(animations.map(c=>[c.name,c]));
      if(!names.every(name=>clips.has(name)))throw new Error('Incomplete combat motion: '+key);
      for(const name of names)combatClips[name]=runtime.keepHitRootOnCapsule(clips.get(name));
      Object.assign(A.clips,combatClips);
    }else{
      A.gltf[key]={animations};
      if(!key.startsWith('bay_dance_'))refreshClips();
    }
    loaded.add(key);return;
  }
  const buf=await dlBytes(d.url,onProgress,signal);
  const parseMs=Math.max(90000,Math.min(480000,Math.round(buf.byteLength*.25)));
  return await entryWait(registerKey(key,buf),signal,signal?parseMs:0,'Preparing '+key);
}

// ---- parse + register non-motion keys from their native asset bytes ----
async function registerKey(key, buf) {
  const d = DEFS[key];
  if (d.kind === 'gltf' || d.kind === 'weapon') {
    const gltf = await new Promise((res, rej) => gltfLoader().parse(buf, d.url.slice(0, d.url.lastIndexOf('/') + 1), res, rej));
    bumpAniso(gltf.scene);
    if (key === 'lagoon') {
      const { applyLagoonSplat } = await import('./lagoon-splat.js');
      await applyLagoonSplat(gltf, R?.capabilities?.getMaxAnisotropy?.() || 1);
    }
    if (key === 'br2_terrain') {
      // Supplied archipelago terrain: 4-way splat from its embedded images.
      if (!ktx2 && R) ktx2 = new IslandKTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(R);
      const { applyBr2Splat } = await import('./br2-world.js');
      await applyBr2Splat(gltf, ktx2, R?.capabilities?.getMaxAnisotropy?.() || 1, R);
    }
    if (d.kind === 'weapon') A.weapons[key] = gltf.scene; else A.gltf[key] = gltf;
    if(['anims','anims_bay','animsx','anims_combat','idlef','operative_jumps','dances'].includes(key))refreshClips();
  } else if (d.kind === 'ktx2') {
    if(!ktx2)ktx2=new IslandKTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(R);
    const url=URL.createObjectURL(new Blob([buf],{type:'image/ktx2'}));
    try {
      const t=await ktx2.loadAsync(url);
      t.anisotropy=Math.min(8,R?.capabilities.getMaxAnisotropy()||1); A.data[key]=t;
    } finally { URL.revokeObjectURL(url); }
  } else if (d.kind === 'json') {
    A.data[key] = JSON.parse(new TextDecoder().decode(buf));
  } else if (d.kind === 'sound') {
    A.sounds[d.snd] = buf;
    if (ctx) decodeSfx(d.snd, buf);
  } else if (d.kind === 'music') {
    A.music = buf;
    if (ctx) ctx.decodeAudioData(buf.slice(0), (ab) => { buffers.__music = ab; });
  }
  loaded.add(key);
}

// Measure the complete route plan, not just loader keys. It
// counts shared New Island sidecars once, as the loader does. Cache,
// compression and retries may change the actual transfer.
export async function confirmBRPlan(keys,extras,title,signal) {
  signal?.throwIfAborted();
  await entryWait(manifest(),signal,10000,'Reading asset list');
  const pending=[...new Set(keys)].filter(k=>!loaded.has(k));
  const cached=await entryWait(cachedKeys(pending),signal,8000,'Checking saved assets');
  const planned=new Set();
  const absolute=url=>new URL(url,location.href).href;
  const addSidecar=(url)=>{if(!brSidecarTextures.has(absolute(url)))planned.add(url);};
  for(const key of pending){const url=DEFS[key].url;if(!cached.has(key))planned.add(url);for(const child of SIDECARS[url]||[])addSidecar(child);}
  for(const url of extras)addSidecar(url);
  if(!basisReady&&pending.some(k=>['gltf','weapon','ktx2'].includes(DEFS[k].kind)))for(const url of ['vendor/basis/basis_transcoder.js','vendor/basis/basis_transcoder.wasm'])addSidecar(url);
  let bytes=0,unknown=0;
  for(const url of planned){const size=MANIFEST.files[url];if(Number.isFinite(size)&&size>0)bytes+=size;else unknown++;}
  signal?.throwIfAborted();
  return !planned.size||await dlConfirm(title,bytes,0,signal,{unknown});
}

// ---- how many bytes a bundle still needs from the network (for pre-download prompts) ----
export async function bundleBytes(keys) {
  const missing = keys.filter(k => !loaded.has(k));
  if (!missing.length) return 0;
  await manifest();
  const cached = await cachedKeys(missing);
  return [...new Set(missing.filter(k=>!cached.has(k)).map(k=>DEFS[k].url))].reduce((sum,url)=>sum+(MANIFEST.files[url]||0),0);
}

// Download a bundle from the lobby with the size + progress visible BEFORE a
// match starts (Fares, Dec 14: know the cost before joining on a slow line).
// Trivial sizes and cached bundles skip the prompt; test mode stays silent.
export async function ensureWithPrompt(title, keys) {
  const bytes = await bundleBytes(keys);
  if (AUTO || bytes < 1048576) return ensureKeys(keys, {});
  return ensureKeys(keys, { title });
}

// ---- ensure a set of keys is ready (prompt if a real download is needed) ----
// opts.title: show confirm prompt + overlay progress. opts.onProgress: no prompt, report to caller (boot screen).
export async function ensureKeys(keys, opts = {}) {
  const { signal } = opts;
  signal?.throwIfAborted();
  const missing = keys.filter(k => !loaded.has(k));
  if (!missing.length) return true;
  await entryWait(manifest(), signal, signal ? 10000 : 0, 'Reading asset list');
  const cached = await entryWait(cachedKeys(missing), signal, signal ? 8000 : 0, 'Checking saved assets');
  const seen=new Set();
  const needNet=missing.filter(k=>!cached.has(k)&&!seen.has(DEFS[k].url)&&seen.add(DEFS[k].url));
  const bytes = needNet.reduce((s, k) => s + (MANIFEST.files[DEFS[k].url] || 0), 0);
  const useOverlay = !AUTO && (!opts.onProgress || opts.confirmNetwork);
  if (useOverlay && needNet.length) {
    const wireKnown = MANIFEST.wire && needNet.every(k => MANIFEST.wire[DEFS[k].url]);
    if (MANIFEST.wire && !wireKnown) console.warn('[dl] no wire size for', needNet.filter(k => !MANIFEST.wire[DEFS[k].url]).map(k => DEFS[k].url).join(','));
    const wireBytes = wireKnown ? needNet.reduce((sum, k) => sum + MANIFEST.wire[DEFS[k].url], 0) : 0;
    const ok = await dlConfirm(opts.title || 'EXTRA CONTENT', bytes, wireBytes, signal);
    if (!ok) { if (!signal?.aborted) opts.onDecline?.(); return false; }
    if (opts.onProgress) dlDone();
  }
  let doneBytes = 0;
  seen.clear();
  const perKey=missing.map(k=>{const url=DEFS[k].url;if(seen.has(url))return {k,total:0};seen.add(url);return {k,total:MANIFEST.files[url]||0};});
  const totalAll = perKey.reduce((s, p) => s + p.total, 0) || missing.length;
  for (const p of perKey) {
    const d = DEFS[p.k];
    signal?.throwIfAborted();
    if (loaded.has(p.k)) { doneBytes += p.total; continue; }
    try {
      if(d.kind==='optionalParked'){
        await loadOptionalParked(d.url,signal);loaded.add(p.k);doneBytes+=p.total;continue;
      }
      await loadKey(p.k, (got) => {
        const frac = totalAll ? (doneBytes + Math.min(got, p.total || got)) / totalAll : 1;
        if (opts.onProgress) opts.onProgress(frac, p.k);
        else if (!AUTO) dlProgress(frac, p.k.replace(/^snd_/, '').toUpperCase(), doneBytes + Math.min(got, p.total || got), totalAll);
      }, signal);
    } catch (e) {
      signal?.throwIfAborted();
      console.warn('[dl] failed', p.k, e.message || e);
      if (d.kind === 'optionalParked') { /* Retry optional parked visuals next match. */ }
      else if (d.kind === 'sound' || d.kind === 'music') { A.sounds[d.snd] = null; loaded.add(p.k); }
      else {
        if(opts.silent)return false;
        dlDone();
        // surface the failure with a retry instead of silently bouncing to the lobby
        const label = p.k.replace(/^snd_/, '').replace(/_/g, ' ').toUpperCase();
        const again = AUTO ? false : await dlError((opts.title ? opts.title + ' · ' : '') + label, (e && e.message) || String(e), signal);
        if (again) return ensureKeys(keys, opts);
        return false;
      }
    }
    doneBytes += p.total;
  }
  dlDone();
  return true;
}

// ---- boot: light lobby load (no prompt; progress on the loading screen) ----
export function forceLoaded(keys) { for (const k of keys) loaded.add(k); }

// Load an optional extra in the background without the download prompt
// (the lobby rank badge, swapped in when the player's mode changes).
export async function ensureQuiet(keys) {
  for (const key of keys) {
    if (loaded.has(key)) continue;
    try {
      await manifest();
      await loadKey(key, null, null);
    } catch (e) {
      console.warn('[dl] quiet load failed', key, (e && e.message) || e);
      return false;
    }
  }
  return true;
}

export async function loadLobby(onProgress, renderer, sel) {
  R = renderer || R;
  const keys = lobbyList(sel || {});
  const failed = [];
  await manifest();
  const total = keys.reduce((s, k) => s + (MANIFEST.files[DEFS[k].url] || 0), 0) || keys.length;
  let doneBytes = 0;
  for (const k of keys) {
    const d = DEFS[k];
    const kSize = MANIFEST.files[DEFS[k].url] || 0;
    try {
      await loadKey(k,got=>{if(onProgress)onProgress((doneBytes+Math.min(got,kSize||got))/total,k);});
    } catch (e) {
      console.warn('[load] failed', k, e.message || e);
      if (d.kind === 'sound') { A.sounds[d.snd] = null; loaded.add(k); }
      else if (d.kind === 'music') { A.music=null; loaded.add(k); }
      else {
        // one retry on a fresh request before we call the boot failed
        try { await loadKey(k); console.warn('[load] retry ok', k); }
        catch (e2) { console.warn('[load] failed twice', k); failed.push(k); }
      }
    }
    doneBytes += kSize;
  }
  refreshClips();
  if (failed.length) { const err = new Error('Could not load: ' + failed.join(', ')); err.keys = failed; throw err; }
}

// ---- test-only lite manifest (full quality, fewer assets) for headless captures ----
const LITE_KEYS = ['garage', 'garagecol', 'wall', 'anims', 'animsx', DEFAULT_OP, 'pet_carrot', 'ak47', 'm4a1', 'deagle',
  'snd_rifle', 'snd_carbine', 'snd_pistol', 'snd_kill', 'snd_death', 'snd_hurt', 'snd_hurt2', 'snd_step', 'snd_jump', 'snd_land', 'snd_spawn', 'snd_dryfire', 'snd_reload', 'snd_hit', 'snd_click'];
export async function loadAll(onProgress, renderer, sequential = false, lite = false) {
  R = renderer || R;
  await manifest();
  const keys = lite ? LITE_KEYS : Object.keys(DEFS);
  let done = 0;
  const tick = (label) => { done++; onProgress(done / keys.length, label); };
  for (const k of keys) {
    try { await loadKey(k); } catch (e) { console.warn('[load] failed', k, e.message || e); if (DEFS[k].kind === 'sound') { A.sounds[DEFS[k].snd] = null; loaded.add(k); } }
    tick(k);
  }
  refreshClips();
}

// ---- sound playback (WebAudio, unlocks on first gesture) ----
let ctx = null;
const buffers = {};
let decodingMusic = false;
const decodingSfx = new Set();
function decodeSfx(key, buf) {
  if (!buf || buffers[key] || decodingSfx.has(key)) return;
  decodingSfx.add(key);
  ctx.decodeAudioData(buf.slice(0), ab => { buffers[key] = ab; decodingSfx.delete(key); if (key === 'engine' && engineWanted) engineEnsure(); }, () => decodingSfx.delete(key));
}
export function audioUnlock() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (ctx.state === 'suspended') ctx.resume();
  for (const [k, buf] of Object.entries(A.sounds)) decodeSfx(k, buf);
  // music often isn't downloaded yet on the first tap (slow connections), so retry
  // the decode on every gesture until it lands - otherwise it never plays
  if (A.music && !buffers.__music && !decodingMusic) {
    decodingMusic = true;
    ctx.decodeAudioData(A.music.slice(0), (ab) => { buffers.__music = ab; decodingMusic = false; if (wantMusic) musicStart(); }, () => { decodingMusic = false; });
  }
}
const audioTest = new URLSearchParams(location.search).has('test');
let sfxVol = 1;
export function setSfxVolume(v) { sfxVol = Math.max(0, Math.min(1, v)); if (engineGain) engineGain.gain.value = engineVol * sfxVol; }
// Original Ironhowl weather sound: faded loop of filtered stochastic noise.
// No weather MP3 existed in the original: this restores its Web Audio recipe.
let rainBuffer=null,rainAudio=null,rainTarget=-1;
export function friendRainAudio(intensity=0){
  if(!ctx||ctx.state!=='running')return;
  const volume=intensity*sfxVol;
  if(volume<=0&&!rainAudio)return;
  if(volume===rainTarget&&rainAudio)return;
  const now=ctx.currentTime;
  if(volume>0&&!rainAudio){
    if(!rainBuffer){
      const count=Math.floor(ctx.sampleRate*4),fade=Math.floor(ctx.sampleRate*.05);
      rainBuffer=ctx.createBuffer(1,count,ctx.sampleRate);
      const stream=rainBuffer.getChannelData(0);let previous=0;
      for(let i=0;i<count;i++){const white=Math.random()*2-1;previous=.86*previous+.14*white;stream[i]=2.2*previous+.35*white;}
      for(let i=0;i<fade;i++){const u=i/fade;stream[i]=stream[i]*u+stream[count-fade+i]*(1-u);}
    }
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=rainBuffer;source.loop=true;
    filter.type='bandpass';filter.frequency.value=1400;filter.Q.value=.5;
    gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(ctx.destination);source.start();
    rainAudio={source,filter,gain};
  }
  rainTarget=volume;
  if(rainAudio){
    rainAudio.gain.gain.setTargetAtTime(volume,now,volume>0?.40:.12);
    if(!volume){const {source,filter,gain}=rainAudio;rainAudio=null;source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};source.stop(now+.62);}
  }
}
export function playSound(name, vol = 1, rate = 1) {
  if (audioTest) { const l = window.__sndLog = window.__sndLog || []; l.push(name); if (l.length > 120) l.shift(); }
  if (!ctx || !buffers[name]) return;
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol * sfxVol;
  src.connect(g).connect(ctx.destination);
  src.start();
}
let engineNode = null, engineGain = null, engineWanted = false, engineVol = .3;
function engineEnsure() {
  if (!engineWanted || !ctx || !buffers.engine || engineNode) return;
  engineNode = ctx.createBufferSource(); engineNode.buffer = buffers.engine; engineNode.loop = true;
  engineGain = ctx.createGain(); engineGain.gain.value = engineVol * sfxVol;
  engineNode.connect(engineGain).connect(ctx.destination); engineNode.start();
}
export function engineLoop(on, vol) {
  engineWanted = !!on;
  if (typeof vol === 'number') engineVol = vol;
  if (on) {
    engineEnsure();
    if (engineGain) engineGain.gain.setTargetAtTime(engineVol * sfxVol, ctx.currentTime, .08);
  } else if (engineNode) {
    const n = engineNode, g = engineGain; engineNode = null; engineGain = null;
    if (g) g.gain.setTargetAtTime(0, ctx.currentTime, .06);
    setTimeout(() => { try { n.stop(); n.disconnect(); } catch (e) {} try { g.disconnect(); } catch (e) {} }, 350);
  }
}
let windNode = null, windGain = null;
export function glideWind(intensity = 0) {
  if (!intensity) {
    if (windNode) { windNode.stop(); windNode = windGain = null; }
    return;
  }
  if (!ctx || !buffers.br_wind) return;
  if(!windNode){
    windNode=ctx.createBufferSource();windNode.buffer=buffers.br_wind;windNode.loop=true;
    windGain=ctx.createGain();windGain.gain.value=0;windNode.connect(windGain).connect(ctx.destination);windNode.start();
  }
  windGain.gain.setTargetAtTime(.31 * sfxVol * intensity, ctx.currentTime, .12);
  windNode.playbackRate.setTargetAtTime(.86+.35*intensity,ctx.currentTime,.13);
}
let musicNode = null, musicGain = null;
let wantMusic = false;
export function musicStart(vol = 0.35) {
  wantMusic = true;
  if (!ctx || !buffers.__music || musicNode) return;
  musicNode = ctx.createBufferSource();
  musicNode.buffer = buffers.__music; musicNode.loop = true;
  musicGain = ctx.createGain(); musicGain.gain.value = vol;
  musicNode.connect(musicGain).connect(ctx.destination);
  musicNode.start();
}
export function musicStop() { wantMusic = false; if (musicNode) { try { musicNode.stop(); } catch (e) {} musicNode = null; } }
export function musicSet(vol) { if (musicGain) musicGain.gain.value = vol; }
