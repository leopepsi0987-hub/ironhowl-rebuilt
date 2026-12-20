// Build 110 outfit skins wiring.
// Loaded before main.js by editor/build-101.html. The Build 89 snapshot files in
// this folder (main.js, ui.js, actors.js, ...) are byte-identical copies, so this
// module carries the whole outfit layer: it swaps the shirt / jeans / shoes maps
// on IronHowl_Shirt_Mat / IronHowl_Jeans_Mat / IronHowl_Shoes_Mat of the lobby
// character and of the in-match player, adds the OUTFITS shop and backpack tabs,
// and shows Build 110 in the build tag.
import * as THREE from 'three';
import { ui, wallet, owns } from './ui.js';
import { OUTFIT_BASE, OUTFIT_MATS, OUTFIT_SKINS, outfitById, outfitThumb, outfitUrl } from './skins.js';

const PART_BY_MAT = { [OUTFIT_MATS.shirt]: 'shirt', [OUTFIT_MATS.jeans]: 'jeans', [OUTFIT_MATS.shoes]: 'shoes' };
const LS_SEL = 'ih_sel';
const LS_WALLET = 'ih_wallet';

// material clone -> the map it replaced (so a pooled character comes back clean)
const ownedOrigMap = new WeakMap();
// texture url -> { state: 'loading' | 'ok' | 'error', tex, waiters }
const texState = new Map();
// characters currently wearing (or waiting to wear) an outfit
const tracked = new Set();

let lobbyActions = null;
let lobbyScene = null;
let lobbyChar = null;

window.__IH_SKINS_READY = false;

// ---------- textures ----------
function loadTex(url) {
  let e = texState.get(url);
  if (e) return e;
  e = { state: 'loading', tex: null, waiters: [] };
  texState.set(url, e);
  new THREE.TextureLoader().load(url,
    (t) => {
      t.flipY = true; // sheets are authored screen-space, same as the approved renders
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      e.tex = t; e.state = 'ok';
      e.waiters.splice(0).forEach(fn => fn(true, t));
    },
    undefined,
    () => {
      e.state = 'error';
      console.warn('[skins] could not load ' + url);
      e.waiters.splice(0).forEach(fn => fn(false, null));
    });
  return e;
}

function probeOutfits() {
  const url = outfitUrl(OUTFIT_SKINS[0].shirt);
  const check = (r) => {
    if (r && r.ok) return true;
    if (r && r.status === 405) return fetch(url, { cache: 'no-store' }).then(g => !!(g && g.ok)).catch(() => false);
    return false;
  };
  fetch(url, { method: 'HEAD', cache: 'no-store' })
    .then(check)
    .catch(() => false)
    .then((ok) => {
      window.__IH_SKINS_READY = !!ok;
      if (!ok) console.warn('[skins] outfit sheets are not uploaded yet under ' + OUTFIT_BASE + ' - the OUTFITS shop stays locked');
      else for (const root of tracked) applyWanted(root);
    });
}

// ---------- material swap ----------
function rootOf(c) {
  if (!c) return null;
  if (c.inner || c.group) return c.inner || c.group;
  return c; // a bare Object3D (the lobby character group found in the lobby scene)
}

function meshesOf(c) {
  const out = [];
  const root = rootOf(c);
  if (root && root.traverse) root.traverse(n => { if (n.isMesh && n.material) out.push(n); });
  return out;
}

function revert(c) {
  for (const mesh of meshesOf(c)) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && ownedOrigMap.has(m)) { m.map = ownedOrigMap.get(m); m.needsUpdate = true; }
    }
  }
}

function setPart(c, part, tex) {
  for (const mesh of meshesOf(c)) {
    const arr = Array.isArray(mesh.material);
    const mats = arr ? mesh.material.slice() : [mesh.material];
    let changed = false;
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || PART_BY_MAT[m.name] !== part) continue;
      if (!ownedOrigMap.has(m)) {
        // clone first: the source glTF materials are shared by every character
        const clone = m.clone();
        ownedOrigMap.set(clone, m.map || null);
        mats[i] = clone;
        if (clone.color) clone.color.set(0xffffff);
      }
      mats[i].map = tex;
      mats[i].needsUpdate = true;
      changed = true;
    }
    if (changed) mesh.material = arr ? mats : mats[0];
  }
}

function applyWanted(c) {
  const root = rootOf(c);
  if (!root) return;
  const o = root.__outfitId ? outfitById(root.__outfitId) : null;
  if (!o) { revert(c); return; }
  tracked.add(root);
  if (window.__IH_SKINS_READY !== true) { revert(c); return; }
  for (const part of ['shirt', 'jeans', 'shoes']) {
    const e = loadTex(outfitUrl(o[part]));
    if (e.state === 'ok') setPart(c, part, e.tex);
    else if (e.state === 'loading') {
      e.waiters.push((ok, tex) => { if (ok && root.__outfitId === o.id) setPart(c, part, tex); });
    }
  }
}

