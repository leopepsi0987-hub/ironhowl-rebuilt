// Asset loading: light lobby boot + on-demand bundles with size/progress prompts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ---- asset registry ----
export const WEAPON_IDS = ['ak47','m4a1','scar','mp40','ump','m1014','spas12','awm','kar98k','m249','deagle','knife','axe','katana'];
const SOUND_IDS = ['rifle','carbine','smg','mg','shotgun','sniper','pistol','deagle','knife','dryfire','reload','pump','kill','death','hurt','hurt2','jump','land','spawn','victory','buy','hit','click','medkit','equip','select'];
const CAR_IDS = ['corvette','gtr','monster','truck70'];
const DEFS = {
  map:       { url: 'models/ice4v4.glb', kind: 'gltf' },
  collision: { url: 'models/ice4v4-collision.glb', kind: 'gltf' },
  wall:      { url: 'models/frost_wall.glb', kind: 'gltf' },
  nade:      { url: 'models/bomb.glb', kind: 'gltf' },
  anims:     { url: 'models/operative-anims.glb', kind: 'gltf' },
  dances:    { url: 'models/operative-dances.glb', kind: 'gltf' },
  animsx:    { url: 'models/operative-unarmed-extra.glb', kind: 'gltf' },
  idlef:     { url: 'models/operative-idle-women.glb', kind: 'gltf' },
  backpack:  { url: 'models/backpack.glb', kind: 'gltf' },
  body:      { url: 'models/operative-body.glb', kind: 'gltf' },
  ember:     { url: 'models/operative-ember.glb', kind: 'gltf' },
  lumen:     { url: 'models/operative-lumen.glb', kind: 'gltf' },
  nyx:       { url: 'models/operative-nyx.glb', kind: 'gltf' },
  onyx:      { url: 'models/operative-onyx.glb', kind: 'gltf' },
  vireo:     { url: 'models/operative-vireo.glb', kind: 'gltf' },
  pet_carrot:  { url: 'models/pets/carrot.glb', kind: 'gltf' },
  pet_leminha: { url: 'models/pets/leminha.glb', kind: 'gltf' },
  pet_puppy:   { url: 'models/pets/puppy.glb', kind: 'gltf' },
  pet_doberman: { url: 'models/pets/doberman.glb', kind: 'gltf' },
  outpost:    { url: 'models/outpost.glb', kind: 'gltf' },
  outpostcol: { url: 'models/outpost-collision.glb', kind: 'gltf' },
  friend:    { url: 'models/friend-island.glb', kind: 'gltf' },
  friendcol: { url: 'models/friend-island-collision.glb', kind: 'gltf' },
  verdant:   { url: 'models/verdant-isle.glb', kind: 'gltf' },
  verdantcol:{ url: 'models/verdant-isle-collision.glb', kind: 'gltf' },
  garage:    { url: 'models/garage.glb', kind: 'gltf' },
  garagecol: { url: 'models/garage-collision.glb', kind: 'gltf' },
  ammo_light:   { url: 'models/ammo-light.glb', kind: 'gltf' },
  ammo_heavy:   { url: 'models/ammo-heavy.glb', kind: 'gltf' },
  ammo_pistol:  { url: 'models/ammo-pistol.glb', kind: 'gltf' },
  ammo_shotgun: { url: 'models/ammo-shotgun.glb', kind: 'gltf' },
  ammo_sniper:  { url: 'models/ammo-sniper.glb', kind: 'gltf' },
  music:     { url: 'audio/lobby.mp3', kind: 'music' },
};
for (const w of WEAPON_IDS) DEFS[w] = { url: `models/weapons/${w}.glb`, kind: 'weapon' };
for (const s of SOUND_IDS) DEFS['snd_' + s] = { url: `audio/${s}.mp3`, kind: 'sound', snd: s };
for (const c of CAR_IDS) DEFS['car_' + c] = { url: `models/cars/${c}.glb`, kind: 'gltf' };

const PET_KEY = { carrot: 'pet_carrot', leminha: 'pet_leminha', puppy: 'pet_puppy', doberman: 'pet_doberman' };

// bundle lists (keys into DEFS)
export function lobbyList(sel) {
  const l = ['body', 'anims', 'animsx', 'idlef', 'music', 'snd_click'];
  if (sel.op && sel.op !== 'body' && DEFS[sel.op]) l.push(sel.op);
  const pk = PET_KEY[sel.pet || 'carrot'];
  if (pk) l.push(pk);
  return l;
}
import { AMMO } from './config.js';

