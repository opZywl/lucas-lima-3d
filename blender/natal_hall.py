from natal_houses import *


def lean_blanket(c, f, lo, hi, length, thick=0.42, eave=0.26, n=5, rows=3, seed=1, ends=0.15, m=SNOW):
    wob = Wobble(seed)
    cols = [(0, -ends * a, k) for a, k in SIDE] + [(t, 0, 1.0) for t in np.linspace(0, 1, n)] + [(1, ends * a, k) for a, k in SIDE[::-1]]
    line = [(0.0, 0.1), (0.1, 0.72)] + [(v, 1.0) for v in np.linspace(0.5, length - 0.5, rows)] + [(length + eave * a, k) for a, k in LIP][::-1]
    grid = np.empty((len(line), len(cols), 3))
    for i, (v, kv) in enumerate(line):
        inside = min(v, length)
        for j, (t, off, ku) in enumerate(cols):
            u = lerp(float(lo(inside)), float(hi(inside)), t) + off
            p = f(u, inside, thick * (1 + 0.34 * float(wob(u, v))) * kv * ku)
            if v > length:
                way = unit(f(u, length, 0.0) - f(u, length - 0.05, 0.0))
                k = (v - length) * (1 + 0.42 * float(wob(u * 1.9 + 7, 1.0)))
                p = p + way * k - (0, k * 0.32, 0)
            grid[i, j] = p
    c.sheet(grid, m, upward)


def lean_to(c, slope, z0, z1, side, over=(0.6, 0.9), sag=0.2, seed=1, thick=0.42, bare=1, board=0.42, inlay=PALE, rafters=0, n=5, row=0.62, wide=0.8, front=True):
    f = placer(slope, z0, z1, sag)(side)
    length = slope.length
    hi, lo = lambda v: z1 + over[1], lambda v: z0 - over[0]
    middle = (z0 + z1) / 2
    shingles(c, f, lo, hi, length, WOOD, row, wide, 0.11, tail=0.06, first=max(0, length - row * bare))
    vs, us = np.linspace(0, length, 4), np.linspace(lo(0), hi(0), 6)
    c.sheet(np.stack([f(us, v, -0.13) for v in vs]), WOOD, f(middle, length / 2, -1.0) - f(middle, length / 2, 0.0))
    c.sheet(np.stack([f(us, length, 0.0), f(us, length, -0.13)]), WOOD, (side, 0, 0))
    if front:
        barge(c, f, lambda v: np.full(np.shape(v), hi(0)), length, 1, board, inlay=inlay, n=max(5, int(length / 0.43)))
    for u in np.linspace(z0 + 0.4, z1 - 0.4, rafters) if rafters else ():
        v = np.linspace(length * 0.55, length - 0.1, 2)
        c.rail(f(np.full(2, u), v, -0.27), 0.2, 0.28, WOOD, (0, 0, 1), profile=FLAT, caps=(False, True))
    lean_blanket(c, f, lo, hi, length, thick, n=n, seed=seed)
    return f


def shift(slope, x, y):
    return Slope(slope.p + (0, y - float(np.interp(x, slope.p[:, 0], slope.p[:, 1]))))


def wave_board(c, x0, x1, y, z, amp=0.12, pitch=1.1, m=PALE, w=0.09, step=0.22):
    xs = np.linspace(x0, x1, max(5, int(abs(x1 - x0) / step)))
    ribbon(c, np.stack([xs, y + amp * np.sin(xs * TAU / pitch), np.full(len(xs), z)], 1), w, 0.06, m)


