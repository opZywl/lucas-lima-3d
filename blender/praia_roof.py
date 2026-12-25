from praia_craft import *


def slope_of(t, flare=0.26, steep=1.9):
    return (1 - flare) * (1 - t) ** steep + flare * (1 - t)


def hood(c, at, radius, base, top, half=0.0, half_top=None, layers=4, corner=2.0, wide=1.0, n=30, flare=0.26, steep=1.9, saddle=0.0, thick=0.22, jag=0.16, seed=0, crown=0.14, ceiling=True, ridge=True, horns=0.9, tuft=True, m=STRAW, beam=TIMBER):
    x0, y0, z0 = at
    half_top = half if half_top is None else half_top

    def ring(t, lift=0.0):
        r = radius * (crown + (1 - crown) * t)
        h = half_top + (half - half_top) * t
        y = base + (top - base) * slope_of(t, flare, steep)
        reach = h + r
        return np.array([(x0 + x, y0 + y + lift + saddle * (x / reach) ** 2 * (1 - 0.45 * t), z0 + z) for x, z in pod(h, r, corner, wide, n)])
    for i in range(layers):
        t0, t1 = i / layers, (i + 1) / layers
        over = 0.42 / layers
        upper = ring(max(0.0, t0 - over * 0.5), -0.03)
        lower = ring(min(1.0, t1 + over * 0.4) if i < layers - 1 else 1.0)
        straw(c, upper, lower, thick * 1.25, m, jag * 2.2, 0.07 + 0.05 * radius / 3, True, seed=seed * 17 + i, teeth=True)
    if ceiling:
        rows = [ring(t, -0.16) for t in (1.0, 0.72, 0.42, 0.12, 0.0)]
        g = np.array([np.concatenate([r, r[:1]]) for r in rows])
        c.sheet(g, m, dark=np.repeat(np.array([[0.35], [0.5], [0.65], [0.75], [0.8]]), n + 1, 1))
    if half_top > 0.3:
        crest = [(x0 + x, y0 + top + 0.06 + saddle * (x / (half_top + radius * crown)) ** 2, z0) for x in np.linspace(-half_top - radius * crown * 0.7, half_top + radius * crown * 0.7, 9)]
        c.path_beam(crest, radius * crown * 1.15, 0.36, m, 0.12)
        for i in range(1, 8, 2):
            p = np.array(crest[i])
            c.lashing(p, (1, 0, 0), radius * crown * 1.1, 0.34, 3, 0.035)
            for s in (-1, 1):
                c.log(p + (0.0, 0.34, -s * 0.16), p + (0.0, -0.34, s * 0.52), 0.05, 0.04, beam, 6, wobble=0.02)
        if horns:
            for s, p in ((-1, crest[0]), (1, crest[-1])):
                horn(c, p, (s, 0.0, 0), size=horns, w=0.3, h=0.26, m=beam)
    elif tuft:
        r = radius * crown
        rings = [(r * 1.25, y0 + top - 0.1), (r * 0.95, y0 + top + 0.16), (r * 0.7, y0 + top + 0.3), (r * 0.95, y0 + top + 0.52), (r * 0.62, y0 + top + 0.62), (0.05, y0 + top + 0.5)]
        c.lathe(rings, m, 10, (x0, 0, z0))
        c.lashing((x0, y0 + top + 0.3, z0), (0, 1, 0.001), r * 1.35, r * 1.35, 4, 0.03, up=(0, 0, 1))
        if horns:
            c.lathe([(0.07, y0 + top + 0.4), (0.07, y0 + top + 0.9), (0.15, y0 + top + 1.0), (0.17, y0 + top + 1.12), (0.09, y0 + top + 1.26), (0.0, y0 + top + 1.6)], beam, 7, (x0, 0, z0))


