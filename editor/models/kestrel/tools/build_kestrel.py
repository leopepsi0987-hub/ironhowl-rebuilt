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


def _face(x, z):
    return math.atan2(x, z)


PLAN = {
    'Kestrel Hill': [
        ('Grand-Mansion', 0, 0, 0, 1),
        ('Townhouse', -50, 46, 0.4266, 1),
        ('Two-Tone-Villa', 64, 36, 1.0584, 1),
        ('Square-Hut', -48, 56, -0.7454, 1),
        ('L-House', -56, -42, -2.2143, 1),
    ],
    'Old Market': [
        ('Corner-Shop', -33, -20, 3.1416, 1),
        ('Townhouse', -17, -20, 3.1416, 1),
        ('L-House', -2, -20, 3.1416, 1),
        ('Townhouse', 12, -20, 3.1416, 1),
        ('Corner-Shop', 27, -24, 3.1416, 1),
        ('Townhouse', -33, 20, 0, 1),
        ('Corner-Shop', -23, 8, 0, 1),
        ('Townhouse', 4, 28, 0, 1),
        ('Corner-Shop', 11, 16, 0, 1),
        ('Square-Hut', 24, 20, 0, 1),
        ('Shed', 32, 20, 0, 1),
    ],
    'Clock Tower': [
        ('Clock-Tower', -4, -28, 0, 1),
        ('Townhouse', -18, 28, -0.5713, 1),
        ('Corner-Shop', 10, 30, 0.3218, 1),
        ('Apartment-Block', 2, 46, 0.0476, 1),
        ('Two-Tone-Villa', -26, -26, -2.3562, 1),
        ('Square-Hut', -34, -14, -1.9614, 1),
        ('Townhouse', -46, -8, -1.4659, 1),
        ('Shed', 22, -2, 2.4, 1),
    ],
    'Factory': [
        ('Factory-Hall', -8, 26, -0.6, 1),
        ('Tin-Shed', 32, 8, 1.5708, 1),
        ('Warehouse', -32, 6, 1.5708, 1),
        ('Container', -22, -28, 0.8, 1),
        ('Container', -15, -32, 0.8, 1),
        ('Shed', -40, -10, -0.2, 1),
        ('Low-Wall', -12, 6, 1.5708, 1),
        ('Low-Wall', 16, 6, 1.5708, 1),
    ],
    'Substation': [
        ('Warehouse', 0, 16, 0, 0.55),
        ('Tank', -18, 4, 0, 1),
        ('Tank', 18, 4, 0, 1),
        ('Tank', 0, 28, 0, 1),
        ('Tin-Shed', 12, -32, 3.1416, 1),
        ('Shed', -26, -8, 1.2, 1),
        ('Low-Wall', -30, 12, 1.5708, 1),
        ('Low-Wall', 30, 12, 1.5708, 1),
        ('Low-Wall', -14, -34, -0.6, 1),
        ('Low-Wall', 36, -10, 0.8, 1),
    ],
    'Harbour': [
        ('Warehouse', -16, -8, 0.68, 1),
        ('Warehouse', 16, -10, -0.06, 1),
        ('Tin-Shed', -2, -34, 0, 1),
        ('Tower', 30, -26, 0, 1),
        ('Container', -30, -2, 0.05, 1),
        ('Container', -30, 6, 0.05, 1),
        ('Container', -25, -16, 1.5708, 1),
        ('Container', 0, -20, 0, 1),
        ('Container', 12, -20, 0, 1),
        ('Container', 36, 10, 3.1416, 1),
        ('Container', 4, 22, 0.05, 1),
        ('Container', -6, 27, 3.1416, 1),
    ],
    'Farm': [
        ('L-House', -14, -16, 0.15, 1),
        ('Tin-Shed', -6, 34, 2.0708, 1),
        ('Tower', 14, -2, 0, 1),
        ('Square-Hut', -30, 14, -1.3734, 1),
        ('Shed', 4, -30, 0.4, 1),
        ('Shed', 24, 16, -0.3, 1),
    ],
    'Sawmill': [
        ('Factory-Hall', 24, -4, 0, 1),
        ('Tin-Shed', -6, 34, 0.3, 1),
        ('Shed', -26, -8, 0.2, 1),
        ('Shed', 24, 18, -0.8, 1),
        ('Shed', 0, -34, 0, 1),
        ('Container', 34, 20, 0, 1),
        ('Container', -32, -22, 0, 1),
    ],
    'Runway': [
        ('Factory-Hall', -40, 30, 0, 0.8),
        ('Tin-Shed', 30, 36, 0, 1),
        ('Shed', 40, 22, 0.2, 1),
        ('Shed', 10, -28, 3.1416, 1),
    ],
    'Harbor Grid': [
        ('Townhouse', -44, -37, 0, 1),
        ('Apartment-Block', -44, -1, 0, 1),
        ('Townhouse', 2, -29, 1.5708, 1),
        ('Corner-Shop', 16, -25, 0, 1),
        ('Townhouse', 32, -25, 0, 1),
        ('Corner-Shop', 48, -25, 0, 1),
        ('Townhouse', -64, -10, 4.7124, 1),
        ('Townhouse', -24, 6, 4.7124, 1),
        ('Corner-Shop', -28, -30, 4.7124, 1),
        ('L-House', 12, -10, 3.1416, 1),
        ('Townhouse', 24, -10, 4.7124, 1),
        ('Two-Tone-Villa', 38, -10, 4.7124, 1),
        ('Townhouse', -44, 14, 0, 1),
        ('Square-Hut', -34, 10, 0, 1),
        ('Townhouse', -18, 18, 0, 1),
        ('Corner-Shop', 14, 6, 1.5708, 1),
        ('Townhouse', 26, 6, 1.5708, 1),
        ('Townhouse', 38, 6, 0, 1),
        ('Townhouse', -32, 22, 4.7124, 1),
        ('Apartment-Block', -16, 38, 4.7124, 1),
        ('Townhouse', 16, 22, 3.1416, 1),
        ('Square-Hut', 32, 22, 3.1416, 1),
        ('Container', -54, -12, 1.5708, 1),
        ('Container', 58, 12, 1.5708, 1),
    ],
    'Lantern Court': [
        ('Two-Tone-Villa', 8, -14, -0.6, 1),
        ('Townhouse', -28, -16, 0.35, 1),
        ('Townhouse', 28, -16, -0.35, 1),
        ('Corner-Shop', -24, 18, 3.3916, 1),
        ('Townhouse', 20, 26, 3.4916, 1),
        ('Low-Wall', -17, -10, 1.5708, 1),
        ('Low-Wall', 17, -6, 1.5708, 1),
        ('Low-Wall', -8, 8, 0, 1),
        ('Low-Wall', 4, 12, 0, 1),
    ],
    'Watchtower': [
        ('Tower', -12, 0, 0, 1),
        ('Shed', -15, 10, 0.5, 1),
        ('Shed', 14, 12, 0.2, 1),
        ('Low-Wall', -20, -8, 0, 1),
        ('Low-Wall', 20, -12, 0, 1),
        ('Low-Wall', -10, -16, 0, 1),
        ('Low-Wall', 10, -16, 0, 1),
    ],
    'Stilt Row': [
        ('Stilt-House', -24, -12, 0.2, 1),
        ('Stilt-House', -12, -12, 0, 1),
        ('Stilt-House', 16, -20, 0, 1),
        ('Stilt-House', 28, -24, -0.2, 1),
        ('Stilt-House', -20, 8, 3.1416, 1),
        ('Square-Hut', -4, 12, 3.1416, 1),
        ('Stilt-House', 12, 12, 3.1416, 1),
        ('Stilt-House', 26, 8, 3.1416, 1),
    ],
    'Cove Point': [
        ('Stilt-House', -20, -10, 0.3, 1),
        ('Stilt-House', -12, -18, 1.5708, 1),
        ('Stilt-House', 16, -10, -0.3, 1),
        ('Stilt-House', -8, 18, 3.1416, 1),
        ('Square-Hut', 0, 14, 3.1416, 1),
        ('Tower', 22, 8, 0, 1),
    ],
}
ROAD_HOUSES = [
    ('Shed', 360, -300, 0.4),
    ('Townhouse', 470, -120, 1.57),
    ('Corner-Shop', 640, 210, 1.7),
    ('Shed', 520, 500, 2.2),
    ('Square-Hut', 300, 610, 0.2),
    ('Townhouse', 150, 650, 2.8),
    ('Shed', -220, 420, 1.1),
    ('Tin-Shed', -472, 382, 0.6),
    ('Shed', -520, 60, 0.1),
    ('L-House', -520, -420, 0.3),
    ('Shed', -120, -440, 0.9),
    ('Townhouse', 120, -540, 1.1),
    ('Shed', 250, -480, 0.2),
    ('Townhouse', 320, 60, 0.4),
    ('Shed', 260, 250, 1.3),
    ('L-House', 150, -170, 0.8),
    ('Shed', -48, 230, 0.5),
    ('Shed', -112, -196, 1.4),
    ('Townhouse', -360, 260, 0.2),
    ('Shed', 560, -260, 0.7),
    ('Square-Hut', -280, 120, 1.0),
    ('Shed', 220, 420, 0.4),
    ('Tin-Shed', -260, -320, 0.9),
    ('Townhouse', 100, 40, 0.6),
]

