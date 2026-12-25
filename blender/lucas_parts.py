from lucas_skin import *

WOOD = 'planks_dark'
PALE = 'planks_weathered'
ROOF = 'planks_dark'
STONE = 'granite_rough'
IRON = 'metal_black'
LINE = 'screen'
SPARK = 'led_white'

BRACE = np.vstack([
    [(0.0, 8.0), (0.55, 8.0)], arc2(1.0, 5.3, 2.7, 90, 0, 6), arc2(6.4, 2.7, 2.7, 180, 270, 6)
])
HALF = np.vstack([[(0.0, 8.0)], arc2(1.0, 5.3, 2.7, 90, 0, 7), [(3.7, 4.0)], arc2(6.4, 2.7, 2.7, 180, 270, 7)])


def brace_path(height, n=1):
    half = HALF.copy()
    low = half[::-1].copy()
    low[:, 1] *= -1
    p = np.vstack([half, low[1:]]) * (height / 16)
    return smooth_path(p, n) if n > 1 else p


def led(c, path, w=0.09, h=0.06, out=(0, 0, 1), m=LINE):
    c.rail(path, w, h, m, out, profile=np.array([(0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)]), caps=(True, True), skip=(3,))


def bar(c, a, b, w, h, m=WOOD, out=(0, 0, 1)):
    c.rail([a, b], w, h, m, out, profile=np.array([(0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)]), caps=(False, False), skip=(3,))


TIP = np.array([(-0.78, 0.55), (-0.46, 1.14), (-0.27, 0.8), (-0.05, 1.0)])


def trim(c, path, w, d, m=WOOD, out=(0, 0, 1)):
    c.rail(path, w, d, m, out, profile=np.array([(0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)]), caps=(False, False), skip=(3,))


def carved(c, a, b, w, h, m=WOOD, out=(0, 0, 1), ends=(True, True), step=2.6, wall=False, cc=0.04, size=1.0):
    a, b = np.asarray(a, float), np.asarray(b, float)
    length = np.linalg.norm(b - a)
    t = (b - a) / length
    n = max(2, int(math.ceil(length / step)) + 1)
    s = list(np.linspace(0, length, n))
    k = [1.0] * n
    tip = TIP
    reach = max(w, h) * size
    if ends[0]:
        s = [x * reach for x, _ in tip] + s
        k = [y for _, y in tip] + k
    if ends[1]:
        s += [length - x * reach for x, _ in tip[::-1]]
        k += [y for _, y in tip[::-1]]
    s, k = np.array(s), np.array(k)
    c.rail(a + s[:, None] * t, w * k, h * k, m, out, cc, skip=(0, 6, 7) if wall else ())


def bent(c, a, b, w, h, bow=(0, 0, 0), m=WOOD, out=(0, 0, 1), n=6, cc=0.035, wall=False, taper=1.0, caps=(True, True)):
    a, b, bow = np.asarray(a, float), np.asarray(b, float), np.asarray(bow, float)
    t = np.linspace(0, 1, n)
    p = a + (b - a) * t[:, None] + bow * (4 * t * (1 - t))[:, None]
    k = lerp(1.0, taper, t)
    c.rail(p, w * k, h * k, m, out, cc, caps, (0, 6, 7) if wall else ())


def band(c, x, y, z, w, d, h=0.16, m=IRON, studs=True, out=0.03, face=None):
    p = [(x, y, z), (x, y + 0.02, z), (x, y + h - 0.02, z), (x, y + h, z)]
    c.rail(p, [w, w + out * 2, w + out * 2, w], [d, d + out * 2, d + out * 2, d], m, (0, 0, 1), 0.03, caps=(False, False))
    if studs:
        for sx in (-0.3, 0.3):
            c.stud((x + sx * w, y + h / 2, z + d / 2 + out), 0.045, m)


def post(c, x, z, y0, y1, w=0.5, d=None, m=WOOD, bands=(), foot=False, wall=False, step=1.6, taper=0.94, lean=(0, 0)):
    d = d or w
    c.beam((x, y0, z), (x + lean[0], y1, z + lean[1]), w, d, m, c=0.05, step=step, wall=wall, taper=taper, caps=(False, True))
    for y in bands:
        band(c, x, y, z, w, d)
    if foot:
        c.box((w * 1.6, 0.42, d * 1.6), (x, y0, z), STONE, c=0.08)


