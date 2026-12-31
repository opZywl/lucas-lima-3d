from mistico_signs import *

ORANGE = 'terracotta'


def pumpkin(c, at, r, m=ORANGE, face_=True, yaw=0.0, squash=0.82):
    with c.at(*at, yaw):
        n = 20
        a = np.linspace(0, TAU, n, endpoint=False)
        rib = 1 - 0.13 * (0.5 + 0.5 * np.cos(a * 5 + math.pi)) ** 2.2
        rings = []
        for f, k in ((0.0, 0.42), (0.1, 0.76), (0.32, 1.0), (0.58, 0.99), (0.82, 0.76), (0.95, 0.42), (0.9, 0.12)):
            rings.append(np.stack([np.sin(a) * rib * r * k, np.full(n, f * r * 2 * squash), np.cos(a) * rib * r * k], 1))
        c.loft(rings, m, True, (False, True))
        c.tube(smooth_path([(0, r * squash * 1.74, 0), (r * 0.05, r * squash * 2.1, 0), (r * 0.3, r * squash * 2.35, 0.02)], 3), [r * 0.17, r * 0.14, r * 0.12, r * 0.1, r * 0.1, r * 0.12, r * 0.13], MOSS, 6)
        if face_:
            def on(x, y):
                k = float(np.interp(y / (r * 2 * squash), (0.0, 0.1, 0.32, 0.58, 0.82, 0.95), (0.42, 0.76, 1.0, 0.99, 0.76, 0.42))) * r
                return (x, y, math.sqrt(max(0.0, k * k - x * x)) * 0.985 + 0.012)
            for sx in (-1, 1):
                star_ = star_points(r * 0.21, 0.5, 5)
                c.face([on(sx * r * 0.36 + p[0], r * squash * 1.12 + p[1]) for p in star_], 'window_warm', (0, 0, 1))
            t = np.linspace(-1, 1, 7)
            top = [on(q * r * 0.5, r * squash * (0.72 + 0.14 * q * q)) for q in t]
            low = [on(q * r * 0.5, r * squash * (0.42 + 0.44 * abs(q) ** 2.2)) for q in t]
            c.sheet(np.array([low, top]), 'window_warm', (0, 0, 1))


def tome(c, w, h, d, at, m, yaw=0.0, line=BRASS):
    with c.at(*at, yaw):
        c.box((w, h * 0.72, d * 0.94), (0.015, h * 0.14, 0), CREAM, c=0.01, along='x')
        for y in (0.0, h * 0.86):
            c.box((w * 1.05, h * 0.14, d), (0, y, 0), m, c=0.01, along='x')
        c.box((h * 0.2, h, d), (-w * 0.5, 0, 0), m, c=h * 0.05, along='z')
        for k in (-0.3, 0.3):
            c.box((h * 0.22, h * 1.02, d * 0.06), (-w * 0.5, -0.005, d * k), line, c=0.0, along='z')


TONES = ('cloth_red', 'cloth_blue', TEAL, AMBER, PLUM, 'cloth_green', INDIGO)


def tomes(c, at, sizes, seed=1, k=1.0):
    x, y, z = at
    rng = random.Random(seed)
    for q in range(sizes):
        w, d, h = rng.uniform(0.62, 0.85) * k, rng.uniform(0.46, 0.62) * k, rng.uniform(0.12, 0.2) * k
        tome(c, w, h, d, (x + rng.uniform(-0.05, 0.05) * k, y, z + rng.uniform(-0.05, 0.05) * k), TONES[(seed + q * 3) % len(TONES)], rng.uniform(-0.5, 0.5) + math.pi * rng.randrange(2))
        y += h
    return y


