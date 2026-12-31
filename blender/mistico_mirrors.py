from mistico_shore import *

GARDEN = 22.3
FOOT, HEAD = (250.95, -10.6), (253.72, -26.2)
RING = 9.9
WIDE, TALL, DEEP = 5.4, 7.0, 4.0
ORDER = (('natal', 350.0), ('serra', 36.0), ('praia', 82.0), ('lucas', 128.0))
BESIDE = {'natal': (-1.3, 'clap'), 'serra': (1.3, 'idle'), 'praia': (-1.3, 'cheer'), 'lucas': (1.3, 'dance')}
VAIN = {'fat': 'dance', 'thin': 'cheer', 'flip': 'wave', 'crack': 'photo'}


def spot_at(az, r):
    a = math.radians(az)
    return MIRRORS[0] + math.sin(a) * r, MIRRORS[1] - math.cos(a) * r


def cyclorama(c, tones, heights, top=7.35, half=2.86, deep=3.95, n=7, wave=0.12):
    r = 1.5
    a = np.linspace(0, math.pi / 2, n)
    right = np.stack([half - r + np.cos(a) * r, -deep + r - np.sin(a) * r], 1)
    plan = np.vstack([[(half, 0.0)], [(half, -deep / 2)], right, [(0.0, -deep)], right[::-1] * (-1, 1), [(-half, -deep / 2)], [(-half, 0.0)]])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(plan, axis=0), axis=1))]
    levels = (0.0, *heights, top)
    rows = [np.stack([plan[:, 0], np.full(len(plan), y) + (wave * np.sin(along * 1.35 + q * 2.1) if 0 < q < len(levels) - 1 else 0.0), plan[:, 1]], 1) for q, y in enumerate(levels)]
    for q, m in enumerate(tones):
        a, b = rows[q], rows[q + 1]
        c.sheet(np.stack([a, (a + b) / 2, b]), m, (-1, 0, 0))
    c.face(rows[-1], tones[-1], (0, -1, 0))


def orb(c, at, r, m, rim, n=26):
    x, y, z = at
    c.disc(r, (x, y, z), m, n, (0, 0, 1))
    a = np.linspace(0, TAU, n + 1)
    c.sheet(np.stack([np.stack([x + np.cos(a) * k, y + np.sin(a) * k, np.full(n + 1, z)], 1) for k in (r, r * 1.16)]), rim, (0, 0, 1))


def cabinet(c, tone=INDIGO):
    t = np.linspace(math.pi, 0, 13)
    power = lambda q: np.sign(q) * np.abs(q) ** 0.77
    shape = np.vstack([[(-3.35, 0)], np.stack([power(np.cos(t)) * 3.35, 6.3 + power(np.sin(t)) * 1.95], 1), [(3.35, 0)]])
    a, b = -0.28, -4.4
    rows = [np.c_[shape, np.full(len(shape), z)] for z in np.linspace(a, b, 4)]
    c.sheet(np.stack(rows), tone, (0, 1, 0))
    c.face(rows[-1], tone, (0, 0, -1))
    for z in (-1.2, -3.0, -4.32):
        c.rail(np.c_[shape * (1.012, 1.006), np.full(len(shape), z)], 0.26, 0.09, BRASS, np.c_[shape[:, 0], np.maximum(shape[:, 1] - 6.3, 0) * 1.7 + 1e-3, np.zeros(len(shape))], profile=FLAT, caps=(False, False))
    star(c, (0, 5.4, -4.4), 1.5, INKWOOD, 0.05, yaw=math.pi, back=False)
    star(c, (0, 5.4, -4.46), 1.16, AMBER, 0.14, yaw=math.pi, back=False)
    for q in range(9):
        t = q * 2.4
        k = 1.0 + 0.22 * q
        star(c, (math.sin(t) * min(2.6, 1.2 + 0.2 * q), 3.6 + math.cos(t) * min(3.0, 1.4 + 0.25 * q), -4.42), 0.14 + 0.05 * (q % 3), STARRY, 0.15, yaw=math.pi, roll=q, back=False)
    for sx in (-1, 1):
        for q in range(6):
            star(c, (sx * 3.38, 1.0 + 0.95 * q + 0.3 * math.sin(q * 2.3), -0.9 - ((q * 1.7) % 3.1)), 0.13 + 0.06 * (q % 3), STARRY, 0.15, yaw=sx * math.pi / 2, roll=q, back=False)


def natal_frame(s):
    c = s.c
    for sx in (-1, 1):
        x = sx * (WIDE / 2 + 0.42)
        t = np.linspace(0, 1, 13)
        for q in range(3):
            a = t * 2.2 * TAU / 2 + q * TAU / 3
            c.tube(np.stack([x + np.sin(a) * 0.2, 0.1 + t * 7.0, np.cos(a) * 0.2], 1), 0.25, 'ice', 6, caps=(False, True))
        c.lathe_at((x, 0, 0), [(0.62, -0.05), (0.6, 0.3), (0.46, 0.5), (0.3, 0.56)], 'snow_fresh', 11)
        hook = smooth_path([(x + sx * 0.42, 0.1, 0.42), (x + sx * 0.42, 3.0, 0.42), (x + sx * 0.4, 4.6, 0.42), (x + sx * 0.05, 5.35, 0.45), (x - sx * 0.42, 5.1, 0.46), (x - sx * 0.52, 4.62, 0.46)], 5)
        c.tube(hook, 0.17, CREAM, 8, caps=(True, True))
        n = len(hook)
        for q in range(1, n - 1, 3):
            v_ = unit(hook[min(q + 1, n - 1)] - hook[q - 1])
            c.tube([hook[q] - v_ * 0.1 + (0, 0, 0), hook[q] + v_ * 0.1], 0.182, 'cloth_red', 8, caps=(False, False))
    arch_ = np.array([(math.sin(a) * (WIDE / 2 + 0.42), 6.7 + math.cos(a) * 1.15, 0) for a in np.linspace(-math.pi / 2, math.pi / 2, 13)])
    c.tube(arch_, 0.33, 'ice', 8)
    c.tube(arch_ + (0, 0.24, 0), 0.24, 'snow_fresh', 8)
    garland = np.array([(math.sin(a) * (WIDE / 2 + 0.1), 6.62 + math.cos(a) * 0.95, 0.3) for a in np.linspace(-math.pi / 2, math.pi / 2, 17)])
    sprig(c, garland, 0.24, LEAF, 5, 0.42, 0.3)
    for q in range(1, 16):
        ball_(c, tuple(garland[q] + (0, -0.12, 0.2)), 0.13 if q % 2 else 0.09, ('cloth_red', 'bulb_warm', BRASS, 'bulb_blue')[q % 4], 8, 5)
    for q in range(11):
        x = lerp(-WIDE / 2 + 0.2, WIDE / 2 - 0.2, q / 10)
        y = 6.6 + math.sqrt(max(0, 1 - (x / (WIDE / 2 + 0.42)) ** 2)) * 1.0
        c.tube([(x, y - 0.1, 0.05), (x, y - 0.55 - 0.35 * ((q * 7) % 3) / 2, 0.05)], [0.09, 0.012], 'ice', 5, caps=(False, True))
    star(c, (0, 8.55, 0.15), 0.62, STARRY, 0.35)
    for sx, k in ((-1, 0.72), (1, 0.6)):
        ball_(c, (sx * (WIDE / 2 + 1.35), 0.4 * k / 0.72, 0.5), k * 0.72, 'snow_fresh', 11, 7)
    s.lamp((0, 6.0, 1.6), 18, '#bfe4ff', 0.6, aim=(0, 7.0, 0))


