from praia_kiosks import *

PARASOLS = {
    'guarda_sol_a': ('cloth_red', CREAM, 'gomos'),
    'guarda_sol_b': ('cloth_blue', CREAM, 'gomos'),
    'guarda_sol_c': ('paint_yellow', CREAM, 'aneis'),
    'guarda_sol_d': (INK, CREAM, 'aneis'),
}


def level(b, x, z, lift=0.0):
    return (x, b.ground(x, z) + lift, z)


def canopy(c, art, r=1.68, panels=10, deep=0.94, swell=1.14, tall=2.42):
    one, two, style = PARASOLS[art]
    low, full = math.sin(swell), 1 - math.cos(swell)
    stops = (0.05, 0.3, 0.55, 0.8, 1.0)
    ks = (0.0, 1 / 3, 2 / 3, 1.0)

    def at(t, a, k):
        rib = (2 * k - 1) ** 2
        q = r * math.sin(swell * t) / low * (1 - 0.055 * rib * t)
        return np.array([math.cos(a) * q, tall - deep * (1 - math.cos(swell * t)) / full - 0.03 * rib * t, math.sin(a) * q])
    da = TAU / panels
    for i in range(panels):
        a0 = da * i
        top = np.array([[at(t, a0 + da * k, k) for k in ks] for t in stops])
        tones = [one if i % 2 else two] * 4 if style == 'gomos' else [one, two, one, one if i % 2 else two]
        s = 0
        while s < 4:
            e = s
            while e < 4 and tones[e] == tones[s]:
                e += 1
            c.sheet(top[s:e + 1], tones[s])
            s = e
        under = np.array([[at(t, a0 + da * k, k) for k in (0.0, 0.5, 1.0)] for t in (0.05, 0.6, 1.0)]) - (0, 0.02, 0)
        c.sheet(under, two if style != 'gomos' else tones[0], flip=True, dark=np.full((3, 3), -0.86))
        rim = top[-1]
        hem = np.array([p * (1.025, 1, 1.025) - (0, 0.09 + 0.15 * math.sin(math.pi * k), 0) for p, k in zip(rim, ks)])
        tone = two if tones[-1] == one else one
        c.sheet(np.array([rim, hem]), tone)
        c.sheet(np.array([rim, hem]) * (0.985, 1, 0.985), tone, flip=True, dark=np.full((2, 4), -0.8))
    return at


def parasol(c, art):
    c.log((0, 0.0, 0), (0, 2.52, 0), 0.05, 0.042, PLAIN, 7, lip=0)
    c.lathe([(0.27, 0.0), (0.27, 0.07), (0.2, 0.11), (0.08, 0.14), (0.07, 0.2)], TIMBER, 9)
    c.lathe([(0.075, 0.98), (0.09, 1.02), (0.075, 1.07)], TIMBER, 7)
    with c.at((0, 0, 0), pitch=0.07):
        at = canopy(c, art)
        c.lathe([(0.06, 2.4), (0.09, 2.47), (0.05, 2.53), (0.075, 2.6), (0.0, 2.72)], PARASOLS[art][0], 7)
        for i in range(5):
            a = TAU * i / 5
            p = at(0.58, a, 0.0) - (0, 0.05, 0)
            c.beam((math.cos(a) * 0.05, 1.62, math.sin(a) * 0.05), p, 0.026, 0.026, PLAIN, 0.0, ends=False)


def palapa(c, h=2.3, r=1.75, seed=0):
    c.log((0, -0.35, 0), (0.03, h + 0.3, 0.02), 0.085, 0.065, 'bark', 8, 2, bow=0.02)
    for i, (r0, r1, y0, y1) in enumerate(((0.8, r, h + 0.02, h - 0.46), (0.38, r * 0.72, h + 0.34, h - 0.08), (0.06, r * 0.42, h + 0.74, h + 0.24))):
        n = (18, 14, 10)[i]
        up = [(math.cos(TAU * j / n) * r0, y0, math.sin(TAU * j / n) * r0) for j in range(n)]
        lo = [(math.cos(TAU * j / n) * r1, y1, math.sin(TAU * j / n) * r1) for j in range(n)]
        straw(c, up, lo, 0.14, STRAW, 0.2, 0.06, True, seed=seed + i, steps=1)
    c.lathe([(0.12, h + 0.6), (0.1, h + 0.76), (0.16, h + 0.96), (0.05, h + 1.05)], STRAW, 8)
    c.lashing((0, h + 0.76, 0), (0, 1, 0.001), 0.19, 0.19, 3, 0.024, up=(0, 0, 1))
    for i in range(5):
        a = TAU * i / 5
        c.beam((0.05 * math.cos(a), h - 0.65, 0.05 * math.sin(a)), (r * 0.72 * math.cos(a), h - 0.2, r * 0.72 * math.sin(a)), 0.045, 0.045, PLAIN, 0.0, ends=False)


