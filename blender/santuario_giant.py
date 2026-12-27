import math

import numpy as np

import santuario_crown as crown
from santuario_clay import Piece, ball, blend, box, cut, egg, facets, frames, grid, join, ladder, limb, linear, meet, merged, outward, shell, simplify, tube, unit
from santuario_hall import pebble
from santuario_plan import BLADES, DEG, SKULL, TAU, coil, polar, smooth, spline, tail

STONE = [linear(c) for c in ('#2b2a5e', '#343573', '#27325f', '#3b3f7c')]
MOSS = [linear(c) for c in ('#2f6a52', '#4c8a4f', '#7fae58')]
WEED = linear('#3a4a2c')
SHELL = linear('#c9d2c4')
ROOT = np.array((33.0, 5.4, -46.5))
FROM = ROOT + 14 * np.array((0.94, 0.1, 0.33))
INTO = SKULL + 14 * np.array((0.0, -0.05, -1.0))
EYE = np.array((6.15, 3.7, -11.6))
GAZE = unit(np.array((1.0, 0.0, -0.42)))
BALL = 1.95
HINGE = np.array((0.0, 0.9, -3.5))
BONES = {'neck': 1, 'skull': 8, 'jaw': 9, 'eyeL': 10, 'eyeR': 14, 'blade': 64}
TURN = np.diag((-1.0, 1.0, -1.0))


def bezier(t):
    t = np.asarray(t, float)[..., None]
    return (1 - t) ** 3 * ROOT + 3 * (1 - t) ** 2 * t * FROM + 3 * (1 - t) * t * t * INTO + t ** 3 * SKULL


def skin(piece, seed=0, moss=0.0, wet=True, base=0.0):
    p, n = piece.points, piece.normals
    dice = np.random.default_rng(seed)
    f = dice.uniform(0.2, 0.6, (4, 3))
    noise = sum(np.sin(p @ f[k] * (1 + k * 0.7) + k * 2.1) for k in range(4)) / 4
    tone = blend(STONE[0], STONE[3], np.clip(0.5 + 0.6 * noise, 0, 1))
    tone = blend(tone, linear('#3f6a86'), 0.35 * smooth(6, 16, p[:, 1]))
    if moss:
        amount = smooth(0.35, 0.85, n[:, 1] + 0.35 * noise) * moss
        tone = blend(tone, blend(MOSS[0], MOSS[2], np.clip(0.5 + 0.7 * noise, 0, 1)), amount)
    if wet:
        tone = blend(tone, WEED, smooth(2.0, 0.9, p[:, 1] + 0.5 * noise) * 0.9)
        tone = blend(tone, SHELL, 0.55 * np.exp(-((p[:, 1] - 2.3 - 0.4 * noise) / 0.42) ** 2) * (noise > -0.1))
    piece.tone = tone
    return piece


def cranium(x, y, z):
    ax = np.abs(x)
    d = box(x, y - 3.6, z + 6.5, (7.0, 4.6, 7.4), 2.4)
    d = join(d, egg(ax - 5.4, y - 1.8, z + 6.5, (3.0, 3.4, 5.6)), 1.6)
    d = join(d, limb(ax, y, z, (1.0, 6.5, -13.1), (7.5, 6.5, -11.0), 1.75, 1.9), 1.0)
    d = join(d, limb(ax, y, z, (7.3, 6.2, -10.6), (6.6, 5.4, -3.0), 1.7, 1.2), 1.0)
    wide = 5.0 + 1.25 * smooth(17, 23, -z)
    snout = box(x * 5.0 / wide, y - 3.7 + 0.04 * (-z - 12), z + 17.6, (5.0, 2.5, 6.6), 1.7)
    d = join(d, snout, 1.6)
    d = join(d, limb(ax, y, z, (0, 3.4, -22.6), (5.3, 3.2, -21.8), 2.3, 2.1), 1.2)
    d = join(d, limb(x, y, z, (0, 6.5, -13.0), (0, 5.7, -20.8), 1.0, 0.8), 1.2)
    d = join(d, egg(ax - 2.7, y - 5.3, z + 22.3, (1.9, 1.3, 2.0)), 0.8)
    d = join(d, limb(x, y, z, (0, 2.2, 1.6), (0, 2.4, -3.0), 5.5, 5.8), 2.0)
    crack = 0.16 * np.maximum(np.sin(z * 1.5 + np.sin(x * 0.8) * 1.2 + y * 0.5), 0.0) ** 3 + 0.12 * np.sin(x * 1.7 + y * 1.1) * np.sin(z * 0.9 + 1)
    d = d + crack
    d = cut(d, egg(ax - 7.75, y - 3.7, z + 11.9, (2.9, 2.35, 2.9)), 0.5)
    d = cut(d, egg(ax - 2.7, y - 5.9, z + 23.5, (0.95, 0.75, 1.5)), 0.4)
    d = cut(d, box(x * 5.0 / wide, y - 0.2 + 0.05 * x * x - 0.17 * np.sin(z * 2.3), z + 13.2, (4.5, 2.5, 9.4), 0.7), 0.4)
    d = meet(d, np.maximum(y - 8.2, 0.9 - y), 0.5)
    for a, b, r0, r1 in (((6.3, 7.6, -10.6), (7.7, 11.3, -9.6), 1.45, 0.55),):
        horn = limb(ax, y, z, a, b, r0, r1) + 0.16 * np.sin(y * 4.2)
        d = join(d, horn, 0.6)
    d = join(d, limb(x, y, z, (0, 7.4, 1.6), (0, 11.4, 3.2), 1.8, 0.65) + 0.16 * np.sin(y * 4.2), 0.6)
    return d


