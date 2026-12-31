from vesper_rock import *

JUMP = 2.75
WEST = -math.pi / 2
DOCK = (266.6, 146.8)


def arc_at(rr, y, angles):
    x, z = DRUM
    q = np.asarray(angles, float)
    return np.stack([x + np.sin(q) * rr, np.broadcast_to(np.asarray(y, float), q.shape), z + np.cos(q) * rr], 1)


def plaza(k):
    c = Clay(151)
    x, z = DRUM
    around = np.linspace(0, TAU, 49)
    c.sheet(np.stack([arc_at(q, HIGH, around) for q in (0.05, 1.8, 3.6, 5.2)]), SLAB, (0, 1, 0))
    c.sheet(np.stack([arc_at(q, HIGH, around) for q in (5.2, 5.6)]), BRASS, (0, 1, 0))
    c.sheet(np.stack([arc_at(q, HIGH, around) for q in (5.6, 7.7, 9.8, 11.6, 13.4)]), PAVE, (0, 1, 0))
    c.sheet(np.stack([arc_at(q, HIGH + 0.03, around) for q in (13.5, 13.9)]), TRIM, (0, 1, 0))
    star(c, x, z, 5.0, 16, FOOT, HIGH + 0.02, 0.62, 0.0)
    star(c, x, z, 4.7, 8, TRIM, HIGH + 0.035, 0.36, 0.0)
    for q in range(12):
        a = q * TAU / 12 + 0.13
        px, pz = x + math.sin(a) * 8.7, z + math.cos(a) * 8.7
        star(c, px, pz, 0.7 if q % 3 else 1.05, 5, BRASS if q % 3 else TRIM, HIGH + 0.02, 0.44, a)
    door = math.atan2(279.6 - x, 160.4 - z)
    gap = JUMP / 13.35 + 0.02
    for lo, hi in ((door + 0.29, WEST + TAU - gap), (WEST + gap, door - 0.29)):
        n = max(8, int((hi - lo) / 0.13))
        q = np.linspace(lo, hi, n)
        parapet(c, arc_at(13.35, HIGH, q), thick=0.56, tall=1.04, wide=0.8)
        for i, v in enumerate(q[1:-1:3]):
            top = (x + math.sin(v) * 13.35, HIGH + 1.15, z + math.cos(v) * 13.35)
            if math.hypot(top[0] - EYRIE[0], top[2] - EYRIE[1]) < 8.6:
                continue
            chunk(c, (1.3, 0.85, 0.66), top, TRIM, v, e=0.24, grow=1.0)
            if i % 4 == 2:
                seat(k, (top[0], HIGH + 2.0, top[2]), v, kind='owl')
        m = max(3, int((hi - lo) / 0.42))
        w = np.linspace(lo, hi, m + 1)
        for u, v in zip(w, w[1:]):
            a0, b0 = arc_at(13.35, 0, [u])[0], arc_at(13.35, 0, [v])[0]
            fence(k, a0[[0, 2]], b0[[0, 2]], HIGH - 1.0, HIGH + 2.0, 0.62)
    k.clay(c, 'terraco:praca')
    k.point('carpet', (DOCK[0], HIGH + 0.02, DOCK[1]), math.pi, dock='terrace')
    seat(k, (266.8, HIGH + 0.02, 158.6), math.pi * 0.75, kind='griffin')
    k.point('sound', (x, HIGH + 4.0, z), 0, kind='wind', radius=26)
    for q in range(5):
        a = (0.42, 1.74, 2.7, 3.75, 5.42)[q]
        px, pz = x + math.sin(a) * 12.3, z + math.cos(a) * 12.3
        k.place('pedestal', (px, HIGH, pz), a + math.pi)
        k.place('candeia', (px, HIGH + 1.38, pz), a + math.pi)
        k.lamp((px - math.sin(a) * 0.8, HIGH + 3.3, pz - math.cos(a) * 0.8), LAMPLIGHT, 150, 0.25)
        k.collider('box', (px, HIGH + 1.0, pz), half=(0.6, 1.2, 0.6), yaw=a)


