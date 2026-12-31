import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trilhos_form import *
from trilhos_bits import star, feather_shape
import happenings_clay as soft
import shores_gear as gear

NAVY, DEEP, SKY, PALE_BLUE = '#2b3f9a', '#1d2c66', '#5574dc', '#c9d5ff'
BRASS, COPPER, CREAM, INK = '#f2b84e', '#e08a4c', '#fff0c8', '#141b45'
PLUM, TEAL, VIOLET, ROSE = '#6b4a7c', '#1f7f8c', '#8f74ec', '#ff86a8'
BARK, CUT, STEEL = '#7a5488', '#ffd9a6', '#b9c6f2'
AMBER, TINT = '#ffb95a', '#ff00ff'
SEAT, SIGNAL = '#3a2350', '#ff4f5e'


def flat(c, outline, m, origin, basis):
    p = np.asarray(outline, float)
    area = 0.5 * float(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]))
    if area < 0:
        p = p[::-1]
    b, o = np.asarray(basis, float), np.asarray(origin, float)
    v = o + p[:, :1] * b[:, 0] + p[:, 1:2] * b[:, 1]
    faces = []
    for tri in tessellate_polygon([[Vector((x, y, 0)) for x, y in p]]):
        a, q, r = (p[i] for i in tri)
        cross = (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0])
        if abs(cross) > 1e-9:
            faces.append(tuple(tri) if cross > 0 else tuple(reversed(tri)))
    c.raw(v, faces, m)


def beside(sx):
    return np.array([[0, 0, sx], [0, 1, 0], [-sx, 0, 0]], float)


def flank(sx):
    return np.array([[0, 0, sx], [0, 1, 0], [1, 0, 0]], float)


def along(c, profile, m, sides=16, at=(0, 0, 0), cap=False, start=0.0):
    with c.at(at, pitch=math.pi / 2):
        turned(c, profile, m, sides, start=start, cap=cap)


def blade(c, root, angle, long, wide, m, tip, basis, lift):
    shape = np.array([(0.0, -0.32), (0.3, -0.5), (0.72, -0.46), (0.93, -0.24), (1.0, 0.04), (0.9, 0.3), (0.62, 0.46), (0.25, 0.44), (0.0, 0.3)]) * (long, wide)
    k = 6
    ca, sa = math.cos(angle), math.sin(angle)
    turn = np.array([[ca, -sa], [sa, ca]])
    points = shape @ turn.T + root
    ridge = np.array([[0.02, 0], [0.55, 0.0], [0.97, 0.03]]) * (long, wide) @ turn.T + root
    b = np.asarray(basis, float)
    place = lambda q, h: b[:, 0] * q[0] + b[:, 1] * q[1] + b[:, 2] * h
    edge = [place(q, lift) for q in points]
    top = [place(q, lift + 0.07) for q in ridge]
    pairs = [(0, 0), (1, 0), (2, 1), (3, 2), (4, 2), (5, 2), (6, 1), (7, 1), (8, 0)]
    for (i, r), (j, q) in zip(pairs, pairs[1:]):
        colour = tip if min(i, j) >= 2 and max(i, j) <= k else m
        if r == q:
            fan3(c, [edge[i], edge[j], top[r]], colour, b[:, 2])
        else:
            cloth(c, [[edge[i], edge[j]], [top[r], top[q]]], colour, b[:, 2])


def fan3(c, points, m, out):
    p = np.asarray(points, float)
    n = np.cross(p[1] - p[0], p[2] - p[0])
    c.raw(p, [(0, 1, 2) if n @ np.asarray(out) > 0 else (0, 2, 1)], m)


def wing(name, sx):
    c = Clay(name, 11)
    b = flank(sx)
    for k in range(8):
        t = k / 7
        blade(c, (0.12, -0.02 - 0.05 * k), lerp(0.1, -1.2, t), lerp(3.15, 1.0, t ** 0.8), lerp(0.46, 0.56, t), NAVY if k % 2 else DEEP, BRASS, b, 0.02 * (k % 2))
    for k in range(6):
        t = k / 5
        blade(c, (0.06, 0.02 - 0.05 * k), lerp(0.02, -1.15, t), lerp(2.15, 0.78, t ** 0.8), 0.46, SKY, VIOLET, b, 0.1 + 0.02 * (k % 2))
    for k in range(4):
        t = k / 3
        blade(c, (0.0, 0.03 - 0.05 * k), lerp(-0.05, -1.1, t), lerp(1.3, 0.6, t), 0.44, PALE_BLUE, CREAM, b, 0.18 + 0.02 * (k % 2))
    with c.at((sx * 0.2, 0, 0), roll=-sx * math.pi / 2):
        turned(c, [(0.36, -0.1), (0.36, 0.04), (0.26, 0.12), (0.02, 0.15)], BRASS, 10)
    return c


def wheel(c, x, r, sides, spokes, rim, web):
    s = 1 if x > 0 else -1
    with c.at((x, 0, 0), roll=-s * math.pi / 2):
        turned(c, [(r * 0.8, -0.05), (r * 0.8, 0.08), (r, 0.08), (r, -0.05), (r * 1.07, -0.06), (r * 1.07, -0.12)], rim, sides)
        turned(c, [(r * 0.3, -0.02), (r * 0.26, 0.13), (r * 0.02, 0.15)], BRASS, 7)
        for k in range(spokes):
            a = TAU * k / spokes
            d, q = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
            for up in (0.05, -0.05):
                cloth(c, [[d * r * 0.2 - q * r * 0.12 + (0, up, 0), d * r * 0.82 - q * r * 0.07 + (0, up, 0)], [d * r * 0.2 + q * r * 0.12 + (0, up, 0), d * r * 0.82 + q * r * 0.07 + (0, up, 0)]], web, (0, up, 0))


def drive():
    c = Clay('drive', 21)
    for sx in (-1, 1):
        wheel(c, sx * 0.84, 0.82, 16, 8, STEEL, COPPER)
        a = 0.0 if sx > 0 else math.pi / 2
        pin = np.array([sx * 1.02, math.sin(a) * 0.4, math.cos(a) * 0.4])
        with c.at(pin, roll=-sx * math.pi / 2):
            turned(c, [(0.12, -0.12), (0.12, 0.14), (0.02, 0.16)], STEEL, 7)
    c.tube([(-0.8, 0, 0), (0.8, 0, 0)], 0.1, INK, 6)
    return c


