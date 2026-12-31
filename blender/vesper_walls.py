import json

from vesper_towers import *


def rails(a, b, step=1):
    return np.array(json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))['rails'][0]['points'], float)[a:b:step][:, [0, 2]]


def lay(c, path, tall, m, out, offset=0.0, normal=None):
    p = np.asarray(path, float)
    n = (outward(p) if normal is None else np.asarray(normal, float)) * out
    rows = []
    for y, o in tall:
        level = y(p) if callable(y) else np.broadcast_to(np.asarray(y, float), len(p))
        rows.append(np.stack([p[:, 0] + n[:, 0] * (o + offset), level, p[:, 1] + n[:, 1] * (o + offset)], 1))
    skin(c, np.stack(rows), m, np.stack([n[:-1, 0], np.zeros(len(n) - 1), n[:-1, 1]], 1)[None])


def merlons(c, path, y, offset=0.2, gap=2.5, size=(1.45, 1.2, 0.72), m=TRIM, cap=True):
    p, s = even(path, gap)
    n = outward(p)
    for q in range(len(p) - 1):
        a = (p[q] + p[q + 1]) / 2 + (n[q] + n[q + 1]) / 2 * offset
        way = math.atan2(*(n[q] + n[q + 1]))
        level = (y[q] + y[q + 1]) / 2 if np.ndim(y) else y
        chunk(c, size, (a[0], level, a[1]), m, way, roll=c.rng.uniform(-0.03, 0.03), e=0.26, grow=1.0)


def buttress(c, at, way, top, low, deep=1.9, wide=1.5, m=RUBBLE):
    x, z = at
    side = heading(way + math.pi / 2)
    o = heading(way)
    rows = []
    for t, k, q in ((0.0, 1.22, 1.16), (0.6, 0.8, 0.94), (0.88, 0.54, 0.87), (1.0, 0.06, 0.8)):
        y = lerp(low, top, t)
        d, w = deep * k, wide / 2 * q
        base = np.array((x, y, z))
        rows.append([base - side * w - o * 0.3, base - side * w + o * (d - 0.2), base - side * (w - 0.22) + o * d, base + side * (w - 0.22) + o * d, base + side * w + o * (d - 0.2), base + side * w - o * 0.3])
    c.loft(rows, m, closed=False, facing=o)


def rampart(k, c, path, top=37.6, seed=1, inner=True, windows=0, scale=0.95):
    p, s = even(path, 2.3)
    low = np.array([min(k.ground(x + n[0] * 1.2, z + n[1] * 1.2), 29.0) for (x, z), n in zip(p, outward(p))]) - 1.6
    lay(c, p, [(low, 1.15), (lerp(low, 31.0, 0.55), 0.7), (31.4, 0.42)], FOOT, 1)
    lay(c, p, [(31.4, 0.42), (33.6, 0.32), (top - 1.5, 0.24)], RUBBLE, 1)
    lay(c, p, [(top - 1.5, 0.24), (top - 1.1, 0.72), (top - 0.55, 0.84), (top, 0.8)], TRIM, 1)
    n = outward(p)
    c.sheet(np.stack([np.stack([p[:, 0] + n[:, 0] * o, np.full(len(p), top), p[:, 1] + n[:, 1] * o], 1) for o in (0.8, -1.5)]), SLAB, (0, 1, 0))
    lay(c, p, [(30.8, 1.4), (33.0, 1.4), (top, 1.5)], BLOCK, -1)
    merlons(c, p, top, 0.42)
    rng = random.Random(seed)
    n = outward(p)
    if windows:
        for q in np.linspace(1.2, len(p) - 2.2, windows):
            i = int(q)
            f = q - i
            a = p[i] * (1 - f) + p[i + 1] * f
            way = math.atan2(*n[i])
            y = rng.choice((32.6, 33.0))
            pane(c, rng.choice(('arch', 'arch', 'round')), (a[0] + n[i][0] * 0.28, y, a[1] + n[i][1] * 0.28), way, scale, lit(rng, 0.1))
            deep = low[i] + 1.6
            for level, out in ((28.0, 0.62), (24.4, 0.8)):
                if level > deep + 1.5 and rng.random() < 0.75:
                    pane(c, rng.choice(('round', 'arch', 'slit')), (a[0] + n[i][0] * out, level + rng.uniform(-0.5, 0.5), a[1] + n[i][1] * out), way + rng.uniform(-0.02, 0.02), scale * 0.95, lit(rng, 0.12))
    return p


