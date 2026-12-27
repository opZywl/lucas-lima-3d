import math
import numpy as np
from dragons_shape import SIDES, at, flow, rig

RIG = rig(
    ('body', None, 0, 0, 0), ('chest', 'body', 0, 0.02, -0.26), ('neck1', 'chest', 0, 0.13, -0.6), ('neck2', 'neck1', 0, 0.25, -0.84), ('neck3', 'neck2', 0, 0.36, -1.08), ('head', 'neck3', 0, 0.43, -1.32), ('jaw', 'head', 0, 0.375, -1.42),
    ('glare', 'head', 0, 0.485, -1.55), ('ant1?', 'head', 0.07, 0.56, -1.44), ('ant2?', 'ant1?', 0.36, 0.86, -1.3),
    ('fore1?', 'chest', 0.2, 0.17, -0.4), ('fore2?', 'fore1?', 0.86, 0.34, -0.44), ('fore3?', 'fore2?', 1.52, 0.34, -0.7),
    ('hind1?', 'body', 0.14, 0.08, 0.3), ('hind2?', 'hind1?', 0.66, 0.13, 0.86),
    ('leg?', 'body', 0.15, -0.02, 0.26), ('shin?', 'leg?', 0.33, -0.17, 0.1),
    ('tail1', 'body', 0, 0.0, 0.5), ('tail2', 'tail1', 0, 0.0, 0.88), ('tail3', 'tail2', 0, 0.0, 1.28), ('tail4', 'tail3', 0, 0.0, 1.66), ('fan', 'tail4', 0, 0.0, 1.98)
)

LEAD = [(0.13, 0.17, -0.46), (0.48, 0.28, -0.56), (0.86, 0.35, -0.56), (1.2, 0.36, -0.68), (1.52, 0.36, -0.8), (1.92, 0.36, -0.74), (2.3, 0.34, -0.48), (2.56, 0.32, -0.08), (2.68, 0.3, 0.34)]
TRAIL = [(0.1, 0.07, 0.36), (0.42, 0.12, 0.62), (0.78, 0.17, 0.64), (1.14, 0.21, 0.42), (1.46, 0.24, 0.1), (1.82, 0.27, 0.42), (2.18, 0.29, 0.62), (2.46, 0.3, 0.56), (2.67, 0.3, 0.42)]
OWN = [0, 0.75, 1.5, 2.0, 2.5, 2.95, 3, 3, 3]
HIND = [(0.1, 0.09, 0.26), (0.36, 0.13, 0.4), (0.62, 0.15, 0.66), (0.82, 0.15, 1.0), (0.92, 0.15, 1.42), (0.98, 0.14, 1.86), (0.9, 0.14, 2.34)]
HIND_END = [(0.08, 0.04, 0.6), (0.22, 0.06, 0.88), (0.38, 0.09, 1.06), (0.56, 0.11, 1.22), (0.74, 0.12, 1.5), (0.86, 0.13, 1.92), (0.88, 0.14, 2.36)]
HIND_OWN = [0, 0.15, 0.5, 0.9, 1, 1, 1]
SKIN = 'fur'


def torn(lead, trail, own, count, seed, deep, ruin, lobes=0.5):
    dice = np.random.default_rng(seed)
    a, b = flow(lead, count), flow(trail, count)
    share = np.interp(np.linspace(0, len(own) - 1, count), range(len(own)), own)
    for u in range(count):
        f = u / (count - 1)
        bite = (0.5 + 0.5 * math.cos(u * math.pi)) * deep * (0.45 + dice.random() * 0.8) * math.sin(math.pi * min(1, f * 1.1 + 0.04)) ** 0.5
        bite += ruin.get(u, 0)
        b[u] = b[u] + (a[u] - b[u]) * bite
    return [tuple(p) for p in a], [tuple(p) for p in b], list(share)


