from vesper_gate import *


def dormer(c, at, yaw, w=1.9, h=2.4, m=SEA, glass=AMBER):
    with c.at(*at, yaw=yaw):
        c.sheet(np.array([[(-w / 2, 0, 0.9), (w / 2, 0, 0.9)], [(-w / 2, h * 0.6, 0.9), (w / 2, h * 0.6, 0.9)]]), CREAMY, (0, 0, 1))
        c.face([(-w / 2, h * 0.6, 0.9), (w / 2, h * 0.6, 0.9), (0, h * 1.15, 0.9)], CREAMY, (0, 0, 1))
        for s in (-1, 1):
            c.sheet(np.array([[(s * w / 2, 0, 0.9), (s * w / 2, 0, -1.6)], [(s * w / 2, h * 0.62, 0.9), (s * w / 2, h * 0.62, -1.6)]]), CREAMY, (s, 0, 0))
            rows = []
            for t in (0.0, 0.5, 1.0):
                x = s * lerp(0.0, w / 2 + 0.45, t)
                y = h * 1.32 - (h * 0.9) * t ** 0.75
                rows.append([(x, y + 0.12, 1.35), (x, y + 0.12, -2.6)])
            c.sheet(np.array(rows), m, (s * 0.5, 1, 0))
            skin(c, np.array([[(x, y - 0.1, z) for z in (0.88, 1.35)] for (x, y, _), _ in rows]), TIMBER, (-s * 0.5, -1, 0))
            c.rail([(s * (w / 2 + 0.45), h * 0.42 + 0.1, 1.36), (s * (w / 4 + 0.22), h * 1.32 - h * 0.9 * 0.5 ** 0.75 + 0.12, 1.36), (0, h * 1.32 + 0.14, 1.36)], 0.22, 0.22, BRASS, (0, 0, 1), caps=(True, False), profile=SQUARE)
        pane(c, 'arch', (0, 0.24, 0.9), 0.0, 0.72, glass, sill=False)
        spikelet(c, (0, h * 1.36, 1.3), 0.42)


