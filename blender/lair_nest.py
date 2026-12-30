import math

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import Delaunay

import lair_sculpt as s
from lair_build import BED
from lair_shape import TAU, banded, bone, box, cloth, crisp, facing, ink, joined, knob, lathe, plate, ring, rod, turned
from santuario_clay import Piece, blend, grid, linear, merged, unit

FLOOR = s.FLOOR
WOODS = ['#2f2740', '#40303c', '#4a3438', '#272138', '#4f3a3c', '#372c48', '#54403e']
PALE = ['#8d6f5c', '#9a7d68', '#7f6457']
OATH = '#b9ad9c'


def rim(a):
    front = s.smooth(0.5, 1.15, np.abs(a))
    back = s.smooth(1.7, 2.7, np.abs(a))
    return 0.5 + 1.7 * front + 1.0 * back


def height(u, v):
    x, z = np.asarray(u, float) - BED[0], np.asarray(v, float) - BED[1]
    r, a = np.hypot(x, z), np.arctan2(x, z)
    top = rim(a)
    ring = np.exp(-((np.hypot(x / 5.6, z / 4.3) - 1) / 0.38) ** 2)
    inner = 0.92 - 0.66 * ring * (1 - 0.55 * s.smooth(0.55, 0.15, np.abs(a + 0.62)))
    return np.where(r < 9.5, inner + (top - inner) * s.smooth(6.9, 9.1, r), top * s.smooth(11.9, 10.1, r))


def spot(a, r, y=0.0):
    return np.array((BED[0] + math.sin(a) * r, FLOOR + y, BED[1] + math.cos(a) * r))


def wrap(a):
    return math.atan2(math.sin(a), math.cos(a))


def nest():
    dice = np.random.default_rng(21)
    out = []
    for layer, count in enumerate((13, 11, 8)):
        for i in range(count):
            a = wrap((i + dice.uniform(-0.25, 0.25) + layer * 0.4) / count * TAU)
            y = 0.30 + layer * 0.98 + dice.uniform(-0.12, 0.12)
            long = dice.uniform(5.2, 8.6)
            if y > float(rim(a)) + 0.15 or abs(a) < 0.40 + 0.5 * long / 10.2:
                continue
            r = 10.15 - 0.2 * layer + dice.uniform(-0.3, 0.5)
            yaw, pitch = dice.uniform(-0.24, 0.24), dice.uniform(-0.13, 0.17)
            along = np.array((math.cos(a + yaw), pitch, -math.sin(a + yaw)))
            thick = dice.uniform(0.32, 0.55)
            middle = spot(a, r, y)
            tone = WOODS[int(dice.integers(len(WOODS)))]
            tip = PALE[int(dice.integers(len(PALE)))]
            out.append(rod([middle - along * long / 2, middle + along * long / 2], [thick, thick * dice.uniform(0.66, 0.95)], 5, tone, tip, (dice.uniform(0.4, 2.0), dice.uniform(0.4, 2.0)), int(dice.integers(999))))
    for i in range(9):
        a = wrap(1.0 + (i + dice.uniform(-0.3, 0.3)) / 8 * (TAU - 2.0))
        low = spot(a + dice.uniform(-0.1, 0.1), 9.3, 0.7 + 0.4 * dice.random())
        high = spot(a + dice.uniform(-0.18, 0.18), 12.0 + dice.uniform(-0.5, 0.8), float(rim(a)) + dice.uniform(0.6, 2.2))
        out.append(rod([low, high], [0.26, 0.13], 4, WOODS[int(dice.integers(len(WOODS)))], PALE[0], (0, 3.4), i, caps=(False, True)))
    for a, r, y, yaw, pitch, long, thick in ((0.92, 10.6, 0.62, 0.7, 0.10, 5.4, 0.44), (-0.86, 10.5, 0.55, -0.6, 0.06, 5.0, 0.42), (1.72, 10.2, 2.5, 0.2, 0.1, 4.4, 0.36), (-1.95, 10.2, 2.8, 0.3, -0.12, 5.0, 0.4)):
        along = np.array((math.cos(a + yaw), pitch, -math.sin(a + yaw)))
        middle = spot(a, r, y)
        out.append(bone(middle - along * long / 2, middle + along * long / 2, thick, '#c6c4e4'))
    for i, a in enumerate((-2.72, -2.36, -1.62, -1.24, -0.88, 0.86, 1.2, 1.62, 2.46)):
        tall = (5.6, 6.2, 5.8, 5.0, 3.9, 4.2, 5.4, 6.0, 5.4)[i] * (1 + 0.08 * math.sin(i * 2.3))
        q = np.linspace(0, 1, 6)
        lean = 0.10 * math.sin(i * 1.9)
        rows = np.array([spot(a + lean * k, 10.3 + 1.7 * math.sin(k * 2.5) - 0.5 * k, 0.2 + tall * math.sin(k * 1.35) / math.sin(1.35)) for k in q])
        fang = rod(rows, [0.44, 0.40, 0.32, 0.22, 0.12, 0.02], 5, '#ffffff', '#ffffff', caps=(False, False), up=(0, 1, 0.2), flat=0.8)
        high = np.repeat(q, 5)[:len(fang.points)]
        fang.tone = blend(linear('#53548c'), linear('#d9d6f4'), s.smooth(0.02, 0.6, high))
        out.append(fang)
    return out


