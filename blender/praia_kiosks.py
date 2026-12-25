from praia_toon import *


def seats(b, points, yaw=0.0):
    for x, y, z in points:
        b.place('banqueta', (x, y, z), b.rng.uniform(0, TAU), 1.0, b.rng.uniform(0.94, 1.08))


def fat_stool(c, top='paint_red', h=0.74):
    c.lathe([(0.2, h - 0.13), (0.25, h - 0.09), (0.25, h - 0.03), (0.19, h), (0.0, h + 0.012)], top, 10)
    c.lathe([(0.23, h - 0.17), (0.255, h - 0.13), (0.23, h - 0.1)], 'matte_white', 10)
    for i in range(3):
        a = TAU * i / 3 + 0.4
        c.log((math.cos(a) * 0.24, 0, math.sin(a) * 0.24), (math.cos(a) * 0.12, h - 0.1, math.sin(a) * 0.12), 0.045, 0.04, TIMBER, 6, 1, 0.0, lip=0)
    c.tube(arc((0, 0.26, 0), 0.19, 0, TAU, 8, 'xz')[:-1], 0.022, ROPE, 4, closed=True)


def fat_crate(c, kind, seed=0, w=0.8, d=0.56, h=0.34):
    r = random.Random(seed)
    for s in (-1, 1):
        c.beam((-w / 2, h * 0.5, s * d / 2), (w / 2, h * 0.5, s * d / 2), 0.05, h * 0.8, PLAIN, 0.015)
        c.beam((s * w / 2, h * 0.5, -d / 2), (s * w / 2, h * 0.5, d / 2), 0.05, h * 0.8, PLAIN, 0.015)
        for t in (-1, 1):
            c.beam((s * w / 2, 0, t * d / 2), (s * w / 2, h + 0.02, t * d / 2), 0.1, 0.1, TIMBER, 0.02, up=(0, 0, 1))
    c.patch([(-w / 2, h * 0.5, d / 2), (w / 2, h * 0.5, d / 2), (w / 2, h * 0.5, -d / 2), (-w / 2, h * 0.5, -d / 2)], TIMBER, dark=0.4)
    for i in range(3):
        for j in range(2):
            ball(c, (-w / 2 + w * (i + 0.5) / 3 + r.uniform(-0.02, 0.02), h * 0.8 + r.uniform(-0.02, 0.05), -d / 2 + d * (j + 0.5) / 2), 0.125, kind, 7, 0.94, 5, -0.35)


def board_sign(c, w=1.0, h=1.45):
    for s in (-1, 1):
        with c.at((0, 0, s * 0.27), pitch=-s * 0.17):
            c.slab(rounded_box(w, h - 0.2, 0.1, 2), 0.05, 'matte_black', 0.012, np.diag([float(s), 1.0, float(s)]), (0, (h + 0.2) / 2, 0), back=False, dark=-0.5)
            for x in (-1, 1):
                c.beam((x * w / 2, 0, 0), (x * w / 2, h + 0.04, 0), 0.1, 0.09, PLAIN, 0.02, up=(0, 0, 1), dark=-0.3)
            for y in (0.2, h):
                c.beam((-w / 2 - 0.06, y, 0), (w / 2 + 0.06, y, 0), 0.1, 0.1, PLAIN, 0.02, dark=-0.3)
            wave = [(-0.36 + 0.09 * i, 0.4 + 0.045 * math.sin(i * 1.57), s * 0.035) for i in range(9)]
            c.tube(wave, 0.016, 'matte_white', 3, dark=-0.9)


def props(b):
    b.model('banqueta', fat_stool, reach=120, seed=41)
    b.model('lousa', board_sign, reach=190, seed=42)
    b.model('caixote_fruta', lambda c: fat_crate(c, 'paint_yellow', 1), reach=130, seed=43)
    b.model('caixote_verde', lambda c: fat_crate(c, 'paint_green', 2), reach=130, seed=44)
    b.model('caixote_vermelho', lambda c: fat_crate(c, 'paint_red', 3), reach=130, seed=45)
    b.model('rede_a', lambda c: hammock(c, 2.7, 'cloth_red'), reach=190, seed=46)
    b.model('rede_b', lambda c: hammock(c, 2.7, 'cloth_blue'), reach=190, seed=47)
    b.model('varal_6', lambda c: bulbs(c, (-3, 0, 0), (3, 0, 0), 0.62, 0.86, 0.08), shadow=False, reach=170, seed=48)
    b.model('varal_9', lambda c: bulbs(c, (-4.5, 0, 0), (4.5, 0, 0), 0.9, 0.9, 0.08), shadow=False, reach=170, seed=49)
    b.model('bandeirolas', lambda c: bunting(c, (-4.0, 0, 0), (4.0, 0, 0), 0.8, 0.5, size=0.46), reach=190, seed=50)
    b.model('peixe_gigante', giant_fish, reach=420, seed=40)
    b.mover('varais de luz', ['varal_6', 'varal_9'], 'swing', angle=0.09, period=3.6)
    b.mover('bandeirolas', ['bandeirolas'], 'swing', angle=0.3, period=1.9)
    b.mover('redes', ['rede_a', 'rede_b'], 'swing', angle=0.14, period=3.3)


def hang(b, name, p, q, length):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    b.place(name, tuple((p + q) / 2), math.atan2(-d[2], d[0]), float(np.linalg.norm(d)) / length)


def chalk(b, at, yaw, body, color='#fff6d8', size=0.21, lift=0.98):
    x, y, z = at
    b.place('lousa', at, yaw)
    for turn in (0.0, math.pi):
        d = rotation(yaw + turn) @ np.array([0, 0, 0.27 + 0.03 - lift * math.tan(0.17)])
        b.text(body, (x + d[0], y + lift, z + d[2]), yaw + turn + math.pi, size, color, 0.17, width=0.84)


