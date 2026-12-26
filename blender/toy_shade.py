import math

import numpy as np
from scipy.ndimage import map_coordinates

F = np.float32
STEP = 0.024
FAR = 0.3


class Air:
    def __init__(self, lo, hi, step=STEP):
        self.lo = np.array(lo, float)
        self.step = step
        self.n = tuple(int(math.ceil((b - a) / step)) + 1 for a, b in zip(lo, hi))
        self.d = np.full(self.n, FAR, F)

    def floor(self, y=0.0):
        rows = self.lo[1] + np.arange(self.n[1]) * self.step - y
        self.d = np.minimum(self.d, rows.astype(F)[None, :, None])

    def add(self, f, lo, hi, shift=(0, 0, 0)):
        shift = np.array(shift, float)
        a = np.maximum(np.floor((np.array(lo) + shift - FAR - self.lo) / self.step).astype(int), 0)
        b = np.minimum(np.ceil((np.array(hi) + shift + FAR - self.lo) / self.step).astype(int) + 1, self.n)
        if (b <= a).any():
            return
        axes = [self.lo[k] + np.arange(a[k], b[k]) * self.step - shift[k] for k in range(3)]
        grid = np.meshgrid(*axes, indexing='ij')
        shape = grid[0].shape
        flat = tuple(F(g.ravel()) for g in grid)
        total = len(flat[0])
        out = np.empty(total, F)
        for s in range(0, total, 400000):
            out[s:s + 400000] = f(tuple(c[s:s + 400000] for c in flat))
        region = self.d[a[0]:b[0], a[1]:b[1], a[2]:b[2]]
        np.minimum(region, out.reshape(shape), out=region)

    def read(self, p):
        q = ((p - self.lo) / self.step).T
        return map_coordinates(self.d, q, order=1, mode='nearest')


def fan(count=28):
    i = np.arange(count) + 0.5
    r = np.sqrt(i / count)
    a = i * math.pi * (3 - math.sqrt(5))
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


REACH = np.array([0.03, 0.055, 0.09, 0.14, 0.21, 0.31, 0.45])


def openness(air, v, n, reach=REACH, power=1.0, lift=0.012):
    up = np.where(np.abs(n[:, 1:2]) < 0.9, np.array([[0, 1.0, 0]]), np.array([[1.0, 0, 0]]))
    a = np.cross(up, n)
    a /= np.maximum(np.linalg.norm(a, axis=1), 1e-6)[:, None]
    b = np.cross(n, a)
    total = np.zeros(len(v))
    rays = fan()
    for x, y, z in rays:
        d = a * x + b * y + n * z
        block = np.zeros(len(v))
        for t in reach:
            gap = air.read(v + n * lift + d * t)
            shade = np.clip(1 - gap / (0.42 * t), 0, 1) * (1 - 0.72 * (t / reach[-1]))
            block = np.maximum(block, shade)
        total += block
    return np.clip(1 - total / len(rays) * power, 0, 1).astype(F)
