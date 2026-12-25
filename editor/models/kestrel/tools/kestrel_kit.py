import math
from kestrel_glb import Glb

FOOT = {'Blue-House': (5.2, 4.7), 'L-House': (6.2, 5.2), 'Stilt-House': (4.2, 3.9), 'Courtyard-Villa': (7.8, 6.2), 'Factory-Hall': (14.0, 9.0), 'Warehouse': (10.0, 7.0), 'Shed': (3.8, 3.3), 'Tower': (3.2, 3.2), 'Tank': (2.2, 2.2), 'Container': (3.4, 1.7), 'Low-Wall': (2.2, 0.6),
 'Townhouse': (6.2, 4.9), 'Corner-Shop': (7.0, 5.3), 'Apartment-Block': (14.2, 6.2), 'Square-Hut': (2.7, 2.7), 'Two-Tone-Villa': (8.8, 6.6), 'Tower-Block': (6.2, 6.2), 'Tin-Shed': (11.2, 7.9), 'Clock-Tower': (4.2, 4.2), 'Grand-Mansion': (19.2, 16.5)}
W = 1.0
H = 2.25

# ---------- detail helpers (all keep window apertures untouched) ----------

def win_x(g, mat, z, xc, w, lo, hi, thick, mull=None, transom=True):
    hw = w / 2.0; fw = 0.10; pr = thick / 2.0 + 0.06
    if mull is None:
        mull = w >= 1.5
    g.box(mat, xc - hw - fw, lo - 0.08, z - pr, xc - hw, hi + fw, z + pr, tile=2.0)
    g.box(mat, xc + hw, lo - 0.08, z - pr, xc + hw + fw, hi + fw, z + pr, tile=2.0)
    g.box(mat, xc - hw - fw, hi, z - pr, xc + hw + fw, hi + fw, z + pr, tile=2.0)
    g.box(mat, xc - hw - fw - 0.08, lo - 0.12, z - pr - 0.12, xc + hw + fw + 0.08, lo, z + pr + 0.06, tile=2.0)
    if transom:
        g.box(mat, xc - hw, hi - 0.10, z - pr + 0.03, xc + hw, hi - 0.02, z + pr - 0.03, tile=2.0)
    if mull:
        for s in (-1, 1):
            g.box(mat, xc + s * 0.47 - 0.035, lo, z - pr + 0.03, xc + s * 0.47 + 0.035, hi - 0.10, z + pr - 0.03, tile=2.0)

def win_z(g, mat, x, zc, w, lo, hi, thick, mull=None, transom=True):
    hw = w / 2.0; fw = 0.10; pr = thick / 2.0 + 0.06
    if mull is None:
        mull = w >= 1.5
    g.box(mat, x - pr, lo - 0.08, zc - hw - fw, x + pr, hi + fw, zc - hw, tile=2.0)
    g.box(mat, x - pr, lo - 0.08, zc + hw, x + pr, hi + fw, zc + hw + fw, tile=2.0)
    g.box(mat, x - pr, hi, zc - hw - fw, x + pr, hi + fw, zc + hw + fw, tile=2.0)
    g.box(mat, x - pr - 0.12, lo - 0.12, zc - hw - fw - 0.08, x + pr + 0.06, lo, zc + hw + fw + 0.08, tile=2.0)
    if transom:
        g.box(mat, x - pr + 0.03, hi - 0.10, zc - hw, x + pr - 0.03, hi - 0.02, zc + hw, tile=2.0)
    if mull:
        for s in (-1, 1):
            g.box(mat, x - pr + 0.03, lo, zc + s * 0.47 - 0.035, x + pr - 0.03, hi - 0.10, zc + s * 0.47 + 0.035, tile=2.0)

def door_x(g, mat, wood, z, xc, w, lo, hi, thick, leaf=1, fw=0.11):
    hw = w / 2.0; pr = thick / 2.0 + 0.05
    g.box(mat, xc - hw - fw, lo, z - pr, xc - hw, hi, z + pr, tile=2.0)
    g.box(mat, xc + hw, lo, z - pr, xc + hw + fw, hi + fw, z + pr, tile=2.0)
    g.box(mat, xc - hw - fw, hi, z - pr, xc + hw + fw, hi + fw, z + pr, tile=2.0)
    if leaf and wood:
        xa = xc + leaf * (hw + fw); xb = xa + leaf * 0.78
        g.box(wood, min(xa, xb), lo, z - pr - 0.07, max(xa, xb), hi - 0.12, z - pr, tile=1.6)

def door_z(g, mat, wood, x, zc, w, lo, hi, thick, leaf=1, fw=0.11):
    hw = w / 2.0; pr = thick / 2.0 + 0.05
    g.box(mat, x - pr, lo, zc - hw - fw, x + pr, hi, zc - hw, tile=2.0)
    g.box(mat, x - pr, lo, zc + hw, x + pr, hi + fw, zc + hw + fw, tile=2.0)
    g.box(mat, x - pr, hi, zc - hw - fw, x + pr, hi + fw, zc + hw + fw, tile=2.0)
    if leaf and wood:
        za = zc + leaf * (hw + fw); zb = za + leaf * 0.78
        g.box(wood, x - pr - 0.07, lo, min(za, zb), x - pr, hi - 0.12, max(za, zb), tile=1.6)

def roof_x(g, mat, trim, x0, x1, z0, z1, ye, yr, tile=2.0):
    g.gable_x(mat, x0, x1, z0, z1, ye, yr, tile=tile)
    g.box(trim, x0, ye - 0.16, z0 - 0.07, x1, ye + 0.03, z0 + 0.07, tile=2.5)
    g.box(trim, x0, ye - 0.16, z1 - 0.07, x1, ye + 0.03, z1 + 0.07, tile=2.5)
    zm = (z0 + z1) / 2
    g.box(mat, x0 - 0.04, yr - 0.13, zm - 0.15, x1 + 0.04, yr + 0.08, zm + 0.15, tile=tile)

def roof_z(g, mat, trim, z0, z1, x0, x1, ye, yr, tile=2.0):
    g.gable_z(mat, z0, z1, x0, x1, ye, yr, tile=tile)
    g.box(trim, x0 - 0.07, ye - 0.16, z0, x0 + 0.07, ye + 0.03, z1, tile=2.5)
    g.box(trim, x1 - 0.07, ye - 0.16, z0, x1 + 0.07, ye + 0.03, z1, tile=2.5)
    xm = (x0 + x1) / 2
    g.box(mat, xm - 0.15, yr - 0.13, z0 - 0.04, xm + 0.15, yr + 0.08, z1 + 0.04, tile=tile)

def corner_posts(g, mat, pts, y0, y1, s=0.22):
    for cx, cz in pts:
        g.box(mat, cx - s / 2, y0, cz - s / 2, cx + s / 2, y1, cz + s / 2, tile=2.0)

def awning_x(g, mat, z, xc, w, y, depth=0.95, drop=0.32, face=-1):
    zf = z + face * 0.14
    zb = zf + face * depth
    g.quad(mat, (xc - w / 2, y, zf), (xc + w / 2, y, zf), (xc + w / 2, y - drop, zb), (xc - w / 2, y - drop, zb), tile=2.0)
    g.box(mat, xc - w / 2, y - drop - 0.16, zb - 0.04, xc + w / 2, y - drop, zb + 0.04, tile=2.0)

def ac_unit(g, mat, x, y, z, w=0.85, h=0.55, d=0.42):
    g.box(mat, x, y, z, x + w, y + h, z + d, tile=1.6)
    g.box(mat, x + 0.08, y + 0.08, z + d, x + w - 0.08, y + h - 0.08, z + d + 0.035, tile=1.6)

def chimney(g, wall, trim, x, z, y0, y1, w=0.62):
    g.box(wall, x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, tile=2.0)
    g.box(trim, x - w / 2 - 0.08, y1, z - w / 2 - 0.08, x + w / 2 + 0.08, y1 + 0.12, z + w / 2 + 0.08, tile=2.0)



def hip_roof(g, mat, trim, x0, x1, z0, z1, ye, yr, tile=2.0):
    xm = (x0 + x1) / 2
    zm = (z0 + z1) / 2
    hx = x1 - x0
    hz = z1 - z0
    if hx >= hz:
        r = min(hz * 0.42, 1.8)
        rx0, rx1 = xm - r, xm + r
        g.quad(mat, (x0, ye, z0), (rx0, yr, zm), (rx1, yr, zm), (x1, ye, z0), tile)
        g.quad(mat, (x1, ye, z1), (rx1, yr, zm), (rx0, yr, zm), (x0, ye, z1), tile)
        g.tri(mat, (x0, ye, z0), (x0, ye, z1), (rx0, yr, zm), tile=tile)
        g.tri(mat, (x1, ye, z1), (x1, ye, z0), (rx1, yr, zm), tile=tile)
        g.box(mat, rx0, yr - 0.1, zm - 0.14, rx1, yr + 0.07, zm + 0.14, tile)
    else:
        r = min(hx * 0.42, 1.8)
        rz0, rz1 = zm - r, zm + r
        g.quad(mat, (x0, ye, z0), (xm, yr, rz0), (xm, yr, rz1), (x0, ye, z1), tile)
        g.quad(mat, (x1, ye, z1), (xm, yr, rz1), (xm, yr, rz0), (x1, ye, z0), tile)
        g.tri(mat, (x0, ye, z1), (x1, ye, z1), (xm, yr, rz1), tile=tile)
        g.tri(mat, (x1, ye, z0), (x0, ye, z0), (xm, yr, rz0), tile=tile)
        g.box(mat, xm - 0.14, yr - 0.1, rz0, xm + 0.14, yr + 0.07, rz1, tile)
    g.box(trim, x0 - 0.08, ye - 0.16, z0 - 0.08, x1 + 0.08, ye + 0.02, z0 + 0.08, tile=2.4)
    g.box(trim, x0 - 0.08, ye - 0.16, z1 - 0.08, x1 + 0.08, ye + 0.02, z1 + 0.08, tile=2.4)
    g.box(trim, x0 - 0.08, ye - 0.16, z0, x0 + 0.08, ye + 0.02, z1, tile=2.4)
    g.box(trim, x1 - 0.08, ye - 0.16, z0, x1 + 0.08, ye + 0.02, z1, tile=2.4)


def flat_roof(g, roofmat, trim, x0, x1, z0, z1, y, parapet=0.55, thick=0.26, tile=2.0):
    g.box(roofmat, x0 - 0.12, y, z0 - 0.12, x1 + 0.12, y + 0.2, z1 + 0.12, tile=tile)
    yp = y + 0.2
    g.box(trim, x0 - 0.12, yp, z0 - 0.12, x1 + 0.12, yp + parapet, z0 - 0.12 + thick, tile=2.2)
    g.box(trim, x0 - 0.12, yp, z1 + 0.12 - thick, x1 + 0.12, yp + parapet, z1 + 0.12, tile=2.2)
    g.box(trim, x0 - 0.12, yp, z0 - 0.12 + thick, x0 - 0.12 + thick, yp + parapet, z1 + 0.12 - thick, tile=2.2)
    g.box(trim, x1 + 0.12 - thick, yp, z0 - 0.12 + thick, x1 + 0.12, yp + parapet, z1 + 0.12 - thick, tile=2.2)


