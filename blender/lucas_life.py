from lucas_corners import *
from lucas_monument import *

MASTS = [(math.cos(math.radians(a)) * 40.7, math.sin(math.radians(a)) * 40.7) for a in (65.3, 114.7, 155.3, 204.7, 245.3, 294.7, 334.7, 25.3)]
FAR = [(17.0, 72.0), (-17.0, 72.0), (-17.0, -72.0), (17.0, -72.0)]
TREES = [(16.2, 47.0), (-16.2, 47.0), (24.5, 27.0), (-24.5, 27.0), (31.0, 60.0), (-31.0, 60.0), (60.0, 31.0), (-60.0, 31.0), (58.0, -33.0), (-58.0, -33.0), (30.0, -56.0), (-30.0, -56.0), (24.0, -24.0), (-24.0, -24.0), (72.0, 26.0), (-72.0, 26.0), (72.0, -26.0), (-72.0, -26.0)]


BENCHES = [(16.2, 47.0), (-16.2, 47.0), (31.0, 60.0), (-31.0, 60.0), (60.0, 31.0), (-60.0, 31.0), (58.0, -33.0), (-58.0, -33.0), (30.0, -56.0), (-30.0, -56.0), (24.0, -24.0), (-24.0, -24.0)]
SEATED = {0: (-0.55, 0.5), 3: (0.4,), 7: (-0.5, 0.45), 10: (0.1,)}
INK = '#141416'


def on(x, z, lift=0.0):
    return (x, FLOOR + lift, z)


def mast(hub, name='mastro', high=17.5):
    c = Clay(51)
    for q in range(4):
        masonry(c, -1.05, 1.05, 0, 1.2, STONE, (0.8, 0.6), 0.14, side_fold(q, lambda v: 0.95 + 0.12 * (1 - np.asarray(v, float) / 1.2)), back=False, gap=0.0)
    c.box((2.1, 0.2, 2.1), (0, 1.15, 0), BLACK, c=0.06)
    c.tube([(0, 1.3, 0), (0, high * 0.5, 0), (0, high, 0)], [0.4, 0.33, 0.2], WOOD, 9, caps=(False, True))
    for y, r in ((1.9, 0.42), (5.2, 0.38), (8.6, 0.34), (high - 1.0, 0.24)):
        c.lathe([(r - 0.03, y - 0.13), (r + 0.05, y - 0.11), (r + 0.05, y + 0.11), (r - 0.03, y + 0.13)], IRON, 9)
    for y in (1.35, 2.25):
        wound(c, 0, 0, y, y + 0.36, 0.45, turns=3, thick=0.07)
    top = high - 3.3
    carved(c, (-2.6, top, 0.4), (2.6, top, 0.4), 0.26, 0.3, WOOD, cc=0.05)
    c.box((0.5, 0.5, 0.75), (0, top - 0.25, 0.12), IRON, c=0.05)
    for sx in (-1, 1):
        c.tube([(sx * 2.4, top + 0.1, 0.35), (0, high - 0.8, 0.12)], 0.035, 'rope', 4, caps=(False, False))
        c.tube([(sx * 1.0, 1.35, -0.1), (sx * 0.12, high * 0.62, 0)], 0.035, 'rope', 4, caps=(False, False))
        bent(c, (sx * 0.2, top - 1.6, 0.25), (sx * 1.5, top - 0.1, 0.4), 0.18, 0.18, (sx * 0.1, 0.15, 0), WOOD, n=4)
    for q in range(9):
        y = 2.2 + q * 0.9
        k = 1 - (y - 1.35) / (high * 0.62 - 1.35)
        c.tube([(-0.12 - 0.88 * k, y, -0.1 * k), (0.12 + 0.88 * k, y, -0.1 * k)], 0.028, 'rope', 3, caps=(False, False))
    with c.at(0, high + 0.55, 0):
        paper_lantern(c, 0, 0.42, 0.55)
        c.lathe([(0.6, 0.5), (0.3, 0.75), (0.02, 1.0)], IRON, 9)
        for q in range(4):
            with c.at(yaw=q * math.pi / 2 + 0.78):
                c.tube([(0, -0.62, 0.2), (0, -0.4, 0.46), (0, 0.5, 0.5)], 0.03, IRON, 4, caps=(False, False))
    led(c, [(0, 2.8, 0.42), (0, 8.4, 0.36)], 0.045, 0.04)
    hub.proto(name, c, solids=[{'shape': 'box', 'at': (0, 2.5, 0), 'half': (1.05, 2.5, 1.05), 'surface': 'stone'}])


