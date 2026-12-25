from serra_house import *


def barrel(c, at=(0, 0, 0), r=0.34, h=0.9, m=BRIGHT, lid=True, tilt=0.0, yaw=0.0):
    with c.at(at, yaw=yaw, pitch=tilt):
        c.lathe([(r * 0.8, 0.0), (r * 0.98, h * 0.22), (r * 1.08, h * 0.5), (r * 0.98, h * 0.78), (r * 0.8, h), (r * 0.68, h), (r * 0.66, h - 0.07)], m, 12)
        if lid:
            disc(c, (0, h - 0.065, 0), r * 0.7, PALE, 12, rotation(0, -math.pi / 2))
        for q in (0.23, 0.77):
            c.lathe([(r * 0.97, h * q - 0.07), (r * 1.08, h * q - 0.05), (r * 1.08, h * q + 0.05), (r * 0.97, h * q + 0.07)], IRON, 12)


def crate(c, at=(0, 0, 0), size=(0.8, 0.6, 0.6), yaw=0.0, m='planks_deck', open_=False, seed=0):
    w, h, d = size
    with c.at(at, yaw=yaw):
        if open_:
            for yaw_, run, reach in ((0, w, d), (math.pi, w, d), (RIGHT, d, w), (LEFT, d, w)):
                with c.at((0, 0, 0), yaw=yaw_):
                    c.beam((-run / 2 + 0.03, h / 2, reach / 2 - 0.04), (run / 2 - 0.03, h / 2, reach / 2 - 0.04), 0.06, h * 0.94, m, 0.0)
        else:
            c.block((w - 0.06, h - 0.06, d - 0.06), m, 0.03, 0.0, (0, h / 2, 0))
        e = 0.12
        for y in (e / 2, h - e / 2):
            for z in (-1, 1):
                c.beam((-w / 2, y, z * (d / 2 - e * 0.4)), (w / 2, y, z * (d / 2 - e * 0.4)), e, e, TIMBER, 0.0)
        for x in (-1, 1):
            for z in (-1, 1):
                c.beam((x * (w / 2 - e * 0.4), 0, z * (d / 2 - e * 0.4)), (x * (w / 2 - e * 0.4), h, z * (d / 2 - e * 0.4)), e, e, TIMBER, 0.0, up=(0, 0, 1))


def sack(c, at=(0, 0, 0), r=0.3, h=0.62, m='canvas', yaw=0.0, seed=0, lean=0.0):
    n = 10
    rnd = random.Random(seed)
    lump = [rnd.uniform(0.88, 1.12) for _ in range(n)]
    prof = [(0.7, 0.0), (1.02, 0.1), (1.08, 0.34), (0.9, 0.62), (0.46, 0.8), (0.24, 0.86), (0.36, 0.94), (0.4, 1.0)]
    with c.at(at, yaw=yaw, roll=lean):
        rings = [[(math.cos(-TAU * j / n) * r * k * lump[(j + i) % n], y * h, math.sin(-TAU * j / n) * r * k * lump[(j + i) % n] * 0.86) for j in range(n)] for i, (k, y) in enumerate(prof)]
        c.rings(rings, m, caps=(True, True), faces_per_side=[list(range(n))])
        c.lathe([(r * 0.27, h * 0.845), (r * 0.31, h * 0.86), (r * 0.27, h * 0.875)], ROPE, 8)


def basket(c, at=(0, 0, 0), r=0.3, h=0.32, fill=None, seed=0, yaw=0.0):
    rnd = random.Random(seed)
    with c.at(at, yaw=yaw):
        c.lathe([(r * 0.72, 0.0), (r * 0.94, h * 0.5), (r * 1.02, h), (r * 0.86, h), (r * 0.8, h * 0.5)], ROPE, 10)
        c.lathe([(r * 0.98, h - 0.06), (r * 1.16, h), (r * 0.98, h + 0.06)], ROPE, 10)
        if fill:
            for i in range(6):
                a, q = i * TAU / 5, 0 if i == 5 else r * 0.56
                orb(c, (math.cos(a) * q, h * 0.92 + (0.1 if i == 5 else rnd.uniform(0, 0.03)), math.sin(a) * q), r * 0.4, fill, 6)
        else:
            disc(c, (0, h * 0.55, 0), r * 0.85, TIMBER, 10, rotation(0, -math.pi / 2), dark=0.5)


