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

## 2026-12-23 — Pally — Frostline Bay photo-real texture pass

Fares's side note after approving the lobby ("make the lobby the most realistic you can — it should look like real pics for textures, not paint; realistic that you can tell the difference"). Replaced the painted canvases with CC0 Poly Haven photo sets: worn concrete floor (concrete_floor_worn_001, 2k), painted blue steel panels (blue_metal_plate, 1k) tinted dark green-grey for walls, weathered corrugated painted shutter (painted_metal_shutter, 1k) for the deck ceiling, a neutral grey derivative of the blue plate for beams/trusses, and diamond-plate steel (metal_plate, 1k) under the podium and turntable emblems. Real normal + roughness maps on all of them, JPEG, ~7.3 MB total under `editor/lobby-tex/`, sources listed in `editor/lobby-tex/SOURCES.md`.

Three things worth flagging:

1. **The emblems are screened over the photo metal, not replaced.** podiumCanvas/turntableCanvas still draw the approved rings and wolf mark; at load they are composited with `screen` over a tiled sample of the diamond plate, so the emblem keeps its exact shape and the steel shows through the dark areas. If he wants brushed steel instead of diamond plate, it is one texture pair swap.

2. **Lighting went down, not up.** With a real environment map from Snowy Park the scene gets its fill from the HDRI, so sun 2.0→1.55, hemisphere 0.78→0.55, ambient 0.24→0.12, practicals down about 25%, additive floor glows down a third. If the phone reads dark, raise sun and exposure together rather than the point lights; point lights flatten the metal.

3. **The steel textures are a derivative, not a direct download.** `steel_diff.jpg` is blue_metal_plate desaturated to grey and brightened, `steel_rough.jpg` is its roughness scaled up so beams do not read chrome. Same CC0 source, noted in SOURCES.md.

Next if the look is approved: bake one 1k copy of the Snowy Park HDR into `editor/art/` so the lobby stops depending on polyhaven at runtime, and swap the weapon rack's slatted backplate (still a canvas) for a real vent/grate photo.

## 2026-12-23 — Pally — Frostline Bay v9: the hard push (he said v8 looked the same)

Fares looked at v8 and said "There's 0 different between them actually". Fair. The first swap was too polite: photo textures under flat light with no cast shadows and nothing dirty on them read as the same painted level. v9 pushes every axis he listed:

- Floor: Garage Floor (garage_floor, 2k) with cracks, chipped patches and stains, cool tint, normalScale 1.35, plus a non-repeating overlay canvas of oil patches, wet patches, scuff and tyre streaks and dust on a 22.3 x 23.1 plane just above the floor.
- Walls: Rusty Metal Sheet (rusty_metal_sheet, 1k) — blue paint with rust patches and pitting, normalScale 1.25, envMapIntensity 1.05, plus a taller and darker wall-base grime gradient (1.35 m, opacity 0.8).
- Deck: Corrugated Iron 02 (corrugated_iron_02, 1k), galvanised ribbed metal, normalScale 1.4, metalness 0.5, envMapIntensity 0.95.
- Beams and trusses: ambientCG Metal 049 A (galvanised steel) with roughness map, metalness 0.85, envMapIntensity 1.5.
- Light: sun moved to (-6, 4.6, -17) so the key actually enters through the hangar opening and lays a hard pool across the floor at ~ (1, 0, 3.4), intensity 2.6, 1024 PCF soft shadow map with all standard meshes casting and receiving (beams and trusses now throw shadows across the floor). Hemisphere 0.55->0.25, ambient 0.12->0.03, fill 0.45->0.18, point practicals down to 5-7, two warm SpotLight pendant pools (68 and 30) pooling on the floor. Fog 0x8b9698, 28-105. Exposure stays 1.0 ACES.
- Podium/turntable: metalness 0.45, envMapIntensity 0.85, roughness 0.5 so the HDRI reflects properly while the emblem stays readable.

Layout, anchors, ceiling rig, decals and the Snowy Park HDRI are untouched. Not yet seen by me in a browser: this entry was written by the v9 workflow before the screenshot check.

## 2026-12-24 — Pally — Rank badges on the podium, per mode

Fares's rule: ranks are per mode, not one global number. The 4v4/BR track has
its own rank, Last Howl its own, and 2v2 shows the player's highest rank.
`ranks.js` holds `RANKS = { br: 'gold', lastHowl: 'crimson' }` and resolves the
badge for the mode the player selected; 2v2 takes the top of the two.
`?rank=<tier>` forces a badge for tests and `?mode=last_howl | 4v4 | 2v2 | 1v1`
picks the mode at boot.

