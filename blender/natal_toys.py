from natal_gifts import *

INK, WHITE, RED, LEAF, SUN, SEA = 'metal_black', 'paint_white', 'paint_red', 'paint_green', 'paint_yellow', 'paint_blue'
SKIN, FROST, CARROT = 'plaster_warm', 'snow_fresh', 'roof_clay'
BRACE = np.array([(0.42, 1.0), (0.16, 0.94), (0.06, 0.72), (0.06, 0.36), (-0.04, 0.12), (-0.3, 0.0), (-0.04, -0.12), (0.06, -0.36), (0.06, -0.72), (0.16, -0.94), (0.42, -1.0)])


def puffy(c, w, h, d, m, r, at=(0, 0, 0)):
    rounded_box(c, w, h, d, m, r, at, 1, 0, True)


def brand(c, size, m, thick=0.03):
    for sx in (-1, 1):
        path = np.stack([sx * (BRACE[:, 0] - 0.86) * size, BRACE[:, 1] * size, np.zeros(len(BRACE))], 1)
        c.rail(path, size * 0.3, thick, m, (0, 0, 1), profile=FLAT)
    c.disc(size * 0.24, (0, 0, thick / 2), m, 10)


def parcel(c, w, h, d, paper, tie_, line=None, pattern='stripes', lid=None, loops=4):
    puffy(c, w, h, d, paper, min(w, h, d) * 0.12)
    if line and pattern == 'stripes':
        stripes(c, w, h, d, line, 5, w * 0.055, out=0.006)
    elif line and pattern == 'dots':
        dots(c, w, h, d, line, min(w, h) * 0.075, 3, 4, out=0.008)
    elif line:
        dots(c, w, h, d, line, min(w, h) * 0.11, 2, 4, star_=True, out=0.008)
    tall = h * 0.24
    puffy(c, w * 1.09, tall, d * 1.09, lid or paper, tall * 0.34, (0, h * 0.88, 0))
    top = h * 0.88 + tall
    for axis in ('x', 'z'):
        wrap(c, w * 1.09, top, d * 1.09, tie_, min(w, d) * 0.19, 0.012, axis, 0.05)
    if loops:
        bow(c, (0, top, 0), min(w, d) * 0.62, tie_, loops, yaw=0.5, tails=False)
    return top


def drum(c, r, h, paper, line, tie_):
    n = 16
    c.lathe([(r * 0.92, 0), (r, 0.04), (r, h)], paper, n, caps=(True, False))
    for q in range(0, n, 2):
        a = np.array((q, q + 1)) * TAU / n
        c.sheet(np.array([[(math.sin(b) * (r + 0.008), y, math.cos(b) * (r + 0.008)) for b in a] for y in (0.05, h)]), line, (math.sin(a.mean()), 0, math.cos(a.mean())))
    k = r * 1.1
    c.lathe([(r, h - 0.03), (k, h - 0.03), (k * 1.02, h + 0.02), (k * 1.02, h + 0.12), (k * 0.94, h + 0.17), (0.01, h + 0.18)], line, n)
    for axis in ('x', 'z'):
        wrap(c, k * 2.02, h + 0.17, k * 2.02, tie_, r * 0.34, 0.012, axis, 0.06)
    bow(c, (0, h + 0.18, 0), r * 1.25, tie_, 4, yaw=0.5, tails=False)
    return h + 0.18


def cane(c, high=1.5, bend=0.36, r=0.125, n=9, step=0.125):
    a = np.linspace(0, math.pi * 1.1, 14)[1:]
    line = [(0.0, 0.0, 0.0), (0.0, high, 0.0)] + [(bend - bend * math.cos(t), high + bend * math.sin(t), 0.0) for t in a]
    line = np.array(line)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    count = int(round(run[-1] / step))
    s = np.linspace(0, run[-1], count + 1)
    p = np.stack([np.interp(s, run, line[:, k]) for k in range(3)], 1)
    way = unit(np.gradient(p, axis=0))
    side = unit(np.cross(way, (0, 0, 1.0)))
    b = np.linspace(0, TAU, n, endpoint=False)
    rings = []
    for q in range(count + 1):
        end = q in (0, count)
        k = r * (0.72 if end else 1.0)
        skew = 0.0 if end else 0.075
        rings.append(p[q] + k * (np.cos(b)[:, None] * side[q] + np.sin(b)[:, None] * np.array((0, 0, 1.0))) + skew * np.sin(b)[:, None] * way[q])
    for q in range(count):
        c.loft(np.array(rings[q:q + 2]), RED if q % 2 else WHITE, True, (q == 0, q == count - 1))


