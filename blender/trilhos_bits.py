from trilhos_form import *

AMBER = '#ffb95a'


def star(c, r, m=GOLD, at=(0, 0, 0), basis=None, thick=0.08, points=5, inner=0.45, spin=0.0):
    shape = []
    for k in range(points * 2):
        a = math.pi / 2 + spin + k * math.pi / points
        q = r if k % 2 == 0 else r * inner
        shape.append((math.cos(a) * q, math.sin(a) * q))
    c.slab(shape, thick, m, thick * 0.3, basis, at, back=False)


def feather_shape(size):
    return [(p * size, q * size) for p, q in ((-0.5, 0.45), (0.5, 0.45), (0.52, 0.0), (0.34, -0.42), (0, -0.62), (-0.34, -0.42), (-0.52, 0.0))]


def hat(c, r, h, at=(0, 0, 0), lean=0.0, sides=9, m=HAT, brim=1.32, flop=0.36, ball=0.17):
    x, z = math.cos(lean), math.sin(lean)
    o = np.asarray(at, float)
    turned(c, [(r * 1.0, -0.02 * h), (r * brim, 0.0), (r * brim * 1.02, 0.03 * h), (r * 1.02, 0.09 * h)], m, sides, o)
    path = [(0, 0.07), (0.01, 0.3), (0.05, 0.55), (flop * 0.42, 0.78), (flop * 0.95, 0.88), (flop * 1.35, 0.8)]
    points = [o + np.array([x * a * h, y * h, z * a * h]) for a, y in path]
    bent(c, points, [r * k for k in (1.0, 0.76, 0.5, 0.32, 0.18, 0.07)], m, sides)
    turned(c, [(r * 1.03, 0.085 * h), (r * 1.05, 0.1 * h), (r * 0.99, 0.15 * h), (r * 0.96, 0.155 * h)], GOLD, sides, o)
    if ball:
        orb(c, r * ball, GOLD, points[-1] - np.array([0, r * ball * 0.8, 0]), 6, 4)
    return points[-1]


def lantern(c, at=(0, 0, 0), size=1.0, m=NIGHT, glow='bulb_warm', sides=6):
    o = np.asarray(at, float)
    k = size
    turned(c, [(0.1 * k, 0), (0.24 * k, 0.05 * k), (0.24 * k, 0.11 * k), (0.17 * k, 0.13 * k)], m, sides, o)
    turned(c, [(0.15 * k, 0.12 * k), (0.21 * k, 0.24 * k), (0.21 * k, 0.4 * k), (0.15 * k, 0.52 * k)], glow, sides, o)
    turned(c, [(0.29 * k, 0.49 * k), (0.31 * k, 0.53 * k), (0.12 * k, 0.72 * k), (0.03 * k, 0.86 * k)], m, sides, o)
    orb(c, 0.05 * k, GOLD, o + np.array([0, 0.9 * k, 0]), 5, 3)


def turret(c, r=0.62, foot=-2.5, top=1.3, sides=8):
    turned(c, [(0.16, foot), (0.3, foot + 0.14), (0.34, foot + 0.4), (r * 0.98, foot + 1.3), (r, foot + 1.5)], PALE, sides)
    turned(c, [(r, foot + 1.5), (r, top - 0.3)], WALL, sides)
    turned(c, [(r, top - 0.34), (r * 1.2, top - 0.14), (r * 1.2, top + 0.02), (r * 0.7, top + 0.04)], PALE, sides, cap=True)


