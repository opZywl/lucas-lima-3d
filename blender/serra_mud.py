from serra_grow import *

ROUTE = json.load(open(os.path.join(ROOT, 'blender', 'serra_route.json'), encoding='utf8'))
WIDE = 4.4
JUMPS = ((43.5, 0.5), (63.0, 0.62), (117.5, 0.5), (131.5, 0.62))


def kicker(b, c, track, s, rise=0.55, long=3.1, half=1.75):
    f = track.dir(s)
    yaw = track.yaw(s)
    n = 6
    left, right = [], []
    for i in range(n):
        t = i / (n - 1)
        q = s + (t - 1) * long
        y = rise * t ** 1.45 + 0.02
        l, r = track.at(q, -half), track.at(q, half)
        g = max(l[1], r[1], track.at(q, 0)[1])
        left.append((l[0], g + y, l[2]))
        right.append((r[0], g + y, r[2]))
    left, right = np.array(left), np.array(right)
    path = resample((left + right) / 2, 0.24)
    for i, p in enumerate(path):
        d = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        side_ = np.array([-d[2], 0, d[0]]) / math.hypot(d[0], d[2])
        up = np.cross(side_, d)
        c.beam(p - side_ * (half + c.rng.uniform(0, 0.12)) - up * 0.045, p + side_ * (half + c.rng.uniform(0, 0.12)) - up * 0.045, 0.225, 0.08, BRIGHT if c.rng.random() < 0.55 else DECK, 0.012, up=up, dark=c.rng.uniform(0, 0.25))
    for line, k in ((left, -1), (right, 1)):
        c.log(line[0] - (0, 0.22, 0), line[-1] - (0, 0.2, 0), 0.16, 0.15, 'bark', 9, cap_m='wood_plain')
        foot = track.at(s - 0.12, k * half)
        c.log((foot[0], foot[1] - 0.4, foot[2]), line[-1] - (0, 0.08, 0), 0.15, 0.13, 'bark', 9, cap_m='wood_plain')
        a = track.at(s - 0.1, k * (half + 0.25))
        c.beam(a - (0, 0.3, 0), a + (0, 1.5, 0), 0.1, 0.1, TIMBER, 0.02)
        b.point('flag', (a[0], a[1] + 1.18, a[2]), yaw + (0 if k > 0 else math.pi) + math.pi / 2, width=0.62, height=0.4, color='#f0463a' if k > 0 else '#fff8ee', style='pennant')
    cross = track.at(s - 0.2, 0)
    c.log(np.array([left[-1][0], left[-1][1] - 0.36, left[-1][2]]), np.array([right[-1][0], right[-1][1] - 0.36, right[-1][2]]), 0.13, 0.13, 'bark', 9, cap_m='wood_plain')
    b.prism(left - (0, 0.03, 0), right - (0, 0.03, 0), 1.0, 'wood')


def edge(b, c, track, s0, s1, u, r=0.2, solid=True):
    n = max(2, int((s1 - s0) / 2.9))
    line = []
    for i in range(n):
        a, e = lerp(s0, s1, i / n), lerp(s0, s1, (i + 1) / n)
        p, q = track.at(a + 0.12, u, r * 0.72), track.at(e - 0.12, u, r * 0.72)
        c.log(p, q, r * c.rng.uniform(0.9, 1.1), r * c.rng.uniform(0.82, 1.0), 'bark', 9, cap_m='wood_plain')
        for z in (0.25, 0.75):
            m = lerp(np.array(p), np.array(q), z)
            out = np.array([*track.xz(lerp(a, e, z), u + (0.24 if u > 0 else -0.24))])
            c.log((out[0], m[1] - 0.5, out[1]), (out[0], m[1] + 0.3, out[1]), 0.06, 0.05, 'wood_plain', 6, lip=0.0)
        line += [p, q]
    if solid:
        b.barrier(resample(line, 3.0), 0.5, 0.2)


