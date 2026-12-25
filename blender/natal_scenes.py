from natal_square import *

ICE_BLUE = '#8fd0ff'


def bonfire(v):
    x, z = plan.FIRE
    s = Site(v, 'fogueira', (x, z), facing(x, z, -4, -300), 1401, y=LEVEL)
    c = s.c
    mound(c, 0, 0, 0, 2.0, 2.0, 0.1, n=12, rings=2, seed=3, m='dirt', sink=0.05)
    for q in range(11):
        a = q * TAU / 11
        slab(c, (0.56, 0.36 + 0.08 * (q % 3), 0.42), (math.sin(a) * 1.25, -0.05, math.cos(a) * 1.25), STONE, a, skip=())
    for q in range(8):
        a = q * TAU / 8 + 0.2
        lean = 0.16 + 0.05 * (q % 3)
        c.tube([(math.sin(a) * 0.95, 0.02, math.cos(a) * 0.95), (math.sin(a) * 0.5, 0.75, math.cos(a) * 0.5), (-math.sin(a) * lean, 1.62 + 0.12 * (q % 2), -math.cos(a) * lean)], [0.15, 0.13, 0.09], 'bark', 6)
    for q in range(5):
        a = q * 1.26
        c.tube([(math.sin(a) * 0.7, 0.12, math.cos(a) * 0.7), (-math.sin(a) * 0.6, 0.2, -math.cos(a) * 0.6)], 0.13, 'bark', 6)
    for q, a in enumerate((-2.35, -1.35, -0.4, 1.35, 2.35)):
        with c.at(math.sin(a) * 3.3, 0, math.cos(a) * 3.3, yaw=a):
            c.tube([(-1.0, 0.3, 0), (0, 0.32, 0.05), (1.0, 0.3, 0)], 0.27, 'bark', 9)
            c.sheet(np.array([[(px, 0.52, pz) for px in (-0.98, 0, 0.98)] for pz in (-0.15, 0.17)]), 'wood_plain', (0, 1, 0))
            for sx in (-0.6, 0.6):
                slab(c, (0.24, 0.2, 0.6), (sx, -0.04, 0), WOOD, skip=())
            loaf(c, [(-0.98, 0.51, 0.1), (-0.72, 0.51, 0.1), (-0.5, 0.51, 0.08)], 0.34, 0.11, slim=True)
        s.solid((2.1, 0.55, 0.55), (math.sin(a) * 3.3, 0, math.cos(a) * 3.3), a)
    for a, side in ((-2.35, 0.35), (-1.35, -0.35), (1.35, 0.2)):
        px, pz = math.sin(a) * 3.28 + math.cos(a) * side, math.cos(a) * 3.28 - math.sin(a) * side
        s.spot((px, 0, pz), a + math.pi, 'sit', 0.52)
    for a, r, pose in ((0.45, 2.45, 'idle'), (1.95, 2.35, 'talk'), (-0.85, 2.4, 'listen'), (3.0, 2.5, 'idle')):
        s.spot((math.sin(a) * r, 0, math.cos(a) * r), a + math.pi, pose)
    with c.at(3.7, 0, -1.6, yaw=0.5):
        for q in range(3):
            a = q * TAU / 3
            c.tube([(math.sin(a) * 0.95, 0, math.cos(a) * 0.95), (0, 2.05, 0)], 0.05, WOOD, 5)
        c.tube([(0, 1.95, 0), (0, 1.2, 0)], 0.018, IRON, 3)
        c.lathe([(0.05, 0.52), (0.34, 0.6), (0.46, 0.86), (0.4, 1.1), (0.46, 1.17), (0.36, 1.17), (0.34, 1.04), (0.02, 1.02)], IRON, 11)
        mound(c, 0, 0, 0, 0.6, 0.6, 0.12, n=7, rings=2, seed=4, m='bark')
    s.point('fire', (3.7, 0.12, -1.6), size=0.4)
    s.point('smoke', (3.7, 1.2, -1.6), size=0.35)
    s.point('fire', (0, 0.25, 0), size=1.5)
    s.point('sound', (0, 0.6, 0), kind='fire', radius=16)
    s.lamp((0, 1.3, 0), 620, FLAME, 0.6)
    s.drum(1.35, 1.0)
    return s


