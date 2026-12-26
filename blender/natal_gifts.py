from natal_site import *

IDS = ('fdpclient', 'julia-visuals', 'zavz-inject', 'liquidlauncher', 'liquidbounce', 'sistemas-lineares')
KRAFT = 'canvas'


def rounded_box(c, w, h, d, m, r=0.14, at=(0, 0, 0), cuts=3, dent=0.018, bottom=False, seed=1):
    wob = Wobble(seed)
    half = np.array((w / 2, h / 2, d / 2))
    core = half - r
    mids = list(np.linspace(-1, 1, cuts + 1))
    with c.at(at[0], at[1] + h / 2, at[2]):
        for axis, sign in ((0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)):
            if axis == 1 and sign < 0 and not bottom:
                continue
            a, b = [q for q in range(3) if q != axis]
            line = lambda k: np.array([-half[k]] + [q * core[k] for q in mids] + [half[k]])
            us, vs = line(a), line(b)
            grid = np.empty((len(vs), len(us), 3))
            for i, q in enumerate(vs):
                for j, p in enumerate(us):
                    pt = np.zeros(3)
                    pt[axis], pt[a], pt[b] = sign * half[axis], p, q
                    inner = np.clip(pt, -core, core)
                    grid[i, j] = inner + unit(pt - inner) * r * (1.0 if abs(p) < half[a] and abs(q) < half[b] else 1.0)
                    if abs(p) < core[a] and abs(q) < core[b]:
                        grid[i, j][axis] += sign * dent * float(wob(p * 1.7 + axis, q * 1.7 + sign))
            want = np.zeros(3)
            want[axis] = sign
            c.sheet(grid, m, want)


def wrap(c, w, h, d, m, wide=0.36, out=0.035, axis='x', r=0.12, y=0.0, shift=0.0):
    a = (w if axis == 'x' else d) / 2 + out
    top = h + out
    corner = [(a, 0.0), (a, h * 0.36), (a, h * 0.7), (a, top - r), (a - r * 0.3, top - r * 0.3), (a - r, top), (a * 0.5, top), (0, top)]
    path = np.array(corner + [(-x, q) for x, q in corner[-2::-1]])
    p = np.stack([path[:, 0], path[:, 1] + y, np.full(len(path), shift)], 1)
    if axis != 'x':
        p = p[:, [2, 1, 0]]
    mid = np.array((0, h * 0.4 + y, 0))
    flat = p - mid
    flat[:, 2 if axis == 'x' else 0] = 0
    c.rail(p, wide, 0.05, m, unit(flat), profile=FLAT, caps=(False, False), skip=(3,))


def bow(c, at, size, m, loops=6, deep=0.34, tails=True, yaw=0.0, tilt=0.5):
    with c.at(*at, yaw):
        for q in range(loops):
            big = 1.0 if q % 2 == 0 else 0.78
            with c.at(yaw=q * TAU / loops, pitch=-tilt * (1.0 if q % 2 else 0.55)):
                b = np.linspace(-0.92, 0.92, 9) * math.pi
                z = (0.42 + 0.42 * np.cos(b)) * size * big + size * 0.02
                y = np.sin(b) * (0.2 + 0.1 * np.cos(b)) * size * big + size * (0.2 + 0.1 * np.cos(b))
                path = np.stack([np.zeros(9), y, z], 1)
                way = np.gradient(path, axis=0)
                c.rail(path, size * deep * (0.62 + 0.38 * np.cos(b * 0.5)), size * 0.035, m, unit(np.cross(way, (1.0, 0, 0))), profile=FLAT, caps=(False, False))
        if tails:
            for sx in (-1, 1):
                t = np.linspace(0, 1, 6)
                x = sx * lerp(0.05, 0.95, t) * size
                p = np.stack([x, size * (0.12 + 0.1 * np.sin(t * 7)) * (1 - t * 0.5), size * lerp(0.1, 0.62, t)], 1)
                c.rail(p, size * deep * lerp(0.6, 0.95, t), size * 0.03, m, (0, 1, 0), profile=FLAT, caps=(False, False))
        ball_(c, (0, size * 0.17, 0), size * 0.17, m, 8, 5)


