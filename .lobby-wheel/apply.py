#!/usr/bin/env python3
"""Build 125 lobby animation wheel landing script.

Modes: open (claim OPEN) | code (write new files + patch) | close (claim CLOSED + thoughts).
Run from the repository root (the one-shot workflow calls it three times).
"""
import os
import sys

MODE = sys.argv[1] if len(sys.argv) > 1 else 'code'

D = 'editor/builds/125-finished-game-v15-audio'
CLAIM = "don't step on me .MD"
THOUGHTS = 'thoughts.md'

# ---------------------------------------------------------------- icons (SVG)

def paw(cx=32, cy=36, s=1.0, fill='#f6ead0'):
    return (
        f'<g transform="translate({cx} {cy}) scale({s})" fill="{fill}" stroke="none">'
        '<path d="M0 14c-10 0-16-6-16-14 0-6 6-11 16-11s16 5 16 11c0 8-6 14-16 14z"/>'
        '<ellipse cx="-18" cy="-13" rx="6.5" ry="8.5"/>'
        '<ellipse cx="-6.5" cy="-24" rx="6.5" ry="8.5"/>'
        '<ellipse cx="6.5" cy="-24" rx="6.5" ry="8.5"/>'
        '<ellipse cx="18" cy="-13" rx="6.5" ry="8.5"/>'
        '</g>'
    )

def svg(inner):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" '
        'stroke="#f6ead0" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">'
        + inner + '</svg>\n'
    )

ACC = '#f2b45c'
BLU = '#7dd3fc'

