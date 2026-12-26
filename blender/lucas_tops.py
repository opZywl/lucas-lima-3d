from lucas_house import *

HALF = np.vstack([[(0.0, 8.0)], arc2(1.0, 5.3, 2.7, 90, 0, 6), [(3.7, 4.0)], arc2(6.4, 2.7, 2.7, 180, 270, 6)])


def brace_path(height, n=1):
    low = HALF[::-1].copy()
    low[:, 1] *= -1
    p = np.vstack([HALF, low[1:]]) * (height / 16)
    return smooth_path(p, n) if n > 1 else p


def braces(c, at, height, thick, deep, m, gap=0.0, dot=None, yaw=0.0):
    p = brace_path(height)
    with c.at(*at, yaw):
        for side in (-1, 1):
            path = np.c_[side * (gap + height * 0.12 + p[:, 0]), p[:, 1] + height / 2, np.zeros(len(p))]
            swell = 1 + 0.22 * np.exp(-((p[:, 1]) / (height * 0.12)) ** 2)
            c.rail(path, thick * swell, deep, m, (0, 0, 1), min(thick, deep) * 0.36, bevel=True)
        if dot:
            bead(c, (0, height * 0.5, 0), height * 0.085, dot, 14, 9)


def cog(c, at, r, deep, m, teeth=9, hub_=GOLD, yaw=0.0, roll=0.0):
    k = []
    for q in range(teeth):
        a = q * TAU / teeth
        s = TAU / teeth
        for t, e in ((-0.27, 0.8), (-0.17, 1.0), (0.17, 1.0), (0.27, 0.8)):
            k.append((math.cos(a + t * s) * r * e, math.sin(a + t * s) * r * e))
    k = np.array(k)
    e = deep * 0.18
    with c.at(*at, yaw, 0, roll):
        rings = [np.c_[k * f, np.full(len(k), z)] for f, z in ((0.93, -deep / 2), (1.0, -deep / 2 + e), (1.0, deep / 2 - e), (0.93, deep / 2))]
        c.loft(rings, m, caps=(True, True))
        torus(c, (0, 0, deep / 2), r * 0.36, r * 0.1, hub_, 14, 6)
        c.disc(r * 0.34, (0, 0, deep / 2 + 0.03), INK, 14)


def wrench(c, at, size, m=STEEL, roll=0.6, grip=RED):
    with c.at(*at, 0, 0, roll, size):
        for s in (-1, 1):
            t = np.linspace(-2.35, 2.35, 11) * 0.95
            path = np.stack([np.sin(t) * 0.62, s * (2.35 + 0.05) - s * np.cos(t) * 0.62, np.zeros(11)], 1)
            c.rail(path, 0.42, 0.5, m, (0, 0, 1), 0.14)
        plank(c, (0, -1.75, 0), (0, 1.75, 0), 0.56, 0.42, m, step=9)
        plank(c, (0, -1.0, 0), (0, 1.0, 0), 0.72, 0.56, grip, step=9)


def book(c, at, w, tall, cover, page=CREAM, pitch=-0.35, yaw=0.0, lines=PLUM):
    n = 9
    with c.at(*at, yaw, pitch):
        for s in (-1, 1):
            t = np.linspace(0, 1, n)
            x = s * t * w / 2
            y = 0.55 * np.sin(np.minimum(t * 1.25, 1) * math.pi) ** 0.8 * w * 0.16 + 0.12
            top = np.stack([np.stack([x, y + 0.22, np.full(n, z)], 1) for z in (-tall / 2, tall / 2)])
            c.sheet(top, page, (0, 1, 0))
            for z, f in ((-tall / 2, -1), (tall / 2, 1)):
                c.sheet(np.stack([np.stack([x, y + 0.22, np.full(n, z)], 1), np.stack([x, y * 0.3 - 0.05, np.full(n, z)], 1)]), IVORY, (0, 0, f))
            c.sheet(np.stack([np.array([(x[-1], y[-1] + 0.22, z), (x[-1], y[-1] * 0.3 - 0.05, z)]) for z in (-tall / 2, tall / 2)]), IVORY, (s, 0, 0))
            for q in range(5):
                z = -tall * 0.34 + q * tall * 0.16
                a, b = 2, n - (2 if q % 3 else 3)
                c.rail(np.stack([x[a:b], y[a:b] + 0.24, np.full(b - a, z)], 1), 0.22, 0.05, lines, (0, 1, 0), 0.015)
            plank(c, (0, -0.02, 0), (s * (w / 2 + 0.35), 0.1, 0), tall + 0.7, 0.34, cover, (0, 1, 0), 0.12)
        sausage(c, [(0, 0.02, -tall / 2 - 0.35), (0, 0.02, tall / 2 + 0.35)], 0.36, cover, 8)
        plank(c, (0.5, 0.55, tall / 2 - 0.4), (0.7, 0.2, tall / 2 + 1.5), 0.42, 0.08, YELLOW, (0, 1, 0), 0.02)


