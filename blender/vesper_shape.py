from lucas_toon import *


class Snug(Slim):
    def add(self, name, soup, pick, material=None, color=True, extras=None, at=None):
        return self.write(name, soup, pick, material, extras, at)


biome.Glb = Snug


def known(name, other):
    return name if name in MATS else other


CREAMY, BLUSH, BLOCK, RUBBLE, FOOT = 'plaster_white', 'plaster_warm', 'stone_blocks', 'stone_wall', 'concrete_dark'
CLIFF, MOSS, TRIM, PAVE, SLAB = 'rock_cliff', 'rock_moss', 'concrete_light', 'cobble', 'concrete_floor'
TEAL, SEA, NIGHT = 'roof_shingles', 'roof_clay', 'roof_planks'
TIMBER, MAUVE, ASH, VINE, BRASS = 'planks_dark', 'planks_brown', 'planks_weathered', 'hedge', known('paint_yellow', 'metal_gold')
STAR = known('glow_star', 'metal_gold')
AMBER, VIOLET, MINTY, PINK, DARK = 'window_warm', known('window_violet', 'led_purple'), known('window_mint', 'window_white'), known('window_rose', 'window_white'), 'granite_black'
LAMPLIGHT, MOONGLOW, SPELL = '#ffb765', '#a9b6ff', '#b48cff'


def eased(t, xs, ys):
    t, xs, ys = np.asarray(t, float), np.asarray(xs, float), np.asarray(ys, float)
    i = np.clip(np.searchsorted(xs, t, side='right') - 1, 0, len(xs) - 2)
    k = np.clip((t - xs[i]) / (xs[i + 1] - xs[i]), 0, 1)
    return ys[i] + (ys[i + 1] - ys[i]) * k * k * (3 - 2 * k)


def heading(way):
    return np.array((math.sin(way), 0.0, math.cos(way)))


def patch(c, points, faces, m, out):
    p = np.asarray(points, float)
    n = np.zeros(3)
    for f in faces:
        n += np.cross(p[f[1]] - p[f[0]], p[f[2]] - p[f[0]])
    turned = n @ np.asarray(out, float) < 0
    start = c.put(p)
    for f in faces:
        ids = np.array(f[::-1] if turned else f) + start
        c.ngon(ids, np.zeros((len(ids), 2)), m)


def skin(c, grid, m, want):
    g = np.asarray(grid, float)
    each = np.cross(g[:-1, 1:] - g[:-1, :-1], g[1:, :-1] - g[:-1, :-1])
    c.sheet(g if (each * np.asarray(want, float)).sum() >= 0 else g[::-1], m, (0.0, 0.0, 0.0))


def panel(c, outline, m, want, deep=(0.62,)):
    p = np.asarray(outline, float)
    n = len(p)
    mid = p.mean(0)
    rings = [p] + [lerp(mid, p, t) for t in deep]
    cells = [(r * n + q, r * n + (q + 1) % n, (r + 1) * n + (q + 1) % n, (r + 1) * n + q) for r in range(len(deep)) for q in range(n)]
    last = len(deep) * n
    patch(c, np.vstack(rings + [mid]), cells + [(last + q, last + (q + 1) % n, last + n) for q in range(n)], m, want)


def seat(k, at, a, **data):
    k.point('perch', at, (a + TAU) % TAU - math.pi, **data)


WALL = (0, 2, 3, 4, 6, 7)
COPE = (7,)


def parapet(c, path, m=None, cope=None, lift=0.0, thick=0.54, tall=1.0, wide=0.75):
    up = np.array((0.0, 1.0, 0.0))
    p = np.asarray(path, float) + up * lift
    c.rail(p + up * (tall * 0.46), thick, tall, m or BLOCK, (0, 1, 0), 0.02, skip=WALL)
    c.rail(p + up * (tall * 0.46 + tall / 2 + 0.07), wide, 0.24, cope or TRIM, (0, 1, 0), 0.08, skip=COPE)


