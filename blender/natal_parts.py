from natal_snow import *

WOOD = 'planks_dark'
PALE = 'planks_weathered'
STONE = 'stone_wall'
IRON = 'metal_black'
GOLD = 'metal_gold'
GLOW = 'window_warm'
BULB = 'bulb_warm'
GREEN = 'hedge'
WARM = '#ffb869'
FLAME = '#ff9a45'

FLAT = np.array([(0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)])
SOFT = np.array([(0.5, -0.5), (0.5, 0.18), (0.24, 0.5), (-0.24, 0.5), (-0.5, 0.18), (-0.5, -0.5)])
HEXA = circle(0.56, 6, math.pi / 6)
TIP = np.array([(-0.74, 0.62), (-0.42, 1.16), (-0.2, 0.84)])


def bar(c, a, b, w, h, m=WOOD, out=(0, 0, 1)):
    c.rail([a, b], w, h, m, out, profile=FLAT, caps=(False, False), skip=(3,))


def trim(c, path, w, d, m=WOOD, out=(0, 0, 1)):
    c.rail(path, w, d, m, out, profile=FLAT, caps=(False, False), skip=(3,))


def carved(c, a, b, w, h, m=WOOD, out=(0, 0, 1), ends=(True, True), step=2.6, wall=False, cc=0.04, size=1.0):
    a, b = np.asarray(a, float), np.asarray(b, float)
    length = np.linalg.norm(b - a)
    t = (b - a) / length
    n = max(2, int(math.ceil(length / step)) + 1)
    s = list(np.linspace(0, length, n))
    k = [1.0] * n
    reach = max(w, h) * size
    if ends[0]:
        s = [x * reach for x, _ in TIP] + s
        k = [y for _, y in TIP] + k
    if ends[1]:
        s += [length - x * reach for x, _ in TIP[::-1]]
        k += [y for _, y in TIP[::-1]]
    s, k = np.array(s), np.array(k)
    if wall:
        c.rail(a + s[:, None] * t, w * k, h * k, m, out, profile=SOFT, skip=(5,))
    else:
        c.rail(a + s[:, None] * t, w * k, h * k, m, out, cc)


def bent(c, a, b, w, h, bow=(0, 0, 0), m=WOOD, out=(0, 0, 1), n=6, cc=0.035, wall=False, taper=1.0, caps=(True, True), plain=False):
    a, b, bow = np.asarray(a, float), np.asarray(b, float), np.asarray(bow, float)
    t = np.linspace(0, 1, n)
    p = a + (b - a) * t[:, None] + bow * (4 * t * (1 - t))[:, None]
    k = lerp(1.0, taper, t)
    if plain:
        c.rail(p, w * k, h * k, m, out, caps=caps, profile=FLAT, skip=(3,) if wall else ())
    else:
        c.rail(p, w * k, h * k, m, out, cc, caps, (0, 6, 7) if wall else ())


def band(c, x, y, z, w, d, h=0.16, m=IRON, studs=True, out=0.03):
    p = [(x, y, z), (x, y + 0.02, z), (x, y + h - 0.02, z), (x, y + h, z)]
    c.rail(p, [w, w + out * 2, w + out * 2, w], [d, d + out * 2, d + out * 2, d], m, (0, 0, 1), 0.03, caps=(False, False))
    if studs:
        for sx in (-0.3, 0.3):
            c.stud((x + sx * w, y + h / 2, z + d / 2 + out), 0.045, m)


def post(c, x, z, y0, y1, w=0.5, d=None, m=WOOD, bands=(), foot=False, wall=False, step=1.6, taper=0.94, lean=(0, 0), cap=False):
    d = d or w
    c.beam((x, y0, z), (x + lean[0], y1, z + lean[1]), w, d, m, c=0.05, step=step, wall=wall, taper=taper, caps=(False, True))
    for y in bands:
        band(c, x, y, z, w, d)
    if foot:
        c.box((w * 1.6, 0.42, d * 1.6), (x, y0, z), STONE, c=0.08)
    if cap:
        dollop(c, (x + lean[0], y1, z + lean[1]), w * 0.66, w * 0.5)


def rope(c, a, b, sag=0.4, r=0.035, n=8, m='rope', sides=5):
    c.tube(catenary(a, b, sag, n), r, m, sides, caps=(False, False))


def wound(c, x, z, y0, y1, r, m='rope', turns=None, thick=0.045):
    turns = turns or max(2, int((y1 - y0) / (thick * 2.1)))
    for q in range(turns):
        y = lerp(y0, y1, (q + 0.5) / turns)
        ring = np.stack([x + np.sin(np.linspace(0, TAU, 9)) * r, np.full(9, y), z + np.cos(np.linspace(0, TAU, 9)) * r], 1)
        c.rail(ring, thick * 2, thick * 1.4, m, unit(ring - np.array([[x, y, z]])), caps=(False, False), profile=FLAT, skip=(3,))


