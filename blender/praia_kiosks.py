from praia_boards import *


def terrace(b, c, x0, x1, z0, z1, y, bridge=True, seed=0, rail=()):
    r = random.Random(seed)
    cx, cz, w, d = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    z = z0
    while z < z1 - 0.05:
        k = min(r.uniform(0.22, 0.3), z1 - z)
        plank(c, (x0 - r.uniform(0, 0.08), y, z + k / 2), (x1 + r.uniform(0, 0.08), y, z + k / 2), (0, 0, 1), k - 0.016, PALE, 0.08, dark=r.uniform(0, 0.28))
        z += k
    for x in (x0 + 0.08, x1 - 0.08):
        c.beam((x, y - 0.22, z0), (x, y - 0.22, z1), 0.18, 0.28, TIMBER, 0.03)
    for zz in (z0 + 0.08, z1 - 0.08):
        c.beam((x0 - 0.1, y - 0.2, zz), (x1 + 0.1, y - 0.2, zz), 0.16, 0.26, TIMBER, 0.03, segments=2, wobble=0.01)
    nx, nz = max(2, round(w / 3.2) + 1), max(2, round(d / 3.2) + 1)
    for i in range(nx):
        for j in range(nz):
            px, pz = x0 + 0.25 + (w - 0.5) * i / (nx - 1), z0 + 0.25 + (d - 0.5) * j / (nz - 1)
            g = b.ground(px, pz)
            if y - g < 0.35 or 0 < i < nx - 1 and 0 < j < nz - 1:
                continue
            c.log((px, g - 0.5, pz), (px, y - 0.1, pz), 0.17, 0.15, TIMBER, 8, 2)
            if y - g > 0.9:
                c.block((0.6, 0.5, 0.55), MOSS, 0.08, 0.05, (px, g + 0.02, pz), bottom=False)
    b.collider('box', (cx, y - 0.2, cz), half=(w / 2, 0.2, d / 2), surface='wood')
    if bridge:
        front = 286.75
        n = max(1, round((z0 - front) / 0.27))
        for i in range(n):
            t = (i + 0.5) / n
            zz = front + (z0 - front) * t
            yy = 5.05 + (y - 5.05) * t
            plank(c, (cx - 1.7, yy, zz), (cx + 1.7, yy, zz), (0, (y - 5.05) / max(0.01, z0 - front), 1), (z0 - front) / n - 0.014, PALE, 0.08, dark=r.uniform(0, 0.28))
        l = math.hypot(z0 - front, y - 5.05)
        b.collider('box', (cx, (5.05 + y) / 2 - 0.12, (front + z0) / 2), half=(1.75, 0.12, l / 2 + 0.05), yaw=math.pi, pitch=math.atan2(y - 5.05, z0 - front), surface='wood')


def seats(b, points, yaw=0.0):
    for x, y, z in points:
        b.place('banqueta', (x, y, z), b.rng.uniform(0, TAU), 1.0, b.rng.uniform(0.9, 1.1))


def props(b):
    b.model('banqueta', stool, reach=120, seed=41)
    b.model('lousa', blackboard, reach=170, seed=42)
    b.model('caixote_fruta', lambda c: fruit_crate(c, 'paint_yellow', 1), reach=110, seed=43)
    b.model('caixote_verde', lambda c: fruit_crate(c, 'paint_green', 2), reach=110, seed=44)
    b.model('caixote_vermelho', lambda c: fruit_crate(c, 'paint_red', 3), reach=110, seed=45)
    b.model('rede_a', lambda c: hammock(c, 2.7, 'cloth_red'), reach=190, seed=46)
    b.model('rede_b', lambda c: hammock(c, 2.7, 'cloth_blue'), reach=190, seed=47)
    b.model('varal_6', lambda c: bulbs(c, (-3, 0, 0), (3, 0, 0), 0.62, 0.62), shadow=False, reach=170, seed=48)
    b.model('varal_9', lambda c: bulbs(c, (-4.5, 0, 0), (4.5, 0, 0), 0.9, 0.66), shadow=False, reach=170, seed=49)
    b.model('bandeirolas', lambda c: bunting(c, (-4.0, 0, 0), (4.0, 0, 0), 0.8, 0.44), reach=190, seed=50)
    b.mover('varais de luz', ['varal_6', 'varal_9'], 'swing', angle=0.09, period=3.6)
    b.mover('bandeirolas', ['bandeirolas'], 'swing', angle=0.3, period=1.9)
    b.mover('redes', ['rede_a', 'rede_b'], 'swing', angle=0.14, period=3.3)


def hang(b, name, p, q, length):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    yaw = math.atan2(-d[2], d[0])
    b.place(name, tuple((p + q) / 2), yaw, float(np.linalg.norm(d)) / length)