ICONS = {}
ICONS['paw.svg'] = svg(paw(32, 38, 1.0))
ICONS['walk.svg'] = svg(
    paw(20, 28, 0.5) + paw(44, 46, 0.5)
    + f'<path d="M28 12l-6-4M50 54l6 4" stroke="{BLU}" stroke-dasharray="2 4"/>'
)
ICONS['run.svg'] = svg(
    paw(39, 36, 0.72)
    + f'<path d="M4 24h18M2 34h14M6 44h18" stroke="{BLU}" stroke-width="3.4"/>'
)
ICONS['sniff.svg'] = svg(
    '<path d="M22 24c1-8 9-13 16-9 6 3 7 10 3 15l-9 10c-4 4-10 2-11-3-1-4 0-9 1-13z"/>'
    '<path d="M26 35c3-1 6 0 8 2"/><circle cx="32" cy="25" r="3" fill="#f6ead0" stroke="none"/>'
    + f'<path d="M8 18c4-5 10-1 6 3-2 3-7 1-4-2M15 8c5-5 11-1 7 3" stroke="{ACC}"/>'
)
ICONS['bark.svg'] = svg(
    '<path d="M10 24l20-10v28L10 32z" fill="#f6ead0" stroke="#f6ead0"/>'
    + f'<path d="M38 22c5 5 5 15 0 20M44 15c9 9 9 25 0 34M50 8c13 13 13 35 0 48" stroke="{ACC}" stroke-width="3.4"/>'
    + paw(20, 28, 0.34, '#2b3346')
)
ICONS['attack.svg'] = svg(
    paw(32, 40, 0.62)
    + f'<path d="M8 8l14 18M22 6l12 20M38 6l11 19" stroke="{ACC}" stroke-width="3.6"/>'
)
ICONS['laydown.svg'] = svg(
    f'<path d="M6 50h52" stroke="{BLU}"/>'
    '<path d="M12 48c0-11 9-18 22-18 8 0 15 4 19 10l5 8"/>'
    '<circle cx="50" cy="40" r="7"/><path d="M47 40h5M56 35l4-3"/>'
    '<path d="M14 48c-5 0-7-3-5-7"/>'
)
ICONS['restless.svg'] = svg(
    paw(32, 36, 0.62)
    + f'<path d="M8 12l6 8-6 5 6 8M56 12l-6 8 6 5-6 8" stroke="{ACC}" stroke-width="3.2"/>'
)
ICONS['ready.svg'] = svg(
    paw(32, 44, 0.62)
    + f'<path d="M32 6v18M24 14l8-8 8 8" stroke="{BLU}" stroke-width="3.6"/>'
)
ICONS['hit.svg'] = svg(
    paw(32, 34, 0.5)
    + f'<path d="M32 4l4 11 11-4-4 11 11 4-11 4 4 11-11-4-4 11-4-11-11 4 4-11-11-4 11-4-4-11 11 4z" stroke="{ACC}" stroke-width="2.6"/>'
)
ICONS['getup.svg'] = svg(
    f'<path d="M8 54h48" stroke="{BLU}"/>'
    + f'<path d="M32 48V18M22 28l10-10 10 10" stroke="{ACC}" stroke-width="4"/>'
    + paw(32, 45, 0.42)
)
ICONS['die.svg'] = svg(
    f'<path d="M6 54h52" stroke="{BLU}"/>'
    + '<g transform="rotate(-18 32 38)">' + paw(32, 40, 0.56) + '</g>'
    + f'<path d="M12 18l9 9M21 18l-9 9" stroke="{ACC}" stroke-width="3.4"/>'
)
ICONS['idle.svg'] = svg(
    f'<circle cx="32" cy="32" r="26" stroke="{BLU}" stroke-dasharray="3 5"/>'
    + paw(32, 36, 0.56)
)
ICONS['wiggle.svg'] = svg(
    paw(32, 34, 0.58)
    + f'<path d="M8 20c4 4 4 8 0 12s-4 8 0 12M56 20c-4 4-4 8 0 12s4 8 0 12" stroke="{ACC}" stroke-width="3.2"/>'
)
ICONS['hop.svg'] = svg(
    paw(32, 24, 0.5)
    + f'<path d="M8 54c6-24 42-24 48 0" stroke="{BLU}" stroke-dasharray="3 5"/>'
    + f'<path d="M50 48l6 4 2-7" stroke="{BLU}" stroke-width="3.4"/>'
)
ICONS['spin.svg'] = svg(
    paw(32, 34, 0.48)
    + f'<path d="M51 22a22 22 0 1 1-9-12" stroke="{BLU}" stroke-width="3.6"/>'
    + f'<path d="M43 4l3 10-10-3z" fill="{BLU}" stroke="none"/>'
)
ICONS['shake.svg'] = svg(
    paw(32, 34, 0.48)
    + f'<path d="M8 18c4 8 4 20 0 28M16 23c3 6 3 12 0 18M56 18c-4 8-4 20 0 28M48 23c-3 6-3 12 0 18" stroke="{ACC}" stroke-width="3.2"/>'
)
ICONS['bow.svg'] = svg(
    paw(32, 24, 0.5)
    + f'<path d="M10 24c12 24 32 24 44 0" stroke="{BLU}" stroke-width="3.6"/>'
    + f'<path d="M45 44l9-3-2-9" stroke="{BLU}" stroke-width="3.4"/>'
)
ICONS['bounce.svg'] = svg(
    paw(32, 24, 0.5)
    + f'<path d="M16 54l16-10 16 10M20 44l12-7 12 7" stroke="{ACC}" stroke-width="3.4"/>'
)
# Muse dance icons (BAY_DANCE_IDS already have their own emote-*.webp images)
ICONS['muse-step_hip_hop.svg'] = svg(
    '<path d="M18 42c0 7 5 11 12 11h12c5 0 8-3 8-8v-8c0-4-2-6-6-6H28l-2-10h-8l2 13z" fill="#f6ead0" stroke="none"/>'
    + f'<path d="M46 9v14M46 9c5 0 8 2 9 6" stroke="{ACC}" stroke-width="3.2"/>'
    + f'<circle cx="42" cy="26" r="4" fill="{ACC}" stroke="none"/>'
)
ICONS['muse-chicken.svg'] = svg(
    '<circle cx="29" cy="35" r="15"/>'
    + f'<path d="M22 21c0-7 4-7 4-2 1-7 5-7 4 0 2-5 6-3 3 3" fill="{ACC}" stroke="none"/>'
    + f'<path d="M43 35l11 4-11 4z" fill="{ACC}" stroke="none"/>'
    + '<circle cx="35" cy="30" r="2.4" fill="#f6ead0" stroke="none"/>'
    + f'<path d="M22 56v4M36 56v4" stroke="{ACC}" stroke-width="3"/>'
)
ICONS['muse-twist.svg'] = svg(
    f'<path d="M10 24c8-13 34-13 42 0" stroke="{BLU}" stroke-width="3.6"/>'
    + f'<path d="M44 16l8 7-2-10" stroke="{BLU}" stroke-width="3.2"/>'
    + f'<path d="M54 42c-8 13-34 13-42 0" stroke="{ACC}" stroke-width="3.6"/>'
    + f'<path d="M20 50l-8-7 2 10" stroke="{ACC}" stroke-width="3.2"/>'
    + f'<path d="M32 12v40" stroke="{BLU}" stroke-dasharray="2 4"/>'
)
ICONS['muse-ymca.svg'] = svg(
    '<circle cx="32" cy="13" r="6"/>'
    '<path d="M32 19v19M32 24L17 9M32 24l15-15M32 38L22 56M32 38l10 18" stroke-width="3.4"/>'
)
ICONS['muse-macarena.svg'] = svg(
    '<circle cx="25" cy="15" r="6"/>'
    '<path d="M25 21v19M25 25L7 21M25 25l19-4M25 40l-8 15M25 40l11 13" stroke-width="3.4"/>'
    + f'<path d="M51 9v14M51 9c4 0 6 2 7 5" stroke="{ACC}" stroke-width="3.2"/>'
    + f'<circle cx="48" cy="26" r="3.5" fill="{ACC}" stroke="none"/>'
)