CURL = np.array([(-0.34, -0.52), (0.0, 0.0), (0.2, 0.42), (0.28, 0.86), (0.46, 1.2), (0.78, 1.28), (0.96, 1.06), (0.86, 0.82), (0.68, 0.88)])
WAVE = np.array([(-0.3, -0.46), (0.06, 0.14), (0.3, 0.72), (0.62, 0.94), (0.86, 0.72), (0.7, 0.52)])


def curl(c, at, size, side=1, m=WOOD, thick=0.2, deep=0.2, shape=CURL, tail=0.34, profile=HEXA):
    path = np.stack([at[0] + shape[:, 0] * size * side, at[1] + shape[:, 1] * size, np.full(len(shape), at[2])], 1)
    k = np.linspace(0, 1, len(shape))
    c.rail(path, lerp(1.0, tail, k ** 1.3) * thick, deep * lerp(1.0, 0.7, k), m, (0, 0, 1), profile=profile)


def crest(c, tip, size=1.3, m=WOOD):
    small = size < 1
    for side in (-1, 1):
        curl(c, (tip[0], tip[1], tip[2] - 0.05 * side), size, side, m, size * 0.21, size * 0.18, WAVE if small else CURL, profile=FLAT if small else HEXA)
    if not small:
        c.lathe_at((tip[0], tip[1] - 0.1, tip[2]), [(0.11 * size, 0), (0.05 * size, 0.42 * size), (0.13 * size, 0.7 * size), (0.012, 1.12 * size)], m, 5)


def knot(c, at, size, m=PALE, width=0.13, deep=0.1, n=22, yaw=0.0, lobes=3):
    t = np.linspace(0, TAU, n + 1)
    x = np.sin(t) + 2 * np.sin((lobes - 1) * t)
    y = np.cos(t) - 2 * np.cos((lobes - 1) * t)
    z = -np.sin(lobes * t)
    k = size / 3.0
    with c.at(*at, yaw):
        path = np.stack([x * k / 2, y * k / 2, z * deep * 0.55], 1)
        c.rail(path, width * size, deep, m, (0, 0, 1), profile=FLAT, caps=(False, False), skip=(3,))


def ribbon(c, path, w=0.08, h=0.05, m=PALE, out=(0, 0, 1)):
    c.rail(path, w, h, m, out, profile=FLAT, caps=(False, False), skip=(3,))


def outline(w, h, style, n=6):
    a = w / 2
    if style == 'round':
        t = np.linspace(-math.pi / 2, 1.5 * math.pi, 17)
        return np.stack([np.cos(t) * a, a + np.sin(t) * a], 1)
    if style == 'arch':
        top = arc2(0, h - a, a, 180, 0, n + 2)
        return np.vstack([[(-a, 0)], top, [(a, 0)]])
    if style == 'point':
        rise = min(h * 0.45, w * 0.95)
        q = np.linspace(0, math.pi / 3, n)
        left = np.stack([-a + w * (1 - np.cos(q)), h - rise + rise * np.sin(q) / math.sin(math.pi / 3)], 1)
        return np.vstack([[(-a, 0)], left, left[::-1][1:] * (-1, 1), [(a, 0)]])
    return np.array([(-a, 0), (-a, h), (a, h), (a, 0)], float)


def _upper(shape):
    if len(shape) >= 17:
        up = shape[shape[:, 1] >= shape[:, 1].mean() - 1e-6]
        up = up[np.argsort(up[:, 0])]
        return up[:, 0], up[:, 1]
    top = shape[1:-1]
    k = np.argsort(top[:, 0], kind='stable')
    return top[k, 0], top[k, 1]


def sill_snow(c, half, y, deep, h):
    rng = c.rng
    k = np.array([0.0, 0.86, 1.0, 0.0])
    xs = np.array([-half, -half * 0.8, half * rng.uniform(0.4, 0.8), half])
    shape = [(1.0, 0.0), (0.96, 0.7), (0.5, 1.0), (0.0, 0.86)]
    grid = np.array([[(x, y + h * b * q * rng.uniform(0.85, 1.15), deep * a * (0.8 + 0.2 * q)) for x, q in zip(xs, k)] for a, b in shape])
    c.sheet(grid, SNOW, upward)


def shutter(c, x, y, w, h, m, z=0.05, yaw=0.0, detail=True):
    with c.at(x, y, z, yaw):
        c.slab((w, h, 0.06), (0, 0, 0.03), m, skip=('back', 'bottom'))
        if detail:
            for py in (h * 0.2, h * 0.8):
                bar(c, (-w / 2 + 0.03, py, 0.075), (w / 2 - 0.03, py, 0.075), 0.1, 0.04, WOOD)