def basis_of(way):
    way = unit(np.asarray(way, float))
    side = unit(np.cross(way, (0.1, 0.0, 1.0)))
    return side, way, np.cross(side, way)


def torn(corners, tone, hook=None, seed=0, n=5, m=5, belly=0.7, rag=0.5):
    dice = np.random.default_rng(seed)
    a, b, c, d = (np.asarray(p, float) for p in corners)
    s_, t_ = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1))
    points = (a * (1 - s_[..., None]) + b * s_[..., None]) * (1 - t_[..., None]) + (d * (1 - s_[..., None]) + c * s_[..., None]) * t_[..., None]
    out = unit(np.cross(b - a, d - a))
    points = points + out * (belly * np.sin(t_ * math.pi) * np.sin(s_ * math.pi) + 0.16 * np.sin(s_ * 9 + seed))[..., None]
    points[-1] += (d - a) * (dice.uniform(-0.75, 0.25, n + 1) * rag / 2.4)[:, None]
    points[1:-1, 0] += (b - a) * dice.uniform(0, 0.10, m - 1)[:, None]
    points[1:-1, -1] -= (b - a) * dice.uniform(0, 0.12, m - 1)[:, None]
    piece = cloth(points, ink(tone), True)
    if hook is None:
        return piece
    k, middle, side = hook
    across, down = unit(b - a), unit(d - a)
    centre = a + (b - a) * middle[0] + (d - a) * middle[1] + out * (belly * 0.95 * side + 0.1 * side)
    return merged([piece, emblem(centre, across * side, down, out * side, k)])


HOOK = [(0.05, -1.25), (0.05, -0.1), (0.06, 0.5), (-0.08, 0.92), (-0.42, 1.08), (-0.74, 0.9), (-0.82, 0.52), (-0.66, 0.24)]


def emblem(centre, across, down, out, size, tone='#f3ead8'):
    path = np.array([centre + across * x * size + down * y * size for x, y in HOOK])
    way = unit(np.gradient(path, axis=0))
    side = np.cross(out, way)
    wide = np.array((0.13, 0.13, 0.14, 0.15, 0.15, 0.14, 0.12, 0.02)) * size
    rows = np.stack([path + side * wide[:, None], path - side * wide[:, None]], 1)
    piece = facing(Piece(*grid(rows)), out)
    piece.tone[:] = linear(tone)
    a = np.arange(8) * TAU / 8
    loop = [np.array([centre + across * (0.05 + math.cos(q) * r) * size + down * (-1.5 + math.sin(q) * r) * size for q in np.append(a, a[0])]) for r in (0.26, 0.12)]
    eye = facing(Piece(*grid(np.stack(loop, 1))), out)
    eye.tone[:] = linear(tone)
    return merged([piece, eye])


