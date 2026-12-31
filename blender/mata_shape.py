import contextlib
import math
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dragons_sculpt import around, blob, rope
from dragons_shape import Drake
from life_shape import unit

HERE = os.path.dirname(os.path.abspath(__file__))


def hexed(text):
    return np.array([int(text[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def smooth(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blend(a, b, t):
    t = np.asarray(t, float)[..., None]
    return a * (1 - t) + b * t


def folded(p):
    return np.column_stack([np.abs(p[:, 0]), p[:, 1:]])


def near(p, path, room, f):
    path = np.asarray(path, float).reshape(-1, 3)
    out = np.full(len(p), 9.0)
    own = ((p > path.min(0) - room) & (p < path.max(0) + room)).all(1)
    if own.any():
        out[own] = f(p[own])
    return out


def cable(p, path, radii, flat=(1, 1, 1), room=0.8):
    return near(p, path, max(radii) + room, lambda q: rope(q, path, radii, 4, flat))


def lump(p, spot, r, turn=None, room=0.8):
    return near(p, [spot], max(r) + room, lambda q: blob(q, spot, r, turn))


class Seat:
    def __init__(self, spot, yaw=0.0, pitch=0.0, roll=0.0, size=1.0, side=1):
        self.spot = np.array((spot[0] * side, spot[1], spot[2]), float)
        self.turn = around(yaw * side, pitch, roll * side)
        self.size = size

    def put(self, points):
        return np.asarray(points, float) @ self.turn.T * self.size + self.spot

    def back(self, points):
        return (np.asarray(points, float) - self.spot) @ self.turn / self.size

    def way(self, vectors):
        return np.asarray(vectors, float) @ self.turn.T


class Beastie(Drake):
    def __init__(self, bones, level, dyes):
        super().__init__(bones, level, 0.5)
        self.dyes = {name: hexed(tone) if isinstance(tone, str) else tone for name, tone in dyes.items()}
        self.stool = None
        self.coat = 'fur'
        self.glow = 0.0
        self.kind = 0
        self.group = 'body'

    @contextlib.contextmanager
    def on(self, seat):
        before, self.stool = self.stool, seat
        yield seat
        self.stool = before

    @contextlib.contextmanager
    def dyed(self, tone=None, glow=None, kind=None, group=None):
        before = self.coat, self.glow, self.kind, self.group
        if tone is not None:
            self.coat = tone
        if glow is not None:
            self.glow = glow
        if kind is not None:
            self.kind = kind
        if group is not None:
            self.group = group
        yield self
        self.coat, self.glow, self.kind, self.group = before

    def add(self, points, faces, zone, tie, share=None, shut=None):
        points = np.asarray(points, float)
        if self.stool is not None:
            points = self.stool.put(points)
        piece = super().add(points, faces, 'fur' if not isinstance(zone, np.ndarray) else zone, tie, share, None)
        tone = self.coat if callable(self.coat) else self.dyes[self.coat]
        piece.tone = np.broadcast_to(tone(piece.points, piece.normals) if callable(tone) else tone, (len(points), 3)).copy()
        piece.glow = np.full(len(points), float(self.glow))
        piece.ember = np.zeros(len(points))
        piece.kind = self.kind
        piece.group = self.group
        return piece

    def skin(self, points, faces, normals, first, second, weight, tone):
        piece = super().add(points, faces, 'fur', 'hips' if 'hips' in self.index else next(iter(self.index)))
        index = self.index
        piece.joints = np.array([[index[a], index[b]] for a, b in zip(first, second)])
        piece.weights = np.asarray(weight, float)
        piece.normals = normals.copy()
        tri = piece.points[piece.faces]
        flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        if (flat * piece.normals[piece.faces].mean(1)).sum() < 0:
            piece.faces = piece.faces[:, ::-1]
        piece.tone = tone(points, normals)
        piece.glow = np.zeros(len(points))
        piece.ember = np.zeros(len(points))
        piece.kind = 0
        piece.group = 'body'
        return piece

    def ball(self, spot, r, tie, k=(1, 1, 1), n=10, rows=6, **turns):
        return self.bead(spot, r, 'fur', tie, n=n, rows=rows, k=k, **turns)

    def lock(self, path, wides, thick, tie, share=None, n=5, out=(0, 1, 0), far=3):
        path = np.asarray(path, float)
        wides = np.asarray(wides, float)
        way = unit(np.gradient(path, axis=0))
        count = far if self.level else n
        angle = np.linspace(0, math.tau, count, endpoint=False) + math.pi / 2
        out = np.asarray(out, float)
        rings = []
        for i in range(len(path)):
            up = unit(out - way[i] * (out @ way[i]))
            side = np.cross(way[i], up)
            rings.append(path[i] + np.cos(angle)[:, None] * side * wides[i] + np.sin(angle)[:, None] * up * wides[i] * thick)
        return self.loft(rings, 'fur', tie, share, (False, False))


STROKES = {
    'a': ([(0.2, 0.95), (0.55, 1.0), (0.75, 0.78), (0.75, 0)], [(0.75, 0.55), (0.36, 0.55), (0.14, 0.3), (0.32, 0.04), (0.6, 0.08), (0.75, 0.28)]),
    'c': ([(0.8, 0.84), (0.5, 1.0), (0.2, 0.84), (0.1, 0.5), (0.2, 0.16), (0.5, 0), (0.8, 0.16)],),
    'f': ([(0.78, 1.34), (0.5, 1.4), (0.36, 1.12), (0.36, 0)], [(0.06, 0.92), (0.72, 0.92)]),
    'h': ([(0.16, 1.4), (0.16, 0)], [(0.16, 0.72), (0.46, 1.0), (0.76, 0.78), (0.76, 0)]),
    'i': ([(0.36, 0.96), (0.36, 0)], [(0.36, 1.4), (0.36, 1.32)]),
    'l': ([(0.36, 1.4), (0.36, 0)],),
    'n': ([(0.16, 1.0), (0.16, 0)], [(0.16, 0.72), (0.46, 1.0), (0.76, 0.78), (0.76, 0)]),
    'r': ([(0.16, 1.0), (0.16, 0)], [(0.16, 0.66), (0.36, 0.94), (0.72, 1.0)]),
    't': ([(0.36, 1.34), (0.36, 0.2), (0.52, 0), (0.76, 0)], [(0.06, 0.96), (0.76, 0.96)]),
    'y': ([(0.1, 1.0), (0.44, 0.12)], [(0.8, 1.0), (0.26, -0.4)])
}
WIDTH = {'i': 0.56, 'l': 0.56, 'f': 0.8, 't': 0.84, 'r': 0.8}


def word(text, bold=0.11):
    points, faces, pen = [], [], 0.0
    for letter in text:
        for line in STROKES[letter]:
            line = np.array(line, float) + (pen, 0)
            for a, b in zip(line[:-1], line[1:]):
                way = (b - a) / np.linalg.norm(b - a)
                side = np.array((-way[1], way[0])) * bold
                a, b = a - way * bold * 0.7, b + way * bold * 0.7
                base = len(points)
                points += [a - side, b - side, b + side, a + side]
                faces += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
        pen += WIDTH.get(letter, 1.0) - 0.02
    points = np.array(points)
    middle = (points.min(0) + points.max(0)) / 2
    return points - (middle[0], 0.5), np.array(faces), float(np.ptp(points[:, 0]))
