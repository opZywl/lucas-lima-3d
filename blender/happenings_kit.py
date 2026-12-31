import math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from happenings_clay import OUT, TAU, Clay, curve, globe, grid, lathe, oval, patch, rbox, show, slab, tube, write

LATS = [-90, -66, -44, -22, 0, 22, 44, 66, 90]
SOFT = [-90, -60, -30, 0, 30, 60, 90]
INK = '#302a4c'
CREAM = '#fff3dc'
GOLD = '#ffc93c'
DEEP = '#e8932a'
RED = '#f0435a'
SNOW = '#f6fbff'


def rad(*degrees):
    return tuple(math.radians(d) for d in degrees)


def fan(count):
    k = np.arange(count) + 0.5
    y = 1 - 2 * k / count
    a = k * math.pi * (3 - math.sqrt(5))
    r = np.sqrt(1 - y * y)
    return np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)


def fluff(size, puffs=26, height=0.2, seg=24, rows=14, reach=1.25, paint=None, squash=0.0):
    seeds = fan(puffs)
    wide = reach * math.sqrt(4 * math.pi / puffs) * 0.62
    out = []
    for lat in np.linspace(-90, 90, rows + 1):
        row = []
        for i in range(seg):
            a = -TAU * i / seg
            t = math.radians(lat)
            pole = abs(lat) > 89.9
            d = np.array([0 if pole else math.sin(a) * math.cos(t), math.sin(t), 0 if pole else math.cos(a) * math.cos(t)])
            gap = np.arccos(np.clip(seeds @ d, -1, 1)).min()
            bump = math.sqrt(max(0, 1 - (gap / wide) ** 2))
            r = 1 + height * (bump - 0.55)
            y = d[1] * r
            if y < 0:
                y *= 1 - squash
            row.append((d[0] * r * size[0], y * size[1], d[2] * r * size[2]))
        out.append(row)
    return grid(out, paint)


def lump(size, seed=1, rough=0.12, seg=22, rows=13, paint=None):
    out = []
    for lat in np.linspace(-90, 90, rows + 1):
        row = []
        for i in range(seg):
            a = -TAU * i / seg
            t = math.radians(lat)
            pole = abs(lat) > 89.9
            d = np.array([0 if pole else math.sin(a) * math.cos(t), math.sin(t), 0 if pole else math.cos(a) * math.cos(t)])
            wave = math.sin(d[0] * 4.1 + seed) * math.cos(d[2] * 3.7 - seed * 1.7) + 0.6 * math.sin(d[1] * 6.3 + d[0] * 3.1 + seed * 2.3)
            r = 1 + rough * math.tanh(wave * 1.8)
            row.append((d[0] * r * size[0], d[1] * r * size[1], d[2] * r * size[2]))
        out.append(row)
    return grid(out, paint)


def ring(radius, turns=28, y=0.0):
    return [(math.cos(a) * radius, y, math.sin(a) * radius) for a in np.linspace(0, TAU, turns, endpoint=False)]


def ball(c, at, r, color, seg=12, lats=None, scale=(1, 1, 1), turn=(0, 0, 0)):
    c.add(globe(r, lats or SOFT, seg), color, at=at, scale=scale, turn=turn, angle=80)


def eyes(c, at, gap, r, face=(0, 0, -1), look=(0, 0), white='#ffffff', lid=None, tilt=0.0):
    for side in (-1, 1):
        x = at[0] + side * gap
        ball(c, (x, at[1], at[2]), r, white, 12, scale=(0.86, 1.12, 0.6))
        ball(c, (x + look[0] * r - side * r * 0.12, at[1] + look[1] * r, at[2] + face[2] * r * 0.42), r * 0.56, INK, 10, scale=(0.9, 1.1, 0.5))
        ball(c, (x + look[0] * r - side * r * 0.26, at[1] + look[1] * r + r * 0.24, at[2] + face[2] * r * 0.66), r * 0.17, '#ffffff', 6)
        if lid:
            c.add(rbox((r * 2.3, r * 0.5, r * 0.8), r * 0.16, 1), lid, at=(x, at[1] + r * 1.05, at[2] + face[2] * r * 0.3), turn=(0, 0, side * tilt), angle=60)


def star(c, at, r, color, depth=0.2, turn=(0, 0, 0)):
    points = []
    for k in range(5):
        a = math.pi / 2 + TAU * k / 5
        for shift in (-0.14, 0.14):
            points.append((math.cos(a + shift) * r * 0.95, math.sin(a + shift) * r * 0.95))
        b = a + TAU / 10
        points.append((math.cos(b) * r * 0.52, math.sin(b) * r * 0.52))
    c.add(slab(points, depth, depth * 0.32, 2, side=0), color, at=at, turn=turn, angle=34)


def emblem(c, z, y, size, color, back=False):
    s = size
    left = [(-0.2, 0.62), (-0.42, 0.58), (-0.48, 0.36), (-0.48, 0.14), (-0.66, 0), (-0.48, -0.14), (-0.48, -0.36), (-0.42, -0.58), (-0.2, -0.62)]
    for side in (-1, 1):
        path = [(-side * px * s, y + py * s, z - (abs(px) * s) ** 2 * 0.62 * (1 if z > 0 else -1)) for px, py in left]
        c.add(tube(curve(path, 14), 0.085 * s, 7), color, angle=70)
    ball(c, (0, y - 0.3 * s, z), 0.15 * s, color, 10, scale=(1, 1, 0.8))


def bell():
    c = Clay('bell')
    out = [(0, -0.3), (0.2, -0.31), (0.44, -0.38), (0.6, -0.54), (0.66, -0.78), (0.68, -0.86), (0.72, -0.92), (0.7, -0.98), (0.74, -1.3), (0.84, -1.66), (0.92, -1.78), (0.96, -1.86), (1.02, -1.94), (1.2, -2.16), (1.24, -2.28), (1.18, -2.36), (1.06, -2.32)]
    inner = [(0.9, -2.06), (0.76, -1.7), (0.66, -1.2), (0.58, -0.7), (0, -0.52)]
    tone = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1] + [2] * 6
    c.add(lathe(out + inner, 30, paint=lambda j, i: tone[min(j, len(tone) - 1)]), ['#ffb52e', '#ffe08a', '#a4552a'], angle=50)
    c.add(rbox((1.75, 0.4, 0.5), 0.13, 2), '#b9603a', at=(0, 0.02, 0), angle=50)
    for x in (-0.56, 0.56):
        c.add(rbox((0.2, 0.5, 0.6), 0.07, 1), GOLD, at=(x, 0.02, 0), angle=50)
    for turn in (0, math.pi / 2):
        path = [(math.cos(turn) * x, y, math.sin(turn) * x) for x, y in ((-0.24, -0.36), (-0.26, -0.2), (0, -0.08), (0.26, -0.2), (0.24, -0.36))]
        c.add(tube(curve(path, 9), 0.075, 7), DEEP, angle=70)
    emblem(c, 0.8, -1.34, 0.42, '#fff0b8')
    emblem(c, -0.8, -1.34, 0.42, '#fff0b8')
    return c


def clapper():
    c = Clay('clapper')
    c.add(tube([(0, -0.6, 0), (0, -1.3, 0), (0, -2.1, 0)], [0.07, 0.07, 0.09], 8), '#8a4a35', angle=70)
    ball(c, (0, -2.24, 0), 0.24, '#c96a34', 14)
    ball(c, (0, -2.47, 0), 0.1, '#c96a34', 10)
    return c


BASE, TOP, HIGH = 2.78, 2.5, 4.35


def posts():
    for side in (-1, 1):
        yield side, np.array([side * BASE, 0.0, 0.0]), np.array([side * TOP, HIGH, 0.0])


def stone(c, side, colors, seed):
    spots = [(0, 0.2, 0, 0.62, 0.42, 0.62), (0.46, 0.12, 0.3, 0.34, 0.26, 0.34), (-0.38, 0.12, 0.42, 0.32, 0.24, 0.32), (0.18, 0.1, -0.5, 0.36, 0.24, 0.32), (-0.42, 0.1, -0.26, 0.3, 0.22, 0.3)]
    for k, (x, y, z, a, b, d) in enumerate(spots):
        c.add(lump((a, b, d), seed + k, 0.1, 12, 7), colors[k % len(colors)], at=(side * (BASE + x), y, z), angle=60)


