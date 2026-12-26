from lucas_skin import *

CREAM, MILK, PEACH, BRICK = 'plaster_warm', 'plaster_white', 'terracotta', 'brick_red'
HONEY, PLUM, ROSE, OAK = 'planks_deck', 'planks_dark', 'planks_brown', 'planks_weathered'
LILAC, PALE, SAND = 'stone_blocks', 'plaster_white', 'plaster_warm'
TILE, INDIGO, GRAPE, STRAW = 'roof_clay', 'roof_shingles', 'roof_planks', 'thatch'
BARN, SKY, MINT, CORN, CHALK = 'planks_red', 'planks_blue', 'paint_green', 'paint_yellow', 'paint_white'
RED, GREEN, BLUE, YELLOW, IVORY = 'paint_red', 'paint_green', 'paint_blue', 'paint_yellow', 'paint_white'
INK, SNOW, IRON, GOLD, STEEL = 'metal_black', 'paint_white', 'metal_black', 'metal_gold', 'plaster_white'
GLOW, LINE, SPARK, VIOLET = 'bulb_warm', 'screen', 'led_white', 'led_purple'
LEAF, ROPE, POOL = 'hedge', 'planks_deck', 'planks_blue'
WARM, COOL, PURPLE = '#ffb056', '#f2f4ff', '#9333ea'


def loop(w, d, r, n=2, gap=9.0):
    r = min(r, w * 0.499, d * 0.499)
    arcs = []
    for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        a = np.radians(a0 + np.linspace(0, 90, n + 1))
        arcs.append(np.stack([sx * (w / 2 - r) + np.cos(a) * r, sz * (d / 2 - r) + np.sin(a) * r], 1))
    out = []
    for q in range(4):
        a, b = arcs[q][-1], arcs[(q + 1) % 4][0]
        k = max(1, int(round(np.linalg.norm(b - a) / gap)))
        out.append(arcs[q])
        if k > 1:
            out.append(a + (b - a) * np.linspace(0, 1, k + 1)[1:-1, None])
    return np.vstack(out)


def ring3(shape, y, at=(0, 0, 0)):
    return np.stack([at[0] + shape[:, 0], np.full(len(shape), at[1] + y), at[2] + shape[:, 1]], 1)


def puff(c, size, at=(0, 0, 0), m=MILK, r=0.2, grow=1.0, n=2, seg=2, foot=False, belly=0.0, yaw=0.0, pitch=0.0, roll=0.0, gap=9.0, rows=1, edge=None, top=True):
    w, h, d = size
    r = min(r, h * 0.48, w * 0.48, d * 0.48)
    e = min(edge if edge is not None else r, r)
    a = np.linspace(0, math.pi / 2, seg + 1)
    steps = [(e * (1 - math.cos(t)), e * (1 - math.sin(t))) for t in a] if foot else [(0.0, 0.0)]
    steps += [(y, 0.0) for y in np.linspace(steps[-1][0], h - e, rows + 1)[1:]]
    steps += [(h - e + e * math.sin(t), e * (1 - math.cos(t))) for t in a[1:]]
    base = loop(w, d, r, n, gap)
    rings = []
    for y, cut in steps:
        k = lerp(1.0, grow, y / h) + belly * math.sin(math.pi * y / h)
        shape = base * ((w - 2 * cut) / w, (d - 2 * cut) / d) * k
        rings.append(ring3(shape, y))
    with c.at(*at, yaw, pitch, roll):
        c.loft(rings, m, caps=(foot, top))


def bead(c, at, r, m, n=10, rows=6, k=(1, 1, 1)):
    t = np.linspace(0, math.pi, rows + 1)
    with c.at(*at, scale=tuple(k)):
        c.lathe(np.stack([np.sin(t) * r + 1e-4, -np.cos(t) * r], 1), m, n)


