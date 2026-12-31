from vesper_rock import *

PLINTHS = ((274.6, 111.4, 'jump'), (301.4, 104.6, 'feather'), (300.4, 121.0, 'turbo'))
BASTION = (316.8, 87.6)


def globe(c, r, m, belts=2, ring_=0.0, tilt=0.35):
    bead(c, (0, 0, 0), r, m, 12, 7)
    for q in range(belts):
        a = q * math.pi / belts + 0.3
        torus(c, (0, 0, 0), r * 1.04, r * 0.09, BRASS, 16, 4, (math.sin(a), 0, math.cos(a)))
    torus(c, (0, 0, 0), r * 1.05, r * 0.11, BRASS, 16, 4, (0, 1, 0))
    with c.at(0, r * 1.02, 0, scale=r * 0.34):
        c.lathe([(0.5, 0.0), (0.3, 0.3), (0.34, 0.6), (0.001, 0.95)], BRASS, 7)
    if ring_:
        a = np.linspace(0, TAU, 29)
        n = unit(np.array((math.sin(tilt), math.cos(tilt), 0.0)))
        u = unit(np.cross(n, (0, 0, 1)))
        v = np.cross(n, u)
        ring3_ = lambda k: np.cos(a)[:, None] * u * k + np.sin(a)[:, None] * v * k
        for lift in (1, -1):
            c.sheet(np.stack([ring3_(r * 1.35) + n * 0.02 * lift, ring3_(r * ring_) + n * 0.02 * lift]), STAR, n * lift)


def toy_car(c):
    puff(c, (0.92, 0.4, 1.75), (0, 0.24, 0), 'paint_red', 0.12, 1.0, foot=True)
    puff(c, (0.8, 0.36, 0.82), (0, 0.62, -0.12), TRIM, 0.1, 0.86, foot=True)
    c.box((0.62, 0.22, 0.03), (0, 0.76, 0.31), AMBER, c=0.02)
    for s in (-1, 1):
        c.box((0.03, 0.2, 0.5), (s * 0.4, 0.76, -0.12), AMBER, c=0.02)
        for z in (0.55, -0.55):
            torus(c, (s * 0.46, 0.24, z), 0.17, 0.16, NIGHT, 12, 6, (1, 0, 0))
            c.disc(0.13, (s * 0.55, 0.24, z), BRASS, 8, (s, 0, 0))
        bead(c, (s * 0.28, 0.46, 0.88), 0.1, 'bulb_warm', 7, 5)


def spiky(c, r, m, long=0.62, count=12):
    bead(c, (0, 0, 0), r, m, 16, 10)
    for q in range(count):
        a = q * TAU / count
        for tilt in (0.0,) if q % 2 else (-0.75, 0.75):
            o = np.array((math.cos(tilt) * math.sin(a), math.sin(tilt), math.cos(tilt) * math.cos(a)))
            size = long * (1.0 if q % 2 else 0.72)
            c.tube([o * r * 0.92, o * (r + size * 0.55), o * (r + size)], [r * 0.24, r * 0.13, 0.015], m, 6, caps=(False, False))
    for s in (1, -1):
        c.tube([(0, s * r * 0.92, 0), (0, s * (r + long * 0.55), 0), (0, s * (r + long), 0)], [r * 0.24, r * 0.13, 0.015], m, 6, caps=(False, False))


