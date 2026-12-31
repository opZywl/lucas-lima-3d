import math

import numpy as np

from eter_shape import Clay, flow, ranked, spun, steps, tube, unit

SIDES = ((1, 'R'), (-1, 'L'))

JOINTS = [
    ('hips', None, 0, 2.2, 1.35),
    ('belly', 'hips', 0, 2.28, 0.35),
    ('chest', 'belly', 0, 2.36, -0.55),
    ('neck', 'chest', 0, 2.95, -1.2),
    ('neck2', 'neck', 0, 3.6, -1.64),
    ('neck3', 'neck2', 0, 4.24, -1.84),
    ('head', 'neck3', 0, 4.8, -1.98),
    ('jaw', 'head', 0, 4.76, -2.36),
    ('ear?', 'head', 0.3, 5.22, -1.98),
    ('brow?', 'head', 0.3, 5.12, -2.5),
    ('tail', 'hips', 0, 2.35, 2.05),
    ('tail2', 'tail', 0, 2.02, 2.95),
    ('tail3', 'tail2', 0, 1.78, 3.85),
    ('tail4', 'tail3', 0, 1.98, 4.7),
    ('tuft', 'tail4', 0, 2.55, 5.3),
    ('arm?', 'chest', 0.74, 2.2, -1.12),
    ('fore?', 'arm?', 0.94, 1.6, -0.84),
    ('shank?', 'fore?', 0.9, 0.86, -1.12),
    ('claw?', 'shank?', 0.9, 0.3, -1.18),
    ('toes?', 'claw?', 0.9, 0.17, -1.4),
    ('thigh?', 'hips', 0.62, 2.08, 1.35),
    ('shin?', 'thigh?', 0.96, 1.38, 0.78),
    ('hock?', 'shin?', 0.88, 0.74, 1.74),
    ('paw?', 'hock?', 0.86, 0.24, 1.52),
]

S, E, W, H = (np.array(p) for p in ((0.6, 3.05, -0.72), (3.15, 3.28, 0.1), (6.05, 3.5, -1.12), (7.6, 3.5, -0.56)))
OUT = unit(np.array((1.0, 0.24, 0.0)))
FOLD = {'wing': unit(np.array((0.2, -0.26, 0.94))), 'elbow': unit(np.array((0.09, 0.42, -0.9))), 'wrist': unit(np.array((0.0, -0.36, 0.93)))}
UP = np.array((0.0, 1, 0))
FINGER = ((0, 0.45), (0.2, 0.95), (0.42, 1.0), (0.56, 0.62), (0.84, 0.54), (0.96, 0.28))
BLADE = ((0, 0.45), (0.28, 0.92), (0.64, 1.0), (0.88, 0.76), (0.97, 0.36))
SCALE = ((0, 0.5), (0.5, 1.0), (0.84, 0.74))
LANCE = ((0, 0.42), (0.36, 1.0), (0.74, 0.6))


def quills():
    out = []
    for i in range(7):
        t = i / 6
        a = math.radians(74 - 62 * t)
        way = unit(np.array((math.cos(a), 0.05 * t, math.sin(a))))
        fold = unit(np.array((-0.05 + 0.012 * i, -0.31 + 0.035 * i, 0.94)))
        out.append((f'prime{i}', 'wrist', W + (H - W) * (0.04 + 0.95 * t), way, (2.9, 3.15, 3.35, 3.42, 3.3, 3.02, 2.6)[i], 0.33 - 0.02 * i, fold))
    for i in range(7):
        t = (i + 0.45) / 7
        a = math.radians(97 - 20 * t)
        way = unit(np.array((math.cos(a), 0, math.sin(a))))
        fold = unit(np.array((0.02 + 0.01 * i, -0.34 + 0.026 * i, 0.93)))
        out.append((f'second{i}', 'elbow', E + (W - E) * t, way, 2.3 + 0.5 * t, 0.36, fold))
    for i in range(4):
        t = (i + 0.7) / 4.2
        a = math.radians(112 - 11 * i)
        way = unit(np.array((math.cos(a), 0, math.sin(a))))
        fold = unit(np.array((0.02, -0.24 - 0.03 * i, 0.96)))
        out.append((f'third{i}', 'wing', S + (E - S) * t, way, 1.7 + 0.2 * i, 0.4, fold))
    return out


QUILLS = quills()


def frame(way, up):
    way = unit(way)
    up = unit(up - way * (up @ way))
    return np.column_stack([way, up, np.cross(way, up)])