def dome(c, at, r, m, n=10, rows=4, k=(1, 1, 1), low=0.0):
    t = np.linspace(low, math.pi / 2, rows + 1)
    with c.at(*at, scale=tuple(k)):
        c.lathe(np.stack([np.cos(t) * r + 1e-4, np.sin(t) * r], 1), m, n)


def sausage(c, path, r, m, n=8, ends=(True, True), out=None, flat=1.0):
    p = np.asarray(path, float)
    r = np.broadcast_to(np.asarray(r, float), len(p)).copy()
    a, b = unit(p[0] - p[1]), unit(p[-1] - p[-2])
    head = [(p[0] + a * r[0] * s, r[0] * k) for s, k in ((0.98, 0.12), (0.72, 0.68))] if ends[0] else []
    tail = [(p[-1] + b * r[-1] * s, r[-1] * k) for s, k in ((0.72, 0.68), (0.98, 0.12))] if ends[1] else []
    q = np.array([v[0] for v in head] + list(p) + [v[0] for v in tail])
    k = np.array([v[1] for v in head] + list(r) + [v[1] for v in tail])
    way = p[-1] - p[0]
    ref = out if out is not None else ((0, 1, 0) if abs(unit(way)[1]) < 0.8 else (0, 0, 1))
    c.rail(q, k, k * flat, m, ref, profile=circle(1.0, n, math.pi / n), caps=(True, True))


def torus(c, at, r, thick, m, n=20, k=7, out=(0, 0, 1), sweep=(0.0, 1.0), flat=1.0):
    o = unit(np.asarray(out, float))
    side = unit(np.cross((0, 1, 0) if abs(o[1]) < 0.9 else (0, 0, 1), o))
    up = np.cross(o, side)
    whole = sweep[1] - sweep[0] >= 0.999
    a = np.linspace(sweep[0], sweep[1], n + 1) * TAU
    path = np.asarray(at, float) + r * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up)
    rings = []
    shape = circle(1.0, k, math.pi / k)
    for q in range(n + 1):
        ray = np.cos(a[q]) * side + np.sin(a[q]) * up
        rings.append(path[q] + shape[:, :1] * ray * thick + shape[:, 1:] * o * thick * flat)
    if whole:
        rings[-1] = rings[0]
    c.loft(rings, m, caps=(not whole, not whole), facing=None)


def plank(c, a, b, w, h, m, out=(0, 0, 1), r=None, step=2.4, bow=(0, 0, 0), grow=1.0):
    a, b = np.asarray(a, float), np.asarray(b, float)
    n = max(3 if any(bow) else 2, int(math.ceil(np.linalg.norm(b - a) / step)) + 1)
    t = np.linspace(0, 1, n)
    p = a + (b - a) * t[:, None] + np.asarray(bow, float) * (4 * t * (1 - t))[:, None]
    c.rail(p, w * lerp(1, grow, t), h * lerp(1, grow, t), m, out, r if r is not None else min(w, h) * 0.3, bevel=True)


def arch(w, h, n=5, style='arch'):
    a = w / 2
    if style == 'round':
        t = np.linspace(-math.pi / 2, 1.5 * math.pi, 2 * n + 7)
        return np.stack([np.cos(t) * a, a + np.sin(t) * a], 1)
    if style == 'arch':
        return np.vstack([[(-a, 0)], arc2(0, h - a, a, 180, 0, 2 * n + 1), [(a, 0)]])
    r = min(w, h) * 0.24
    return np.vstack([[(-a, 0)], arc2(-a + r, h - r, r, 180, 90, 4), arc2(a - r, h - r, r, 90, 0, 4), [(a, 0)]])


def frame_of(c, shape, m, thick, deep, z=0.0, closed=False):
    path = np.c_[shape, np.full(len(shape), z + deep * 0.35)]
    c.rail(path, thick, deep, m, (0, 0, 1), min(thick, deep) * 0.32, caps=(not closed, not closed))


