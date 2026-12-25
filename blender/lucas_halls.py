from lucas_site import *


def stone_base(c, w, d, base, out=0.35, size=(1.0, 0.62), gaps=(), sides=True, m=STONE, cap=True):
    def fold(u, v, k):
        return np.stack(np.broadcast_arrays(u, v, out * (1 - np.asarray(v, float) / base) + k), -1).astype(float)

    edges = [-w / 2 - out * 0.7]
    for a, b in sorted(gaps):
        edges += [a, b]
    edges.append(w / 2 + out * 0.7)
    for a, b in zip(edges[::2], edges[1::2]):
        if b - a < 0.3:
            continue
        masonry(c, a, b, 0, base, m, size, 0.2, fold)
        if cap:
            coping(c, a, b, base - 0.04, m, 0.9, 0.24, 0.62, w=0.16)
    if sides:
        for s in (-1, 1):
            with c.at(s * w / 2, 0, -d / 2, yaw=s * math.pi / 2):
                masonry(c, -d / 2 - out * 0.7, d / 2 + out * 0.7, 0, base, m, (size[0] * 1.5, size[1] * 1.35), 0.2, fold)


def hall(s, w=12.0, d=15.0, base=2.2, wall=6.0, rise=9.0, curve=1.42, flare=0.5, out=1.5, prow=1.6, sag=1.1, floors=2, posts=5, face='lancets', glass='window_white', door_=(0.0, 0.0, 2.6, 3.6), row=0.86, side_windows=2, finial=2.4, thick=0.55, wide=0.9, lamp=True):
    c, half = s.c, w / 2
    slope = swoop(half + out, rise + 1.0, curve, flare)
    lift = base + wall - float(np.interp(half, slope.p[:, 0], slope.p[:, 1]))
    slope = Slope(slope.p + (0, lift + 0.25))
    roof_y = lambda x: float(np.interp(abs(x), slope.p[:, 0], slope.p[:, 1]))
    dx, dy, dw, dh = door_
    stone_base(c, w, d, base, gaps=[(dx - dw / 2 - 0.5, dx + dw / 2 + 0.5)])
    planks(c, -half, half, base - 0.05, lambda x: roof_y(x) - 0.15, WOOD, (0.4, 0.66), 0.08, 1.7)
    planks(c, dx - dw / 2 - 0.5, dx + dw / 2 + 0.5, 0, base, WOOD, (0.4, 0.6), 0.05, 1.5)
    frame_wall(c, w, base + 0.15, base + wall, floors, posts=posts, thick=thick)
    for sx in (-1, 1):
        with c.at(sx * half, 0, -d / 2, yaw=sx * math.pi / 2):
            planks(c, -d / 2, d / 2, base - 0.05, base + wall + 0.1, WOOD, (0.7, 1.0), 0.07, 2.4)
            for q in range(1, 4):
                c.beam((-d / 2 + d * q / 4, base, 0.1), (-d / 2 + d * q / 4, base + wall, 0.1), thick * 0.7, thick * 0.7, WOOD, wall=True, c=0.05, step=2.4, caps=(False, False))
            for q in range(side_windows):
                window(c, lerp(-d / 2, d / 2, (q + 0.5) / side_windows) + 0.6, base + wall * 0.42, 1.0, 1.7, 'flat', glass if (q + s.rng.randrange(3)) % 3 else 'window_warm', bars=(1, 1))
    with c.at(0, 0, -d, yaw=math.pi):
        planks(c, -half, half, 0, lambda x: roof_y(x) - 0.15, WOOD, (1.2, 1.5), 0.05, 3.5)
        window(c, 0, base + wall * 0.7, 1.6, 2.2, 'arch', glass, bars=(1, 2))
    roof = gable_roof(c, slope, -d, 0, (0.8, 1.2), prow, sag, row=row, wide=wide, rafters=6, wall=half, finial=finial, board=0.62)
    top = base + wall
    peak = roof_y(0)
    collar = top + (peak - top) * 0.52
    reach = float(np.interp(-collar, -slope.p[:, 1], slope.p[:, 0]))
    carved(c, (-reach - 0.2, collar, 0.22), (reach + 0.2, collar, 0.22), 0.4, 0.42, WOOD, ends=(False, False))
    c.beam((0, top, 0.24), (0, peak + 0.4, 0.24 + 0.7), 0.46, 0.46, WOOD, c=0.05)
    for sx in (-1, 1):
        bent(c, (sx * half * 0.86, top + 0.15, 0.2), (sx * 0.2, collar + (peak - collar) * 0.3, 0.3), 0.32, 0.32, (sx * 0.5, 0.7, 0), WOOD, n=7, wall=True, caps=(False, False))
    faces(s, face, w, base, wall, roof_y, collar, glass, posts, floors)
    door(c, dx, dy, dw, dh, z=0.12)
    if dy > 0.1:
        steps(c, dx, 0.15, dw + 0.9, dy)
    s.solid((w + 0.9, base + wall, d), (0, 0, -d / 2))
    return {'peak': peak, 'top': top, 'roof_y': roof_y, 'roof': roof, 'half': half}


