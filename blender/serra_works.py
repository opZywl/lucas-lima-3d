from serra_props import *


def ring_stones(c, radius, y0, y1, size=(0.6, 0.34), seed=0, taper=0.0, m=(ROCK, WARM), bulge=0.08, center=(0, 0, 0), sweep=TAU, start=0.0, inner=False):
    h = y1 - y0
    k = -1 if inner else 1
    run = radius * sweep

    def place(x, y, z):
        a = start + x / radius
        r = radius - taper * y / h + z * k
        return center[0] + math.sin(a) * r * k, center[1] + y0 + y, center[2] + math.cos(a) * r
    stones(c, place, run, h, size, m, bulge, seed=seed)
    n = max(8, int(run / 0.9))
    g = [[place(run * j / n, h * i / 2, -0.05) for j in range(n + 1)] for i in range(3)]
    c.sheet(g, m[1], dark=np.full((3, n + 1), 0.5))


def cloth(c, corners, m, sag_=0.25, nu=6, nv=4, stripes=None, scallop=0.0, seed=0, both=True):
    a, b, d, e = (np.asarray(p, float) for p in corners)
    g = []
    for i in range(nv + 1):
        v = i / nv
        row = []
        for j in range(nu + 1):
            u = j / nu
            p = lerp(lerp(a, b, u), lerp(e, d, u), v)
            p = p - np.array([0, sag_ * 4 * u * (1 - u) * (0.35 + 0.65 * v) + sag_ * 0.6 * 4 * v * (1 - v), 0])
            row.append(p)
        g.append(row)
    g = np.array(g)
    kinds = stripes or (m,)
    for j in range(nu):
        part = g[:, j:j + 2]
        pick = kinds[j % len(kinds)]
        c.sheet(part, pick)
        if both:
            c.sheet(part - (0, 0.012, 0), pick, flip=True, dark=np.full((nv + 1, 2), 0.2))
        if scallop:
            p, q = g[-1, j], g[-1, j + 1]
            tip = (p + q) / 2 - (0, scallop, 0)
            low = [p - (0, scallop * 0.55, 0), tip, q - (0, scallop * 0.55, 0)]
            pts = [p, low[0], low[1], low[2], q]
            c.raw(np.array(pts + pts), [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)], pick)


def anvil(c, at=(0, 0, 0), yaw=0.0):
    with c.at(at, yaw=yaw):
        stool(c, (0, 0, 0), 0.32, 0.55)
        c.block((0.36, 0.08, 0.3), IRON, 0.02, 0.0, (0, 0.59, 0))
        carve(c, (0, 0.62, 0), [(0, 0.24), (0.08, 0.16), (0.16, 0.2)], IRON)
        c.block((0.52, 0.13, 0.22), IRON, 0.025, 0.0, (-0.03, 0.83, 0))
        c.rings([[(0.2 + 0.32 * t, 0.86 + math.sin(a) * 0.065 * (1 - t) + 0.01 * t, math.cos(a) * 0.1 * (1 - t)) for a in np.linspace(0, TAU, 9)[:-1]] for t in (0, 0.5, 0.96)], IRON)


def bellows(c):
    outline = [(0.0, -0.95), (0.12, -0.7), (0.42, -0.35), (0.5, 0.05), (0.4, 0.42), (0.12, 0.6), (-0.12, 0.6), (-0.4, 0.42), (-0.5, 0.05), (-0.42, -0.35), (-0.12, -0.7)]
    flat = rotation(0, -math.pi / 2)
    c.slab([(x, -z) for x, z in outline], 0.06, BRIGHT, 0.015, flat, (0, 0.0, 0))
    c.slab([(x, -z) for x, z in outline], 0.06, BRIGHT, 0.015, flat @ rotation(0.0, 0.16), (0, 0.42, 0.06))
    rows = []
    for i in range(7):
        t = i / 6
        k = 0.93 - 0.12 * (i % 2)
        rows.append([(x * k, 0.03 + (0.36 + (z + 0.2) * 0.17) * t, z * k) for x, z in outline] + [(outline[0][0] * k, 0.03 + (0.36 + (outline[0][1] + 0.2) * 0.17) * t, outline[0][1] * k)])
    c.sheet(rows, 'terracotta', flip=False, dark=np.full((7, len(outline) + 1), 0.3))
    c.log((0, 0.06, -0.9), (0, 0.02, -1.35), 0.055, 0.035, IRON, 7, lip=0)


