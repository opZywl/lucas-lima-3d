import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dragons_sculpt import hermite, melt, nets, seated, slope, steps, thinned
from life_shape import TAU, unit


def flow(points, count):
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, count)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    v = np.linspace(0, len(p) - 1, count)
    i = np.minimum(v.astype(int), len(p) - 2)
    t = (v - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


def spun(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cx, sx, cz, sz = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


class Clay:
    def __init__(self):
        self.parts = []

    def _add(self, own, low, high, melting, cut=False, twin=False):
        room = melting + 0.35
        self.parts.append((own, np.asarray(low, float) - room, np.asarray(high, float) + room, melting, cut))
        if twin:
            flip = np.array((-1.0, 1, 1))
            lo, hi = np.asarray(low, float) * flip, np.asarray(high, float) * flip
            self.parts.append((lambda p: own(p * flip), np.minimum(lo, hi) - room, np.maximum(lo, hi) + room, melting, cut))
        return self

    def rope(self, path, radii, melting=0.5, flat=(1, 1, 1), fine=5, cut=False, twin=False):
        path, radii, flat = np.asarray(path, float), np.asarray(radii, float), np.asarray(flat, float)
        count = (len(path) - 1) * fine + 1
        line = flow(path, count)
        wide = np.interp(np.linspace(0, 1, count), np.linspace(0, 1, len(radii)), radii)

        def own(p):
            q, spots = p / flat, line / flat
            best = np.full(len(p), np.inf)
            for a, b, r, s in zip(spots[:-1], spots[1:], wide[:-1], wide[1:]):
                way = b - a
                t = np.clip(((q - a) @ way) / max(way @ way, 1e-9), 0, 1)
                off = q - a - t[:, None] * way
                best = np.minimum(best, np.sqrt((off * off).sum(1)) - (r + (s - r) * t))
            return best * flat.min()

        reach = wide[:, None] * flat
        return self._add(own, (line - reach).min(0), (line + reach).max(0), melting, cut, twin)

    def blob(self, at, r, melting=0.5, turn=None, cut=False, twin=False):
        at, r = np.asarray(at, float), np.asarray(r, float)

        def own(p):
            q = p - at
            if turn is not None:
                q = q @ turn
            a = np.sqrt(((q / r) ** 2).sum(1))
            b = np.maximum(np.sqrt(((q / (r * r)) ** 2).sum(1)), 1e-9)
            return np.where(a > 1e-6, a * (a - 1) / b, -r.min())

        room = np.full(3, r.max()) if turn is not None else r
        return self._add(own, at - room, at + room, melting, cut, twin)

    def hull(self, table, melting=0.5, power=2.0):
        table = np.asarray(table, float)
        table = table[np.argsort(table[:, 0])]
        stops = table[:, 0]

        def own(p):
            z = np.clip(p[:, 2], stops[0], stops[-1])
            yc, w, up, dn = (hermite(z, stops, table[:, i]) for i in range(1, 5))
            dy = p[:, 1] - yc
            h = np.where(dy > 0, up, dn)
            k = np.maximum((np.abs(p[:, 0] / w) ** power + np.abs(dy / h) ** power) ** (1 / power), 1e-6)
            size = np.hypot(p[:, 0], dy)
            body = np.where(k > 0.02, size * (1 - 1 / k), -np.minimum(w, h))
            over = np.abs(p[:, 2] - z)
            return np.where(over > 0, np.hypot(np.maximum(body, 0), over), body)

        wide = table[:, 2].max()
        low = (-wide, (table[:, 1] - table[:, 4]).min(), stops[0])
        high = (wide, (table[:, 1] + table[:, 3]).max(), stops[-1])
        return self._add(own, low, high, melting)

    def __call__(self, p):
        out = np.full(len(p), 9.0)
        for own, low, high, melting, cut in self.parts:
            near = ((p > low) & (p < high)).all(1)
            if not near.any():
                continue
            v = own(p[near])
            out[near] = -melt(-out[near], v, melting) if cut else melt(out[near], v, melting)
        return out


def ranked(points, faces):
    tri = points[faces]
    return np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])


def tube(path, radii, sides=7, tip=True, flat=None, lead=None):
    path, radii = np.asarray(path, float), np.asarray(radii, float)
    way = unit(np.gradient(path, axis=0))
    ref = np.asarray(lead, float) if lead is not None else np.array((0.0, 0, 1) if abs(way[len(way) // 2][2]) < 0.8 else (0.0, 1, 0))
    up = unit(ref - way[0] * (ref @ way[0]))
    rings, ups = [], []
    a = np.linspace(0, TAU, sides, endpoint=False)
    for i in range(len(path)):
        up = unit(up - way[i] * (up @ way[i]))
        side = np.cross(way[i], up)
        k = 1.0 if flat is None else flat
        rings.append(path[i] + (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up * k) * radii[i])
        ups.append(up)
    points = np.concatenate(rings)
    faces = []
    for i in range(len(path) - 1):
        for j in range(sides):
            p, q, r, s = i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j
            faces += [(p, q, r), (p, r, s)]
    if tip:
        points = np.vstack([points, path[-1] + way[-1] * radii[-1]])
        last = (len(path) - 1) * sides
        faces += [(last + j, last + (j + 1) % sides, len(points) - 1) for j in range(sides)]
    faces = np.array(faces)
    flat_ = ranked(points, faces)
    middle = points[faces].mean(1)
    near = path[np.argmin(((middle[:, None] - path[None]) ** 2).sum(2), 1)]
    if (flat_ * (middle - near)).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces


def ball(at, r, sides=12, rows=8, k=(1, 1, 1), turn=None):
    t = np.linspace(0, math.pi, rows + 1)
    a = np.linspace(0, TAU, sides, endpoint=False)
    points = np.array([(0, 1, 0)] + [(math.sin(q) * math.cos(w), math.cos(q), math.sin(q) * math.sin(w)) for q in t[1:-1] for w in a] + [(0, -1, 0)], float)
    faces = []
    last = len(points) - 1
    for j in range(sides):
        j2 = (j + 1) % sides
        faces.append((0, 1 + j2, 1 + j))
        faces.append((last, last - sides + j, last - sides + j2))
        for i in range(rows - 2):
            p, q = 1 + i * sides, 1 + (i + 1) * sides
            faces += [(p + j, p + j2, q + j2), (p + j, q + j2, q + j)]
    local = points * np.asarray(k, float) * r
    if turn is not None:
        local = local @ turn.T
    points, faces = local + np.asarray(at, float), np.array(faces)
    if (ranked(points, faces) * (points[faces].mean(1) - np.asarray(at, float))).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces


def smoothed(points, faces):
    flat = ranked(points, faces)
    out = np.zeros_like(points)
    for i in range(3):
        np.add.at(out, faces[:, i], flat)
    return unit(out)


def eased(raw, faces, rounds):
    edge = np.concatenate([faces[:, [i, (i + 1) % 3]] for i in range(3)])
    edge = np.concatenate([edge, edge[:, ::-1]])
    many = np.zeros(len(raw))
    np.add.at(many, edge[:, 0], 1)
    for _ in range(rounds):
        total = np.zeros_like(raw)
        np.add.at(total, edge[:, 0], raw[edge[:, 1]])
        raw = raw * 0.4 + total / np.maximum(many, 1)[:, None] * 0.6
    return raw
