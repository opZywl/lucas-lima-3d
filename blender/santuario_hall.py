import math

import numpy as np

from santuario_clay import Piece, ball, blend, facets, frames, grid, ladder, linear, merged, outward, tube, unit
from santuario_plan import curb, DEG, END, EYELET, HALF, ISLE, LEDGES, NESTS, POOLS, RIBS, SWIRL, TAU, even, polar, smooth, spline, way
from santuario_rock import inner, strata

BANDS = [(0.0, '#7c4a5c'), (1.6, '#c06a5c'), (2.6, '#f0c39a'), (3.1, '#e58a6c'), (4.6, '#fae6c6'), (5.6, '#d9964f'), (6.3, '#f6d5ac'), (8.2, '#e77f66'), (8.8, '#fbeed6'), (10.6, '#efb184'), (11.4, '#c9804a'), (12.0, '#f9dfbd'), (14.2, '#ea9478'), (15.6, '#fbeed8'), (16.2, '#dca058'), (18.0, '#f3c6a0'), (18.6, '#e27a66'), (20.4, '#fae4c8'), (22.8, '#eaa27e'), (23.4, '#cf8a4c'), (25.0, '#f8dcc0'), (27.4, '#e98c78'), (28.2, '#fcf0dc'), (30.6, '#e0a468'), (31.4, '#f5cdb0'), (33.8, '#e9907c'), (34.6, '#fbe8d2'), (37.2, '#d8b48c'), (39.0, '#f4e4d2'), (60.0, '#f4e4d2')]


def painted(piece):
    p = piece.points
    t = np.degrees(np.arctan2(p[:, 2], p[:, 0])) % 360
    s = strata(t, p[:, 1])
    xs = np.array([b[0] for b in BANDS])
    tones = np.array([linear(b[1]) for b in BANDS])
    piece.tone = tones[np.clip(np.searchsorted(xs, s + 1.4, 'right') - 1, 0, len(xs) - 1)]
    piece.set('strata', np.clip(s + 8, 0.5, 100))
    flat = smooth(0.62, 0.9, piece.normals[:, 1])
    mouth = smooth(53.5, 60, p[:, 0] + 1.3 * np.sin(p[:, 1] * 0.9 + p[:, 2] * 0.6))
    piece.set('moss', np.maximum(flat * smooth(1.2, 3.0, p[:, 1]), mouth))
    return piece


def deck():
    turns = np.concatenate([np.arange(50, 84, 2.0), np.linspace(84, END, 187)])
    r, y = way(turns)
    prof = [(-HALF - 0.62, -0.7), (-HALF - 0.1, -0.02), (-HALF + 0.9, 0.0), (0.0, 0.05), (HALF - 0.9, 0.0), (HALF + 0.1, -0.02), (HALF + 1.6, -0.5)]
    rows = np.stack([polar(r + u, turns, y + v) for u, v in prof], 1)
    points, tris = grid(rows)
    piece = Piece(points, tris)
    if piece.normals[:, 1].mean() < 0:
        piece.flip()
    lane = np.abs(np.tile([p[0] for p in prof], len(turns)))
    row = np.repeat(np.arange(len(turns)), len(prof))
    dice = np.random.default_rng(4)
    piece.tone = blend(linear('#f3dfbd'), linear('#d8b592'), smooth(1.6, 3.6, lane)) * (0.93 + 0.1 * dice.random(len(turns)))[row][:, None]
    wet = smooth(1.4, 0.2, points[:, 1])
    piece.tone = blend(piece.tone, linear('#6f8f8a'), wet * 0.75)
    return piece


def dashes():
    out = []
    for t in np.arange(92, 508, 8.2):
        turns = np.linspace(t, t + 3.5, 4)
        r, y = way(turns)
        rows = np.stack([polar(r + u, turns, y + 0.085) for u in (-0.15, 0.15)], 1)
        points, tris = grid(rows)
        piece = Piece(points, tris, None, '#fff6e4')
        if piece.normals[:, 1].mean() < 0:
            piece.flip()
        out.append(piece)
    return merged(out)