def globe(c, r, at, m, n=16, rows=9, squash=1.0):
    t = np.linspace(0, math.pi, rows + 1)
    c.lathe_at(at, np.stack([np.maximum(np.sin(t) * r, 0.002), -np.cos(t) * r * squash], 1), m, n)


def girdle(c, r, y, m, low, high, out=0.012, n=16):
    t = np.radians(np.linspace(low, high, 4))
    c.lathe_at((0, y, 0), np.stack([np.cos(t) * (r + out), np.sin(t) * (r + out)], 1), m, n)


def bauble(c, tone, line, kind):
    r = 0.46
    globe(c, r, (0, r, 0), tone)
    if kind == 'faixa':
        girdle(c, r, r, line, -16, 16)
        girdle(c, r, r, WHITE, 24, 31)
        girdle(c, r, r, WHITE, -31, -24)
    elif kind == 'gomos':
        for q in range(5):
            a = np.array((q, q + 0.5)) * TAU / 5
            t = np.radians(np.linspace(-78, 78, 7))
            grid = [[(math.sin(b) * math.cos(v) * (r + 0.01), r + math.sin(v) * (r + 0.01), math.cos(b) * math.cos(v) * (r + 0.01)) for b in np.linspace(a[0], a[1], 4)] for v in t]
            c.sheet(np.array(grid), line, (math.sin(a.mean()), 0, math.cos(a.mean())))
    else:
        for q in range(22):
            y = 1 - 2 * (q + 0.5) / 22
            a = q * 2.399963
            f = math.sqrt(1 - y * y)
            way = np.array((math.cos(a) * f, y, math.sin(a) * f))
            c.disc(0.075, tuple(np.array((0, r, 0)) + way * (r + 0.004)), line, 9, way)
    c.lathe_at((0, r * 2 - 0.035, 0), [(0.13, 0.0), (0.14, 0.03), (0.14, 0.12), (0.11, 0.15), (0.01, 0.155)], GOLD, 10)
    b = np.linspace(0, TAU, 11)
    c.tube(np.stack([np.sin(b) * 0.075, r * 2 + 0.185 - np.cos(b) * 0.075, np.zeros(11)], 1), 0.02, GOLD, 5, caps=(False, False))


def sled(c):
    for sx in (-1, 1):
        run = smooth_path([(sx * 0.27, 0.05, -0.86), (sx * 0.27, 0.04, -0.1), (sx * 0.27, 0.05, 0.6), (sx * 0.27, 0.17, 0.9), (sx * 0.27, 0.42, 1.0), (sx * 0.27, 0.6, 0.86), (sx * 0.27, 0.54, 0.7)], 3)
        c.rail(run, 0.085, 0.075, RED, (1, 0, 0), profile=circle(0.56, 6, math.pi / 6))
        for z in (-0.6, 0.0, 0.58):
            c.tube([(sx * 0.27, 0.06, z), (sx * 0.24, 0.34, z)], 0.042, RED, 6, caps=(False, False))
    for z in (-0.6, 0.0, 0.58):
        c.box((0.64, 0.075, 0.11), (0, 0.31, z), WOOD, 0.02, along='x')
    for q, x in enumerate((-0.27, -0.09, 0.09, 0.27)):
        long = 1.62 if q in (1, 2) else 1.5
        c.box((0.155, 0.07, long), (x, 0.38, -0.02), (PALE, SUN)[q % 2], 0.022, along='z')
    c.tube([(-0.27, 0.5, 0.94), (-0.1, 0.44, 1.12), (0.0, 0.42, 1.16), (0.1, 0.44, 1.12), (0.27, 0.5, 0.94)], 0.024, 'rope', 5)


