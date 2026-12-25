from caminhos_net import *

TIMBER, PALE, BRIGHT, DECK = 'planks_dark', 'planks_weathered', 'planks_brown', 'planks_deck'
MOSS, ROCK, IRON, ROPE, SNOW = 'rock_moss', 'rock_cliff', 'metal_black', 'thatch', 'snow_fresh'


def carve(c, base, levels, m=TIMBER, corner=0.2, basis=None, flat=1.0, spin=0.0, caps=(False, True)):
    b = np.eye(3) if basis is None else np.asarray(basis, float)
    o = np.asarray(base, float)
    rings = []
    for y, w in levels:
        h = max(w, 0.004) / 2
        e = h * corner * 2
        pts = [(h - e, -h), (h, -h + e), (h, h - e), (h - e, h), (-h + e, h), (-h, h - e), (-h, -h + e), (-h + e, -h)]
        turn = spin * y
        cs, sn = math.cos(turn), math.sin(turn)
        rings.append([o + b @ np.array([(x * cs - z * sn), y, -(x * sn + z * cs) * flat]) for x, z in pts])
    c.rings(rings, m, caps=caps, faces_per_side=[[0, 1], [2, 3], [4, 5], [6, 7]])


def head(w, y, style='knob'):
    if style == 'knob':
        return [(y, w), (y + 0.06, w * 0.72), (y + 0.16, w * 1.22), (y + 0.32, w * 1.24), (y + 0.5, w * 0.22)]
    if style == 'spire':
        return [(y, w), (y + 0.07, w * 0.72), (y + 0.17, w * 1.16), (y + 0.29, w * 1.06), (y + 0.86, w * 0.12)]
    return [(y, w), (y + 0.05, w * 0.7)]


def band(c, center, axis, w, h, long=0.16, m=ROPE, up=(0, 1, 0), ridges=2):
    side, top, f = frame_of(axis, up)
    o = np.asarray(center, float)
    x, y = w / 2, h / 2
    rings = []
    for i in range(ridges * 2 + 1):
        t = i / (ridges * 2)
        k = 0.05 if i % 2 else 0.02
        a, b = x + k, y + k
        e = min(a, b) * 0.4
        pts = [(-a + e, -b), (-a, -b + e), (-a, b - e), (-a + e, b), (a - e, b), (a, b - e), (a, -b + e), (a - e, -b)]
        rings.append([o + f * (t - 0.5) * long + side * p + top * q for p, q in pts])
    c.rings(rings, m, caps=(False, False), faces_per_side=[list(range(8))])


def post(c, base, h, w=0.34, style='knob', m=TIMBER, foot=0.3, band=True, stone=MOSS, taper=0.9, lean=None, collar=True):
    b = np.eye(3)
    if lean is not None:
        side, up, f = frame_of(lean, (0, 0, 1))
        b = np.stack([side, f, np.cross(side, f)], 1)
    x, y, z = base
    levels = [(-0.5, w * 1.06), (h * 0.55, w * (0.5 + taper / 2))]
    if collar:
        k = h * 0.72
        q = w * (0.35 + taper * 0.65)
        levels += [(k, q), (k + 0.05, q * 0.8), (k + 0.1, q), (k + 0.2, q), (k + 0.25, q * 0.8), (k + 0.3, q)]
    levels += head(w * taper, h, style)
    with c.at((x, y, z), basis=b):
        carve(c, (0, 0, 0), levels, m)
        if foot:
            s = w * 1.9
            for i in range(4):
                a = i * TAU / 4 + c.rng.uniform(-0.1, 0.1)
                c.block((s * 0.62, foot * c.rng.uniform(0.8, 1.15) + 0.4, s * 0.5), stone, 0.06, 0.03, (math.cos(a) * s * 0.42, foot * 0.5 - 0.2, math.sin(a) * s * 0.42), rotation(-a + math.pi / 2), bottom=False)
        if band:
            for q in (0.52, 0.56):
                k = w * (1.0 - (1 - taper) * q) * 1.045
                carve(c, (0, h * q, 0), [(0, k), (0.05, k)], IRON, caps=(True, True))