def donut(c, at, r, thick=None, icing=RED, pitch=0.0, yaw=0.0, seeds=26, dough=HONEY):
    t = thick or r * 0.42
    with c.at(*at, yaw, pitch):
        torus(c, (0, 0, 0), r, t, dough, 24, 10)
        a = np.linspace(0, TAU, 33)
        rings = []
        for q in range(33):
            ray = np.array([math.cos(a[q]), math.sin(a[q]), 0])
            wob = 0.16 * math.sin(a[q] * 5 + 0.6) + 0.1 * math.sin(a[q] * 3)
            b = np.linspace(-0.25 - wob, math.pi + 0.25 + wob * 0.8, 8)
            rings.append(np.stack([ray * (r + math.cos(v) * t * 1.07) + np.array([0, 0, math.sin(v) * t * 1.07]) for v in b]))
        rings = np.array(rings)
        rings[-1] = rings[0]
        c.sheet(rings.transpose(1, 0, 2), icing, (0, 0, 1))
        for q in range(seeds):
            v, b = q * 2.399, 0.5 + 0.7 * ((q * 0.618) % 1) * 3
            b = 0.55 + (b % 2.0)
            ray = np.array([math.cos(v), math.sin(v), 0])
            p = ray * (r + math.cos(b) * t * 1.1) + np.array([0, 0, math.sin(b) * t * 1.1])
            d = np.cross(ray, (0, 0, 1)) * math.cos(q) + ray * math.sin(q) * 0.6
            c.tube([p - d * t * 0.13, p + d * t * 0.13], t * 0.06, (SNOW, YELLOW, BLUE, GREEN)[q % 4], 5)


def bulb(c, at, r, base=GOLD, glass=GLOW, tilt=0.0):
    with c.at(*at, 0, 0, tilt, r):
        c.lathe([(0.5, -1.55), (0.54, -1.5), (0.5, -1.38), (0.56, -1.28), (0.5, -1.16), (0.56, -1.06), (0.5, -0.94), (0.52, -0.86)], base, 14)
        c.lathe([(0.001, -1.75), (0.28, -1.7), (0.42, -1.54)], IRON, 14)
        t = np.linspace(-0.82, math.pi / 2, 9)
        c.lathe(np.vstack([[(0.46, -0.9)], np.stack([np.cos(t) * 1.0 + 1e-3, np.sin(t) * 1.0], 1)]), glass, 18)


def gamepad(c, at, w, m=IVORY, yaw=0.0, pitch=0.0, roll=0.0):
    k = w / 6
    with c.at(*at, yaw, pitch, roll, k):
        with c.at(0, 0, 0, 0, math.pi / 2):
            puff(c, (4.6, 1.15, 2.7), (0, -0.55, 0), m, 0.5, n=3, foot=True)
        for s in (-1, 1):
            sausage(c, [(s * 1.85, 0.35, 0), (s * 2.35, -0.5, -0.02), (s * 2.6, -1.75, 0.05)], [1.0, 0.92, 0.72], m, 10)

        with c.at(-1.65, 0.45, 0.62):
            puff(c, (1.15, 0.38, 0.3), (0, -0.19, 0), INK, 0.1, seg=1)
            puff(c, (0.38, 1.15, 0.3), (0, -0.575, 0), INK, 0.1, seg=1)
        for (x, y), m2 in zip(((0, 0.45), (0.45, 0), (0, -0.45), (-0.45, 0)), (YELLOW, RED, GREEN, BLUE)):
            bead(c, (1.65 + x, 0.45 + y, 0.62), 0.24, m2, 9, 5, (1, 1, 0.8))
        for s in (-1, 1):
            with c.at(s * 0.75, -0.55, 0.55, 0, math.pi / 2):
                c.lathe([(0.42, 0), (0.42, 0.12), (0.2, 0.16), (0.2, 0.42), (0.4, 0.5), (0.38, 0.62), (0.001, 0.58)], INK, 12)
        c.disc(0.2, (0, 0.55, 0.64), GLOW, 10)


