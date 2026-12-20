# Ironhowl Garage animation handoff

## Which build to open

| Build | Launcher | Scope |
| --- | --- | --- |
| 96 | [Garage animation review](../editor/garage-animation-review.html?animation=1) | Solo Garage test: unarmed crouch stride, low bandage, AK crawl |
| 95 | [Original crouch-only test](../editor/touch-response-test.html?animation=1) | Prior review, unchanged |
| 89 | [Main editor build](../editor/index.html) | Main game, unchanged |

For local playback, serve the repository root with `python3 -m http.server 8080` and open `/editor/garage-animation-review.html?animation=1`. For browser play on the published site, open the Garage review launcher, then press Start. It opens solo Garage and starts on fists. Crouch and move sideways in the center to see the new stride. For bandaging, tap **Set up bandage test**, crouch or lie down, then tap the medkit. Equip the VYPR-7 (internal ID `ak47`) in weapon slot 1 and go prone to try the rifle crawl. Move in all four directions in the flat central lane.

## Source and checks

- The snapshot is in `editor/builds/96-garage-animation-review/`. Starting points: `main.js` wires the preview, `garage-crouch-review.js` is the Build 95 stride, `garage-bandage.js` handles hand motion, and `garage-rifle-crawl.js` handles the low rifle pose and grip. New motions use existing game animations or code. No new animation binaries are required.
- The mobile-layout control test covered entering the match, activating the practice medkit, crouched and prone healing, joystick cancellation, and retrying successfully. The kit is spent on use, as in the existing game. Healing still takes 3 seconds and restores 75 HP. Sampling on the flat floor found no crouch-bandage shoe penetration. The AK checks sampled all four travel directions plus stops: the left hand stayed on the grip, the weapon did not intersect the head or torso, and sampled floor clearance was at least 4.5 cm.
- These are solo flat Garage checks. The broader map, actual phone FPS, multiplayer, and slopes were not certified. In particular, don't promote the crouch stride to BR terrain without rechecking the shoe mesh on slopes. The preview doesn't change the main mover, camera or aim.

## Not part of Build 96

- The incoming animation pack and anything built from it: revised unarmed/Deagle/rifle jumps and landings, new unarmed and pistol crawl, knockdown/get-up, earlier pack-based crouch variants, prone-to-crouch, and standalone rifle reload. Keep those animation files out of public branches until the source license and the exact browser distribution are confirmed. The last two also need animation cleanup.
- Low grenade throws, weapon-specific cycle/reload gaps, broader slope QA, and the pending skin work are not in this preview.
- Alternatives for the next pass: use original game clips where practical. [Quaternius Universal Animation Library](https://quaternius.itch.io/universal-animation-library) is a CC0 source candidate for jump start, loop, and land. [Quaternius forward crawl via KinemIQ](https://kinemiq.app/animations/crawl-fwd-loop/) and [backward crawl](https://kinemiq.app/animations/crawl-bwd-loop/) are CC0 candidates. These are not retargeted or tested in this build. Keep root motion out of the game mover and check the rendered soles, pose speed and hand/weapon contact before replacing stock.