def lip(c, path, w, h, m, away, up=(0, 1, 0), e=0.1):
    p = np.asarray(path, float)
    q = len(p) // 2
    right = np.cross(p[min(q + 1, len(p) - 1)] - p[max(0, q - 1)], np.asarray(up, float))
    c.rail(p, w, h, m, up, e, caps=(False, False), skip=(4, 5, 6) if right @ np.asarray(away, float) > 0 else (0, 1, 2))


def ledge(c, wide, tall, deep, y, m):
    w = wide / 2
    side = [(0.0, y), (deep, y - 0.02), (deep * 0.86, y - tall), (0.0, y - tall)]
    c.sheet(np.array([[(x, h, z) for x in (-w, w)] for z, h in side]), m, (0, 1, 0))
    for s in (-1, 1):
        c.face([(s * w, h, z) for z, h in side], m, (s, 0, 0))


def hoop(c, ring, spread, r, m, k=6, squash=1.0):
    ring, spread = np.asarray(ring, float), np.asarray(spread, float)
    a = np.linspace(0, TAU, k, endpoint=False) + math.pi / k
    rows = [ring + spread * math.cos(q) * r + np.array((0, math.sin(q) * r * squash, 0)) for q in a]
    rows.append(rows[0])
    c.loft(np.stack(rows, 0).transpose(1, 0, 2)[list(range(len(ring))) + [0]][:, :-1], m, caps=(False, False))


def chunk(c, size, at, m, yaw=0.0, pitch=0.0, roll=0.0, e=0.14, grow=0.92, bottom=False):
    w, h, d = size[0] / 2, size[1], size[2] / 2
    e = min(e, w * 0.45, d * 0.45, h * 0.45)
    lo = [(-w, 0, -d), (w, 0, -d), (w, 0, d), (-w, 0, d)]
    g = grow
    mid = [(x * g, h - e, z * g) for x, _, z in lo]
    top = [(math.copysign(abs(x) * g - e, x), h, math.copysign(abs(z) * g - e, z)) for x, _, z in lo]
    with c.at(*at, yaw, pitch, roll):
        start = c.put(lo + mid + top)
        faces = [(q, (q + 1) % 4, (q + 1) % 4 + 4, q + 4) for q in range(4)] + [(q + 4, (q + 1) % 4 + 4, (q + 1) % 4 + 8, q + 8) for q in range(4)] + [(8, 9, 10, 11)]
        if bottom:
            faces.append((3, 2, 1, 0))
        u = c.rng.random() * 3
        uv = {q: (u + x + z, u + y) for q, (x, y, z) in enumerate(lo + mid + top)}
        index = np.array(faces)[:, ::-1] + start
        c.quads(index, [[uv[q] for q in f[::-1]] for f in faces], m)


