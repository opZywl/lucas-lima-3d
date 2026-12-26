from costa_boats import *
from costa_light import flight, landing, light

TOP = 1.5
HEMP = 'knit'
QUAY = (204.6, 355.4)
TURN = -0.558
WIDE, DEEP, FRONT = 23.0, 13.0, 8.0
HEAD = facing(-0.10, 0.995)
OUT = np.array((-0.10, 0, 0.995))
SIDE = np.array((0.995, 0, 0.10))


def on_quay(x, z, y=TOP):
    c, s = math.cos(TURN), math.sin(TURN)
    return (QUAY[0] + x * c + z * s, y, QUAY[1] - x * s + z * c)


def ramp(b, p, a, c, width, m='cobble', side='stone_wall', deep=2.5):
    a, c = np.array(a, float), np.array(c, float)
    d = c - a
    flat = math.hypot(d[0], d[2])
    yaw = math.atan2(d[0], d[2])
    q = np.array([math.cos(yaw), 0, -math.sin(yaw)]) * width / 2
    rows = [[a + d * t - q, a + d * t + q] for t in np.linspace(0, 1, 5)]
    p.sheet(m, rows, flip=True)
    for s in (-1, 1):
        edge = [a + d * t + q * s for t in np.linspace(0, 1, 5)]
        p.sheet(side, [edge, [e - (0, deep, 0) for e in edge]], flip=s < 0)
        curb = [e + q * s * 0.06 + (0, 0.02, 0) for e in edge]
        p.timber('stone_blocks', curb, 0.5, 0.34, soft=0.3)
    b.collider('box', tuple((a + c) / 2 - (0, 0.25, 0)), half=(width / 2, 0.25, math.hypot(flat, d[1]) / 2 + 0.2), yaw=yaw, pitch=-math.atan2(d[1], flat), surface='stone')


def quay(b):
    p = Pile(401)
    back = FRONT - DEEP
    with p.at((QUAY[0], 0, QUAY[1]), TURN):
        n = 9
        x = -WIDE / 2
        while x < WIDE / 2 - 0.3:
            w = min(p.rng.uniform(1.5, 3.1), WIDE / 2 - x)
            y = -6.0
            while y < TOP - 0.35:
                h = min(p.rng.uniform(0.7, 1.35), TOP - 0.3 - y)
                if TOP - 0.3 - (y + h) < 0.4:
                    h = TOP - 0.3 - y
                if y + h > -2.6:
                    p.block('stone_wall', (w * 0.985, h * 0.985, 1.4), (x + w / 2, y, FRONT - 0.7 + p.rng.uniform(-0.10, 0.10)), p.rng.uniform(-0.015, 0.015), soft=0.07, lids='')
                y += h
            x += w
        for side in (-1, 1):
            p.sheet('stone_wall', [[(side * WIDE / 2, y, z) for z in np.linspace(back, FRONT, 5)] for y in (-6, TOP - 0.28)], flip=side > 0)
        p.sheet('cobble', [[(x, TOP, z) for x in np.linspace(-WIDE / 2, WIDE / 2, 9)] for z in np.linspace(back, FRONT - 0.9, 5)], flip=True)
        x = -WIDE / 2
        while x < WIDE / 2 - 0.2:
            w = min(p.rng.uniform(1.0, 1.9), WIDE / 2 - x)
            p.block('stone_blocks', (w * 0.98, 0.34, 1.05), (x + w / 2, TOP - 0.32, FRONT - 0.45 + p.rng.uniform(-0.04, 0.05)), p.rng.uniform(-0.01, 0.01), soft=0.05, lids='t')
            x += w
        for x in (-9.5, -4.5, 7.5):
            bollard(p, (x, TOP, FRONT - 0.55))
        for x in (-7.0, 9.2):
            chain = [(x + dx, y, FRONT + 0.06) for dx, y in ((-0.9, 0.9), (-0.5, 0.55), (0, 0.42), (0.5, 0.55), (0.9, 0.9))]
            p.tube('metal_black', chain, 0.05, 4)
            p.tube(DARK, [(x + 0.42 * math.cos(a), 0.1 + 0.42 * math.sin(a), FRONT + 0.18) for a in np.linspace(0, math.tau, 10)], 0.15, 5)
    a = on_quay(-WIDE / 2 + 0.1, 0.4)
    start = np.array((187.4, 0, 339.6))
    start[1] = b.ground(start[0], start[2]) + 0.02
    ramp(b, p, start, a, 6.4)
    b.collider('box', (*on_quay(0, FRONT - DEEP / 2, TOP - 2.5),), half=(WIDE / 2, 2.5, DEEP / 2), yaw=TURN, surface='stone')
    b.add(p.objects('cais', 40), slice=4)
    return p.triangles