def line_between(hub, name, a, b, proto, length, swing=0.035, period=4.6, phase=0.0):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    span = float(np.hypot(d[0], d[2]))
    hub.mover(name, [proto], 'swing', at=rounded((a + b) / 2), yaw=round(math.atan2(-d[2], d[0]), 4), scale=round(span / length, 3), angle=swing, period=round(period, 2), phase=round(phase, 2))


def masts(hub):
    mast(hub)
    string(hub, 'varal_c', 34, 3.1, 11, 0.4, warm=(3, 8))
    string(hub, 'varal_d', 31, 2.6, 9, 0.36, warm=(5,))
    top = 14.2
    size = [0.76, 0.76, 1, 1, 1, 1, 1, 1, 0.76, 0.76, 1, 1]
    spots = MASTS + FAR
    for q, ((x, z), k) in enumerate(zip(spots, size)):
        yaw = (0 if z > 0 else math.pi) if abs(x) < abs(z) else (math.pi / 2 if x > 0 else -math.pi / 2)
        m = turn(yaw)
        to = lambda *p: tuple(float(v) for v in np.array(on(x, z)) + m @ (np.array(p) * k))
        hub.place('mastro', on(x, z), yaw, k)
        hub.point('flag', to(0, top - 0.12, 0.64), yaw, width=round(2.5 * k, 2), height=round(6.6 * k, 2), color=INK, style='banner', emblem='dot')
        for side in (-1, 1):
            hub.lamp(to(side * 2.0, 0.25, 2.6), WHITE, 2600 * k, 0.15, angle=44, aim=to(side * 0.3, 11.0, 0.7))
        hub.lamp(to(0, 4.6, 2.4), WHITE, 900 * k, 0.4, angle=120, aim=to(0, 0, 2.8))
    pairs = [(0, 1), (2, 3), (4, 5), (6, 7)]
    line = lambda name, a, b, proto, length, q, period: line_between(hub, name, (spots[a][0], FLOOR + 15.6 * size[a], spots[a][1]), (spots[b][0], FLOOR + 15.6 * size[b], spots[b][1]), proto, length, phase=q, period=period)
    for q, (a, b) in enumerate(pairs):
        line(f'varal{q}', a, b, 'varal_c', 34, q, 4.6)
    for q, (a, b) in enumerate(((0, 8), (1, 9), (4, 10), (5, 11))):
        line(f'varal_l{q}', a, b, 'varal_d', 31, q + 0.5, 4.9)


def pool(hub, x, z, power=1700.0, high=4.3, spread=124.0, color=WHITE):
    hub.lamp(on(x, z, high), color, power, 0.3, angle=spread, aim=on(x, z))


