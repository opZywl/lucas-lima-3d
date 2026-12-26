import serra_long
from serra_trail import *
from serra_house import SPECS, house, hull_house, storehouse
HALL_AT = (-355.5, 24.0, 4.0)
HALL_YAW = -1.186
HOMES = (
    ('red', (-304.5, 38.0), 0.12, 1.0),
    ('tall', (-331.0, 39.5), -0.1, 1.0),
    ('lean', (-281.5, 24.5), 0.25, 1.0),
    ('turf', (-352.0, -29.0), 0.0, 1.0),
    ('plum', (-286.0, -31.5), 0.16, 0.96),
    ('hull', (-303.5, -37.5), -0.12, 1.0),
    ('store', (-329.5, -43.0), 0.1, 1.0),
)


def strip(c, b, pts, width, m='dirt', lift=0.03, seed=0, step=1.6, ruts=0.75, wild=0.55, closed=False, scale=1.0):
    b.lane(pts, width)
    p = np.array(resample([(x, 0, z) for x, z in pts], step * 0.75))
    if not closed:
        for _ in range(3):
            p[1:-1] = p[1:-1] * 0.5 + (p[:-2] + p[2:]) * 0.25
    d = np.gradient(p, axis=0)
    if closed:
        d[0] = d[-1] = p[1] - p[-2]
    d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    rows, dark = [], []
    across = (-1, -0.8, -0.4, 0.4, 0.8, 1)
    for i, (q, t) in enumerate(zip(p, d)):
        row, shade = [], []
        near = 1.0 if closed else min(1.0, min(run[i], run[-1] - run[i]) / (width * 0.5) + 0.02)
        cap = math.sqrt(max(0.0, 1 - (1 - near) ** 2))
        for u in across:
            edge = abs(u) == 1
            half = width / 2 * max(cap, 0.12) * (1 + wild * 0.5 * fractal(q[0] + math.copysign(40, u), q[2], 7.5, seed, 1))
            x, z = q[0] - t[2] * u * half, q[2] + t[0] * u * half
            row.append((x, b.drop(x, z) + (-0.07 if edge else lift), z))
            shade.append(0.1 * ruts if abs(u) == 0.4 else 0.04)
        rows.append(row)
        dark.append(shade)
    if closed:
        rows[-1], dark[-1] = rows[0], dark[0]
    uv = [[(x * 0.4 * scale, z * 0.4 * scale) for x, _, z in row] for row in rows]
    c.sheet(rows, m, uv=uv, dark=np.clip(np.array(dark), 0, 0.9))


def flags(c, b, pts, width=1.6, size=0.62, seed=0, lift=0.08, thin=0.05, m=(ROCK, WARM)):
    rnd = random.Random(seed)
    size *= 1.65
    b.lane(pts, width)
    path = resample([(x, 0, z) for x, z in pts], size * 0.96)
    n = max(1, int(round(width / size)))
    for i in range(len(path) - 1):
        a, e = np.array(path[i]), np.array(path[i + 1])
        t = unit(e - a)
        r = np.array([-t[2], 0, t[0]])
        for k in range(n):
            if rnd.random() < thin:
                continue
            o = (a + e) / 2 + r * ((k + 0.5) / n - 0.5) * width + r * rnd.uniform(-0.12, 0.12) + t * rnd.uniform(-0.1, 0.1)
            s = size * rnd.uniform(0.46, 0.56)
            turn = rnd.uniform(0, 1)
            w = rnd.choice((4, 5, 5))
            ring = []
            for j in range(w):
                q = TAU * (j + turn) / w
                g = s * rnd.uniform(0.9, 1.15)
                x, z = o[0] + math.cos(q) * g, o[2] + math.sin(q) * g
                ring.append((x, b.drop(x, z) + lift * rnd.uniform(0.75, 1.2), z))
            paver(c, ring, m[0] if rnd.random() < 0.55 else m[1], dark=rnd.uniform(0, 0.1))


