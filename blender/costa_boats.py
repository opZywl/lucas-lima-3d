from costa_gear import *
from costa_hull import *


def oar(p, a, c, blade=0.9):
    a, c = np.array(a, float), np.array(c, float)
    d = unit(c - a)
    p.tube(PALE, [a, c - d * blade], 0.038, 5, True)
    p.beam(PALE, c - d * blade, c, 0.05, 0.2, taper=0.9)


def row_boat(b, name, top, seed):
    p = Pile(seed)
    h = Hull(5.4, 1.85, 0.62, 0.26, bow=0.62, stern=0.22, rake=0.5, square=0.62, strakes=5, stations=10, lap=0.03)
    h.skin(p, WARM, top)
    head, _ = h.spine(p, 0.11, 0.16)
    path = curl(p, head, size=0.42, w=0.12, thick=0.2, turns=1.2, steps=12)
    h.ribs(p, 5, 0.06)
    for t in (0.24, 0.5, 0.74):
        h.bench(p, t, 0.33)
    h.deck(p, 0.0, 0.12, 0.86, PALE, 6)
    oar(p, (0.35, 0.42, 1.7), (0.55, 0.62, -2.0))
    oar(p, (-0.3, 0.42, 1.8), (-0.62, 0.6, -1.8))
    p.tube(ROPE, [(0.45 * math.cos(a) * 0.6, 0.42, -1.75 + 0.45 * math.sin(a) * 0.6) for a in np.linspace(0, math.tau, 9)], 0.05, 4)
    b.proto(name, p.objects(name), slice=0)
    return h


def mast(p, z, foot, top, r=0.14):
    p.tube(DARK, [(0, foot, z), (0, (foot + top) / 2, z), (0, top, z)], [r, r * 0.86, r * 0.55], 8, True)


def stays(p, z, top, points, r=0.028):
    for q in points:
        p.rope((0, top, z), q, 0.05, r, 3, 2)


def fishing_boat(b, name, top, trim, stripes, seed, set_sail=True):
    p = Pile(seed)
    h = Hull(10.2, 3.3, 1.15, 0.6, bow=1.35, stern=0.75, rake=1.0, strakes=7, stations=13, lap=0.045, full=2.8)
    h.skin(p, WARM, top, trim)
    head, tail = h.spine(p, 0.2, 0.3)
    path = curl(p, head, size=0.85, w=0.2, thick=0.36, turns=1.3, steps=16)
    cuffs(p, path, ((2, 0.40), (4, 0.36)), 0.24, ROPE)
    p.beam(DARK, tail - (0, 0.3, 0), tail + (0, 0.75, 0.18), 0.2, 0.3, up=(1, 0, 0), taper=0.7)
    h.deck(p, 0.52, 0.05, 0.95, PALE)
    h.ribs(p, 6, 0.09)
    z = 0.35
    mast(p, z, 0.3, 8.2, 0.15)
    yard = 7.4
    p.tube(DARK, [(-2.7, yard, z - 0.16), (0, yard + 0.1, z - 0.18), (2.7, yard, z - 0.16)], [0.06, 0.1, 0.06], 6, True)
    if set_sail:
        sail(p, (0, yard - 0.08, z - 0.28), 5.0, 5.2, stripes, 8, 5, 1.05, 0.10)
        for q in (-1, 1):
            p.rope((q * 2.72, yard - 5.3, z - 0.5), (q * 1.45, 1.35, z + 2.6), 0.05, 0.03, 3, 2)
    else:
        p.tube(stripes[1], [(-2.4, yard - 0.22, z - 0.2), (-1.2, yard - 0.34, z - 0.24), (0, yard - 0.26, z - 0.25), (1.2, yard - 0.36, z - 0.24), (2.4, yard - 0.22, z - 0.2)], [0.13, 0.24, 0.17, 0.24, 0.13], 7, True)
        for x in (-1.7, -0.6, 0.6, 1.7):
            p.tube(ROPE, [(x + 0.27 * 0 , yard - 0.29 + 0.29 * math.cos(a), z - 0.22 + 0.29 * math.sin(a)) for a in np.linspace(0, math.tau, 7)], 0.03, 3)
    stays(p, z, 8.0, [(0, 2.4, -4.9), (0, 1.9, 4.6), (1.5, 1.2, z + 0.9), (-1.5, 1.2, z + 0.9), (1.5, 1.2, z - 0.4), (-1.5, 1.2, z - 0.4)])
    with p.at((0, 0.52, 2.9)):
        p.block(PALE, (1.9, 1.35, 1.7), lids='')
        r = Roof(0.95, 1.7, 1.35, 1.95, over=0.25, horn=0.12, flare=1.2)
        shingles(p, r, rows=3, segs=2, lip=0.08, m=DARK)
        with p.at((0, 0.1, -0.87)):
            p.wall(DARK, [(-0.36, 0), (-0.36, 0.85), (0, 1.02), (0.36, 0.85), (0.36, 0)], 0.0)
    for x, z_ in ((-0.75, -1.7), (0.72, -2.1), (0.8, 1.2)):
        pot(p, (x, 0.56, z_), p.rng.uniform(0, 3))
    with p.at((-0.55, 0.55, 1.1)):
        p.lathe(ROPE, [(0.62, 0.0), (0.56, 0.24), (0.3, 0.4), (0.0, 0.42)], 9, 0.12)
    b.proto(name, p.objects(name), slice=0)
    return h