def jump(k):
    c = Clay(152)
    x, z = DRUM
    start, long, rise = x - 5.6, 9.4, 2.5
    t = np.linspace(0, 1, 13)
    px = start - t * long
    py = HIGH + 0.02 + rise * t ** 1.75
    row = lambda o, lift=0.0: np.stack([px, py + lift, np.full(len(t), z + o)], 1)
    for q in range(5):
        a, b = -JUMP + q * JUMP * 0.4, -JUMP + (q + 1) * JUMP * 0.4
        c.sheet(np.stack([row(a + 0.02, 0.04), row(b - 0.02, 0.04)]), (MAUVE, TIMBER)[q % 2], (0, 1, 0))
    for o in (-JUMP - 0.05, JUMP + 0.05):
        c.rail(row(o, 0.12), 0.3, 0.34, BRASS, (0, 1, 0), 0.05)
        side = np.stack([np.stack([px, np.full(len(t), HIGH - 0.02), np.full(len(t), z + o)], 1), row(o, 0.02)])
        inside_ = px > x - 13.6
        for way in (1, -1):
            c.sheet(side[:, inside_], TIMBER, (0, 0, way))
    c.sheet(np.stack([row(-JUMP, -0.18), row(JUMP, -0.18)]), TIMBER, (0, -1, 0))
    lipped = np.stack([row(o, lift)[-1] for lift in (-0.18, 0.06) for o in (-JUMP - 0.1, JUMP + 0.1)]).reshape(2, 2, 3)
    c.sheet(lipped, BRASS, (-1, 0, 0))
    for s in (-1, 1):
        a = np.array((x - 13.0, HIGH - 2.6, z + s * 1.7))
        b = np.array((px[-2], py[-2] - 0.2, z + s * 1.7))
        plank(c, a, b, 0.42, 0.42, TIMBER, step=9)
        tip = (px[-1] - 0.05, py[-1] + 0.1, z + s * (JUMP + 0.05))
        c.tube([tip, (tip[0], tip[1] + 1.3, tip[2])], [0.1, 0.07], TIMBER, 6)
        lantern(c, (tip[0], tip[1] + 1.25, tip[2]), 0.6)
        k.lamp((tip[0] + 0.5, tip[1] + 1.8, tip[2] - s * 0.8), LAMPLIGHT, 80, 0.2)
    for q in range(4):
        i = 2 + q * 2.6
        f = i / 12
        mx, my = start - f * long, HIGH + 0.02 + rise * f ** 1.75
        slope = math.atan2(rise * 1.75 * f ** 0.75, long)
        with c.at(mx, my + 0.075, z, WEST, pitch=-slope):
            for s in (-1, 1):
                c.face([(0, 0, 0.75), (s * 1.5, 0, -0.45), (s * 1.5, 0, -1.0), (0, 0, 0.2)], STAR, (0, 1, 0))
    k.clay(c, 'terraco:salto')
    for i in range(0, 12, 3):
        a, b = (px[i], py[i], z), (px[i + 3], py[i + 3], z)
        plank_box(k, a, b, JUMP + 0.1, 0.5, 'wood', 0.12)
    for o in (-JUMP - 0.05, JUMP + 0.05):
        plank_box(k, (px[3], py[3] + 0.32, z + o), (px[-1], py[-1] + 0.32, z + o), 0.16, 0.5, 'wood', 0.0)
    k.point('ramp', (px[-1], py[-1], z), math.pi / 2, length=long, height=rise, width=JUMP * 2)


def crystal(c, at, tall, r, m, lean=(0.0, 0.0), yaw=0.0):
    top = np.array((lean[0], tall, lean[1]))
    a = np.linspace(0, TAU, 6, endpoint=False)
    ring = lambda k, t: np.stack([np.sin(a) * k, np.zeros(6), np.cos(a) * k], 1) + top * t
    with c.at(*at, yaw=yaw):
        c.loft([ring(r * 0.7, -0.1), ring(r, 0.3), ring(r * 0.78, 0.74), ring(0.02, 1.0)], m, caps=(False, False))