def kerbs():
    out = []
    edge = 0
    starts = np.arange(80, 533, 4.9)
    for i, a in enumerate(starts):
        for side in (-1, 1):
            if side < 0 and i % 9 == 8 and a < 300:
                continue
            if side > 0 and 336 < a + 2.4 < 359:
                continue
            if side > 0 and a + 2.4 > 516:
                continue
            if side < 0 and a + 4.65 > END:
                continue
            turns = np.array([a + 0.25, a + 2.45, a + 4.65])
            r, y = way(turns)
            tall, flare = curb(turns, side)
            if tall.max() < 0.02:
                continue
            at = r + side * (HALF + 0.05 + flare)
            prof = [(0.0, -0.12), (0.07, 0.3), (0.2, 0.4), (0.46, 0.4), (0.62, 0.22), (0.66, -0.3)]
            rows = np.stack([polar(at + side * u, turns, y + (v * tall if v > 0 else v) - 0.05 * (1 - tall)) for u, v in prof], 1)
            points, tris = grid(rows, False)
            piece = Piece(points, tris, None, ('#f08a72', '#fbf0dc')[(i + edge) % 2])
            if piece.normals[:, 1].mean() < 0:
                piece.flip()
            out.append(facets(piece, 40))
    r, y = way(END)
    along = np.array((-math.sin(END * DEG), 0, math.cos(END * DEG)))
    for k in range(4):
        a, b = -HALF + 1.78 * k + 0.04, -HALF + 1.78 * k + 1.7
        prof = [(0.0, -0.12), (0.07, 0.3), (0.2, 0.4), (0.46, 0.4), (0.62, 0.22), (0.66, -0.3)]
        rows = np.array([[polar(r + u, END, y + v) + along * (q - 0.5) for q, v in prof] for u in (a, (a + b) / 2, b)])
        points, tris = grid(rows, False)
        piece = Piece(points, tris, None, ('#f08a72', '#fbf0dc')[k % 2])
        if piece.normals[:, 1].mean() < 0:
            piece.flip()
        out.append(facets(piece, 40))
    return merged(out)


def dome(s):
    a = s * math.pi / 2
    return EYELET + (38.2 - EYELET) * np.cos(a) ** 0.86, 35.4 + 18.2 * np.sin(a) ** 1.05


def ribs():
    out = []
    u = np.linspace(-1, 1, 11)
    peak = np.abs(np.cos(2.5 * math.pi * u))
    bow = 1 - u ** 2
    top = 0.1 + 0.62 * bow ** 0.8 + 0.34 * peak * bow ** 0.35
    low = top - 0.2 - 0.62 * bow ** 0.6
    prof = np.concatenate([np.stack([u, top], 1), np.stack([u, low], 1)[-2:0:-1]])
    n = 13
    for i in range(RIBS):
        base = 360 / RIBS * i + 5
        if abs((base - 170 + 180) % 360 - 180) < 15:
            continue
        s = np.linspace(0, 1, n) ** 0.92
        r, y = dome(s)
        turn = base + SWIRL * s ** 1.25
        path = polar(r, turn, y)
        ahead = unit(np.gradient(path, axis=0))
        over = unit(np.stack([-path[:, 0] * 0.55, np.full(n, 9.0) + 24 * s, -path[:, 2] * 0.55], 1) * -1)
        side = unit(np.cross(ahead, over))
        out_ = unit(np.cross(side, ahead))
        roll = 0.08 + 0.34 * smooth(0.0, 0.4, s) - 0.1 * s
        half = 0.5 * TAU * r / RIBS * (0.86 - 0.12 * s) * np.where(s < 0.12, 1.06, 1)
        thick = 1.7 - 1.0 * s
        rows = []
        for k in range(n):
            c, w = math.cos(roll[k]), math.sin(roll[k])
            a, b = side[k] * c + out_[k] * w, out_[k] * c - side[k] * w
            rows.append(path[k] + a * (prof[:, 0] * half[k])[:, None] + b * (prof[:, 1] * thick[k])[:, None])
        rows = np.array(rows)
        flat_ = np.hypot(rows[..., 0], rows[..., 2])
        clear = 36.0 - 6.5 * smooth(42.0, 46.5, rows[..., 1])
        kept = np.where(flat_ < clear, clear + 0.1 * np.maximum(flat_ - clear, -6), flat_)
        rows[..., 0] *= kept / flat_
        rows[..., 2] *= kept / flat_
        points, tris = grid(rows, True, (False, True))
        tris = outward(points, tris, path.mean(0))
        v = np.concatenate([np.repeat(s, len(prof)), [1]])
        across = np.concatenate([np.tile(prof[:, 0], n), [0]])
        crest = np.abs(np.cos(2.5 * math.pi * across))
        tone = ladder([(0, '#e9a386'), (0.4, '#f7e3d2'), (0.7, '#d6b6cf'), (1, '#e6f7ea')], np.clip(v, 0, 1))
        piece = Piece(points, tris, None, tone)
        piece.set('rib', v)
        piece.set('strata', 46.7 + 7.7 * np.clip(v + 0.035 * crest - 0.05 * across ** 2, 0, 1))
        piece.set('moss', 0.62 * smooth(0.07, 0.0, v) * crest)
        out.append(facets(piece, 50))
    n = 40
    a = np.linspace(0, 360, n, endpoint=False)
    ring = np.stack([polar(EYELET + 1.0 * math.cos(q), a, 53.9 + 0.95 * math.sin(q)) for q in np.linspace(0, TAU, 6, endpoint=False)], 1)
    points, tris = grid(np.vstack([ring, ring[:1]]), True)
    side = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    mid = points[tris].mean(1)
    core = mid.copy()
    core[:, 1] = 0
    core = unit(core) * EYELET + (0, 53.9, 0)
    if (side * (mid - core)).sum() < 0:
        tris = tris[:, ::-1]
    out.append(Piece(points, tris, None, '#d9f2e4'))
    return merged(out)