def curl(c, at, size, m=WOOD, side=1, thick=0.2, deep=0.2, turn_=0.0, line=None):
    p = brace_path(1.0)[:8] * (1.0, 1.0)
    p = p - p[-1]
    w = np.linspace(0.55, 1.0, len(p))
    a = math.radians(turn_)
    q = np.stack([p[:, 0] * math.cos(a) - p[:, 1] * math.sin(a), p[:, 0] * math.sin(a) + p[:, 1] * math.cos(a)], 1) * size
    path = np.stack([at[0] + q[:, 0] * side, at[1] + q[:, 1], np.full(len(q), at[2])], 1)
    c.rail(path, thick * w, deep, m, (0, 0, 1), 0.04)


def rope(c, a, b, sag=0.4, r=0.035, n=8, m='rope', sides=5):
    c.tube(catenary(a, b, sag, n), r, m, sides, caps=(False, False))


def wound(c, x, z, y0, y1, r, m='rope', turns=None, thick=0.045):
    turns = turns or max(2, int((y1 - y0) / (thick * 2.1)))
    for q in range(turns):
        y = lerp(y0, y1, (q + 0.5) / turns)
        ring = np.stack([x + np.sin(np.linspace(0, TAU, 9)) * r, np.full(9, y), z + np.cos(np.linspace(0, TAU, 9)) * r], 1)
        c.rail(ring, thick * 2, thick * 1.4, m, unit(ring - np.array([[x, y, z]])), 0.02, caps=(False, False), skip=(0, 7, 6))


def outline(w, h, style, n=None):
    a = w / 2
    n = n or (6 if w > 1.7 else 4)
    if style == 'round':
        t = np.linspace(-math.pi / 2, 1.5 * math.pi, 19)
        return np.stack([np.cos(t) * a, a + np.sin(t) * a], 1)
    if style == 'arch':
        top = arc2(0, h - a, a, 180, 0, n + 2)
        return np.vstack([[(-a, 0)], top, [(a, 0)]])
    if style == 'point':
        rise = min(h * 0.45, w * 0.95)
        q = np.linspace(0, math.pi / 3, n)
        left = np.stack([-a + w * (1 - np.cos(q)), h - rise + rise * np.sin(q) / math.sin(math.pi / 3)], 1)
        right = left[::-1][1:] * (-1, 1)
        return np.vstack([[(-a, 0)], left, right, [(a, 0)]])
    return np.array([(-a, 0), (-a, h), (a, h), (a, 0)], float)


def window(c, x, y, w, h, style='flat', glass='window_white', frame_=0.17, deep=0.2, bars=(1, 2), sill=True, m=WOOD, z=0.0, hood=False, line=False):
    shape = outline(w, h, style)
    with c.at(x, y, z):
        pane = np.c_[shape, np.full(len(shape), 0.035)]
        c.face(pane, glass, (0, 0, 1))
        if style == 'flat':
            for sx in (-1, 1):
                bar(c, (sx * (w / 2 + frame_ * 0.35), -0.02, deep / 2), (sx * (w / 2 + frame_ * 0.35), h + 0.02, deep / 2), frame_, deep, m)
            c.beam((-w / 2 - frame_ * 1.3, h + frame_ * 0.45, deep / 2), (w / 2 + frame_ * 1.3, h + frame_ * 0.45, deep / 2), frame_ * 1.25, deep * 1.25, m, wall=True, c=0.03)
        else:
            k = 1 + frame_ * 0.7 / w
            path = shape.copy()
            path[:, 0] *= k
            path[:, 1] = path[:, 1] * (1 + frame_ * 0.35 / h) if style != 'round' else (path[:, 1] - w / 2) * k + w / 2
            trim(c, np.c_[path, np.full(len(path), deep / 2)], frame_, deep, m)
        inside = lambda px: float(np.interp(px, *_upper(shape))) if style != 'flat' else h
        for q in range(bars[0]):
            px = lerp(-w / 2, w / 2, (q + 1) / (bars[0] + 1))
            low = 0.0 if style != 'round' else w - inside(px)
            bar(c, (px, low, 0.06), (px, inside(px), 0.06), 0.06, 0.07, m)
        for q in range(bars[1]):
            py = lerp(0, h if style != 'arch' else h - w / 2, (q + 1) / (bars[1] + 1))
            half = w / 2 if style != 'round' else math.sqrt(max(0, (w / 2) ** 2 - (py - w / 2) ** 2))
            bar(c, (-half, py, 0.055), (half, py, 0.055), 0.055, 0.06, m)
        if sill and style != 'round':
            c.beam((-w / 2 - frame_ * 1.4, -0.08, deep * 0.75), (w / 2 + frame_ * 1.4, -0.08, deep * 0.75), 0.16, deep * 1.6, m, wall=True, c=0.03, bevel=False)
        if hood:
            for s in (-1, 1):
                c.beam((s * (w / 2 + 0.42), h + 0.12, 0.32), (0, h + 0.62, 0.34), 0.1, 0.62, m, c=0.025)
        if line:
            led(c, np.c_[shape * (1.0 + 0.0, 1.0), np.full(len(shape), deep + 0.02)] * (1 + (frame_ * 1.9) / w, 1 + frame_ / h, 1), 0.05, 0.04)