def feather(c, at, yaw, size=1.0, m=NIGHT, tilt=0.0):
    with c.at(*at, yaw=yaw, pitch=tilt, scale=size):
        t = np.linspace(0, 1, 7)
        w = 0.24 * np.sin(np.clip(t * 1.08, 0, 1) * math.pi) ** 0.7
        spine = np.stack([0.12 * np.sin(t * 2), 0.05 + 0.1 * t * (1 - t) * 4, t * 1.9], 1)
        for s in (-1, 1):
            edge = spine + np.stack([s * w, -0.03 - 0.02 * t, -0.12 * np.sin(t * math.pi)], 1)
            c.sheet(np.stack([spine, edge]), m, (0, 1, 0))
        c.rail(spine[[0, 2, 4, 6]] + (0, 0.02, 0), 0.05, 0.03, STAR, (0, 1, 0), 0.01)


def nest(k):
    c = Clay(24)
    x, z = EYRIE
    rows = [(11.5, 7.0, CLIFF), (20.0, 5.6, FOOT), (31.0, 4.6, RUBBLE), (41.0, 4.0, CREAMY), (45.6, 3.9, TRIM), (50.0, 6.7, TRIM), (51.0, 7.0, None)]
    t = Tower(x, z, rows, (-0.3, 0.5), 24, 2.4, 41, 1)
    t.body(c)
    t.course(c, 30.9, 0.5, 0.28).course(c, 40.9, 0.5, 0.26).course(c, 50.2, 0.85, 0.3)
    for q in range(12):
        a = q * TAU / 12 + 0.13
        rib = [t.spot(y, a, out) for y, out in ((41.4, -0.1), (43.4, 0.22), (45.6, 0.3), (47.4, 0.34), (49.0, 0.3), (50.3, 0.1))]
        c.tube(rib, np.interp(np.linspace(0, 1, 6), [0, 0.35, 1], [0.12, 0.3, 0.5]), TRIM, 5, caps=(False, False))
        bead(c, tuple(t.spot(41.5, a, 0.08)), 0.3, TRIM, 6, 4)
    t.stones(c, 14, 21.0, 30.0, RUBBLE, (1.4, 0.8), 0.24)
    climb(c, t, 22.0, 45.0, towards(x, z) - 1.0, 2.8, 0.8, ('arch', 'round', 'slit', 'arch'), 1.0)
    cx, cz = (float(v) for v in t.middle(51.0))
    c.face(t.ring(51.05, 0.25), SLAB, (0, 1, 0))
    star(c, cx, cz, 4.6, 12, FOOT, 51.07, 0.5, 0.0)
    star(c, cx, cz, 2.6, 6, BRASS, 51.085, 0.42, 0.3)
    rng = c.rng
    for level, count, r0, thick in ((0.0, 15, 6.0, 0.42), (0.55, 14, 6.05, 0.36), (1.0, 12, 6.2, 0.28)):
        for q in range(count):
            a = q * TAU / count + rng.uniform(-0.12, 0.12) + level
            span = rng.uniform(0.42, 0.62)
            path = []
            for v in np.linspace(-1, 1, 5):
                b = a + v * span
                r = r0 + rng.uniform(-0.22, 0.22) + 0.35 * abs(v) ** 2
                path.append((cx + math.sin(b) * r, 51.2 + level + rng.uniform(-0.1, 0.2) + 0.45 * abs(v) ** 3, cz + math.cos(b) * r))
            c.tube(path, [0.05, thick, thick * 1.02, thick * 0.8, 0.04], ('bark', MAUVE, TIMBER)[q % 3], 4, caps=(False, False))
    for q in range(9):
        a = q * TAU / 9 + 0.2
        m = (VIOLET, 'glow_mint', VIOLET)[q % 3]
        px, pz = cx + math.sin(a) * 6.3, cz + math.cos(a) * 6.3
        for j in range(3):
            crystal(c, (px + rng.uniform(-0.5, 0.5), 51.5, pz + rng.uniform(-0.5, 0.5)), rng.uniform(1.1, 2.5) * (1 - j * 0.25), rng.uniform(0.2, 0.34), m, (math.sin(a) * rng.uniform(0.1, 0.7), math.cos(a) * rng.uniform(0.1, 0.7)))
    for q in range(5):
        a = q * TAU / 5 + 0.4
        o = heading(a)
        base = np.array((cx, 50.8, cz)) + o * 6.5
        path = [base, base + o * 1.1 + (0, 1.8, 0), base + o * 1.5 + (0, 3.7, 0), base + o * 0.8 + (0, 5.4, 0)]
        c.tube(smooth_path(path, 2), np.interp(np.linspace(0, 1, 7), [0, 0.5, 1], [0.7, 0.44, 0.06]), TRIM, 6)
        at = path[2]
        torus(c, (at[0], at[1] - 0.1, at[2]), 0.72, 0.17, BRASS, 10, 4, (0, 1, 0.2))
        torus(c, (at[0] + o[0] * 0.05, at[1] - 0.72, at[2] + o[2] * 0.05), 0.62, 0.15, BRASS, 10, 4, (0.25, 1, 0))
    for q in range(7):
        a = rng.random() * TAU
        r = rng.uniform(1.6, 4.4)
        feather(c, (cx + math.sin(a) * r, 51.08, cz + math.cos(a) * r), rng.random() * TAU, rng.uniform(0.7, 1.15), (NIGHT, SEA)[q % 2])
    dx, dz = DRUM[0] - x, DRUM[1] - z
    away = math.atan2(dx, dz)
    tread = [(away - 0.52 + q * 0.155, HIGH + 0.02 + q * 0.272) for q in range(15)]
    for a, y in tread:
        px, pz = t.spot(y, a, 1.05)[[0, 2]]
        r = math.hypot(px - x, pz - z)
        chunk(c, (1.9, 0.27, r * 0.155 + 0.16), (px, y, pz), TRIM, a + math.pi / 2, e=0.04, grow=0.99, bottom=True)
    for out, wide in ((0.35, 0.34), (1.75, 0.26)):
        c.tube([t.spot(y - 0.16, a, out) for a, y in tread], wide, MAUVE, 6)
    posts_ = [t.spot(y + 0.27, a, 1.85) for a, y in tread[::2]]
    for p in posts_:
        c.tube([p, p + (0, 1.05, 0)], [0.09, 0.07], MAUVE, 5)
        bead(c, tuple(p + (0, 1.13, 0)), 0.13, BRASS, 6, 4)
    c.tube(smooth_path([p + (0, 0.92, 0) for p in posts_], 2), 0.05, TRIM, 5)
    k.clay(c, 'terraco:ninho')
    k.collider('cylinder', (x, 31.0, z), radius=5.2, height=39.0)
    k.collider('cylinder', (x, HIGH + 1.0, z), radius=7.4, height=2.0)
    seat(k, (cx, 51.1, cz), away, kind='griffin', home=True)
    for q in range(4):
        a = q * TAU / 4 + 0.8
        k.lamp((cx + math.sin(a) * 4.8, 52.6, cz + math.cos(a) * 4.8), SPELL if q % 2 else '#8dffd6', 110, 0.4)
    k.lamp((cx, 54.5, cz), MOONGLOW, 160, 0.6)
    return t