def arch_roof(g, mat, trim, x0, x1, z0, z1, y_eave, rise, segs=6, tile=2.0):
    zm = (z0 + z1) / 2
    hz = (z1 - z0) / 2
    pts = []
    for i in range(segs + 1):
        t = i / segs
        z = z0 + (z1 - z0) * t
        y = y_eave + rise * math.sin(math.pi * t)
        pts.append((z, y))
    for i in range(segs):
        za, ya = pts[i]
        zb, yb = pts[i + 1]
        g.quad(mat, (x0, ya, za), (x0, yb, zb), (x1, yb, zb), (x1, ya, za), tile)
    # eave trims
    g.box(trim, x0 - 0.05, y_eave - 0.14, z0 - 0.08, x1 + 0.05, y_eave + 0.02, z0 + 0.08, tile=2.2)
    g.box(trim, x0 - 0.05, y_eave - 0.14, z1 - 0.08, x1 + 0.05, y_eave + 0.02, z1 + 0.08, tile=2.2)


def balustrade(g, mat, x0, x1, z, y0, y1, step=1.1, thick=0.09):
    g.box(mat, x0, y1 - 0.12, z - 0.07, x1, y1, z + 0.07, tile=1.8)
    n = max(1, int(round((x1 - x0) / step)))
    for i in range(n + 1):
        px = x0 + (x1 - x0) * i / n
        g.box(mat, px - thick / 2, y0, z - 0.06, px + thick / 2, y1 - 0.12, z + 0.06, tile=1.8)

# ---------- prototypes ----------

def blue_house():
    g = Glb('Blue-House')
    wall = g.mat('plaster', (1.0, 0.94, 0.84), 0.9)
    roof = g.mat('roof_blue', (1.0, 1.0, 1.0), 0.8)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.95, 0.95, 0.94), 0.92)
    t = 0.25
    g.box(conc, -4.5, 0.0, -4.0, 4.5, 0.15, 4.0)
    g.box(conc, -0.8, 0.0, -4.65, 0.8, 0.12, -4.0)
    g.wall_x(wall, -4.0, -4.5, 4.5, 0.15, 3.2, t, [(0, 1.2, 0.15, 2.35, False), (-2.6, 1.8, W, H, True), (2.6, 1.8, W, H, True)])
    g.wall_x(wall, 4.0, -4.5, 4.5, 0.15, 3.2, t, [(-2.6, 1.8, W, H, True), (2.6, 1.8, W, H, True)])
    g.wall_z(wall, -4.5, -4.0, 4.0, 0.15, 3.2, t, [(0, 1.8, W, H, True)])
    g.wall_z(wall, 4.5, -4.0, 4.0, 0.15, 3.2, t, [(0, 1.8, W, H, True)])
    for xc in (-2.6, 2.6):
        win_x(g, trim, -4.0, xc, 1.8, W, H, t)
        win_x(g, trim, 4.0, xc, 1.8, W, H, t)
    win_z(g, trim, -4.5, 0.0, 1.8, W, H, t)
    win_z(g, trim, 4.5, 0.0, 1.8, W, H, t)
    door_x(g, trim, wood, -4.0, 0.0, 1.2, 0.15, 2.35, t, leaf=1)
    awning_x(g, 'metal', -4.0, 0.0, 2.1, 2.95, depth=1.0, drop=0.32, face=-1)
    g.box(wood, -4.5, 3.1, -4.0, 4.5, 3.25, -2.2)
    g.box(wood, -4.5, 3.1, 2.7, 4.5, 3.25, 4.0)
    g.box(wood, -2.6, 3.1, -2.2, 4.5, 3.25, 2.7)
    g.stairs(wood, -3.8, 2.5, -2.8, -2.0, 0.15, 3.1, 10)
    z2 = 4.25
    h2 = 5.5
    g.wall_x(wall, -4.0, -4.5, 4.5, 3.25, 6.2, t, [(-2.6, 1.8, z2, h2, True), (2.6, 1.8, z2, h2, True)])
    g.wall_x(wall, 4.0, -4.5, 4.5, 3.25, 6.2, t, [(-2.6, 1.8, z2, h2, True), (2.6, 1.8, z2, h2, True)])
    g.wall_z(wall, -4.5, -4.0, 4.0, 3.25, 6.2, t, [(0, 1.8, z2, h2, True)])
    g.wall_z(wall, 4.5, -4.0, 4.0, 3.25, 6.2, t, [(0, 1.8, z2, h2, True)])
    for xc in (-2.6, 2.6):
        win_x(g, trim, -4.0, xc, 1.8, z2, h2, t)
        win_x(g, trim, 4.0, xc, 1.8, z2, h2, t)
    win_z(g, trim, -4.5, 0.0, 1.8, z2, h2, t)
    win_z(g, trim, 4.5, 0.0, 1.8, z2, h2, t)
    corner_posts(g, trim, [(-4.5, -4.0), (4.5, -4.0), (-4.5, 4.0), (4.5, 4.0)], 0.15, 6.2, s=0.24)
    roof_x(g, roof, trim, -5.0, 5.0, -4.55, 4.55, 6.2, 7.45, tile=2.0)
    g.tri(wall, (4.5, 6.2, -4.0), (4.5, 7.45, 0.0), (4.5, 6.2, 4.0))
    g.tri(wall, (-4.5, 6.2, 4.0), (-4.5, 7.45, 0.0), (-4.5, 6.2, -4.0))
    chimney(g, conc, trim, 2.8, 1.2, 5.9, 7.75)
    g.box(conc, -2.0, 3.05, -5.3, 2.0, 3.17, -4.0)
    g.box(conc, -2.0, 3.17, -5.3, 2.0, 3.55, -5.15)
    g.box(wood, -2.02, 3.92, -5.32, 2.02, 4.02, -5.2, tile=1.6)
    for px in (-1.95, -0.65, 0.65, 1.95):
        g.box(wood, px - 0.04, 3.55, -5.3, px + 0.04, 3.92, -5.22, tile=1.6)
    for sx in (-1.96, 1.96):
        g.box(wood, sx - 0.04, 3.92, -4.0, sx + 0.04, 4.02, -5.2, tile=1.6)
        g.box(wood, sx - 0.04, 3.17, -4.06, sx + 0.04, 3.92, -3.98, tile=1.6)
    return g

def l_house():
    g = Glb('L-House')
    wall = g.mat('plaster', (0.97, 0.86, 0.68), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 1.0, 1.0), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.95, 0.95, 0.94), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.25
    g.box(conc, -5.5, 0.0, -4.5, 5.5, 0.15, 1.5)
    g.box(conc, -0.5, 0.0, 1.5, 5.5, 0.15, 4.5)
    g.box(conc, -1.0, 0.0, -5.15, 1.0, 0.12, -4.5)
    y0, y1 = (0.15, 3.3)
    g.wall_x(wall, -4.5, -5.5, 5.5, y0, y1, t, [(0, 1.2, y0, 2.35, False), (-3.2, 1.6, W, H, True), (3.2, 1.6, W, H, True)])
    g.wall_z(wall, 5.5, -4.5, 4.5, y0, y1, t, [(-1.0, 1.6, W, H, True), (2.5, 1.2, y0, 2.35, False)])
    g.wall_x(wall, 4.5, -0.5, 5.5, y0, y1, t, [(2.4, 1.6, W, H, True)])
    g.wall_z(wall, -0.5, 1.5, 4.5, y0, y1, t, [(3.0, 1.1, y0, 2.3, False)])
    g.wall_x(wall, 1.5, -5.5, -0.5, y0, y1, t, [(-3.0, 1.6, W, H, True)])
    g.wall_z(wall, -5.5, -4.5, 1.5, y0, y1, t, [(-1.5, 1.6, W, H, True)])
    win_x(g, trim, -4.5, -3.2, 1.6, W, H, t)
    win_x(g, trim, -4.5, 3.2, 1.6, W, H, t)
    win_z(g, trim, 5.5, -1.0, 1.6, W, H, t)
    win_x(g, trim, 4.5, 2.4, 1.6, W, H, t)
    win_x(g, trim, 1.5, -3.0, 1.6, W, H, t)
    win_z(g, trim, -5.5, -1.5, 1.6, W, H, t)
    door_x(g, trim, wood, -4.5, 0.0, 1.2, y0, 2.35, t, leaf=1)
    door_z(g, trim, wood, 5.5, 2.5, 1.2, y0, 2.35, t, leaf=1)
    corner_posts(g, trim, [(-5.5, -4.5), (5.5, -4.5), (5.5, 4.5), (-0.5, 4.5), (-0.5, 1.5), (-5.5, 1.5)], y0, 3.3, s=0.22)
    roof_x(g, roof, trim, -6.0, 6.0, -5.0, 5.0, 3.3, 4.7, tile=2.0)
    g.tri(wall, (5.5, 3.3, -4.5), (5.5, 4.7, 0.0), (5.5, 3.3, 4.5))
    g.tri(wall, (-5.5, 3.3, 1.5), (-5.5, 4.7, 0.0), (-5.5, 3.3, -4.5))
    g.box(wood, -1.05, 2.42, -5.4, 1.05, 2.55, -4.5, tile=1.8)
    for px in (-0.92, 0.92):
        g.box(wood, px - 0.06, y0, -5.32, px + 0.06, 2.42, -5.2, tile=1.8)
    ac_unit(g, metal, -2.2, y0, -5.6)
    chimney(g, conc, trim, -1.4, 2.6, 3.6, 5.1)
    return g

def stilt_house():
    g = Glb('Stilt-House')
    wall = g.mat('wood', (0.94, 0.88, 0.8), 0.85)
    roof = g.mat('roof_terracotta', (1.0, 0.95, 0.9), 0.9)
    wood = g.mat('wood', (1.0, 0.95, 0.88), 0.82)
    trim = g.mat('trim', (0.94, 0.9, 0.84), 0.82)
    t = 0.2
    for px in (-3.2, 0.0, 3.2):
        for pz in (-2.7, 2.7):
            g.box(wood, px - 0.14, 0.0, pz - 0.14, px + 0.14, 1.25, pz + 0.14)
    g.box(wood, -3.5, 1.15, -3.0, 3.5, 1.3, 3.0)
    g.stairs(wood, -1.95, -4.4, -0.85, -3.0, 0.0, 1.3, 5)
    y0, y1 = (1.3, 4.0)
    s, h = (2.3, 3.55)
    g.wall_x(wall, -3.0, -3.5, 3.5, y0, y1, t, [(-1.4, 1.1, y0, 3.55, False), (1.8, 1.5, s, h, True)])
    g.wall_x(wall, 3.0, -3.5, 3.5, y0, y1, t, [(0.0, 1.5, s, h, True)])
    g.wall_z(wall, -3.5, -3.0, 3.0, y0, y1, t, [(0.0, 1.5, s, h, True)])
    g.wall_z(wall, 3.5, -3.0, 3.0, y0, y1, t, [])
    win_x(g, trim, -3.0, 1.8, 1.5, s, h, t)
    win_x(g, trim, 3.0, 0.0, 1.5, s, h, t)
    win_z(g, trim, -3.5, 0.0, 1.5, s, h, t)
    door_x(g, trim, wood, -3.0, -1.4, 1.1, y0, 3.55, t, leaf=1)
    for (x0, x1, z0, z1) in ((-3.45, -1.95, -3.05, -2.95), (-0.85, 3.45, -3.05, -2.95), (-3.45, 3.45, 2.95, 3.05)):
        g.box(wood, x0, 2.15, z0, x1, 2.25, z1, tile=1.6)
    g.box(wood, -3.55, 2.15, -3.0, -3.45, 2.25, 3.0, tile=1.6)
    g.box(wood, 3.45, 2.15, -3.0, 3.55, 2.25, 3.0, tile=1.6)
    for px, pz in ((-3.42, -2.94), (3.42, -2.94), (-3.42, 2.94), (3.42, 2.94), (-1.95, -2.94), (-0.85, -2.94), (0.0, 2.94), (-3.42, 0.0), (3.42, 0.0)):
        g.box(wood, px - 0.045, 1.3, pz - 0.045, px + 0.045, 2.15, pz + 0.045, tile=1.6)
    roof_z(g, roof, trim, -3.45, 3.45, -3.95, 3.95, 4.0, 5.1, tile=2.0)
    g.tri(wall, (-3.5, 4.0, 3.0), (0.0, 5.1, 3.0), (3.5, 4.0, 3.0))
    g.tri(wall, (3.5, 4.0, -3.0), (0.0, 5.1, -3.0), (-3.5, 4.0, -3.0))
    return g

