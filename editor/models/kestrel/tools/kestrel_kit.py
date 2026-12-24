import math
from kestrel_glb import Glb

FOOT = {'Blue-House': (5.2, 4.7), 'L-House': (6.2, 5.2), 'Stilt-House': (4.2, 3.9), 'Courtyard-Villa': (7.8, 6.2), 'Factory-Hall': (14.0, 9.0), 'Warehouse': (10.0, 7.0), 'Shed': (3.8, 3.3), 'Tower': (3.2, 3.2), 'Tank': (2.2, 2.2), 'Container': (3.4, 1.7), 'Low-Wall': (2.2, 0.6)}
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
    for pz in (-5.0, -3.5):
        g.cylinder(trim, -12.6, pz, 0.15, 6.6, 0.12, sides=6, tile=1.5)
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

def crate():
    g = Glb('crate')
    wood = g.mat('wood', (0.95, 0.88, 0.76), 0.85)
    metal = g.mat('metal', (0.5, 0.52, 0.55), 0.6)
    g.box(wood, -0.42, 0.0, -0.42, 0.42, 0.84, 0.42, tile=1.2)
    g.box(wood, -0.46, 0.84, -0.46, 0.46, 0.9, 0.46, tile=1.2)
    for y in (0.2, 0.62):
        g.box(metal, -0.455, y, -0.455, 0.455, y + 0.07, 0.455, tile=1.2)
    return g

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

BUILDERS = [blue_house, l_house, stilt_house, courtyard_villa, factory_hall, warehouse, shed, tower, tank, container, low_wall]
PROP_BUILDERS = [crate, barrel, lamp, bench, fence, stall, stall_b]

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
