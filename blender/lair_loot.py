import math

import numpy as np

import lair_sculpt as s
from lair_nest import HOOK, basis_of, torn
from lair_shape import TAU, banded, basis, box, cloth, crisp, facing, hull, ink, joined, knob, lathe, outer, plate, ring, rod, turned
from santuario_clay import Piece, blend, grid, linear, merged, unit

FLOOR = s.FLOOR
WHITE, RED, INK, GOLD, IRON = '#f6f2ff', '#e2383f', '#17142c', '#ffc23d', '#2a2644'


def settled(piece, at, matrix=None):
    if matrix is not None:
        piece.turn(matrix)
    return piece.move(at[0], FLOOR + at[1], at[2])


def streetlamp():
    out = [lathe([(0.62, -0.4), (0.62, 0.3), (0.34, 0.55), (0.2, 0.9)], 7, tones=IRON)]
    out.append(rod([(0, 0.7, 0), (0, 4.6, 0)], [0.17, 0.13], 6, IRON, IRON))
    out.append(rod([(0, 4.4, 0), (-0.1, 5.3, 0), (-0.6, 5.85, 0), (-1.25, 5.8, 0), (-1.55, 5.35, 0)], [0.13, 0.12, 0.11, 0.1, 0.08], 5, IRON, IRON, up=(0, 0, 1)))
    glass = lathe([(0.27, -0.95), (0.46, -0.6), (0.47, -0.3), (0.38, -0.02)], 7, at=(-1.55, 5.2, 0), tones='#ffe3a6')
    glass.set('self', np.ones(len(glass.points)))
    hat = lathe([(0.0, 0.62), (0.16, 0.42), (0.42, 0.2), (0.72, -0.06), (0.4, -0.08)], 7, at=(-1.55, 5.3, 0), tones=RED)
    foot = lathe([(0.3, -0.93), (0.36, -1.02), (0.0, -1.14)], 7, at=(-1.55, 5.2, 0), tones=IRON)
    return merged(out + [glass, hat, foot])


def duck():
    out = [ring((0, 0.75, 0), 1.45, 0.75, turned(0, math.pi / 2), 11, 6, '#ffc61a')]
    out.append(rod([(0, 1.0, 1.45), (0, 1.9, 1.62), (0, 2.5, 1.5)], [0.62, 0.42, 0.5], 7, '#ffc61a', '#ffc61a', caps=(False, False), up=(0, 0, 1)))
    out.append(knob((0, 2.9, 1.62), (0.86, 0.8, 0.88), 8, 5, '#ffd02e'))
    beak = rod([(0, 2.78, 2.25), (0, 2.72, 2.75), (0, 2.74, 3.08)], [0.46, 0.42, 0.2], 6, '#ff7a1f', '#ff7a1f', flat=0.42)
    out.append(beak)
    for q in (-1, 1):
        out.append(knob((q * 0.5, 3.14, 2.2), 0.19, 6, 3, INK))
        out.append(knob((q * 0.53, 3.2, 2.34), 0.07, 4, 2, WHITE))
    out.append(rod([(0, 1.0, -1.7), (0, 1.55, -2.35)], [0.45, 0.06], 5, '#ffc61a', '#ffc61a', caps=(False, False)))
    return merged(out)


