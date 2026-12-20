// Build 109 — Free Fire look layer (restyle only; copied from Build 100).
// Loaded by editor/build-109.html BEFORE ./main.js. It adds no gameplay logic: it
// themes the lobby, shop and HUD through editor/builds/109/ff-look.css (which
// imports the unchanged Build 100 theme from ff-look-core.css) and adds
// the Armoury screen + shop detail/purchase pane. Every action goes through the
// existing ui.js / main.js code paths (ui.openPanel, sel.wep, actions.onWep,
// actions.onSkin, the card's own buy handler).
import { WEAPONS, DAMAGE } from './config.js';
import { ui, wallet, owns } from './ui.js';

const FF_BUILD = 110;
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- build tag
// builds/109/main.js is a byte copy of builds/89/main.js (so no game code is
// edited); it still prints the BUILD constant it carries. Rewrite only the
// displayed text.
function patchBuildTags() {
  for (const id of ['buildtag', 'hudbuild']) {
    const el = $(id);
    if (el && el.textContent.includes('Build 89')) el.textContent = el.textContent.replace(/Build 89/g, 'Build ' + FF_BUILD);
  }
}
function watchBuildTags() {
  for (const id of ['buildtag', 'hudbuild']) {
    const el = $(id);
    if (!el) continue;
    new MutationObserver(patchBuildTags).observe(el, { childList: true, characterData: true, subtree: true });
  }
  patchBuildTags();
}

// ---------------------------------------------------------------- shared state
const ctx = { sel: null, actions: null };

// ---------------------------------------------------------------- lobby extras
const RAIL_ARMOURY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h11l2.5-2.5 3 0 1.5 1.5v3l-1.5 1.5-3 0L14 10H8"/><path d="M8 10l-1.5 5H4.5L6 10"/><path d="M11 12v3h3v-3"/><circle cx="16.5" cy="9.5" r="0.9" fill="currentColor" stroke="none"/></svg>';
const DIAMOND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.5 4h11L22 9.5 12 21 2 9.5z"/><path d="M2 9.5h20M8.5 4l-2 5.5L12 21l5.5-11.5-2-5.5"/></svg>';

function ensureLobbyBits() {
  const prof = document.querySelector('#menu .prof');
  if (prof && !prof.classList.contains('ff-curbar')) {
    prof.classList.add('ff-curbar');
    const gem = document.createElement('span');
    gem.className = 'ff-gem';
    gem.title = 'Diamonds';
    gem.innerHTML = DIAMOND_ICON + ' <span>0</span>';
    prof.appendChild(gem);
  }
  const left = document.querySelector('#menu .sidecol.left');
  if (left && !left.querySelector('[data-panel="armoury"]')) {
    const b = document.createElement('button');
    b.className = 'lbtn';
    b.dataset.panel = 'armoury';
    b.innerHTML = '<span class="ic">' + RAIL_ARMOURY_ICON + '</span>ARMOURY';
    left.appendChild(b);
  }
}

// ---------------------------------------------------------------- sheet box classes
// ui.js writes into #sheetbox from four entry points; keep our layout classes
// from leaking between screens.
function resetSheetBox() {
  const box = $('sheetbox');
  if (!box) return;
  box.classList.remove('ff-arm-box', 'ff-shop');
}

// ---------------------------------------------------------------- shop detail pane
const SHOP_KIND = { SKINS: 'skin', BACKPACKS: 'pack', DANCES: 'dance', PETS: 'pet', CARS: 'car' };
const cardClicks = new WeakMap();
const COIN_ICON = '<img class="coinic" src="art/icons/coin.png" alt="">';

function cardInfo(card) {
  const img = card.querySelector('img');
  return {
    name: (card.querySelector('b') ? card.querySelector('b').textContent : '').trim(),
    sub: (card.querySelector('small') ? card.querySelector('small').textContent : '').trim(),
    price: ((card.querySelector('.buyprice') || {}).textContent || '').replace(/[^0-9]/g, ''),
    img: img ? (img.getAttribute('src') || '') : '',
  };
}