def _upper(shape):
    top = shape[1:-1] if len(shape) < 19 else shape[np.argsort(shape[:, 0])]
    if len(shape) >= 19:
        up = shape[shape[:, 1] >= shape[:, 1].mean() - 1e-6]
        up = up[np.argsort(up[:, 0])]
        return up[:, 0], up[:, 1]
    k = np.argsort(top[:, 0], kind='stable')
    return top[k, 0], top[k, 1]


def door(c, x, y, w, h, arch=True, m=PALE, z=0.0, frame_=0.34, leaf=2, line=True, lamp=None, rich=True):
    with c.at(x, y, z):
        top = (lambda px: h - w / 2 + math.sqrt(max(0.0, (w / 2) ** 2 - px * px)) * 0.92) if arch else (lambda px: h)
        planks(c, -w / 2, w / 2, 0.02, top, m, board=(0.24, 0.36) if rich else (0.36, 0.5), relief=0.03, step=1.3 if rich else 2.4, w=0.05)
        shape = outline(w + frame_ * 0.7, h + frame_ * 0.3, 'arch' if arch else 'flat', 7)
        if not rich:
            trim(c, np.c_[shape, np.full(len(shape), 0.12)], frame_, 0.26)
            for sx in ((-1, 1) if leaf == 2 else (1,)):
                for py in (h * 0.2, h * 0.7):
                    bar(c, (sx * (w / 2 - 0.05), py, 0.1), (sx * w * 0.14, py, 0.1), 0.13, 0.05, IRON)
            return
        c.rail(np.c_[shape, np.full(len(shape), 0.17)], frame_, 0.4, WOOD, (0, 0, 1), 0.05, skip=(0, 6, 7))
        if line:
            inner = outline(w + 0.02, h + 0.02, 'arch' if arch else 'flat', 7)
            led(c, np.c_[inner, np.full(len(inner), 0.1)], 0.05, 0.05)
        for sx in ((-1, 1) if leaf == 2 else (1,)):
            root = sx * (w / 2 - 0.05)
            for py in (h * 0.2, h * 0.58):
                tip = root - sx * w * (0.4 if leaf == 2 else 0.78)
                p = np.array([(root, py, 0.1), (lerp(root, tip, 0.55), py, 0.1), (lerp(root, tip, 0.8), py, 0.1), (tip, py, 0.1)])
                c.rail(p, [0.2, 0.13, 0.2, 0.03], 0.035, IRON, (0, 0, 1), 0.01, skip=(0, 6, 7), caps=(False, False))
                for k in (0.12, 0.42, 0.78):
                    c.stud((lerp(root, tip, k), py, 0.118), 0.035)
            hx = sx * (0.18 if leaf == 2 else -w * 0.34)
            ring = np.stack([hx + np.sin(np.linspace(0, TAU, 9)) * 0.11, h * 0.42 - 0.1 + np.cos(np.linspace(0, TAU, 9)) * 0.11, np.full(9, 0.14)], 1)
            c.tube(ring, 0.018, IRON, 4, caps=(False, False), out=(0, 0, 1))
            c.disc(0.07, (hx, h * 0.42, 0.115), IRON, 8)
        if leaf == 2:
            bar(c, (0, 0.05, 0.1), (0, top(0) - 0.05, 0.1), 0.09, 0.06, WOOD)


