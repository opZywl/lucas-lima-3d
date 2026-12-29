import math
import numpy as np
from life_shape import TAU, unit

BACK = ('hips', 'spine', 'chest')
SIDES = ((1, 'R'), (-1, 'L'))
CENTRES = [
    ('hips', -1, 0, 0.66, 0.27), ('spine', 0, 0, 0.71, 0.06), ('chest', 1, 0, 0.72, -0.16), ('neck', 2, 0, 0.8, -0.3), ('head', 3, 0, 1.0, -0.42), ('jaw', 4, 0, 0.965, -0.455)
]
RIG = [
    *CENTRES, ('earR', 4, 0.115, 1.05, -0.42), ('belly', 1, 0, 0.56, 0.05), ('tail1', 0, 0, 0.84, 0.44),
    ('armR', 2, 0.13, 0.56, -0.2), ('foreR', 9, 0.145, 0.37, -0.172), ('handR', 10, 0.14, 0.185, -0.202), ('thighR', 0, 0.13, 0.6, 0.27), ('shinR', 12, 0.155, 0.4, 0.22), ('footR', 13, 0.142, 0.225, 0.335),
    ('earL', 4, -0.115, 1.05, -0.42), ('armL', 2, -0.13, 0.56, -0.2), ('foreL', 16, -0.145, 0.37, -0.172), ('handL', 17, -0.14, 0.185, -0.202), ('thighL', 0, -0.13, 0.6, 0.27),
    ('shinL', 19, -0.155, 0.4, 0.22), ('footL', 20, -0.142, 0.225, 0.335), ('lidR', 4, 0.118, 1.075, -0.545), ('lidL', 4, -0.118, 1.075, -0.545)
]
TIP = {'footL': (-0.142, 0, 0.272), 'footR': (0.142, 0, 0.272), 'handL': (-0.14, 0, -0.236), 'handR': (0.14, 0, -0.236)}
MOUTH = (0, 0.86, -0.74)


def ring(z, y, w, h, n, under=1.0, turn=0.0):
    a = np.linspace(0, TAU, n, endpoint=False) + turn
    s = np.sin(a)
    return np.stack([np.cos(a) * w, y + s * h * np.where(s < 0, under, 1), np.full(n, z)], 1)


def pipe(b, path, radii, zone, tie, share, n, caps=(False, True), ref=(0, 0, 1), flat=1.0):
    p = np.asarray(path, float)
    way = unit(np.gradient(p, axis=0))
    a = np.linspace(0, TAU, n, endpoint=False)
    rings = []
    for i in range(len(p)):
        up = unit(np.asarray(ref, float) - way[i] * (np.asarray(ref, float) @ way[i]))
        side = np.cross(way[i], up)
        rings.append(p[i] + (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up * flat) * radii[i])
    return b.loft(rings, zone, tie, share, caps)


def curl(s, count):
    out = []
    for i in range(count):
        t = i / (count - 1)
        turn = math.radians(150 - 352 * t)
        r = 0.2 + 0.03 * math.sin(math.pi * min(1, t * 2)) - 0.115 * t ** 1.5
        out.append((s * (0.075 + 0.31 * t ** 0.95), 1.06 + math.sin(turn) * r, -0.36 + math.cos(turn) * r))
    return out


def horns(b, count, n):
    for s, _ in SIDES:
        path = curl(s, count)
        ridge = [0.088 * (1 - (i / (count - 1)) ** 1.8 * 0.8) * (1.08 if i % 2 else 0.92) for i in range(count)]
        pipe(b, path, ridge, 'horn', 'head', None, n, (False, True), (1, 0, 0))


def stubs(b, n):
    for s, _ in SIDES:
        pipe(b, [(s * 0.06, 1.12, -0.44), (s * 0.085, 1.25, -0.4), (s * 0.115, 1.33, -0.33)], [0.045, 0.036, 0.014], 'horn', 'head', None, n, (False, True), (1, 0, 0))


def legs(b, n):
    for s, side in SIDES:
        for names, tip, top in ((('arm', 'fore', 'hand'), 'hand', 0.118), (('thigh', 'shin', 'foot'), 'foot', 0.135)):
            a, m, c = (b.joint[name + side] for name in names)
            end = np.array(TIP[tip + side], float)
            low = c + (end - c) * 0.72
            tie = [name + side for name in names]
            if b.level:
                pipe(b, [a, m, end], [top * 0.9, 0.07, 0.075], 'dark', tie, [0, 1, 2], n)
                continue
            pipe(b, [a, m, c, low], [top, 0.082, 0.062, 0.068], lambda t, k: 'fur' if t < 0.2 else 'dark', tie, [0, 0.6, 1.5, 2], n, (False, False))
            b.bead(end + np.array((0, 0.05, -0.012)), 0.088, 'mark', names[2] + side, 6, 3, (0.92, 0.66, 1.12))


