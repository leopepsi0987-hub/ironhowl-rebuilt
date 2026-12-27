import sys

mode = sys.argv[1] if len(sys.argv) > 1 else 'open'
claim = "don't step on me .MD"
thoughts = "thoughts.md"

CLAIM_SECTION = """### Frostline Bay lobby lighting bake (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/lobby-scene.js`, `editor/builds/125-finished-game-v15-audio/main.js` (lobby light rig), this log, `thoughts.md` | Fares: the Frostline Bay lobby is lagging, "If it's lighting problem bake the lighting into it." Bake the static sun shadow (PCF, rendered once with shadowMap.autoUpdate off, re-baked on menu entry, restored for match scenes), drop the 9 extra dynamic lights (fill directional, ambient, 5 point practicals, 2 pendant spot pools) to sun + one hemisphere, paint the warm/cool lamp pools into the existing floor overlay canvas, and stop lobby extras (character, pet, car, showcase guns, rank badge) from casting into the frozen map. All existing URL flags (?lowshadow, ?lowenv, ?dynres, ?lowfx) and every anchor, badge, car, pet, gun, camera number untouched. No other build touched, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written. |"""

THOUGHT_SECTION = """## 2026-12-27 — Pally — Lobby lighting baked: static shadow, sun + hemisphere, floor-baked pools

Fares: the lobby (Frostline Bay, `lobby-scene.js`) is lagging — "Go ahead and see why the
lobby lagging. If it's lighting problem bake the lighting into it."

What the lobby was actually paying every menu frame, from the code:

- **Shadow map redrawn every frame.** `sunL` (1024, PCFSoftShadowMap) cast shadows and the
  stage's traverse flagged every standard mesh cast+receive. `renderer.shadowMap.autoUpdate`
  was left at its default `true`, so the whole static hangar re-rendered into the depth map
  every frame, and every lit pixel ran the PCFSoft taps, for a scene that never moves.
- **11 lights in every MeshStandardMaterial fragment.** Sun + fill directional, hemisphere,
  ambient, 5 PointLights (opening spill, 3 pendant lamps, bay door) and 2 SpotLight pendant
  pools (68 and 30). On the Realme's GPU that light loop is the heavy part of a full-screen
  PBR scene; the previous 4edd8ea flags could only turn shadows/env/fx off by URL, not this.
- **Not the cause:** the PMREM env is generated once when the HDRI lands (not per frame), and
  `frame()` only allocates one Vector3 when the `?cam=1` debug overlay is on (now hoisted).
- Overdraw (6 additive glow planes, full-floor grime overlay, decals) and the 15 photo
  textures (aniso 4) are the remaining per-pixel costs; ?lowfx=1 still drops the glows.

What changed (default behaviour, no URL needed):

- `renderer.shadowMap.type = THREE.PCFShadowMap; autoUpdate = false; needsUpdate = true` at
  stage build — the sun shadow is baked once on the first menu frame; `stage.bakeShadow()`
  re-bakes it on menu entry (menuScene) and `startMatch`/`enterBRQueue` restore
  `autoUpdate = true` so the match renderer keeps its old behaviour. `?lowshadow=off|512|1024`
  works as before.
- Light rig is now sun + **one** HemisphereLight (0.46, warm ground bounce 0x2a2d29). Removed:
  fillL, AmbientLight, openL, lamp1-3, bayLamp, pool, pool2 (9 lights gone).
- Their spill is **baked into the existing floor grime overlay canvas**: five radial pools
  in `floorGrimeCanvas` (pendant pool + lamp1 at 0,2.5; pool2 + lamp2 at -6.5,6.0; lamp3 at
  6.5,-1.6; cool opening spill at 0,-2.4; ember bay-door pool at -8.8,1.9), mapped from
  world x/z onto the 22.3 x 18.0 plane. Pendant bulbs stay emissive (M_COOL). Zero extra
  draw calls, zero extra lights.
- Character, pet, car, showcase guns and the rank badge no longer cast into the frozen
  shadow map (they keep their blob/contact shadows); the badge also loads async, so a baked
  shadow would have gone stale on tier change.

Expected gain: one full scene shadow pass and the PCFSoft filter gone from every frame, and
the fragment light loop cut from 2 directional + 5 point + 2 spot + hemi + ambient to 1
directional + 1 hemi. Not verified by eye: browser captures are capped until 28 Dec 00:00
Algiers; node --check clean on all three Build 125 files. Next levers if the phone still
drops frames: `?dynres=1`, `?lowfx=1`, `?lowenv=off`, and aniso 4 -> 2 on the photo sets."""

if mode == 'open':
    s = open(claim, encoding='utf-8').read()
    marker = '### Frostline Bay lobby lighting bake (Build 125)'
    assert marker not in s, 'claim already present'
    s = s.rstrip() + '\n\n' + CLAIM_SECTION + '\n'
    open(claim, 'w', encoding='utf-8').write(s)
    print('claim OPEN written')
else:
    s = open(claim, encoding='utf-8').read()
    old = '| 2026-12-27 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/lobby-scene.js`'
    assert s.count(old) == 1, 'OPEN row not found once'
    s = s.replace(old, '| 2026-12-27 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js`', 1)
    old2 = 'Direct to main (one-shot workflow, pally-bot); claimed before any code was written. |'
    assert s.count(old2) == 1, 'handoff cell not found once'
    s = s.replace(old2, 'Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed on main, node --check clean, phone check pending (captures capped to 28 Dec 00:00). |', 1)
    open(claim, 'w', encoding='utf-8').write(s)
    t = open(thoughts, encoding='utf-8').read()
    head = '## 2026-12-27 — Pally — Lobby lighting baked'
    assert head not in t, 'thoughts entry already present'
    t = t.rstrip() + '\n\n' + THOUGHT_SECTION + '\n'
    open(thoughts, 'w', encoding='utf-8').write(t)
    print('claim CLOSED + thoughts appended')