def masts():
    out = []
    lean = lambda a, tilt: unit(np.array((math.sin(a) * math.sin(tilt), math.cos(tilt), math.cos(a) * math.sin(tilt))))
    foot, way = spot(2.02, 10.2, 0.4), lean(1.72, 0.40)
    out.append(banded(foot, foot + way * 11.4, 0.36, 0.25, ['#a39bb4', '#5e2333'], 8, 6))
    out.append(knob(foot + way * 11.9, 0.62, 7, 4, '#8a6a34'))
    foot, way = spot(-2.32, 10.4, 0.4), lean(-2.0, 0.22)
    out.append(rod([foot, foot + way * 6.5, foot + way * 14.0], [0.5, 0.4, 0.26], 6, '#272138', PALE[0], (0, 2.8), 3))
    yard = foot + way * 12.0
    side = unit(np.array((0.93, 0.16, 0.30)))
    out.append(rod([yard - side * 3.8, yard + side * 3.0], [0.2, 0.2], 5, '#40303c', PALE[1], (2.0, 2.0), 5))
    for q, wide, fall in ((-3.2, 1.5, 2.1), (-1.0, 1.1, 1.3), (1.5, 1.2, 1.7)):
        a = yard + side * q
        out.append(torn([a, a + side * wide, a + side * wide * 0.8 + (0.1, -fall, 0.2), a + side * wide * 0.2 + (0, -fall * 0.8, 0.1)], '#46366e', None, 8, 2, 3, 0.25, 1.4))
    foot, way = spot(1.42, 10.3, 0.7), lean(1.30, 0.66)
    out.append(rod([foot, foot + way * 8.6], [0.4, 0.27], 6, '#4a3438', PALE[1], (0, 3.4), 9))
    foot, way = spot(-1.44, 10.3, 0.7), lean(-1.62, 0.74)
    out.append(rod([foot, foot + way * 7.4], [0.34, 0.2], 5, '#40303c', PALE[2], (0, 3.0), 11))
    return out


def bow():
    n, m = 9, 9
    h = np.linspace(0, 1, n) ** 0.9
    turn = np.linspace(-1, 1, m)
    tall = 10.6
    matrix = turned(-0.72, 0.0, 0.0) @ turned(0, -0.12)
    at = np.array((3.4, FLOOR + 0.6, -14.6))
    half = 3.7 * (1 - h ** 2.3) ** 0.72
    deep = 3.0 * (1 - h ** 2.8) ** 0.8
    def shell(extra):
        a = turn * math.pi / 2
        x = np.sin(a)[None] * (half + extra)[:, None]
        z = -np.abs(np.cos(a))[None] ** 0.85 * (deep + extra)[:, None]
        return np.stack([x, np.repeat(h[:, None] * tall, m, 1), z], -1)
    out = []
    inner, outside = shell(np.zeros(n)), shell(np.full(n, 0.24))
    browns = ['#4a3438', '#5d4440', '#40303c', '#66493f', '#604640', '#4a3438', '#5d4440', '#40303c']
    darks = ['#30263f', '#262036', '#372c48', '#262036', '#262036', '#30263f', '#262036', '#372c48']
    for k in range(m - 1):
        out.append(facing(tinted(inner[:, k:k + 2], browns[k]), (0, 0, 1)))
        out.append(facing(tinted(outside[:, k:k + 2], darks[k]), (0, 0, -1) if 1 < k < 6 else (-1 if k < 2 else 1, 0, 0)))
    for k in (0, m - 1):
        path = (inner[:, k] + outside[:, k]) / 2
        out.append(rod(path, [0.24, 0.26, 0.24, 0.2], 5, '#7a5a48', '#7a5a48', caps=(False, False), up=(0, 0, 1)))
    for q in (2, 4, 6):
        wide = half[q] * 0.97
        out.append(rod([(-wide, h[q] * tall, -0.35), (wide, h[q] * tall, -0.35)], [0.26, 0.26], 4, '#7f6457', '#7f6457', caps=(False, False)))
    a = np.linspace(math.pi, -0.9, 11)
    r = np.linspace(1.75, 0.62, 11)
    curl = np.stack([np.zeros(11), tall + 0.2 + np.sin(a) * r, 1.72 + np.cos(a) * r], 1)
    curl = np.vstack([(0, tall * 0.9, -0.55), curl])
    out.append(rod(curl, [0.46, 0.5, 0.46, 0.4, 0.33, 0.25, 0.08], 5, '#6f74a6', '#a9aedb', up=(1, 0, 0)))
    piece = merged(out)
    return [piece.turn(matrix).move(*at)]


def tinted(rows, tone):
    points, tris = grid(rows)
    return Piece(points, tris, None, ink(tone))


LAID = []


