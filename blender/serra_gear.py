from serra_props import *

LEATHER, BRASS = 'planks_dark', 'planks_yellow'


def pillow(c, size, at=(0, 0, 0), m='cloth_red', r=0.1, yaw=0.0, pitch=0.0, roll=0.0, swell=0.05, n=3):
    w, h, d = size
    r = min(r, w * 0.48, h * 0.48, d * 0.48)

    def loop(y, inset):
        grow = 1 + swell * math.sin(math.pi * y / h)
        out = []
        for sx, sz, start in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for k in range(n + 1):
                a = math.radians(start + 90 * k / n)
                out.append(((sx * (w / 2 - r) + math.cos(a) * (r - inset)) * grow, y, (sz * (d / 2 - r) + math.sin(a) * (r - inset)) * grow))
        return out[::-1]
    steps = [(0, 0.8), (0.3, 0.25), (1, 0)]
    rings = [loop(y * r, k * r) for y, k in steps] + [loop(h / 2, 0)] + [loop(h - y * r, k * r) for y, k in steps[::-1]]
    with c.at(at, yaw=yaw, pitch=pitch, roll=roll):
        c.rings(rings, m, faces_per_side=[list(range(4 * (n + 1)))])


def strap_ring(c, center, r, thick, m, axis='x', squash=1.0, n=14):
    path = []
    for i in range(n):
        a = TAU * i / n
        u, v = math.cos(a) * r, math.sin(a) * r * squash
        path.append(np.asarray(center, float) + {'x': (0, u, v), 'y': (u, 0, v), 'z': (u, v, 0)}[axis])
    c.tube(path, thick, m, 6, closed=True)


def canoe(c):
    n, k, long = 15, 11, 2.45
    skin, core, left, right = [], [], [], []
    for i in range(n):
        t = lerp(-1, 1, i / (n - 1))
        e = abs(t)
        half = 0.52 * max(0.0, 1 - e ** 2.6) ** 0.6 + 0.014
        rim = 0.48 + 0.42 * e ** 3
        keel = 0.2 * e ** 3.4
        z = t * long * (1 + 0.03 * (1 - e))
        out, own = [], []
        for j in range(k):
            a = lerp(-1, 1, j / (k - 1)) * math.pi / 2
            deep = math.cos(a) ** 0.62
            out.append((half * math.sin(a), rim - (rim - keel) * deep, z))
            own.append((max(0.004, half - 0.05) * math.sin(a), rim - max(0.02, rim - keel - 0.06) * deep, z * 0.985))
        skin.append(out)
        core.append(own)
        left.append((-half, rim, z))
        right.append((half, rim, z))
    skin, core = np.array(skin), np.array(core)
    c.sheet(skin[:, :3], 'cloth_white')
    c.sheet(skin[:, 2:k - 2], 'planks_red')
    c.sheet(skin[:, k - 3:], 'cloth_white')
    c.sheet(core, DECK, flip=True)
    for edge in (left, right):
        c.tube(edge, 0.05, LEATHER, 6, caps=True)
    for s in (-1, 1):
        orb(c, (0, 0.96, s * long), 0.1, BRASS, 8)
        c.tube([(0, 0.17, s * long * 0.97), (0, 0.32, s * long * 0.995), (0, 0.6, s * long * 1.004), (0, 0.92, s * long)], 0.05, LEATHER, 6, caps=True)
    for z, w, wide in ((-1.25, 0.42, 0.28), (1.25, 0.42, 0.28), (0.0, 0.5, 0.12)):
        c.beam((-w, 0.42, z), (w, 0.42, z), wide, 0.07, PALE, 0.02)
    c.log((0.12, 0.52, -1.5), (-0.1, 0.55, 0.55), 0.032, 0.032, PALE, 7, lip=0.0)
    c.path_beam([(-0.1, 0.55, 0.5), (-0.112, 0.552, 0.66), (-0.13, 0.555, 0.9), (-0.14, 0.557, 1.08)], 0.26, 0.04, BRASS, 0.0, width_at=lambda t: (0.3 + 0.7 * math.sin(min(1.0, t * 1.5) * math.pi / 2) - 0.35 * max(0.0, t - 0.7) / 0.3, 1.0))


def backpack(c):
    pillow(c, (0.66, 0.74, 0.4), (0, 0, 0), 'cloth_blue', 0.15, swell=0.07)
    pillow(c, (0.7, 0.26, 0.46), (0, 0.6, 0.015), 'cloth_blue', 0.12, pitch=0.06)
    pillow(c, (0.44, 0.34, 0.14), (0, 0.1, 0.2), 'canvas', 0.07, swell=0.04)
    pillow(c, (0.47, 0.13, 0.16), (0, 0.36, 0.2), 'cloth_red', 0.055)
    for s in (-1, 1):
        pillow(c, (0.13, 0.36, 0.26), (s * 0.355, 0.08, 0.0), 'canvas', 0.06)
        c.beam((s * 0.2, 0.86, 0.25), (s * 0.2, 0.44, 0.285), 0.075, 0.03, LEATHER, 0.0, up=(0, 0, 1))
        c.block((0.105, 0.085, 0.03), BRASS, 0.0, 0.0, (s * 0.2, 0.56, 0.298))
        c.tube([(s * 0.18, 0.8, -0.2), (s * 0.24, 0.66, -0.34), (s * 0.26, 0.36, -0.36), (s * 0.22, 0.1, -0.21)], 0.042, LEATHER, 6)
        strap_ring(c, (s * 0.24, 1.0, 0.0), 0.176, 0.026, LEATHER)
    c.log((-0.44, 1.0, 0.0), (0.44, 1.0, 0.0), 0.168, 0.168, 'cloth_red', 14, wobble=0.0, cap_m='cloth_white', lip=0.03)
    for s in (-1, 1):
        strap_ring(c, (s * 0.442, 1.0, 0.0), 0.085, 0.018, 'cloth_red', n=10)
    c.tube([(0, 0.86, -0.17), (0, 0.98, -0.24), (0, 0.98, -0.24), (0, 0.8, -0.22)], 0.03, LEATHER, 5)
    c.lathe([(0.075, 0.0), (0.085, 0.02), (0.085, 0.26), (0.05, 0.31), (0.05, 0.36), (0.002, 0.37)], 'planks_green', 10, (0.38, 0.32, 0.02))