def window(c, x, y, w, h, style='flat', glass=GLOW, frame_=0.15, deep=0.18, bars=(1, 2), sill=True, m=WOOD, z=0.0, shut=None, snow=True, box_=None, hood=False):
    shape = outline(w, h, style)
    with c.at(x, y, z):
        c.face(np.c_[shape, np.full(len(shape), 0.035)], glass, (0, 0, 1))
        if style == 'flat':
            for sx in (-1, 1):
                bar(c, (sx * (w / 2 + frame_ * 0.35), -0.02, deep / 2), (sx * (w / 2 + frame_ * 0.35), h + 0.02, deep / 2), frame_, deep, m)
            c.rail([(-w / 2 - frame_ * 1.5, h + frame_ * 0.45, deep / 2), (w / 2 + frame_ * 1.5, h + frame_ * 0.45, deep / 2)], frame_ * 1.25, deep * 1.3, m, (0, 0, 1), profile=SOFT, skip=(5,))
            top = h + frame_ * 1.05
        else:
            k = 1 + frame_ * 0.7 / w
            path = shape.copy()
            path[:, 0] *= k
            path[:, 1] = path[:, 1] * (1 + frame_ * 0.35 / h) if style != 'round' else (path[:, 1] - w / 2) * k + w / 2
            trim(c, np.c_[path, np.full(len(path), deep / 2)], frame_, deep, m)
            top = None
        inside = lambda px: float(np.interp(px, *_upper(shape))) if style != 'flat' else h
        for q in range(bars[0]):
            px = lerp(-w / 2, w / 2, (q + 1) / (bars[0] + 1))
            low = 0.0 if style != 'round' else w - inside(px)
            bar(c, (px, low, 0.06), (px, inside(px), 0.06), 0.05, 0.06, m)
        for q in range(bars[1]):
            py = lerp(0, h if style != 'arch' else h - w / 2, (q + 1) / (bars[1] + 1))
            half = w / 2 if style != 'round' else math.sqrt(max(0, (w / 2) ** 2 - (py - w / 2) ** 2))
            bar(c, (-half, py, 0.055), (half, py, 0.055), 0.045, 0.05, m)
        if sill and style != 'round':
            c.rail([(-w / 2 - frame_ * 1.6, -0.08, deep * 0.75), (w / 2 + frame_ * 1.6, -0.08, deep * 0.75)], 0.15, deep * 1.6, m, (0, 0, 1), profile=FLAT, skip=(3,))
            if snow:
                sill_snow(c, w / 2 + frame_ * 1.2, -0.01, deep * 1.5, 0.13)
        if snow and top:
            sill_snow(c, w / 2 + frame_ * 1.5, top - 0.02, deep * 1.25, 0.16)
        if shut:
            wide = min(0.5, w * 0.46)
            for sx in (-1, 1):
                shutter(c, sx * (w / 2 + frame_ * 0.9 + wide / 2), 0.0, wide, h if style == 'flat' else h * 0.8, shut)
        if box_:
            c.slab((w * 1.1, 0.24, 0.26), (0, -0.4, deep * 0.2 + 0.13), box_, skip=('back',))
            sprig(c, [(-w * 0.5, -0.14, deep * 0.2 + 0.16), (0, -0.1, deep * 0.2 + 0.18), (w * 0.5, -0.14, deep * 0.2 + 0.16)], 0.16)


def sprig(c, path, r=0.12, m=GREEN, sides=5, step=0.34, shag=0.3):
    p = np.asarray(path, float)
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = max(3, int(along[-1] / step) + 1)
    s = np.linspace(0, along[-1], n)
    q = np.stack([np.interp(s, along, p[:, i]) for i in range(3)], 1)
    rng = c.rng
    k = np.array([1 + shag * (1 if i % 2 else -0.6) * rng.uniform(0.6, 1.2) for i in range(n)])
    k[0] = k[-1] = 0.45
    c.tube(q, r * k, m, sides)


def wreath(c, at, r=0.42, yaw=0.0, bow='cloth_red', n=12, dots=True):
    with c.at(*at, yaw):
        a = np.linspace(0, TAU, n + 1)
        rng = c.rng
        fat = np.array([r * 0.3 * (1.12 if i % 2 else 0.86) * rng.uniform(0.95, 1.05) for i in range(n)])
        fat = np.r_[fat, fat[:1]]
        ring = np.stack([np.cos(a) * r, np.sin(a) * r, np.full(n + 1, r * 0.22)], 1)
        c.rail(ring, fat * 2, fat * 2, GREEN, (0, 0, 1), profile=circle(0.5, 5, 0.94), caps=(False, False), skip=(3,))
        if dots:
            for q in range(5):
                b = q * TAU / 5 + 0.9
                gem(c, (math.cos(b) * r, math.sin(b) * r, r * 0.5), r * 0.14, GOLD if q % 2 else 'paint_red', 1.0)
        if bow:
            tie(c, (0, -r * 0.98, r * 0.52), r * 0.72, bow)


