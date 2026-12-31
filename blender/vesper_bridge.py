import json

from vesper_hall import *


def deck_line():
    road = json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))['roads']['castle']['points']
    p = np.array(road, float)
    return p[(p[:, 2] > 26.0) & (p[:, 2] < 90.0)]


def owl(c, kind=0, m=BLOCK):
    with c.at(roll=0.05 * (kind % 3 - 1)):
        c.lathe([(0.34, 0.0), (0.5, 0.1), (0.62, 0.42), (0.6, 0.78), (0.46, 1.06), (0.42, 1.12), (0.5, 1.3), (0.46, 1.56), (0.28, 1.72), (0.001, 1.78)], m, 11)
        head = 1.38
        for s in (-1, 1):
            if kind == 1:
                c.rail([(s * 0.1, head, 0.43), (s * 0.2, head - 0.07, 0.45), (s * 0.31, head, 0.39)], 0.05, 0.05, TIMBER, (0, 0, 1), 0.015)
            else:
                c.disc(0.2, (s * 0.2, head, 0.46), TRIM, 9, (s * 0.22, 0, 1))
                c.disc(0.125, (s * 0.205, head, 0.48), 'bulb_warm', 8, (s * 0.22, 0, 1))
            c.tube([(s * 0.26, 1.62, 0.08), (s * 0.38, 1.9, 0.04), (s * 0.44, 2.06, 0.0)], [0.15, 0.09, 0.015], m, 5)
            wing = [(s * 0.56, 1.02, 0.12), (s * 0.7, 0.66, 0.1), (s * 0.6, 0.24, 0.02)]
            c.tube(wing, [0.14, 0.24, 0.08], RUBBLE, 6)
            c.tube([(s * 0.18, 0.06, 0.34), (s * 0.2, 0.05, 0.62)], [0.12, 0.09], BRASS, 5)
        c.tube([(0, head - 0.06, 0.46), (0, head - 0.2, 0.62), (0, head - 0.32, 0.56)], [0.1, 0.07, 0.01], BRASS, 5)
        if kind == 2:
            h = Hat((0, 1.68, 0), 0.4, 1.35, 1.2, LOP, 0.9, 0.5, 0.16, 0.2, n=9, rows=8, m=TEAL, hem=0.06, seed=3, tip=0.03)
            h.build(c)
    return c


