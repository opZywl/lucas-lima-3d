from serra_bridge import *
POOL = 33.24
HOLE = (-294.8, -175.8, 0.85)
GATE = 22.0
CROSS = ((-288.6, POOL + 0.06, -174.9), (-245.6, 37.75, -169.9))
START, END = -38.0, 64.0


def rim(a):
    return 18.6 + 1.1 * math.sin(math.radians((a - START) / (END - START) * 180)) + 0.35 * math.sin(math.radians(a * 5))


def spot_at(a, r, lift=0.0):
    q = math.radians(a)
    return np.array([FALLS[0] + math.cos(q) * r, POOL + lift, FALLS[1] + math.sin(q) * r])


def fan(b, c):
    n = 54
    inner = 9.6
    for i in range(n):
        a0, a1 = lerp(START, END, i / n), lerp(START, END, (i + 1) / n)
        mid = (a0 + a1) / 2
        r1 = rim(mid) + c.rng.uniform(-0.12, 0.16)
        spans = [(inner, r1)]
        for r in np.arange(inner, r1, 0.2):
            p = spot_at(mid, r)
            if math.hypot(p[0] - HOLE[0], p[2] - HOLE[1]) < HOLE[2] + 0.1:
                spans = [(inner, r - 0.05)]
                q = r
                while math.hypot(*(spot_at(mid, q)[[0, 2]] - HOLE[:2])) < HOLE[2] + 0.1:
                    q += 0.1
                spans.append((q, r1))
                break
        shade, tilt = c.rng.uniform(0, 0.12), c.rng.uniform(-0.01, 0.01)
        for r0, r2 in spans:
            gap = 0.022
            ring = [spot_at(a0, r0) + (0, tilt, 0), spot_at(a0, r2) + (0, tilt, 0), spot_at(a1, r2) + (0, tilt, 0), spot_at(a1, r0) + (0, tilt, 0)]
            side_ = [unit(np.cross((0, 1, 0), ring[1] - ring[0])), unit(np.cross((0, 1, 0), ring[2] - ring[3]))]
            ring = [ring[0] - side_[0] * gap, ring[1] - side_[0] * gap, ring[2] + side_[1] * gap, ring[3] + side_[1] * gap]
            low = [p - (0, 0.18, 0) for p in ring]
            uv = c.grain(DECK, 0.6)
            long = r2 - r0
            top = [uv(0, 0), uv(long, 0), uv(long, 0.34), uv(0, 0.3)]
            c.emit(ring + low, [(3, 2, 1, 0), (1, 2, 6, 5), (0, 1, 5, 4), (2, 3, 7, 6)], [[top[3], top[2], top[1], top[0]], [uv(0, 0), uv(0.3, 0), uv(0.3, 0.1), uv(0, 0.1)], [uv(0, 0), uv(long, 0), uv(long, 0.1), uv(0, 0.1)], [uv(0, 0), uv(long, 0), uv(long, 0.1), uv(0, 0.1)]], DECK, shade)
    for r, w in ((10.6, 0.26), (14.4, 0.3), (17.9, 0.34)):
        path = [spot_at(a, r, -0.28) for a in np.linspace(START, END, 15)]
        c.path_beam(path, w, w * 1.1, TIMBER, 0.045, up=(0, 1, 0))
    curb = [spot_at(a, rim(a) - 0.06, -0.12) for a in np.linspace(START, END, 22)]
    c.path_beam(curb, 0.38, 0.46, TIMBER, 0.09, up=(0, 1, 0))
    tops = []
    for r, count in ((14.4, 7), (17.9, 9)):
        row = []
        for a in np.linspace(START + 3, END - 3, count):
            p = spot_at(a, r, -0.4)
            low = b.drop(p[0], p[2])
            if low > p[1] - 0.3:
                row.append(None)
                continue
            lean = spot_at(a, r - min(2.0, (p[1] - low) * 0.12), 0)
            foot = np.array([lean[0], b.drop(lean[0], lean[2]) - 0.5, lean[2]])
            c.log(foot, p, 0.34, 0.27, TIMBER, 9, 2, 0.06, lip=0.0)
            c.boulder(0.72, MOSS, 1, (1.2, 0.7, 1.1), 0.25, foot + (0, 0.45, 0), scale=2.0)
            row.append((foot, p))
        tops.append(row)
        for one, two in zip(row[:-1], row[1:]):
            if one and two and one[1][1] - one[0][1] > 2.5:
                c.beam(lerp(one[0], one[1], 0.35), lerp(two[0], two[1], 0.94), 0.25, 0.27, TIMBER, 0.05)
                c.beam(lerp(two[0], two[1], 0.35), lerp(one[0], one[1], 0.94), 0.25, 0.27, TIMBER, 0.05)
    for a in np.linspace(START + 2, END - 2, 9):
        p = spot_at(a, rim(a), -0.3)
        d = unit(p - spot_at(a, 0, -0.3))
        c.beam(p - d * 1.4, p + d * 0.35, 0.4, 0.44, TIMBER, 0.09)
        horn(c, p + d * 0.35, d, (0, -1, 0), size=0.6, w=0.34, h=0.38, n=7)
    edge = [a for a in np.linspace(START, END, 12)]
    open_ = (GATE - 6.2, GATE + 6.2)
    rail_at = lambda a: spot_at(a, rim(a) - 0.2)
    runs = [[START] + [a for a in edge[1:] if a < open_[0] - 3] + [open_[0]], [open_[1]] + [a for a in edge if a > open_[1] + 3 and a < END - 1] + [END]]
    for run in runs:
        for i, (a0, a1) in enumerate(zip(run[:-1], run[1:])):
            rail(c, rail_at(a0), rail_at(a1), 1.05, 1.9, rope=True, posts=(True, i == len(run) - 2))
        b.barrier([rail_at(a) for a in run], 1.15, 0.12)
    for a, r0 in ((START, 10.2), (END, 10.2)):
        rail(c, spot_at(a, r0), rail_at(a), 1.05, 1.9, rope=True, posts=(True, False))
        b.barrier([spot_at(a, r0), rail_at(a)], 1.15, 0.12)
    line = np.linspace(START, END, 15)
    b.prism([spot_at(a, rim(a)) for a in line], [spot_at(a, inner) for a in line], 0.3)