def pencil(c, a, b, r, m=YELLOW, sharp=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    long = np.linalg.norm(d)
    at = lambda t: a + d / long * t
    hexa = circle(1.0, 6)
    ref = (0, 0, 1) if abs(unit(d)[2]) < 0.8 else (0, 1, 0)
    c.rail([at(r * 2.2), at(long - r * 2.6)], r, r, m, ref, profile=hexa, caps=(True, True))
    c.tube([at(r * 1.1), at(r * 2.25)], r * 1.04, STEEL, 10)
    sausage(c, [at(r * 0.55), at(r * 1.1)], r * 0.98, RED, 10)
    c.rail([at(long - r * 2.6), at(long - r * 0.9)], [r, r * 0.42], [r, r * 0.42], CREAM, ref, profile=hexa, caps=(False, False))
    c.rail([at(long - r * 0.95), at(long)], [r * 0.44, 0.02], [r * 0.44, 0.02], INK, ref, profile=hexa, caps=(False, True))


def headphones(c, at, r, m=INDIGO, pad=RED, yaw=0.0):
    with c.at(*at, yaw):
        t = np.linspace(-0.25, math.pi + 0.25, 17)
        path = np.stack([np.cos(t) * r, np.sin(t) * r, np.zeros(17)], 1)
        c.rail(path, r * 0.34, r * 0.2, m, (0, 0, 1), r * 0.06)
        for s in (-1, 1):
            with c.at(s * r * 0.98, -r * 0.42, 0, s * math.pi / 2, math.pi / 2):
                c.lathe(np.array([(0.001, -0.05), (0.5, -0.05), (0.6, 0.06), (0.6, 0.26), (0.46, 0.38), (0.001, 0.4)]) * r, m, 16)
                c.lathe(np.array([(0.001, -0.42), (0.42, -0.4), (0.56, -0.28), (0.56, -0.14), (0.44, -0.04)]) * r, pad, 16)


def camera(c, at, w, m=INK, yaw=0.0, pitch=0.0, roll=0.0):
    k = w / 5
    with c.at(*at, yaw, pitch, roll, k):
        puff(c, (5.0, 3.1, 2.0), (0, 0, 0), m, 0.42, foot=True)
        puff(c, (5.08, 1.0, 2.08), (0, 1.9, 0), RED, 0.14, foot=True, seg=1)
        puff(c, (1.9, 0.8, 1.5), (0, 3.0, 0), m, 0.25, 0.8)
        c.disc(0.42, (0, 3.42, 0.72), GLOW, 10)
        with c.at(0, 1.45, 0.95, 0, math.pi / 2):
            c.lathe([(1.45, 0), (1.45, 0.5), (1.3, 0.62), (1.3, 1.15), (1.42, 1.25), (1.42, 1.5), (1.18, 1.58), (1.1, 1.2)], IVORY, 20)
        c.disc(1.12, (0, 1.45, 2.12), INK, 18)
        torus(c, (0, 1.45, 2.14), 0.62, 0.1, BLUE, 16, 5)
        bead(c, (0.42, 1.85, 2.2), 0.17, GLOW, 8, 5)
        c.tube([(1.75, 3.0, 0), (1.75, 3.35, 0)], 0.42, RED, 12)
        c.disc(0.26, (-1.8, 2.45, 1.08), GLOW, 10)


def icecream(c, at, r, tilt=0.0):
    with c.at(*at, 0, 0, tilt):
        c.lathe(np.array([(0.05, -2.9), (0.32, -2.2), (0.98, -0.2), (1.06, 0.0), (0.9, 0.08)]) * r, HONEY, 14)
        for q in range(5):
            y = -2.4 + q * 0.5
            torus(c, (0, y * r, 0), r * (0.27 + (y + 2.4) * 0.335), r * 0.045, PLUM, 14, 5, (0, 1, 0))
        for y, k, m in ((0.55, 1.12, RED), (1.75, 0.94, CREAM), (2.75, 0.72, MINT)):
            bead(c, (0, y * r, 0), k * r, m, 16, 8)
            for q in range(7):
                a = q * TAU / 7
                bead(c, (math.cos(a) * k * r * 0.86, (y - 0.42 * k) * r, math.sin(a) * k * r * 0.86), k * r * 0.3, m, 7, 4)
        bead(c, (0, 3.62 * r, 0), 0.3 * r, RED, 10, 6)
        c.tube(np.array([(0, 3.8, 0), (0.12, 4.15, 0), (0.4, 4.35, 0)]) * r, 0.05 * r, LEAF, 5)
        c.tube(np.array([(0.5, 2.6, 0.3), (1.35, 4.1, 0.5)]) * r, 0.17 * r, PLUM, 8)


def paper_plane(c, size=1.0, m=SNOW, second=PALE):
    s = size
    nose, tail = np.array((0, 0.1, -2.0)) * s, 1.6 * s
    for k in (-1, 1):
        wing = np.array([nose, (k * 1.9 * s, 0.35 * s, tail), (k * 0.28 * s, 0.12 * s, tail)])
        c.face(wing, m, (0, 1, 0))
        c.face(wing - (0, 0.03, 0), second, (0, -1, 0))
        keel = np.array([nose, (k * 0.28 * s, 0.12 * s, tail), (0, -0.62 * s, tail * 0.9)])
        c.face(keel, second, (k, 0.2, 0))
    c.face(np.array([(-0.28 * s, 0.12 * s, tail), (0, -0.62 * s, tail * 0.9), (0.28 * s, 0.12 * s, tail)]), INK, (0, 0, 1))


def envelope(c, at, w, h, m=IVORY, seal=RED, yaw=0.0, pitch=0.0):
    with c.at(*at, yaw, pitch):
        puff(c, (w, h, 0.9), (0, 0, 0), m, 0.2, foot=True, seg=1)
        for a, b in (((-w / 2 + 0.2, h - 0.2), (0, h * 0.4)), ((w / 2 - 0.2, h - 0.2), (0, h * 0.4)), ((-w / 2 + 0.2, 0.25), (-w * 0.14, h * 0.45)), ((w / 2 - 0.2, 0.25), (w * 0.14, h * 0.45))):
            plank(c, (*a, 0.47), (*b, 0.5), 0.2, 0.12, PLUM, step=9)
        with c.at(0, h * 0.42, 0.52, 0, math.pi / 2):
            c.lathe([(h * 0.17, 0), (h * 0.15, 0.14), (0.001, 0.16)], seal, 12)


def crt(c, w, h, deep=3.0, m=CORN, trim=IVORY, lip=0.62, feet=True, back=True, y=0.0, n=3):
    ww, hh = w + lip * 2, h + lip * 2.2
    r = 0.55
    with c.at(0, y, 0):
        shape = lambda e: loop(ww - e * 2, hh - e * 2, r, n)
        rings = []
        for e, z in ((lip * 0.92, -0.02), (lip * 0.55, 0.3), (0.16, 0.34), (0.0, 0.14), (0.0, -deep * 0.42), (0.3, -deep * 0.56), (ww * 0.16, -deep * 0.92), (ww * 0.19, -deep)):
            s = shape(e)
            rings.append(np.c_[s[:, 0], s[:, 1] + hh / 2 - lip * 1.2, np.full(len(s), z)])
        c.loft(rings[:3], trim, caps=(False, False), facing=None)
        c.loft(rings[2:], m, caps=(False, back))


def monitor(c, at, w, h, m=IVORY, face=None, stand=PLUM, yaw=0.0):
    with c.at(*at, yaw):
        crt(c, w, h, 1.6, m, INK, 0.45, y=1.5)
        c.face([(-w / 2, 1.5, 0.02), (w / 2, 1.5, 0.02), (w / 2, 1.5 + h, 0.02), (-w / 2, 1.5 + h, 0.02)], face or GLOW, (0, 0, 1))
        plank(c, (0, 0.2, -0.6), (0, 1.4, -0.5), 1.0, 0.7, stand)
        puff(c, (w * 0.55, 0.36, 2.4), (0, 0, -0.4), stand, 0.15)


def cup(c, at, r, m=IVORY, band=RED, coffee=PLUM, saucer=True, yaw=0.0, handle=True):
    with c.at(*at, yaw):
        if saucer:
            c.lathe(np.array([(0.5, 0.0), (0.6, 0.02), (1.35, 0.2), (1.62, 0.36), (1.6, 0.44), (1.2, 0.3), (0.6, 0.16), (0.3, 0.16)]) * r, m, 24)
        c.lathe(np.array([(0.55, 0.14), (0.62, 0.2), (0.86, 0.62), (0.96, 1.0)]) * r, m, 22)
        c.lathe(np.array([(0.96, 1.0), (1.0, 1.3)]) * r, band, 22)
        c.lathe(np.array([(1.0, 1.3), (1.02, 1.62), (1.0, 1.7), (0.93, 1.7), (0.9, 1.5)]) * r, m, 22)
        c.disc(0.92 * r, (0, 1.52 * r, 0), coffee, 22, (0, 1, 0))
        if handle:
            t = np.linspace(-1.2, 1.35, 9)
            c.rail(np.stack([(0.82 + np.cos(t) * 0.62) * r, (0.98 + np.sin(t) * 0.46) * r, np.zeros(9)], 1), 0.2 * r, 0.24 * r, m, (0, 0, 1), 0.07 * r, caps=(False, False))


def swirl(c, at, r, m=SNOW):
    x, y, z = at
    t = np.linspace(0, 1, 13)
    path = np.stack([x + np.sin(t * 7) * r * (0.5 - 0.2 * t), y + t * r * 3.6, z + np.cos(t * 5) * r * 0.2], 1)
    sausage(c, path, r * np.interp(t, [0, 0.25, 0.7, 1], [0.16, 0.34, 0.26, 0.08]), m, 8)


def alarm(c, r, m=RED, trim=IVORY, bell=GOLD, deep=1.7):
    with c.at(0, 0, 0, 0, math.pi / 2):
        c.lathe([(r * 0.8, -deep), (r * 1.0, -deep * 0.8), (r * 1.08, -deep * 0.35), (r * 1.08, 0.1), (r * 1.0, 0.34), (r * 0.9, 0.3)], m, 28)
        c.disc(r * 0.8, (0, -deep, 0), m, 28, (0, -1, 0))
    for s in (-1, 1):
        with c.at(0, 0, -deep * 0.35, 0, 0, -s * 0.62):
            c.tube([(0, r * 1.02, 0), (0, r * 1.32, 0)], r * 0.07, IRON, 8)
            t = np.linspace(0, math.pi / 2, 6)
            c.lathe(np.stack([np.cos(t) * r * 0.44 + 1e-3, r * 1.24 + np.sin(t) * r * 0.36], 1), bell, 16)
            c.disc(r * 0.44, (0, r * 1.24, 0), PLUM, 16, (0, -1, 0))
            bead(c, (0, r * 1.64, 0), r * 0.07, IRON, 8, 5)
        with c.at(0, 0, -deep * 0.35, 0, 0, s * 0.5):
            sausage(c, [(0, -r * 1.02, 0), (0, -r * 1.42, 0)], [r * 0.12, r * 0.15], IRON, 8)
    plank(c, (0, r * 1.05, -deep * 0.35), (0, r * 1.5, -deep * 0.35), r * 0.09, r * 0.09, IRON, step=9)
    bead(c, (0, r * 1.56, -deep * 0.35), r * 0.13, IRON, 9, 6)


def handset(c, a, b, rise, r, m=RED, n=13):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)
    p = a + (b - a) * t[:, None]
    p[:, 1] += rise * np.sin(t * math.pi) ** 0.55
    side = unit(np.cross(b - a, (0, 1, 0)))
    c.rail(p, r * np.interp(t, [0, 0.2, 0.5, 0.8, 1], [1.5, 1.15, 1.0, 1.15, 1.5]), r * 1.35, m, side, r * 0.3)
    return p