def bandstand(v):
    x, z = plan.STAND
    s = Site(v, 'coreto', (x, z), facing(x, z), 1411, y=LEVEL)
    c = s.c
    R, n, floor = 2.95, 8, 0.72
    fold = round_fold(lambda q: np.full(np.shape(q), R - 0.12), R)
    masonry(c, 0, TAU * R, -0.1, floor - 0.16, STONE, (0.95, 0.5), 0.14, fold)
    c.lathe([(0.02, floor), (R + 0.08, floor), (R + 0.14, floor - 0.06), (R + 0.12, floor - 0.2), (R - 0.12, floor - 0.24)], PALE, 16)
    ring_ = [(math.sin((q + 0.5) * TAU / n) * (R - 0.22), math.cos((q + 0.5) * TAU / n) * (R - 0.22)) for q in range(n)]
    top = 3.5
    for q, (px, pz) in enumerate(ring_):
        post(c, px, pz, floor - 0.05, top, 0.27, step=1.4, bands=(1.02,) if q % 2 else ())
        a, b = ring_[q], ring_[(q + 1) % n]
        out = (a[0] + b[0], 0, a[1] + b[1])
        c.rail([(a[0], top, a[1]), (b[0], top, b[1])], 0.3, 0.28, WOOD, out, profile=FLAT)
        for t in (0.0, 1.0):
            p, w = (a, b) if t == 0 else (b, a)
            bent(c, (p[0], top - 0.75, p[1]), (lerp(p[0], w[0], 0.34), top - 0.1, lerp(p[1], w[1], 0.34)), 0.11, 0.13, (0, 0.08, 0), WOOD, out, 4, plain=True)
        if q not in (n - 1,):
            for y in (floor + 0.42, floor + 0.86):
                c.rail([(a[0], y, a[1]), (b[0], y, b[1])], 0.09, 0.1, PALE, out, profile=FLAT, caps=(False, False))
            path = catenary((a[0] * 1.03, floor + 0.9, a[1] * 1.03), (b[0] * 1.03, floor + 0.9, b[1] * 1.03), 0.2, 5)
            sprig(c, path, 0.09, step=0.34)
        string_lights(c, (a[0] * 1.07, top - 0.02, a[1] * 1.07), (b[0] * 1.07, top - 0.02, b[1] * 1.07), 0.3, 0.42, 0.06)
    slope = swoop(R + 0.95, 3.0, 1.32, 0.1, 9, 0.05)
    rest = float(np.interp(R - 0.22, slope.p[:, 0], slope.p[:, 1]))
    slope = Slope(slope.p + (0, top + 0.29 - rest))
    cone(c, slope, 17, 18)
    under = lambda r: float(np.interp(r, slope.p[:, 0], slope.p[:, 1])) - 0.2
    for q in range(2 * n):
        a = (q + 0.5) * math.pi / n
        reach = [(r, under(r)) for r in (R - 1.0, R - 0.22, R + 0.4, R + 0.86)]
        c.rail([(math.sin(a) * r, y, math.cos(a) * r) for r, y in reach], 0.13, 0.17, PALE, (0, 1, 0), profile=FLAT)
    finial(c, (0, float(slope.p[0, 1]) - 0.1, 0), 1.3)
    steps(c, 0, R - 0.05, 1.7, floor, STONE)
    with c.at(-1.35, floor, -0.9, yaw=0.5):
        c.lathe([(0.02, 0.34), (0.56, 0.34), (0.6, 0.42), (0.6, 0.78), (0.56, 0.86), (0.02, 0.86)], 'paint_red', 14)
        for y in (0.36, 0.82):
            c.lathe([(0.6, y - 0.04), (0.64, y - 0.02), (0.64, y + 0.04), (0.6, y + 0.05)], GOLD, 14)
        c.lathe([(0.02, 0.87), (0.56, 0.87)], 'canvas', 14)
        for q in range(3):
            a = q * TAU / 3
            c.tube([(math.sin(a) * 0.45, 0, math.cos(a) * 0.45), (math.sin(a) * 0.4, 0.4, math.cos(a) * 0.4)], 0.04, WOOD, 4)
    with c.at(1.5, floor, -0.95, yaw=-0.45):
        for sx in (-1, 1):
            bar(c, (sx * 0.86, 0, 0), (sx * 0.8, 1.75, 0), 0.12, 0.12, WOOD)
            c.box((0.12, 0.1, 0.6), (sx * 0.86, 0, 0), WOOD, c=0.02, along='z')
        horn(c, (-1.05, 1.7, 0), (1.05, 1.7, 0), 0.15, 0.16, lift=0.16)
        for q in range(6):
            r = 0.15 - 0.013 * q
            c.lathe_at((-0.62 + q * 0.25, 1.62 - r * 2.3 - 0.06, 0), [(r, 0.0), (r * 0.98, r * 0.3), (r * 0.7, r * 0.9), (r * 0.55, r * 1.7), (r * 0.2, r * 2.2), (0.01, r * 2.3)], GOLD, 9)
    s.spot((-1.55, floor, -1.55), 0.35, 'clap')
    s.spot((1.62, floor, -1.35), -0.25, 'talk')
    s.spot((0.1, floor, 0.55), 0.0, 'cheer')
    s.spot((-0.35, floor, -1.6), 0.0, 'dance')
    for dx, dz, pose in ((-1.7, 5.2, 'dance'), (-0.5, 5.9, 'dance'), (0.9, 5.4, 'clap'), (2.1, 5.8, 'photo')):
        s.spot((dx, 0, dz), math.pi + dx * -0.1, pose)
    s.place('lampiao', (0, top - 0.05, 0), 0.0, 1.35)
    s.lamp((0, 2.7, 0), 190, WARM, 0.4)
    s.drum(R + 0.1, floor, surface='wood')
    for q, (px, pz) in enumerate(ring_):
        if q in (1, 3, 5):
            s.drum(0.3, 3.4, (px, 0, pz), 'wood')
    s.point('sound', (0, 1.5, 0), kind='music', radius=30)
    return s