def rope_side(b, c, points, y, solid=True, step=2.6):
    for (ax, az), (bx, bz) in zip(points[:-1], points[1:]):
        l = math.hypot(bx - ax, bz - az)
        n = max(1, round(l / step))
        for i in range(1, n):
            t = i / n
            b.place('guarda', (ax + (bx - ax) * t, y, az + (bz - az) * t), 0.0, 0.92)
        for i in range(n):
            p = [(ax + (bx - ax) * t, y + 0.84, az + (bz - az) * t) for t in (i / n, (i + 1) / n)]
            for h, r in ((0.0, 0.042), (-0.38, 0.034)):
                c.tube(sag(np.add(p[0], (0, h, 0)), np.add(p[1], (0, h, 0)), 0.14, 5), r, ROPE, 5, skew=0.8)
        if solid:
            b.collider('box', ((ax + bx) / 2, y + 0.45, (az + bz) / 2), half=(0.08, 0.5, l / 2), yaw=heading(bx - ax, bz - az), surface='wood')


def coco(b):
    x, z, y = 48.0, 292.7, 5.06
    c = b.clay('quiosque coco', 51)
    deckle(b, c, x - 4.8, x + 4.8, 287.06, 298.0, y, SNOWY)
    r = 2.05
    n = 12
    for i in range(n):
        if i in (4, 5):
            continue
        a0, a1 = TAU * i / n + 0.2, TAU * (i + 1) / n + 0.2
        p, q = np.array([x + math.cos(a0) * r, y, z + math.sin(a0) * r]), np.array([x + math.cos(a1) * r, y, z + math.sin(a1) * r])
        d = unit(p - q)
        out = np.cross(d, (0, 1, 0))
        w = float(np.linalg.norm(p - q))
        basis = np.stack([d, (0, 1, 0), out], 1)
        panel(c, [(-w / 2, 0), (w / 2, 0), (w / 2, 1.04), (-w / 2, 1.04)], 'planks_green' if i % 2 else SNOWY, basis, (p + q) / 2, dark=-0.62)
        c.beam(q + out * 0.05 + (0, 0.1, 0), p + out * 0.05 + (0, 0.1, 0), 0.16, 0.22, PLAIN, 0.05, dark=-0.3)
    ring = [(x + math.cos(a) * (r + 0.13), y + 1.1, z + math.sin(a) * (r + 0.13)) for a in np.linspace(TAU * 6 / n + 0.12, TAU * 16 / n + 0.28, 15)]
    c.path_beam(ring, 0.6, 0.18, PLAIN, 0.055, dark=-0.3)
    for i in range(6):
        a = TAU * (i + 0.5) / 6
        pillar(c, (x + math.cos(a) * 2.95, y - 0.1, z + math.sin(a) * 2.95), (x + math.cos(a) * 2.55, y + 2.75, z + math.sin(a) * 2.55), 0.19, 'planks_green', ((0.14, 0.3),))
    hat(c, (x, y, z), 4.4, 2.35, 4.75, layers=2, n=32, tip=0.42, crown=0.4, seed=2)
    hat(c, (x, y, z), 2.45, 4.5, 6.25, layers=2, n=20, tip=0.36, crown=0.24, seed=3, steep=1.5)
    c.tube([(x + math.cos(a) * 1.62, y + 4.72, z + math.sin(a) * 1.62) for a in np.linspace(0, TAU, 13)[:-1]], 0.13, ROPE, 6, closed=True, skew=0.8)
    with c.at((x, y + 7.05, z), yaw=2.6, roll=0.08):
        giant_coco(c, 1.2)
    c.lathe([(0.32, y), (0.36, y + 0.9), (0.78, y + 1.0), (0.8, y + 1.08), (0.0, y + 1.1)], PLAIN, 11, (x, 0, z))
    q = random.Random(4)
    for i in range(7):
        a, d = TAU * i / 6, 0.4 if i < 6 else 0.0
        ball(c, (x + math.cos(a) * d, y + (1.26 if i < 6 else 1.5), z + math.sin(a) * d), 0.19, 'paint_green', 8, 1.05, 5, -0.3)
    for i, a in enumerate((-2.75, -2.05, -1.45, -0.8, 0.1, 0.95)):
        px, pz = x + math.cos(a) * (r + 0.1), z + math.sin(a) * (r + 0.1)
        c.lathe([(0.05, y + 1.19), (0.15, y + 1.25), (0.17, y + 1.37), (0.13, y + 1.48)], 'paint_green', 8, (px, 0, pz), dark=-0.4)
        c.lathe([(0.13, y + 1.47), (0.1, y + 1.5), (0.0, y + 1.49)], 'matte_white', 8, (px, 0, pz), dark=-0.7)
        c.tube([(px, y + 1.45, pz), (px + q.uniform(-0.1, 0.1), y + 1.74, pz + 0.06)], 0.022, 'paint_red', 5, dark=-0.4)
    b.collider('cylinder', (x, y + 0.55, z), radius=2.3, height=1.1, surface='wood')
    ring = [(x + math.cos(a) * 3.2, y, z + math.sin(a) * 3.2) for a in (-2.6, -1.95, -1.3, -0.65, 0.0, 0.75)]
    seats(b, ring)
    for i in (1, 2, 4):
        px, _, pz = ring[i]
        b.spot((px, y, pz), math.atan2(-(x - px), -(z - pz)), 'sit', 0.74)
    b.spot((x, y, z - 1.0), 0.0, 'talk')
    plaque(b, c, 'COCONUT||COCO GELADO', (x, y + 3.3, z - 3.72), 0.0, 3.9, 0.82, 0.56, 'planks_green')
    for s in (-1, 1):
        c.beam((x + s * 1.35, y + 2.75, z - 3.45), (x + s * 1.35, y + 3.55, z - 3.6), 0.14, 0.14, TIMBER, 0.02, up=(0, 0, 1))
    chalk(b, (x - 3.7, y, z - 4.7), 0.25, 'ICE\nCOLD||BEM\nGELADO')
    for i, (px, pz) in enumerate(((x + 3.6, z - 4.6), (x + 4.1, z - 3.6), (x + 3.9, z + 4.4))):
        b.place(('caixote_verde', 'caixote_fruta', 'caixote_verde')[i], (px, y + 0.01, pz), b.rng.uniform(-0.4, 0.4), 1.1)
    poles = []
    for px, pz in ((x - 4.6, 287.3), (x + 4.6, 287.3), (x - 4.6, 297.7), (x + 4.6, 297.7)):
        pillar(c, (px, y, pz), (px, y + 3.5, pz), 0.15, 'planks_yellow', ((0.2, 0.42),), 0.9)
        ball(c, (px, y + 3.62, pz), 0.22, 'paint_yellow', 9, 0.95, 5, -0.4)
        poles.append((px, y + 3.4, pz))
    for i, j in ((0, 1), (0, 2), (1, 3), (2, 3)):
        hang(b, 'varal_9', poles[i], poles[j], 9)
    rope_side(b, c, [(x + 4.6, 287.3), (x + 4.6, 297.7), (x - 4.6, 297.7), (x - 4.6, 287.3)], y)
    b.point('sound', (x, y + 1, z), kind='cafe', radius=18)