def small():
    c = Clay('small', 22)
    for sx in (-1, 1):
        with c.at((sx * 0.82, 0, 0), roll=-sx * math.pi / 2):
            turned(c, [(0.45, -0.12), (0.42, -0.05), (0.42, 0.07), (0.3, 0.07), (0.12, 0.02), (0.1, 0.12), (0.01, 0.13)], STEEL, 10)
            for k in range(4):
                a = TAU * k / 4
                d, q = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
                cloth(c, [[d * 0.17 - q * 0.05 + (0, 0.07, 0), d * 0.29 - q * 0.075 + (0, 0.085, 0)], [d * 0.17 + q * 0.05 + (0, 0.07, 0), d * 0.29 + q * 0.075 + (0, 0.085, 0)]], INK, (0, 1, 0))
    c.tube([(-0.8, 0, 0), (0.8, 0, 0)], 0.07, INK, 5)
    return c


def rod(name, long, m=STEEL):
    c = Clay(name, 23)
    c.path_beam([(0, 0, -long / 2), (0, 0, -long / 6), (0, 0, long / 6), (0, 0, long / 2)], 0.09, 0.17, m, 0.03, width_at=lambda t: (1, 1.25 - 0.35 * math.sin(math.pi * t)))
    for z in (-long / 2, long / 2):
        for sx in (-1, 1):
            with c.at((sx * 0.05, 0, z), roll=-sx * math.pi / 2):
                turned(c, [(0.17, -0.05), (0.17, 0.03), (0.07, 0.05), (0.01, 0.06)], BRASS, 8)
    return c


def scale_row(c, y, z, count, wide, size, colours, tilt=0.25):
    for k in range(count):
        x = (k - (count - 1) / 2) * wide / max(1, count - 1)
        with c.at((x, y, z), yaw=math.pi, pitch=tilt):
            c.slab(feather_shape(size), 0.09, colours[k % len(colours)], 0.03, back=False)


FACE = -3.42
EYE = (0.63, 2.62, FACE - 0.05)


def engine():
    c = Clay('engine', 31)
    c.block((1.5, 0.36, 7.5), INK, 0.06, 0, (0, 0.98, 0.15))
    along(c, [(1.1, -2.6), (1.2, -2.5), (1.22, 1.4)], NAVY, 18, (0, 2.24, 0))
    for z in (-1.75, -0.7, 0.35):
        along(c, [(1.22, z - 0.08), (1.28, z - 0.05), (1.28, z + 0.05), (1.22, z + 0.08)], BRASS, 18, (0, 2.24, 0))
    along(c, [(0.02, FACE - 0.02), (1.0, FACE), (1.28, FACE + 0.12), (1.44, FACE + 0.42), (1.45, FACE + 0.95), (1.3, FACE + 1.25), (1.18, FACE + 1.3)], NAVY, 20, (0, 2.36, 0))
    for sx in (-1, 1):
        ex, ey, ez = sx * EYE[0], EYE[1], EYE[2]
        for k in range(11):
            a = TAU * (k + 0.5) / 11
            with c.at((ex + math.cos(a) * 0.66, ey + math.sin(a) * 0.66, FACE - 0.04), yaw=math.pi, roll=-a - math.pi / 2):
                c.slab(feather_shape(0.36), 0.07, PALE_BLUE if k % 2 else SKY, 0.025, back=False)
        with c.at((ex, ey, ez), pitch=-math.pi / 2):
            turned(c, [(0.6, -0.04), (0.63, 0.1), (0.6, 0.2), (0.53, 0.22), (0.5, 0.1)], BRASS, 18)
        brow = [(sx * 0.1, 2.62, FACE - 0.42), (sx * 0.36, 3.0, FACE - 0.46), (sx * 0.82, 3.33, FACE - 0.34), (sx * 1.34, 3.66, FACE + 0.1)]
        c.path_beam(brow, 0.3, 0.2, PALE_BLUE, 0.05, up=(0, 0, 1), width_at=lambda t: (0.75 + 0.5 * math.sin(math.pi * t) - 0.55 * t * t, 1.0 - 0.45 * t))
        for k, (dx, dz, tall, r, m) in enumerate(((0.0, 0.0, 1.0, 0.33, NAVY), (-0.16, -0.2, 0.74, 0.22, SKY), (0.05, 0.3, 0.72, 0.24, DEEP))):
            foot = np.array([sx * (0.86 + dx), 3.34, FACE + 0.55 + dz])
            bent(c, [foot, foot + (sx * 0.1, 0.42 * tall, -0.02), foot + (sx * 0.3, 0.8 * tall, 0.06), foot + (sx * 0.58, 1.12 * tall, 0.22)], [r, r * 0.86, r * 0.52, 0.03], m, 7)
        for k in range(3):
            x = sx * (0.72 + (k - 1) * 0.2)
            bent(c, [(x, 1.3, FACE - 0.12), (x + sx * (k - 1) * 0.03, 1.34, FACE - 0.42), (x + sx * (k - 1) * 0.05, 1.16, FACE - 0.62), (x + sx * (k - 1) * 0.05, 0.9, FACE - 0.6)], [0.1, 0.1, 0.085, 0.015], BRASS, 6)
        c.block((0.4, 0.12, 5.0), DEEP, 0.03, 0, (sx * 1.27, 1.5, -0.1))
        c.block((0.07, 0.16, 5.04), BRASS, 0.02, 0, (sx * 1.48, 1.5, -0.1))
        with c.at((sx * 1.2, 0.86, -2.25), pitch=math.pi / 2):
            turned(c, [(0.02, -0.56), (0.24, -0.52), (0.33, -0.46), (0.33, 0.42), (0.24, 0.5), (0.02, 0.54)], NAVY, 10)
            for z in (-0.42, 0.38):
                turned(c, [(0.34, z - 0.05), (0.37, z), (0.34, z + 0.05)], BRASS, 10)
        c.beam((sx * 1.2, 0.86, -1.8), (sx * 1.2, 0.86, -0.1), 0.07, 0.07, STEEL, 0.02)
    beak = [(0, 2.72, FACE - 0.1), (0, 2.5, FACE - 0.46), (0, 2.18, FACE - 0.63), (0, 1.86, FACE - 0.6), (0, 1.66, FACE - 0.5)]
    bent(c, beak, [0.3, 0.29, 0.23, 0.13, 0.02], BRASS, 9)
    c.block((2.9, 0.42, 0.42), DEEP, 0.07, 0, (0, 1.06, FACE - 0.02))
    c.block((2.96, 0.1, 0.48), BRASS, 0.03, 0, (0, 1.3, FACE - 0.02))
    scale_row(c, 0.56, FACE - 0.34, 7, 2.5, 0.52, (NAVY, SKY), 0.2)
    scale_row(c, 0.84, FACE - 0.27, 6, 2.15, 0.48, (SKY, PALE_BLUE), 0.2)
    funnel = [(0, 3.36, -2.0), (0, 3.7, -2.0), (0, 3.98, -1.96), (0, 4.2, -1.8), (0, 4.33, -1.55)]
    bent(c, funnel, [0.42, 0.29, 0.27, 0.32, 0.44], NAVY, 12)
    bent(c, [(0, 4.26, -1.7), (0, 4.32, -1.57), (0, 4.36, -1.48)], [0.42, 0.5, 0.44], BRASS, 12)
    flat(c, [(math.cos(a) * 0.43, math.sin(a) * 0.43) for a in np.linspace(0, TAU, 12, endpoint=False)], INK, (0, 4.35, -1.5), np.stack([(1, 0, 0), unit((0, 0.86, -0.5)), unit((0, 0.5, 0.86))], 1))
    turned(c, [(0.62, 3.26), (0.52, 3.42), (0.47, 3.64), (0.32, 3.86), (0.05, 3.96)], BRASS, 12, (0, 0, -0.35))
    turned(c, [(0.3, 3.3), (0.3, 3.5), (0.12, 3.56)], DEEP, 8, (0, 0, 0.75))
    for k, tall in enumerate((0.42, 0.6, 0.48)):
        turned(c, [(0.055, 3.5), (0.055, 3.5 + tall), (0.085, 3.52 + tall), (0.085, 3.6 + tall), (0.02, 3.62 + tall)], BRASS, 6, ((k - 1) * 0.15, 0, 0.75))
    cab(c)
    return c