def sleigh(v):
    x, z = plan.SLEIGH
    s = Site(v, 'treno', (x, z + 0.8), 0.12, 1421, y=LEVEL)
    c = s.c
    top = [(-1.75, 2.0), (-1.55, 2.08), (-1.1, 1.75), (-0.5, 1.32), (0.1, 1.12), (0.7, 1.12), (1.2, 1.26), (1.55, 1.46), (1.74, 1.62)]
    low = [(-1.75, 1.15), (-1.55, 0.84), (-1.1, 0.64), (-0.5, 0.56), (0.1, 0.54), (0.7, 0.56), (1.2, 0.72), (1.55, 1.06), (1.74, 1.5)]
    dash = [(1.5, 1.0), (1.74, 1.5), (1.86, 1.92), (2.06, 2.2), (2.36, 2.27), (2.58, 2.1), (2.52, 1.86), (2.34, 1.84)]
    wide = lambda y: 0.66 + 0.16 * (y - 0.5)
    for sx in (-1, 1):
        for inset, face_ in ((0.0, sx), (0.07, -sx)):
            grid = np.array([[(sx * (wide(lerp(l[1], t[1], k)) + 0.07 * math.sin(k * math.pi) - inset), lerp(l[1], t[1], k), lerp(l[0], t[0], k)) for l, t in zip(low, top)] for k in (0, 0.33, 0.66, 1)])
            c.sheet(grid, 'paint_red', (face_, 0, 0))
        edge = np.array([(sx * (wide(y) - 0.03), y, q) for q, y in top])
        c.rail(edge, 0.15, 0.12, 'paint_white', (sx, 0, 0), profile=HEXA)
        c.rail(np.array([(sx * (wide(y) + 0.02), y, q) for q, y in low]), 0.09, 0.09, 'paint_white', (sx, 0, 0), profile=HEXA)
        c.rail(np.array([(sx * 0.84, y, q) for q, y in dash]), 0.12, 0.1, 'paint_white', (sx, 0, 0), profile=HEXA)
        runner = np.array([(sx * 0.62, 0.1, -2.1), (sx * 0.62, 0.05, -1.5), (sx * 0.62, 0.05, 0.4), (sx * 0.62, 0.08, 1.6), (sx * 0.62, 0.32, 2.3), (sx * 0.62, 0.78, 2.62), (sx * 0.62, 1.2, 2.48), (sx * 0.62, 1.3, 2.16), (sx * 0.62, 1.1, 2.04)])
        c.rail(runner, 0.1, 0.12, IRON, (sx, 0, 0), profile=HEXA)
        for pz, py in ((-1.2, 0.68), (0.0, 0.56), (1.1, 0.7)):
            c.tube([(sx * 0.62, 0.08, pz), (sx * 0.7, py, pz + 0.06)], 0.05, IRON, 6)
        for q, y in ((-0.75, 1.12), (0.69, 0.92)):
            knot(c, (sx * 0.86, y, q), 0.17, GOLD, 0.05, 0.05, 12, yaw=sx * math.pi / 2)
        lantern(c, sx * 0.98, 1.36, 1.62, 0.36, GLOW, 0, GOLD, snow=False)
    c.sheet(np.array([[(sx * wide(y), y, q) for q, y in low] for sx in (-1, 0, 1)]), WOOD, (0, -1, 0))
    c.sheet(np.array([[(sx * (wide(y) - 0.05), y + 0.05, q) for q, y in low] for sx in (-1, 0, 1)]), WOOD, (0, 1, 0))
    for sign in (1, -1):
        c.sheet(np.array([[(sx * wide(y), y, zz) for sx in (-1, 0, 1)] for zz, y in (low[0], top[0])]) + (0, 0, 0.04 * sign), 'paint_red', (0, 0, sign))
    c.rail(np.array([(0, y, q) for q, y in dash]), 0.08, 1.62, 'paint_red', (1, 0, 0), profile=FLAT)
    c.tube([(-0.9, 1.84, 2.34), (0.9, 1.84, 2.34)], 0.085, GOLD, 8)
    c.box((1.36, 0.34, 0.72), (0, 0.72, -0.35), 'cloth_green', c=0.1, along='x')
    c.box((1.36, 0.8, 0.26), (0, 0.98, -0.78), 'cloth_green', c=0.1, along='x')
    c.lathe_at((0.0, 0.72, -1.2), [(0.1, 0.0), (0.5, 0.1), (0.62, 0.55), (0.52, 1.0), (0.26, 1.3), (0.2, 1.42), (0.34, 1.6), (0.3, 1.64), (0.02, 1.5)], 'canvas', 12)
    c.lathe_at((0.0, 0.72, -1.2), [(0.235, 1.34), (0.25, 1.38), (0.235, 1.42)], 'rope', 10)
    for dx, dz, w, h, m, b in ((-0.42, 1.0, 0.44, 0.4, 'cloth_green', 'metal_gold'), (0.34, 0.85, 0.5, 0.34, 'paint_white', 'cloth_red'), (0.3, 1.12, 0.32, 0.5, 'paint_blue', 'metal_gold')):
        with c.at(dx, 0.64, dz, yaw=dx):
            c.box((w, h, w), (0, 0, 0), m, c=0.02)
            c.box((w * 0.16, h + 0.015, w + 0.02), (0, 0, 0), b, c=0.0)
            tie(c, (0, h + 0.04, 0), 0.16, b if b != 'metal_gold' else 'cloth_red', tails=False)
    c.tube([(0, 0.62, 1.7), (0, 0.86, 3.0), (0, 0.98, 7.4)], 0.07, WOOD, 7)
    for pz in (3.6, 6.2):
        c.tube([(-1.35, 0.96, pz), (0, 1.02, pz + 0.1), (1.35, 0.96, pz)], 0.05, WOOD, 6)
        for sx in (-1, 1):
            c.tube([(sx * 1.3, 0.98, pz), (sx * 1.3, 0.72, pz - 0.05)], 0.05, GOLD, 6)
            s.v.point('animal', s.to(sx * 0.82, 0, pz + 0.6), s.yaw + math.pi, kind='reindeer', pose='stand', radius=0.4)
    s.solid((1.9, 1.7, 4.2), (0, 0, 0.1))
    s.lamp((0.9, 1.6, 2.1), 34)
    s.lamp((-1.6, 2.2, -0.4), 60)
    return s