def ball_(c, at, r, m, n=7, rows=4):
    if r > 0.055:
        n, rows = max(7, n), max(4, rows)
    a = np.linspace(0.0, math.pi, rows + 1)
    with c.at(*at, yaw=c.rng.random() * TAU):
        c.lathe(np.stack([np.maximum(np.sin(a) * r, 0.002), -np.cos(a) * r], 1), m, n)


def gem(c, at, r, m=BULB, tall=1.15):
    x, y, z = at
    ring = [(x + r, y, z), (x, y, z + r), (x - r, y, z), (x, y, z - r)]
    start = c.put(ring + [(x, y + r * tall, z), (x, y - r * tall, z)])
    for q in range(4):
        i, j = start + q, start + (q + 1) % 4
        c.ngon([j, i, start + 4], [(0, 0), (r, 0), (r / 2, r)], m)
        c.ngon([i, j, start + 5], [(0, 0), (r, 0), (r / 2, r)], m)


def bulb(c, at, r, m=BULB, n=5):
    a = np.linspace(0, TAU, n, endpoint=False) + c.rng.random()
    x, y, z = at
    low = np.stack([x + np.cos(a) * r * 0.86, np.full(n, y - r * 0.5), z + np.sin(a) * r * 0.86], 1)
    high = np.stack([x + np.cos(a) * r * 0.86, np.full(n, y + r * 0.5), z + np.sin(a) * r * 0.86], 1)
    start = c.put(np.vstack([low, high, [(x, y - r, z), (x, y + r, z)]]))
    for q in range(n):
        i = (q + 1) % n
        c.ngon([start + i, start + q, start + n + q, start + n + i], [(0, 0), (r, 0), (r, r), (0, r)], m)
        c.ngon([start + q, start + i, start + 2 * n], [(0, 0), (r, 0), (r / 2, r)], m)
        c.ngon([start + n + i, start + n + q, start + 2 * n + 1], [(0, 0), (r, 0), (r / 2, r)], m)


def tie(c, at, size, m='cloth_red', deep=0.3, knot_=True, tails=True, fine=6):
    with c.at(*at):
        for sx in (-1, 1):
            t = np.linspace(0, 1, fine)
            x = sx * (np.sin(t * math.pi) * 0.62 + 0.03 * (1 - t)) * size
            y = (np.sin(t * math.pi * 2) * 0.24 + 0.06 * np.sin(t * math.pi)) * size
            path = np.stack([x, y, np.full(fine, size * 0.1)], 1)
            c.rail(path, size * 0.045, size * deep, m, (0, 0, 1), profile=FLAT, caps=(False, False))
            if tails:
                k = np.linspace(0, 1, 3)
                p = np.stack([sx * lerp(0.02, 0.4, k) * size, -lerp(0.02, 0.72, k) * size, size * (0.1 + 0.05 * np.sin(k * 6))], 1)
                c.rail(p, np.linspace(0.16, 0.24, 3) * size, size * 0.03, m, (0, 0, 1), profile=FLAT, caps=(False, False), skip=(3,))
        if knot_:
            gem(c, (0, 0, size * 0.14), size * 0.17, m, 0.9)


def string_lights(c, a, b, sag=0.5, step=0.7, r=0.055, tones=(BULB,), wire=IRON, n=None, drop=0.07):
    a, b = np.asarray(a, float), np.asarray(b, float)
    length = float(np.linalg.norm(b - a))
    count = max(2, int(length / step))
    n = n or max(5, min(14, int(length / 1.2)))
    c.tube(catenary(a, b, sag, n), 0.012, wire, 3, caps=(False, False))
    path = catenary(a, b, sag, count + 2)[1:-1]
    for q, p in enumerate(path):
        gem(c, (p[0], p[1] - drop, p[2]), r, tones[q % len(tones)])


