import math
import numpy as np
from life_shape import TAU, ZONE, turned, unit
from sky_zoo import SIDES, at, rig
from voo_zoo import dome, jack, slab, star

POT = (0.0, 0.86, -0.1)
SPOUT = (POT[0] - 0.385, POT[1] + 0.115, POT[2])
TOME = (0.0, 0.74, -0.2)
CLOCK = (0.86, 0.0, 0.62)
BAR = 1.3

RIGS = {
    'picnic': rig(('body', None, 0, 0, 0), ('pot', None, *POT), ('cover', 'pot', POT[0], POT[1] + 0.135, POT[2]), ('stream', None, *SPOUT), *((f'steam{i}', None, *SPOUT) for i in range(3)), ('basket', 'body', 0, 0.25, 1.21), ('jar', 'body', 0.44, 0, 0.3)),
    'wares': rig(('body', None, 0, 0, 0), ('bar', 'body', 0, 1.36, BAR), ('lamp1', 'bar', -0.55, 1.425, BAR), ('lamp2', 'bar', 0, 1.46, BAR), ('lamp3', 'bar', 0.55, 1.425, BAR), ('chest', 'body', 0.98, 0.24, -0.12)),
    'cat': rig(('body', None, 0, 0, 0), ('chest', 'body', 0, 0.22, 0.1), ('head', 'chest', 0, 0.33, -0.17), ('ear?', 'head', 0.1, 0.49, -0.17), ('lid?', 'head', 0.085, 0.385, -0.33), ('tail1', 'body', 0.1, 0.16, 0.26), ('tail2', 'tail1', 0.27, 0.13, 0.27), ('tail3', 'tail2', 0.4, 0.12, 0.16), ('tail4', 'tail3', 0.45, 0.13, 0.0), ('tail5', 'tail4', 0.45, 0.17, -0.14)),
    'books': rig(('body', None, 0, 0, 0), ('tome', None, *TOME), ('pageA', 'tome', TOME[0], TOME[1] + 0.03, TOME[2]), ('pageB', 'tome', TOME[0], TOME[1] + 0.03, TOME[2]), ('quill', None, TOME[0] + 0.14, TOME[1] + 0.07, TOME[2]), ('flame', 'body', -0.9, 0.5, 0.1)),
    'quilt': rig(('body', None, 0, 0, 0), ('belly', 'body', 0, 0.1, 0.05), ('toes', 'body', 0, 0.08, -0.86), ('hem', 'body', 0, 0.04, -1.04), ('clock', None, *CLOCK)),
    'glass': rig(('body', None, 0, 0, 0)),
    'mug': rig(('body', None, 0, 0, 0)),
    'camp': rig(('body', None, 0, 0, 0), ('mast', 'body', 0.95, 0, 1.45), ('flag1', 'mast', 0.95, 1.06, 1.45), ('flag2', 'flag1', 0.95, 1.06, 1.68), ('flag3', 'flag2', 0.95, 1.06, 1.9), ('jar', 'body', -0.3, 0, 0.75))
}


def lathe(b, mid, rows, zone, tie, n=14, power=2.0, caps=(True, True), k=(1.0, 1.0), yaw=0.0):
    if b.level and len(rows) > 5:
        rows = (rows[0], *rows[1:-1:2], rows[-1])
    a = np.linspace(0, TAU, b.few(n, 7), endpoint=False)
    c, s = np.cos(a), np.sin(a)
    if power != 2.0:
        q = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
        c, s = c * q, s * q
    mid = np.asarray(mid, float)
    return b.loft([turned(np.stack([c * r * k[0], np.full(len(a), y), s * r * k[1]], 1), yaw) + mid for y, r in rows], zone, tie, caps=caps)


def crate(b, mid, half, rows, zone, tie, yaw=0.0, pitch=0.0, roll=0.0, corner=0.2):
    x, y, z = half
    c = min(x, z) * corner
    rim = np.array([(x, -(z - c)), (x, z - c), (x - c, z), (-(x - c), z), (-x, z - c), (-x, -(z - c)), (-(x - c), -z), (x - c, -z)])
    rings = [turned(np.stack([rim[:, 0] * sx + move * x, np.full(8, h * y), rim[:, 1] * sz], 1), yaw, pitch, roll) + np.asarray(mid, float) for h, sx, sz, move in rows]
    return b.loft(rings, zone, tie)


def box(b, mid, half, zone, tie, yaw=0.0, pitch=0.0, roll=0.0, soft=0.12):
    return crate(b, mid, half, ((-1, 1 - soft, 1 - soft, 0), (-1 + soft * 1.4, 1, 1, 0), (1 - soft * 1.4, 1, 1, 0), (1, 1 - soft, 1 - soft, 0)), zone, tie, yaw, pitch, roll)


