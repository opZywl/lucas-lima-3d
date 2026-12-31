import math
import numpy as np
from life_shape import TAU, Beast, leaned, smooth, turned, unit
from sky_zoo import SIDES, at, lerp, rig, wing

UP = 1.12
C, S = math.cos(-UP), math.sin(-UP)


class Fowl(Beast):
    def few(self, n, least=5):
        share, floor = ((0.76, 1.0), (0.44, 0.62), (0.3, 0.45))[self.level]
        return max(3, int(round(least * floor)), int(round(n * share)))

    def leaf(self, root, tip, wide, thick, zone, tie, share=None, facing=(0, 0, -1), shape=((0.0, 0.55), (0.28, 0.95), (0.55, 1.0), (0.8, 0.66), (1.0, 0.1)), n=8, bow=0.0):
        if self.level and len(shape) > 3:
            shape = (shape[0], max(shape[1:-1], key=lambda row: row[1]), shape[-1])
        return super().leaf(root, tip, wide, thick, zone, tie, share, facing, shape, 7 if self.level else n, bow)


def laid(points):
    p = np.asarray(points, float)
    return np.stack([p[..., 0], p[..., 1] * C - p[..., 2] * S, p[..., 1] * S + p[..., 2] * C], -1)


OWLS = {
    'post': {
        'body': ((-0.4, 0.02, 0.1, 0.09), (-0.365, 0.02, 0.2, 0.18), (-0.28, 0.015, 0.275, 0.255), (-0.15, 0.01, 0.325, 0.305), (0.0, 0.01, 0.335, 0.312), (0.12, 0.01, 0.31, 0.288), (0.2, 0.01, 0.25, 0.235)),
        'neck': 0.12, 'skull': (0, 0.25, 0.005), 'head': (0.35, 0.275, 0.305),
        'eye': (0.142, 0.262, -0.222), 'look': (0.26, 0.03, -0.96), 'ball': 0.12, 'pupil': 0.07, 'disc': 0.176,
        'beak': (0.215, -0.335, 0.05), 'ear': ((0.205, 0.415, 0.0), (0.325, 0.655, 0.02), 0.078, 0.036),
        'brow': None, 'arm': (0.235, 0.1, 0.02), 'wing': ((0.52, 0.09, -0.12), (0.93, 0.065, 0.0), 0.165, 0.092), 'fold': ((0.3, 0.14, 0.02), (0.215, -0.36, 0.17), 0.17, 0.05),
        'leg': 0.125, 'toe': 0.031, 'sole': 0.49
    },
    'judge': {
        'body': ((-0.42, 0.02, 0.08, 0.08), (-0.385, 0.02, 0.165, 0.155), (-0.29, 0.02, 0.235, 0.22), (-0.15, 0.02, 0.28, 0.262), (0.0, 0.015, 0.292, 0.272), (0.13, 0.01, 0.268, 0.25), (0.22, 0.01, 0.21, 0.2)),
        'neck': 0.15, 'skull': (0, 0.275, 0.0), 'head': (0.292, 0.222, 0.255),
        'eye': (0.122, 0.272, -0.186), 'look': (0.3, 0.0, -0.95), 'ball': 0.098, 'pupil': 0.054, 'disc': 0.142,
        'beak': (0.225, -0.285, 0.05), 'ear': ((0.17, 0.415, -0.03), (0.35, 0.72, 0.06), 0.082, 0.04),
        'brow': ((0.018, 0.272, -0.322), (0.292, 0.452, -0.135), 0.06, 0.05), 'arm': (0.205, 0.12, 0.02), 'wing': ((0.52, 0.09, -0.12), (1.04, 0.07, 0.0), 0.17, 0.09), 'fold': ((0.262, 0.15, 0.03), (0.17, -0.42, 0.19), 0.16, 0.048),
        'leg': 0.112, 'toe': 0.034, 'sole': 0.5
    },
    'owlet': {
        'body': ((-0.36, 0.01, 0.12, 0.11), (-0.33, 0.01, 0.235, 0.22), (-0.24, 0.01, 0.33, 0.315), (-0.1, 0.01, 0.385, 0.365), (0.04, 0.005, 0.39, 0.37), (0.16, 0.0, 0.35, 0.335), (0.24, 0.0, 0.28, 0.27)),
        'neck': 0.08, 'skull': (0, 0.2, 0.0), 'head': (0.375, 0.275, 0.345),
        'eye': (0.165, 0.2, -0.262), 'look': (0.28, 0.06, -0.95), 'ball': 0.15, 'pupil': 0.1, 'disc': 0.19,
        'beak': (0.125, -0.375, 0.042), 'ear': None,
        'brow': None, 'arm': (0.28, 0.06, 0.02), 'wing': ((0.44, 0.07, -0.1), (0.66, 0.05, 0.0), 0.14, 0.08), 'fold': ((0.36, 0.06, 0.02), (0.33, -0.24, 0.12), 0.12, 0.045),
        'leg': 0.14, 'toe': 0.036, 'sole': 0.44
    }
}