def gable(c, half, rise, length, layers=4, saddle=0.0, thick=0.2, jag=0.14, seed=0, flare=0.26, steep=1.7, m=STRAW, under=PALE, start=0.0, step=0.45, sides=(1, -1), ridge=True, beam=TIMBER):
    n = max(5, int(length / step))
    zs = np.linspace(-length / 2, length / 2, n + 1)

    def strip(side, t, lift=0.0):
        x, y = half * t, rise * slope_of(t, flare, steep)
        return np.array([(side * x, y + lift + saddle * (z * 2 / length) ** 2 * (1 - 0.5 * t), z) for z in zs])
    for side in sides:
        for i in range(layers):
            t0, t1 = i / layers, (i + 1) / layers
            over = 0.42 / layers
            upper, lower = strip(side, max(start, t0 - over * 0.5), -0.03), strip(side, min(1.0, t1 + over * 0.4) if i < layers - 1 else 1.0)
            straw(c, upper, lower, thick * 1.25, m, jag * 2.2, 0.1, False, seed=seed * 13 + i + (50 if side > 0 else 0), teeth=True)
        g = np.array([strip(side, t, -0.1) for t in (0.0, 0.25, 0.5, 0.75, 1.0)])
        c.sheet(g, under, uv=[[(z, k * rise * 0.4) for z in zs] for k in range(5)], flip=side > 0, dark=np.repeat(np.array([[0.7], [0.55], [0.4], [0.3], [0.2]]), n + 1, 1))
    if ridge:
        crest = strip(1, 0.0, 0.1)
        c.path_beam(crest, 0.5, 0.34, m, 0.12)
        for i in range(1, n, 2):
            p = crest[i]
            c.lashing(p, (0, 0, 1), 0.48, 0.32, 3, 0.032)
            for s in (-1, 1):
                c.log(p + (-s * 0.18, 0.36, 0.0), p + (s * 0.5, -0.42, 0.0), 0.05, 0.042, beam, 6, wobble=0.02)
    return strip


def verge(c, half, rise, z, out=1, board=0.34, thick=0.12, saddle=0.0, flare=0.26, steep=1.7, cross=0.9, curl_size=0.75, m=TIMBER, tail=0.35):
    for side in (-1, 1):
        ts = np.linspace(1.0, 0.0, 9)
        path = [np.array([side * half * t, rise * slope_of(t, flare, steep) + saddle * (1 - 0.5 * t) + 0.06, z]) for t in ts]
        first = unit(path[0] - path[1])
        path.insert(0, path[0] + first * tail + (0, 0.1, 0))
        last = unit(path[-1] - path[-2])
        shift = np.array([0, 0, side * thick * 0.52])
        path = [p + shift for p in path]
        path += [path[-1] + last * cross * 0.5, path[-1] + last * cross]
        c.path_beam(path, thick, board, m, 0.025, width_at=lambda t: (1.0, 0.8 + 0.35 * math.sin(math.pi * min(1, t * 1.05))))
        if curl_size:
            away = np.array([last[1], -last[0], 0]) * (1 if side < 0 else -1)
            horn(c, path[-1] - last * 0.05, last, up=away, size=curl_size, w=thick * 1.1, h=board * 0.8, m=m, turn=330, n=12, taper=0.35)


def rafters(c, at, radius, base, top, count=9, r=0.06, m=PLAIN, flare=0.26, steep=1.9, crown=0.14, half=0.0):
    x0, y0, z0 = at
    for i in range(count):
        a = TAU * (i + 0.5) / count
        cs, sn = math.cos(a), math.sin(a)
        path = []
        for t in (0.08, 0.35, 0.65, 0.97):
            q = radius * (crown + (1 - crown) * t)
            path.append((x0 + cs * q + half * max(-1, min(1, cs * 2.2)), y0 + base + (top - base) * slope_of(t, flare, steep) - 0.24, z0 + sn * q))
        c.tube(path, r, m, 5)


def planks_up(c, basis, origin, width, height, m=PALE, thick=0.06, board=0.24, seed=0, top=None, cut=None, gap=0.012, back=False):
    r = random.Random(seed)
    x = -width / 2
    while x < width / 2 - 0.02:
        w = min(board * r.uniform(0.75, 1.3), width / 2 - x)
        if width / 2 - x - w < board * 0.35:
            w = width / 2 - x
        a, b = x + gap / 2, x + w - gap / 2
        ya = top(a) if top else height * r.uniform(0.985, 1.015)
        yb = top(b) if top else ya + r.uniform(-0.02, 0.02)
        if not cut or cut((a + b) / 2):
            c.slab([(a, 0), (b, 0), (b, yb), (a, ya)], thick * r.uniform(0.85, 1.15), m, 0.012, basis, np.asarray(origin, float) + np.asarray(basis)[:, 2] * r.uniform(-0.008, 0.008), grain='y', back=back, dark=r.uniform(0, 0.2))
        x += w


def ladder(c, a, b, width=0.6, rungs=8, m=TIMBER, r=0.055, rung=PLAIN):
    a, b = np.asarray(a, float), np.asarray(b, float)
    side, _, f = frame_of(b - a)
    for s in (-1, 1):
        c.log(a + side * s * width / 2, b + side * s * width / 2 + f * 0.5, r, r * 0.85, m, 7)
    for i in range(rungs):
        p = a + (b - a) * (i + 0.6) / rungs
        c.log(p - side * (width / 2 + 0.1), p + side * (width / 2 + 0.1), 0.036, 0.034, rung, 6)