def garden(hub):
    rng = random.Random(5)
    for q, (x, z) in enumerate(TREES):
        hub.place('canteiro', on(x, z), q * 0.7)
        hub.plant('ipe_white', x, z, scale=rng.uniform(1.12, 1.4), y=FLOOR + 0.55)
        for k in range(4):
            a = k * TAU / 4 + q
            hub.plant(rng.choice(('fern', 'bush_flower', 'fern')), x + math.cos(a) * 1.0, z + math.sin(a) * 1.0, scale=rng.uniform(0.6, 0.85), y=FLOOR + 0.6)
        for k in range(3):
            a = k * TAU / 3 + q * 0.5
            hub.lamp((x + math.cos(a) * 1.3, FLOOR + 0.9, z + math.sin(a) * 1.3), WHITE, 420, 0.15, angle=95, aim=(x, FLOOR + 6, z))
        hub.lamp((x, FLOOR + 3.9, z), WHITE, 1250, 0.9)
    for q, (x, z) in enumerate(BENCHES):
        r = math.hypot(x, z)
        bx, bz = x * (1 - 2.75 / r), z * (1 - 2.75 / r)
        yaw = math.atan2(-bx, -bz)
        hub.place('banco', on(bx, bz), yaw)
        for shift in SEATED.get(q, ()):
            hub.spot(on(bx + math.cos(yaw) * shift, bz - math.sin(yaw) * shift), yaw + math.pi, 'sit', 0.485)
    for x, z in [(sx * 8.3, z) for sx in (-1, 1) for z in (47.0, 82.0, 100.0, -56.0, -82.0, -100.0)]:
        hub.place('poste', on(x, z), -math.pi / 2 if x > 0 else math.pi / 2)
        pool(hub, x * 0.845, z)
    for r, a in [(80.4, a) for a in (22, 34, 56, 68, 112, 124, 146, 158, 202, 214, 236, 248, 292, 304, 326, 338)]:
        t = math.radians(a)
        x, z = math.cos(t) * r, math.sin(t) * r
        hub.place('poste', on(x, z), math.atan2(math.cos(t), math.sin(t)))
        pool(hub, x * 1.016, z * 1.016)
    for x, z in ((8.6, -44), (-8.6, -44), (-44, 14.4), (-52, -14.8), (-84.0, 12.0), (-84.0, -12.0)):
        hub.place('poste', on(x, z), -math.pi / 2 if x > 0 else math.pi / 2)
        pool(hub, x + (-1.3 if x > 0 else 1.3), z)


def fountain(hub, x=46.0, z=-45.0):
    s = Site(hub, 'fonte', 0, 0, 111, at=(x, z), yaw=heading(math.degrees(math.atan2(z, x))))
    c = s.c
    n, r = 20, 4.4
    for q in range(n):
        t = np.linspace(q, q + 1, 3) * TAU / n + np.array([0.004, 0, -0.004])
        out = (math.cos(t[1]), 0, math.sin(t[1]))
        path = lambda k, y: np.stack([np.cos(t) * k, np.full(3, y), np.sin(t) * k], 1)
        c.rail(path(r, 0.22), 0.46, 0.5, STONE, out, 0.06)
        c.rail(path(r + 0.05, 0.5), 0.13, 0.86, BLACK, out, 0.04)
    a = np.linspace(0, TAU, 33)
    c.sheet(np.stack([np.stack([np.cos(a) * k, np.full(33, 0.36), np.sin(a) * k], 1) for k in (0.0, 2.2, r - 0.2)]), 'glass_dark', (0, 1, 0))
    c.lathe([(1.0, 0.0), (0.9, 0.4), (0.42, 0.62), (0.34, 1.3), (0.5, 1.55), (1.9, 1.86), (2.05, 2.02), (1.94, 2.04), (0.4, 1.84)], STONE, 20)
    c.lathe([(0.34, 1.8), (0.26, 2.7), (0.36, 2.86), (1.05, 3.06), (1.14, 3.18), (1.06, 3.2), (0.2, 3.04)], STONE, 16)
    c.lathe([(0.2, 3.0), (0.14, 3.5), (0.24, 3.62), (0.2, 3.86), (0.001, 3.98)], BLACK, 12)
    for k, y in ((1.96, 1.99), (1.08, 3.15)):
        c.sheet(np.stack([np.stack([np.cos(a) * j, np.full(33, y), np.sin(a) * j], 1) for j in (0.2, k)]), 'glass_dark', (0, 1, 0))
    ring = np.stack([np.cos(a) * 1.75, np.full(33, 1.78), np.sin(a) * 1.75], 1)
    led(c, ring, 0.05, 0.05, (0, -1, 0))
    lip = np.stack([np.cos(a) * (r + 0.52), np.full(33, 0.4), np.sin(a) * (r + 0.52)], 1)
    led(c, lip, 0.05, 0.05, unit(lip * (1, 0, 1)))
    s.point('fountain', (0, 3.95, 0), size=1.0, radius=r)
    s.point('sound', (0, 1.5, 0), kind='river', radius=14)
    s.drum(r + 0.45, 0.6)
    s.drum(1.0, 3.9)
    for q in range(4):
        b = q * TAU / 4 + 0.4
        s.lamp((math.cos(b) * 3.0, 0.45, math.sin(b) * 3.0), 420, (0, 2.6, 0), 80)
    return s