def door(c, x, y, w, h, m=PALE, z=0.0, frame_=0.3, leaf=1, arch=True, ring=True, lite=False):
    with c.at(x, y, z):
        top = (lambda px: h - w / 2 + math.sqrt(max(0.0, (w / 2) ** 2 - px * px)) * 0.92) if arch else (lambda px: h)
        planks(c, -w / 2, w / 2, 0.02, top, m, board=(0.24, 0.36), relief=0.03, step=1.4, w=0.05)
        shape = outline(w + frame_ * 0.7, h + frame_ * 0.3, 'arch' if arch else 'flat', 5)
        c.rail(np.c_[shape, np.full(len(shape), 0.17)], frame_, 0.4, WOOD, (0, 0, 1), profile=SOFT, skip=(5,), caps=(False, False))
        if lite:
            window(c, 0, h * 0.52, w * 0.42, h * 0.24, 'flat', bars=(1, 1), frame_=0.06, deep=0.08, sill=False, z=0.06, snow=False)
        for sx in ((-1, 1) if leaf == 2 else (1,)):
            root = sx * (w / 2 - 0.05)
            for py in (h * 0.2, h * 0.7):
                tip = root - sx * w * (0.4 if leaf == 2 else 0.78)
                p = np.array([(root, py, 0.1), (lerp(root, tip, 0.55), py, 0.1), (lerp(root, tip, 0.8), py, 0.1), (tip, py, 0.1)])
                c.rail(p, [0.18, 0.12, 0.18, 0.03], 0.035, IRON, (0, 0, 1), profile=FLAT, skip=(3,), caps=(False, False))
            hx = sx * (0.16 if leaf == 2 else -w * 0.34)
            c.disc(0.07, (hx, h * 0.42, 0.115), GOLD, 6)
        if leaf == 2:
            bar(c, (0, 0.05, 0.1), (0, top(0) - 0.05, 0.1), 0.09, 0.06, WOOD)
        if ring:
            wreath(c, (0, h * 0.62, 0.1 if leaf == 1 else 0.14), min(0.4, w * 0.24) if leaf == 1 else min(0.62, w * 0.28))


def portal(c, w, h, z, m=STONE, thick=0.5, deep=0.5, stones=7):
    cy, r = h - w / 2, w / 2 + thick / 2 + 0.05
    cuts = np.linspace(180, 0, stones + 1)
    for q, (a, b) in enumerate(zip(cuts, cuts[1:])):
        grow = 1.35 if q == stones // 2 else c.rng.uniform(0.94, 1.08)
        path = np.c_[arc2(0, cy, r + (0.1 if grow > 1.2 else 0), a - 0.8, b + 0.8, 3), np.full(3, z)]
        c.rail(path, thick * grow, deep * (1.15 if grow > 1.2 else 1), m, (0, 0, 1), 0.08)
    n = max(2, int(round(cy / 0.7)))
    for sx in (-1, 1):
        for q in range(n):
            wide = thick * (1.3 if q % 2 else 1.0)
            c.beam((sx * (r + (wide - thick) / 2), q * cy / n + 0.01, z), (sx * (r + (wide - thick) / 2), (q + 1) * cy / n - 0.01, z), wide, deep, m, c=0.08)


def slab(c, size, at, m=STONE, yaw=0.0, skip=(5,)):
    with c.at(*at, yaw):
        c.rail([(-size[0] / 2, size[1] / 2, 0), (size[0] / 2, size[1] / 2, 0)], size[2], size[1], m, (0, 1, 0), profile=SOFT, skip=skip)


def steps(c, x, z, w, rise, m=STONE, run=0.36, tread=0.17, flare=0.1, snow=True):
    n = max(1, int(round(rise / tread)))
    for q in range(n):
        y = rise - (q + 1) * rise / n
        wide = w + 2 * flare * q
        slab(c, (wide, rise / n + 0.02, run * 1.35), (x, y - 0.01, z + (q + 1) * run - run * 0.62), m)
        if snow and q % 2 == 0:
            for sx in (-1, 1):
                pad(c, x + sx * (wide / 2 - 0.16), y + rise / n, z + (q + 1) * run - run * 0.62, 0.42, run * 1.1, 0.12)
    return z + n * run


def lantern(c, x, y, z, size=0.5, m=GLOW, chain=0.4, cage=IRON, snow=True):
    r = size / 2
    with c.at(x, y, z):
        c.lathe([(r * 0.62, -r), (r * 0.8, -r * 0.8), (r * 0.8, r * 0.7), (r * 0.62, r * 0.86)], m, 6)
        for q in range(6):
            a = q * TAU / 6
            c.tube([(math.sin(a) * r * 0.82, -r * 0.86, math.cos(a) * r * 0.82), (math.sin(a) * r * 0.82, r * 0.8, math.cos(a) * r * 0.82)], r * 0.09, cage, 3, caps=(False, False))
        c.lathe([(0.004, -r * 1.2), (r * 0.7, -r * 1.06), (r * 0.98, -r * 0.92), (r * 0.8, -r * 0.8)], cage, 6)
        c.lathe([(r * 0.8, r * 0.7), (r * 1.12, r * 0.78), (r * 0.62, r * 1.24), (r * 0.16, r * 1.5), (0.01, r * 1.62)], cage, 6)
        if snow:
            c.lathe([(r * 1.1, r * 0.82), (r * 1.06, r * 1.0), (r * 0.66, r * 1.42), (r * 0.2, r * 1.62)], SNOW, 7)
        if chain:
            c.tube([(0, r * 1.5, 0), (0, r * 1.5 + chain, 0)], 0.018, cage, 4, caps=(False, False))


