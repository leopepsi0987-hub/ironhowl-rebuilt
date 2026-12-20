// Build 112 outfit skins wiring.
// Loaded before main.js by editor/build-112.html. The Build 111 snapshot files in
// this folder (main.js, ui.js, actors.js, ...) are copies, and this module carries
// the whole outfit layer: it swaps the shirt / jeans / shoes maps on
// IronHowl_Shirt_Mat / IronHowl_Jeans_Mat / IronHowl_Shoes_Mat of the lobby
// character and of the in-match player, adds the OUTFITS shop and backpack tabs
// (type tabs TOPS / JEANS / HATS / GLASSES / OUTFITS, an icon-only item grid and a
// live 3D character pane on the right: tap an item to try it on, EQUIP to keep it),
// and shows Build 112 in the build tag.
import * as THREE from 'three';
import { ui, wallet, owns } from './ui.js';
import { OUTFIT_BASE, OUTFIT_MATS, OUTFIT_SKINS, outfitById, outfitUrl, outfitShirtIcon, outfitJeansIcon } from './skins.js';

const PART_BY_MAT = { [OUTFIT_MATS.shirt]: 'shirt', [OUTFIT_MATS.jeans]: 'jeans', [OUTFIT_MATS.shoes]: 'shoes' };
const LS_SEL = 'ih_sel';
const LS_WALLET = 'ih_wallet';

const ownedOrigMap = new WeakMap();
const texState = new Map();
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
  return c;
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
  const parts = root.__outfitParts;
  if (!parts || (!parts.top && !parts.jeans)) { revert(c); return; }
  tracked.add(root);
  if (window.__IH_SKINS_READY !== true) { revert(c); return; }
  for (const part of ['shirt', 'jeans', 'shoes']) {
    const file = part === 'shirt' ? (parts.top && outfitById(parts.top) ? outfitById(parts.top).shirt : null)
      : part === 'jeans' ? (parts.jeans && outfitById(parts.jeans) ? outfitById(parts.jeans).jeans : null)
      : ((parts.top || parts.jeans) && outfitById(parts.top || parts.jeans) ? outfitById(parts.top || parts.jeans).shoes : null);
    if (!file) continue;
    const e = loadTex(outfitUrl(file));
    if (e.state === 'ok') setPart(c, part, e.tex);
    else if (e.state === 'loading') {
      e.waiters.push((ok, tex) => {
        if (!ok) return;
        const now = rootOf(c).__outfitParts;
        const nowFile = part === 'shirt' ? (now && now.top && outfitById(now.top) ? outfitById(now.top).shirt : null)
          : part === 'jeans' ? (now && now.jeans && outfitById(now.jeans) ? outfitById(now.jeans).jeans : null)
          : ((now && (now.top || now.jeans)) ? outfitById(now.top || now.jeans).shoes : null);
        if (nowFile === file) setPart(c, part, tex);
      });
    }
  }
}

export function syncOutfit(c, topId, jeansId) {
  const root = rootOf(c);
  if (!root) return;
  const top = topId && outfitById(topId) ? topId : null;
  const jeans = jeansId && outfitById(jeansId) ? jeansId : null;
  const key = (top || '') + '|' + (jeans || '');
  if (root.__outfitKey === key) return;
  root.__outfitKey = key;
  root.__outfitParts = { top, jeans };
  tracked.delete(root);
  if (!top && !jeans) { revert(c); return; }
  applyWanted(c);
}

export function clearOutfit(c) {
  const root = rootOf(c);
  if (!root) return;
  root.__outfitKey = '';
  root.__outfitParts = { top: null, jeans: null };
  tracked.delete(root);
  revert(c);
}

// ---------- lobby character ----------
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
    if (el && el.textContent && el.textContent.indexOf('Build 89') !== -1) el.textContent = el.textContent.replace('Build 89', 'Build 112');
  }
}

