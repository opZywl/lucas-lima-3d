import math
import numpy as np
from dragons_sculpt import carve, melt, mirrored, sculpted, steps
from dragons_shape import SIDES, flow
from life_shape import unit
from mata_shape import Beastie, blend, cable, folded, hexed, lump, smooth

SKIN, BLUSH, NOSE, STUBBLE, TIRED = hexed('#d59a6c'), hexed('#e0785a'), hexed('#dd8660'), hexed('#8d6a55'), hexed('#a86a68')
LINEN, VEST, SEAM, OLIVE = hexed('#c9b58e'), hexed('#7b4527'), hexed('#4d2b1c'), hexed('#434f78')
CURL, GREY, CORAL, GOLD = hexed('#3a2724'), hexed('#b3aab2'), hexed('#c94b38'), hexed('#cf8f2e')
NIGHT, STAR = hexed('#141238'), hexed('#cfe2ff')
EYE = np.array((0.079, 1.478, -0.19))
LOOK = unit((0.3, -0.02, -1.0))
BALL = 0.047
GRIP = np.array((0.46, 0.95, -0.1))
CROOK = [(0.0, 0.0), (0.012, 0.4), (-0.012, 0.8), (0.014, 1.2), (-0.004, 1.5), (0.012, 1.66), (0.075, 1.775), (0.165, 1.765), (0.2, 1.68)]
HOOK = np.array((0.46, 1.68, -0.3))
HOOD = (
    (0.236, 0.274, 1.49, -0.15), (0.276, 0.318, 1.49, -0.2), (0.298, 0.342, 1.497, -0.1), (0.3, 0.345, 1.494, 0.04),
    (0.28, 0.32, 1.482, 0.165), (0.225, 0.256, 1.46, 0.275), (0.132, 0.154, 1.4, 0.372), (0.055, 0.066, 1.3, 0.432), (0.012, 0.014, 1.19, 0.45))
LANTERN, LINING, CLOTH = 1, 2, 3


def eyeframe(s):
    out = LOOK * (s, 1, 1)
    lat = unit(np.cross(out, (0, 1, 0)))
    return out, lat, np.cross(lat, out)


def joints():
    out, frames, index = [], {}, {}

    def bone(name, parent, spot, frame=None):
        index[name] = len(out)
        out.append([name, index[parent] if parent else -1, *(round(float(v), 4) for v in spot)])
        if frame is not None:
            frames[name] = [round(float(v), 5) for v in np.asarray(frame).ravel()]

    bone('hips', None, (0, 0.66, 0.01))
    bone('spine', 'hips', (0, 0.8, 0.01))
    bone('chest', 'spine', (0, 0.97, 0.0))
    bone('neck', 'chest', (0, 1.18, 0.01))
    bone('head', 'neck', (0, 1.28, 0.01))
    for s, n in SIDES:
        bone('thigh' + n, 'hips', (0.092 * s, 0.62, 0.0))
        bone('shin' + n, 'thigh' + n, (0.1 * s, 0.36, -0.012))
        bone('foot' + n, 'shin' + n, (0.1 * s, 0.1, 0.0))
    for s, n in SIDES:
        bone('arm' + n, 'chest', (0.172 * s, 1.115, 0.0))
        bone('fore' + n, 'arm' + n, (0.285 * s, 0.915, 0.012))
        bone('hand' + n, 'fore' + n, (0.355 * s, 0.705, -0.03))
        bone('grip' + n, 'hand' + n, (0.378 * s, 0.64, -0.05))
    for s, n in SIDES:
        side, lat, up = eyeframe(s)
        turn = np.stack([lat, up, -side], 1)
        spot = EYE * (s, 1, 1)
        bone('eye' + n, 'head', spot, turn)
        bone('lid' + n, 'head', spot, turn)
        bone('brow' + n, 'head', (0.082 * s, 1.556, -0.19))
    bone('smile', 'head', (0, 1.36, -0.185))
    bone('talk', 'head', (0, 1.352, -0.18))
    bone('scarf1', 'chest', (0.08, 1.16, -0.18))
    bone('scarf2', 'scarf1', (0.1, 0.98, -0.245))
    bone('bag', 'hips', (-0.2, 0.74, 0.04))
    bone('hood', 'neck', (0, 1.27, 0.1))
    bone('tip', 'hood', (0, 1.42, 0.33))
    bone('staff', None, GRIP)
    bone('lamp', 'staff', HOOK)
    return out, frames


