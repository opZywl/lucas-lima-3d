from caminhos_bridges import *

RED, GOLD, BULB, WHITE = 'planks_red', 'metal_gold', 'bulb_warm', 'window_white'


def heavy(c, a, b, w, h, m=TIMBER, **kw):
    c.beam(a, b, w, h, m, min(w, h) * 0.16, wobble=0.025, **kw)


def lantern_post(c, h=3.5, reach=0.95, m=TIMBER, stone=MOSS, snow=False, size=1.0):
    w = 0.3 * size
    for i in range(3):
        a = i * TAU / 3 + 0.4
        c.block((0.46, 0.7, 0.36), stone, 0.08, 0.04, (math.cos(a) * 0.24, -0.05, math.sin(a) * 0.24), rotation(-a), scale=2, bottom=False)
    carve(c, (0, -0.5, 0), [(0, w * 1.1), (1.5, w), (1.53, w * 0.8), (1.66, w * 0.8), (1.69, w), (h * 0.8 + 0.5, w * 0.86)] + head(w * 0.86, h + 0.5, 'spire'), m, 0.2)
    c.beam((0, h - 0.42, 0.25), (0, h - 0.28, -reach - 0.22), 0.15, 0.17, m, 0.03, segments=2, bow=0.05)
    horn(c, (0, h - 0.29, -reach - 0.16), (0, 0.1, -1), size=0.36, w=0.15, h=0.13, m=m, turn=330, n=8)
    brace(c, (0, h - 1.25, -0.08), (0, h - 0.4, -reach * 0.72), 0.12, -0.5, m, 4, up=(0, 0.6, -1))
    if snow:
        cap(c, (0, h - 0.2, -reach * 0.5), 0.2, reach * 0.9, 0.09)
        cap(c, (0, 0.28, 0), 0.8, 0.8, 0.12)


def black_post(c, h=3.4):
    c.block((0.62, 0.5, 0.62), 'granite_black', 0.06, 0.0, (0, 0.05, 0), bottom=False)
    c.block((0.44, 0.3, 0.44), 'granite_black', 0.05, 0.0, (0, 0.42, 0), bottom=False)
    carve(c, (0, 0.5, 0), [(0, 0.24), (h * 0.4, 0.2), (h * 0.4 + 0.03, 0.25), (h * 0.4 + 0.11, 0.25), (h * 0.4 + 0.14, 0.18), (h - 0.6, 0.15), (h - 0.55, 0.34), (h - 0.48, 0.34)], IRON, 0.14)
    c.lathe([(0.1, h - 0.02), (0.15, h + 0.06), (0.15, h + 0.42), (0.11, h + 0.5)], WHITE, 6)
    for i in range(6):
        a = TAU * (i + 0.5) / 6
        c.beam((math.cos(a) * 0.17, h - 0.02, math.sin(a) * 0.17), (math.cos(a) * 0.17, h + 0.52, math.sin(a) * 0.17), 0.028, 0.028, IRON, 0.0, ends=False)
    c.lathe([(0.27, h + 0.5), (0.25, h + 0.56), (0.13, h + 0.68), (0.05, h + 0.74), (0.045, h + 0.82), (0.0, h + 0.98)], IRON, 6)


def bench(c, long=1.9, m=TIMBER, top=PALE, back=True, snow=False):
    for x in (-long * 0.36, long * 0.36):
        c.slab([(-0.24, 0), (-0.13, 0), (-0.1, 0.2), (0.1, 0.2), (0.13, 0), (0.25, 0), (0.22, 0.42), (-0.22, 0.42)], 0.13, m, 0.015, np.stack([(0, 0, 1.0), (0, 1.0, 0), (-1.0, 0, 0)], 1), (x, 0, 0))
        if back:
            c.beam((x, 0.3, -0.2), (x, 1.02, -0.34), 0.11, 0.11, m, 0.02)
    for z in (-0.12, 0.13):
        c.beam((-long / 2, 0.45, z), (long / 2, 0.45, z), 0.235, 0.075, top, 0.02, wobble=0.03)
    if back:
        c.beam((-long / 2, 0.76, -0.235), (long / 2, 0.76, -0.235), 0.06, 0.2, top, 0.015, wobble=0.03)
        c.beam((-long / 2 - 0.08, 0.98, -0.28), (long / 2 + 0.08, 0.98, -0.28), 0.08, 0.17, m, 0.02, bow=0.06, segments=2)
    if snow:
        cap(c, (0, 0.47, 0), long * 0.7, 0.42, 0.09)