def tree_seat(b, c):
    x, z, r = HOLE
    with c.at((x, POOL, z)):
        hoop(c, (0, 0.0, 0), r + 0.12, 0.26, 0.24, TIMBER, 14, rotation(0, -math.pi / 2))
        for i in range(8):
            a0, a1 = TAU * i / 8, TAU * (i + 0.93) / 8
            q = lambda a, k, h: (math.cos(a) * k, h, math.sin(a) * k)
            ring = [q(a0, r + 0.02, 0.47), q(a0, r + 0.62, 0.47), q(a1, r + 0.62, 0.47), q(a1, r + 0.02, 0.47)]
            low = [(p[0], 0.33, p[2]) for p in ring]
            c.raw(ring + low, [(3, 2, 1, 0), (1, 2, 6, 5), (0, 1, 5, 4), (2, 3, 7, 6)], BRIGHT, 0.6, dark=c.rng.uniform(0, 0.2))
            if i % 2 == 0:
                c.beam(q(a0 + 0.24, r + 0.45, 0.0), q(a0 + 0.24, r + 0.45, 0.36), 0.22, 0.22, TIMBER, 0.05, up=(0, 0, 1))
    b.collider('cylinder', (x, POOL + 0.25, z), radius=r + 0.62, height=0.5, surface='wood')


RAMP = [(-300.9, 40.45, -160.3), (-301.1, 40.62, -162.0), (-301.4, 40.5, -163.8), (-301.7, 39.95, -165.6), (-302.0, 39.05, -167.6), (-302.3, 37.95, -169.8), (-302.6, 36.8, -172.0), (-302.9, 35.65, -174.4), (-303.2, 34.65, -176.8), (-303.5, 33.9, -179.2), (-303.8, 33.45, -181.4), (-304.0, 33.24, -183.4)]


def ramp(b, c):
    path = np.array([(x, y + 0.08, z) for x, y, z in RAMP])
    half = 2.35
    size = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
    n = int(size / 0.6)
    for i in range(n):
        p, q = along(path, i / n), along(path, (i + 1) / n)
        d = unit(q - p)
        r = unit(np.cross(d, (0, 1, 0)))
        up = np.cross(r, d)
        mid = (p + q) / 2 - up * 0.085
        c.beam(mid - r * (half + c.rng.uniform(0, 0.12)), mid + r * (half + c.rng.uniform(0, 0.12)), size / n - 0.035, 0.17, DECK, 0.03, up=up, dark=c.rng.uniform(0, 0.12))
        if i % 3 == 1 and 3 < i < n - 3:
            c.beam(mid - r * (half - 0.35) + up * 0.1, mid + r * (half - 0.35) + up * 0.1, 0.13, 0.05, 'planks_yellow', 0.0, up=up)
    lines = {}
    for s in (-1, 1):
        lines[s] = np.array([along(path, t) + np.cross(unit(along(path, min(1, t + 0.02)) - along(path, max(0, t - 0.02))), (0, 1, 0)) * s * (half + 0.02) for t in np.linspace(0, 1, 12)])
        c.path_beam(lines[s] + (0, 0.12, 0), 0.32, 0.36, TIMBER, 0.07, up=(0, 1, 0))
        c.path_beam(lines[s] - (0, 0.34, 0), 0.34, 0.42, TIMBER, 0.07, up=(0, 1, 0))
        for i in range(2, 11, 2):
            p = lines[s][i]
            low = b.drop(p[0], p[2])
            if p[1] - low > 0.7:
                c.log((p[0], low - 0.5, p[2]), (p[0], p[1] - 0.35, p[2]), 0.27, 0.23, TIMBER, 9, lip=0.0)
        for i in range(0, 11):
            rail(c, lines[s][i] + (0, 0.1, 0), lines[s][i + 1] + (0, 0.1, 0), 0.95, 2.2, rope=True, posts=(True, i == 10))
        b.barrier(lines[s], 1.05, 0.12)
    b.prism(lines[-1], lines[1], 0.4)