def hall(v, at, yaw, half=6.7, d=26.0):
    s = Site(v, 'salao', at, yaw, 121, y=LEVEL)
    c = s.c
    nave = 3.9
    low = Slope([(nave - 0.1, 7.7), (5.0, 6.0), (6.2, 4.55), (7.3, 3.65), (8.3, 3.2)])
    line1 = lambda x: float(np.interp(abs(x), low.p[:, 0], low.p[:, 1])) - 0.14
    high = shift(swoop(nave + 1.35, 7.2, 1.5, 0.5, 10), nave, 9.5)
    line2 = lambda x: float(np.interp(abs(x), high.p[:, 0], high.p[:, 1])) - 0.14
    front = lambda x: line2(x) if abs(x) < nave - 0.05 else line1(x)
    door_w, door_h = 2.45, 4.9
    for a, b in ((-half, -nave), (nave, half)):
        planks(c, a, b, 0, line1, WOOD, (0.42, 0.62), 0.07, 1.7)
    for a, b in ((-nave, -door_w), (door_w, nave)):
        planks(c, a, b, 0, line2, WOOD, (0.42, 0.62), 0.07, 1.8)
    planks(c, -door_w, door_w, door_h, line2, WOOD, (0.4, 0.6), 0.07, 1.8)
    for sx in (-1, 1):
        masonry(c, *sorted((sx * 3.5, sx * (half + 0.15))), 0, 1.1, STONE, (1.1, 0.6), 0.18, w=0.02)
        loaf(c, [(sx * 3.7, 1.08, 0.12), (sx * 5.0, 1.08, 0.12), (sx * (half + 0.1), 1.08, 0.12)], 0.36, 0.16, slim=True)
        carved(c, (sx * half, 0.0, 0.1), (sx * half, line1(half) + 0.3, 0.1), 0.6, 0.55, ends=(False, False))
        carved(c, (sx * nave, 0.0, 0.14), (sx * nave, line2(nave) + 0.1, 0.14), 0.62, 0.55, ends=(False, False))
        window(c, sx * 5.25, 1.75, 1.05, 1.7, 'arch', z=0.05, bars=(1, 2), shut='planks_red')
        c.rail([(sx * 2.85, -0.05, 0.35), (sx * 2.85, 2.6, 0.35), (sx * 2.85, 5.3, 0.35)], [0.86, 0.72, 0.78], [0.86, 0.72, 0.78], WOOD, (0, 0, 1), 0.1)
        slab(c, (1.15, 0.6, 1.15), (sx * 2.85, 0, 0.35), STONE, skip=())
        for q, y in enumerate((1.35, 2.45, 3.55)):
            knot(c, (sx * 2.85, y, 0.76), 0.62, GOLD if q == 1 else PALE)
        bent(c, (sx * 2.7, 3.7, 0.35), (sx * 0.9, 5.2, 0.35), 0.4, 0.42, (sx * 0.25, 0.35, 0), WOOD, n=6, plain=True)
        with c.at(sx * (door_w + 0.02), 0, 0.72, yaw=-sx * math.radians(68)):
            x0, x1 = sorted((0.0, sx * 2.3))
            planks(c, x0, x1, 0.06, door_h - 0.25, PALE, (0.3, 0.46), 0.03, 1.6, w=0.06)
            c.sheet(np.array([[(x, y, -0.06) for x in np.linspace(x0, x1, 3)] for y in np.linspace(0.06, door_h - 0.25, 4)]), PALE, (0, 0, -1))
            for y in (0.7, 2.3, 3.9):
                for sz, zz in ((1, 0.1), (-1, -0.1)):
                    bar(c, (x0, y, zz), (x1, y, zz), 0.2, 0.06, IRON, (0, 0, sz))
    carved(c, (-nave - 0.5, 5.5, 0.42), (nave + 0.5, 5.5, 0.42), 0.62, 0.7, size=1.1)
    wave_board(c, -3.6, 3.6, 5.5, 0.8, 0.11, 0.9, PALE)
    carved(c, (-half - 0.8, 3.3, 0.2), (-nave, 3.3, 0.2), 0.4, 0.42, ends=(True, False))
    carved(c, (nave, 3.3, 0.2), (half + 0.8, 3.3, 0.2), 0.4, 0.42, ends=(False, True))
    carved(c, (-nave - 0.7, 9.5, 0.2), (nave + 0.7, 9.5, 0.2), 0.46, 0.48)
    with c.at(0, 0, 0.0):
        slope, r = mini_roof(c, 3.3, 2.3, 6.35, -0.1, 1.9, 7, 1.1, 0.5, 0.36, inlay=PALE)
        for sx in (-1, 1):
            bent(c, (sx * 3.15, 5.0, 0.3), (sx * 3.15, 6.3, 1.85), 0.3, 0.3, (0, -0.15, 0.3), WOOD, (1, 0, 0), 5, plain=True)
        planks(c, -3.2, 3.2, 6.3, lambda x: float(np.interp(abs(x), slope.p[:, 0], slope.p[:, 1])) - 0.1, WOOD, (0.34, 0.5), 0.04, 2, w=1.72)
        carved(c, (-3.6, 6.32, 1.8), (3.6, 6.32, 1.8), 0.36, 0.38)
        wreath(c, (0, 7.05, 1.8), 0.62, bow='cloth_red', n=16)
    window(c, 0, 10.1, 2.1, 2.1, 'round', bars=(2, 2), frame_=0.34, deep=0.36, z=0.05)
    knot(c, (0, 13.25, 0.12), 1.5, GOLD, 0.12, 0.12)
    for sx in (-1, 1):
        with c.at(sx * half, 0, -d / 2, yaw=sx * math.pi / 2):
            masonry(c, -d / 2 - 0.1, d / 2 + 0.1, 0, 1.1, STONE, (1.4, 0.75), 0.18, w=0.05)
            logs(c, -d / 2, d / 2, 1.0, line1(half) + 0.2, 'planks_brown', 0.5, 2.4, 0.0)
            for q in range(5):
                x = lerp(-d / 2, d / 2, (q + 0.5) / 5)
                window(c, x, 1.45, 1.0, 1.25, 'flat', z=0.12, bars=(1, 2), shut='planks_red' if q % 2 else None)
                bar(c, (x + d / 10, 0, 0.12), (x + d / 10, line1(half) + 0.2, 0.12), 0.42, 0.4, WOOD) if q < 4 else None
        with c.at(sx * (nave - 0.05), 0, -d / 2, yaw=sx * math.pi / 2):
            planks(c, -d / 2, d / 2, 7.2, line2(nave) + 0.15, WOOD, (0.9, 1.3), 0.05, 3)
            for q in range(6):
                window(c, lerp(-d / 2, d / 2, (q + 0.5) / 6), 8.15, 1.5, 0.75, 'flat', z=0.04, bars=(2, 0), sill=False, snow=False)
        lean_to(c, low, -d, 0, sx, (0.7, 1.25), 0.35, 30 + sx, 0.46, 2, 0.5, rafters=0, n=8)
    with c.at(0, 0, -d, yaw=math.pi):
        planks(c, -half, half, 0, lambda x: front(x) if abs(x) < half - 0.1 else line1(x), WOOD, (1.0, 1.5), 0.05, 3)
    roof(c, high, -d, 0, (0.7, 1.5), 1.5, 0.9, seed=33, thick=0.5, bare=1, crests=(2.4, 1.6), rafters=0, board=0.62, n=8, rows=5)
    top = lambda z: float(high.p[0, 1]) + 0.3
    with c.at(0, 0, -d * 0.52):
        y = top(0) - 1.3
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                planks(c, -0.95, 0.95, y, y + 2.3, WOOD, (0.4, 0.6), 0.04, 2, w=0.95)
                window(c, 0, y + 1.15, 0.95, 0.9, 'flat', z=0.97, bars=(1, 1), sill=False, snow=False)
        cap = swoop(1.75, 2.9, 1.5, 0.3, 7, 0.05)
        cone(c, Slope(cap.p + (0, y + 2.3 - cap.p[-1, 1])), 5, 10, thick=0.3)
        finial(c, (0, y + 5.0, 0), 1.5, GOLD, 0.12)
    inside(s, half, nave, d, line1, line2)
    for sx in (-1, 1):
        s.solid((half - door_w, 9, 0.7), (sx * (half + door_w) / 2, 0, 0.1))
        s.solid((0.7, 7, d), (sx * half, 0, -d / 2))
        s.place('lampiao', (sx * 3.35, 4.7, 1.55), 0.0, 1.25)
        s.lamp((sx * 3.35, 4.0, 1.6), 66)
        s.point('flag', (sx * 5.3, 8.6 - 2.1, 0.75), width=1.0, height=2.9, color='#a5171c', style='banner')
        s.point('fire', (sx * 4.35, 1.32, 2.35), size=0.7)
        brazier(c, sx * 4.35, 2.35, 1.2)
        s.lamp((sx * 4.35, 1.9, 2.35), 90, FLAME, 0.3)
        s.drum(0.55, 1.4, (sx * 4.35, 0, 2.35), 'metal')
    s.solid((half * 2, 9, 0.8), (0, 0, -d))
    s.point('sound', (0, 1.4, -d + 3), kind='fire', radius=16)
    print('salao', round(float(high.p[0, 1]), 1), flush=True)
    return s


