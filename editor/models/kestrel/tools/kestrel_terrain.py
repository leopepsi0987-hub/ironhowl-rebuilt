import io, json, math, struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

GRID = 225
SPAN = 2000.0
TILE_M = 10.5
# Nine named main POIs (Free Fire Bermuda-style), plus five minor clusters folded in as
# roadside clusters. Every site keeps its flat pad at the height it had before the relief pass.
POIS = [
    ('Kestrel Hill', 0.0, 0.0, 44.0),
    ('Old Market', -200.0, 40.0, 58.0),
    ('Clock Tower', -320.0, 330.0, 48.0),
    ('Factory', -80.0, 470.0, 52.0),
    ('Substation', 90.0, 700.0, 46.0),
    ('Harbour', 40.0, -720.0, 54.0),
    ('Farm', -180.0, -380.0, 58.0),
    ('Sawmill', 390.0, -380.0, 52.0),
    ('Runway', -600.0, 160.0, 58.0),
]
MINOR = [
    ('Harbor Grid', 610.0, 80.0, 72.0),
    ('Lantern Court', 380.0, -30.0, 52.0),
    ('Watchtower', -660.0, -340.0, 42.0),
    ('Stilt Row', -650.0, 400.0, 44.0),
    ('Cove Point', 600.0, 500.0, 48.0),
]
SITES = POIS + MINOR
# Pads pinned to the pre-relief heights (Kestrel Hill stays 25.97 m dead centre).
POI_PAD_H = {
    'Kestrel Hill': 25.973, 'Old Market': 5.091, 'Clock Tower': 1.122, 'Factory': 2.648,
    'Substation': 1.572, 'Harbour': 1.750, 'Farm': 1.352, 'Sawmill': 2.219, 'Runway': 1.695,
    'Harbor Grid': 1.472, 'Lantern Court': 2.914, 'Stilt Row': 1.945, 'Cove Point': 1.675,
}

HILL_RING_R = 34.0
ROAD_HALF = 4.6
ROAD_SHOULDER = 0.8
ROAD_BLEND = 9.0
RUNWAY_HALF = 12.0
ROAD_STEP = 12.0


def _ring_pt(deg, r=HILL_RING_R):
    a = math.radians(deg)
    return (round(r * math.cos(a), 1), round(r * math.sin(a), 1))


def _spoke_pt(x, z, r=HILL_RING_R):
    L = math.hypot(x, z)
    return (round(x / L * r, 1), round(z / L * r, 1))


HILL_RING = [_ring_pt(i * 360.0 / 32.0) for i in range(32)] + [_ring_pt(0.0)]
ROADS = [
    HILL_RING,
    [_spoke_pt(-200, 40), (-200, 40), (-320, 330)],
    [_spoke_pt(120, 20), (120, 20), (380, -30), (610, 80)],
    [_spoke_pt(200, -180), (200, -180), (390, -380)],
    [_spoke_pt(-60, 220), (-60, 220), (-80, 470)],
    [_spoke_pt(-100, -200), (-100, -200), (-180, -380)],
    [_spoke_pt(-320, 200), (-320, 200), (-600, 160)],
    [(40, -720), (300, -560), (390, -380), (520, -160), (610, 80), (640, 320), (600, 500), (400, 620), (210, 640), (90, 700), (-80, 470), (-320, 330), (-650, 400), (-600, 160), (-660, -340), (-180, -380), (40, -720)],
    [(-660, -340), (-600, 160)],
    [(-320, 330), (-650, 400)],
    [(-180, -380), (40, -720)],
    [(90, 700), (210, 640)],
]
AIRSTRIP = [(-735, 160), (-465, 160)]

# Rolling hills between POIs (x, z, amplitude m, sigma m)
HILLS = [
    (250.0, 330.0, 12.0, 95.0),
    (-400.0, -120.0, 10.0, 85.0),
    (150.0, -260.0, 15.0, 100.0),
    (-330.0, -570.0, 13.0, 90.0),
    (500.0, -250.0, 12.0, 85.0),
    (330.0, 600.0, 11.0, 85.0),
    (-540.0, -60.0, 13.0, 85.0),
    (60.0, 300.0, 8.0, 70.0),
]
# Rocky coastal crags (x, z, amplitude m, sigma m)
CRAGS = [
    (430.0, 640.0, 7.0, 40.0),
    (-760.0, -120.0, 8.0, 42.0),
    (640.0, -420.0, 7.0, 40.0),
    (-380.0, 640.0, 6.0, 38.0),
]
# Concrete / stone paving under built-up villages: name -> ('circle', radius) or ('rect', hx, hz)
PAVING = {
    'Kestrel Hill': ('circle', 27.0),
    'Old Market': ('circle', 34.0),
    'Clock Tower': ('circle', 29.0),
    'Factory': ('circle', 30.0),
    'Substation': ('rect', 30.0, 24.0),
    'Harbour': ('rect', 34.0, 26.0),
    'Sawmill': ('rect', 25.0, 19.0),
    'Runway': ('rect', 46.0, 26.0),
    'Harbor Grid': ('rect', 58.0, 44.0),
    'Lantern Court': ('circle', 26.0),
    'Watchtower': ('circle', 19.0),
}
PAVE_LIFT = 0.05
ROAD_LIFT = 0.11
SITE_XY = {n: (x, z) for n, x, z, r in SITES}


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def value_noise(x, z, seed):
    xi = np.floor(x)
    zi = np.floor(z)
    xf = x - xi
    zf = z - zi
    ix = xi.astype(np.int64)
    iz = zi.astype(np.int64)

    def h(a, b):
        n = (a * 73856093 ^ b * 19349663 ^ seed * 83492791) & 2147483647
        n = n * 1103515245 + 12345 & 2147483647
        return (n & 65535) / 65535.0
    a = h(ix, iz)
    b = h(ix + 1, iz)
    c = h(ix, iz + 1)
    d = h(ix + 1, iz + 1)
    u = xf * xf * (3 - 2 * xf)
    v = zf * zf * (3 - 2 * zf)
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v