def mandible(x, y, z):
    ax = np.abs(x)
    wide = 5.3 + 0.95 * smooth(16, 22, -z)
    k = 5.3 / wide
    d = box(x * k, y + 0.45, z + 13.6, (5.5, 1.6, 9.7), 1.5)
    d = join(d, limb(ax, y, z, (0, -0.7, -22.2), (4.9, -0.4, -21.0), 2.0, 1.8), 1.2)
    d = join(d, limb(ax, y, z, (5.0, 0.6, -3.2), (5.1, -0.3, -9.0), 1.9, 1.9), 1.2)
    d = d + 0.14 * np.sin(z * 1.3 + ax) * np.sin(x * 1.1)
    d = cut(d, box(x * k, y - 1.0, z + 13.4, (4.15, 1.7, 8.7), 0.8), 0.5)
    return meet(d, y - 1.05, 0.4)


def bone(piece, index):
    return piece.set('bone', np.full(len(piece.points), float(index)))


def place(piece):
    piece.turn(TURN, SKULL)
    return piece


def head():
    skull = simplify(shell(cranium, (-11, -1, -27.5), (11, 13.5, 8.5), 0.42, 2), 5200, 0.12)
    p, n = skull.points, skull.normals
    skin(skull, 5, 0.9, False)
    crownpad = smooth(7.6, 8.05, p[:, 1]) * smooth(0.8, 0.95, n[:, 1])
    noise = np.sin(p[:, 0] * 1.3 + 1) * np.sin(p[:, 2] * 1.1)
    skull.tone = blend(skull.tone, blend(MOSS[1], MOSS[2], np.clip(0.5 + 0.5 * noise, 0, 1)), crownpad)
    horn = smooth(8.4, 9.2, p[:, 1])
    skull.tone = blend(skull.tone, blend(linear('#8f8a7a'), linear('#e4dcc0'), smooth(9, 11.4, p[:, 1])), horn)
    skull.tone = blend(skull.tone, blend(MOSS[0], MOSS[2], np.clip(0.5 + 0.6 * noise, 0, 1)), horn * (noise > 0.15) * 0.9)
    ax = np.abs(p[:, 0])
    socket = np.linalg.norm((p * (0, 1, 1) + np.stack([ax, 0 * ax, 0 * ax], 1) - (7.75, 3.7, -11.9)) / (2.9, 2.35, 2.9), axis=1)
    skull.tone = blend(skull.tone, linear('#17163a'), smooth(1.25, 0.95, socket) * 0.85)
    roof = (p[:, 1] < 3.0) & (ax < 4.8) & (p[:, 2] < -3.4) & (p[:, 2] > -22.7) & (n[:, 1] < 0.3) & ((p[:, 1] > 1.0) | (p[:, 2] > -5.5))
    deep = smooth(-17.5, -4.2, p[:, 2])
    skull.tone = np.where(roof[:, None], blend(linear('#2b1748'), linear('#7a3a96'), deep), skull.tone)
    skull.set('voice', roof * (0.03 + 0.97 * deep ** 3))
    nose = np.linalg.norm((p * (0, 1, 1) + np.stack([ax, 0 * ax, 0 * ax], 1) - (2.7, 5.9, -23.5)) / (0.95, 0.75, 1.5), axis=1)
    skull.tone = blend(skull.tone, linear('#17163a'), smooth(1.2, 0.9, nose))
    skull.set('vein', 0.42 * np.where(roof, 0, np.maximum(smooth(1.3, 1.0, nose), (1 - crownpad) * smooth(8.6, 7.6, p[:, 1]))))
    bone(facets_(skull), BONES['skull'])

    jaw = simplify(shell(mandible, (-9, -4, -26), (9, 3.5, 0.5), 0.42, 2), 1900, 0.12)
    skin(jaw, 9, 0.0, False)
    p, n = jaw.points, jaw.normals
    inside = (np.abs(p[:, 0]) < 4.6) & (p[:, 2] > -22.4) & (p[:, 2] < -4.4) & (p[:, 1] > -1.4) & (n[:, 1] > -0.2)
    deep = smooth(-17.5, -4.6, p[:, 2])
    jaw.tone = np.where(inside[:, None], blend(linear('#2b1748'), linear('#7a3a96'), deep), jaw.tone)
    jaw.set('voice', inside * (0.03 + 0.75 * deep ** 3 * smooth(0.1, 0.7, n[:, 1])))
    jaw.set('vein', np.where(inside, 0.0, 0.42))
    rim = smooth(0.5, 1.0, p[:, 1])
    jaw.tone = blend(jaw.tone, linear('#7f8fae'), rim * 0.4)
    jaw = bone(facets_(jaw), BONES['jaw'])
    parts = [facets_(skull), jaw, comb(), throat(), tongue(), pads(), beard(), limpets()]
    for side, base in ((-1, 'eyeL'), (1, 'eyeR')):
        parts += eye(side, BONES[base])
    return place(merged(parts))