def cab(c):
    z0, z1, w = 1.35, 3.85, 1.42
    c.block((2.86, 0.16, z1 - z0 + 0.1), DEEP, 0.04, 0, (0, 1.24, (z0 + z1) / 2))
    for sx in (-1, 1):
        c.block((0.12, 0.98, z1 - z0), NAVY, 0.04, 0, (sx * w, 1.76, (z0 + z1) / 2))
        c.block((0.17, 0.09, z1 - z0 + 0.06), BRASS, 0.03, 0, (sx * w, 2.28, (z0 + z1) / 2))
        star(c, 0.3, BRASS, (sx * (w + 0.08), 1.76, (z0 + z1) / 2), beside(sx), 0.05)
        for z in (z0 + 0.08, z1 - 0.08):
            c.block((0.13, 1.3, 0.16), NAVY, 0.03, 0, (sx * w, 2.86, z))
    c.block((2.8, 1.1, 0.12), NAVY, 0.04, 0, (0, 1.8, z0))
    for sx in (-1, 1):
        c.block((0.5, 1.2, 0.1), NAVY, 0.03, 0, (sx * 1.16, 2.86, z0))
    xs = np.linspace(-1, 1, 9)
    zs = np.array([z0 - 0.42, z0 - 0.05, (z0 + z1) / 2, z1 - 0.1, z1 + 0.24])
    lift = np.array([0.1, 0.0, 0.0, 0.03, 0.16])
    top = np.stack([np.stack([xs * 1.53, 3.46 + 0.62 * (1 - np.abs(xs) ** 2.2) + q + 0.1 * np.abs(xs) ** 6, np.full(9, z)], 1) for z, q in zip(zs, lift)])
    cloth(c, top, TEAL, (0, 1, 0))
    cloth(c, top - (0, 0.12, 0), DEEP, (0, -1, 0))
    for i, way in ((0, -1), (-1, 1)):
        cloth(c, [top[i] + (0, 0.02, 0.0), top[i] - (0, 0.14, 0)], BRASS, (0, 0, way))
    for j, way in ((0, -1), (-1, 1)):
        cloth(c, [top[:, j] + (0, 0.02, 0), top[:, j] - (0, 0.14, 0)], BRASS, (way, 0, 0))


def driver():
    c = Clay('driver', 41)
    turned(c, [(0.36, 0.0), (0.42, 0.3), (0.36, 0.68), (0.2, 0.86)], '#3b57c4', 9)
    turned(c, [(0.24, 0.8), (0.3, 0.9), (0.22, 1.0)], ROSE, 9)
    orb(c, 0.31, '#f2b48c', (0, 1.24, 0), 10, 6)
    turned(c, [(0.33, 1.33), (0.35, 1.42), (0.38, 1.56), (0.2, 1.64), (0.02, 1.65)], DEEP, 10)
    c.block((0.42, 0.05, 0.3), BRASS, 0.02, 0, (0, 1.38, -0.28))
    orb(c, 0.07, '#e8946c', (0, 1.2, -0.31), 6, 4)
    for sx in (-1, 1):
        orb(c, 0.035, INK, (sx * 0.12, 1.28, -0.28), 5, 3)
    bent(c, [(-0.2, 1.1, -0.27), (0, 1.13, -0.33), (0.2, 1.1, -0.27)], [0.05, 0.08, 0.05], '#fff6ee', 6)
    bent(c, [(-0.36, 0.7, 0), (-0.52, 0.45, -0.12), (-0.4, 0.3, -0.36)], [0.12, 0.11, 0.09], '#3b57c4', 6)
    orb(c, 0.11, '#fff6ee', (-0.38, 0.3, -0.42), 6, 4)
    return c


def arm():
    c = Clay('arm', 42)
    bent(c, [(0, 0, 0), (0.05, 0.26, 0), (0.02, 0.52, 0)], [0.12, 0.11, 0.09], '#3b57c4', 6)
    orb(c, 0.14, '#fff6ee', (0.0, 0.64, 0), 7, 5)
    for k in range(3):
        a = (k - 1) * 0.4
        bent(c, [(0, 0.68, 0), (math.sin(a) * 0.2, 0.7 + math.cos(a) * 0.2, 0)], [0.05, 0.035], '#fff6ee', 5, cap=True)
    return c


def lens():
    c = Clay('lens', 43)
    with c.at(pitch=-math.pi / 2):
        turned(c, [(0.53, 0.02), (0.5, 0.12), (0.36, 0.23), (0.18, 0.28), (0.01, 0.29)], AMBER, 16)
    return c