def bearing(u, v):
    out = FLOOR + height(u, v)
    spots = np.stack([np.ravel(u), np.ravel(v)], 1)
    for one in LAID:
        for du, dv in ((0, 0), (0.7, 0), (-0.7, 0), (0, 0.7), (0, -0.7)):
            y = one(spots + (du, dv)).reshape(np.shape(u))
            out = np.where(np.isfinite(y), np.maximum(out, np.nan_to_num(y, nan=-1e3)), out)
    return out


def drape(centre, yaw, wide, long, tones, n, m, seed, lift=0.10, ragged=0.35, disc=False, folds=0.12, hook=None):
    dice = np.random.default_rng(seed)
    p, q = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, m + 1))
    if disc:
        p, q = p * np.sqrt(1 - q * q / 2), q * np.sqrt(1 - p * p / 2)
    else:
        edge = np.maximum(np.abs(p), np.abs(q)) > 0.99
        p, q = p + edge * dice.uniform(-ragged, ragged, p.shape) / n * 1.6, q + edge * dice.uniform(-ragged, ragged, p.shape) / m * 1.6
    c, w = math.cos(yaw), math.sin(yaw)
    x, z = p * wide / 2, q * long / 2
    u, v = centre[0] + x * c + z * w, centre[1] - x * w + z * c
    ridge = 1 - np.abs(np.sin(np.arctan2(p, q) * 4 + 2.6 * np.hypot(p, q) + seed)) * 2
    wave = folds * (np.sin(p * 4.4 + seed) * np.cos(q * 3.1 + seed * 0.7) + 0.6 * np.sin(p * 7.7 + q * 2.3 + seed) + 0.55 * ridge * np.hypot(p, q))
    y = bearing(u, v) + lift + wave * (0.4 + 0.6 * np.clip(height(u, v), 0, 1))
    rows = np.stack([u, y, v], -1)
    flat = rows.reshape(-1, 3)
    LAID.append(LinearNDInterpolator(Delaunay(flat[:, [0, 2]]), flat[:, 1]))
    out = []
    for k in range(n):
        tone = tones[k % len(tones)]
        out.append(rows[:, k:k + 2])
    piece = []
    if len(tones) == 1:
        whole = facing(tinted(rows, tones[0]), (0, 1, 0))
        pad = np.pad(y, 1, mode='edge')
        pit = (pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]) / 4 - y
        shade = np.clip(0.84 - 2.6 * pit.ravel() / max(wide / n, 0.4) + wave.ravel() / max(folds, 1e-3) * 0.09, 0.38, 1.06)
        whole.tone = np.clip(whole.tone * shade[:, None], 0, 1)
        piece.append(whole)
    else:
        piece += [facing(tinted(part, tones[k % len(tones)]), (0, 1, 0)) for k, part in enumerate(out)]
    if hook:
        size, (a, b) = hook
        path = []
        for hx, hy in HOOK:
            lx, lz = a * wide / 2 + hx * size, b * long / 2 + hy * size
            path.append((centre[0] + lx * c + lz * w, centre[1] - lx * w + lz * c))
        path = np.array(path)
        dense = np.linspace(0, 1, 17)
        path = np.stack([np.interp(dense, np.linspace(0, 1, len(HOOK)), path[:, k]) for k in (0, 1)], 1)
        way = unit(np.gradient(path, axis=0))
        side = np.stack([way[:, 1], -way[:, 0]], 1)
        size_ = np.interp(dense, [0, 0.7, 0.92, 1], [0.15, 0.17, 0.14, 0.02]) * size
        line = [path + side * size_[:, None], path - side * size_[:, None]]
        rows = np.stack([np.column_stack([one[:, 0], LAID[-1](one) + 0.07, one[:, 1]]) for one in line], 1)
        piece.append(facing(tinted(rows, OATH), (0, 1, 0)))
        a_ = np.arange(9) * TAU / 8
        loops = []
        for r in (0.28, 0.12):
            lx, lz = a * wide / 2 + (0.05 + np.cos(a_) * r) * size, b * long / 2 + (-1.52 + np.sin(a_) * r) * size
            loops.append(np.column_stack([centre[0] + lx * c + lz * w, np.zeros(9), centre[1] - lx * w + lz * c]))
        rows = np.stack(loops, 1)
        rows[..., 1] = LAID[-1](rows[..., [0, 2]].reshape(-1, 2)).reshape(rows.shape[:2]) + 0.07
        piece.append(facing(tinted(rows, OATH), (0, 1, 0)))
    return merged(piece)