def fir(c, x, y, z, high, m=LEAF, tiers=5, snow='snow_fresh', r=1.0):
    c.tube([(x, y - 0.1, z), (x, y + high * 0.2, z)], 0.13 * r, EARTH, 6)
    for q in range(tiers):
        a = y + high * (0.12 + 0.8 * q / tiers)
        rr = r * (1 - 0.8 * q / tiers)
        h = high * 0.36 * (1 - 0.35 * q / tiers)
        c.lathe_at((x, a, z), [(0.02, 0.02), (rr * 0.92, -0.06), (rr, 0.02), (rr * 0.5, h * 0.5), (0.02, h)], m, 11, yaw=q)
        if snow:
            c.lathe_at((x, a + 0.05, z), [(rr * 0.74, h * 0.25), (rr * 0.5, h * 0.55), (0.02, h + 0.04)], snow, 11, yaw=q)


def natal_stage(s):
    c = s.c
    cyclorama(c, (LILAC, SKY, INDIGO, MIDNIGHT), (0.9, 2.3, 4.6))
    k = np.linspace(-2.86, 2.86, 9)
    z = np.linspace(0, -3.95, 7)
    g = np.array([[(x, 0.02 + 0.34 * ease(np.clip((-w - 2.5) / 1.4, 0, 1)) * (1 + 0.5 * math.sin(x * 1.7)), w) for x in k] for w in z])
    c.sheet(g, 'snow_fresh', (0, 1, 0))
    fir(c, -1.45, 0.2, -3.1, 4.4, r=1.05)
    rng = random.Random(4)
    for q in range(22):
        t = rng.uniform(0.08, 0.85)
        a = q * 2.4
        r = 1.05 * (1 - 0.86 * t) + 0.04
        ball_(c, (-1.45 + math.sin(a) * r, 0.75 + t * 3.75, -3.1 + math.cos(a) * r), 0.1, ('cloth_red', BRASS, 'bulb_warm', 'bulb_blue', PINKY)[q % 5], 7, 4)
    star(c, (-1.45, 4.95, -3.1), 0.36, STARRY, 0.4)
    for y, r in ((0.42, 0.52), (1.14, 0.38), (1.68, 0.26)):
        ball_(c, (1.55, y + 0.05, -3.25), r, 'snow_fresh', 12, 8)
    c.tube([(1.55, 1.74, -3.0), (1.55, 1.7, -2.68)], [0.055, 0.01], ORANGE, 6)
    for sx in (-0.09, 0.09):
        ball_(c, (1.55 + sx, 1.84, -3.0), 0.035, MIDNIGHT, 6, 3)
    c.lathe_at((1.55, 1.46, -3.25), [(0.29, 0), (0.33, 0.06), (0.29, 0.13)], 'cloth_red', 12)
    h = Hat(0.5, 0.5, 1.92, 0.8, (0.25, 0.0), 0.16, 0.3, wave=0.02, power=2.0, at=(1.55, -3.25))
    h.felt(c, INDIGO, 14, 8, 0.02, 1)
    for q in range(16):
        x, y = -2.4 + (q * 1.93) % 4.8, 2.6 + (q * 1.37) % 4.0
        star(c, (x, y, -3.5 if abs(x) < 1.6 else -2.9), 0.09 + 0.05 * (q % 3), 'cloth_white', 0.2, points=6, inner=0.35, back=False)
    moon(c, (1.2, 5.6, -3.7), 0.62, STARRY, 0.2, roll=0.3)
    for sx, y in ((-1.2, 6.4), (1.2, 6.4), (0, 3.4)):
        s.lamp((sx, y, -2.1), 18, '#dfeaff', 0.5)