def cat(c, at, yaw=0.0, k=1.0, m=MIDNIGHT):
    with c.at(*at, yaw, scale=k):
        c.lathe([(0.02, 0), (0.24, 0.02), (0.27, 0.14), (0.2, 0.34), (0.12, 0.47), (0.02, 0.5)], m, 11)
        ball_(c, (0, 0.6, 0.06), 0.17, m, 10, 7)
        for sx in (-1, 1):
            c.face([(sx * 0.15, 0.69, 0.07), (sx * 0.04, 0.755, 0.08), (sx * 0.13, 0.92, 0.05)], m, (0, 0, 1))
            c.face([(sx * 0.15, 0.69, 0.06), (sx * 0.04, 0.755, 0.07), (sx * 0.13, 0.92, 0.04)], m, (0, 0, -1))
            c.tube([(sx * 0.08, 0.3, 0.13), (sx * 0.08, 0.02, 0.2)], 0.045, m, 6)
            c.disc(0.052, (sx * 0.068, 0.635, 0.222), STARRY, 10, (sx * 0.25, 0.1, 1))
            c.disc(0.02, (sx * 0.072, 0.635, 0.232), MIDNIGHT, 6, (sx * 0.25, 0.1, 1))
        c.tube(smooth_path([(0.12, 0.06, -0.2), (0.4, 0.05, -0.26), (0.52, 0.2, -0.1), (0.44, 0.42, -0.05), (0.52, 0.55, -0.08)], 3), 0.045, m, 6)


def bench(v):
    c = Clay(821)
    for sx in (-0.82, 0.82):
        moon(c, (sx, 0.42, 0.02), 0.44, TIMBER, 0.3, yaw=math.pi / 2, roll=math.pi / 2)
        c.box((0.12, 0.1, 0.62), (sx, -0.02, 0.02), TIMBER, c=0.02, along='z')
        c.rail(smooth_path([(sx, 0.4, -0.24), (sx * 1.02, 0.75, -0.32), (sx * 1.06, 1.12, -0.46)], 2), 0.11, 0.1, TIMBER, (0, 0, 1), profile=FLAT)
    for q, z in enumerate((-0.14, 0.05, 0.24)):
        c.rail([(-1.08, 0.46 + 0.02 * q, z), (0, 0.42, z + 0.02), (1.08, 0.47, z)], 0.06, 0.16, PALEWOOD, (0, 0, 1), 0.02, profile=FLAT)
    for q, y in enumerate((0.74, 0.96)):
        c.rail([(-1.12, y + 0.05, -0.3 - q * 0.08), (0, y - 0.03, -0.28 - q * 0.08), (1.12, y + 0.04, -0.3 - q * 0.08)], 0.17, 0.05, PALEWOOD, (0, 0, 1), 0.02, profile=FLAT)
    star(c, (0, 1.18, -0.38), 0.2, BRASS, 0.3)
    v.proto('banco_lua', c, reach=130, solids=[{'shape': 'box', 'at': (0, 0.42, -0.06), 'half': (1.05, 0.42, 0.32), 'surface': 'wood'}])


def cauldron(v):
    c = Clay(822)
    c.lathe([(0.02, 0.18), (0.42, 0.22), (0.72, 0.48), (0.78, 0.78), (0.64, 1.02), (0.6, 1.1), (0.74, 1.16), (0.74, 1.24), (0.58, 1.24), (0.55, 1.1)], IRONS, 16)
    c.disc(0.57, (0, 1.14, 0), MINTY, 16, (0, 1, 0))
    for q, (r, a, k) in enumerate(((0.16, 0.4, 0.3), (0.11, 2.2, 0.36), (0.13, 4.0, 0.2), (0.07, 5.2, 0.42), (0.09, 1.4, 0.08))):
        ball_(c, (math.sin(a) * k, 1.15 + 0.03 * q, math.cos(a) * k), r, MINTY, 8, 5)
    for q in range(3):
        a = q * TAU / 3 + 0.4
        c.tube([(math.sin(a) * 0.46, 0.36, math.cos(a) * 0.46), (math.sin(a) * 0.66, -0.04, math.cos(a) * 0.66)], [0.12, 0.08], IRONS, 6)
    for sx in (-1, 1):
        b = np.linspace(0, TAU, 11)
        c.tube(np.stack([np.full(11, sx * 0.82), 0.94 + np.sin(b) * 0.15, np.cos(b) * 0.15], 1), 0.03, BRASS, 5, caps=(False, False))
    for q in range(5):
        a = q * TAU / 5 + 0.7
        c.tube([(math.sin(a) * 0.95, 0.05, math.cos(a) * 0.95), (math.sin(a + 0.7) * 0.2, 0.12, math.cos(a + 0.7) * 0.2)], 0.075, EARTH, 6, caps=(True, True))
    ball_(c, (0, 0.12, 0), 0.22, 'glow_fire', 8, 5)
    c.tube(smooth_path([(0.2, 1.2, 0.1), (0.5, 1.75, 0.2), (0.62, 2.3, 0.18)], 3), 0.05, PALEWOOD, 6)
    v.proto('caldeirao', c, reach=170, solids=[{'shape': 'cylinder', 'at': (0, 0.62, 0), 'radius': 0.86, 'height': 1.24, 'surface': 'metal'}])