function emptyDetail(d, msg) {
  d.innerHTML = '';
  const p = document.createElement('div');
  p.className = 'ffd-empty';
  p.textContent = msg || 'SELECT AN ITEM';
  d.appendChild(p);
}

function pickShopCard(card) {
  const box = $('sheetbox');
  if (!box) return;
  box.querySelectorAll('.card.ff-sel').forEach((el) => el.classList.remove('ff-sel'));
  card.classList.add('ff-sel');
  const d = box.querySelector('.ff-detail');
  if (!d) return;
  const info = cardInfo(card);
  d.innerHTML = '';

  const art = document.createElement('div');
  art.className = 'ffd-art';
  if (info.img) {
    const im = document.createElement('img');
    im.src = info.img; im.alt = '';
    art.appendChild(im);
  } else {
    const g = document.createElement('span');
    g.className = 'ffd-glyph';
    g.textContent = info.name;
    art.appendChild(g);
  }
  const kind = document.createElement('div');
  kind.className = 'ffd-kind';
  kind.textContent = (SHOP_KIND[ctx.shopSection] || 'ITEM').toUpperCase();

  const h = document.createElement('h3');
  h.textContent = info.name || 'ITEM';
  const sub = document.createElement('p');
  sub.textContent = info.sub || '';

  const row = document.createElement('div');
  row.className = 'ffd-price';
  row.innerHTML = COIN_ICON + ' <b>' + (info.price || '0') + '</b>';
  const have = document.createElement('span');
  have.className = 'ffd-have';
  have.textContent = 'BALANCE ' + wallet.coins;
  row.appendChild(have);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ff-buy';
  const price = parseInt(info.price || '0', 10);
  if (wallet.coins < price) {
    btn.textContent = 'NOT ENOUGH COINS';
    btn.disabled = true;
    btn.classList.add('off');
  } else {
    btn.textContent = 'BUY';
    btn.addEventListener('click', () => {
      // Runs ui.js's own buy handler for this card (same item id, same wallet).
      const orig = cardClicks.get(card);
      if (typeof orig === 'function') orig();
    });
  }
  d.append(art, kind, h, sub, row, btn);
}

function enhanceShop() {
  const box = $('sheetbox');
  if (!box) return;
  box.classList.add('ff-shop');
  const body = box.querySelector('.invbody');
  const content = box.querySelector('.invcontent');
  if (!body || !content) return;
  let detail = body.querySelector('.ff-detail');
  if (!detail) {
    detail = document.createElement('aside');
    detail.className = 'ff-detail';
    detail.setAttribute('aria-label', 'Item details');
    body.appendChild(detail);
  }
  const cards = Array.from(content.querySelectorAll('.card'));
  for (const card of cards) {
    if (cardClicks.has(card)) continue;
    cardClicks.set(card, card.onclick);   // keep ui.js's buy() handler for BUY
    card.onclick = null;
    card.addEventListener('click', () => pickShopCard(card));
  }
  if (cards.length) pickShopCard(cards[0]);
  else emptyDetail(detail, 'YOU OWN EVERYTHING HERE');
}

// ---------------------------------------------------------------- armoury
const ARMOURY_CLASSES = ['ALL', 'Assault', 'SMG', 'Shotgun', 'Sniper', 'Heavy', 'Pistol', 'Melee'];
const ARMOURY_LABEL = { ALL: 'ALL', Assault: 'ASSAULT', SMG: 'SMG', Shotgun: 'SHOTGUN', Sniper: 'SNIPER', Heavy: 'HEAVY', Pistol: 'PISTOL', Melee: 'MELEE' };
// art/weapons ships these; anything else gets a text plate instead of a broken img.
const WEAPON_IMG = new Set(['ak47', 'awm', 'deagle', 'kar98k', 'knife', 'm1014', 'm249', 'm4a1', 'mp40', 'scar', 'spas12', 'ump']);
// Mirrors CATALOG.skin in ui.js (kept private there) so the armoury skin row
// shows the same skins and prices as the shop.
const ARMOURY_SKINS = {
  ak47: [
    { id: 'gold-ak', name: 'GOLD AK47', sub: 'LEGENDARY', price: 200, img: 'art/skins/gold-ak.webp' },
    { id: 'carbon-ak', name: 'CARBON AK47', sub: 'RARE', price: 80, img: 'art/skins/carbon-ak.webp' },
    { id: 'magma-ak', name: 'MAGMA AK47', sub: 'LEGENDARY', price: 240, img: 'art/skins/magma-ak.webp' },
  ],
  m4a1: [
    { id: 'tiger-m4', name: 'TIGER M4A1', sub: 'RARE', price: 90, img: 'art/skins/tiger-m4.webp' },
  ],
};
const arm = { cls: 'ALL', wep: null };

