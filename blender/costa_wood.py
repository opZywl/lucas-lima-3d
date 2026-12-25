from contextlib import contextmanager
from mathutils.geometry import tessellate_polygon
from biome import *

UPRIGHT = {'wood_plain', 'bark', 'roof_planks', 'planks_white', 'planks_red', 'planks_blue', 'planks_green', 'planks_yellow', 'planks_striped'}
SEAMED = {'planks_dark': 0.25, 'planks_weathered': 0.286, 'planks_brown': 0.2}


def spin(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])


def unit(v):
    v = np.asarray(v, float)
    return v / max(float(np.linalg.norm(v)), 1e-9)


def curve(points, steps):
    p = np.array(points, float)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = q[i:i + 4]
        for k in range(steps):
            t = k / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def sagging(a, b, sag, steps):
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, steps + 1)[:, None]
    out = a + (b - a) * t
    out[:, 1] -= sag * 4 * (t * (1 - t))[:, 0]
    return out


class Pile:
    def __init__(self, seed=1):
        self.rng = random.Random(seed)
        self.co, self.tri, self.uv, self.mt = [], [], [], []
        self.names, self.n, self.triangles = [], 0, 0
        self.frame = (np.eye(3), np.zeros(3))

    @contextmanager
    def at(self, p=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0, scale=1.0):
        kept = self.frame
        r, o = kept
        size = np.diag(scale) if isinstance(scale, (tuple, list)) else np.eye(3) * scale
        self.frame = (r @ spin(yaw, pitch, roll) @ size, r @ np.array(p, float) + o)
        yield self
        self.frame = kept

    def world(self, p):
        r, o = self.frame
        return tuple(r @ np.array(p, float) + o)

    @property
    def yaw(self):
        r = self.frame[0]
        return math.atan2(r[0, 2], r[2, 2])

    def put(self, m, points, tri, uv):
        if m not in self.names:
            self.names.append(m)
        r, o = self.frame
        points = np.asarray(points, float) @ r.T + o
        tri = np.asarray(tri, 'i4').reshape(-1, 3)
        if np.linalg.det(r) < 0:
            tri = tri[:, ::-1]
            uv = np.asarray(uv, float).reshape(-1, 3, 2)[:, ::-1]
        self.co.append(points)
        self.tri.append(tri + self.n)
        self.uv.append(np.asarray(uv, float).reshape(-1, 3, 2))
        self.mt.append(np.full(len(tri), self.names.index(m), 'i4'))
        self.n += len(points)
        self.triangles += len(tri)

    def _grain(self, m, along, across):
        return np.stack([across, along], -1) if m in UPRIGHT else np.stack([along, across], -1)

    def sheet(self, m, P, flip=False, loop=False, along=1, shift=None, uv=None):
        P = np.asarray(P, float)
        a, b = P.shape[:2]
        if uv is None:
            du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
            row = np.concatenate([P, P[:, :1]], 1) if loop else P
            dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(row, axis=1), axis=2).mean(0))])
            s, t = np.meshgrid(du, dv, indexing='ij')
            sx, sy = shift if shift else (self.rng.uniform(0, 9), self.rng.uniform(0, 9))
            uv = self._grain(m, (t if along else s) + sx, (s if along else t) + sy)
        tri, tex = [], []
        for i in range(a - 1):
            for j in range(b if loop else b - 1):
                k = (j + 1) % b
                q = [i * b + j, i * b + k, (i + 1) * b + k, (i + 1) * b + j]
                w = [uv[i, j], uv[i, j + 1] if loop else uv[i, k], uv[i + 1, j + 1] if loop else uv[i + 1, k], uv[i + 1, j]]
                order = ((0, 1, 2), (0, 2, 3)) if not flip else ((0, 2, 1), (0, 3, 2))
                for o in order:
                    if len({tuple(np.round(P.reshape(-1, 3)[q[x]], 5)) for x in o}) < 3:
                        continue
                    tri.append([q[x] for x in o])
                    tex.append([w[x] for x in o])
        self.put(m, P.reshape(-1, 3), tri, tex)

    def timber(self, m, path, w, h, up=(0, 1, 0), caps=True, soft=0.0, turn=None):
        path = np.asarray(path, float)
        n = len(path)
        w, h = np.broadcast_to(np.asarray(w, float), n), np.broadcast_to(np.asarray(h, float), n)
        rings, length = [], np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        for i in range(n):
            t = unit(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
            side = np.cross(t, up)
            side = unit(side) if np.linalg.norm(side) > 1e-3 else unit(np.cross(t, (0, 0, 1) if abs(t[2]) < 0.9 else (1, 0, 0)))
            top = np.cross(side, t)
            if turn is not None:
                a = turn[i]
                side, top = side * math.cos(a) + top * math.sin(a), top * math.cos(a) - side * math.sin(a)
            x, y = w[i] / 2, h[i] / 2
            c = soft * min(x, y)
            shape = [(-x, -y), (x, -y), (x, y), (-x, y)] if not soft else [(-x + c, -y), (x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c)]
            rings.append([path[i] + side * u + top * v for u, v in shape])
        P = np.array(rings)
        k = P.shape[1]
        seam = SEAMED.get(m)
        start = self.rng.uniform(0, 8)
        tri, tex = [], []
        for j in range(k):
            wide = float(np.linalg.norm(P[0, j] - P[0, (j + 1) % k]))
            if seam and wide < 0.95:
                low = self.rng.randrange(8) * seam
                t0, t1 = low + 0.06 * seam, low + (0.94 if wide > 0.12 else 0.4) * seam
            else:
                t0 = self.rng.uniform(0, 4)
                t1 = t0 + wide
            for i in range(n - 1):
                q = (i * k + j, (i + 1) * k + j, (i + 1) * k + (j + 1) % k, i * k + (j + 1) % k)
                e = self._grain(m, np.array([length[i], length[i + 1], length[i + 1], length[i]]) + start, np.array([t0, t0, t1, t1]))
                tri += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
                tex += [(e[0], e[1], e[2]), (e[0], e[2], e[3])]
        self.put(m, P.reshape(-1, 3), tri, tex)
        if caps:
            for i, back in ((0, False), (n - 1, True)):
                ring = P[i]
                flat = np.array([[(p - ring[0]) @ unit(ring[1] - ring[0]), (p - ring[0]) @ unit(np.cross(np.cross(ring[1] - ring[0], ring[2] - ring[0]), ring[1] - ring[0]))] for p in ring]) + self.rng.uniform(0, 3)
                fan = [(0, j, j + 1) if not back else (0, j + 1, j) for j in range(1, k - 1)]
                self.put(m, ring, fan, [[flat[x] for x in f] for f in fan])

    def beam(self, m, a, b, w, h=None, up=(0, 1, 0), taper=1.0, soft=0.0, caps=True):
        h = h or w
        self.timber(m, [a, b], (w, w * taper), (h, h * taper), up, caps, soft)

    def tube(self, m, path, r, seg=6, caps=False):
        path = np.asarray(path, float)
        n = len(path)
        r = np.broadcast_to(np.asarray(r, float), n)
        rings = []
        for i in range(n):
            t = unit(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
            side = unit(np.cross(t, (0, 1, 0))) if abs(t[1]) < 0.95 else np.array([1.0, 0, 0])
            top = np.cross(side, t)
            rings.append([path[i] + (side * math.cos(a) + top * math.sin(a)) * r[i] for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
        P = np.array(rings)
        self.sheet(m, P, loop=True, along=0, flip=True)
        if caps:
            for i, back in ((0, True), (n - 1, False)):
                fan = [(0, j, j + 1) if back else (0, j + 1, j) for j in range(1, seg - 1)]
                flat = [[0.3 * math.cos(a), 0.3 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
                self.put(m, P[i], [f[::-1] for f in fan], [[flat[x] for x in f[::-1]] for f in fan])

    def rope(self, a, b, sag=0.0, r=0.06, seg=4, steps=8, m='rope'):
        self.tube(m, sagging(a, b, sag, steps if sag else 1), r, seg)

    def lathe(self, m, profile, seg=16, wobble=0.0, turn=0.0, oval=1.0):
        rows = []
        for r, y in profile:
            rows.append([(r * math.cos(a) * (1 + self.rng.uniform(-wobble, wobble)), y, r * math.sin(a) * oval * (1 + self.rng.uniform(-wobble, wobble))) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False) + turn])
        self.sheet(m, np.array(rows), loop=True, along=1 if m not in UPRIGHT else 0, flip=profile[-1][1] > profile[0][1])

    def block(self, m, size, at=(0, 0, 0), yaw=0.0, taper=1.0, soft=0.0, cells=1, lids='tb', pitch=0.0, roll=0.0):
        x, y, z = size[0] / 2, size[1], size[2] / 2
        with self.at(at, yaw, pitch, roll):
            c = soft
            ring = [(-x, z), (x, z), (x, -z), (-x, -z)] if not c else [(-x + c, z), (x - c, z), (x, z - c), (x, -z + c), (x - c, -z), (-x + c, -z), (-x, -z + c), (-x, z - c)]
            levels = np.linspace(0, 1, cells + 1) if not c else np.concatenate([np.linspace(0, 1 - c / y, cells + 1), [1]])
            k = len(ring)
            for j in range(k):
                a, b = np.array(ring[j]), np.array(ring[(j + 1) % k])
                rows = []
                for q in levels:
                    s = 1 + (taper - 1) * q
                    if c and q == 1:
                        s *= 1 - c / min(x, z)
                    rows.append([(a[0] * s, y * q, a[1] * s), (b[0] * s, y * q, b[1] * s)])
                self.sheet(m, rows, along=1)
            s = taper * (1 - c / min(x, z)) if c else taper
            if 't' in lids:
                self.plate(m, [(px * s, pz * s) for px, pz in ring], y)
            if 'b' in lids:
                self.plate(m, ring, 0, down=True)

    def plate(self, m, ring, y, down=False):
        ring = [tuple(p) for p in ring]
        tri = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in ring]])
        pts = [(px, y, pz) for px, pz in ring]
        off = self.rng.uniform(0, 5), self.rng.uniform(0, 5)
        out = []
        for a, b, c in tri:
            pa, pb, pc = (np.array(ring[i]) for i in (a, b, c))
            up = (pb[1] - pa[1]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[1] - pa[1]) > 0
            out.append((a, b, c) if up != down else (a, c, b))
        self.put(m, pts, out, [[(ring[i][0] + off[0], ring[i][1] + off[1]) for i in f] for f in out])

    def wall(self, m, outline, z=0.0, thick=0.0, back=False):
        outline = [tuple(p) for p in outline]
        tri = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in outline]])
        off = self.rng.uniform(0, 5), self.rng.uniform(0, 5)
        for depth, turned in ((z, False), (z + thick, True)) if thick else ((z, back),):
            out = []
            for a, b, c in tri:
                pa, pb, pc = (np.array(outline[i]) for i in (a, b, c))
                left = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]) > 0
                out.append((a, c, b) if left != turned else (a, b, c))
            self.put(m, [(x, y, depth) for x, y in outline], out, [[self._grain(m, outline[i][0] + off[0], outline[i][1] + off[1]) for i in f] for f in out])
        if thick:
            n = len(outline)
            area = sum(outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1] for i in range(n))
            loop = outline if area < 0 else outline[::-1]
            for i in range(n):
                a, b = loop[i], loop[(i + 1) % n]
                self.sheet(m, [[(a[0], a[1], z), (b[0], b[1], z)], [(a[0], a[1], z + thick), (b[0], b[1], z + thick)]])

    @property
    def volume(self):
        points, tri = np.concatenate(self.co), np.concatenate(self.tri)
        a, b, c = (points[tri[:, i]] for i in range(3))
        return float((a * np.cross(b, c)).sum() / 6)

    def objects(self, name, angle=38):
        if not self.co:
            return []
        points = np.concatenate(self.co)
        tri, uv, mt = np.concatenate(self.tri), np.concatenate(self.uv), np.concatenate(self.mt)
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(points))
        me.vertices.foreach_set('co', np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1).astype('f4').ravel())
        me.loops.add(len(tri) * 3)
        me.loops.foreach_set('vertex_index', tri.astype('i4').ravel())
        me.polygons.add(len(tri))
        me.polygons.foreach_set('loop_start', np.arange(len(tri), dtype='i4') * 3)
        for m in self.names:
            me.materials.append(mat(m))
        me.polygons.foreach_set('material_index', mt)
        me.uv_layers.new(name='UVMap')
        me.uv_layers[0].data.foreach_set('uv', uv.astype('f4').ravel())
        me.update(calc_edges=True)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return [smooth(o, angle)]