def telescope(k, spot_):
    cx, y, cz, slit = spot_
    c = Clay(153)
    tilt = math.radians(44)
    o = np.array((0, math.sin(tilt), math.cos(tilt)))
    at = lambda d: o * d
    c.tube([at(-3.4), at(-3.0), at(1.0), at(1.3), at(5.4), at(5.7), at(9.4), at(9.9)], [0.62, 0.72, 0.72, 0.98, 0.98, 1.2, 1.2, 1.42], BRASS, 16, caps=(True, False))
    for d, r in ((1.2, 1.02), (5.6, 1.26), (9.8, 1.48)):
        torus(c, tuple(at(d)), r, 0.2, TRIM if d < 9 else BRASS, 18, 5, tuple(o))
    c.disc(1.3, tuple(at(9.75)), 'glow_ice', 18, tuple(o))
    for s in (-1, 1):
        c.tube([(s * 1.15, 0.4, 0.2), (s * 1.3, -1.4, -0.4), (s * 1.6, -3.0, -0.8)], 0.2, TIMBER, 6)
    solid_star(c, tuple(at(3.4) + np.array((0, 1.05, -0.95))), 0.5, STAR, 0.3)
    k.proto('telescopio', c, reach=700)
    k.mover('telescopio', ['telescopio'], 'swing', at=rounded((cx, y + 2.6, cz)), yaw=round(slit, 4), axis='y', angle=0.13, period=5.0)
    k.lamp((cx + math.sin(slit) * 7.6, y + 4.0, cz + math.cos(slit) * 7.6), '#a8e4ff', 90, 0.4)


