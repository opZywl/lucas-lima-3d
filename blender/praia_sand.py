from praia_pier import *
from praia_rock import *

SAND, WETSAND = 'sand_dry', 'sand_wet'


def laid(b, c, g, flip=False, dark=None):
    g = np.asarray(g, float)
    uv = np.stack([g[:, :, 0], -g[:, :, 2]], -1)
    damp = np.array([[b.wet(p[0], p[2]) for p in row] for row in g])
    mid = (damp[:-1, :-1] + damp[1:, :-1] + damp[:-1, 1:] + damp[1:, 1:]) / 4 > 0.5
    for keep, m in ((~mid, SAND), (mid, WETSAND)):
        if keep.any():
            c.sheet(g, m, uv=uv, flip=flip, dark=dark, keep=keep)


def mound(b, c, x, z, rx, rz, h, yaw=0.0, seed=0, n=20, skew=0.22, m=SAND, dark=0.0):
    cs, sn = math.cos(yaw), math.sin(yaw)
    rows, shade = [], []
    for t in (0.0, 0.2, 0.42, 0.62, 0.82, 1.0):
        row = []
        for j in range(n + 1):
            a = TAU * j / n
            wob = 1 + 0.16 * fractal(math.cos(a) * 2 + seed, math.sin(a) * 2, 1.4, seed, 2)
            px, pz = (math.cos(a) * t + skew * (1 - t * t)) * rx * wob, math.sin(a) * t * rz * wob
            wx, wz = x + px * cs + pz * sn, z - px * sn + pz * cs
            lift = h * (1 - t * t) ** 1.5 * (1 + 0.25 * fractal(wx, wz, 1.6, seed + 3, 2)) if t < 1 else -0.05
            row.append((wx, b.ground(wx, wz) + lift, wz))
        rows.append(row)
        shade.append([dark] * (n + 1))
    laid(b, c, rows, True, np.array(shade))