def owl_rig(o):
    ex, ey, ez = o['eye']
    out = unit(o['look'])
    front = np.array((ex, ey, ez)) + out * o['ball'] * 0.88
    brow = o['brow'][0] if o['brow'] else (ex, ey + 0.1, ez - 0.05)
    beak = o['beak']
    stand = {
        'body': (0, 0, 0), 'neck': (0, o['neck'] - 0.05, 0), 'head': (0, o['neck'], 0), 'jaw': (0, beak[0] - 0.045, beak[1] + 0.03), 'tail': (0, -0.27, 0.19),
        'arm?': o['arm'], 'leg?': (o['leg'], -0.34, -0.02), 'fold?': o['fold'][0], 'eye?': o['eye'], 'pupil?': front, 'lid?': o['eye'], 'brow?': brow,
        'letter': (0, beak[0] - 0.07, beak[1] - 0.02), 'bag': (0.27, 0.0, 0.0)
    }
    parents = {'body': None, 'neck': 'body', 'head': 'neck', 'jaw': 'head', 'tail': 'body', 'arm?': 'body', 'leg?': 'body', 'fold?': 'body', 'eye?': 'head', 'pupil?': 'eye?', 'lid?': 'head', 'brow?': 'head', 'letter': 'head', 'bag': 'body'}
    rows = []
    for name in ('body', 'neck', 'head', 'jaw', 'tail', 'arm?'):
        rows.append((name, parents[name], *(round(float(v), 4) for v in laid(stand[name]))))
    rows.append(('hand?', 'arm?', *o['wing'][0]))
    for name in ('leg?', 'fold?', 'eye?', 'pupil?', 'lid?', 'brow?', 'letter', 'bag'):
        rows.append((name, parents[name], *(round(float(v), 4) for v in laid(stand[name]))))
    return rig(*rows)


BROOM = rig(('body', None, 0, 0, 0), ('tip', 'body', 0, 0, -0.55), ('lamp', 'tip', 0.02, -0.02, -1.0), ('brush', 'body', 0, 0, 0.6), ('fanU', 'brush', 0, 0.05, 0.75), ('fanD', 'brush', 0, -0.05, 0.75), ('fan?', 'brush', 0.05, 0, 0.75), *((f'spark{i}', 'body', 0, 0, 0) for i in range(8)))
CAPE = rig(('body', None, 0, 0, 0), ('c1', 'body', 0, 0, 0.2), ('c2', 'c1', 0, 0, 0.46), ('c3', 'c2', 0, 0, 0.72), ('c4', 'c3', 0, 0, 0.98), ('c5', 'c4', 0, 0, 1.22))
HAT = rig(('body', None, 0, 0, 0), ('h1', 'body', 0, 0.2, 0.01), ('h2', 'h1', 0, 0.42, 0.05), ('h3', 'h2', 0.03, 0.61, 0.17))

RIGS = {**{name: owl_rig(o) for name, o in OWLS.items()}, 'broom': BROOM, 'cape': CAPE, 'hat': HAT}


def egg(b, rows, zone, tie, share=None, n=18, power=2.0):
    a = np.linspace(0, TAU, b.few(n, 9), endpoint=False)
    c, s = np.cos(a), np.sin(a)
    if power != 2.0:
        k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
        c, s = c * k, s * k
    rows = rows if not b.level or len(rows) < 5 else (rows[0], *rows[1:-1:2], rows[-1])
    return b.loft([np.stack([c * w, np.full(len(a), y), z + s * d], 1) for y, z, w, d in rows], zone, tie, None if share is None else [share(r[0]) for r in rows])


def dome(b, mid, r, zone, tie, n=14, rows=5):
    n, rows = b.few(n, 8), max(3, b.few(rows, 3))
    a = np.linspace(0, TAU, n, endpoint=False)
    rings = [np.stack([np.cos(a) * math.cos(q), np.full(n, math.sin(q)), np.sin(a) * math.cos(q)], 1) * r + np.asarray(mid, float) for q in np.linspace(-0.08, math.pi / 2 * 0.86, rows)]
    return b.loft(rings, zone, tie, caps=(False, True))


def jack(b, r, zone, tie, mid=(0, 0, 0), inner=0.3):
    tips = [np.array(v, float) * r for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    if b.level:
        r *= 0.86
        points = [np.array(v, float) * r for v in ((0, 1, 0), (0, -1, 0), (1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1))]
        return b.add(np.array(points) + np.asarray(mid, float), [f for i in range(4) for f in ((0, 2 + (i + 1) % 4, 2 + i), (1, 2 + i, 2 + (i + 1) % 4))], zone, tie)
    pits = {(x, y, z): np.array((x, y, z), float) * r * inner for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)}
    points, faces = [], []
    for axis in range(3):
        for sign in (1, -1):
            tip = tips[axis * 2 + (sign < 0)]
            u, v = (axis + 1) % 3, (axis + 2) % 3
            ring = []
            for a, c in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
                key = [0, 0, 0]
                key[axis], key[u], key[v] = sign, a, c
                ring.append(pits[tuple(key)])
            for i in range(4):
                k = len(points)
                points += [tip, ring[i], ring[(i + 1) % 4]] if sign > 0 else [tip, ring[(i + 1) % 4], ring[i]]
                faces.append((k, k + 1, k + 2))
    piece = b.add(np.array(points) + np.asarray(mid, float), faces, zone, tie)
    return piece