def rivet(c, at, normal, r=0.035, m=IRON):
    side, up, f = frame_of(normal)
    at = np.asarray(at, float)
    ring = lambda q, d: [at + (side * math.cos(-TAU * j / 5) + up * math.sin(-TAU * j / 5)) * q + f * d for j in range(5)]
    c.rings([ring(r, 0.0), ring(r * 0.55, r * 0.75)], m, caps=(False, True))


def spiral(c, at, basis, size=0.6, thick=0.12, m=TIMBER, turns=1.35, flip=False, n=16, weight=0.26):
    pts = curl(turns, size, weight, n)
    if flip:
        pts = [(-x, y) for x, y in pts]
    c.slab(pts, thick, m, 0.014, basis, at)


def horn(c, start, out, up=(0, 1, 0), size=1.0, w=0.24, h=0.2, m=TIMBER, turn=410, n=None, taper=0.3, shrink=None, lead=None):
    n = n or (12 if size >= 0.8 else 9)
    shrink = shrink or 0.87 ** (15 / n)
    lead = lead or 0.36 * 15 / n * (0.87 ** 0.5) / (shrink ** 0.5)
    out, up = unit(out), unit(up)
    p = np.asarray(start, float)
    path = [p - out * w * 0.6, p]
    for i in range(1, n + 1):
        a = math.radians(turn) * (i / n) ** 1.12
        p = p + (out * math.cos(a) + up * math.sin(a)) * size * lead * shrink ** i
        path.append(p)
    c.path_beam(path, w, h, m, min(w, h) * 0.2, up=np.cross(out, up), width_at=lambda t: (1 - (1 - taper) * t ** 1.2, 1 - 0.45 * t))


def brace(c, a, b, w=0.2, bow=0.35, m=TIMBER, n=4, h=None, up=None, ends=False):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    out = np.asarray(up, float) if up is not None else np.cross(np.cross(d, (0, 1, 0)), d)
    out = unit(out)
    size = np.linalg.norm(d)
    path = [a + d * t + out * bow * size * 0.25 * math.sin(math.pi * t) for t in np.linspace(0, 1, n + 1)]
    c.path_beam(path, w, h or w, m, w * 0.14, up=out, closed_ends=ends)


def stones(c, place, width, height, size=(0.62, 0.36), m=(ROCK, MOSS), bulge=0.08, gap=0.02, seed=0, depth=0.05, keep=None, dark=0.0, scale=2.2, wobble=0.05):
    r = random.Random(seed)
    y = 0.0
    while y < height - 0.05:
        h = size[1] * r.uniform(0.75, 1.3)
        if height - y - h < size[1] * 0.45:
            h = height - y
        x = -r.uniform(0, size[0] * 0.6)
        while x < width:
            w = size[0] * r.uniform(0.6, 1.45)
            a, b = max(0.0, x), min(width, x + w)
            if width - b < size[0] * 0.3:
                b = width
            x = b if b == width else x + w
            if b - a < size[0] * 0.18:
                continue
            if keep and not keep((a + b) / 2, y + h / 2, b - a, h):
                continue
            jig = lambda q: r.uniform(-wobble, wobble) * q
            low, high, left, right = y + gap / 2, y + h - gap / 2, a + gap / 2, b - gap / 2
            e = min(0.07, h * 0.24, (b - a) * 0.24)
            push = bulge * r.uniform(0.35, 1.25)
            outer = [(left, low, -depth), (right, low, -depth), (right, high, -depth), (left, high, -depth)]
            inner = [(left + e + jig(h), low + e + jig(h), push), (right - e + jig(h), low + e + jig(h), push * r.uniform(0.7, 1.2)), (right - e + jig(h), high - e + jig(h), push * r.uniform(0.7, 1.2)), (left + e + jig(h), high - e + jig(h), push)]
            verts = [place(*p) for p in outer + inner]
            faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
            v = np.array(verts, float)
            shade = dark + r.uniform(0, 0.22)
            c.raw(v, faces, m[0] if r.random() < 0.62 else m[1], scale, dark=shade)
        y += h