def window(c, x, y, w, h, m=IVORY, style='arch', z=0.0, thick=0.34, deep=0.42, bars=(1, 1), sill=None, box_=None, glass=GLOW):
    shape = arch(w, h, 4, style)
    with c.at(x, y, z):
        c.face(np.c_[shape, np.full(len(shape), 0.07)], glass, (0, 0, 1))
        frame_of(c, shape if style == 'round' else np.vstack([shape, shape[:1]]), m, thick, deep, closed=True)
        top = lambda px: h - w / 2 + math.sqrt(max(0, (w / 2) ** 2 - px * px)) if style != 'flat' else h
        low = lambda px: w / 2 - math.sqrt(max(0, (w / 2) ** 2 - px * px)) if style == 'round' else 0
        if style == 'round':
            top = lambda px: w - low(px)
        for q in range(bars[0]):
            px = lerp(-w / 2, w / 2, (q + 1) / (bars[0] + 1))
            c.beam((px, low(px), 0.14), (px, top(px), 0.14), thick * 0.42, 0.14, m, c=0.04, step=9, caps=(False, False))
        for q in range(bars[1]):
            py = (h if style != 'round' else w) * (q + 1) / (bars[1] + 1) * (0.92 if style == 'arch' else 1)
            c.beam((-w / 2, py, 0.14), (w / 2, py, 0.14), thick * 0.42, 0.14, m, c=0.04, step=9, caps=(False, False))
        if sill:
            puff(c, (w + thick * 2.6, 0.32, 0.8), (0, -0.36, 0.28), sill, 0.13, seg=1)
        if box_:
            trough(c, (0, -0.82, 0.62), w + 0.5, box_)


def trough(c, at, w, m, tall=0.62, deep=0.72):
    puff(c, (w, tall, deep), at, m, 0.14, 1.06, seg=1, foot=True, n=1)
    n = max(3, int(round(w / 0.55)))
    for q in range(n):
        x = lerp(-w / 2 + 0.3, w / 2 - 0.3, q / (n - 1))
        r = c.rng.uniform(0.27, 0.38)
        bead(c, (at[0] + x, at[1] + tall + r * 0.35, at[2] + c.rng.uniform(-0.08, 0.12)), r, LEAF, 7, 4)
        bead(c, (at[0] + x + c.rng.uniform(-0.12, 0.12), at[1] + tall + r * 1.15, at[2] + 0.16), 0.17, c.rng.choice((RED, YELLOW, SNOW)), 6, 4)


def door(c, x, w, h, m=BARN, trim=IVORY, z=0.0, y=0.0, glass=True, step=LILAC, thick=0.5, style='arch'):
    shape = arch(w, h, 5, style)
    with c.at(x, y, z):
        c.face(np.c_[shape, np.full(len(shape), 0.1)], m, (0, 0, 1), (0, 1, 0))
        frame_of(c, shape, trim, thick, thick * 1.05)
        for sx in (-1, 1):
            c.beam((sx * w * 0.17, 0.05, 0.12), (sx * w * 0.17, h * 0.94, 0.12), 0.09, 0.08, INK, c=0.02, step=9, caps=(False, False))
        for py in (0.22, 0.52):
            plank(c, (-w * 0.44, h * py, 0.16), (w * 0.44, h * py, 0.16), 0.3, 0.14, IRON, step=9)
        if glass:
            c.disc(w * 0.17, (0, h * 0.74, 0.2), GLOW, 14)
            torus(c, (0, h * 0.74, 0.2), w * 0.19, 0.1, trim, 14, 6)
        bead(c, (w * 0.32, h * 0.38, 0.28), 0.17, GOLD, 8, 5)
        if step:
            puff(c, (w + 1.9, 0.26, 1.7), (0, -0.02 - y, 0.75), step, 0.16, seg=1)
            if y > 0.3:
                puff(c, (w + 1.1, y, 1.0), (0, -y, 0.45), step, 0.16, seg=1)


