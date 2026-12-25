import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import *
import openvdb


def turn(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return ry @ rx @ rz


class Field:
    def __init__(self, lo, hi, voxel):
        self.lo = np.array(lo, 'f4')
        self.voxel = voxel
        self.n = tuple(int(math.ceil((b - a) / voxel)) + 1 for a, b in zip(lo, hi))
        self.axes = [self.lo[i] + np.arange(self.n[i], dtype='f4') * voxel for i in range(3)]
        self.d = np.full(self.n, 0.25, 'f4')
        self.frame = (np.eye(3), np.zeros(3), 1.0)

    def at(self, origin=(0, 0, 0), rot=None, scale=1.0):
        self.frame = (np.eye(3) if rot is None else rot, np.array(origin, float), scale)
        return self

    def _window(self, center, reach):
        s = []
        for i in range(3):
            a = max(0, int((center[i] - reach - self.lo[i]) / self.voxel))
            b = min(self.n[i], int((center[i] + reach - self.lo[i]) / self.voxel) + 2)
            if b <= a:
                return None
            s.append(slice(a, b))
        return tuple(s)

    def _local(self, s, side):
        rot, origin, scale = self.frame
        x, y, z = np.meshgrid(*(self.axes[i][s[i]] for i in range(3)), indexing='ij', sparse=True)
        x, y, z = x - origin[0], y - origin[1], z - origin[2]
        r = rot
        px = (r[0, 0] * x + r[1, 0] * y + r[2, 0] * z) / scale
        py = (r[0, 1] * x + r[1, 1] * y + r[2, 1] * z) / scale
        pz = (r[0, 2] * x + r[1, 2] * y + r[2, 2] * z) / scale
        return px * side, py, pz

    def _world(self, c):
        rot, origin, scale = self.frame
        return rot @ (np.array(c, float) * scale) + origin

    def _apply(self, center, reach, fn, k, mirror, op):
        scale = self.frame[2]
        for side in (1, -1) if mirror else (1,):
            c = self._world((center[0] * side, center[1], center[2]))
            s = self._window(c, (reach + k * 2.2 + 0.02) * scale + self.voxel * 4)
            if not s:
                continue
            d = (fn(*self._local(s, side)) * scale).astype('f4')
            kk = max(k * scale, 1e-5)
            a = self.d[s]
            if op == 'add':
                h = np.maximum(kk - np.abs(a - d), 0) / kk
                self.d[s] = np.minimum(a, d) - h * h * kk * 0.25
            elif op == 'cut':
                h = np.maximum(kk - np.abs(a + d), 0) / kk
                self.d[s] = np.maximum(a, -d) + h * h * kk * 0.25
            else:
                h = np.maximum(kk - np.abs(a - d), 0) / kk
                self.d[s] = np.maximum(a, d) + h * h * kk * 0.25
        return self

    def ell(self, c, r, k=0.02, mirror=False, rot=None, op='add'):
        c, r = np.array(c, float), np.array(r, float)

        def fn(x, y, z):
            x, y, z = x - c[0], y - c[1], z - c[2]
            if rot is not None:
                x, y, z = (rot[0, i] * x + rot[1, i] * y + rot[2, i] * z for i in range(3))
            k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
            k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
        return self._apply(c, float(r.max()), fn, k, mirror, op)

    def cone(self, a, b, ra, rb, k=0.02, mirror=False, op='add', squash=None):
        a, b = np.array(a, float), np.array(b, float)
        ba = b - a
        l2 = float(ba @ ba)

        def fn(x, y, z):
            px, py, pz = x - a[0], y - a[1], z - a[2]
            h = np.clip((px * ba[0] + py * ba[1] + pz * ba[2]) / l2, 0, 1)
            dx, dy, dz = px - ba[0] * h, py - ba[1] * h, pz - ba[2] * h
            if squash:
                dx, dy, dz = dx / squash[0], dy / squash[1], dz / squash[2]
            return np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)
        return self._apply((a + b) / 2, math.sqrt(l2) / 2 + max(ra, rb) * (max(squash) if squash else 1), fn, k, mirror, op)

    def chain(self, points, radii, k=0.01, mirror=False, op='add'):
        for i in range(len(points) - 1):
            self.cone(points[i], points[i + 1], radii[i], radii[i + 1], k, mirror, op)
        return self

    def box(self, c, half, round_=0.01, k=0.02, mirror=False, rot=None, op='add'):
        c, half = np.array(c, float), np.array(half, float)

        def fn(x, y, z):
            x, y, z = x - c[0], y - c[1], z - c[2]
            if rot is not None:
                x, y, z = (rot[0, i] * x + rot[1, i] * y + rot[2, i] * z for i in range(3))
            qx, qy, qz = np.abs(x) - half[0] + round_, np.abs(y) - half[1] + round_, np.abs(z) - half[2] + round_
            out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
            return out + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - round_
        return self._apply(c, float(np.linalg.norm(half)), fn, k, mirror, op)

    def value(self, p):
        q = (np.array(p, float) - self.lo) / self.voxel
        i = np.clip(np.floor(q).astype(int), 0, np.array(self.n) - 2)
        f = q - i
        c = self.d[i[0]:i[0] + 2, i[1]:i[1] + 2, i[2]:i[2] + 2]
        for t in f[::-1]:
            c = c[..., 0] * (1 - t) + c[..., 1] * t
        return float(c)

    def snap(self, point, depth=0.0, rounds=12):
        rot, origin, scale = self.frame
        p = self._world(point)
        h = self.voxel
        for _ in range(rounds):
            g = np.array([(self.value(p + e) - self.value(p - e)) for e in np.eye(3) * h]) / (2 * h)
            p = p - g / max(float(g @ g), 0.2) * (self.value(p) + depth) * 0.8
        return tuple(rot.T @ (p - origin) / scale)

    def noise(self, amount, scale, octaves=3, seed=1):
        rng = np.random.default_rng(seed)
        total = np.zeros(self.n, 'f4')
        amp = 1.0
        for _ in range(octaves):
            dims = [max(3, int(self.n[i] * self.voxel / scale) + 3) for i in range(3)]
            g = rng.random(dims).astype('f4') - 0.5
            total += amp * _resize(g, self.n)
            scale /= 2
            amp *= 0.5
        self.d += total * amount
        return self

    def mesh(self, name, m, angle=None):
        band = self.voxel * 3
        g = openvdb.FloatGrid(float(band))
        g.copyFromArray(np.clip(self.d, -band, band).astype('f4'))
        pts, tris, quads = g.convertToPolygons(0.0, 0.0)
        co = pts * self.voxel + self.lo
        co = np.stack([co[:, 0], -co[:, 2], co[:, 1]], 1).astype('f4')
        q = np.asarray(quads, 'i4')
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(co))
        me.vertices.foreach_set('co', co.ravel())
        me.loops.add(len(q) * 4)
        me.loops.foreach_set('vertex_index', q.ravel())
        me.polygons.add(len(q))
        me.polygons.foreach_set('loop_start', np.arange(len(q), dtype='i4') * 4)
        me.update(calc_edges=True)
        me.validate()
        o = kit.obj(name, me, m, angle=None)
        outward(o)
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.update()
        return o


