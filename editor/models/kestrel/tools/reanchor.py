#!/usr/bin/env python3
"""Run the Kestrel build on current Build 125 (Freeport/ffbay lines) by supplying
fallbacks for the patch anchors that moved when ffbay landed on main."""
import importlib.util, sys
from pathlib import Path

ROOT = Path('.').resolve()
BK = ROOT / 'editor/models/kestrel/tools/build_kestrel.py'
spec = importlib.util.spec_from_file_location('bk', str(BK))
bk = importlib.util.module_from_spec(spec); spec.loader.exec_module(bk)
orig_rep = bk.rep

def fallback(text, old, new, count, label):
    if label == 'assets matchList':
        a = "  if (mapKey==='br2' || mapKey==='ffbay') l.push('operative_jumps');"
        assert text.count(a) == 1, 'ffbay operative_jumps line'
        text = text.replace(a, "  if (mapKey==='br2' || mapKey==='ffbay' || mapKey==='kestrel') l.push('operative_jumps');")
        b = "  else if (Object.hasOwn(SQUAD_ARENAS,mapKey)) l.push(...arenaAssets(mapKey));"
        assert text.count(b) == 1, 'arenaAssets line'
        return text.replace(b, "  else if (mapKey === 'kestrel') l.push(...KESTREL_KEYS, 'car_gtr', 'car_truck70', ...WEAPON_IDS.filter(id => !l.includes(id)), ...Object.values(AMMO).map(a => a.key));\n" + b)
    if label == 'world rig':
        a = "  if (mapId === 'br2' || mapId === 'ffbay') {"
        assert text.count(a) == 1, 'world rig line'
        return text.replace(a, "  if (mapId === 'br2' || mapId === 'ffbay' || mapId === 'kestrel') {")
    if label == 'world composed':
        a = "  const composed = mapId === 'br2' ? preparedBR ?? composeBr2World() : mapId === 'ffbay' ? preparedBR ?? composeFfWorld(A) : null;"
        assert text.count(a) == 1, 'world composed line'
        return text.replace(a, a[:-len(' : null;')] + " : mapId === 'kestrel' ? preparedBR ?? composeKestrelWorld() : null;")
    if label == 'world grid':
        a = "(mapId==='br2'||mapId==='ffbay'||cfg.arenaSet)"
        assert text.count(a) == 1, 'world grid'
        return text.replace(a, "(mapId==='br2'||mapId==='ffbay'||mapId==='kestrel'||cfg.arenaSet)")
    if label == 'main BR_LINK':
        a = "const BR_LINK = URLQ.has('br2') || URLQ.has('verdant') || URLQ.has('v4col') || URLQ.has('br') || FF_MAP;"
        assert text.count(a) == 1, 'BR_LINK'
        return text.replace(a, a[:-1] + " || MAP_QUERY === 'kestrel';")
    if label == 'main routeMode':
        # curMode() already maps FF_MAP; add Kestrel the same way on the same MAP_QUERY constant.
        a = "  if (FF_MAP && m) {\n    if (rotationModeCache.ffbayMap !== m) rotationModeCache.ffbayMap = { ...m, mapKey: 'ffbay', map: 'FREEPORT' };\n    return rotationModeCache.ffbayMap;\n  }\n  return m;\n}"
        assert text.count(a) == 1, 'curMode FF_MAP block'
        b = a.replace("  return m;\n}", "  if (MAP_QUERY === 'kestrel' && m) {\n    if (rotationModeCache.kestrelMap !== m) rotationModeCache.kestrelMap = { ...m, mapKey: 'kestrel', map: 'KESTREL CAY' };\n    return rotationModeCache.kestrelMap;\n  }\n  return m;\n}")
        return text.replace(a, b)
    if label == 'main farLight':
        a = "(world.mapId === 'br2' || world.mapId === 'ffbay') && world.terrainGroundAt"
        assert text.count(a) == 1, 'farLight'
        return text.replace(a, "(world.mapId === 'br2' || world.mapId === 'ffbay' || world.mapId === 'kestrel') && world.terrainGroundAt")
    raise AssertionError('no fallback for ' + label)

def rep2(text, old, new, count=1, label=''):
    if label == 'main routeMode':
        return fallback(text, old, new, count, label)  # lands in curMode beside FF_MAP
    if text.count(old) == count:
        return orig_rep(text, old, new, count, label)
    return fallback(text, old, new, count, label)

bk.rep = rep2
orig_patch_all = bk.patch_all

def patch_all(root, pack):
    orig_patch_all(root, pack)
    p = root / bk.BUILD / 'main.js'
    s = p.read_text()
    if "world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'kestrel'" not in s:
        a = "world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay'"
        assert s.count(a) == 1, 'main verdant === check'
        s = s.replace(a, "world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay' || world.mapId === 'kestrel'")
    if "world.mapId !== 'verdant' && world.mapId !== 'br2' && world.mapId !== 'kestrel'" not in s:
        a = "world.mapId !== 'verdant' && world.mapId !== 'br2' && world.mapId !== 'ffbay'"
        assert s.count(a) == 1, 'main verdant !== check'
        s = s.replace(a, "world.mapId !== 'verdant' && world.mapId !== 'br2' && world.mapId !== 'ffbay' && world.mapId !== 'kestrel'")
    p.write_text(s)

bk.patch_all = patch_all
sys.argv = ['build_kestrel.py', '--root', '.']
bk.main()