def bollard(p, at):
    with p.at(at):
        p.lathe('metal_black', [(0.24, -0.02), (0.2, 0.08), (0.16, 0.34), (0.26, 0.42), (0.24, 0.52), (0.0, 0.56)], 10)


def coil(p, at, r=0.46, turns=4, thick=0.055):
    with p.at(at, p.rng.uniform(0, 6)):
        path = []
        for k in range(turns * 11):
            a = k * math.tau / 11
            layer = k // 11
            q = r - 0.035 * (layer % 2) + 0.012 * math.sin(a * 2.3 + layer)
            path.append((q * math.cos(a), thick + layer * thick * 1.75 + (k % 11) / 11 * thick * 1.75, q * math.sin(a)))
        path += [(r * 1.25, thick * 3, 0.25), (r * 1.7, thick, 0.62), (r * 2.6, thick, 0.8)]
        p.tube(HEMP, path, thick, 5)


def planks(p, a, c, width, board=0.36, seed=0):
    a, c = np.array(a, float), np.array(c, float)
    d = c - a
    n = int(round(np.linalg.norm(d) / board))
    yaw = math.atan2(d[0], d[2])
    for i in range(n):
        m = a + d * (i + 0.5) / n
        w = width + p.rng.uniform(-0.05, 0.2)
        p.block('planks_weathered', (w, 0.1, board * p.rng.uniform(0.9, 0.96)), (m[0] + p.rng.uniform(-0.05, 0.05), m[1] - 0.1 + p.rng.uniform(-0.012, 0.0), m[2]), yaw + p.rng.uniform(-0.008, 0.008), lids='tb')


def pillar(p, at, top, r=0.24, rope=True, floor=-14.0):
    x, z = at
    y = max(floor, -14)
    p.tube('bark', [(x, y, z), (x, -0.5, z), (x, top, z)], [r * 1.12, r * 1.05, r * 0.92], 8, False)
    with p.at((x, top, z)):
        p.lathe('metal_black', [(r * 1.0, -0.16), (r * 1.02, 0.0), (r * 0.7, 0.10), (0.0, 0.13)], 8)
    if rope:
        turns = [(x + r * 1.16 * math.cos(a), 0.62 + 0.095 * a / math.tau, z + r * 1.16 * math.sin(a)) for a in np.linspace(0, math.tau * 3.4, 25)]
        p.tube(HEMP, turns, 0.05, 4)


