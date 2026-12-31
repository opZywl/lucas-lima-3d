import math

import numpy as np

from eter_shape import Clay, ball, flow, spun, steps, tube, unit

SIDES = ((1, 'R'), (-1, 'L'))

POLL = np.array((0, 31.9, -13.6))
BASE = np.array((0, 31.7, -12.5))
BIG = 1.1


def up(*at):
    return POLL + (np.asarray(at, float) - BASE) * BIG


JOINTS = [
    ('hips', None, 0, 20.4, 7.0),
    ('loin', 'hips', 0, 20.8, 2.9),
    ('chest', 'loin', 0, 20.6, -2.6),
    ('neck', 'chest', 0, 20.6, -8.4),
    ('neck2', 'neck', 0, 23.4, -12.0),
    ('neck3', 'neck2', 0, 26.4, -13.7),
    ('neck4', 'neck3', 0, 29.3, -13.9),
    ('head', 'neck4', *up(0, 31.5, -12.5)),
    ('jaw', 'head', *up(0, 30.6, -13.3)),
    ('ear?', 'head', *up(1.15, 32.35, -12.0)),
    ('horn?', 'head', *up(0.75, 32.7, -12.6)),
    ('tail', 'hips', 0, 21.0, 10.4),
    ('tail2', 'tail', 0, 20.4, 12.8),
    ('arm?', 'chest', 2.5, 18.9, -9.4),
    ('fore?', 'arm?', 2.5, 15.6, -6.9),
    ('shank?', 'fore?', 2.35, 8.7, -7.6),
    ('hoof?', 'shank?', 2.3, 2.7, -7.5),
    ('thigh?', 'hips', 2.1, 20.0, 7.0),
    ('shin?', 'thigh?', 2.75, 15.7, 3.7),
    ('hock?', 'shin?', 2.55, 9.2, 10.3),
    ('toe?', 'hock?', 2.5, 2.7, 9.0),
]


def rig():
    out, index = [], {}
    for name, parent, *at in JOINTS:
        for s, side in (SIDES if '?' in name else ((1, ''),)):
            own = name.replace('?', side)
            index[own] = len(out)
            out.append([own, index[parent.replace('?', side)] if parent else -1, round(at[0] * s, 4), round(at[1], 4), round(at[2], 4)])
    return out


SPOT = {row[0]: np.array(row[2:], float) for row in rig()}

TRUNK = [
    (-13.2, 20.3, 0.5, 0.5, 0.7),
    (-12.3, 20.2, 1.9, 1.9, 2.4),
    (-10.2, 20.0, 3.1, 3.2, 4.3),
    (-7.2, 19.8, 3.75, 4.0, 5.0),
    (-4.2, 19.8, 3.6, 3.6, 4.5),
    (-1.2, 20.0, 3.15, 2.8, 3.6),
    (1.8, 20.3, 2.65, 2.25, 2.75),
    (4.6, 20.4, 2.5, 2.4, 2.35),
    (7.2, 20.2, 2.8, 2.8, 2.7),
    (9.3, 19.9, 2.3, 2.45, 2.6),
    (10.7, 19.7, 1.3, 1.6, 1.8),
    (11.3, 19.6, 0.4, 0.5, 0.6),
]