def orrery(k):
    x, z = ORRERY
    c = Clay(91)
    with c.at(x, WARD, z):
        c.lathe([(3.55, -0.2), (3.55, 0.24), (3.4, 0.34), (2.95, 0.36)], BLOCK, 30)
        c.lathe([(2.95, 0.3), (2.95, 0.6), (2.8, 0.72), (2.05, 0.74)], TRIM, 30)
        c.lathe([(1.95, 0.7), (1.86, 1.05), (1.2, 1.5), (0.88, 2.3), (1.0, 2.86), (1.46, 3.16), (1.46, 3.5), (1.2, 3.64), (0.3, 3.66)], BLOCK, 18)
        for y, r, thick in ((1.06, 1.9, 0.16), (2.86, 1.06, 0.14), (3.5, 1.5, 0.18)):
            torus(c, (0, y, 0), r, thick, BRASS, 24, 5, (0, 1, 0))
        c.lathe([(0.42, 3.6), (0.36, 3.95), (0.22, 4.4), (0.19, 7.4), (0.34, 7.65), (0.2, 7.9), (0.16, 8.5)], BRASS, 10)
        for q in range(8):
            a = q * TAU / 8 + 0.2
            solid_star(c, (math.sin(a) * 2.98, 0.45, math.cos(a) * 2.98), 0.2, STAR, 0.3, a)
        for q in range(4):
            a = q * TAU / 4 + 0.6
            path = [heading(a) * 1.5 + (0, 3.6, 0), heading(a) * 1.75 + (0, 4.4, 0), heading(a) * 1.1 + (0, 5.1, 0), heading(a) * 0.25 + (0, 5.3, 0)]
            c.tube(smooth_path(path, 4), 0.09, BRASS, 6)
    k.clay(c, 'orbitas:pedestal')
    k.collider('cylinder', (x, WARD + 0.3, z), radius=3.45, height=1.2)
    k.collider('cylinder', (x, WARD + 2.6, z), radius=1.5, height=3.6)
    c = Clay(92)
    spiky(c, 1.25, STAR)
    k.proto('sol', c, reach=520, shadow=False)
    k.mover('sol', ['sol'], 'spin', at=rounded((x, WARD + 9.6, z)), axis='y', speed=0.16)
    c = Clay(93)
    for tilt, r in ((0.42, 2.35), (1.25, 2.6)):
        torus(c, (0, 0, 0), r, 0.12, BRASS, 34, 5, (math.sin(tilt), math.cos(tilt), 0))
    k.proto('esfera', c, reach=420)
    k.mover('esfera', ['esfera'], 'spin', at=rounded((x, WARD + 9.6, z)), axis='y', speed=-0.24)
    for name, y, r, lift, speed, phase, make in (
        ('mar', 5.7, 3.5, 0.9, 0.46, 0.4, lambda c: globe(c, 0.62, MINTY)),
        ('rosa', 6.4, 4.9, 1.2, -0.31, 2.7, lambda c: globe(c, 0.8, PINK, 3)),
        ('carro', 7.0, 6.2, 0.55, 0.23, 4.3, toy_car),
        ('anel', 7.5, 7.5, 1.5, 0.15, 5.6, lambda c: globe(c, 0.98, VIOLET, 2, 2.1))
    ):
        c = Clay(94)
        torus(c, (0, 0, 0), 0.32, 0.2, BRASS, 12, 5, (0, 1, 0))
        c.tube([(0, 0, 0.3), (0, 0.0, r * 0.62), (0, 0.12, r - 0.35), (0, 0.4, r), (0, lift - 0.1, r)], [0.12, 0.1, 0.09, 0.08, 0.07], BRASS, 6)
        c.tube([(0, 0, -0.3), (0, 0, -r * 0.34)], [0.11, 0.09], BRASS, 6)
        solid_star(c, (0, 0, -r * 0.34 - 0.3), 0.42, STAR, 0.4)
        with c.at(0, lift if name == 'carro' else lift + 0.5, r, yaw=math.pi / 2 if speed > 0 else -math.pi / 2):
            make(c)
        k.proto(f'orbita_{name}', c, reach=420)
        k.mover(f'orbita_{name}', [f'orbita_{name}'], 'spin', at=rounded((x, WARD + y, z)), yaw=phase, axis='y', speed=speed)
    k.lamp((x, WARD + 11.6, z), '#ffd27a', 520, 0.6)
    for q in range(4):
        a = q * TAU / 4 + 0.6
        k.lamp((x + math.sin(a) * 2.5, WARD + 1.5, z + math.cos(a) * 2.5), '#ffcf73', 90, 0.3)