function weaponIds() {
  return Object.keys(WEAPONS).filter((id) => id !== 'fists');
}

function statBars(id) {
  const w = WEAPONS[id] || {};
  const d = DAMAGE[id] || { body: [0, 0], rangeStat: 0 };
  const melee = w.mode === 'melee';
  const dmg = d.body ? d.body[1] : 0;                              // close-range body hit
  const range = melee ? 2 : Math.round(20 + ((d.rangeStat || 0) / 100) * 180); // same formula as ui.js
  const rate = melee ? 0 : (w.interval > 0 ? w.shots / w.interval : (w.cycle > 0 ? w.shots / w.cycle : 0));
  const reload = w.reload || 0;
  const ctrl = Math.max(0, 1 - (w.recoil || 0) / 2.4);
  const pct = (v, max) => Math.max(0, Math.min(100, Math.round((v / max) * 100)));
  return [
    { label: 'DAMAGE', v: pct(dmg, 200), text: String(dmg) },
    { label: 'RANGE', v: pct(range, 200), text: range + 'm' },
    { label: 'FIRE RATE', v: melee ? 0 : pct(rate, 20), text: melee ? 'MELEE' : (Math.round(rate * 10) / 10) + '/s' },
    { label: 'MAGAZINE', v: pct(w.mag || 0, 100), text: w.mag ? String(w.mag) : '—' },
    { label: 'RELOAD', v: reload ? pct(3.5 - reload, 3.5) : 0, text: reload ? reload.toFixed(1) + 's' : '—' },
    { label: 'CONTROL', v: pct(ctrl, 1), text: String(Math.round(ctrl * 100)) },
  ];
}

