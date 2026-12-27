import math
import sys
import time

import numpy as np

import santuario_crown as crown
import santuario_hall as hall
import santuario_rock as rock
from santuario_clay import ROOT, Dark, Piece, ball, blend, facets, ladder, linear, merged, save, simplify, tube, unit
from santuario_plan import curb, BASKETS, BLADES, DEG, END, EYELET, GEYSERS, HALF, ISLE, LEDGES, NESTS, POOLS, RIBS, SUN, SWIRL, TAU, around, polar, smooth, way

LAGOON = linear('#35d6cc')


def lamps():
    out = []
    for t in (86, 118, 150, 184, 212, 240, 268, 296, 324, 372, 402, 432, 462, 494):
        r, y = way(t)
        out.append((polar(r + HALF - 0.1, t, y + 3.1), 1.15, 0))
    for deg, rr, y in NESTS:
        out.append((polar(rr - 2.4, deg + 7.5, y - 1.3), 1.0, 0))
    for t, r, y in ((330, 26.5, 12.2), (15, 27.0, 11.0), (140, 25.0, 11.2), (90, 20.0, 22.0), (270, 21.0, 24.0), (190, 19.0, 27.5), (340, 17.0, 30.0), (30, 20.0, 31.0)):
        out.append((polar(r, t, y), 1.7, 9.0))
    ix, _, iz = polar(ISLE[1], ISLE[0])
    out.append(((ix + 1.6, 5.2, iz + 0.6), 1.2, 1.4))
    for x, z in ((57.5, -0.9), (57.5, 12.9), (43, -4.6), (43.4, 8.6)):
        out.append(((x, 5.0, z), 1.1, 0))
    return out


def posts(places):
    out = []
    for i, (at, size, hang) in enumerate(places):
        out.append(hall.lantern(at, size, i, hang))
        if hang == 0 and i < 14:
            t = (86, 118, 150, 184, 212, 240, 268, 296, 324, 372, 402, 432, 462, 494)[i]
            r, y = way(t)
            foot, top = polar(r + HALF + 0.55, t, y - 0.2), polar(r + HALF + 0.75, t, y + 3.9)
            tip = np.asarray(at) + (0, 0.45, 0)
            out.append(tube(np.array([foot, (foot + top) / 2 + polar(0.12, t), top, (top + tip) / 2 + (0, 0.25, 0), tip]), np.array([0.13, 0.11, 0.1, 0.07, 0.04]), 5, tone='#6b5648'))
    return out


def garden(ground):
    dice = np.random.default_rng(77)
    p, n = ground.points, ground.normals
    t = np.degrees(np.arctan2(p[:, 2], p[:, 0])) % 360
    r = np.hypot(p[:, 0], p[:, 2])
    clear = np.ones(len(p), bool)
    for turn in (0, 360):
        v = t + turn
        rr, yy = way(np.clip(v, 50, END))
        clear &= ~((v > 46) & (v < END + 3) & (np.abs(r - rr) < HALF + 0.9) & (p[:, 1] > yy - 1.5) & (p[:, 1] < yy + 6.5))
    clear &= ~((np.abs(p[:, 2] + 7.5) < 5.2) & (p[:, 0] > 26) & (p[:, 1] > 13))
    u, v = rock.notch(*p.T)
    clear &= ~((np.abs(v) < 7) & (u > 25) & (p[:, 1] > 32))
    clear &= rock.channel(*p.T) > 1.4
    for deg, rr, y in NESTS:
        clear &= np.linalg.norm(p - polar(rr, deg, y), axis=1) > 4.4
    flat = np.nonzero(clear & (n[:, 1] > 0.75) & (p[:, 1] > 0.8))[0]
    out = []
    spots = []
    trees = [(deg, r_, y, size) for deg, r_, y, size in LEDGES]
    for i, (deg, r_, y, size) in enumerate(trees):
        spot = polar(r_ - 1.6, deg, y - 0.15)
        out.append(hall.tree(spot, size * (1.35 if i % 3 else 1.6), 11 + i, 1.0, *(('#c94a78', '#ffc0cf') if i % 3 else ('#e06a62', '#ffd3b4'))))
        spots.append(spot)
        for k in range(3):
            a = dice.uniform(0, TAU)
            out.append(hall.fern(spot + (math.cos(a) * size * 0.62, 0.1, math.sin(a) * size * 0.62), dice.uniform(1.0, 1.7), 100 + i * 5 + k))
        for k in range(3):
            a = deg + 180 + dice.uniform(-70, 70)
            out.append(hall.vine(spot + polar(size * 0.86, a, -0.35), dice.uniform(2.2, 4.8), 300 + i * 5 + k))
    taken = list(spots)
    for i in dice.permutation(flat):
        if len(taken) > 58:
            break
        if min(np.linalg.norm(p[i] - q) for q in taken) < 3.4:
            continue
        taken.append(p[i])
        if len(taken) % 6 == 0:
            out.append(hall.tree(p[i], dice.uniform(2.6, 4.0), 500 + int(i) % 97, 1.0, '#c4487a', '#ffb7cc', 1))
        else:
            out.append(hall.fern(p[i] - (0, 0.05, 0), dice.uniform(0.9, 1.9), int(i) % 991, low=('#1f6a52', '#2c6d3e', '#1d5f63')[int(i) % 3], high=('#8fdc8a', '#c4e07a', '#74d8b4')[int(i) % 3]))
    ix, _, iz = polar(ISLE[1], ISLE[0])
    out.append(hall.tree((ix, 0.8, iz), 8.6, 5, 1.12, '#cc4474', '#ffc6d2', 2))
    for k in range(6):
        a = k * 1.1
        out.append(hall.fern((ix + math.cos(a) * 2.3, 0.85, iz + math.sin(a) * 2.3), 1.3, 900 + k))
    return out