// ---------- outfit selection helpers ----------
function equippedTop(S) {
  if (S && S.outfitTop && outfitById(S.outfitTop)) return S.outfitTop;
  if (S && S.outfit && outfitById(S.outfit)) return S.outfit;
  return null;
}
function equippedJeans(S) {
  if (S && S.outfitJeans && outfitById(S.outfitJeans)) return S.outfitJeans;
  if (S && S.outfit && outfitById(S.outfit)) return S.outfit;
  return null;
}

// ---------- live 3D character pane ----------
const pvRender = { canvas: null, renderer: null, cam: null };

function disposePreview() {
  if (pvRender.renderer) { try { pvRender.renderer.dispose(); } catch (e) {} }
  pvRender.canvas = null; pvRender.renderer = null; pvRender.cam = null;
}

function setupPreview(canvas) {
  disposePreview();
  if (!canvas) return;
  try {
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    r.setClearColor(0x000000, 0);
    pvRender.canvas = canvas;
    pvRender.renderer = r;
    pvRender.cam = new THREE.PerspectiveCamera(36, 1, 0.05, 40);
  } catch (e) {
    console.warn('[skins] live preview renderer failed', e);
    disposePreview();
  }
}

function renderPreview() {
  if (!pvRender.renderer || !pvRender.canvas) return;
  const sheetEl = document.getElementById('sheet');
  if (!sheetEl || !sheetEl.classList.contains('open') || !document.body.contains(pvRender.canvas)) return;
  const scene = lobbyScene;
  if (!scene) return;
  const ch = charInScene(scene);
  if (!ch) return;
  const cw = pvRender.canvas.clientWidth, chh = pvRender.canvas.clientHeight;
  if (!cw || !chh) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(cw * dpr), ph = Math.round(chh * dpr);
  if (pvRender.canvas.width !== pw || pvRender.canvas.height !== ph) {
    pvRender.renderer.setPixelRatio(1);
    pvRender.renderer.setSize(pw, ph, false);
  }
  const cam = pvRender.cam;
  cam.aspect = cw / chh;
  cam.updateProjectionMatrix();
  const t = performance.now() / 1000;
  const a = Math.sin(t * 0.45) * 0.32;
  cam.position.set(Math.sin(a) * 3.05, 1.02, Math.cos(a) * 3.05);
  cam.lookAt(0, 0.93, 0);
  const root = rootOf(ch);
  const hidden = [];
  for (const o of scene.children) {
    if (o === root || o.isLight) continue;
    if (o.visible) { o.visible = false; hidden.push(o); }
  }
  const bg = scene.background;
  scene.background = null;
  try { pvRender.renderer.render(scene, cam); } catch (e) {}
  scene.background = bg;
  for (const o of hidden) o.visible = true;
}

// ---------- OUTFITS shop / backpack ----------
let outTab = 'OUTFITS';
let selId = null;
const tryOn = { top: undefined, jeans: undefined };
let panelSel = null;
let panelActions = null;

const TYPE_TABS = [
  { id: 'OUTFITS', label: 'OUTFITS' },
  { id: 'TOPS', label: 'TOPS' },
  { id: 'JEANS', label: 'JEANS' },
  { id: 'HATS', label: 'HATS' },
  { id: 'GLASSES', label: 'GLASSES' },
];
const TYPE_SUB = { OUTFITS: 'FULL OUTFIT', TOPS: 'T-SHIRT', JEANS: 'JEANS', HATS: 'HAT', GLASSES: 'GLASSES' };

function coinHtml() {
  return '<img class="coinic" src="art/icons/coin.png" alt=""> <span class="ff-outcoins">' + wallet.coins + '</span> COINS';
}

function resetTryOn() { tryOn.top = undefined; tryOn.jeans = undefined; }

function tabItems(key) {
  const all = OUTFIT_SKINS;
  if (key === 'backpack') return all.filter(o => owns('outfit', o.id));
  return all;
}

