from natal_skin import *

SNOW = 'snow_fresh'
PACKED = 'snow_packed'
LOAF = np.array([(0.5, -0.12), (0.52, 0.34), (0.3, 0.86), (-0.02, 1.0), (-0.32, 0.84), (-0.52, 0.3), (-0.5, -0.12)])
SLIM = np.array([(0.5, -0.1), (0.42, 0.62), (-0.04, 1.0), (-0.44, 0.58), (-0.5, -0.1)])
SIDE = ((-0.02, 0.02), (0.95, 0.12), (0.86, 0.72), (-0.6, 1.0))
LIP = ((-0.02, 0.02), (0.62, 0.02), (1.0, 0.3), (0.86, 0.7), (0.28, 0.95))


class Wobble:
    def __init__(self, seed):
        r = random.Random(seed)
        self.p = [r.uniform(0, TAU) for _ in range(6)]
        self.f = [r.uniform(0.85, 1.2) for _ in range(6)]

    def __call__(self, a, b=0.0):
        p, f = self.p, self.f
        return 0.45 * np.sin(a * 1.15 * f[0] + p[0] + b * 0.5) + 0.34 * np.sin(b * 1.5 * f[1] + p[1] - a * 0.55) + 0.28 * np.sin(a * 2.7 * f[2] + p[2] + b * 0.9)


def blanket(c, place, lo, hi, length, thick=0.48, eave=0.26, ends=0.17, n=6, rows=5, seed=1, bites=(), crest=1.0, m=SNOW, top=0.0):
    wob = Wobble(seed)
    edge = [(ends * a, k) for a, k in SIDE]
    ts = np.linspace(0, 1, n)
    cols = [(0, -e, k) for e, k in edge] + [(t, 0, 1.0) for t in ts] + [(1, e, k) for e, k in edge[::-1]]
    down = [(length + eave * a, k) for a, k in LIP][::-1]
    inner = list(np.linspace(max(0.45, top), length - 0.55, rows))
    line = [(v, 1.0) for v in inner] + down
    order = [(-1, v, k) for v, k in line[::-1]] + [(0, 0.0, 1.0)] + [(1, v, k) for v, k in line]
    grid = np.empty((len(order), len(cols), 3))
    for i, (side, v, kv) in enumerate(order):
        s = side or 1
        f = place(s)
        inside = min(v, length)
        for j, (t, off, ku) in enumerate(cols):
            u = lerp(float(lo(inside)), float(hi(inside)), t) + off
            w = thick * (1 + 0.36 * float(wob(u, v * s + 3.1 * s))) * kv * ku
            vv = v
            for bs, bu, bw, depth in bites:
                if bs == s and v > 0.5:
                    vv = v - depth * math.exp(-((u - bu) / bw) ** 2) * min(1, v / length) ** 2
            over = max(0.0, vv - length)
            stretch = over * (1 + 0.42 * float(wob(u * 1.9 + 7, s)))
            p = f(u, min(vv, length), w)
            if over > 0:
                way = unit(f(u, length, 0.0) - f(u, length - 0.05, 0.0))
                p = p + way * stretch - (0, stretch * 0.32, 0)
            if side == 0:
                base = f(u, 0.0, 0.0)
                p = np.array((0.0, base[1] + w * 1.18 * crest + 0.05, base[2]))
            grid[i, j] = p
    c.sheet(grid, m, upward)


def upward(g):
    a, b = g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]
    n = np.cross(a, b)
    i, j = g.shape[0] // 2, (g.shape[1] - 1) // 2
    probe = np.cross(g[i, j + 1] - g[i, j], g[i + 1, j] - g[i, j])
    return n if probe[1] > 0 else -n


