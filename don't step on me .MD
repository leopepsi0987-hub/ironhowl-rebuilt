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
| 2026-12-20 | Instinct | OPEN | `editor/build-99.html`, `editor/builds/99-visual-tracer-review/` | Move the visible third-person tracer start from the hidden camera gun to the rendered barrel. Verify it does not change aim, damage, cover or ammo, using existing weapons. Isolated review only, with no changes to existing builds. | Planned `instinct/visual-tracer-preview-99`; separate from the Build 98 animation review and Pally's Build 97. |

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

### Mixamo animation wiring retarget to Build 125

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-22 | Pally | CLOSED | `editor/builds/125-mixamo-wiring/`, `editor/models/mixamo/mixamo-1..8.glb` (new, same GLB blobs as the PR #80 branch), `editor/assets-manifest.json` | Retarget the 44 Mixamo clips wiring from PR #80 onto a new Build 125 candidate: copy the published Build 123 snapshot (`editor/builds/123-cumulative-review/`) to `editor/builds/125-mixamo-wiring/` with the 8 meshopt GLB packs and the assets.js/main.js animation-state changes from branch `pally/mixamo-anim-wiring` (head e9cdbf78), plus the 8 pack sizes in the manifest. Build 123 and its launcher stay exactly as published; no other build, aim/UI or default launcher files touched. | Branch `pally/mixamo-125`; PR for room review, not merged. |

### Build 125 PR #81 review fixes (muse2 knockdown verdict)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-22 | Pally | CLOSED | `editor/builds/125-mixamo-wiring/assets.js`, `editor/builds/125-mixamo-wiring/main.js` | Fix muse2's two PR #81 findings: keep vertical (Z) Hips travel on Mixamo clips except `mx_down_crawl` so knockdown/get-up/fall/land keep their height drop; derive the get-up guard from `mx_get_up`'s own clip duration / timeScale (1.80s at 1.5x) instead of hardcoded 0.95s. | Branch `pally/mixamo-125`, on top of 0a50fb42; PR #81. |

### 10-dance pack wiring (muse2)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-22 | muse2 | OPEN | `editor/builds/125-mixamo-wiring/assets.js`, `editor/builds/125-mixamo-wiring/main.js`, `editor/builds/125-mixamo-wiring/bay-dance-icons.js`, `editor/models/mixamo/mixamo-dances.glb` (new), `editor/assets-manifest.json` | Wire Muse1's 10-dance pack: robot_hip_hop already ships as a bay dance, so 9 new clips (step_hip_hop, chicken, twist, ymca, macarena, samba, northern_soul, house, swing) in one lazy meshopt pack, Hips horizontal drift stripped, Z kept. Lobby DANCES + BR-queue wheel paging (16 dances, 8/page), move/jump interrupts. No published snapshot or launcher touched. Not phone-tested. | Branch `muse2/dance-pack` stacked on `pally/mixamo-125`; Pally merges. Binary GLB rides zip to Pally if connector push cannot carry it. |