def pot(p, at, yaw=0.0, w=0.95, r=0.32):
    with p.at(at, yaw):
        p.block(DARK, (w + 0.06, 0.06, r * 2 + 0.06), lids='tb')
        for x in (-w / 2, 0, w / 2):
            arc = [(x, 0.05 + r * 1.25 * math.sin(a), r * math.cos(a)) for a in np.linspace(0, math.pi, 6)]
            p.timber(DARK, arc, 0.05, 0.05, up=(1, 0, 0), caps=False)
        for a in np.linspace(0.25, math.pi - 0.25, 7):
            c = (0.05 + (r + 0.02) * 1.25 * math.sin(a), (r + 0.02) * math.cos(a))
            p.beam(PALE, (-w / 2 - 0.03, c[0], c[1]), (w / 2 + 0.03, c[0], c[1]), 0.045, 0.05, caps=False)


def ship(b):
    p = Pile(331)
    h = Hull(24.5, 6.0, 1.9, 1.15, bow=3.3, stern=2.5, rake=2.3, strakes=9, stations=18, lap=0.07, full=2.7)
    h.skin(p, 'planks_dark', 'planks_red', 'planks_weathered')
    head, tail = h.spine(p, 0.36, 0.55)
    path = curl(p, head, size=1.95, w=0.40, thick=0.85, turns=1.55, steps=26, straight=1.15)
    cuffs(p, path, ((1, 0.95), (3, 0.88), (6, 0.76)), 0.48)
    back = curl(p, tail, size=1.35, w=0.34, thick=0.66, turns=1.25, steps=18, forward=1, straight=1.0)
    cuffs(p, back, ((2, 0.72),), 0.42)
    for k in range(3):
        with p.at((0, 0, 0)):
            for side in (-1, 1):
                t = 0.86 + k * 0.035
                q = np.array(h.point(t, 0.93, side, 0.09))
                c = [(q[0], q[1] + 0.34 * math.sin(a) * (1 - a / 12), q[2] + 0.34 * math.cos(a) * (1 - a / 12)) for a in np.linspace(0, 8.4, 12)]
                p.tube('metal_gold', c, 0.05, 3)
    h.deck(p, 0.85, 0.04, 0.96, PALE, 14)
    h.ribs(p, 11, 0.16)
    for t in np.linspace(0.2, 0.8, 9):
        h.bench(p, t, 1.32, 0.42)
    z = -0.6
    mast(p, z, 0.6, 16.2, 0.30)
    yard = 14.3
    p.tube(DARK, [(-6.4, yard, z - 0.35), (-3, yard + 0.12, z - 0.38), (0, yard + 0.2, z - 0.4), (3, yard + 0.12, z - 0.38), (6.4, yard, z - 0.35)], [0.1, 0.19, 0.22, 0.19, 0.1], 7, True)
    f = sail(p, (0, yard - 0.1, z - 0.62), 12.0, 10.2, ('cloth_black', 'cloth_black', 'cloth_black'), 12, 8, 2.3, 0.07)
    f.size, f.center = (12.0, 10.2), 0.50
    emblem(p, f, (0, yard - 0.1, z - 0.62), 5.4)
    for v in (0.0, 0.985):
        p.tube('cloth_white', [f(u, v) + (0, yard - 0.1, z - 0.66) for u in np.linspace(-1, 1, 9)], 0.12, 4)
    for q in (-1, 1):
        p.rope(f(q, 1) + (0, yard - 0.1, z - 0.62), (q * 2.7, 2.2, 5.6), 0.12, 0.05, 3, 3)
        p.rope((q * 6.3, yard, z - 0.35), (q * 2.2, 2.7, 9.0), 0.2, 0.04, 3, 3)
        for k in range(3):
            p.rope((0, 15.6, z), (q * 2.95, 2.0, z + 0.6 + k * 0.9), 0.06, 0.05, 3, 2)
    p.rope((0, 15.9, z), tuple(head + (0, 0.6, 0.4)), 0.25, 0.055, 3, 4)
    p.rope((0, 15.9, z), tuple(tail + (0, 0.5, -0.3)), 0.25, 0.055, 3, 4)
    for i, t in enumerate(np.linspace(0.24, 0.76, 7)):
        for side in (-1, 1):
            q = np.array(h.point(t, 0.97, side, 0.1))
            oar(p, q + (-side * 1.5, 0.75, 0.2), q + (side * 3.4, -q[1] + 0.15, 0.9), 1.1)
    with p.at((0, 0.85, 7.4)):
        p.block(PALE, (3.0, 0.9, 2.4), lids='t')
        for x in (-1.35, 1.35):
            for q in (-1.05, 1.05):
                p.beam(DARK, (x, 0.8, q), (x, 2.75, q), 0.16, caps=False)
        r = Roof(1.35, 2.2, 2.7, 3.7, over=0.5, horn=0.5, flare=1.35)
        rows = [[r.point(s, u, 1, 0.0) for u in np.linspace(-1, 1, 4)] for s in np.linspace(0, 1, 5)]
        for side in (-1, 1):
            q = [[(x * side, y, z_) for x, y, z_ in row] for row in rows]
            for k in range(4):
                p.sheet(('cloth_red', 'cloth_white')[k % 2], q[k:k + 2], flip=side < 0)
                p.sheet(('cloth_red', 'cloth_white')[k % 2], q[k:k + 2], flip=side > 0)
        for end in (-1, 1):
            gable(p, r, end, w=0.14, h=0.24, reach=0.9)
    for x, z_ in ((-1.1, 3.6), (1.0, 3.9), (-0.9, -5.2)):
        barrel(p, (x, 0.88, z_), 0.4, 0.95, PALE, band=DARK)
    crate(p, (0.9, 0.88, -4.8), 0.9, 0.3)
    b.proto('navio', p.objects('navio'), slice=0)
    return p.triangles


