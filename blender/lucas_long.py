from lucas_towers import *


def clinker(c, fold, u0, u1, rows, m=WOOD, length=(3.2, 5.4), lift=0.12, step=1.6, ends=None):
    rng = c.rng
    for k in range(len(rows) - 1):
        low, high = rows[k], rows[k + 1]
        a, b = (u0, u1) if ends is None else ends(k)
        cuts = [a]
        while cuts[-1] < b - length[0] * 0.7:
            cuts.append(cuts[-1] + rng.uniform(*length))
        cuts[-1] = b
        for p, q in zip(cuts, cuts[1:]):
            n = max(2, int(math.ceil((q - p) / step)) + 1)
            us = np.linspace(p + 0.012, q - 0.012, n)
            out = lift * rng.uniform(0.8, 1.25)
            edge = fold(us, np.full(n, low), np.full(n, out))
            top = fold(us, np.full(n, high) , np.full(n, 0.0))
            under = fold(us, np.full(n, low), np.full(n, -0.03))
            wide = float(np.linalg.norm(edge - top, axis=1).mean())
            u, v0, v1 = c.strip(m, us - us[0], wide)
            probe = fold(us[0], low, 1.0) - fold(us[0], low, 0.0)
            for one, two, near, far, want in ((edge, top, v0, v1, probe), (under, edge, v0, lerp(v0, v1, 0.15), fold(us[0], low - 0.01, 0.0) - fold(us[0], low, 0.0))):
                start = c.put(np.concatenate([one, two]))
                i = np.arange(n - 1) + start
                index = np.stack([i, i + 1, i + 1 + n, i + n], 1)
                uv = np.stack([np.stack([u[:-1], np.full(n - 1, near)], 1), np.stack([u[1:], np.full(n - 1, near)], 1), np.stack([u[1:], np.full(n - 1, far)], 1), np.stack([u[:-1], np.full(n - 1, far)], 1)], 1)
                if np.cross(one[1] - one[0], two[0] - one[0]) @ want < 0:
                    index, uv = index[:, ::-1], uv[:, ::-1]
                c.quads(index, uv, m)