export function matchList(sel, mapKey) {
  const l = ['wall', 'nade', 'ak47', 'm4a1', 'deagle'];
  if (mapKey === 'verdant') l.push('verdant', 'verdantcol');
  if (mapKey === 'verdant') l.push(...WEAPON_IDS.filter(id => !l.includes(id)), ...Object.values(AMMO).map(a => a.key));
  else if (mapKey === 'friend') l.push('friend', 'friendcol', ...CAR_IDS.map(c => 'car_' + c)); else if (mapKey === 'outpost') l.push('outpost', 'outpostcol'); else if (mapKey === 'garage') l.push('garage', 'garagecol'); else l.push('map', 'collision');
  for (const s of SOUND_IDS) l.push('snd_' + s);
  if (sel.wep && !l.includes(sel.wep)) l.push(sel.wep);
  // the backup slot (SWAP) needs its own model in hand, otherwise the fallback shows an AK
  const bk = sel.wep === 'deagle' ? 'ump' : 'deagle';
  if (!l.includes(bk)) l.push(bk);
  if (sel.op && sel.op !== 'body' && DEFS[sel.op] && !l.includes(sel.op)) l.push(sel.op);
  const pk = PET_KEY[sel.pet || 'carrot'];
  if (pk && !l.includes(pk)) l.push(pk);
  return l;
}

export const A = { gltf: {}, weapons: {}, clips: {}, danceClips: [], sounds: {}, music: null };

const loaded = new Set();         // keys parsed/ready this session
export const isLoaded = (k) => loaded.has(k);

let R = null;                     // renderer for anisotropy bumps
let ktx2 = null;
function gltfLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (R) {
    if (!ktx2) ktx2 = new KTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(R);
    loader.setKTX2Loader(ktx2);
  }
  return loader;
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
    'prone_crawl', 'prone_forward', 'breathing_idle', 'rifle_aiming_idle', 'crouch_idle',
    'crouch_idle_unarmed', 'melee_idle', 'prone_idle', 'breathing_idle_f']);
  const animSources = [A.gltf.anims, A.gltf.animsx, A.gltf.idlef].filter(Boolean);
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
  A.danceClips = A.gltf.dances ? A.gltf.dances.animations : [];
  buildKatanaVariants();
}
// Katana swing variety until dedicated sourced clips exist: derive three
// distinct slashes from the recovered melee swing. slash_1 is the swing
// itself, slash_2 its anatomical mirror (left/right bones swapped, rotations
// and root motion mirrored across YZ) so it reads as a backhand, and slash_3
// the same swing time-compressed for a quicker strike.
function buildKatanaVariants() {
  const src = A.clips.melee_attack;
  if (!src || A.clips.katana_slash_1) return;
  A.clips.katana_slash_1 = src.clone(); A.clips.katana_slash_1.name = 'katana_slash_1';
  const mirrorName = n => {
    const i = n.indexOf('.');
    let b = n.slice(0, i);
    if (b.startsWith('Left')) b = 'Right' + b.slice(4);
    else if (b.startsWith('Right')) b = 'Left' + b.slice(5);
    return b + n.slice(i);
  };
  const mirrored = src.clone();
  for (const t of mirrored.tracks) {
    t.name = mirrorName(t.name);
    const v = t.values;
    if (t.name.endsWith('.quaternion')) { for (let i = 0; i < v.length; i += 4) { v[i + 1] = -v[i + 1]; v[i + 2] = -v[i + 2]; } }
    else if (t.name.endsWith('.position')) { for (let i = 0; i < v.length; i += 3) v[i] = -v[i]; }
  }
  mirrored.name = 'katana_slash_2';
  A.clips.katana_slash_2 = mirrored;
  const fast = src.clone();
  for (const t of fast.tracks) for (let i = 0; i < t.times.length; i++) t.times[i] *= 0.72;
  fast.resetDuration(); fast.name = 'katana_slash_3';
  A.clips.katana_slash_3 = fast;
}

// ---- manifest (file sizes, for the download prompt) ----
let MANIFEST = null;
async function manifest() {
  if (!MANIFEST) { try { MANIFEST = await (await fetch('assets-manifest.json')).json(); } catch (e) { MANIFEST = { files: {} }; } }
  return MANIFEST;
}
const fmtMB = (b) => (b / 1048576).toFixed(1) + ' MB';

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
    for (const k of keys) if (await c.match(cacheURL(DEFS[k].url))) out.add(k);
  } catch (e) {}
  return out;
}