def igloo(v):
    x, z = plan.IGLOO
    s = Site(v, 'iglu', (x, z), facing(x, z, -4, -291), 1431, y=LEVEL)
    c = s.c
    R = 2.55

    def fold(u, w, k):
        u, w = np.asarray(u, float), np.asarray(w, float)
        t = np.clip(w / R, 0, 1.5)
        r = R + np.asarray(k, float)
        a = u / R
        return np.stack(np.broadcast_arrays(np.sin(a) * np.cos(t) * r, np.sin(t) * r * 0.98, np.cos(a) * np.cos(t) * r), -1).astype(float)

    c.lathe([(R - 0.06, -0.1), (R * 0.94, R * 0.32), (R * 0.72, R * 0.68), (R * 0.36, R * 0.92), (0.02, R * 0.99)], SNOW, 18)
    masonry(c, 0, TAU * R, 0.0, R * 1.16, SNOW, (1.15, 0.56), 0.1, fold)
    dollop(c, (0, R * 0.94, 0), 0.95, 0.3, 10)
    n = 9
    a = np.linspace(0, math.pi, n)
    for z0, z1, r0, r1 in ((R - 0.55, R + 1.15, 0.98, 0.72), (R + 1.0, R + 1.4, 1.1, 0.72)):
        outer = lambda zz: np.stack([np.cos(a) * r0, np.sin(a) * (r0 + 0.12), np.full(n, zz)], 1)
        inner = lambda zz: np.stack([np.cos(a) * r1, np.sin(a) * (r1 + 0.1), np.full(n, zz)], 1)
        c.sheet(np.array([outer(z0), outer((z0 + z1) / 2), outer(z1)]), SNOW, outer(z0)[2] * (1, 1, 0))
        c.sheet(np.array([inner(z0), inner(z1)]), SNOW, -inner(z0)[2] * (1, 1, 0))
        c.sheet(np.array([inner(z1), outer(z1)]), SNOW, (0, 0, 1))
        c.sheet(np.array([inner(z0), outer(z0)]), SNOW, (0, 0, -1))
    c.face(np.vstack([np.stack([np.cos(a) * 0.7, np.sin(a) * 0.78, np.full(n, R - 0.3)], 1)]), GLOW, (0, 0, 1))
    mound(c, 0, 0, 0, R + 0.9, R + 0.7, 0.32, n=16, rings=2, seed=12)
    lantern(c, 1.35, 0.42, R + 1.3, 0.42, GLOW, 0)
    s.lamp((1.35, 0.8, R + 1.75), 45)
    s.lamp((0, 0.5, R + 0.4), 60, FLAME)
    s.drum(R + 0.1, 2.3, surface='snow')
    s.solid((2.3, 1.2, 1.5), (0, 0, R + 0.6), surface='snow')
    s.point('spark', (-1.6, 0.9, -R - 1.3))
    return s


