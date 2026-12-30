import math

import numpy as np
from scipy.spatial import cKDTree

FLOOR = 84.0
STEP = 0.5
START, HEADING = (9.0, 37.0), 1.0
PARTS = [(20, 0), (38, 42), (3, 0), (33, 43), (6, 0), (11, -34), (4, 0), (17, 50), (6, 0), (66, -198), (13, 0)]
EASE = 9.0
FALL = [(0, 0.0), (12.5, 0.0), (27, 0.161), (197, 0.161), (208, 0.0), (217, -0.16)]
ROUND = 5.5
OPEN = 8.0
TUNNEL = (81.0, 98.0)
CELL = 0.5
REACH = (0.0, 128.0, -84.0, 66.0)
BESIDE = 142.0


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gathered(rate, step=STEP):
    return np.concatenate([[0], np.cumsum((rate[1:] + rate[:-1]) / 2 * step)])


def way():
    bend = np.concatenate([np.full(max(1, round(long / STEP)), math.radians(turn) / long) for long, turn in PARTS])
    wide = int(EASE / STEP)
    soft = np.hanning(wide + 2)[1:-1]
    bend = np.convolve(np.pad(bend, wide, 'edge'), soft / soft.sum(), 'same')[wide:-wide]
    turn = math.radians(HEADING) + gathered(bend)
    ahead = np.stack([np.cos(turn), -np.sin(turn)], 1)
    flat = np.array(START) + np.stack([gathered(ahead[:, k]) for k in range(2)], 1)
    s = np.arange(len(flat)) * STEP
    grade = np.interp(s, *zip(*FALL))
    return s, flat, FLOOR - gathered(grade), grade, ahead, bend


def section(s, bend):
    last = s[-1]
    much = np.clip(np.abs(bend) * 20, 0, 1)
    outer, inner = np.radians(60 + 24 * much), np.radians(60 - 8 * much)
    right, left = np.where(bend > 0, outer, inner) * ROUND, np.where(bend > 0, inner, outer) * ROUND
    start, end = smooth(OPEN, OPEN + 14, s), 1 - smooth(last - 16, last, s)
    keep = np.minimum(start, 0.25 + 0.75 * end)
    curl = np.maximum((0.02 + 0.98 * start) * (0.42 + 0.58 * end) / ROUND, 1e-3)
    return curl, 4.7 + (left - 4.7) * keep, 4.7 + (right - 4.7) * keep


def arc(curl, along):
    return np.sin(along * curl) / curl, (1 - np.cos(along * curl)) / curl


def placed(flat, y, ahead, w, h):
    side = np.stack([-ahead[:, 1], ahead[:, 0]], 1)
    return np.stack([flat[:, :1] + side[:, :1] * w, y[:, None] + h, flat[:, 1:] + side[:, 1:] * w], -1)


def trough(step=1.5, across=13):
    s, flat, y, _, ahead, bend = way()
    curl, left, right = section(s, bend)
    keep = np.unique(np.concatenate([np.arange(int(OPEN / STEP), len(s), round(step / STEP)), [len(s) - 1]]))
    s, flat, y, ahead, curl, left, right = (one[keep] for one in (s, flat, y, ahead, curl, left, right))
    share = np.linspace(0, 1, across)[None]
    along = -left[:, None] + (left + right)[:, None] * share
    w, h = arc(curl[:, None], along)
    rows = placed(flat, y, ahead, w, h)
    lean = np.array([[0.0, 0.0], [0.12, 1.3], [0.75, 2.5]])
    guard = [placed(flat, y, ahead, w[:, edge][:, None] - way_ * lean[None, :, 0], h[:, edge][:, None] + lean[None, :, 1]) for edge, way_ in ((0, -1), (-1, 1))]
    return s, rows, guard