def faces(s, kind, w, base, wall, roof_y, collar, glass, posts, floors):
    c, half, top = s.c, w / 2, base + wall
    if kind == 'lancets':
        n = 5
        for q in range(n):
            x = lerp(-half * 0.52, half * 0.52, q / (n - 1))
            y = top + 0.55
            window(c, x, y, half * 0.19, max(1.2, (roof_y(x) - y) * 0.66), 'point', glass, 0.15, 0.24, (0, 2), z=0.06)
    elif kind == 'round':
        r = half * 0.44
        window(c, 0, top + 0.7, r * 2, r * 2, 'round', glass, 0.34, 0.42, (2, 2), z=0.08, line=False)
        for q in range(8):
            a = q * TAU / 8 + 0.2
            c.stud((math.cos(a) * r * 1.12, top + 0.7 + r + math.sin(a) * r * 1.12, 0.52), 0.09)
    elif kind == 'grand':
        window(c, 0, base + wall * 0.52, half * 0.92, (roof_y(0) - base - wall * 0.52) * 0.6, 'point', glass, 0.32, 0.4, (2, 5), z=0.1)
    elif kind == 'loft':
        window(c, 0, top + 0.5, 2.0, 2.6, 'arch', glass, 0.22, 0.26, (1, 2), z=0.06)
        for sx in (-1, 1):
            window(c, sx * half * 0.5, top + 0.4, 0.9, 1.6, 'flat', glass, 0.16, 0.22, (1, 1), z=0.06)
    level = wall / floors
    for f in range(floors):
        for q in range(posts - 1):
            x = lerp(-half, half, (q + 0.5) / (posts - 1))
            y = base + f * level
            if kind == 'grand' and abs(x) < half * 0.5 and f == floors - 1:
                continue
            if f == 0 and abs(x) < 1.9:
                continue
            tall = min(level * 0.56, 2.2)
            window(c, x, y + level * 0.24, min(1.35, w / (posts - 1) * 0.44), tall, 'flat', 'window_warm' if s.rng.random() < 0.2 else glass, 0.16, 0.22, (1, 2 if tall > 1.6 else 1), z=0.06)


def stave_tower(s, tiers, base=3.0, spire=9.0, glass='window_white', door_=(2.4, 3.4), ball=0.32, warm=0.14):
    c = s.c
    half0 = tiers[0][0]
    with c.at(0, 0, -half0):
        batter = lambda v: half0 + 0.15 + 0.5 * (1 - np.asarray(v, float) / base)
        for q in range(4):
            fold = side_fold(q, batter)
            k = half0 + 0.65
            if q == 0:
                masonry(c, -k, -door_[0] / 2 - 0.5, 0, base, STONE, (1.1, 0.72), 0.22, fold)
                masonry(c, door_[0] / 2 + 0.5, k, 0, base, STONE, (1.1, 0.72), 0.22, fold)
            else:
                masonry(c, -k, k, 0, base, STONE, (1.6, 0.95), 0.22, fold)
        c.box((half0 * 2 + 1.1, 0.3, half0 * 2 + 1.1), (0, base - 0.12, 0), STONE, c=0.08)
        y = base + 0.1
        for index, (half, wall, out, rise) in enumerate(tiers):
            following = tiers[index + 1][0] if index + 1 < len(tiers) else 0.0
            for q in range(4):
                with c.at(yaw=q * math.pi / 2):
                    planks(c, -half, half, y, y + wall + 0.3, WOOD, (0.46, 0.7) if q != 2 else (1.4, 1.9), 0.07, 2.2, w=half)
                    if q == 2:
                        continue
                    arcade(s, half, y, wall, glass, warm)
                    carved(c, (-half - 0.7, y + 0.1, half + 0.12), (half + 0.7, y + 0.1, half + 0.12), 0.42, 0.42, WOOD, size=0.9, wall=True)
                    carved(c, (-half - 0.45, y + wall, half + 0.1), (half + 0.45, y + wall, half + 0.1), 0.36, 0.36, WOOD, size=0.9, wall=True)
            for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
                k = half - 0.02
                c.beam((sx * k, y, sz * k), (sx * k, y + wall + 0.2, sz * k), 0.56, 0.56, WOOD, c=0.08, caps=(False, False), step=2.4)
            last = index == len(tiers) - 1
            high = spire if last else rise
            slope = swoop(half + out, high, 1.5 if last else 1.3, 0.45 if last else 0.3, tip=0.06 if last else max(following - 0.1, 0.0))
            slope = Slope(slope.p + (0, y + wall - (slope.p[-1, 1] - 0.12 if last else 0)))
            hip_roof(c, slope, 0, 0, row=0.9 if last else 0.85, wide=0.9)
            y += wall + (high if last else rise * 0.86)
        spike(c, (0, y - 0.5, 0), 3.4, 0.2, ball=ball)
    door(c, 0, 0, *door_, z=0.42)
    s.solid((half0 * 2 + 1.4, 16, half0 * 2 + 1.4), (0, 0, -half0))
    return y


