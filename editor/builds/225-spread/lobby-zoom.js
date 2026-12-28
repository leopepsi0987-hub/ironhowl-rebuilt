// Ironhowl — Frostline Bay lobby item zoom + swap.
//
// Tap a rack gun, the rank badge, the pet or the car in the lobby and the menu
// camera eases to a framed close-up (0.5 s). Weapons list the approved finishes
// for that weapon, the car lists the four starter paints, the pet lists the
// pets the player owns, and the badge shows its tier name. Tap outside on the
// canvas or the BACK button to fly back to Fares's menu camera numbers
// (radius 5.15, fov 80, pitch 0.075, target y 1.15 z 4.30).
//
// Framing (2026-12-28): the gun, car and pet close-ups are solved from the real
// part boxes of the tapped item so the item fills ~70% of the frame (the
// binding screen axis), per item:
//   - gun:  fills 70%; on a portrait phone the rack gun is stood up the tall
//           frame (camera roll) so one gun is the whole shot. While zoomed the
//           panel shows weapon tabs (AK47 / M4A1 / AWM) to look at another gun.
//   - car:  side-front 3/4 that keeps the whole 4.4 m car lengthwise in frame.
//   - pet:  whole body in frame (pets are sized by main.js to fit the lobby).
// The shield keeps the exact approved framing formula from the first pass.
//
// Test entry: ?zoom=car | pet | badge | gun1 | gun2 | gun3 | ak47 | m4a1 | awm
//             ?zoom=gun1 then tap the tabs; ?pet=<id> picks a lobby pet (main.js).
//
// Perf: picking runs only on tap; the per-frame path is numeric interpolation
// into a reused override object, with no allocations and no model rebuilds.
import * as THREE from 'three';

const FLY_SECONDS = 0.5;
const ZOOM_FOV = 55;
const PORTRAIT_FOV = 68;
const CAR_SPIN_SPEED = 0.02; // the turntable turns slowly while inspecting the car
const DEFAULT_SPIN = 0.1;    // lobby-scene.js idle turntable spin (rad/s)

// Unit view direction from item center toward the camera per pick kind.
const DIR_GUN = new THREE.Vector3(-0.4078, 0.09, 0.9131).normalize();
const DIR_BADGE = new THREE.Vector3(0.08, 0.04, 1).normalize();
const DIR_PET = new THREE.Vector3(0.42, 0.34, 0.84).normalize();
// car: side-front 3/4 (the model faces +Z), so the 4.4 m body reads lengthwise
const DIR_CAR = new THREE.Vector3(0.72, 0.32, 0.62).normalize();

// Generous hit boxes (metres added to each side of the item's own bounds).
const HIT_GUN = new THREE.Vector3(0.22, 0.09, 0.14);
const HIT_BADGE = new THREE.Vector3(0.24, 0.22, 0.22);
const HIT_PET = new THREE.Vector3(0.32, 0.28, 0.32);
const HIT_CAR = new THREE.Vector3(0.18, 0.16, 0.18);
const HIT_CHAR = new THREE.Vector3(0.28, 0.12, 0.28);