def horse():
    coat, mane = '#f4eefc', '#e85f9c'
    out = [rod([(0, 0, -1.25), (0, 0.1, -0.9), (0, 0.02, 0.0), (0, 0.16, 0.85), (0, 0.42, 1.25)], [0.36, 0.66, 0.6, 0.66, 0.36], 8, coat, coat, flat=1.08)]
    out.append(rod([(0, 0.25, 0.95), (0, 1.0, 1.42), (0, 1.62, 1.55)], [0.56, 0.38, 0.32], 7, coat, coat, up=(0, 0, 1)))
    out.append(rod([(0, 1.62, 1.35), (0, 1.52, 1.95), (0, 1.22, 2.45)], [0.36, 0.33, 0.21], 6, coat, '#c9b8d8', up=(0, 0, 1)))
    for q in (-1, 1):
        out.append(rod([(q * 0.17, 1.86, 1.42), (q * 0.2, 2.22, 1.42)], [0.13, 0.02], 4, coat, coat, caps=(False, False)))
        out.append(knob((q * 0.31, 1.62, 1.72), 0.085, 5, 3, INK))
    legs = [((0.34, -0.3, 0.8), (0.36, -0.75, 1.5), (0.36, -1.45, 1.35)), ((-0.34, -0.3, 0.8), (-0.36, -0.95, 1.2), (-0.36, -1.3, 0.72)), ((0.34, -0.25, -0.85), (0.36, -0.9, -0.75), (0.36, -1.55, -1.25)), ((-0.34, -0.25, -0.85), (-0.36, -0.8, -1.25), (-0.36, -1.4, -1.75))]
    for path in legs:
        out.append(rod(path, [0.27, 0.17, 0.14], 5, coat, coat, caps=(False, False), up=(1, 0, 0)))
        end, last = np.array(path[2]), unit(np.array(path[2]) - np.array(path[1]))
        out.append(rod([end - last * 0.05, end + last * 0.24], [0.15, 0.2], 5, '#3f7bd8', '#3f7bd8', up=(1, 0, 0)))
    crest = np.array([(0, 2.0, 1.75), (0, 2.12, 1.3), (0, 1.72, 1.05), (0, 1.25, 0.86), (0, 0.85, 0.62)])
    tip = np.array([(0, 2.35, 1.72), (0, 2.42, 1.02), (0, 1.8, 0.62), (0, 1.3, 0.38), (0, 0.72, 0.36)])
    for q in (-1, 1):
        out.append(facing(Piece(*grid(np.stack([crest + (q * 0.14, 0, 0), tip], 1)), None, ink(mane)), (q, 0, 0)))
    out.append(rod([(0, 0.3, -1.3), (0, 0.5, -1.8), (0, 0.0, -2.2), (0, -0.6, -2.15)], [0.16, 0.26, 0.24, 0.05], 5, mane, mane, up=(1, 0, 0)))
    saddle = lathe([(0.67, -0.42), (0.75, -0.36), (0.75, 0.36), (0.67, 0.42)], 9, turned(0, math.pi / 2), (0, 0.06, 0.05), '#3f7bd8')
    out.append(saddle)
    out.append(lathe([(0.77, -0.1), (0.77, 0.1)], 9, turned(0, math.pi / 2), (0, 0.06, 0.05), GOLD))
    out.append(banded((0, -2.9, 0), (0, 3.4, 0), 0.10, 0.10, [GOLD, '#fff0c0'], 7, 5, seed=1))
    out.append(knob((0, 3.55, 0), 0.24, 6, 4, GOLD))
    return merged(out)


def anchor():
    iron = '#565b86'
    out = [rod([(0, 0.0, 0), (0, 4.9, 0)], [0.34, 0.25], 6, iron, iron)]
    out.append(rod([(-1.7, 4.2, 0), (0, 4.2, 0), (1.7, 4.2, 0)], [0.16, 0.28, 0.16], 6, '#8c6250', '#c99a68', up=(0, 0, 1)))
    out.append(ring((0, 5.4, 0), 0.5, 0.13, None, 8, 4, iron))
    a = np.linspace(-1.12, 1.12, 9)
    arc = np.stack([np.sin(a) * 2.3, 2.25 - np.cos(a) * 2.35, np.zeros(9)], 1)
    out.append(rod(arc, [0.2, 0.3, 0.38, 0.3, 0.2], 6, iron, iron, up=(0, 0, 1)))
    for q in (-1, 1):
        tip = arc[0 if q < 0 else -1]
        out.append(plate([(0, 0.95), (0.62, -0.12), (0.0, -0.5), (-0.62, -0.12)], 0.22, turned(q * math.pi / 2, 0, 0) @ turned(0, -0.18), tip + (q * -0.05, 0.1, 0), iron, iron, iron))
    return merged(out)


