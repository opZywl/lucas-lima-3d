from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy import fft
from scipy.ndimage import map_coordinates

WORKERS = 6


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


class Noise:
    def __init__(self, shape, seed, waves=5, count=26, tilt=1.0):
        rng = np.random.default_rng(seed)
        self.shape = shape
        k = rng.integers(-waves, waves + 1, (count, 3)).astype(np.float32)
        size = np.maximum(np.linalg.norm(k, axis=1), 1)
        self.k = k
        self.weight = (size ** -tilt).astype(np.float32)
        self.weight /= np.sqrt((self.weight ** 2).sum() / 2)
        self.phase = rng.uniform(0, 2 * np.pi, count).astype(np.float32)
        self.rate = (rng.normal(0, 1, count) * size ** 0.6).astype(np.float32)
        self.axes = [np.arange(n, dtype=np.float32) / n * 2 * np.pi for n in shape]

    def at(self, time):
        out = np.zeros(self.shape, np.complex64)
        for k, weight, phase, rate in zip(self.k, self.weight, self.phase, self.rate):
            x, y, z = (np.exp(1j * k[i] * self.axes[i]).astype(np.complex64) for i in range(3))
            out += weight * np.exp(1j * (phase + rate * time)).astype(np.complex64) * x[:, None, None] * y[None, :, None] * z[None, None, :]
        return out.real.astype(np.float32)


class Fluid:
    def __init__(self, shape, cell, fields):
        self.shape = shape
        self.cell = cell
        self.velocity = [np.zeros(shape, np.float32) for _ in range(3)]
        self.fields = {name: np.zeros(shape, np.float32) for name in fields}
        self.pool = ThreadPoolExecutor(WORKERS)
        self.index = np.meshgrid(*[np.arange(n, dtype=np.float32) for n in shape], indexing='ij', sparse=True)
        k = [2 * np.pi * np.fft.fftfreq(n, cell).astype(np.float32) for n in shape[:2]] + [2 * np.pi * np.fft.rfftfreq(shape[2], cell).astype(np.float32)]
        for axis, n in enumerate(shape):
            if axis < 2:
                k[axis][n // 2] = 0
            else:
                k[axis][-1] = 0
        self.wave = np.meshgrid(*k, indexing='ij', sparse=True)
        square = sum(w * w for w in self.wave)
        square[square == 0] = 1
        self.inverse = (1 / square).astype(np.float32)

    def project(self, swell=None):
        spectra = [fft.rfftn(v, workers=WORKERS) for v in self.velocity]
        flow = sum(1j * w * s for w, s in zip(self.wave, spectra))
        if swell is not None:
            flow = flow - fft.rfftn(swell, workers=WORKERS)
        pressure = -flow * self.inverse
        for axis in range(3):
            self.velocity[axis] = fft.irfftn(spectra[axis] - 1j * self.wave[axis] * pressure, s=self.shape, workers=WORKERS).astype(np.float32)

    def trace(self, dt):
        scale = dt / self.cell
        back = [i - v * scale for i, v in zip(self.index, self.velocity)]
        half = list(self.pool.map(lambda v: map_coordinates(v, [(i + b) * 0.5 for i, b in zip(self.index, back)], order=1, mode='grid-wrap'), self.velocity))
        return [i - v * scale for i, v in zip(self.index, half)], [i + v * scale for i, v in zip(self.index, half)]

    def carry(self, grids, back, ahead, sharp=True):
        def move(grid):
            first = map_coordinates(grid, back, order=1, mode='grid-wrap')
            if not sharp:
                return first
            again = map_coordinates(first, ahead, order=1, mode='grid-wrap')
            fixed = first + 0.5 * (grid - again)
            return np.clip(fixed, *self.extremes(grid, back))
        return list(self.pool.map(move, grids))

    def extremes(self, grid, back):
        i, j, k = (np.floor(b).astype(np.int32) % n for b, n in zip(back, self.shape))
        ii, jj, kk = ((a + 1) % n for a, n in zip((i, j, k), self.shape))
        low = grid[i, j, k]
        high = low.copy()
        for a, b, c in ((i, j, kk), (i, jj, k), (i, jj, kk), (ii, j, k), (ii, j, kk), (ii, jj, k), (ii, jj, kk)):
            value = grid[a, b, c]
            np.minimum(low, value, low)
            np.maximum(high, value, high)
        return low, high

    def slope(self, grid, axis):
        return (np.roll(grid, -1, axis) - np.roll(grid, 1, axis)) / (2 * self.cell)

    def curl(self):
        u, v, w = self.velocity
        return [self.slope(w, 1) - self.slope(v, 2), self.slope(u, 2) - self.slope(w, 0), self.slope(v, 0) - self.slope(u, 1)]

    def confine(self, strength, dt):
        spin = self.curl()
        size = np.sqrt(sum(s * s for s in spin))
        normal = [self.slope(size, a) for a in range(3)]
        length = np.sqrt(sum(n * n for n in normal)) + 1e-3
        normal = [n / length for n in normal]
        pull = strength * self.cell * dt
        self.velocity[0] += pull * (normal[1] * spin[2] - normal[2] * spin[1])
        self.velocity[1] += pull * (normal[2] * spin[0] - normal[0] * spin[2])
        self.velocity[2] += pull * (normal[0] * spin[1] - normal[1] * spin[0])

    def advance(self, dt, sharp=True):
        back, ahead = self.trace(dt)
        names = list(self.fields)
        flows = self.pool.submit(lambda: [map_coordinates(v, back, order=1, mode='grid-wrap') for v in self.velocity[:2]])
        rise = self.pool.submit(lambda: map_coordinates(self.velocity[2], back, order=1, mode='grid-wrap'))
        moved = self.carry(list(self.fields.values()), back, ahead, sharp)
        self.velocity = [*flows.result(), rise.result()]
        self.fields = dict(zip(names, moved))