def pupil():
    c = Clay('pupil', 44)
    with c.at(pitch=-math.pi / 2):
        turned(c, [(0.24, -0.05), (0.23, 0.03), (0.01, 0.05)], INK, 12)
    orb(c, 0.075, '#ffffff', (0.09, 0.1, -0.05), 6, 4)
    return c


def lid(name, m, low=False):
    c = Clay(name, 45)
    r = 0.61
    lat = np.linspace(-math.pi / 2, math.pi / 2, 9)
    lon = np.linspace(-0.06, math.pi / 2 + 0.05, 5)
    s = -1 if low else 1
    grid = np.array([[(math.sin(a) * r, s * math.cos(a) * math.sin(b) * r, -math.cos(a) * math.cos(b) * r * 0.86) for a in lat] for b in lon])
    cloth(c, grid, m, grid)
    edge = grid[0]
    cloth(c, [edge, edge * 0.86], BRASS, np.tile([0, -s, -0.2], (len(lat), 1))[None].repeat(2, 0))
    return c


def tender():
    c = Clay('tender', 51)
    c.block((1.6, 0.34, 4.2), INK, 0.05, 0, (0, 0.95, 0))
    c.block((2.84, 1.0, 4.0), NAVY, 0.1, 0, (0, 1.62, 0))
    for y in (1.2, 2.14):
        c.block((2.94, 0.11, 4.1), BRASS, 0.03, 0, (0, y, 0))
    for sx in (-1, 1):
        for k in range(3):
            blade(c, (-1.35 + k * 0.95, 1.72), -0.12, 1.15, 0.6, SKY if k % 2 else VIOLET, BRASS, flank(sx), 1.43)
        bogie(c, sx, 0.0, 0.95)
    r = random.Random(5)
    for row, count in enumerate((6, 5, 3)):
        for k in range(count):
            x = (k - (count - 1) / 2) * 0.43
            y = 2.36 + row * 0.36
            q = r.uniform(0.19, 0.225)
            z = r.uniform(-0.1, 0.1)
            c.log((x, y, -1.7 + z), (x, y, 1.7 + z), q, q, BARK, 7, cap_m=CUT, lip=0)
    for z in (-1.92, 1.92):
        c.block((2.5, 0.7, 0.12), PLUM, 0.03, 0, (0, 2.5, z))
    return c


def bogie(c, sx, z, gap, m=INK):
    c.block((0.14, 0.26, gap * 2 + 0.7), m, 0.05, 0, (sx * 1.04, 0.52, z))
    for k in (-1, 1):
        with c.at((sx * 1.12, 0.45, z + gap * k), roll=-sx * math.pi / 2):
            turned(c, [(0.17, -0.04), (0.15, 0.06), (0.02, 0.09)], BRASS, 7)


def cat():
    c = Clay('cat', 52)
    fur, belly = '#a98ee6', '#fff0e2'
    turned(c, [(0.3, 0.0), (0.37, 0.16), (0.32, 0.42), (0.2, 0.62)], fur, 9)
    orb(c, 0.2, belly, (0, 0.32, -0.2), 7, 5, (1, 1.2, 0.8))
    orb(c, 0.29, fur, (0, 0.84, -0.04), 9, 6, (1.08, 0.95, 1))
    orb(c, 0.13, belly, (0, 0.76, -0.27), 7, 4, (1.2, 0.8, 0.7))
    orb(c, 0.04, ROSE, (0, 0.81, -0.37), 5, 3)
    for sx in (-1, 1):
        orb(c, 0.07, '#ffe27a', (sx * 0.12, 0.9, -0.27), 7, 4)
        orb(c, 0.035, INK, (sx * 0.12, 0.9, -0.33), 5, 3)
        bent(c, [(sx * 0.17, 1.02, -0.02), (sx * 0.24, 1.26, -0.02)], [0.13, 0.015], fur, 5)
        bent(c, [(sx * 0.16, 0.2, -0.22), (sx * 0.17, 0.05, -0.42)], [0.1, 0.09], fur, 6, cap=True)
    turned(c, [(0.24, 0.58), (0.29, 0.64), (0.22, 0.7)], ROSE, 9)
    turned(c, [(0.2, 1.06), (0.21, 1.12), (0.2, 1.22), (0.02, 1.25)], DEEP, 8, (0, 0, 0))
    c.block((0.26, 0.03, 0.2), BRASS, 0.01, 0, (0, 1.1, -0.2))
    return c


def tail():
    c = Clay('tail', 53)
    bent(c, [(0, 0, 0), (0, 0.1, 0.24), (0, 0.38, 0.38), (0.03, 0.62, 0.3), (0.08, 0.76, 0.16)], [0.09, 0.1, 0.09, 0.085, 0.03], '#a98ee6', 6)
    return c


def wagon():
    c = Clay('wagon', 61)
    half = 4.7
    c.block((1.7, 0.3, 9.1), INK, 0.05, 0, (0, 0.86, 0))
    c.block((2.96, 0.17, 2 * half), DEEP, 0.04, 0, (0, 0.995, 0))
    n = 7
    for k in range(n):
        a, z = -1.4 + 2.8 * k / n + 0.02, -1.4 + 2.8 * (k + 1) / n - 0.02
        cloth(c, [[(a, 1.1, -half + 0.08), (z, 1.1, -half + 0.08)], [(a, 1.1, half - 0.08), (z, 1.1, half - 0.08)]], ('#8a68a8', '#7a5a9a', '#9676b4')[k % 3], (0, 1, 0))
    sign = kit_text('{.}', 1.0)
    span = np.ptp(sign[0][:, 0])
    k = 2.3 / span
    c.raw(np.stack([sign[0][:, 0] * k, np.full(len(sign[0]), 1.112), -(sign[0][:, 1] - np.ptp(sign[0][:, 1]) / 2 - sign[0][:, 1].min()) * k], 1), sign[1], CREAM)
    for sx in (-1, 1):
        c.block((0.1, 0.3, 2 * half - 0.5), NAVY, 0.03, 0, (sx * 1.46, 1.22, 0))
        c.block((0.15, 0.08, 2 * half - 0.42), BRASS, 0.025, 0, (sx * 1.46, 1.4, 0))
        for z in (-3.0, -1.0, 1.0, 3.0):
            star(c, 0.15, BRASS, (sx * 1.515, 1.2, z), beside(sx), 0.03)
        for z in (-half + 0.16, half - 0.16):
            c.block((0.16, 1.05, 0.16), DEEP, 0.03, 0, (sx * 1.42, 1.6, z))
            turned(c, [(0.1, 2.1), (0.2, 2.16), (0.2, 2.22), (0.14, 2.24)], BRASS, 7, (sx * 1.42, 0, z))
            turned(c, [(0.24, 2.54), (0.26, 2.58), (0.1, 2.76), (0.03, 2.86)], TEAL, 7, (sx * 1.42, 0, z))
            orb(c, 0.05, BRASS, (sx * 1.42, 2.9, z), 5, 3)
        for z in (-3.1, 3.1):
            bogie(c, sx, z, 0.62)
    for end in (-1, 1):
        for sx in (-1, 1):
            with c.at((sx * 0.62, 1.12, end * (half - 0.1)), pitch=end * 0.12):
                c.block((0.92, 0.96, 0.1), PLUM, 0.03, 0, (0, 0.5, 0))
                for k in range(3):
                    c.block((0.94, 0.09, 0.14), BRASS, 0.02, 0, (0, 0.18 + k * 0.3, 0))
    return c


