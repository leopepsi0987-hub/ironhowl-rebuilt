import argparse, json, math, os, random, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kestrel_glb
import kestrel_kit
import kestrel_terrain as kt
BUILD = 'editor/builds/125-finished-game-v15-audio'
PACK = 'editor/models/kestrel'
PI = math.pi
PLAN = {'Kestrel Hill': [('Courtyard-Villa', 0, -10, 0, 1), ('Blue-House', -24, 8, 0.45, 1), ('Blue-House', 24, 8, -0.45, 1), ('Tower', 0, 24, 0, 1), ('Low-Wall', -17, -10, PI / 2, 1), ('Low-Wall', 17, -10, PI / 2, 1), ('Low-Wall', -17, 2, PI / 2, 1), ('Low-Wall', 17, 2, PI / 2, 1), ('Low-Wall', 0, -23, 0, 1)], 'Old Market': [('Blue-House', -30, -20, PI, 1), ('Blue-House', -17, -20, PI, 1), ('L-House', -2, -20, PI, 1), ('Blue-House', 13, -20, PI, 1), ('Shed', 26, -20, PI, 1), ('Blue-House', -30, 20, 0, 1), ('L-House', -14, 20, 0, 1), ('L-House', 4, 20, 0, 1), ('Shed', 21, 20, 0, 1), ('Shed', 31, 20, 0, 1)], 'Lamp Quarter': [('Tower', 0, 0, 0, 1), ('Blue-House', -20, -16, 0.2, 1), ('Blue-House', 20, -16, -0.2, 1), ('Blue-House', -22, 16, PI - 0.2, 1), ('L-House', 18, 16, PI + 0.2, 1), ('L-House', -2, -26, 0, 1), ('L-House', 4, 25, PI, 1), ('Shed', -37, 0, PI / 2, 1), ('Shed', 37, 0, -PI / 2, 1)], 'Ironworks': [('Factory-Hall', 0, -6, 0, 1), ('Shed', -24, 10, 0.3, 1), ('Shed', 24, 10, -0.3, 1), ('Container', -18, -21, 0, 1), ('Container', -11, -21, 0, 1), ('Container', 16, -21, 0, 1), ('Container', -23, 5, PI / 2, 1), ('Container', 22, 5, PI / 2, 1), ('Container', 0, 16, 0, 1)], 'Substation': [('Warehouse', 0, -12, 0, 0.55), ('Tank', -18, 8, 0, 1), ('Tank', 0, 11, 0, 1), ('Tank', 18, 8, 0, 1), ('Shed', -22, -6, 0.2, 1), ('Low-Wall', -30, 0, PI / 2, 1), ('Low-Wall', 30, 0, PI / 2, 1), ('Low-Wall', -12, -24, 0, 1), ('Low-Wall', 12, -24, 0, 1)], 'Dockyard': [('Warehouse', -16, -8, 0.08, 1), ('Warehouse', 16, 0, -0.06, 1), ('Tower', 26, -18, 0, 1), ('Container', -28, -4, 0.05, 1), ('Container', -28, 4, 0.05, 1), ('Container', -21, -14, PI / 2, 1), ('Container', 0, -22, 0, 1), ('Container', 8, -22, 0, 1), ('Container', 30, 10, PI / 2, 1), ('Container', 4, 14, 0.05, 1), ('Container', -10, 15, PI / 2, 1)], 'Terrace Farm': [('L-House', -12, -4, 0.15, 1), ('Warehouse', 12, -12, PI / 2, 0.6), ('Tower', 20, 12, 0, 1), ('Shed', -30, 8, 0.4, 1)], 'Sawmill': [('Factory-Hall', 0, 0, 0, 1), ('Shed', -22, 12, 0.2, 1), ('Shed', 22, 12, -0.2, 1), ('Shed', 0, -18, 0, 1), ('Container', 24, -12, 0, 1), ('Container', -24, -12, 0, 1)], 'Harbor Grid': [('Blue-House', -40, -25, 0, 1), ('Blue-House', -24, -25, 0, 1), ('Blue-House', -8, -25, 0, 1), ('Blue-House', 8, -25, 0, 1), ('Blue-House', 24, -25, 0, 1), ('Blue-House', 40, -25, 0, 1), ('Blue-House', -24, -10, PI, 1), ('Blue-House', -8, -10, PI, 1), ('L-House', 8, -10, PI, 1), ('Blue-House', 24, -10, PI, 1), ('Blue-House', -24, 5, 0, 1), ('L-House', -8, 5, 0, 1), ('Blue-House', 8, 5, 0, 1), ('Blue-House', 24, 5, 0, 1), ('Blue-House', -16, 20, PI, 1), ('Blue-House', 0, 20, PI, 1), ('Container', -50, -8, PI / 2, 1), ('Container', 50, 12, PI / 2, 1)], 'Lantern Court': [('Courtyard-Villa', 0, -6, 0, 1), ('Blue-House', -26, -16, 0.35, 1), ('Blue-House', 26, -16, -0.35, 1), ('Blue-House', -26, 14, PI - 0.35, 1), ('Blue-House', 26, 14, PI + 0.35, 1), ('Low-Wall', -16, -6, PI / 2, 1), ('Low-Wall', 16, -6, PI / 2, 1), ('Low-Wall', -8, 6, 0, 1), ('Low-Wall', 8, 6, 0, 1)], 'Watchtower': [('Tower', 0, 0, 0, 1), ('Shed', -15, 10, 0.5, 1), ('Shed', 14, 12, -0.4, 1), ('Low-Wall', -20, -8, 0, 1), ('Low-Wall', 20, -8, 0, 1), ('Low-Wall', -10, -16, 0, 1), ('Low-Wall', 10, -16, 0, 1)], 'Runway': [('Factory-Hall', -40, 26, 0, 0.8), ('Shed', 60, 22, 0.2, 1), ('Shed', -10, -24, PI, 1)], 'Stilt Row': [('Stilt-House', -24, -12, 0.2, 1), ('Stilt-House', -8, -12, 0, 1), ('Stilt-House', 8, -12, 0, 1), ('Stilt-House', 24, -12, -0.2, 1), ('Stilt-House', -20, 8, PI, 1), ('Stilt-House', -4, 8, PI, 1), ('Stilt-House', 12, 8, PI, 1), ('Stilt-House', 26, 8, PI, 1)], 'Cove Point': [('Stilt-House', -20, -10, 0.3, 1), ('Stilt-House', -4, -10, 0, 1), ('Stilt-House', 12, -10, -0.3, 1), ('Stilt-House', -16, 10, PI, 1), ('Stilt-House', 0, 10, PI, 1), ('Tower', 22, 8, 0, 1)]}
ROAD_HOUSES = [('Shed', 360, -300, 0.4), ('Blue-House', 470, -120, 1.57), ('Blue-House', 640, 210, 1.2), ('Shed', 520, 500, 2.2), ('Shed', 300, 610, 0.2), ('Blue-House', 150, 650, 2.8), ('Shed', -220, 420, 1.1), ('Blue-House', -480, 370, 0.6), ('Shed', -520, 60, 0.1), ('L-House', -520, -420, 0.3), ('Shed', -120, -440, 0.9), ('Blue-House', 120, -540, 1.1), ('Shed', 250, -480, 0.2), ('Blue-House', 320, 60, 0.4), ('Shed', 260, 250, 1.3), ('L-House', 150, -170, 0.8), ('Shed', -60, 230, 0.5), ('Shed', -100, -200, 1.4), ('Blue-House', -360, 260, 0.2), ('Shed', 560, -260, 0.7), ('Blue-House', -280, 120, 1.0), ('Shed', 220, 420, 0.4), ('Shed', -260, -320, 0.9), ('L-House', 100, 40, 0.6)]
PROP_PLAN = {
    'Kestrel Hill': [('bench', 3), ('lamp', 2), ('crate', 3), ('barrel', 2), ('fence', 4)],
    'Old Market': [('stall', 4), ('stall_b', 3), ('crate', 9), ('barrel', 5), ('bench', 3), ('lamp', 3), ('fence', 3)],
    'Lamp Quarter': [('lamp', 6), ('bench', 3), ('crate', 3), ('barrel', 2), ('stall', 1), ('stall_b', 1), ('fence', 2)],
    'Ironworks': [('crate', 6), ('barrel', 4), ('lamp', 2), ('fence', 4)],
    'Substation': [('crate', 4), ('barrel', 3), ('lamp', 2), ('fence', 4)],
    'Dockyard': [('crate', 8), ('barrel', 6), ('lamp', 3), ('fence', 4), ('bench', 1)],
    'Terrace Farm': [('fence', 5), ('crate', 3), ('barrel', 2), ('lamp', 2)],
    'Sawmill': [('crate', 5), ('barrel', 3), ('fence', 3), ('lamp', 1)],
    'Harbor Grid': [('crate', 10), ('barrel', 6), ('lamp', 5), ('bench', 3), ('fence', 4)],
    'Lantern Court': [('bench', 3), ('lamp', 3), ('crate', 2), ('barrel', 2), ('fence', 2)],
    'Watchtower': [('crate', 2), ('barrel', 2), ('lamp', 1), ('fence', 3)],
    'Runway': [('lamp', 6), ('crate', 3), ('barrel', 2), ('fence', 4)],
    'Stilt Row': [('bench', 3), ('crate', 2), ('lamp', 2)],
    'Cove Point': [('bench', 2), ('crate', 2), ('barrel', 2), ('lamp', 1)],
}
VARIED = {'Blue-House', 'L-House', 'Shed', 'Stilt-House', 'Container', 'Warehouse'}

