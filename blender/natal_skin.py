from natal_clay import *


class Slope:
    def __init__(self, points):
        self.p = np.asarray(points, float)
        self.v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))]
        self.length = float(self.v[-1])
        t = unit(np.gradient(self.p, axis=0))
        self.n = np.stack([-t[:, 1], t[:, 0]], 1)
        if self.n[:, 1].sum() < 0:
            self.n = -self.n

    def at(self, v):
        v = np.asarray(v, float)
        return np.interp(v, self.v, self.p[:, 0]), np.interp(v, self.v, self.p[:, 1])

    def normal(self, v):
        v = np.asarray(v, float)
        return np.interp(v, self.v, self.n[:, 0]), np.interp(v, self.v, self.n[:, 1])

    def reach(self, x):
        return float(np.interp(x, self.p[:, 0], self.v))


def swoop(half, rise, curve=1.45, flare=0.0, n=9, tip=0.0):
    s = np.linspace(0, 1, n)
    x = tip + (half - tip) * s
    y = rise * (1 - s) ** curve + flare * np.clip((s - 0.72) / 0.28, 0, 1) ** 2
    return Slope(np.stack([x, y], 1))


def flat_fold(u, v, w):
    return np.stack(np.broadcast_arrays(u, v, w), -1).astype(float)


def round_fold(radius, unit_radius):
    def fold(u, v, w):
        a = np.asarray(u) / unit_radius
        r = radius(np.asarray(v, float)) + w
        return np.stack(np.broadcast_arrays(np.sin(a) * r, v, np.cos(a) * r), -1).astype(float)
    return fold


def side_fold(quarter, half, reach=None):
    a = quarter * math.pi / 2
    c, s = round(math.cos(a)), round(math.sin(a))
    reach = reach or half

    def fold(u, v, w):
        v = np.asarray(v, float)
        k = half(v) / half(np.zeros(1))[0]
        x, z = np.asarray(u) * k, reach(v) + w
        return np.stack(np.broadcast_arrays(x * c + z * s, v, -x * s + z * c), -1).astype(float)
    return fold


def grains(c, m, widths):
    n = len(widths)
    r = np.random.RandomState(c.rng.randrange(1 << 30))
    if m in GRAIN:
        size, rows = GRAIN[m]
        rows = np.array(rows)[r.randint(0, len(rows), n)]
        span = (rows[:, 1] - rows[:, 0]) * size
        k = np.clip(widths / span, 1, 2.4)
        room = np.maximum(rows[:, 1] - rows[:, 0] - widths / size, 0)
        lo = rows[:, 0] + room * r.rand(n)
        hi = np.minimum(lo + np.maximum(widths / size, 0.001), rows[:, 1])
        return r.rand(n) * size, 1 / k, (1 - lo) * size, (1 - hi) * size
    v = r.rand(n) * 3
    return r.rand(n) * 3, np.ones(n), v, v + widths


