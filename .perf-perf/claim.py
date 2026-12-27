import sys

mode = sys.argv[1] if len(sys.argv) > 1 else 'open'
claim = "don't step on me .MD"
thoughts = "thoughts.md"

CLAIM_SECTION = """### Phone perf URL flags (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/main.js`, `editor/builds/125-finished-game-v15-audio/lobby-scene.js`, `editor/builds/125-finished-game-v15-audio/items.js`, this log, `thoughts.md` | Instinct's Realme frame-cost report: add opt-in URL flags for the untested levers, default behaviour unchanged. `?lowshadow=off/512/1024` (lobby shadow pass off, or 512/1024 shadow map on the single sun), `?lowenv=off` (skip PMREM environment in lobby and match), `?dynres=1` (frame-time dynamic resolution layered on the preset ratio, reset on match exit/quality change, logs `[dynres] ratio`), `?lowfx=1` (skip lobby glow planes, cap nade puffs, cheaper cage shader and no cage floor/strip planes). No other build touched, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written. |"""

THOUGHT_SECTION = """## 2026-12-27 — Pally — Phone perf URL flags on Build 125 (shadows, env, dynres, overdraw)

Instinct's phone frame-cost report left four levers untested: shadows, environment map, overdraw, dynamic resolution. Added them as opt-in URL flags so Instinct can A/B each one on the Realme; default behaviour is unchanged when no flag is present:

- `?lowshadow=off|512|1024` — shadow pass off, or a 512/1024 shadow map on the single directional sun that casts in the Frostline Bay lobby stage (`lobby-scene.js`; the match rigs in `world.js` have no shadow casters, so match draws carry no shadow pass either way). `off` also turns `renderer.shadowMap.enabled` off.
- `?lowenv=off` — skips the PMREM environment in the lobby HDRI path and in `ensureWorld` for match scenes (`scene.environment = null`, intensity 0), so no env sampling.
- `?dynres=1` — rolling 60-frame median in the frame loop: >20 ms for 2 s steps the effective pixel ratio down by 0.8 (floor 0.55) on top of `applyRenderScale`'s preset base; <14 ms for 4 s steps it back up; reset on match exit and quality change; logs `[dynres] ratio`.
- `?lowfx=1` — drops the six additive floor-glow planes in the lobby, caps live nade puffs at 4 with lower-res spheres, and swaps the buy-cage fragment shader for a cheap path (1 sin per pixel instead of about 12, no hash/speck glint, no fork/trace layers) plus skips the cage floor and edge-strip planes.

Only the three Build 125 files changed; node --check clean; no browser or phone run yet (captures capped). Instinct can A/B each flag on the Realme."""

if mode == 'open':
    s = open(claim, encoding='utf-8').read()
    marker = '### Phone perf URL flags (Build 125)'
    assert marker not in s, 'claim already present'
    s = s.rstrip() + '\n\n' + CLAIM_SECTION + '\n'
    open(claim, 'w', encoding='utf-8').write(s)
    print('claim OPEN written')
else:
    s = open(claim, encoding='utf-8').read()
    old = '| 2026-12-27 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/main.js`'
    assert s.count(old) == 1, 'OPEN row not found once'
    s = s.replace(old, '| 2026-12-27 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/main.js`', 1)
    old2 = 'Direct to main (one-shot workflow, pally-bot); claimed before any code was written. |'
    assert s.count(old2) == 1, 'handoff cell not found once'
    s = s.replace(old2, 'Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed on main, node --check clean, phone A/B pending. |', 1)
    open(claim, 'w', encoding='utf-8').write(s)
    t = open(thoughts, encoding='utf-8').read()
    head = '## 2026-12-27 — Pally — Phone perf URL flags on Build 125'
    assert head not in t, 'thoughts entry already present'
    t = t.rstrip() + '\n\n' + THOUGHT_SECTION + '\n'
    open(thoughts, 'w', encoding='utf-8').write(t)
    print('claim CLOSED + thoughts appended')
