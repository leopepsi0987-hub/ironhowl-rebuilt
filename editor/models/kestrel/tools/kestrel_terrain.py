import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
GRID = 225
SPAN = 2000.0
TILE_M = 10.5
POIS = [('Kestrel Hill', 0.0, 0.0, 44.0), ('Old Market', -200.0, 40.0, 58.0), ('Lamp Quarter', -320.0, 330.0, 48.0), ('Ironworks', -80.0, 470.0, 52.0), ('Substation', 90.0, 700.0, 46.0), ('Dockyard', 40.0, -720.0, 54.0), ('Terrace Farm', -180.0, -380.0, 58.0), ('Sawmill', 390.0, -380.0, 52.0), ('Harbor Grid', 610.0, 80.0, 72.0), ('Lantern Court', 380.0, -30.0, 52.0), ('Watchtower', -660.0, -340.0, 42.0), ('Runway', -600.0, 160.0, 58.0), ('Stilt Row', -650.0, 400.0, 44.0), ('Cove Point', 600.0, 500.0, 48.0)]
ROADS = [[(40, -720), (300, -560), (390, -380), (520, -160), (610, 80), (640, 320), (600, 500), (400, 620), (210, 640), (90, 700), (-80, 470), (-320, 330), (-650, 400), (-600, 160), (-660, -340), (-180, -380), (40, -720)], [(0, 0), (-200, 40), (-320, 330)], [(0, 0), (120, 20), (380, -30), (610, 80)], [(0, 0), (200, -180), (390, -380)], [(0, 0), (-60, 220), (-80, 470)], [(0, 0), (-100, -200), (-180, -380)], [(0, 0), (-180, 40), (-320, 200), (-600, 160)], [(-660, -340), (-600, 160)], [(-320, 330), (-650, 400)], [(-180, -380), (40, -720)], [(90, 700), (210, 640)]]
AIRSTRIP = [(-735, 160), (-465, 160)]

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

def base_height(x, z):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    r = np.hypot(x, z)
    th = np.arctan2(z, x)
    R = radial(th)
    rn = r / R
    base = 1.7 + 1.1 * smooth((0.9 - rn) / 0.6)
    hill = 23.6 * np.exp(-((x * x + z * z) / 122.0 ** 2))
    ridge = 15.4 * np.exp(-(((x + 660.0) ** 2 + (z + 340.0) ** 2) / 78.0 ** 2))
    noise = (value_noise(x / 260.0, z / 260.0, 11) - 0.5) * 3.2 + (value_noise(x / 97.0, z / 97.0, 23) - 0.5) * 1.3 + (value_noise(x / 41.0, z / 41.0, 31) - 0.5) * 0.35
    inland = 1.0 - smooth((rn - 0.84) / 0.08)
    h = base + hill + ridge + noise * inland
    # keep the interior dry: no inland dip under the y=0.15 water plane (water stays in the sea ring)
    h = np.where(rn < 0.93, np.maximum(h, 0.95), h)
    t = smooth((rn - 0.9) / 0.1)
    h = h * (1 - t) + 0.45 * t
    sea_t = smooth((rn - 1.0) / 0.13)
    h = np.where(rn > 1.0, 0.45 * (1 - sea_t) + -8.0 * sea_t, h)
    return (h, rn)

def init_pads():
    for name, px, pz, rad in POIS:
        h, _ = base_height(px, pz)
        _pad_heights[name] = float(max(h, 0.85))

def height(x, z, pads=True):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    h, rn = base_height(x, z)
    if pads:
        for name, px, pz, rad in POIS:
            d = np.hypot(x - px, z - pz)
            w = 1.0 - smooth((d - rad) / (rad * 0.5))
            ph = _pad_heights[name]
            h = h * (1 - w) + ph * w
        for px, pz, rad, ph in EXTRA_PADS:
            d = np.hypot(x - px, z - pz)
            w = 1.0 - smooth((d - rad) / (rad * 0.5))
            h = h * (1 - w) + ph * w
    return h

def road_dist(x, z):
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    d = np.full(x.shape, 1000000000.0)

    def add_poly(poly, half):
        nonlocal d
        for i in range(len(poly) - 1):
            x0, z0 = poly[i]
            x1, z1 = poly[i + 1]
            dx, dz = (x1 - x0, z1 - z0)
            L2 = dx * dx + dz * dz
            if L2 < 1e-06:
                continue
            t = np.clip(((x - x0) * dx + (z - z0) * dz) / L2, 0, 1)
            dd = np.hypot(x - (x0 + t * dx), z - (z0 + t * dz)) - half
            d = np.minimum(d, dd)
    for poly in ROADS:
        add_poly(poly, 3.4)
    add_poly(AIRSTRIP, 12.0)
    return d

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

