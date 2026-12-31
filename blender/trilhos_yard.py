from trilhos_arches import TOP, WIDE, ground, plan_of
from trilhos_bits import AMBER, feather_shape, lantern, star
from trilhos_form import *

PIG, RUST, TOAD, WHALE = 'plaster_warm', 'metal_rust', 'paint_green', 'paint_blue'
PLANK, OLD, POST = 'planks_brown', 'planks_weathered', 'planks_dark'
TENDER = 556.6
GLADE = (478.0, 11.0, 11.5)


def stick(c, a, z, w, h, m, soft=0.0):
    c.beam(a, z, w, h, m, soft, tip=False)


def pebble(c, r, m, at, seed, squash=0.7):
    q = random.Random(seed)
    k = 6
    rings = []
    for y, t in ((-0.7, 0.75), (-0.1, 1.0), (0.45, 0.78), (0.72, 0.3)):
        rings.append([(at[0] + math.cos(a) * r * t * q.uniform(0.86, 1.14), at[1] + y * r * squash, at[2] + math.sin(a) * r * t * q.uniform(0.86, 1.14)) for a in np.linspace(0, TAU, k, endpoint=False) + seed])
    loop_cloth(c, rings, m, cap=True)


def upright(way):
    y = np.array([0, 1.0, 0])
    z = unit(np.array([way[0], 0, way[2]], float))
    return np.stack([np.cross(y, z), y, z], 1)


def collar(c, at, way, r, m=GOLD, wide=0.09, sides=9):
    f = unit(np.asarray(way, float))
    x = unit(np.cross(f, (0, 0, 1) if abs(f[2]) < 0.9 else (1, 0, 0)))
    with c.at(at, basis=np.stack([x, f, np.cross(x, f)], 1)):
        turned(c, [(r, -wide), (r + 0.07, -wide * 0.6), (r + 0.07, wide * 0.6), (r, wide)], m, sides)


