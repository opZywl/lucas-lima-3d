import math
import numpy as np
from life_shape import TAU
from sky_zoo import rig
from voo_zoo import jack, slab, star

WIDE, HIGH, DEEP = 0.7, 0.47, 0.055
MID = 1.0
TOP = MID + HIGH - 0.015
FACE = -DEEP - 0.018
HINGE = DEEP * 0.6
STARS = 8
SPECKS = 5

RIGS = {
    'letter': rig(('body', None, 0, MID, 0), ('flap', 'body', 0, TOP, HINGE), ('page', 'body', 0, MID, 0), ('ring', None, 0, 0, 0), *((f'speck{i}', None, 0, 0, 0) for i in range(SPECKS)))
}

BRACE = ((0.4, 1.0), (0.12, 0.92), (0.02, 0.62), (0.0, 0.24), (-0.32, 0.0), (0.0, -0.24), (0.02, -0.62), (0.12, -0.92), (0.4, -1.0))


def plate(b, rim, front, back, zone, tie, soft=0.018, share=None):
    rim = np.asarray(rim, float)
    mid = rim.mean(0)
    slim = mid + (rim - mid) * (1 - soft / np.maximum(0.05, np.linalg.norm(rim - mid, axis=1))[:, None])
    step = soft * 0.8 * (1 if back > front else -1)
    rings = [np.column_stack([edge, np.full(len(rim), z)]) for edge, z in ((slim, front), (rim, front + step), (rim, back - step), (slim, back))]
    return b.loft(rings if back > front else rings[::-1], zone, tie, share)


def corners(wide, high, cut, low=None):
    points = [(-wide, high - cut), (-wide + cut, high), (wide - cut, high), (wide, high - cut), (wide, -high + cut), (wide - cut, -high), (-wide + cut, -high), (-wide, -high + cut)]
    return points if low is None else [*points[:2], low, *points[2:]]


def braces(b, mid, k, zone, tie, thick, side=-1):
    x, y, z = mid
    for s in (1, -1):
        b.tube([(x + s * (0.62 * k - u * k * 0.52), y + v * k, z) for u, v in BRACE], thick, zone, tie, n=5 if not b.level else 4, ends=(False, False))
    b.bead((x, y - 0.62 * k, z), thick * 1.5, zone, tie, 7, 4)


def line(b, x, y, wide, high, z, zone, tie, skew=0.0):
    points = [(x - wide - skew, y - high, z), (x + wide - skew, y - high, z), (x + wide + skew, y + high, z), (x - wide + skew, y + high, z)]
    b.add(points, [(0, 1, 2), (0, 2, 3)], zone, tie)


def seal(b, mid, r, tie):
    x, y, z = mid
    a = np.linspace(0, TAU, b.few(20, 11), endpoint=False)
    wave = 1 + 0.06 * np.cos(5 * a + 0.4) + 0.045 * np.cos(3 * a + 1.3)
    ring = lambda k, depth: np.stack([x + np.cos(a) * r * k * wave, y + np.sin(a) * r * k * wave, np.full(len(a), z - depth)], 1)
    b.loft([ring(1.0, 0.0), ring(1.04, 0.022), ring(0.93, 0.046), ring(0.8, 0.046), ring(0.74, 0.03)][::-1], 'blush', tie)
    braces(b, (x, y, z - 0.04), r * 0.46, 'white', tie, 0.0165)