def protos(b):
    c = Clay('torre', 1)
    turret(c)
    hat(c, 0.66, 2.7, (0, 1.34, 0), 0.0, 8)
    b.proto('torre', c.object(), slice=0)
    c = Clay('candeia', 2)
    turret(c)
    lantern(c, (0, 1.32, 0), 1.75)
    b.proto('candeia', c.object(), slice=0)
    c = Clay('pendente', 3)
    c.tube([(0, 0.2, 0), (0, -0.95, 0)], 0.028, NIGHT, 4)
    turned(c, [(0.05, -1.0), (0.12, -0.96), (0.05, -0.9)], GOLD, 5)
    lantern(c, (0, -2.05, 0), 1.25)
    b.proto('pendente', c.object(), slice=0)
    for name, wide, tall, strands, seed in (('cipo', 3.4, 4.2, 8, 3), ('ramo', 2.2, 2.2, 5, 9)):
        c = Clay(name, seed)
        vine(c, wide, tall, strands, seed)
        b.proto(name, c.object(), slice=0, reach=260)
    c = Clay('guarda', 5)
    guard(c)
    b.proto('guarda', c.object(), [{'shape': 'cylinder', 'at': (0, 1.3, 0), 'radius': 0.5, 'height': 3.4}], slice=0)
    c = Clay('braco', 6)
    with c.at((0, 1.35, 0), pitch=1.16):
        boom(c)
    b.proto('braco', c.object(), slice=0)
    c = Clay('sinal', 4)
    turned(c, [(0.3, -0.5), (0.28, 0.2), (0.16, 0.34), (0.09, 0.5), (0.08, 3.3)], NIGHT, 7)
    head(c, (0, 3.75, 0.02), 'bulb_green')
    b.proto('sinal', c.object(), slice=0)


def vine(c, wide, tall, strands, seed):
    r = random.Random(seed)
    for k in range(strands):
        x = (k + 0.5) / strands * wide - wide / 2 + r.uniform(-0.15, 0.15)
        long = tall * (0.45 + 0.55 * math.sin((k + 0.5) / strands * math.pi)) * r.uniform(0.6, 1.1)
        n = max(3, int(long / 0.42))
        left, ridge, right = [], [], []
        for i in range(n + 1):
            t = i / n
            w = (0.34 if i % 2 else 0.16) * (1 - 0.65 * t) * r.uniform(0.85, 1.2) + (0.02 if i < n else -0.0)
            y = 0.16 - t * long
            sway = 0.12 * math.sin(t * 4 + k)
            z = 0.1 + 0.05 * (k % 2) + 0.1 * math.sin(min(1, t * 3) * math.pi / 2)
            left.append((x + sway - w, y - 0.08, z - 0.04))
            ridge.append((x + sway, y, z + 0.12 * (1 - 0.5 * t)))
            right.append((x + sway + w, y - 0.08, z - 0.04))
        cloth(c, [left, ridge, right], LEAF if k % 3 else MOSS, (0, 0, 1), dark=0.1 * (k % 2))


def boom(c, long=7.0):
    n = 7
    for i in range(n):
        a, z = i / n, (i + 1) / n
        w = lambda t: lerp(0.3, 0.16, t)
        rings = [[(x * w(t), y * w(t) * 1.25 + 0.1 * math.sin(t * math.pi), -t * long) for x, y in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5))] for t in (a, z)]
        loop_cloth(c, rings, 'cloth_red' if i % 2 else 'cloth_white')
    c.block((0.62, 0.62, 0.9), DARK, 0.08, 0, (0, 0, 0.62))
    lantern(c, (0, -0.62, -long + 0.12), 0.62, NIGHT, 'bulb_red')


def guard(c):
    turned(c, [(0.62, -0.7), (0.58, 0.28), (0.44, 0.42)], DARK, 8)
    turned(c, [(0.36, 0.38), (0.3, 1.7), (0.42, 1.86), (0.42, 2.02)], PALE, 8, cap=True)
    with c.at((0, 2.62, 0.05)):
        head(c, (0, 0, 0), 'bulb_red')
    turned(c, [(0.03, 3.42), (0.05, 3.72)], NIGHT, 5)
    turned(c, [(0.3, 3.68), (0.27, 3.76), (0.17, 3.9), (0.12, 4.04), (0.03, 4.1)], GOLD, 9)


