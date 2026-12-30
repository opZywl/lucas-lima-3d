import json
import math
import os
import subprocess
import sys
import time

import numpy as np
from scipy.spatial import Delaunay, cKDTree

import lair_sculpt as s
from lair_build import OUT, cavern, cheeks, crust, ground, paint, slim, store, zones
from lair_loot import loot
from lair_nest import BED, bow, dish, masts, nest, sheets
from lair_shape import knob, rod
from santuario_clay import ROOT, Dark, Piece, blend, facets, frames, grid, linear, merged, tube, unit

FIELDS = ('cold', 'warm', 'scar', 'self')
FLOOR = s.FLOOR
MOON = np.array((0.15, 0.205, 1.0)) / np.linalg.norm((0.15, 0.205, 1.0))
LANTERN = np.array((4.8, 88.6, -23.0))
RIBS = [(13.5, 1, 1), (5.5, 1, 1), (-3.5, 1, 0.62), (-12.5, 1, 1), (-20.0, 0.72, 1)]
CLUSTERS = [((-16.6, FLOOR, -15.0), 1.2, 1), ((13.4, FLOOR, -19.4), 1.5, 2), ((-10.6, FLOOR, -22.8), 1.15, 3), ((19.0, FLOOR, 13.6), 0.8, 4), ((-20.0, FLOOR, 4.4), 0.85, 5)]
IRON = ('anchor', 'tyre', 'buoy')
BURNS = [((4.6, 16.4), 5.2, 4), ((-6.8, 21.0), 3.6, 6)]


def neighbour():
    raw = open(os.path.join(OUT, 'near.mesh'), 'rb').read()
    count, faces = np.frombuffer(raw, '<u4', 2)
    p = np.frombuffer(raw, '<f4', count * 3, 8).reshape(-1, 3).astype(float)
    shade = np.frombuffer(raw, '<f4', count, 8 + count * 36)
    lamp = np.frombuffer(raw, '<f4', count * 4, 8 + count * 40).reshape(-1, 4)[:, 2]
    tris = np.frombuffer(raw, '<u4', faces * 3, 8 + count * 56).reshape(-1, 3).astype(int)[:-36]
    return p, tris, shade, lamp


def doorstep(base):
    p, _, shade, lamp = neighbour()
    own = (np.abs(p[:, 1] - FLOOR) < 0.3) & (p[:, 2] > 23) & (p[:, 2] < 36) & (np.abs(p[:, 0]) < 22)
    far, at = cKDTree(p[own][:, [0, 2]]).query(base.points[:, [0, 2]], 4)
    even = lambda value: (value[own][at] / (far + 0.3)).sum(1) / (1 / (far + 0.3)).sum(1)
    k = s.smooth(15.0, 24.0, base.points[:, 2])
    base.shade = base.shade * (1 - k) + even(shade) * k
    base.set('cold', base.get('cold') * (1 - k) + 0.42 * even(lamp) * k)
    return base


def floor(walls):
    dice = np.random.default_rng(5)
    gap = 1.15
    u, v = np.meshgrid(np.arange(-24, 24.1, gap), np.arange(-29, 26.1, gap))
    u = u + (np.arange(u.shape[0])[:, None] % 2) * gap / 2
    spots = np.stack([u.ravel(), v.ravel()], 1) + dice.uniform(-0.32, 0.32, (u.size, 2)) * 0.8
    line = np.arange(-24, 24.1, gap)
    edge = np.stack([line, np.full(len(line), 26.4)], 1)
    spots = np.vstack([spots[spots[:, 1] < 25.6], edge])
    inside = np.maximum(s.cave(spots[:, 0], np.full(len(spots), 84.5), spots[:, 1]) - 1.8, -99) < 0
    inside |= (np.abs(spots[:, 0]) < 19.5) & (spots[:, 1] > 6)
    spots = spots[inside]
    tris = Delaunay(spots).simplices
    corner = spots[tris]
    long = np.max([np.linalg.norm(corner[:, i] - corner[:, (i + 1) % 3], axis=1) for i in range(3)], axis=0)
    tris = tris[long < 5]
    points = np.column_stack([spots[:, 0], np.full(len(spots), FLOOR - 0.03), spots[:, 1]])
    side = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    tris = np.where(side[:, 1:2] > 0, tris, tris[:, ::-1])
    piece = Piece(points, tris, np.tile((0, 1.0, 0), (len(points), 1)))
    piece.tone = charred(piece.points, ground(piece.points))
    return piece


