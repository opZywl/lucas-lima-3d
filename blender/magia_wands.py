import math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
import shores_gear as gear
from magia_shape import *

WOOD = [BARK, RIDGE, GROOVE]


def branch():
    c = Clay('float')
    path = curve([(0, -0.3, 0), (0.05, 0.3, 0.02), (0.2, 0.95, 0.06), (0.05, 1.6, 0.1), (-0.17, 2.15, 0.0), (-0.12, 2.75, -0.05), (0.12, 3.25, -0.03), (0.55, 3.5, 0), (0.98, 3.3, 0.02), (1.06, 2.86, 0.03), (0.78, 2.62, 0.03)], 40)
    radius = [0.235, 0.2, 0.185, 0.17, 0.15, 0.13, 0.11, 0.092, 0.07, 0.045]
    c.add(root(path, radius, 3, 0.2, 4.4, 4, ((0.2, 0.34, 0.035), (0.42, 0.3, 0.03), (0.6, 0.26, 0.026)), flare=0.35), WOOD)
    for which in range(2):
        c.add(groove(path, radius, 3, 0.2, 4.4, which=which, span=(0.05, 0.86)), VEIN)
    stub(c, (0.24, 1.08, 0.12), (0.8, 0.45, 0.5), 0.26, 0.085)
    stub(c, (-0.2, 2.12, -0.04), (-0.9, 0.5, -0.15), 0.3, 0.075)
    band(c, (0.03, 0.16, 0.01), 0.27, 0.045)
    orb(c, (0.56, 2.98, 0.03), 0.225, 14)
    return c


def pair():
    c = Clay('clone')
    for k in range(2):
        a0 = math.pi * k
        points = []
        for s in np.linspace(0, 1, 15):
            y = -0.3 + 3.85 * s
            wide = 0.135 + 0.42 * smooth((s - 0.66) / 0.34)
            a = a0 + min(s, 0.74) * TAU * 1.75
            points.append((math.cos(a) * wide, y, math.sin(a) * wide * (1 - 0.6 * smooth((s - 0.6) / 0.3))))
        path = curve(points, 32)
        radius = [0.15, 0.14, 0.13, 0.12, 0.105, 0.085, 0.062]
        colors = WOOD if k == 0 else ['#7d86d8', '#a9b4f6', '#46499c']
        c.add(root(path, radius, 3, 0.17, 5.6, 4, ((0.3 + 0.12 * k, 0.3, 0.03),), flare=0.3), colors)
        c.add(groove(path, radius, 3, 0.17, 5.6, which=0, span=(0.06, 0.92)), VEIN)
        end = np.array(path[-1])
        orb(c, tuple(end + (0, 0.13, 0)), 0.18, 12)
    band(c, (0, 0.14, 0), 0.31, 0.05)
    band(c, (0, 2.36, 0), 0.22, 0.04)
    return c