def plinths(k):
    for q, (x, z, spell) in enumerate(PLINTHS):
        way = math.atan2(ORRERY[0] - x, ORRERY[1] - z)
        c = Clay(101 + q)
        with c.at(x, WARD, z, way):
            c.lathe([(1.24, -0.3), (1.26, 0.12), (1.14, 0.2), (0.98, 0.22), (0.92, 0.46), (0.96, 0.5), (0.9, 0.55), (0.01, 0.55)], TRIM, 20)
            torus(c, (0, 0.34, 0), 0.99, 0.09, BRASS, 20, 4, (0, 1, 0))
            for j in range(6):
                a = j * TAU / 6
                solid_star(c, (math.sin(a) * 0.99, 0.34, math.cos(a) * 0.99), 0.13, STAR, 0.3, a)
        k.clay(c, 'orbitas:plinto')
        k.collider('cylinder', (x, WARD + 0.24, z), radius=1.05, height=0.62)
        k.point('wand', (x, WARD + 0.55, z), way, spell=spell)
        k.lamp((x, WARD + 2.6, z), SPELL, 120, 0.3)


def well(k, x, z, yaw):
    c = Clay(111)
    with c.at(x, WARD, z, yaw):
        c.lathe([(1.62, -0.1), (1.64, 0.22), (1.46, 0.32), (1.42, 0.95), (1.6, 1.02), (1.6, 1.22), (1.22, 1.24), (1.16, 0.5)], BLOCK, 14)
        c.disc(1.18, (0, 0.66, 0), 'glow_mint', 14, (0, 1, 0))
        for s in (-1, 1):
            c.tube([(s * 1.4, 1.0, 0), (s * 1.44, 2.2, 0), (s * 1.3, 3.3, 0)], [0.15, 0.13, 0.13], TIMBER, 6)
        c.tube([(-1.5, 2.5, 0), (1.5, 2.5, 0)], 0.1, TIMBER, 6)
        c.tube([(0.2, 2.5, 0), (0.2, 1.75, 0)], 0.035, ASH, 5)
        with c.at(0.2, 1.3, 0):
            c.lathe([(0.001, 0), (0.24, 0.0), (0.32, 0.44), (0.28, 0.46), (0.24, 0.1)], MAUVE, 9)
            torus(c, (0, 0.34, 0), 0.31, 0.05, BRASS, 9, 4, (0, 1, 0))
        h = Hat((0, 3.2, 0), 1.35, 4.4, 1.2, LOP, 0.8, 0.62, 0.55, 0.24, ((0.4, 0.05, 0.12),), 14, 12, TEAL, 0.14, 11, 0.09)
        h.build(c)
        h.band(c, 0.16, 0.07, lift=0.08)
        h.sky(c, 7, (0.34, 0.52), (0.24, 0.7), False)
    k.clay(c, 'orbitas:poco')
    k.collider('cylinder', (x, WARD + 1.2, z), radius=1.6, height=2.6)
    k.lamp((x, WARD + 1.4, z), '#7fffd0', 70, 0.3)
    k.lamp((x + 1.1, WARD + 2.8, z + 1.1), LAMPLIGHT, 60, 0.2)


def bench(k):
    c = Clay(112)
    chunk(c, (2.5, 0.16, 0.66), (0, 0.46, 0), MAUVE, e=0.05, bottom=True)
    chunk(c, (2.5, 0.52, 0.14), (0, 0.72, -0.34), MAUVE, pitch=-0.16, e=0.05, bottom=True)
    for s in (-1, 1):
        chunk(c, (0.26, 0.5, 0.6), (s * 0.92, 0, 0), BLOCK, e=0.06)
        c.tube([(s * 1.18, 0.5, 0.26), (s * 1.24, 0.86, 0.2), (s * 1.18, 0.98, -0.2)], [0.06, 0.06, 0.05], BRASS, 5)
    k.proto('banco', c)


def seats(k, spots):
    for x, z, way, who in spots:
        k.place('banco', (x, WARD, z), way)
        k.collider('box', (x, WARD + 0.45, z), half=(1.25, 0.5, 0.4), yaw=way, surface='wood')
        for q, pose in enumerate(who):
            side = (q - (len(who) - 1) / 2) * 1.0
            k.spot((x + math.cos(way) * side + math.sin(way) * 0.06, WARD, z - math.sin(way) * side + math.cos(way) * 0.06), way, pose, 0.6)