def soldier(c):
    c.box((1.0, 0.18, 0.86), (0, 0, 0), LEAF, 0.05, bottom=True)
    c.box((0.84, 0.05, 0.7), (0, 0.18, 0), GOLD, 0.02)
    for sx in (-1, 1):
        puffy(c, 0.29, 0.4, 0.4, INK, 0.1, (sx * 0.19, 0.22, 0.05))
        c.lathe_at((sx * 0.19, 0.6, 0), [(0.13, 0.0), (0.15, 0.22), (0.17, 0.42)], WHITE, 9)
        c.lathe_at((sx * 0.19, 0.58, 0), [(0.14, 0.0), (0.165, 0.02), (0.165, 0.08), (0.14, 0.1)], GOLD, 9)
        arm = smooth_path([(sx * 0.36, 1.66, 0.0), (sx * 0.55, 1.42, 0.04), (sx * 0.5, 1.16, 0.2), (sx * 0.36, 1.08, 0.34)], 3)
        c.tube(arm, np.linspace(0.115, 0.1, len(arm)), RED, 8, caps=(True, False))
        c.tube([arm[-1] - (sx * -0.03, 0.0, 0.05), arm[-1] + (sx * -0.03, 0.0, 0.03)], 0.125, GOLD, 8)
        ball_(c, tuple(arm[-1] + (sx * -0.07, 0.0, 0.08)), 0.1, SKIN, 8, 5)
        c.lathe_at((sx * 0.4, 1.66, 0), [(0.19, -0.06), (0.2, 0.0), (0.14, 0.09), (0.01, 0.11)], GOLD, 10)
    c.lathe([(0.4, 0.94), (0.44, 0.99), (0.34, 1.24), (0.37, 1.56), (0.34, 1.7), (0.16, 1.78)], RED, 14, caps=(True, False))
    c.lathe([(0.345, 1.18), (0.375, 1.2), (0.375, 1.3), (0.35, 1.32)], INK, 14)
    c.box((0.16, 0.15, 0.05), (0, 1.17, 0.36), GOLD, 0.02)
    for y in (1.42, 1.54, 1.66):
        ball_(c, (0, y, 0.355 + (1.56 - y) * 0.04), 0.045, GOLD, 7, 4)
    puffy(c, 0.62, 0.6, 0.54, SKIN, 0.16, (0, 1.74, 0))
    for sx in (-1, 1):
        puffy(c, 0.14, 0.44, 0.44, WHITE, 0.06, (sx * 0.31, 1.76, -0.05))
        ball_(c, (sx * 0.135, 2.1, 0.262), 0.062, INK, 8, 5)
        ball_(c, (sx * 0.12, 2.12, 0.315), 0.017, WHITE, 6, 4)
        c.tube([(sx * 0.05, 2.215, 0.28), (sx * 0.14, 2.24, 0.28), (sx * 0.23, 2.2, 0.25)], [0.022, 0.032, 0.02], INK, 5)
        c.tube([(0.0, 1.985, 0.3), (sx * 0.12, 1.955, 0.32), (sx * 0.25, 2.0, 0.28), (sx * 0.31, 2.08, 0.24)], [0.05, 0.06, 0.042, 0.015], INK, 6)
        ball_(c, (sx * 0.23, 1.95, 0.235), 0.06, RED, 7, 4)
    ball_(c, (0, 2.04, 0.31), 0.066, SKIN, 8, 5)
    puffy(c, 0.36, 0.17, 0.08, WHITE, 0.03, (0, 1.78, 0.25))
    for x in (-0.09, 0.0, 0.09):
        c.box((0.014, 0.15, 0.012), (x, 1.79, 0.284), INK, 0.0)
    puffy(c, 0.4, 0.3, 0.14, WHITE, 0.06, (0, 1.48, 0.29))
    c.lathe_at((0, 2.28, 0), [(0.36, 0.0), (0.4, 0.03), (0.4, 0.09), (0.35, 0.12), (0.39, 0.56), (0.36, 0.63), (0.01, 0.66)], INK, 14, caps=(True, False))
    c.lathe_at((0, 2.4, 0), [(0.355, 0.0), (0.375, 0.01), (0.385, 0.1), (0.36, 0.11)], GOLD, 14)
    shape_star(c, 0, 2.7, 0.395, 0.13, GOLD)
    c.lathe_at((0, 2.92, 0), [(0.05, 0.0), (0.13, 0.12), (0.1, 0.27), (0.01, 0.34)], RED, 9)


