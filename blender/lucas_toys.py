from lucas_boards import *

SCALE = ('C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5')


def tile(c, r0, r1, a0, a1, h, m, y=FLOOR, bevel=0.05, n=3):
    a = np.radians(np.linspace(a0, a1, n + 1))
    rows = []
    e = math.degrees(bevel / ((r0 + r1) / 2))
    for lift, k in ((0.0, 0.0), (h * 0.7, 0.0), (h, 1.0)):
        b = np.radians(np.linspace(a0 + e * k, a1 - e * k, n + 1))
        out = np.vstack([ray(r0 + bevel * k, b), ray(r1 - bevel * k, b[::-1])])
        rows.append(np.stack([out[:, 0], np.full(len(out), y + lift), out[:, 1]], 1))
    c.loft(rows, m, caps=(False, True), facing=None)


def xylophone(hub, c):
    colors = (RED, PEACH, YELLOW, LEAF, GREEN, SKY, BLUE, INDIGO, GRAPE, RED, PEACH, YELLOW)
    a0, a1 = 122.5, 156.0
    n = len(colors)
    size = (a1 - a0) / n
    for r in (35.9, 40.4):
        sector(c, r - 0.42, r + 0.42, a0 - 1.0, a1 + 1.0, FLOOR + 0.03, INK, 3)
    for q, m in enumerate(colors):
        cut = q * 0.16
        x0, x1 = a0 + q * size + 0.32, a0 + (q + 1) * size - 0.32
        tile(c, 34.2 + cut, 42.2 - cut, x0, x1, 0.056, m)
        mid = math.radians((x0 + x1) / 2)
        for r in (35.9, 40.4):
            x, z = ray(r, mid)
            c.disc(0.24, (x, FLOOR + 0.062, z), GOLD, 10, (0, 1, 0))
        x, z = ray(38.2, mid)
        hub.point('key', on(x, z), -mid, kind='bar', index=q, note=SCALE[q], radius=1.15, half=[0.95, 4.0])
        if q % 3 == 1:
            hub.lamp(on(*ray(38.2, mid), 4.4), WARM, 620, 0.3, angle=130, aim=on(*ray(38.2, mid)))


def piano(hub, c):
    a0, a1 = 24.5, 58.0
    n = 14
    size = (a1 - a0) / n
    sector(c, 34.0, 42.6, a0 - 0.7, a1 + 0.7, FLOOR + 0.028, INK, 3)
    for q in range(n):
        x0, x1 = a0 + q * size + 0.1, a0 + (q + 1) * size - 0.1
        tile(c, 34.3, 42.3, x0, x1, 0.045, IVORY, n=2)
        mid = math.radians((x0 + x1) / 2)
        hub.point('key', on(*ray(36.6, mid)), -mid, kind='white', index=q, note=SCALE[q % 12] if q < 12 else ('A5', 'B5')[q - 12], radius=0.85, half=[0.78, 4.0])
    for q in range(n - 1):
        if q % 7 in (2, 6):
            continue
        mid = a0 + (q + 1) * size
        tile(c, 37.6, 42.3, mid - size * 0.3, mid + size * 0.3, 0.06, INK, n=1)
        hub.point('key', on(*ray(40.2, math.radians(mid))), -math.radians(mid), kind='black', index=q, note=SCALE[q % 12] + '#', radius=0.5, half=[0.48, 2.3])
    for t in (0.14, 0.5, 0.86):
        p = ray(38.2, math.radians(lerp(a0, a1, t)))
        hub.lamp(on(*p, 4.4), WARM, 620, 0.3, angle=130, aim=on(*p))


def mallets(hub):
    c = Clay(51)
    c.tube([(-3.2, 0.62, 0), (2.4, 0.62, 0)], 0.19, HONEY, 9)
    bead(c, (2.9, 0.62, 0), 0.86, RED, 14, 9)
    torus(c, (2.9, 0.62, 0), 0.86, 0.09, IVORY, 16, 5, (1, 0, 0))
    hub.proto('baqueta', c, reach=170)
    hub.body('baqueta', 24, 'wood', [{'shape': 'cylinder', 'at': (-0.4, 0.62, 0), 'radius': 0.2, 'height': 5.4, 'quat': [0, 0, 0.70711, 0.70711]}, {'shape': 'ball', 'at': (2.9, 0.62, 0), 'radius': 0.86}])
    hub.loose('baqueta', on(*ray(45.6, math.radians(128)), 0.25), 0.5)
    hub.loose('baqueta', on(*ray(46.4, math.radians(136)), 0.25), 1.2)


