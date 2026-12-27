import math

import numpy as np

from santuario_clay import Piece, blend, facets, grid, ladder, linear, merged, unit
from santuario_plan import BLADES, COUNT, DEG, GATE, polar, smooth

TONES = [(0, '#1b1946'), (0.16, '#20245e'), (0.38, '#213a73'), (0.62, '#26527f'), (0.84, '#316b8f'), (1, '#4c8da4')]
EDGE = [(0, '#22295f'), (0.14, '#2f4c7c'), (0.34, '#4f86a0'), (0.6, '#8dbfc2'), (0.84, '#cfe8df'), (1, '#eefaf3')]
FACE = [(-1, 0.0, 0), (-0.52, 0.66, 0), (0.16, 1.0, 0), (0.6, 0.74, 0), (0.6, 0.74, 1), (1, 0.0, 1), (0.62, -0.44, 1), (0.62, -0.44, 0), (-0.52, -0.5, 0)]
FAR = [(-1, 0.0, 0), (0.12, 1.0, 0), (0.56, 0.74, 0), (0.56, 0.74, 1), (1, 0.0, 1), (0.1, -0.5, 1), (0.1, -0.5, 0)]


def spine(b, count):
    a = b['turn'] * DEG
    out = np.array((math.cos(a), 0, math.sin(a)))
    s = np.linspace(0, 1, 160)
    lean = (b['lean'] + b['curl'] * s ** 1.7) * DEG
    step = b['long'] / 159
    way = np.sin(lean)[:, None] * out + np.cos(lean)[:, None] * np.array((0, 1, 0))
    drift = np.array((-math.sin(a), 0, math.cos(a))) * (0.1 * np.sin(s * 2.2 + b['seed'] % 7))[:, None]
    path = polar(b['r'], b['turn'], b['y']) + np.cumsum((way + drift) * step, 0) - way[0] * 4.5
    want = np.linspace(0, 1, count)
    return np.stack([np.interp(want, s, path[:, k]) for k in range(3)], 1), np.stack([np.interp(want, s, way[:, k]) for k in range(3)], 1), out, want


def chips(b):
    dice = np.random.default_rng(b['seed'] + 7)
    count = 1 if b['long'] < 32 else 2 if b['long'] < 58 else 3
    spots = np.linspace(0.3, 0.74, count + 2)[1:-1] + dice.uniform(-0.07, 0.07, count)
    return spots, dice.uniform(0.1, 0.2, count), dice.uniform(0.05, 0.085, count)


def outline(b, s, worn=True):
    half = 0.56 * b['wide'] * (0.7 + 0.3 * smooth(0, 0.3, s)) * np.maximum(1 - s ** 2.7, 0.0) ** 0.78
    middle = b['long'] * b['hook'] * s ** 2.1
    left, right = middle - half, middle + half
    if worn:
        for spot, deep, wide in zip(*chips(b)):
            t = (s - spot) / wide
            left = left + deep * 2 * half * np.clip(1 - t, 0, 1) ** 0.8 * (t >= 0)
    return left, np.maximum(right, left + 0.04)