def book(b, mid, half, zone, tie, yaw=0.0, pitch=0.0, roll=0.0):
    side = lambda t, k: zone if t < 0.3 or t > 0.7 else (zone if 0.5 <= k < 0.65 else 'white')
    slim = 0.93
    crate(b, mid, half, ((-1, 0.97, 0.97, 0), (-0.72, 1, 1, 0), (-0.7, slim, slim, slim - 1), (0.7, slim, slim, slim - 1), (0.72, 1, 1, 0), (1, 0.97, 0.97, 0)), side, tie, yaw, pitch, roll, 0.12)


def sheet(b, rows, zone, tie, share=None, thick=0.0):
    rows = np.asarray(rows, float)
    m, n = rows.shape[:2]
    points = rows.reshape(-1, 3)
    faces, zones = [], []
    for i in range(m - 1):
        for j in range(n - 1):
            p = i * n + j
            faces += [(p, p + 1, p + n + 1), (p, p + n + 1, p + n)]
            zones += [ZONE[zone(i, j)]] * 2
    piece = b.add(points, faces, np.array(zones), tie, share)
    if piece.normals[:, 1].mean() < 0:
        piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
    return piece


def flame(b, mid, tie, k=1.0):
    x, y, z = mid
    lathe(b, mid, ((0, 0.012 * k), (0.018 * k, 0.03 * k), (0.045 * k, 0.034 * k), (0.085 * k, 0.018 * k), (0.12 * k, 0.003)), 'bell', tie, 8)


def candle(b, mid, high, tie, burn='body', k=1.0):
    x, y, z = mid
    lathe(b, mid, ((0, 0.036 * k), (0.01, 0.042 * k), (high - 0.01, 0.04 * k), (high, 0.03 * k)), 'white', tie, 9)
    if not b.level:
        b.tube([(x + 0.038 * k, y + high - 0.01, z), (x + 0.046 * k, y + high * 0.5, z)], [0.012 * k, 0.018 * k], 'white', tie, n=5)
    flame(b, (x, y + high + 0.004, z), burn, k)


def cup(b, mid, tie, tea=True):
    lathe(b, mid, ((0, 0.1), (0.012, 0.108), (0.02, 0.05)), 'white', tie, 12, caps=(False, False))
    lathe(b, mid, ((0.014, 0.035), (0.04, 0.062), (0.1, 0.076), (0.108, 0.07), (0.092, 0.064)), lambda t, k: 'horn' if 0.6 < t < 0.9 else 'white', tie, 12, caps=(False, False))
    if tea:
        lathe(b, mid, ((0.09, 0.066), (0.094, 0.03)), 'bell', tie, 10, caps=(False, True))


