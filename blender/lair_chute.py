import math

import numpy as np

import lair_slide as line
from lair_dock import DARK, LAIR, TURN, WOOD, flat, local
from lair_shape import facing, plate, rod, turned
from santuario_clay import Piece, blend, grid, linear, merged, unit

DEEP, CLEAR, LIGHT = linear('#1746b8'), linear('#2c86dc'), linear('#8fe4ff')
SNOW = np.array((0.86, 0.925, 1.0))
FREE = 104.0
ACROSS = 8
LEGS = [(124, 0.6), (139, 0.4), (154, 1.0), (168, 1.0), (182, 1.0), (196, 1.0), (211, 0.0)]
FLAGS = (209.0, 215.5)
SPILL = [(5.0, 24.0), (8.5, 30.5), (12.0, 35.0), (16.0, 37.0), (22.0, 37.0)]
PILLOW = (120.0, -9.0, 18.5, 9.5)


def way():
    s, flat_, y, _, ahead, bend = line.way()
    return s, flat_, y, ahead, bend


def rings(tight=0.2, near=3.3, far=7.2):
    s, *_, bend = way()
    first, last = int(line.OPEN / line.STEP), len(s) - 1
    own, used = [first], 0.0
    for i in range(first + 1, last):
        most = 3.4 if s[i] < 28 else 4.4 if s[i] > 199 else far
        used += line.STEP / np.clip(tight / max(abs(bend[i]), 1e-3), near, most)
        if used >= 1:
            own.append(i)
            used = 0.0
    if s[last] - s[own[-1]] < 1.6:
        own.pop()
    return np.array(own + [last])


def cut(own, across=ACROSS):
    s, flat_, y, ahead, bend = (one[own] for one in way())
    curl, left, right = (one[own] for one in line.section(way()[0], way()[4]))
    along = -left[:, None] + (left + right)[:, None] * np.linspace(0, 1, across)[None]
    w, h = line.arc(curl[:, None], along)
    return s, flat_, y, ahead, bend, along, w, h


def tunnel(s):
    a, b = line.TUNNEL
    return line.smooth(a - 9, a + 1, s) * (1 - line.smooth(b - 1, b + 9, s))


def surface(own, dice):
    s, flat_, y, ahead, bend, along, w, h = cut(own)
    lift = np.where(s < 9, -0.08, 0.04)
    rows = line.placed(flat_, y + lift, ahead, w, h)
    piece = facing(Piece(*grid(rows)), (0, 1, 0))
    flow = np.clip(bend * 20, -1, 1) * 4.6
    near = np.exp(-((along - flow[:, None]) / 2.3) ** 2)
    streak = dice.uniform(-0.16, 0.16, (1, along.shape[1])) + dice.uniform(-0.05, 0.05, along.shape)
    much = np.clip(near + streak, 0, 1)
    tone = blend(blend(DEEP, CLEAR, np.clip(much * 2, 0, 1)), LIGHT, np.clip(much * 2 - 1, 0, 1) ** 1.3)
    edge = np.zeros(along.shape)
    edge[:, [0, -1]] = 1
    piece.tone = blend(tone, SNOW, edge * 0.8).reshape(-1, 3)
    drift = np.zeros(along.shape)
    for col, way_ in ((1, 1), (-2, -1)):
        tongue = (dice.random(len(s)) < 0.42) * dice.uniform(0.5, 0.95, len(s))
        drift[:, col] = tongue
        drift[:, col + way_] = tongue * (dice.random(len(s)) < 0.4) * 0.62
    drift *= (1 - 0.6 * near) * line.smooth(24, 32, s)[:, None]
    piece.set('snow', np.maximum(edge * 0.7, drift).ravel())
    piece.set('lamp', ((0.10 + 0.16 * much + 0.3 * tunnel(s)[:, None]) * (1 - edge)).ravel())
    piece.set('bone', (0.3 * (1 - edge)).ravel())
    return piece