def boat_hall(s, L=23.0, B=5.8, H=9.6, base=2.5, sheer=4.4, glass='window_white'):
    c, h = s.c, L / 2
    reach = lambda u: np.clip(np.abs(np.asarray(u, float)) / h, 0, 1)
    beam_ = lambda u: B * np.clip(1 - reach(u) ** 2.5, 0, 1) ** 0.72 + 0.14
    lip = lambda u: 1.5 * reach(u) ** 2.4
    keel = lambda u: H + sheer * reach(u) ** 2.6

    def fold(u, v, w):
        a = np.clip(np.asarray(v, float), -0.05, 1) * math.pi / 2
        b, t, k = beam_(u), lip(u), keel(u)
        nz, ny = np.cos(a), np.sin(a)
        z = b * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.86 + np.asarray(w) * nz
        y = base + t + (k - t) * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.94 + np.asarray(w) * ny
        return np.stack(np.broadcast_arrays(np.asarray(u, float), y, z), -1).astype(float)

    with c.at(0, 0, -B - 0.3):
        rows = np.linspace(0, 1, 12)
        clinker(c, fold, -h, h, rows, lift=0.2)
        with c.at(scale=(1, 1, -1)):
            clinker(c, fold, -h, h, np.linspace(0, 1, 8), length=(6, 9), step=2.4)
        us = np.linspace(-h, h, 17)
        for side in (1, -1):
            rim = np.stack([us, base + lip(us) + 0.02, side * (beam_(us) + 0.06)], 1)
            c.rail(rim, 0.44, 0.36, WOOD, (0, 0, side), 0.06, caps=(True, True))
            if side > 0:
                led(c, rim + (0, -0.24, 0.12), 0.09, 0.08, (0, 0, 1))
            wall = lambda u, v, w, side=side: np.stack(np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float) * (1 + lip(u) / base), side * (beam_(u) - 0.55 + np.asarray(w))), -1).astype(float)
            span = h * 0.965
            if side > 0:
                masonry(c, -span, -1.9, 0, base, STONE, (1.2, 0.8), 0.22, wall)
                masonry(c, 1.9, span, 0, base, STONE, (1.2, 0.8), 0.22, wall)
            else:
                skin(c, wall, np.linspace(-span, span, 9), (0, base), 0.1, STONE)
        ridge = np.stack([us, base + keel(us) + 0.1, np.zeros(17)], 1)
        c.rail(ridge, 0.5, 0.56, WOOD, (0, 1, 0), 0.08)
        led(c, ridge + (0, 0.32, 0), 0.11, 0.09, (0, 1, 0))
        for side in (-1, 1):
            top = base + H + sheer
            stem = np.array([(side * (h - 0.5), 0.0, 0), (side * (h - 0.15), base + 0.8, 0), (side * (h + 0.1), base + H * 0.55, 0), (side * (h + 0.25), top - 1.0, 0), (side * (h + 0.75), top + 1.6, 0), (side * (h + 1.7), top + 3.1, 0), (side * (h + 2.7), top + 3.3, 0), (side * (h + 3.0), top + 2.6, 0)])
            path = smooth_path(stem, 3)
            c.rail(path, 0.62, np.linspace(0.8, 0.42, len(path)), WOOD, (side, 0.2, 0), 0.1)
            led(c, path[6:] + (side * 0.34, 0.1, 0), 0.08, 0.07, (side, 0.6, 0))
            for y in (base + 1.2, base + H * 0.6, top - 0.4):
                c.box((1.0, 0.2, 0.86), (side * (h + 0.1), y, 0), IRON, c=0.03)
        for x in (-h * 0.62, -h * 0.4, h * 0.4, h * 0.62):
            v = 0.33
            p = fold(x, v, 0.1)
            a = v * math.pi / 2
            with c.at(p[0], p[1] - 0.72, p[2] + 0.2, pitch=-a * 0.82):
                window(c, 0, 0, 1.6, 1.6, 'round', 'window_warm' if abs(x) > h * 0.5 and x < 0 else glass, 0.3, 0.5, (1, 1), z=0.12)
        front = B + 1.5
        porch(s, 5.0, 4.4, front, 3.6, glass)
    s.solid((L * 0.86, 12, B * 1.9), (0, 0, -B - 0.3))
    return base + H + sheer


def porch(s, w, wall, z, depth, glass, rise=4.4, door_=(2.6, 3.6)):
    c, half = s.c, w / 2
    slope = swoop(half + 0.9, rise, 1.35, 0.3)
    slope = Slope(slope.p + (0, wall + 0.2 - float(np.interp(half, slope.p[:, 0], slope.p[:, 1]))))
    roof_y = lambda x: float(np.interp(abs(x), slope.p[:, 0], slope.p[:, 1]))
    planks(c, -half, half, 0, lambda x: roof_y(x) - 0.12, WOOD, (0.4, 0.6), 0.06, 1.8, w=z)
    for sx in (-1, 1):
        post(c, sx * half, z + 0.12, 0, wall + 0.2, 0.56, bands=(0.5, wall - 0.5), foot=True)
        with c.at(sx * half, 0, z - depth / 2, yaw=sx * math.pi / 2):
            planks(c, -depth / 2, depth / 2, 0, wall + 0.1, WOOD, (0.7, 1.0), 0.05, 2.6)
    carved(c, (-half - 0.6, wall, z + 0.2), (half + 0.6, wall, z + 0.2), 0.46, 0.5)
    gable_roof(c, slope, z - depth, z, (0.0, 0.7), 0.9, 0.35, row=0.85, wide=0.9, finial=1.3, board=0.42, ridge_w=0.34, n=6)
    window(c, 0, wall + 0.45, 1.3, 1.3, 'round', glass, 0.22, 0.3, (1, 1), z=z + 0.05)
    door(c, 0, 0, *door_, z=z + 0.06)