def radial(theta):
    return 862.0 + 30.0 * np.sin(3 * theta + 0.7) + 18.0 * np.sin(5 * theta + 1.9)


_pad_heights = {}
EXTRA_PADS = []
_HILL_A = 23.6


def terrace_offset(x, z):
    # Stepped farm terraces south-west of the Farm (outward from the island centre)
    cx, cz = -180.0, -380.0
    dx = x - cx
    dz = z - cz
    ax, az = -0.43, -0.90
    u = dx * ax + dz * az
    v = dx * (-az) + dz * ax
    band = smooth((u - 68.0) / 26.0) * (1 - smooth((u - 205.0) / 30.0)) * (1 - smooth((np.abs(v) - 70.0) / 40.0))
    f = u / 24.0
    fr = f - np.floor(f)
    stepf = np.floor(f) + smooth((fr - 0.80) / 0.20)
    return band * stepf * 1.45


def base_height(x, z):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    r = np.hypot(x, z)
    th = np.arctan2(z, x)
    R = radial(th)
    rn = r / R
    base = 1.7 + 1.1 * smooth((0.9 - rn) / 0.6)
    hill = _HILL_A * np.exp(-((x * x + z * z) / 122.0 ** 2))
    # stronger NW ridge on the Watchtower side
    ridge = 16.5 * np.exp(-(((x + 660.0) ** 2 + (z + 340.0) ** 2) / 86.0 ** 2))
    ridge2 = 6.5 * np.exp(-(((x + 700.0) ** 2 + (z + 230.0) ** 2) / 70.0 ** 2))
    inland = 1.0 - smooth((rn - 0.84) / 0.08)
    inland_c = 1.0 - smooth((rn - 0.88) / 0.05)
    noise = (value_noise(x / 260.0, z / 260.0, 11) - 0.5) * 3.2 + (value_noise(x / 97.0, z / 97.0, 23) - 0.5) * 1.3 + (value_noise(x / 41.0, z / 41.0, 31) - 0.5) * 0.35
    hills = np.zeros_like(r)
    for hx, hz, amp, sig in HILLS:
        hills = hills + amp * np.exp(-(((x - hx) ** 2 + (z - hz) ** 2) / sig ** 2))
    crags = np.zeros_like(r)
    for cx, cz, amp, sig in CRAGS:
        crags = crags + amp * np.exp(-(((x - cx) ** 2 + (z - cz) ** 2) / sig ** 2))
    # rocky knoll ring around Kestrel Hill
    knoll = 5.2 * np.exp(-((r - 72.0) / 16.0) ** 2) * (0.55 + 0.45 * value_noise(x / 34.0, z / 34.0, 51))
    # broken cliff band near the coast
    cliff = smooth((rn - 0.74) / 0.06) * (1 - smooth((rn - 0.88) / 0.04)) * (0.7 + 0.5 * value_noise(x / 55.0, z / 55.0, 61)) * 4.2
    terr = terrace_offset(x, z)
    h = base + hill + ridge + ridge2 * 0.5 + (hills + crags + noise + cliff + terr) * inland + crags * (inland_c - inland) + knoll * inland
    # keep the interior dry: no inland dip under the y=0.15 water plane (water stays in the sea ring)
    h = np.where(rn < 0.93, np.maximum(h, 0.95), h)
    t = smooth((rn - 0.9) / 0.1)
    h = h * (1 - t) + 0.45 * t
    sea_t = smooth((rn - 1.0) / 0.13)
    h = np.where(rn > 1.0, 0.45 * (1 - sea_t) + -8.0 * sea_t, h)
    return (h, rn)


def init_pads():
    _pad_heights.clear()
    for name, px, pz, rad in SITES:
        if name in POI_PAD_H:
            _pad_heights[name] = POI_PAD_H[name]
        else:
            h, _ = _height_pads_single(px, pz)
            _pad_heights[name] = float(max(h, 0.85))
    reset_road_profile()


def _apply_pads(x, z, h):
    for name, px, pz, rad in SITES:
        d = np.hypot(x - px, z - pz)
        w = 1.0 - smooth((d - rad) / (rad * 0.5))
        ph = _pad_heights[name]
        h = h * (1 - w) + ph * w
    for px, pz, rad, ph in EXTRA_PADS:
        d = np.hypot(x - px, z - pz)
        w = 1.0 - smooth((d - rad) / (rad * 0.5))
        h = h * (1 - w) + ph * w
    return h


def _height_pads(x, z):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    h, rn = base_height(x, z)
    h = _apply_pads(x, z, h)
    return h, rn


def _height_pads_single(x, z):
    return base_height(x, z)


# ---------------- roads: smoothed corridor profile + ribbon mesh ----------------

_road_cache = None


def reset_road_profile():
    global _road_cache
    _road_cache = None


def _densify(poly, step):
    out = []
    for i in range(len(poly) - 1):
        x0, z0 = poly[i]
        x1, z1 = poly[i + 1]
        L = math.hypot(x1 - x0, z1 - z0)
        n = max(1, int(math.ceil(L / step)))
        for k in range(n):
            out.append((x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n))
    out.append(poly[-1])
    return out