def star(b, mid, r, thick, zone, tie, facing=(0, 0, -1), turn=0.0, inner=0.45, tips=5):
    a = np.arange(tips * 2) * math.pi / tips + turn
    rim = np.stack([np.sin(a), np.cos(a)], 1) * np.where(np.arange(tips * 2) % 2, inner, 1.0)[:, None] * r
    out = unit(np.asarray(facing, float))
    lat = unit(np.cross((0, 1, 0) if abs(out[1]) < 0.9 else (0, 0, 1), out))
    up = np.cross(out, lat)
    mid = np.asarray(mid, float)
    n = tips * 2
    points = np.vstack([mid + rim[:, :1] * lat + rim[:, 1:] * up, [mid + out * thick], [mid - out * thick * 0.6]])
    faces = [(i, (i + 1) % n, n) for i in range(n)] + [((i + 1) % n, i, n + 1) for i in range(n)]
    return b.add(points, faces, zone, tie)


def slab(b, mid, half, zone, tie, yaw=0.0, pitch=0.0, roll=0.0, soft=0.25, n=14, power=5.0):
    a = np.linspace(0, TAU, b.few(n, 8), endpoint=False)
    c, s = np.cos(a), np.sin(a)
    k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
    c, s = c * k, s * k
    x, y, z = half
    edge = min(x, y) * soft
    rings = []
    for w, q in ((-1, 1), (-0.6, 0), (0.6, 0), (1, 1)):
        rings.append(turned(np.stack([c * (x - edge * q), s * (y - edge * q), np.full(len(a), w * z)], 1), yaw, pitch, roll) + np.asarray(mid, float))
    return b.loft(rings, zone, tie)


def face(b, o):
    out = unit(o['look'])
    for s, n in SIDES:
        way = at(s, *out)
        eye = at(s, *o['eye'])
        ball = o['ball']
        b.bead(eye + way * ball * 0.12 + (0, -0.004, 0), o['disc'], 'soft', 'head', 16, 5, (1, 0.42, 1.06), up=way)
        if not b.level:
            b.ring(eye + way * ball * 0.42 + (0, -0.004, 0), o['disc'] * 0.93, 0.013, 'mark', 'head', 20, 5, way)
        b.bead(eye, ball, 'bell', 'head', 16, 9)
        b.bead(eye + way * ball * 0.86, o['pupil'], 'ink', f'pupil{n}', 14, 5, (1, 0.42, 1.08), up=way)
        if not b.level:
            side = unit(np.cross((0, 1, 0), way))
            b.bead(eye + way * ball * 1.13 + np.array((0, 0.3, 0)) * o['pupil'] + side * o['pupil'] * 0.26, o['pupil'] * 0.27, 'white', f'eye{n}', 7, 4, (1, 0.5, 1), up=way)
        dome(b, eye, ball * 1.075, 'fur', f'lid{n}')
    y, z, r = o['beak']
    b.tube([(0, y, z + 0.02), (0, y - 0.03, z - 0.028), (0, y - 0.078, z - 0.02)], [r, r * 0.82, r * 0.24], 'horn', 'head', n=9)
    b.bead((0, y - 0.052, z + 0.012), r * 0.6, 'horn', 'jaw', 8, 4, (1, 0.6, 1.1))


def plumes(b, o):
    root, tip, wide, thick = o['fold']
    for s, n in SIDES:
        a, e = at(s, *root), at(s, *tip)
        b.leaf(a + (0, 0.05, 0), e, wide, thick, lambda t, k: 'dark' if t > 0.62 else 'fur', f'fold{n}', facing=at(s, 1, 0.12, -0.25), shape=((0, 0.42), (0.14, 0.86), (0.36, 1.0), (0.62, 0.86), (0.84, 0.5), (1, 0.1)), n=10, bow=0.04)
        if not b.level:
            for i, q in enumerate((0.0, 0.5, 1.0)):
                low = lerp(a, e, 0.5) + at(s, 0.012, 0, (0.09 - 0.085 * i))
                b.leaf(low, e + at(s, 0.01, 0.07 - 0.075 * q + 0.02, 0.05 - 0.07 * i), wide * 0.36, thick * 0.55, 'dark', f'fold{n}', facing=at(s, 1, 0.1, -0.2), shape=((0, 0.6), (0.5, 1.0), (0.85, 0.8), (1, 0.2)), n=7, bow=0.02)


