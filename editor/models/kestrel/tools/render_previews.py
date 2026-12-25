import argparse, io, json, math, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kestrel_terrain as kt
import kestrel_kit as kk

W, H = 1280, 780
SUN = np.array([-440.0, 590.0, 260.0], dtype=np.float32); SUN /= np.linalg.norm(SUN)
SKY = np.array([0.78, 0.87, 0.94], dtype=np.float32)
FONT_PATHS = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']

def font(size, bold=False):
    for p in (FONT_PATHS[:1] if bold else FONT_PATHS):
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

def read_glb(path):
    data = Path(path).read_bytes()
    magic, ver, total = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF' and ver == 2, f'bad glb {path}'
    off = 12
    jlen, jtype = struct.unpack('<II', data[off:off + 8]); off += 8
    doc = json.loads(data[off:off + jlen]); off += jlen
    blen, btype = struct.unpack('<II', data[off:off + 8]); off += 8
    blob = data[off:off + blen]
    comp = {5120: ('i1', 1), 5121: ('u1', 1), 5122: ('<i2', 2), 5123: ('<u2', 2), 5125: ('<u4', 4), 5126: ('<f4', 4)}
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def acc(i):
        a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
        dt, sz = comp[a['componentType']]; n = ncomp[a['type']]
        start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', sz * n)
        arr = np.frombuffer(blob, dtype=dt, count=a['count'] * n if stride == sz * n else a['count'], offset=start)
        if stride != sz * n:
            out = np.zeros((a['count'], n), dtype=dt)
            for k in range(a['count']):
                out[k] = np.frombuffer(blob, dtype=dt, count=n, offset=start + k * stride)
            arr = out.reshape(-1)
        return arr.reshape(a['count'], n).astype(np.float32) if n > 1 else arr.reshape(a['count']).astype(np.int64 if a['componentType'] in (5123, 5125) else np.float32)
    mats = doc.get('materials', [])
    out = []
    for mesh in doc.get('meshes', []):
        for prim in mesh['primitives']:
            pos = acc(prim['attributes']['POSITION'])
            if prim['attributes'].get('TEXCOORD_0') is not None:
                uv = acc(prim['attributes']['TEXCOORD_0'])
            else:
                uv = np.zeros((len(pos), 2), dtype=np.float32)
            idx = acc(prim['indices']) if 'indices' in prim else np.arange(len(pos))
            m = mats[prim['material']] if 'material' in prim else {}
            pbr = m.get('pbrMetallicRoughness', {})
            col = np.array(pbr.get('baseColorFactor', [0.8, 0.8, 0.8, 1])[:3], dtype=np.float32)
            out.append({'pos': pos, 'uv': uv, 'idx': idx.reshape(-1, 3), 'mat': m.get('name', ''), 'col': col})
    return out

def load_tex(path, size=None):
    im = Image.open(path).convert('RGB')
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im, dtype=np.float32) / 255.0
    return a

def mat_texture(name, texcache, texdir):
    if name in ('road_edge', 'road_line'):
        return np.ones((4, 4, 3), dtype=np.float32)
    if name == 'asphalt':
        key = 'terrain_asphalt'
    elif name == 'paving':
        key = 'terrain_paving'
    else:
        fam = 'plaster' if (name == 'trim' or name.startswith('plaster')) else ('roof' if name.startswith('roof') else name.split('_')[0])
        if fam not in ('plaster', 'roof', 'wood', 'concrete', 'metal'):
            fam = 'plaster'
        if name == 'roof_blue':
            key = 'roof_blue'
        elif fam == 'roof':
            key = 'roof_terracotta'
        else:
            key = fam
    if key not in texcache:
        p = texdir / (key + '.jpg')
        if not p.exists() and key == 'terrain_paving':
            p = texdir / 'concrete.jpg'
        if p.exists():
            texcache[key] = load_tex(p, 512)
        else:
            texcache[key] = np.full((64, 64, 3), 0.8, dtype=np.float32)
    return texcache[key]

def setup_pads(placements):
    kt.init_pads()
    kt.EXTRA_PADS.clear()
    for pl in placements:
        p = kk.FOOT[pl['house']]
        scale = pl['scale']
        hx, hz = p[0] * scale, p[1] * scale
        r = max(hx, hz) * 1.15 + 4.0
        if pl['house'] in ('Low-Wall', 'Container', 'Tank'):
            r = max(hx, hz) * 0.9 + 2.5
        ph = max(float(kt.height(pl['x'], -pl['y'])), 0.85)
        kt.EXTRA_PADS.append((pl['x'], -pl['y'], r, ph))

