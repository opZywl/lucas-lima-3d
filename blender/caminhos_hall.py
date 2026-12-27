from caminhos_bridges import *

EAVE, HALF, RISE, POST = 4.95, 5.75, 4.9, 4.3
CURVE = eave(HALF, RISE, 0.28, 7)


def under(x):
    return EAVE + float(np.interp(abs(x), [p[0] for p in CURVE], [p[1] for p in CURVE]))


def drum(c, road, s, u, top=-1.3, r=1.1, seed=0):
    x, z = road.flat(s, u)
    crown = road.y(s) + top
    low = min(float(road.terrain.height(x + dx, z + dz)) for dx, dz in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))
    if crown - low < 0.9:
        c.block((1.9, crown - low + 0.9, 1.9), MOSS, 0.14, 0.06, (x, (crown + low - 0.9) / 2, z), road.basis(s), scale=2, bottom=False)
        return
    low -= 0.8
    tall = crown - low

    def place(k, y, d):
        a = -k / r
        q = r + d + (tall - y) * 0.05
        return np.array([x + math.cos(a) * q, low + y, z + math.sin(a) * q])
    stones(c, place, TAU * r, tall, (1.1, 0.62), (ROCK, MOSS), 0.1, seed=seed, scale=2)
    backing(c, place, TAU * r, tall, cols=8, rows=2)
    c.lathe([(r * 0.9, crown - 0.16), (r + 0.17, crown - 0.12), (r + 0.17, crown + 0.06), (0.0, crown + 0.09)], ROCK, 9, (x, 0, z))


def skirt(c, road, s0, s1, side, face, size=(1.05, 0.55), seed=0):
    ss = np.arange(s0, s1 + 0.1, 0.5)
    ground = [float(road.ground(s, side * (face + 0.1))[1]) for s in ss]
    tall = max(road.deck(s) - 0.1 - g for s, g in zip(ss, ground)) + 0.5

    def wall(k, y, d):
        s = s0 + k if side > 0 else s1 - k
        x, z = road.flat(s, side * (face + d + (tall - y) * 0.05))
        return np.array([x, road.deck(s) - 0.1 - tall + y, z])

    def keep(k, y, w, h):
        s = s0 + k if side > 0 else s1 - k
        return road.deck(s) - 0.1 - tall + y + h / 2 > float(np.interp(s, ss, ground)) - 0.3
    stones(c, wall, s1 - s0, tall, size, (ROCK, MOSS), 0.09, seed=seed, keep=keep)
    backing(c, wall, s1 - s0, tall, cols=max(2, int((s1 - s0) / 2.5)), rows=2, keep=lambda k, y, w, h: keep(k, y + 0.8, w, h))


def frame(c, road, s, seed):
    with c.at(road.at(s), basis=road.basis(s)):
        c.beam((-5.35, -1.1, 0), (5.35, -1.1, 0), 0.42, 0.42, TIMBER, 0.06, tip=False, ends=False)
        for side in (-1, 1):
            x = side * POST
            carve(c, (side * 5.3, -1.1, 0), [(0, 0.42), (0.1, 0.3), (0.2, 0.44), (0.42, 0.36), (0.52, 0.1)], TIMBER, 0.2, np.stack([(0, 0, side), (side, 0, 0), (0, 1.0, 0)], 1))
            carve(c, (x, -1.0, 0), [(0, 0.46), (1.9, 0.44), (1.98, 0.33), (2.06, 0.44), (4.0, 0.42), (4.08, 0.32), (4.16, 0.42), (6.35, 0.4)], TIMBER, 0.18, caps=(False, False))
            carve(c, (x, 0.35, 0), [(0, 0.47), (0.12, 0.47)], IRON, 0.18, caps=(True, True))
            brace(c, (x, 3.2, 0), (side * 2.1, 6.72, 0), 0.24, -0.55, TIMBER, 4, 0.28, up=(-side, 0.6, 0))
            brace(c, (x + side * 0.1, 3.5, 0), (side * (HALF - 0.4), EAVE + 0.02, 0), 0.18, -0.5, TIMBER, 3, 0.2, up=(side, 0.4, 0))
            c.path_beam([(q * side, EAVE + y - 0.2, 0) for q, y in CURVE], 0.22, 0.26, TIMBER, 0.03, closed_ends=False)
        c.beam((-2.55, 6.85, 0), (2.55, 6.85, 0), 0.28, 0.36, TIMBER, 0.05, tip=False)
        c.beam((0, 6.9, 0), (0, EAVE + RISE - 0.15, 0), 0.24, 0.24, TIMBER, 0.04, tip=False, ends=False)