def road_lines():
    global _road_cache
    if _road_cache is not None:
        return _road_cache
    lines = []
    for poly, half in [(p, ROAD_HALF) for p in ROADS] + [(AIRSTRIP, RUNWAY_HALF)]:
        pts = _densify(poly, ROAD_STEP)
        xs = np.array([p[0] for p in pts], dtype=np.float64)
        zs = np.array([p[1] for p in pts], dtype=np.float64)
        ys, _rn = base_height(xs, zs)
        ys = np.asarray(ys, dtype=np.float64)
        # smooth the profile longitudinally so roads glide over the rolling relief
        for _ in range(4):
            pad = np.pad(ys, (3, 3), mode='edge')
            ys = (pad[:-6] + pad[1:-5] + pad[2:-4] + pad[3:-3] + pad[4:-2] + pad[5:-1] + pad[6:]) / 7.0
        if _pad_heights:
            ys = _apply_pads(xs, zs, ys)
        ys = np.maximum(ys, 0.95)
        lines.append({'pts': pts, 'xs': xs, 'zs': zs, 'ys': ys, 'half': half})
    # spatial hash of segments for fast corridor lookup
    CELL = 32.0
    reach = ROAD_HALF + ROAD_SHOULDER + ROAD_BLEND + 4.0
    rreach = RUNWAY_HALF + ROAD_SHOULDER + ROAD_BLEND + 4.0
    grid = {}
    segs = []
    for li, ln in enumerate(lines):
        xs, zs, ys = ln['xs'], ln['zs'], ln['ys']
        half = ln['half']
        rr = rreach if half > ROAD_HALF else reach
        for i in range(len(xs) - 1):
            x0, z0, x1, z1 = xs[i], zs[i], xs[i + 1], zs[i + 1]
            idx = len(segs)
            segs.append((x0, z0, x1, z1, ys[i], ys[i + 1], half))
            ix0 = int(math.floor((min(x0, x1) - rr) / CELL))
            ix1 = int(math.floor((max(x0, x1) + rr) / CELL))
            iz0 = int(math.floor((min(z0, z1) - rr) / CELL))
            iz1 = int(math.floor((max(z0, z1) + rr) / CELL))
            for ix in range(ix0, ix1 + 1):
                for iz in range(iz0, iz1 + 1):
                    grid.setdefault((ix, iz), []).append(idx)
    _road_cache = {'lines': lines, 'segs': segs, 'grid': grid, 'cell': CELL}
    return _road_cache


def _road_nearest(x, z):
    cache = road_lines()
    xa = np.asarray(x, dtype=np.float64)
    za = np.asarray(z, dtype=np.float64)
    scalar = xa.ndim == 0
    xf = xa.reshape(-1)
    zf = za.reshape(-1)
    d = np.full(xf.shape, 1e9)
    yy = np.zeros(xf.shape)
    hh = np.full(xf.shape, ROAD_HALF)
    CELL = cache['cell']
    grid = cache['grid']
    segs = cache['segs']
    if len(segs):
        keys = np.floor(xf / CELL).astype(np.int64) * 1000003 + np.floor(zf / CELL).astype(np.int64)
        order = np.argsort(keys)
        sk = keys[order]
        cuts = np.nonzero(np.diff(sk))[0] + 1
        starts = np.concatenate([[0], cuts])
        ends = np.concatenate([cuts, [len(order)]])
        for s0, e0 in zip(starts, ends):
            idxs = order[s0:e0]
            key = sk[s0]
            ix = int(key // 1000003)
            iz = int(key - ix * 1000003)
            cand = grid.get((ix, iz))
            if not cand:
                continue
            px = xf[idxs]
            pz = zf[idxs]
            for si in cand:
                x0, z0, x1, z1, y0, y1, half = segs[si]
                dx = x1 - x0
                dz = z1 - z0
                L2 = dx * dx + dz * dz
                if L2 < 1e-9:
                    continue
                t = np.clip(((px - x0) * dx + (pz - z0) * dz) / L2, 0, 1)
                qx = x0 + t * dx
                qz = z0 + t * dz
                ed = np.hypot(px - qx, pz - qz) - half
                m = ed < d[idxs]
                if m.any():
                    d[idxs] = np.where(m, ed, d[idxs])
                    yy[idxs] = np.where(m, y0 + t * (y1 - y0), yy[idxs])
                    hh[idxs] = np.where(m, half, hh[idxs])
    if scalar:
        return float(d[0]), float(yy[0]), float(hh[0])
    return d.reshape(xa.shape), yy.reshape(xa.shape), hh.reshape(xa.shape)


def road_dist(x, z):
    d, _y, _h = _road_nearest(x, z)
    return d


def height(x, z, pads=True):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    if pads:
        h, rn = _height_pads(x, z)
    else:
        h, rn = base_height(x, z)
    d, ry, _hh = _road_nearest(x, z)
    w = 1.0 - smooth((d - ROAD_SHOULDER) / ROAD_BLEND)
    h = h * (1 - w) + ry * w
    h = np.where((rn < 0.93) & (h < 0.95), 0.95, h)
    if np.ndim(h) == 0:
        return float(h)
    return h


# ---------------- paving coverage ----------------

def _paving_phase(name):
    return (sum(ord(c) for c in name) % 97) * 0.31


def _paving_shape_dist(name, x, z):
    """Signed distance-ish: <= 0 inside the paved patch, > 0 outside (metres)."""
    cx, cz = SITE_XY[name]
    shape = PAVING[name]
    dx = x - cx
    dz = z - cz
    if shape[0] == 'circle':
        r = np.hypot(dx, dz)
        th = np.arctan2(dz, dx)
        rmax = shape[1] * (0.86 + 0.14 * np.sin(3 * th + _paving_phase(name)))
        return r - rmax
    return np.maximum(np.abs(dx) - shape[1], np.abs(dz) - shape[2])


def paving_weight(x, z):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    w = np.zeros(np.broadcast(x, z).shape)
    for name in PAVING:
        d = _paving_shape_dist(name, x, z)
        w = np.maximum(w, 1.0 - smooth(d / 6.0))
    return w


def paving_inside(x, z, name, margin=0.0):
    return _paving_shape_dist(name, x, z) <= -margin


def noise_img(w, h, scale, seed, octaves=3):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), dtype=np.float64)
    amp = 1.0
    tot = 0.0
    for o in range(octaves):
        gw = max(2, int(w / scale * 2 ** o))
        gh = max(2, int(h / scale * 2 ** o))
        g = rng.random((gh, gw))
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        out += np.asarray(im, dtype=np.float64) / 255.0 * amp
        tot += amp
        amp *= 0.5
    return out / tot


