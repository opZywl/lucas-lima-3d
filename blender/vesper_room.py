from vesper_ward import *

INNER, FAR, SKIN = 7.25, 18.25, 0.75
DOOR, SPRING, CREST = 3.5, 5.0, 8.6
FOOT_V, TOP_V = 9.6, 17.6
BAY = 5.2
WELL = 1.45


class Vault:
    def __init__(self, half=INNER, low=FOOT_V, high=TOP_V):
        t = np.linspace(0, math.pi / 2, 121)
        x = half * np.cos(t)
        r = half * 1.5
        y = np.sqrt(np.maximum(0, r * r - (r - (half - x)) ** 2))
        self.half, self.low, self.x, self.y = half, low, x, low + y / y[-1] * (high - low)
        self.v = np.r_[0, np.cumsum(np.hypot(np.diff(self.x), np.diff(self.y)))]
        self.long = self.v[-1]

    def level(self, x):
        return np.interp(np.abs(x), self.x[::-1], self.y[::-1])

    def spot(self, side, z, v, lift=0.0):
        v, z = np.broadcast_arrays(np.asarray(v, float), np.asarray(z, float))
        x, y = np.interp(v, self.v, self.x), np.interp(v, self.v, self.y)
        e = 0.12
        dx = np.interp(v + e, self.v, self.x) - np.interp(v - e, self.v, self.x)
        dy = np.interp(v + e, self.v, self.y) - np.interp(v - e, self.v, self.y)
        n = np.maximum(np.hypot(dx, dy), 1e-6)
        return np.stack([side * (x - dy / n * lift), y + dx / n * lift, z], -1)

    def out(self, side, v):
        a, b = self.spot(side, 0.0, v, 0.0), self.spot(side, 0.0, v, 1.0)
        return b - a


def circle_(x, y, r, n=9):
    return [(x + math.cos(q * TAU / n) * r, y + math.sin(q * TAU / n) * r) for q in range(n + 1)]


BRACE = [(1.75, 6.2), (1.15, 5.8), (1.0, 4.9), (1.0, 3.9), (0.15, 3.2), (1.0, 2.5), (1.0, 1.5), (1.15, 0.6), (1.75, 0.2)]
SHOE = [(0.2, 0.7), (0.3, 0.1), (6.3, 0.1), (6.6, 0.8), (6.2, 1.5), (4.7, 1.9), (2.9, 2.9), (2.3, 3.8), (0.5, 3.6), (0.2, 0.7)]
SIGNS = {
    'chaves': ([BRACE, [(6.6 - x, y) for x, y in BRACE]], [(3.3, 1.15)]),
    'jipe': ([[(1.2, 1.2), (0.4, 1.4), (0.4, 2.8), (2.5, 3.0), (3.4, 4.7), (6.6, 4.7), (6.9, 2.9), (8.5, 2.7), (8.6, 1.3), (7.7, 1.2)], [(3.0, 1.15), (5.9, 1.15)], circle_(2.1, 1.05, 0.9), circle_(6.8, 1.05, 0.9), [(4.9, 4.7), (4.9, 3.0)], [(2.5, 3.0), (6.9, 2.9)]], [(8.5, 2.7)]),
    'foguete': ([[(3, 9.2), (4.1, 6.9), (4.2, 3.4), (5.5, 1.5), (4.1, 2.0), (3.5, 1.4), (3, 0.0), (2.5, 1.4), (1.9, 2.0), (0.5, 1.5), (1.8, 3.4), (1.9, 6.9), (3, 9.2)], circle_(3, 5.8, 0.62, 8)], [(3, 0.0)]),
    'coruja': ([[(0.8, 7.6), (1.9, 6.6), (3.5, 6.6), (4.6, 7.6), (4.9, 5.2), (4.7, 2.6), (3.6, 0.7), (1.8, 0.7), (0.7, 2.6), (0.5, 5.2), (0.8, 7.6)], circle_(1.75, 5.0, 0.74, 8), circle_(3.65, 5.0, 0.74, 8), [(2.4, 4.1), (3.0, 4.1), (2.7, 3.4), (2.4, 4.1)], [(1.2, 3.4), (1.7, 1.9)], [(4.2, 3.4), (3.7, 1.9)]], [(1.75, 5.0), (3.65, 5.0)]),
    'tenis': ([SHOE, [(2.7, 3.1), (3.4, 3.4)], [(3.4, 2.65), (4.1, 2.95)], [(4.1, 2.25), (4.8, 2.5)], [(x + 2.5, y + 3.9) for x, y in SHOE], [(5.2, 7.0), (5.9, 7.3)], [(5.9, 6.55), (6.6, 6.85)]], [(6.6, 0.8), (9.1, 4.7)])
}


def twinkle(c, vault, side, z, v, size, spin=0.0, points=4, lift=0.12, m=STAR):
    a = np.arange(points * 2) * math.pi / points + spin
    r = np.where(np.arange(points * 2) % 2, 0.36, 1.0) * size
    ring = vault.spot(side, z + np.cos(a) * r, v + np.sin(a) * r, lift)
    mid = vault.spot(side, z, v, lift + size * 0.1)
    patch(c, np.vstack([ring, mid]), [(q, (q + 1) % len(a), len(a)) for q in range(len(a))], m, vault.out(side, v))