def frame_beams(c, x, y, z, w, d, high, m=TIMBER, curls=0.0):
    for s in (-1, 1):
        c.path_beam([(x + s * w, y + high - 0.03, z - d - 0.5), (x + s * w, y + high + 0.1, z), (x + s * w, y + high - 0.03, z + d + 0.5)], 0.28, 0.32, m, 0.07)
        c.beam((x - w - 0.4, y + high + 0.22, z + s * d), (x + w + 0.4, y + high + 0.22, z + s * d), 0.24, 0.26, m, 0.06)
        if curls:
            for sz in (-1, 1):
                horn(c, (x + s * w, y + high - 0.03, z + sz * (d + 0.5)), (0, 0.1, sz), (0, 1, 0), curls, 0.26, 0.28, m, 380, 10)


def sucos(b):
    x, z, y = -46.5, 293.6, 5.5
    c = b.clay('quiosque sucos', 52)
    deckle(b, c, x - 5.6, x + 5.6, 289.6, 298.2, y, 'planks_red')
    gangway(b, c, x, 286.8, 5.05, 289.55, y, 1.8, 'planks_red')
    with c.at((x, y, z), yaw=math.pi):
        counter(c, 5.4, 2.8, 'planks_yellow', wave=SNOWY)
        shelf(c, 4.4, (1.72, 2.26), -0.5, 7, 6, 2.75)
        for i, px in enumerate((-2.2, -1.1, 0.2, 1.3, 2.3)):
            drink(c, (px, 1.18, 1.52 + 0.06 * (i % 2)), ('paint_yellow', 'paint_red', 'paint_green')[i % 3])
        for i, m in enumerate(('paint_yellow', 'paint_red', 'paint_yellow')):
            ball(c, (-1.72 + i * 0.24, 1.3 + (0.17 if i == 1 else 0), 1.5), 0.135, m, 8, 0.95, 5, -0.4)
    for sx in (-1, 1):
        for sz in (-1, 1):
            pillar(c, (x + sx * 3.95, y - 0.1, z + sz * 2.45), (x + sx * 3.5, y + 2.75, z + sz * 2.0), 0.21, 'planks_red', ((0.14, 0.32),))
    frame_beams(c, x, y, z, 3.5, 2.05, 2.75, curls=0.5)
    hat(c, (x, y, z), 3.25, 2.55, 5.5, 3.0, 2.0, 3, 38, 0.44, 0.36, 0.7, 0.2, corner=2.7, seed=9, ridge=0.7, horns=1.2)
    with c.at((x, y + 5.62, z), roll=-0.06):
        giant_pineapple(c, 0.9, 2.0)
    plaque(b, c, 'JUICE||SUCOS', (x, y + 3.55, z - 2.72), 0.0, 3.4, 0.98, 0.78, 'planks_red')
    spots = [(x - 2.0, y, z - 2.35), (x - 0.7, y, z - 2.4), (x + 0.6, y, z - 2.35), (x + 1.9, y, z - 2.4), (x - 1.2, y, z + 2.4), (x + 1.2, y, z + 2.4)]
    seats(b, spots)
    b.spot(spots[1], math.pi, 'sit', 0.74)
    b.spot(spots[2], math.pi, 'sit', 0.74)
    b.spot((x + 0.1, y, z - 0.6), 0.0, 'talk')
    b.collider('box', (x, y + 0.55, z), half=(3.0, 0.55, 1.75), surface='wood')
    for i, (dx, dz, n) in enumerate(((-3.6, -3.4, 'caixote_fruta'), (-3.55, -2.6, 'caixote_vermelho'), (-2.6, -3.45, 'caixote_verde'), (3.5, -3.35, 'caixote_vermelho'))):
        b.place(n, (x + dx, y + 0.01, z + dz), b.rng.uniform(-0.25, 0.25), 1.1)
    b.place('caixote_fruta', (x - 3.2, y + 0.42, z - 3.0), 0.2, 1.0)
    chalk(b, (x + 4.5, y, z - 3.4), -0.3, 'FRUIT\nOF THE DAY||FRUTA\nDO DIA', size=0.19)
    for sx, name in ((-1, 'rede_a'), (1, 'rede_b')):
        px = x + sx * 5.3
        for dz in (0.35, 4.0):
            pillar(c, (px, y, z + dz), (px, y + 2.2, z + dz), 0.14, 'planks_blue' if sx > 0 else 'planks_red', ((0.2, 0.42),), 0.74)
            ball(c, (px, y + 2.3, z + dz), 0.19, 'paint_yellow', 8, 0.95, 5)
        hang(b, name, (px, y + 1.6, z + 0.45), (px, y + 1.6, z + 3.9), 2.7 * 1.24)
    b.spot((x + 5.3, y + 0.77, z + 2.2), 0.0, 'lie')
    hang(b, 'varal_9', (x - 5.3, y + 2.2, z + 0.35), (x - 5.3, y + 2.2, z + 4.0), 9)
    b.point('sound', (x, y + 1, z), kind='cafe', radius=16)


