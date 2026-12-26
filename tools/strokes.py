import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIDE = 512
FINE = 1024
COLUMNS = 4
Y, X = np.meshgrid((np.arange(FINE) + 0.5) / FINE, (np.arange(FINE) + 0.5) / FINE, indexing='ij')


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def cloud(seed, low, high, stretch=(1, 1)):
    dice = np.random.default_rng(seed)
    wave = np.fft.fft2(dice.standard_normal((FINE, FINE)))
    f = np.fft.fftfreq(FINE) * FINE
    fy, fx = np.meshgrid(f * stretch[0], f * stretch[1], indexing='ij')
    radius = np.hypot(fx, fy)
    band = np.where((radius >= low) & (radius <= high), 1 / np.maximum(radius, 1), 0)
    out = np.fft.ifft2(wave * band).real
    return (out / (out.std() * 2.2 + 1e-9)).clip(-1, 1)


def bend(seed, power, low=2, high=7):
    return X + cloud(seed, low, high) * power, Y + cloud(seed + 1, low, high) * power


def dice_of(seed, *cells):
    code = np.full_like(cells[0], seed * 7919 + 17, dtype=np.int64)
    for i, cell in enumerate(cells):
        code = (code * 1103515245 + cell.astype(np.int64) * (73856093 + i * 19349663) + 12345) & 0x7FFFFFFF
    code ^= code >> 13
    code = (code * 1274126177) & 0x7FFFFFFF
    return ((code ^ (code >> 16)) & 0xFFFF) / 65535


def slabs(x, y, columns, rows, shift, seed, gap, corner, tone=0.1, rim=0.12, ragged=0.0):
    v = y * rows
    row = np.floor(v)
    push = shift * (row % 2) if shift >= 0 else dice_of(seed + 5, row % rows)
    u = x * columns + push
    column = np.floor(u)
    row, column = row % rows, column % columns
    fu, fv = u - np.floor(u), v - np.floor(v)
    wide, tall = 1 / columns, 1 / rows
    if ragged:
        fu = fu + (dice_of(seed + 2, row, column) - 0.5) * ragged * smooth(0, 0.5, 0.5 - np.abs(fu - 0.5))
    dx = (0.5 - np.abs(fu - 0.5)) * wide
    dy = (0.5 - np.abs(fv - 0.5)) * tall
    qx, qy = np.maximum(corner - dx, 0), np.maximum(corner - dy, 0)
    edge = np.where((dx < corner) & (dy < corner), corner - np.hypot(qx, qy), np.minimum(dx, dy))
    body = smooth(gap * 0.75, gap * 1.15, edge)
    each = dice_of(seed, row, column)
    out = 0.5 + (each - 0.5) * 2 * tone
    band = gap + min(wide, tall) * 0.16
    light = smooth(band, band * 0.72, edge) * body
    top = smooth(0.25, 0.75, 1 - fv) * smooth(tall * 0.3, tall * 0.18, fv * tall)
    low = smooth(tall * 0.3, tall * 0.18, (1 - fv) * tall)
    out = out + light * rim * (top - low)
    return out * body + 0.08 * (1 - body), each, fu, fv


def points(seed, cells, loose):
    dice = np.random.default_rng(seed)
    gx, gy = np.meshgrid(np.arange(cells), np.arange(cells))
    shift = (gy % 2) * 0.5
    return ((gx + 0.5 + shift + (dice.random((cells, cells)) - 0.5) * loose) / cells) % 1, ((gy + 0.5 + (dice.random((cells, cells)) - 0.5) * loose) / cells) % 1, dice.random((cells, cells))


def pebbled(x, y, seed, cells, loose):
    px, py, tone = points(seed, cells, loose)
    first = np.full((FINE, FINE), 9.0)
    second = np.full((FINE, FINE), 9.0)
    own = np.zeros((FINE, FINE))
    offx = np.zeros((FINE, FINE))
    offy = np.zeros((FINE, FINE))
    gx = np.floor(x * cells).astype(int)
    gy = np.floor(y * cells).astype(int)
    for j in range(-2, 3):
        for i in range(-2, 3):
            cx, cy = (gx + i) % cells, (gy + j) % cells
            dx = x - px[cy, cx]
            dy = y - py[cy, cx]
            dx -= np.round(dx)
            dy -= np.round(dy)
            gap = np.hypot(dx, dy) * cells
            nearer = gap < first
            second = np.where(nearer, first, np.minimum(second, gap))
            own = np.where(nearer, tone[cy, cx], own)
            offx = np.where(nearer, dx, offx)
            offy = np.where(nearer, dy, offy)
            first = np.where(nearer, gap, first)
    return first, second - first, own, offx * cells, offy * cells


