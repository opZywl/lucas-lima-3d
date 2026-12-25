from natal_site import *

LOG = 'planks_brown'
CREAM = 'plaster_warm'
OUT = {'log': 0.08, 'stone': 0.18}


def fit(half, rise, y, reach=1.1, curve=1.42, flare=0.45, n=9):
    slope = swoop(half + reach, rise + 0.6, curve, flare, n)
    return Slope(slope.p + (0, y - float(np.interp(half, slope.p[:, 0], slope.p[:, 1]))))


def lay(c, kind, x0, x1, y0, top, tone, reach, rough=False, cross=0.0):
    if kind == 'log':
        logs(c, x0, x1, y0, top, tone or LOG, 0.44 if not rough else 0.62, 2.0 if not rough else 3.2, reach - 0.06, cross)
    elif kind == 'stone':
        masonry(c, x0, x1, y0, top, tone or STONE, (1.25, 0.72) if not rough else (2.2, 1.2), 0.15, w=reach)
    elif kind == 'plaster':
        planks(c, x0, x1, y0, top, tone or CREAM, (1.2, 1.5) if not rough else (2, 2.6), 0.0, 1.3 if not rough else 2.4, w=reach)
    else:
        planks(c, x0, x1, y0, top, tone or WOOD, (0.3, 0.48) if not rough else (0.9, 1.4), 0.05, 1.6 if not rough else 2.6, w=reach)


def mini_roof(c, half, rise, y, z0, z1, seed=1, crest_=0.7, over=0.5, thick=0.3, inlay=None):
    slope = fit(half, rise, y, 0.45, 1.35, 0.2, 7)
    r = roof(c, slope, z0, z1, (0.0, over), 0.4, 0.14, row=0.5, wide=0.55, thick=thick, bare=1, seed=seed, boards=(False, True), crests=(crest_, 0), n=2, rows=2, board=0.3, eave=0.2, inlay=inlay)
    return slope, r


def porch(s, x, w, deep, high, base=0.0, seed=1, crest_=0.8, rise=1.7, rail=True):
    c, half = s.c, w / 2
    with c.at(x, 0, 0):
        slope, r = mini_roof(c, half, rise, high + 0.1, -0.2, deep, seed, crest_)
        top = lambda u: float(np.interp(abs(u), slope.p[:, 0], slope.p[:, 1])) - 0.1
        planks(c, -half, half, high, top, WOOD, (0.3, 0.45), 0.04, 2, w=deep - 0.2)
        for sx in (-1, 1):
            bar(c, (sx * (half - 0.05), base, deep - 0.18), (sx * (half - 0.05), high + 0.1, deep - 0.18), 0.28, 0.28, WOOD)
            bar(c, (sx * (half - 0.05), base, deep - 0.33), (sx * (half - 0.05), high + 0.1, deep - 0.33), 0.28, 0.02, WOOD, (0, 0, -1))
            slab(c, (0.46, 0.4, 0.46), (sx * (half - 0.05), base, deep - 0.18), STONE)
            bent(c, (sx * (half - 0.1), high - 0.75, deep - 0.18), (sx * (half - 0.85), high, deep - 0.18), 0.17, 0.18, (sx * 0.12, 0.12, 0), WOOD, n=4, plain=True)
        carved(c, (-half - 0.35, high, deep - 0.14), (half + 0.35, high, deep - 0.14), 0.3, 0.32, size=0.9)
        if base > 0.1:
            slab(c, (w + 0.2, base, deep), (0, 0, deep / 2 - 0.1), STONE)
            steps(c, 0, deep - 0.1, min(2.2, w), base)
        if rail:
            for sx in (-1, 1):
                for k in (0.5, 0.95):
                    bar(c, (sx * (half - 0.05), base + k, 0.1), (sx * (half - 0.05), base + k, deep - 0.3), 0.09, 0.1, WOOD, (0, 1, 0))
                loaf(c, [(sx * (half - 0.05), base + 1.0, 0.1), (sx * (half - 0.05), base + 1.0, deep - 0.3)], 0.2, 0.14, slim=True)
    return r