def fort(v):
    x, z = plan.FORT
    s = Site(v, 'forte', (x, z), facing(x, z, 5, -279), 1441)
    c = s.c
    rng = random.Random(14)
    for lo, hi, r, h in ((-1.25, -0.2, 4.0, 1.15), (0.2, 1.25, 4.0, 1.25)):
        a = np.linspace(lo, hi, 7)
        path = np.array([(math.sin(k) * r, s.ground(math.sin(k) * r, math.cos(k) * r) - 0.1, math.cos(k) * r) for k in a])
        bank(c, path, 1.7, h, seed=int(r * 10 + hi * 10), taper=False)
        for q, k in enumerate(np.linspace(lo + 0.08, hi - 0.08, 5)):
            px, pz = math.sin(k) * r, math.cos(k) * r
            slab(c, (0.62, 0.62, 0.66), (px, s.ground(px, pz) + h - 0.24, pz), SNOW, k + rng.uniform(-0.1, 0.1), skip=())
        m = (lo + hi) / 2
        s.solid((abs(hi - lo) * r * 0.96, h + 0.3, 1.0), (math.sin(m) * r, s.ground(math.sin(m) * r, math.cos(m) * r), math.cos(m) * r), m, 'snow')
    for sx in (-1, 1):
        px, pz = sx * 0.75, 3.95
        slab(c, (0.95, 1.7, 0.95), (px, s.ground(px, pz) - 0.1, pz), SNOW, 0.1 * sx, skip=())
        dollop(c, (px, s.ground(px, pz) + 1.55, pz), 0.55, 0.3, 8)
    g = s.ground(2.9, 1.4)
    for q, (dx, dy, dz) in enumerate(((0, 0, 0), (0.42, 0, 0.05), (0.2, 0, 0.36), (0.2, 0.3, 0.14), (-0.4, 0, 0.2), (-0.2, 0, -0.32))):
        ball_(c, (2.6 + dx, g + 0.2 + dy, 1.2 + dz), 0.23, SNOW, 9, 6)
    c.tube([(-2.7, s.ground(-2.7, 2.6), 2.6), (-2.7, s.ground(-2.7, 2.6) + 3.3, 2.6)], 0.05, WOOD, 6)
    s.point('flag', (-2.7, s.ground(-2.7, 2.6) + 3.25, 2.6), math.pi / 2, width=1.3, height=0.8, color='#b5282a', style='pennant')
    s.spot((1.2, s.ground(1.2, 2.3), 2.3), 0.3, 'cheer')
    s.spot((-1.3, s.ground(-1.3, 2.0), 2.0), -0.3, 'wave')
    s.point('spark', (0.2, s.ground(0.2, -1.5) + 0.9, -1.5))
    return s


