// Unified desktop + touch input. Touch gets a floating joystick and drag-to-look.
export const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

export const input = {
  move: { x: 0, y: 0 },          // -1..1, y forward
  lookDX: 0, lookDY: 0,          // accumulated pixels this frame
  autoRun: false, wallSelectPressed: false, wallCancelPressed: false, placeWallPressed: false, fire: false, firePressed: false, ads: false, sprint: false, crouch: false, prone: false,
  jumpPressed: false,            // edge, consumed by player
  jumpHeld: false, flyPressed: false,
  reloadPressed: false, wallPressed: false, swapPressed: false, weaponSlot: null, pausePressed: false, settingsPressed: false,
  medkitPressed: false, nadePressed: false, nadeCyclePressed: false, packPressed: false, nadeHeld: false,
};

const keys = {};
export function initInput(canvas, opts = {}) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys[e.code] = true;
    if(e.code==='KeyF'&&!e.repeat)input.vehiclePressed=true;
    if (e.code === 'Space') { input.jumpPressed = true; input.jumpHeld = true; e.preventDefault(); }
    if (e.code === 'KeyR') input.reloadPressed = true;
    if (e.code === 'KeyE') input.wallPressed = true;
    if (e.code === 'KeyG') input.nadeHeld = true;
    if (e.code === 'KeyX') input.nadeCyclePressed = true;
    if (e.code === 'KeyH') input.medkitPressed = true;
    if (e.code === 'KeyB') input.packPressed = true;
    if (e.code === 'KeyQ') input.swapPressed = true;
    if (e.code === 'Escape') input.pausePressed = true;
    if (e.code === 'KeyC') { input.crouch = !input.crouch; if (input.crouch) input.prone = false; }
    if (e.code === 'KeyZ') { input.prone = !input.prone; if (input.prone) input.crouch = false; }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Space') input.jumpHeld = false; if (e.code === 'KeyG' && input.nadeHeld) { input.nadeHeld = false; input.nadePressed = true; } });

  if (!IS_TOUCH) {
    canvas.addEventListener('click', () => { if (opts.canLock && opts.canLock()) canvas.requestPointerLock(); });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { input.lookDX += e.movementX; input.lookDY += e.movementY; }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) return;
      if (e.button === 0) input.fire = true;
      if (e.button === 2) input.ads = !input.ads;
    });
    canvas.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  } else {
    document.body.classList.add('touch-controls');
    setupTouch();
  }
}

export function pollKeys() {
  if (IS_TOUCH) return;
  input.move.x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  input.move.y = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  input.sprint = !!keys.ShiftLeft || !!keys.ShiftRight;
}

export function consumeLook(sens) {
  const dx = input.lookDX * sens, dy = input.lookDY * sens;
  input.lookDX = 0; input.lookDY = 0;
  return [dx, dy];
}