// Fraction of the frame (half-extent) the item is allowed to fill, per kind.
const FILL_GUN = 0.70;
const FILL_CAR = 0.72;
const FILL_PET = 0.74;
// The badge keeps the first pass's framing untouched (Fares: the shield looks clean).
const FIT_PAD_BADGE = 1.16;
// Never put the camera closer than this to the nearest part (lobby near = 0.25).
const NEAR_CLEARANCE = 0.34;
// Aim a touch below the item centre so the bottom panel does not cover it.
const AIM_BIAS = 0.06;

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function createLobbyZoom(opts) {
  const canvas = opts.canvas;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const rayHit = new THREE.Vector3();
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  const lookTmp = new THREE.Vector3();
  const pose = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 80 };
  // framing scratch (no allocation on the per-frame path)
  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  const dirV = new THREE.Vector3();
  const rightV = new THREE.Vector3();
  const upV = new THREE.Vector3();
  const upHint = new THREE.Vector3();
  const gunAxis = new THREE.Vector3();
  const relV = new THREE.Vector3();
  const framePts = []; // Vector3 part-box corners of the framed item
  let framePtsOwner = null;

  // Reused camera override passed to lobby-scene.js frame().
  const camOverride = {
    active: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: ZOOM_FOV, spin: DEFAULT_SPIN,
    upx: 0, upy: 1, upz: 0,
  };

  const st = {
    mode: 'idle', // idle | flying | hold | back
    kind: null,   // gun | badge | pet | car
    gunId: null,
    obj: null,    // framed object (re-fit while the car turns)
    t: 0,
    fx: 0, fy: 0, fz: 0, ftx: 0, fty: 0, ftz: 0, ffov: ZOOM_FOV,
    fupx: 0, fupy: 1, fupz: 0,
    tox: 0, toy: 0, toz: 0, totx: 0, toty: 0, totz: 0, tofov: ZOOM_FOV,
    toupx: 0, toupy: 1, toupz: 0,
  };

  // ---------- DOM panel ----------
  let root = null, backBtn = null, titleEl = null, subEl = null, tabsEl = null, chipsEl = null, menuEl = null;
  let busy = false;

  function ensureUI() {
    if (root) return;
    menuEl = document.getElementById('menu');
    const style = document.createElement('style');
    style.id = 'lobby-zoom-css';
    style.textContent = `
      #menu.zoom-open > *{ display:none !important; }
      #lobby-zoom-ui{ position:fixed; inset:0; z-index:58; pointer-events:none; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; color:#e5e7eb; }
      #lobby-zoom-ui[hidden]{ display:none !important; }
      #lz-back{ position:absolute; top:max(12px, env(safe-area-inset-top)); left:14px; pointer-events:auto; background:linear-gradient(180deg,rgba(22,32,50,.88),rgba(9,13,22,.88)); border:1px solid rgba(125,211,252,.4); color:#e5e7eb; border-radius:8px; padding:10px 16px; font-weight:800; font-size:12px; letter-spacing:1.5px; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,.35); }
      #lz-back:active{ transform:scale(.96); }
      #lz-panel{ position:absolute; left:50%; bottom:max(16px, env(safe-area-inset-bottom)); transform:translateX(-50%); width:min(92vw, 620px); background:linear-gradient(180deg,rgba(14,20,30,.92),rgba(8,12,20,.95)); border:1px solid rgba(125,211,252,.24); border-radius:12px; padding:10px 12px 12px; pointer-events:auto; box-shadow:0 8px 30px rgba(0,0,0,.5); backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); }
      #lz-tabs{ display:none; gap:6px; margin-bottom:8px; }
      #lz-tabs.on{ display:flex; }
      .lz-tab{ flex:1 1 0; min-width:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; background:#111a29; border:1px solid #263041; color:#cbd5e1; border-radius:8px; padding:7px 4px; cursor:pointer; min-height:44px; font-family:inherit; }
      .lz-tab b{ font-size:12px; letter-spacing:1.4px; font-weight:900; color:inherit; }
      .lz-tab small{ font-size:8.5px; letter-spacing:.6px; font-weight:700; color:#94a3b8; white-space:nowrap; }
      .lz-tab.on{ border-color:#f5d489; color:#fff; box-shadow:inset 0 0 0 1px #f5d489, 0 0 14px rgba(245,212,137,.18); }
      .lz-tab.on small{ color:#f5d489; }
      .lz-tab:active{ transform:scale(.97); }
      #lz-head{ display:flex; align-items:baseline; gap:10px; padding:0 2px 8px; border-bottom:1px solid rgba(255,255,255,.08); margin-bottom:8px; }
      #lz-title{ font-size:14px; letter-spacing:2.5px; font-weight:900; color:#fff; }
      #lz-title.lz-mono{ font-size:22px; letter-spacing:5px; color:#f5d489; }
      #lz-sub{ font-size:10px; letter-spacing:1.5px; color:#fbbf24; font-weight:800; }
      #lz-chips{ display:flex; gap:8px; overflow-x:auto; -webkit-overflow-scrolling:touch; padding-bottom:2px; touch-action:pan-x; }
      #lz-chips.empty{ display:none; }
      #lz-chips.busy{ pointer-events:none; opacity:.6; }
      .lz-chip{ flex:0 0 auto; display:flex; align-items:center; gap:8px; background:#111a29; border:1px solid #263041; color:#e5e7eb; border-radius:9px; padding:6px 9px; cursor:pointer; min-height:44px; text-align:left; }
      .lz-chip img{ width:54px; height:34px; object-fit:cover; border-radius:5px; display:block; background:#0a0f18; }
      .lz-chip .lz-sw{ width:26px; height:26px; border-radius:50%; border:1px solid rgba(255,255,255,.35); flex:0 0 auto; }
      .lz-chip span{ display:flex; flex-direction:column; gap:2px; line-height:1.15; }
      .lz-chip b{ font-size:11px; letter-spacing:1px; font-weight:900; white-space:nowrap; }
      .lz-chip small{ font-size:8.5px; color:#9ca3af; font-weight:700; letter-spacing:.5px; white-space:nowrap; }
      .lz-chip.sel{ border-color:#7dd3fc; box-shadow:0 0 0 1px #7dd3fc, 0 0 16px rgba(125,211,252,.22); }
      .lz-chip.sel small{ color:#7dd3fc; }
      .lz-chip:active{ transform:scale(.97); }
    `;
    document.head.appendChild(style);
    root = document.createElement('div');
    root.id = 'lobby-zoom-ui';
    root.hidden = true;
    root.innerHTML = '<button type="button" id="lz-back" aria-label="Back to lobby">◀ BACK</button>'
      + '<div id="lz-panel"><div id="lz-tabs" role="tablist" aria-label="Weapon"></div><div id="lz-head"><b id="lz-title"></b><small id="lz-sub"></small></div><div id="lz-chips" role="group" aria-label="Options"></div></div>';
    document.body.appendChild(root);
    backBtn = root.querySelector('#lz-back');
    titleEl = root.querySelector('#lz-title');
    subEl = root.querySelector('#lz-sub');
    tabsEl = root.querySelector('#lz-tabs');
    chipsEl = root.querySelector('#lz-chips');
    backBtn.addEventListener('click', (e) => { e.stopPropagation(); back(); });
  }

  function chip({ img, swatch, name, sub, sel, onClick }) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lz-chip' + (sel ? ' sel' : '');
    b.setAttribute('aria-pressed', String(!!sel));
    if (img) {
      const im = document.createElement('img');
      im.src = img; im.alt = ''; im.loading = 'lazy'; im.draggable = false;
      b.appendChild(im);
    } else if (swatch) {
      const sw = document.createElement('span');
      sw.className = 'lz-sw';
      sw.style.background = swatch;
      b.appendChild(sw);
    }
    const tx = document.createElement('span');
    const nm = document.createElement('b');
    nm.textContent = name;
    const sb = document.createElement('small');
    sb.textContent = sel ? 'EQUIPPED' : (sub || 'TAP TO EQUIP');
    tx.append(nm, sb);
    b.appendChild(tx);
    b.onclick = (e) => { e.stopPropagation(); if (!busy) onClick(); };
    return b;
  }

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.replaceChildren();
    let shown = false;
    if (st.kind === 'gun' && st.mode !== 'idle') {
      const weps = (opts.getWeapons && opts.getWeapons()) || [];
      if (weps.length > 1) {
        shown = true;
        for (const w of weps) {
          const on = w.id === st.gunId;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lz-tab' + (on ? ' on' : '');
          b.setAttribute('role', 'tab');
          b.setAttribute('aria-selected', String(on));
          b.dataset.weapon = w.id;
          const nm = document.createElement('b');
          nm.textContent = String(w.slot || w.id).toUpperCase();
          const sm = document.createElement('small');
          sm.textContent = w.name || '';
          b.append(nm, sm);
          b.onclick = (e) => { e.stopPropagation(); if (!busy && st.mode !== 'idle') switchGun(w.id); };
          tabsEl.appendChild(b);
        }
      }
    }
    tabsEl.classList.toggle('on', shown);
  }

  function renderPanel() {
    ensureUI();
    if (st.mode === 'idle') { root.hidden = true; if (menuEl) menuEl.classList.remove('zoom-open'); return; }
    root.hidden = false;
    if (menuEl) menuEl.classList.add('zoom-open');
    chipsEl.replaceChildren();
    chipsEl.classList.toggle('busy', busy);
    let title = '', sub = '', mono = false, items = null, makeChip = null;
    if (st.kind === 'gun') {
      const gunId = st.gunId;
      title = opts.getWeaponName ? opts.getWeaponName(gunId) : String(gunId || '').toUpperCase();
      sub = 'SKINS YOU OWN';
      items = (opts.getWeaponSkins && opts.getWeaponSkins(gunId)) || [];
      makeChip = (it) => chip({
        img: it.img || null, name: it.name, sub: it.sub || 'FINISH', sel: it.current,
        onClick: async () => {
          if (busy) return;
          busy = true; renderPanel();
          try { await opts.onSkin(gunId, it.id); } catch (e) { console.warn('[lobby zoom] skin swap failed', e); }
          busy = false; if (st.mode !== 'idle') renderPanel();
        },
      });
    } else if (st.kind === 'car') {
      title = 'TURNTABLE';
      sub = 'PAINT';
      items = (opts.getCarChoices && opts.getCarChoices()) || [];
      makeChip = (it) => chip({
        swatch: it.swatch || null, name: it.name, sub: 'PAINT', sel: it.current,
        onClick: () => {
          if (busy) return;
          try { opts.onCarSkin(it.id); } catch (e) { console.warn('[lobby zoom] car paint failed', e); }
          renderPanel();
        },
      });
    } else if (st.kind === 'pet') {
      title = 'PET';
      sub = 'COMPANION';
      items = (opts.getPetChoices && opts.getPetChoices()) || [];
      makeChip = (it) => chip({
        img: it.img || null, name: it.name, sub: 'LOBBY PET', sel: it.current,
        onClick: async () => {
          if (busy) return;
          busy = true; renderPanel();
          try { await opts.onPet(it.id); } catch (e) { console.warn('[lobby zoom] pet swap failed', e); }
          busy = false; if (st.mode !== 'idle') renderPanel();
        },
      });
    } else if (st.kind === 'badge') {
      const info = (opts.getBadgeInfo && opts.getBadgeInfo()) || { label: 'BRONZE', mode: '' };
      title = info.label;
      sub = 'RANK' + (info.mode ? ' · ' + info.mode : '');
      mono = true;
    }
    titleEl.textContent = title;
    subEl.textContent = sub;
    titleEl.classList.toggle('lz-mono', mono);
    renderTabs();
    if (items && makeChip) {
      for (const it of items) chipsEl.appendChild(makeChip(it));
    }
    chipsEl.classList.toggle('empty', !(items && items.length));
  }

  // ---------- picking ----------
  function collectTargets() {
    const list = [];
    const guns = (opts.getRackGuns && opts.getRackGuns()) || [];
    for (const g of guns) if (g && g.pivot) list.push({ kind: 'gun', id: g.id, obj: g.pivot });
    const badge = opts.getBadge && opts.getBadge();
    if (badge) list.push({ kind: 'badge', id: null, obj: badge });
    const pet = opts.getPet && opts.getPet();
    if (pet) list.push({ kind: 'pet', id: null, obj: pet });
    const chr = opts.getChar && opts.getChar();
    if (chr) list.push({ kind: 'char', id: null, obj: chr });
    const car = opts.getCar && opts.getCar();
    if (car) list.push({ kind: 'car', id: null, obj: car });
    return list;
  }

  function hitMargin(kind) {
    return kind === 'gun' ? HIT_GUN : kind === 'badge' ? HIT_BADGE : kind === 'pet' ? HIT_PET : kind === 'char' ? HIT_CHAR : HIT_CAR;
  }

  // World AABB of an item. A pet carries its sized lobby box (userData.lobbyBox)
  // so neither picking nor framing has to skin-iterate a big pet mesh.
  function objectBox(obj, out) {
    const lb = obj.userData && obj.userData.lobbyBox;
    if (lb) {
      out.makeEmpty();
      for (let i = 0; i < 8; i++) {
        relV.set((i & 1) ? lb.hx : -lb.hx, (i & 2) ? lb.y1 : lb.y0, (i & 4) ? lb.hz : -lb.hz).applyMatrix4(obj.matrixWorld);
        out.expandByPoint(relV);
      }
      return out;
    }
    return out.setFromObject(obj);
  }

  function pickAt(clientX, clientY) {
    const cam = opts.getCam && opts.getCam();
    if (!cam) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, cam);
    const ray = raycaster.ray;
    let best = null, bestScore = Infinity;
    for (const t of collectTargets()) {
      if (t.obj.updateMatrixWorld) t.obj.updateMatrixWorld(true);
      objectBox(t.obj, box);
      if (box.isEmpty()) continue;
      box.expandByVector(hitMargin(t.kind));
      if (!ray.intersectBox(box, rayHit)) continue;
      box.getCenter(center);
      // Closest item centre to the tap ray: generous boxes on the stacked rack
      // guns can overlap slightly, and this still picks the one tapped.
      const score = ray.distanceSqToPoint(center);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    return best;
  }

  // ---------- camera framing ----------
  // Part boxes of the item in the item's own space: tighter than one world AABB
  // for a rotated car or a rifle, and exact for skinned pets (a skinned mesh
  // box is its posed mesh box in its own space). Cached per object identity.
  function collectLocalPoints(obj) {
    if (framePtsOwner === obj && framePts.length) return framePts;
    framePts.length = 0;
    framePtsOwner = obj;
    const lb = obj.userData && obj.userData.lobbyBox;
    if (lb) {
      for (let i = 0; i < 8; i++) {
        framePts.push(new THREE.Vector3(
          (i & 1) ? lb.hx : -lb.hx,
          (i & 2) ? lb.y1 : lb.y0,
          (i & 4) ? lb.hz : -lb.hz,
        ));
      }
      return framePts;
    }
    const invObj = new THREE.Matrix4().copy(obj.matrixWorld).invert();
    const relM = new THREE.Matrix4();
    const corner = new THREE.Vector3();
    obj.traverse((o) => {
      if (!o.isMesh && !o.isSprite) return;
      if (!o.geometry) return;
      let bb = null;
      if (o.isSkinnedMesh) {
        if (o.boundingBox === null) o.computeBoundingBox();
        bb = o.boundingBox;
      } else if (o.geometry.attributes && o.geometry.attributes.position) {
        if (o.geometry.boundingBox === null) o.geometry.computeBoundingBox();
        bb = o.geometry.boundingBox;
      }
      if (!bb || bb.isEmpty()) return;
      relM.multiplyMatrices(invObj, o.matrixWorld);
      for (let i = 0; i < 8; i++) {
        corner.set(
          (i & 1) ? bb.max.x : bb.min.x,
          (i & 2) ? bb.max.y : bb.min.y,
          (i & 4) ? bb.max.z : bb.min.z,
        ).applyMatrix4(relM);
        framePts.push(corner.clone());
      }
    });
    return framePts;
  }

  // Solve the close-up pose for `target` into st.to*. Returns false when the
  // item has no measurable geometry. For the car this is called again every
  // frame while held, so the turn of the turntable stays framed.
  function computeFrame(target) {
    const cam = opts.getCam && opts.getCam();
    const aspect = cam ? (cam.aspect || 1) : 1;
    const kind = target.kind;
    const obj = target.obj;
    if (!obj) return false;
    if (obj.updateMatrixWorld) obj.updateMatrixWorld(true);

    if (kind === 'badge') {
      // The approved shield close-up: the first pass's numbers, untouched.
      box.setFromObject(obj);
      if (box.isEmpty()) return false;
      box.getCenter(center);
      box.getSize(size);
      const dir = DIR_BADGE;
      const halfW = Math.max(size.x, size.z) * 0.5;
      const halfH = size.y * 0.5;
      const fov = aspect < 0.85 ? PORTRAIT_FOV : ZOOM_FOV;
      const tan = Math.tan((fov * Math.PI) / 360);
      const distH = halfW / (tan * Math.max(0.35, aspect));
      const distV = halfH / tan;
      const depth = halfW * Math.abs(dir.z) + halfH * Math.abs(dir.y);
      const dist = Math.max(0.7, Math.max(distH, distV) * FIT_PAD_BADGE + depth * 0.3 + 0.08);
      st.tox = center.x + dir.x * dist;
      st.toy = center.y + dir.y * dist;
      st.toz = center.z + dir.z * dist;
      st.totx = center.x;
      st.toty = center.y;
      st.totz = center.z;
      st.tofov = fov;
      st.toupx = 0; st.toupy = 1; st.toupz = 0;
      return true;
    }

    const pts = collectLocalPoints(obj);
    if (!pts.length) return false;
    const mw = obj.matrixWorld;
    // world box of the part points (center is the aim point)
    box.makeEmpty();
    for (let i = 0; i < pts.length; i++) {
      relV.copy(pts[i]).applyMatrix4(mw);
      box.expandByPoint(relV);
    }
    if (box.isEmpty()) return false;
    box.getCenter(center);
    box.getSize(size);

    let fill;
    if (kind === 'gun') { dirV.copy(DIR_GUN); fill = FILL_GUN; }
    else if (kind === 'car') { dirV.copy(DIR_CAR); fill = FILL_CAR; }
    else { dirV.copy(DIR_PET); fill = FILL_PET; }
    const portrait = aspect < 0.85;
    const fov = portrait ? PORTRAIT_FOV : ZOOM_FOV;

    // Screen-up hint: landscape keeps world up; on a portrait phone a rack gun
    // is stood along the tall screen axis so the shot is one gun, not three.
    if (kind === 'gun' && portrait) {
      // longest local axis of the gun (AK / AWM: z, M4: x), laid flat
      let lx = -Infinity, ly = -Infinity, lz = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x > lx) lx = p.x; if (-p.x > lx) lx = -p.x;
        if (p.y > ly) ly = p.y; if (-p.y > ly) ly = -p.y;
        if (p.z > lz) lz = p.z; if (-p.z > lz) lz = -p.z;
      }
      if (lx >= ly && lx >= lz) gunAxis.set(1, 0, 0);
      else if (lz >= ly) gunAxis.set(0, 0, 1);
      else gunAxis.set(0, 1, 0);
      gunAxis.transformDirection(mw);
      gunAxis.y = 0;
      if (gunAxis.lengthSq() < 1e-5) gunAxis.set(1, 0, 0);
      gunAxis.normalize();
      if (gunAxis.x < 0) gunAxis.multiplyScalar(-1); // same world up-line for every gun
      upHint.copy(gunAxis);
    } else {
      upHint.copy(WORLD_UP);
    }
    rightV.crossVectors(upHint, dirV);
    if (rightV.lengthSq() < 1e-6) rightV.crossVectors(WORLD_UP, dirV);
    rightV.normalize();
    upV.crossVectors(dirV, rightV).normalize();

    const tanV = Math.tan((fov * Math.PI) / 360);
    const tanH = tanV * Math.max(0.05, aspect);
    let dist = 0.2, maxPz = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      relV.copy(pts[i]).applyMatrix4(mw).sub(center);
      const px = Math.abs(relV.dot(rightV));
      const py = Math.abs(relV.dot(upV));
      const pz = relV.dot(dirV);
      if (pz > maxPz) maxPz = pz;
      // each corner inside `fill` of the frame at its own depth
      const need = Math.max(px / (tanH * fill), py / (tanV * fill)) + pz;
      if (need > dist) dist = need;
    }
    dist = Math.max(dist, maxPz + NEAR_CLEARANCE);
    const bias = AIM_BIAS * dist * tanV;
    const ax = center.x - upV.x * bias;
    const ay = center.y - upV.y * bias;
    const az = center.z - upV.z * bias;
    st.tox = ax + dirV.x * dist;
    st.toy = ay + dirV.y * dist;
    st.toz = az + dirV.z * dist;
    st.totx = ax;
    st.toty = ay;
    st.totz = az;
    st.tofov = fov;
    st.toupx = upV.x; st.toupy = upV.y; st.toupz = upV.z;
    return true;
  }

  function captureFromCam() {
    const cam = opts.getCam && opts.getCam();
    if (!cam) return false;
    st.fx = cam.position.x; st.fy = cam.position.y; st.fz = cam.position.z;
    cam.getWorldDirection(lookTmp);
    st.ftx = st.fx + lookTmp.x * 4;
    st.fty = st.fy + lookTmp.y * 4;
    st.ftz = st.fz + lookTmp.z * 4;
    st.ffov = cam.fov;
    st.fupx = cam.up.x; st.fupy = cam.up.y; st.fupz = cam.up.z;
    return true;
  }

  function startZoom(target) {
    const stage = opts.getStage && opts.getStage();
    if (!stage) return false;
    if (!captureFromCam()) return false;
    if (!computeFrame(target)) return false;
    st.kind = target.kind;
    st.gunId = target.kind === 'gun' ? target.id : null;
    st.obj = target.obj;
    st.t = 0;
    st.mode = 'flying';
    busy = false;
    camOverride.active = true;
    camOverride.x = st.fx; camOverride.y = st.fy; camOverride.z = st.fz;
    camOverride.tx = st.ftx; camOverride.ty = st.fty; camOverride.tz = st.ftz;
    camOverride.fov = st.ffov;
    camOverride.spin = st.kind === 'car' ? CAR_SPIN_SPEED : DEFAULT_SPIN;
    camOverride.upx = st.fupx; camOverride.upy = st.fupy; camOverride.upz = st.fupz;
    renderPanel();
    return true;
  }

  // Switch the rack target while already zoomed (the AK47 / M4A1 / AWM tabs).
  function switchGun(id) {
    if (st.kind !== 'gun' || st.gunId === id || st.mode === 'idle') return false;
    const guns = (opts.getRackGuns && opts.getRackGuns()) || [];
    const g = guns.find((x) => x && x.id === id && x.pivot);
    if (!g) return false;
    // fly from wherever the camera is now (even mid fly-in)
    st.fx = camOverride.x; st.fy = camOverride.y; st.fz = camOverride.z;
    st.ftx = camOverride.tx; st.fty = camOverride.ty; st.ftz = camOverride.tz;
    st.ffov = camOverride.fov;
    st.fupx = camOverride.upx; st.fupy = camOverride.upy; st.fupz = camOverride.upz;
    framePtsOwner = null;
    if (!computeFrame({ kind: 'gun', id, obj: g.pivot })) return false;
    st.gunId = id;
    st.obj = g.pivot;
    st.t = 0;
    st.mode = 'flying';
    busy = false;
    camOverride.spin = DEFAULT_SPIN;
    renderPanel();
    return true;
  }

  function endNow() {
    st.mode = 'idle';
    st.kind = null;
    st.gunId = null;
    st.obj = null;
    busy = false;
    camOverride.active = false;
    camOverride.spin = DEFAULT_SPIN;
    camOverride.upx = 0; camOverride.upy = 1; camOverride.upz = 0;
    if (root) root.hidden = true;
    if (menuEl) menuEl.classList.remove('zoom-open');
  }

  function back() {
    if (st.mode === 'idle' || st.mode === 'back') return;
    // Fly back from wherever the camera is now (even mid fly-in or mid tab switch).
    st.fx = camOverride.x; st.fy = camOverride.y; st.fz = camOverride.z;
    st.ftx = camOverride.tx; st.fty = camOverride.ty; st.ftz = camOverride.tz;
    st.ffov = camOverride.fov;
    st.fupx = camOverride.upx; st.fupy = camOverride.upy; st.fupz = camOverride.upz;
    const cam = opts.getCam && opts.getCam();
    const stage = opts.getStage && opts.getStage();
    if (stage && stage.basePose && cam) {
      stage.basePose(cam, pose);
      st.tox = pose.x; st.toy = pose.y; st.toz = pose.z;
      st.totx = pose.tx; st.toty = pose.ty; st.totz = pose.tz;
      st.tofov = pose.fov;
    } else {
      st.tox = 0; st.toy = 1.535; st.toz = 9.447; st.totx = 0; st.toty = 1.15; st.totz = 4.30; st.tofov = 80;
    }
    st.toupx = 0; st.toupy = 1; st.toupz = 0;
    st.t = 0;
    st.mode = 'back';
    busy = false;
    if (root) root.hidden = true;
    if (menuEl) menuEl.classList.remove('zoom-open');
  }

  function cancel() {
    if (st.mode !== 'idle') endNow();
  }

  function refresh() {
    if (st.mode !== 'idle') renderPanel();
  }

  // ---------- per-frame ----------
  function frame(dt) {
    if (st.mode === 'idle') { camOverride.active = false; return camOverride; }
    if (opts.isBlocked && opts.isBlocked()) { endNow(); return camOverride; }
    if (st.mode === 'hold' && st.kind === 'car' && st.obj) {
      // The turntable keeps turning slowly, so the car's fit is re-solved here
      // and the camera eases to it: the whole car stays lengthwise in frame.
      if (computeFrame({ kind: 'car', id: null, obj: st.obj })) {
        const a = 1 - Math.exp(-6 * dt);
        camOverride.x += (st.tox - camOverride.x) * a;
        camOverride.y += (st.toy - camOverride.y) * a;
        camOverride.z += (st.toz - camOverride.z) * a;
        camOverride.tx += (st.totx - camOverride.tx) * a;
        camOverride.ty += (st.toty - camOverride.ty) * a;
        camOverride.tz += (st.totz - camOverride.tz) * a;
        camOverride.fov = st.tofov;
        camOverride.upx = st.toupx; camOverride.upy = st.toupy; camOverride.upz = st.toupz;
        camOverride.spin = CAR_SPIN_SPEED;
        camOverride.active = true;
        return camOverride;
      }
    }
    if (st.mode === 'back') {
      // Keep the fly-back target locked to the exact base numbers each frame
      // (idle yaw drift and portrait radius come from the stage's own rig).
      const cam = opts.getCam && opts.getCam();
      const stage = opts.getStage && opts.getStage();
      if (stage && stage.basePose && cam) {
        stage.basePose(cam, pose);
        st.tox = pose.x; st.toy = pose.y; st.toz = pose.z;
        st.totx = pose.tx; st.toty = pose.ty; st.totz = pose.tz;
        st.tofov = pose.fov;
      }
    }
    st.t += dt;
    const raw = st.t >= FLY_SECONDS ? 1 : st.t / FLY_SECONDS;
    const k = easeInOut(raw);
    camOverride.x = st.fx + (st.tox - st.fx) * k;
    camOverride.y = st.fy + (st.toy - st.fy) * k;
    camOverride.z = st.fz + (st.toz - st.fz) * k;
    camOverride.tx = st.ftx + (st.totx - st.ftx) * k;
    camOverride.ty = st.fty + (st.toty - st.fty) * k;
    camOverride.tz = st.ftz + (st.totz - st.ftz) * k;
    camOverride.fov = st.ffov + (st.tofov - st.ffov) * k;
    // camera up eases on the same clock (the rolled portrait gun view)
    let ux = st.fupx + (st.toupx - st.fupx) * k;
    let uy = st.fupy + (st.toupy - st.fupy) * k;
    let uz = st.fupz + (st.toupz - st.fupz) * k;
    const ul = Math.hypot(ux, uy, uz) || 1;
    camOverride.upx = ux / ul; camOverride.upy = uy / ul; camOverride.upz = uz / ul;
    camOverride.spin = st.kind === 'car' ? CAR_SPIN_SPEED : DEFAULT_SPIN;
    camOverride.active = true;
    if (raw >= 1) {
      if (st.mode === 'flying') {
        st.mode = 'hold';
      } else if (st.mode === 'back') {
        endNow();
      }
    }
    return camOverride;
  }

  // ---------- pointer tap handling ----------
  let downId = null, downX = 0, downY = 0, downT = 0, downTarget = null;

  function onDown(e) {
    if (e.isPrimary === false) return;
    downId = e.pointerId;
    downX = e.clientX; downY = e.clientY;
    downT = performance.now();
    downTarget = e.target;
  }

  function onUp(e) {
    if (downId === null || e.pointerId !== downId) return;
    const dx = e.clientX - downX, dy = e.clientY - downY;
    const tap = Math.hypot(dx, dy) <= 14 && performance.now() - downT < 900;
    const target = downTarget;
    downId = null;
    if (!tap) return;
    if (st.mode !== 'idle') {
      if (target === canvas) back();
      return;
    }
    if (target !== canvas) return;
    if (opts.isBlocked && opts.isBlocked()) return;
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) {
      // tapping the pet or the operative opens the animation wheel (main.js)
      if ((hit.kind === 'pet' || hit.kind === 'char') && opts.onOpenWheel) { opts.onOpenWheel(hit.kind === 'pet' ? 'pet' : 'dance'); return; }
      startZoom(hit);
    }
  }

  function onCancel(e) {
    if (downId !== null && e.pointerId === downId) downId = null;
  }

  // ---------- ?zoom= debug/test entry ----------
  function debugFocus(query) {
    const key = String(query || '').toLowerCase().trim();
    if (!key || key === '0' || key === 'off') return;
    const gunMatch = /^(?:gun|weapon|rack)[_ -]?([123])$/.exec(key);
    let tries = 0;
    const tryNow = () => {
      // wait for the first lobby frame to place the menu camera before framing
      const cam0 = opts.getCam && opts.getCam();
      if (!cam0 || cam0.position.lengthSq() < 1e-4) return false;
      const guns = (opts.getRackGuns && opts.getRackGuns()) || [];
      let target = null;
      if (key === 'car') {
        const c = opts.getCar && opts.getCar();
        if (c) target = { kind: 'car', id: null, obj: c };
      } else if (key === 'pet') {
        const p = opts.getPet && opts.getPet();
        if (p) target = { kind: 'pet', id: null, obj: p };
      } else if (key === 'badge' || key === 'shield' || key === 'rank') {
        const b = opts.getBadge && opts.getBadge();
        if (b) target = { kind: 'badge', id: null, obj: b };
      } else if (gunMatch) {
        const g = guns[+gunMatch[1] - 1] || guns.find((x) => x.id === key);
        if (g) target = { kind: 'gun', id: g.id, obj: g.pivot };
      } else {
        const g = guns.find((x) => x.id === key);
        if (g) target = { kind: 'gun', id: g.id, obj: g.pivot };
      }
      if (target && startZoom(target)) return true;
      return false;
    };
    const tick = () => {
      if (tryNow()) return;
      tries++;
      if (tries < 180 && typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
    else tick();
  }

  ensureUI();
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onCancel, { passive: true });

  return {
    frame,
    refresh,
    cancel,
    back,
    debugFocus,
    openPet() {
      const pet = opts.getPet && opts.getPet();
      if (!pet) return false;
      if (st.mode !== 'idle') endNow();
      return startZoom({ kind: 'pet', id: null, obj: pet });
    },
    pickAt,
    switchGun,
    get active() { return st.mode !== 'idle'; },
    get state() { return { mode: st.mode, kind: st.kind, gunId: st.gunId }; },
    get override() { return camOverride; },
  };
}