def bridge(k):
    c = Clay(51)
    line = deck_line()
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line[:, [0, 2]], axis=0), axis=1))]
    total = s[-1]
    at = lambda v: np.stack([np.interp(v, s, line[:, q]) for q in range(3)], -1)
    fine = np.linspace(0, total, 41)
    deck = at(fine)
    n = outward(deck[:, [0, 2]], (deck[:, 0].mean() - 40, deck[:, 2].mean()))
    off = lambda q, o, lift=0.0: np.stack([deck[:, 0] + n[:, 0] * o, deck[:, 1] + lift, deck[:, 2] + n[:, 1] * o], 1)
    c.sheet(np.stack([off(0, o, 0.02) for o in (-3.55, -1.8, 0, 1.8, 3.55)]), PAVE, (0, 1, 0))
    k.clay(c, 'ponte:piso')
    c = Clay(52)
    for o in (-3.85, 3.85):
        c.rail(off(0, o, 0.46), 0.56, 1.0, BLOCK, (0, 1, 0), 0.08)
        c.rail(off(0, o, 1.03), 0.78, 0.24, TRIM, (0, 1, 0), 0.08)
        c.rail(off(0, o * 1.045, -0.42), 0.5, 0.42, TRIM, (0, 1, 0), 0.1)
    spans, edge = 6, 1.15
    size = total / spans
    for q in range(spans):
        a, b = q * size + edge * (q > 0), (q + 1) * size - edge * (q < spans - 1)
        half = (b - a) / 2
        r = half * 1.55
        u = np.linspace(-half, 0, 8)
        lift = np.sqrt(np.maximum(0, r * r - (r - (u + half)) ** 2))
        u = np.r_[u, -u[-2::-1]]
        lift = np.r_[lift, lift[-2::-1]] * 1.12
        v = (a + b) / 2 + u
        d = at(v)
        m = np.stack([np.interp(v, fine, n[:, j]) for j in range(2)], 1)
        apex = d[len(d) // 2, 1] - 1.15
        level = apex - lift.max() + lift
        side = lambda o, h: np.stack([d[:, 0] + m[:, 0] * o, h, d[:, 2] + m[:, 1] * o], 1)
        for o in (-3.9, 3.9):
            c.sheet(np.stack([side(o, level), side(o, lerp(level, d[:, 1] - 0.35, 0.5)), side(o, d[:, 1] - 0.35)]), CREAMY, (m[0, 0] * o, 0, m[0, 1] * o))
            rim = side(o * 1.02, level)
            c.rail(rim, 0.62, 0.42, TRIM, (m[0, 0], 0, m[0, 1]), 0.1, caps=(False, False))
        skin(c, np.stack([side(o, level) for o in (-3.9, 0, 3.9)]), RUBBLE, (0, -1, 0))
        if q:
            mid = at(q * size)
            way = math.atan2(*(at(q * size + 0.5) - at(q * size - 0.5))[[0, 2]])
            foot = level[0]
            left = at((q - 0.5) * size)[1] - 1.15 - lift.max()
            high = max(foot, left) + 0.5
            v = np.linspace(q * size - edge - 0.03, q * size + edge + 0.03, 4)
            d = at(v)
            m = np.stack([np.interp(v, fine, n[:, j]) for j in range(2)], 1)
            for o in (-3.9, 3.9):
                skin(c, np.stack([np.stack([d[:, 0] + m[:, 0] * o, h, d[:, 2] + m[:, 1] * o], 1) for h in (np.full(4, high - 0.7), d[:, 1] - 0.35)]), CREAMY, (m[0, 0] * o, 0, m[0, 1] * o))
            with c.at(mid[0], 0, mid[2], way):
                rows = []
                for h, g in ((10.6, 1.5), (15.4, 1.28), (16.2, 1.08), (high - 1.2, 1.0), (high, 1.0)):
                    w, l = 1.18 * g, 3.95 * (1 + (g - 1) * 0.35)
                    rows.append([(-w, h, -l), (-w, h, l), (0, h, l + 1.0 * g), (w, h, l), (w, h, -l), (0, h, -l - 1.0 * g)])
                c.loft(rows[:3], FOOT, caps=(False, False))
                c.loft(rows[2:], RUBBLE, caps=(False, True))
                for o in (-1, 1):
                    solid_star(c, (0, mid[1] - 2.6, o * 3.98), 0.85, STAR, 0.22, 0 if o > 0 else math.pi)
    k.clay(c, 'ponte:arcos')
    for q in range(4):
        k.proto(f'coruja{q}', owl(Clay(60 + q), q))
    c = Clay(65)
    chunk(c, (1.0, 1.5, 1.0), (0, -0.4, 0), BLOCK, e=0.14)
    chunk(c, (1.25, 0.3, 1.25), (0, 1.1, 0), TRIM, e=0.1)
    k.proto('pedestal', c)
    c = Clay(66)
    c.tube([(0, 0, 0), (0, 1.5, 0.02), (0, 2.3, 0.18), (0, 2.5, 0.52), (0, 2.34, 0.78)], [0.09, 0.07, 0.06, 0.06, 0.05], TIMBER, 6)
    lantern(c, (0, 1.42, 0.8), 0.62)
    k.proto('candeia', c)
    count = int(total // 8)
    for q in range(count + 1):
        v = 3.0 + q * (total - 6.0) / count
        d = at(v)
        i = int(np.searchsorted(fine, v))
        m = n[min(i, 40)]
        for o in (-1, 1):
            x, z = d[0] + m[0] * 3.86 * o, d[2] + m[1] * 3.86 * o
            back = math.atan2(-m[0] * o, -m[1] * o)
            k.place('pedestal', (x, d[1], z), back)
            if (q + (o > 0)) % 2:
                kind = (q * 2 + (o > 0)) % 4
                k.place(f'coruja{kind}', (x, d[1] + 1.4, z), back + (math.pi if kind == 3 else 0.0) + (q % 3 - 1) * 0.25, 1.0)
            else:
                k.place('candeia', (x, d[1] + 1.38, z), back)
                k.lamp((x - m[0] * o * 0.8, d[1] + 3.2, z - m[1] * o * 0.8), LAMPLIGHT, 130, 0.25)
    road = thin(deck, 0.12, 8.5)
    m = outward(road[:, [0, 2]], (deck[:, 0].mean() - 40, deck[:, 2].mean()))
    for a, b, na, nb in zip(road, road[1:], m, m[1:]):
        plank_box(k, a, b, 4.1, 0.7)
        for o in (-3.86, 3.86):
            plank_box(k, (a[0] + na[0] * o, a[1] + 1.15, a[2] + na[1] * o), (b[0] + nb[0] * o, b[1] + 1.15, b[2] + nb[1] * o), 0.3, 1.5, spare=0.1)