def lamp_head(c, y=0.0, size=1.0, m=IRON, glass=GLOW, hat=None, n=8):
    k = size
    c.lathe(np.array([(0.001, 0.0), (0.3, 0.0), (0.36, 0.08), (0.28, 0.18)]) * k + (0, y), m, n)
    c.lathe(np.array([(0.26, 0.15), (0.42, 0.42), (0.44, 0.72), (0.34, 1.0)]) * k + (0, y), glass, n)
    for q in range(4):
        with c.at(yaw=q * math.pi / 2 + math.pi / 4):
            c.tube(np.array([(0, 0.12, 0.29), (0, 0.42, 0.46), (0, 1.02, 0.38)]) * k + (0, y, 0), 0.05 * k, m, 4, caps=(False, False))
    c.lathe(np.array([(0.001, 0.94), (0.56, 0.95), (0.6, 1.04), (0.34, 1.28), (0.12, 1.42), (0.17, 1.6), (0.001, 1.73)]) * k + (0, y), hat or m, n)


def finial(c, at, size, m=GOLD):
    with c.at(*at, scale=size):
        c.lathe([(0.34, 0.0), (0.4, 0.1), (0.2, 0.24), (0.13, 0.5), (0.2, 0.62), (0.32, 0.86), (0.28, 1.1), (0.12, 1.28), (0.04, 1.8), (0.001, 2.0)], m, 9)


def body(c, w, d, y0, y1, m, r=0.9, gap=1.7, step=1.7, z=None, grow=0.0):
    rows = max(1, int(round((y1 - y0) / step)))
    shape = loop(w, d, r, 2, gap)
    mid = -d / 2 if z is None else z
    c.loft([ring3(shape + shape / np.linalg.norm(shape, axis=1, keepdims=True) * grow, y, (0, 0, mid)) for y in np.linspace(y0, y1, rows + 1)], m, caps=(False, False))


def belt(c, w, d, y, m, thick=0.5, out=0.22, r=1.0, z=None):
    mid = -d / 2 if z is None else z
    k = lambda e: loop(w + e * 2, d + e * 2, r + e, 2, 3.4)
    c.loft([ring3(k(e), y + v * thick, (0, 0, mid)) for e, v in ((-0.1, 0.0), (out * 0.8, 0.04), (out, 0.3), (out, 0.7), (out * 0.8, 0.96), (-0.1, 1.0))], m, caps=(False, False))


def plinth(c, w, d, h, m=LILAC, out=0.4, r=1.1, z=None):
    mid = -d / 2 if z is None else z
    k = lambda e: loop(w + e * 2, d + e * 2, r + e, 2, 1.9)
    wave = lambda n, amount: np.array([c.rng.uniform(-amount, amount) for _ in range(n)])
    count = len(k(0))
    bump = wave(count, 0.09)
    rows = []
    for e, v in ((out, 0.0), (out, 0.62), (out * 0.86, 0.88), (out * 0.4, 1.0), (-0.15, 1.0)):
        shape = k(e)
        shape = shape + unit(shape) * bump[:, None] * (1 if v < 0.95 else 0)
        rows.append(ring3(shape, v * h, (0, 0, mid)))
    c.loft(rows, m, caps=(False, False))


def rubble(c, spots, m=LILAC, r=0.55):
    for x, z in spots:
        k = r * c.rng.uniform(0.75, 1.3)
        dome(c, (x, -0.08, z), k, m, 7, 3, (c.rng.uniform(0.9, 1.25), c.rng.uniform(0.7, 1.05), c.rng.uniform(0.9, 1.2)))


def sagging(z0, z1, dip, tip=0.0):
    mid, half = (z0 + z1) / 2, (z1 - z0) / 2

    def drop(z):
        t = (np.asarray(z, float) - mid) / half
        return -dip * (1 - t * t) + tip * np.clip(np.abs(t) - 0.55, 0, 1) ** 2 * 5
    return drop


