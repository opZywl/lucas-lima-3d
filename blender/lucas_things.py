from lucas_long import *
from lucas_icon import *


def slim_brace(height, n=4):
    half = np.vstack([[(0.0, 8.0)], arc2(1.0, 5.3, 2.7, 90, 0, n), arc2(6.4, 2.7, 2.7, 180, 270, n)])
    return np.vstack([half, half[::-1][1:] * (1, -1)]) * (height / 16)


def emblem(c, at, height, m=LINE, depth=0.05, thick=0.115, out=1):
    x, y, z = at
    p = slim_brace(height)
    for side in (-1, 1):
        path = np.stack([x + side * (height * 0.13 + p[:, 0]), y + p[:, 1], np.full(len(p), z)], 1)
        trim(c, path, height * thick, depth, m, (0, 0, out))
    r = height * 0.085
    a = np.linspace(0, TAU, 13)[:-1]
    c.face(np.stack([x + np.cos(a) * r, y - height * 0.04 + np.sin(a) * r, np.full(12, z + out * depth / 2)], 1), m, (0, 0, out))


def paper_lantern(c, y, r=0.42, tall=0.55, m='screen', cage=IRON, ribs=0):
    t = np.linspace(-1, 1, 5)
    shape = lambda v: r * np.sqrt(np.clip(1 - (v * 0.86) ** 2, 0, 1))
    c.lathe(np.stack([shape(t), y + t * tall], 1), m, 9)
    for q in range(ribs):
        v = lerp(-0.72, 0.72, q / (ribs - 1))
        c.lathe([(shape(v - 0.028) + 0.012, y + (v - 0.028) * tall), (shape(v + 0.028) + 0.012, y + (v + 0.028) * tall)], cage, 9)
    for q in (-0.98, 0.98):
        c.lathe([(0.01, y + q * tall - q * 0.03), (r * 0.58, y + q * tall - q * 0.05), (r * 0.56, y + q * tall + q * 0.05), (0.01, y + q * tall + q * 0.06)], cage, 7)


def string(hub, name, length, sag, count, r=0.36, warm=()):
    c = Clay(int(length))
    pts = catenary((-length / 2, 0, 0), (length / 2, 0, 0), sag, 15)
    c.tube(pts, 0.035, 'matte_black', 4, caps=(False, False))
    for q in range(count):
        t = (q + 0.5) / count
        x = lerp(-length / 2, length / 2, t)
        y = -4 * sag * t * (1 - t)
        k = c.rng.uniform(0.78, 1.18)
        c.tube([(x, y, 0), (x, y - 0.22, 0)], 0.015, 'matte_black', 3, caps=(False, False))
        with c.at(x, 0, 0):
            paper_lantern(c, y - 0.25 - 0.5 * k, r * k, 0.48 * k, 'window_warm' if q in warm else 'screen')
    hub.proto(name, c, shadow=False, reach=240)


def bulbs(hub, name, length, sag, count, m='bulb_warm'):
    c = Clay(3)
    pts = catenary((-length / 2, 0, 0), (length / 2, 0, 0), sag, 13)
    c.tube(pts, 0.02, 'matte_black', 3, caps=(False, False))
    for q in range(count):
        t = (q + 0.5) / count
        x, y = lerp(-length / 2, length / 2, t), -4 * sag * t * (1 - t)
        with c.at(x, y, 0):
            c.lathe([(0.03, -0.02), (0.035, -0.08)], 'matte_black', 5)
            c.lathe([(0.03, -0.08), (0.075, -0.15), (0.06, -0.21), (0.001, -0.235)], m, 6)
    hub.proto(name, c, shadow=False, reach=110)