def broom(c, long=2.3, bend=0.12, m=MAUVE, seed=0):
    c.tube(smooth_path([(0, 0.55, 0), (bend, long * 0.6, 0.02), (bend * 0.3, long, -0.03)], 4), 0.045, m, 6)
    c.lathe([(0.03, 0.78), (0.1, 0.7), (0.15, 0.55), (0.24, 0.24), (0.2, 0.04), (0.001, 0.0)], 'thatch', 9)
    torus(c, (0, 0.66, 0), 0.12, 0.06, BRASS, 9, 4, (0, 1, 0))


def rack(k, x, z, yaw, count=5):
    c = Clay(113)
    with c.at(x, WARD, z, yaw):
        w = count * 0.52 + 0.3
        for s in (-1, 1):
            c.tube([(s * w / 2, 0, 0), (s * w / 2, 1.9, 0)], [0.1, 0.08], TIMBER, 6)
            bead(c, (s * w / 2, 1.98, 0), 0.13, BRASS, 7, 5)
        for y in (0.5, 1.5):
            c.rail([(-w / 2, y, 0), (w / 2, y, 0)], 0.14, 0.12, TIMBER, (0, 0, 1), 0.03)
        for q in range(count):
            if q == 2:
                continue
            with c.at((q - (count - 1) / 2) * 0.52, 0.02, 0.24, pitch=-0.13, roll=c.rng.uniform(-0.06, 0.06)):
                broom(c, c.rng.uniform(2.1, 2.6), c.rng.uniform(-0.12, 0.12), (MAUVE, TIMBER, ASH)[q % 3])
    k.clay(c, 'orbitas:vassouras')
    k.collider('box', (x, WARD + 0.95, z), half=(count * 0.26 + 0.2, 1.0, 0.35), yaw=yaw, surface='wood')
    k.point('broomrack', (x, WARD, z), yaw)


def notice(k, x, z, yaw):
    c = Clay(114)
    with c.at(x, WARD, z, yaw):
        for s in (-1, 1):
            c.tube([(s * 1.5, -0.1, 0), (s * 1.46, 2.9, 0)], [0.13, 0.1], TIMBER, 6)
        c.box((2.9, 1.7, 0.12), (0, 1.85, 0), MAUVE, c=0.05)
        for y in (0.98, 2.72):
            plank(c, (-1.62, y, 0.05), (1.62, y, 0.05), 0.18, 0.2, TIMBER, step=9)
        for px, py, w, h, tilt, m in ((-0.92, 2.05, 0.7, 0.9, 0.06, 'cloth_white'), (0.0, 1.92, 0.86, 1.14, -0.03, 'cloth_white'), (0.94, 2.1, 0.66, 0.7, -0.09, 'planks_yellow'), (0.92, 1.36, 0.6, 0.46, 0.08, 'cloth_white'), (-0.94, 1.33, 0.56, 0.4, -0.06, 'planks_yellow')):
            with c.at(px, py, 0.09, roll=tilt):
                c.face([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], m, (0, 0, 1))
                bead(c, (0, h / 2 - 0.08, 0.02), 0.045, STAR, 6, 4)
        for s in (-1, 1):
            c.sheet(np.array([[(-1.95, 3.42, 0), (1.95, 3.42, 0)], [(-1.95, 3.16, s * 0.36), (1.95, 3.16, s * 0.36)], [(-1.95, 2.96, s * 0.72), (1.95, 2.96, s * 0.72)]]), TEAL, (0, 1, s))
        c.sheet(np.array([[(-1.95, 2.95, -0.7), (1.95, 2.95, -0.7)], [(-1.95, 2.95, 0.7), (1.95, 2.95, 0.7)]]), TIMBER, (0, -1, 0))
        c.rail([(-2.02, 3.44, 0), (2.02, 3.44, 0)], 0.14, 0.12, BRASS, (0, 0, 1), 0.03)
    k.clay(c, 'orbitas:avisos')
    k.collider('box', (x, WARD + 1.4, z), half=(1.65, 1.5, 0.3), yaw=yaw, surface='wood')
    to = lambda a, b, d: (x + a * math.cos(yaw) + d * math.sin(yaw), WARD + b, z - a * math.sin(yaw) + d * math.cos(yaw))
    k.text('TODAY:\nFULL MOON\n\nTOMORROW:\nFULL MOON||HOJE:\nLUA CHEIA\n\nAMANHÃ:\nLUA CHEIA', to(0.0, 1.95, 0.125), yaw + math.pi, size=0.145, color='#3a2a63', width=0.8)
    k.text('LOST:\nONE CLOAK.\nNOT SEEN\nSINCE||PERDI\nUMA CAPA.\nNÃO VI\nMAIS', to(-0.92, 2.03, 0.125), yaw + math.pi, size=0.115, color='#3a2a63', width=0.66)
    k.text('BROOMS:\nNO PARKING\nON THE MOON||VASSOURAS:\nPROIBIDO PARAR\nNA LUA', to(0.94, 2.08, 0.125), yaw + math.pi, size=0.085, color='#3a2a63', width=0.62)
    k.lamp(to(0.0, 2.7, 1.4), LAMPLIGHT, 70, 0.25)