def jetty(b):
    p = Pile(403)
    g = b.ground
    start = np.array(on_quay(1.2, FRONT - 0.2))
    length, width = 33.0, 4.8
    end = start + OUT * length
    end[1] = TOP
    planks(p, start, end, width)
    count = 6
    for q in (-1, 1):
        rail_a, rail_c = start + SIDE * q * (width / 2 - 0.3) - (0, 0.27, 0), end + SIDE * q * (width / 2 - 0.3) - (0, 0.27, 0)
        p.beam(DARK, rail_a, rail_c, 0.3, 0.34)
        for i in range(count):
            u, v = start + OUT * length * (i + 0.06) / count, start + OUT * length * (i + 0.94) / count
            p.beam(DARK, u + SIDE * q * (width / 2 - 0.06) + (0, 0.07, 0), v + SIDE * q * (width / 2 - 0.06) + (0, 0.07, 0), 0.17, 0.18, soft=0.3)
    for i in range(count + 1):
        m = start + OUT * (length * i / count)
        feet = []
        for q in (-1, 1):
            s = m + SIDE * q * (width / 2 + 0.22)
            tall = TOP + (0.85 if i % 2 == 0 else 0.45)
            pillar(p, (s[0], s[2]), tall, floor=g(s[0], s[2]) - 1)
            feet.append(s)
        headed(p, feet[0] - (0, 0.55, 0), feet[1] - (0, 0.55, 0), 0.3, 0.34)
        if i:
            for u, v in ((0, 1), (1, 0)):
                p.beam(DARK, feet[u] - (0, 0.8, 0), feet[v] - (0, 3.4, 0), 0.16, 0.2, caps=False)
    hw, hd = 14.0, 7.2
    centre = end + OUT * hd / 2
    a, c = centre - SIDE * hw / 2, centre + SIDE * hw / 2
    planks(p, a, c, hd)
    for q in (-1, 0, 1):
        o = OUT * q * (hd / 2 - 0.35)
        p.beam(DARK, a + o - (0, 0.27, 0), c + o - (0, 0.27, 0), 0.3, 0.34)
    for i in range(4):
        for q in (-1, 1):
            s = a + (c - a) * i / 3 + OUT * q * (hd / 2 + 0.2)
            if q < 0 and i in (1, 2):
                continue
            pillar(p, (s[0], s[2]), TOP + 0.75, floor=g(s[0], s[2]) - 1)
    edge = [a + OUT * hd / 2, c + OUT * hd / 2, c - OUT * hd / 2, end + SIDE * width / 2, end - SIDE * width / 2, a - OUT * hd / 2, a + OUT * hd / 2]
    for i, (u, v) in enumerate(zip(edge, edge[1:])):
        if i == 3:
            continue
        d = unit(v - u)
        p.beam(DARK, u + d * 0.25 + (0, 0.07, 0), v - d * 0.25 + (0, 0.07, 0), 0.17, 0.18, soft=0.3)
        b.collider('box', tuple((u + v) / 2 + (0, 0.05, 0)), half=(0.1, 0.12, float(np.linalg.norm(v - u)) / 2), yaw=math.atan2(d[0], d[2]), surface='wood')
    yaw = math.atan2(OUT[0], OUT[2])
    middle = (start + end) / 2
    b.collider('box', tuple(middle - (0, 0.2, 0)), half=(width / 2, 0.2, length / 2 + 0.2), yaw=yaw, surface='wood')
    b.collider('box', tuple(centre - (0, 0.2, 0)), half=(hw / 2, 0.2, hd / 2), yaw=yaw, surface='wood')
    for q in (-1, 1):
        b.collider('box', tuple(middle + SIDE * q * (width / 2 - 0.05) + (0, 0.05, 0)), half=(0.1, 0.12, length / 2), yaw=yaw, surface='wood')
    for at in (centre + SIDE * 5.4 - OUT * 1.0, centre - SIDE * 6.1 + OUT * 2.7, start + SIDE * 1.9 + OUT * 9.2):
        coil(p, (at[0], TOP, at[2]))
    s = Site.__new__(Site)
    s.b, s.p, s.at, s.rng = b, p, (0, 0), random.Random(9)
    k = centre + SIDE * 5.2 + OUT * 1.6
    crane(s, (k[0], TOP, k[2]), facing(0.55, 0.85), 4.4, 5.4, load='rede_carga')
    b.collider('box', (k[0], TOP + 2, k[2]), half=(0.45, 2.0, 0.45), surface='wood')
    for q in (-6.4, 6.4):
        t = centre + SIDE * q + OUT * (hd / 2 - 0.35)
        torch(s, (t[0], TOP, t[2]), 2.3, 0.4)
    for i, q in ((1, 1), (3, -1), (5, 1)):
        m = start + OUT * (length * (i + 0.5) / count) + SIDE * q * (width / 2 - 0.05)
        light(b, m[0], m[2], facing(*( -SIDE * q)[[0, 2]]), y=TOP - 0.05)
    b.add(p.objects('pier de madeira', 40), slice=6)
    b.point('spark', tuple(centre - SIDE * 5.4 + (0, 1.0, 0)))
    return p.triangles, start, end, centre