def lamp_post(hub, name='poste', high=5.2):
    c = Clay(8)
    c.box((0.95, 0.5, 0.95), (0, -0.05, 0), STONE, c=0.12)
    c.box((0.7, 0.28, 0.7), (0, 0.42, 0), STONE, c=0.08)
    c.beam((0, 0.65, 0), (0, high, 0), 0.34, 0.34, WOOD, c=0.05, taper=0.72, step=2.5)
    for y in (0.9, high * 0.55):
        band(c, 0, y, 0, 0.32, 0.32, 0.12, IRON, False)
    curve = np.array([(0, high - 0.9, 0.05), (0, high - 0.1, 0.12), (0, high + 0.42, 0.55), (0, high + 0.42, 1.05), (0, high + 0.18, 1.32)])
    c.rail(smooth_path(curve, 3), np.linspace(0.22, 0.13, 13), np.linspace(0.24, 0.14, 13), WOOD, (1, 0, 0), 0.03)
    c.tube([(0, high + 0.24, 1.26), (0, high - 0.12, 1.26)], 0.02, IRON, 4, caps=(False, False))
    with c.at(0, 0, 1.26):
        paper_lantern(c, high - 0.75, 0.36, 0.55, ribs=5)
        c.lathe([(0.5, high - 0.17), (0.3, high - 0.02), (0.02, high + 0.06)], IRON, 8)
        c.lathe([(0.48, high - 0.19), (0.02, high - 0.16)], IRON, 8)
    led(c, [(0, 0.72, 0.17), (0, high - 1.1, 0.13)], 0.05, 0.03)
    hub.proto(name, c, solids=[{'shape': 'box', 'at': (0, 1.6, 0), 'half': (0.4, 1.6, 0.4), 'surface': 'wood'}], reach=230)


def bench(hub, name='banco'):
    c = Clay(9)
    for sx in (-0.95, 0.95):
        c.box((0.34, 0.4, 0.66), (sx, 0, 0), STONE, c=0.07)
        c.rail([(sx, 0.4, -0.3), (sx, 0.72, -0.36), (sx, 1.06, -0.44)], [0.16, 0.13, 0.1], [0.16, 0.13, 0.1], WOOD, (0, 0, 1), 0.02)
    for z in (-0.2, 0.03, 0.26):
        c.box((2.5, 0.085, 0.2), (0, 0.4, z), PALE, c=0.02, along='x')
    for y, z in ((0.68, -0.31), (0.92, -0.37)):
        c.box((2.5, 0.17, 0.07), (0, y, z), PALE, c=0.02, along='x', pitch=-0.2)
    hub.proto(name, c, solids=[{'shape': 'box', 'at': (0, 0.4, -0.05), 'half': (1.25, 0.4, 0.36), 'surface': 'wood'}], reach=140)


def planter(hub, name='canteiro', r=1.75):
    c = Clay(10)
    fold = round_fold(lambda v: r - 0.1 * np.asarray(v, float), r)
    masonry(c, 0, TAU * r, 0, 0.62, STONE, (0.95, 0.62), 0.1, fold, back=False)
    n = 14
    for q in range(n):
        t = np.linspace(q, q + 1, 2) * TAU / n + np.array([0.006, -0.006])
        path = np.stack([np.sin(t) * (r - 0.06), np.full(2, 0.68), np.cos(t) * (r - 0.06)], 1)
        m = t.mean()
        c.rail(path, 0.14, 0.5, BLACK, (math.sin(m), 0, math.cos(m)), 0.04)
    a = np.linspace(0, TAU, 25)
    c.sheet(np.stack([np.stack([np.sin(a) * k, np.full(25, 0.6 + (0.12 if k < 0.5 else 0)), np.cos(a) * k], 1) for k in (0.01, r * 0.6, r - 0.2)]), 'dirt', (0, 1, 0))
    ring = np.stack([np.sin(a) * (r + 0.12), np.full(25, 0.58), np.cos(a) * (r + 0.12)], 1)
    led(c, ring, 0.05, 0.04, unit(ring * (1, 0, 1)))
    hub.proto(name, c, solids=[{'shape': 'cylinder', 'at': (0, 0.4, 0), 'radius': r + 0.1, 'height': 0.8, 'surface': 'stone'}], reach=230)


def brazier(hub, name='braseiro'):
    c = Clay(12)
    c.box((0.9, 0.34, 0.9), (0, 0, 0), STONE, c=0.09)
    c.beam((0, 0.3, 0), (0, 1.0, 0), 0.5, 0.5, WOOD, c=0.07)
    band(c, 0, 0.5, 0, 0.5, 0.5, 0.14)
    c.lathe([(0.12, 1.0), (0.42, 1.08), (0.62, 1.36), (0.66, 1.52), (0.58, 1.52), (0.52, 1.36), (0.3, 1.2), (0.01, 1.18)], IRON, 14)
    for q in range(6):
        with c.at(yaw=q * TAU / 6):
            c.rail([(0, 1.3, 0.62), (0, 1.62, 0.76), (0, 1.86, 0.7)], [0.09, 0.08, 0.03], 0.05, IRON, (0, 0, 1), 0.01)
    for q in range(5):
        a = q * 1.3
        c.tube([(math.cos(a) * 0.3, 1.34, math.sin(a) * 0.3), (-math.cos(a) * 0.16, 1.66, -math.sin(a) * 0.16)], 0.075, 'bark', 6)
    c.lathe([(0.48, 1.4), (0.3, 1.46), (0.01, 1.5)], 'bulb_red', 9)
    hub.proto(name, c, solids=[{'shape': 'cylinder', 'at': (0, 0.8, 0), 'radius': 0.55, 'height': 1.6, 'surface': 'metal'}], reach=170)