def facets_(piece):
    return piece


def comb():
    out = []
    spots = []
    for side in (-1, 1):
        for z in np.arange(-5.2, -20.8, -0.74):
            wide = 4.35 * (5.0 + 1.25 * smooth(17, 23, -z)) / 5.0
            spots.append((side * wide, z, side, 0.0, 2.7 - 0.9 * float(smooth(-12, -5, z))))
    for x in np.linspace(-4.7, 4.7, 13):
        spots.append((x, -22.0, 0.0, -1.0, 0.5 + 2.1 * abs(x / 4.7) ** 2.2))
    for x, z, nx, nz, long in spots:
        long *= 1 + 0.09 * math.sin(x * 3 + z * 5)
        t = np.array((-nz, 0, nx)) * 0.3
        at = np.array((x, 1.9, z))
        rows, cast, tones = [], [], []
        for s, half, push, tone in ((0.0, 1.0, 0.0, '#2a1c4e'), (0.4, 0.92, 0.2, '#4d3a7c'), (0.78, 0.6, 0.12, '#a795c6'), (1.0, 0.12, -0.1, '#f1e8d8')):
            mid = at + np.array((nx, 0, nz)) * (push - 0.35 * s * s) - np.array((0, long * s, 0))
            rows.append([mid - t * half, mid + t * half])
            tones += [linear(tone)] * 2
            cast += [s, s]
        points, tris = grid(np.array(rows))
        piece = Piece(points, tris)
        piece.tone = np.array(tones)
        piece.set('voice', 0.16 * (1 - np.array(cast)))
        reach = (0.6 if nz else 0.66 - 0.32 * smooth(-16, -6, z)) * min(1, long / 2.7) ** 1.3
        piece.set('bone', BONES['skull'] + reach * np.array(cast) ** 1.2)
        out += [piece, piece.copy().flip()]
    return merged(out)


def throat():
    drop = ball((0, 0.55, -6.6), (0.62, 1.0, 0.62), 8, 6, tone='#3a1c58')
    stalk = tube(np.array([(0, 2.7, -6.4), (0, 1.9, -6.5), (0, 1.0, -6.6)]), np.array([0.62, 0.34, 0.4]), 7, caps=(False, False), tone='#3a1c58')
    both = merged([drop, stalk])
    return bone(both.set('voice', np.full(len(both.points), 0.06)), BONES['skull'] + 0.12)


def tongue():
    path = spline([(0, -0.9, -4.4), (0, 0.25, -8.0), (0, 0.35, -12.0), (0, -0.15, -15.6), (0, -0.55, -18.6)], 12)
    size = np.stack([np.interp(np.linspace(0, 1, 12), [0, 0.25, 0.7, 0.92, 1], [2.3, 2.75, 2.7, 1.9, 0.6]), np.interp(np.linspace(0, 1, 12), [0, 0.3, 0.8, 1], [0.8, 0.95, 0.7, 0.25])], 1)
    piece = tube(path, size, 12)
    p = piece.points
    groove = np.exp(-(p[:, 0] / 0.45) ** 2) * (piece.normals[:, 1] > 0.3)
    piece.points = p - np.array((0, 0.32, 0)) * groove[:, None]
    deep = smooth(-17.5, -4.6, p[:, 2])
    piece.tone = blend(blend(linear('#5a2470'), linear('#b0509c'), 0.35 + 0.65 * deep), linear('#3c1754'), groove * 0.8)
    piece.set('voice', 0.02 + 0.5 * deep ** 3)
    return bone(piece, BONES['jaw'])