def form():
    c = Clay()
    c.hull(TRUNK, 0.5, 2.15)
    c.rope([(0, 19.2, -6.6), (0, 21.6, -10.8), (0, 24.9, -13.2), (0, 28.4, -13.9), (0, 31.4, -13.5)], [4.0, 3.35, 2.4, 1.75, 1.5], 1.5, flat=(0.74, 1, 1))
    c.blob(up(0, 31.95, -12.95), (1.36, 1.42, 1.75), 0.7)
    c.rope([up(0, 31.75, -13.5), up(0, 31.12, -15.3), up(0, 30.4, -17.0), up(0, 30.0, -18.0)], [1.42, 1.06, 0.78, 0.7], 0.5, flat=(0.86, 1, 1))
    c.rope([up(0, 30.75, -13.0), up(0, 30.1, -15.0), up(0, 29.55, -17.1)], [1.15, 0.72, 0.42], 0.55, flat=(0.78, 1, 1))
    c.blob(up(0, 30.08, -18.25), (0.68, 0.55, 0.46), 0.3)
    c.blob(up(0.72, 32.45, -14.0), (0.62, 0.5, 0.85), 0.5, twin=True)
    c.rope([(0, 27.6, -15.1), (0, 24.4, -15.4), (0, 21.0, -14.2), (0, 18.0, -12.0)], [0.9, 1.7, 2.1, 1.5], 1.4, flat=(0.8, 1, 1))
    c.rope([(2.2, 21.8, -7.4), (2.8, 19.0, -9.3), (2.6, 15.8, -7.1)], [1.6, 2.1, 1.5], 1.1, flat=(0.72, 1, 1), twin=True)
    c.rope([(2.55, 16.0, -7.0), (2.5, 12.8, -7.05), (2.38, 8.8, -7.6)], [1.6, 1.2, 0.76], 0.7, twin=True)
    c.blob((2.36, 8.55, -7.75), (0.86, 1.05, 0.92), 0.4, twin=True)
    c.rope([(2.36, 8.3, -7.6), (2.32, 5.4, -7.55), (2.3, 2.8, -7.5)], [0.7, 0.54, 0.58], 0.35, twin=True)
    c.blob((2.3, 2.65, -7.35), (0.7, 0.74, 0.84), 0.35, twin=True)
    c.rope([(2.3, 2.5, -7.55), (2.3, 1.5, -8.05), (2.3, 1.1, -8.2)], [0.58, 0.54, 0.62], 0.3, twin=True)
    c.blob((1.75, 18.6, 7.4), (1.6, 3.3, 2.7), 1.3, turn=spun(pitch=-0.3), twin=True)
    c.rope([(2.0, 19.8, 6.6), (2.5, 16.9, 4.6), (2.65, 15.4, 4.3)], [2.6, 2.05, 1.65], 1.1, flat=(0.66, 1, 1), twin=True)
    c.rope([(2.65, 15.9, 4.6), (2.65, 12.6, 7.3), (2.56, 9.5, 9.9)], [1.75, 1.2, 0.72], 0.7, flat=(0.8, 1, 1), twin=True)
    c.rope([(2.56, 10.2, 10.6), (2.55, 9.2, 10.55), (2.53, 7.8, 10.1)], [0.5, 0.86, 0.68], 0.45, twin=True)
    c.rope([(2.55, 8.8, 10.2), (2.52, 5.5, 9.6), (2.5, 2.8, 9.05)], [0.74, 0.57, 0.6], 0.35, twin=True)
    c.blob((2.5, 2.65, 9.15), (0.72, 0.76, 0.86), 0.35, twin=True)
    c.rope([(2.5, 2.5, 8.95), (2.5, 1.5, 8.45), (2.5, 1.1, 8.3)], [0.6, 0.56, 0.64], 0.3, twin=True)
    c.rope([(0, 21.4, 9.6), (0, 21.3, 11.4), (0, 20.2, 12.7)], [0.95, 0.85, 0.3], 0.7)
    c.rope([up(0.62, 30.35, -18.45), up(0.4, 30.25, -18.3)], [0.18, 0.13], 0.12, cut=True, twin=True)
    c.rope([up(0.95, 29.95, -16.2), up(0.6, 29.75, -17.6), up(0, 29.7, -18.25)], [0.06, 0.08, 0.08], 0.1, cut=True, twin=True)
    return c


HOOVES = ((2.3, -8.45), (2.5, 8.05))


def hoof(x, z, sides=14):
    rows = ((2.1, 0.62, 0.35), (1.6, 0.76, 0.18), (1.05, 0.94, 0.06), (0.45, 1.25, -0.04), (0.0, 1.62, -0.1), (-0.02, 1.0, -0.05))
    a = np.linspace(0, math.tau, sides, endpoint=False)
    rings = [np.stack([x + np.cos(a) * r * 0.92, np.full(sides, y), z + shift + np.sin(a) * r * 1.12], 1) for y, r, shift in rows]
    points = np.concatenate(rings)
    faces = []
    for i in range(len(rows) - 1):
        for j in range(sides):
            p, q, r, s = i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j
            faces += [(p, q, r), (p, r, s)]
    return points, np.array(faces)


