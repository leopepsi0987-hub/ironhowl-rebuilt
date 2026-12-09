// HUD + menus.
import { OPERATIVES, WEAPONS } from './config.js';

const $ = (id) => document.getElementById(id);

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

  buildMenu(sel, onChange) {
    const ops = $('ops'); ops.innerHTML = '';
    for (const o of OPERATIVES) {
      const b = document.createElement('button');
      b.className = 'pick' + (sel.op === o.id ? ' sel' : '');
      b.innerHTML = `${o.name}<small>${o.role}</small>`;
      b.onclick = () => { sel.op = o.id; onChange(); this.buildMenu(sel, onChange); };
      ops.appendChild(b);
    }
    const weps = $('weps'); weps.innerHTML = '';
    for (const [id, w] of Object.entries(WEAPONS)) {
      if (id === 'knife') continue;
      const b = document.createElement('button');
      b.className = 'pick' + (sel.wep === id ? ' sel' : '');
      b.innerHTML = `${w.name}<small>${w.cls} · MAG ${w.mag}</small>`;
      b.onclick = () => { sel.wep = id; onChange(); this.buildMenu(sel, onChange); };
      weps.appendChild(b);
    }
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    $('ctrlnote').textContent = isTouch
      ? 'Left thumb: move (push far to sprint) · Right thumb: look · FIRE / ADS / JUMP / CRCH / RLD / WALL buttons'
      : 'WASD move · Shift sprint · Space jump · C crouch · R reload · E frost wall · Right-click aim';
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