def bubble(c, w, h, deep=0.8, m=IVORY, tail=-1, trim=None):
    puff(c, (w, h, deep), (0, 0, 0), m, min(w, h) * 0.22, n=3, foot=True)
    p = np.array([(tail * w * 0.12, 0.35, 0), (tail * w * 0.3, 0.35, 0), (tail * w * 0.36, -h * 0.24, 0)])
    for z, f in ((deep * 0.36, 1), (-deep * 0.36, -1)):
        c.face(p + (0, 0, z), m, (0, 0, f))
    for q in range(3):
        a, b = p[q], p[(q + 1) % 3]
        if q == 0:
            continue
        mid = (a + b) / 2 - p.mean(0)
        c.face([a + (0, 0, deep * 0.36), b + (0, 0, deep * 0.36), b - (0, 0, deep * 0.36), a - (0, 0, deep * 0.36)], m, mid)


def cursor(c, size, m=IVORY, edge=INK, deep=0.7):
    p = np.array([(0, 0), (0, -1.62), (0.38, -1.27), (0.62, -1.82), (0.88, -1.7), (0.64, -1.17), (1.14, -1.14)]) * size
    c.rail(np.c_[np.vstack([p, p[:1], p[1:2]]), np.zeros(9)], 0.2 * size, deep * 0.8, edge, (0, 0, 1), 0.06 * size, caps=(False, False))
    for z, f in ((deep / 2, 1), (-deep / 2, -1)):
        q = np.c_[p, np.full(7, z)]
        c.face(q[[0, 1, 2, 5, 6]], m, (0, 0, f))
        c.face(q[[2, 3, 4, 5]], m, (0, 0, f))


