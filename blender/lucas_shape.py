from contextlib import contextmanager

import biome
import kit
from biome import *
from lucas_slim import Slim

GRAIN = {
    'planks_dark': (2.0, ((0.064, 0.154), (0.167, 0.262), (0.276, 0.372), (0.386, 0.491), (0.505, 0.605), (0.619, 0.716), (0.73, 0.823), (0.95, 1.05))),
    'planks_weathered': (2.0, ((0.128, 0.252), (0.266, 0.397), (0.411, 0.537), (0.551, 0.68), (0.694, 0.829), (0.843, 0.971)))
}
TAU = math.tau
SOFT = 110.0
EMBER = {'bulb_warm': 2.6, 'bulb_red': 1.4, 'screen': 0.8, 'led_white': 1.0, 'led_purple': 1.2, 'led_green': 1.0}


def vec(*p):
    return np.array(p, float)


def unit(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.where(n < 1e-9, 1, n)


def lerp(a, b, t):
    return a + (b - a) * t


def ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def bezier(p0, p1, p2, p3, n=10):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = (np.asarray(p, float) for p in (p0, p1, p2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3


def smooth_path(points, n=4):
    p = np.asarray(points, float)
    if len(p) < 3:
        return p
    e = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def catenary(a, b, sag, n=10):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)[:, None]
    p = a + (b - a) * t
    p[:, 1] -= (4 * sag * t * (1 - t))[:, 0]
    return p


def arc2(cx, cy, r, a0, a1, n=8):
    a = np.radians(np.linspace(a0, a1, n))
    return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


def turn(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return ry @ rx @ rz


def frame(x=0.0, y=0.0, z=0.0, yaw=0.0, pitch=0.0, roll=0.0, scale=1.0):
    m = np.eye(4)
    m[:3, :3] = turn(yaw, pitch, roll) @ np.diag(scale if isinstance(scale, (tuple, list)) else (scale,) * 3)
    m[:3, 3] = (x, y, z)
    return m


def section(w, h, c):
    c = min(c, w * 0.45, h * 0.45)
    a, b = w / 2, h / 2
    return np.array([(a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b)])


def circle(r, n, start=0.0):
    a = np.linspace(0, TAU, n, endpoint=False) + start
    return np.stack([np.cos(a) * r, np.sin(a) * r], 1)


class Clay:
    def __init__(self, seed=1):
        self.rng = random.Random(seed)
        self.xyz, self.loops, self.sizes, self.uv, self.tags, self.names = [], [], [], [], [], []
        self.total = 0
        self.frames = [np.eye(4)]
        self.flips = [False]

    @contextmanager
    def at(self, x=0.0, y=0.0, z=0.0, yaw=0.0, pitch=0.0, roll=0.0, scale=1.0):
        m = self.frames[-1] @ frame(x, y, z, yaw, pitch, roll, scale)
        self.frames.append(m)
        self.flips.append(np.linalg.det(m[:3, :3]) < 0)
        try:
            yield self
        finally:
            self.frames.pop()
            self.flips.pop()

    def world(self, p):
        m = self.frames[-1]
        return np.asarray(p, float) @ m[:3, :3].T + m[:3, 3]

    @property
    def triangles(self):
        return int(sum((s - 2).sum() for s in self.sizes))

    def tag(self, m):
        if m not in self.names:
            self.names.append(m)
        return self.names.index(m)

    def put(self, p):
        p = self.world(np.asarray(p, float).reshape(-1, 3))
        start = self.total
        self.xyz.append(p)
        self.total += len(p)
        return start

    def quads(self, index, uv, m):
        index = np.asarray(index).reshape(-1, 4)
        uv = np.asarray(uv, float).reshape(-1, 4, 2)
        if self.flips[-1]:
            index, uv = index[:, ::-1], uv[:, ::-1]
        self.loops.append(index.ravel())
        self.uv.append(uv.reshape(-1, 2))
        self.sizes.append(np.full(len(index), 4))
        self.tags.append(np.full(len(index), self.tag(m)))

    def ngon(self, index, uv, m):
        index, uv = np.asarray(index), np.asarray(uv, float)
        if self.flips[-1]:
            index, uv = index[::-1], uv[::-1]
        self.loops.append(index)
        self.uv.append(uv)
        self.sizes.append(np.array([len(index)]))
        self.tags.append(np.array([self.tag(m)]))

    def strip(self, m, along, width):
        rng = self.rng
        if m in GRAIN:
            size, rows = GRAIN[m]
            a, b = rng.choice(rows)
            span = (b - a) * size
            if width >= span:
                k = min(width / span, 2.4)
                lo, hi = a, b
            else:
                k = 1.0
                free = (b - a) - width / size
                lo = a + rng.random() * free
                hi = lo + width / size
            u = rng.random() * size + along / k
            v0, v1 = (1 - lo) * size, (1 - hi) * size
            return (u, v0, v1) if rng.random() < 0.5 else (u, v1, v0)
        v = rng.random() * 3
        return rng.random() * 3 + along, v, v + width

    def wrap(self, m, widths, along):
        if m not in GRAIN:
            v = np.r_[0, np.cumsum(widths)]
            return self.rng.random() * 3 + along, v + self.rng.random() * 3
        size, rows = GRAIN[m]
        a, b = self.rng.choice(rows)
        low, high = (1 - b) * size, (1 - a) * size
        room = high - low
        widest = float(max(widths))
        squeeze = max(1.0, widest / room)
        v = [low if self.rng.random() < 0.5 or widest > room * 0.8 else low + self.rng.random() * (room - widest)]
        way = 1
        for w in widths:
            step = w / squeeze
            ahead = high - v[-1] if way > 0 else v[-1] - low
            if ahead < step * 0.55:
                way = -way
                ahead = high - v[-1] if way > 0 else v[-1] - low
            v.append(v[-1] + way * min(step, ahead))
        return self.rng.random() * size + along / min(squeeze, 2.4), np.array(v)

    def loft(self, rings, m, closed=True, caps=(True, True), skip=(), along=None, facing=None, cap_m=None):
        r = np.asarray(rings, float)
        rows, cols = r.shape[:2]
        if along is None:
            step = np.linalg.norm(np.diff(r.mean(1), axis=0), axis=1)
            along = np.r_[0, np.cumsum(step)]
        start = self.put(r)
        count = cols if closed else cols - 1
        j = np.array([q for q in range(count) if q not in skip])
        i = np.arange(rows - 1)
        k = (j + 1) % cols
        some = np.unique(np.linspace(0, rows - 2, min(rows - 1, 9)).astype(int))
        few = np.unique(np.linspace(0, len(j) - 1, min(len(j), 7)).astype(int))
        a, b, c = r[some][:, j[few]], r[some + 1][:, j[few]], r[some][:, k[few]]
        normal = np.cross(b - a, c - a)
        away = ((a + b + c) / 3 - (r[some].mean(1) + r[some + 1].mean(1))[:, None] / 2 + (0, 1e-3, 0)) if facing is None else np.asarray(facing, float)
        flip = float((normal * away).sum()) < 0
        index = np.empty((rows - 1, len(j), 4), int)
        index[..., 0] = i[:, None] * cols + j
        index[..., 1] = (i[:, None] + 1) * cols + j
        index[..., 2] = (i[:, None] + 1) * cols + k
        index[..., 3] = i[:, None] * cols + k
        every = np.arange(count)
        widths = np.linalg.norm(r[:, every] - r[:, (every + 1) % cols], axis=2).mean(0)
        first = (j[-1] + 1) % count if closed and len(j) < count else 0
        order = (every + first) % count
        u, v = self.wrap(m, widths[order], np.asarray(along, float))
        place = np.empty(count, int)
        place[order] = every
        uv = np.empty((rows - 1, len(j), 4, 2))
        near, far = v[place[j]], v[place[j] + 1]
        uv[:, :, 0, 0] = uv[:, :, 3, 0] = u[:-1, None]
        uv[:, :, 1, 0] = uv[:, :, 2, 0] = u[1:, None]
        uv[:, :, 0, 1] = uv[:, :, 1, 1] = near
        uv[:, :, 2, 1] = uv[:, :, 3, 1] = far
        index, uv = index.reshape(-1, 4) + start, uv.reshape(-1, 4, 2)
        if flip:
            index, uv = index[:, ::-1], uv[:, ::-1]
        self.quads(index, uv, m)
        if closed:
            for end, wanted in ((0, caps[0]), (rows - 1, caps[1])):
                if wanted:
                    self.face(r[end], cap_m or m, r[end].mean(0) - r[1 if end == 0 else rows - 2].mean(0))
        return start

    def _flat(self, p, m, along=None):
        p = np.asarray(p, float)
        c = p.mean(0)
        e = unit(along if along is not None else p[1] - p[0])
        n = np.zeros(3)
        for q in range(len(p)):
            n += np.cross(p[q] - c, p[(q + 1) % len(p)] - c)
        n = unit(n)
        e = unit(e - n * (e @ n))
        f = np.cross(n, e)
        u, v = (p - c) @ e, (p - c) @ f
        size, rows = GRAIN.get(m, (2.0, None))
        if rows:
            a, b = self.rng.choice(rows)
            span = (b - a) * size
            reach = max(v.max() - v.min(), 1e-6)
            k = max(1.0, reach / span)
            mid = (1 - (a + b) / 2) * size
            return np.stack([u / k + self.rng.random() * size, mid + (v - (v.max() + v.min()) / 2) / k], 1)
        return np.stack([u + self.rng.random() * size, v + self.rng.random() * size], 1)

    def face(self, points, m, facing=None, along=None):
        p = np.asarray(points, float)
        uv = self._flat(p, m, along)
        start = self.put(p)
        ids = start + np.arange(len(p))
        if facing is not None:
            n = np.zeros(3)
            for q in range(1, len(p) - 1):
                n += np.cross(p[q] - p[0], p[q + 1] - p[0])
            if n @ np.asarray(facing, float) < 0:
                ids, uv = ids[::-1], uv[::-1]
        self.ngon(ids, uv, m)

    def sheet(self, grid, m, facing, metres=True, scale=1.0, turned=False):
        g = np.asarray(grid, float)
        rows, cols = g.shape[:2]
        du = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2).mean(0))]
        dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))]
        o1, o2 = self.rng.random() * 3, self.rng.random() * 3
        uu, vv = np.meshgrid(du / scale + o1, dv / scale + o2)
        uv = np.stack([vv, uu] if turned else [uu, vv], 2)
        start = self.put(g)
        i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols - 1), indexing='ij')
        i, j = i.ravel(), j.ravel()
        corners = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
        index = np.stack([start + a * cols + b for a, b in corners], 1)
        tex = np.stack([uv[a, b] for a, b in corners], 1)
        n = np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0])
        want = np.asarray(facing(g) if callable(facing) else facing, float)
        if n @ want < 0:
            index, tex = index[:, ::-1], tex[:, ::-1]
        self.quads(index, tex, m)

    def rail(self, path, w, h, m, out=(0, 0, 1), c=0.03, caps=(True, True), skip=(), bevel=False, profile=None, cap_m=None):
        p = np.asarray(path, float)
        n = len(p)
        w = np.broadcast_to(np.asarray(w, float), n)
        h = np.broadcast_to(np.asarray(h, float), n)
        ref = np.broadcast_to(np.asarray(out, float), (n, 3))
        t = np.empty((n, 3))
        t[1:-1] = p[2:] - p[:-2] if n > 2 else 0
        t[0], t[-1] = p[1] - p[0], p[-1] - p[-2]
        t = unit(t)
        s = unit(np.cross(t, ref))
        o = np.cross(s, t)
        rings = []
        for q in range(n):
            shape = section(w[q], h[q], c) if profile is None else profile * (w[q], h[q])
            rings.append(p[q] + shape[:, :1] * s[q] + shape[:, 1:] * o[q])
        if bevel:
            b = min(c * 1.4, w.min() * 0.3, h.min() * 0.3)
            for end, sign in ((0, -1), (-1, 1)):
                shape = section(w[end] - 2 * b, h[end] - 2 * b, c * 0.6) if profile is None else profile * (w[end] - 2 * b, h[end] - 2 * b)
                ring = p[end] + shape[:, :1] * s[end] + shape[:, 1:] * o[end]
                rings[end] = rings[end] - sign * t[end] * b
                rings.insert(0, ring) if end == 0 else rings.append(ring)
        self.loft(rings, m, caps=caps, skip=skip, cap_m=cap_m)

    def beam(self, a, b, w, h, m='planks_dark', out=(0, 0, 1), c=0.035, step=1.6, wall=False, bevel=False, caps=(True, True), taper=1.0):
        a, b = np.asarray(a, float), np.asarray(b, float)
        n = max(2, int(math.ceil(np.linalg.norm(b - a) / step)) + 1)
        t = np.linspace(0, 1, n)
        self.rail(a + (b - a) * t[:, None], lerp(w, w * taper, t), lerp(h, h * taper, t), m, out, c, caps, (0, 6, 7) if wall else (), bevel)

    def box(self, size, at=(0, 0, 0), m='planks_dark', c=0.03, yaw=0.0, pitch=0.0, roll=0.0, along='y', bottom=False, step=9.0):
        sx, sy, sz = size
        with self.at(*at, yaw, pitch, roll):
            if along == 'y':
                self.rail(self._line((0, 0, 0), (0, sy, 0), step), sx, sz, m, (0, 0, 1), c, (bottom, True), bevel=True)
            elif along == 'x':
                self.rail(self._line((-sx / 2, sy / 2, 0), (sx / 2, sy / 2, 0), step), sz, sy, m, (0, 1, 0), c, (True, True), bevel=True)
            else:
                self.rail(self._line((0, sy / 2, -sz / 2), (0, sy / 2, sz / 2), step), sx, sy, m, (0, 1, 0), c, (True, True), bevel=True)

    def _line(self, a, b, step):
        a, b = np.asarray(a, float), np.asarray(b, float)
        n = max(2, int(math.ceil(np.linalg.norm(b - a) / step)) + 1)
        return a + (b - a) * np.linspace(0, 1, n)[:, None]

    def slab(self, size, at=(0, 0, 0), m='planks_dark', yaw=0.0, pitch=0.0, roll=0.0, skip=()):
        x, y, z = size[0] / 2, size[1], size[2] / 2
        sides = {
            'top': ([(-x, y, z), (x, y, z), (x, y, -z), (-x, y, -z)], (0, 1, 0)),
            'bottom': ([(-x, 0, z), (x, 0, z), (x, 0, -z), (-x, 0, -z)], (0, -1, 0)),
            'front': ([(-x, 0, z), (x, 0, z), (x, y, z), (-x, y, z)], (0, 0, 1)),
            'back': ([(-x, 0, -z), (x, 0, -z), (x, y, -z), (-x, y, -z)], (0, 0, -1)),
            'left': ([(-x, 0, -z), (-x, 0, z), (-x, y, z), (-x, y, -z)], (-1, 0, 0)),
            'right': ([(x, 0, -z), (x, 0, z), (x, y, z), (x, y, -z)], (1, 0, 0))
        }
        with self.at(*at, yaw, pitch, roll):
            for name, (points, facing) in sides.items():
                if name not in skip:
                    self.face(points, m, facing, (1, 0, 0) if size[0] >= max(size[1], size[2]) else (0, 1, 0) if size[1] >= size[2] else (0, 0, 1))

    def tube(self, path, r, m='metal_black', n=6, caps=(True, True), out=None):
        p = np.asarray(path, float)
        r = np.broadcast_to(np.asarray(r, float), len(p))
        way = p[-1] - p[0]
        ref = out if out is not None else ((0, 1, 0) if abs(unit(way)[1]) < 0.8 else (0, 0, 1))
        self.rail(p, r, r, m, ref, caps=caps, profile=circle(1.0, n, math.pi / n))

    def lathe(self, profile, m='planks_dark', n=12, start=0.0, sweep=TAU, caps=(False, False)):
        pr = np.asarray(profile, float)
        full = abs(sweep - TAU) < 1e-6
        a = np.linspace(0, sweep, n, endpoint=False) + start if full else np.linspace(0, sweep, n) + start
        rings = np.stack([pr[:, :1] * np.sin(a), np.repeat(pr[:, 1:2], len(a), 1), pr[:, :1] * np.cos(a)], 2)
        step = np.linalg.norm(np.diff(pr, axis=0), axis=1)
        along = np.r_[0, np.cumsum(step)]
        if full:
            self.loft(rings, m, True, caps, along=along)
        else:
            mid = len(a) // 2
            self.loft(rings, m, False, (False, False), along=along, facing=(math.sin(a[mid]), 0.2, math.cos(a[mid])))

    def stud(self, at, r=0.05, m='metal_black', out=(0, 0, 1), rise=0.7):
        o = unit(np.asarray(out, float))
        side = unit(np.cross(o, (0, 1, 0) if abs(o[1]) < 0.9 else (1, 0, 0)))
        up = np.cross(side, o)
        at = np.asarray(at, float)
        ring = [at + (side * x + up * y) * r for x, y in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        tip = at + o * r * rise
        start = self.put(ring + [tip])
        for q in range(4):
            a, b = ring[q], ring[(q + 1) % 4]
            ids = [start + q, start + (q + 1) % 4, start + 4]
            turned = np.cross(b - a, tip - a) @ o < 0
            if turned:
                ids = ids[::-1]
            tex = [(0, 0), (r, 0), (r, r), (0, r)]
            tri = [tex[q], tex[(q + 1) % 4], (r / 2, r / 2)]
            self.ngon(ids, tri[::-1] if turned else tri, m)

    def disc(self, r, at=(0, 0, 0), m='screen', n=20, out=(0, 0, 1), inner=0.0):
        o = unit(np.asarray(out, float))
        side = unit(np.cross((0, 1, 0) if abs(o[1]) < 0.9 else (0, 0, 1), o))
        up = np.cross(o, side)
        a = np.linspace(0, TAU, n, endpoint=False)
        outer = np.asarray(at, float) + r * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up)
        if inner <= 0:
            self.face(outer, m, o)
            return
        near = np.asarray(at, float) + inner * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up)
        ring = np.stack([np.vstack([near, near[:1]]), np.vstack([outer, outer[:1]])])
        self.sheet(ring, m, o)

    def warp(self, fn, since=0):
        at = 0
        for q, p in enumerate(self.xyz):
            if at >= since:
                self.xyz[q] = fn(p)
            at += len(p)

    def merge(self, other, m=None):
        shift = self.total
        m = np.eye(4) if m is None else m
        for p in other.xyz:
            self.xyz.append(p @ m[:3, :3].T + m[:3, 3])
        tags = np.array([self.tag(n) for n in other.names])
        flip = np.linalg.det(m[:3, :3]) < 0
        for loops, uv, sizes, tag in zip(other.loops, other.uv, other.sizes, other.tags):
            if flip:
                ends = np.cumsum(sizes)
                order = np.concatenate([np.arange(e - 1, e - s - 1, -1) for e, s in zip(ends, sizes)])
                loops, uv = loops[order], uv[order]
            self.loops.append(loops + shift)
            self.uv.append(uv)
            self.sizes.append(sizes)
            self.tags.append(tags[tag])
        self.total += other.total

    def build(self, name, keep=None):
        if not self.xyz:
            return None
        p = np.concatenate(self.xyz)
        loops = np.concatenate(self.loops).astype('i4')
        sizes = np.concatenate(self.sizes).astype('i4')
        uv = np.concatenate(self.uv).astype('f4')
        tags = np.concatenate(self.tags).astype('i4')
        names = self.names
        if keep is not None:
            chosen = np.array([keep(n) for n in names])[tags]
            if not chosen.any():
                return None
            corner = np.repeat(chosen, sizes)
            loops, uv, sizes, tags = loops[corner], uv[corner], sizes[chosen], tags[chosen]
            used, loops = np.unique(loops, return_inverse=True)
            p, loops = p[used], loops.ravel().astype('i4')
            tags_used, tags = np.unique(tags, return_inverse=True)
            names, tags = [names[t] for t in tags_used], tags.ravel().astype('i4')
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(p))
        me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f4').ravel())
        me.loops.add(len(loops))
        me.loops.foreach_set('vertex_index', loops)
        me.polygons.add(len(sizes))
        me.polygons.foreach_set('loop_start', (np.cumsum(sizes) - sizes).astype('i4'))
        me.polygons.foreach_set('loop_total', sizes)
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', uv.ravel())
        for n in names:
            me.materials.append(mat(n))
        me.polygons.foreach_set('material_index', tags)
        me.polygons.foreach_set('use_smooth', np.ones(len(sizes), bool))
        me.update(calc_edges=True)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def soft_normals(vi, owner, normal, area, total, limit=SOFT, block=160000):
    count = len(vi)
    order = np.argsort(vi, kind='stable')
    ranked = vi[order]
    seen = np.bincount(vi, minlength=total)
    first = np.cumsum(seen) - seen
    out = np.zeros((count, 3), 'f4')
    cut = math.cos(math.radians(limit))
    for low in range(0, count, block):
        part = np.arange(low, min(count, low + block))
        reach = seen[ranked[part]]
        a = np.repeat(part, reach)
        step = np.arange(len(a)) - np.repeat(np.cumsum(reach) - reach, reach)
        b = first[ranked[a]] + step
        fa, fb = owner[order[a]], owner[order[b]]
        weight = np.where((normal[fa] * normal[fb]).sum(1) > cut, area[fb], 0) + 1e-9
        local = a - low
        for axis in range(3):
            out[order[part], axis] = np.bincount(local, weight * normal[fb, axis], len(part))
    length = np.linalg.norm(out, axis=1, keepdims=True)
    return out / np.where(length < 1e-12, 1, length)