BEAM = [(0.8, 33.0, -13.7), (1.8, 34.6, -12.7), (4.1, 35.8, -11.3), (7.0, 36.3, -10.7), (9.8, 37.4, -11.0), (11.6, 39.4, -12.1), (12.2, 41.8, -13.6)]
TINES = [
    ([(1.4, 34.0, -13.0), (2.0, 34.6, -15.4), (2.8, 36.1, -17.2), (3.3, 38.2, -17.8)], 0.5),
    ([(3.1, 35.4, -11.9), (3.4, 37.3, -12.6), (3.9, 39.7, -13.6), (4.0, 41.7, -14.1)], 0.48),
    ([(5.9, 36.15, -10.9), (6.6, 38.3, -10.7), (7.2, 40.6, -11.2), (7.3, 42.6, -11.9)], 0.48),
    ([(8.8, 36.95, -10.9), (9.6, 39.0, -10.1), (9.9, 41.1, -9.8), (9.8, 42.8, -10.0)], 0.4),
    ([(4.8, 36.0, -11.1), (5.7, 36.5, -8.5), (6.5, 38.0, -6.5), (6.8, 40.0, -5.8)], 0.42),
    ([(10.8, 38.3, -11.5), (12.6, 38.7, -10.8), (13.8, 40.0, -10.4)], 0.3),
]


def antlers():
    out = [tube(flow(BEAM, 15), np.interp(np.linspace(0, 1, 15), (0, 0.15, 0.5, 0.8, 1), (0.82, 0.7, 0.58, 0.38, 0.08)), 8)]
    for path, r in TINES:
        out.append(tube(flow(path, 8), r * np.linspace(1, 0.18, 8) ** 0.8, 6))
    out.append(ball((0.8, 33.0, -13.7), 1.0, 10, 5, (1, 0.5, 1)))
    return out


EYE = up(1.05, 32.0, -14.3)


def ear(s=1):
    root, tip = up(1.1, 32.35, -11.9), up(4.1, 33.2, -10.6)
    way = unit(tip - root)
    front = unit(np.array((0.1, 0.25, -1.0)))
    front = unit(front - way * (front @ way))
    side = np.cross(way, front)
    a = np.linspace(0, math.tau, 10, endpoint=False)
    rings = []
    for t, w in ((0, 0.34), (0.18, 0.62), (0.42, 0.88), (0.66, 0.74), (0.86, 0.4), (1.0, 0.04)):
        hollow = np.where(np.sin(a) > 0, 0.12, 0.42)
        rings.append(root + (tip - root) * t + np.array((0, 0.4 * math.sin(t * math.pi), 0)) + np.cos(a)[:, None] * side * w + (np.sin(a) * hollow)[:, None] * front * w)
    points = np.concatenate(rings)
    faces = []
    for i in range(5):
        for j in range(10):
            p, q, r, s_ = i * 10 + j, i * 10 + (j + 1) % 10, (i + 1) * 10 + (j + 1) % 10, (i + 1) * 10 + j
            faces += [(p, q, r), (p, r, s_)]
    faces = np.array(faces)
    flat = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    middle = points[faces].mean(1)
    axis = root + ((middle - root) @ way)[:, None] * way
    if (flat * (middle - axis)).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces


