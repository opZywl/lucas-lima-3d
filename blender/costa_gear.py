from costa_paths import *

COLORS = {'red': '#a8322a', 'blue': '#2f5a86', 'green': '#3f7a4a', 'yellow': '#d9a63a', 'white': '#e9e2d0', 'black': '#1f1d1c'}


def crane(s, at, yaw, h=4.6, boom=5.2, rise=1.6, fall=6.0, load=None):
    p = s.p
    with p.at(at, yaw):
        p.beam(DARK, (0, -0.4, 0), (0, h, 0), 0.52, taper=0.85)
        p.block(DARK, (1.7, 0.36, 1.7), (0, -0.05, 0), taper=0.9)
        tip = (0, h * 0.86 + rise, -boom)
        headed(p, (0, h * 0.86 - 0.3, 1.5), tip, 0.38, 0.44, plain=hasattr(s, 'iron'))
        p.beam(DARK, (0, h * 0.28, -0.1), (0, h * 0.86 + rise * 0.5 - 0.25, -boom * 0.52), 0.3, caps=False)
        p.tube(DARK, [(-0.75, 1.15, 0.55), (0.75, 1.15, 0.55)], 0.24, 7, True)
        p.tube(ROPE, [(-0.35, 1.15, 0.55), (0.35, 1.15, 0.55)], 0.32, 7, True)
        for q in (-1, 1):
            p.beam(DARK, (q * 0.72, 0, 0.55), (q * 0.72, 1.35, 0.55), 0.18, caps=True)
            p.beam(DARK, (q * 0.86, 1.15, 0.1), (q * 0.86, 1.15, 1.0), 0.09, caps=False)
        p.rope((0, 1.4, 0.55), (0, h * 0.86 + 0.2, 0.05), 0, 0.055, 4)
        p.rope((0, h * 0.86 + 0.25, 0), (0, tip[1] + 0.26, -boom + 0.1), 0.1, 0.055, 4, 3)
        end = p.world((0, tip[1] - 0.1, -boom - 0.1))
        spin_ = p.yaw
    if load:
        s.b.place(load, end, spin_, 1.0, 1.0)


def cargo(b):
    p = Pile(41)
    fall = 5.2
    p.rope((0, 0, 0), (0, -fall, 0), 0, 0.05, 4)
    p.block(DARK, (0.3, 0.42, 0.2), (0, -fall - 0.2, 0))
    for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        p.rope((0, -fall, 0), (x * 0.72, -fall - 1.5, z * 0.72), 0, 0.035, 3)
    with p.at((0, -fall - 2.6, 0), 0.4):
        p.block(PALE, (1.2, 1.1, 1.2), lids='tb')
        for y in (0.06, 0.92):
            p.block(DARK, (1.3, 0.14, 1.3), (0, y, 0), lids='tb')
    b.proto('carga', p.objects('carga'), slice=0)
    b.mover('cargas', ['carga'], 'swing', angle=0.07, period=5.6, axis='z')
    q = Pile(42)
    q.rope((0, 0, 0), (0, -4.0, 0), 0, 0.05, 4)
    with q.at((0, -5.7, 0)):
        q.lathe(ROPE, [(0.05, 1.7), (0.55, 1.25), (0.95, 0.7), (0.85, 0.2), (0.3, -0.05)], 7, 0.08)
        q.lathe(DARK, [(0.40, 0.95), (0.46, 1.4), (0.36, 1.8), (0.0, 1.8)], 6)
    b.proto('rede_carga', q.objects('rede_carga'), slice=0)
    b.mover('redes de carga', ['rede_carga'], 'swing', angle=0.09, period=4.9, axis='x', solid=[{'shape': 'ball', 'at': [0.03, -5.15, 0.04], 'radius': 0.92}])