def bucket(c, at=(0, 0, 0), r=0.21, h=0.34, m=PALE, handle=True):
    x, y, z = at
    c.lathe([(r * 0.78, 0), (r * 1.04, h), (r * 0.86, h), (r * 0.7, 0.05)], m, 10, at)
    k = r * lerp(0.78, 1.04, 0.62)
    c.lathe([(k - 0.01, h * 0.62 - 0.05), (k + 0.025, h * 0.62 - 0.03), (k + 0.03, h * 0.62 + 0.03), (k + 0.01, h * 0.62 + 0.05)], IRON, 10, at)
    if handle:
        c.tube(arc((x, y + h * 0.95, z), r * 1.0, 0.1, math.pi - 0.1, 6), 0.026, IRON, 4)


def firewood(c, at=(0, 0, 0), w=2.4, h=1.25, d=0.62, seed=0, yaw=0.0, frame=True):
    rnd = random.Random(seed)
    with c.at(at, yaw=yaw):
        r = 0.17
        rows = max(1, int(round(h / (r * 1.76))))
        for i in range(rows):
            n = int((w - 0.24) / (r * 2.02))
            for j in range(n):
                x = -w / 2 + 0.3 + (j + 0.5 * (i % 2)) * r * 2.02 + rnd.uniform(-0.015, 0.015)
                if x > w / 2 - 0.24:
                    continue
                k = r * rnd.uniform(0.86, 1.06)
                y = 0.14 + r + i * r * 1.76
                push = rnd.uniform(-0.07, 0.07)
                c.log((x, y, -d / 2 + push), (x, y, d / 2 + push), k, k, 'bark', 7, 1, 0.05, cap_m='wood_plain', lip=0.03, dark=rnd.uniform(0, 0.12))
        if frame:
            for x in (-1, 1):
                c.beam((x * (w / 2 + 0.06), -0.2, 0), (x * (w / 2 + 0.12), h + 0.42, 0), 0.2, 0.42, TIMBER, 0.05, up=(0, 0, 1))
            c.beam((-w / 2 - 0.1, 0.07, 0), (w / 2 + 0.1, 0.07, 0), 0.5, 0.16, TIMBER, 0.03)
            for i in range(3):
                x0, k = -w / 2 - 0.26 + i * (w + 0.52) / 3, (w + 0.52) / 3
                c.slab([(x0 + 0.01, -0.56), (x0 + k - 0.01, -0.56 + rnd.uniform(-0.06, 0.06)), (x0 + k - 0.01, 0.56), (x0 + 0.01, 0.56)], 0.12, 'planks_red', 0.03, rotation(0, -math.pi / 2 + 0.24), (0, h + 0.5, 0), grain='y')


def fence(c, w=2.6, seed=0):
    rnd = random.Random(seed)
    for x in (-w / 2, 0.0):
        c.log((x, -0.35, 0), (x + rnd.uniform(-0.08, 0.08), 1.2 + rnd.uniform(-0.1, 0.12), rnd.uniform(-0.05, 0.05)), 0.15, 0.13, 'bark', 7, lip=0.05, cap_m='wood_plain')
    for y in (0.42, 0.86):
        c.log((-w / 2 - 0.2, y + rnd.uniform(-0.05, 0.05), 0.13), (w / 2 + 0.05, y + rnd.uniform(-0.05, 0.05), 0.13), 0.1, 0.085, PALE, 6, lip=0.03, dark=rnd.uniform(0, 0.08))
    c.lashing((0.0, 0.88, 0.06), (1, 0, 0), 0.36, 0.26, 1, 0.045)