def vents():
    out = []
    for x, z in GEYSERS:
        n = 12
        a = np.linspace(0, TAU, n, endpoint=False)
        prof = [(2.6, -1.8), (2.2, -0.35), (1.8, -0.06), (1.4, -0.1), (1.1, -0.9)]
        rows = np.array([np.stack([x + np.cos(a) * u * (1 + 0.08 * np.sin(a * 3 + x)), np.full(n, v) + 0.06 * np.sin(a * 4), z + np.sin(a) * u], 1) for u, v in prof])
        points, tris = hall.grid(rows, True)
        piece = Piece(points, tris)
        if piece.normals[n * 1] @ (points[n] - (x, 0, z)) < 0:
            piece.flip()
        piece.tone = ladder([(-1.4, '#a0563f'), (-0.4, '#f0a070'), (0.0, '#ffe9c8')], points[:, 1])
        piece.glow = linear('#ff9a4c') * smooth(0.0, -0.8, points[:, 1])[:, None] * (np.repeat(np.arange(5), n) >= 3)[:, None] * 0.9
        out.append(piece)
    return out


def within(fast=False):
    inner, outer = rock.build(1.1 if fast else 0.8)
    wall = hall.painted(simplify(inner, 9000 if fast else 16000, 0.5, lock=True))
    parts = {'wall': wall, 'deck': merged([hall.deck(), hall.dashes()]), 'kerbs': hall.kerbs(), 'ribs': hall.ribs(), 'cups': hall.cups(), 'vents': merged(vents())}
    parts['nests'] = merged([hall.nest(deg, r, y, 40 + i) for i, (deg, r, y) in enumerate(NESTS)])
    parts['lamps'] = merged(posts(lamps()))
    parts['garden'] = merged(garden(wall))
    return parts, outer, inner


def light(parts, dark, lamps_):
    sun = unit(SUN)
    for name, piece in parts.items():
        p, n = piece.points, piece.normals
        glow = piece.glow.copy()
        if name != 'lamps':
            for at, size, hang in lamps_:
                way_ = np.asarray(at) - p
                far = np.linalg.norm(way_, axis=1)
                near = far < 17 * size
                if not near.any():
                    continue
                facing = np.clip((way_[near] * n[near]).sum(1) / np.maximum(far[near], 0.3) * 0.75 + 0.25, 0, 1)
                force = facing * size / (1 + (far[near] / 2.6) ** 2)
                seen = dark.sees(p[near], n[near], at)
                glow[near] += (force * (0.12 + 0.88 * seen))[:, None] * linear('#ff9c50') * 0.85
        rise = np.clip(0.42 - 0.58 * n[:, 1], 0, 1) * np.exp(-np.maximum(p[:, 1], 0) / 8.5) * (np.hypot(p[:, 0], p[:, 2]) < 60)
        inside = smooth(36.8, 33.0, np.hypot(p[:, 0], p[:, 2])) + 0.7 * (rock.channel(*p.T) < 1.5)
        glow += (rise * np.clip(inside, 0, 1) * piece.shade)[:, None] * LAGOON * 0.34
        piece.glow = glow * piece.tone ** 0.35 if name != 'lamps' else glow
        seen = dark.sees(p, n, p.mean(0) * 0 + sun * 400, skip=300)
        piece.set('sun', seen.astype(float))
    return parts