def terrain_layers(texdir=None):
    raw = kt.make_terrain_textures(texdir)
    return {k: (np.asarray(Image.open(io.BytesIO(v)).convert('RGB'), dtype=np.float32) / 255.0) for k, v in raw.items() if not k.endswith('_normal')}

def terrain_colors(X, Z, layers):
    X = np.asarray(X, dtype=np.float64); Z = np.asarray(Z, dtype=np.float64)
    h = kt.height(X, Z)
    _, rn = kt.base_height(X, Z)
    e = 2.0
    hx = (kt.height(X + e, Z) - kt.height(X - e, Z)) / (2 * e)
    hz = (kt.height(X, Z + e) - kt.height(X, Z - e)) / (2 * e)
    slope = np.hypot(hx, hz)
    sand = kt.smooth((rn - 0.885) / 0.045)
    rock = np.clip((slope - 0.16) * 3.2, 0, 1) * (1 - sand)
    rock = np.clip(rock + np.clip((h - 16.0) / 12.0, 0, 1) * 0.55 * (1 - sand), 0, 1)
    rd = kt.road_dist(X, Z)
    road = np.clip((2.6 - rd) / 2.6, 0, 1) * (rn < 0.93)
    paved = kt.paving_weight(X, Z)
    wa = np.maximum(road, paved)
    w = np.stack([np.ones_like(h), sand, rock, wa], axis=-1)
    w = np.maximum(w, 0)
    w /= np.maximum(w.sum(axis=-1, keepdims=True), 1e-6)
    u = (X / kt.TILE_M) % 1.0; v = (Z / kt.TILE_M) % 1.0
    out = np.zeros(X.shape + (3,), dtype=np.float32)
    for k, key in enumerate(['grass', 'rock', 'sand', 'paving']):
        t = layers[key]
        th, tw = t.shape[:2]
        ix = np.clip((u * tw).astype(int), 0, tw - 1); iy = np.clip((v * th).astype(int), 0, th - 1)
        out += t[iy, ix] * w[..., k:k + 1]
    nx = -hx; nz = -hz; ny = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx /= ln; ny /= ln; nz /= ln
    shade = 0.46 + 0.72 * np.clip(nx * SUN[0] + ny * SUN[1] + nz * SUN[2], 0, 1) + 0.10 * np.clip(ny, 0, 1)
    return np.clip(out * shade[..., None], 0, 1), h

def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]], dtype=np.float64)

def translate(x, y, z):
    m = np.eye(4); m[0, 3] = x; m[1, 3] = y; m[2, 3] = z
    return m

def scale_m(s):
    m = np.eye(4); m[0, 0] = m[1, 1] = m[2, 2] = s
    return m