def quat(m):
    w = math.sqrt(max(0.0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    x = math.sqrt(max(0.0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2
    y = math.sqrt(max(0.0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2
    z = math.sqrt(max(0.0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2
    return [math.copysign(x, m[2, 1] - m[1, 2]), math.copysign(y, m[0, 2] - m[2, 0]), math.copysign(z, m[1, 0] - m[0, 1]), w]


def folded():
    turn = {}
    spread = {'wing': E - S, 'elbow': W - E, 'wrist': H - W}
    for name in ('wing', 'elbow', 'wrist'):
        turn[name] = frame(FOLD[name], OUT) @ frame(spread[name], UP).T
    parent = {'wing': None, 'elbow': 'wing', 'wrist': 'elbow'}
    for name, base, _, way, _, _, fold in QUILLS:
        turn[name] = frame(fold, OUT) @ frame(way, UP).T
        parent[name] = base
    return {name: quat((turn[parent[name]].T if parent[name] else np.eye(3)) @ m) for name, m in turn.items()}


def rig():
    out, index = [], {}
    rows = list(JOINTS) + [('wing?', 'chest', *S), ('elbow?', 'wing?', *E), ('wrist?', 'elbow?', *W)]
    rows += [(name + '?', base + '?', *root) for name, base, root, *_ in QUILLS]
    for name, parent, *at in rows:
        for s, side in SIDES if '?' in name else ((1, ''),):
            own = name.replace('?', side)
            index[own] = len(out)
            out.append([own, index[parent.replace('?', side)] if parent else -1, round(at[0] * s, 4), round(at[1], 4), round(at[2], 4)])
    return out


TRUNK = [
    (-1.8, 2.62, 0.3, 0.3, 0.4),
    (-1.56, 2.5, 0.86, 0.78, 0.94),
    (-1.12, 2.36, 1.14, 0.98, 1.16),
    (-0.5, 2.28, 1.08, 0.9, 1.06),
    (0.2, 2.28, 0.84, 0.74, 0.76),
    (0.8, 2.26, 0.8, 0.76, 0.7),
    (1.35, 2.22, 0.92, 0.88, 0.8),
    (1.85, 2.2, 0.8, 0.78, 0.74),
    (2.28, 2.2, 0.34, 0.36, 0.36),
]
NAPE = [(0, 2.4, -1.0), (0, 2.95, -1.24), (0, 3.6, -1.62), (0, 4.24, -1.84), (0, 4.8, -2.0)]


def form():
    c = Clay()
    c.hull(TRUNK, 0.2, 2.1)
    c.rope(NAPE, [1.04, 0.84, 0.6, 0.45, 0.4], 0.4)
    c.blob((0, 4.94, -2.16), (0.42, 0.34, 0.62), 0.16)
    c.blob((0.24, 4.78, -2.3), (0.2, 0.22, 0.42), 0.14, twin=True)
    c.rope([(0, 5.0, -2.3), (0, 4.98, -2.74)], [0.24, 0.19], 0.14)
    c.blob((0.5, 4.93, -2.5), (0.2, 0.13, 0.22), 0.06, cut=True, twin=True)
    c.rope([(0.1, 5.03, -2.8), (0.3, 5.14, -2.6), (0.47, 5.21, -2.26), (0.44, 5.12, -1.86)], [0.05, 0.095, 0.1, 0.04], 0.07, twin=True)
    c.rope([(0.52, 2.8, -0.96), (0.9, 2.08, -0.98), (0.95, 1.5, -0.88)], [0.56, 0.54, 0.34], 0.3, twin=True)
    c.rope([(0.94, 1.62, -0.86), (0.91, 0.94, -1.08), (0.9, 0.34, -1.18)], [0.34, 0.225, 0.2], 0.12, twin=True)
    c.blob((0.9, 0.25, -1.2), (0.27, 0.22, 0.29), 0.1, twin=True)
    c.blob((0.58, 2.08, 1.36), (0.56, 0.92, 0.82), 0.35, turn=spun(pitch=-0.25), twin=True)
    c.rope([(0.68, 2.0, 1.2), (0.94, 1.44, 0.82)], [0.62, 0.42], 0.3, twin=True)
    c.rope([(0.96, 1.5, 0.84), (0.92, 1.1, 1.3), (0.88, 0.76, 1.72)], [0.36, 0.27, 0.19], 0.2, twin=True)
    c.rope([(0.88, 0.84, 1.78), (0.87, 0.5, 1.64), (0.86, 0.24, 1.5)], [0.2, 0.18, 0.19], 0.12, twin=True)
    c.blob((0.86, 0.18, 1.24), (0.31, 0.2, 0.46), 0.14, twin=True)
    for x in (-0.17, 0, 0.17):
        c.blob((0.86 + x, 0.14, 0.9 + abs(x) * 0.5), (0.11, 0.135, 0.18), 0.05, twin=True)
    c.rope([(0, 2.3, 1.95), (0, 2.02, 2.95), (0, 1.78, 3.85), (0, 1.98, 4.7), (0, 2.55, 5.3)], [0.27, 0.16, 0.125, 0.115, 0.12], 0.25)
    return c


def grid(cell):
    x = steps((0, cell * 0.75), (1.6, cell * 0.8))
    half = x + (x[1] - x[0]) * 0.5
    y = steps((-0.12, cell * 0.7), (1, cell * 0.8), (3, cell), (4.3, cell * 0.8), (4.6, cell * 0.6), (5.6, cell * 0.6))
    z = steps((-3.1, cell * 0.6), (-1.7, cell * 0.8), (2.2, cell), (5.7, cell * 0.8))
    return np.concatenate([-half[::-1], half]), y, z


def plume(root, way, up, long, wide, bend=0.12, rows=SCALE, tip=0.0, keel=0.26):
    way = unit(np.asarray(way, float))
    up = unit(np.asarray(up, float) - way * (np.asarray(up, float) @ way))
    side = np.cross(way, up)
    spot = lambda t: np.asarray(root, float) + way * long * t - up * bend * long * t * t + side * tip * long * t * t
    points = []
    for t, w in rows:
        at = spot(t)
        points += [at + side * wide * w, at + up * wide * keel * w, at - side * wide * w]
    points.append(spot(1))
    faces = []
    for i in range(len(rows) - 1):
        for j in (0, 1):
            p, q = i * 3 + j, (i + 1) * 3 + j
            faces += [(p, p + 1, q + 1), (p, q + 1, q)]
    last = len(rows) * 3
    faces += [(last - 3, last - 2, last), (last - 2, last - 1, last)]
    points, faces = np.array(points), np.array(faces)
    if (ranked(points, faces) @ up).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces, np.append(np.repeat([t for t, _ in rows], 3), 1.0)


def shore(f, start, way, far=2.4, count=241):
    way = unit(np.asarray(way, float))
    t = np.linspace(0, far, count)
    v = f(np.asarray(start, float) + t[:, None] * way)
    k = int(np.argmax(v > 0)) if (v > 0).any() else count - 1
    if k == 0:
        return np.asarray(start, float)
    return np.asarray(start, float) + way * (t[k - 1] + (t[1] - t[0]) * v[k - 1] / (v[k - 1] - v[k]))


def leaning(f, at, e=0.03):
    d = np.eye(3) * e
    return unit(np.array([f((at + d[i])[None])[0] - f((at - d[i])[None])[0] for i in range(3)]))


def beak(fine):
    n = 11 if fine else 6
    path = flow([(0, 4.98, -2.6), (0, 5.02, -2.84), (0, 4.96, -3.08), (0, 4.8, -3.25), (0, 4.56, -3.27)], n)
    top = tube(path, np.interp(np.linspace(0, 1, n), (0, 0.3, 0.6, 0.85, 1), (0.21, 0.185, 0.13, 0.06, 0.01)), 10 if fine else 6, flat=1.2, lead=(0, 1, 0))
    path = flow([(0, 4.78, -2.5), (0, 4.75, -2.78), (0, 4.75, -3.0)], 5 if fine else 3)
    low = tube(path, np.interp(np.linspace(0, 1, len(path)), (0, 0.6, 1), (0.17, 0.12, 0.02)), 8 if fine else 5, flat=0.6, lead=(0, 1, 0))
    return top, low


def talons(s, fine):
    out = []
    toe_sides, hook_sides = (7, 6) if fine else (4, 3)
    for turn, long in ((-0.52, 0.6), (0.0, 0.7), (0.52, 0.6), (math.pi, 0.42)):
        way = np.array((math.sin(turn), 0, -math.cos(turn)))
        base = np.array((0.9, 0.18, -1.22))
        toe = [base + way * 0.05, base + way * long * 0.58 + (0, 0.07, 0), base + way * long - (0, 0.03, 0)]
        hook = [toe[-1] - way * 0.06 + (0, 0.03, 0), toe[-1] + way * 0.16 + (0, 0.08, 0), toe[-1] + way * 0.34 - (0, 0.11, 0)]
        n = 4 if fine else 2
        out.append((tube(flow(toe, n), np.linspace(0.175, 0.14, n), toe_sides), False))
        out.append((tube(flow(hook, n + 1), np.linspace(0.115, 0.012, n + 1), hook_sides), True))
    return [((p * (s, 1, 1), f if s > 0 else f[:, ::-1]), hard) for (p, f), hard in out]


EYE = np.array((0.385, 4.955, -2.52))
GAZE = unit(np.array((0.74, 0.02, -0.67)))


def arc(x, y, r, a, b, n=9):
    return [(x + r * math.cos(math.radians(a + (b - a) * i / (n - 1))), y + r * math.sin(math.radians(a + (b - a) * i / (n - 1)))) for i in range(n)]


BRACE = [(0.66, 0.93), (0.52, 0.9), (0.47, 0.78), (0.47, 0.62), (0.42, 0.54), (0.3, 0.5), (0.42, 0.46), (0.47, 0.38), (0.47, 0.22), (0.52, 0.1), (0.66, 0.07)]
turned = lambda lines: [[(1 - x, y) for x, y in line] for line in lines]
SIGNS = [
    [BRACE],
    turned([BRACE]),
    [[(0.68, 0.86), (0.28, 0.5), (0.68, 0.14)]],
    turned([[(0.68, 0.86), (0.28, 0.5), (0.68, 0.14)]]),
    [[(0.12, 0.62), (0.44, 0.62)], [(0.12, 0.38), (0.44, 0.38)], [(0.58, 0.8), (0.9, 0.5), (0.58, 0.2)]],
    [[(0.68, 0.92), (0.32, 0.08)], [(0.24, 0.7), (0.24, 0.72)], [(0.76, 0.28), (0.76, 0.3)]],
    [[(0.5, 0.74), (0.5, 0.75)], [(0.52, 0.34), (0.5, 0.18), (0.4, 0.08)]],
    [arc(0.5, 0.7, 0.22, -90, 270, 13), [(0.5, 0.48), (0.5, 0.06)], [(0.5, 0.08), (0.74, 0.08)], [(0.5, 0.26), (0.68, 0.26)]],
    [[(0.5, 0.94), (0.5, 0.06)], [(0.2, 0.74), (0.5, 0.56), (0.8, 0.74)], [(0.28, 0.4), (0.5, 0.26), (0.72, 0.4)]],
    [arc(0.44, 0.5, 0.36, 50, 310), arc(0.56, 0.5, 0.3, 62, 298), [(0.8, 0.5), (0.81, 0.5)]],
    [[(0.18, 0.1), (0.5, 0.9), (0.82, 0.1)], [(0.32, 0.42), (0.68, 0.42)], [(0.5, 0.18), (0.5, 0.2)]],
    [[(0.42, 0.9), (0.3, 0.1)], [(0.7, 0.9), (0.58, 0.1)], [(0.14, 0.66), (0.88, 0.66)], [(0.12, 0.34), (0.86, 0.34)]],
    [arc(0.5, 0.68, 0.2, -30, 210), arc(0.5, 0.3, 0.2, 150, 390), [(0.33, 0.58), (0.67, 0.4)]],
    [[(0.14, 0.72), (0.32, 0.86), (0.5, 0.72), (0.68, 0.86), (0.86, 0.72)], [(0.14, 0.48), (0.32, 0.62), (0.5, 0.48), (0.68, 0.62), (0.86, 0.48)], [(0.5, 0.3), (0.5, 0.1)]],
    [[(0.5, 0.95), (0.62, 0.6), (0.95, 0.5), (0.62, 0.4), (0.5, 0.05), (0.38, 0.4), (0.05, 0.5), (0.38, 0.6), (0.5, 0.95)]],
    [arc(0.5, 0.5, 0.1, 0, 270, 7), arc(0.5, 0.5, 0.26, -90, 180, 11), arc(0.5, 0.5, 0.4, 60, 330, 15)],
]


def alphabet(cell=32, across=4):
    wide = cell * across
    out = np.zeros((wide, wide), np.uint8)
    x, y = np.meshgrid((np.arange(cell) + 0.5) / cell, (np.arange(cell) + 0.5) / cell)
    at = np.stack([(x - 0.5) * 1.3 + 0.5, (y - 0.5) * 1.3 + 0.5], -1)
    for k, lines in enumerate(SIGNS):
        far = np.full((cell, cell), 9.0)
        for line in lines:
            for a, b in zip(line[:-1], line[1:]):
                a, b = np.array(a), np.array(b)
                way = b - a
                t = np.clip(((at - a) @ way) / max(way @ way, 1e-9), 0, 1)
                far = np.minimum(far, np.linalg.norm(at - a - t[..., None] * way, axis=-1))
        row, col = divmod(k, across)
        out[row * cell:(row + 1) * cell, col * cell:(col + 1) * cell] = np.clip((1 - far / 0.3) * 255, 0, 255)
    return out
