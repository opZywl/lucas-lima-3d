from praia_roof import *


def crate(c, s=0.9, m=PALE, trim=TIMBER, seed=0, lid=True, mark=None):
    r = random.Random(seed)
    h, t = s / 2, s * 0.085
    for axis in range(3):
        for sign in (-1, 1):
            if axis == 1 and sign > 0 and not lid:
                continue
            n = np.zeros(3)
            n[axis] = sign
            up = np.array([0, 1.0, 0]) if axis != 1 else np.array([0, 0, 1.0])
            side = np.cross(up, n)
            b = np.stack([side, up, n], 1)
            k = 3
            for i in range(k):
                a0, a1 = -h * 0.95 + i * s * 0.95 / k + 0.008, -h * 0.95 + (i + 1) * s * 0.95 / k - 0.008
                q = [b @ np.array([x, y, h - t * 0.45]) + (0, h, 0) for x, y in ((-h * 0.95, a0), (h * 0.95, a0), (h * 0.95, a1), (-h * 0.95, a1))]
                uv = c.grain(m, s / k)
                c.emit(q, [(0, 1, 2, 3)], [[uv(0, 0), uv(s, 0), uv(s, s / k), uv(0, s / k)]], m, r.uniform(0, 0.25))
    for x in (-1, 1):
        for z in (-1, 1):
            c.beam((x * (h - t / 2), 0, z * (h - t / 2)), (x * (h - t / 2), s, z * (h - t / 2)), t, t, trim, t * 0.18, up=(0, 0, 1), ends=False)
        for y in (t / 2, s - t / 2):
            c.beam((x * (h - t / 2), y, -h), (x * (h - t / 2), y, h), t * 1.04, t * 1.04, trim, t * 0.18)
            c.beam((-h + t, y, x * (h - t / 2)), (h - t, y, x * (h - t / 2)), t * 1.04, t * 1.04, trim, t * 0.18, ends=False)
    if mark:
        for sign in (-1, 1):
            c.beam((-h + t, t, sign * (h - t * 0.3)), (h - t, s - t, sign * (h - t * 0.3)), t * 0.9, t * 0.5, mark, 0.0, up=(0, 0, 1), ends=False)


def barrel(c, r=0.36, h=0.92, m=BRIGHT, band=IRON, sides=12, lid=TIMBER, open_=False):
    prof = [(r * 0.84, 0.0), (r * 0.95, h * 0.2), (r, h * 0.5), (r * 0.95, h * 0.8), (r * 0.84, h)]
    rings = [[(q * math.cos(-TAU * j / sides), y, q * math.sin(-TAU * j / sides)) for j in range(sides)] for q, y in prof]
    c.rings(rings, m, caps=(True, False), faces_per_side=[[j, j + 1] for j in range(0, sides, 2)], cap_m=lid)
    inner = [(prof[-1][0] * 0.9 * math.cos(-TAU * j / sides), h - 0.035, prof[-1][0] * 0.9 * math.sin(-TAU * j / sides)) for j in range(sides)]
    c.rings([rings[-1], [(x * 0.9, y, z * 0.9) for x, y, z in rings[-1]], inner], m, caps=(False, not open_), cap_m=lid)
    for q, y in ((0.9, h * 0.1), (0.985, h * 0.3), (0.985, h * 0.7), (0.9, h * 0.9)):
        k = r * q + 0.012
        w = h * 0.045
        c.rings([[(e * math.cos(-TAU * j / sides), y + d, e * math.sin(-TAU * j / sides)) for j in range(sides)] for e, d in ((k * 0.985, -w), (k * 1.012, -w * 0.6), (k * 1.012, w * 0.6), (k * 0.985, w))], band, caps=(False, False), faces_per_side=[list(range(sides))])