def fence(k, a, b, y0, y1, thick=0.6, lift=0.0, surface='stone'):
    a, b = np.asarray(a, float), np.asarray(b, float)
    mid, way = (a + b) / 2, b - a
    long = float(np.linalg.norm(way))
    k.collider('box', (mid[0], (y0 + y1) / 2 + lift, mid[1]), half=(thick / 2, (y1 - y0) / 2, long / 2 + 0.12), yaw=math.atan2(way[0], way[1]), surface=surface)


def plank_box(k, a, b, half, deep=0.5, surface='stone', spare=0.25):
    a, b = np.asarray(a, float), np.asarray(b, float)
    way = b - a
    flat = math.hypot(way[0], way[2])
    long = float(np.linalg.norm(way))
    pitch = math.atan2(way[1], flat)
    yaw = math.atan2(way[0], way[2])
    up = np.array((-math.sin(yaw) * math.sin(pitch), math.cos(pitch), -math.cos(yaw) * math.sin(pitch)))
    mid = (a + b) / 2 - up * deep / 2
    k.collider('box', mid, half=(half, deep / 2, long / 2 + spare), yaw=yaw, pitch=-pitch, surface=surface)


def thin(path, tolerance=0.25, most=11.0):
    p = np.asarray(path, float)
    keep = [0]
    at = 0
    while at < len(p) - 1:
        reach = at + 1
        for j in range(at + 2, len(p)):
            a, b = p[at], p[j]
            long = np.linalg.norm(b - a)
            if long > most:
                break
            t = np.clip(((p[at:j] - a) @ (b - a)) / long ** 2, 0, 1)
            if np.linalg.norm(a + (b - a) * t[:, None] - p[at:j], axis=1).max() > tolerance:
                break
            reach = j
        keep.append(reach)
        at = reach
    return p[keep]


def curtains(k):
    c = Clay(21)
    west = curve([(278.5, 94.8), (272.0, 95.4), (267.5, 98.0)], 1.0)
    north = curve([(266.0, 99.0), (262.2, 104.6), (259.9, 111.0), (258.8, 117.0)], 1.0)
    east = curve([(297.5, 90.0), (301.6, 90.4), (306.0, 91.4)], 1.0)
    far = curve([(306.0, 91.6), (312.0, 92.6), (318.4, 94.4), (324.0, 97.2)], 1.0)
    for q, (path, top, count) in enumerate(((west, 37.6, 2), (north, 37.6, 5), (east, 38.6, 1), (far, 37.6, 4))):
        p = rampart(k, c, path, top, q + 3, windows=count)
        w = thin(np.asarray(path), 0.3)
        n = outward(w)
        for a, b, na, nb in zip(w, w[1:], n, n[1:]):
            fence(k, a - na * 0.35, b - nb * 0.35, 29.5, top + 1.2, 2.0)
    k.clay(c, 'muro:cortina')