def puddles(b, c, track, spots, seed=4):
    rnd = random.Random(seed)
    for s, u, r in spots:
        n = 14
        base = track.at(s, u)
        f, k = track.dir(s), rnd.uniform(0, 6)
        ring = []
        for i in range(n):
            a = -TAU * i / n
            q = r * (1 + 0.22 * math.sin(2 * a + k) + 0.12 * math.sin(3 * a + k * 2))
            x = base[0] + f[0] * math.cos(a) * q * 1.7 - f[1] * math.sin(a) * q * 0.62
            z = base[2] + f[1] * math.cos(a) * q * 1.7 + f[0] * math.sin(a) * q * 0.62
            ring.append((x, z))
        high = max(b.drop(x, z) for x, z in ring) + 0.045
        low = min(b.drop(x, z) for x, z in ring)
        if high - low > 0.3:
            continue
        area = sum(ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1] for i in range(n))
        loop = ring if area < 0 else ring[::-1]
        c.raw([(x, high, z) for x, z in loop], [tuple(range(n))], 'glass_dark')


def timber_pile(b, c, track):
    s, u = 27.6, -5.9
    x, z = track.xz(s, u)
    dx, dz = track.dir(21.0)
    yaw = heading(dx, dz)
    y = max(b.drop(x + px, z + pz) for px in (-1, 0, 1) for pz in (-1, 0, 1))
    with c.at((x, y, z), yaw=yaw):
        for sx in (-1.15, 1.15):
            c.beam((sx, 0.02, -1.9), (sx, 0.02, 1.9), 0.26, 0.26, TIMBER, 0.04)
            for sz in (-1.72, 1.72):
                c.beam((sx, -0.5, sz), (sx, 0.42, sz), 0.16, 0.16, TIMBER, 0.02)
    b.collider('box', (x, y - 0.05, z), half=(1.5, 0.2, 1.85), yaw=yaw, surface='wood')
    b.clearing(x, z, 7.5)
    base = y + 0.16 + 0.335
    count = 4
    for row in range(3):
        for i in range(count - row):
            q = (i - (count - row - 1) / 2) * 0.67
            fx, fz = front(yaw, q)
            b.loose('tora', (x + fx, base + row * 0.585, z + fz), yaw + b.rng.uniform(-0.02, 0.02), 1.0, b.rng.uniform(0.85, 1.1), group='toras')
    px, pz = track.xz(24.0, -3.6)


def start_gate(b, track):
    s = 9.0
    x, z = track.xz(s, 0)
    gate(b, (x, b.drop(x, z), z), track.yaw(s), 'MUD TRACK||TRILHA DE LAMA', half=2.75, h=4.4, name='portal da lama', banners=('#44adf4', '#ffcf46'), seed=9, size=0.36, light=1.0)


def arch_log(b, c, track, s=54.0):
    for k in (-1, 1):
        p = track.at(s, k * 4.6)
        for i, (dx, dy, dz, r) in enumerate(((0.1, 0.6, 0.2, 1.75), (0.7, 0.3, 1.5, 1.05), (-0.4, 0.2, -1.6, 1.1), (0.0, 1.9, -0.1, 1.5), (0.45, 2.3, 0.75, 0.85), (-0.1, 3.05, 0.05, 1.2), (0.05, 3.85, -0.05, 0.85))):
            c.boulder(r, (MOSS, ROCK, MOSS)[(i + (k > 0)) % 3], 2, (1.05, 0.86, 1), 0.27, (p[0] + dx, p[1] + dy, p[2] + dz), seed=60 + i + k * 7, scale=2.0)
        b.collider('cylinder', (p[0], p[1] + 1.8, p[2]), radius=1.35, height=4.6, surface='stone')
    a, e = track.at(s - 0.7, -7.2), track.at(s + 0.9, 7.6)
    top = max(track.at(s, 4.6)[1], track.at(s, -4.6)[1]) + 4.55
    fallen(c, (a[0], top - 0.35, a[2]), (e[0], top + 0.3, e[2]), 0.62, 4, True, 5)
    for i in range(6):
        t = (i + 0.7) / 7
        q = lerp(np.array((a[0], top - 0.35, a[2])), np.array((e[0], top + 0.3, e[2])), t)
        b.plant('fern' if i % 2 else 'grass_tuft', q[0], q[2], scale=0.62 + 0.1 * (i % 3), y=q[1] + 0.5)
        if i in (1, 3, 4):
            c.tube([(q[0] + 0.3, q[1] - 0.4, q[2]), (q[0] + 0.32, q[1] - 1.1 - 0.2 * i, q[2] + 0.05)], 0.028, 'hedge', 4)


