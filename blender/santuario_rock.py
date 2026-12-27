import math

import numpy as np

from santuario_clay import Piece, box, cut, egg, join, limb, meet, shell, simplify, divide
from santuario_plan import DEG, END, HALF, ISLE, LEDGES, NESTS, WALL, around, polar, smooth, way

TUNNEL = [(70.0, 6.0), (61.0, 6.0), (50.0, 5.0), (42.0, 2.0), (34.0, -3.0), (28.0, -7.0)]
WIDE = 6.0
TALL = 8.0


def wobble(t, y):
    a = t * DEG
    return np.sin(a * 5 + 0.6) * 0.8 + np.sin(a * 9 - y * 0.12) * 0.5 + np.sin(a * 2 + 1.7) * 1.1


def strata(t, y):
    return y + wobble(t, y) * 0.9


def inner(t, y):
    a = t * DEG
    s = strata(t, y)
    tri = np.abs((s / 5.4) % 1 - 0.5) * 2
    step = smooth(0.18, 0.62, tri)
    slow = 0.5 + 0.5 * np.sin(a * 7 + np.sin(y * 0.11) * 1.4)
    calm = 1 - 0.75 * smooth(27, 35, y)
    return WALL + (0.25 + 1.25 * step + 0.95 * slow) * calm


def outer(t, y):
    a = t * DEG
    s = strata(t + 40, y)
    base = np.interp(y, [-12, 0, 8, 26, 36, 40], [47.5, 45.4, 44.6, 42.4, 40.2, 39.4])
    return base + 0.7 * np.sin(a * 11 + y * 0.16) * smooth(40, 20, y) + 0.8 * smooth(0.3, 0.7, np.abs((s / 6.5) % 1 - 0.5) * 2) * smooth(38, 28, y)


def channel(x, y, z):
    best = np.full(np.shape(x), 1e3)
    for (ax, az), (bx, bz) in zip(TUNNEL[:-1], TUNNEL[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - dx * t, z - az - dz * t))
    side = best - WIDE
    roof = y - (TALL - 2.6 * (np.clip(best, 0, WIDE) / WIDE) ** 2.6)
    return meet(side, roof, 1.6)


def ledge(r, t, y):
    out = np.full(np.shape(r), 1e3)
    for turn in (0, 360):
        v = t + turn
        inside = (v > 48) & (v < END + 1)
        rr, yy = way(np.clip(v, 50, END))
        edge = rr - HALF - 0.7
        deep = 1.5 + 3.4 * smooth(0, 7.5, r - edge) + 40 * smooth(172, 118, v) ** 2
        d = np.maximum(edge - r, np.maximum(y - yy + 0.12, yy - deep - y))
        ends = np.maximum(50 - v, v - END) * DEG * np.maximum(r, 8)
        d = np.maximum(d, ends)
        out = np.where(inside | (d < 1e2), np.minimum(out, np.where(inside | (np.abs(ends) < 6), d, 1e3)), out)
    return out


def notch(x, y, z):
    out = polar(1, 170)
    u = x * out[0] + z * out[2]
    v = -x * out[2] + z * out[0]
    return u, v


def air(x, y, z):
    r = np.hypot(x, z)
    t = np.degrees(np.arctan2(z, x)) % 360
    out = np.minimum(r - inner(t, y), channel(x, y, z))
    for deg, rr, yy in NESTS:
        qx, _, qz = polar(rr + 2.4, deg)
        out = np.minimum(out, egg(x - qx, y - yy - 0.2, z - qz, (4.7, 5.4, 4.7)))
    u, v = notch(x, y, z)
    out = np.minimum(out, np.maximum(np.maximum(np.abs(v) - 6.4, 35.6 - y), np.maximum(27 - u, u - 41.6)))
    return np.minimum(out, np.maximum(np.maximum(np.abs(z + 7.5) - 4.3, np.abs(y - 21.4) - 4.6), np.maximum(30 - x, x - 41.4)))