def ramp(k):
    c = Clay(22)
    p, y, s = ramp_line(2.7)
    n = outward(p)
    side = lambda o, lift=0.0: np.stack([p[:, 0] + n[:, 0] * o, y + lift, p[:, 1] + n[:, 1] * o], 1)
    c.sheet(np.stack([side(o) for o in (-3.05, -1.0, 1.0, 3.05)]), PAVE, (0, 1, 0))
    for o in (-3.3, 3.3):
        parapet(c, side(o), thick=0.52, tall=1.02, wide=0.72)
    ground = np.array([k.ground(*(q + m * 4.3)) for q, m in zip(p, n)])
    low = np.maximum(np.minimum(ground, 30.0) - 1.6, 12.5)
    first = int(np.nonzero((p[:, 0] > 320) & (p[:, 1] < 124.9))[0].max())
    last = first + int(np.nonzero(p[first:, 1] > 133.6)[0].min())
    for i, j in ((0, first + 1), (last, len(p))):
        lay(c, p[i:j], [(low[i:j], 4.35), (lerp(low[i:j], 31.0, 0.5), 3.95), (np.full(j - i, 31.2), 3.72)], FOOT, 1, normal=n[i:j])
    mouth(k, c, p, n, s, low, first, last)
    crest = np.maximum(y - 0.75, 31.22)
    lay(c, p, [(np.full(len(p), 31.2), 3.72), (lerp(31.2, crest, 0.5), 3.62), (crest, 3.55)], RUBBLE, 1)
    lay(c, p, [(y - 0.75, 3.55), (y - 0.5, 3.86), (y - 0.1, 3.86), (y + 0.02, 3.4)], TRIM, 1)
    i, j = int(np.searchsorted(s, STALLS[0] - 5.4)), int(np.searchsorted(s, STALLS[-1] + 4.6))
    more = lambda a: np.concatenate([np.stack([a[:-1], (a[:-1] + a[1:]) / 2], 1).reshape(-1, *a.shape[1:]), a[-1:]])
    for a, b in ((0, i + 1), (j, len(p))):
        if b - a > 1:
            lay(c, p[a:b], [(np.full(b - a, 30.8), 3.62), (lerp(30.8, y[a:b], 0.5), 3.58), (y[a:b] - 0.5, 3.55)], BLOCK, -1, normal=n[a:b])
    q, h, m = more(p[i:j + 1]), more(y[i:j + 1]), more(n[i:j + 1])
    lay(c, q, [(lerp(30.8, h - 0.5, t), lerp(3.62, 3.55, t)) for t in (0, 0.16, 0.36, 0.62, 1)], BLOCK, -1, normal=m)
    lay(c, p, [(y - 0.5, 3.55), (y - 0.35, 3.76), (y - 0.05, 3.76), (y + 0.02, 3.4)], TRIM, -1)
    rng = random.Random(4)
    along = lambda v: [float(np.interp(v, s, q)) for q in (p[:, 0], y, p[:, 1], n[:, 0], n[:, 1], low)]
    bored = lambda v: s[first] - 0.3 < v < s[last] + 0.3
    marks = np.arange(9.0, s[-1] - 4, 8.4)
    phase = 0.06
    for at in marks:
        if not bored(at - 1.6) and not bored(at + 1.6):
            x, h, z, u, w, deep = along(at)
            buttress(c, np.array((x, z)) + np.array((u, w)) * 3.5, math.atan2(u, w), h - 1.0, deep, 1.8, 1.6)
        x, h, z, u, w, deep = along(at + 4.2)
        way = math.atan2(u, w)
        free = not bored(at + 2.2) and not bored(at + 6.2)
        if at + 4.2 < s[-1] - 2:
            level = 26.9
            if free and deep < level - 3:
                off = float(np.interp(level, [deep, (deep + 31.0) / 2, 31.2], [4.35, 3.95, 3.72])) + 0.16
                moon(c, (x + u * off, level, z + w * off), way, 1.75, phase)
                for side, lift, size in ((-1, 1.5, 0.42), (1, -1.3, 0.34), (-1, -1.7, 0.24)):
                    solid_star(c, (x + u * off + w * side * 2.6, level + lift, z + w * off - u * side * 2.6), size, STAR, 0.2, way)
            phase += 0.1 if free else 0.0
            tiers = np.arange(32.4, h - 3.0, 4.2)[int(bored(at + 4.2)):]
            for lift in tiers:
                pane(c, 'arch', (x + u * 3.6, lift, z + w * 3.6), way, 1.1, lit(rng, 0.1))
            if not len(tiers) and h > 33.9 and not bored(at + 4.2):
                pane(c, 'round', (x + u * 3.6, (30.9 + h) / 2, z + w * 3.6), way, 0.95, AMBER)
        if h > 36.2 and not bored(at + 4.2) and min(abs(at + 4.2 - v) for v in STALLS) > 4.9:
            pane(c, 'wide', (x - u * 3.58, 31.9 if rng.random() < 0.6 else 33.0, z - w * 3.58), math.atan2(-u, -w), 1.0, lit(rng, 0.06))
    for v in np.arange(3.0, s[-1] - 1.0, 2.1):
        x, h, z, u, w, _ = along(v)
        if h > 32.6:
            bracket(c, (x + u * 3.5, h - 0.72, z + w * 3.5), math.atan2(u, w), 0.95, 0.42, 0.55)
    k.clay(c, 'muro:rampa')
    line = thin(np.stack([p[:, 0], y, p[:, 1]], 1), 0.16, 9.0)
    m = outward(line[:, [0, 2]])
    for a, b, na, nb in zip(line, line[1:], m, m[1:]):
        plank_box(k, a, b, 3.6, max(0.6, min(a[1], b[1]) - (31.0 if a[2] > 126 and a[2] < 138 and a[0] > 320 else 29.6)))
        for o in (-3.32, 3.32):
            u, v = np.array((a[0] + na[0] * o, a[2] + na[1] * o)), np.array((b[0] + nb[0] * o, b[2] + nb[1] * o))
            plank_box(k, (u[0], a[1] + 1.15, u[1]), (v[0], b[1] + 1.15, v[1]), 0.28, 1.5, spare=0.1)


