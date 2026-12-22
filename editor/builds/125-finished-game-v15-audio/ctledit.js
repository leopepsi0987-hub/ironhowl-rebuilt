// In-game touch-control editor (Test build): move / resize / rename / re-icon the
// touch buttons, export the whole layout as paste-ready text, and import it back.
// Fares's flow: EDIT CONTROLS in the pause menu -> drag and tweak -> COPY -> paste
// the text in WhatsApp. A pasted layout applies 1:1 (PASTE in the same panel).
import { ui } from './ui.js';
import { HUD_CONTROLS, hudArt, migratedHudArt } from './hud-art.js';

const IDS = ['btnFire', 'btnAds', 'btnJump', 'btnProne', 'btnCrouch', 'btnReload', 'btnWall', 'btnNade', 'btnMedkit', 'btnPack', 'btnRun', 'btnMenu', 'btnSettings', 'btnSwap', 'joy'];
const ICONABLE = new Set(Object.keys(HUD_CONTROLS));
// Fares's tuned layout (WhatsApp 2026-12-11), shipped as the built-in default:
// fresh sessions get it, and RESET returns to it.
// Fares's own layout (his COPY export from 2026-12-11 13:37 CET, superseding 13:27) is the default.
const DEFAULT_LAYOUT = { v: 1, ctls: {
  btnFire: { x: 85.8, y: 72.9, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/fire.webp' },
  btnAds: { x: 94.5, y: 41.4, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/ads.webp' },
  btnJump: { x: 95.1, y: 62.4, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/jump.webp' },
  btnCrouch: { x: 93.8, y: 89.6, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/crouch.webp' },
  btnReload: { x: 70.3, y: 84.4, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/reload.webp' },
  btnWall: { x: 25.8, y: 46.5, s: 1.45, i: 'img:builds/125-finished-game-v15-audio/icons/hud/wall.webp' },
  btnNade: { x: 27.1, y: 93.7, s: 0.85, i: 'img:builds/125-finished-game-v15-audio/icons/hud/nade.webp' },
  btnMedkit: { x: 56, y: 84.4, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/medkit.webp' },
  btnPack: { x: 5.5, y: 91.8, s: 1.5, i: 'img:builds/125-finished-game-v15-audio/icons/hud/pack.webp' },
  btnRun: { x: 16.1, y: 51.8, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/run.webp' },
  btnMenu: { x: 4.3, y: 20.6, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/pause.webp' },
  btnSettings: { x: 3.8, y: 36, s: 1, i: 'img:builds/125-finished-game-v15-audio/icons/hud/settings.webp' },
  joy: { x: 16.3, y: 74.7, s: 1 },
  btnSwap: { x: 86.5, y: 13.9, s: 1 },
} };
const NOLABEL = new Set(['btnSwap', 'joy']);    // dynamic weapon card, joystick ring
const NAMES = { btnFire: 'FIRE', btnAds: 'ADS', btnJump: 'JUMP', btnProne: 'PRONE', btnCrouch: 'CROUCH', btnReload: 'RELOAD', btnWall: 'WALL', btnNade: 'THROWABLE (CORNER = CYCLE)', btnMedkit: 'MEDKIT', btnPack: 'BACKPACK', btnRun: 'AUTO-RUN', btnMenu: 'PAUSE', btnSettings: 'SETTINGS', btnSwap: 'WEAPON CARD (TAP = RELOAD)', joy: 'JOYSTICK' };
const STORE_KEY = 'ih_ctls';

const el = (id) => document.getElementById(id);
const originals = {};
let editing = false, sel = null, dragId = null;
let work = { v: 1, ctls: {} };

for (const id of IDS) {
  const e = el(id);
  if (e) originals[id] = { html: e.innerHTML, css: e.style.cssText, label: labelOf(id) };
}

function labelOf(id) {
  const e = el(id);
  if (!e) return '';
  if (ICONABLE.has(id)) { const s = e.querySelector('.cecap'); return s ? s.textContent : ''; }
  if (NOLABEL.has(id)) return '';
  return e.textContent;
}
function setLabel(id, t) {
  const e = el(id);
  if (!e || NOLABEL.has(id)) return;
  if (ICONABLE.has(id)) {
    let s = e.querySelector('.cecap');
    if (!s) { s = document.createElement('span');s.className='cecap';e.appendChild(s); }
    s.textContent = t;
  } else e.textContent = t;
}
function setIcon(id, ic) {
  const e = el(id);
  if (!e || !ICONABLE.has(id)) return;
  const art=e.querySelector('img.hud-art');
  let label=e.querySelector('.ceico'), custom=e.querySelector('.ceico-img');
  const value=String(ic||''), defaultSrc=hudArt(HUD_CONTROLS[id]);
  const imgPath=migratedHudArt(value)|| (value.startsWith('img:')?value.slice(4):null);
  const isBase=!value||imgPath===defaultSrc;
  if(art){art.hidden=!isBase;if(!art.dataset.stateArt)art.src=defaultSrc;}
  if(imgPath&&!isBase){
    label?.remove();
    if(!custom){custom=document.createElement('img');custom.className='ceico-img';custom.alt='';e.insertBefore(custom,e.firstChild);}
    custom.src=imgPath;
  }else if(value&&!imgPath){
    custom?.remove();
    if(!label){label=document.createElement('span');label.className='ceico';e.insertBefore(label,e.firstChild);}
    label.textContent=value;
  }else{label?.remove();custom?.remove();}

}

function applyCtl(id, c) {
  const e = el(id);
  if (!e || !c) return;
  // His coordinates stay untouched in the layout data; only the rendered spot is
  // clamped so a control near the edge never hangs off the phone screen.
  const s = c.s || 1;
  const hw = e.offsetWidth ? (e.offsetWidth / 2) * s + 4 : 0;
  const hh = e.offsetHeight ? (e.offsetHeight / 2) * s + 4 : 0;
  if (c.x != null) {
    e.style.left = hw ? `clamp(${hw}px, ${c.x}%, calc(100% - ${hw}px))` : c.x + '%';
    e.style.right = 'auto';
  }
  if (c.y != null) {
    e.style.top = hh ? `clamp(${hh}px, ${c.y}%, calc(100% - ${hh}px))` : c.y + '%';
    e.style.bottom = 'auto';
  }
  e.style.transformOrigin = 'center';
  e.style.transform = (c.x != null && c.y != null ? 'translate(-50%,-50%) ' : '') + 'scale(' + (c.s || 1) + ')';
  setLabel(id, c.t != null ? c.t : (originals[id] ? originals[id].label : ''));
  if (ICONABLE.has(id)) setIcon(id, c.i || null);
}

export function applyLayout(lo) {
  if (!lo || !lo.ctls) return;
  for (const id of IDS) if (lo.ctls[id]) applyCtl(id, lo.ctls[id]);
}

if (typeof window !== 'undefined') {
  let rzT = 0;
  window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(applyStoredLayout, 120); });
  window.addEventListener('orientationchange', () => setTimeout(applyStoredLayout, 250));
}

export function applyStoredLayout() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const layout=JSON.parse(raw);
      if(layout?.ctls){el('touch').removeAttribute('data-default-layout');applyLayout(layout);return;}
    }
  } catch (_) {}
  el('touch').setAttribute('data-default-layout','');
  applyLayout(DEFAULT_LAYOUT);
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(work)); el('touch').removeAttribute('data-default-layout'); } catch (_) {}
}

// read the current on-screen position of every control into the working layout
function captureCurrent() {
  for (const id of IDS) {
    const e = el(id);
    if (!e) continue;
    const r = e.getBoundingClientRect();
    const prev = work.ctls[id] || {};
    work.ctls[id] = {
      x: +(((r.left + r.right) / 2) / innerWidth * 100).toFixed(1),
      y: +(((r.top + r.bottom) / 2) / innerHeight * 100).toFixed(1),
      s: prev.s || 1,
    };
    if (prev.t != null) work.ctls[id].t = prev.t;
    if (prev.i != null) work.ctls[id].i = prev.i;
  }
}

function resetCtl(id) {
  const d = DEFAULT_LAYOUT.ctls[id];
  if (d) { work.ctls[id] = { ...d }; applyCtl(id, work.ctls[id]); return; }
  const e = el(id);
  if (!e || !originals[id]) return;
  e.innerHTML = originals[id].html;
  e.style.cssText = originals[id].css;
  const r = e.getBoundingClientRect();
  work.ctls[id] = {
    x: +(((r.left + r.right) / 2) / innerWidth * 100).toFixed(1),
    y: +(((r.top + r.bottom) / 2) / innerHeight * 100).toFixed(1),
    s: 1,
  };
}

function updXy() {
  if (!sel) return;
  const c = work.ctls[sel];
  el('ce-xy').textContent = 'x ' + c.x + '% · y ' + c.y + '%';
}

function select(id) {
  sel = id;
  for (const i2 of IDS) { const e = el(i2); if (e) e.classList.toggle('ce-sel', i2 === id); }
  const card = el('ce-card');
  if (!id) { card.style.display = 'none'; return; }
  card.style.display = 'flex';
  const cy = (work.ctls[id] || {}).y;
  if (cy != null && cy > 42) { card.style.top = 'calc(84px + env(safe-area-inset-top))'; card.style.bottom = 'auto'; }
  else { card.style.top = 'auto'; card.style.bottom = 'calc(10px + env(safe-area-inset-bottom))'; }
  el('ce-who').textContent = NAMES[id] || id;
  const c = work.ctls[id] || {};
  el('ce-trow').style.display = NOLABEL.has(id) ? 'none' : 'flex';
  el('ce-irow').style.display = ICONABLE.has(id) ? 'flex' : 'none';
  el('ce-t').value = c.t != null ? c.t : (originals[id] ? originals[id].label : '');
  el('ce-i').value = c.i || '';
  el('ce-s').value = Math.round((c.s || 1) * 100);
  el('ce-sv').textContent = Math.round((c.s || 1) * 100) + '%';
  updXy();
}

export function openCtlEditor() {
  if (editing) return;
  editing = true;
  const j = el('joy'); if (j) { j.classList.add('tbtn'); j.style.pointerEvents = 'auto'; }
  el('pausemenu').style.display = 'none';
  el('touch').classList.add('ce-edit');
  applyStoredLayout();
  captureCurrent();
  el('ctlui').style.display = 'block';
  select(null);
}

function closeCtlEditor() {
  editing = false;
  dragId = null;
  const j = el('joy'); if (j) { j.classList.remove('tbtn'); j.style.pointerEvents = ''; }
  select(null);
  el('ctlui').style.display = 'none';
  el('touch').classList.remove('ce-edit');
  el('pausemenu').style.display = 'flex';
}

function openImport(prefill) {
  const isExport = !!prefill;
  el('ce-import').style.display = 'flex';
  el('ce-imtitle').textContent = isExport ? 'COPY THIS TEXT — LONG-PRESS, COPY, PASTE IT IN THE CHAT' : 'PASTE LAYOUT TEXT';
  el('ce-imapply').style.display = isExport ? 'none' : '';
  el('ce-imcancel').textContent = isExport ? 'CLOSE' : 'CANCEL';
  el('ce-imtext').value = prefill || '';
}

async function copyLayout() {
  const txt = JSON.stringify(work);
  window.__lastCtlExport = txt;
  try {
    await navigator.clipboard.writeText(txt);
    window.__copyPath = 'clipboard';
    ui.toast('LAYOUT COPIED — PASTE IT IN THE CHAT');
  } catch (_) {
    window.__copyPath = 'fallback';
    openImport(txt);
    const ta = el('ce-imtext');
    ta.focus(); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) {}
    ui.toast(ok ? 'LAYOUT COPIED — PASTE IT IN THE CHAT' : 'COPY BLOCKED — LONG-PRESS THE TEXT AND COPY IT MANUALLY');
  }
}