class Scene:
    def __init__(self, root):
        self.root = root
        pack = root / 'editor/models/kestrel'
        self.placements = json.loads((pack / 'data/placements.json').read_text())
        self.scatter = json.loads((pack / 'data/scatter.json').read_text())['instances']
        setup_pads(self.placements)
        self.texdir = pack / 'tex'
        self.layers = terrain_layers(self.texdir)
        self.texcache = {}
        self.protos = {}
        for p in sorted((pack / 'st').glob('*.glb')):
            self.protos[p.stem] = read_glb(p)
        self.props = {}
        for p in sorted((pack / 'props').glob('*.glb')):
            self.props[p.stem] = read_glb(p)
        self._tri_cache = {}
    def proto_tris(self, name):
        if name not in self._tri_cache:
            prims = self.protos.get(name, [])
            if not prims:
                self._tri_cache[name] = None
                return None
            pos = np.concatenate([p['pos'][p['idx'].reshape(-1)] for p in prims]).reshape(-1, 3, 3)
            uv = np.concatenate([p['uv'][p['idx'].reshape(-1)] for p in prims]).reshape(-1, 3, 2)
            cols = np.concatenate([np.tile(p['col'], (len(p['idx']), 1)) for p in prims]).reshape(-1, 3)
            texidx = np.concatenate([np.full(len(p['idx']), i, dtype=np.int32) for i, p in enumerate(prims)])
            self._tri_cache[name] = {'pos': pos, 'uv': uv, 'col': cols, 'texidx': texidx, 'mats': [p['mat'] for p in prims]}
        return self._tri_cache[name]
    def proto_tris_prop(self, name):
        key = 'prop:' + name
        if key not in self._tri_cache:
            self._tri_cache[key] = self.proto_tris(name) if name in self.protos else None
            if self._tri_cache[key] is None and key in self.props:
                pass
        return self._tri_cache[key]
    def _build_prop_tris(self, name):
        prims = self.props.get(name, [])
        if not prims:
            return None
        pos = np.concatenate([p['pos'][p['idx'].reshape(-1)] for p in prims]).reshape(-1, 3, 3)
        uv = np.concatenate([p['uv'][p['idx'].reshape(-1)] for p in prims]).reshape(-1, 3, 2)
        cols = np.concatenate([np.tile(p['col'], (len(p['idx']), 1)) for p in prims]).reshape(-1, 3)
        texidx = np.concatenate([np.full(len(p['idx']), i, dtype=np.int32) for i, p in enumerate(prims)])
        return {'pos': pos, 'uv': uv, 'col': cols, 'texidx': texidx, 'mats': [p['mat'] for p in prims]}
    def structure_tris(self, cam_eye=None, max_dist=None):
        P = []; U = []; C = []; TEX = []
        texlist = []
        texmap = {}
        def tid(mat):
            if mat in ('asphalt', 'paving', 'road_edge', 'road_line'):
                key = mat
            else:
                key = mat if mat == 'roof_blue' else (('roof_terracotta' if mat.startswith('roof') else ('plaster' if (mat == 'trim' or mat.startswith('plaster')) else mat.split('_')[0])))
            if key not in texmap:
                texmap[key] = len(texlist)
                texlist.append(mat_texture(mat, self.texcache, self.texdir))
            return texmap[key]
        for pl in self.placements:
            if cam_eye is not None and max_dist is not None:
                if math.hypot(pl['x'] - cam_eye[0], -pl['y'] - cam_eye[2]) > max_dist:
                    continue
            tr = self.proto_tris(pl['house'])
            if not tr:
                continue
            Mx = translate(pl['x'], pl['pad_z'], -pl['y']) @ rot_y(pl['rot']) @ scale_m(pl['scale'])
            pos = tr['pos'].reshape(-1, 3) @ Mx[:3, :3].T + Mx[:3, 3]
            P.append(pos.reshape(-1, 3, 3)); U.append(tr['uv']); C.append(tr['col'])
            TEX.append(np.array([tid(m) for m in tr['mats']], dtype=np.int32)[tr['texidx']])
        for e in self.scatter:
            if e['type'] in ('tree', 'rock'):
                continue
            if cam_eye is not None and max_dist is not None:
                if math.hypot(e['x'] - cam_eye[0], -e['y'] - cam_eye[2]) > max_dist:
                    continue
            key = 'prop:' + e['type']
            if key not in self._tri_cache:
                self._tri_cache[key] = self._build_prop_tris(e['type'])
            tr = self._tri_cache[key]
            if tr is None:
                continue
            Mx = translate(e['x'], e['z'], -e['y']) @ rot_y(math.radians(e['rotation_deg'])) @ scale_m(e['scale'])
            pos = tr['pos'].reshape(-1, 3) @ Mx[:3, :3].T + Mx[:3, 3]
            P.append(pos.reshape(-1, 3, 3)); U.append(tr['uv']); C.append(tr['col'])
            TEX.append(np.array([tid(m) for m in tr['mats']], dtype=np.int32)[tr['texidx']])
        # asphalt road ribbons, edge strips, runway line and concrete paving plazas
        rm = kt.road_mesh_data()
        for kind, col in (('asphalt', (1.0, 1.0, 1.0)), ('edge', (0.58, 0.55, 0.49)), ('line', (0.9, 0.9, 0.86))):
            dat = rm[kind]
            if not dat['idx']:
                continue
            pa = np.asarray(dat['pos'], dtype=np.float32)
            ua = np.asarray(dat['uv'], dtype=np.float32)
            ia = np.asarray(dat['idx'], dtype=np.int64).reshape(-1, 3)
            P.append(pa[ia].reshape(-1, 3, 3))
            U.append(ua[ia].reshape(-1, 3, 2))
            C.append(np.tile(np.array(col, dtype=np.float32), (len(ia), 1)))
            tname = 'asphalt' if kind == 'asphalt' else ('road_edge' if kind == 'edge' else 'road_line')
            TEX.append(np.full(len(ia), tid(tname), dtype=np.int32))
        pm = kt.paving_mesh_data()
        if pm['idx']:
            pa = np.asarray(pm['pos'], dtype=np.float32)
            ua = np.asarray(pm['uv'], dtype=np.float32)
            ia = np.asarray(pm['idx'], dtype=np.int64).reshape(-1, 3)
            P.append(pa[ia].reshape(-1, 3, 3))
            U.append(ua[ia].reshape(-1, 3, 2))
            C.append(np.ones((len(ia), 3), dtype=np.float32))
            TEX.append(np.full(len(ia), tid('paving'), dtype=np.int32))
        if not P:
            return None, texlist
        return {'pos': np.concatenate(P), 'uv': np.concatenate(U), 'col': np.concatenate(C), 'tex': np.concatenate(TEX)}, texlist