def table(hub, name='mesa'):
    c = Clay(13)
    c.lathe([(0.01, 0.78), (0.5, 0.78), (0.53, 0.75), (0.5, 0.71), (0.01, 0.71)], WOOD, 16)
    c.lathe([(0.055, 0.71), (0.05, 0.1), (0.3, 0.05), (0.32, 0.0)], IRON, 10)
    c.lathe([(0.5, 0.765), (0.54, 0.765), (0.54, 0.73), (0.5, 0.73)], IRON, 16)
    for q, (x, z) in enumerate(((0.2, 0.08), (-0.18, -0.14))):
        with c.at(x, 0.78, z):
            c.lathe([(0.075, 0.0), (0.08, 0.012), (0.03, 0.012)], 'matte_white', 8)
            c.lathe([(0.03, 0.012), (0.045, 0.07), (0.038, 0.07), (0.028, 0.03), (0.001, 0.03)], 'matte_white', 8)
    hub.proto(name, c, solids=[{'shape': 'cylinder', 'at': (0, 0.4, 0), 'radius': 0.45, 'height': 0.8, 'surface': 'wood'}], reach=110)


def chair(hub, name='cadeira'):
    c = Clay(14)
    for sx in (-0.19, 0.19):
        c.rail([(sx, 0, -0.24), (sx, 0.46, -0.19), (sx * 0.95, 0.96, -0.27)], 0.04, 0.045, WOOD, (0, 0, 1), 0.008)
        c.beam((sx, 0, 0.22), (sx, 0.46, 0.19), 0.045, 0.045, WOOD, c=0.008)
        bar(c, (sx, 0.24, -0.2), (sx, 0.24, 0.2), 0.03, 0.03, WOOD, (1 if sx > 0 else -1, 0, 0))
    c.box((0.46, 0.05, 0.46), (0, 0.44, 0), PALE, c=0.015, along='x')
    for y in (0.64, 0.84):
        bent(c, (-0.19, y, -0.215 - (y - 0.46) * 0.13), (0.19, y, -0.215 - (y - 0.46) * 0.13), 0.13, 0.03, (0, 0, -0.04), WOOD, n=4, cc=0.008)
    hub.proto(name, c, reach=100)
    hub.body(name, 6, 'wood', [{'shape': 'box', 'at': (0, 0.24, 0), 'half': (0.23, 0.24, 0.24)}, {'shape': 'box', 'at': (0, 0.7, -0.23), 'half': (0.21, 0.27, 0.035)}])


def loose_things(hub):
    c = Clay(15)
    crate(c, 0.82, (0, 0, 0))
    hub.proto('caixote', c, reach=130)
    hub.body('caixote', 16, 'wood')
    c = Clay(16)
    barrel(c, (0, 0, 0), 0.4, 1.05)
    hub.proto('barrica', c, reach=130)
    hub.body('barrica', 28, 'wood', [{'shape': 'cylinder', 'at': (0, 0.525, 0), 'radius': 0.4, 'height': 1.05}])
    c = Clay(17)
    c.box((0.42, 0.045, 0.42), (0, 0, 0), 'rubber', c=0.012)
    c.lathe([(0.155, 0.045), (0.12, 0.24)], 'matte_black', 12)
    c.lathe([(0.12, 0.24), (0.085, 0.42)], LINE, 12)
    c.lathe([(0.085, 0.42), (0.035, 0.68), (0.03, 0.7), (0.001, 0.7)], 'matte_black', 12)
    hub.proto('cone', c, reach=110)
    hub.body('cone', 3, 'plastic', [{'shape': 'box', 'at': (0, 0.03, 0), 'half': (0.2, 0.03, 0.2)}, {'shape': 'cylinder', 'at': (0, 0.36, 0), 'radius': 0.1, 'height': 0.66}])
    c = Clay(18)
    r = 0.55
    t = np.linspace(0, math.pi, 9)
    for q in range(8):
        c.lathe(np.stack([np.sin(t) * r + 1e-4, -np.cos(t) * r], 1), 'matte_black' if q % 2 else 'matte_white', 4, start=q * TAU / 8, sweep=TAU / 8)
    hub.proto('bola', c, reach=130)
    hub.body('bola', 2.2, 'ball', [{'shape': 'ball', 'at': (0, 0, 0), 'radius': r}], restitution=0.72)
    c = Clay(19)
    c.box((0.42, 0.055, 0.42), (0, 0.42, 0), PALE, c=0.02, along='x')
    for x in (-0.16, 0.16):
        for z in (-0.16, 0.16):
            c.beam((x * 1.15, 0, z * 1.15), (x * 0.85, 0.43, z * 0.85), 0.05, 0.05, WOOD, c=0.01)
    hub.proto('banquinho', c, reach=100)
    hub.body('banquinho', 4, 'wood')