def tyre(c, r=0.42, w=0.26, m='rubber', sides=20):
    prof = [(0.58, -0.5), (0.8, -0.56), (0.95, -0.42), (1.0, -0.2), (1.0, 0.2), (0.95, 0.42), (0.8, 0.56), (0.58, 0.5), (0.56, 0.0), (0.58, -0.5)]
    rings = []
    for q, y in prof:
        rings.append([(q * r * (0.965 if j % 2 and abs(y) < 0.45 and q > 0.9 else 1) * math.cos(-TAU * j / sides), y * w + w * 0.56, q * r * (0.965 if j % 2 and abs(y) < 0.45 and q > 0.9 else 1) * math.sin(-TAU * j / sides)) for j in range(sides)])
    c.rings(rings, m, caps=(False, False), faces_per_side=[list(range(sides))])


BOARD_ARTS = {
    'onda': dict(bands=[(0.30, 'matte_white'), (0.345, 'paint_blue'), (0.40, 'matte_white'), (0.445, 'matte_black'), (1.0, 'matte_white')], warp=lambda v: 0.045 * math.sin(v * 3.4 + 0.6)),
    'noite': dict(bands=[(0.22, 'matte_black'), (0.25, 'matte_white'), (0.62, 'matte_black'), (0.65, 'matte_white'), (0.68, 'matte_black'), (0.71, 'matte_white'), (1.0, 'matte_black')], warp=lambda v: 0.07 * abs(v)),
    'coral': dict(bands=[(0.26, 'paint_red'), (0.31, 'matte_white'), (0.36, 'paint_red'), (1.0, 'matte_white')], warp=lambda v: 0.10 * v),
    'sol': dict(bands=[(0.18, 'matte_black'), (0.52, 'paint_yellow'), (0.56, 'matte_white'), (1.0, 'paint_yellow')], warp=lambda v: -0.05 * (1 - v * v)),
    'mar': dict(bands=[(0.42, 'paint_blue'), (0.47, 'matte_white'), (0.52, 'paint_blue'), (0.57, 'matte_white'), (1.0, 'matte_black')], warp=lambda v: 0.05 * math.sin(v * 4.6)),
    'mata': dict(bands=[(0.16, 'matte_white'), (0.2, 'paint_green'), (0.24, 'matte_white'), (0.28, 'paint_green'), (0.8, 'matte_white'), (1.0, 'paint_green')], warp=lambda v: -0.06 * abs(v)),
    'cera': dict(bands=[(0.12, 'matte_white'), (0.155, 'matte_black'), (0.86, 'matte_white'), (0.9, 'matte_black'), (1.0, 'matte_white')], warp=lambda v: 0.0),
}


def outline(u):
    return max(0.012, math.sin(math.pi * min(1.0, 0.075 + 0.925 * u) ** 0.8)) ** 0.52