def forge(b, at, yaw):
    c = Clay('forja', 21)
    w, d = 7.4, 6.2
    with c.at(at, yaw=yaw):
        plinth(c, w + 0.3, d + 0.3, 0.22, (0.8, 0.4), 4, skip=(FRONT, -w, w), deep=0.25)
        roof = fitted(d + 2.4, w / 2 + 1.0, 4.6, w / 2, 3.05, lift=0.9, flare=0.3, prow=0.8, tip=0.3)
        u = d / roof.length
        cover(c, roof, 9, 0.6, 'roof_shingles', 0.06, 33)
        lining(c, roof)
        trim(c, roof, TIMBER, 0.42, 0.13, 0.32, 0.0, 0.9, 6, 0.6)
        for x in (-1, 1):
            for z in (-1, 0, 1):
                if z == 1 and x == 1:
                    continue
                post(c, (x * w / 2, 0.2, z * d / 2), 2.75, 0.36, 'flat', foot=0.3, band=False)
            c.beam((x * w / 2, 3.0, -d / 2 - 0.7), (x * w / 2, 3.0, d / 2 + 0.6), 0.32, 0.34, TIMBER, 0.05)
            for z in (-1, 1):
                brace(c, (x * w / 2, 2.0, z * (d / 2 - 0.1)), (x * w / 2, 2.88, z * (d / 2 - 1.1)), 0.18, 0.5, TIMBER, 5, up=(0, 0.7, z * -0.7))
        with c.at((0, 0, -d / 2), yaw=FRONT):
            c.beam((-w / 2 - 0.6, 3.1, 0), (w / 2 + 0.6, 3.1, 0), 0.36, 0.42, TIMBER, 0.06, bow=0.22, segments=6)
            for s in (-1, 1):
                brace(c, (s * w / 2, 1.9, 0), (s * (w / 2 - 1.25), 3.05, 0), 0.2, 0.55, TIMBER, 6, up=(-s * 0.7, 0.7, 0))
            boards(c, -w / 2, w / 2, 3.35, lambda x: roof.height(-x, u) - 0.12, 'planks_red', 0.36, 0.07, 5, peak=0, holes=((-0.55, 0.55, 4.2, 5.4),))
            hoop(c, (0, 4.8, 0.05), 0.62, 0.18, 0.22, TIMBER, 14)
        with c.at((0, 0, d / 2), yaw=BACK):
            boards(c, -w / 2, w / 2, 0.2, lambda x: roof.height(x, u) - 0.12, 'planks_red', 0.45, 0.08, 6, peak=0)
        with c.at((0, 0, d / 2 - 0.1), yaw=FRONT):
            boards(c, -w / 2, w / 2, 0.2, 3.3, (PALE, BRIGHT), 0.5, 0.05, 7)
        with c.at((-w / 2, 0, d / 4), yaw=LEFT):
            logs(c, -d / 4, d / 4, 0.25, 2.9, 0.16, 'bark', 0.05, 8)
        with c.at((1.3, 0.2, 1.75)):
            for yaw_, run, reach in ((FRONT, 2.5, 1.5), (RIGHT, 1.5, 2.5), (LEFT, 1.5, 2.5)):
                with c.at((0, 0, 0), yaw=yaw_):
                    stones(c, lambda x, y, q: (x - run / 2, y, reach / 2 + q), run, 0.95, (0.5, 0.3), (ROCK, WARM), 0.08, seed=int(yaw_ * 9) + 3)
            c.sheet([[(-1.25, 0.86, -0.75), (1.25, 0.86, -0.75)], [(-1.25, 0.86, 0.75), (1.25, 0.86, 0.75)]], 'gravel', flip=True, dark=np.full((2, 2), 0.75))
            for i in range(16):
                a, q = c.rng.uniform(0, TAU), c.rng.uniform(0.05, 0.55)
                c.boulder(c.rng.uniform(0.07, 0.13), 'gravel', 1, (1, 0.7, 1), 0.3, (math.cos(a) * q * 1.3, 0.92, math.sin(a) * q), dark=0.6)
            hood = [[(-1.35, 2.15, -0.9), (1.35, 2.15, -0.9), (1.35, 2.15, 0.8), (-1.35, 2.15, 0.8), (-1.35, 2.15, -0.9)], [(-1.3, 2.45, -0.85), (1.3, 2.45, -0.85), (1.3, 2.45, 0.8), (-1.3, 2.45, 0.8), (-1.3, 2.45, -0.85)], [(-0.55, 3.7, -0.2), (0.55, 3.7, -0.2), (0.55, 3.7, 0.75), (-0.55, 3.7, 0.75), (-0.55, 3.7, -0.2)]]
            c.sheet(hood, 'metal_rust', flip=True)
            c.sheet(np.array(hood) * (0.97, 1, 0.97) - (0, 0.02, 0), 'metal_black')
            top = chimney(c, 0, 0.3, 3.4, 8.6, 1.15, 12)
        for s in (-1, 1):
            c.log((1.3 + s * 1.28, 0.2, 0.9), (1.3 + s * 1.28, 2.3, 0.9), 0.1, 0.09, IRON, 8)
        anvil(c, (-0.7, 0.2, -0.6), 0.5)
        with c.at((-2.4, 0.2, 2.45)):
            c.beam((-1.0, 0.9, 0), (1.0, 0.9, 0), 0.7, 0.12, BRIGHT, 0.025)
            for x in (-0.85, 0.85):
                c.beam((x, 0, 0), (x, 0.85, 0), 0.5, 0.16, TIMBER, 0.03, up=(0, 0, 1))
            c.beam((-1.05, 1.9, 0.33), (1.05, 1.9, 0.33), 0.06, 0.16, TIMBER, 0.02)
            for i in range(7):
                x = -0.9 + i * 0.3
                k = c.rng.uniform(0.45, 0.7)
                c.beam((x, 1.86, 0.27), (x + c.rng.uniform(-0.04, 0.04), 1.86 - k, 0.27), 0.035, 0.03, IRON, 0.0)
                c.block((0.13, 0.07, 0.05), IRON, 0.012, 0.0, (x, 1.86 - k, 0.26))
            c.block((0.3, 0.2, 0.22), IRON, 0.02, 0.0, (0.5, 1.06, 0.0))
        barrel(c, (0.3, 0.2, -1.1), 0.4, 0.8, lid=False)
        disc(c, (0.3, 0.93, -1.1), 0.31, 'glass_dark', 12, rotation(0, -math.pi / 2))
        with c.at((2.9, 0.2, -1.4), yaw=0.5):
            for x in (-0.28, 0.28):
                c.beam((x * 1.5, 0, -0.4), (x, 0.85, 0), 0.1, 0.1, TIMBER, 0.0)
                c.beam((x * 1.5, 0, 0.4), (x, 0.85, 0), 0.1, 0.1, TIMBER, 0.0)
            hoop(c, (0, 0.8, 0), 0.24, 0.44, 0.13, 'granite_rough', 16, rotation(RIGHT))
            c.beam((-0.4, 0.8, 0), (0.45, 0.8, 0), 0.05, 0.05, IRON, 0.0)
        for i in range(5):
            c.beam((-w / 2 + 0.35 + i * 0.09, 0.2, -d / 2 + 0.6), (-w / 2 + 0.1 + i * 0.05, 2.5, -d / 2 + 0.75), 0.04, 0.04, IRON, 0.0)
    b.clay(c)
    place = lambda x, y, z: (at[0] + turned(yaw, x, y, z)[0], at[1] + y, at[2] + turned(yaw, x, y, z)[2])
    p = Clay('fole', 22)
    bellows(p)
    b.proto('fole', p, reach=90)
    b.mover('fole', ['fole'], 'swing', at=place(-0.55, 1.02, 1.85), yaw=yaw - RIGHT, angle=0.1, period=2.6, axis='x', steady=True)
    b.wall(at, yaw, 1.3, 0.7, 1.75, (1.35, 0.75, 0.85), surface='stone')
    b.wall(at, yaw, 0, 1.6, d / 2, (w / 2, 1.6, 0.25))
    b.wall(at, yaw, -w / 2, 1.5, d / 4, (0.25, 1.5, d / 4))
    b.wall(at, yaw, -0.7, 0.6, -0.6, (0.35, 0.6, 0.35), surface='metal')
    for x in (-1, 1):
        q = place(x * w / 2, 1.5, -d / 2)
        b.collider('cylinder', q, radius=0.32, height=3.0, surface='wood')
    b.point('fire', place(1.3, 1.12, 1.75), size=0.9)
    b.point('smoke', place(1.3, 9.2, 2.05), size=1.0)
    return place