def lamps():
    c = Clay('lamps', 62)
    for sx in (-1, 1):
        for z in (-4.54, 4.54):
            turned(c, [(0.12, 2.22), (0.18, 2.32), (0.18, 2.46), (0.12, 2.56)], AMBER, 7, (sx * 1.42, 0, z))
    return c


def claw():
    c = Clay('claw', 63)
    for k in range(3):
        z = (k - 1) * 0.19
        bent(c, [(0, 0.02, z * 0.6), (-0.06, 0.34, z), (-0.24, 0.6, z * 1.15), (-0.5, 0.66, z * 1.2)], [0.085, 0.08, 0.065, 0.012], BRASS, 6)
    c.block((0.2, 0.14, 0.46), COPPER, 0.04, 0, (0.02, 0.02, 0))
    return c


def kit_text(body, size):
    o = text(body, size, 0.0, bevel=0.0, res=3, flat=True)
    me = o.data
    v = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    v[:, 0] -= (v[:, 0].min() + v[:, 0].max()) / 2
    faces = [tuple(p.vertices) for p in me.polygons if p.normal.z > 0]
    bpy.data.objects.remove(o)
    return v[:, :2].astype(float), faces


PANE_W, PANE_H, SILL = 1.12, 1.14, 1.92


def pane_shape(w=PANE_W, h=PANE_H, n=3):
    curve = pointed(w / 2, h * 0.42, 0.25, n) + np.array([0, h * 0.58])
    return np.concatenate([[(-w / 2, 0)], curve, [(w / 2, 0)]])


def bust(x, s=1.0, hat=None, y=0.0, lean=0.0):
    head = [(math.cos(a) * 0.17 + lean, 0.56 + math.sin(a) * 0.19) for a in np.linspace(-0.9, math.pi + 0.9, 9)]
    if hat == 'cone':
        head = [(0.09 + lean, 0.42), (0.17 + lean, 0.58), (0.3 + lean, 0.6), (0.12 + lean, 0.68), (0.1 + lean, 0.94), (-0.02 + lean, 0.82), (-0.13 + lean, 0.68), (-0.3 + lean, 0.6), (-0.17 + lean, 0.58), (-0.09 + lean, 0.42)]
    if hat == 'bun':
        head = [(0.09 + lean, 0.4), (0.18 + lean, 0.56), (0.12 + lean, 0.72), (0.08 + lean, 0.74), (0.11 + lean, 0.84), (0.0 + lean, 0.9), (-0.1 + lean, 0.83), (-0.07 + lean, 0.74), (-0.13 + lean, 0.72), (-0.18 + lean, 0.56), (-0.09 + lean, 0.4)]
    shape = [(0.34, 0.0), (0.33, 0.24), (0.22, 0.35), (0.09, 0.39), *head, (-0.09, 0.39), (-0.22, 0.35), (-0.33, 0.24), (-0.34, 0.0)]
    return [(p * s + x, q * s + y) for p, q in shape]


BOOK = [(-0.24, 0.0), (0.0, 0.06), (0.24, 0.0), (0.24, 0.2), (0.0, 0.26), (-0.24, 0.2)]
CUP = [(-0.07, 0.0), (0.07, 0.0), (0.09, 0.14), (-0.09, 0.14)]
CATTY = [(-0.2, 0.0), (0.2, 0.0), (0.18, 0.24), (0.1, 0.34), (0.16, 0.42), (0.15, 0.62), (0.07, 0.54), (-0.07, 0.54), (-0.15, 0.62), (-0.16, 0.42), (-0.1, 0.34), (-0.18, 0.24)]
LAMP = [(-0.03, 0), (0.03, 0), (0.03, 0.2), (0.14, 0.2), (0.07, 0.36), (-0.07, 0.36), (-0.14, 0.2), (-0.03, 0.2)]
PLANT = [(-0.09, 0), (0.09, 0), (0.12, 0.17), (0.05, 0.18), (0.24, 0.38), (0.06, 0.3), (0.08, 0.56), (-0.03, 0.34), (-0.2, 0.5), (-0.07, 0.2), (-0.12, 0.17)]


def guests(kind, k, side):
    r = random.Random(len(kind) * 31 + k * 7 + side * 3 + 11)
    if kind == 'diner':
        return [bust(-0.3, 0.92, (None, 'bun', 'cone')[(k + side) % 3]), bust(0.31, 0.88, ('cone', None, 'bun')[(k + side) % 3]), [(x, y + 0.02) for x, y in (LAMP if k % 2 else CUP)]] if k % 5 != 3 else [bust(0.0, 1.0, None), [(x + 0.38, y) for x, y in PLANT]]
    if kind == 'lounge':
        return [bust(-0.12, 1.0, ('cone', None, 'bun', None, 'cone')[k]), [(x + 0.3, y + 0.16) for x, y in BOOK]] if k % 2 == 0 else ([[(x + 0.05, y) for x, y in CATTY]] if side > 0 else [bust(0.2, 0.7), [(x - 0.32, y) for x, y in PLANT]])
    options = [[bust(0.02, 1.0)], [bust(-0.24, 0.95, 'bun'), bust(0.3, 0.62)], [], [bust(0.12, 1.0, 'cone', lean=0.04)], [bust(-0.18, 1.0), [(x + 0.32, y) for x, y in CATTY]]]
    return options[(k + (2 if side > 0 else 0) + r.randrange(2)) % 5]


