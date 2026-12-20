#!/usr/bin/env python3
"""Build 112 outfit item icons: garment silhouettes filled with the outfit's UV sheet.

Reads  <skins_dir>/sNN_*_shirt.jpg  and  <skins_dir>/sNN_*_jeans.jpg
Writes <out_dir>/shirt_sNN.png      and  <out_dir>/jeans_sNN.png   (256x256 RGBA)
"""
import sys, glob, os, re
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

OUT = 256
S = 4
W = OUT * S

def tee_mask():
    m = Image.new('L', (W, W), 0)
    d = ImageDraw.Draw(m)
    s = lambda pts: [(x * S, y * S) for x, y in pts]
    pts = [
        (100, 44), (94, 38), (78, 42), (60, 48),
        (20, 86), (14, 96), (26, 122), (58, 106),
        (66, 108), (66, 178), (70, 226),
        (186, 226), (190, 178), (190, 108),
        (198, 106), (230, 122), (242, 96), (236, 86),
        (196, 48), (178, 42), (162, 38), (156, 44),
        (128, 60),
    ]
    d.polygon(s(pts), fill=255)
    m = m.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    d2 = ImageDraw.Draw(m)
    d2.ellipse(s([(116, 32), (140, 52)]), fill=0)
    return m

def jeans_mask():
    m = Image.new('L', (W, W), 0)
    d = ImageDraw.Draw(m)
    s = lambda pts: [(x * S, y * S) for x, y in pts]
    pts = [
        (84, 34), (172, 34),
        (182, 74), (184, 128), (176, 226),
        (136, 226), (133, 164), (128, 128),
        (123, 164), (120, 226),
        (80, 226), (72, 128), (74, 74),
        (84, 46),
    ]
    d.polygon(s(pts), fill=255)
    m = m.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    return m

SHAPES = {'shirt': tee_mask(), 'jeans': jeans_mask()}

def make_icon(sheet_path, shape_name, out_path):
    mask = SHAPES[shape_name]
    mask_small = mask.resize((OUT, OUT), Image.LANCZOS)
    fabric = Image.open(sheet_path).convert('RGB').resize((OUT, OUT), Image.LANCZOS)
    fabric = ImageEnhance.Color(fabric).enhance(1.06)
    fabric = ImageEnhance.Contrast(fabric).enhance(1.04)
    light = Image.new('L', (OUT, OUT))
    lp = light.load()
    for y in range(OUT):
        t = y / (OUT - 1)
        v = max(0, min(255, int(255 * (1.05 - 0.26 * t))))
        for x in range(OUT):
            lp[x, y] = v
    lit = ImageChops.multiply(fabric, Image.merge('RGB', (light, light, light)))
    side = Image.new('L', (OUT, OUT), 255)
    sp = side.load()
    for x in range(OUT):
        t = abs(x - (OUT - 1) / 2) / ((OUT - 1) / 2)
        v = int(255 - 88 * (t ** 2.2))
        for y in range(OUT):
            sp[x, y] = v
    lit = ImageChops.multiply(lit, Image.merge('RGB', (side, side, side)))
    sheen = Image.new('L', (OUT, OUT), 0)
    sd = ImageDraw.Draw(sheen)
    sd.polygon([(24, 40), (78, 0), (128, 0), (24, 96)], fill=26)
    sd.polygon([(150, OUT), (OUT, 120), (OUT, 160), (184, OUT)], fill=18)
    sheen = sheen.filter(ImageFilter.GaussianBlur(6))
    lit = ImageChops.add(lit, Image.merge('RGB', (sheen, sheen, sheen)))
    er = mask_small.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.0))
    edge = ImageChops.subtract(mask_small, er).filter(ImageFilter.GaussianBlur(0.8))
    dark = Image.new('RGB', (OUT, OUT), (8, 10, 14))
    lit = Image.composite(dark, lit, edge.point(lambda v: min(255, int(v * 1.15))))
    rgba = lit.convert('RGBA')
    rgba.putalpha(mask_small)
    outline = mask_small.filter(ImageFilter.MaxFilter(3))
    outline = ImageChops.subtract(outline, mask_small).filter(ImageFilter.GaussianBlur(0.6))
    shadow = Image.new('RGBA', (OUT, OUT), (0, 0, 0, 0))
    shadow.putalpha(outline.point(lambda v: int(v * 0.55)))
    base = Image.new('RGBA', (OUT, OUT), (0, 0, 0, 0))
    base.alpha_composite(shadow)
    base.alpha_composite(rgba)
    ds = ImageChops.offset(mask_small.point(lambda v: int(v * 0.30)), 3, 5).filter(ImageFilter.GaussianBlur(4))
    out = Image.new('RGBA', (OUT, OUT), (0, 0, 0, 0))
    drop = Image.new('RGBA', (OUT, OUT), (0, 0, 0, 0))
    drop.putalpha(ds)
    out.alpha_composite(drop)
    out.alpha_composite(base)
    out.save(out_path, optimize=True)

def main():
    skins_dir, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    made = 0
    for part in ('shirt', 'jeans'):
        for p in sorted(glob.glob(os.path.join(skins_dir, '*_%s.jpg' % part))):
            m = re.match(r'^(s\d\d)_', os.path.basename(p))
            if not m:
                continue
            sid = m.group(1)
            make_icon(p, part, os.path.join(out_dir, '%s_%s.png' % (part, sid)))
            made += 1
    print('icons:', made)

if __name__ == '__main__':
    main()