function paintArmoury() {
  const box = $('sheetbox');
  if (!box) return;
  const wrap = box.querySelector('.ff-arm');
  if (!wrap) return;
  const ids = weaponIds();
  const sel = ctx.sel || {};
  const actions = ctx.actions || {};
  if (!arm.wep || !WEAPONS[arm.wep]) arm.wep = sel.wep && WEAPONS[sel.wep] ? sel.wep : ids[0];

  // class rail
  const rail = wrap.querySelector('.ff-arm-rail');
  rail.innerHTML = '';
  for (const c of ARMOURY_CLASSES) {
    const list = ids.filter((id) => c === 'ALL' || WEAPONS[id].cls === c);
    if (!list.length) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ff-cls' + (arm.cls === c ? ' on' : '');
    b.dataset.cls = c;
    b.innerHTML = '<span>' + ARMOURY_LABEL[c] + '</span><b>' + list.length + '</b>';
    b.addEventListener('click', () => { arm.cls = c; paintArmoury(); });
    rail.appendChild(b);
  }

  // weapon column
  const col = wrap.querySelector('.ff-arm-list');
  col.innerHTML = '';
  const visible = ids.filter((id) => arm.cls === 'ALL' || WEAPONS[id].cls === arm.cls);
  for (const id of visible) {
    const w = WEAPONS[id];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ff-wrow' + (id === arm.wep ? ' on' : '');
    b.dataset.wep = id;
    const art = WEAPON_IMG.has(id)
      ? '<img src="art/weapons/' + id + '.webp" alt="">'
      : '<span class="ff-noart">' + ARMOURY_LABEL[w.cls] + '</span>';
    const eq = id === sel.wep ? '<span class="eq">EQUIPPED</span>' : '';
    b.innerHTML = art + '<span class="ff-wname"><b>' + w.name + '</b><small>' + ARMOURY_LABEL[w.cls] + (w.mag ? ' · MAG ' + w.mag : '') + '</small></span>' + eq;
    b.addEventListener('click', () => { arm.wep = id; paintArmoury(); });
    col.appendChild(b);
  }

  // stage
  const w = WEAPONS[arm.wep];
  wrap.querySelector('#ffArmName').textContent = w.name;
  wrap.querySelector('#ffArmTag').textContent = ARMOURY_LABEL[w.cls] + (w.mode ? ' · ' + w.mode.toUpperCase() : '');
  const artEl = wrap.querySelector('#ffArmArt');
  if (WEAPON_IMG.has(arm.wep)) {
    artEl.style.display = '';
    artEl.src = 'art/weapons/' + arm.wep + '.png';
    artEl.alt = w.name;
  } else {
    artEl.style.display = 'none';
    artEl.removeAttribute('src');
  }

  const bars = wrap.querySelector('#ffArmBars');
  bars.innerHTML = '';
  for (const row of statBars(arm.wep)) {
    const r = document.createElement('div');
    r.className = 'ff-bar';
    r.innerHTML = '<span>' + row.label + '</span><i><span style="width:' + row.v + '%"></span></i><b>' + row.text + '</b>';
    bars.appendChild(r);
  }

  // skin row: STANDARD + owned/for-sale skins for this weapon
  const skinRow = wrap.querySelector('#ffArmSkins');
  skinRow.innerHTML = '';
  const skins = ARMOURY_SKINS[arm.wep] || [];
  const skinSel = sel.skins && typeof sel.skins === 'object' ? sel.skins : (sel.skins = {});
  const wearing = skins.some((s) => s.id === skinSel[arm.wep]) ? skinSel[arm.wep] : null;
  const std = document.createElement('button');
  std.type = 'button';
  std.className = 'ff-skin' + (wearing === null ? ' on' : '');
  std.innerHTML = '<span class="ff-skin-art">STOCK</span><span>STANDARD</span><small>' + (wearing === null ? 'EQUIPPED' : '&nbsp;') + '</small>';
  std.addEventListener('click', () => { delete skinSel[arm.wep]; callSkin(actions); paintArmoury(); });
  skinRow.appendChild(std);
  for (const s of skins) {
    const owned = owns('skin', s.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ff-skin' + (skinSel[arm.wep] === s.id ? ' on' : '');
    b.dataset.skin = s.id;
    b.innerHTML = '<img src="' + s.img + '" alt=""><span>' + s.name + '</span><small>' +
      (skinSel[arm.wep] === s.id ? 'EQUIPPED' : owned ? 'OWNED' : COIN_ICON + ' ' + s.price) + '</small>';
    b.addEventListener('click', () => {
      if (owned) {
        skinSel[arm.wep] = skinSel[arm.wep] === s.id ? null : s.id;
        callSkin(actions);
      } else if (buyArmourySkin(s)) {
        skinSel[arm.wep] = s.id;
        callSkin(actions);
      }
      paintArmoury();
    });
    skinRow.appendChild(b);
  }
  if (!skins.length) {
    const none = document.createElement('span');
    none.className = 'ff-skin-none';
    none.textContent = 'NO SKINS FOR THIS WEAPON YET';
    skinRow.appendChild(none);
  }

  // equip
  const equipBtn = wrap.querySelector('#ffArmEquip');
  const note = wrap.querySelector('#ffArmNote');
  const isEquipped = sel.wep === arm.wep;
  equipBtn.classList.toggle('cur', isEquipped);
  equipBtn.textContent = isEquipped ? 'EQUIPPED' : 'EQUIP';
  note.textContent = isEquipped ? 'YOUR LOBBY WEAPON' : '';
  equipBtn.onclick = () => {
    if (ctx.sel.wep === arm.wep) return;
    ctx.sel.wep = arm.wep;
    if (ctx.actions && ctx.actions.onWep) { try { Promise.resolve(ctx.actions.onWep()).catch(() => {}); } catch (e) {} }
    ui.toast('EQUIPPED ' + WEAPONS[arm.wep].name);
    paintArmoury();
  };

  const coins = wrap.querySelector('.ff-arm-coins span');
  if (coins) coins.textContent = wallet.coins;
}

function callSkin(actions) {
  if (actions && actions.onSkin) { try { actions.onSkin(); } catch (e) {} }
}

// Same wallet rules as ui.js buyItem (local only, no real money).
function buyArmourySkin(s) {
  if (owns('skin', s.id)) return true;
  if (wallet.coins < s.price) { ui.toast('NOT ENOUGH COINS'); return false; }
  wallet.coins -= s.price;
  wallet.owned.skin = wallet.owned.skin || [];
  wallet.owned.skin.push(s.id);
  try { localStorage.setItem('ih_wallet', JSON.stringify(wallet)); } catch (e) {}
  const c = $('coins'); if (c) c.textContent = wallet.coins;
  ui.toast('BOUGHT ' + s.name + ' — IN YOUR BACKPACK');
  return true;
}

function openArmoury() {
  const box = $('sheetbox');
  if (!box) return;
  resetSheetBox();
  box.classList.add('ff-arm-box');
  box.classList.remove('inv');
  box.innerHTML = '';
  box.scrollTop = 0;
  const wrap = document.createElement('div');
  wrap.className = 'ff-arm';
  wrap.innerHTML =
    '<div class="ff-arm-top">' +
      '<div class="ff-arm-title">ARMOURY<small>WEAPONS · SKINS · EQUIP</small></div>' +
      '<div class="ff-arm-coins">' + COIN_ICON + ' <span>' + wallet.coins + '</span></div>' +
      '<button type="button" class="ff-x" aria-label="Close">✕</button>' +
    '</div>' +
    '<div class="ff-arm-body">' +
      '<nav class="ff-arm-rail" aria-label="Weapon class"></nav>' +
      '<div class="ff-arm-list" aria-label="Weapons"></div>' +
      '<section class="ff-arm-stage">' +
        '<div class="ff-arm-head"><b id="ffArmName"></b><small id="ffArmTag"></small></div>' +
        '<div class="ff-arm-art"><img id="ffArmArt" alt=""></div>' +
        '<div class="ff-arm-lower">' +
          '<div class="ff-bars" id="ffArmBars"></div>' +
          '<div class="ff-arm-skins" id="ffArmSkins"></div>' +
        '</div>' +
        '<div class="ff-arm-foot"><span class="ff-arm-note" id="ffArmNote"></span><button type="button" class="ff-arm-equip" id="ffArmEquip">EQUIP</button></div>' +
      '</section>' +
    '</div>';
  box.appendChild(wrap);
  wrap.querySelector('.ff-x').addEventListener('click', () => $('sheet').classList.remove('open'));
  paintArmoury();
  $('sheet').classList.add('open');
}

// ---------------------------------------------------------------- wire into ui
const origBuildLobby = ui.buildLobby.bind(ui);
ui.buildLobby = function (sel, actions) {
  ctx.sel = sel;
  ctx.actions = actions;
  ensureLobbyBits();
  return origBuildLobby(sel, actions);
};

const origOpenPanel = ui.openPanel.bind(ui);
ui.openPanel = function (key, sel, actions, section) {
  ctx.sel = sel;
  ctx.actions = actions;
  if (key === 'armoury') { openArmoury(); return; }
  resetSheetBox();
  ctx.shopSection = section || null;
  const r = origOpenPanel(key, sel, actions, section);
  if (key === 'shop') {
    const box = $('sheetbox');
    const active = box ? box.querySelector('.rtab.on') : null;
    if (active) ctx.shopSection = active.dataset.s || ctx.shopSection;
    enhanceShop();
  }
  return r;
};

for (const name of ['openModeSelect', 'openSettings', 'openSquadShop']) {
  if (typeof ui[name] !== 'function') continue;
  const orig = ui[name].bind(ui);
  ui[name] = function (...args) { resetSheetBox(); return orig(...args); };
}

// ---------------------------------------------------------------- boot
function boot() {
  ensureLobbyBits();
  watchBuildTags();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
