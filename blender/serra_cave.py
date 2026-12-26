from serra_grow import *

CAVE = (-363.8, -20.5)
DEEP = 7.4


def chest(c, at, yaw=0.0, k=1.0):
    with c.at(at, yaw=yaw, scale=k):
        w, d, h = 1.25, 0.78, 0.56
        for s in (-1, 1):
            boards_side = [(-w / 2, 0.02), (w / 2, 0.02)]
            c.beam((-w / 2, h * 0.27, s * d / 2), (w / 2, h * 0.27, s * d / 2), 0.07, h * 0.5, 'planks_brown', 0.012, up=(0, 1, 0))
            c.beam((-w / 2, h * 0.76, s * d / 2), (w / 2, h * 0.76, s * d / 2), 0.07, h * 0.48, 'planks_brown', 0.012, up=(0, 1, 0), dark=0.12)
            c.beam((s * w / 2, h * 0.5, -d / 2), (s * w / 2, h * 0.5, d / 2), 0.07, h, 'planks_brown', 0.012, up=(0, 1, 0), dark=0.08)
        c.beam((-w / 2, 0.05, 0), (w / 2, 0.05, 0), d, 0.06, TIMBER, 0.0)
        for x in (-0.42, 0.42):
            c.beam((x, 0.0, d / 2 + 0.045), (x, h + 0.02, d / 2 + 0.045), 0.1, 0.03, IRON, 0.008, up=(0, 0, 1))
            c.beam((x, 0.0, -d / 2 - 0.045), (x, h + 0.02, -d / 2 - 0.045), 0.1, 0.03, IRON, 0.008, up=(0, 0, 1))
        for s in (-1, 1):
            hoop(c, (s * (w / 2 + 0.06), h * 0.62, 0), 0.12, 0.03, 0.03, 'metal_gold', 9, rotation(math.pi / 2))
        with c.at((0, h, -d / 2), pitch=-1.15):
            n = 7
            outer = [(math.cos(math.pi * i / n) * d / 2 + d / 2, math.sin(math.pi * i / n) * d * 0.42) for i in range(n + 1)]
            grid = [[(x, y, z) for x in (-w / 2 - 0.02, w / 2 + 0.02)] for z, y in outer]
            c.sheet(grid, 'planks_brown', flip=True)
            c.sheet([[(x, y * 0.86 + 0.01, (z - d / 2) * 0.9 + d / 2) for x in (-w / 2, w / 2)] for z, y in outer], 'planks_dark')
            for s in (-1, 1):
                ring = [(s * (w / 2 + 0.02), y, z) for z, y in outer]
                c.raw(ring, [tuple(range(n + 1)) if s < 0 else tuple(range(n, -1, -1))], 'planks_brown')
            for x in (-0.42, 0.42):
                c.path_beam([(x, y * 1.05 + 0.012, (z - d / 2) * 1.05 + d / 2) for z, y in outer], 0.1, 0.03, IRON, 0.006, up=(1, 0, 0))
        rows = [[(x, h * 0.72 + 0.2 * (1 - (2 * x / w) ** 2) * (1 - (2 * z / d) ** 2) + 0.03 * math.sin(x * 23 + z * 31), z) for x in np.linspace(-w / 2 + 0.05, w / 2 - 0.05, 8)] for z in np.linspace(-d / 2 + 0.05, d / 2 - 0.05, 6)]
        c.sheet(rows, 'metal_gold')
        for i in range(15):
            a, r = c.rng.uniform(0, TAU), math.sqrt(c.rng.random())
            x, z = math.cos(a) * r * 0.5, math.sin(a) * r * 0.27
            with c.at((x, h * 0.74 + 0.2 * (1 - (2 * x / w) ** 2) * (1 - (2 * z / d) ** 2) + 0.025, z), yaw=a, pitch=c.rng.uniform(-0.7, 0.7), roll=c.rng.uniform(-0.6, 0.6)):
                c.lathe([(0.06, -0.008), (0.06, 0.008)], 'metal_gold', 7)
        for i in range(8):
            a = c.rng.uniform(-1.2, 1.2)
            r = c.rng.uniform(0.6, 1.25)
            with c.at((math.sin(a) * r, 0.012, math.cos(a) * r), yaw=a * 5, roll=c.rng.uniform(-0.12, 0.12)):
                c.lathe([(0.06, -0.008), (0.06, 0.008)], 'metal_gold', 7)
        for x, z, m in ((0.24, 0.12, 'bulb_red'), (-0.2, 0.2, 'bulb_blue'), (0.02, -0.12, 'bulb_green')):
            c.lathe([(0.0, h * 0.72 + 0.16), (0.075, h * 0.72 + 0.24), (0.05, h * 0.72 + 0.3), (0.0, h * 0.72 + 0.3)], m, 6, (x, 0, z))