muse1's 8 badges (rank1_bronze → rank8_legend, meshopt + KTX2, real PBR maps:
baseColor, normal, roughness, metalness 0.9) are committed at
`editor/models/ranks/` next to the other models. The resolved badge stands on
the podium (PZ 4.2, the spot kept free when the operative moved to the wolf
emblem), 1.25 m tall with the relief facing the menu camera. The same tier is
the small shield and word by the player's name: the lobby profile card and the
match team list (and Last Howl's squad roster) next to YOU.

Three things to flag:

1. **The badge is only as honest as RANKS.** There is no progression store yet:
   `br` and `lastHowl` are two constants in ranks.js. Wiring real earned ranks
   later is one resolver call each (ui.setRank + stageRankBadge already read
   resolveRank for the selected mode).
2. **Only the selected tier's GLB is downloaded.** The badge for the selected
   mode rides in the lobby bundle (one file, 0.5–0.8 MB); switching to a mode
   with another tier loads that one badge in the background, no prompt. The
   other seven never load unless selected.
3. **HUD badge is DOM, not 3D.** The in-match badge is a small canvas shield
   drawn per tier (rankIcon in ranks.js) so it costs nothing per frame and
   survives the existing HUD structure; the podium badge is the real GLB with
   the PBR maps. If Fares wants the real GLB texture in the icon too, the
   cleanest route is a tiny bake to a PNG per tier, which I have not done.

Wiring notes: podium coords come from `stage.podium` (not a hardcoded anchor);
the badge clones the cached gltf scene (`rank_<tier>` DEFS key in assets.js)
and adds `ensureQuiet` so an extra badge never pops the download prompt.

## 2026-12-24 — Pally — The car stands on the Frostline Bay turntable

Fares said "Now place the car", then added that the pad should spin like the
standalone preview. The turntable pad in `lobby-scene.js` already spins
(`spin.rotation.y = t * 0.1`, about 5.7 deg/s) so I did not add a second clock:
the car is parented to `anchor_car` inside that `spin` group, so the pad turns
the car with it. `main.js` builds the player's car in `menuScene()`: default
corvette (or the first owned car in the wallet), `?carmodel=gtr|monster|truck70`
for testing, normalized to the same 4.4 m footprint as a match car and grounded
on the turntable plate with shadows on. New `lobby-car.js` holds the car build
and four starter paints: stock (default paint), midnight flake, crimson carbon,
arctic stripe. Paint follows `lobby.carSkin` / `G.sel.carSkin`; `?car=stock |
midnight | crimson | arctic` forces one for screenshots. `lobbyList(sel)` now
includes `car_<id>`, so boot preloads the car with the lobby and there is no
EXTRA CONTENT dialog.

What is still missing:
- The four starter car skins are lobby-only and not selectable in the UI yet:
  `owned.carSkin` does not exist in `ui.js` on main, and the shop/backpack CARS
  tab only lists owned cars. PR #92 (40 car skins + picker) and PR #44 (Build
  116 car+gloo skins) are open, not merged; these four paints are procedural
  canvas textures, not the real texture pack or KTX2.
- No free car: a fresh wallet owns none, so the lobby shows the corvette on the
  pad as the starter/default car. Buying another car then re-entering the menu
  swaps the model in (quiet load).
- Cost: the corvette GLB is 2.25 MB and now rides the lobby bundle at boot.

## 2026-12-24 - Pally - The bay was too long, the rack too far, and the tops were 2 mm apart

Fares on the live Build 125: z-fighting in the studio, room too long, weapons
too far away. No two boxes were exactly coplanar; what fought were thin parallel
skins 1-3 mm apart that a phone depth buffer cannot separate at 10-19 m: deck
plane 6.79 vs roof slab underside 6.80; podium top disc 0.273 vs podium lathe
top 0.270; pet pad paw 0.082 vs lathe top 0.080; turntable top 0.417 vs plate
cap 0.415; purlins flush with the deck at 6.79; hatch plate frame strips 1 mm
under the plate top; floor chevrons 0.013 vs glow planes 0.014; wall-base strip
1 cm off the far wall. All now 1-2 cm clear; camera near 0.08 -> 0.25 adds ~3x
depth precision.

Shorter and taller: far wall -9.0 -> -4.0, room 23.2 -> 18.1 m, ceiling 6.79 ->
8.2 (walls 8.35), ceiling rig lifted as one block with push/pop, opening
5.2 -> 6.75 with frame and apron following the wall. Rack 2.78 m closer (z 0.22
-> 3.0) with its arm, glow, ARMORY decal and the three gun slots in main.js
(0.439 -> 3.219); stopped at 3.0 so its right corner stays inside a 16:9 frame.
Also fixed a 2.0 depth on the left rack divider (twin is 0.2) that poked a 2 m
bar toward the camera.

Not verified: no screenshot (captures capped to 28 Dec). Checked with node
--check and a headless build of lobby-scene.js against a stub three: stage
builds, anchors report character (0, 0.28, 8), pet (1.2, 0.09, 7.1), podium
(0, 0.28, 4.2), turntable (-4.95, 0.415, 0.55). Framing of the closer rack, the
taller ceiling and any remaining flicker on his phone await his screen.

## 2026-12-24 - Pally - The side-wall base strips were on the same plane as the ribs

Fares on the live Build 125, 15:19: "There's still z fighting on the sides
walls" then "At the buttom". This one was exact coplanarity, not thin parallel
skins: the skirting board (box 0.26 x 0.4 x 18.5 centred at x 10.04) and the
five wall ribs per side (box 0.28 x 8.33 x 0.5 centred at x 10.05, z -3.4, 0.2,
3.8, 7.4, 11.0) both put their room-facing face at x 9.91, 0 mm apart, so each
rib base (0.5 m wide, 0.4 m tall) was a coplanar patch of two steel tones
(M_STEEL_M vs M_STEEL_D) on both side walls. The same class on the left wall:
the rail (front x 9.96 at y 2.5) and the two bay-door posts (front x 9.96)
were flush.

