import math

import numpy as np

CENTER = (296, 122)
WARD, HIGH, LAKE, RAIL = 31.0, 47.0, 15.0, 25.0
VIEW = (193.0, 5.4)
EYE = (191.7, 20.6, 3.9)
RIGHT = math.atan2(-0.766, 0.643)

ISLE = [(268, 96), (284, 90), (302, 90), (318, 95), (330, 106), (335, 122), (334, 140), (326, 156), (310, 166), (292, 168), (274, 162), (262, 150), (257, 134), (259, 112)]

VESPERA = (314.5, 120.5)
DOME = (286.4, 150.2)
OWLS = (258.6, 119.0)
SPIRE = (306.0, 91.0)
ROSY = (325.5, 97.0)
CORNER = (267.0, 97.5)
SOUTH = (302.0, 170.5)
EAST = (336.5, 149.5)
DRUM = (267.4, 154.6)
DRUM_R = 13.3
EYRIE = (261.0, 170.2)
ORRERY = (288.0, 114.5)
HALL = (274.0, 312.0, 127.5, 143.5)
STALLS = (48.6, 59.0, 69.4, 79.6, 93.0)
GATE_AT = (288.4, 93.8)
GATE_YAW = math.atan2(-0.284, -0.959)
GATE_WEST, GATE_EAST = (280.7, 94.5), (295.75, 90.05)


def towards(x, z, target=VIEW):
    return math.atan2(target[0] - x, target[1] - z)


def curve(points, step=1.0):
    p = np.asarray(points, float)
    e = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        n = max(2, int(np.linalg.norm(c - b) / step))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def outward(path, inside=CENTER):
    p = np.asarray(path, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    n = np.stack([t[:, 1], -t[:, 0]], 1)
    if ((p - np.asarray(inside, float)) * n).sum() < 0:
        n = -n
    return n


def even(path, step):
    p = np.asarray(path, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))]
    n = max(1, int(round(s[-1] / step)))
    at = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(at, s, p[:, q]) for q in range(p.shape[1])], 1), at


RAMP = [(312.5, 98.0), (319.0, 100.6), (325.0, 105.2), (329.6, 112.0), (331.6, 121.0), (331.6, 131.0), (329.8, 141.0), (325.6, 150.0), (318.8, 157.6), (309.6, 162.8), (299.4, 164.8), (289.0, 163.6), (279.6, 160.4)]


def ramp_line(step=2.0):
    p, s = even(curve(RAMP), step)
    k = np.clip(s / s[-1], 0, 1)
    e = 0.035
    rise = np.where(k < e, k * k / (2 * e), np.where(k > 1 - e, 1 - e - (1 - k) ** 2 / (2 * e), k - e / 2))
    return p, WARD + (HIGH - WARD) * rise / (1 - e), s
