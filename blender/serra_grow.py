from serra_trail import *
from serra_village import strip, flags, village_protos

CAPS = {
    'red': ('paint_red', 'cloth_white', 'canvas'),
    'brown': ('planks_brown', None, 'thatch'),
    'pale': ('canvas', 'planks_brown', 'cloth_white'),
}


def mushroom(c, at, h=1.6, r=0.9, kind='red', lean=(0.12, 0.05), seed=0, sides=13, spots=6):
    rnd = random.Random(seed)
    skin, dots, gill = CAPS[kind]
    x, y, z = at
    rings = []
    for q, k in ((-0.1, 0.46), (0.12, 0.38), (0.45, 0.27), (0.93, 0.26)):
        ox, oz = lean[0] * h * q * q, lean[1] * h * q * q
        rings.append([(x + ox + math.cos(-TAU * j / 9) * r * k, y + q * h, z + oz + math.sin(-TAU * j / 9) * r * k) for j in range(9)])
    c.rings(rings, 'canvas', caps=(False, False), faces_per_side=[list(range(9))])
    top = np.array([x + lean[0] * h * 0.86, y + h * 0.93, z + lean[1] * h * 0.86])
    basis = frame_of(unit((lean[0] * 1.3, 1, lean[1] * 1.3)), (0, 0, 1))
    s, u, f = basis
    spin = lambda a, q, t: top + s * math.cos(a) * q + u * math.sin(a) * q + f * t

    def ring(q, t, wave=0.0):
        return [spin(-TAU * j / sides, q * (1 + wave * math.sin(3 * TAU * j / sides + seed)), t) for j in range(sides)]
    dome = lambda k: (r * math.cos(k) ** 0.8, r * 0.72 * math.sin(k))
    shell = [ring(r * 0.9, -0.22 * r, 0.03), ring(r * 1.04, -0.1 * r, 0.03)]
    for k in (0.24, 0.62, 1.05):
        q, t = dome(k)
        shell.append(ring(q, t + 0.02 * r, 0.02))
    shell.append(ring(r * 0.03, r * 0.75))
    sample_ = np.array([np.array(v) for v in shell[0]])
    c.rings(shell, skin, caps=(False, True), cap_m=skin, faces_per_side=[list(range(sides))])
    c.rings([ring(r * 0.2, 0.02 * r), ring(r * 0.92, -0.2 * r)], gill, caps=(False, False), faces_per_side=[list(range(sides))], dark=0.25)
    if dots:
        for i in range(spots):
            a, k = i * 2.4 + rnd.uniform(-0.2, 0.2), rnd.uniform(0.18, 1.2)
            q, t = dome(k)
            p = spin(a, q, t + 0.02 * r)
            n = unit(s * math.cos(a) * math.cos(k) + u * math.sin(a) * math.cos(k) + f * math.sin(k))
            e, g, _ = frame_of(n, (0, 1, 0.01))
            size = r * rnd.uniform(0.15, 0.24)
            loop = [p + (e * math.cos(-TAU * j / 7) + g * math.sin(-TAU * j / 7)) * size * rnd.uniform(0.85, 1.1) - n * 0.01 for j in range(7)]
            high = [v + (p - v) * 0.35 + n * size * 0.3 for v in loop]
            c.rings([loop, high], dots, caps=(False, True), cap_m=dots, faces_per_side=[list(range(7))])