Fix: skirting moved out to x 9.92 (front 9.79, 12 cm proud of the ribs; back
10.05, 15 cm off the wall, so the floor-edge hazard strip tucks under its
front instead of leaving a gap). Rail is 0.16 wide at x 10.08 (front 10.0,
4 cm behind the door posts, 4 cm off the wall). The side wall-base grime
planes stay at x 10.15 (5 cm off the wall; behind the skirting below y 0.4,
clear above it). The rest of the 14:41 pass is untouched: badge 1.8/0.95 at
PZ 4.2, car, pet pad, operative z=8.0, rack 3.0, camera numbers.

Not verified by eye: no screenshot (captures capped to 28 Dec). node --check on
lobby-scene.js and main.js plus a static face check of every box and plane in
the side-wall bottom band (skirting, ribs, rail, bay door, wall-base grime):
no visible face pair within 3 cm; what remains at 0-1 cm is box backs against
the wall face or the rib backs, all single-sided and culled.


## 2026-12-24 - Pally - Freeport: a Free Fire-style BR island built from scratch

Fares asked for a Free Fire-like BR map: near-same layout, our own realistic
textures, water never in the middle, big FF windows, and placement that keeps
FPS. Wrote `docs/ff-map-study.md` from Bermuda/Purgatory research (sources and
image URLs included; no assets copied), then built `ffbay` ("Freeport")
procedurally in `ff-world.js`: 3x3 chunks merged per material (~42k visual
tris, ~112 meshes, ~26k collision tris, one hidden collision mesh on the same
BVH/grid as br2), flat y=0 arena 520 m square with a rounded shore and sea at
y=-1.25 only outside it.

Layout: Clocktower Square (27 m tower + two 2-storey houses + shed) centre;
Factory with chimney and Mill with silo north; Peak (2.4 m raised plateau +
2-storey house) east; Shipyard with pier east edge; Mansion walled yard and
Graveyard walled plot west; Pochinok village SW; Hangar + runway + control
tower SE; Katulistiwa south; road shacks. FF house recipe: 2.2-2.8 m wide x
1.4 m tall window holes with trim on both floors, balconies, exterior concrete
stairs, corrugated tin or flat concrete roofs. Ground-floor wide windows are
registered in `world.brWindows` (190 portals) so the existing window-crossing
move works there too.

Textures are all CC0 files already in the repo: `lobby-tex` KTX2 diffuse tiles
(floor/wall/deck/steel/plate) plus `models/arenas/tex` ambientCG tiles
(plaster/concrete/road/grass/dust/paving/planks/brick/container/rail). New
download for `matchList('ffbay')` is ~1.7 MB of tiles + the shared tree/rock
GLBs; no br2 pack is loaded.

Wiring: `MAPS.ffbay`, FF keys in `assets.js` via `ff-manifest.js`, and
`?map=ffbay` (or `?ffbay`) boots Last Howl on it; the BR code paths that
special-case `br2` (prepared world, zone radius, transport drop, bot far-LOD,
actor culling, step sounds, low-quality render scale) accept `ffbay`, while
the lobby, mode picker, `br2` and other modes are untouched. Landed direct to
main with the one-shot workflow (claim OPEN commit first, then code, then
CLOSED + this entry).

What is still open: no browser screenshot (captures capped to 28 Dec), so the
look, the clock-tower scale, tree density and the LITE brightness are unchecked
by eye; run `build-125.html?map=ffbay` on his phone and watch the FPS. The
mode card still says LAST HOWL / NEW ISLAND (only loading title says
FREEPORT); a real mode entry in the picker can follow if he likes the map.

## 2026-12-27 — Pally — Phone perf URL flags on Build 125 (shadows, env, dynres, overdraw)

Instinct's phone frame-cost report left four levers untested: shadows, environment map, overdraw, dynamic resolution. Added them as opt-in URL flags so Instinct can A/B each one on the Realme; default behaviour is unchanged when no flag is present:

- `?lowshadow=off|512|1024` — shadow pass off, or a 512/1024 shadow map on the single directional sun that casts in the Frostline Bay lobby stage (`lobby-scene.js`; the match rigs in `world.js` have no shadow casters, so match draws carry no shadow pass either way). `off` also turns `renderer.shadowMap.enabled` off.
- `?lowenv=off` — skips the PMREM environment in the lobby HDRI path and in `ensureWorld` for match scenes (`scene.environment = null`, intensity 0), so no env sampling.
- `?dynres=1` — rolling 60-frame median in the frame loop: >20 ms for 2 s steps the effective pixel ratio down by 0.8 (floor 0.55) on top of `applyRenderScale`'s preset base; <14 ms for 4 s steps it back up; reset on match exit and quality change; logs `[dynres] ratio`.
- `?lowfx=1` — drops the six additive floor-glow planes in the lobby, caps live nade puffs at 4 with lower-res spheres, and swaps the buy-cage fragment shader for a cheap path (1 sin per pixel instead of about 12, no hash/speck glint, no fork/trace layers) plus skips the cage floor and edge-strip planes.

Only the three Build 125 files changed; node --check clean; no browser or phone run yet (captures capped). Instinct can A/B each flag on the Realme.

## 2026-12-27 — Pally — Lobby lighting baked: static shadow, sun + hemisphere, floor-baked pools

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
 drops frames: `?dynres=1`, `?lowfx=1`, `?lowenv=off`, and aniso 4 -> 2 on the photo sets.

