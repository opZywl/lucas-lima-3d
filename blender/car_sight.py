import math, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def sphere(count, radius, center=(0, 0.9, 0)):
    k = np.arange(count) + 0.5
    y = 1 - 2 * k / count
    a = k * math.pi * (3 - math.sqrt(5))
    r = np.sqrt(1 - y * y)
    return np.stack([r * np.cos(a), y, r * np.sin(a)], 1) * radius + np.asarray(center, float)


def shell(count, half, center, pad):
    d = sphere(count, 1.0, (0, 0, 0))
    box = np.asarray(half, float)
    return d * (1 / np.abs(d / box).max(1))[:, None] + d * pad + np.asarray(center, float)


def tree(parts):
    verts, faces, base = [], [], 0
    for p in parts:
        verts.append(p.v)
        faces += [tuple(int(i) + base for i in f if i >= 0) for f in p.f]
        base += len(p.v)
    return BVHTree.FromPolygons([tuple(v) for v in np.concatenate(verts)], faces)


def eyes():
    seats = [(x, y, z) for x in (-0.38, 0.0, 0.38) for y in (1.30, 1.50) for z in (-0.35, 0.10, 0.60, 1.20)]
    return np.concatenate([sphere(200, 5.0), shell(220, (1.0, 1.0, 2.15), (0, 0.98, 0), 0.7), np.array(seats)])


def spots(v, n, lift):
    c = v.mean(0)
    edge = (v + np.roll(v, -1, 0)) / 2
    return np.concatenate([[c], c + (v - c) * 0.93, c + (edge - c) * 0.93]) + n * lift, c


def visible(v, eyes, blocker, lift=0.0008):
    n = sum(np.cross(v[k] - v[0], v[k + 1] - v[0]) for k in range(1, len(v) - 1))
    size = np.linalg.norm(n)
    if size < 1e-12:
        return False
    n = n / size
    points, c = spots(v, n, lift)
    away = eyes - c
    facing = (away @ n) / np.linalg.norm(away, axis=1)
    order = np.argsort(-facing)
    order = order[facing[order] > 0.02]
    for s in points:
        origin = Vector(s)
        for d in eyes[order] - s:
            reach = math.sqrt(d @ d)
            if blocker.ray_cast(origin, Vector(d / reach), reach - 0.01)[0] is None:
                return True
    return False


def look(part, marks, eyes, blocker, until, shifts=((0, 0, 0),)):
    for i in np.flatnonzero(marks < 0):
        if time.time() > until:
            return False
        v = part.v[part.f[i][part.f[i] >= 0]]
        marks[i] = any(visible(v + np.array(shift, float), eyes, blocker) for shift in shifts)
    return True
