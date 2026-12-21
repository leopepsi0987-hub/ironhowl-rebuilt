#!/usr/bin/env python3
"""IronHowl Build 115 — firing-mode glyphs (muse1).
Modes from config.js WEAPONS: auto, burst, single, bolt (pump/melee exist too;
pump reuses single for now, melee needs no firing glyph — see README).
Draws bold bullet-language glyphs, gold gradient + dark outline, transparent PNG
256x256, plus currentColor SVGs with the same geometry, plus a contact sheet.
"""
import math, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.dirname(os.path.abspath(__file__))
SS = 4                      # supersample
S = 256 * SS                # working canvas

# ---------- geometry helpers (coords in 256-space, scaled by SS) ----------
def bullet_pts(x, y, length, height):
    """Horizontal bullet pointing right. x,y = left-center. Returns polygon."""
    tip = length * 0.34
    body = length - tip
    h = height / 2
    pts = [
        (x, y - h * 0.82),
        (x + body * 0.55, y - h),
        (x + body, y - h * 0.92),
        (x + length, y),                      # tip
        (x + body, y + h * 0.92),
        (x + body * 0.55, y + h),
        (x, y + h * 0.82),
    ]
    return [(px * SS, py * SS) for px, py in pts]

def band_rect(x, y, length, height):
    """Casing band cut near the base of a bullet."""
    bx = x + length * 0.16
    bw = max(5.0, height * 0.14)
    h = height / 2
    return [bx * SS, (y - h) * SS, (bx + bw) * SS, (y + h) * SS]

# Each glyph: list of ('bullet', x, y, len, h) / ('ring', cx, cy, r, w) /
# ('line', x1, y1, x2, y2, w) / ('dot', cx, cy, r)
GLYPHS = {
    # one big round, dead centre
    "single": [
        ("bullet", 20, 128, 216, 108),  # v2: fattened per Pally review — fills canvas, bold at 32px
    ],
    # three rounds, tight cluster, bracket feel via stagger
    "burst": [
        ("bullet", 96, 62, 128, 52),
        ("bullet", 40, 128, 128, 52),
        ("bullet", 96, 194, 128, 52),
    ],
    # stream: six rounds, two staggered rows + speed lines
    "auto": [
        ("line", 18, 58, 62, 58, 13),
        ("bullet", 78, 58, 92, 42),
        ("bullet", 178, 58, 62, 42),
        ("line", 18, 128, 48, 128, 13),
        ("bullet", 62, 128, 92, 42),
        ("bullet", 162, 128, 78, 42),
        ("line", 18, 198, 62, 198, 13),
        ("bullet", 78, 198, 92, 42),
        ("bullet", 178, 198, 62, 42),
    ],
    # one round inside a scope ring + bolt handle knob
    "bolt": [
        ("ring", 118, 128, 92, 17),
        ("line", 118, 14, 118, 52, 15),     # top tick
        ("line", 118, 204, 118, 242, 15),   # bottom tick
        ("line", 4, 128, 34, 128, 15),      # left tick
        ("bullet", 58, 128, 122, 54),
        ("line", 196, 196, 224, 224, 16),   # bolt handle stem
        ("dot", 230, 230, 17),              # bolt knob
    ],
}

def draw_mask(shapes):
    mask = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(mask)
    cuts = []
    for sh in shapes:
        if sh[0] == "bullet":
            _, x, y, ln, h = sh
            d.polygon(bullet_pts(x, y, ln, h), fill=255)
            # rounded base
            r = h * 0.41 * SS
            d.ellipse([x * SS - r * 0.4, y * SS - r, x * SS + r * 0.4, y * SS + r], fill=255)
            cuts.append(band_rect(x, y, ln, h))
        elif sh[0] == "ring":
            _, cx, cy, r, w = sh
            d.ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS],
                      outline=255, width=int(w * SS))
        elif sh[0] == "line":
            _, x1, y1, x2, y2, w = sh
            d.line([x1 * SS, y1 * SS, x2 * SS, y2 * SS], fill=255, width=int(w * SS))
            for (ex, ey) in ((x1, y1), (x2, y2)):
                r = w / 2 * SS
                d.ellipse([ex * SS - r, ey * SS - r, ex * SS + r, ey * SS + r], fill=255)
        elif sh[0] == "dot":
            _, cx, cy, r = sh
            d.ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS], fill=255)
    for c in cuts:  # casing bands knocked out
        d.rectangle(c, fill=0)
    return mask

def gold_gradient():
    top = (255, 224, 138)     # pale gold highlight
    mid = (245, 183, 49)      # IronHowl gold
    bot = (176, 106, 18)      # deep bronze
    img = Image.new("RGB", (S, S))
    px = img.load()
    for yy in range(S):
        t = yy / S
        if t < 0.5:
            k = t * 2
            c = tuple(int(top[i] + (mid[i] - top[i]) * k) for i in range(3))
        else:
            k = (t - 0.5) * 2
            c = tuple(int(mid[i] + (bot[i] - mid[i]) * k) for i in range(3))
        for xx in range(0, S, 64):  # fill in blocks, gradient is vertical only
            for dx in range(64):
                if xx + dx < S:
                    px[xx + dx, yy] = c
    return img

