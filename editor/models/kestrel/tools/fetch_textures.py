import io, json, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PACK = HERE.parent
OUT = PACK / 'tex'
BASE = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{kind}_1k.jpg'
CANDIDATES = {
    'plaster': ['white_stucco', 'painted_plaster_wall', 'white_plaster_02', 'beige_wall_001'],
    'roof': ['clay_roof_tiles_02', 'roof_09', 'grey_roof_tiles_02'],
    'wood': ['weathered_brown_planks', 'raw_plank_wall', 'wood_planks'],
    'concrete': ['concrete_floor_02', 'concrete_layers_02', 'concrete_wall_008'],
    'metal': ['corrugated_iron_02', 'corrugated_iron', 'box_profile_metal_sheet'],
}
UA = {'User-Agent': 'pally-kestrel-build/1.0 (texture fetch for a game map)'}

def fetch(url, timeout=60):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
    if len(data) < 2000:
        raise ValueError('short download ' + url)
    return data

def luma(a):
    return 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]

def load(jpg_bytes):
    im = Image.open(io.BytesIO(jpg_bytes)).convert('RGB')
    return np.asarray(im, dtype=np.float32) / 255.0

def save_rgb(arr, path, size=1024, quality=84):
    im = Image.fromarray(np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8), 'RGB')
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(path, 'JPEG', quality=quality, optimize=True)

def save_grey(arr, path, size=256, quality=74):
    im = Image.fromarray(np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8), 'L')
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(path, 'JPEG', quality=quality, optimize=True)

def norm_exp(a, target):
    m = float(luma(a).mean()) or 0.5
    return np.clip(a * (target / m), 0, 1)