def tiles(c, slope, z0, z1, m, rows, drop, thick=0.3, gap=0.85, sides=(-1, 1), flare=0.0):
    n = max(4, int(round((z1 - z0) / gap))) + 1
    zs = np.linspace(z0, z1, n)
    mid, half = (z0 + z1) / 2, (z1 - z0) / 2
    size = slope.length / rows
    for side in sides:
        for q in range(rows):
            v0, v1 = max(0.0, q * size - 0.1), (q + 1) * size
            phase = c.rng.random() * 6
            bite = np.where((np.arange(n) + q) % 2, 0.13, -0.07) + 0.05 * np.sin(np.arange(n) * 1.7 + phase)
            grid = []
            for t, lift in ((0.0, 0.02), (0.5, 0.55), (0.9, 0.95), (1.0, 0.72), (1.0, 0.0)):
                v = lerp(v0, v1, t) + bite * t
                x, y = slope.at(np.minimum(v, slope.length + 0.2))
                nx, ny = slope.normal(v)
                over = np.maximum(0, v - slope.length)
                w = lift * thick
                spread = 1 + flare * (1 - np.clip(v / slope.length, 0, 1)) if flare else 1.0
                grid.append(np.stack([side * (x + nx * w + over * 0.7), y + ny * w - over * 0.4 + drop(zs), mid + (zs - mid) * spread], 1))
            c.sheet(np.stack(grid), m, (side * 0.6, 1, 0))


def soffit(c, slope, z0, z1, drop, m=PLUM, inset=1.9, sides=(-1, 1)):
    n = max(3, int((z1 - z0) / 2.4)) + 1
    zs = np.linspace(z0, z1, n)
    for side in sides:
        grid = []
        for v in (slope.length - inset, slope.length):
            x, y = slope.at(v)
            grid.append(np.stack([np.full(n, side * x), y + drop(zs) - 0.03, zs], 1))
        c.sheet(np.stack(grid), m, (0, -1, 0))


def rake(c, slope, z, drop, m, thick=0.5, deep=0.5, lift=0.12, over=0.35, ball=None):
    for side in (-1, 1):
        v = np.linspace(0.0, slope.length + over, 8)
        x, y = slope.at(np.minimum(v, slope.length))
        nx, ny = slope.normal(np.minimum(v, slope.length))
        extra = np.maximum(0, v - slope.length)
        path = np.stack([side * (x + nx * lift + extra), y + ny * lift + extra * 0.25 + drop(z), np.full(8, z)], 1)
        c.rail(path, thick, deep, m, (0, 0, 1), min(thick, deep) * 0.32, caps=(True, True))
        if ball:
            bead(c, path[-1], thick * 0.62, ball, 8, 5)


def ridge(c, slope, z0, z1, drop, m, r=0.34, rise=0.7, ball=GOLD):
    zs = np.linspace(z0 - 0.5, z1 + 0.5, 9)
    y = slope.p[0][1] + 0.16 + drop(np.clip(zs, z0, z1)) + rise * np.clip(np.abs((zs - (z0 + z1) / 2) / (z1 - z0) * 2) - 0.72, 0, 1) ** 2 * 6
    path = np.stack([np.zeros(9), y, zs], 1)
    sausage(c, path, np.interp(np.arange(9), [0, 2, 6, 8], [0.75, 1, 1, 0.75]) * r, m, 8)
    if ball:
        bead(c, path[-1] + (0, 0.12, 0.16), r * 1.15, ball, 9, 6)


def gable(c, slope, y0, z, m, drop, half, out=1, y=0.0):
    n = max(5, int(half * 2 / 1.5) | 1)
    xs = np.linspace(-half, half, n)
    rows = 5
    top = np.interp(np.abs(xs), slope.p[:, 0], slope.p[:, 1]) + drop(z) - 0.05
    grid = np.stack([np.stack([xs, y0 + (np.maximum(top, y0) - y0) * t, np.full(n, z)], 1) for t in np.linspace(0, 1, rows)])
    c.sheet(grid, m, (0, 0, out))