def ring_blanket(c, slope, ex=0.0, ez=0.0, thick=0.4, eave=0.24, n=24, power=2.0, rows=5, seed=1, start=0.0, lift=None, m=SNOW):
    wob = Wobble(seed)
    length = slope.length
    line = [(v, 1.0) for v in np.linspace(start, length - 0.5, rows)] + [(length + eave * a, k) for a, k in LIP][::-1]
    a = np.linspace(0, TAU, n, endpoint=False)
    if power > 2.5:
        cuts = np.linspace(-1, 1, n // 4, endpoint=False)
        a = np.concatenate([q * math.pi / 2 + math.pi / 4 * (np.sign(cuts) * np.abs(cuts) ** 0.8) for q in range(4)])
    cx, sx = np.cos(a), np.sin(a)
    k = 1 / (np.abs(cx) ** power + np.abs(sx) ** power) ** (1 / power)
    x1, z1 = sx * k, cx * k
    rings = []
    for v, kv in line:
        inside = min(v, length)
        r, y = (float(q) for q in slope.at(inside))
        nx, ny = (float(q) for q in slope.normal(inside))
        w = thick * (1 + 0.28 * wob(a * 2.2, v * 0.8)) * kv
        over = max(0.0, v - length) * (1 + 0.4 * wob(a * 3.1 + 5, 2.0))
        rr = r + nx * w + ny * over
        yy = y + ny * w - nx * over - over * 0.3
        up = lift(a, v) if lift else 0
        rings.append(np.stack([x1 * (rr + ex), yy + up, z1 * (rr + ez)], 1))
    c.loft(rings, m, True, (True, False), facing=(rings[len(rings) // 2][0] - rings[len(rings) // 2].mean(0)) + (0, 0.4, 0))


def loaf(c, path, w, h, m=SNOW, ends=(True, True), slim=False, lift=0.0, wave=0.16, seed=None):
    p = np.asarray(path, float) + (0, lift, 0)
    rng = c.rng
    n = len(p)
    w = np.broadcast_to(np.asarray(w, float), n) * (1 + np.array([rng.uniform(-wave, wave) * 0.5 for _ in range(n)]))
    h = np.broadcast_to(np.asarray(h, float), n) * (1 + np.array([rng.uniform(-wave, wave) for _ in range(n)]))
    if ends[0]:
        t = unit(p[1] - p[0])
        r = min(w[0] * 0.42, np.linalg.norm(p[1] - p[0]) * 0.35)
        p = np.vstack([p[0], p[0] + t * r * 0.35, p[0] + t * r, p[1:]])
        w, h = np.r_[w[0] * 0.5, w[0] * 0.86, w[0], w[1:]], np.r_[h[0] * 0.25, h[0] * 0.75, h[0], h[1:]]
    if ends[1]:
        t = unit(p[-2] - p[-1])
        r = min(w[-1] * 0.42, np.linalg.norm(p[-2] - p[-1]) * 0.35)
        p = np.vstack([p[:-1], p[-1] + t * r, p[-1] + t * r * 0.35, p[-1]])
        w, h = np.r_[w[:-1], w[-1], w[-1] * 0.86, w[-1] * 0.5], np.r_[h[:-1], h[-1], h[-1] * 0.75, h[-1] * 0.25]
    shape = SLIM if slim else LOAF
    c.rail(p, w, h, m, (0, 1, 0), caps=(False, False), profile=shape, skip=(len(shape) - 1,))


def dollop(c, at, r, h, n=7, m=SNOW, squash=1.0):
    with c.at(*at, yaw=c.rng.random() * TAU, scale=(1, 1, squash)):
        k = c.rng.uniform(0.9, 1.1)
        c.lathe([(r * 0.96, -0.03), (r * 1.06, h * 0.3), (r * 0.8 * k, h * 0.8), (0.012, h)], m, n)


def pad(c, x, y, z, w, d, h=0.2, m=SNOW, yaw=0.0, fine=False):
    with c.at(x, y, z, yaw):
        a, b = w / 2, d / 2
        wob = Wobble(c.rng.randrange(1 << 20))
        us = np.array([-1.0, -1.04, -0.86, -0.3, 0.3, 0.86, 1.04, 1.0] if fine else [-1.0, -0.94, 0.0, 0.94, 1.0])
        ks = np.array([0.0, 0.34, 0.88, 1.0, 1.0, 0.88, 0.34, 0.0] if fine else [0.0, 0.72, 1.0, 0.72, 0.0])
        n = len(us)
        grid = np.empty((n, n, 3))
        for i in range(n):
            for j in range(n):
                grid[i, j] = (us[j] * a, h * ks[i] * ks[j] * (1 + 0.2 * float(wob(us[j] * a, us[i] * b))) - 0.02, us[i] * b)
        c.sheet(grid, m, upward)


def bank(c, path, w=1.5, h=0.45, m=SNOW, sink=0.16, seed=1, taper=True, bias=0.0):
    p = np.asarray(path, float)
    wob = Wobble(seed)
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    k = 1 + 0.34 * wob(along * 0.9, 1.3)
    fade = np.ones(len(p))
    if taper:
        fade = np.clip(np.minimum(along, along[-1] - along) / 1.6, 0.0, 1) ** 0.6
    shape = np.array([(0.5, 0.0), (0.36 + bias * 0.2, 0.5), (0.12 + bias * 0.25, 0.96), (-0.16 + bias * 0.25, 0.9), (-0.4 + bias * 0.1, 0.42), (-0.5, 0.0)])
    t = np.gradient(p, axis=0)
    t[:, 1] = 0
    s = unit(np.cross(unit(t), (0, 1, 0)))
    rings = [q + shape[:, :1] * s[i] * w * (0.7 + 0.3 * k[i]) * (0.6 + 0.4 * fade[i]) + np.stack([np.zeros(6), shape[:, 1] * (h * k[i] * fade[i] + sink) - sink, np.zeros(6)], 1) for i, q in enumerate(p)]
    c.loft(np.array(rings), m, False, facing=(0, 1, 0))


def mound(c, x, y, z, rx, rz, h, yaw=0.0, n=12, rings=4, seed=1, m=SNOW, sink=0.14, peak=1.6, off=(0, 0)):
    wob = Wobble(seed)
    a = np.linspace(0, TAU, n, endpoint=False)
    with c.at(x, y, z, yaw):
        layers = []
        for q in range(rings + 1):
            t = q / rings
            r = 1 - t * 0.94
            edge = 1 + 0.13 * wob(np.cos(a) * 2.1, np.sin(a) * 2.3) * (1 - t * 0.6)
            up = (h + sink) * (1 - (1 - t) ** peak) if t < 1 else h + sink
            bump = 1 + 0.12 * wob(np.cos(a) * 3 * r + 2, np.sin(a) * 3 * r)
            layers.append(np.stack([np.sin(a) * rx * r * edge + off[0] * t, up * bump - sink, np.cos(a) * rz * r * edge + off[1] * t], 1))
        c.loft(np.array(layers), m, True, (False, True), facing=layers[1][0] - layers[1].mean(0) + (0, h, 0))


def icicles(c, length=1.6, count=9, drop=(0.16, 0.62), r=0.045, m='ice', sides=4):
    rng = c.rng
    for q in range(count):
        x = lerp(-length / 2, length / 2, (q + rng.uniform(0.2, 0.8)) / count)
        d = rng.uniform(*drop) * (0.5 + 0.5 * math.sin((q + 0.5) / count * math.pi))
        k = r * (0.6 + d)
        z = rng.uniform(-0.03, 0.03)
        a = np.linspace(0, TAU, sides, endpoint=False) + rng.random()
        ring = np.stack([x + np.cos(a) * k, np.full(sides, 0.03), z + np.sin(a) * k], 1)
        mid = np.stack([x + np.cos(a) * k * 0.55, np.full(sides, -d * 0.45), z + np.sin(a) * k * 0.55], 1)
        tip = np.array((x, -d, z))
        start = c.put(np.vstack([ring, mid, [tip]]))
        for j in range(sides):
            i = (j + 1) % sides
            c.ngon([start + j, start + i, start + sides + i, start + sides + j], [(0, 0), (k, 0), (k, d / 2), (0, d / 2)], m)
            c.ngon([start + sides + j, start + sides + i, start + 2 * sides], [(0, 0), (k, 0), (k / 2, d / 2)], m)
