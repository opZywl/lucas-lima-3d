from praia_park import *

SHIP = (-83.0, 327.5, -103.5, 342.0)


def arch(b):
    c = b.clay('arco de pedra', 101)
    s = b.road.at_x(-128.0)
    cx, cz = b.road.flat(s)
    tx, tz = b.road.dir(s)
    along, across = np.array([tx, 0, tz]), np.array([-tz, 0, tx])
    left, right = -15.5, 16.8
    foot = lambda u: b.ground(cx + across[0] * u, cz + across[2] * u)
    n, k = 46, 20
    rings, dark = [], []
    for i in range(n + 1):
        t = i / n
        a = math.pi * t
        u = (left + right) / 2 - math.cos(a) * (right - left) / 2
        u += 1.6 * math.sin(a * 2)
        y0 = foot(left) * (1 - t) + foot(right) * t
        y = y0 - 1.8 + (12.6 + 1.3 * math.sin(a * 1.4)) * math.sin(a) ** 0.72
        wide = 4.6 - 2.0 * math.sin(a) ** 0.9 + 1.7 * (math.cos(a) ** 6)
        deep = 4.2 - 1.3 * math.sin(a) ** 0.8 + 1.5 * (math.cos(a) ** 6)
        du = math.sin(a) * (right - left) / 2 + 3.2 * math.cos(a * 2)
        dy = 12.6 * 0.72 * math.sin(max(0.02, min(math.pi - 0.02, a))) ** -0.28 * math.cos(a)
        f = unit(across * du + np.array([0, dy, 0]))
        side = along
        up = unit(np.cross(f, side))
        o = np.array([cx, 0, cz]) + across * u + (0, y, 0) + along * 0.9 * math.sin(t * 5.0)
        ring = []
        for j in range(k):
            q = -TAU * j / k
            p = Vector((math.cos(q) * 1.3 + 3, math.sin(q) * 1.3, t * 9))
            bump = noise.fractal(p * 0.9, 1.0, 2.0, 4) * 0.55 + (noise.cell(p * 1.7) - 0.5) * 0.34
            strata = 0.13 * math.sin((o[1] + math.sin(q) * deep) * 2.1 + 1.7 * noise.noise(p * 0.5))
            r = 1 + bump + strata * (0.6 + 0.4 * abs(math.cos(q)))
            sq = (abs(math.cos(q)) ** 2.6 + abs(math.sin(q)) ** 2.6) ** (-1 / 2.6)
            ring.append(o + side * math.cos(q) * sq * deep * r + up * math.sin(q) * sq * wide * 0.72 * r)
        rings.append(ring)
    c.rings(rings, 'cliff', caps=(False, False), faces_per_side=[list(range(k))])
    r = random.Random(3)
    for side_, u0 in ((-1, left), (1, right)):
        for i in range(9):
            u = u0 + side_ * r.uniform(-1.4, 4.4)
            v = r.uniform(-7.5, 7.5)
            if side_ > 0 and u < 13.5 or side_ < 0 and u > -12:
                continue
            x, z = cx + across[0] * u + along[0] * v, cz + across[2] * u + along[2] * v
            size = r.uniform(0.9, 2.5) * (1.15 - abs(v) / 13)
            c.boulder(size, 'cliff', 2, (1.1, r.uniform(0.7, 1.1), 1), 0.32, (x, b.ground(x, z) + size * 0.22, z))
    for u, h in ((left, 7.0), (right, 7.0)):
        x, z = cx + across[0] * (u + (-0.5 if u < 0 else 0.5)), cz + across[2] * (u + (-0.5 if u < 0 else 0.5))
        b.collider('box', (x, b.ground(x, z) + h / 2 - 1, z), half=(3.6, h / 2, 3.4), yaw=heading(tx, tz), surface='stone')
    wood = b.clay('arco cordas', 102)
    crown = np.array(rings[n // 2 + 1])
    top = crown[int(np.argmax(crown[:, 1]))]
    low = crown[int(np.argmin(crown[:, 1]))]
    for q in (-1.2, 1.2):
        ring_ = [np.array(p) for p in rings[n // 2 + (2 if q > 0 else -1)]]
        c_ = np.mean(ring_, 0)
        wood.tube([c_ + (p - c_) * 1.035 for p in ring_], 0.1, ROPE, 6, closed=True, skew=0.7)
    p0, p1 = low + across * -1.6 + (0, 0.25, 0), low + across * 1.6 + (0, 0.25, 0)
    for p in (p0, p1):
        wood.tube([p, p - (0, 1.6, 0)], 0.05, ROPE, 5, skew=0.7)
    mid = low - (0, 2.0, 0)
    basis = np.stack([across, (0, 1, 0), np.cross(across, (0, 1, 0))], 1)
    wood.slab([(-2.7, -0.62), (0, -0.74), (2.7, -0.62), (2.95, 0), (2.7, 0.6), (0, 0.68), (-2.7, 0.6), (-2.95, 0)], 0.16, PALE, 0.03, basis, mid)
    for s in (-1, 1):
        front = heading(*(along * s)[[0, 2]])
        p = mid + along * s * 0.1
        b.text('BEACH||PRAIA', tuple(p - (0, 0.02, 0)), front, 0.95, '#1c1612', width=4.8)
        for e in (-1, 1):
            horn(wood, mid + across * e * 2.75 + along * s * 0.03, across * e + (0, 0.3, 0), (0, 1, 0), 0.62, 0.16, 0.2, TIMBER, 380, 12)
    for e in (-1, 1):
        p = mid + across * e * 3.6 + (0, 1.1, 0)
        wood.tube([p + (0, 0.6, 0), p], 0.014, IRON, 4)
        b.place('lanterna', tuple(p), 0, 1.5)
    b.point('perch', tuple(top + (0, 0.05, 0)), 0)
    for i, (u, v, kind, scale) in enumerate(((right + 5.5, 3.0, 'agave', 1.2), (right + 4.6, -4.5, 'bush_flower', 1.1), (left - 5.0, 4.0, 'bush_flower', 1.2), (right + 1.0, 7.5, 'agave', 1.0), (right + 3.0, -7.0, 'fern', 1.6), (left + 1.5, -6.5, 'agave', 1.1))):
        x, z = cx + across[0] * u + along[0] * v, cz + across[2] * u + along[2] * v
        b.plant(kind, x, z, None, scale)
        del i
    x, z = cx + across[0] * (right + 7.0) + along[0] * -1.5, cz + across[2] * (right + 7.0) + along[2] * -1.5
    b.point('spark', level(b, x, z))


def rib(c, base, axis, side, half, tall, w=0.34, d=0.42, cut=1.0, flare=0.4, m=TIMBER):
    out = np.cross(axis, (0, 1, 0)) * side
    path = []
    for t in np.linspace(0, cut, 9):
        a = t * math.pi * 0.5
        x = half * math.sin(a) ** 0.62 * (1 + flare * max(0, t - 0.6))
        y = tall * (1 - math.cos(a) ** 0.9) * 0.55 + tall * 0.45 * t ** 1.5
        path.append(base + out * x + (0, y, 0))
    c.path_beam(path, w, d, m, 0.05, up=axis, width_at=lambda t: 1.08 - 0.42 * t)
    return path


def ship(b):
    c = b.clay('navio', 103)
    x0, z0, x1, z1 = SHIP
    axis = unit(np.array([x1 - x0, 0, z1 - z0]))
    side = np.cross(axis, (0, 1, 0))
    length = math.hypot(x1 - x0, z1 - z0)
    r = random.Random(12)
    tilt = 0.07
    n = 10
    paths = {-1: [], 1: []}
    for i in range(n):
        t = i / (n - 1)
        o = np.array([x0, 0, z0]) + axis * length * t * 0.82
        g = b.ground(o[0], o[2])
        q = math.sin(math.pi * (0.14 + 0.74 * t)) ** 0.7
        half, tall = 3.75 * q, 4.7 + 1.9 * abs(2 * t - 1) ** 2
        base = np.array([o[0], g - 1.15, o[2]])
        for s in (-1, 1):
            cut = 1.0
            if (i, s) in ((3, 1), (6, -1)):
                cut = r.uniform(0.62, 0.74)
            if (i, s) == (7, 1):
                continue
            tip = rib(c, base + side * s * 0.1, axis, s, half * (1 + tilt * s), tall * (1 - tilt * s), 0.36, 0.44, cut)
            paths[s].append((t, tip, cut))
            if cut == 1.0:
                end = tip[-1]
                carve(c, end - (0, 0.05, 0), head(0.28, 0, 'knob'), TIMBER)
    for s in (-1, 1):
        whole = [p for _, p, k in paths[s] if k == 1.0]
        for level_, m in ((3, PALE), (4, TIMBER), (5, PALE), (8, TIMBER)):
            if level_ == 8:
                rail = [p[8] - (0, 0.35, 0) for p in whole]
                c.path_beam(smooth(rail, 1.2), 0.2, 0.34, TIMBER, 0.04)
                continue
            stop = len(whole) if s < 0 else (6 if level_ < 5 else 4)
            strip = [p[level_] + unit(p[level_] - p[level_ - 1]) * 0.0 + np.cross(axis, unit(p[level_] - p[level_ - 1])) * s * -0.24 for p in whole[:stop]]
            if len(strip) < 3:
                continue
            path = smooth(strip, 1.1)
            up = unit(whole[len(whole) // 2][level_] - whole[len(whole) // 2][level_ - 1])
            c.path_beam(path, 0.09, 0.62, m, 0.02, up=up)
    bow = np.array([x1, 0, z1]) + axis * 1.2 + side * 3.2
    g = b.ground(bow[0], bow[2])
    lean = unit(side * 0.24 + np.array([0, 1, 0]))
    neck = []
    for t in np.linspace(0, 1, 13):
        a = t * 1.9
        neck.append(np.array([bow[0], g - 1.4, bow[2]]) - axis * 2.4 * math.cos(a) + axis * 1.9 * t + lean * (9.6 * t ** 0.86))
    c.path_beam(neck, 0.5, 0.95, TIMBER, 0.09, up=axis, width_at=lambda t: (1.1 - 0.45 * t, 1.15 - 0.55 * t))
    tip = unit(neck[-1] - neck[-2])
    horn(c, neck[-1] - tip * 0.1, tip, axis, 2.35, 0.34, 0.52, TIMBER, 520, 26, 0.3, 0.9, 0.3)
    for k in range(4):
        p = neck[4 + k * 2]
        c.lashing(p, neck[5 + k * 2] - p, 0.66, 0.98, 5, 0.05, up=axis)
    for s in (-1, 1):
        for k, (h, l) in enumerate(((2, 3.4), (3, 4.1), (4, 3.0), (5, 2.2))):
            p = neck[h]
            out = side * s
            path = [p, p - axis * l * 0.35 + out * 0.75, p - axis * l * 0.75 + out * 1.35 - (0, 0.25, 0), p - axis * l + out * 1.5 - (0, 0.45, 0)]
            c.path_beam(smooth(path, 0.6), 0.09, 0.56, PALE if k % 2 else TIMBER, 0.02, up=(0, 1, 0))
    b.collider('cylinder', (bow[0], g + 2.0, bow[2]), radius=0.7, height=4.4, surface='wood')
    for s in (-1, 1):
        ends = [p for _, p, _ in paths[s]]
        a, d = ends[0][5], ends[-1][5]
        mid = (a + d) / 2
        l = float(np.linalg.norm((d - a)[[0, 2]]))
        gy = b.ground(mid[0], mid[2])
        b.collider('box', (mid[0] + side[0] * s * 0.5, gy + 1.3, mid[2] + side[2] * s * 0.5), half=(0.22, 1.5, l / 2), yaw=heading(axis[0], axis[2]), surface='wood')
    foot = np.array([x0, 0, z0]) + axis * length * 0.47 - side * 1.9
    fg = b.ground(foot[0], foot[2])
    mast_low = np.array([foot[0], fg - 0.8, foot[2]])
    way = unit(np.array([0, 1, 0]) - side * 0.12 + axis * 0.07)
    mast_top = mast_low + way * 14.0
    c.log(mast_low, mast_low + way * 9.2, 0.4, 0.31, TIMBER, 11, 4)
    c.log(mast_low + way * 8.6 + axis * 0.34, mast_top + axis * 0.34, 0.23, 0.13, TIMBER, 9, 2)
    c.lashing(mast_low + way * 8.95 + axis * 0.17, way, 0.8, 1.05, 7, 0.05, up=axis)
    b.collider('cylinder', (foot[0], fg + 2, foot[2]), radius=0.5, height=4.2, surface='wood')
    c.lathe([(0.42, -0.5), (1.15, 0.0), (1.2, 0.12), (1.24, 0.9), (1.16, 0.93), (1.1, 0.14), (0.4, 0.1)], PALE, 14, tuple(mast_low + way * 11.6 + axis * 0.2))
    yard = mast_low + way * 10.3 + axis * 0.55
    tiltd = unit(side + (0, 0.1, 0))
    c.path_beam([yard - tiltd * 5.6 + (0, 0.35, 0), yard - tiltd * 2.5, yard, yard + tiltd * 2.5, yard + tiltd * 5.6 + (0, 0.35, 0)], 0.3, 0.34, TIMBER, 0.06, up=(0, 1, 0), width_at=lambda t: 0.6 + 0.6 * math.sin(math.pi * t))
    for q in np.linspace(-5.0, 5.0, 9):
        c.lashing(yard + tiltd * q + (0, 0.02 * q * q * 0.5, 0), tiltd, 0.36, 0.4, 2, 0.035)
    face = unit(np.cross(tiltd, (0, 1, 0)))
    if face @ axis > 0:
        face = -face

    def sail(q):
        rows, cols = 12, 14
        wide, tall = 9.8, 7.4
        grid = []
        for i in range(rows + 1):
            v = i / rows
            row = []
            for j in range(cols + 1):
                u = 2 * j / cols - 1
                edge = 1 - 0.1 * math.sin(math.pi * v)
                belly = 1.75 * math.sin(math.pi * min(1, 0.1 + 0.86 * v)) * (1 - abs(u) ** 2.4)
                y = -0.12 - tall * v * (1 - 0.1 * (1 - u * u) * v) + 0.0
                row.append((u * wide / 2 * edge, y, belly + 0.12 * math.sin(u * 9 + v * 3) * v))
            grid.append(row)
        g_ = np.array(grid)
        q.sheet(g_, INK, flip=True)
        q.sheet(g_ - (0, 0, 0.03), INK, dark=np.full(g_.shape[:2], 0.1))
        for j in range(0, cols + 1, 2):
            q.tube([g_[i, j] + (0, 0, 0.02) for i in range(rows + 1)], 0.03, INK, 4)
        q.tube([g_[-1, j] for j in range(cols + 1)], 0.07, ROPE, 6, skew=0.7)
        for j in (0, cols):
            q.tube([g_[i, j] for i in range(rows + 1)], 0.06, ROPE, 6, skew=0.7)
        for u, v, w, h in ((-0.62, 0.72, 0.9, 0.7), (0.55, 0.28, 0.8, 0.9)):
            q.sheet(np.array([[surface(g_, uu, vv, 0.035) for uu in np.linspace(u - w / 10, u + w / 10, 4)] for vv in np.linspace(v - h / 14, v + h / 14, 4)]), CREAM if u < 0 else 'cloth_red', flip=True)
        mark(q, g_)
        for s in (-1, 1):
            q.tube([g_[-1, 0 if s < 0 else cols], (s * 5.8, -tall - 3.4, -1.0)], 0.035, ROPE, 5, skew=0.7)
    b.model('vela_negra', sail, reach=900, seed=104)
    b.mover('vela negra', ['vela_negra'], 'swing', at=tuple(float(round(v, 3)) for v in yard + face * 0.3), yaw=math.atan2(face[0], face[2]), angle=0.05, period=5.2, axis='x')
    b.sail = (yard + face * 0.3, math.atan2(face[0], face[2]))
    for s, q in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        a = mast_low + way * 11.2
        end = np.array([x0, 0, z0]) + axis * (length * 0.47 + q * 7.2) + side * s * 5.2
        end[1] = b.ground(end[0], end[2]) + 0.1
        c.tube(sag(a, end, 0.5, 8), 0.045, ROPE, 5, skew=0.7)
        c.log((end[0], end[1] - 0.5, end[2]), (end[0], end[1] + 0.6, end[2]), 0.12, 0.1, TIMBER, 7)
    shroud = [np.array([foot[0], fg, foot[2]]) + side * 3.6 + axis * q for q in (-1.5, -0.75, 0, 0.75, 1.5)]
    for p in shroud:
        c.tube([p + (0, 1.9, 0), mast_low + way * 9.6], 0.032, ROPE, 5, skew=0.7)
    for t in np.linspace(0.06, 0.82, 10):
        c.tube([(shroud[0] + (0, 1.9, 0)) * (1 - t) + (mast_low + way * 9.6) * t, (shroud[-1] + (0, 1.9, 0)) * (1 - t) + (mast_low + way * 9.6) * t], 0.024, ROPE, 4)
    swing_at = paths[-1][2][1][-2] * 0.5 + paths[1][2][1][-2] * 0.5
    a, d = paths[-1][2][1][-2], paths[1][2][1][-2]
    if len(paths[1][2][1]):
        c.log(a, d, 0.17, 0.15, TIMBER, 8, 3, bow=0.03)

        def seat(q):
            for s in (-1, 1):
                q.tube([(s * 0.42, 0, 0), (s * 0.4, -2.55, 0)], 0.026, ROPE, 5, skew=0.7)
            q.beam((-0.6, -2.58, 0), (0.6, -2.58, 0), 0.32, 0.07, PALE, 0.015)
        b.model('balanco', seat, reach=200, seed=105)
        b.mover('balanco do navio', ['balanco'], 'swing', at=tuple(float(round(v, 3)) for v in swing_at + (0, 0.05, 0)), yaw=math.atan2(axis[0], axis[2]), angle=0.42, period=3.0)
    start = np.array([x0, 0, z0]) - axis * 9.4
    gy = b.ground(start[0], start[2])
    end = ramp(b, c, (start[0], gy - 0.015, start[2]), heading(axis[0], axis[2]), 6.4, 4.6, 1.55, 21)
    b.point('ramp', tuple(end), heading(axis[0], axis[2]))
    hit = np.array([x0, 0, z0]) + axis * (length * 0.13)
    b.point('spark', (hit[0], end[1] + 1.05, hit[2]))
    for i in range(12):
        t = r.uniform(0.0, 1.1)
        p = np.array([x0, 0, z0]) + axis * length * t + side * r.choice((-1, 1)) * r.uniform(4.6, 7.5)
        yaw = r.uniform(0, TAU)
        d = np.array([math.cos(yaw), 0, math.sin(yaw)]) * r.uniform(0.8, 1.9)
        gp = b.ground(p[0], p[2])
        c.beam(p - d + (0, gp + 0.02, 0), p + d + (0, gp + r.uniform(0.05, 0.4), 0), 0.3, 0.08, PALE if i % 2 else TIMBER, 0.015, wobble=0.03)
    b.point('flag', tuple(mast_top + axis * 0.34 + (0, 0.05, 0)), 0.5, width=3.6, height=1.5, color='#e8e4da', style='pennant')
    b.point('perch', tuple(neck[-1] + (0, 1.4, 0)), 0)
    b.spot(level(b, *(np.array([x0, z0]) + (axis * 6 + side * 7.6)[[0, 2]])), heading(*(-side)[[0, 2]]), 'photo')


def surface(g, u, v, lift):
    rows, cols = g.shape[0] - 1, g.shape[1] - 1
    a, b_ = min(max(v, 0), 1) * rows, (min(max(u, -1), 1) + 1) / 2 * cols
    i, j = min(int(a), rows - 1), min(int(b_), cols - 1)
    fa, fb = a - i, b_ - j
    p = (g[i, j] * (1 - fb) + g[i, j + 1] * fb) * (1 - fa) + (g[i + 1, j] * (1 - fb) + g[i + 1, j + 1] * fb) * fa
    return p + (0, 0, lift)


def mark(c, g, m=CREAM):
    wide, tall = 9.8, 7.4
    to = lambda x, y: surface(g, x / (wide / 2), (y + 0.12) / tall, 0.045)
    cx, cy, h = 0.0, 3.55, 3.3
    for s in (-1, 1):
        spine = []
        for t in np.linspace(-1, 1, 25):
            hook = 0.0
            if abs(t) > 0.72:
                hook = (abs(t) - 0.72) / 0.28
            nose = max(0.0, 1 - abs(t) / 0.2)
            x = 1.55 - 0.62 * hook ** 1.7 + 0.42 * nose ** 1.5
            spine.append((s * x + cx, cy + t * h / 2))
        left, right = [], []
        for i, (x, y) in enumerate(spine):
            p, q = spine[max(0, i - 1)], spine[min(len(spine) - 1, i + 1)]
            d = unit(np.array([q[0] - p[0], q[1] - p[1], 0]))
            w = 0.2
            left.append(to(x - d[1] * w, y + d[0] * w))
            right.append(to(x + d[1] * w, y - d[0] * w))
        c.sheet(np.array([left, right]), m, flip=False)
        c.sheet(np.array([left, right]), m, flip=True)
    ring = [to(cx + math.cos(a) * 0.34, cy + 0.72 + math.sin(a) * 0.34) for a in np.linspace(0, TAU, 17)]
    mid = [to(cx, cy + 0.72)] * 17
    c.sheet(np.array([mid, ring]), m, flip=False)
    c.sheet(np.array([mid, ring]), m, flip=True)


def camp(b):
    c = b.clay('fogueira', 106)
    x, z = -88.4, 311.0
    g = b.ground(x, z)
    r = random.Random(4)
    for i in range(13):
        a = TAU * i / 13
        q = r.uniform(0.28, 0.42)
        px, pz = x + math.cos(a) * 1.25, z + math.sin(a) * 1.25
        c.boulder(q, MOSS if i % 3 else ROCK, 1, (1.1, 0.85, 1), 0.25, (px, b.ground(px, pz) + q * 0.35, pz))
    for i in range(8):
        a = TAU * i / 8 + 0.2
        c.log((x + math.cos(a) * 0.85, g - 0.05, z + math.sin(a) * 0.85), (x - math.cos(a) * 0.12, g + 1.25, z - math.sin(a) * 0.12), 0.11, 0.075, 'bark', 7, 1, cap_m=PLAIN)
    b.point('fire', (x, g + 0.12, z), size=1.4)
    b.point('sound', (x, g, z), kind='fire', radius=16)
    b.collider('cylinder', (x, g + 0.4, z), radius=1.4, height=0.9)
    for i, a in enumerate((-0.3, 0.75, 1.8, 2.85, 3.95, 5.0)):
        px, pz = x + math.cos(a) * 3.9, z + math.sin(a) * 3.9
        t = np.array([-math.sin(a), 0, math.cos(a)])
        p, q = np.array([px, 0, pz]) - t * 1.15, np.array([px, 0, pz]) + t * 1.15
        p[1], q[1] = b.ground(p[0], p[2]) + 0.24, b.ground(q[0], q[2]) + 0.24
        c.log(p, q, 0.29, 0.27, 'bark', 10, 3, 0.05, cap_m=PLAIN)
        if i in (1, 2, 4):
            b.spot((px, b.ground(px, pz) + 0.02, pz), heading(x - px, z - pz), 'sit', 0.5)
        del i
    for s in (-1, 1):
        with c.at((x + s * 6.4, b.ground(x + s * 6.4, z - 2.2), z - 2.2), yaw=0.3 * s):
            post(c, (0, 0, 0), 2.6, 0.24, 'spire', TIMBER, 0.3)
    p = [(x + s * 6.4, b.ground(x + s * 6.4, z - 2.2) + 2.5, z - 2.2) for s in (-1, 1)]
    hang(b, 'varal_9', p[0], p[1], 9)


def starfish(c, at, r, m='paint_red', spin=0.0, up=(0, 1, 0)):
    side, top, f = frame_of(up, (0, 0, 1))
    pts = []
    for i in range(10):
        a = spin + TAU * i / 10
        q = r if i % 2 == 0 else r * 0.36
        pts.append((math.cos(a) * q, math.sin(a) * q))
    o = np.asarray(at, float)
    ring = [o + side * x + top * y for x, y in pts]
    mid = o + f * r * 0.24
    verts = ring + [mid]
    faces = [(i, (i + 1) % 10, 10) for i in range(10)]
    n = np.cross(np.array(verts[1]) - verts[0], np.array(verts[10]) - verts[0])
    if n @ f < 0:
        faces = [t[::-1] for t in faces]
    c.raw(verts, faces, m)


def pools(b):
    c = b.clay('pocas de mare', 107)
    r = random.Random(21)
    for k, (x, z, w) in enumerate(((-126.0, 344.0, 3.1), (-118.6, 339.4, 2.3), (-133.4, 338.6, 2.5))):
        g = b.lowest(x, z, w * 0.8)
        n = 13
        for i in range(n):
            a = TAU * i / n + r.uniform(-0.12, 0.12)
            q = w * r.uniform(0.95, 1.18)
            size = r.uniform(0.5, 1.15) * (w / 2.6)
            px, pz = x + math.cos(a) * q, z + math.sin(a) * q
            c.boulder(size, 'cliff' if i % 3 else MOSS, 2 if size > 0.7 else 1, (1.15, r.uniform(0.5, 0.85), 1), 0.3, (px, b.ground(px, pz) + size * 0.12, pz))
            if r.random() < 0.55:
                starfish(c, (px + math.cos(a) * -size * 0.7, b.ground(px, pz) + size * 0.62, pz - math.sin(a) * size * 0.7), 0.19, ('paint_red', 'paint_yellow')[i % 2], r.random() * 6, (-math.cos(a) * 0.7, 1, -math.sin(a) * 0.7))
        ring = [(x + math.cos(TAU * i / 20) * w, z + math.sin(TAU * i / 20) * w) for i in range(20)]
        y = g + 0.13
        c.fan([(px, g + 0.03, pz) for px, pz in ring][::-1], 'sand_wet', 0.25)
        c.fan([(px, y, pz) for px, pz in ring][::-1], 'glass_clear', 0.0)
        for i in range(4):
            a, q = r.uniform(0, TAU), r.uniform(0, w * 0.65)
            starfish(c, (x + math.cos(a) * q, g + 0.05, z + math.sin(a) * q), r.uniform(0.14, 0.24), ('paint_red', 'paint_yellow', CORAL)[i % 3], r.random() * 6)
        for i in range(9):
            a, q = r.uniform(0, TAU), r.uniform(0, w * 0.8)
            c.boulder(r.uniform(0.07, 0.2), MOSS, 1, (1, 0.6, 1), 0.2, (x + math.cos(a) * q, g + 0.05, z + math.sin(a) * q))
        b.collider('cylinder', (x, g + 0.1, z), radius=w * 1.05, height=0.55)
        del k
    px, pz = -133.4, 338.6
    b.point('spark', (px, b.ground(px, pz) + 0.1, pz - 0.2))


def drift(c, seed=0, l=3.6):
    r = random.Random(seed)
    path = [np.array([-l / 2 + l * t, 0.16 + 0.3 * math.sin(t * 2.6 + seed) * t, 0.34 * math.sin(t * 4 + seed)]) for t in np.linspace(0, 1, 9)]
    c.tube(path, lambda t: 0.23 - 0.15 * t, 'planks_weathered', 8, caps=True)
    for i in range(4):
        p = path[2 + i]
        d = unit(np.array([0.7, r.uniform(0.3, 1.1), r.choice((-1, 1)) * r.uniform(0.5, 1.1)]))
        q = r.uniform(0.5, 1.2)
        c.tube([p, p + d * q * 0.5 + (0, 0.05, 0), p + d * q + (0, 0.16, 0)], lambda t: 0.09 - 0.06 * t, 'planks_weathered', 6)
    for i in range(5):
        a = TAU * i / 5
        c.tube([path[0], path[0] + (-0.22, math.cos(a) * 0.22, math.sin(a) * 0.22), path[0] + (-0.5, math.cos(a) * 0.5, math.sin(a) * 0.5)], lambda t: 0.1 - 0.075 * t, 'planks_weathered', 5)


def shore(b):
    b.model('madeira_a', lambda c: drift(c, 1, 3.8), reach=260, seed=111)
    b.model('madeira_b', lambda c: drift(c, 5, 2.7), reach=260, seed=112)
    r = random.Random(8)
    for x, z in ((-109, 349.5), (-72, 350.5), (-46, 351.5), (-11, 352.8), (32, 352.4), (96, 347.5), (141, 341.2), (173, 340.4)):
        b.place(r.choice(('madeira_a', 'madeira_b')), level(b, x, z, -0.02), r.uniform(0, TAU), r.uniform(0.8, 1.2), r.uniform(0.95, 1.15))
    c = b.clay('praia miudezas', 108, detail=True)
    for i in range(46):
        x = r.uniform(-140, 176)
        z = 344 + r.uniform(-7, 5)
        g = b.ground(x, z)
        if g < 0.15:
            continue
        kind = i % 4
        if kind == 0:
            starfish(c, (x, g + 0.01, z), r.uniform(0.13, 0.22), r.choice(('paint_red', 'paint_yellow')), r.random() * 6)
        elif kind == 1:
            s = r.uniform(0.07, 0.13)
            c.lathe([(0.0, 0.0), (s, 0.01), (s * 0.95, s * 0.35), (s * 0.5, s * 0.75), (0.0, s * 0.9)], 'matte_white', 7, (x, g - 0.01, z))
        elif kind == 2:
            c.boulder(r.uniform(0.1, 0.24), ROCK, 1, (1.1, 0.6, 1), 0.2, (x, g + 0.03, z))
        else:
            w = [np.array([x + 0.5 * t * math.cos(i), g + 0.015, z + 0.5 * t * math.sin(i) + 0.08 * math.sin(t * 9)]) for t in np.linspace(-1, 1, 7)]
            c.tube(w, 0.035, 'hedge', 4, dark=0.45)
    bottle(b, c)
    nest(b)


def bottle(b, c):
    x, z = -33.0, 353.6
    g = b.ground(x, z)
    with c.at((x, g + 0.1, z), yaw=0.5, pitch=0.0, roll=1.15):
        c.lathe([(0.1, -0.2), (0.12, -0.18), (0.12, 0.14), (0.05, 0.26), (0.045, 0.38), (0.055, 0.39)], 'glass_clear', 10)
        c.lathe([(0.04, 0.36), (0.045, 0.45), (0.0, 0.46)], 'bark', 8)
        c.log((0, -0.15, 0), (0, 0.15, 0), 0.05, 0.05, CREAM, 8)
    b.point('panel', level(b, x, z - 2.6), math.pi, panel={'kind': 'about'}, radius=4)


def nest(b):
    c = b.clay('ninho', 109)
    x, z = -136.0, 325.0
    r = random.Random(6)
    n = 16
    pts = []
    for i in range(n):
        a = TAU * i / n
        px, pz = x + math.cos(a) * 2.1, z + math.sin(a) * 2.1
        g = b.ground(px, pz)
        h = r.uniform(0.7, 0.95)
        c.log((px, g - 0.3, pz), (px + r.uniform(-0.05, 0.05), g + h, pz + r.uniform(-0.05, 0.05)), 0.05, 0.04, 'bark', 6)
        pts.append(np.array([px, g + h * 0.75, pz]))
    c.tube(pts, 0.022, ROPE, 5, closed=True, skew=0.7)
    c.tube([p - (0, 0.3, 0) for p in pts], 0.022, ROPE, 5, closed=True, skew=0.7)
    g = b.ground(x, z)
    c.lathe([(1.15, -0.05), (0.95, 0.12), (0.6, 0.2), (0.35, 0.1), (0.0, 0.05)], 'sand_dry', 16, (x, g, z))
    for i in range(9):
        a = TAU * i / 7
        q = 0.2 if i < 7 else 0.05
        c.lathe([(0.0, -0.06), (0.05, -0.03), (0.06, 0.02), (0.035, 0.06), (0.0, 0.075)], 'matte_white', 8, (x + math.cos(a) * q, g + 0.13, z + math.sin(a) * q))
    with c.at((x + 2.35, b.ground(x + 2.35, z - 1.3), z - 1.3), yaw=2.6):
        c.log((0, -0.4, 0), (0, 1.35, 0), 0.06, 0.05, TIMBER, 7)
        c.slab([(-0.62, 0.8), (0.6, 0.78), (0.66, 1.25), (-0.58, 1.28)], 0.06, PALE, 0.014, None, (0, 0, 0.07))
    p = rotation(2.6) @ np.array([0.01, 1.03, 0.105]) + (x + 2.35, b.ground(x + 2.35, z - 1.3), z - 1.3)
    b.text('TURTLE NEST||NINHO DE TARTARUGA', tuple(p), 2.6 + math.pi, 0.15, '#17120f', width=1.1)
    for dx, dz in ((4.2, 6.5), (5.4, 8.8), (3.4, 10.6)):
        b.point('animal', level(b, x + dx, z + dz), math.pi, kind='turtle', pose='stand', radius=2.5)


def poster(b, walk):
    c = b.clay('chegada', 110)
    for s, x in ((-1, 19.6), (1, 27.4)):
        (px, y, pz), _ = walk.place(x, HALF + 1.6)
        g = b.ground(px, pz)
        c.log((px, g - 0.8, pz), (px + s * 0.22, g + 7.6, pz), 0.16, 0.085, TIMBER, 9, 3, bow=0.012)
        c.lathe([(0.1, 7.55), (0.2, 7.65), (0.17, 7.85), (0.05, 8.15), (0.0, 8.2)], TIMBER, 8, (px + s * 0.22, g, pz))
        for i in range(5):
            a = TAU * i / 5
            c.block((0.5, 0.5, 0.4), MOSS if i % 2 else ROCK, 0.08, 0.05, (px + math.cos(a) * 0.36, g + 0.08, pz + math.sin(a) * 0.36), rotation(-a + math.pi / 2, 0.12), bottom=False)
        c.lashing((px + s * 0.05, g + 1.7, pz), (0, 1, 0.001), 0.34, 0.34, 6, 0.028, up=(0, 0, 1))
        b.point('flag', (px + s * 0.22, g + 7.5, pz), 0.4, width=2.6, height=1.45, color='#141414' if s < 0 else '#e8e4da', style='flag', **({'emblem': 'dot'} if s < 0 else {}))
        b.collider('cylinder', (px, g + 1.6, pz), radius=0.2, height=3.2, surface='wood')
        del y
    for x, z, kind, scale in ((17.6, 291.5, 'agave', 1.15), (29.2, 290.6, 'agave', 1.3), (30.6, 291.6, 'beach_grass', 1.2), (16.8, 293.4, 'beach_grass', 1.3), (28.4, 292.4, 'beach_grass', 1.1), (0.4, 291.6, 'beach_grass', 1.2), (-0.5, 290.4, 'agave', 0.9), (33.2, 289.2, 'bush_flower', 1.0), (36.0, 291.0, 'agave', 1.0), (38.5, 289.4, 'beach_grass', 1.3), (56.5, 289.0, 'bush_flower', 0.9), (61.5, 289.6, 'agave', 1.2)):
        if not b.near(x, z, 1.2):
            b.plant(kind, x, z, None, scale)


def greens(b, walk):
    r = random.Random(31)
    for i in range(70):
        x = r.uniform(-118, 146)
        s = walk.line.at_x(x)
        if any(abs(x - q) < h + 1.4 for q, h in OPENINGS) or 0 < x < 18:
            continue
        side = r.random() < 0.3
        u = -(HALF + r.uniform(0.7, 1.15)) if side else HALF + r.uniform(0.8, 2.2)
        px, pz = walk.line.flat(s, u)
        kiosk = any(a < px < d for a, d in ((-107.5, -99.5), (-52.5, -40.5), (-10.2, 0.2), (42.8, 53.2), (89, 100)))
        if kiosk and u > 0 or b.near(px, pz, 0.8):
            continue
        kind = r.choice(('beach_grass', 'beach_grass', 'agave', 'flower_white', 'flower_yellow', 'bush_flower') if not side else ('beach_grass', 'flower_white', 'flower_pink'))
        b.plant(kind, px, pz, None, r.uniform(0.7, 1.15) * (0.7 if kind == 'agave' else 1))


def sparks(b, walk):
    b.point('spark', (PIER_X, b.ground(PIER_X, 337.6), 337.6))
    b.point('spark', (PIER_X + 8.2, DECK_Y, NECK + 9.6))
    x, z = -70.0, 308.6
    b.point('spark', level(b, x, z))
    b.point('spark', level(b, 178.0, 316.0))


def contact(b):
    c = b.clay('contato', 113)
    x, z = PIER_X - 8.6, NECK + 5.4
    y = DECK_Y
    with c.at((x, y, z), yaw=math.pi / 2):
        for s in (-1, 1):
            carve(c, (s * 1.25, 0, 0), [(-0.1, 0.3), (1.9, 0.27), (1.95, 0.21), (2.05, 0.21), (2.1, 0.28), (2.6, 0.25)] + head(0.25, 2.6, 'knob')[1:], TIMBER)
        c.slab([(-1.3, 1.0), (1.3, 1.0), (1.42, 1.65), (1.3, 2.3), (-1.3, 2.3), (-1.42, 1.65)], 0.12, PALE, 0.025)
        with c.at((0, 2.75, 0), yaw=math.pi / 2):
            gable(c, 0.85, 0.7, 3.5, 2, 0.24, 0.13, 0.08, 7, 0.36, 1.6, step=0.4)
        c.block((0.8, 0.5, 0.42), 'paint_red', 0.06, 0.0, (0.0, 0.72, 0.12))
        c.beam((-0.26, 0.84, 0.345), (0.26, 0.84, 0.345), 0.05, 0.02, 'matte_black', 0.0, up=(0, 1, 0))
        c.beam((0, 0, 0.1), (0, 0.5, 0.1), 0.16, 0.16, TIMBER, 0.02, up=(0, 0, 1))
    b.collider('box', (x, y + 1.2, z), half=(1.4, 1.2, 0.3), yaw=math.pi / 2, surface='wood')
    f = np.array([1.0, 0, 0])
    b.text('CONTACT||CONTATO', (x + 0.07, y + 1.93, z), -math.pi / 2, 0.42, '#17120f', width=2.4)
    b.text('contato@lucas-lima.dev', (x + 0.07, y + 1.4, z), -math.pi / 2, 0.21, '#17120f', width=2.4)
    b.point('panel', (x + 3.4, y, z), -math.pi / 2, panel={'kind': 'socials'}, radius=5)
    del f


def fishing(b):
    c = b.clay('pesca', 114)
    y = DECK_Y
    r = random.Random(3)
    rods = [(PIER_X - HALF_W, 351.5, -1), (PIER_X - HALF_W, 365.0, -1), (PIER_X + HALF_W, 371.6, 1), (PIER_X - WIDE, 390.0, -1), (PIER_X - 6.6, END, 0)]
    for i, (x, z, s) in enumerate(rods):
        out = np.array([s, 0, 0]) if s else np.array([0, 0, 1.0])
        a = np.array([x, y + 0.55, z]) - out * 0.55
        tip = np.array([x, y + 2.6, z]) + out * 2.9
        mid = (a + tip) / 2 + (0, 0.22, 0)
        c.tube(smooth([a, mid, tip], 0.5), lambda t: 0.026 - 0.018 * t, PLAIN, 5)
        c.tube([tip, tip + out * 0.9 + (0, -(y + 2.4), 0)], 0.008, CREAM, 3)
        c.lathe([(0.0, -0.05), (0.06, 0.0), (0.0, 0.05)], 'paint_red', 6, tuple(tip + out * 0.9 + (0, -(y + 2.45), 0)))
        p = np.array([x, y, z]) - out * 0.95 + np.array([out[2], 0, out[0]]) * 0.3
        if i != 4:
            b.spot(tuple(p), math.atan2(-out[0], -out[2]), 'idle')
        with c.at((p[0] + 0.5 * out[2], y, p[2] + 0.75 * abs(out[0]))):
            bucket(c, 'metal_brushed', 'paint_red')
    for z0 in (357.2, 360.2, 363.0):
        rows, cols = 7, 9
        g = np.array([[(PIER_X + HALF_W + 0.05 + 0.1 * math.sin(i * 1.3 + j), y + 0.92 - 1.5 * i / rows - 0.12 * math.sin(math.pi * j / cols), z0 + 2.7 * j / cols) for j in range(cols + 1)] for i in range(rows + 1)])
        for i in range(rows + 1):
            c.tube(list(g[i]), 0.012, CREAM if z0 < 360 else 'cloth_blue', 3)
        for j in range(cols + 1):
            c.tube(list(g[:, j]), 0.012, CREAM if z0 < 360 else 'cloth_blue', 3)
        for j in range(0, cols + 1, 3):
            c.lathe([(0.0, -0.08), (0.08, 0.0), (0.0, 0.08)], 'paint_red', 7, tuple(g[-1, j]))
    for x, z, s in ((PIER_X + 5.0, NECK + 1.4, 0.8), (PIER_X + 6.0, NECK + 1.9, 0.7), (PIER_X + 5.3, NECK + 2.5, 0.75)):
        with c.at((x, y, z), yaw=r.uniform(-0.3, 0.3)):
            crate(c, s, PALE, TIMBER, int(x * 3))
    with c.at((PIER_X + 5.3, y + 0.8, NECK + 1.5), yaw=0.3):
        crate(c, 0.6, 'planks_blue', TIMBER, 6)
    coil = [(PIER_X - 4.9 + math.cos(a) * (0.42 - a * 0.004), y + 0.05 + a * 0.012, END - 1.6 + math.sin(a) * (0.42 - a * 0.004)) for a in np.linspace(0, TAU * 4, 50)]
    c.tube(coil, 0.05, ROPE, 5, skew=0.7)


def build(b, walk):
    arch(b)
    ship(b)
    camp(b)
    pools(b)
    shore(b)
    poster(b, walk)
    greens(b, walk)
    sparks(b, walk)
    contact(b)
    fishing(b)
    b.point('spawn', (20.0, b.ground(20, 276), 276.0), math.pi)