def pads():
    n = 40
    a = np.linspace(0, TAU, n, endpoint=False)
    out = []
    for r0, r1, lift, tone in ((2.9, 3.45, 0.13, '#f4efd8'), (0.55, 0.95, 0.13, '#f4efd8')):
        rows = np.array([np.stack([np.cos(a) * r * (1 + 0.02 * np.sin(a * 7)), np.full(n, 8.2 + lift), np.sin(a) * r * (1 + 0.02 * np.sin(a * 7)) - 5.5], 1) for r in (r0, r1)])
        points, tris = grid(rows, True)
        ring = Piece(points, tris, None, tone)
        if ring.normals[0, 1] < 0:
            ring.flip()
        ring.set('call', np.ones(len(points)))
        out.append(ring)
    dice = np.random.default_rng(12)
    for k in range(4):
        b = TAU * k / 4 + TAU / 8
        c, s = math.cos(b), math.sin(b)
        half = 0.28
        rows = np.array([[(c * r - s * w, 8.33, s * r + c * w - 5.5) for w in (-half * f, half * f)] for r, f in ((1.35, 0.4), (2.0, 1.0), (2.55, 0.4))])
        points, tris = grid(rows)
        piece = Piece(points, tris, None, '#f4efd8')
        if piece.normals[0, 1] < 0:
            piece.flip()
        piece.set('call', np.ones(len(points)))
        out.append(piece)
    for k in range(26):
        x, z = dice.uniform(-6.4, 6.4), dice.uniform(-12.5, 0.4)
        if abs(x) < 4.4 and -10.4 < z < -1.0:
            continue
        if x > 3.6 and -11.6 < z < -1.6:
            continue
        v, t = pebble(int(dice.integers(99)), 0)
        piece = Piece(v * (dice.uniform(0.5, 1.1), dice.uniform(0.25, 0.5), dice.uniform(0.5, 1.1)) + (x, 8.15, z), t)
        piece.tone = blend(MOSS[1], linear('#b5d06a'), smooth(-0.2, 0.9, v[:, 1]))
        out.append(piece)
    return bone(merged(out), BONES['skull'])


def beard():
    dice = np.random.default_rng(33)
    out = []
    for k in range(34):
        side = -1 if k % 2 else 1
        z = dice.uniform(-23.4, -6.0)
        x = side * dice.uniform(4.2, 5.4) if k < 24 else dice.uniform(-4.4, 4.4)
        if k >= 24:
            z = -23.0 + dice.uniform(-0.3, 0.5)
        long = dice.uniform(1.6, 3.6)
        n = 4
        s = np.linspace(0, 1, n)
        t = unit(np.array((dice.uniform(-0.3, 0.3), 0, 1.0)) if k < 24 else np.array((1.0, 0, dice.uniform(-0.3, 0.3))))
        mid = np.array((x, -0.9, z)) + np.array((side * 0.25, 0, 0)) * (np.sin(s * 3) if k < 24 else 0 * s)[:, None] - np.array((0, 1, 0)) * (s * long)[:, None]
        half = dice.uniform(0.22, 0.42) * (1 - 0.75 * s)
        points, tris = grid(np.stack([mid - t * half[:, None], mid + t * half[:, None]], 1))
        piece = Piece(points, tris)
        piece.tone = blend(linear('#2c3a26'), linear('#7a9a4a'), np.repeat(s, 2) * dice.uniform(0.5, 1))
        piece.set('hang', np.repeat(s, 2))
        out += [piece, piece.copy().flip()]
    return bone(merged(out), BONES['jaw'])


def cone(at, way, r, h, tone):
    way = unit(np.asarray(way, float))
    side = unit(np.cross(way, (0.31, 0.9, 0.2)))
    up = np.cross(way, side)
    a = np.linspace(0, TAU, 6, endpoint=False)
    ring = np.cos(a)[:, None] * side + np.sin(a)[:, None] * up
    at = np.asarray(at, float)
    rows = np.array([at + ring * r - way * 0.1, at + ring * r * 0.5 + way * h, at + ring * r * 0.26 + way * h * 0.62])
    points, tris = grid(rows, True)
    tris = outward(points[:12], tris[tris.max(1) < 12], at) if False else tris
    piece = Piece(points, tris)
    if (piece.normals[:6] * ring).sum() < 0:
        piece.flip()
    piece.tone = np.repeat(np.array([linear('#8f9a94'), linear('#e6e3cf'), linear('#3b3550')]), 6, 0) * tone
    return piece


