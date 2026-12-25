import math
import numpy as np

F4 = np.float32
_lattice = np.random.default_rng(20).uniform(-1, 1, (32, 32, 32)).astype(F4)
_table = np.random.default_rng(77).random(65536 + 64).astype(F4)
_K1, _K2, _K3, _MASK = np.int32(73856093), np.int32(19349663), np.int32(83492791), np.int32(65535)
np.seterr(over='ignore')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def index(a, b, c=0, salt=0):
    n = a * _K1 ^ b * _K2
    if isinstance(c, np.ndarray):
        n = n ^ c * _K3
    return (n + np.int32((c * 40503 if not isinstance(c, np.ndarray) else 0) + salt * 7919 & 0x3ffffff) ^ n >> np.int32(11)) & _MASK


def chance(a, b, c=0, salt=0):
    return _table[index(a, b, c, salt)]


def noise(x, y, z, size, seed=0, octaves=1, gain=0.5):
    total, amp, norm = 0.0, 1.0, 0.0
    for k in range(octaves):
        s = size / 2 ** k
        u = (0.80 * x + 0.12 * y + 0.59 * z) / s + seed * 7.13 + k * 3.7
        v = (0.97 * y - 0.17 * x + 0.11 * z) / s + seed * 3.31 + k * 9.1
        w = (-0.58 * x + 0.05 * y + 0.81 * z) / s + seed * 5.77 + k * 5.3
        fu, fv, fw = np.floor(u), np.floor(v), np.floor(w)
        a, b, c = u - fu, v - fv, w - fw
        a, b, c = (q * q * (3 - 2 * q) for q in (a, b, c))
        i, j, l = fu.astype('i4') & 31, fv.astype('i4') & 31, fw.astype('i4') & 31
        i1, j1, l1 = (i + 1) & 31, (j + 1) & 31, (l + 1) & 31
        g = _lattice
        lo = (g[i, j, l] * (1 - a) + g[i1, j, l] * a) * (1 - b) + (g[i, j1, l] * (1 - a) + g[i1, j1, l] * a) * b
        hi = (g[i, j, l1] * (1 - a) + g[i1, j, l1] * a) * (1 - b) + (g[i, j1, l1] * (1 - a) + g[i1, j1, l1] * a) * b
        total = total + amp * (lo * (1 - c) + hi * c)
        norm += amp
        amp *= gain
    return total / norm * 1.6


def coarse(fn, arrays, step=4):
    full = np.broadcast_shapes(*(a.shape for a in arrays))
    out = np.asarray(fn(*(a[tuple(slice(None, None, step) if n > 1 else slice(None) for n in a.shape)] for a in arrays)), F4)
    for axis in range(3):
        n = full[axis]
        if out.shape[axis] == n:
            continue
        at = np.arange(n, dtype=F4) / step
        i = np.minimum(at.astype('i4'), out.shape[axis] - 1)
        j = np.minimum(i + 1, out.shape[axis] - 1)
        f = (at - i).reshape([-1 if k == axis else 1 for k in range(3)])
        out = np.take(out, i, axis) * (1 - f) + np.take(out, j, axis) * f
    return out


class Cells:
    def __init__(self, u, v, size, seed, jitter=0.82):
        u, v = (u / size).astype(F4), (v / size).astype(F4)
        iu, iv = np.floor(u).astype('i4'), np.floor(v).astype('i4')
        near = np.full(u.shape, 99, F4)
        next_ = near.copy()
        best = np.zeros(u.shape, 'i4')
        self.u, self.v = near.copy(), near.copy()
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                a, b = iu + np.int32(di), iv + np.int32(dj)
                at = index(a, b, 1, seed)
                cu = a + F4(0.5 - jitter / 2) + _table[at] * F4(jitter)
                cv = b + F4(0.5 - jitter / 2) + _table[at + 1] * F4(jitter)
                d = (cu - u) ** 2 + (cv - v) ** 2
                hit = d < near
                next_ = np.where(hit, near, np.minimum(next_, d))
                near = np.where(hit, d, near)
                best = np.where(hit, at, best)
                self.u, self.v = np.where(hit, cu, self.u), np.where(hit, cv, self.v)
        self.edge = (np.sqrt(next_) - np.sqrt(near)) * F4(0.5 * size)
        self.u, self.v = self.u * F4(size), self.v * F4(size)
        self.id = best

    def pick(self, salt, layer=0):
        return _table[(self.id * np.int32(40503) + np.int32(salt * 7919) + (layer * np.int32(2654435) if isinstance(layer, np.ndarray) else np.int32(layer)) ^ self.id >> np.int32(3)) & _MASK]