def shoulders(own, dice):
    s, flat_, y, ahead, _, _, w, h = cut(own)
    size = 0.35 + 0.65 * line.smooth(9, 20, s)
    out = []
    for side, edge in ((-1, 0), (1, -1)):
        lump = dice.uniform(0.75, 1.3, (3, len(s)))
        a = np.stack([w[:, edge] - side * 0.1, h[:, edge] - 0.03], 1)
        b = a + np.stack([side * 0.42 * lump[1], 0.42 * lump[0]], 1) * size[:, None]
        c = a + np.stack([side * 1.05 * lump[2], np.full(len(s), -0.4)], 1) * size[:, None]
        rows = np.stack([line.placed(flat_, y + 0.04, ahead, q[:, None, 0], q[:, None, 1])[:, 0] for q in (a, b, c)], 1)
        piece = facing(Piece(*grid(rows)), (0, 1, 0))
        piece.tone = np.tile(SNOW, (len(piece.points), 1))
        piece.set('snow', np.tile([0.8, 1.0, 0.72], len(s)))
        out.append((piece, c))
    return out


def belly(own, left, right):
    s, flat_, y, ahead, *_ = cut(own)
    deep = -0.95 - 1.0 * (1 - line.smooth(FREE - 3, FREE + 3, s))
    low = [np.stack([left[:, 0] * 0.42, deep], 1), np.stack([right[:, 0] * 0.42, deep], 1)]
    rows = np.stack([line.placed(flat_, y, ahead, q[:, None, 0], q[:, None, 1])[:, 0] for q in (left, *low, right)], 1)
    piece = facing(Piece(*grid(rows)), (0, -1, 0))
    piece.tone = np.tile(np.array([CLEAR, DEEP, DEEP, CLEAR]) * 0.8, (len(s), 1))
    piece.set('lamp', np.tile([0.1, 0.3, 0.3, 0.1], len(s)))
    piece.set('bone', np.full(len(piece.points), 0.55))
    return piece


def brink(own):
    s, flat_, y, ahead, _, _, w, h = cut(own[-1:])
    top = line.placed(flat_, y + 0.04, ahead, w, h)[0]
    low = line.placed(flat_ - ahead * 0.5, y, ahead, w, np.minimum(h - 0.5, -0.5) * np.array([0.5, 1.5, 1.1, 1.9, 1.3, 1.8, 1.2, 0.5]))[0]
    piece = facing(Piece(*grid(np.stack([top, low]))), (ahead[0, 0], 0, ahead[0, 1]))
    piece.tone = np.vstack([np.tile(LIGHT, (ACROSS, 1)), np.tile(CLEAR, (ACROSS, 1))])
    piece.set('lamp', np.full(len(piece.points), 0.3))
    piece.set('bone', np.full(len(piece.points), 0.7))
    return piece


def spot(at, w, h):
    s, flat_, y, ahead, _ = way()
    k = min(len(s) - 1, int(round(at / line.STEP)))
    return line.placed(flat_[k:k + 1], y[k:k + 1], ahead[k:k + 1], np.array([[w]]), np.array([[h]]))[0, 0]


def legs(relief):
    out = []
    bend = way()[4]
    dice = np.random.default_rng(5)
    for at, lean in LEGS:
        side = np.sign(bend[int(at / line.STEP)]) * lean
        top = spot(at, side, -0.7)
        foot = np.array((top[0] + dice.uniform(-0.6, 0.6), relief(top[None])[0] - 1.2, top[2] + dice.uniform(-0.6, 0.6)))
        share = np.array([0, 0.1, 0.3, 0.72, 1.0])
        wide = np.array([2.7, 1.45, 0.78, 0.92, 2.3]) * dice.uniform(0.92, 1.08, 5)
        path = top + (foot - top) * share[:, None]
        path[2:4, [0, 2]] += dice.uniform(-0.25, 0.25, (2, 2))
        a = np.arange(6) * math.tau / 6 + dice.uniform(0, 1)
        ring = np.stack([np.cos(a), np.zeros(6), np.sin(a)], 1)
        rows = path[:, None] + ring[None] * (wide[:, None] * (1 + 0.16 * np.cos(a * 3 + at) + dice.uniform(-0.08, 0.08, (5, 6))))[..., None]
        points, tris = grid(rows, True)
        piece = Piece(points, tris)
        if piece.normals[14] @ (points[14] - path[2]) < 0:
            piece.flip()
        tones = np.array([CLEAR * 0.8, CLEAR, LIGHT * 0.85, CLEAR, SNOW])
        piece.tone = np.repeat(tones, 6, 0)
        piece.set('lamp', np.repeat([0.26, 0.22, 0.2, 0.14, 0.0], 6))
        piece.set('snow', np.repeat([0.0, 0.0, 0.0, 0.0, 1.0], 6))
        piece.set('bone', np.full(len(points), 0.6))
        out.append(piece)
    return out