def ground(b):
    c = Clay('chao', 90)
    ring = [around(a, 18.2 + 0.5 * math.sin(math.radians(a * 3))) for a in np.linspace(0, 360, 73)]
    strip(c, b, ring, 8.6, seed=2, closed=True)
    strip(c, b, [(-263.5, 0), (-275, 0.6), (-287, 1.2), (-300, 0.8)], 7.4, seed=3)
    strip(c, b, [(-318.4, -54), (-318, -40), (-318, -30), (-318, -18)], 7.2, seed=4)
    strip(c, b, [(-318.2, 54), (-318, 42), (-318, 30), (-318, 18)], 7.2, seed=5)
    strip(c, b, [(-338.5, -41.5), (-336, -31), (-331, -22), (-326, -15)], 5.6, seed=6)
    b.clay(c, shadow=False)
    c = Clay('chao: pedras', 91)
    y = b.drop(*VILLAGE)
    b.bare(*VILLAGE, 7.6)
    pave(c, VILLAGE, y, 1.55, 7.4, 5, size=0.78, lift=0.1)
    pave(c, VILLAGE, y, 0.0, 1.5, 6, ('granite_rough', ROCK), size=0.7)
    b.clay(c, shadow=False)


def home(b, i, kind, spot, turn, scale):
    x, z = spot
    yaw = face(x, z, *VILLAGE) + turn
    at = (x, b.drop(x, z) - 0.03, z)
    c = Clay(f'casa {i}', 80 + i)
    place = lambda px, py, pz: (at[0] + turned(yaw, px * scale, py * scale, pz * scale)[0], at[1] + py * scale, at[2] + turned(yaw, px * scale, py * scale, pz * scale)[2])
    with c.at(at, yaw=yaw, scale=scale):
        if kind == 'hull':
            hull_house(c, 31)
            w, d, h, reach = 5.6, 9.4, 3.2, 1.0
        elif kind == 'store':
            storehouse(c, 21)
            w, d, h, reach = 5.4, 5.8, 3.4, 1.9
        else:
            spec = dict(SPECS[kind])
            spec['seed'] = spec['seed'] + i * 7
            if i == 4:
                spec.update(door=(0.0, 'planks_yellow'), tone=(PALE, BRIGHT), dormers=())
            spots = house(c, spec)
            w, d, h = spec['w'], spec['d'], spec['wall'] + 2.2
            reach = 2.6 if spec.get('porch') else 1.0
            if spots.get('smoke') and i in (0, 1, 3):
                b.point('smoke', place(*spots['smoke']), size=0.75)
    b.clay(c)
    b.wall(at, yaw, 0, h / 2 * scale, 0, (w / 2 * scale + 0.15, h / 2 * scale, d / 2 * scale + 0.15))
    b.clearing(x, z, max(w, d) / 2 + 3.2)
    door = (SPECS.get(kind) or {}).get('door', (0.0, ''))[0]
    fx, fz = turned(yaw, -door * scale, 0, (-d / 2 - reach) * scale)[0::2]
    start = (x + fx, z + fz)
    goal = around(math.degrees(math.atan2(start[1], start[0] - VILLAGE[0])), 22.6)
    p = Clay('chao: caminho', 120 + i)
    mid = ((start[0] + goal[0]) / 2 + 0.7 * math.cos(i * 2.0), (start[1] + goal[1]) / 2 + 0.7 * math.sin(i * 2.0))
    flags(p, b, [start, mid, goal], 1.5, seed=i)
    b.clay(p, shadow=False)
    return place, yaw