def bank(b, c, points, width, h, seed=0, step=1.2, m=SAND):
    path = resample(smooth([(x, 0, z) for x, z in points], 0.6), step)
    n = len(path)
    rows = []
    for i, p in enumerate(path):
        d = unit(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
        side = np.array([-d[2], 0, d[0]])
        t = i / (n - 1)
        fade = min(1.0, min(t, 1 - t) * 7) ** 0.7
        w = width * (0.55 + 0.45 * fade) * (1 + 0.35 * fractal(p[0], p[2], 6, seed, 2))
        k = h * fade * (0.75 + 0.6 * fractal(p[0], p[2], 9, seed + 2, 2))
        row = []
        for u, q in ((-1.0, None), (-0.62, 0.22), (-0.28, 0.72), (0.0, 1.0), (0.26, 0.8), (0.55, 0.3), (0.85, None)):
            o = p + side * u * w
            row.append((o[0], b.ground(o[0], o[2]) + (-0.05 if q is None else max(0.0, k) * q), o[2]))
        rows.append(row)
    laid(b, c, rows)


def prints(b, c, points, stride=0.72, size=0.15, seed=0):
    path = resample(smooth([(x, 0, z) for x, z in points], 0.4), stride)
    r = random.Random(seed)
    verts, faces, shade = [], [], []
    for i in range(1, len(path) - 1):
        d = unit(path[i + 1] - path[i - 1])
        side = np.array([-d[2], 0, d[0]])
        o = path[i] + side * (0.13 if i % 2 else -0.13) + d * r.uniform(-0.05, 0.05)
        k = len(verts)
        verts.append((o[0], b.ground(o[0], o[2]) + 0.012, o[2]))
        shade.append(0.5)
        for j in range(6):
            a = TAU * j / 6
            q = o + d * math.cos(a) * size * 1.25 + side * math.sin(a) * size * 0.68
            verts.append((q[0], b.ground(q[0], q[2]) + 0.03, q[2]))
            shade.append(0.12)
        faces += [(k, k + 1 + (j + 1) % 6, k + 1 + j) for j in range(6)]
    v = np.array(verts)
    if np.cross(v[2] - v[0], v[1] - v[0])[1] < 0:
        faces = [f[::-1] for f in faces]
    c.emit(v, faces, [[(v[i][0], -v[i][2]) for i in f] for f in faces], SAND, shade)


def weedy(c, seed=0):
    r = random.Random(seed)
    for i in range(9):
        a, l = r.uniform(0, TAU), r.uniform(0.35, 0.95)
        w = r.uniform(0.03, 0.055)
        o = np.array([r.uniform(-0.35, 0.35), 0.03, r.uniform(-0.2, 0.2)])
        d, s = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
        left, right = [], []
        for t in np.linspace(0, 1, 6):
            p = o + d * l * t + s * 0.12 * math.sin(t * 5 + i) + (0, 0.05 * math.sin(math.pi * t) + 0.015 * i % 0.04, 0)
            q = w * (1 - 0.7 * t)
            left.append(p + s * q)
            right.append(p - s * q + (0, 0.02, 0))
        c.sheet(np.array([left, right]), 'hedge', dark=np.full((2, 6), 0.35 + 0.1 * (i % 3)))
        c.sheet(np.array([left, right]), 'hedge', flip=True, dark=np.full((2, 6), 0.5))


def shells(c, seed=0):
    r = random.Random(seed)
    for i in range(6):
        x, z = r.uniform(-0.6, 0.6), r.uniform(-0.4, 0.4)
        s = r.uniform(0.06, 0.13)
        if i % 3 == 0:
            c.lathe([(s * 0.9, 0.0), (s, s * 0.2), (s * 0.6, s * 0.75), (s * 0.2, s * 1.25), (0.0, s * 1.6)], 'matte_white' if i else 'terracotta', 7, (x, 0, z))
        else:
            fan = [(x + math.cos(a) * s, 0.02 + 0.5 * s * (1 - abs(math.cos(a))), z + math.sin(a) * s * 0.9) for a in np.linspace(0.3, math.pi - 0.3, 6)]
            c.raw([(x, 0.0, z - s * 0.5)] + fan, [(0, j + 1, j) for j in range(1, 6)] + [(0, j, j + 1) for j in range(1, 6)], 'matte_white' if i % 2 else 'plaster_warm')


def groyne(c, seed=0):
    r = random.Random(seed)
    w = 0.17
    c.log((0, -1.6, 0), (r.uniform(-0.05, 0.05), 1.0, r.uniform(-0.05, 0.05)), w, w * 0.86, 'planks_weathered', 8, 3, 0.09, cap_m='wood_plain', dark=0.1)
    c.lathe([(w * 1.13, -0.45), (w * 1.16, 0.0), (w * 1.02, 0.18)], 'hedge', 8, dark=0.3)
    barnacles(c, (0, 0.05, 0), (0, 1, 0), w * 1.0, 0.45, 9, seed + 3)


def groynes(b):
    b.model('estacao', lambda c: groyne(c, 3), reach=320, seed=131)
    r = random.Random(17)
    for x0, z0, x1, z1 in ((-10.5, 345.0, -13.0, 372.0), (107.5, 338.5, 110.5, 362.0), (-70.0, 351.0, -68.0, 374.0)):
        n = int(math.hypot(x1 - x0, z1 - z0) / 0.62)
        for i in range(n + 1):
            t = i / n
            x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
            top = 1.95 * (1 - t) + 0.95 * t + r.uniform(-0.16, 0.2)
            if r.random() < 0.06:
                top -= 0.7
            b.place('estacao', (x + r.uniform(-0.05, 0.05), top - 1.0, z), r.uniform(0, TAU), 1.0, r.uniform(0.82, 1.12))
        g = max(0.0, b.ground((x0 + x1) / 2, (z0 + z1) / 2))
        l = math.hypot(x1 - x0, z1 - z0)
        b.collider('box', ((x0 + x1) / 2, g + 0.5, (z0 + z1) / 2), half=(0.2, 1.0, l / 2), yaw=heading(x1 - x0, z1 - z0), surface='wood')


def scatter(b):
    b.model('algas', lambda c: weedy(c, 2), shadow=False, reach=90, seed=132)
    b.model('conchas', lambda c: shells(c, 5), shadow=False, reach=70, seed=133)
    c = b.clay('relevo da areia', 134, shadow=False)
    r = random.Random(44)
    G = (('beach_grass', -0.6, 0.3, 1.1), ('fern', 0.9, -0.2, 1.1), ('agave', 1.6, 0.3, 0.8), ('beach_grass', 0.2, -0.6, 1.0))
    T = (('beach_grass', -1.5, 0.5, 1.2), ('fern', 1.5, 0.8, 1.0))
    sites = [
        ('rocha_alta', -112.0, 332.0, 0.4, 1.0, True), ('rocha_longa', -108.4, 335.6, 1.9, 0.8, True), ('rocha_baixa', -108.6, 330.4, 0.6, 1.2, True),
        ('rocha_longa', -67.0, 345.5, 0.5, 0.95, True), ('rocha_baixa', -62.8, 347.6, 2.2, 1.3, True),
        ('rocha_longa', -4.5, 335.0, 2.7, 1.05, True), ('rocha_alta', -8.6, 338.4, 1.2, 0.72, True), ('rocha_baixa', -0.6, 337.8, 0.4, 1.3, True),
        ('rocha_longa', 58.6, 347.2, 2.4, 0.95, True), ('rocha_baixa', 55.0, 348.4, 1.0, 1.25, True),
        ('rocha_longa', 103.0, 343.2, 0.2, 0.9, True), ('rocha_baixa', 100.4, 345.6, 1.7, 1.0, True),
        ('rocha_alta', 190.0, 334.0, 0.9, 1.35, True), ('rocha_longa', 191.0, 325.0, 2.0, 1.4, True), ('rocha_baixa', 187.5, 338.5, 0.0, 1.5, True),
        ('rocha_longa', 97.0, 368.0, 0.7, 1.25, False), ('rocha_alta', -44.0, 371.0, 2.1, 1.1, False), ('rocha_baixa', 102.0, 364.0, 1.2, 1.6, False),
    ]
    for name, x, z, yaw, size, solid in sites:
        if solid and name != 'rocha_baixa':
            b.free(name, x, z, 2.2 * size)
        rock(b, name, x, z, yaw, size, 0.28, (T if name == 'rocha_alta' else G) if name != 'rocha_baixa' and z < 350 else (), solid)
        if z < 350 and name != 'rocha_baixa':
            mound(b, c, x + 0.4, z - 0.3, 4.4 * size, 3.5 * size, 0.5 * size, yaw, r.randrange(99))
    for x, z, rx, rz, h, yaw in ((38, 341, 9, 3.4, 0.34, 0.06), (-24, 344.5, 11, 3.0, 0.36, -0.04), (84, 337, 8, 3.2, 0.3, 0.1), (-54, 306.5, 7, 3.2, 0.5, 0.05), (12, 303.5, 6, 3.0, 0.42, 0.2), (59, 306, 6, 3.0, 0.4, -0.1), (108, 303, 7, 3.4, 0.45, 0.1), (-95.5, 322, 6, 3.0, 0.38, 0.4), (78, 312, 6, 3.6, 0.34, 0.3)):
        mound(b, c, x, z, rx, rz, h, yaw, r.randrange(99), 24)
    bank(b, c, [(-132, 349), (-112, 349.6), (-92, 351), (-74, 351.6)], 2.6, 0.24, 1)
    bank(b, c, [(-58, 350.4), (-36, 351.4), (-16, 351.2)], 2.8, 0.26, 2)
    bank(b, c, [(4, 350.8), (24, 350.6), (46, 349.4), (64, 347.6)], 2.6, 0.24, 3)
    bank(b, c, [(82, 345.6), (93, 343.6), (103, 341.8)], 2.4, 0.22, 4)
    fine = b.clay('rastros', 135, shadow=False, detail=True)
    for k, path in enumerate(([(9, 305), (4, 318), (6, 330), (1, 342), (3, 353)], [(30, 312), (36, 324), (31, 336), (35, 350)], [(48, 306), (50, 322), (57, 334), (49, 346)], [(-26, 306), (-28, 311)], [(-64, 310), (-62, 324), (-65, 332)], [(84, 306), (82, 320), (90, 334), (92, 343)], [(-100, 312), (-107, 324), (-118, 334)], [(60, 312), (62, 330), (80, 341), (98, 338)])):
        prints(b, fine, path, seed=k)
    for i in range(46):
        x = -136 + 300 * (i + r.random()) / 46
        z = 353.2 - max(0.0, (x - 20) * 0.085) + r.uniform(-1.6, 1.2)
        if 66 < x < 77 or b.ground(x, z) < 0.12:
            continue
        b.place('algas' if i % 3 else 'conchas', (x, b.ground(x, z) + 0.015, z), r.uniform(0, TAU), r.uniform(0.8, 1.5), r.uniform(0.85, 1.1))
    groynes(b)