def cups():
    out = []
    n = 26
    for i, (deg, r, size, y) in enumerate(POOLS):
        dice = np.random.default_rng(90 + i)
        a = np.linspace(0, TAU, n, endpoint=False)
        lobes = 1 + 0.035 * np.sin(a * 3 + i) + 0.03 * np.sin(a * 5 + i * 2.1)
        flute = np.sin(a * 13 + i) * 0.5 + 0.5
        centre = polar(r, deg)
        foot = -3.4 if y < 4 else -1.0
        prof = [(0.0, -0.36), (size - 1.1, -0.34), (size - 0.5, -0.12), (size - 0.24, 0.16), (size + 0.02, 0.2), (size + 0.26, 0.02), (size + 0.42, -0.6), (size + 0.5, -1.5), (size + 0.72, -2.4)]
        prof += [(size + 1.0 + 0.12 * k, -2.4 - (y - foot - 2.4) * k / 3) for k in (1, 2, 3)] if y - foot > 2.6 else []
        rows = []
        for u, v in prof:
            grow = lobes * (1 + (0.055 * flute * np.clip(-(v + 0.1) / 1.2, 0, 1) if u > size else 0))
            dip = -0.05 * flute if abs(u - size) < 0.3 else 0
            rows.append(np.stack([centre[0] + np.cos(a) * u * grow, np.full(n, y + v) + dip, centre[2] + np.sin(a) * u * grow], 1))
        points, tris = grid(np.array(rows), True)
        piece = Piece(points, tris)
        if piece.normals[n * 4, 1] < 0:
            piece.flip()
        u = np.repeat(np.array([p[0] for p in prof]) - size, n)
        v = np.repeat(np.array([p[1] for p in prof]), n)
        stripe = np.tile(flute, len(prof))
        side = ladder([(-9, '#6c4a58'), (-5, '#b9705e'), (-2.4, '#e9a57e'), (-0.8, '#f6d6ae'), (0.2, '#fff6e2')], v)
        side = blend(side, linear('#e2795f'), 0.35 * stripe * smooth(-0.3, -1.4, v))
        bed = blend(linear('#8fe6d8'), linear('#fff2d8'), smooth(-1.2, -0.3, u))
        piece.tone = np.where((u < -0.15)[:, None], bed, side)
        piece.glow = np.where((u < -0.6)[:, None], linear('#2fb7ae') * 0.25, np.zeros(3))
        out.append(piece)
    return merged(out)


def rope(a, b, sag, size=0.05, n=5, tone='#8a6a4c'):
    s = np.linspace(0, 1, n)[:, None]
    path = np.asarray(a) * (1 - s) + np.asarray(b) * s - np.array((0, 1, 0)) * (sag * 4 * s * (1 - s))
    return tube(path, size, 3, up=(0.3, 0.1, 1), tone=tone, caps=(False, False))