def stairs(b, c):
    a, e = np.array((-298.6, 33.2, -174.6)), np.array((-296.7, 40.3, -164.6))
    n = 26
    for i in range(n):
        p = lerp(a, e, i / n)
        h = lerp(a[1], e[1], (i + 1) / n)
        w = 1.95 + c.rng.uniform(-0.15, 0.2)
        c.block((w, 0.36, 0.66), WARM if i % 3 else ROCK, 0.1, 0.03, (p[0], h - 0.18, p[2]), rotation(-0.18 + c.rng.uniform(-0.06, 0.06)), scale=2.0, dark=c.rng.uniform(0, 0.1))
    for s in (-1, 1):
        for i in range(6):
            p = lerp(a, e, (i + 0.4) / 6)
            c.boulder(c.rng.uniform(0.45, 0.72), MOSS if i % 3 else ROCK, 1, (1, 0.8, 1.1), 0.26, (p[0] + s * 1.35, max(p[1], b.drop(p[0] + s * 1.35, p[2])) + 0.05, p[2]), scale=2.0)


def crossing(b, c):
    a, e = np.array(CROSS[0]), np.array(CROSS[1])
    line, r = rope_bridge(c, a, e, 3.3, 1.9, 0.34, 1.12, 2.35, 1.5, thick=0.1, rope=0.075, wild=0.03)
    f = unit((e - a) * (1, 0, 1))
    for p, way in ((a, -1), (e, 1)):
        for s in (-1, 1):
            q = p + r * s * 1.95 + f * way * 0.1
            bridge_post(c, (q[0], min(p[1], b.drop(q[0], q[2])) if way > 0 else p[1], q[2]), 3.55 + max(0, p[1] - b.drop(q[0], q[2])) * (way > 0), 0.46)
            foot = q + f * way * 3.0
            c.tube([q + (0, 3.3, 0), (foot[0], max(b.drop(foot[0], foot[2]), p[1] - 0.6 if way < 0 else -99), foot[2])], 0.09, ROPE, 6, skew=0.5)
        for s in (-1, 1):
            q = p + r * s * 1.95 + f * way * 0.1
            b.collider('cylinder', (q[0], p[1] + 1.6, q[2]), radius=0.28, height=3.4, surface='wood')
        top = p + f * way * 0.1 + (0, 3.75, 0)
        c.path_beam([top + r * s * 2.6 + (0, 0.3 * (abs(s) > 0.9), 0) for s in (-1, -0.5, 0, 0.5, 1)], 0.42, 0.46, 'planks_red', 0.1, up=(0, 1, 0))
        for s in (-1, 1):
            horn(c, top + r * s * 2.6 + (0, 0.3, 0), r * s, (0, 1, 0), size=0.7, w=0.38, h=0.4, n=8)
            q = p + r * s * 1.25 + f * way * 0.1
            b.place('lanterna', (q[0], p[1] + 3.62, q[2]), heading(f[0], f[2]), 1.0)
    drive_way(b, line, r, 1.62, 1.3)
    land = e + f * 1.9
    deck_ = [(e - r * 1.75), (e + f * 3.2 - r * 1.75)], [(e + r * 1.75), (e + f * 3.2 + r * 1.75)]
    for i in range(5):
        p = e + f * (0.3 + i * 0.64)
        lift = lerp(0.0, b.drop(p[0], p[2]) + 0.06 - p[1], smoothstep(0.5, 1.0, i / 4))
        c.beam(p - r * 1.75 + (0, lift - 0.05, 0), p + r * 1.75 + (0, lift - 0.08, 0), 0.6, 0.16, DECK, 0.03, dark=c.rng.uniform(0, 0.12))
    for run in deck_:
        run[1][1] = b.drop(run[1][0], run[1][2]) + 0.05
    b.prism(deck_[0], deck_[1], 0.4)
    return land, f, r