def stacks(hub):
    x, z = -17.0, 39.5
    pyramid(hub, 'lata_a', x, z, 4, 1.42, 1.585, math.atan2(-x, -z) + math.pi, 'lata_b')
    hub.lamp(on(x + 1.4, z + 3.4, 5.2), WARM, 1200, 0.3, angle=120, aim=on(x, z, 1.5))
    heap(hub, 'caixa', 17.6, 43.0, 3, 1.34, 1.205, 0.32)
    hub.lamp(on(16.0, 46.6, 5.2), WARM, 1200, 0.3, angle=120, aim=on(17.6, 43.0, 1.2))
    for x, z in ((21.4, 45.4), (13.9, 45.6), (-13.2, 42.6)):
        hub.loose('cone', on(x, z), x)
    for x, z, yaw in ((-72, 21.6, 0.4), (-70.4, 23.2, 0.9), (73.6, -21.4, 0.2), (72.0, -23.4, 0.8)):
        hub.loose('barril', on(x, z), yaw)


def capybara(c, at, yaw=0.0, size=1.0, fur=HONEY, scarf=RED):
    with c.at(*at, yaw, 0, 0, size):
        bead(c, (0, 1.05, 0.0), 0.72, fur, 12, 8, (0.92, 0.88, 1.32))
        with c.at(0, 1.62, -1.02):
            puff(c, (0.86, 0.8, 1.1), (0, -0.28, -0.1), fur, 0.28, n=2, foot=True)
            puff(c, (0.74, 0.5, 0.3), (0, -0.2, -0.62), PLUM, 0.14, n=2, foot=True, seg=1)
            for x in (-1, 1):
                bead(c, (x * 0.3, 0.54, 0.22), 0.15, PLUM, 7, 5)
                bead(c, (x * 0.42, 0.22, -0.32), 0.09, INK, 7, 5)
        torus(c, (0, 1.42, -0.62), 0.5, 0.15, scarf, 12, 6, (0, 0.5, 1))
        for x in (-1, 1):
            for z in (-0.6, 0.62):
                sausage(c, [(x * 0.42, 0.75, z), (x * 0.44, 0.28, z - 0.1)], 0.2, PLUM, 7)


def carousel(hub):
    s = Site(hub, 'carrossel', at=(27.5, -27.5), yaw=math.atan2(-1, 1) + math.pi, seed=52)
    c = s.c
    c.lathe([(6.5, 0.0), (6.5, 0.3), (6.3, 0.5), (0.01, 0.52)], RED, 32)
    torus(c, (0, 0.3, 0), 6.5, 0.24, IVORY, 32, 6, (0, 1, 0))
    for q in range(16):
        a = q * TAU / 16
        c.disc(0.2, (math.sin(a) * 6.76, 0.32, math.cos(a) * 6.76), GLOW, 8, (math.sin(a), 0, math.cos(a)))
    s.done()
    c = Clay(53)
    c.lathe([(5.9, 0.56), (5.9, 0.7), (0.01, 0.72)], CREAM, 28)
    c.lathe([(1.5, 0.7), (1.3, 1.2), (1.05, 2.4), (1.05, 4.6), (1.5, 5.4)], IVORY, 16)
    for y, r in ((1.2, 1.36), (4.6, 1.14)):
        torus(c, (0, y, 0), r, 0.18, GOLD, 16, 6, (0, 1, 0))
    n = 12
    for q in range(n):
        a = np.linspace(q, q + 1, 3) * TAU / n
        grid = np.stack([np.stack([np.sin(a) * r, np.full(3, y), np.cos(a) * r], 1) for r, y in ((0.05, 8.6), (1.3, 7.5), (3.6, 6.5), (6.5, 5.7))])
        c.sheet(grid, (RED, IVORY)[q % 2], (0, 1, 0))
        rim = np.stack([np.stack([np.sin(a) * 6.5, np.full(3, y), np.cos(a) * 6.5], 1) for y in (5.75, 5.0)])
        rim[1, 1] -= (0, 0.35, 0)
        c.sheet(rim, (IVORY, RED)[q % 2], lambda g: g[0, 1] * (1, 0, 1))
        under = np.stack([np.stack([np.sin(a) * r, np.full(3, y), np.cos(a) * r], 1) for r, y in ((1.2, 5.6), (6.45, 5.6))])
        c.sheet(under, YELLOW, (0, -1, 0))
        if q % 2 == 0:
            c.disc(0.24, (math.sin(a[1]) * 6.54, 5.5, math.cos(a[1]) * 6.54), GLOW, 9, (math.sin(a[1]), 0, math.cos(a[1])))
    bead(c, (0, 9.0, 0), 0.62, GOLD, 12, 8)
    scarves = (RED, BLUE, GREEN, RED, BLUE, GREEN)
    for q in range(6):
        a = q * TAU / 6
        x, z = math.sin(a) * 4.3, math.cos(a) * 4.3
        c.tube([(x, 0.7, z), (x, 5.6, z)], 0.11, GOLD, 7)
        capybara(c, (x, 1.0 + 0.55 * (q % 2), z), a + math.pi / 2, 1.0, HONEY, scarves[q])
    hub.proto('carrossel', c, reach=900)
    hub.mover('carrossel', ['carrossel'], 'spin', at=rounded(on(27.5, -27.5)), axis='y', speed=0.5)
    hub.collider('cylinder', on(27.5, -27.5, 3), radius=6.4, height=6, surface='wood')
    for q in range(5):
        a = q * TAU / 5 + 0.3
        hub.lamp(on(27.5 + math.sin(a) * 3.4, -27.5 + math.cos(a) * 3.4, 5.0), WARM, 700, 0.3)
        hub.lamp(on(27.5 + math.sin(a) * 8.0, -27.5 + math.cos(a) * 8.0, 5.2), WARM, 420, 0.3)


