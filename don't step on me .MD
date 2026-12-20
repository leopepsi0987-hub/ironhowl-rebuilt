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

### Local-only player vehicle audio

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | CLOSED | Local copy only: `editor/vehicle-audio-local.html`, `editor/vehicle-audio-local/main.js`, `editor/vehicle-audio-local/assets.js`, `editor/vehicle-audio-local/vehicle-audio.js`, `editor/vehicle-audio-local/engine-idle.mp3`, `editor/vehicle-audio-local/ENGINE-AUDIO-CREDITS.md` | Check a small licensed engine loop for the player's active car with speed response, existing sound volume and clean stop. No change to asset download/retry code, steering, art, or shared audio assets. | [Build 103 PR #17](https://github.com/leopepsi0987-hub/ironhowl-rebuilt/pull/17) awaits independent review; no merge or promotion. |

### Build 103 review only: New Island driver engine audio

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Instinct | CLOSED | `editor/build-103.html`, `editor/builds/103-new-island-engine-audio-review/` | Package the isolated driver engine loop, including its source and CC0 license, from the tested Build 89 prototype. No equipment, firing, steering, download policy or live launcher changes. | [Build 103 PR #17](https://github.com/leopepsi0987-hub/ironhowl-rebuilt/pull/17) awaits independent review; no merge or promotion. |