def flower_cart(hub, x=36.5, z=-51.0):
    s = Site(hub, 'flores', 0, 0, 113, at=(x, z), yaw=heading(math.degrees(math.atan2(z, x))) + 0.35)
    c = s.c
    c.box((3.4, 0.16, 1.5), (0, 0.72, 0), PALE, c=0.03, along='x', step=1.5)
    for y, z_, h in ((0.88, -0.45, 0.42), (0.88, 0.62, 0.2)):
        c.box((3.4, h, 0.1), (0, y, z_), WOOD, c=0.02, along='x', step=1.6)
    for sx in (-1, 1):
        for sz in (-1, 1):
            c.beam((sx * 1.6, 0.8, sz * 0.66), (sx * 1.6, 3.0, sz * 0.66), 0.13, 0.13, WOOD, c=0.02, step=1.5)
        with c.at(sx * 1.85, 0.62, -0.1, yaw=math.pi / 2):
            wheel(c, 0.62)
        c.beam((sx * 0.75, 0.62, 0.7), (sx * 0.68, 0.5, 2.0), 0.09, 0.09, WOOD, c=0.02)
    c.beam((-1.5, 0.0, 0.66), (-1.5, 0.75, 0.66), 0.13, 0.13, WOOD, c=0.02)
    c.beam((1.5, 0.0, 0.66), (1.5, 0.75, 0.66), 0.13, 0.13, WOOD, c=0.02)
    stripes(c, 3.9, 3.35, -0.85, 1.7, 0.45)
    with c.at(0, 0, -0.85, yaw=math.pi):
        stripes(c, 3.9, 3.35, -0.2, 0.9, 0.3)
    spots_ = [(-1.3 + q * 0.52, 0.88 if q % 2 else 1.02, 0.15 - (q % 2) * 0.32) for q in range(6)] + [(-2.6, 0, 1.0), (-2.15, 0, 1.55), (2.5, 0, 0.9), (2.9, 0, 1.6), (2.2, 0, 1.75), (-3.0, 0, 0.3)]
    rng = random.Random(4)
    for q, (px, py, pz) in enumerate(spots_):
        r = 0.17 if q < 6 else 0.24
        with c.at(px, py, pz):
            c.lathe([(r * 0.75, 0), (r, r * 1.7), (r * 1.06, r * 1.72), (r * 0.9, r * 1.6), (0.001, r * 1.5)], 'metal_brushed' if q % 3 else 'matte_black', 9)
        wx, wy, wz = s.to(px, py + r * 1.5, pz)
        for k in range(3):
            hub.plant('flower_white' if k else 'bush_flower', wx + rng.uniform(-0.07, 0.07), wz + rng.uniform(-0.07, 0.07), scale=(1.5 if k else 0.42) * (1.2 if q >= 6 else 0.9), y=wy)
    s.lamp((0, 2.7, 0.4), 200, color=WARM)
    s.lamp((0, 0.3, 3.0), 380, (0, 1.6, 0), 90)
    with c.at(0, 2.86, 0.3):
        paper_lantern(c, -0.35, 0.2, 0.28, 'window_warm')
    s.text('Flowers||Flores', (0, 1.0, 0.68), size=0.24, width=2, glow=0.4)
    s.solid((3.9, 1.6, 1.6))
    return s


