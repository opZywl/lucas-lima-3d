from vesper_plan import *
from vesper_shape import *


def lit(rng, dark=0.13):
    k = rng.random()
    return DARK if k < dark else VIOLET if k < dark + 0.05 else MINTY if k < dark + 0.075 else PINK if k < dark + 0.115 else AMBER


def climb(c, t, y0, y1, a, gap=3.6, twist=0.85, kinds=('arch', 'arch', 'round', 'slit'), scale=1.0, dark=0.12, skip=None, frame=TRIM):
    y, q = y0, 0
    while y < y1:
        kind = kinds[q % len(kinds)]
        at = a + t.rng.uniform(-0.12, 0.12)
        if not (skip and skip(y, at)):
            t.window(c, kind, y, at, scale * t.rng.uniform(0.9, 1.1), lit(t.rng, dark), frame)
        a += twist
        y += gap * t.rng.uniform(0.9, 1.1)
        q += 1


def solid(k, t, *bands, grow=0.0):
    for y0, y1 in bands:
        x, z = t.middle((y0 + y1) / 2)
        r = max(float(t.radius(y0 + 1.0)), float(t.radius(min(y1, y0 + 4))))
        k.collider('cylinder', (float(x), (y0 + y1) / 2, float(z)), radius=round(r + grow, 2), height=y1 - y0)


def pennon(k, t, y, a, wide=1.5, tall=7.0, color='#1f7d8c', out=0.4):
    lift = max(0.0, float(t.radius(y - tall)) - float(t.radius(y))) + out
    k.point('flag', t.spot(y, a, lift), a, width=wide, height=tall, color=color, style='banner', emblem='dot')


def ringed(c, t, y, count, kind='arch', scale=1.0, start=0.0, dark=0.1, frame=TRIM):
    for q in range(count):
        t.window(c, kind, y, start + q * TAU / count, scale, lit(t.rng, dark), frame)


def tourelle(c, t, y, a, r=1.7, tall=7.0, rise=7.0, way=None, m=SEA, seed=1, bends=((0, 0), (0.4, 5), (0.7, 60), (1, 120)), stars=7):
    x, _, z = t.spot(y, a, r * 0.45)
    rows = [(y - r * 2.1, 0.2, TRIM), (y - r * 1.5, r * 0.45, TRIM), (y - r * 0.7, r * 0.86, TRIM), (y, r * 1.06, CREAMY), (y + tall * 0.6, r, CREAMY), (y + tall, r * 1.12, None)]
    s = Tower(x, z, rows, n=12, step=3.0, seed=seed)
    s.body(c).course(c, y - 0.1, 0.36, 0.2).course(c, y + tall - 0.3, 0.36, 0.22)
    for k, (dy, kind) in enumerate(((0.14, 'arch'), (0.56, 'arch'))):
        for da in (-0.75, 0.75) if k else (0.0,):
            s.window(c, kind, y + tall * dy, a + da, 0.62, lit(s.rng, 0.06))
    h = Hat((x, y + tall, z), r * 1.12, rise, a if way is None else way, bends, 0.92, 0.42, 0.7, 0.2, n=12, rows=9, m=m, hem=0.17, seed=seed, tip=0.09)
    h.build(c)
    h.sky(c, stars, (0.4, 0.62), (0.16, 0.6), False)
    return s, h


