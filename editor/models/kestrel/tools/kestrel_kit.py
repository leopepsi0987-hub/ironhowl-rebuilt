import math
from kestrel_glb import Glb
FOOT = {'Blue-House': (5.2, 4.7), 'L-House': (6.2, 5.2), 'Stilt-House': (4.2, 3.9), 'Courtyard-Villa': (7.8, 6.2), 'Factory-Hall': (14.0, 9.0), 'Warehouse': (10.0, 7.0), 'Shed': (3.8, 3.3), 'Tower': (3.2, 3.2), 'Tank': (2.2, 2.2), 'Container': (3.4, 1.7), 'Low-Wall': (2.2, 0.6)}
W = 1.0
H = 2.25

def blue_house():
    g = Glb('Blue-House')
    wall = g.mat('plaster', (0.98, 0.93, 0.83), 0.9)
    roof = g.mat('roof', (0.25, 0.52, 0.86), 0.8)
    wood = g.mat('wood', (0.92, 0.8, 0.62), 0.8)
    conc = g.mat('concrete', (0.86, 0.85, 0.82), 0.92)
    t = 0.25
    g.box(conc, -4.5, 0.0, -4.0, 4.5, 0.15, 4.0)
    g.box(conc, -0.8, 0.0, -4.65, 0.8, 0.12, -4.0)
    g.wall_x(wall, -4.0, -4.5, 4.5, 0.15, 3.2, t, [(0, 1.2, 0.15, 2.35, False), (-2.6, 1.8, W, H, True), (2.6, 1.8, W, H, True)])
    g.wall_x(wall, 4.0, -4.5, 4.5, 0.15, 3.2, t, [(-2.6, 1.8, W, H, True), (2.6, 1.8, W, H, True)])
    g.wall_z(wall, -4.5, -4.0, 4.0, 0.15, 3.2, t, [(0, 1.8, W, H, True)])
    g.wall_z(wall, 4.5, -4.0, 4.0, 0.15, 3.2, t, [(0, 1.8, W, H, True)])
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
    g.gable_x(roof, -5.0, 5.0, -4.55, 4.55, 6.2, 7.45)
    g.tri(wall, (4.5, 6.2, -4.0), (4.5, 7.45, 0.0), (4.5, 6.2, 4.0))
    g.tri(wall, (-4.5, 6.2, 4.0), (-4.5, 7.45, 0.0), (-4.5, 6.2, -4.0))
    g.box(conc, -2.0, 3.05, -5.3, 2.0, 3.17, -4.0)
    g.box(conc, -2.0, 3.17, -5.3, 2.0, 3.55, -5.15)
    return g

def l_house():
    g = Glb('L-House')
    wall = g.mat('plaster', (0.94, 0.87, 0.72), 0.9)
    roof = g.mat('roof', (0.86, 0.44, 0.22), 0.85)
    wood = g.mat('wood', (0.88, 0.76, 0.58), 0.82)
    conc = g.mat('concrete', (0.86, 0.85, 0.82), 0.92)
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
    g.gable_x(roof, -6.0, 6.0, -5.0, 5.0, 3.3, 4.7)
    g.tri(wall, (5.5, 3.3, -4.5), (5.5, 4.7, 0.0), (5.5, 3.3, 4.5))
    g.tri(wall, (-5.5, 3.3, 1.5), (-5.5, 4.7, 0.0), (-5.5, 3.3, -4.5))
    return g

def stilt_house():
    g = Glb('Stilt-House')
    wall = g.mat('wood', (0.82, 0.66, 0.48), 0.85)
    roof = g.mat('roof', (0.62, 0.42, 0.26), 0.9)
    wood = g.mat('wood', (0.9, 0.78, 0.6), 0.82)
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
    g.gable_z(roof, -3.45, 3.45, -3.95, 3.95, 4.0, 5.1)
    g.tri(wall, (-3.5, 4.0, 3.0), (0.0, 5.1, 3.0), (3.5, 4.0, 3.0))
    g.tri(wall, (3.5, 4.0, -3.0), (0.0, 5.1, -3.0), (-3.5, 4.0, -3.0))
    return g