def charred(points, tone):
    for (u, v), wide, seed in BURNS:
        x, z = points[:, 0] - u, points[:, 2] - v
        a = np.arctan2(x, z)
        star = wide * (0.72 + 0.20 * np.cos(a * 5 + seed) + 0.13 * np.cos(a * 11 + seed * 2.3))
        tone = blend(tone, linear('#090a20'), 0.94 * s.smooth(star, star * 0.62, np.hypot(x, z)))
    return tone


def walls(h):
    piece = crust(h)
    zone, seam = zones(piece)
    used = np.unique(piece.tris[zone == 2])
    cave, lock = piece.take(zone == 2), seam[used]
    x, y, z = cave.points[cave.tris].mean(1).T
    up = cave.normals[cave.tris].mean(1)[:, 1]
    flat = (np.abs(y - FLOOR) < 0.35) & (up > 0.8) & (z < 27)
    kept = np.unique(cave.tris[~flat])
    return cave.take(~flat), lock[kept]


def rock(piece):
    p, n = piece.points, piece.normals
    x, y, z = p.T
    bony = paint(piece.copy())
    cell = np.clip(s.rough(x, y, z, 6.4, 57, 1.0, 1.5) * 1.15, -1, 1)
    big = np.clip(s.rough(x, y, z, 15, 71, 1.0, 1.3), -1, 1)
    ice = blend(linear('#1b2c84'), linear('#5a95f4'), np.clip(0.42 + 0.46 * cell, 0, 1))
    stone = blend(linear('#1a1a4c'), linear('#3d4390'), np.clip(0.42 + 0.46 * cell, 0, 1))
    glass = s.smooth(-0.12, 0.2, big + 0.35 * s.smooth(-9, -24, z) - 0.30 * s.smooth(97, 104, y) + 0.05)
    tone = blend(stone, ice, glass)
    seam = s.smooth(1.4, 0.0, y - FLOOR)
    near = s.smooth(19, 12.5, np.hypot(x - BED[0], z - BED[1]))
    tone = blend(tone, linear('#14133a'), 0.75 * seam * near)
    pale = bony.get('bone') * s.smooth(-5, 0, z)
    tone = blend(tone, blend(linear('#b3bdf0'), linear('#f1eeff'), s.smooth(74, 126, y)), pale)
    burn = np.hypot((x + 6.4) / 6.2, (y - 91.5) / 6.6) + 0.16 * np.sin(np.arctan2(y - 91.5, x + 6.4) * 7)
    tone = blend(tone, linear('#0a0b24'), 0.9 * s.smooth(1.05, 0.62, burn) * s.smooth(-17, -20, z))
    piece.tone = tone * (1 - 0.42 * s.smooth(2, -18, z))[:, None]
    piece.set('cold', 0.08 * pale)
    return piece


TOPS = ([-24, -20, -12.5, -3.5, 5.5, 13.5, 20], [92.5, 98.0, 102.2, 103.8, 103.6, 101.6, 97.6])
PALE, DUSK = linear('#efeaff'), linear('#7a80cc')


