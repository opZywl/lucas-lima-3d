from serra_clay import *
TIMBER, PALE, BRIGHT, DECK = 'planks_dark', 'planks_weathered', 'planks_brown', 'planks_deck'
MOSS, ROCK, WARM, IRON, ROPE = 'rock_moss', 'rock_cliff', 'stone_wall', 'metal_black', 'thatch'
GOLD = 'planks_yellow'


def carve(c, base, levels, m=TIMBER, corner=0.25, basis=None, flat=1.0, spin=0.0, caps=(False, True)):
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
        return [(y, w), (y + 0.03, w * 0.76), (y + 0.10, w * 0.76), (y + 0.15, w * 1.2), (y + 0.30, w * 1.28), (y + 0.42, w * 0.9), (y + 0.50, w * 0.2)]
    if style == 'spire':
        return [(y, w), (y + 0.04, w * 0.74), (y + 0.12, w * 0.74), (y + 0.17, w * 1.15), (y + 0.26, w * 1.15), (y + 0.34, w * 0.8), (y + 0.86, w * 0.12)]
    return [(y, w), (y + 0.05, w * 0.7)]


def post(c, base, h, w=0.34, style='knob', m=TIMBER, foot=0.3, band=True, stone=ROCK, taper=0.9, lean=None, collar=True):
    b = np.eye(3)
    if lean is not None:
        side, up, f = frame_of(lean, (0, 0, 1))
        b = np.stack([side, f, np.cross(side, f)], 1)
    x, y, z = base
    levels = [(-0.5, w * 1.06), (0.0, w * 1.06), (h * 0.3, w * 1.0), (h * 0.62, w * (0.5 + taper / 2))]
    if collar:
        k = h * 0.72
        q = w * (0.35 + taper * 0.65)
        levels += [(k, q), (k + 0.02, q * 0.82), (k + 0.09, q * 0.82), (k + 0.11, q), (k + 0.2, q), (k + 0.22, q * 0.82), (k + 0.29, q * 0.82), (k + 0.31, q)]
    levels += head(w * taper, h, style)
    with c.at((x, y, z), basis=b):
        carve(c, (0, 0, 0), levels, m)
        if foot:
            s = w * 1.9
            for i in range(4):
                a = i * TAU / 4 + c.rng.uniform(-0.1, 0.1)
                c.block((s * 0.62, foot * c.rng.uniform(0.8, 1.15) + 0.4, s * 0.5), stone, 0.06, 0.03, (math.cos(a) * s * 0.42, foot * 0.5 - 0.2, math.sin(a) * s * 0.42), rotation(-a + math.pi / 2), bottom=False)
        if band:
            k = w * (1.0 - (1 - taper) * 0.54) * 1.09
            carve(c, (0, h * 0.52, 0), [(0, k * 0.97), (0.03, k), (0.13, k), (0.16, k * 0.97)], IRON, caps=(True, True))


def rivet(c, at, normal, r=0.035, m=IRON):
    if r < 0.06:
        return
    side, up, f = frame_of(normal)
    at = np.asarray(at, float)
    r *= 1.4
    ring = lambda q, d: [at + (side * math.cos(-TAU * j / 8) + up * math.sin(-TAU * j / 8)) * q + f * d for j in range(8)]
    c.rings([ring(r, 0.0), ring(r * 0.86, r * 0.5), ring(r * 0.4, r * 0.8)], m, caps=(False, True))


def spiral(c, at, basis, size=0.6, thick=0.12, m=TIMBER, turns=1.35, flip=False, n=12, weight=0.26):
    pts = curl(turns, size, weight, n)
    if flip:
        pts = [(-x, y) for x, y in pts]
    c.slab(pts, thick, m, 0.03, basis, at)


def horn(c, start, out, up=(0, 1, 0), size=1.0, w=0.24, h=0.2, m=TIMBER, turn=410, n=9, taper=0.3, shrink=0.86, lead=0.38):
    out, up = unit(out), unit(up)
    p = np.asarray(start, float)
    path = [p - out * w * 0.6, p]
    n = min(n, 6 if size < 0.6 else 7 if size < 1.0 else 9)
    for i in range(1, n + 1):
        a = math.radians(turn) * (i / n) ** 1.12
        p = p + (out * math.cos(a) + up * math.sin(a)) * size * lead * shrink ** i
        path.append(p)
    c.path_beam(path, w, h, m, min(w, h) * 0.2, up=np.cross(out, up), width_at=lambda t: (1 - (1 - taper) * t ** 1.2, 1 - 0.45 * t))