def stand_on(b, o):
    sole, toe, x = -o['sole'], o['toe'], o['leg']
    for s, n in SIDES:
        b.bead(at(s, x, -0.345, -0.015), 0.108, 'soft', f'leg{n}', 11, 6, (1, 0.8, 1.02))
        foot = at(s, x, sole + toe, -0.02)
        if b.level:
            b.bead(foot + (0, 0.01, -toe * 1.4), toe * 2.5, 'horn', f'leg{n}', 9, 5, (0.8, 0.62, 1.1))
            continue
        b.tube([at(s, x, -0.38, -0.015), foot], [toe * 1.25, toe * 1.05], 'horn', f'leg{n}', n=7, ends=(False, False))
        for turn in (-0.5, 0.0, 0.5):
            way = np.array((math.sin(turn), 0, -math.cos(turn)))
            b.tube([foot, foot + way * toe * 3.4 + (0, -toe * 0.06, 0)], [toe * 1.05, toe * 0.84], 'horn', f'leg{n}', n=7)
        b.tube([foot, foot + (0, -toe * 0.06, toe * 2.4)], [toe * 0.95, toe * 0.7], 'horn', f'leg{n}', n=6)


def bar(b, o, y, wide, tall, zone='mark', depth=0.0):
    rows = np.array(o['body'])
    w, d, z = (np.interp(y, rows[:, 0], rows[:, i]) for i in (2, 3, 1))
    a = np.linspace(-wide, wide, 7)
    mid = np.stack([np.sin(a) * w * 1.012, y + 0.045 * np.abs(a / wide) ** 1.5 + depth, z - np.cos(a) * d * 1.012], 1)
    b.tube(mid, [tall * 0.3, tall * 0.8, tall, tall * 1.15, tall, tall * 0.8, tall * 0.3], zone, 'body', n=6)


def common(b, name):
    o = OWLS[name]
    front = lambda t, k: 'soft' if 0.585 < k < 0.915 else 'fur'
    egg(b, o['body'], front, 'body', n=22)
    x, y, z = o['head']
    b.bead(o['skull'], 1.0, 'fur', 'head', 22, 12, (x, y, z))
    face(b, o)
    plumes(b, o)
    stand_on(b, o)
    for x, y, z in ((0, -0.485, 0.335), (0.1, -0.46, 0.305), (-0.1, -0.46, 0.305))[:: 1 + b.level]:
        b.leaf((x * 0.4, -0.25, 0.19), (x, y, z), 0.068, 0.026, 'dark', 'tail', facing=(0, 0.5, 1), shape=((0, 0.6), (0.4, 1.0), (0.8, 0.92), (1, 0.3)), n=7)
    if o['ear']:
        root, tip, wide, thick = o['ear']
        for s, n in SIDES:
            b.leaf(at(s, *root), at(s, *tip), wide, thick, lambda t, k: 'horn' if t > 0.74 else 'dark', 'head', facing=at(s, 0.1, 0.25, -1), shape=((0, 0.72), (0.28, 1.0), (0.62, 0.7), (0.76, 0.42), (0.92, 0.16), (1, 0.04)), n=8, bow=0.02)
            if not b.level:
                b.tube([lerp(at(s, *root), at(s, *tip), q) + (0, 0, -thick * 0.95 + 0.012 * q) for q in (0.3, 0.52, 0.72)], [0.006, 0.0075, 0.005], 'horn', 'head', n=5)
    return o


def finish(b, o):
    b.joint = {name: np.array(spot, float) for name, spot in ((row[0], row[2:]) for row in RIGS[b.id])}
    for piece in b.pieces:
        piece.points = laid(piece.points)
        piece.normals = laid(piece.normals)
        piece.shut = laid(piece.shut)
    b.part = 'plain'
    root = laid(o['arm'])
    wrist, tip, half, wide = o['wing']
    for s, n in SIDES:
        if b.level:
            mitten(b, s, n, tuple(root), wrist, tip, half, wide)
        else:
            wing(b, s, n, tuple(root), wrist, tip, half, 'fur', lambda t, k: 'dark' if t > 0.4 else 'fur', thick=0.03, long=0.24, many=4, few=2, wide=wide, fan=(2, 58), camber=0.03, second='soft', bows=0.02)


def mitten(b, s, n, root, wrist, tip, half, wide):
    tie = (f'arm{n}', f'hand{n}')
    a, w, e = at(s, *root), at(s, *wrist), at(s, *tip)
    way = e - w
    rings, ties = [], []
    for c, h, own in ((a, half * 1.0, 0), (w, half * 1.05, 0.5), (lerp(w, e, 0.34), half * 0.7, 1)):
        back = half * 0.42
        rings.append(np.array([c + (0, 0.03, back - h * 0.1), c + (0, 0, back + h), c + (0, -0.03, back - h * 0.1), c + (0, 0, back - h)]))
        ties.append(own)
    b.loft(rings, 'fur', tie, ties)
    for i, q in enumerate((0.0, 0.5, 1.0)[:: 1 if b.level == 1 else 2]):
        angle = math.radians(2 + 56 * q)
        far = float(np.linalg.norm(way))
        out = np.array((s * math.cos(angle), way[1] / far, math.sin(angle)))
        base = lerp(lerp(w, e, 0.4), w, q * 0.75) + (0, -0.002 * i, half * 0.3 * q)
        b.leaf(base - out * 0.05, base + out * far * (0.62 - 0.1 * q), wide * 1.25, 0.02, 'dark', tie, facing=(0, 1, 0))