def surfboard(c, length=2.4, width=0.56, thick=0.075, art='onda', cols=8, step=0.2, rocker=0.05, back='matte_white', stringer=None, fins=True, rail=None, y=0.0):
    spec = BOARD_ARTS[art] if isinstance(art, str) else art
    warp = spec['warp']
    stops, mats, low = [0.0], [], 0.0
    for end, m in spec['bands']:
        k = max(1, int(round((end - low) * length / step)))
        for i in range(k):
            stops.append(low + (end - low) * (i + 1) / k)
            mats.append(m)
        low = end
    tail = [0.0, 0.03]
    stops = tail + [s for s in stops if 0.05 < s < 0.93] + [0.955, 0.985, 1.0]

    def pick(u):
        for end, m in spec['bands']:
            if u <= end:
                return m
        return spec['bands'][-1][1]
    verts = []
    n = len(stops)
    for u in stops:
        fade = math.sin(math.pi * min(1, max(0, u))) ** 0.6 if 0 < u < 1 else 0
        front, rear = [], []
        for j in range(cols + 1):
            v = -math.cos(math.pi * j / cols)
            v = v * 0.5 + (2 * j / cols - 1) * 0.5
            t = min(1.0, max(0.0, u + warp(v) * fade))
            w = width / 2 * outline(t)
            z = rocker * length * (max(0.0, t - 0.42) / 0.58) ** 2.2 + 0.3 * rocker * length * (max(0.0, 0.3 - t) / 0.3) ** 2
            d = thick / 2 * math.sqrt(max(0.0, 1 - abs(v) ** 3.2)) * (0.35 + 0.65 * math.sin(math.pi * min(1, 0.12 + 0.88 * t) ** 0.9) ** 0.5)
            front.append((v * w, y + t * length, z + d))
            rear.append((v * w, y + t * length, z - d * 0.85))
        verts += front + rear[1:-1][::-1]
    k = cols * 2
    faces, by = [], {}
    for i in range(n - 1):
        mid = (stops[i] + stops[i + 1]) / 2
        m = pick(mid)
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            q = (a, b, b + k, a + k)
            on = j < cols
            name = m if on else back
            if on and stringer and abs(j + 0.5 - cols / 2) < 0.6:
                name = stringer
            if rail and (j in (0, cols - 1) or not on and j in (cols, k - 1)):
                name = rail
            by.setdefault(name, []).append(q)
    by.setdefault(pick(0), []).append(tuple(range(k))[::-1])
    for m, fs in by.items():
        used = sorted({i for f in fs for i in f})
        index = {v: i for i, v in enumerate(used)}
        c.raw([verts[i] for i in used], [tuple(index[i] for i in f) for f in fs], m, 1.0, shift=(0, 0))
    if fins:
        for x, h in ((0.0, 0.17), (-0.13, 0.12), (0.13, 0.12)):
            s = width / 0.56
            c.slab([(0.0, 0.0), (0.16 * s, 0.0), (0.06 * s, -h * s), (0.0, -h * s * 0.92)], 0.014, 'matte_black', 0.004, np.array([[0, 0, 1.0], [1.0, 0, 0], [0, 1.0, 0]]), (x * s, y + 0.18 * s, -thick * 0.2))


def stool(c, m=TIMBER, top=PLAIN, h=0.74):
    c.lathe([(0.17, h - 0.07), (0.2, h - 0.05), (0.2, h - 0.01), (0.17, h)], top, 10)
    for i in range(3):
        a = TAU * i / 3 + 0.4
        c.log((math.cos(a) * 0.21, 0, math.sin(a) * 0.21), (math.cos(a) * 0.1, h - 0.06, math.sin(a) * 0.1), 0.032, 0.028, m, 6)
    c.tube(arc((0, 0.26, 0), 0.165, 0, TAU, 9, 'xz')[:-1], 0.014, ROPE, 4, closed=True)


def bench(c, m=TIMBER, seat=PALE):
    for x in (-0.82, 0.82):
        with c.at((x, 0, 0)):
            pts = [(-0.30, 0), (0.24, 0), (0.27, 0.14), (0.20, 0.3), (0.31, 0.42), (0.30, 0.47), (-0.16, 0.47), (-0.2, 0.62), (-0.30, 0.98), (-0.40, 1.0), (-0.36, 0.72), (-0.32, 0.4), (-0.27, 0.2)]
            c.slab(pts, 0.11, m, 0.022, np.array([[0, 0, 1.0], [0, 1.0, 0], [-1.0, 0, 0]]).T @ np.eye(3))
    for i in range(3):
        z = 0.2 - i * 0.16
        c.beam((-1.12, 0.5, z), (1.12, 0.5, z), 0.145, 0.06, seat, 0.014, dark=c.rng.uniform(0, 0.12))
    for y, z in ((0.70, -0.235), (0.88, -0.29)):
        c.beam((-1.12, y, z), (1.12, y, z), 0.15, 0.05, seat, 0.014, up=(0, 0.28, 1), dark=c.rng.uniform(0, 0.12))