class Sheet:
    def __init__(self, lead, trail, own, camber):
        points, shares = [], []
        for u in range(len(lead)):
            for t in np.linspace(0, 1, 15):
                p = np.asarray(lead[u]) * (1 - t) + np.asarray(trail[u]) * t
                p[1] += math.sin(t * math.pi) * camber
                points.append(p)
                shares.append(own[u])
        self.points, self.shares = np.array(points), np.array(shares)

    def on(self, x, z):
        gap = np.hypot(self.points[:, 0] - x, self.points[:, 2] - z)
        near = np.argsort(gap)[:4]
        w = 1 / (gap[near] + 0.02)
        w /= w.sum()
        return (x, float(self.points[near, 1] @ w), z), float(self.shares[near] @ w)


def crescent(b, sheet, s, tie, x, z, r, turn, thin=0.6, zone='white', steps=9):
    outer, inner, own = [], [], []
    steps = 5 if b.level else steps
    for i in range(steps):
        q = -1.34 + 2.68 * i / (steps - 1)
        c, k = math.cos(q), math.sin(q)
        for bag, w in ((outer, c * r), (inner, c * r * thin - 0.0)):
            px, pz = x + math.cos(turn) * w - math.sin(turn) * k * r, z + math.sin(turn) * w + math.cos(turn) * k * r
            spot, share = sheet.on(px, pz)
            bag.append(spot)
        own.append(share)
    b.web(outer, inner, own, tie, zone, s, thick=0.03, camber=0, n=6)


def hook(b, root, way, bend, long, r, zone, tie, n=6):
    root, way, bend = (np.asarray(v, float) for v in (root, way, bend))
    way = way / np.linalg.norm(way)
    run = (0, 0.35, 0.7, 1) if not b.level else (0, 0.5, 1)
    path = [root + way * long * t + bend * long * t * t for t in run]
    b.cord(path, [r * (1 - 0.93 * t ** 1.3) for t in run], zone, tie, n=n)