def picnic(b):
    x, y, z = POT
    m = 9 if not b.level else 5
    grid = np.linspace(-1, 1, m)
    rows = []
    for v in grid:
        flare = 1 + 0.05 * math.cos(v * 3)
        rows.append([(u * 0.66 * flare, 0.012 + 0.018 * (abs(u) ** 6 + abs(v) ** 6) * (1 + math.sin(u * 7 + v * 5)), z + v * 0.6 * (1 + 0.05 * math.cos(u * 3))) for u in grid])
    sheet(b, rows, lambda i, j: 'fur' if (i + j) % 2 else 'soft', 'body')

    lathe(b, POT, ((-0.155, 0.07), (-0.15, 0.108), (-0.1, 0.168), (-0.02, 0.198), (0.06, 0.178), (0.12, 0.122), (0.135, 0.106)), lambda t, k: 'horn' if t < 0.2 else 'gear', 'pot', 16)
    for s in (1, -1):
        star(b, (x, y - 0.01, z + s * 0.185), 0.085, 0.02, 'soft', 'pot', facing=(0, 0.05, s))
    b.tube([(x - 0.14, y - 0.06, z), (x - 0.25, y - 0.02, z), (x - 0.31, y + 0.07, z), SPOUT], [0.066, 0.05, 0.036, 0.034], 'gear', 'pot', n=8)
    b.tube([(x + 0.15, y + 0.09, z), (x + 0.28, y + 0.12, z), (x + 0.345, y + 0.0, z), (x + 0.28, y - 0.1, z), (x + 0.16, y - 0.08, z)], 0.028, 'horn', 'pot', n=7)
    lathe(b, (x, y + 0.13, z), ((0, 0.118), (0.02, 0.112), (0.055, 0.075), (0.07, 0.03)), 'gear', 'cover', 14, caps=(False, True))
    b.bead((x, y + 0.232, z), 0.04, 'horn', 'cover', 8, 5)
    b.tube([SPOUT, (SPOUT[0], SPOUT[1] - 0.5, SPOUT[2]), (SPOUT[0], SPOUT[1] - 1, SPOUT[2])], [0.02, 0.015, 0.019], 'bell', 'stream', n=6)
    for i in range(3):
        b.bead(SPOUT, 0.075, 'white', f'steam{i}', 8, 5, (1, 0.85, 1))

    cup(b, (-0.36, 0.02, -0.02), 'body')
    lathe(b, (0.27, 0.015, -0.33), ((0, 0.1), (0.015, 0.1), (0.03, 0.03), (0.075, 0.03), (0.09, 0.2), (0.108, 0.205)), 'white', 'body', 14)
    turns = np.linspace(math.radians(140), math.radians(445), 15 if not b.level else 8)
    slice_ = lambda r: np.array([(0, 0)] + [(math.cos(q) * r, math.sin(q) * r) for q in turns])
    layers = [(0.108, 0.168), (0.116, 0.175), (0.15, 0.175), (0.18, 0.175), (0.215, 0.178), (0.245, 0.172), (0.252, 0.15)]
    b.loft([np.stack([slice_(r)[:, 0] + 0.27, np.full(len(turns) + 1, 0.015 + h), slice_(r)[:, 1] - 0.33], 1) for h, r in layers], lambda t, k: 'soft' if t > 0.72 else 'blush' if 0.3 < t < 0.5 else 'mark', 'body')
    for i in range(6 if not b.level else 3):
        a = math.radians(165 + i * (52 if not b.level else 110))
        b.bead((0.27 + math.cos(a) * 0.122, 0.292, -0.33 + math.sin(a) * 0.122), 0.034, 'fur', 'body', 7, 4, (1, 1.1, 1))
    candle(b, (0.27, 0.26, -0.33), 0.1, 'body', k=0.6)
    if not b.level:
        lathe(b, (-0.26, 0.016, -0.46), ((0, 0.07), (0.01, 0.13), (0.028, 0.15), (0.03, 0.12)), 'white', 'body', 12)
        for i, (cx, cz, turn) in enumerate(((-0.31, -0.46, 0.2), (-0.2, -0.43, 0.9), (-0.25, -0.52, 1.5))):
            star(b, (cx, 0.06 + i * 0.012, cz), 0.07, 0.022, 'mark', 'body', facing=(0.1 * i, 1, 0.12), turn=turn, inner=0.62)

    mid = (0, 0.0, 1.05)
    weave = lambda t, k: 'horn' if t > 0.86 else 'mark' if (int(round(t * 7)) + int(k * 14)) % 2 else 'dark'
    a = np.linspace(0, TAU, b.few(18, 12), endpoint=False)
    c, s = np.cos(a), np.sin(a)
    q = (np.abs(c) ** 4 + np.abs(s) ** 4) ** -0.25
    b.loft([np.stack([c * q * 0.32 * r, np.full(len(a), h), mid[2] + s * q * 0.2 * r], 1) for h, r in ((0.0, 0.84), (0.012, 0.9), (0.07, 0.94), (0.13, 0.98), (0.19, 1.02), (0.235, 1.05), (0.262, 1.1), (0.268, 0.98), (0.2, 0.9))], weave, 'body', caps=(True, True))
    b.tube([(-0.32, 0.22, mid[2]), (-0.3, 0.4, mid[2]), (-0.15, 0.53, mid[2]), (0.15, 0.53, mid[2]), (0.3, 0.4, mid[2]), (0.32, 0.22, mid[2])], 0.024, 'dark', 'body', n=6)
    crate(b, (0, 0.36, 1.27), (0.33, 0.2, 0.022), ((-1, 0.95, 1, 0), (-0.8, 1, 1.2, 0), (0.8, 1, 1.2, 0), (1, 0.95, 1, 0)), 'mark', 'basket', pitch=0.32)
    b.bead((-0.02, 0.24, 1.05), 0.2, 'soft', 'body', 10, 5, (1.35, 0.42, 0.8))
    for x0, lean in ((-0.17, -0.35), (-0.07, -0.12)):
        b.tube([(x0, 0.2, 1.05), (x0 + lean * 0.24, 0.4, 1.06), (x0 + lean * 0.52, 0.6, 1.08)], [0.05, 0.06, 0.04], 'horn', 'body', n=7)
    lathe(b, (0.15, 0.2, 1.03), ((0, 0.062), (0.17, 0.064), (0.22, 0.05), (0.27, 0.024), (0.33, 0.024), (0.335, 0.03), (0.36, 0.028)), lambda t, k: 'horn' if t > 0.75 else 'soft' if 0 < t < 0.2 else 'gear', 'body', 10)

    jar(b, (0.44, 0.012, 0.3), 'jar')


def jar(b, mid, tie, k=1.0):
    lathe(b, mid, ((0, 0.075 * k), (0.012 * k, 0.088 * k), (0.13 * k, 0.09 * k), (0.165 * k, 0.064 * k)), 'bell', tie, 11)
    lathe(b, (mid[0], mid[1] + 0.162 * k, mid[2]), ((0, 0.07 * k), (0.01 * k, 0.076 * k), (0.045 * k, 0.076 * k), (0.052 * k, 0.066 * k)), 'horn', tie, 11)
    if not b.level:
        b.ring((mid[0], mid[1] + 0.23 * k, mid[2]), 0.045 * k, 0.009 * k, 'horn', tie, 10, 5, up=(1, 0, 0))