def dabs(seed, low, high, stretch=(1, 1), edge=0.03, lift=0.1, sink=0.1, cut=0.22):
    field = cloud(seed, low, high, stretch)
    return smooth(cut - edge, cut + edge, field) * lift - smooth(cut - edge, cut + edge, -field) * sink


def brush():
    return 0.5 + dabs(1, 2, 9, (1, 2.2), 0.05, 0.12, 0.12) + dabs(3, 6, 26, (1, 3.2), 0.05, 0.07, 0.08, 0.34)


def boards():
    x, y = bend(11, 0.0016)
    out, each, _, _ = slabs(x, y, 2, 7, -1, 11, 0.0042, 0.006, 0.13, 0.12)
    keep = smooth(0.1, 0.3, out)
    knots = cloud(17, 5, 18, (1, 4))
    ring = smooth(0.72, 0.78, knots) * -0.16
    return out + (dabs(13, 3, 60, (1, 17), 0.05, 0.05, 0.12, 0.3) + ring) * keep


def deck():
    x, y = bend(21, 0.0012)
    out, each, _, _ = slabs(x, y, 2, 13, -1, 23, 0.0052, 0.004, 0.13, 0.14)
    return out + dabs(23, 3, 60, (1, 17), 0.05, 0.05, 0.09, 0.32) * smooth(0.1, 0.3, out)


def logs():
    x, y = bend(31, 0.002)
    row = np.floor(y * 6) % 6
    v = y * 6 - np.floor(y * 6)
    round_ = 0.5 + 0.3 * np.cos((v - 0.36) * np.pi * 1.5)
    steps = 0.34 + 0.12 * smooth(0.42, 0.46, round_) + 0.12 * smooth(0.62, 0.66, round_) + 0.09 * smooth(0.75, 0.78, round_)
    gap = smooth(0.0, 0.05, 0.5 - np.abs(v - 0.5))
    out = steps + (dice_of(31, row) - 0.5) * 0.1 + dabs(33, 3, 60, (1, 15), 0.05, 0.04, 0.1, 0.34)
    return out * gap + 0.06 * (1 - gap)


def bricks():
    x, y = bend(41, 0.0016, 3, 12)
    out, each, _, _ = slabs(x, y, 6, 16, 0.5, 41, 0.0042, 0.007, 0.16, 0.12)
    body = smooth(0.1, 0.28, out)
    return out * body + 0.9 * (1 - body) + dabs(43, 8, 40, (1, 2), 0.05, 0.04, 0.05, 0.4) * body


def rubble():
    x, y = bend(51, 0.012, 3, 10)
    near, wall, own, dx, dy = pebbled(x, y * 1.0, 51, 9, 0.85)
    body = smooth(0.05, 0.11, wall)
    out = 0.5 + (own - 0.5) * 0.3 + 0.13 * smooth(0.02, 0.06, -dy - 0.12) * smooth(0.5, 0.3, wall) - 0.13 * smooth(0.02, 0.06, dy - 0.12) * smooth(0.45, 0.25, wall)
    return out * body + 0.07 * (1 - body) + dabs(55, 7, 30, (1, 2), 0.05, 0.05, 0.06, 0.4) * body


def blocks():
    x, y = bend(61, 0.0035, 3, 12)
    out, each, _, _ = slabs(x, y, 4, 7, 0.5, 61, 0.0062, 0.016, 0.15, 0.14, 0.12)
    return out + dabs(63, 6, 30, (1, 2), 0.05, 0.05, 0.07, 0.4) * smooth(0.1, 0.3, out)


def cobbles():
    x, y = bend(71, 0.008, 3, 10)
    out, each, _, _ = slabs(x, y, 9, 9, 0.5, 71, 0.0105, 0.03, 0.17, 0.16, 0.2)
    return out + dabs(73, 7, 30, (1, 1), 0.05, 0.04, 0.05, 0.42) * smooth(0.1, 0.3, out)