def heron(c, rail):
    turned(c, [(1.15, -1.2), (1.1, 0.2), (0.95, 0.42), (0.5, 0.5)], DARK, 9, cap=True)
    turned(c, [(1.0, 0.4), (0.62, 0.54)], MOSS, 9)
    with c.at((0, rail, 0)):
        bent(c, [(0, -rail + 0.4, 0), (0.03, 1.2, -0.08), (0, 2.6, 0)], [0.18, 0.12, 0.2], GOLD, 7)
        orb(c, 0.2, GOLD, (0.03, 1.2, -0.08), 7, 4)
        bent(c, [(0.36, 2.75, 0.0), (0.44, 1.95, 0.62), (0.42, 1.72, 0.55), (0.4, 1.95, -0.3), (0.4, 1.76, -0.62)], [0.16, 0.1, 0.1, 0.08, 0.04], GOLD, 6)
        with c.at((0, 3.35, -0.15), pitch=-0.24):
            orb(c, 1.12, PALE, (0, 0, 0), 12, 7, (0.86, 0.84, 1.28))
            with c.at(pitch=math.pi / 2):
                for z in (-0.62, 0.5):
                    r = 1.12 * math.sqrt(1 - (z / 1.434) ** 2) * 0.86
                    turned(c, [(r, z - 0.07), (r + 0.06, z - 0.04), (r + 0.06, z + 0.04), (r, z + 0.07)], GOLD, 12, squash=0.98)
            for sx in (-1, 1):
                for k, (m, at, size) in enumerate(((NIGHT, (0.95, 0.12, -0.12), 1.45), (HAT, (1.02, 0.02, -0.5), 1.2), (NIGHT, (1.02, -0.06, -0.92), 1.0))):
                    basis = np.stack([(0, 0.25, 0.97), (0, 0.97, -0.25), (sx, 0, 0)], 1)
                    turn = rotation(0, 0, 0)
                    shape = [(x * 1.3, y * 0.75) for x, y in ((0.62, 0.2), (0.3, 0.52), (-0.3, 0.48), (-0.95, 0.02), (-0.4, -0.38), (0.25, -0.42), (0.58, -0.16))]
                    c.slab([(x * size * 0.62, y * size * 0.72) for x, y in shape], 0.1, m, 0.03, basis @ turn, (sx * at[0], at[1], at[2]))
            for k in (-1, 0, 1):
                bent(c, [(k * 0.12, 0.12, -1.2), (k * 0.26, 0.06 - 0.05 * abs(k), -1.8), (k * 0.34, -0.18, -2.25)], [0.22, 0.16, 0.03], NIGHT if k else HAT, 5)
        path = [(0, 3.85, 0.95), (0, 4.4, 1.42), (0, 5.05, 1.2), (0, 5.7, 0.92), (0, 6.3, 1.12), (0, 6.55, 1.5)]
        bent(c, path, [0.42, 0.29, 0.24, 0.22, 0.22, 0.26], PALE, 9)
        collar(c, (0, 4.72, 1.33), (0, 0.65, -0.24), 0.265)
        collar(c, (0, 5.95, 1.0), (0, 0.6, 0.18), 0.22)
        orb(c, 0.43, PALE, (0, 6.62, 1.62), 9, 5, (0.8, 0.86, 1.12))
        for k in (-1, 1):
            bent(c, [(k * 0.08, 6.92, 1.5), (k * 0.14, 7.1, 1.02), (k * 0.2, 6.98, 0.5)], [0.1, 0.07, 0.015], NIGHT, 5)
            with c.at((k * 0.33, 6.7, 1.72), yaw=k * 1.2, pitch=math.pi / 2):
                turned(c, [(0.17, -0.03), (0.17, 0.05), (0.12, 0.07)], GOLD, 9)
                turned(c, [(0.12, 0.04), (0.07, 0.08), (0.01, 0.09)], NIGHT, 7)
        bent(c, [(0, 6.6, 1.95), (0, 6.3, 2.75), (0, 5.62, 3.45)], [0.21, 0.14, 0.09], GOLD, 7, squash=1.0)
        turned(c, [(0.09, 5.3), (0.13, 5.36), (0.1, 5.62)], NIGHT, 7, (0, 0, 3.47))
        turned(c, [(0.005, 5.28), (0.075, 5.1), (0.06, 5.0), (0.005, 4.95)], 'bulb_blue', 7, (0, 0, 3.47))
        c.tube([(0, 6.28, 2.6), (0.1, 5.2, 2.55), (0.12, 4.3, 2.55)], 0.022, NIGHT, 4)
        turned(c, [(0.05, 4.1), (0.09, 4.18), (0.05, 4.3)], 'cloth_red', 6, (0.12, 0, 2.55))
        with c.at((0.62, 3.2, 1.1), yaw=1.1, pitch=math.pi / 2):
            turned(c, [(0.36, -0.03), (0.41, 0.0), (0.36, 0.03), (0.31, 0.0), (0.36, -0.03)], 'cloth_red', 10)
            for k in range(3):
                a = k * math.pi / 3
                stick(c, (math.cos(a) * 0.33, 0, math.sin(a) * 0.33), (-math.cos(a) * 0.33, 0, -math.sin(a) * 0.33), 0.05, 0.05, GOLD)
            stick(c, (0, -0.4, 0), (0, 0.08, 0), 0.1, 0.1, GOLD)


def shut(c, x, y, z, r, m, lash=NIGHT, tilt=0.0):
    with c.at((x, y, z), roll=tilt):
        orb(c, r, m, (0, 0, -r * 0.18), 8, 4, (1, 0.86, 0.6))
        a = np.linspace(0.18, math.pi - 0.18, 6)
        points = [(math.cos(q) * r * 1.0, -math.sin(q) * r * 0.62, r * (0.3 + 0.22 * math.sin(q))) for q in a]
        c.tube(points, 0.05, lash, 4)
        for q in (0.8, math.pi / 2, math.pi - 0.8):
            p = np.array([math.cos(q) * r, -math.sin(q) * r * 0.62, r * (0.3 + 0.22 * math.sin(q))])
            stick(c, p, p + np.array([math.cos(q) * 0.1, -0.17, 0.07]), 0.05, 0.05, lash)


def drum(c, r, m, rim=GOLD, long=1.8):
    with c.at(pitch=math.pi / 2):
        turned(c, [(r * 0.99, -long), (r, -0.2)], m, 13)
        turned(c, [(r, -0.22), (r * 1.07, -0.16), (r * 1.07, 0.04), (r * 0.98, 0.08)], rim, 13)
        turned(c, [(r * 0.98, 0.06), (r * 0.86, 0.26), (r * 0.5, 0.42), (0.02, 0.46)], m, 13)