def dormer(s, slope, u, v, w=1.5, h=1.5, side=1, seed=1):
    c = s.c
    x, y = (float(q) for q in slope.at(v))
    with c.at(0, 0, u, yaw=math.pi / 2 * side):
        half = w / 2 + 0.12
        planks(c, -half, half, y - 0.4, y + h + 0.1, WOOD, (0.3, 0.44), 0.03, 2, w=x + 0.05)
        for sx in (-1, 1):
            with c.at(sx * half, 0, x - 1.1, yaw=sx * math.pi / 2):
                planks(c, -1.15, 1.15, y - 0.4, y + h + 0.1, WOOD, (0.7, 0.9), 0.0, 3)
        inner = fit(half, 1.25, y + h + 0.1, 0.38, 1.3, 0.12, 6)
        top = lambda q: float(np.interp(abs(q), inner.p[:, 0], inner.p[:, 1])) - 0.08
        planks(c, -half, half, y + h + 0.1, top, WOOD, (0.3, 0.44), 0.03, 2, w=x + 0.05)
        window(c, 0, y + 0.12, w - 0.45, h - 0.2, 'flat', bars=(1, 2), z=x + 0.07, shut=None)
        roof(c, inner, x - 2.6, x + 0.05, (0.0, 0.42), 0.25, 0.08, row=0.5, wide=0.55, thick=0.27, bare=1, seed=seed, boards=(False, True), crests=(0.5, 0), n=2, rows=2, board=0.24, eave=0.16, inlay=None)


def turret(s, x, z, r, y0, y1, cap=4.2, tone=None, kind='plank', seed=1, stone=1.4, windows=((0.0, 0.5),), light=True):
    c = s.c
    with c.at(x, 0, z):
        full = TAU * r
        fold = round_fold(lambda v: np.full(np.shape(v), r + 0.08), r)
        masonry(c, 0, full, y0, y0 + stone, STONE, (0.8, 0.5), 0.14, fold)
        planks(c, 0, full, y0 + stone, y1, tone or WOOD, (0.4, 0.55), 0.05, 1.8, round_fold(lambda v: np.full(np.shape(v), r), r))
        for y in (y0 + stone + 0.05, y1 - 0.1):
            c.lathe([(r - 0.05, y - 0.14), (r + 0.16, y - 0.12), (r + 0.16, y + 0.12), (r - 0.05, y + 0.14)], WOOD, 14)
        for a, k in windows:
            with c.at(yaw=a):
                window(c, 0, lerp(y0 + stone, y1, k) - 0.6, 0.8, 1.25, 'flat', bars=(1, 2), z=r + 0.02)
        slope = swoop(r + 0.75, cap, 1.5, 0.35, 8, 0.05)
        slope = Slope(slope.p + (0, y1 - 0.02 - slope.p[-1, 1]))
        cone(c, slope, seed)
        finial(c, (0, float(slope.p[0, 1]) - 0.1, 0), 1.2)


def cone(c, slope, seed=1, n=16, bare=1, thick=0.36, row=0.55, wide=0.6, start=0.25, soffit=WOOD, eave=0.22):
    length = slope.length

    def fold(u, v, w):
        v = np.asarray(v, float)
        r, y = slope.at(v)
        nx, ny = slope.normal(v)
        r = r + nx * w
        return np.stack(np.broadcast_arrays(np.sin(u) * r, y + ny * w, np.cos(u) * r), -1).astype(float)

    wider = lambda v: wide / max(0.1, float(slope.at(v)[0]))
    shingles(c, fold, lambda v: 0.0, lambda v: TAU, length, WOOD, row, lambda v: min(TAU / 6, wider(v)), 0.1, tail=0.05, first=length - row * bare)
    vs = np.linspace(0, length, 4)
    a = np.linspace(0, TAU, n + 1)
    c.sheet(np.stack([fold(a, np.full(n + 1, v), np.full(n + 1, -0.12)) for v in vs]), soffit, (0, -1, 0))
    c.sheet(np.stack([fold(a, np.full(n + 1, length), np.zeros(n + 1)), fold(a, np.full(n + 1, length), np.full(n + 1, -0.12))]), soffit, (0, 0, 1))
    ring_blanket(c, slope, 0, 0, thick, eave, n, 2.0, 4, seed, start)