def wheel(c, r=3.6, w=1.35):
    b = rotation(RIGHT)
    for x in (-w / 2 + 0.08, w / 2 - 0.08):
        hoop(c, (x, 0, 0), r - 0.18, 0.3, 0.12, TIMBER, 24, b)
        hoop(c, (x, 0, 0), r * 0.62, 0.2, 0.1, BRIGHT, 20, b)
        for i in range(4):
            a = math.pi * i / 4 + 0.2
            d = np.array([0, math.cos(a), math.sin(a)]) * (r - 0.1)
            c.beam((x, -d[1], -d[2]), (x, d[1], d[2]), 0.17, 0.13, TIMBER, 0.025, up=(1, 0, 0))
    for i in range(16):
        a = TAU * i / 16
        n, t = np.array([0, math.cos(a), math.sin(a)]), np.array([0, -math.sin(a), math.cos(a)])
        base = np.stack([np.array([1.0, 0, 0]), n, np.cross((1, 0, 0), n)], 1)
        c.slab([(-w / 2, -0.32), (w / 2, -0.32), (w / 2, 0.34), (-w / 2, 0.34)], 0.07, PALE if i % 3 else BRIGHT, 0.012, base, n * (r + 0.02), grain='x', wobble=0.015)
        c.beam(n * (r - 0.55) + t * 0.05 - (w / 2, 0, 0), n * (r - 0.55) + t * 0.05 + (w / 2, 0, 0), 0.08, 0.1, TIMBER, 0.0)
    c.log((-w / 2 - 2.6, 0, 0), (w / 2 + 0.45, 0, 0), 0.24, 0.22, TIMBER, 10)
    hoop(c, (0, 0, 0), 0.32, 0.26, w + 0.12, IRON, 12, b)