def shed(b):
    p = Pile(405)
    s = Site.__new__(Site)
    s.b, s.p, s.at, s.rng = b, p, (0, 0), random.Random(11)
    at = on_quay(2.6, -1.7)
    with p.at((at[0], TOP, at[2]), TURN + math.pi):
        made = hut(p, 5.4, 6.4, 2.5, 4.6, cover='shingle', base=0.22, horn=1.2, skin='planks_red', depth=0.8, rows=8)
        lamp = p.world((1.05, 2.6, -4.15))
        for side, turn in ((-1, 0.5), (1, -0.4)):
            with p.at((side * 1.95, 0.24, -3.42), roll=side * 0.06):
                p.block(PALE, (0.95, 0.42, 0.4), (0, 0.55, 0), lids='tb')
        q = p.world((0, 5.6, -3.7))
    for r in made.smoke:
        b.point('smoke', r, size=0.8)
    b.place('lanterna', lamp, TURN + math.pi)
    b.collider('box', (at[0], TOP + 2, at[2]), half=(3.1, 2.4, 3.6), yaw=TURN)
    r = on_quay(-3.6, -2.9)
    rack(s, (r[0], TOP, r[2]), TURN, 4.4, 2.4)
    b.collider('box', (r[0], TOP + 1.2, r[2]), half=(2.3, 1.2, 0.7), yaw=TURN, surface='wood')
    n = on_quay(-8.5, -3.8)
    rack(s, (n[0], TOP, n[2]), TURN + 0.05, 4.4, 2.5, stuff='net')
    b.collider('box', (n[0], TOP + 1.2, n[2]), half=(2.3, 1.2, 0.6), yaw=TURN, surface='wood')
    for x, z, c in ((-11.0, 7.0, 'red'), (11.0, 7.0, 'blue')):
        q = on_quay(x, z)
        banner(s, (q[0], TOP, q[2]), TURN + math.pi, 6.6, 1.2, 2.8, c, emblem='dot')
        b.collider('cylinder', (q[0], TOP + 1.5, q[2]), radius=0.25, height=3.0, surface='wood')
    coil(p, on_quay(4.6, 6.1))
    b.add(p.objects('cais vivo', 40), slice=0)
    return p.triangles


def goods(b, centre):
    rng = random.Random(17)
    for x, z in ((6.2, 1.0), (6.5, 2.1), (-0.6, 0.7), (8.4, 6.5), (9.3, 6.2)):
        b.loose('barril_costa', on_quay(x, z, TOP + 0.02), rng.uniform(0, 6), group='porto')
    for x, z, y in ((7.6, 5.2, 0), (8.7, 5.4, 0), (8.2, 5.3, 0.84), (-0.8, -0.6, 0), (-1.0, 1.8, 0)):
        b.loose('caixote_costa', on_quay(x, z, TOP + 0.02 + y), rng.uniform(-0.3, 0.3), group='porto')
    for x, z, y in ((-5.7, -1.0, 0), (-4.5, -1.1, 0), (-5.1, -1.05, 0.52)):
        b.loose('covo', on_quay(x, z, TOP + 0.02 + y), TURN + rng.uniform(-0.2, 0.2), group='porto')
    for k, (u, v, y) in enumerate(((-3.2, 1.6, 0), (-4.4, 1.5, 0), (-3.8, 1.55, 0.52), (-3.4, 2.7, 0), (2.6, 2.4, 0))):
        q = centre + SIDE * u + OUT * v
        b.loose('covo', (q[0], TOP + 0.02 + y, q[2]), rng.uniform(-0.3, 0.3), group='porto')
    for u, v in ((1.2, 2.6), (0.2, 2.8), (3.6, -1.9)):
        q = centre + SIDE * u + OUT * v
        b.loose('barril_costa', (q[0], TOP + 0.02, q[2]), rng.uniform(0, 6), group='porto')