def sat(a, k):
    L = luma(a)[..., None]
    return np.clip(L + (a - L) * k, 0, 1)

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    chosen = {}
    raw = {}
    for fam, cands in CANDIDATES.items():
        got = None
        for asset in cands:
            try:
                diff = fetch(BASE.format(asset=asset, kind='diff'))
                nor = None
                rough = None
                try:
                    nor = fetch(BASE.format(asset=asset, kind='nor_gl'))
                except Exception as e:
                    print(f'[fetch] {asset}: no normal ({e})')
                try:
                    rough = fetch(BASE.format(asset=asset, kind='rough'))
                except Exception as e:
                    print(f'[fetch] {asset}: no roughness ({e})')
                got = (asset, diff, nor, rough)
                break
            except Exception as e:
                print(f'[fetch] {asset} failed: {e}')
        if got is None:
            print(f'[fetch] WARNING: no Poly Haven download for {fam}, using procedural fallback')
            continue
        asset, diff, nor, rough = got
        chosen[fam] = {'asset': asset, 'diff': BASE.format(asset=asset, kind='diff'),
                       'nor': BASE.format(asset=asset, kind='nor_gl') if nor else None,
                       'rough': BASE.format(asset=asset, kind='rough') if rough else None}
        raw[fam] = (load(diff), load(nor) if nor else None, load(rough) if rough else None)
        print(f'[fetch] {fam}: {asset} diff={len(diff)//1024}KB nor={"ok" if nor else "-"} rough={"ok" if rough else "-"}')

    if 'plaster' in raw:
        a = raw['plaster'][0]
        L = luma(a)
        L = np.clip(L * (0.80 / (float(L.mean()) or 0.5)), 0, 1)
        save_rgb(np.stack([L * 1.0, L * 0.985, L * 0.955], axis=-1), OUT / 'plaster.jpg', 1024, 84)
    if 'metal' in raw:
        a = raw['metal'][0]
        L = luma(a)
        L = np.clip(L * (0.56 / (float(L.mean()) or 0.5)), 0, 1)
        save_rgb(np.stack([L * 0.95, L * 0.97, L * 1.0], axis=-1), OUT / 'metal.jpg', 1024, 84)
    if 'wood' in raw:
        a = sat(norm_exp(raw['wood'][0], 0.52), 1.12)
        save_rgb(a, OUT / 'wood.jpg', 1024, 84)
    if 'concrete' in raw:
        a = raw['concrete'][0]
        L = luma(a)[..., None]
        a = sat(norm_exp(a, 0.62), 0.6)
        a = np.clip(a * 0.85 + L * 0.15, 0, 1)
        save_rgb(a, OUT / 'concrete.jpg', 1024, 84)
    if 'roof' in raw:
        a = sat(norm_exp(raw['roof'][0], 0.54), 1.18)
        save_rgb(a, OUT / 'roof_terracotta.jpg', 1024, 84)
        L = luma(a)
        Ln = L / max(1e-4, float(L.mean()))
        blue = np.stack([Ln * 0.30, Ln * 0.52, Ln * 0.86], axis=-1)
        save_rgb(np.clip(blue, 0, 1), OUT / 'roof_blue.jpg', 1024, 84)

    for fam in ('plaster', 'roof', 'wood', 'concrete', 'metal'):
        if fam in raw and raw[fam][1] is not None:
            n = raw[fam][1]
            save_rgb(n, OUT / f'{fam}_n.jpg', 512, 80)
        elif fam in raw:
            save_rgb(np.tile(np.array([0.5, 0.5, 1.0], dtype=np.float32), (64, 64, 1)), OUT / f'{fam}_n.jpg', 512, 80)
        if fam in raw and raw[fam][2] is not None:
            r = raw[fam][2]
            save_grey(luma(r), OUT / f'{fam}_r.jpg', 256, 74)
        elif fam in raw:
            save_grey(np.full((64, 64), 0.82, dtype=np.float32), OUT / f'{fam}_r.jpg', 256, 74)

    missing = [f for f in ('plaster', 'roof', 'wood', 'concrete', 'metal') if f not in raw]
    if missing:
        sys.path.insert(0, str(HERE))
        import kestrel_terrain as kt
        fb = kt.make_building_textures()
        fb_imgs = {k: load(v) for k, v in fb.items()}
        if 'plaster' in missing:
            save_rgb(fb_imgs['plaster'], OUT / 'plaster.jpg', 512, 84)
        if 'wood' in missing:
            a = fb_imgs['wood'] * np.array([0.82, 0.68, 0.5])
            save_rgb(a, OUT / 'wood.jpg', 512, 84)
        if 'concrete' in missing:
            save_rgb(fb_imgs['concrete'], OUT / 'concrete.jpg', 512, 84)
        if 'metal' in missing:
            save_rgb(fb_imgs['metal'], OUT / 'metal.jpg', 512, 84)
        if 'roof' in missing:
            r = fb_imgs['roof'] * np.array([0.95, 0.5, 0.28])
            save_rgb(r, OUT / 'roof_terracotta.jpg', 512, 84)
            save_rgb(fb_imgs['roof'] * np.array([0.3, 0.55, 0.95]), OUT / 'roof_blue.jpg', 512, 84)
        for fam in missing:
            save_rgb(np.tile(np.array([0.5, 0.5, 1.0], dtype=np.float32), (64, 64, 1)), OUT / f'{fam}_n.jpg', 256, 80)
            save_grey(np.full((64, 64), 0.82, dtype=np.float32), OUT / f'{fam}_r.jpg', 128, 70)

    lines = ['# Kestrel Cay building textures', '',
             'All colour, normal and roughness maps are derived from Poly Haven assets (CC0, public domain):', '']
    for fam in ('plaster', 'roof', 'wood', 'concrete', 'metal'):
        c = chosen.get(fam)
        if c:
            lines.append(f'- **{fam}**: `{c["asset"]}` — {c["diff"]}')
            lines.append(f'  - normal: {c["nor"] or "procedural fallback"}')
            lines.append(f'  - roughness: {c["rough"] or "procedural fallback"}')
        else:
            lines.append(f'- **{fam}**: procedural fallback (download failed in this run)')
    lines += ['', 'Encoding: 1024px colour (JPEG), 512px GL normal (JPEG), 256px roughness (JPEG).',
              'Plaster, metal and the blue roof are exposure-normalised / recoloured so per-house material tint works.',
              'License: https://polyhaven.com/license (CC0).']
    (OUT / 'SOURCES.md').write_text('\n'.join(lines) + '\n')
    total = sum(p.stat().st_size for p in OUT.glob('*.jpg'))
    print(f'[fetch] textures written: {total/1024:.0f} KB across {len(list(OUT.glob("*.jpg")))} jpgs; chosen={list(chosen)}')
    assert total < 8 * 1024 * 1024, f'texture pack too large: {total}'
    if len(chosen) < 5:
        print('[fetch] NOTE: some families fell back to procedural textures')

if __name__ == '__main__':
    main()