def parasol(c, a, b, h=2.5, r=1.45, pole=PLAIN, ribs=8, tilt=0.0):
    c.log((0, -0.3, 0), (0, h + 0.05, 0), 0.042, 0.036, pole, 7)
    c.lathe([(0.1, 0), (0.09, 0.07), (0.045, 0.1)], TIMBER, 8)
    with c.at((0, h, 0), pitch=tilt):
        top = 0.0
        drop = 0.52
        for i in range(ribs):
            a0, a1 = TAU * i / ribs, TAU * (i + 1) / ribs
            m = a if i % 2 == 0 else b
            grid = []
            for t in (0.03, 0.36, 0.7, 1.0):
                row = []
                for k in (0, 0.5, 1):
                    ang = a0 + (a1 - a0) * k
                    q = r * t * (math.cos(math.pi / ribs) / math.cos((k - 0.5) * TAU / ribs) if k in (0, 1) else 1.0)
                    y = top - drop * t ** 1.35 - (0.05 * t if k == 0.5 else 0)
                    row.append((math.cos(ang) * q, y, math.sin(ang) * q))
                grid.append(row)
            g = np.array(grid)
            c.sheet(g, m)
            c.sheet(g - (0, 0.015, 0), m, flip=True, dark=np.full(g.shape[:2], 0.35))
            hem = g[-1]
            low = hem * (1.015, 1, 1.015) - np.array([[0, 0.13, 0], [0, 0.2, 0], [0, 0.13, 0]])
            c.sheet(np.array([hem, low]), m)
            c.sheet(np.array([hem, low]) - 0.004 * hem / r, m, flip=True, dark=np.full((2, 3), 0.3))
        for i in range(ribs):
            ang = TAU * i / ribs
            c.beam((math.cos(ang) * 0.05, -0.62, math.sin(ang) * 0.05), (math.cos(ang) * r * 0.6, -drop * 0.6 ** 1.35 - 0.03, math.sin(ang) * r * 0.6), 0.02, 0.02, pole, 0.0, ends=False)
    c.lathe([(0.05, h + 0.0), (0.07, h + 0.05), (0.04, h + 0.1), (0.0, h + 0.16)], TIMBER, 7)


def palapa(c, h=2.35, r=1.6, seed=0):
    c.log((0, -0.3, 0), (0.03, h + 0.3, 0.02), 0.075, 0.06, 'bark', 8, 2, bow=0.02)
    for i, (r0, r1, y0, y1) in enumerate(((0.75, r, h - 0.02, h - 0.42), (0.38, r * 0.74, h + 0.26, h - 0.1), (0.07, r * 0.42, h + 0.62, h + 0.2))):
        n = (22, 18, 12)[i]
        up = [(math.cos(TAU * j / n) * r0, y0, math.sin(TAU * j / n) * r0) for j in range(n)]
        lo = [(math.cos(TAU * j / n) * r1, y1, math.sin(TAU * j / n) * r1) for j in range(n)]
        straw(c, up, lo, 0.12, STRAW, 0.16, 0.05, True, seed=seed + i, steps=1)
    c.lathe([(0.11, h + 0.5), (0.09, h + 0.66), (0.14, h + 0.84), (0.05, h + 0.92)], STRAW, 8)
    c.lashing((0, h + 0.66, 0), (0, 1, 0.001), 0.17, 0.17, 3, 0.022, up=(0, 0, 1))
    for i in range(6):
        a = TAU * i / 6
        c.beam((0.04 * math.cos(a), h - 0.55, 0.04 * math.sin(a)), (r * 0.72 * math.cos(a), h - 0.2, r * 0.72 * math.sin(a)), 0.035, 0.035, PLAIN, 0.0, ends=False)


def lounger(c, m=PLAIN, cushion='cloth_white', pillow='cloth_black'):
    for x in (-0.31, 0.31):
        c.beam((x, 0.27, -0.92), (x, 0.27, 0.42), 0.06, 0.08, m, 0.014)
        c.beam((x, 0.29, 0.34), (x, 0.74, 0.98), 0.055, 0.07, m, 0.014)
        for z in (-0.78, 0.26):
            c.beam((x, 0, z), (x, 0.26, z), 0.07, 0.07, m, 0.012, up=(0, 0, 1))
        c.beam((x, 0.02, 0.86), (x, 0.58, 0.74), 0.045, 0.05, m, 0.01, up=(0, 0, 1))
    for z in (-0.86, -0.3, 0.3):
        c.beam((-0.31, 0.27, z), (0.31, 0.27, z), 0.05, 0.05, m, 0.0, ends=False)
    path = [(0, 0.36, -0.95), (0, 0.365, -0.3), (0, 0.36, 0.3), (0, 0.44, 0.5), (0, 0.78, 0.98)]
    c.path_beam(path, 0.66, 0.1, cushion, 0.03)
    c.beam((-0.27, 0.80, 0.86), (0.27, 0.80, 0.86), 0.2, 0.12, pillow, 0.04, up=(0, 1, -0.7))