def tile_noise(w, h, cells, seed):
    rng = np.random.default_rng(seed)
    g = rng.random((cells, cells))
    im = Image.fromarray((np.block([[g, g], [g, g]]) * 255).astype(np.uint8))
    im = im.resize((w * 2, h * 2), Image.BICUBIC).crop((0, 0, w, h))
    return np.asarray(im, dtype=np.float64) / 255.0


def normal_from_height(hmap, strength):
    gy, gx = np.gradient(hmap)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(hmap)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / ln, ny / ln, nz / ln], axis=-1)
    return Image.fromarray(np.clip((n * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8))


def jpg_bytes(img, q=82):
    b = io.BytesIO()
    img.save(b, format='JPEG', quality=q, optimize=True)
    return b.getvalue()


def png_bytes(img):
    b = io.BytesIO()
    img.save(b, format='PNG', optimize=True)
    return b.getvalue()


def _procedural_terrain_textures():
    S = 256
    n1 = tile_noise(S, S, 8, 101)
    n2 = noise_img(S, S, 8, 102)
    n3 = noise_img(S, S, 2, 103)
    grass = np.zeros((S, S, 3))
    grass[:] = np.array([0.3, 0.5, 0.18])
    grass *= (0.72 + 0.55 * n1[..., None]) * (0.85 + 0.3 * n2[..., None])
    grass[..., 0] += (n3 - 0.5) * 0.1
    grass[..., 1] += (n3 - 0.5) * 0.06
    grass = Image.fromarray(np.clip(grass * 255, 0, 255).astype(np.uint8))
    gn = normal_from_height(n1 * 0.6 + n2 * 0.4, 6.0)
    r1 = tile_noise(S, S, 6, 201)
    r2 = noise_img(S, S, 5, 202)
    r3 = noise_img(S, S, 1.5, 203)
    rock = np.zeros((S, S, 3))
    rock[:] = np.array([0.5, 0.48, 0.44])
    rock *= (0.62 + 0.7 * r1[..., None]) * (0.85 + 0.3 * r3[..., None])
    cracks = np.abs(r2 - 0.5) < 0.035
    rock[cracks] *= 0.62
    rock = Image.fromarray(np.clip(rock * 255, 0, 255).astype(np.uint8))
    rnn = normal_from_height(r1 * 0.7 + r2 * 0.3, 10.0)
    s1 = noise_img(S, S, 3, 301)
    s2 = noise_img(S, S, 1.2, 302)
    sand = np.zeros((S, S, 3))
    sand[:] = np.array([0.8, 0.72, 0.54])
    sand *= (0.86 + 0.28 * s1[..., None]) * (0.92 + 0.16 * s2[..., None])
    sand = Image.fromarray(np.clip(sand * 255, 0, 255).astype(np.uint8))
    sn = normal_from_height(s1, 4.0)
    c1 = tile_noise(S, S, 5, 501)
    c2 = noise_img(S, S, 2.2, 502)
    pav = np.zeros((S, S, 3))
    pav[:] = np.array([0.62, 0.61, 0.58])
    pav *= (0.82 + 0.35 * c1[..., None]) * (0.9 + 0.2 * c2[..., None])
    pav = Image.fromarray(np.clip(pav * 255, 0, 255).astype(np.uint8))
    pn = normal_from_height(c1 * 0.5 + c2 * 0.5, 5.0)
    a1 = noise_img(S, S, 2, 401)
    a2 = noise_img(S, S, 1.0, 402)
    asp = np.zeros((S, S, 3))
    asp[:] = np.array([0.27, 0.28, 0.3])
    asp *= (0.8 + 0.45 * a2[..., None]) * (0.92 + 0.16 * a1[..., None])
    asp[a2 > 0.78] *= 1.35
    asp = Image.fromarray(np.clip(asp * 255, 0, 255).astype(np.uint8))
    an = normal_from_height(a2, 5.0)
    N = 128
    return {
        'grass': jpg_bytes(grass), 'grass_normal': jpg_bytes(gn.resize((N, N), Image.BILINEAR)),
        'rock': jpg_bytes(rock), 'rock_normal': jpg_bytes(rnn.resize((N, N), Image.BILINEAR)),
        'sand': jpg_bytes(sand), 'sand_normal': jpg_bytes(sn.resize((N, N), Image.BILINEAR)),
        'paving': jpg_bytes(pav), 'paving_normal': jpg_bytes(pn.resize((N, N), Image.BILINEAR)),
        'asphalt': jpg_bytes(asp), 'asphalt_normal': jpg_bytes(an.resize((N, N), Image.BILINEAR)),
    }


def _load_jpg_arr(path):
    im = Image.open(path).convert('RGB')
    return im


def make_terrain_textures(tex_dir=None):
    """Real CC0 Poly Haven terrain photos from tex/terrain_*.jpg when present; procedural fallback."""
    if tex_dir is None:
        tex_dir = Path(__file__).resolve().parent.parent / 'tex'
    tex_dir = Path(tex_dir)
    proc = None
    out = {}
    for key in ('grass', 'rock', 'sand', 'paving', 'asphalt'):
        cp = tex_dir / f'terrain_{key}.jpg'
        npth = tex_dir / f'terrain_{key}_n.jpg'
        if cp.exists():
            im = _load_jpg_arr(cp).resize((1024, 1024), Image.LANCZOS)
            out[key] = jpg_bytes(im, 82)
            if npth.exists():
                nm = _load_jpg_arr(npth).resize((512, 512), Image.LANCZOS)
            else:
                nm = normal_from_height(np.asarray(im.convert('L'), dtype=np.float64) / 255.0, 5.0)
            out[key + '_normal'] = jpg_bytes(nm, 80)
        else:
            if proc is None:
                proc = _procedural_terrain_textures()
            found = False
            # try furniture from other layers? keep procedural fallback
            out[key] = proc[key]
            out[key + '_normal'] = proc[key + '_normal']
    return out


def make_splat():
    W = 768
    xs = np.linspace(-1000 + 1000 / W, 1000 - 1000 / W, W)
    X, Z = np.meshgrid(xs, xs)
    h = height(X, Z)
    _, rn = base_height(X, Z)
    gy, gx = np.gradient(h, 2000.0 / W)
    slope = np.hypot(gx, gy)
    grass = np.ones_like(h)
    sand = smooth((rn - 0.885) / 0.045)
    rock = np.clip((slope - 0.20) * 3.0, 0, 1) * (1 - sand)
    rock = np.clip(rock + np.clip((h - 17.0) / 12.0, 0, 1) * 0.55 * (1 - sand), 0, 1)
    rd = road_dist(X, Z)
    road = np.clip((2.6 - rd) / 2.6, 0, 1) * (rn < 0.93)
    paved = paving_weight(X, Z)
    w_grass = 1.0
    w_sand = sand
    w_rock = rock
    w_asph = np.maximum(road, paved)
    tot = w_grass + w_sand + w_rock + w_asph
    rgba = np.zeros((W, W, 4), dtype=np.uint8)
    rgba[..., 0] = np.clip(w_grass / tot * 255, 0, 255)
    rgba[..., 1] = np.clip(w_rock / tot * 255, 0, 255)
    rgba[..., 2] = np.clip(w_sand / tot * 255, 0, 255)
    rgba[..., 3] = np.clip(w_asph / tot * 255, 0, 255)
    return png_bytes(Image.fromarray(rgba, 'RGBA'))


def _terrain_normal_at(x, z):
    e = 1.0
    hx = (height(x + e, z) - height(x - e, z)) / (2 * e)
    hz = (height(x, z + e) - height(x, z - e)) / (2 * e)
    nx = -hx
    ny = np.ones_like(hx)
    nz = -hz
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    return nx / ln, ny / ln, nz / ln


def road_mesh_data():
    """Triangle soups for the asphalt ribbons, edge strips and runway centreline."""
    cache = road_lines()
    lines = cache['lines']
    A = {'pos': [], 'uv': [], 'idx': []}
    E = {'pos': [], 'uv': [], 'idx': []}
    L = {'pos': [], 'uv': [], 'idx': []}

    def add_quad(dst, p0, p1, p2, p3, uvs):
        base = len(dst['pos'])
        dst['pos'] += [p0, p1, p2, p3]
        dst['uv'] += uvs
        dst['idx'] += [base, base + 1, base + 2, base, base + 2, base + 3]

    for li, ln in enumerate(lines):
        xs, zs, ys, half = ln['xs'], ln['zs'], ln['ys'], ln['half']
        n = len(xs)
        is_runway = (li == len(lines) - 1)
        cum = 0.0
        dirc = []
        for i in range(n):
            i0 = max(0, i - 1)
            i1 = min(n - 1, i + 1)
            tx = xs[i1] - xs[i0]
            tz = zs[i1] - zs[i0]
            Llen = math.hypot(tx, tz) or 1.0
            tx /= Llen
            tz /= Llen
            dirc.append((tx, tz))
        for i in range(n - 1):
            tx, tz = dirc[i]
            nx, nz = -tz, tx
            x0, z0, y0 = xs[i], zs[i], ys[i] + ROAD_LIFT
            x1, z1, y1 = xs[i + 1], zs[i + 1], ys[i + 1] + ROAD_LIFT
            seg = math.hypot(x1 - x0, z1 - z0)
            v0 = cum / 6.0
            v1 = (cum + seg) / 6.0
            tx1, tz1 = dirc[i + 1]
            nx1, nz1 = -tz1, tx1
            # asphalt ribbon
            aL = (x0 + nx * half, y0, z0 + nz * half)
            aR = (x0 - nx * half, y0, z0 - nz * half)
            bL = (x1 + nx1 * half, y1, z1 + nz1 * half)
            bR = (x1 - nx1 * half, y1, z1 - nz1 * half)
            add_quad(A, aL, bL, bR, aR, [(v0, -half / 4.0), (v1, -half / 4.0), (v1, half / 4.0), (v0, half / 4.0)])
            # worn edge strips, dropping slightly toward the terrain
            ew = 0.62
            eL0 = (x0 + nx * (half + ew), y0 - 0.055, z0 + nz * (half + ew))
            eL1 = (x1 + nx1 * (half + ew), y1 - 0.055, z1 + nz1 * (half + ew))
            eR0 = (x0 - nx * (half + ew), y0 - 0.055, z0 - nz * (half + ew))
            eR1 = (x1 - nx1 * (half + ew), y1 - 0.055, z1 - nz1 * (half + ew))
            add_quad(E, eL0, eL1, bL, aL, [(v0, 0.0), (v1, 0.0), (v1, 0.2), (v0, 0.2)])
            add_quad(E, aR, bR, eR1, eR0, [(v0, 0.0), (v1, 0.0), (v1, 0.2), (v0, 0.2)])
            if is_runway and i % 2 == 0:
                dm = 0.55
                mx0, mz0 = x0 + tx * 0.0, z0 + tz * 0.0
                mx1, mz1 = x1, z1
                yl0 = y0 + 0.03
                yl1 = y1 + 0.03
                l0 = (mx0 + nx * dm, yl0, mz0 + nz * dm)
                l1 = (mx1 + nx1 * dm, yl1, mz1 + nz1 * dm)
                r0 = (mx0 - nx * dm, yl0, mz0 - nz * dm)
                r1 = (mx1 - nx1 * dm, yl1, mz1 - nz1 * dm)
                add_quad(L, l0, l1, r1, r0, [(v0, 0.0), (v1, 0.0), (v1, 0.4), (v0, 0.4)])
            cum += seg
    return {'asphalt': A, 'edge': E, 'line': L}


def paving_mesh_data():
    """Concrete/stone plazas for the built-up POIs, hugging the smoothed terrain."""
    pos, uv, idx = [], [], []
    seen_sites = {}
    for name in PAVING:
        cx, cz = SITE_XY[name]
        shape = PAVING[name]
        if shape[0] == 'circle':
            ext_x = ext_z = shape[1] * 1.02
        else:
            ext_x, ext_z = shape[1], shape[2]
        step = 3.2
        nx = int(math.ceil(ext_x * 2 / step)) + 1
        nz = int(math.ceil(ext_z * 2 / step)) + 1
        gx = np.linspace(cx - ext_x, cx + ext_x, nx)
        gz = np.linspace(cz - ext_z, cz + ext_z, nz)
        X, Z = np.meshgrid(gx, gz)
        sd = _paving_shape_dist(name, X, Z)
        inside = sd <= 0.0
        if not inside.any():
            continue
        Y = np.asarray(height(X, Z), dtype=np.float64) + PAVE_LIFT
        vi = -np.ones(X.shape, dtype=np.int64)
        for j in range(nz):
            for i in range(nx):
                if inside[j, i]:
                    vi[j, i] = len(pos)
                    pos.append((float(X[j, i]), float(Y[j, i]), float(Z[j, i])))
                    uv.append((float(X[j, i]) / 4.0, float(Z[j, i]) / 4.0))
        for j in range(nz - 1):
            for i in range(nx - 1):
                a, b, c, d = vi[j, i], vi[j, i + 1], vi[j + 1, i + 1], vi[j + 1, i]
                if a >= 0 and b >= 0 and c >= 0 and d >= 0:
                    idx += [a, b, c, a, c, d]
                elif a < 0 or b < 0 or c < 0 or d < 0:
                    # include partly-covered cells when the cell centre is inside
                    cxm = (gx[i] + gx[i + 1]) * 0.5
                    czm = (gz[j] + gz[j + 1]) * 0.5
                    if _paving_shape_dist(name, cxm, czm) <= 0.0:
                        for vj, vi2 in ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)):
                            if vi[vj, vi2] < 0:
                                vi[vj, vi2] = len(pos)
                                pos.append((float(X[vj, vi2]), float(Y[vj, vi2]), float(Z[vj, vi2])))
                                uv.append((float(X[vj, vi2]) / 4.0, float(Z[vj, vi2]) / 4.0))
                        a, b, c, d = vi[j, i], vi[j, i + 1], vi[j + 1, i + 1], vi[j + 1, i]
                        idx += [a, b, c, a, c, d]
    nrm = []
    return {'pos': pos, 'uv': uv, 'idx': idx, 'nrm': nrm}


