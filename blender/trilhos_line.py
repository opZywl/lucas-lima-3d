import json
import math
import os

import numpy as np

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = json.load(open(os.path.join(HOME, 'shared', 'layout.json'), encoding='utf8'))
MERE = LAYOUT['meres'][0]['level']


def heading(tx, tz):
    return math.atan2(-tx, -tz)


class Line:
    def __init__(self):
        p = np.array(LAYOUT['rails'][0]['points'], float)
        gaps = np.hypot(*(np.roll(p, -1, 0) - p)[:, [0, 2]].T)
        self.points, self.marks = p, np.r_[0, np.cumsum(gaps)]
        self.long = float(self.marks[-1])

    def _find(self, s):
        s = np.mod(np.asarray(s, float), self.long)
        i = np.clip(np.searchsorted(self.marks, s, 'right') - 1, 0, len(self.points) - 1)
        return i, (s - self.marks[i]) / (self.marks[i + 1] - self.marks[i])

    def _four(self, i):
        n = len(self.points)
        return (self.points[(i + k) % n] for k in (-1, 0, 1, 2))

    def spot(self, s):
        i, t = self._find(s)
        t = t[..., None]
        a, b, c, d = self._four(i)
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)

    def way(self, s):
        i, t = self._find(s)
        t = t[..., None]
        a, b, c, d = self._four(i)
        v = 0.5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t ** 2)
        flat = np.hypot(v[..., 0], v[..., 2])[..., None]
        return v / flat

    def side(self, s):
        w = self.way(s)
        return np.stack([-w[..., 2], np.zeros_like(w[..., 0]), w[..., 0]], -1)

    def at(self, s, u=0.0, y=0.0, level=None):
        s, u, y = np.broadcast_arrays(np.asarray(s, float), np.asarray(u, float), np.asarray(y, float))
        p = self.spot(s) + self.side(s) * u[..., None]
        p[..., 1] = p[..., 1] + y if level is None else level
        return p

    def high(self, s):
        return self.spot(s)[..., 1]

    def yaw(self, s):
        w = self.way(float(s))
        return heading(float(w[0]), float(w[2]))