def bastion(k):
    x, z = BASTION
    c = Clay(121)
    rows = [(12.6, 7.6, CLIFF), (22.0, 6.3, FOOT), (31.0, 5.5, RUBBLE), (37.0, 5.3, TRIM), (38.6, 6.5, CREAMY), (39.6, 6.5, None)]
    t = Tower(x, z, rows, (0, 0), 22, 2.4, 121)
    t.body(c)
    t.course(c, 30.8, 0.55, 0.3).course(c, 38.7, 0.45, 0.24)
    t.brackets(c, 38.6, 14, 1.7, 1.1, 0.62)
    t.stones(c, 16, 21.0, 36.0, BLOCK)
    climb(c, t, 24.0, 35.6, towards(x, z) - 0.9, 2.5, 0.62, ('arch', 'round', 'arch'), 1.05)
    climb(c, t, 33.4, 35.0, towards(x, z) + 0.7, 2.5, 0.62, ('tall',), 0.9)
    a = np.linspace(0, TAU, 33)
    at = lambda r, y: np.stack([x + np.sin(a) * r, np.full(33, y), z + np.cos(a) * r], 1)
    c.sheet(np.stack([at(r, 39.6) for r in (0.05, 2.4, 4.6, 6.4)]), SLAB, (0, 1, 0))
    c.rail(at(6.35, 39.86), 0.5, 0.56, BLOCK, (0, 1, 0), 0.08, caps=(False, False))
    c.rail(at(6.35, 40.2), 0.72, 0.2, TRIM, (0, 1, 0), 0.07, caps=(False, False))
    for q in range(6):
        v = q * TAU / 6 + 0.3
        px, pz = x + math.sin(v) * 6.35, z + math.cos(v) * 6.35
        c.tube(smooth_path([(px, 40.1, pz), (px + math.sin(v) * 0.4, 41.4, pz + math.cos(v) * 0.4), (px - math.sin(v) * 0.4, 42.7, pz - math.cos(v) * 0.4)], 4), np.linspace(0.3, 0.03, 9), TRIM, 6)
    star(c, x, z, 3.6, 8, BRASS, 39.64, 0.4, 0.0)
    k.clay(c, 'torre:pouso')
    solid(k, t, (11.5, 24.0), (24.0, 39.6))
    k.point('perch', (x, 39.66, z), math.atan2(ORRERY[0] - x, ORRERY[1] - z), kind='griffin')
    crown(k, t, 37.2, 4, 1.9, 150, start=towards(x, z) - 0.6)
    return t


def crown(k, t, y, count, out=1.9, power=180, color=LAMPLIGHT, start=0.0):
    for q in range(count):
        k.lamp(tuple(t.spot(y, start + q * TAU / count, out)), color, power, 0.35)


def ward(k):
    orrery(k)
    plinths(k)
    well(k, 269.4, 113.6, 0.9)
    bench(k)
    seats(k, ((279.0, 101.6, 0.62, ('sit', 'read')), (268.4, 119.6, 1.35, ('sit',)), (305.6, 114.4, -1.5, ('read', 'sit')), (292.6, 126.0, math.pi, ('sit',)), (283.4, 126.0, math.pi, ('sit', 'sit'))))
    rack(k, 298.6, 95.6, -0.1)
    rack(k, 271.4, 126.2, math.pi - 0.05, 6)
    notice(k, 303.6, 97.2, -0.35)
    bastion(k)