def moss(c, r, spots):
    for x, z, q in spots:
        y = math.sqrt(max(0.05, r * r - x * x)) * 1.0
        orb(c, q, MOSS, (x, y - q * 0.12, z), 7, 4, (1.1, 0.42, 1.0))


def pig(c):
    drum(c, 1.15, PIG)
    with c.at((0, -0.16, 0.36), pitch=math.pi / 2):
        turned(c, [(0.5, 0), (0.54, 0.2), (0.5, 0.42), (0.4, 0.46)], PIG, 11, cap=True, squash=0.8)
    for sx in (-1, 1):
        orb(c, 0.1, NIGHT, (sx * 0.17, -0.16, 0.8), 6, 4, (0.8, 1.3, 0.5))
        shut(c, sx * 0.56, 0.36, 0.3, 0.27, PIG, tilt=sx * 0.2)
        c.slab([(-0.3, 0), (0.3, 0), (0.12, 0.5), (0.0, 0.62)], 0.12, PIG, 0.04, rotation(sx * 0.25, 0.5, -sx * 0.45), (sx * 0.72, 0.88, 0.02))
    bent(c, [(0, 1.05, -0.7), (0, 1.75, -0.72), (0.12, 2.1, -0.6), (0.4, 2.22, -0.5)], [0.24, 0.2, 0.22, 0.27], NIGHT, 8, cap=True)
    collar(c, (0.38, 2.22, -0.51), (0.9, 0.2, 0.3), 0.27, GOLD, 0.06)
    moss(c, 1.15, ((-0.5, -0.5, 0.42), (0.35, -1.3, 0.5)))


def whale(c):
    drum(c, 1.3, WHALE)
    trunk = [(0, 0.05, 0.35), (0, -0.02, 0.95), (0.05, -0.45, 1.42), (0.14, -0.86, 1.62), (0.34, -0.98, 1.98), (0.62, -0.72, 2.2), (0.7, -0.42, 2.12)]
    bent(c, trunk, [0.4, 0.35, 0.29, 0.25, 0.22, 0.2, 0.22], WHALE, 9, cap=True)
    collar(c, (0, -0.02, 0.92), (0, -0.2, 0.8), 0.35, GOLD, 0.06)
    collar(c, (0.09, -0.66, 1.54), (0.06, -0.45, 0.28), 0.265, GOLD, 0.06)
    collar(c, (0.69, -0.46, 2.13), (0.1, 0.4, -0.1), 0.215, GOLD, 0.05)
    for sx in (-1, 1):
        shut(c, sx * 0.62, 0.42, 0.34, 0.27, WHALE, tilt=sx * 0.12)
        ear = [(0, 0.45), (0.62, 0.82), (1.15, 0.52), (1.2, -0.12), (0.82, -0.72), (0.3, -0.62), (0, -0.25)]
        c.slab([(sx * x, y) for x, y in ear], 0.12, WHALE, 0.05, rotation(-sx * 0.42, 0, 0), (sx * 1.12, 0.2, -0.12))
        bent(c, [(sx * 0.5, -0.5, 0.35), (sx * 0.62, -0.72, 0.72), (sx * 0.66, -0.62, 1.05)], [0.12, 0.1, 0.02], PALE, 6)
    moss(c, 1.3, ((0.3, -0.45, 0.5), (-0.5, -1.2, 0.55)))


def owlet(c):
    drum(c, 1.0, NIGHT)
    for sx in (-1, 1):
        with c.at((sx * 0.42, 0.14, 0.24), pitch=math.pi / 2):
            turned(c, [(0.42, -0.06), (0.44, 0.08), (0.36, 0.14)], GOLD, 11)
        shut(c, sx * 0.42, 0.14, 0.36, 0.32, HAT, GOLD)
        bent(c, [(sx * 0.5, 0.75, -0.08), (sx * 0.72, 1.12, -0.12), (sx * 0.86, 1.5, -0.3)], [0.26, 0.16, 0.02], NIGHT, 5)
    bent(c, [(0, 0.05, 0.42), (0, -0.14, 0.66), (0, -0.4, 0.66)], [0.16, 0.12, 0.015], GOLD, 6)
    moss(c, 1.0, ((-0.2, -0.6, 0.42),))
    star(c, 0.16, 'glow_star', (0.34, 1.02, -0.32), rotation(0, -1.2, 0), 0.06)