def serra_frame(s):
    c = s.c
    for sx in (-1, 1):
        x = sx * (WIDE / 2 + 0.48)
        path = smooth_path([(x, -0.1, 0), (x + sx * 0.06, 2.5, 0.03), (x - sx * 0.04, 5.0, -0.03), (x, 7.7, 0)], 3)
        c.tube(path, 0.46, 'log_wall', 10, caps=(False, True))
        c.disc(0.4, (x, 7.72, 0), PALEWOOD, 10, (0, 1, 0))
        for y in (1.2, 4.6):
            c.lathe_at((x, y, 0), [(0.48, -0.12), (0.53, -0.1), (0.53, 0.1), (0.48, 0.12)], IRONS, 11)
        c.tube(smooth_path([(x, 5.6, 0.1), (x - sx * 0.55, 6.5, 0.12), (x - sx * 1.35, 7.0, 0.12)], 3), 0.2, 'log_wall', 8)
        fir(c, sx * (WIDE / 2 + 1.75), -0.1, 0.3, 2.6 + 0.5 * (sx > 0), snow=None, r=0.72, tiers=4)
        hang(s, (x - sx * 0.1, 3.35, 0.74), 0.24)
        c.tube([(x, 3.95, 0.4), (x - sx * 0.1, 3.98, 0.74)], 0.045, IRONS, 5)
        s.lamp((x - sx * 0.3, 3.2, 1.3), 9, AMBERLIGHT, 0.3)
    c.tube([(-WIDE / 2 - 1.3, 7.22, 0.05), (0, 7.42, 0.05), (WIDE / 2 + 1.3, 7.26, 0.05)], 0.44, 'log_wall', 10, caps=(True, True))
    for sx in (-1, 1):
        c.disc(0.38, (sx * (WIDE / 2 + 1.31), 7.26, 0.05), PALEWOOD, 10, (sx, 0, 0))
    shield = np.array([(-0.55, 0.45), (0.55, 0.45), (0.62, 0.0), (0.35, -0.55), (0, -0.85), (-0.35, -0.55), (-0.62, 0.0)])
    c.face(np.c_[shield[::-1] + (0, 7.75), np.full(7, 0.62)], 'planks_red', (0, 0, 1))
    c.rail(np.c_[np.vstack([shield, shield[:1]]) + (0, 7.75), np.full(8, 0.6)], 0.12, 0.14, BRASS, (0, 0, 1), 0.02)
    for sx in (-1, 1):
        beam_ = smooth_path([(sx * 0.2, 8.0, 0.62), (sx * 0.95, 8.35, 0.8), (sx * 1.6, 9.0, 0.7), (sx * 1.75, 9.75, 0.5)], 4)
        c.tube(beam_, np.linspace(0.15, 0.05, len(beam_)), CREAM, 7, caps=(True, True))
        for q, (dx, dy) in zip((4, 7, 9), ((0.1, 0.85), (0.4, 0.75), (0.65, 0.35))):
            p = beam_[q]
            c.tube([p, p + (sx * dx * 0.6, dy * 0.6, 0.05), p + (sx * dx * 0.5, dy, 0.08)], [0.09, 0.07, 0.02], CREAM, 6, caps=(False, True))
    for q in range(9):
        x = lerp(-2.4, 2.4, q / 8)
        sprig(c, [(x, 6.98, 0.35), (x + 0.12, 6.72, 0.42), (x + 0.05, 6.42 - 0.12 * (q % 2), 0.4)], 0.15, LEAF, 4, 0.3, 0.3)
        if q % 2:
            with c.at(x + 0.04, 6.3, 0.42):
                c.lathe([(0.02, -0.2), (0.1, -0.1), (0.12, 0.02), (0.04, 0.12)], EARTH, 7)


def serra_stage(s):
    c = s.c
    cyclorama(c, (BUTTER, AMBER, ROSE, PLUM), (1.5, 3.1, 5.2))
    k = np.linspace(-2.86, 2.86, 9)
    g = np.array([[(x, 0.02 + 0.3 * ease(np.clip((-w - 2.6) / 1.3, 0, 1)), w) for x in k] for w in np.linspace(0, -3.95, 6)])
    c.sheet(g, LEAF, (0, 1, 0))
    orb(c, (1.0, 4.6, -3.86), 0.8, STARRY, 'cloth_red')
    def ridge(z, base, peaks, m, cap_m=None):
        p = [(-2.7, base)] + list(peaks) + [(2.7, base)]
        x = np.array([q[0] for q in p])
        y = np.array([q[1] for q in p])
        c.sheet(np.stack([np.stack([x, np.full(len(x), 0.0), np.full(len(x), z)], 1), np.stack([x, y, np.full(len(x), z)], 1)]), m, (0, 0, 1))
        if cap_m:
            for i in range(1, len(p) - 1):
                if y[i] > y[i - 1] and y[i] > y[i + 1]:
                    f = 0.34
                    a = (x[i] + (x[i - 1] - x[i]) * f, y[i] + (y[i - 1] - y[i]) * f)
                    b = (x[i] + (x[i + 1] - x[i]) * f, y[i] + (y[i + 1] - y[i]) * f)
                    mid = (x[i], y[i] - (y[i] - max(a[1], b[1])) * 0.55)
                    c.face([(a[0], a[1], z + 0.03), (mid[0], mid[1], z + 0.03), (b[0], b[1], z + 0.03), (x[i], y[i] + 0.01, z + 0.03)], cap_m, (0, 0, 1))
    ridge(-3.7, 1.6, [(-2.0, 3.0), (-1.3, 2.3), (-0.2, 4.6), (0.9, 2.7), (1.7, 3.6)], INDIGO, 'snow_fresh')
    ridge(-3.45, 1.1, [(-1.9, 1.9), (-0.9, 1.4), (0.3, 2.3), (1.3, 1.5), (2.1, 2.2)], TEAL)
    for x, z, h, r in ((-2.0, -3.1, 3.0, 0.62), (-1.15, -3.35, 2.2, 0.5), (2.05, -3.15, 2.7, 0.58), (1.35, -3.4, 1.8, 0.42)):
        fir(c, x, 0.2, z, h, 'cloth_green', 4, None, r)
    for q in range(3):
        a = q * TAU / 3
        c.tube([(math.sin(a) * 0.42, 0.24, -3.2 + math.cos(a) * 0.35), (math.sin(a + 2.6) * 0.12, 0.42, -3.2 + math.cos(a + 2.6) * 0.1)], 0.075, EARTH, 6, caps=(True, True))
    c.lathe_at((0, 0.26, -3.2), [(0.2, 0), (0.24, 0.14), (0.12, 0.4), (0.01, 0.66)], 'glow_fire', 8)
    for sx, y in ((-1.2, 6.3), (1.2, 6.3), (0, 2.6)):
        s.lamp((sx, y, -2.1), 18, '#ffd9b8', 0.5)