PROP_PLAN = {
    'Kestrel Hill': [('bench', 4), ('lamp', 4), ('crate', 4), ('barrel', 2), ('fence', 4), ('crate_b', 2)],
    'Old Market': [('stall', 5), ('stall_b', 4), ('crate', 8), ('crate_b', 4), ('crate_c', 4), ('barrel', 5), ('bench', 4), ('lamp', 4), ('fence', 2)],
    'Clock Tower': [('lamp', 7), ('bench', 4), ('crate', 4), ('crate_c', 2), ('barrel', 3), ('stall', 2), ('stall_b', 2), ('fence', 2)],
    'Factory': [('crate', 6), ('crate_b', 3), ('barrel', 4), ('lamp', 3), ('fence', 4)],
    'Substation': [('crate', 4), ('crate_b', 2), ('barrel', 3), ('lamp', 2), ('fence', 4)],
    'Harbour': [('crate', 8), ('crate_b', 4), ('crate_c', 3), ('barrel', 6), ('lamp', 4), ('fence', 4), ('bench', 2)],
    'Farm': [('fence', 6), ('crate', 3), ('barrel', 2), ('lamp', 2)],
    'Sawmill': [('crate', 5), ('crate_b', 3), ('barrel', 3), ('fence', 3), ('lamp', 2)],
    'Runway': [('lamp', 6), ('crate', 3), ('barrel', 2), ('fence', 4)],
    'Harbor Grid': [('crate', 10), ('crate_b', 4), ('crate_c', 3), ('barrel', 6), ('lamp', 7), ('bench', 5), ('fence', 3), ('stall', 2), ('stall_b', 1)],
    'Lantern Court': [('bench', 3), ('lamp', 4), ('crate', 2), ('crate_b', 1), ('barrel', 2), ('fence', 2)],
    'Watchtower': [('crate', 2), ('barrel', 2), ('lamp', 1), ('fence', 3)],
    'Stilt Row': [('bench', 3), ('crate', 2), ('lamp', 2)],
    'Cove Point': [('bench', 2), ('crate', 2), ('barrel', 2), ('lamp', 1)],
}
VARIED = {'Blue-House', 'L-House', 'Shed', 'Stilt-House', 'Container', 'Warehouse', 'Townhouse', 'Corner-Shop',
          'Apartment-Block', 'Square-Hut', 'Two-Tone-Villa', 'Tower-Block', 'Tin-Shed', 'Courtyard-Villa'}