def speck(c, vault, side, z, v, size, spin):
    for turn_ in (0, math.pi / 2)[:1 + (size > 0.12)]:
        a = np.arange(4) * math.pi / 2 + spin + turn_
        r = np.array((1.0, 0.3, 1.0, 0.3)) * size
        patch(c, vault.spot(side, z + np.cos(a) * r, v + np.sin(a) * r, 0.07), [(0, 1, 2, 3)], STAR, vault.out(side, v))


def constellation(c, vault, name, side, z0, v0, size):
    lines, stars = SIGNS[name]
    turn_ = lambda p: (z0 + side * p[0] * size, v0 + p[1] * size)
    seen = set()
    for line in lines:
        for a, b in zip(line, line[1:]):
            (za, va), (zb, vb) = turn_(a), turn_(b)
            long = math.hypot(zb - za, vb - va)
            n = max(1, int(math.ceil(long / 1.1)))
            t = np.linspace(0.06, 0.94, n + 1)
            across = np.array((-(vb - va), zb - za)) / max(long, 1e-6) * 0.075
            z, v = za + (zb - za) * t, va + (vb - va) * t
            rows = [vault.spot(side, z + s * across[0], v + s * across[1], 0.1) for s in (-1, 1)]
            c.sheet(np.stack(rows), STAR, vault.out(side, float(v.mean())))
        for p in line:
            key = (round(p[0], 1), round(p[1], 1))
            if key not in seen:
                seen.add(key)
                z, v = turn_(p)
                twinkle(c, vault, side, z, v, 0.3 + 0.12 * (len(seen) % 3 == 0), c.rng.random())
    for p in stars:
        z, v = turn_(p)
        twinkle(c, vault, side, z, v, 0.78, 0.3, 5, 0.16)