def drywall(c, w=3.0, h=0.95, seed=0, depth=0.7):
    rnd = random.Random(seed)
    for yaw in (0, math.pi):
        with c.at((0, -0.25, 0), yaw=yaw):
            place = lambda x, y, z: (x - w / 2, y, depth / 2 - 0.1 * y + z * 0.9)
            stones(c, place, w, h + 0.2, (0.58, 0.3), (ROCK, WARM), 0.09, seed=seed + int(yaw), depth=0.12)
    x = -w / 2
    while x < w / 2 - 0.1:
        k = min(rnd.uniform(0.6, 0.95), w / 2 - x)
        k = w / 2 - x if w / 2 - x - k < 0.35 else k
        c.block((k - 0.02, rnd.uniform(0.28, 0.4), depth * rnd.uniform(0.92, 1.08)), WARM if rnd.random() < 0.5 else ROCK, 0.1, 0.03, (x + k / 2, h + 0.04, 0), rotation(rnd.uniform(-0.1, 0.1), 0, rnd.uniform(-0.07, 0.07)), scale=2.0, dark=rnd.uniform(0, 0.1))
        x += k


def bench(c, w=1.9, h=0.46, seed=0, back=False, m=PALE):
    c.beam((-w / 2, h - 0.08, 0), (w / 2, h - 0.08, 0), 0.48, 0.17, m, 0.045, segments=2, wobble=0.03)
    for x in (-1, 1):
        c.log((x * (w / 2 - 0.28), -0.1, 0), (x * (w / 2 - 0.28), h - 0.12, 0), 0.19, 0.17, 'bark', 7, lip=0.0, caps=(False, False))
    if back:
        for x in (-1, 1):
            c.beam((x * (w / 2 - 0.2), h - 0.1, 0.17), (x * (w / 2 - 0.2), h + 0.56, 0.3), 0.15, 0.15, TIMBER, 0.03, up=(0, 0, 1))
        c.beam((-w / 2, h + 0.44, 0.27), (w / 2, h + 0.44, 0.27), 0.12, 0.32, m, 0.03)


def table(c, w=2.4, d=1.0, h=0.78, seed=0, m=BRIGHT, legs=True):
    n = 3
    for i in range(n):
        z = -d / 2 + d * (i + 0.5) / n
        c.beam((-w / 2 - 0.04 * (i % 2), h - 0.07, z), (w / 2 + 0.04 * (i % 2), h - 0.07, z), d / n - 0.014, 0.14, m, 0.03)
    for x in (-1, 1):
        q = x * (w / 2 - 0.38)
        if legs:
            for s in (-1, 1):
                c.beam((q, -0.05, s * d * 0.42), (q, h - 0.12, -s * d * 0.28), 0.17, 0.2, TIMBER, 0.03, up=(1, 0, 0))


def stool(c, at=(0, 0, 0), r=0.24, h=0.46, m='bark'):
    x, y, z = at
    c.log((x, y - 0.1, z), (x, y + h, z), r * 1.06, r, m, 9, 1, 0.07, cap_m='wood_plain', lip=0.02)


def cart(c, seed=0):
    r = 0.62
    for x in (-1, 1):
        o = (x * 0.76, r, 0.1)
        b = rotation(math.pi / 2)
        hoop(c, o, r - 0.02, 0.2, 0.18, TIMBER, 14, b)
        hoop(c, o, 0.08, 0.16, 0.28, GOLD, 8, b)
        for i in range(3):
            a = math.pi * i / 3
            d = np.array([0, math.cos(a), math.sin(a)]) * r
            c.beam(np.array(o) - d, np.array(o) + d, 0.12, 0.1, PALE, 0.0, ends=False, up=(1, 0, 0))
    c.beam((-0.85, r, 0.1), (0.85, r, 0.1), 0.15, 0.15, TIMBER, 0.0)
    for x in (-0.42, 0.42):
        c.beam((x, r + 0.12, 1.15), (x * 0.8, r + 0.02, -1.9), 0.14, 0.17, TIMBER, 0.03)
    for i in range(3):
        x = -0.55 + 1.1 * (i + 0.5) / 3
        c.beam((x, r + 0.22, 1.15), (x, r + 0.22, -0.95), 0.36, 0.09, DECK, 0.0)
    for x in (-1, 1):
        c.beam((x * 0.6, r + 0.52, 1.24), (x * 0.66, r + 0.52, -1.0), 0.11, 0.46, 'planks_red', 0.03)
        for z in (1.0, -0.8):
            c.beam((x * 0.66, r + 0.15, z), (x * 0.74, r + 0.92, z), 0.15, 0.15, TIMBER, 0.03, up=(0, 0, 1))


