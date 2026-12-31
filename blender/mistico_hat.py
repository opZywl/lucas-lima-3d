from mistico_base import *

PROFILE = ((0.0, 1.0), (0.06, 0.9), (0.14, 0.76), (0.24, 0.6), (0.36, 0.46), (0.5, 0.34), (0.64, 0.25), (0.78, 0.17), (0.9, 0.1), (1.0, 0.035))


def oval(w, d, power=5.0, dense=240):
    a = np.linspace(0, TAU, dense, endpoint=False)
    x, z = np.sin(a), np.cos(a)
    k = (np.abs(x) ** power + np.abs(z) ** power) ** (-1 / power)
    p = np.stack([x * k * w / 2, z * k * d / 2], 1)
    ring = np.vstack([p, p[:1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
    return s / s[-1], ring, float(s[-1])


def around(shape, u):
    s, ring, _ = shape
    u = np.asarray(u, float) % 1.0
    return np.stack([np.interp(u, s, ring[:, 0]), np.interp(u, s, ring[:, 1])], -1)


def reach_at(w, d, x, power=5.0):
    return d / 2 * max(0.0, 1 - abs(x / (w / 2)) ** power) ** (1 / power)


class Spine:
    def __init__(self, points, dense=64):
        p = smooth_path(points, 10)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        self.length = float(s[-1])
        k = np.linspace(0, 1, dense)
        self.k = k
        self.p = np.stack([np.interp(k * s[-1], s, p[:, i]) for i in range(3)], 1)
        t = unit(np.gradient(self.p, axis=0))
        x, z, last = np.array((1.0, 0, 0)), np.array((0, 0, 1.0)), np.array((0, 1.0, 0))
        xs, zs = [], []
        for v in t:
            axis = np.cross(last, v)
            sine = np.linalg.norm(axis)
            if sine > 1e-6:
                axis = axis / sine
                angle = math.atan2(sine, float(last @ v))
                turn_ = lambda q: q * math.cos(angle) + np.cross(axis, q) * math.sin(angle) + axis * (axis @ q) * (1 - math.cos(angle))
                x, z = turn_(x), turn_(z)
            last = v
            xs.append(x)
            zs.append(z)
        self.t, self.x, self.z = t, np.array(xs), np.array(zs)

    def _mix(self, table, k):
        return np.stack([np.interp(k, self.k, table[:, i]) for i in range(3)], -1)

    def at(self, k):
        return self._mix(self.p, k)

    def frame(self, k):
        return unit(self._mix(self.x, k)), unit(self._mix(self.z, k)), unit(self._mix(self.t, k))


class Hat:
    def __init__(self, w, d, y, high, flop=(1.0, 0.4), over=0.95, droop=0.26, profile=PROFILE, wave=0.16, spin=0.0, power=5.0, peak=0.9, at=(0.0, 0.0)):
        fx, fz = flop
        reach = math.hypot(fx, fz)
        x, z = at
        self.spine = Spine([(x, y, z), (x - fx * 0.05, y + high * 0.22, z - fz * 0.05), (x + fx * 0.04, y + high * 0.48, z + fz * 0.04), (x + fx * 0.3, y + high * 0.76, z + fz * 0.3), (x + fx * 0.66, y + high * peak, z + fz * 0.66), (x + fx, y + high * peak - reach * droop, z + fz)])
        self.shape = oval(w + over * 2, d + over * 2, power)
        self.mean = math.sqrt((w / 2 + over) * (d / 2 + over)) * 1.06
        self.k, self.r = (np.array(q) for q in zip(*profile))
        self.wave, self.spin, self.y = wave, spin, y
        self.w, self.d, self.over, self.at0, self.power = w, d, over, at, power

    def radius(self, t):
        return np.interp(t, self.k, self.r)

    def skin(self, t, u, push=0.0):
        t, u, push = np.broadcast_arrays(np.asarray(t, float), np.asarray(u, float), np.asarray(push, float))
        k = np.clip(t, 0, 1)
        r = self.radius(k)
        base = around(self.shape, u)
        a = u * TAU
        ball = np.stack([np.sin(a), np.cos(a)], -1) * self.mean
        m = ease(k / 0.55)[..., None]
        p = (base * (1 - m) + ball * m) * r[..., None]
        out = unit(p)
        p = p + out * push[..., None]
        x, z, up = self.spine.frame(k)
        q = self.spine.at(k) + x * p[..., :1] + z * p[..., 1:] + up * (np.minimum(t, 0) * self.spine.length)[..., None]
        sway = self.wave * np.clip(1 - k / 0.2, 0, 1) ** 2
        lift = sway * (np.sin(a * 2 + self.spin) + 0.6 * np.sin(a * 3 + self.spin * 1.7))
        q[..., 1] += lift
        return q

    def under(self, c, m=INKWOOD, n=32, inset=0.3):
        u = np.linspace(0, 1, n + 1)
        rim = self.skin(np.zeros(n + 1), u, 0.02)
        x, z = self.at0
        wall = around(oval(self.w - inset, self.d - inset, self.power), u)
        near = np.stack([wall[:, 0] + x, np.full(n + 1, self.y + 0.12), wall[:, 1] + z], 1)
        c.sheet(np.stack([near, (near + rim) / 2 + (0, 0.1, 0), rim]), m, (0, -1, 0))

    def scales(self, c, m=TEAL, rows=10, tooth=0.92, patch=None, share=0.07, lift=0.13, start=0.0, spare=None, every=0):
        rng = c.rng
        cuts = np.linspace(start, 1, rows + 1) ** 0.94
        cuts[0] = start
        for k in range(rows):
            a, b = cuts[k], cuts[k + 1]
            around_ = self.shape[2] * float(self.radius(a)) * (1 - 0.1 * min(1, a * 2))
            n = max(5, int(round(around_ / (tooth * 1.1))))
            step = 1 / n
            u0 = (np.arange(n) + 0.5 * (k % 2)) * step
            dt = (b - a)
            high = lift * (0.45 + 0.55 * float(self.radius(a)) ** 0.5)
            low_v, low_t = a + dt * 0.1, a - dt * 0.24 if k else a
            v0 = self.skin(np.full(n, low_v), u0, high * 0.5)
            tip = self.skin(np.full(n, low_t), u0 + step / 2, high)
            v1 = self.skin(np.full(n, low_v), u0 + step, high * 0.5)
            t0 = self.skin(np.full(n, min(1.0, b + dt * 0.1)), u0, 0.0)
            tm = self.skin(np.full(n, min(1.0, b + dt * 0.1)), u0 + step / 2, 0.012)
            t1 = self.skin(np.full(n, min(1.0, b + dt * 0.1)), u0 + step, 0.0)
            c0 = self.skin(np.full(n, low_v), u0, -0.05)
            cm = self.skin(np.full(n, low_t), u0 + step / 2, -0.02)
            c1 = self.skin(np.full(n, low_v), u0 + step, -0.05)
            p = np.stack([v0, tip, v1, t1, tm, t0, c0, cm, c1], 1)
            at = c.put(p)
            ids = at + np.arange(n)[:, None] * 9
            quads = np.array([[0, 1, 4, 5], [1, 2, 3, 4], [6, 7, 1, 0], [7, 8, 2, 1]][:4 if k < rows * 0.5 else 2])
            outward = p[0, 1] - self.spine.at(np.array(low_t if low_t > 0 else 0.0))
            flip = np.cross(p[0, 1] - p[0, 0], p[0, 5] - p[0, 0]) @ outward < 0
            tone = m if not (spare and every and k % every == every - 1) else spare
            marks = np.array([rng.random() < share for _ in range(n)]) if patch else np.zeros(n, bool)
            for pick, name in ((~marks, tone), (marks, patch)):
                if not pick.any():
                    continue
                index = (ids[pick][:, None, None] + quads[None]).reshape(-1, 4)
                uv = np.zeros((len(index), 4, 2))
                c.quads(index[:, ::-1] if flip else index, uv, name)

    def felt(self, c, m=PLUM, n=24, rows=13, crease=0.05, seed=1.0, start=0.0):
        u = np.linspace(0, 1, n, endpoint=False)
        ts = np.linspace(start, 1, rows) ** 1.05
        rings = []
        for t in ts:
            fold = np.sin(u * TAU * 3 + seed + t * 9) * np.exp(-((t - 0.5) / 0.2) ** 2) + 0.7 * np.sin(u * TAU * 2 - seed * 2 + t * 26) * np.exp(-((t - 0.42) / 0.16) ** 2)
            rings.append(self.skin(np.full(n, t), u, crease * fold * self.mean * 0.55))
        c.loft(rings, m, True, (False, True), facing=rings[1][0] - rings[1].mean(0) + (0, 0.1, 0))

    def band(self, c, a, b, m=AMBER, push=0.1, n=32, rim=0.05):
        u = np.linspace(0, 1, n + 1)
        rows = [(a, 0.0), (a + rim * 0.2, push), (b - rim * 0.2, push), (b, 0.0)]
        c.sheet(np.stack([self.skin(np.full(n + 1, t), u, q) for t, q in rows]), m, lambda g: g[1, 0] - g[1].mean(0))

    def edge(self, c, m=BRASS, r=0.09, n=36):
        u = np.linspace(0, 1, n, endpoint=False)
        p = self.skin(np.zeros(n), u, 0.02)
        c.tube(np.vstack([p, p[:1]]), r, m, 5, caps=(False, False))

    def tip(self):
        return self.spine.p[-1]

    def tassel(self, c, kind='star', size=0.5, drop=0.7):
        x, y, z = self.tip()
        c.tube([(x, y + 0.05, z), (x, y - drop, z)], 0.035, BRASS, 4)
        if kind == 'star':
            star(c, (x, y - drop - size * 0.8, z), size, STARRY, yaw=0.6)
        elif kind == 'moon':
            moon(c, (x, y - drop - size * 0.9, z), size, STARRY, yaw=0.5)
        elif kind == 'bell':
            c.lathe_at((x, y - drop - size, z), [(size * 0.62, 0), (size * 0.66, size * 0.12), (size * 0.42, size * 0.5), (size * 0.3, size * 0.85), (0.02, size)], BRASS, 10)
            ball_(c, (x, y - drop - size * 1.05, z), size * 0.17, STARRY)
        else:
            ball_(c, (x, y - drop - size * 0.6, z), size * 0.62, CREAM if kind == 'pom' else BRASS, 9, 6)

    def stars(self, c, count=9, size=0.34, m=STARRY, low=0.12, high=0.62, seed=3):
        rng = random.Random(seed)
        for q in range(count):
            t = lerp(low, high, (q + rng.uniform(0.1, 0.9)) / count)
            u = (q * 0.381966 + rng.uniform(-0.03, 0.03)) % 1
            p = self.skin(t, u, 0.16)
            o = p - self.spine.at(np.array(t))
            o = unit(o + self.spine.frame(np.array(t))[2] * 0.35)
            yaw = math.atan2(o[0], o[2])
            star(c, tuple(p), size * lerp(1.1, 0.6, t), m, 0.16, yaw, -math.asin(float(np.clip(o[1], -1, 1))), rng.uniform(-0.5, 0.5), back=False)


def buckle(c, at, w, h, m=BRASS, glass=None, thick=0.2, deep=0.22, yaw=0.0, pitch=0.0):
    with c.at(*at, yaw, pitch):
        ring = np.array([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)])
        for q in range(4):
            a, b = ring[q], ring[(q + 1) % 4]
            e = unit(b - a) * thick / 2
            c.rail([(a[0] - e[0], a[1] - e[1], 0), (b[0] + e[0], b[1] + e[1], 0)], thick, deep, m, (0, 0, 1), 0.05)
        if glass:
            c.face([(-w / 2, -h / 2, 0.02), (w / 2, -h / 2, 0.02), (w / 2, h / 2, 0.02), (-w / 2, h / 2, 0.02)], glass, (0, 0, 1))


def question(c, at, high, reach, r=0.42, m='brick_red', pot=TEAL, yaw=0.0, twist=1.0):
    pts = np.array([(0, 0, 0), (0.0, 0.3, 0), (0.12, 0.52, 0.03), (0.02, 0.68, 0.05), (-0.42, 0.8, 0), (-0.46, 1.02, -0.03), (-0.05, 1.16, 0), (0.42, 1.06, 0), (0.62, 0.98, 0.02)])
    pts = pts * (reach, high, reach * twist)
    path = smooth_path(pts, 2)
    n = len(path)
    k = np.linspace(0, 1, n)
    with c.at(*at, yaw):
        c.tube(path, r * lerp(1.18, 0.86, k), m, 8, caps=(False, True))
        for q in (int(n * 0.3), int(n * 0.62)):
            t = unit(path[q + 1] - path[q - 1])
            c.tube([path[q] - t * 0.1, path[q] + t * 0.1], r * 1.2, BLOCKS, 8, caps=(True, True))
        t = unit(path[-1] - path[-2])
        tip = path[-1]
        c.tube([tip - t * 0.12, tip + t * 0.16, tip + t * 0.5], [r * 1.25, r * 1.25, r * 1.02], pot, 8, caps=(True, False))
        c.tube([tip + t * 0.12, tip + t * 0.2], r * 0.88, MIDNIGHT, 8)
    m_ = frame(*at, yaw)
    return tuple(float(v) for v in (tip + t * 0.7) @ m_[:3, :3].T + m_[:3, 3])