function iconFor(o, tab) {
  return tab === 'JEANS' ? outfitJeansIcon(o) : outfitShirtIcon(o);
}

function equippedFor(S, tab, id) {
  if (tab === 'TOPS') return equippedTop(S) === id;
  if (tab === 'JEANS') return equippedJeans(S) === id;
  return equippedTop(S) === id && equippedJeans(S) === id;
}

function equipOutfit(S, actions, tab, id) {
  if (!S) return;
  if (tab === 'TOPS') {
    S.outfitTop = id;
    S.outfit = equippedJeans(S) === id ? id : null;
  } else if (tab === 'JEANS') {
    S.outfitJeans = id;
    S.outfit = equippedTop(S) === id ? id : null;
  } else {
    S.outfit = id; S.outfitTop = id; S.outfitJeans = id;
  }
  resetTryOn();
  if (actions && actions.onSkin) { try { actions.onSkin(); } catch (e) {} }
}

function paintOutfitPane() {
  const box = document.getElementById('sheetbox');
  if (!box || !panelSel) return;
  const S = panelSel;
  const o = selId ? outfitById(selId) : null;
  const nameEl = box.querySelector('#ffCharName');
  const subEl = box.querySelector('#ffCharSub');
  const btn = box.querySelector('#ffOutEquip');
  if (!nameEl || !subEl || !btn) return;
  if (!o) {
    nameEl.textContent = 'YOUR CHARACTER';
    subEl.textContent = 'PICK AN ITEM TO TRY IT ON';
    btn.textContent = 'EQUIP'; btn.disabled = true; btn.classList.add('off'); btn.classList.remove('cur');
    btn.onclick = null;
    return;
  }
  nameEl.textContent = o.name.toUpperCase();
  subEl.textContent = o.tier + ' · ' + TYPE_SUB[outTab];
  const owned = owns('outfit', o.id);
  const equipped = equippedFor(S, outTab, o.id);
  btn.classList.remove('off'); btn.classList.remove('cur');
  if (equipped) {
    btn.textContent = 'EQUIPPED';
    btn.classList.add('cur'); btn.disabled = false;
    btn.onclick = null;
  } else if (owned) {
    btn.textContent = 'EQUIP';
    btn.disabled = false;
    btn.onclick = () => {
      equipOutfit(S, panelActions, outTab, o.id);
      selId = o.id;
      refreshOutfitTiles();
      paintOutfitPane();
      if (ui.toast) ui.toast('EQUIPPED ' + o.name.toUpperCase());
    };
  } else if (wallet.coins < o.price) {
    btn.textContent = 'NOT ENOUGH COINS';
    btn.classList.add('off'); btn.disabled = true;
    btn.onclick = null;
  } else {
    btn.textContent = 'BUY ' + o.price;
    btn.disabled = false;
    btn.onclick = () => {
      if (owns('outfit', o.id)) return;
      if (wallet.coins < o.price) { ui.toast('NOT ENOUGH COINS'); paintOutfitPane(); return; }
      wallet.coins -= o.price;
      wallet.owned.outfit = wallet.owned.outfit || [];
      wallet.owned.outfit.push(o.id);
      try { localStorage.setItem(LS_WALLET, JSON.stringify(wallet)); } catch (e) {}
      const c = document.getElementById('coins'); if (c) c.textContent = wallet.coins;
      box.querySelectorAll('.ff-outcoins').forEach((el) => { el.textContent = wallet.coins; });
      equipOutfit(S, panelActions, outTab, o.id);
      selId = o.id;
      refreshOutfitTiles();
      paintOutfitPane();
      if (ui.toast) ui.toast('BOUGHT ' + o.name.toUpperCase() + ' — EQUIPPED');
    };
  }
}