ROOF = [(1.52, 3.3), (1.53, 3.42), (1.4, 3.68), (1.12, 3.92), (0.62, 4.1), (0.0, 4.16)]


def coach(name, kind, base, line, roof, spots, z0=-4.6, z1=4.6):
    c = Clay(name, 71)
    side = [(1.24, 0.74), (1.4, 0.9), (1.45, 1.3), (1.46, 1.78), (1.45, 3.3)]
    zs = np.array([z0, z0 + 0.14, z1 - 0.14, z1])
    pinch = np.array([0.93, 1.0, 1.0, 0.93])
    for sx in (-1, 1):
        grid = np.array([[(sx * x * k, y, z) for z, k in zip(zs, pinch)] for x, y in side])
        cloth(c, grid[:4], base, np.array([sx, 0, 0]))
        cloth(c, grid[3:], line[1], np.array([sx, 0, 0]))
        for y, wide in ((1.78, 0.09), (0.98, 0.07)):
            c.block((0.08, wide, z1 - z0 - 0.2), BRASS, 0.02, 0, (sx * 1.46, y, (z0 + z1) / 2))
        for z in (z0 + 1.65, z1 - 1.65):
            bogie(c, sx, z, 0.62)
    outline = [(-x, y) for x, y in side] + side[::-1]
    for z, way in ((z0, -1), (z1, 1)):
        flat(c, [(x * 0.93 * way, y) for x, y in outline], base, (0, 0, z), np.array([[way, 0, 0], [0, 1, 0], [0, 0, way]], float))
    full = [(-x, y) for x, y in ROOF] + [(x, y) for x, y in ROOF[-2::-1]]
    ends = np.array([z0 - 0.22, z0 - 0.1, z1 + 0.1, z1 + 0.22])
    inset = np.array([0.94, 1.0, 1.0, 0.94])
    grid = np.array([[(x * k, 3.3 + (y - 3.3) * k, z) for z, k in zip(ends, inset)] for x, y in full])
    cloth(c, grid, roof, np.array([(x, (y - 2.6), 0) for x, y in full])[:, None].repeat(4, 1))
    for z, way in ((ends[0], -1), (ends[-1], 1)):
        flat(c, [(x * 0.94 * way, 3.3 + (y - 3.3) * 0.94) for x, y in full], DEEP, (0, 0, z), np.array([[way, 0, 0], [0, 1, 0], [0, 0, way]], float))
    ribs = np.linspace(z0 + 0.1, z1 - 0.1, 5)
    for z in ribs:
        band = np.array([[(x * 1.015, 3.3 + (y - 3.3) * 1.03 + 0.01, q) for q in (z - 0.07, z + 0.07)] for x, y in full])
        cloth(c, band, BRASS, np.array([(x, (y - 2.6), 0) for x, y in full])[:, None].repeat(2, 1))
    for z in (ribs[:-1] + ribs[1:]) / 2:
        turned(c, [(0.2, 4.1), (0.18, 4.24), (0.27, 4.28), (0.2, 4.36), (0.02, 4.4)], BRASS, 7, (0, 0, z))
    shape = pane_shape()
    rim = np.concatenate([[(-PANE_W / 2 - 0.12, -0.02)], grown(pointed(PANE_W / 2, PANE_H * 0.42, 0.25, 3), 0.12) + np.array([0, PANE_H * 0.58]), [(PANE_W / 2 + 0.12, -0.02)]])
    for s, sx in enumerate((-1, 1)):
        b = beside(sx)
        for k, z in enumerate(spots):
            place = lambda p, h: np.array([sx * h, SILL + p[1], z - sx * p[0]])
            near = np.array([[place(p, 1.475) for p in shape], [place(p, 1.535) for p in shape * 0.6 + rim * 0.4], [place(p, 1.44) for p in rim]])
            cloth(c, near, BRASS, np.array([sx, 0, 0]))
            c.block((0.16, 0.09, PANE_W + 0.34), BRASS, 0.025, 0, (sx * 1.49, SILL - 0.05, z))
            for q in guests(kind, k, s):
                flat(c, q, SEAT, (sx * 1.482, SILL, z), b)
            for w in (-1, 1):
                fold = [(w * 0.56, 0.0), (w * 0.4, 0.0), (w * 0.43, 0.34), (w * 0.33, 0.66), (w * 0.2, 0.94), (w * 0.2, 1.04), (w * 0.5, 0.8), (w * 0.56, 0.6)]
                flat(c, fold, line[0], (sx * 1.487, SILL, z), b)
    return c


def panes(name, spots, odd):
    c = Clay(name, 72)
    shape = pane_shape()
    for sx in (-1, 1):
        for k, z in enumerate(spots):
            if k % 2 == odd:
                flat(c, shape, TINT, (sx * 1.472, SILL, z), beside(sx))
    return c


FIVE = (-3.44, -1.72, 0.0, 1.72, 3.44)
FOUR = (-3.5, -1.8, -0.1, 1.6)


def coach_first():
    return coach('coach', 'coach', NAVY, (VIOLET, '#3a50b4'), TEAL, FIVE)


def diner():
    c = coach('diner', 'diner', '#3b3392', (ROSE, '#4f45b0'), '#2a5c9c', FIVE)
    bent(c, [(0.7, 3.9, -3.9), (0.7, 4.3, -3.9), (0.72, 4.44, -3.86)], [0.13, 0.13, 0.19], INK, 7, cap=True)
    return c


def lounge():
    c = coach('lounge', 'lounge', '#1f6684', (BRASS, '#2a7f98'), '#5a3f94', FIVE)
    turned(c, [(0.92, 4.02), (0.95, 4.14), (0.86, 4.16)], BRASS, 12, (0, 0, 0))
    turned(c, [(0.86, 4.14), (0.7, 4.38), (0.36, 4.54), (0.02, 4.58)], '#9fc4ff', 12, (0, 0, 0))
    return c