def courtyard_villa():
    g = Glb('Courtyard-Villa')
    wall = g.mat('plaster', (0.97, 0.93, 0.84), 0.9)
    roof = g.mat('roof', (0.9, 0.46, 0.2), 0.85)
    wood = g.mat('wood', (0.9, 0.78, 0.6), 0.82)
    conc = g.mat('concrete', (0.86, 0.85, 0.82), 0.92)
    t = 0.3
    g.box(conc, -7.0, 0.0, -5.0, 7.0, 0.15, 5.0)
    g.box(conc, -1.0, 0.0, -5.75, 1.0, 0.12, -5.0)
    g.wall_x(wall, -5.0, -7.0, 7.0, 0.15, 3.4, t, [(0, 1.6, 0.15, 2.6, False), (-4.5, 2.0, W, 2.3, True), (4.5, 2.0, W, 2.3, True)])
    g.wall_x(wall, 5.0, -7.0, 7.0, 0.15, 3.4, t, [(-3.5, 2.0, W, 2.3, True), (0, 2.0, W, 2.3, True), (3.5, 2.0, W, 2.3, True)])
    g.wall_z(wall, -7.0, -5.0, 5.0, 0.15, 3.4, t, [(0, 2.0, W, 2.3, True)])
    g.wall_z(wall, 7.0, -5.0, 5.0, 0.15, 3.4, t, [(0, 2.0, W, 2.3, True)])
    g.box(wood, -7.0, 3.3, -5.0, 7.0, 3.45, -1.6)
    g.box(wood, -7.0, 3.3, 3.5, 7.0, 3.45, 5.0)
    g.box(wood, -7.0, 3.3, -1.6, 5.7, 3.45, 3.5)
    g.stairs(wood, 5.8, 3.5, 6.8, -1.6, 0.15, 3.3, 11)
    s2, h2 = (4.45, 5.75)
    g.wall_x(wall, -5.0, -7.0, 7.0, 3.45, 6.8, t, [(-4.5, 2.0, s2, h2, True), (4.5, 2.0, s2, h2, True)])
    g.wall_x(wall, 5.0, -7.0, 7.0, 3.45, 6.8, t, [(-3.5, 2.0, s2, h2, True), (0, 2.0, s2, h2, True), (3.5, 2.0, s2, h2, True)])
    g.wall_z(wall, -7.0, -5.0, 5.0, 3.45, 6.8, t, [(0, 2.0, s2, h2, True)])
    g.wall_z(wall, 7.0, -5.0, 5.0, 3.45, 6.8, t, [(0, 2.0, s2, h2, True)])
    g.gable_x(roof, -7.8, 7.8, -5.6, 5.6, 6.8, 8.2)
    g.tri(wall, (7.0, 6.8, -5.0), (7.0, 8.2, 0.0), (7.0, 6.8, 5.0))
    g.tri(wall, (-7.0, 6.8, 5.0), (-7.0, 8.2, 0.0), (-7.0, 6.8, -5.0))
    g.box(conc, -3.0, 3.25, -6.4, 3.0, 3.37, -5.0)
    return g

def factory_hall():
    g = Glb('Factory-Hall')
    wall = g.mat('concrete', (0.72, 0.74, 0.75), 0.9)
    roof = g.mat('metal', (0.55, 0.58, 0.6), 0.6)
    conc = g.mat('concrete', (0.62, 0.63, 0.64), 0.92)
    t = 0.35
    g.box(conc, -13.0, 0.0, -8.0, 13.0, 0.15, 8.0)
    y0, y1 = (0.15, 7.0)
    g.wall_x(wall, -8.0, -13.0, 13.0, y0, y1, t, [(-6.5, 5.0, y0, 4.6, False), (6.5, 5.0, y0, 4.6, False), (0, 1.8, W, 2.3, True)])
    g.wall_x(wall, 8.0, -13.0, 13.0, y0, y1, t, [(0, 1.8, W, 2.3, True)])
    g.wall_z(wall, -13.0, -8.0, 8.0, y0, y1, t, [(-4.0, 1.8, W, 2.3, True)])
    g.wall_z(wall, 13.0, -8.0, 8.0, y0, y1, t, [(4.0, 1.8, W, 2.3, True), (0.0, 4.5, y0, 4.2, False)])
    g.box(roof, -13.6, 7.0, -8.6, 13.6, 7.3, 8.6)
    for sx in (-7.0, 0.0, 7.0):
        g.box(roof, sx - 1.6, 7.3, -2.0, sx + 1.6, 7.65, 2.0)
    for px in (-6.0, 6.0):
        for pz in (-4.0, 4.0):
            g.box(conc, px - 0.25, 0.15, pz - 0.25, px + 0.25, 7.0, pz + 0.25)
    return g

