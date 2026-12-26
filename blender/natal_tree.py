from natal_site import *

NEEDLE = GREEN


def bough_line(L, sag):
    def at(s):
        s = np.asarray(s, float)
        return np.stack([np.zeros_like(s), L * (0.14 * s - sag * s * s + 0.16 * s ** 3), L * s], -1)
    return at


def bough(c, y, yaw, L, sag=0.42, wide=1.0, snow=1.0, seed=1, fine=True):
    rng = random.Random(seed)
    line = bough_line(L, sag)
    W = wide
    ss = np.array([0.0, 0.3, 0.58, 0.82, 1.0])
    ws = W * np.array([0.22, 0.76, 1.0, 0.8, 0.14])
    spread = lambda s: float(np.interp(s, ss, ws))
    fall = lambda k, w: -0.5 * np.abs(k) ** 1.7 * w
    tips = []
    with c.at(0, y, 0, yaw, 0.0, rng.uniform(-0.07, 0.07)):
        mid = line(ss)
        ks = np.array([-1.0, -0.5, 0.0, 0.5, 1.0])
        top = np.stack([mid + np.stack([np.full(5, 0.0) + k * ws, fall(k, ws) + 0.02, np.abs(k) * -0.1 * L * (0.4 + ss * 0.6) * 0], 1) for k in ks], 1)
        c.sheet(top, NEEDLE, upward)
        low = top[:, ::2] * 1.0
        low[:, 1, 1] -= 0.2 * ws + 0.06
        c.sheet(low, NEEDLE, lambda g: -upward(g))
        for side in (-1, 1):
            for q in range(8 if fine else 6):
                s = lerp(0.2, 0.98, (q + rng.uniform(-0.2, 0.2) + 0.3) / (8 if fine else 6))
                w = spread(s)
                base = line(s) + (side * w * 0.94, fall(0.94, w) + 0.03, 0)
                long = (0.34 + 0.2 * W) * rng.uniform(0.8, 1.25) * (1 - 0.35 * s)
                way = unit((side * rng.uniform(0.6, 0.95) * (1 - 0.5 * s), rng.uniform(-0.75, -0.35), 0.5 + 0.6 * s))
                finger(c, base, way, long, 0.24 + 0.07 * W, 0.12)
            for q in range(5 if fine else 3):
                s = lerp(0.3, 0.9, (q + rng.random()) / (5 if fine else 3))
                w = spread(s)
                base = line(s) + (side * w * rng.uniform(0.35, 0.7), fall(0.6, w) - 0.12, 0)
                finger(c, base, unit((side * 0.35, -1.0, 0.5)), 0.42 * rng.uniform(0.8, 1.3) * (0.6 + 0.3 * W), 0.24, 0.1)
        end = line(1.0)
        for dx in (-0.4, 0.0, 0.4):
            finger(c, end + (dx * 0.3, -0.03, -0.12), unit((dx, -0.34, 1.0)), 0.5 * rng.uniform(0.85, 1.15) * (0.6 + 0.28 * W), 0.26, 0.12)
        if snow:
            rows = np.array([0.16, 0.24, 0.45, 0.68, 0.88, 0.97])
            tall = np.array([0.02, 0.7, 1.0, 1.05, 0.8, 0.02])
            cols = np.array([-0.74, -0.68, -0.05, 0.66, 0.74])
            high = np.array([0.0, 0.72, 1.0, 0.72, 0.0])
            grid = np.empty((6, 5, 3))
            for i, s in enumerate(rows):
                w = spread(s)
                for j, k in enumerate(cols):
                    kk = k * rng.uniform(0.86, 1.08)
                    grid[i, j] = line(s) + (kk * w, fall(kk, w) + 0.03 + snow * (0.13 + 0.1 * W) * tall[i] * high[j] * rng.uniform(0.8, 1.25), 0)
            c.sheet(grid, SNOW, upward)
        for s, side in ((0.5, -1), (0.72, 1), (0.92, -1), (1.0, 0)):
            w = spread(s)
            p = line(s) + (side * w * 0.9, fall(0.9, w) if side else 0.0, 0.05)
            tips.append((s, side, c.world(p)))
    return tips


def finger(c, base, way, long, wide, thick):
    side = unit(np.cross(way, (0, 1, 0)))
    up = np.cross(side, way)
    if up[1] < 0:
        up = -up
    base = np.asarray(base, float)
    a, b, r, t = base - side * wide / 2, base + side * wide / 2, base + up * thick - way * 0.08, base + way * long - (0, long * 0.16, 0)
    start = c.put([a, b, r, t])
    flat = ((0, 0), (wide, 0), (wide / 2, 0.06), (wide / 2, long))
    for ids, want in (((0, 3, 2), -side + up), ((1, 3, 2), side + up), ((0, 1, 3), -up)):
        p = np.array([a, b, r, t])[list(ids)]
        order = ids if np.cross(p[1] - p[0], p[2] - p[0]) @ want > 0 else ids[::-1]
        c.ngon([start + q for q in order], [flat[q] for q in order], NEEDLE)