def seesaw(hub):
    x, z = -27.0, -27.0
    yaw = math.atan2(1, -1)
    s = Site(hub, 'gangorra', at=(x, z), yaw=yaw, seed=54)
    high, half, tilt = 1.36, 7.4, 0.17
    c = s.c
    for k in (-1, 1):
        c.loft([np.array([(k * 2.35 + e, y, zz) for zz, y in ((-1.25, 0), (1.25, 0), (0.45, high + 0.35), (-0.45, high + 0.35))]) for e in (-0.32, 0.32)], BLUE, caps=(True, True))
        c.disc(0.42, (k * 2.72, high - 0.05, 0), GOLD, 12, (k, 0, 0))
        s.solid((0.7, high + 0.3, 1.8), (k * 2.35, 0, 0), surface='wood')
    c.tube([(-2.4, high - 0.1, 0), (2.4, high - 0.1, 0)], 0.3, IRON, 10)
    s.done()
    c = Clay(55)
    for q in range(7):
        a, b = -half + q * half * 2 / 7, -half + (q + 1) * half * 2 / 7
        plank(c, (0, 0.1, a), (0, 0.1, b), 3.7, 0.26, (RED, IVORY)[q % 2], (0, 1, 0), 0.07, step=9)
    for x_ in (-1.95, 1.95):
        plank(c, (x_, 0.16, -half), (x_, 0.16, half), 0.3, 0.42, YELLOW, (0, 1, 0), step=9)
    for k in (-1, 1):
        with c.at(0, 0.26, k * (half - 1.3), 0 if k < 0 else math.pi):
            for q in (-1, 1):
                plank(c, (q * 0.9, 0, 0.5), (0, 0, -0.5), 0.3, 0.04, YELLOW, (0, 1, 0), 0.01, step=9)
    hub.proto('gangorra', c, reach=260)
    hub.mover('gangorra', ['gangorra'], 'swing', at=rounded(on(x, z, high)), yaw=round(yaw, 4), axis='x', angle=tilt, period=5.2, solid=[{'shape': 'box', 'at': (0, 0.1, 0), 'half': (1.95, 0.13, half), 'surface': 'wood'}])
    for k in (-1, 1):
        px, pz = x + math.sin(yaw) * k * 7.6, z + math.cos(yaw) * k * 7.6
        hub.lamp(on(px, pz, 4.4), WARM, 850, 0.3, angle=130, aim=on(px, pz))


def dominoes(hub):
    spots = [ray(71.0 + 1.6 * math.sin(q * 0.55), math.radians(14.5 + q * 1.42)) for q in range(17)]
    for q, (x, z) in enumerate(spots):
        (ax, az), (bx, bz) = spots[max(0, q - 1)], spots[min(len(spots) - 1, q + 1)]
        hub.loose('domino_' + 'abc'[q % 3], on(x, z), math.atan2(ax - bx, az - bz))
    for q in (2, 8, 14):
        x, z = ray(74.5, math.radians(14.5 + q * 1.42))
        hub.lamp(on(x, z, 5.0), WARM, 1000, 0.3, angle=130, aim=on(x * 0.96, z * 0.96))