def ribs():
    out, feet = [], []
    for i, (z, right, left) in enumerate(RIBS):
        high = np.interp(z, *TOPS) - 0.7 - FLOOR
        for side, full in ((1, right), (-1, left)):
            t = np.linspace(0, 1, 12)
            a = t * math.pi / 2 * 0.985
            y = FLOOR + high * np.sin(a) ** (2 / 2.4)
            lean = z - 1.7 * np.sin(t * math.pi) + (0.5 if side > 0 else -0.5)
            most = 17.4 if z > 8 else float(cavern(np.array(85.0), np.array(z), 1.35))
            wide = most * np.cos(a) ** (2 / 2.4)
            if z < 8:
                wide = np.minimum(wide, np.maximum(cavern(np.maximum(y, FLOOR + 0.5), lean, 0.7), 0.5))
            y[0] -= 0.7
            path = np.stack([side * wide, y, lean], 1)
            size = np.interp(t, [0, 0.08, 0.35, 0.7, 1], [1.45, 1.0, 0.94, 0.74, 0.42])
            k = t <= full + 1e-6
            b = np.arange(6) * math.tau / 6 + 0.3
            way, across, tall = frames(path[k], (0, 0, 1))
            rows = path[k][:, None] + across[:, None] * (np.cos(b) * 0.74)[None, :, None] * size[k][:, None, None] + tall[:, None] * (np.sin(b) * 1.12)[None, :, None] * size[k][:, None, None]
            if full < 1:
                rows[-1] += way[-1] * np.random.default_rng(i).uniform(-0.5, 1.1, 6)[:, None]
            points, tris = grid(rows, True, (False, full < 1))
            piece = Piece(points, tris)
            if piece.normals[6 * 3] @ (rows[3, 0] - path[k][3]) < 0:
                piece.flip()
            along = np.repeat(t[k], 6)
            along = np.concatenate([along, np.full(len(points) - len(along), t[k][-1])])
            groove = np.tile(np.cos(b * 2) * 0.5 + 0.5, k.sum())
            groove = np.concatenate([groove, np.zeros(len(points) - len(groove))])
            piece.tone = blend(blend(DUSK, PALE, s.smooth(0.0, 0.30, along)), linear('#a9aeea'), 0.45 * groove)
            out.append(piece)
            feet += [rows[0:3].reshape(-1, 3), rows[2:6].reshape(-1, 3)]
    for i, z in enumerate(np.linspace(17.0, -21.0, 11)):
        top = np.interp(z, *TOPS)
        k = 1.0 + 0.10 * math.sin(i * 1.7)
        tone = blend(DUSK, PALE, 0.72)
        out.append(knob((0, top - 0.35, z), (1.25 * k, 1.05 * k, 1.2 * k), 7, 4, tone))
        out.append(rod([(-2.5 * k, top + 0.1, z + 0.3), (0, top - 0.5, z), (2.5 * k, top + 0.1, z + 0.3)], [0.3, 0.55, 0.3], 5, tone, tone, up=(0, 0, 1), caps=(False, False)))
        out.append(rod([(0, top - 0.9, z), (0, top - 2.0 * k, z - 0.45), (0, top - 2.9 * k, z - 1.3)], [0.62, 0.42, 0.06], 5, PALE, PALE, up=(1, 0, 0), caps=(False, False), flat=0.7))
    return out, feet