def hay(c, at=(0, 0, 0), w=0.95, h=0.52, d=0.58, yaw=0.0, seed=0):
    with c.at(at, yaw=yaw):
        c.block((w, h, d), 'thatch', 0.13, 0.03, (0, h / 2, 0))
        for x in (-0.22, 0.22):
            c.path_beam([(x, y, z) for y, z in ((0.02, -d / 2 - 0.01), (h * 0.5, -d / 2 - 0.02), (h - 0.05, -d / 2 + 0.04), (h + 0.02, -d / 4), (h + 0.02, d / 4), (h - 0.05, d / 2 - 0.04), (h * 0.5, d / 2 + 0.02), (0.02, d / 2 + 0.01))], 0.09, 0.03, 'planks_red', 0.0, up=(0, 1, 0.01))


def rack(c, w=2.7, h=2.3, seed=0, kind='fish'):
    rnd = random.Random(seed)
    for x in (-1, 1):
        for s in (-1, 1):
            c.log((x * w / 2, -0.2, s * 0.75), (x * w / 2, h + 0.3, -s * 0.12), 0.12, 0.1, 'bark', 7, lip=0.03, cap_m='wood_plain')
    tones = ('planks_blue', 'planks_red', 'planks_yellow', 'planks_white')
    for y, z in ((h + 0.05, 0.0), (h * 0.62, 0.36)):
        c.log((-w / 2 - 0.4, y, z), (w / 2 + 0.4, y, z), 0.095, 0.085, 'bark', 7, lip=0.02, cap_m='wood_plain')
        n = 5
        for i in range(n):
            x = -w / 2 + 0.3 + (w - 0.6) * i / (n - 1)
            if kind == 'fish':
                with c.at((x, y - 0.08, z), yaw=rnd.uniform(-0.5, 0.5), roll=rnd.uniform(-0.1, 0.1), scale=rnd.uniform(1.25, 1.6)):
                    outline = [(0.0, 0.0), (0.1, -0.08), (0.14, -0.24), (0.09, -0.4), (0.04, -0.46), (0.13, -0.62), (0.0, -0.56), (-0.13, -0.62), (-0.04, -0.46), (-0.09, -0.4), (-0.14, -0.24), (-0.1, -0.08)]
                    c.slab(outline, 0.1, tones[(i + int(z * 9)) % 4], 0.03, rotation(math.pi / 2))
            else:
                c.boulder(0.2, 'hedge' if i % 3 else 'planks_yellow', 1, (0.8, 1.6, 0.8), 0.2, (x, y - 0.34, z))


def beehive(c, seed=0):
    for x in (-0.3, 0.3):
        c.beam((x, -0.2, 0), (x * 0.92, 0.5, 0), 0.17, 0.44, TIMBER, 0.03, up=(0, 0, 1))
    c.beam((-0.56, 0.55, 0), (0.56, 0.55, 0), 0.74, 0.13, DECK, 0.03)
    profile = [(0.36, 0.61)]
    for i in range(5):
        r, y = 0.46 * math.cos(i * 0.27) + 0.02, 0.61 + i * 0.17
        profile += [(r, y + 0.03), (r, y + 0.13), (r * 0.9, y + 0.17)]
    c.lathe(profile + [(0.12, 1.5), (0.09, 1.6), (0.0, 1.62)], ROPE, 12)
    disc(c, (0, 0.76, 0.47), 0.1, TIMBER, 9, dark=0.6)