GAPE = [(3.25, 24.6), (3.25, 28.7), (3.1, 29.6), (2.7, 30.35), (1.9, 30.85), (0.0, 31.12)]
HOOP = [(3.62, 22.4), (3.62, 28.75), (3.42, 29.78), (2.95, 30.66), (2.08, 31.24), (0.0, 31.56)]


def mouth(k, c, p, n, s, low, first, last):
    both = lambda half: np.array([(-v, y) for v, y in half] + [(v, y) for v, y in half[-2::-1]])
    line = rails(163, 178)
    mid = (line[8] + line[9]) / 2
    d = (line[9] - line[8]) / math.dist(line[9], line[8])
    m = np.array((-d[1], d[0]))
    t = np.linspace(s[first] - 1, s[last] + 1, 260)
    x, z, nx, nz, b = (np.interp(t, s, v) for v in (p[:, 0], p[:, 1], n[:, 0], n[:, 1], low))
    def out(y):
        return np.array([np.interp(y, [q, (q + 31.0) / 2, 31.2, 36.0], [4.35, 3.95, 3.72, 3.56]) for q in b])
    def face(v, y, lift=0.0):
        o = out(y)
        plan = np.stack([x + nx * o, z + nz * o], 1)
        q = np.interp(v, (plan - mid) @ m, t)
        flat = np.array([np.interp(q, t, w) for w in (nx, nz)])
        at = np.array([np.interp(q, t, plan[:, j]) for j in (0, 1)]) + flat * lift
        return np.array((at[0], y, at[1])), math.atan2(*flat)
    def edge(i, y):
        y = max(y, low[i])
        o = np.interp(y, [low[i], (low[i] + 31.0) / 2, 31.2], [4.35, 3.95, 3.72])
        return p[i, 0] + n[i, 0] * o, y, p[i, 1] + n[i, 1] * o
    hole = both(GAPE)
    ring = np.array([face(v, y)[0] for v, y in hole])
    top = [edge(i, 31.2) for i in np.unique(np.round(np.linspace(first, last, 5)).astype(int))]
    rim = [edge(first, y) for y in (24.6, 28.7, 30.2)] + top + [edge(last, y) for y in (30.2, 28.7, 24.6)]
    way = face(0, 29)[1]
    skin(c, np.stack([np.array(rim), ring]), FOOT, heading(way))
    i = np.arange(first, last + 1)
    sill = np.maximum(low[i], 24.6)
    lay(c, p[i], [(low[i], 4.35), (sill, np.array([np.interp(y, [q, (q + 31.0) / 2, 31.2], [4.35, 3.95, 3.72]) for q, y in zip(low[i], sill)]))], FOOT, 1, normal=n[i])
    a, e = line[6], (line[7] - line[5]) / math.dist(line[7], line[5])
    side = np.array((-e[1], e[0]))
    inner = np.array([(a[0] + side[0] * v, y, a[1] + side[1] * v) for v, y in hole])
    toward = [(side[0] * -v, 28.0 - y, side[1] * -v) for v, y in (hole[1:] + hole[:-1]) / 2]
    skin(c, np.stack([ring, inner]), BLOCK, np.array(toward)[None])
    square = np.array([(np.sign(v) * 3.36 if abs(v) > 2.9 else v, y if y < 29 else 30.62) for v, y in hole])
    wall = np.array([(a[0] + side[0] * v, y, a[1] + side[1] * v) for v, y in square])
    for sign in (1, -1):
        skin(c, np.stack([inner, wall]), BLOCK, (e[0] * sign, 0, e[1] * sign))
    hoop = [face(v, y, 0.12) for v, y in both(HOOP)]
    c.rail([q for q, _ in hoop], 0.78, 0.62, TRIM, heading(way), 0.14, caps=(False, False), skip=(7,))
    k.mouth = face