def hound(c):
    drum(c, 1.2, RUST, IRON)
    for sx in (-1, 1):
        orb(c, 0.42, RUST, (sx * 0.4, -0.28, 0.45), 8, 5, (1, 0.8, 0.8))
        shut(c, sx * 0.55, 0.42, 0.3, 0.26, RUST, tilt=-sx * 0.3)
        bent(c, [(sx * 0.75, 0.85, -0.05), (sx * 1.16, 0.82, 0.04), (sx * 1.34, 0.3, 0.1), (sx * 1.26, 0.0, 0.12)], [0.2, 0.24, 0.2, 0.04], POST, 6)
    orb(c, 0.2, NIGHT, (0, -0.02, 0.62), 7, 4, (1.3, 0.8, 0.9))
    c.block((1.5, 0.3, 0.5), IRON, 0.08, 0.02, (0, -0.72, 0.5))
    for k in range(5):
        x = (k - 2) * 0.3
        c.slab([(-0.12, 0), (0.12, 0), (0, 0.42 if k in (0, 4) else 0.26)], 0.12, PALE, 0.03, None, (x, -0.62, 0.72))
    c.log((0.3, 1.1, -0.9), (0.36, 1.75, -1.0), 0.26, 0.3, NIGHT, 9)
    moss(c, 1.2, ((0.35, -0.5, 0.46), (-0.45, -1.1, 0.5)))


def toad(c):
    drum(c, 0.95, TOAD)
    for sx in (-1, 1):
        with c.at((sx * 0.5, 0.86, 0.02), pitch=-0.15):
            with c.at(pitch=math.pi / 2):
                turned(c, [(0.4, -0.34), (0.42, 0.1), (0.36, 0.16)], GOLD, 10)
            shut(c, 0, 0, 0.18, 0.33, TOAD)
    a = np.linspace(-1.15, 1.15, 9)
    c.tube([(math.sin(q) * 0.72, -0.12 - 0.26 * math.cos(q), 0.3 + 0.16 * math.cos(q)) for q in a], 0.05, NIGHT, 5, caps=True)
    moss(c, 0.95, ((0.0, -0.75, 0.4),))


NAPS = [(pig, 464.6, 9.4, 1.28), (whale, 471.2, 13.6, 1.42), (owlet, 477.4, 10.2, 1.25), (hound, 484.4, 13.6, 1.4), (toad, 491.0, 9.6, 1.3)]


def naps(b, c):
    r = random.Random(5)
    eye = LINE.at(478.0, -9.0)
    for make, s, u, size in NAPS:
        at = LINE.at(s, u)
        y = b.terrain.height(at[0], at[2])
        way = eye - at
        yaw = math.atan2(way[0], way[2])
        with c.at((at[0], y + 0.42 * size, at[2]), yaw=yaw, scale=size):
            with c.at(pitch=-0.3, roll=r.uniform(-0.16, 0.16)):
                make(c)
        for k in range(4):
            a = yaw + (k - 1.5) * 0.75 + r.uniform(-0.2, 0.2)
            q = size * r.uniform(1.5, 2.1)
            x, z = at[0] + math.sin(a) * q, at[2] + math.cos(a) * q
            pebble(c, r.uniform(0.18, 0.36), DARK if k % 3 else MOSS, (x, b.terrain.height(x, z) + 0.06, z), k)
        b.collider('box', (at[0], y + 0.7 * size, at[2]), half=(1.25 * size, 1.1 * size, 1.1 * size), yaw=yaw)
    s, u = 481.6, 6.2
    p = LINE.at(s, u)
    y = b.terrain.height(p[0], p[2])
    basis = upright(-LINE.side(s))
    yaw = math.atan2(basis[0, 2], basis[2, 2])
    with c.at((p[0], y, p[2]), basis=basis):
        for sx in (-1, 1):
            c.log((sx * 1.55, -0.6, 0), (sx * (1.62 + 0.05 * sx), 1.95 + 0.12 * sx, 0), 0.13, 0.1, POST, 7)
        c.slab([(-1.9, 0.75), (1.88, 0.82), (1.95, 1.72), (-1.86, 1.62)], 0.12, OLD, 0.04, None, (0, 0, 0.12))
        for sx in (-1, 1):
            orb(c, 0.05, GOLD, (sx * 1.58, 1.22, 0.22), 5, 3)
        lantern(c, (1.67, 2.05, 0), 0.9)
    b.lamp((p[0] - LINE.side(s)[0] * 0.9, y + 2.5, p[2] - LINE.side(s)[2] * 0.9), AMBER, 60, 0.3)
    b.lamp(LINE.at(s, 9.0, 3.6), AMBER, 130, 0.5)
    front = np.array([p[0], y + 1.24, p[2]]) - LINE.side(s) * 0.2
    b.text('THEY RAN A LOT.\nLET THEM NAP.||JÁ CORRERAM MUITO.\nDEIXA DORMIR.', front, yaw, size=0.33, color='#fff0d0', width=3.4, glow=0.6)
    b.collider('box', (p[0], y + 1.0, p[2]), half=(1.9, 1.1, 0.16), yaw=yaw)


