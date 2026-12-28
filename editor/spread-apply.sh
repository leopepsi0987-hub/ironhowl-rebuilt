#!/bin/sh
# Build the spread-map build directory + page from a base build.
#
#   sh editor/spread-apply.sh <base build dir> [target dir name]
#   sh editor/spread-apply.sh builds/179-airbase 180-spread
#
# Only these files differ from the base build:
#   saltbreak-spread.js  (new; canonical copy is editor/saltbreak-spread.js)
#   main.js              (BUILD number + the two Saltbreak import sites)
#   world.js             (Saltbreak spawns stretched with the map)
#   config.js            (Saltbreak arena bounds follow the wider island)
set -e
BASE=${1:-builds/179-airbase}
TARGET=${2:-176-spread}
cd "$(dirname "$0")"

NUM=$(echo "$BASE" | sed -n 's#builds/\([0-9]\{3\}\)-.*#\1#p')
NEW=$(echo "$TARGET" | sed -n 's#^\([0-9]\{3\}\).*#\1#p')
[ -n "$NUM" ] || { echo "cannot read a build number from $BASE"; exit 1; }
[ -n "$NEW" ] || { echo "cannot read a build number from $TARGET"; exit 1; }
[ -d "$BASE" ] || { echo "no such base build: $BASE"; exit 1; }

rm -rf "builds/$TARGET"
cp -r "$BASE" "builds/$TARGET"
cp saltbreak-spread.js "builds/$TARGET/saltbreak-spread.js"

python3 - "builds/$TARGET" "$NEW" <<'PY'
import pathlib, re, sys
b = pathlib.Path(sys.argv[1])
num = sys.argv[2]

p = b / 'main.js'
s = p.read_text()
s = re.sub(r'^const BUILD = \d+;', 'const BUILD = %s;' % num, s, count=1, flags=re.M)
old = "import('./saltbreak08-exact.mjs').then(({composeSaltbreakEditor})=>composeSaltbreakEditor(renderer,THREE))"
new = "import('./saltbreak-spread.js').then(({composeSaltbreakSpread})=>composeSaltbreakSpread(renderer,THREE))"
n = s.count(old)
if n == 0:
    raise SystemExit('main.js: composeSaltbreakEditor import not found')
p.write_text(s.replace(old, new))
print('main.js: BUILD=%s, %d import sites patched' % (num, n))

p = b / 'world.js'
s = p.read_text()
m = re.search(r"\n(\s*)const ground=\(x,z\)=>\{const y=groundAt\(x,z,42,65\);", s)
if not m:
    raise SystemExit('world.js: Saltbreak spawn block not found')
ind = m.group(1)
s = s.replace(m.group(0),
    "\n%s// Saltbreak spread: the island is stretched 2.5x horizontally, so the mill\n"
    "%s// spawns move out with their district. Heights are unchanged by the stretch.\n"
    "%sconst SK=2.5;\n%sconst ground=(x,z)=>{const y=groundAt(x*SK,z*SK,42,65);" % (ind, ind, ind, ind))
s = s.replace("return new THREE.Vector3(x,y,z);", "return new THREE.Vector3(x*SK,y,z*SK);", 1)
if 'Vector3(x*SK,y,z*SK)' not in s:
    raise SystemExit('world.js: spawn vector rewrite failed')
p.write_text(s)
print('world.js: spawns stretched (position and height)')

p = b / 'main.js'
s = p.read_text()
old_spots = "const saltSpots={mill:[-90,223,-89,207],gannet:[141,35,143,30],crown:[-7,35.5,-8,25]};"
new_spots = "const saltSpots={mill:[-225,557,-222,517],gannet:[352,87,357,75],crown:[-17,89,-20,62]};"
if old_spots in s:
    p.write_text(s.replace(old_spots, new_spots))
    print('main.js: review teleport spots moved with their districts')
else:
    print('main.js: saltSpots line not found, left alone')

p = b / 'config.js'
s = p.read_text()
old_arena = "saltbreakReview: {mapKey:'saltbreakReview',colKey:null,arena:{x0:-365,x1:365,z0:-365,z1:343}"
new_arena = "saltbreakReview: {mapKey:'saltbreakReview',colKey:null,arena:{x0:-912,x1:912,z0:-912,z1:857}"
if old_arena in s:
    p.write_text(s.replace(old_arena, new_arena))
    print('config.js: arena scaled to the wider island')
else:
    print('config.js: arena line not found, left alone')
PY

sed -e "s#builds/${NUM}-[a-z0-9-]*#builds/${TARGET}#g" \
    -e "s#Build ${NUM}#Build ${NEW}#g" \
    "build-${NUM}.html" > "build-${NEW}.html"
echo "wrote build-${NEW}.html -> builds/${TARGET}"