def board_(c, x, y0, z, long, wide, m, stripe, roll=0.0, thick=0.16):
    n = 13
    k = np.linspace(0, 1, n)
    half = wide / 2 * np.sin(np.clip(0.06 + 0.9 * k, 0, 1) * math.pi) ** 0.55
    half[-1] = 0.03
    with c.at(x, y0, z, roll=roll):
        rows = []
        for u in np.linspace(-1, 1, 5):
            rows.append(np.stack([half * u, k * long, np.full(n, thick / 2) * (1 - 0.5 * abs(u) ** 3)], 1))
        g = np.array(rows)
        c.sheet(g, m, (0, 0, 1))
        c.sheet(g * (1, 1, -1), m, (0, 0, -1))
        c.sheet(np.array([g[1] * (0.4, 1, 1) + (0, 0, 0.012), g[3] * (0.4, 1, 1) + (0, 0, 0.012)]), stripe, (0, 0, 1))
        for side in (g[0], g[-1]):
            c.rail(side * (1.01, 1, 0.0), 0.1, thick * 0.9, stripe, (0, 0, 1), profile=FLAT, caps=(False, False))


def shell_(c, at, r, m, yaw=0.0, roll=0.0):
    with c.at(*at, yaw, 0, roll):
        n = 13
        a = np.linspace(-1.15, 1.15, n)
        rows = []
        for t in (0.0, 0.35, 0.7, 1.0):
            k = r * (0.12 + 0.88 * t) * (1 + (0.05 * np.cos(np.arange(n) * math.pi)) * t)
            rows.append(np.stack([np.sin(a) * k, np.cos(a) * k, r * 0.34 * math.sin(t * math.pi * 0.7) + 0.03 * np.cos(np.arange(n) * math.pi) * t], 1))
        c.sheet(np.array(rows), m, (0, 0, 1))


def praia_frame(s):
    c = s.c
    tones = (('cloth_red', CREAM), (AMBER, 'cloth_red'), (MINT, 'cloth_blue'))
    for sx in (-1, 1):
        x = sx * (WIDE / 2 + 0.5)
        for q, (dx, h, roll, z) in enumerate(((0.95, 6.3, -0.1, -0.02), (0.0, 8.0, 0.0, 0.12))):
            m, stripe = tones[(q + (sx > 0)) % 3]
            board_(c, x + sx * dx, -0.35, z, h, 1.02, m, stripe, roll * sx)
        for y in (1.6, 5.2):
            c.lathe_at((x, y, 0.05), [(0.5, -0.14), (0.54, -0.07), (0.5, 0.0), (0.54, 0.07), (0.5, 0.14)], 'rope', 12)
        ball_(c, (x + sx * 0.55, 0.32, 0.65), 0.34, 'cloth_white', 10, 7)
        shell_(c, (x - sx * 0.1, 0.12, 0.75), 0.42, 'glow_pink', roll=sx * 0.4)
        star(c, (x + sx * 1.1, 0.24, 0.6), 0.34, ORANGE, 0.24, roll=0.4)
        s.lamp((x - sx * 0.4, 2.8, 1.6), 12, '#ffe2b0', 0.4)
    top = smooth_path([(-WIDE / 2 - 0.6, 7.1, 0.1), (-1.2, 7.55, 0.12), (1.2, 7.55, 0.12), (WIDE / 2 + 0.6, 7.1, 0.1)], 4)
    c.tube(top, 0.26, 'bamboo', 9, caps=(True, True))
    c.tube(top + (0, -0.42, 0.02), 0.2, 'bamboo', 9, caps=(True, True))
    for q in range(9):
        a = lerp(-1.35, 1.35, q / 8)
        long = 2.7 - 0.6 * abs(a)
        rib = smooth_path([(0, 7.7, 0.2), (math.sin(a) * long * 0.45, 7.7 + math.cos(a) * long * 0.42 + 0.35, 0.34), (math.sin(a) * long, 7.7 + math.cos(a) * long * 0.62, 0.62), (math.sin(a) * long * 1.3, 7.45 + math.cos(a) * long * 0.5, 0.78)], 3)
        n = len(rib)
        w = 0.46 * np.sin(np.linspace(0.08, 0.97, n) * math.pi) ** 0.6
        side = np.array((math.cos(a), -math.sin(a), 0))
        g = np.stack([rib - side * w[:, None] - (0, 0.12, 0), rib, rib + side * w[:, None] - (0, 0.12, 0)])
        c.sheet(g, ('cloth_green', LEAF)[q % 2], (0, 0.5, 1))
        c.sheet(g - (0, 0.02, 0.03), LEAF, (0, -0.5, -1))
    for x in (-0.32, 0.05, 0.36):
        ball_(c, (x, 7.42, 0.52), 0.21, EARTH, 9, 6)
    for q in range(7):
        x = lerp(-2.3, 2.3, q / 6)
        c.tube([(x, 7.0, 0.3), (x, 6.62 - 0.14 * (q % 2), 0.3)], 0.015, 'rope', 3)
        if q % 2:
            star(c, (x, 6.4, 0.3), 0.19, ORANGE, 0.25)
        else:
            shell_(c, (x, 6.12, 0.28), 0.24, CREAM)