def gem(c, at, r, m):
    x, y, z = at
    ring = [(x + math.cos(a) * r * 0.6, y, z + math.sin(a) * r * 0.6) for a in (0.4, 2.0, 3.5, 5.0)]
    for k in range(4):
        p, q = ring[k], ring[(k + 1) % 4]
        c.raw([p, q, (x, y + r, z), (x, y - r * 0.6, z)], [(1, 0, 2), (0, 1, 3)], m)


def heap(c, b, x, z, r, high, seed):
    q = random.Random(seed)
    y = b.terrain.height(x, z)
    turned(c, [(r * 1.05, -0.5), (r * 0.92, 0.12 * high), (r * 0.6, 0.55 * high), (r * 0.24, 0.92 * high), (0.03, high)], NIGHT, 10, (x, y, z))
    for k in range(7):
        t = (k + 0.5) / 7 * 0.9
        a = k * 2.4 + q.uniform(-0.3, 0.3)
        d = r * (1 - t) * 0.98
        at = (x + math.cos(a) * d, y + high * t * 0.98, z + math.sin(a) * d)
        pebble(c, q.uniform(0.24, 0.42), NIGHT if k % 3 else 'cloth_blue', at, seed + k, 0.9)
    for k in range(7):
        t = q.uniform(0.1, 0.85)
        a = q.uniform(0, TAU)
        d = r * (1 - t) * 1.06
        gem(c, (x + math.cos(a) * d, y + high * t + 0.12, z + math.sin(a) * d), q.uniform(0.1, 0.19), 'glow_star' if k % 3 else 'bulb_blue')
    return y