def lantern(b):
    p = Pile(43)
    p.rope((0, 0, 0), (0, -0.55, 0), 0, 0.025, 3)
    p.lathe('metal_black', [(0.02, -0.50), (0.30, -0.72), (0.27, -0.78), (0.0, -0.74)], 6)
    p.lathe('window_warm', [(0.0, -1.24), (0.19, -1.22), (0.21, -0.76)], 6)
    p.lathe('metal_black', [(0.0, -1.32), (0.26, -1.30), (0.24, -1.2), (0.0, -1.2)], 6)
    for k in range(3):
        a = k * math.pi * 2 / 3
        p.beam('metal_black', (0.22 * math.cos(a), -1.24, 0.22 * math.sin(a)), (0.24 * math.cos(a), -0.74, 0.24 * math.sin(a)), 0.04, caps=False)
    b.proto('lanterna', p.objects('lanterna'), reach=260, slice=0)
    b.mover('lanternas', ['lanterna'], 'swing', angle=0.12, period=3.1, axis='x')


def hang(s, at, yaw=0.0, scale=1.0):
    s.b.place('lanterna', s.p.world(at), yaw + s.p.yaw, scale)


def banner(s, at, yaw, h=7.5, wide=1.5, long_=3.6, color='red', arm=True, **more):
    p = s.p
    with p.at(at, yaw):
        p.beam(DARK, (0, -0.8, 0), (0, h, 0), 0.32, taper=0.6)
        if arm:
            headed(p, (-0.35, h - 0.55, 0), (wide + 0.5, h - 0.55, 0), 0.2, 0.22, plain=hasattr(s, 'iron'))
            p.beam(DARK, (0, h - 1.7, 0), (wide * 0.55, h - 0.65, 0), 0.14, caps=False)
            s.flag((wide / 2 + 0.28, h - 0.70, 0), 0, wide, long_, COLORS.get(color, color), 'banner', **more)
        else:
            s.flag((0, h - 0.1, 0), 0, long_, wide, COLORS.get(color, color), 'pennant')


def rack(s, at, yaw, w=4.2, h=2.3, rows=2, stuff='fish'):
    p = s.p
    with p.at(at, yaw):
        for x in (-w / 2, w / 2):
            for q in (-1, 1):
                p.beam(DARK, (x, -0.5, q * 0.95), (x, h + 0.45, -q * 0.12), 0.18, caps=True)
        for k in range(rows):
            y, z = h - 0.75 * k, 0.32 * k
            for q in ((-1, 1) if k else (1,)):
                p.beam(DARK, (-w / 2 - 0.4, y, q * z), (w / 2 + 0.4, y, q * z), 0.12, caps=False)
                if stuff == 'fish':
                    n = int(w / 0.42)
                    for i in range(n):
                        x = -w / 2 + 0.25 + (w - 0.5) * i / max(n - 1, 1)
                        fish(p, (x, y - 0.05, q * z), p.rng.uniform(0.62, 0.95), p.rng.uniform(-0.3, 0.3), plain=hasattr(s, 'iron'))
        if stuff == 'net':
            net(p, w * 0.98, h * 0.92, (0, h, 0.02))


def fish(p, at, size=0.8, yaw=0.0, m='matte_white', plain=False):
    with p.at(at, yaw):
        w = size * 0.17
        if plain:
            for flip in (False, True):
                p.sheet(PALE, [[(-w * 0.7, 0, 0), (w * 0.7, 0, 0)], [(-w * 1.1, -0.5 * size, 0), (w * 1.1, -0.5 * size, 0)], [(-w * 0.3, -size, 0), (w * 0.3, -size, 0)]], flip=flip)
            return
        ring = [(0, 0), (w * 0.6, -0.07 * size), (w * 0.24, -0.2 * size), (w, -0.55 * size), (w * 0.62, -0.86 * size), (0, -size), (-w * 0.62, -0.86 * size), (-w, -0.55 * size), (-w * 0.24, -0.2 * size), (-w * 0.6, -0.07 * size)]
        p.wall(m, ring, 0.0, 0.05)