def shingles(c, fold, lo, hi, length, m='planks_dark', row=0.62, wide=0.62, lift=0.1, jitter=0.12, tail=0.0, first=0.0):
    rows = max(1, int(round((length - first) / row)))
    size = (length - first) / rows
    rng = c.rng
    u0, u1, v0, v1, w0, w1 = [], [], [], [], [], []
    for k in range(rows):
        a, b = first + k * size, first + (k + 1) * size
        low, high = float(lo(b)), float(hi(b))
        low0, high0 = float(lo(a)), float(hi(a))
        w = wide(b) if callable(wide) else wide
        n = max(1, int(round((high - low) / w)))
        cuts = np.linspace(0, 1, n + 1)
        if n > 2:
            cuts[1:-1] += np.array([rng.uniform(-0.28, 0.28) for _ in range(n - 1)]) / n
        for q in range(n):
            drop = rng.uniform(0, jitter) + (tail if k == rows - 1 else 0)
            up = lift * rng.uniform(0.75, 1.3)
            u0.append((lerp(low0, high0, cuts[q]), lerp(low, high, cuts[q])))
            u1.append((lerp(low0, high0, cuts[q + 1]), lerp(low, high, cuts[q + 1])))
            v0.append(a - (0.02 if k else 0))
            v1.append(b + drop)
            w0.append(0.015)
            w1.append(up)
    u0, u1, v0, v1, w0, w1 = (np.array(x, float) for x in (u0, u1, v0, v1, w0, w1))
    n = len(v0)
    p = np.stack([
        fold(u0[:, 0], v0, w0), fold(u1[:, 0], v0, w0), fold(u1[:, 1], v1, w1),
        fold(u0[:, 1], v1, w1), fold(u1[:, 1], v1, np.full(n, -0.02)), fold(u0[:, 1], v1, np.full(n, -0.02))
    ], 1)
    start = c.put(p)
    ids = start + np.arange(n)[:, None] * 6
    top, butt = ids + np.array([[0, 1, 2, 3]]), ids + np.array([[3, 2, 4, 5]])
    width = np.linalg.norm(p[:, 2] - p[:, 3], axis=1)
    ug, scale, a, b = grains(c, m, width)
    rise = np.linalg.norm(p[:, 3] - p[:, 0], axis=1) * scale
    edge = lift * scale
    tex = np.stack([np.stack([ug, a], 1), np.stack([ug, b], 1), np.stack([ug + rise, b], 1), np.stack([ug + rise, a], 1)], 1)
    end = np.stack([np.stack([ug + rise, a], 1), np.stack([ug + rise, b], 1), np.stack([ug + rise + edge, b], 1), np.stack([ug + rise + edge, a], 1)], 1)
    mid = n // 2
    outward = fold(u0[mid, 0], v0[mid], 1.0) - fold(u0[mid, 0], v0[mid], 0.0)
    if np.cross(p[mid, 1] - p[mid, 0], p[mid, 3] - p[mid, 0]) @ outward < 0:
        top, butt, tex, end = top[:, ::-1], butt[:, ::-1], tex[:, ::-1], end[:, ::-1]
    c.quads(np.vstack([top, butt]), np.concatenate([tex, end]), m)


def skin(c, fold, us, vs, w, m, inward=False, scale=1.0, turned=False):
    uu, vv = np.meshgrid(np.asarray(us, float), np.asarray(vs, float))
    grid = fold(uu, vv, np.full(uu.shape, float(w)))
    probe = fold(uu[0, 0], vv[0, 0], w + 1.0) - fold(uu[0, 0], vv[0, 0], w)
    c.sheet(grid, m, -probe if inward else probe, scale=scale, turned=turned)


def planks(c, x0, x1, base, top, m='planks_dark', board=(0.34, 0.56), relief=0.07, step=1.5, fold=flat_fold, w=0.0, ragged=0.0):
    rng = c.rng
    base_ = base if callable(base) else lambda x: base
    top_ = top if callable(top) else lambda x: top
    xs = [x0]
    while xs[-1] < x1 - board[0] * 0.6:
        xs.append(xs[-1] + rng.uniform(*board))
    xs[-1] = x1
    depth = [w + rng.uniform(-relief / 2, relief / 2) for _ in xs[1:]]
    for q, (a, b) in enumerate(zip(xs, xs[1:])):
        inset = min(0.012, (b - a) * 0.1)
        la, lb = a + inset, b - inset
        y0, y1, ta, tb = base_(la), base_(lb), top_(la), top_(lb)
        if max(ta - y0, tb - y1) < 0.05:
            continue
        drop = rng.uniform(0, ragged) if ragged else 0
        y0, y1 = y0 - drop, y1 - drop
        n = max(2, int(math.ceil(max(ta - y0, tb - y1) / step)) + 1)
        t = np.linspace(0, 1, n)
        left, right = y0 + (ta - y0) * t, y1 + (tb - y1) * t
        d = depth[q]
        u, (v0, v1) = c.wrap(m, (left + right) / 2, np.array([b - a]), False)
        p = np.stack([fold(np.full(n, la), left, np.full(n, d)), fold(np.full(n, lb), right, np.full(n, d))], 1)
        start = c.put(p)
        i = np.arange(n - 1) * 2 + start
        index = np.stack([i, i + 1, i + 3, i + 2], 1)
        uv = np.stack([np.stack([u[:-1], np.full(n - 1, v0)], 1), np.stack([u[:-1], np.full(n - 1, v1)], 1), np.stack([u[1:], np.full(n - 1, v1)], 1), np.stack([u[1:], np.full(n - 1, v0)], 1)], 1)
        out = fold(la, left[0], d + 1.0) - fold(la, left[0], d)
        flip = np.cross(p[0, 1] - p[0, 0], p[1, 0] - p[0, 0]) @ out < 0
        c.quads(index[:, ::-1] if flip else index, uv[:, ::-1] if flip else uv, m)
        back = w - relief
        for x, lowy, highy, sign in ((la, y0, ta, -1), (lb, y1, tb, 1)):
            near = depth[q + sign] if 0 <= q + sign < len(depth) else back
            if near >= d - 0.004:
                continue
            e = [fold(x, lowy, d), fold(x, highy, d), fold(x, highy, back), fold(x, lowy, back)]
            way = fold(x + sign, lowy, d) - fold(x, lowy, d)
            c.face(e, m, way, e[1] - e[0])