def courtyard_villa():
    g = Glb('Courtyard-Villa')
    wall = g.mat('plaster', (0.98, 0.96, 0.9), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 1.0, 1.0), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.95, 0.95, 0.94), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.3
    g.box(conc, -7.0, 0.0, -5.0, 7.0, 0.15, 5.0)
    g.box(conc, -1.0, 0.0, -5.75, 1.0, 0.12, -5.0)
    g.wall_x(wall, -5.0, -7.0, 7.0, 0.15, 3.4, t, [(0, 1.6, 0.15, 2.6, False), (-4.5, 2.0, W, 2.3, True), (4.5, 2.0, W, 2.3, True)])
    g.wall_x(wall, 5.0, -7.0, 7.0, 0.15, 3.4, t, [(-3.5, 2.0, W, 2.3, True), (0, 2.0, W, 2.3, True), (3.5, 2.0, W, 2.3, True)])
    g.wall_z(wall, -7.0, -5.0, 5.0, 0.15, 3.4, t, [(0, 2.0, W, 2.3, True)])
    g.wall_z(wall, 7.0, -5.0, 5.0, 0.15, 3.4, t, [(0, 2.0, W, 2.3, True)])
    for xc in (-4.5, 4.5):
        win_x(g, trim, -5.0, xc, 2.0, W, 2.3, t)
    for xc in (-3.5, 0.0, 3.5):
        win_x(g, trim, 5.0, xc, 2.0, W, 2.3, t)
    win_z(g, trim, -7.0, 0.0, 2.0, W, 2.3, t)
    win_z(g, trim, 7.0, 0.0, 2.0, W, 2.3, t)
    door_x(g, trim, wood, -5.0, 0.0, 1.6, 0.15, 2.6, t, leaf=1)
    g.box(wood, -7.0, 3.3, -5.0, 7.0, 3.45, -1.6)
    g.box(wood, -7.0, 3.3, 3.5, 7.0, 3.45, 5.0)
    g.box(wood, -7.0, 3.3, -1.6, 5.7, 3.45, 3.5)
    g.stairs(wood, 5.8, 3.5, 6.8, -1.6, 0.15, 3.3, 11)
    s2, h2 = (4.45, 5.75)
    g.wall_x(wall, -5.0, -7.0, 7.0, 3.45, 6.8, t, [(-4.5, 2.0, s2, h2, True), (4.5, 2.0, s2, h2, True)])
    g.wall_x(wall, 5.0, -7.0, 7.0, 3.45, 6.8, t, [(-3.5, 2.0, s2, h2, True), (0, 2.0, s2, h2, True), (3.5, 2.0, s2, h2, True)])
    g.wall_z(wall, -7.0, -5.0, 5.0, 3.45, 6.8, t, [(0, 2.0, s2, h2, True)])
    g.wall_z(wall, 7.0, -5.0, 5.0, 3.45, 6.8, t, [(0, 2.0, s2, h2, True)])
    for xc in (-4.5, 4.5):
        win_x(g, trim, -5.0, xc, 2.0, s2, h2, t)
    for xc in (-3.5, 0.0, 3.5):
        win_x(g, trim, 5.0, xc, 2.0, s2, h2, t)
    win_z(g, trim, -7.0, 0.0, 2.0, s2, h2, t)
    win_z(g, trim, 7.0, 0.0, 2.0, s2, h2, t)
    corner_posts(g, trim, [(-7.0, -5.0), (7.0, -5.0), (-7.0, 5.0), (7.0, 5.0)], 0.15, 6.8, s=0.3)
    roof_x(g, roof, trim, -7.8, 7.8, -5.6, 5.6, 6.8, 8.2, tile=2.0)
    g.tri(wall, (7.0, 6.8, -5.0), (7.0, 8.2, 0.0), (7.0, 6.8, 5.0))
    g.tri(wall, (-7.0, 6.8, 5.0), (-7.0, 8.2, 0.0), (-7.0, 6.8, -5.0))
    g.box(conc, -3.0, 3.25, -6.4, 3.0, 3.37, -5.0)
    for px in (-2.8, 2.8):
        g.box(trim, px - 0.1, 0.15, -6.32, px + 0.1, 3.25, -6.12, tile=2.0)
    ac_unit(g, metal, 3.4, 0.15, -5.85)
    ac_unit(g, metal, -4.3, 0.15, -5.85)
    chimney(g, conc, trim, 5.4, 2.6, 6.4, 8.7)
    return g

def factory_hall():
    g = Glb('Factory-Hall')
    wall = g.mat('concrete', (0.72, 0.74, 0.75), 0.9)
    roof = g.mat('metal', (0.55, 0.58, 0.6), 0.6)
    conc = g.mat('concrete', (0.62, 0.63, 0.64), 0.92)
    trim = g.mat('trim', (0.82, 0.84, 0.85), 0.85)
    t = 0.35
    g.box(conc, -13.0, 0.0, -8.0, 13.0, 0.15, 8.0)
    y0, y1 = (0.15, 7.0)
    g.wall_x(wall, -8.0, -13.0, 13.0, y0, y1, t, [(-6.5, 5.0, y0, 4.6, False), (6.5, 5.0, y0, 4.6, False), (0, 1.8, W, 2.3, True)])
    g.wall_x(wall, 8.0, -13.0, 13.0, y0, y1, t, [(0, 1.8, W, 2.3, True)])
    g.wall_z(wall, -13.0, -8.0, 8.0, y0, y1, t, [(-4.0, 1.8, W, 2.3, True)])
    g.wall_z(wall, 13.0, -8.0, 8.0, y0, y1, t, [(4.0, 1.8, W, 2.3, True), (0.0, 4.5, y0, 4.2, False)])
    win_x(g, trim, -8.0, 0.0, 1.8, W, 2.3, t)
    win_x(g, trim, 8.0, 0.0, 1.8, W, 2.3, t)
    win_z(g, trim, -13.0, -4.0, 1.8, W, 2.3, t)
    win_z(g, trim, 13.0, 4.0, 1.8, W, 2.3, t)
    door_x(g, trim, None, -8.0, -6.5, 5.0, y0, 4.6, t, leaf=0, fw=0.28)
    door_x(g, trim, None, -8.0, 6.5, 5.0, y0, 4.6, t, leaf=0, fw=0.28)
    door_z(g, trim, None, 13.0, 0.0, 4.5, y0, 4.2, t, leaf=0, fw=0.28)
    corner_posts(g, trim, [(-13.0, -8.0), (13.0, -8.0), (-13.0, 8.0), (13.0, 8.0)], y0, 7.0, s=0.4)
    g.box(roof, -13.6, 7.0, -8.6, 13.6, 7.3, 8.6)
    for sx in (-7.0, 0.0, 7.0):
        g.box(roof, sx - 1.6, 7.3, -2.0, sx + 1.6, 7.65, 2.0)
    for px in (-6.0, 6.0):
        for pz in (-4.0, 4.0):
            g.box(conc, px - 0.25, 0.15, pz - 0.25, px + 0.25, 7.0, pz + 0.25)
    g.box(wall, -13.6, 7.3, -8.6, 13.6, 7.95, -8.3, tile=2.5)
    g.box(wall, -13.6, 7.3, 8.3, 13.6, 7.95, 8.6, tile=2.5)
    g.box(wall, -13.6, 7.3, -8.3, -13.3, 7.95, 8.3, tile=2.5)
    g.box(wall, 13.3, 7.3, -8.3, 13.6, 7.95, 8.3, tile=2.5)
    for sx in (-7.0, 0.0, 7.0):
        g.box(roof, sx - 0.7, 7.65, -0.7, sx + 0.7, 8.05, 0.7, tile=1.8)
        g.box(roof, sx - 0.85, 8.05, -0.85, sx + 0.85, 8.18, 0.85, tile=1.8)
    g.box(conc, -4.0, 0.0, 8.0, 4.0, 0.9, 9.5)
    g.stairs(conc, -1.2, 11.0, 1.2, 9.5, 0.0, 0.9, 3)
    brick = g.mat('roof_terracotta', (0.8, 0.5, 0.42), 0.9)
    for cx, cz in ((-10.4, 6.3), (10.4, 6.3)):
        g.cylinder(brick, cx, cz, 0.0, 15.2, 0.85, sides=8, tile=2.2)
        g.cylinder(trim, cx, cz, 15.2, 15.75, 1.02, sides=8, tile=2.0)
        g.cylinder(trim, cx, cz, 4.3, 4.75, 0.94, sides=8, tile=2.0)
    return g

def warehouse():
    g = Glb('Warehouse')
    wall = g.mat('concrete', (0.86, 0.86, 0.84), 0.9)
    roof = g.mat('metal', (0.6, 0.66, 0.7), 0.6)
    conc = g.mat('concrete', (0.66, 0.67, 0.68), 0.92)
    trim = g.mat('trim', (0.9, 0.91, 0.9), 0.82)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    t = 0.3
    g.box(conc, -9.0, 0.0, -6.0, 9.0, 0.15, 6.0)
    y0, y1 = (0.15, 5.6)
    g.wall_x(wall, -6.0, -9.0, 9.0, y0, y1, t, [(-3.5, 4.5, y0, 4.2, False), (3.5, 4.5, y0, 4.2, False)])
    g.wall_x(wall, 6.0, -9.0, 9.0, y0, y1, t, [(0, 1.2, y0, 2.35, False), (-4.0, 1.8, W, H, True), (4.0, 1.8, W, H, True)])
    g.wall_z(wall, -9.0, -6.0, 6.0, y0, y1, t, [(0, 1.8, W, H, True)])
    g.wall_z(wall, 9.0, -6.0, 6.0, y0, y1, t, [(0, 1.8, W, H, True)])
    win_x(g, trim, 6.0, -4.0, 1.8, W, H, t)
    win_x(g, trim, 6.0, 4.0, 1.8, W, H, t)
    win_z(g, trim, -9.0, 0.0, 1.8, W, H, t)
    win_z(g, trim, 9.0, 0.0, 1.8, W, H, t)
    door_x(g, trim, None, -6.0, -3.5, 4.5, y0, 4.2, t, leaf=0, fw=0.26)
    door_x(g, trim, None, -6.0, 3.5, 4.5, y0, 4.2, t, leaf=0, fw=0.26)
    door_x(g, trim, wood, 6.0, 0.0, 1.2, y0, 2.35, t, leaf=1)
    corner_posts(g, trim, [(-9.0, -6.0), (9.0, -6.0), (-9.0, 6.0), (9.0, 6.0)], y0, 5.6, s=0.32)
    g.box(roof, -9.5, 5.6, -6.5, 9.5, 5.9, 6.5)
    g.box(wall, -9.5, 5.9, -6.5, 9.5, 6.45, -6.2, tile=2.5)
    g.box(wall, -9.5, 5.9, 6.2, 9.5, 6.45, 6.5, tile=2.5)
    g.box(wall, -9.5, 5.9, -6.2, -9.2, 6.45, 6.2, tile=2.5)
    g.box(wall, 9.2, 5.9, -6.2, 9.5, 6.45, 6.2, tile=2.5)
    for pz in (-4.2, -2.1, 2.1, 4.2):
        g.box(trim, -9.14, y0, pz - 0.14, -9.0, 5.6, pz + 0.14, tile=2.5)
        g.box(trim, 9.0, y0, pz - 0.14, 9.14, 5.6, pz + 0.14, tile=2.5)
    g.box(roof, -5.5, 4.55, -6.95, 5.5, 4.7, -6.0, tile=2.0)
    for px in (-5.3, 5.3):
        g.box(trim, px - 0.08, y0, -6.86, px + 0.08, 4.55, -6.7, tile=2.0)
    for sx in (-3.0, 3.0):
        g.box(roof, sx - 0.6, 5.9, -1.2, sx + 0.6, 6.35, 1.2, tile=1.8)
    return g