def arcade(s, half, y, wall, glass, warm):
    n = max(1, int(half * 2 / 2.3))
    tall = min(wall * 0.56, 3.4)
    for q in range(n):
        x = lerp(-half, half, (q + 0.5) / n)
        window(s.c, x, y + wall * 0.24, min(1.05, half * 2 / n * 0.5), tall, 'point', 'window_warm' if s.rng.random() < warm else glass, 0.15, 0.22, (0, 2), z=half + 0.05, sill=False)


def round_tower(s, radius=5.0, stone=14.0, crown=4.2, roof=9.0, over=1.1, glass='window_white', slits=4, door_=(2.0, 3.0), flag=True, m=STONE):
    c = s.c
    swell = lambda v: radius * (1 + 0.16 * np.clip(1 - np.asarray(v, float) / (stone * 0.45), 0, 1) ** 2 - 0.05 * np.clip(np.asarray(v, float) / stone, 0, 1))
    fold = round_fold(swell, radius)
    with c.at(0, 0, -radius):
        full = math.pi * radius
        gap = door_[0] / 2 + 0.7
        low = door_[1] + 0.85
        masonry(c, gap, 2 * full - gap, 0, low, m, (1.45, 0.82), 0.26, fold)
        masonry(c, 0, 2 * full, low, stone, m, (1.6, 0.95), 0.24, fold)
        for y in (stone * 0.55, stone - 0.1):
            r = float(swell(y)) + 0.22
            c.lathe([(r - 0.3, y - 0.05), (r + 0.1, y), (r + 0.12, y + 0.26), (r - 0.3, y + 0.34)], m, 28)
        for q in range(slits):
            a = math.radians(-70 + 140 * q / max(1, slits - 1))
            y = lerp(low + 1.0, stone - 3.4, ((q * 2) % slits) / max(1, slits - 1))
            with c.at(0, 0, 0, yaw=a):
                window(c, 0, y, 0.9, 2.3, 'arch', glass, 0.24, 0.34, (0, 2), z=float(swell(y)) + 0.3)
        r = float(swell(stone)) + over
        n = 12
        for q in range(n):
            a = q * TAU / n
            with c.at(0, 0, 0, yaw=a):
                bracket(c, 0, stone + 0.25, r - over - 0.05, over + 0.1, over * 1.5, 0.34)
                c.beam((0, stone + 0.3, r), (0, stone + crown + 0.2, r), 0.36, 0.36, WOOD, c=0.05, caps=(False, False))
        crown_fold = round_fold(lambda v: np.full(np.shape(v), r - 0.12), r)
        planks(c, 0, TAU * r, stone + 0.3, stone + crown + 0.1, WOOD, (0.5, 0.7), 0.06, 1.8, crown_fold)
        for y, t in ((stone + 0.3, 0.42), (stone + crown, 0.34)):
            c.lathe([(r - 0.4, y - t / 2), (r + 0.16, y - t / 2), (r + 0.22, y - t / 4), (r + 0.22, y + t / 4), (r + 0.16, y + t / 2), (r - 0.4, y + t / 2)], WOOD, 24)
        for q in range(n):
            if q % 2 == 0 or q in (1, n - 1):
                with c.at(0, 0, 0, yaw=(q + 0.5) * TAU / n):
                    window(c, 0, stone + crown * 0.3, 1.0, crown * 0.46, 'flat', 'window_warm' if q == 1 else glass, 0.14, 0.2, (1, 1), z=r - 0.1)
        slope = swoop(r + 1.3, roof, 1.55, 0.7, 11, 0.06)
        slope = Slope(slope.p + (0, stone + crown + 0.1 - 0.35))
        cone_roof(c, slope, row=0.88, wide=0.92, n=24)
        tip = float(slope.p[0, 1])
        spike(c, (0, tip - 0.4, 0), 2.8, 0.18, ball=0.26)
    door(c, 0, 0, *door_, z=float(swell(0.5)) - radius + 0.02)
    portal(c, *door_, float(swell(0.5)) - radius + 0.12, m, panel=(gap + 0.05, low + 0.05))
    s.drum(radius * 1.12, stone + crown, (0, 0, -radius))
    return tip