def fence_line(b, pts, name='cerca', span=2.6, gap=(), closed=False):
    pts = [np.array(p, float) for p in pts]
    if closed:
        pts.append(pts[0])
    k, runs = 0, [[]]
    for a, e in zip(pts[:-1], pts[1:]):
        size = np.hypot(*(e - a))
        n = max(1, int(round(size / span)))
        d = (e - a) / size
        for i in range(n):
            if k in gap:
                k += 1
                runs.append([])
                continue
            m = a + (e - a) * (i + 0.5) / n
            b.place(name, (m[0], b.drop(m[0], m[1]) - 0.02, m[1]), math.atan2(-d[1], d[0]), size / n / span)
            for t in (i / n, (i + 1) / n):
                q = a + (e - a) * t
                if not runs[-1] or np.hypot(*(runs[-1][-1] - q)) > 0.05:
                    runs[-1].append(q)
            k += 1
    for run in runs:
        if len(run) > 1:
            b.barrier([(q[0], b.drop(q[0], q[1]), q[1]) for q in run], 1.15, 0.1)


def village_protos(b):
    for i, (w, h, m, second) in enumerate(((0.7, 0.8, 'planks_white', None), (1.3, 1.05, 'planks_blue', None), (0.62, 0.7, 'planks_red', None), (0.95, 0.9, 'planks_yellow', None))):
        p = Clay(f'roupa{i}', i + 3)
        g = [[(lerp(-w / 2, w / 2, u) * (1 + 0.04 * math.sin(v * 5)), -h * v, 0.05 * math.sin(u * 9 + i) * (0.3 + v)) for u in np.linspace(0, 1, 7)] for v in np.linspace(0, 1, 5)]
        p.sheet(g, m, uv=[[(q[0], q[1]) for q in row] for row in g])
        p.sheet(np.array(g) - (0, 0, 0.012), m, uv=[[(q[0], q[1]) for q in row] for row in g], flip=True)
        for x in (-w / 2 + 0.06, w / 2 - 0.06):
            p.block((0.06, 0.16, 0.08), 'wood_plain', 0.0, 0.0, (x, 0.0, 0))
        b.proto(f'roupa{i}', p, reach=100, shadow=False, limit=1)
    b.mover('roupas', [f'roupa{i}' for i in range(4)], 'swing', angle=0.2, period=2.3, axis='x')
    for i, (m, back) in enumerate((('planks_red', None), ('planks_white', None), ('planks_yellow', None), ('planks_blue', None))):
        p = Clay(f'flamula{i}', i)
        w, h = 0.58, 0.72
        front_ = [[(-w / 2, 0, 0), (0, 0, 0.02), (w / 2, 0, 0)], [(-w / 4, -h / 2, 0.03), (0, -h / 2, 0.05), (w / 4, -h / 2, 0.03)], [(-0.01, -h, 0.0), (0, -h, 0.0), (0.01, -h, 0.0)]]
        name = m
        p.sheet(front_, name)
        p.sheet(np.array(front_) - (0, 0, 0.008), name, flip=True)
        b.proto(f'flamula{i}', p, reach=130, shadow=False)
    b.mover('flamulas', [f'flamula{i}' for i in range(4)], 'swing', angle=0.34, period=1.7, axis='x')
    p = Clay('beira', 5)
    for x, z, r in ((-0.42, 0.05, 0.27), (0.12, -0.1, 0.34), (0.56, 0.12, 0.2)):
        p.boulder(r, MOSS if x < 0.3 else ROCK, 1, (1.15, 0.62, 1), 0.3, (x, r * 0.2, z), scale=2.0)
    b.proto('beira', p, reach=130)


def bunting(b, c, a, e, drop=0.9, names=(0, 1, 2, 3), step=0.7, r=0.032):
    pts = sag(a, e, drop, 14)
    c.tube(pts, r, ROPE, 4)
    path = resample(pts, step)
    for i, q in enumerate(path[1:-1]):
        d = np.asarray(path[i + 2]) - np.asarray(path[i])
        b.place(f'flamula{names[i % len(names)]}', tuple(q), math.atan2(-d[2], d[0]), 1.0)