def longhouse(s, w=22.0, d=10.0, base=1.5, wall=4.4, rise=8.6, dormers=(-6.4, 0, 6.4), glass='window_white', bays=6, chimneys=(-3.2, 7.4), arcade_=True):
    c, half = s.c, w / 2
    slope = swoop(d / 2 + 1.7, rise + 1.2, 1.35, 0.5)
    slope = Slope(slope.p + (0, base + wall + 0.2 - float(np.interp(d / 2, slope.p[:, 0], slope.p[:, 1]))))
    roof_y = lambda x: float(np.interp(abs(x), slope.p[:, 0], slope.p[:, 1]))
    stone_base(c, w, d, base, 0.3, (1.2, 0.75), gaps=[(-1.8, 1.8)])
    planks(c, -half, half, base - 0.05, base + wall + 0.1, WOOD, (0.45, 0.72), 0.07, 2.0)
    planks(c, -1.8, 1.8, 0, base, WOOD, (0.4, 0.6), 0.05, 2)
    frame_wall(c, w, base + 0.15, base + wall, 1, posts=bays + 1, thick=0.5)
    for q in range(bays):
        x = lerp(-half, half, (q + 0.5) / bays)
        if abs(x) > 1.9 or bays % 2:
            if abs(x) > 1.0:
                window(c, x, base + wall * 0.24, 1.5, wall * 0.5, 'arch', 'window_warm' if s.rng.random() < 0.25 else glass, 0.2, 0.26, (1, 2), z=0.06)
    with c.at(0, 0, -d / 2, yaw=math.pi / 2):
        for sz in (-1, 1):
            with c.at(0, 0, sz * half, yaw=0 if sz > 0 else math.pi):
                planks(c, -d / 2, d / 2, 0, lambda x: roof_y(x) - 0.12, WOOD, (0.9, 1.3), 0.06, 2.6)
                carved(c, (-d / 2 - 0.4, base + wall, 0.16), (d / 2 + 0.4, base + wall, 0.16), 0.4, 0.42)
                window(c, 0, base + wall + 0.8, 2.0, 2.8, 'point', glass, 0.24, 0.3, (1, 2), z=0.06)
        gable_roof(c, slope, -half, half, (1.0, 1.0), 1.4, 1.0, row=0.9, wide=0.95, finial=2.2, back_line=True, dull=1)
    with c.at(0, 0, -d, yaw=math.pi):
        planks(c, -half, half, 0, base + wall + 0.1, WOOD, (1.6, 2.2), 0.05, 3)
    for x in dormers:
        y = base + wall + 1.0
        inner = swoop(1.75, 3.0, 1.25, 0.25)
        inner = Slope(inner.p + (0, y + 2.3 - float(np.interp(1.25, inner.p[:, 0], inner.p[:, 1]))))
        top = lambda u, inner=inner: float(np.interp(abs(u), inner.p[:, 0], inner.p[:, 1]))
        with c.at(x, 0, 0.35):
            planks(c, -1.25, 1.25, y - 0.6, lambda u: top(u) - 0.1, WOOD, (0.35, 0.5), 0.05, 2)
            for sx in (-1, 1):
                with c.at(sx * 1.25, 0, -1.3, yaw=sx * math.pi / 2):
                    planks(c, -1.3, 1.3, y - 0.6, y + 2.2, WOOD, (0.6, 0.9), 0.04, 3)
            window(c, 0, y + 0.1, 1.3, 2.1, 'arch', 'window_warm' if s.rng.random() < 0.3 else glass, 0.18, 0.24, (1, 1), z=0.05)
            gable_roof(c, inner, -3.4, 0, (0, 0.6), 0.5, 0.15, row=0.9, wide=0.95, finial=1.0, board=0.34, ridge_w=0.28, n=5)
    for x in chimneys:
        top = roof_y(0) + 1.8
        chimney(c, x, -d / 2 - 1.4, roof_y(2.4), top, 1.3)
        s.point('smoke', (x, top + 0.9, -d / 2 - 1.4), size=1.0)
    if arcade_:
        porch(s, 4.6, 4.0, 1.9, 2.0, glass, 3.6)
    s.solid((w + 0.6, base + wall, d), (0, 0, -d / 2))
    return roof_y(0)