def chain(path, size=0.42):
    path = np.asarray(path, float)
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    count = int(long[-1] / (size * 1.7))
    out = []
    for i in range(count):
        t = (i + 0.5) / count * long[-1]
        at = np.array([np.interp(t, long, path[:, k]) for k in range(3)])
        way = unit(np.array([np.interp(min(t + 0.2, long[-1]), long, path[:, k]) - np.interp(max(t - 0.2, 0), long, path[:, k]) for k in range(3)]))
        side, tall, _ = basis(way)
        flat = side if i % 2 else tall
        matrix = np.stack([np.cross(flat, way), way, flat], 1)
        out.append(ring(at, size * 0.62, size * 0.2, matrix, 6, 3, '#565b86', 1.5))
    return merged(out)


def tyre():
    n = 16
    profile = [(1.05, -0.62), (1.62, -0.72), (1.98, -0.5), (1.98, 0.5), (1.62, 0.72), (1.05, 0.62)]
    piece = lathe(profile, n, tones=['#3a3653', '#2c2843', '#3f3b5c', '#2c2843', '#3a3653'])
    p = piece.points
    a = np.arctan2(p[:, 2], p[:, 0])
    r = np.hypot(p[:, 0], p[:, 2])
    for spot, wide in ((1.35, 0.42), (2.05, 0.34)):
        bite = np.exp(-((a - spot) / wide) ** 2) * (r > 1.5)
        k = 1 - 0.42 * bite
        p[:, 0] *= k
        p[:, 2] *= k
    hub = lathe([(0.0, -0.35), (1.08, -0.5), (1.08, 0.5), (0.0, 0.35)], 8, tones=[GOLD, '#b9801f', GOLD])
    return merged([Piece(p, piece.tris, None, piece.tone), hub])


def buoy():
    out = [lathe([(0.0, 0.0), (1.35, 0.1), (1.5, 0.75)], 8, tones=[RED, RED])]
    levels = [(1.2, 0.8), (0.98, 1.65), (0.76, 2.5), (0.55, 3.3)]
    out.append(lathe([(1.5, 0.75), (1.2, 0.8)], 8, tones=RED))
    for k in range(3):
        out.append(lathe(levels[k:k + 2], 8, tones=[WHITE, RED, WHITE][k]))
    out.append(lathe([(0.55, 3.3), (0.66, 3.42), (0.0, 3.5)], 8, tones=[RED, RED]))
    lamp = lathe([(0.28, 3.45), (0.3, 3.9), (0.0, 4.15)], 6, tones='#9ff5d0')
    lamp.set('self', np.full(len(lamp.points), 0.55))
    return merged(out + [lamp])


def sleigh():
    side = [(-1.9, 0.55), (-1.75, 1.75), (-1.35, 2.05), (-1.05, 1.75), (-0.7, 1.05), (0.35, 0.95), (0.95, 1.2), (1.3, 1.95), (1.75, 2.15), (2.0, 1.75), (1.75, 1.3), (1.6, 0.6), (1.0, 0.35), (-1.3, 0.3)]
    out = []
    for q in (-1, 1):
        out.append(plate(side, 0.16, turned(math.pi / 2), (q * 0.95, 0, 0), RED, RED, GOLD))
    floor_ = [(-1.6, 0.45), (-0.7, 0.42), (0.6, 0.45), (1.45, 0.7), (1.6, 1.35)]
    rows = np.array([[(-0.95, y, -x), (0.95, y, -x)] for x, y in floor_])
    out.append(cloth(rows, '#8c3a30'))
    back = [(-1.7, 0.5), (-1.5, 1.8), (-1.3, 1.95)]
    out.append(cloth(np.array([[(-0.95, y, -x), (0.95, y, -x)] for x, y in back]), '#ffe9c8'))
    for q in (-1, 1):
        curve = [(q * 0.85, -0.1, 2.1), (q * 0.85, -0.12, 0.2), (q * 0.85, -0.12, -1.9), (q * 0.85, 0.25, -2.5), (q * 0.85, 0.8, -2.55), (q * 0.85, 0.95, -2.2)]
        out.append(rod(curve, [0.09, 0.09], 4, GOLD, GOLD, up=(1, 0, 0)))
        for z in (-1.2, 1.0):
            out.append(rod([(q * 0.85, -0.1, z), (q * 0.9, 0.5, z)], [0.07, 0.07], 4, GOLD, GOLD, caps=(False, False)))
    return merged(out)