def windbreak(c, one, two, n=4, l=1.3, h=1.12, bend=0.26, seed=0):
    r = random.Random(seed)
    pts, a = [np.zeros(3)], -bend * (n - 1) / 2
    for _ in range(n):
        pts.append(pts[-1] + np.array([math.cos(a), 0, math.sin(a)]) * l)
        a += bend
    mid = sum(pts) / len(pts)
    pts = [p - mid for p in pts]
    for i, p in enumerate(pts):
        lean = np.array([r.uniform(-0.05, 0.05), 0, r.uniform(-0.03, 0.03)])
        c.log(p - (0, 0.02, 0), p + lean + (0, h + 0.2, 0), 0.038, 0.032, PLAIN, 6, lip=0)
        c.lathe([(0.03, h + 0.18), (0.062, h + 0.24), (0.05, h + 0.32), (0.0, h + 0.36)], one, 6, p + lean)
    for i in range(n):
        p, q = pts[i], pts[i + 1]
        d = unit(q - p)
        out = np.array([-d[2], 0, d[0]])
        spot = lambda u, y: p + (q - p) * u + out * 0.1 * math.sin(math.pi * u) + (0, y - 0.05 * math.sin(math.pi * u) * (y / h), 0)
        for j in range(4):
            g = np.array([[spot(u, y) for u in (j / 4, (j + 1) / 4)] for y in (h, 0.06)])
            m = one if (i * 4 + j) % 2 else two
            c.sheet(g, m, dark=np.full((2, 2), -0.95))
            c.sheet(g, m, flip=True, dark=np.full((2, 2), -0.9))


CABINS = {
    'cabine_a': (SNOWY, 'planks_red', 'planks_red', 'planks_red'),
    'cabine_b': (SNOWY, 'planks_blue', 'planks_yellow', 'planks_blue'),
    'cabine_c': ('planks_striped', SNOWY, 'planks_yellow', 'planks_yellow'),
    'cabine_d': ('planks_yellow', SNOWY, 'planks_green', 'planks_green'),
}