def praia_stage(s):
    c = s.c
    cyclorama(c, (CREAM, SKY, TEAL), (2.0, 4.9))
    k = np.linspace(-2.86, 2.86, 7)
    g = np.array([[(x, 0.02 + 0.16 * math.sin(np.clip((-w - 2.2) / 1.2, 0, 1) * math.pi), w) for x in k] for w in np.linspace(0, -3.5, 7)])
    c.sheet(g, BUTTER, (0, 1, 0))
    for q, (z, low, y, m) in enumerate(((-3.52, 0.06, 0.4, MINT), (-3.66, 0.3, 0.84, TEAL), (-3.8, 0.74, 1.3, 'cloth_blue'))):
        x = np.linspace(-2.95, 2.95, 24)
        crest = y + 0.1 * np.abs(np.sin(x * 2.6 + q))
        line = lambda h: np.stack([x, np.broadcast_to(h, 24), np.full(24, z)], 1)
        c.sheet(np.stack([line(low), line(crest - 0.1)]), m, (0, 0, 1))
        c.sheet(np.stack([line(crest - 0.1), line(crest)]), 'cloth_white', (0, 0, 1))
    orb(c, (-0.9, 4.3, -3.88), 0.9, STARRY, ORANGE)
    for q in range(12):
        a = q * TAU / 12
        c.face([(-0.9 + math.cos(a - 0.07) * 1.12, 4.3 + math.sin(a - 0.07) * 1.12, -3.87), (-0.9 + math.cos(a + 0.07) * 1.12, 4.3 + math.sin(a + 0.07) * 1.12, -3.87), (-0.9 + math.cos(a) * 1.55, 4.3 + math.sin(a) * 1.55, -3.87)], ORANGE, (0, 0, 1))
    for x, y, k_ in ((1.3, 5.6, 1.0), (-2.0, 6.1, 0.7)):
        for dx, dy, r in ((0, 0, 0.4), (0.42, -0.05, 0.3), (-0.42, -0.06, 0.28), (0.12, 0.2, 0.3)):
            ball_(c, (x + dx * k_, y + dy * k_, -3.6), r * k_, 'cloth_white', 9, 6)
    c.tube([(1.55, 0.0, -3.0), (1.35, 2.5, -3.05)], 0.05, CREAM, 6)
    n = 12
    a = np.linspace(0, TAU, n + 1)
    with c.at(1.34, 2.5, -3.05, roll=0.08):
        for q in range(n):
            g = np.array([[(math.sin(a[i]) * r, y, math.cos(a[i]) * r) for i in (q, q + 1)] for r, y in ((0.02, 0.18), (0.6, 0.06), (1.12, -0.26))])
            c.sheet(g, ('cloth_red', 'cloth_white')[q % 2], (0, 1, 0))
            c.sheet(g - (0, 0.02, 0), ('cloth_red', 'cloth_white')[q % 2], (0, -1, 0))
    path = smooth_path([(-2.1, 0, -3.1), (-1.95, 1.6, -3.15), (-1.55, 3.3, -3.1)], 4)
    c.tube(path, np.linspace(0.2, 0.12, len(path)), PALEWOOD, 7)
    for q in range(7):
        b = q * TAU / 7
        rib = smooth_path([(-1.55, 3.3, -3.1), (-1.55 + math.sin(b) * 0.7, 3.62, -3.1 + math.cos(b) * 0.4), (-1.55 + math.sin(b) * 1.35, 3.0, -3.1 + math.cos(b) * 0.7)], 3)
        side = np.array((math.cos(b), 0, -math.sin(b)))
        w = 0.24 * np.sin(np.linspace(0.1, 0.97, len(rib)) * math.pi)
        g = np.stack([rib - side * w[:, None], rib + (0, 0.05, 0), rib + side * w[:, None]])
        c.sheet(g, 'cloth_green', (0, 1, 0))
        c.sheet(g - (0, 0.02, 0), LEAF, (0, -1, 0))
    ball_(c, (0.5, 0.34, -3.15), 0.3, 'cloth_white', 12, 8)
    for q in range(3):
        c.tube(np.stack([0.5 + np.cos(np.linspace(0, TAU, 15)) * 0.302 * math.cos(q), 0.34 + np.sin(np.linspace(0, TAU, 15)) * 0.302, -3.15 + np.cos(np.linspace(0, TAU, 15)) * 0.302 * math.sin(q)], 1), 0.035, ('cloth_red', AMBER, 'cloth_blue')[q], 4)
    for sx, y in ((-1.2, 6.4), (1.2, 6.4), (0, 2.8)):
        s.lamp((sx, y, -2.1), 42, '#ffe4b0', 0.5)


def lucas_frame(s):
    c = s.c
    light, dark = CREAM, MIDNIGHT
    for sx in (-1, 1):
        x = sx * (WIDE / 2 + 0.5)
        y = -0.1
        for q in range(9):
            h = (0.95, 0.72, 0.84)[q % 3]
            w = 0.98 if q % 2 else 0.84
            c.box((w, h - 0.05, w), (x + 0.05 * sx * (-1) ** q, y, 0), light if q % 2 else dark, c=0.06, yaw=0.12 * (q % 3 - 1), bottom=True)
            if q % 3 == 1:
                c.box((0.3, 0.3, 0.1), (x, y + h * 0.3, w / 2), dark, c=0.02, roll=math.pi / 4)
            y += h
        for q, (dx, dz, k) in enumerate(((1.15, 0.35, 0.95), (1.55, -0.45, 0.7), (1.1, 0.4, 0.55))):
            c.box((k, k, k), (x + sx * dx, -0.1 + (0.9 if q == 2 else 0), dz), (dark, light, light)[q], c=0.05, yaw=0.3 * q * sx)
        s.lamp((x - sx * 0.6, 3.0, 1.6), 12, '#ffe9d0', 0.4)
    top = 7.18
    n = 11
    for q in range(n):
        x = lerp(-WIDE / 2 - 0.55, WIDE / 2 + 0.55, (q + 0.5) / n)
        c.box((0.6, 0.72 + 0.12 * (q % 2), 0.72), (x, top, 0), light if q % 2 else dark, c=0.05, bottom=True)
    for sx in (-1, 1):
        x = sx * 1.25
        c.box((0.5, 2.1, 0.55), (x - 0.42, top + 0.8, 0), light, c=0.05)
        c.box((1.35, 0.5, 0.55), (x + 0.02, top + 0.8, 0.01), light, c=0.05)
        c.box((0.2, 1.7, 0.1), (x - 0.42, top + 1.05, 0.28), 'led_white', c=0.0)
        c.box((0.95, 0.18, 0.1), (x + 0.05, top + 0.96, 0.29), 'led_white', c=0.0)
    c.box((0.36, 0.36, 0.36), (0.0, top + 0.86, 0.1), PLUM, c=0.03, roll=math.pi / 4)