class Hat:
    def __init__(self, at, r, length, way=0.0, bends=((0, 0), (0.45, 4), (0.7, 80), (1, 150)), power=0.9, brim=0.4, flare=1.1, wave=0.22, folds=(), n=20, rows=15, m=TEAL, hem=0.26, seed=0, tip=0.14, swirl=0.0):
        self.at, self.base, self.length, self.m, self.n, self.hem = np.asarray(at, float), r, length, m, n, hem
        self.way, self.side = heading(way), heading(way + math.pi / 2)
        self.rng = random.Random(seed * 77 + 5)
        lip = flare / length
        t = np.unique(np.r_[0, lip * 0.45, lip * 1.1, lip * 2.1, np.linspace(lip * 3.4, 1, rows)])
        fine = np.linspace(0, 1, 241)
        knots = np.asarray(bends, float)
        a = np.radians(eased(fine, knots[:, 0], knots[:, 1]))
        mid = (a[1:] + a[:-1]) / 2
        step = length / 240
        d, y = np.r_[0, np.cumsum(np.sin(mid)) * step], np.r_[0, np.cumsum(np.cos(mid)) * step]
        body = r * (1 - fine) ** power + tip * fine
        for where, wide, deep in folds:
            body = body * (1 - deep * np.exp(-((fine - where) / wide) ** 2) + deep * 0.7 * np.exp(-((fine - where - wide * 1.7) / wide) ** 2))
        body = body + r * brim * np.exp(-(fine / lip) ** 1.5)
        self.fine, self.d, self.y, self.a, self.r = fine, d, y, a, body
        self.t = t
        self.phi = np.linspace(0, TAU, n, endpoint=False)
        self.phase, self.wave, self.lip, self.swirl = self.rng.random() * TAU, wave * r * brim, lip, swirl

    def ruffle(self, t, phi):
        k = np.clip(1 - np.asarray(t, float) / (self.lip * 1.6), 0, 1)
        return self.wave * k * (np.sin(3 * np.asarray(phi) + self.phase) + 0.6 * np.sin(2 * np.asarray(phi) + self.phase * 1.7))

    def radius(self, t):
        return np.interp(t, self.fine, self.r)

    def point(self, t, phi, lift=0.0):
        t, phi = np.broadcast_arrays(np.asarray(t, float), np.asarray(phi, float))
        d, y, a, r = (np.interp(t, self.fine, v) for v in (self.d, self.y, self.a, self.r))
        r = r + lift
        k = np.cos(phi) * r
        u, v, w = d + np.cos(a) * k, y - np.sin(a) * k + self.ruffle(t, phi), np.sin(phi) * r
        return self.at + self.way * u[..., None] + self.side * w[..., None] + np.array((0.0, 1.0, 0.0)) * v[..., None]

    def out(self, t, phi):
        return unit(self.point(t, phi, 1.0) - self.point(t, phi, 0.0))

    @property
    def tip(self):
        return self.point(1.0, 0.0, -float(self.r[-1]))

    def build(self, c, under=TIMBER, wall=None):
        twist = self.swirl * self.t
        rings = [self.point(t, self.phi + s) for t, s in zip(self.t, twist)]
        c.loft(rings, self.m, caps=(False, True))
        edge = self.point(0.0, self.phi)
        inner = self.at + (edge - self.at) * np.array((1, 0, 1)) * ((wall or self.base) * 0.93 / self.radius(0.0)) + np.array((0, self.base * 0.03, 0))
        c.loft([edge + (0, -0.02, 0), inner], under, caps=(False, False), facing=(0, -1, 0))
        if self.hem:
            hoop(c, edge, unit((edge - self.at) * np.array((1, 0, 1))), self.hem, BRASS, 5, 0.85)
        return self

    def band(self, c, t=0.12, wide=0.05, m=BRASS, lift=0.14):
        rows = [(t - wide / 2, -0.02), (t - wide / 2, lift), (t + wide / 2, lift), (t + wide / 2, -0.02)]
        c.loft([self.point(q, self.phi, k) for q, k in rows], m, caps=(False, False))
        return self

    def star(self, c, t, phi, size, spin=0.0, m=STAR, points=5, inner=0.46, lift=0.13):
        r = max(0.35, float(self.radius(t)))
        size = min(size, r * 0.92)
        a = np.arange(points * 2) * math.pi / points + spin
        k = np.where(np.arange(points * 2) % 2, inner, 1.0) * size
        ring = self.point(t + np.cos(a) * k / self.length, phi + np.sin(a) * k / r, lift)
        middle = self.point(t, phi, lift * 1.9)
        patch(c, np.vstack([ring, middle]), [(q, (q + 1) % len(a), len(a)) for q in range(len(a))], m, self.out(t, phi))

    def crescent(self, c, t, phi, size, spin=0.4, m=STAR, lift=0.13):
        r = max(0.35, float(self.radius(t)))
        size = min(size, r * 0.9)
        a = np.radians(np.linspace(-128, 128, 9))
        outer = np.stack([np.cos(a), np.sin(a)], 1) * size
        inner = np.stack([np.cos(a) * 0.72 + 0.34, np.sin(a) * 0.98 * np.abs(np.sin(np.radians(128))) / np.sin(np.radians(128))], 1) * size
        inner[0], inner[-1] = outer[0], outer[-1]
        turn_ = np.array([[math.cos(spin), -math.sin(spin)], [math.sin(spin), math.cos(spin)]])
        flat = np.vstack([outer, inner]) @ turn_.T
        p = self.point(t + flat[:, 1] / self.length, phi + flat[:, 0] / r, lift)
        patch(c, p, [(q, q + 1, q + 10, q + 9) for q in range(8)], m, self.out(t, phi))

    def sky(self, c, count, size=(0.7, 1.5), t=(0.16, 0.72), moon=True, m=STAR, seen=None):
        spots = []
        for q in range(count * 40):
            if len(spots) >= count:
                break
            k = self.rng.random() ** 1.25
            at = lerp(t[0], t[1], k)
            phi = self.rng.random() * TAU
            wide = self.rng.uniform(*size) * (1 - 0.35 * k)
            p = self.point(at, phi)
            if all(np.linalg.norm(p - o) > (wide + s) * 1.25 for o, s in spots):
                spots.append((p, wide))
                if moon and len(spots) in (2, 9):
                    self.crescent(c, at, phi, wide * 1.15, self.rng.uniform(-0.6, 0.8), m)
                else:
                    self.star(c, at, phi, wide, self.rng.uniform(-0.4, 0.4), m)
        return self


