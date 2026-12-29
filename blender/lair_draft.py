import math
import os
import sys
import time

import numpy as np

import lair_sculpt as s
from santuario_clay import ROOT, Dark, blend, linear, merged, simplify, tube, unit

OUT = os.path.join(ROOT, 'blender', 'out', 'lair')


def store(name, piece):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f'{name}.mesh'), 'wb') as f:
        f.write(np.array([len(piece.points), len(piece.tris)], '<u4').tobytes())
        for value in (piece.points, piece.normals, piece.tone, piece.shade[:, None], piece.glow):
            f.write(np.asarray(value, '<f4').tobytes())
        f.write(np.asarray(piece.tris, '<u4').tobytes())


def calm(piece, value, rounds):
    edge = np.concatenate([piece.tris[:, [i, (i + 1) % 3]] for i in range(3)])
    edge = np.concatenate([edge, edge[:, ::-1]])
    many = np.maximum(np.bincount(edge[:, 0], minlength=len(value)), 1)
    for _ in range(rounds):
        value = value * 0.35 + 0.65 * np.bincount(edge[:, 0], value[edge[:, 1]], len(value)) / many
    return value


def paint(piece):
    p, n = piece.points, piece.normals
    level = calm(piece, n[:, 1], 4)
    x, y, z = p.T
    ax = np.abs(x)
    bone = np.minimum(np.minimum(s.skull(x, y, z), s.ramus(x, y, z)), s.mandible(x, y, z) + 0.4)
    spike = s.horns(x, y, z)
    rock = np.minimum(np.minimum(s.base(x, y, z), s.pillar(x, y, z)), spike)
    pale = s.smooth(1.1, -0.5, bone - rock)
    grain = np.sin(x * 0.21 + y * 0.13) * np.sin(z * 0.19 - y * 0.09)
    tint = blend(linear('#2c2b5e'), linear('#454f9c'), np.clip(0.45 + 0.55 * grain, 0, 1))
    bony = blend(linear('#86a9ee'), linear('#cbe1ff'), np.clip(s.smooth(92, 146, y) + 0.12 * grain, 0, 1))
    tone = blend(tint, bony, pale)
    horn = s.smooth(1.0, -0.4, spike - np.minimum(s.base(x, y, z), bone))
    reach = s.smooth(38, 60, ax + 0.5 * np.maximum(y - 168, 0))
    tone = blend(tone, blend(linear('#2a2858'), linear('#a9c6f6'), reach ** 1.4), horn)
    u, v = s.spun(ax, y - s.LIFT, (14.6, 114.2), 0.22)
    eye = s.super_(u / 9.8, v / 8.6, 2.5)
    hole = s.smooth(1.14, 0.98, eye) * s.smooth(29.0, 21.5, z) * (z > 2)
    hole = np.maximum(hole, s.smooth(0.9, -0.2, s.nose(x, y - s.LIFT, z)) * s.smooth(33.0, 28.0, z) * (z > 10))
    hole = np.maximum(hole, s.smooth(1.4, 0.2, s.broken(x, y, z)) * (bone > -9) * 0.72)
    for path, wide in s.CRACKS:
        hole = np.maximum(hole, s.smooth(0.7, -0.2, s.rope(x, y, z, path, np.linspace(wide, wide * 0.42, len(path)))) * 0.9)
    inside = (s.cave(x, y, z) < 2.0) | ((ax < 17) & (y < 99) & (z < 29) & (z > 0) & (y > 83))
    hole = np.where(inside, 1.0, hole)
    tone = blend(tone, linear('#15123a'), hole)
    need = np.interp(y, [50, 110, 160, 190], [0.60, 0.64, 0.58, 0.46])
    snow = s.smooth(need - 0.04, need + 0.05, level + 0.04 * grain) * (1 - s.smooth(0.25, 0.7, hole)) * ~inside
    tone = blend(tone, linear('#f6f9ff'), snow)
    piece.tone = tone
    piece.glow = linear('#7ff6ff') * ((s.smooth(1.05, 0.2, eye) ** 1.2) * s.smooth(24.0, 11.0, z) * (z > 2) * (y > 100))[:, None] * 2.4
    return piece


def tooth(at, way, wide, thick, long, bend=0.0, turn=0.0, snap=0.16):
    at, way = np.asarray(at, float), unit(np.asarray(way, float))
    side = np.array((math.cos(turn), 0, math.sin(turn)))
    side = unit(side - way * (side @ way))
    t = np.array([0, 0.3, 0.62, 0.86, 1.0])
    path = at + way * (t * long)[:, None] + side * (bend * t * t)[:, None]
    slim = np.interp(t, [0, 0.3, 0.62, 0.86, 1], [0.92, 1.0, 0.8, 0.5 + snap * 0.4, snap])
    size = np.stack([wide / 2 * slim, thick / 2 * np.clip(slim * 1.05, 0, 1)], 1)
    piece = tube(path, size, 7, up=np.cross(way, side), power=3.2)
    along = np.clip((piece.points - at) @ way / long, 0, 1)
    piece.tone = blend(linear('#6f98ea'), linear('#e6f3ff'), along ** 0.8)
    return piece


UPPER = [(10.4, 3.7, 0.12), (7.0, 3.6, 0.2), (6.0, 3.9, 0.34), (7.2, 4.1, 0.14), (3.0, 4.3, 0.6), (6.6, 4.2, 0.2), (5.0, 3.9, 0.4), (8.2, 3.7, 0.14), (11.0, 3.8, 0.1)]
LOWER = {-1: [(5.8, 0.3), (8.2, 0.12), (3.6, 0.6), (7.0, 0.16)], 1: [(7.6, 0.14), (3.2, 0.62), (8.6, 0.12), (5.0, 0.4)]}


def teeth():
    out = []
    dice = np.random.default_rng(5)
    for i, (long, wide, snap) in enumerate(UPPER):
        a = -1.2 + 2.4 * i / (len(UPPER) - 1)
        x, z = 16.6 * math.sin(a) / math.sin(1.2), 11.5 + 19.6 * math.cos(a)
        out.append(tooth((x, 96.4 + s.LIFT, z), (dice.uniform(-0.05, 0.05), -1, 0.05), wide, 3.6, long, 0, -a * 0.8, snap))
    for side, list_ in LOWER.items():
        for i, (long, snap) in enumerate(list_):
            a = (0.55, 0.86, 1.2, 1.56)[i]
            x, z = side * 20.4 * math.sin(a) ** 0.8, 24 + 34.0 * math.cos(a) ** 0.85
            out.append(tooth((x, 82.4, z), (side * 0.14, 1, 0.1), 4.3, 3.7, long + 1.6, side * 0.3, -side * a * 0.8, snap))
    return merged(out)


def main(h):
    t = time.time()
    g, values = s.field(h)
    print('campo', values.shape, round(time.time() - t, 1), flush=True)
    piece = s.surface(g, values)
    print('casca', len(piece.tris), round(time.time() - t, 1), flush=True)
    paint(piece)
    dark = Dark([piece], 1.3)
    dark.shade(piece, 18, 18, 0.2, 1.1)
    bite = teeth()
    dark.shade(bite, 10, 14, 0.4, 0.8)
    store('draft', merged([piece, bite]))
    print('pronto', round(time.time() - t, 1), flush=True)


if __name__ == '__main__':
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 1.6)