def look_at(eye, target, up=(0, 1, 0)):
    eye = np.array(eye, dtype=np.float64); target = np.array(target, dtype=np.float64); up = np.array(up, dtype=np.float64)
    f = target - eye; f /= np.linalg.norm(f)
    s = np.cross(f, up); s /= np.linalg.norm(s)
    u = np.cross(s, f)
    m = np.eye(4)
    m[0, :3] = s; m[1, :3] = u; m[2, :3] = -f
    m[0, 3] = -s @ eye; m[1, 3] = -u @ eye; m[2, 3] = f @ eye
    return m

def persp(fov_deg, aspect, near=0.3, far=2500.0):
    f = 1.0 / math.tan(math.radians(fov_deg) / 2)
    m = np.zeros((4, 4))
    m[0, 0] = f / aspect; m[1, 1] = f
    m[2, 2] = (far + near) / (near - far); m[2, 3] = 2 * far * near / (near - far)
    m[3, 2] = -1
    return m

def ortho(l, r, b, t, n, f):
    m = np.eye(4)
    m[0, 0] = 2 / (r - l); m[0, 3] = -(r + l) / (r - l)
    m[1, 1] = 2 / (t - b); m[1, 3] = -(t + b) / (t - b)
    m[2, 2] = -2 / (f - n); m[2, 3] = -(f + n) / (f - n)
    return m