def cabbage(c, at=(0, 0, 0), r=0.17, seed=0):
    x, y, z = at
    r *= 1.5
    if seed % 3 == 1:
        n = 10
        rings = [[(x + math.cos(-TAU * j / n) * r * q * (1.08 if j % 2 else 0.94), y + r * h, z + math.sin(-TAU * j / n) * r * q * (1.08 if j % 2 else 0.94)) for j in range(n)] for q, h in ((0.5, 0.0), (1.12, 0.4), (1.16, 0.8), (0.75, 1.3), (0.2, 1.28))]
        c.rings(rings, 'terracotta', caps=(False, True), faces_per_side=[list(range(n))])
        c.beam((x, y + r * 1.2, z), (x + r * 0.2, y + r * 1.75, z), r * 0.3, r * 0.3, 'hedge', 0.0)
        return
    c.boulder(r, 'hedge', 1, (1, 0.85, 1), 0.2, (x, y + r * 0.6, z), seed=seed)


def trough(c, w=1.8):
    c.log((-w / 2, 0.34, 0), (w / 2, 0.34, 0), 0.34, 0.32, 'bark', 9, 1, 0.05, cap_m='wood_plain', lip=0.05)
    c.slab([(-w / 2 + 0.16, -0.2), (w / 2 - 0.16, -0.2), (w / 2 - 0.16, 0.2), (-w / 2 + 0.16, 0.2)], 0.05, 'planks_blue', 0.0, rotation(0, -math.pi / 2), (0, 0.65, 0))
    for x in (-1, 1):
        c.block((0.3, 0.3, 0.84), WARM, 0.07, 0.03, (x * (w / 2 - 0.35), 0.03, 0))


def ladder(c, a, b, w=0.56, m=PALE, step=0.42):
    a, b = np.asarray(a, float), np.asarray(b, float)
    f = unit(b - a)
    s = unit(np.cross(f, (0, 1, 0)))
    for q in (-1, 1):
        c.beam(a + s * q * w / 2, b + s * q * w / 2 * 0.86, 0.12, 0.14, m, 0.0, up=(0, 0, 1))
    size = np.linalg.norm(b - a)
    n = int(size / step)
    for i in range(1, n):
        p = a + f * size * i / n
        c.beam(p - s * w * 0.6, p + s * w * 0.6, 0.09, 0.1, TIMBER, 0.0)


BOOKS = ('planks_red', 'planks_blue', 'planks_yellow', 'planks_green', 'planks_white', 'planks_red', 'planks_blue')


def book(c, at, size, m, yaw=0.0, roll=0.0):
    w, h, d = size
    with c.at(at, yaw=yaw, roll=roll):
        for y in (0.006, h - 0.006):
            c.beam((0, y, -d / 2), (0, y, d / 2), w, 0.012, m, 0.0)
        c.beam((-w / 2 + 0.004, h / 2, -d / 2), (-w / 2 + 0.004, h / 2, d / 2), 0.012, h, m, 0.0)
        c.beam((0.0, h / 2, -d / 2 + 0.01), (0.0, h / 2, d / 2 - 0.01), w - 0.02, h - 0.02, 'cloth_white', 0.0, dark=0.15)


def book_row(c, w=1.0, seed=0):
    rnd = random.Random(seed)
    x, k = -w / 2, seed
    while x < w / 2 - 0.05:
        t, h, d = rnd.uniform(0.09, 0.17), rnd.uniform(0.24, 0.34), rnd.uniform(0.2, 0.25)
        tilt = rnd.choice((0, 0, 0, 0.18, -0.12))
        c.beam((x + t / 2, 0, -d / 2 + 0.11), (x + t / 2 + math.sin(tilt) * h, h, -d / 2 + 0.11), t, d, BOOKS[k % 5], 0.02, up=(0, 0, 1))
        x += t + 0.006 + abs(math.sin(tilt)) * 0.06
        k += rnd.choice((1, 2, 3))


def book_pile(c, n=6, seed=0):
    rnd = random.Random(seed)
    y = 0.0
    for i in range(4):
        h = rnd.uniform(0.09, 0.14)
        w, d = rnd.uniform(0.28, 0.36), rnd.uniform(0.38, 0.48)
        with c.at((rnd.uniform(-0.03, 0.03), y, rnd.uniform(-0.03, 0.03)), yaw=rnd.uniform(-0.5, 0.5)):
            c.beam((0, h / 2, -d / 2), (0, h / 2, d / 2), w, h, BOOKS[(i + seed) % 5], 0.02)
            c.beam((0.03, h / 2, -d / 2 - 0.004), (0.03, h / 2, d / 2 + 0.004), w - 0.05, h * 0.56, 'planks_white', 0.0)
        y += h