## 2026-12-28 — Pally — Lobby item zoom + swap (Build 125)

Fares: "The lobby felt much better but still some delay here and there. Also clicking the weapon in the back, or the shield, or the pet or the car should allow you to zoom into them directly. For weapons you can see directly the weapons that have skins that you own and you can replace the current one with one you like, same as cars and same as the pet. For the build just zooming."

New `lobby-zoom.js` plus hooks in `lobby-scene.js`, `main.js` and `lobby-car.js`. Tapping picks with a tap-only raycast against per-item world boxes with generous margins (rack guns get extra x reach but a small y margin so the stacked slots stay separate); a drag over 14 px is ignored and the lobby has no orbit to fight. The camera eases over 0.5 s to a framed close-up per item (55 fov, 68 on portrait so a portrait phone still lands closer than its pulled-back base camera) and flies back to the exact Fares numbers (radius 5.15, fov 80, pitch 0.075, target 1.15 / 4.30) from the stage's new `basePose`, the same function the normal menu frame now uses, so the return lands without a pop. The turntable spin is integrated in the stage so inspecting the car slows it to 0.02 rad/s and leaving resumes 0.1; other items keep the normal drift.

Four decisions worth flagging:

1. **The rack now shows the finish that is actually equipped.** The old showcase hardcoded arctic-howl on the AK and magma-core on the M4 even when matches would use stock; now `rackSkinFor` reads `G.sel.skinByWeapon` (`ih_skin_build125`) exactly like `selectedFinish` in matches. So picking STANDARD shows base guns and matches agree; a fresh device starts with plain rack guns until a finish is picked in the zoom panel.
2. **Owned skins = the approved finishes for that weapon.** Armoury on main treats the approved finishes as READY TO TEST and `wallet.owned.skin` is never written, so filtering on it would show nothing. The zoom panel lists STANDARD plus the approved finishes for the tapped weapon: AK gets ARCTIC HOWL and CINDER, M4 gets MAGMA CORE, AWM STANDARD only.
3. **Swaps happen in place.** `refreshRackGun` rebuilds just that pivot (old clone released with `releaseApprovedSkin`), `refreshLobbyPet` swaps only the pet (guest clones refreshed if a party is on the podium), and `refreshLobbyCar` frees the previous lobby car's cloned materials via the new `disposeLobbyCar` before rebuilding on the same anchor under the spinning pad. A car paint choice persists `G.sel.carSkin` in `ih_sel` and clears any `?car=` override so it sticks.
4. **Test flags:** `?zoom=car|pet|badge|gun1|gun2|gun3|ak47|m4a1|awm` opens a view at boot. `?car=`, `?carmodel=`, `?rank=`, `?mode=` and the four perf flags, the badge 1.8 / 0.95, camera numbers, baked lighting, pad spin and rack positions are unchanged. The zoom's per-frame path is numeric interpolation into one reused override object: no allocations, no model rebuilds.

Static: node --check clean on all four files; a stubbed-THREE Node harness exercised car/gun/badge/pet raycast picks, the 0.5 s fly-in to hold, car spin 0.02, fly-back to the base pose and tap-outside close. Browser and phone look, real-model framing and touch feel on the rack boxes are still to check.

## 2026-12-28 — Pally — Lobby zoom refit: gun close-up with tabs, car 3/4 fit, pets sized and skinned right

Fares on his phone after the zoom pass: the weapon zoom framed all three rack
guns from far, the car zoom cut the car off, two pets were huge (only feet in
frame) and the leminha snail showed only its eyes. Landed in 34e04cf5.

- **Gun close-up.** The zoom now solves the pose from the tapped gun's own part
  boxes so the gun fills ~70% of the frame (the binding screen axis) and, on a
  portrait phone, rolls the camera up so one rack gun stands along the tall
  screen axis. While zoomed the panel shows AK47 / M4A1 / AWM tabs to switch
  guns; tapping a gun on the rack still opens that gun, and the finish chips
  follow the selected weapon.
- **Car 3/4.** The car zoom moved to a side-front 3/4 direction and re-solves
  its frame every frame while the turntable turns slowly (0.02 rad/s), so the
  whole 4.4 m body stays lengthwise in frame instead of filling the shot.
- **Pets.** Skinned pets are cloned with SkeletonUtils so each clone binds its
  own cloned bones (a plain clone(true) shared the source skeleton, which is why
  the two dogs rendered huge and the snail's body sat at the origin and only its
  eyes showed). Each pet is sized from its own bound box to a lobby envelope
  (<= 0.8 m tall, <= 0.9 m footprint), base on the pad, centred; the sized box
  is also what picking and framing use (`userData.lobbyBox`).
- **Nibbles.** The new envelope scaled every pet up: Nibbles (carrot) went from
  ~0.42 m to ~0.8 m, about 1.9x its old size, and Fares said it was the only pet
  that looked normal. Follow-up: the carrot keeps the old rule (longest side
  0.42 m) and only the three oversized skinned pets (leminha, puppy, doberman)
  are pulled down to the envelope.

The shield zoom (badge 1.8 / 0.95), the camera numbers, baked lighting, the four
perf flags and the rack positions are unchanged. Static: node --check clean; the
browser look on the live page (zoom=car, pet=leminha, zoom=gun1 at 1280x720) is
the next check after this cap.

## 2026-12-28 — Pally — The missing lobby wall: graffiti backdrop left behind the shortened bay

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