def flake(c, at, size, m='planks_red', z=0.0):
    x, y, d = at
    ring = [(x + math.cos(a) * size, y + math.sin(a) * size, d) for a in np.linspace(0, TAU, 13)[:-1]]
    c.path_beam(ring + ring[:1], 0.13, 0.13, m, 0.02, up=(0, 0, 1), closed_ends=False)
    for k in range(3):
        a = math.pi * k / 3 + math.pi / 2
        ux, uy = math.cos(a), math.sin(a)
        c.beam((x - ux * size, y - uy * size, d), (x + ux * size, y + uy * size, d), 0.12, 0.1, m, 0.015, up=(0, 0, 1), ends=False)
        for sg in (-1, 1):
            for turn in (-0.7, 0.7):
                px, py = x + ux * sg * size * 0.5, y + uy * sg * size * 0.5
                q = a + (0 if sg > 0 else math.pi) + turn
                c.beam((px, py, d), (px + math.cos(q) * size * 0.36, py + math.sin(q) * size * 0.36, d), 0.09, 0.09, m, 0.0, up=(0, 0, 1))


def gable(c, b, road, s, way):
    base = road.basis(s) if way < 0 else road.basis(s) @ rotation(math.pi)
    o = road.at(s)
    yaw = road.yaw(s) + (math.pi if way < 0 else 0)
    top = EAVE + RISE
    with c.at(o, basis=base):
        for side in (-1, 1):
            path = [(q * side, EAVE + y + 0.02, 0.95) for q, y in CURVE]
            tip = np.array(path[-1]) - np.array(path[-2])
            path.append(tuple(np.array(path[-1]) + unit(tip) * 0.3 + (0, 0.12, 0)))
            c.path_beam(path, 0.16, 0.52, TIMBER, 0.03, width_at=lambda t: (1.0, 1.0 - 0.3 * t))
            c.path_beam([(x, y + 0.22, z + 0.02) for x, y, z in path], 0.3, 0.08, 'planks_red', 0.0)
            horn(c, (side * 0.18, top + 0.05, 0.95), (side * 0.62, 0.78, 0), size=1.55, w=0.34, h=0.24)
            horn(c, (side * POST, 5.42, 0.7), (0, 0, 1), size=0.8, w=0.34, h=0.34)
            c.beam((side * 3.4, 6.35, 0.5), (side * 5.35, 6.35 - 1.2, 0.5), 0.2, 0.26, TIMBER, 0.04)
        for x in np.arange(-2.52, 2.6, 0.42):
            low, high = 6.95, under(x) - 0.1
            if high - low > 0.25:
                c.beam((x, low, 0.18), (x, high, 0.18), 0.4, 0.08, PALE, 0.015, up=(0, 0, 1), wobble=0.02, ends=False)
        c.beam((-3.3, 6.78, 0.3), (3.3, 6.78, 0.3), 0.4, 0.5, 'planks_red', 0.05)
        flake(c, (0, 8.05, 0.38), 0.66, 'planks_weathered')
        garland(c, (-4.1, 6.1, 0.42), (0, 6.62, 0.6), 0.42, 0.15, step=0.6)
        garland(c, (0, 6.62, 0.6), (4.1, 6.1, 0.42), 0.42, 0.15, step=0.6)
        for x, y in ((-4.1, 6.12), (0, 6.68), (4.1, 6.12)):
            bow(c, (x, y, 0.72 if x == 0 else 0.62), np.eye(3), 0.5)
        for side in (-1, 1):
            cap(c, (side * 5.3, -0.83, 0), 0.9, 0.5, 0.12)
    b.hang.append(('lantern_big', o + base @ np.array([0, 6.5, 0.32]), yaw, 1.1))
    for side in (-1, 1):
        b.point('flag', o + base @ np.array([side * 4.95, 5.18, 0.66]), yaw, width=0.8, height=2.9, color='#a5171c', style='banner')