def label(s, y, z, w=2.0, h=1.2, item='', board=PALE, tie_to=None, tone='cloth_red', angle=0.0):
    c = s.c
    s.front = z
    with c.at(0, y, z):
        a, b, k = w / 2 + 0.17, h / 2 + 0.15, 0.3
        shape = [(-a - 0.42, 0.0), (-a - 0.08, -b + 0.04), (-a + k, -b), (a, -b), (a, b), (-a + k, b), (-a - 0.08, b - 0.04)]
        front = np.array([(x, q, 0.0) for x, q in shape])
        c.face(front, board, (0, 0, 1), (1, 0, 0))
        for p, q in zip(front, np.roll(front, -1, 0)):
            c.face([p, q, q - (0, 0, 0.09), p - (0, 0, 0.09)], WOOD, (p + q) / 2)
        for sy in (-1, 1):
            c.rail([(-a + k, sy * (b - 0.05), 0.02), (a - 0.02, sy * (b - 0.05), 0.02)], 0.1, 0.07, WOOD, (0, 0, 1), profile=FLAT, skip=(3,))
        c.rail([(a - 0.05, -b, 0.02), (a - 0.05, b, 0.02)], 0.1, 0.07, WOOD, (0, 0, 1), profile=FLAT, skip=(3,))
        sill_snow(c, a - 0.04, b - 0.02, 0.2, 0.13)
        c.lathe_at((-a - 0.12, 0, 0.012), [(0.1, 0.0), (0.12, 0.03), (0.07, 0.03)], GOLD, 8)
        if tie_to:
            p = np.array(tie_to) - (0, y, z)
            c.tube(smooth_path([(-a - 0.12, 0.02, 0.06), (-a * 0.8, (p[1]) * 0.55, 0.12), p], 4), 0.035, 'rope', 5, caps=(False, False))
    s.screen(f'presente {item}', (0.0, y, z + 0.022), w, h, kind='download', id=item, style='paper', glow=0)


def stripes(c, w, h, d, m, count=5, wide=0.09, y=0.0, out=0.024, sides=(0, 1, 2, 3)):
    for q in sides:
        reach, long = (d / 2, w) if q % 2 == 0 else (w / 2, d)
        with c.at(yaw=q * math.pi / 2):
            for k in range(count):
                x = lerp(-long / 2 + 0.24, long / 2 - 0.24, k / (count - 1))
                c.sheet(np.array([[(x - wide / 2, y + h * t, reach + out), (x + wide / 2, y + h * t, reach + out)] for t in (0.02, 0.35, 0.68, 0.98)]), m, (0, 0, 1))


def shape_star(c, x, y, z, r, m, spin=0.0):
    a = np.arange(10) * TAU / 10 + spin
    k = np.where(np.arange(10) % 2 == 0, r, r * 0.42)
    c.face(np.stack([x + np.sin(a) * k, y + np.cos(a) * k, np.full(10, z)], 1), m, (0, 0, 1))


def dots(c, w, h, d, m, r=0.13, rows=3, cols=4, y=0.0, star_=False, out=0.028):
    for q in range(4):
        reach, long = (d / 2, w) if q % 2 == 0 else (w / 2, d)
        with c.at(yaw=q * math.pi / 2):
            for i in range(rows):
                for j in range(cols - (i % 2)):
                    x = (j - (cols - 1 - (i % 2)) / 2) * (long - 0.4) / cols
                    py = y + h * (i + 0.5) / rows
                    if star_:
                        shape_star(c, x, py, reach + out, r * 1.35, m, c.rng.uniform(-0.3, 0.3))
                    else:
                        a = np.arange(11) * TAU / 11
                        c.face(np.stack([x + np.cos(a) * r, py + np.sin(a) * r, np.full(11, reach + out)], 1), m, (0, 0, 1))


def snow_top(c, w, d, y, seed=1, k=0.5):
    rng = random.Random(seed)
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        if rng.random() < 0.85:
            pad(c, sx * w * 0.29, y, sz * d * 0.29, w * rng.uniform(0.34, k), d * rng.uniform(0.34, k), rng.uniform(0.16, 0.28), yaw=rng.uniform(-0.2, 0.2))


def gift_classic(s, item, w=2.9, h=2.4, paper='matte_black', line='paint_white', band_='cloth_red', pattern='stripes', lid=True):
    c = s.c
    rounded_box(c, w, h, w, paper, 0.1, seed=s.seed)
    if pattern == 'stripes':
        stripes(c, w, h, w, line, 9, 0.045)
    elif pattern == 'stars':
        dots(c, w, h, w, line, 0.16, 3, 4, star_=True)
    elif pattern == 'dots':
        dots(c, w, h, w, line, 0.13, 4, 5)
    elif pattern == 'plaid':
        stripes(c, w, h, w, line, 4, 0.16)
        stripes(c, w, h, w, 'paint_yellow', 7, 0.035, out=0.03)
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for y in (0.3, 0.62):
                    c.sheet(np.array([[(x, h * y + k, w / 2 + 0.02) for x in np.linspace(-w / 2 + 0.06, w / 2 - 0.06, 4)] for k in (-0.08, 0.08)]), line, (0, 0, 1))
    top = h
    if lid:
        rounded_box(c, w + 0.24, 0.52, w + 0.24, paper, 0.1, (0, h - 0.1, 0), 2, seed=s.seed + 3, bottom=True)
        top = h + 0.42
    grow = 0.24 if lid else 0
    for axis in ('x', 'z'):
        wrap(c, w + grow, top, w + grow, band_, 0.42, axis=axis)
    bow(c, (0, top + 0.02, 0), 1.35, band_, 6, yaw=0.4)
    snow_top(c, w, w, top + 0.02, s.seed, 0.4)
    label(s, 1.18, w / 2 + (0.2 if lid else 0.14), item=item, tie_to=(0.0, top + 0.12, w / 2 + 0.16))
    s.solid((w + 0.2, h + 0.4, w + 0.2), surface='wood')