// ---------- touch ----------
function setupTouch() {
  window.__input = input; // test/debug hook
  const joy = document.getElementById('joy');
  const knob = document.getElementById('joyknob');
  let joyId = null, joyCX = 0, joyCY = 0;
  let lookId = null, lookLX = 0, lookLY = 0;
  let fireId = null, fireLX = 0, fireLY = 0;
  const JOY_R = 55;

  const isBtn = (t) => t.closest && t.closest('.tbtn');

  window.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      if (isBtn(t.target)) continue;
      if (t.target.closest && t.target.closest('.sheet, #menu, #brdancewheel, .card, button')) continue; // let UI taps through
      if (t.clientX < window.innerWidth * 0.45 && joyId === null) {
        input.autoRun = false;
        joyId = t.identifier;
        const r = joy.getBoundingClientRect();
        joyCX = (r.left + r.right) / 2; joyCY = (r.top + r.bottom) / 2;
        knob.style.left = '34px'; knob.style.top = '34px';
      } else if (lookId === null) {
        lookId = t.identifier; lookLX = t.clientX; lookLY = t.clientY;
      }
    }
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (e.target.closest && e.target.closest('.sheet')) return; // sheets must scroll
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        let dx = t.clientX - joyCX, dy = t.clientY - joyCY;
        const d = Math.hypot(dx, dy);
        if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
        knob.style.left = (34 + dx) + 'px'; knob.style.top = (34 + dy) + 'px';
        input.move.x = dx / JOY_R; input.move.y = -dy / JOY_R;
        input.sprint = d > JOY_R * 0.92;
      } else if (t.identifier === fireId && input.fire) {
        input.lookDX += (t.clientX - fireLX) * 2.4;
        input.lookDY += (t.clientY - fireLY) * 2.4;
        fireLX = t.clientX; fireLY = t.clientY;
      } else if (t.identifier === lookId) {
        input.lookDX += (t.clientX - lookLX) * 2.4;
        input.lookDY += (t.clientY - lookLY) * 2.4;
        lookLX = t.clientX; lookLY = t.clientY;
      }
    }
  }, { passive: false });

  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) { joyId = null; knob.style.left = '34px'; knob.style.top = '34px'; input.move.x = 0; input.move.y = 0; input.sprint = false; }
      if (t.identifier === lookId) lookId = null;
      if (t.identifier === fireId) { fireId = null; input.fire = false; if(e.type==='touchcancel')input.firePressed=false; }
    }
  };
  window.addEventListener('touchend', endTouch);
  window.addEventListener('touchcancel', endTouch);

  const bind = (id, down, up) => {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); down(e); }, { passive: false });
    const u = (e) => { el.classList.remove('on'); up && up(e); };
    el.addEventListener('touchend', u); el.addEventListener('touchcancel', u);
  };
  bind('btnFire', e => {
    if (document.getElementById('touch').classList.contains('wall-mode')) { input.placeWallPressed = true; return; }
    const t = e.changedTouches[0];
    if(!t || fireId!==null)return;
    fireId = t.identifier; fireLX = t.clientX; fireLY = t.clientY;
    input.fire = input.firePressed = true;
  });
  bind('btnAds', () => { input.ads = !input.ads; if (!input.ads) document.getElementById('btnAds').classList.remove('on'); });
  bind('btnJump', () => { input.jumpPressed = true; input.jumpHeld = true; }, e => { input.jumpHeld = false; if(e.type==='touchcancel')input.jumpPressed=false; });
  bind('btnCrouch', () => { input.autoRun = false; input.crouch = !input.crouch; if (input.crouch) { input.prone = false; document.getElementById('btnProne')?.classList.remove('on'); } if (!input.crouch) document.getElementById('btnCrouch').classList.remove('on'); });
  bind('btnProne', () => { input.autoRun = false; input.prone = !input.prone; if (input.prone) { input.crouch = false; document.getElementById('btnCrouch')?.classList.remove('on'); } if (!input.prone) document.getElementById('btnProne').classList.remove('on'); });
  bind('btnReload', () => { input.reloadPressed = true; });
  bind('btnWall', () => { input.wallSelectPressed = true; });
  bind('btnWallCancel', () => { input.wallCancelPressed = true; });
  bind('btnMedkit', () => { input.medkitPressed = true; });
  bind('btnPack', () => { input.packPressed = true; });
  const nadeEl = document.getElementById('btnNade');
  if (nadeEl) {
    nadeEl.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation(); nadeEl.classList.add('on');
      if (e.target.closest && e.target.closest('.next')) input.nadeCyclePressed = true; else input.nadeHeld = true;
    }, { passive: false });
    const nadeUp = e => {
      nadeEl.classList.remove('on');
      if (input.nadeHeld) {
        input.nadeHeld = false;
        // The OS canceling a gesture is not a deliberate throw.
        input.nadePressed = e.type === 'touchend';
      }
    };
    nadeEl.addEventListener('touchend', nadeUp); nadeEl.addEventListener('touchcancel', nadeUp);
  }
  bind('btnRun', () => { input.autoRun = !input.autoRun; if (input.autoRun) input.crouch = false; });
  const releaseTouchControls=()=>{
    joyId=lookId=fireId=null;
    knob.style.left=knob.style.top='34px';
    input.move.x=input.move.y=input.lookDX=input.lookDY=0;
    input.autoRun=input.sprint=input.fire=input.firePressed=input.jumpHeld=input.jumpPressed=input.nadeHeld=input.nadePressed=input.placeWallPressed=false;
    for(const id of ['btnFire','btnJump','btnNade','btnRun'])document.getElementById(id)?.classList.remove('on');
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseTouchControls(); });
  window.addEventListener('pagehide',releaseTouchControls);
  window.addEventListener('blur',releaseTouchControls);
  const swapEl = document.getElementById('btnSwap');
  swapEl.addEventListener('touchstart', (e) => {
    const row = e.target.closest('[data-slot]');
    if (!row || row.disabled) return;
    e.preventDefault(); e.stopPropagation();
    input.weaponSlot = row.dataset.slot;
  }, { passive: false });
  swapEl.addEventListener('click', (e) => {
    const row = e.target.closest('[data-slot]');
    if (row && !row.disabled) input.weaponSlot = row.dataset.slot;
  });
  bind('btnMenu', () => { input.pausePressed = true; });
  bind('btnSettings', () => { input.settingsPressed = true; });
}