def vespera(k):
    c = Clay(11)
    x, z = VESPERA
    rows = [(30.4, 7.9, FOOT), (32.0, 6.9, FOOT), (34.4, 6.3, RUBBLE), (41.0, 5.9, BLOCK), (54.0, 5.2, CREAMY), (67.0, 4.75, CREAMY), (70.6, 5.1, TRIM), (72.6, 6.3, CREAMY), (76.0, 6.5, CREAMY), (79.4, 6.35, None)]
    t = Tower(x, z, rows, (1.5, -1.3), 22, 2.3, 3, 1)
    t.body(c)
    for y, tall, out in ((34.2, 0.6, 0.34), (41.0, 0.5, 0.26), (54.0, 0.62, 0.34), (72.5, 0.5, 0.26), (78.8, 0.6, 0.3)):
        t.course(c, y, tall, out)
    t.brackets(c, 72.5, 14, 2.0, 1.25, 0.62)
    t.stones(c, 26, 35.4, 52.5, BLOCK).stones(c, 16, 55.5, 70.0, TRIM, (1.0, 0.62), 0.15)
    a = towards(x, z)
    ringed(c, t, 74.1, 9, 'arch', 1.15, a, 0.0)
    climb(c, t, 37.0, 69.0, a - 1.4, 2.65, 0.92, ('arch', 'round', 'tall', 'arch', 'slit'), 1.05)
    climb(c, t, 44.0, 66.0, a + 0.35, 6.4, 0.32, ('wide', 'arch'), 1.0, 0.0)
    balcony(c, t, 60.6, a + 0.25, 0.62, 1.8)
    balcony(c, t, 49.4, a - 0.75, 0.5, 1.5)
    cx, cz = t.middle(79.4)
    h = Hat((cx, 79.4, cz), 6.9, 47.0, RIGHT, ((0, 0), (0.22, -9), (0.4, 5), (0.52, 70), (0.67, 104), (0.81, 156), (1, 186)), 0.84, 0.5, 1.6, 0.2, ((0.27, 0.026, 0.1), (0.42, 0.028, 0.14), (0.53, 0.024, 0.13), (0.66, 0.024, 0.1)), 26, 30, TEAL, 0.42, 4, 0.24)
    h.build(c)
    h.band(c, 0.1, 0.045)
    h.sky(c, 32, (1.05, 1.9), (0.15, 0.62))
    s1 = tourelle(c, t, 63.4, a - 1.15, 1.75, 7.6, 9.5, a - 1.9, SEA, 5, ((0, 0), (0.35, 6), (0.62, 70), (1, 150)))
    s2 = tourelle(c, t, 47.5, a + 1.3, 1.9, 8.6, 9.0, a + 1.9, NIGHT, 6, ((0, 0), (0.4, -14), (0.7, 48), (1, 96)))
    d = math.atan2(ORRERY[0] - x, ORRERY[1] - z)
    doorway(c, tuple(t.spot(31.02, d, 0.05)), d, 1.75, 3.1, TEAL)
    k.point('letterbox', tuple(t.spot(31.02, d, 2.1)), d)
    k.lamp(tuple(t.spot(34.6, d - 0.2, 1.3)), LAMPLIGHT, 130, 0.25)
    k.clay(c, 'torre:vespera')
    solid(k, t, (29.0, 47.0))
    pennon(k, t, 58.6, a - 0.5, 1.9, 9.0)
    pennon(k, t, 58.6, a + 0.95, 1.9, 9.0, '#f6e7c8')
    return t, h, (s1, s2)