def note(c, at, size, m=INK, yaw=0.0):
    with c.at(*at, yaw, 0, 0, size):
        for x in (-0.7, 0.7):
            bead(c, (x - 0.32, 0.3 + (0.12 if x > 0 else 0), 0), 0.46, m, 10, 6, (1.15, 0.8, 0.7))
            c.tube([(x + 0.08, 0.35, 0), (x + 0.08, 2.5 + (0.3 if x > 0 else 0), 0)], 0.1, m, 7)
        plank(c, (-0.68, 2.42, 0), (0.84, 2.72, 0), 0.42, 0.28, m, step=9)


def star(c, at, r, m=YELLOW, deep=0.5, roll=0.0, yaw=0.0, k=0.52, n=5):
    with c.at(*at, yaw, 0, roll):
        a = np.arange(n * 2) * math.pi / n + math.pi / 2
        s = np.stack([np.cos(a), np.sin(a)], 1) * np.where(np.arange(n * 2) % 2, k, 1.0)[:, None] * r
        c.loft([np.c_[s * f, np.full(len(s), z)] for f, z in ((0.82, -deep / 2), (1.0, -deep / 6), (1.0, deep / 6), (0.82, deep / 2))], m, caps=(True, True))


def lettering(body, size, m, depth=0.5, bevel=0.06):
    cu = bpy.data.curves.new('letras', 'FONT')
    cu.body = body
    cu.font = bpy.data.fonts.load(os.path.join(FONTS, 'SpaceGrotesk-Bold.ttf'), check_existing=True)
    cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset, cu.align_x, cu.resolution_u = size, depth / 2, bevel, 0, 0.012 * size, 'CENTER', 3
    o = bpy.data.objects.new('letras', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    me.materials.clear()
    return obj('letras', me, m)


def pour(c, o, m, at=(0, 0, 0)):
    me = o.data
    p = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype(float) + np.asarray(at, float)
    start = c.put(p)
    for face in me.polygons:
        ids = np.array(face.vertices) + start
        c.ngon(ids, np.zeros((len(ids), 2)), m)
    bpy.data.objects.remove(o)


def word(c, body, size, m, at=(0, 0, 0), depth=0.5, bevel=0.06):
    pour(c, lettering(body, size, m, depth, bevel), m, at)