def open_book(c, at=(0, 0, 0), yaw=0.0, size=0.3):
    with c.at(at, yaw=yaw):
        for s in (-1, 1):
            g = [[(s * x * size, 0.02 + 0.05 * math.sin(x * 2.6), z * size * 0.7) for x in np.linspace(0, 1, 5)] for z in (-1, 1)]
            c.sheet(g, 'cloth_white', flip=s < 0)
        c.beam((-size * 1.03, 0.008, 0), (size * 1.03, 0.008, 0), size * 1.45, 0.016, 'planks_dark', 0.0)


def candle(c, at, h=0.16, r=0.032, dish=True):
    x, y, z = at
    r, h = r * 1.8, h * 1.25
    c.lathe([(r, 0), (r, h * 0.9), (0, h)], 'planks_white', 6, at)
    c.lathe([(0.004, h), (r * 0.7, h + 0.05), (0.0, h + 0.15)], 'bulb_warm', 5, at)


def torch_bowl(c, h=1.35, r=0.52, stone=True):
    if stone:
        c.block((0.95, 0.42, 0.95), WARM, 0.09, 0.03, (0, 0.13, 0), rotation(0.2), scale=2.0)
        c.block((0.72, 0.32, 0.72), ROCK, 0.08, 0.03, (0, 0.48, 0), rotation(-0.3), scale=2.0)
        carve(c, (0, 0.6, 0), [(0, 0.4), (0.12, 0.36), (h - 1.0, 0.34), (h - 0.9, 0.46), (h - 0.8, 0.46)], TIMBER)
    c.lathe([(0.12, h - 0.24), (r * 0.62, h - 0.2), (r * 0.92, h - 0.06), (r, h + 0.1), (r * 0.94, h + 0.1), (r * 0.84, h - 0.02), (0.0, h - 0.06)], IRON, 14)
    for i in range(4):
        a = TAU * i / 4 + 0.4
        p = np.array([math.cos(a), 0, math.sin(a)])
        c.tube([p * r * 0.55 + (0, h - 0.24, 0), p * r * 1.02 + (0, h - 0.18, 0), p * r * 1.18 + (0, h + 0.06, 0), p * r * 1.1 + (0, h + 0.26, 0)], 0.028, IRON, 5)
    for i in range(5):
        a = TAU * i / 5
        c.log((math.cos(a) * r * 0.72, h - 0.02, math.sin(a) * r * 0.72), (math.cos(a + 2.7) * r * 0.2, h + 0.3, math.sin(a + 2.7) * r * 0.2), 0.055, 0.045, 'bark', 5, lip=0.0, dark=0.5)


def lamp_post(c, h=3.1, arm=0.95, seed=0):
    post(c, (0, 0, 0), h, 0.34, 'knob', foot=0.3, collar=False)
    path = [(0, h - 0.8, 0), (0, h - 0.36, -arm * 0.34), (0, h - 0.18, -arm * 0.75), (0, h - 0.3, -arm * 1.08), (0, h - 0.14, -arm * 1.3), (0, h + 0.02, -arm * 1.14)]
    c.path_beam(path, 0.19, 0.2, TIMBER, 0.03, width_at=lambda t: (1 - 0.35 * t, 1 - 0.35 * t))
    c.tube([(0, h - 0.33, -arm), (0, h - 0.5, -arm)], 0.03, IRON, 4)