def letter(b):
    plate(b, [(u, v + MID) for u, v in corners(WIDE, HIGH, 0.07)], DEEP * 0.3, DEEP, lambda t, k: 'mark' if t < 0.2 else 'fur', 'body')
    plate(b, [(u, v + MID) for u, v in corners(WIDE, HIGH, 0.07, (0, HIGH - 0.4))], -DEEP, -DEEP * 0.3, 'fur', 'body')
    for s in (1, -1):
        b.tube([(s * (WIDE - 0.07), MID - HIGH + 0.07, -DEEP - 0.004), (s * 0.3, MID - 0.06, -DEEP - 0.006), (s * 0.06, MID + 0.09, -DEEP - 0.004)], [0.012, 0.013, 0.01], 'soft', 'body', n=5, ends=(False, False))
    tip = MID - 0.1 - TOP
    rim = [(-WIDE + 0.05, 0.0), (WIDE - 0.05, 0.0), (0.4, tip * 0.5), (0.12, tip * 0.93), (0.0, tip), (-0.12, tip * 0.93), (-0.4, tip * 0.5)]
    plate(b, [(u, v + TOP) for u, v in rim], FACE - 0.014, FACE + 0.012, lambda t, k: 'soft' if t < 0.7 else 'mark', 'flap')
    b.loft([[(s, TOP + v, z) for s, v in ((-WIDE + 0.055, -0.006), (-WIDE + 0.055, 0.008), (WIDE - 0.055, 0.008), (WIDE - 0.055, -0.006))] for z in (FACE - 0.01, HINGE + 0.012)], 'soft', 'flap')
    seal(b, (0, MID - 0.03, FACE - 0.014), 0.17, 'flap')

    plate(b, [(u, v + MID) for u, v in corners(WIDE - 0.09, HIGH - 0.06, 0.04)], -0.013, 0.005, 'white', 'page', 0.01)
    ink = -0.017
    slab(b, (0.3, MID + 0.16, ink), (0.2, 0.14, 0.006), 'gear', 'page', n=12)
    braces(b, (0.3, MID + 0.16, ink - 0.006), 0.075, 'white', 'page', 0.012)
    for y, long, zone in ((0.26, 0.3, 'dark'), (0.17, 0.22, 'dark'), (0.08, 0.27, 'dark')):
        line(b, -0.52 + long, MID + y, long / 1.35, 0.02, ink, zone, 'page', 0.006)
    for y, long in ((-0.08, 0.5), (-0.17, 0.46), (-0.26, 0.3)):
        line(b, 0.52 - long, MID + y, long, 0.014, ink, 'mark', 'page')

    back = DEEP + 0.004
    slab(b, (0.47, MID + 0.24, back), (0.125, 0.145, 0.007), 'white', 'body', n=10, power=8.0)
    slab(b, (0.47, MID + 0.24, back + 0.006), (0.1, 0.12, 0.006), 'gear', 'body', n=10, power=8.0)
    star(b, (0.47, MID + 0.245, back + 0.012), 0.075, 0.014, 'horn', 'body', facing=(0, 0, 1))
    b.ring((0.2, MID + 0.25, back), 0.095, 0.009, 'dark', 'body', 16, 4, up=(0, 0, 1))
    for y in (0.21, 0.25, 0.29):
        b.tube([(-0.06, MID + y, back), (0.02, MID + y + 0.014, back), (0.1, MID + y - 0.012, back), (0.19, MID + y + 0.008, back)], 0.007, 'dark', 'body', n=4, ends=(False, False))
    for y, long in ((0.02, 0.36), (-0.09, 0.42), (-0.2, 0.24)):
        line(b, -0.34 + long * 0.55, MID + y, long * 0.62, 0.021, back + 0.004, 'dark', 'body', 0.01)
    if not b.level:
        for i in range(11):
            x = -WIDE + 0.13 + i * 0.114
            for y in (HIGH - 0.03, -HIGH + 0.03):
                line(b, x, MID + y, 0.036, 0.018, back + 0.003, 'blush' if i % 2 else 'gear', 'body', 0.014)

    for i in range(STARS):
        a = i * TAU / STARS
        star(b, (math.cos(a) * 1.02, 0.05, math.sin(a) * 1.02), 0.13 if i % 2 else 0.085, 0.03, 'bell', 'ring', facing=(0, 1, 0), turn=a)
    for i in range(SPECKS):
        jack(b, 0.07, 'bell', f'speck{i}', (0, 0, 0), 0.4)


LETTERS = {'letter': letter}