def lucas_stage(s):
    c = s.c
    cyclorama(c, (PLUM, INDIGO, MIDNIGHT), (2.4, 5.0))
    k = np.linspace(-2.86, 2.86, 7)
    for i in range(6):
        for j in range(4):
            a, b = lerp(-2.86, 2.86, i / 6), lerp(-2.86, 2.86, (i + 1) / 6)
            z0, z1 = lerp(0, -3.95, j / 4), lerp(0, -3.95, (j + 1) / 4)
            c.face([(a, 0.02, z0), (b, 0.02, z0), (b, 0.02, z1), (a, 0.02, z1)], CREAM if (i + j) % 2 else MIDNIGHT, (0, 1, 0))
    rng = random.Random(9)
    for q in range(11):
        x = lerp(-2.3, 2.3, q / 10)
        h = 1.3 + 2.4 * abs(math.sin(q * 1.9 + 0.6))
        c.box((0.44, h, 0.3), (x, 0, -3.62 if abs(x) < 1.7 else -3.1), (MIDNIGHT, INDIGO)[q % 2], c=0.02)
        for i in range(int(h / 0.45)):
            if (q + i) % 3:
                c.box((0.13, 0.17, 0.02), (x - 0.09 + 0.19 * (i % 2), 0.28 + i * 0.43, (-3.62 if abs(x) < 1.7 else -3.1) + 0.155), GLOW, c=0.0)
    orb(c, (1.35, 5.4, -3.84), 0.66, CREAM, LILAC, 24)
    s.text('{.}', (0, 5.0, -3.72), size=1.5, color='#fff6e4', width=3.2, glow=2.2)
    for x, w in ((-1.05, 0.0), (0.45, 0.0)):
        c.box((0.34, 1.35, 0.34), (x, 0.02, -3.12), CREAM, c=0.03)
        c.box((0.92, 0.34, 0.34), (x + 0.28, 0.02, -3.1), CREAM, c=0.03)
    for sx, y in ((-1.2, 6.4), (1.2, 6.4), (0, 2.6)):
        s.lamp((sx, y, -2.1), 26, '#ffe2f4', 0.5)


FRAMES = {'natal': (natal_frame, natal_stage), 'serra': (serra_frame, serra_stage), 'praia': (praia_frame, praia_stage), 'lucas': (lucas_frame, lucas_stage)}


def big(v, biome, az, seed):
    x, z = spot_at(az, RING)
    s = Lot(v, f'espelho_{biome}', (x, z), facing_to(x, z, *MIRRORS), seed, y=GARDEN + 0.05)
    c = s.c
    cabinet(c, {'natal': INDIGO, 'serra': MOSS, 'praia': TEAL, 'lucas': PLUM}[biome])
    frame_, stage = FRAMES[biome]
    frame_(s)
    stage(s)
    s.point('mirror', (0, 0, 0), biome=biome, width=WIDE, height=TALL, deep=DEEP)
    for sx in (-1, 1):
        s.solid((0.74, 8.0, DEEP + 0.8), (sx * (WIDE / 2 + 0.44), -0.2, 0.05 - DEEP / 2))
    s.solid((6.6, 8.0, 0.5), (0, -0.2, -DEEP - 0.2))
    a = np.linspace(0, TAU, 25)
    f = s.d
    for r0, r1, m in ((0.74, 0.86, STARRY), (0.0, 0.62, WALK)):
        if r0:
            f.sheet(np.stack([np.stack([np.cos(a) * r, np.full(25, 0.022), 2.3 + np.sin(a) * r], 1) for r in (r0, r1)]), m, (0, 1, 0))
    star(f, (0, 0.02, 2.3), 0.5, STARRY, 0.05, pitch=-math.pi / 2)
    s.point('perch', (0, 9.1 if biome != 'praia' else 8.1, 0.1), kind='owl')
    s.mown(3.6, 2.8, (0, 0, -DEEP / 2))
    side, pose = BESIDE[biome]
    s.spot((side, 0, 2.9), math.pi, pose)
    s.done()
    return s