def sawmill(b, at, wheel_at):
    c = Clay('serraria', 23)
    x0, y0, z0 = at
    w, d = 7.0, 9.4
    with c.at(at):
        plinth(c, w + 0.3, d + 0.3, 5.2, (1.15, 0.6), 7, 0.14, batter=0.55, deep=0.6, faces=(RIGHT, FRONT, BACK))
        y = 5.2
        roof = fitted(d + 2.2, w / 2 + 1.0, 4.7, w / 2, y + 2.55, lift=0.9, flare=0.28, prow=0.8, tip=0.3)
        u = d / roof.length
        for yaw, run, reach, end in ((FRONT, w, d, True), (BACK, w, d, True)):
            with c.at((0, 0, 0), yaw=yaw):
                with c.at((0, 0, reach / 2)):
                    boards(c, -w / 2, w / 2, y, lambda q: roof.height(q if yaw == BACK else -q, u) - 0.12, 'planks_deck', 0.4, 0.07, 61 + int(yaw), peak=0, holes=((-1.35, 1.35, y + 0.0, y + 2.25),) if yaw == BACK else ())
                    framing(c, w, y, y + 2.45, roof, u, 5, False, None)
                    if yaw == BACK:
                        c.fan([(-1.35, y, -0.4), (1.35, y, -0.4), (1.35, y + 2.25, -0.4), (-1.35, y + 2.25, -0.4)], TIMBER, dark=0.85)
                        for s in (-1, 1):
                            c.beam((s * 1.42, y, 0.1), (s * 1.42, y + 2.35, 0.1), 0.22, 0.26, TIMBER, 0.03, up=(0, 0, 1))
                    porthole(c, 0, y + 4.1, 0.5, z=0.09, spokes=3)
        for yaw in (RIGHT, LEFT):
            with c.at((0, 0, 0), yaw=yaw):
                boards(c, -d / 2, d / 2, y, y + 2.5, 'planks_deck', 0.5, 0.07, 71, z=w / 2)
                with c.at((0, 0, w / 2)):
                    for q in (-2.8, 0, 2.8) if yaw == RIGHT else ():
                        window(c, q, y + 1.35, 0.9, 1.0, 'planks_green' if q else None, z=0.09, seed=3)
        cover(c, roof, 9, 0.6, 'roof_clay', 0.06, 63)
        lining(c, roof)
        trim(c, roof, TIMBER, 0.4, 0.13, 0.32, 0.9, 0.0, 6, 0.55, lean=False)
        for x in (-1, 1):
            for z in (-1, 1):
                c.beam((x * w / 2, y - 0.2, z * d / 2), (x * (w / 2 + 0.08), y + 2.85, z * d / 2), 0.42, 0.42, TIMBER, 0.07, up=(0, 0, 1))
        with c.at((0, y, d / 2)):
            for i in range(7):
                c.beam((-2.9, -0.02, 0.35 + i * 0.44), (2.9, -0.02, 0.35 + i * 0.44), 0.42, 0.1, DECK, 0.02, dark=c.rng.uniform(0, 0.2))
            for x in (-2.6, 0, 2.6):
                c.beam((x, -0.17, -0.3), (x, -0.17, 3.2), 0.24, 0.24, TIMBER, 0.04)
                c.beam((x, -5.4, 2.9), (x, -0.1, 2.9), 0.32, 0.32, TIMBER, 0.05, up=(0, 0, 1))
            c.log((-0.2, 0.62, -1.2), (-0.2, 0.6, 2.9), 0.34, 0.31, 'bark', 11, 2, 0.05, cap_m='wood_plain')
            for z in (0.4, 2.3):
                c.beam((-1.0, 0.22, z), (0.6, 0.22, z), 0.2, 0.3, TIMBER, 0.03)
            hoop(c, (0.5, 0.85, 1.2), 0.4, 0.72, 0.012, 'metal_brushed', 22, rotation(RIGHT))
            for i in range(5):
                c.beam((1.75, 0.1 + i * 0.09, 0.2), (1.8, 0.1 + i * 0.09, 3.0), 0.9 - i * 0.05, 0.07, 'wood_plain', 0.012)
            rail(c, (-2.9, 0, 3.3), (2.9, 0, 3.3), 0.95, 1.45)
        chute = [(w / 2 + 1.9, y + 1.75, -d / 2 - 4.5), (w / 2 + 1.75, y + 1.5, -1.6)]
        a, e = (np.array(p) for p in chute)
        f = unit(e - a)
        for s in (-1, 1):
            c.beam(a + (s * 0.45, 0.18, 0), e + (s * 0.45, 0.18, 0), 0.08, 0.5, PALE, 0.015)
        c.beam(a, e, 0.9, 0.08, DECK, 0.0)
        c.beam(a + (0, 0.16, 0), e + (0, 0.16, 0), 0.8, 0.03, 'glass_dark', 0.0)
        for t in (0.05, 0.5, 0.9):
            p = a + (e - a) * t
            for s in (-1, 1):
                c.beam((p[0] + s * 0.9, -1.6, p[2]), (p[0] + s * 0.5, p[1] + 0.1, p[2]), 0.2, 0.2, TIMBER, 0.03, up=(0, 0, 1))
            c.beam((p[0] - 0.75, p[1] - 0.12, p[2]), (p[0] + 0.75, p[1] - 0.12, p[2]), 0.18, 0.2, TIMBER, 0.03)
        top = chimney(c, -1.9, -2.2, y + 4.2, y + 8.3, 1.0, 44)
    b.clay(c)
    p = Clay('roda', 24)
    wheel(p)
    b.proto('roda', p, reach=420)
    b.mover('roda', ['roda'], 'spin', at=wheel_at, axis='x', speed=-0.42, steady=True)
    b.point('smoke', (x0 - 1.9, y0 + top + 0.4, z0 - 2.2), size=0.7)
    b.point('sound', (wheel_at[0], wheel_at[1], wheel_at[2]), kind='river', radius=26)


