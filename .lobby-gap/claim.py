import sys

mode = sys.argv[1] if len(sys.argv) > 1 else 'open'
claim = "don't step on me .MD"
thoughts = "thoughts.md"

CLAIM_SECTION = """### Frostline Bay lobby back-wall backdrop fills the bay opening again (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/lobby-scene.js` (graffiti backdrop wall call only), this log, `thoughts.md` | Fares on his phone: "Fix the gap dude there's literally a missing wall in the lobby lol". Root cause: the 24 Dec room-shortening moved the far wall from z -9 to -4 and raised the bay opening to 6.75 m, but the graffiti backdrop wall stayed at z -14 (12.4 x 9.26), so through the opening it no longer fills it (a 2-3 m band of flat background around the sheet; worst on portrait, where the bay fills the screen). Move and enlarge that wall to 13.2 x 9.86 at z -4.9 (right behind the bay, clear of the wall and apron) so it fills the opening from every menu and zoom camera in landscape and portrait; same sheet, material and texture. No other geometry, anchors, camera numbers, zoom, perf flags, badge, car, pet or rack touched. No other build, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written. |
"""

THOUGHT_SECTION = """## 2026-12-28 — Pally — The missing lobby wall: graffiti backdrop left behind the shortened bay

Fares on his phone, 03:22: "Fix the gap dude there's literally a missing wall in
the lobby lol".

The hangar shell itself is watertight: side walls, far wall segments, lintel,
roof slab and deck plane all still meet at the new numbers (checked with a ray
cast of the full menu/zoom frustum against the shell boxes: zero escaping rays
except through the bay opening). What was missing was the wall standing in that
opening. The 24 Dec room-shortening moved the far wall from z -9 to -4 and made
the opening 6.75 m tall, but the graffiti concrete wall that fills the bay
(added 23 Dec, "graffiti wall fills the opening") stayed at z -14 with its old
12.4 x 9.26 m size. At the old 5.2 m opening it covered the frame; at the new
opening, 10 m from the far wall, it only covered the middle of the view: flat
background colour showed above and on both sides of the sheet (about a 3 m band
each side from the menu camera, worse on a portrait phone where the bay fills
the screen), which reads as a missing back wall.

Fix: the same `board()` call now places the concrete sheet at 13.2 x 9.86 m
(same 1200x896 sheet aspect, tags undistorted) centred (0, 3.50, -4.9) — 0.4 m
behind the outer face of the far wall, 7.5 cm clear of the bay apron boxes
(-4.825 outward) and far from the frame and wall so no coplanar pair is
introduced. Projecting the visible opening (|x| <= 5.6, 0 <= y <= 6.75 at z -4)
onto z -4.9 for the menu camera in landscape 16:9 and portrait 0.4-0.56
(including the +-0.06 yaw drift) and the car/badge/pet/gun zooms needs
x [-6.24, 6.01], y [-0.32, 7.28]; the new sheet spans x [-6.6, 6.6],
y [-1.43, 8.43], so every view lands inside the concrete with the tags intact
(visible texture window ~u 0.03-0.96, v 0.11-0.88). MeshBasic, same texture
and toneMapped setting as before, so it does not cast into the baked shadow map.

Untouched: badge 1.8 / 0.95, car, pet pad, rack, anchors, camera numbers, zoom
framing, the four perf flags, baked lighting. Static: node --check clean. Browser
screenshots of the live page (portrait + landscape) to follow once this lands.
"""

if mode == 'open':
    s = open(claim, encoding='utf-8').read()
    marker = '### Frostline Bay lobby back-wall backdrop fills the bay opening again (Build 125)'
    assert marker not in s, 'claim already present'
    s = s.rstrip() + '\n\n' + CLAIM_SECTION
    open(claim, 'w', encoding='utf-8').write(s)
    print('claim OPEN written')
else:
    s = open(claim, encoding='utf-8').read()
    marker = '### Frostline Bay lobby back-wall backdrop fills the bay opening again (Build 125)'
    assert marker in s, 'claim section missing'
    idx = s.index(marker)
    headpart, tailpart = s[:idx], s[idx:]
    old = '| 2026-12-28 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/lobby-scene.js` (graffiti backdrop wall call only)'
    assert tailpart.count(old) == 1, 'OPEN row not found once in own section'
    tailpart = tailpart.replace(old, '| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js` (graffiti backdrop wall call only)', 1)
    old2 = 'claimed before any code was written. |'
    assert tailpart.count(old2) == 1, 'handoff cell not found once in own section'
    tailpart = tailpart.replace(old2, 'claimed before any code was written; landed on main, node --check clean, browser/phone visual check pending. |', 1)
    s = headpart + tailpart
    open(claim, 'w', encoding='utf-8').write(s)
    t = open(thoughts, encoding='utf-8').read()
    head = '## 2026-12-28 — Pally — The missing lobby wall'
    assert head not in t, 'thoughts entry already present'
    t = t.rstrip() + '\n\n' + THOUGHT_SECTION
    open(thoughts, 'w', encoding='utf-8').write(t)
    print('claim CLOSED + thoughts appended')