def wheel(c, r):
    a = np.linspace(0, TAU, 19)
    c.rail(np.stack([np.cos(a) * r, np.sin(a) * r, np.zeros(19)], 1), 0.09, 0.1, WOOD, (0, 0, 1), 0.015, caps=(False, False))
    c.tube([(0, 0, -0.12), (0, 0, 0.14)], 0.11, IRON, 9)
    for q in range(6):
        with c.at(roll=q * math.pi / 6):
            c.beam((-r, 0, 0), (r, 0, 0), 0.06, 0.05, WOOD, c=0.01, step=9, caps=(False, False))


def book_stall(hub, x=-37.0, z=-51.0):
    s = Site(hub, 'livros', 0, 0, 117, at=(x, z), yaw=heading(math.degrees(math.atan2(z, x))) - 0.3)
    c = s.c
    for sx in (-1, 1):
        for sz, h in ((-0.75, 3.1), (0.75, 2.7)):
            c.beam((sx * 1.95, 0, sz), (sx * 1.95, h, sz), 0.16, 0.16, WOOD, c=0.03, step=1.5)
    c.slab((3.9, 2.5, 0.08), (0, 0.2, -0.78), WOOD)
    for y in (0.32, 0.95, 1.55, 2.12):
        c.box((3.8, 0.06, 0.36), (0, y, -0.56), PALE, c=0.012, along='x', step=1.9)
        x0 = -1.8
        while x0 < 1.4:
            n = c.rng.randrange(5, 10)
            x0 += books(c, (x0, y + 0.06, -0.5), n) + c.rng.uniform(0.02, 0.22)
    c.box((3.7, 0.08, 1.0), (0, 0.78, 0.35), PALE, c=0.02, along='x', step=1.6)
    for q in range(9):
        books(c, (-1.55 + q * 0.39, 0.86, 0.18 + (q % 2) * 0.32), c.rng.randrange(2, 6), c.rng.uniform(-0.5, 0.5), True)
    for sx in (-1.7, 1.7):
        c.beam((sx, 0, 0.75), (sx, 0.8, 0.75), 0.1, 0.1, WOOD, c=0.02)
    stripes(c, 4.3, 3.15, -0.95, 1.95, 0.45, ('cloth_black', 'cloth_black'))
    with c.at(1.1, 2.7, 0.3):
        paper_lantern(c, -0.35, 0.2, 0.28, 'window_warm')
    s.lamp((0, 2.5, 0.2), 220, color=WARM)
    s.lamp((0, 0.3, 3.2), 380, (0, 1.6, 0), 90)
    s.text('Books||Livros', (0, 2.58, 0.86), size=0.26, width=2, glow=0.6)
    s.solid((4.1, 2.6, 1.8))
    return s