def sails(c, r=7.9):
    for i in range(4):
        a = TAU * i / 4
        with c.at((0, 0, 0), roll=a):
            c.beam((0, -0.3, 0), (0, r, 0), 0.36, 0.36, TIMBER, 0.06, up=(0, 0, 1), taper=0.6)
            tilt = lambda y: 0.34 * (1 - y / r) + 0.08
            edge = lambda x, y, z=-0.1: (x * math.cos(tilt(y)), y, z - x * math.sin(tilt(y)))
            ys = np.linspace(1.8, r - 0.2, 6)
            for x in (0.72, 1.86):
                c.path_beam([edge(x, y) for y in ys[::2]] + [edge(x, ys[-1])], 0.13, 0.15, TIMBER, 0.0, up=(0, 0, 1))
            for y in ys:
                c.beam(edge(-0.4, y), edge(1.98, y), 0.13, 0.15, TIMBER, 0.0, up=(0, 0, 1))
            m = 'cloth_red' if i % 2 else 'canvas'
            g = [[np.array(edge(x, y)) + (0, 0, -0.14 - 0.3 * math.sin(math.pi * k / 4) * (0.75 + 0.25 * math.sin(y * 2.1))) for k, x in enumerate(np.linspace(0.1, 1.84, 5))] for y in np.linspace(1.8, r - 0.2, 7)]
            c.sheet(g, m)
            c.sheet(np.array(g) + (0, 0, 0.02), m, flip=True, dark=np.full((len(g), 5), 0.15))
    hub = rotation(0, -math.pi / 2)
    rings = [[tuple(hub @ np.array([math.cos(-t) * q, y, math.sin(-t) * q])) for t in np.linspace(0, TAU, 13)[:-1]] for q, y in ((0.66, -0.35), (0.78, 0.12), (0.62, 0.46), (0.28, 0.74), (0.03, 0.8))]
    c.rings(rings, GOLD, caps=(True, True))