def rnd(v, n=2):
    return round(float(v), n)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    args = ap.parse_args()
    root = Path(args.root).resolve()
    pack = root / PACK
    (pack / 'st').mkdir(parents=True, exist_ok=True)
    (pack / 'props').mkdir(parents=True, exist_ok=True)
    (pack / 'data').mkdir(parents=True, exist_ok=True)
    (pack / 'tex').mkdir(parents=True, exist_ok=True)
    protos = kestrel_kit.build_all()
    manifest = []
    for name in protos:
        protos[name].write(pack / 'st' / (name + '.glb'))
        manifest.append({'name': name, 'url': f'models/kestrel/st/{name}.glb'})
    props = kestrel_kit.build_props()
    prop_manifest = []
    for name in props:
        props[name].write(pack / 'props' / (name + '.glb'))
        prop_manifest.append({'name': name, 'url': f'models/kestrel/props/{name}.glb'})
    stale = pack / 'tex' / 'roof.jpg'
    if stale.exists():
        stale.unlink()
    kt.init_pads()
    kt.EXTRA_PADS.clear()
    poi = {name: (x, z) for name, x, z, rad in kt.POIS}
    poi_rad = {name: rad for name, x, z, rad in kt.POIS}
    placements = []

    def add(h, x, z, rot, scale, poi_name):
        p = kestrel_kit.FOOT[h]
        hx, hz = (p[0] * scale, p[1] * scale)
        r = max(hx, hz) * 1.15 + 4.0
        if h in ('Low-Wall', 'Container', 'Tank'):
            r = max(hx, hz) * 0.9 + 2.5
        ph = max(float(kt.height(x, z)), 0.85)
        kt.EXTRA_PADS.append((x, z, r, ph))
        placements.append({'house': h, 'poi': poi_name, 'x': rnd(x), 'y': rnd(-z), 'pad_z': rnd(ph), 'rot': rnd(rot, 4), 'scale': scale})
    for pname, items in PLAN.items():
        cx, cz = poi[pname]
        for h, dx, dz, rot, scale in items:
            add(h, cx + dx, cz + dz, rot, scale, pname)
    for h, x, z, rot in ROAD_HOUSES:
        add(h, x, z, rot, 1, 'Road')
    assert len(placements) <= 145, f'over structure budget: {len(placements)}'
    (pack / 'data' / 'placements.json').write_text(json.dumps(placements, separators=(',', ':')))
    terrain_bytes, ylo, yhi = kt.build_terrain_glb()
    (pack / 'terrain.glb').write_bytes(terrain_bytes)
    rng = random.Random(20261224)

    def blocked(x, z, pad):
        for pl in placements:
            hx, hz = kestrel_kit.FOOT[pl['house']]
            r = max(hx, hz) * pl['scale'] + pad
            if (x - pl['x']) ** 2 + (z + pl['y']) ** 2 < r * r:
                return True
        return False

    def in_land(x, z, frac):
        r = math.hypot(x, z)
        th = math.atan2(z, x)
        R = float(kt.radial(np.array(th)))
        return r < R * frac and r > 60
    scatter = []
    trees = []
    rocks = []
    tries = 0
    while len(trees) < 560 and tries < 40000:
        tries += 1
        x = rng.uniform(-950, 950)
        z = rng.uniform(-950, 950)
        if not in_land(x, z, 0.95):
            continue
        y = float(kt.height(x, z))
        if y < 1.1:
            continue
        if float(kt.road_dist(np.array(x), np.array(z))) < 7.0:
            continue
        if blocked(x, z, 6.0):
            continue
        if any(((x - tx) ** 2 + (z - tz) ** 2 < 121 for tx, tz in trees)):
            continue
        trees.append((x, z))
        scatter.append({'type': 'tree', 'x': rnd(x), 'y': rnd(-z), 'z': rnd(y), 'rotation_deg': rnd(rng.uniform(0, 360), 1), 'scale': rnd(rng.uniform(0.78, 1.18), 3)})
    tries = 0
    while len(rocks) < 140 and tries < 20000:
        tries += 1
        x = rng.uniform(-950, 950)
        z = rng.uniform(-950, 950)
        if not in_land(x, z, 0.96):
            continue
        y = float(kt.height(x, z))
        if y < 0.9:
            continue
        if float(kt.road_dist(np.array(x), np.array(z))) < 4.5:
            continue
        if blocked(x, z, 3.0):
            continue
        if any(((x - tx) ** 2 + (z - tz) ** 2 < 81 for tx, tz in rocks)):
            continue
        rocks.append((x, z))
        scatter.append({'type': 'rock', 'x': rnd(x), 'y': rnd(-z), 'z': rnd(y), 'rotation_deg': rnd(rng.uniform(0, 360), 1), 'scale': rnd(rng.uniform(0.5, 1.5), 3)})
    prng = random.Random(20261225)
    placed_props = []
    prop_counts = {}
    for pname, items in PROP_PLAN.items():
        cx, cz = poi[pname]
        rad = float(poi_rad[pname])
        for ptype, count in items:
            done = 0
            tr = 0
            while done < count and tr < 900:
                tr += 1
                ang = prng.uniform(0, 2 * math.pi)
                rr = math.sqrt(prng.random()) * rad * 0.88
                x = cx + math.cos(ang) * rr
                z = cz + math.sin(ang) * rr
                y = float(kt.height(x, z))
                if y < 0.95:
                    continue
                rd = float(kt.road_dist(np.array(x), np.array(z)))
                if ptype == 'lamp':
                    if not (0.6 <= rd <= 4.2):
                        continue
                elif rd < 1.4:
                    continue
                if blocked(x, z, 1.5):
                    continue
                if any((x - px) ** 2 + (z - pz) ** 2 < 9.0 for px, pz in placed_props):
                    continue
                rot = prng.uniform(0, 360)
                if ptype in ('stall', 'stall_b', 'bench'):
                    rot = math.degrees(math.atan2(cx - x, cz - z))
                scale = rnd(prng.uniform(0.86, 1.14), 3) if ptype == 'crate' else 1.0
                placed_props.append((x, z))
                scatter.append({'type': ptype, 'x': rnd(x), 'y': rnd(-z), 'z': rnd(y, 2), 'rotation_deg': rnd(rot, 1), 'scale': scale})
                prop_counts[ptype] = prop_counts.get(ptype, 0) + 1
                done += 1
    (pack / 'data' / 'scatter.json').write_text(json.dumps({'meta': {'map': 'Kestrel Cay', 'trees': len(trees), 'rocks': len(rocks), 'props': len(placed_props)}, 'instances': scatter}, separators=(',', ':')))
    pool = []
    tries = 0
    while len(pool) < 160 and tries < 30000:
        tries += 1
        x = rng.uniform(-850, 850)
        z = rng.uniform(-850, 850)
        if not in_land(x, z, 0.92):
            continue
        y = float(kt.height(x, z))
        if y < 1.2 or y > 27.0:
            continue
        if blocked(x, z, 9.0):
            continue
        if any(((x - px) ** 2 + (z - pz) ** 2 < 484 for px, pz, _ in pool)):
            continue
        pool.append((x, z, y))
    blue = [[rnd(x), rnd(y), rnd(z)] for x, z, y in pool[:5]]
    red = [[rnd(x), rnd(y), rnd(z)] for x, z, y in pool[5:10]]
    win_rows = {}
    for name, g in protos.items():
        if g.windows:
            win_rows[name] = [[a, rnd(w, 3), rnd(s, 3), rnd(lo, 3), rnd(hi, 3)] for a, w, s, lo, hi in g.windows]
    if (root / BUILD).exists():
        write_js(root, manifest, prop_manifest, win_rows, pool, blue, red)
        patch_all(root, pack)
    total_tris = sum((protos[pl['house']].tris for pl in placements))
    prop_scene_tris = sum(props[e['type']].tris for e in scatter if e['type'] not in ('tree', 'rock'))
    counts = {}
    for pl in placements:
        counts[pl['house']] = counts.get(pl['house'], 0) + 1
    est = sum(len(protos[t].mats) * (2 if t in VARIED else 1) for t in counts)
    est_props = sum(len(props[p].mats) for p in props if prop_counts.get(p, 0) > 0)
    tex_bytes = sum(f.stat().st_size for f in (pack / 'tex').glob('*.jpg'))
    stats = {'structures_placed': len(placements), 'unique_prototypes': len(protos), 'tris_per_prototype': {k: v.tris for k, v in protos.items()}, 'tris_per_prop': {k: v.tris for k, v in props.items()}, 'scene_tris_structures': total_tris, 'scene_tris_props': prop_scene_tris, 'scene_tris_terrain': 100354, 'scene_tris_total': total_tris + prop_scene_tris + 100354, 'props': prop_counts, 'props_total': len(placed_props), 'trees': len(trees), 'rocks': len(rocks), 'spawn_pool': len(pool), 'terrain_y': [round(ylo, 2), round(yhi, 2)], 'windows_rows': {k: len(v) for k, v in win_rows.items()}, 'est_structure_draws_lite': est, 'est_prop_draws': est_props, 'tex_bytes': tex_bytes, 'files': {}}
    for p in sorted(pack.rglob('*')):
        if p.is_file():
            stats['files'][str(p.relative_to(root))] = p.stat().st_size
    (pack / 'data' / 'build-stats.json').write_text(json.dumps(stats, indent=1))
    print(json.dumps({k: v for k, v in stats.items() if k != 'files'}, indent=1))
    return stats