def skybridge(k, a, b, y, w=2.6, name='passarela', m=TEAL):
    c = Clay(154 + int(y))
    ra, rb = float(a.radius(y)), float(b.radius(y))
    pa, pb = np.array(a.middle(y), float), np.array(b.middle(y), float)
    way = pb - pa
    long = float(np.linalg.norm(way))
    u = way / long
    p, q = pa + u * (ra - 0.3), pb - u * (rb - 0.3)
    mid, half = (p + q) / 2, float(np.linalg.norm(q - p)) / 2
    yaw = math.atan2(u[0], u[1])
    with c.at(mid[0], y, mid[1], yaw):
        zs = np.linspace(-half, half, 11)
        lift = np.sqrt(np.maximum(0, 1 - (zs / half) ** 2))
        for s in (-1, 1):
            low = np.stack([np.full(11, s * w / 2), -half * 0.55 * (1 - lift) - 0.55, zs], 1)
            high = np.stack([np.full(11, s * w / 2), np.full(11, 1.0), zs], 1)
            top = np.stack([np.full(11, s * w / 2), np.full(11, 2.7), zs], 1)
            c.sheet(np.stack([low, high, top]), CREAMY, (s, 0, 0))
            c.rail([(s * (w / 2 + 0.06), 0.1, -half), (s * (w / 2 + 0.06), 0.1, half)], 0.3, 0.26, TRIM, (0, 1, 0), 0.05, caps=(False, False))
            many = max(1, int(half * 2 / 2.3))
            for j in range(many):
                pane(c, 'arch', (s * (w / 2 - 0.01), 0.55, (j - (many - 1) / 2) * 2.2), s * math.pi / 2, 0.76, lit(c.rng, 0.05), sill=False)
        under = np.stack([np.stack([np.full(11, x_), -half * 0.55 * (1 - lift) - 0.55, zs], 1) for x_ in (-w / 2, w / 2)])
        c.sheet(under, RUBBLE, (0, -1, 0))
        roof(c, w, -half, half, 2.7, 1.9, m, 0.5, 7, 3, 1.3, 0.2, 0.2, 0.0)
    k.clay(c, f'torre:{name}')


def roost(k, t):
    c = Clay(161)
    x, z = OWLS
    a = towards(x, z)
    rng = random.Random(12)
    made = 0
    for row in range(4):
        y = 41.2 + row * 2.55
        for q in range(11):
            at = a + (q + (row % 2) * 0.5) * TAU / 11
            if (row * 11 + q) % 3 == 0:
                continue
            o = heading(at)
            p = t.spot(y - 0.12, at, 0.0)
            c.tube([p + o * 0.05, p + o * 0.85], [0.075, 0.06], TIMBER, 6)
            bead(c, tuple(p + o * 0.88), 0.09, BRASS, 5, 3)
            for j in range(rng.choice((2, 3, 4))):
                d = heading(at + rng.uniform(-0.9, 0.9))
                c.tube([p + (0, 0.12, 0) + o * 0.1, p + d * 0.42 + (0, rng.uniform(-0.25, 0.1), 0)], [0.05, 0.015], 'thatch', 4, caps=(False, False))
            if (row + q) % 4 == 1:
                with c.at(*(p + o * 0.36 + (0, 0.16, 0)), yaw=at, pitch=-0.5, roll=rng.uniform(-0.4, 0.4)):
                    c.box((0.5, 0.34, 0.03), (0, 0, 0), 'cloth_white', c=0.01)
                    c.disc(0.07, (0, 0, 0.025), 'cloth_red', 7)
            if (row + q) % 2 == 0 and made < 10 and math.hypot(p[0] - 263.6, p[2] - 115.6) > 3.4:
                made += 1
                seat(k, tuple(p + o * 0.62 + (0, 0.07, 0)), at, kind='owl')
    k.clay(c, 'torre:poleiros', detail=True)