def barco(b):
    x, z, y = -6.7, 293.8, 5.62
    c = b.clay('quiosque barco', 53)
    deckle(b, c, x - 4.9, x + 4.9, 289.75, 298.0, y, 'planks_blue')
    gangway(b, c, x, 286.8, 5.05, 289.7, y, 1.8, 'planks_blue')
    for sx in (-1, 1):
        for sz in (-1, 1):
            a = np.array([x + sx * 3.5, y - 0.1, z + sz * 2.1])
            t = np.array([x + sx * 3.1, y + 2.8, z + sz * 1.35])
            pillar(c, a, t, 0.22, 'planks_blue', ((0.14, 0.32),))
    frame_beams(c, x, y, z, 3.1, 1.4, 2.8, curls=0.45)
    flip = rotation(0, 0, math.pi) @ rotation(math.pi / 2)
    with c.at((x, y + 4.8, z), basis=flip):
        hull(c, 10.6, 4.5, 1.66, 5, SNOWY, SNOWY, TIMBER, 14, 0.7, True, 'paint_blue')
    with c.at((x, y + 4.84, z), yaw=2.5):
        giant_cup(c, 0.95)
    b.point('smoke', (x, y + 6.3, z), size=0.3)
    with c.at((x, y, z), yaw=math.pi):
        counter(c, 4.8, 2.5, 'planks_striped')
        shelf(c, 3.8, (1.72, 2.26), -0.45, 13, 5, 2.7)
        with c.at((0, 0, 1.6)):
            awning(c, 6.2, 1.25, 2.98, 2.5, 10, ('cloth_blue', CREAM), 0.36)
        for i, px in enumerate((-1.9, -0.8, 1.0, 1.9)):
            c.lathe([(0.12, 1.18), (0.13, 1.2), (0.09, 1.22), (0.115, 1.36), (0.095, 1.36), (0.0, 1.33)], 'matte_white', 8, (px, 0, 1.45), dark=-0.6)
        c.block((0.7, 0.62, 0.5), 'paint_red', 0.09, 0.0, (0.1, 1.48, 1.3))
        c.lathe([(0.2, 1.79), (0.2, 1.84), (0.07, 1.95), (0.0, 1.96)], 'matte_white', 9, (0.1, 0, 1.3))
    b.collider('box', (x, y + 0.55, z), half=(2.7, 0.55, 1.6), surface='wood')
    spots = [(x - 1.8, y, z - 2.25), (x - 0.5, y, z - 2.3), (x + 0.8, y, z - 2.25), (x + 1.95, y, z - 2.3), (x - 1.0, y, z + 2.2), (x + 1.2, y, z + 2.2)]
    seats(b, spots)
    b.spot(spots[0], math.pi, 'sit', 0.74)
    b.spot(spots[4], 0.0, 'sit', 0.74)
    b.spot((x, y, z - 0.55), 0.0, 'idle')
    plaque(b, c, 'COFFEE||CAFÉ', (x, y + 3.62, z - 2.36), 0.0, 3.0, 0.98, 0.78, 'planks_blue')
    chalk(b, (x + 4.0, y, z - 3.3), -0.25, 'FRESH\nBREW||FEITO\nNA HORA')
    for s in (-1, 1):
        with c.at((x + s * 3.36, y + 1.72, z - 2.12), yaw=math.pi):
            ring_buoy(c, 0.46, 0.12)
    hang(b, 'varal_6', (x - 3.1, y + 2.7, z + 1.95), (x + 3.1, y + 2.7, z + 1.95), 6)