def shed():
    g = Glb('Shed')
    wall = g.mat('plaster', (0.96, 0.87, 0.72), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 0.95, 0.9), 0.85)
    trim = g.mat('trim', (0.96, 0.95, 0.92), 0.8)
    wood = g.mat('wood', (1.0, 0.95, 0.88), 0.82)
    conc = g.mat('concrete', (0.92, 0.92, 0.9), 0.92)
    t = 0.2
    g.box(conc, -3.0, 0.0, -2.5, 3.0, 0.15, 2.5)
    y0, y1 = (0.15, 2.9)
    g.wall_x(wall, -2.5, -3.0, 3.0, y0, y1, t, [(-1.4, 1.2, y0, 2.3, False), (1.4, 1.5, W, H, True)])
    g.wall_x(wall, 2.5, -3.0, 3.0, y0, y1, t, [])
    g.wall_z(wall, -3.0, -2.5, 2.5, y0, y1, t, [])
    g.wall_z(wall, 3.0, -2.5, 2.5, y0, y1, t, [])
    win_x(g, trim, -2.5, 1.4, 1.5, W, H, t)
    door_x(g, trim, wood, -2.5, -1.4, 1.2, y0, 2.3, t, leaf=1)
    corner_posts(g, trim, [(-3.0, -2.5), (3.0, -2.5), (-3.0, 2.5), (3.0, 2.5)], y0, 2.9, s=0.2)
    roof_x(g, roof, trim, -3.4, 3.4, -2.9, 2.9, 2.9, 4.0, tile=2.0)
    g.tri(wall, (3.0, 2.9, -2.5), (3.0, 4.0, 0.0), (3.0, 2.9, 2.5))
    g.tri(wall, (-3.0, 2.9, 2.5), (-3.0, 4.0, 0.0), (-3.0, 2.9, -2.5))
    g.box(conc, 1.9, 3.5, 0.8, 2.5, 4.45, 1.4)
    return g

def tower():
    g = Glb('Tower')
    wall = g.mat('concrete', (0.8, 0.78, 0.72), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 0.96, 0.9), 0.85)
    wood = g.mat('wood', (1.0, 0.95, 0.86), 0.82)
    metal = g.mat('metal', (0.62, 0.66, 0.68), 0.55)
    trim = g.mat('trim', (0.93, 0.92, 0.88), 0.82)
    t = 0.3
    g.box(wall, -2.5, 0.0, -2.5, 2.5, 0.15, 2.5)
    g.wall_x(wall, -2.5, -2.5, 2.5, 0.15, 10.65, t, [(0, 1.2, 0.15, 2.35, False)])
    g.wall_x(wall, 2.5, -2.5, 2.5, 0.15, 10.65, t, [])
    floors = [(0.15, 3.5, 1.0, 2.25), (3.65, 7.0, 4.5, 5.75), (7.15, 10.65, 8.0, 9.25)]
    for fy, top, sill, head in floors:
        ops = [(0, 1.5, sill, head, True)]
        g.wall_z(wall, -2.5, -2.5, 2.5, fy, top, t, ops)
        g.wall_z(wall, 2.5, -2.5, 2.5, fy, top, t, ops)
        win_z(g, trim, -2.5, 0.0, 1.5, sill, head, t)
        win_z(g, trim, 2.5, 0.0, 1.5, sill, head, t)
    door_x(g, trim, wood, -2.5, 0.0, 1.2, 0.15, 2.35, t, leaf=1)
    corner_posts(g, trim, [(-2.5, -2.5), (2.5, -2.5), (-2.5, 2.5), (2.5, 2.5)], 0.15, 10.65, s=0.28)
    for sy in (3.5, 7.0):
        g.box(trim, -2.64, sy - 0.09, -2.64, 2.64, sy + 0.09, -2.45, tile=2.0)
        g.box(trim, -2.64, sy - 0.09, 2.45, 2.64, sy + 0.09, 2.64, tile=2.0)
        g.box(trim, -2.64, sy - 0.09, -2.45, -2.45, sy + 0.09, 2.45, tile=2.0)
        g.box(trim, 2.45, sy - 0.09, -2.45, 2.64, sy + 0.09, 2.45, tile=2.0)
    for sy in (3.5, 7.0):
        g.box(wood, -2.5, sy, -2.5, 1.3, sy + 0.15, 2.5)
        g.box(wood, -2.5, sy, 2.2, 2.5, sy + 0.15, 2.5)
        g.box(wood, 1.3, sy, -2.5, 2.4, sy + 0.15, -2.0)
        g.box(wood, 1.3, sy, 2.2, 2.4, sy + 0.15, 2.5)
        g.box(wood, 2.4, sy, -2.5, 2.5, sy + 0.15, 2.5)
    g.stairs(wood, 1.4, 2.0, 2.3, -1.9, 0.15, 3.5, 11)
    g.stairs(wood, 1.4, 2.0, 2.3, -1.9, 3.65, 7.0, 11)
    g.box(wall, -2.9, 10.65, -2.9, 2.9, 10.95, 2.9)
    for x0, x1, z0, z1 in ((-2.9, 2.9, -2.9, -2.65), (-2.9, 2.9, 2.65, 2.9), (-2.9, -2.65, -2.9, 2.9), (2.65, 2.9, -2.9, 2.9)):
        g.box(wall, x0, 10.95, z0, x1, 11.5, z1)
    g.box(metal, -0.8, 10.95, -0.8, 0.8, 12.4, 0.8)
    g.box(roof, -1.2, 12.4, -1.2, 1.2, 12.65, 1.2)
    ac_unit(g, metal, 1.15, 10.95, -2.3, w=0.95, h=0.55, d=0.55)
    g.box(metal, -1.9, 10.95, 1.84, -1.84, 13.4, 1.9, tile=1.2)
    g.box(metal, -2.2, 12.6, 1.84, -1.5, 12.68, 1.9, tile=1.2)
    return g

def tank():
    g = Glb('Tank')
    metal = g.mat('metal', (0.68, 0.72, 0.75), 0.5)
    conc = g.mat('concrete', (0.7, 0.7, 0.7), 0.92)
    g.box(conc, -2.0, 0.0, -2.0, 2.0, 0.3, 2.0)
    g.cylinder(metal, 0.0, 0.0, 0.3, 4.6, 1.8, 10)
    g.box(metal, -1.8, 4.6, -0.15, 1.8, 4.85, 0.15)
    g.cylinder(metal, 0.0, 0.0, 1.5, 1.62, 1.84, 10)
    g.cylinder(metal, 0.0, 0.0, 3.4, 3.52, 1.84, 10)
    for rz in (-0.28, 0.28):
        g.box(metal, 1.86, 0.3, rz - 0.04, 1.94, 5.4, rz + 0.04, tile=1.2)
    for ry in (0.7, 1.5, 2.3, 3.1, 3.9, 4.7):
        g.box(metal, 1.86, ry - 0.03, -0.28, 1.94, ry + 0.03, 0.28, tile=1.2)
    g.box(metal, -0.35, 4.85, -0.35, 0.35, 5.05, 0.35, tile=1.5)
    return g

def container():
    g = Glb('Container')
    metal = g.mat('metal', (0.85, 0.32, 0.2), 0.65)
    t = 2.0
    g.box(metal, -3.0, 0.05, -1.3, 3.0, 2.6, 1.3, tile=t)
    g.box(metal, -3.05, 2.55, -1.35, 3.05, 2.7, 1.35, tile=t)
    for px in (-2.95, 2.95):
        for pz in (-1.26, 1.26):
            g.box(metal, px - 0.09, 0.05, pz - 0.09, px + 0.09, 2.66, pz + 0.09, tile=1.4)
    for pz in (-1.22, 1.22):
        g.box(metal, -3.02, 0.05, pz - 0.06, 3.02, 0.17, pz + 0.06, tile=t)
    for pz in (-0.55, 0.55):
        g.box(metal, -3.1, 0.25, pz - 0.035, -3.02, 2.45, pz + 0.035, tile=1.4)
    return g

def low_wall():
    g = Glb('Low-Wall')
    conc = g.mat('concrete', (0.76, 0.74, 0.7), 0.92)
    g.box(conc, -2.0, 0.0, -0.16, 2.0, 0.9, 0.16, tile=2.2)
    g.box(conc, -2.04, 0.9, -0.2, 2.04, 0.99, 0.2, tile=2.2)
    g.box(conc, -2.08, 0.0, -0.22, -1.9, 1.05, 0.22, tile=2.0)
    g.box(conc, 1.9, 0.0, -0.22, 2.08, 1.05, 0.22, tile=2.0)
    return g

# ---------- detail props (scattered, instanced by the world code) ----------

def _crate(name, body, trimcol):
    g = Glb(name)
    wood = g.mat('wood', body, 0.85)
    metal = g.mat('metal', trimcol, 0.6)
    g.box(wood, -0.42, 0.0, -0.42, 0.42, 0.84, 0.42, tile=1.2)
    g.box(wood, -0.46, 0.84, -0.46, 0.46, 0.9, 0.46, tile=1.2)
    for y in (0.2, 0.62):
        g.box(metal, -0.455, y, -0.455, 0.455, y + 0.07, 0.455, tile=1.2)
    return g


def crate():
    return _crate('crate', (0.95, 0.88, 0.76), (0.5, 0.52, 0.55))


def crate_b():
    return _crate('crate_b', (0.3, 0.5, 0.82), (0.72, 0.74, 0.78))


def crate_c():
    return _crate('crate_c', (0.82, 0.42, 0.26), (0.7, 0.72, 0.74))

def barrel():
    g = Glb('barrel')
    wood = g.mat('wood', (0.86, 0.76, 0.62), 0.85)
    metal = g.mat('metal', (0.5, 0.52, 0.55), 0.6)
    g.cylinder(wood, 0.0, 0.0, 0.0, 0.95, 0.36, sides=8, tile=1.2)
    for y in (0.16, 0.66):
        g.cylinder(metal, 0.0, 0.0, y, y + 0.07, 0.375, sides=8, tile=1.2)
    return g