def skull(p):
    q = folded(p)
    head = lump(q, (0, 1.505, 0.005), (0.212, 0.222, 0.21))
    head = melt(head, lump(q, (0, 1.4, -0.035), (0.165, 0.14, 0.158)), 0.11)
    head = melt(head, lump(q, (0.105, 1.408, -0.13), (0.062, 0.05, 0.05)), 0.05)
    head = melt(head, lump(q, (0, 1.292, -0.128), (0.052, 0.036, 0.042)), 0.06)
    head = melt(head, cable(q, [(0, 1.51, -0.19), (0, 1.462, -0.232), (0, 1.424, -0.262)], [0.016, 0.026, 0.034]), 0.035)
    head = melt(head, lump(q, (0, 1.42, -0.266), (0.036, 0.031, 0.032)), 0.02)
    head = melt(head, lump(q, (0, 1.366, -0.142), (0.09, 0.046, 0.06)), 0.045)
    head = melt(head, lump(q, (0.216, 1.455, 0.012), (0.024, 0.054, 0.04)), 0.02)
    head = melt(head, lump(q, (0.085, 1.545, -0.178), (0.062, 0.02, 0.026)), 0.035)
    head = carve(head, lump(q, EYE + LOOK * 0.03, (0.06, 0.05, 0.036)), 0.03)
    return melt(head, cable(q, [(0, 1.14, 0.012), (0, 1.32, 0.008)], [0.078, 0.076]), 0.035)


def front(spots, back=0.05):
    spots = np.asarray(spots, float)
    out = np.column_stack([spots, np.full(len(spots), -0.4)])
    for _ in range(60):
        out[:, 2] += np.clip(skull(out), -0.01, 0.03) * 0.9
    return out


def mop(p):
    q = folded(p)
    hair = lump(q, (0, 1.555, 0.045), (0.232, 0.205, 0.205))
    for spot, r in (
            ((0.05, 1.735, -0.1), 0.062), ((0.14, 1.7, -0.115), 0.06), ((0.0, 1.765, 0.0), 0.066), ((0.095, 1.745, 0.015), 0.062), ((0.195, 1.635, -0.07), 0.054), ((0.16, 1.68, 0.03), 0.056),
            ((0.222, 1.56, -0.045), 0.044), ((0.215, 1.59, 0.045), 0.054), ((0.215, 1.48, 0.085), 0.052), ((0.05, 1.725, 0.105), 0.062), ((0.145, 1.655, 0.135), 0.06), ((0.055, 1.61, 0.19), 0.06),
            ((0.165, 1.55, 0.15), 0.058), ((0.0, 1.52, 0.205), 0.058), ((0.1, 1.45, 0.18), 0.056), ((0.0, 1.4, 0.17), 0.054), ((0.165, 1.4, 0.115), 0.048), ((0.08, 1.335, 0.13), 0.046)):
        hair = melt(hair, lump(q, spot, (r, r * 0.94, r)), 0.012)
    return carve(hair, lump(q, (0, 1.42, -0.21), (0.215, 0.27, 0.2)), 0.02)