def cabin(c, wall, trim, door, roof, seed=0):
    r = random.Random(seed)
    w, d, h, floor = 2.05, 1.9, 2.0, 0.44
    half, rise, long = 1.55, 1.95, 3.2
    for sx in (-1, 1):
        for z in (-0.8, 1.6):
            c.log((sx * 0.86, -0.5, z), (sx * 0.86, floor - 0.1, z), 0.2, 0.17, TIMBER, 7, 1)
    c.beam((-1.2, floor - 0.12, -0.95), (1.2, floor - 0.12, -0.95), 0.24, 0.26, TIMBER, 0.05)
    c.beam((-1.24, floor - 0.12, 1.76), (1.24, floor - 0.12, 1.76), 0.26, 0.3, trim, 0.06, dark=-0.4)
    for sx in (-1, 1):
        c.beam((sx * 1.06, floor - 0.12, -0.95), (sx * 1.06, floor - 0.12, 1.7), 0.22, 0.24, TIMBER, 0.0, ends=False)
    for i in range(3):
        z = 1.08 + i * 0.27
        slim(c, (-1.14, floor + 0.05, z), (1.14, floor + 0.05, z), (0, 0, 1), 0.25, PALE, dark=r.uniform(-0.4, -0.2))
    for i in range(2):
        c.beam((-0.66, floor - 0.2 - i * 0.2, 2.0 + i * 0.3), (0.66, floor - 0.2 - i * 0.2, 2.0 + i * 0.3), 0.32, 0.13, PALE, 0.035, dark=-0.3)
    base = floor + h
    with c.at((0, 0, 0.22)):
        height = shell(c, half, rise, base, long, roof, 4, 0.24, 0.24, 1.5, 0.1)
        barge(c, half, height, long / 2 + 0.03, 0.15, 0.3, trim, 0.3, 0.25)
        c.path_beam([(0, height(0, 0) + 0.24 * (q / 1.6) ** 2 + 0.08, q) for q in (-1.68, 0, 1.68)], 0.32, 0.22, trim, 0.06)
    line = lambda x: rise * slope_of(min(1.0, abs(x) / half), 0.24, 1.5) + h - 0.03
    xs = np.linspace(-w / 2, w / 2, 7)
    gable_ = [(-w / 2, 0.0), (w / 2, 0.0)] + [(x, line(x)) for x in xs[::-1]]
    panel(c, gable_, wall, None, (0, floor, d / 2), -0.72)
    panel(c, gable_, wall, rotation(math.pi), (0, floor, -d / 2), -0.3)
    for s in (-1, 1):
        panel(c, [(-d / 2, 0), (d / 2, 0), (d / 2, line(w / 2) + 0.1), (-d / 2, line(w / 2) + 0.1)], wall, rotation(s * math.pi / 2), (s * w / 2, floor, 0), -0.5)
        for z in (-d / 2, d / 2):
            c.beam((s * w / 2, floor, z), (s * w / 2, floor + line(w / 2), z), 0.22, 0.22, trim, 0.05, up=(0, 0, 1), ends=False, dark=-0.6)
        c.log((s * 1.04, floor, 1.72), (s * 1.0, floor + line(1.0) + 0.05, 1.52), 0.115, 0.1, trim, 8, 1, 0.0, lip=0, dark=-0.6)
    z = d / 2 + 0.03
    panel(c, [(-0.44, 0), (0.44, 0), (0.44, 1.55), (0.3, 1.76), (0, 1.86), (-0.3, 1.76), (-0.44, 1.55)], door, None, (0, floor + 0.07, z + 0.02), -0.75)
    c.path_beam([(-0.5, floor + 0.05, z + 0.03), (-0.5, floor + 1.62, z + 0.03), (-0.32, floor + 1.88, z + 0.03), (0, floor + 1.99, z + 0.03), (0.32, floor + 1.88, z + 0.03), (0.5, floor + 1.62, z + 0.03), (0.5, floor + 0.05, z + 0.03)], 0.13, 0.13, trim, 0.03, up=(0, 0, 1), dark=-0.6)
    ball(c, (0.31, floor + 0.92, z + 0.07), 0.055, 'paint_yellow', 7, 1.0, 4, -0.6)
    for cy, q in ((floor + 1.38, 0.17), (floor + h + 0.62, 0.26)):
        ring = [(math.cos(a) * q, cy + math.sin(a) * q, z + 0.05) for a in np.linspace(0, TAU, 10)[:-1]]
        c.tube(ring, q * 0.26, SNOWY if cy < 2 else trim, 6, closed=True, dark=-0.6)
        c.fan([(x, y, z + 0.035) for x, y, _ in ring], 'cloth_blue', -0.5)
    panel(c, [(-0.6, 0.95), (0.6, 0.95), (0.6, 1.6), (-0.6, 1.6)], door, rotation(math.pi), (0, floor, -d / 2 - 0.03), -0.3)


def cabins(b, walk):
    for i, (name, look) in enumerate(CABINS.items()):
        b.model(name, lambda c: cabin(c, *look, seed=i), solids=[{'shape': 'box', 'at': (0, 1.4, 0.2), 'half': (1.1, 1.5, 1.35), 'surface': 'wood'}], seed=160 + i)
    names = list(CABINS)
    for i, (x, kind) in enumerate(((-38.4, 1), (-35.7, 0), (-28.5, 2), (-25.8, 3), (-23.1, 1), (80.0, 2), (82.7, 0), (85.4, 1), (103.5, 3), (106.2, 2))):
        at, yaw = walk.place(x, HALF + 3.0 + 0.35 * math.sin(i * 2.1))
        b.free(names[kind], at[0], at[2], 1.6)
        y = b.lowest(at[0], at[2], 1.2) + 0.1
        b.place(names[kind], (at[0], y, at[2]), yaw - math.pi / 2 + b.rng.uniform(-0.05, 0.05), 1.0, b.rng.uniform(0.94, 1.05))
        for s in (-1, 1):
            if (i + s) % 3:
                q = rotation(yaw - math.pi / 2) @ np.array([s * 1.35, 0, 1.0])
                b.plant(('flower_white', 'flower_pink', 'flower_yellow', 'fern')[(i * 2 + s) % 4], at[0] + q[0], at[2] + q[2], None, 1.15)


def tape(b, c, pts, m, width=0.13, high=0.062, step=1.6):
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        l = math.hypot(bx - ax, bz - az)
        n = max(1, round(l / step))
        d = np.array([bx - ax, bz - az]) / l
        side = np.array([-d[1], d[0]])
        rows = []
        for i in range(n + 1):
            t = i / n
            x, z = ax + (bx - ax) * t, az + (bz - az) * t
            rows.append([level(b, x + side[0] * u * width, z + side[1] * u * width, q) for u, q in ((-1.0, -0.05), (-0.5, high), (0.5, high), (1.0, -0.05))])
        c.sheet(np.array(rows), m, flip=False)