# ---------------------------------------------------------------- new module

WHEEL_JS = open(os.path.join(os.path.dirname(__file__), 'lobby-wheel.js'), encoding='utf-8').read()

# ---------------------------------------------------------------- patches

def patch_main():
    p = os.path.join(D, 'main.js')
    s = open(p, encoding='utf-8').read()

    def rep(old, new, count=1):
        c = s.count(old)
        assert c == count, ('main.js anchor count %d != %d for: %r' % (c, count, old[:90]))
        return s.replace(old, new, count)

    # 1) import the wheel module
    s = rep(
        "import { createLobbyZoom } from './lobby-zoom.js';\n",
        "import { createLobbyZoom } from './lobby-zoom.js';\n"
        "import { createLobbyWheel } from './lobby-wheel.js';\n",
    )
    # 2) wheel handle next to the zoom handle
    s = rep(
        "let lobbyZoom = null;\n",
        "let lobbyZoom = null;\nlet lobbyWheel = null;\n",
    )
    # 3) close the wheel when a match starts / menu rebuilds
    s = rep(
        "function startMatch(deployByAir = false) {\n  clearTimeout(G._menuT);\n  if (lobbyZoom) lobbyZoom.cancel();\n",
        "function startMatch(deployByAir = false) {\n  clearTimeout(G._menuT);\n  if (lobbyWheel) lobbyWheel.close();\n  if (lobbyZoom) lobbyZoom.cancel();\n",
    )
    s = rep(
        "function menuScene() {\n  if (lobbyZoom) lobbyZoom.cancel();\n",
        "function menuScene() {\n  if (lobbyWheel) lobbyWheel.close();\n  if (lobbyZoom) lobbyZoom.cancel();\n",
    )
    # 4) pet rebuild clears the old mixer; new pet gets its animation rig
    s = rep(
        "function refreshLobbyPet() {\n"
        "  if (!lobby.scene) return;\n"
        "  if (lobby.pet) { lobby.pet.removeFromParent(); lobby.pet = null; }\n",
        "function refreshLobbyPet() {\n"
        "  if (!lobby.scene) return;\n"
        "  if (lobby.petAnim) { if (lobby.petAnim.mixer) lobby.petAnim.mixer.stopAllAction(); lobby.petAnim = null; }\n"
        "  if (lobby.pet) { lobby.pet.removeFromParent(); lobby.pet = null; }\n",
    )
    s = rep(
        "    lobby.scene.add(pet);\n"
        "    lobby.pet = pet; lobby.petBaseScale = pet.scale.clone();\n"
        "  }\n"
        "}\n",
        "    lobby.scene.add(pet);\n"
        "    lobby.pet = pet; lobby.petBaseScale = pet.scale.clone();\n"
        "    setupLobbyPetAnim(pet, petDef.model, inner, norm);\n"
        "  }\n"
        "}\n",
    )
    # 5) operative pick box + dance-finished return to idle
    s = rep(
        "  lobby.char.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });\n"
        "  playAnim(lobby.char, idleClip());\n",
        "  lobby.char.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });\n"
        "  // generous pick box for the lobby-wheel tap on the operative (w x h x d)\n"
        "  lobby.char.group.userData.lobbyBox = { hx: 0.42, y0: 0, y1: 1.82, hz: 0.42 };\n"
        "  // a chosen lobby dance plays one full cycle, then the operative settles back to idle\n"
        "  lobby.char.mixer.addEventListener('finished', (e) => {\n"
        "    if (!lobby.char || !e.action) return;\n"
        "    if (lobby.char.current && lobby.char.current.startsWith('dance:') && e.action === lobby.char.actions[lobby.char.current]) {\n"
        "      playAnim(lobby.char, idleClip());\n"
        "    }\n"
        "  });\n"
        "  playAnim(lobby.char, idleClip());\n",
    )
    # 6) tick the pet animation rig each lobby frame
    s = rep(
        "function lobbyFrame(dt) {\n"
        "  if (lobby.stage) {\n"
        "    const zoom = lobbyZoom ? lobbyZoom.frame(dt) : null;\n",
        "function lobbyFrame(dt) {\n"
        "  if (lobby.stage) {\n"
        "    stepLobbyPetAnim(dt);\n"
        "    const zoom = lobbyZoom ? lobbyZoom.frame(dt) : null;\n",
    )
    # 7) helper block before createLobbyZoom
    helpers = r'''
// ---- lobby animation wheel: pet idle clips + player/pet pick wheels (2026-12-28) ----
// Fares: pets do a random animation from what the game already has every ~30 s
// (once, then back to idle), tapping the pet or the operative opens a radial
// icon-only wheel (max 12 slices, close button in the middle), a slice makes
// them perform it, and the pet wheel keeps a small PETS button for swapping.
const LOBBY_WHEEL_ICON = 'builds/125-finished-game-v15-audio/icons/wheel/';
const LOBBY_PET_MOVES = [
  ['hop', 'Hop'], ['spin', 'Spin'], ['shake', 'Shake'],
  ['wiggle', 'Wiggle'], ['bow', 'Bow'], ['bounce', 'Bounce'],
];
const LOBBY_PET_MOVE_DUR = { hop: 1.45, spin: 1.5, shake: 1.25, wiggle: 1.35, bow: 1.5, bounce: 1.35 };
function lobbyPetIconKey(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('walk')) return 'walk';
  if (n.includes('run')) return 'run';
  if (n.includes('sniff')) return 'sniff';
  if (n.includes('bark')) return 'bark';
  if (n.includes('attack') || n.includes('bite')) return 'attack';
  if (n.includes('lay') || n.includes('lie')) return 'laydown';
  if (n.includes('restless')) return 'restless';
  if (n.includes('ready')) return 'ready';
  if (n.includes('getup') || n.includes('get_up')) return 'getup';
  if (n.includes('hit')) return 'hit';
  if (n.includes('die') || n.includes('death')) return 'die';
  if (n.includes('idle')) return 'idle';
  if (n.includes('wiggle') || n.includes('dance')) return 'wiggle';
  return 'paw';
}
function lobbyPetClipLabel(name) {
  const raw = String(name || '').replace(/^[^|]*\|/, '').replace(/[A-Za-z0-9]+ALL_/i, '')
    .replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').trim();
  return raw || 'Idle';
}
function lobbyDanceEntries() {
  const out = [];
  for (const id of BAY_DANCE_IDS) {
    const meta = BAY_DANCE_ICONS[id];
    out.push({ id, kind: 'bay', name: meta ? meta[0] : id, icon: `builds/125-finished-game-v15-audio/icons/hud/emote-${id}.webp` });
  }
  for (const [id, name] of MUSE_DANCES) {
    out.push({ id, kind: 'muse', name, icon: `${LOBBY_WHEEL_ICON}muse-${id}.svg` });
  }
  return out.slice(0, 12); // Fares: 12 slices at most
}
function lobbyPetEntries() {
  return lobby.petAnim ? lobby.petAnim.entries.slice(0, 12) : [];
}
function resetLobbyPetInner(pa) {
  pa.inner.position.copy(pa.basePos);
  pa.inner.rotation.copy(pa.baseRot);
  pa.inner.scale.copy(pa.baseScale);
}
function stopLobbyPetAction(pa) {
  if (pa.activeAction) { pa.activeAction.stop(); pa.activeAction = null; }
  if (pa.baseAction) { pa.baseAction.enabled = true; pa.baseAction.setEffectiveWeight(1); pa.baseAction.play(); }
}
function setupLobbyPetAnim(pet, modelKey, inner, norm) {
  const gltf = A.gltf[modelKey];
  const rawClips = (gltf && gltf.animations) || [];
  const byName = new Map();
  for (const clip of rawClips) {
    if (!clip || !(clip.duration > 0) || /tpose|t_pose/i.test(clip.name || '')) continue;
    const key = String(clip.name || '');
    const prev = byName.get(key);
    if (!prev || clip.duration > prev.duration) byName.set(key, clip);
  }
  const unique = [...byName.values()];
  let baseClip = null, baseScore = -1;
  for (const clip of unique) {
    const n = String(clip.name || '').toLowerCase();
    let sc = -1;
    if (n.includes('idleenergetic')) sc = 10;
    else if (/_idle$/.test(n) || /hounds?idle/.test(n)) sc = 9;
    else if (n.includes('idle') && !n.includes('lay')) sc = 7;
    else if (n.includes('idle')) sc = 3;
    if (sc > baseScore) { baseScore = sc; baseClip = clip; }
  }
  if (!baseClip && unique.length === 1) baseClip = unique[0];
  const mixer = new THREE.AnimationMixer(inner);
  const actions = new Map();
  const actionFor = (clip) => {
    let a = actions.get(clip);
    if (!a) { a = mixer.clipAction(clip); actions.set(clip, a); }
    return a;
  };
  let baseAction = null;
  if (baseClip) {
    baseAction = actionFor(baseClip);
    baseAction.setLoop(THREE.LoopRepeat, Infinity);
    baseAction.clampWhenFinished = false;
    baseAction.play();
  }
  const entries = [];
  const clipEntries = unique.filter((c) => c !== baseClip).slice(0, 12).map((clip, i) => ({
    id: 'clip-' + i, kind: 'clip', clip, name: lobbyPetClipLabel(clip.name),
    icon: `${LOBBY_WHEEL_ICON}${lobbyPetIconKey(clip.name)}.svg`,
  }));
  for (const e of clipEntries) entries.push(e);
  if (entries.length < 8) {
    for (const [move, label] of LOBBY_PET_MOVES) {
      if (entries.length >= 8) break;
      entries.push({ id: 'move-' + move, kind: 'move', move, name: label, icon: `${LOBBY_WHEEL_ICON}${move}.svg` });
    }
  }
  const pa = {
    modelKey, mixer, actions, baseAction, baseClip, activeAction: null, move: null,
    inner, basePos: inner.position.clone(), baseRot: inner.rotation.clone(), baseScale: inner.scale.clone(),
    height: (pet.userData.lobbyBox && pet.userData.lobbyBox.y1) || 0.45,
    entries, timer: 25 + Math.random() * 15, lastId: null,
  };
  mixer.addEventListener('finished', (e) => {
    if (lobby.petAnim !== pa || pa.activeAction !== e.action) return;
    pa.activeAction = null;
    if (pa.baseAction) {
      pa.baseAction.enabled = true;
      pa.baseAction.play();
      pa.baseAction.crossFadeFrom(e.action, 0.28, false);
    } else {
      e.action.stop();
    }
    pa.timer = 25 + Math.random() * 15;
  });
  lobby.petAnim = pa;
}
function playLobbyPetClip(pa, entry) {
  if (pa.move) { pa.move = null; resetLobbyPetInner(pa); }
  if (pa.activeAction) { pa.activeAction.stop(); pa.activeAction = null; }
  const a = pa.actions.get(entry.clip) || pa.mixer.clipAction(entry.clip);
  pa.actions.set(entry.clip, a);
  a.reset();
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.enabled = true;
  a.setEffectiveTimeScale(1);
  a.setEffectiveWeight(1);
  a.play();
  if (pa.baseAction) a.crossFadeFrom(pa.baseAction, 0.2, false);
  pa.activeAction = a;
  pa.lastId = entry.id;
}
function startLobbyPetMove(pa, entry) {
  if (pa.activeAction) stopLobbyPetAction(pa);
  pa.move = { kind: entry.move, t: 0, dur: LOBBY_PET_MOVE_DUR[entry.move] || 1.4 };
  pa.lastId = entry.id;
}
function applyLobbyPetMove(pa, kind, u) {
  const inner = pa.inner, h = pa.height;
  let y = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1;
  if (kind === 'hop') {
    y = Math.abs(Math.sin(u * Math.PI * 2)) * h * 0.55;
    sy = 1 + Math.sin(u * Math.PI * 4) * 0.07;
  } else if (kind === 'spin') {
    ry = u * Math.PI * 2;
    y = Math.sin(u * Math.PI) * h * 0.22;
  } else if (kind === 'shake') {
    const k = 1 - u;
    rz = Math.sin(u * Math.PI * 8) * 0.2 * k;
    ry = Math.sin(u * Math.PI * 12) * 0.32 * k;
  } else if (kind === 'wiggle') {
    const k = 1 - u * 0.45;
    rz = Math.sin(u * Math.PI * 6) * 0.26 * k;
    ry = Math.sin(u * Math.PI * 6) * 0.24 * k;
  } else if (kind === 'bow') {
    rx = Math.sin(u * Math.PI) * 0.5;
    y = -Math.sin(u * Math.PI) * h * 0.06;
  } else if (kind === 'bounce') {
    sy = 1 + Math.sin(u * Math.PI * 3) * 0.18 * (1 - u * 0.35);
    sx = sz = 1 / Math.sqrt(Math.max(0.4, sy));
    y = Math.abs(Math.sin(u * Math.PI * 3)) * h * 0.16;
  }
  inner.position.set(pa.basePos.x, pa.basePos.y + y, pa.basePos.z);
  inner.rotation.set(pa.baseRot.x + rx, pa.baseRot.y + ry, pa.baseRot.z + rz);
  inner.scale.set(pa.baseScale.x * sx, pa.baseScale.y * sy, pa.baseScale.z * sz);
}
function playLobbyPetEntry(entry) {
  const pa = lobby.petAnim;
  if (!pa || !entry) return;
  if (entry.kind === 'move') startLobbyPetMove(pa, entry);
  else if (entry.kind === 'clip' && entry.clip) playLobbyPetClip(pa, entry);
  pa.timer = 25 + Math.random() * 15;
}
function triggerRandomLobbyPetAnim(pa) {
  const pool = pa.entries.filter((e) => e.id !== pa.lastId);
  if (!pool.length) return;
  playLobbyPetEntry(pool[Math.floor(Math.random() * pool.length)]);
}
function stepLobbyPetAnim(dt) {
  const pa = lobby.petAnim;
  if (!pa) return;
  pa.mixer.update(dt);
  if (pa.move) {
    pa.move.t += dt;
    const u = Math.min(1, pa.move.t / pa.move.dur);
    applyLobbyPetMove(pa, pa.move.kind, u);
    if (u >= 1) {
      pa.move = null;
      resetLobbyPetInner(pa);
      pa.timer = 25 + Math.random() * 15;
    }
  }
  if (!pa.move && !pa.activeAction) {
    pa.timer -= dt;
    if (pa.timer <= 0) {
      const busy = (lobbyWheel && lobbyWheel.isOpen()) || (lobbyZoom && lobbyZoom.active);
      if (!busy) triggerRandomLobbyPetAnim(pa);
      else pa.timer = 1.5;
    }
  }
}
async function playLobbyDanceEntry(entry) {
  if (!entry) return;
  audioUnlock();
  const key = 'bay_dance_' + entry.id;
  try {
    if (!isLoaded(key)) {
      const ok = await ensureKeys([key], { silent: true, onProgress: () => {}, title: 'DANCE' });
      if (!ok) { ui.toast('COULD NOT LOAD DANCE', 1400); return; }
    }
    if (G.state !== 'menu') return;
    const clip = A.gltf[key] && A.gltf[key].animations && A.gltf[key].animations[0];
    if (!clip || !lobby.char) { ui.toast('DANCE UNAVAILABLE', 1200); return; }
    const actName = 'dance:' + clip.name;
    if (lobby.char.current === actName) { lobby.char.actions[actName]?.stop(); lobby.char.current = null; }
    playDance(lobby.char, clip, true);
  } catch (e) {
    console.warn('[lobby dance]', e);
    ui.toast('COULD NOT LOAD DANCE', 1400);
  }
}
'''
    s = rep(
        "const lobby = { scene: null, cam: null, char: null, pet: null, petBaseY: 0, guests:[], project:new THREE.Vector3(), stage: null, car: null, carId: null, carSkin: null, showcase: null, rackGuns: [] };\n"
        "let lobbyZoom = null;\n"
        "let lobbyWheel = null;\n",
        "const lobby = { scene: null, cam: null, char: null, pet: null, petBaseY: 0, guests:[], project:new THREE.Vector3(), stage: null, car: null, carId: null, carSkin: null, showcase: null, rackGuns: [] };\n"
        "let lobbyZoom = null;\n"
        "let lobbyWheel = null;\n"
        + helpers + "\n",
    )
    # 8) zoom options: char pick, wheel callback, block while wheel open
    s = rep(
        "    getPet: () => lobby.pet,\n"
        "    getCar: () => lobby.car,\n",
        "    getPet: () => lobby.pet,\n"
        "    getChar: () => (lobby.char ? lobby.char.group : null),\n"
        "    getCar: () => lobby.car,\n"
        "    onOpenWheel: (kind) => { if (lobbyWheel) lobbyWheel.open(kind); },\n",
    )
    s = rep(
        "    isBlocked: () => {\n"
        "      if (G.state !== 'menu' || !lobby.stage) return true;\n",
        "    isBlocked: () => {\n"
        "      if (G.state !== 'menu' || !lobby.stage) return true;\n"
        "      if (lobbyWheel && lobbyWheel.isOpen()) return true;\n",
    )
    # 9) create the wheel after the zoom module; ?wheel=pet|dance test entry
    s = rep(
        "  window.__lobbyZoom = lobbyZoom;\n"
        "  const zoomQuery = (URLQ.get('zoom') || '').toLowerCase();\n"
        "  if (zoomQuery) lobbyZoom.debugFocus(zoomQuery);\n",
        "  window.__lobbyZoom = lobbyZoom;\n"
        "  lobbyWheel = createLobbyWheel({\n"
        "    getDanceEntries: () => lobbyDanceEntries(),\n"
        "    getPetEntries: () => lobbyPetEntries(),\n"
        "    pawIcon: LOBBY_WHEEL_ICON + 'paw.svg',\n"
        "    onDance: (entry) => { void playLobbyDanceEntry(entry); },\n"
        "    onPetAnim: (entry) => { playLobbyPetEntry(entry); },\n"
        "    onPetSwap: () => { if (lobbyWheel) lobbyWheel.close(); if (lobbyZoom) lobbyZoom.openPet(); },\n"
        "    canOpen: () => G.state === 'menu' && !!lobby.stage && !(lobbyZoom && lobbyZoom.active),\n"
        "  });\n"
        "  window.__lobbyWheel = lobbyWheel;\n"
        "  const zoomQuery = (URLQ.get('zoom') || '').toLowerCase();\n"
        "  if (zoomQuery) lobbyZoom.debugFocus(zoomQuery);\n"
        "  const wheelQuery = (URLQ.get('wheel') || '').toLowerCase();\n"
        "  if (wheelQuery === 'pet' || wheelQuery === 'dance') {\n"
        "    let wheelTries = 0;\n"
        "    const openWheelWhenReady = () => {\n"
        "      if (G.state === 'menu' && lobby.stage && !(lobbyZoom && lobbyZoom.active) && lobbyWheel.open(wheelQuery)) return;\n"
        "      wheelTries++;\n"
        "      if (wheelTries < 900 && typeof requestAnimationFrame === 'function') requestAnimationFrame(openWheelWhenReady);\n"
        "    };\n"
        "    requestAnimationFrame(openWheelWhenReady);\n"
        "  }\n",
    )
    open(p, 'w', encoding='utf-8').write(s)
    print('patched main.js')