def pavers():
    x, y = bend(81, 0.0008)
    out, each, _, _ = slabs(x, y, 2, 2, 0.5, 81, 0.0038, 0.006, 0.07, 0.05)
    return out + dabs(83, 2, 12, (1, 2), 0.05, 0.05, 0.05, 0.3) * smooth(0.1, 0.3, out)


def tiles():
    x, y = bend(91, 0.0015)
    out, each, _, _ = slabs(x, y, 8, 8, 0, 91, 0.0052, 0.012, 0.16, 0.12)
    body = smooth(0.1, 0.28, out)
    return out * body + 0.86 * (1 - body)


def scales():
    x, y = bend(101, 0.0016)
    columns, rows = 11, 10
    v = y * rows
    here = np.floor(v)
    f = v - here

    def scale(row):
        u = x * columns + 0.5 * (row % 2)
        return np.floor(u) % columns, u - np.floor(u) - 0.5

    column, side = scale(here - 1)
    tip = 0.66 * np.sqrt(np.maximum(1 - (side * 2) ** 2, 0)) - 0.02
    over = smooth(-0.02, 0.02, tip - f)
    own, across = scale(here)

    def paint(row, column, side, along, left):
        tone = 0.54 + (dice_of(101, row % rows, column) - 0.5) * 0.3 - 0.16 * smooth(0.5, 0.05, along)
        tone = tone + 0.13 * smooth(0.3, 0.24, left) * smooth(0.12, 0.17, left)
        line = np.maximum(smooth(0.11, 0.07, left), smooth(0.05, 0.025, 0.5 - np.abs(side)) * smooth(0.62, 0.5, along))
        return tone * (1 - line) + 0.1 * line

    front = paint(here - 1, column, side, f + 1, tip - f)
    back = paint(here, own, across, f, np.full_like(f, 1.0)) - 0.16 * smooth(0.2, 0.02, f - tip)
    return front * over + back * (1 - over)


def shingles():
    x, y = bend(111, 0.0014)
    out, each, fu, fv = slabs(x, y, 13, 14, 0.5, 111, 0.0032, 0.004, 0.19, 0.0)
    keep = smooth(0.1, 0.3, out)
    hang = smooth(0.22, 0.12, fv) * -0.2 + smooth(0.8, 0.9, fv) * 0.1
    return out + (hang + dabs(113, 4, 40, (9, 1), 0.05, 0.03, 0.06, 0.36)) * keep


def straw():
    a = dabs(121, 4, 90, (11, 1), 0.06, 0.14, 0.2, 0.14)
    b = dabs(123, 4, 60, (7, 1), 0.06, 0.12, 0.12, 0.3)
    v = y_band(7, 125, 0.02)
    return 0.52 + a + b - 0.22 * smooth(0.12, 0.0, v)


def y_band(rows, seed, power):
    y = Y * rows + cloud(seed, 3, 20, (1, 1)) * power * rows
    return y - np.floor(y)


def leaves():
    out = np.full((FINE, FINE), 0.2)
    for i, (cells, tone) in enumerate([(9, 0.34), (11, 0.48), (13, 0.62), (17, 0.76)]):
        near, wall, own, dx, dy = pebbled(X, Y, 131 + i * 7, cells, 0.95)
        turn = own * np.pi * 2
        along = dx * np.cos(turn) + dy * np.sin(turn)
        side = -dx * np.sin(turn) + dy * np.cos(turn)
        shape = np.abs(side) - 0.24 * (1 - (along / 0.52) ** 2)
        inside = smooth(0.03, -0.01, shape) * (np.abs(along) < 0.52) * (own > 0.18 * i)
        vein = smooth(0.035, 0.015, np.abs(side)) * 0.1
        out = out * (1 - inside) + (tone + (own - 0.5) * 0.12 - vein) * inside
    return out


def ribs():
    v = X * 16 + cloud(141, 2, 5) * 0.03
    wave = 0.5 + 0.5 * np.sin(v * np.pi * 2)
    return 0.34 + 0.16 * smooth(0.3, 0.36, wave) + 0.16 * smooth(0.72, 0.78, wave) + dabs(143, 3, 20, (3, 1), 0.05, 0.04, 0.05, 0.36)


