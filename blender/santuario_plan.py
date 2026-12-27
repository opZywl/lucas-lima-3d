import math

import numpy as np

CENTRE = (-606.0, -40.0)
DEG = math.pi / 180
TAU = math.tau
BREATH = 14.0
OUTER = 62.0
WALL = 35.5
RIM = 38.0
LAGOON = 26.5
GATE = 170.0
MOUTH = 6.0
SKULL = np.array((52.5, 9.6, -13.0))
BROW = 18.0


def smooth(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def polar(r, deg, y=0.0):
    a = np.asarray(deg, float) * DEG
    return np.stack(np.broadcast_arrays(r * np.cos(a), np.asarray(y, float), r * np.sin(a)), -1)


def bearing(x, z):
    return np.degrees(np.arctan2(z, x)) % 360


def around(a, b):
    return (np.asarray(a, float) - b + 180) % 360 - 180


def spline(points, count):
    p = np.asarray(points, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for v in np.linspace(0, len(p) - 1, count):
        i = min(int(v), len(p) - 2)
        t = v - i
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def even(points, step):
    p = np.asarray(points, float)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, :3], axis=0), axis=1))])
    count = max(2, int(round(run[-1] / step)) + 1)
    want = np.linspace(0, run[-1], count)
    return np.stack([np.interp(want, run, p[:, k]) for k in range(p.shape[1])], 1), want


COUNT = 40
FIRST = 62.0
STEP = 14.4


def blades():
    dice = np.random.default_rng(1606)
    out = []
    for k in range(COUNT):
        u = k / (COUNT - 1)
        turn = FIRST + STEP * k
        off = around(turn, GATE)
        second = k > 24
        push = (12.5 if second else 7.5) * math.exp(-(abs(off) - 7.2) / 22) * math.copysign(1, off)
        turn += push
        door = around(turn, 348.5)
        if k < 28:
            turn += (17.0 if door > 0 else -9.0) * math.exp(-max(0, abs(door) - 7.2) / 18)
        r = float(np.interp(k, [0, 8, 15, 19, 23, 27, 32, 39], [53, 53, 51.5, 46.5, 43, 41, 40, 39]))
        y = float(np.interp(k, [0, 8, 15, 19, 23, 27, 32, 39], [6, 8, 9.5, 17, 23, 27, 31, 34]))
        long = 23 + 79 * u ** 2.15
        lean = float(np.interp(k, [0, 10, 20, 30, 35, 39], [40, 36, 31, 24, 15, 7])) + dice.uniform(-3, 3)
        if k < 28:
            upright = math.exp(-(abs(around(turn, 334)) / 40) ** 4)
            lean *= 1 - 0.74 * upright
            r = mix(r, min(r, 45.5), upright)
        curl = float(np.interp(k, [0, 20, 32, 34, 36, 37, 38, 39], [16, 13, 9, 2, -22, -44, -74, -112]))
        wide = 7.6 + 0.108 * long + dice.uniform(-0.5, 0.5)
        out.append({
            'k': k, 'u': u, 'turn': turn, 'r': r, 'y': y, 'long': long * dice.uniform(0.94, 1.05) if k < 37 else long,
            'lean': lean, 'curl': curl, 'wide': wide, 'thick': wide * dice.uniform(0.27, 0.33), 'twist': 20 + dice.uniform(-5, 5), 'slant': dice.uniform(0.55, 1.0), 'seed': int(dice.integers(1 << 30)), 'hook': 0.17 if k < 34 else 0.17 - 0.028 * (k - 33)
        })
    return out


BLADES = blades()


def coil(count=121):
    keys = [
        (44.0, -46.0, 5.0, 7.2), (33.0, -46.5, 5.4, 8.2), (17, -49, 4.4, 9.6), (0, -50.5, 3.2, 10.8), (-18, -47.5, 2.6, 11.4), (-34.5, -36.8, 2.3, 11.8), (-46, -20.5, 2.2, 11.9), (-50.4, 0, 2.2, 11.9),
        (-46.6, 19.4, 2.0, 11.6), (-35.8, 35.6, 1.7, 11.0), (-19.6, 46.8, 1.3, 10.2), (0, 51.4, 0.8, 9.2), (19.5, 49.2, 0.0, 7.8), (35, 42.4, -1.6, 6.4), (47.5, 38.6, -3.6, 5.2), (57, 37.4, -4.2, 4.4)
    ]
    return spline(np.array(keys)[:, [0, 2, 1, 3]], count)


def tail(count=61):
    keys = [(47.5, 38.6, -3.6, 5.2), (55, 38.2, -4.4, 4.5), (60.5, 35.2, -1.6, 4.0), (64.2, 31.4, 6.4, 3.6), (69.6, 26.4, 12.8, 3.2), (75.6, 21.0, 12.9, 2.9), (81.0, 16.6, 6.2, 2.6), (84.6, 14.0, -2.4, 2.3), (88.0, 12.4, -8.0, 1.8)]
    return spline(np.array(keys)[:, [0, 2, 1, 3]], count)


def way(deg):
    t = np.asarray(deg, float)
    y = np.interp(t, [50, 62, 72, 84, 100, 150, 200, 240, 300, 335, 347, 372, 430, 490, 512, 520, 537], [-2.9, -1.6, -0.35, 1.0, 3.0, 5.8, 8.2, 10.0, 14.2, 16.9, 17.6, 19.0, 26.0, 34.0, 36.4, 36.6, 36.6])
    r = np.interp(t, [50, 62, 72, 84, 100], [22.0, 26.5, 29.5, 31.0, 31.0])
    return r, y


HALF = 3.5
END = 537.0


def curb(deg, side):
    t = np.asarray(deg, float)
    tall = smooth(80, 91, t)
    if side > 0:
        tall = tall * np.maximum(1 - smooth(325, 335, t), smooth(360, 370, t)) * (1 - smooth(506, 515, t))
    return tall, 1.1 * (1 - tall)

NESTS = [(112, 33.0, 15.5), (262, 32.6, 21.5), (316, 32.4, 6.4), (27, 32.4, 6.2), (196, 32.8, 24.0), (62, 33.0, 13.5)]
LEDGES = [(136, 35.6, 19.5, 4.0), (240, 35.8, 17.6, 3.6), (292, 35.2, 25.5, 4.2), (334, 35.4, 28.0, 3.8), (10, 35.4, 13.2, 3.4), (84, 35.6, 21.0, 3.6), (44, 35.2, 29.5, 3.4), (178, 35.4, 15.0, 3.4), (218, 35.0, 30.0, 4.6), (300, 35.4, 7.5, 3.2)]
POOLS = [(222, 21.4, 4.8, 6.6), (197, 21.6, 4.5, 5.2), (246, 21.6, 4.3, 4.6), (210, 13.2, 4.4, 3.8), (178, 17.6, 4.7, 3.0), (238, 13.0, 4.0, 2.5), (263, 18.4, 4.2, 1.9), (160, 21.8, 3.7, 2.1), (196, 7.0, 4.1, 1.4), (228, 5.6, 3.4, 0.7)]
GEYSERS = [(2.0, -15.0), (5.0, 1.5), (18.5, -15.5)]
ISLE = (105, 13.5, 3.3)
SUN = np.array((0.507, 0.616, 0.604))
RIBS = 16
SWIRL = 46.0
EYELET = 9.0
BASKETS = [(29, 24.0), (314, 23.5), (120, 22.0)]