def towel(c, a, b, seed=0, l=1.7, w=0.82):
    r = random.Random(seed)
    k = 7
    for i in range(k):
        z0, z1 = -l / 2 + l * i / k, -l / 2 + l * (i + 1) / k
        wave = lambda x, z: 0.022 + 0.012 * math.sin(z * 7 + seed) + 0.01 * math.sin(x * 9 + seed * 2)
        g = [[(x, wave(x, z), z) for x in (-w / 2, -w / 6, w / 6, w / 2)] for z in (z0, z1)]
        c.sheet(np.array(g), a if i % 2 == 0 else b, flip=True)
    del r


def cooler(c, m='paint_red', lid='matte_white'):
    c.block((0.62, 0.34, 0.38), m, 0.035, 0.0, (0, 0.18, 0))
    c.block((0.66, 0.08, 0.42), lid, 0.03, 0.0, (0, 0.39, 0))
    c.tube([(-0.34, 0.27, 0), (-0.36, 0.46, 0), (-0.2, 0.54, 0), (0.2, 0.54, 0), (0.36, 0.46, 0), (0.34, 0.27, 0)], 0.016, lid, 5)


def bucket(c, m='paint_yellow', spade='paint_red'):
    c.lathe([(0.09, 0.0), (0.135, 0.22), (0.15, 0.225), (0.15, 0.24), (0.125, 0.24), (0.1, 0.05)], m, 10)
    c.tube(arc((0, 0.23, 0), 0.14, 0, math.pi, 7), 0.008, 'matte_white', 4)
    c.beam((0.25, 0.02, 0.1), (0.42, 0.05, 0.26), 0.03, 0.02, spade, 0.0)
    c.slab([(-0.05, 0), (0.05, 0), (0.06, 0.1), (0, 0.15), (-0.06, 0.1)], 0.012, spade, 0.003, rotation(-2.4, 1.5), (0.43, 0.045, 0.27))


def castle_tower(c, r=0.26, h=0.55, m='sand_wet', merlons=6, cone=False):
    c.lathe([(r * 1.12, 0), (r, h * 0.18), (r * 0.94, h * 0.78), (r * 1.1, h * 0.84), (r * 1.1, h)], m, 12)
    if cone:
        c.lathe([(r * 1.02, h), (r * 0.52, h + r * 1.0), (0.0, h + r * 2.1)], m, 10)
        return
    for i in range(merlons):
        a = TAU * i / merlons
        c.block((r * 0.42, h * 0.17, r * 0.3), m, 0.012, 0.006, (math.cos(a) * r * 0.92, h * 1.07, math.sin(a) * r * 0.92), rotation(-a + math.pi / 2), bottom=False)


def castle_wall(c, l=0.8, h=0.34, m='sand_wet'):
    c.beam((-l / 2, h / 2, 0), (l / 2, h / 2, 0), 0.2, h, m, 0.03, taper=0.98)
    for i in range(4):
        c.block((l * 0.13, h * 0.24, 0.17), m, 0.012, 0.005, (-l / 2 + l * (i + 0.5) / 4, h * 1.08, 0), bottom=False)