def onion(b, mid, zone, tie, k=1.0):
    x, y, z = mid
    b.tube([(x, y, z), (x, y - 0.11, z)], 0.009, 'horn', tie, n=5)
    lathe(b, (x, y - 0.17, z), ((0.062, 0.018), (0.05, 0.05), (0.0, 0.082 * k), (-0.01, 0.07)), 'horn', tie, 11)
    lathe(b, (x, y - 0.17, z), ((0.0, 0.064), (-0.05, 0.12 * k), (-0.12, 0.142 * k), (-0.19, 0.118 * k), (-0.25, 0.058)), zone, tie, 12)
    lathe(b, (x, y - 0.17, z), ((-0.235, 0.07), (-0.262, 0.074), (-0.285, 0.04), (-0.35, 0.012)), 'horn', tie, 10)
    if not b.level:
        for i in range(5):
            a = i * TAU / 5
            c, s = math.cos(a), math.sin(a)
            b.tube([(x + c * 0.07, y - 0.175, z + s * 0.07), (x + c * 0.152 * k, y - 0.29, z + s * 0.152 * k), (x + c * 0.07, y - 0.41, z + s * 0.07)], 0.009, 'horn', tie, n=4)


def vase(b, mid, high, wide, zone, band, tie, n=14):
    lathe(b, mid, ((0, 0.42 * wide), (0.03 * high, 0.55 * wide), (0.22 * high, 0.9 * wide), (0.42 * high, wide), (0.6 * high, 0.86 * wide), (0.78 * high, 0.48 * wide), (0.88 * high, 0.42 * wide), (0.97 * high, 0.62 * wide), (high, 0.6 * wide), (0.93 * high, 0.42 * wide)), lambda t, k: band if 0.2 < t < 0.45 and int(k * 14) % 2 else 'horn' if 0.74 < t < 0.95 else zone, tie, n)


def wares(b):
    for s, _ in SIDES:
        b.tube([(s * 1.0, 0, BAR), (s * 1.02, 0.5, BAR), (s * 0.98, 1.0, BAR), (s * 0.97, 1.38, BAR)], [0.05, 0.036, 0.034, 0.04], 'dark', 'body', n=8)
        lathe(b, (s * 1.0, 0, BAR), ((0, 0.12), (0.02, 0.125), (0.06, 0.07), (0.09, 0.05)), 'horn', 'body', 10)
        b.bead((s * 0.97, 1.46, BAR), 0.07, 'horn', 'body', 8, 6)
    b.tube([(-1.22, 1.54, BAR), (-1.14, 1.42, BAR), (-0.97, 1.37, BAR), (-0.5, 1.43, BAR), (0, 1.46, BAR), (0.5, 1.43, BAR), (0.97, 1.37, BAR), (1.14, 1.42, BAR), (1.22, 1.54, BAR)], [0.02, 0.034, 0.042, 0.04, 0.04, 0.04, 0.042, 0.034, 0.02], 'dark', 'bar', n=7)
    onion(b, (-0.55, 1.4, BAR), 'bell', 'lamp1')
    onion(b, (0.55, 1.4, BAR), 'white', 'lamp3', 1.08)
    b.tube([(0, 1.43, BAR), (0, 1.32, BAR)], 0.009, 'horn', 'lamp2', n=5)
    b.ring((0, 1.3, BAR), 0.026, 0.009, 'horn', 'lamp2', 8, 4, up=(0, 0, 1))
    star(b, (0, 1.09, BAR), 0.2, 0.09, 'blush', 'lamp2', facing=(0, 0, -1), inner=0.55)
    b.bead((0, 0.86, BAR), 0.026, 'horn', 'lamp2', 7, 4)
    b.tube([(0, 0.87, BAR), (0, 0.78, BAR)], [0.02, 0.034], 'horn', 'lamp2', n=6)
    flags = 9 if not b.level else 5
    for i in range(flags):
        t = (i + 0.5) / flags * 2 - 1
        x, y, w = t * 0.95, 1.33 + 0.07 * (1 - abs(t)) - 0.05 * math.sin(math.pi * (t + 1) / 2), 0.95 / flags * 0.86
        points = [(x + u * w, y + v, BAR - 0.06 + d) for d in (-0.008, 0.008) for u, v in ((-1, 0), (1, 0), (0, -0.17))]
        b.add(points, [(0, 1, 2), (3, 5, 4), (0, 3, 4), (0, 4, 1), (1, 4, 5), (1, 5, 2), (2, 5, 3), (2, 3, 0)], ('fur', 'soft', 'gear')[i % 3], 'bar')

    vase(b, (-0.86, 0, -0.42), 0.56, 0.23, 'gear', 'soft', 'body')
    vase(b, (-0.95, 0, -0.95), 0.36, 0.17, 'mark', 'horn', 'body', 12)
    vase(b, (-0.52, 0, -0.78), 0.24, 0.13, 'fur', 'soft', 'body', 11)
    crate(b, (0.9, 0.13, -0.12), (0.26, 0.125, 0.2), ((-1, 0.94, 0.94, 0), (-0.85, 1, 1, 0), (0.9, 1.04, 1.04, 0), (1, 1, 1, 0)), 'mark', 'body', yaw=0.35)
    for q in (-0.13, 0.13):
        crate(b, (0.9 + q * math.cos(0.35), 0.13, -0.12 - q * math.sin(0.35)), (0.026, 0.128, 0.208), ((-1, 1, 1, 0), (1, 1, 1.05, 0)), 'horn', 'body', yaw=0.35)
    crate(b, (0.98, 0.36, 0.06), (0.26, 0.05, 0.19), ((-1, 1, 1, 0), (0.2, 1, 1, 0), (1, 0.7, 0.75, 0)), 'mark', 'chest', yaw=0.35, pitch=-1.15)
    dice = np.random.default_rng(5)
    for i in range(9 if not b.level else 4):
        u, v = dice.uniform(-0.17, 0.17), dice.uniform(-0.12, 0.12)
        c, s = math.cos(0.35), math.sin(0.35)
        jack(b, 0.075, 'bell', 'body', (0.9 + u * c + v * s, 0.265 + dice.uniform(0, 0.03), -0.12 - u * s + v * c), 0.45) if i % 3 == 0 else b.bead((0.9 + u * c + v * s, 0.255 + dice.uniform(0, 0.03), -0.12 - u * s + v * c), 0.05, 'bell', 'body', 7, 4)
    for x, y, zone in ((0.86, 0.1, 'fur'), (1.06, 0.095, 'gear'), (0.95, 0.27, 'soft')):
        b.tube([(x, y, 0.42), (x, y, 0.75), (x, y, 1.08)], 0.1, lambda t, k, zone=zone: 'horn' if t < 0.12 or t > 0.88 else zone, 'body', n=10)