def coco(b):
    x, z, y = 48.0, 292.7, 5.06
    c = b.clay('quiosque coco', 51)
    terrace(b, c, x - 4.8, x + 4.8, 287.0, 298.0, y, False, 1)
    r = 2.05
    for i in range(14):
        a0, a1 = TAU * i / 14, TAU * (i + 1) / 14
        if 5 <= i <= 6:
            continue
        p, q = np.array([x + math.cos(a0) * r, y, z + math.sin(a0) * r]), np.array([x + math.cos(a1) * r, y, z + math.sin(a1) * r])
        d = unit(q - p)
        n = np.cross((0, 1, 0), d)
        if n @ ((p + q) / 2 - (x, y, z)) < 0:
            n, d, p, q = -n, -d, q, p
        w = float(np.linalg.norm(q - p))
        planks_up(c, np.stack([d, (0, 1, 0), n], 1), (p + q) / 2, w + 0.05, 1.04, 'bamboo', 0.05, 0.21, i)
        c.beam(p + (0, 1.09, 0) + n * 0.13 - d * 0.06, q + (0, 1.09, 0) + n * 0.13 + d * 0.06, 0.56, 0.1, TIMBER, 0.03)
    for i in range(6):
        a = TAU * (i + 0.5) / 6
        c.log((x + math.cos(a) * 2.75, y - 0.1, z + math.sin(a) * 2.75), (x + math.cos(a) * 2.45, y + 2.7, z + math.sin(a) * 2.45), 0.15, 0.12, TIMBER, 8, 2, bow=0.02)
        p = np.array([x + math.cos(a) * 2.6, y + 1.5, z + math.sin(a) * 2.6])
        c.lashing(p, (0, 1, 0.001), 0.3, 0.3, 5, 0.026, up=(0, 0, 1))
    hood(c, (x, y, z), 4.35, 2.35, 5.0, 0, 0, 4, 2.0, 1.0, 34, seed=2, crown=0.3, horns=0, tuft=False)
    hood(c, (x, y, z), 2.0, 5.0, 7.1, 0, 0, 3, 2.0, 1.0, 22, seed=3, horns=1, steep=2.1)
    for i in range(8):
        a = TAU * i / 8
        c.log((x + math.cos(a) * 1.25, y + 4.45, z + math.sin(a) * 1.25), (x + math.cos(a) * 1.35, y + 5.5, z + math.sin(a) * 1.35), 0.06, 0.055, PLAIN, 6)
    rafters(c, (x, y, z), 4.2, 2.35, 5.0, 12, 0.06, crown=0.3)
    c.lathe([(0.3, y), (0.34, y + 0.9), (0.75, y + 1.0), (0.78, y + 1.08), (0.0, y + 1.1)], PLAIN, 12, (x, 0, z))
    q = random.Random(4)
    for i in range(16):
        a, d = q.uniform(0, TAU), q.uniform(0, 0.55)
        coconut(c, (x + math.cos(a) * d, y + 1.2 + (0.18 if d < 0.25 else 0), z + math.sin(a) * d), 0.13, True)
    for i in range(9):
        a = TAU * i / 14 + (0.2 if i < 5 else 1.15)
        coconut(c, (x + math.cos(a) * 2.2, y + 1.26, z + math.sin(a) * 2.2), 0.125, True, True)
    for i in range(3):
        a = math.pi / 2 + (i - 1) * 0.5
        for k in range(5):
            coconut(c, (x + 3.6 + 0.2 * math.cos(k * 2.4), y + 0.12 + 0.2 * (k // 3), z + 2.2 + (i - 1) * 0.35 + 0.1 * math.sin(k * 2)), 0.13, k % 3 > 0)
        del a
    b.collider('cylinder', (x, y + 0.55, z), radius=2.3, height=1.1, surface='wood')
    ring = [(x + math.cos(a) * 3.05, y, z + math.sin(a) * 3.05) for a in (-2.7, -2.2, -1.65, -1.1, -0.55, 0.0, 0.6, 1.2)]
    seats(b, ring)
    for i in (1, 3, 5):
        px, _, pz = ring[i]
        b.spot((px, y, pz), math.atan2(-(x - px), -(z - pz)), 'sit', 0.74)
    b.spot((x, y, z - 1.0), 0.0, 'talk')
    b.place('lousa', (x - 3.9, y, z - 4.7), 0.25)
    chalk(b, (x - 3.9, y, z - 4.7), 0.25, 'COLD COCONUT||COCO GELADO', '#ffffff')
    for i, (px, pz) in enumerate(((x + 3.7, z - 4.6), (x + 4.2, z - 3.9), (x + 3.75, z - 3.2))):
        b.place(('caixote_verde', 'caixote_fruta', 'caixote_verde')[i], (px, y + 0.01, pz), b.rng.uniform(-0.4, 0.4), 1.15)
    poles = []
    for px, pz in ((x - 4.6, 287.3), (x + 4.6, 287.3), (x - 4.6, 297.7), (x + 4.6, 297.7)):
        post(c, (px, y, pz), 3.5, 0.2, 'spire', TIMBER, 0.0, False)
        poles.append((px, y + 3.35, pz))
    for i, j in ((0, 1), (0, 2), (1, 3), (2, 3)):
        hang(b, 'varal_9', poles[i], poles[j], 9)
    rope_side(b, c, [(x + 4.6, 287.3), (x + 4.6, 297.7), (x - 4.6, 297.7), (x - 4.6, 287.3)], y)
    b.point('sound', (x, y + 1, z), kind='cafe', radius=18)


def chalk(b, at, yaw, body, color='#ffffff', size=0.125, lift=0.66):
    x, y, z = at
    for turn in (0.0, math.pi):
        d = rotation(yaw + turn) @ np.array([0, 0, 0.2 + 0.022 - lift * math.tan(0.17)])
        b.text(body, (x + d[0], y + lift, z + d[2]), yaw + turn + math.pi, size, color, 0.17, width=0.56)


def rope_side(b, c, points, y, solid=True, step=2.6):
    for (ax, az), (bx, bz) in zip(points[:-1], points[1:]):
        l = math.hypot(bx - ax, bz - az)
        n = max(1, round(l / step))
        for i in range(1, n):
            t = i / n
            b.place('guarda', (ax + (bx - ax) * t, y, az + (bz - az) * t), 0.0, 0.92)
        for i in range(n):
            p = [(ax + (bx - ax) * t, y + 0.84, az + (bz - az) * t) for t in (i / n, (i + 1) / n)]
            for h, r in ((0.0, 0.032), (-0.38, 0.026)):
                c.tube(sag(np.add(p[0], (0, h, 0)), np.add(p[1], (0, h, 0)), 0.12, 5), r, ROPE, 5, skew=0.8)
        if solid:
            b.collider('box', ((ax + bx) / 2, y + 0.45, (az + bz) / 2), half=(0.08, 0.5, l / 2), yaw=heading(bx - ax, bz - az), surface='wood')


def sucos(b):
    x, z, y = -46.5, 293.6, 5.5
    c = b.clay('quiosque sucos', 52)
    terrace(b, c, x - 5.6, x + 5.6, 289.4, 298.2, y, True, 2)
    with c.at((x, y, z), yaw=math.pi):
        bar(c, 5.4, 2.8, 7)
    for sx in (-1, 1):
        for sz in (-1, 1):
            c.log((x + sx * 3.9, y - 0.1, z + sz * 2.35), (x + sx * 3.5, y + 2.75, z + sz * 2.0), 0.17, 0.135, TIMBER, 9, 2, bow=0.02)
            c.block((0.55, 0.4, 0.5), MOSS, 0.07, 0.04, (x + sx * 3.9, y + 0.05, z + sz * 2.35), bottom=False)
            c.lashing((x + sx * 3.58, y + 2.2, z + sz * 2.08), (0, 1, 0.001), 0.34, 0.34, 5, 0.028, up=(0, 0, 1))
        c.path_beam([(x + sx * 3.5, y + 2.72, z - 2.6), (x + sx * 3.5, y + 2.86, z), (x + sx * 3.5, y + 2.72, z + 2.6)], 0.24, 0.28, TIMBER, 0.04)
        for sz in (-1, 1):
            horn(c, (x + sx * 3.5, y + 2.72, z + sz * 2.6), (0, 0.1, sz), (0, 1, 0), 0.5, 0.2, 0.22, TIMBER, 380, 12)
    for sz in (-1, 1):
        c.beam((x - 4.0, y + 2.95, z + sz * 2.05), (x + 4.0, y + 2.95, z + sz * 2.05), 0.2, 0.22, TIMBER, 0.03, segments=2)
    hood(c, (x, y, z), 3.1, 2.55, 6.6, 3.0, 2.3, 5, 2.7, 1.0, 44, saddle=0.9, seed=9, horns=1.35, thick=0.24)
    spots = [(x - 2.0, y, z - 2.15), (x - 0.7, y, z - 2.2), (x + 0.6, y, z - 2.15), (x + 1.9, y, z - 2.2), (x - 1.4, y, z + 2.2), (x + 1.2, y, z + 2.2)]
    seats(b, spots)
    b.spot(spots[1], math.pi, 'sit', 0.74)
    b.spot(spots[2], math.pi, 'sit', 0.74)
    b.spot((x + 0.1, y, z - 0.6), 0.0, 'talk')
    b.collider('box', (x, y + 0.55, z), half=(2.95, 0.55, 1.65), surface='wood')
    for i, (dx, dz, n) in enumerate(((-3.6, -3.3, 'caixote_fruta'), (-3.55, -2.6, 'caixote_vermelho'), (-2.8, -3.35, 'caixote_verde'), (3.4, -3.3, 'caixote_vermelho'), (3.45, -2.65, 'caixote_fruta'))):
        b.place(n, (x + dx, y + 0.01, z + dz), b.rng.uniform(-0.25, 0.25), 1.2)
    b.place('caixote_fruta', (x - 3.5, y + 0.31, z - 2.95), 0.2, 1.1)
    b.place('lousa', (x + 4.6, y, z - 3.4), -0.3)
    chalk(b, (x + 4.6, y, z - 3.4), -0.3, 'FRESH JUICE||SUCO NATURAL')
    for sx, name in ((-1, 'rede_a'), (1, 'rede_b')):
        px = x + sx * 5.35
        for dz in (0.35, 4.0):
            post(c, (px, y, z + dz), 2.1, 0.2, 'knob', TIMBER, 0.0, True)
        hang(b, name, (px, y + 1.55, z + 0.45), (px, y + 1.55, z + 3.9), 2.7 * 1.24)
    b.spot((x + 5.35, y + 0.72, z + 2.2), 0.0, 'lie')
    hang(b, 'varal_9', (x - 5.35, y + 2.2, z + 0.35), (x - 5.35, y + 2.2, z + 4.0), 9)
    b.point('sound', (x, y + 1, z), kind='cafe', radius=16)


def barco(b):
    x, z, y = -5.0, 293.8, 5.62
    c = b.clay('quiosque barco', 53)
    terrace(b, c, x - 4.9, x + 4.9, 289.6, 298.0, y, True, 3)
    for sx in (-1, 1):
        for sz in (-1, 1):
            a = np.array([x + sx * 3.4, y - 0.1, z + sz * 2.0])
            t = np.array([x + sx * 3.1, y + 2.75, z + sz * 1.35])
            c.log(a, t, 0.19, 0.14, TIMBER, 9, 2, bow=0.02)
            c.block((0.6, 0.45, 0.55), MOSS, 0.08, 0.05, (a[0], y + 0.08, a[2]), bottom=False)
            brace(c, a + (t - a) * 0.62, (x + sx * 1.9, y + 2.8, z + sz * 1.3), 0.13, 0.3)
        c.beam((x + sx * 3.1, y + 2.78, z - 1.9), (x + sx * 3.1, y + 2.78, z + 1.9), 0.24, 0.26, TIMBER, 0.04)
        c.lashing((x + sx * 3.1, y + 2.62, z + 1.35), (0, 1, 0.001), 0.36, 0.36, 5, 0.03, up=(0, 0, 1))
        c.lashing((x + sx * 3.1, y + 2.62, z - 1.35), (0, 1, 0.001), 0.36, 0.36, 5, 0.03, up=(0, 0, 1))
    flip = rotation(0, 0, math.pi) @ rotation(math.pi / 2)
    with c.at((x, y + 4.72, z), basis=flip):
        hull(c, 10.4, 4.3, 1.62, 7, 'planks_white', PALE, TIMBER, 18, 0.62, True, 'paint_blue')
    with c.at((x, y, z), yaw=math.pi):
        bar(c, 4.6, 2.5, 13, m='planks_blue')
    b.collider('box', (x, y + 0.55, z), half=(2.55, 0.55, 1.5), surface='wood')
    spots = [(x - 1.7, y, z - 2.0), (x - 0.5, y, z - 2.05), (x + 0.8, y, z - 2.0), (x + 1.9, y, z - 2.05), (x - 1.0, y, z + 2.0), (x + 1.2, y, z + 2.0)]
    seats(b, spots)
    b.spot(spots[0], math.pi, 'sit', 0.74)
    b.spot(spots[4], 0.0, 'sit', 0.74)
    b.spot((x, y, z - 0.55), 0.0, 'idle')
    b.place('lousa', (x + 4.1, y, z - 3.3), -0.25)
    chalk(b, (x + 4.1, y, z - 3.3), -0.25, 'COFFEE||CAFÉ')
    for s in (-1, 1):
        with c.at((x + s * 3.32, y + 1.65, z - 2.0), yaw=math.pi):
            ring_buoy(c, 0.36, 0.08)
    hang(b, 'varal_6', (x - 3.1, y + 2.6, z - 1.9), (x + 3.1, y + 2.6, z - 1.9), 6)
    hang(b, 'varal_6', (x - 3.1, y + 2.6, z + 1.9), (x + 3.1, y + 2.6, z + 1.9), 6)


def escola(b):
    x, z, y = 94.5, 292.8, 5.06
    c = b.clay('escola de surf', 54)
    terrace(b, c, x - 5.0, x + 5.0, 287.0, 298.6, y, False, 4)
    half, rise, length = 3.5, 6.6, 7.4
    with c.at((x, y, z + 0.8)):
        strip = gable(c, half, rise, length, 6, 0.7, 0.22, 0.15, 90, 0.2, 1.45)
        for s in (-1, 1):
            verge(c, half + 0.1, rise, s * (length / 2 + 0.05), board=0.42, thick=0.16, saddle=0.7, flare=0.2, steep=1.45, cross=1.1, curl_size=1.05)
        zf = -length / 2 + 0.75
        curve = lambda q: rise * slope_of(min(1.0, abs(q) / half), 0.2, 1.45) - 0.35
        planks_up(c, rotation(math.pi), (0, 2.5, zf), 3.5, 3.0, 'planks_white', 0.06, 0.24, 91, top=lambda q: max(0.1, curve(q) - 2.5))
        for q in np.linspace(-1.55, 1.55, 3):
            c.beam((q, 2.45, zf - 0.05), (q, max(2.6, curve(q)), zf - 0.05), 0.12, 0.1, TIMBER, 0.02, up=(0, 0, 1))
        c.beam((-2.2, 2.44, zf - 0.06), (2.2, 2.44, zf - 0.06), 0.22, 0.26, TIMBER, 0.03)
        for s in (-1, 1):
            c.log((s * 1.62, 0, zf), (s * 1.62, 2.4, zf), 0.15, 0.13, TIMBER, 8)
            c.lashing((s * 1.62, 1.95, zf), (0, 1, 0.001), 0.32, 0.32, 5, 0.026, up=(0, 0, 1))
        for q in (-2.0, 0.6, 2.7):
            for s in (-1, 1):
                c.path_beam([(s * half * t, rise * slope_of(t, 0.2, 1.45) - 0.28, q) for t in (0.02, 0.3, 0.65, 0.98)], 0.14, 0.18, TIMBER, 0.02)
            c.beam((-half * 0.52, 2.6, q), (half * 0.52, 2.6, q), 0.13, 0.2, TIMBER, 0.03)
        with c.at((0, 0.1, 2.2), yaw=math.pi):
            rack(c, ('sol', 'noite', 'coral', 'mar', 'cera'), 0.7, 2.6)
        with c.at((0, 3.42, zf - 0.12), yaw=math.pi, roll=math.pi / 2):
            with c.at((0, -1.35, 0)):
                surfboard(c, 2.7, 0.62, 0.08, 'coral', 6, 0.25, 0.02)
        for s in (-1, 1):
            with c.at((s * 2.35, 0, zf - 0.55), yaw=math.pi, pitch=-0.12, roll=s * 0.05):
                surfboard(c, 2.75, 0.6, 0.08, 'mar' if s < 0 else 'sol', 8, 0.25, 0.04)
        del strip
    b.text('SURF SCHOOL||ESCOLA DE SURF', (x, y + 2.86, z + 0.8 - length / 2 + 0.68), 0.0, 0.3, '#17120f', width=3.0)
    for s in (-1, 1):
        b.collider('box', (x + s * 2.75, y + 1.5, z + 0.8), half=(0.12, 1.9, length / 2 - 0.2), roll=s * 0.42, surface='wood')
    with c.at((x + 3.9, y, z - 4.6), yaw=math.pi - 0.35):
        rack(c, ('mata', 'cera', 'noite'), 0.66, 2.3)
    b.place('lousa', (x - 3.9, y, z - 4.7), 0.3)
    chalk(b, (x - 3.9, y, z - 4.7), 0.3, 'WAVES TODAY||HOJE TEM ONDA')
    rope_side(b, c, [(x + 4.9, 287.3), (x + 4.9, 298.4), (x + 1.8, 298.4)], y)
    rope_side(b, c, [(x - 1.8, 298.4), (x - 4.9, 298.4), (x - 4.9, 287.3)], y)
    slope(b, c, (x, y, 298.5), 0.0, 3.4, 6.4)
    for dx, yaw, pose in ((-1.0, 2.3, 'talk'), (0.1, -2.5, 'listen'), (-0.9, 0.6, 'idle')):
        b.spot((x + dx - 1.6, y, z - 4.4 + (0.9 if pose == 'idle' else 0)), yaw, pose)


def slope(b, c, at, turn, width, length):
    x, y, z = at
    end = b.ground(x, z + length)
    n = round(length / 0.36)
    for i in range(n):
        t = (i + 0.5) / n
        plank(c, (x - width / 2, y + (end - y) * t + 0.03, z + length * t), (x + width / 2, y + (end - y) * t + 0.03, z + length * t), (0, (end - y) / length, 1), length / n - 0.05, PALE, 0.08, dark=c.rng.uniform(0, 0.3))
    for s in (-1, 1):
        c.beam((x + s * (width / 2 - 0.12), y - 0.14, z), (x + s * (width / 2 - 0.12), end - 0.12, z + length), 0.2, 0.24, TIMBER, 0.03)
        c.log((x + s * (width / 2 - 0.12), b.ground(x, z + length * 0.4) - 0.4, z + length * 0.4), (x + s * (width / 2 - 0.12), y + (end - y) * 0.4 - 0.1, z + length * 0.4), 0.13, 0.12, TIMBER, 7)
    l = math.hypot(length, y - end)
    b.collider('box', (x, (y + end) / 2 - 0.09, z + length / 2), half=(width / 2, 0.12, l / 2 + 0.1), yaw=math.pi, pitch=math.atan2(end - y, length), surface='wood')


def brasa(b):
    x, z = -103.4, 291.0
    y = 5.12
    c = b.clay('quiosque brasa', 55)
    terrace(b, c, x - 3.7, x + 3.7, 287.3, 295.6, y, True, 5)
    oven = (x + 0.2, z + 1.8)
    r = c.rng
    for k, (w, h) in enumerate(((1.75, 0.42), (1.7, 0.4), (1.62, 0.36))):
        for i in range(8):
            a = TAU * i / 8 + k * 0.4
            c.block((w * 0.52, h, w * 0.36), ROCK if (i + k) % 3 else MOSS, 0.08, 0.04, (oven[0] + math.cos(a) * w * 0.42, y + 0.2 + k * 0.38, oven[1] + math.sin(a) * w * 0.42), rotation(-a + math.pi / 2), bottom=False)
    c.lathe([(0.78, y + 1.12), (0.8, y + 1.22), (0.62, y + 1.24), (0.5, y + 1.14), (0.0, y + 1.12)], IRON, 14, (oven[0], 0, oven[1]))
    for i in range(7):
        q = -0.45 + i * 0.15
        c.beam((oven[0] + q, y + 1.26, oven[1] - 0.6), (oven[0] + q, y + 1.26, oven[1] + 0.6), 0.03, 0.03, 'metal_brushed', 0.0)
    for i in range(6):
        c.beam((oven[0] - 0.36 + 0.14 * i, y + 1.3, oven[1] - 0.42 + 0.05 * (i % 2)), (oven[0] - 0.36 + 0.14 * i, y + 1.3, oven[1] + 0.36), 0.075, 0.05, 'paint_red' if i % 3 else BRIGHT, 0.015)
    b.point('fire', (oven[0], y + 1.12, oven[1]), size=0.35)
    b.point('smoke', (oven[0], y + 3.0, oven[1]), size=0.7)
    c.lathe([(1.05, y + 2.3), (0.95, y + 2.4), (0.42, y + 3.3), (0.36, y + 3.4), (0.36, y + 6.1), (0.44, y + 6.16), (0.44, y + 6.3), (0.3, y + 6.3)], 'metal_rust', 12, (oven[0], 0, oven[1]))
    c.lathe([(0.62, y + 6.72), (0.6, y + 6.76), (0.1, y + 7.0), (0.0, y + 7.0)], 'metal_rust', 10, (oven[0], 0, oven[1]))
    for i in range(3):
        a = TAU * i / 3
        c.beam((oven[0] + math.cos(a) * 0.36, y + 6.25, oven[1] + math.sin(a) * 0.36), (oven[0] + math.cos(a) * 0.4, y + 6.76, oven[1] + math.sin(a) * 0.4), 0.05, 0.05, 'metal_rust', 0.0)
    for sx in (-1, 1):
        c.log((x + sx * 3.2, y - 0.1, z - 2.6), (x + sx * 2.9, y + 2.75, z - 2.1), 0.17, 0.13, TIMBER, 9, 2, bow=0.02)
        c.log((x + sx * 3.2, y - 0.1, z + 3.9), (x + sx * 2.9, y + 2.3, z + 3.4), 0.17, 0.13, TIMBER, 9, 2, bow=0.02)
        c.block((0.55, 0.42, 0.5), MOSS, 0.08, 0.05, (x + sx * 3.2, y + 0.08, z - 2.6), bottom=False)
        brace(c, (x + sx * 3.0, y + 1.9, z - 2.25), (x + sx * 1.7, y + 2.8, z - 2.1), 0.13, 0.3)
    c.path_beam([(x - 3.6, y + 2.9, z - 2.1), (x, y + 2.78, z - 2.1), (x + 3.6, y + 2.9, z - 2.1)], 0.26, 0.3, TIMBER, 0.05)
    c.beam((x - 3.3, y + 2.4, z + 3.4), (x + 3.3, y + 2.4, z + 3.4), 0.22, 0.24, TIMBER, 0.04)
    for s in (-1, 1):
        horn(c, (x + s * 3.6, y + 2.9, z - 2.1), (s, 0.2, 0), (0, 1, 0), 0.7, 0.24, 0.26, TIMBER, 400, 15)
    hood(c, (x, y, z + 0.6), 3.5, 2.35, 5.2, 1.3, 0.7, 4, 3.4, 1.0, 34, saddle=0.7, seed=14, horns=1.0)
    with c.at((x, y, z - 1.5), yaw=math.pi):
        bar(c, 4.4, 0.9, 17)
    b.collider('box', (x, y + 0.55, z - 1.5), half=(2.45, 0.55, 0.75), surface='wood')
    b.collider('cylinder', (oven[0], y + 0.6, oven[1]), radius=1.05, height=1.2)
    spots = [(x - 1.4, y, z - 2.75), (x - 0.2, y, z - 2.8), (x + 1.1, y, z - 2.75)]
    seats(b, spots)
    b.spot(spots[0], math.pi, 'sit', 0.74)
    b.spot((oven[0] - 0.1, y, oven[1] - 1.35), math.pi, 'idle')
    b.place('lousa', (x + 3.2, y, z - 3.5), -0.2)
    chalk(b, (x + 3.2, y, z - 3.5), -0.2, 'GRILL||GRELHADOS')
    hang(b, 'varal_6', (x - 2.9, y + 2.7, z - 2.3), (x + 2.9, y + 2.7, z - 2.3), 6)
    for i in range(3):
        with c.at((x - 2.6 + i * 0.62, y, z + 2.9), yaw=i * 1.3):
            barrel(c, 0.32, 0.8)
    del r


def cart(b, walk):
    (x, y, z), yaw = walk.place(31.0, -HALF + 1.55)
    c = b.clay('carrinho de sorvete', 56)
    with c.at((x, y, z), yaw=yaw + math.pi / 2):
        c.block((1.7, 0.78, 0.86), 'planks_white', 0.05, 0.0, (0, 0.78, 0))
        c.beam((-0.98, 1.2, 0), (0.98, 1.2, 0), 1.06, 0.09, TIMBER, 0.03)
        for s in (-1, 1):
            planks_up(c, np.eye(3) if s > 0 else rotation(math.pi), (0, 0.48, s * 0.44), 1.5, 0.56, 'paint_red', 0.03, 0.75, 3)
        for sx in (-0.56, 0.56):
            for sz in (-1, 1):
                ring = [(sx + math.cos(a) * 0.38, 0.4 + math.sin(a) * 0.38, sz * 0.54) for a in np.linspace(0, TAU, 17)[:-1]]
                c.tube(ring, 0.045, TIMBER, 6, closed=True)
                for k in range(5):
                    a = math.pi * k / 5
                    c.beam((sx + math.cos(a) * 0.36, 0.4 + math.sin(a) * 0.36, sz * 0.54), (sx - math.cos(a) * 0.36, 0.4 - math.sin(a) * 0.36, sz * 0.54), 0.035, 0.03, 'paint_white', 0.0, up=(0, 0, 1), ends=False)
                disc(c, (sx, 0.4, sz * 0.58), (0, 0, sz), 0.08, 'metal_gold', 8, 0.05)
        for sx in (-0.86, 0.86):
            for sz in (-0.42, 0.42):
                c.log((sx, 1.2, sz), (sx, 2.45, sz), 0.04, 0.036, PLAIN, 6)
        n = 8
        for i in range(n):
            x0, x1 = -1.15 + 2.3 * i / n, -1.15 + 2.3 * (i + 1) / n
            m = 'cloth_red' if i % 2 else CREAM
            prof = [(-0.82, 2.38, 0.0), (-0.78, 2.52, 0), (-0.4, 2.76, 0), (0, 2.86, 0), (0.4, 2.76, 0), (0.78, 2.52, 0), (0.82, 2.38, 0)]
            g = np.array([[(xx, h - (0.05 if k in (0, 6) and side else 0), q) for side, xx in enumerate((x0, (x0 + x1) / 2, x1))] for k, (q, h, _) in enumerate(prof)])
            c.sheet(g, m, flip=False)
            c.sheet(g - (0, 0.014, 0), m, flip=True, dark=np.full(g.shape[:2], 0.3))
        for i, m in enumerate(('paint_red', 'matte_white', 'paint_yellow', 'paint_green')):
            px = -0.6 + i * 0.4
            c.lathe([(0.0, 1.24), (0.075, 1.5), (0.08, 1.52), (0.0, 1.5)], BRIGHT, 8, (px, 0, 0.2))
            fruit(c, (px, 1.57, 0.2), 0.09, m)
        c.lathe([(0.0, 2.84), (0.2, 3.36), (0.22, 3.4), (0.0, 3.38)], BRIGHT, 10)
        for dx, dy, r, m in ((-0.1, 3.5, 0.19, 'matte_white'), (0.12, 3.5, 0.19, 'paint_red'), (0.0, 3.74, 0.18, 'paint_yellow')):
            fruit(c, (dx, dy, 0), r, m)
        c.tube([(-0.85, 1.02, -0.44), (-1.3, 1.08, -0.42), (-1.36, 1.08, 0), (-1.3, 1.08, 0.42), (-0.85, 1.02, 0.44)], 0.03, 'metal_gold', 6)
    b.collider('box', (x, y + 1.2, z), half=(0.95, 1.2, 0.6), yaw=yaw + math.pi / 2, surface='wood')
    b.text('ICE CREAM||SORVETE', (x, y + 0.78, z + 0.475), math.pi, 0.2, '#ffffff', width=1.4)
    b.spot((x + 0.1, y, z - 1.05), math.pi, 'talk')
    b.spot((x - 0.4, y, z + 1.3), 0.1, 'photo')
    b.spot((x + 0.75, y, z + 1.35), 0.35, 'listen')


def stage(b):
    x, z = -70.0, 303.0
    y = 4.98
    c = b.clay('palco', 57)
    w, d = 9.4, 6.2
    terrace(b, c, x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, False, 6)
    for i in range(18):
        px = x - w / 2 + w * (i + 0.5) / 18
        g = b.ground(px, z - d / 2)
        c.log((px, g - 0.3, z - d / 2 - 0.05), (px, y - 0.12, z - d / 2 - 0.05), 0.2, 0.19, PALE, 7, dark=c.rng.uniform(0, 0.3))
    arch = [np.array([x + math.cos(a) * 5.0, y - 0.2 + math.sin(a) * 7.0 * (1 + 0.12 * math.sin(a)), z + d / 2 - 0.5 - 0.9 * math.sin(a)]) for a in np.linspace(0, math.pi, 19)]
    c.path_beam(arch, 0.5, 0.42, TIMBER, 0.07, up=(0, 0, 1), width_at=lambda t: 1.15 - 0.35 * math.sin(math.pi * t))
    inner = [np.array([x + math.cos(a) * 4.2, y - 0.2 + math.sin(a) * 6.1 * (1 + 0.12 * math.sin(a)), z + d / 2 - 0.4 - 0.9 * math.sin(a)]) for a in np.linspace(0, math.pi, 19)]
    c.path_beam(inner, 0.22, 0.2, PALE, 0.04, up=(0, 0, 1))
    for i in range(1, 18, 2):
        c.log(arch[i], inner[i], 0.075, 0.07, TIMBER, 6)
    for i in (3, 9, 15):
        t = unit(arch[i + 1] - arch[i - 1])
        c.lashing(arch[i], t, 0.5, 0.56, 6, 0.036, up=(0, 0, 1))
    top = arch[9]
    for s in (-1, 1):
        horn(c, top + (s * 0.2, 0.25, 0), (s, 0.7, 0), (0, 1, 0), 1.2, 0.34, 0.36, TIMBER, 420, 17)
        horn(c, arch[0 if s > 0 else 18] + (s * 0.1, 0.4, -0.1), (s, 0.15, 0), (0, 1, 0), 0.9, 0.36, 0.34, TIMBER, 400, 15)
    rays = 15
    for i in range(rays):
        a0, a1 = math.pi * i / rays, math.pi * (i + 1) / rays
        rr = lambda a: (math.cos(a) * 4.0, math.sin(a) * 6.0 * (1 + 0.12 * math.sin(a)))
        m = (CREAM, INK, 'cloth_red')[i % 3]
        rows = []
        for t in (0.2, 0.5, 0.8, 1.0):
            row = []
            for k in (0, 0.5, 1):
                px, py = rr(a0 + (a1 - a0) * k)
                sagging = 0.18 * math.sin(math.pi * t) - (0.07 if k == 0.5 else 0)
                row.append((x + px * t, y + 0.1 + py * t, z + d / 2 - 0.55 - 0.75 * t - sagging + 0.3))
            rows.append(row)
        g = np.array(rows)
        c.sheet(g, m, flip=True)
        c.sheet(g + (0, 0, 0.02), m, dark=np.full(g.shape[:2], 0.25))
    with c.at((x, y + 0.1, z + 1.4)):
        kit_drums(c)
    for s in (-1, 1):
        with c.at((x + s * 3.7, y, z - 1.7), yaw=math.pi + s * 0.3):
            speaker(c)
        with c.at((x + s * 1.5, y, z - 1.9), yaw=math.pi, pitch=0.0):
            c.block((0.7, 0.3, 0.42), 'matte_black', 0.05, 0.0, (0, 0.17, 0), rotation(0, -0.4))
        b.collider('box', (x + s * 3.7, y + 0.95, z - 1.7), half=(0.55, 0.95, 0.45), surface='wood')
        torch(b, c, (x + s * 5.6, b.ground(x + s * 5.6, z - 3.4), z - 3.4), 2.1)
    for dx, dz in ((-1.9, -1.5), (1.4, -1.7)):
        c.lathe([(0.17, y), (0.16, y + 0.03), (0.02, y + 0.06), (0.014, y + 1.4), (0.0, y + 1.42)], IRON, 8, (x + dx, 0, z + dz))
        c.lathe([(0.0, y + 1.38), (0.045, y + 1.42), (0.05, y + 1.5), (0.0, y + 1.54)], 'metal_black', 8, (x + dx, 0, z + dz))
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
        post(c, (q[0], g, q[2]), q[1] - g, 0.26, 'spire', TIMBER, 0.3)
        b.collider('cylinder', (q[0], g + 1.2, q[2]), radius=0.24, height=2.4, surface='wood')
        side = 1 if q[0] > x else -1
        hang(b, 'varal_9', (q[0], q[1] - 0.2, q[2]), tuple(arch[2 if side > 0 else 16] + (0, 1.2, 0)), 9)
    hang(b, 'bandeirolas', (p[0][0], p[0][1] - 0.15, p[0][2]), (p[1][0], p[1][1] - 0.15, p[1][2]), 8)


def torch(b, c, at, h=1.9, size=0.35):
    x, y, z = at
    c.log((x, y - 0.4, z), (x, y + h, z), 0.075, 0.06, TIMBER, 7)
    c.lathe([(0.05, y + h - 0.15), (0.13, y + h + 0.05), (0.17, y + h + 0.24), (0.14, y + h + 0.25), (0.05, y + h + 0.12)], IRON, 8, (x, 0, z))
    c.lashing((x, y + h - 0.25, z), (0, 1, 0.001), 0.15, 0.15, 4, 0.02, up=(0, 0, 1))
    for i in range(4):
        a = TAU * i / 4
        c.block((0.26, 0.24, 0.2), MOSS, 0.05, 0.03, (x + math.cos(a) * 0.17, y + 0.02, z + math.sin(a) * 0.17), rotation(-a), bottom=False)
    b.point('fire', (x, y + h + 0.18, z), size=size)


def speaker(c):
    c.block((1.0, 1.9, 0.8), PALE, 0.05, 0.01, (0, 0.95, 0), bottom=False)
    for y, r in ((0.55, 0.36), (1.32, 0.3)):
        disc(c, (0, y, 0.4), (0, 0, 1), r + 0.05, IRON, 16, 0.04)
        disc(c, (0, y, 0.43), (0, 0, 1), r * 0.92, 'matte_black', 16, 0.02)
        disc(c, (0, y, 0.44), (0, 0, 1), r * 0.36, 'metal_brushed', 10, 0.05)
    for x in (-0.48, 0.48):
        c.beam((x, 0, 0.38), (x, 1.92, 0.38), 0.1, 0.1, TIMBER, 0.02, up=(0, 0, 1))


def kit_drums(c):
    for x, y, z, r, h, m in ((0, 0.32, 0, 0.36, 0.4, 'paint_red'), (-0.5, 0.62, -0.1, 0.2, 0.24, 'paint_red'), (0.05, 0.9, -0.05, 0.16, 0.2, 'paint_red'), (0.52, 0.42, 0.1, 0.26, 0.4, 'paint_red')):
        if y == 0.32:
            with c.at((x, 0.38, z), pitch=math.pi / 2):
                c.lathe([(r * 0.96, -h / 2), (r, -h / 2 + 0.02), (r, h / 2 - 0.02), (r * 0.96, h / 2)], m, 16)
                c.lathe([(r * 0.93, -h / 2 - 0.005), (0.0, -h / 2 - 0.006)], 'matte_white', 16)
        else:
            c.lathe([(r * 0.96, y - h / 2), (r, y - h / 2 + 0.02), (r, y + h / 2 - 0.02)], m, 14, (x, 0, z))
            c.lathe([(r * 1.03, y + h / 2 - 0.03), (r * 1.03, y + h / 2), (0.0, y + h / 2 + 0.004)], 'matte_white', 14, (x, 0, z))
    for x, y, z in ((-0.72, 1.12, 0.15), (0.72, 1.18, 0.1)):
        c.log((x, 0, z), (x, y, z), 0.015, 0.012, 'metal_brushed', 5)
        c.lathe([(0.3, y), (0.08, y + 0.03), (0.0, y + 0.05)], 'metal_gold', 16, (x, 0, z))


def guitar(c):
    c.slab([(-0.16, -0.24), (0.0, -0.28), (0.16, -0.24), (0.2, -0.08), (0.12, 0.04), (0.14, 0.16), (0.06, 0.22), (-0.06, 0.22), (-0.14, 0.16), (-0.12, 0.04), (-0.2, -0.08)], 0.09, PLAIN, 0.015)
    c.beam((0, 0.2, 0.03), (0, 0.72, 0.03), 0.05, 0.03, TIMBER, 0.005)
    disc(c, (0, 0.03, 0.046), (0, 0, 1), 0.05, 'matte_black', 10, 0.003)


def build(b, walk):
    props(b)
    coco(b)
    sucos(b)
    barco(b)
    escola(b)
    brasa(b)
    cart(b, walk)
    stage(b)