def last():
    c = coach('last', 'coach', NAVY, (ROSE, '#3a50b4'), TEAL, FOUR, -4.6, 2.9)
    c.block((2.7, 0.18, 1.8), DEEP, 0.04, 0, (0, 1.0, 3.75))
    for sx in (-1, 1):
        for z in (3.25, 4.5):
            c.block((0.09, 0.95, 0.09), BRASS, 0.02, 0, (sx * 1.28, 1.55, z))
        c.block((0.08, 0.08, 1.5), BRASS, 0.02, 0, (sx * 1.28, 2.02, 3.8))
        c.block((0.06, 0.06, 1.5), BRASS, 0.02, 0, (sx * 1.28, 1.55, 3.8))
        c.beam((sx * 1.26, 2.0, 4.5), (sx * 1.2, 3.3, 4.5), 0.09, 0.09, BRASS, 0.02)
    c.block((2.6, 0.08, 0.08), BRASS, 0.02, 0, (0, 2.02, 4.5))
    for k in range(5):
        c.block((0.06, 0.95, 0.06), BRASS, 0.015, 0, ((k - 2) * 0.52, 1.55, 4.5))
    xs = np.linspace(-1, 1, 7)
    top = np.stack([np.stack([xs * 1.42, 3.34 + 0.6 * (1 - np.abs(xs) ** 2) + q, np.full(7, z)], 1) for z, q in ((3.0, 0.0), (3.9, 0.0), (4.72, 0.12))])
    cloth(c, top, TEAL, (0, 1, 0))
    cloth(c, top - (0, 0.1, 0), DEEP, (0, -1, 0))
    cloth(c, [top[-1] + (0, 0.02, 0.01), top[-1] - (0, 0.13, -0.01)], BRASS, (0, 0, 1))
    c.tube([(0, 3.9, 4.6), (0, 3.36, 4.62)], 0.025, INK, 4)
    turned(c, [(0.05, 3.42), (0.24, 3.34), (0.26, 3.28)], BRASS, 8, (0, 0, 4.62))
    turned(c, [(0.2, 2.86), (0.24, 2.9), (0.05, 2.8)][::-1], BRASS, 8, (0, 0, 4.62))
    return c


def tailamp():
    c = Clay('tailamp', 73)
    turned(c, [(0.15, 2.88), (0.23, 3.0), (0.23, 3.16), (0.15, 3.3)], '#ff3a30', 9, (0, 0, 4.62))
    return c


def fire():
    c = Clay('fire', 74)
    flat(c, [(math.cos(a) * 0.42, math.sin(a) * 0.42) for a in np.linspace(0, TAU, 10, endpoint=False)], '#ff8a3c', (0, 1.9, 1.43), np.eye(3))
    turned(c, [(0.13, 3.02), (0.17, 3.1), (0.13, 3.2)], AMBER, 7, (0, 0, 2.6))
    return c


def signal():
    c = Clay('signal', 81)
    orb(c, 0.21, TINT, (0, 0, 0), 8, 5, (1, 1, 0.5))
    return c


def boom(long=7.0):
    c = Clay('boom', 82)
    n = 7
    w = lambda t: lerp(0.32, 0.16, t)
    for i in range(n):
        rings = [[(x * w(t), y * w(t) * 1.25 + 0.12 * math.sin(t * math.pi), -t * long) for x, y in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5))] for t in (i / n, (i + 1) / n)]
        loop_cloth(c, rings, SIGNAL if i % 2 else CREAM)
    for k in range(3):
        blade(c, (0.0, 0.0), math.pi + (k - 1) * 0.5, 1.15 - 0.12 * abs(k - 1), 0.42, SKY if k == 1 else NAVY, BRASS, np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float), 0.05)
        blade(c, (0.0, 0.0), math.pi + (k - 1) * 0.5, 1.15 - 0.12 * abs(k - 1), 0.42, SKY if k == 1 else NAVY, BRASS, np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float) * np.array([-1, 1, 1]), 0.05)
    with c.at(roll=-math.pi / 2):
        turned(c, [(0.02, -0.34), (0.26, -0.3), (0.3, -0.2), (0.3, 0.2), (0.26, 0.3), (0.02, 0.34)], BRASS, 10)
    turned(c, [(0.05, -0.12), (0.2, -0.2), (0.22, -0.28)], INK, 7, (0, 0, -long + 0.1))
    orb(c, 0.09, BRASS, (0, 0.02, -long - 0.02), 6, 4)
    return c


GROUND = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)


def disc(c, r, at, sides=20, hole=0.0, m=TINT):
    a = np.linspace(0, TAU, sides + 1)
    ring = lambda q: np.stack([at[0] + np.cos(a) * q, np.full(sides + 1, at[1]), at[2] + np.sin(a) * q], 1)
    if hole:
        cloth(c, [ring(hole), ring(r)], m, (0, 1, 0))
    else:
        flat(c, [(math.cos(t) * r, math.sin(t) * r) for t in a[:-1]], m, at, GROUND)


def mark():
    c = Clay('mark', 83)
    disc(c, 2.3, (0, 0, 0), 32, 2.14)
    for k in range(12):
        a = TAU * (k + 0.5) / 12
        ca, sa = math.cos(a), math.sin(a)
        petal = [(x * ca - y * sa, x * sa + y * ca) for x, y in ((1.68, -0.0), (1.82, -0.2), (2.02, -0.12), (2.06, 0.0), (2.02, 0.12), (1.82, 0.2))]
        flat(c, petal, TINT, (0, 0, 0), GROUND)
    for sx in (-1, 1):
        disc(c, 0.66, (sx * 0.7, 0, -0.05), 18, 0.5)
        disc(c, 0.24, (sx * 0.7, 0, -0.05), 12)
        flat(c, [(sx * 0.35, 0.78), (sx * 1.42, 1.3), (sx * 1.08, 0.58)], TINT, (0, 0, 0), GROUND)
    flat(c, [(-0.17, -0.42), (0.17, -0.42), (0, -0.95)], TINT, (0, 0, 0), GROUND)
    return c


def zed():
    c = Clay('zed', 84)
    c.slab([(-0.5, 0.55), (0.5, 0.55), (0.5, 0.3), (-0.1, -0.28), (0.5, -0.28), (0.5, -0.55), (-0.5, -0.55), (-0.5, -0.3), (0.1, 0.28), (-0.5, 0.28)], 0.24, TINT, 0.05)
    return c