function refreshOutfitTiles() {
  const box = document.getElementById('sheetbox');
  if (!box || !panelSel) return;
  const S = panelSel;
  box.querySelectorAll('.ff-item').forEach((b) => {
    const id = b.dataset.id;
    b.classList.toggle('on', selId === id);
    b.classList.toggle('eq', equippedFor(S, outTab, id));
  });
}

function buildOutfitInto(key, content) {
  const S = panelSel;
  content.innerHTML = '';
  const bar = document.createElement('div');
  bar.className = 'ff-typebar';
  for (const t of TYPE_TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ff-type' + (outTab === t.id ? ' on' : '');
    b.textContent = t.label;
    b.addEventListener('click', () => { outTab = t.id; selId = null; buildOutfitInto(key, content); paintOutfitPane(); });
    bar.appendChild(b);
  }
  content.appendChild(bar);

  const grid = document.createElement('div');
  grid.className = 'ff-itemgrid';
  grid.id = 'ffItemGrid';
  content.appendChild(grid);

  if (outTab === 'HATS' || outTab === 'GLASSES') {
    grid.innerHTML = '<div class="ff-outempty"><b>NO ' + outTab + ' YET</b><small>' + outTab + ' ARE COMING LATER</small></div>';
    paintOutfitPane();
    return;
  }
  const items = tabItems(key);
  if (window.__IH_SKINS_READY !== true) {
    grid.innerHTML = '<div class="ff-outempty"><b>OUTFIT SHEETS NOT UPLOADED</b><small>THE SKIN SHEETS ARE MISSING FROM ' + OUTFIT_BASE + '</small></div>';
    paintOutfitPane();
    return;
  }
  if (!items.length) {
    grid.innerHTML = '<div class="ff-outempty"><b>NO OUTFITS YET</b><small>GET ONE IN THE SHOP</small></div>';
    paintOutfitPane();
    return;
  }
  for (const o of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ff-item' + (equippedFor(S, outTab, o.id) ? ' eq' : '') + (selId === o.id ? ' on' : '');
    b.dataset.id = o.id;
    b.title = o.name;
    b.innerHTML = '<img src="' + iconFor(o, outTab) + '" alt="' + o.name + '" draggable="false">';
    b.addEventListener('click', () => {
      selId = o.id;
      if (outTab === 'TOPS') tryOn.top = o.id;
      else if (outTab === 'JEANS') tryOn.jeans = o.id;
      else { tryOn.top = o.id; tryOn.jeans = o.id; }
      refreshOutfitTiles();
      paintOutfitPane();
    });
    grid.appendChild(b);
  }
  paintOutfitPane();
}

function openOutfits(key, sel, actions) {
  const box = document.getElementById('sheetbox');
  if (!box) return;
  box.classList.remove('ff-arm-box', 'ff-shop');
  panelSel = sel; panelActions = actions;
  resetTryOn();
  selId = null;
  const secs = key === 'backpack'
    ? ['CHARACTERS', 'WEAPONS', 'BACKPACKS', 'DANCES', 'PETS', 'CARS', 'SKINS', 'OUTFITS']
    : ['SKINS', 'OUTFITS', 'BACKPACKS', 'DANCES', 'PETS', 'CARS'];
  box.classList.add('inv');
  box.innerHTML = '<div class="invhead"><h2>' + (key === 'backpack' ? 'BACKPACK — YOUR STUFF' : 'SHOP — SPEND COINS') + '<span class="x">✕</span></h2><div class="invsub">' + coinHtml() + '</div></div>'
    + '<div class="invbody ff-outbody"><div class="rail">' + secs.map(n => '<button class="rtab' + (n === 'OUTFITS' ? ' on' : '') + '" data-s="' + n + '">' + n + '</button>').join('') + '</div>'
    + '<div class="invgrid ff-outgrid"><div class="ff-outmain"></div><div class="ff-charpane">'
    + '<div class="ff-charbox"><canvas class="ff-charcanvas" id="ffCharCanvas"></canvas><span class="ff-charlive">LIVE PREVIEW</span></div>'
    + '<div class="ff-charmeta"><b id="ffCharName">YOUR CHARACTER</b><small id="ffCharSub">PICK AN ITEM TO TRY IT ON</small></div>'
    + '<button type="button" class="ff-buy ff-outequip" id="ffOutEquip">EQUIP</button>'
    + '</div></div></div>';
  box.querySelector('.x').onclick = () => { resetTryOn(); disposePreview(); document.getElementById('sheet').classList.remove('open'); };
  box.querySelectorAll('.rtab').forEach(b => { b.onclick = () => ui.openPanel(key, sel, actions, b.dataset.s); });
  buildOutfitInto(key, box.querySelector('.ff-outmain'));
  setupPreview(document.getElementById('ffCharCanvas'));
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
  if (key !== 'shop' && key !== 'backpack') { resetTryOn(); return origOpenPanel.call(this, key, sel, actions, section); }
  lastPanel = { key, sel, actions };
  if (section === 'OUTFITS') return openOutfits(key, sel, actions);
  resetTryOn();
  disposePreview();
  panelSel = null;
  const out = origOpenPanel.call(this, key, sel, actions, section);
  addOutfitsTab();
  return out;
};