def portal(c, w, h, z, m=STONE, thick=0.62, deep=0.55, panel=None, stones=7):
    cy, r = h - w / 2, w / 2 + thick / 2 + 0.05
    if panel:
        c.face([(-panel[0], 0, z - 0.12), (panel[0], 0, z - 0.12), (panel[0], panel[1], z - 0.12), (-panel[0], panel[1], z - 0.12)], m, (0, 0, 1), (1, 0, 0))
    cuts = np.linspace(180, 0, stones + 1)
    for q, (a, b) in enumerate(zip(cuts, cuts[1:])):
        grow = 1.35 if q == stones // 2 else c.rng.uniform(0.94, 1.08)
        path = np.c_[arc2(0, cy, r + (0.1 if grow > 1.2 else 0), a - 0.8, b + 0.8, 3), np.full(3, z)]
        c.rail(path, thick * grow, deep * (1.15 if grow > 1.2 else 1), m, (0, 0, 1), 0.09)
    n = max(2, int(round(cy / 0.75)))
    for sx in (-1, 1):
        for q in range(n):
            wide = thick * (1.3 if q % 2 else 1.0)
            c.beam((sx * (r + (wide - thick) / 2), q * cy / n + 0.01, z), (sx * (r + (wide - thick) / 2), (q + 1) * cy / n - 0.01, z), wide, deep, m, c=0.09)


def steps(c, x, z, w, rise, m=STONE, run=0.36, tread=0.17, flare=0.12):
    n = max(1, int(round(rise / tread)))
    for q in range(n):
        y = rise - (q + 1) * rise / n
        out = z + (q + 1) * run
        wide = w + 2 * flare * q
        c.box((wide, rise / n, run * 1.35), (x, y, out - run * 0.62), m, c=0.05, along='x')
    return z + n * run


def lantern(c, x, y, z, size=0.5, m='screen', chain=0.4, cage=IRON):
    r = size / 2
    with c.at(x, y, z):
        c.lathe([(r * 0.52, -r), (r * 0.9, -r * 0.55), (r, 0), (r * 0.9, r * 0.55), (r * 0.52, r)], m, 8)
        c.lathe([(0.001, -r * 1.22), (r * 0.58, -r * 1.12), (r * 0.6, -r * 0.94)], cage, 8)
        c.lathe([(r * 0.6, r * 0.94), (r * 0.72, r * 1.05), (r * 0.3, r * 1.45), (0.02, r * 1.6)], cage, 8)
        if chain:
            c.tube([(0, r * 1.5, 0), (0, r * 1.5 + chain, 0)], 0.018, cage, 4, caps=(False, False))


def chimney(c, x, z, y0, y1, w=1.1, m=STONE):
    s = lambda v: np.interp(v, [0, y1 - y0], [w / 2 * 1.12, w / 2])
    with c.at(x, y0, z):
        for q in range(4):
            fold = side_fold(q, s)
            masonry(c, -w * 0.56, w * 0.56, 0, y1 - y0, m, (0.75, 0.55), 0.08, fold, back=False, gap=0.0)
        c.box((w * 1.4, 0.24, w * 1.4), (0, y1 - y0, 0), m, c=0.07)
        c.box((w * 1.1, 0.2, w * 1.1), (0, y1 - y0 + 0.22, 0), m, c=0.05)
        for q in (-1, 1):
            with c.at(q * w * 0.24, y1 - y0 + 0.4, 0):
                c.lathe([(0.19, 0), (0.21, 0.08), (0.15, 0.55), (0.18, 0.62)], 'matte_black', 8, caps=(False, True))