def blanket(c, road, s0, s1, side, thick, seed):
    curve = np.array(eave(HALF * 1.02, RISE, 0.28, 8))
    ss = road.steps(s0, s1, 1.25)
    g = []
    for i, (x, y) in enumerate(curve):
        t = i / 8
        row = []
        for s in ss:
            k = fractal(x * side + seed, s, 1.6, seed + 3, 3)
            edge = min(1.0, (min(s - s0, s1 - s) + 0.05) / 0.6)
            lip = max(-0.7, min(1.0, 1 - max(0.0, (t - 0.78 + k * 0.34) / 0.22)))
            lift = 0.06 + thick * (0.8 + k * 0.6) * lip * (0.4 + 0.6 * edge) - 0.05 * (1 - max(0, lip))
            row.append(road.at(s, side * x, EAVE + y + lift))
        g.append(row)
    c.sheet(g, SNOW, flip=side > 0)


def cover(c, road, stations, seed):
    s0, s1 = stations[0] - 0.95, stations[-1] + 0.95
    ss = road.steps(s0, s1, 2.4)
    for side in (-1, 1):
        g = [[road.at(s, side * x, EAVE + y - 0.04) for s in ss] for x, y in CURVE]
        c.sheet(g, PALE, uv=[[(s, i * 0.42) for s in ss] for i in range(len(CURVE))], flip=side < 0, dark=np.full((len(CURVE), len(ss)), 0.15))
        c.path_beam([road.at(s, side * (HALF + 0.03), EAVE - 0.1) for s in ss], 0.09, 0.24, TIMBER, 0.0)
        blanket(c, road, s0, s1, side, 0.36, seed + side)
        lower = [(x * side, y) for x, y in eave(HALF, RISE, 0.28, 9)[-5:]]
        cuts = [s0] + list(stations[1:-1]) + [s1]
        for i, (p, q) in enumerate(zip(cuts, cuts[1:])):
            mid = (p + q) / 2
            with c.at(road.at(mid, 0, EAVE), basis=road.basis(mid)):
                shingles(c, lower, q - p, 3, 0.6, PALE, seed=seed + i * 7 + side)
            icicles(c, road.at(p, side * (HALF - 0.02), EAVE - 0.18), road.at(q, side * (HALF - 0.02), EAVE - 0.18), 9, 0.5, seed=seed + i + side * 50)
        for x, y in ((POST, 5.42), (2.7, under(2.7) - 0.38)):
            for p, q in zip(stations, stations[1:]):
                c.beam(road.at(p, side * x, y), road.at(q, side * x, y), 0.26, 0.3, TIMBER, 0.04, tip=False, ends=False)
    c.path_beam([road.at(s, 0, EAVE + RISE + 0.06) for s in [s0 - 0.5] + list(stations) + [s1 + 0.5]], 0.34, 0.4, TIMBER, 0.05)


def railing(c, b, road, spots, u, cross=True, posts=False, snow=True):
    tips = []
    for i, s in enumerate(spots):
        if posts:
            rail_post(c, road, s, u, 1.3, 0.3, 'knob' if i % 2 else 'spire', TIMBER, 0.04)
        tips.append(s)
    for p, q in zip(tips, tips[1:]):
        for y, w, h in ((1.06, 0.16, 0.2), (0.5, 0.12, 0.17)):
            c.beam(road.at(p, u, y), road.at(q, u, y), w, h, TIMBER, 0.025, wobble=0.03, tip=False, ends=False)
        if cross:
            for y0, y1, d in ((0.12, 1.0, -0.05), (1.0, 0.12, 0.05)):
                c.beam(road.at(p + 0.2, u + d, y0), road.at(q - 0.2, u + d, y1), 0.06, 0.13, TIMBER, 0.0, ends=False)
        if snow:
            m = (p + q) / 2
            cap(c, road.at(m, u, 1.15), 0.2, (q - p) * 0.8, 0.1, road.basis(m), seed=int(m))
    rail_boxes(b, road, spots[0], spots[-1], u, 1.2, 0.42)