def floors():
    out = []
    n = 9
    u = np.linspace(27.4, 37.4, n)
    ahead = polar(1, 170)
    side = np.array((-ahead[2], 0, ahead[0]))
    v = np.linspace(-5.5, 5.5, 9)
    rows = np.array([[ahead * a + side * b + (0, 36.63 + 0.0 * a, 0) for b in v] for a in u[u > 33]])
    points, tris = hall.grid(rows)
    lookout = Piece(points, tris)
    x = np.linspace(30.0, 45.05, 9)
    z = np.linspace(-11.2, -3.8, 7)
    rows = np.array([[(a, 17.62, b) for b in z] for a in x])
    points, tris = hall.grid(rows)
    bridge = Piece(points, tris)
    dice = np.random.default_rng(6)
    for piece in (lookout, bridge):
        if piece.normals[:, 1].mean() < 0:
            piece.flip()
        piece.tone = blend(linear('#f3dfbd'), linear('#dcb896'), dice.random(len(piece.points)) * 0.7)
        out.append(piece)
    for z0, s in ((-11.2, -1), (-3.8, 1)):
        prof = [(0.0, -0.1), (0.07, 0.3), (0.2, 0.42), (0.46, 0.42), (0.6, 0.2), (0.66, -0.5)]
        for k in range(4):
            a = 35.8 + k * 2.3
            rows = np.array([[(q, 17.62 + b, z0 + s * c) for c, b in prof] for q in (a, a + 2.2)])
            points, tris = hall.grid(rows)
            piece = Piece(points, tris, None, ('#f08a72', '#fbf0dc')[k % 2])
            if piece.normals[:, 1].mean() < 0:
                piece.flip()
            out.append(facets(piece, 40))
    return merged(out)


def shore(x, z):
    y = np.full(np.shape(x), 0.05)
    far = rock.rock(x, y, z)
    for deg, r, size, top in POOLS:
        px, _, pz = polar(r, deg)
        far = np.minimum(far, np.hypot(x - px, z - pz) - size - 1.0)
    return far


def sheet_(rows, kind, u, v, edge=4.0, alpha=1.0, stiff=0.0):
    points, tris = hall.grid(rows)
    piece = Piece(points, tris)
    shape = np.asarray(rows).shape[:2]
    full = lambda q: np.broadcast_to(np.asarray(q, float), shape).ravel()
    piece.set('kind', np.full(len(points), float(kind)))
    piece.set('flow', np.stack([full(edge), full(u), full(v), full(alpha)], 1))
    return piece


