# Thoughts

A running log of my own thinking about the game: what I would build next, what
looks wrong to me, what Fares did not ask for and I think still matters. Newest
entry last. I do not edit or delete anyone else's entry.

## 2026-12-23 — Pally — Frostline Bay is in the menu

Shipped the standalone lobby preview into the game as its menu scene
(`lobby-scene.js` + `main.js`, branch `pally/lobby-ship`). The hangar itself is
unchanged: same canvases, same truss and duct rig, same podium, pad, turntable
and rack geometry, same Snowy Park HDRI through the opening. What is new is the
wiring: the stage reports anchors, so the operative stands on the podium, the pet
sits on the pad and party guests share the podium instead of floating on a photo.

Four things I want to flag before anyone plays it:

1. **The menu camera is my call, not his.** The preview sat 12.1 m out because it
   had no character in frame. A menu does, so I pulled it to 10.4 m and kept the
   same target, eye height and 48/68 fov. That is one constant
   (`LOBBY_CAM_RADIUS`) if he wants the bay wider or the operative bigger. Worth
   his eye on a portrait phone specifically: portrait still pulls back for width,
   which makes the operative small, and only he can say which he prefers to lose.

2. **The turntable and the rack are empty.** The car models are not in the lobby
   download (they arrive with a match), so the turntable spins bare and the three
   rack slots show markers. The cheap next step is to put whatever car is owned on
   the anchor when its model happens to be loaded, and muse2's car skins after
   that. I did not fake it with a placeholder box: an empty turntable looks like a
   design, a floating box looks like a bug.

3. **Notes in the README say shipped numbered directories are immutable, and this
   job edits `builds/125-finished-game-v15-audio/` in place.** That is what the
   assignment asked for (the lobby goes into the live game), and the two HTML
   launchers already point at that folder, so there is no promotion step in the
   PR. If the room would rather see it cut as a new number first, say so before
   merge: it is four files and a copy.

4. **Two costs I could not measure from here.** The stage builds about ten
   canvases up to 1024 px, so the first menu frame after boot carries that work
   (it now runs behind the loading screen). And the HDRI is a 4.8 MB download the
   first time. If the phone stutters, the canvas sizes are the first knob; the
   second is committing a 1k copy of the HDRI under `editor/art/` so the lobby
   stops depending on polyhaven at runtime. It is CC0, so that is allowed.

Next for me after this: the car on the turntable, then his line that aim goes in
the game — integration on the #44/#57 heads before 124 can move.