def brace(c, a, b, w=0.2, bow=0.35, m=TIMBER, n=5, h=None, up=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    out = np.asarray(up, float) if up is not None else np.cross(np.cross(d, (0, 1, 0)), d)
    out = unit(out)
    size = np.linalg.norm(d)
    path = [a + d * t + out * bow * size * 0.25 * math.sin(math.pi * t) for t in np.linspace(0, 1, n + 1)]
    c.path_beam(path, w, h or w, m, w * 0.14, up=out)


def stones(c, place, width, height, size=(0.62, 0.36), m=(ROCK, WARM), bulge=0.08, gap=0.04, seed=0, depth=0.07, keep=None, dark=0.0, scale=2.2, wobble=0.05, big=1.55, green=0.16):
    r = random.Random(seed)
    size = (min(size[0] * big, max(width * 0.62, size[0])), size[1] * big)
    y = 0.0
    while y < height - 0.05:
        h = size[1] * r.uniform(0.78, 1.25)
        if height - y - h < size[1] * 0.5:
            h = height - y
        x = -r.uniform(0, size[0] * 0.6)
        while x < width:
            w = size[0] * r.uniform(0.7, 1.4)
            a, b = max(0.0, x), min(width, x + w)
            if width - b < size[0] * 0.35:
                b = width
            x = b if b == width else x + w
            if b - a < size[0] * 0.2:
                continue
            if keep and not keep((a + b) / 2, y + h / 2, b - a, h):
                continue
            small = min(h, b - a)
            k, e = small * r.uniform(0.24, 0.34), min(0.16, small * 0.24)
            low, high, left, right = y + gap / 2, y + h - gap / 2, a + gap / 2, b - gap / 2
            push = bulge * 1.5 * r.uniform(0.7, 1.25) + 0.02
            tilt = r.uniform(-wobble, wobble) * h * 1.6

            def ring(inset, z, cut):
                x0, x1, y0, y1 = left + inset, right - inset, low + inset, high - inset
                q = [(x0 + cut, y0), (x1 - cut, y0), (x1, y0 + cut), (x1, y1 - cut), (x1 - cut, y1), (x0 + cut, y1), (x0, y1 - cut), (x0, y0 + cut)]
                return [place(px, py + tilt * (px - left) / max(right - left, 0.1) * (0 if py < low + 0.02 else 1), z) for px, py in q]
            verts = np.array(ring(0, -depth, k) + ring(e, push, k * 0.8), float)
            faces = [tuple(range(8, 16))] + [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
            pick = m[0] if r.random() < 0.62 else m[1]
            if green and y + h / 2 < 0.9 and r.random() < green:
                pick = MOSS
            c.raw(verts, faces, pick, scale, dark=dark + r.uniform(0, 0.16))
        y += h


def backing(c, place, width, height, m=ROCK, cols=6, rows=3, depth=-0.045, dark=0.6, keep=None):
    g = [[place(width * j / cols, height * i / rows, depth) for j in range(cols + 1)] for i in range(rows + 1)]
    cells = [[keep(width * (j + 0.5) / cols, height * (i + 0.5) / rows, 0, 0) for j in range(cols)] for i in range(rows)] if keep else None
    c.sheet(g, ROCK if m == MOSS else m, dark=np.full((rows + 1, cols + 1), dark), keep=cells)


def lantern(c, top, size=1.0, bulb='bulb_warm', frame=IRON, roof=TIMBER, sides=8, chain=0.0, cage=False):
    x, y, z = top
    s = size * 1.35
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


def orb(c, at, r, m, sides=6):
    x, y, z = at
    c.lathe([(0, -r), (r * 0.94, -r * 0.45), (r * 0.94, r * 0.45), (0, r)], m, sides, (x, y, z))


def plaque(c, w, h, m, thick=0.16, cut=0.22, origin=(0, 0, 0), sway=0.0):
    x, y = w / 2, h / 2
    k = min(cut, x * 0.6, y * 0.6)
    ring = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for i in range(4):
            t = math.pi / 2 * (a + i / 3)
            ring.append((sx * (x - k) + math.cos(t) * k, sy * (y - k) + math.sin(t) * k + sway * math.sin((sx * (x - k)) / x * 1.6)))
    c.slab(ring, thick, m, 0.04, origin=origin)


def cairn(c, at, sizes=(0.42, 0.33, 0.25, 0.17), m=WARM, sub=1, snow=False):
    x, y, z = at
    r = c.rng
    for i, s in enumerate(sizes):
        flat = 0.48 if i else 0.55
        c.boulder(s, m if i % 2 == 0 else ROCK, 2 if s > 0.3 and sub > 1 else 1, (1.05, flat, 0.95), 0.2, (x + r.uniform(-0.05, 0.05), y + s * flat, z + r.uniform(-0.05, 0.05)), scale=2.0)
        y += s * flat * 1.72
    if snow:
        cap(c, (x, y - 0.03, z), sizes[-1] * 1.7, sizes[-1] * 1.7, 0.08)


def paver(c, corners, m, thick=0.2, dark=0.0, cut=0.24):
    q = [np.asarray(p, float) for p in corners]
    n = len(q)
    mid = sum(q) / n
    if sum(np.cross(q[i] - mid, q[(i + 1) % n] - mid)[1] for i in range(n)) < 0:
        q = q[::-1]
    ring = []
    for i in range(n):
        p, a, b = q[i], q[i - 1], q[(i + 1) % n]
        ring += [p + (a - p) * cut, p + (b - p) * cut]
    k = len(ring)
    top = [mid + (p - mid) * 0.9 + (0, 0.015, 0) for p in ring]
    low = [p - (0, thick, 0) for p in ring]
    faces = [tuple(range(k))] + [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)]
    c.raw(np.array(top + low), faces, m, 1.8, dark=dark)