export function syncOutfit(c, id) {
  const root = rootOf(c);
  if (!root) return;
  const want = id && outfitById(id) ? id : null;
  if (root.__outfitId === want) return;
  root.__outfitId = want;
  tracked.delete(root);
  if (!want) { revert(c); return; }
  applyWanted(c);
}

export function clearOutfit(c) {
  const root = rootOf(c);
  if (!root) return;
  root.__outfitId = null;
  tracked.delete(root);
  revert(c);
}

// ---------- lobby character (found from the scene that is being rendered) ----------
function charInScene(scene) {
  if (!scene) return null;
  if (lobbyChar && lobbyChar.parent === scene) return lobbyChar;
  let found = null;
  scene.traverse((n) => {
    if (found || !n.isMesh || !n.material) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    if (!mats.some(m => m && PART_BY_MAT[m.name])) return;
    let root = n;
    while (root.parent && root.parent !== scene) root = root.parent;
    found = root;
  });
  lobbyChar = found;
  return found;
}

// three r160 keeps WebGLRenderer.render as a per-instance method, so patching
// the prototype never fires. Watch Object3D.add instead: when a scene receives
// a tree that carries the player's outfit materials (the lobby character
// menuScene builds, or a freshly spawned fighter), remember it as the latest
// character to dress.
const origAdd = THREE.Object3D.prototype.add;
THREE.Object3D.prototype.add = function () {
  try {
    if (this && this.isScene) {
      for (let i = 0; i < arguments.length; i++) {
        const o = arguments[i];
        if (!o || !o.isObject3D || o.isScene) continue;
        let has = false;
        o.traverse(function (n) {
          if (has || !n.isMesh || !n.material) return;
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          if (ms.some(function (m) { return m && PART_BY_MAT[m.name]; })) has = true;
        });
        if (has) { lobbyScene = this; lobbyChar = o; }
      }
    }
  } catch (e) {}
  return origAdd.apply(this, arguments);
};

// ---------- build tag ----------
function tagBuild() {
  for (const id of ['buildtag', 'hudbuild']) {
    const el = document.getElementById(id);
    if (el && el.textContent && el.textContent.indexOf('Build 89') !== -1) el.textContent = el.textContent.replace('Build 89', 'Build 110');
  }
}

// ---------- OUTFITS shop / backpack ----------
function coinHtml() {
  return '<img class="coinic" src="art/icons/coin.png" alt=""> ' + wallet.coins + ' COINS';
}

function outfitCard(o, sel, onPick, tag) {
  const b = document.createElement('button');
  b.className = 'card' + (sel ? ' sel' : '');
  b.innerHTML = '<img src="' + outfitThumb(o) + '" alt=""><div class="cb"><b>' + o.name.toUpperCase() + '</b><small>' + o.tier + ' · FULL OUTFIT</small><br><span class="tag">' + tag + '</span></div>';
  b.onclick = onPick;
  return b;
}

function buyOutfit(o, sel, actions) {
  if (owns('outfit', o.id)) return;
  if (wallet.coins < o.price) { ui.toast('NOT ENOUGH COINS'); return; }
  wallet.coins -= o.price;
  wallet.owned.outfit = wallet.owned.outfit || [];
  wallet.owned.outfit.push(o.id);
  try { localStorage.setItem(LS_WALLET, JSON.stringify(wallet)); } catch (e) {}
  const c = document.getElementById('coins'); if (c) c.textContent = wallet.coins;
  ui.toast('BOUGHT ' + o.name.toUpperCase() + ' — IN YOUR BACKPACK');
  ui.openPanel('shop', sel, actions, 'OUTFITS');
}