def lamp():
    g = Glb('lamp')
    metal = g.mat('metal', (0.42, 0.46, 0.5), 0.55)
    conc = g.mat('concrete', (0.72, 0.72, 0.7), 0.9)
    g.box(conc, -0.16, 0.0, -0.16, 0.16, 0.35, 0.16, tile=1.0)
    g.box(metal, -0.05, 0.35, -0.05, 0.05, 4.25, 0.05, tile=1.5)
    g.box(metal, 0.0, 4.16, -0.045, 0.72, 4.24, 0.045, tile=1.5)
    g.box(metal, 0.52, 4.02, -0.14, 0.9, 4.16, 0.14, tile=1.2)
    return g

def bench():
    g = Glb('bench')
    wood = g.mat('wood', (0.9, 0.82, 0.68), 0.85)
    metal = g.mat('metal', (0.45, 0.47, 0.5), 0.6)
    g.box(wood, -0.9, 0.42, -0.24, 0.9, 0.5, 0.24, tile=1.2)
    g.box(wood, -0.9, 0.72, -0.3, 0.9, 1.0, -0.22, tile=1.2)
    g.box(metal, -0.82, 0.0, -0.22, -0.72, 0.72, 0.22, tile=1.2)
    g.box(metal, 0.72, 0.0, -0.22, 0.82, 0.72, 0.22, tile=1.2)
    return g

def fence():
    g = Glb('fence')
    wood = g.mat('wood', (0.88, 0.8, 0.66), 0.85)
    for px in (-1.1, 1.1):
        g.box(wood, px - 0.07, 0.0, -0.07, px + 0.07, 1.15, 0.07, tile=1.2)
    for y in (0.42, 0.82):
        g.box(wood, -1.18, y, -0.05, 1.18, y + 0.13, 0.05, tile=1.2)
    return g

def _stall(name, roof_name):
    g = Glb(name)
    wood = g.mat('wood', (0.96, 0.88, 0.74), 0.85)
    roof = g.mat(roof_name, (1.0, 1.0, 1.0), 0.88)
    for px in (-1.3, 1.3):
        for pz in (-0.9, 0.9):
            g.box(wood, px - 0.07, 0.0, pz - 0.07, px + 0.07, 2.35, pz + 0.07, tile=1.4)
    g.box(wood, -1.35, 0.85, -0.95, 1.35, 0.98, 0.95, tile=1.4)
    g.box(wood, -1.35, 0.0, 0.82, 1.35, 0.85, 0.95, tile=1.4)
    g.box(wood, -1.35, 1.45, -0.95, 1.35, 1.57, -0.6, tile=1.4)
    g.gable_x(roof, -1.5, 1.5, -1.15, 1.15, 2.35, 2.82, tile=1.6)
    g.box(roof, -1.54, 2.72, -0.16, 1.54, 2.9, 0.16, tile=1.6)
    g.box(wood, -0.9, 0.98, -0.1, -0.15, 1.38, 0.65, tile=1.2)
    g.box(wood, 0.2, 0.98, -0.05, 0.95, 1.32, 0.65, tile=1.2)
    return g

def stall():
    return _stall('stall', 'roof_terracotta')

def stall_b():
    return _stall('stall_b', 'roof_blue')


def townhouse():
    g = Glb('Townhouse')
    wall = g.mat('plaster', (1.0, 0.93, 0.82), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 1.0, 1.0), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.95, 0.95, 0.94), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.24
    g.box(conc, -5.5, 0.0, -4.2, 5.5, 0.15, 4.2)
    g.box(conc, -1.2, 0.0, -4.9, 1.2, 0.12, -4.2)
    y0, y1 = (0.15, 3.25)
    g.wall_x(wall, -4.2, -5.5, 5.5, y0, y1, t, [(-3.4, 1.8, W, H, True), (-0.2, 1.2, y0, 2.35, False), (2.6, 1.8, W, H, True)])
    g.wall_x(wall, 4.2, -5.5, 5.5, y0, y1, t, [(-2.6, 1.6, W, H, True), (2.6, 1.6, W, H, True)])
    g.wall_z(wall, -5.5, -4.2, 4.2, y0, y1, t, [(0, 1.6, W, H, True)])
    g.wall_z(wall, 5.5, -4.2, 4.2, y0, y1, t, [(0, 1.6, W, H, True)])
    win_x(g, trim, -4.2, -3.4, 1.8, W, H, t)
    win_x(g, trim, -4.2, 2.6, 1.8, W, H, t)
    door_x(g, trim, wood, -4.2, -0.2, 1.2, y0, 2.35, t, leaf=1)
    for xc in (-2.6, 2.6):
        win_x(g, trim, 4.2, xc, 1.6, W, H, t, mull=False, transom=False)
    win_z(g, trim, -5.5, 0.0, 1.6, W, H, t, mull=False, transom=False)
    win_z(g, trim, 5.5, 0.0, 1.6, W, H, t, mull=False, transom=False)
    g.box(trim, -5.66, 3.25, -4.34, 5.66, 3.42, 4.34, tile=2.2)
    u0, u1 = (3.42, 6.5)
    s2, h2 = (4.25, 5.5)
    g.wall_x(wall, -4.2, -5.5, 5.5, u0, u1, t, [(-3.4, 1.8, s2, h2, True), (-0.2, 1.8, s2, h2, True), (2.6, 1.8, s2, h2, True)])
    g.wall_x(wall, 4.2, -5.5, 5.5, u0, u1, t, [(-2.6, 1.6, s2, h2, True), (2.6, 1.6, s2, h2, True)])
    g.wall_z(wall, -5.5, -4.2, 4.2, u0, u1, t, [(0, 1.6, s2, h2, True)])
    g.wall_z(wall, 5.5, -4.2, 4.2, u0, u1, t, [(0, 1.6, s2, h2, True)])
    for xc in (-3.4, -0.2, 2.6):
        win_x(g, trim, -4.2, xc, 1.8, s2, h2, t, mull=False, transom=False)
    for xc in (-2.6, 2.6):
        win_x(g, trim, 4.2, xc, 1.6, s2, h2, t, mull=False, transom=False)
    win_z(g, trim, -5.5, 0.0, 1.6, s2, h2, t, mull=False, transom=False)
    win_z(g, trim, 5.5, 0.0, 1.6, s2, h2, t, mull=False, transom=False)
    g.box(conc, -1.6, 3.42, -5.4, 1.6, 3.54, -4.2, tile=2.0)
    g.box(wood, -1.66, 4.16, -5.42, 1.66, 4.28, -5.3, tile=1.6)
    for px in (-1.6, -0.8, 0.0, 0.8, 1.6):
        g.box(wood, px - 0.045, 3.56, -5.38, px + 0.045, 4.16, -5.3, tile=1.6)
    corner_posts(g, trim, [(-5.5, -4.2), (5.5, -4.2), (-5.5, 4.2), (5.5, 4.2)], y0, u1, s=0.22)
    hip_roof(g, roof, trim, -5.95, 5.95, -4.65, 4.65, u1, 7.75, tile=2.0)
    chimney(g, conc, trim, 3.0, 1.0, 5.9, 8.0)
    ac_unit(g, metal, -5.0, 4.5, -4.62, w=0.6, h=0.45, d=0.25)
    return g


def corner_shop():
    g = Glb('Corner-Shop')
    wall = g.mat('plaster', (0.99, 0.9, 0.76), 0.9)
    roof = g.mat('concrete', (0.72, 0.72, 0.7), 0.92)
    tarp = g.mat('roof_blue', (1.0, 1.0, 1.0), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.95, 0.95, 0.94), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.26
    g.box(conc, -6.8, 0.0, -4.9, 6.8, 0.15, 4.9)
    g.box(conc, -0.4, 0.0, -5.35, 1.5, 0.12, -4.9)
    y0, y1 = (0.15, 4.6)
    g.wall_x(wall, -4.6, -6.5, 6.5, y0, y1, t, [(-2.3, 3.0, W, H, True), (0.7, 1.5, y0, 2.4, False), (3.6, 1.8, W, H, True)])
    g.wall_x(wall, 4.6, -6.5, 6.5, y0, y1, t, [(-2.0, 1.8, W, H, True), (3.2, 1.2, y0, 2.35, False)])
    g.wall_z(wall, -6.5, -4.6, 4.6, y0, y1, t, [(0, 1.8, W, H, True)])
    g.wall_z(wall, 6.5, -4.6, 4.6, y0, y1, t, [(0, 1.8, W, H, True)])
    win_x(g, trim, -4.6, -2.3, 3.0, W, H, t)
    for mx in (-3.35, -1.25):
        g.box(trim, mx - 0.04, W, -4.6 - t / 2 - 0.02, mx + 0.04, H - 0.10, -4.6 + t / 2 + 0.02, tile=2.0)
    door_x(g, trim, wood, -4.6, 0.7, 1.5, y0, 2.4, t, leaf=1, fw=0.12)
    win_x(g, trim, -4.6, 3.6, 1.8, W, H, t)
    win_x(g, trim, 4.6, -2.0, 1.8, W, H, t)
    door_x(g, trim, wood, 4.6, 3.2, 1.2, y0, 2.35, t, leaf=1)
    win_z(g, trim, -6.5, 0.0, 1.8, W, H, t)
    win_z(g, trim, 6.5, 0.0, 1.8, W, H, t)
    awning_x(g, tarp, -4.6, -0.9, 5.7, 3.55, depth=1.45, drop=0.36, face=-1)
    g.box(trim, -4.5, 3.7, -5.02, 1.5, 4.15, -4.86, tile=1.6)
    for sx in (-4.4, 1.4):
        g.box(metal, sx - 0.05, 3.62, -5.0, sx + 0.05, 3.78, -4.8, tile=1.5)
    corner_posts(g, trim, [(-6.5, -4.6), (6.5, -4.6), (-6.5, 4.6), (6.5, 4.6)], y0, y1, s=0.26)
    flat_roof(g, roof, trim, -6.5, 6.5, -4.6, 4.6, y1, parapet=0.62, thick=0.28)
    ac_unit(g, metal, 2.6, y1 + 0.2, -1.2, w=1.0, h=0.6, d=0.55)
    g.box(conc, -5.0, y1 + 0.2, 1.4, -3.6, y1 + 1.05, 2.8, tile=2.0)
    return g