def rock(x, y, z):
    r = np.hypot(x, z)
    t = np.degrees(np.arctan2(z, x)) % 360
    body = meet(r - outer(t, y), y - 38.3 - 0.5 * np.sin(t * DEG * 6), 1.4)
    a = around(t, 0)
    rim = 60.5 + 1.2 * np.sin(z * 0.6) - 0.10 * np.abs(z)
    shelf = np.maximum(np.maximum(r - rim + 0.35 * np.maximum(y, 0) + 0.5 * np.sin(y * 1.9 + z * 0.3), 36 - r), np.maximum(np.maximum(-26 - z, z - 24) + 0.12 * y, y - 7.7 + 0.3 * np.sin(x * 0.5) * np.sin(z * 0.45)))
    body = join(body, shelf, 2.4)
    hollow = np.maximum(r - inner(t, y), -5.2 - y)
    solid = cut(body, hollow, 0.5)
    solid = join(solid, np.maximum(ledge(r, t, y), r - 38), 0.9)
    for deg, rr, yy, size in LEDGES:
        px, _, pz = polar(rr, deg)
        solid = join(solid, egg(x - px, y - yy + size * 0.42, z - pz, (size, size * 0.42, size)), 1.0)
    for deg, rr, yy in NESTS:
        px, _, pz = polar(rr + 0.8, deg)
        solid = join(solid, np.maximum(egg(x - px, y - yy + 0.1, z - pz, (4.6, 3.4, 4.6)), y - yy), 1.0)
        qx, _, qz = polar(rr + 2.4, deg)
        solid = cut(solid, np.maximum(egg(x - qx, y - yy - 0.2, z - qz, (4.7, 5.4, 4.7)), yy - y), 0.6)
    ix, _, iz = polar(ISLE[1], ISLE[0])
    solid = join(solid, np.maximum(np.hypot(x - ix, z - iz) - ISLE[2] - 0.35 * np.maximum(0.9 - y, 0) ** 1.4 + 0.4 * np.sin(np.arctan2(z - iz, x - ix) * 4 + y), y - 0.95), 0.6)
    solid = cut(solid, np.maximum(channel(x, y, z), -5.2 - y), 0.8)
    deck = box(x - 38.5, y - 15.95, z + 7.5, (7.6, 1.55, 4.3), 0.3)
    corbel = np.maximum(limb(x, y, z, (37, 9.5, -7.5), (44.5, 15.4, -7.5), 3.4, 2.0), y - 17.4)
    solid = join(solid, np.maximum(join(deck, corbel, 1.2), 33.2 - r), 0.8)
    gate = np.maximum(meet(np.abs(z + 7.5) - 4.2, y - 24.4 + 0.16 * (z + 7.5) ** 2, 1.2), np.maximum(17.5 - y, np.maximum(30 - x, x - 60)))
    solid = cut(solid, gate, 0.4)
    u, v = notch(x, y, z)
    sill = np.maximum(box(u - 37.6, y - 34.4, v, (4.6, 2.1, 6.4), 0.4), 27 - r)
    solid = join(solid, sill, 0.8)
    exit_ = np.maximum(np.maximum(np.abs(v) - 5.6 - 0.06 * (y - 36.5), 36.5 - y), 27 - u)
    solid = cut(solid, exit_, 0.4)
    return solid


def deep(x, y, z):
    return rock(x, y, z)


def build(h=0.9):
    raw = shell(deep, (-50, -7, -50), (64, 41.5, 50), h, 1)
    line = lambda p: air(p[:, 0], p[:, 1], p[:, 2]) - 0.6
    within, beyond = divide(raw, line(raw.points), line)
    deep_ = lambda piece, low: piece.take(piece.points[piece.tris].mean(1)[:, 1] > low)
    return deep_(within, -4.2), deep_(beyond, -5.5)