def post(b):
    o = common(b, 'post')
    if not b.level:
        for y, w, t in ((0.02, 0.36, 0.012), (-0.08, 0.5, 0.013), (-0.18, 0.44, 0.012), (-0.27, 0.34, 0.011)):
            bar(b, o, y, w, t)
        for s, _ in SIDES:
            b.bead(at(s, 0.285, 0.145, -0.155), 0.036, 'blush', 'head', 9, 4, (1, 0.34, 0.8), up=at(s, 0.75, -0.2, -0.6))
    b.part = 'crown'
    egg(b, ((0.462, 0.0, 0.205, 0.19), (0.488, 0.0, 0.212, 0.198), (0.515, 0.004, 0.232, 0.222), (0.56, 0.012, 0.268, 0.258), (0.588, 0.016, 0.256, 0.246), (0.604, 0.018, 0.17, 0.165)), lambda t, k: 'ink' if t < 0.12 else 'gear', 'head', n=20)
    b.leaf((0, 0.49, -0.15), (0, 0.44, -0.355), 0.17, 0.02, 'ink', 'head', facing=(0, 1, 0), shape=((0, 1.0), (0.45, 1.0), (0.8, 0.74), (1, 0.3)), n=10, bow=0.02)
    b.bead((0, 0.545, -0.248), 0.042, 'horn', 'head', 10, 4, (1, 0.35, 1), up=(0, 0.1, -1))
    a = np.linspace(-0.25, TAU - 0.25, b.few(20, 10), endpoint=False)
    rows = np.array(o['body'])
    high = np.sin(a - 0.3) * -0.17 - 0.01
    w, d = np.interp(high, rows[:, 0], rows[:, 2]) * 1.035, np.interp(high, rows[:, 0], rows[:, 3]) * 1.035
    loop = np.stack([np.cos(a) * w, high + 0.02 * np.sin(a), 0.01 + np.sin(a) * d], 1)
    b.tube([*loop, loop[0]], 0.017, 'mark', 'body', n=6, ends=(False, False), out=(0, 1, 0))
    slab(b, (0.345, -0.16, -0.05), (0.115, 0.088, 0.055), 'mark', 'bag', yaw=-1.25, pitch=0.0, roll=0.08)
    slab(b, (0.386, -0.118, -0.063), (0.12, 0.05, 0.026), 'gear', 'bag', yaw=-1.25, roll=0.08)
    b.bead((0.415, -0.16, -0.075), 0.018, 'horn', 'bag', 7, 4)
    envelope(b, (0, o['beak'][0] - 0.1, o['beak'][1] - 0.055), 1.0, 'letter')
    finish(b, o)


def envelope(b, mid, k, tie, stand=0.0):
    x, y, z = mid
    slab(b, mid, (0.155 * k, 0.102 * k, 0.012 * k), 'white', tie, pitch=stand, soft=0.18, power=9.0)
    if not b.level:
        front = z - 0.0135 * k
        for s, _ in SIDES:
            b.tube([(x + s * 0.146 * k, y + 0.09 * k, front), (x + s * 0.06 * k, y + 0.026 * k, front - 0.002), (x, y - 0.012 * k, front)], 0.0045 * k, 'mark', tie, n=4)
    b.bead((x, y - 0.012 * k, z - 0.013 * k), 0.036 * k, 'blush', tie, 10, 4, (1, 0.4, 1), up=(0, 0, -1))


def judge(b):
    o = common(b, 'judge')
    if not b.level:
        for y, w, t in ((0.06, 0.4, 0.012), (-0.03, 0.55, 0.0145), (-0.12, 0.6, 0.0145), (-0.21, 0.56, 0.0135), (-0.3, 0.44, 0.012)):
            bar(b, o, y, w, t)
    b.leaf((0, 0.17, -0.225), (0, 0.02, -0.262), 0.115, 0.045, 'white', 'body', facing=(0, 0.1, -1), shape=((0, 0.5), (0.35, 1.0), (0.7, 0.72), (1, 0.12)), n=9, bow=0.02)
    root, tip, wide, thick = o['brow']
    for s, n in SIDES:
        b.leaf(at(s, *root), at(s, *tip), wide, thick, lambda t, k: 'white' if t < 0.7 else 'soft', f'brow{n}', facing=at(s, 0.35, 0.55, -1), shape=((0, 0.5), (0.2, 0.95), (0.5, 1.0), (0.8, 0.66), (1, 0.12)), n=9, bow=0.045)
    finish(b, o)