def dome(k):
    c = Clay(12)
    x, z = DOME
    rows = [(30.4, 8.2, FOOT), (32.6, 7.2, RUBBLE), (47.0, 6.6, BLOCK), (58.0, 6.25, CREAMY), (67.0, 6.15, TRIM), (69.4, 7.35, CREAMY), (74.4, 7.4, None)]
    t = Tower(x, z, rows, (-0.6, 0.5), 24, 2.4, 8, 1)
    t.body(c)
    for y, tall, out in ((47.0, 0.6, 0.34), (58.0, 0.5, 0.26), (69.2, 0.5, 0.26), (73.9, 0.8, 0.5)):
        t.course(c, y, tall, out)
    t.brackets(c, 69.2, 16, 2.1, 1.3, 0.66)
    t.stones(c, 20, 48.5, 57.0, TRIM).stones(c, 12, 59.5, 66.5, TRIM, (1.0, 0.62), 0.15)
    a = towards(x, z)
    ringed(c, t, 70.4, 11, 'arch', 1.15, a + 0.2, 0.05)
    climb(c, t, 49.0, 66.0, a - 1.2, 2.5, 0.8, ('arch', 'tall', 'round', 'arch'), 1.1)
    climb(c, t, 51.0, 64.0, a + 0.5, 5.4, -0.55, ('wide', 'arch'), 1.0, 0.0)
    balcony(c, t, 62.0, a - 0.35, 0.6, 1.8)
    cx, cz = t.middle(74.6)
    r = 6.9
    slit = a + 0.62
    n = 26
    lat = np.linspace(0.0, math.pi / 2 - 0.05, 9)
    phi = np.linspace(slit + 0.17, slit + TAU - 0.17, n)
    grid = np.stack([np.stack([cx + np.sin(phi) * r * math.cos(v) ** 0.86, np.full(n, 74.7 + math.sin(v) * r * 1.16), cz + np.cos(phi) * r * math.cos(v) ** 0.86], 1) for v in lat])
    c.sheet(grid, SEA, heading(slit + 0.17))
    for q in range(1, n - 1, 3):
        rib = grid[:, q] + (grid[:, q] - (cx, 74.7, cz)) * 0.012
        c.rail(rib, 0.34, 0.26, BRASS, unit(rib[2] - (cx, 74.7, cz)), 0.08, caps=(False, False))
    for side in (0, -1):
        edge = grid[:, side]
        c.rail(edge, 0.5, 0.5, BRASS, unit(edge[2] - (cx, 74.7, cz)), 0.12, caps=(False, False))
    inner = np.stack([np.stack([cx + np.sin(q) * r * 0.8 * np.cos(lat), 74.7 + np.sin(lat) * r, cz + np.cos(q) * r * 0.8 * np.cos(lat)], 1) for q in np.linspace(slit - 0.62, slit + 0.62, 6)])
    skin(c, inner, AMBER, heading(slit))
    c.loft([t.ring(74.55, o) for o in (0.42, 0.5, -0.4)], BRASS, caps=(False, False))
    top = (cx, 74.7 + r * 1.16 - 0.3, cz)
    with c.at(*top):
        c.lathe([(1.5, 0.0), (1.62, 0.4), (1.1, 0.62), (1.05, 2.0), (1.5, 2.2), (1.5, 2.45)], TRIM, 12)
    h = Hat((top[0], top[1] + 2.4, top[2]), 1.4, 6.2, RIGHT + 0.5, ((0, 0), (0.4, -8), (0.7, 50), (1, 115)), 0.9, 0.42, 0.6, 0.2, n=12, rows=9, m=TEAL, hem=0.16, seed=9, tip=0.09)
    h.build(c)
    h.sky(c, 6, (0.35, 0.55), (0.16, 0.6), False)
    s1 = tourelle(c, t, 56.0, a + 1.45, 1.9, 8.4, 9.0, a + 2.2, TEAL, 15)
    k.clay(c, 'torre:observatorio')
    solid(k, t, (29.0, 47.0), (47.0, 53.0))
    return t, (cx, 74.7, cz, slit), s1