def rack(c, x, z, yaw=0.0, w=0.9, h=2.7, d=1.0, rows=9):
    with c.at(x, 0, z, yaw):
        c.box((w, h, d), (0, 0.06, 0), 'matte_black', c=0.03)
        for q in range(rows):
            y = 0.35 + q * (h - 0.55) / rows
            c.slab((w * 0.86, (h - 0.55) / rows * 0.72, 0.03), (0, y, d / 2 + 0.005), IRON, skip=('bottom', 'back'))
            n = c.rng.randrange(1, 4)
            x0 = -w * 0.36
            for k in range(n):
                long = c.rng.choice((0.05, 0.05, 0.16, 0.3))
                c.slab((long, 0.035, 0.02), (x0 + long / 2, y + 0.08, d / 2 + 0.035), LINE, skip=('bottom', 'back', 'left', 'right'))
                x0 += long + 0.05


def workshop(s, w=15.5, d=14.0, base=1.6, wall=6.4, rise=9.2, open_=(6.8, 4.8), glass='window_white', racks=True):
    c, half = s.c, w / 2
    ow, oh = open_[0] / 2, open_[1]
    slope = swoop(half + 1.6, rise + 1.0, 1.38, 0.5)
    slope = Slope(slope.p + (0, base + wall + 0.2 - float(np.interp(half, slope.p[:, 0], slope.p[:, 1]))))
    roof_y = lambda x: float(np.interp(abs(x), slope.p[:, 0], slope.p[:, 1]))
    top, peak = base + wall, roof_y(0)
    stone_base(c, w, d, base, 0.35, gaps=[(-ow - 0.3, ow + 0.3)])
    for a, b in ((-half, -ow), (ow, half)):
        planks(c, a, b, base - 0.05, lambda x: roof_y(x) - 0.15, WOOD, (0.42, 0.66), 0.08, 2.0)
    planks(c, -ow, ow, oh, lambda x: roof_y(x) - 0.15, WOOD, (0.42, 0.66), 0.08, 2.0)
    for sx in (-1, 1):
        with c.at(sx * half, 0, -d / 2, yaw=sx * math.pi / 2):
            planks(c, -d / 2, d / 2, base - 0.05, top + 0.1, WOOD, (0.8, 1.2), 0.07, 2.6)
            for q in (-0.25, 0.25):
                window(c, d * q, base + wall * 0.35, 1.2, 2.2, 'flat', glass, bars=(1, 2))
        post(c, sx * (half - 0.05), 0.12, base, top, 0.6, wall=False)
        post(c, sx * (ow + 0.3), 0.16, 0, oh + 0.3, 0.62, bands=(0.6, oh - 0.7), foot=True)
        bent(c, (sx * (ow + 0.1), oh - 1.5, 0.2), (sx * (ow - 1.7), oh, 0.2), 0.34, 0.36, (sx * 0.2, 0.3, 0), WOOD, n=5)
        with c.at(sx * (ow + 1.95), 0, 0.42):
            planks(c, -1.55, 1.55, 0.1, oh - 0.1, PALE, (0.32, 0.5), 0.04, 2.0)
            for y in (0.7, oh - 0.7):
                bar(c, (-1.5, y, 0.08), (1.5, y, 0.08), 0.22, 0.1)
            bar(c, (-1.45, 0.8, 0.07), (1.45, oh - 0.8, 0.07), 0.2, 0.08)
        window(c, sx * (half * 0.66), top - 2.0 + 0.9, 1.3, 1.9, 'flat', glass, 0.16, 0.22, (1, 1), z=0.05)
    c.beam((-half + 0.2, oh + 0.34, 0.5), (half - 0.2, oh + 0.34, 0.5), 0.2, 0.16, IRON, step=3)
    carved(c, (-half - 0.6, oh + 0.75, 0.16), (half + 0.6, oh + 0.75, 0.16), 0.5, 0.5)
    carved(c, (-half - 0.6, top, 0.16), (half + 0.6, top, 0.16), 0.46, 0.46)
    with c.at(0, 0, -d, yaw=math.pi):
        planks(c, -half, half, 0, lambda x: roof_y(x) - 0.15, WOOD, (1.4, 2.0), 0.05, 4)
    gable_roof(c, slope, -d, 0, (0.8, 1.2), 1.4, 1.0, row=0.9, wide=0.95, rafters=6, wall=half, finial=2.2)
    back = -7.0
    skin(c, lambda u, v, k: np.stack(np.broadcast_arrays(u, v, back + np.asarray(k)), -1).astype(float), np.linspace(-half + 0.3, half - 0.3, 7), np.linspace(0, top, 4), 0, WOOD, turned=True)
    for sx in (-1, 1):
        skin(c, lambda u, v, k, sx=sx: np.stack(np.broadcast_arrays(sx * (half - 0.4 - np.asarray(k)), v, u), -1).astype(float), np.linspace(back, -0.1, 4), np.linspace(0, top, 4), 0, WOOD, turned=True)
    for x in (-4.4, 0, 4.4):
        c.beam((x, top - 0.6, back), (x, top - 0.6, -0.1), 0.34, 0.4, WOOD, (0, 1, 0), step=3)
    if racks:
        for x in (-3.0, 3.0):
            for q in range(3):
                rack(c, x + (0.35 if x < 0 else -0.35) * 0, -1.9 - q * 1.05 - 0.4, math.pi / 2 if x < 0 else -math.pi / 2)
        for x in np.linspace(-4.6, 4.6, 6):
            rack(c, x, back + 0.62, rows=11, h=3.4)
    r = half * 0.3
    y = top + 0.7 + r
    a = np.linspace(0, TAU, 25)
    ring = np.stack([np.cos(a), np.sin(a), np.zeros(25)], 1)
    c.disc(r * 1.02, (0, y, 0.14), 'window_white', 24)
    c.rail(ring * (r + 0.14) + (0, y, 0.34), 0.42, 0.62, WOOD, (0, 0, 1), 0.06, caps=(False, False), skip=(0, 6, 7))
    led(c, ring * (r + 0.42) + (0, y, 0.52), 0.08, 0.08)
    for q in range(3):
        with c.at(0, y, 0.62, roll=q * math.pi / 3 + 0.3):
            bar(c, (-r, 0, 0), (r, 0, 0), 0.12, 0.1, IRON)
    s.mover('helice', ['helice'], 'spin', (0, y, 0.34), axis='z', speed=1.1)
    s.solid((half - ow, top, d), (-(half + ow) / 2, 0, -d / 2))
    s.solid((half - ow, top, d), ((half + ow) / 2, 0, -d / 2))
    s.solid((ow * 2, top, d + back), (0, 0, back - (d + back) / 2))
    return peak