def shell(b, rings, tie, share=None, shut=False, flip=False):
    rings = np.asarray(rings, float)
    m, n = rings.shape[:2]
    points = rings.reshape(-1, 3)
    faces = []
    for i in range(m - 1):
        for j in range(n if shut else n - 1):
            k = (j + 1) % n
            faces += [(i * n + j, i * n + k, (i + 1) * n + k), (i * n + j, (i + 1) * n + k, (i + 1) * n + j)]
    piece = b.add(points, faces, 'fur', tie, None if share is None else np.repeat(np.asarray(share, float), n))
    tri = piece.points[piece.faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    away = tri.mean(1) - piece.points.mean(0)
    if (flat * away).sum() * (-1 if flip else 1) < 0:
        piece.faces = piece.faces[:, ::-1]
        flat = -flat
    normal = np.zeros((len(points), 3))
    for k in range(3):
        np.add.at(normal, piece.faces[:, k], flat)
    piece.normals = unit(normal)
    return piece


def oval(y, rx, rz, n, z=0.0, power=2.0, start=0.0, end=math.tau, tilt=0.0):
    a = np.linspace(start, end, n, endpoint=end - start < math.tau - 1e-6)
    c, s = np.sin(a), -np.cos(a)
    k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
    return np.column_stack([c * k * rx, np.full(n, y) + tilt * s, s * k * rz + z])


def hoop(b, y, rx, rz, wide, thick, tie, n=14, z=0.0, power=2.0, tilt=0.0, far=8, tone=None):
    n = n if not b.level else far
    rings = [oval(y + dy * wide, rx + dr * thick, rz + dr * thick, n, z, power, tilt=tilt) for dy, dr in ((-0.5, 0.0), (-0.42, 1.0), (0.42, 1.0), (0.5, 0.0))]
    piece = shell(b, rings, tie, shut=True)
    if tone is not None:
        a = np.arctan2(piece.points[:, 0], -(piece.points[:, 2] - z))
        piece.tone = tone(a, piece.points)
    return piece


def face(b):
    far = b.level > 0
    grid = (mirrored(steps((0, 0.03), (0.27, 0.034))), steps((1.1, 0.045), (1.3, 0.032), (1.56, 0.032), (1.76, 0.05)), steps((-0.33, 0.026), (-0.14, 0.032), (0.24, 0.055)))
    if far:
        grid = (mirrored(steps((0, 0.05), (0.28, 0.05))), steps((1.1, 0.06), (1.78, 0.06)), steps((-0.34, 0.05), (0.26, 0.06)))
    care = lambda p: 0.6 + 2.2 * smooth(-0.05, -0.18, p[:, 2]) * smooth(1.24, 1.32, p[:, 1]) * smooth(1.62, 1.5, p[:, 1])
    points, faces, normals = sculpted(skull, grid, 560 if not far else 170, care)
    low = smooth(1.29, 1.2, points[:, 1])

    def tone(p, n):
        q = folded(p)
        out = np.broadcast_to(SKIN, p.shape)
        out = blend(out, STUBBLE, smooth(1.43, 1.36, q[:, 1]) * smooth(1.2, 1.28, q[:, 1]) * smooth(0.0, -0.08, q[:, 2]) * 0.5)
        out = blend(out, BLUSH, np.exp(-(np.linalg.norm((q - (0.118, 1.415, -0.16)) / (0.05, 0.036, 0.06), axis=1)) ** 2) * 0.55)
        out = blend(out, TIRED, np.exp(-(np.linalg.norm((q - (0.082, 1.428, -0.185)) / (0.042, 0.014, 0.05), axis=1)) ** 2) * 0.5)
        return blend(out, NOSE, smooth(-0.225, -0.27, q[:, 2]) * 0.8)

    head = b.skin(points, faces, normals, ['head'] * len(points), ['neck'] * len(points), 1 - low * 0.85, tone)
    head.group = 'face'
    for s, n in SIDES:
        eye(b, s, n)
    with b.dyed('mouth', group='face'):
        x = np.linspace(-0.072, 0.072, 9 if not far else 5)
        path = front(np.column_stack([x, 1.352 + 4.4 * x * x])) - (0, 0, 0.0015)
        b.cord(path, np.interp(np.abs(x), [0, 0.054, 0.072], [0.0085, 0.0075, 0.004]), 'fur', 'smile', n=4, out=(0, 0, -1), caps=(True, True))
        if not far:
            lips = front([(0, 1.35)])[0]
            b.ball(lips + (0, 0, 0.02), 0.036, 'talk', (1, 0.8, 0.66), n=9, rows=4)
            with b.dyed('tongue'):
                b.ball(lips + (0, -0.013, 0.012), 0.022, 'talk', (1, 0.6, 0.66), n=6, rows=3)
    grid = (mirrored(steps((0, 0.046), (0.31, 0.046))), steps((1.28, 0.046), (1.86, 0.046)), steps((-0.24, 0.046), (0.33, 0.05)))
    points, faces, normals = sculpted(mop, grid, 290 if not far else 100)

    def locks(p, n):
        q = folded(p)
        grey = smooth(0.15, 0.2, q[:, 0]) * smooth(1.66, 1.58, q[:, 1]) * smooth(0.1, 0.0, q[:, 2])
        return blend(np.broadcast_to(CURL, p.shape), GREY, np.maximum(grey * 0.85, smooth(-0.13, -0.17, q[:, 2]) * smooth(0.03, 0.08, p[:, 0]) * smooth(0.13, 0.1, p[:, 0]) * 0.6))

    b.skin(points, faces, normals, ['head'] * len(points), ['head'] * len(points), np.ones(len(points)), locks).group = 'hair'


def eye(b, s, n):
    far = b.level > 0
    out, lat, up = eyeframe(s)
    spot = EYE * (s, 1, 1)

    def disc(rings, count, wide, tall, swell, tone, tie, glow=0.0, shift=(0, 0)):
        with b.dyed(tone, glow, group='face'):
            points, faces = [], []
            for x, y in [(shift[0], shift[1])] + [(shift[0] + math.cos(a) * math.sin(r) * wide, shift[1] + math.sin(a) * math.sin(r) * tall) for r in rings for a in np.linspace(0, math.tau, count, endpoint=False)]:
                points.append(spot + (lat * x + up * y * 1.14 + out * math.sqrt(max(0.0, 1 - min(0.99, x * x + y * y))) * 0.62) * BALL * swell)
            for j in range(count):
                k = (j + 1) % count
                faces.append((0, 1 + j, 1 + k))
                for i in range(len(rings) - 1):
                    p, q = 1 + i * count, 1 + (i + 1) * count
                    faces += [(p + j, q + j, q + k), (p + j, q + k, p + k)]
            piece = b.add(points, faces, 'fur', tie)
            tri = piece.points[piece.faces[0]]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ out < 0:
                piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals

    disc((0.75, 1.45), 10 if not far else 6, 1, 1, 1, 'white', 'head', 0.12)
    disc((1.3,), 9 if not far else 6, 0.62, 0.62, 1.03, 'iris', 'eye' + n)
    if not far:
        disc((1.3,), 7, 0.37, 0.37, 1.055, 'ink', 'eye' + n)
        disc((1.3,), 5, 0.13, 0.13, 1.085, 'white', 'eye' + n, 0.9, (0.21 * (1 if lat[0] > 0 else -1), 0.1))
    cols = 7 if not far else 5
    rows = [(150, 1.16), (112, 1.16), (76, 1.17), (44, 1.17), (17, 1.15), (15, 0.99)] if not far else [(150, 1.2), (84, 1.28), (17, 1.2)]
    points, faces = [], []
    for turn, shut in rows:
        phi = math.radians(turn)
        for lam in np.radians(np.linspace(-84, 84, cols)):
            points.append(spot + (lat * math.sin(lam) + (out * math.cos(phi) * 0.64 + up * math.sin(phi) * 1.14) * math.cos(lam)) * BALL * shut)
    for i in range(len(rows) - 1):
        for j in range(cols - 1):
            a, c = i * cols + j, (i + 1) * cols + j
            faces += [(a, c, c + 1), (a, c + 1, a + 1)]
    with b.dyed('lid', group='face'):
        piece = b.add(points, faces, 'fur', 'lid' + n)
        tri = piece.points[piece.faces[0]]
        if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ (tri.mean(0) - spot) < 0:
            piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
    with b.dyed('curl', group='face'):
        path = front([(0.036 * s, 1.578), (0.072 * s, 1.588), (0.108 * s, 1.575), (0.14 * s, 1.545)]) - (0, 0, 0.004)
        b.cord(path, [0.013, 0.016, 0.013, 0.006], 'fur', 'brow' + n, n=5, out=(0, 0, -1), caps=(True, True))


def clothes(b):
    far = b.level > 0
    n = 12 if not far else 8
    table = ((0.6, 0.138, 0.11), (0.7, 0.146, 0.118), (0.8, 0.15, 0.12), (0.92, 0.158, 0.122), (1.03, 0.17, 0.122), (1.1, 0.168, 0.114), (1.15, 0.13, 0.1), (1.19, 0.076, 0.078))
    with b.dyed('linen'):
        rows = table if not far else table[::2] + table[-1:]
        shell(b, [oval(y, rx, rz, n, 0.008, 2.3) for y, rx, rz in rows], ('hips', 'spine', 'chest'), [np.interp(y, [0.66, 0.8, 0.97], [0, 1, 2]) for y, _, _ in rows], shut=True)
    with b.dyed('olive'):
        shell(b, [oval(y, rx, rz, n, 0.008, 2.2) for y, rx, rz in ((0.545, 0.1, 0.085), (0.575, 0.142, 0.118), (0.64, 0.152, 0.126), (0.7, 0.15, 0.124))], 'hips', shut=True)
    with b.dyed('vest'):
        gap = 0.34
        rows = [(0.675, 0.16, 0.134), (0.8, 0.162, 0.134), (0.92, 0.17, 0.136), (1.02, 0.179, 0.134), (1.09, 0.172, 0.122), (1.14, 0.126, 0.106)]
        rows = rows if not far else rows[::2] + rows[-1:]
        rings = []
        for i, (y, rx, rz) in enumerate(rows):
            open_ = gap + 0.35 * smooth(0.98, 1.13, y)
            ring = oval(y, rx, rz, n + 2, 0.008, 2.3, open_, math.tau - open_)
            ring[0] = oval(y, rx - 0.02, rz - 0.02, 3, 0.008, 2.3, open_ - 0.02, open_ + 1)[0]
            ring[-1] = ring[0] * (-1, 1, 1)
            rings.append(ring)
        shell(b, rings, ('hips', 'spine', 'chest'), [np.interp(y, [0.66, 0.8, 0.97], [0, 1, 2]) for y, _, _ in rows])
        if not far:
            for y in (0.76, 0.86, 0.96):
                with b.dyed('brass'):
                    b.ball((0.052, y, -0.137 - 0.008 * (y > 0.8)), 0.011, 'spine' if y < 0.9 else 'chest', (1, 1, 0.6), n=5, rows=3)
    with b.dyed('belt'):
        hoop(b, 0.685, 0.154, 0.128, 0.042, 0.016, 'hips', z=0.008, power=2.3)
        if not far:
            with b.dyed('brass'):
                shell(b, [oval(0, 0.026 * k, 0.022 * k, 4, 0, 2.0, 0.785, 0.785 + math.tau)[:, [0, 2, 1]] + (0, 0.685, z) for k, z in ((1.0, -0.14), (1.0, -0.153), (0.5, -0.155))], 'hips', shut=True)
    satchel(b)


def satchel(b):
    far = b.level > 0
    with b.dyed('leather'):
        at = np.array((-0.2, 0.62, 0.045))
        n = 8 if not far else 6
        rows = ((-0.09, 0.7), (-0.075, 0.95), (0.03, 1.0), (0.062, 0.92))
        shell(b, [np.column_stack([oval(0, 0.045 * k, 0.09 * k, n, 0, 3.2)[:, 0], np.full(n, y), oval(0, 0.045 * k, 0.09 * k, n, 0, 3.2)[:, 2]]) + at for y, k in rows], 'bag', shut=True)
        with b.dyed('vest'):
            shell(b, [np.column_stack([oval(0, 0.05 * k, 0.096 * k, n, 0, 3.2)[:, 0], np.full(n, y), oval(0, 0.05 * k, 0.096 * k, n, 0, 3.2)[:, 2]]) + at for y, k in ((0.0, 1.03), (0.05, 1.03), (0.072, 0.9), (0.078, 0.2))], 'bag', shut=True)
        path = [(-0.222, 0.68, 0.0), (-0.172, 0.82, -0.115), (-0.03, 0.985, -0.158), (0.09, 1.105, -0.134), (0.128, 1.165, -0.02), (0.08, 1.12, 0.12), (-0.05, 0.96, 0.152), (-0.17, 0.8, 0.12), (-0.225, 0.68, 0.09)]
        path = flow(path, 15 if not far else 7)
        with b.dyed('belt'):
            b.cord(path, 0.018, 'fur', ('hips', 'spine', 'chest'), [np.interp(y, [0.66, 0.8, 0.97], [0, 1, 2]) for y in path[:, 1]], n=4, out=(0, 0, 1), flat=0.42)
    if far:
        return
    with b.dyed('bone'):
        low, high = np.array((-0.205, 0.66, 0.075)), np.array((-0.235, 0.83, 0.11))
        b.cord([low, high], [0.017, 0.017], 'fur', 'bag', n=5)
        for k in (-1, 1):
            b.ball(high + np.array((0.0, 0.01, 0.02)) * (1, 1, k), 0.024, 'bag', n=6, rows=4)
    with b.dyed('cream'):
        a = np.linspace(0, math.tau, 8, endpoint=False)
        spot = np.array((0.175, 0.7, 0.045))
        shell(b, [np.column_stack([np.full(8, x), np.sin(a) * r, np.cos(a) * r]) + spot for x, r in ((-0.02, 0.036), (0.045, 0.038), (0.047, 0.014))], 'hips', shut=True)


def arms(b):
    far = b.level > 0
    for s, n in SIDES:
        ties = ('chest', 'arm' + n, 'fore' + n, 'hand' + n)
        side = lambda path: np.asarray(path, float) * (s, 1, 1)
        with b.dyed('linen'):
            b.cord(side([(0.12, 1.12, 0.004), (0.178, 1.108, 0.0), (0.232, 1.015, 0.004), (0.284, 0.918, 0.01), (0.305, 0.86, 0.0)]), [0.05, 0.064, 0.058, 0.052, 0.054], 'fur', ties, [0.35, 1, 1, 1.5, 2], n=8, far=5, caps=(True, False))
            b.cord(side([(0.3, 0.876, 0.004), (0.303, 0.868, 0.002), (0.32, 0.815, -0.008), (0.322, 0.807, -0.01)]), [0.05, 0.061, 0.059, 0.044], 'fur', ties, [2, 2, 2, 2], n=8, far=5)
        with b.dyed('skin'):
            b.cord(side([(0.314, 0.83, -0.006), (0.345, 0.735, -0.024)]), [0.043, 0.036], 'fur', ties, [2, 2.1], n=7, far=4)
        with b.dyed('glove'):
            b.cord(side([(0.34, 0.752, -0.021), (0.343, 0.742, -0.023), (0.356, 0.702, -0.031), (0.37, 0.662, -0.042), (0.38, 0.628, -0.052)]), [0.034, 0.045, 0.043, 0.05, 0.044], 'fur', ties, [2.1, 2.2, 3, 3, 3], n=8, far=5, flat=0.84, out=(1, 0, 0), caps=(False, True))
        with b.dyed('skin'):
            tie = 'grip' + n
            if far:
                b.ball(side((0.39, 0.6, -0.066)), 0.04, tie, (0.8, 1, 1), n=5, rows=3)
                continue
            for k, (z, long) in enumerate(((-0.092, 0.9), (-0.066, 1.0), (-0.04, 0.96), (-0.016, 0.82))):
                root = np.array((0.384, 0.632, z + 0.004))
                b.cord(side([root, root + (0.012, -0.032 * long, -0.004), root + (0.004, -0.066 * long, -0.006)]), [0.0175, 0.017, 0.011], 'fur', tie, n=4, caps=(False, True))
            b.cord(side([(0.352, 0.68, -0.07), (0.346, 0.648, -0.103), (0.352, 0.618, -0.118)]), [0.019, 0.018, 0.012], 'fur', 'hand' + n, n=5, caps=(False, True))


def legs(b):
    far = b.level > 0
    for s, n in SIDES:
        side = lambda path: np.asarray(path, float) * (s, 1, 1)
        with b.dyed('olive'):
            b.cord(side([(0.088, 0.66, 0.004), (0.093, 0.56, 0.0), (0.1, 0.4, -0.01), (0.1, 0.33, -0.012), (0.1, 0.22, -0.002)]), [0.086, 0.09, 0.076, 0.073, 0.066], 'fur', ('thigh' + n, 'shin' + n), [0, 0, 0.35, 0.8, 1], n=8, far=5)
        with b.dyed('boot'):
            b.cord(side([(0.1, 0.27, -0.004), (0.1, 0.17, 0.004), (0.1, 0.085, 0.01)]), [0.07, 0.062, 0.062], 'fur', ('shin' + n, 'foot' + n), [0, 0.3, 1], n=8, far=5)
            rows = ((0.092, 0.03, 0.05), (0.075, 0.05, 0.085), (0.02, 0.063, 0.105), (-0.06, 0.066, 0.088), (-0.13, 0.066, 0.07), (-0.178, 0.05, 0.055), (-0.196, 0.022, 0.032))
            count = 8 if not far else 6
            a = np.linspace(0, math.tau, count, endpoint=False) + math.pi / count
            c, t = np.cos(a), np.sin(a)
            k = (np.abs(c) ** 2.6 + np.abs(t) ** 2.6) ** (-1 / 2.6)
            rings = [np.column_stack([0.1 + 0.004 * smooth(0, -0.15, z) + c * k * w, 0.008 + h * (0.5 + 0.5 * t * k), np.full(count, z)]) for z, w, h in (rows if not far else rows[::2])]
            piece = b.loft(side(rings) if s > 0 else side(rings)[:, ::-1], 'fur', 'foot' + n)
            piece.tone = blend(piece.tone, SEAM, smooth(0.03, 0.018, piece.points[:, 1]))
        with b.dyed('cuff'):
            b.cord(side([(0.1, 0.225, 0.0), (0.1, 0.23, -0.002), (0.1, 0.295, -0.004), (0.1, 0.3, -0.004)]), [0.066, 0.083, 0.087, 0.068], 'fur', 'shin' + n, n=8, far=5)


def scarf(b):
    far = b.level > 0
    count, around = (15, 6) if not far else (8, 4)
    turn = np.linspace(0, math.tau, count)
    middle = np.column_stack([np.sin(turn) * 0.158, 1.232 - 0.03 * np.cos(turn), -np.cos(turn) * 0.156 + 0.012])
    rings = []
    for a, spot in zip(turn, middle):
        out = np.array((math.sin(a), 0, -math.cos(a)))
        fat = 0.05 + 0.007 * math.sin(a * 3 + 1)
        rings.append([spot + out * math.cos(t) * fat * 0.9 + np.array((0, math.sin(t) * fat, 0)) for t in np.linspace(0, math.tau, around, endpoint=False)])
    dye = lambda i: 'gold' if i % 2 == 0 else 'coral'
    part = 2 if not far else 1
    for i in range(0, count - 1, part):
        with b.dyed(dye(i // part)):
            piece = shell(b, np.array(rings[i:i + part + 1]), 'neck', shut=True)
            piece.joints[:, 1] = b.index['chest']
            piece.weights[:] = 0.4
            piece.normals = unit(piece.points - np.repeat(middle[i:i + part + 1], around, 0))
            tri = piece.points[piece.faces[0]]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ piece.normals[piece.faces[0]].sum(0) < 0:
                piece.faces = piece.faces[:, ::-1]
    with b.dyed('gold'):
        for dx, long, wide in ((0.0, 1.0, 0.052), (0.056, 0.78, 0.048)) if not far else ((0.02, 1.0, 0.06),):
            t = np.linspace(0, 1, 8 if not far else 4)
            drop = np.array([np.interp(t, [0, 0.22, 0.6, 1], row) for row in ([0.062 + dx * 0.7, 0.078 + dx, 0.092 + dx * 1.2, 0.096 + dx * 1.3], [1.205, 1.205 - 0.1 * long, 1.205 - 0.27 * long, 1.205 - 0.45 * long], [-0.17, -0.228, -0.252, -0.236])]).T
            strip = np.array([[p + (-wide, 0, 0.012), p + (0, 0, -0.014), p + (wide, 0, 0.018), p + (0, 0, 0.012)] for p in drop])
            for i in range(len(t) - 1):
                with b.dyed(dye(i)):
                    b.loft(strip[i:i + 2], 'fur', ('chest', 'scarf1', 'scarf2'), t[i:i + 2] * 2, (False, i == len(t) - 2))
            for q in np.linspace(-0.8, 0.8, 5) if not far else ():
                foot = drop[-1] + (q * wide, 0.004, 0)
                b.cord([foot, foot + (q * 0.004, -0.045, 0.002)], [0.0065, 0.004], 'fur', 'scarf2', n=3, caps=(False, True))


def cowl(b):
    far = b.level > 0
    cols = 13 if not far else 8
    a = np.radians(np.linspace(-132, 132, cols))
    rows = HOOD if not far else HOOD[1::2] + HOOD[-1:]
    outer = np.array([np.column_stack([np.sin(a) * rx, cy + np.cos(a) * ry, np.full(cols, cz) + 0.05 * (1 - np.cos(a)) * (rx > 0.2)]) for rx, ry, cy, cz in rows])
    share = np.interp([row[3] for row in rows], [-0.3, 0.2, 0.42], [0, 0, 1])
    with b.dyed('cloth', kind=CLOTH):
        shell(b, outer, ('hood', 'tip'), share)
        rings = []
        for y, rx, rz, z in ((1.262, 0.15, 0.142, 0.015), (1.2, 0.205, 0.182, 0.02), (1.12, 0.262, 0.214, 0.022), (1.03, 0.29, 0.236, 0.022), (1.02, 0.28, 0.226, 0.022)):
            rings.append(oval(y, rx, rz, cols + 2, z, 2.1, 0.2, math.tau - 0.2, 0.02))
        shell(b, rings, ('neck', 'chest'), [0.5, 0.85, 1, 1, 1])
    with b.dyed('night', kind=LINING):
        inner = outer[1:].copy() if not far else outer.copy()
        middle = np.array([(0, cy, 0) for _, _, cy, _ in rows])[1 if not far else 0:, None]
        inner[..., :2] = (inner[..., :2] - middle[..., :2]) * 0.945 + middle[..., :2]
        shell(b, inner, ('hood', 'tip'), share[1 if not far else 0:], flip=True)
    with b.dyed('brass'):
        turn = np.linspace(math.radians(-35), math.radians(215), 9 if not far else 5) + math.radians(35)
        path = [(-0.012 + math.cos(q) * 0.034, 1.112 + math.sin(q) * 0.036, -0.226) for q in turn]
        b.cord(path, np.interp(np.linspace(-1, 1, len(path)), [-1, 0, 1], [0.003, 0.0155, 0.003]), 'fur', 'chest', n=5, far=3, out=(0, 0, -1), flat=0.6, caps=(True, True))


def staff(b):
    far = b.level > 0
    path = np.array([(GRIP[0] + 0.012 * math.sin(y * 5), y, GRIP[2] - ahead) for ahead, y in CROOK])
    path = flow(path, 15 if not far else 7)
    t = np.linspace(0, 1, len(path))
    with b.dyed('wood', kind=0):
        b.cord(path, np.interp(t, [0, 0.03, 0.75, 1], [0.014, 0.02, 0.023, 0.014]), 'fur', 'staff', n=5, far=4, caps=(True, True))
        if not far:
            with b.dyed('cuff'):
                hoop(b, 0.94, 0.024, 0.024, 0.13, 0.006, 'staff', n=6, z=0).points[:] += (GRIP[0], 0, GRIP[2])
    x, y, z = HOOK
    put = lambda rows, n: [np.column_stack([np.sin(q) * r, np.full(n, h), np.cos(q) * r]) + (x, y, z) for q in [np.linspace(0, math.tau, n, endpoint=False)] for r, h in rows]
    n = 7 if not far else 5
    with b.dyed('brass', kind=LANTERN, group='lamp'):
        if not far:
            b.cord([(x, y + 0.012, z), (x, y - 0.06, z)], 0.006, 'fur', 'lamp', n=3)
        shell(b, put(((0.01, -0.052), (0.022, -0.06), (0.034, -0.085), (0.075, -0.118), (0.08, -0.13), (0.055, -0.134)) if not far else ((0.012, -0.055), (0.078, -0.124), (0.055, -0.134)), n), 'lamp', shut=True)
        shell(b, put(((0.05, -0.29), (0.074, -0.294), (0.076, -0.318), (0.05, -0.33), (0.012, -0.332)) if not far else ((0.05, -0.29), (0.076, -0.3), (0.04, -0.33)), n), 'lamp', shut=True)
        for k in range(4 if not far else 0):
            q = k * math.pi / 2 + math.pi / 8
            b.cord([(x + math.sin(q) * 0.07, y - 0.126, z + math.cos(q) * 0.07), (x + math.sin(q) * 0.074, y - 0.21, z + math.cos(q) * 0.074), (x + math.sin(q) * 0.068, y - 0.3, z + math.cos(q) * 0.068)], 0.006, 'fur', 'lamp', n=3)
    with b.dyed('glass', 0.62, kind=LANTERN, group='lamp'):
        shell(b, put(((0.044, -0.13), (0.059, -0.16), (0.063, -0.21), (0.058, -0.262), (0.046, -0.294)), n), 'lamp', shut=True)
    with b.dyed('flame', 1.0, kind=LANTERN, group='lamp'):
        b.ball((x, y - 0.215, z), 0.026, 'lamp', (1, 1.5, 1), n=6, rows=4)


def keeper(level):
    rig, frames = joints()
    b = Beastie(rig, level, {
        'fur': SKIN, 'skin': SKIN, 'white': '#fffaf0', 'iris': '#7a4a22', 'ink': '#120c14', 'lid': '#c4855c', 'mouth': '#6a2624', 'tongue': '#e0705e', 'curl': CURL, 'linen': LINEN, 'vest': VEST,
        'belt': SEAM, 'olive': OLIVE, 'boot': '#8f5530', 'cuff': '#c99a62', 'leather': '#a9693a', 'bone': '#f6ecd2', 'cream': '#f7f0df', 'glove': '#5f4b45', 'gold': GOLD, 'coral': CORAL, 'cloth': '#ffffff', 'night': NIGHT,
        'wood': '#6d4630', 'brass': '#e0a63c', 'glass': '#ffc65c', 'flame': '#fff0b8'})
    b.frames, b.rig = frames, rig
    face(b)
    clothes(b)
    arms(b)
    legs(b)
    scarf(b)
    cowl(b)
    staff(b)
    return b


def finish(b):
    for piece in b.pieces:
        if piece.group == 'lamp':
            piece.shade = np.ones(len(piece.points))


VIEWS = [((1.5, 1.7, -4.2), (0.05, 0.95, 0)), ((0, 1.5, -1.75), (0, 1.42, 0)), ((4.2, 1.5, -0.6), (0, 0.95, 0)), ((-2.6, 2.0, 3.2), (0, 0.95, 0)), ((0.75, 1.55, -1.5), (0.02, 1.38, 0)), ((-1.6, 1.0, -1.9), (0, 0.7, 0))]
