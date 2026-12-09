// HUD + lobby.
import { OPERATIVES, WEAPONS, PETS, MODES } from './config.js';

const $ = (id) => document.getElementById(id);

// character banner art uses the public name, not the internal id
const OP_ART = { body: 'howl', ember: 'ember', lumen: 'lumen', nyx: 'nyx', onyx: 'onyx', vireo: 'vireo' };

function sheet(title, buildContent) {
  const box = $('sheetbox');
  box.innerHTML = '';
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

export const ui = {
  showLoading(p, label) {
    $('loadbar').firstElementChild.style.width = Math.round(p * 100) + '%';
    $('loadtext').textContent = ('LOADING ' + (label || '')).toUpperCase().slice(0, 34);
  },
  hideLoading() { $('loading').style.display = 'none'; },
  showMenu(show) { $('menu').style.display = show ? 'flex' : 'none'; },
  showHud(show) {
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    $('hud').style.display = show ? 'block' : 'none';
    $('touch').style.display = show && touch ? 'block' : 'none';
    $('deskhint').style.display = show && !touch ? 'block' : 'none';
    if (!show) document.exitPointerLock && document.exitPointerLock();
  },

  toast(msg, ms = 2200) {
    const t = $('toast');
    t.textContent = msg;
    t.style.opacity = 1;
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { t.style.opacity = 0; }, ms);
  },

  // Lobby wiring. sel = {op, wep, pet, mode}; actions = {onOp,onWep,onPet,onDance,onMode,onPlay,onSetting,dances}
  buildLobby(sel, actions) {
    const op = OPERATIVES.find(o => o.id === sel.op);
    $('opname').textContent = op.name;
    $('oprole').textContent = op.role;
    const mode = MODES.find(m => m.id === sel.mode);
    $('modename').textContent = mode.name + (mode.playable ? ` · ${mode.blue}v${mode.red}` : '');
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
      for (const m of MODES) {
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
      const d = document.createElement('div');
      d.className = 'settings';
      d.innerHTML = `
        <label>Sensitivity <input id="sens" type="range" min="30" max="200" value="100" style="width:140px"></label>
        <label><input id="assist" type="checkbox" checked> Aim assist (touch)</label>
        <label><input id="music" type="checkbox" checked> Music</label>`;
      box.appendChild(d);
      $('sens').oninput = (e) => actions.onSetting('sens', e.target.value / 100);
      $('assist').onchange = (e) => actions.onSetting('assist', e.target.checked);
      $('music').onchange = (e) => actions.onSetting('music', e.target.checked);
    });
  },

  openPanel(key, sel, actions) {
    const rebuild = (title, note) => sheet(title, (box) => {
      const d = document.createElement('div');
      d.innerHTML = `<p style="color:#9ca3af;font-size:13px;line-height:1.6">${note}</p>`;
      box.appendChild(d);
    });
    switch (key) {
      case 'characters':
        sheet('CHARACTERS', (box) => cardGrid(box, OPERATIVES.map(o => ({
          img: `art/characters/${OP_ART[o.id]}.jpg`, title: o.name, sub: o.role, sel: sel.op === o.id,
          onPick: () => { sel.op = o.id; actions.onOp(); this.openPanel('characters', sel, actions); this.syncLobbyNames(sel); },
        }))));
        break;
      case 'loadout':
        sheet('LOADOUT — PRIMARY', (box) => cardGrid(box, Object.entries(WEAPONS).filter(([id]) => id !== 'knife').map(([id, w]) => ({
          img: `art/weapons/${id}.png`, title: w.name, sub: `${w.cls} · MAG ${w.mag}`, sel: sel.wep === id,
          onPick: () => { sel.wep = id; actions.onWep(); this.openPanel('loadout', sel, actions); },
        }))));
        break;
      case 'pet':
        sheet('PET', (box) => cardGrid(box, PETS.map(p => ({
          img: p.id === 'none' ? '' : `art/pets/${p.id}.png`, title: p.name, sub: p.id === 'none' ? 'Go alone' : 'Lobby companion', sel: sel.pet === p.id,
          onPick: () => { sel.pet = p.id; actions.onPet(); this.openPanel('pet', sel, actions); },
        }))));
        break;
      case 'dances':
        sheet('DANCES', (box) => cardGrid(box, actions.dances.map(n => ({
          title: n.replace(/_/g, ' ').toUpperCase(), sub: 'Tap to preview',
          onPick: () => actions.onDance(n),
        }))));
        break;
      case 'garage':
        sheet('GARAGE', (box) => {
          cardGrid(box, ['corvette', 'gtr', 'monster', 'truck70'].map(c => ({
            img: `art/cars/car-${c}.jpg`, title: c.toUpperCase(), tag: 'DRIVABLE ON FRIEND ISLAND — IN REBUILD', soon: true,
          })));
        });
        break;
      case 'store':
        sheet('STORE — GUN SKINS', (box) => cardGrid(box, [
          { img: 'art/weapons/ak47.png', title: 'GOLD AK47', sub: 'LEGENDARY · VYPR-7 · 💎 200' },
          { img: 'art/weapons/ak47.png', title: 'CARBON AK47', sub: 'RARE · VYPR-7 · 💎 80' },
          { img: 'art/weapons/ak47.png', title: 'MAGMA AK47', sub: 'LEGENDARY · VYPR-7 · 💎 240' },
          { img: 'art/weapons/m4a1.png', title: 'TIGER M4A1', sub: 'RARE · CARBINE-9 · 💎 90' },
        ].map(c => ({ ...c, soon: true, tag: 'STORE IN REBUILD' }))));
        break;
      case 'vault': rebuild('VAULT', 'Your owned skins, crates and items will live here. In rebuild.'); break;
      case 'armory': rebuild('ARMORY', 'Attachments and weapon upgrades. In rebuild.'); break;
      case 'friends': rebuild('FRIENDS', 'Friends, invites and squads ran on the original online services. Local squad play comes first, online later.'); break;
      case 'chat': rebuild('CHAT', 'Chat arrives with online play. For now: bots only, and they never trash talk.'); break;
    }
  },

  syncLobbyNames(sel) {
    const op = OPERATIVES.find(o => o.id === sel.op);
    $('opname').textContent = op.name;
    $('oprole').textContent = op.role;
  },

  hud(hp, maxHp, ammo, mag, wname, wallCd, scoreB, scoreR, timeLeft) {
    $('healthbar').firstElementChild.style.width = Math.max(0, hp / maxHp * 100) + '%';
    $('healthnum').textContent = Math.max(0, Math.ceil(hp)) + ' HP';
    $('ammo').innerHTML = `${mag === 0 ? '—' : ammo}<small>${wname}</small>`;
    $('wallcd').textContent = wallCd <= 0 ? 'FROST WALL READY' : 'WALL ' + Math.ceil(wallCd) + 's';
    $('scoreB').textContent = scoreB; $('scoreR').textContent = scoreR;
    const m = Math.floor(Math.max(0, timeLeft) / 60), s = Math.floor(Math.max(0, timeLeft) % 60);
    $('timer').textContent = `${m}:${String(s).padStart(2, '0')}`;
  },

  crosshair(spreadPx, visible = true) {
    const c = $('crosshair');
    const gap = 6 + spreadPx, len = 7, th = 2;
    c.innerHTML = visible ? `
      <div class="l" style="left:${-gap - len}px;top:-1px;width:${len}px;height:${th}px"></div>
      <div class="l" style="left:${gap}px;top:-1px;width:${len}px;height:${th}px"></div>
      <div class="l" style="left:-1px;top:${-gap - len}px;width:${th}px;height:${len}px"></div>
      <div class="l" style="left:-1px;top:${gap}px;width:${th}px;height:${len}px"></div>` : '';
  },

  hitmarker(head) {
    const h = $('hitmark');
    h.className = head ? 'head' : '';
    h.style.opacity = 1;
    clearTimeout(this._hm);
    this._hm = setTimeout(() => { h.style.opacity = 0; }, 90);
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