def fleece(b, n):
    a = np.linspace(0, TAU, n, endpoint=False)
    tuft = np.where(np.arange(n) % 2, 1.0, 0.0)
    lay = lambda y, w, l, z=0.035: np.stack([np.cos(a) * w, np.broadcast_to(y, n), z + np.sin(a) * l], 1)
    b.loft([lay(0.74, 0.23, 0.37), lay(0.52, 0.305, 0.46), lay(0.425 - tuft * 0.14, 0.292 + tuft * 0.012, 0.445 + tuft * 0.02), lay(0.52, 0.2, 0.36)], 'fur', BACK, None, (False, False))


def goat(b):
    if b.level:
        b.loft([ring(z, y, w, h, 6, under, math.pi / 6) for z, y, w, h, under in ((0.48, 0.7, 0.16, 0.17, 1.3), (0.18, 0.69, 0.3, 0.27, 1.35), (-0.17, 0.72, 0.31, 0.3, 1.35), (-0.38, 0.78, 0.17, 0.19, 1.3))], 'fur', BACK)
        b.loft([ring(-0.27, 0.83, 0.17, 0.2, 5), ring(-0.4, 1.03, 0.15, 0.14, 5), ring(-0.56, 1.02, 0.14, 0.13, 5), ring(-0.75, 0.92, 0.09, 0.08, 5)], lambda t, k: 'fur' if t < 0.4 else 'soft', ('neck', 'head'), [0, 1, 1, 1])
        pipe(b, [(0, 0.86, -0.66), (0, 0.6, -0.7)], [0.075, 0.01], 'fur', 'jaw', None, 3)
        legs(b, 3)
        b.part = 'plain'
        stubs(b, 3)
        b.part = 'crown'
        horns(b, 6, 3)
        return
    b.loaf([(0.475, 0.74, 0.05, 0.05), (0.43, 0.73, 0.19, 0.18), (0.26, 0.71, 0.268, 0.25), (0.03, 0.7, 0.28, 0.255), (-0.18, 0.735, 0.285, 0.29), (-0.33, 0.78, 0.215, 0.225), (-0.39, 0.8, 0.08, 0.08)], 'fur', BACK, 10)
    fleece(b, 12)
    b.loft([ring(-0.2, 0.76, 0.215, 0.25, 8), ring(-0.33, 0.87, 0.185, 0.215, 8), ring(-0.45, 0.995, 0.135, 0.15, 8)], 'fur', ('chest', 'neck', 'head'), [0, 1, 2], (False, False))
    b.loaf([(-0.31, 1.05, 0.06, 0.06), (-0.34, 1.05, 0.13, 0.13), (-0.44, 1.07, 0.162, 0.15), (-0.55, 1.045, 0.152, 0.14), (-0.67, 0.985, 0.115, 0.105), (-0.76, 0.945, 0.114, 0.096), (-0.82, 0.935, 0.07, 0.06)], lambda t, k: 'mark' if t > 0.9 and 0.02 < k < 0.48 else 'soft', 'head', 10)
    b.loaf([(-0.4, 0.975, 0.105, 0.085), (-0.53, 0.925, 0.118, 0.082), (-0.67, 0.882, 0.098, 0.058), (-0.775, 0.873, 0.066, 0.04)], lambda t, k: 'blush' if t < 1 and 0.06 < k < 0.44 else 'soft', 'jaw', 8, under=1.0)
    pipe(b, [(0, 0.89, -0.64), (0, 0.77, -0.7), (0, 0.64, -0.715), (0, 0.55, -0.69)], [0.08, 0.086, 0.054, 0.008], 'fur', 'jaw', None, 5)
    b.bead((0, 1.18, -0.46), 0.135, 'fur', 'head', 7, 3, (1.05, 0.62, 1.05))
    for s, side in SIDES:
        b.leaf((s * 0.13, 1.06, -0.41), (s * 0.335, 1.0, -0.39), 0.055, 0.024, 'soft', f'ear{side}', None, (0, 0.35, -1), ((0, 0.6), (0.5, 1.05), (1, 0.14)), 5)
        out = unit((s * 0.74, 0.08, -0.67))
        at = np.array((s * 0.12, 1.085, -0.56))
        b.eye(at, 0.064, out, tall=1.0, deep=0.5, zone='bell', spark=False, fine=(8, 4))
        b.eye(at + out * 0.016, 0.044, out, tall=0.42, deep=0.5, zone='ink', spark=False, fine=(7, 3))
        b.tube([(s * 0.07, 1.15, -0.605), (s * 0.185, 1.163, -0.52)], [0.036, 0.04], 'fur', 'head', n=5, ends=(False, False))
    legs(b, 6)
    b.leaf((0, 0.84, 0.43), (0, 1.0, 0.56), 0.065, 0.05, 'fur', 'tail1', None, (0, 0.5, 1), ((0, 0.8), (0.5, 1.1), (1, 0.15)), 4)
    b.part = 'plain'
    stubs(b, 5)
    b.part = 'crown'
    horns(b, 9, 5)