function applyImport() {
  const raw = el('ce-imtext').value;
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) { ui.toast('NO LAYOUT FOUND IN THAT TEXT'); return; }
  let lo;
  try { lo = JSON.parse(raw.slice(a, b + 1)); } catch (e) { ui.toast('LAYOUT TEXT IS BROKEN'); return; }
  if (!lo || typeof lo !== 'object' || !lo.ctls || typeof lo.ctls !== 'object') { ui.toast('NO LAYOUT FOUND IN THAT TEXT'); return; }
  for (const id of IDS) {
    const c = lo.ctls[id];
    if (!c || c.x == null || c.y == null) continue;
    const t = { x: +c.x, y: +c.y, s: Math.min(2, Math.max(0.5, +c.s || 1)) };
    if (c.t != null) t.t = String(c.t).slice(0, 12);
    if (c.i != null) t.i = String(c.i).slice(0, 80);
    work.ctls[id] = t;
    applyCtl(id, t);
  }
  el('ce-import').style.display = 'none';
  save();
  if (sel) select(sel);
  ui.toast('LAYOUT APPLIED');
}

// ---- chrome wiring ----
el('ce-done').onclick = () => closeCtlEditor();
el('ce-copy').onclick = () => copyLayout();
el('ce-paste').onclick = () => openImport('');
el('ce-reset').onclick = () => {
  work = { v: 1, ctls: {} };
  for (const id of IDS) resetCtl(id);
  // No saved override represents the responsive stock controls. Writing the
  // editor's stock coordinates here would turn off the narrow stock layout.
  try { localStorage.removeItem(STORE_KEY); } catch (_) {}
  el('touch').setAttribute('data-default-layout','');
  if (sel) select(sel);
  ui.toast('CONTROLS BACK TO DEFAULT');
};
el('ce-resetone').onclick = () => { if (!sel) return; resetCtl(sel); select(sel); save(); };
el('ce-imapply').onclick = () => applyImport();
el('ce-imcancel').onclick = () => { el('ce-import').style.display = 'none'; };
el('ce-t').addEventListener('input', () => { if (!sel) return; const c = work.ctls[sel]; c.t = el('ce-t').value; applyCtl(sel, c); save(); });
el('ce-i').addEventListener('input', () => { if (!sel) return; const c = work.ctls[sel]; const v = el('ce-i').value; if (v) c.i = v; else delete c.i; applyCtl(sel, c); save(); });
el('ce-s').addEventListener('input', () => {
  if (!sel) return;
  const c = work.ctls[sel];
  c.s = +el('ce-s').value / 100;
  el('ce-sv').textContent = el('ce-s').value + '%';
  applyCtl(sel, c);
  save();
});