def slats():
    v = Y * 18 + cloud(151, 2, 5) * 0.02
    f = v - np.floor(v)
    return 0.55 - 0.32 * smooth(0.2, 0.06, f) + 0.12 * smooth(0.86, 0.94, f) + dabs(153, 3, 20, (1, 4), 0.05, 0.04, 0.05, 0.36)


def plate():
    out = np.full((FINE, FINE), 0.47)
    u, v = X * 8, Y * 8
    for flip in (0, 1):
        a = u + 0.5 * flip
        b = v + 0.5 * flip
        fu, fv = a - np.floor(a) - 0.5, b - np.floor(b) - 0.5
        turn = np.pi / 4 if flip else -np.pi / 4
        along = fu * np.cos(turn) + fv * np.sin(turn)
        side = -fu * np.sin(turn) + fv * np.cos(turn)
        shape = np.hypot(np.maximum(np.abs(along) - 0.24, 0), side)
        out = np.where(shape < 0.115, 0.14, out)
        out = np.where(shape < 0.095, 0.62, out)
        out = np.where((shape < 0.095) & (side < -0.02), 0.8, out)
    return out


def shingle():
    x, y = bend(161, 0.01, 4, 14)
    near, wall, own, dx, dy = pebbled(x, y, 161, 15, 0.95)
    body = smooth(0.08, 0.16, wall) * smooth(0.66, 0.6, near)
    out = 0.36 + own * 0.36 + 0.12 * smooth(0.05, 0.11, -dy - 0.04) - 0.12 * smooth(0.05, 0.11, dy - 0.04)
    return out * body + 0.16 * (1 - body)


def cliffs():
    x, y = bend(171, 0.03, 2, 7)
    near, wall, own, dx, dy = pebbled(x, y, 171, 6, 0.95)
    turn = own * np.pi * 2
    facet = 0.5 + (own - 0.5) * 0.34 + 0.09 * np.sign(dx * np.cos(turn) + dy * np.sin(turn) - 0.05)
    lines = smooth(0.06, 0.02, wall) * smooth(-0.1, 0.25, cloud(175, 2, 6))
    return facet * (1 - lines) + 0.12 * lines + dabs(173, 5, 30, (1, 2.4), 0.05, 0.06, 0.08, 0.36)


def husk():
    x = X + cloud(181, 2, 7) * 0.02
    field = cloud(183, 4, 26, (5, 1))
    ridge = smooth(0.0, 0.05, np.abs(field) - 0.05)
    tone = 0.5 + 0.12 * np.sign(field) + dabs(185, 5, 40, (4, 1), 0.05, 0.08, 0.08, 0.3)
    return tone * ridge + 0.08 * (1 - ridge)


def knitted():
    u, v = X * 14, Y * 18
    fu = u - np.floor(u)
    lean = np.abs(fu - 0.5)
    w = v - lean * 1.1
    fw = w - np.floor(w)
    stitch = smooth(0.02, 0.12, fw) * smooth(0.98, 0.84, fw) * smooth(0.02, 0.07, lean) * smooth(0.5, 0.45, lean)
    return 0.2 + stitch * (0.36 + 0.12 * smooth(0.7, 0.4, fw))


def woven():
    return 0.5 + dabs(191, 3, 14, (1, 1.6), 0.08, 0.06, 0.07, 0.3) + 0.03 * np.sign(np.sin(X * np.pi * 96)) * np.sign(np.sin(Y * np.pi * 96))


def streak(a, b, wide, thin, soft=0.0022):
    run = np.hypot(b[0] - a[0], b[1] - a[1]) + 1e-9
    dx, dy = (b[0] - a[0]) / run, (b[1] - a[1]) / run
    cx, cy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    px = (X - cx + 0.5) % 1 - 0.5
    py = (Y - cy + 0.5) % 1 - 0.5
    along = px * dx + py * dy
    across = np.abs(px * -dy + py * dx)
    past = np.maximum(np.abs(along) - run / 2, 0)
    girth = wide + (thin - wide) * np.clip(along / run + 0.5, 0, 1)
    return smooth(girth + soft, girth - soft, np.hypot(across, past))


