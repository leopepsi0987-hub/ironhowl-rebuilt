#!/bin/sh
# Rebuild editor/builds/180-spread from a base build directory and restamp
# editor/build-180.html.  Usage:  sh editor/spread-apply.sh builds/175-airbase
#
# Only three things differ from the base build:
#   saltbreak-spread.js  (new, canonical copy lives at editor/saltbreak-spread.js)
#   main.js              (BUILD number + the two Saltbreak import sites)
#   world.js             (Saltbreak spawns stretched with the map)
set -e
BASE=${1:-builds/175-airbase}
cd "$(dirname "$0")"
NUM=$(echo "$BASE" | sed -n 's#builds/\([0-9]\{3\}\)-.*#\1#p')
[ -n "$NUM" ] || { echo "cannot read a build number from $BASE"; exit 1; }

rm -rf builds/180-spread
cp -r "$BASE" builds/180-spread
cp saltbreak-spread.js builds/180-spread/saltbreak-spread.js

python3 - <<'PY'
import re, pathlib
b = pathlib.Path('builds/180-spread')

p = b / 'main.js'
s = p.read_text()
s = re.sub(r'^const BUILD = \d+;', 'const BUILD = 180;', s, count=1, flags=re.M)
old = "import('./saltbreak08-exact.mjs').then(({composeSaltbreakEditor})=>composeSaltbreakEditor(renderer,THREE))"
new = "import('./saltbreak-spread.js').then(({composeSaltbreakSpread})=>composeSaltbreakSpread(renderer,THREE))"
n = s.count(old)
if n == 0: raise SystemExit('main.js: composeSaltbreakEditor import not found')
p.write_text(s.replace(old, new))
print('main.js: BUILD=180, %d import sites patched' % n)

p = b / 'world.js'
s = p.read_text()
m = re.search(r"\n(\s*)const ground=\(x,z\)=>\{const y=groundAt\(x,z,42,65\);", s)
if not m: raise SystemExit('world.js: Saltbreak spawn block not found')
ind = m.group(1)
s = s.replace(m.group(0),
    "\n%s// Saltbreak spread (build 180): the island is stretched 2.5x horizontally, so the\n"
    "%s// mill spawns move out with their district. Heights are unchanged by the stretch.\n"
    "%sconst SK=2.5;\n%sconst ground=(x,z)=>{const y=groundAt(x*SK,z*SK,42,65);" % (ind, ind, ind, ind))
s = s.replace("return new THREE.Vector3(x,y,z);};\n%s world.spawns" % ind, "return new THREE.Vector3(x*SK,y,z*SK);};\n%s world.spawns" % ind)
if 'groundAt(x*SK,z*SK,42,65)' not in s: raise SystemExit('world.js: spawn rewrite failed')
p.write_text(s)
print('world.js: spawns stretched')
PY

sed -e "s#builds/${NUM}-[a-z0-9-]*#builds/180-spread#g" \
    -e "s#Build ${NUM}#Build 180#g" \
    "build-${NUM}.html" > build-180.html
echo "wrote build-180.html from build-${NUM}.html"