def laundry(b, c, a, e, high=2.15, seed=0):
    rnd = random.Random(seed)
    for x, z in (a, e):
        post(c, (x, b.drop(x, z), z), high + 0.15, 0.24, 'flat', foot=0.0, band=False, collar=False)
    p, q = (a[0], b.drop(*a) + high, a[1]), (e[0], b.drop(*e) + high, e[1])
    line = sag(p, q, 0.18, 10)
    c.tube(line, 0.03, ROPE, 4)
    size = math.hypot(e[0] - a[0], e[1] - a[1])
    yaw = math.atan2(-(e[1] - a[1]), e[0] - a[0])
    t = 0.12
    k = 0
    while t < 0.92:
        i = rnd.randrange(4)
        s = np.interp(t, np.linspace(0, 1, len(line)), range(len(line)))
        j = min(int(s), len(line) - 2)
        at = lerp(np.array(line[j]), np.array(line[j + 1]), s - j)
        b.place(f'roupa{i}', tuple(at), yaw, 1.0)
        t += (1.25 if i == 1 else 0.95) / size * rnd.uniform(1.0, 1.25)
        k += 1


def lamps(b):
    for a in (14, 41, 63, 90, 113, 144, 166, 197, 229, 251, 286, 318, 345):
        x, z = around(a, 23.6)
        yaw = face(x, z, *VILLAGE)
        y = b.drop(x, z)
        b.place('poste', (x, y, z), yaw)
        dx, dz = front(yaw, 0.95)
        b.place('lanterna', (x + dx, y + 2.6, z + dz), yaw, 1.05)


def dressing(b):
    c = Clay('vila', 95)
    drop = b.drop
    put = lambda name, x, z, yaw=0.0, scale=1.0, lift=0.0: b.place(name, (x, drop(x, z) + lift, z), yaw, scale)
    rnd = random.Random(12)
    for r, count, seed in ((13.3, 26, 1), (23.0, 44, 2)):
        for i in range(count):
            a = 360 * (i + rnd.uniform(-0.3, 0.3)) / count
            x, z = around(a, r + rnd.uniform(-0.35, 0.35))
            if min(abs(x + 318), 99) < 4.6 and abs(z) > 12:
                continue
            if x > -306 and abs(z) < 4.6:
                continue
            if r > 20 and math.hypot(x + 331, z + 21) < 5:
                continue
            put('beira', x, z, rnd.uniform(0, TAU), rnd.uniform(0.7, 1.35))
    put('lenha', -309.2, 41.2, 1.7)
    put('lenha', -336.6, 41.2, -1.3)
    put('lenha', -290.0, 33.0, 0.4)
    put('lenha', -298.2, -40.4, 1.2)
    put('lenha', -357.6, -33.2, 0.6)
    put('varal', -324.3, 35.6, -0.5)
    put('varal', -337.4, -36.0, 0.9)
    put('ervas', -299.4, 33.4, 0.4)
    put('ervas', -346.3, -34.6, 2.1)
    put('carroca', -303.6, 24.8, 2.2)
    put('carroca', -299.0, -20.6, -0.9)
    put('feno', -303.4, 25.0, 2.2, 1.0, 0.98)
    for x, z, yaw in ((-341.6, -13.2, 0.3), (-341.0, -12.3, 1.2), (-342.4, -12.5, 0.8)):
        b.loose('feno', (x, drop(x, z), z), yaw)
    b.loose('feno', (-341.6, drop(-341.6, -12.7) + 0.5, -12.7), 0.6)
    for x, z in ((-299.0, 24.3), (-299.8, 25.0), (-298.7, 25.3), (-285.7, -17.2), (-284.8, -16.7), (-333.4, -36.2), (-334.2, -35.7), (-324.2, -38.0), (-343.3, 1.9), (-343.6, -6.4), (-344.0, -7.2)):
        b.loose('barril', (x, drop(x, z), z), rnd.uniform(0, 6))
    for x, z, lift in ((-284.0, -18.0, 0), (-283.2, -17.4, 0), (-283.6, -17.7, 0.6), (-325.0, -37.2, 0), (-325.9, -37.6, 0), (-302.2, 28.2, 0)):
        b.loose('caixote', (x, drop(x, z) + lift, z), rnd.uniform(0, 6))
    for x, z in ((-290.6, -7.2), (-291.2, -9.9), (-296.6, 25.2), (-345.2, -15.4)):
        b.loose('balde', (x, drop(x, z), z), rnd.uniform(0, 6))
    put('saco', -326.4, -39.4, 0.4)
    put('saco', -287.4, -18.4, 1.4)
    put('saco', -333.8, -39.8, 2.4)
    put('banco', -309.0, 33.0, 0.3)
    put('banco', -327.5, 34.0, -0.35)
    put('banco', -335.0, 22.9, face(-335, 22.9, -318, 0) + 0.2)
    put('banco', -328.8, 26.4, face(-328.8, 26.4, -318, 0))
    put('banco', -296.4, -31.5, 2.7)
    put('mesa', -343.2, 12.6, 0.4)
    put('toco', -344.4, 13.8)
    put('toco', -342.2, 11.4)
    put('toco', -341.9, 13.5)
    put('toco', -289.4, 34.8)
    pen = [(-351.0, -22.5), (-342.6, -25.0), (-340.4, -16.6), (-349.0, -14.2)]
    fence_line(b, pen, gap=(4,), closed=True)
    put('cocho', -347.4, -17.0, 0.25)
    put('feno', -344.6, -22.0, 0.7)
    put('feno', -345.7, -22.3, 0.2)
    for i, (x, z, a) in enumerate(((-347.5, -20.6, 0.4), (-345.1, -19.2, 2.2), (-344.3, -21.2, 4.0), (-348.6, -17.9, 5.0), (-343.6, -18.4, 1.0))):
        b.point('animal', (x, drop(x, z), z), a, kind='sheep', pose=('graze', 'stand', 'graze', 'rest', 'graze')[i], radius=2.2)
    garden(b, c)
    laundry(b, c, (-336.2, 34.8), (-341.8, 36.2), seed=3)
    laundry(b, c, (-291.6, -36.6), (-297.4, -36.0), seed=8)
    walls(b)
    b.clay(c)