def crack(dice, at, lean, reach, wide, forks=2):
    out = np.zeros_like(X)
    steps = 7
    p = np.array(at, float)
    for i in range(steps):
        turn = lean + dice.uniform(-0.55, 0.55)
        q = p + np.array([np.cos(turn), np.sin(turn)]) * reach / steps * dice.uniform(0.7, 1.3)
        out = np.maximum(out, streak(p, q, wide * (1 - i / steps) + 0.0008, wide * (1 - (i + 1) / steps) + 0.0008))
        if forks and i in (1, 3):
            out = np.maximum(out, crack(dice, q, turn + dice.choice((-1, 1)) * dice.uniform(0.7, 1.1), reach * 0.42, wide * 0.62, 0))
        p = q
    return out


def frozen():
    dice = np.random.default_rng(77)
    x, y = bend(201, 0.05, 1, 4)
    pool = cloud(203, 1, 3) + cloud(205, 3, 8) * 0.32
    out = 0.5 - 0.2 * smooth(0.12, 0.2, pool) + 0.1 * smooth(-0.3, -0.38, pool) + dabs(203, 1, 5, (1, 1.8), 0.03, 0.12, 0.05, 0.16)
    lines = np.zeros_like(X)
    for at, lean, reach in (((0.12, 0.2), 0.5, 0.52), ((0.72, 0.86), -2.2, 0.46), ((0.88, 0.34), 2.0, 0.36)):
        lines = np.maximum(lines, crack(dice, at, lean, reach, 0.0062))
    for _ in range(9):
        turn, bow = dice.uniform(0, 6.28), dice.uniform(-0.5, 0.5)
        p = dice.random(2)
        for _ in range(6):
            q = p + np.array([np.cos(turn), np.sin(turn)]) * 0.055
            lines = np.maximum(lines, streak(p, q, 0.0011, 0.0011, 0.0014) * 0.62)
            p, turn = q, turn + bow * 0.3
    shine = np.zeros_like(X)
    for cx, cy, reach, wide in ((0.3, 0.62, 0.2, 0.021), (0.352, 0.655, 0.13, 0.009), (0.78, 0.18, 0.16, 0.017), (0.735, 0.15, 0.09, 0.007), (0.6, 0.5, 0.075, 0.011), (0.06, 0.93, 0.1, 0.013), (0.095, 0.955, 0.055, 0.006)):
        d = np.array((0.78, -0.62)) * reach
        shine = np.maximum(shine, streak((cx - d[0], cy - d[1]), (cx + d[0], cy + d[1]), wide, wide * 0.72, 0.003))
    return np.clip(out + lines * 0.4 + shine * 0.36, 0, 1)


def surf():
    v = Y * 4 + 0.26 * np.sin(X * np.pi * 4)
    f = v - np.floor(v)
    return smooth(0.485, 0.515, 0.5 + 0.5 * np.sin(f * np.pi * 2) + 0.0)


def stripes():
    v = X * 5
    f = v - np.floor(v)
    band = smooth(0.0, 0.012, f) * smooth(0.512, 0.5, f)
    line = smooth(0.0, 0.012, np.abs((X * 10) - np.round(X * 10)) / 10 * 5)
    return (0.16 + 0.76 * band) * (0.72 + 0.28 * line)


def battens():
    x, y = bend(211, 0.0008)
    out, each, _, _ = slabs(y, x, 1, 12, 0, 211, 0.0036, 0.001, 0.08, 0.1)
    return out + dabs(213, 3, 50, (15, 1), 0.05, 0.05, 0.07, 0.34) * smooth(0.1, 0.3, out)


def canes():
    x = X + cloud(221, 2, 5) * 0.0016
    v = x * 18
    column = np.floor(v) % 18
    f = v - np.floor(v)
    knot = Y * 3 + dice_of(221, column)
    g = knot - np.floor(knot)
    out = 0.4 + 0.18 * smooth(0.12, 0.2, f) + 0.14 * smooth(0.3, 0.36, f) * smooth(0.62, 0.56, f) - 0.16 * smooth(0.76, 0.84, f) + (dice_of(223, column) - 0.5) * 0.12
    ring = smooth(0.025, 0.012, np.abs(g - 0.5))
    gap = smooth(0.0, 0.05, 0.5 - np.abs(f - 0.5))
    return (out * (1 - ring) + 0.2 * ring) * gap + 0.06 * (1 - gap)


def grainy():
    x = X + cloud(231, 2, 5, (3, 1)) * 0.012
    field = cloud(233, 3, 40, (13, 1))
    line = smooth(0.0, 0.035, np.abs(field) - 0.02)
    return 0.5 + 0.06 * np.sign(field) * line - 0.2 * (1 - line) + dabs(235, 2, 8, (3, 1), 0.05, 0.05, 0.05, 0.3)