DRAGON = [(-0.98, -0.42), (-0.72, -0.2), (-0.4, -0.26), (-0.12, -0.1), (-0.3, 0.32), (-0.62, 0.56), (-0.2, 0.52), (0.06, 0.62), (0.22, 0.12), (0.42, 0.2), (0.5, 0.46), (0.62, 0.36), (0.94, 0.3), (0.98, 0.16), (0.66, 0.12), (0.52, -0.14), (0.3, -0.3), (0.34, -0.56), (0.18, -0.56), (0.1, -0.36), (-0.14, -0.38), (-0.2, -0.58), (-0.36, -0.56), (-0.42, -0.42), (-0.7, -0.38)]


def warning():
    corner = lambda x, y, r: [(x + math.cos(q) * r, y + math.sin(q) * r) for q in np.linspace(0, TAU, 4)[:-1]]
    def shape(k):
        out = []
        for q in range(3):
            a = math.pi / 2 + q * TAU / 3
            for d in (-0.22, 0, 0.22):
                out.append((math.cos(a) * 1.62 * k + math.cos(a + d * 4) * 0.2, math.sin(a) * 1.62 * k + math.sin(a + d * 4) * 0.2))
        return out
    out = [rod([(0, -0.5, 0), (0, 3.4, 0)], [0.11, 0.11], 5, '#b9bedf', '#b9bedf')]
    big = shape(1.0)
    k = 1
    bite = [(1.52, -0.62), (1.18, -0.42), (1.12, -0.72), (0.82, -0.72), (0.9, -1.02)]
    big = big[:6] + [(0.72, -1.01), (0.86, -0.74), (1.12, -0.74), (1.14, -0.46), (1.34, -0.38)]
    out.append(plate(big, 0.12, np.eye(3), (0, 4.3, 0.16), RED, '#8f94b8', '#b9bedf'))
    inner = [(x * 0.70, y * 0.70 - 0.02) for x, y in shape(1.0)]
    out.append(plate(inner[:6] + [(0.62, -0.72), (0.66, -0.52), (0.88, -0.46)], 0.02, np.eye(3), (0, 4.3, 0.24), '#fff3c4'))
    out.append(plate([(x * 0.62, y * 0.62 - 0.16) for x, y in DRAGON], 0.02, np.eye(3), (0, 4.3, 0.27), INK))
    return merged(out)


def toothbrush():
    out = [rod([(0, 0, 0), (0, 3.2, 0), (0, 6.0, 0)], [0.34, 0.26, 0.17], 6, '#27b7c9', '#27b7c9', flat=0.6, up=(1, 0, 0))]
    out.append(rod([(0, 1.0, 0.0), (0, 2.6, 0.0)], [0.36, 0.33], 6, WHITE, WHITE, flat=0.62, up=(1, 0, 0), caps=(False, False)))
    out.append(box((0, 7.15, 0), (0.42, 1.25, 0.16), None, '#27b7c9'))
    for i in range(5):
        for q in (-1, 1):
            y = 6.15 + i * 0.5
            tone = [WHITE, '#9fe3ff'][(i + (q > 0)) % 2]
            out.append(rod([(q * 0.2, y, 0.12), (q * 0.23 + 0.03 * i % 2, y, 0.98)], [0.21, 0.26], 5, tone, tone, caps=(False, True)))
    out.append(rod([(0, 6.0, 1.08), (0.06, 6.7, 1.24), (-0.05, 7.4, 1.2), (0.04, 8.1, 1.24), (0, 8.5, 1.5)], [0.26, 0.4, 0.34, 0.36, 0.04], 6, '#ff5d73', '#ff5d73', up=(0, 0, 1)))
    out.append(rod([(0.12, 6.1, 1.24), (-0.1, 6.8, 1.46), (0.12, 7.5, 1.42), (-0.02, 8.15, 1.46)], [0.16, 0.22, 0.2, 0.1], 5, WHITE, WHITE, up=(0, 0, 1)))
    return merged(out)