def coal(b, c):
    s, u = 501.0, 9.6
    p = LINE.at(s, u)
    y = b.terrain.height(p[0], p[2])
    basis = upright(-LINE.side(s))
    yaw = math.atan2(basis[0, 2], basis[2, 2])
    with c.at((p[0], y, p[2]), basis=basis):
        lean = 0.14
        for sx in (-1, 1):
            for sz in (-1, 1):
                c.beam((sx * 1.9, -0.8, sz * 1.3), (sx * 1.9 + lean, 2.55 + 0.3 * (sz > 0), sz * 1.3), 0.22, 0.22, POST, 0.04)
        for k in range(8):
            x = -1.75 + k * 0.5
            stick(c, (x, -0.4, -1.36), (x + lean, 2.6 + 0.1 * math.sin(k * 2.0), -1.36), 0.44, 0.08, PLANK if k % 3 else OLD)
        for sx in (-1, 1):
            for k in range(3):
                c.beam((sx * 1.98 + lean * 0.2 * k, 0.35 + k * 0.55, -1.3), (sx * 1.98 + lean * 0.2 * k, 0.4 + k * 0.55, 1.1 - 0.3 * k), 0.08, 0.46, OLD if k % 2 else PLANK, 0.0, tip=False)
        ridge = [(-2.4, 3.62, 0.0), (-0.8, 3.86, 0.0), (0.9, 3.74, 0.0), (2.6, 3.9, 0.0)]
        for z, out in ((1.95, 1), (-1.85, -1)):
            low = [(x0 * 1.02, 2.62 + 0.08 * math.sin(i * 2.2), z) for i, (x0, _, _) in enumerate(ridge)]
            mid = [((a[0] + q[0]) / 2, (a[1] + q[1]) / 2 - 0.16, z * 0.5) for a, q in zip(ridge, low)]
            cloth(c, [ridge, mid, low], HAT, (0, 1, out * 0.8))
            cloth(c, [[(x, yy - 0.12, zz) for x, yy, zz in low], [(x, yy - 0.12, zz) for x, yy, zz in ridge]], POST, (0, -1, 0))
            cloth(c, [low, [(x, yy - 0.12, zz) for x, yy, zz in low]], GOLD, (0, 0, out))
        for x, high in ((-2.4, 3.62), (2.6, 3.9)):
            sign = 1 if x > 0 else -1
            cloth(c, [[(x, high - 0.02, 0), (x, high - 0.02, 0)], [(x * 1.02, 2.5, 1.95), (x * 1.02, 2.5, -1.85)]], OLD, (sign, 0, 0))
        c.slab([(-1.25, 0), (1.28, 0.06), (1.24, 0.66), (-1.28, 0.58)], 0.1, POST, 0.03, None, (0.15, 1.86, 1.52))
        lantern(c, (1.62, 1.72, 1.55), 0.8)
        c.tube([(1.62, 2.44, 1.55), (1.62, 2.75, 1.5)], 0.02, NIGHT, 4)
        c.log((-1.2, 0.5, 1.7), (-1.75, 1.9, 1.25), 0.05, 0.05, 'wood_plain', 6)
        c.slab([(-0.2, 0), (0.2, 0), (0.22, 0.34), (0, 0.5), (-0.22, 0.34)], 0.05, IRON, 0.015, rotation(0, 2.6, 0.2), (-1.1, 0.42, 1.78))
    front = np.array([p[0], y + 2.18, p[2]]) + basis @ np.array([0.15, 0, 1.6])
    b.text('COAL.\nDO NOT LICK.||CARVÃO.\nNÃO LAMBER.', front, yaw, size=0.21, color='#fff0d0', width=2.2, glow=0.7)
    b.lamp(np.array([p[0], y + 1.9, p[2]]) + basis @ np.array([1.6, 0, 2.2]), AMBER, 70, 0.3)
    b.collider('box', (p[0], y + 1.5, p[2]), half=(2.1, 2.2, 1.5), yaw=yaw)
    for ds, du, r, high, seed in ((0.0, 0.3, 1.45, 1.15, 3), (-5.0, -1.2, 1.7, 1.5, 7), (5.6, -0.6, 1.9, 1.8, 11), (8.6, 1.4, 1.2, 0.95, 15)):
        q = LINE.at(s + ds, u + du)
        yy = heap(c, b, float(q[0]), float(q[2]), r, high, seed)
        if ds:
            b.collider('cylinder', (q[0], yy + high * 0.3, q[2]), radius=r * 0.72, height=high * 1.1)