class Tower:
    made = []

    def __init__(self, x, z, rows, lean=(0.0, 0.0), n=18, step=2.4, seed=1, bow=0.0):
        self.x, self.z, self.n, self.step = x, z, n, step
        self.rows = rows
        self.ys, self.rs = np.array([r[0] for r in rows], float), np.array([r[1] for r in rows], float)
        self.lean, self.bow = np.asarray(lean, float), bow
        self.rng = random.Random(seed * 131 + 7)
        self.low, self.high = self.ys[0], self.ys[-1]

    def middle(self, y):
        k = np.clip((np.asarray(y, float) - self.low) / (self.high - self.low), 0, 1.3)
        s = k * k * (3 - 2 * np.minimum(k, 1)) if self.bow else k
        return self.x + self.lean[0] * s, self.z + self.lean[1] * s

    def radius(self, y):
        return np.interp(y, self.ys, self.rs)

    def spot(self, y, a, out=0.0):
        y, a = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float))
        cx, cz = self.middle(y)
        r = self.radius(y) + out
        return np.stack([cx + np.sin(a) * r, y, cz + np.cos(a) * r], -1)

    def ring(self, y, out=0.0, r=None):
        a = np.linspace(0, TAU, self.n, endpoint=False)
        cx, cz = self.middle(y)
        k = (self.radius(y) if r is None else r) + out
        return np.stack([cx + np.sin(a) * k, np.full(self.n, float(y)), cz + np.cos(a) * k], 1)

    def body(self, c):
        Tower.made.append(self)
        for (y0, r0, m), (y1, r1, _) in zip(self.rows, self.rows[1:]):
            if m is None or y1 - y0 < 1e-3:
                continue
            k = max(1, int(math.ceil((y1 - y0) / self.step)))
            c.loft([self.ring(y) for y in np.linspace(y0, y1, k + 1)], m, caps=(False, False))
        return self

    def course(self, c, y, tall=0.55, out=0.32, m=TRIM):
        rows = [(-0.1, -0.04), (tall * 0.16, out), (tall * 0.84, out), (tall + 0.02, -0.08)]
        c.loft([self.ring(y + dy, o) for dy, o in rows], m, caps=(False, False))
        return self

    def brackets(self, c, y, count, tall=1.5, deep=1.1, wide=0.6, m=TRIM, start=0.0):
        for q in range(count):
            a = start + q * TAU / count
            bracket(c, self.spot(y, a, -0.12), a, tall, deep, wide, m)
        return self

    def stones(self, c, count, y0, y1, m=BLOCK, size=(1.2, 0.72), deep=0.2, keep=None):
        done = []
        for q in range(count * 6):
            if len(done) >= count:
                break
            y, a = self.rng.uniform(y0, y1), self.rng.random() * TAU
            w, h = size[0] * self.rng.uniform(0.7, 1.35) / 2, size[1] * self.rng.uniform(0.75, 1.2) / 2
            p = self.spot(y, a)
            if any(np.linalg.norm(p - o) < 1.9 for o in done) or (keep and not keep(y, a)):
                continue
            done.append(p)
            k = 1 / float(self.radius(y))
            e = 0.16
            outer = [self.spot(y + sy * h, a + sx * w * k, -0.03) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            inner = [self.spot(y + sy * (h - e), a + sx * (w - e) * k, deep) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            block(c, outer, inner, m)
        return self

    def window(self, c, kind, y, a, scale=1.0, m=AMBER, frame=TRIM):
        at = self.spot(y, a, -0.02)
        pane(c, kind, at, a, scale, m, frame)
        return self


def block(c, outer, inner, m):
    p = np.array(outer + inner)
    start = c.put(p)
    u = c.rng.random() * 3
    faces = np.array([(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    out = p[4:].mean(0) - p[:4].mean(0)
    flip = np.cross(p[5] - p[4], p[7] - p[4]) @ out < 0
    flat = np.array([(0, 0), (1, 0), (1, 0.6), (0, 0.6), (0.1, 0.1), (0.9, 0.1), (0.9, 0.5), (0.1, 0.5)]) + u
    faces = faces[:, ::-1] if flip else faces
    c.quads(faces + start, flat[faces], m)


def bracket(c, at, a, tall=1.5, deep=1.1, wide=0.6, m=TRIM):
    w = wide / 2
    side = [(0, 0), (deep * 0.95, 0), (deep, -tall * 0.22), (deep * 0.72, -tall * 0.5), (deep * 0.3, -tall * 0.82), (0, -tall)]
    with c.at(*at, yaw=a):
        left = [(-w, y, z) for z, y in side]
        right = [(w, y, z) for z, y in side]
        start = c.put(left + right)
        k = len(side)
        quads = [(q, q + 1, q + 1 + k, q + k) for q in range(0, k - 1)]
        c.quads(np.array(quads) + start, np.zeros((len(quads), 4, 2)) + np.array([(0, 0), (0.4, 0), (0.4, 0.5), (0, 0.5)]), m)
        c.ngon(np.arange(k)[::-1] + start, np.zeros((k, 2)), m)
        c.ngon(np.arange(k) + k + start, np.zeros((k, 2)), m)


def outline(kind):
    if kind == 'round':
        a = np.linspace(-math.pi / 2, 1.5 * math.pi, 13)[:-1]
        return np.stack([np.cos(a) * 0.85, np.sin(a) * 0.85], 1), True
    w, h, sharp = {'arch': (1.3, 2.2, 0.0), 'tall': (1.15, 3.6, 0.55), 'wide': (2.0, 2.5, 0.0), 'slit': (0.62, 1.5, 0.0), 'great': (2.6, 7.2, 1.1)}[kind]
    r = w / 2
    if sharp:
        t = np.linspace(0, 1, 4)[1:]
        left = np.stack([-r + r * t ** 1.6, h - r - sharp + (r + sharp) * t ** 0.8], 1)
        top = np.vstack([left, [(-x, y) for x, y in left[-2::-1]]])
        return np.vstack([[(-r, 0), (-r, h - r - sharp)], top, [(r, h - r - sharp), (r, 0)]]), False
    a = np.radians(np.linspace(180, 0, 6))
    return np.vstack([[(-r, 0)], np.stack([np.cos(a) * r, h - r + np.sin(a) * r], 1), [(r, 0)]]), False


def pane(c, kind, at, a, scale=1.0, m=AMBER, frame=TRIM, sill=True, bars=True, deep=0.3, thick=0.27):
    shape, whole = outline(kind)
    shape = shape * scale
    after = np.roll(shape, -1, 0)
    hand = 1 if (shape[:, 0] * after[:, 1] - after[:, 0] * shape[:, 1]).sum() > 0 else -1
    along = unit(after - np.roll(shape, 1, 0))
    grow = shape + np.stack([along[:, 1], -along[:, 0]], 1) * hand * thick * scale ** 0.5
    if not whole:
        grow[0], grow[-1] = (shape[0][0] - thick, 0), (shape[-1][0] + thick, 0)
    deep = deep * scale ** 0.5
    n = len(shape)
    with c.at(*at, yaw=a):
        z = lambda s, v: np.c_[s, np.full(len(s), v)]
        c.face(z(shape, 0.07), m, (0, 0, 1))
        rows = np.stack([z(grow, -0.12), z(grow, deep), z(shape, deep), z(shape, 0.05)], 1)
        start = c.put(rows)
        quads, uv = [], []
        for q in range(n if whole else n - 1):
            j = (q + 1) % n
            for k in range(3):
                quads.append((q * 4 + k, j * 4 + k, j * 4 + k + 1, q * 4 + k + 1))
                uv.append([(q * 0.4, k * 0.3), (q * 0.4 + 0.4, k * 0.3), (q * 0.4 + 0.4, k * 0.3 + 0.3), (q * 0.4, k * 0.3 + 0.3)])
        c.quads(np.array(quads)[:, ::hand] + start, np.array(uv)[:, ::hand], frame)
        low, high = shape[:, 1].min(), shape[:, 1].max()
        wide = shape[:, 0].max()
        if bars:
            bar = 0.075 * scale ** 0.5
            for x in ((0.0,) if kind != 'wide' else (-wide / 3, wide / 3)):
                c.face([(x - bar, low, 0.15), (x + bar, low, 0.15), (x + bar, high, 0.15), (x - bar, high, 0.15)], frame, (0, 0, 1))
            cross = [(low + high) / 2] if kind in ('round', 'arch', 'wide') else [] if kind == 'slit' else [low + (high - low) * v for v in ((0.33, 0.64) if kind == 'tall' else (0.2, 0.4, 0.6, 0.8))]
            for y in cross:
                c.face([(-wide, y - bar, 0.14), (wide, y - bar, 0.14), (wide, y + bar, 0.14), (-wide, y + bar, 0.14)], frame, (0, 0, 1))
        if sill and not whole:
            ledge(c, wide * 2 + thick * 3, 0.27 * scale ** 0.5, deep * 1.6, 0.03, frame)


def doorway(c, at, a, w=1.5, h=2.7, m=MAUVE, step=True, lamp=True):
    r = w / 2
    q = np.radians(np.linspace(180, 0, 9))
    shape = np.vstack([[(-r, 0.0)], np.stack([np.cos(q) * r, h - r * 1.15 + np.sin(q) * r * 1.15], 1), [(r, 0.0)]])
    with c.at(*at, yaw=a):
        flat = lambda s, z: np.c_[s, np.full(len(s), z)]
        c.face(flat(shape, 0.06), m, (0, 0, 1), (0, 1, 0))
        wide = shape + np.c_[np.sign(shape[:, 0]) * 0.14, np.where(shape[:, 1] > h * 0.5, 0.1, 0.0)]
        c.rail(flat(wide, 0.1), 0.34, 0.34, TRIM, (0, 0, 1), 0.08, caps=(False, False))
        for y in (0.5, h * 0.56):
            c.face([(-r * 0.86, y, 0.09), (r * 0.5, y + 0.02, 0.09), (r * 0.5, y + 0.12, 0.09), (-r * 0.86, y + 0.16, 0.09)], BRASS, (0, 0, 1))
        c.disc(r * 0.34, (0, h - r * 1.05, 0.1), AMBER, 9)
        bead(c, (r * 0.62, h * 0.4, 0.13), 0.09, BRASS, 7, 5)
        if step:
            chunk(c, (w + 1.0, 0.17, 1.05), (0, -0.02, 0.52), SLAB, e=0.05, grow=0.97)
        if lamp:
            c.tube([(-r - 0.62, h * 0.94, 0.0), (-r - 0.62, h, 0.26), (-r - 0.62, h * 0.95, 0.42)], [0.05, 0.05, 0.04], TIMBER, 5, caps=(False, False))
            lantern(c, (-r - 0.62, h * 0.95 - 0.72, 0.42), 0.44)


def balcony(c, tower, y, a, spread=1.0, deep=1.5, m=TRIM, rail=1.0, n=9, door=True):
    angles = np.linspace(a - spread, a + spread, n)
    bulge = np.sin(np.linspace(0, math.pi, n)) ** 0.55 * deep
    edge = np.stack([tower.spot(y, q, b) for q, b in zip(angles, bulge)])
    wall = np.stack([tower.spot(y, q, -0.1) for q in angles])
    up = np.array((0, 1, 0))
    c.sheet(np.stack([wall + up * 0.05, edge + up * 0.05]), SLAB, up)
    c.sheet(np.stack([wall - up * 1.1, edge - up * 0.35]), m, -up)
    c.rail(edge - up * 0.12, 0.42, 0.46, m, up, 0.1)
    c.rail(edge[1:-1] + up * rail, 0.3, 0.26, m, up, 0.08)
    for q in range(1, n - 1):
        c.tube([edge[q] + up * 0.05, edge[q] + up * rail * 0.5, edge[q] + up * rail], [0.12, 0.17, 0.1], m, 5, caps=(False, False))
    for q in (0.32, 0.68):
        k = lerp(a - spread, a + spread, q)
        bracket(c, tower.spot(y - 0.3, k, -0.1), k, 1.7, deep * 0.72, 0.5, m)
    if door:
        tower.window(c, 'tall', y + 0.06, a, 0.82)


def lantern(c, at, size=1.0, m=TIMBER, glass='bulb_warm'):
    with c.at(*at, scale=size):
        c.lathe([(0.001, -0.02), (0.32, 0.08)], m, 6)
        c.lathe([(0.29, 0.07), (0.38, 0.5), (0.2, 0.9)], glass, 6)
        c.lathe([(0.52, 0.82), (0.19, 1.2), (0.001, 1.72)], m, 6)


def spikelet(c, at, size, m=BRASS):
    with c.at(*at, scale=size):
        c.lathe([(0.32, 0.0), (0.13, 0.32), (0.12, 0.62), (0.3, 0.94), (0.09, 1.3), (0.001, 2.2)], m, 6)


def solid_star(c, at, size, m=STAR, deep=0.3, yaw=0.0, points=5, inner=0.46, roll=0.0):
    a = np.arange(points * 2) * math.pi / points + roll
    k = np.where(np.arange(points * 2) % 2, inner, 1.0) * size
    ring = np.stack([np.sin(a) * k, np.cos(a) * k, np.zeros(points * 2)], 1)
    n = len(a)
    with c.at(*at, yaw=yaw):
        for side in (1, -1):
            patch(c, np.vstack([ring, (0, 0, side * deep * size)]), [(q, (q + 1) % n, n) for q in range(n)], m, (0, 0, side))


def boulder(c, at, size, m=CLIFF, n=9, rows=5, rough=0.16, flat=0.0, yaw=None):
    rng = c.rng
    sx, sy, sz = size
    phase = [rng.random() * TAU for _ in range(4)]
    rings = []
    for q in range(rows):
        t = q / (rows - 1)
        k = math.sqrt(max(0.0, 1 - (t * 0.96) ** (2.6 if flat else 2.1)))
        a = np.linspace(0, TAU, n, endpoint=False) + q * 0.24
        wob = 1 + rough * (np.sin(a * 2 + phase[0] + t * 2) + 0.7 * np.sin(a * 3 + phase[1] - t * 3))
        rings.append(np.stack([np.sin(a) * sx * k * wob, np.full(n, sy * t) + rough * 0.3 * sy * np.sin(a * 2 + phase[2]) * t, np.cos(a) * sz * k * wob], 1))
    with c.at(*at, yaw=rng.random() * TAU if yaw is None else yaw):
        c.loft(rings, m, caps=(False, True))


def vine(c, tower, y0, y1, a, wide=0.5, m=VINE, seed=0):
    rng = random.Random(seed + 3)
    n = max(5, int(abs(y1 - y0) / 0.85))
    drift, turn_ = rng.uniform(-0.35, 0.35), rng.uniform(0, 6)
    rows = []
    for q in range(n):
        t = q / (n - 1)
        y, r = lerp(y0, y1, t), float(tower.radius(lerp(y0, y1, t)))
        k = a + drift * math.sin(t * 3.6 + turn_)
        size = wide * (1.75 - 1.45 * t) * (1.28 if q % 2 else 0.72)
        sides = [rng.uniform(0.82, 1.2) for _ in range(2)]
        rows.append(np.stack([tower.spot(y + dy - 0.42 * (q % 2) * abs(v), k + v * size * (sides[0] if v < 0 else sides[1]) / r, out) for v, dy, out in ((-1, 0, 0.03), (-0.5, 0.1, 0.24), (0, 0.16, 0.36 if q % 2 else 0.22), (0.5, 0.1, 0.24), (1, 0, 0.03))]))
    skin(c, np.stack(rows), m, tuple(heading(a)))
    for q in range(max(2, n // 4)):
        t = rng.uniform(0.05, 0.95)
        y = lerp(y0, y1, t)
        side = rng.choice((-1, 1))
        size = wide * rng.uniform(0.5, 0.8)
        k = a + drift * math.sin(t * 3.6 + turn_) + side * wide * (1.75 - 1.45 * t) * 1.25 / float(tower.radius(y))
        with c.at(*tower.spot(y, k, 0.02), yaw=k, roll=side * rng.uniform(0.3, 1.1)):
            ring = [(math.sin(v) * size * (0.62 if j % 2 else 1.0), math.cos(v) * size * (0.62 if j % 2 else 1.0) * 1.1, 0.02) for j, v in enumerate(np.linspace(0, TAU, 9)[:-1])]
            patch(c, ring + [(0, 0.05, size * 0.4)], [(v, (v + 1) % 8, 8) for v in range(8)], m, (0, 0, 1))


def moon(c, at, a, r, phase):
    flat = np.linspace(0, TAU, 17)[:-1]
    with c.at(*at, yaw=a):
        c.face(np.stack([np.cos(flat) * r * 1.16, np.sin(flat) * r * 1.16, np.zeros(16)], 1), NIGHT, (0, 0, 1))
        k = math.cos(TAU * phase)
        q = np.radians(np.linspace(-90, 90, 9))
        limb, edge = np.cos(q), np.cos(q) * k
        side = 1 if phase <= 0.5 else -1
        rows = [np.stack([side * v * r, np.sin(q) * r, np.full(9, 0.07)], 1) for v in (limb, edge)]
        patch(c, np.vstack(rows), [(j, j + 1, j + 10, j + 9) if 0 < j < 7 else (j, j + 1, j + 10) if j == 0 else (j, j + 1, j + 9) for j in range(8)], STAR, (0, 0, 1))


def oriel(c, t, y, a, wide=3.3, tall=3.3, deep=1.8, m=MAUVE, cap=TEAL, scale=0.96):
    flat = np.array([(-wide / 2, 0.0), (-wide * 0.31, deep), (wide * 0.31, deep), (wide / 2, 0.0)])
    ring = lambda k, h, lift=0.0: np.stack([flat[:, 0] * k, np.full(4, h), flat[:, 1] * k + lift], 1)
    with c.at(*t.spot(y, a, -0.3), yaw=a):
        foot = np.vstack([ring(0.22, -2.0), ring(0.72, -0.7), ring(1.0, 0.0), ring(1.0, tall)])
        patch(c, foot, [(p * 4 + q, p * 4 + q + 1, p * 4 + q + 5, p * 4 + q + 4) for p in range(3) for q in range(3)], m, (0, 0, 1))
        for h, k in ((-0.06, 1.05), (tall - 0.05, 1.05)):
            c.rail(ring(k, h), 0.24, 0.26, TRIM, (0, 1, 0), caps=(False, False), profile=np.array([(0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)]))
        eave = np.vstack([ring(1.26, tall + 0.02), ring(0.7, tall + 1.0, 0.0), [(0, tall + 2.7, 0.1)]])
        patch(c, eave, [(q, q + 1, q + 5, q + 4) for q in range(3)] + [(q + 4, q + 5, 8) for q in range(3)], cap, (0, 0.4, 1))
        solid_star(c, (0, tall + 3.0, 0.12), 0.42, STAR, 0.3)
        for p, q in zip(flat, flat[1:]):
            mid, way = (p + q) / 2, math.atan2(q[1] - p[1], q[0] - p[0])
            pane(c, 'arch', (mid[0], 0.42, mid[1]), -way, scale if abs(way) < 0.1 else scale * 0.86, AMBER, sill=False, deep=0.16, thick=0.2)
