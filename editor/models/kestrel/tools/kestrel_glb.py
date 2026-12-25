import json, struct, math

class Glb:

    def __init__(self, name):
        self.name = name
        self.parts = {}
        self.windows = []
        self.mats = {}
        self.tris = 0

    def mat(self, name, color, roughness=0.85, metalness=0.0):
        self.mats[name] = {'color': list(color), 'roughness': roughness, 'metalness': metalness}
        return name

    def _p(self, mat):
        if mat not in self.parts:
            self.parts[mat] = {'pos': [], 'nrm': [], 'uv': [], 'idx': []}
        return self.parts[mat]

    def tri(self, mat, p0, p1, p2, uv0=None, uv1=None, uv2=None, tile=2.5):
        p = self._p(mat)
        a, b, c = (p0, p1, p2)
        ux, uy, uz = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        vx, vy, vz = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
        nx, ny, nz = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = (nx / ln, ny / ln, nz / ln)
        base = len(p['pos']) // 3
        for pt, uv in ((a, uv0), (b, uv1), (c, uv2)):
            p['pos'] += [round(pt[0], 4), round(pt[1], 4), round(pt[2], 4)]
            p['nrm'] += [round(nx, 4), round(ny, 4), round(nz, 4)]
            if uv is None:
                uv = (pt[0] / tile + pt[2] / tile, pt[1] / tile)
            p['uv'] += [round(uv[0], 4), round(uv[1], 4)]
        p['idx'] += [base, base + 1, base + 2]
        self.tris += 1

    def quad(self, mat, a, b, c, d, tile=2.5):
        self.tri(mat, a, b, c, tile=tile)
        self.tri(mat, a, c, d, tile=tile)

    def box(self, mat, x0, y0, z0, x1, y1, z1, tile=2.5):
        if x1 < x0:
            x0, x1 = (x1, x0)
        if y1 < y0:
            y0, y1 = (y1, y0)
        if z1 < z0:
            z0, z1 = (z1, z0)
        if x1 - x0 < 0.0001 or y1 - y0 < 0.0001 or z1 - z0 < 0.0001:
            return
        P = lambda x, y, z: (x, y, z)
        self._face(mat, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], tile, 'z')
        self._face(mat, [(x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (x0, y0, z0)], tile, 'z')
        self._face(mat, [(x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0)], tile, 'x')
        self._face(mat, [(x0, y0, z1), (x0, y0, z0), (x1, y0, z0), (x1, y0, z1)], tile, 'x')
        self._face(mat, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], tile, 'x')
        self._face(mat, [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], tile, 'x')

    def _face(self, mat, pts, tile, horiz):
        p = self._p(mat)
        a, b, c, d = pts
        ux, uy, uz = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        vx, vy, vz = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
        nx, ny, nz = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = (nx / ln, ny / ln, nz / ln)
        base = len(p['pos']) // 3
        for pt in pts:
            p['pos'] += [round(pt[0], 4), round(pt[1], 4), round(pt[2], 4)]
            p['nrm'] += [round(nx, 4), round(ny, 4), round(nz, 4)]
            if abs(ny) > 0.7:
                u, v = (pt[0] / tile, pt[2] / tile)
            elif horiz == 'z':
                u, v = (pt[2] / tile, pt[1] / tile)
            else:
                u, v = (pt[0] / tile, pt[1] / tile)
            p['uv'] += [round(u, 4), round(v, 4)]
        p['idx'] += [base, base + 1, base + 2, base, base + 2, base + 3]
        self.tris += 2

    def wall_x(self, mat, z, x0, x1, y0, y1, thick, openings=None, tile=2.5):
        openings = sorted(openings or [], key=lambda o: o[0])
        cur = x0
        for xc, w, yl, yh, iswin in openings:
            a, b = (xc - w / 2, xc + w / 2)
            if a > cur + 0.0001:
                self.box(mat, cur, y0, z - thick / 2, a, y1, z + thick / 2, tile)
            if yl > y0 + 0.0001:
                self.box(mat, a, y0, z - thick / 2, b, yl, z + thick / 2, tile)
            if yh < y1 - 0.0001:
                self.box(mat, a, yh, z - thick / 2, b, y1, z + thick / 2, tile)
            if iswin and yl > 0.2:
                self.windows.append(['z', round(z, 3), round(xc, 3), round(yl, 3), round(yh, 3)])
            cur = b
        if cur < x1 - 0.0001:
            self.box(mat, cur, y0, z - thick / 2, x1, y1, z + thick / 2, tile)

    def wall_z(self, mat, x, z0, z1, y0, y1, thick, openings=None, tile=2.5):
        openings = sorted(openings or [], key=lambda o: o[0])
        cur = z0
        for zc, w, yl, yh, iswin in openings:
            a, b = (zc - w / 2, zc + w / 2)
            if a > cur + 0.0001:
                self.box(mat, x - thick / 2, y0, cur, x + thick / 2, y1, a, tile)
            if yl > y0 + 0.0001:
                self.box(mat, x - thick / 2, y0, a, x + thick / 2, yl, b, tile)
            if yh < y1 - 0.0001:
                self.box(mat, x - thick / 2, yh, a, x + thick / 2, y1, b, tile)
            if iswin and yl > 0.2:
                self.windows.append(['x', round(x, 3), round(zc, 3), round(yl, 3), round(yh, 3)])
            cur = b
        if cur < z1 - 0.0001:
            self.box(mat, x - thick / 2, y0, cur, x + thick / 2, y1, z1, tile)

    def gable_x(self, mat, x0, x1, z0, z1, y_eave, y_ridge, tile=2.0):
        zm = (z0 + z1) / 2
        self.quad(mat, (x0, y_eave, z0), (x0, y_ridge, zm), (x1, y_ridge, zm), (x1, y_eave, z0), tile)
        self.quad(mat, (x1, y_eave, z1), (x1, y_ridge, zm), (x0, y_ridge, zm), (x0, y_eave, z1), tile)

    def gable_z(self, mat, z0, z1, x0, x1, y_eave, y_ridge, tile=2.0):
        xm = (x0 + x1) / 2
        self.quad(mat, (x0, y_eave, z1), (xm, y_ridge, z1), (xm, y_ridge, z0), (x0, y_eave, z0), tile)
        self.quad(mat, (x1, y_eave, z0), (xm, y_ridge, z0), (xm, y_ridge, z1), (x1, y_eave, z1), tile)

    def stairs(self, mat, x0, z0, x1, z1, y0, y1, steps, tile=2.5):
        dx, dz = (x1 - x0, z1 - z0)
        h = (y1 - y0) / steps
        for i in range(steps):
            t0, t1 = (i / steps, (i + 1) / steps)
            ax, az = (x0 + dx * t0, z0 + dz * t0)
            bx, bz = (x0 + dx * t1, z0 + dz * t1)
            self.box(mat, min(ax, bx) - 0.0, y0, min(az, bz), max(ax, bx), y0 + h * (i + 1), max(az, bz), tile)

    def cylinder(self, mat, cx, cz, y0, y1, r, sides=10, tile=2.5):
        for i in range(sides):
            a0 = 2 * math.pi * i / sides
            a1 = 2 * math.pi * (i + 1) / sides
            p0 = (cx + r * math.cos(a0), y0, cz + r * math.sin(a0))
            p1 = (cx + r * math.cos(a1), y0, cz + r * math.sin(a1))
            p2 = (cx + r * math.cos(a1), y1, cz + r * math.sin(a1))
            p3 = (cx + r * math.cos(a0), y1, cz + r * math.sin(a0))
            self.quad(mat, p0, p1, p2, p3, tile)
            c = (cx, y1, cz)
            self.tri(mat, c, p3, p2, uv0=(cx / tile, cz / tile), uv1=(p3[0] / tile, p3[2] / tile), uv2=(p2[0] / tile, p2[2] / tile))

    def write(self, path):
        bin_data = bytearray()
        views = []
        accessors = []

        def add_view(buf, target=None):
            while len(bin_data) % 4:
                bin_data.append(0)
            off = len(bin_data)
            bin_data.extend(buf)
            v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(buf)}
            if target:
                v['target'] = target
            views.append(v)
            return len(views) - 1
        mats = []
        mat_index = {}
        for name in self.parts:
            m = self.mats.get(name, {'color': [0.8, 0.8, 0.8], 'roughness': 0.85, 'metalness': 0})
            mat_index[name] = len(mats)
            mats.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [round(m['color'][0], 4), round(m['color'][1], 4), round(m['color'][2], 4), 1], 'metallicFactor': m.get('metalness', 0), 'roughnessFactor': m['roughness']}})
        prims = []
        for name, p in self.parts.items():
            if not p['idx']:
                continue
            pos = p['pos']
            nrm = p['nrm']
            uv = p['uv']
            idx = p['idx']
            pv = add_view(struct.pack('<%df' % len(pos), *pos), 34962)
            nv = add_view(struct.pack('<%df' % len(nrm), *nrm), 34962)
            uv_v = add_view(struct.pack('<%df' % len(uv), *uv), 34962)
            nvtx = len(pos) // 3
            if nvtx < 65536:
                iv = add_view(struct.pack('<%dH' % len(idx), *idx), 34963)
                comp = 5123
            else:
                iv = add_view(struct.pack('<%dI' % len(idx), *idx), 34963)
                comp = 5125
            pa = len(accessors)
            accessors.append({'bufferView': pv, 'componentType': 5126, 'count': nvtx, 'type': 'VEC3', 'min': [min(pos[0::3]), min(pos[1::3]), min(pos[2::3])], 'max': [max(pos[0::3]), max(pos[1::3]), max(pos[2::3])]})
            na = len(accessors)
            accessors.append({'bufferView': nv, 'componentType': 5126, 'count': nvtx, 'type': 'VEC3'})
            ua = len(accessors)
            accessors.append({'bufferView': uv_v, 'componentType': 5126, 'count': nvtx, 'type': 'VEC2'})
            ia = len(accessors)
            accessors.append({'bufferView': iv, 'componentType': comp, 'count': len(idx), 'type': 'SCALAR'})
            prims.append({'attributes': {'POSITION': pa, 'NORMAL': na, 'TEXCOORD_0': ua}, 'indices': ia, 'material': mat_index[name]})
        doc = {'asset': {'version': '2.0', 'generator': 'pally-kestrel-build'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': self.name, 'mesh': 0}], 'meshes': [{'name': self.name, 'primitives': prims}], 'materials': mats, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_data)}]}
        jb = json.dumps(doc, separators=(',', ':')).encode('utf-8')
        while len(jb) % 4:
            jb += b' '
        while len(bin_data) % 4:
            bin_data.append(0)
        total = 12 + 8 + len(jb) + 8 + len(bin_data)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, total))
            f.write(struct.pack('<II', len(jb), 1313821514))
            f.write(jb)
            f.write(struct.pack('<II', len(bin_data), 5130562))
            f.write(bytes(bin_data))
        return total