def cat(b):
    b.loaf(((-0.42, 0.055, 0.2, 0.05), (-0.36, 0.06, 0.32, 0.07), (-0.05, 0.06, 0.4, 0.075), (0.28, 0.06, 0.34, 0.07), (0.36, 0.055, 0.2, 0.05)), 'gear', 'body', 16, power=2.6)
    for x, z in ((0.3, -0.32), (-0.3, -0.32), (0.3, 0.28), (-0.3, 0.28)):
        b.bead((x, 0.05, z), 0.045, 'horn', 'body', 7, 4)
    b.loaf(((-0.27, 0.2, 0.1, 0.1), (-0.22, 0.215, 0.165, 0.15), (-0.08, 0.235, 0.205, 0.185), (0.08, 0.24, 0.225, 0.2), (0.2, 0.22, 0.2, 0.18), (0.29, 0.19, 0.11, 0.11)), lambda t, k: 'dark' if 0.3 < t < 0.42 or 0.68 < t < 0.82 else 'fur', ('chest', 'body'), 16, under=0.75)
    b.bead((0, 0.2, -0.23), 0.13, 'soft', 'chest', 11, 7, (1, 1.05, 0.7))
    for s, _ in SIDES:
        b.tube([(s * 0.09, 0.13, -0.18), (s * 0.085, 0.115, -0.3), (s * 0.075, 0.12, -0.38)], [0.055, 0.052, 0.048], lambda t, k: 'soft' if t > 0.55 else 'fur', 'chest', n=8)
    b.bead((0, 0.385, -0.2), 1.0, 'fur', 'head', 18, 11, (0.215, 0.17, 0.185))
    for s, n in SIDES:
        b.bead(at(s, 0.055, 0.335, -0.355), 0.062, 'soft', 'head', 9, 6, (1, 0.8, 0.8))
        root, tip = at(s, 0.125, 0.49, -0.18), at(s, 0.17, 0.665, -0.16)
        b.leaf(root, tip, 0.085, 0.034, 'fur', f'ear{n}', facing=at(s, 0.15, 0, -1), shape=((0, 1.0), (0.45, 0.78), (1, 0.08)), n=8)
        b.leaf(root + (0, 0.012, -0.022), tip + (0, -0.045, -0.018), 0.05, 0.016, 'blush', f'ear{n}', facing=at(s, 0.15, 0, -1), shape=((0, 1.0), (0.45, 0.78), (1, 0.08)), n=6)
        out = unit(at(s, 0.24, 0.02, -0.97))
        eye = at(s, 0.092, 0.405, -0.33)
        b.bead(eye, 0.06, 'bell', 'head', 12, 7, (1, 0.6, 1.05), up=out)
        b.bead(eye + out * 0.03, 0.03, 'ink', 'head', 8, 4, (0.72, 0.4, 1.35), up=out)
        dome(b, eye - out * 0.004, 0.071, 'fur', f'lid{n}', 12, 4)
        if not b.level:
            for q, long in ((0.12, 0.17), (-0.1, 0.16)):
                b.tube([at(s, 0.09, 0.335, -0.38), at(s, 0.09 + long, 0.335 + q * 0.5, -0.36)], [0.006, 0.003], 'white', 'head', n=4)
            for q in (0.32, 0.62, 0.92):
                b.tube([at(s, 0.18 - q * 0.02, 0.36 + q * 0.09, -0.235), at(s, 0.212 - q * 0.05, 0.36 + q * 0.09, -0.15)], [0.012, 0.018], 'dark', 'head', n=5)
    b.bead((0, 0.36, -0.405), 0.026, 'blush', 'head', 8, 4, (1.2, 0.8, 0.8))
    for x in (-0.055, 0, 0.055):
        b.tube([(x, 0.545 - abs(x) * 0.2, -0.24), (x * 0.9, 0.555 - abs(x) * 0.2, -0.16)], [0.014, 0.02], 'dark', 'head', n=5)
    b.tube([(-0.12, 0.27, -0.25), (0, 0.24, -0.33), (0.12, 0.27, -0.25)], 0.024, 'gear', 'chest', n=6)
    b.bead((0, 0.232, -0.355), 0.036, 'horn', 'chest', 8, 5)
    path = [(0.08, 0.17, 0.26), (0.18, 0.13, 0.29), (0.29, 0.12, 0.25), (0.39, 0.12, 0.16), (0.44, 0.13, 0.03), (0.455, 0.15, -0.09), (0.44, 0.2, -0.2), (0.4, 0.27, -0.27)]
    b.tube(path, [0.05, 0.052, 0.052, 0.05, 0.05, 0.05, 0.05, 0.044], lambda t, k: 'soft' if t > 0.84 else 'dark' if 0.18 < t < 0.3 or 0.46 < t < 0.58 else 'fur', ('tail1', 'tail2', 'tail3', 'tail4', 'tail5'), n=9)