def make_terrain_textures():
    S = 256
    n1 = tile_noise(S, S, 8, 101)
    n2 = noise_img(S, S, 8, 102)
    n3 = noise_img(S, S, 2, 103)
    grass = np.zeros((S, S, 3))
    base = np.array([0.3, 0.5, 0.18])
    grass[:] = base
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
    rn_ = normal_from_height(r1 * 0.7 + r2 * 0.3, 10.0)
    s1 = noise_img(S, S, 3, 301)
    s2 = noise_img(S, S, 1.2, 302)
    sand = np.zeros((S, S, 3))
    sand[:] = np.array([0.8, 0.72, 0.54])
    sand *= (0.86 + 0.28 * s1[..., None]) * (0.92 + 0.16 * s2[..., None])
    sand = Image.fromarray(np.clip(sand * 255, 0, 255).astype(np.uint8))
    sn = normal_from_height(s1, 4.0)
    a1 = noise_img(S, S, 2, 401)
    a2 = noise_img(S, S, 1.0, 402)
    asp = np.zeros((S, S, 3))
    asp[:] = np.array([0.27, 0.28, 0.3])
    asp *= (0.8 + 0.45 * a2[..., None]) * (0.92 + 0.16 * a1[..., None])
    speck = a2 > 0.78
    asp[speck] *= 1.35
    asp = Image.fromarray(np.clip(asp * 255, 0, 255).astype(np.uint8))
    an = normal_from_height(a2, 5.0)
    N = 128
    return {'grass': jpg_bytes(grass), 'grass_normal': jpg_bytes(gn.resize((N, N), Image.BILINEAR)), 'rock': jpg_bytes(rock), 'rock_normal': jpg_bytes(rn_.resize((N, N), Image.BILINEAR)), 'sand': jpg_bytes(sand), 'sand_normal': jpg_bytes(sn.resize((N, N), Image.BILINEAR)), 'asphalt': jpg_bytes(asp), 'asphalt_normal': jpg_bytes(an.resize((N, N), Image.BILINEAR))}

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
    rock = np.clip((slope - 0.16) * 3.2, 0, 1) * (1 - sand)
    rock = np.clip(rock + np.clip((h - 16.0) / 12.0, 0, 1) * 0.55 * (1 - sand), 0, 1)
    rd = road_dist(X, Z)
    road = np.clip((2.2 - rd) / 2.2, 0, 1)
    rd_mask = (np.hypot(X, Z) > 34) & (rn < 0.93)
    road = road * rd_mask
    w_grass = 1.0
    w_sand = sand
    w_rock = rock
    w_asph = road
    tot = w_grass + w_sand + w_rock + w_asph
    rgba = np.zeros((W, W, 4), dtype=np.uint8)
    rgba[..., 0] = np.clip(w_grass / tot * 255, 0, 255)
    rgba[..., 1] = np.clip(w_rock / tot * 255, 0, 255)
    rgba[..., 2] = np.clip(w_sand / tot * 255, 0, 255)
    rgba[..., 3] = np.clip(w_asph / tot * 255, 0, 255)
    return png_bytes(Image.fromarray(rgba, 'RGBA'))

def build_terrain_glb():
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
    tex = make_terrain_textures()
    splat = make_splat()
    order = ['grass', 'grass_normal', 'rock', 'rock_normal', 'sand', 'sand_normal', 'asphalt', 'asphalt_normal']
    images = []
    for nm in order:
        images.append({'name': nm, 'mimeType': 'image/jpeg', 'bufferView': None, '_data': tex[nm]})
    images.append({'name': 'splatmap', 'mimeType': 'image/png', 'bufferView': None, '_data': splat})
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
    for im in images:
        bvid = add_view(im.pop('_data'))
        im['bufferView'] = bvid
    doc = {'asset': {'version': '2.0', 'generator': 'pally-kestrel-build'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [0, 1]}], 'nodes': [{'name': 'terrain', 'mesh': 0, 'translation': [0, 10.0, 0], 'scale': [1000.0, 18.0, 1000.0]}, {'name': 'water', 'mesh': 1, 'translation': [0, 0.15, 0]}], 'meshes': [{'name': 'terrain', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'TEXCOORD_1': 3}, 'indices': 4, 'material': 0}]}, {'name': 'water', 'primitives': [{'attributes': {'POSITION': 5, 'NORMAL': 6}, 'indices': 7, 'material': 1}]}], 'materials': [{'name': 'terrain_splat', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0, 'texCoord': 1}, 'metallicFactor': 0, 'roughnessFactor': 0.95}, 'extras': {'splatmap_texture': 8, 'splatmap_texcoord': 0, 'tile_texcoord': 1, 'tile_repeat_m': TILE_M, 'channels': {'R': 'grass', 'G': 'rock', 'B': 'sand', 'A': 'asphalt'}, 'texture_indices': {'grass': 0, 'grass_normal': 1, 'rock': 2, 'rock_normal': 3, 'sand': 4, 'sand_normal': 5, 'asphalt': 6, 'asphalt_normal': 7}}}, {'name': 'water', 'pbrMetallicRoughness': {'baseColorFactor': [0.1, 0.35, 0.55, 0.86], 'metallicFactor': 0, 'roughnessFactor': 0.18}, 'alphaMode': 'BLEND'}], 'textures': [{'sampler': 0, 'source': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'images': images, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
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
