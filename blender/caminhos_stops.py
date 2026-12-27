from caminhos_life import *


class Yard:
    def __init__(self, c, b, road, s, side, deck):
        self.c, self.b, self.road, self.s, self.side, self.deck = c, b, road, s, side, deck
        tx, tz = road.dir(s)
        self.x = np.array([tx * side, 0, tz * side])
        self.z = np.array([-tz * side, 0, tx * side])
        self.origin = np.array([road.at(s, side * road.half(s))[k] for k in range(3)])
        self.slope = (road.y(s + 6) - road.y(s - 6)) / 12 * side
        self.basis = np.stack([self.x, np.array([0, 1.0, 0]), self.z], 1)

    def p(self, x, z, lift=0.0):
        q = self.origin + self.x * x + self.z * z
        q[1] = (self.origin[1] + self.slope * x if self.deck else self.b.terrain.height(q[0], q[2])) + lift
        return q

    def yaw(self, turn=0.0):
        d = self.basis @ rotation(turn) @ np.array([0, 0, -1.0])
        return heading(d[0], d[2])

    def at(self, x, z, turn=0.0, lift=0.0):
        return self.c.at(self.p(x, z, lift), basis=self.basis @ rotation(turn))

    def box(self, x, z, half, turn=0.0, lift=0.0, surface='wood'):
        self.b.data['colliders'].append({'shape': 'box', 'at': rounded(self.p(x, z, lift + half[1])), 'quat': quaternion(self.basis @ rotation(turn)), 'half': rounded(half), 'surface': surface})


def terrace(y, w, near, far, m=DECK, seed=1, step=0.42, thick=0.09, lift=0.03):
    c, r = y.c, random.Random(seed)
    x = -w
    while x < w - 0.1:
        k = step * r.uniform(0.85, 1.15)
        a, b = y.p(x + k / 2, near + r.uniform(-0.08, 0.08), lift), y.p(x + k / 2, far + r.uniform(-0.15, 0.15), lift)
        if y.deck:
            board(c, a, b, k - 0.02, thick, y.x, PALE if r.random() < 0.15 else m, dark=r.uniform(0, 0.25))
        else:
            mid = y.p(x + k / 2, (near + far) / 2, lift)
            board(c, a, mid, k - 0.02, thick, y.x, m, dark=r.uniform(0, 0.25))
            board(c, mid, b, k - 0.02, thick, y.x, m, dark=r.uniform(0, 0.25))
        x += k


def apron(y, w, depth, m):
    xs, zs = np.linspace(-w - 1.2, w + 1.2, 15), [-0.25, 0.15, 1.2, 2.6, 4.0, depth, depth + 0.5]
    g, uv = [], []
    for z in zs:
        row, flat = [], []
        for x in xs:
            t = abs(x) / (w + 1.2)
            n = fractal(x + y.origin[0], z + y.origin[2], 1.7, 31, 3)
            lift = 0.024
            if t > 0.92 or z > depth:
                lift = -0.07
            if z < 0:
                lift = -0.02
            p = y.p(x + (n * 0.5 if t > 0.92 else 0), z + (n * 0.4 if z > depth else 0), lift)
            row.append(p)
            flat.append((x, z))
        g.append(row)
        uv.append(flat)
    y.c.sheet(g, m, uv=uv, flip=True)