def soften(me, limit=SOFT):
    faces = len(me.polygons)
    if not faces:
        return
    count = len(me.loops)
    vi = np.empty(count, 'i4')
    me.loops.foreach_get('vertex_index', vi)
    start = np.empty(faces, 'i4')
    me.polygons.foreach_get('loop_start', start)
    size = np.empty(faces, 'i4')
    me.polygons.foreach_get('loop_total', size)
    normal = np.empty(faces * 3, 'f4')
    me.polygons.foreach_get('normal', normal)
    area = np.empty(faces, 'f4')
    me.polygons.foreach_get('area', area)
    owner = np.empty(count, 'i4')
    owner[np.repeat(start, size) + np.arange(size.sum()) - np.repeat(np.cumsum(size) - size, size)] = np.repeat(np.arange(faces, dtype='i4'), size)
    out = soft_normals(vi, owner, normal.reshape(-1, 3), area, len(me.vertices), limit)
    old = me.attributes.get('custom_normal')
    if old:
        me.attributes.remove(old)
    attribute = me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'CORNER')
    attribute.data.foreach_set('vector', out.ravel())
    me.update()


def shake(me, seed=3, polished=0.0052, rough=0.014):
    rng = np.random.RandomState(seed)
    faces = len(me.polygons)
    index = np.empty(faces, 'i4')
    me.polygons.foreach_get('material_index', index)
    size = np.empty(faces, 'i4')
    me.polygons.foreach_get('loop_total', size)
    names = np.array([m.name for m in me.materials])
    reach = np.where(names[index] == 'granite_black', polished, rough)
    a, r = rng.rand(faces) * TAU, np.sqrt(rng.rand(faces)) * reach
    flat = np.empty(len(me.loops) * 3, 'f4')
    attribute = me.attributes['custom_normal']
    attribute.data.foreach_get('vector', flat)
    n = flat.reshape(-1, 3)
    up = n[:, 2] > 0.99
    n[:, 0] += np.repeat(np.cos(a) * r, size) * up
    n[:, 1] += np.repeat(np.sin(a) * r, size) * up
    attribute.data.foreach_set('vector', unit(n).astype('f4').ravel())
    me.update()