def drum(k):
    c = Clay(23)
    x, z = DRUM
    rows = [(11.5, 16.6, CLIFF), (17.0, 15.6, FOOT), (24.0, 14.3, FOOT), (31.2, 13.5, RUBBLE), (37.0, 13.0, BLOCK), (44.6, 12.9, TRIM), (45.6, 13.7, CREAMY), (47.05, 13.8, None)]
    t = Tower(x, z, rows, (0, 0), 40, 2.4, 31)
    t.body(c)
    for y, tall, out in ((31.0, 0.6, 0.34), (36.9, 0.5, 0.26), (45.5, 0.45, 0.24)):
        t.course(c, y, tall, out)
    t.brackets(c, 45.5, 30, 1.7, 1.0, 0.7)
    t.stones(c, 34, 19.0, 30.0, RUBBLE, (1.7, 0.95), 0.26).stones(c, 26, 32.0, 36.0, BLOCK, (1.5, 0.85), 0.22)
    door = math.atan2(279.6 - x, 160.4 - z)
    tower = math.atan2(DOME[0] - x, DOME[1] - z)
    for q in range(16):
        a = q * TAU / 16 + 0.1
        gap = lambda v: abs((a - v + math.pi) % TAU - math.pi)
        if gap(tower) < 0.55 or gap(math.atan2(EYRIE[0] - x, EYRIE[1] - z)) < 0.42:
            continue
        t.window(c, 'tall', 38.2, a, 1.45, lit(t.rng, 0.06))
        if q % 2 == 0:
            t.window(c, 'round', 33.8, a + 0.2, 0.95, lit(t.rng, 0.2))
        if q % 3 != 1:
            t.window(c, 'arch', 25.6 + (q % 2) * 1.2, a + 0.12, 1.0, lit(t.rng, 0.2))
        w = a + TAU / 32
        if q % 2 and abs((w - door + math.pi) % TAU - math.pi) > 0.3:
            buttress(c, t.spot(30, w)[[0, 2]], w, 36.4, 12.0, 2.4, 2.0)
    k.clay(c, 'muro:tambor')
    k.collider('cylinder', (x, 29.5, z), radius=13.4, height=35.0)
    k.collider('cylinder', (x, 15.5, z), radius=15.7, height=9.0)
    return t