def pitched(c, w, z0, z1, y, rise, m, trim=IVORY, over=1.3, front=1.2, back=0.8, curve=1.35, flare=0.55, dip=0.7, rows=5, wall=None, under=PLUM, thick=0.32, cap=None, ball=GOLD, tip=0.4):
    slope = swoop(w / 2 + over, rise, curve, flare, 8, 0.05)
    slope = Slope(slope.p + (0, y - float(np.interp(w / 2, slope.p[:, 0], slope.p[:, 1])) + 0.1))
    a, b = z0 - back, z1 + front
    drop = sagging(a, b, dip, tip)
    tiles(c, slope, a, b, m, rows, drop, thick)
    soffit(c, slope, a, b, drop, under, over + 0.6)
    for z in (a, b):
        rake(c, slope, z, drop, trim, ball=None)
    ridge(c, slope, a, b, drop, cap or trim, ball=ball)
    if wall:
        gable(c, slope, y - 0.2, z1, wall, drop, w / 2 - 0.02, 1)
        gable(c, slope, y - 0.2, z0, wall, drop, w / 2 - 0.02, -1)
        n = 3
        grid = np.stack([np.stack([np.linspace(-w / 2 - over * 0.6, w / 2 + over * 0.6, n * 2), np.interp(np.abs(np.linspace(-w / 2 - over * 0.6, w / 2 + over * 0.6, n * 2)), slope.p[:, 0], slope.p[:, 1]) + drop(z1) - 0.04, np.full(n * 2, z)], 1) for z in (z1, b)])
        c.sheet(grid, under, (0, -1, 0))
    return slope, drop


def hat(c, r, y, rise, m, trim=IVORY, over=1.2, n=16, rows=4, curve=1.5, flare=0.5, bend=(0.0, 0.0), thick=0.28, under=PLUM, ball=GOLD, at=(0, 0)):
    slope = swoop(r + over, rise, curve, flare, 9, 0.12)
    slope = Slope(slope.p + (0, y))
    size = slope.length / rows
    a = np.linspace(0, TAU, n, endpoint=False)
    top = y + rise
    lean = lambda h: np.clip((h - y) / rise, 0, 1.2) ** 2.2

    def ring(x, h, bite=0.0):
        k = lean(np.asarray(h, float))
        rr = x + bite
        return np.stack([at[0] + np.sin(a) * rr + bend[0] * k, np.broadcast_to(np.asarray(h, float), (n,)), at[1] + np.cos(a) * rr + bend[1] * k], 1)

    for q in range(rows):
        v0, v1 = max(0.0, q * size - 0.08), (q + 1) * size
        rings = []
        bite = np.where((np.arange(n) + q) % 2, 0.1, -0.05)
        for t, lift in ((0.0, 0.02), (0.5, 0.55), (0.9, 0.95), (1.0, 0.7), (1.0, 0.0)):
            x, h = slope.at(lerp(v0, v1, t))
            nx, ny = slope.normal(lerp(v0, v1, t))
            rings.append(ring(float(x + nx * lift * thick), float(h + ny * lift * thick), bite * t))
        c.loft(rings, m, caps=(False, False), facing=None)
    x, h = slope.at(slope.length)
    c.loft([ring(float(x) - 0.02, float(h) - 0.02), ring(r * 0.86, y - 0.04 + flare * 0.2)], under, caps=(False, False), facing=(0, -1, 0))
    if trim:
        edge = ring(float(x) + 0.08, float(h) + 0.02)
        c.rail(np.vstack([edge, edge[:2]]), 0.34, 0.34, trim, (0, 1, 0), 0.1, caps=(False, False))
    if ball:
        finial(c, (at[0] + bend[0] * lean(top), top - 0.25, at[1] + bend[1] * lean(top)), 0.85, ball)
    return slope