// ---- capture-phase touch interception: while editing, game handlers never fire ----
const inChrome = (e) => e.target && e.target.closest && e.target.closest('#ctlui');
window.addEventListener('touchstart', (e) => {
  if (!editing) return;
  const t = e.changedTouches[0];
  // interactive editor chrome (inputs, buttons, sliders) keeps its taps
  const interactive = e.target.closest && e.target.closest('#ctlui input, #ctlui button, #ctlui textarea, #ctlui label');
  if (interactive) return;
  // a tap anywhere else grabs the control under the finger, even through the card
  const under = document.elementsFromPoint(t.clientX, t.clientY).find(n => n.classList && n.classList.contains('tbtn') && IDS.includes(n.id));
  if (inChrome(e) && !under) return; // plain chrome background: let it be
  e.preventDefault(); e.stopPropagation();
  const b = under || (e.target.closest && e.target.closest('.tbtn'));
  if (b && IDS.includes(b.id)) { dragId = b.id; select(b.id); }
  else { dragId = null; select(null); }
}, { capture: true, passive: false });
window.addEventListener('touchmove', (e) => {
  if (!editing) return;
  if (!dragId) { if (!inChrome(e)) { e.preventDefault(); e.stopPropagation(); } return; }
  e.preventDefault(); e.stopPropagation();
  const t = e.changedTouches[0];
  const c = work.ctls[dragId];
  if (!c) return;
  c.x = +Math.min(97, Math.max(3, (t.clientX / innerWidth) * 100)).toFixed(1);
  c.y = +Math.min(97, Math.max(3, (t.clientY / innerHeight) * 100)).toFixed(1);
  applyCtl(dragId, c);
  updXy();
}, { capture: true, passive: false });
const endEdit = (e) => {
  if (!editing) return;
  if (!inChrome(e)) { e.preventDefault(); e.stopPropagation(); }
  if (dragId) { dragId = null; save(); }
};
window.addEventListener('touchend', endEdit, { capture: true, passive: false });
window.addEventListener('touchcancel', endEdit, { capture: true, passive: false });
