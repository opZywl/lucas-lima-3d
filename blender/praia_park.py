from praia_sport import *
from praia_rock import rock
from praia_sand import laid

LANE_A, LANE_B = 319.5, 335.0
GATE_X = 121.5
RED, BLUE, YELLOW, CLEAN = 'planks_red', 'planks_blue', 'planks_yellow', 'planks_white'


def on(b, x, z, r=0.3, lift=0.006):
    return (x, max(b.ground(x, z), b.highest(x, z, r)) + lift, z)


def strip_solid(b, rows, surface='wood'):
    g = np.asarray(rows, float)
    n, k = g.shape[:2]
    faces = []
    for i in range(n - 1):
        for j in range(k - 1):
            a = i * k + j
            quad = (a, a + 1, a + k + 1, a + k)
            v = g.reshape(-1, 3)[list(quad)]
            quad = quad if np.cross(v[1] - v[0], v[3] - v[0])[1] > 0 else quad[::-1]
            faces += [quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]
    b.data['colliders'].append({'shape': 'mesh', 'points': rounded(g.ravel()), 'indices': [int(i) for i in faces], 'surface': surface})


def rings_of(tall, tone):
    q = tall * 0.8
    return [(-0.6, 0.9, 1.12, 1.05, TIMBER), (0.9, 1.05, 1.2, 1.2, CLEAN), (1.05, 1.6, 0.98, 0.98, tone), (1.6, 1.75, 1.2, 1.2, CLEAN), (1.75, q, 1.0, 0.93, TIMBER), (q, q + 0.12, 1.12, 1.12, CLEAN), (q + 0.12, tall, 0.92, 0.84, TIMBER)]


def totem(b, c, x, z, tall, w, tone, solid=True, tip='spire'):
    g = b.ground(x, z)
    painted(c, (x, g, z), rings_of(tall, tone), w)
    carve(c, (x, g + tall, z), head(w * 0.84, 0, tip), TIMBER)
    for i in range(4):
        a = TAU * i / 4 + x
        c.stone((w * 1.2, w * 1.4, w), MOSS if i % 2 else ROCK, 0.07, 0.04, (x + math.cos(a) * w * 0.75, g + 0.04, z + math.sin(a) * w * 0.75), rotation(-a + math.pi / 2, 0.1))
    if solid:
        b.collider('cylinder', (x, g + 1.2, z), radius=round(w * 0.62, 2), height=2.4, surface='wood')
    return np.array([x, g + tall, z])


def portal(c, at, yaw, width, height, w=0.56, lift=0.5, curl_=1.0, tone=RED):
    with c.at(at, yaw=yaw):
        for s in (-1, 1):
            x = s * (width / 2 + w * 0.7)
            painted(c, (x, 0, 0), rings_of(height + 0.6, tone), w, s * 0.05)
            with c.at((x, 0, 0), roll=s * 0.05):
                carve(c, (0, height + 0.6, 0), head(w * 0.84, 0, 'knob'), TIMBER)
                c.lashing((0, height * 0.72, 0), (0, 1, 0.001), w * 1.08, w * 1.08, 5, 0.036, up=(0, 0, 1))
                for f in (-1, 1):
                    spiral(c, (0, height * 0.5, f * w * 0.49), np.stack([(f, 0, 0), (0, 1, 0), (0, 0, f)], 1).astype(float), w * 0.86, 0.08, CLEAN, 1.4, s * f > 0, 11, 0.24)
            for i in range(5):
                a = TAU * i / 5 + s
                c.stone((w * 1.1, w * 1.1, w * 0.85), MOSS if i % 3 else ROCK, 0.09, 0.05, (x + math.cos(a) * w * 0.85, 0.1, math.sin(a) * w * 0.85), rotation(-a + math.pi / 2, 0.12))
        l = width / 2 + w * 2.1
        for h, k in ((height - 0.25, 0.85), (height + 0.55, 1.0)):
            path = [(q * k, h + lift * (abs(q) / l) ** 2.2, 0) for q in np.linspace(-l, l, 9)]
            c.path_beam(path, w * 0.66, w * 0.72, TIMBER, 0.05, width_at=lambda t: 0.8 + 0.3 * math.sin(math.pi * t))
            if h > height:
                for s in (-1, 1):
                    horn(c, path[-1 if s > 0 else 0], (s, 0.35, 0), (0, 1, 0), curl_, w * 0.56, w * 0.54, TIMBER, 420, 11)


def course(c, path, width, pick, side, run=None):
    path = [np.asarray(p, float) for p in path]
    run = np.concatenate([[0], np.cumsum([float(np.linalg.norm(path[i + 1] - path[i])) for i in range(len(path) - 1)])])
    at = lambda s: np.array([np.interp(s, run, [p[k] for p in path]) for k in range(3)])
    s, r, row = 0.0, c.rng, 0
    while s < run[-1] - 0.05:
        k = min(r.uniform(0.25, 0.34), run[-1] - s)
        p, d = at(s + k / 2), at(min(s + k / 2 + 0.1, run[-1])) - at(max(0, s + k / 2 - 0.1))
        e = [r.uniform(-0.03, 0.1) for _ in range(2)]
        plank(c, p - side * (width / 2 + e[0]), p + side * (width / 2 + e[1]), d, k - 0.018, pick(s / run[-1], row), 0.08, 0.014, dark=r.uniform(0, 0.26))
        s += k
        row += 1
    return at, run[-1]