// ---- download one file with byte progress ----
async function dlBytes(url, onprog) {
  const hit = await cacheGet(url);
  if (hit) { if (onprog) onprog(hit.byteLength, hit.byteLength); return hit; }
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (attempt) await new Promise(r => setTimeout(r, 600 * attempt * attempt));
      const resp = await fetch(cacheURL(url));
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ' ' + url);
      const total = +resp.headers.get('content-length') || (MANIFEST && MANIFEST.files[url]) || 0;
      const reader = resp.body.getReader();
      const chunks = []; let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.byteLength;
        if (onprog) onprog(got, total);
      }
      const buf = new Uint8Array(got); let off = 0;
      for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
      cachePut(url, buf.slice(0));
      return buf.buffer;
    } catch (e) {
      lastErr = e;
      console.warn('[dl] retry ' + (attempt + 1) + '/3 ' + url + ' ' + (e && e.message || e));
    }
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
function dlConfirm(title, bytes) {
  const u = dlUi();
  return new Promise((res) => {
    u.t.textContent = title;
    u.s.textContent = 'Extra content · ' + fmtMB(bytes);
    u.bar.style.display = 'none'; u.pct.style.display = 'none';
    u.go.style.display = ''; u.x.style.display = '';
    u.el.style.display = 'flex';
    u.go.onclick = () => { res(true); };
    u.x.onclick = () => { u.el.style.display = 'none'; res(false); };
  });
}
function dlProgress(frac, label) {
  const u = dlUi();
  u.go.style.display = 'none'; u.x.style.display = 'none';
  u.bar.style.display = ''; u.pct.style.display = '';
  u.fill.style.width = Math.round(frac * 100) + '%';
  u.pct.textContent = Math.round(frac * 100) + '% · ' + label;
}
function dlDone() { if (dlEl) dlEl.el.style.display = 'none'; }
function dlError(label, msg) {
  const u = dlUi();
  return new Promise((res) => {
    u.t.textContent = 'DOWNLOAD FAILED';
    u.s.textContent = label + ' - ' + msg + ' - check connection, then retry';
    u.bar.style.display = 'none'; u.pct.style.display = 'none';
    u.go.textContent = 'RETRY'; u.go.style.display = ''; u.x.style.display = '';
    u.el.style.display = 'flex';
    u.go.onclick = () => { u.go.textContent = 'DOWNLOAD'; u.el.style.display = 'none'; res(true); };
    u.x.onclick = () => { u.go.textContent = 'DOWNLOAD'; u.el.style.display = 'none'; res(false); };
  });
}

// ---- parse + register one key from bytes ----
async function registerKey(key, buf) {
  const d = DEFS[key];
  if (d.kind === 'gltf' || d.kind === 'weapon') {
    const gltf = await new Promise((res, rej) => gltfLoader().parse(buf, d.url.slice(0, d.url.lastIndexOf('/') + 1), res, rej));
    bumpAniso(gltf.scene);
    if (d.kind === 'weapon') A.weapons[key] = gltf.scene; else A.gltf[key] = gltf;
    refreshClips();
  } else if (d.kind === 'sound') {
    A.sounds[d.snd] = buf;
    if (ctx) ctx.decodeAudioData(buf.slice(0), (ab) => { buffers[d.snd] = ab; });
  } else if (d.kind === 'music') {
    A.music = buf;
    if (ctx) ctx.decodeAudioData(buf.slice(0), (ab) => { buffers.__music = ab; });
  }
  loaded.add(key);
}