def crystals(c, at, count, size, seed=0, m='ice'):
    rnd = random.Random(seed)
    for i in range(count):
        a = TAU * i / count + rnd.uniform(-0.4, 0.4)
        k = size * rnd.uniform(0.45, 1.0) * (1.25 if i == 0 else 1)
        out = 0.0 if i == 0 else 0.16 * size + rnd.uniform(0, 0.1)
        with c.at((at[0] + math.cos(a) * out, at[1], at[2] + math.sin(a) * out), yaw=a, pitch=0 if i == 0 else rnd.uniform(0.2, 0.75), roll=rnd.uniform(-0.3, 0.3)):
            c.lathe([(0.1 * k, -0.1), (0.15 * k, 0.55 * k), (0.12 * k, 0.8 * k), (0.0, 1.08 * k)], m, 6)


def tunnel(c):
    rows, dark = [], []
    for i in range(13):
        q = i / 12
        z = 0.7 - (DEEP + 0.7) * min(1.0, q * 1.12)
        close = max(0.0, (q - 0.86) / 0.14)
        w = 2.25 * (1 - 0.28 * q * q) * (1 - close * 0.985)
        h = 3.35 * (1 - 0.24 * q) * (1 - close * 0.93)
        row, shade = [], []
        for j in range(15):
            a = math.pi * j / 14
            ca, sa = math.cos(a), math.sin(a)
            k = 1 + 0.13 * fractal(q * 9 + j * 0.45, j * 0.6 + q * 4, 1.6, 3, 2)
            row.append((math.copysign(abs(ca) ** 0.75, ca) * w * k, -0.25 + (abs(sa) ** 0.62) * (h + 0.25) * k, z - (0.4 * close)))
            shade.append(0.12 + 0.5 * q)
        rows.append(row)
        dark.append(shade)
    c.sheet(rows, ROCK, dark=np.array(dark), scale=2.2)