def facets(x, y, z, size, seed, squash=1.0):
    u, v, w = (x / size).astype(F4), (y / (size * squash)).astype(F4), (z / size).astype(F4)
    iu, iv, iw = np.floor(u).astype('i4'), np.floor(v).astype('i4'), np.floor(w).astype('i4')
    near = np.full(u.shape, 99, F4)
    best = np.zeros(u.shape, 'i4')
    eu, ev, ew = near.copy(), near.copy(), near.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            for dk in (-1, 0, 1):
                a, b, c = iu + np.int32(di), iv + np.int32(dj), iw + np.int32(dk)
                at = index(a, b, c, seed)
                au = u - a - F4(0.08) - _table[at] * F4(0.84)
                av = v - b - F4(0.08) - _table[at + 1] * F4(0.84)
                aw = w - c - F4(0.08) - _table[at + 2] * F4(0.84)
                d = au * au + av * av + aw * aw
                hit = d < near
                near = np.where(hit, d, near)
                best = np.where(hit, at, best)
                eu, ev, ew = np.where(hit, au, eu), np.where(hit, av, ev), np.where(hit, aw, ew)
    nx, ny, nz, lift = (_table[best + k] for k in (3, 4, 5, 6))
    return ((nx * 2 - 1) * eu + (ny * 2 - 1) * ev + (nz * 2 - 1) * ew) * F4(1.5) + (lift - F4(0.5)) * F4(0.8)


def blur(a, rounds=1, axes=(0, 1, 2)):
    for _ in range(rounds):
        for axis in axes:
            lo = np.concatenate([np.take(a, [0], axis), np.take(a, range(a.shape[axis] - 1), axis)], axis)
            hi = np.concatenate([np.take(a, range(1, a.shape[axis]), axis), np.take(a, [-1], axis)], axis)
            a = (lo + hi) * 0.25 + a * 0.5
    return a


def shifted(a, dx, dz, fill):
    out = np.full_like(a, fill)
    nx, nz = a.shape
    out[max(0, dx):nx + min(0, dx), max(0, dz):nz + min(0, dz)] = a[max(0, -dx):nx + min(0, -dx), max(0, -dz):nz + min(0, -dz)]
    return out


def around(a, fill, grow):
    out = a
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        out = grow(out, shifted(a, dx, dz, fill))
    return out


class Grid:
    def __init__(self, lo, hi, voxel):
        self.lo = np.array(lo, F4)
        self.voxel = voxel
        self.n = tuple(int(math.ceil((b - a) / voxel)) + 1 for a, b in zip(lo, hi))
        self.ax = [(self.lo[i] + np.arange(self.n[i], dtype=F4) * voxel).astype(F4) for i in range(3)]
        self.x = self.ax[0][:, None, None]
        self.y = self.ax[1][None, :, None]
        self.z = self.ax[2][None, None, :]

    def full(self, value):
        return np.full(self.n, value, F4)

    def sample(self, field, p, outside=9.0):
        q = (p - self.lo) / self.voxel
        i = np.floor(q).astype('i4')
        good = ((i >= 0) & (i < np.array(self.n) - 1)).all(1)
        i = np.clip(i, 0, np.array(self.n) - 2)
        f = np.clip(q - i, 0, 1).astype(F4)
        x, y, z = i.T
        a, b, c = f.T
        lo = (field[x, y, z] * (1 - a) + field[x + 1, y, z] * a) * (1 - b) + (field[x, y + 1, z] * (1 - a) + field[x + 1, y + 1, z] * a) * b
        hi = (field[x, y, z + 1] * (1 - a) + field[x + 1, y, z + 1] * a) * (1 - b) + (field[x, y + 1, z + 1] * (1 - a) + field[x + 1, y + 1, z + 1] * a) * b
        return np.where(good, lo * (1 - c) + hi * c, outside)

    def gradient(self, field, p, h=None):
        h = h or self.voxel
        out = np.empty_like(p)
        for axis in range(3):
            e = np.zeros(3, F4)
            e[axis] = h
            out[:, axis] = self.sample(field, p + e) - self.sample(field, p - e)
        length = np.linalg.norm(out, axis=1, keepdims=True)
        return out / np.maximum(length, 1e-6)