def limpets():
    dice = np.random.default_rng(21)
    out = []
    for k in range(40):
        side = -1 if k % 2 else 1
        z = -4.5 - 18 * dice.random() ** 0.8
        y = dice.uniform(-1.5, 0.2)
        wide = 5.45 * (5.3 + 0.95 * float(smooth(16, 22, -z))) / 5.3
        x = side * (wide - 0.35 * max(0, -y - 0.6))
        r = dice.uniform(0.22, 0.55)
        out.append(cone((x, y, z), (side, -0.25, 0), r, r * 1.2, dice.uniform(0.85, 1.05)))
    return bone(merged(out), BONES['jaw'])


def eye(side, base):
    centre = EYE * (side, 1, 1)
    gaze = GAZE * (side, 1, 1)
    right = unit(np.cross(gaze, (0, 1, 0)))
    up = np.cross(right, gaze)
    basis = np.stack([right, up, -gaze], 1)
    lat = np.linspace(0, math.pi, 9)
    lon = np.linspace(0, TAU, 16, endpoint=False)
    rows = np.stack([np.sin(lat)[:, None] * np.cos(lon), np.sin(lat)[:, None] * np.sin(lon), np.broadcast_to(-np.cos(lat)[:, None], (9, 16))], -1) * BALL
    points, tris = grid(rows, True)
    tris = outward(points, tris, (0, 0, 0))
    globe = Piece(points, tris)
    ring = np.repeat(lat, 16)
    spoke = 0.9 + 0.1 * np.tile(np.arange(16) % 2, 9)
    globe.tone = ladder([(0, '#ffd34a'), (0.42, '#ffa726'), (0.8, '#d8641a'), (1.0, '#5a2230'), (1.2, '#2a1b38')], ring) * spoke[:, None]
    globe.set('amber', np.interp(ring, [0, 0.7, 0.9, 1.05], [1.0, 0.8, 0.3, 0.0]))
    bone(globe, base)
    a = np.linspace(0, TAU, 12, endpoint=False)
    x, y = np.cos(a) * 0.34, np.sin(a) * 1.12
    def on(px, py, grow):
        px, py = px / BALL, py / BALL
        return np.stack([px, py, -np.sqrt(np.maximum(1 - px * px - py * py, 0.05))], -1) * BALL * grow
    points = np.vstack([on(x, y, 1.02), on(x * 0.5, y * 0.62, 1.03), on(np.zeros(1), np.zeros(1), 1.03)])
    k = np.arange(12)
    q = (k + 1) % 12
    tris = np.concatenate([np.stack([k, q, q + 12], 1), np.stack([k, q + 12, k + 12], 1), np.stack([k + 12, q + 12, np.full(12, 24)], 1)])
    slit = Piece(points, tris, None, '#120a1c')
    if slit.normals[24, 2] > 0:
        slit.flip()
    glint = Piece(on(np.array([0.5, 0.86, 0.72, 0.42]), np.array([0.62, 0.7, 1.0, 0.94]), 1.045), np.array([(0, 1, 2), (0, 2, 3)]), None, '#fff6dc')
    if glint.normals[0, 2] > 0:
        glint.flip()
    glint.set('amber', np.full(4, 1.0))
    bone(slit, base + 1)
    bone(glint, base)
    lids = []
    for top in (1, -1):
        m, n = 7, 11
        around_ = np.linspace(-0.10, 1.72, m)
        across = np.linspace(-1.5, 1.5, n)
        r = BALL * (1.12 if top > 0 else 1.09)
        rows = np.array([[(math.sin(c) * r, math.sin(b) * math.cos(c) * r * top, -math.cos(b) * math.cos(c) * r) for c in across] for b in around_])
        points, tris = grid(rows)
        lid = Piece(points, tris)
        if (lid.normals * lid.points).sum() < 0:
            lid.flip()
        fold = np.repeat(np.arange(m), n)
        lid.tone = blend(STONE[1], linear('#59648f'), 0.5 + 0.5 * np.cos(fold * 2.2)) * 0.95
        lid.tone[fold == 0] = linear('#8b93b4')
        back = lid.copy().flip()
        back.tone[:] = linear('#1a1736')
        both = merged([lid, back])
        lids.append(bone(both, base + (2 if top > 0 else 3)))
    return [p.turn(basis, centre) for p in (globe, slit, glint, *lids)]