def timber(c, b, span):
    r = random.Random(8)
    s0, s1 = span['a'], span['b']
    long = s1 - s0
    rail = lambda s: float(LINE.high(s))
    n = 13
    for i in range(n):
        s = s0 - 0.2 + (long + 0.4) * (i + 0.5) / n
        out0, out1 = 2.62 + r.uniform(-0.12, 0.42), 2.62 + r.uniform(-0.12, 0.42)
        a, z = LINE.at(s + r.uniform(-0.05, 0.05), -out0, -0.94), LINE.at(s + r.uniform(-0.05, 0.05), out1, -0.94 + r.uniform(-0.03, 0.03))
        stick(c, a, z, (long + 0.4) / n * 0.93, 0.13, (PLANK, OLD, PLANK, POST)[i % 4])
    for u in (-1.7, 0.0, 1.7):
        c.beam(LINE.at(s0 - 0.35, u, -1.26), LINE.at(s1 + 0.35, u, -1.26), 0.34, 0.46, POST, 0.05, tip=False)
    for side in (-1, 1):
        stick(c, LINE.at(s0 - 0.1, side * 2.08, -0.5), LINE.at(s1 + 0.1, side * 2.08, -0.5), 0.1, 0.72, OLD)
        top = []
        for k in range(5):
            s = lerp(s0 + 0.25, s1 - 0.25, k / 4)
            lean = r.uniform(-0.06, 0.06)
            a, z = LINE.at(s, side * 2.26, -1.0), LINE.at(s + lean, side * (2.3 + 0.05 * lean), 0.78 + r.uniform(-0.08, 0.14))
            stick(c, a, z, 0.17, 0.17, POST)
            top.append(z - np.array([0, 0.18, 0]))
        for k in range(4):
            c.tube(sag(top[k], top[k + 1], 0.16, 5), 0.045, 'rope', 4)
            c.tube(sag(top[k] - np.array([0, 0.42, 0]), top[k + 1] - np.array([0, 0.42, 0]), 0.1, 4), 0.035, 'rope', 3)
    feet = []
    for t in (0.17, 0.5, 0.83):
        s = lerp(s0, s1, t)
        high = rail(s) - 1.5
        low = min(float(ground(b, s, u)) for u in (-3.6, 0.0, 3.6)) - 0.6
        spread_ = 0.12 * (high - low)
        legs = []
        for side in (-1, 1):
            foot, head = LINE.at(s, side * (1.8 + spread_), level=float(ground(b, s, side * (1.8 + spread_))) - 0.5), LINE.at(s, side * 1.62, level=high)
            stick(c, foot, head, 0.36, 0.36, POST, 0.06)
            stick(c, foot + np.array([0, 0.1, 0]), foot + np.array([0, 0.95, 0]), 0.86, 0.86, DARK, 0.12)
            legs.append((foot, head))
        c.beam(LINE.at(s, -2.5, level=high + 0.02), LINE.at(s, 2.5, level=high + 0.02), 0.4, 0.4, PLANK, 0.05, tip=False)
        on = lambda leg, k: legs[leg][0] + (legs[leg][1] - legs[leg][0]) * k
        shift = LINE.way(s) * 0.22
        stick(c, on(0, 0.12) + shift, on(1, 0.52) + shift, 0.16, 0.24, OLD)
        stick(c, on(1, 0.12) - shift, on(0, 0.52) - shift, 0.16, 0.24, OLD)
        stick(c, on(0, 0.55) + shift, on(1, 0.95) + shift, 0.16, 0.24, PLANK)
        stick(c, on(1, 0.55) - shift, on(0, 0.95) - shift, 0.16, 0.24, PLANK)
        feet.append(legs)
        b.collider('box', LINE.at(s, 0, level=(low + high) / 2), half=(1.95 + spread_ * 0.6, (high - low) / 2, 0.3), yaw=LINE.yaw(s))
    for i in range(2):
        for side in (0, 1):
            (f0, h0), (f1, h1) = feet[i][side], feet[i + 1][side]
            out = LINE.side(lerp(s0, s1, 0.5)) * (0.24 if side else -0.24)
            stick(c, lerp(f0, h0, 0.2) + out, lerp(f1, h1, 0.62) + out, 0.15, 0.22, PLANK if i else OLD)
            stick(c, lerp(f1, h1, 0.5) + out, lerp(f0, h0, 0.94) + out, 0.15, 0.22, OLD if i else PLANK)
    for s, way in ((s0, 1), (s1, -1)):
        for row, reach in enumerate((1.15, 0.8, 0.52, 0.3, 0.46, 0.2)):
            level = rail(s) - 1.75 - row * 0.62
            for k, u in enumerate((-1.75, -0.62, 0.55, 1.7)):
                deep = max(0.12, reach + r.uniform(-0.22, 0.24))
                stick(c, LINE.at(s - way * 0.05, u, level=level), LINE.at(s + way * deep, u, level=level), 1.08, 0.58, (WALL, MILD, WALL, PALE)[(row + k) % 4], 0.07 if row < 2 else 0.0)
        for side in (-1, 1):
            c.block((0.66, 2.05, 0.6), PALE, 0.09, 0.03, LINE.at(s + way * 0.1, side * 2.24, 0.06), rotation(LINE.yaw(s)))
    mid = (s0 + s1) / 2
    for k in range(9):
        q = LINE.at(mid + r.uniform(-3.4, 3.4), r.choice((-1, 1)) * r.uniform(3.4, 6.2))
        y = float(b.terrain.height(q[0], q[2]))
        size = r.uniform(0.45, 1.0)
        turn = r.uniform(0, 3)
        way = np.array([math.cos(turn), r.uniform(-0.3, 0.3), math.sin(turn)]) * size * 0.62
        middle = np.array([q[0], y + size * 0.2, q[2]])
        stick(c, middle - way, middle + way, size, size * 0.8, (WALL, MILD, DARK)[k % 3], size * 0.12)
        if k % 2:
            orb(c, size * 0.42, MOSS, (q[0], y + size * 0.58, q[2]), 6, 3, (1.2, 0.4, 1))
    for side in (-1, 1):
        at = LINE.at(mid, side * 3.02, -1.98)
        basis = upright(LINE.side(mid) * side)
        yaw = math.atan2(basis[0, 2], basis[2, 2])
        with c.at(at, basis=basis, roll=0.0):
            c.slab([(-2.1, -0.52), (2.12, -0.46), (2.06, 0.56), (-2.14, 0.48)], 0.13, OLD, 0.04)
            for sx in (-1, 1):
                c.tube([(sx * 1.6, 0.44, 0), (sx * 1.62, 1.04, -0.32)], 0.04, 'rope', 5)
        front = at + LINE.side(mid) * side * 0.1
        b.text('TEMPORARY.\nSINCE FOREVER.||PROVISÓRIO.\nDESDE SEMPRE.', front, yaw, size=0.42, color='#fff0d0', width=4.0, glow=0.7)
        b.lamp(at + LINE.side(mid) * side * 1.6 + np.array([0, 0.9, 0]), AMBER, 90, 0.3)