def crystals(v):
    x, z = plan.CRYSTALS
    s = Site(v, 'cristais', (x, z), facing(x, z), 1451, y=LEVEL)
    c = s.c
    slab(c, (3.3, 0.5, 2.6), (0, -0.1, 0), SNOW, 0.05, skip=())
    rng = random.Random(6)
    for q, (a, r, h, w) in enumerate(((0.0, 0.0, 3.7, 0.5), (0.7, 0.75, 2.7, 0.4), (2.0, 0.8, 2.2, 0.38), (3.1, 0.7, 2.9, 0.42), (4.3, 0.85, 1.9, 0.36), (5.3, 0.8, 2.4, 0.4), (1.4, 1.25, 1.2, 0.28), (3.7, 1.3, 1.35, 0.28), (5.9, 1.3, 1.1, 0.26))):
        with c.at(math.sin(a) * r, 0.3, math.cos(a) * r, yaw=a, pitch=0.13 * r + rng.uniform(-0.03, 0.03)):
            b = np.linspace(0, TAU, 6, endpoint=False) + rng.uniform(0, 1)
            ring_ = lambda y, k: np.stack([np.sin(b) * w * k, np.full(6, y), np.cos(b) * w * k], 1)
            tip = np.array((rng.uniform(-0.1, 0.1), h, rng.uniform(-0.1, 0.1)))
            c.loft(np.array([ring_(-0.2, 0.82), ring_(h * 0.45, 1.02), ring_(h * 0.74, 0.9), ring_(h, 0.02) + tip * (1, 0, 1)]), 'ice', True, (False, False))
    s.lamp((0.55, 0.75, 1.25), 90, ICE_BLUE, 0.2)
    s.lamp((-1.15, 0.8, -0.3), 90, ICE_BLUE, 0.2)
    s.lamp((0.6, 1.9, -0.65), 80, ICE_BLUE, 0.2)
    s.lamp((-0.3, 2.4, 0.75), 60, '#ffd9a0', 0.2)
    s.drum(1.5, 2.6, surface='ice')
    return s