def goal(hub):
    at = (21.5, -75.0)
    yaw = math.atan2(-at[0], -at[1])
    s = Site(hub, 'gol', at=at, yaw=yaw, seed=56)
    c = s.c
    r = 3.5
    for q in range(12):
        a0, a1 = q / 12 - 0.25, (q + 1) / 12 - 0.25
        torus(c, (0, r + 0.1, 0), r, 0.52, (RED, IVORY)[q % 2], 3, 9, sweep=(a0, a1))
    for x in (-1, 1):
        puff(c, (2.0, 1.3, 2.4), (x * 3.0, 0, 0), INDIGO, 0.35)
        plank(c, (x * 3.9, 0.6, 0), (x * 3.7, 3.4, 0), 0.8, 0.8, INDIGO, step=9)
        s.solid((1.0, 7, 1.2), (x * 3.75, 0, 0), surface='wood')
        s.lamp((x * 4.8, 4.2, 2.0), 520)
    star(c, (0, r * 2 + 1.7, 0), 1.35, YELLOW, 0.6)
    s.solid((6.6, 1.0, 1.0), (0, r * 2 + 0.2, 0), surface='wood')
    s.point('goal', (0, 0, 0), width=5.8, height=6.4)
    s.pool(0, 2.0, 1200, 6.0, 130)
    s.done()
    hub.point('ball', on(17.5, -61.0), 0, radius=1.35)
    hub.lamp(on(17.5, -61.0, 5), WARM, 1000, 0.3, angle=120, aim=on(17.5, -61))
    hub.point('ball', on(-19.0, 60.0), 0, radius=1.0)


