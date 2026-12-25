from natal_life import *
import natal_plan as plan

TUNNEL = (36.0, 68.5)
RAIL_TOP = 0.0
BED = -0.34
UNDER = -0.86


def loop(step=0.25):
    p = plan.track(step)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    q = p[:-1]
    way = np.roll(q, -3, 0) - np.roll(q, 3, 0)
    way[:, 1] = 0
    way = unit(way)
    side = np.stack([-way[:, 2], np.zeros(len(q)), way[:, 0]], 1)
    return q, s[:-1], way, side, s[-1]


def at_arc(where):
    q, s, way, side, total = loop()
    k = int(np.argmin(np.abs(s - where % total)))
    return q[k], way[k], side[k]


def horn(c, a, b, w, h, m=WOOD, out=(0, 1, 0), lift=0.22):
    a, b = np.asarray(a, float), np.asarray(b, float)
    long = np.linalg.norm(b - a)
    t = (b - a) / long
    s = np.array([0.0, 0.22, 0.52, long / 2, long - 0.52, long - 0.22, long])
    k = np.array([0.42, 0.9, 1.0, 1.0, 1.0, 0.9, 0.42])
    y = np.array([lift, lift * 0.28, 0, 0, 0, lift * 0.28, lift])
    c.rail(a + s[:, None] * t + np.stack([y * 0, y, y * 0], 1), w * k, h * k, m, out, profile=FLAT)