def meadow():
    a = dabs(241, 3, 12, (1, 1.4), 0.04, 0.12, 0.12, 0.16)
    b = dabs(243, 18, 70, (3.4, 1), 0.08, 0.13, 0.12, 0.34)
    return 0.5 + a + b


def dunes():
    v = Y * 11 + cloud(251, 1, 3) * 1.1 + cloud(252, 3, 8) * 0.22
    f = v - np.floor(v)
    keep = smooth(-0.3, 0.3, cloud(253, 1, 4))
    light = smooth(0.42, 0.48, f) * smooth(0.72, 0.62, f)
    dark = smooth(0.7, 0.76, f) * smooth(0.98, 0.86, f)
    return 0.5 + (0.14 * light - 0.14 * dark) * keep + dabs(255, 1.5, 7, (1, 2), 0.04, 0.07, 0.07, 0.24)


def earth():
    x, y = bend(261, 0.012, 4, 12)
    near, wall, own, dx, dy = pebbled(x, y, 261, 13, 1.0)
    chosen = own > 0.76
    size = 0.2 + (own - 0.76) * 0.5
    stone = smooth(size + 0.03, size - 0.02, np.hypot(dx, dy * 1.25)) * chosen
    lit = 0.62 + 0.12 * smooth(-0.02, 0.04, -dy) - 0.1 * smooth(0.05, 0.1, dy)
    dark = smooth(size + 0.09, size + 0.02, np.hypot(dx, (dy - 0.06) * 1.25)) * chosen * (1 - stone)
    base = 0.5 + dabs(263, 2, 10, (1, 2.2), 0.04, 0.1, 0.12, 0.18) + dabs(265, 14, 50, (1, 1.8), 0.06, 0.05, 0.07, 0.44)
    return (base - 0.16 * dark) * (1 - stone) + lit * stone


def drift():
    return 0.52 + dabs(271, 1.5, 6, (1, 2.4), 0.05, 0.1, 0.12, 0.2) + dabs(273, 40, 90, (1, 1), 0.06, 0.16, 0.0, 0.66)


SHEETS = [brush, boards, deck, logs, bricks, rubble, blocks, cobbles, pavers, tiles, scales, shingles, straw, leaves, ribs, slats, plate, shingle, cliffs, husk, knitted, woven, frozen, surf, stripes, battens, canes, grainy, meadow, dunes, earth, drift]
RAW = {'surf', 'stripes'}


def settle(name, field):
    small = np.clip(field, 0, 1).reshape(SIDE, 2, SIDE, 2).mean(axis=(1, 3))
    if name in RAW:
        return small
    middle = small.mean()
    return np.clip(np.where(small < middle, small / middle * 0.5, 0.5 + (small - middle) / (1 - middle) * 0.5), 0, 1)


def finish(i):
    return settle(SHEETS[i].__name__, SHEETS[i]()).astype(np.float32)


def main():
    rows = -(-len(SHEETS) // COLUMNS)
    page = np.full((rows * SIDE, COLUMNS * SIDE), 0.5, dtype=np.float32)
    with ProcessPoolExecutor(3) as pool:
        for i, tile in enumerate(pool.map(finish, range(len(SHEETS)))):
            x, y = i % COLUMNS * SIDE, i // COLUMNS * SIDE
            page[y : y + SIDE, x : x + SIDE] = tile
    picture = Image.fromarray((page * 255 + 0.5).astype(np.uint8), 'L')
    target = os.path.join(ROOT, 'public/assets/tex/strokes.webp')
    picture.save(target, quality=76, method=6)
    names = [draw.__name__ for draw in SHEETS]
    with open(os.path.join(ROOT, 'shared/strokes.json'), 'w', encoding='utf-8', newline='\n') as file:
        json.dump({'side': SIDE, 'columns': COLUMNS, 'names': names}, file, indent=2)
        file.write('\n')
    print(f'strokes.webp {os.path.getsize(target) / 1024:.0f} KB, {len(names)} desenhos')
    if '--sheet' in sys.argv:
        picture.resize((COLUMNS * 300, rows * 300), Image.LANCZOS).save(sys.argv[sys.argv.index('--sheet') + 1], quality=88)


if __name__ == '__main__':
    main()