LOCKS = [
    ((0, 29.6, -15.2), (0, -0.8, -0.62), 2.6, 0.75, 0.35),
    ((0, 27.6, -16.0), (0, -0.82, -0.6), 3.2, 0.95, 0.35),
    ((0, 25.2, -16.6), (0, -0.85, -0.52), 3.7, 1.15, 0.36),
    ((0, 22.4, -16.0), (0, -0.88, -0.44), 4.0, 1.3, 0.36),
    ((0, 19.7, -14.0), (0, -0.92, -0.3), 3.9, 1.3, 0.34),
    ((0.95, 28.4, -14.8), (0.3, -0.85, -0.4), 2.9, 0.85, 0.3),
    ((1.35, 26.0, -15.2), (0.32, -0.88, -0.36), 3.5, 1.05, 0.3),
    ((1.75, 23.4, -14.9), (0.34, -0.9, -0.3), 3.9, 1.2, 0.3),
    ((2.0, 20.8, -13.3), (0.3, -0.93, -0.2), 4.0, 1.25, 0.28),
    ((1.6, 27.0, -13.3), (0.42, -0.86, 0.05), 3.2, 0.95, 0.22),
    ((2.2, 24.4, -12.6), (0.42, -0.88, 0.12), 3.7, 1.15, 0.22),
    ((2.75, 21.8, -11.2), (0.36, -0.92, 0.14), 3.8, 1.2, 0.2),
    ((0, 21.1, 11.2), (0, -0.35, 1.0), 4.0, 0.95, 0.42),
    ((0.35, 20.7, 11.2), (0.16, -0.7, 0.8), 3.7, 0.85, 0.3),
]


def lock(root, way, long, wide, curl, sides=7, rings=5):
    root, way = np.asarray(root, float), unit(np.asarray(way, float))
    t = np.linspace(0, 1, rings)
    lift = np.array((0, 1.0, 0)) - way * way[1]
    path = root - way * wide * 0.45 + way * (long + wide * 0.45) * t[:, None] + lift * (curl * long * (t ** 2.4 - 0.32 * np.sin(t * math.pi)))[:, None]
    wides = wide * np.interp(t, (0, 0.3, 0.6, 0.85, 1), (0.72, 1.0, 0.72, 0.3, 0.03))
    out = unit(np.array((root[0] * 0.5, 0, 0)) + np.cross(way, np.cross((0, 1.0, 0) if abs(way[1]) < 0.7 else (0, 0, -1.0), way)))
    a = np.linspace(0, math.tau, sides, endpoint=False)
    points = []
    for i in range(rings):
        along = unit(path[min(i + 1, rings - 1)] - path[max(i - 1, 0)])
        front = unit(out - along * (out @ along))
        side = np.cross(along, front)
        points.append(path[i] + np.cos(a)[:, None] * side * wides[i] + np.sin(a)[:, None] * front * wides[i] * 0.52)
    points = np.concatenate(points)
    faces = []
    for i in range(rings - 1):
        for j in range(sides):
            p, q, r, s = i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j
            faces += [(p, q, r), (p, r, s)]
    faces = np.array(faces)
    flat = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    middle = points[faces].mean(1)
    near = path[np.argmin(((middle[:, None] - path[None]) ** 2).sum(2), 1)]
    if (flat * (middle - near)).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces, np.repeat(t, sides)


CROWN = (4.0, 41.5, -14.05)
WORLDS = [
    ('moon', (0, 40.3, -14.3), 2.4, 1.95),
    ('ring', (7.0, 36.0, -10.7), 3.4, 1.2),
    ('sun', (12.6, 38.6, -10.8), 3.6, 1.1),
    ('comet', (-12.6, 38.6, -10.8), 3.4, 0.72),
    ('giant', (-7.0, 36.0, -10.7), 3.6, 1.4),
    ('home', (6.5, 37.9, -6.5), 3.1, 1.05),
    ('plum', (-6.5, 37.9, -6.5), 3.2, 0.9),
]


def grid(cell):
    y = steps((-0.3, cell * 0.7), (3, cell * 0.8), (15, cell), (24, cell), (28, cell * 0.7), (34.6, cell * 0.6))
    z = steps((-21.2, cell * 0.6), (-14, cell * 0.75), (-6, cell * 0.9), (4, cell * 1.1), (15.5, cell * 0.9))
    x = steps((0, cell * 0.8), (4.8, cell * 0.8))
    half = x + (x[1] - x[0]) * 0.5
    return np.concatenate([-half[::-1], half]), y, z