def apartment_block():
    g = Glb('Apartment-Block')
    wall = g.mat('plaster', (0.94, 0.9, 0.8), 0.9)
    roof = g.mat('concrete', (0.72, 0.72, 0.7), 0.92)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.88, 0.87, 0.84), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.3
    g.box(conc, -13.8, 0.0, -5.8, 13.8, 0.15, 5.8)
    floors = [(0.15, 3.2, 1.0, 2.25), (3.35, 6.4, 4.2, 5.45), (6.55, 9.6, 7.4, 8.65)]
    xs_front = [-11.2, -5.6, 0.0, 5.6, 11.2]
    xs_back = [-9.6, -3.2, 3.2, 9.6]
    for fi, (yb, yt, sill, head) in enumerate(floors):
        ops = []
        for xc in xs_front:
            if fi == 0 and xc == 0.0:
                ops.append((0.0, 1.8, yb, 2.5, False))
            else:
                ops.append((xc, 1.8, sill, head if fi == 0 else head, True))
        g.wall_x(wall, -5.4, -13.5, 13.5, yb, yt, t, ops)
        bops = []
        for xc in xs_back:
            if fi == 0 and xc == 3.2:
                bops.append((3.2, 1.2, yb, 2.35, False))
            else:
                bops.append((xc, 1.8, sill, head, True))
        g.wall_x(wall, 5.4, -13.5, 13.5, yb, yt, t, bops)
        g.wall_z(wall, -13.5, -5.4, 5.4, yb, yt, t, [(-2.4, 1.5, sill, head, True), (2.4, 1.5, sill, head, True)])
        g.wall_z(wall, 13.5, -5.4, 5.4, yb, yt, t, [(-2.4, 1.5, sill, head, True), (2.4, 1.5, sill, head, True)])
        for xc in xs_front:
            if fi == 0 and xc == 0.0:
                door_x(g, trim, wood, -5.4, 0.0, 1.8, yb, 2.5, t, leaf=1, fw=0.13)
            else:
                win_x(g, trim, -5.4, xc, 1.8, sill, head, t, mull=False, transom=False)
        for xc in xs_back:
            if fi == 0 and xc == 3.2:
                door_x(g, trim, wood, 5.4, 3.2, 1.2, yb, 2.35, t, leaf=1)
            else:
                win_x(g, trim, 5.4, xc, 1.8, sill, head, t, mull=False, transom=False)
        for zc in (-2.4, 2.4):
            win_z(g, trim, -13.5, zc, 1.5, sill, head, t, mull=False, transom=False)
            win_z(g, trim, 13.5, zc, 1.5, sill, head, t, mull=False, transom=False)
        if fi < 2:
            g.box(trim, -13.68, yt, -5.58, 13.68, yt + 0.15, 5.58, tile=2.4)
    corner_posts(g, trim, [(-13.5, -5.4), (13.5, -5.4), (-13.5, 5.4), (13.5, 5.4)], 0.15, 9.6, s=0.32)
    for px in (-4.5, 4.5):
        g.box(trim, px - 0.18, 0.15, -5.74, px + 0.18, 9.6, -5.58, tile=2.2)
    flat_roof(g, roof, trim, -13.5, 13.5, -5.4, 5.4, 9.6, parapet=0.68, thick=0.32)
    g.box(conc, -5.0, 9.8, -3.0, -1.2, 11.5, 0.8, tile=2.2)
    g.box(metal, -4.6, 11.5, -2.6, -1.6, 11.72, 0.4, tile=2.0)
    ac_unit(g, metal, 4.2, 9.8, -2.4, w=1.1, h=0.65, d=0.6)
    for px in (-3.0, 3.0):
        g.box(conc, px - 0.25, 0.15, -5.9, px + 0.25, 3.2, -5.4, tile=2.2)
    return g


def square_hut():
    g = Glb('Square-Hut')
    wall = g.mat('plaster', (0.96, 0.88, 0.74), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 0.96, 0.9), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.96, 0.95, 0.92), 0.8)
    conc = g.mat('concrete', (0.92, 0.92, 0.9), 0.92)
    t = 0.2
    g.box(conc, -2.5, 0.0, -2.5, 2.5, 0.15, 2.5)
    y0, y1 = (0.15, 2.75)
    g.wall_x(wall, -2.4, -2.4, 2.4, y0, y1, t, [(-0.85, 1.1, y0, 2.3, False), (0.95, 1.4, W, H, True)])
    g.wall_x(wall, 2.4, -2.4, 2.4, y0, y1, t, [(0.0, 1.3, W, H, True)])
    g.wall_z(wall, -2.4, -2.4, 2.4, y0, y1, t, [])
    g.wall_z(wall, 2.4, -2.4, 2.4, y0, y1, t, [])
    door_x(g, trim, wood, -2.4, -0.85, 1.1, y0, 2.3, t, leaf=1)
    win_x(g, trim, -2.4, 0.95, 1.4, W, H, t, mull=False, transom=False)
    win_x(g, trim, 2.4, 0.0, 1.3, W, H, t, mull=False, transom=False)
    corner_posts(g, trim, [(-2.4, -2.4), (2.4, -2.4), (-2.4, 2.4), (2.4, 2.4)], y0, y1, s=0.18)
    hip_roof(g, roof, trim, -2.85, 2.85, -2.85, 2.85, y1, 3.95, tile=2.0)
    return g


def two_tone_villa():
    g = Glb('Two-Tone-Villa')
    lower = g.mat('concrete', (0.93, 0.87, 0.78), 0.92)
    upper = g.mat('plaster', (1.0, 0.97, 0.9), 0.9)
    roof = g.mat('roof_terracotta', (1.0, 1.0, 1.0), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.97, 0.97, 0.95), 0.8)
    conc = g.mat('concrete', (0.95, 0.95, 0.94), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.26
    g.box(conc, -8.2, 0.0, -5.6, 8.2, 0.15, 5.6)
    g.box(conc, -1.3, 0.0, -6.35, 1.3, 0.12, -5.6)
    y0, y1 = (0.15, 3.4)
    g.wall_x(lower, -5.6, -8.2, 8.2, y0, y1, t, [(-4.5, 1.8, W, H, True), (0.0, 1.6, y0, 2.5, False), (4.5, 1.8, W, H, True)])
    g.wall_x(lower, 5.6, -8.2, 8.2, y0, y1, t, [(-4.0, 1.8, W, H, True), (4.0, 1.8, W, H, True)])
    g.wall_z(lower, -8.2, -5.6, 5.6, y0, y1, t, [(0, 1.8, W, H, True)])
    g.wall_z(lower, 8.2, -5.6, 5.6, y0, y1, t, [(0, 1.8, W, H, True)])
    for xc in (-4.5, 4.5):
        win_x(g, trim, -5.6, xc, 1.8, W, H, t)
    door_x(g, trim, wood, -5.6, 0.0, 1.6, y0, 2.5, t, leaf=1, fw=0.13)
    for xc in (-4.0, 4.0):
        win_x(g, trim, 5.6, xc, 1.8, W, H, t, mull=False, transom=False)
    win_z(g, trim, -8.2, 0.0, 1.8, W, H, t, mull=False, transom=False)
    win_z(g, trim, 8.2, 0.0, 1.8, W, H, t, mull=False, transom=False)
    # balcony slab across the front + railing
    g.box(conc, -6.0, 3.4, -7.2, 6.0, 3.54, -5.6, tile=2.0)
    balustrade(g, wood, -6.0, 6.0, -7.15, 3.54, 4.42, step=1.0)
    for px in (-6.0, 6.0):
        g.box(wood, px - 0.06, 3.54, -7.15, px + 0.06, 4.42, -5.6, tile=1.8)
    g.box(trim, -8.36, y1, -5.76, 8.36, y1 + 0.2, 5.76, tile=2.4)
    u0, u1 = (3.6, 6.9)
    s2, h2 = (4.4, 5.65)
    g.wall_x(upper, -5.6, -8.2, 8.2, u0, u1, t, [(-4.5, 1.8, s2, h2, True), (-0.0, 2.4, s2, 6.05, False), (4.5, 1.8, s2, h2, True)])
    g.wall_x(upper, 5.6, -8.2, 8.2, u0, u1, t, [(-4.0, 1.8, s2, h2, True), (4.0, 1.8, s2, h2, True)])
    g.wall_z(upper, -8.2, -5.6, 5.6, u0, u1, t, [(0, 1.8, s2, h2, True)])
    g.wall_z(upper, 8.2, -5.6, 5.6, u0, u1, t, [(0, 1.8, s2, h2, True)])
    for xc in (-4.5, 4.5):
        win_x(g, trim, -5.6, xc, 1.8, s2, h2, t, mull=False, transom=False)
    door_x(g, trim, wood, -5.6, 0.0, 2.4, s2, 6.05, t, leaf=1, fw=0.12)
    for xc in (-4.0, 4.0):
        win_x(g, trim, 5.6, xc, 1.8, s2, h2, t, mull=False, transom=False)
    win_z(g, trim, -8.2, 0.0, 1.8, s2, h2, t, mull=False, transom=False)
    win_z(g, trim, 8.2, 0.0, 1.8, s2, h2, t, mull=False, transom=False)
    corner_posts(g, trim, [(-8.2, -5.6), (8.2, -5.6), (-8.2, 5.6), (8.2, 5.6)], y0, u1, s=0.26)
    hip_roof(g, roof, trim, -8.7, 8.7, -6.1, 6.1, u1, 8.3, tile=2.0)
    chimney(g, conc, trim, 4.6, 2.2, 7.6, 9.6)
    ac_unit(g, metal, 6.0, 3.54, -6.9, w=0.7, h=0.5, d=0.35)
    return g


def tower_block():
    g = Glb('Tower-Block')
    wall = g.mat('plaster', (0.9, 0.87, 0.8), 0.9)
    roof = g.mat('concrete', (0.7, 0.7, 0.68), 0.92)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.95, 0.95, 0.93), 0.8)
    conc = g.mat('concrete', (0.8, 0.8, 0.78), 0.92)
    metal = g.mat('metal', (0.62, 0.66, 0.7), 0.55)
    t = 0.3
    xh, zh = 5.6, 5.6
    g.box(conc, -xh - 0.3, 0.0, -zh - 0.3, xh + 0.3, 0.15, zh + 0.3)
    floors = [(0.15, 3.2, 1.0, 2.25), (3.35, 6.4, 4.2, 5.45), (6.55, 9.6, 7.4, 8.65), (9.75, 12.8, 10.6, 11.85)]
    for fi, (yb, yt, sill, head) in enumerate(floors):
        if fi == 0:
            g.wall_x(wall, -zh, -xh, xh, yb, yt, t, [(-3.2, 1.5, sill, head, True), (0.0, 1.5, yb, 2.5, False), (3.2, 1.5, sill, head, True)])
            door_x(g, trim, wood, -zh, 0.0, 1.5, yb, 2.5, t, leaf=1, fw=0.13)
            for xc in (-3.2, 3.2):
                win_x(g, trim, -zh, xc, 1.5, sill, head, t, mull=False, transom=False)
        else:
            g.wall_x(wall, -zh, -xh, xh, yb, yt, t, [(-3.2, 1.5, sill, head, True), (0.0, 1.5, sill, head, True), (3.2, 1.5, sill, head, True)])
            for xc in (-3.2, 0.0, 3.2):
                win_x(g, trim, -zh, xc, 1.5, sill, head, t, mull=False, transom=False)
        g.wall_x(wall, zh, -xh, xh, yb, yt, t, [(-3.2, 1.5, sill, head, True), (0.0, 1.5, sill, head, True), (3.2, 1.5, sill, head, True)])
        for xc in (-3.2, 0.0, 3.2):
            win_x(g, trim, zh, xc, 1.5, sill, head, t, mull=False, transom=False)
        g.wall_z(wall, -xh, -zh, zh, yb, yt, t, [(0.0, 1.5, sill, head, True)])
        g.wall_z(wall, xh, -zh, zh, yb, yt, t, [(0.0, 1.5, sill, head, True)])
        win_z(g, trim, -xh, 0.0, 1.5, sill, head, t, mull=False, transom=False)
        win_z(g, trim, xh, 0.0, 1.5, sill, head, t, mull=False, transom=False)
        if fi < 3:
            g.box(trim, -xh - 0.14, yt, -zh - 0.14, xh + 0.14, yt + 0.14, zh + 0.14, tile=2.4)
    corner_posts(g, trim, [(-xh, -zh), (xh, -zh), (-xh, zh), (xh, zh)], 0.15, 12.8, s=0.34)
    for sx in (-0.8, 0.8):
        g.box(trim, sx - 0.09, 0.15, -zh - 0.12, sx + 0.09, 2.5, -zh, tile=2.2)
    flat_roof(g, roof, trim, -xh, xh, -zh, zh, 12.8, parapet=0.72, thick=0.32)
    g.box(metal, -2.2, 13.05, 0.4, 2.2, 14.05, 4.6, tile=1.8)
    g.box(conc, 1.8, 13.05, -4.2, 3.6, 13.9, -2.4, tile=2.0)
    for sx in (-4.6, 4.4):
        g.box(metal, sx - 0.05, 13.05, 1.0, sx + 0.05, 15.6, 1.1, tile=1.2)
    return g