def gable_roof(c, slope, z0, z1, over=(0.9, 1.1), prow=1.2, sag=0.8, m=ROOF, row=0.95, wide=1.0, lift=0.15, rafters=0, wall=None, line=True, board=0.56, crest=True, finial=2.0, back_line=False, soffit=WOOD, ridge_w=0.42, n=8, dull=None):
    length = slope.length
    middle, reach = (z0 + z1) / 2, (z1 - z0) / 2
    front = lambda v: z1 + over[1] + prow * np.clip(1 - np.asarray(v, float) / length, 0, 1) ** 1.6
    behind = lambda v: z0 - over[0] - prow * 0.6 * np.clip(1 - np.asarray(v, float) / length, 0, 1) ** 1.6

    def fold(side):
        def place(u, v, w):
            v = np.asarray(v, float)
            x, y = slope.at(v)
            nx, ny = slope.normal(v)
            up = sag * (np.clip(np.abs((np.asarray(u) - middle) / reach), 0, 1.4) ** 2) * (1 - 0.65 * v / length)
            return np.stack(np.broadcast_arrays(side * (x + nx * w), y + ny * w + up, u), -1).astype(float)
        return place

    for side in (-1, 1):
        f = fold(side)
        if side == dull:
            shingles(c, f, behind, front, length, m, row * 1.7, wide * 2.2, lift, tail=0.06)
        elif z1 - z0 > 9 and dull is None:
            cut = lerp(z0, z1, 0.45)
            shingles(c, f, behind, lambda v: cut, length, m, row, wide * 2.1, lift, tail=0.06)
            shingles(c, f, lambda v: cut, front, length, m, row, wide, lift, tail=0.06)
        else:
            shingles(c, f, behind, front, length, m, row, wide, lift, tail=0.06)
        vs = np.linspace(0, length, max(4, n - 2))
        us = np.linspace(0, 1, 6 if n > 6 else 3)
        grid = np.stack([f(lerp(behind(v), front(v), us), v, -0.13) for v in vs])
        probe = f(middle, length / 2, -1.0) - f(middle, length / 2, 0.0)
        c.sheet(grid, soffit, probe, scale=1.0)
        e = np.stack([f(lerp(behind(length), front(length), us), length, 0.0), f(lerp(behind(length), front(length), us), length, -0.13)])
        c.sheet(e, soffit, (side, 0, 0))
        for end, sign in ((front, 1), (behind, -1)):
            v = np.linspace(0, length, n)
            path = f(end(v) + sign * 0.02, v, -0.02)
            if sign > 0 or back_line:
                c.rail(path, board, 0.17, soffit, (0, 0, sign), 0.04, skip=(0, 6, 7))
            else:
                trim(c, path[::2] if len(path) > 6 else path, board, 0.17, soffit, (0, 0, sign))
            if line and (sign > 0 or back_line):
                led(c, f(end(v) + sign * 0.02, v, board * 0.5 - 0.02), 0.1, 0.2, (0, 0, sign))
        if line:
            u = np.linspace(float(behind(length)), float(front(length)), n - 1)
            led(c, f(u, np.full(n - 1, length + 0.05), 0.03), 0.08, 0.1, (side, 0, 0))
        if rafters and wall:
            start = slope.reach(wall - 0.05)
            for u in np.linspace(z0 + 0.3, z1 - 0.3, rafters):
                v = np.linspace(start, length - 0.12, 3)
                c.rail(f(np.full(3, u), v, -0.29), 0.2, 0.3, soffit, (0, 0, 1), 0.03, caps=(False, True))
    u = np.linspace(float(behind(0)) - 0.25, float(front(0)) + 0.35, n)
    ridge = fold(1)(u, np.zeros(n), 0.0)
    ridge[:, 0] = 0
    ridge[:, 1] += 0.12
    c.rail(ridge, ridge_w, 0.46, soffit, (0, 1, 0), 0.07, bevel=True)
    if line:
        top = ridge.copy()
        top[:, 1] += 0.27
        led(c, top, 0.11, 0.08, (0, 1, 0))
    tip = ridge[-1]
    if crest:
        for side in (-1, 1):
            curl(c, (tip[0], tip[1] + 0.05, tip[2] - 0.12), finial, soffit, side, 0.34, 0.26, 0)
    return {'front': front, 'back': behind, 'fold': fold, 'ridge': ridge, 'tip': tip, 'length': length}