def lane(x, z, kept={}):
    if not kept:
        s, flat, y, *_, ahead, _ = way()
        own = (s >= OPEN) & (s < BESIDE + 14)
        s, flat, y, ahead = s[own], flat[own], y[own], ahead[own]
        u, v = np.meshgrid(np.arange(REACH[0], REACH[1], CELL), np.arange(REACH[2], REACH[3], CELL), indexing='ij')
        spots = np.stack([u.ravel(), v.ravel()], 1)
        _, k = cKDTree(flat).query(spots)
        way_ = spots - flat[k]
        along = (way_ * ahead[k]).sum(1)
        side = way_[:, 1] * ahead[k, 0] - way_[:, 0] * ahead[k, 1]
        kept['grid'] = np.stack([s[k] + np.clip(along, -30, 30), side, y[k]], 1).reshape(*u.shape, 3).astype('f4')
    grid = kept['grid']
    i = np.clip((x - REACH[0]) / CELL, 0, grid.shape[0] - 1.001)
    j = np.clip((z - REACH[2]) / CELL, 0, grid.shape[1] - 1.001)
    a, b = i.astype(int), j.astype(int)
    p, q = (i - a)[..., None], (j - b)[..., None]
    out = (grid[a, b] * (1 - p) + grid[a + 1, b] * p) * (1 - q) + (grid[a, b + 1] * (1 - p) + grid[a + 1, b + 1] * p) * q
    return out[..., 0], out[..., 1], out[..., 2]


def bed(s, w):
    return smooth(OPEN, OPEN + 14, s) * (ROUND - np.sqrt(np.maximum(ROUND ** 2 - np.minimum(np.abs(w), ROUND) ** 2, 0)))


def gorge(x, y, z):
    s, w, high = lane(x, z)
    h = y - high
    wide = np.abs(w)
    roof = np.interp(s, [TUNNEL[0] - 1.5, TUNNEL[0], TUNNEL[1], TUNNEL[1] + 1.5], [60, 8.6, 8.6, 60]) - 0.09 * w * w
    d = np.maximum((bed(s, w) - 1.25 - h) * 0.85, (wide - 6.3 - 0.27 * np.maximum(h - 2, 0)) * 0.95)
    return np.maximum(np.maximum(d, (h - roof) * 0.85), np.maximum(OPEN + 3 - s, s - BESIDE) * 0.9)


def shelf(x, y, z):
    s, w, high = lane(x, z)
    h = y - high
    side = (np.abs(w) - 3.6 - 0.4 * np.maximum(-h - 1.4, 0)) * 0.92
    return np.maximum(np.maximum(h + 1.4, side), np.maximum(57 - s, s - 103) * 0.8)


def world(points):
    c, w = math.cos(2.234 - math.pi), math.sin(2.234 - math.pi)
    u, y, v = np.moveaxis(np.asarray(points, float), -1, 0)
    return np.stack([270 + u * c + v * w, y, -332 - u * w + v * c], -1)


def written(every=4.0):
    s, flat, y, *_ = way()
    goals = np.linspace(0, s[-1], round(s[-1] / every) + 1)
    points = np.stack([np.interp(goals, s, one) for one in (flat[:, 0], y, flat[:, 1])], 1)
    return world(points).round(2).tolist()


if __name__ == '__main__':
    import json
    import sys
    s, flat, y, grade, ahead, bend = way()
    d = np.load(sys.argv[1])
    top, ground = np.maximum(d['top'], d['ground']), d['ground']
    look = lambda grid, u, v: grid[np.clip(np.round(v + 90).astype(int), 0, 230), np.clip(np.round(u).astype(int), 0, 140)]
    side = np.stack([-ahead[:, 1], ahead[:, 0]], 1)
    print('comprimento', s[-1], 'fim', flat[-1].round(1), 'y', y[-1].round(1), 'raio menor', round(1 / np.abs(bend).max(), 1))
    for i in range(0, len(s), 12):
        u, v = flat[i]
        cells = [look(top, *(flat[i] + side[i] * w)) - y[i] for w in (-9, -5, 0, 5, 9)]
        print(f's {s[i]:4.0f} u {u:6.1f} v {v:6.1f} y {y[i]:5.1f} rampa {grade[i] * 100:3.0f}% raio {min(999, abs(1 / (bend[i] or 1e-9))):4.0f} {"-" if abs(bend[i]) < 1e-3 else "esq" if bend[i] > 0 else "dir"} | da esquerda (morro) para a direita:', ' '.join(f'{c:6.1f}' for c in cells), '| chao', round(float(look(ground, u, v)), 1))
    with open(sys.argv[2], 'w') as f:
        at, rows, guard = trough()
        json.dump({'step': STEP, 'mark': 40, 'points': np.stack([flat[:, 0], y, flat[:, 1]], 1).tolist(), 'at': at.tolist(), 'rows': rows.round(3).tolist(), 'guard': [one.round(3).tolist() for one in guard]}, f)
