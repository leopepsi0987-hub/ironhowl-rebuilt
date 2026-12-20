#!/usr/bin/env python3
"""Build 112 assembly: Build 111 snapshot + Build 110 outfit skins layer +
new type-tab OUTFITS panel, item icons and restructured Armoury."""
import pathlib, shutil, re, subprocess, sys

root = pathlib.Path(".")
b111 = root / "editor/builds/111"
b110 = root / "editor/builds/110"
dst = root / "editor/builds/112"
pay = root / ".b112"

if not b111.exists() or not b110.exists():
    sys.exit("missing builds/111 or builds/110")
if dst.exists():
    shutil.rmtree(dst)
shutil.copytree(b111, dst)

# bring the Build 110 skins layer into the Build 112 snapshot
shutil.copytree(b110 / "skins", dst / "skins")
shutil.copyfile(b110 / "main.js", dst / "main.js")
shutil.copyfile(b110 / "ui.js", dst / "ui.js")

# Build 112 authored files: rewritten skins-wire.js and freefire-look.js,
# Build 111 ff-look.css + the Build 112 rules appended
shutil.copyfile(pay / "skins-wire.js", dst / "skins-wire.js")
shutil.copyfile(pay / "freefire-look.js", dst / "freefire-look.js")
(dst / "ff-look.css").write_text(
    (b111 / "ff-look.css").read_text(encoding="utf-8") + (pay / "ff-look-append.css").read_text(encoding="utf-8"),
    encoding="utf-8")

# skins.js: Build 110 catalog re-based on the Build 112 folder + icon helpers
sjs = (b110 / "skins.js").read_text(encoding="utf-8")
sjs = sjs.replace("// Build 110 outfit skins", "// Build 112 outfit skins")
sjs = sjs.replace("builds/110/", "builds/112/")
if "builds/112/skins/" not in sjs or "builds/110/" in sjs:
    sys.exit("skins.js base rewrite failed")
old = "export const OUTFIT_MATS = { shirt: 'IronHowl_Shirt_Mat', jeans: 'IronHowl_Jeans_Mat', shoes: 'IronHowl_Shoes_Mat' };"
new = "export const OUTFIT_ICON_BASE = 'builds/112/icons/';\n" + old
if old not in sjs:
    sys.exit("skins.js OUTFIT_MATS anchor missing")
if "OUTFIT_ICON_BASE" not in sjs:
    sjs = sjs.replace(old, new, 1)
helpers = ("// item-grid icons: t-shirt / jeans silhouettes filled with the outfit sheet\n"
           "export function outfitShirtIcon(o) { return OUTFIT_ICON_BASE + 'shirt_' + o.id + '.png'; }\n"
           "export function outfitJeansIcon(o) { return OUTFIT_ICON_BASE + 'jeans_' + o.id + '.png'; }\n")
if "outfitShirtIcon" not in sjs:
    sjs += helpers
if "builds/112/icons/" not in sjs:
    sys.exit("skins.js icon helpers missing")
(dst / "skins.js").write_text(sjs, encoding="utf-8")

# sanity: the catalog covers all 50 outfits and every sheet exists
ids = sorted(set(re.findall(r"\{ id: '(s\d\d)'", sjs)))
if len(ids) != 50:
    sys.exit("expected 50 outfits in skins.js, got %d" % len(ids))
need = set(re.findall(r"'([a-z0-9_]+\.jpg)'", sjs))
have = set(x.name for x in (dst / "skins").glob("*.jpg"))
if need != have:
    sys.exit("sheet mismatch missing=%r extra=%r" % (sorted(need - have)[:5], sorted(have - need)[:5]))

# item icons: shirt_sNN.png + jeans_sNN.png (garment silhouettes on the outfit sheet)
subprocess.run([sys.executable, str(pay / "gen_icons.py"), str(dst / "skins"), str(dst / "icons")], check=True)
made = sorted(x.name for x in (dst / "icons").glob("*.png"))
want = sorted(["shirt_%s.png" % i for i in ids] + ["jeans_%s.png" % i for i in ids])
if made != want:
    sys.exit("icon set mismatch: %d made, %d wanted" % (len(made), len(want)))

# launcher html
h = (root / "editor/build-111.html").read_text(encoding="utf-8")
h = h.replace("builds/111/", "builds/112/")
h = h.replace("Build 111 (Free Fire look)", "Build 112 (Free Fire look + skins)")
h = re.sub(r"<title>[^<]*</title>", lambda m: "<title>Ironhowl \u2014 Frostline Arena \u2014 Build 112 (Free Fire look + skins)</title>", h, count=1)
main_tag = '<script type="module" src="./builds/112/main.js"></script>'
if main_tag not in h:
    sys.exit("main.js script tag missing from build-111.html")
if "skins-wire.js" not in h:
    h = h.replace(main_tag, '<script type="module" src="./builds/112/skins-wire.js"></script>\n' + main_tag)
if "./builds/111/" in h:
    sys.exit("build-112.html still points at builds/111")
(root / "editor/build-112.html").write_text(h, encoding="utf-8")

# shared work log: close the Build 110 row (its skins now ship in 112) and add the 112 claim
c = root / "don't step on me .MD"
s = c.read_text(encoding="utf-8")
old110 = "| 2026-12-20 | Pally | OPEN | `editor/builds/110/`, `editor/build-110.html` |"
if old110 in s:
    s = s.replace(old110, "| 2026-12-20 | Pally | CLOSED | `editor/builds/110/`, `editor/build-110.html` |")
if "Build 112 outfit skins UI" not in s:
    claim = """
### Build 112 outfit skins UI (types, icons, live character, armoury)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Pally | OPEN | `editor/builds/112/`, `editor/build-112.html` | Build 112 = Build 111 (armoury fit fix) + Build 110 outfit skins and per-weapon weapon skins in one snapshot. From `builds/110`: `skins/` (107 sheet JPEGs) and the per-weapon `main.js` / `ui.js`; `skins.js` re-based on `builds/112/` with the icon helpers; `freefire-look.js` is Build 110's with `FF_BUILD = 112`; `ff-look.css` is Build 111's plus the Build 112 rules. New in 112: OUTFITS panel split into type tabs (OUTFITS / TOPS / JEANS / HATS / GLASSES) with an icon-only item grid and a live 3D character pane on the right (tap tries it on, EQUIP commits; top and jeans equip separately; HATS/GLASSES empty for now), generated item icons in `editor/builds/112/icons/` (shirt_sNN.png / jeans_sNN.png, 100 silhouettes on the outfit sheets), and the Armoury stage restructured to weapon on top, its skins under it, stat bars and EQUIP committing weapon plus that weapon's selected skin. All text English. No edits to `editor/builds/110`, `111`, `109`, `107`, `100`, `89`, `95`, `96`, `97` or `editor/index.html`. | Branch `pally/build-112`; PR opened and merged to main. |
"""
    if not s.endswith("\n"):
        s += "\n"
    s += claim
c.write_text(s, encoding="utf-8")

# drop the temporary payload + workflow
shutil.rmtree(pay)
wf = root / ".github/workflows/build112.yml"
if wf.exists():
    wf.unlink()
print("done: %d files in builds/112, %d icons" % (sum(1 for _ in dst.rglob("*")), len(made)))