def nest(deg, r, y, seed):
    dice = np.random.default_rng(seed)
    centre = polar(r, deg, y)
    out = []
    dark, pale = linear('#8a5c34'), linear('#e2bd84')
    for i, (rad, high, thick) in enumerate(((2.8, 0.02, 0.4), (3.06, 0.55, 0.42), (2.98, 1.06, 0.36))):
        rows, tone = [], []
        for k in range(24):
            a = TAU * k / 24
            q = np.arange(6) * TAU / 6 + k * TAU / 12 * (1 if i % 2 else -1)
            lobe = np.where(np.arange(6) % 2, 1.16, 0.82) * thick
            wide = rad + 0.07 * math.sin(a * 5 + i * 2 + seed) + np.cos(q) * lobe
            rows.append(np.stack([np.cos(a) * wide, high + 0.05 * math.sin(a * 3 + i + seed) + np.sin(q) * lobe, np.sin(a) * wide], 1))
            tone.append(blend(np.repeat(dark[None], 6, 0), pale, np.where(np.arange(6) % 2, 1.0, 0.12)) * dice.uniform(0.86, 1.08))
        points, tris = grid(np.array(rows + rows[:1]), True)
        coil_ = Piece(points, tris, None, np.vstack(tone + tone[:1]))
        core = unit(points * (1, 0, 1)) * rad + (0, high, 0)
        if (coil_.normals * (points - core)).sum() < 0:
            coil_.flip()
        out.append(coil_)
    for k in range(7):
        a = TAU * (k + dice.uniform(-0.2, 0.2)) / 7
        way_ = np.array((math.cos(a), 0, math.sin(a)))
        path = np.array([way_ * u + (0, v, 0) for u, v in ((3.3, -0.25), (3.62, 0.5), (3.36, 1.2), (2.92, 1.5), (2.5, 1.16), (2.46, 0.55))])
        out.append(tube(path, 0.085, 4, up=(-way_[2], 0.1, way_[0]), tone='#f1dcae'))
    bed = np.linspace(0, TAU, 12, endpoint=False)
    points = np.vstack([np.stack([np.cos(bed) * 2.5, np.full(12, 0.3), np.sin(bed) * 2.5], 1), [[0, 0.12, 0]]])
    tris = np.stack([np.roll(np.arange(12), -1), np.arange(12), np.full(12, 12)], 1)
    out.append(Piece(points, outward(points, tris, (0, -9, 0)), None, '#e8cf98'))
    for k in range(17):
        a = dice.uniform(0, TAU)
        rr = 3.1 + dice.uniform(-0.3, 0.6)
        long = dice.uniform(1.3, 2.6)
        way_ = np.array((-math.sin(a), dice.uniform(-0.15, 0.4), math.cos(a))) + np.array((math.cos(a), 0, math.sin(a))) * dice.uniform(-0.35, 0.35)
        at = np.array((math.cos(a) * rr, dice.uniform(0.2, 1.5), math.sin(a) * rr))
        s = np.linspace(-0.5, 0.5, 3)[:, None]
        path = at + way_ * s * long - np.array((math.cos(a), 0, math.sin(a))) * (s * s * 1.1)
        out.append(tube(path, np.array([0.07, 0.12, 0.05]) * dice.uniform(0.9, 1.5), 4, up=(0.2, 1, 0.3), tone=('#8c6544', '#bfa27e', '#6d5240', '#d8c4a2')[int(dice.integers(4))]))
    return merged(out).move(*centre)