def garden(b, c):
    x0, z0, yaw = -356.5, 24.0, 0.38
    place = lambda x, z: (x0 + turned(yaw, x, 0, z)[0], z0 + turned(yaw, x, 0, z)[2])
    corners = [place(x, z) for x, z in ((-5.2, -3.9), (5.2, -3.9), (5.2, 3.9), (-5.2, 3.9))]
    fence_line(b, corners, gap=(1,), closed=True)
    rnd = random.Random(4)
    for k in range(4):
        z = -2.7 + k * 1.8
        rows = []
        for j, u in enumerate((-0.62, -0.32, 0.0, 0.32, 0.62)):
            row = []
            for x in np.linspace(-4.3, 4.3, 14):
                px, pz = place(x, z + u)
                row.append((px, b.drop(px, pz) + (0.24, 0.2, -0.06)[abs(j - 2)] + 0.03 * fractal(px, pz, 0.8, 5, 2), pz))
            rows.append(row)
        c.sheet(rows, 'dirt', uv=[[(q[0] * 0.5, q[2] * 0.5) for q in row] for row in rows], flip=True, dark=np.full((5, 14), 0.35))
        for x in (-2.9, 0, 2.9):
            px, pz = place(x, z)
            if k % 2 == 0:
                b.place('repolhos', (px, b.drop(px, pz) + 0.2, pz), yaw)
            else:
                for q in range(5):
                    qx, qz = place(x - 1.1 + q * 0.55, z)
                    b.plant('fern' if k == 1 else 'grass_tuft', qx, qz, scale=0.4 if k == 1 else 0.8)
    for i in range(4):
        x, z = place(-4.0 + i * 1.5, 5.4)
        b.place('colmeia', (x, b.drop(x, z), z), yaw + math.pi + 0.1 * i)
    px, pz = place(4.2, -5.0)
    b.loose('balde', (px, b.drop(px, pz), pz))