def write_js(root, manifest, prop_manifest, win_rows, pool, blue, red):
    build = root / BUILD
    lines = ['// Generated by editor/models/kestrel/tools/build_kestrel.py. Structure GLBs for Kestrel Cay.', 'export const KESTREL_STRUCTURES = [']
    for i, s in enumerate(manifest):
        lines.append(' ' + json.dumps(s, separators=(', ', ': ')) + (',' if i < len(manifest) - 1 else ''))
    lines.append('];')
    lines.append('export const KESTREL_PROPS = [')
    for i, s in enumerate(prop_manifest):
        lines.append(' ' + json.dumps(s, separators=(', ', ': ')) + (',' if i < len(prop_manifest) - 1 else ''))
    lines.append('];')
    (build / 'kestrel-manifest.js').write_text('\n'.join(lines) + '\n')
    rows = []
    for name, arr in win_rows.items():
        rows.append("  '%s': [%s]," % (name, ','.join((json.dumps([str(r[0])] + [float(v) for v in r[1:]], separators=(',', ':')) for r in arr))))
    (build / '.kestrel-window-rows.txt').write_text('\n'.join(rows))
    spawns = '  kestrel: { center: [0, 8, 0],\n    blue: %s,\n    red: %s,\n    cx: 0, cz: 0, r0: 900 },' % (json.dumps(blue), json.dumps(red))
    brpool = '  kestrel: %s,' % json.dumps([[rnd(x), rnd(y), rnd(z)] for x, z, y in pool])
    (build / '.kestrel-spawns.txt').write_text(spawns + '\n@@\n' + brpool)