def hip_roof(c, slope, ex, ez, m=ROOF, row=0.92, wide=0.95, lift=0.14, line=True, hips=True, soffit=WOOD, inner=0.0, hip_line=False, lip=0.13, plain=(2,)):
    length = slope.length
    base = slope.p[0, 0]
    for q in range(4):
        a = q * math.pi / 2
        cs, sn = round(math.cos(a)), round(math.sin(a))
        along, depth = (ex, ez) if q % 2 == 0 else (ez, ex)

        def fold(u, v, w, along=along, depth=depth, cs=cs, sn=sn):
            v = np.asarray(v, float)
            p, y = slope.at(v)
            nx, ny = slope.normal(v)
            x, z = np.asarray(u, float), depth + p + nx * w
            return np.stack(np.broadcast_arrays(x * cs + z * sn, y + ny * w, -x * sn + z * cs), -1).astype(float)

        half = lambda v, along=along: along + float(slope.at(v)[0])
        k = 1.9 if q in plain else 1.0
        shingles(c, fold, lambda v: -half(v), half, length, m, row * k, wide * k, lift, tail=0.05)
        vs = np.linspace(0, length, 5)
        grid = np.stack([fold(np.linspace(-half(v), half(v), 5), v, -lip) for v in vs])
        c.sheet(grid, soffit, fold(0, length / 2, -1.0) - fold(0, length / 2, 0.0))
        e = np.linspace(-half(length), half(length), 5)
        c.sheet(np.stack([fold(e, length, 0.0), fold(e, length, -lip)]), soffit, (sn, 0, cs))
        if hips:
            v = np.linspace(0, length, 7 if length > 6 else 4)
            p, y = slope.at(v)
            nx, ny = slope.normal(v)
            corner = np.stack([along + p, y + 0.07, depth + p], 1)
            path = np.stack([corner[:, 0] * cs + corner[:, 2] * sn, corner[:, 1], -corner[:, 0] * sn + corner[:, 2] * cs], 1)
            c.rail(path, 0.26, 0.24, soffit, (0, 1, 0), 0.05)
            if hip_line:
                led(c, path + (0, 0.15, 0), 0.08, 0.06, (0, 1, 0))
        if line:
            led(c, fold(np.linspace(-half(length), half(length), 5), length + 0.04, 0.02), 0.08, 0.1, (sn, 0, cs))


def cone_roof(c, slope, m=ROOF, row=0.92, wide=0.95, lift=0.14, line=True, soffit=WOOD, n=20, lip=0.13):
    length = slope.length

    def fold(u, v, w):
        v = np.asarray(v, float)
        r, y = slope.at(v)
        nx, ny = slope.normal(v)
        r = r + nx * w
        return np.stack(np.broadcast_arrays(np.sin(u) * r, y + ny * w, np.cos(u) * r), -1).astype(float)

    wider = lambda v: wide / max(0.1, float(slope.at(v)[0]))
    shingles(c, fold, lambda v: 0.0, lambda v: TAU, length, m, row, lambda v: min(TAU / 6, wider(v)), lift, tail=0.05)
    pr = np.stack([slope.at(np.linspace(0, length, 5))[0], slope.at(np.linspace(0, length, 5))[1] - lip], 1)
    a = np.linspace(0, TAU, n + 1)
    grid = np.stack([np.stack([np.sin(a) * r, np.full(n + 1, y), np.cos(a) * r], 1) for r, y in pr])
    c.sheet(grid, soffit, (0, -1, 0))
    r, y = (float(q) for q in slope.at(length))
    c.sheet(np.stack([np.stack([np.sin(a) * r, np.full(n + 1, y + 0.02), np.cos(a) * r], 1), np.stack([np.sin(a) * r, np.full(n + 1, y - lip), np.cos(a) * r], 1)]), soffit, (0, 0, 1))
    if line:
        ring = np.stack([np.sin(a) * (r + 0.05), np.full(n + 1, y - 0.02), np.cos(a) * (r + 0.05)], 1)
        led(c, ring, 0.08, 0.1, unit(ring * (1, 0, 1)))