def frame_lucas():
    c = Clay('frame_lucas')
    for side, low, high in posts():
        stone(c, side, ['#a797ea', '#8f7fdc', '#bcaef2'], 3 + side)
        way = np.stack([low + (high - low) * k for k in np.linspace(0, 1, 6)])
        c.add(tube(way, [0.36, 0.32, 0.29, 0.28, 0.28, 0.31], 10), '#d9643f', angle=60)
        for k in (0.26, 0.31, 0.84):
            p = low + (high - low) * k
            c.add(lathe([(0.3, -0.07), (0.4, -0.05), (0.4, 0.05), (0.3, 0.07)], 14), GOLD, at=tuple(p), angle=40)
        brace = [(side * 2.5, 2.95, 0), (side * 2.12, 3.5, 0), (side * 1.62, 4.05, 0)]
        c.add(tube(curve(brace, 7), 0.13, 8), '#c4502f', angle=70)
    beam = curve([(-3.7, 4.86, 0), (-2.6, 4.5, 0), (0, 4.36, 0), (2.6, 4.5, 0), (3.7, 4.86, 0)], 15)
    c.add(tube(beam, 0.27, 8, up=(0, 1, 0)), '#d9643f', angle=60)
    ridge = curve([(-4.1, 5.32, 0), (-2.8, 4.92, 0), (0, 4.76, 0), (2.8, 4.92, 0), (4.1, 5.32, 0)], 14)
    for k in range(13):
        a, b = ridge[k], ridge[k + 1]
        lean = math.atan2(b[1] - a[1], b[0] - a[0])
        long = math.hypot(b[0] - a[0], b[1] - a[1])
        middle = (a + b) / 2
        for face in (-1, 1):
            c.add(rbox((long * 1.02, 0.17, 1.12), 0.07, 2), ['#6b4fd6', '#8468ee'][(k + (face > 0)) % 2], at=(middle[0], middle[1] + 0.12, face * 0.46), turn=(face * 0.42, 0, lean), angle=50)
        c.add(rbox((long * 0.9, 0.24, 0.34), 0.09, 2), '#ff8fb8', at=(middle[0], middle[1] + 0.4, 0), turn=(0, 0, lean), angle=50)
    for x, y in ((-4.15, 5.72), (4.15, 5.72)):
        ball(c, (x, y, 0), 0.2, GOLD, 12)
    for x, y, z, r in ((-3.1, 4.5, 0.52, 0.2), (-2.86, 4.7, 0.6, 0.16), (-3.34, 4.72, 0.56, 0.15), (2.96, 4.52, 0.54, 0.2), (3.24, 4.7, 0.58, 0.16), (2.74, 4.72, 0.6, 0.14)):
        ball(c, (x, y, z), r, '#ff9ccb', 9)
        ball(c, (x, y, -z), r, '#ffb9da', 9)
    return c