def gift_drum(s, item, r=1.55, h=2.3, paper='paint_white', line='paint_red', band_='cloth_green'):
    c, n = s.c, 24
    c.lathe([(r - 0.06, 0), (r, 0.08), (r, h * 0.35), (r, h * 0.7), (r, h)], paper, n)
    for q in range(0, n, 2):
        a = np.linspace(q, q + 1, 2) * TAU / n
        c.sheet(np.array([[(math.sin(b) * (r + 0.012), y, math.cos(b) * (r + 0.012)) for b in a] for y in (0.06, h * 0.35, h * 0.7, h - 0.02)]), line, (math.sin(a.mean()), 0, math.cos(a.mean())))
    k = r + 0.13
    c.lathe([(r, h - 0.02), (k, h), (k + 0.03, h + 0.1), (k + 0.03, h + 0.42), (k - 0.08, h + 0.52), (k * 0.6, h + 0.55), (0.02, h + 0.56)], line, n)
    c.lathe([(k + 0.032, h + 0.16), (k + 0.055, h + 0.18), (k + 0.055, h + 0.34), (k + 0.032, h + 0.36)], GOLD, n)
    for axis in ('x', 'z'):
        wrap(c, k * 2 + 0.04, h + 0.54, k * 2 + 0.04, band_, 0.4, axis=axis)
    bow(c, (0, h + 0.56, 0), 1.3, band_, 6, yaw=0.2)
    snow_top(c, r * 1.7, r * 1.7, h + 0.55, s.seed, 0.4)
    label(s, 1.16, r + 0.2, item=item, tie_to=(0.0, h + 0.5, r + 0.2))
    s.drum(r + 0.12, h + 0.5)


def gift_hexa(s, item, r=1.65, h=2.6, paper='paint_green', line='paint_white', band_='cloth_white'):
    c, n = s.c, 6
    turn_ = math.pi / 6
    c.lathe([(r - 0.05, 0), (r, 0.07), (r, h * 0.33), (r, h * 0.66), (r, h)], paper, n, start=turn_)
    flat = r * math.cos(math.pi / 6)
    for q in range(6):
        with c.at(yaw=q * TAU / 6):
            if q:
                for i in range(3):
                    shape_star(c, (i % 2 - 0.5) * 0.7, h * (i + 0.6) / 3.2, flat + 0.012, 0.24, line, 0.1 * i)
            for sx in (-1, 1):
                c.sheet(np.array([[(sx * r * 0.44 + dx, h * t, flat + 0.012) for dx in (-0.035, 0.035)] for t in (0.03, 0.5, 0.97)]), line, (0, 0, 1))
    k = r + 0.14
    c.lathe([(r, h - 0.02), (k, h), (k, h + 0.4), (k - 0.08, h + 0.5), (0.02, h + 0.78)], paper, n, start=turn_)
    c.lathe([(k + 0.006, h + 0.12), (k + 0.03, h + 0.14), (k + 0.03, h + 0.28), (k + 0.006, h + 0.3)], line, n, start=turn_)
    wrap(c, k * 2 * math.cos(math.pi / 6) + 0.06, h + 0.52, k * 1.76, band_, 0.42, axis='z')
    bow(c, (0, h + 0.66, 0), 1.35, band_, 6, yaw=0.5)
    pad(c, 0.75, h + 0.55, -0.6, 1.1, 0.9, 0.24)
    pad(c, -0.8, h + 0.55, -0.4, 0.9, 1.0, 0.2)
    label(s, 1.2, flat + 0.18, item=item, tie_to=(0.0, h + 0.4, flat + 0.2))
    s.drum(r, h + 0.5)