def spike(c, at, h=2.2, r=0.16, m=IRON, ball=0.26, light=True):
    with c.at(*at):
        c.lathe([(r * 1.6, 0), (r * 1.7, 0.12), (r, 0.3), (r * 0.7, h * 0.45), (r * 1.3, h * 0.5), (r * 0.5, h * 0.56), (0.02, h)], m, 8)
        if light:
            c.lathe([(0.001, h - 0.02 - ball), (ball * 0.72, h - ball * 0.72), (ball, h), (ball * 0.72, h + ball * 0.72), (0.001, h + ball)], SPARK if ball < 0.2 else LINE, 8)


def bracket(c, x, y, z, reach=1.0, drop=1.2, w=0.26, m=WOOD):
    bent(c, (x, y - drop, z), (x, y, z + reach), w, 0.24, (0, -0.1 * reach, 0.18 * reach), m, (1, 0, 0), 4)


def balcony(c, x, y, w, deep=1.6, z=0.0, m=WOOD, posts=5, line=True, brackets=2, high=1.05):
    c.box((w, 0.16, deep), (x, y - 0.16, z + deep / 2), m, c=0.04, along='x', step=1.8)
    carved(c, (x - w / 2 - 0.15, y - 0.26, z + deep - 0.12), (x + w / 2 + 0.15, y - 0.26, z + deep - 0.12), 0.26, 0.28, m, ends=(True, True), size=0.8)
    for q in range(brackets):
        px = x + lerp(-w / 2 + 0.35, w / 2 - 0.35, q / max(1, brackets - 1))
        bracket(c, px, y - 0.18, z, deep * 0.85, deep * 0.95, 0.24, m)
    for q in range(posts):
        px = x + lerp(-w / 2 + 0.1, w / 2 - 0.1, q / max(1, posts - 1))
        c.beam((px, y, z + deep - 0.14), (px, y + high + (0.18 if q in (0, posts - 1) else 0), z + deep - 0.14), 0.15, 0.15, m, c=0.025)
    for h_, t in ((high, 0.14), (high * 0.5, 0.09)):
        c.beam((x - w / 2, y + h_, z + deep - 0.14), (x + w / 2, y + h_, z + deep - 0.14), t, 0.16, m, c=0.025)
        for s in (-1, 1):
            bar(c, (x + s * (w / 2 - 0.1), y + h_, z), (x + s * (w / 2 - 0.1), y + h_, z + deep - 0.14), t, 0.1, m, (0, 1, 0))
    if line:
        led(c, [(x - w / 2, y - 0.2, z + deep + 0.04), (x + w / 2, y - 0.2, z + deep + 0.04)], 0.06, 0.05)


def frame_wall(c, w, y0, y1, floors=1, m=WOOD, posts=3, thick=0.5, z=0.0, braces=True, over=0.55, ends=True):
    xs = np.linspace(-w / 2, w / 2, posts)
    levels = np.linspace(y0, y1, floors + 1)
    for q, x in enumerate(xs):
        edge = q in (0, posts - 1)
        t = thick if edge else thick * 0.8
        c.beam((x, y0, z + 0.1), (x, y1, z + 0.1), t, t, m, c=0.05, wall=not edge, caps=(False, False))
    for q, y in enumerate(levels):
        carved(c, (-w / 2 - over, y, z + 0.16), (w / 2 + over, y, z + 0.16), thick * 0.82, thick * 0.9, m, ends=(ends, ends), size=0.9)
    if braces:
        for low, high in zip(levels, levels[1:]):
            tall = high - low
            for q in range(posts - 1):
                a, b = xs[q], xs[q + 1]
                k = min(tall * 0.55, (b - a) * 0.42)
                bent(c, (a, high - k * 1.25, z + 0.13), (a + k, high - 0.1, z + 0.13), 0.24, 0.24, (k * 0.16, -k * 0.16, 0), m, n=5, wall=True, caps=(False, False))
                bent(c, (b, high - k * 1.25, z + 0.13), (b - k, high - 0.1, z + 0.13), 0.24, 0.24, (-k * 0.16, -k * 0.16, 0), m, n=5, wall=True, caps=(False, False))