def tile(at, along, down, out, long, wide, dice, tone):
    lift0, lift1 = 0.12, 0.62 * dice.uniform(0.8, 1.25)
    j = lambda: dice.uniform(0.9, 1.08)
    spots = [(-0.5 * j(), -0.5), (0.5 * j(), -0.5), (0.54 * j(), 0.22 * j()), (0.06, 0.62 * j()), (-0.52 * j(), 0.24 * j())]
    top = [at + along * (u * long) + down * (v * wide) + out * (lift0 + (lift1 - lift0) * (v + 0.5)) for u, v in spots]
    hub = at + out * (lift1 * 0.95) + down * (0.05 * wide)
    low = [top[i] - out * (lift1 + 0.35) for i in (1, 2, 3, 4, 0)]
    points = np.array(top + [hub] + low)
    tris = [(i, (i + 1) % 5, 5) for i in range(5)]
    edge = [1, 2, 3, 4, 0]
    for k in range(4):
        tris += [(edge[k + 1], edge[k], 6 + k), (edge[k + 1], 6 + k, 7 + k)]
    piece = Piece(points, np.array(tris))
    face = np.cross(points[1] - points[0], points[5] - points[0])
    if face @ out < 0:
        piece.flip()
    piece.tone = np.vstack([np.repeat(tone[None], 5, 0) * np.array([0.86, 0.86, 1.02, 1.2, 1.02])[:, None], tone[None] * 1.08, np.repeat(tone[None] * 0.5, 5, 0)])
    piece.shade = np.concatenate([[0.72, 0.72, 0.95, 1, 0.95, 1], np.full(5, 0.4)])
    piece.set('vein', np.concatenate([np.zeros(6), np.ones(5)]))
    return facets(piece, 24)


def rooted(piece, *tubes):
    held = np.zeros(5, bool)
    for centre, size in tubes:
        gap = np.linalg.norm(piece.points[6:11, None] - centre[None], axis=2)
        k = gap.argmin(1)
        held |= (k > 1) & (k < len(centre) - 2) & (gap[np.arange(5), k] < size[k] * 1.12)
    return held.sum() >= 4


def trunks():
    path = coil(385)
    t = np.linspace(0, 1, 121)
    return (path[:, :3], path[:, 3]), (bezier(t), np.interp(t, [0, 0.3, 0.7, 1], [7.7, 6.9, 6.1, 5.5]))


def flank():
    dice = np.random.default_rng(61)
    path = coil(97)
    bodies = trunks()
    centre, size = path[:, :3], path[:, 3]
    base = tube(centre, size * 0.97, 16, power=2.3, caps=(True, True))
    mid = base.points[base.tris].mean(1)
    base = base.take((mid[:, 1] > -4.5) & ~((np.hypot(mid[:, 0], mid[:, 2]) < 43.2) & (mid[:, 1] < 11)))
    skin(base, 3, 0.8)
    base.set('vein', np.full(len(base.points), 0.6))
    out = [base]
    way_, side, tall = frames(centre)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(centre, axis=0), axis=1))])
    for row, phi in enumerate((128, 104, 80, 57, 35, 14, -7)):
        s = 2.0 + (row % 2) * 2.2
        while s < run[-1] - 3:
            r = float(np.interp(s, run, size))
            c = np.array([np.interp(s, run, centre[:, k]) for k in range(3)])
            w = unit(np.array([np.interp(s, run, way_[:, k]) for k in range(3)]))
            outer_ = unit(np.array((c[0], 0, c[2])))
            a = (phi + dice.uniform(-2, 2)) * DEG
            n = outer_ * math.cos(a) + np.array((0, 1, 0)) * math.sin(a)
            k = (abs(math.cos(a)) ** 2.3 + abs(math.sin(a)) ** 2.3) ** (-1 / 2.3)
            at = c + n * r * 0.97 * k
            long = 4.5 * (0.5 + 0.5 * r / 11.9)
            down = outer_ * math.sin(a) - np.array((0, 1, 0)) * math.cos(a)
            if at[1] > -2.6 and not (np.hypot(at[0], at[2]) < 43.0 and at[1] < 11.5):
                tone = STONE[int(dice.integers(4))] * dice.uniform(0.85, 1.2)
                tone = blend(tone, linear('#3a6d88'), dice.uniform(0, 0.4))
                piece = tile(at, w, down, n, long * dice.uniform(0.96, 1.12), long * 0.94, dice, tone)
                if not rooted(piece, *bodies):
                    s += long * 0.96
                    continue
                p = piece.points
                noise = np.sin(p @ (0.21, 0.4, 0.17)) * np.sin(p @ (0.13, 0.1, -0.27) + 1)
                mossy = smooth(0.62, 0.95, piece.normals[:, 1] + 0.3 * noise)
                piece.tone = blend(piece.tone, blend(MOSS[0], MOSS[2], np.clip(0.5 + noise, 0, 1)), mossy * 0.85)
                piece.tone = blend(piece.tone, WEED, smooth(1.9, 0.8, p[:, 1] + 0.5 * noise) * 0.92)
                piece.tone = blend(piece.tone, SHELL, 0.6 * np.exp(-((p[:, 1] - 2.2 - 0.5 * noise) / 0.4) ** 2))
                out.append(piece)
            s += long * 0.96
    for k in range(110):
        s = dice.uniform(6, run[-1] - 6)
        r = float(np.interp(s, run, size))
        c = np.array([np.interp(s, run, centre[:, q]) for q in range(3)])
        outer_ = unit(np.array((c[0], 0, c[2])))
        if k < 70:
            a = math.asin(np.clip((dice.uniform(0.4, 3.4) - c[1]) / r, -0.9, 0.9))
            n = outer_ * math.cos(a) + np.array((0, 1, 0)) * math.sin(a)
            size_ = dice.uniform(0.3, 0.85)
            out.append(cone(c + n * (r + 0.45), n, size_, size_ * 1.1, dice.uniform(0.85, 1.05)))
        else:
            a = dice.uniform(55, 120) * DEG
            n = outer_ * math.cos(a) + np.array((0, 1, 0)) * math.sin(a)
            v, t = pebble(k, 1)
            big = dice.uniform(1.0, 2.6)
            piece = Piece(v * (big, big * 0.42, big) + c + n * (r + 0.35), t)
            piece.tone = blend(MOSS[0], linear('#a9cf6a'), smooth(-0.4, 0.95, v[:, 1]))
            out.append(piece)
    body = merged(out)
    return body.set('swell', smooth(-2, 6, body.points[:, 1]))