def tin_shed():
    g = Glb('Tin-Shed')
    wall = g.mat('concrete', (0.82, 0.8, 0.74), 0.9)
    roof = g.mat('metal', (0.72, 0.76, 0.78), 0.5)
    trim = g.mat('trim', (0.88, 0.88, 0.86), 0.82)
    conc = g.mat('concrete', (0.74, 0.73, 0.7), 0.92)
    t = 0.3
    g.box(conc, -10.5, 0.0, -7.2, 10.5, 0.15, 7.2)
    y0, y1 = (0.15, 4.4)
    g.wall_x(wall, -7.2, -10.5, 10.5, y0, y1, t, [(-3.4, 4.2, y0, 3.95, False), (4.2, 1.8, W, H, True)])
    g.wall_x(wall, 7.2, -10.5, 10.5, y0, y1, t, [(-4.0, 1.8, W, H, True), (3.6, 1.8, W, H, True)])
    g.wall_z(wall, -10.5, -7.2, 7.2, y0, y1, t, [(-2.4, 1.8, W, H, True), (2.4, 1.8, W, H, True)])
    g.wall_z(wall, 10.5, -7.2, 7.2, y0, y1, t, [(0.0, 1.8, W, H, True)])
    door_x(g, trim, None, -7.2, -3.4, 4.2, y0, 3.95, t, leaf=0, fw=0.26)
    win_x(g, trim, -7.2, 4.2, 1.8, W, H, t)
    for xc in (-4.0, 3.6):
        win_x(g, trim, 7.2, xc, 1.8, W, H, t, mull=False, transom=False)
    for zc in (-2.4, 2.4):
        win_z(g, trim, -10.5, zc, 1.8, W, H, t, mull=False, transom=False)
    win_z(g, trim, 10.5, 0.0, 1.8, W, H, t, mull=False, transom=False)
    corner_posts(g, trim, [(-10.5, -7.2), (10.5, -7.2), (-10.5, 7.2), (10.5, 7.2)], y0, y1, s=0.3)
    arch_roof(g, roof, trim, -10.9, 10.9, -7.6, 7.6, y1, 2.7, segs=6)
    g.tri(wall, (10.5, y1, -7.2), (10.5, y1 + 2.5, 0.0), (10.5, y1, 7.2))
    g.tri(wall, (-10.5, y1, 7.2), (-10.5, y1 + 2.5, 0.0), (-10.5, y1, -7.2))
    g.box(roof, -4.6, 4.05, -8.4, 4.6, 4.2, -7.2, tile=2.0)
    for px in (-4.4, 4.4):
        g.box(trim, px - 0.08, y0, -8.3, px + 0.08, 4.05, -8.14, tile=2.0)
    return g


def clock_tower():
    g = Glb('Clock-Tower')
    wall = g.mat('plaster', (0.95, 0.9, 0.8), 0.9)
    wall2 = g.mat('concrete', (0.86, 0.82, 0.74), 0.92)
    roof = g.mat('roof_terracotta', (0.9, 0.84, 0.76), 0.85)
    wood = g.mat('wood', (1.0, 0.95, 0.88), 0.82)
    trim = g.mat('trim', (0.97, 0.96, 0.93), 0.8)
    dark = g.mat('metal', (0.22, 0.24, 0.26), 0.6)
    conc = g.mat('concrete', (0.82, 0.8, 0.76), 0.92)
    t = 0.34
    g.box(conc, -3.6, 0.0, -3.6, 3.6, 0.25, 3.6)
    # base block
    g.wall_x(wall2, -3.1, -3.1, 3.1, 0.25, 4.2, t, [(0.0, 1.6, 0.25, 2.7, False)])
    g.wall_x(wall2, 3.1, -3.1, 3.1, 0.25, 4.2, t, [(0.0, 1.4, W, H, True)])
    g.wall_z(wall2, -3.1, -3.1, 3.1, 0.25, 4.2, t, [(0.0, 1.4, W, H, True)])
    g.wall_z(wall2, 3.1, -3.1, 3.1, 0.25, 4.2, t, [])
    door_x(g, trim, wood, -3.1, 0.0, 1.6, 0.25, 2.7, t, leaf=1, fw=0.13)
    win_x(g, trim, 3.1, 0.0, 1.4, W, H, t, mull=False, transom=False)
    win_z(g, trim, -3.1, 0.0, 1.4, W, H, t, mull=False, transom=False)
    g.box(trim, -3.4, 4.2, -3.4, 3.4, 4.45, 3.4, tile=2.4)
    # shaft
    sx = 2.5
    for (x0, x1, z0, z1) in ((-sx, sx, -sx, -sx + t), (-sx, sx, sx - t, sx), (-sx, -sx + t, -sx + t, sx - t), (sx - t, sx, -sx + t, sx - t)):
        g.box(wall, x0, 4.45, z0, x1, 15.0, z1, tile=2.4)
    for sy in (7.4, 10.6):
        g.box(trim, -sx - 0.08, sy, -sx - 0.08, sx + 0.08, sy + 0.18, sx + 0.08, tile=2.4)
    # clock stage
    cx = 3.0
    g.box(trim, -cx, 15.0, -cx, cx, 15.35, cx, tile=2.4)
    g.box(wall, -cx, 15.35, -cx, cx, 18.4, cx, tile=2.4)
    g.box(trim, -cx - 0.15, 18.4, -cx - 0.15, cx + 0.15, 18.75, cx + 0.15, tile=2.4)
    for (face, ax, sxv, szv) in (('z', -cx - 0.06, 0.0, -1), ('z', cx + 0.04, 0.0, 1), ('x', -cx - 0.06, -1, 0.0), ('x', cx + 0.04, 1, 0.0)):
        pass
    # clock faces on all four sides
    for axis, pos, sgn in (('z', -cx, -1), ('z', cx, 1), ('x', -cx, -1), ('x', cx, 1)):
        if axis == 'z':
            z0 = pos - 0.06 if sgn < 0 else pos
            z1 = pos if sgn < 0 else pos + 0.06
            g.box(trim, -1.55, 15.9, z0 - 0.04 * (sgn < 0), 1.55, 17.9, z1 + 0.04 * (sgn > 0), tile=1.8)
            zf = z0 - 0.08 if sgn < 0 else z1 + 0.08
            g.box(dark, -0.09, 16.2, min(zf, zf - 0.05 * sgn), 0.09, 17.55, max(zf, zf - 0.05 * sgn), tile=1.2)
            g.box(dark, -0.08, 16.82, min(zf, zf - 0.05 * sgn), 1.05, 16.96, max(zf, zf - 0.05 * sgn), tile=1.2)
        else:
            x0 = pos - 0.06 if sgn < 0 else pos
            x1 = pos if sgn < 0 else pos + 0.06
            g.box(trim, x0 - 0.04 * (sgn < 0), 15.9, -1.55, x1 + 0.04 * (sgn > 0), 17.9, 1.55, tile=1.8)
            xf = x0 - 0.08 if sgn < 0 else x1 + 0.08
            g.box(dark, min(xf, xf - 0.05 * sgn), 16.2, -0.09, max(xf, xf - 0.05 * sgn), 17.55, 0.09, tile=1.2)
            g.box(dark, min(xf, xf - 0.05 * sgn), 16.82, -0.08, max(xf, xf - 0.05 * sgn), 16.96, 1.05, tile=1.2)
    # belfry posts + cap
    for px in (-2.2, 2.2):
        for pz in (-2.2, 2.2):
            g.box(trim, px - 0.2, 18.75, pz - 0.2, px + 0.2, 20.3, pz + 0.2, tile=2.0)
    g.box(trim, -2.5, 20.3, -2.5, 2.5, 20.6, 2.5, tile=2.2)
    hip_roof(g, roof, trim, -2.85, 2.85, -2.85, 2.85, 20.6, 22.4, tile=2.0)
    g.box(dark, -0.07, 22.3, -0.07, 0.07, 23.6, 0.07, tile=1.2)
    g.box(dark, -0.45, 23.3, -0.05, 0.45, 23.42, 0.05, tile=1.2)
    return g