def windmill(b, at, yaw, ground):
    c = Clay('moinho', 25)
    with c.at(at, yaw=yaw):
        low = -3.4
        r0, r1 = 3.6, 2.95
        ring_stones(c, r0, low, 4.6, (0.85, 0.46), 3, taper=r0 - r1, bulge=0.13)
        n = 8
        body = lambda y: lerp(2.95, 2.15, (y - 4.6) / 5.4)
        for i in range(n):
            a0, a1 = TAU * (i - 0.5) / n, TAU * (i + 0.5) / n
            w0 = 2 * body(4.6) * math.sin(math.pi / n) * 1.04
            w1 = 2 * body(10.0) * math.sin(math.pi / n) * 1.04
            mid = (a0 + a1) / 2
            reach = math.cos(math.pi / n) * 1.04
            lean = math.atan2((body(4.6) - body(10.0)) * reach, 5.4)
            with c.at((math.sin(mid) * body(4.6) * reach, 4.6, math.cos(mid) * body(4.6) * reach), yaw=mid, pitch=-lean):
                boards(c, -w0 / 2, w0 / 2, 0, 5.45, 'planks_white', 0.36, 0.07, 80 + i)
                if i % 2 == 0:
                    window(c, 0, 2.4, 0.7, 1.05, 'planks_yellow' if i == 4 else None, z=0.09, arch=0.35, seed=i)
            p0 = np.array([math.sin(a0) * body(4.6) * 1.06, 4.5, math.cos(a0) * body(4.6) * 1.06])
            p1 = np.array([math.sin(a0) * body(10.0) * 1.05, 10.15, math.cos(a0) * body(10.0) * 1.05])
            c.beam(p0, p1, 0.26, 0.26, TIMBER, 0.04, up=(math.sin(a0), 0, math.cos(a0)))
            q0 = np.array([math.sin(a0) * 4.35, 4.72, math.cos(a0) * 4.35])
            q1 = np.array([math.sin(a1) * 4.35, 4.72, math.cos(a1) * 4.35])
            inner0, inner1 = q0 * (0.62, 1, 0.62), q1 * (0.62, 1, 0.62)
            for k in range(4):
                t0, t1 = (k + 0.5) / 4, (k + 0.5) / 4
                c.beam(lerp(inner0, q0, t0), lerp(inner1, q1, t1), 0.38, 0.08, DECK, 0.0, dark=c.rng.uniform(0, 0.2))
            rail(c, q0, q1, 0.95, 3.4, posts=(True, False))
            c.beam((math.sin(a0) * 3.0, 3.1, math.cos(a0) * 3.0), (math.sin(a0) * 4.25, 4.6, math.cos(a0) * 4.25), 0.2, 0.22, TIMBER, 0.03)
        roof = Roof(6.3, 2.9, 2.9, 9.9, lift=0.7, flare=0.42, sharp=0.75, prow=0.6, tip=0.25, belly=0.16)
        cover(c, roof, 7, 0.5, 'planks_red', 0.055, 91)
        lining(c, roof)
        trim(c, roof, TIMBER, 0.34, 0.12, 0.28, 1.0, purlins=False)
        u = 0.86
        for yaw_, s in ((FRONT, -1), (BACK, 1)):
            with c.at((0, 0, s * roof.length / 2 * u), yaw=yaw_):
                boards(c, -2.3, 2.3, 9.9, lambda x: roof.height(-x * 1.0, u) - 0.1, 'planks_white', 0.34, 0.07, 95, peak=0)
        c.log((0, 11.2, -1.0), (0, 11.25, -roof.length / 2 - 0.75), 0.26, 0.24, TIMBER, 10)
        c.beam((0, 11.3, roof.length / 2 - 0.4), (0, 5.4, roof.length / 2 + 2.6), 0.2, 0.22, TIMBER, 0.03)
    with c.at(at, yaw=yaw + 0.9):
        with c.at((0, 0, -3.5), yaw=FRONT):
            door(c, 0, 0.0, 1.25, 2.25, 'planks_red', z=0.12, arch=0.6, seed=4, thick=0.34)
            steps(c, 2.2, 3, 0.2, 0.36, seed=8, z=0.45, y=-0.6)
    b.clay(c)
    p = Clay('velas', 26)
    sails(p)
    b.proto('velas', p, reach=600)
    x, y, z = turned(yaw, 0, 11.25, -3.15 - 0.95)
    b.mover('velas', ['velas'], 'spin', at=(at[0] + x, at[1] + y, at[2] + z), yaw=yaw, axis='z', speed=0.5)
    b.collider('cylinder', (at[0], at[1] + 1.5, at[2]), radius=3.6, height=9.0, surface='stone')