SMALL_PADS = {'Low-Wall', 'Container', 'Tank', 'Square-Hut', 'Clock-Tower'}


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
    # drop stale structure GLBs from earlier passes
    for old in (pack / 'st').glob('*.glb'):
        if old.stem not in protos:
            old.unlink()
    props = kestrel_kit.build_props()
    prop_manifest = []
    for name in props:
        props[name].write(pack / 'props' / (name + '.glb'))
        prop_manifest.append({'name': name, 'url': f'models/kestrel/props/{name}.glb'})
    for old in (pack / 'props').glob('*.glb'):
        if old.stem not in props:
            old.unlink()
    stale = pack / 'tex' / 'roof.jpg'
    if stale.exists():
        stale.unlink()
    kt.init_pads()
    kt.EXTRA_PADS.clear()
    kt.reset_road_profile()
    poi = {name: (x, z) for name, x, z, rad in kt.SITES}
    poi_rad = {name: rad for name, x, z, rad in kt.SITES}
    placements = []

    def add(h, x, z, rot, scale, poi_name):
        p = kestrel_kit.FOOT[h]
        hx, hz = (p[0] * scale, p[1] * scale)
        r = max(hx, hz) * 1.15 + 4.0
        if h in SMALL_PADS:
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
    assert len(placements) <= 160, f'over structure budget: {len(placements)}'
    kt.reset_road_profile()
    (pack / 'data' / 'placements.json').write_text(json.dumps(placements, separators=(',', ':')))
    terrain_bytes, ylo, yhi = kt.build_terrain_glb(tex_dir=pack / 'tex')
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
        if float(kt.paving_weight(np.array(x), np.array(z))) > 0.05:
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
        if float(kt.paving_weight(np.array(x), np.array(z))) > 0.05:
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
        if pname in kt.PAVING and kt.PAVING[pname][0] == 'circle':
            rad = min(rad, kt.PAVING[pname][1] * 1.15)
        elif pname in kt.PAVING:
            rad = min(rad, max(kt.PAVING[pname][1], kt.PAVING[pname][2]) * 1.05)
        for ptype, count in items:
            done = 0
            tr = 0
            while done < count and tr < 1200:
                tr += 1
                ang = prng.uniform(0, 2 * math.pi)
                rr = math.sqrt(prng.random()) * rad * 0.86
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
                scale = rnd(prng.uniform(0.86, 1.14), 3) if ptype.startswith('crate') else 1.0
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
    rm = kt.road_mesh_data()
    pm = kt.paving_mesh_data()
    road_tris = sum(len(rm[k]['idx']) // 3 for k in rm)
    paving_tris = len(pm['idx']) // 3
    road_len = 0.0
    for ln in kt.road_lines()['lines']:
        xs = ln['xs']
        zs = ln['zs']
        road_len += float(np.sum(np.hypot(np.diff(xs), np.diff(zs))))
    stats = {'structures_placed': len(placements), 'unique_prototypes': len(protos),
             'tris_per_prototype': {k: v.tris for k, v in protos.items()},
             'tris_per_prop': {k: v.tris for k, v in props.items()},
             'scene_tris_structures': total_tris, 'scene_tris_props': prop_scene_tris,
             'scene_tris_terrain': 100354, 'scene_tris_roads': road_tris, 'scene_tris_paving': paving_tris,
             'scene_tris_total': total_tris + prop_scene_tris + 100354 + road_tris + paving_tris,
             'props': prop_counts, 'props_total': len(placed_props), 'trees': len(trees), 'rocks': len(rocks),
             'spawn_pool': len(pool), 'terrain_y': [round(ylo, 2), round(yhi, 2)],
             'road_length_m': round(road_len), 'road_half_width_m': kt.ROAD_HALF,
             'paving_sites': sorted(kt.PAVING.keys()), 'window_rows': {k: len(v) for k, v in win_rows.items()},
             'est_structure_draws_lite': est, 'est_prop_draws': est_props, 'tex_bytes': tex_bytes, 'files': {}}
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
    rows = (build / '.kestrel-window-rows.txt').read_text()
    import re as _re
    if 'KESTREL-ROWS-BEGIN' in s:
        s = _re.sub(r"  // KESTREL-ROWS-BEGIN.*?// KESTREL-ROWS-END", "  // KESTREL-ROWS-BEGIN\n" + rows + "\n  // KESTREL-ROWS-END", s, flags=_re.S)
    else:
        m = _re.search(r"^  'Blue-House':.*?\n\}\);", s, flags=_re.M | _re.S)
        assert m, 'window rows anchor missing'
        s = s[:m.start()] + "  // KESTREL-ROWS-BEGIN\n" + rows + "\n  // KESTREL-ROWS-END\n});" + s[m.end():]
    p.write_text(s)
    p = build / 'precomputed-spawns.js'
    s = p.read_text()
    spawns, brpool = (build / '.kestrel-spawns.txt').read_text().split('\n@@\n')
    if 'kestrel: {' in s:
        s = _re.sub(r"  kestrel: \{ center: \[0, 8, 0\],.*?r0: 900 \},", spawns, s, flags=_re.S)
    else:
        s = rep(s, '    cx: 0, cz: 0, r0: 7.563999999999999 },\n};', '    cx: 0, cz: 0, r0: 7.563999999999999 },\n' + spawns + '\n};', label='spawns')
    if '  kestrel: [[' in s:
        s = _re.sub(r"^  kestrel: \[\[.*$", brpool.rstrip(), s, count=1, flags=_re.M)
    else:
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