def harbour(b):
    a = quay(b)
    t, start, end, centre = jetty(b)
    c = shed(b)
    goods(b, centre)
    log(f'cais {a}, pier {t}, vida {c} triangulos')
    return start, end, centre


def sides(protos):
    kind = protos[0].split('_')[0]
    return bulwark(*{'bote': (2.65, 0.92, 0.62, 0.26), 'pesqueiro': (5.0, 1.62, 1.3, 0.6, 0.2), 'navio': (12.0, 2.95, 2.1, 1.15, 0.2)}[kind])


def mooring(b, name, protos, at, yaw, lift, roll, period, phase):
    b.mover(name, protos, 'bob', at=[round(v, 3) for v in at], yaw=round(yaw, 4), lift=lift, roll=roll, period=period, phase=phase, solid=sides(protos))


def fleet(b, start, end, centre):
    out = facing(-0.10, 0.995)
    mooring(b, 'bote do pier 1', ['bote_vermelho'], tuple(start + OUT * 13 - SIDE * 4.3 + (0, -TOP, 0)), out + 0.08, 0.10, 0.07, 3.6, 0.1)
    mooring(b, 'bote do pier 2', ['bote_azul'], tuple(start + OUT * 21 - SIDE * 4.4 + (0, -TOP, 0)), out + math.pi - 0.1, 0.10, 0.07, 3.9, 0.45)
    mooring(b, 'pesqueiro do pier', ['pesqueiro_azul'], tuple(start + OUT * 22 + SIDE * 5.2 + (0, -TOP, 0)), out + 0.03, 0.13, 0.045, 5.0, 0.7)
    mooring(b, 'navio ancorado', ['navio'], (177.0, 0, 397.0), facing(-0.95, 0.12), 0.16, 0.026, 7.4, 0.3)
    mooring(b, 'bote das vilas', ['bote_azul'], (76.5, 0, 541.5), 0.6, 0.1, 0.06, 3.7, 0.2)
    mooring(b, 'bote do pescador', ['bote_vermelho'], (363.5, 0, 522.0), 2.4, 0.1, 0.06, 3.5, 0.6)
    mooring(b, 'bote da foz', ['bote_vermelho'], (-318.0, 0, 473.5), 1.9, 0.1, 0.06, 3.8, 0.35)
    mooring(b, 'bote da mesa', ['bote_azul'], (486.0, 0, 52.0), 0.3, 0.1, 0.06, 3.6, 0.9)
    for x, z in ((150, 384), (163, 409), (222, 414), (238, 398), (120, 436), (258, 412), (-84, 410), (330, 470)):
        b.place('boia', (x, 0, z), b.rng.uniform(0, 6))
    for name, protos, points, speed in ROUTES:
        b.mover(name, protos, 'path', points=[[x, 0, z] for x, z in points], speed=speed, closed=True, gap=0, tilt=0.07, follow='water', solid=sides(protos))


ROUTES = [
    ('navio do arco', ['navio'], [(-46, 474), (-58, 540), (-61, 596), (-64, 650), (-92, 728), (-168, 768), (-262, 742), (-306, 668), (-270, 580), (-190, 512), (-108, 462), (-46, 474)], 2.6),
    ('barco das vilas', ['pesqueiro_vermelho'], [(60, 474), (150, 470), (236, 486), (296, 556), (280, 640), (196, 690), (100, 684), (22, 660), (8, 580), (24, 508), (60, 474)], 2.3),
    ('barco da ponte', ['pesqueiro_vermelho'], [(560, 168), (590, 204), (616, 236), (646, 272), (700, 316), (770, 306), (800, 230), (764, 150), (690, 96), (622, 104), (572, 134), (560, 168)], 2.2),
    ('barco do oeste', ['pesqueiro_vermelho'], [(-526, 170), (-598, 166), (-664, 158), (-684, 96), (-676, 20), (-706, -56), (-726, -150), (-652, -198), (-572, -166), (-540, -92), (-532, 10), (-522, 100), (-526, 170)], 2.3)]