def mug():
    out = [lathe([(0.0, 0.05), (1.02, 0.05), (1.18, 0.75), (1.18, 1.35), (1.04, 2.1), (0.9, 2.1)], 9, tones=['#6b4a44', '#94624a', '#a06d4a', '#94624a', '#c9a36b'])]
    out.append(lathe([(0.9, 2.1), (0.86, 1.6)], 9, tones='#4a3140'))
    pool = lathe([(0.86, 1.6), (0.0, 1.6)], 9, tones='#56d6e6')
    out.append(facing(pool, (0, 1, 0)))
    for y in (0.62, 1.5):
        out.append(lathe([(1.18, y - 0.12), (1.23, y), (1.18, y + 0.12)], 9, tones='#8b90b6'))
    out.append(ring((1.5, 1.1, 0), 0.5, 0.12, None, 7, 4, '#8b90b6', 1.2, math.pi * 1.1, -math.pi * 0.55))
    return merged(out)


SHORTS = [(-0.75, 0.55), (0.75, 0.55), (0.98, -0.62), (0.2, -0.7), (0.0, -0.12), (-0.2, -0.7), (-0.98, -0.62)]
SUIT = [(-0.4, 1.0), (0.4, 1.0), (1.15, 0.55), (1.0, 0.2), (0.45, 0.42), (0.5, -0.4), (0.62, -1.7), (0.18, -1.7), (0.0, -0.6), (-0.18, -1.7), (-0.62, -1.7), (-0.5, -0.4), (-0.45, 0.42), (-1.0, 0.2), (-1.15, 0.55)]
SOCK = [(-0.26, 0.8), (0.26, 0.8), (0.28, -0.2), (0.85, -0.5), (0.8, -0.86), (0.0, -0.8), (-0.24, -0.45)]
HEART = [(0, -0.32), (-0.32, 0.02), (-0.27, 0.24), (-0.1, 0.27), (0, 0.13), (0.1, 0.27), (0.27, 0.24), (0.32, 0.02)]


def laundry(a, b):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, 9)
    sag = lambda q: a + (b - a) * q - np.array((0, 1.0, 0)) * 4 * q * (1 - q) * 0.9
    out = [rod([sag(q) for q in t], [0.055, 0.055], 3, '#c9a36b', '#c9a36b', caps=(False, False))]
    way = unit((b - a) * (1, 0, 1))
    face = np.cross(way, (0, 1, 0))
    if face @ np.array((1, 0, 0.6)) < 0:
        face, way = -face, -way
    matrix = np.stack([np.cross((0, 1, 0), face), (0, 1, 0), face], 1)
    items = [(0.13, SOCK, 1.05, '#5fbf6a', 0.80), (0.33, SUIT, 1.0, '#d8433f', 1.0), (0.57, SHORTS, 1.25, '#fff6f0', 0.55), (0.77, SOCK, 1.05, '#f2b33a', 0.80), (0.9, SHORTS, 0.8, '#3f7bd8', 0.55)]
    for q, shape, k, tone, top in items:
        spot = sag(q) - (0, top * k + 0.02, 0)
        tilt = matrix @ turned(0, 0.06 * math.sin(q * 20), 0.10 * math.cos(q * 31))
        out.append(plate(np.array(shape) * k, 0.04, tilt, spot, tone, tone))
        if shape is SHORTS and k > 1:
            for x, y in ((-0.48, 0.1), (0.46, 0.18), (0.02, 0.3), (-0.66, -0.4), (0.62, -0.38)):
                out.append(plate(np.array(HEART) * 0.62 + (x * k, y * k), 0.02, tilt, spot + tilt @ np.array((0, 0, 0.04)), RED))
        if shape is SUIT:
            for y in (0.7, 0.3, -0.1):
                out.append(plate([(-0.07, y - 0.07), (0.07, y - 0.07), (0.07, y + 0.07), (-0.07, y + 0.07)], 0.02, tilt, spot + tilt @ np.array((0, 0, 0.04)), WHITE))
    return merged(out)