def warehouse():
    g = Glb('Warehouse')
    wall = g.mat('plaster', (0.82, 0.82, 0.79), 0.9)
    roof = g.mat('metal', (0.6, 0.66, 0.7), 0.6)
    conc = g.mat('concrete', (0.66, 0.67, 0.68), 0.92)
    t = 0.3
    g.box(conc, -9.0, 0.0, -6.0, 9.0, 0.15, 6.0)
    y0, y1 = (0.15, 5.6)
    g.wall_x(wall, -6.0, -9.0, 9.0, y0, y1, t, [(-3.5, 4.5, y0, 4.2, False), (3.5, 4.5, y0, 4.2, False)])
    g.wall_x(wall, 6.0, -9.0, 9.0, y0, y1, t, [(0, 1.2, y0, 2.35, False), (-4.0, 1.8, W, H, True), (4.0, 1.8, W, H, True)])
    g.wall_z(wall, -9.0, -6.0, 6.0, y0, y1, t, [(0, 1.8, W, H, True)])
    g.wall_z(wall, 9.0, -6.0, 6.0, y0, y1, t, [(0, 1.8, W, H, True)])
    g.box(roof, -9.5, 5.6, -6.5, 9.5, 5.9, 6.5)
    return g

def shed():
    g = Glb('Shed')
    wall = g.mat('plaster', (0.9, 0.84, 0.73), 0.9)
    roof = g.mat('roof', (0.82, 0.44, 0.26), 0.85)
    conc = g.mat('concrete', (0.84, 0.83, 0.8), 0.92)
    t = 0.2
    g.box(conc, -3.0, 0.0, -2.5, 3.0, 0.15, 2.5)
    y0, y1 = (0.15, 2.9)
    g.wall_x(wall, -2.5, -3.0, 3.0, y0, y1, t, [(-1.4, 1.2, y0, 2.3, False), (1.4, 1.5, W, H, True)])
    g.wall_x(wall, 2.5, -3.0, 3.0, y0, y1, t, [])
    g.wall_z(wall, -3.0, -2.5, 2.5, y0, y1, t, [])
    g.wall_z(wall, 3.0, -2.5, 2.5, y0, y1, t, [])
    g.gable_x(roof, -3.4, 3.4, -2.9, 2.9, 2.9, 4.0)
    g.tri(wall, (3.0, 2.9, -2.5), (3.0, 4.0, 0.0), (3.0, 2.9, 2.5))
    g.tri(wall, (-3.0, 2.9, 2.5), (-3.0, 4.0, 0.0), (-3.0, 2.9, -2.5))
    return g

def tower():
    g = Glb('Tower')
    wall = g.mat('concrete', (0.8, 0.78, 0.72), 0.9)
    roof = g.mat('roof', (0.7, 0.36, 0.22), 0.85)
    wood = g.mat('wood', (0.86, 0.74, 0.56), 0.82)
    metal = g.mat('metal', (0.62, 0.66, 0.68), 0.55)
    t = 0.3
    g.box(wall, -2.5, 0.0, -2.5, 2.5, 0.15, 2.5)
    g.wall_x(wall, -2.5, -2.5, 2.5, 0.15, 10.65, t, [(0, 1.2, 0.15, 2.35, False)])
    g.wall_x(wall, 2.5, -2.5, 2.5, 0.15, 10.65, t, [])
    floors = [(0.15, 3.5, 1.0, 2.25), (3.65, 7.0, 4.5, 5.75), (7.15, 10.65, 8.0, 9.25)]
    for fy, top, sill, head in floors:
        ops = [(0, 1.5, sill, head, True)]
        g.wall_z(wall, -2.5, -2.5, 2.5, fy, top, t, ops)
        g.wall_z(wall, 2.5, -2.5, 2.5, fy, top, t, ops)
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
    return g

def tank():
    g = Glb('Tank')
    metal = g.mat('metal', (0.68, 0.72, 0.75), 0.5)
    conc = g.mat('concrete', (0.7, 0.7, 0.7), 0.92)
    g.box(conc, -2.0, 0.0, -2.0, 2.0, 0.3, 2.0)
    g.cylinder(metal, 0.0, 0.0, 0.3, 4.6, 1.8, 10)
    g.box(metal, -1.8, 4.6, -0.15, 1.8, 4.85, 0.15)
    return g

def container():
    g = Glb('Container')
    metal = g.mat('metal', (0.78, 0.34, 0.22), 0.65)
    g.box(metal, -3.0, 0.05, -1.3, 3.0, 2.6, 1.3, tile=2.0)
    g.box(metal, -3.05, 2.55, -1.35, 3.05, 2.7, 1.35, tile=2.0)
    return g

def low_wall():
    g = Glb('Low-Wall')
    conc = g.mat('concrete', (0.76, 0.74, 0.7), 0.92)
    g.box(conc, -2.0, 0.0, -0.16, 2.0, 0.9, 0.16)
    return g
BUILDERS = [blue_house, l_house, stilt_house, courtyard_villa, factory_hall, warehouse, shed, tower, tank, container, low_wall]

def build_all():
    out = {}
    for b in BUILDERS:
        g = b()
        out[g.name] = g
    return out