def blade(b, far=False):
    face = np.array(FAR if far else FACE)
    u, v, keen = face[:, 0], face[:, 1], face[:, 2]
    s = np.linspace(0, 1, (7 if b['k'] < 34 else 13) if far else int(9 + b['long'] / 9))
    if not far:
        spots, _, wide = chips(b)
        extra = np.concatenate([spots - 0.004, spots, spots + wide * 0.5, spots + wide])
        s = np.concatenate([s[[np.abs(extra - m).min() > 0.018 or m in (0, 1) for m in s]], extra])
        s.sort()
    count = len(s)
    path, way, out, fine = spine(b, 120)
    path = np.stack([np.interp(s, fine, path[:, k]) for k in range(3)], 1)
    way = np.stack([np.interp(s, fine, way[:, k]) for k in range(3)], 1)
    left, right = outline(b, s, not far)
    thick = b['thick'] * 1.1 * (1 - 0.55 * s ** 1.2) * np.maximum(1 - np.clip((s - 0.82) / 0.18, 0, 1) ** 2, 0.04)
    twist = b['twist'] * DEG * (1 - 0.35 * s)
    side0 = np.broadcast_to(np.array((-out[2], 0, out[0])), way.shape)
    dice = np.random.default_rng(b['seed'])
    rows, tone, vein, lean = [], [], [], []
    for i in range(count):
        side = side0[i]
        front = unit(np.cross(side, way[i]))
        c, w = math.cos(twist[i]), math.sin(twist[i])
        side, front = side * c + front * w, front * c - side * w
        x = left[i] + (u * 0.5 + 0.5) * (right[i] - left[i])
        rows.append(path[i] + side * x[:, None] + front * (v * thick[i] * 0.5)[:, None])
        shift = s[i] + dice.uniform(-0.02, 0.02)
        body = ladder(TONES, np.clip(np.full(len(face), shift) - 0.12 * np.maximum(u, 0) * (1 - keen), 0, 1))
        tone.append(np.where(keen[:, None] > 0, ladder(EDGE, np.full(len(face), np.clip(shift, 0, 1))), body))
        vein.append(np.where(keen > 0, 0, (u * 0.5 + 0.5) * 0.9 + 0.1))
        lean.append(np.full(len(face), s[i] * b['long']))
    points, tris = grid(np.array(rows), True, (False, False))
    ring = np.array(rows)[count // 2]
    n = np.cross(np.array(rows)[count // 2, 1] - ring[0], np.array(rows)[count // 2 + 1, 0] - ring[0])
    if n @ (ring[0] - ring.mean(0)) < 0:
        tris = tris[:, ::-1]
    piece = Piece(points, tris, None, np.vstack(tone))
    piece.set('lean', np.concatenate(lean))
    piece.set('phase', np.full(len(points), b['k'] / (COUNT - 1)))
    piece.set('vein', np.concatenate(vein))
    return piece if far else facets(piece, 26)


def ramp():
    n = 15
    s = np.linspace(0, 1, n)
    out = polar(1, GATE)
    side = np.array((-out[2], 0, out[0]))
    r = 35.0 + 24.5 * s
    y = 36.6 + 0.6 * np.sin(s * math.pi) * 0 + 3.9 * np.clip((s - 0.3) / 0.7, 0, 1) ** 1.9
    half = 4.9 - 0.6 * s
    profile = np.array([(-1, 0.55), (-0.86, 0.5), (-0.8, 0), (0, 0), (0.8, 0), (0.86, 0.5), (1, 0.55), (0.96, -0.7), (0.55, -2.4), (0, -3.0), (-0.55, -2.4), (-0.96, -0.7)])
    rows = []
    for i in range(n):
        slim = 1 - 0.55 * s[i]
        rows.append(out * r[i] + (0, y[i], 0) + side * (profile[:, 0] * half[i])[:, None] + np.stack([np.zeros(12), np.where(profile[:, 1] < 0, profile[:, 1] * slim, profile[:, 1] * (1 - 0.7 * (s[i] > 0.96)) * float(smooth(0.05, 0.34, s[i]))), np.zeros(12)], 1))
    points, tris = grid(np.array(rows), True, (True, True))
    tone = np.vstack([blend(ladder(TONES, np.full(12, 0.42 + 0.5 * s[i])), linear('#efe3c4'), (np.abs(profile[:, 0]) < 0.82) * (profile[:, 1] > -0.1) * 0.55) for i in range(n)] + [ladder(TONES, np.array([0.4, 0.95]))])
    mid = np.array(rows)[7]
    k = np.cross(mid[1] - mid[0], np.array(rows)[8, 0] - mid[0])
    if k @ (mid[0] - mid.mean(0)) < 0:
        tris = tris[:, ::-1]
    return facets(Piece(points, tris, None, tone), 36)


def signs():
    out = polar(1, GATE)
    side = np.array((-out[2], 0, out[0]))
    v = np.linspace(-0.58, 0.58, 9)
    pieces = []
    for start in (0.08, 0.33, 0.58):
        rows = []
        for more in (0.0, 0.042):
            s = start + 0.07 * (1 - np.abs(v) / 0.58) + more
            y = 36.68 + 3.9 * np.clip((s - 0.3) / 0.7, 0, 1) ** 1.9
            rows.append(out * (35.0 + 24.5 * s)[:, None] + np.stack([np.zeros(9), y, np.zeros(9)], 1) + side * (v * (4.9 - 0.6 * s))[:, None])
        points, tris = grid(np.array(rows))
        piece = Piece(points, tris, None, '#fff6e4')
        if piece.normals[:, 1].mean() < 0:
            piece.flip()
        pieces.append(piece)
    return merged(pieces)


def crown(far=False):
    return merged([blade(b, far) for b in BLADES])