SHELF = (('gear', 0.25, 0.045, 0.19, 0.1), ('fur', 0.23, 0.055, 0.175, -0.25), ('mark', 0.24, 0.04, 0.185, 0.35), ('soft', 0.21, 0.05, 0.165, -0.1), ('dark', 0.225, 0.045, 0.175, 0.5), ('fur', 0.19, 0.04, 0.15, -0.4), ('gear', 0.17, 0.045, 0.14, 0.2))


def pile(b, mid, books, tie='body', lean=0.0):
    x, y, z = mid
    for zone, w, h, d, yaw in books:
        book(b, (x + lean * y, y + h, z), (w, h, d), zone, tie, yaw)
        y += h * 2
    return y


def books(b):
    pile(b, (0.02, 0.0, 1.16), SHELF, lean=-0.05)
    pile(b, (0.55, 0.0, 1.32), SHELF[2:5], lean=0.04)
    top = pile(b, (-0.9, 0.0, 0.1), (SHELF[4], SHELF[1], SHELF[2]))
    candle(b, (-0.9, top, 0.1), 0.2, 'body', 'flame', 1.35)
    pile(b, (0.92, 0.0, 0.2), (SHELF[3], SHELF[0]))
    cup(b, (0.92, 0.19, 0.2), 'body')
    book(b, (0.86, 0.3, 0.78), (0.2, 0.04, 0.15), 'mark', 'body', 0.6, roll=1.15)
    x, y, z = TOME
    for s in (1, -1):
        crate(b, (x + s * 0.155, y - 0.012, z), (0.155, 0.014, 0.225), ((-1, 1, 1, 0), (1, 1, 1, 0)), 'mark', 'tome', roll=s * 0.1)
        rings = []
        for t in (0, 0.12, 0.35, 0.65, 1):
            top = 0.052 * math.sin(min(1, t * 1.6 + 0.24) * math.pi * 0.5) * (1 - 0.35 * t) + 0.012
            low = t * 0.03
            rings.append([(x + s * (0.004 + 0.285 * t), y + v, z + w) for v, w in ((low, -0.2), (low + top, -0.205), (low + top, 0.205), (low, 0.2))])
        b.loft(rings, 'white', 'tome')
        if not b.level:
            for i in range(4):
                w = 0.17 - 0.05 * (i % 3)
                slab(b, (x + s * 0.155 - 0.02, y + 0.067, z - 0.11 + i * 0.07), (w / 2, 0.004, 0.009), 'ink', 'tome', roll=-s * 0.02, power=4.0, n=6)
    b.tube([(x, y + 0.02, z + 0.2), (x + 0.02, y - 0.01, z + 0.3), (x - 0.01, y - 0.05, z + 0.37)], [0.02, 0.022, 0.026], 'blush', 'tome', n=5, flat=0.3)
    for name, zone in (('pageA', 'white'), ('pageB', 'white')):
        rings = []
        for t in (0, 0.25, 0.5, 0.75, 1):
            h = y + 0.03 + 0.045 * math.sin(t * math.pi * 0.75)
            rings.append([(x + 0.27 * t, h + v, z + w) for v, w in ((-0.003, -0.195), (0.003, -0.195), (0.003, 0.195), (-0.003, 0.195))])
        b.loft(rings, zone, name)
    qx, qy, qz = TOME[0] + 0.14, TOME[1] + 0.07, TOME[2]
    b.tube([(qx, qy, qz), (qx + 0.03, qy + 0.09, qz), (qx + 0.08, qy + 0.2, qz)], [0.004, 0.01, 0.012], 'horn', 'quill', n=5)
    b.leaf((qx + 0.05, qy + 0.13, qz), (qx + 0.2, qy + 0.47, qz), 0.06, 0.016, 'blush', 'quill', facing=(0, 0, -1), n=8, bow=0.03)


