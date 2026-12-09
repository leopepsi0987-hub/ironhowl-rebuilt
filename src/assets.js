// Asset loading: GLBs + sounds, with progress callback.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODELS = {
  map: 'models/ice4v4.glb',
  collision: 'models/ice4v4-collision.glb',
  wall: 'models/frost_wall.glb',
  anims: 'models/operative-anims.glb',
  dances: 'models/operative-dances.glb',
  pet_carrot: 'models/pets/carrot.glb',
  pet_leminha: 'models/pets/leminha.glb',
  pet_puppy: 'models/pets/puppy.glb',
  body: 'models/operative-body.glb',
  ember: 'models/operative-ember.glb',
  lumen: 'models/operative-lumen.glb',
  nyx: 'models/operative-nyx.glb',
  onyx: 'models/operative-onyx.glb',
  vireo: 'models/operative-vireo.glb',
};

const WEAPON_MODELS = ['ak47','m4a1','scar','mp40','ump','m1014','spas12','awm','kar98k','m249','deagle','knife'];

const SOUNDS = ['rifle','carbine','smg','mg','shotgun','sniper','pistol','deagle','knife','dryfire','reload','pump','kill','death','hurt','hurt2','jump','land','spawn','victory','buy','hit','click'];

// Test-only lite manifest (full quality, fewer assets) to fit small-memory
// headless environments: game code falls back to these for unloaded ids.
const LITE_MODELS = ['map', 'collision', 'wall', 'anims', 'body', 'ember', 'onyx', 'pet_carrot'];
const LITE_WEAPONS = ['ak47', 'm4a1', 'deagle'];
const LITE_SOUNDS = ['rifle', 'carbine', 'pistol', 'kill', 'death', 'hurt', 'jump', 'land', 'spawn', 'dryfire', 'reload', 'hit', 'click'];

export const A = { gltf: {}, weapons: {}, clips: {}, danceClips: [], sounds: {}, music: null };

export async function loadAll(onProgress, renderer, sequential = false, lite = false) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (renderer) {
    const ktx2 = new KTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
  }
  const modelEntries = Object.entries(MODELS).filter(([k]) => !lite || LITE_MODELS.includes(k));
  const weaponIds = WEAPON_MODELS.filter(w => !lite || LITE_WEAPONS.includes(w));
  const soundIds = SOUNDS.filter(s => !lite || LITE_SOUNDS.includes(s));
  const total = modelEntries.length + weaponIds.length + soundIds.length + (lite ? 0 : 1);
  let done = 0;
  const tick = (label) => { done++; console.log('[load] ' + done + '/' + total + ' ' + label); onProgress(done / total, label); };

  const loadGltf = (url) => { console.log('[load] start ' + url); return new Promise((res, rej) => loader.load(url, res, undefined, rej)); };

  const jobs = [];
  for (const [key, url] of modelEntries) {
    jobs.push(() => loadGltf(url).then(g => { A.gltf[key] = g; tick(key); }));
  }
  for (const w of weaponIds) {
    jobs.push(() => loadGltf(`models/weapons/${w}.glb`).then(g => { A.weapons[w] = g.scene; tick(w); }));
  }
  for (const s of soundIds) {
    jobs.push(() => fetch(`audio/${s}.mp3`).then(r => r.arrayBuffer()).then(buf => { A.sounds[s] = buf; tick(s); })
      .catch(() => { A.sounds[s] = null; tick(s); }));
  }
  if (!lite) jobs.push(() => fetch('audio/lobby.mp3').then(r => r.arrayBuffer()).then(buf => { A.music = buf; tick('music'); })
    .catch(() => { A.music = null; tick('music'); }));

  if (sequential) {
    for (const j of jobs) await j();
  } else {
    await Promise.all(jobs.map(j => j()));
  }

  // full-quality textures: max anisotropy so ground/walls stay sharp at grazing angles
  if (renderer) {
    // software-rendered test runs can't afford 16-tap filtering; real GPUs get max
    const q = new URLSearchParams(location.search);
    const maxAniso = (q.has('test') && !q.has('hq')) ? 4 : renderer.capabilities.getMaxAnisotropy();
    const seen = new Set();
    const bump = (root) => root && root.traverse && root.traverse(o => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
        const t = m[k];
        if (t && !seen.has(t)) { seen.add(t); t.anisotropy = maxAniso; t.needsUpdate = true; }
      }
    });
    for (const g of Object.values(A.gltf)) bump(g.scene);
    for (const w of Object.values(A.weapons)) bump(w);
  }

  A.clips = {};
  for (const c of A.gltf.anims.animations) A.clips[c.name] = c;
  A.danceClips = A.gltf.dances ? A.gltf.dances.animations : [];
}

// ---- sound playback (WebAudio, unlocks on first gesture) ----
let ctx = null;
const buffers = {};
export function audioUnlock() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (const [k, buf] of Object.entries(A.sounds)) {
      if (buf) ctx.decodeAudioData(buf.slice(0), (ab) => { buffers[k] = ab; });
    }
    if (A.music) ctx.decodeAudioData(A.music.slice(0), (ab) => { buffers.__music = ab; });
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function playSound(name, vol = 1, rate = 1) {
  if (!ctx || !buffers[name]) return;
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(g).connect(ctx.destination);
  src.start();
}
let musicNode = null, musicGain = null;
export function musicStart(vol = 0.35) {
  if (!ctx || !buffers.__music || musicNode) return;
  musicNode = ctx.createBufferSource();
  musicNode.buffer = buffers.__music; musicNode.loop = true;
  musicGain = ctx.createGain(); musicGain.gain.value = vol;
  musicNode.connect(musicGain).connect(ctx.destination);
  musicNode.start();
}
export function musicStop() { if (musicNode) { try { musicNode.stop(); } catch (e) {} musicNode = null; } }
export function musicSet(vol) { if (musicGain) musicGain.gain.value = vol; }
