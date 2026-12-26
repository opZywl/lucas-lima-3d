from praia_ponta import *

DAMP, FAIR, SHELL = 'sand_wet', 'sand_dry', 'matte_white'
GATE_AT, GATE_REACH = (13.5, 326.2), 4.15
CORNER = (-123.6, 320.4)


def tier(c, x, y, z, r0, r1, h, merlons=8, sides=14, tooth=0.42, m=DAMP):
    c.lathe([(r0 * 1.08, y - 0.4), (r0 * 1.04, y + h * 0.05), (r1, y + h - 0.42), (r1 * 1.17, y + h - 0.24), (r1 * 1.19, y + h), (r1 * 0.84, y + h), (r1 * 0.8, y + h - 0.12), (0.0, y + h - 0.12)], m, sides, (x, 0, z), dark=-0.5)
    for i in range(merlons):
        a = TAU * (i + 0.5) / merlons
        w = TAU * r1 / merlons * 0.62
        c.stone((w, tooth, r1 * 0.32), m, 0.07, 0.012, (x + math.cos(a) * r1, y + h + tooth * 0.44, z + math.sin(a) * r1), rotation(-a + math.pi / 2), dark=-0.5)


def scallop(c, at, size, facing, m=SHELL, ribs=5):
    basis = rotation(facing)
    pts = [(-0.16, -0.5), (0.16, -0.5), (0.24, -0.34)]
    for i in range(ribs):
        a0, a1 = math.radians(-18 + 216 * i / ribs), math.radians(-18 + 216 * (i + 1) / ribs)
        for t, k in ((0.0, 0.5), (0.5, 0.62)):
            a = a0 + (a1 - a0) * t
            pts.append((math.cos(a) * k, math.sin(a) * k))
    a = math.radians(198)
    pts += [(math.cos(a) * 0.5, math.sin(a) * 0.5), (-0.24, -0.34)]
    c.slab([(px * size, py * size) for px, py in pts], 0.18 * size, m, 0.05 * size, basis, at, back=False, dark=-0.7)
    o, r = np.asarray(at, float), basis
    for i in range(1, ribs):
        a = math.radians(-18 + 216 * i / ribs)
        c.tube([o + r @ (np.array([0, -0.34, 0.09]) * size), o + r @ (np.array([math.cos(a) * 0.46, math.sin(a) * 0.46, 0.1]) * size)], 0.03 * size, 'terracotta', 4, dark=-0.6)


def castle(b):
    c = b.clay('castelo gigante', 171)
    x, z = GATE_AT
    b.free('castelo gigante', x, z, 6)
    g = b.ground(x, z)
    for s in (-1, 1):
        tx = x + s * GATE_REACH
        y = b.lowest(tx, z, 1.2)
        tier(c, tx, y, z, 1.42, 1.16, 3.9)
        tier(c, tx, y + 3.7, z, 0.9, 0.76, 2.2, 6, 12, 0.34)
        c.lathe([(0.7, y + 5.76), (0.46, y + 6.5), (0.16, y + 7.5), (0.0, y + 7.75)], 'planks_red' if s < 0 else 'planks_blue', 11, (tx, 0, z), dark=-0.4)
        b.point('flag', (tx, y + 7.7, z), 0.4 * s, width=1.7, height=0.8, color='#ffcf46' if s < 0 else '#f23d36', style='pennant')
        b.collider('cylinder', (tx, y + 2.0, z), radius=1.34, height=4.4, surface='sand')
        for f in (0.0, math.pi):
            n = rotation(f)[:, 2]
            for q, m in ((-0.62, 'paint_blue'), (-0.21, 'matte_white'), (0.21, 'paint_blue'), (0.62, 'matte_white')):
                d = rotation(f + q)[:, 2]
                ball(c, tuple(np.array([tx, y + 3.16, z]) + d * 1.2), 0.15, m, 6, 1.0, 4, -0.6)
            c.slab([(-0.3, 0), (0.3, 0), (0.3, 0.6), (0.16, 0.86), (-0.16, 0.86), (-0.3, 0.6)], 0.14, TIMBER, 0.03, rotation(f), tuple(np.array([tx, y + 4.1, z]) + n * 0.83), back=False)
            starfish(c, tuple(np.array([tx, y + 1.85, z]) + n * 1.31), 0.56, 'paint_red' if s < 0 else 'paint_yellow', 0.35 * s, tuple(n + (0, 0.1, 0)))
        for k, (dx, dz) in enumerate(((s * 2.6, -0.9), (s * 2.3, 1.3))):
            b.loose('castelo_torre' if k else 'castelo_alto', level(b, tx + dx * 0.72, z + dz), 0.4 * k, 1.7 if k else 1.5, 1.0)
    low, half = 2.5, 2.9
    arch = [(-half + 2 * half * i / 14, low + 1.95 * math.sin(math.pi * i / 14) ** 0.72) for i in range(15)]
    shape = [(-GATE_REACH, -0.4), (-half, -0.4)] + arch + [(half, -0.4), (GATE_REACH, -0.4), (GATE_REACH, 5.35), (-GATE_REACH, 5.35)]
    c.slab(shape, 1.5, DAMP, 0.1, None, (x, g, z), dark=-0.45)
    for i in range(5):
        c.stone((0.72, 0.56, 1.36), DAMP, 0.08, 0.012, (x + (i - 2) * 1.18, g + 5.56, z), dark=-0.5)
    for f in (-1, 1):
        rim = [(x + px * 1.045, g + py + 0.12, z + f * 0.78) for px, py in [(-half, 0.0)] + arch + [(half, 0.0)]]
        c.tube(rim, 0.17, FAIR, 6, dark=-0.6)
        scallop(c, (x, g + 5.0, z + f * 0.8), 1.35, 0.0 if f > 0 else math.pi)
    b.collider('box', (x, g + 5.0, z), half=(2.95, 0.5, 0.75), surface='sand')