def fence(y, x0, z0, x1, z1, solid=True, rope=False, snow=False, step=2.2, gap=None):
    c = y.c
    size = math.hypot(x1 - x0, z1 - z0)
    n = max(1, int(round(size / step)))
    tips = []
    for i in range(n + 1):
        x, z = lerp(x0, x1, i / n), lerp(z0, z1, i / n)
        tips.append(y.p(x, z))
        y.b.place('post', tips[-1], y.yaw(), 1.0, c.rng.uniform(0.85, 1.1))
    for a, b in zip(tips, tips[1:]):
        up = lambda h: np.array([0, h, 0])
        if rope:
            c.tube(sag(a + up(0.96), b + up(0.96), 0.14, 6), 0.06, ROPE, 5, skew=0.7)
            c.tube(sag(a + up(0.52), b + up(0.52), 0.1, 5), 0.045, ROPE, 5, skew=0.7)
        else:
            c.beam(a + up(0.98), b + up(0.98), 0.15, 0.17, TIMBER, 0.025, wobble=0.03)
            c.beam(a + up(0.52), b + up(0.52), 0.1, 0.15, TIMBER, 0.02, wobble=0.03)
            if snow:
                mid = (a + b) / 2
                d = unit(b - a)
                cap(c, mid + up(1.05), 0.17, size / n * 0.86, 0.09, np.stack([np.cross((0, 1, 0), d), np.array([0, 1.0, 0]), d], 1))
    if solid:
        solid_box(y.b, tips[0] + np.array([0, 1.1, 0]), tips[-1] + np.array([0, 1.1, 0]), 0.13, 1.5, 'wood', 0.1)


def channel(x, z, room=1.0):
    return any(math.hypot(x - px, z - pz) < half + room for px, _, pz, half in LAYOUT['river'])


def stilts(y, w, near, far):
    c = y.c
    for z in (near, (near + far) / 2, far - 0.4):
        c.beam(y.p(-w - 0.3, z, -0.28), y.p(w + 0.3, z, -0.28), 0.32, 0.34, TIMBER, 0.05, segments=3, wobble=0.02)
        for x in np.linspace(-w + 0.4, w - 0.4, 6):
            top = y.p(x, z, -0.44)
            low = y.b.terrain.height(top[0], top[2])
            if top[1] - low < 0.35:
                continue
            if channel(top[0], top[2]):
                continue
            foot = np.array([top[0], low - 0.6, top[2]]) + y.z * (0.35 if z == far - 0.4 else 0)
            c.log(foot, top, 0.2, 0.17, 'log_wall', 8, 1, 0.05)
            if z == far - 0.4 and top[1] - low > 1.2:
                brace(c, y.p(x, z - 1.9, -0.4), np.array([foot[0], low + 0.5, foot[2]]), 0.15, 0.2, TIMBER, 3)
    for x in np.linspace(-w + 0.1, w - 0.1, 8):
        c.beam(y.p(x, near - 0.3, -0.15), y.p(x, far, -0.15), 0.16, 0.2, TIMBER, 0.02)
    edge = [y.p(-w - 0.15, far + 0.12, -0.05), y.p(w + 0.15, far + 0.12, -0.05)]
    c.beam(edge[0], edge[1], 0.12, 0.34, TIMBER, 0.03, segments=3, wobble=0.02)


FLAVOUR = {
    'lucas': {'roof': TIMBER, 'flag': '#f2f2f2', 'ground': 'cobble', 'snow': False, 'rope': False},
    'natal': {'roof': PALE, 'flag': '#a5171c', 'ground': 'cobble_snow', 'snow': True, 'rope': False},
    'praia': {'roof': 'thatch', 'flag': '#2b6ea8', 'ground': 'cobble', 'snow': False, 'rope': True},
    'serra': {'roof': PALE, 'flag': '#eab33c', 'ground': 'cobble', 'snow': False, 'rope': False},
}