def grand_mansion():
    g = Glb('Grand-Mansion')
    wall = g.mat('plaster', (1.0, 0.95, 0.84), 0.9)
    wall2 = g.mat('plaster', (0.95, 0.88, 0.75), 0.9)
    base = g.mat('concrete', (0.82, 0.8, 0.76), 0.92)
    roof = g.mat('roof_terracotta', (1.0, 0.98, 0.94), 0.85)
    wood = g.mat('wood', (1.0, 0.96, 0.9), 0.82)
    trim = g.mat('trim', (0.98, 0.98, 0.96), 0.8)
    conc = g.mat('concrete', (0.93, 0.92, 0.9), 0.92)
    metal = g.mat('metal', (0.95, 0.97, 1.0), 0.6)
    t = 0.4
    # plinth slabs: central + wings + front yard
    g.box(conc, -10.8, 0.0, -6.8, 10.8, 0.15, 6.8)
    g.box(conc, -19.2, 0.0, -5.4, -10.8, 0.15, 5.4)
    g.box(conc, 10.8, 0.0, -5.4, 19.2, 0.15, 5.4)
    g.box(conc, -14.5, 0.0, -16.0, 14.5, 0.1, -6.8)
    # central block 3 storeys x -10..10, z -6..6
    levels = [(0.15, 4.05), (4.2, 8.05), (8.2, 11.5)]
    # ground floor
    y0, y1 = levels[0]
    g.wall_x(wall, -6.0, -10.0, 10.0, y0, y1, t, [(-6.9, 2.2, W, H, True), (-3.5, 2.2, W, H, True), (-1.2, 2.4, y0, 3.1, False), (1.2, 2.4, y0, 3.1, False), (3.9, 2.2, W, H, True), (7.3, 2.2, W, H, True)])
    g.wall_x(wall, 6.0, -10.0, 10.0, y0, y1, t, [(-5.5, 2.0, W, H, True), (0.0, 2.0, W, H, True), (5.5, 2.0, W, H, True)])
    g.wall_z(wall, -10.0, -6.0, 6.0, y0, y1, t, [(-2.4, 2.0, W, H, True), (2.4, 2.0, W, H, True)])
    g.wall_z(wall, 10.0, -6.0, 6.0, y0, y1, t, [(-2.4, 2.0, W, H, True), (2.4, 2.0, W, H, True)])
    for xc in (-6.9, -3.5, 3.9, 7.3):
        win_x(g, trim, -6.0, xc, 2.2, W, H, t)
    door_x(g, trim, wood, -6.0, -1.2, 2.4, y0, 3.1, t, leaf=1, fw=0.14)
    door_x(g, trim, wood, -6.0, 1.2, 2.4, y0, 3.1, t, leaf=-1, fw=0.14)
    for xc in (-5.5, 0.0, 5.5):
        win_x(g, trim, 6.0, xc, 2.0, W, H, t, mull=False, transom=False)
    for x in (-10.0, 10.0):
        for zc in (-2.4, 2.4):
            win_z(g, trim, x, zc, 2.0, W, H, t, mull=False, transom=False)
    g.box(trim, -10.24, 4.05, -6.24, 10.24, 4.2, 6.24, tile=2.6)
    # first floor
    y0, y1 = levels[1]
    s2, h2 = (W + 4.2, H + 4.2)
    g.wall_x(wall, -6.0, -10.0, 10.0, y0, y1, t, [(-6.9, 2.2, s2, s2 + 1.45, True), (-3.5, 2.2, s2, s2 + 1.45, True), (0.0, 2.4, y0, 7.3, False), (3.5, 2.2, s2, s2 + 1.45, True), (6.9, 2.2, s2, s2 + 1.45, True)])
    g.wall_x(wall, 6.0, -10.0, 10.0, y0, y1, t, [(-5.5, 2.0, s2, s2 + 1.45, True), (0.0, 2.0, s2, s2 + 1.45, True), (5.5, 2.0, s2, s2 + 1.45, True)])
    g.wall_z(wall, -10.0, -6.0, 6.0, y0, y1, t, [(-2.4, 2.0, s2, s2 + 1.45, True), (2.4, 2.0, s2, s2 + 1.45, True)])
    g.wall_z(wall, 10.0, -6.0, 6.0, y0, y1, t, [(-2.4, 2.0, s2, s2 + 1.45, True), (2.4, 2.0, s2, s2 + 1.45, True)])
    for xc in (-6.9, -3.5, 3.5, 6.9):
        win_x(g, trim, -6.0, xc, 2.2, s2, s2 + 1.45, t, mull=False, transom=False)
    door_x(g, trim, wood, -6.0, 0.0, 2.4, y0, 7.3, t, leaf=1, fw=0.13)
    for xc in (-5.5, 0.0, 5.5):
        win_x(g, trim, 6.0, xc, 2.0, s2, s2 + 1.45, t, mull=False, transom=False)
    for x in (-10.0, 10.0):
        for zc in (-2.4, 2.4):
            win_z(g, trim, x, zc, 2.0, s2, s2 + 1.45, t, mull=False, transom=False)
    g.box(trim, -10.24, 8.05, -6.24, 10.24, 8.2, 6.24, tile=2.6)
    # second floor
    y0, y1 = levels[2]
    s3, h3 = (W + 8.2, H + 8.2)
    g.wall_x(wall2, -6.0, -10.0, 10.0, y0, y1, t, [(-5.8, 2.0, s3, s3 + 1.45, True), (0.0, 2.4, s3, s3 + 1.45, True), (5.8, 2.0, s3, s3 + 1.45, True)])
    g.wall_x(wall2, 6.0, -10.0, 10.0, y0, y1, t, [(-5.5, 2.0, s3, s3 + 1.45, True), (0.0, 2.0, s3, s3 + 1.45, True), (5.5, 2.0, s3, s3 + 1.45, True)])
    g.wall_z(wall2, -10.0, -6.0, 6.0, y0, y1, t, [(0.0, 2.0, s3, s3 + 1.45, True)])
    g.wall_z(wall2, 10.0, -6.0, 6.0, y0, y1, t, [(0.0, 2.0, s3, s3 + 1.45, True)])
    for xc in (-5.8, 0.0, 5.8):
        win_x(g, trim, -6.0, xc, 2.0, s3, s3 + 1.45, t, mull=False, transom=False)
    for xc in (-5.5, 0.0, 5.5):
        win_x(g, trim, 6.0, xc, 2.0, s3, s3 + 1.45, t, mull=False, transom=False)
    for x in (-10.0, 10.0):
        win_z(g, trim, x, 0.0, 2.0, s3, s3 + 1.45, t, mull=False, transom=False)
    corner_posts(g, trim, [(-10.0, -6.0), (10.0, -6.0), (-10.0, 6.0), (10.0, 6.0)], y0, y1, s=0.34)
    g.box(trim, -10.3, 11.5, -6.3, 10.3, 11.68, 6.3, tile=2.6)
    # wings (2 storeys)
    for sgn in (-1, 1):
        wx0, wx1 = (sgn * 10.0, sgn * 18.5)
        x0, x1 = min(wx0, wx1), max(wx0, wx1)
        g.wall_x(wall2, -4.5, x0, x1, 0.15, 4.0, t, [((x0 + x1) / 2 - sgn * 2.2, 1.8, W, H, True), ((x0 + x1) / 2 + sgn * 2.2, 1.8, W, H, True)])
        g.wall_x(wall2, 4.5, x0, x1, 0.15, 4.0, t, [((x0 + x1) / 2, 1.8, W, H, True)])
        mx = sgn * 18.5
        g.wall_z(wall2, mx, -4.5, 4.5, 0.15, 4.0, t, [(0.0, 1.8, W, H, True)])
        win_x(g, trim, -4.5, (x0 + x1) / 2 - sgn * 2.2, 1.8, W, H, t, mull=False, transom=False)
        win_x(g, trim, -4.5, (x0 + x1) / 2 + sgn * 2.2, 1.8, W, H, t, mull=False, transom=False)
        win_x(g, trim, 4.5, (x0 + x1) / 2, 1.8, W, H, t, mull=False, transom=False)
        win_z(g, trim, mx, 0.0, 1.8, W, H, t, mull=False, transom=False)
        g.box(trim, x0 - 0.12, 4.0, -4.62, x1 + 0.12, 4.15, 4.62, tile=2.4)
        ws = W + 4.15
        g.wall_x(wall, -4.5, x0, x1, 4.15, 7.85, t, [((x0 + x1) / 2 - sgn * 2.2, 1.8, ws, ws + 1.45, True), ((x0 + x1) / 2 + sgn * 2.2, 1.8, ws, ws + 1.45, True)])
        g.wall_x(wall, 4.5, x0, x1, 4.15, 7.85, t, [((x0 + x1) / 2, 1.8, ws, ws + 1.45, True)])
        g.wall_z(wall, mx, -4.5, 4.5, 4.15, 7.85, t, [(0.0, 1.8, ws, ws + 1.45, True)])
        win_x(g, trim, -4.5, (x0 + x1) / 2 - sgn * 2.2, 1.8, ws, ws + 1.45, t, mull=False, transom=False)
        win_x(g, trim, -4.5, (x0 + x1) / 2 + sgn * 2.2, 1.8, ws, ws + 1.45, t, mull=False, transom=False)
        win_x(g, trim, 4.5, (x0 + x1) / 2, 1.8, ws, ws + 1.45, t, mull=False, transom=False)
        win_z(g, trim, mx, 0.0, 1.8, ws, ws + 1.45, t, mull=False, transom=False)
        corner_posts(g, trim, [(x0, -4.5), (x1, -4.5), (x0, 4.5), (x1, 4.5)], 0.15, 7.85, s=0.3)
        hip_roof(g, roof, trim, x0 - 0.45, x1 + 0.45, -4.95, 4.95, 7.85, 9.4, tile=2.2)
    # front terrace over the portico + balustrades
    g.box(conc, -9.0, 4.05, -11.2, 9.0, 4.25, -6.0, tile=2.4)
    balustrade(g, trim, -9.0, 9.0, -11.12, 4.25, 5.12, step=1.2)
    for sx in (-9.0, 9.0):
        g.box(trim, sx - 0.12, 4.25, -11.2, sx + 0.12, 5.12, -6.0, tile=2.0)
    g.box(trim, -9.0, 5.05, -11.2, 9.0, 5.2, -11.04, tile=2.0)
    # grand stair up to the terrace
    g.stairs(conc, -3.4, -16.0, 3.4, -11.2, 0.1, 4.05, 11)
    for sx in (-3.5, 3.5):
        g.box(trim, sx - 0.14, 0.1, -16.0, sx + 0.14, 5.05, -15.86, tile=2.0)
        g.box(trim, sx - 0.17, 5.05, -16.1, sx + 0.17, 5.35, -15.78, tile=2.0)
    # central tower rising from the roof
    tx = 3.0
    g.wall_x(wall2, -tx, -tx, tx, 11.68, 17.0, t, [(0.0, 1.6, 12.4, 13.65, True)])
    g.wall_x(wall2, tx, -tx, tx, 11.68, 17.0, t, [(0.0, 1.6, 12.4, 13.65, True)])
    g.wall_z(wall2, -tx, -tx, tx, 11.68, 17.0, t, [(0.0, 1.6, 12.4, 13.65, True)])
    g.wall_z(wall2, tx, -tx, tx, 11.68, 17.0, t, [(0.0, 1.6, 12.4, 13.65, True)])
    win_x(g, trim, -tx, 0.0, 1.6, 12.4, 13.65, t, mull=False, transom=False)
    win_x(g, trim, tx, 0.0, 1.6, 12.4, 13.65, t, mull=False, transom=False)
    win_z(g, trim, -tx, 0.0, 1.6, 12.4, 13.65, t, mull=False, transom=False)
    win_z(g, trim, tx, 0.0, 1.6, 12.4, 13.65, t, mull=False, transom=False)
    g.box(trim, -tx - 0.16, 17.0, -tx - 0.16, tx + 0.16, 17.35, tx + 0.16, tile=2.4)
    hip_roof(g, roof, trim, -tx - 0.4, tx + 0.4, -tx - 0.4, tx + 0.4, 17.35, 19.4, tile=2.2)
    g.box(metal, -0.06, 19.3, -0.06, 0.06, 20.6, 0.06, tile=1.2)
    # main roof, hip
    hip_roof(g, roof, trim, -10.6, 10.6, -6.6, 6.6, 11.68, 13.6, tile=2.4)
    # chimneys
    chimney(g, base, trim, -7.2, 2.2, 12.2, 15.0, w=0.8)
    chimney(g, base, trim, 7.2, 2.2, 12.2, 15.0, w=0.8)
    # walled front yard
    for xa, xb in ((-14.5, -2.6), (2.6, 14.5)):
        g.box(conc, xa, 0.1, -16.3, xb, 1.05, -15.95, tile=2.2)
        g.box(trim, xa, 1.05, -16.36, xb, 1.16, -15.89, tile=2.2)
    for sx in (-14.5, 14.5):
        g.box(conc, sx - 0.18, 0.1, -16.3, sx + 0.18, 1.05, -6.8, tile=2.2)
        g.box(trim, sx - 0.24, 1.05, -16.36, sx + 0.24, 1.16, -6.8, tile=2.2)
    for px in (-2.6, 2.6, -14.5, 14.5):
        g.box(trim, px - 0.32, 0.1, -16.48, px + 0.32, 1.55, -15.78, tile=2.0)
    return g

BUILDERS = [blue_house, l_house, stilt_house, courtyard_villa, factory_hall, warehouse, shed, tower, tank, container, low_wall,
            townhouse, corner_shop, apartment_block, square_hut, two_tone_villa, tower_block, tin_shed, clock_tower, grand_mansion]
PROP_BUILDERS = [crate, crate_b, crate_c, barrel, lamp, bench, fence, stall, stall_b]

def build_all():
    out = {}
    for b in BUILDERS:
        g = b()
        out[g.name] = g
    return out

def build_props():
    out = {}
    for b in PROP_BUILDERS:
        g = b()
        out[g.name] = g
    return out