def chimney(c, x, z, y0, y1, w=1.1, m=BRICK, cap=IVORY, lean=0.12):
    puff(c, (w, y1 - y0, w), (x, y0, z), m, 0.18, 1.16, roll=-lean, seg=1, rows=2)
    top = (x + math.sin(lean) * (y1 - y0), y0 + math.cos(lean) * (y1 - y0), z)
    puff(c, (w * 1.55, 0.36, w * 1.55), (top[0], top[1] - 0.05, top[2]), cap, 0.15, roll=-lean, seg=1, foot=True)
    c.tube([(top[0], top[1] + 0.2, z), (top[0] + 0.05, top[1] + 0.85, z)], w * 0.28, IRON, 8)
    return top[0], top[1] + 0.9, z


def awning(c, w, y, z, reach=1.9, drop=0.9, a=BARN, b=CHALK, count=7, flap=0.42):
    xs = np.linspace(-w / 2, w / 2, count + 1)
    t = np.linspace(0, 1, 4)
    for q in range(count):
        m = (a, b)[q % 2]
        side = [np.stack([np.full(4, x), y - drop * t + 0.16 * np.sin(t * math.pi), z + reach * t], 1) for x in xs[q:q + 2]]
        mid = (side[0] + side[1]) / 2 + (0, 0.07, 0)
        c.sheet(np.stack([side[0], mid, side[1]]), m, (0, 1, 0.3))
        c.sheet(np.stack([side[0], side[1]]) - (0, 0.08, 0), m, (0, -1, 0))
        k = np.linspace(math.pi, TAU, 5)
        lip = np.stack([(xs[q] + xs[q + 1]) / 2 + np.cos(k) * w / count / 2, y - drop + np.sin(k) * flap, np.full(5, z + reach + 0.02)], 1)
        c.face(lip, m, (0, 0, 1))
        c.face(lip - (0, 0, 0.06), m, (0, 0, -1))
    sausage(c, [(-w / 2 - 0.1, y - drop, z + reach), (w / 2 + 0.1, y - drop, z + reach)], 0.09, b, 6)


def bush(c, at, r, m=LEAF, count=4, dots=None):
    x, y, z = at
    dome(c, (x, y - r * 0.15, z), r, m, 9, 4)
    for q in range(count - 1):
        a = q * TAU / (count - 1) + c.rng.random()
        k = r * c.rng.uniform(0.5, 0.72)
        dome(c, (x + math.cos(a) * r * 0.75, y - k * 0.1, z + math.sin(a) * r * 0.75), k, m, 7, 3)
    for q in range(dots[1] if dots else 0):
        a, h = c.rng.random() * TAU, c.rng.uniform(0.25, 0.95)
        k = math.sqrt(max(0, 1 - h * h))
        bead(c, (x + math.cos(a) * r * k, y + r * h * 0.9, z + math.sin(a) * r * k), 0.13 + r * 0.05, dots[0], 6, 4)


def pot(c, at, r, h, m=PEACH, band=IVORY, n=14, soil=True):
    with c.at(*at):
        c.lathe([(r * 0.7, 0.0), (r * 0.78, 0.05), (r * 0.98, h * 0.5), (r * 1.0, h * 0.78)], m, n)
        c.lathe([(r * 0.98, h * 0.74), (r * 1.18, h * 0.78), (r * 1.2, h * 0.96), (r * 1.08, h * 1.02), (r * 0.9, h * 1.0), (r * 0.88, h * 0.84)], band, n)
        if soil:
            c.disc(r * 0.92, (0, h * 0.88, 0), PLUM, n, (0, 1, 0))


def sun_text(s, body, at, size, **kw):
    s.text(body, at, size=size, **kw)