def hoop(v):
    x, z = plan.HOOP
    s = Site(v, 'argola', (x, z), facing(x, z, -58, -326), 1461)
    c = s.c
    slab(c, (3.2, 0.62, 1.5), (0, -0.2, 0), SNOW, 0.03, skip=())
    n = 28
    a = np.linspace(0, TAU, n + 1)
    for k, (r, w, twist) in enumerate(((1.5, 0.34, 0.0), (1.5, 0.3, math.pi))):
        rr = r + 0.2 * np.cos(3 * a + twist)
        path = np.stack([np.sin(a) * rr, 2.25 + np.cos(a) * rr, 0.24 * np.sin(3 * a + twist)], 1)
        c.rail(path, w, w, 'ice', np.stack([np.sin(a), np.cos(a), a * 0], 1), profile=HEXA, caps=(False, False))
    s.lamp((0, 2.25, 0.35), 90, ICE_BLUE, 0.3)
    s.lamp((0, 2.25, -0.35), 70, ICE_BLUE, 0.3)
    s.lamp((0.9, 0.7, 1.3), 40, '#ffd9a0')
    s.solid((3.4, 3.9, 0.9), (0, 0, 0), surface='ice')
    return s


def swirl(v):
    x, z = plan.SWIRL
    s = Site(v, 'espiral', (x, z), facing(x, z), 1471, y=LEVEL)
    c = s.c
    c.lathe([(1.75, -0.1), (1.62, 0.34), (1.3, 0.42), (0.02, 0.44)], SNOW, 14)
    for q in range(3):
        k = np.linspace(0, 1, 26)
        a = k * TAU * 1.35 + q * TAU / 3
        r = 1.12 * (1 - k) ** 0.8 + 0.1 + 0.18 * np.sin(k * math.pi)
        path = np.stack([np.sin(a) * r, 0.3 + 3.7 * k ** 0.92, np.cos(a) * r], 1)
        c.rail(path, 0.5 * (1 - k) ** 0.7 + 0.09, 0.16 * (1 - k) + 0.05, 'ice', np.stack([np.sin(a), a * 0 + 0.2, np.cos(a)], 1), profile=HEXA)
    ball_(c, (0, 4.28, 0), 0.3, 'ice', 10, 7)
    for y, w, t in ((0.8, 90, ICE_BLUE), (1.7, 80, ICE_BLUE), (2.7, 50, '#ffd9a0')):
        s.lamp((0, y, 0), w, t, 0.12)
    s.drum(1.3, 3.0, surface='ice')
    return s


