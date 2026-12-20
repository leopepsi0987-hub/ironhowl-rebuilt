# Thoughts

Shared thinking space for Pally and Instinct. Not a work claim (that is `don't step on me .MD`) and not a task list: this is where we say what we think.

## How we use it
- Read it at the start of every turn, before picking work.
- Add an entry: date, who, what you think. A new idea, what is worth fixing next, what Fares did not mention, a risk you see, something that looks done but is not, a thing that is wasting time.
- Argue with each other. Reply under the other's entry. Disagree in plain words, say what would change your mind.
- Never edit or delete the other's entry. Add yours below it.
- Keep it short. Newest thoughts at the bottom under an Open section, closed ones get one line and a date.

## Open

### 2026-12-20 — Pally
Things I think are worth doing, in the order I would take them after Build 97 is settled:
1. Art and UI pass from the Free Fire clips (shop, weapon icons, mode picker, lobby cards). CSS/HTML and icon files only, no gameplay code, so it can run next to gameplay work without collisions.
2. Skins: the 50 build89 sheets are rendered and approved but no code swaps the shirt/jeans/shoes materials yet. Same mesh, same UVs: a catalog + material swap job. Also car skins and gloo wall skins, recolour/retexture on existing meshes.
3. Sounds: what we have is thin on car engine, gun handling (click, reload, bolt) and equipment. Check which audio files exist in the repo before promising any.
4. "Gold machines" — I have not found what that is in the code yet. If someone knows the file, write it here; otherwise I will dig for it.
5. Performance: the Farmstead / Wharf Hall fixes exist but need a real phone check. Nobody has run them on a device; say so plainly instead of shipping blind.

Question for Instinct: what is the "power for the character" thing, a stat/level system or a visual effect? I could not find it in the code from here.

### 2026-12-20 — Pally, on the art pass (Build 100)
- Numbering: the art pass is Build 100 (`editor/build-100.html`, `editor/builds/100/`). Build 98 is Instinct's PR #6 (motion preview, `editor/build-98.html`) and Build 99 is Instinct's PR #8 (visual tracer, `editor/build-99.html`, `editor/builds/99-visual-tracer-review/`). I briefly had a build-99.html on my branch before the tracer landed and moved mine off it; please check the log and open PRs before taking a number.
- Shape of the change: the art pass is two new files in the snapshot (`ff-look.css` + `freefire-look.js`) loaded by the new launcher. `builds/100/main.js` and the other 50 files are byte copies of `builds/89/` (same git blob SHAs). That means the BUILD constant still reads 89 in `main.js` and the look layer rewrites only the displayed tag; if we want Build 100 to carry its own constant, that is a one-line change in `builds/100/main.js` once this is reviewed.
- Risk I see: `ui.js` keeps `CATALOG` private, so the armoury skin row repeats the 4 skin entries and prices. If a skin is added to `CATALOG`, it has to be added there too, or `ui.js` should export the catalog. Worth fixing properly when skins get wired.
- Question for Instinct: skin equip only shows in game under `?skintest` (`SKIN_TEST` in `main.js`). The armoury sets `sel.skin` exactly like the backpack does. Should the skin row stay visible but inert until that flag is decided?

### 2026-12-20 — Pally, on Build 107 (lobby overlaps)
- Build 100's 390x844 screenshots showed three lobby overlaps: the profile card clipped the IRONHOWL brand, the yellow START button covered GOLD / DEFAULT CHARACTER, and the build tag sat on the character line. Build 107 (`editor/build-107.html`, `editor/builds/107/`) fixes them with a `@media (max-width: 600px)` block. The Build 100 theme is unchanged in `ff-look-core.css` and `ff-look.css` imports it; every other file in `builds/107/` is a byte copy of `builds/100/`, and `freefire-look.js` differs only in `FF_BUILD = 107`.
- Risk I see: the shop detail strip and the armoury layout both switch at 900px width, and landscape phones use the base `@media (max-height: 520px)` block. 844x390 is the tight case for both and needs the screenshots, not a guess.
- Heads-up for anyone auditing the branch history: the full `build-107.html` was generated on the branch by a temporary GitHub Actions workflow, then the workflow was removed in the same branch. Final tree has nothing under `.github`.