TEARS = [(-5.9, -3.2, 0.5, 3.4, 0.62), (5.4, -1.6, -0.6, 3.0, 0.55), (0.9, -10.2, 1.35, 3.6, 0.66), (-2.3, 0.6, 1.0, 2.6, 0.5)]
STAINS = [(-3.9, -7.6, 1.9, 3), (4.9, -7.4, 2.2, 5), (2.7, 0.2, 1.4, 8), (-5.3, -1.4, 1.1, 13)]


def tears():
    out = []
    for i, (u, v, yaw, long, wide) in enumerate(TEARS):
        dice = np.random.default_rng(40 + i)
        t = np.linspace(-1, 1, 8)
        along, across = np.array((math.sin(yaw), math.cos(yaw))), np.array((math.cos(yaw), -math.sin(yaw)))
        line = np.array((u, v)) + along * (t * long / 2)[:, None] + across * dice.uniform(-0.16, 0.16, 8)[:, None]
        half = np.sqrt(1 - t ** 2) * wide * dice.uniform(0.6, 1.0, 8) / 1.4
        lay = lambda q, up: np.column_stack([q[:, 0], LAID[0](q) + up, q[:, 1]])
        left, right = line + across * half[:, None], line - across * half[:, None]
        out.append(facing(tinted(np.stack([lay(left, 0.05), lay(right, 0.05)], 1), '#0e0c22'), (0, 1, 0)))
        lift = np.sqrt(1 - t ** 2) * dice.uniform(0.25, 0.46, 8)
        flap = [lay(left, 0.05), lay(left + across * (0.20 * half[:, None] + 0.10), lift), lay(left + across * (0.34 + half[:, None] * 0.5), 0.08)]
        curl = facing(tinted(np.stack(flap, 1), '#e9ecff'), (0, 1, 0))
        curl.tone[0::3] *= 0.45
        out.append(curl)
    for u, v, size, seed in STAINS:
        a = np.arange(13) * TAU / 12
        edge = size * (0.80 + 0.22 * np.sin(a * 3 + seed) + 0.13 * np.sin(a * 5 + seed * 1.7))
        rows, dye = [], []
        for k, tone in ((0.02, '#15112a'), (0.52, '#1d1836'), (0.80, '#4c4870'), (1.0, '#b3b7dc')):
            q = np.stack([u + np.sin(a) * edge * k, v + np.cos(a) * edge * k], 1)
            rows.append(np.column_stack([q[:, 0], LAID[0](q) + 0.035, q[:, 1]]))
            dye.append(np.tile(linear(tone), (13, 1)))
        piece = Piece(*grid(np.array(rows)))
        piece.tone = np.concatenate(dye)
        out.append(facing(piece, (0, 1, 0)))
    return out


def dish():
    a = np.arange(28) * TAU / 28
    front = np.abs(np.arctan2(np.sin(a), np.cos(a))) < 0.5
    rows = []
    for r in (0.02, 2.2, 3.8, 5.2, 6.6, 7.9, 9.0, 10.2):
        u, v = BED[0] + np.sin(a) * r, BED[1] + np.cos(a) * r
        y = np.where(r > 9.5, rim(np.arctan2(np.sin(a), np.cos(a))) * np.where(front, 0.6, 1.0), height(u, v)) + 0.12
        rows.append(np.stack([u, FLOOR + y, v], 1))
    r = np.where(front, 12.0, 10.8)
    rows.append(np.stack([BED[0] + np.sin(a) * r, np.full(28, FLOOR - 0.15), BED[1] + np.cos(a) * r], 1))
    points, tris = grid(np.array(rows), True)
    return facing(Piece(points, tris), (0, 1, 0))


def sheets():
    LAID.clear()
    bed = drape((0, -5), 0.2, 17.6, 17.6, ['#d3d7f2'], 18, 18, 2, 0.06, disc=True, folds=0.20)
    return [bed, *tears()] + [
        drape((0.7, 4.3), 0.10, 7.4, 8.4, ['#7a1f30'], 6, 7, 5, 0.12, hook=(1.6, (0.04, 0.20))),
        drape((7.9, -6.4), -1.35, 6.4, 5.4, ['#46366e'], 5, 5, 9, 0.16),
        drape((-7.9, -7.4), 1.75, 6.6, 5.2, ['#a9abc6', '#2b3c78'], 6, 5, 12, 0.16)
    ]