def net(p, w, h, at, sag=0.35, cells=6, m=ROPE):
    x0, y0, z0 = at
    def point(u, v):
        return np.array([x0 + (u - 0.5) * w * (1 - 0.12 * v), y0 - h * v - sag * 4 * u * (1 - u) * (1 - v * 0.7), z0 + 0.18 * math.sin(u * 7 + v * 3)])
    for i in range(cells * 2 + 1):
        u = i / (cells * 2)
        strip(p, m, [point(u, v) for v in np.linspace(0, 1, 5)], 0.03)
    for j in range(cells + 1):
        v = j / cells
        strip(p, m, [point(u, v) for u in np.linspace(0, 1, 7)], 0.03)


def strip(p, m, path, w):
    path = np.array(path, float)
    d = unit(path[-1] - path[0])
    side = np.array([d[1], -d[0], 0]) * w / 2
    a, b = path - side, path + side
    p.sheet(m, np.stack([a, b], 1))
    p.sheet(m, np.stack([a, b], 1), flip=True)


def barrel(p, at, r=0.42, h=1.05, m=WARM, tip=0.0, band='metal_black'):
    with p.at(at, p.rng.uniform(0, 6), roll=tip):
        p.lathe(m, [(r * 0.82, 0), (r, h * 0.35), (r, h * 0.65), (r * 0.82, h), (r * 0.76, h), (r * 0.74, h - 0.06), (0, h - 0.06)], 9)
        for y in (0.16, 0.8):
            p.lathe(band, [(r * 0.9 + 0.025, h * y), (r * 0.9 + 0.04, h * (y + 0.075))], 9)


def crate(p, at, size=0.95, yaw=None):
    with p.at(at, p.rng.uniform(0, 6) if yaw is None else yaw):
        p.block(PALE, (size, size * 0.86, size), lids='t')
        for y in (0, size * 0.74):
            p.block(DARK, (size * 1.08, size * 0.13, size * 1.08), (0, y, 0), lids='t')


def pile_of_goods(s, at, yaw=0.0, count=4):
    p = s.p
    with p.at(at, yaw):
        for k in range(count):
            x, z = (k % 3) * 1.05 + p.rng.uniform(-0.1, 0.1), (k // 3) * 1.05
            if p.rng.random() < 0.5:
                barrel(p, (x, 0, z), band=getattr(s, 'iron', 'metal_black'))
            else:
                crate(p, (x, 0, z))


def fence(s, points, h=1.15, gap=2.3, twin=True):
    p = s.p
    line = even(points, gap)
    heads = []
    for x, _, z in line:
        y = s.top(x, z)
        if y is None:
            heads.append(None)
            continue
        p.beam(DARK, (x, y - 0.5, z), (x + p.rng.uniform(-0.08, 0.08), y + h + p.rng.uniform(-0.05, 0.12), z), 0.19, taper=0.85)
        heads.append(np.array((x, y + h * 0.86, z)))
    for a, b in zip(heads, heads[1:]):
        if a is None or b is None or abs(a[1] - b[1]) > 1.8:
            continue
        p.beam(DARK, a, b, 0.10, 0.15, caps=False)
        if twin:
            p.beam(DARK, a - (0, 0.5, 0), b - (0, 0.5, 0), 0.10, 0.13, caps=False)


def ladder(p, a, b, w=0.8, rung=0.55):
    a, b = np.array(a, float), np.array(b, float)
    flat = unit((b[0] - a[0], 0, b[2] - a[2])) if abs(b[0] - a[0]) + abs(b[2] - a[2]) > 0.05 else np.array([0, 0, 1.0])
    side = np.array([flat[2], 0, -flat[0]]) * w / 2
    for q in (-1, 1):
        p.beam(DARK, a + side * q, b + side * q, 0.14, caps=False)
    n = int(np.linalg.norm(b - a) / rung)
    for i in range(1, n):
        c = a + (b - a) * i / n
        p.beam(PALE, c - side, c + side, 0.09, 0.09, caps=False)
