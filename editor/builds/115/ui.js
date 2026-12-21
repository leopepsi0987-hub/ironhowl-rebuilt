// HUD + lobby.
import { OPERATIVES, resolveOperative, WEAPONS, PETS, MODES, PACKS, DAMAGE, SQUAD_ECON } from './config.js';
import { fetchTop } from './online.js';

const $ = (id) => document.getElementById(id);

function sheet(title, buildContent) {
  const box = $('sheetbox');
  box.classList.remove('inv');
  box.innerHTML = '';
  box.scrollTop = 0;
  const h = document.createElement('h2');
  h.innerHTML = `${title}<span class="x">✕</span>`;
  h.querySelector('.x').onclick = () => $('sheet').classList.remove('open');
  box.appendChild(h);
  buildContent(box);
  $('sheet').classList.add('open');
}

function cardGrid(box, cards) {
  const grid = document.createElement('div');
  grid.className = 'cards';
  for (const c of cards) {
    const b = document.createElement('button');
    b.className = 'card' + (c.sel ? ' sel' : '') + (c.soon ? ' soon' : '');
    b.innerHTML = `${c.img ? `<img src="${c.img}" alt="">` : ''}<div class="cb"><b>${c.title}</b><small>${c.sub || ''}</small>${c.tag ? `<br><span class="tag">${c.tag}</span>` : ''}</div>`;
    if (!c.soon && c.onPick) b.onclick = c.onPick;
    else if (c.soon) b.onclick = () => ui.toast('IN REBUILD — COMING NEXT');
    grid.appendChild(b);
  }
  box.appendChild(grid);
}


// ---- offline wallet + ownership (local only, no real money) ----
const CATALOG = {
  skin: [
    { id: 'gold-ak', name: 'GOLD AK47', sub: 'LEGENDARY · VYPR-7', price: 200, img: 'art/skins/gold-ak.webp' },
    { id: 'carbon-ak', name: 'CARBON AK47', sub: 'RARE · VYPR-7', price: 80, img: 'art/skins/carbon-ak.webp' },
    { id: 'magma-ak', name: 'MAGMA AK47', sub: 'LEGENDARY · VYPR-7', price: 240, img: 'art/skins/magma-ak.webp' },
    { id: 'tiger-m4', name: 'TIGER M4A1', sub: 'RARE · CARBINE-9', price: 90, img: 'art/skins/tiger-m4.webp' },
  ],
  dance: [],   // filled from available clips, 200 each
  pet: [
    { id: 'leminha', name: 'LEMINHA', sub: 'Lobby companion', price: 300, img: 'art/pets/leminha.webp' },
    { id: 'puppy', name: 'PUPPY', sub: 'Lobby companion', price: 300, img: 'art/pets/puppy.webp' },
    { id: 'doberman', name: 'DOBERMAN', sub: 'Lobby companion', price: 300, img: 'art/pets/doberman.webp' },
  ],
  pack: [
    { id: 'pack_arctic', name: 'ARCTIC PACK', sub: 'Worn on your back', price: 150, img: 'art/packs/pack-arctic.webp' },
    { id: 'pack_crimson', name: 'CRIMSON PACK', sub: 'Worn on your back', price: 150, img: 'art/packs/pack-crimson.webp' },
    { id: 'pack_gold', name: 'GOLD PACK', sub: 'Worn on your back', price: 300, img: 'art/packs/pack-gold.webp' },
  ],
  car: [
    { id: 'corvette', name: 'CORVETTE', sub: 'Parked on Friend Island', price: 800, img: 'art/cars/car-corvette.jpg' },
    { id: 'truck70', name: 'TRUCK 70', sub: 'Parked on Friend Island', price: 900, img: 'art/cars/car-truck70.jpg' },
    { id: 'monster', name: 'MONSTER', sub: 'Parked on Friend Island', price: 1000, img: 'art/cars/car-monster.jpg' },
    { id: 'gtr', name: 'GTR', sub: 'Parked on Friend Island', price: 1200, img: 'art/cars/car-gtr.jpg' },
  ],
};

export const wallet = loadWallet();
function loadWallet() {
  let w = null;
  try {
    w = JSON.parse(localStorage.getItem('ih_wallet') || 'null');
  } catch (e) {}
  if (!w || typeof w.coins !== 'number') w = { coins: 1500, owned: { skin: [], op: [], dance: [], pet: [], car: [] } };
  // Promised shop-testing balance (Fares, Dec 12: 99,999,999 test coins, his
  // balance only). ?testcash grants once and persists; owned items are kept.
  if (new URLSearchParams(location.search).has('testcash')) {
    w.coins = 99999999;
    try { localStorage.setItem('ih_wallet', JSON.stringify(w)); } catch (e) {}
  }
  return w;
}
function saveWallet() { try { localStorage.setItem('ih_wallet', JSON.stringify(wallet)); } catch (e) {} }
export function owns(kind, id) { return wallet.owned[kind] && wallet.owned[kind].includes(id); }

function syncCoins() { const el = document.getElementById('coins'); if (el) el.textContent = wallet.coins; }

function buyItem(kind, item, sel, actions, refresh) {
  if (owns(kind, item.id)) return;
  if (wallet.coins < item.price) { ui.toast('NOT ENOUGH COINS'); return; }
  wallet.coins -= item.price;
  wallet.owned[kind] = wallet.owned[kind] || [];
  wallet.owned[kind].push(item.id);
  saveWallet();
  syncCoins();
  ui.toast('BOUGHT ' + item.name + ' — IN YOUR BACKPACK');
  refresh();
}