def snowball(c, r, y, squash=0.95, seed=1, n=16, rows=9):
    wob = Wobble(seed)
    t = np.linspace(0, math.pi, rows + 1)
    a = np.linspace(0, TAU, n, endpoint=False)
    rings = []
    for v in t:
        k = r * (1 + 0.035 * np.array([float(wob(math.cos(q) * 2 + 5, math.sin(q) * 2 + v * 1.7)) for q in a]))
        rad = max(math.sin(v), 0.002)
        rings.append(np.stack([np.sin(a) * rad * k, y - np.cos(v) * k * squash, np.cos(a) * rad * k], 1))
    c.loft(np.array(rings), FROST, True, (False, False))


def snow_base(c):
    snowball(c, 0.68, 0.62, 0.92, 3)


def snow_torso(c):
    snowball(c, 0.5, 0.47, 0.95, 5)
    for y in (0.3, 0.5, 0.7):
        ball_(c, (0, y, math.sqrt(max(0.0, 0.25 - ((y - 0.47) / 0.95) ** 2)) + 0.005), 0.052, INK, 8, 5)
    for sx in (-1, 1):
        hand = np.array((sx * 1.02, 0.98 if sx > 0 else 0.76, 0.12))
        c.tube([(sx * 0.42, 0.56, 0.04), (sx * 0.72, 0.68, 0.08), tuple(hand)], [0.042, 0.034, 0.026], 'bark', 6)
        for dx, dy in ((0.14, 0.12), (0.17, -0.03), (0.02, 0.17)):
            c.tube([tuple(hand - (sx * 0.03, 0.01, 0)), tuple(hand + (sx * dx, dy, 0.03))], [0.02, 0.013], 'bark', 5)
    b = np.linspace(0, TAU, 15)
    c.rail(np.stack([np.sin(b) * 0.33, np.full(15, 0.87) + 0.02 * np.sin(b * 2), np.cos(b) * 0.33], 1), 0.19, 0.13, 'cloth_red', np.stack([np.sin(b), np.zeros(15), np.cos(b)], 1), profile=circle(0.56, 6, 0.3), caps=(False, False))
    for q, (x, low) in enumerate(((0.2, 0.36), (0.33, 0.5))):
        path = smooth_path([(x * 0.7, 0.86, 0.36), (x, 0.7, 0.47), (x * 1.08, low, 0.5)], 3)
        c.rail(path, 0.17, 0.05, 'cloth_red', (0, 0.2, 1), profile=FLAT)
        c.rail([path[-1] + (0, 0.1, 0.002), path[-1] + (0.0, 0.03, 0.004)], 0.176, 0.056, WHITE, (0, 0.2, 1), profile=FLAT)


def snow_head(c):
    snowball(c, 0.38, 0.355, 0.95, 9)
    for sx in (-1, 1):
        ball_(c, (sx * 0.135, 0.44, 0.325), 0.05, INK, 8, 5)
        ball_(c, (sx * 0.12, 0.46, 0.368), 0.014, WHITE, 6, 4)
        ball_(c, (sx * 0.24, 0.31, 0.27), 0.05, RED, 7, 4)
        c.tube([(sx * 0.085, 0.545, 0.33), (sx * 0.14, 0.572, 0.31), (sx * 0.195, 0.558, 0.285)], 0.016, INK, 5)
    c.tube([(0, 0.36, 0.33), (0.01, 0.355, 0.5), (0.03, 0.335, 0.72)], [0.075, 0.05, 0.008], CARROT, 8, caps=(False, True))
    for q in range(5):
        a = lerp(-0.62, 0.62, q / 4)
        ball_(c, (math.sin(a) * 0.235, 0.215 + (a * a) * 0.13, 0.35 * math.cos(a) + 0.005), 0.024, INK, 6, 4)
    with c.at(0.02, 0.66, -0.02, roll=-0.12):
        c.lathe([(0.02, -0.01), (0.4, -0.01), (0.42, 0.03), (0.39, 0.055), (0.255, 0.06), (0.275, 0.4), (0.25, 0.44), (0.01, 0.45)], INK, 14)
        c.lathe([(0.262, 0.07), (0.28, 0.075), (0.286, 0.16), (0.268, 0.17)], 'cloth_red', 14)
        ball_(c, (0.27, 0.15, 0.13), 0.05, LEAF, 7, 4)
        ball_(c, (0.255, 0.17, 0.19), 0.036, RED, 7, 4)
        c.lathe_at((0.0, 0.44, 0.0), [(0.22, 0.0), (0.21, 0.05), (0.1, 0.085), (0.01, 0.09)], FROST, 10)