def mailbox(v):
    c = Clay(823)
    c.tube(smooth_path([(0, -0.15, 0), (0.05, 0.45, 0), (-0.04, 0.85, 0.02), (0, 1.12, 0)], 3), 0.075, TIMBER, 7)
    with c.at(0, 1.1, 0, roll=0.06):
        c.box((0.5, 0.5, 0.42), (0, 0, 0), 'cloth_red', c=0.05)
        c.box((0.34, 0.06, 0.02), (0, 0.34, 0.215), MIDNIGHT, c=0.0, along='x')
        c.face([(-0.13, 0.1, 0.222), (0.13, 0.1, 0.222), (0.13, 0.26, 0.222), (-0.13, 0.26, 0.222)], CREAM, (0, 0, 1))
        h = Hat(0.5, 0.42, 0.5, 0.62, (0.22, 0.05), 0.12, 0.3, wave=0.03, power=4.0)
        h.felt(c, INDIGO, 14, 8, 0.03, 1)
        h.under(c, INKWOOD, 14, 0.04)
        h.band(c, 0.1, 0.24, AMBER, 0.02, 14)
    v.proto('caixa_carta', c, reach=110, solids=[{'shape': 'cylinder', 'at': (0, 0.8, 0), 'radius': 0.26, 'height': 1.6, 'surface': 'wood'}])


def pot(v):
    for name, tones, seed in (('vaso_a', (MINTY, STARRY), 1), ('vaso_b', (PINKY, 'cloth_red'), 2)):
        c = Clay(824 + seed)
        c.lathe([(0.02, 0.0), (0.24, 0.0), (0.33, 0.2), (0.3, 0.38), (0.37, 0.42), (0.36, 0.5), (0.29, 0.49), (0.27, 0.42), (0.01, 0.42)], (ORANGE, TEAL)[seed - 1], 11)
        rng = random.Random(seed)
        for q in range(9):
            a, r = q * 2.4, 0.05 + 0.21 * math.sqrt(q / 9)
            x, z, h = math.sin(a) * r, math.cos(a) * r, rng.uniform(0.24, 0.5)
            c.tube([(x, 0.42, z), (x * 1.7, 0.42 + h, z * 1.7)], 0.018, LEAF, 4)
            ball_(c, (x * 1.7, 0.44 + h, z * 1.7), rng.uniform(0.06, 0.1), tones[q % 2], 7, 4)
        for q in range(7):
            a = q * TAU / 7
            twofold(c, np.array([[(math.sin(a - 0.2) * 0.16, 0.44, math.cos(a - 0.2) * 0.16), (math.sin(a + 0.2) * 0.16, 0.44, math.cos(a + 0.2) * 0.16)], [(math.sin(a - 0.22) * 0.38, 0.62, math.cos(a - 0.22) * 0.38), (math.sin(a + 0.22) * 0.38, 0.62, math.cos(a + 0.22) * 0.38)], [(math.sin(a - 0.02) * 0.5, 0.5, math.cos(a - 0.02) * 0.5), (math.sin(a + 0.02) * 0.5, 0.5, math.cos(a + 0.02) * 0.5)]]), LEAF, (0, 1, 0))
        v.proto(name, c, reach=100)