def funny(v, kind, x, z, tx, tz, seed):
    s = Lot(v, f'espelhinho_{kind}', (x, z), facing_to(x, z, tx, tz), seed)
    c = s.c
    w, h, y0 = 1.2, 2.2, 0.32
    flip = kind == 'flip'
    c.face([(-w / 2, y0, -0.03), (w / 2, y0, -0.03), (w / 2, y0 + h, -0.03), (-w / 2, y0 + h, -0.03)], 'metal_brushed', (0, 0, 1))
    c.face([(-w / 2 - 0.05, y0 - 0.05, -0.1), (w / 2 + 0.05, y0 - 0.05, -0.1), (w / 2 + 0.05, y0 + h + 0.05, -0.1), (-w / 2 - 0.05, y0 + h + 0.05, -0.1)], INKWOOD, (0, 0, -1))
    t = np.linspace(0, 1, 9)
    puff = {'fat': 0.5, 'thin': -0.0, 'flip': 0.18, 'crack': 0.1}[kind]
    tone = {'fat': 'cloth_red', 'thin': 'cloth_blue', 'flip': BRASS, 'crack': PLUM}[kind]
    for sx in (-1, 1):
        x_ = sx * (w / 2 + 0.12 + puff * np.sin(t * math.pi))
        if kind == 'thin':
            x_ = sx * (w / 2 + 0.12 + 0.34 * np.abs(t - 0.5) * 2)
        if kind == 'crack':
            x_ = sx * (w / 2 + 0.14 + 0.13 * (np.arange(9) % 2))
        c.sheet(np.stack([np.stack([np.full(9, sx * (w / 2 + 0.0)), y0 + t * h, np.full(9, 0.0)], 1), np.stack([x_, y0 + t * h, np.full(9, 0.0)], 1)]), tone, (0, 0, 1))
        c.sheet(np.stack([np.stack([np.full(9, sx * (w / 2 + 0.0)), y0 + t * h, np.full(9, -0.12)], 1), np.stack([x_, y0 + t * h, np.full(9, -0.12)], 1)]), tone, (0, 0, -1))
        c.tube(np.stack([x_, y0 + t * h, np.full(9, -0.04)], 1), 0.1, BRASS, 7, caps=(True, True))
    for y in (y0 - 0.02, y0 + h + 0.02):
        c.tube([(-w / 2 - 0.42, y, -0.02), (0, y + (0.1 if y > 1 else -0.03), -0.02), (w / 2 + 0.42, y, -0.02)], 0.1, BRASS, 7, caps=(True, True))
    up = y0 + h + 0.12
    if kind == 'fat':
        for dx in (-0.5, 0, 0.5):
            ball_(c, (dx, up + 0.22, 0), 0.3 - 0.08 * abs(dx), 'cloth_red', 10, 7)
    elif kind == 'thin':
        c.tube([(0, up, 0), (0.06, up + 0.8, 0), (0, up + 1.5, 0)], [0.16, 0.09, 0.03], 'cloth_blue', 7, caps=(False, True))
        star(c, (0, up + 1.7, 0), 0.22, STARRY, 0.3)
    elif flip:
        for sx in (-0.42, 0.42):
            c.tube(smooth_path([(sx, up, 0), (sx * 1.2, up + 0.5, 0), (sx * 0.9, up + 0.9, 0)], 3), 0.075, BRASS, 6)
            ball_(c, (sx * 0.9, up + 0.98, 0), 0.14, BRASS, 8, 5)
    else:
        zig = np.array([(-0.75, up), (-0.45, up + 0.7), (-0.2, up + 0.25), (0.1, up + 0.95), (0.35, up + 0.3), (0.75, up + 0.62), (0.7, up)])
        c.face(np.c_[zig[::-1], np.full(7, 0.03)], PLUM, (0, 0, 1))
        c.face(np.c_[zig, np.full(7, -0.07)], PLUM, (0, 0, -1))
    for sx in (-1, 1):
        c.tube(smooth_path([(sx * 0.5, y0, 0.0), (sx * 0.62, 0.1, 0.28), (sx * 0.8, -0.12, 0.42)], 3), 0.08, BRASS, 6)
        c.tube(smooth_path([(sx * 0.5, y0 + 0.5, -0.1), (sx * 0.6, 0.2, -0.5), (sx * 0.7, -0.15, -0.8)], 3), 0.06, BRASS, 6)
    s.point('mirror', (0, y0, 0), biome=kind, width=w, height=h, deep=0.0)
    s.solid((2.0, 2.8, 0.3), (0, 0, -0.05), surface='metal')
    s.lamp((0, 2.6, 1.4), 18, AMBERLIGHT, 0.35, aim=(0, 1.2, 0))
    x, _, z = s.to(0, 0, 1.5)
    ground = (climb if kind == 'crack' else drape_on)(v, np.array((x, z)), 0.04)
    v.spot((x, float(ground[1]), z), s.yaw, VAIN[kind])
    s.done()


def climb(v, xz, lift=0.0):
    a, b = np.array(FOOT), np.array(HEAD)
    g = drape_on(v, xz)
    t = (g[..., [0, 2]] - a) @ (b - a) / ((b - a) @ (b - a))
    y = lerp(v.terrain.height(*FOOT), GARDEN, np.clip(t, 0, 1))
    g[..., 1] = np.where((t > 0) & (t < 1.03), np.maximum(g[..., 1], y), g[..., 1]) + lift
    return g


def causeway(v):
    s = Nook(v, 'jardim:rampa', (0.0, 0.0), 0.0, 1352, y=0.0)
    a, b = (climb(v, np.array(p), 0.03) for p in (FOOT, HEAD))
    way = b - a
    long = float(np.hypot(way[0], way[2]))
    flat = way * (1, 0, 1) / long
    side = np.array((flat[2], 0, -flat[0]))
    tilt = math.atan2(way[1], long)
    mid = (a + b) / 2 - (np.array((0, math.cos(tilt), 0)) - flat * math.sin(tilt)) * 0.5
    v.collider('box', tuple(float(q) for q in mid), half=(3.3, 0.5, long / 2 / math.cos(tilt)), yaw=math.atan2(flat[0], flat[2]), pitch=-tilt, surface='stone')
    t = np.linspace(0, 1, 9)[:, None]
    for k in (-1, 1):
        skirt(v, s.c, a + way * t + side * k * 3.24, out=tuple(side * k), rows=2, cap=False)
        parapet(s, s.c, a + way * 0.26 + side * k * 3.1, a + way * 0.97 + side * k * 3.1, 0.4, 0.3)
    s.done()