def waters():
    out = []
    step = 1.7
    xs, zs = np.arange(-37.4, 62, step), np.arange(-37.4, 38, step)
    gx, gz = np.meshgrid(xs, zs, indexing='ij')
    far = shore(gx, gz)
    ok = (np.hypot(gx, gz) < 38.5) | (rock.channel(gx, np.full(gx.shape, 1.0), gz) < 2.2)
    rows = np.stack([gx, np.full(gx.shape, 0.06), gz], -1)
    lagoon = sheet_(rows, 0, 0, 0, np.clip(far, -2, 8), smooth(60.5, 50, gx))
    keep = (far > -0.4) & ok
    lagoon = lagoon.take(keep.ravel()[lagoon.tris].any(1) & ok.ravel()[lagoon.tris].all(1))
    if lagoon.normals[:, 1].mean() < 0:
        lagoon.flip()
    out.append(lagoon)
    n = 26
    a = np.linspace(0, TAU, n + 1)
    for i, (deg, r, size, y) in enumerate(POOLS):
        c = polar(r, deg)
        rr = np.array([0, size * 0.55, size - 0.25])
        rows = np.array([np.stack([c[0] + np.cos(a) * q, np.full(n + 1, y + 0.05), c[2] + np.sin(a) * q], 1) for q in rr])
        disc = sheet_(rows, 1, i / 10, 0, (size - 0.25 - rr)[:, None])
        if disc.normals[:, 1].mean() < 0:
            disc.flip()
        out.append(disc)
    for i, (deg, r, size, y) in enumerate(POOLS):
        c = polar(r, deg)
        links = []
        for j, (deg2, r2, size2, y2) in enumerate(POOLS):
            c2 = polar(r2, deg2)
            gap = np.linalg.norm(c2 - c) - size - size2
            if y2 < y - 0.4 and gap < 1.6:
                links.append((np.arctan2(c2[2] - c[2], c2[0] - c[0]), y2, 1.9))
        inward = np.arctan2(-c[2], -c[0])
        probe = c + np.array((math.cos(inward), 0, math.sin(inward))) * (size + 2.0)
        if all(np.hypot(probe[0] - polar(q[1], q[0])[0], probe[2] - polar(q[1], q[0])[2]) > q[2] + 0.5 for q in POOLS):
            links.append((inward, 0.0, 2.6))
        for at, low, wide in links:
            m = 7
            b = np.linspace(-0.5, 0.5, m) * wide / size + at
            drop = y - low
            prof = [(size - 0.9, 0.05, 0), (size - 0.1, 0.24, 0.8), (size + 0.32, 0.1, 1.2), (size + 0.55, -0.5, 1.8)]
            prof += [(size + 0.62 + 0.32 * math.sqrt(q), -0.5 - (drop - 0.45) * q, 1.8 + (drop - 0.45) * q) for q in (0.35, 0.7, 1.0)] if drop > 0.9 else [(size + 0.8, -drop + 0.05, 1.8 + drop)]
            rows = np.array([np.stack([c[0] + np.cos(b) * q, np.full(m, y + h), c[2] + np.sin(b) * q], 1) for q, h, _ in prof])
            u = np.linspace(0, 1, m)[None]
            v = np.array([q[2] for q in prof])[:, None]
            out.append(sheet_(rows, 2, u, v, 4.0, np.where(v < 0.5, 0.0, 1.0)))
    for strand, (off, wide, back) in enumerate(((-1.9, 2.0, 0.0), (0.2, 2.4, 0.35), (2.2, 1.5, 0.1))):
        m, k = 6, 13
        s = np.linspace(0, 1, k)
        out_ = polar(1, 219)
        side = np.array((-out_[2], 0, out_[0]))
        drop = 29.7 - 6.65
        rr = 31.4 + back - (7.2 + back) * np.sqrt(s) * 0.98 - 0.4 * s
        curl = (0.55, 0.62, -0.5)[strand] * wide
        rows = np.array([[out_ * (rr[i] - curl * (1 - (2 * q - 1) ** 2) * (0.4 + 0.6 * s[i])) + side * (off + (q - 0.5) * wide * (1 + 0.35 * s[i])) + (0, 29.7 - drop * s[i], 0) for q in np.linspace(0, 1, m)] for i in range(k)])
        out.append(sheet_(rows, 2, np.linspace(0, 1, m)[None], (drop * s)[:, None] + strand * 1.7, 4.0, smooth(-0.02, 0.05, s)[:, None]))
    for i, (x, z) in enumerate(GEYSERS):
        m, k = 13, 9
        a = np.linspace(0, TAU, m)
        s = np.linspace(0, 1, k)
        rad = np.interp(s, [0, 0.1, 0.6, 0.86, 1], [1.25, 0.95, 1.0, 1.7, 2.5])
        rows = np.array([np.stack([x + np.cos(a) * rad[j], np.full(m, s[j]), z + np.sin(a) * rad[j]], 1) for j in range(k)])
        out.append(sheet_(rows, 3 + i, (a / TAU)[None], s[:, None], 4.0, 1.0))
    for i in range(2):
        m = 145
        a = np.linspace(0, TAU, m)
        band = np.array([-1, -0.72, -0.45, -0.2, 0.05, 0.25, 0.4, 0.5, 0.62, 0.76, 0.9, 1.0])
        rows = np.array([np.stack([np.cos(a), np.full(m, b), np.sin(a)], 1) for b in band])
        out.append(sheet_(rows, 6 + i, (np.arange(m) / 12 - 6)[None], band[:, None], 4.0, 1.0))
    return merged(out)


