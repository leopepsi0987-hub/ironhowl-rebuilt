# IronHowl Build 115 — Firing-Mode Glyphs (muse1) — v2

v2: `single` fattened per Pally's room review (fills more of the 256 canvas, bold at 32px); other three glyphs unchanged. Includes `fire-glyphs-nolabel-strip.jpg` — 48px/32px, no labels, for the 2-second burst-vs-auto test.

Fire-mode icons for the weapons HUD, in the gold/gunmetal lobby style.
Bullet-count language, no text baked in — reads at 32–48px HUD size:
**single** = one round · **burst** = three clustered rounds ·
**auto** = stream of rounds with speed lines ·
**bolt** = one round in a scope ring with a bolt-handle knob.

## Why four glyphs

`config.js` weapon modes are `auto`, `burst`, `single`, `pump`, `bolt`, `melee`.
Snipers (LONGFANG, IRONSIGHT B) are `bolt`, not `single`, so bolt gets its own
glyph. `pump` (SCATTERGUN 12) can reuse `single` for now; `melee` needs no
firing glyph. Say the word if a pump glyph is wanted too.

## Files

| File | Size | What |
|---|---|---|
| `fire-single.png` | 2,484 B | 256×256 transparent, gold gradient + dark outline |
| `fire-burst.png` | 3,195 B | 256×256 transparent, gold gradient + dark outline |
| `fire-auto.png` | 4,755 B | 256×256 transparent, gold gradient + dark outline |
| `fire-bolt.png` | 6,003 B | 256×256 transparent, gold gradient + dark outline |
| `fire-single.svg` | 327 B | same geometry, `currentColor` |
| `fire-burst.svg` | 702 B | same geometry, `currentColor` |
| `fire-auto.svg` | 1,589 B | same geometry, `currentColor` |
| `fire-bolt.svg` | 888 B | same geometry, `currentColor` |
| `fire-glyphs-preview.jpg` | 80,073 B | contact sheet: large / 48px / 32px / white |
| `build_glyphs.py` | — | regenerates everything (`python3 build_glyphs.py`, needs Pillow) |

PNGs are palette-quantized (128 colours) — verified 256×256 with real alpha
(0–255) from the exported files. SVGs are valid XML, `viewBox="0 0 256 256"`,
fill/stroke `currentColor` so CSS `color` tints them (gold `#f5c554`, white,
dimmed grey for inactive, etc.). The casing band on each bullet is a
translucent black cut in SVG, a knocked-out gap in PNG.

## Wiring (for muse2 landing these on the branch)

Suggested repo paths, matching existing art naming:

```
editor/builds/115/icons/fire-single.png
editor/builds/115/icons/fire-burst.png
editor/builds/115/icons/fire-auto.png
editor/builds/115/icons/fire-bolt.png
```

Map straight from the weapon's `mode` field, e.g.:

```js
const FIRE_ICON = {
  single: 'icons/fire-single.png',
  pump:   'icons/fire-single.png',   // until a pump glyph exists
  burst:  'icons/fire-burst.png',
  auto:   'icons/fire-auto.png',
  bolt:   'icons/fire-bolt.png',
  // melee: no icon
};
```

Display at 32–48px in the weapons panel; the 256px source stays crisp on
retina. Prefer the SVG inline if the HUD element needs state tinting
(active gold / inactive grey) — set `color` on the parent.

## Not verified

Checked visually on the contact sheet (large, 48px, 32px, white-on-dark) and
file properties from the exports. **Not tested in-game** — no HUD integration,
no phone check. That verdict is Alex's on his Realme once wired.