def owlet(b):
    o = common(b, 'owlet')
    for i, (yaw, y, r) in enumerate(((62, -0.12, 0.15), (98, 0.02, 0.15), (134, -0.16, 0.16), (180, -0.04, 0.17), (226, -0.16, 0.16), (262, 0.02, 0.15), (298, -0.12, 0.15), (78, 0.27, 0.13), (125, 0.33, 0.15), (180, 0.3, 0.16), (235, 0.33, 0.15), (282, 0.27, 0.13), (160, 0.47, 0.11), (215, 0.46, 0.1), (110, -0.3, 0.12), (250, -0.3, 0.12), (170, -0.3, 0.14))):
        if b.level and i % 2:
            continue
        a = math.radians(yaw)
        w = 0.365 * math.sqrt(max(0.05, 1 - ((y - 0.05) / 0.56) ** 2))
        b.bead((math.sin(a) * w * 0.86, y, -math.cos(a) * w * 0.84), r * (1.15 if b.level else 1), 'soft' if i % 4 == 1 else 'fur', 'head' if y > 0.12 else 'body', 9, 6, (1, 0.92, 1))
    for x, lean, long in ((-0.045, -0.32, 0.17), (0.0, 0.05, 0.21), (0.05, 0.4, 0.16)):
        b.tube([(x, 0.455, 0.02), (x + lean * 0.09, 0.455 + long * 0.62, 0.035), (x + lean * 0.3, 0.455 + long, 0.075)], [0.034, 0.03, 0.013], 'dark', 'head', n=6)
    for s, _ in SIDES:
        b.bead(at(s, 0.31, 0.06, -0.225), 0.045, 'blush', 'head', 9, 4, (1, 0.34, 0.8), up=at(s, 0.75, -0.2, -0.6))
    finish(b, o)


def broom(b):
    path = [(0.02, 0.13, -1.34), (0.045, 0.045, -1.1), (-0.015, -0.03, -0.8), (-0.03, -0.025, -0.5), (0.02, 0.0, -0.18), (0.012, 0.0, 0.14), (-0.012, -0.012, 0.42), (0, 0, 0.66)]
    b.tube(path, [0.036, 0.044, 0.05, 0.045, 0.05, 0.047, 0.052, 0.05], 'mark', ('body', 'tip'), [1, 1, 1, 0.6, 0, 0, 0, 0], n=9)
    b.bead(path[0], 0.055, 'mark', 'tip', 9, 6, (1, 1, 1.1))
    if not b.level:
        b.tube([(-0.02, -0.02, -0.62), (0.05, 0.06, -0.7), (0.07, 0.12, -0.71)], [0.027, 0.02, 0.011], 'mark', 'tip', n=6)
        for i, z in enumerate((-0.92, -0.38, 0.27)):
            b.bead((0.03 * (-1) ** i, 0.02, z), 0.034, 'dark', 'tip' if z < -0.5 else 'body', 7, 5, (0.8, 0.8, 1.2))
        b.leaf((0.075, 0.12, -0.71), (0.13, 0.2, -0.68), 0.034, 0.012, 'blush', 'tip', facing=(1, 0, -0.4), n=6)
    b.tube([(0, 0, 0.48), (0, 0, 0.6), (0, 0, 0.74), (0, 0, 0.98)], [0.056, 0.098, 0.105, 0.16], 'fur', ('body', 'brush'), [0.5, 1, 1, 1], n=11)
    for z, r in ((0.585, 0.1), (0.69, 0.107)):
        b.ring((0, 0, z), r, 0.021, 'gear', 'brush', 14, 6, (0, 0, 1))
    dice = np.random.default_rng(3)
    for ring, count, far, long in ((0, 5, 0.075, 0.78), (1, 10, 0.17, 0.72)):
        for i in range(count if not b.level else (0 if not ring else 6)):
            a = (i + 0.5 * ring) / (count if not b.level else 6) * TAU + 0.2
            c, s = math.cos(a), math.sin(a)
            fan = 'fanR' if c > 0.707 else 'fanL' if c < -0.707 else 'fanU' if s > 0 else 'fanD'
            more = 0.9 + 0.22 * dice.random()
            root = np.array((c * 0.066, s * 0.066, 0.66))
            tip = np.array((c * far * 1.28, s * far * 1.28, 0.66 + long * more))
            wide = (0.074 if not b.level else 0.12) * (0.9 if ring else 1.1)
            b.leaf(root, tip, wide, wide * 0.72, 'soft' if (i + ring) % 3 == 0 else 'fur', ('brush', fan), share=((0, 0.3, 1), (0, 0.55, 1)), facing=(c, s, 0.1), shape=((0, 0.5), (0.3, 0.95), (0.62, 1.0), (0.86, 0.66), (1, 0.12)), n=6, bow=0.05 * (1 if ring else 0.3))
    b.ring((0.02, -0.055, -1.0), 0.042, 0.009, 'horn', 'lamp', 12, 5, (0, 0, 1))
    b.bead((0.02, -0.235, -1.0), 0.082, 'bell', 'lamp', 11, 7, (1, 1.12, 1))
    b.tube([(0.02, -0.098, -1.0), (0.02, -0.13, -1.0), (0.02, -0.158, -1.0)], [0.02, 0.05, 0.088], 'horn', 'lamp', n=9)
    b.tube([(0.02, -0.312, -1.0), (0.02, -0.342, -1.0)], [0.072, 0.056], 'horn', 'lamp', n=9)
    if not b.level:
        for i in range(4):
            a = i * TAU / 4 + 0.4
            c, s = math.cos(a), math.sin(a)
            b.tube([(0.02 + c * 0.078, -0.15, -1.0 + s * 0.078), (0.02 + c * 0.097, -0.235, -1.0 + s * 0.097), (0.02 + c * 0.068, -0.315, -1.0 + s * 0.068)], 0.0085, 'horn', 'lamp', n=5)
    for i in range(8):
        jack(b, 0.1, 'white', f'spark{i}')