def small_image(path, color, limit=512):
    name = os.path.basename(os.path.dirname(path)) + '/' + os.path.basename(path)
    img = bpy.data.images.get(name)
    if img:
        return img
    img = bpy.data.images.load(path)
    img.name = name
    if max(img.size) > limit:
        img.scale(limit, limit)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return img


kit._image = small_image
biome.Glb = Slim


class Hub(Biome):
    def __init__(self, *args, **kw):
        super().__init__(*args, **kw)
        self.glows, self.washes = [], []
        self.count = {}

    def add(self, objs, *args, **kw):
        kw.setdefault('slice', 0)
        objs = [o for o in (objs if isinstance(objs, (list, tuple)) else [objs]) if o]
        if not objs:
            return None
        out = super().add(objs, *args, **kw)
        for o in objs:
            freeze(o)
            soften(o.data)
        return out

    def clay(self, clay, name, shadow=True, wobble=0, **kw):
        if not clay.total:
            return
        kind = name.split(':')[0]
        self.count[kind] = self.count.get(kind, 0) + clay.triangles
        dull = lambda m: 'emissive' not in MATS[m]
        self.add(clay.build(name, dull), shadow=shadow, **kw)
        if wobble:
            shake(self.statics[-1][0].data)
        self.add(clay.build(name + ' luz', lambda m: not dull(m)), shadow=False, **{**kw, 'floor': False})

    def proto(self, name, objs, *args, **kw):
        kw.setdefault('slice', 0)
        if isinstance(objs, Clay):
            objs = objs.build(name)
        out = super().proto(name, objs, *args, **kw)
        soften(out.data)
        return out

    def glow(self, path, power=6.0, width=0.08, height=0.1, color='#ffffff', closed=False):
        self.glows.append((np.asarray(path, float), power, width, height, color, closed))

    def wash(self, at, aim, power, size=(1.0, 1.0), color='#ffffff', spread=150.0):
        self.washes.append((at, aim, power, size, color, spread))

    def _light_scene(self, glow):
        super()._light_scene(glow)
        for name, power in EMBER.items():
            m = bpy.data.materials.get(name)
            if m:
                kit.principled(m).inputs['Emission Strength'].default_value = power * glow

    def _stand_ins(self, loose=False):
        made = super()._stand_ins(loose)
        if loose:
            for item in self.data['movers']:
                if 'at' in item:
                    for name in item['protos']:
                        made.append(copy(self.protos[name]['object'], item['at'], item.get('yaw', 0), item.get('scale', 1), coll=collection('substitutos')))
            return made
        tones = {}
        for q, (path, power, width, height, color, closed) in enumerate(self.glows):
            key = (round(power, 2), color)
            if key not in tones:
                tones[key] = material(f'brilho{len(tones)}', '#000000', 1.0, emissive=color, power=power)
            pts = np.vstack([path, path[:1]]) if closed else path
            t = unit(np.gradient(pts, axis=0))
            s = unit(np.cross(t, (0, 1, 0)))
            up = np.array((0, height, 0))
            rows = [pts - s * width / 2, pts - s * width / 2 + up, pts + s * width / 2 + up, pts + s * width / 2]
            verts = np.concatenate(rows)
            n = len(pts)
            faces = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(3) for i in range(n - 1)]
            made.append(mesh(f'brilho{q}', verts.tolist(), faces, tones[key], uv=False, angle=None))
        for q, (at, aim, power, size, color, spread) in enumerate(self.washes):
            li = bpy.data.lights.new(f'banho{q}', 'AREA')
            li.shape = 'RECTANGLE'
            li.size, li.size_y = size
            li.energy, li.color, li.spread = power, linear(color), math.radians(spread)
            o = bpy.data.objects.new(li.name, li)
            o.location = P(*at)
            o.rotation_euler = (P(*aim) - P(*at)).to_track_quat('-Z', 'Y').to_euler()
            self.scene.collection.objects.link(o)
            made.append(o)
        return made