def protos(b):
    def make(name, build, solids=(), shadow=True, reach=None, **kw):
        c = Clay(name, len(b.protos) + 3)
        build(c)
        b.count['proto ' + name] = c.triangles()
        b.proto(name, c, solids=solids, shadow=shadow, reach=reach, **kw)
    box_ = lambda half, at=(0, 0, 0), surface='wood': {'shape': 'box', 'at': at, 'half': half, 'surface': surface}
    make('barril', barrel, reach=140)
    b.body('barril', 38, 'wood', [{'shape': 'cylinder', 'at': (0, 0.45, 0), 'radius': 0.33, 'height': 0.9}])
    make('caixote', lambda c: crate(c, seed=2), reach=140)
    b.body('caixote', 24, 'wood', [{'shape': 'box', 'at': (0, 0.3, 0), 'half': (0.4, 0.3, 0.3)}])
    make('saco', lambda c: (sack(c, (0, 0, 0), seed=2), sack(c, (0.52, 0, 0.12), 0.28, 0.56, seed=5, yaw=1.0), sack(c, (0.24, 0, 0.5), 0.26, 0.5, yaw=2.0, seed=8)), reach=110)
    make('lenha', lambda c: firewood(c, seed=4), [box_((1.25, 0.85, 0.35), (0, 0.85, 0))], reach=170)
    make('cerca', lambda c: fence(c, seed=6), reach=190)
    make('muro', lambda c: drywall(c, seed=8), reach=240)
    make('muro_baixo', lambda c: drywall(c, 2.4, 0.6, 14, 0.55), reach=200)
    make('banco', bench, [box_((0.95, 0.24, 0.2), (0, 0.24, 0))], reach=120)
    make('mesa', table, [box_((1.2, 0.4, 0.47), (0, 0.4, 0))], reach=130)
    make('toco', lambda c: stool(c), [{'shape': 'cylinder', 'at': (0, 0.22, 0), 'radius': 0.24, 'height': 0.46, 'surface': 'wood'}], reach=100)
    make('carroca', cart, [box_((0.75, 0.75, 1.1), (0, 0.75, 0.1))], reach=170)
    make('feno', lambda c: hay(c, seed=1), reach=130)
    b.body('feno', 14, 'soft', [{'shape': 'box', 'at': (0, 0.25, 0), 'half': (0.47, 0.25, 0.27)}])
    make('varal', lambda c: rack(c, seed=3), [box_((1.6, 1.1, 0.6), (0, 1.1, 0))], reach=130)
    make('ervas', lambda c: rack(c, 2.2, 1.9, 5, 'herbs'), [box_((1.2, 0.9, 0.5), (0, 0.9, 0))], reach=110)
    make('colmeia', beehive, [box_((0.45, 0.65, 0.35), (0, 0.65, 0))], reach=100)
    make('repolhos', lambda c: [cabbage(c, ((i % 5) * 0.52 - 1.04, 0, (i // 5) * 0.5 - 0.25), 0.15 + 0.03 * (i % 3), i) for i in range(10)], reach=70, shadow=False)
    make('cocho', trough, [box_((0.9, 0.3, 0.3), (0, 0.3, 0))], reach=100)
    make('fogareu', torch_bowl, [{'shape': 'cylinder', 'at': (0, 0.65, 0), 'radius': 0.5, 'height': 1.3, 'surface': 'stone'}], reach=220)
    make('poste', lamp_post, [{'shape': 'cylinder', 'at': (0, 1.5, 0), 'radius': 0.2, 'height': 3.0, 'surface': 'wood'}], reach=190)
    make('lanterna', lambda c: lantern(c, (0, 0, 0), 0.85, chain=0.12), reach=150, limit=2, shadow=False)
    make('livros', lambda c: book_row(c, 1.0, 3), reach=60, shadow=False)
    make('livros2', lambda c: book_row(c, 1.0, 11), reach=60, shadow=False)
    make('pilha', lambda c: book_pile(c, 6, 4), reach=60)
    make('balde', lambda c: bucket(c), reach=80)
    b.body('balde', 4, 'wood', [{'shape': 'cylinder', 'at': (0, 0.16, 0), 'radius': 0.19, 'height': 0.32}])
    b.mover('lanternas', ['lanterna'], 'swing', angle=0.09, period=3.4, axis='x')


def sample(b):
    protos(b)
    x, z = -9.0, 0.0
    for name in b.protos:
        b.place(name, (x, 1.3 if name == 'lanterna' else 0, z), 0.5)
        x += 3.4
        if x > 10:
            x, z = -9.0, z + 3.2
    return [('a', (0, 6.5, -13), (0, 0.6, 4), 26), ('b', (-2, 9, 27), (0, 0.6, 9), 28)]