def cape(b):
    rows = ((0.0, 0.17, 0.12, 0.0), (0.1, 0.235, 0.16, 0.0), (0.26, 0.31, 0.17, 0.02), (0.46, 0.38, 0.15, 0.035), (0.72, 0.45, 0.12, 0.05), (0.98, 0.51, 0.09, 0.06), (1.2, 0.555, 0.07, 0.066), (1.36, 0.58, 0.06, 0.07))
    m = 11 if not b.level else 6
    u = np.linspace(-1, 1, m)
    rings = []
    for z, w, drop, ripple in rows if not b.level else rows[::2] + rows[-1:]:
        y = -drop * np.abs(u) ** 2.2 + ripple * np.cos(u * math.pi * 3)
        hem = 0.05 * np.cos(u * math.pi * 3) * smooth((z - 0.9) / 0.4)
        top = np.stack([u * w, y + 0.012, z + hem], 1)
        low = np.stack([u[::-1] * w * 0.99, y[::-1] - 0.012, z + hem[::-1]], 1)
        rings.append(np.vstack([top, low]))
    half = m / (2 * m)
    b.loft(rings, lambda t, k: ('horn' if t > 0.93 else 'fur') if k < half - 0.01 else 'soft', ('body', 'c1', 'c2', 'c3', 'c4', 'c5'))
    b.tube([(0.17, -0.12, 0.0), (0.1, -0.02, -0.02), (0, 0.012, -0.01), (-0.1, -0.02, -0.02), (-0.17, -0.12, 0.0)], [0.04, 0.05, 0.052, 0.05, 0.04], 'mark', 'body', n=8)
    if not b.level:
        for x, z, r in ((0.0, 0.62, 0.075), (0.22, 0.86, 0.052), (-0.21, 0.92, 0.058), (0.05, 1.08, 0.046), (-0.17, 0.44, 0.042)):
            spot = np.array([[x, 0, z]])
            w = np.interp(z, [r_[0] for r_ in rows], [r_[1] for r_ in rows])
            drop = np.interp(z, [r_[0] for r_ in rows], [r_[2] for r_ in rows])
            ripple = np.interp(z, [r_[0] for r_ in rows], [r_[3] for r_ in rows])
            y = -drop * abs(x / w) ** 2.2 + ripple * math.cos(x / w * math.pi * 3) + 0.018
            star(b, (x, y, z), r, 0.012, 'bell', ('body', 'c1', 'c2', 'c3', 'c4', 'c5'), facing=(0, 1, 0.05), turn=x * 9)


def hat(b):
    n = b.few(22, 11)
    a = np.linspace(0, TAU, n, endpoint=False)
    rings = []
    for r, h in ((0.15, -0.006), (0.3, -0.012), (0.385, -0.004), (0.4, 0.008), (0.385, 0.02), (0.3, 0.022), (0.17, 0.03)):
        wave = 0.055 * np.cos(2 * a) * (r / 0.4) ** 2 - 0.02 * (r / 0.4) ** 2
        rings.append(np.stack([np.cos(a) * r, h + wave, np.sin(a) * r], 1))
    b.loft(rings, lambda t, k: 'soft' if t < 0.36 else 'fur', 'body', caps=(True, False))
    path = [(0, 0.012, 0), (0, 0.1, 0.0), (0, 0.2, 0.01), (0, 0.3, 0.022), (0, 0.4, 0.045), (0.01, 0.5, 0.09), (0.028, 0.585, 0.16), (0.045, 0.62, 0.255), (0.055, 0.59, 0.35), (0.06, 0.525, 0.41)]
    b.tube(path, [0.205, 0.188, 0.164, 0.15, 0.122, 0.108, 0.08, 0.062, 0.042, 0.022], 'fur', ('body', 'h1', 'h2', 'h3'), n=16, ends=(False, True))
    b.tube([(0, 0.035, 0), (0, 0.06, 0), (0, 0.09, 0.0), (0, 0.11, 0.0)], [0.2, 0.213, 0.209, 0.19], 'gear', 'body', n=16, ends=(False, False))
    star(b, (0, 0.205, -0.158), 0.092, 0.03, 'bell', ('body', 'h1', 'h2', 'h3'), facing=(0, 0.16, -1))
    jack(b, 0.07, 'bell', 'h3', (0.06, 0.49, 0.43), 0.42)


