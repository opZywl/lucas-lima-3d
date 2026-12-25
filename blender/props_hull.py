import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *


class Hull:
    def __init__(self, length, beam, plan, sheer, keel, rake, stern_rake, full):
        self.L, self.B, self.rake, self.stern = length, beam, rake, stern_rake
        self.tables = dict(plan=plan, sheer=sheer, keel=keel, full=full)

    def at(self, key, t):
        table = np.array(self.tables[key], float)
        fine = np.array(catmull(table, 8))
        return float(np.interp(t, fine[:, 0], fine[:, 1]))

    def point(self, t, v, off=0.0, side=1):
        p = self._raw(t, v)
        if off:
            e = 0.004
            dt = self._raw(min(1, t + e), v) - self._raw(max(0, t - e), v)
            dv = self._raw(t, min(1, v + e)) - self._raw(t, max(0, v - e))
            n = np.cross(dt, dv)
            n /= max(np.linalg.norm(n), 1e-9)
            if n[0] < 0 or (abs(n[0]) < 0.05 and n[1] > 0):
                n = -n
            p = p + n * off
            p[0] = max(p[0], 0.0)
        return np.array([p[0] * side, p[1], p[2]])

    def _raw(self, t, v):
        b, s, k, e = self.B * self.at('plan', t), self.at('sheer', t), self.at('keel', t), self.at('full', t)
        a = v * math.pi / 2
        x = b * (e * math.sin(a) ** 0.78 + (1 - e) * v ** 1.1)
        y = k + (s - k) * (e * (1 - math.cos(a)) ** 1.05 + (1 - e) * v ** 1.12)
        z = -self.L / 2 + self.L * t + self.rake * (1 - v) ** 1.4 * (1 - t) ** 3 + self.stern * v * t ** 6
        return np.array([x, y, z])

    def strake(self, ts, v0, v1, m, side, lap=0.012, rows=1, inner=0.0):
        pts, uvs = [], []
        for t in ts:
            low, high = self.point(t, v0, inner, side), self.point(t, v1, inner, side)
            row = [low] if lap else []
            row.append(self.point(t, v0, inner + lap, side))
            for q in range(1, rows):
                row.append(self.point(t, v0 + (v1 - v0) * q / rows, inner + lap * (1 - q / rows), side))
            row.append(high)
            pts.append(row)
        p = np.array(pts)
        us = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, -1], axis=0), axis=1))])
        vs = np.cumsum(np.concatenate([np.zeros((len(ts), 1)), np.linalg.norm(np.diff(p, axis=1), axis=2)], 1), axis=1)
        shift = random.uniform(0, 4), random.uniform(0, 4)
        uvs = [[(us[i] + shift[0], vs[i, j] + shift[1]) for j in range(p.shape[1])] for i in range(len(ts))]
        o = grid(p, m, uvs=uvs, angle=50)
        want = 1 if inner >= 0 else -1
        total = sum(f.normal.x * (1 if side > 0 else -1) * f.area - f.normal.z * f.area * 0.6 for f in o.data.polygons)
        if total * want < 0:
            flip(o)
        return chunk(o, 1.4)

    def edge(self, ts, v, side, out=0.0, up=0.0):
        return [tuple(self.point(t, v, out, side) + np.array([0, up, 0])) for t in ts]


def transom(hull, m, thick, v_top=1.0, rise=0.0, rows=8):
    pts = []
    vs = np.linspace(0, v_top, rows)
    right = [hull.point(1.0, v, 0.0, 1) for v in vs]
    left = [hull.point(1.0, v, 0.0, -1) for v in vs][::-1]
    top = [np.array([0, right[-1][1] + rise, right[-1][2]])]
    ring = right + top + left[:-1]
    bm = bmesh.new()
    a = [bm.verts.new(P(*(p + np.array([0, 0, 0.004])))) for p in ring]
    b = [bm.verts.new(P(*(p - np.array([0, 0, thick])))) for p in ring]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    n = len(ring)
    for i in range(n):
        bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    o = kit.from_bm('transom', bm, m, angle=30)
    return grain(o, 0)


def rib_bar(path, width, height, m):
    p = np.array(path, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    side = np.array([0, 0, 1.0]) if np.ptp(p[:, 2]) < 0.35 * np.ptp(p[:, 0]) + 1e-6 or np.ptp(p[:, 0]) > np.ptp(p[:, 2]) else np.array([1.0, 0, 0])
    up = np.cross(t, side)
    up /= np.linalg.norm(up, axis=1, keepdims=True)
    pts = np.stack([p + side * a * width / 2 + up * b * height / 2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    v = [0, width, width + height, 2 * width + height, 2 * (width + height)]
    k = random.uniform(0, 5)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new('UVMap')
    rows = [[bm.verts.new(P(*q)) for q in r] for r in pts]
    for i in range(len(rows) - 1):
        for j in range(4):
            f = bm.faces.new((rows[i][j], rows[i][(j + 1) % 4], rows[i + 1][(j + 1) % 4], rows[i + 1][j]))
            for loop, q in zip(f.loops, ((s[i], v[j]), (s[i], v[j + 1]), (s[i + 1], v[j + 1]), (s[i + 1], v[j]))):
                loop[layer].uv = (q[0] + k, q[1] + k)
    for r in (rows[0][::-1], rows[-1]):
        f = bm.faces.new(r)
        for loop, q in zip(f.loops, ((0, 0), (width, 0), (width, height), (0, height))):
            loop[layer].uv = (q[0] + k, q[1] + k)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return lay(kit.from_bm('rib', bm, m, uv=False, angle=40))


def oar(at, yaw, m, tip):
    L = 2.15
    parts = [chunk(pipe([(0, 0, z) for z in (-1.10, -0.95, -0.4, 0.15, 0.62)], 0.019, m, 8, radii=[0.0145, 0.0165, 0.0205, 0.0205, 0.017]), 1.2)]
    zs = np.array([0.58, 0.68, 0.80, 0.94, 1.03, 1.05])
    ws = np.array([0.017, 0.045, 0.064, 0.070, 0.066, 0.052])
    th = np.array([0.016, 0.0115, 0.0085, 0.0065, 0.0055, 0.004])
    prof = [(1, 0), (0.5, 0.9), (0, 1), (-0.5, 0.9), (-1, 0), (-0.5, -0.9), (0, -1), (0.5, -0.9)]
    pts = [[(x * w, y * t, z) for x, y in prof] for z, w, t in zip(zs, ws, th)]
    parts.append(outward(grid(pts, tip, closed_v=True, angle=60)))
    parts.append(outward(grid([[(x * ws[-1] * s, y * th[-1] * s, zs[-1]) for x, y in prof] for s in (1, 0.02)], tip, closed_v=True)))
    return [place(o, at, yaw=yaw, pitch=0.02) for o in parts]


def tyre(at, r, m, line_, side):
    prof = [(r * 0.62, -0.062), (r * 0.74, -0.078), (r * 0.93, -0.072), (r, -0.045), (r, 0.045), (r * 0.93, 0.072), (r * 0.74, 0.078), (r * 0.62, 0.062), (r * 0.70, 0.030), (r * 0.70, -0.030)]
    o = lathe(prof + prof[:1], m=m, seg=20)
    place(o, at, roll=math.pi / 2)
    rope_ = pipe([(at[0], at[1] + r * 0.66, at[2]), (at[0] - side * 0.015, at[1] + r * 1.3, at[2]), (at[0] - side * 0.05, at[1] + r * 1.3 + 0.18, at[2])], 0.010, line_, 5)
    return [o, rope_]