def bent_frame(c, v, at, way, side, span=(5.0, 5.0)):
    x, y, z = at
    yaw = math.atan2(-side[2], side[0])
    top = UNDER
    rng = c.rng
    with c.at(x, y, z, yaw):
        horn(c, (-1.95, top - 0.24, 0), (1.95, top - 0.24, 0), 0.46, 0.44, lift=0.26)
        feet = []
        for sx in (-1, 1):
            low = y + top - 0.45 - v.terrain.height(x, z)
            fx = sx * (1.05 + 0.15 * low)
            wx, wz = x + side[0] * fx, z + side[2] * fx
            foot = v.terrain.height(wx, wz) - y - 0.25
            feet.append((fx, foot))
            n = 3 if low < 8 else 4
            path = np.linspace((sx * 1.05, top - 0.4, 0), (fx, foot, 0), n)
            c.rail(path, 0.42, 0.42, WOOD, (0, 0, 1), 0.07, caps=(False, False))
            slab(c, (0.95, 0.5, 0.95), (fx, foot + 0.12, 0), STONE, rng.uniform(-0.2, 0.2))
            mound(c, fx, foot + 0.25, 0, 0.95, 0.8, 0.34, rng.uniform(0, 6), 6, 1, rng.randrange(9999))
        tall = top - 0.45 - max(feet[0][1], feet[1][1])
        tiers = max(1, int(round(tall / 4.6)))
        line = lambda sx, t: np.array((lerp(sx * 1.05, feet[(sx + 1) // 2][0], t), lerp(top - 0.45, feet[(sx + 1) // 2][1], t), 0.0))
        cuts = np.linspace(0.06, 0.9, tiers + 1)
        if tall > 2.6:
            for a, b in zip(cuts, cuts[1:]):
                for sz, (p, q) in ((1, (line(-1, a), line(1, b))), (-1, (line(1, a), line(-1, b)))):
                    c.rail([p + (0, 0, sz * 0.24), q + (0, 0, sz * 0.24)], 0.27, 0.1, WOOD, (0, 0, sz), profile=FLAT, caps=(False, False))
                p, q = line(-1, b), line(1, b)
                grow = unit(q - p) * 0.45
                c.rail([p - grow, q + grow], 0.3, 0.52, WOOD, (0, 0, 1), profile=FLAT)
        for sz, gap in ((-1, span[0]), (1, span[1])):
            reach = min(3.9, gap * 0.34)
            drop = min(reach * 0.95, tall * 0.5)
            if drop < 0.8:
                continue
            for sx in (-1, 1):
                k = drop / max(tall, 1)
                a = line(sx, k) + (0, 0, sz * 0.1)
                c.rail(np.array([a, lerp(a, np.array((sx * 0.98, top + 0.1, sz * reach)), 0.5) + (0, 0.1 * reach, -sz * 0.1 * reach), (sx * 0.98, top + 0.1, sz * reach)]), 0.24, 0.26, WOOD, (1, 0, 0), profile=FLAT, caps=(False, False))
    return feet


def rail_protos(v):
    c = Clay(31)
    c.rail([(-1.42, -0.24, 0), (1.42, -0.24, 0)], 0.3, 0.2, PALE, (0, 1, 0), profile=FLAT)
    for sx in (-1, 1):
        c.rail([(sx * 0.9, -0.14, 0), (sx * 1.16, -0.12, 0), (sx * 1.4, -0.15, 0)], [0.24, 0.32, 0.2], [0.06, 0.13, 0.05], SNOW, (0, 1, 0), profile=SLIM, skip=(4,), caps=(False, False))
    v.proto('dormente', c, reach=110, shadow=False)
    c = Clay(32)
    string_lights(c, (-2.7, 0, 0), (2.7, 0, 0), 0.55, 0.6, 0.062, n=9)
    v.proto('cordao', c, reach=170, shadow=False)
    v.mover('cordoes', ['cordao'], 'swing', axis='x', angle=0.16, period=2.7)
    c = Clay(33)
    path = catenary((-5.0, 0, 0), (5.0, 0, 0), 1.15, 15)
    c.tube(path, 0.016, IRON, 3, caps=(False, False))
    for q in range(1, 14):
        p = path[q]
        if q % 4 == 3:
            c.tube([p, p - (0, 0.2, 0)], 0.014, IRON, 3, caps=(False, False))
            lantern(c, p[0], p[1] - 0.42, p[2], 0.34, BULB, 0, snow=False)
        else:
            gem(c, p - (0, 0.08, 0), 0.07, BULB)
    v.proto('varal', c, reach=190, shadow=False)
    v.mover('varais', ['varal'], 'swing', axis='x', angle=0.13, period=3.3)


def hang(v, name, a, b, long, drop=0.0):
    a, b = np.asarray(a, float), np.asarray(b, float)
    mid = (a + b) / 2 - (0, drop, 0)
    span = float(np.linalg.norm((b - a)[[0, 2]]))
    v.place(name, tuple(float(q) for q in mid), math.atan2(-(b - a)[2], (b - a)[0]), span / long)


def trestle(v):
    q, s, way, side, total = loop()
    free = lambda k: not TUNNEL[0] - 0.4 < s[k] < TUNNEL[1] + 0.4
    p, _, _, _, picks = plan.bents()
    picks = sorted(k for k in picks if free(k) and q[k][1] - v.terrain.height(q[k][0], q[k][2]) > 1.7)
    c = Clay(510)
    heart = np.array((0.0, 0.0, -330.0))
    tops = []
    for i, k in enumerate(picks):
        before = (s[k] - s[picks[i - 1]]) % total
        after = (s[picks[(i + 1) % len(picks)]] - s[k]) % total
        bent_frame(c, v, q[k], way[k], side[k], (before, after))
        toward = 1 if side[k] @ (heart - q[k]) > 0 else -1
        tops.append((k, q[k] + side[k] * toward * 1.5 + (0, UNDER + 0.16, 0), q[k] - side[k] * toward * 1.5 + (0, UNDER + 0.16, 0)))
        if q[k][1] - v.terrain.height(q[k][0], q[k][2]) > 3:
            foot = v.terrain.height(q[k][0], q[k][2])
            v.collider('box', (q[k][0], foot + 1.6, q[k][2]), half=(2.15, 1.7, 0.35), yaw=math.atan2(-side[k][2], side[k][0]), surface='wood')
    for a, b in zip(tops, tops[1:] + tops[:1]):
        gap = (s[b[0]] - s[a[0]]) % total
        if 3.0 < gap < 14:
            hang(v, 'cordao' if gap < 8 else 'varal', a[1], b[1], 5.4 if gap < 8 else 10.0)
    v.clay(c, 'cavaletes')
    k0 = int(np.argmin(np.abs(s - TUNNEL[1]))) - 6
    k1 = int(np.argmin(np.abs(s - TUNNEL[0]))) + 6
    order = np.r_[np.arange(k0, len(q)), np.arange(0, k1 + 1)]
    fine = order[::8]
    c = Clay(511)
    up = (0, 1, 0)
    for off in (-0.72, 0.72):
        c.rail(q[fine] + side[fine] * off - (0, 0.07, 0), 0.1, 0.14, 'metal_brushed', up, profile=FLAT, caps=(False, False), skip=(3,))
    for off in (-0.98, 0.98):
        c.rail(q[fine] + side[fine] * off + (0, (BED + UNDER) / 2, 0), 0.38, BED - UNDER, WOOD, up, profile=FLAT, caps=(False, False), skip=(1,))
    rng = random.Random(8)
    run = []
    for n, k in enumerate(fine):
        run.append(q[k] + (0, -0.15, 0))
        if len(run) >= rng.randint(6, 16) or n == len(fine) - 1:
            if len(run) > 2:
                loaf(c, np.array(run), 0.98, 0.17, slim=True)
            run = run[-1:]
    v.clay(c, 'trilhos')
    open_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[order], axis=0), axis=1))]
    for d in np.arange(0.3, open_[-1] - 0.2, 0.82):
        k = order[int(np.searchsorted(open_, d))]
        v.place('dormente', tuple(float(e) for e in q[k]), math.atan2(-side[k][2], side[k][0]) + rng.uniform(-0.03, 0.03))
    return picks