def garden(v):
    c = Clay(1300)
    a = np.linspace(0, TAU, 73)
    mx, mz = MIRRORS
    ring = lambda r, h: np.stack([mx + np.sin(a) * r, np.full(73, GARDEN + h), mz + np.cos(a) * r], 1)
    c.sheet(np.stack([ring(r, 0.05) for r in (0.02, 2.4, 4.8, 7.2, 9.6)]), PAVE, (0, 1, 0))
    c.sheet(np.stack([ring(9.6, 0.05), ring(11.4, 0.05), ring(13.4, 0.05), ring(13.9, -0.03)]), WALK, (0, 1, 0))
    for r0, r1, m, h in ((9.45, 9.75, BLOCKS, 0.066), (7.9, 7.98, BRASS, 0.066), (1.5, 1.58, BRASS, 0.098)):
        c.sheet(np.stack([ring(r0, h), ring(r1, h)]), m, (0, 1, 0))
    p = star_points(7.6, 0.44, 8, math.pi / 8)
    core = np.array(MIRRORS)
    for q in range(16):
        e0, e1 = p[q], p[(q + 1) % 16]
        for m, k0, k1, h in (((WALK, SKY)[q % 2], 0.0, 1.0, 0.066),):
            c.face([(core[0], GARDEN + h, core[1]), (core[0] + e0[0], GARDEN + h, core[1] + e0[1]), (core[0] + e1[0], GARDEN + h, core[1] + e1[1])], m, (0, 1, 0))
        t = unit(e1 - e0)
        n = np.array((-t[1], t[0])) * 0.05
        c.face([(core[0] + (e0 - n)[0], GARDEN + 0.082, core[1] + (e0 - n)[1]), (core[0] + (e1 - n)[0], GARDEN + 0.082, core[1] + (e1 - n)[1]), (core[0] + (e1 + n)[0], GARDEN + 0.082, core[1] + (e1 + n)[1]), (core[0] + (e0 + n)[0], GARDEN + 0.082, core[1] + (e0 + n)[1])], BRASS, (0, 1, 0))
    for t in (0.16, 0.44, 0.785, 1.13, 1.41):
        v.data['mown'].append(rounded((mx, mz, 13.6 * math.cos(t), 13.6 * math.sin(t), 0.0)))
    v.data['clear'].append(rounded((mx, mz, 15.6)))
    west_ = [(216.2, -45.6), (222.0, -43.4), (229.0, -41.2), (236.0, -40.2), (241.0, -40.0)]
    south_ = [(249.2, -0.6), (250.05, -5.5), FOOT, (252.33, -18.4), HEAD, (253.8, -26.6)]
    for q, pts in enumerate((west_, south_)):
        line = smooth_path([(x, 0, z) for x, z in pts], 5)[:, [0, 2]]
        t = unit(np.gradient(line, axis=0))
        side = np.stack([-t[:, 1], t[:, 0]], 1)
        lay = climb if q else drape_on
        rows = lay(v, np.stack([line + side * o for o in (-2.9, -1.5, 0, 1.5, 2.9)]), 0.04)
        c.sheet(rows, PAVE, (0, 1, 0))
        for a, b in zip(line[:-1:2], [*line[2::2], line[-1]]):
            v.data['clear'].append(rounded((*(a + b) / 2, 4.0)))
            v.data['mown'].append(rounded(((a + b)[0] / 2, (a + b)[1] / 2, 2.6, float(np.linalg.norm(b - a)) / 2 + 0.5, math.atan2(*(b - a)))))
        clear = line[:, 1] < RUNWAY[2] - 0.6 if q else np.ones(len(line), bool)
        line, side = line[clear], side[clear]
        for k in (-1, 1):
            edge = lay(v, np.stack([line + side * k * o for o in (2.84, 2.9, 3.16, 3.22)]))
            edge[..., 1] += np.array((0.02, 0.085, 0.085, -0.02))[:, None]
            c.sheet(edge, KERB, (0, 1, 0))
        for i in range(2, len(line) - 1, 3):
            for k in (-1, 1):
                x, z = line[i] + side[i] * k * 3.02
                v.place('estrela_chao', tuple(float(t) for t in lay(v, np.array((x, z)), 0.07)), i, 0.9)
    v.clay(c, 'jardim:piso', floor=True, shadow=False)
    causeway(v)
    for q, (biome, az) in enumerate(ORDER):
        big(v, biome, az, 1310 + q * 7)
    for q, az in enumerate((13.0, 59.0, 105.0)):
        x, z = spot_at(az, RING + 1.6)
        v.place('arvore_lua' if q % 2 else 'arvore_mola', (x, GARDEN + 0.05, z), facing_to(x, z, *MIRRORS), 1.25)
        x, z = spot_at(az, RING - 0.3)
        v.place(('vaso_a', 'vaso_b')[q % 2], (x, GARDEN + 0.05, z), q, 1.3)
    for kind, x, z, tx, tz, seed in (('fat', 228.6, -45.7, 229.0, -41.2, 1), ('thin', 229.4, -36.9, 228.4, -41.6, 2), ('flip', 234.4, -45.0, 235.0, -40.4, 3), ('crack', 247.6, -13.6, 251.6, -13.0, 4)):
        funny(v, kind, x, z, tx, tz, 1340 + seed)
    for x, z in ((238.6, -36.0), (240.6, -45.2), (249.0, -25.2), (258.6, -25.4), (221.0, -39.6), (246.4, -8.9)):
        post(v, x, z, *MIRRORS, power=50)
    for az, r in ((213.0, 11.6), (240.0, 11.8), (302.0, 11.4)):
        x, z = spot_at(az, r)
        seat(v, x, z, *MIRRORS, ('sit', 'sit') if az != 240.0 else ('sit',), y=GARDEN + 0.05)
    x, z = (float(q) for q in ROW.side(63.0, 6.6))
    b = Lot(v, 'placa_espelhos', (x, z), facing_to(x, z, *ROW.at(51.0)), 1350)
    for sx in (-1.3, 1.3):
        b.c.tube(smooth_path([(sx, -0.4, 0), (sx * 1.05, 0.9, 0), (sx * 0.98, 2.4, 0)], 3), 0.1, TIMBER, 7)
        ball_(b.c, (sx * 0.98, 2.5, 0), 0.15, STARRY, 8, 5)
    plaque(b, 'MIRROR GARDEN\nMIND YOUR REFLECTION||JARDIM DOS ESPELHOS\nCUIDADO COM O SEU REFLEXO', 0, 1.72, 0.12, 3.1, 1.0, INKWOOD, BRASS, size=0.32, glow=1.1)
    b.solid((3.0, 2.3, 0.3), (0, 0, 0))
    b.done()
    v.point('lights', (mx, GARDEN, mz), 0.0, radius=9, height=9, count=8)
    for q in range(7):
        t = q * TAU / 7
        x, z = mx + math.sin(t) * 6.4, mz + math.cos(t) * 6.4
        v.place('lanterna_solta', (x, GARDEN + 6.4 + 0.7 * (q % 3), z), q, 1.0)
        v.lamp((x, GARDEN + 5.4, z), AMBERLIGHT, 14, 0.35)
    v.point('spark', (float(spot_at(105.0, 15.8)[0]), v.terrain.height(*spot_at(105.0, 15.8)) + 1.0, float(spot_at(105.0, 15.8)[1])))
    for az, pose, r in ((350.0, 'photo', 2.3), (36.0, 'wave', 2.3), (82.0, 'dance', 5.3), (128.0, 'cheer', 4.4)):
        x, z = spot_at(az, RING - r)
        out = spot_at(az, RING)
        v.spot((x, GARDEN + 0.05, z), facing_to(x, z, *out) + math.pi, pose)