// ---- ensure a set of keys is ready (prompt if a real download is needed) ----
// opts.title: show confirm prompt + overlay progress. opts.onProgress: no prompt, report to caller (boot screen).
export async function ensureKeys(keys, opts = {}) {
  const missing = keys.filter(k => !loaded.has(k));
  if (!missing.length) return true;
  await manifest();
  const cached = await cachedKeys(missing);
  const needNet = missing.filter(k => !cached.has(k));
  const bytes = needNet.reduce((s, k) => s + (MANIFEST.files[DEFS[k].url] || 0), 0);
  const useOverlay = !AUTO && !opts.onProgress;
  if (useOverlay && needNet.length) {
    const ok = await dlConfirm(opts.title || 'EXTRA CONTENT', bytes);
    if (!ok) return false;
  }
  let doneBytes = 0;
  const perKey = missing.map(k => ({ k, total: (MANIFEST.files[DEFS[k].url] || 0) }));
  const totalAll = perKey.reduce((s, p) => s + p.total, 0) || missing.length;
  for (const p of perKey) {
    const d = DEFS[p.k];
    try {
      const buf = await dlBytes(d.url, (got) => {
        const frac = totalAll ? (doneBytes + Math.min(got, p.total || got)) / totalAll : 1;
        if (opts.onProgress) opts.onProgress(frac, p.k);
        else if (!AUTO) dlProgress(frac, p.k.replace(/^snd_/, '').toUpperCase());
      });
      await registerKey(p.k, buf);
    } catch (e) {
      console.warn('[dl] failed', p.k, e.message || e);
      if (d.kind === 'sound' || d.kind === 'music') { A.sounds[d.snd] = null; loaded.add(p.k); }
      else {
        dlDone();
        // surface the failure with a retry instead of silently bouncing to the lobby
        const label = p.k.replace(/^snd_/, '').replace(/_/g, ' ').toUpperCase();
        const again = AUTO ? false : await dlError(label, (e && e.message) || String(e));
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
export async function loadLobby(onProgress, renderer, sel) {
  R = renderer || R;
  const keys = lobbyList(sel || {});
  await manifest();
  const total = keys.reduce((s, k) => s + (MANIFEST.files[DEFS[k].url] || 0), 0) || keys.length;
  let doneBytes = 0;
  for (const k of keys) {
    const d = DEFS[k];
    const kSize = MANIFEST.files[DEFS[k].url] || 0;
    try {
      const buf = await dlBytes(d.url, (got) => { if (onProgress) onProgress((doneBytes + Math.min(got, kSize || got)) / total, k); });
      await registerKey(k, buf);
    } catch (e) {
      console.warn('[load] failed', k, e.message || e);
      if (d.kind === 'sound' || d.kind === 'music') { A.sounds[d.snd] = null; loaded.add(k); }
    }
    doneBytes += kSize;
  }
  refreshClips();
}

// ---- test-only lite manifest (full quality, fewer assets) for headless captures ----
const LITE_KEYS = ['map', 'collision', 'wall', 'anims', 'animsx', 'idlef', 'body', 'ember', 'onyx', 'vireo', 'pet_carrot', 'ak47', 'm4a1', 'deagle',
  'snd_rifle', 'snd_carbine', 'snd_pistol', 'snd_kill', 'snd_death', 'snd_hurt', 'snd_jump', 'snd_land', 'snd_spawn', 'snd_dryfire', 'snd_reload', 'snd_hit', 'snd_click'];
export async function loadAll(onProgress, renderer, sequential = false, lite = false) {
  R = renderer || R;
  const keys = lite ? LITE_KEYS : Object.keys(DEFS);
  let done = 0;
  const tick = (label) => { done++; onProgress(done / keys.length, label); };
  for (const k of keys) {
    try { const buf = await dlBytes(DEFS[k].url); await registerKey(k, buf); } catch (e) { console.warn('[load] failed', k, e.message || e); if (DEFS[k].kind === 'sound') { A.sounds[DEFS[k].snd] = null; loaded.add(k); } }
    tick(k);
  }
  refreshClips();
}

// ---- sound playback (WebAudio, unlocks on first gesture) ----
let ctx = null;
const buffers = {};
let decodingMusic = false;
export function audioUnlock() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (ctx.state === 'suspended') ctx.resume();
  for (const [k, buf] of Object.entries(A.sounds)) {
    if (buf && !buffers[k]) ctx.decodeAudioData(buf.slice(0), (ab) => { buffers[k] = ab; });
  }
  // music often isn't downloaded yet on the first tap (slow connections), so retry
  // the decode on every gesture until it lands - otherwise it never plays
  if (A.music && !buffers.__music && !decodingMusic) {
    decodingMusic = true;
    ctx.decodeAudioData(A.music.slice(0), (ab) => { buffers.__music = ab; decodingMusic = false; if (wantMusic) musicStart(); }, () => { decodingMusic = false; });
  }
}
let sfxVol = 1;
export function setSfxVolume(v) { sfxVol = Math.max(0, Math.min(1, v)); }
export function playSound(name, vol = 1, rate = 1) {
  if (typeof window !== 'undefined') { const l = window.__sndLog = window.__sndLog || []; l.push(name); if (l.length > 120) l.shift(); }
  if (!ctx || !buffers[name]) return;
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol * sfxVol;
  src.connect(g).connect(ctx.destination);
  src.start();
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