function openOutfits(key, sel, actions) {
  const box = document.getElementById('sheetbox');
  if (!box) return;
  box.classList.remove('ff-arm-box', 'ff-shop');
  const secs = key === 'backpack'
    ? ['CHARACTERS', 'WEAPONS', 'BACKPACKS', 'DANCES', 'PETS', 'CARS', 'SKINS', 'OUTFITS']
    : ['SKINS', 'OUTFITS', 'BACKPACKS', 'DANCES', 'PETS', 'CARS'];
  box.classList.add('inv');
  box.innerHTML = '<div class="invhead"><h2>' + (key === 'backpack' ? 'BACKPACK — YOUR STUFF' : 'SHOP — SPEND COINS') + '<span class="x">✕</span></h2><div class="invsub">' + coinHtml() + '</div></div>'
    + '<div class="invbody"><div class="rail">' + secs.map(n => '<button class="rtab' + (n === 'OUTFITS' ? ' on' : '') + '" data-s="' + n + '">' + n + '</button>').join('') + '</div>'
    + '<div class="invgrid"><div class="invcontent"></div></div></div>';
  box.querySelector('.x').onclick = () => document.getElementById('sheet').classList.remove('open');
  box.querySelectorAll('.rtab').forEach(b => { b.onclick = () => ui.openPanel(key, sel, actions, b.dataset.s); });
  const content = box.querySelector('.invcontent');
  if (window.__IH_SKINS_READY !== true) {
    content.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px;line-height:1.6">Outfit skins are wired, but their 107 texture sheets are not uploaded yet. Put the sheet JPEGs in editor/builds/110/skins/ (the 107 file names are in skins.js) and reload.</p>');
  } else {
    const grid = document.createElement('div');
    grid.className = 'cards';
    if (key === 'backpack') {
      const mine = OUTFIT_SKINS.filter(o => owns('outfit', o.id));
      if (!mine.length) content.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px">No outfits yet — get one in the SHOP.</p>');
      for (const o of mine) {
        grid.appendChild(outfitCard(o, sel && sel.outfit === o.id, () => {
          sel.outfit = sel.outfit === o.id ? null : o.id;
          if (actions.onSkin) actions.onSkin();
          ui.openPanel('backpack', sel, actions, 'OUTFITS');
        }, sel && sel.outfit === o.id ? 'EQUIPPED' : 'OWNED'));
      }
    } else {
      const forSale = OUTFIT_SKINS.filter(o => !owns('outfit', o.id));
      if (!forSale.length) content.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px">You own every outfit. Nice.</p>');
      for (const o of forSale) {
        grid.appendChild(outfitCard(o, false, () => buyOutfit(o, sel, actions), '<span class="buyprice"><img class="coinic" src="art/icons/coin.png" alt=""> ' + o.price + '</span>'));
      }
    }
    content.appendChild(grid);
  }
  document.getElementById('sheet').classList.add('open');
}

function addOutfitsTab() {
  const rail = document.querySelector('#sheetbox .rail');
  if (!rail || rail.querySelector('[data-outfit-tab]')) return;
  const b = document.createElement('button');
  b.className = 'rtab';
  b.setAttribute('data-outfit-tab', '1');
  b.textContent = 'OUTFITS';
  b.onclick = () => { if (lastPanel) ui.openPanel(lastPanel.key, lastPanel.sel, lastPanel.actions, 'OUTFITS'); };
  rail.appendChild(b);
}

let lastPanel = null;
const origOpenPanel = ui.openPanel;
ui.openPanel = function (key, sel, actions, section) {
  if (key !== 'shop' && key !== 'backpack') return origOpenPanel.call(this, key, sel, actions, section);
  lastPanel = { key, sel, actions };
  if (section === 'OUTFITS') return openOutfits(key, sel, actions);
  const out = origOpenPanel.call(this, key, sel, actions, section);
  addOutfitsTab();
  return out;
};

const origBuildLobby = ui.buildLobby;
ui.buildLobby = function (sel, actions) {
  lobbyActions = actions;
  if (sel) {
    if (sel.outfit === undefined) {
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem(LS_SEL) || '{}'); } catch (e) {}
      sel.outfit = saved.outfit && outfitById(saved.outfit) ? saved.outfit : null;
    }
    if (!sel.outfit || !outfitById(sel.outfit)) sel.outfit = null;
  }
  return origBuildLobby.call(this, sel, actions);
};

// ---------- main loop ----------
function tick() {
  requestAnimationFrame(tick);
  try {
    tagBuild();
    const G = lobbyActions && lobbyActions.getSettings ? lobbyActions.getSettings() : null;
    if (!G || !G.sel) return;
    const want = G.sel.outfit && outfitById(G.sel.outfit) ? G.sel.outfit : null;
    if (G.state === 'menu') {
      const c = charInScene(lobbyScene);
      if (c) syncOutfit(c, want);
    }
    if (G.fighters && G.fighters.length) {
      for (const f of G.fighters) {
        if (!f || !f.char) continue;
        if (f.isPlayer) syncOutfit(f.char, want);
        else if (rootOf(f.char).__outfitId) clearOutfit(f.char); // pooled player body reused as a bot
      }
    }
  } catch (e) {}
}

probeOutfits();
requestAnimationFrame(tick);

// headless check hook (harmless in play)
window.__IH_OUTFIT = { syncOutfit, clearOutfit, ready: () => window.__IH_SKINS_READY, catalog: OUTFIT_SKINS };