def climb(c, b, s, side, seed):
    r = random.Random(seed)
    rail = float(LINE.high(s))
    for k in range(3):
        a0 = (k - 1) * 1.5 + r.uniform(-0.4, 0.4)
        a1 = (k - 1) * r.uniform(1.3, 2.0) + r.uniform(-0.3, 0.3)
        a2 = a1 + r.uniform(-0.9, 0.9)
        far, foot = LINE.at(s + a0 * 1.7, side * r.uniform(4.9, 6.2)), LINE.at(s + a0 * 0.8, side * 3.75)
        low = float(b.terrain.height(foot[0], foot[2]))
        height = rail - low
        path = [
            (*far[[0]], float(b.terrain.height(far[0], far[2])) - 0.35, *far[[2]]),
            LINE.at(s + a0 * 0.8, side * 3.75, level=low + 0.35),
            LINE.at(s + a0 * 0.35, side * 3.32, level=low + height * 0.22),
            LINE.at(s + a1 * 0.4, side * 2.95, level=low + height * 0.42),
            LINE.at(s + a1 * 0.85, side * 2.52, level=low + height * 0.62),
            LINE.at(s + a2, side * 2.5, level=low + height * 0.8),
            LINE.at(s + a2 * 1.12, side * 2.82, level=rail - 0.7),
            LINE.at(s + a2 * 1.3 + 0.3, side * 2.7, level=rail + 0.55)
        ]
        bent(c, path, [0.34, 0.5, 0.44, 0.38, 0.3, 0.22, 0.13, 0.03], 'bark', 6)
        if k != 1:
            q = LINE.at(s + a1 * 0.62, side * 2.72, level=low + height * 0.52)
            bent(c, [q, LINE.at(s + a1 * 1.35, side * 2.5, level=low + height * 0.63), LINE.at(s + a1 * 1.9, side * 2.42, level=low + height * 0.8)], [0.2, 0.14, 0.02], 'bark', 5)
    for k in range(3):
        q = LINE.at(s + (k - 1) * 1.6, side * r.uniform(3.4, 4.4))
        orb(c, r.uniform(0.4, 0.7), MOSS, (q[0], float(b.terrain.height(q[0], q[2])) + 0.1, q[2]), 7, 3, (1.2, 0.5, 1.0))


def mend(b, span):
    c = Clay('remendo', 30)
    timber(c, b, span)
    log(f'remendo: {c.triangles()} triangulos')
    b.add(c.object(), slice=0)


def build(b):
    c = Clay('grou', 31)
    p = LINE.at(TENDER, 4.5)
    y = float(b.terrain.height(p[0], p[2]))
    rail = float(LINE.high(TENDER)) - y
    yaw = math.atan2(-LINE.side(TENDER)[0], -LINE.side(TENDER)[2])
    with c.at((p[0], y, p[2]), yaw=yaw):
        heron(c, rail)
    b.collider('cylinder', (p[0], y + 2.2, p[2]), radius=0.8, height=5.2)
    b.lamp(LINE.at(TENDER, 2.6, 3.4), '#9fd8ff', 60, 0.3)
    naps(b, c)
    coal(b, c)
    log(f'patio: {c.triangles()} triangulos')
    b.add(c.object(), slice=0)
    c = Clay('raizes', 32)
    for k, s in enumerate((372.8, 402.75)):
        for side in (-1, 1):
            climb(c, b, s, side, 40 + k * 7 + side)
    log(f'raizes: {c.triangles()} triangulos')
    b.add(c.object(), slice=0)