def _resize(g, n):
    for axis in range(3):
        m = g.shape[axis]
        x = np.linspace(0, m - 1.001, n[axis])
        i = x.astype('i4')
        f = (x - i).astype('f4')
        f = f * f * (3 - 2 * f)
        shape = [1, 1, 1]
        shape[axis] = -1
        g = np.take(g, i, axis) * (1 - f.reshape(shape)) + np.take(g, np.minimum(i + 1, m - 1), axis) * f.reshape(shape)
    return g


def relax(o, rounds=2, factor=0.5):
    modifier(o, 'SMOOTH', factor=factor, iterations=rounds)
    apply(o)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o


def wrap(high, voxel, reach, shrink, tris, name):
    from mathutils.bvhtree import BVHTree
    lo, hi = bounds([high])
    f = Field(lo - reach * 2.5, hi + reach * 2.5, voxel)
    bm = bmesh.new()
    bm.from_mesh(high.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    find = tree.find_nearest
    d = f.d
    xs, ys, zs = f.axes
    far = reach * 3
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            for k, z in enumerate(zs):
                hit = find((x, -z, y), far)
                d[i, j, k] = (hit[3] if hit[0] is not None else far) - reach
    o = relax(f.mesh(name, high.data.materials[0]), 2)
    o.data.update()
    me = o.data
    nor = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('normal', nor)
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_set('co', co - nor * shrink)
    me.update()
    decimate(o, tris)
    return o


def wrapped(id, name, meta, voxel, reach, shrink, tris, extrude, density=1.0, sharp=50, **kw):
    low, high = scan(name, tris=10 ** 7, cull=False, **kw)
    bpy.data.objects.remove(low)
    shell = wrap(high, voxel, reach, shrink, tris, id)
    lap('wrap')
    return Item(id, shell, high, uv='smart', extrude=extrude, density=density, sharp=sharp, **meta)