class Park:
    def __init__(self, b):
        self.b = b
        self.c = b.clay('parque', 81)
        self.sand = b.clay('parque areia', 82)

    def bridge(self):
        b, c, x = self.b, self.c, BRIDGE_X
        y0, y1 = DECK_Y, 5.7
        z0, z1, z2 = START, 293.8, 324.4
        half = 2.35
        deck(c, z0, z1, half + 0.2, y0, x, 5)
        for s in (-1.9, 1.9):
            c.beam((x + s, y0 - 0.26, z0 + 2), (x + s, y0 - 0.26, z1 + 0.2), 0.24, 0.34, TIMBER, 0.03)
        b.collider('box', (x, y0 - 0.2, (z0 + z1) / 2), half=(half + 0.2, 0.2, (z1 - z0) / 2), surface='wood')
        for s in (-1, 1):
            rock(b, 'rocha_longa', x + s * (half + 2.3), 290.6, math.pi / 2 + s * 0.3, 1.0, 0.3, (('fern', 0.9, -0.2, 1.1), ('agave', -1.4, 0.2, 0.8)), False)
            rock(b, 'rocha_baixa', x + s * (half + 0.6), z1 + 0.5, s * 0.8, 1.5, 0.1, (), False)
        portal(c, (x, y0 - 0.4, 292.2), 0.0, 2 * half + 0.7, 5.4, 0.6, 0.55, 1.1, BLUE)
        portal(c, (x, y1 - 0.4, 326.2), 0.0, 2 * half + 0.7, 5.6, 0.6, 0.55, 1.1, RED)
        for z, y in ((292.2, y0), (326.2, y1)):
            for s in (-1, 1):
                b.collider('cylinder', (x + s * (half + 0.78), y + 1.4, z), radius=0.36, height=3.6, surface='wood')
        n = 9
        sagging = 0.62
        level_ = lambda z: y0 + (y1 - y0) * (z - z1) / (z2 - z1) - sagging * 4 * ((z - z1) / (z2 - z1)) * (1 - (z - z1) / (z2 - z1))
        z = z1
        r = c.rng
        while z < z2 - 0.05:
            w = min(r.uniform(0.27, 0.36), z2 - z)
            m = z + w / 2
            d = (0, (level_(m + 0.1) - level_(m - 0.1)) / 0.2, 1)
            e = [r.uniform(-0.05, 0.14) for _ in range(2)]
            plank(c, (x - half - e[0], level_(m) + 0.005, m), (x + half + e[1], level_(m) + 0.005, m), d, w - r.uniform(0.03, 0.06), PALE, 0.09, 0.014, dark=r.uniform(0, 0.36))
            z += w
        cuts = np.linspace(z1 - 0.05, z2 + 0.05, n * 2 + 1)
        strip_solid(b, [[(x - half, level_(min(z2, max(z1, q))), q), (x + half, level_(min(z2, max(z1, q))), q)] for q in cuts])
        for s in (-1, 1):
            low = [np.array([x + s * (half - 0.05), level_(q) - 0.12, q]) for q in np.linspace(z1, z2, 13)]
            c.tube(low, 0.075, ROPE, 5, skew=0.8)
            a, d = np.array([x + s * (half + 0.62), y0 + 4.7, 292.2]), np.array([x + s * (half + 0.62), y1 + 4.9, 326.2])
            main = []
            for t in np.linspace(0, 1, 19):
                p = a + (d - a) * t
                p[1] -= 3.75 * 4 * t * (1 - t)
                main.append(p)
            c.tube(main, 0.095, ROPE, 6, skew=0.8)
            for i in range(1, 18):
                p = main[i]
                q = np.array([x + s * half, level_(min(z2, max(z1, p[2]))) + 0.02, p[2]])
                c.tube([p, q], 0.032, ROPE, 4, skew=0.7)
            hand = [np.array([x + s * (half + 0.02), level_(q) + 0.98, q]) for q in np.linspace(z1, z2, 13)]
            c.tube(hand, 0.045, ROPE, 5, skew=0.7)
            for i in range(len(hand) - 1):
                c.tube([hand[i], low[i + 1]], 0.022, ROPE, 3)
                c.tube([hand[i + 1], low[i]], 0.022, ROPE, 3)
            anchor = np.array([x + s * (half + 1.6), y0 + 0.2, 286.9])
            c.tube([a, a + (anchor - a) * 0.5 - (0, 0.25, 0), anchor], 0.09, ROPE, 6, skew=0.8)
            c.stone((0.7, 0.8, 0.7), MOSS, 0.1, 0.05, tuple(anchor))
            b.collider('box', (x + s * (half + 0.12), (y0 + y1) / 2 + 0.05, (z1 + z2) / 2), half=(0.07, 0.95, (z2 - z1) / 2), surface='wood')
            hang(b, 'varal_9', (x + s * (half + 0.62), y0 + 5.2, 292.2), (x + s * (half + 0.62), y0 + 3.0, 300.8), 9)
        b.point('flag', (x - half - 0.8, y0 + 6.9, 292.2), 0.4, width=1.9, height=1.05, color='#141414', style='flag', emblem='dot')
        b.point('flag', (x + half + 0.8, y0 + 6.9, 292.2), 0.4, width=1.9, height=1.05, color='#e8e4da', style='flag')
        for s in (-1, 1):
            b.point('flag', (x + s * (half + 2.3), y1 + 5.15, 326.2), 0.0, width=1.0, height=2.5, color='#c23a26' if s > 0 else '#17161a', style='banner', emblem='dot')
        return y1

    def landing(self, y):
        b, c, x = self.b, self.c, BRIDGE_X
        z0, z1, half = 324.4, 331.6, 3.1
        deck(c, z0, z1, half, y, x, 6)
        b.collider('box', (x, y - 0.2, (z0 + z1) / 2), half=(half, 0.2, (z1 - z0) / 2), surface='wood')
        for s in (-2.7, 0, 2.7):
            c.beam((x + s, y - 0.27, z0), (x + s, y - 0.27, z1), 0.24, 0.36, TIMBER, 0.0)
        for sx in (-1, 1):
            for z in (z0 + 0.5, z1 - 0.5):
                g = b.ground(x + sx * 2.8, z)
                c.log((x + sx * 3.1, g - 0.6, z), (x + sx * 2.8, y - 0.35, z), 0.26, 0.22, TIMBER, 8, 2)
            g = b.ground(x + sx * 2.8, z0)
            c.beam((x + sx * 3.0, g + 0.4, z0 + 0.5), (x + sx * 2.85, y - 0.6, z1 - 0.5), 0.14, 0.24, CLEAN, 0.0)
            c.beam((x + sx * 3.0, g + 0.4, z1 - 0.5), (x + sx * 2.85, y - 0.6, z0 + 0.5), 0.14, 0.24, CLEAN, 0.0)
            rock(b, 'rocha_alta', x + sx * 4.4, z0 + 2.6, 0.6 + sx, 0.92, 0.3, (('fern', 0.2, 0.1, 1.2),), False)
            rock(b, 'rocha_longa', x + sx * 4.7, z1 - 0.8, math.pi / 2 + sx * 0.4, 0.8, 0.25, (), False)
            b.collider('box', (x + sx * 4.1, (b.ground(x + sx * 4.6, z0 + 3) + y) / 2 - 0.4, z0 + 3.4), half=(1.8, (y - 1) / 2 + 0.2, 3.2), surface='stone')
            for k in range(4):
                z = z0 + 0.35 + k * (z1 - z0 - 0.7) / 3
                b.place('guarda', (x + sx * (half - 0.12), y, z), 0, 1.0)
                if k:
                    zz = z0 + 0.35 + (k - 1) * (z1 - z0 - 0.7) / 3
                    c.tube(sag((x + sx * (half - 0.12), y + 0.92, zz), (x + sx * (half - 0.12), y + 0.92, z), 0.12, 5), 0.034, ROPE, 5, skew=0.8)
            b.collider('box', (x + sx * (half - 0.05), y + 0.5, (z0 + z1) / 2 + 1), half=(0.08, 0.55, (z1 - z0) / 2 - 1), surface='wood')
        knots = [(0, y), (2.6, y - 0.4), (6, y - 1.75), (9.2, y - 2.95), (11.8, y - 3.34), (13.8, y - 3.14), (15.4, y - 2.7)]
        path = [np.array([x, p[1], z1 + p[2]]) for p in smooth([(0, h, a) for a, h in knots], 0.4)]
        wide = 2.6
        across = np.array([1.0, 0, 0])
        at, long = course(c, path, wide * 2, lambda t, i: (CLEAN if i // 2 % 2 else BLUE) if t < 0.2 else (CLEAN if i // 2 % 2 else RED) if t > 0.78 else PALE, across)
        strip_solid(b, [[p - across * wide + (0, 0.008, 0), p + across * wide + (0, 0.008, 0)] for p in (at(q) for q in np.linspace(0, long, 19))])
        for sx in (-1, 1):
            rail = [at(q) + (sx * (wide - 0.1), -0.26, 0) for q in np.linspace(0, long, 11)]
            rail.append(rail[-1] + unit(rail[-1] - rail[-2]) * 0.5)
            c.path_beam(rail, 0.24, 0.42, TIMBER, 0.04)
            horn(c, rail[-1], unit(rail[-1] - rail[-2]), (0, 1, 0), 0.9, 0.24, 0.3, TIMBER, 400, 11)
            for q in (0.09, 0.49, 0.67, 0.84, 0.98):
                p = at(long * q)
                g = b.ground(x, p[2])
                c.log((x + sx * (wide + 0.12), g - 0.6, p[2]), (x + sx * (wide - 0.12), p[1] - 0.3, p[2]), 0.17, 0.15, TIMBER, 7)
                if sx > 0:
                    if p[1] - g > 1.2:
                        c.beam((x - wide, g + 0.3, p[2]), (x + wide, p[1] - 0.5, p[2]), 0.1, 0.18, TIMBER, 0.0)
                    c.beam((x - wide - 0.2, p[1] - 0.52, p[2]), (x + wide + 0.2, p[1] - 0.52, p[2]), 0.22, 0.24, TIMBER, 0.0)
        end = at(long)
        b.point('ramp', tuple(end), math.pi)
        return end[2], end[1]

    def gate(self):
        b, c = self.b, self.c
        g = min(b.ground(GATE_X, LANE_A - 4), b.ground(GATE_X, LANE_A + 4))
        portal(c, (GATE_X, g, LANE_A), math.pi / 2, 7.6, 4.8, 0.62, 0.6, 1.15, RED)
        for s in (-1, 1):
            b.collider('cylinder', (GATE_X, g + 2.2, LANE_A + s * 4.22), radius=0.42, height=4.4, surface='wood')
            b.point('flag', (GATE_X, g + 4.55, LANE_A + s * 5.35), -math.pi / 2, width=0.95, height=2.7, color='#c23a26' if s > 0 else '#17161a', style='banner', emblem='dot')
        for row in range(2):
            for k in range(14):
                z = LANE_A - 3.3 + k * 6.6 / 13 - 0.01
                m = INK if (row + k) % 2 else CREAM
                y = g + 4.28 - row * 0.45 - 0.18 * math.sin(math.pi * (k + 0.5) / 14)
                y2 = g + 4.28 - row * 0.45 - 0.18 * math.sin(math.pi * (k + 1.5) / 14)
                quad = np.array([[(GATE_X, y, z), (GATE_X, y2, z + 6.6 / 13)], [(GATE_X, y - 0.45, z), (GATE_X, y2 - 0.45, z + 6.6 / 13)]])
                c.sheet(quad + (0.012, 0, 0), m, flip=True)
                c.sheet(quad - (0.012, 0, 0), m)
        c.tube([(GATE_X, g + 4.3 - 0.18 * math.sin(math.pi * t), LANE_A - 3.4 + 6.8 * t) for t in np.linspace(0, 1, 9)], 0.03, ROPE, 5, skew=0.7)
        with c.at((GATE_X, g + 6.15, LANE_A)):
            c.slab([(-2.5, -0.5), (2.5, -0.5), (2.85, 0), (2.5, 0.5), (-2.5, 0.5), (-2.85, 0)], 0.14, CLEAN, 0.02, rotation(math.pi / 2))
            for s in (-1, 1):
                c.beam((0, -0.95, s * 1.7), (0, 0.1, s * 1.7), 0.16, 0.2, TIMBER, 0.02, up=(1, 0, 0))
        for yaw, s in ((math.pi / 2, -1), (-math.pi / 2, 1)):
            b.text('ADVENTURE||AVENTURA', (GATE_X + s * 0.09, g + 6.13, LANE_A), yaw, 0.74, '#141414', width=4.7)
        self.top = [np.array([GATE_X, g + 5.2, LANE_A + s * 4.3]) for s in (-1, 1)]

    def table(self):
        b, c = self.b, self.c
        x0, up, flat, down, w, h = 130.5, 6.8, 7.0, 9.0, 5.2, 1.3
        z = LANE_A
        ground = lambda x: b.highest(x, z, 0.2)
        path = []
        for x in np.concatenate([np.linspace(x0, x0 + up, 9), np.linspace(x0 + up, x0 + up + flat, 4)[1:], np.linspace(x0 + up + flat, x0 + up + flat + down, 9)[1:]]):
            t = x - x0
            base = ground(x0) + (ground(x0 + up + flat + down) - ground(x0)) * t / (up + flat + down)
            if t <= up:
                k = (t / up) ** 1.45
            elif t <= up + flat:
                k = 1.0
            else:
                q = (t - up - flat) / down
                k = 1 - q * q * (3 - 2 * q)
            path.append(np.array([x, base + h * k + 0.03, z]))
        a, d = up / (up + flat + down), (up + flat) / (up + flat + down)
        across = np.array([0, 0, 1.0])
        course(c, path, w, lambda t, i: (CLEAN if i // 3 % 2 else RED) if t < a else PALE if t < d else (CLEAN if i // 3 % 2 else BLUE), across)
        strip_solid(b, [[p - across * w / 2 + (0, 0.004 - (0.05 if i in (0, len(path) - 1) else 0), 0), p + across * w / 2 + (0, 0.004 - (0.05 if i in (0, len(path) - 1) else 0), 0)] for i, p in enumerate(path)])
        for sz in (-1, 1):
            rail = [p + (0, -0.24, sz * (w / 2 - 0.06)) for p in path]
            c.path_beam(rail, 0.2, 0.32, TIMBER, 0.03, width_at=lambda t: (1.0, 0.4 + 0.6 * min(1.0, 8 * min(t, 1 - t))))
            wall = [(path[i], b.ground(path[i][0], z + sz * w / 2) - 0.1) for i in range(1, len(path) - 1)]
            for (p, lo), (q, lo2) in zip(wall[:-1], wall[1:]):
                if p[1] - lo > 0.5 or q[1] - lo2 > 0.5:
                    panel(c, [(p[0] * sz, lo), (q[0] * sz, lo2), (q[0] * sz, q[1] - 0.3), (p[0] * sz, p[1] - 0.3)], 'planks_striped', rotation(0.0 if sz > 0 else math.pi), (0, 0, z + sz * (w / 2 - 0.12)), shift=(0, 0))
            for i in range(3, len(path) - 3, 3):
                p = path[i]
                g = b.ground(p[0], z + sz * w / 2)
                c.log((p[0], g - 0.4, z + sz * (w / 2 + 0.02)), (p[0], p[1] - 0.2, z + sz * (w / 2 - 0.02)), 0.15, 0.14, TIMBER, 7)
        b.point('ramp', tuple(path[8]), -math.pi / 2)

    def bank(self):
        b, c = self.b, self.sand
        cx, cz = 170.5, 327.25
        r0, r1, high = 5.6, 11.6, 2.5
        na, nr = 36, 6
        a0, a1 = -math.pi / 2 - 0.25, math.pi / 2 + 0.25

        def lift(t, k):
            return high * t ** 1.7 * float(smoothstep(0, 0.2, k) * smoothstep(1, 0.8, k))

        def spot_(r, a, k, up=0.02):
            t = min(1.0, max(0.0, (r - r0) / (r1 - r0)))
            x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
            return np.array([x, max(b.ground(x, z), -0.1) + lift(t, k) + up, z])
        rows = [[spot_(r0 + (r1 - r0) * j / nr, a0 + (a1 - a0) * i / na, i / na) for j in range(nr + 1)] for i in range(na + 1)]
        wood = self.c
        n = 90
        cuts = (r0 + 0.5, r0 + 2.7, r0 + 4.6, r1)
        for i in range(n):
            k = (i + 0.5) / n
            a = a0 + (a1 - a0) * k
            if lift(1.0, k) < 0.05:
                continue
            for j in range(3):
                ra, rb = cuts[j], cuts[j + 1]
                w = (a1 - a0) / n * (ra + rb) / 2
                tone = PALE if j < 2 else (CLEAN if i // 3 % 2 else RED)
                slim(wood, spot_(ra, a, k, 0.03), spot_(rb, a, k, 0.03), (-math.sin(a), 0, math.cos(a)), w * 0.97, tone, 0.012, wood.rng.uniform(0, 0.28))
        g = np.array(rows)
        c.sheet(g - (0, 0.075, 0), TIMBER, flip=True, dark=np.full(g.shape[:2], 0.5))
        outer = []
        for i in range(na + 1):
            a = a0 + (a1 - a0) * i / na
            top = spot_(r1, a, i / na)
            col = [top]
            for q, f in ((0.55, 0.92), (1.7, 0.45), (3.2, 0.0)):
                x, z = cx + math.cos(a) * (r1 + q), cz + math.sin(a) * (r1 + q)
                gr = b.ground(x, z)
                bump = 0.16 * fractal(x, z, 1.4, 3, 3)
                col.append(np.array([x, gr - (0.12 if f == 0 else 0) + max(0, top[1] - gr) * f + bump * (f > 0), z]))
            outer.append(col)
        o = np.array(outer)
        laid(b, c, o, True)
        rim = [spot_(r1 + 0.1, a0 + (a1 - a0) * i / na, i / na) + (0, 0.12, 0) for i in range(3, na - 2)]
        wood.tube(rim, 0.17, 'bark', 7)
        for i in range(0, len(rim), 4):
            wood.lashing(rim[i], rim[min(i + 1, len(rim) - 1)] - rim[max(0, i - 1)], 0.34, 0.34, 3, 0.034)
        strip_solid(b, [row + [np.asarray(col[2])] for row, col in zip(rows, outer)])
        for a in (-0.95, -0.5, 0.0, 0.5, 0.95):
            x, z = cx + math.cos(a) * (r1 + 0.95), cz + math.sin(a) * (r1 + 0.95)
            with wood.at((x, spot_(r1, a, 0.5)[1] - 0.1, z), yaw=math.atan2(cx - x, cz - z)):
                wood.slab([(-1.0, 0.3), (1.0, 0.3), (1.0, 1.25), (-1.0, 1.25)], 0.08, CLEAN, 0.02)
                for q in (-0.5, 0.3):
                    wood.slab([(q - 0.26, 0.4), (q + 0.03, 0.4), (q + 0.4, 0.775), (q + 0.03, 1.15), (q - 0.26, 1.15), (q + 0.11, 0.775)], 0.03, 'paint_red', 0.0, None, (0, 0, 0.05), back=False)
                for s in (-0.7, 0.7):
                    wood.log((s, -0.9, -0.08), (s, 1.32, -0.08), 0.08, 0.07, TIMBER, 6)

    def kicker(self):
        b, c = self.b, self.c
        x, z = 163.5, LANE_B
        end = ramp(b, c, (x, b.ground(x, z) - 0.015, z), math.pi / 2, 6.6, 5.0, 1.35, 21, m=(RED, CLEAN, 3))
        b.point('ramp', tuple(end), math.pi / 2)

    def plinth(self, x0, x1, z0, z1, m=PALE, rim=CLEAN):
        b, c = self.b, self.c
        y = max(b.ground(x, z) for x in np.linspace(x0, x1, 5) for z in np.linspace(z0, z1, 5)) + 0.05
        n = max(2, round((z1 - z0) / 0.34))
        for i in range(n):
            z = z0 + (z1 - z0) * (i + 0.5) / n
            slim(c, (x0, y, z), (x1, y, z), (0, 0, 1), (z1 - z0) / n - 0.016, rim if i in (0, n - 1) else m, dark=c.rng.uniform(0, 0.24))
        for z in (z0, z1):
            c.beam((x0 - 0.06, y - 0.2, z), (x1 + 0.06, y - 0.2, z), 0.16, 0.36, TIMBER, 0.02)
        for x in (x0, x1):
            c.beam((x, y - 0.2, z0), (x, y - 0.2, z1), 0.16, 0.36, TIMBER, 0.02)
        b.collider('box', ((x0 + x1) / 2, y - 0.25, (z0 + z1) / 2), half=((x1 - x0) / 2, 0.25, (z1 - z0) / 2), surface='wood')
        return y

    def pyramid(self):
        b = self.b
        b.model('caixote', lambda c: crate(c, 1.0, PALE, TIMBER, 3), reach=300, seed=85)
        b.model('caixote_vermelho_g', lambda c: crate(c, 1.0, RED, CLEAN, 4), reach=300, seed=86)
        b.model('caixote_azul_g', lambda c: crate(c, 1.0, BLUE, CLEAN, 5), reach=300, seed=96)
        b.model('barril', lambda c: barrel(c, 0.42, 1.0, RED, IRON, 12, CLEAN), reach=300, seed=87)
        for n in ('caixote', 'caixote_vermelho_g', 'caixote_azul_g'):
            b.body(n, 24, 'wood', [{'shape': 'box', 'at': (0, 0.5, 0), 'half': (0.497, 0.4985, 0.497)}], friction=0.7, sink=0.45)
        b.body('barril', 26, 'wood', [{'shape': 'cylinder', 'at': (0, 0.5, 0), 'radius': 0.42, 'height': 0.997}], friction=0.6, sink=0.4)
        cx, cz = 143.6, LANE_B
        base = self.plinth(cx - 2.9, cx + 2.9, cz - 2.9, cz + 2.9)
        count = 0
        for level_ in range(4):
            n = 4 - level_
            for i in range(n):
                for j in range(n):
                    x, z = cx + (i - (n - 1) / 2) * 1.03, cz + (j - (n - 1) / 2) * 1.03
                    kind = ('caixote', 'caixote_vermelho_g', 'caixote', 'caixote_azul_g')[(i + 2 * j + level_) % 4]
                    b.loose(kind, (x, base + 0.004 + level_ * 1.0, z), b.rng.choice((0, math.pi / 2, math.pi)), 1.0, b.rng.uniform(0.9, 1.06))
                    count += 1
        for i, (dx, dz) in enumerate(((-2.42, -2.42), (-2.42, 2.42), (2.42, -2.42), (2.42, 2.42))):
            b.loose('barril', (cx + dx, base + 0.004, cz + dz), i, 1.0, b.rng.uniform(0.92, 1.05))
            count += 1
        b.loose('barril', (cx, base + 4.006, cz), 0.4, 1.0, 1.0)
        for i, (x, z) in enumerate(((126.4, 316.0), (127.4, 315.6), (126.8, 316.9), (159.6, 331.2), (160.5, 330.6))):
            b.loose('barril', on(b, x, z, 0.4), i, 1.0, b.rng.uniform(0.92, 1.05))
        log(f'piramide com {count + 1} pecas')

    def tyres(self):
        b = self.b
        b.model('pneu', lambda c: tyre(c, 0.46, 0.27, 'rubber', 14), reach=260, seed=88)
        b.model('pneu_branco', lambda c: tyre(c, 0.46, 0.27, 'paint_white', 14), reach=260, seed=89)
        b.model('pneu_vermelho', lambda c: tyre(c, 0.46, 0.27, 'paint_red', 14), reach=260, seed=90)
        for n in ('pneu', 'pneu_branco', 'pneu_vermelho'):
            b.body(n, 9, 'soft', [{'shape': 'cylinder', 'at': (0, 0.151, 0), 'radius': 0.45, 'height': 0.3}], friction=0.95, restitution=0.2, sink=0.5)
        x0, x1, z = 125.6, 137.4, 340.0
        base = self.plinth(x0, x1, z - 0.62, z + 0.62)
        for i in range(12):
            x = x0 + 0.62 + i * 0.96
            for k in range(3):
                kind = 'pneu' if (i + k) % 2 else ('pneu_branco', 'pneu_vermelho')[(i // 2) % 2]
                b.loose(kind, (x, base + 0.003 + k * 0.302, z), b.rng.uniform(0, 3))

    def balls(self):
        b = self.b
        arts = (('matte_white', 'paint_red', 'matte_white', 'paint_blue', 'matte_white', 'paint_yellow'), ('matte_white', 'matte_black') * 3)
        for i, mats in enumerate(arts):
            name = f'bolao_{i}'
            b.model(name, lambda c, m=mats: beach_ball(c, 1.2, m), reach=420, seed=89 + i)
            b.body(name, 6, 'ball', [{'shape': 'ball', 'at': (0, 1.2, 0), 'radius': 1.2}], friction=0.5, restitution=0.8, sink=0.05)
        for i, (x, z) in enumerate(((127.6, 329.4), (130.4, 327.0), (131.2, 330.2), (125.0, 311.6), (164.6, 324.4), (167.0, 328.6))):
            b.loose(f'bolao_{(i % 3 == 1) * 1}', level(b, x, z, 0.0), i * 1.1, (1.0, 0.94, 1.06, 1.0, 1.05, 0.95)[i])

    def dominoes(self):
        b, c = self.b, self.c
        arts = ('onda', 'noite', 'coral', 'sol', 'mar', 'cera')
        for art in arts:
            def make(q, art=art):
                surfboard(q, 2.85, 0.84, 0.13, art, 5, 0.42, 0.0, 'matte_white' if art == 'noite' else 'matte_black', None, False, y=0.08)
                q.block((0.86, 0.22, 0.34), TIMBER, 0.03, 0.0, (0, 0.11, 0))
            b.model(f'domino_{art}', make, reach=300, seed=91)
            b.body(f'domino_{art}', 18, 'wood', [{'shape': 'box', 'at': (0, 0.11, 0), 'half': (0.43, 0.11, 0.17)}, {'shape': 'box', 'at': (0, 1.5, 0), 'half': (0.37, 1.38, 0.06)}], friction=0.6, sink=0.2)
        knots = [(134.0, 325.0), (139.5, 328.0), (146.0, 328.2), (151.6, 325.6), (157.2, 325.4), (161.6, 328.4)]
        path = smooth([(x, 0, z) for x, z in knots], 0.2)
        run = np.concatenate([[0], np.cumsum([float(np.linalg.norm(path[i + 1] - path[i])) for i in range(len(path) - 1)])])
        at = lambda s: np.array([np.interp(s, run, [p[k] for p in path]) for k in range(3)])
        dirs = lambda s: unit(at(min(s + 0.2, run[-1])) - at(max(s - 0.2, 0)))
        high = lambda s: max(b.ground(*(at(s) + np.cross((0, 1, 0), dirs(s)) * u)[[0, 2]]) for u in (-0.75, 0, 0.75)) + 0.07
        s, i = -0.0, 0
        while s < run[-1] - 0.05:
            w = min(0.32, run[-1] - s)
            d = dirs(s + w / 2)
            side = np.cross((0, 1, 0), d)
            p = at(s + w / 2) + (0, high(s + w / 2), 0)
            slim(c, p - side * 0.8, p + side * 0.8, d, w - 0.016, (CLEAN, YELLOW)[i // 4 % 2], dark=c.rng.uniform(0, 0.22))
            s += w
            i += 1
        rows = []
        for s in np.linspace(0, run[-1], 26):
            side = np.cross((0, 1, 0), dirs(s))
            p = at(s) + (0, high(s) + 0.002, 0)
            rows.append([p - side * 1.15 - (0, 0.24, 0), p - side * 0.8, p + side * 0.8, p + side * 1.15 - (0, 0.24, 0)])
        strip_solid(b, rows)
        for q in (1, 2):
            c.tube([row[q] - (0, 0.05, 0) for row in rows], 0.07, ROPE, 5, skew=0.8)
        n = 24
        gap = (run[-1] - 0.8) / (n - 1)
        for i in range(n):
            s = 0.4 + i * gap
            d = dirs(s)
            p = at(s)
            b.loose(f'domino_{arts[i % 6]}', (p[0], high(s) + 0.008, p[2]), math.atan2(d[0], d[2]) + math.pi, 1.0, b.rng.uniform(0.94, 1.04), 'domino')
        log(f'dominos a cada {gap:.2f} m')

    def bags(self):
        b, c = self.b, self.c
        x, z = 128.8, LANE_B - 0.4
        g = min(b.ground(x, z - 4), b.ground(x, z + 4))
        h = 5.4
        for s in (-1, 1):
            for q in (-1, 1):
                c.log((x + q * 1.35, b.ground(x, z + s * 4.3) - 0.5, z + s * 4.5), (x - q * 0.22, g + h + 0.45, z + s * 4.15), 0.2, 0.14, TIMBER, 8, 2)
                low, tip = np.array([x + q * 1.35, b.ground(x, z + s * 4.3) - 0.5, z + s * 4.5]), np.array([x - q * 0.22, g + h + 0.45, z + s * 4.15])
                for t, m in ((0.3, CLEAN), (0.36, RED), (0.42, CLEAN)):
                    c.log(low + (tip - low) * t, low + (tip - low) * (t + 0.06), 0.215, 0.21, m, 8, lip=0)
            c.lashing((x, g + h, z + s * 4.17), (0, 1, 0.001), 0.52, 0.42, 6, 0.036, up=(0, 0, 1))
            b.collider('cylinder', (x, g + 1.4, z + s * 4.4), radius=0.7, height=2.8, surface='wood')
        c.log((x, g + h - 0.05, z - 5.2), (x, g + h - 0.05, z + 5.2), 0.21, 0.19, TIMBER, 9, 3)
        for s in (-1, 1):
            horn(c, (x, g + h - 0.05, z + s * 5.15), (0, 0.1, s), (0, 1, 0), 0.8, 0.28, 0.3, TIMBER, 400, 11)
        for i in range(3):
            c.lashing((x, g + h - 0.05, z - 2.4 + i * 2.4), (0, 0, 1), 0.4, 0.4, 4, 0.034)

        def sack(q):
            q.tube([(0, 0, 0), (0, -2.3, 0)], 0.05, ROPE, 5, skew=0.8)
            for y0, y1, r0, r1, m in ((-4.35, -4.28, 0.0, 0.4, 'canvas'), (-4.28, -3.86, 0.4, 0.62, 'canvas'), (-3.86, -3.5, 0.62, 0.62, 'cloth_red'), (-3.5, -3.14, 0.62, 0.55, 'canvas'), (-3.14, -2.86, 0.55, 0.44, 'cloth_red'), (-2.86, -2.52, 0.44, 0.15, 'canvas')):
                q.lathe([(r0, y0), ((r0 + r1) / 2 + 0.02, (y0 + y1) / 2), (r1, y1)], m, 12)
            q.lathe([(0.15, -2.52), (0.26, -2.34), (0.12, -2.3)], 'canvas', 10)
            q.lashing((0, -2.52, 0), (0, 1, 0.001), 0.3, 0.3, 4, 0.03, up=(0, 0, 1))
        b.model('saco_areia', sack, reach=260, seed=93)
        for i in range(3):
            b.mover(f'saco {i}', ['saco_areia'], 'swing', at=(x, g + h - 0.1, z - 2.4 + i * 2.4), yaw=0, angle=0.62, period=3.4 + i * 0.25, axis='x', phase=i * 0.31, solid=[{'shape': 'ball', 'at': (0, -3.65, 0), 'radius': 0.58}])

    def logs(self):
        b, c = self.b, self.c
        b.model('tora', lambda q: q.log((-2.1, 0, 0), (2.1, 0, 0), 0.34, 0.32, 'bark', 11, 3, 0.03, cap_m='wood_plain'), reach=300, seed=94)
        b.body('tora', 70, 'wood', [{'shape': 'box', 'at': (0, 0, 0), 'half': (2.08, 0.23, 0.23)}, *[{'shape': 'ball', 'at': (x, 0, 0), 'radius': 0.33} for x in (-1.75, -0.6, 0.6, 1.75)]], friction=0.7, sink=0.55)
        x, z = 147.8, 309.2
        g = b.ground(x, z)
        for s in (-1, 1):
            c.beam((x + s * 1.5, b.ground(x, z - 1.8) + 0.05, z - 1.8), (x + s * 1.5, b.ground(x, z + 1.6) + 0.02, z + 1.6), 0.24, 0.3, TIMBER, 0.03)
            c.log((x + s * 1.5, g - 0.5, z + 1.15), (x + s * 1.5, g + 0.72, z + 1.05), 0.11, 0.1, CLEAN, 7)
            c.log((x + s * 1.5, g - 0.3, z - 1.75), (x + s * 1.5, g + 1.5, z - 1.65), 0.11, 0.1, TIMBER, 7)
        y = lambda q: b.ground(x, q) + 0.24
        rows = [(z + 0.55, 0), (z - 0.14, 0), (z - 0.83, 0), (z + 0.2, 1), (z - 0.48, 1), (z - 0.14, 2)]
        for q, k in rows:
            b.loose('tora', (x + b.rng.uniform(-0.1, 0.1), y(q) + 0.33 + k * 0.59, q), b.rng.choice((0, math.pi)))
        bumps = []
        for i in range(6):
            zz = 326.0 + i * 1.25
            g0, g1 = b.ground(120.0, zz), b.ground(124.6, zz)
            c.log((119.8, g0 - 0.12, zz), (124.8, g1 - 0.12, zz + 0.1), 0.2, 0.18, 'bark' if i % 2 else CLEAN, 9, 3, 0.05, cap_m='wood_plain')
            for dz, dy in ((-0.24, -0.1), (-0.1, 0.045), (0.0, 0.075), (0.1, 0.045), (0.24, -0.1)):
                bumps.append([(119.9, b.ground(119.9, zz + dz) + dy, zz + dz), (124.7, b.ground(124.7, zz + dz) + dy, zz + dz)])
        strip_solid(b, bumps)

    def buoys(self):
        b = self.b
        for name, one, two in (('boia_pista_a', 'paint_red', 'paint_white'), ('boia_pista_b', 'paint_yellow', 'matte_black')):
            def make(c, one=one, two=two):
                c.lathe([(0.26, 0.0), (0.36, 0.06), (0.4, 0.2)], one, 10)
                c.lathe([(0.4, 0.2), (0.39, 0.36)], two, 10)
                c.lathe([(0.39, 0.36), (0.3, 0.54), (0.13, 0.66), (0.09, 0.74)], one, 10)
                c.tube(arc((0, 0.83, 0), 0.1, -math.pi / 2, TAU - math.pi / 2, 8)[:-1], 0.032, two, 5, closed=True)
            b.model(name, make, reach=260, seed=97)
            b.body(name, 7, 'plastic', [{'shape': 'cylinder', 'at': (0, 0.05, 0), 'radius': 0.34, 'height': 0.1}, {'shape': 'ball', 'at': (0, 0.32, 0), 'radius': 0.36}], friction=0.7, restitution=0.35, sink=0.1)
        marks = [(x, 315.9) for x in np.arange(124.6, 161, 4.0)] + [(x, 323.1) for x in (124.6, 128.4, 132.2, 155.4, 159.4)]
        marks += [(x, 331.7) for x in (136.4, 149.4, 153.4, 157.4)] + [(x, 338.7) for x in (141.0, 145.0, 149.4, 153.4, 157.4, 161.4)]
        marks += [(170.5 + math.cos(a) * 4.7, 327.25 + math.sin(a) * 4.7) for a in np.linspace(-1.35, 1.35, 6)]
        for i, (x, z) in enumerate(marks):
            b.loose('boia_pista_a' if i % 2 else 'boia_pista_b', on(b, float(x), float(z), 0.3), b.rng.uniform(0, 3), b.rng.uniform(0.95, 1.12), 1.0)

    def crowd(self, lip):
        b, c = self.b, self.c
        last = self.top[0]
        for i, x in enumerate((129.4, 137.0, 144.6, 152.2, 159.0)):
            tip = totem(b, c, x, 314.4 - 0.5 * math.sin(i * 1.4), 4.4, 0.27, (BLUE, RED, YELLOW)[i % 3])
            hang(b, 'bandeirolas', tuple(last), tuple(tip - (0, 0.25, 0)), 8)
            last = tip - (0, 0.25, 0)
            if i in (1, 3):
                b.point('flag', tuple(tip + (0, 0.35, 0)), 0.4, width=1.7, height=0.95, color='#e2a92b' if i == 1 else '#c9281f', style='flag')
        for x in (135.4, 141.2, 148.8):
            b.loose('banco', on(b, x, 312.6, 0.5), 0.0, 1.0, b.rng.uniform(0.92, 1.06))
            b.spot(level(b, x - 0.5, 312.6), math.pi, 'sit', 0.5)
        for x, z, turn, pose in ((126.5, 313.6, 2.7, 'cheer'), (139.4, 313.0, math.pi, 'photo'), (143.6, 313.4, math.pi + 0.2, 'clap'), (151.6, 313.2, math.pi, 'cheer'), (144.9, 313.8, math.pi - 0.2, 'wave')):
            b.spot(level(b, x, z), turn, pose)
        for i, (x, z) in enumerate(((124.8, 324.8), (138.6, 331.6), (156.5, 312.6))):
            g = b.ground(x, z)
            with c.at((x, g, z), yaw=(0.3, 1.5, -1.4)[i]):
                c.log((0, -0.4, 0), (0, 1.9, 0), 0.085, 0.07, TIMBER, 7)
                for y, k in ((1.55, 1), (1.12, -1)):
                    c.slab([(-0.55 * k, -0.15), (0.42 * k, -0.17), (0.68 * k, 0.0), (0.42 * k, 0.17), (-0.55 * k, 0.15), (-0.45 * k, 0.0)], 0.06, YELLOW if k > 0 else CLEAN, 0.012, rotation(0, 0, 0.05 * k), (0, y, 0.09))
        z, y = lip
        b.point('spark', (BRIDGE_X, y + 0.9, z + 6.0))
        b.point('perch', (BRIDGE_X + 3.1, DECK_Y + 6.3, 292.2), 0)


def build(b):
    p = Park(b)
    y = p.bridge()
    lip = p.landing(y)
    p.gate()
    p.table()
    p.bank()
    p.kicker()
    p.pyramid()
    p.tyres()
    p.balls()
    p.dominoes()
    p.bags()
    p.logs()
    p.buoys()
    p.crowd(lip)