def shell(k):
    c = Clay(41)
    x0, x1, z0, z1 = HALL
    long, w, tall = x1 - x0, z1 - z0, 12.8
    arch_ = gate_arch(DOOR, SPRING, CREST)
    with c.at((x0 + x1) / 2, WARD, (z0 + z1) / 2, math.pi / 2):
        zs = np.linspace(-long / 2, long / 2, 17)
        for s in (-1, 1):
            face = lambda ys, m, o=0.0: c.sheet(np.stack([np.stack([np.full(len(zs), s * (w / 2 + o)), np.full(len(zs), y), zs], 1) for y in ys]), m, (s, 0, 0))
            face((-0.8, 1.7), FOOT, 0.35)
            face((1.7, 4.0), RUBBLE)
            face((4.0, 6.4, 8.8, 11.2, tall), CREAMY)
            c.rail([(s * (w / 2 + 0.2), 1.75, -long / 2), (s * (w / 2 + 0.2), 1.75, long / 2)], 0.6, 0.4, TRIM, (0, 1, 0), 0.1)
            c.rail([(s * (w / 2 + 0.3), tall - 0.7, -long / 2 - 0.3), (s * (w / 2 + 0.3), tall - 0.7, long / 2 + 0.3)], 0.7, 0.6, TRIM, (0, 1, 0), 0.14)
            for q in range(7):
                pane(c, 'great', (s * (w / 2 - 0.02), 3.1, (q - 3) * BAY), s * math.pi / 2, 1.08, AMBER, deep=0.42, thick=0.4)
            for q in range(8):
                z = (q - 3.5) * BAY
                buttress(c, (s * (w / 2 - 0.1), z), s * math.pi / 2, tall - 1.6, -0.6, 1.7, 1.25, BLOCK)
                with c.at(s * (w / 2 + 0.75), tall - 1.6, z):
                    c.lathe([(0.001, -0.8), (0.56, 0.0), (0.4, 0.66), (0.56, 1.95), (0.27, 3.0), (0.001, 4.5)], TRIM, 6)
        for s in (-1, 1):
            yaw = 0 if s > 0 else math.pi
            with c.at(0, 0, 0, yaw):
                z = long / 2
                up = lambda pts, zz: np.c_[pts, np.full(len(pts), zz)]
                c.sheet(np.stack([up(arch_, z), up(np.c_[arch_[:, 0], lerp(arch_[:, 1], tall + 0.2, 0.5)], z), up(np.c_[arch_[:, 0], np.full(len(arch_), tall + 0.2)], z)]), CREAMY, (0, 0, 1))
                for t in (-1, 1):
                    xs = np.linspace(DOOR, w / 2, 4) * t
                    for ys, m in (((-0.8, 1.7, 4.0), RUBBLE), ((4.0, 6.4, 8.8, 11.2, tall + 0.2), CREAMY)):
                        c.sheet(np.stack([np.stack([xs, np.full(4, y), np.full(4, z)], 1) for y in ys]), m, (0, 0, 1))
                    buttress(c, (t * (w / 2 - 0.4), z - 0.1), 0, tall + 0.4, -0.6, 1.5, 1.5, BLOCK)
                    c.tube([(t * 4.5, 5.6, z), (t * 4.5, 5.9, z + 0.6), (t * 4.5, 5.6, z + 0.9)], [0.08, 0.07, 0.06], TIMBER, 5, caps=(False, False))
                    lantern(c, (t * 4.5, 4.2, z + 0.9), 0.86)
                path = np.vstack([[(-DOOR, -0.2)], arch_, [(DOOR, -0.2)]])
                c.rail(up(path + unit(np.gradient(path, axis=0)) @ np.array([[0, 1], [-1, 0]]) * 0.32, z + 0.12), 0.9, 0.7, TRIM, (0, 0, 1), 0.16, caps=(False, False))
                line = np.vstack([[(-DOOR, -0.2)], [(-DOOR, 2.4)], arch_, [(DOOR, 2.4)], [(DOOR, -0.2)]])
                c.sheet(np.stack([up(line, zz) for zz in (z - SKIN, z)]), BLOCK, (1, 0, 0))
                c.disc(2.0, (0, 12.2, z + 0.14), AMBER, 20)
                torus(c, (0, 12.2, z + 0.14), 2.1, 0.34, TRIM, 18, 5)
                for q in range(5):
                    a = q * TAU / 5
                    c.rail([(0, 12.2, z + 0.24), (math.sin(a) * 2.0, 12.2 + math.cos(a) * 2.0, z + 0.24)], 0.16, 0.12, TRIM, (0, 0, 1), 0.03, caps=(False, False))
                solid_star(c, (0, CREST + 0.72, z + 0.5), 0.72, STAR, 0.3)
        slope, drop = roof(c, w, -long / 2, long / 2, tall, 14.6, TEAL, 1.5, 2, 7, 1.42, 0.9, 1.1, 1.3)
        for s in (-1, 1):
            for q in range(5):
                z = (q - 2) * 6.6
                x, y = slope.at(slope.length * (0.62 if q % 2 else 0.5))
                dormer(c, (s * (x + 0.1), y + drop(z) - 0.5, z), s * math.pi / 2, 1.9, 2.5, SEA, lit(c.rng, 0.0))
            for q in range(26):
                v = slope.length * c.rng.uniform(0.12, 0.92)
                z = c.rng.uniform(-long / 2, long / 2)
                x, y = slope.at(v)
                nx, ny = slope.normal(v)
                size = c.rng.uniform(0.45, 0.95)
                o = np.array((s * nx, ny, 0))
                u = np.array((s * ny, -nx, 0))
                a = np.arange(10) * math.pi / 5 + c.rng.random()
                r = np.where(np.arange(10) % 2, 0.46, 1.0) * size
                mid = np.array((s * x, y + float(drop(z)), z)) + o * 0.36
                ring = mid + (np.cos(a) * r)[:, None] * u + (np.sin(a) * r)[:, None] * np.array((0, 0, 1.0))
                patch(c, np.vstack([ring, mid + o * 0.1]), [(p, (p + 1) % 10, 10) for p in range(10)], STAR, o)
    k.clay(c, 'salao:fora')
    c = Clay(42)
    top = WARD + tall + 13.2
    fx, fz = (x0 + x1) / 2 + 2.0, (z0 + z1) / 2
    t = Tower(fx, fz, [(top - 3.2, 1.9, TRIM), (top + 0.4, 1.7, CREAMY), (top + 3.0, 1.8, None)], n=12, seed=43)
    t.body(c).course(c, top + 0.2, 0.36, 0.22).course(c, top + 2.7, 0.36, 0.24)
    ringed(c, t, top + 0.9, 6, 'arch', 0.72, towards(fx, fz), 0.0)
    h = Hat((fx, top + 3.0, fz), 1.95, 8.6, RIGHT + math.pi, ((0, 0), (0.4, -8), (0.7, 46), (1, 100)), 0.9, 0.42, 0.7, 0.2, n=12, rows=10, m=NIGHT, hem=0.17, seed=44, tip=0.09)
    h.build(c)
    h.sky(c, 7, (0.4, 0.62), (0.16, 0.6), False)
    k.clay(c, 'salao:flecha')
    mid = (x0 + x1) / 2
    for z, out in ((z0, -1), (z1, 1)):
        k.collider('box', (mid, WARD + 6.0, z + out * 0.15), half=(long / 2 + 0.1, 7.0, 0.9))
        plank_box(k, (mid, WARD + 12.4, z + out * 1.4), (mid, WARD + tall + 14.2, (z0 + z1) / 2), long / 2 + 0.6, 0.6)
    for x, out in ((x0, 1), (x1, -1)):
        for t in (-1, 1):
            k.collider('box', (x + out * 0.3, WARD + 6.0, (z0 + z1) / 2 + t * 5.8), half=(0.62, 7.0, 2.28))
        k.collider('box', (x + out * 0.3, WARD + 11.2, (z0 + z1) / 2), half=(0.62, 2.6, 3.7))


def stained(c, at, a, scale, seed):
    shape = outline('great')[0] * scale
    pane(c, 'great', at, a, scale, VIOLET, deep=0.3, thick=0.3, bars=False)
    low, high, wide = shape[:, 1].min(), shape[:, 1].max(), shape[:, 0].max()
    tones = (PINK, AMBER, MINTY, VIOLET)
    with c.at(*at, yaw=a):
        for y in (0.12, 0.34, 0.56):
            level = low + (high - low) * y
            size = wide * 0.44
            for s in (-1, 1):
                m = tones[(seed + int(y * 10) + (s > 0)) % 3]
                x = s * wide * 0.5
                c.face([(x, level - size * 1.35, 0.09), (x + size, level, 0.09), (x, level + size * 1.35, 0.09), (x - size, level, 0.09)], m, (0, 0, 1))
        solid_star(c, (0, low + (high - low) * 0.77, 0.1), wide * 0.72, AMBER, 0.02)
        bar = 0.06
        c.face([(-bar, low, 0.13), (bar, low, 0.13), (bar, low + (high - low) * 0.66, 0.13), (-bar, low + (high - low) * 0.66, 0.13)], BRASS, (0, 0, 1))
        for t in (0.23, 0.45, 0.66):
            y = low + (high - low) * t
            c.face([(-wide, y - bar, 0.14), (wide, y - bar, 0.14), (wide, y + bar, 0.14), (-wide, y + bar, 0.14)], BRASS, (0, 0, 1))