def patch_of(b, c, x, z, kind='red', size=1.0, seed=0, solid=True):
    rnd = random.Random(seed)
    rows = [(0, 0, 1.0), (1.05, 0.5, 0.62), (-0.8, 0.75, 0.48), (0.35, -0.95, 0.4), (-0.75, -0.6, 0.3), (1.45, -0.55, 0.26)]
    turn = rnd.uniform(0, TAU)
    for i, (dx, dz, k) in enumerate(rows):
        px = x + (dx * math.cos(turn) - dz * math.sin(turn)) * size
        pz = z + (dx * math.sin(turn) + dz * math.cos(turn)) * size
        mushroom(c, (px, b.drop(px, pz) - 0.05, pz), 2.3 * k * size * rnd.uniform(0.9, 1.15), 1.05 * k * size, kind, (rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2)), seed * 9 + i, 16 if k > 0.6 else 10, 9 if k > 0.6 else 4)
    for i in range(5):
        a = TAU * i / 5 + turn
        b.plant('fern' if i % 2 else 'grass_tuft', x + math.cos(a) * 1.7 * size, z + math.sin(a) * 1.7 * size, scale=rnd.uniform(0.8, 1.3))
    if solid:
        b.collider('cylinder', (x, b.drop(x, z) + 1.1 * size, z), radius=0.42 * size, height=2.4 * size, surface='wood')


def fallen(c, a, e, r=0.6, seed=0, moss=True, stubs=4):
    rnd = random.Random(seed)
    a, e = np.asarray(a, float), np.asarray(e, float)
    n = 8
    path = [a + (e - a) * i / (n - 1) + np.array([0, 0.12 * math.sin(i * 1.9 + seed), 0]) for i in range(n)]
    radii = [r * lerp(1.12, 0.78, i / (n - 1)) for i in range(n)]
    d = unit(e - a)
    s, u, f = frame_of(d, (0, 1, 0))
    rings = []
    for i, (p, q) in enumerate(zip(path, radii)):
        rings.append([p + (s * math.cos(-TAU * j / 12) + u * math.sin(-TAU * j / 12)) * q * (1 + 0.06 * math.sin(3 * TAU * j / 12 + i * 0.4 + seed)) for j in range(12)])
    c.rings(rings, 'bark', caps=(True, True), cap_m='wood_plain', faces_per_side=[list(range(12))])
    for i in range(stubs):
        t = rnd.uniform(0.15, 0.9)
        p = a + (e - a) * t
        k = rnd.uniform(-1.2, 1.2)
        w = unit(u * math.cos(k) + s * math.sin(k) + d * 0.5)
        c.log(p + w * r * 0.6, p + w * (r + rnd.uniform(0.4, 1.1)), 0.13, 0.07, 'bark', 7, lip=0.0)
    if moss:
        rows = []
        for i in range(n):
            p, q = path[i], radii[i] + 0.035
            wide = 0.95 + 0.35 * math.sin(i * 1.7 + seed)
            rows.append([p + (s * math.sin(k) + u * math.cos(k)) * q for k in np.linspace(-wide, wide, 6)])
        c.sheet(rows, 'turf', scale=0.6)


def trunk_proto(b):
    c = Clay('tora', 233)
    r, half = 0.31, 1.75
    n = 6
    rings = []
    for i in range(n):
        x = -half + 2 * half * i / (n - 1)
        rings.append([(x, math.cos(-TAU * j / 12) * r * (1 + 0.035 * math.sin(4 * TAU * j / 12 + i)), math.sin(-TAU * j / 12) * r * (1 + 0.035 * math.sin(4 * TAU * j / 12 + i))) for j in range(12)])
    c.rings(rings[::-1], 'bark', caps=(True, True), cap_m='wood_plain', faces_per_side=[list(range(12))])
    for x, a in ((-0.7, 0.6), (0.9, 2.9)):
        p = np.array([x, math.cos(a) * r * 0.8, math.sin(a) * r * 0.8])
        c.log(p, p + (0.05, math.cos(a) * 0.14, math.sin(a) * 0.14), 0.075, 0.06, 'bark', 7, lip=0.0)
    b.proto('tora', c, reach=170)
    b.body('tora', 150, 'wood', parts=[{'shape': 'cylinder', 'at': [0, 0, 0], 'radius': 0.33, 'height': 3.5, 'quat': [0, 0, round(math.sin(math.pi / 4), 5), round(math.cos(math.pi / 4), 5)]}], friction=0.75, restitution=0.05)