def gallery(k):
    c = Clay(25)
    a, b = np.array((260.0, 122.0)), np.array((261.4, 143.4))
    way = b - a
    long = float(np.linalg.norm(way))
    yaw = math.atan2(way[0], way[1])
    mid = (a + b) / 2
    count = 6
    size = long / count
    with c.at(mid[0], 31.0, mid[1], yaw):
        half = long / 2
        line = lambda x, y: [(x, y, -half), (x, y, 0), (x, y, half)]
        c.rail(line(0, -0.26), 1.5, 0.56, BLOCK, (0, 1, 0), 0.1)
        for q in range(count * 2 + 1):
            bracket(c, (-0.7, -0.05, lerp(-half + 0.6, half - 0.6, q / (count * 2))), -math.pi / 2, 1.0, 0.6, 0.45)
        c.rail(line(-0.25, 0.52), 0.7, 1.06, BLOCK, (0, 1, 0), 0.08)
        c.rail(line(-0.25, 1.12), 0.94, 0.24, TRIM, (0, 1, 0), 0.08)
        for q in range(count + 1):
            z = -half + q * size
            with c.at(-0.25, 1.2, z):
                c.lathe([(0.46, 0.0), (0.46, 0.22), (0.27, 0.42), (0.25, 1.9), (0.3, 2.1), (0.5, 2.4), (0.52, 2.62)], TRIM, 9)
            if q < count:
                u = np.linspace(-size / 2 + 0.3, 0, 7)
                r = (size / 2 - 0.3) * 1.35
                rise = np.sqrt(np.maximum(0, r * r - (r - (u + size / 2 - 0.3)) ** 2))
                u, rise = np.r_[u, -u[-2::-1]], np.r_[rise, rise[-2::-1]]
                rise = rise / rise.max() * 1.5
                m = z + size / 2
                for x, out in ((-0.6, -1), (0.1, 1)):
                    low = np.stack([np.full(len(u), x), 3.7 + rise, m + u], 1)
                    high = np.stack([np.full(len(u), x), np.full(len(u), 5.7), m + u], 1)
                    c.sheet(np.stack([low, high]), CREAMY, (out, 0, 0))
                c.sheet(np.stack([np.stack([np.full(len(u), x), 3.7 + rise, m + u], 1) for x in (-0.6, 0.1)]), BLOCK, (0, -1, 0))
                lantern(c, (-0.25, 3.55, m), 0.62)
                c.tube([(-0.25, 4.5, m), (-0.25, 5.3, m)], [0.04, 0.04], TIMBER, 5, caps=(False, False))
                if q % 2 == 0:
                    k.lamp(tuple(c.world((-1.2, 3.2, m))), LAMPLIGHT, 110, 0.3)
        for q in range(count + 1):
            z = -half + q * size
            w = 0.3
            c.sheet(np.array([[(-0.6, 3.7, z - w), (-0.6, 3.7, z + w)], [(-0.6, 5.7, z - w), (-0.6, 5.7, z + w)]]), CREAMY, (-1, 0, 0))
            c.sheet(np.array([[(0.1, 3.7, z - w), (0.1, 3.7, z + w)], [(0.1, 5.7, z - w), (0.1, 5.7, z + w)]]), CREAMY, (1, 0, 0))
        c.rail(line(-0.25, 5.76), 1.1, 0.32, TRIM, (0, 1, 0), 0.08)
    with c.at(mid[0] - 0.25, 36.86, mid[1], yaw):
        roof(c, 0.9, -long / 2, long / 2, 0.0, 2.3, TEAL, 0.5, 8, 3, 1.3, 0.25, 0.2, 0.0)
    k.clay(c, 'muro:galeria')
    fence(k, a, b, 30.45, 32.3, 0.95)


def shingles(c, slope, z0, z1, m, rows, drop, thick=0.26, gap=1.3):
    n = max(3, int(round((z1 - z0) / gap))) + 1
    zs = np.linspace(z0, z1, n)
    size = slope.length / rows
    for side in (-1, 1):
        for q in range(rows):
            v0, v1 = max(0.0, q * size - 0.1), (q + 1) * size
            bite = np.where((np.arange(n) + q) % 2, 0.16, -0.08) + 0.05 * np.sin(np.arange(n) * 1.7 + c.rng.random() * 6)
            grid = []
            last = q == rows - 1
            for t, lift in ((0.0, 0.02), (0.92, 1.0), (1.0, 0.0)) + (((0.68, -0.3),) if last else ()):
                v = lerp(v0, v1, t) + bite * t * (lift > -0.1)
                x, y = slope.at(np.minimum(v, slope.length + 0.2))
                nx, ny = slope.normal(v)
                over = np.maximum(0, v - slope.length)
                w = lift * thick
                grid.append(np.stack([side * (x + nx * w + over * 0.7), y + ny * w - over * 0.4 + drop(zs), zs], 1))
            c.sheet(np.stack(grid), m, (side * 0.6, 1, 0))