def escola(b):
    x, z, y = 94.5, 292.8, 5.06
    c = b.clay('escola de surf', 54)
    deckle(b, c, x - 5.0, x + 5.0, 287.06, 298.6, y, SNOWY)
    half, rise, long = 3.7, 6.5, 7.6
    front = z + 0.8 - long / 2
    with c.at((x, y, z + 0.8)):
        height = shell(c, half, rise, 0.0, long, 'planks_blue', 8, 0.5, 0.2, 1.45, 0.12, PALE, SNOWY)
        for s in (-1, 1):
            barge(c, half, height, s * (long / 2 + 0.05), 0.2, 0.42, TIMBER, 0.6, 0.36)
        c.path_beam([(0, height(0, q) + 0.1, q) for q in np.linspace(-long / 2 - 0.1, long / 2 + 0.1, 7)], 0.44, 0.3, TIMBER, 0.08)
        zf = -long / 2 + 0.85
        inner = lambda q: height(min(1.0, abs(q) / half), 0) - 0.08
        xs = np.linspace(-1.9, 1.9, 9)
        panel(c, [(-xq, 2.5) for xq in (-1.9, 1.9)] + [(-xq, max(2.55, inner(xq))) for xq in xs[::-1]], SNOWY, rotation(math.pi), (0, 0, zf), dark=-0.7)
        panel(c, [(-1.9, 2.5), (1.9, 2.5)] + [(xq, max(2.55, inner(xq))) for xq in xs[::-1]], SNOWY, None, (0, 0, zf + 0.06), dark=-0.3)
        c.beam((-2.35, 2.46, zf), (2.35, 2.46, zf), 0.26, 0.34, TIMBER, 0.07)
        for s in (-1, 1):
            pillar(c, (s * 1.75, 0, zf), (s * 1.7, 2.4, zf), 0.17, 'planks_blue', ((0.16, 0.4),), 0.85)
        for q in (-1.6, 1.0, 3.2):
            c.beam((-half * 0.5, 2.6, q), (half * 0.5, 2.6, q), 0.16, 0.24, TIMBER, 0.04)
        for i, art in enumerate(('sol', 'coral', 'mar', 'noite')):
            with c.at((-1.35 + i * 0.9, 0.06, 2.9), yaw=math.pi, pitch=-0.13, roll=0.04 * (i % 2)):
                surfboard(c, 2.5, 0.72, 0.1, art, 5, 0.36, 0.03, 'matte_black', None, False)
        c.log((-2.0, 1.7, 3.05), (2.0, 1.7, 3.05), 0.09, 0.09, TIMBER, 7)
        for s in (-1, 1):
            with c.at((s * 2.72, 0, zf - 0.6), yaw=math.pi, pitch=-0.1, roll=s * 0.05):
                surfboard(c, 3.1, 0.82, 0.12, 'coral' if s < 0 else 'sol', 6, 0.36, 0.04, 'matte_black', None, False)
        with c.at((0, 3.5, zf - 0.12), yaw=math.pi):
            surfboard(c, 2.2, 0.66, 0.1, 'coral', 6, 0.36, 0.02, 'matte_black', None, False)
    plaque(b, c, 'SURF SCHOOL||ESCOLA DE SURF', (x, y + 2.86, front - 0.34), 0.0, 3.7, 0.8, 0.5, 'planks_red')
    for s in (-1, 1):
        b.collider('box', (x + s * 2.85, y + 1.5, z + 0.8), half=(0.12, 1.9, long / 2 - 0.2), roll=s * 0.42, surface='wood')
    chalk(b, (x - 3.7, y, z - 4.6), 0.3, 'WAVES\nTODAY||HOJE\nTEM ONDA', size=0.2)
    rope_side(b, c, [(x + 4.9, 287.3), (x + 4.9, 298.4), (x + 1.8, 298.4)], y)
    rope_side(b, c, [(x - 1.8, 298.4), (x - 4.9, 298.4), (x - 4.9, 287.3)], y)
    slope(b, c, (x, y, 298.6), 3.4, 6.4)
    for dx, yaw, pose in ((-1.0, 2.3, 'talk'), (0.1, -2.5, 'listen'), (-0.9, 0.6, 'idle')):
        b.spot((x + dx - 1.6, y, z - 4.4 + (0.9 if pose == 'idle' else 0)), yaw, pose)


def slope(b, c, at, width, length):
    x, y, z = at
    end = b.highest(x, z + length, 0.8) + 0.02
    gangway(b, c, x, z, y, z + length, end, width / 2)
    for s in (-1, 1):
        q = z + length * 0.42
        g = b.ground(x, q)
        if y + (end - y) * 0.42 - g > 0.5:
            c.log((x + s * (width / 2 - 0.1), g - 0.4, q), (x + s * (width / 2 - 0.1), y + (end - y) * 0.42 - 0.2, q), 0.18, 0.16, TIMBER, 8, 1)