def frame_natal():
    c = Clay('frame_natal')
    for side, low, high in posts():
        c.add(lump((0.95, 0.42, 0.85), 5 + side, 0.08, 16, 8), SNOW, at=(side * BASE, 0.1, 0), angle=80)
        span = np.linalg.norm(high - low)
        lean = math.atan2(-(high - low)[0], (high - low)[1])
        rows = [(0.33 - 0.03 * k, y) for k, y in zip(np.linspace(0, 1, 15), np.linspace(0, span, 15))]
        c.add(lathe([(0, 0)] + rows + [(0, span)], 16, paint=lambda j, i: (i // 4) % 2, twist=lambda j, i: j * 0.42), [RED, '#ffffff'], at=tuple(low), turn=(0, 0, lean), angle=60)
        brace = [(side * 2.5, 3.1, 0), (side * 2.1, 3.62, 0), (side * 1.6, 4.1, 0)]
        c.add(tube(curve(brace, 7), 0.12, 8), '#b9603a', angle=70)
    beam = curve([(-3.5, 4.52, 0), (-1.8, 4.42, 0), (0, 4.4, 0), (1.8, 4.42, 0), (3.5, 4.52, 0)], 11)
    c.add(tube(beam, 0.28, 8, up=(0, 1, 0)), '#b9603a', angle=60)
    out = []
    for x in np.linspace(-3.75, 3.75, 27):
        edge = math.sqrt(max(0, 1 - (x / 3.78) ** 4))
        bump = 0.44 + 0.13 * math.sin(x * 1.9 + 0.6) + 0.06 * math.sin(x * 4.3)
        row = []
        for a in np.linspace(0, TAU, 12, endpoint=False):
            y = math.sin(a)
            drip = 0.1 * max(0, math.sin(x * 5.2 + (2 if math.cos(a) > 0 else 0))) if y < -0.2 else 0
            row.append((x, 4.66 + (y * bump if y > 0 else y * 0.16 - drip) * edge, math.cos(a) * 0.62 * max(edge, 0.05)))
        out.append(row)
    c.add(grid(out), SNOW, angle=80)
    for k in range(13):
        x = -2.3 + 4.6 * k / 12
        y = 4.02 - 0.42 * (1 - ((k % 4) - 2) ** 2 / 4) if k % 4 else 4.06
        ball(c, (x, y, 0.34), 0.105, ['#ff4f6d', '#ffd24a', '#3ddc97', '#4fb4ff'][k % 4], 8)
        ball(c, (x, y, -0.34), 0.105, ['#4fb4ff', '#3ddc97', '#ffd24a', '#ff4f6d'][k % 4], 8)
    for z in (0.34, -0.34):
        sag = [(-2.3 + 4.6 * k / 24, 4.1 - 0.4 * abs(math.sin(k / 24 * math.pi * 3)), z) for k in range(25)]
        c.add(tube(sag, 0.035, 5), '#2f9e62', angle=80)
    star(c, (0, 5.72, 0), 0.62, GOLD, 0.3)
    c.add(lathe([(0.2, 0), (0.12, 0.3), (0, 0.32)], 10), GOLD, at=(0, 5.0, 0), angle=50)
    for side in (-1, 1):
        for z in (-0.34, 0.34):
            for k in (-1, 1):
                c.add(tube(curve([(0, 0, 0), (k * 0.3, 0.2, 0), (k * 0.36, -0.08, 0), (0, 0, 0)], 9), 0.085, 6, flat=0.6), '#2fae66', at=(side * 2.62, 2.9, z), angle=70)
            ball(c, (side * 2.62, 2.9, z * 1.15), 0.12, GOLD, 8)
    return c


def frame_praia():
    c = Clay('frame_praia')
    for side, low, high in posts():
        c.add(lump((1.0, 0.36, 0.9), 9 + side, 0.07, 16, 8), '#ffe0a0', at=(side * BASE, 0.06, 0), angle=80)
        for k, (ox, oz, r) in enumerate(((0, 0.2, 0.2), (-0.2, -0.14, 0.18), (0.2, -0.14, 0.19))):
            a = low + np.array([ox, 0, oz])
            b = high + np.array([ox * 0.8, 0.2 - 0.14 * k, oz])
            rows = []
            size = np.linalg.norm(b - a)
            for step in range(6):
                y = size * step / 5
                rows += [(r * 0.94, y), (r * 1.16, y + 0.05), (r * 0.94, y + 0.1)]
            lean = math.atan2(-(b - a)[0], (b - a)[1])
            c.add(lathe([(0, 0)] + rows + [(0, size + 0.12)], 9, paint=lambda j, i: 1 if j % 3 == 1 else 0), [['#ffd57a', '#f7bd58', '#ffe098'][k], '#d99236'], at=tuple(a), turn=(0, 0, lean), angle=50)
        for y in (0.95, 1.1, 3.3, 3.45):
            k = y / HIGH
            p = low + (high - low) * k
            c.add(tube(ring(0.42, 14), 0.075, 6, closed=True), CREAM, at=tuple(p), angle=80)
    for z in (-0.16, 0.16):
        c.add(tube(curve([(-3.5, 4.36, z), (0, 4.5, z), (3.5, 4.36, z)], 7), 0.17, 9), '#e8a94a', angle=70)
    for layer, (y, wide, long) in enumerate(((4.62, 1.5, 7.9), (4.98, 1.02, 7.1), (5.28, 0.56, 6.2))):
        for face in (-1, 1):
            rows = []
            count = 36
            for j, k in enumerate((0, 0.35, 0.7, 1)):
                row = []
                for i in range(count + 1):
                    x = (i / count - 0.5) * long
                    fringe = 0.16 * (i % 2) * (k > 0.9) + 0.05 * math.sin(i * 2.7) * k
                    row.append((x * (1 + 0.03 * k), y + 0.42 - k * 0.74 - fringe - 0.16 * (x / long * 2) ** 2, face * (0.02 + wide * k * 0.8)))
                rows.append(row)
            back = [[(p[0], p[1] - 0.16, p[2] - face * 0.1) for p in row] for row in rows]
            sheet = rows + back[::-1]
            c.add(grid(sheet, paint=lambda j, i: (i // 2 + layer) % 2, loop=False), ['#ffc65a', '#f5ae42'], angle=48)
    star(c, (2.62, 2.35, 0.5), 0.42, '#ff7a5c', 0.2, turn=(0.1, 0, 0.3))
    c.add(tube(ring(0.42, 24), 0.15, 9, closed=True, paint=lambda j, i: (j // 3) % 2), ['#ff4f5e', '#ffffff'], at=(-2.66, 2.3, 0.5), turn=(math.pi / 2, 0, 0), angle=80)
    for x, z, color in ((3.5, 0.5, '#ff9ccb'), (-3.4, 0.62, '#7fdcff'), (2.2, 0.8, '#ffffff')):
        c.add(globe((0.2, 0.15), SOFT, 12, swell=None), color, at=(x, 0.16, z), angle=80)
    return c


def log(c, a, b, r, color='#a4593a', end='#ffd394', seg=10):
    a, b = np.array(a, float), np.array(b, float)
    way = np.stack([a + (b - a) * k for k in np.linspace(0, 1, 4)])
    c.add(tube(way, [r * 1.04, r, r * 0.98, r * 1.03], seg, tips=(0.05, 0.05)), color, angle=50)
    along = (b - a) / np.linalg.norm(b - a)
    for p, d in ((a, -1), (b, 1)):
        q = p + along * d * r * 0.05
        c.add(tube([q, q + along * d * 0.05], r * 0.8, seg, tips=(0.02, 0.02)), end, angle=40)


def frame_serra():
    c = Clay('frame_serra')
    for side, low, high in posts():
        stone(c, side, ['#a89ad8', '#8d80c6', '#bdb1e6'], 13 + side)
        log(c, low, high + np.array([0, 0.45, 0]), 0.34)
        log(c, (side * 2.68, 2.7, 0), (side * 1.35, 4.2, 0), 0.15)
        for k in (0.36, 0.9):
            p = low + (high - low) * k
            for turn in (-0.08, 0.08):
                c.add(tube(ring(0.38, 14), 0.06, 6, closed=True), '#ffe2b0', at=tuple(p + np.array([0, turn, 0])), angle=80)
    log(c, (-3.6, 4.32, 0), (3.6, 4.42, 0), 0.3)
    log(c, (-3.2, 4.78, -0.34), (3.3, 4.86, -0.34), 0.2, '#b9693f')
    log(c, (-3.3, 4.86, 0.34), (3.2, 4.78, 0.34), 0.2, '#b9693f')
    for k, (x, wide) in enumerate(zip(np.linspace(-3.1, 3.1, 8), [0.86, 0.8, 0.9, 0.84, 0.88, 0.8, 0.9, 0.84])):
        for face in (-1, 1):
            c.add(rbox((wide, 0.15, 1.35), 0.06, 1), ['#c8743f', '#b5612f', '#d98a4e'][(k + (face > 0)) % 3], at=(x, 5.1 + 0.05 * math.sin(k * 2.1), face * 0.52), turn=(face * 0.46, 0.04 * math.sin(k * 3.3), 0.03 * math.sin(k * 1.7)), angle=50)
    c.add(tube(curve([(-3.5, 5.42, 0), (0, 5.36, 0), (3.5, 5.42, 0)], 8), 0.16, 8), '#a4593a', angle=70)
    for x, z, r in ((-2.6, 0.7, 0.3), (-2.1, 0.86, 0.2), (1.5, -0.74, 0.3), (2.9, 0.62, 0.26), (0.4, 0.9, 0.2), (-0.8, -0.86, 0.24)):
        c.add(fluff((r * 1.5, r * 0.62, r * 1.2), 9, 0.24, 12, 6), '#7ccf5a', at=(x, 5.38 - abs(z) * 0.42, z), angle=80)
    for side in (-1, 1):
        x = side * 3.42
        c.add(tube([(x, 4.2, 0), (x, 3.85, 0)], 0.035, 5), INK, angle=80)
        c.add(lathe([(0, 0.34), (0.1, 0.32), (0.27, 0.18), (0.22, 0.15), (0.2, -0.16), (0.25, -0.18), (0.2, -0.28), (0, -0.29)], 8, paint=lambda j, i: 1 if j == 3 else 0), ['#5a3a6a', '#ffb93c'], at=(x, 3.6, 0), angle=30)
    return c


def book(c, at, size, cover, turn=0.0, tilt=0.0):
    w, h, d = size
    c.add(rbox((w * 0.93, h * 0.62, d * 0.93), 0.03, 1), CREAM, at=(at[0] + w * 0.02, at[1], at[2]), turn=(tilt, turn, 0), angle=40)
    for side in (-1, 1):
        c.add(rbox((w, h * 0.22, d), 0.03, 1), cover, at=(at[0], at[1] + side * h * 0.4, at[2]), turn=(tilt, turn, 0), angle=50)
    spine = np.array([math.cos(turn) * -w * 0.48, 0, math.sin(turn) * w * 0.48])
    c.add(rbox((h * 0.34, h, d), 0.07, 1), cover, at=tuple(np.array(at) + spine), turn=(tilt, turn, 0), angle=50)
    for k in (-0.3, 0.3):
        c.add(rbox((h * 0.4, h * 1.05, 0.09), 0.02, 1), GOLD, at=tuple(np.array(at) + spine + np.array([math.sin(turn) * k * d, 0, math.cos(turn) * k * d])), turn=(tilt, turn, 0), angle=50)


def frame_mistico():
    c = Clay('frame_mistico')
    piles = [[('#6b3fd0', 1.5, 0.36, 1.2, 0.2), ('#1fa793', 1.34, 0.3, 1.06, -0.35), ('#d2447e', 1.16, 0.28, 0.96, 0.12)], [('#d2447e', 1.52, 0.34, 1.18, -0.16), ('#e8932a', 1.3, 0.3, 1.04, 0.4), ('#6b3fd0', 1.14, 0.3, 0.94, -0.1)]]
    for side, low, high in posts():
        y = 0.0
        for cover, w, h, d, turn in piles[side > 0]:
            book(c, (low[0], y + h / 2, 0), (w, h, d), cover, turn + (math.pi if side > 0 else 0))
            y += h
        foot = low + np.array([0, y - 0.08, 0])
        for k, (r, color) in enumerate(((0.21, '#8a5c86'), (0.18, '#a8749c'), (0.15, '#74496f'))):
            way = []
            for s in np.linspace(0, 1, 15):
                a = s * 5.4 * side + k * TAU / 3
                wide = 0.2 + 0.2 * (1 - s) ** 3
                way.append(foot + (high + np.array([0, 0.34, 0]) - foot) * s + np.array([math.cos(a) * wide, 0, math.sin(a) * wide]))
            c.add(tube(way, np.linspace(r * 1.25, r * 0.86, 15), 9), color, angle=70)
        limb = [(side * 2.52, 2.95, 0.06), (side * 2.2, 3.45, 0.1), (side * 1.74, 3.92, 0), (side * 1.5, 4.36, 0)]
        c.add(tube(curve(limb, 9), np.linspace(0.16, 0.1, 9), 8), '#8a5c86', angle=70)
        for k, (dx, h, dz, r) in enumerate(((0.36, 1.5, 0.22, 0.24), (0.3, 1.94, -0.24, 0.18), (-0.34, 1.72, 0.26, 0.16))):
            at = (side * (2.72 + dx), h, dz)
            c.add(tube([(side * 2.7, h - 0.2, dz * 0.5), (at[0] - side * 0.04, h - 0.1, dz * 0.9), (at[0], h, dz)], 0.055, 7), '#f3e6ff', angle=70)
            c.add(lathe([(0, 0.62 * r / 0.24 * 0.4), (r * 0.62, r * 0.74), (r, r * 0.16), (r * 0.94, 0), (0, 0.02)], 12, paint=lambda j, i: 1 if j >= 2 else 0), [['#58f0d0', '#ff8fd8', '#58f0d0'][k], '#eafff8'], at=at, angle=60)
    beam = curve([(-3.3, 4.62, 0), (-1.6, 4.44, 0), (0.6, 4.46, 0), (2.6, 4.62, 0), (4.3, 4.98, 0)], 15)
    c.add(tube(beam, np.linspace(0.23, 0.17, 15), 9, up=(0, 1, 0)), '#b9693f', angle=60)
    ball(c, (4.36, 5.0, 0), 0.24, GOLD, 12)
    broom = [(0.2, 0.2), (0.3, 0.06), (0.36, -0.05), (0.62, -0.5), (0.72, -1.0), (0.6, -1.52), (0.34, -1.9), (0, -1.98)]
    c.add(lathe(broom, 20, paint=lambda j, i: 2 if j < 2 else i % 2, swell=lambda j, i: 0.045 * (i % 2) * (j > 2), lift=lambda j, i: -0.16 * (i % 4 == 0) * (j == 6)), ['#f2bd5a', '#d9963a', '#c8743f'], at=(-3.42, 4.65, 0), turn=(0, 0, -math.pi / 2 - 0.12), angle=50)
    for r, x in ((0.4, -3.62), (0.5, -3.84)):
        c.add(tube(ring(r, 18), 0.075, 7, closed=True), RED, at=(x, 4.68 + (x + 3.62) * -0.1, 0), turn=(0, 0, math.pi / 2 - 0.12), angle=80)
    purple, light = '#5b3fc4', '#7f63ea'
    brim = [(0, 0.1), (0.9, 0.11), (1.66, 0.02), (1.98, -0.06), (2.04, -0.13), (1.94, -0.17), (1.0, -0.05), (0, -0.04)]
    wave = lambda j, i: 0.11 * math.sin(TAU * i / 32 * 3 + 0.8) * (j in (2, 3, 4, 5))
    c.add(lathe(brim, 32, lift=wave, paint=lambda j, i: 1 if j in (3, 4) else 0), [purple, light], at=(0.25, 4.86, 0), scale=(1.12, 1, 0.74), angle=60)
    spine = curve([(0.25, 5.0, 0), (0.2, 5.56, 0), (0.36, 6.2, 0), (0.86, 6.78, 0), (1.5, 6.96, 0), (2.02, 6.66, 0)], 15)
    width = [1.2, 1.12, 1.0, 0.9, 0.8, 0.71, 0.63, 0.56, 0.49, 0.42, 0.35, 0.28, 0.22, 0.16, 0.09]
    folds = lambda j, i: 1 if j in (5, 9) else 0
    c.add(tube(spine, width, 18, paint=folds, flat=0.78, up=(0, 0, 1), tips=(0.08, 0.55)), [purple, light], angle=70)
    c.add(tube(ring(1.2, 30), 0.17, 8, closed=True, flat=1.5), GOLD, at=(0.24, 5.12, 0), scale=(1, 1, 0.78), angle=80)
    for z in (0.98, -0.98):
        emblem(c, z * 1.17, 5.13, 0.4, '#fff0b8')
        for x, y, r, lean in ((-0.36, 5.86, 0.2, 0.3), (0.74, 5.94, 0.15, -0.2), (0.38, 6.38, 0.13, 0.5)):
            deep = 0.76 * (1 - (y - 5.1) * 0.36)
            star(c, (x, y, math.copysign(deep, z)), r, GOLD, 0.12, turn=(0, 0, lean))
    c.add(tube([(2.02, 6.62, 0), (2.06, 6.2, 0)], 0.03, 5), GOLD, angle=80)
    moon = [(math.cos(a) * 0.4, math.sin(a) * 0.4) for a in np.linspace(math.radians(52), math.radians(308), 15)] + [(0.17 + math.cos(a) * 0.3, math.sin(a) * 0.3) for a in np.linspace(math.radians(290), math.radians(70), 11)]
    c.add(slab(moon, 0.2, 0.05, 2, side=0), '#ffe88a', at=(2.04, 5.82, 0), turn=(0, 0, 0.35), angle=40)
    owl = (3.24, 5.29, 0)
    ball(c, owl, 0.36, '#f3e9ff', 14, scale=(0.92, 1.14, 0.86))
    ball(c, (owl[0], owl[1] - 0.05, -0.12), 0.28, '#ffffff', 12, scale=(0.86, 1.05, 0.86))
    for face in (-1, 1):
        ball(c, (owl[0] + face * 0.13, owl[1] - 0.39, -0.12), 0.075, '#ff9a3c', 8, scale=(1, 0.7, 1.3))
        ball(c, (owl[0] + face * 0.33, owl[1] - 0.05, 0.03), 0.2, '#b79ce8', 10, scale=(0.4, 1.3, 0.9), turn=(0, 0, face * 0.18))
        c.add(lathe([(0.09, 0), (0.05, 0.13), (0, 0.2)], 8), '#b79ce8', at=(owl[0] + face * 0.2, owl[1] + 0.36, 0), turn=(0, 0, face * -0.35), angle=50)
    eyes(c, (owl[0], owl[1] + 0.13, -0.28), 0.135, 0.13, white='#ffd95a')
    c.add(lathe([(0.055, 0), (0, 0.12)], 8), '#ff9a3c', at=(owl[0], owl[1] + 0.05, -0.36), turn=(-2.5, 0, 0), angle=60)
    for x, drop in ((-2.05, 0.62), (2.0, 0.5)):
        top = 4.42 if x < 0 else 4.5
        c.add(tube([(x, top, 0), (x, top - drop, 0)], 0.03, 5), INK, angle=80)
        c.add(lathe([(0, 0.3), (0.07, 0.29), (0.25, 0.14), (0.2, 0.11), (0.19, -0.18), (0.24, -0.2), (0.18, -0.3), (0, -0.31)], 8, paint=lambda j, i: 1 if j == 3 else 0), ['#4a3578', '#ffcf6b'], at=(x, top - drop - 0.28, 0), angle=30)
    return c


def bow(c, at, color, size=1.0):
    x, y, z = at
    for side in (-1, 1):
        for face in (0, math.pi / 2):
            path = curve([(0, 0, 0), (side * 0.2, 0.26, 0), (side * 0.42, 0.2, 0), (side * 0.32, 0.02, 0), (0, 0, 0)], 11)
            c.add(tube(path * size, 0.07 * size, 6, flat=1.7), color, at=(x, y + 0.02, z), turn=(0, face + 0.4, 0), angle=70)
    ball(c, (x, y + 0.08 * size, z), 0.13 * size, color, 9)


def gift(name, box, ribbon, danger=False):
    c = Clay(name)
    c.add(rbox((1.14, 0.86, 1.14), 0.11, 2, taper=1.04), box, at=(0, 0.43, 0), angle=50)
    c.add(rbox((1.3, 0.3, 1.3), 0.1, 2), box, at=(0, 0.92, 0), angle=50)
    for size, y, tall in ((1.2, 0.42, 0.8), (1.36, 0.92, 0.34)):
        c.add(rbox((size, tall, 0.28), 0.05, 1), ribbon, at=(0, y, 0), angle=50)
        c.add(rbox((0.28, tall, size), 0.05, 1), ribbon, at=(0, y, 0), angle=50)
    if danger:
        path = curve([(0, 1.05, 0), (0.05, 1.3, 0), (0.24, 1.44, 0), (0.42, 1.36, 0)], 8)
        c.add(tube(path, 0.075, 7), '#ffe2b0', angle=70)
        ball(c, (0.46, 1.34, 0), 0.15, '#ff7a2a', 9)
        for z in (0.62, -0.62):
            c.add(slab([(-0.13, 0.27), (0.13, 0.27), (0.075, -0.1), (-0.075, -0.1)], 0.08, 0.025, 1, side=0), '#ffe066', at=(-0.33, 0.5, z), angle=40)
            ball(c, (-0.33, 0.24, z), 0.085, '#ffe066', 8, scale=(1, 1, 0.5))
    else:
        bow(c, (0, 1.06, 0), ribbon)
    return c


def parachute():
    c = Clay('parachute')
    lats = [4, 20, 38, 56, 74, 90]
    dip = lambda j, i: -7 * abs(math.sin(i / 24 * math.pi * 8)) if j == 0 else 0
    paint = lambda j, i: (i // 3) % 2
    c.add(globe((1.65, 1.35), lats, 24, paint=paint, sway=dip), ['#ff4f6d', '#fff6e6'], at=(0, 2.35, 0), angle=70)
    inner = globe((1.58, 1.27), lats, 24, paint=paint, sway=dip)
    import bmesh
    bmesh.ops.reverse_faces(inner, faces=inner.faces)
    c.add(inner, ['#c42f58', '#e0c8e6'], at=(0, 2.35, 0), angle=70)
    for k in range(8):
        a = -TAU * k / 8 
        c.add(tube([(0, 0, 0), (math.sin(a) * 1.6, 2.36, math.cos(a) * 1.6)], 0.028, 4), '#fff6e6', angle=80)
    return c


def capybara(c, at, coat='#c9824a'):
    x, y, z = at
    c.add(globe((0.44, 0.52), LATS, 16), coat, at=(x, y + 0.42, z), scale=(1, 1, 0.95), angle=80)
    c.add(rbox((0.56, 0.5, 0.86), 0.17, 3, taper=0.92), coat, at=(x, y + 1.06, z - 0.18), angle=70)
    c.add(rbox((0.5, 0.36, 0.3), 0.12, 3), '#a4623a', at=(x, y + 1.0, z - 0.54), angle=70)
    for side in (-1, 1):
        ball(c, (x + side * 0.1, y + 1.06, z - 0.7), 0.045, INK, 7)
        ball(c, (x + side * 0.285, y + 1.17, z - 0.3), 0.075, INK, 9, scale=(0.5, 1, 1))
        ball(c, (x + side * 0.312, y + 1.2, z - 0.325), 0.025, '#ffffff', 6)
        ball(c, (x + side * 0.25, y + 1.33, z + 0.1), 0.1, '#a4623a', 8, scale=(0.6, 1, 0.8))
        c.add(tube(curve([(x + side * 0.36, y + 0.66, z), (x + side * 0.44, y + 0.5, z - 0.24), (x + side * 0.22, y + 0.52, z - 0.5)], 6), 0.12, 7), coat, angle=80)
    c.add(tube(ring(0.33, 16), 0.12, 7, closed=True), '#3ddc97', at=(x, y + 0.82, z - 0.02), angle=80)
    c.add(tube(ring(0.27, 16), 0.09, 7, closed=True), '#ffffff', at=(x, y + 1.36, z - 0.02), angle=80)
    hat = curve([(x, y + 1.36, z), (x, y + 1.62, z + 0.03), (x + 0.1, y + 1.78, z + 0.14), (x + 0.3, y + 1.72, z + 0.24)], 8)
    c.add(tube(hat, [0.27, 0.25, 0.22, 0.19, 0.15, 0.12, 0.09, 0.06], 12), RED, angle=80)
    ball(c, (x + 0.36, y + 1.68, z + 0.26), 0.12, '#ffffff', 9)


def sleigh():
    c = Clay('sleigh')
    side = curve([(-1.55, 0.62, 0), (-1.2, 0.42, 0), (0.2, 0.36, 0), (1.3, 0.42, 0), (1.72, 0.9, 0), (1.68, 1.72, 0), (1.42, 1.9, 0), (1.12, 1.6, 0), (0.72, 1.2, 0), (-0.5, 1.02, 0), (-1.1, 1.1, 0), (-1.5, 1.42, 0), (-1.86, 1.3, 0), (-1.84, 0.92, 0)], 34, closed=True)
    c.add(slab([(p[0], p[1]) for p in side], 1.62, 0.1, 2, side=0), RED, turn=(0, -math.pi / 2, 0), angle=50)
    for x in (-0.84, 0.84):
        trim = [(x, p[1], p[0]) for p in side[14:33]]
        c.add(tube(trim, 0.075, 6), GOLD, angle=80)
        runner = curve([(x * 1.02, 0.0, 1.7), (x * 1.02, 0.0, 0.2), (x * 1.02, 0.0, -1.4), (x * 1.02, 0.16, -2.2), (x * 1.02, 0.62, -2.5), (x * 1.02, 0.86, -2.24), (x * 1.02, 0.66, -2.06)], 22)
        c.add(tube(runner, 0.085, 7), GOLD, angle=80)
        for z in (-1.0, 0.0, 1.0):
            c.add(tube([(x * 1.02, 0.02, z), (x * 0.92, 0.46, z)], 0.07, 6), DEEP, angle=80)
        star(c, (x * 1.03, 0.78, 0.3), 0.26, GOLD, 0.1, turn=(0, math.pi / 2, 0))
    c.add(rbox((1.3, 0.3, 0.7), 0.1, 2), '#8a2f5c', at=(0, 1.05, -0.35), angle=50)
    c.add(fluff((0.74, 0.86, 0.72), 12, 0.1, 18, 10), '#d99a5a', at=(0, 1.62, 0.86), angle=80)
    c.add(tube(ring(0.36, 14), 0.075, 6, closed=True), GOLD, at=(0, 2.36, 0.86), angle=80)
    for x, y, z, color, turn in ((-0.3, 2.46, 0.74, '#4fb4ff', 0.4), (0.26, 2.5, 0.98, '#3ddc97', -0.3), (0.0, 2.64, 0.7, '#ffd24a', 0.9)):
        c.add(rbox((0.42, 0.42, 0.42), 0.06, 1), color, at=(x, y, z), turn=(0.3, turn, 0.2), angle=50)
        c.add(rbox((0.45, 0.45, 0.12), 0.03, 1), '#ffffff', at=(x, y, z), turn=(0.3, turn, 0.2), angle=50)
    capybara(c, (0, 1.12, -0.42))
    return c


def deer():
    c = Clay('deer')
    coat, pale, dark = '#c8784a', '#ffdcae', '#7a4436'
    c.add(globe((0.36, 0.38), LATS, 14), coat, at=(0, 1.12, 0.12), scale=(1, 1, 2.05), angle=80)
    ball(c, (0, 0.98, 0.1), 0.3, pale, 12, scale=(0.9, 0.9, 1.9))
    c.add(tube(curve([(0, 1.24, -0.5), (0, 1.55, -0.78), (0, 1.86, -0.9)], 6), [0.26, 0.23, 0.2, 0.18, 0.17, 0.17], 10), coat, angle=80)
    c.add(rbox((0.36, 0.36, 0.52), 0.13, 3, taper=0.95), coat, at=(0, 1.98, -1.04), angle=70)
    ball(c, (0, 1.9, -1.32), 0.17, pale, 12, scale=(1, 0.85, 1.1))
    ball(c, (0, 1.95, -1.48), 0.085, INK, 9)
    for side in (-1, 1):
        ball(c, (side * 0.18, 2.06, -1.12), 0.06, INK, 8, scale=(0.6, 1.2, 1))
        c.add(globe((0.09, 0.17), SOFT, 8), coat, at=(side * 0.27, 2.1, -0.84), turn=(0, 0, side * -1.1), scale=(1, 1, 0.5), angle=80)
        horn = curve([(side * 0.1, 2.12, -0.94), (side * 0.2, 2.4, -0.84), (side * 0.4, 2.62, -0.86), (side * 0.38, 2.9, -0.96)], 9)
        c.add(tube(horn, 0.048, 6), pale, angle=80)
        c.add(tube(curve([(side * 0.27, 2.48, -0.84), (side * 0.2, 2.66, -0.98), (side * 0.18, 2.78, -1.06)], 5), 0.04, 6), pale, angle=80)
        c.add(tube(curve([(side * 0.4, 2.62, -0.86), (side * 0.56, 2.74, -0.8), (side * 0.6, 2.86, -0.8)], 5), 0.04, 6), pale, angle=80)
        front = curve([(side * 0.2, 1.0, -0.42), (side * 0.22, 0.78, -0.86), (side * 0.22, 0.42, -0.92 - side * 0.1)], 7)
        c.add(tube(front, [0.13, 0.11, 0.09, 0.085, 0.075, 0.07, 0.07], 7), coat, angle=80)
        ball(c, (side * 0.22, 0.36, -0.93 - side * 0.1), 0.095, dark, 8, scale=(1, 1.1, 1.2))
        hind = curve([(side * 0.2, 1.02, 0.66), (side * 0.22, 0.74, 0.88), (side * 0.22, 0.52, 1.34 + side * 0.1)], 7)
        c.add(tube(hind, [0.16, 0.13, 0.1, 0.09, 0.08, 0.07, 0.07], 7), coat, angle=80)
        ball(c, (side * 0.22, 0.48, 1.42 + side * 0.1), 0.095, dark, 8, scale=(1, 1, 1.3))
    ball(c, (0, 1.36, 0.92), 0.13, '#ffffff', 9)
    c.add(tube(ring(0.27, 14), 0.06, 6, closed=True), RED, at=(0, 1.46, -0.66), turn=(0.72, 0, 0), angle=80)
    c.add(tube(ring(0.4, 16), 0.055, 6, closed=True), RED, at=(0, 1.12, -0.02), turn=(math.pi / 2, 0, 0), angle=80)
    ball(c, (0, 1.24, -0.92), 0.09, GOLD, 9)
    return c


def launcher():
    c = Clay('launcher')
    c.add(rbox((2.3, 1.05, 1.5), 0.1, 2, taper=1.05), '#d9774a', at=(0, 0.56, 0), angle=50)
    for y in (0.26, 0.84):
        c.add(rbox((2.44, 0.24, 1.64), 0.06, 1), '#ffb55a', at=(0, y, 0), angle=50)
    for x in (-1.08, 1.08):
        for z in (-0.7, 0.7):
            c.add(rbox((0.3, 1.2, 0.3), 0.08, 1), '#6b4fd6', at=(x, 0.6, z), angle=50)
    colors = ['#ff4f6d', '#ffd24a', '#3ddc97', '#4fb4ff', '#b26bff']
    for k in range(5):
        x = (k - 2) * 0.42
        lean = -(k - 2) * 0.13
        c.add(lathe([(0, 0), (0.18, 0), (0.18, 0.3), (0.2, 0.32), (0.2, 0.42), (0.18, 0.44), (0.18, 0.74), (0.225, 0.76), (0.225, 0.88), (0.14, 0.88), (0.13, 0.5), (0, 0.5)], 12, paint=lambda j, i: 1 if j in (2, 3, 4) else 2 if j > 8 else 0), [colors[k], '#ffffff', INK], at=(x, 1.02, 0.12 * (-1) ** k), turn=(0, 0, lean), angle=40)
    for z, turn in ((0.86, 0), (-0.86, math.pi)):
        star(c, (0, 0.56, z), 0.4, GOLD, 0.12, turn=(0, turn, 0))
    return c


def rocket():
    c = Clay('rocket')
    c.add(lathe([(0, -0.4), (0.16, -0.4), (0.19, -0.3), (0.19, 0.3), (0.26, 0.32), (0.16, 0.6), (0, 0.86)], 12, paint=lambda j, i: 1 if j >= 4 else 2 if j == 2 and i % 4 < 2 else 0), ['#ffffff', '#ff4f6d', '#4fb4ff'], angle=44)
    c.add(tube([(0.12, -0.5, 0), (0.12, -1.3, 0)], 0.045, 6), '#ffcf8f', angle=80)
    return c


def lantern():
    c = Clay('lantern')
    c.add(lump((0.72, 0.36, 0.72), 4, 0.08, 14, 7), SNOW, at=(0, 0.08, 0), angle=80)
    cane = curve([(0, 0, 0), (0.05, 1.3, 0), (-0.05, 2.5, 0), (0.05, 3.3, 0), (0.45, 3.66, 0), (0.95, 3.5, 0)], 16)
    c.add(tube(cane, np.linspace(0.17, 0.1, 16), 9), '#a4593a', angle=70)
    cap = curve([(0.0, 3.36, 0), (0.42, 3.74, 0), (0.92, 3.6, 0)], 8)
    c.add(tube(cap, [0.09, 0.14, 0.17, 0.16, 0.17, 0.16, 0.13, 0.08], 8), SNOW, angle=80)
    c.add(tube([(0.95, 3.5, 0), (0.95, 3.16, 0)], 0.035, 5), INK, angle=80)
    x, y = 0.95, 2.62
    c.add(lathe([(0, 0.62), (0.09, 0.56), (0.14, 0.46), (0.44, 0.28), (0.42, 0.2), (0, 0.2)], 10), '#6b3fa0', at=(x, y, 0), angle=40)
    c.add(lathe([(0, 0.66), (0.12, 0.6), (0.4, 0.38), (0.36, 0.32), (0.2, 0.46), (0, 0.5)], 10), SNOW, at=(x, y, 0), angle=60)
    c.add(lathe([(0, -0.24), (0.34, -0.24), (0.36, -0.34), (0.16, -0.46), (0, -0.46)], 10), '#6b3fa0', at=(x, y, 0), angle=40)
    for k in range(5):
        a = TAU * k / 5
        c.add(tube([(x + math.cos(a) * 0.33, y - 0.26, math.sin(a) * 0.33), (x + math.cos(a) * 0.36, y + 0.24, math.sin(a) * 0.36)], 0.035, 5), '#6b3fa0', angle=80)
    return c


def lamp():
    c = Clay('lamp')
    c.add(lathe([(0, -0.24), (0.22, -0.22), (0.28, 0), (0.26, 0.2), (0, 0.22)], 12), '#ffffff', at=(0.95, 2.62, 0), angle=70)
    return c


def planks(c, size, at, color, bands, count=4):
    w, h, d = size
    for k in range(count):
        y = at[1] - h / 2 + h * (k + 0.5) / count
        c.add(rbox((w, h / count * 0.98, d), 0.045, 1), color[k % len(color)], at=(at[0], y, at[2]), angle=50)
    for x in bands:
        c.add(rbox((0.2, h + 0.06, d + 0.12), 0.05, 1), GOLD, at=(at[0] + x, at[1], at[2]), angle=50)


def chest():
    c = Clay('chest')
    planks(c, (1.9, 0.9, 1.25), (0, 0.47, 0), ['#c8643a', '#b5532f'], (-0.72, 0.72), 3)
    c.add(fluff((0.84, 0.36, 0.5), 22, 0.3, 24, 10), '#ffc93c', at=(0, 0.92, 0), angle=60)
    for x, z, color in ((-0.42, 0.1, '#ff4f8a'), (0.36, -0.16, '#3ddcc0'), (0.1, 0.26, '#8a6bff'), (-0.06, -0.24, '#4fb4ff')):
        c.add(lathe([(0, -0.14), (0.15, 0.02), (0.1, 0.11), (0, 0.11)], 6), color, at=(x, 1.24, z), turn=(0.4 * x, 0, -0.5 * x), angle=20)
    return c


def lid():
    c = Clay('lid')
    arc = [(0.0, 0.0)] + [(0.625 - math.cos(a) * 0.64, math.sin(a) * 0.62 + 0.04) for a in np.linspace(0, math.pi, 11)] + [(1.25, 0.0)]
    c.add(slab([(p[0], p[1]) for p in arc], 1.9, 0.05, 1, side=0), '#c8643a', turn=(0, math.pi / 2, 0), at=(0, 0, 0), angle=50)
    for x in (-0.72, 0.72):
        c.add(slab([(0.625 + (p[0] - 0.625) * 1.06, p[1] * 1.07) for p in arc], 0.2, 0.04, 1, side=0), GOLD, turn=(0, math.pi / 2, 0), at=(x, 0, 0), angle=50)
    c.add(rbox((0.4, 0.46, 0.16), 0.07, 2), GOLD, at=(0, 0.02, -1.3), angle=50)
    ball(c, (0, 0.05, -1.39), 0.08, INK, 9, scale=(1, 1, 0.4))
    c.add(rbox((0.07, 0.17, 0.05), 0.02, 1), INK, at=(0, -0.06, -1.385), angle=50)
    return c


def cross():
    c = Clay('cross')
    for k, turn in enumerate((0.78, -0.82)):
        rows = [(-1.9, 0.2), (-1.7, 0.4), (-0.9, 0.36), (0, 0.42), (0.9, 0.37), (1.72, 0.42), (1.92, 0.18)]
        outline = [(x, y) for x, y in rows] + [(x, -y * 0.94) for x, y in rows[::-1]]
        c.add(slab(outline, 0.2, 0.07, 2, side=0), '#ff3f55', at=(0, 0.1 + 0.05 * k, 0), turn=(math.pi / 2, turn, 0), angle=50)
    return c


def sheep():
    c = Clay('sheep')
    skin = '#4d3b78'
    c.add(fluff((0.66, 0.6, 0.82), 30, 0.24, 26, 14), '#ffffff', at=(0, 0.92, 0.06), angle=80)
    c.add(globe((0.27, 0.31), LATS, 14), skin, at=(0, 1.2, -0.92), turn=(0.35, 0, 0), scale=(1, 1.1, 1), angle=80)
    c.add(fluff((0.32, 0.22, 0.27), 9, 0.26, 14, 7), '#ffffff', at=(0, 1.52, -0.8), angle=80)
    eyes(c, (0, 1.28, -1.13), 0.13, 0.105)
    ball(c, (0, 1.05, -1.2), 0.05, '#ff9cb8', 7, scale=(1.4, 0.8, 0.8))
    for side in (-1, 1):
        c.add(globe((0.1, 0.22), SOFT, 9), skin, at=(side * 0.38, 1.3, -0.84), turn=(0, 0, side * 1.25), scale=(1, 1, 0.55), angle=80)
        for z in (-0.42, 0.5):
            c.add(tube([(side * 0.29, 0.56, z), (side * 0.3, 0.12, z)], [0.115, 0.105], 8), skin, angle=70)
    ball(c, (0, 1.06, 0.92), 0.19, '#ffffff', 10)
    return c


def fence():
    c = Clay('fence')
    for x in (-1.2, 1.2):
        c.add(rbox((0.26, 1.35, 0.26), 0.08, 2, taper=0.86), '#ffe6bd', at=(x, 0.52, 0), turn=(0, 0.1 * x, 0.03 * x), angle=50)
        ball(c, (x * 0.985, 1.24, 0), 0.17, '#ff7a5c', 10)
    for y, tilt in ((0.42, 0.03), (0.86, -0.035)):
        c.add(rbox((2.5, 0.2, 0.13), 0.055, 2), '#ffd394', at=(0, y, 0), turn=(0, 0, tilt), angle=50)
    return c


def boulder():
    c = Clay('boulder')
    paint = lambda j, i: 1 if math.sin(i * 1.1 + j * 0.9) + math.sin(j * 1.7 - i * 0.4) > 1.05 else 0
    c.add(lump((1, 1, 1), 2.4, 0.075, 30, 18, paint=paint), ['#a493dc', '#b9aaea'], angle=70)
    for d, r in (((0.8, 0.5, 0.42), 0.34), ((-0.7, 0.62, 0.4), 0.3), ((0.2, -0.86, 0.5), 0.36), ((-0.5, -0.3, 0.84), 0.28), ((0.72, -0.52, 0.5), 0.24)):
        v = np.array(d) / np.linalg.norm(d)
        c.add(fluff((r, 0.09, r), 10, 0.3, 14, 6), '#7ccf5a', at=tuple(v * 0.985), turn=(math.acos(v[1]) * math.cos(math.atan2(v[0], v[2])), 0, -math.acos(v[1]) * math.sin(math.atan2(v[0], v[2]))), angle=80)
    for side in (-1, 1):
        ball(c, (side * 0.3, 0.2, -0.92), 0.21, '#ffffff', 14, scale=(1, 1.1, 0.62))
        ball(c, (side * 0.24, 0.15, -1.04), 0.1, INK, 10, scale=(1, 1.1, 0.5))
        c.add(rbox((0.52, 0.17, 0.22), 0.06, 2), '#6d5bb4', at=(side * 0.3, 0.44, -0.96), turn=(0, 0, side * 0.42), angle=60)
    mouth = curve([(-0.38, -0.36, -0.93), (-0.16, -0.24, -1.0), (0.16, -0.24, -1.0), (0.38, -0.36, -0.93)], 9)
    c.add(tube(mouth, 0.075, 7), '#5a4796', angle=80)
    for x in (-0.13, 0.13):
        c.add(rbox((0.15, 0.17, 0.12), 0.04, 1), '#ffffff', at=(x, -0.33, -0.99), angle=50)
    return c


def snowball():
    c = Clay('snowball')
    c.add(lump((1, 1, 1), 0.7, 0.05, 30, 18), SNOW, angle=80)
    for d, r in (((0.6, 0.6, 0.5), 0.36), ((-0.7, 0.1, 0.6), 0.4), ((0.1, -0.8, -0.5), 0.36), ((-0.4, 0.7, -0.5), 0.34), ((0.8, -0.4, -0.3), 0.32)):
        v = np.array(d) / np.linalg.norm(d)
        ball(c, tuple(v * 0.74), r, '#e6f2ff', 14)

    def stuck(d):
        v = np.array(d, float) / np.linalg.norm(d)
        a = math.acos(v[1])
        t = math.atan2(v[0], v[2])
        return tuple(v * 0.94), (a * math.cos(t), 0, -a * math.sin(t))

    at, turn = stuck((0.1, 0.5, 1))
    from happenings_clay import place
    seat = place(at, turn)
    for y, r in ((0.12, 0.3), (0.34, 0.24), (0.54, 0.17)):
        c.add(lathe([(0, y - 0.02), (r, y), (r * 0.9, y + 0.05), (0, y + 0.32)], 10), '#2fae66', matrix=seat, angle=50)
    at, turn = stuck((-0.2, 0.35, -1))
    seat = place(at, turn)
    c.add(lathe([(0, 0.62), (0.05, 0.56), (0.13, 0), (0, -0.05)], 9), '#ff8a2b', matrix=seat, angle=60)
    at, turn = stuck((1, 0.2, 0.1))
    seat = place(at, turn)
    c.add(lathe([(0, 0.4), (0.21, 0.4), (0.22, 0.08), (0.36, 0.06), (0.36, 0), (0, 0)], 14, paint=lambda j, i: 1 if j == 2 else 0), ['#4a3b7c', RED], matrix=seat, angle=40)
    for d in ((-1, 0.1, 0.0), (-0.3, -0.9, 0.3)):
        at, turn = stuck(d)
        seat = place(at, turn)
        c.add(tube(curve([(0, -0.05, 0), (0.03, 0.3, 0), (-0.05, 0.62, 0.04)], 6), 0.05, 6), '#a4593a', matrix=seat, angle=80)
        c.add(tube(curve([(0.02, 0.32, 0), (0.18, 0.5, 0), (0.24, 0.62, 0)], 5), 0.036, 6), '#a4593a', matrix=seat, angle=80)
    at, turn = stuck((0.3, -0.5, -0.9))
    seat = place(at, turn)
    c.add(rbox((0.2, 0.44, 0.24), 0.08, 2), RED, matrix=seat @ place((0, 0.18, 0)), angle=60)
    c.add(rbox((0.22, 0.2, 0.44), 0.08, 2), RED, matrix=seat @ place((0, 0.42, -0.1)), angle=60)
    c.add(tube(ring(0.13, 10), 0.05, 6, closed=True), '#ffffff', matrix=seat, angle=80)
    return c


def finish():
    c = Clay('finish')
    for side in (-1, 1):
        rows = [(0.19 - 0.05 * k, y) for k, y in zip(np.linspace(0, 1, 13), np.linspace(-0.6, 5.6, 13))]
        c.add(lathe([(0, -0.6)] + rows + [(0, 5.6)], 10, paint=lambda j, i: (j // 2) % 2), ['#ffffff', RED], at=(side * 5.2, 0, 0), angle=50)
        ball(c, (side * 5.2, 5.78, 0), 0.26, GOLD, 12)
        c.add(lump((0.6, 0.3, 0.6), 6, 0.08, 12, 6), '#a797ea', at=(side * 5.2, 0.06, 0), angle=70)
    columns, tall = 18, 3
    rows = []
    for j in range(tall + 1):
        rows.append([(-5.1 + 10.2 * i / columns, 5.3 - j * 0.46 - 0.34 * math.sin(math.pi * i / columns), 0.14 * math.sin(i * 0.9 + j * 0.3)) for i in range(columns + 1)])
    back = [[(x, y, z - 0.07) for x, y, z in row] for row in rows]
    sheet = rows + back[::-1] + [rows[0]]
    check = lambda j, i: ((j if j <= tall - 1 else (2 * tall - j if j > tall else 0)) + i) % 2
    c.add(grid(sheet, paint=check, loop=False), ['#ffffff', INK], angle=40)
    return c


def disco():
    c = Clay('disco')
    tones = ['#ff6fae', '#ffd95a', '#6fe6ff', '#b18cff', '#ffffff', '#7df0b0']
    lats = np.linspace(-90, 90, 13)
    c.add(globe(1.0, lats, 20, paint=lambda j, i: (i * 7 + j * 11 + (i * j) % 5) % 6), tones, angle=4)
    c.add(lathe([(0, 1.24), (0.16, 1.22), (0.2, 1.0), (0.3, 0.92), (0, 0.9)], 12), GOLD, angle=50)
    c.add(tube(ring(0.13, 12), 0.05, 6, closed=True), GOLD, at=(0, 1.34, 0), turn=(math.pi / 2, 0, 0), angle=80)
    return c


def speaker():
    c = Clay('speaker')
    c.add(rbox((1.7, 2.5, 1.3), 0.16, 3, taper=1.05), '#5b47a8', at=(0, 1.25, 0), angle=50)
    for y, r, color in ((0.8, 0.62, '#ff5f9e'), (1.84, 0.4, '#ffd24a')):
        c.add(lathe([(0, -0.05), (r * 0.3, 0.06), (r * 0.4, 0), (r * 0.86, 0.13), (r, 0.16), (r * 1.12, 0.12), (r * 1.14, 0)], 20, paint=lambda j, i: 1 if j in (0, 1) else 2 if j >= 4 else 0), [color, '#ffffff', '#3a2f78'], at=(0, y, -0.68), turn=(-math.pi / 2, 0, 0), angle=50)
    for x in (-0.62, 0.62):
        ball(c, (x, 2.26, -0.67), 0.08, '#6fe6ff', 8)
    return c


def buoy():
    c = Clay('buoy')
    c.add(tube(ring(0.62, 24), 0.23, 10, closed=True, paint=lambda j, i: (j // 3) % 2), ['#ff4f5e', '#ffffff'], angle=80)
    return c


def crate():
    c = Clay('crate')
    c.add(rbox((1.0, 1.0, 1.0), 0.05, 1), '#ffb866', angle=50)
    for x in (-0.46, 0.46):
        for y in (-0.46, 0.46):
            c.add(rbox((0.2, 0.2, 1.12), 0.05, 1), '#d97b3c', at=(x, y, 0), angle=50)
            c.add(rbox((1.12, 0.2, 0.2), 0.05, 1), '#d97b3c', at=(0, x, y), angle=50)
            c.add(rbox((0.2, 1.12, 0.2), 0.05, 1), '#d97b3c', at=(x, 0, y), angle=50)
    for z in (-0.5, 0.5):
        c.add(rbox((1.2, 0.17, 0.07), 0.02, 1), '#d97b3c', at=(0, 0, z), turn=(0, 0, 0.78), angle=50)
    return c


def cloud():
    c = Clay('cloud')
    for x, y, z, r in ((0, 0.4, 0, 1.5), (-1.7, 0, 0.2, 1.1), (1.75, -0.05, -0.1, 1.15), (-0.8, 0.1, -0.9, 1.05), (0.9, 0.15, 0.95, 1.1), (3.0, -0.3, 0.1, 0.72), (-2.9, -0.3, 0.1, 0.7)):
        c.add(globe((r, r * 0.86), LATS, 14), '#ffffff', at=(x, y, z), angle=80)
    return c


MAKERS = [
    (bell, {}), (clapper, {}), (frame_lucas, {}), (frame_natal, {}), (frame_praia, {}), (frame_serra, {}), (frame_mistico, {}),
    (lambda: gift('gift_a', '#ff4f6d', '#ffe28a'), {}), (lambda: gift('gift_b', '#37c8b4', '#ff6fa8'), {}), (lambda: gift('gift_bomb', '#5a3fa8', '#ff5a3c', True), {}),
    (parachute, {'power': 0.5}), (sleigh, {}), (deer, {}), (launcher, {}), (rocket, {}), (lantern, {}), (lamp, {'power': 0}),
    (chest, {}), (lid, {}), (cross, {'power': 0.4}), (sheep, {}), (fence, {}), (boulder, {'floor': None}), (snowball, {'floor': None}),
    (finish, {}), (disco, {'power': 0}), (speaker, {}), (buoy, {'floor': None}), (crate, {'floor': None}), (cloud, {'floor': None, 'reach': 2.2}),
]


def build(only=None):
    made = []
    for make, options in MAKERS:
        c = make()
        if only and c.name not in only:
            continue
        settings = {'reach': 0.9, 'rays': 30, 'power': 0.8, 'floor': None if c.name in ('bell', 'clapper', 'parachute', 'rocket', 'lid', 'deer', 'sleigh', 'disco', 'lamp') else 0.0, **options}
        made.append(c.bake(**settings))
    return made


if __name__ == '__main__':
    words = kit.args()
    only = [w for w in words if w != 'shot']
    made = build(only)
    if not only:
        write(os.path.join(OUT, 'kit.glb'), made)
    print('TRIS', sum(c.triangles for c in made), ' '.join(f'{c.name}:{c.triangles}' for c in made))
    if 'shot' in words:
        bells = [c for c in made if c.name.startswith('frame') or c.name == 'bell']
        rest = [c for c in made if c not in bells and c.name not in ('clapper', 'lamp')]
        if bells:
            spots = []
            alone = len(bells) < 3
            for c in bells:
                spots.append(((0, 4.12, 0) if alone else (0, 4.2, 9)) if c.name == 'bell' else (0 if alone else {'frame_lucas': -18, 'frame_natal': -9, 'frame_praia': 0, 'frame_serra': 9, 'frame_mistico': 18}[c.name], 0, 0))
            show(bells, 'notes/eventos/k_bells.jpg', spots, (2, 4.6, -15) if alone else (0, 5, -44), (0.4, 3.4, 0) if alone else (0, 2.7, 0), lens=40, size=(1100, 900) if alone else (1800, 480), floor='#c9b4ff', turns=[0.0 if alone else 0.25] * len(bells))
        if rest:
            wide = {'sleigh': 5.4, 'finish': 11.5, 'deer': 3.4, 'cloud': 8.0, 'parachute': 4.0, 'cross': 4.4, 'fence': 3.2, 'launcher': 3.2, 'sheep': 2.4, 'speaker': 2.6, 'chest': 2.6, 'lid': 2.6, 'lantern': 2.8, 'boulder': 2.8, 'snowball': 3.2}
            lift = {'boulder': 1.05, 'snowball': 1.05, 'disco': 1.1, 'buoy': 0.3, 'crate': 0.55, 'cloud': 2, 'rocket': 1.4, 'lid': 0.3}
            rows, x, row = [], 0, 0
            line = 27.0
            for c in rest:
                w = wide.get(c.name, 2.1)
                if x + w > line:
                    x, row = 0, row + 1
                rows.append((x + w / 2 - line / 2, lift.get(c.name, 0.0), -row * 6.5))
                x += w
            show(rest, 'notes/eventos/k_rest.jpg', rows, (0, 13, 26), (0, 1.0, -8.5), lens=36, size=(1800, 1050), floor='#c9b4ff', turns=[math.pi - 0.5 if c.name in ('sheep', 'deer', 'sleigh', 'boulder', 'speaker', 'lid') else -0.45 for c in rest])