def far_side(b, c, land, f, r):
    x, z = -236.6, -167.6
    y = b.drop(x, z)
    yaw = face(x, z, -270, -186)
    with c.at((x, y, z), yaw=yaw):
        for s in (-1, 1):
            q = -0.4
            while q < 2.5:
                k = c.rng.uniform(0.3, 0.44)
                c.block((0.72 * c.rng.uniform(0.9, 1.1), k + 0.02, 0.7), WARM if c.rng.random() < 0.6 else ROCK, 0.09, 0.04, (s * 1.25, q + k / 2, 0), rotation(c.rng.uniform(-0.15, 0.15)), scale=2.0, dark=c.rng.uniform(0, 0.2))
                q += k
        c.block((3.7, 0.42, 0.9), WARM, 0.12, 0.05, (0, 2.78, 0), rotation(0.03, 0, 0.02), scale=2.0)
        c.block((2.7, 0.34, 0.75), ROCK, 0.1, 0.05, (0.05, 3.14, 0), rotation(-0.05), scale=2.0)
        c.boulder(0.42, MOSS, 1, (1.1, 0.7, 1), 0.22, (0, 3.45, 0), scale=2.0)
        c.block((1.7, 0.4, 0.9), ROCK, 0.1, 0.05, (0, 0.18, 0.1), scale=2.0)
        for i in range(5):
            candle(c, (-0.6 + 0.3 * i, 0.38, 0.05 + 0.08 * (i % 2)), 0.12 + 0.05 * (i % 3), 0.04)
    b.place('sino_vento_ferro', (x, y + 2.52, z), yaw, 1.0)
    b.collider('box', (x, y + 1.4, z), half=(1.7, 1.5, 0.45), yaw=yaw, surface='stone')
    dx, dz = front(yaw, 3.2)
    b.place('banco', (x + dx + side(yaw, 1.8)[0], b.drop(x + dx, z + dz), z + dz + side(yaw, 1.8)[1]), yaw)
    cairns(c, b, (-241.5, -164.6), 3, 1.4, 31)
    cairns(c, b, (-243.0, -176.6), 2, 1.0, 37)


def falls(b):
    b.clearing(FALLS[0], FALLS[1], 12)
    b.clearing(-284.1, -184.8, 2)
    b.clearing(-260.4, -177.6, 2)
    c = Clay('mirante', 200)
    fan(b, c)
    tree_seat(b, c)
    b.clay(c)
    c = Clay('mirante: rampa', 201)
    ramp(b, c)
    stairs(b, c)
    b.clay(c)
    c = Clay('ponte de corda', 202)
    far_side(b, c, *crossing(b, c))
    b.clay(c)
    c = Clay('mirante: coisas', 203)
    y = POOL
    pave(c, FALLS, y, 0.0, 1.6, 7, ('granite_rough', ROCK), 0.6)
    grounded_ring(b, c, FALLS, 1.7, 9.4, 8)
    telescope(c, spot_at(-24, 17.6), face(*spot_at(-24, 17.6)[[0, 2]], -273, -191), 0.12)
    for a, r in ((-10, 17.0), (46, 16.6)):
        p = spot_at(a, r)
        b.place('banco', tuple(p), face(p[0], p[2], -273, -191))
    for a, r, yaw in ((-34, 11.4, 0.3), (60, 11.0, 0.8)):
        p = spot_at(a, r)
        b.place('fogareu', (p[0], POOL, p[2]), yaw)
        b.point('fire', (p[0], POOL + 1.42, p[2]), size=0.6)
    for a, col in ((-30, '#fff8ee'), (12, '#302a4c'), (34, '#fff8ee')):
        p = spot_at(a, rim(a) - 0.25)
        yaw = face(p[0], p[2], *FALLS)
        pole(c, (p[0], POOL - 0.3, p[2]), 5.2, yaw, 1.1)
        fx, fz = front(yaw, 0.14)
        b.point('flag', (p[0] + fx, POOL + 4.65, p[2] + fz), yaw + math.pi, width=0.95, height=2.7, color=col, style='banner', emblem='dot' if col == '#302a4c' else None)
    for i, (x, z) in enumerate(((-314.0, -176.4), (-315.6, -181.8), (-313.4, -188.0))):
        c.boulder(0.9 + 0.25 * i, MOSS, 2, (1.2, 0.8, 1), 0.28, (x, POOL + 0.3, z), scale=1.6)
    b.place('lenha', (-311.8, POOL, -190.4), 2.2)
    b.point('sound', (-273.0, 24.0, -189.0), kind='waterfall', radius=60)
    b.clay(c)


def grounded_ring(b, c, center, r0, r1, seed):
    from serra_summit import grounded
    grounded(b, c, center, r0, r1, seed)


def sample(b):
    protos(b)
    trail_protos(b)
    falls(b)
    return [('a', (-315, 38.5, -170), (-285, 32, -186), 22), ('b', (-268, 31, -160), (-292, 32, -180), 24), ('c', (-300, 45, -154), (-303, 33, -184), 24), ('d', (-288, 36.5, -172), (-250, 35, -170), 24)]