def buoy(b):
    p = Pile(341)
    p.lathe('paint_red', [(0.0, -0.45), (0.38, -0.35), (0.62, 0.05), (0.55, 0.3)], 10)
    p.lathe('paint_white', [(0.55, 0.3), (0.42, 0.62), (0.16, 0.95)], 10)
    p.lathe('paint_red', [(0.16, 0.95), (0.08, 1.15), (0.0, 1.18)], 10)
    p.beam(DARK, (0, 1.1, 0), (0, 2.7, 0), 0.07, caps=False)
    p.sheet('cloth_red', [[(0, 2.65, 0), (0, 2.2, 0)], [(0.75, 2.42, 0.08), (0.72, 2.4, 0.08)]])
    p.sheet('cloth_red', [[(0, 2.65, 0), (0, 2.2, 0)], [(0.75, 2.42, 0.08), (0.72, 2.4, 0.08)]], flip=True)
    b.proto('boia', p.objects('boia', 50), slice=0)
    b.mover('boias', ['boia'], 'bob', lift=0.16, roll=0.16, period=3.4, solid=[{'shape': 'cylinder', 'at': (0, 0.1, 0), 'radius': 0.62, 'height': 1.2, 'surface': 'metal'}])


def loose_gear(b):
    p = Pile(343)
    barrel(p, (0, 0, 0), 0.44, 1.08)
    b.proto('barril_costa', p.objects('barril_costa', 40), slice=0)
    b.body('barril_costa', 26, 'wood', [{'shape': 'cylinder', 'at': (0, 0.54, 0), 'radius': 0.43, 'height': 1.08}])
    q = Pile(344)
    crate(q, (0, 0, 0), 0.95, 0.0)
    b.proto('caixote_costa', q.objects('caixote_costa'), slice=0)
    b.body('caixote_costa', 18, 'wood', [{'shape': 'box', 'at': (0, 0.42, 0), 'half': (0.5, 0.42, 0.5)}])
    r = Pile(345)
    pot(r, (0, 0, 0), 0.0, 1.05, 0.36)
    b.proto('covo', r.objects('covo'), slice=0)
    b.body('covo', 9, 'wood', [{'shape': 'box', 'at': (0, 0.24, 0), 'half': (0.55, 0.25, 0.38)}])


def boats(b):
    row_boat(b, 'bote_vermelho', 'planks_red', 301)
    row_boat(b, 'bote_azul', 'planks_blue', 302)
    fishing_boat(b, 'pesqueiro_vermelho', 'planks_red', 'planks_white', ('cloth_red', 'canvas'), 303)
    fishing_boat(b, 'pesqueiro_azul', 'planks_blue', 'planks_white', ('cloth_blue', 'canvas'), 304, False)
    tris = ship(b)
    log(f'navio com {tris} triangulos')
    buoy(b)
    loose_gear(b)