def hot_spring(hub, x=-46.0, z=-44.0):
    s = Site(hub, 'termas', 0, 0, 119, at=(x, z), yaw=heading(math.degrees(math.atan2(z, x))))
    c = s.c
    rng = random.Random(12)
    a = np.linspace(0, TAU, 33)
    edge = 3.3 + 0.35 * np.sin(a * 3 + 0.6) + 0.2 * np.sin(a * 5)
    c.sheet(np.stack([np.stack([np.cos(a) * edge * k, np.full(33, 0.42), np.sin(a) * edge * k], 1) for k in (0.0, 0.5, 1.0)]), 'glass_dark', (0, 1, 0))
    for q in range(22):
        b = (q + rng.uniform(-0.2, 0.2)) * TAU / 22
        r = float(np.interp(b % TAU, a, edge)) + 0.15
        size = rng.uniform(0.55, 1.0)
        boulder(c, (math.cos(b) * r, -0.12, math.sin(b) * r), size, rng.uniform(0.75, 1.15), rng.random() * 6)
    c.beam((-2.2, 0.0, -3.4), (-2.2, 2.3, -3.4), 0.24, 0.24, WOOD, c=0.04)
    c.tube([(-2.2, 1.75, -3.6), (-1.9, 1.62, -2.6), (-1.75, 1.5, -2.0)], 0.1, WOOD, 7)
    c.tube([(-1.75, 1.46, -2.02), (-1.7, 0.95, -1.85), (-1.7, 0.42, -1.8)], [0.05, 0.045, 0.06], 'ice', 6, caps=(False, False))
    s.point('smoke', (0.4, 0.5, 0.2), size=0.8)
    s.drum(3.75, 0.9)
    c.box((1.7, 1.0, 1.7), (1.5, 0.0, -2.7), STONE, c=0.2)
    c.box((1.36, 0.24, 1.36), (1.5, 0.98, -2.7), BLACK, c=0.08)
    place = lambda name, x_, y_, z_, face, k: hub.prop(name, s.to(x_, y_, z_), s.yaw + face + math.pi, k)
    place('capybara_statue', 1.5, 1.2, -2.7, -0.35, 1.55)
    place('capybara_lie', -0.75, 0.2, 0.35, 0.5, 1.12)
    place('capybara_lie', 1.0, 0.16, 0.75, -0.7, 0.98)
    place('capybara_stand', -4.7, 0.0, 1.9, 1.25, 1.05)
    s.lamp((1.5, 0.6, 0.2), 700, (1.5, 2.2, -2.7), 70)
    s.lamp((0.2, 3.6, 0.8), 760, color=WARM)
    for q in range(3):
        b = q * TAU / 3 + 0.3
        s.lamp((math.cos(b) * 3.9, 0.35, math.sin(b) * 3.9), 330, (0, 1.2, 0), 80, WARM if q == 1 else WHITE)
    for q in range(7):
        b = q * TAU / 7 + 0.35
        wx, _, wz = s.to(math.cos(b) * 4.35, 0, math.sin(b) * 4.35)
        hub.plant(('fern', 'bush_a', 'reed')[q % 3], wx, wz, scale=0.9 if q % 3 else 1.3, y=FLOOR - 0.02)
    return s


def boulder(c, at, r, tall, spin):
    t = np.linspace(0, math.pi * 0.62, 6)
    n = 9
    k = np.array([[c.rng.uniform(0.82, 1.14) for _ in range(n)] for _ in t])
    k[0] = k[0].mean()
    a = np.linspace(0, TAU, n, endpoint=False) + spin
    rings = np.stack([np.stack([at[0] + np.sin(p) * r * k[q] * np.cos(a) + 1e-4 * np.cos(a), at[1] + (np.cos(p) * k[q] * 0.9 + 0.32) * r * tall * 0.85, at[2] + np.sin(p) * r * k[q] * np.sin(a) + 1e-4 * np.sin(a)], 1) for q, p in enumerate(t)])
    c.loft(rings, ROUGH, caps=(False, False))


