# Ironhowl: Frostline Arena (Rebuilt)

Ironhowl is a browser-based 3D shooter rebuilt from the original project's recovered models, sounds and animations. The client uses JavaScript ES modules, Three.js and WebGL. The public game is a static site. There is no required npm install, bundler, or backend setup for a local solo smoke test.

**Start with Build 89 for main-game work.** Build 96 is a separate Garage animation preview, not a promotion to the main game. The HTML launcher, not the largest number under `editor/builds/`, tells you what a URL runs.

## Run the game

```sh
git clone https://github.com/leopepsi0987-hub/ironhowl-rebuilt.git
cd ironhowl-rebuilt
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local editor](http://127.0.0.1:8080/editor/). Use a recent browser with WebGL; don't open the HTML through `file://`. Some previews use a GitHub Pages project-prefixed `/ironhowl-rebuilt/` path or their own asset-routing rules. For those, use the checked public launcher or serve the checkout under the same prefix. The first run or an isolated preview can ask to download game assets. Use a separate browser profile for a cold-cache check; don't clear a player's existing data to force one.

On desktop: WASD to move, mouse to look, Shift to sprint, Space to jump, C to crouch, R to reload, and right mouse to aim. On touch: left joystick, right-side drag to look, plus dedicated weapon and stance controls. Use the lobby's controls/settings for other bindings. The mode picker is driven by `config.js`; examples include Packfront, 2v2, Last Howl, Fang Duel and Explore. The Garage animation previews enter a solo test mode.

## Which launcher runs what?

| Launcher | Snapshot | Use |
| --- | --- | --- |
| [Main game](https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/) ([source](editor/index.html)) | [`editor/builds/89/`](editor/builds/89/) | Normal game and baseline for regressions. |
| [Build 96 Garage animation preview](https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/garage-animation-review.html?animation=1) ([source](editor/garage-animation-review.html)) | [`editor/builds/96-garage-animation-review/`](editor/builds/96-garage-animation-review/) | Flat Garage review for unarmed crouch stride, crouched and prone bandaging, and AK crawl. No imported animation pack. |
| [Build 95 crouch-only preview](https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/touch-response-test.html?animation=1) ([source](editor/touch-response-test.html)) | [`editor/builds/95-garage-animation-test/`](editor/builds/95-garage-animation-test/) | Previous Garage review. This URL does not include the later bandage and AK work. |
| [`editor/farmstead-stability-test.html`](editor/farmstead-stability-test.html), [`editor/wharf-hall-test.html`](editor/wharf-hall-test.html) | Build 92 and Build 93 | Older, isolated BR performance QA. Other named launchers in `editor/` also have their own targets. They are not main. |
| Project root [`index.html`](index.html) | Root [`src/`](src/) | Legacy rebuild entry, distinct from `/editor/`. |

The repo also preserves [`editor-preview-pally/`](editor-preview-pally/), [`editor-preview-muse1/`](editor-preview-muse1/), and [`editor-preview-br2-parked/`](editor-preview-br2-parked/). These are separate historical previews, not alternate production entry points. Use [the Garage animation handoff](docs/garage-animation-handoff.md) for Build 96's controls, code entry points, measured checks, and matching source candidates.

## Where to make a change

For the main game, read files under [`editor/builds/89/`](editor/builds/89/) as the shipped baseline. For a preview bug, read the module referenced by that preview's HTML and work from its numbered snapshot. **Don't assume `editor/src/` matches either one.** It is the development input documented by the stamp script, but the current Build 89 snapshot contains newer files not in `editor/src/`. Reconcile it against the intended baseline before using it to produce a release.

| Area | Starting files in the selected snapshot |
| --- | --- |
| Lifecycle, lobby, selected mode, game loop, input-to-mover and animation dispatch | `main.js` |
| Controls, touch layout/editor, HUD and weapon slots | `input.js`, `ctledit.js`, `ui.js`, `weapon-slots.js` |
| Mode definitions, tuning, weapons and damage | `config.js`, `combat.js`, `items.js`, `gloo-damage.js` |
| Actors, movement/collision, maps and AI | `actors.js`, `world.js`, `bots.js`, `squad-arenas.js`, `crossroads-world.js`, `br2-world.js` and the map-specific helpers |
| Animations and character asset load | `assets.js`, `actors.js`, `jump-poses.js`, `self-heal.js`, plus pose selection in `main.js`. Build 96 adds `garage-bandage.js` and `garage-rifle-crawl.js`. |
| Battle Royale | `br-entry.js`, `br-vehicles.js`, `br-carry.js`, `br2-*`, and `main.js` for match state |
| Remote leaderboard adapter | `online.js`. Local smoke tests don't need remote credentials; don't submit test scores to the live service. |