def hall(k):
    c = Clay(41)
    x0, x1, z0, z1 = HALL
    long, w, tall = x1 - x0, z1 - z0, 12.8
    with c.at((x0 + x1) / 2, WARD, (z0 + z1) / 2, math.pi / 2):
        zs = np.linspace(-long / 2, long / 2, 17)
        for s in (-1, 1):
            face = lambda ys, m, o=0.0: c.sheet(np.stack([np.stack([np.full(len(zs), s * (w / 2 + o)), np.full(len(zs), y), zs], 1) for y in ys]), m, (s, 0, 0))
            face((-0.8, 1.7), FOOT, 0.35)
            face((1.7, 4.0), RUBBLE)
            face((4.0, 6.4, 8.8, 11.2, tall), CREAMY)
            c.rail([(s * (w / 2 + 0.2), 1.75, -long / 2), (s * (w / 2 + 0.2), 1.75, long / 2)], 0.6, 0.4, TRIM, (0, 1, 0), 0.1)
            c.rail([(s * (w / 2 + 0.3), tall - 0.7, -long / 2 - 0.3), (s * (w / 2 + 0.3), tall - 0.7, long / 2 + 0.3)], 0.7, 0.6, TRIM, (0, 1, 0), 0.14)
            for q in range(7):
                z = (q - 3) * 5.2
                pane(c, 'great', (s * (w / 2 - 0.02), 3.1, z), s * math.pi / 2, 1.08, AMBER, deep=0.42, thick=0.4)
            for q in range(8):
                z = (q - 3.5) * 5.2
                buttress(c, (s * (w / 2 - 0.1), z), s * math.pi / 2, tall - 1.6, -0.6, 1.7, 1.25, BLOCK)
                with c.at(s * (w / 2 + 0.75), tall - 1.6, z):
                    c.lathe([(0.52, 0.0), (0.58, 0.5), (0.4, 0.7), (0.38, 1.7), (0.56, 1.9), (0.3, 2.9), (0.08, 4.4), (0.001, 4.5)], TRIM, 6)
        for s in (-1, 1):
            xs = np.linspace(-w / 2, w / 2, 9)
            for ys, m in (((-0.8, 1.7, 4.0), RUBBLE), ((4.0, 6.4, 8.8, 11.2, tall + 0.2), CREAMY)):
                c.sheet(np.stack([np.stack([xs, np.full(9, y), np.full(9, s * long / 2)], 1) for y in ys]), m, (0, 0, s))
            for t in (-1, 1):
                buttress(c, (t * (w / 2 - 0.4), s * (long / 2 - 0.1)), 0 if s > 0 else math.pi, tall + 0.4, -0.6, 1.5, 1.5, BLOCK)
        slope, drop = roof(c, w, -long / 2, long / 2, tall, 14.6, TEAL, 1.5, 2, 7, 1.42, 0.9, 1.1, 1.3)
        for s in (-1, 1):
            for q in range(5):
                z = (q - 2) * 6.6
                v = slope.length * (0.62 if q % 2 else 0.5)
                x, y = slope.at(v)
                dormer(c, (s * (x + 0.1), y + drop(z) - 0.5, z), s * math.pi / 2, 1.9, 2.5, SEA, lit(c.rng, 0.0))
            for q in range(26):
                v = slope.length * c.rng.uniform(0.12, 0.92)
                z = c.rng.uniform(-long / 2, long / 2)
                x, y = slope.at(v)
                nx, ny = slope.normal(v)
                size = c.rng.uniform(0.45, 0.95)
                o = np.array((s * nx, ny, 0))
                u = np.array((s * ny, -nx, 0))
                a = np.arange(10) * math.pi / 5 + c.rng.random()
                r = np.where(np.arange(10) % 2, 0.46, 1.0) * size
                mid = np.array((s * x, y + float(drop(z)), z)) + o * 0.36
                ring = mid + (np.cos(a) * r)[:, None] * u + (np.sin(a) * r)[:, None] * np.array((0, 0, 1.0))
                patch(c, np.vstack([ring, mid + o * 0.1]), [(p, (p + 1) % 10, 10) for p in range(10)], STAR, o)
        for s in (-1, 1):
            z = s * (long / 2 + 0.02)
            gate = gate_arch(3.5, 5.0, 8.6)
            yaw = 0 if s > 0 else math.pi
            with c.at(0, 0, z, yaw):
                c.face(np.vstack([[(-3.5, 0.02, 0.1)], np.c_[gate, np.full(len(gate), 0.1)], [(3.5, 0.02, 0.1)]]), TIMBER, (0, 0, 1), (0, 1, 0))
                path = np.vstack([[(-3.5, -0.2)], gate, [(3.5, -0.2)]])
                c.rail(np.c_[path, np.full(len(path), 0.2)], 0.9, 0.7, TRIM, (0, 0, 1), 0.16, caps=(False, False))
                for y in (1.6, 4.4):
                    plank(c, (-3.2, y, 0.2), (3.2, y, 0.2), 0.4, 0.18, BRASS, step=9)
                c.rail([(0, 0.05, 0.16), (0, 8.2, 0.16)], 0.16, 0.12, 'granite_black', (0, 0, 1), 0.03)
                c.disc(2.1, (0, 12.4, 0.16), AMBER, 20)
                torus(c, (0, 12.4, 0.16), 2.2, 0.34, TRIM, 20, 7)
                for q in range(5):
                    a = q * TAU / 5
                    c.rail([(0, 12.4, 0.26), (math.sin(a) * 2.1, 12.4 + math.cos(a) * 2.1, 0.26)], 0.16, 0.12, TRIM, (0, 0, 1), 0.03, caps=(False, False))
    k.clay(c, 'salao:fora')
    c = Clay(42)
    top = WARD + tall + 13.2
    fx, fz = (x0 + x1) / 2 + 2.0, (z0 + z1) / 2
    rows = [(top - 3.2, 1.9, TRIM), (top + 0.4, 1.7, CREAMY), (top + 3.0, 1.8, None)]
    t = Tower(fx, fz, rows, n=12, seed=43)
    t.body(c).course(c, top + 0.2, 0.36, 0.22).course(c, top + 2.7, 0.36, 0.24)
    ringed(c, t, top + 0.9, 6, 'arch', 0.72, towards(fx, fz), 0.0)
    h = Hat((fx, top + 3.0, fz), 1.95, 8.6, RIGHT + math.pi, ((0, 0), (0.4, -8), (0.7, 46), (1, 100)), 0.9, 0.42, 0.7, 0.2, n=12, rows=10, m=NIGHT, hem=0.17, seed=44, tip=0.09)
    h.build(c)
    h.sky(c, 7, (0.4, 0.62), (0.16, 0.6), False)
    k.clay(c, 'salao:flecha')
    k.collider('box', ((x0 + x1) / 2, WARD + 6.0, (z0 + z1) / 2), half=(long / 2 + 0.2, 7.0, w / 2 + 0.5))