def helmet(tone, k=1.0, horned=False):
    out = [lathe([(0.62, 0.0), (0.6, 0.3), (0.4, 0.62), (0.0, 0.78)], 7, tones=tone), lathe([(0.78, 0.02), (0.6, 0.1)], 7, tones='#3a2d40'), lathe([(0.6, 0.02), (0.78, 0.02)], 7, tones='#3a2d40')]
    if horned:
        for q in (-1, 1):
            out.append(rod([(q * 0.5, 0.32, 0), (q * 0.85, 0.5, 0), (q * 0.95, 0.9, 0)], [0.15, 0.12, 0.02], 5, '#f3ead8', '#f3ead8', up=(0, 0, 1), caps=(False, False)))
    piece = merged(out)
    piece.points *= k
    return piece


def toycar():
    white, violet, dark = WHITE, '#6a3fd8', '#1b1830'
    out = [box((0, 0.52, 0), (0.5, 0.17, 0.95), None, white), box((0, 0.36, 0), (0.52, 0.07, 0.98), None, violet), box((0, 0.86, -0.18), (0.44, 0.2, 0.6), None, '#3a4a8a'), box((0, 1.1, -0.18), (0.48, 0.05, 0.66), None, white)]
    for x in (-0.52, 0.52):
        for z in (-0.6, 0.6):
            out.append(lathe([(0.0, -0.13), (0.28, -0.13), (0.28, 0.13), (0.0, 0.13)], 7, turned(0, 0, math.pi / 2), (x, 0.28, z), dark))
    return merged(out)


def shelf():
    out = [box((0, 0, 0), (3.6, 0.12, 0.62), None, '#8c6250')]
    for x in (-2.7, 0.1, 2.8):
        out.append(rod([(x, -0.05, 0.4), (x, -1.0, -0.5)], [0.13, 0.13], 4, '#4d3b5c', '#4d3b5c', caps=(False, False)))
    for i, (x, tone, k, horned) in enumerate(((-2.9, '#74789c', 1.05, True), (-1.6, '#c04a30', 0.9, False), (-0.45, '#d2a03a', 0.75, True))):
        out.append(helmet(tone, k, horned).move(x, 0.12, 0))
    pot = lathe([(0.36, 0.0), (0.5, 0.1), (0.52, 0.62), (0.42, 0.62), (0.0, 0.5)], 7, at=(0.75, 0.12, 0), tones=['#565b86', '#74789c', '#74789c', '#17142c'])
    out.append(pot)
    out.append(rod([(1.2, 0.62, 0.1), (2.05, 0.7, 0.35)], [0.07, 0.07], 4, '#8c6250', '#8c6250'))
    out.append(toycar().turn(turned(0.7)).move(2.7, 0.12, 0))
    return merged(out)


def fishbone():
    pale = '#efeaff'
    out = [rod([(0, 0, -2.6), (0, 0.12, -0.6), (0, 0, 1.6)], [0.09, 0.14, 0.17], 4, pale, pale, up=(1, 0, 0), caps=(False, False))]
    for i in range(6):
        z = -2.0 + i * 0.62
        k = 0.55 + 0.75 * math.sin((i + 1) / 7 * math.pi)
        for q in (-1, 1):
            out.append(rod([(0, 0.06, z), (q * k * 0.75, 0.05, z - 0.18), (q * k * 1.1, 0.0, z - 0.5)], [0.1, 0.08, 0.02], 3, pale, pale, caps=(False, False)))
    head = [(-0.05, -0.75), (0.72, -0.5), (1.55, -0.12), (1.62, 0.1), (0.75, 0.62), (0.0, 0.78), (0.22, 0.2), (0.18, -0.3)]
    lay = turned(0, -math.pi / 2) @ turned(0, 0, math.pi / 2)
    out.append(plate([(y, -x) for x, y in head], 0.26, turned(0, -math.pi / 2, math.pi), (0, 0.02, 1.45), pale, pale, '#b8b3e6'))
    out.append(plate([(math.cos(q) * 0.17, math.sin(q) * 0.17) for q in np.arange(7) * TAU / 7], 0.02, turned(0, -math.pi / 2, math.pi), (0.24, 0.17, 2.15), INK))
    out.append(plate([(0, 0.2), (0.75, 1.15), (0.2, 0.75), (0, 0.95), (-0.2, 0.75), (-0.75, 1.15)], 0.12, turned(0, -math.pi / 2, math.pi), (0, 0, -2.45), pale, pale, '#b8b3e6'))
    return merged(out)