def backing(c, place, width, height, m=MOSS, cols=6, rows=3, depth=-0.045, dark=0.55, keep=None):
    g = [[place(width * j / cols, height * i / rows, depth) for j in range(cols + 1)] for i in range(rows + 1)]
    cells = [[keep(width * (j + 0.5) / cols, height * (i + 0.5) / rows, 0, 0) for j in range(cols)] for i in range(rows)] if keep else None
    c.sheet(g, m, dark=np.full((rows + 1, cols + 1), dark), keep=cells)


def lantern(c, top, size=1.0, bulb='bulb_warm', frame=IRON, roof=TIMBER, sides=6, chain=0.0, cage=True):
    x, y, z = top
    s = size
    if chain:
        c.tube([(x, y, z), (x, y - chain, z)], 0.014 * s, frame, 4)
        y -= chain
    with c.at((x, y, z), scale=s):
        c.lathe([(0.02, 0.02), (0.05, -0.02), (0.05, -0.05), (0.14, -0.10), (0.245, -0.185), (0.265, -0.225), (0.2, -0.215)], roof, sides)
        c.lathe([(0.135, -0.205), (0.15, -0.3), (0.145, -0.42), (0.115, -0.52)], bulb, sides)
        c.lathe([(0.115, -0.505), (0.19, -0.515), (0.2, -0.55), (0.13, -0.59), (0.04, -0.66), (0.0, -0.7)], frame, sides)
        if cage:
            for i in range(sides):
                a = TAU * (i + 0.5) / sides
                p = lambda r, q: (math.cos(a) * r, q, math.sin(a) * r)
                c.beam(p(0.2, -0.2), p(0.165, -0.53), 0.026, 0.026, frame, 0.0, ends=False)