def brasa(b):
    x, z, y = -103.4, 291.0, 5.12
    c = b.clay('quiosque brasa', 55)
    deckle(b, c, x - 3.7, x + 3.7, 287.1, 295.6, y, 'planks_red')
    oven = (x + 0.2, z + 1.9)
    c.lathe([(1.2, y - 0.1), (1.24, y + 0.3), (1.12, y + 0.9), (1.16, y + 1.05), (1.1, y + 1.14), (0.8, y + 1.14), (0.7, y + 1.0), (0.0, y + 0.98)], 'stone_wall', 14, (oven[0], 0, oven[1]))
    for i in range(6):
        c.beam((oven[0] - 0.5 + i * 0.2, y + 1.2, oven[1] - 0.8), (oven[0] - 0.5 + i * 0.2, y + 1.2, oven[1] + 0.8), 0.05, 0.05, IRON, 0.0)
    for i in range(5):
        c.log((oven[0] - 0.44 + 0.22 * i, y + 1.3, oven[1] - 0.5 + 0.06 * (i % 2)), (oven[0] - 0.44 + 0.22 * i, y + 1.3, oven[1] + 0.42), 0.075, 0.075, 'paint_red' if i % 2 else BRIGHT, 6, 1, 0.02)
    b.point('fire', (oven[0], y + 1.12, oven[1]), size=0.4)
    b.point('smoke', (oven[0], y + 7.3, oven[1]), size=0.9)
    c.lathe([(1.2, y + 2.35), (1.1, y + 2.5), (0.5, y + 3.4), (0.44, y + 3.5), (0.46, y + 6.5), (0.62, y + 6.56), (0.62, y + 6.86), (0.46, y + 6.88), (0.4, y + 6.7)], 'roof_clay', 12, (oven[0], 0, oven[1]))
    for sx in (-1, 1):
        pillar(c, (x + sx * 3.25, y - 0.1, z - 2.7), (x + sx * 2.9, y + 2.8, z - 2.1), 0.2, 'planks_red', ((0.14, 0.32),))
        pillar(c, (x + sx * 3.25, y - 0.1, z + 4.0), (x + sx * 2.9, y + 2.4, z + 3.4), 0.2, 'planks_red', ((0.14, 0.32),))
    c.path_beam([(x - 3.7, y + 2.98, z - 2.1), (x, y + 2.84, z - 2.1), (x + 3.7, y + 2.98, z - 2.1)], 0.3, 0.34, TIMBER, 0.08)
    c.beam((x - 3.4, y + 2.46, z + 3.4), (x + 3.4, y + 2.46, z + 3.4), 0.26, 0.28, TIMBER, 0.06)
    for s in (-1, 1):
        horn(c, (x + s * 3.7, y + 2.98, z - 2.1), (s, 0.2, 0), (0, 1, 0), 0.8, 0.28, 0.32, TIMBER, 400, 12)
    hat(c, (x, y, z + 0.6), 3.7, 2.45, 5.0, 1.4, 1.2, 3, 34, 0.42, 0.36, 0.5, 0.2, corner=3.0, seed=14, ridge=0.66)
    for s in (-1, 1):
        c.log((x + s * 2.0, y + 4.4, z + 0.3), (x + s * 2.05, y + 6.55, z + 0.3), 0.14, 0.11, TIMBER, 8, 1)
        for q in (-1, 1):
            c.log((x + s * 2.05, y + 6.45, z + 0.3), (x + s * 2.05, y + 6.95, z + 0.3 + q * 0.26), 0.09, 0.07, TIMBER, 7, 1)
    b.mover('peixe no espeto', ['peixe_gigante'], 'spin', at=(x, y + 6.72, z + 0.3), yaw=0, axis='x', speed=0.7)
    with c.at((x, y, z - 1.5), yaw=math.pi):
        counter(c, 4.6, 0.9, 'planks_striped')
        for i, px in enumerate((-1.8, -0.7, 0.9, 1.9)):
            (drink if i % 2 else jar)(c, (px, 1.18, 0.55), m=('paint_red', 'paint_yellow')[i % 2])
        c.lathe([(0.0, 1.18), (0.34, 1.2), (0.4, 1.26), (0.0, 1.24)], 'matte_white', 11, (0.1, 0, 0.55), dark=-0.6)
        for i in range(3):
            ball(c, (-0.05 + i * 0.16, 1.33, 0.55), 0.1, BRIGHT, 7, 0.8, 5, -0.3)
    plaque(b, c, 'GRILL||NA BRASA', (x, y + 3.55, z - 2.42), 0.0, 3.3, 0.94, 0.72, 'planks_red')
    b.collider('box', (x, y + 0.55, z - 1.5), half=(2.55, 0.55, 0.85), surface='wood')
    b.collider('cylinder', (oven[0], y + 0.6, oven[1]), radius=1.2, height=1.2)
    spots = [(x - 1.4, y, z - 2.85), (x - 0.1, y, z - 2.9), (x + 1.2, y, z - 2.85)]
    seats(b, spots)
    b.spot(spots[0], math.pi, 'sit', 0.74)
    b.spot((oven[0] - 0.1, y, oven[1] - 1.5), math.pi, 'idle')
    chalk(b, (x + 3.0, y, z - 3.3), -0.2, 'CATCH OF\nTHE DAY||PEIXE\nDO DIA', size=0.19)
    hang(b, 'varal_6', (x - 2.9, y + 2.62, z - 2.35), (x + 2.9, y + 2.62, z - 2.35), 6)
    for i in range(3):
        with c.at((x - 2.6 + i * 0.7, y, z + 3.4), yaw=i * 1.3):
            barrel(c, 0.36, 0.86, 'planks_red' if i == 1 else BRIGHT, sides=10)


def cart(b, walk):
    (x, y, z), yaw = walk.place(31.0, -HALF + 1.55)
    c = b.clay('carrinho de sorvete', 56)
    with c.at((x, y, z), yaw=yaw + math.pi / 2):
        c.block((2.0, 0.9, 1.0), SNOWY, 0.1, 0.0, (0, 0.88, 0), dark=-0.6)
        for s in (-1, 1):
            r = np.eye(3) if s > 0 else rotation(math.pi)
            scallops(c, (-1.0 * s, 1.32, s * 0.51), (1.0 * s, 1.32, s * 0.51), 0.34, ('cloth_red', CREAM), 8, r)
        c.beam((-1.12, 1.4, 0), (1.12, 1.4, 0), 1.24, 0.14, PLAIN, 0.05, dark=-0.3)
        for sx in (-0.66, 0.66):
            for sz in (-1, 1):
                ring = [(sx + math.cos(a) * 0.42, 0.44 + math.sin(a) * 0.42, sz * 0.62) for a in np.linspace(0, TAU, 13)[:-1]]
                c.tube(ring, 0.075, 'paint_red', 6, closed=True)
                for k in range(3):
                    a = math.pi * k / 3
                    c.beam((sx + math.cos(a) * 0.4, 0.44 + math.sin(a) * 0.4, sz * 0.62), (sx - math.cos(a) * 0.4, 0.44 - math.sin(a) * 0.4, sz * 0.62), 0.07, 0.05, 'matte_white', 0.0, up=(0, 0, 1), ends=False)
                disc(c, (sx, 0.44, sz * 0.68), (0, 0, sz), 0.12, 'paint_yellow', 9, 0.07)
        for sx in (-0.98, 0.98):
            for sz in (-0.5, 0.5):
                c.log((sx, 1.42, sz), (sx, 2.78, sz), 0.055, 0.05, SNOWY, 6)
        for s in (-1, 1):
            with c.at((0, 0, 0), yaw=0 if s > 0 else math.pi):
                awning(c, 2.5, 0.86, 3.2, 2.76, 6, ('cloth_red', CREAM), 0.3)
        for i, m in enumerate(('paint_red', 'matte_white', 'paint_yellow', 'terracotta')):
            px = -0.66 + i * 0.44
            c.lathe([(0.0, 1.46), (0.1, 1.82), (0.0, 1.8)], PLAIN, 8, (px, 0, 0.28))
            ball(c, (px, 1.92, 0.28), 0.14, m, 8, 0.95, 5, -0.4)
        with c.at((0, 3.12, 0)):
            giant_cone(c, 0.46)
        c.tube([(-1.0, 1.2, -0.5), (-1.5, 1.26, -0.46), (-1.58, 1.26, 0), (-1.5, 1.26, 0.46), (-1.0, 1.2, 0.5)], 0.045, 'paint_yellow', 6)
    b.collider('box', (x, y + 1.3, z), half=(1.1, 1.3, 0.68), yaw=yaw + math.pi / 2, surface='wood')
    n = rotation(yaw + math.pi / 2)[:, 2]
    for s in (-1, 1):
        b.text('ICE CREAM||SORVETE', (x + n[0] * s * 0.53, y + 0.78, z + n[2] * s * 0.53), yaw + math.pi / 2 + (math.pi if s > 0 else 0), 0.27, INKED_TEXT, width=1.7)
    b.spot((x + 0.1, y, z - 1.25), math.pi, 'talk')
    b.spot((x - 0.4, y, z + 1.5), 0.1, 'photo')
    b.spot((x + 0.75, y, z + 1.55), 0.35, 'listen')


