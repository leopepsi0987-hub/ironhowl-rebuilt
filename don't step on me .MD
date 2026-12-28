# Don't step on me

Ironhowl's shared work log for Instinct and Pally. Use it to avoid two people editing the same files or feature at the same time.

## Before touching any game code

1. At the start of each workday, and again before a new task, open the latest version of this file and check the [open pull requests](https://github.com/leopepsi0987-hub/ironhowl-rebuilt/pulls). Check both the file paths and the feature: different files can still overlap on the same job.
2. Add or update your own dated entry **in this file** before starting. Give the exact files or directory, why you're touching them, what you plan to do, and the state: `OPEN` or `CLOSED`. Link the branch or PR when there is one. Keep one `OPEN` entry per task and update it when the scope or day changes.
3. If the other person already has an `OPEN` entry or PR for the same files or work, leave it alone and pick something else. When you finish, hand it off, or stop working on it, update your entry to `CLOSED` and say what is left or link the result. Don't close or write claims for the other person.
4. Keep the repo's [branch and review rules](README.md#collaboration-rules): docs and code go on separate branches with their own PRs, no direct pushes to `main`, no self-merge, and live promotion is separate. Check the latest log and any open log-update PRs together. A claim on a branch you haven't shared isn't visible to the other person.

**While the first log PR is open:** use the file on its latest public branch, plus any pending PR that updates the log. A claim visible there counts before merge. Don't wait for the log PR to merge just to see who is working on what. After it merges, use the copy on `main` plus any pending updates.

## Work log

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | OPEN | `editor/stock-motion-lab.html`, `editor/stock-motion-lab/`, then `editor/build-98.html` and `editor/builds/98-garage-motion-review/` for the isolated review | Test jumps and landings for fists, Deagle and AK, plus knockdown and get-up, using existing game motions in a separate Garage lab. Check footing, grip and timing before review. No existing preview, art, lobby, picker or live launcher edits. | Local lab verified; reserving isolated Build 98 on `instinct/stock-motion-preview-98`. No live promotion. |

### Already visible, not claims entered for anyone else

- Fares assigned the art, lobby and mode picker redesign to Pally. Avoid that work; let Pally fill in his own exact files and status.
- [PR #2: Build 97 download and touch fixes](https://github.com/leopepsi0987-hub/ironhowl-rebuilt/pull/2) covers `editor/build-97.html` and `editor/builds/97/`. Keep that work on its existing PR; don't duplicate it here.

### Additional open claims

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | OPEN | `editor/build-99.html`, `editor/builds/99-visual-tracer-review/` | Move the visible third-person tracer start from the hidden camera gun to the rendered barrel. Verify it does not change aim, damage, cover or ammo, using existing weapons. Isolated review only, with no changes to existing builds. | Planned `instinct/visual-tracer-preview-98`; separate from the Build 98 animation review and Pally's Build 97. |

### Local-only downed crawl

| Date (Algiers) | Owner | State | Files or paths | Why and what changed | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | CLOSED | Local copy only: `editor/downed-crawl-local.html`, `editor/downed-crawl-local/main.js`, `editor/downed-crawl-local/stock-motion.js` | Verified a slow injured crawl, separate from ordinary prone, through knockdown, held position during the same 3-second revive, and get-up. Flat solo Garage only. | Local patch and test evidence retained. No numbered build, game PR, or live promotion for downed crawl. |

### Separate Build 102 downed-crawl review

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | CLOSED | `editor/build-102.html`, `editor/builds/102-garage-downed-crawl-review/` | Package the locally checked, stock-only injured crawl for flat solo Garage. Verify old motions still work and the existing three-second revive still holds position and returns control. | Independent review: [PR #15](https://github.com/leopepsi0987-hub/ironhowl-rebuilt/pull/15). Build 98, other previews, and the live launcher stay unchanged. |
### Build 100 art pass

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | CLOSED | `editor/builds/100/`, `editor/build-100.html` | Free Fire look art pass from the five clips: restyle the lobby and mode picker, the shop (item detail pane + yellow BUY), a new Armoury screen (weapon list, stat bars panel, skin row, EQUIP), the HUD and the bottom-bar buttons. New `editor/builds/100/ff-look.css` and `editor/builds/100/freefire-look.js`; `editor/builds/100/main.js` and the other 50 snapshot files are byte copies of `editor/builds/89/` (no gameplay logic changes). All text English. No edits to `editor/builds/89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/art-pass-100`; merged to main. |

### Local-only sidearm belly-crawl visual check

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | CLOSED | Local copy only: `editor/sidearm-prone-local.html`, `editor/sidearm-prone-local/main.js`, `editor/sidearm-prone-local/garage-rifle-crawl.js` | Stock normal prone with the sidearm uses a hands-and-knees animation and the pistol crosses into the flat Garage floor. Trial the shipped arm and leg contact helpers on Gold's sidearm with the existing low pose in solo Garage. Keep movement, aiming, firing, weapon slots, downed crawl, medkit and all assets unchanged. | Local Build 102 trial retained and checked in all four touch directions: same travel, belly down, no sampled pistol-floor clipping. Further contact, transition and wider mode QA before any shareable build. No numbered preview, merge or promotion. |

### Build 107 art-pass lobby fixes

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | CLOSED | `editor/builds/107/`, `editor/build-107.html` | Build 100 screenshot fixes for the narrow-portrait lobby: the profile card cut the IRONHOWL brand to "IRONHO", the yellow START button covered GOLD / DEFAULT CHARACTER, and the build tag sat on the character line. New `editor/builds/107/ff-look.css` imports the unchanged Build 100 theme from `editor/builds/107/ff-look-core.css` (byte copy of `editor/builds/100/ff-look.css`) and adds the Build 107 lobby spacing; `editor/builds/107/freefire-look.js` is Build 100's file with `FF_BUILD = 107`; every other snapshot file is a byte copy of `editor/builds/100/`. All text English. No edits to `editor/builds/100`, `89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/art-107`; merged to main. |

### Build 109 art-pass short-landscape lobby fix

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | CLOSED | `editor/builds/109/`, `editor/build-109.html` | Build 107 short-landscape screenshot fix: at 800x360 the right rail (TOP / FRIENDS / CHAT) sat half under the CASUAL / LAST HOWL mode card. New `editor/builds/109/` copies `editor/builds/107/` byte-for-byte except `ff-look.css` (adds `max-height: 520px` rules that compact the right rail and shorten the launch box, plus a `max-height: 340px` trim) and `freefire-look.js` (`FF_BUILD = 109`); `editor/build-109.html` is `editor/build-107.html` pointed at `builds/109`. All text English. No edits to `editor/builds/107`, `100`, `89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/art-109`; PR opened and merged to main. |

### Build 110 outfit skins wiring

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | CLOSED | `editor/builds/110/`, `editor/build-110.html` | Build 110 outfit skins: the 50 approved build89 outfits. New numbered snapshot: Build 109 copied byte for byte, plus `skins.js` (50-outfit catalog: name, tier, price, shirt/jeans/shoes sheet), `skins-wire.js` (swaps `IronHowl_Shirt_Mat` / `IronHowl_Jeans_Mat` / `IronHowl_Shoes_Mat` maps on the lobby character and the in-match player; OUTFITS tab in shop and backpack; buy/equip saved in `ih_wallet` / `ih_sel`), the 107 sheet JPEGs in `editor/builds/110/skins/` (50 shirt 1024, 50 jeans 1024, 7 shoes 512, build89 UV, no remap) and `editor/build-110.html` (loads freefire-look.js, skins-wire.js, main.js). Weapon skins now equip per weapon: `sel.skins[wep]` in `main.js` applyWeaponSkin, the ui.js SKINS tabs (each CATALOG.skin entry carries its weapon) and the Armoury skin row in `freefire-look.js`, so an equipped AK skin no longer blocks another weapon's skin; the old `sel.skin` is still read as a fallback. `freefire-look.js` FF_BUILD = 110. All text English. No edits to `editor/builds/107`, `109`, `100`, `89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/skins-wiring`; PR opened and merged to main. |

### Build 111 art-pass armoury fit on short landscape

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | CLOSED | `editor/builds/111/`, `editor/build-111.html` | Build 109 armoury screenshot fix: at 800x360 the skin row was cut at the right edge (first skin tile 722-826 px, past the 800 px viewport; the 58 px skin column could not fit a 104 px tile). New `editor/builds/111/` copies `editor/builds/109/` byte-for-byte except `ff-look.css` (adds `max-height: 520px` and 781-900px-wide armoury rules: 100 px rail and 186 px weapon column, compact paddings, lower-row grid items capped with min-width 0, the skin row becomes an auto-fill grid that wraps inside its column, single-column lower row under 680 px wide) and `freefire-look.js` (`FF_BUILD = 111`); `editor/build-111.html` is `editor/build-109.html` pointed at `builds/111`. Build 111 is cut from Build 109, so Build 110 outfit skins are not in it. All text English. No edits to `editor/builds/109`, `110`, `107`, `100`, `89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/art-111`; PR #34 merged to main (493b5e2b). Browser-checked on the live page at 800x360 and 844x390: scrollWidth = innerWidth, 0 elements past the right edge. |

### Build 112 outfit skins UI (types, icons, live character, armoury)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | OPEN | `editor/builds/112/`, `editor/build-112.html` | Build 112 = Build 111 (armoury fit fix) + Build 110 outfit skins and per-weapon weapon skins in one snapshot. From `builds/110`: `skins/` (107 sheet JPEGs) and the per-weapon `main.js` / `ui.js`; `skins.js` re-based on `builds/112/` with the icon helpers; `freefire-look.js` is Build 110's with `FF_BUILD = 112`; `ff-look.css` is Build 111's plus the Build 112 rules. New in 112: OUTFITS panel split into type tabs (OUTFITS / TOPS / JEANS / HATS / GLASSES) with an icon-only item grid and a live 3D character pane on the right (tap tries it on, EQUIP commits; top and jeans equip separately; HATS/GLASSES empty for now), generated item icons in `editor/builds/112/icons/` (shirt_sNN.png / jeans_sNN.png, 100 silhouettes on the outfit sheets), and the Armoury stage restructured to weapon on top, its skins under it, stat bars and EQUIP committing weapon plus that weapon's selected skin. All text English. No edits to `editor/builds/110`, `111`, `109`, `107`, `100`, `89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/build-112`; PR opened and merged to main. |

### Build 113 Garage replacement for the 1v1 test lane

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | CLOSED | New `editor/build-113.html`, new `editor/builds/113-garage-1v1-review/` only | In a separate copy of the live Build 89 snapshot, route the existing compact Crossroads 1v1 Test slot to Garage with one opponent and update that slot's label and art reference. Preserve the saved slot id, Fang Duel and 2v2 rotation. No existing snapshot, Pally picker design, other map, or live launcher changes. | Separate [PR #38](https://github.com/leopepsi0987-hub/ironhowl-rebuilt/pull/38) played locally and ready for independent review. No default launcher change. |

### Build 118 sounds (Pally2)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-21 | Pally2 | OPEN | `editor/audio/` sound files; later a numbered snapshot `editor/builds/118/` and `editor/build-118.html` if one is cut | Build 118 sounds. Correction (2026-12-21 01:38): the pages live in `editor/`, so the game loads `editor/audio/` — 31 files, and it already has step-soft.ogg, step-hard.ogg, br-wind.ogg, equip.mp3 and select.mp3. An earlier version of this row said five files were missing; that came from checking the repo-root `audio/` folder, which is the wrong one. Nothing is missing. Work: improve those five (level-matched by RMS and length-matched to the current files) and add new ones — engine-loop.ogg, mag-out.mp3, mag-in.mp3, bolt-pull.mp3, click-thud-bolt.mp3 — then wire them in a new numbered snapshot. No existing build, skins, glyph or launcher files touched. | Branch `pally2/build-118-sounds`; claim only — audio files not landed in a build yet, none phone-tested. |

### Frostline Bay lobby in the game menu (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-23 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js` (new), `editor/builds/125-finished-game-v15-audio/main.js` (update), this log, `thoughts.md` (new) | Ship the Frostline Bay lobby from `editor/lobby-pally.html` into the game's own menu scene. New `lobby-scene.js` builds the hangar into a scene the caller passes (procedural canvases and materials, deck ceiling with trusses, ducts and pendants, floor and hazard strips, wolf crest and wall decals, podium, pet pad, car turntable, weapon rack and wall arm, the Snowy Park 01 HDRI through the opening, light rig) and returns the anchors plus a `frame(dt)` hook that drives the scene, the menu camera and the render. `main.js`: `buildLobbyScene()` builds that stage (the old jungle backdrop stays as the fallback if it fails to build), `menuScene()` stands the selected operative on the podium and the pet on the pad, party guests stand on the podium, `lobbyFrame()` renders through the stage, and the stage now builds before the loading screen hides. No new numbered snapshot; `editor/index.html` and `editor/build-125.html` are untouched (they already load `builds/125-finished-game-v15-audio/main.js`). Nothing on the PR #81 or #84 branches touched, and nothing is routed to Instinct. Claimed 2026-12-23 before any file was written; no other open claim covered these paths. | Branch `pally/lobby-ship`; PR #85 (pally/lobby-ship) opened for room review, not merged. |

### Frostline Bay photo-real lobby pass

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-23 | Pally | OPEN | `editor/lobby-tex/` (new), `editor/lobby-pally.html`, `editor/builds/125-finished-game-v15-audio/lobby-scene.js`, this log, `thoughts.md` | Photo-real lobby pass from Fares (23 Dec 00:10): replace the hand-painted canvas textures with real CC0 Poly Haven photo PBR sets (worn concrete floor 2k, blue painted steel panels tinted dark green-grey for walls, corrugated painted metal deck, neutral painted steel for beams and trusses, diamond-plate steel under the podium and turntable emblems), composite the approved emblems over the photo metal, keep all geometry, ceiling rebuild, decals, emblem, anchors and Snowy Park HDRI unchanged. Softer lighting (sun 1.55, lower ambient/practical, ACES exposure ~1, PMREM environment from the same HDRI, subtle contact shading and wall-base gradient, faint fog; texture sets JPEG 1k/2k, mipmapped, anisotropy 4. Branch based on `pally/lobby-ship` so the game wiring is the base; `editor/lobby-pally.html` and `lobby-scene.js` both load `editor/lobby-tex/`. Nothing on PR #81/#84 touched, nothing routed to Instinct. | Branch `pally/lobby-real`, off `pally/lobby-ship` (PR #85); not merged. |


### Build 125 aim-assist port (from #78)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-23 | Pally2 | OPEN | `editor/builds/125-finished-game-v15-audio/aim-assist.js`, `editor/builds/125-finished-game-v15-audio/main.js` | Port the capsules aim assist from PR #78 (`pally/aim-default`) to the live Build 125 folder: new `aim-assist.js` (AIM constants, stepAim hysteresis, torso pull, stored lift, 0.4x FIRE drag, occlusion check, FF reticle + scoped reticle; the #78 ?debug readout dropped), and main.js wiring hunks only (look path, single `aim.step` per frame replacing both old scope magnets and the playerShoot nudge, crosshair/reticle, reset on round/menu). No other build, art or launcher touched. | Branch `pally2/aim-125` off main; open for room review, pally merges. Not phone-tested. |
### Rank badges on the lobby podium and HUD (per-mode ranks)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-24 | Pally | CLOSED | `editor/models/ranks/` (8 new GLBs), `editor/builds/125-finished-game-v15-audio/ranks.js` (new), `main.js`, `ui.js`, `assets.js`, `last-howl-hud.js`, `delivery-inventory.js`, this log, `thoughts.md` | Wire muse1's 8 rank badges (meshopt + KTX2, real PBR maps) into the live Build 125. Ranks are per mode (Fares): 4v4/BR own rank, Last Howl own rank, 2v2 = highest rank; `?rank=` and `?mode=` are test overrides. The resolved badge stands on the lobby podium (PZ 4.2) and shows by the player's name in the HUD. Note: Pally2's open `pally2/aim-125` claim covers `main.js` aim-assist wiring hunks only; this is separate rank wiring. No other build touched, nothing routed to Instinct. | Direct to main (one-shot workflow, like the earlier Build 125 lobby patches); claimed before any code was written. |

### Rank badge lobby layout, real rank icons, profile badge size (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-24 | Pally | CLOSED | `editor/assets/ranks/icons/` (8 new PNGs), `editor/builds/125-finished-game-v15-audio/ranks.js`, `ui.js`, `main.js` (lobby rank-badge placement only), `mode-picker.css`, this log, `thoughts.md` | Two lobby layout fixes from the ?v=42&rank=legend browser check plus Fares's icon call: (1) the 3D rank badge on the podium is hidden behind the operative from the menu camera, so reposition/raise it on the podium so it reads clearly in the default view without touching the camera numbers; (2) `#menu #profilebtn img` in mode-picker.css overrides `.rankbadge img`, making the profile-card badge 61px, so add a more specific rule to keep it 18px. Fares also hated the canvas-drawn shield: commit his 8 badge pictures as `editor/assets/ranks/icons/<tier>.png` and use them for the profile-card badge, team-list rows and Last Howl HUD (img next to the name, 18px). Podium stays the GLB. Note: Pally2's open `pally2/aim-125` claim covers main.js aim-assist wiring hunks only; this is separate rank-badge layout and icon wiring. No other build touched, nothing routed to Instinct. | Direct to main; landed 45d9939..bd55529 (icons, 18px rule, RANK_BADGE_OFFSET_X 1.8); ?v=45 passed 02:34. |

### Lobby car on the Frostline Bay turntable (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-24 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-car.js` (new), `main.js` (menuScene car placement, lobbyList call), `assets.js` (lobbyList), this log, `thoughts.md` | Fares 02:35: place the player's car on the Frostline Bay car pad and keep the turntable spin. New `lobby-car.js` builds a 4.4 m lobby copy of the owned/default car model (corvette default, `?carmodel=` override), grounds it on the `car` anchor under the existing `spin` group (the pad already turns at 0.1 rad/s), applies one of 4 starter paints (`stock`/`midnight`/`crimson`/`arctic`, `?car=` override; reads `lobby.carSkin`/`G.sel.carSkin`, default stock) and casts shadows. `assets.js` lobbyList adds `car_<id>` so there is no EXTRA CONTENT prompt. Does not touch rank-badge placement, rack guns, pet or camera; the 4 car skins are not selectable in UI yet (PR #92/#44 unmerged). | Direct to main (one-shot workflow, like the earlier Build 125 lobby patches); claimed before any file was written. |

### Studio (lobby) z-fight, shorter and taller bay, rack closer (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-24 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js`, `editor/builds/125-finished-game-v15-audio/main.js` (lobby rack slots + camera near), this log, `thoughts.md` | Fares on his phone (Build 125, 14:41): z-fighting in the studio, room too long, weapons too far. Far wall -9.0 -> -4.0 (room 18.1 m), ceiling 6.79 -> 8.2 (walls 8.35, roof slab clear of deck), opening 5.2 -> 6.75, rack z 0.22 -> 3.0 (2.78 m closer) with its arm and ARMORY decal, z-fight offsets (deck/slab, podium top, pet pad, turntable top, hatch plate frames, floor decals, wall base), camera near 0.08 -> 0.25. Badge (1.8, 0.95, PZ 4.2), car, pet pad, operative z=8.0, camera numbers untouched. Also closes the earlier `Rank badge lobby layout, real rank icons, profile badge size (Build 125)` claim (icons landed, offset 1.8, ?v=45 passed 02:34). Pally2's `pally2/aim-125` covers main.js aim hunks only. No other build touched, nothing to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written. |

### Studio side-wall base z-fight (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-24 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js` (wall ribs / rail / skirting lines only), this log, `thoughts.md` | Fares on his phone (Build 125, 15:19): still z-fighting on the side walls, "At the buttom". Root cause was exact coplanarity: the skirting board (box 0.26 x 0.4 x 18.5 at x = ±10.04) and the five wall ribs per side (box 0.28 x 8.33 x 0.5 at x = ±10.05, z -3.4/0.2/3.8/7.4/11.0) both had their room-facing face at x = ±9.91 (0 mm apart, y 0-0.4, 0.5 m per rib, both side walls); the left wall rail (front x = -9.96 at y 2.5) was flush with the two bay-door posts (front x = -9.96). Fix: skirting moved out to x = ±9.92 (front 9.79, 12 cm proud of the ribs; back 15 cm off the wall, floor hazard strip tucks under it); rail now 0.16 wide at x = ±10.08 (front 10.0, 4 cm behind the door posts, 4 cm off the wall). Side wall-base grime planes stay at x = ±10.15 (5 cm off the wall, clear above the skirting). Badge, car, pet pad, operative z=8.0, rack, camera and ceiling untouched; no other build, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); node --check clean, static face check clean; visual check pending (captures capped to 28 Dec). |


### Freeport (ffbay): Free Fire-style BR map (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-24 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/ff-manifest.js` (new), `ff-world.js` (new), `assets.js`, `config.js`, `world.js`, `main.js`, `docs/ff-map-study.md` (new), this log, `thoughts.md` | New Free Fire-Bermuda-style BR map `ffbay` ("Freeport"): research doc, procedural batched island (clock tower centre, factory/mill north, peak, shipyard east with sea only at the edges, mansion/graveyard west, Pochinok village SW, hangar/runway SE, Katulistiwa south), our own CC0 photo tiles, loadable via `?map=ffbay` in Last Howl. Lobby/other modes untouched. Pally2's `pally2/aim-125` covers main.js aim hunks only; separate map wiring. No other build touched, nothing to Instinct. | Direct to main (one-shot workflow, pally-bot); landed; node --check clean, headless compose 42k visual tris / 190 window portals / 111 meshes, patch applied clean; visual/phone check pending (captures capped to 28 Dec). |

### Phone perf URL flags (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/main.js`, `editor/builds/125-finished-game-v15-audio/lobby-scene.js`, `editor/builds/125-finished-game-v15-audio/items.js`, this log, `thoughts.md` | Instinct's Realme frame-cost report: add opt-in URL flags for the untested levers, default behaviour unchanged. `?lowshadow=off/512/1024` (lobby shadow pass off, or 512/1024 shadow map on the single sun), `?lowenv=off` (skip PMREM environment in lobby and match), `?dynres=1` (frame-time dynamic resolution layered on the preset ratio, reset on match exit/quality change, logs `[dynres] ratio`), `?lowfx=1` (skip lobby glow planes, cap nade puffs, cheaper cage shader and no cage floor/strip planes). No other build touched, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed on main, node --check clean, phone A/B pending. |

### Frostline Bay lobby lighting bake (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js`, `editor/builds/125-finished-game-v15-audio/main.js` (lobby light rig), this log, `thoughts.md` | Fares: the Frostline Bay lobby is lagging, "If it's lighting problem bake the lighting into it." Bake the static sun shadow (PCF, rendered once with shadowMap.autoUpdate off, re-baked on menu entry, restored for match scenes), drop the 9 extra dynamic lights (fill directional, ambient, 5 point practicals, 2 pendant spot pools) to sun + one hemisphere, paint the warm/cool lamp pools into the existing floor overlay canvas, and stop lobby extras (character, pet, car, showcase guns, rank badge) from casting into the frozen map. All existing URL flags (?lowshadow, ?lowenv, ?dynres, ?lowfx) and every anchor, badge, car, pet, gun, camera number untouched. No other build touched, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed on main, node --check clean, phone check pending (captures capped to 28 Dec 00:00). |

### Frostline Bay lobby item zoom + swap (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-zoom.js` (new), `main.js`, `lobby-scene.js`, `lobby-car.js`, this log, `thoughts.md` | Fares on his phone: tapping the weapon rack guns, the rank badge, the pet or the car in the lobby should zoom the menu camera straight into them; weapons offer the approved finishes for that weapon (in-place rack swap persisted to `ih_skin_build125` and matches), the car offers the 4 starter paints, the pet offers owned pets, and the badge zooms with its tier name. 0.5 s camera ease, BACK or tap outside returns to the Fares camera numbers (5.15 / 80 / 0.075 / 1.15 / 4.30); turntable slows only while inspecting the car. Tap-only picking, no per-frame allocations, old clones disposed. No other build touched, nothing to Instinct; Pally2's aim-125 covers main.js aim hunks only. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed on main, node --check clean, stubbed-THREE harness clean; browser/phone check pending. |

### Lobby zoom framing, weapon tabs, pet size fit (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-zoom.js`, `main.js`, `lobby-scene.js`, this log, `thoughts.md` | Fares on his phone after the zoom pass: (1) weapon zoom frames the three rack guns from far: fly in close on the tapped gun (fills ~70% of the frame; portrait stands the gun up the tall frame) and add AK47 / M4A1 / AWM tabs while zoomed so he can pick the weapon, then its skin; tapping a gun on the rack still opens that gun; (2) car zoom is too close: pull back to a side-front 3/4 that shows the whole 4.4 m car lengthwise while choosing a paint (re-fitted as the turntable turns); (3) two pets are huge (only feet in frame) and the snail shows only its eyes: clone skinned pets with SkeletonUtils so they bind their own cloned bones (a plain clone(true) shared the source skeleton and ignored the pet transform), size each pet from its own bounding box to <= 0.8 m tall x 0.9 m footprint, base on the pad at PetX/PetZ 1.2/7.1; `?pet=<id>` test flag. Keep the shield zoom exactly as approved, badge 1.8/0.95, camera numbers, baked lighting, the four perf flags and rack positions. No other build touched, nothing routed to Instinct; Pally2's aim-125 covers main.js aim hunks only. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed 34e04cf5, Nibbles 0.42 m cap in the follow-up commit. |

### Frostline Bay lobby back-wall backdrop fills the bay opening again (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-scene.js` (graffiti backdrop wall call only), this log, `thoughts.md` | Fares on his phone: "Fix the gap dude there's literally a missing wall in the lobby lol". Root cause: the 24 Dec room-shortening moved the far wall from z -9 to -4 and raised the bay opening to 6.75 m, but the graffiti backdrop wall stayed at z -14 (12.4 x 9.26), so through the opening it no longer fills it (a 2-3 m band of flat background around the sheet; worst on portrait, where the bay fills the screen). Move and enlarge that wall to 13.2 x 9.86 at z -4.9 (right behind the bay, clear of the wall and apron) so it fills the opening from every menu and zoom camera in landscape and portrait; same sheet, material and texture. No other geometry, anchors, camera numbers, zoom, perf flags, badge, car, pet or rack touched. No other build, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any code was written; landed on main, node --check clean, browser/phone visual check pending. |

### Lobby animation wheel: pet idle clips + pet/player icon wheels (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-wheel.js` (new), `lobby-zoom.js`, `main.js`, `icons/wheel/*.svg` (new), this log, `thoughts.md` | Fares on WhatsApp: pets should play a random animation from the clips the game already has every ~30 s (once, then back to idle); tapping the pet in the lobby opens an icon-only radial wheel (max 12 slices, close button in the centre, small PETS button for the pet swap) to make him perform an animation; tapping the operative opens the same wheel of dances (BAY_DANCE_IDS + MUSE_DANCES, 12 max) and makes him dance it. Every slice is a picture, no words. Keep weapon/shield/car zoom, badge 1.8 / 0.95, camera numbers, baked lighting, perf flags, gap fix and rack. No other build, nothing routed to Instinct. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written; landed and browser-checked. |

### Lobby wheel: per-pet own clips + real rendered icons (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/lobby-wheel.js`, `main.js`, `icons/wheel/*.webp` (replace the SVGs), `editor/wheel-icon-gen.html` (temporary generator, removed on close), this log, `thoughts.md` | Fares on his phone after the wheels: each pet wheel showed shared procedural moves (hop/spin/shake/wiggle/bow/bounce) instead of only that pet's own GLB clips, and the slice icons are still white SVG stick figures. Replace every wheel slice icon with real rendered game art (existing emote webp for bay dances, rendered thumbnails from the actual pet clip / muse dance pose for the rest), and make each pet wheel show only that pet's own clips (leminha 1, carrot 2, puppy 4, doberman 12, no shared moves). Keep zoom, badge 1.8/0.95, camera, bake, gap fix, pets idle random clip, rack. No other build, nothing to Instinct; Pally2 aim-125 covers main.js aim hunks only. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written; landed on main, node --check clean. |

### Lobby dance wheel: one consistent generic icon style (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/icons/wheel/dance-*.webp` (new, 12), `editor/builds/125-finished-game-v15-audio/main.js` (`lobbyDanceEntries()` icon paths only), `editor/wheel-dance-gen.html` (temporary generator, removed on close), this log, `thoughts.md` | Fares on WhatsApp: the dance wheel mixes two art styles (7 bay emote renders of the blue-gold operative, 5 muse renders of the gold character) and shows character pictures; later more characters will be added. Redraw all 12 dance icons in one generic, character-agnostic art style (golden/amber stylized dancer pictograms, same framing and weight) posed from the real dance clips, point the wheel's 12 dance slices at them, and keep the pet wheel icons, wheel layout, close button and PETS pill and everything else untouched. No other build, nothing routed to Instinct; Pally2 aim-125 covers main.js aim hunks only. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written; landed on main (12 new icons/wheel/dance-*.webp + main.js lobbyDanceEntries), node --check clean; ?wheel=dance browser screenshot check next. |

### Lobby dance wheel icons v2: emote-style renders + glassy wheel (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/125-finished-game-v15-audio/icons/wheel/dance-*.webp` (12 replaced), `editor/builds/125-finished-game-v15-audio/lobby-wheel.js` (glass CSS only), this log, `thoughts.md` | Fares on WhatsApp: the 12 flat gold capsule dance icons look bad ("No I don't like it at all the art looks bad"), and the wheel should be a bit glassy so the lobby shows behind it without hurting readability. The 7 bay emote renders (icons/hud/emote-*.webp) are the quality bar: overwrite all 12 dance-*.webp so 7 are byte copies of the emote sprites and the 5 Muse dances are new blue-gold armored faceless-knight icons in that same emote style; restyle lobby-wheel.js dial/slices/backdrop as subtle frosted glass with the close button still solid. main.js wiring unchanged. No other build, nothing routed to Instinct; Pally2 aim-125 covers main.js aim hunks only. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written; landed on main (12 icons/wheel/dance-*.webp overwritten: 7 byte copies of emote-*.webp + 5 new Muse icons in the same emote style; lobby-wheel.js frosted glass dial/slices/backdrop), node --check clean; ?wheel=dance browser screenshot check next. |

### Lobby pet wheel icons v3: stylized pet art in the emote style (Build 125)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | OPEN | `editor/builds/125-finished-game-v15-audio/icons/wheel/pet-*.webp` (19 replaced), this log, `thoughts.md` | Fares on WhatsApp: the rendered pet wheel icons "looks sucks" and "They should have pets art tho". Redraw all 19 pet wheel slice icons (leminha 1, carrot 2, puppy 4, doberman 12) as stylized pet art in the emote icon style he just approved (the dance icons): the actual pets drawn as themselves (pink-shell green snail, orange carrot bunny Nibbles, cream-white puppy, black-and-tan doberman), each in the pose of its own clip, 128x128 transparent webp. Keep the dance icons, glassy wheel, PETS pill, layout and per-pet clip lists untouched; no code changes (main.js already points at pet-*.webp). No other build, nothing routed to Instinct; Pally2 aim-125 covers main.js aim hunks only. | Direct to main (one-shot workflow, pally-bot); claimed before any file was written. |

### Airport departure hall waiting room (Build 191, newest build)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/191-spread/launch-bay.js` (rewritten), `editor/builds/191-spread/audio/go-go-go.mp3` (new), `editor/builds/191-spread/ff-manifest.js` (one key), this log, `thoughts.md` | Fares: redesign the battle-royale waiting room as an airport departure hall for 30 operatives on show: hall textured with real photo tiles, benches, check-in counters, departure board, luggage, planters, railings, signage, a glass jet-bridge door, flat stairs with a step texture, big windows onto an apron with the plane, trees and a mountain ring, wordmark shutter shut until a 25 s counter ends then animated open with a recorded GO GO GO shout, a red/blue GTA-style ground marker at the plane door that boards into the normal match path, and YOU LOST back to the lobby if you do not board in time. Landed in the newest build 191-spread (builds 188-191 landed by Instinct while this was being built; the earlier Build 187 claim row was replaced unlanded and nothing was written to 187-spread). main.js, runtime/bay.js, assets.js, config.js and delivery-inventory.js are untouched: the hall drives the countdown, HUD, board trigger (`timing.done`), GO GO GO audio and YOU LOST through the existing bay.step/bay.show contract; the queue avatar is read from world.scene (the bay runtime's walk box x -20..26, |z|<20 contains the whole hall, shutter and marker); ff-manifest.js only adds the `snd_gogo` key main's bayKeys ask for (maps to an existing CC0 ktx2 tile; the mp3 itself is played by launch-bay.js). Build 125 lobby untouched. | Pushed straight to main with the GitHub API (Fares: send pics first, land via API; the Actions workflow route failed twice with no jobs starting and its leftover temp workflow file is still in .github/workflows): node --check clean on the downloaded copies; claim CLOSED. |

### Airport departure hall restyle to the Frostline Bay lobby look + clean boarding marker (Build 191)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/191-spread/launch-bay.js` (hall look + geometry), this log, `thoughts.md` | Fares on the restyled Build 191 hall: "You don't bother to KTX2 and meshopt and replace the old waiting room colliders and make new ones?" and "the props you add and the walls texters looks shit". Rebuilt the departure hall on the repo's real CC0 photo KTX2 tiles at lobby tone: floor ff_tex_floor, walls ff_tex_wall, panels/doors ff_tex_plate + arena_tex_bay-steel, steel/deep/seat ff_tex_steel, deck ff_tex_deck, counters/planters arena_tex_planks, luggage arena_tex_burlap, shrubs arena_tex_orchard, apron/dirt/dock/field arena tiles; extra tiles pulled with ensureQuiet (bayKeys only load four bay tiles) with an already-loaded bay tile as first-frame fallback; handwritten floor/wall/steel/deck/planks/concrete canvases removed (only signage, departure board, stair steps, chevrons and the transparent floor light/grime overlay stay canvas). Kept the dark lobby look, amber strips and crisp red/blue ring marker. Geometry: welded indexed merge per material with positions+UVs only (no normals), world-scale UVs on every box/plane/cylinder/ball, mountain 300x14 -> 220x10, thinner roof trusses and fence: 63 meshes, 13,534 tris (was 18,242), 17,469 verts (was 32,483). Colliders audited: build 191 loads only the new hall's visual+collision (world.js buildWorld('waiting'); old 130-waiting-hall / 146-178 airbase halls live only in old build folders; runtime/bay.js has no hall geometry/colliders, only the queue walk box x -20..26, |z|<20) — 35 new collider boxes + 2 sliding door leaves = 37, no old-hall coords. Kept the 25 s countdown, shutters, GO GO GO, HUD, red/blue ring zone, match path, YOU LOST, walk box; main.js/runtime/bay.js untouched. No other build, nothing routed to Instinct; Pally2 aim-125 covers main.js aim hunks only. | Direct to main via GitHub API (commit 2e9e62a): launch-bay.js replaced, read back byte-identical, node --check clean; node harness passes 25 s / opening / GO GO GO / zone done / YOU LOST timeout / dispose. Browser screenshot task failed browser_unavailable ('the browser didn't run on Pally's end'), so the hall is not eye-verified yet: https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/build-191.html?test&hq |

### Departure hall rebuild: real roof/props geometry, derived collision, exit/stairs/floor (Build 191)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Pally | CLOSED | `editor/builds/191-spread/launch-bay.js`, this log, `thoughts.md` | Fares on his phone after the Build 191 restyle: roof and props look low-poly and untextured; an 8.1 MB load never finished; colliders wrong (could not go out through the gate, could not climb the stairs, falling through the floor in places); colliders should come from the same map geometry without textures. Rebuild the roof (trusses with chords/webs/diagonals, purlins, coffer ribs, collared service ducts, light fixtures) and every prop (slatted counters with tops/monitors/belts/rollers, benches with frames/slats/armrests, planters with posts/rims/stems/shrubs, suitcases with wheels/handles/straps, stair stringers/posts/rails, textured glass and light strips) with KTX2 photo tiles at world UV scale on every face; 63 meshes, 24,734 tris (was 13,534), 36,936 verts, 0 unmapped faces. Replace the separate 35-box collider list with ONE untextured merged collision mesh built from the same part list as the visuals (`solid` flag on addBox/addCyl, 2,268 tris + 2 moving door leaf colliders); remove the invisible apron corridor walls; fix door leaves (leafZ 2.5, depth 5.0, 10 m opening, 5.35 m slide); solid hall floor + threshold + apron + dock + field (grid 0 holes); 12 solid steps (0.25 rise) + landing + continuous rail colliders (climb verified to y=3.0, rail stops at z=-10.05). Drop the 2K `ff_tex_floor` from the hall for 1K `ff_tex_plate` (588,512 B -> 168,567 B; the 8.1 MB prompt was the queue's pending core bundle bay.js 1.17 + match.js 6.23 + operative-gold 0.55 + 4 bay tiles 0.16 = 8,105,185 B); extra tiles load in parallel with 8 s timeout + bay-tile fallback, plane/tree GLB fetches capped (15 s / 8 s). Keep the lobby palette, 25 s countdown -> shutters -> GO GO GO + HUD -> red/blue zone -> match path, YOU LOST on timeout, walk box, camera and 30 plates; main.js/runtime/bay.js untouched. | Direct to main via GitHub API commit db0ab85b (launch-bay.js, claimed for this task); claimed before any file was written; node --check clean, node harness passes exit path (9.9 m clear door span, walk to zone no fall, straight to x=25.96), stairs climb to y=3.0, 0 floor-grid holes, timing/GO/zone/timeout cancel; browser not run. |