def prism(at, r, low, high, n=12, surface='stone', slender=False, turn=0.0):
    a = np.linspace(0, TAU, n, endpoint=False) + turn
    ring = np.stack([at[0] + np.cos(a) * r, np.zeros(n), at[-1] + np.sin(a) * r], 1)
    return {'shape': 'hull', 'surface': surface, 'slender': slender, 'points': np.vstack([ring + (0, low, 0), ring + (0, high, 0)])}


def fabric(piece, surface='stone'):
    return {'shape': 'mesh', 'surface': surface, 'points': piece.points, 'indices': piece.tris}


def lane(low, high, count):
    turns = np.linspace(low, high, count)
    r, y = way(turns)
    prof = [(-0.75, -0.7), (-0.6, 0.4), (-0.1, 0.4), (0.02, 0.0)]
    rows = []
    for t, rr, yy in zip(turns, r, y):
        inner_ = t > 79.5
        outer_ = t > 79.5 and not (335.5 < t < 359.5) and t < 515
        row = [(rr - HALF + u, yy + (v if inner_ or v < 0 else 0)) for u, v in prof]
        row += [(rr + HALF - u, yy + (v if outer_ or v < 0 else 0)) for u, v in prof[::-1]]
        rows.append([polar(a, t, b) for a, b in row])
    points, tris = hall.grid(np.array(rows))
    return Piece(points, tris)


def struck(points, tris, origin, way):
    a, b, c = (points[tris[:, k]] for k in range(3))
    e, f = b - a, c - a
    p = np.cross(way, f)
    det = (e * p).sum(1)
    det = np.where(np.abs(det) < 1e-9, 1e-9, det)
    t = origin - a
    u = (t * p).sum(1) / det
    q = np.cross(t, e)
    v = (q @ way) / det
    far = (f * q).sum(1) / det
    good = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (far > 1e-3)
    return float(far[good].min()) if good.any() else None


def fender(wall):
    start = 26.0
    out = []
    for first, last in ((11, 71), (145, 345)):
        turns = np.arange(first, last + 0.1, 4.0)
        reach = []
        for t in turns:
            way_ = polar(1, t)
            hits = [struck(wall.points, wall.tris, polar(start, t, y), way_) for y in (-0.6, 0.0, 0.6, 1.2, 1.9)]
            hits = [start + h for h in hits if h is not None]
            reach.append(min(min(hits) if hits else 37.0, 37.6) - 0.12)
        for i in range(0, len(turns) - 1, 2):
            j = min(i + 2, len(turns) - 1)
            points = []
            for k in range(i, j + 1):
                r = reach[k]
                points += [polar(r, turns[k], -4.4), polar(r, turns[k], 2.1), polar(r + 3.4, turns[k], -4.4), polar(r + 3.4, turns[k], 5.0)]
            out.append({'shape': 'hull', 'surface': 'stone', 'slender': False, 'points': np.array(points)})
    return out