function invSheet(title, coinsHtml, secs, sec, onTab, fill) {
  const box = $('sheetbox');
  box.classList.add('inv');
  box.innerHTML = `
    <div class="invhead"><h2>${title}<span class="x">✕</span></h2><div class="invsub">${coinsHtml}</div></div>
    <div class="invbody">
      <div class="rail">${secs.map(n => `<button class="rtab${n === sec ? ' on' : ''}" data-s="${n}">${n}</button>`).join('')}</div>
      <div class="invgrid"><div class="invcontent"></div></div>
    </div>`;
  box.querySelector('.x').onclick = () => $('sheet').classList.remove('open');
  box.querySelectorAll('.rtab').forEach(b => b.onclick = () => onTab(b.dataset.s));
  $('sheet').classList.add('open');
  fill(box.querySelector('.invcontent'));
}

function tabs(box, names, current, onPick) {
  const row = document.createElement('div');
  row.className = 'tabs';
  for (const n of names) {
    const b = document.createElement('button');
    b.className = 'tab' + (n === current ? ' on' : '');
    b.textContent = n;
    b.onclick = () => onPick(n);
    row.appendChild(b);
  }
  box.appendChild(row);
}

// Build 115 (muse1 v2 glyphs, Pally PASS): firing-mode glyph per weapon mode.
// Glyphs inlined (muse1 v2 geometry): currentColor via <img> renders black,
// so HUD uses inline SVG hard-filled gold; icons/*.svg kept in sync, also gold.
export const FIRE_MODE_ICON = {
  single: '<svg viewBox="0 0 256 256" width="32" height="32" fill="#e8c15a" role="img" aria-label="fire mode single" style="vertical-align:-9px"><path d="M20.0 83.7 L98.4 74.0 L162.6 78.3 L236.0 128.0 L162.6 177.7 L98.4 182.0 L20.0 172.3 Z"/><rect x="54.6" y="74.0" width="15.1" height="108.0" fill="black" fill-opacity="0.35"/></svg>',
  burst: '<svg viewBox="0 0 256 256" width="32" height="32" fill="#e8c15a" role="img" aria-label="fire mode burst" style="vertical-align:-9px"><path d="M96.0 40.7 L142.5 36.0 L180.5 38.1 L224.0 62.0 L180.5 85.9 L142.5 88.0 L96.0 83.3 Z"/><rect x="116.5" y="36.0" width="7.3" height="52.0" fill="black" fill-opacity="0.35"/>\n  <path d="M40.0 106.7 L86.5 102.0 L124.5 104.1 L168.0 128.0 L124.5 151.9 L86.5 154.0 L40.0 149.3 Z"/><rect x="60.5" y="102.0" width="7.3" height="52.0" fill="black" fill-opacity="0.35"/>\n  <path d="M96.0 172.7 L142.5 168.0 L180.5 170.1 L224.0 194.0 L180.5 217.9 L142.5 220.0 L96.0 215.3 Z"/><rect x="116.5" y="168.0" width="7.3" height="52.0" fill="black" fill-opacity="0.35"/></svg>',
  auto: '<svg viewBox="0 0 256 256" width="32" height="32" fill="#e8c15a" role="img" aria-label="fire mode auto" style="vertical-align:-9px"><line x1="18" y1="58" x2="62" y2="58" stroke="#e8c15a" stroke-width="13" stroke-linecap="round"/>\n  <path d="M78.0 40.8 L111.4 37.0 L138.7 38.7 L170.0 58.0 L138.7 77.3 L111.4 79.0 L78.0 75.2 Z"/><rect x="92.7" y="37.0" width="5.9" height="42.0" fill="black" fill-opacity="0.35"/>\n  <path d="M178.0 40.8 L200.5 37.0 L218.9 38.7 L240.0 58.0 L218.9 77.3 L200.5 79.0 L178.0 75.2 Z"/><rect x="187.9" y="37.0" width="5.9" height="42.0" fill="black" fill-opacity="0.35"/>\n  <line x1="18" y1="128" x2="48" y2="128" stroke="#e8c15a" stroke-width="13" stroke-linecap="round"/>\n  <path d="M62.0 110.8 L95.4 107.0 L122.7 108.7 L154.0 128.0 L122.7 147.3 L95.4 149.0 L62.0 145.2 Z"/><rect x="76.7" y="107.0" width="5.9" height="42.0" fill="black" fill-opacity="0.35"/>\n  <path d="M162.0 110.8 L190.3 107.0 L213.5 108.7 L240.0 128.0 L213.5 147.3 L190.3 149.0 L162.0 145.2 Z"/><rect x="174.5" y="107.0" width="5.9" height="42.0" fill="black" fill-opacity="0.35"/>\n  <line x1="18" y1="198" x2="62" y2="198" stroke="#e8c15a" stroke-width="13" stroke-linecap="round"/>\n  <path d="M78.0 180.8 L111.4 177.0 L138.7 178.7 L170.0 198.0 L138.7 217.3 L111.4 219.0 L78.0 215.2 Z"/><rect x="92.7" y="177.0" width="5.9" height="42.0" fill="black" fill-opacity="0.35"/>\n  <path d="M178.0 180.8 L200.5 177.0 L218.9 178.7 L240.0 198.0 L218.9 217.3 L200.5 219.0 L178.0 215.2 Z"/><rect x="187.9" y="177.0" width="5.9" height="42.0" fill="black" fill-opacity="0.35"/></svg>',
  bolt: '<svg viewBox="0 0 256 256" width="32" height="32" fill="#e8c15a" role="img" aria-label="fire mode bolt" style="vertical-align:-9px"><circle cx="118" cy="128" r="83.5" fill="none" stroke="#e8c15a" stroke-width="17"/>\n  <line x1="118" y1="14" x2="118" y2="52" stroke="#e8c15a" stroke-width="15" stroke-linecap="round"/>\n  <line x1="118" y1="204" x2="118" y2="242" stroke="#e8c15a" stroke-width="15" stroke-linecap="round"/>\n  <line x1="4" y1="128" x2="34" y2="128" stroke="#e8c15a" stroke-width="15" stroke-linecap="round"/>\n  <path d="M58.0 105.9 L102.3 101.0 L138.5 103.2 L180.0 128.0 L138.5 152.8 L102.3 155.0 L58.0 150.1 Z"/><rect x="77.5" y="101.0" width="7.6" height="54.0" fill="black" fill-opacity="0.35"/>\n  <line x1="196" y1="196" x2="224" y2="224" stroke="#e8c15a" stroke-width="16" stroke-linecap="round"/>\n  <circle cx="230" cy="230" r="17"/></svg>',
  pump: null, // filled below (same glyph as single)
};
FIRE_MODE_ICON.pump = FIRE_MODE_ICON.single;
const FIRE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5c1.7 2.1 2.6 3.9 2.6 6.1v6.6a2.6 2.6 0 0 1-5.2 0V8.6c0-2.2.9-4 2.6-6.1z"/><path d="M9.4 18.8h5.2"/></svg>';
const PLACE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v9"/><path d="M7.5 9.5L12 14l4.5-4.5"/><path d="M5 19h14"/></svg>';