def bicycle(hub, name='bicicleta'):
    c = Clay(20)
    a = np.linspace(0, TAU, 19)
    for x in (-0.54, 0.54):
        ring = np.stack([x + np.cos(a) * 0.34, 0.36 + np.sin(a) * 0.34, np.zeros(19)], 1)
        c.tube(ring, 0.024, 'rubber', 5, caps=(False, False), out=(0, 0, 1))
        c.tube(ring * (1, 1, 1) * 1.0 + (0, 0, 0), 0.012, 'metal_brushed', 3, caps=(False, False), out=(0, 0, 1))
        for q in range(6):
            t = q * math.pi / 6
            c.tube([(x - math.cos(t) * 0.33, 0.36 - math.sin(t) * 0.33, 0), (x + math.cos(t) * 0.33, 0.36 + math.sin(t) * 0.33, 0)], 0.004, 'metal_brushed', 3, caps=(False, False))
        c.tube([(x, 0.36, -0.06), (x, 0.36, 0.06)], 0.025, IRON, 6)
    frame_ = [((-0.54, 0.36), (-0.06, 0.32)), ((-0.06, 0.32), (0.36, 0.76)), ((-0.18, 0.78), (0.36, 0.8)), ((-0.06, 0.32), (-0.2, 0.86)), ((-0.54, 0.36), (-0.18, 0.76)), ((0.54, 0.36), (0.34, 0.95))]
    for p, q in frame_:
        c.tube([(*p, 0), (*q, 0)], 0.02, 'matte_white', 6)
    c.tube([(0.3, 1.0, -0.28), (0.36, 0.98, -0.1), (0.36, 0.98, 0.1), (0.3, 1.0, 0.28)], 0.015, IRON, 5)
    c.box((0.3, 0.06, 0.15), (-0.22, 0.87, 0), 'matte_black', c=0.02, along='x')
    c.lathe([(0.001, 0), (0.09, 0), (0.09, 0.012), (0.001, 0.012)], IRON, 10)
    c.tube([(-0.06, 0.32, -0.09), (-0.06, 0.32, 0.09)], 0.05, IRON, 8)
    with c.at(0.5, 0.86, 0):
        c.slab((0.3, 0.2, 0.36), (0, 0, 0), 'planks_weathered', skip=('top',))
        c.slab((0.26, 0.02, 0.32), (0, 0.12, 0), 'matte_black')
    c.tube([(-0.1, 0.3, 0.02), (-0.16, 0.02, 0.26)], 0.012, IRON, 4)
    hub.proto(name, c, reach=90)


def drifting(hub, name='lanterna_voo'):
    c = Clay(22)
    t = np.linspace(0, 1, 7)
    c.lathe(np.stack([0.62 + 0.2 * np.sin(t * 2.6), t * 1.7], 1), 'window_warm', 10)
    c.lathe([(0.72, 1.7), (0.5, 1.92), (0.01, 2.0)], 'window_warm', 10)
    c.lathe([(0.64, -0.03), (0.66, 0.0), (0.6, 0.03), (0.6, 0.0)], IRON, 10)
    c.disc(0.16, (0, 0.05, 0), 'bulb_warm', 6, (0, -1, 0))
    hub.proto(name, c, shadow=False)


def things(hub):
    bulbs(hub, 'cordao', 9, 0.9, 11)
    lamp_post(hub)
    bench(hub)
    planter(hub)
    brazier(hub)
    table(hub)
    chair(hub)
    loose_things(hub)
    bicycle(hub)
    drifting(hub)