def stage(b):
    x, z, y = -70.0, 303.0, 4.98
    c = b.clay('palco', 57)
    w, d = 9.4, 6.2
    deckle(b, c, x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, SNOWY)
    low = min(b.ground(px, z - d / 2) for px in np.linspace(x - w / 2, x + w / 2, 6)) - 0.2
    for i in range(12):
        x0, x1 = x - w / 2 + w * i / 12, x - w / 2 + w * (i + 1) / 12
        panel(c, [(-x1, low), (-x0, low), (-x0, y - 0.3), (-x1, y - 0.3)], ('planks_red', SNOWY, 'planks_yellow', SNOWY)[i % 4], rotation(math.pi), (0, 0, z - d / 2 + 0.02), dark=-0.55)
    bow = lambda a, k, dz: np.array([x + math.cos(a) * 5.0 * k, y - 0.2 + math.sin(a) * 7.0 * k * (1 + 0.12 * math.sin(a)), z + d / 2 - 0.5 - 0.9 * math.sin(a) + dz])
    arch = [bow(a, 1.0, 0) for a in np.linspace(0, math.pi, 17)]
    c.path_beam(arch, 0.62, 0.5, TIMBER, 0.12, up=(0, 0, 1), width_at=lambda t: 1.15 - 0.3 * math.sin(math.pi * t))
    c.path_beam([bow(a, 0.86, 0.05) for a in np.linspace(0, math.pi, 17)], 0.3, 0.3, 'planks_red', 0.07, up=(0, 0, 1))
    for i in range(1, 16):
        p = bow(math.pi * i / 16, 0.94, -0.26)
        ball(c, tuple(p), 0.17, 'bulb_warm', 8, 1.0, 5, -1.0)
    for s in (-1, 1):
        horn(c, arch[8] + (s * 0.2, 0.25, 0), (s, 0.7, 0), (0, 1, 0), 1.35, 0.42, 0.42, TIMBER, 420, 14)
        horn(c, arch[0 if s > 0 else 16] + (s * 0.1, 0.4, -0.1), (s, 0.15, 0), (0, 1, 0), 0.95, 0.42, 0.4, TIMBER, 400, 12)
    rays = 13
    for i in range(rays):
        a0, a1 = math.pi * i / rays, math.pi * (i + 1) / rays
        m = ('paint_yellow', 'cloth_red', CREAM)[i % 3]
        rows = []
        for t in (0.0, 0.5, 1.0):
            row = []
            for a in (a0, a1):
                px, py = math.cos(a) * 4.2, math.sin(a) * 5.95 * (1 + 0.12 * math.sin(a))
                row.append((x + px * t, y + 0.1 + py * t, z + d / 2 - 0.25 - 0.75 * t - 0.2 * math.sin(math.pi * t)))
            rows.append(row)
        g = np.array(rows)
        c.sheet(g, m, flip=True, dark=np.full((3, 2), -0.55))
        c.sheet(g + (0, 0, 0.03), m, dark=np.full((3, 2), 0.1))
    with c.at((x, y + 0.1, z + 1.4)):
        kit_drums(c)
    for s in (-1, 1):
        with c.at((x + s * 3.7, y, z - 1.7), yaw=math.pi + s * 0.3):
            speaker(c)
        with c.at((x + s * 1.5, y, z - 2.0), yaw=math.pi):
            c.block((0.8, 0.36, 0.5), 'planks_red', 0.08, 0.0, (0, 0.2, 0), rotation(0, -0.4))
        b.collider('box', (x + s * 3.7, y + 0.95, z - 1.7), half=(0.6, 1.0, 0.5), surface='wood')
        torch(b, c, (x + s * 5.6, b.ground(x + s * 5.6, z - 3.4), z - 3.4), 2.1)
    for dx, dz in ((-1.9, -1.5), (1.4, -1.7)):
        c.lathe([(0.2, y), (0.18, y + 0.05), (0.03, y + 0.09), (0.024, y + 1.4), (0.0, y + 1.42)], IRON, 8, (x + dx, 0, z + dz))
        ball(c, (x + dx, y + 1.48, z + dz), 0.08, 'metal_black', 7, 1.1, 5)
    with c.at((x - 1.9, y + 1.0, z - 1.05), yaw=math.pi, roll=0.5):
        guitar(c)
    b.spot((x - 1.9, y, z - 1.0), 0.05, 'dance')
    b.spot((x + 1.4, y, z - 1.2), -0.05, 'cheer')
    b.spot((x, y, z + 2.0), 0.0, 'clap')
    b.point('sound', (x, y + 1.5, z - 1), kind='music', radius=46)
    crowd = [(-4.2, -7.6, 'dance'), (-3.1, -6.2, 'clap'), (-1.6, -7.4, 'dance'), (-0.3, -5.8, 'cheer'), (1.0, -7.9, 'dance'), (2.2, -6.3, 'dance'), (3.6, -7.5, 'clap'), (0.4, -9.4, 'photo')]
    for dx, dz, pose in crowd:
        px, pz = x + dx, z + dz
        b.spot((px, b.ground(px, pz), pz), math.atan2(-(x - px) * 0.5, -(z - pz)), pose)
    p = [(x - 6.2, y + 3.0, z - 7.4), (x + 6.2, y + 3.0, z - 7.4)]
    for q in p:
        g = b.ground(q[0], q[2])
        pillar(c, (q[0], g - 0.4, q[2]), (q[0], q[1], q[2]), 0.18, 'planks_yellow', ((0.24, 0.42),), 0.88)
        ball(c, (q[0], q[1] + 0.1, q[2]), 0.25, 'paint_red', 9, 0.95, 5)
        b.collider('cylinder', (q[0], g + 1.2, q[2]), radius=0.24, height=2.4, surface='wood')
        side = 1 if q[0] > x else -1
        hang(b, 'varal_9', (q[0], q[1] - 0.2, q[2]), tuple(arch[2 if side > 0 else 14] + (0, 1.0, 0)), 9)
    hang(b, 'bandeirolas', (p[0][0], p[0][1] - 0.15, p[0][2]), (p[1][0], p[1][1] - 0.15, p[1][2]), 8)