def quilt(b):
    m = 13 if not b.level else 9
    grid = np.linspace(-1, 1, m)
    spine = ((0.36, 0.3, 0.47), (0.24, 0.36, 0.52), (0.08, 0.385, 0.55), (-0.1, 0.34, 0.55), (-0.3, 0.255, 0.53), (-0.5, 0.215, 0.51), (-0.68, 0.2, 0.5), (-0.82, 0.25, 0.49), (-0.92, 0.29, 0.49), (-1.0, 0.16, 0.5), (-1.1, 0.03, 0.55))
    rows, share = [], []
    for z, h, w in spine if not b.level else (*spine[::2],):
        feet = float(np.exp(-((z + 0.9) / 0.1) ** 2))
        row = []
        for u in grid:
            top = h * (1 - abs(u) ** 2.6)
            if feet > 0.05:
                bumps = max(math.exp(-((u - 0.3) / 0.2) ** 2), math.exp(-((u + 0.3) / 0.2) ** 2))
                top = top * (1 - feet) + feet * h * (0.42 + 0.62 * bumps) * (1 - abs(u) ** 5)
            row.append((u * w, 0.02 + top + 0.012 * math.sin(u * 9 + z * 11) * (abs(u) > 0.7), z))
        rows.append(row)
    kinds = ('fur', 'soft', 'blush', 'gear', 'mark')
    edge = m - 2
    step = 2 if not b.level else 1
    sheet(b, rows, lambda i, j: 'dark' if j in (0, edge) or i == len(rows) - 2 else kinds[((i // step) * 2 + (j - 1) // step * 3 + (i // step) * ((j - 1) // step)) % 5], ('belly', 'toes', 'hem'))
    b.tube([(-0.5, 0.05, 0.37), (-0.4, 0.2, 0.37), (-0.2, 0.31, 0.37), (0, 0.335, 0.37), (0.2, 0.31, 0.37), (0.4, 0.2, 0.37), (0.5, 0.05, 0.37)], 0.04, 'white', 'belly', n=8)
    if not b.level:
        for x, z, r in ((0.0, 0.1, 0.085), (0.27, -0.32, 0.06), (-0.25, -0.46, 0.065), (-0.3, 0.12, 0.05)):
            h = np.interp(-z, [-row[0] for row in spine], [row[1] for row in spine])
            w = np.interp(-z, [-row[0] for row in spine], [row[2] for row in spine])
            y = 0.02 + h * (1 - abs(x / w) ** 2.6)
            star(b, (x, y + 0.012, z), r, 0.018, 'bell', ('belly', 'toes'), facing=(x * 1.2, 1, 0.0), turn=x * 5)
    a = np.linspace(0, TAU, b.few(18, 10), endpoint=False)
    c, s = np.cos(a), np.sin(a)
    q = (np.abs(c) ** 3.4 + np.abs(s) ** 3.4) ** (-1 / 3.4)
    b.loft([np.stack([c * q * 0.46 * r, np.full(len(a), h) - 0.05 * np.exp(-((c * q) ** 2) * 6) * (h > 0.1), 1.02 + s * q * 0.27 * r], 1) for h, r in ((0.0, 0.7), (0.02, 0.9), (0.08, 1.0), (0.14, 0.92), (0.19, 0.66), (0.205, 0.3))], lambda t, k: 'blush' if 0.2 < t < 0.45 else 'white', 'body')
    for s, _ in SIDES:
        b.loaf(((-0.62 + 0.0, 0.05, 0.05, 0.045), (-0.56, 0.055, 0.075, 0.055), (-0.44, 0.06, 0.075, 0.06), (-0.36, 0.05, 0.05, 0.04)), 'gear', 'body', 9, x=0.86 + s * 0.1)
        b.bead((0.86 + s * 0.1, 0.12, -0.55), 0.04, 'soft', 'body', 7, 4)
    x, y, z = CLOCK
    b.bead((x, y + 0.17, z), 0.13, 'horn', 'clock', 14, 5, (1, 0.55, 1), up=(0, 0, 1))
    b.bead((x, y + 0.17, z - 0.052), 0.105, 'white', 'clock', 14, 3, (1, 0.35, 1), up=(0, 0, 1))
    b.tube([(x, y + 0.17, z - 0.094), (x, y + 0.24, z - 0.09)], 0.01, 'ink', 'clock', n=4)
    b.tube([(x, y + 0.17, z - 0.094), (x + 0.05, y + 0.18, z - 0.09)], 0.012, 'ink', 'clock', n=4)
    for s, _ in SIDES:
        dome(b, (x + s * 0.075, y + 0.29, z), 0.058, 'gear', 'clock', 9, 4)
        b.tube([(x + s * 0.07, y + 0.07, z), (x + s * 0.1, y, z)], [0.018, 0.022], 'horn', 'clock', n=5)
    b.tube([(x, y + 0.3, z), (x, y + 0.35, z)], [0.012, 0.02], 'horn', 'clock', n=5)


def glass(b):
    for s, _ in SIDES:
        b.tube([(s * 0.062, 0, 0.09), (s * 0.062, 0, 0.0), (s * 0.066, 0, -0.06), (s * 0.068, 0, -0.17)], [0.042, 0.046, 0.058, 0.064], lambda t, k: 'dark' if t < 0.3 else 'gear', 'body', n=10)
        b.ring((s * 0.068, 0, -0.17), 0.058, 0.014, 'horn', 'body', 12, 5, up=(0, 0, 1))
        b.bead((s * 0.068, 0, -0.172), 0.054, 'bell', 'body', 10, 3, (1, 0.3, 1), up=(0, 0, 1))
    b.tube([(-0.06, 0.02, -0.02), (0.06, 0.02, -0.02)], 0.026, 'horn', 'body', n=6)


def mug(b):
    lathe(b, (0, -0.075, 0), ((0, 0.05), (0.014, 0.062), (0.05, 0.088), (0.1, 0.1), (0.15, 0.104), (0.158, 0.096), (0.13, 0.088)), lambda t, k: 'gear' if 0.36 < t < 0.62 else 'white', 'body', 14, caps=(True, False))
    lathe(b, (0, -0.075, 0), ((0.126, 0.092), (0.132, 0.04)), 'bell', 'body', 12, caps=(False, True))
    b.ring((0.118, 0.012, 0), 0.042, 0.014, 'horn', 'body', 10, 5, up=(0, 0, 1))


def camp(b):
    x, z = 0.95, 1.45
    lathe(b, (x, 0, z), ((0, 0.11), (0.02, 0.115), (0.06, 0.06), (0.1, 0.045)), 'horn', 'body', 10)
    b.tube([(x, 0.05, z), (x, 0.6, z), (x, 1.18, z)], [0.03, 0.026, 0.022], 'mark', 'mast', n=7)
    jack(b, 0.13, 'bell', 'mast', (x, 1.28, z), 0.42)
    rows = []
    for i, t in enumerate(np.linspace(0, 1, 7 if not b.level else 4)):
        half = 0.17 * (1 - 0.35 * t)
        notch = 0.1 if i == (6 if not b.level else 3) else 0
        rows.append([(x + d, 1.06 + v * half, z + 0.02 + t * 0.62 - notch * (v == 0)) for d, v in ((0.008, 1), (0.008, 0), (0.008, -1), (-0.008, -1), (-0.008, 0), (-0.008, 1))])
    b.loft(rows, lambda t, k: 'soft' if 0.3 < t < 0.55 else 'fur', ('mast', 'flag1', 'flag2', 'flag3'), [0.6 + 2.4 * i / (len(rows) - 1) for i in range(len(rows))])
    jar(b, (-0.3, 0.012, 0.75), 'jar', 1.5)
    b.bead((-0.86, 0.13, 1.1), 0.3, 'gear', 'body', 14, 7, (1, 0.45, 1))
    b.bead((-0.86, 0.26, 1.1), 0.045, 'horn', 'body', 7, 4)
    rows = [[(0.32 + u * 0.3 + v * 0.05, 0.016 + 0.03 * (abs(u) > 0.8) * (1 + math.sin(v * 4)), 0.72 + v * 0.22 - u * 0.08) for u in np.linspace(-1, 1, 6)] for v in np.linspace(-1, 1, 4)]
    sheet(b, rows, lambda i, j: 'soft' if (i + j) % 2 else 'white', 'body')
    if not b.level:
        b.tube([(0.12, 0.03, 0.84), (0.22, 0.03, 0.72), (0.34, 0.03, 0.76), (0.46, 0.03, 0.62)], 0.011, 'blush', 'body', n=4)
        jack(b, 0.06, 'fur', 'body', (0.48, 0.045, 0.6), 0.4)
        lathe(b, (-0.05, 0.012, 1.25), ((0, 0.08), (0.012, 0.15), (0.03, 0.17), (0.032, 0.13)), 'white', 'body', 12)
        for i, (cx, cz, turn) in enumerate(((-0.1, 1.25, 0.2), (0.02, 1.28, 0.9), (-0.04, 1.18, 1.5), (-0.04, 1.24, 0.4))):
            star(b, (cx, 0.06 + i * 0.018, cz), 0.075, 0.024, 'horn', 'body', facing=(0.1 * i, 1, 0.12), turn=turn, inner=0.62)


GOODS = {'picnic': picnic, 'wares': wares, 'cat': cat, 'books': books, 'quilt': quilt, 'glass': glass, 'mug': mug, 'camp': camp}