def hanging(own, left, right, dice, many=34):
    s, *_ = cut(own)
    out = []
    for at in np.linspace(FREE + 4, s[-1] - 1, many // 2):
        for edge in (left, right):
            q = [np.interp(at + dice.uniform(-1.2, 1.2), s, edge[:, k]) for k in range(2)]
            out.append(icicle(spot(at, q[0] * 0.97, q[1] + 0.12), 0.7 + 2.2 * dice.random() ** 2, dice))
    lip = np.linspace(-0.86, 0.86, 7) * abs(right[-1, 0])
    out += [icicle(spot(s[-1], w, -0.35) + dice.uniform(-0.2, 0.2, 3), 1.2 + 1.8 * dice.random(), dice) for w in lip]
    return out


def ceiling(rock, at, w):
    tall = np.arange(4.0, 13.0, 0.12)
    column = np.array([spot(at, w, 0.0)]) + np.stack([np.zeros(len(tall)), tall, np.zeros(len(tall))], 1)
    full = np.flatnonzero(rock(*column.astype('f4').T) < 0)
    return tall[full[0]] if len(full) and full[0] > 8 else None


def brow(rock, dice):
    a, _ = line.TUNNEL
    rows, roots = [], []
    for w in np.linspace(-5.6, 5.6, 11):
        for at in np.arange(a - 7, a + 7, 0.25):
            h = ceiling(rock, at, w)
            if h is not None:
                break
        else:
            continue
        thick = (0.95 + dice.uniform(-0.12, 0.2)) * math.sqrt(1 - (w / 6.1) ** 2)
        rows.append([spot(at + 0.5, w, h + 0.4 + 1.2 * thick), spot(at - thick, w, h + 0.3 + 0.5 * thick), spot(at - thick * 0.7, w, h + 0.1 - 0.5 * thick), spot(at + 1.7, w, h + 0.3)])
        roots.append((at - 0.1, w, h))
    piece = facing(Piece(*grid(np.array(rows))), -spot(a + 4, 0, 5) + spot(a - 4, 0, 5))
    piece.tone = np.tile(np.array([SNOW, linear('#e6f5ff'), linear('#9fd0ff'), linear('#5a9be6')]), (len(rows), 1))
    piece.set('bone', np.full(len(piece.points), 0.7))
    piece.set('lamp', np.tile([0.06, 0.12, 0.2, 0.16], len(rows)))
    teeth = [icicle(spot(at, w, h), 1.0 + 1.5 * dice.random() * (1 - abs(w) / 8), dice) for at, w, h in roots[1:-1]]
    return [piece, *teeth]


def fringe(rock, dice):
    out = brow(rock, dice)
    at = line.TUNNEL[1] - 2.4
    for w in np.linspace(-4.6, 4.6, 8) + dice.uniform(-0.35, 0.35, 8):
        h = ceiling(rock, at, w)
        if h is not None:
            out.append(icicle(spot(at, w, h + 0.6), 1.2 + 1.9 * dice.random() * (1 - abs(w) / 9), dice))
    return out


def icicle(root, long, dice):
    r = 0.2 + 0.09 * long
    a = np.arange(4) * math.tau / 4 + dice.uniform(0, 1)
    ring = root + np.stack([np.cos(a) * r, np.full(4, 0.3), np.sin(a) * r], 1)
    piece = Piece(np.vstack([ring, root + (0, -long, 0)]), [(k, (k + 1) % 4, 4) for k in range(4)])
    if piece.normals[0] @ (ring[0] - root) < 0:
        piece.flip()
    piece.tone = np.vstack([np.tile(linear('#9fd0ff'), (4, 1)), linear('#f2fbff')[None]])
    piece.set('bone', np.full(5, 0.7))
    piece.set('lamp', np.full(5, 0.16))
    return piece


def flags(own):
    s, *_, w, h = cut(own)
    out = []
    ahead = way()[3][-1]
    back = np.array((-ahead[0], 0, -ahead[1]))
    for at in FLAGS:
        for side, edge in ((-1, 0), (1, -1)):
            base = spot(at, np.interp(at, s, w[:, edge]) + side * 0.35, np.interp(at, s, h[:, edge]))
            tip = base + (0, 3.3, 0) + np.array((-ahead[1], 0, ahead[0])) * side * 0.35
            out.append(rod([base - (0, 0.5, 0), tip], [0.11, 0.07], 3, WOOD[2], WOOD[2], caps=(False, False)))
            cloth = np.array([tip, tip - (0, 0.95, 0), tip + back * 1.75 - (0, 0.62 + 0.1 * side, 0)])
            for tris in ([(0, 1, 2)], [(0, 2, 1)]):
                piece = Piece(cloth, tris, None, linear('#ff8f2e'))
                piece.set('lamp', np.full(3, 0.42))
                out.append(piece)
    return out


BOARD = [(2.05, -0.66), (2.0, 0.68), (-1.86, 0.72), (-2.75, 0.02), (-1.9, -0.68)]
CAR = [(-0.62, -0.14), (-0.62, 0.05), (-0.34, 0.10), (-0.18, 0.33), (0.22, 0.33), (0.36, 0.10), (0.60, 0.06), (0.62, -0.14)]


def wheel(x, y, r):
    a = np.arange(6) * math.tau / 6
    return [(x + math.cos(k) * r, y + math.sin(k) * r) for k in a]


def turned_out(points, tilt, at):
    c, w = math.cos(tilt), math.sin(tilt)
    return [(at[0] + x * c - y * w, at[1] + x * w + y * c) for x, y in points]


def exit_():
    out = [rod([(x, -0.6, 0.1), (x + lean, 2.5, 0.12)], [0.15, 0.12], 5, WOOD[1], DARK, seed=i) for i, (x, lean) in enumerate(((1.35, 0.03), (-1.25, -0.05)))]
    board = plate(BOARD, 0.14, turned(0, 0, 0.035), (0, 2.12, -0.04), WOOD[1], '#12a463', '#e9fff2')
    board.set('lamp', np.full(len(board.points), 0.7))
    out.append(board)
    ink = '#f2fff8'
    down = 0.36
    icon = [flat(turned_out(CAR, down, (-1.5, 2.2)), -0.13, ink)]
    icon += [flat(turned_out(wheel(x, -0.17, 0.15), down, (-1.5, 2.2)), -0.135, ink) for x in (-0.34, 0.36)]
    icon.append(flat(turned_out([(-0.78, -0.42), (0.86, -0.42), (0.86, -0.33), (-0.78, -0.33)], down, (-1.5, 2.2)), -0.13, ink))
    for piece in icon:
        piece.set('lamp', np.full(len(piece.points), 0.8))
    return merged(out + icon)


def planted():
    spec = LAIR['exit']
    x, y, z = spec['at']
    u, v = local(x, z)
    return exit_().turn(turned(spec['yaw'] - TURN, 0, spec['roll'])).move(u, y, v)


def posts():
    spec = LAIR['exit']
    x, y, z = spec['at']
    u, v = local(x, z)
    spun = turned(spec['yaw'] - TURN, 0, spec['roll'])
    beam = lambda cx, cy, half: np.array([(cx + a * half[0], cy + b * half[1], 0.06 + c * half[2]) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]) @ spun.T + (u, y, v)
    return [beam(1.35, 1.2, (0.15, 1.6, 0.15)), beam(-1.25, 1.2, (0.15, 1.6, 0.15)), beam(-0.2, 2.12, (2.1, 0.66, 0.1))]


def pillow(relief, dice):
    u, v, long, wide = PILLOW
    ahead = way()[3][-1]
    side = np.array((-ahead[1], ahead[0]))
    a = np.arange(12) * math.tau / 12
    rows, high = [], [0.52, 0.42, 0.24, -0.5]
    for share, up in zip((0.0, 0.42, 0.76, 1.06), high):
        rim = share * (1 + 0.14 * np.cos(a * 3 + 1.0) * share + dice.uniform(-0.06, 0.06, 12) * share)
        at = np.array((u, v)) + ahead * (np.cos(a) * rim * long)[:, None] + side * (np.sin(a) * rim * wide)[:, None]
        points = np.stack([at[:, 0], np.zeros(12), at[:, 1]], 1)
        points[:, 1] = relief(points) + up + dice.uniform(-0.07, 0.07, 12) * (share > 0)
        rows.append(points)
    rows = np.array(rows)
    points = np.vstack([rows[0].mean(0), rows[1:].reshape(-1, 3)])
    tris = [(0, 1 + k, 1 + (k + 1) % 12) for k in range(12)]
    for ring in (0, 1):
        for k in range(12):
            a0, b0 = 1 + ring * 12 + k, 1 + ring * 12 + (k + 1) % 12
            tris += [(a0, a0 + 12, b0 + 12), (a0, b0 + 12, b0)]
    piece = facing(Piece(points, tris), (0, 1, 0))
    piece.tone = np.tile(SNOW, (len(points), 1))
    piece.set('snow', np.ones(len(points)))
    return piece


def chute(relief, rock):
    dice = np.random.default_rng(71)
    own = rings()
    ice = surface(own, dice)
    (left, a), (right, b) = shoulders(own, dice)
    under = belly(own, a, b)
    return merged([ice, left, right, under, brink(own)]), merged([*legs(relief), *hanging(own, a, b, dice), *fringe(rock, dice), *flags(own), planted()]), pillow(relief, dice)


def ribbon(relief, step=11.0):
    s, flat_, y, ahead, _ = way()
    own = np.unique(np.append(np.arange(int(12 / line.STEP), len(s) - 6, round(step / line.STEP)), len(s) - 1))
    at, *_, w, h = cut(own, 3)
    q = np.stack([np.stack([w[:, k], h[:, k] + 0.3], 1) for k in (0, 1, 2)] + [np.stack([w[:, 1], np.full(len(own), -1.6)], 1)], 1)
    rows = np.stack([line.placed(flat_[own], y[own], ahead[own], q[:, k:k + 1, 0], q[:, k:k + 1, 1])[:, 0] for k in range(4)], 1)
    points, tris = grid(rows, True)
    piece = Piece(points, tris)
    if piece.normals[1::4, 1].mean() < 0:
        piece.flip()
    piece.tone = np.tile(np.array([SNOW, CLEAR, SNOW, DEEP]), (len(own), 1))
    piece.set('snow', np.tile([0.9, 0.0, 0.9, 0.0], len(own)))
    piece.set('lamp', np.tile([0.0, 0.45, 0.0, 0.3], len(own)))
    piece.set('bone', np.tile([0.0, 0.6, 0.0, 0.6], len(own)))
    out = [piece]
    for mark, _ in LEGS:
        top_ = spot(mark, 0, -1.2)
        foot = np.array((top_[0], relief(top_[None])[0] - 1, top_[2]))
        leg = rod([top_, foot], [1.5, 1.3], 3, CLEAR * 0.8, CLEAR, caps=(False, False))
        leg.set('lamp', np.full(len(leg.points), 0.2))
        leg.set('bone', np.full(len(leg.points), 0.6))
        out.append(leg)
    return merged(out)


def seat(points):
    s, w, high = line.lane(points[:, 0], points[:, 2])
    return s, w, points[:, 1] - high


def spilled(points):
    path = np.array(SPILL)
    best = np.full(len(points), 1e9)
    for a, b in zip(path[:-1], path[1:]):
        d = b - a
        t = np.clip(((points[:, [0, 2]] - a) @ d) / (d @ d), 0, 1)
        best = np.minimum(best, np.linalg.norm(points[:, [0, 2]] - a - t[:, None] * d, axis=1))
    return best


def glowing(piece):
    s, w, h = seat(piece.points)
    side = np.maximum(np.abs(w) - 4.4, 0)
    far = np.hypot(side, np.where(h > 1.5, h - 1.5, np.minimum(h + 0.5, 0)))
    deep = tunnel(s)
    much = np.exp(-(far / (3.4 + 3.2 * deep)) ** 2) * line.smooth(15, 24, s) * (1 - line.smooth(118, 140, s)) * (0.3 + 0.7 * deep)
    much = much * np.where(piece.normals[:, 1] > 0.75, 0.3, 1)
    piece.tone = blend(piece.tone, linear('#4d86ea'), np.clip(much * 0.85, 0, 1))
    piece.set('lamp', np.maximum(piece.get('lamp'), 0.75 * much))
    return piece


def hidden(piece, deep=4.5):
    s, w, h = seat(piece.points[piece.tris].mean(1))
    up = piece.normals[piece.tris].mean(1)[:, 1]
    base = line.bed(s, w)
    return (np.abs(w) < 4.7) & (h < base - 0.1) & (h > base - deep) & (up > 0.15) & (s > 14) & (s < FREE + 1)


def parted(piece, room=6.25):
    s, w, h = seat(piece.points)
    base = line.bed(s, w)
    inside = (s > 13.5) & (s < line.BESIDE) & (np.abs(w) < room) & (h > base - 0.7) & (h < 5.6)
    steep = inside & (np.abs(w) > 4.2)
    _, flat_, _, ahead, _ = way()
    mark = np.clip(np.round(s / line.STEP).astype(int), 0, len(ahead) - 1)
    side = np.stack([-ahead[mark, 1], ahead[mark, 0]], 1)
    push = (np.sign(w) * room - w)[:, None] * side
    piece.points[steep, 0] += push[steep, 0]
    piece.points[steep, 2] += push[steep, 1]
    low = inside & ~steep
    piece.points[low, 1] -= (h - base + 0.9)[low]
    return int(inside.sum())


def poking(piece, step=0.6):
    corners = piece.points[piece.tris]
    s, _, h = seat(corners.mean(1))
    near = np.flatnonzero((s > 12) & (s < line.BESIDE + 2) & (h > -14) & (h < 16))
    corners = corners[near]
    count = np.ceil(np.linalg.norm(np.roll(corners, 1, 1) - corners, axis=2).max(1) / step).clip(1, 39)
    found = []
    for n in range(1, 40):
        own = np.flatnonzero(count == n)
        if not len(own):
            continue
        a, b = np.meshgrid(np.arange(n + 1), np.arange(n + 1), indexing='ij')
        keep = a + b <= n
        a, b = a[keep] / n, b[keep] / n
        p = corners[own]
        spots = (p[:, None, 0] + (p[:, 1] - p[:, 0])[:, None] * a[None, :, None] + (p[:, 2] - p[:, 0])[:, None] * b[None, :, None]).reshape(-1, 3)
        s, w, h = seat(spots)
        base = line.bed(s, w)
        bad = (s > 14) & (s < line.BESIDE) & (np.abs(w) < 5.5) & (h > base - 0.05) & (h < 5.2)
        found.append(np.stack([np.repeat(near[own], len(a))[bad], s[bad], w[bad], (h - base)[bad]], 1))
    return np.concatenate(found) if found else np.zeros((0, 4))


def freed(piece, rounds=8):
    parted(piece)
    _, _, _, ahead, _ = way()
    for _ in range(rounds):
        bad = poking(piece)
        if not len(bad):
            break
        for one in np.unique(bad[:, 0]).astype(int):
            _, s, w, high = bad[bad[:, 0] == one].T
            deep = np.argmax(np.minimum(high, 5.6 - np.abs(w)))
            along = ahead[int(np.clip(round(s[deep] / line.STEP), 0, len(ahead) - 1))]
            much = np.clip(5.9 - np.abs(w[deep]), 0.1, 1.2)
            if abs(w[deep]) > 3.2 and high[deep] > much * 0.6:
                piece.points[piece.tris[one]] += np.array((-along[1], 0, along[0])) * np.sign(w[deep]) * much
            else:
                piece.points[piece.tris[one], 1] -= high[deep] + 0.25
    bad = poking(piece)
    return len(bad), round(float(bad[:, 3].max()), 2) if len(bad) else 0


def solids(relief):
    at, rows, guard = line.trough()
    ice, rails = [], []
    for k in range(0, len(at) - 1, 13):
        part = rows[k:k + 14]
        piece = facing(Piece(*grid(part)), (0, 1, 0))
        ice.append((piece.points, piece.tris))
        if at[min(k + 13, len(at) - 1)] < 20:
            continue
        for edge in guard:
            own = edge[k:k + 14]
            own = own[at[k:k + 14] > 18]
            if len(own) > 1:
                rails.append(grid(own))
    return ice, rails, [leg.points for leg in legs(relief)]