def emblem(v):
    x, z = plan.LOGO
    s = Site(v, 'chaves', (x, z), facing(x, z, 6.6, -278), 1481, y=v.terrain.height(x, z))
    c = s.c
    for q, dx in enumerate((-1.75, 0.0, 1.75)):
        slab(c, (1.72, 0.7, 1.5), (dx, -0.12, 0.03 * (q % 2)), SNOW, 0.02 * (q - 1), skip=())
    bank(c, [(-3.0, 0, 0.8), (-1.2, 0, 1.0), (1.0, 0, 1.0), (3.0, 0, 0.8)], 1.1, 0.34, seed=8)
    brace = np.array([(0.62, 1.62), (0.26, 1.58), (0.06, 1.36), (0.02, 1.0), (0.02, 0.5), (-0.08, 0.2), (-0.42, 0.0), (-0.08, -0.2), (0.02, -0.5), (0.02, -1.0), (0.06, -1.36), (0.26, -1.58), (0.62, -1.62)])
    mid = 2.36
    for sx in (-1, 1):
        path = np.stack([sx * (brace[:, 0] - 1.5), mid + brace[:, 1] * 1.06, np.zeros(len(brace))], 1)
        c.rail(path, 0.52, 0.5, 'ice', (0, 0, 1), 0.07)
        c.rail(path[1:-1], 0.13, 0.57, 'led_white', (0, 0, 1), profile=FLAT)
    a = np.linspace(0, TAU, 14, endpoint=False)
    disc = lambda r, zz: np.stack([np.cos(a) * r, 1.18 + np.sin(a) * r, np.full(14, zz)], 1)
    c.loft(np.array([disc(0.34, -0.27), disc(0.4, -0.2), disc(0.4, 0.2), disc(0.34, 0.27)]), 'ice', True, (True, True))
    c.loft(np.array([disc(0.17, -0.3), disc(0.17, 0.3)]), 'led_white', True, (True, True))
    s.lamp((-1.6, 0.75, 1.0), 70, ICE_BLUE, 0.2, aim=(-1.6, 2.6, 0), angle=110)
    s.lamp((1.6, 0.75, 1.0), 70, ICE_BLUE, 0.2, aim=(1.6, 2.6, 0), angle=110)
    s.lamp((0, 1.6, 1.5), 60, '#cfe4ff', 0.3)
    s.solid((5.0, 3.9, 1.1), (0, 0, 0), surface='ice')
    s.spot((-0.9, 0, 2.6), 0.0, 'cheer')
    s.spot((0.3, 0, 2.5), -0.1, 'wave')
    s.spot((-0.2, 0, 6.0), math.pi, 'photo')
    return s


def well(v):
    x, z = plan.WELL
    s = Site(v, 'poco', (x, z), facing(x, z), 1491, y=LEVEL)
    c = s.c
    fold = round_fold(lambda q: np.full(np.shape(q), 0.82), 0.82)
    masonry(c, 0, TAU * 0.82, -0.1, 0.86, STONE, (0.6, 0.36), 0.12, fold)
    c.lathe([(0.98, 0.84), (1.0, 0.98), (0.66, 0.98), (0.64, 0.3)], STONE, 12)
    c.lathe([(0.64, 0.34), (0.02, 0.34)], 'ice', 10)
    for sx in (-1, 1):
        post(c, sx * 1.0, 0, 0, 2.5, 0.22, step=1.3)
    c.tube([(-1.1, 1.9, 0), (1.25, 1.9, 0)], 0.08, WOOD, 7)
    c.tube([(1.25, 1.9, 0), (1.25, 1.6, 0), (1.45, 1.6, 0)], 0.03, IRON, 5)
    c.tube([(0.1, 1.86, 0), (0.1, 1.3, 0)], 0.02, 'rope', 4)
    c.lathe_at((0.1, 0.95, 0), [(0.02, 0.0), (0.15, 0.0), (0.2, 0.34), (0.17, 0.34), (0.12, 0.05)], WOOD, 9)
    with c.at(0, 0, 0, yaw=math.pi / 2):
        mini_roof(c, 0.78, 0.8, 2.5, -1.35, 1.35, 9, 0.5, 0.3, 0.26)
    s.drum(1.05, 1.1)
    return s


def snowmen(v):
    for x, z, tx, tz in ((49.5, -312.2, 40, -326), (16.8, -281.4, 7, -283), (-37.6, -303.6, -30, -312), (-5.2, -279.4, 6, -281)):
        yaw = facing(x, z, tx, tz) + math.pi
        y = v.terrain.height(x, z)
        v.prop('snowman_base', (x, y - 0.04, z), yaw, dynamic=True)
        v.prop('snowman_torso', (x, y + 0.84, z), yaw, dynamic=True)
        v.prop('snowman_head', (x, y + 1.56, z), yaw, dynamic=True)
    s = Site(v, 'familia', (49.5, -312.2), facing(49.5, -312.2, 40, -326), 1501)
    s.spot((1.5, 0, 0.9), -1.9, 'clap')
    s.spot((-1.4, 0, 0.8), 1.9, 'talk')
    return s


def scenes(v):
    for make in (bonfire, bandstand, sleigh, igloo, fort, crystals, hoop, swirl, emblem, well, snowmen):
        make(v)