def beach_ball(c, r=1.2, mats=('matte_white', 'paint_red', 'matte_white', 'paint_blue', 'matte_white', 'paint_yellow')):
    k, rows, sub = len(mats), 10, 4
    for i, m in enumerate(mats):
        g = []
        for a in np.linspace(0.1, math.pi - 0.1, rows + 1):
            g.append([(r * math.sin(a) * math.cos(-TAU * (i + j / sub) / k), r + r * math.cos(a), r * math.sin(a) * math.sin(-TAU * (i + j / sub) / k)) for j in range(sub + 1)])
        c.sheet(np.array(g), m, flip=True)
    for s in (-1, 1):
        disc(c, (0, r + s * r * 0.985, 0), (0, s, 0), r * 0.13, 'matte_white', 12, r * 0.015, up=(0, 0, 1))


def kayak(c, m='paint_red', deck='matte_black', l=3.6, w=0.72, h=0.36):
    rows, k = 14, 12
    rings = []
    for i in range(rows + 1):
        t = i / rows
        q = max(0.02, math.sin(math.pi * (0.015 + 0.97 * t))) ** 0.75
        rise = 0.24 * abs(2 * t - 1) ** 3.2
        ring = []
        for j in range(k):
            a = -TAU * j / k
            x, y = math.cos(a), math.sin(a)
            ring.append((x * w / 2 * q, rise + h * 0.48 + y * h * 0.48 * (0.55 + 0.45 * q) * (1.0 if y < 0 else 0.62), -l / 2 + l * t))
        rings.append(ring)
    c.rings(rings, m, faces_per_side=[list(range(k))])
    for z, s in ((-0.55, 1.0), (0.75, 0.85)):
        rim = [(math.cos(a) * 0.25 * s, 0, math.sin(a) * 0.42 * s) for a in np.linspace(0, TAU, 13)[:-1]]
        y = h * 0.48 + h * 0.48 * 0.62
        c.tube([(x, y + 0.02, z + q) for x, _, q in rim], 0.035, deck, 5, closed=True)
        c.fan([(x, y + 0.012, z + q) for x, _, q in rim][::-1], deck, 0.5)
    for s in (-1, 1):
        c.tube(arc((0, h * 0.62 + 0.1, s * l * 0.46), 0.07, 0, TAU, 8)[:-1], 0.012, ROPE, 4, closed=True)


def paddle(c, m=PLAIN, blade='paint_yellow'):
    c.log((0, 0, 0), (0, 2.0, 0), 0.018, 0.018, m, 6)
    for y, s in ((0.0, -1), (2.0, 1)):
        c.slab([(0.0, 0), (0.09, s * 0.1), (0.1, s * 0.34), (0, s * 0.42), (-0.1, s * 0.34), (-0.09, s * 0.1)], 0.02, blade, 0.006, None, (0, y, 0))