def patch_zoom():
    p = os.path.join(D, 'lobby-zoom.js')
    s = open(p, encoding='utf-8').read()

    def rep(old, new):
        c = s.count(old)
        assert c == 1, ('lobby-zoom.js anchor count %d for: %r' % (c, old[:90]))
        return s.replace(old, new, 1)

    s = rep(
        "const HIT_CAR = new THREE.Vector3(0.18, 0.16, 0.18);\n",
        "const HIT_CAR = new THREE.Vector3(0.18, 0.16, 0.18);\n"
        "const HIT_CHAR = new THREE.Vector3(0.28, 0.12, 0.28);\n",
    )
    s = rep(
        "    const pet = opts.getPet && opts.getPet();\n"
        "    if (pet) list.push({ kind: 'pet', id: null, obj: pet });\n"
        "    const car = opts.getCar && opts.getCar();\n",
        "    const pet = opts.getPet && opts.getPet();\n"
        "    if (pet) list.push({ kind: 'pet', id: null, obj: pet });\n"
        "    const chr = opts.getChar && opts.getChar();\n"
        "    if (chr) list.push({ kind: 'char', id: null, obj: chr });\n"
        "    const car = opts.getCar && opts.getCar();\n",
    )
    s = rep(
        "  function hitMargin(kind) {\n"
        "    return kind === 'gun' ? HIT_GUN : kind === 'badge' ? HIT_BADGE : kind === 'pet' ? HIT_PET : HIT_CAR;\n"
        "  }\n",
        "  function hitMargin(kind) {\n"
        "    return kind === 'gun' ? HIT_GUN : kind === 'badge' ? HIT_BADGE : kind === 'pet' ? HIT_PET : kind === 'char' ? HIT_CHAR : HIT_CAR;\n"
        "  }\n",
    )
    s = rep(
        "    const hit = pickAt(e.clientX, e.clientY);\n"
        "    if (hit) startZoom(hit);\n",
        "    const hit = pickAt(e.clientX, e.clientY);\n"
        "    if (hit) {\n"
        "      // tapping the pet or the operative opens the animation wheel (main.js)\n"
        "      if ((hit.kind === 'pet' || hit.kind === 'char') && opts.onOpenWheel) { opts.onOpenWheel(hit.kind === 'pet' ? 'pet' : 'dance'); return; }\n"
        "      startZoom(hit);\n"
        "    }\n",
    )
    s = rep(
        "    debugFocus,\n"
        "    pickAt,\n"
        "    switchGun,\n",
        "    debugFocus,\n"
        "    openPet() {\n"
        "      const pet = opts.getPet && opts.getPet();\n"
        "      if (!pet) return false;\n"
        "      if (st.mode !== 'idle') endNow();\n"
        "      return startZoom({ kind: 'pet', id: null, obj: pet });\n"
        "    },\n"
        "    pickAt,\n"
        "    switchGun,\n",
    )
    open(p, 'w', encoding='utf-8').write(s)
    print('patched lobby-zoom.js')