def shingles(c, curve, length, rows, width=0.42, m=PALE, thick=0.045, basis=None, origin=(0, 0, 0), seed=0, over=1.55, trim=0.0, snow=False):
    r = random.Random(seed)
    b = np.eye(3) if basis is None else np.asarray(basis, float)
    o = np.asarray(origin, float)
    pts = np.array(curve, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    total = d[-1]
    step = total / rows
    n = max(2, int(round(length / width)))

    def surface(run, along, lift):
        run = min(max(run, 0), total)
        p = np.array([np.interp(run, d, pts[:, 0]), np.interp(run, d, pts[:, 1])])
        q = np.array([np.interp(min(run + 0.05, total), d, pts[:, 0]), np.interp(min(run + 0.05, total), d, pts[:, 1])]) - np.array([np.interp(max(run - 0.05, 0), d, pts[:, 0]), np.interp(max(run - 0.05, 0), d, pts[:, 1])])
        q = q / (np.linalg.norm(q) + 1e-9)
        nor = np.array([-q[1], q[0]])
        if nor[1] < 0:
            nor = -nor
        p = p + nor * lift
        return o + b @ np.array([p[0], p[1], along])
    side = 1 if pts[-1][0] >= pts[0][0] else -1
    for row in range(rows):
        shift = (row % 2) * 0.5
        for i in range(-1 if shift else 0, n):
            z0, z1 = -length / 2 + (i + shift) * length / n, -length / 2 + (i + 1 + shift) * length / n
            z0, z1 = max(z0, -length / 2), min(z1, length / 2)
            if z1 - z0 < width * 0.2:
                continue
            z0, z1 = z0 + 0.008, z1 - 0.008
            low = (row + 1) * step + r.uniform(-0.03, 0.05)
            high = max(0.0, low - step * over)
            lift = thick * (1.0 + r.uniform(0, 0.5))
            mid = (z0 + z1) / 2 + r.uniform(-0.02, 0.02)
            point = step * 0.24
            v = [surface(high, z0, 0.004), surface(high, z1, 0.004), surface(low - point, z1, lift), surface(low, mid, lift * 1.15), surface(low - point, z0, lift), surface(low - point, z1, lift - thick), surface(low, mid, lift - thick), surface(low - point, z0, lift - thick)]
            faces = [(0, 1, 2, 3, 4), (4, 3, 6, 7), (3, 2, 5, 6), (0, 4, 7), (1, 5, 2)]
            if side < 0:
                faces = [f[::-1] for f in faces]
            uv = c.grain(m, z1 - z0)
            flat = [(z0, high), (z1, high), (z1, low - point), (mid, low), (z0, low - point), (z1, low - point + thick), (mid, low + thick), (z0, low - point + thick)]
            uvs = [[uv(flat[k][1] - high, flat[k][0] - z0) for k in f] for f in faces]
            c.emit(v, faces, uvs, m, r.uniform(0, 0.25))


def eave(half, rise, flare=0.28, n=7, lift=0.0):
    out = []
    for i in range(n + 1):
        t = i / n
        out.append((half * t, rise * ((1 - flare) * (1 - t) ** 1.9 + flare * (1 - t)) + lift * t ** 4))
    return out


def roof(c, half, rise, length, rows=5, width=0.42, m=PALE, beam=TIMBER, under=PALE, basis=None, origin=(0, 0, 0), seed=0, horns=0.8, snow=0.0, board=0.3, flare=0.28, sides=(1, -1), ridge=0.26):
    with c.at(origin, basis=np.eye(3) if basis is None else basis):
        for side in sides:
            curve = [(x * side, y) for x, y in eave(half, rise, flare)]
            shown = [(x * side, y) for x, y in eave(half, rise, flare, 9)[-6:]] if snow > 0.1 else curve
            shingles(c, shown, length, max(2, math.ceil(rows * 0.6)) if snow > 0.1 else rows, width, m, seed=seed + side)
            g = [[(x, y - 0.03, z) for z in (-length / 2, length / 2)] for x, y in curve]
            c.sheet(g, under, flip=side > 0, uv=[[(z, i * 0.4) for z in (0, length)] for i in range(len(curve))])
            for end in (-1, 1):
                z = end * (length / 2 + 0.02)
                path = [(x * 1.0, y - 0.02, z) for x, y in curve]
                tip = np.array(path[-1]) - np.array(path[-2])
                path.append(tuple(np.array(path[-1]) + unit(tip) * 0.16 + (0, 0.05, 0)))
                c.path_beam(path, 0.09, board, beam, 0.018, width_at=lambda t: (1.0, 1.0 - 0.35 * t))
        c.beam((0, rise + 0.02, -length / 2 - 0.34), (0, rise + 0.02, length / 2 + 0.34), ridge, ridge * 1.1, beam, 0.05, segments=2)
        if horns:
            for end in (-1, 1):
                horn(c, (0, rise + 0.02, end * (length / 2 + 0.3)), (0, 0, end), size=horns, w=ridge * 0.95, h=ridge * 0.8, m=beam)
        if snow:
            drift(c, half, rise, length, snow, flare, seed, sides)


def drift(c, half, rise, length, thick, flare, seed, sides=(1, -1)):
    curve = np.array(eave(half * 1.02, rise, flare, 9))
    n = max(4, int(length / 0.7))
    for side in sides:
        g = []
        for i, (x, y) in enumerate(curve):
            t = i / 9
            row = []
            for j in range(n + 1):
                z = -length / 2 - 0.1 + (length + 0.2) * j / n
                k = fractal(x * side + seed, z, 1.3, seed + 3, 3)
                edge = min(1.0, (min(j, n - j) / n * length + 0.02) / 0.35)
                fade = 1.0 - max(0.0, (t - 0.72 + k * 0.45) / 0.28)
                fade = max(-0.7, min(1.0, fade))
                row.append((x * side, y + 0.055 + thick * (0.75 + k * 0.7) * fade * (0.35 + 0.65 * edge) - 0.05 * (1 - max(0, fade)), z))
            g.append(row)
        c.sheet(g, SNOW, flip=side < 0)


def icicles(c, a, b, count, size=0.4, m='ice', seed=0):
    r = random.Random(seed)
    a, b = np.asarray(a, float), np.asarray(b, float)
    for _ in range(count):
        p = a + (b - a) * r.random()
        h, w = size * r.uniform(0.35, 1.2), r.uniform(0.022, 0.05)
        ring = [p + np.array([math.cos(TAU * k / 5) * w, 0, math.sin(TAU * k / 5) * w]) for k in range(5)]
        verts = ring + [p - np.array([0, h, 0])]
        c.raw(verts, [(k, (k + 1) % 5, 5) for k in range(5)], m)


def garland(c, a, b, drop=0.6, r=0.13, m='hedge', bulbs='bulb_warm', step=0.55, ribbon=True):
    path = sag(a, b, drop, 9)
    c.tube(path, lambda t: r * (0.85 + 0.3 * abs(math.sin(t * 17))), m, 6)
    fine = resample(path, step)
    for i, p in enumerate(fine[1:-1]):
        a_ = c.rng.uniform(0, TAU)
        q = p + np.array([math.cos(a_) * r * 0.8, math.sin(a_) * r * 0.7, math.sin(a_) * r * 0.8])
        orb(c, q, 0.045, bulbs if i % 3 else 'paint_red')


def orb(c, at, r, m, sides=5):
    x, y, z = at
    c.lathe([(0, -r), (r * 0.9, -r * 0.42), (r * 0.9, r * 0.42), (0, r)] if sides < 7 else [(0, -r), (r * 0.75, -r * 0.66), (r, 0), (r * 0.75, r * 0.66), (0, r)], m, sides, (x, y, z))


def bow(c, at, basis, size=0.5, m='paint_red'):
    b = np.asarray(basis, float)
    o = np.asarray(at, float)
    for side in (-1, 1):
        loop = [(0, 0), (0.5, 0.3), (0.95, 0.34), (1.05, 0.0), (0.95, -0.3), (0.5, -0.2)]
        c.slab([(x * size * 0.6 * side, y * size) for x, y in loop], 0.14 * size, m, 0.03 * size, b, o)
        tail = [(0.05, 0), (0.25, 0.02), (0.62, -1.0), (0.42, -0.92), (0.3, -1.08)]
        c.slab([(x * size * side, y * size) for x, y in tail], 0.06 * size, m, 0.015 * size, b, o)
    c.slab([(math.cos(a) * size * 0.16, math.sin(a) * size * 0.18) for a in np.linspace(0, TAU, 7)[:-1]], 0.24 * size, m, 0.04 * size, b, o)


def cap(c, at, w, l, h=0.12, basis=None, m=SNOW, seed=0):
    b = np.eye(3) if basis is None else np.asarray(basis, float)
    o = np.asarray(at, float)
    r = random.Random(seed + int(o[0] * 7) + int(o[2] * 13))
    rings = []
    for y, k in ((-0.03, 0.96), (h * 0.35, 1.06), (h * 0.8, 0.86), (h, 0.45)):
        ring = []
        for j in range(8):
            a = -TAU * (j + 0.5) / 8
            q = 1 / max(abs(math.cos(a)), abs(math.sin(a)))
            q = min(q, 1.22)
            ring.append(o + b @ np.array([math.cos(a) * w / 2 * k * q * r.uniform(0.94, 1.06), y * r.uniform(0.85, 1.15), math.sin(a) * l / 2 * k * q * r.uniform(0.94, 1.06)]))
        rings.append(ring)
    c.rings(rings, m, caps=(False, True))


def cairn(c, at, sizes=(0.42, 0.33, 0.25, 0.17, 0.1), m=MOSS, sub=1, snow=False):
    x, y, z = at
    r = c.rng
    for i, s in enumerate(sizes):
        flat = 0.48 if i else 0.55
        c.boulder(s, m if i % 2 == 0 else ROCK, 2 if s > 0.3 and sub > 1 else 1, (1.05, flat, 0.95), 0.2, (x + r.uniform(-0.05, 0.05), y + s * flat, z + r.uniform(-0.05, 0.05)), scale=2.0)
        y += s * flat * 1.72
    if snow:
        cap(c, (x, y - 0.03, z), sizes[-1] * 1.7, sizes[-1] * 1.7, 0.08)


def turned(road, s):
    return road.basis(s)