def build_terrain_glb(tex_dir=None):
    xs = np.linspace(-1000.0, 1000.0, GRID)
    X, Z = np.meshgrid(xs, xs)
    Y = height(X, Z)
    d = 2000.0 / (GRID - 1)
    gy, gx = np.gradient(Y, d)
    nx = -gx
    ny = np.ones_like(Y)
    nz = -gy
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx /= ln
    ny /= ln
    nz /= ln
    px = X.ravel()
    pz = Z.ravel()
    py = Y.ravel()
    qx = np.clip(np.round(px / 1000.0 * 32767), -32767, 32767).astype('<i2')
    qy = np.clip(np.round((py - 10.0) / 18.0 * 32767), -32767, 32767).astype('<i2')
    qz = np.clip(np.round(pz / 1000.0 * 32767), -32767, 32767).astype('<i2')
    pos = np.stack([qx, qy, qz], axis=1).astype('<i2')
    nrm = np.stack([nx.ravel(), ny.ravel(), nz.ravel()], axis=1).astype('<f4')
    u0 = np.stack([(px + 1000.0) / 2000.0, (pz + 1000.0) / 2000.0], axis=1)
    uv0 = np.clip(np.round(u0 * 65535), 0, 65535).astype('<u2')
    uv1 = np.stack([px / TILE_M, pz / TILE_M], axis=1).astype('<f4')
    a = np.arange(GRID * GRID, dtype=np.int64).reshape(GRID, GRID)
    v00 = a[:-1, :-1].ravel()
    v01 = a[:-1, 1:].ravel()
    v10 = a[1:, :-1].ravel()
    v11 = a[1:, 1:].ravel()
    idx = np.stack([v00, v10, v11, v00, v11, v01], axis=1).ravel().astype('<u2')
    wpos = np.array([[-2000, 0, -2000], [-2000, 0, 2000], [2000, 0, 2000], [2000, 0, -2000]], dtype='<f4')
    wnrm = np.array([[0, 1, 0]] * 4, dtype='<f4')
    widx = np.array([0, 1, 2, 0, 2, 3], dtype='<u2')
    tex = make_terrain_textures(tex_dir)
    splat = make_splat()
    order = ['grass', 'grass_normal', 'rock', 'rock_normal', 'sand', 'sand_normal', 'paving', 'paving_normal']
    images = []
    for nm in order:
        images.append({'name': nm, 'mimeType': 'image/jpeg', 'bufferView': None, '_data': tex[nm]})
    images.append({'name': 'splatmap', 'mimeType': 'image/png', 'bufferView': None, '_data': splat})
    images.append({'name': 'asphalt', 'mimeType': 'image/jpeg', 'bufferView': None, '_data': tex['asphalt']})
    images.append({'name': 'asphalt_normal', 'mimeType': 'image/jpeg', 'bufferView': None, '_data': tex['asphalt_normal']})
    buf = bytearray()
    views = []
    accessors = []

    def align():
        while len(buf) % 4:
            buf.append(0)

    def add_view(data, target=None, stride=None):
        align()
        off = len(buf)
        buf.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            v['target'] = target
        if stride:
            v['byteStride'] = stride
        views.append(v)
        return len(views) - 1

    def add_vec3_collection(rows, colors=None):
        arr = np.asarray(rows, dtype='<f4').reshape(-1, 3)
        a = len(accessors)
        bv = add_view(arr.tobytes(), 34962)
        acc = {'bufferView': bv, 'componentType': 5126, 'count': int(len(arr)), 'type': 'VEC3', 'min': [float(arr[:, 0].min()), float(arr[:, 1].min()), float(arr[:, 2].min())], 'max': [float(arr[:, 0].max()), float(arr[:, 1].max()), float(arr[:, 2].max())]}
        accessors.append(acc)
        return a, arr

    def add_vec2_collection(rows):
        arr = np.asarray(rows, dtype='<f4').reshape(-1, 2)
        bv = add_view(arr.tobytes(), 34962)
        a = len(accessors)
        accessors.append({'bufferView': bv, 'componentType': 5126, 'count': int(len(arr)), 'type': 'VEC2'})
        return a, arr

    def add_indices(rows):
        arr = np.asarray(rows, dtype='<u4').reshape(-1)
        bv = add_view(arr.tobytes(), 34963)
        a = len(accessors)
        accessors.append({'bufferView': bv, 'componentType': 5125, 'count': int(len(arr)), 'type': 'SCALAR'})
        return a, arr

    pv = add_view(pos.tobytes(), 34962)
    accessors.append({'bufferView': pv, 'componentType': 5122, 'normalized': True, 'count': int(len(pos)), 'type': 'VEC3', 'min': [-32767, int(qy.min()), -32767], 'max': [32767, int(qy.max()), 32767]})
    nv = add_view(nrm.tobytes(), 34962)
    accessors.append({'bufferView': nv, 'componentType': 5126, 'count': int(len(nrm)), 'type': 'VEC3'})
    u0v = add_view(uv0.tobytes(), 34962)
    accessors.append({'bufferView': u0v, 'componentType': 5123, 'normalized': True, 'count': int(len(uv0)), 'type': 'VEC2'})
    u1v = add_view(uv1.tobytes(), 34962)
    accessors.append({'bufferView': u1v, 'componentType': 5126, 'count': int(len(uv1)), 'type': 'VEC2'})
    iv = add_view(idx.tobytes(), 34963)
    accessors.append({'bufferView': iv, 'componentType': 5123, 'count': int(len(idx)), 'type': 'SCALAR'})
    wpv = add_view(wpos.tobytes(), 34962)
    accessors.append({'bufferView': wpv, 'componentType': 5126, 'count': 4, 'type': 'VEC3', 'min': [-2000, 0, -2000], 'max': [2000, 0, 2000]})
    wnv = add_view(wnrm.tobytes(), 34962)
    accessors.append({'bufferView': wnv, 'componentType': 5126, 'count': 4, 'type': 'VEC3'})
    wiv = add_view(widx.tobytes(), 34963)
    accessors.append({'bufferView': wiv, 'componentType': 5123, 'count': 6, 'type': 'SCALAR'})

    # road mesh primitives
    rm = road_mesh_data()
    road_prims = []
    road_mat = {'asphalt': 2, 'edge': 4, 'line': 5}
    for kind in ('asphalt', 'edge', 'line'):
        dat = rm[kind]
        if not dat['idx']:
            continue
        p_arr = np.asarray(dat['pos'], dtype='<f4').reshape(-1, 3)
        n_arr = np.zeros_like(p_arr)
        n_arr[:, 1] = 1.0
        pa, pv2 = add_vec3_collection(p_arr)
        na, nv2 = add_vec3_collection(n_arr)
        ua, uv2 = add_vec2_collection(dat['uv'])
        ia, iv2 = add_indices(dat['idx'])
        road_prims.append({'attributes': {'POSITION': pa, 'NORMAL': na, 'TEXCOORD_0': ua}, 'indices': ia, 'material': road_mat[kind]})
    # paving mesh primitive
    pm = paving_mesh_data()
    pave_prims = []
    if pm['idx']:
        p_arr = np.asarray(pm['pos'], dtype='<f4').reshape(-1, 3)
        n_arr = np.zeros_like(p_arr)
        n_arr[:, 1] = 1.0
        pa, _ = add_vec3_collection(p_arr)
        na, _ = add_vec3_collection(n_arr)
        ua, _ = add_vec2_collection(pm['uv'])
        ia, _ = add_indices(pm['idx'])
        pave_prims.append({'attributes': {'POSITION': pa, 'NORMAL': na, 'TEXCOORD_0': ua}, 'indices': ia, 'material': 3})

    for im in images:
        bvid = add_view(im.pop('_data'))
        im['bufferView'] = bvid
    doc = {'asset': {'version': '2.0', 'generator': 'pally-kestrel-build'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [0, 1, 2, 3]}], 'nodes': [{'name': 'terrain', 'mesh': 0, 'translation': [0, 10.0, 0], 'scale': [1000.0, 18.0, 1000.0]}, {'name': 'water', 'mesh': 1, 'translation': [0, 0.15, 0]}, {'name': 'roads', 'mesh': 2}, {'name': 'paving', 'mesh': 3}], 'meshes': [{'name': 'terrain', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'TEXCOORD_1': 3}, 'indices': 4, 'material': 0}]}, {'name': 'water', 'primitives': [{'attributes': {'POSITION': 5, 'NORMAL': 6}, 'indices': 7, 'material': 1}]}, {'name': 'roads', 'primitives': road_prims}, {'name': 'paving', 'primitives': pave_prims}], 'materials': [{'name': 'terrain_splat', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0, 'texCoord': 1}, 'metallicFactor': 0, 'roughnessFactor': 0.95}, 'extras': {'splatmap_texture': 8, 'splatmap_texcoord': 0, 'tile_texcoord': 1, 'tile_repeat_m': TILE_M, 'channels': {'R': 'grass', 'G': 'rock', 'B': 'sand', 'A': 'paving'}, 'texture_indices': {'grass': 0, 'grass_normal': 1, 'rock': 2, 'rock_normal': 3, 'sand': 4, 'sand_normal': 5, 'paving': 6, 'paving_normal': 7}}}, {'name': 'water', 'pbrMetallicRoughness': {'baseColorFactor': [0.1, 0.35, 0.55, 0.86], 'metallicFactor': 0, 'roughnessFactor': 0.18}, 'alphaMode': 'BLEND'}, {'name': 'road_asphalt', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 2}, 'metallicFactor': 0, 'roughnessFactor': 0.96}, 'normalTexture': {'index': 4}}, {'name': 'paving', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}, 'metallicFactor': 0, 'roughnessFactor': 0.9}, 'normalTexture': {'index': 3}}, {'name': 'road_edge', 'pbrMetallicRoughness': {'baseColorFactor': [0.58, 0.55, 0.49, 1], 'metallicFactor': 0, 'roughnessFactor': 0.95}}, {'name': 'road_line', 'pbrMetallicRoughness': {'baseColorFactor': [0.9, 0.9, 0.86, 1], 'metallicFactor': 0, 'roughnessFactor': 0.8}}], 'textures': [{'sampler': 0, 'source': 0}, {'sampler': 0, 'source': 6}, {'sampler': 0, 'source': 9}, {'sampler': 0, 'source': 7}, {'sampler': 0, 'source': 10}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'images': images, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
    align()
    doc['buffers'][0]['byteLength'] = len(buf)
    jb = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    while len(jb) % 4:
        jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(buf)
    out = bytearray()
    out += struct.pack('<4sII', b'glTF', 2, total)
    out += struct.pack('<II', len(jb), 1313821514) + jb
    out += struct.pack('<II', len(buf), 5130562) + buf
    return (bytes(out), float(Y.min()), float(Y.max()))


def make_building_textures():
    S = 256
    out = {}
    n1 = tile_noise(S, S, 5, 501)
    n2 = noise_img(S, S, 2.5, 502)
    val = 0.9 + 0.1 * (n1 - 0.5) + 0.07 * (n2 - 0.5)
    arr = np.repeat((np.clip(val, 0, 1) * 255)[..., None], 3, axis=2).astype(np.uint8)
    out['plaster'] = jpg_bytes(Image.fromarray(arr), 80)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float64)
    row = np.floor(yy / 32.0)
    fy = yy % 32.0 / 32.0
    seam = (xx + row % 2 * 16.0) % 32.0 / 32.0
    v = 0.84 + 0.08 * np.sin(fy * math.pi) - 0.16 * (seam < 0.08) - 0.22 * (fy < 0.07)
    v += 0.06 * (tile_noise(S, S, 12, 601) - 0.5)
    arr = np.repeat((np.clip(v, 0, 1) * 255)[..., None], 3, axis=2).astype(np.uint8)
    out['roof'] = jpg_bytes(Image.fromarray(arr), 80)
    col = np.floor(xx / 32.0)
    fx = xx % 32.0 / 32.0
    grain = tile_noise(S, S, 16, 701)
    v = 0.8 + 0.1 * (grain - 0.5) + 0.05 * np.sin(yy / 7.0 + col * 1.7) - 0.28 * (fx < 0.07)
    arr = np.repeat((np.clip(v, 0, 1) * 255)[..., None], 3, axis=2).astype(np.uint8)
    out['wood'] = jpg_bytes(Image.fromarray(arr), 80)
    c1 = tile_noise(S, S, 6, 801)
    c2 = noise_img(S, S, 1.5, 802)
    v = 0.76 + 0.18 * (c1 - 0.5) + 0.1 * (c2 - 0.5)
    arr = np.repeat((np.clip(v, 0, 1) * 255)[..., None], 3, axis=2).astype(np.uint8)
    out['concrete'] = jpg_bytes(Image.fromarray(arr), 80)
    ridge = 0.86 + 0.12 * np.sin(xx / 16.0 * 2 * math.pi) + 0.05 * (tile_noise(S, S, 10, 901) - 0.5)
    arr = np.repeat((np.clip(ridge, 0, 1) * 255)[..., None], 3, axis=2).astype(np.uint8)
    out['metal'] = jpg_bytes(Image.fromarray(arr), 80)
    return out