def stop(c, b, net, name, s, side, kind, deck):
    road = net[name]
    y = Yard(c, b, road, s, side, deck)
    look = FLAVOUR[kind]
    snow = look['snow']
    w, park, far = 7.6, 5.1, 10.2
    if deck:
        terrace(y, w, 0.12, far, seed=int(s), lift=0.014)
        stilts(y, w, 0.5, far)
        a, z = y.p(-w - 0.1, far / 2 - 0.1), y.p(w + 0.1, far / 2 - 0.1)
        solid_box(b, a, z, far / 2 + 0.15, 0.3, 'wood', 0.0)
    else:
        apron(y, w, park, look['ground'])
        terrace(y, w - 0.4, park + 0.15, far, seed=int(s))
    fence(y, -w, far - 0.12, w, far - 0.12, rope=look['rope'], snow=snow)
    fence(y, -w, park + 0.6 if not deck else 1.4, -w, far - 0.12, rope=look['rope'], snow=snow)
    fence(y, w, park + 0.6 if not deck else 1.4, w, far - 0.12, rope=look['rope'], snow=snow)
    for x in (-3.0, 0.0, 3.0, 5.6):
        b.place('bollard', y.p(x, park), y.yaw())
    for i in range(4):
        x = -3.6 + i * 3.0
        if x < 6.5:
            p, q = y.p(x, 0.5, 0.034), y.p(x, park - 0.5, 0.034)
            c.ribbon(*order([p - y.x * 0.06, q - y.x * 0.06], [p + y.x * 0.06, q + y.x * 0.06]), 'paint_white')
    with y.at(-5.1, 7.6, math.pi / 2):
        shelter(c, 3.6, 2.2, 2.6, look['roof'], 0.22 if snow else 0.0, turf=kind == 'serra')
        if snow:
            garland(c, (-1.75, 2.52, 1.2), (1.75, 2.52, 1.2), 0.34, 0.11)
    y.box(-6.2, 7.6, (0.12, 1.3, 1.85))
    y.box(-5.8, 7.6, (0.3, 0.25, 1.7))
    hang = y.p(-4.0, 7.6, 2.62)
    b.hang.append(('lantern_big', hang, y.yaw(), 0.85))
    b.glow(hang - np.array([0, 0.6, 0]), '#ffb066', 60)
    b.place('map_board_snow' if snow else 'map_board', y.p(-1.35, park + 0.75), y.yaw(math.pi))
    face = y.p(-1.35, park + 0.75 - 0.03, 1.6)
    b.screen(f'mapa_{kind}', face - y.z * 0.03, y.yaw(0), 1.86, 1.06, kind='map', style='wood', lit=False)
    b.place('table_snow' if snow else 'table', y.p(2.4, 7.9), y.yaw(0.12))
    b.place('bench_snow' if snow else 'bench', y.p(-1.6, far - 1.25), y.yaw())
    b.place('telescope', y.p(5.4, far - 1.15), y.yaw(math.pi))
    b.place('brazier', y.p(5.3, park + 1.5), y.yaw())
    b.point('fire', y.p(5.3, park + 1.5, 1.15), 0, size=0.7)
    b.glow(y.p(5.3, park + 1.5, 1.6), '#ff9a48', 90)
    for x in (-w + 0.1, w - 0.1):
        b.place('flagpole', y.p(x, park + 0.55 if not deck else 1.4), y.yaw())
        b.point('flag', y.p(x, park + 0.55 if not deck else 1.4, 5.95), y.yaw(math.pi / 2), width=1.9, height=0.8, color=look['flag'], style='pennant')
    spots = {'lucas': (('crate', 6.7, 8.9, 0), ('crate', 6.6, 8.2, 0), ('barrel', -2.9, 9.4, 0)), 'natal': (('barrel', 6.6, 8.9, 0), ('crate', 6.5, 8.1, 0), ('crate', -2.8, 9.3, 0)), 'praia': (('barrel', 6.6, 8.9, 0), ('barrel', 6.5, 8.05, 0), ('crate', -2.8, 9.3, 0)), 'serra': (('hay', 6.4, 8.9, 0), ('hay', 6.5, 7.6, 0), ('barrel', -2.8, 9.4, 0))}[kind]
    for proto, x, z, up in spots:
        b.loose(proto, y.p(x, z, 0.05 + up), c.rng.uniform(0, 3), group=f'parada_{kind}')
    en, pt = {'lucas': ('REST STOP', 'PARADA'), 'natal': ('REST STOP', 'PARADA'), 'praia': ('REST STOP', 'PARADA'), 'serra': ('REST STOP', 'PARADA')}[kind]
    b.text(f'{en}||{pt}', y.p(-1.35, park + 0.66, 2.52), y.yaw(0), 0.2, CREAM, width=1.9)
    middle = y.p(0, far / 2)
    b.data.setdefault('mown', []).append(rounded((middle[0], middle[2], w + 0.2, far / 2 + 0.1, y.yaw())))
    center = y.p(0, 5.4)
    b.busy.append((center[0], center[2], 9.8))
    b.data['clear'].append(rounded((center[0], center[2], 11.5)))
    b.data['spots'].append({'at': rounded(y.p(-1.6, far - 1.2, 0)), 'yaw': round(y.yaw(math.pi), 4), 'pose': 'sit', 'biome': kind, 'seat': 0.49})
    b.data['spots'].append({'at': rounded(y.p(5.3, far - 2.05, 0)), 'yaw': round(y.yaw(math.pi), 4), 'pose': 'photo', 'biome': kind})
    b.data['spots'].append({'at': rounded(y.p(4.2, park + 1.3, 0)), 'yaw': round(y.yaw(-math.pi / 2), 4), 'pose': 'talk', 'biome': kind})
    b.data['spots'].append({'at': rounded(y.p(6.3, park + 2.4, 0)), 'yaw': round(y.yaw(math.pi * 0.25), 4), 'pose': 'listen', 'biome': kind})
    b.point('parking', y.p(0, 2.6), y.yaw(math.pi), region=kind)


