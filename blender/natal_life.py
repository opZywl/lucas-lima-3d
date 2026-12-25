from natal_houses import *


def small_protos(v):
    for name, seed, count, drop in (('gelo_a', 3, 10, (0.14, 0.58)), ('gelo_b', 8, 8, (0.2, 0.85))):
        c = Clay(seed)
        icicles(c, 1.7, count, drop)
        v.proto(name, c, shadow=False, reach=62)
    yard_protos(v)


def yard_protos(v):
    c = Clay(12)
    rng = random.Random(4)
    for row in range(5):
        n = 7 if row % 2 == 0 else 6
        for q in range(n):
            r = rng.uniform(0.115, 0.15)
            x = (q - (n - 1) / 2) * 0.29 + rng.uniform(-0.015, 0.015)
            y = 0.14 + row * 0.245
            z = rng.uniform(-0.04, 0.04)
            c.rail([(x, y, -0.24 + z), (x, y, 0.24 + z)], r * 2, r * 2, 'bark', (0, 1, 0), profile=circle(0.5, 6, rng.random()), cap_m='wood_plain')
    for sx in (-1, 1):
        bar(c, (sx * 1.06, 0, 0.0), (sx * 1.02, 1.42, 0.0), 0.1, 0.12, WOOD)
        bar(c, (sx * 1.06, 0, -0.02), (sx * 1.02, 1.42, -0.02), 0.1, 0.02, WOOD, (0, 0, -1))
    pad(c, 0, 1.24, 0, 2.1, 0.62, 0.24, fine=True)
    v.proto('lenha', c, reach=90)
    c = Clay(13)
    c.tube([(0, 0.42, 0.0), (0, 1.5, -0.14)], 0.024, 'wood_plain', 5)
    c.tube([(-0.09, 1.5, -0.14), (0.09, 1.5, -0.14)], 0.022, 'wood_plain', 5)
    g = np.array([[(x, y, 0.05 + 0.06 * abs(x) * 4 - 0.02 * y) for x in (-0.17, 0.0, 0.17)] for y in (0.0, 0.24, 0.46)])
    c.sheet(g, 'metal_brushed', (0, 0, 1))
    c.sheet(g - (0, 0, 0.012), 'metal_brushed', (0, 0, -1))
    v.proto('pa', c, shadow=False, reach=45)
    c = Clay(14)
    barrel(c, (0, 0, 0), 0.42, 1.08, WOOD, True, True)
    v.proto('barril', c, reach=100)
    v.body('barril', 34, 'wood', parts=[{'shape': 'cylinder', 'at': (0, 0.54, 0), 'radius': 0.42, 'height': 1.08}])
    c = Clay(15)
    crate(c, 0.78, (0, 0, 0))
    v.proto('caixote', c, reach=100)
    v.body('caixote', 18, 'wood', parts=[{'shape': 'box', 'at': (0, 0.39, 0), 'half': (0.39, 0.39, 0.39)}])


def post_protos(v):
    c = Clay(21)
    slab(c, (0.86, 0.34, 0.86), (0, -0.06, 0), STONE, skip=())
    slab(c, (0.62, 0.24, 0.62), (0, 0.27, 0), STONE, 0.3, skip=())
    c.beam((0, 0.4, 0), (0, 3.95, 0), 0.34, 0.34, WOOD, c=0.06, step=1.3, taper=0.8, caps=(False, True))
    for y in (0.72, 2.75):
        band(c, 0, y, 0, 0.35, 0.35, 0.13, WOOD, studs=False)
    curl(c, (0.0, 3.55, 0.0), 0.92, 1, WOOD, 0.24, 0.2, np.array([(-0.1, -0.5), (0.0, 0.0), (0.22, 0.32), (0.66, 0.46), (1.12, 0.38), (1.42, 0.12), (1.34, -0.12), (1.16, -0.06)]), tail=0.4)
    bent(c, (0.05, 2.95, 0), (0.78, 3.86, 0), 0.13, 0.13, (0.14, -0.14, 0), WOOD, n=5, plain=True)
    dollop(c, (0, 3.93, 0), 0.24, 0.24)
    loaf(c, [(0.42, 3.98, 0), (0.75, 4.05, 0), (1.12, 4.0, 0)], 0.24, 0.14, slim=True)
    v.proto('poste', c, reach=170, solids=[{'shape': 'cylinder', 'at': (0, 2.0, 0), 'radius': 0.3, 'height': 4.0, 'surface': 'wood'}])


def lamp_post(v, x, z, yaw, power=70.0, scale=1.0, y=None):
    y = v.terrain.height(x, z) if y is None else y
    v.place('poste', (x, y, z), yaw, scale)
    reach = 1.22 * scale
    lx, lz = x + math.cos(yaw) * reach, z - math.sin(yaw) * reach
    v.place('lampiao', (lx, y + 3.62 * scale, lz), yaw, 1.0)
    v.lamp((lx, y + 2.55 * scale, lz), WARM, power, 0.22)