def axe_stump(c):
    n = 16
    rings = []
    for k, y, root in ((1.42, -0.08, 0.2), (1.2, 0.08, 0.13), (1.04, 0.26, 0.05), (1.0, 0.5, 0.02), (0.95, 0.56, 0.0)):
        ring = []
        for j in range(n):
            a = -TAU * j / n
            r = 0.44 * k * (1 + root * math.cos(5 * a + 0.6) + 0.02 * math.sin(3 * a + y * 4))
            ring.append((r * math.cos(a), y, r * math.sin(a)))
        rings.append(ring)
    c.rings(rings, TIMBER, caps=(False, True), cap_m=DECK, faces_per_side=[list(range(n))])
    for r in (0.31, 0.17):
        c.lathe([(r, 0.558), (r + 0.012, 0.574), (r + 0.026, 0.574), (r + 0.038, 0.558)], BRIGHT, 14)
    with c.at((0.03, 0.63, 0.05), yaw=0.35, roll=math.radians(42)):
        c.slab([(0.12, -0.085), (0.12, 0.085), (-0.05, 0.07), (-0.2, 0.15), (-0.29, 0.13), (-0.29, -0.13), (-0.2, -0.15), (-0.05, -0.07)], 0.1, 'metal_black', 0.03)
        c.slab([(-0.25, 0.158), (-0.37, 0.13), (-0.4, 0.0), (-0.37, -0.13), (-0.25, -0.158)], 0.06, 'cloth_white', 0.022)
        c.path_beam([(0.045, -0.13, 0), (0.045, 0.2, 0), (0.07, 0.62, 0), (0.04, 1.0, 0), (0.09, 1.14, 0)], 0.085, 0.06, BRIGHT, 0.0, up=(0, 0, 1), width_at=lambda t: 1.0 + 0.4 * max(0.0, t - 0.8) / 0.2)
        c.lathe([(0.052, 0.84), (0.06, 0.86), (0.06, 0.98), (0.052, 1.0)], 'planks_red', 8, (0.055, 0.0, 0.0))
    for i in range(6):
        a = 0.7 + i * 1.13
        r = 0.72 + 0.11 * (i % 3)
        c.beam((math.cos(a) * r, 0.03, math.sin(a) * r), (math.cos(a) * r + 0.14, 0.05, math.sin(a) * r + 0.07), 0.1, 0.045, DECK, 0.0, roll=0.4 * (i % 2))


def tyre(c, r=0.46, w=0.27, m='metal_black', at=(0, 0, 0), sides=16, line=None):
    prof = [(0.56, -0.44), (0.76, -0.5), (0.93, -0.42), (1.0, -0.24), (1.0, 0.24), (0.93, 0.42), (0.76, 0.5), (0.56, 0.44), (0.53, 0.0), (0.56, -0.44)]
    rings = []
    for q, y in prof:
        ring = []
        for j in range(sides):
            a = -TAU * j / sides
            k = q * r * (0.94 if j % 2 and q > 0.95 else 1.0)
            ring.append((k * math.cos(a), (y + 0.5) * w, k * math.sin(a)))
        rings.append(ring)
    with c.at(at):
        c.rings(rings, m, caps=(False, False), faces_per_side=[list(range(sides))])
        if line:
            for y in (-0.012, w + 0.004):
                rows = [[(math.cos(-TAU * j / sides) * r * k, y + 0.004, math.sin(-TAU * j / sides) * r * k) for j in range(sides + 1)] for k in (0.68, 0.8)]
                c.sheet(rows, line, flip=y > 0)


def tyres(c):
    for i, (dx, dz, m) in enumerate(((0.0, 0.0, 'metal_black'), (0.035, -0.02, 'planks_red'), (-0.02, 0.03, 'metal_black'))):
        tyre(c, 0.46, 0.27, m, (dx, i * 0.27, dz), line='cloth_white' if m != 'planks_red' else None)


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


def gear_protos(b):
    def make(name, build, seed, solids=(), reach=150):
        c = Clay(name, seed)
        build(c)
        b.count['proto ' + name] = c.triangles()
        b.proto(name, c, solids=solids, reach=reach)

    make('canoa', canoe, 301, reach=240)
    make('toco_machado', axe_stump, 303, [{'shape': 'cylinder', 'at': (0, 0.27, 0), 'radius': 0.46, 'height': 0.58, 'surface': 'wood'}])
    make('mochila', backpack, 302)
    b.body('mochila', 9, 'soft', [{'shape': 'box', 'at': (0, 0.58, 0.02), 'half': (0.36, 0.58, 0.26)}], friction=0.7, restitution=0.1, sink=0.6)
    make('pneu', lambda c: tyre(c, line='cloth_white'), 304)
    b.body('pneu', 9, 'plastic', [{'shape': 'cylinder', 'at': (0, 0.135, 0), 'radius': 0.46, 'height': 0.27}], friction=0.9, restitution=0.5, sink=0.8)
    make('pneus', tyres, 305)
    b.body('pneus', 26, 'plastic', [{'shape': 'cylinder', 'at': (0, 0.405, 0), 'radius': 0.47, 'height': 0.81}], friction=0.9, restitution=0.35, sink=0.8)