def shroom(v):
    for name, tone, seed in (('cogumelo_a', MINTY, 3), ('cogumelo_b', PINKY, 7)):
        c = Clay(830 + seed)
        rng = random.Random(seed)
        for q in range(5):
            a, r = q * 2.4 + seed, (0 if q == 0 else rng.uniform(0.32, 0.6))
            k = 1.0 if q == 0 else rng.uniform(0.35, 0.7)
            with c.at(math.sin(a) * r, 0, math.cos(a) * r, yaw=a, roll=rng.uniform(-0.16, 0.16), scale=k):
                c.lathe([(0.1, -0.1), (0.075, 0.18), (0.06, 0.42)], CREAM, 7)
                c.lathe([(0.06, 0.4), (0.27, 0.36), (0.34, 0.4), (0.3, 0.56), (0.17, 0.69), (0.01, 0.73)], tone, 11)
                for i in range(4):
                    b = i * TAU / 4 + 0.5
                    ball_(c, (math.sin(b) * 0.21, 0.6, math.cos(b) * 0.21), 0.045, CREAM, 6, 3)
        v.proto(name, c, reach=100, shadow=False)


def loose_things(v):
    c = Clay(840)
    pumpkin(c, (0, 0, 0), 0.46)
    v.proto('abobora', c, reach=130)
    v.body('abobora', 9, 'soft', [{'shape': 'ball', 'at': (0, 0.4, 0), 'radius': 0.42}], friction=0.7, restitution=0.25)
    c = Clay(841)
    pumpkin(c, (0, 0, 0), 0.33, AMBER, False)
    v.proto('abobrinha', c, reach=100)
    v.body('abobrinha', 5, 'soft', [{'shape': 'ball', 'at': (0, 0.28, 0), 'radius': 0.3}], friction=0.7, restitution=0.25)
    c = Clay(842)
    barrel(c, (0, 0, 0), 0.42, 1.06, INKWOOD)
    for y in (0.2, 0.86):
        c.lathe([(0.435, y - 0.05), (0.455, y - 0.04), (0.455, y + 0.04), (0.435, y + 0.05)], BRASS, 11)
    v.proto('barrica', c, reach=130)
    v.body('barrica', 30, 'wood', [{'shape': 'cylinder', 'at': (0, 0.53, 0), 'radius': 0.42, 'height': 1.06}])
    c = Clay(843)
    crate(c, 0.82, (0, 0, 0), 0.0, PALEWOOD)
    star(c, (0, 0.41, 0.43), 0.2, AMBER, 0.15)
    v.proto('engradado', c, reach=130)
    v.body('engradado', 20, 'wood', [{'shape': 'box', 'at': (0, 0.41, 0), 'half': (0.41, 0.41, 0.41)}])
    for q, (m, seed) in enumerate((('cloth_red', 1), ('cloth_blue', 4), (TEAL, 6))):
        c = Clay(844 + q)
        tome(c, 0.92, 0.24, 0.68, (0, 0, 0), m)
        star(c, (0.05, 0.25, 0), 0.17, BRASS, 0.08, pitch=-math.pi / 2)
        v.proto(f'livrao_{q}', c, reach=110)
        v.body(f'livrao_{q}', 6, 'wood', [{'shape': 'box', 'at': (0, 0.12, 0), 'half': (0.47, 0.12, 0.34)}])


def rack(v):
    c = Clay(850)
    for sx in (-1.5, 1.5):
        c.rail(smooth_path([(sx, -0.15, 0), (sx * 1.03, 0.8, 0), (sx * 0.98, 1.5, 0)], 2), 0.16, 0.16, TIMBER, (0, 0, 1), 0.03)
        ball_(c, (sx * 0.98, 1.6, 0), 0.15, BRASS, 8, 5)
    for y in (0.62, 1.32):
        c.rail([(-1.72, y + 0.03, 0.04), (0, y - 0.03, 0.04), (1.72, y + 0.04, 0.04)], 0.12, 0.1, TIMBER, (0, 0, 1), 0.02)
    for q, x in enumerate((-1.05, -0.35, 0.35, 1.05)):
        with c.at(x, 1.38, 0.2, yaw=0.3 * (q - 1.5), pitch=-math.pi / 2 + 0.13, roll=0.4 * q):
            broom_shape(c, 2.5, (TIMBER, 'planks_red', INKWOOD, PALEWOOD)[q], 'thatch', ('cloth_red', 'cloth_blue', 'cloth_green', PLUM)[q])
    v.proto('vassoureiro', c, reach=130, solids=[{'shape': 'box', 'at': (0, 0.8, 0.05), 'half': (1.75, 0.8, 0.22), 'surface': 'wood'}])