SQUARE = np.array([(0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)])


def barge(c, slope, z, drop, m=TRIM, thick=0.5, deep=0.5, lift=0.12, over=0.35):
    v = np.linspace(0.0, slope.length + over, 6)
    x, y = slope.at(np.minimum(v, slope.length))
    nx, ny = slope.normal(np.minimum(v, slope.length))
    extra = np.maximum(0, v - slope.length)
    for side in (-1, 1):
        path = np.stack([side * (x + nx * lift + extra), y + ny * lift + extra * 0.25 + drop(z), np.full(6, z)], 1)
        c.rail(path, thick, deep, m, (0, 0, 1), caps=(False, True), profile=SQUARE)


def crest(c, slope, z0, z1, drop, m=BRASS, r=0.34, rise=0.7):
    zs = np.linspace(z0 - 0.5, z1 + 0.5, 7)
    y = slope.p[0][1] + 0.16 + drop(np.clip(zs, z0, z1)) + rise * np.clip(np.abs((zs - (z0 + z1) / 2) / (z1 - z0) * 2) - 0.72, 0, 1) ** 2 * 6
    path = np.stack([np.zeros(7), y, zs], 1)
    c.tube(path, np.array([0.7, 1, 1, 1, 1, 1, 0.7]) * r, m, 6)
    bead(c, path[-1] + (0, 0.12, 0.16), r * 1.15, STAR, 8, 5)


def roof(c, w, z0, z1, y, rise, m=TEAL, over=0.9, seed=1, rows=5, curve_=1.55, dip=0.5, tip=0.5, front=0.7, frieze=None):
    slope = swoop(w / 2 + over, rise, curve_, 0.5, 8, 0.05)
    slope = Slope(slope.p + (0, y - float(np.interp(w / 2, slope.p[:, 0], slope.p[:, 1])) + 0.1))
    a, b = z0 - front, z1 + front
    drop = sagging(a, b, dip, tip)
    shingles(c, slope, a, b, m, rows, drop)
    flat = np.linspace(a, b, max(3, int((b - a) / 2.4)) + 1)
    for side in (-1, 1):
        rows_ = []
        for v in (slope.length - over - 0.6, slope.length * (1 - 0.3 / rows)):
            x, h = slope.at(v)
            rows_.append(np.stack([np.full(len(flat), side * x), h + drop(flat) - 0.05, flat], 1))
        skin(c, np.stack(rows_), TIMBER, (0, -1, 0))
    for z in (a, b):
        barge(c, slope, z, drop)
    crest(c, slope, a, b, drop)
    xs = np.linspace(-w / 2 - over * 0.8, w / 2 + over * 0.8, 11)
    eave = np.interp(np.abs(xs), slope.p[:, 0], slope.p[:, 1]) - 0.22
    for z, end, s in ((z1, b, 1), (z0, a, -1)):
        gable(c, slope, y - (0.75 if frieze else 0.2), z, CREAMY, drop, w / 2 - 0.02, s)
        skin(c, np.stack([np.stack([xs, eave + drop(q), np.full(11, q)], 1) for q in (z, end)]), TIMBER, (0, -1, 0))
    if frieze:
        zs = np.linspace(z0, z1, max(4, int((z1 - z0) / 1.3)))
        top = float(np.interp(w / 2, slope.p[:, 0], slope.p[:, 1])) + drop(zs) - 0.04
        for s in (-1, 1):
            skin(c, np.stack([np.stack([np.full(len(zs), s * (w / 2 + 0.03)), h, zs], 1) for h in (np.full(len(zs), y - 0.8), top)]), frieze, (s, 0, 0))
    return slope, drop