def breu(b):
    b.detail, b.reach = 150, 0.24
    belly = lambda t, k: 'soft' if 0.64 < k < 0.86 else SKIN
    b.loaf([(0.56, 0.0, 0.088, 0.09), (0.36, 0.0, 0.13, 0.13), (0.14, 0.0, 0.15, 0.15), (-0.06, 0.005, 0.175, 0.175), (-0.22, 0.02, 0.245, 0.235), (-0.4, 0.045, 0.3, 0.28), (-0.55, 0.085, 0.25, 0.235), (-0.68, 0.135, 0.16, 0.16)], belly, ('tail1', 'body', 'chest', 'neck1'), 18, under=1.12)
    run = [(0.5, 0.098), (0.7, 0.088), (0.88, 0.078), (1.08, 0.068), (1.28, 0.058), (1.48, 0.049), (1.66, 0.041), (1.84, 0.034), (2.02, 0.028)]
    b.tube([(0, 0, z) for z, _ in run], [r for _, r in run], SKIN, ('body', 'tail1', 'tail2', 'tail3', 'tail4', 'fan'), [0.7, 1.4, 2.0, 2.45, 3.0, 3.5, 4.0, 4.5, 5], n=9, ends=(False, True), out=(0, 1, 0))
    neck = flow([(0, 0.1, -0.54), (0, 0.19, -0.74), (0, 0.29, -0.95), (0, 0.375, -1.14), (0, 0.42, -1.34)], 10 if not b.level else 6)
    f = np.linspace(0, 1, len(neck))
    share = np.interp(f, [0, 0.2, 0.46, 0.72, 1], [0.35, 1.1, 2.0, 3.0, 4.0])
    ties = ('chest', 'neck1', 'neck2', 'neck3', 'head')
    b.tube(neck, np.interp(f, [0, 0.22, 0.5, 0.8, 1], [0.19, 0.138, 0.106, 0.094, 0.106]), belly, ties, share, n=12, out=(0, 1, 0))
    b.loaf([(-1.27, 0.425, 0.07, 0.07), (-1.32, 0.435, 0.145, 0.118), (-1.41, 0.448, 0.188, 0.138), (-1.51, 0.44, 0.182, 0.124), (-1.62, 0.418, 0.138, 0.092), (-1.74, 0.396, 0.102, 0.066), (-1.85, 0.38, 0.076, 0.05), (-1.915, 0.374, 0.045, 0.034), (-1.935, 0.372, 0.02, 0.016)], SKIN, 'head', 18, power=2.3)
    b.loaf([(-1.36, 0.345, 0.11, 0.046), (-1.5, 0.328, 0.13, 0.05), (-1.64, 0.32, 0.104, 0.043), (-1.78, 0.318, 0.074, 0.034), (-1.88, 0.322, 0.05, 0.024), (-1.905, 0.326, 0.02, 0.012)], SKIN, 'jaw', 13)
    b.loaf([(-1.4, 0.366, 0.1, 0.024), (-1.56, 0.36, 0.1, 0.024), (-1.74, 0.354, 0.066, 0.02), (-1.84, 0.352, 0.04, 0.012)], 'blush', 'jaw', 8)
    for q in range(5 if not b.level else 3):
        z = -0.64 - q * 0.135 if not b.level else -0.66 - q * 0.25
        k = float(np.interp(-z, -neck[:, 2], np.arange(len(neck))))
        mid = np.array([np.interp(k, range(len(neck)), neck[:, i]) for i in range(3)])
        r = float(np.interp(k / (len(neck) - 1), [0, 0.22, 0.5, 0.8, 1], [0.19, 0.138, 0.106, 0.094, 0.106]))
        own = float(np.interp(k, range(len(neck)), share))
        arc = [mid + (math.sin(a) * r * 1.02, -math.cos(a) * r * 1.02, 0.028 * math.cos(a)) for a in np.radians(np.linspace(-62, 62, 7 if not b.level else 4))]
        wide = [0.004, 0.018, 0.024, 0.026, 0.024, 0.018, 0.004] if not b.level else [0.004, 0.026, 0.026, 0.004]
        b.cord(arc, wide, 'gear', ties, [own] * len(arc), n=4, out=(0, 0, 1))
    ridge = [(-1.2, 0.47, 0.05), (-1.04, 0.44, 0.07), (-0.87, 0.375, 0.085), (-0.69, 0.32, 0.1), (-0.5, 0.31, 0.125), (-0.28, 0.25, 0.14), (-0.05, 0.185, 0.13), (0.18, 0.15, 0.115), (0.4, 0.125, 0.105), (0.62, 0.092, 0.092), (0.82, 0.08, 0.083), (1.02, 0.068, 0.076), (1.22, 0.058, 0.068), (1.42, 0.048, 0.06), (1.62, 0.04, 0.053)]
    where = [('neck3', 'head'), ('neck3', 'head'), ('neck2', 'neck3'), ('neck1', 'neck2'), ('chest', 'neck1'), 'chest', 'body', 'body', 'body', ('tail1', 'tail2'), ('tail1', 'tail2'), ('tail2', 'tail3'), ('tail2', 'tail3'), ('tail3', 'tail4'), ('tail3', 'tail4')]
    lean = [0.6, 0.2, 0.4, 0.4, 0.3, None, None, None, None, 0.2, 0.7, 0.2, 0.8, 0.2, 0.8]
    for i, ((z, y, r), tie, own) in enumerate(zip(ridge, where, lean)):
        if b.level and i % 2:
            continue
        spot = np.array((0, y - 0.018, z))
        tip = spot + np.array((0, r * 1.05, r * 1.75))
        shape = ((0, 0.62), (0.4, 0.5), (0.8, 0.2), (1, 0.03))
        b.leaf(spot, tip, r * 0.62, r * 0.24, 'dark', tie, None if own is None else ([0, 1], [own, own]), facing=(1, 0, 0), shape=shape, n=6)
    b.leaf((0, 0.555, -1.45), (0, 0.8, -0.96), 0.05, 0.046, 'horn', 'head', facing=(0, 1, 0), shape=((0, 0.8), (0.18, 1.0), (0.55, 0.68), (0.85, 0.3), (1, 0.03)), n=7, bow=0.05)
    for s, n in SIDES:
        for x, y, z, tx, ty, tz, r in ((0.075, 0.545, -1.47, 0.17, 0.79, -1.02, 0.044), (0.135, 0.505, -1.44, 0.34, 0.68, -1.04, 0.04), (0.168, 0.445, -1.42, 0.43, 0.5, -1.12, 0.034)):
            b.leaf(at(s, x, y, z), at(s, tx, ty, tz), r, r * 0.92, 'horn', 'head', facing=at(s, 0.5, 1, 0), shape=((0, 0.85), (0.18, 1.0), (0.55, 0.66), (0.85, 0.28), (1, 0.03)), n=6, bow=0.045)
        eye, look = at(s, 0.132, 0.482, -1.565), at(s, 0.68, 0.26, -0.69)
        b.orb(eye, 0.09, look, ball='bell', pupil='bell', hole=0.5, wide=0.9, tall=0.92, deep=0.6, spark=0, n=14)
        out, lat, up = b.frame(look)
        ahead = 1.0 if lat[2] < 0 else -1.0
        slit = [np.asarray(eye) + (up * y + lat * 0.012 * ahead * (1 - abs(y) * 8)) * 0.92 + out * 0.09 * 0.6 * math.sqrt(max(0.02, 1 - (y / 0.09) ** 2)) * 1.03 for y in (-0.067, -0.034, 0, 0.034, 0.067)]
        b.cord(slit if not b.level else slit[::2], [0.002, 0.012, 0.016, 0.012, 0.002] if not b.level else [0.002, 0.016, 0.002], 'ink', 'head', n=4, out=out)
        b.lid(eye, 0.09, look, SKIN, tall=0.92, deep=0.6, rest=38, shut=-22, tilt=17, puff=1.14)
        b.lid(eye, 0.09, look, SKIN, tall=0.92, deep=0.6, rest=62, shut=16, low=True, puff=1.1)
        b.leaf(at(s, 0.05, 0.492, -1.72), at(s, 0.19, 0.572, -1.36), 0.052, 0.03, 'dark', 'head', facing=at(s, 0.55, 1, -0.1), shape=((0, 0.2), (0.3, 0.8), (0.62, 1.0), (0.85, 0.7), (1, 0.15)), n=7)
        path = [at(s, 0.165, 0.5, -1.55), at(s, 0.21, 0.515, -1.4), at(s, 0.25, 0.53, -1.1), at(s, 0.27, 0.54, -0.7), at(s, 0.28, 0.54, -0.2)]
        b.cord(path, [0.036, 0.034, 0.026, 0.014, 0.002], 'bell', 'glare', n=4, out=at(s, 1, 0.2, 0), flat=0.5)
        if not b.level:
            b.bead(at(s, 0.036, 0.408, -1.89), 0.012, 'ink', 'head', 6, 4, (1, 0.7, 1.3), up=at(s, 0.6, 0.7, -0.3))
        for x, y, z, r in ((0.046, 0.352, -1.88, 0.052), (0.082, 0.348, -1.76, 0.036), (0.112, 0.348, -1.64, 0.03)):
            b.spike(at(s, x, y + 0.012, z), at(s, 0.12, -1, 0.12), r * 1.5, r * 0.36, 'horn', 'head', n=5)
        for x, y, z, r in ((0.058, 0.336, -1.82, 0.034), (0.094, 0.334, -1.7, 0.028)):
            b.spike(at(s, x, y, z), at(s, 0.14, 1, 0.1), r * 1.5, r * 0.36, 'horn', 'jaw', n=5)
        tie = ('chest', f'fore1{n}', f'fore2{n}', f'fore3{n}')
        lead, trail, own = torn(LEAD, TRAIL, OWN, 25, 7, 0.12, {5: 0.08, 9: 0.13, 14: 0.1, 18: 0.2, 21: 0.12})
        b.web(lead, trail, own, tie, lambda t, k: 'dark' if 0.4 < k < 0.6 else 'soft', s, thick=0.013, camber=0.07, n=12, keep=tuple(range(0, 25, 3)))
        top = Sheet(lead, trail, own, 0.07)
        pick = b.pick(25, 8, 0.4)
        bone = lambda u: float(np.interp(u, [0, 5, 9, 12, 15, 24], [0.098, 0.09, 0.062, 0.062, 0.038, 0.01]))
        b.tube([at(s, *lead[u]) for u in pick], [bone(u) for u in pick], SKIN, tie, [own[u] for u in pick], n=8)
        b.bead(at(s, 0.21, 0.21, -0.36), 0.155, SKIN, f'fore1{n}', 10, 7, (1, 0.82, 1.35), roll=-0.35 * s)
        wrist = np.array(lead[12])
        b.bead(at(s, *(wrist + (0.0, 0, 0.02))), 0.062, SKIN, f'fore2{n}', 8, 5)
        hook(b, at(s, *(wrist + (-0.02, 0.0, -0.03))), at(s, 0.1, 0.02, -1), at(s, 0.55, -0.06, 0.12), 0.27, 0.042, 'horn', f'fore2{n}')
        hook(b, at(s, *(wrist + (0.05, 0.02, -0.03))), at(s, 0.5, 0.05, -0.9), at(s, 0.5, 0.0, 0.25), 0.18, 0.032, 'horn', f'fore2{n}')
        for start, end in ((12.4, 15), (12.7, 18.5), (13.2, 22), (6, 6.5)):
            b.spar(lead, trail, own, tie, 'dark', s, start, end, 0.02, camber=0.07, n=4, reach=0.9)
        crescent(b, top, s, tie, 2.0, 0.02, 0.27, math.radians(205))
        crescent(b, top, s, tie, 0.72, 0.16, 0.2, math.radians(215))
        crescent(b, top, s, tie, 1.16, -0.1, 0.12, math.radians(200))
        lead, trail, own = torn(HIND, HIND_END, HIND_OWN, 17, 11, 0.16, {6: 0.12, 11: 0.2})
        pair = (f'hind1{n}', f'hind2{n}')
        b.web(lead, trail, own, pair, lambda t, k: 'dark' if 0.4 < k < 0.6 else 'soft', s, thick=0.012, camber=0.04, n=10, keep=(0, 3, 6, 9, 12, 14, 16))
        pick = b.pick(17, 5, 0.35)
        b.tube([at(s, *lead[u]) for u in pick], [0.034 * (1 - 0.85 * (u / 16) ** 0.8) for u in pick], SKIN, pair, [own[u] for u in pick], n=6)
        crescent(b, Sheet(lead, trail, own, 0.04), s, pair, 0.62, 0.96, 0.13, math.radians(120))
        stem = flow([(0.07, 0.555, -1.44), (0.2, 0.74, -1.42), (0.38, 0.87, -1.28), (0.58, 0.94, -1.02), (0.76, 0.95, -0.66), (0.86, 0.92, -0.26)], 13 if not b.level else 6)
        share_a = np.interp(np.linspace(0, 1, len(stem)), [0, 0.22, 0.46, 1], [0, 0.35, 1, 1])
        whip = (f'ant1{n}', f'ant2{n}')
        b.cord([at(s, *p) for p in stem], np.linspace(0.026, 0.005, len(stem)), SKIN, whip, share_a, n=5)
        comb = [0.002, 0.004, 0.006, 0.01, 0.015, 0.022, 0.029, 0.034, 0.036, 0.034, 0.028, 0.018, 0.003] if not b.level else [0.002, 0.008, 0.02, 0.034, 0.034, 0.003]
        b.web([(p[0] - w * 0.8, p[1] + w * 0.6, p[2] - w * 0.3) for p, w in zip(stem, comb)], [(p[0] + w * 0.8, p[1] - w * 0.6, p[2] + w * 0.3) for p, w in zip(stem, comb)], share_a, whip, lambda t, k: 'white' if t > 0.62 else SKIN if isinstance(SKIN, str) else 'dark', s, thick=0.007, camber=0, n=6)
        for q in range(5 if not b.level else 3):
            z = -0.47 + q * (0.125 if not b.level else 0.24)
            wide = float(np.interp(z, [-0.54, -0.4, -0.24, -0.06, 0.14], [0.25, 0.3, 0.255, 0.18, 0.15]))
            tall = float(np.interp(z, [-0.54, -0.4, -0.24, -0.06, 0.14], [0.235, 0.28, 0.24, 0.18, 0.15]))
            high = float(np.interp(z, [-0.54, -0.4, -0.24, -0.06, 0.14], [0.085, 0.045, 0.02, 0.005, 0.0]))
            hold = 'chest' if z < -0.12 else 'body'
            arc = lambda out, shift: [at(s, math.cos(a) * wide * out, high + math.sin(a) * tall * out * (1.12 if a < 0 else 1), z + shift + 0.07 * math.sin(a * 1.1)) for a in np.radians(np.linspace(24, -74, 7 if not b.level else 4))]
            b.cord(arc(1.0, 0.062), [0.004, 0.02, 0.029, 0.032, 0.029, 0.02, 0.004] if not b.level else [0.004, 0.036, 0.036, 0.004], 'mark', hold, n=4, out=at(s, 0.5, 0.1, 1))
            if not b.level:
                b.cord(arc(1.05, 0.0), [0.006, 0.026, 0.031, 0.032, 0.03, 0.024, 0.006], SKIN, hold, n=5, out=at(s, 0.5, 0.1, 1))
        b.tube([at(s, 0.12, 0.0, 0.26), at(s, 0.24, -0.06, 0.18), at(s, 0.33, -0.17, 0.1)], [0.105, 0.078, 0.05], SKIN, (f'leg{n}', f'shin{n}'), [0, 0, 0.45], n=9)
        b.tube([at(s, 0.33, -0.17, 0.1), at(s, 0.335, -0.3, 0.24), at(s, 0.33, -0.45, 0.27)], [0.05, 0.034, 0.03], SKIN, (f'leg{n}', f'shin{n}'), [0.55, 1, 1], n=7)
        b.bead(at(s, 0.33, -0.475, 0.22), 0.05, SKIN, f'shin{n}', 8, 5, (1.05, 0.62, 1.5))
        for x in (-0.034, 0.0, 0.034):
            hook(b, at(s, 0.33 + x, -0.475, 0.16), at(s, x * 5, -0.05, -1), at(s, 0, -0.35, 0), 0.085, 0.019, 'horn', f'shin{n}', n=4)
    lobes = ((-64, 0.4, 0.075), (-44, 0.64, 0.085), (-26, 0.5, 0.08), (-9, 0.78, 0.095), (9, 0.6, 0.085), (24, 0.86, 0.09), (43, 0.56, 0.08), (61, 0.7, 0.075))
    for i, (turn, long, wide) in enumerate(lobes):
        a = math.radians(turn)
        tip = np.array((math.sin(a) * long * 0.86, 0.012 * (i % 3), 1.86 + math.cos(a) * long))
        b.leaf((0, 0.0, 1.86), tip, wide, 0.011, 'soft' if i % 2 else 'dark', 'fan', facing=(0, 1, 0), shape=((0, 0.25), (0.3, 0.85), (0.55, 1.0), (0.78, 0.6), (1, 0.03)), n=6, bow=0.03)