def finial(c, at, h=1.4, m=GOLD, r=0.09):
    c.lathe_at(at, [(r * 1.5, 0), (r * 1.6, 0.1 * h), (r * 0.7, 0.24 * h), (r * 1.9, 0.42 * h), (r * 0.6, 0.6 * h), (0.012, h)], m, 7)


def house(s, w=8.0, d=9.0, front='gable', base=0.7, floors=(('log', 3.0, None),), rise=4.6, door_x=0.0, door_=(1.3, 2.35), shut='planks_red', windows=None, porch_=None, balcony_=None, chim=(0.25, -0.6), attic=('plank', None), dormers=(), crest_=1.25, thick=0.44, curve=1.42, flare=0.45, over=1.1, braces=True, bites=None, smoke=1.0, inlay=PALE, turrets=(), tie_=True, sag=0.45, box_=None, glass=GLOW, lower=(0.95, 1.2), cross=0.34, ornament=True, back_=True):
    c = s.c
    gable = front == 'gable'
    half = (w if gable else d) / 2
    top = base + sum(f[1] for f in floors)
    slope = fit(half, rise, top + 0.12, over, curve, flare)
    line = lambda t: float(np.interp(abs(t), slope.p[:, 0], slope.p[:, 1])) - 0.13
    s.line, s.top, s.slope = line, top, slope
    door_top = base + door_[1]
    if base > 0.15:
        stone_base(c, w, d, base, 0.2, gaps=[(door_x - door_[0] / 2 - 0.3, door_x + door_[0] / 2 + 0.3)])
        planks(c, door_x - door_[0] / 2 - 0.3, door_x + door_[0] / 2 + 0.3, 0, base, WOOD, (0.3, 0.5), 0.0, 2, w=0.02)
    for q in range(4):
        wide, reach = (w, d / 2) if q % 2 == 0 else (d, w / 2)
        peak = gable == (q % 2 == 0)
        rough = q == 2
        with c.at(0, 0, -d / 2):
            with c.at(yaw=q * math.pi / 2):
                y = base
                for i, (kind, tall, tone) in enumerate(floors):
                    lay(c, kind, -wide / 2, wide / 2, y - 0.03, y + tall + 0.03, tone, reach, rough, cross if kind == 'log' and q in (0, 2) else (cross * 0.9 if kind == 'log' else 0))
                    if kind == 'plaster':
                        frame_wall(c, wide, y, y + tall, 1, posts=max(3, int(wide / 2.2) + 1) if not rough else 3, z=reach, braces=braces and not rough, ends=q in (0, 1, 3))
                    elif q != 2 and i:
                        carved(c, (-wide / 2 - 0.35, y, reach + 0.1), (wide / 2 + 0.35, y, reach + 0.1), 0.3, 0.32, size=0.9, step=3)
                    if kind == 'plank':
                        for sx in (-1, 1):
                            bar(c, (sx * (wide / 2 - 0.02), y, reach + 0.05), (sx * (wide / 2 - 0.02), y + tall, reach + 0.05), 0.24, 0.16, WOOD)
                    y += tall
                if peak:
                    lay(c, attic[0], -wide / 2, wide / 2, top - 0.05, line, attic[1], reach, rough)
                    if not rough:
                        carved(c, (-wide / 2 - 0.45, top, reach + 0.12), (wide / 2 + 0.45, top, reach + 0.12), 0.34, 0.36, size=0.95, step=3)
                        room = line(0) - top
                        if room > 2.3:
                            window(c, 0, top + 0.42, 1.0, min(1.5, room - 1.4), 'arch' if s.seed % 2 else 'flat', glass, z=reach + 0.03, shut=shut if q == 0 else None, snow=q == 0)
                        if q == 0 and ornament and room > 3.4:
                            knot(c, (0, top + min(1.5, room - 1.4) + 1.25, reach + 0.09), 0.95)
                if q in (1, 3):
                    y = base
                    for i, (kind, tall, tone) in enumerate(floors):
                        for x in ((-d * 0.24, d * 0.24) if d > 7.5 else (0,)):
                            window(c, x, y + tall * 0.3, lower[0], min(lower[1], tall * 0.45), 'flat', glass, z=reach + OUT.get(kind, 0.03), shut=shut if i or kind != 'log' else None)
                        y += tall
                if rough and back_:
                    window(c, wide * 0.2, base + 1.1, 0.9, 1.0, 'flat', glass, z=reach + 0.18, snow=False)
    y = base
    for i, (kind, tall, tone) in enumerate(floors):
        spots = (windows or {}).get(i)
        if spots is None:
            spots = [x for x in (np.linspace(-w / 2, w / 2, 7)[1::2] if w > 7 else np.linspace(-w / 2, w / 2, 5)[1::2]) if i or abs(x - door_x) > door_[0] / 2 + 0.9]
        for x in spots:
            window(c, x, y + tall * 0.3, lower[0] * 1.05, min(lower[1] * 1.08, tall * 0.48), 'flat', glass, bars=(1, 2), z=OUT.get(kind, 0.04), shut=shut, box_=box_ if i == 0 else None)
        y += tall
    if gable:
        r = roof(c, slope, -d, 0, seed=s.seed, bites=bites or (), thick=thick, crests=(crest_, 0.7), rafters=3, wall=half, inlay=inlay, sag=sag)
        s.roof, s.turned = r, False
        edges = [(p, sx * math.pi / 2) for sx in (-1, 1) for p in eave_points(r, sx)]
        for v in dormers:
            dormer(s, slope, v[0], v[1], side=v[2], seed=s.seed + 5)
    else:
        with c.at(0, 0, -d / 2, yaw=math.pi / 2):
            r = roof(c, slope, -w / 2, w / 2, (0.8, 0.8), 0.7, sag, seed=s.seed, bites=bites or (), thick=thick, crests=(crest_, crest_), rafters=3, wall=half, inlay=inlay)
            for v in dormers:
                dormer(s, slope, v[0], v[1], side=v[2], seed=s.seed + 5)
        s.roof, s.turned = r, True
        edges = []
        for side in (-1, 1):
            for p in eave_points(r, side):
                edges.append((np.array((p[2], p[1], -p[0] - d / 2)), 0.0 if side < 0 else math.pi))
    for p, yaw in edges:
        if s.rng.random() < 0.8:
            s.place('gelo_a' if s.rng.random() < 0.5 else 'gelo_b', tuple(p), yaw, s.rng.uniform(0.75, 1.3))
    if chim:
        along, off = chim
        cx, cz = (off * half * 0.9, -d * (0.5 + along)) if gable else (w * along, -d / 2 + off * half * 0.9)
        low = line(off * half * 0.9) - 0.6
        high = line(0) + 1.15
        chimney(c, cx, cz, low, high, 0.95, seed=s.seed)
        if smoke:
            s.point('smoke', (cx, high + 0.9, cz), size=smoke)
    if porch_:
        porch(s, door_x, seed=s.seed + 3, base=base, **porch_)
    elif base > 0.15:
        slab(c, (door_[0] + 1.1, base, 1.15), (door_x, 0, 0.62), STONE)
        steps(c, door_x, 1.15, door_[0] + 0.5, base)
    door(c, door_x, base, *door_, z=0.05 if floors[0][0] != 'stone' else 0.16)
    if balcony_:
        balcony(c, **balcony_)
    for t in turrets:
        turret(s, seed=s.seed + 9, **t)
    s.lamp((door_x + 0.9, base + 2.1, 0.85), 26)
    s.solid((w + 0.4, top + 1.5, d), (0, 0, -d / 2))
    return s


def snug(s, w, d, sides=(1, 3), h=0.55, wide=1.5):
    c = s.c
    for q in sides:
        reach, long = (w / 2, d) if q in (1, 3) else (d / 2, w)
        with c.at(0, 0, -d / 2, yaw=q * math.pi / 2):
            xs = np.linspace(-long / 2 - 0.3, long / 2 + 0.3, max(4, int(long / 1.7)))
            bank(c, [(x, 0, reach + 0.42 + 0.12 * math.sin(x * 1.3 + s.seed)) for x in xs], wide, h * (1 + 0.2 * math.sin(s.seed + q)), seed=s.seed + q, bias=-0.6)