def twig(b):
    b.tube([(0.02, 0.12, -1.32), (0.0, -0.02, -0.75), (0.0, 0.0, 0.0), (0, 0, 0.62)], [0.05, 0.062, 0.064, 0.066], 'mark', ('body', 'tip'), [1, 0.8, 0, 0], n=9 if b.level < 2 else 7, ends=(False, False))
    b.tube([(0, 0, 0.46), (0, 0, 0.62), (0, 0, 1.02), (0, 0, 1.42)], [0.06, 0.11, 0.21, 0.08], lambda t, k: 'gear' if t < 0.3 else 'fur' if t < 0.7 else 'soft', ('body', 'brush'), [0.5, 1, 1, 1], n=14, ends=(False, False))
    b.bead((0.02, -0.22, -1.0), 0.105, 'bell', 'lamp', 9, 6, (1, 1.15, 1))
    for i in range(8):
        jack(b, 0.12, 'white', f'spark{i}')


def cone(b):
    n = 14
    a = np.linspace(0, TAU, b.few(n, 9), endpoint=False)
    brim = [np.stack([np.cos(a) * r, h + 0.055 * np.cos(2 * a) * (r / 0.4) ** 2, np.sin(a) * r], 1) for r, h in ((0.17, 0.0), (0.42, 0.0), (0.17, 0.05))]
    b.loft(brim, 'fur', 'body', caps=(True, False))
    b.tube([(0, 0.03, 0), (0, 0.12, 0.0), (0, 0.4, 0.045), (0.028, 0.585, 0.16), (0.06, 0.525, 0.41)], [0.205, 0.19, 0.124, 0.084, 0.026], lambda t, k: 'gear' if t < 0.2 else 'fur', ('body', 'h1', 'h2', 'h3'), [0, 0, 1.5, 2.4, 3], n=12, ends=(False, False))
    jack(b, 0.08, 'bell', 'h3', (0.06, 0.49, 0.43), 0.42)


def speck(name):
    def made(b):
        o = OWLS[name]
        front = lambda t, k: 'soft' if 0.55 < k < 0.95 else 'fur'
        rows = o['body']
        egg(b, (rows[0], rows[2], rows[4], rows[6]), front, 'body', n=20)
        x, y, z = o['head']
        b.bead(o['skull'], 1.0, 'fur', 'head', 23, 13, (x, y, z))
        out = unit(o['look'])
        for s, n in SIDES:
            way, eye = at(s, *out), at(s, *o['eye'])
            b.bead(eye + way * o['ball'] * 0.35, o['ball'] * 1.12, 'bell', 'head', 16, 9, (1, 0.8, 1), up=way)
            b.bead(eye + way * o['ball'] * 1.1, o['pupil'], 'ink', f'pupil{n}', 14, 3, (1, 0.42, 1.08), up=way)
            root, tip, wide, thick = o['fold']
            b.leaf(at(s, *root) + (0, 0.05, 0), at(s, *tip), wide, thick, 'dark', f'fold{n}', facing=at(s, 1, 0.12, -0.25), shape=((0, 0.6), (0.4, 1.0), (1, 0.1)))
            if o['ear']:
                root, tip, wide, thick = o['ear']
                b.leaf(at(s, *root), at(s, *tip), wide, thick, 'dark', 'head', facing=at(s, 0.1, 0.25, -1), shape=((0, 1), (0.4, 0.9), (1, 0.05)))
            if b.level < 2:
                b.bead(at(s, o['leg'], -0.42, -0.03), 0.085, 'horn', f'leg{n}', 9, 5, (1, 0.8, 1.2))
        b.bead((0, o['beak'][0] - 0.03, o['beak'][1]), o['beak'][2], 'horn', 'head', 8, 4, (1, 1.4, 1))
        b.leaf((0, -0.25, 0.19), (0, -0.485, 0.335), 0.13, 0.03, 'dark', 'tail', facing=(0, 0.5, 1), shape=((0, 0.6), (0.5, 1.0), (1, 0.5)))
        if name == 'post':
            b.part = 'crown'
            egg(b, ((0.47, 0.0, 0.21, 0.195), (0.56, 0.012, 0.268, 0.258), (0.604, 0.018, 0.15, 0.145)), 'gear', 'head', n=18)
        finish(b, o)
    return made


ZOO = {'post': post, 'judge': judge, 'owlet': owlet, 'broom': broom, 'cape': cape, 'hat': hat, 'post2': speck('post'), 'judge2': speck('judge'), 'owlet2': speck('owlet'), 'broom2': twig, 'hat2': cone}
RIGS.update({f'{name}2': RIGS[name] for name in (*OWLS, 'broom', 'hat')})
from voo_goods import GOODS, RIGS as STANDS
from voo_letter import LETTERS, RIGS as MAIL
ZOO.update({**GOODS, **LETTERS})
RIGS.update({**STANDS, **MAIL})


def bones(name):
    return RIGS[name]


def beast(name, level=0):
    o = OWLS.get(name.rstrip('2'))
    b = Fowl(RIGS[name], min(2, level + 1) if name.endswith('2') else level, 0.5)
    b.id = name
    if o:
        upright = {row[0]: np.array(row[2:], float) for row in RIGS[name]}
        b.joint = {key: np.array((p[0], p[1] * C + p[2] * S, -p[1] * S + p[2] * C)) for key, p in upright.items()}
    ZOO[name](b)
    return b