def solids(parts, inner, outer):
    inside, outside = [], []
    wall = simplify(inner, 2600, 1.2, bend=0.2)
    inside.append(fabric(wall))
    inside += fender(wall)
    marks = np.unique(np.concatenate([[50, 60, 70, 76], np.arange(80, 92, 2.0), np.arange(92, 324, 4.0), np.arange(325, 336, 2.0), [339, 343, 347, 351, 355], np.arange(360, 371, 2.0), np.arange(374, 505, 4.0), np.arange(506, 516, 1.8), [515, 520, 526, 532, END]]))
    for i in range(0, len(marks) - 1, 9):
        turns = marks[i:i + 10]
        rows = []
        r, y = way(turns)
        prof = [(-0.75, -0.7), (-0.6, 0.4), (-0.1, 0.4), (0.02, 0.0)]
        for t, rr, yy in zip(turns, r, y):
            row = []
            for side in (-1, 1):
                tall, flare = curb(t, side)
                line = [(rr + side * (HALF - u + flare), yy + (v * float(tall) if v > 0 else v)) for u, v in prof]
                row += line if side < 0 else line[::-1]
            rows.append([polar(a, t, b) for a, b in row])
        points, tris = hall.grid(np.array(rows))
        piece = Piece(points, tris)
        if piece.normals[:, 1].mean() < 0:
            piece.flip()
        inside.append(fabric(piece))
    r, y = way(END)
    along = np.array((-math.sin(END * DEG), 0, math.cos(END * DEG)))
    inside.append({'shape': 'hull', 'surface': 'stone', 'slender': False, 'points': np.array([polar(r + u, END, y + v) + along * w for u in (-HALF, HALF) for v, w in ((-0.4, -0.45), (0.38, -0.4), (0.38, 0.0), (-0.4, 0.1))])})
    flat = floors()
    inside.append(fabric(simplify(Piece(np.round(flat.points, 3), flat.tris), 260, 0.03)))
    for deg, r, size, y in POOLS:
        inside.append(prism(polar(r, deg), size + 0.35, -4.5, y - 0.3, 14))
    for deg, r, y in NESTS:
        inside.append(prism(polar(r, deg), 3.5, y - 0.4, y + 0.95, 12, 'wood'))
    ix, _, iz = polar(ISLE[1], ISLE[0])
    inside.append(prism((ix, iz), 0.7, 0.4, 7.5, 7, 'wood'))
    for i, t in enumerate((86, 118, 150, 184, 212, 240, 268, 296, 324, 372, 402, 432, 462, 494)):
        r, y = way(t)
        at = polar(r + HALF + 0.62, t)
        inside.append(prism(at, 0.16, y - 0.2, y + 3.8, 5, 'wood', True))
    s = np.linspace(0, 1, 6)
    for i in range(RIBS):
        base = 360 / RIBS * i + 5
        if abs((base - 170 + 180) % 360 - 180) < 15:
            continue
        r, y = hall.dome(s)
        turn = base + SWIRL * s ** 1.25
        half = 180 / RIBS * (0.86 - 0.12 * s)
        rows = np.stack([polar(r, turn - half, y - 0.5), polar(r, turn + half, y + 0.5)], 1)
        points, tris = hall.grid(rows)
        inside.append(fabric(Piece(points, tris)))
    skirt = simplify(outer, 900, 1.6, bend=0.2)
    outside.append(fabric(skirt))
    ramp_ = crown.ramp()
    outside.append(fabric(simplify(ramp_, 180, 0.08)))
    from santuario_plan import coil, tail
    path = coil(30)
    outside.append(fabric(tube(path[:, :3], path[:, 3] + 0.45, 9, power=2.3)))
    path = tail(16)
    outside.append(fabric(tube(path[:, :3], path[:, 3] + 0.2, 7, up=(0.35, 0.2, -0.9))))
    for b in BLADES:
        path, way_, out_, _ = crown.spine(b, 30)
        s = np.linspace(0, 1, 30) * b['long']
        points = []
        for w in (3.0, 15.0):
            c = np.array([np.interp(w, s, path[:, k]) for k in range(3)])
            side = np.array((-out_[2], 0, out_[0]))
            half = b['wide'] * 0.5 * 0.9 * (1 if w < 5 else max(0.35, 1 - 0.5 * (w / b['long'])))
            for a in (-1, 1):
                for e in (-1, 1):
                    points.append(c + side * a * half + out_ * e * b['thick'] * 0.36)
        outside.append({'shape': 'hull', 'surface': 'stone', 'slender': False, 'points': np.array(points)})
    head = []
    top, wide = 8.12, 7.1
    head.append({'shape': 'hull', 'surface': 'stone', 'slender': False, 'points': np.array([(sx * wide, top - 0.05, z) for sx in (-1, 1) for z in (-12.6, 0.4)] + [(0, top + 0.06, z) for z in (-12.6, 0.4)] + [(sx * 7.5, 5.5, z) for sx in (-1, 1) for z in (-13.0, 0.9)] + [(sx * 6.6, 0.8, z) for sx in (-1, 1) for z in (-12.6, 0.9)] + [(sx * 5.4, 0.8, 1.6) for sx in (-1, 1)])})
    head.append({'shape': 'hull', 'surface': 'stone', 'slender': False, 'points': np.array([(sx * 6.6, 7.9, -12.4) for sx in (-1, 1)] + [(sx * 4.6, 6.3, -20.4) for sx in (-1, 1)] + [(sx * 6.4, 4.9, -23.6) for sx in (-1, 1)] + [(sx * 7.3, 3.2, -23.0) for sx in (-1, 1)] + [(sx * 5.2, 3.0, -24.4) for sx in (-1, 1)] + [(sx * 6.0, 1.0, -22.6) for sx in (-1, 1)] + [(sx * 5.2, 1.0, -12.0) for sx in (-1, 1)])})
    jaw = {'shape': 'hull', 'surface': 'stone', 'slender': False, 'points': np.array([(sx * 6.4, 0.95, -22.6) for sx in (-1, 1)] + [(sx * 5.2, 0.95, -23.9) for sx in (-1, 1)] + [(sx * 5.6, 0.95, -4.0) for sx in (-1, 1)] + [(sx * 5.4, -1.7, -21.8) for sx in (-1, 1)] + [(sx * 4.6, -2.0, -6.0) for sx in (-1, 1)])}
    for sx, z, x0 in ((-1, -10.4, 6.6), (1, -10.4, 6.6)):
        head.append(prism((sx * x0, z), 1.25, 7.6, 11.0, 7))
    head.append(prism((0, 2.0), 1.6, 7.4, 11.2, 7))
    return inside, outside, head, [jaw]