def torch(b, c, at, h=1.9, size=0.35):
    x, y, z = at
    c.log((x, y - 0.4, z), (x, y + h, z), 0.12, 0.09, TIMBER, 8)
    c.lathe([(0.08, y + h - 0.2), (0.2, y + h + 0.05), (0.26, y + h + 0.3), (0.2, y + h + 0.31), (0.07, y + h + 0.14)], 'metal_gold', 9, (x, 0, z))
    c.lashing((x, y + h - 0.32, z), (0, 1, 0.001), 0.22, 0.22, 4, 0.034, up=(0, 0, 1))
    b.point('fire', (x, y + h + 0.22, z), size=size)


def speaker(c):
    c.block((1.16, 2.0, 0.9), 'cloth_black', 0.12, 0.0, (0, 1.0, 0))
    for y, r in ((0.6, 0.42), (1.42, 0.32)):
        disc(c, (0, y, 0.45), (0, 0, 1), r + 0.06, 'paint_yellow', 14, 0.07)
        disc(c, (0, y, 0.48), (0, 0, 1), r * 0.92, 'matte_black', 14, 0.05)
        ball(c, (0, y, 0.48), r * 0.42, 'matte_white', 9, 0.8, 4)


def kit_drums(c):
    for x, y, z, r, h, m in ((0, 0.42, 0, 0.44, 0.5, 'paint_red'), (-0.58, 0.72, -0.1, 0.25, 0.3, 'paint_yellow'), (0.05, 1.05, -0.05, 0.2, 0.26, 'paint_blue'), (0.62, 0.5, 0.1, 0.32, 0.46, 'paint_yellow')):
        if y == 0.42:
            with c.at((x, 0.46, z), pitch=math.pi / 2):
                c.lathe([(r * 0.96, -h / 2), (r, -h / 2 + 0.02), (r, h / 2 - 0.02), (r * 0.96, h / 2)], m, 12)
                c.lathe([(r * 0.93, -h / 2 - 0.005), (0.0, -h / 2 - 0.006)], 'matte_white', 12)
        else:
            c.lathe([(r * 0.96, y - h / 2), (r, y - h / 2 + 0.02), (r, y + h / 2 - 0.02)], m, 10, (x, 0, z))
            c.lathe([(r * 1.05, y + h / 2 - 0.04), (r * 1.05, y + h / 2), (0.0, y + h / 2 + 0.004)], 'matte_white', 10, (x, 0, z))
    for x, y, z in ((-0.85, 1.25, 0.15), (0.88, 1.32, 0.1)):
        c.log((x, 0, z), (x, y, z), 0.025, 0.02, 'metal_brushed', 5)
        c.lathe([(0.38, y), (0.1, y + 0.05), (0.0, y + 0.07)], 'metal_gold', 11, (x, 0, z))


def guitar(c):
    c.slab([(-0.2, -0.3), (0.0, -0.35), (0.2, -0.3), (0.25, -0.1), (0.15, 0.05), (0.17, 0.2), (0.08, 0.28), (-0.08, 0.28), (-0.17, 0.2), (-0.15, 0.05), (-0.25, -0.1)], 0.13, 'paint_red', 0.03)
    c.beam((0, 0.24, 0.04), (0, 0.92, 0.04), 0.075, 0.05, TIMBER, 0.01)
    disc(c, (0, 0.03, 0.066), (0, 0, 1), 0.07, 'matte_black', 9, 0.005)


def build(b, walk):
    props(b)
    coco(b)
    sucos(b)
    barco(b)
    escola(b)
    brasa(b)
    cart(b, walk)
    stage(b)
