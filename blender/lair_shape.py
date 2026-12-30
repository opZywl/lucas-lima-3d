import math

import numpy as np

from santuario_clay import Piece, ball, facets, grid, linear, merged, unit

TAU = math.tau


def ink(tone):
    return linear(tone) if isinstance(tone, str) else np.asarray(tone, float)


def joined(pieces):
    return merged([p for p in pieces if p is not None])


def outer(piece, centre):
    a, b, c = (piece.points[piece.tris[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    if (face * ((a + b + c) / 3 - np.asarray(centre, float))).sum() < 0:
        piece.flip()
    return piece


def facing(piece, way):
    a, b, c = (piece.points[piece.tris[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) @ np.asarray(way, float)).sum() < 0:
        piece.flip()
    return piece


def basis(way, up=(0, 1, 0)):
    way = unit(np.asarray(way, float))
    up = np.asarray(up, float)
    if abs(way @ unit(up)) > 0.95:
        up = np.array((0.0, 0.0, 1.0)) if abs(way[2]) < 0.9 else np.array((1.0, 0.0, 0.0))
    side = unit(np.cross(way, up))
    return side, np.cross(side, way), way


def turned(yaw=0.0, pitch=0.0, roll=0.0):
    c, w = math.cos(yaw), math.sin(yaw)
    a = np.array(((c, 0, w), (0, 1, 0), (-w, 0, c)))
    c, w = math.cos(pitch), math.sin(pitch)
    b = np.array(((1, 0, 0), (0, c, -w), (0, w, c)))
    c, w = math.cos(roll), math.sin(roll)
    return a @ b @ np.array(((c, -w, 0), (w, c, 0), (0, 0, 1)))


def rod(path, radii, n=6, tone='#4d3b5c', tip='#c99a68', jag=(0, 0), seed=0, caps=(True, True), up=(0, 1, 0), flat=1.0, spin=0.3):
    path = np.asarray(path, float)
    radii = np.interp(np.linspace(0, 1, len(path)), np.linspace(0, 1, np.size(radii)), np.atleast_1d(np.asarray(radii, float)))
    dice = np.random.default_rng(seed + 7)
    a = np.arange(n) * TAU / n + spin
    way = unit(np.gradient(path, axis=0))
    rows = []
    for k in range(len(path)):
        side, tall, _ = basis(way[k], up)
        rows.append(path[k] + (side * np.cos(a)[:, None] + tall * np.sin(a)[:, None] * flat) * radii[k])
    rows = np.array(rows)
    for end, sign in ((0, -1), (-1, 1)):
        if jag[end]:
            rows[end] += way[end] * sign * (dice.uniform(-0.6, 1.0, n) * jag[end] * radii[end])[:, None]
    points, tris = grid(rows, True)
    body = Piece(points, tris, None, None)
    middle = path[len(path) // 2]
    first = tris[(tris < n * 2).all(1)]
    probe = Piece(points, first if len(first) else tris)
    a0, b0, c0 = (probe.points[probe.tris[:, k]] for k in range(3))
    if (np.cross(b0 - a0, c0 - a0) * ((a0 + b0 + c0) / 3 - (path[0] + path[1]) / 2)).sum() < 0:
        body.flip()
    body.tone[:] = ink(tone)
    out = [body]
    for end, sign in ((0, -1), (-1, 1)):
        if caps[end]:
            ring = rows[end]
            hub = ring.mean(0) + way[end] * sign * jag[end] * radii[end] * -0.5
            cap = Piece(np.vstack([ring, hub]), [(k, (k + 1) % n, n) for k in range(n)], None, ink(tip))
            out.append(facing(cap, way[end] * sign))
    return merged(out)


def banded(a, b, ra, rb, tones, count, n=7, **more):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, count + 1)
    return joined([rod([a + (b - a) * t[k], a + (b - a) * t[k + 1]], [ra + (rb - ra) * t[k], ra + (rb - ra) * t[k + 1]], n, tones[k % len(tones)], tones[k % len(tones)], caps=(k == 0, k == count - 1), **more) for k in range(count)])


def knob(centre, size, n=6, m=4, tone='#e9e6ff'):
    return ball(centre, size, n, m, ink(tone))


def box(centre, half, matrix=None, tone='#94624a'):
    x, y, z = half
    points, tris = [], []
    for axis in range(3):
        for sign in (-1, 1):
            u, v = [(1, 2), (2, 0), (0, 1)][axis]
            corner = np.zeros((4, 3))
            corner[:, axis] = sign * half[axis]
            corner[:, u] = np.array((-1, 1, 1, -1)) * half[u]
            corner[:, v] = np.array((-1, -1, 1, 1)) * half[v]
            k = len(points)
            points += corner.tolist()
            tris += [(k, k + 1, k + 2), (k, k + 2, k + 3)] if sign > 0 else [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    points = np.array(points)
    if matrix is not None:
        points = points @ np.asarray(matrix).T
    return Piece(points + np.asarray(centre, float), tris, None, ink(tone))


def lathe(profile, n=8, matrix=None, at=(0, 0, 0), tones=None, spin=0.0, angle=40, sweep=TAU, stripes=None):
    profile = np.asarray(profile, float)
    whole = sweep >= TAU - 1e-6
    a = np.linspace(0, sweep, n, endpoint=False) + spin if whole else np.linspace(0, sweep, n + 1) + spin
    out = []
    for k in range(len(profile) - 1):
        rows = np.stack([np.stack([np.cos(a) * r, np.full(len(a), y), np.sin(a) * r], 1) for r, y in profile[k:k + 2]])
        points, tris = grid(rows, whole)
        if not len(tris):
            continue
        piece = Piece(points, tris)
        r0, y0 = profile[k]
        r1, y1 = profile[k + 1]
        a0, b0, c0 = (piece.points[piece.tris[:, q]] for q in range(3))
        face = np.cross(b0 - a0, c0 - a0)
        spot = (a0 + b0 + c0) / 3
        flat = np.hypot(spot[:, 0], spot[:, 2])
        want = (y1 - y0) * (face * spot * (1, 0, 1)).sum(1) / np.maximum(flat, 1e-6) - (r1 - r0) * face[:, 1]
        if want.sum() < 0:
            piece.flip()
        tone = '#ffffff' if tones is None else tones[k] if isinstance(tones, (list, tuple)) else tones
        piece.tone[:] = ink(tone)
        if stripes:
            own = piece.points[piece.tris].mean(1)
            slot = np.floor((np.arctan2(own[:, 2], own[:, 0]) - spin) / TAU * n + 0.5).astype(int) % len(stripes)
            split = Piece(piece.points[piece.tris].reshape(-1, 3), np.arange(len(piece.tris) * 3).reshape(-1, 3), piece.normals[piece.tris].reshape(-1, 3))
            split.tone = np.repeat(np.array([ink(stripes[q]) for q in slot]), 3, 0)
            piece = split
        out.append(piece)
    piece = joined(out)
    if matrix is not None:
        piece.turn(matrix)
    return piece.move(*at)


def ears(outline):
    points = [np.asarray(p, float) for p in outline]
    order = list(range(len(points)))
    area = sum(points[i][0] * points[(i + 1) % len(points)][1] - points[(i + 1) % len(points)][0] * points[i][1] for i in range(len(points)))
    if area < 0:
        order.reverse()
    cross = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    tris = []
    guard = 0
    while len(order) > 3 and guard < 4000:
        guard += 1
        for k in range(len(order)):
            i, j, m = order[k - 1], order[k], order[(k + 1) % len(order)]
            a, b, c = points[i], points[j], points[m]
            if cross(a, b, c) <= 1e-9:
                continue
            if any(cross(a, b, points[q]) >= -1e-9 and cross(b, c, points[q]) >= -1e-9 and cross(c, a, points[q]) >= -1e-9 for q in order if q not in (i, j, m)):
                continue
            tris.append((i, j, m))
            order.pop(k)
            break
        else:
            break
    tris.append(tuple(order[:3]))
    return tris


def plate(outline, thick, matrix, at, front, back=None, rim=None, lift=0.0, wave=None):
    flat = np.asarray(outline, float)
    tris = np.array(ears(flat))
    bend = (lambda p: p) if wave is None else wave
    out = []
    for sign, tone in ((1, front), (-1, back)):
        if tone is None:
            continue
        points = bend(np.column_stack([flat, np.full(len(flat), sign * thick / 2 + lift)]))
        out.append(facing(Piece(points, tris if sign > 0 else tris[:, ::-1], None, ink(tone)), (0, 0, sign)))
    if rim is not None:
        n = len(flat)
        ring = bend(np.vstack([np.column_stack([flat, np.full(n, thick / 2 + lift)]), np.column_stack([flat, np.full(n, -thick / 2 + lift)])]))
        corners, faces = [], []
        for k in range(n):
            j = (k + 1) % n
            c = len(corners)
            corners += [ring[k], ring[j], ring[j + n], ring[k + n]]
            faces += [(c, c + 1, c + 2), (c, c + 2, c + 3)]
        out.append(outer(Piece(corners, faces, None, ink(rim)), bend(np.append(flat.mean(0), lift)[None])[0]))
    piece = joined(out)
    return piece.turn(matrix).move(*at)


def cloth(rows, tone, both=True, way=None):
    points, tris = grid(rows)
    piece = Piece(points, tris)
    if way is not None:
        facing(piece, way)
    piece.tone[:] = ink(tone) if isinstance(tone, str) else tone
    if not both:
        return piece
    back = piece.copy().flip()
    back.tone = back.tone * 0.72
    return merged([piece, back])


def ring(centre, radius, thick, matrix=None, n=9, m=5, tone='#74789c', squash=1.0, sweep=TAU, start=0.0, taper=None):
    whole = sweep >= TAU - 1e-6
    a = start + (np.arange(n) * TAU / n if whole else np.linspace(0, sweep, n))
    b = np.arange(m) * TAU / m
    size = np.full(n, thick) if taper is None else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(taper)), taper)
    rows = np.stack([np.stack([np.cos(a) * (radius + np.cos(q) * size), np.sin(a) * (radius * squash + np.cos(q) * size), np.sin(q) * size], 1) for q in b], 1)
    if whole:
        rows = np.concatenate([rows, rows[:1]])
    points, tris = grid(rows, True, (not whole, not whole))
    piece = Piece(points, tris)
    probe = points[tris].mean(1)
    core = np.stack([probe[:, 0], probe[:, 1] / squash, np.zeros(len(probe))], 1)
    core = unit(core) * radius * (1, squash, 0)
    a0, b0, c0 = (points[tris[:, k]] for k in range(3))
    if (np.cross(b0 - a0, c0 - a0) * (probe - core)).sum() < 0:
        piece.flip()
    piece.tone[:] = ink(tone)
    if matrix is not None:
        piece.turn(matrix)
    return piece.move(*centre)


def bone(a, b, r, tone='#e4e0ff', dark='#8f94d8'):
    a, b = np.asarray(a, float), np.asarray(b, float)
    way = unit(b - a)
    side, tall, _ = basis(way)
    shaft = rod([a, a + (b - a) * 0.28, a + (b - a) * 0.72, b], [r * 1.05, r * 0.72, r * 0.72, r * 1.05], 6, tone, tone, caps=(False, False))
    out = [shaft]
    for spot, sign in ((a, -1), (b, 1)):
        for q in (-1, 1):
            out.append(knob(spot + way * sign * r * 0.55 + side * q * r * 0.92, r * 1.18, 6, 4, tone))
    piece = merged(out)
    return piece


def hull(piece, count=26):
    ways = np.array([(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if x or y or z], float)[:count]
    own = np.unique((piece.points @ unit(ways).T).argmax(0))
    return piece.points[own].round(2).tolist()


def crisp(piece, angle=34):
    return facets(piece, angle)