def brazier(c, x, z, h=1.0, r=0.5):
    with c.at(x, 0, z):
        for q in range(3):
            with c.at(yaw=q * TAU / 3 + 0.4):
                c.tube([(0, 0, r * 0.95), (0, h * 0.45, r * 0.34), (0, h * 0.95, r * 0.78)], 0.045, IRON, 4)
        c.lathe([(0.05, h * 0.52), (r * 0.7, h * 0.62), (r, h * 0.94), (r * 1.06, h), (r * 0.9, h), (r * 0.7, h * 0.82), (0.02, h * 0.78)], IRON, 10)
        for q in range(5):
            a = q * 2.4
            c.tube([(math.cos(a) * r * 0.6, h * 0.84, math.sin(a) * r * 0.6), (-math.cos(a) * r * 0.5, h * 1.12, -math.sin(a) * r * 0.5)], 0.08, 'bark', 5)


def inside(s, half, nave, d, line1, line2):
    c = s.c
    floor = Clay(5)
    xs, zs = np.linspace(-half + 0.2, half - 0.2, 8), np.linspace(-d + 0.3, 0.7, 15)
    floor.sheet(np.array([[(x, 0.045, z) for x in xs] for z in zs]), 'planks_brown', (0, 1, 0), turned=True)
    out = Clay(6)
    out.merge(floor, s.m)
    s.v.clay(out, 'salao:piso', floor=True, shadow=False)
    for sx in (-1, 1):
        wall = lambda u, y, w, sx=sx: np.stack(np.broadcast_arrays(sx * (half - 0.32 - np.asarray(w)), y, u), -1).astype(float)
        skin(c, wall, np.linspace(-d + 0.3, -0.2, 11), np.linspace(0, line1(half) + 0.5, 4), 0, 'planks_brown', turned=True)
        for q in range(6):
            z = lerp(-2.4, -d + 2.0, q / 5)
            c.rail([(sx * nave, 0.0, z), (sx * nave, 3.4, z), (sx * nave, 7.7, z)], 0.5, 0.5, WOOD, (0, 0, 1), 0.08, caps=(False, False))
            bent(c, (sx * nave, 4.4, z), (0.0, 8.6, z), 0.32, 0.36, (sx * 1.0, 1.1, 0), WOOD, n=6, caps=(False, False), plain=True)
        with c.at(sx * (half - 0.33), 0, -d / 2, yaw=-sx * math.pi / 2):
            for q in range(5):
                x = lerp(-d / 2, d / 2, (q + 0.5) / 5)
                window(c, x, 1.45, 1.0, 1.25, 'flat', z=0.0, bars=(1, 2), sill=False, snow=False)
        c.beam((sx * nave, 7.2, -d + 0.3), (sx * nave, 7.2, -0.2), 0.36, 0.4, WOOD, (0, 1, 0), step=4)
        table(c, sx * 5.15, -11.6, 9.0)
        for k in (-1, 1):
            for q in range(3):
                s.spot((sx * 5.15 + k * 0.7, 0.045, -8.6 - q * 2.7), -k * math.pi / 2, ('sit', 'talk', 'sit', 'cheer')[(q + (k > 0)) % 2 * 2 if q != 1 else 0], 0.5)
        s.drum(0.4, 5, (sx * nave, 0, -7.0), 'wood')
        s.drum(0.4, 5, (sx * nave, 0, -15.6), 'wood')
        s.solid((1.75, 1.0, 9.2), (sx * 5.15, 0, -11.6))
        s.lamp((sx * 4.4, 3.5, -7.5), 48)
        s.lamp((sx * 4.4, 3.5, -15.5), 48)
    for z in (-6.8, -15.0):
        s.place('coroa', (0, 7.4, z), 0.0, 1.0)
        s.lamp((0, 5.5, z), 130, size=0.5)
    back = -d + 0.35
    skin(c, lambda u, y, w: np.stack(np.broadcast_arrays(u, y, back + np.asarray(w)), -1).astype(float), np.linspace(-half + 0.3, half - 0.3, 9), np.linspace(0, 6.5, 5), 0, WOOD, turned=True)
    skin(c, lambda u, y, w: np.stack(np.broadcast_arrays(u, y, back + np.asarray(w)), -1).astype(float), np.linspace(-nave, nave, 6), np.linspace(6.5, 14.0, 4), 0, WOOD, turned=True)
    with c.at(0, 0, back):
        for a, b in ((-3.1, -1.75), (1.75, 3.1)):
            masonry(c, a, b, 0, 3.2, STONE, (0.8, 0.6), 0.18, w=1.3)
            for x, sx in ((a, -1), (b, 1)):
                with c.at(x, 0, 0.65, yaw=sx * math.pi / 2):
                    masonry(c, -0.66, 0.66, 0, 3.2, STONE, (0.7, 0.6), 0.1)
        masonry(c, -3.1, 3.1, 3.2, 4.6, STONE, (0.95, 0.7), 0.2, w=1.35)
        with c.at(0, 0, 0):
            masonry(c, -1.7, 1.7, 4.6, 9.5, STONE, (1.0, 0.8), 0.16, w=1.0)
        c.box((6.8, 0.34, 1.9), (0, 4.5, 0.85), WOOD, c=0.06, along='x')
        c.face([(-1.8, 0, 0.12), (1.8, 0, 0.12), (1.8, 3.2, 0.12), (-1.8, 3.2, 0.12)], 'matte_black', (0, 0, 1))
        for q, (x, y, r) in enumerate(((-0.7, 0.24, 0.2), (0.6, 0.26, 0.21), (-0.05, 0.6, 0.19), (0.1, 0.22, 0.17))):
            c.tube([(x - 0.75, y, 0.75 + 0.12 * q), (x + 0.75, y + 0.06, 0.7 + 0.1 * (q % 2))], r, 'bark', 7)
        for q in range(9):
            gem(c, (-1.1 + q * 0.27, 0.12 + 0.05 * (q % 3), 1.0 + 0.1 * (q % 2)), 0.1, BULB, 0.6)
        sprig(c, catenary((-3.2, 4.95, 1.75), (3.2, 4.95, 1.75), 0.45, 9), 0.17, step=0.3)
        for q in range(7):
            gem(c, (-2.7 + q * 0.9, 4.72 - 0.42 * (1 - ((q - 3) / 3) ** 2), 1.95), 0.075)
        knot(c, (0, 6.9, 1.24), 1.5, GOLD, 0.12, 0.12)
    s.point('fire', (0, 0.35, back + 0.95), size=1.4)
    s.lamp((0, 1.0, back + 2.6), 210, FLAME, 0.6)
    s.lamp((0, 2.6, -7.5), 150, WARM, 0.8, real=True, reach=20)
    c.sheet(np.array([[(x, 0.062, z) for x in (-1.05, 0, 1.05)] for z in np.linspace(back + 3.0, -0.6, 12)]), 'cloth_red', (0, 1, 0))
    for sx in (-1, 1):
        c.sheet(np.array([[(sx * x, 0.066, z) for x in (0.8, 0.92)] for z in np.linspace(back + 3.1, -0.7, 12)]), 'paint_white', (0, 1, 0))
    s.solid((6.4, 4, 1.7), (0, 0, back + 0.7), surface='stone')
    s.point('spark', (0, 1.1, back + 5.2))