def packed(list_):
    out = []
    for item in list_:
        entry = {'shape': item['shape'], 'surface': item['surface'], 'points': np.round(np.asarray(item['points']), 2).ravel().tolist()}
        if item.get('slender'):
            entry['slender'] = True
        if 'indices' in item:
            entry['indices'] = np.asarray(item['indices']).ravel().tolist()
        out.append(entry)
    return out


def meta():
    import santuario_giant as giant
    return {
        'pools': POOLS, 'nests': NESTS, 'geysers': GEYSERS, 'baskets': BASKETS, 'isle': ISLE,
        'blades': [[*np.round(polar(b['r'], b['turn'], b['y']), 3).tolist(), round(b['turn'], 3), round(b['long'], 2)] for b in BLADES],
        'neck': [giant.ROOT.tolist(), giant.FROM.tolist(), giant.INTO.tolist(), np.asarray(giant.SKULL).tolist()],
        'eye': giant.EYE.tolist(), 'gaze': giant.GAZE.tolist(), 'hinge': giant.HINGE.tolist(),
        'lamps': [[*np.round(np.asarray(at, float), 2).tolist(), size] for at, size, _ in lamps()],
        'way': [[round(float(v), 3) for v in polar(way(t)[0], t, way(t)[1])] for t in np.arange(50, END + 0.1, 4)],
    }


def main(fast=False):
    import json
    import os
    import santuario_giant as giant
    began = time.time()
    parts, outer, inner = within(fast)
    parts['floors'] = floors()
    big = giant.near(outer)
    dark = Dark([parts[k] for k in ('wall', 'deck', 'ribs', 'cups', 'nests', 'kerbs')] + [big[k] for k in ('blades', 'cliff', 'flank', 'neck', 'oar', 'head')], 0.62)
    for piece in parts.values():
        dark.shade(piece, 11, 30, 0.25, 1.15)
    light(parts, dark, lamps())
    print('salao', {k: len(v.tris) for k, v in parts.items()}, sum(len(v.tris) for v in parts.values()), round(time.time() - began, 1), flush=True)
    skies = Dark([parts['wall']] + [big[k] for k in ('blades', 'cliff', 'flank', 'neck', 'oar')], 0.8)
    for name, piece in big.items():
        own = piece.shade.copy()
        (dark if name in ('head', 'neck') else skies).shade(piece, 13, 26, 0.32, 0.95)
        piece.shade = np.clip(piece.shade * own, 0.15, 1)
    far = giant.distant(big)
    skies.shade(far, 13, 26, 0.45, 0.8)
    print('bicho', {k: len(v.tris) for k, v in big.items()}, sum(len(v.tris) for v in big.values()), 'longe', len(far.tris), round(time.time() - began, 1), flush=True)
    save('giant', [('near', merged(list(big.values())), {}), ('far', far, {})], {})
    save('hall', [('near', merged(list(parts.values())), {}), ('basket', hall.basket(), {})], {})
    save('water', [('near', waters(), {})], {})
    inside, outside, head, jaw = solids(parts, inner, outer)
    with open(os.path.join(ROOT, 'blender', 'out', 'santuario', 'plan.json'), 'w') as f:
        json.dump({'meta': meta(), 'solids': {'inside': packed(inside), 'outside': packed(outside), 'head': packed(head), 'jaw': packed(jaw)}}, f)
    print('pronto', round(time.time() - began, 1), flush=True)


if __name__ == '__main__':
    main('fast' in sys.argv)
