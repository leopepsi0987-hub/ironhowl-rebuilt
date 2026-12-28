// Ironhowl — Frostline Bay lobby animation wheel.
//
// Tapping the lobby pet or the operative opens a radial wheel (12 slices max,
// fitted for a portrait phone). Every slice is the animation's picture only —
// no text labels, just the icon (aria-label carries the name for screen
// readers); the close button sits in the middle. The pet wheel also carries a
// small PETS button that opens the existing pet swap panel (lobby-zoom.js).
// This module only draws the wheel and reports the pick; main.js runs the
// animation on the pet or the operative.
const MAX_SLICES = 12;

// Inline fallback paw (used only if an icon file fails to load).
const FALLBACK_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
  + '<g fill="#f6ead0"><path d="M32 50c-9 0-15-6-15-13 0-5 6-10 15-10s15 5 15 10c0 7-6 13-15 13z"/>'
  + '<ellipse cx="15" cy="26" rx="6" ry="8"/><ellipse cx="26" cy="16" rx="6" ry="8"/>'
  + '<ellipse cx="38" cy="16" rx="6" ry="8"/><ellipse cx="49" cy="26" rx="6" ry="8"/></g></svg>'
);

function polar(a, r) {
  return [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
}

function sectorClip(a, count, inset, outset) {
  const half = Math.PI / count - 0.026;
  const steps = 10;
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push(polar(a - half + (2 * half * i) / steps, outset));
  for (let i = steps; i >= 0; i--) pts.push(polar(a - half + (2 * half * i) / steps, inset));
  return 'polygon(' + pts.map(([x, y]) => `${x.toFixed(3)}% ${y.toFixed(3)}%`).join(',') + ')';
}

export function createLobbyWheel(opts) {
  let root = null, backdrop = null, dial = null, choicesEl = null, closeBtn = null, petsBtn = null;
  let mode = null;
  let entries = [];

  function ensureUI() {
    if (root) return;
    const style = document.createElement('style');
    style.id = 'lobby-wheel-css';
    style.textContent = `
      #lobby-wheel{ position:fixed; inset:0; z-index:59; display:grid; place-items:center; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; color:#e5e7eb; touch-action:none; }
      #lobby-wheel[hidden]{ display:none !important; }
      #lw-backdrop{ position:absolute; inset:0; background:radial-gradient(circle at 50% 46%, rgba(4,8,14,.10), rgba(3,6,11,.44) 70%); }
      #lw-wrap{ position:relative; display:flex; flex-direction:column; align-items:center; gap:10px; transform:translateY(-1.5vh); }
      #lw-dial{ position:relative; width:min(86vmin, 84vw, 380px, 60vh); aspect-ratio:1; border-radius:50%; background:radial-gradient(circle, rgba(10,16,26,.62) 0 25%, rgba(16,26,40,.52) 26% 50%, rgba(8,13,22,.36) 51% 100%); border:1px solid rgba(245,212,137,.5); box-shadow:0 0 0 1px rgba(5,8,14,.5), 0 16px 50px rgba(0,0,0,.42), inset 0 1px 1px rgba(255,255,255,.18), inset 0 -14px 30px rgba(0,0,0,.20), inset 0 0 32px rgba(125,211,252,.12); -webkit-backdrop-filter:blur(6px) saturate(1.12); backdrop-filter:blur(6px) saturate(1.12); }
      #lw-dial:before{ content:""; position:absolute; inset:25%; border-radius:50%; border:1px solid rgba(245,212,137,.3); pointer-events:none; z-index:2; }
      #lw-choices{ position:absolute; inset:0; }
      .lw-slice{ position:absolute; inset:0; width:100%; height:100%; margin:0; padding:0; border:0; background:linear-gradient(180deg, rgba(32,46,68,.44), rgba(13,20,32,.54)); cursor:pointer; touch-action:none; -webkit-tap-highlight-color:transparent; -webkit-clip-path:var(--clip); clip-path:var(--clip); }
      .lw-slice:nth-child(even){ background:linear-gradient(180deg, rgba(30,43,63,.34), rgba(10,16,26,.46)); }
      .lw-slice img{ position:absolute; left:var(--ix); top:var(--iy); width:clamp(22px, 12.5%, 46px); height:clamp(22px, 12.5%, 46px); object-fit:contain; transform:translate(-50%,-50%); pointer-events:none; filter:drop-shadow(0 2px 4px rgba(0,0,0,.82)) drop-shadow(0 0 6px rgba(0,0,0,.38)); }
      .lw-slice:active,.lw-slice:focus-visible{ background:linear-gradient(180deg,#c8964b,#8a5f28); outline:0; }
      @media (hover:hover){ .lw-slice:hover{ background:linear-gradient(180deg,#c8964b,#8a5f28); } }
      .lw-slice:active img{ transform:translate(-50%,-50%) scale(1.08); }
      #lw-close{ position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); z-index:4; width:25%; height:25%; border-radius:50%; border:1px solid rgba(245,212,137,.6); background:radial-gradient(circle at 50% 36%, rgba(48,66,92,.95), rgba(15,24,38,.97) 72%); color:#f5e6c8; cursor:pointer; display:grid; place-items:center; box-shadow:0 0 0 4px rgba(15,22,34,.78), inset 0 1px 0 rgba(255,255,255,.14), 0 6px 16px rgba(0,0,0,.35); touch-action:none; -webkit-tap-highlight-color:transparent; }
      #lw-close svg{ width:40%; height:40%; stroke:#f5e6c8; stroke-width:2.4; stroke-linecap:round; fill:none; pointer-events:none; }
      #lw-close:active,#lw-close:focus-visible{ background:radial-gradient(circle at 50% 36%,#7a5330,#2a1a0e 75%); outline:0; }
      #lw-pets{ display:none; align-items:center; gap:7px; pointer-events:auto; background:linear-gradient(180deg,rgba(22,32,50,.80),rgba(8,12,20,.88)); -webkit-backdrop-filter:blur(4px); backdrop-filter:blur(4px); border:1px solid rgba(245,212,137,.45); color:#f5e6c8; border-radius:999px; padding:8px 15px; min-height:40px; font:800 11px/1 system-ui,sans-serif; letter-spacing:1.6px; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,.42); -webkit-tap-highlight-color:transparent; }
      #lw-pets.on{ display:flex; }
      #lw-pets img{ width:20px; height:20px; object-fit:contain; pointer-events:none; }
      #lw-pets:active{ transform:scale(.97); }
    `;
    document.head.appendChild(style);
    root = document.createElement('div');
    root.id = 'lobby-wheel';
    root.hidden = true;
    root.innerHTML = '<div id="lw-backdrop"></div>'
      + '<div id="lw-wrap"><div id="lw-dial"><div id="lw-choices"></div>'
      + '<button type="button" id="lw-close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18"/></svg></button></div>'
      + '<button type="button" id="lw-pets" aria-label="Switch pet"><img alt="" draggable="false"><span>PETS</span></button></div>';
    document.body.appendChild(root);
    backdrop = root.querySelector('#lw-backdrop');
    dial = root.querySelector('#lw-dial');
    choicesEl = root.querySelector('#lw-choices');
    closeBtn = root.querySelector('#lw-close');
    petsBtn = root.querySelector('#lw-pets');
    backdrop.addEventListener('click', () => close());
    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    petsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
      if (opts.onPetSwap) opts.onPetSwap();
    });
    // keep taps on the wheel away from the canvas picker / camera handlers
    for (const ev of ['pointerdown', 'pointerup', 'pointercancel', 'click']) {
      root.addEventListener(ev, (e) => e.stopPropagation());
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mode) { e.preventDefault(); e.stopPropagation(); close(); }
    });
  }

  function render() {
    ensureUI();
    choicesEl.replaceChildren();
    const n = entries.length;
    const iconR = n > 9 ? 38.2 : 38.5;
    entries.forEach((entry, i) => {
      const a = ((i + 0.5) * 2 * Math.PI) / n;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lw-slice';
      b.dataset.pick = String(entry.id || i);
      b.style.setProperty('--clip', sectorClip(a, n, 26, 49.4));
      b.setAttribute('aria-label', entry.name || '');
      const img = document.createElement('img');
      img.src = entry.icon || FALLBACK_ICON;
      img.alt = '';
      img.draggable = false;
      const [ix, iy] = polar(a, iconR);
      img.style.setProperty('--ix', ix.toFixed(3) + '%');
      img.style.setProperty('--iy', iy.toFixed(3) + '%');
      img.addEventListener('error', () => { img.src = FALLBACK_ICON; }, { once: true });
      b.appendChild(img);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); pick(entry); });
      choicesEl.appendChild(b);
    });
    petsBtn.classList.toggle('on', mode === 'pet');
    const paw = (opts.getPetIcon && opts.getPetIcon()) || opts.pawIcon || FALLBACK_ICON;
    const petImg = petsBtn.querySelector('img');
    if (petImg) petImg.src = paw;
  }

  function open(kind) {
    if (kind !== 'pet' && kind !== 'dance') return false;
    if (opts.canOpen && !opts.canOpen()) return false;
    ensureUI();
    const raw = kind === 'pet'
      ? ((opts.getPetEntries && opts.getPetEntries()) || [])
      : ((opts.getDanceEntries && opts.getDanceEntries()) || []);
    const list = raw.filter(Boolean).slice(0, MAX_SLICES);
    if (!list.length) return false;
    mode = kind;
    entries = list;
    render();
    root.hidden = false;
    return true;
  }

  function close() {
    if (!root || root.hidden) { mode = null; entries = []; return; }
    root.hidden = true;
    mode = null;
    entries = [];
    if (choicesEl) choicesEl.replaceChildren();
    if (petsBtn) petsBtn.classList.remove('on');
  }

  function pick(entry) {
    const kind = mode;
    close();
    if (kind === 'pet') { if (opts.onPetAnim) opts.onPetAnim(entry); }
    else if (kind === 'dance') { if (opts.onDance) opts.onDance(entry); }
  }

  ensureUI();

  return {
    open,
    close,
    isOpen: () => !!mode,
    getMode: () => mode,
    getEntries: () => entries.slice(),
  };
}