def ring_buoy(c, r=0.34, t=0.075, a='matte_white', b='paint_red'):
    k = 16
    for i in range(k):
        m = a if (i // 2) % 2 else b
        path = [(math.cos(TAU * (i + q) / k) * r, math.sin(TAU * (i + q) / k) * r, 0) for q in (0, 1)]
        rings = []
        for x, y, z in path:
            d = np.array([x, y, 0]) / r
            rings.append([np.array([x, y, z]) + (d * math.cos(-TAU * j / 8) + np.array([0, 0, 1.0]) * math.sin(-TAU * j / 8)) * t for j in range(8)])
        c.rings(rings, m, caps=(False, False), faces_per_side=[list(range(8))])


def coconut(c, at, r=0.12, green=True, straw_=False):
    x, y, z = at
    c.lathe([(0.0, -r * 0.95), (r * 0.62, -r * 0.72), (r, -r * 0.05), (r * 0.78, r * 0.66), (r * 0.3, r * 0.98), (0.0, r * 1.02)], 'paint_green' if green else 'bark', 8, (x, y, z))
    if straw_:
        c.lathe([(r * 0.42, r * 0.86), (r * 0.42, r * 1.0), (0.0, r * 0.98)], 'matte_white', 8, (x, y, z))
        c.beam((x, y + r * 0.8, z), (x + r * 0.5, y + r * 2.1, z), 0.012, 0.012, 'paint_red', 0.0)


def fruit(c, at, r, m):
    x, y, z = at
    c.lathe([(0.0, -r), (r * 0.75, -r * 0.62), (r, 0), (r * 0.72, r * 0.66), (0.0, r * 0.92)], m, 7, (x, y, z))


def fruit_crate(c, kind='paint_yellow', seed=0, w=0.62, d=0.42, h=0.24):
    r = random.Random(seed)
    for s in (-1, 1):
        for y in (0.06, 0.17):
            c.beam((-w / 2, y, s * d / 2), (w / 2, y, s * d / 2), 0.02, 0.085, PALE, 0.0)
            c.beam((s * w / 2, y, -d / 2), (s * w / 2, y, d / 2), 0.02, 0.085, PALE, 0.0)
        for t in (-1, 1):
            c.beam((s * (w / 2 - 0.02), 0, t * (d / 2 - 0.02)), (s * (w / 2 - 0.02), h, t * (d / 2 - 0.02)), 0.045, 0.045, TIMBER, 0.0, up=(0, 0, 1))
    c.patch([(-w / 2, 0.12, d / 2), (w / 2, 0.12, d / 2), (w / 2, 0.12, -d / 2), (-w / 2, 0.12, -d / 2)], TIMBER, dark=0.6)
    for i in range(4):
        for j in range(3):
            fruit(c, (-w / 2 + w * (i + 0.5) / 4 + r.uniform(-0.02, 0.02), 0.2 + r.uniform(-0.01, 0.03), -d / 2 + d * (j + 0.5) / 3 + r.uniform(-0.02, 0.02)), 0.072, kind)


def blackboard(c, w=0.72, h=1.05, m=TIMBER):
    for s in (-1, 1):
        with c.at((0, 0, s * 0.2), pitch=-s * 0.17):
            c.slab([(-w / 2, 0.16), (w / 2, 0.16), (w / 2, h), (-w / 2, h)], 0.024, 'matte_black', 0.004)
            for x in (-1, 1):
                c.beam((x * w / 2, 0, 0), (x * w / 2, h + 0.05, 0), 0.055, 0.045, m, 0.01, up=(0, 0, 1))
            c.beam((-w / 2, h, 0), (w / 2, h, 0), 0.05, 0.05, m, 0.01)
            c.beam((-w / 2, 0.18, 0), (w / 2, 0.18, 0), 0.05, 0.05, m, 0.01)


def bulbs(c, a, b, drop=0.5, step=0.6, r=0.055, m='bulb_warm'):
    path = sag(a, b, drop, 10)
    c.tube(path, 0.012, IRON, 4)
    fine = resample(path, step)
    for p in fine[1:-1]:
        x, y, z = p
        c.lathe([(0.018, 0.0), (0.022, -0.05)], IRON, 5, (x, y, z))
        c.lathe([(0.0, -r * 2.6), (r * 0.8, -r * 2.1), (r, -r * 1.4), (r * 0.45, -r * 0.6)], m, 6, (x, y, z))


def bunting(c, a, b, drop=0.5, step=0.42, mats=(CREAM, INK, 'cloth_red', CREAM, INK, 'cloth_blue'), size=0.4, flip=0):
    path = sag(a, b, drop, 10)
    c.tube(path, 0.012, CREAM, 4)
    fine = resample(path, step)
    for i in range(len(fine) - 1):
        p, q = fine[i], fine[i + 1]
        g = (q - p) * 0.06
        mid = (p + q) / 2 - np.array([0, size, 0]) + np.cross(unit(q - p), (0, 1, 0)) * c.rng.uniform(-0.09, 0.09)
        c.raw([p + g, q - g, mid], [(0, 1, 2), (2, 1, 0)], mats[(i + flip) % len(mats)])


def hammock(c, span=2.6, m='cloth_red', stripe=CREAM):
    rows, cols = 12, 8
    grid = []
    for i in range(rows + 1):
        t = i / rows
        x = -span / 2 + span * t
        w = 0.62 * math.sin(math.pi * min(1, max(0, (t - 0.06) / 0.88))) ** 0.55 if 0.06 < t < 0.94 else 0.04
        y = -0.95 * (1 - (2 * t - 1) ** 2)
        grid.append([(x, y + 0.32 * (2 * j / cols - 1) ** 2 * math.sin(math.pi * t), w * (2 * j / cols - 1)) for j in range(cols + 1)])
    g = np.array(grid)
    for j in range(0, cols, 2):
        part = g[:, j:j + 3]
        k = m if (j // 2) % 2 == 0 else stripe
        c.sheet(part, k)
        c.sheet(part - (0, 0.012, 0), k, flip=True)
    for s in (-1, 1):
        c.rope([(s * span / 2 * 0.94, 0.0, 0), (s * span / 2 * 1.12, 0.12, 0)], 0.022, ROPE)


def hull(c, l=6.0, w=1.9, h=0.85, strakes=5, m=PALE, second=TIMBER, inner=TIMBER, rows=12, rise=0.7, keel=True, band=None):
    def section(t):
        q = max(0.0, math.sin(math.pi * (0.012 + 0.976 * t))) ** 0.62
        lift = rise * abs(2 * t - 1) ** 2.6
        return q, lift

    def spot(t, k, push=0.0):
        q, lift = section(t)
        a = k * math.pi / 2
        x = (w / 2 * q + push) * math.sin(a) ** 0.75
        y = lift * (0.35 + 0.65 * k) + h * (1 - math.cos(a) ** 1.1)
        return x, y, -l / 2 + l * t
    for side in (-1, 1):
        for s in range(strakes):
            k0, k1 = s / strakes, (s + 1) / strakes
            g = []
            for k, push in ((k0, 0.012), (k0 + 0.001, 0.045), (k1 + 0.015, 0.03)):
                g.append([(side * spot(i / rows, min(1.0, k), push)[0], spot(i / rows, min(1.0, k), push)[1], spot(i / rows, k, push)[2]) for i in range(rows + 1)])
            name = band if band and s == strakes - 1 else (m if s % 2 == 0 else second)
            c.sheet(np.array(g), name, uv=[[(p[2], q * 0.12) for p in r] for q, r in enumerate(g)], flip=side > 0, dark=np.array([[0.4] * (rows + 1), [0.15] * (rows + 1), [0.0] * (rows + 1)]))
        g = [[(side * spot(i / rows, k, -0.05)[0], spot(i / rows, k, -0.05)[1] + 0.03, spot(i / rows, k)[2]) for i in range(rows + 1)] for k in (0.02, 0.35, 0.7, 1.0)]
        c.sheet(np.array(g), inner, uv=[[(p[2], q * 0.3) for p in r] for q, r in enumerate(g)], flip=side < 0, dark=np.full((4, rows + 1), 0.35))
        rail = [(side * spot(i / rows, 1.0, 0.02)[0], spot(i / rows, 1.0)[1] + 0.03, spot(i / rows, 1.0)[2]) for i in range(rows + 1)]
        c.path_beam(rail, 0.09, 0.08, second, 0.018)
    if keel:
        path = [(0, spot(i / rows, 0.0)[1] - 0.05, spot(i / rows, 0.0)[2]) for i in range(rows + 1)]
        c.path_beam(path, 0.1, 0.14, second, 0.02)
        for e in (0, 1):
            low, high = np.array((0, spot(e, 0.0)[1], spot(e, 0)[2])), np.array((0, spot(e, 1.0)[1] + 0.12, spot(e, 1)[2]))
            out = np.array([0, 0, 1.0 if e else -1.0])
            c.path_beam([low - out * 0.1, low + out * 0.04, (low + high) / 2 + out * 0.08, high + out * 0.02, high + out * 0.02 + (0, 0.3, 0)], 0.13, 0.17, second, 0.03, up=out)
            horn(c, high + out * 0.02 + (0, 0.28, 0), (0, 1, 0), out * 1.0, 0.42, 0.13, 0.15, second, 330, 11)
    return spot