def chair(b, c, x, z, yaw, k=1.0):
    y = b.ground(x, z)
    wide = 1.75
    with c.at((x, y, z), yaw=yaw, scale=k):
        for s in (-1, 1):
            e = s * wide
            for (z0, y0), (z1, y1), m in (((2.5, -0.35), (-2.7, 4.9), SNOWY), ((-2.6, -0.35), (2.7, 2.15), 'planks_yellow'), ((-3.7, -0.35), (-1.85, 3.9), 'planks_yellow')):
                o = e + (0.2 * s if m != SNOWY else 0)
                c.beam((o, y0, z0), (o, y1, z1), 0.3, 0.42, m, 0.08, up=(1, 0, 0), dark=-0.35)
        for (z0, y0), r, m in (((-2.6, 4.78), 0.2, 'planks_red'), ((2.6, 2.1), 0.2, 'planks_red'), ((2.1, 0.12), 0.15, SNOWY), ((-2.2, -0.05), 0.15, SNOWY)):
            c.log((-wide - 0.36, y0, z0), (wide + 0.36, y0, z0), r, r, m, 9, 1, 0.0)
        path = resample(smooth([(0, 4.86, -2.62), (0, 3.1, -1.75), (0, 1.75, -0.55), (0, 1.3, 0.7), (0, 1.55, 1.8), (0, 2.16, 2.6)], 0.4), 0.72)
        n = 7
        for i in range(n):
            u0, u1 = -wide + 0.2 + (2 * wide - 0.4) * i / n, -wide + 0.2 + (2 * wide - 0.4) * (i + 1) / n
            grid = np.array([[(u, p[1], p[2]) for u in (u0, u1)] for p in path])
            m = ('paint_red', 'matte_white')[i % 2]
            c.sheet(grid, m, flip=True, dark=np.full((len(path), 2), -0.6))
            c.sheet(grid - (0, 0.05, 0), m, dark=np.full((len(path), 2), -0.35))


def sandal(b, c, x, z, yaw, m, k=1.0):
    y = b.ground(x, z)
    sole = [(-0.5, -1.55), (0.0, -1.78), (0.5, -1.55), (0.56, -0.7), (0.5, 0.2), (0.74, 1.05), (0.6, 1.62), (0.12, 1.86), (-0.42, 1.66), (-0.68, 1.0), (-0.55, 0.1), (-0.56, -0.8)]
    with c.at((x, y + 0.14, z), yaw=yaw, scale=k):
        c.slab([(px, -pz) for px, pz in sole], 0.36, m, 0.1, np.array([[1.0, 0, 0], [0, 0, -1.0], [0, 1.0, 0]]).T, (0, 0, 0), dark=-0.3)
        for s in (-1, 1):
            c.tube(smooth([(0.05, 0.12, 1.1), (s * 0.3, 0.52, 0.5), (s * 0.56, 0.42, -0.1), (s * 0.6, 0.06, -0.45)], 0.3), 0.105, 'matte_white', 6, dark=-0.4)
        ball(c, (0.05, 0.2, 1.12), 0.15, 'matte_white', 8, 0.9, 4, -0.4)
    b.collider('box', (x, y + 0.15 * k, z), half=(0.6 * k, 0.17 * k, 1.65 * k), yaw=yaw, surface='wood')