# ---------------------------------------------------------------- claim + thoughts

CLAIM_TITLE = '### Lobby animation wheel: pet idle clips + pet/player icon wheels (Build 125)'
CLAIM_HAND = '| Direct to main (one-shot workflow, pally-bot); claimed before any file was written; OPEN until browser check lands. |'
CLAIM_SECTION = CLAIM_TITLE + """

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/lobby-wheel.js` (new), `lobby-zoom.js`, `main.js`, `icons/wheel/*.svg` (new), this log, `thoughts.md` | Fares on WhatsApp: pets should play a random animation from the clips the game already has every ~30 s (once, then back to idle); tapping the pet in the lobby opens an icon-only radial wheel (max 12 slices, close button in the centre, small PETS button for the pet swap) to make him perform an animation; tapping the operative opens the same wheel of dances (BAY_DANCE_IDS + MUSE_DANCES, 12 max) and makes him dance it. Every slice is a picture, no words. Keep weapon/shield/car zoom, badge 1.8 / 0.95, camera numbers, baked lighting, perf flags, gap fix and rack. No other build, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written; OPEN until browser check lands. |
"""

THOUGHT_TITLE = '## 2026-12-28 — Pally — Lobby animation wheel: pets act every ~30 s, tap pet or operative for the icon wheel'
THOUGHT_SECTION = THOUGHT_TITLE + """

Fares asked for pets in the lobby to play a random animation from the animations
the game already has every ~30 s (not non-stop, once then back to idle), and for
tapping the pet or the operative to open a radial wheel (12 dances at most,
icon-only slices, close button in the middle) where a tap makes that pet or the
operative perform it. Pet swapping moves inside the pet wheel behind a small
PETS button so the 34e04cf5 swap panel is not lost.

What I built:

- **Pet clips.** Each pet GLB carries its own clips: puppy (walk, run, idle
  energetic, idle lay-down), doberman (walk loop, run loop, sniff, bark, attack,
  hit, get up, die, idle...), leminha and Nibbles (one idle clip each). The
  lobby pet now runs an AnimationMixer on its cloned inner scene: the calm/idle
  clip loops as the rest state, and every 25-40 s one random other animation
  plays once (LoopOnce, crossfade back to idle). Where a model only has one idle
  clip (Nibbles, leminha) the wheels are filled with six small transform
  "dances" (hop, spin, shake, wiggle, bow, bounce) on the pet inner so every
  pet still has a real wheel of icons; dogs with many clips use theirs (up to
  12, T-pose filtered out).
- **Pet wheel.** Tapping the pet no longer zooms: lobby-zoom.js now picks the
  pet into the wheel callback instead. The wheel is a new module
  `lobby-wheel.js`: radial wedges with only an icon `<img>` per slice (existing
  `icons/hud/emote-*.webp` for the bay dances, new SVG silhouettes under
  `icons/wheel/` for muse dances and pet clips/moves), a round close button in
  the centre, and a small PETS pill under the dial that opens the existing
  lobby-zoom pet swap view (new `openPet()` method on lobby-zoom.js).
- **Operative wheel.** lobby-zoom.js now also picks the operative (generous
  0.42 x 1.82 x 0.42 m local box set in menuScene). Tapping him opens the same
  wheel with BAY_DANCE_IDS (7, existing emote icons) plus the first 5
  MUSE_DANCES (step hip-hop, chicken, twist, ymca, macarena; new SVG icons) --
  12 slices exactly, the cap Fares gave. Tapping a slice loads that
  `bay_dance_<id>` motion quietly and plays it once with playDance(..., true);
  the mixer 'finished' listener fades him back to breathing_idle.
- **Test entry.** `?wheel=pet` and `?wheel=dance` open the respective wheel as
  soon as the lobby is ready, for the browser screenshot check.

Untouched: weapon/tab zoom, car 3/4 zoom, shield framing, badge offset 1.8 and
height 0.95, camera numbers, baked shadow, the four perf flags, the gap-fix
backdrop, the rack. No build number change (Build 125 folder only).
"""