def rep(text, old, new, count=1, label=''):
    n = text.count(old)
    assert n == count, f'patch anchor {label!r}: expected {count}, found {n}'
    return text.replace(old, new)

def patch_all(root, pack):
    build = root / BUILD
    p = build / 'config.js'
    s = p.read_text()
    if 'kestrel:' not in s.split('export const WEAPONS')[0]:
        anchor = "  br2:       { mapKey: 'br2', colKey: null, arena: { x0: -1000, x1: 1000, z0: -1000, z1: 1000 }, land: [-1.5, 62], sky: 0xbdd5e0, fog: [90, 450], camFar: 550 },"
        add = anchor + "\n  // Kestrel Cay: Free Fire-style 2x2 km island (Dec 24 pack), ?map=kestrel\n  kestrel:   { mapKey: 'kestrel', colKey: null, arena: { x0: -1000, x1: 1000, z0: -1000, z1: 1000 }, land: [-8, 30], sky: 0xbdd5e0, fog: [90, 450], camFar: 550 },"
        s = rep(s, anchor, add, label='config MAPS')
        p.write_text(s)
    p = build / 'assets.js'
    s = p.read_text()
    if 'KESTREL_KEYS' not in s:
        s = rep(s, "import { BR2_STRUCTURES } from './br2-manifest.js';", "import { BR2_STRUCTURES } from './br2-manifest.js';\nimport { KESTREL_STRUCTURES } from './kestrel-manifest.js';\nimport { KESTREL_PROPS } from './kestrel-manifest.js';", label='assets import')
        anchor = "export const BR2_KEYS = Object.keys(DEFS).filter(k => k.startsWith('br2_'));"
        add = anchor + "\n// Kestrel Cay pack (Dec 24): Free Fire-style 2x2 km island, opt-in via ?map=kestrel.\nDEFS.kestrel_terrain = { url: 'models/kestrel/terrain.glb', kind: 'gltf' };\nDEFS.kestrel_prop_tree = { url: 'models/br2/props/tree.glb', kind: 'gltf' };\nDEFS.kestrel_prop_rock = { url: 'models/br2/props/rock.glb', kind: 'gltf' };\nfor (const k of ['plaster', 'roof_terracotta', 'roof_blue', 'wood', 'concrete', 'metal']) DEFS['kestrel_tex_' + k] = { url: `models/kestrel/tex/${k}.jpg`, kind: 'tex' };\nfor (const f of ['plaster', 'roof', 'wood', 'concrete', 'metal']) { DEFS['kestrel_tex_' + f + '_n'] = { url: `models/kestrel/tex/${f}_n.jpg`, kind: 'tex', linear: true }; DEFS['kestrel_tex_' + f + '_r'] = { url: `models/kestrel/tex/${f}_r.jpg`, kind: 'tex', linear: true }; }\nfor (const p of KESTREL_PROPS) DEFS['kestrel_prop_' + p.name] = { url: p.url, kind: 'gltf' };\nfor (const s of KESTREL_STRUCTURES) DEFS['kestrel_st_' + s.name.replace(/[^A-Za-z0-9_-]/g, '-')] = { url: s.url, kind: 'gltf' };\nfor (const d of ['placements', 'scatter']) DEFS['kestrel_data_' + d] = { url: `models/kestrel/data/${d}.json`, kind: 'json' };\nexport const KESTREL_KEYS = Object.keys(DEFS).filter(k => k.startsWith('kestrel_'));"
        s = rep(s, anchor, add, label='assets DEFS')
        s = rep(s, "  if (mapKey==='br2') l.push('operative_jumps');\n  if (mapKey === 'br2') l.push(", "  if (mapKey==='br2'||mapKey==='kestrel') l.push('operative_jumps');\n  if (mapKey === 'kestrel') l.push(...KESTREL_KEYS, 'car_gtr', 'car_truck70', ...WEAPON_IDS.filter(id => !l.includes(id)), ...Object.values(AMMO).map(a => a.key));\n  if (mapKey === 'br2') l.push(", label='assets matchList')
        s = rep(s, "    if (d.kind === 'weapon') A.weapons[key] = gltf.scene; else A.gltf[key] = gltf;", "    if (key === 'kestrel_terrain') {\n      const { applyKestrelSplat } = await import('./kestrel-world.js');\n      await applyKestrelSplat(gltf, ktx2, R?.capabilities?.getMaxAnisotropy?.() || 1, R);\n    }\n    if (d.kind === 'weapon') A.weapons[key] = gltf.scene; else A.gltf[key] = gltf;", label='assets register gltf')
        s = rep(s, "  } else if (d.kind === 'json') {", "  } else if (d.kind === 'tex') {\n    const url = URL.createObjectURL(new Blob([buf], { type: d.url.endsWith('.png') ? 'image/png' : 'image/jpeg' }));\n    try {\n      const t = await new THREE.TextureLoader().loadAsync(url);\n      t.colorSpace = d.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;\n      t.anisotropy = Math.min(8, R?.capabilities?.getMaxAnisotropy?.() || 1);\n      A.data[key] = t;\n    } finally { URL.revokeObjectURL(url); }\n  } else if (d.kind === 'json') {", label='assets tex kind')
        p.write_text(s)
    elif 'kestrel_tex_plaster_n' not in s:
        if "import { KESTREL_PROPS }" not in s:
            s = rep(s, "import { KESTREL_STRUCTURES } from './kestrel-manifest.js';", "import { KESTREL_STRUCTURES } from './kestrel-manifest.js';\nimport { KESTREL_PROPS } from './kestrel-manifest.js';", label='assets import props')
        old_line = "for (const k of ['plaster', 'roof', 'wood', 'concrete', 'metal']) DEFS['kestrel_tex_' + k] = { url: `models/kestrel/tex/${k}.jpg`, kind: 'tex' };"
        new_line = "for (const k of ['plaster', 'roof_terracotta', 'roof_blue', 'wood', 'concrete', 'metal']) DEFS['kestrel_tex_' + k] = { url: `models/kestrel/tex/${k}.jpg`, kind: 'tex' };\nfor (const f of ['plaster', 'roof', 'wood', 'concrete', 'metal']) { DEFS['kestrel_tex_' + f + '_n'] = { url: `models/kestrel/tex/${f}_n.jpg`, kind: 'tex', linear: true }; DEFS['kestrel_tex_' + f + '_r'] = { url: `models/kestrel/tex/${f}_r.jpg`, kind: 'tex', linear: true }; }\nfor (const p of KESTREL_PROPS) DEFS['kestrel_prop_' + p.name] = { url: p.url, kind: 'gltf' };"
        s = rep(s, old_line, new_line, label='assets tex lines')
        i = s.index("} else if (d.kind === 'tex') {")
        j = s.index("t.colorSpace = THREE.SRGBColorSpace;", i)
        s = s[:j] + "t.colorSpace = d.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;" + s[j + len("t.colorSpace = THREE.SRGBColorSpace;"):]
        p.write_text(s)
    p = build / 'world.js'
    s = p.read_text()
    if 'composeKestrelWorld' not in s:
        s = rep(s, "import { composeBr2World } from './br2-water-preview.js';", "import { composeBr2World } from './br2-water-preview.js';\nimport { composeKestrelWorld } from './kestrel-world.js';", label='world import')
        s = rep(s, "  if (mapId === 'br2') {", "  if (mapId === 'br2' || mapId === 'kestrel') {", label='world rig')
        s = rep(s, "  const composed = mapId === 'br2' ? preparedBR ?? composeBr2World() : null;", "  const composed = mapId === 'br2' ? preparedBR ?? composeBr2World() : mapId === 'kestrel' ? preparedBR ?? composeKestrelWorld() : null;", label='world composed')
        s = rep(s, "  const useCollisionGrid = (mapId==='br2'||cfg.arenaSet)&&!legacyCollision;", "  const useCollisionGrid = (mapId==='br2'||mapId==='kestrel'||cfg.arenaSet)&&!legacyCollision;", label='world grid')
        p.write_text(s)
    p = build / 'main.js'
    s = p.read_text()
    if 'composeKestrelWorld' not in s:
        s = rep(s, "import { composeBr2World } from './br2-water-preview.js';", "import { composeBr2World } from './br2-water-preview.js';\nimport { composeKestrelWorld } from './kestrel-world.js';", label='main import')
        s = rep(s, "const BR_LINK = URLQ.has('br2') || URLQ.has('verdant') || URLQ.has('v4col') || URLQ.has('br');", "const MAP_QUERY = (URLQ.get('map') || '').toLowerCase();\nconst BR_LINK = URLQ.has('br2') || URLQ.has('verdant') || URLQ.has('v4col') || URLQ.has('br') || MAP_QUERY === 'kestrel';", label='main BR_LINK')
        s = rep(s, '    if(rotationModeCache[m.id]?.mapKey!==mapKey)rotationModeCache[m.id]={...m,mapKey};\n    return rotationModeCache[m.id];\n  }\n  return m;\n}', "    if(rotationModeCache[m.id]?.mapKey!==mapKey)rotationModeCache[m.id]={...m,mapKey};\n    return rotationModeCache[m.id];\n  }\n  if(MAP_QUERY==='kestrel'&&m.br){\n    const key='kestrel:'+m.id;\n    if(!rotationModeCache[key])rotationModeCache[key]={...m,mapKey:'kestrel',map:'KESTREL CAY'};\n    return rotationModeCache[key];\n  }\n  return m;\n}", label='main routeMode')
        s = rep(s, "  if(mapKey==='br2'){const z=world.zone;z.cx=z.cz=0;z.r0=Math.hypot(1000,1000);}", "  if(mapKey==='br2'||mapKey==='kestrel'){const z=world.zone;z.cx=z.cz=0;z.r0=Math.hypot(1000,1000);}", label='main ensureWorld zone')
        s = rep(s, "    if(mapKey==='br2')q.preparedBR=composeBr2World();", "    if(mapKey==='br2')q.preparedBR=composeBr2World();\n    else if(mapKey==='kestrel')q.preparedBR=composeKestrelWorld();", label='main queue compose')
        s = s.replace("world.mapId === 'verdant' || world.mapId === 'br2'", "world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'kestrel'")
        s = s.replace("world.mapId !== 'verdant' && world.mapId !== 'br2'", "world.mapId !== 'verdant' && world.mapId !== 'br2' && world.mapId !== 'kestrel'")
        s = rep(s, "const farLight = world.mapId === 'br2' && world.terrainGroundAt", "const farLight = (world.mapId === 'br2' || world.mapId === 'kestrel') && world.terrainGroundAt", label='main farLight')
        s = rep(s, "if(world.mapId==='br2'){car.parkedVisual=buildParkedVisual(car);showParkedVisual(car,true);}", "if(world.mapId==='br2'||world.mapId==='kestrel'){car.parkedVisual=buildParkedVisual(car);showParkedVisual(car,true);}", label='main parked cars')
        p.write_text(s)
    p = build / 'window-crossing.js'
    s = p.read_text()
    if "'Blue-House':" not in s:
        rows = (build / '.kestrel-window-rows.txt').read_text()
        anchor = "  'Saltcourt-House': [['z',2.15,-3.58,1.05,2.25],['z',2.15,3.12,1.05,2.25]],\n});"
        s = rep(s, anchor, "  'Saltcourt-House': [['z',2.15,-3.58,1.05,2.25],['z',2.15,3.12,1.05,2.25]],\n" + rows + '\n});', label='window rows')
        p.write_text(s)
    p = build / 'precomputed-spawns.js'
    s = p.read_text()
    if 'kestrel:' not in s:
        spawns, brpool = (build / '.kestrel-spawns.txt').read_text().split('\n@@\n')
        s = rep(s, '    cx: 0, cz: 0, r0: 7.563999999999999 },\n};', '    cx: 0, cz: 0, r0: 7.563999999999999 },\n' + spawns + '\n};', label='spawns')
        idx = s.rfind('};')
        s = s[:idx] + brpool + '\n' + s[idx:]
        p.write_text(s)
    p = build / 'delivery-inventory.js'
    s = p.read_text()
    head = 'export const INVENTORY='
    st = s.index(head) + len(head)
    inv, end = json.JSONDecoder().raw_decode(s[st:])
    for k in list(inv):
        if k.startswith('models/kestrel/') and not (pack / k[len('models/kestrel/'):]).exists():
            del inv[k]
    for f in sorted(pack.rglob('*')):
        if f.is_file() and f.suffix in ('.glb', '.json', '.jpg', '.png'):
            rel = str(f.relative_to(root))
            if rel.startswith('editor/models/kestrel/'):
                inv['models/kestrel/' + rel[len('editor/models/kestrel/'):]] = f.stat().st_size
    s = s[:st] + json.dumps(inv, separators=(',', ':')) + s[st + end:]
    p.write_text(s)
    for f in ('.kestrel-window-rows.txt', '.kestrel-spawns.txt'):
        try:
            (build / f).unlink()
        except FileNotFoundError:
            pass
if __name__ == '__main__':
    main()