def neck():
    dice = np.random.default_rng(71)
    bodies = trunks()
    t = np.linspace(0, 1, 26)
    centre = bezier(t)
    size = np.interp(t, [0, 0.3, 0.7, 1], [7.7, 6.9, 6.1, 5.5])
    tall = np.stack([size, size * 0.94], 1)
    base = tube(centre, tall, 14, caps=(False, False), power=2.2)
    row = np.repeat(np.arange(26), 14)
    base.set('bone', 1 + 7 * t[row])
    skin(base, 6, 0.8)
    base.set('vein', np.full(len(base.points), 0.6))
    way_, side, up = frames(centre)
    ribs = 1 + 0.03 * np.cos(row * math.pi)
    base.points = centre[row] + (base.points - centre[row]) * ribs[:, None]
    out = [base]
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(centre, axis=0), axis=1))])
    for i, phi in enumerate((90, 62, 118, 36, 144, 10, 170)):
        s = 1.2 + (i % 2) * 1.9
        while s < run[-1] - 1.5:
            pick = lambda v: np.array([np.interp(s, run, v[:, k]) for k in range(3)])
            c, w, u, sd = pick(centre), unit(pick(way_)), unit(pick(up)), unit(pick(side))
            r = float(np.interp(s, run, size))
            a = phi * DEG
            n = sd * math.cos(a) + u * math.sin(a)
            tone = STONE[int(dice.integers(4))] * dice.uniform(0.9, 1.2)
            piece = tile(c + n * r * 0.96, np.cross(n, w), -w, n, r * 0.52 * dice.uniform(0.95, 1.1), 3.7, dice, tone)
            if not rooted(piece, *bodies):
                s += 3.7
                continue
            noise = np.sin(piece.points @ (0.3, 0.4, 0.27))
            piece.tone = blend(piece.tone, blend(MOSS[0], MOSS[2], np.clip(0.5 + 0.6 * noise, 0, 1)), smooth(0.6, 0.95, piece.normals[:, 1] + 0.25 * noise) * 0.85)
            along = np.clip((piece.points - c) @ w + s, 0, run[-1])
            piece.set('bone', 1 + 7 * np.interp(along, run, t))
            out.append(piece)
            s += 3.7
    return merged(out)


def oar():
    dice = np.random.default_rng(81)
    path = tail(46)
    centre, size = path[:, :3], path[:, 3]
    base = tube(centre, size, 10, up=(0.35, 0.2, -0.9), power=2.1)
    skin(base, 8, 0.6)
    base.set('vein', np.full(len(base.points), 0.2))
    out = [base]
    way_ = unit(np.gradient(centre, axis=0))
    middle = np.array((72.5, -2, 24))
    for i in range(3, 42, 2):
        n = unit(centre[i] - middle)
        n = unit(n - way_[i] * (n @ way_[i]))
        side = np.cross(way_[i], n)
        for lean in (-0.7, 0, 0.7):
            q = unit(n * math.cos(lean) + side * math.sin(lean))
            at = centre[i] + q * size[i] * 0.94
            if at[1] < -1.6:
                continue
            tone = STONE[int(dice.integers(4))] * dice.uniform(0.9, 1.2)
            piece = tile(at, np.cross(q, way_[i]), way_[i], q, size[i] * 0.72, 2.5, dice, tone)
            piece.tone = blend(piece.tone, WEED, smooth(1.9, 0.8, piece.points[:, 1]) * 0.92)
            out.append(piece)
    for k in range(7):
        i = 10 + k * 3
        at = centre[i] - (0, size[i] * 0.9, 0)
        if at[1] < 3:
            continue
        s = np.linspace(0, 1, 4)
        long = dice.uniform(1.6, 3.4)
        half = 0.3 * (1 - 0.8 * s)
        mid = at - np.array((0, 1, 0)) * (s * long)[:, None]
        points, tris = grid(np.stack([mid - way_[i] * half[:, None], mid + way_[i] * half[:, None]], 1))
        piece = Piece(points, tris)
        piece.tone = blend(linear('#2c3a26'), linear('#7a9a4a'), np.repeat(s, 2))
        piece.set('hang', np.repeat(s, 2))
        out += [piece, piece.copy().flip()]
    return merged(out)