def inside(k):
    x0, x1, z0, z1 = HALL
    vault = Vault()
    arch_ = gate_arch(DOOR, SPRING, CREST)
    base = ((x0 + x1) / 2, WARD, (z0 + z1) / 2, math.pi / 2)
    c = Clay(131)
    with c.at(*base):
        zs = np.linspace(-FAR, FAR, 19)
        for s in (-1, 1):
            wall = lambda ys, m: c.sheet(np.stack([np.stack([np.full(len(zs), s * INNER), np.full(len(zs), y), zs], 1) for y in ys]), m, (-s, 0, 0))
            wall((0.0, 1.5), RUBBLE)
            wall((1.5, 3.4, 5.4, 7.4, FOOT_V), BLUSH)
            c.rail([(s * (INNER - 0.05), 1.5, -FAR), (s * (INNER - 0.05), 1.5, FAR)], 0.34, 0.26, TRIM, (0, 1, 0), 0.06, caps=(False, False))
            c.rail([(s * (INNER - 0.05), FOOT_V, -FAR), (s * (INNER - 0.05), FOOT_V, FAR)], 0.6, 0.44, TRIM, (0, 1, 0), 0.1, caps=(False, False))
            for q in range(7):
                if s < 0 and 2 <= q <= 4:
                    continue
                stained(c, (s * (INNER - 0.02), 2.2, (q - 3) * BAY), -s * math.pi / 2, 0.98, q)
            for q in range(8):
                z = (q - 3.5) * BAY
                with c.at(s * (INNER - 0.12), 0, z):
                    if s < 0 and abs(z) < 5:
                        c.lathe([(0.001, 8.2), (0.24, 8.45), (0.42, FOOT_V - 0.8), (0.68, FOOT_V - 0.3)], TRIM, 8)
                        continue
                    c.lathe([(0.62, 0.0), (0.62, 0.7), (0.38, 1.1), (0.33, FOOT_V - 1.5), (0.4, FOOT_V - 1.1), (0.68, FOOT_V - 0.3)], TRIM, 8)
                    torus(c, (0, FOOT_V - 1.35, 0), 0.38, 0.1, BRASS, 8, 3, (0, 1, 0))
            v = np.linspace(0, vault.long, 9)
            cells = np.linspace(-FAR, FAR, 23)
            c.sheet(np.stack([np.stack([vault.spot(s, z, q) for z in cells]) for q in v]), NIGHT, (-s, -1, 0))
        for q in range(8):
            z = (q - 3.5) * BAY
            v = np.linspace(0, vault.long, 9)
            path = np.vstack([vault.spot(1, z, v, 0.1), vault.spot(-1, z, v[-2::-1], 0.1)])
            c.rail(path, 0.42, 0.3, TRIM, (0, 0, 1), 0.08, caps=(False, False), skip=(0, 1, 2) if q else (4, 5, 6))
        c.rail([(0, TOP_V - 0.1, -FAR), (0, TOP_V - 0.1, 0), (0, TOP_V - 0.1, FAR)], 0.46, 0.34, BRASS, (0, 1, 0), 0.08, caps=(False, False))
        for s in (-1, 1):
            with c.at(0, 0, 0, 0 if s > 0 else math.pi):
                z = FAR
                up = lambda pts, zz: np.c_[pts, np.full(len(pts), zz)]
                roofline = vault.level(arch_[:, 0])
                c.sheet(np.stack([up(np.c_[arch_[:, 0], lerp(arch_[:, 1], roofline, t)], z) for t in (0, 0.3, 0.65, 1)]), BLUSH, (0, 0, -1))
                for t in (-1, 1):
                    xs = np.linspace(DOOR, INNER, 5) * t
                    c.sheet(np.stack([np.stack([xs, np.full(5, y), np.full(5, z)], 1) for y in (0, 1.5)]), RUBBLE, (0, 0, -1))
                    rise = vault.level(xs)
                    c.sheet(np.stack([np.stack([xs, lerp(1.5, rise, q), np.full(5, z)], 1) for q in (0, 0.25, 0.5, 0.75, 1)]), BLUSH, (0, 0, -1))
                    half = arch_[: len(arch_) // 2 + 1]
                    leaf = np.vstack([[(-DOOR, 0.06)], half, [(0, 0.06)]])
                    leaf = np.c_[(leaf[:, 0] + DOOR) * 0.98 + DOOR + 0.1, leaf[:, 1] * 0.985]
                    leaf[:, 0] *= t
                    panel(c, up(leaf, z - 0.3), MAUVE, (0, 0, -1))
                    c.rail(up(np.vstack([leaf, leaf[:1]]), z - 0.32), 0.24, 0.22, TIMBER, (0, 0, 1), 0.04, caps=(False, False))
                    for y in (1.5, 4.2):
                        plank(c, (t * (DOOR + 0.15), y, z - 0.38), (t * (DOOR * 2 - 0.3), y, z - 0.38), 0.34, 0.1, BRASS, step=9)
                    solid_star(c, (t * (DOOR + 1.75), 2.9, z - 0.36), 0.55, STAR, 0.2)
                path = np.vstack([[(-DOOR, -0.1)], arch_, [(DOOR, -0.1)]])
                c.rail(up(path + unit(np.gradient(path, axis=0)) @ np.array([[0, 1], [-1, 0]]) * 0.22, z - 0.06), 0.6, 0.4, TRIM, (0, 0, 1), 0.1, caps=(False, False))
                c.disc(1.5, (0, 12.4, z - 0.12), VIOLET, 18, (0, 0, -1))
                torus(c, (0, 12.4, z - 0.12), 1.6, 0.28, TRIM, 16, 5)
                solid_star(c, (0, 12.4, z - 0.2), 0.95, STAR, 0.14)
    k.clay(c, 'interior:paredes', detail=True)
    c = Clay(132)
    with c.at(*base):
        for name, side, z, v, size in (('chaves', 1, -15.4, 3.1, 0.86), ('coruja', 1, -4.0, 2.3, 0.88), ('foguete', 1, 9.0, 1.7, 0.8), ('jipe', -1, 9.6, 3.2, 0.8), ('tenis', -1, -5.6, 2.2, 0.76)):
            constellation(c, vault, name, side, z, v, size)
        for q in range(150):
            side = 1 if q % 2 else -1
            speck(c, vault, side, c.rng.uniform(-17.8, 17.8), c.rng.uniform(0.7, vault.long - 0.6), c.rng.choice((0.08, 0.1, 0.14, 0.2)), c.rng.random())
    k.clay(c, 'interior:ceu', shadow=False, detail=True)
    c = Clay(133)
    with c.at(*base):
        xs, zs = np.linspace(-INNER, INNER, 9), np.linspace(-FAR - SKIN, FAR + SKIN, 21)
        for i in range(8):
            for j in range(20):
                a, b = (xs[i], zs[j]), (xs[i + 1], zs[j + 1])
                if b[0] > -WELL + 1e-3 and a[0] < WELL - 1e-3 and -15.0 < (a[1] + b[1]) / 2 < 15.0:
                    if a[0] < -WELL:
                        b = (-WELL, b[1])
                    elif b[0] > WELL:
                        a = (WELL, a[1])
                    else:
                        continue
                c.sheet(np.array([[(a[0], 0.03, a[1]), (b[0], 0.03, a[1])], [(a[0], 0.03, b[1]), (b[0], 0.03, b[1])]]), SLAB if (i + j) % 2 else FOOT, (0, 1, 0))
        reach = zs[np.abs(zs) < 15.4].max()
        for s in (-1, 1):
            c.rail([(s * (WELL + 0.12), 0.02, -reach), (s * (WELL + 0.12), 0.02, 0), (s * (WELL + 0.12), 0.02, reach)], 0.26, 0.06, BRASS, (0, 1, 0), 0.02)
            c.sheet(np.array([[(s * WELL, -0.5, -reach), (s * WELL, -0.5, reach)], [(s * WELL, 0.03, -reach), (s * WELL, 0.03, reach)]]), BLOCK, (-s, 0, 0))
            c.rail([(-WELL, 0.02, s * reach), (WELL, 0.02, s * reach)], 0.26, 0.06, BRASS, (0, 1, 0), 0.02)
            c.sheet(np.array([[(-WELL, -0.5, s * reach), (WELL, -0.5, s * reach)], [(-WELL, 0.03, s * reach), (WELL, 0.03, s * reach)]]), BLOCK, (0, 0, -s))
        count = 18
        for q in range(1, count):
            z = lerp(-reach, reach, q / count)
            c.rail([(-WELL, -0.02, z), (WELL, -0.02, z)], 0.12, 0.12, BRASS, (0, 1, 0), 0.02, caps=(False, False))
        for x in (-WELL / 3, WELL / 3):
            c.rail([(x, -0.03, -reach), (x, -0.03, 0), (x, -0.03, reach)], 0.09, 0.1, BRASS, (0, 1, 0), 0.02, caps=(False, False))
    k.clay(c, 'interior:piso', shadow=False, detail=True)
    c = Clay(134)
    with c.at(*base):
        c.sheet(np.array([[(-WELL, 0.022, -reach), (WELL, 0.022, -reach)], [(-WELL, 0.022, reach), (WELL, 0.022, reach)]]), 'glass_clear', (0, 1, 0))
    k.clay(c, 'interior:vidro', shadow=False, detail=True)


def dish(c, kind, rng):
    if kind == 0:
        c.lathe([(0.001, 0.0), (0.3, 0.02), (0.32, 0.14), (0.3, 0.16)], 'planks_yellow', 7)
        c.lathe([(0.3, 0.15), (0.2, 0.23), (0.001, 0.25)], 'thatch', 7)
        solid_star(c, (0, 0.25, 0), 0.1, TRIM, 0.3)
    elif kind == 1:
        for r, y in ((0.34, 0.06), (0.25, 0.26), (0.15, 0.44)):
            c.lathe([(r, y), (r, y + 0.17), (r * 0.94, y + 0.2), (0.001, y + 0.2)], PINK if y < 0.2 else TRIM, 7)
        c.lathe([(0.41, 0.0), (0.12, 0.06)], BRASS, 7)
        solid_star(c, (0, 0.8, 0), 0.16, STAR, 0.3)
    elif kind == 2:
        for s in (-1, 1):
            with c.at(s * 0.14, 0, rng.uniform(-0.1, 0.1)):
                c.lathe([(0.09, 0.0), (0.03, 0.06), (0.03, 0.16), (0.12, 0.26), (0.12, 0.38), (0.001, 0.3)], BRASS, 6)
    elif kind == 3:
        c.lathe([(0.25, 0.0), (0.06, 0.08), (0.05, 0.5), (0.08, 0.55)], BRASS, 6)
        for s in (-1, 0, 1):
            c.tube([(0, 0.4, 0), (s * 0.18, 0.44, 0), (s * 0.24, 0.6, 0)], 0.032, BRASS, 4, caps=(False, False))
            c.tube([(s * 0.24, 0.58, 0), (s * 0.24, 0.84, 0)], 0.045, 'cloth_white', 5)
            c.tube([(s * 0.24, 0.84, 0), (s * 0.24, 0.92, 0), (s * 0.24, 1.02, 0)], [0.03, 0.05, 0.005], 'bulb_warm', 4, caps=(False, False))
    elif kind == 4:
        y = 0.0
        for q in range(rng.choice((2, 3, 4))):
            h = rng.uniform(0.07, 0.12)
            c.slab((0.36, h, 0.5), (0, y, 0), ('cloth_blue', 'cloth_red', 'cloth_green', MAUVE)[(q + int(rng.random() * 4)) % 4], rng.uniform(-0.4, 0.4), skip=('bottom',))
            y += h
    elif kind == 5:
        for s in (-1, 1):
            c.face([(0, 0.05, -0.3), (s * 0.3, 0.13, -0.3), (s * 0.34, 0.08, -0.3), (s * 0.34, 0.08, 0.3), (s * 0.3, 0.13, 0.3), (0, 0.05, 0.3)], 'cloth_white', (0, 1, 0))
        c.slab((0.74, 0.04, 0.66), (0, 0.02, 0), 'cloth_blue', skip=('bottom',))
    elif kind == 6:
        c.lathe([(0.001, 0.0), (0.2, 0.02), (0.31, 0.14), (0.28, 0.3), (0.1, 0.36), (0.001, 0.34)], 'planks_yellow', 9)
        c.tube([(0, 0.33, 0), (0.03, 0.44, 0.02)], [0.04, 0.02], 'hedge', 5)
    else:
        c.lathe([(0.3, 0.0), (0.34, 0.05), (0.32, 0.06), (0.1, 0.03)], TRIM, 8)
        for q in range(3):
            a = q * TAU / 3
            sausage(c, [(math.cos(a) * 0.12 - 0.07, 0.12, math.sin(a) * 0.12), (math.cos(a) * 0.12 + 0.07, 0.13, math.sin(a) * 0.12)], 0.07, 'thatch', 4)


def table(c, x, z0, z1, rng):
    long = z1 - z0
    mid = (z0 + z1) / 2
    c.box((1.5, 0.14, long), (x, 0.92, mid), MAUVE, c=0.04, bottom=True, along='z')
    c.sheet(np.array([[(x - 0.42, 0.998, z0 - 0.02), (x + 0.42, 0.998, z0 - 0.02)], [(x - 0.42, 0.998, z1 + 0.02), (x + 0.42, 0.998, z1 + 0.02)]]), 'cloth_blue', (0, 1, 0))
    for s in (-1, 1):
        c.rail([(x + s * 0.45, 1.0, z0), (x + s * 0.45, 1.0, z1)], 0.07, 0.02, BRASS, (0, 1, 0), 0.005, caps=(False, False))
        c.box((0.46, 0.1, long - 0.3), (x + s * 1.18, 0.5, mid), MAUVE, c=0.03, bottom=True, along='z')
    for q in range(max(2, int(long / 3.2) + 1)):
        z = lerp(z0 + 0.6, z1 - 0.6, q / max(1, int(long / 3.2)))
        c.slab((1.1, 0.86, 0.16), (x, 0, z), TIMBER, skip=('top', 'bottom'))
        for s in (-1, 1):
            c.slab((0.34, 0.46, 0.14), (x + s * 1.18, 0, z), TIMBER, skip=('top', 'bottom'))
    order = [3, 0, 2, 5, 1, 7, 4, 2, 6, 3, 5, 0, 2, 4, 7, 1]
    n = int(long / 1.0)
    for q in range(n):
        z = z0 + 0.5 + q * (long - 1.0) / max(1, n - 1)
        with c.at(x + rng.uniform(-0.3, 0.3) * (order[q % 16] not in (1, 3)), 1.0, z, yaw=rng.uniform(-0.5, 0.5)):
            dish(c, order[(q + int(x > 0) * 5) % 16], rng)


def chandelier(c, z, y):
    with c.at(0, y, z):
        torus(c, (0, 0, 0), 2.3, 0.2, BRASS, 20, 4, (0, 1, 0))
        torus(c, (0, 0.9, 0), 1.25, 0.14, BRASS, 14, 3, (0, 1, 0))
        for q in range(4):
            a = q * TAU / 4 + 0.4
            c.tube([(math.sin(a) * 2.3, 0.05, math.cos(a) * 2.3), (math.sin(a) * 1.25, 0.9, math.cos(a) * 1.25), (0, 2.6, 0)], 0.05, BRASS, 5, caps=(False, False))
        c.tube([(0, 2.5, 0), (0, TOP_V - y, 0)], 0.055, BRASS, 5, caps=(False, False))
        solid_star(c, (0, 0.2, 0), 0.8, STAR, 0.34)
        for q in range(12):
            a = q * TAU / 12
            r, h = (2.3, 0.1) if q % 3 else (1.25, 1.0)
            x_, z_ = math.sin(a) * r, math.cos(a) * r
            c.tube([(x_, h, z_), (x_, h + 0.42, z_)], 0.085, 'cloth_white', 5, caps=(False, True))
            c.tube([(x_, h + 0.42, z_), (x_, h + 0.54, z_), (x_, h + 0.76, z_)], [0.05, 0.085, 0.006], 'bulb_warm', 5, caps=(False, False))


def furniture(k):
    x0, x1, z0, z1 = HALL
    base = ((x0 + x1) / 2, WARD, (z0 + z1) / 2, math.pi / 2)
    rng = random.Random(77)
    c = Clay(141)
    tables = ((5.55, -15.6, -4.2), (5.55, 4.2, 15.6), (-5.55, -15.6, -7.6), (-5.55, 7.6, 15.6))
    with c.at(*base):
        for x, a, b in tables:
            table(c, x, a, b, rng)
        for z in (-11.0, 0.0, 11.0):
            chandelier(c, z, 10.6)
        with c.at(5.6, 0, 0):
            c.lathe([(1.1, 0.0), (1.12, 0.3), (0.95, 0.4), (0.6, 0.55), (0.5, 1.3), (0.8, 1.5), (0.8, 1.62), (0.4, 1.66)], BLOCK, 14)
            torus(c, (0, 1.56, 0), 0.84, 0.1, BRASS, 16, 4, (0, 1, 0))
            with c.at(0, 2.62, 0):
                globe(c, 0.86, 'glow_ice', 2)
    k.clay(c, 'interior:mesas', detail=True)
    c = Clay(142)
    with c.at(*base):
        deep = 2.5
        c.box((deep, 0.5, 12.4), (-INNER + deep / 2, 0.25, 0), MAUVE, c=0.05, along='z')
        c.rail([(-INNER + deep, 0.5, -6.2), (-INNER + deep, 0.5, 6.2)], 0.2, 0.14, BRASS, (0, 1, 0), 0.03)
        for q in range(9):
            solid_star(c, (-INNER + deep + 0.06, 0.24, (q - 4) * 1.45), 0.15, STAR, 0.3, math.pi / 2)
        wide, high, low = 8.4, 4.72, 1.7
        for s in (-1, 1):
            c.rail([(-INNER + 0.3, low - 0.35, s * (wide / 2 + 0.2)), (-INNER + 0.3, low + high + 0.35, s * (wide / 2 + 0.2))], 0.4, 0.34, BRASS, (1, 0, 0), 0.06)
            n = 9
            folds = np.linspace(0, 1, n)
            rows = []
            for t in np.linspace(0, 1, 6):
                y = lerp(0.52, 7.5, t)
                span = 1.75 * (1 - 0.42 * math.sin(t * math.pi))
                zz = s * (wide / 2 + 0.55 + folds * span)
                rows.append(np.stack([-INNER + 0.5 + 0.14 * np.cos(folds * math.pi * 6), np.full(n, y), zz], 1))
            c.sheet(np.stack(rows), 'cloth_blue', (1, 0, 0))
            for j, way in ((-1, s), (0, -s)):
                hem = np.array([row[j] for row in rows])
                c.sheet(np.stack([hem, np.c_[np.full(len(hem), -INNER), hem[:, 1:]]]), 'cloth_blue', (0, 0, way))
            torus(c, (-INNER + 0.5, 3.9, s * (wide / 2 + 1.05)), 0.62, 0.13, BRASS, 10, 4, (0, 1, 0))
        for y in (low - 0.32, low + high + 0.32):
            c.rail([(-INNER + 0.3, y, -wide / 2 - 0.4), (-INNER + 0.3, y, wide / 2 + 0.4)], 0.4, 0.34, BRASS, (1, 0, 0), 0.06)
        n = 25
        u = np.linspace(-1, 1, n)
        top = np.stack([-INNER + 0.72 + 0.12 * np.cos(u * math.pi * 9), np.full(n, 8.2), u * 6.3], 1)
        low_ = top.copy()
        low_[:, 1] = 7.15 - 0.55 * np.abs(np.sin(u * math.pi * 2.5))
        c.sheet(np.stack([low_, top]), 'cloth_red', (1, 0, 0))
        for j, way in ((0, -1), (-1, 1)):
            hem = np.array([low_[j], top[j]])
            c.sheet(np.stack([hem, np.c_[np.full(2, -INNER), hem[:, 1:]]]), 'cloth_red', (0, 0, way))
        c.rail([(-INNER + 0.7, 8.25, -6.5), (-INNER + 0.7, 8.25, 6.5)], 0.26, 0.24, BRASS, (1, 0, 0), 0.05)
        solid_star(c, (-INNER + 0.98, 8.35, 0), 0.8, STAR, 0.24, math.pi / 2)
        with c.at(-INNER + 1.7, 0.5, 5.2, math.pi / 2 - 0.4):
            c.lathe([(0.34, 0.0), (0.3, 0.1), (0.1, 0.2), (0.09, 1.0), (0.16, 1.1)], TIMBER, 8)
            c.box((0.8, 0.07, 0.56), (0, 1.2, 0), MAUVE, pitch=0.42, c=0.02, bottom=True)
            with c.at(0, 1.25, 0.02, pitch=0.42):
                dish(c, 5, rng)
    k.clay(c, 'interior:palco', detail=True)
    to = lambda x, y, z: (base[0] + z, WARD + y, base[2] - x)
    k.screen('salao', to(-INNER + 0.36, 1.7 + 4.72 / 2, 0), 0.0, 8.4, 4.72, kind='about')
    for x, a, b in tables:
        p = to(x, 0.55, (a + b) / 2)
        k.collider('box', p, half=((b - a) / 2, 0.6, 1.42), surface='wood')
    k.collider('box', to(-INNER + 1.25, 0.25, 0), half=(6.2, 0.3, 1.25), surface='wood')
    k.collider('cylinder', to(5.6, 1.4, 0), radius=0.95, height=3.0)
    for z in (-11.0, 0.0, 11.0):
        k.lamp(to(0, 10.2, z), '#ffc87a', 620, 0.8)
        k.lamp(to(0, 13.2, z), '#7f8cff', 160, 0.8)
    for x, a, b in tables:
        for z in np.arange(a + 1.4, b, 3.4):
            k.lamp(to(x, 2.2, float(z)), LAMPLIGHT, 62, 0.25)
    k.wash(to(-1.5, 6.8, 0), to(-INNER, 2.6, 0), 320, (5.0, 0.6), '#ffd9a0', 140.0)
    k.lamp(to(4.9, 3.2, 0), '#a8e4ff', 70, 0.4)
    k.point('lights', to(0, 9.2, 0), 0.0, radius=6.0, height=3.2, count=44)
    k.point('books', to(0, 7.8, 0), 0.0, radius=5.2, height=2.6, count=14)
    k.point('sound', to(0, 0, 0), math.pi / 2, kind='hall', radius=19, width=16, height=16)


def unfinished(k):
    x0, x1, z0, z1 = HALL
    base = ((x0 + x1) / 2, WARD, (z0 + z1) / 2, math.pi / 2)
    vault = Vault()
    c = Clay(143)
    at, low, high = 6.74, np.array((-4.95, 0.0)), np.array((-6.82, 10.4))
    step = lambda t: low + (high - low) * t
    with c.at(*base):
        for side in (-1, 1):
            c.rail([(low[0], low[1], at + side * 0.27), (high[0], high[1], at + side * 0.27)], 0.09, 0.12, TIMBER, (1, 0, 0), caps=(False, True), profile=SQUARE)
        for q in range(17):
            x, y = step((q + 0.8) / 17.6)
            c.tube([(x, y, at - 0.27), (x, y, at + 0.27)], 0.035, ASH, 4, caps=(False, False))
        x, y = step(0.8)
        with c.at(x + 0.24, y - 0.62, at):
            c.lathe([(0.001, 0.0), (0.2, 0.02), (0.26, 0.44), (0.23, 0.36), (0.001, 0.35)], BRASS, 8)
            c.disc(0.225, (0, 0.38, 0), STAR, 8, (0, 1, 0))
            c.tube([(0.05, 0.3, 0.04), (0.2, 0.86, 0.12)], 0.028, TIMBER, 4)
            c.tube([(0, 0.4, 0.24), (0, 0.72, 0.0), (0, 0.4, -0.24)], 0.015, TIMBER, 3, caps=(False, False))
        c.disc(0.2, (-4.72, 0.034, at - 0.62), STAR, 9, (0, 1, 0))
        c.disc(0.1, (-4.42, 0.034, at - 0.42), STAR, 7, (0, 1, 0))
        a = np.arange(10) * math.pi / 5 + 0.3
        ring = lambda size, lift: vault.spot(-1, at + np.cos(a) * np.where(np.arange(10) % 2, 0.46, 1.0) * size, 2.0 + np.sin(a) * np.where(np.arange(10) % 2, 0.46, 1.0) * size, lift)
        full = np.vstack([ring(1.05, 0.13), vault.spot(-1, at, 2.0, 0.2)])
        patch(c, full, [(q, (q + 1) % 10, 10) for q in range(2, 8)], STAR, vault.out(-1, 2.0))
        chalk = np.vstack([ring(1.12, 0.1), ring(1.0, 0.1)])
        patch(c, chalk, [(q, (q + 1) % 10, (q + 1) % 10 + 10, q + 10) for q in range(10)], 'cloth_white', vault.out(-1, 2.0))
        x, y = step(0.2)
        c.slab((0.07, 0.66, 1.24), (x + 0.14, y - 0.3, at), TRIM, roll=-0.18)
        c.rail([(x + 0.2, y + 0.4, at - 0.66), (x + 0.2, y + 0.4, at + 0.66)], 0.08, 0.08, MAUVE, (0, 1, 0), profile=SQUARE)
    k.clay(c, 'interior:escada', detail=True)
    k.text('SKY UNDER\nCONSTRUCTION||CÉU EM\nOBRAS', (base[0] + at, WARD + y + 0.06, base[2] - (x + 0.24)), 0.0, size=0.19, color='#3a2a63', pitch=0.18)


def star_hall(k):
    shell(k)
    inside(k)
    furniture(k)
    unfinished(k)