def star(c, y, R=1.8, r=0.76, deep=0.5):
    a = np.arange(10) * TAU / 10
    k = np.where(np.arange(10) % 2 == 0, R, r)
    ring = np.stack([np.sin(a) * k, y + np.cos(a) * k, np.zeros(10)], 1)
    inner = np.stack([np.sin(a) * k * 0.62, y + np.cos(a) * k * 0.62, np.zeros(10)], 1)
    for sign in (1, -1):
        for q in range(10):
            p0, p1, i0, i1 = ring[q], ring[(q + 1) % 10], inner[q], inner[(q + 1) % 10]
            z0, z1 = deep * 0.24 * sign, deep * 0.62 * sign
            f = np.array([p0 + (0, 0, z0), p1 + (0, 0, z0), i1 + (0, 0, z1), i0 + (0, 0, z1)])
            c.face(f, GOLD if q % 2 else PALE, (0, 0, sign))
            c.face([i0 + (0, 0, z1), i1 + (0, 0, z1), i1 + (0, 0, z1 * 0.8), i0 + (0, 0, z1 * 0.8)], PALE, (np.array((0, y, 0)) - (i0 + i1) / 2) * (1, 1, 0))
            c.face([i0 + (0, 0, z1 * 0.8), i1 + (0, 0, z1 * 0.8), (0, y, deep * 1.05 * sign)], BULB, (0, 0, sign))
    for q in range(10):
        p0, p1 = ring[q], ring[(q + 1) % 10]
        c.face([p0 + (0, 0, deep * 0.24), p1 + (0, 0, deep * 0.24), p1 - (0, 0, deep * 0.24), p0 - (0, 0, deep * 0.24)], PALE, (p0 + p1) / 2 - (0, y, 0))
    for q in range(5):
        b = (q + 0.5) * TAU / 5
        d = np.array((math.sin(b), math.cos(b), 0))
        c.tube([np.array((0, y, 0)) + d * r * 0.9, np.array((0, y, 0)) + d * (R * 0.98)], [0.07, 0.012], GOLD, 5)


def tree(v, height=19.0):
    x, z = 0.0, -330.0
    y0 = LEVEL
    s = Site(v, 'arvore', (x, z), 0.0, 41, y=y0)
    c = s.c
    c.lathe([(1.5, -0.2), (1.02, 0.12), (0.72, 0.7), (0.62, 1.6), (0.56, 3.0), (0.42, 7.5), (0.28, 12.5), (0.12, 17.8)], 'bark', 12)
    for q in range(6):
        a = q * TAU / 6 + 0.3
        d = np.array((math.sin(a), 0, math.cos(a)))
        c.rail([d * 0.5 + (0, 0.85, 0), d * 1.0 + (0, 0.3, 0), d * 1.75 + (0, 0.02, 0), d * 2.4 + (0, -0.12, 0)], [0.5, 0.46, 0.34, 0.2], [0.4, 0.4, 0.3, 0.2], 'bark', (0, 1, 0), profile=SOFT, skip=(5,))
    tiers = 14
    rng = random.Random(77)
    prev = 0.0
    nets, hang = [], []
    for k in range(tiers):
        t = k / (tiers - 1)
        y = 2.95 + (height - 4.6) * (t ** 0.93)
        L = 6.5 * (1 - t) ** 0.9 + 0.62
        n = int(round(lerp(12, 5, t ** 0.9)))
        W = min(1.62, math.pi * (L * 0.66) / n * 1.06)
        prev += TAU / n * 0.5 + 0.21
        ends = []
        for q in range(n):
            yaw = prev + q * TAU / n + rng.uniform(-0.07, 0.07)
            tips = bough(c, y + rng.uniform(-0.2, 0.2), yaw, L * rng.uniform(0.92, 1.07), lerp(0.42, 0.3, t), W * rng.uniform(0.94, 1.1), rng.uniform(0.85, 1.2), rng.randrange(1 << 20), t < 0.75)
            for s_, side, p in tips:
                (bulb if t < 0.34 else gem)(c, (p[0], p[1] - 0.07, p[2]), lerp(0.13, 0.11, t))
                if side == 0:
                    ends.append(p)
                elif s_ > 0.6 and rng.random() < lerp(0.62, 0.35, t):
                    hang.append((p, t))
        nets.append(ends)
    core = [(0.55, 1.9), (2.3, 2.2), (2.2, 4.4), (1.75, 7.0), (1.3, 9.6), (0.85, 12.2), (0.5, 14.8), (0.14, 17.6)]
    c.lathe(core, NEEDLE, 11)
    for k, ends in enumerate(nets):
        if k % 2:
            continue
        for a, b in zip(ends, ends[1:] + ends[:1]):
            gap = float(np.linalg.norm(b - a))
            path = catenary(a - (0, 0.05, 0), b - (0, 0.05, 0), 0.2 * gap, 6)
            c.rail(path, 0.17, 0.05, 'cloth_red' if k % 4 == 0 else 'cloth_white', unit(path * (1, 0, 1) + (0, 0.6, 0)), profile=FLAT, caps=(False, False), skip=())
            for i in (2, 4):
                gem(c, path[i - 1] - (0, 0.1, 0), 0.07)
    rng.shuffle(hang)
    for q, (p, t) in enumerate(hang[:78]):
        v.place(('bola_ouro', 'bola_vermelha', 'bola_branca')[q % 3], (x + p[0], y0 + p[1] - 0.02, z + p[2]), rng.uniform(0, TAU), lerp(1.12, 0.7, t) * rng.uniform(0.85, 1.15))
    star(c, height + 0.95)
    c.lathe([(0.12, height - 1.4), (0.34, height - 1.0), (0.2, height - 0.6), (0.26, height - 0.3), (0.05, height - 0.1)], GOLD, 8)
    s.lamp((0, height + 0.7, 0), 1500, '#ffc878', 0.6)
    for a, r, y, w in ((20, 6.4, 2.3, 26), (140, 6.4, 2.3, 26), (260, 6.4, 2.3, 26), (0, 4.6, 6.3, 104), (120, 4.6, 6.3, 104), (240, 4.6, 6.3, 104), (60, 3.2, 10.6, 110), (180, 3.2, 10.6, 110), (300, 3.2, 10.6, 110)):
        b = math.radians(a)
        s.lamp((math.sin(b) * (r + 1.6), y, math.cos(b) * (r + 1.6)), w, WARM, 0.35)
    ring(s)
    return s