def cage():
    iron, rust = '#3b3a5c', '#6a4a52'
    out = [lathe([(0.0, 0.0), (1.75, 0.0), (1.75, 0.28), (0.0, 0.28)], 8, tones=[iron, rust, iron])]
    out.append(lathe([(1.7, 4.3), (1.8, 4.5), (0.35, 5.5), (0.0, 5.6)], 8, tones=[rust, iron, iron]))
    a = np.arange(9) * TAU / 9
    for i, q in enumerate(a):
        c, w = math.cos(q) * 1.6, math.sin(q) * 1.6
        if i in (2, 3):
            k = 1.0 if i == 2 else 1.25
            out.append(rod([(c, 0.2, w), (c * 1.15, 1.4, w * 1.15), (c * 1.75 * k, 2.3, w * 1.75 * k)], [0.11, 0.09], 4, iron, rust, (0, 3), i))
            out.append(rod([(c, 4.4, w), (c * 1.1, 3.7, w * 1.1), (c * 1.4, 3.3, w * 1.4)], [0.11, 0.09], 4, iron, rust, (0, 3), i))
        else:
            out.append(rod([(c, 0.2, w), (c, 4.4, w)], [0.11, 0.11], 4, iron, iron, caps=(False, False)))
    return merged(out)


def relic():
    pale, dark = '#cfcbe8', '#17142c'
    out = [rod([(0, 0.9, -1.6), (0, 1.15, -0.6), (0, 0.95, 0.9), (0, 0.55, 2.6), (0, 0.3, 3.7)], [0.75, 1.15, 0.92, 0.5, 0.26], 7, pale, pale, flat=0.8)]
    out.append(rod([(0, 0.15, -0.9), (0, 0.02, 1.0), (0, 0.0, 3.3)], [0.8, 0.52, 0.2], 6, '#a9a6cc', pale, flat=0.42))
    for q in (-1, 1):
        out.append(knob((q * 0.74, 1.35, 0.15), (0.3, 0.34, 0.44), 6, 3, dark))
        out.append(rod([(q * 0.6, 1.7, -0.9), (q * 1.5, 2.3, -1.5), (q * 2.0, 3.2, -1.3), (q * 1.9, 4.0, -0.6)], [0.4, 0.3, 0.18, 0.02], 5, '#8d8ab4', pale, up=(0, 0, 1), caps=(False, False)))
        for k in range(4):
            z = 1.0 + k * 0.62
            out.append(rod([(q * (0.62 - k * 0.11), 0.55, z), (q * (0.68 - k * 0.11), 0.05, z + 0.12)], [0.13, 0.01], 4, pale, pale, caps=(False, False)))
    return merged(out)


def score():
    out = [box((0, 0.68 - k * 0.7, 0.02 * (k % 2)), (2.1 - 0.12 * (k == 1), 0.32, 0.07), None, ['#40303c', '#4a3438', '#372c48'][k]) for k in range(3)]
    chalk = '#d6d9f2'
    ship = [(-0.42, 0.0), (0.42, 0.0), (0.3, -0.2), (-0.3, -0.2)]
    sail = [(-0.02, 0.06), (-0.02, 0.42), (0.34, 0.06)]
    ball = [(math.cos(q) * 0.24, 0.16 + math.sin(q) * 0.26) for q in np.arange(8) * TAU / 8]
    pod = [(-0.09, -0.16), (0.09, -0.16), (0.07, -0.3), (-0.07, -0.3)]
    jeep = [(-0.45, -0.18), (0.45, -0.18), (0.45, 0.04), (0.16, 0.06), (0.06, 0.28), (-0.36, 0.28), (-0.45, 0.04)]
    face = lambda shape, x, y, tone=chalk: out.append(plate([(a + x, b + y) for a, b in shape], 0.01, np.eye(3), (0, 0, 0.12), tone))
    face(ship, -1.5, 0.66)
    face(sail, -1.5, 0.66)
    face(ball, -1.5, 0.0)
    face(pod, -1.5, 0.0)
    face(jeep, -1.5, -0.72)
    stick = [(-0.035, -0.2), (0.035, -0.2), (0.035, 0.2), (-0.035, 0.2)]
    slash = [(-0.34, -0.14), (-0.3, -0.19), (0.34, 0.14), (0.3, 0.19)]
    for y, groups in ((0.68, 3), (0.0, 2)):
        for g in range(groups):
            for k in range(4):
                face(stick, -0.72 + g * 0.82 + k * 0.15, y)
            face(slash, -0.72 + g * 0.82 + 0.225, y)
    for k in range(3):
        face([(-0.6 + k * 0.55, -0.42), (-0.5 + k * 0.55, -0.42), (-0.1 + k * 0.5, -1.02), (-0.16 + k * 0.5, -1.02)], 0, 0, '#a8324a')
    return merged(out)