def walls(b):
    def run(pts, name='muro', span=2.9):
        path = resample([(x, 0, z) for x, z in pts], span)
        for i in range(len(path) - 1):
            a, e = path[i], path[i + 1]
            m = ((a[0] + e[0]) / 2, (a[2] + e[2]) / 2)
            b.place(name, (m[0], b.drop(*m) - 0.05, m[1]), math.atan2(-(e[2] - a[2]), e[0] - a[0]), math.hypot(e[0] - a[0], e[2] - a[2]) / span * (1.0 if name == 'muro' else 1.2))
        b.barrier([(p[0], b.drop(p[0], p[2]), p[2]) for p in path], 1.05 if name == 'muro' else 0.7, 0.33, 'stone', False)
    run([around(a, 47.5) for a in range(21, 36, 3)])
    run([around(a, 48.0) for a in range(-50, -33, 4)])
    run([around(a, 49.5) for a in range(284, 303, 4)])
    run([around(a, 50.5) for a in range(97, 120, 4)])
    run([around(a, 50.5) for a in range(66, 84, 4)])


def banners(b):
    c = Clay('vila: mastros', 97)
    spots = []
    for s in (-1, 1):
        x, _, z = np.array(HALL_AT) + turned(HALL_YAW, s * 7.4, 0, -17.2)
        spots.append((x, z, HALL_YAW, '#302a4c', 'dot'))
    for x, z, yaw, color, sign in spots:
        y = b.drop(x, z)
        mast(c, (x, y, z), yaw, 9.4)
        fx, fz = front(yaw, 0.24)
        b.point('flag', (x + fx, y + 9.0, z + fz), yaw + math.pi, width=1.7, height=5.2, color=color, style='banner', emblem=sign)
        b.collider('cylinder', (x, y + 2, z), radius=0.3, height=4.2, surface='wood')
    b.clay(c)


def mast(c, at, yaw, h, arm=1.05):
    with c.at(at, yaw=yaw):
        carve(c, (0, -0.4, 0), [(0, 0.62), (1.5, 0.52), (1.55, 0.64), (1.75, 0.64), (1.8, 0.44), (h * 0.7, 0.3), (h * 0.71, 0.4), (h * 0.73, 0.4), (h * 0.74, 0.28), (h + 0.6, 0.22)], TIMBER)
        plait(c, (0, 0.25, -0.27), (0, 1.0, -0.25), (0, 0, -1), 0.3, 1.5, 0.036, PALE, 2, 6)
        c.beam((-arm, h, -0.24), (arm, h, -0.24), 0.15, 0.16, TIMBER, 0.03)
        for s in (-1, 1):
            horn(c, (s * arm, h, -0.24), (s, 0.1, 0), (0, 1, 0), size=0.4, w=0.13, h=0.13, n=9)
            c.tube([(s * arm * 0.8, h, -0.24), (0, h + 0.55, 0)], 0.02, ROPE, 4)
        horn(c, (0, h + 0.1, 0), (0, 1, 0), (0, 0, -1), size=0.7, w=0.2, h=0.2, n=10)
        for i in range(4):
            a = TAU * i / 4 + 0.4
            c.boulder(0.34, MOSS if i % 2 else ROCK, 1, (1.1, 0.7, 1), 0.25, (math.cos(a) * 0.5, 0.0, math.sin(a) * 0.5), scale=2.0)