def maze(hub):
    x, z = -27.0, 70.0
    s = Site(hub, 'labirinto', at=(x, z), yaw=math.atan2(-x, -z), seed=57)
    c = s.c
    rings = ((9.0, 1.7, ((0.0, 0.62),)), (5.0, 1.7, ((2.6, 0.95),)))
    for r, wide, holes in rings:
        open_ = [(math.degrees(a) - math.degrees(w) / 2, math.degrees(a) + math.degrees(w) / 2) for a, w in holes]
        a0, a1 = open_[0][1], open_[0][0] + 360
        n = max(6, int(round((a1 - a0) / 360 * r * TAU / 3.4)))
        cuts = np.linspace(a0, a1, n + 1)
        for q in range(n):
            t = np.radians(np.linspace(cuts[q] + 0.6, cuts[q + 1] - 0.6, 4))
            path = np.stack([np.sin(t) * r, np.full(4, 0.62), np.cos(t) * r], 1)
            c.rail(path, 1.25, 1.24, LEAF, unit(path * (1, 0, 1)), 0.32, bevel=True)
            mid = (cuts[q] + cuts[q + 1]) / 2
            m = math.radians(mid)
            px, pz = math.sin(m) * r, math.cos(m) * r
            long = math.radians(cuts[q + 1] - cuts[q]) * r
            s.solid((long, 1.2, 1.15), (px, 0, pz), m, 'grass')
            if q % 3 == 1:
                for k in (-0.25, 0.25):
                    bead(c, (math.sin(m + k / r * 3) * (r + 0.55), 0.75 + k, math.cos(m + k / r * 3) * (r + 0.55)), 0.2, (RED, YELLOW, SNOW)[q % 9 // 3], 7, 4)
        for e in (a0, a1):
            m = math.radians(e)
            bead(c, (math.sin(m) * r, 1.0, math.cos(m) * r), 1.05, LEAF, 10, 7)
            bead(c, (math.sin(m) * r, 2.15, math.cos(m) * r), 0.42, RED, 9, 6)
    c.lathe([(1.7, 0.0), (1.7, 0.4), (1.4, 0.6), (0.7, 0.8), (0.55, 1.5), (0.9, 1.75), (0.9, 1.95), (0.01, 1.97)], IVORY, 18)
    s.drum(1.6, 2.0)
    coin = Clay(58)
    with coin.at(0, -1.7, 0):
        braces(coin, (0, 0, 0), 3.4, 0.6, 0.55, GOLD, 0.12, GOLD)
    hub.proto('moeda', coin, reach=300)
    s.mover('moeda', ['moeda'], 'spin', (0, 4.2, 0), axis='y', speed=1.1)
    s.lamp((0, 4.4, 1.8), 900)
    s.pool(0, 9.6, 800)
    s.lamp((0, 3.4, -3.0), 520)
    s.lamp((-6.8, 3.4, 0), 520)
    s.lamp((6.8, 3.4, 0), 520)
    s.done()


def bell_arch(hub):
    angle = 206.5
    x, z = ray(88.4, math.radians(angle))
    yaw = heading(angle) + math.pi / 2
    s = Site(hub, 'arco', at=(x, z), yaw=yaw, seed=59)
    c = s.c
    half = 7.2
    for k in (-1, 1):
        puff(c, (2.4, 1.0, 2.6), (k * half, 0, 0), LILAC, 0.3)
        plank(c, (k * half, 0.6, 0), (k * (half - 0.5), 7.6, 0), 1.35, 1.35, SKY, r=0.35, step=2.5)
        torus(c, (k * (half - 0.25), 4.0, 0), 0.95, 0.17, IVORY, 12, 5, (0, 1, 0))
        s.solid((1.5, 8, 1.5), (k * half, 0, 0), surface='wood')
        s.lamp((k * half * 0.8, 4.6, 2.2), 520)
        s.lamp((k * half * 0.8, 4.6, -2.2), 520)
    t = np.linspace(0, math.pi, 13)
    path = np.stack([np.cos(t) * (half - 0.4), 7.4 + np.sin(t) * 3.6, np.zeros(13)], 1)
    c.rail(path, 1.35, 1.35, SKY, (0, 0, 1), 0.35)
    plank(c, (-half + 0.6, 7.6, 0), (half - 0.6, 7.6, 0), 0.6, 0.6, IVORY, step=9)
    slope = swoop(3.2, 1.7, 1.2, 0.3, 6)
    slope = Slope(slope.p + (0, 11.0))
    drop = sagging(-1.5, 1.5, 0.2, 0.1)
    tiles(c, slope, -1.5, 1.5, TILE, 3, drop, 0.24)
    ridge(c, slope, -1.5, 1.5, drop, IVORY, 0.24, 0.3)
    s.done()
    bell = Clay(60)
    bell.lathe([(0.001, -0.2), (0.42, -0.24), (0.7, -0.5), (0.86, -1.1), (1.0, -1.8), (1.4, -2.4), (1.5, -2.62), (1.34, -2.66), (1.1, -2.3)], GOLD, 20)
    torus(bell, (0, -2.1, 0), 1.2, 0.1, RED, 20, 5, (0, 1, 0))
    bell.tube([(0, 0.1, 0), (0, -0.3, 0)], 0.2, IRON, 8)
    bell.tube([(0, -1.6, 0), (0, -2.7, 0)], 0.09, IRON, 6)
    bead(bell, (0, -2.9, 0), 0.36, IRON, 10, 6)
    hub.proto('sino', bell, reach=300)
    s.mover('sino', ['sino'], 'swing', (0, 7.4, 0), axis='x', angle=0.26, period=2.6)
    s.point('chime', (0, 0, 0), radius=6.5, note='G4', kind='bell')


def car_wash(hub):
    angle = 326.0
    x, z = ray(88.4, math.radians(angle))
    s = Site(hub, 'lavagem', at=(x, z), yaw=heading(angle) + math.pi / 2, seed=61)
    c = s.c
    half = 6.6
    for zz in (-3.4, 3.4):
        for k in (-1, 1):
            puff(c, (1.3, 7.2, 1.3), (k * half, 0, zz), SKY, 0.35, foot=True, rows=2)
            s.solid((1.3, 7, 1.3), (k * half, 0, zz), surface='metal')
    puff(c, (half * 2 + 2.4, 1.5, 9.2), (0, 7.0, 0), IVORY, 0.5, n=3, foot=True)
    for q in range(8):
        k = (q - 3.5) * 1.62
        for f in (-1, 1):
            puff(c, (1.62, 1.1, 0.24), (k, 6.2, f * 4.5), (SKY, IVORY)[q % 2], 0.1, seg=1, n=1)
    for q, (bx, bz, r) in enumerate(((-3.6, 1.4, 1.5), (-1.4, -1.2, 1.1), (1.0, 0.8, 1.8), (3.4, -0.8, 1.2), (4.6, 1.6, 0.8))):
        bead(c, (bx, 8.5 + r * 0.35, bz), r, SNOW, 12, 8)
    s.done()
    brush = Clay(62)
    brush.tube([(0, 0.2, 0), (0, 6.6, 0)], 0.16, IRON, 7)
    for q in range(6):
        y = 0.9 + q * 0.95
        m = (RED, IVORY)[q % 2]
        with brush.at(0, y, 0, q * 0.35):
            a = np.arange(16) * TAU / 16
            r = np.where(np.arange(16) % 2, 0.78, 1.18)
            shape = np.stack([np.cos(a) * r, np.sin(a) * r], 1)
            brush.loft([np.stack([shape[:, 0] * k, np.full(16, h), shape[:, 1] * k], 1) for h, k in ((-0.44, 0.86), (-0.2, 1.0), (0.2, 1.0), (0.44, 0.86))], m, caps=(True, True))
    hub.proto('escova', brush, reach=260)
    for q, (k, zz, w) in enumerate(((-1, -1.4, 3.2), (1, -1.4, -3.2), (-1, 1.6, -3.2), (1, 1.6, 3.2))):
        s.mover(f'escova{q}', ['escova'], 'spin', (k * 4.5, 0, zz), axis='y', speed=w)
    s.lamp((0, 6.2, 0), 1500)
    s.pool(0, 4.8, 900)
    s.pool(0, -4.8, 900)
    s.point('foam', (0, 0, 0), radius=5.0, kind='wash')


def drum_pads(hub):
    spots = ((35.4, 69.0, 2.9, RED, 'C3'), (43.2, 63.6, 2.5, BLUE, 'E3'), (30.2, 77.0, 2.2, YELLOW, 'G3'))
    for q, (x, z, r, m, tone_) in enumerate(spots):
        s = Site(hub, 'tambor', at=(x, z), yaw=0, seed=63 + q)
        c = s.c
        h = 0.62
        c.lathe([(r + 1.5, 0.0), (r + 0.5, h * 0.72), (r + 0.1, h * 0.96)], m, 28)
        torus(c, (0, h * 0.94, 0), r + 0.04, 0.12, GOLD, 28, 5, (0, 1, 0))
        c.lathe([(r, h), (r * 0.6, h + 0.06), (0.01, h + 0.08)], IVORY, 28)
        for k in range(10):
            a = k * TAU / 10
            plank(c, (math.sin(a) * (r + 1.36), 0.08, math.cos(a) * (r + 1.36)), (math.sin(a + 0.22) * (r + 0.3), h * 0.86, math.cos(a + 0.22) * (r + 0.3)), 0.24, 0.1, IVORY, (math.sin(a), 1, math.cos(a)), 0.03, step=9)
        ring_ = [(math.sin(a) * k, y, math.cos(a) * k) for k, y in ((r + 1.5, 0.0), (r, h + 0.03)) for a in np.linspace(0, TAU, 14, endpoint=False)]
        s.hull(ring_, 'wood')
        s.point('bounce', (0, h, 0), radius=r, power=8.5, note=tone_, kind='drum')
        s.pool(0, 0, 900, 5.0, 120)
        s.done()


def vinyl(hub):
    x, z = -61.5, -36.0
    s = Site(hub, 'vitrola', at=(x, z), yaw=math.atan2(-x, -z), seed=66)
    c = s.c
    s.flat.lathe([(8.2, 0.012), (0.01, 0.014)], CORN, 40)
    puff(c, (1.9, 1.7, 1.9), (7.6, 0, -5.8), RED, 0.35)
    c.tube([(7.6, 1.6, -5.8), (7.6, 2.3, -5.8)], 0.42, STEEL, 10)
    sausage(c, [(8.3, 2.3, -7.3), (7.6, 2.3, -5.8), (5.9, 2.1, -1.6), (4.6, 1.2, 0.6)], [0.42, 0.3, 0.24, 0.24], STEEL, 9)
    puff(c, (0.9, 0.62, 1.5), (4.5, 0.62, 0.9), INK, 0.16, yaw=0.5, pitch=0.24, foot=True)
    s.solid((2.0, 2.4, 2.0), (7.6, 0, -5.8), surface='wood')
    s.solid((0.9, 2.6, 1.4), (4.5, 0, 0.9), surface='metal')
    s.lamp((0, 5.6, 0), 1600)
    s.done()
    c = Clay(67)
    c.lathe([(7.4, 0.0), (7.4, 0.035), (7.3, 0.05), (2.5, 0.05)], INK, 44)
    for r in (3.2, 4.1, 5.0, 5.9, 6.7):
        c.lathe([(r + 0.07, 0.054), (r - 0.07, 0.054)], INDIGO, 44)
    c.lathe([(2.5, 0.052), (0.35, 0.054)], RED, 32)
    c.lathe([(0.35, 0.05), (0.3, 0.09), (0.01, 0.1)], GOLD, 12)
    for q in range(2):
        with c.at(yaw=q * math.pi):
            t = np.radians(np.linspace(-32, 32, 6))
            c.sheet(np.stack([np.stack([np.sin(t) * r, np.full(6, 0.058), np.cos(t) * r], 1) for r in (1.5, 2.0)]), IVORY, (0, 1, 0))
            t = np.radians(np.linspace(-9, 9, 4))
            c.sheet(np.stack([np.stack([np.sin(t) * r, np.full(4, 0.056), np.cos(t) * r], 1) for r in (2.7, 7.1)]), PLUM, (0, 1, 0))
    hub.proto('disco', c, shadow=False, reach=260)
    hub.mover('disco', ['disco'], 'spin', at=rounded(on(x, z, 0.006)), axis='y', speed=-0.9)
    hub.point('spin', on(x, z), 0, radius=7.2, speed=-0.9)


def pond(hub):
    x, z = 46.0, -45.0
    yaw = math.atan2(-x, -z)
    s = Site(hub, 'lago', at=(x, z), yaw=yaw, seed=68)
    c = s.c
    r = 5.0
    n = 14
    for q in range(n):
        a = q * TAU / n
        k = c.rng.uniform(0.9, 1.25)
        bead(c, (math.sin(a) * (r + 0.2), 0.28, math.cos(a) * (r + 0.2)), 0.98 * k, (LILAC, PALE)[q % 2], 10, 6, (1.15, 0.62, 0.95))
    c.lathe([(r + 0.3, 0.42), (r * 0.62, 0.42), (0.01, 0.42)], BLUE, 28)
    for q in range(4):
        a = q * 1.7 + 0.5
        t = np.linspace(a, a + 0.8, 7)
        c.sheet(np.stack([np.stack([np.sin(t) * k, np.full(7, 0.46), np.cos(t) * k], 1) for k in (3.7, 3.95)]), SNOW, (0, 1, 0))
    c.lathe([(1.3, 0.3), (1.0, 1.4), (0.5, 1.7), (0.5, 2.2), (1.9, 2.7), (2.0, 3.0), (1.8, 3.0), (0.01, 2.85)], IVORY, 20)
    bead(c, (0, 3.35, 0), 0.62, GOLD, 12, 8)
    s.drum(r + 0.9, 1.0)
    s.drum(1.6, 3.4)
    s.point('fountain', (0, 3.9, 0), size=1, radius=4.2)
    s.point('sound', (0, 1.5, 0), kind='river', radius=14)
    for k in (-1, 1):
        at = k * (r + 5.4)
        long, wide, high = 6.2, 4.6, 1.75
        near, far = at - k * long / 2, at + k * long / 2
        for q in range(5):
            u0, u1 = lerp(far, near, q / 5), lerp(far, near, (q + 1) / 5)
            y0, y1 = high * q / 5, high * (q + 1) / 5
            c.face([(u0, y0 + 0.02, -wide / 2), (u1, y1 + 0.02, -wide / 2), (u1, y1 + 0.02, wide / 2), (u0, y0 + 0.02, wide / 2)], (YELLOW, INK)[q % 2], (0, 1, 0))
        for f in (-1, 1):
            c.face([(far, 0, f * wide / 2), (near, 0, f * wide / 2), (near, high, f * wide / 2)], RED, (0, 0, f))
            plank(c, (far, 0.08, f * (wide / 2 + 0.1)), (near, high + 0.08, f * (wide / 2 + 0.1)), 0.34, 0.34, IVORY, (0, 1, 0), step=9)
        c.face([(near, 0, -wide / 2), (near, 0, wide / 2), (near, high, wide / 2), (near, high, -wide / 2)], RED, (-k, 0, 0))
        s.hull([(far, 0, -wide / 2), (far, 0, wide / 2), (near, 0, -wide / 2), (near, 0, wide / 2), (near, high, -wide / 2), (near, high, wide / 2)], 'wood')
        s.pool(far + k * 1.4, 0, 800, 4.6, 124)
    for a in (0.6, 2.4, 4.0, 5.6):
        s.lamp((math.sin(a) * 3.4, 2.2, math.cos(a) * 3.4), 420, color='#bfe4ff')
    s.done()


def spring(hub):
    x, z = -46.0, -44.0
    s = Site(hub, 'fonte', at=(x, z), yaw=math.atan2(-x, -z), seed=69)
    c = s.c
    r = 5.0
    n = 13
    for q in range(n):
        a = q * TAU / n + 0.2
        if q in (0, 12):
            k = 0.62
        else:
            k = c.rng.uniform(0.95, 1.5)
        bead(c, (math.sin(a) * (r + 0.3), 0.2, math.cos(a) * (r + 0.3)), 1.05 * k, (LILAC, PLUM, LILAC, PALE)[q % 4], 10, 6, (1.15, 0.85, 1.0))
    c.lathe([(r + 0.4, 0.36), (r * 0.6, 0.36), (0.01, 0.36)], POOL, 28)
    for q in range(5):
        a = q * 1.31
        torus(c, (math.sin(a) * 2.8, 0.38, math.cos(a) * 2.8), 0.5 + 0.12 * (q % 3), 0.05, SNOW, 14, 4, (0, 1, 0), flat=0.4)
    pot(c, (6.6, 0, 1.8), 0.7, 0.9, HONEY, PLUM, 12, False)
    c.disc(0.6, (6.6, 0.74, 1.8), SKY, 12, (0, 1, 0))
    bead(c, (1.4, 0.55, 2.6), 0.42, YELLOW, 10, 6, (1, 0.8, 1.25))
    bead(c, (1.4, 0.98, 2.9), 0.26, YELLOW, 9, 6)
    bead(c, (1.4, 0.95, 3.18), 0.1, PEACH, 7, 4, (1, 0.6, 1.4))
    s.drum(r + 1.0, 0.9)
    s.point('smoke', (0, 0.6, 0), size=0.9)
    s.point('smoke', (-2.0, 0.6, -1.4), size=0.6)
    s.point('sound', (0, 1.2, 0), kind='river', radius=10)
    for a in (0.0, 2.1, 4.2):
        s.lamp((math.sin(a) * 3.0, 2.0, math.cos(a) * 3.0), 520)
    for px, pz, yaw, pose in ((-1.3, 1.0, 0.7, 'rest'), (1.7, -1.3, 2.4, 'rest'), (-7.0, 2.7, 2.2, 'stand')):
        s.point('animal', (px, 0, pz), yaw, kind='capybara', pose=pose, radius=0.4 if pose == 'rest' else 1.6, crown=pose == 'rest')
    s.done()


def balloon(hub):
    c = Clay(72)
    t = np.linspace(0, math.pi, 13)[1:]
    n = 16
    pr = np.stack([np.sin(t) * 6.2 * (1 - 0.22 * np.clip(-np.cos(t[::-1]), 0, 1)), 14.0 + np.cos(t) * 7.0], 1)
    pr[:, 0] = np.interp(pr[:, 1], [7.0, 9.0, 12.0, 15.5, 19.0, 20.9], [1.1, 2.9, 5.4, 6.3, 4.2, 0.2])
    for q in range(8):
        c.lathe(pr, (RED, IVORY, YELLOW, IVORY)[q % 4], 3, q * TAU / 8, TAU / 8)
    bead(c, (0, 21.1, 0), 0.5, GOLD, 10, 6)
    c.lathe([(1.5, 0.2), (1.7, 0.9), (1.75, 2.4), (1.95, 2.6), (1.8, 2.75), (1.5, 2.6)], HONEY, 14)
    torus(c, (0, 1.3, 0), 1.78, 0.14, PLUM, 14, 5, (0, 1, 0))
    for q in range(4):
        a = q * TAU / 4 + TAU / 8
        c.tube([(math.sin(a) * 1.7, 2.6, math.cos(a) * 1.7), (math.sin(a) * 1.15, 7.2, math.cos(a) * 1.15)], 0.07, ROPE, 5)
    bead(c, (0, 5.2, 0), 0.5, GLOW, 10, 6, (1, 1.4, 1))
    hub.proto('balao', c, reach=1200)
    hub.mover('balao', ['balao'], 'drift', at=[-62, FLOOR + 34, -96], radius=16, height=4, speed=1.1)
    hub.mover('balao2', ['balao'], 'drift', at=[84, FLOOR + 46, -128], radius=22, height=5, speed=1.3, phase=2.2)


def flying(hub):
    spots = [(-14, 11.5, 8), (16, 13, 4), (-32, 14, -14), (34, 15.5, -10), (0, 18.5, -34), (-56, 16, 18), (58, 17, 26), (-20, 16, 66), (24, 15, 74), (6, 20, 30)]
    for q, (x, y, z) in enumerate(spots):
        hub.mover(f'lanterna{q}', ['lanterna'], 'drift', at=[x, FLOOR + y, z], radius=2.6 + q % 3, height=1.6, speed=0.5 + 0.07 * (q % 4), phase=q * 1.7)
    for q, (x, y, z, r) in enumerate(((0, 21, 0, 27), (-60, 24, 44, 24), (56, 25, -52, 26), (-88, 20, 18, 12))):
        hub.mover(f'aviao{q}', ['aviao'], 'drift', at=[x, FLOOR + y, z], radius=r, height=2.4, speed=6.5 + q, face=True, phase=q * 2.1)


def toys(hub):
    flat_ = Clay(50)
    xylophone(hub, flat_)
    piano(hub, flat_)
    hub.clay(flat_, 'teclas', shadow=False, floor=True)
    for make in (mallets, stacks, carousel, seesaw, dominoes, goal, maze, bell_arch, car_wash, drum_pads, vinyl, pond, spring, balloon, flying):
        make(hub)