// Touch Fire control shows the firing-mode glyph itself (the ammo HUD is
// hidden on touch, body.touch-controls #ammo). Wall mode keeps PLACE,
// melee/no-mode falls back to the flame icon.
function renderFireButton(wall, fireMode) {
  const bf = $('btnFire'); if (!bf) return;
  const glyph = !wall && FIRE_MODE_ICON[fireMode];
  bf.innerHTML = (wall ? PLACE_ICON : glyph || FIRE_ICON) +
    '<span class="cecap">' + (wall ? 'PLACE' : 'FIRE') + '</span>';
  bf.setAttribute('aria-label', wall ? 'Place wall' : glyph ? `Fire, ${fireMode} mode` : 'Fire');
}

// ---- squad buy-phase shop ----
let shopBtnEl = null;
function squadRange(id) { const d = DAMAGE[id]; return d ? Math.round(20 + (d.rangeStat / 100) * 180) : 0; }
function squadDmg(id) { const d = DAMAGE[id]; return d ? d.body[1] : 0; }

export const ui = {
  showLoading(p, label) {
    $('loadbar').firstElementChild.style.width = Math.round(p * 100) + '%';
    $('loadtext').textContent = ('LOADING ' + (label || '')).toUpperCase().slice(0, 34);
  },
  // full-screen splash shown while a match loads (mode card + progress)
  showSplash(title, art, onBack) {
    const back = $('loadback'); back.hidden = !onBack; back.onclick = onBack || null;
    const l = $('loading');
    l.style.display = 'flex';
    $('loadbar').firstElementChild.style.width = '0%';
    $('loadtext').textContent = title;
    const im = $('loadart');
    if (art) { im.src = art; im.style.display = 'block'; } else im.style.display = 'none';
  },
  hideLoading() { $('loadback').hidden = true; $('loadback').onclick = null; $('loading').style.display = 'none'; $('loadart').style.display = 'none'; },
  showMenu(show) { $('menu').style.display = show ? 'flex' : 'none'; },
  showHud(show, hangout = false) {
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    $('hud').style.display = show ? 'block' : 'none';
    $('touch').style.display = show && touch ? 'block' : 'none';
    // hangout has no combat: hide fire/ads/reload/wall/swap on touch
    for (const id of ['btnFire', 'btnAds', 'btnReload', 'btnWall', 'btnSwap']) {
      const b = $(id); if (b) b.style.display = hangout ? 'none' : (id === 'btnSwap' ? 'grid' : 'flex');
    }
    $('deskhint').style.display = show && !touch ? 'block' : 'none';
    if (!show) document.exitPointerLock && document.exitPointerLock();
  },

  touchModes(running, wall, valid) {
    const layer = $('touch');
    if (!layer || !$('btnRun')) return;
    const pressed = String(!!wall), run = String(!!running);
    if ($('btnRun').getAttribute('aria-pressed') !== run) $('btnRun').setAttribute('aria-pressed', run);
    if ($('btnWall').getAttribute('aria-pressed') !== pressed) {
      $('btnWall').setAttribute('aria-pressed', pressed);
      layer.classList.toggle('wall-mode', !!wall);
      this._wallMode = !!wall;
      renderFireButton(this._wallMode, this._fireMode);
    }
    layer.classList.toggle('wall-invalid', !!wall && !valid);
    if (wall) {
      const hint = valid ? 'FROST WALL · TAP PLACE' : 'Bad placement';
      if ($('wallprompt').textContent !== hint) $('wallprompt').textContent = hint;
    }
  },
  touchSlots(slots, active, wallCd) {
    const panel = $('btnSwap');
    if (slots && panel) for (const row of panel.querySelectorAll('[data-slot]')) {
      const key = row.dataset.slot, w = slots[key], selected = key === active;
      const image = row.querySelector('img'), status = row.querySelector('.wstate');
      const label = row.querySelector('.wlabel'), count = row.querySelector('.wcount');
      const role = {primary1:'Weapon 1',primary2:'Weapon 2',sidearm:'Sidearm',melee:'Melee'}[key];
      const src = w ? `art/weapons/${w.id}.webp` : '';
      row.classList.toggle('wactive', selected); row.classList.toggle('empty', !w); row.disabled = !w;
      row.setAttribute('aria-pressed', String(selected));
      const text = w ? w.def.name : role;
      row.setAttribute('aria-label', w ? `${role}: ${text}${selected && w.def.mag ? ', tap to reload' : ''}` : `${role}: empty`);
      if (image.getAttribute('src') !== (src || null)) { if(src) image.src=src; else image.removeAttribute('src'); }
      image.hidden = !!(!src); status.hidden = !!src;
      if (!src) { const value = w ? 'FISTS' : '·'; if(status.textContent !== value)status.textContent=value; }
      if (label.textContent !== text) label.textContent=text;
      count.hidden = !w?.def.mag;
      if (!count.hidden) { const value = selected && Number.isFinite(w.reserve) ? `${w.ammo} / ${w.reserve}` : String(w.ammo); if(count.textContent !== value)count.textContent=value; }
    }
    const wall = $('btnWall'), sec = Math.ceil(wallCd);
    wall.disabled = sec > 0;
    wall.classList.toggle('cooling', sec > 0);
    const t = sec > 0 ? `${sec}s` : 'WALL';
    if (wall.lastElementChild.textContent !== t) wall.lastElementChild.textContent = t;
  },

  touchItems(it) {
    const mk = $('btnMedkit'), nd = $('btnNade');
    if (!it || !mk || !nd) return;
    const setB = (el, t) => { const b = el.querySelector('.cnt'); if (b && b.textContent !== t) b.textContent = t; };
    if (it.healing > 0) setB(mk, Math.max(1, Math.ceil(it.healing)) + 's');
    else setB(mk, String(it.kits));
    mk.style.opacity = (it.kits <= 0 && it.healing <= 0) ? '.45' : '1';
    const short = { frag: 'F', flash: 'FL', smoke: 'SM' }[it.sel] || '?';
    setB(nd, short + it.nades[it.sel]);
    nd.style.opacity = it.nades[it.sel] <= 0 ? '.45' : '1';

  },


  togglePack(open, render) {
    const pu = $('packui'); if (!pu) return;
    const show = open != null ? open : !pu.classList.contains('open');
    pu.classList.toggle('open', show);
    if (show && render) render();
  },
  renderPack(rows, onDrop) {
    const list = $('pk-list'); if (!list) return;
    list.innerHTML = '';
    for (const r of rows) {
      const d = document.createElement('div'); d.className = 'pk-row';
      const img = document.createElement('img'); if (r.round) img.className = 'pk-ic'; if (r.img) img.src = r.img; else img.style.display = 'none'; img.alt = '';
      const b = document.createElement('b'); b.textContent = r.name;
      const n = document.createElement('span'); n.className = 'pk-n'; n.textContent = r.count;
      d.appendChild(img); d.appendChild(b); d.appendChild(n);
      if (r.drop) {
        const a = document.createElement('span'); a.className = 'pk-act' + (r.canDrop ? '' : ' off'); a.textContent = 'DROP';
        a.addEventListener('click', () => onDrop(r.drop));
        d.appendChild(a);
      }
      list.appendChild(d);
    }
  },
  renderDropper(st, onGo, onCancel) {
    const d = $('pk-drop'); if (!d) return;
    if (!st) { d.innerHTML = ''; return; }
    d.innerHTML = '';
    const t = document.createElement('div'); t.textContent = 'Drop ' + st.label + ':';
    const row = document.createElement('div'); row.className = 'pkd-row';
    const minus = document.createElement('button'); minus.textContent = '−';
    const val = document.createElement('b'); val.textContent = st.n + ' / ' + st.max; val.style.flex = '1'; val.style.textAlign = 'center';
    const plus = document.createElement('button'); plus.textContent = '+';
    const all = document.createElement('button'); all.textContent = 'ALL';
    const go = document.createElement('button'); go.className = 'pkd-go'; go.textContent = 'DROP';
    const x = document.createElement('button'); x.textContent = '✕';
    minus.addEventListener('click', () => onGo('dec')); plus.addEventListener('click', () => onGo('inc'));
    all.addEventListener('click', () => onGo('all')); go.addEventListener('click', () => onGo('go'));
    x.addEventListener('click', () => onCancel());
    row.appendChild(minus); row.appendChild(val); row.appendChild(plus); row.appendChild(all); row.appendChild(go); row.appendChild(x);
    d.appendChild(t); d.appendChild(row);
    d._val = val;
  },
  dropperVal(txt) { const d = $('pk-drop'); if (d && d._val) d._val.textContent = txt; },

  toast(msg, ms = 2200) {
    const t = $('toast');
    t.textContent = msg;
    t.style.opacity = 1;
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { t.style.opacity = 0; }, ms);
  },

  shopButton(show) {
    if (!shopBtnEl) {
      shopBtnEl = document.createElement('button');
      shopBtnEl.id = 'btnSquadShop';
      shopBtnEl.textContent = 'SHOP';
      shopBtnEl.style.cssText = 'position:fixed;left:12px;bottom:118px;z-index:40;padding:12px 16px;border-radius:14px;border:1px solid rgba(255,255,255,.35);background:rgba(20,28,38,.82);color:#fff;font:700 13px/1 system-ui;letter-spacing:.08em;backdrop-filter:blur(4px)';
      shopBtnEl.onclick = () => { if (ui._openSquadShop) ui._openSquadShop(); };
      document.body.appendChild(shopBtnEl);
    }
    shopBtnEl.hidden = !show;
  },

  openSquadShop(G, weapons, buy) {
    ui._openSquadShop = () => ui.openSquadShop(G, weapons, buy);
    const sq = G.squad; if (!sq) return;
    const box = $('sheetbox');
    box.classList.add('inv');
    const gunCard = (id) => {
      const def = weapons[id]; if (!def || id === 'fists' || id === 'knife' || id === 'katana') return '';
      const price = SQUAD_ECON.prices[id] ?? SQUAD_ECON.classPrices[def.cls] ?? 1000;
      const owned = [sq.owned.primary, sq.owned.sidearm, sq.owned.melee].includes(id);
      return `<button class="sqcard" data-kind="gun" data-id="${id}" ${owned ? 'disabled' : ''}>
        <img src="art/weapons/${id}.webp" alt="">
        <div class="sqname">${def.name}</div>
        <div class="sqstats">DMG ${squadDmg(id)} · ${def.mode === 'melee' ? 'MELEE 2m' : 'RANGE ' + squadRange(id) + 'm'}</div>
        <div class="sqprice">${owned ? 'OWNED' : '$' + price}</div>
      </button>`;
    };
    const utilCard = (kind, icon, name, stat, count, max, price) => `<button class="sqcard" data-kind="${kind}">
      <img src="art/icons/${icon}.png" alt="">
      <div class="sqname">${name}</div>
      <div class="sqstats">${stat} · ${count}/${max}</div>
      <div class="sqprice">${count >= max ? 'MAX' : '$' + price}</div>
    </button>`;
    box.innerHTML = `
      <div class="invhead"><h2>BUY PHASE<span class="x">✕</span></h2><div class="invsub">$${sq.cash} · ${Math.max(0, Math.ceil(G.countT))}s</div></div>
      <div class="sqwrap"><div class="sqgrid">
        ${['deagle', 'axe', 'mp40', 'ump', 'm1014', 'spas12', 'ak47', 'm4a1', 'scar', 'kar98k', 'awm', 'm249'].map(gunCard).join('')}
        ${utilCard('wall', 'wall', 'GLOO WALL', 'blocks shots', sq.wallsOwned, SQUAD_ECON.caps.wall, SQUAD_ECON.prices.wall)}
        ${utilCard('nade', 'nade', 'FRAG BOMB', 'throws far', sq.nades, SQUAD_ECON.caps.nade, SQUAD_ECON.prices.nade)}
        ${utilCard('kit', 'medkit', 'MEDKIT', '+75 hp', sq.kits, SQUAD_ECON.caps.kit, SQUAD_ECON.prices.kit)}
      </div></div>`;
    box.querySelector('.x').onclick = () => $('sheet').classList.remove('open');
    box.querySelectorAll('.sqcard').forEach(b => b.onclick = async () => {
      const r = await buy(b.dataset.kind, b.dataset.id);
      if (r === 'ok') ui.openSquadShop(G, weapons, buy);
      else if (r === 'broke') ui.toast('NOT ENOUGH CASH');
      else if (r === 'max') ui.toast('ROUND LIMIT');
      else if (r === 'closed') { $('sheet').classList.remove('open'); ui.toast('BUY PHASE OVER'); }
    });
    if (!document.getElementById('sqshop-css')) {
      const st = document.createElement('style');
      st.id = 'sqshop-css';
      st.textContent = `.sqwrap{overflow-x:auto;width:100%;-webkit-overflow-scrolling:touch}.sqgrid{display:flex;flex-direction:row;gap:8px;padding:12px;align-items:stretch;width:max-content}
        .sqcard{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 6px;min-width:104px;flex:0 0 auto;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#fff}
        .sqcard:disabled{opacity:.45}.sqcard img{width:64px;height:34px;object-fit:contain}
        .sqname{font:700 10px/1.1 system-ui;letter-spacing:.04em}.sqstats{font:500 9px/1.1 system-ui;color:#9fb2c8}
        .sqprice{font:700 11px/1.1 system-ui;color:#ffd479}`;
      document.head.appendChild(st);
    }
    $('sheet').classList.add('open');
  },

  // Lobby wiring. sel = {op, wep, pet, mode}; actions = {onOp,onWep,onPet,onDance,onMode,onPlay,onSetting,dances}
  buildLobby(sel, actions) {
    syncCoins();
    const op = resolveOperative(sel.op);
    $('opname').textContent = op.name;
    $('oprole').textContent = op.role;
    const mode = actions.routeMode(MODES.find(m => m.id === sel.mode));
    $('modename').textContent = mode.br && actions.brNoBots ? 'LAST HOWL · NO BOTS' : mode.br || mode.id.startsWith('crossroads') || ['railhead','saltworks','orchard'].includes(mode.id) ? `${mode.name} · ${mode.map}` : mode.name + (mode.playable ? ` · ${mode.blue}v${mode.red}` : '');
    $('modeimg').src = mode.card;

    document.querySelectorAll('#menu .lbtn').forEach(b => {
      b.onclick = () => this.openPanel(b.dataset.panel, sel, actions);
    });
    $('modecard').onclick = () => this.openModeSelect(sel, actions);
    $('playbtn').onclick = () => actions.onPlay();
    $('gearbtn').onclick = () => this.openSettings(actions);
    $('sheet').onclick = (e) => { if (e.target.id === 'sheet') $('sheet').classList.remove('open'); };
  },

  openModeSelect(sel, actions) {
    sheet('SELECT MODE', (box) => {
      const grid = document.createElement('div');
      grid.className = 'modegrid';
      for (const base of MODES) {
        if(base.hiddenFromPicker)continue;
        const m = actions.routeMode(base);
        const b = document.createElement('button');
        b.className = 'card' + (sel.mode === m.id ? ' sel' : '') + (m.playable ? '' : ' soon');
        b.innerHTML = `<img src="${m.card}" alt=""><div class="cb"><b>${m.name} · ${m.map}</b><small>${m.desc}</small>${m.playable ? '' : '<br><span class="tag">IN REBUILD</span>'}</div>`;
        b.onclick = () => {
          if (!m.playable) { ui.toast(m.name + ' IS IN REBUILD — COMING NEXT'); return; }
          sel.mode = m.id;
          actions.onMode();
          $('sheet').classList.remove('open');
        };
        grid.appendChild(b);
      }
      box.appendChild(grid);
    });
  },

  openSettings(actions) {
    sheet('SETTINGS', (box) => {
      const st = actions.getSettings ? actions.getSettings() : {};
      const d = document.createElement('div');
      d.className = 'settings';
      d.innerHTML = `
        <label>Sensitivity <input id="sens" type="range" min="30" max="200" value="${Math.round((st.sens ?? 1) * 100)}" style="width:140px"></label>
        <label>Aiming sensitivity <input id="adssens" type="range" min="20" max="150" value="${Math.round((st.adsSens ?? 0.6) * 100)}" style="width:140px"></label>
        <label>Aim assist (touch) <select id="assist"><option value="off">Off</option><option value="near">Near</option><option value="wide">Wide</option></select></label>
        <label><input id="scopepull" type="checkbox"${st.scopePull ? ' checked' : ''}> Scope magnet: crosshair drifts to near enemies while aiming (touch)</label>
        <label><input id="inverty" type="checkbox"${st.invertY ? ' checked' : ''}> Invert look Y</label>
        <label>Field of view <input id="fov" type="range" min="65" max="100" value="${Math.round(st.fov ?? 78)}" style="width:140px"></label>
        <label>Graphics quality <select id="quality"><option value="high">High</option><option value="low">Low (battery saver)</option></select></label>
        <label><input id="showfps" type="checkbox"${st.showFps !== false ? ' checked' : ''}> Live FPS counter</label>
        <label>Effects volume <input id="sfxvol" type="range" min="0" max="100" value="${Math.round((st.sfxVol ?? 1) * 100)}" style="width:140px"></label>
        <label><input id="music" type="checkbox"${st.musicOn !== false ? ' checked' : ''}> Music</label>`;
      box.appendChild(d);
      $('assist').value = st.assist === false ? 'off' : (st.assistWin === 'wide' ? 'wide' : 'near');
      $('quality').value = st.quality === 'low' ? 'low' : 'high';
      $('sens').oninput = (e) => actions.onSetting('sens', e.target.value / 100);
      $('adssens').oninput = (e) => actions.onSetting('adssens', e.target.value / 100);
      $('assist').onchange = (e) => actions.onSetting('assist', e.target.value);
      $('scopepull').onchange = (e) => actions.onSetting('scopepull', e.target.checked);
      $('inverty').onchange = (e) => actions.onSetting('inverty', e.target.checked);
      $('fov').oninput = (e) => actions.onSetting('fov', +e.target.value);
      $('quality').onchange = (e) => actions.onSetting('quality', e.target.value);
      $('showfps').onchange = (e) => actions.onSetting('showfps', e.target.checked);
      $('sfxvol').oninput = (e) => actions.onSetting('sfxvol', e.target.value / 100);
      $('music').onchange = (e) => actions.onSetting('music', e.target.checked);
    });
  },

  openPanel(key, sel, actions, section) {
    const sections = {
      backpack: ['CHARACTERS', 'WEAPONS', 'BACKPACKS', 'DANCES', 'PETS', 'CARS', 'SKINS'],
      shop: ['SKINS', 'BACKPACKS', 'DANCES', 'PETS', 'CARS'],
    };

    const renderBackpack = (box, sec) => {
      if (sec === 'CHARACTERS') {
        cardGrid(box, OPERATIVES.map(o => ({
          img: o.art, title: o.name, sub: o.role, sel: sel.op === o.id,
          onPick: () => { sel.op = o.id; actions.onOp(); this.openPanel('backpack', sel, actions, sec); this.syncLobbyNames(sel); },
        })));
      } else if (sec === 'WEAPONS') {
        cardGrid(box, Object.entries(WEAPONS).filter(([id]) => id !== 'fists').map(([id, w]) => ({
          img: `art/weapons/${id}.png`, title: w.name, sub: w.mag ? `${w.cls} · MAG ${w.mag}` : w.cls, sel: sel.wep === id,
          onPick: () => { sel.wep = id; actions.onWep(); this.openPanel('backpack', sel, actions, sec); },
        })));
      } else if (sec === 'DANCES') {
        const owned = actions.dances.filter((n, i) => i < 2 || owns('dance', n));
        cardGrid(box, owned.map(n => ({
          title: n.replace(/_/g, ' ').toUpperCase(), sub: 'Tap to preview',
          onPick: () => actions.onDance(n),
        })));
      } else if (sec === 'PETS') {
        const pets = PETS.filter(pt => pt.id === 'none' || pt.id === 'carrot' || owns('pet', pt.id));
        cardGrid(box, pets.map(pt => ({
          img: pt.id === 'none' ? '' : `art/pets/${pt.id}.png`, title: pt.name, sub: pt.id === 'none' ? 'Go alone' : 'Lobby companion', sel: sel.pet === pt.id,
          onPick: () => { sel.pet = pt.id; actions.onPet(); this.openPanel('backpack', sel, actions, sec); },
        })));
      } else if (sec === 'BACKPACKS') {
        const packs = PACKS.filter(p => p.id === 'pack_std' || owns('pack', p.id));
        cardGrid(box, packs.map(p => ({
          img: `art/packs/${p.id === 'pack_std' ? 'pack-std' : p.id.replace('_', '-')}.webp`, title: p.name, sub: 'Worn on your back', sel: sel.pack === p.id,
          onPick: () => { sel.pack = p.id; actions.onPack(); this.openPanel('backpack', sel, actions, sec); },
        })));
      } else if (sec === 'CARS') {
        const cars = CATALOG.car.filter(c => owns('car', c.id));
        if (!cars.length) { box.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px">No cars yet — get one in the SHOP.</p>'); }
        cardGrid(box, cars.map(c => ({ img: c.img, title: c.name, sub: c.sub, tag: 'OWNED' })));
      } else if (sec === 'SKINS') {
        const skins = CATALOG.skin.filter(s => owns('skin', s.id));
        if (!skins.length) { box.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px">No skins yet — get one in the SHOP.</p>'); }
        cardGrid(box, skins.map(s => ({ img: s.img, title: s.name, sub: s.sub,
          tag: sel.skin === s.id ? 'EQUIPPED' : 'OWNED',
          onPick: () => { sel.skin = sel.skin === s.id ? null : s.id; if (actions.onSkin) actions.onSkin(); this.openPanel('backpack', sel, actions, sec); },
        })));
      }
    };

    const renderShop = (box, sec) => {
      const kind = { SKINS: 'skin', BACKPACKS: 'pack', DANCES: 'dance', PETS: 'pet', CARS: 'car' }[sec];
      let items = CATALOG[kind];
      if (kind === 'dance') items = actions.dances.slice(2).map(n => ({ id: n, name: n.replace(/_/g, ' ').toUpperCase(), sub: 'Dance move', price: 200, img: '' }));
      items = items.filter(it => !owns(kind, it.id));
      if (!items.length) { box.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px">You own everything here. Nice.</p>'); return; }
      cardGrid(box, items.map(it => ({
        img: it.img, title: it.name, sub: it.sub,
        tag: `<span class="buyprice"><img class="coinic" src="art/icons/coin.png" alt=""> ${it.price}</span>`,
        onPick: () => buyItem(kind, it, sel, actions, () => this.openPanel('shop', sel, actions, sec)),
      })));
    };

    if (key === 'backpack' || key === 'shop') {
      const secs = sections[key];
      const sec = section && secs.includes(section) ? section : secs[0];
      const coinsHtml = `<img class="coinic" src="art/icons/coin.png" alt=""> ${wallet.coins} COINS`;
      invSheet(key === 'backpack' ? 'BACKPACK — YOUR STUFF' : 'SHOP — SPEND COINS', coinsHtml, secs, sec,
        (n) => this.openPanel(key, sel, actions, n), (box) => {
        if (sec === 'DANCES' && !actions.dances.length && actions.ensureDances) {
          // dance clips stream in on first visit, like every other asset pack
          box.insertAdjacentHTML('beforeend', '<p style="color:#9ca3af;font-size:13px">loading dance pack…</p>');
          actions.ensureDances().then(ok => { if (ok) this.openPanel(key, sel, actions, 'DANCES'); });
        } else if (key === 'backpack') renderBackpack(box, sec); else renderShop(box, sec);
      });
      return;
    }

    const rebuild = (title, note) => sheet(title, (box) => {
      const d = document.createElement('div');
      d.innerHTML = `<p style="color:#9ca3af;font-size:13px;line-height:1.6">${note}</p>`;
      box.appendChild(d);
    });
    if (key === 'top') {
      const MODE_TABS = [['ALL', ''], ['LAST HOWL', 'lasthowl'], ['ARENA', 'lonewolf'], ['FANG DUEL', 'duel']];
      const secs = MODE_TABS.map(t => t[0]);
      const curName = MODE_TABS.some(t => t[0] === section) ? section : 'ALL';
      const modeFor = (nm) => (MODE_TABS.find(t => t[0] === nm) || MODE_TABS[0])[1];
      sheet('TOP WOLVES — LEADERBOARD', (box) => {
        tabs(box, secs, curName, (n) => this.openPanel('top', sel, actions, n));
        const list = document.createElement('div');
        list.innerHTML = '<p style="color:#9ca3af;font-size:13px">loading the pack…</p>';
        box.appendChild(list);
        fetchTop(modeFor(curName)).then(rows => {
          if (!rows.length) { list.innerHTML = '<p style="color:#9ca3af;font-size:13px">No scores yet. Be the first wolf on the board.</p>'; return; }
          list.innerHTML = rows.map((r, i) => `<div style="display:flex;justify-content:space-between;padding:10px 6px;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px"><span><b style="color:#93c5fd">#${i + 1}</b> ${String(r.name).replace(/[<>&]/g, '')} <small style="color:#6b7280">${MODE_TABS.find(t => t[1] && t[1] === r.mode)?.[0] || 'OTHER'}</small></span><b>${r.score} elim</b></div>`).join('');
        });
      });
      return;
    }
    if (key === 'friends') rebuild('FRIENDS', 'Friends, invites and squads ran on the original online services. Local squad play comes first, online later.');
    else if (key === 'chat') rebuild('CHAT', 'Chat arrives with online play. For now: bots only, and they never trash talk.');
  },

  syncLobbyNames(sel) {
    const op = resolveOperative(sel.op);
    $('opname').textContent = op.name;
    $('oprole').textContent = op.role;
  },

  hud(hp, maxHp, ammo, mag, wname, wallCd, scoreB, scoreR, timeLeft, fireMode) {
    $('healthbar').firstElementChild.style.width = Math.max(0, hp / maxHp * 100) + '%';
    $('healthnum').textContent = Math.max(0, Math.ceil(hp)) + '/' + maxHp;
    const glyph = FIRE_MODE_ICON[fireMode] || ''; // inline gold SVG, no <img>/filter
    if (fireMode !== this._fireMode) { // touch: glyph lives on btnFire, ammo HUD hidden
      this._fireMode = fireMode;
      renderFireButton(!!this._wallMode, fireMode);
    }
    const ammoHtml = `${mag === 0 ? '—' : ammo}<small>${wname} ${glyph}</small>`; // cached write (review F3)
    if (ammoHtml !== this._ammoHtml) { $('ammo').innerHTML = ammoHtml; this._ammoHtml = ammoHtml; }
    $('wallcd').style.display = wallCd === null ? 'none' : 'block';
    if (wallCd !== null) $('wallcd').textContent = wallCd <= 0 ? 'FROST WALL READY' : 'WALL ' + Math.ceil(wallCd) + 's';
    $('scoreB').textContent = scoreB; $('scoreR').textContent = scoreR;
    const m = Math.floor(Math.max(0, timeLeft) / 60), s = Math.floor(Math.max(0, timeLeft) % 60);
    $('timer').textContent = `${m}:${String(s).padStart(2, '0')}`;
  },

  crosshair(spreadPx, visible = true, onTarget = false, target = null, sniper = false) {
    const c = $('crosshair');
    c.style.display = visible ? 'block' : 'none';
    c.classList.toggle('on-target', onTarget);
    c.classList.toggle('sniper-point', sniper);
    c.style.left=target?`${50+target[0]*50}%`:'';c.style.top=target?`${50-target[1]*50}%`:'';
    c.style.setProperty('--aim-size', `${Math.round(9 + Math.min(10, spreadPx))}px`);
  },

  hitmarker(head, damage) {
    const h = $('hitmark'), n = $('dmgnum');
    h.className = n.className = head ? 'head' : '';
    h.style.opacity = 1;
    clearTimeout(this._hm);
    this._hm = setTimeout(() => { h.style.opacity = 0; }, 90);
    if (Number.isFinite(damage)) {
      n.textContent = Math.round(damage);
      n.style.opacity = 1;
      clearTimeout(this._dn);
      this._dn = setTimeout(() => { n.style.opacity = 0; }, 410);
    }
  },

  damageFlash() {
    const d = $('dmgvin');
    d.style.opacity = 1;
    clearTimeout(this._dv);
    this._dv = setTimeout(() => { d.style.opacity = 0; }, 180);
  },
  zoneTint(on) { $('zonevin').style.opacity = on ? 1 : 0; },

  killfeed(killerName, killerTeam, victimName, victimTeam, head) {
    const kf = $('killfeed');
    const div = document.createElement('div');
    div.className = 'kf';
    div.innerHTML = `<span class="${killerTeam}">${killerName}</span> ${head ? '🎯' : '▸'} <span class="${victimTeam}">${victimName}</span>`;
    kf.prepend(div);
    while (kf.children.length > 5) kf.lastChild.remove();
    setTimeout(() => div.remove(), 6000);
  },

  teamList(fighters) {
    const el = $('teamlist'); if (!el) return;
    const blue = fighters.filter(f => f.team === 'blue');
    const key = blue.map(f => (f.alive ? f.downed ? 'd' : 'a' : 'x') + f.name).join(',');
    if (el._key === key) return; el._key = key;
    el.innerHTML = blue.map(f => `<div class="tm${f.alive ? f.downed ? ' down' : '' : ' dead'}">${(f.name || 'YOU').toUpperCase()}</div>`).join('');
  },

  minimap(w, player, fighters) {
    const cv = $('minimap'); if (!cv || !player) return;
    const g = cv.getContext('2d');
    const S = cv.width, a = w.cfg.arena || { x0: -50, x1: 50, z0: -50, z1: 50 };
    const sx = S / (a.x1 - a.x0), sz = S / (a.z1 - a.z0);
    const px = x => (x - a.x0) * sx, pz = z => (z - a.z0) * sz;
    if (w.mapId === 'br2') {
      if (!cv._br2MapLayer) {
        cv.style.backgroundImage = 'url("builds/88-new-island-layout-v2/minimap.webp")';
        cv.style.backgroundSize = '100% 100%';
        cv._br2MapLayer = true;
      }
      const previous = cv._br2MapPose;
      if (previous && previous.x === player.pos.x && previous.z === player.pos.z && previous.yaw === player.yaw) return;
      cv._br2MapPose = {x:player.pos.x,z:player.pos.z,yaw:player.yaw};
      g.clearRect(0, 0, S, S);
      g.save(); g.translate(px(player.pos.x), pz(player.pos.z)); g.rotate(-player.yaw);
      g.fillStyle = '#fff'; g.strokeStyle = '#111925'; g.lineWidth = 1.5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(0,-5); g.lineTo(3.6,4); g.lineTo(-3.6,4); g.closePath(); g.stroke(); g.fill(); g.restore();
      return;
    }
    if (cv._br2MapLayer) {
      cv.style.backgroundImage = ''; cv.style.backgroundSize = '';
      cv._br2MapLayer = false; cv._br2MapPose = null;
    }
    g.clearRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.strokeRect(1.5, 1.5, S - 3, S - 3);
    if (w.zone && w.zone.active) {
      g.strokeStyle = 'rgba(120,190,255,.9)'; g.beginPath();
      g.arc(px(w.zone.cx), pz(w.zone.cz), w.zone.r * sx, 0, 7); g.stroke();
    }
    for (const f of fighters) {
      if (!f.alive || f.isPlayer) continue;
      g.fillStyle = f.team === 'blue' ? (f.downed ? '#ff9c6b' : '#5ea2ff') : '#ff5f5f';
      g.beginPath(); g.arc(px(f.pos.x), pz(f.pos.z), 2.4, 0, 7); g.fill();
    }
    // player arrow, rotated by yaw
    const x = px(player.pos.x), z = pz(player.pos.z);
    g.save(); g.translate(x, z); g.rotate(-player.yaw);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -5); g.lineTo(3.6, 4); g.lineTo(-3.6, 4); g.closePath(); g.fill();
    g.restore();
  },

  banner(text, sub = '', ms = 2200) {
    const b = $('banner');
    b.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    b.style.opacity = 1;
    clearTimeout(this._bn);
    if (ms > 0) this._bn = setTimeout(() => { b.style.opacity = 0; }, ms);
  },
  hint(text, ms = 2600) {
    const h = $('hint');
    h.textContent = text;
    h.style.opacity = 1;
    clearTimeout(this._ht);
    this._ht = setTimeout(() => { h.style.opacity = 0; }, ms);
  },
};