def gift_sack(s, item, r=1.55, h=2.35, cloth=KRAFT, band_='cloth_red'):
    c, n = s.c, 18
    wob = Wobble(s.seed)
    a = np.linspace(0, TAU, n, endpoint=False)
    rings = []
    for rad, y, k in ((0.86, 0.0, 0.02), (1.0, 0.16, 0.03), (1.06, 0.7, 0.04), (1.02, 1.3, 0.05), (0.86, 1.85, 0.07), (0.5, 2.25, 0.12), (0.3, 2.45, 0.16), (0.36, 2.62, 0.22), (0.62, 2.98, 0.24), (0.7, 3.2, 0.26)):
        fold = 1 + k * np.sin(a * 6 + y * 0.8) + 0.03 * wob(np.cos(a) * 2 + y, np.sin(a) * 2)
        rings.append(np.stack([np.sin(a) * rad * r * fold, np.full(n, y * h / 2.35) + 0.05 * np.sin(a * 6) * (y > 2.7), np.cos(a) * rad * r * fold], 1))
    c.loft(np.array(rings), cloth, True, (False, False), facing=(0, 0, 1))
    c.loft(np.array(rings[-1:-4:-1]) * (0.97, 1, 0.97), 'cloth_red', True, (False, True), facing=(0, 0, -1))
    y = 2.45 * h / 2.35
    for dy in (-0.07, 0.07):
        ringp = np.stack([np.sin(np.linspace(0, TAU, 13)) * r * 0.35, np.full(13, y + dy), np.cos(np.linspace(0, TAU, 13)) * r * 0.35], 1)
        c.tube(ringp, 0.07, 'rope', 5, caps=(False, False))
    with c.at(0, y, r * 0.36, pitch=math.pi / 2):
        bow(c, (0, 0, 0), 1.05, band_, 4, yaw=math.pi / 4 + math.pi / 2, tilt=0.15)
    for q, (x, z, t, m) in enumerate(((-0.42, 0.1, 0.5, 'paint_red'), (0.3, -0.2, 0.62, 'paint_green'), (0.2, 0.42, 0.44, 'paint_yellow'))):
        with c.at(x * r * 0.7, y + 0.42, z * r * 0.7, yaw=0.5 * q, roll=(-1) ** q * 0.3):
            rounded_box(c, t, t, t, m, 0.05, cuts=1, dent=0)
            wrap(c, t, t, t, 'paint_white', 0.1, 0.015, 'x', 0.04)
            wrap(c, t, t, t, 'paint_white', 0.1, 0.015, 'z', 0.04)
    loaf(c, [(-r * 0.75, y - 0.62, r * 0.28), (-r * 0.6, y - 0.4, 0), (-r * 0.62, y - 0.5, -r * 0.4)], 0.42, 0.16)
    for q in range(9):
        b = q * TAU / 9 + 0.35
        yy, k = (0.62, 1.09) if q % 2 else (1.36, 1.075)
        with c.at(yaw=b):
            with c.at(0, yy * h / 2.35, r * k, pitch=0.0 if q % 2 else -0.16):
                shape_star(c, 0, 0, 0.0, 0.24, 'cloth_red', 0.2 * q)
    label(s, 1.1, r * 1.2, item=item, tie_to=(0.0, y - 0.02, r * 0.4))
    s.drum(r * 1.02, h)


def gifts(v):
    angles = (-38, -88, -141, 141, 88, 38)
    makers = {
        'fdpclient': lambda s, i: gift_classic(s, i, 2.8, 2.35, 'matte_black', 'paint_white', 'cloth_red', 'stripes'),
        'julia-visuals': lambda s, i: gift_drum(s, i),
        'zavz-inject': lambda s, i: gift_classic(s, i, 2.7, 2.7, 'paint_red', 'paint_white', 'cloth_white', 'stars', False),
        'liquidlauncher': lambda s, i: gift_hexa(s, i),
        'liquidbounce': lambda s, i: gift_classic(s, i, 2.75, 2.2, 'paint_blue', 'paint_white', 'cloth_red', 'dots'),
        'sistemas-lineares': lambda s, i: gift_sack(s, i)
    }
    out = []
    for q, (item, angle) in enumerate(zip(IDS, angles)):
        x, z = polar(angle, 11.0)
        s = Site(v, f'presente_{q}', (x, z), facing(x, z) + math.pi, 60 + q * 7, y=LEVEL + 0.02)
        with s.c.at(yaw=0.0):
            makers[item](s, item)
        s.point('panel', (0, 0, 3.35), panel={'kind': 'downloads', 'id': item}, radius=5)
        far = max(2.55, s.front + 1.15)
        for sx in (-1, 1):
            s.lamp((sx * 1.6, 0.5, far + 0.1), 42, aim=(0.0, 1.35, s.front), angle=95)
        mound(s.c, 0.1, 0, -0.5, 2.3, 1.9, 0.2, n=12, rings=2, seed=q + 9)
        for sx in (-1, 1):
            lantern(s.c, sx * 1.8, 0.27, far, 0.44, BULB, 0)
        out.append(s)
    return out