def picket(v):
    c = Clay(851)
    rng = random.Random(8)
    for q in range(5):
        x = -0.8 + q * 0.4
        h = rng.uniform(0.62, 0.82)
        c.box((0.2, h, 0.06), (x, 0, 0), PALEWOOD, c=0.02, roll=rng.uniform(-0.07, 0.07))
        c.face([(x - 0.1, h - 0.01, 0.03), (x + 0.1, h - 0.01, 0.03), (x, h + 0.16, 0.03)], PALEWOOD, (0, 0, 1))
        c.face([(x - 0.1, h - 0.01, -0.03), (x + 0.1, h - 0.01, -0.03), (x, h + 0.16, -0.03)], PALEWOOD, (0, 0, -1))
    for y in (0.24, 0.54):
        c.rail([(-1.0, y, -0.05), (1.0, y + 0.02, -0.05)], 0.08, 0.05, TIMBER, (0, 0, 1), profile=FLAT)
    v.proto('cerquinha', c, reach=100, solids=[{'shape': 'box', 'at': (0, 0.4, 0), 'half': (1.0, 0.4, 0.07), 'surface': 'wood'}])


def topiary(v):
    c = Clay(852)
    c.lathe([(0.02, 0.0), (0.46, 0.0), (0.52, 0.34), (0.56, 0.4), (0.5, 0.46), (0.02, 0.44)], BLOCKS, 10)
    c.tube([(0, 0.4, 0), (0.06, 1.0, 0), (0, 1.5, 0)], 0.08, EARTH, 6)
    moon(c, (0, 2.2, 0), 0.78, LEAF, 0.36, roll=0.5)
    star(c, (0.34, 2.3, 0), 0.26, STARRY, 0.35)
    v.proto('arvore_lua', c, reach=170, solids=[{'shape': 'cylinder', 'at': (0, 0.75, 0), 'radius': 0.5, 'height': 1.5, 'surface': 'stone'}])
    c = Clay(853)
    c.lathe([(0.02, 0.0), (0.46, 0.0), (0.52, 0.34), (0.56, 0.4), (0.5, 0.46), (0.02, 0.44)], BLOCKS, 10)
    a = np.linspace(0, 3.2 * TAU, 44)
    k = np.linspace(1, 0.1, 44)
    c.tube(np.stack([np.sin(a) * 0.42 * k, 0.5 + np.linspace(0, 1.9, 44), np.cos(a) * 0.42 * k], 1), 0.05 + 0.2 * k, LEAF, 7)
    star(c, (0, 2.62, 0), 0.24, STARRY, 0.35)
    v.proto('arvore_mola', c, reach=170, solids=[{'shape': 'cylinder', 'at': (0, 0.75, 0), 'radius': 0.5, 'height': 1.5, 'surface': 'stone'}])


def more_protos(v):
    for make in (bench, cauldron, mailbox, pot, shroom, loose_things, rack, picket, topiary):
        make(v)


def seat(v, x, z, tx, tz, poses=('sit',), y=None, k=1.0):
    y = v.terrain.height(x, z) if y is None else y
    yaw = facing_to(x, z, tx, tz)
    v.place('banco_lua', (x, y, z), yaw, k)
    for q, pose in enumerate(poses):
        off = (q - (len(poses) - 1) / 2) * 0.95
        v.spot((x + math.cos(yaw) * off + math.sin(yaw) * 0.05, y, z - math.sin(yaw) * off + math.cos(yaw) * 0.05), yaw + math.pi, pose, 0.44)