def gatehouse(v, name, arc, outward, long, seed):
    at, way, _ = at_arc(arc)
    out = way * outward
    s = Site(v, name, (at[0], at[2]), math.atan2(out[0], out[2]), seed, y=float(at[1]))
    c = s.c
    wide, high, half = 3.5, 4.7, 3.0
    low = min(s.ground(x, z) for x in (-half, 0, half) for z in (0.3, -2, -4)) - 0.6
    for sx in (-1, 1):
        a, b = sorted((sx * wide / 2, sx * half))
        masonry(c, a, b, -0.6, high + 0.4, STONE, (1.0, 0.75), 0.22, w=0.1)
        with c.at(sx * half, 0, -long / 2, yaw=sx * math.pi / 2):
            masonry(c, -long / 2, long / 2, low, high + 0.3, STONE, (1.5, 0.95), 0.2, w=0.0)
    masonry(c, -half, half, low, -0.55, STONE, (1.4, 0.9), 0.22, w=0.1)
    slope = fit(half, 3.1, high + 0.5, 0.9, 1.4, 0.4, 8)
    r = roof(c, slope, -long, 0.1, (0.0, 0.9), 0.8, 0.2, seed=seed, thick=0.5, bare=1, boards=(False, True), crests=(1.3, 0), wall=half, inlay=GOLD, n=5, rows=3)
    line = lambda t: float(np.interp(abs(t), slope.p[:, 0], slope.p[:, 1])) - 0.12
    planks(c, -half, half, high + 0.3, line, WOOD, (0.4, 0.6), 0.05, 2, w=0.12)
    carved(c, (-half - 0.5, high + 0.42, 0.26), (half + 0.5, high + 0.42, 0.26), 0.44, 0.46)
    with c.at(0, -0.55, 0):
        portal(c, wide, high + 0.3, 0.16, STONE, 0.55, 0.62, 9)
    knot(c, (0, high + 2.0, 0.24), 1.15, GOLD, 0.12, 0.1)
    c.face([(-half + 0.1, -0.6, -1.3), (half - 0.1, -0.6, -1.3), (half - 0.1, high + 0.3, -1.3), (-half + 0.1, high + 0.3, -1.3)], 'matte_black', (0, 0, 1))
    for sx in (-1, 1):
        for y0, y1 in ((-0.55, high - 0.3),):
            c.face([(sx * wide / 2, y0, 0.1), (sx * wide / 2, y1, 0.1), (sx * wide / 2, y1, -1.3), (sx * wide / 2, y0, -1.3)], STONE, (-sx, 0, 0))
        bracket(c, sx * 2.45, 3.6, 0.2, 0.75, 0.7, 0.18)
        s.place('lampiao', (sx * 2.45, 3.45, 0.92), 0.0, 1.1)
        s.lamp((sx * 2.45, 2.6, 1.2), 60)
    s.lamp((0, 2.4, 1.6), 40, FLAME)
    return s


def railway(v):
    rail_protos(v)
    trestle(v)
    gatehouse(v, 'boca_leste', TUNNEL[0] + 0.3, -1, 7.5, 601)
    gatehouse(v, 'boca_norte', TUNNEL[1] - 0.3, 1, 9.0, 602)