def fan(hub, r=2.25):
    c = Clay(7)
    c.tube([(0, 0, -0.12), (0, 0, 0.16)], 0.42, IRON, 12)
    for q in range(5):
        with c.at(roll=q * TAU / 5):
            t = np.linspace(0, 1, 5)
            root = np.stack([lerp(-0.12, -0.5, t), lerp(0.3, r, t), lerp(0.12, 0.05, t)], 1)
            edge = np.stack([lerp(0.18, 0.62, t), lerp(0.3, r * 0.94, t), lerp(-0.12, -0.06, t)], 1)
            c.sheet(np.stack([root, edge]), 'metal_plate', (0, 0, 1))
            c.sheet(np.stack([root, edge]) - (0, 0, 0.01), 'metal_plate', (0, 0, -1))
    hub.proto('helice', c, shadow=False)


def dome_tower(s, radius=5.6, stone=9.5, roof=6.4, glass='window_white'):
    c = s.c
    swell = lambda v: radius * (1 + 0.14 * np.clip(1 - np.asarray(v, float) / (stone * 0.6), 0, 1) ** 2)
    fold = round_fold(swell, radius)
    full = TAU * radius
    with c.at(0, 0, -radius):
        masonry(c, 1.7, full - 1.7, 0, 4.0, STONE, (1.5, 0.9), 0.26, fold)
        masonry(c, 0, full, 4.0, stone, STONE, (1.6, 0.95), 0.24, fold)
        for q, a in enumerate((-1.25, -0.65, 0.65, 1.25)):
            with c.at(yaw=a):
                window(c, 0, 4.6 if q % 3 else 5.6, 1.1, 2.6, 'arch', glass if q else 'window_warm', 0.26, 0.36, (1, 2), z=radius + 0.32)
        ring_deck(c, stone, radius - 0.3, radius + 1.7, posts=16)
        r = radius + 0.25
        drum = round_fold(lambda v: np.full(np.shape(v), r - 0.1), r)
        planks(c, 0, TAU * r, stone, stone + 2.4, WOOD, (0.6, 0.9), 0.06, 2.4, drum)
        for q in range(10):
            with c.at(yaw=(q + 0.5) * TAU / 10):
                window(c, 0, stone + 0.75, 1.0, 1.1, 'arch', glass, 0.14, 0.2, (1, 0), z=r - 0.06, sill=False)
        hoop(c, stone + 2.45, r, 0.36, 0.2, WOOD, 24)
        t = np.linspace(0.02, 1, 10)
        dome = Slope(np.stack([np.sin(t * math.pi / 2) * (r + 0.55), stone + 2.5 + np.cos(t * math.pi / 2) * roof], 1))
        cone_roof(c, dome, row=0.95, wide=1.0, n=26)
        for q in range(8):
            with c.at(yaw=q * TAU / 8 + 0.3):
                p = np.stack([np.zeros(8), dome.at(np.linspace(0.3, dome.length, 8))[1] + 0.12, dome.at(np.linspace(0.3, dome.length, 8))[0] + 0.1], 1)
                c.rail(p, 0.24, 0.2, WOOD, (0, 0.4, 1), 0.04, caps=(False, False))
        with c.at(0, stone + 2.6, 0, yaw=-0.42):
            tilt = 0.62
            with c.at(0, roof * 0.55, 1.0, pitch=-tilt):
                c.tube([(0, 0, -0.5), (0, 0, 4.6), (0, 0, 4.7), (0, 0, 6.6)], [0.72, 0.72, 0.86, 0.86], 'matte_black', 14, caps=(False, False))
                for z in (2.6, 4.7, 6.5):
                    c.tube([(0, 0, z), (0, 0, z + 0.16)], 0.93, IRON, 14)
                c.disc(0.7, (0, 0, 6.5), 'screen', 16)
                led(c, np.stack([np.cos(np.linspace(0, TAU, 21)) * 0.9, np.sin(np.linspace(0, TAU, 21)) * 0.9, np.full(21, 6.64)], 1), 0.07, 0.05)
        spike(c, (0, stone + 2.5 + roof - 0.15, 0), 2.6, 0.18, ball=0.26)
    door(c, 0, 0, 2.3, 3.2, z=radius * 0.13)
    portal(c, 2.3, 3.2, radius * 0.13 + 0.1, panel=(1.8, 4.1))
    s.drum(radius * 1.13, stone, (0, 0, -radius))
    return stone + roof + 2.5