def dusty(piece, k=0.5, dim=0.6):
    grey = piece.tone @ np.array((0.2126, 0.7152, 0.0722))
    piece.tone = blend(piece.tone, grey[:, None] * np.array((0.80, 0.86, 1.25)), k) * dim
    return piece


def loot():
    parts = {
        'lamp': dusty(settled(streetlamp(), (4.4, -0.1, -24.4), turned(-1.9, 0.10, -0.14)), 0.3, 0.8),
        'duck': dusty(settled(sized(duck(), 0.86), (7.6, -0.42, -22.6), turned(-0.45, -0.14, 0.12)), 0.35, 0.72),
        'brush': dusty(settled(sized(toothbrush(), 0.86), (1.9, 0.1, -24.8), turned(0.25, -0.10, 0.02)), 0.45, 0.7),
        'mug': dusty(settled(mug(), (2.1, 0.0, -24.3), turned(1.2)), 0.35, 0.7),
        'laundry': dusty(laundry((7.6, 95.0, -18.6), (0.4, 94.6, -24.2)), 0.45, 0.62),
        'horse': dusty(settled(horse(), (-15.8, 1.7, -9.8), turned(0.8, 0.22, 0.34)), 0.55, 0.5),
        'anchor': settled(anchor(), (17.3, 0.0, -0.2), turned(-1.15, -0.30, 0.10)),
        'chain': settled(chain([(16.6, 0.3, 1.4), (15.3, 0.2, 3.6), (13.4, 0.2, 4.6), (11.9, 0.2, 2.8), (10.6, 0.9, 0.2), (9.6, 2.2, -1.4)], 0.6), (0, 0, 0)),
        'tyre': dusty(settled(tyre(), (16.6, 1.72, -5.6), turned(-0.75, 0.0, 0.0) @ turned(0, math.pi / 2 - 0.28)), 0.4, 0.75),
        'buoy': dusty(settled(buoy(), (15.0, 0.1, -12.4), turned(0.2, 0.0, 0.42)), 0.5, 0.55),
        'sleigh': dusty(settled(sleigh(), (16.3, 0.35, 9.4), turned(-0.7, 0.0, 0.34)), 0.6, 0.26),
        'warning': dusty(settled(warning(), (-13.4, 0.0, 17.6), turned(0.42, 0.0, 0.12)), 0.3, 0.72),
        'shelf': dusty(settled(shelf(), (17.9, 5.0, 4.6), turned(-1.42)), 0.45, 0.62),
        'score': dusty(settled(score(), (-19.0, 6.6, -2.2), turned(1.15, 0.0, 0.07)), 0.2, 0.8),
        'relic': settled(sized(relic(), 1.12), (-12.4, 0.0, 9.4), turned(0.75, 0.0, 0.10)),
        'cage': settled(cage(), (-10.4, 9.4, 3.4), turned(0.6, 0.10, 0.16)),
        'hanger': settled(chain([(-10.9, 15.0, 3.0), (-11.0, 19.6, 3.0)], 0.5), (0, 0, 0)),
        'fish': settled(fishbone(), (9.6, 0.3, 11.4), turned(-0.9, 0.0, 0.0))
    }
    solid = ['lamp', 'duck', 'horse', 'anchor', 'tyre', 'buoy', 'sleigh', 'warning', 'mug', 'relic']
    return list(parts.values()), {name: hull(parts[name]) for name in solid}


def sized(piece, k):
    piece.points *= k
    return piece