def well(b, at, yaw):
    c = Clay('poco', 27)
    with c.at(at, yaw=yaw):
        ring_stones(c, 1.05, -0.2, 0.85, (0.5, 0.28), 5, 0.05)
        ring_stones(c, 0.72, 0.2, 0.85, (0.9, 0.65), 6, 0.0, inner=True)
        n = 9
        for i in range(n):
            a = TAU * i / n
            c.block((0.66, 0.2, 0.46), WARM if i % 2 else ROCK, 0.06, 0.025, (math.sin(a) * 0.92, 0.93, math.cos(a) * 0.92), rotation(a), scale=2.0)
        disc(c, (0, 0.35, 0), 0.75, 'glass_dark', 12, rotation(0, -math.pi / 2))
        for x in (-1, 1):
            post(c, (x * 1.18, 0, 0), 2.55, 0.24, 'flat', foot=0.2, band=False)
            brace(c, (x * 1.12, 1.8, 0), (x * 0.5, 2.5, 0), 0.13, 0.5, TIMBER, 4, up=(-x * 0.7, 0.7, 0))
        c.beam((-1.5, 2.55, 0), (1.5, 2.55, 0), 0.24, 0.24, TIMBER, 0.04)
        c.log((-1.3, 1.62, 0), (1.55, 1.62, 0), 0.12, 0.12, 'bark', 9)
        c.tube([(1.55, 1.62, 0), (1.75, 1.62, 0), (1.75, 1.25, 0.1), (1.98, 1.25, 0.1)], 0.03, IRON, 5)
        for i in range(3):
            hoop(c, (-0.13 + i * 0.1, 1.62, 0), 0.14, 0.05, 0.09, ROPE, 8, rotation(RIGHT))
        with c.at((0, 0, 0), yaw=RIGHT):
            roof = Roof(2.7, 1.35, 1.5, 2.45, lift=0.32, flare=0.3, prow=0.35, tip=0.14)
            cover(c, roof, 5, 0.38, 'planks_blue', 0.045, 12)
            lining(c, roof, nu=3, ns=3)
            trim(c, roof, TIMBER, 0.24, 0.09, 0.2, 0.55, purlins=False)
        bucket(c, (1.35, 0, 0.9))
    b.clay(c)
    p = Clay('balde_corda', 28)
    p.tube([(0, 0, 0), (0, -0.5, 0)], 0.02, ROPE, 5)
    bucket(p, (0, -1.0, 0))
    b.proto('balde_corda', p, reach=80)
    b.mover('balde_poco', ['balde_corda'], 'swing', at=(at[0], at[1] + 1.55, at[2]), angle=0.12, period=2.4, axis='z', yaw=yaw)
    b.collider('cylinder', (at[0], at[1] + 0.5, at[2]), radius=1.15, height=1.2, surface='stone')