def play(hub):
    rng = random.Random(9)
    stacks = [(20.5, -34.0), (62.0, 20.5), (-62.5, 21.5), (-34.0, 33.0)]
    for x, z in stacks:
        yaw = rng.uniform(0, 3)
        for k in range(3):
            a = yaw + k * 2.1
            hub.loose('caixote' if k else 'barrica', on(x + math.cos(a) * 0.75, z + math.sin(a) * 0.75), a)
        hub.loose('caixote', on(x + math.cos(yaw + 2.1) * 0.3, z + math.sin(yaw + 2.1) * 0.3, 0.83), yaw + 0.4, 0.86)
    for q in range(6):
        hub.loose('cone', on(-24.0 + q * 1.5, 71.5 + (q % 2) * 0.5), 0)
    for x, z in ((26.0, 38.0), (-27.0, 41.0), (6.5, -33.0)):
        hub.loose('bola', on(x, z, 0.56), 0)
    for x, z, yaw in ((-36.0, 37.6, 0.5), (-37.0, 36.9, 0.62), (35.4, 53.0, 2.2), (-31.0, -47.0, 1.0)):
        hub.place('bicicleta', on(x, z), yaw)
    for q in range(9):
        a = q * 2.4
        r = 22 + (q % 4) * 13
        hub.mover(f'lanterna{q}', ['lanterna_voo'], 'drift', at=rounded((math.cos(a) * r, FLOOR + 24 + (q * 7) % 17, math.sin(a) * r)), radius=round(7 + (q % 3) * 4.0, 1), height=round(1.6 + (q % 2), 1), speed=round(0.5 + 0.12 * (q % 4), 2), phase=round(q * 0.83, 2), scale=round(0.95 + 0.12 * (q % 3), 2))


def people(hub):
    ring = lambda r, a0, a1, n: [(math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r) for a in np.linspace(a0, a1, n)]
    hub.walk(ring(30.9, 0, 345, 24), 4, True, 'stroll')
    hub.walk(ring(36.5, 32, 60, 5) + ring(52, 62, 30, 6), 2, True, 'stroll')
    hub.walk(ring(43.0, 118, 124, 2) + [(-30.0, 38.0), (-33.0, 32.5)] + ring(43.0, 143, 152, 2) + ring(74, 152, 116, 8), 3, True, 'stroll')
    hub.walk(ring(36.0, 212, 240, 5) + ring(56, 238, 214, 5), 2, True, 'walk')
    hub.walk(ring(36.0, 300, 330, 5) + ring(58, 328, 302, 5), 2, True, 'stroll')
    hub.walk([(36.5, 6.4), (82.0, 6.6), (82.0, 14.5), (40.0, 14.5)], 2, True, 'stroll')
    hub.walk([(-34.5, 6.4), (-80.0, 6.6), (-80.0, 14.5), (-36.0, 14.5)], 1, True, 'brisk')
    spot = lambda x, z, yaw, pose, seat=None: hub.spot(on(x, z), yaw, pose, seat)
    spot(-4.6, 29.6, 0.15, 'photo')
    spot(-3.3, 25.6, math.pi + 0.1, 'wave')
    spot(-2.2, 25.8, math.pi - 0.2, 'cheer')
    spot(18.4, 33.0, -1.9, 'talk')
    spot(17.2, 33.5, 1.3, 'listen')
    spot(17.6, 32.2, 2.6, 'idle')
    spot(50.2, 4.9, math.pi, 'idle')
    spot(51.3, 5.0, math.pi - 0.3, 'talk')
    spot(58.4, 2.0 - 7.2, 0.1, 'phone')
    spot(38.2, 41.3, math.pi - 0.75 + math.pi, 'listen')
    spot(-41.0, -39.5, 0.8, 'photo')
    spot(-34.2, -47.9, 0.6, 'talk')
    spot(-35.4, -48.6, -0.9 + math.pi, 'listen')
    spot(33.6, -47.2, -0.7, 'call')


def sparks(hub):
    for x, z, lift in ((-54.0, -52.4, 1.3), (-52.8, 58.2, 1.3), (51.4, 56.6, 1.3), (57.6, -54.4, 1.3), (-53.0, -69.0, 1.4), (105.0, 14.9, 1.3), (-88.0, -14.4, 1.3), (14.4, -103.2, 1.4)):
        hub.point('spark', on(x, z, lift))


def life(hub):
    things(hub)
    masts(hub)
    garden(hub)
    fountain(hub)
    flower_cart(hub)
    book_stall(hub)
    hot_spring(hub)
    play(hub)
    people(hub)
    sparks(hub)