def append_claim_open():
    p = CLAIM
    s = open(p, encoding='utf-8').read()
    assert CLAIM_TITLE not in s, 'claim already present'
    if not s.endswith('\n'):
        s += '\n'
    s += '\n' + CLAIM_SECTION
    open(p, 'w', encoding='utf-8').write(s)
    print('claim OPEN added')

def close_claim():
    p = CLAIM
    s = open(p, encoding='utf-8').read()
    assert CLAIM_TITLE in s, 'claim title missing'
    i = s.index(CLAIM_TITLE)
    head, tail = s[:i], s[i:]
    assert tail.count('| OPEN |') >= 1, 'claim OPEN row missing'
    tail = tail.replace('| OPEN |', '| CLOSED |', 1)
    assert CLAIM_HAND in tail, 'claim handoff line missing'
    tail = tail.replace(CLAIM_HAND, '| Direct to main (one-shot workflow, pally-bot); claimed before any file was written; landed and browser-checked. |', 1)
    s = head + tail
    open(p, 'w', encoding='utf-8').write(s)
    q = THOUGHTS
    m = open(q, encoding='utf-8').read()
    assert THOUGHT_TITLE not in m, 'thoughts entry already present'
    if not m.endswith('\n'):
        m += '\n'
    m += '\n' + THOUGHT_SECTION
    open(q, 'w', encoding='utf-8').write(m)
    print('claim CLOSED + thoughts entry added')

def write_code():
    # new wheel module
    outp = os.path.join(D, 'lobby-wheel.js')
    open(outp, 'w', encoding='utf-8').write(WHEEL_JS)
    # icons
    idir = os.path.join(D, 'icons', 'wheel')
    os.makedirs(idir, exist_ok=True)
    for name, content in ICONS.items():
        open(os.path.join(idir, name), 'w', encoding='utf-8').write(content)
    patch_zoom()
    patch_main()
    print('wrote lobby-wheel.js + %d icons' % len(ICONS))

if __name__ == '__main__':
    if MODE == 'open':
        append_claim_open()
    elif MODE == 'code':
        write_code()
    elif MODE == 'close':
        close_claim()
    else:
        raise SystemExit('unknown mode ' + MODE)