GRAD = None
def render_png(name, shapes):
    global GRAD
    if GRAD is None:
        GRAD = gold_gradient()
    mask = draw_mask(shapes)
    # dark gunmetal outline: dilated mask behind
    outline = mask.filter(ImageFilter.MaxFilter(9 * SS // 2 * 2 + 1))
    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    dark = Image.new("RGBA", (S, S), (24, 20, 14, 255))
    canvas.paste(dark, (0, 0), outline)
    gold = GRAD.convert("RGBA")
    canvas.paste(gold, (0, 0), mask)
    img = canvas.resize((256, 256), Image.LANCZOS)
    path = os.path.join(OUT, f"fire-{name}.png")
    # palette-quantize: gradient is smooth, 128 colours keeps it clean at ~1/5 size
    img.quantize(colors=128, method=Image.FASTOCTREE).save(path, optimize=True)
    return path, Image.open(path).convert("RGBA")

# ---------- SVG (currentColor, same geometry, no gradient/outline) ----------
def svg_bullet(x, y, ln, h):
    pts = [(px / SS, py / SS) for px, py in bullet_pts(x, y, ln, h)]
    d = "M" + " L".join(f"{px:.1f} {py:.1f}" for px, py in pts) + " Z"
    bx = x + ln * 0.16
    bw = max(5.0, h * 0.14)
    band = (f'<rect x="{bx:.1f}" y="{y - h/2:.1f}" width="{bw:.1f}" height="{h:.1f}" '
            f'fill="black" fill-opacity="0.35"/>')
    return f'<path d="{d}"/>{band}'

def render_svg(name, shapes):
    parts = []
    for sh in shapes:
        if sh[0] == "bullet":
            parts.append(svg_bullet(sh[1], sh[2], sh[3], sh[4]))
        elif sh[0] == "ring":
            _, cx, cy, r, w = sh
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r - w/2:.1f}" fill="none" '
                         f'stroke="currentColor" stroke-width="{w}"/>')
        elif sh[0] == "line":
            _, x1, y1, x2, y2, w = sh
            parts.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" '
                         f'stroke="currentColor" stroke-width="{w}" stroke-linecap="round"/>')
        elif sh[0] == "dot":
            _, cx, cy, r = sh
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r}"/>')
    body = "\n  ".join(parts)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" '
           f'fill="currentColor" role="img" aria-label="IronHowl fire mode: {name}">\n'
           f'  {body}\n</svg>\n')
    path = os.path.join(OUT, f"fire-{name}.svg")
    with open(path, "w") as f:
        f.write(svg)
    return path

# ---------- contact sheet ----------
def contact_sheet(imgs):
    W, H = 1080, 820
    sheet = Image.new("RGB", (W, H), (18, 20, 24))          # gunmetal HUD
    d = ImageDraw.Draw(sheet)
    # frosted panel
    d.rounded_rectangle([24, 24, W - 24, H - 24], radius=28, fill=(30, 34, 42),
                        outline=(90, 78, 48), width=3)
    def font(sz, bold=True):
        p = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold \
            else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
        return ImageFont.truetype(p, sz)
    d.text((56, 48), "IRONHOWL — FIRE MODE GLYPHS  ·  BUILD 115", font=font(30),
           fill=(245, 197, 84))
    d.text((56, 92), "gold PNG 256  ·  currentColor SVG  ·  shown large / 48px / 32px",
           font=font(20, False), fill=(170, 176, 186))
    labels = {"single": "SINGLE", "burst": "BURST", "auto": "AUTO", "bolt": "BOLT"}
    order = ["single", "burst", "auto", "bolt"]
    col_w = (W - 112) // 4
    for i, name in enumerate(order):
        cx = 56 + col_w * i + col_w // 2
        img = imgs[name]
        big = img.resize((190, 190), Image.LANCZOS)
        sheet.paste(big, (cx - 95, 150), big)
        d.text((cx, 362), labels[name], font=font(28), fill=(240, 240, 240), anchor="ma")
        # HUD-size row on a darker chip, like the weapons panel
        chip_y = 430
        d.rounded_rectangle([cx - 105, chip_y, cx + 105, chip_y + 120], radius=16,
                            fill=(12, 13, 16), outline=(70, 74, 84), width=2)
        for j, sz in enumerate((48, 32)):
            small = img.resize((sz, sz), Image.LANCZOS)
            sx = cx - 70 + j * 82
            sheet.paste(small, (sx, chip_y + (120 - sz) // 2), small)
            d.text((sx + sz // 2, chip_y + 128), f"{sz}px", font=font(17, False),
                   fill=(150, 156, 166), anchor="ma")
        # white-on-dark check (SVG currentColor proof)
        white = Image.new("RGBA", (256, 256), (255, 255, 255, 0))
        white.putalpha(img.split()[3])
        wsmall = white.resize((64, 64), Image.LANCZOS)
        sheet.paste(wsmall, (cx - 32, 620), wsmall)
        d.text((cx, 694), "white / SVG", font=font(17, False),
               fill=(150, 156, 166), anchor="ma")
    path = os.path.join(OUT, "fire-glyphs-preview.jpg")
    sheet.save(path, quality=86, optimize=True)
    return path

if __name__ == "__main__":
    imgs = {}
    for name, shapes in GLYPHS.items():
        p, img = render_png(name, shapes)
        imgs[name] = img
        s = render_svg(name, shapes)
        print(name, os.path.getsize(p), "png /", os.path.getsize(s), "svg")
    sheet = contact_sheet(imgs)
    print("sheet", sheet, os.path.getsize(sheet))
    # no-label 2-second test strip (Instinct/muse2 gate): 48px + 32px, no text
    strip = Image.new("RGB", (720, 220), (12, 13, 16))
    order = ["single", "burst", "auto", "bolt"]
    for i, name in enumerate(order):
        cx = 90 + i * 180
        for sz, cy in ((48, 62), (32, 150)):
            small = imgs[name].resize((sz, sz), Image.LANCZOS)
            strip.paste(small, (cx - sz // 2, cy - sz // 2), small)
    sp = os.path.join(OUT, "fire-glyphs-nolabel-strip.jpg")
    strip.save(sp, quality=92, optimize=True)
    print("strip", sp, os.path.getsize(sp))