def chimney(c, x, z, y0, y1, w=1.0, m=STONE, seed=1):
    s = lambda v: np.interp(v, [0, y1 - y0], [w / 2 * 1.14, w / 2])
    with c.at(x, y0, z):
        for q in range(4):
            masonry(c, -w * 0.56, w * 0.56, 0, y1 - y0, m, (1.3, 0.8), 0.1, side_fold(q, s), back=False, gap=0.0)
        slab(c, (w * 1.42, 0.26, w * 1.42), (0, y1 - y0, 0), m, skip=())
        slab(c, (w * 0.62, 0.34, w * 0.62), (0, y1 - y0 + 0.24, 0), 'matte_black')
        pad(c, 0, y1 - y0 + 0.22, 0, w * 1.5, w * 1.5, 0.27)


def bracket(c, x, y, z, reach=1.0, drop=1.2, w=0.26, m=WOOD, plain=True):
    bent(c, (x, y - drop, z), (x, y, z + reach), w, 0.24, (0, -0.1 * reach, 0.18 * reach), m, (1, 0, 0), 4, plain=plain)


def placer(slope, z0, z1, sag=0.5):
    middle, reach = (z0 + z1) / 2, (z1 - z0) / 2
    length = slope.length

    def fold(side):
        def place(u, v, w):
            v = np.asarray(v, float)
            x, y = slope.at(v)
            nx, ny = slope.normal(v)
            up = sag * (np.clip(np.abs((np.asarray(u) - middle) / reach), 0, 1.4) ** 2) * (1 - 0.65 * v / length)
            return np.stack(np.broadcast_arrays(side * (x + nx * w), y + ny * w + up, u), -1).astype(float)
        return place
    return fold


def barge(c, f, end, length, sign, board=0.5, thick=0.14, pitch=0.86, n=14, m=WOOD, inlay=PALE, above=0.09):
    v = np.linspace(0, length, n)
    u = end(v) + sign * 0.02
    dep = board * (0.62 + 0.38 * np.abs(np.cos(math.pi * v / pitch)))
    top, low = f(u, v, np.full(n, above)), f(u, v, -dep)
    topb, lowb = f(u - sign * thick, v, np.full(n, above)), f(u - sign * thick, v, -dep)
    c.sheet(np.stack([top, low]), m, (0, 0, sign), turned=False)
    c.sheet(np.stack([low, lowb]), m, low[0] - top[0])
    c.sheet(np.stack([topb, lowb])[:, ::2] if n % 2 else np.stack([topb, lowb]), m, (0, 0, -sign))
    if inlay:
        k = max(7, int(length / 0.43))
        s = np.linspace(0.15, length - 0.1, k)
        ribbon(c, f(end(s) + sign * 0.045, s, -board * 0.24 + board * 0.12 * np.sin(TAU * s / pitch)), 0.075, 0.05, inlay, (0, 0, sign))


def roof(c, slope, z0, z1, over=(0.55, 0.95), prow=0.8, sag=0.45, row=0.62, wide=0.78, thick=0.48, bare=2, seed=1, boards=(True, True), crests=(1.25, 0), bites=(), m=WOOD, soffit=WOOD, rafters=0, wall=None, board=0.46, inlay=PALE, snow=True, n=5, rows=4, eave=0.28, lift=0.11):
    length = slope.length
    fold = placer(slope, z0, z1, sag)
    front = lambda v: z1 + over[1] + prow * np.clip(1 - np.asarray(v, float) / length, 0, 1) ** 1.6
    behind = lambda v: z0 - over[0] - prow * 0.5 * np.clip(1 - np.asarray(v, float) / length, 0, 1) ** 1.6
    middle = (z0 + z1) / 2
    for side in (-1, 1):
        f = fold(side)
        reach = max([d for s, _, _, d in bites if s == side], default=0)
        first = max(0.0, length - row * (bare + math.ceil(reach / row)))
        shingles(c, f, behind, front, length, m, row, wide, lift, tail=0.06, first=first if snow else 0.0)
        vs, us = np.linspace(0, length, 5), np.linspace(0, 1, 4)
        grid = np.stack([f(lerp(behind(v), front(v), us), v, -0.13) for v in vs])
        c.sheet(grid, soffit, f(middle, length / 2, -1.0) - f(middle, length / 2, 0.0))
        c.sheet(np.stack([f(lerp(behind(length), front(length), us), length, 0.0), f(lerp(behind(length), front(length), us), length, -0.13)]), soffit, (side, 0, 0))
        for want, end, sign in ((boards[1], front, 1), (boards[0], behind, -1)):
            if want:
                barge(c, f, end, length, sign, board, m=soffit, inlay=inlay if sign > 0 else None, n=max(7, int(length / 0.43)) if sign > 0 else 5)
        if rafters and wall:
            start = slope.reach(wall - 0.05)
            for u in np.linspace(z0 + 0.3, z1 - 0.3, rafters):
                v = np.linspace(start, length - 0.1, 3)
                c.rail(f(np.full(3, u), v, -0.27), 0.17, 0.26, soffit, (0, 0, 1), profile=FLAT, caps=(False, True))
    ends = [fold(1)(front(0.0) + 0.3, 0.0, 0.0), fold(1)(behind(0.0) - 0.2, 0.0, 0.0)]
    for e, sign in ((ends[0], 1), (ends[1], -1)):
        c.rail([(0, e[1] - 0.1, e[2] - sign * 1.4), (0, e[1] - 0.02, e[2] - sign * 0.3), (0, e[1] + 0.02, e[2])], [0.34, 0.34, 0.26], [0.42, 0.42, 0.32], soffit, (0, 1, 0), 0.06)
    if snow:
        blanket(c, fold, lambda v: behind(v) - 0.02, lambda v: front(v) + 0.02, length, thick, eave, 0.16, n, rows, seed, bites)
    for size, e, sign in ((crests[0], ends[0], 1), (crests[1], ends[1], -1)):
        if size:
            crest(c, (0, float(e[1]) + (0.1 if snow else 0.05), float(e[2]) - sign * 0.12), size, soffit)
    return {'front': front, 'back': behind, 'fold': fold, 'tip': ends[0], 'length': length}