def order(left, right):
    l, r = np.asarray(left, float), np.asarray(right, float)
    up = np.cross(r[0] - l[0], l[1] - l[0])[1]
    return (l, r) if up > 0 else (r, l)


LEVEL = 32.0
DECK_PLAN = [(420.6, -7.5), (431.0, -7.5), (438.6, -1.6), (438.6, 9.8), (431.0, 15.8), (420.6, 15.8)]


def inside(x, z, plan=DECK_PLAN):
    ok = False
    for (x0, z0), (x1, z1) in zip(plan, plan[1:] + plan[:1]):
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0:
            ok = not ok
    return ok


def lookout(c, b, net):
    r = random.Random(12)
    t = net.terrain
    foot, crown = np.array([391.5, 0, 3.0]), np.array([421.0, 0, 4.0])
    foot[1], crown[1] = t.height(foot[0], foot[2]) - 0.02, LEVEL
    d = crown - foot
    long = math.hypot(d[0], d[2])
    fx, fz = d[0] / long, d[2] / long
    side = np.array([-fz, 0, fx])
    f = unit(d)
    half = 2.9
    n = int(long / 0.42)
    for i in range(n):
        q = foot + d * (i + 0.5) / n + np.array([0, 0.012, 0])
        if i < 2:
            q[1] = max(q[1], t.height(q[0], q[2]) + 0.012)
        board(c, q - side * (half + r.uniform(0.1, 0.35)), q + side * (half + r.uniform(0.1, 0.35)), long / n - 0.022, 0.1, f, PALE if r.random() < 0.15 else DECK, dark=r.uniform(0, 0.25))
    solid_box(b, foot - d * 0.02, crown, half + 0.15, 0.4, 'wood', 0.05)
    for u in (-half, 0, half):
        c.beam(foot + side * u + d * 0.05 + np.array([0, -0.26, 0]), crown + side * u + np.array([0, -0.26, 0]), 0.24, 0.3, TIMBER, 0.03, segments=5, wobble=0.02)
    for k in np.linspace(0.14, 0.97, 8):
        q = foot + d * k
        c.beam(q - side * (half + 0.55) + np.array([0, -0.52, 0]), q + side * (half + 0.55) + np.array([0, -0.52, 0]), 0.28, 0.28, TIMBER, 0.04, wobble=0.02)
        for sg in (-1, 1):
            top = q + side * sg * (half + 0.2) + np.array([0, -0.62, 0])
            low = t.height(top[0], top[2])
            if top[1] - low > 0.5:
                c.log(np.array([top[0], low - 0.6, top[2]]) + side * sg * 0.3, top, 0.2, 0.17, 'log_wall', 8, 1, 0.05)
        if q[1] - t.height(q[0], q[2]) > 1.6:
            a, z = q + side * (half + 0.3), q - side * (half + 0.3)
            c.beam(np.array([a[0], t.height(a[0], a[2]) + 0.3, a[2]]), z + np.array([0, -0.8, 0]), 0.12, 0.2, TIMBER, 0.02)
    for sg in (-1, 1):
        tips = []
        for k in np.linspace(0.04, 0.985, 12):
            q = foot + d * k + side * sg * (half + 0.42)
            b.place('post_rope' if len(tips) % 3 else 'post_spire', q - np.array([0, 0.12, 0]), heading(fx, fz), 1.12, c.rng.uniform(0.85, 1.1))
            tips.append(q)
        for p, q in zip(tips, tips[1:]):
            c.tube(sag(p + np.array([0, 0.98, 0]), q + np.array([0, 0.98, 0]), 0.16, 5), 0.09, ROPE, 6, skew=0.7)
            c.tube(sag(p + np.array([0, 0.5, 0]), q + np.array([0, 0.5, 0]), 0.1, 4), 0.055, ROPE, 4, skew=0.7)
        solid_box(b, tips[0] + np.array([0, 1.2, 0]), tips[-1] + np.array([0, 1.2, 0]), 0.16, 1.7, 'wood', 0.1)
    x = 420.6
    while x < 438.5:
        k = 0.44 * r.uniform(0.85, 1.15)
        m = x + k / 2
        zs = [z for z in np.arange(-7.6, 16, 0.1) if inside(m, z)]
        if zs:
            a, z = np.array([m, LEVEL + 0.012, zs[0] - 0.15 + r.uniform(-0.1, 0.1)]), np.array([m, LEVEL + 0.012, zs[-1] + 0.15 + r.uniform(-0.1, 0.1)])
            mid = (a + z) / 2 + np.array([0, 0, r.uniform(-3, 3)])
            for p, q in ((a, mid - np.array([0, 0, 0.012])), (mid + np.array([0, 0, 0.012]), z)):
                board(c, p, q, k - 0.022, 0.1, (1, 0, 0), PALE if r.random() < 0.13 else DECK, dark=r.uniform(0, 0.25))
        x += k
    points = []
    for px, pz in DECK_PLAN:
        for y in (LEVEL, LEVEL - 0.35):
            points += [px, y, pz]
    b.data['colliders'].append({'shape': 'hull', 'points': rounded(points), 'surface': 'wood'})
    for z in np.arange(-6.6, 15.4, 2.7):
        end = max(x for x in np.arange(428, 439, 0.1) if inside(x, z)) - 0.5
        c.beam((419.8, LEVEL - 0.28, z), (end + 0.9, LEVEL - 0.28, z), 0.3, 0.36, TIMBER, 0.04, segments=4, wobble=0.02)
        carve(c, (end + 0.86, LEVEL - 0.28, z), [(0, 0.36), (0.08, 0.26), (0.18, 0.38), (0.34, 0.3), (0.42, 0.08)], TIMBER, 0.2, np.stack([(0, 0, 1.0), (1.0, 0, 0), (0, 1.0, 0)], 1))
        low = t.height(431.2, z)
        c.log((430.6, min(low, LEVEL - 4.2) - 0.8, z), (end - 0.9, LEVEL - 0.5, z), 0.3, 0.24, 'log_wall', 9, 2, 0.05)
        c.log((430.4, min(low, LEVEL - 4.2) + 0.4, z), (430.4, LEVEL - 0.4, z), 0.24, 0.2, 'log_wall', 8, 1, 0.05)
    for x_, z0, z1 in ((431.4, -7.2, 15.4), (436.2, -2.6, 10.8)):
        c.beam((x_, LEVEL - 0.6, z0), (x_, LEVEL - 0.6, z1), 0.34, 0.34, TIMBER, 0.05, segments=5, wobble=0.02)
    ring = DECK_PLAN
    for i, ((x0, z0), (x1, z1)) in enumerate(zip(ring, ring[1:] + ring[:1])):
        parts = [((x0, z0), (x1, z1))] if i < 5 else [((x0, z0), (x0, 7.6)), ((x0, 0.4), (x1, z1))]
        for (ax, az), (bx, bz) in parts:
            size = math.hypot(bx - ax, bz - az)
            if size < 1:
                continue
            k = max(1, int(round(size / 2.3)))
            tips = [np.array([lerp(ax, bx, j / k), LEVEL, lerp(az, bz, j / k)]) for j in range(k + 1)]
            for j, p in enumerate(tips[:-1] if i < 5 else tips):
                b.place('post_spire' if j == 0 else 'post_rope', p - np.array([0, 0.03, 0]), heading(bx - ax, bz - az), 1.1, c.rng.uniform(0.85, 1.1))
            for p, q in zip(tips, tips[1:]):
                c.beam(p + np.array([0, 1.02, 0]), q + np.array([0, 1.02, 0]), 0.18, 0.2, TIMBER, 0.03, wobble=0.03)
                c.tube(sag(p + np.array([0, 0.66, 0]), q + np.array([0, 0.66, 0]), 0.12, 4), 0.06, ROPE, 5, skew=0.7)
                c.tube(sag(p + np.array([0, 0.34, 0]), q + np.array([0, 0.34, 0]), 0.08, 4), 0.05, ROPE, 4, skew=0.7)
            solid_box(b, tips[0] + np.array([0, 1.2, 0]), tips[-1] + np.array([0, 1.2, 0]), 0.15, 1.6, 'wood', 0.05)
    at = lambda x, z, yaw=0.0: c.at((x, LEVEL + 0.01, z), yaw=yaw)
    east = -math.pi / 2
    for z, yaw in ((0.2, 0.12), (8.0, -0.1)):
        b.place('telescope', (437.0, LEVEL + 0.01, z), east + yaw)
        b.spot((436.0, LEVEL, z), east, 'photo')
    for x, z, yaw in ((432.6, -4.4, math.pi / 2 - 0.55), (434.6, 4.1, math.pi / 2), (432.6, 12.6, math.pi / 2 + 0.55)):
        b.place('bench', (x, LEVEL + 0.01, z), yaw, 1.1)
    b.spot((434.7, LEVEL, 4.4), math.pi / 2 + math.pi, 'sit', 0.49)
    with at(429.4, 4.0):
        c.lathe([(1.25, -0.05), (1.3, 0.12), (1.15, 0.2), (0.0, 0.2)], MOSS, 14)
    b.place('brazier', (429.4, LEVEL + 0.19, 4.0), 0.0, 1.5)
    b.collider('cylinder', (429.4, LEVEL + 0.1, 4.0), radius=1.25, height=0.25, surface='stone')
    b.point('fire', (429.4, LEVEL + 1.95, 4.0), 0, size=1.1)
    b.glow((429.4, LEVEL + 2.6, 4.0), '#ff9a48', 160)
    for x, z, colour in ((421.0, -7.2, '#7a1f1c'), (431.0, -7.2, '#eab33c'), (431.0, 15.5, '#2b6ea8'), (421.0, 15.5, '#7a1f1c')):
        b.place('flagpole', (x, LEVEL + 0.01, z), 0.4, 1.2)
        b.point('flag', (x, LEVEL + 7.15, z), 0.4, width=2.6, height=1.2, color=colour, style='flag')
    b.place('map_board', (423.4, LEVEL + 0.01, 13.4), math.pi * 0.78)
    n = rotation(math.pi * 0.78) @ np.array([0, 0, 1.0])
    b.screen('mapa_mirante', np.array([423.4, LEVEL + 1.6, 13.4]) + n * 0.03, heading(n[0], n[2]), 1.86, 1.06, kind='map', style='wood', lit=False)
    base = np.stack([side, np.array([0, 1.0, 0]), -np.array([fx, 0, fz])], 1)
    p = foot + d * 0.035
    with c.at(p, basis=base):
        for sg in (-1, 1):
            for i in range(2):
                c.block((1.15 - i * 0.2, 0.5, 1.15 - i * 0.2), MOSS if i else ROCK, 0.09, 0.04, (sg * 3.75, i * 0.42 - 0.12, 0), rotation(i * 0.1), scale=2, bottom=False)
            carve(c, (sg * 3.75, 0.5, 0), [(0, 0.56), (1.2, 0.52), (1.25, 0.42), (1.45, 0.42), (1.5, 0.54), (3.2, 0.5), (3.25, 0.4), (3.45, 0.4), (3.5, 0.5), (4.9, 0.47)] + head(0.47, 5.3, 'spire'), TIMBER, 0.2)
            brace(c, (sg * 3.55, 3.7, 0), (sg * 2.1, 5.05, 0), 0.22, -0.5, TIMBER, 4, up=(-sg, 0.7, 0))
            horn(c, (sg * 4.6, 5.25, 0), (sg, 0, 0), size=0.8, w=0.32, h=0.3)
        c.beam((-4.7, 5.25, 0), (4.7, 5.25, 0), 0.36, 0.44, TIMBER, 0.05, segments=4, wobble=0.02, bow=0.16)
        c.slab([(-2.6, -0.42), (2.6, -0.42), (2.85, 0), (2.6, 0.42), (-2.6, 0.42), (-2.85, 0)], 0.14, 'planks_brown', 0.03, origin=(0, 4.55, 0.02))
        for x_ in (-1.7, 1.7):
            c.tube([(x_, 5.05, 0.02), (x_, 4.9, 0.02)], 0.03, IRON, 5)
        roof(c, 0.95, 0.8, 8.6, 3, 0.44, PALE, TIMBER, PALE, rotation(math.pi / 2), (0, 5.5, 0), 9, 0.7, 0.0, 0.18, ridge=0.2)
    for sg in (1, -1):
        q = p + base @ np.array([0, 4.55, 0.02 + sg * 0.08])
        b.text('LOOKOUT||MIRANTE', q, heading(-fx, -fz) if sg > 0 else heading(fx, fz), 0.52, CREAM, width=4.6, glow=0.35)
    for sg in (-1, 1):
        q = p + base @ np.array([sg * 3.75, 2.6, 0])
        b.data['colliders'].append({'shape': 'box', 'at': rounded(q), 'quat': quaternion(base), 'half': [0.42, 2.8, 0.42], 'surface': 'wood'})
        b.hang.append(('lantern_big', p + base @ np.array([sg * 4.85, 5.0, 0.0]), heading(fx, fz), 0.85))
    for x_, z_, kind in ((396.5, 14.0, 'barrel'), (397.4, 14.6, 'barrel'), (396.8, 15.2, 'crate'), (398.5, -3.4, 'hay'), (399.7, -3.1, 'hay'), (424.0, -5.6, 'crate'), (424.9, -5.9, 'barrel')):
        y = LEVEL + 0.02 if x_ > 420 else t.height(x_, z_) + 0.02
        b.loose(kind, (x_, y, z_), r.uniform(0, 3), group='mirante')
    for x_, z_, rad in ((397, 3, 7), (406, 3.3, 7), (415, 3.6, 7.5), (427, 4, 13.5), (434, 4, 11)):
        b.data['clear'].append([x_, z_, rad])
    b.busy.append((392, 4, 9))
    b.point('spark', (437.6, LEVEL + 1.1, 4.1), 0)


def build(b, net, c):
    lookout(c, b, net)
    west = net['west']
    s, _ = west.locate(-149, 0)
    stop(c, b, net, 'west', s, -1, 'lucas', False)
    nw = net['ring_nw']
    stop(c, b, net, 'ring_nw', nw.spans[0][1] - 8.0, -1, 'natal', True)
    coast = net['coast']
    s, _ = coast.locate(352, 170)
    stop(c, b, net, 'coast', s, 1, 'praia', False)
    s, _ = net['east'].locate(214, 7)
    stop(c, b, net, 'east', s, 1, 'serra', False)