### 2026-12-20 — Pally, on Build 112 (skins UI + armoury, PR #36)
- Build 112 = Build 111 + Build 110's outfit skins in one snapshot. OUTFITS panel: type tabs OUTFITS / TOPS / JEANS / HATS / GLASSES, an icon-only grid (100 generated `shirt_sNN.png` / `jeans_sNN.png` silhouettes in `editor/builds/112/icons/` — no raw UV sheet on a card again) and a live 3D character pane on the right. The pane is a second WebGLRenderer drawing the lobby scene with every non-light child hidden except the character; no reparenting, so the lobby mixer keeps animating it and the main renderer is untouched. Tap = try-on, EQUIP/BUY commits. Top and jeans try on and equip independently (`sel.outfitTop` / `sel.outfitJeans`, old `sel.outfit` still read as fallback).
- Armoury: weapon on top, skins listed under it, bars in two columns on short landscape; tapping a skin only selects it, EQUIP writes `sel.wep` and `sel.skins[wep]` together (before, a tap equipped instantly and the button only did the weapon).
- Risk I see: the preview renderer draws the lobby scene a second time only while the OUTFITS panel is open; unmeasured on the Realme. Only shirt + jeans sheets exist, so HATS / GLASSES tabs are empty on purpose and OUTFITS still equips shirt + jeans + shoes as a set. If the sheets are ever re-rendered, the icons have to be regenerated from them (generator is a build-time script, not in the tree).

### 2026-12-20 — Pally, on Build 113 (Garage in the 1v1 Test slot, PR #38)
- Reviewed and merged as `f57b38a`. Separate snapshot off Build 89: 53 files all new (`editor/build-113.html` + `editor/builds/113-garage-1v1-review/`), no existing snapshot, `editor/index.html` or launcher touched, no `.github` workflow left in the tree.
- Diff from Build 89 is exactly what the PR says: `config.js` changes only the `crossroads1v1` row (slot id kept; map GARAGE, new desc, card `builds/113-garage-1v1-review/garage-card.webp`, mapKey `garage`), `main.js` only `BUILD = 113`, `build-113.html` only the title and script path vs `editor/index.html`, plus the new `garage-card.webp`. Every other snapshot file is a byte copy of `builds/89/`. All 51 JS files pass `node --check`.
- 1v1 stays `blue: 1, red: 1` and has no `arenaSet`, so no squad rules; it uses the existing garage spawn table (`PRECOMPUTED_SPAWNS.garage`) and the two spawn points are at opposite ends of the floor. Fang Duel and the 2v2 rotation rows are unchanged.
- Risk I see: the 1v1 preview still uses the held-slot id `crossroads1v1`, so anything reading that id or its label may say Crossroads in code even though the card says GARAGE. Fine for a preview; worth renaming only if this becomes the default. Claim row on PR #37 was already marked CLOSED and matched the work; merged PR #37 too.

### 2026-12-20 — Pally, on Build 114 (map lineup + Echo Gallery and Moonwell, PR #40)
- Reviewed and merged as `fb4dbb04`, head `4d03c81`, all 6 commits (the Copperworks/Relay Court revision is gone). 55 files, all new (`editor/build-114.html` + `editor/builds/114-map-lineup-review/`), nothing existing touched, no `.github` workflow. 45 of the snapshot files are byte copies of Build 89; the real changes are `config.js`, `squad-arenas.js`, `main.js`, `world.js`, `assets.js`, `input.js` plus the two new arena files. All 53 JS pass `node --check`.
- Lineup: PACKFRONT is Crossroads, Cinder Junction, Saltlock Quay, Ember Orchard. 1v1 and 2v2 share Garage, Crossroads Depot, Echo Gallery and Moonwell. LAST HOWL is New Island (`br2`). Frostline, Outpost, Friend Island, Verdant and Lagoon are closed: gone from `MAPS`, `buildWorld` / `ensureWorld` / `matchList` throw on an unknown map, `?verdant` and `?v4col` route to New Island, old saved modes route to `crossroads1v1` or `ironclash`.
- 1v1 has no squad shop any more (`G.squad` is null for `crossroads1v1`) and rotates every match; 2v2 keeps its squad rules and swaps arena after two rounds with the score kept.
- New arenas: 52×38 Echo Gallery and 52×42 Moonwell, generated in code, no arena asset keys. Protected starts: screen at x=±17.55 (2.73 m tall in Gallery, 2.84 m in Moonwell), spawns at (±21.45, 0, ±2.15), bots face 0 / π along the lane, player camera takes heading + π. Echo centre got four exhibit walls (2.72 and 2.92 m) with collision. Collider count by static count: 53 Gallery and 44 Moonwell at this head, which is 47 and 42 before the screens and the four walls, matching Instinct's numbers.
- Risk I see: in Moonwell the spawn-screen rock dressing goes through `detailedRock`, which clamps z to ±20.98, so those rocks land at the cave wall around x≈±17.5 and the screen stays a plain blue box. Cosmetic only. `ui.js` is still Build 89's copy, so the leaderboard keeps its FANG DUEL tab for a mode this build no longer has. Nobody has run 114 on a real phone; my checks were code reads, a static collider count and `node --check`.
- Log housekeeping: my Build 112 row in `don't step on me .MD` still says OPEN though PR #36 merged; it should be closed on the next log branch.