def northwest(b, net, c):
    road = net['ring_nw']
    a, z = road.spans[0]
    hw, face = road.half(a), road.half(a) + 0.72
    start, stop = a + 16.6, a + 39.4
    yard = z - 16.0
    head, tail = road.landfall(a, -1), road.landfall(z, 1)
    planking(c, road, head, tail, hw, 0.36, 0.34, seed=9)
    soffit(c, road, start - 1, z + 0.6, hw + 0.3)
    deck_boxes(b, road, head - 1.0, tail + 1.0, hw + 0.5)
    for s in (head - 0.12, tail + 0.12):
        c.beam(road.at(s, -hw - 0.4, -0.12), road.at(s, hw + 0.4, -0.12), 0.42, 0.3, TIMBER, 0.03, segments=3, wobble=0.02)
    stations = list(np.linspace(start, stop, 7))
    feet = {-1: [a + 16.6, a + 24.6, a + 32.6, a + 48.8], 1: [a + 14.6, a + 21.2, a + 40.6, a + 48.4]}
    channel = {-1: (2, 3), 1: (1, 2)}
    for side in (-1, 1):
        for i, s in enumerate(feet[side]):
            u = side * (hw + 0.15)
            drum(c, road, s, u, seed=i * 3 + side)
            wide = i in channel[side]
            for reach, y, w in ((4.4 if wide else 2.6, -0.78, 0.44), (2.5 if wide else 1.5, -1.12, 0.5)):
                p, q = road.at(s - reach, u, y), road.at(s + reach, u, y)
                p[1] = q[1] = road.y(s) + y
                c.beam(p, q, w, 0.34, TIMBER, 0.07)
    for u in (-hw - 0.15, -hw * 0.36, hw * 0.36, hw + 0.15):
        cuts = [start - 0.6] + feet[1 if u > 0 else -1][1:] + [z + 0.3]
        for p, q in zip(cuts, cuts[1:]):
            c.log(road.at(p, u, -0.36), road.at(q, u, -0.36), 0.26, 0.24, 'log_wall', 8, 1, 0.05, lip=0)
    for s in stations:
        frame(c, road, s, int(s))
    cover(c, road, stations, 31)
    gable(c, b, road, stations[0], -1)
    gable(c, b, road, stations[-1], 1)
    for k in (1, 3, 5):
        b.hang.append(('lantern_big', road.at(stations[k], 0, 6.62), road.yaw(stations[k]), 1.0))
    for side in (-1, 1):
        railing(c, b, road, stations, side * POST)
        parapet(c, b, road, a - 0.2, start - 0.45, side, hw, face)
        skirt(c, road, a - 0.6, start - 0.2, side, face, seed=70 + side)
        pillar(c, b, road, a + 0.3, side * (hw + 0.5))
    railing(c, b, road, road.steps(stop + 0.3, z + 0.4, 3.4), hw + 0.42, posts=True)
    railing(c, b, road, [stop + 0.3, yard], -hw - 0.42, posts=True)
    abutment(c, road, start - 0.4, 1, face, flanks=False)
    abutment(c, road, z - 4.6, -1, face, flanks=False)
    skirt(c, road, z - 4.4, z + 0.6, 1, face, seed=81)
    wheel_guard(c, road, a - 0.8, z + 0.8, hw + 0.02)
    wheel_guard(c, road, a - 0.8, yard, -hw - 0.02)
    for s, r in (((a + z) / 2, 15), (a + 8, 12), (z - 8, 13), (z - 6, 14)):
        b.data['clear'].append(rounded((*road.xz(s), r)))


def build(b, net):
    c = Clay('ponte_northwest', 13)
    northwest(b, net, c)
    log(f'ponte northwest: {c.triangles()} triangulos')
    return [c]