## 2026-12-28 — Pally — Lobby animation wheel: pets act every ~30 s, tap pet or operative for the icon wheel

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

## 2026-12-28 — Pally — Lobby wheel: per-pet own clips, rendered icons instead of SVG stick figures

Fares on his phone after the wheels: each pet wheel showed the shared
procedural moves (hop/spin/shake/wiggle/bow/bounce) instead of only that pet's
own clips, and the slice icons were still the white SVG pictograms. Fixed both.

- **Pet clips from the GLBs (read from editor/models/pets/*.glb):**
  - leminha: 1 clip — Armature|ArmatureAction (2.5 s).
  - carrot (Nibbles): 2 clips, both named Animation 1 (4.0 s, different
    keyframes; the old by-name dedupe dropped one).
  - puppy: PuppyALL_Walk, Run, IdleLayDown, IdleEnergetic (TPOSE filtered).
  - doberman: WalkLoop, Sniff, RunLoop, Restless, Ready2, Idle, Hit, GetUp, Die,
    Barking, Bark1, Attack (Tpose and redundant DieLoop filtered).
  Each pet's wheel is built only from its own clips now; no shared moves, no
  padding to 8 slices. The random idle timer still picks only non-base clips.
- **Icons are rendered from the models themselves.** Generated 24 transparent
  128x128 webp thumbnails with a three.js r160 generator page (SkeletonUtils
  clone, AnimationMixer posed at one frame, RoomEnvironment PMREM, 4 lights):
  19 pet-clip poses (pet-leminha-idle, pet-carrot-1/2, pet-puppy-*, 12
  pet-doberman-*), plus the 5 muse dance poses from runtime/muse.js on
  operative-gold-v1 (muse-step_hip_hop, chicken, twist, ymca, macarena). Bay
  dances keep the existing icons/hud/emote-*.webp. Old icons/wheel/*.svg
  deleted; the PETS pill uses the current pet's rendered icon instead of paw.svg.
- The temporary generator page editor/wheel-icon-gen.html was removed on close.


## 2026-12-28 — Pally — Dance wheel icons: one generic gold pictogram style for all 12 dances

Fares on WhatsApp: "The character dances should have the same art style not half this and half that and do not use character pics bc later we gonna add more characters".

What was actually there: the 7 bay dances pointed at icons/hud/emote-*.webp (renders of the blue-gold armored operative) and the 5 muse dances at icons/wheel/muse-*.webp (renders of the blonde gold character) — two rendered-character styles, both tied to one character's face and outfit, so the wheel read half-and-half and would break as soon as another character is added.

Fix: 12 new icons under icons/wheel/dance-<id>.webp, all drawn by one routine from the real dance skeletons. The temp generator loaded operative-gold-v1.glb (KTX2 wired through ktx2-compatible.js), applied each clip (7 bay from models/bay-dances/*.glb, 5 muse from runtime/muse.js createMotion), read 18 joints (hips, Spine2, neck, head, shoulders, elbows, hands, up-legs, knees, feet, toes — all resolved on the gold rig, bay clips bound straight onto it), projected through one fixed 18-degree view and drew the same generic capsule figure every time: amber/gold gradient with a dark rim, transparent 128x128 webp, no face, no outfit, no model. Poses picked from a 10-fraction candidate sheet per clip (bboy 0.05, breakdance_1 0.45, breakdance_3 0.55, gangnam_style 0.25, hip_hop_dancing 0.75, robot_hip_hop 0.05, thriller 0.25, muse_step_hip_hop 0.35, muse_chicken 0.15, muse_twist 0.35, muse_ymca 0.05, muse_macarena 0.85).

main.js lobbyDanceEntries() now points every dance slice at icons/wheel/dance-<id>.webp (bay and muse); the pet wheel icons (pet-*.webp), lobby-wheel.js layout, close button and PETS pill are untouched, and the old emote-*.webp / muse-*.webp files stay on disk. Temp generator editor/wheel-dance-gen.html removed on close. Static: node --check clean on main.js; 12 files verified in icons/wheel; live ?wheel=dance screenshot check next.


## 2026-12-28 — Pally — Dance wheel icons back to the emote render style + glassy wheel

Fares on WhatsApp after seeing the last landing: "No I don't like it at all the art looks bad" on the 12 flat gold capsule pictograms, and "And make the wheel bit glassy so you can see bit behind it don't over it tho".

What was wrong with the capsules: they were drawn from joint positions as uniform round-ended sticks with one amber gradient; next to the existing bay emote icons (full coloured 3D renders of the blue-gold armoured knight) they read as placeholder art. The earlier "one style, no character pics" note was about the mixed wheel (blue-gold knight renders for the 7 bay dances next to blonde character renders for the 5 muse dances); the emote renders are the look he was fine with.

Fix:
- The 7 bay dance-*.webp are now byte copies of icons/hud/emote-*.webp (same files the bay slices always used).
- The 5 Muse dances (muse_step_hip_hop, muse_chicken, muse_twist, muse_ymca, muse_macarena) got new 128x128 transparent webp icons in that exact style: blue-gold ornate armoured knight, closed faceless visor/crest (no face, no skin, no hair, still character-agnostic for future characters), posed in each dance (hip-hop step, chicken wings, twist, YMCA arms-up Y, macarena hand-behind-head + arm out). Generated at 1024 with the 7 emote sprites as style references, magenta-keyed to alpha, fitted to the same 120px height and centred box as the emote icons.
- lobby-wheel.js CSS only: dial is now a frosted-glass disc (translucent radial background, blur(6px) saturate(1.12) backdrop-filter, glass rim highlight), slices are translucent so the lobby shows through, backdrop dim eased (.10 to .44), close button stays near-opaque, PETS pill slightly glassy. Same component serves both the dance and pet wheels, so both changed.
- main.js wiring untouched (lobbyDanceEntries already points all 12 at icons/wheel/dance-<id>.webp).

Static: node --check clean; 12 files verified; live ?wheel=dance 1280x720 screenshot check next (icons + glass).

## 2026-12-28 — Pally — Airport departure hall waiting room (Build 191, newest build)

Fares asked for the battle-royale waiting room to be an airport departure hall:
a hall big enough for 30 operatives to show off, everything textured with real
photos, props, the stairs drawn flat with a steps texture, a glass jet-bridge
door, big windows onto an apron with the plane waiting outside and trees and
mountains ringing the field, shutters that stay shut until a 25 s counter ends
and then open on a real "GO GO GO" shout, a glowing red/blue ground marker at
the plane door that boards into the normal match path, and "YOU LOST" if you
miss the boarding window.

Where it lives: when the claim went in, the newest build was 187-spread; while
the hall was being built Instinct landed builds 188-191, so the work landed in
`editor/builds/191-spread` (page `editor/build-191.html`), the newest build on
main. Build 191's files were Build 187's byte-for-byte apart from the path
strings. The Actions workflow route never ran a job in this repo, so Fares said
to send pics first and push straight with the GitHub API.

Files changed: `launch-bay.js` (rewritten as the terminal), the new
`audio/go-go-go.mp3`, and one key in `ff-manifest.js`. main.js,
runtime/bay.js, assets.js, config.js and delivery-inventory.js are untouched.

- **The catch that set the size.** runtime/bay.js teleports the queue avatar
  back to spawn the moment it leaves x -20..26, |z| < 20 (and if y drops 4 m).
  Editing a 1.17 MB runtime file from here was not on, and main.js only exposes
  its test hooks under ?test. So the whole hall sits inside the runtime's own
  walk box: hall 42 x 36 m (back -18, front 24, half width 18), ceiling 13 m,
  30 standing plates (5 x 6, x -2..16, z -12.5..12.5), shutter opening 10 m wide
  (doorHalf 5) with two 5.1 m leaves that slide 10.3 m into the wall, the
  marker at (25.4, 0) with r 2.5 (reachable up to the box edge, and the corridor
  colliders funnel the apron so the bounce can never trigger), plane slid out
  to meet the ring. The queue avatar is found in world.scene (the skinned
  character the bay runtime adds) and its position is all the zone check needs.
- **No main.js changes.** bay.step(elapsed) returns `{left, door, open, phase,
  boardLeft, done, cinematic}`. `cinematic` is never true (main keeps the avatar
  visible and playable); `done` becomes true only when the avatar stands on the
  glowing marker after the shutters open — main's existing done branch
  (ensureWorld + startMatch + transport drop) is the normal deployment path. At
  25 s the shutters open, the GO GO GO mp3 plays once (HTMLAudio in the module)
  and the marker lights up; after the 15 s board window the module shows its own
  YOU LOST overlay, then clicks main's own #brcancel to return to the lobby.
- **HUD and states.** The module reads phase/progress from bay.show(...) each
  frame and draws its own counter (DEPARTURE IN 25..1, GO GO GO · BOARD THE
  PLANE 15..1, BUILDING MAP / PREPARING MAP %), plus a small style hiding main's
  #brstage while body.br-queue is on. A 450 ms gap between step() calls starts
  a new queue session, so re-entering the queue later is clean.
- **The hall:** 30 standing plates, check-in counters with belts and screens,
  benches, belt stanchions, planters, luggage piles, a gate-lounge mezzanine in
  the back-left corner reached by a flat stair ramp with a drawn step texture,
  the jet-bridge glass gate door in the right curtain (GATE 01), glass curtain
  walls either side of the shutter, side window bands 5.7 m tall onto the apron,
  sign planes (CHECK-IN 1-6, GATE 01, BOARDING > GATE 01), a 1024x384 live
  departure board (both above the shutter and on the left wall), a mountain ring
  (300 x 14 ridge mesh, R 118..300) around the airfield with steel perimeter
  barriers and invisible colliders on all four sides, 26 cloned trees, and the
  parked plane slid so its near side sits just past the marker. Surfaces use the
  repo's real CC0 photo KTX2 tiles only: ff_tex_floor, ff_tex_steel, ff_tex_deck
  (lobby-tex), arena_tex_plaster, arena_tex_bay-steel, arena_tex_planks,
  arena_tex_concrete, arena_tex_orchard, arena_tex_dust, arena_tex_dock,
  arena_tex_bay-brick; only signage, the departure screen and the stair-step
  strip are canvas. Merged per material, unlit MeshBasicMaterial plus a small
  sky rig for the streamed plane and trees, 55 meshes, 37 collider boxes, ~21k
  tris. The marker is additive red ring + blue rings + spinning bars + soft beam
  pulsing with elapsed, fading in over the last 0.7 s of the countdown.
- **ff-manifest.js:** main.js bayKeys asks for 'snd_gogo', which no DEFS entry
  provided (my first test call to enterBRQueue crashed right there in the
  harness), so FF_TEX gets `snd_gogo: 'models/arenas/tex/dust.ktx2'` — an
  existing CC0 tile under that key; the mp3 itself is played by launch-bay.js,
  nothing reads the key's texture, and the URL dedupes in the download plan.
- **Voice:** "Go Go Go - (Version 2) Northern British Soldier" by
  theuncertainman (freesound.org/s/402643, CC BY 4.0), a real recorded shout,
  re-encoded to 32 kHz mono 32 kbps mp3 (7 433 bytes, 1.7 s). The generated
  music sample came out with no speech, so it was dropped. Attribution is in the
  mp3 metadata and in the file header of launch-bay.js.

Not done / open: the other 29 operatives are not simulated in the hall (offline
build, only the local queue avatar); boarding is a zone trigger at the plane
door, not a cabin scene; waiting scene keeps config.js sky/fog so outer ridges
fade past ~150 m; and the stray temp workflow file from the failed Actions
attempts is still in .github/workflows (could not be deleted through the
content API). Browser screenshots of the live page are the next check.


## 2026-12-28 — Pally — Build 191 airport hall: real KTX2 tiles on walls/props, welded indexed geometry, collider audit

Fares on the restyled Build 191 hall: "You don't bother to KTX2 and meshopt
and replace the old waiting room colliders and make new ones?" and "the props
you add and the walls texters looks shit".

- **Why the first pass was mostly white.** The first hall mapped
  A.data['ff_tex_floor'] etc., but main.js's bayKeys only load the four arena
  bay tiles (arena_tex_concrete, bay-brick, bay-floor, bay-steel), so the
  ff_tex_* / arena_tex_plaster / planks maps were undefined in the waiting room
  and those surfaces fell back to pale flat tints. The quick restyle then
  painted canvases instead, which Fares rejected for the walls and props.
- **Real KTX2 tiles on every surface and prop.** Material per label is a CC0
  photo KTX2 tile with a dark lobby tint: floor ff_tex_floor, walls
  ff_tex_wall (5.2 m repeat, dark teal), panels ff_tex_plate, doors/curtains
  arena_tex_bay-steel, steel/deep/seat ff_tex_steel (seat tinted steel-blue),
  deck ff_tex_deck, counters/planters arena_tex_planks, trim ff_tex_plate,
  luggage arena_tex_burlap tinted red/blue/green, shrubs arena_tex_orchard,
  apron/dark arena_tex_concrete, dock arena_tex_dock, dirt arena_tex_dust,
  field arena_tex_orchard, screens bay-steel dark. launch-bay.js pulls the
  extra tiles quietly with ensureQuiet (bayKeys only guarantee the 4 bay
  tiles), uses an already-loaded bay tile as the first-frame fallback and swaps
  each map in as it lands. The six handwritten surface canvases (floor, wall,
  steel, deck, planks, concrete) are gone; only signage, the departure board,
  stair steps, chevrons and the transparent floor grime/lamp-pool overlay are
  drawn canvases.
- **Props / walls finish.** Check-in counters are planks body + steel top +
  trim fascia + steel kick plate; planters gained steel rims; the mezzanine
  has an amber edge; benches/stanchions/railings use steel and blue-steel
  tiles; luggage uses burlap. World-scale UVs are applied on every box, plane,
  cylinder and shrub ball (the old code left untiled boxes at 0..1 UVs).
- **meshopt-style geometry pass.** mergedGeometry now welds every material
  bucket into one indexed BufferGeometry of positions+UVs only (no normals
  uploaded; the whole room is unlit MeshBasicMaterial). 63 meshes, 13,534 tris
  (was 18,242), 17,469 verts (was 32,483). Mountain ring 300x14 -> 220x10,
  roof truss frames every 7 m with 4.2 m zigzag, fence posts every 9 m,
  third shrub ball at icosahedron detail 0. The streamed plane/tree GLBs
  already load through assets.js's MeshoptDecoder.
- **Old waiting room / colliders.** Checked world.js buildWorld('waiting'),
  main.js, config.js, runtime/bay.js and assets.js: build 191 mounts only the
  new hall's visual + collision. The old 130-waiting-hall and 146-178 airbase
  halls live only in their own build folders and are never imported by 191;
  runtime/bay.js has no hall geometry or colliders, only the queue walk box
  (x -20..26, |z| < 20) and spawn (16, 1, 1.6), which the new hall fits. The
  colliders are the new hall's 35 boxes (floor, side walls, back wall, front
  header, jambs, glass curtains, 5 counters, belt line, 4 benches, 4 planters,
  4 luggage piles, mezzanine, outer fence + apron corridor) plus the 2 sliding
  door leaves = 37; audited, no old-hall coordinates.
- **Kept behaviour** (node harness): 25 s countdown, shutters open from 24.1 s,
  GO GO GO once at 25 s, zone trigger -> done, timeout -> YOU LOST -> brcancel,
  HUD, door colliders slide with the leaves, dispose frees hall-owned canvases
  (shared KTX2 tiles stay cached).
- **Browser check:** the live-page screenshot task failed (browser unavailable
  on Pally's end), so the hall is not eye-verified yet. Link:
  https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/build-191.html?test&hq

## 2026-12-28 — Pally — Build 191 waiting hall rebuild: real geometry, collision from the same map, clear exit and stairs, 1K tiles

Fares on his phone after the restyle: the roof and props read as low-poly boxes without textures; an 8.1 MB load never finished; the colliders were wrong (couldn't go out through the gate, couldn't climb the stairs, went straight down through the floor in places); and the colliders should be built from the same map geometry with no textures.

What I changed in `editor/builds/191-spread/launch-bay.js`:

- **One source list for visuals + collision.** Every static piece now goes through `addBox` / `addCyl` / `addPlane` / `addBall` / `addBarYZ`. The visual buckets are welded and merged per material (positions+UVs indexed); pieces flagged `solid` are rebuilt from the same sizes/positions/rotations into ONE untextured merged collision mesh (`Hall collision`), plus the two moving door leaf colliders built from the same leaf size. The old hand-typed `colliders` array (35 boxes) is gone; the only collision-only pieces are `addBlocker` perimeter walls and the queue belt line, kept in the same builder list. 1 merged collision mesh (2,268 tris) + 2 door boxes, one BVH.
- **Roof rebuilt.** Deck slab, both-axis ceiling coffer ribs, six steel trusses with real top/bottom chords + 9 verticals + 16 zig-zag diagonals each, cross purlins, two service ducts with collars, underside grilles and hanger rods, 10 steel-housed strip fixtures with mapped light panels.
- **Props rebuilt.** Check-in counters: wood body + overhanging steel top + trim + kick plate + 12 front slats + inner shelf + monitor stand/frame/screen + keyboard + baggage belt frame/surface/legs/rollers/side rails + two wheeled suitcases on the belt. Benches: feet, legs, beam, 4 framed seats with 3 slats each, slatted backrest (3 boards + top rail), 5 armrests with supports. Planters: wood box, 4 steel corner posts, 4 rim rails, soil, 3 stems, 4 leaf clusters. Suitcases: body, 2 straps, 4 corner bumpers, 4 wheels, 2 telescoping rods, grip, side handle. Mezzanine: 12 real solid steps (rise .25, run 5.2/12) with nosing strips, stringers, 5 posts per side, top/mid rails, continuous side barriers, landing rails with colliders, departure monitor. Gate curtains, mullions, jamb fillers and leave doors re-proportioned (leafZ 2.5, leaf depth 5.0 = half the 10 m opening) and detailed with ribs, stiles, rails, X braces and pull handles.
- **Every face textured.** 63 visual meshes, 24,734 tris (was 13,534, target <40k), 36,936 verts, 0 MeshBasicMaterial faces without a photo/canvas map. Glass, amber/light strips, lamps, status lamps, medallion rings, zone rings and the mountain ring now all carry a tile map too (the mountain ring got world UVs + the concrete tile over its vertex colours). Gameplay plates, signs, board, mural and wolf banners untouched.
- **8.1 MB stall.** The number is the queue's pending core bundle: `runtime/bay.js` 1,172,093 + `runtime/match.js` 6,226,079 + `models/operative-gold-v1.glb` 549,580 + 4 bay KTX2 tiles 157,433 = 8,105,185 B = 8.1 MB (the single biggest is `runtime/match.js` at 6.23 MB; `models/operative-body.glb` 8,184,940 B is unused in Build 191). In the hall's own load path the only 2K tile was `lobby-tex/floor_diff.ktx2` via `ff_tex_floor` (588,512 B, 2K). The hall no longer pulls it: floor uses the 1K `ff_tex_plate` (168,567 B), so the self-fetched tile set drops from ~1.44 MB to ~0.85 MB and is all 1K/512. All extra tiles load in parallel with an 8 s timeout and an already-loaded bay-tile fallback (every label has a non-null fallback so the first frame is textured); the parked plane GLB (695,304 B) is capped at 15 s and the tree GLB (261,960 B) at 8 s, so a slow fetch can never hang the hall silently.
- **Exit, stairs, floor.** Removed the invisible apron corridor walls that blocked the doorway (`col(1,4,24,front+2.6,...)` at x 26.1–27.1 and the side walls). Door leaves now close the full opening and slide 5.35 m clear; clear door span measured 9.9 m (z −4.9..5.0). Hall floor + threshold + apron + dock + field are all solid; 0 holes on a 1 m hall grid and 0.5 m apron/door grid. Mezzanine landing at y=3.0 with continuous 3.0..4.1 rail colliders; the stairs climb from ground to y=3.0, and the front rail stops the avatar at z=−10.05.
- **Kept.** Lobby palette/paintings, 25 s countdown → shutters → GO GO GO voice + HUD → red/blue ring zone → normal match path, YOU LOST on timeout + brcancel, walk box, camera, 30 standing plates, `main.js` and `runtime/bay.js` untouched.

Node harness (three in node): 63 meshes / 24,734 tris / 36,936 verts; collision 3 meshes (1 merged + 2 doors), 2,268 tris; unmapped faces 0; floor grid holes 0; door shut blocks at 1.9 m / open rays clear; clear door span 9.9 m; walk-out spawn → zone reaches zone (x 22.99, y 0.00) without falling; straight +x reaches x 25.96 at y −0.01; stairs climb reaches landing at y 3.00; front rail blocks; timing t0/t24.5/t25/t30, GO GO GO once at 25 s, zone done true, timeout → brcancel clicked once; node --check clean on the downloaded main copy; main copy byte-identical to the tested copy.