def lantern(at, size=1.0, seed=0, hang=0.0):
    dice = np.random.default_rng(seed)
    at = np.asarray(at, float)
    glow = linear(('#ffb45c', '#ff9f6a', '#ffd07a')[seed % 3])
    core = ball(at, (0.34 * size, 0.42 * size, 0.34 * size), 8, 5, tone='#ffe8bc')
    core.glow[:] = glow * 1.7
    parts = [core]
    turn = dice.uniform(0, TAU)
    for side in (-1, 1):
        n = 9
        rows = []
        for k, v in enumerate((0.0, 0.45, 0.8, 1.0)):
            a = np.linspace(-1.25, 1.25, n)
            ridge = 1 + 0.09 * (np.arange(n) % 2) * v
            rr = 0.86 * size * v * ridge
            x = np.sin(a) * rr
            y = -0.36 * size + np.cos(a) * rr * 1.05
            bulge = side * (0.2 + 0.36 * math.sin(v * math.pi * 0.62)) * size
            rows.append(np.stack([x, y, np.full(n, bulge) * (1 - 0.12 * np.abs(a))], 1))
        points, tris = grid(np.array(rows))
        shellp = Piece(points, tris, None, '#f7cdb8')
        if (shellp.normals[:, 2] * side).mean() < 0:
            shellp.flip()
        ridge = np.tile(np.arange(n) % 2, 4)
        shellp.tone = np.where(ridge[:, None] > 0, linear('#fbe6d2'), linear('#ee9c88'))
        shellp.glow[:] = glow * 0.42
        back = shellp.copy().flip()
        back.glow[:] = glow * 0.9
        both = merged([facets(shellp, 30), back])
        c, s = math.cos(turn), math.sin(turn)
        both.turn(np.array([(c, 0, s), (0, 1, 0), (-s, 0, c)]), at)
        parts.append(both)
    if hang:
        parts.append(rope(at + (0, 0.5 * size, 0), at + (0, hang, 0), 0, 0.035))
    out = merged(parts)
    out.set('sway', np.full(len(out.points), 0.25 if hang else 0.0))
    return out


ICO = None


def pebble(seed, level=1):
    global ICO
    if ICO is None:
        g = (1 + 5 ** 0.5) / 2
        v = np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)])
        t = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
        ICO = [(unit(v), t)]
        for _ in range(2):
            v, t = ICO[-1]
            edges = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
            keys, back = np.unique(edges, axis=0, return_inverse=True)
            mid = len(v) + back.reshape(3, -1).T
            v2 = np.vstack([v, unit(v[keys].mean(1))])
            t2 = np.concatenate([np.stack([t[:, 0], mid[:, 0], mid[:, 2]], 1), np.stack([t[:, 1], mid[:, 1], mid[:, 0]], 1), np.stack([t[:, 2], mid[:, 2], mid[:, 1]], 1), mid])
            ICO.append((v2, t2))
    dice = np.random.default_rng(seed)
    v, t = ICO[level]
    w = dice.normal(size=(5, 3))
    bump = sum(np.sin(v @ w[k] * 2.6 + k * 1.7) for k in range(5)) * 0.055
    return v * (1 + bump)[:, None], t


def cloudlet(at, size, seed, low='#d8587e', high='#ffc4d2', sway=1.0, level=1):
    v, t = pebble(seed, level)
    points = v * np.broadcast_to(np.asarray(size, float), 3) + np.asarray(at, float)
    piece = Piece(points, t)
    piece.tone = blend(linear(low), linear(high), smooth(-0.7, 0.85, v[:, 1] + 0.25 * v[:, 0]))
    piece.set('sway', np.full(len(points), sway))
    return piece


def tree(at, tall, seed, spread=1.0, low='#cf4f78', high='#ffbccb', level=1):
    dice = np.random.default_rng(seed)
    at = np.asarray(at, float)
    bend = np.array((dice.uniform(-1, 1), 0, dice.uniform(-1, 1))) * tall * 0.16
    path = np.array([at - (0, 0.4, 0), at + bend * 0.2 + (0, tall * 0.35, 0), at + bend * 0.9 + (0, tall * 0.68, 0), at + bend * 0.8 + (0, tall, 0)])
    parts = [tube(spline(path, 6), tall * np.array([0.085, 0.062, 0.05, 0.042, 0.034, 0.02]), 6, tone='#6d4a5a')]
    crown_ = path[-1]
    count = 5
    for k in range(count):
        a = k * 2.4 + dice.uniform(0, 1)
        rr = tall * (0.34 if k else 0) * spread
        size = tall * dice.uniform(0.27, 0.36) * spread
        spot = crown_ + (math.cos(a) * rr, tall * dice.uniform(-0.12, 0.1) + (0.12 * tall if not k else 0), math.sin(a) * rr)
        parts.append(cloudlet(spot, (size, size * 0.66, size), seed * 7 + k, low, high, 1.0, level))
        if k:
            parts.append(tube(np.array([path[2], (path[2] + spot) / 2 + (0, 0.2, 0), spot]), tall * np.array([0.03, 0.024, 0.014]), 4, tone='#6d4a5a', caps=(False, False)))
    return merged(parts)