[`editor/models/`](editor/models/), [`editor/art/`](editor/art/), and [`editor/audio/`](editor/audio/) are shared by editor snapshots. [`editor/vendor/`](editor/vendor/) contains the browser modules loaded through the HTML import map. [`editor/assets-manifest.json`](editor/assets-manifest.json) describes asset byte sizes for the editor download flow; check the manifest and loader when changing an asset path or file. The similarly named directories at the repository root support the older root launcher. Don't delete one copy just because a filename occurs twice.

## Collaboration rules

- No direct pushes to `main`. Put every change on its own branch and open a pull request, including documentation changes. The PR must say what changed, which build number it produces (or **none** for docs), and what was tested.
- The other contributor reviews before merge. Don't merge your own PR, and don't treat a build passing its checks as approval.
- Review a candidate without changing `editor/index.html`. Changing the main launcher to promote a tested build takes a separate PR after the other contributor has checked it.
- Keep shipped numbered directories immutable. A fix gets the next unused number. Leave existing preview folders untouched while they are under review; a separate candidate goes in a new folder, and promotion is a separate review. Check public branches, PRs and announced in-flight work before picking a number. In particular, Garage Build 96 is already a published preview; don't reuse its visible number for a different candidate.

## Validate and publish without changing the wrong build

1. **Name the target first.** Check the launcher's module path, visible lobby/HUD build number and Git baseline. Make changes on a branch and open a pull request. For review only, add a new numbered directory and standalone launcher, not a modification to `editor/index.html` or a previously published snapshot.
2. **Play the actual path you're changing.** Serve over HTTP. Open the console and Network panel, then enter a match from Start and exercise the affected controls. Check for failed asset requests, uncaught errors and wrong cache reuse. Use desktop and a touch viewport; real phone performance needs a separate on-device check. Capture gameplay for pose reviews. Preserve renderer resolution and quality for comparisons.
3. **Compare one baseline and one candidate.** For movement/animation, keep the same map, avatar, weapon, inputs and camera; check takeoff/landing or stance changes, feet on the actual surface, and both hands on the weapon. Try transitions, stops and ramps separately from a flat-floor test. For performance, compare the same route and scene. Headless screenshots, draw counts and triangle counts are not device FPS. For large downloads, check fresh load, reload/cache, cancel or interruption, and resume/retry.
4. **Check the release diff before pushing your branch.** Don't edit or delete a published numbered snapshot. Add a new one; give changed shared assets or vendor modules new URLs so existing snapshots can keep their dependencies. Review [`scripts/EDITOR-RELEASE.md`](scripts/EDITOR-RELEASE.md) and [`scripts/stamp-editor-build.py`](scripts/stamp-editor-build.py). The script copies `editor/src/`, increments from the editor index and rewrites `editor/index.html`; it is a **main release tool**, not a preview tool. **Do not run it against the current checkout:** it would add `editor/builds/90/` and point main at it even though the Farmstead preview already uses Build 90, and it would copy the older `editor/src/` tree, not the shipped Build 89 code. Pick a free number across both main and preview snapshots, verify the source tree against the intended baseline, and do not run it blindly.
5. **Verify deployment, not only the commit.** The public project Pages site deploys from `main` at the repository root. Once Pages finishes, load the exact public URL in a fresh session, check the number under Start and in the HUD, and play the changed feature. For preview-only releases, verify `/editor/` still loads the same build. Record the commit, playable URL, checked paths and what was not tested. A public repository branch and a Pages preview are both public; neither is private because its name or URL is hard to guess.

## Known open work and asset boundaries

- **Full animation batch:** Build 96 contains only the approved stock crouch stride, visible low bandaging and stock/code AK crawl. It was checked in solo Garage on flat terrain, including all four AK travel directions and heal cancellation/retry. BR slopes, multiplayer and real-device FPS are not certified. Its scope, test steps and limits are in the [handoff note](docs/garage-animation-handoff.md).
- **Unpublished animations:** Revised unarmed/Deagle/AK jumps and soft landings, unarmed and pistol crawls, knockdown/get-up and other pack-derived work are not in Build 96. The incoming clips and derived animation-only files stay out until their source and distribution rights are verified or they're replaced. Prone-to-crouch, the new rifle reload and low grenade motions also need visual work. Keep gameplay timing distinct from visual changes. No pending skin work is included in Build 96.
- **BR performance:** Recheck known Farmstead and Wharf Hall trouble spots on the main build and a real phone before promoting experiments. A test launcher or a faster local frame/triangle count doesn't close those reports. Keep quality constant and record the scene and build number.
- **Assets and services:** The upstream recovery archive is separate from this public repo. Don't commit raw incoming packs, private archives, license-restricted derivatives, credentials, tokens or service-role keys. Don't change access on another person's behalf. Track source, license, version and file for new assets; see [BR external asset notes](docs/br-external-assets.md). Treat anything served by Pages as downloadable by anyone. For remote service work, review backend policies separately and keep admin credentials server-side.