def narrow_house(s, x, w, d, h, rise, floors=4, hoist=True, glass='window_white', base=1.2, m=WOOD, curve=1.25, crest=1.4, open_=(True, True)):
    c = s.c
    half = w / 2
    slope = swoop(half + 0.55, rise, curve, 0.2)
    slope = Slope(slope.p + (0, h + 0.2 - float(np.interp(half, slope.p[:, 0], slope.p[:, 1]))))
    roof_y = lambda u: float(np.interp(abs(u), slope.p[:, 0], slope.p[:, 1]))
    level = (h - base) / floors
    with c.at(x, 0, 0):
        masonry(c, -half, half, 0, base, STONE, (0.9, 0.6), 0.2)
        planks(c, -half, half, base, lambda u: roof_y(u) - 0.12, m, (0.36, 0.58), 0.07, 1.7)
        for sx in (-1, 1):
            c.beam((sx * (half - 0.16), base, 0.1), (sx * (half - 0.16), h, 0.1), 0.4, 0.4, WOOD, c=0.05, caps=(False, False))
            if open_[0 if sx < 0 else 1]:
                with c.at(sx * half, 0, -d / 2, yaw=sx * math.pi / 2):
                    planks(c, -d / 2, d / 2, 0, h + 0.1, m, (0.9, 1.3), 0.05, 3.0)
        with c.at(0, 0, -d, yaw=math.pi):
            planks(c, -half, half, 0, lambda u: roof_y(u) - 0.12, m, (1.6, 2.2), 0.05, 4.0)
        for f in range(floors):
            y = base + f * level
            c.beam((-half - 0.12, y + 0.08, 0.14), (half + 0.12, y + 0.08, 0.14), 0.32, 0.36, WOOD, c=0.07, step=2.8)
            if f == 0:
                door(c, 0, 0.02 - base * 0.0, 1.9, min(level + base - 0.5, 3.0), True, PALE, z=0.24, frame_=0.26)
            else:
                shutter = f % 2 == 1
                door(c, 0, y + 0.3, 1.5, level * 0.68, False, PALE, z=0.06, frame_=0.2, line=False, rich=False) if shutter else window(c, 0, y + level * 0.2, 1.5, level * 0.58, 'arch', glass, 0.18, 0.24, (1, 1), z=0.05)
            if f and w > 4.6:
                for sx in (-1, 1):
                    window(c, sx * half * 0.6, y + level * 0.26, 0.72, level * 0.46, 'flat', 'window_warm' if s.rng.random() < 0.2 else glass, 0.13, 0.18, (0, 1), z=0.05)
        window(c, 0, h + 0.3, min(1.6, w * 0.3), min(1.6, w * 0.3), 'round', glass, 0.2, 0.26, (1, 1), z=0.05)
        roof = gable_roof(c, slope, -d, 0, (0.4, 0.8), 0.8, 0.4, row=1.0, wide=1.08, lift=0.15, finial=crest, board=0.44, ridge_w=0.34, n=7)
        if hoist:
            y = roof_y(0) - 1.1
            carved(c, (0, y, -0.4), (0, y, 2.5), 0.34, 0.4, WOOD, (0, 1, 0), (False, True), size=0.8)
            bent(c, (0, y - 1.5, 0.1), (0, y - 0.15, 1.5), 0.24, 0.24, (0, -0.2, 0.2), WOOD, (1, 0, 0), 5)
    return roof_y(0)


def warehouses(s, plan, d=13.0):
    total = sum(p['w'] for p in plan)
    x = -total / 2
    tops = []
    for q, p in enumerate(plan):
        p = dict(p)
        w = p.pop('w')
        low = lambda k: not 0 <= k < len(plan) or plan[k]['h'] < p['h'] - 0.5
        tops.append((x + w / 2, narrow_house(s, x + w / 2, w - 0.12, d + (q % 2) * 0.8, open_=(low(q - 1), low(q + 1)), **p)))
        x += w
    s.solid((total, 14, d + 0.4), (0, 0, -d / 2))
    return tops