def ball_part(y, r):
    return {'shape': 'ball', 'at': (0, y, 0), 'radius': r}


def tube_part(y, r, h):
    return {'shape': 'cylinder', 'at': (0, y, 0), 'radius': r, 'height': h}


def box_part(w, h, d, y=None):
    return {'shape': 'box', 'at': (0, h / 2 if y is None else y, 0), 'half': (w / 2, h / 2, d / 2)}


GIFTS = ('presente_a', 'presente_b', 'presente_c', 'presente_d', 'presente_e', 'presente_f')


def toy_protos(v):
    def make(name, build, mass, impact, parts, friction, bounce, sink=None, seed=1):
        c = Clay(seed)
        build(c)
        v.proto(name, c, reach=150)
        v.body(name, mass, impact, parts=parts, friction=friction, restitution=bounce, sink=sink)

    sizes = {
        'presente_a': ((0.84, 0.62, 0.66), RED, WHITE, SUN, 'stripes'), 'presente_b': ((0.66, 0.6, 0.66), LEAF, RED, WHITE, 'dots'),
        'presente_c': ((0.78, 0.44, 0.56), SEA, WHITE, SUN, 'stars'), 'presente_d': ((0.52, 0.86, 0.52), SUN, RED, WHITE, 'stripes')
    }
    for q, (name, ((w, h, d), paper, tie_, line, pattern)) in enumerate(sizes.items()):
        make(name, lambda c: parcel(c, w, h, d, paper, tie_, line, pattern), 6, 'soft', [box_part(w * 1.09, h * 1.12, d * 1.09)], 0.55, 0.18, seed=q + 1)

    def flat(c):
        top = parcel(c, 0.94, 0.34, 0.66, INK, GOLD, None, loops=0)
        with c.at(-0.235, top + 0.004, 0.18, pitch=-math.pi / 2):
            brand(c, 0.1, WHITE, 0.012)
        bow(c, (0, top, 0), 0.36, GOLD, 4, yaw=0.5, tails=False)

    make('presente_e', flat, 7, 'soft', [box_part(1.02, 0.38, 0.72)], 0.55, 0.15, seed=7)
    make('presente_f', lambda c: drum(c, 0.36, 0.44, WHITE, RED, LEAF), 4, 'soft', [tube_part(0.31, 0.38, 0.62)], 0.55, 0.15, seed=8)
    make('bengala', cane, 9, 'wood', [{'shape': 'box', 'at': (0, 0.82, 0), 'half': (0.11, 0.82, 0.11)}, {'shape': 'box', 'at': (0.38, 1.68, 0), 'half': (0.44, 0.17, 0.11)}], 0.45, 0.2, 1.3)
    for name, tone, line, kind in (('bola_a', RED, GOLD, 'faixa'), ('bola_b', SEA, WHITE, 'gomos'), ('bola_c', GOLD, RED, 'pontos')):
        make(name, lambda c: bauble(c, tone, line, kind), 4, 'glass', [ball_part(0.46, 0.46)], 0.35, 0.5, 0.1)
    make('treno', sled, 9, 'wood', [box_part(0.64, 0.46, 1.8)], 0.18, 0.12)
    make('quebra_nozes', soldier, 48, 'wood', [box_part(1.0, 0.24, 0.86), {'shape': 'box', 'at': (0, 1.58, 0), 'half': (0.4, 1.34, 0.32)}], 0.6, 0.1)
    make('neve_base', snow_base, 100, 'snow', [ball_part(0.62, 0.62), tube_part(0.62, 0.46, 1.22)], 0.8, 0.04)
    make('neve_meio', snow_torso, 44, 'snow', [ball_part(0.47, 0.47), tube_part(0.47, 0.34, 0.93)], 0.8, 0.04)
    make('neve_topo', snow_head, 20, 'snow', [ball_part(0.355, 0.36), tube_part(0.355, 0.24, 0.7), tube_part(0.88, 0.25, 0.44)], 0.8, 0.04)


def snowman(v, x, z, yaw):
    y = v.terrain.height(x, z) - 0.05
    v.loose('neve_base', (x, y, z), yaw)
    v.loose('neve_meio', (x, y + 1.2, z), yaw)
    v.loose('neve_topo', (x, y + 2.1, z), yaw)