def masonry(c, x0, x1, y0, y1, m='stone_wall', size=(0.95, 0.6), depth=0.16, fold=flat_fold, w=0.0, gap=0.02, wild=0.35, back=True, wrap=False):
    rng = c.rng
    rows = max(1, int(round((y1 - y0) / size[1])))
    ys = np.linspace(y0, y1, rows + 1)
    if rows > 1:
        ys[1:-1] += np.array([rng.uniform(-0.18, 0.18) for _ in range(rows - 1)]) * size[1]
    outer, inner = [], []
    for r in range(rows):
        n = max(1, int(round((x1 - x0) / (size[0] * rng.uniform(0.82, 1.2)))))
        xs = np.linspace(x0, x1, n + 1)
        step = (x1 - x0) / n
        if n > 1:
            xs[1:-1] += np.array([rng.uniform(-wild, wild) for _ in range(n - 1)]) * step
        lean = np.array([0 if q in (0, n) else rng.uniform(-0.06, 0.06) * step for q in range(n + 1)])
        for q in range(n):
            a, b, lo, hi = xs[q] + gap / 2, xs[q + 1] - gap / 2, ys[r] + gap / 2, ys[r + 1] - gap / 2
            la, lb = lean[q], lean[q + 1]
            e = min(depth * rng.uniform(0.7, 1.05), (b - a) * 0.28, (hi - lo) * 0.3)
            d = depth * rng.uniform(0.7, 1.25)
            tilt = [d * rng.uniform(0.85, 1.12) for _ in range(4)]
            outer.append([(a - la, lo, 0), (b - lb, lo, 0), (b + lb, hi, 0), (a + la, hi, 0)])
            inner.append([(a - la + e, lo + e, tilt[0]), (b - lb - e, lo + e, tilt[1]), (b + lb - e, hi - e, tilt[2]), (a + la + e, hi - e, tilt[3])])
    o, i = np.array(outer), np.array(inner)
    n = len(o)
    flat = np.concatenate([o, i], 1)
    p = fold(flat[..., 0], flat[..., 1], flat[..., 2] + w)
    start = c.put(p)
    ids = start + np.arange(n)[:, None] * 8
    out = fold(flat[0, 4, 0], flat[0, 4, 1], w + 1.0) - fold(flat[0, 4, 0], flat[0, 4, 1], w)
    flip = np.cross(p[0, 5] - p[0, 4], p[0, 7] - p[0, 4]) @ out < 0
    uv = flat[..., :2] + np.array([[rng.random() * 3, rng.random() * 3] for _ in range(n)])[:, None]
    for corners in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        k = np.array(corners)
        k = k[::-1] if flip else k
        c.quads(ids + k[None], uv[:, k], m)
    if back:
        us = np.linspace(x0, x1, max(2, int((x1 - x0) / 1.6) + 1))
        vs = np.linspace(y0, y1, max(2, int((y1 - y0) / 1.6) + 1))
        skin(c, fold, us, vs, w + 0.015, m)


def coping(c, x0, x1, y, m='stone_wall', size=0.8, h=0.22, d=0.5, fold=flat_fold, w=0.1):
    n = max(1, int(round((x1 - x0) / size)))
    xs = np.linspace(x0, x1, n + 1)
    for a, b in zip(xs, xs[1:]):
        k = c.rng.uniform(0.9, 1.12)
        g = 0.012
        path = fold(np.array([a + g, b - g]), np.full(2, y + h * k / 2), np.full(2, w))
        out = fold((a + b) / 2, y, w + 1.0) - fold((a + b) / 2, y, w)
        c.rail(path, h * k, d * c.rng.uniform(0.94, 1.06), m, out, 0.06)