def guest():
    c = Clay('guest', 85)
    turned(c, [(0.44, 0.0), (0.4, 0.34), (0.3, 0.74), (0.17, 0.92)], '#3b57c4', 9)
    turned(c, [(0.45, 0.0), (0.46, 0.05), (0.43, 0.12)], BRASS, 9)
    orb(c, 0.27, '#8f5a3e', (0, 1.16, 0), 10, 6)
    turned(c, [(0.24, 0.84), (0.29, 0.92), (0.2, 1.0)], ROSE, 9)
    for sx in (-1, 1):
        orb(c, 0.035, INK, (sx * 0.1, 1.2, 0.25), 5, 3)
        orb(c, 0.12, '#4a2f5c', (sx * 0.25, 1.1, -0.04), 6, 4)
    orb(c, 0.045, '#e07a6a', (0, 1.13, 0.275), 5, 3)
    turned(c, [(0.46, 1.34), (0.47, 1.38), (0.27, 1.42), (0.18, 1.66), (0.1, 1.88)], VIOLET, 10)
    bent(c, [(0, 1.86, 0), (0.05, 2.04, 0), (0.2, 2.1, 0.02)], [0.1, 0.06, 0.015], VIOLET, 6)
    turned(c, [(0.275, 1.4), (0.285, 1.44), (0.25, 1.5)], BRASS, 10)
    bent(c, [(-0.3, 0.72, 0), (-0.42, 0.5, 0.14), (-0.3, 0.42, 0.34)], [0.1, 0.1, 0.08], '#3b57c4', 6)
    orb(c, 0.09, '#8f5a3e', (-0.27, 0.43, 0.38), 6, 4)
    return c


PARTS = [engine, lambda: wing('wingl', -1), lambda: wing('wingr', 1), drive, small, lambda: rod('rod', 1.85), lambda: rod('main', 1.75), driver, arm, lens, pupil,
         lambda: lid('lidup', NAVY), lambda: lid('lidlow', SKY, True), tender, cat, tail, wagon, lamps, claw, coach_first, diner, lounge, last,
         lambda: panes('panes', FIVE, 0), lambda: panes('panesb', FIVE, 1), lambda: panes('panesc', FOUR, 0), lambda: panes('panesd', FOUR, 1), tailamp, fire, signal, boom, mark, zed, guest]


def cook(c, reach=0.8, power=0.85, rays=36):
    co, loops, sizes, starts, normals = c.shape()
    slots = np.array(c.mat)
    tri, owner = [], []
    for i, (a, n) in enumerate(zip(starts, sizes)):
        for k in range(1, n - 1):
            tri += [a, a + k, a + k + 1]
            owner.append(slots[i])
    tri = np.array(tri)
    position = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)[loops[tri]]
    normal = np.stack([normals[:, 0], normals[:, 2], -normals[:, 1]], 1)[tri]
    tones = np.array([tuple(linear(m))[:3] if m != TINT else (1, 0, 1) for m in c.names], float)
    s = soft.Clay(c.name)
    s.corners.append((position.astype('f4'), normal.astype('f4'), tones[np.repeat(owner, 3)], np.zeros(len(tri), 'f4')))
    return s.bake(reach, rays, power)


SPOTS = {
    'engine': [('engine', (0, 0, 0)), ('wingl', (-1.36, 2.62, -1.62)), ('wingr', (1.36, 2.62, -1.62)), ('drive', (0, 0.82, -0.75)), ('drive', (0, 0.82, 1.1)), ('small', (0, 0.42, -2.75)), ('small', (0, 0.42, -1.85)), ('small', (0, 0.42, 2.9)), ('driver', (0.86, 1.32, 2.7)), ('fire', (0, 0, 0)), ('lens', (-0.63, 2.62, -3.47)), ('lens', (0.63, 2.62, -3.47)), ('pupil', (-0.63, 2.62, -3.74)), ('pupil', (0.63, 2.62, -3.74))],
}


if __name__ == '__main__':
    asked = args()
    reset()
    made = {}
    for make in PARTS:
        c = make()
        made[c.name] = cook(c, 0.8, 0.0 if c.name in ('lens', 'lamps', 'fire', 'tailamp', 'signal', 'panes', 'panesb', 'panesc', 'panesd', 'mark', 'zed') else 0.85)
    print({n: s.triangles for n, s in made.items()}, sum(s.triangles for s in made.values()), flush=True)
    folder = os.path.join(ROOT, 'public', 'assets', 'rails')
    os.makedirs(folder, exist_ok=True)
    gear.save(os.path.join(folder, 'train.bin'), list(made.values()))
    if 'ver' in asked:
        view = os.path.join(ROOT, 'notes', 'trilhos', 'ver')
        os.makedirs(view, exist_ok=True)

        def stage(name, items, eye, look, lens_=40, size=(1500, 800)):
            soft.show([made[n] for n, _ in items], os.path.join(view, name + '.jpg'), [p for _, p in items], eye, look, lens=lens_, size=size, samples=16, floor='#4a4680')
        e = SPOTS['engine']
        shift = lambda items, z: [(n, (x, y, q + z)) for n, (x, y, q) in items]
        stage('trem_cara', e, (4.6, 3.0, -9.5), (0, 2.2, -1.2), 38)
        tender_ = [('tender', (0, 0, 0)), ('small', (0, 0.42, -0.95)), ('small', (0, 0.42, 0.95)), ('cat', (0.1, 3.42, -0.3)), ('tail', (0.1, 3.5, 0.0))]
        wagon_ = [('wagon', (0, 0, 0)), ('lamps', (0, 0, 0))] + [('small', (0, 0.42, z + k)) for z in (-3.1, 3.1) for k in (-0.62, 0.62)] + [('claw', (1.2, 1.12, 1.3)), ('claw', (1.2, 1.12, -1.3))]
        stage('trem_lado', e + shift(tender_, 7.1) + shift(wagon_, 14.8), (17, 5.5, -5), (0, 1.8, 6.6), 34)
        rows = []
        for i, (n, a, b_) in enumerate((('coach', 'panes', 'panesb'), ('diner', 'panes', 'panesb'), ('lounge', 'panes', 'panesb'), ('last', 'panesc', 'panesd'))):
            rows += shift([(n, (0, 0, 0)), (a, (0, 0, 0)), (b_, (0, 0, 0))] + ([('tailamp', (0, 0, 0))] if n == 'last' else []) + [('small', (0, 0.42, z + k)) for z in ((-2.95, 2.95) if n != 'last' else (-2.95, 1.25)) for k in (-0.62, 0.62)], i * 10)
        stage('trem_extra', [('boom', (0, 1.35, 0)), ('mark', (4.5, 0.02, -3)), ('zed', (1.4, 1.2, 1.0)), ('guest', (-1.4, 0, 1.0)), ('arm', (-1.15, 0.72, 1.0))], (7.5, 5.0, 5.5), (1.0, 0.7, -2.2), 34)
        stage('trem_carros', rows, (24, 7, 2), (0, 1.6, 16), 30)