def fern(at, size, seed, up=(0, 1, 0), low='#1f6a52', high='#8fdc8a'):
    dice = np.random.default_rng(seed)
    out = []
    count = 7
    for k in range(count):
        a = TAU * k / count + dice.uniform(-0.3, 0.3)
        way_ = np.array((math.cos(a), 0, math.sin(a)))
        side = np.array((-way_[2], 0, way_[0]))
        long = size * dice.uniform(0.75, 1.1)
        s = np.array([0, 0.35, 0.7, 1.0])
        mid = way_ * (long * s * (1 - 0.18 * s))[:, None] + np.array((0, 1, 0)) * (long * (0.95 * s - 0.95 * s ** 2.1))[:, None]
        half = long * np.array([0.03, 0.17, 0.13, 0.0])
        points = np.vstack([mid[:1], *[np.stack([mid[i] - side * half[i] - (0, half[i] * 0.45, 0), mid[i], mid[i] + side * half[i] - (0, half[i] * 0.45, 0)]) for i in (1, 2)], mid[3:]])
        tris = np.array([(0, 2, 1), (0, 3, 2), (1, 2, 5), (1, 5, 4), (2, 3, 6), (2, 6, 5), (4, 5, 7), (5, 6, 7)])
        piece = Piece(points, tris)
        if piece.normals[:, 1].mean() < 0:
            piece.flip()
        piece.tone = blend(linear(low), linear(high), np.array([0, 0.3, 0.55, 0.3, 0.7, 0.95, 0.7, 1.0]))
        piece.set('sway', np.array([0, 0.3, 0.3, 0.3, 0.7, 0.7, 0.7, 1.0]))
        piece.set('leaf', np.ones(8))
        out.append(piece)
    return merged(out).move(*at)


def vine(at, long, seed, tone='#3f8f62'):
    dice = np.random.default_rng(seed)
    n = 5
    s = np.linspace(0, 1, n)
    side = unit(np.array((dice.uniform(-1, 1), 0, dice.uniform(-1, 1))))
    mid = np.asarray(at) - np.array((0, 1, 0)) * (s * long)[:, None] + side * (np.sin(s * 5 + seed) * 0.18)[:, None]
    half = 0.17 * (1 - 0.6 * s) * (1 + 0.5 * (np.arange(n) % 2))
    rows = np.stack([mid - side * half[:, None], mid + side * half[:, None]], 1)
    points, tris = grid(rows)
    piece = Piece(points, tris)
    piece.tone = blend(linear('#256048'), linear('#9fdd8c'), np.repeat(s, 2))
    piece.set('sway', np.repeat(s, 2))
    piece.set('leaf', np.ones(len(points)))
    return merged([piece, piece.copy().flip()])


def basket():
    n = 10
    a = np.linspace(0, TAU, n, endpoint=False)
    prof = [(0.0, -0.5), (0.62, -0.46), (0.92, -0.05), (1.0, 0.42), (0.86, 0.46), (0.76, 0.1), (0.0, 0.04)]
    rows = np.array([np.stack([np.cos(a) * u, np.full(n, v), np.sin(a) * u], 1) for u, v in prof])
    points, tris = grid(rows, True)
    piece = Piece(points, tris)
    if piece.normals[n * 2] @ points[n * 2] < 0:
        piece.flip()
    ring = np.repeat(np.arange(len(prof)), n)
    weave = (np.tile(np.arange(n), len(prof)) + ring) % 2
    piece.tone = np.where((weave > 0)[:, None], linear('#c08a52'), linear('#e6bf84'))
    piece.tone[ring >= 5] = linear('#7fe8e0')
    out = [facets(piece, 40)]
    float_ = np.linspace(0, TAU, 13)
    dice = np.random.default_rng(8)
    for k in range(6):
        b = k * 1.05
        fish = ball((math.cos(b) * 0.42, 0.18 + 0.1 * (k % 2), math.sin(b) * 0.42), (0.26, 0.12, 0.13), 6, 4, tone='#fff3c4')
        fish.glow[:] = linear(('#5ff0e0', '#ffd56a', '#8af2b0')[k % 3]) * 1.5
        out.append(fish)
    arc = np.linspace(0, math.pi, 7)
    out.append(tube(np.stack([np.cos(arc) * 0.92, 0.42 + np.sin(arc) * 0.8, np.zeros(7)], 1), 0.06, 4, up=(0, 0, 1), tone='#8a6a4c'))
    return merged(out)
