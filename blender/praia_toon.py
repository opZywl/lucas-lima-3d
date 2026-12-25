from praia_boards import *

INKED_TEXT = '#2b2440'
GOLD, SNOWY = 'planks_yellow', 'planks_white'


def panel(c, outline, m, basis=None, origin=(0, 0, 0), dark=0.0, shift=None):
    pts = np.asarray(outline, float)
    b, o = np.eye(3) if basis is None else np.asarray(basis, float), np.asarray(origin, float)
    faces = []
    for tri in tessellate_polygon([[Vector((p[0], p[1], 0)) for p in pts]]):
        p, q, r = (pts[i] for i in tri)
        cross = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
        if abs(cross) > 1e-9:
            faces.append(tuple(tri) if cross > 0 else tuple(reversed(tri)))
    du, dv = shift or (c.rng.random() * 3, c.rng.random() * 3)
    c.emit([o + b[:, 0] * x + b[:, 1] * y for x, y in pts], faces, [[(pts[i][0] + du, pts[i][1] + dv) for i in f] for f in faces], m, dark)


def rounded_box(w, h, r, n=3):
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (r - w / 2, h / 2 - r, 90), (r - w / 2, r - h / 2, 180), (w / 2 - r, r - h / 2, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            out.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return out


def ball(c, at, r, m, sides=10, squash=1.0, rows=6, dark=0.0):
    c.lathe([(r * math.sin(math.pi * i / rows), -r * squash * math.cos(math.pi * i / rows)) for i in range(rows + 1)], m, sides, at, dark=dark)


def plaque(b, c, body, at, yaw, w, h, size, frame='planks_red', face='matte_white', ink=INKED_TEXT, wide=None):
    at = np.asarray(at, float)
    with c.at(tuple(at), yaw=yaw + math.pi):
        c.slab(rounded_box(w + 0.26, h + 0.26, min(0.3, h * 0.4)), 0.18, frame, 0.045, dark=-0.5)
        c.slab(rounded_box(w, h, min(0.22, h * 0.36)), 0.07, face, 0.02, None, (0, 0, 0.1), back=False, dark=-0.8)
    p = at + rotation(yaw + math.pi) @ np.array([0, 0, 0.145])
    b.text(body, tuple(p), yaw, size, ink, width=wide or w * 0.94)


def deckle(b, c, x0, x1, z0, z1, y, rim=TIMBER, board=0.46, m=PALE, legs=True, low=0.0):
    r = c.rng
    n = max(2, round((z1 - z0) / board))
    for i in range(n):
        z = z0 + (z1 - z0) * (i + 0.5) / n
        slim(c, (x0, y, z), (x1, y, z), (0, 0, 1), (z1 - z0) / n - 0.022, m, dark=r.uniform(0, 0.24))
    for z in (z0 - 0.04, z1 + 0.04):
        c.beam((x0 - 0.16, y - 0.16, z), (x1 + 0.16, y - 0.16, z), 0.26, 0.36, rim, 0.07)
    for x in (x0 - 0.03, x1 + 0.03):
        c.beam((x, y - 0.165, z0), (x, y - 0.165, z1), 0.24, 0.35, rim, 0.07, ends=False)
    if legs:
        nx, nz = max(2, round((x1 - x0) / 4.2) + 1), max(2, round((z1 - z0) / 4.2) + 1)
        for i in range(nx):
            for j in range(nz):
                if 0 < i < nx - 1 and 0 < j < nz - 1:
                    continue
                px, pz = x0 + 0.3 + (x1 - x0 - 0.6) * i / (nx - 1), z0 + 0.3 + (z1 - z0 - 0.6) * j / (nz - 1)
                g = b.ground(px, pz)
                if y - g > 0.4:
                    c.log((px, g - 0.5, pz), (px, y - 0.2, pz), 0.24, 0.2, TIMBER, 8, 1)
    b.collider('box', ((x0 + x1) / 2, y - 0.2, (z0 + z1) / 2), half=((x1 - x0) / 2 + 0.1, 0.2, (z1 - z0) / 2 + 0.1), surface='wood')


def gangway(b, c, x, z0, y0, z1, y1, half=1.8, rim=TIMBER, m=PALE):
    l = math.hypot(z1 - z0, y1 - y0)
    d = np.array([0, y1 - y0, z1 - z0]) / l
    n = max(1, round(l / 0.44))
    for i in range(n):
        p = np.array([x, y0, z0]) + d * l * (i + 0.5) / n
        slim(c, p - (half, 0, 0), p + (half, 0, 0), d, l / n - 0.03, m, dark=c.rng.uniform(0, 0.24))
    for s in (-1, 1):
        o = np.array([x + s * half, y0 - 0.1, z0])
        c.beam(o, o + d * l, 0.2, 0.3, rim, 0.06)
    up = np.array([0, d[2], -d[1]])
    b.collider('box', tuple(np.array([x, (y0 + y1) / 2, (z0 + z1) / 2]) - up * 0.12), half=(half, 0.12, l / 2 + 0.05), yaw=0.0, pitch=-math.asin(d[1]), surface='wood')


def pillar(c, a, b_, r=0.21, tone='planks_red', bands=((0.12, 0.3),), rope=0.82, m=TIMBER):
    a, b_ = np.asarray(a, float), np.asarray(b_, float)
    at = lambda t: a + (b_ - a) * t
    rad = lambda t: r * (1.14 - 0.3 * t)
    c.tube([a, at(0.5), b_], lambda t: rad(t), m, 8, caps=True)
    for t0, t1 in bands:
        c.tube([at(t0), at(t1)], lambda t: rad(t0) * 1.1, tone, 8, dark=-0.35)
        for q in (t0, t1):
            e = 0.05 / max(0.4, float(np.linalg.norm(b_ - a)))
            c.tube([at(q - e * 1.2), at(q - e), at(q + e), at(q + e * 1.2)], lambda t, q=q: rad(q) * (1.18 if 0.1 < t < 0.9 else 1.02), SNOWY, 8, dark=-0.35)
    if rope:
        e = 0.12 / max(0.4, float(np.linalg.norm(b_ - a)))
        c.tube([at(rope - e), at(rope - e * 0.5), at(rope), at(rope + e * 0.5), at(rope + e)], lambda t: rad(rope) * (1.05 if min(t, 1 - t) < 0.1 or 0.4 < t < 0.6 else 1.3), ROPE, 8, skew=0.8)


def scallops(c, a, b_, drop, m, n=9, basis=None, dark=-0.6, straight=0.35):
    a, b_ = np.asarray(a, float), np.asarray(b_, float)
    l = float(np.linalg.norm(b_ - a))
    x = (b_ - a) / l
    b = np.stack([x, (0, 1, 0), np.cross(x, (0, 1, 0))], 1) if basis is None else basis
    w = l / n
    for i in range(n):
        pts = [(w * i, 0), (w * i, -drop * straight), (w * (i + 0.17), -drop * 0.84), (w * (i + 0.5), -drop), (w * (i + 0.83), -drop * 0.84), (w * (i + 1), -drop * straight), (w * (i + 1), 0)]
        panel(c, pts, m if isinstance(m, str) else m[i % len(m)], b, a, dark)


def counter(c, w, d, m, h=1.02, trim=SNOWY, top=PLAIN, wave=None, back=True):
    for yaw, ox, oz, l in ((0, 0, d / 2, w), (math.pi, 0, -d / 2, w), (math.pi / 2, w / 2, 0, d), (-math.pi / 2, -w / 2, 0, d)):
        if yaw == math.pi and not back:
            continue
        r = rotation(yaw)
        o = np.array([ox, 0, oz], float)
        panel(c, [(-l / 2, 0), (l / 2, 0), (l / 2, h), (-l / 2, h)], m, r, o, dark=-0.62)
        n, x = r[:, 2], r[:, 0]
        c.beam(o - x * l / 2 + n * 0.05 + (0, 0.1, 0), o + x * l / 2 + n * 0.05 + (0, 0.1, 0), 0.16, 0.24, trim, 0.05, dark=-0.4)
        if wave:
            scallops(c, o - x * l / 2 + n * 0.035 + (0, h, 0), o + x * l / 2 + n * 0.035 + (0, h, 0), 0.32, wave, max(3, round(l / 0.42)), r)
    for sx in (-1, 1):
        for sz in (-1, 1) if back else (1,):
            carve(c, (sx * w / 2, 0, sz * d / 2), [(-0.1, 0.32), (h, 0.28)], TIMBER, 0.26)
    for z in (d / 2, -d / 2):
        s = 1 if z > 0 else -1
        c.beam((-w / 2 - 0.34, h + 0.07, z + s * 0.1), (w / 2 + 0.34, h + 0.07, z + s * 0.1), 0.62, 0.18, top, 0.055, dark=-0.3)
    for s in (-1, 1):
        c.beam((s * (w / 2 + 0.06), h + 0.06, -d / 2), (s * (w / 2 + 0.06), h + 0.06, d / 2), 0.52, 0.17, top, 0.05, ends=False)


def jar(c, at, r=0.1, h=0.34, m='paint_red', lid='matte_white', dark=-0.45):
    x, y, z = at
    c.lathe([(r * 0.8, y), (r, y + h * 0.16), (r, y + h * 0.62), (r * 0.66, y + h * 0.78)], m, 8, (x, 0, z), dark=dark)
    c.lathe([(r * 0.78, y + h * 0.76), (r * 0.78, y + h * 0.96), (0.0, y + h)], lid, 7, (x, 0, z), dark=dark)


def bottle(c, at, r=0.09, h=0.46, m='paint_green', cap='paint_yellow', dark=-0.45):
    x, y, z = at
    c.lathe([(r * 0.9, y), (r, y + h * 0.1), (r, y + h * 0.5), (r * 0.4, y + h * 0.72), (r * 0.4, y + h * 0.92)], m, 8, (x, 0, z), dark=dark)
    c.lathe([(r * 0.52, y + h * 0.9), (r * 0.52, y + h), (0.0, y + h)], cap, 6, (x, 0, z), dark=dark)


def shelf(c, w, levels, z=0.0, seed=0, per=6, post_=2.4):
    r = random.Random(seed)
    for s in (-1, 1):
        c.beam((s * w / 2, 0, z), (s * w / 2, post_, z), 0.16, 0.16, TIMBER, 0.03, up=(0, 0, 1))
    tones = ['paint_red', 'paint_green', 'paint_yellow', 'paint_blue', 'matte_white', 'terracotta']
    for k, y in enumerate(levels):
        c.beam((-w / 2 - 0.12, y, z), (w / 2 + 0.12, y, z), 0.36, 0.09, SNOWY, 0.025, dark=-0.4)
        for i in range(per):
            x = -w / 2 + 0.34 + (w - 0.68) * i / (per - 1) + r.uniform(-0.05, 0.05)
            m = tones[(i * 2 + k * 3 + seed) % 5]
            (jar if (i + k) % 3 == 0 else bottle)(c, (x, y + 0.045, z), r.uniform(0.09, 0.115), r.uniform(0.34, 0.5), m)


def drink(c, at, m='paint_yellow', h=0.34):
    x, y, z = at
    c.lathe([(0.075, y), (0.115, y + h), (0.1, y + h), (0.095, y + h * 0.82), (0.0, y + h * 0.82)], m, 8, (x, 0, z), dark=-0.45)
    c.lathe([(0.118, y + h * 0.8), (0.126, y + h * 1.02), (0.1, y + h * 1.02)], 'matte_white', 8, (x, 0, z), dark=-0.45)
    c.tube([(x - 0.02, y + h * 0.7, z), (x + 0.07, y + h * 1.75, z + 0.03)], 0.02, 'paint_red', 5, dark=-0.4)


def awning(c, w, reach, high, low, n=8, mats=('cloth_red', CREAM), drop=0.36):
    ts = (0.0, 0.34, 0.68, 1.0)
    bend = lambda t: high + (low - high) * t + 0.14 * math.sin(math.pi * t)
    for i in range(n):
        x0, x1 = -w / 2 + w * i / n, -w / 2 + w * (i + 1) / n
        m = mats[i % len(mats)]
        g = np.array([[(x, bend(t), reach * t) for x in (x0, x1)] for t in ts])
        c.sheet(g, m, flip=True)
        c.sheet(g - (0, 0.03, 0), m, dark=np.full((4, 2), -0.6))
        k = x1 - x0
        tongue = [(0, 0), (0, -drop * 0.45), (k * 0.16, -drop * 0.85), (k * 0.5, -drop), (k * 0.84, -drop * 0.85), (k, -drop * 0.45), (k, 0)]
        panel(c, tongue, m, None, (x0, low, reach + 0.012), -0.6)
        panel(c, [(-x, y) for x, y in tongue], m, rotation(math.pi), (x0, low, reach - 0.012), -0.4)


def hat(c, at, radius, base, top, half=0.0, half_top=None, layers=3, n=36, tip=0.36, thick=0.34, saddle=0.0, crown=0.18, flare=0.34, steep=1.7, corner=2.2, wide=1.0, m=STRAW, seed=0, ridge=0.0, horns=0.0):
    x0, y0, z0 = at
    half_top = half if half_top is None else half_top

    def ring(t, lift=0.0):
        r = radius * (crown + (1 - crown) * t)
        h = half_top + (half - half_top) * t
        y = base + (top - base) * slope_of(t, flare, steep)
        return np.array([(x0 + x, y0 + y + lift + saddle * (x / (h + r)) ** 2 * (1 - 0.45 * t), z0 + z) for x, z in pod(h, r, corner, wide, n)])
    for i in range(layers):
        t0, t1 = i / layers, (i + 1) / layers
        upper, lower = ring(max(0.0, t0 - 0.07), -0.04), ring(min(1.0, t1 + 0.05))
        straw(c, upper, lower, thick, m, tip * (0.7 + 0.3 * t1), 0.13, True, seed=seed * 17 + i, teeth=True)
    g = np.array([np.concatenate([r, r[:1]]) for r in (ring(1.0, -0.2), ring(0.45, -0.24), ring(0.0, -0.2))])
    c.sheet(g, m, dark=np.repeat(np.array([[0.2], [0.4], [0.6]]), n + 1, 1))
    if ridge:
        w = half_top + radius * crown * 0.8
        crest = [(x0 + x, y0 + top + 0.08 + saddle * (x / (half_top + radius * crown)) ** 2, z0) for x in np.linspace(-w, w, 7)]
        c.path_beam(crest, ridge, ridge * 0.72, m, ridge * 0.24)
        for i in (1, 3, 5):
            c.lashing(crest[i], (1, 0, 0), ridge, ridge * 0.72, 4, 0.05)
        if horns:
            for s, p in ((-1, crest[0]), (1, crest[-1])):
                horn(c, p, (s, 0.05, 0), (0, 1, 0), horns, 0.36, 0.34, TIMBER, 420, 13)


def leaf(c, base, out, l, w, m='paint_green', bend=0.6, up=(0, 1, 0), n=4, dark=0.0):
    base, out, up = np.asarray(base, float), unit(out), np.asarray(up, float)
    side = unit(np.cross(out, up)) if abs(out @ up) < 0.98 else np.array([1.0, 0, 0])
    left, mid, right = [], [], []
    for i in range(n + 1):
        t = i / n
        p = base + out * l * t - up * bend * l * t * t
        k = w * math.sin(math.pi * min(1.0, 0.16 + t * 0.84)) ** 0.8
        left.append(p - side * k)
        mid.append(p + up * k * 0.32)
        right.append(p + side * k)
    g = np.array([left, mid, right])
    c.sheet(g, m, flip=False, dark=np.full((3, n + 1), dark))
    c.sheet(g - up * 0.012, m, flip=True, dark=np.full((3, n + 1), 0.25))


def giant_coco(c, r=1.1):
    c.lathe([(0.0, -0.98 * r), (0.52 * r, -0.86 * r), (0.87 * r, -0.5 * r), (r, 0.0), (0.92 * r, 0.42 * r), (0.76 * r, 0.66 * r)], 'paint_green', 14, dark=-0.35)
    c.lathe([(0.74 * r, 0.62 * r), (0.82 * r, 0.74 * r), (0.76 * r, 0.82 * r), (0.62 * r, 0.8 * r), (0.56 * r, 0.62 * r), (0.0, 0.6 * r)], 'matte_white', 14, dark=-0.6)
    path = [np.array([0.2, 0.5, 0.0]), np.array([0.5, 1.75, 0.0]), np.array([1.0, 1.9, 0.0])]
    path = resample([p * r for p in path], 0.3 * r)
    for i in range(len(path) - 1):
        c.tube([path[i], path[i + 1]], 0.085 * r, 'cloth_red' if i % 2 == 0 else 'matte_white', 7, caps=i == len(path) - 2, dark=-0.35)
    with c.at((-0.42 * r, 0.6 * r, 0.12 * r), roll=0.3, pitch=0.12):
        c.log((0, 0, 0), (0, 1.35 * r, 0), 0.04 * r, 0.035 * r, PLAIN, 5)
        for i in range(8):
            a0, a1 = TAU * i / 8, TAU * (i + 1) / 8
            q = lambda a, k, y: (math.cos(a) * k * r, y * r, math.sin(a) * k * r)
            m = 'paint_yellow' if i % 2 else 'cloth_red'
            c.sheet([[q(a0, 0.02, 1.38), q(a1, 0.02, 1.38)], [q(a0, 0.42, 1.2), q(a1, 0.42, 1.2)], [q(a0, 0.74, 0.92), q(a1, 0.74, 0.92)]], m, flip=False, dark=np.full((3, 2), -0.4))
            c.sheet([[q(a0, 0.02, 1.35), q(a1, 0.02, 1.35)], [q(a0, 0.74, 0.9), q(a1, 0.74, 0.9)]], m, flip=True, dark=np.full((2, 2), -0.5))


def giant_pineapple(c, r=0.82, h=1.9):
    rows, cols = 7, 9
    prof = lambda t: r * (0.62 + 0.38 * math.sin(math.pi * (0.08 + 0.8 * t))) * (1 - 0.12 * t)
    spot = lambda i, j, k=1.0: np.array([math.cos(TAU * (j + 0.5 * (i % 2)) / cols) * prof(i / rows) * k, h * i / rows, math.sin(TAU * (j + 0.5 * (i % 2)) / cols) * prof(i / rows) * k])
    for i in range(rows - 1):
        for j in range(cols):
            e = i % 2
            low, high = spot(i, j), spot(i + 2, j) if i + 2 <= rows else spot(i + 1, j)
            left, right = spot(i + 1, j - 1 + e), spot(i + 1, j + e)
            mid = (low + high + left + right) / 4
            mid = mid * (1.0, 0, 1.0) * 1.13 + (0, mid[1] + 0.03, 0)
            c.raw([low, left, high, right, mid], [(4, 0, 1), (4, 1, 2), (4, 2, 3), (4, 3, 0)], 'paint_yellow' if (i + j) % 2 else 'planks_yellow', dark=[0.3, 0.3, 0.3, 0.3, -0.75])
    c.lathe([(prof(0) * 0.98, 0.02), (prof(0) * 0.5, -0.08), (0.0, -0.1)], 'paint_yellow', 9)
    c.lathe([(prof(1) * 1.02, h * 0.95), (prof(1) * 0.5, h * 1.04), (0.0, h * 1.05)], 'paint_green', 9)
    for tier, (count, lift, l, bend, w) in enumerate(((8, 0.25, 0.9, 0.75, 0.19), (7, 0.9, 1.15, 0.5, 0.18), (5, 2.2, 1.2, 0.2, 0.15))):
        for k in range(count):
            a = TAU * (k + 0.5 * tier) / count
            leaf(c, (math.cos(a) * 0.2, h * 1.0, math.sin(a) * 0.2), (math.cos(a), lift, math.sin(a)), l * r * 1.25, w * r * 1.2, 'paint_green' if (k + tier) % 2 else 'hedge', bend, n=3, dark=-0.35)


def giant_cup(c, r=0.95):
    c.lathe([(0.52 * r, 0.1 * r), (0.8 * r, 0.3 * r), (0.98 * r, 0.8 * r), (1.06 * r, 1.25 * r), (0.96 * r, 1.27 * r), (0.9 * r, 1.05 * r)], 'matte_white', 16, dark=-0.6)
    c.lathe([(0.955 * r, 0.62 * r), (1.0 * r, 0.64 * r), (1.045 * r, 0.9 * r), (1.02 * r, 0.93 * r)], 'paint_red', 16, dark=-0.4)
    c.lathe([(0.93 * r, 1.08 * r), (0.0, 1.1 * r)], TIMBER, 14, dark=-0.6)
    c.lathe([(0.0, 0.0), (0.7 * r, 0.0), (1.5 * r, 0.16 * r), (1.62 * r, 0.27 * r), (1.5 * r, 0.27 * r), (0.8 * r, 0.12 * r), (0.4 * r, 0.12 * r)], 'paint_blue', 18, dark=-0.35)
    ring = [(0.88 * r + 0.62 * r * math.sin(a), 0.74 * r + 0.4 * r * math.cos(a), 0) for a in np.linspace(0.0, math.pi, 8)]
    c.tube(ring, 0.13 * r, 'matte_white', 7, dark=-0.5)


def giant_fish(c, l=3.3):
    n, k = 11, 12
    tall = lambda t: l * 0.235 * math.sin(math.pi * min(1.0, 0.09 + t * 0.95)) ** 0.75 * (1 - 0.35 * t) + 0.02
    grid = []
    for i in range(n + 1):
        t = i / n
        x = -l * 0.46 + l * 0.8 * t
        grid.append([(x, math.sin(TAU * j / k) * tall(t), math.cos(TAU * j / k) * tall(t) * 0.52) for j in range(k + 1)])
    g = np.array(grid)
    back = [j for j in range(k + 1) if j <= k // 2]
    c.sheet(g[:, back], 'cloth_red', flip=True, dark=np.full((n + 1, len(back)), -0.4))
    c.sheet(g[:, k // 2:], 'paint_yellow', flip=True, dark=np.full((n + 1, k + 1 - k // 2), -0.5))
    c.fan(g[0][:-1], 'cloth_red', -0.4)
    tail = [(l * 0.3, 0.05), (l * 0.42, 0.2 * l), (l * 0.56, 0.24 * l), (l * 0.49, 0.0), (l * 0.56, -0.24 * l), (l * 0.42, -0.2 * l), (l * 0.3, -0.05)]
    c.slab(tail, 0.14, 'paint_yellow', 0.04, dark=-0.4)
    c.slab([(-l * 0.16, l * 0.17), (l * 0.0, l * 0.31), (l * 0.17, l * 0.27), (l * 0.2, l * 0.1)], 0.13, 'paint_yellow', 0.04, dark=-0.4)
    c.slab([(-l * 0.04, -l * 0.17), (l * 0.05, -l * 0.28), (l * 0.15, -l * 0.25), (l * 0.13, -l * 0.12)], 0.12, 'paint_yellow', 0.035, dark=-0.4)
    for s in (-1, 1):
        disc(c, (-l * 0.3, l * 0.06, s * l * 0.098), (-0.25 * s * 0, 0.12, s), l * 0.052, 'matte_white', 12, 0.06)
        disc(c, (-l * 0.305, l * 0.063, s * l * 0.112), (0, 0.12, s), l * 0.028, 'matte_black', 10, 0.05)
        with c.at((-l * 0.06, -l * 0.02, s * l * 0.115), yaw=0.5 if s > 0 else math.pi - 0.5):
            c.slab([(0, 0.05), (l * 0.17, 0.12), (l * 0.2, -0.02), (l * 0.13, -0.14), (0, -0.05)], 0.07, 'paint_yellow', 0.02, dark=-0.3)
        for i in range(3):
            x = l * (0.02 + 0.09 * i)
            c.tube([(x, l * 0.13, s * l * 0.075), (x + 0.03, l * 0.03, s * l * 0.118), (x, -l * 0.07, s * l * 0.1)], 0.028, TIMBER, 4)
    c.log((-l * 0.8, 0, 0), (l * 0.8, 0, 0), 0.07, 0.07, PLAIN, 7, 1, 0.0)


def giant_cone(c, r=0.5):
    c.lathe([(0.0, 0.0), (0.2 * r, 0.12 * r), (0.98 * r, 2.3 * r), (1.08 * r, 2.5 * r), (0.9 * r, 2.52 * r)], PLAIN, 12, dark=-0.4)
    for y in (0.75, 1.35, 1.95):
        k = 0.2 + (0.78) * (y - 0.12) / 2.18
        ring = [(math.cos(a) * r * (k + 0.03), y * r, math.sin(a) * r * (k + 0.03)) for a in np.linspace(0, TAU, 13)[:-1]]
        c.tube(ring, 0.045 * r, BRIGHT, 4, closed=True, dark=-0.3)
    for x, y, z, q, m in ((-0.42, 2.95, 0.1, 0.82, 'matte_white'), (0.46, 3.0, -0.05, 0.8, 'terracotta'), (0.0, 3.9, 0.05, 0.78, 'paint_yellow')):
        ball(c, (x * r, y * r, z * r), q * r, m, 11, 0.92, 6, -0.45)
    ball(c, (0.05 * r, 4.78 * r, 0.05 * r), 0.24 * r, 'paint_red', 8, 1.0, 5, -0.4)


def shell(c, half, rise, base, long, m, courses=5, saddle=0.2, flare=0.24, steep=1.55, lift=0.075, under=PALE, alt=None):
    zs = np.linspace(-long / 2, long / 2, 5)
    height = lambda t, z: base + rise * slope_of(t, flare, steep) + saddle * (2 * z / long) ** 2
    for side in (-1, 1):
        for i in range(courses):
            t0, t1 = i / courses, min(1.0, (i + 1) / courses + 0.05)
            tone = alt if alt and i % 2 else m
            w = math.hypot(half * (t1 - t0), height(t0, 0) - height(t1, 0))
            uv = c.grain(tone, min(w, 0.6))
            jig = [c.rng.uniform(-0.02, 0.02) for _ in zs]
            up = [(side * half * t0, height(t0, z) + 0.01, z) for z in zs]
            low = [(side * (half * t1 + j), height(t1, z) + lift, z) for z, j in zip(zs, jig)]
            drip = [(x - side * 0.02, y - lift - 0.03, z) for x, y, z in low]
            shade = c.rng.uniform(0, 0.2)
            c.sheet([up, low], tone, uv=[[uv(z, 0) for z in zs], [uv(z, min(w, 0.6)) for z in zs]], flip=side < 0, dark=np.full((2, 5), shade))
            c.sheet([low, drip], tone, uv=[[uv(z, 0) for z in zs], [uv(z, lift) for z in zs]], flip=side < 0, dark=np.full((2, 5), shade + 0.12))
        ts = (0.0, 0.5, 1.0)
        c.sheet([[(side * half * t, height(t, z) - 0.05, z) for z in zs] for t in ts], under, uv=[[(z, t * rise) for z in zs] for t in ts], flip=side > 0, dark=np.array([[0.5] * 5, [0.35] * 5, [0.1] * 5]))
    return height


def barge(c, half, height, z, thick=0.1, wide=0.24, m=TIMBER, reach=0.26, curl_=0.21):
    for side in (-1, 1):
        path = [np.array([side * half * t, height(t, z) + 0.04, z]) for t in (1.0, 0.72, 0.42, 0.18, 0.0)]
        path.insert(0, path[0] + unit(path[0] - path[1]) * 0.24 + (0, 0.07, 0))
        d = unit(path[-1] - path[-2])
        turn = math.atan2(d[1], d[0])
        p = path[-1] + d * reach
        path.append(p)
        for k in range(7):
            turn += side * 0.66
            p = p + np.array([math.cos(turn), math.sin(turn), 0]) * curl_ * 0.86 ** k
            path.append(p)
        c.path_beam([q + (0, 0, side * thick * 0.52) for q in path], wide, thick, m, 0.0, up=(0, 0, 1), width_at=lambda t: (0.85 + 0.3 * math.sin(math.pi * min(1.0, t * 1.6)) if t < 0.5 else 1.1 - 1.5 * (t - 0.5), 1.0))