def rasterize(img, pos, uv, col, tex, texlist, Mv, Mp, ortho_mode, eye=None, fog=(170.0, 620.0, 0.82), max_tris=None):
    Hh, Ww = img.shape[:2]
    M = Mp @ Mv
    V = pos.reshape(-1, 3)
    Vh = np.concatenate([V, np.ones((len(V), 1))], axis=1) @ M.T
    vw = Vh[:, 3]
    if not ortho_mode:
        ok = (vw > 0.15).reshape(-1, 3).all(axis=1)
    else:
        ok = np.ones(len(vw) // 3, dtype=bool)
    scr = np.empty((len(V), 3), dtype=np.float64)
    if ortho_mode:
        scr[:, 0] = (Vh[:, 0] * 0.5 + 0.5) * Ww
        scr[:, 1] = (1 - (Vh[:, 1] * 0.5 + 0.5)) * Hh
        scr[:, 2] = Vh[:, 2]
    else:
        iw = 1.0 / np.maximum(vw, 1e-6)
        scr[:, 0] = (Vh[:, 0] * iw * 0.5 + 0.5) * Ww
        scr[:, 1] = (1 - (Vh[:, 1] * iw * 0.5 + 0.5)) * Hh
        scr[:, 2] = iw
    S = scr.reshape(-1, 3, 3)
    sx = S[:, :, 0]; sy = S[:, :, 1]; sd = S[:, :, 2]
    X3 = pos
    e1 = X3[:, 1] - X3[:, 0]; e2 = X3[:, 2] - X3[:, 0]
    nrm = np.cross(e1, e2)
    ln = np.linalg.norm(nrm, axis=1, keepdims=True); ln[ln < 1e-9] = 1
    nrm /= ln
    cen = X3.mean(axis=1)
    if eye is not None:
        viewv = np.array(eye, dtype=np.float32)[None, :] - cen
    else:
        viewv = np.array([0, 1, 0], dtype=np.float32)[None, :]
    flip = (nrm * viewv).sum(axis=1) < 0
    nrm[flip] *= -1
    if ortho_mode:
        nrm = np.where(nrm[:, 1:2] < 0, -nrm, nrm)
    lit = 0.72 + 0.5 * np.clip((nrm * SUN).sum(axis=1), 0, 1) + 0.12 * np.clip(nrm[:, 1], 0, 1)
    if eye is not None:
        dist = np.linalg.norm(cen - np.array(eye, dtype=np.float32)[None, :], axis=1)
        fogf = np.clip((dist - fog[0]) / (fog[1] - fog[0]), 0, 1) * fog[2]
    else:
        fogf = np.zeros(len(cen), dtype=np.float32)
    minx = np.floor(sx.min(axis=1)).astype(int); maxx = np.ceil(sx.max(axis=1)).astype(int)
    miny = np.floor(sy.min(axis=1)).astype(int); maxy = np.ceil(sy.max(axis=1)).astype(int)
    keep = ok & (maxx > 0) & (minx < Ww) & (maxy > 0) & (miny < Hh)
    area = np.abs((sx[:, 1] - sx[:, 0]) * (sy[:, 2] - sy[:, 0]) - (sx[:, 2] - sx[:, 0]) * (sy[:, 1] - sy[:, 0])) * 0.5
    keep &= (area > 0.25)
    idxs = np.nonzero(keep)[0]
    if ortho_mode:
        depth_buf = np.full((Hh, Ww), -1e30, dtype=np.float32)
    else:
        depth_buf = np.zeros((Hh, Ww), dtype=np.float32)
    drawn = 0
    for t in idxs:
        x0 = max(0, minx[t]); x1 = min(Ww - 1, maxx[t])
        y0 = max(0, miny[t]); y1 = min(Hh - 1, maxy[t])
        if x1 < x0 or y1 < y0:
            continue
        ax, ay = sx[t, 0], sy[t, 0]
        bx, by = sx[t, 1], sy[t, 1]
        cx_, cy_ = sx[t, 2], sy[t, 2]
        den = (by - cy_) * (ax - cx_) + (cx_ - bx) * (ay - cy_)
        if abs(den) < 1e-9:
            continue
        xs = np.arange(x0, x1 + 1) + 0.5
        ys = np.arange(y0, y1 + 1) + 0.5
        Xg, Yg = np.meshgrid(xs, ys)
        wa = ((by - cy_) * (Xg - cx_) + (cx_ - bx) * (Yg - cy_)) / den
        wb = ((cy_ - ay) * (Xg - cx_) + (ax - cx_) * (Yg - cy_)) / den
        wc = 1.0 - wa - wb
        mask = (wa >= -1e-6) & (wb >= -1e-6) & (wc >= -1e-6)
        if not mask.any():
            continue
        dep = wa * sd[t, 0] + wb * sd[t, 1] + wc * sd[t, 2]
        sub = depth_buf[y0:y1 + 1, x0:x1 + 1]
        mask &= dep > sub
        if not mask.any():
            continue
        sub[mask] = dep[mask]
        ti = tex[t]
        if ti >= 0 and texlist is not None and len(texlist) > ti:
            tx = texlist[ti]
            th, tw = tx.shape[:2]
            uu = (wa * uv[t, 0, 0] + wb * uv[t, 1, 0] + wc * uv[t, 2, 0])
            vv = (wa * uv[t, 0, 1] + wb * uv[t, 1, 1] + wc * uv[t, 2, 1])
            ix = (np.floor((uu % 1.0) * tw).astype(int)) % tw
            iy = (np.floor(((1.0 - vv) % 1.0) * th).astype(int)) % th
            c = tx[iy, ix] * col[t]
        elif getattr(col, 'ndim', 2) == 3:
            c = (wa[..., None] * col[t, 0] + wb[..., None] * col[t, 1] + wc[..., None] * col[t, 2]).astype(np.float32)
        else:
            c = np.broadcast_to(col[t], (y1 - y0 + 1, x1 - x0 + 1, 3)).astype(np.float32)
        c = c * lit[t]
        if fogf[t] > 0:
            c = c * (1 - fogf[t]) + SKY[None, None, :] * fogf[t]
        img_sub = img[y0:y1 + 1, x0:x1 + 1]
        img_sub[mask] = np.clip(c[mask], 0, 1)
        drawn += 1
    return drawn

def render_perspective(sc, eye, target, out_path, caption, fov=55.0, max_dist=200.0):
    img = np.zeros((H, W, 3), dtype=np.float32)
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    img[:] = (SKY[None, None, :] * (1 - 0.25 * (1 - yy)) + 0.06)
    Mv = look_at(eye, target)
    Mp = persp(fov, W / H)
    cx, cz = eye[0], eye[2]
    R = 360.0
    step = 6.0
    xs = np.arange(cx - R, cx + R + step, step)
    zs = np.arange(cz - R, cz + R + step, step)
    Xg, Zg = np.meshgrid(xs, zs)
    cols, hh = terrain_colors(Xg, Zg, sc.layers)
    i0 = np.arange(len(xs) - 1); j0 = np.arange(len(zs) - 1)
    I, J = np.meshgrid(i0, j0)
    def V(i, j):
        return np.stack([xs[i], hh[j, i], zs[j]], axis=-1)
    p00 = V(I, J); p10 = V(I + 1, J); p11 = V(I + 1, J + 1); p01 = V(I, J + 1)
    c00 = cols[J, I]; c10 = cols[J, I + 1]; c11 = cols[J + 1, I + 1]; c01 = cols[J + 1, I]
    t1p = np.stack([p00, p10, p11], axis=2).reshape(-1, 3, 3)
    t2p = np.stack([p00, p11, p01], axis=2).reshape(-1, 3, 3)
    t1c = np.stack([c00, c10, c11], axis=2).reshape(-1, 3, 3)
    t2c = np.stack([c00, c11, c01], axis=2).reshape(-1, 3, 3)
    tpos = np.concatenate([t1p, t2p]).astype(np.float32)
    tcol = np.concatenate([t1c, t2c]).astype(np.float32)
    tuv = np.zeros((len(tpos), 3, 2), dtype=np.float32)
    ttex = np.full(len(tpos), -1, dtype=np.int32)
    rasterize(img, tpos, tuv, tcol, ttex, None, Mv, Mp, False, eye=eye, fog=(180.0, 650.0, 0.9))
    tr, texlist = sc.structure_tris(cam_eye=(eye[0], 0, eye[2]), max_dist=max_dist)
    if tr is not None:
        rasterize(img, tr['pos'], tr['uv'], tr['col'], tr['tex'], texlist, Mv, Mp, False, eye=eye, fog=(180.0, 650.0, 0.88))
    im = Image.fromarray(np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8), 'RGB')
    dr = ImageDraw.Draw(im)
    dr.text((18, H - 36), caption, fill=(18, 26, 34), font=font(18, True))
    im.save(out_path, optimize=True)
    return im