def table(c, x, z, long):
    for sx in (-0.32, 0, 0.32):
        c.box((0.31, 0.09, long), (x + sx, 0.86, z), PALE, c=0.02, along='z')
    for k in (-1, 1):
        for sx in (-0.72, 0.72):
            slab(c, (0.12, 0.46, 0.28), (x + sx, 0.04, z + k * long * 0.36), WOOD)
        c.rail([(x, 0.04, z + k * long * 0.36), (x, 0.88, z + k * long * 0.36)], 0.9, 0.16, WOOD, (0, 0, 1), profile=FLAT, caps=(False, False))
    for sx in (-0.72, 0.72):
        c.box((0.3, 0.08, long), (x + sx, 0.46, z), PALE, c=0.02, along='z')
    rng = c.rng
    for q in range(int(long / 0.62)):
        zz = z - long / 2 + 0.4 + q * 0.62
        k = rng.random()
        xx = x + rng.uniform(-0.3, 0.3)
        if k < 0.3:
            c.lathe_at((xx, 0.95, zz), [(0.09, 0), (0.1, 0.02), (0.085, 0.2), (0.07, 0.2), (0.07, 0.05)], GOLD, 7)
        elif k < 0.55:
            c.lathe_at((xx, 0.95, zz), [(0.05, 0), (0.05, 0.16), (0.012, 0.17)], 'matte_white', 6)
            gem(c, (xx, 1.18, zz), 0.035, tall=2.0)
        elif k < 0.8:
            c.lathe_at((xx, 0.95, zz), [(0.2, 0.0), (0.23, 0.03), (0.02, 0.035)], 'planks_brown', 9)
            ball_(c, (xx, 1.02, zz), 0.1, 'wood_plain', 7, 4)
        else:
            c.lathe_at((xx, 0.95, zz), [(0.1, 0.0), (0.2, 0.12), (0.18, 0.12), (0.06, 0.04)], WOOD, 8)
            for a in range(3):
                ball_(c, (xx + 0.07 * math.cos(a * 2.1), 1.1, zz + 0.07 * math.sin(a * 2.1)), 0.065, 'paint_red' if a else 'paint_yellow', 6, 3)