const origBuildLobby = ui.buildLobby;
ui.buildLobby = function (sel, actions) {
  lobbyActions = actions;
  if (sel) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(LS_SEL) || '{}'); } catch (e) {}
    const legacy = saved.outfit && outfitById(saved.outfit) ? saved.outfit : null;
    if (sel.outfitTop === undefined) sel.outfitTop = saved.outfitTop && outfitById(saved.outfitTop) ? saved.outfitTop : legacy;
    if (sel.outfitJeans === undefined) sel.outfitJeans = saved.outfitJeans && outfitById(saved.outfitJeans) ? saved.outfitJeans : legacy;
    if (sel.outfit === undefined) sel.outfit = legacy;
    if (!sel.outfit || !outfitById(sel.outfit)) sel.outfit = null;
    if (!sel.outfitTop || !outfitById(sel.outfitTop)) sel.outfitTop = null;
    if (!sel.outfitJeans || !outfitById(sel.outfitJeans)) sel.outfitJeans = null;
  }
  return origBuildLobby.call(this, sel, actions);
};

// ---------- main loop ----------
function tick() {
  requestAnimationFrame(tick);
  try {
    tagBuild();
    const sheetOpen = document.getElementById('sheet') && document.getElementById('sheet').classList.contains('open');
    if (!sheetOpen && (tryOn.top !== undefined || tryOn.jeans !== undefined)) resetTryOn();
    const G = lobbyActions && lobbyActions.getSettings ? lobbyActions.getSettings() : null;
    if (!G || !G.sel) return;
    const S = G.sel;
    const eqTop = equippedTop(S);
    const eqJeans = equippedJeans(S);
    const wantTop = tryOn.top !== undefined ? tryOn.top : eqTop;
    const wantJeans = tryOn.jeans !== undefined ? tryOn.jeans : eqJeans;
    if (G.state === 'menu') {
      const c = charInScene(lobbyScene);
      if (c) syncOutfit(c, wantTop, wantJeans);
      renderPreview();
    }
    if (G.fighters && G.fighters.length) {
      for (const f of G.fighters) {
        if (!f || !f.char) continue;
        if (f.isPlayer) syncOutfit(f.char, eqTop, eqJeans);
        else if (rootOf(f.char).__outfitKey) clearOutfit(f.char);
      }
    }
  } catch (e) {}
}

probeOutfits();
requestAnimationFrame(tick);

window.__IH_OUTFIT = { syncOutfit, clearOutfit, ready: () => window.__IH_SKINS_READY, catalog: OUTFIT_SKINS, get preview() { return { ...tryOn }; }, get tab() { return outTab; } };
