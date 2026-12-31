import math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
import shores_gear as gear
from magia_shape import *

PAPER = '#fff3d6'
EDGE = '#f1d9a6'
WRITING = '#a48fd6'
WIDE, LONG, THICK = 0.6, 0.92, 0.1


def sheet(rows):
    bm = grid(rows, loop=False)
    bm.normal_update()
    if sum(f.normal.y for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def swell(k):
    return THICK * (0.55 + 0.75 * math.sin(math.pi * min(1, 0.2 + k * 0.72)) ** 1.4) * (1 - 0.42 * max(0, k - 0.62) / 0.38)


def star(size, at, points=5):
    ring = [(math.sin(TAU * i / (points * 2)) * size * (1 if i % 2 == 0 else 0.46), math.cos(TAU * i / (points * 2)) * size * (1 if i % 2 == 0 else 0.46)) for i in range(points * 2)]
    return slab(ring, 0.025, 0.0)


def half(side):
    c = Clay('book_r' if side > 0 else 'book_l')
    corner = 0.09
    outline = [(0.0, -LONG / 2), (WIDE - corner, -LONG / 2), (WIDE, -LONG / 2 + corner), (WIDE, LONG / 2 - corner), (WIDE - corner, LONG / 2), (0.0, LONG / 2)]
    outline = [(x * side, z) for x, z in outline]
    flat = (math.pi / 2, 0, 0)
    c.add(slab(outline, 0.05, 0.014, 1), TINT, at=(0, -0.025, 0), turn=flat, angle=50)
    for end in (-1, 1):
        tip = [(WIDE + 0.014, end * (LONG / 2 + 0.014)), (WIDE - 0.17, end * (LONG / 2 + 0.014)), (WIDE + 0.014, end * (LONG / 2 - 0.17))]
        c.add(slab([(x * side, z) for x, z in tip], 0.07, 0.0), BRASS, at=(0, -0.025, 0), turn=flat, angle=30)
    if side > 0:
        c.add(star(0.17, 0), GOLD, at=(0.32, -0.058, 0), turn=flat, angle=30)
    steps = 6
    across = np.linspace(0, 1, steps + 1)
    reach, tall = WIDE - 0.045, LONG / 2 - 0.05
    top = [[(side * reach * k, swell(k), z) for k in across] for z in (-tall, tall)]
    c.add(sheet(top), PAPER, angle=80)
    for z in (-tall, tall):
        wall = [[(side * reach * k, 0, z) for k in across], [(side * reach * k, swell(k), z) for k in across]]
        bm = grid(wall, loop=False)
        bm.normal_update()
        if sum(f.normal.z for f in bm.faces) * z < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.add(bm, EDGE, angle=30)
    edge = grid([[(side * reach, 0, -tall), (side * reach, 0, tall)], [(side * reach, swell(1), -tall), (side * reach, swell(1), tall)]], loop=False)
    edge.normal_update()
    if sum(f.normal.x for f in edge.faces) * side < 0:
        bmesh.ops.reverse_faces(edge, faces=edge.faces)
    c.add(edge, EDGE, angle=30)
    lines = (0.9, 0.78, 0.86, 0.6, 0.88, 0.7) if side < 0 else (0.86, 0.9, 0.55)
    for i, share in enumerate(lines):
        z = -tall + 0.12 + i * 0.118
        a, b = 0.14, 0.14 + (0.92 - 0.14) * share
        row = [[(side * reach * k, swell(k) + 0.006, z + d) for k in np.linspace(a, b, 4)] for d in (-0.021, 0.021)]
        c.add(sheet(row), WRITING, angle=80)
    return c


def leaf(side):
    c = Clay('leaf_r' if side > 0 else 'leaf_l')
    tall = LONG / 2 - 0.06
    across = np.linspace(0, 1, 5)
    lift = [0.0, 0.05, 0.075, 0.06, 0.02]
    up = [[(side * (WIDE - 0.07) * k, THICK * 0.7 + y, z) for k, y in zip(across, lift)] for z in (-tall, tall)]
    c.add(sheet(up), PAPER, angle=80)
    down = [[(x, y - 0.006, z) for x, y, z in row] for row in up]
    bm = sheet(down)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    c.add(bm, EDGE, angle=80)
    over = lambda k: THICK * 0.7 + float(np.interp(k, across, lift)) + 0.008
    for i, share in enumerate((0.7, 0.82) if side > 0 else (0.8, 0.86, 0.6, 0.84)):
        z = -tall + 0.12 + i * 0.13
        row = [[(side * (WIDE - 0.07) * k, over(k), z + d) for k in np.linspace(0.16, 0.16 + 0.76 * share, 3)] for d in (-0.022, 0.022)]
        c.add(sheet(row), WRITING, angle=80)
    if side > 0:
        c.add(star(0.17, 0), '#ff8fc0', at=(0.28, over(0.5) + 0.006, 0.14), turn=(-math.pi / 2, 0, 0), angle=30)
    return c


def spine():
    c = Clay('book_spine')
    ring = lambda z, r: [(math.cos(a) * r, math.sin(a) * r * 0.78 - 0.015, z) for a in np.linspace(math.pi, TAU, 7)]
    half_ = LONG / 2 + 0.005
    rows = [ring(-half_, 0.075), ring(half_, 0.075)]
    bm = grid(rows, loop=False)
    bm.normal_update()
    if sum(f.normal.y for f in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    c.add(bm, TINT, angle=80)
    for z in (-0.3, 0.3):
        bm = grid([ring(z - 0.035, 0.088), ring(z + 0.035, 0.088)], loop=False)
        bm.normal_update()
        if sum(f.normal.y for f in bm.faces) > 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.add(bm, BRASS, angle=80)
    tongue = [(-0.045, 0), (0.045, 0), (0.045, -0.34), (0, -0.27), (-0.045, -0.34)]
    c.add(slab(tongue, 0.018, 0.0), '#7fffd0', at=(0.0, 0.03, LONG / 2 - 0.02), turn=(-math.pi / 2 - 0.25, 0, 0), angle=30)
    return c


def lantern():
    c = Clay('lantern')
    c.add(lathe([(0.0, 0.88), (0.29, 0.77), (0.39, 0.46), (0.3, 0.16), (0.2, 0.04)], 8, lambda j, i: i % 2), ['#ffb95a', '#ffd27c'], angle=80)
    c.add(lathe([(0.2, 0.05), (0.245, 0.0), (0.0, -0.06)], 8), BRASS, angle=40)
    c.add(lathe([(0.0, 0.95), (0.08, 0.86)], 6), BRASS, angle=40)
    for k in (-1, 1):
        fall = lambda x, y: (0.08 * k + x, y - 0.04, 0.03 * k - 0.12 * k * y)
        rows = [[fall(x, 0.0) for x in (-0.035, 0.0, 0.035)], [fall(-0.05, -0.32), fall(0.0, -0.25), fall(0.05, -0.32)]]
        for face in (-1, 1):
            c.add(grid([row[::face] for row in rows], loop=False), '#b48cff', angle=30)
    return c


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kit.reset()
    made = [spine().bake(0.3, 32, 0.6)]
    made += [half(side).bake(0.3, 32, 0.6) for side in (-1, 1)]
    made += [leaf(side).bake(0.2, 24, 0.3) for side in (-1, 1)]
    made.append(lantern().bake(0.4, 32, 0.6))
    print({c.name: c.triangles for c in made}, sum(c.triangles for c in made), flush=True)
    gear.save(os.path.join(SPELLS, 'books.bin'), made)
    if 'ver' in args:
        by = {c.name: c for c in made}
        book = ('book_spine', 'book_l', 'book_r', 'leaf_l', 'leaf_r')
        rows = [(k, (-0.8, 0.4, 0)) for k in book] + [('lantern', (0.7, 0.35, 0)), ('book_l', (1.9, 0.4, 0)), ('book_spine', (2.4, 0.4, 0)), ('book_r', (2.9, 0.4, 0))]
        show([by[k] for k, _ in rows], os.path.join(VIEW, 'livros.jpg'), [p for _, p in rows], (0.9, 3.6, 4.6), (0.9, 0.5, 0), 50, (1500, 800), 24, '#4a4680')