def eave_points(r, side, step=1.6, inset=0.5):
    f, length = r['fold'](side), r['length']
    a, b = float(r['back'](length)) + inset, float(r['front'](length)) - inset
    n = max(1, int((b - a) / step))
    return [f(lerp(a, b, (q + 0.5) / n), length, -0.1) for q in range(n)]


def balcony(c, x, y, w, deep=1.4, z=0.0, m=WOOD, posts=5, brackets=2, high=1.0, snow=True, garland=True):
    c.box((w, 0.16, deep), (x, y - 0.16, z + deep / 2), m, c=0.04, along='x', step=1.8)
    carved(c, (x - w / 2 - 0.15, y - 0.26, z + deep - 0.12), (x + w / 2 + 0.15, y - 0.26, z + deep - 0.12), 0.26, 0.28, m, size=0.8)
    for q in range(brackets):
        bracket(c, x + lerp(-w / 2 + 0.35, w / 2 - 0.35, q / max(1, brackets - 1)), y - 0.18, z, deep * 0.85, deep * 0.95, 0.24, m)
    for q in range(posts):
        px = x + lerp(-w / 2 + 0.1, w / 2 - 0.1, q / max(1, posts - 1))
        bar(c, (px, y, z + deep - 0.14), (px, y + high, z + deep - 0.14), 0.14, 0.14, m)
    c.rail([(x - w / 2 - 0.05, y + high, z + deep - 0.14), (x + w / 2 + 0.05, y + high, z + deep - 0.14)], 0.13, 0.17, m, profile=FLAT)
    bar(c, (x - w / 2, y + high * 0.45, z + deep - 0.14), (x + w / 2, y + high * 0.45, z + deep - 0.14), 0.09, 0.09, m)
    for s in (-1, 1):
        for k in (1.0, 0.45):
            bar(c, (x + s * (w / 2 - 0.1), y + high * k, z), (x + s * (w / 2 - 0.1), y + high * k, z + deep - 0.14), 0.1, 0.12, m, (0, 1, 0))
    if snow:
        loaf(c, [(x - w / 2, y + high + 0.05, z + deep - 0.14), (x, y + high + 0.05, z + deep - 0.14), (x + w / 2, y + high + 0.05, z + deep - 0.14)], 0.24, 0.16, slim=True)
    if garland:
        n = max(2, posts - 1)
        for q in range(n):
            a, b = lerp(x - w / 2, x + w / 2, q / n), lerp(x - w / 2, x + w / 2, (q + 1) / n)
            p = catenary((a, y + high - 0.06, z + deep), (b, y + high - 0.06, z + deep), 0.22, 6)
            sprig(c, p, 0.085, step=0.26)
            for i in (1, 3):
                gem(c, (p[i, 0], p[i, 1] - 0.05, p[i, 2] + 0.1), 0.05)


def frame_wall(c, w, y0, y1, floors=1, m=WOOD, posts=3, thick=0.34, z=0.0, braces=True, over=0.4, ends=True):
    xs = np.linspace(-w / 2, w / 2, posts)
    levels = np.linspace(y0, y1, floors + 1)
    for q, x in enumerate(xs):
        t = thick if q in (0, posts - 1) else thick * 0.8
        bar(c, (x, y0, z + 0.06), (x, y1, z + 0.06), t, thick * 0.7, m)
    for y in levels:
        carved(c, (-w / 2 - over, y, z + 0.12), (w / 2 + over, y, z + 0.12), thick * 0.95, thick, m, ends=(ends, ends), size=0.9, step=3)
    if braces:
        for low, high in zip(levels, levels[1:]):
            tall = high - low
            for q in range(posts - 1):
                a, b = xs[q], xs[q + 1]
                k = min(tall * 0.6, (b - a) * 0.42)
                for p0, p1, sx in ((a, a + k, 1), (b, b - k, -1)):
                    bent(c, (p0, high - k * 1.2, z + 0.07), (p1, high - 0.08, z + 0.07), 0.17, 0.16, (sx * k * 0.16, -k * 0.16, 0), m, n=4, wall=True, caps=(False, False), plain=True)