def crown(v):
    c = Clay(6)
    a = np.linspace(0, TAU, 17)
    c.tube([(0, 0, 0), (0, -0.9, 0)], 0.03, IRON, 4, caps=(False, False))
    for q in range(4):
        b = q * TAU / 4 + 0.4
        c.tube([(0, -0.85, 0), (math.cos(b) * 1.15, -1.75, math.sin(b) * 1.15)], 0.02, IRON, 3, caps=(False, False))
    ring = np.stack([np.cos(a) * 1.2, np.full(17, -1.8), np.sin(a) * 1.2], 1)
    c.rail(ring, 0.16, 0.2, WOOD, (0, 1, 0), profile=FLAT, caps=(False, False))
    for q in range(8):
        b = q * TAU / 8
        p = (math.cos(b) * 1.2, -1.7, math.sin(b) * 1.2)
        c.lathe_at(p, [(0.05, 0), (0.045, 0.2), (0.01, 0.21)], 'matte_white', 5)
        gem(c, (p[0], p[1] + 0.27, p[2]), 0.045, tall=2.0)
    v.proto('coroa', c, reach=60)
    v.mover('coroas', ['coroa'], 'swing', angle=0.035, period=4.6)


def lamp_protos(v):
    c = Clay(7)
    c.tube([(0, 0, 0), (0, -0.34, 0)], 0.02, IRON, 4, caps=(False, False))
    lantern(c, 0, -0.72, 0, 0.56, BULB, 0)
    v.proto('lampiao', c, reach=120)
    v.mover('lampioes', ['lampiao'], 'swing', angle=0.1, period=2.4)
