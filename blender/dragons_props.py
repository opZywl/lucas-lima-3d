import math
import numpy as np
from dragons_shape import SIDES, at, rig

COAL_RIG = rig(('body', None, 0, 0, 0), ('tail1', 'body', 0, 0, 0.5), ('tail2', 'tail1', 0, 0, 1.5))
NET_RIG = rig(('body', None, 0, 0, 0), ('half?', 'body', 0, 0.75, 0))
CRAG_RIG = rig(('body', None, 0, 0, 0),)
TURN = math.tau


def coal(b):
    b.bead((0, 0, 0), 0.5, 'bell', 'body', 9, 6, (1, 0.94, 1.06))
    dice = np.random.default_rng(3)
    for i in range(7 if not b.level else 4):
        t = math.acos(1 - 2 * (i + 0.5) / 7)
        a = i * 2.4
        way = np.array((math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a)))
        b.bead(way * 0.39, 0.2 + dice.random() * 0.07, 'dark', 'body', 6, 4, (1, 0.5, 1), up=way)
    ties = ('body', 'tail1', 'tail2')
    for i, (turn, long, wide) in enumerate(((0, 2.4, 0.44), (2.1, 1.9, 0.38), (4.2, 1.5, 0.36))):
        side = np.array((math.cos(turn), math.sin(turn), 0))
        run = (0, 0.3, 0.65, 1) if not b.level else (0, 0.5, 1)
        path = [side * (0.1 + 0.2 * math.sin(t * math.pi)) + np.array((0, 0, 0.05 + long * t)) for t in run]
        b.cord(path, [wide * (1 - 0.94 * t ** 0.9) for t in run], 'mark' if i else 'gear', ties, [min(2, t * 2) for t in run], n=5)


def net(b):
    rows, around = (8, 11) if not b.level else (6, 7)
    points = []
    for i in range(rows):
        q = math.pi * (0.1 + 0.82 * i / (rows - 1))
        for j in range(around):
            a = (j + 0.5 * (i % 2)) / around * TURN
            points.append((math.sin(q) * math.cos(a) * 0.86, -math.cos(q) * -0.72, math.sin(q) * math.sin(a) * 1.16))
    points = np.array(points)
    tie = lambda p, q: 'halfR' if p[0] + q[0] > 0 else 'halfL'
    r = 0.017 if not b.level else 0.022
    for i in range(rows - 1):
        for j in range(around):
            a = points[i * around + j]
            for k in (0, 1):
                c = points[(i + 1) * around + (j + k - (0 if i % 2 else 1)) % around]
                b.cord([a, c], [r, r], 'horn', tie(a, c), n=3, far=3)
    for j in range(around):
        a, c = points[(rows - 1) * around + j], points[(rows - 1) * around + (j + 1) % around]
        b.cord([a, c], [r * 1.6, r * 1.6], 'horn', tie(a, c), n=3, far=3)
        b.bead(a, 0.052, 'gear' if j % 2 else 'white', 'halfR' if a[0] > 0 else 'halfL', 6, 4)


def crag(b):
    from dragons_giants import boulder, prism
    boulder(b, (0, 0, 0), 0.5, 'fur', 'body', 21, (1.0, 0.84, 1.12), n=9, rows=6, rough=0.16)
    for way, r, tall in (((0.5, 0.7, 0.3), 0.2, 0.4), ((-0.7, 0.2, -0.5), 0.17, 0.42), ((0.1, -0.8, 0.6), 0.19, 0.4), ((-0.2, 0.6, 0.8), 0.15, 0.46)):
        prism(b, (0, 0, 0), way, r, tall * 1.18, 'fur', 'dark', 'body', turn=r * 9, chip=0.03, plain=True)
    if not b.level:
        for way in ((0.9, 0.1, -0.3), (-0.4, 0.5, 0.3)):
            b.bead(np.array(way) * 0.42, 0.13, 'mark', 'body', 6, 4, (1, 0.5, 1), up=way)