def lodgings(k):
    c = Clay(44)
    specs = (
        ((273.6, 100.2), math.atan2(272.0 - 278.5, 95.4 - 94.8) + math.pi / 2, 9.2, 6.0, 7.4, 7.8, MAUVE, BLUSH),
        ((265.9, 107.8), math.atan2(259.9 - 262.2, 111.0 - 104.6), 8.4, 6.0, 8.8, 8.6, TEAL, CREAMY),
        ((263.6, 115.6), math.atan2(258.8 - 259.9, 117.0 - 111.0), 5.6, 5.4, 6.6, 6.6, NIGHT, BLUSH)
    )
    for q, ((x, z), yaw, long, w, tall, rise, m, wall) in enumerate(specs):
        with c.at(x, WARD, z, yaw):
            body(c, w, long, 0.0, tall - 0.5, wall, 0.4, 2.0, 2.2, 0.0)
            plinth(c, w, long, 0.7, FOOT, 0.3, 0.6, 0.0)
            slope, drop = roof(c, w, -long / 2, long / 2, tall, rise, m, 0.95, q, 5, 1.4, 0.55, 0.6, 0.7, wall)
            for s in (-1, 1):
                many = max(1, int(long / 3.6))
                for j in range(many):
                    z_ = (j - (many - 1) / 2) * 3.4
                    pane(c, 'arch', (s * (w / 2 - 0.02), tall - 3.1, z_), s * math.pi / 2, 1.0, lit(c.rng, 0.05))
                v = slope.length * 0.56
                x_, y_ = slope.at(v)
                for j in range(max(1, many - 1)):
                    z_ = (j - (max(1, many - 1) - 1) / 2) * 3.6
                    dormer(c, (s * (x_ + 0.1), y_ + float(drop(z_)) - 0.4, z_), s * math.pi / 2, 1.7, 2.2, SEA, AMBER)
                pane(c, 'round', (0, tall + 1.8, s * (long / 2 - 0.02)), 0 if s > 0 else math.pi, 0.95, AMBER)
            face = 1 if math.cos(yaw) * (ORRERY[0] - x) - math.sin(yaw) * (ORRERY[1] - z) > 0 else -1
            doorway(c, (face * (w / 2 - 0.02), 0.02, (-1) ** q * long * 0.16), face * math.pi / 2, 1.5, 2.75, (MAUVE, TEAL, MAUVE)[q])
            for j in (-1, 1):
                if abs(j * long * 0.36 - (-1) ** q * long * 0.16) > 1.7:
                    pane(c, 'round', (face * (w / 2 - 0.02), 1.95, j * long * 0.36), face * math.pi / 2, 0.8, AMBER)
            step = c.world((face * (w / 2 + 1.5), 0.05, (-1) ** q * long * 0.16))
            k.lamp(tuple(c.world((face * (w / 2 + 1.0), 2.7, (-1) ** q * long * 0.16 - 1.2))), LAMPLIGHT, 110, 0.25)
            if q < 2:
                k.point('letterbox', step, yaw + face * math.pi / 2)
            z_ = -long * 0.22
            seat(k, tuple(c.world((0, float(slope.p[0][1]) + float(drop(z_)) + 0.5, z_))), yaw + face * math.pi / 2, kind='owl')
            cx, cy, cz = chimney(c, w * 0.22, long * 0.24, tall + rise * 0.2, tall + rise + 1.5, 1.0, BLOCK, TRIM, 0.13 * (-1) ** q)
        cs, sn = math.cos(yaw), math.sin(yaw)
        k.point('smoke', (x + cx * cs + cz * sn, WARD + cy, z - cx * sn + cz * cs), 0, size=0.5)
        k.collider('box', (x, WARD + tall / 2, z), half=(w / 2 + 0.15, tall / 2 + 0.5, long / 2 + 0.15), yaw=yaw)
    c.names = [DARK if name == 'metal_black' else name for name in c.names]
    k.clay(c, 'casas')