def cave(b):
    cx, cz = CAVE
    yaw = math.pi / 2
    base = FLOOR
    at = (cx, base, cz)
    c = Clay('caverna', 250)
    with c.at(at, yaw=yaw):
        tunnel(c)
        rings = ((0.35, 1.0, 1.55, 2), (-2.6, 1.1, 1.7, 1), (-5.4, 1.2, 1.8, 1))
        k = 0
        for z, grow, r, sub in rings:
            spots = ((-3.15, 0.5), (-3.05, 2.35), (-1.75, 4.05), (0.15, 4.75), (1.95, 4.0), (3.1, 2.2), (3.2, 0.4))
            for i, (x, y) in enumerate(spots):
                k += 1
                size = r * (0.84 + 0.3 * ((k * 0.618) % 1))
                push = 1 + (size - 1.3) * 0.22
                c.boulder(size, MOSS if (k * 7) % 3 else ROCK, sub, (1.06, 0.9, 1.12), 0.27, (x * push * grow, y * grow * (0.98 + 0.05 * math.sin(k)), z + 0.35 * math.sin(k * 2.1)), seed=80 + k, scale=2.0)
        for x, z, r in ((-4.6, 1.6, 0.95), (4.5, 1.9, 0.8), (-5.4, -1.4, 1.2), (5.5, -1.8, 1.3), (3.5, 3.0, 0.45), (-3.3, 2.9, 0.5)):
            k += 1
            c.boulder(r, MOSS if k % 2 else ROCK, 2, (1.1, 0.8, 1), 0.26, (x, r * 0.3, z), seed=80 + k, scale=2.0)
        for s in (-1, 1):
            post(c, (s * 2.02, 0, 0.95), 2.85, 0.32, 'flat' if False else 'knob')
            brace(c, (s * 1.95, 1.9, 0.95), (s * 1.0, 2.86, 0.95), 0.16, 0.4, TIMBER, 5, up=(-s * 0.7, 0.7, 0))
        c.path_beam([(q * 2.7, 2.98 + 0.2 * abs(q) ** 2.2, 0.95) for q in np.linspace(-1, 1, 9)], 0.34, 0.36, TIMBER, 0.05, up=(0, 0, 1), wobble=0.0) if False else c.beam((-2.65, 2.98, 0.95), (2.65, 2.98, 0.95), 0.34, 0.36, TIMBER, 0.05, segments=4, wobble=0.03)
        for s in (-1, 1):
            horn(c, (s * 2.6, 2.98, 0.95), (s, 0.3, 0), (0, 1, 0), size=0.7, w=0.28, h=0.3, n=9)
        for i in range(9):
            x = -2.2 + 0.55 * i + 0.12 * math.sin(i * 3)
            long = 0.35 + 0.7 * abs(math.sin(i * 1.7))
            p = [(x + 0.05 * math.sin(q * 5 + i), 2.86 - long * q, 1.16 + 0.04 * math.cos(q * 4 + i)) for q in (0, 0.35, 0.7, 1.0)]
            c.tube(p, 0.024, 'hedge', 4)
            for q in (0.3, 0.55, 0.8, 1.0):
                orb(c, (x + 0.05 * math.sin(q * 5 + i), 2.86 - long * q, 1.17), 0.06, 'hedge', 5)
        chest(c, (0.1, 0.42, -DEEP + 1.65), 0.12, 1.12)
        crystals(c, (-1.45, 0.2, -4.6), 6, 1.0, 3)
        crystals(c, (1.5, 0.3, -5.6), 7, 1.15, 5)
        crystals(c, (1.62, 0.05, -2.6), 4, 0.6, 9)
        for i, (x, z) in enumerate(((-0.95, -5.7), (0.95, -5.4), (-1.25, -3.2))):
            for j in range(3):
                candle(c, (x + 0.14 * j - 0.1, 0.35 if z < -5 else 0.12, z + 0.09 * math.sin(j * 2.3)), 0.1 + 0.05 * ((i + j) % 3), 0.034)
        c.beam((1.95, 0.75, 1.3), (1.95, 1.15, 1.3), 0.02, 0.02, IRON, 0.0)
        for i in range(5):
            c.beam((-0.9 + 0.45 * i, 0.02 + 0.05 * (i % 2), -0.4 - 1.2 * i / 2), (0.7 + 0.1 * i, 0.03, -0.5 - 1.2 * i / 2), 0.3, 0.09, 'planks_weathered', 0.015, dark=0.3)
    b.clay(c)
    b.place('lanterna', (cx + 1.02, base + 2.78, cz + 0.15), yaw, 1.25)
    b.lamp((cx + 0.6, base + 2.2, cz), '#ffbf73', 26, 0.12)
    b.lamp((cx - 4.4, base + 1.5, cz), '#ffb765', 60, 0.2, real=True, reach=9)
    b.lamp((cx - 5.4, base + 0.9, cz - 1.3), '#8fd0ff', 22, 0.1)
    for s in (-1, 1):
        b.wall(at, yaw, s * 3.75, 1.9, -3.1, (1.5, 2.2, 3.9), surface='stone')
    b.wall(at, yaw, 0, 1.8, -DEEP + 0.35, (3.0, 2.2, 0.9), surface='stone')
    b.wall(at, yaw, 0, 4.6, -3.1, (3.6, 1.1, 3.9), surface='stone')
    b.wall(at, yaw, 0.1, 0.72, -DEEP + 1.65, (0.75, 0.6, 0.55), surface='wood')
    b.point('spark', (cx - 3.6, base + 1.1, cz + 0.2))
    top = [(-0.8, 5.9, -1.2, 'bush_a', 0.9), (0.9, 6.0, -0.4, 'fern', 1.2), (2.3, 5.2, -1.4, 'fern', 1.1), (-2.4, 5.2, -0.6, 'grass_tuft', 1.2), (0.2, 6.1, -2.8, 'fir_small', 0.85), (-1.8, 5.7, -3.6, 'bush_b', 1.0), (1.8, 5.8, -4.2, 'araucaria_b' if False else 'fern', 1.3)]
    for x, y, z, kind, scale in top:
        dx, _, dz = turned(yaw, x, 0, z)
        b.plant(kind, cx + dx, cz + dz, scale=scale, y=base + y - 0.55)
    for x, z, kind, scale in ((-4.3, 2.8, 'bush_a', 1.2), (4.4, 3.0, 'bush_b', 1.1), (-3.1, 2.2, 'fern', 1.3), (3.0, 2.3, 'fern', 1.25), (-3.8, 1.6, 'flower_white', 1.1), (5.6, 1.4, 'fern', 1.4), (-6.2, 0.8, 'fir_small', 1.0), (6.4, 0.2, 'fir_small', 1.15), (-5.4, 2.6, 'reed', 1.0)):
        dx, _, dz = turned(yaw, x, 0, z)
        b.plant(kind, cx + dx, cz + dz, scale=scale)
    b.clearing(cx, cz, 6)
    b.data.setdefault('mown', []).append([round(cx - 3.4, 2), cz, 2.3, 4.3, 1.5708])
    b.clearing(cx + 7, cz, 5)


def sample(b):
    protos(b)
    trail_protos(b)
    cave(b)
    x, z = CAVE
    return [('a', (x + 13, 26.6, z + 4), (x, 26.3, z), 28), ('b', (x + 2.4, 26.0, z + 0.3), (x - 5, 24.9, z), 22)]