def cliff(outer):
    piece = simplify(outer, 5600, 0.8, lock=True)
    p, n = piece.points, piece.normals
    r = np.hypot(p[:, 0], p[:, 2])
    s = p[:, 1] + 1.2 * np.sin(np.arctan2(p[:, 2], p[:, 0]) * 5)
    tone = ladder([(-4, '#201e46'), (6, '#2b2b5e'), (14, '#2f3a72'), (24, '#2c5078'), (34, '#2f6d86'), (40, '#4a96a0')], s)
    tone = blend(tone, tone * 1.6, (np.abs((s / 3.1) % 1 - 0.5) < 0.09)[:, None][:, 0] * 0.6)
    noise = np.sin(p @ (0.23, 0.5, 0.19)) * np.sin(p @ (0.17, 0.2, -0.29) + 1)
    tone = blend(tone, blend(MOSS[0], MOSS[2], np.clip(0.5 + noise, 0, 1)), smooth(0.55, 0.9, n[:, 1] + 0.25 * noise) * 0.85)
    tone = blend(tone, WEED, smooth(1.9, 0.8, p[:, 1] + 0.5 * noise) * 0.92)
    tone = blend(tone, SHELL, 0.6 * np.exp(-((p[:, 1] - 2.2 - 0.5 * noise) / 0.4) ** 2))
    piece.tone = tone
    return piece


def slabs(far=False):
    out = []
    for b in BLADES:
        piece = crown.blade(b, far)
        piece.set('bone', np.full(len(piece.points), 64.0 + b['k']))
        out.append(piece)
    return merged(out)


def near(outer):
    return {'blades': slabs(), 'ramp': merged([crown.ramp(), crown.signs()]), 'cliff': cliff(outer), 'flank': flank(), 'neck': neck(), 'oar': oar(), 'head': head()}


def distant(parts, dark=None):
    out = [slabs(True)]
    ring = np.array([polar(r, np.linspace(0, 360, 24, endpoint=False), y) for y, r in ((-2, 45), (8, 45), (24, 42.5), (38, 39.5), (38.3, 35.5), (30, 35.5))])
    points, tris = grid(ring, True)
    tris = tris if np.cross(points[tris[0, 1]] - points[tris[0, 0]], points[tris[0, 2]] - points[tris[0, 0]]) @ (points[tris[0, 0]] * (1, 0, 1)) > 0 else tris[:, ::-1]
    wall = Piece(points, tris)
    wall.tone = ladder([(-4, '#201e46'), (6, '#2b2b5e'), (14, '#2f3a72'), (24, '#2c5078'), (34, '#2f6d86'), (40, '#4a96a0')], wall.points[:, 1])
    out.append(wall)
    path = coil(34)
    body = tube(path[:, :3], path[:, 3] * 1.03, 8, power=2.3)
    mid = body.points[body.tris].mean(1)
    body = skin(body.take(mid[:, 1] > -4), 3, 0.8)
    body.set('swell', smooth(-2, 6, body.points[:, 1]))
    body.set('vein', np.full(len(body.points), 0.3))
    out.append(body)
    t = np.linspace(0, 1, 10)
    line = tube(bezier(t), np.interp(t, [0, 0.3, 0.7, 1], [7.9, 7.1, 6.3, 5.6]), 8, caps=(False, False))
    line.set('bone', 1 + 7 * np.repeat(t, 8))
    line.set('vein', np.full(len(line.points), 0.3))
    out.append(skin(line, 6, 0.8))
    path = tail(18)
    out.append(skin(tube(path[:, :3], path[:, 3] * 1.05, 6, up=(0.35, 0.2, -0.9)), 8, 0.6))
    whole = parts['head']
    ids = whole.get('bone')
    for index, target in ((8, 420), (9, 160)):
        mine = whole.take((ids[whole.tris] == index).all(1) & (whole.get('hang')[whole.tris].max(1) == 0) & (whole.get('call')[whole.tris].max(1) == 0))
        out.append(simplify(mine, target, 1.2))
    return merged(out)