def render_topdown(sc, out_path):
    extent = 1060.0
    Wt = 1120
    Ht = 1120
    xs = np.linspace(-extent, extent, Wt)
    zs = np.linspace(-extent, extent, Ht)
    Xg, Zg = np.meshgrid(xs, zs)
    cols, hh = terrain_colors(Xg, Zg, sc.layers)
    sea = hh < 0.16
    deep = np.clip((0.16 - hh) / 7.0, 0, 1)
    sea_col = (np.array([0.36, 0.66, 0.76])[None, None, :] * (1 - deep[..., None]) +
               np.array([0.08, 0.27, 0.45])[None, None, :] * deep[..., None])
    cols = np.where(sea[..., None], sea_col, cols)
    img = np.clip(cols, 0, 1).astype(np.float32)
    tr, texlist = sc.structure_tris()
    if tr is not None:
        rasterize_top(img, tr, texlist, extent)
    im = Image.fromarray(np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8), 'RGB')
    dr = ImageDraw.Draw(im)
    f_t = font(22, True); f_l = font(17, True); f_m = font(13, True); f_s = font(12)
    for name, px, pz, rad in kt.POIS:
        sx = (px + extent) / (2 * extent) * Wt
        sy = (pz + extent) / (2 * extent) * Ht
        tw = dr.textlength(name, font=f_l)
        ly = sy - 30
        dr.line([sx, sy, sx, ly + 10], fill=(20, 28, 36), width=2)
        dr.ellipse([sx - 4, sy - 4, sx + 4, sy + 4], fill=(255, 255, 255), outline=(20, 28, 36))
        dr.rectangle([sx - tw / 2 - 6, ly - 11, sx + tw / 2 + 6, ly + 11], fill=(255, 255, 255), outline=(30, 40, 50))
        dr.text((sx - tw / 2, ly - 9), name, fill=(14, 22, 30), font=f_l)
    for name, px, pz, rad in kt.MINOR:
        sx = (px + extent) / (2 * extent) * Wt
        sy = (pz + extent) / (2 * extent) * Ht
        label = name + ' (minor)'
        tw = dr.textlength(label, font=f_s)
        ly = sy - 22
        dr.line([sx, sy, sx, ly + 8], fill=(70, 80, 90), width=1)
        dr.ellipse([sx - 3, sy - 3, sx + 3, sy + 3], fill=(245, 246, 248), outline=(70, 80, 90))
        dr.rectangle([sx - tw / 2 - 4, ly - 8, sx + tw / 2 + 4, ly + 8], fill=(245, 246, 248))
        dr.text((sx - tw / 2, ly - 7), label, fill=(70, 80, 90), font=f_s)
    legend = [('Blue-House', (0.20, 0.46, 0.86)), ('L-House', (0.55, 0.36, 0.20)), ('Stilt-House', (0.62, 0.50, 0.36)), ('Courtyard-Villa', (0.86, 0.50, 0.28)),
              ('Factory-Hall', (0.45, 0.48, 0.52)), ('Warehouse', (0.62, 0.66, 0.70)), ('Shed', (0.78, 0.60, 0.42)), ('Tower', (0.80, 0.42, 0.30)),
              ('Tank', (0.68, 0.72, 0.75)), ('Container', (0.75, 0.28, 0.2)), ('Low-Wall', (0.62, 0.6, 0.56)),
              ('Townhouse', (0.88, 0.80, 0.66)), ('Corner-Shop', (0.30, 0.56, 0.82)), ('Apartment-Block', (0.72, 0.68, 0.60)),
              ('Square-Hut', (0.86, 0.72, 0.52)), ('Two-Tone-Villa', (0.96, 0.84, 0.66)), ('Tower-Block', (0.58, 0.60, 0.66)),
              ('Tin-Shed', (0.62, 0.70, 0.72)), ('Clock-Tower', (0.80, 0.32, 0.24)), ('Grand-Mansion', (0.94, 0.66, 0.34))]
    rows_legend = (len(legend) + 2) // 3
    lx, ly = 18, Ht - 20 - 22 * rows_legend - 10
    dr.rectangle([lx - 6, ly - 8, lx + 470, ly + 4 + 22 * rows_legend + 6], fill=(255, 255, 255), outline=(180, 190, 200))
    for i, (nm, c) in enumerate(legend):
        dr.rectangle([lx + (i % 3) * 155, ly + (i // 3) * 22, lx + (i % 3) * 155 + 11, ly + (i // 3) * 22 + 11], fill=tuple(int(v * 255) for v in c), outline=(40, 40, 40))
        dr.text((lx + (i % 3) * 155 + 16, ly + (i // 3) * 22 - 2), nm, fill=(20, 28, 36), font=f_s)
    title = 'Kestrel Cay - actual placements (%d structures, 9 POIs + 5 minor clusters, %d detail props) with textures' % (len(sc.placements), sum(1 for e in sc.scatter if e['type'] not in ('tree', 'rock')))
    tw = dr.textlength(title, font=f_t)
    dr.rectangle([(Wt - tw) / 2 - 8, 8, (Wt + tw) / 2 + 8, 38], fill=(255, 255, 255))
    dr.text(((Wt - tw) / 2, 11), title, fill=(14, 22, 30), font=f_t)
    im.save(out_path, optimize=True)
    return im

def rasterize_top(img, tr, texlist, extent):
    Hh, Ww = img.shape[:2]
    pos = tr['pos']; uv = tr['uv']; col = tr['col']; tex = tr['tex']
    V = pos.reshape(-1, 3)
    scr = np.empty((len(V), 3), dtype=np.float64)
    scr[:, 0] = (V[:, 0] + extent) / (2 * extent) * Ww
    scr[:, 1] = (V[:, 2] + extent) / (2 * extent) * Hh
    scr[:, 2] = V[:, 1]
    S = scr.reshape(-1, 3, 3)
    sx = S[:, :, 0]; sy = S[:, :, 1]; sd = S[:, :, 2]
    e1 = pos[:, 1] - pos[:, 0]; e2 = pos[:, 2] - pos[:, 0]
    nrm = np.cross(e1, e2); ln = np.linalg.norm(nrm, axis=1, keepdims=True); ln[ln < 1e-9] = 1; nrm /= ln
    nrm = np.where(nrm[:, 1:2] < 0, -nrm, nrm)
    lit = 0.78 + 0.42 * np.clip((nrm * SUN).sum(axis=1), 0, 1) + 0.08 * np.clip(nrm[:, 1], 0, 1)
    minx = np.floor(sx.min(axis=1)).astype(int); maxx = np.ceil(sx.max(axis=1)).astype(int)
    miny = np.floor(sy.min(axis=1)).astype(int); maxy = np.ceil(sy.max(axis=1)).astype(int)
    keep = (maxx > 0) & (minx < Ww) & (maxy > 0) & (miny < Hh)
    area = np.abs((sx[:, 1] - sx[:, 0]) * (sy[:, 2] - sy[:, 0]) - (sx[:, 2] - sx[:, 0]) * (sy[:, 1] - sy[:, 0])) * 0.5
    keep &= (area > 0.35)
    idxs = np.nonzero(keep)[0]
    depth_buf = np.full((Hh, Ww), -1e30, dtype=np.float32)
    for t in idxs:
        x0 = max(0, minx[t]); x1 = min(Ww - 1, maxx[t]); y0 = max(0, miny[t]); y1 = min(Hh - 1, maxy[t])
        if x1 < x0 or y1 < y0:
            continue
        ax, ay = sx[t, 0], sy[t, 0]; bx, by = sx[t, 1], sy[t, 1]; cx_, cy_ = sx[t, 2], sy[t, 2]
        den = (by - cy_) * (ax - cx_) + (cx_ - bx) * (ay - cy_)
        if abs(den) < 1e-9:
            continue
        xs = np.arange(x0, x1 + 1) + 0.5; ys = np.arange(y0, y1 + 1) + 0.5
        Xg, Yg = np.meshgrid(xs, ys)
        wa = ((by - cy_) * (Xg - cx_) + (cx_ - bx) * (Yg - cy_)) / den
        wb = ((cy_ - ay) * (Xg - cx_) + (ax - cx_) * (Yg - cy_)) / den
        wc = 1 - wa - wb
        mask = (wa >= -1e-6) & (wb >= -1e-6) & (wc >= -1e-6)
        if not mask.any():
            continue
        dep = wa * sd[t, 0] + wb * sd[t, 1] + wc * sd[t, 2]
        sub = depth_buf[y0:y1 + 1, x0:x1 + 1]
        mask &= dep > sub
        if not mask.any():
            continue
        sub[mask] = dep[mask]
        ti = tex[t]
        if ti >= 0 and len(texlist) > ti:
            tx = texlist[ti]; th, tw = tx.shape[:2]
            uu = wa * uv[t, 0, 0] + wb * uv[t, 1, 0] + wc * uv[t, 2, 0]
            vv = wa * uv[t, 0, 1] + wb * uv[t, 1, 1] + wc * uv[t, 2, 1]
            ix = (np.floor((uu % 1.0) * tw).astype(int)) % tw
            iy = (np.floor(((1.0 - vv) % 1.0) * th).astype(int)) % th
            c = tx[iy, ix] * col[t]
        else:
            c = np.broadcast_to(col[t], (y1 - y0 + 1, x1 - x0 + 1, 3)).astype(np.float32)
        c = c * lit[t]
        img[y0:y1 + 1, x0:x1 + 1][mask] = np.clip(c[mask], 0, 1)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--out', default='editor/models/kestrel-preview')
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    root = Path(args.root).resolve()
    out = root / args.out
    out.mkdir(parents=True, exist_ok=True)
    sc = Scene(root)
    views = {
        'hill': dict(eye=(16.0, 27.0, -88.0), target=(0.0, 10.0, -6.0), max_dist=320.0, caption='Kestrel Cay - Kestrel Hill and the Grand Mansion (textured build, real placements + GLBs)'),
        'harbor-grid': dict(eye=(556.0, 24.0, 4.0), target=(608.0, 4.0, 76.0), max_dist=240.0, caption='Kestrel Cay - Harbor Grid cluster (textured build, real placements + GLBs)'),
        'old-market': dict(eye=(-238.0, 13.0, 0.0), target=(-196.0, 4.0, 44.0), max_dist=200.0, caption='Kestrel Cay - Old Market (textured build, real placements + GLBs)'),
        'clock-tower': dict(eye=(-354.0, 15.0, 282.0), target=(-319.0, 9.0, 332.0), max_dist=220.0, caption='Kestrel Cay - Clock Tower town (textured build, real placements + GLBs)'),
    }
    for name, v in views.items():
        if args.only and args.only != name:
            continue
        gh = float(kt.height(v['target'][0], v['target'][2]))
        eye = (v['eye'][0], gh + v['eye'][1], v['eye'][2])
        tgt = (v['target'][0], gh + v['target'][1], v['target'][2])
        im = render_perspective(sc, eye, tgt, out / f'kestrel-cay-{name}.png', v['caption'], max_dist=v.get('max_dist', 200.0))
        print('rendered', name, im.size, 'ground', round(gh, 2))
    if not args.only or args.only == 'topdown':
        im = render_topdown(sc, out / 'kestrel-cay-topdown.png')
        print('rendered topdown', im.size)

if __name__ == '__main__':
    main()