def head(c, at, glow):
    with c.at(at):
        shape = [(-0.42, -0.62), (0.42, -0.62), (0.5, -0.3), (0.5, 0.42), (0.56, 0.86), (0.22, 0.6), (-0.22, 0.6), (-0.56, 0.86), (-0.5, 0.42), (-0.5, -0.3)]
        c.slab(shape, 0.34, NIGHT, 0.05)
        for x in (-0.22, 0.22):
            with c.at((x, 0.2, 0.17), pitch=math.pi / 2):
                turned(c, [(0.24, 0), (0.24, 0.07), (0.19, 0.09)], GOLD, 9)
                turned(c, [(0.19, 0.05), (0.12, 0.12), (0.02, 0.14)], glow, 8)
        c.slab([(-0.1, 0.02), (0.1, 0.02), (0, -0.26)], 0.16, GOLD, 0.03, None, (0, 0, 0.2))


def window(c, w, h, at, basis, glow='window_warm', rim=PALE, n=3):
    curve = pointed(w / 2, h * 0.55, 0.45, n) + np.array([0, h * 0.45])
    shape = np.concatenate([[(-w / 2, 0)], curve, [(w / 2, 0)]])
    big = np.concatenate([[(-w / 2 - 0.16, -0.14)], grown(curve, 0.17), [(w / 2 + 0.16, -0.14)]])
    with c.at(at, basis=basis):
        flat = [(x, y, 0.03) for x, y in shape] + [(-w / 2, 0, 0.03)]
        middle = np.array([[(0, h * 0.4, 0.03)] * len(flat), flat])
        cloth(c, middle, glow, (0, 0, 1))
        near = np.array([[(x, y, 0.02) for x, y in shape], [(x, y, 0.13) for x, y in shape * 0.5 + big * 0.5], [(x, y, -0.05) for x, y in big]])
        cloth(c, near, rim, (0, 0, 1))
        c.block((w + 0.5, 0.18, 0.34), rim, 0.04, 0, (0, -0.16, 0.08))


def facing(out):
    z = unit(np.array([out[0], 0, out[2]]))
    y = np.array([0, 1.0, 0])
    return np.stack([np.cross(y, z), y, z], 1)


def tower(c, at, r, low, top, tall, lean=0.0, sides=10, looks=(), stars=True, foot=True):
    o = np.array([at[0], 0, at[2]])
    if foot:
        turned(c, [(r + 0.5, low - 1.2), (r + 0.46, low + 0.5), (r + 0.3, low + 0.8)], DARK, sides, o)
        turned(c, [(r + 0.32, low + 0.78), (r + 0.02, low + 0.98)], MOSS, sides, o)
    n = max(2, int((top - low) / 2.6) + 1)
    turned(c, [(r + 0.03 * (top - y), y) for y in np.linspace(low - 1.0, top - 0.9, n)], WALL, sides, o)
    turned(c, [(r, top - 0.95), (r + 0.3, top - 0.55), (r + 0.3, top - 0.05), (r * 0.8, top)], PALE, sides, o)
    tip = hat(c, r + 0.12, tall, (at[0], top - 0.04, at[2]), lean, sides)
    for y, out, w, h in looks:
        z = unit(np.array([out[0], 0, out[2]]))
        window(c, w, h, o + z * (r * math.cos(math.pi / sides) + 0.03 * (top - y) + 0.02) + np.array([0, y, 0]), facing(z))
    if stars:
        for k in range(4):
            a = lean + math.pi + (k - 1.5) * 1.05
            h = (0.3, 0.42, 0.26, 0.48)[k]
            q = (r + 0.12) * (1.0 - (h - 0.07) * 1.02) * 1.0
            z = np.array([math.cos(a), 0.32, math.sin(a)])
            basis = np.stack([unit(np.cross((0, 1, 0), z)), unit(np.cross(z, np.cross((0, 1, 0), z))), unit(z)], 1)
            star(c, 0.2 * r + 0.06, GOLD, np.array([at[0] + math.cos(a) * q, top + h * tall, at[2] + math.sin(a) * q]), basis, 0.07, spin=k)
    return tip
