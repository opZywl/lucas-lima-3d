import numpy as np
from costa_field import F4, Grid, around, blur, noise, smooth


def swell(mask, steps):
    for k in range(steps):
        grown = mask.copy()
        for axis in (range(3) if k % 2 == 0 else (0, 2, 1)):
            base = mask if k % 2 == 0 else grown.copy()
            head, tail = [slice(None)] * 3, [slice(None)] * 3
            head[axis], tail[axis] = slice(1, None), slice(None, -1)
            grown[tuple(head)] |= base[tuple(tail)]
            grown[tuple(tail)] |= base[tuple(head)]
        mask = grown
    return mask


def prune(g, field, thin=1.15, low=5.0):
    v = g.voxel
    steps = max(1, int(round(thin / v)))
    solid = field < 0
    keep = swell(~swell(~solid, steps), steps + 2)
    keep |= np.broadcast_to(g.y < low, keep.shape)
    cut = (0.5 - blur(keep.astype(F4), 2)) * 5 * v
    return np.maximum(field, cut).astype(F4)


class Turf:
    def __init__(self, g, field, spec):
        self.g = g
        options = {'thick': 1.25, 'over': 1.7, 'droop': 1.3, 'slope': 1.05, 'low': 7.0, **(spec['turf'] if isinstance(spec.get('turf'), dict) else {})}
        options['thick'] *= 1.15
        options['droop'] *= 1.4
        self.options = options
        v = g.voxel
        solid = field < 0
        some = solid.any(1)
        top = g.n[1] - 1 - np.argmax(solid[:, ::-1, :], axis=1)
        top = np.clip(top, 0, g.n[1] - 2)
        a = np.take_along_axis(field, top[:, None, :], 1)[:, 0, :]
        b = np.take_along_axis(field, top[:, None, :] + 1, 1)[:, 0, :]
        height = g.lo[1] + (top + np.clip(a / np.minimum(a - b, -1e-4), 0, 1)) * v
        self.rock = height = np.where(some, height, -50).astype(F4)
        gap = []
        for axis in (0, 1):
            ahead = np.abs(np.roll(height, -1, axis) - height)
            behind = np.abs(np.roll(height, 1, axis) - height)
            gap.append(np.minimum(ahead, behind) / v)
        slope = np.sqrt(gap[0] ** 2 + gap[1] ** 2)
        seat = some & (height > options['low']) & (slope < options['slope'])
        for grow in (np.minimum, np.minimum, np.maximum, np.maximum, np.maximum, np.minimum):
            seat = around(seat, False, grow) if grow is np.maximum else around(seat, True, grow)
        seat &= some & (height > options['low'] - 1)
        self.any = bool(seat.sum() > 20)
        if not self.any:
            return
        level = np.where(seat, height, -999).astype(F4)
        level = self._settle(level, seat)
        steps = max(1, int(round(options['over'] / v)))
        region = seat
        for _ in range(steps):
            spread = around(level, -999, np.maximum) - 0.10 * v
            fresh = ~region & (spread > -500)
            level = np.where(fresh, spread, level)
            region = region | fresh
        wall = some & (height > around(level, -999, np.maximum) + 1.2) & ~region
        inner = region | (wall & (around(region.astype(F4), 0, np.maximum) > 0))
        depth = np.zeros(region.shape, F4)
        core = inner.copy()
        for k in range(14):
            depth += core
            core = around(core, False, np.minimum)
            if k % 2:
                core = core & np.roll(core, 1, 0) & np.roll(core, -1, 1)
        rim = blur(depth * v, 2, (0, 1))
        self.rim = np.where(region | (rim > 0), rim, 0).astype(F4)
        filled = level
        for _ in range(4):
            spread = around(filled, -999, np.maximum)
            filled = np.where(filled < -500, spread, filled)
        self.level = blur(np.where(filled < -500, 0, filled), 1, (0, 1)).astype(F4)
        self.region = region
        self.seed = spec['seed']

    def _settle(self, level, seat):
        out = level
        for _ in range(2):
            total, count = np.where(seat, out, 0), seat.astype(F4)
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                near = np.roll(out, (dx, dz), (0, 1))
                good = seat & np.roll(seat, (dx, dz), (0, 1)) & (np.abs(near - out) < 1.4)
                total = total + np.where(good, near, 0)
                count = count + good
            out = np.where(seat, total / np.maximum(count, 1), -999).astype(F4)
        return out

    def _map(self, field, x, z):
        g = self.g
        u, w = (x - g.lo[0]) / g.voxel, (z - g.lo[2]) / g.voxel
        i, k = np.clip(np.floor(u).astype('i4'), 0, g.n[0] - 2), np.clip(np.floor(w).astype('i4'), 0, g.n[2] - 2)
        a, c = np.clip(u - i, 0, 1), np.clip(w - k, 0, 1)
        return (field[i, k] * (1 - a) + field[i + 1, k] * a) * (1 - c) + (field[i, k + 1] * (1 - a) + field[i + 1, k + 1] * a) * c

    def slab(self, x, z):
        o = self.options
        rim, level = self._map(self.rim, x, z), self._map(self.level, x, z)
        flat = np.zeros_like(x)
        lobes = noise(x, flat, z, 5.2, self.seed + 91, 2)
        thick = o['thick'] * (1 + 0.35 * noise(x, flat, z, 7.5, self.seed + 92))
        e = rim - 0.55 * self.g.voxel + lobes * 0.35
        round_ = np.sqrt(np.clip(1 - (1 - np.clip(e / 1.15, 0, 1)) ** 2, 0, 1))
        half = np.where(e > 0, 0.5 * thick * round_, 0)
        droop = o['droop'] * (0.6 + 0.8 * lobes + 0.2 * noise(x, flat, z, 3.0, self.seed + 93)) * (1 - smooth(0.0, 2.9, e))
        hang = np.maximum(droop, -0.3)
        half = half * np.sqrt(1 + (0.62 * np.maximum(hang, 0) * smooth(2.9, 0.4, e)) ** 2)
        middle = level + 0.42 - 0.5 * thick - hang + 0.22 * noise(x, flat, z, 3.4, self.seed + 94, 2)
        return middle.astype(F4), half.astype(F4), e.astype(F4)

    def at(self, points):
        if not self.any:
            return np.full(len(points), 9.0, F4)
        middle, half, e = self.slab(points[:, 0], points[:, 2])
        return np.where(e > -1.5, np.maximum(np.abs(points[:, 1] - middle) - half, -e * 0.5), 9.0).astype(F4)

    def volume(self, voxel):
        g = self.g
        found = np.argwhere(self.region)
        lo, hi = found.min(0) - 3, found.max(0) + 4
        levels = self.level[self.region]
        grid = Grid((g.lo[0] + lo[0] * g.voxel, levels.min() - 5, g.lo[2] + lo[1] * g.voxel), (g.lo[0] + hi[0] * g.voxel, levels.max() + 3, g.lo[2] + hi[1] * g.voxel), voxel)
        x, z = np.meshgrid(grid.ax[0], grid.ax[2], indexing='ij')
        middle, half, e = self.slab(x, z)
        field = np.maximum(np.abs(grid.y - middle[:, None, :]) - half[:, None, :], -e[:, None, :] * 0.6)
        return grid, np.minimum(field, 4).astype(F4)