def table(c, long=2.3, snow=False):
    for x in (-long * 0.33, long * 0.33):
        for sg in (-1, 1):
            c.beam((x, 0, 0.36 * sg), (x, 0.74, -0.2 * sg), 0.12, 0.14, TIMBER, 0.02)
        c.beam((x, 0.7, -0.44), (x, 0.7, 0.44), 0.12, 0.1, TIMBER, 0.02)
        c.beam((x, 0.38, -0.82), (x, 0.38, 0.82), 0.1, 0.12, TIMBER, 0.02)
        for sg in (-1, 1):
            c.beam((x, 0, 0.74 * sg), (x, 0.42, 0.7 * sg), 0.11, 0.13, TIMBER, 0.02)
    c.beam((-long * 0.33, 0.44, 0), (long * 0.33, 0.44, 0), 0.09, 0.14, TIMBER, 0.02)
    for i, z in enumerate((-0.33, -0.11, 0.11, 0.33)):
        c.beam((-long / 2 + 0.03 * (i % 2), 0.79, z), (long / 2 - 0.02 * (i % 3), 0.79, z), 0.21, 0.07, PALE, 0.016, wobble=0.02)
    for sg in (-1, 1):
        c.beam((-long / 2, 0.47, 0.76 * sg), (long / 2, 0.47, 0.76 * sg), 0.27, 0.07, PALE, 0.018, wobble=0.02)
    if snow:
        cap(c, (0.1, 0.81, 0), long * 0.8, 0.7, 0.08)


def telescope(c):
    for i in range(3):
        a = TAU * i / 3 + 0.5
        c.beam((math.cos(a) * 0.52, 0, math.sin(a) * 0.52), (math.cos(a) * 0.05, 1.18, math.sin(a) * 0.05), 0.07, 0.09, TIMBER, 0.015)
    c.lathe([(0.0, 0.42), (0.28, 0.44), (0.28, 0.48), (0.0, 0.5)], TIMBER, 8)
    c.lathe([(0.1, 1.1), (0.13, 1.16), (0.09, 1.26), (0.05, 1.32)], GOLD, 10)
    with c.at((0, 1.42, 0), pitch=math.pi / 2 - 0.1):
        c.lathe([(0.035, 0.62), (0.05, 0.6), (0.045, 0.52), (0.062, 0.5), (0.062, 0.12)][::-1], GOLD, 10)
        c.lathe([(0.075, -0.42), (0.08, 0.14)], 'planks_brown', 10)
        c.lathe([(0.086, -0.86), (0.1, -0.84), (0.1, -0.74), (0.088, -0.72), (0.088, -0.4), (0.094, -0.38), (0.076, -0.36)], GOLD, 10)
        c.lathe([(0.0, -0.84), (0.08, -0.84), (0.082, -0.8)][::-1], IRON, 10)