def logs(c, x0, x1, y0, top, m='planks_brown', h=0.44, step=2.3, w=0.0, cross=0.0, bulge=0.15, seed=1):
    top_ = top if callable(top) else lambda x: top
    highest = max(top_(x0), top_(x1), top_((x0 + x1) / 2))
    count = int(math.ceil((highest - y0) / h))
    rng = c.rng
    for q in range(count):
        lo, hi = y0 + q * h, y0 + (q + 1) * h
        mid = (lo + hi) / 2
        xs = np.linspace(x0, x1, 21)
        ok = np.array([top_(x) >= mid for x in xs])
        if not ok.any():
            continue
        a, b = xs[ok][0], xs[ok][-1]
        n = max(2, int((b - a) / step) + 2)
        us = np.linspace(a, b, n)
        k = rng.uniform(0.86, 1.14)
        ys = np.array([lo, lerp(lo, hi, 0.24), lerp(lo, hi, 0.76), hi])
        zs = w + np.array([0.0, 0.94, 0.94, 0.0]) * bulge * k
        grid = np.stack([np.stack([us, np.full(n, y), np.full(n, z)], 1) for y, z in zip(ys, zs)])
        c.sheet(grid, m, (0, 0, 1))
        if cross and (q % 2 == 0):
            for x, sx in ((a, -1), (b, 1)):
                if abs(x - (x0 if sx < 0 else x1)) < 0.01:
                    c.tube([(x - sx * 0.05, mid, w - 0.02), (x + sx * cross * rng.uniform(0.8, 1.15), mid, w - 0.02)], h * 0.46, m, 6, caps=(False, True))


def stone_base(c, w, d, h, out=0.22, m=STONE, size=(1.25, 0.62), gaps=(), z=0.0, sides=(0, 1, 2, 3)):
    for q in sides:
        half, away = (w / 2, 0) if q % 2 == 0 else (d / 2, 0)
        with c.at(0, 0, z - d / 2):
            reach = d / 2 if q % 2 == 0 else w / 2
            with c.at(yaw=q * math.pi / 2):
                spans = [(-half - out * 0.6, half + out * 0.6)]
                if q == 0:
                    for a, b in gaps:
                        spans = [s for lo, hi in spans for s in ((lo, min(hi, a)), (max(lo, b), hi)) if s[1] - s[0] > 0.1]
                for a, b in spans:
                    masonry(c, a, b, 0, h, m, size, 0.15, w=reach + out * 0.4, back=True)
                    k = max(2, int((b - a) / 2.6))
                    loaf(c, [(lerp(a, b, t), h - 0.02, reach + out * 0.35) for t in np.linspace(0, 1, k)], out * 1.7, 0.12, slim=True)


def barrel(c, at, r=0.42, h=1.1, m=WOOD, lid=True, snow=False, n=11):
    with c.at(*at):
        c.lathe([(r * 0.8, 0), (r * 0.97, h * 0.28), (r * 0.97, h * 0.72), (r * 0.8, h)], m, n)
        c.lathe([(r * 0.8, h), (r * 0.74, h - 0.04), (0.01, h - 0.04)], PALE if lid else 'matte_black', n)
        for y, k in ((0.12, 0.89), (0.32, 0.985), (0.68, 0.985), (0.88, 0.89)):
            c.lathe([(r * k + 0.02, h * y - 0.035), (r * k + 0.022, h * y + 0.035)], IRON, n)
        if snow:
            dollop(c, (0, h - 0.02, 0), r * 0.84, 0.2)


def crate(c, size, at, yaw=0.0, m=PALE, lid=True):
    k = size / 2
    with c.at(*at, yaw):
        c.slab((size * 0.94, size * 0.94, size * 0.94), (0, size * 0.03, 0), m, skip=('bottom',) if lid else ('bottom', 'top'))
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for y in (size * 0.09, size * 0.91):
                    bar(c, (-k, y, k - size * 0.03), (k, y, k - size * 0.03), size * 0.17, size * 0.08, WOOD)
                bar(c, (-k + size * 0.08, size * 0.1, k - size * 0.03), (-k + size * 0.08, size * 0.9, k - size * 0.03), size * 0.16, size * 0.09, WOOD)
                bar(c, (-k + size * 0.16, size * 0.16, k - size * 0.035), (k - size * 0.02, size * 0.86, k - size * 0.035), size * 0.13, size * 0.05, WOOD)