def pencil():
    c = Clay('hue')
    seg = 24
    tones = ['#ff7ac8', '#ffa8de', '#ff7ac8', '#e85fb4', '#ff7ac8', '#ffa8de']
    turn = 1.35

    def outline(y, size, warp=1.0):
        row = []
        spin_ = turn * smooth(y / 2.9)
        for i in range(seg):
            a = TAU * i / seg
            local = (a % (TAU / 6)) - TAU / 12
            hexed = math.cos(TAU / 12) / math.cos(local)
            r = size * (1 + (hexed * 1.06 - 1) * warp)
            row.append((math.sin(-a - spin_) * r, y, math.cos(-a - spin_) * r))
        return row
    lead = 0.052
    rows, marks = [], []
    for y, size, warp, mark in [(0.3, 0.255, 1, 'body'), (0.75, 0.25, 1, 'body'), (1.25, 0.248, 1, 'body'), (1.75, 0.246, 1, 'body'), (2.25, 0.244, 1, 'body'), (2.62, 0.242, 1, 'body'), (2.86, 0.24, 1, 'edge')]:
        rows.append(outline(y, size, warp))
        marks.append(mark)
    scallop = [(math.cos(TAU * i / (seg / 6)) * 0.5 + 0.5) for i in range(seg)]
    top = [(x * (0.93 - 0.1 * scallop[i]), 2.94 + 0.17 * scallop[i], z * (0.93 - 0.1 * scallop[i])) for i, (x, _, z) in enumerate(outline(2.86, 0.24))]
    rows.append(top)
    marks.append('cone')
    for y, size in ((3.3, 0.128), (3.52, lead + 0.02)):
        rows.append(outline(y, size, 0))
        marks.append('cone')

    def paint(j, i):
        return 6 if marks[j] in ('cone',) else int(i // (seg / 6)) % 6
    bm = grid(rows, paint)
    c.add(bm, [*tones, CUT], angle=24)
    c.add(lathe([(lead + 0.02, 3.5), (lead + 0.012, 3.6), (0.03, 3.74), (0, 3.8)], 12), TINT)
    orb(c, (0, 3.86, 0), 0.15, 12)
    c.add(lathe([(0.0, -0.3), (0.27, -0.28), (0.275, -0.05), (0.27, 0.0)], 24), '#ff9fb4')
    c.add(lathe([(0.272, -0.02), (0.285, 0.0), (0.285, 0.1), (0.27, 0.12), (0.27, 0.17), (0.285, 0.19), (0.285, 0.29), (0.262, 0.31)], 24), BRASS)
    for i, tone in enumerate(('#ff5c7a', '#ffb03a', '#ffe45c', '#4fe0a4', '#54b4ff', '#a67bff')):
        y = 0.42 + i * 0.085
        c.add(lathe([(0.262, y - 0.034), (0.284, y - 0.026), (0.284, y + 0.026), (0.262, y + 0.034)], 18), tone)
    path = [(math.sin(a) * 0.256, y, math.cos(a) * 0.256) for a, y in zip(np.linspace(0, TAU * 1.5, 46), np.linspace(1.0, 2.8, 46))]
    c.add(tube(path[::2], 0.027, 4), VEIN)
    return c


def rings():
    c = Clay('jump')
    path = curve([(0, -0.3, 0), (0.03, 0.5, 0), (-0.05, 1.3, 0.03), (0.05, 2.1, -0.03), (0, 2.9, 0), (0.02, 3.4, 0)], 26)
    radius = [0.18, 0.155, 0.14, 0.13, 0.115, 0.1]
    c.add(root(path, radius, 3, 0.2, 5.2, 4, ((0.1, 0.4, 0.04),), flare=0.4), WOOD)
    c.add(groove(path, radius, 3, 0.2, 5.2, which=0, span=(0.05, 0.96)), VEIN)
    tones = ['#ffc23a', '#8a5fd0', '#ffd766', '#7a86e8', '#ffc23a', '#b98af2', '#ffd766']
    random = rng(5)
    for i in range(7):
        y = 0.5 + i * 0.42 - 0.012 * i * i
        k = i / 6
        size = 0.5 - 0.27 * k
        fat = 0.125 - 0.045 * k
        lean = random.uniform(-0.16, 0.16, 2)
        ring = [(math.cos(a) * size, 0, math.sin(a) * size) for a in np.linspace(0, TAU, 16, endpoint=False)]
        c.add(tube(ring, fat, 8, closed=True, flat=0.86), tones[i], at=(0.01, y, 0), turn=(lean[0], 0, lean[1]), angle=80)
    orb(c, (0.02, 3.62, 0), 0.25, 14)
    band(c, (0.02, 3.36, 0), 0.13, 0.04)
    return c


def quill():
    c = Clay('feather')
    path = curve([(0, -0.3, 0), (0.02, 0.4, 0), (-0.04, 1.1, 0), (-0.1, 1.8, 0), (-0.02, 2.5, 0), (0.24, 3.15, 0), (0.66, 3.7, 0)], 40)
    radius = [0.2, 0.17, 0.12, 0.085, 0.07, 0.05, 0.03]
    c.add(root(path[:14], radius[:4], 3, 0.2, 5.0, 4, ((0.35, 0.3, 0.06),), flare=0.35), WOOD)
    c.add(tube(path[12:], np.interp(np.linspace(0, 1, 28), np.linspace(0, 1, 4), [0.09, 0.075, 0.055, 0.024]), 7), '#ffe9c4')
    p, t, _ = frames(path)
    first, last = 15, 39
    cuts = {-1: (0.3, 0.62), 1: (0.2, 0.5, 0.78)}
    for side in (-1, 1):
        rows = []
        steps = []
        for s in np.unique(np.r_[np.linspace(0, 1, 17), [q + e for q in cuts[side] for e in (-0.004, 0.004)]]):
            k = first + s * (last - first)
            i = min(int(k), len(p) - 2)
            f = k - i
            at = p[i] * (1 - f) + p[i + 1] * f
            along = t[i] * (1 - f) + t[i + 1] * f
            along /= np.linalg.norm(along)
            out = np.array([along[1], -along[0], 0]) * side
            wide = (0.62 if side < 0 else 0.5) * math.sin(math.pi * min(1, 0.09 + 0.93 * s ** 0.8)) ** 0.75 + 0.02
            for q in cuts[side]:
                if q <= s < q + 0.13:
                    wide *= 0.52 + 0.48 * smooth((s - q) / 0.13)
            way = out * 0.86 + along * 0.52
            way /= np.linalg.norm(way)
            middle = at + way * wide * 0.5 + np.array([0, 0, 0.05 * side * wide])
            flat = [(math.cos(a), math.sin(a)) for a in np.linspace(0, TAU, 8, endpoint=False)]
            rows.append([middle + way * u * wide * 0.52 + np.array([0, 0, v * 0.052 * min(1, wide * 3)]) for u, v in flat])
            steps.append(s)
        ends = [[np.mean(rows[0], 0) - t[first] * 0.05] * 8, *rows, [np.mean(rows[-1], 0) + t[last] * 0.1] * 8]
        tone = lambda j, i: 0 if steps[min(max(j - 1, 0), len(steps) - 1)] * 16 % 2 < 1 else 1
        bm = grid(ends, tone)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        c.add(bm, ['#fff6de', '#ffdc9c'] if side < 0 else ['#ffefc8', '#ffd08a'], angle=50)
    c.add(groove(path[:14], radius[:4], 3, 0.2, 5.0, which=0, span=(0.08, 0.96), count=18), VEIN)
    for lift in (-0.085, 0.085):
        c.add(tube([tuple(q + (0, 0, lift)) for q in p[14:38:2]], 0.02, 4), VEIN)
    band(c, (0.0, 0.14, 0), 0.24, 0.045)
    band(c, tuple(p[13]), 0.14, 0.036)
    orb(c, tuple(p[-1] + np.array([0.07, 0.13, 0])), 0.17, 12)
    return c


def bracket():
    c = Clay('turbo')
    base = curve([(0, -0.3, 0), (0.1, 0.35, 0.0), (0.22, 1.0, 0.0), (0.34, 1.55, 0.0), (0.34, 1.78, 0.0)], 18)
    thick = [0.25, 0.21, 0.19, 0.175, 0.165]
    c.add(root(base, thick, 4, 0.18, 5.4, 4, ((0.32, 0.26, 0.05), (0.62, 0.22, 0.04)), flare=0.35), WOOD)
    for which in (0, 2):
        c.add(groove(base, thick, 4, 0.18, 5.4, which=which, span=(0.06, 0.97), count=20), VEIN)
    low = curve([(0.46, 1.62, 0), (0.2, 1.7, 0), (0.09, 1.95, 0), (0.1, 2.28, 0), (0.03, 2.54, 0), (-0.24, 2.7, 0)], 16)
    high = curve([(-0.24, 2.7, 0), (0.03, 2.86, 0), (0.1, 3.12, 0), (0.09, 3.45, 0), (0.2, 3.72, 0), (0.5, 3.8, 0)], 16)
    size = [0.11, 0.14, 0.15, 0.14, 0.125, 0.09]
    for line, flip in ((low, 1), (high, -1)):
        sizes = size[::1] if flip > 0 else size[::-1]
        c.add(root(line, sizes, 3, 0.14, 4.2, 4), ['#5f7fe0', '#8fb4ff', '#39499c'])
        c.add(tube([tuple(q + (0, 0, 0.135)) for q in line[2:-1]], 0.032, 4), VEIN)
        c.add(tube([tuple(q - (0, 0, 0.135)) for q in line[2:-1]], 0.032, 4), VEIN)
    band(c, (0.02, 0.14, 0), 0.3, 0.05)
    band(c, (0.33, 1.6, 0), 0.215, 0.045)
    orb(c, (-0.36, 2.7, 0), 0.2, 14)
    return c


STRANDS = {'volt': ('#7a58e0', '#a88cff', '#43349c'), 'fire': ('#a8406c', '#e0688a', '#5e2348'), 'ice': ('#4f8ae0', '#8cc6ff', '#2f559c')}


def strand(order):
    points = []
    for s in np.linspace(0, 1, 26):
        y = -0.4 + 8.6 * s
        a = TAU * order / 3 + s * TAU * 2.1
        wide = 0.62 - 0.26 * smooth(s / 0.45) + 0.72 * math.sin(math.pi * np.clip((s - 0.76) / 0.27, 0, 1)) ** 1.0
        points.append((math.cos(a) * wide, y, math.sin(a) * wide))
    return curve(points, 56)


def giant(kind, order):
    c = Clay('storm_' + kind)
    path = strand(order)
    radius = [0.36, 0.33, 0.31, 0.28, 0.25, 0.22, 0.19, 0.15, 0.09]
    knots = ((0.14 + 0.05 * order, 0.26, 0.018), (0.36 + 0.04 * order, 0.24, 0.016), (0.58 - 0.03 * order, 0.22, 0.016))
    c.add(root(path, radius, 3, 0.18, 3.0, 4, knots, flare=0.4), STRANDS[kind])
    for which in range(2):
        c.add(groove(path, radius, 3, 0.18, 3.0, which=which, span=(0.03, 0.95), count=54, thick=0.044), VEIN)
    return c


def crown():
    c = Clay('storm_orb')
    c.add(lathe([(0, -0.3), (0.26, -0.3), (0.24, 1.6), (0.2, 4.0), (0.16, 6.4), (0.1, 6.9), (0, 6.95)], 10), NAVY)
    for y, r in ((0.32, 1.02), (3.3, 0.66), (6.25, 0.56)):
        band(c, (0, y, 0), r, 0.075, BRASS, seg=22)
        for i in range(6):
            a = TAU * i / 6
            c.add(globe(0.1, np.linspace(-90, 90, 5), 6), GOLD, at=(math.cos(a) * r, y, math.sin(a) * r))
    orb(c, (0, 7.74, 0), 0.6, 18)
    return c


NAMES = {'float': 'float: up', 'clone': 'git clone', 'hue': 'hue-rotate(360deg)', 'jump': 'sudo jump', 'feather': 'rm -rf gravity', 'turbo': 'turbo', 'storm': 'storm'}


def name(key):
    c = Clay('name_' + key)
    c.add(words(NAMES[key], 0.62 if key == 'storm' else 0.34), VEIN)
    return c


WANDS = [branch, pair, pencil, rings, quill, bracket]

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kit.reset()
    made = [make().bake(0.5, 40, 0.85) for make in WANDS]
    made += [giant(kind, i).bake(0.9, 40, 0.85) for i, kind in enumerate(STRANDS)]
    made.append(crown().bake(0.9, 40, 0.85))
    made += [name(key).bake(0.1, 4, 0.0) for key in NAMES]
    print({c.name: c.triangles for c in made}, sum(c.triangles for c in made), flush=True)
    gear.save(os.path.join(SPELLS, 'wands.bin'), made)
    if 'ver' in args:
        by = {c.name: c for c in made}
        rows = [(k, (i * 2.3 - 5.75, 0, 0)) for i, k in enumerate(('float', 'clone', 'hue', 'jump', 'feather', 'turbo'))]
        show([by[k] for k, _ in rows], os.path.join(VIEW, 'varinhas_a.jpg'), [p for _, p in rows], (0, 2.6, 15.5), (0, 1.75, 0), 38, (1800, 700), 24, '#4a4680')
        big = [(k, (0, 0, 0)) for k in ('storm_volt', 'storm_fire', 'storm_ice', 'storm_orb')] + [('float', (3.2, 0, 0)), ('name_float', (4.6, 2.2, 0)), ('name_hue', (-6.2, 4.0, 0)), ('name_storm', (1.2, 5.2, 0)), ('name_turbo', (4.6, 1.4, 0))]
        show([by[k] for k, _ in big], os.path.join(VIEW, 'varinhas_b.jpg'), [p for _, p in big], (1, 5.0, 20), (0.6, 4.3, 0), 45, (1200, 1000), 24, '#4a4680')