def ring(s):
    c = s.c
    a = np.linspace(0, TAU, 25)
    circle_ = lambda r, y: np.stack([np.sin(a) * r, np.full(25, y), np.cos(a) * r], 1)
    for r in (5.05, 5.42, 5.79):
        c.rail(circle_(r, 0.5), 0.33, 0.09, PALE, (0, 1, 0), profile=FLAT, caps=(False, False))
    c.rail(circle_(4.86, 0.86), 0.09, 0.3, PALE, (0, 1, 0), profile=FLAT, caps=(False, False))
    for q in range(12):
        with c.at(yaw=(q + 0.5) * TAU / 12):
            slab(c, (0.3, 0.46, 0.95), (0, 0, 5.42), WOOD)
            bar(c, (0, 0.4, 4.84), (0, 1.05, 4.78), 0.16, 0.1, WOOD)
    rng = c.rng
    for q in range(7):
        b = q * TAU / 7 + rng.uniform(-0.2, 0.2)
        k = np.linspace(b, b + rng.uniform(0.35, 0.7), 5)
        r = rng.choice((5.15, 5.5, 5.75))
        loaf(c, np.stack([np.sin(k) * r, np.full(5, 0.54), np.cos(k) * r], 1), 0.42, 0.13, slim=True)
    n = 24
    tops = []
    for q in range(n):
        b = (q + 0.5) * TAU / n
        px, pz = math.sin(b) * 8.0, math.cos(b) * 8.0
        with c.at(px, 0, pz, yaw=b):
            bar(c, (0, -0.1, 0.0), (0, 0.98, 0.0), 0.24, 0.2, WOOD)
            bar(c, (0, -0.1, -0.09), (0, 0.98, -0.09), 0.24, 0.02, WOOD, (0, 0, -1))
            dollop(c, (0, 0.95, 0), 0.2, 0.17, 6)
        tops.append(np.array((px, 0.86, pz)))
    for q, (p, w) in enumerate(zip(tops, tops[1:] + tops[:1])):
        path = catenary(p, w, 0.24, 6)
        sprig(c, path, 0.115, step=0.3)
        for i in (1, 2, 3, 4):
            gem(c, path[i] + unit(path[i] * (1, 0, 1)) * 0.13 - (0, 0.04, 0), 0.055)
        low = catenary(p - (0, 0.45, 0), w - (0, 0.45, 0), 0.08, 3)
        c.tube(low, 0.035, 'rope', 4, caps=(False, False))
    mound(c, 0, 0, 0, 4.3, 4.3, 0.42, n=16, rings=4, seed=5)
    s.drum(8.15, 1.5, (0, 0, 0), 'wood')


def bauble(v, name, m, seed):
    c = Clay(seed)
    r = 0.3
    c.tube([(0, 0, 0), (0, -0.12, 0)], 0.012, GOLD, 3, caps=(False, False))
    c.lathe([(0.004, -0.1), (0.09, -0.11), (0.1, -0.2)], GOLD, 7)
    t = np.linspace(0.32, math.pi, 7)
    c.lathe(np.stack([np.maximum(np.sin(t) * r, 0.003), -0.18 - r + np.cos(t) * r], 1), m, 11)
    c.lathe([(r * 0.93, -0.18 - r * 0.72), (r * 1.03, -0.18 - r * 0.9), (r * 1.03, -0.18 - r * 1.1), (r * 0.93, -0.18 - r * 1.28)], GOLD if m != GOLD else 'paint_red', 11)
    v.proto(name, c, reach=90)


def tree_protos(v):
    bauble(v, 'bola_ouro', GOLD, 1)
    bauble(v, 'bola_vermelha', 'paint_red', 2)
    bauble(v, 'bola_branca', 'matte_white', 3)
    v.mover('enfeites', ['bola_ouro', 'bola_vermelha', 'bola_branca'], 'swing', angle=0.09, period=2.6)