def brazier(c, m=IRON):
    for i in range(3):
        a = TAU * i / 3
        c.path_beam([(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((0.5, 0), (0.3, 0.32), (0.28, 0.6), (0.44, 0.92), (0.56, 1.12))], 0.07, 0.07, m, 0.0)
    c.lathe([(0.06, 0.5), (0.3, 0.56), (0.45, 0.78), (0.5, 0.98), (0.54, 1.0), (0.54, 1.05), (0.46, 1.04), (0.4, 0.84), (0.1, 0.76)], m, 12)
    for i in range(6):
        a = i * 1.1
        c.log((math.cos(a) * 0.3, 0.9, math.sin(a) * 0.3), (-math.cos(a + 0.5) * 0.08, 1.24 + 0.05 * (i % 3), -math.sin(a + 0.5) * 0.08), 0.06, 0.045, 'log_wall', 6)


def flagpole(c, h=6.5, m=TIMBER, snow=False):
    for i in range(3):
        a = i * TAU / 3
        c.block((0.5, 0.7, 0.4), MOSS if i % 2 else ROCK, 0.08, 0.04, (math.cos(a) * 0.26, 0, math.sin(a) * 0.26), rotation(-a), scale=2, bottom=False)
    c.log((0, -0.5, 0), (0, h * 0.55, 0), 0.15, 0.12, m, 8, 2, 0.03)
    c.log((0, h * 0.55 - 0.3, 0.0), (0, h, 0), 0.1, 0.07, m, 7, 1, 0.03)
    band(c, (0, h * 0.55 - 0.08, 0), (0, 1, 0), 0.24, 0.24, 0.4, IRON, ridges=2)
    carve(c, (0, h, 0), [(0, 0.12), (0.03, 0.2), (0.1, 0.2), (0.16, 0.1), (0.2, 0.17), (0.3, 0.2), (0.4, 0.12), (0.62, 0.02)], GOLD, 0.2)


def map_board(c, w=2.2, h=1.35, roof_m=PALE, snow=0.0):
    for sg in (-1, 1):
        post(c, (sg * (w / 2 + 0.17), 0, 0), 2.62, 0.22, 'cut', TIMBER, 0.22, False, collar=False)
        brace(c, (sg * (w / 2 + 0.17), 2.05, 0.05), (sg * (w / 2 + 0.17), 2.6, 0.5), 0.1, -0.4, TIMBER, 3, up=(0, 0.4, 1))
    for y in (0.95, 0.95 + h):
        c.beam((-w / 2 - 0.42, y, 0), (w / 2 + 0.42, y, 0), 0.13, 0.15, TIMBER, 0.02, wobble=0.02)
    n = 5
    for i in range(n):
        y = 1.02 + (i + 0.5) * (h - 0.14) / n
        c.beam((-w / 2 - 0.05, y, -0.03), (w / 2 + 0.05, y, -0.03), 0.05, (h - 0.14) / n - 0.012, 'planks_brown', 0.01)
    roof(c, 0.8, 0.62, w + 1.0, 2, 0.4, roof_m, TIMBER, PALE, rotation(math.pi / 2), (0, 2.62, 0), 4, 0.5, snow, 0.14, ridge=0.14)


def shelter(c, w=4.2, d=2.3, h=2.7, roof_m=PALE, snow=0.0, wall=PALE, turf=False):
    for x in (-w / 2, w / 2):
        for z in (-d / 2, d / 2):
            tall = h
            for i in range(2):
                c.block((0.52 - 0.08 * i, 0.3, 0.52 - 0.08 * i), MOSS if i else ROCK, 0.06, 0.03, (x, 0.02 + i * 0.24, z), rotation(i * 0.2), scale=2, bottom=False)
            carve(c, (x, 0.3, z), [(0, 0.27), (1.4, 0.25), (1.43, 0.2), (1.55, 0.2), (1.58, 0.25), (tall - 0.3, 0.24)], TIMBER, 0.18)
        c.beam((x, h, -d / 2 - 0.55), (x, h, d / 2 + 0.75), 0.24, 0.28, TIMBER, 0.04, segments=2, wobble=0.02)
        horn(c, (x, h, d / 2 + 0.7), (0, 0, 1), size=0.34, w=0.22, h=0.22, turn=330, n=8)
        brace(c, (x, h - 0.95, d / 2), (x, h - 0.12, d / 2 + 0.6), 0.13, -0.5, TIMBER, 3, up=(0, 0.5, 1))
        for y in np.arange(0.6, h - 0.3, 0.26):
            c.beam((x, y, -d / 2), (x, y, -0.1), 0.06, 0.25, wall, 0.012, wobble=0.03)
        brace(c, (x, h - 0.85, -d * 0.02), (x, h - 0.12, d * 0.24), 0.1, -0.4, TIMBER, 3, up=(0, 1, 1))
    for z in (-d / 2, d / 2):
        c.beam((-w / 2 - 0.4, h + 0.24, z), (w / 2 + 0.4, h + 0.24, z), 0.22, 0.24, TIMBER, 0.04, segments=2, wobble=0.02)
        for sg in (-1, 1):
            brace(c, (sg * w / 2, h - 0.75, z), (sg * (w / 2 - 0.8), h + 0.16, z), 0.14, -0.5, TIMBER, 3, up=(-sg, 0.7, 0))
    for y in np.arange(0.5, h - 0.05, 0.3):
        c.beam((-w / 2, y, -d / 2 - 0.02), (w / 2, y, -d / 2 - 0.02), 0.06, 0.285, wall, 0.012, wobble=0.02)
    half = d / 2 + 0.85
    turn = rotation(math.pi / 2)
    if turf:
        lawn(c, half, 1.25, w + 1.5, (0, h + 0.36, 0), turn)
        roof(c, half, 1.2, w + 1.4, 1, 9.0, PALE, TIMBER, PALE, turn, (0, h + 0.33, 0), 2, 0.85, 0.0, 0.3)
    else:
        roof(c, half, 1.3, w + 1.4, 5, 0.42, roof_m, TIMBER, PALE, turn, (0, h + 0.33, 0), 2, 0.85, snow, 0.26)
    c.beam((-w / 2 + 0.15, 0.45, -d / 2 + 0.42), (w / 2 - 0.15, 0.45, -d / 2 + 0.42), 0.5, 0.1, TIMBER, 0.03, wobble=0.02)
    for x in (-w * 0.34, 0, w * 0.34):
        c.block((0.18, 0.42, 0.4), TIMBER, 0.02, 0.0, (x, 0.2, -d / 2 + 0.42), bottom=False)


def lawn(c, half, rise, length, origin, basis, seed=3):
    with c.at(origin, basis=basis):
        curve = np.array(eave(half * 1.03, rise, 0.28, 8))
        for side in (1, -1):
            g = []
            for i, (x, y) in enumerate(curve):
                row = []
                for j in range(11):
                    z = -length / 2 + length * j / 10
                    k = fractal(x * side, z, 1.4, seed, 3)
                    edge = 0.0 if j in (0, 10) else 1.0
                    row.append((x * side, y + 0.02 + (0.17 + k * 0.12) * (0.4 + 0.6 * edge) * (1.0 if i < 8 else 0.35), z))
                g.append(row)
            c.sheet(g, 'turf', flip=side < 0)


def barrel(c, r=0.36, h=0.92, m='planks_brown'):
    c.lathe([(r * 0.78, 0.035), (r * 0.8, 0.0), (r * 0.86, 0.0), (r * 0.98, h * 0.28), (r * 1.03, h * 0.5), (r * 0.98, h * 0.72), (r * 0.86, h), (r * 0.8, h), (r * 0.78, h - 0.035), (0, h - 0.035)], m, 12)
    for y, k in ((h * 0.12, 0.925), (h * 0.33, 1.005), (h * 0.67, 1.005), (h * 0.88, 0.925)):
        c.lathe([(r * k + 0.004, y - 0.03), (r * k + 0.016, y - 0.026), (r * k + 0.016, y + 0.026), (r * k + 0.004, y + 0.03)], IRON, 12)


def hay(c, r=0.62, w=1.1):
    n = 14
    rings = []
    for x, k in ((-w / 2, 0.55), (-w / 2 - 0.02, 0.9), (-w / 2 + 0.07, 1.0), (w / 2 - 0.07, 1.0), (w / 2 + 0.02, 0.9), (w / 2, 0.55)):
        rings.append([(x, r + math.sin(-TAU * j / n) * r * k * (1 + 0.03 * math.sin(j * 5.1)), -math.cos(-TAU * j / n) * r * k) for j in range(n)])
    c.rings(rings, ROPE, caps=(True, True), faces_per_side=[list(range(n))])
    for x in (-w * 0.24, w * 0.24):
        c.tube([(x, r + math.sin(TAU * j / 12) * (r + 0.004), math.cos(TAU * j / 12) * (r + 0.004)) for j in range(12)], 0.022, TIMBER, 4, closed=True)


def crate(c, s=0.7):
    t = 0.045
    for axis in range(3):
        for sg in (-1, 1):
            for k in range(3):
                q = (k - 1) * s / 3
                d = [0.0, 0.0, 0.0]
                d[axis] = sg * (s / 2 - t / 2)
                u, v = [(1, 2), (0, 2), (0, 1)][axis]
                a, b = d[:], d[:]
                a[u], b[u] = -s / 2 + t, s / 2 - t
                a[v] = b[v] = q
                up = [0, 0, 0]
                up[axis] = 1
                c.beam((a[0], a[1] + s / 2, a[2]), (b[0], b[1] + s / 2, b[2]), s / 3 - 0.012, t, PALE, 0.0, up=up)
    for x in (-1, 1):
        for z in (-1, 1):
            e = s / 2 - 0.02
            c.beam((x * e, 0.005, z * e), (x * e, s - 0.005, z * e), 0.09, 0.09, TIMBER, 0.012)
    for y in (0.045, s - 0.045):
        for sg in (-1, 1):
            c.beam((-s / 2 + 0.05, y, sg * (s / 2 - 0.02)), (s / 2 - 0.05, y, sg * (s / 2 - 0.02)), 0.08, 0.085, TIMBER, 0.012)
            c.beam((sg * (s / 2 - 0.02), y, -s / 2 + 0.05), (sg * (s / 2 - 0.02), y, s / 2 - 0.05), 0.08, 0.085, TIMBER, 0.012)


def wheel(c, r=0.52, m=TIMBER):
    n = 10
    outer = [[(0.06 * sx, math.sin(TAU * j / n) * q, math.cos(TAU * j / n) * q) for j in range(n)] for sx, q in ((-1, r - 0.12), (-1, r), (1, r), (1, r - 0.12), (-1, r - 0.12))]
    verts = np.array(outer).reshape(-1, 3)
    faces = [(k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j) for k in range(4) for j in range(n)]
    c.raw(verts, faces, m)
    for i in range(6):
        a = TAU * i / 6
        c.beam((0, math.sin(a) * 0.08, math.cos(a) * 0.08), (0, math.sin(a) * (r - 0.09), math.cos(a) * (r - 0.09)), 0.05, 0.075, m, 0.0, up=(1, 0, 0), ends=False)
    c.log((-0.13, 0, 0), (0.13, 0, 0), 0.1, 0.1, m, 8, cap_m=IRON)


def cart(c):
    with c.at((0, 0.46, 0), roll=-0.2, pitch=0.06):
        for i in range(6):
            z = -1.15 + i * 0.4
            c.beam((-0.62, 0.12, z), (0.62, 0.12, z), 0.37, 0.05, PALE, 0.012, wobble=0.03)
        for x in (-0.6, 0.6):
            c.beam((x, 0.05, -1.35), (x, 0.05, 2.5 if x > 0 else 1.9), 0.11, 0.12, TIMBER, 0.02, segments=2, wobble=0.03)
            for y in (0.3, 0.52):
                if x > 0 or y < 0.4:
                    c.beam((x, y, -1.3), (x, y, 1.0), 0.05, 0.17, PALE, 0.012, wobble=0.03)
            for z in (-1.2, -0.2, 0.9):
                c.beam((x * 1.08, 0, z), (x * 1.14, 0.66, z), 0.08, 0.08, TIMBER, 0.015)
        c.beam((-0.6, 0.38, -1.32), (0.6, 0.38, -1.32), 0.05, 0.34, PALE, 0.012)
        c.log((-0.95, -0.06, -0.15), (0.92, -0.06, -0.15), 0.06, 0.06, TIMBER, 7)
    with c.at((0.86, 0.5, -0.15), roll=-0.12):
        wheel(c)
    with c.at((-1.7, 0.1, 0.6), roll=math.pi / 2 - 0.12, yaw=0.5):
        wheel(c)


def well(c, snow=0.0, roof_m=PALE):
    def ring(k, y, d, r=0.95):
        a = -k / r
        return np.array([math.cos(a) * (r + d), y, math.sin(a) * (r + d)])
    stones(c, ring, TAU * 0.95, 0.92, (0.5, 0.31), (ROCK, MOSS), 0.06, seed=4, depth=0.03)
    n = 14
    for i in range(n):
        a = TAU * i / n
        c.block((0.44, 0.16, 0.42), ROCK if i % 3 else MOSS, 0.05, 0.02, (math.cos(a) * 0.93, 0.98, math.sin(a) * 0.93), rotation(-a), scale=2, bottom=False)
    c.lathe([(0.0, 0.3), (0.76, 0.3)][::-1], 'granite_black', 14)
    g = [[(math.cos(-TAU * j / 14) * 0.76, y, math.sin(-TAU * j / 14) * 0.76) for j in range(15)] for y in (1.0, 0.25)]
    c.sheet(g, MOSS, dark=np.array([[0.2] * 15, [0.8] * 15]), flip=False)
    for sg in (-1, 1):
        c.beam((sg * 1.12, -0.2, 0), (sg * 1.02, 2.5, 0), 0.2, 0.24, TIMBER, 0.03, segments=2, wobble=0.03)
        brace(c, (sg * 1.05, 1.9, 0.08), (sg * 1.05, 2.5, 0.62), 0.1, -0.4, TIMBER, 3, up=(0, 0.5, 1))
        brace(c, (sg * 1.05, 1.9, -0.08), (sg * 1.05, 2.5, -0.62), 0.1, -0.4, TIMBER, 3, up=(0, 0.5, -1))
    c.log((-1.3, 1.72, 0), (1.3, 1.72, 0), 0.1, 0.1, 'log_wall', 8, 1)
    band(c, (0.05, 1.72, 0), (1, 0, 0), 0.24, 0.24, 0.5, ROPE, ridges=4)
    c.tube([(0.05, 1.7, 0.11), (0.05, 1.32, 0.11)], 0.022, ROPE, 5)
    c.lathe([(0.0, 1.0), (0.13, 1.0), (0.17, 1.27), (0.15, 1.27), (0.12, 1.05)], TIMBER, 9, (0.05, 0, 0.11))
    c.tube([(0.05 - 0.15, 1.26, 0.11), (0.0, 1.38, 0.11), (0.1, 1.38, 0.11), (0.2, 1.26, 0.11)], 0.014, IRON, 4)
    c.beam((1.32, 1.72, 0), (1.32, 1.44, 0.1), 0.05, 0.07, IRON, 0.0)
    c.beam((1.3, 1.44, 0.1), (1.56, 1.44, 0.1), 0.05, 0.05, TIMBER, 0.01)
    roof(c, 1.0, 0.95, 2.9, 3, 0.4, roof_m, TIMBER, PALE, rotation(math.pi / 2), (0, 2.5, 0), 6, 0.6, snow, 0.17, ridge=0.17)


def woodpile(c, w=2.2, rows=5, snow=False):
    r = 0.125
    for sg in (-1, 1):
        for z in (-0.32, 0.32):
            c.beam((sg * (w / 2 + 0.1), -0.2, z), (sg * (w / 2 + 0.16), rows * r * 1.9 + 0.35, z), 0.11, 0.11, TIMBER, 0.02)
    for i in range(rows):
        n = int(w / (2 * r)) - (i % 2)
        for j in range(n):
            x = (j - (n - 1) / 2) * 2 * r
            q = r * c.rng.uniform(0.86, 1.04)
            z = c.rng.uniform(-0.05, 0.05)
            c.log((x, r + i * r * 1.78, -0.52 + z), (x, r + i * r * 1.78, 0.52 + z), q, q, 'bark', 6, 1, 0.09, cap_m='planks_brown', lip=0)
    if snow:
        cap(c, (0, rows * r * 1.8 + 0.04, 0), w * 1.02, 1.0, 0.18)


def milestone(c, snow=False):
    pts = [(-0.27, -0.4), (0.27, -0.4), (0.25, 0.62)] + [(math.cos(a) * 0.25, 0.62 + math.sin(a) * 0.24) for a in np.linspace(0.35, math.pi - 0.35, 6)] + [(-0.25, 0.62)]
    c.slab(pts, 0.26, ROCK, 0.05, wobble=0.012, grain='y')
    for a in (0.3, 2.4, 4.3):
        c.block((0.34, 0.3, 0.26), MOSS, 0.06, 0.03, (math.cos(a) * 0.3, 0.02, math.sin(a) * 0.24), rotation(-a), scale=2, bottom=False)
    if snow:
        cap(c, (0, 0.84, 0), 0.42, 0.34, 0.1)


def bollard(c, snow=False):
    carve(c, (0, -0.4, 0), [(0, 0.3), (0.85, 0.27), (0.87, 0.22), (0.95, 0.22), (0.97, 0.28)] + [(1.06, 0.31), (1.2, 0.27), (1.28, 0.08)], TIMBER, 0.22)
    band(c, (0, 0.28, 0), (0, 1, 0), 0.28, 0.28, 0.14, ROPE, ridges=2)


def guard_stone(c):
    c.block((0.58, 1.72, 0.5), MOSS, 0.12, 0.06, (0, 0.46, 0), rotation(0.1, 0.03, 0.04), scale=1.6, bottom=False)


def stake(c):
    carve(c, (0, -0.4, 0), [(0, 0.12), (1.75, 0.1)], RED, 0.2, caps=(False, True))
    carve(c, (0, 1.35, 0), [(0, 0.115), (0.3, 0.11), (0.36, 0.04)], SNOW, 0.2, caps=(False, True))


def kerb(c):
    c.block((0.3, 0.32, 0.94), ROCK, 0.06, 0.018, (0, -0.07, 0), scale=2.4, bottom=False)


def paver(c, m=ROCK):
    c.block((0.87, 0.12, 0.5), m, 0.025, 0.006, (0, -0.029, 0), scale=2.4, bottom=False)


def shrine(c, snow=False):
    c.block((1.0, 0.4, 0.86), MOSS, 0.09, 0.05, (0, 0.1, 0), scale=2, bottom=False)
    c.block((0.8, 0.3, 0.68), ROCK, 0.07, 0.04, (0, 0.44, 0), rotation(0.1), scale=2, bottom=False)
    for sg in (-1, 1):
        c.block((0.18, 0.56, 0.5), ROCK if sg > 0 else MOSS, 0.05, 0.03, (sg * 0.26, 0.86, 0), scale=2, bottom=False)
    c.block((0.36, 0.5, 0.12), MOSS, 0.03, 0.02, (0, 0.84, -0.2), scale=2, bottom=False)
    c.lathe([(0.07, 0.62), (0.1, 0.66), (0.1, 0.82), (0.05, 0.9)], BULB, 6)
    c.block((0.98, 0.2, 0.84), ROCK, 0.07, 0.03, (0, 1.22, 0), rotation(-0.08), scale=2)
    y = 1.32
    for i, s in enumerate((0.27, 0.2, 0.14, 0.085)):
        c.boulder(s, MOSS if i % 2 else ROCK, 1, (1.1, 0.55, 1.0), 0.16, (0.03 * (-1) ** i, y + s * 0.5, 0.02), scale=2)
        y += s * 0.98
    if snow:
        cap(c, (0.0, 1.3, 0), 0.86, 0.74, 0.12)


def checkpoint(c, snow=False, h=4.6, accent=RED):
    for i in range(3):
        a = i * TAU / 3 + 0.2
        c.block((0.42, 0.55, 0.32), MOSS, 0.07, 0.04, (math.cos(a) * 0.2, 0.02, math.sin(a) * 0.2), rotation(-a), scale=2, bottom=False)
    w = 0.24
    carve(c, (0, -0.4, 0), [(0, w * 1.12), (1.3, w), (1.33, w * 0.76), (1.47, w * 0.76), (1.5, w), (2.7, w * 0.92), (2.73, w * 0.7), (2.87, w * 0.7), (2.9, w * 0.92), (h, w * 0.82), (h + 0.05, w * 1.2), (h + 0.2, w * 1.25), (h + 0.3, w * 0.8), (h + 0.8, 0.03)], TIMBER, 0.2)
    for y in (1.75, 1.95, 3.1):
        carve(c, (0, y, 0), [(0, w * 1.0), (0.11, w * 1.0)], accent, 0.2, caps=(True, True))
    c.beam((0, h - 0.95, 0.12), (0, h - 0.86, -0.72), 0.1, 0.12, TIMBER, 0.02)
    horn(c, (0, h - 0.86, -0.68), (0, 0.1, -1), size=0.26, w=0.1, h=0.1, turn=320, n=7)


def register(b):
    def make(name, f, solids=(), reach=None, shadow=True, **kw):
        c = Clay(name, len(name) * 7)
        f(c, **kw)
        b.proto(name, c.object(), solids, shadow, reach, slice=0)
        b.sizes[name] = c.triangles()
    pole = lambda r, h: [{'shape': 'cylinder', 'at': (0, h / 2, 0), 'radius': r, 'height': h, 'surface': 'wood'}]
    block = lambda x, y, z, s='stone': [{'shape': 'box', 'at': (0, y / 2, 0), 'half': (x / 2, y / 2, z / 2), 'surface': s}]
    make('lantern_big', lambda c: lantern(c, (0, 0, 0), 1.5, chain=0.12), reach=170, shadow=False)
    make('lantern_white', lambda c: lantern(c, (0, 0, 0), 1.35, WHITE, chain=0.12), reach=170, shadow=False)
    make('lantern_road', lambda c: lantern(c, (0, 0, 0), 1.25, chain=0.1), reach=190, shadow=False)
    make('lamp_post', lantern_post, pole(0.2, 3.4), 200)
    make('lamp_post_snow', lantern_post, pole(0.2, 3.4), 200, snow=True)
    make('lamp_black', black_post, pole(0.22, 3.4), 200)
    make('bollard', bollard, pole(0.17, 0.9), 90)
    make('guard_stone', guard_stone, block(0.58, 1.3, 0.5), 130)
    make('stake', stake, (), 110, False)
    make('kerb', kerb, (), 100, False)
    make('paver', paver, (), 100, False)
    make('paver_black', lambda c: paver(c, 'granite_black'), (), 120, False)
    make('stone_a', lambda c: c.boulder(0.26, MOSS, 1, (1.2, 0.75, 1), 0.3, scale=2), (), 70, False)
    make('stone_b', lambda c: (c.boulder(0.17, ROCK, 1, (1.1, 0.7, 1), 0.3, (0, 0, 0), scale=2), c.boulder(0.1, ROCK, 1, (1, 0.8, 1.2), 0.3, (0.3, -0.02, 0.12), scale=2)), (), 70, False)
    make('checkpoint', checkpoint, pole(0.17, 4.4), 260)
    make('milestone', milestone, block(0.5, 0.8, 0.26), 110)
    make('post', lambda c: carve(c, (0, -0.35, 0), [(0, 0.25)] + head(0.25, 1.36, 'knob'), TIMBER, 0.2), (), 150)
    make('post_spire', lambda c: carve(c, (0, -0.35, 0), [(0, 0.26)] + head(0.26, 1.36, 'spire'), TIMBER, 0.2), (), 170)
    make('post_rope', lambda c: (carve(c, (0, -0.35, 0), [(0, 0.25)] + head(0.25, 1.36, 'knob'), TIMBER, 0.2), band(c, (0, 0.88, 0), (0, 1, 0), 0.25, 0.25, 0.2)), (), 150)
    make('bench', bench, block(1.9, 0.9, 0.6, 'wood'), 130)
    make('bench_snow', bench, block(1.9, 0.9, 0.6, 'wood'), 130, snow=True)
    make('table', table, block(2.3, 0.8, 0.9, 'wood'), 140)
    make('table_snow', table, block(2.3, 0.8, 0.9, 'wood'), 140, snow=True)
    make('telescope', telescope, pole(0.35, 1.4), 120)
    make('brazier', brazier, pole(0.5, 1.1), 130)
    make('flagpole', lambda c: flagpole(c, 6.2), pole(0.18, 5.0), 220)
    make('map_board', lambda c: map_board(c, 2.0, 1.25), block(2.6, 2.4, 0.24, 'wood'), 150)
    make('map_board_snow', lambda c: map_board(c, 2.0, 1.25, snow=0.14), block(2.6, 2.4, 0.24, 'wood'), 150)
    make('barrel', barrel, (), 120)
    b.body('barrel', 28, 'wood', [{'shape': 'cylinder', 'at': (0, 0.46, 0), 'radius': 0.36, 'height': 0.92}], friction=0.6, restitution=0.2)
    make('hay', hay, (), 130)
    b.body('hay', 34, 'soft', [{'shape': 'box', 'at': (0, 0.62, 0), 'half': (0.55, 0.52, 0.52)}], friction=0.9, restitution=0.05)
    make('crate', crate, (), 110)
    b.body('crate', 16, 'wood', [{'shape': 'box', 'at': (0, 0.35, 0), 'half': (0.35, 0.35, 0.35)}], friction=0.6, restitution=0.15)