def crystals():
    out, glow = [], []
    for (x, y, z), k, seed in CLUSTERS:
        dice = np.random.default_rng(seed)
        for j in range(6):
            a = dice.uniform(0, math.tau)
            lean = (0.14 + 0.5 * j / 6) * dice.uniform(0.7, 1.2)
            way = unit(np.array((math.cos(a) * lean, 1, math.sin(a) * lean)))
            tall = k * (4.4 - 0.52 * j) * dice.uniform(0.85, 1.1)
            r = k * (0.62 - 0.055 * j)
            foot = np.array((x, y - 0.4, z)) + np.array((math.cos(a), 0, math.sin(a))) * 0.62 * k * (j > 0) * (0.6 + 0.16 * j)
            b = np.arange(5) * math.tau / 5 + a
            side = unit(np.cross(way, (0.3, 0.1, 1)))
            up = np.cross(way, side)
            ring = lambda h, w: foot + way * h + (side[None] * np.cos(b)[:, None] + up[None] * np.sin(b)[:, None]) * w
            points, tris = grid(np.stack([ring(0, r * 0.78), ring(tall * 0.72, r), ring(tall, r * 0.08)]), True)
            piece = Piece(points, tris)
            if piece.normals[5] @ (points[5] - foot - way * tall * 0.72) < 0:
                piece.flip()
            piece = facets(piece, 30)
            along = np.clip((piece.points - foot) @ way / tall, 0, 1)
            violet = seed in (2, 4)
            piece.tone = blend(linear('#3d3fd8' if violet else '#1f6fe0'), linear('#e3d4ff' if violet else '#c6fbff'), along ** 1.3)
            piece.set('self', 0.05 + 0.36 * along ** 1.6)
            out.append(piece)
        glow.append((np.array((x, y + 2.2 * k, z)), 3.2 * k))
    return out, glow


def stuck(points, wall, tree, lift):
    out, ways = [], []
    middles = wall.points[wall.tris].mean(1)
    for p in points:
        best, spot, way = 1e9, p, np.array((0, 1.0, 0))
        for i in tree.query(p, 24)[1]:
            a, b, c = wall.points[wall.tris[i]]
            n = np.cross(b - a, c - a)
            long = np.linalg.norm(n)
            if long < 1e-6:
                continue
            n = n / long
            q = p - n * ((p - a) @ n)
            v0, v1, v2 = b - a, c - a, q - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
            den = d00 * d11 - d01 * d01
            v, w = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
            w0 = np.clip(np.array((1 - v - w, v, w)), 0, 1)
            w0 = w0 / w0.sum()
            q = a * w0[0] + b * w0[1] + c * w0[2]
            far = np.linalg.norm(p - q)
            if far < best:
                best, spot, way = far, q, n
        out.append(spot + way * lift)
        ways.append(way)
    return np.array(out), np.array(ways)


def eased(line, rounds=2):
    for _ in range(rounds):
        line = np.concatenate([line[:1], (line[:-2] + 2 * line[1:-1] + line[2:]) / 4, line[-1:]])
    return line


def stripe(path, wide, wall, tree, lift, step=0.8):
    path = np.asarray(path, float)
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    n = max(2, int(round(long[-1] / step)) + 1)
    t = np.linspace(0, long[-1], n)
    line = np.stack([np.interp(t, long, path[:, k]) for k in range(3)], 1)
    line, ways = stuck(line, wall, tree, lift)
    line, ways = eased(line), unit(eased(ways, 3))
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, ways))
    k = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(wide)), wide)
    left, _ = stuck(line + side * k[:, None] / 2, wall, tree, lift)
    right, _ = stuck(line - side * k[:, None] / 2, wall, tree, lift)
    return line, eased(left), eased(right), ways, k


def slit(path, wide, wall, tree, edge='#cfe0ff', deep='#1d3ba6', lift=0.24, own=0.0, step=0.7):
    line, left, right, ways, k = stripe(path, wide, wall, tree, lift, step)
    side = unit(left - right + 1e-9)
    brink = np.minimum(k * 0.55, 0.24)[:, None]
    rows = np.stack([left + side * brink - ways * 0.5, left + ways * 0.05, left - side * brink * 0.5, line - ways * 0.05, right + side * brink * 0.5, right + ways * 0.05, right - side * brink - ways * 0.5], 1)
    points, tris = grid(rows)
    piece = Piece(points, tris, np.repeat(ways, 7, 0))
    turn(piece, ways)
    rim, pit = linear(edge), linear(deep)
    piece.tone = np.tile(np.stack([blend(pit, rim, 0.12), blend(pit, rim, 0.3), pit * 0.7, pit * 0.85, pit * 1.2, rim, blend(pit, rim, 0.35)]), (len(line), 1))
    if own:
        piece.set('self', np.tile(np.array((0, 0.4, 1, 1, 1, 0.4, 0)) * own, len(line)))
    return piece