def owls(k):
    c = Clay(13)
    x, z = OWLS
    rows = [(13.0, 7.6, CLIFF), (20.0, 6.6, CLIFF), (26.0, 5.8, FOOT), (33.0, 5.1, RUBBLE), (40.0, 4.8, BLOCK), (46.0, 4.9, CREAMY), (52.4, 5.3, None)]
    t = Tower(x, z, rows, (-0.5, -0.2), 20, 2.4, 21, 1)
    t.body(c)
    for y, tall, out in ((32.8, 0.6, 0.36), (40.0, 0.5, 0.26), (51.6, 0.6, 0.34)):
        t.course(c, y, tall, out)
    t.stones(c, 18, 21.0, 32.0, RUBBLE, (1.4, 0.8), 0.24).stones(c, 12, 34.0, 39.5, BLOCK)
    a = towards(x, z)
    for row in range(4):
        y = 41.2 + row * 2.55
        for q in range(11):
            at = a + (q + (row % 2) * 0.5) * TAU / 11
            t.window(c, 'slit' if (row + q) % 5 else 'round', y, at, 1.0 if (row + q) % 5 else 0.8, lit(t.rng, 0.22))
    climb(c, t, 27.0, 38.0, a - 0.6, 3.4, 0.7, ('arch', 'round'), 0.95)
    cx, cz = t.middle(52.4)
    h = Hat((cx, 52.4, cz), 5.4, 15.5, a + 2.3, ((0, 0), (0.45, -10), (0.72, 40), (1, 100)), 0.62, 0.44, 1.2, 0.3, ((0.3, 0.05, 0.08), (0.62, 0.05, 0.1)), 20, 15, TEAL, 0.3, 14, 0.16)
    h.build(c)
    h.band(c, 0.2, 0.06)
    h.sky(c, 15, (0.8, 1.3), (0.3, 0.8))
    k.clay(c, 'torre:corujal')
    solid(k, t, (11.5, 25.0), (25.0, 45.0))
    return t, h


def plain(k, name, at, rows, seed, hat, lean=(0, 0), n=18, windows=(), side=None, stars=14, size=(0.7, 1.25), band=0.12, bays=()):
    c = Clay(seed)
    x, z = at
    t = Tower(x, z, rows, lean, n, 2.4, seed, 1)
    t.body(c)
    a = towards(x, z)
    top, r = rows[-1][0], rows[-1][1]
    marks = [y for (y, _, m), (_, _, o) in zip(rows[1:-1], rows) if m != o]
    for y in marks:
        t.course(c, y - 0.1, 0.52, 0.28)
    t.course(c, top - 0.55, 0.55, 0.3)
    t.stones(c, 18, max(rows[0][0] + 2, 20), (rows[0][0] + top) / 2 + 2, BLOCK)
    for y0, y1, da, gap, twist, kinds, scale in windows:
        climb(c, t, y0, y1, a + da, gap, twist, kinds, scale)
    cx, cz = t.middle(top)
    way, length, bends, power, m, folds = hat
    h = Hat((cx, top, cz), r + 0.05, length, way, bends, power, 0.4, 1.1, 0.24, folds, n, 17, m, 0.28, seed, 0.14)
    h.build(c)
    if band:
        h.band(c, band, 0.05)
    h.sky(c, stars, size, (0.18, 0.7))
    extra = tourelle(c, t, *side) if side else None
    for y, da, cap in bays:
        oriel(c, t, y, da, cap=cap)
    k.clay(c, f'torre:{name}')
    solid(k, t, (11.5, 24.0), (24.0, 45.0))
    return t, h, extra


LOP = ((0, 0), (0.36, -6), (0.56, 40), (0.76, 118), (1, 165))
HOOK = ((0, 0), (0.3, 10), (0.55, -22), (0.8, 20), (1, 88))
SHY = ((0, 0), (0.5, 8), (0.8, 46), (1, 80))
CURL = ((0, 0), (0.4, 4), (0.62, 70), (0.82, 190), (1, 300))