def green(b):
    rnd = random.Random(31)
    for species, x, z, scale in (('leafy_a', -293.6, -3.2, 0.8), ('leafy_b', -311.4, 27.6, 0.75), ('leafy_a', -344.2, 17.0, 0.85), ('leafy_b', -338.0, -28.6, 0.7), ('araucaria_a', -367.5, -31.5, 1.0), ('araucaria_b', -362.0, 36.0, 1.05), ('fir_b', -364.5, 28.5, 0.9), ('fir_a', -367.6, 20.0, 0.95), ('fir_c', -276.0, 32.0, 0.9), ('fir_b', -272.0, 25.0, 0.8), ('fir_a', -296.8, 45.6, 0.9), ('fir_c', -340.0, 47.0, 0.95), ('ipe_white', -297.8, -30.0, 0.8), ('fir_small', -309.0, 45.8, 1.0), ('fir_small', -325.0, 46.4, 1.1)):
        b.plant(species, x, z, scale=scale)
    beds = []
    for kind, (x, z), turn, scale in HOMES:
        yaw = face(x, z, *VILLAGE) + turn
        for s in (-1, 1):
            for q in (0.2, 0.55, 0.9):
                dx, dz = turned(yaw, s * lerp(1.4, 3.4, q), 0, -5.2)[0::2]
                beds.append((x + dx, z + dz))
        for s in (-1, 1):
            dx, dz = turned(yaw, s * 4.2, 0, 1.0)[0::2]
            b.plant(rnd.choice(('bush_a', 'bush_b', 'fern')), x + dx, z + dz, scale=rnd.uniform(0.8, 1.2))
    for x, z in beds:
        b.plant(rnd.choice(('flower_white', 'flower_yellow', 'flower_pink', 'fern', 'bush_flower')), x + rnd.uniform(-0.3, 0.3), z + rnd.uniform(-0.3, 0.3), scale=rnd.uniform(0.8, 1.2))
    for i in range(46):
        a = 360 * i / 46 + rnd.uniform(-3, 3)
        x, z = around(a, 24.6 + rnd.uniform(-0.5, 1.4))
        if abs(x + 318) < 5.4 or (x > -306 and abs(z) < 5) or math.hypot(x + 334, z + 27) < 6:
            continue
        b.plant(rnd.choice(('flower_white', 'flower_yellow', 'flower_pink', 'grass_tuft', 'fern')), x, z, scale=rnd.uniform(0.8, 1.3))


def village(b):
    village_protos(b)
    ground(b)
    roof, hall = serra_long.build(b, HALL_AT, HALL_YAW)
    b.clearing(HALL_AT[0], HALL_AT[2], 19)
    stack(b, VILLAGE, 10.0, 33.0, 0.0)
    x, z = around(127, 36)
    library(b, (x, FLOOR, z), face(x, z, *VILLAGE))
    b.clearing(x, z, 11)
    x, z = around(52, 36)
    forge(b, (x, b.drop(x, z), z), face(x, z, *VILLAGE))
    b.clearing(x, z, 7)
    for i, item in enumerate(HOMES):
        home(b, i, *item)
    market(b, [((-289.0, b.drop(-289, -13.0), -13.0), face(-289, -13, -304, -4)), ((-292.6, b.drop(-292.6, -17.2), -17.2), face(-292.6, -17.2, -305, -6)), ((-285.4, b.drop(-285.4, -8.8), -8.8), face(-285.4, -8.8, -300, -1))])
    well(b, (-296.0, b.drop(-296.0, -8.0), -8.0), 0.5)
    windmill(b, (-352.5, 28.6, -48.0), face(-352.5, -48, -286, 6), None)
    b.clearing(-352.5, -48, 9)
    sawmill(b, (-234.0, 18.9, -15.0), (-227.7, 21.7, -15.0))
    b.clearing(-233, -15, 8)
    gate(b, (-268.0, b.drop(-268, 0.2), 0.2), RIGHT, 'TIMBER VILLAGE||VILA DE MADEIRA', half=5.2, h=6.0, name='portal da vila', banners=('#302a4c', '#fff8ee'), seed=5)
    lamps(b)
    dressing(b)
    banners(b)
    green(b)
    return hall


def sample(b):
    protos(b)
    trail_protos(b)
    village(b)
    return [('a', (-262, 34, 14), (-330, 27, 0), 24), ('b', (-318, 60, 90), (-322, 24, 0), 30), ('c', (-300, 27, 4), (-345, 28, 0), 24)]