def turn(piece, ways):
    a, b, c = (piece.points[piece.tris[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    wrong = (face * piece.normals[piece.tris[:, 0]]).sum(1) < 0
    piece.tris[wrong] = piece.tris[wrong][:, ::-1]
    return piece


def bolt(root, way, wall, tree, seed, long, wide, depth=0):
    dice = np.random.default_rng(seed)
    root, way = np.asarray(root, float), unit(np.asarray(way, float))
    path, out = [root], []
    n = max(3, int(long / 1.5))
    for i in range(n):
        spot, normal = stuck([path[-1]], wall, tree, 0)
        side = unit(np.cross(normal[0], way))
        way = unit(way + side * dice.uniform(-0.75, 0.75) - normal[0] * (way @ normal[0]))
        path.append(path[-1] + way * long / n * dice.uniform(0.8, 1.2))
        if depth < 2 and 0 < i < n - 1 and dice.random() < (0.72 if depth == 0 else 0.35):
            turned = unit(way + side * dice.choice([-1, 1]) * dice.uniform(0.7, 1.2))
            out += bolt(path[-1], turned, wall, tree, int(dice.integers(1 << 30)), long * dice.uniform(0.32, 0.52), wide * 0.62, depth + 1)
    line, left, right, ways, k = stripe(path, [wide, wide * 0.8, wide * 0.5, 0.04], wall, tree, 0.16, 1.2)
    points, tris = grid(np.stack([left, right], 1))
    piece = Piece(points, tris, np.repeat(ways, 2, 0), '#7fd0ff')
    turn(piece, ways)
    piece.set('scar', np.ones(len(points)))
    return out + [piece]


CLAWS = [((-19.5, 94.0, -8.5), (0.1, -0.80, 0.62), (0, 0.5, 1), 9.0, 1.5), ((19.5, 93.5, -0.5), (0.1, -0.76, -0.66), (0, 0.5, -1), 8.4, 1.4), ((9.5, 95.6, -22.0), (-0.55, -0.85, 0.1), (1, -0.5, 0), 9.2, 1.55)]


def claws(wall, tree):
    out = []
    for (x, y, z), way, across, long, gap in CLAWS:
        way, across = unit(np.array(way, float)), unit(np.array(across, float))
        for j in range(4):
            k = long * (0.72, 1.0, 0.94, 0.66)[j]
            start = np.array((x, y, z)) + across * gap * (j - 1.5) - way * k * 0.42
            t = np.linspace(0, 1, 6)
            path = start + way * (t * k)[:, None] + across * (0.9 * np.sin(t * 2.2))[:, None]
            out.append(slit(path, [0.04, 0.42, 0.60, 0.50, 0.26, 0.02], wall, tree, step=1.35))
    return out


def scars(wall, tree, base):
    out = []
    for root, way, seed, long, wide in (((-6.5, 86.0, -25.5), (-0.1, 1, 0.1), 3, 14, 0.40), ((-3.6, 96.5, -23.0), (-0.75, -0.7, 0.1), 5, 11, 0.34), ((13.2, 88.0, -20.8), (0.2, 0.7, 0.6), 8, 11, 0.32), ((-20.0, 87.2, 1.0), (0, 0.8, -0.8), 14, 9, 0.28)):
        out += bolt(root, way, wall, tree, seed, long, wide)
    ground_ = cKDTree(base.points[base.tris].mean(1))
    for (u, v), wide, seed in BURNS:
        for k in range(4):
            a = seed + k * math.tau / 4 + 0.35 * math.sin(k * 2.1)
            out += bolt((u, FLOOR, v), (math.sin(a), 0, math.cos(a)), base, ground_, seed * 10 + k, wide * (1.15, 0.8, 1.0, 0.7)[k], 0.26)
    return out


def curtain(at, turn_, wide, tall, seed, lean=0.16):
    dice = np.random.default_rng(seed)
    n, m = 13, 5
    u = np.linspace(-1, 1, n)
    fold = np.abs(np.sin(u * 9.2 + dice.uniform(0, 3)))
    v = np.linspace(0, 1, m)
    c, w = math.cos(turn_), math.sin(turn_)
    rows = []
    for j, t in enumerate(v):
        out = 0.35 + (1.7 * (1 - t) ** 1.7 + 0.5) * (0.55 + 0.45 * fold) * (1 - u ** 2 * 0.55)
        x, z = u * wide / 2 * (1 + 0.18 * (1 - t)), out
        y = at[1] - 0.4 + tall * (t + 0.05 * np.sin(u * 5 + seed))
        rows.append(np.stack([at[0] + x * c + z * w, y, at[2] - x * w + z * c], 1))
    points, tris = grid(rows)
    piece = Piece(points, tris)
    if (piece.normals @ np.array((w, 0, c))).sum() < 0:
        piece.flip()
    high = np.repeat(v, n)
    piece.tone = blend(blend(linear('#1b49b8'), linear('#9fe6ff'), np.clip(np.tile(fold, m) ** 2 * 0.8 + 0.1, 0, 1)), linear('#25337f'), 0.75 * high)
    piece.set('self', 0.07 + 0.10 * np.tile(fold, m) ** 2 * (1 - high))
    return piece


def beam(dark, p, n):
    out = np.zeros(len(p))
    z = p[:, 2]
    near = (z < 27) & (n @ MOON > -0.25)
    side, up, _ = np.cross((0, 1, 0), MOON), (0, 1, 0), 0
    total = 0
    for a, b in ((0, 0), (0.030, 0.012), (-0.030, 0.012), (0.016, -0.018), (-0.016, -0.018)):
        way = unit(MOON + side * a + np.array(up) * b)
        free = np.ones(near.sum(), bool)
        start = p[near] + n[near] * dark.cell * 1.6
        for t in np.arange(0.4, 74, dark.cell * 0.9):
            free[free] &= ~dark.hit(start[free] + way * t)
            if not free.any():
                break
        total = total + free / 5
    out[near] = total
    r = np.hypot(p[:, 0] - BED[0], z - BED[1])
    focus = 0.36 + 0.62 * np.exp(-(r / 9.2) ** 4) + 0.10 * s.smooth(24, 8, z)
    return out * np.clip(0.52 + 0.62 * (n @ MOON), 0, 1.15) * focus * s.smooth(26.5, 17, z)


def lit(dark, piece, spots):
    p, n = piece.points, piece.normals
    def lamp(at, reach, wrap, seen=True):
        way = np.asarray(at, float) - p
        far = np.linalg.norm(way, axis=1)
        facing = np.clip((n * way).sum(1) / np.maximum(far, 1e-6) * (1 - wrap) + wrap, 0, 1)
        out = facing / (1 + (far / reach) ** 2)
        if seen:
            near = far < reach * 6
            if near.any():
                out[near] *= dark.sees(p[near], n[near], at)
        return out
    cold = 1.0 * beam(dark, p, n)
    cold += 0.55 * sum(lamp((x, 90.5, 27.5), 9.5, 0.25) for x in (-9, 0, 9)) / 3
    cold += 0.16 * lamp((0, 90.0, -4.5), 7.5, 0.2, False)
    cold += sum(0.30 * lamp(at, reach, 0.35, False) for at, reach in spots)
    piece.set('cold', np.clip(np.maximum(cold, piece.get('cold')) + 0.022, 0, 1))
    piece.set('warm', np.clip(np.maximum(0.75 * lamp(LANTERN, 3.0, 0.3), piece.get('warm')), 0, 1))
    piece.shade = piece.shade * (1 - 0.45 * s.smooth(0, -19, p[:, 2]))
    return piece


def main(h):
    t = time.time()
    wall, lock = walls(h)
    side = cheeks()
    lock = np.concatenate([lock, np.zeros(len(side.points), bool)])
    wall = rock(merged([wall, side]))
    base = floor(wall)
    arches, feet = ribs()
    gems, spots = crystals()
    ice = [curtain((10.6, FLOOR, -23.4), -0.62, 7, 11, 9), curtain((-19.0, FLOOR, -8.6), 1.45, 7, 9.5, 5)]
    boat = bow()
    cloths = sheets()
    cloths[0] = slim(cloths[0], 380, 90, bend=0.3, dye=2.0, fields=FIELDS)
    bed = nest() + masts() + boat + cloths
    things, bodies = loot()
    solid = merged([wall, base, *arches, *bed, *things, *ice, *gems])
    p, tris, _, _ = neighbour()
    near = p[tris].mean(1)
    jaw = Piece(p, tris[(near[:, 2] > 4) & (near[:, 2] < 66) & (near[:, 1] < 112) & (np.abs(near[:, 0]) < 40)], np.zeros_like(p))
    dark = Dark([solid, jaw], 0.45)
    print('formas', {'parede': len(wall.tris), 'chao': len(base.tris), 'costelas': sum(len(p.tris) for p in arches), 'ninho': sum(len(p.tris) for p in bed), 'coisas': sum(len(p.tris) for p in things), 'gelo': sum(len(p.tris) for p in ice), 'cristais': sum(len(p.tris) for p in gems)}, round(time.time() - t, 1), flush=True)
    dark.shade(wall, 9, 18, 0.25, 1.0)
    lit(dark, wall, spots)
    wall = slim(wall, 2320, 90, bend=0.9, dye=1.6, lock=lock, fields=FIELDS)
    tree = cKDTree(wall.points[wall.tris].mean(1))
    marks = claws(wall, tree)
    bolts = scars(wall, tree, base)
    ends = np.concatenate([one.points for one in bolts])
    for piece in (wall, base):
        away = cKDTree(ends).query(piece.points)[0]
        piece.set('scar', 0.42 * np.exp(-(away / 1.3) ** 2))
    dark.shade(base, 7, 18, 0.25, 0.9)
    doorstep(lit(dark, base, spots))
    base = slim(base, 1040, 90, bend=0.2, dye=3.0, fields=FIELDS)
    rest = merged([*arches, *bed, *things, *ice, *gems, *marks])
    dark.shade(rest, 4.5, 16, 0.3, 0.95)
    lit(dark, rest, spots)
    every = merged([wall, base, rest, *bolts])
    store('den', every, FIELDS)
    if 'all' not in sys.argv:
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'lair.seen.mjs'), *(os.path.join(OUT, f'{one}.mesh') for one in ('den', 'near'))], check=True)
    with open(os.path.join(OUT, 'den.json'), 'w') as f:
        low = lambda piece, top: piece.points[piece.points[:, 1] < top]
        stones = feet + [low(merged(gems[k:k + 6]), FLOOR + 5) for k in range(0, len(gems), 6)] + [low(one, FLOOR + 5) for one in ice]
        bowl = dish()
        json.dump({
            'stone': [np.asarray(one).round(3).tolist() for one in stones],
            'wood': [bodies[name] for name in bodies if name not in IRON] + [low(boat[0], FLOOR + 8).round(3).tolist()],
            'metal': [bodies[name] for name in IRON],
            'dish': [bowl.points.round(3).tolist(), bowl.tris.tolist()]
        }, f)
    print('caverna', len(every.tris), 'cicatriz', sum(len(p.tris) for p in bolts), 'garras', sum(len(p.tris) for p in marks), round(time.time() - t, 1), flush=True)


if __name__ == '__main__':
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 1.1)