def mud(b):
    track = Track(ROUTE, WIDE, b.terrain)
    c = Clay('trilha de lama', 240)
    strip(c, b, ROUTE, WIDE, 'mud', 0.045, 7, 1.5, 1.0, 0.6)
    b.clay(c, shadow=False)
    c = Clay('trilha de lama: madeira', 241)
    for s, rise in JUMPS:
        kicker(b, c, track, s, rise)
    edge(b, c, track, 66.0, 76.0, 3.3)
    edge(b, c, track, 80.0, 90.0, 3.4)
    edge(b, c, track, 98.0, 108.0, -3.3)
    edge(b, c, track, 119.0, 151.0, 3.35, 0.24)
    edge(b, c, track, 15.0, 22.0, -3.2)
    puddles(b, c, track, ((33.0, -0.6, 0.75), (38.2, 0.8, 0.6), (50.5, -0.5, 0.9), (57.0, 0.7, 0.7), (69.0, -0.9, 0.7), (74.5, 0.5, 0.85), (110.5, 0.5, 0.7), (123.5, -0.7, 0.8), (128.0, 0.6, 0.6), (137.5, -0.4, 0.75), (143.0, 0.7, 0.6)))
    timber_pile(b, c, track)
    b.clay(c)
    c = Clay('trilha de lama: arco', 242)
    arch_log(b, c, track)
    for (s, u), kind, size, seed in (((35.0, 5.6), 'red', 1.35, 1), ((59.5, -4.9), 'brown', 1.1, 2), ((71.0, -5.4), 'pale', 1.2, 3), ((103.5, 4.8), 'red', 1.0, 4), ((125.5, -5.0), 'red', 1.25, 6), ((147.0, -4.8), 'brown', 1.0, 8)):
        x, z = track.xz(s, u)
        patch_of(b, c, x, z, kind, size, seed)
    a, e = track.at(92.0, 5.2, 0.35), track.at(98.0, 9.5, 0.2)
    fallen(c, a, e, 0.45, 9, True, 4)
    b.clay(c)
    start_gate(b, track)
    for s, u, name in ((77.0, 4.1, 'pneus'), (79.0, 4.2, 'pneus'), (91.8, -3.6, 'pneus'), (93.6, -3.8, 'pneu'), (47.0, 3.4, 'pneu'), (114.0, 3.5, 'pneus')):
        def lean(k):
            x, z = track.xz(s, k)
            return max(b.drop(x + i, z + j) for i in (-0.4, 0, 0.4) for j in (-0.4, 0, 0.4)) - min(b.drop(x + i, z + j) for i in (-0.4, 0, 0.4) for j in (-0.4, 0, 0.4))
        u = min((u * k for k in (0.86, 0.94, 1.0, 1.1, 1.22, 1.34)), key=lean)
        x, z = track.xz(s, u)
        b.loose(name, (x, b.drop(x, z) + 0.02 + lean(u) * 0.2, z), c.rng.uniform(0, 6))
    rnd = random.Random(8)
    for i in range(46):
        s = 14 + 136 * i / 46 + rnd.uniform(-1, 1)
        u = rnd.choice((-1, 1)) * rnd.uniform(3.9, 5.6)
        x, z = track.xz(s, u)
        b.plant(rnd.choice(('fern', 'fern', 'bush_a', 'grass_tuft', 'flower_white', 'flower_yellow')), x, z, scale=rnd.uniform(0.75, 1.35))
    b.clearing(*track.xz(9.0, 0), 5)
    for s in range(4, 152, 5):
        b.clearing(*track.xz(s, 0), 3.6)
    b.clearing(*track.xz(27.6, -5.9), 3.4)
    for k in (-1, 1):
        b.clearing(*track.xz(54.0, 4.6 * k), 2.6)


def sample(b):
    protos(b)
    trail_protos(b)
    village_protos(b)
    trunk_proto(b)
    mud(b)
    track = Track(ROUTE, WIDE, b.terrain)
    look = lambda s, u, h, s2, u2, h2: (tuple(track.at(s, u, h)), tuple(track.at(s2, u2, h2)))
    return [('a', *look(33, 1.5, 2.6, 46, 0, 1.0), 26), ('b', *look(60, -2.5, 3.0, 52, 0.5, 2.4), 24), ('c', *look(34, -9, 3.6, 27, -5.5, 0.8), 28), ('d', *look(1, 1.0, 2.4, 12, 0, 2.0), 26)]