def others(k):
    made = {}
    mix = ('arch', 'round', 'arch', 'slit')
    made['spire'] = plain(k, 'agulha', SPIRE, [(14.0, 6.4, CLIFF), (24.0, 4.9, FOOT), (31.0, 4.2, RUBBLE), (38.0, 3.7, BLOCK), (48.0, 3.35, CREAMY), (56.5, 3.2, TRIM), (58.0, 4.0, CREAMY), (62.0, 4.05, None)], 31, (2.4, 19.0, CURL, 0.9, NIGHT, ((0.42, 0.03, 0.1),)), (0.7, -0.9), 18, ((33.0, 56.0, -0.9, 3.0, 0.8, mix, 0.95), (58.7, 59.0, 0.0, 9, 0, ('arch',), 0.9), (58.7, 59.0, 0.9, 9, 0, ('arch',), 0.9), (58.7, 59.0, -0.9, 9, 0, ('arch',), 0.9)), (46.0, towards(*SPIRE) + 0.95, 1.5, 6.2, 7.0, None, TEAL, 33), 13)
    made['plum'] = plain(k, 'ameixa', ROSY, [(12.5, 7.4, CLIFF), (22.0, 6.0, FOOT), (31.0, 5.2, RUBBLE), (38.0, 4.8, BLUSH), (47.0, 4.9, BLUSH), (51.0, 5.3, None)], 41, (towards(*ROSY) + 1.9, 19.0, LOP, 0.8, SEA, ((0.36, 0.04, 0.1), (0.5, 0.04, 0.12))), (1.0, -0.4), 20, ((33.0, 48.0, -0.8, 2.7, 0.75, mix, 1.05), (40.0, 47.0, 0.6, 4.2, -0.5, ('wide',), 0.9), (25.0, 36.0, 2.6, 3.4, 0.7, mix, 1.0)), (41.0, towards(*ROSY) - 1.25, 1.7, 6.6, 7.6, None, TEAL, 43), 15, (0.8, 1.4), bays=((40.6, 2.0, NIGHT),))
    made['corner'] = plain(k, 'quina', CORNER, [(14.0, 5.6, CLIFF), (23.0, 4.5, FOOT), (31.0, 3.7, RUBBLE), (36.6, 3.4, TRIM), (38.0, 4.2, CREAMY), (41.4, 4.3, None)], 51, (towards(*CORNER) - 1.7, 11.0, SHY, 0.6, TEAL, ((0.4, 0.06, 0.1),)), (-0.3, -0.4), 18, ((25.0, 36.0, -0.5, 3.6, 0.6, mix, 0.95), (38.7, 38.8, 0.0, 9, 0, ('arch',), 0.9), (38.7, 38.8, 1.0, 9, 0, ('arch',), 0.9), (38.7, 38.8, -1.0, 9, 0, ('arch',), 0.9)), None, 9, (0.6, 1.05), 0.2)
    made['south'] = plain(k, 'sul', SOUTH, [(12.0, 6.6, CLIFF), (22.0, 5.4, FOOT), (33.0, 4.6, RUBBLE), (44.0, 4.1, CREAMY), (56.0, 4.1, TRIM), (57.4, 4.9, CREAMY), (61.4, 4.9, None)], 61, (3.4, 17.0, HOOK, 0.85, TEAL, ((0.35, 0.04, 0.1),)), (0.6, 0.8), 18, ((24.0, 55.0, 2.2, 3.1, 0.8, mix, 1.0), (45.0, 55.0, -1.0, 4.0, 0.6, mix, 1.0), (58.2, 58.4, 3.0, 9, 0, ('arch',), 1.0), (58.2, 58.4, 2.0, 9, 0, ('arch',), 1.0), (58.2, 58.4, -2.2, 9, 0, ('arch',), 1.0)), (48.0, 2.0, 1.6, 6.4, 7.4, None, NIGHT, 63), 14, bays=((49.0, 0.35, SEA),))
    made['east'] = plain(k, 'leste', EAST, [(12.0, 6.0, CLIFF), (21.0, 4.8, FOOT), (32.0, 4.1, RUBBLE), (39.0, 3.9, BLUSH), (47.0, 4.0, BLUSH), (50.4, 4.5, None)], 71, (1.4, 14.0, LOP, 0.75, NIGHT, ((0.4, 0.05, 0.12),)), (0.7, 0.3), 18, ((24.0, 47.0, 2.0, 3.0, 0.8, mix, 1.0), (40.0, 48.0, 3.6, 3.6, 0.5, mix, 1.0), (22.0, 36.0, 3.4, 3.2, 0.7, mix, 1.0)), None, 12, bays=((39.6, 1.5, TEAL),))
    return made