def pail(b, c, x, z, k=1.0):
    y = b.ground(x, z)
    with c.at((x, y, z), yaw=0.6, roll=0.09, scale=k):
        c.lathe([(0.84, -0.3), (0.86, 0.0), (1.2, 2.0), (1.36, 2.04), (1.38, 2.24), (1.22, 2.3), (1.1, 2.1), (0.94, 1.2)], 'paint_blue', 16, dark=-0.35)
        c.lathe([(0.955, 0.62), (0.99, 0.66), (1.08, 1.14), (1.06, 1.2)], 'matte_white', 16, dark=-0.4)
        c.lathe([(1.12, 1.9), (0.7, 2.26), (0.0, 2.44)], DAMP, 14)
        c.tube(arc((0, 2.12, 0), 1.36, 0.12, math.pi - 0.12, 10), 0.075, 'matte_white', 6, dark=-0.4)
        for s in (-1, 1):
            ball(c, (s * 1.36, 2.14, 0), 0.17, 'paint_red', 8, 1.0, 4, -0.3)
    b.collider('cylinder', (x, y + 1.0 * k, z), radius=1.2 * k, height=2.2 * k, surface='wood')


def spade(b, c, x, z, k=1.0):
    y = b.ground(x, z)
    with c.at((x, y, z), yaw=-0.5, pitch=-0.2, scale=k):
        c.slab([(-0.5, -0.5), (0.5, -0.5), (0.62, 0.7), (0.4, 1.05), (-0.4, 1.05), (-0.62, 0.7)], 0.16, 'paint_red', 0.05, dark=-0.35)
        c.log((0, 0.95, 0), (0, 3.0, 0), 0.13, 0.12, 'paint_red', 8, 1, 0.0)
        c.tube(smooth([(0, 2.9, 0), (-0.42, 3.15, 0), (-0.42, 3.6, 0), (0.42, 3.6, 0), (0.42, 3.15, 0), (0, 2.9, 0)], 0.3)[:-1], 0.11, 'paint_yellow', 6, closed=True, dark=-0.3)


def corner(b):
    c = b.clay('canto dos gigantes', 172)
    x, z = CORNER
    b.free('canto dos gigantes', x, z, 6)
    b.place('guarda_sol_a', level(b, x + 4.4, z - 2.0), 0.3, 3.5)
    p = level(b, x + 4.4, z - 2.0)
    b.collider('cylinder', (p[0], p[1] + 2.4, p[2]), radius=0.3, height=5.0, surface='wood')
    chair(b, c, x, z, 0.12, 1.12)
    b.collider('box', (x, b.ground(x, z) + 1.6, z - 0.3), half=(2.4, 1.7, 2.6), yaw=0.12, surface='wood')
    sandal(b, c, x - 1.5, z + 6.6, 0.25, 'paint_blue', 1.0)
    sandal(b, c, x + 1.0, z + 7.2, -0.12, 'paint_blue', 1.0)
    pail(b, c, x - 6.2, z + 1.2, 1.05)
    spade(b, c, x - 8.6, z - 1.0, 1.05)
    sx, sz = x + 1.2, z - 6.8
    g = b.ground(sx, sz)
    for s in (-1, 1):
        pillar(c, (sx + s * 1.7, g - 0.4, sz), (sx + s * 1.62, g + 2.1, sz), 0.15, 'planks_red', ((0.3, 0.5),), 0)
    plaque(b, c, "GIANTS' CORNER||CANTO DOS GIGANTES", (sx, g + 1.95, sz - 0.1), 0.0, 4.3, 0.8, 0.36, 'planks_yellow')
    b.spot(level(b, x + 4.0, z + 4.6), heading(-4.0, -4.6), 'photo')
    b.spot(level(b, x + 0.3, z + 4.4), math.pi, 'cheer')
    b.spot(level(b, x - 3.6, z + 5.2), heading(3.6, -5.2), 'clap')
    b.spot(level(b, x + 6.4, z - 0.4), math.pi, 'sitGround')


def build(b):
    castle(b)
    corner(b)