def stall(c, kind, stripes, seed=0):
    rnd = random.Random(seed)
    w, d = 3.4, 1.9
    for x in (-1, 1):
        c.log((x * w / 2, -0.2, -d / 2), (x * (w / 2 + 0.12), 2.35, -d / 2 - 0.1), 0.14, 0.12, 'bark', 8, lip=0.03)
        c.log((x * w / 2, -0.2, d / 2), (x * (w / 2 + 0.05), 2.95, d / 2), 0.14, 0.12, 'bark', 8, lip=0.03)
        c.lashing((x * (w / 2 + 0.11), 2.26, -d / 2 - 0.1), (1, 0, 0), 0.28, 0.28, 2, 0.05)
        c.beam((x * (w / 2 - 0.02), 0.82, -d / 2 - 0.1), (x * (w / 2 - 0.02), 0.95, d / 2), 0.09, 0.11, TIMBER, 0.02)
    c.log((-w / 2 - 0.35, 2.3, -d / 2 - 0.12), (w / 2 + 0.35, 2.3, -d / 2 - 0.12), 0.1, 0.09, 'bark', 7, lip=0.02)
    c.log((-w / 2 - 0.3, 2.9, d / 2), (w / 2 + 0.3, 2.9, d / 2), 0.1, 0.09, 'bark', 7, lip=0.02)
    cloth(c, [(-w / 2 - 0.3, 2.95, d / 2 + 0.1), (w / 2 + 0.3, 2.95, d / 2 + 0.1), (w / 2 + 0.35, 2.32, -d / 2 - 0.55), (-w / 2 - 0.35, 2.32, -d / 2 - 0.55)], stripes[0], 0.14, 8, 5, stripes, 0.24, seed)
    for i in range(3):
        z = lerp(-d / 2 - 0.05, d / 2 - 0.3, (i + 0.5) / 3)
        c.beam((-w / 2 - 0.1, lerp(0.86, 0.96, i / 2), z), (w / 2 + 0.1, lerp(0.86, 0.96, i / 2), z), 0.56, 0.14, PALE, 0.03)
    with c.at((0, 0, -d / 2 - 0.02), yaw=FRONT):
        boards(c, -w / 2, w / 2, 0.05, 0.82, {'fruit': 'planks_red', 'cloth': 'planks_blue', 'food': 'planks_green'}[kind], 0.3, 0.05, seed)
    top = lambda z: 0.9 + 0.1 * (z + d / 2) / d
    if kind == 'fruit':
        for i in range(4):
            x = -w / 2 + 0.48 + i * 0.82
            with c.at((x, top(-0.45) + 0.03, -0.42), pitch=0.28):
                for q in (-1, 1):
                    c.beam((q * 0.35, 0.08, -0.42), (q * 0.35, 0.08, 0.42), 0.03, 0.17, PALE, 0.0)
                    c.beam((-0.36, 0.08, q * 0.42), (0.36, 0.08, q * 0.42), 0.03, 0.17, PALE, 0.0)
                m = ('paint_red', 'paint_yellow', 'hedge', 'terracotta')[i]
                for a in range(3):
                    for e in range(4):
                        orb(c, (-0.24 + a * 0.24 + rnd.uniform(-0.02, 0.02), 0.15 + rnd.uniform(0, 0.05), -0.3 + e * 0.22), 0.13, m, 6)
        for i in range(3):
            basket(c, (-1.1 + i * 1.05, top(0.55) + 0.02, 0.5), 0.26, 0.26, ('paint_green', 'paint_red', 'wood_plain')[i], seed + i)
    elif kind == 'cloth':
        cols = ('cloth_red', 'cloth_blue', 'cloth_green', 'canvas', 'knit', 'planks_yellow')
        for i in range(9):
            x = -w / 2 + 0.35 + i * 0.34
            c.log((x, top(-0.4) + 0.12, -0.8), (x, top(0.3) + 0.12, 0.1), 0.11, 0.11, cols[i % 5], 9, lip=0.01)
        for i in range(4):
            x = -1.2 + i * 0.8
            c.block((0.55, 0.22, 0.42), cols[(i + 2) % 5], 0.05, 0.02, (x, top(0.5) + 0.14, 0.5))
        for i in range(4):
            x = -1.25 + i * 0.83
            cloth(c, [(x - 0.3, 2.2, -d / 2 - 0.1), (x + 0.3, 2.2, -d / 2 - 0.1), (x + 0.28, 1.55, -d / 2 - 0.14), (x - 0.28, 1.6, -d / 2 - 0.14)], cols[(i * 2 + 1) % 5], 0.02, 3, 2)
    else:
        for i in range(5):
            x = -w / 2 + 0.42 + i * 0.64
            c.lathe([(0.0, 0.0), (0.21, 0.0), (0.24, 0.05), (0.24, 0.13), (0.21, 0.18), (0.0, 0.18)], 'paint_yellow' if i % 2 else 'terracotta', 12, (x, top(-0.5) + 0.03, -0.5))
            if i % 2:
                c.lathe([(0.0, 0.0), (0.18, 0.0), (0.2, 0.05), (0.2, 0.11), (0.17, 0.15), (0.0, 0.15)], 'paint_yellow', 12, (x, top(-0.5) + 0.21, -0.5))
        for i in range(8):
            c.boulder(0.14, 'wood_plain', 1, (1.6, 0.75, 0.9), 0.12, (-w / 2 + 0.35 + i * 0.38, top(0.2) + 0.12, 0.05 + 0.1 * (i % 2)))
        for i in range(6):
            x = -1.35 + i * 0.52
            c.tube([(x, 2.28, -d / 2 - 0.1), (x, 2.05, -d / 2 - 0.1)], 0.008, ROPE, 4)
            c.lathe([(0.03, 0.0), (0.07, -0.04), (0.075, -0.18), (0.055, -0.34), (0.0, -0.38)], 'terracotta', 8, (x, 2.06, -d / 2 - 0.1))
    for x in (-1, 1):
        c.beam((x * w / 2, 0.45, -d / 2 + 0.1), (x * w / 2, 0.45, d / 2), 0.07, 0.1, TIMBER, 0.0)


def market(b, spots):
    kinds = (('fruit', ('cloth_red', 'canvas')), ('cloth', ('cloth_blue', 'canvas')), ('food', ('cloth_green', 'canvas')))
    for i, (at, yaw) in enumerate(spots):
        c = Clay(f'feira {i}', 31 + i)
        with c.at(at, yaw=yaw):
            stall(c, *kinds[i % 3], seed=5 + i)
        b.clay(c)
        b.wall(at, yaw, 0, 1.1, 0, (1.8, 1.1, 1.0))


def sample(b):
    forge(b, (-16, 0, 0), 0.0)
    windmill(b, (0, 0, 6), 0.25, None)
    sawmill(b, (17, 0, 4), (24.1, 1.9, 4))
    well(b, (-7.5, 0, -5), 0.3)
    market(b, [((-3.5 + i * 4.4, 0, -7), 0.0) for i in range(3)])
    return [('a', (-10, 5, -24), (-9, 3.6, 0), 24), ('b', (12, 7, -28), (12, 5.0, 2), 24), ('c', (34, 8, 24), (18, 4.5, 4), 28)]
