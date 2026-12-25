from praia_sport import *

LANE_A, LANE_B = 319.5, 335.0
GATE_X = 121.5


def portal(c, at, yaw, width, height, w=0.56, lift=0.5, curl_=1.0, roofed=False, seed=0):
    with c.at(at, yaw=yaw):
        tops = []
        for s in (-1, 1):
            lean = s * 0.05
            with c.at((s * (width / 2 + w * 0.7), 0, 0), roll=lean):
                carve(c, (0, 0, 0), [(-0.6, w * 1.12), (0.9, w * 1.08), (0.95, w * 0.9), (1.1, w * 0.9), (1.15, w * 1.04), (height * 0.62, w * 0.94), (height * 0.62 + 0.05, w * 0.78), (height * 0.62 + 0.2, w * 0.78), (height * 0.62 + 0.25, w * 0.98), (height + 0.6, w * 0.84)] + head(w * 0.84, height + 0.6, 'knob')[1:], TIMBER)
                for q in (0.45, height * 0.45):
                    c.lashing((0, q, 0), (0, 1, 0.001), w * 1.1, w * 1.1, 5, 0.034, up=(0, 0, 1))
                for f in (-1, 1):
                    spiral(c, (0, height * 0.38, f * w * 0.49), np.stack([(f, 0, 0), (0, 1, 0), (0, 0, f)], 1).astype(float), w * 0.8, 0.07, PALE, 1.4, s * f > 0, 16, 0.24)
                tops.append(np.array(c.world((0, height, 0))))
            for i in range(5):
                a = TAU * i / 5 + s
                c.block((w * 1.1, w * 1.1, w * 0.85), MOSS if i % 3 else ROCK, 0.09, 0.05, (s * (width / 2 + w * 0.7) + math.cos(a) * w * 0.85, 0.1, math.sin(a) * w * 0.85), rotation(-a + math.pi / 2, 0.12), bottom=False)
        l = width / 2 + w * 2.1
        for h, k in ((height - 0.25, 0.85), (height + 0.55, 1.0)):
            path = [(x * k, h + lift * (abs(x) / l) ** 2.2, 0) for x in np.linspace(-l, l, 11)]
            c.path_beam(path, w * 0.66, w * 0.72, TIMBER, 0.05, width_at=lambda t: 0.8 + 0.3 * math.sin(math.pi * t))
            if h > height:
                for s in (-1, 1):
                    horn(c, path[-1 if s > 0 else 0], (s, 0.35, 0), (0, 1, 0), curl_, w * 0.56, w * 0.54, TIMBER, 420, 16)
    return tops


class Park:
    def __init__(self, b):
        self.b = b
        self.c = b.clay('parque', 81)
        self.stone = b.clay('parque pedra', 82)

    def rock(self, x, z, r, squash=(1, 0.8, 1), sink=0.35, sub=2, rough=0.3, flat=0.0, top=None):
        y = self.b.ground(x, z)
        if top is not None:
            squash = (squash[0], max(0.3, (top - y) / r / (1 + sink * 0.4)), squash[2])
        self.stone.boulder(r, 'cliff', sub, squash, rough, (x, y + r * squash[1] * (1 - sink) * 0.9 - r * squash[1] * sink * 0.2, z), flat=flat)

    def bridge(self):
        b, c, x = self.b, self.c, BRIDGE_X
        y0, y1 = DECK_Y, 4.8
        z0, z1, z2 = START, 293.8, 324.4
        half = 2.35
        deck(c, z0, z1, half + 0.2, y0, x, 5)
        for s in (-1.9, 0, 1.9):
            c.beam((x + s, y0 - 0.26, z0 + 2), (x + s, y0 - 0.26, z1 + 0.2), 0.24, 0.34, TIMBER, 0.03)
        b.collider('box', (x, y0 - 0.2, (z0 + z1) / 2), half=(half + 0.2, 0.2, (z1 - z0) / 2), surface='wood')
        for s in (-1, 1):
            for z, h in ((288.6, 1.15), (290.8, 1.55), (293.0, 1.75)):
                self.rock(x + s * (half + 1.5 + 0.35 * (z - 288)), z, h * 1.25, (1.0, 1, 1.05), 0.3, 2, 0.34, 0.5, y0 + 0.35 + 0.5 * math.sin(z))
        for i in range(5):
            self.rock(x - 2.6 + i * 1.3, z1 + 0.35 + 0.3 * math.sin(i * 2), 1.25, (1, 1, 0.8), 0.3, 2, 0.32, 0.6, y0 - 0.55)
        portal(c, (x, y0 - 0.4, 292.2), 0.0, 2 * half + 0.7, 5.4, 0.6, 0.55, 1.1)
        portal(c, (x, y1 - 0.4, 326.2), 0.0, 2 * half + 0.7, 5.6, 0.6, 0.55, 1.1)
        for z, y in ((292.2, y0), (326.2, y1)):
            for s in (-1, 1):
                b.collider('cylinder', (x + s * (half + 0.78), y + 1.4, z), radius=0.36, height=3.6, surface='wood')
        n = 6
        sagging = 0.85
        level_ = lambda z: y0 + (y1 - y0) * (z - z1) / (z2 - z1) - sagging * 4 * ((z - z1) / (z2 - z1)) * (1 - (z - z1) / (z2 - z1))
        z = z1
        r = c.rng
        while z < z2 - 0.05:
            w = min(r.uniform(0.24, 0.34), z2 - z)
            m = z + w / 2
            y = level_(m)
            d = (0, (level_(m + 0.1) - level_(m - 0.1)) / 0.2, 1)
            e = [r.uniform(-0.05, 0.14) for _ in range(2)]
            plank(c, (x - half - e[0], y + 0.005, m), (x + half + e[1], y + 0.005, m), d, w - r.uniform(0.03, 0.06), PALE, 0.09, 0.014, dark=r.uniform(0, 0.36))
            z += w
        for i in range(n):
            za, zb = z1 + (z2 - z1) * i / n, z1 + (z2 - z1) * (i + 1) / n
            ya, yb = level_(za), level_(zb)
            l = math.hypot(zb - za, yb - ya)
            b.collider('box', (x, (ya + yb) / 2 - 0.15, (za + zb) / 2), half=(half, 0.15, l / 2 + 0.04), yaw=math.pi, pitch=math.atan2(yb - ya, zb - za), surface='wood')
        for s in (-1, 1):
            low = [np.array([x + s * (half - 0.05), level_(q) - 0.12, q]) for q in np.linspace(z1, z2, 15)]
            c.rope(low, 0.075, ROPE, 3, step=0.2)
            a, d = np.array([x + s * (half + 0.62), y0 + 4.7, 292.2]), np.array([x + s * (half + 0.62), y1 + 4.9, 326.2])
            main = []
            for t in np.linspace(0, 1, 23):
                p = a + (d - a) * t
                p[1] -= 3.75 * 4 * t * (1 - t)
                main.append(p)
            c.rope(main, 0.095, ROPE, 3, step=0.24)
            for i in range(1, 22):
                p = main[i]
                q = np.array([x + s * half, level_(min(z2, max(z1, p[2]))) + 0.02, p[2]])
                c.tube([p, q], 0.03, ROPE, 5, skew=0.7)
            hand = [np.array([x + s * (half + 0.02), level_(q) + 0.98, q]) for q in np.linspace(z1, z2, 15)]
            c.tube(hand, 0.04, ROPE, 6, skew=0.7)
            for i in range(len(hand) - 1):
                p, q = hand[i], low[i + 1]
                c.tube([p, q], 0.02, ROPE, 4)
                c.tube([hand[i + 1], low[i]], 0.02, ROPE, 4)
            anchor = np.array([x + s * (half + 1.6), y0 + 0.2, 286.9])
            c.rope([a, a + (anchor - a) * 0.5 - (0, 0.25, 0), anchor], 0.09, ROPE, 3, step=0.24)
            c.block((0.7, 0.8, 0.7), MOSS, 0.1, 0.05, tuple(anchor), bottom=False)
            b.collider('box', (x + s * (half + 0.12), (y0 + y1) / 2 + 0.05, (z1 + z2) / 2), half=(0.07, 0.95, (z2 - z1) / 2), yaw=0, surface='wood')
            hang(b, 'varal_9', (x + s * (half + 0.62), y0 + 5.2, 292.2), (x + s * (half + 0.62), y0 + 3.0, 300.8), 9)
        self.b.point('flag', (x - half - 0.8, y0 + 6.9, 292.2), 0.4, width=1.9, height=1.05, color='#141414', style='flag', emblem='dot')
        self.b.point('flag', (x + half + 0.8, y0 + 6.9, 292.2), 0.4, width=1.9, height=1.05, color='#e8e4da', style='flag')
        return y1

    def landing(self, y):
        b, c, x = self.b, self.c, BRIDGE_X
        z0, z1, half = 324.4, 331.6, 3.1
        deck(c, z0, z1, half, y, x, 6)
        b.collider('box', (x, y - 0.2, (z0 + z1) / 2), half=(half, 0.2, (z1 - z0) / 2), surface='wood')
        for s in (-2.7, 0, 2.7):
            c.beam((x + s, y - 0.27, z0), (x + s, y - 0.27, z1), 0.24, 0.36, TIMBER, 0.03)
        for sx in (-1, 1):
            for z in (z0 + 0.5, z1 - 0.5):
                g = b.ground(x + sx * 2.8, z)
                c.log((x + sx * 3.1, g - 0.6, z), (x + sx * 2.8, y - 0.35, z), 0.26, 0.22, TIMBER, 9, 2)
                b.collider('cylinder', (x + sx * 2.95, (g + y) / 2, z), radius=0.3, height=y - g, surface='wood')
            g = b.ground(x + sx * 2.8, z0)
            c.beam((x + sx * 3.0, g + 0.4, z0 + 0.5), (x + sx * 2.85, y - 0.6, z1 - 0.5), 0.14, 0.24, TIMBER, 0.025)
            c.beam((x + sx * 3.0, g + 0.4, z1 - 0.5), (x + sx * 2.85, y - 0.6, z0 + 0.5), 0.14, 0.24, TIMBER, 0.025)
            self.rock(x + sx * 4.6, z0 + 3.0, 2.3, (0.8, 1, 1.15), 0.3, 3, 0.36, 0.4, y - 0.5)
            self.rock(x + sx * 4.2, z1 - 0.6, 1.7, (0.9, 1, 1.0), 0.3, 2, 0.34, 0.4, y - 1.5)
            b.collider('box', (x + sx * 4.6, (b.ground(x + sx * 4.6, z0 + 3) + y) / 2 - 0.2, z0 + 3.4), half=(1.3, (y - 1) / 2 + 0.4, 2.6), surface='stone')
            for k in range(4):
                z = z0 + 0.35 + k * (z1 - z0 - 0.7) / 3
                b.place('guarda', (x + sx * (half - 0.12), y, z), 0, 1.0)
                if k:
                    zz = z0 + 0.35 + (k - 1) * (z1 - z0 - 0.7) / 3
                    c.tube(sag((x + sx * (half - 0.12), y + 0.92, zz), (x + sx * (half - 0.12), y + 0.92, z), 0.12, 5), 0.034, ROPE, 5, skew=0.8)
            b.collider('box', (x + sx * (half - 0.05), y + 0.5, (z0 + z1) / 2 + 1), half=(0.08, 0.55, (z1 - z0) / 2 - 1), surface='wood')
        knots = [(0, y), (3, y - 0.42), (6, y - 1.5), (9, y - 2.5), (11.4, y - 2.88), (13.4, y - 2.7), (15.0, y - 2.3)]
        path = smooth([(0, h, a) for a, h in knots], 0.25)
        run = np.concatenate([[0], np.cumsum([float(np.linalg.norm(path[i + 1] - path[i])) for i in range(len(path) - 1)])])
        at = lambda s: np.array([np.interp(s, run, [p[k] for p in path]) for k in range(3)])
        s = 0.0
        r = c.rng
        wide = 2.6
        while s < run[-1] - 0.05:
            w = min(r.uniform(0.22, 0.32), run[-1] - s)
            p, d = at(s + w / 2), at(min(s + w / 2 + 0.1, run[-1])) - at(max(0, s + w / 2 - 0.1))
            e = [r.uniform(-0.04, 0.12) for _ in range(2)]
            plank(c, (x - wide - e[0], p[1] + 0.008, z1 + p[2]), (x + wide + e[1], p[1] + 0.008, z1 + p[2]), d, w - 0.018, PALE, 0.09, 0.014, dark=r.uniform(0, 0.32))
            s += w
        for sx in (-1, 1):
            rail = [np.array([x + sx * (wide - 0.1), at(q)[1] - 0.26, z1 + at(q)[2]]) for q in np.linspace(0, run[-1], 14)]
            rail.append(rail[-1] + unit(rail[-1] - rail[-2]) * 0.5)
            c.path_beam(rail, 0.24, 0.42, TIMBER, 0.04)
            horn(c, rail[-1], unit(rail[-1] - rail[-2]), (0, 1, 0), 0.9, 0.24, 0.3, TIMBER, 400, 15)
            for q in (0.22, 0.42, 0.62, 0.8, 0.97):
                p = at(run[-1] * q)
                g = b.ground(x, z1 + p[2])
                c.log((x + sx * (wide + 0.12), g - 0.6, z1 + p[2]), (x + sx * (wide - 0.12), p[1] - 0.3, z1 + p[2]), 0.17, 0.15, TIMBER, 8)
                if sx > 0:
                    if p[1] - g > 1.2:
                        c.beam((x - wide, g + 0.3, z1 + p[2]), (x + wide, p[1] - 0.5, z1 + p[2]), 0.1, 0.18, TIMBER, 0.02)
                    c.beam((x - wide - 0.2, p[1] - 0.52, z1 + p[2]), (x + wide + 0.2, p[1] - 0.52, z1 + p[2]), 0.22, 0.24, TIMBER, 0.03)
        cuts = np.linspace(0, run[-1], 8)
        for q0, q1 in zip(cuts[:-1], cuts[1:]):
            p, q = at(q0), at(q1)
            l = float(np.linalg.norm(q - p))
            pitch = math.atan2(q[1] - p[1], q[2] - p[2])
            mid = (p + q) / 2
            n_ = np.array([0, math.cos(pitch), -math.sin(pitch)])
            m = np.array([x, mid[1] + 0.01, z1 + mid[2]]) - n_ * 0.12
            b.collider('box', tuple(m), half=(wide, 0.12, l / 2 + 0.05), yaw=math.pi, pitch=pitch, surface='wood')
        b.point('ramp', (x, at(run[-1])[1], z1 + 15.0), math.pi)
        return z1 + 15.0, at(run[-1])[1]

    def gate(self):
        b, c = self.b, self.c
        g = min(b.ground(GATE_X, LANE_A - 4), b.ground(GATE_X, LANE_A + 4))
        portal(c, (GATE_X, g, LANE_A), math.pi / 2, 7.6, 4.8, 0.6, 0.6, 1.15)
        for s in (-1, 1):
            b.collider('cylinder', (GATE_X, g + 2.2, LANE_A + s * 4.22), radius=0.42, height=4.4, surface='wood')
            b.point('flag', (GATE_X, g + 6.0, LANE_A + s * 4.35), 0.3, width=2.0, height=1.15, color='#c9281f' if s > 0 else '#e8e4da', style='flag')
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
        with c.at((GATE_X, g + 5.05, LANE_A)):
            c.slab([(-1.9, -0.36), (1.9, -0.36), (2.1, 0), (1.9, 0.36), (-1.9, 0.36), (-2.1, 0)], 0.12, 'planks_white', 0.02, rotation(math.pi / 2))
        for yaw, s in ((math.pi / 2, -1), (-math.pi / 2, 1)):
            b.text('ADVENTURE||AVENTURA', (GATE_X + s * 0.075, g + 5.05, LANE_A), yaw, 0.52, '#141414', width=3.5)

    def table(self):
        b, c = self.b, self.c
        x0, up, flat, down, w, h = 130.5, 6.8, 7.0, 9.0, 5.2, 1.3
        z = LANE_A
        ground = lambda x: b.ground(x, z)
        prof = []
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
            prof.append((x, base + h * k + 0.012))
        path = [np.array([x, y, z]) for x, y in prof]
        run = np.concatenate([[0], np.cumsum([float(np.linalg.norm(path[i + 1] - path[i])) for i in range(len(path) - 1)])])
        at = lambda s: np.array([np.interp(s, run, [p[k] for p in path]) for k in range(3)])
        s = 0.0
        r = c.rng
        while s < run[-1] - 0.05:
            k = min(r.uniform(0.22, 0.32), run[-1] - s)
            p, d = at(s + k / 2), at(min(s + k / 2 + 0.1, run[-1])) - at(max(0, s + k / 2 - 0.1))
            e = [r.uniform(-0.04, 0.12) for _ in range(2)]
            plank(c, (p[0], p[1], z - w / 2 - e[0]), (p[0], p[1], z + w / 2 + e[1]), d, k - 0.018, PALE, 0.09, 0.014, dark=r.uniform(0, 0.32))
            s += k
        for sz in (-1, 1):
            rail = [np.array([p[0], p[1] - 0.24, z + sz * (w / 2 - 0.06)]) for p in path]
            c.path_beam(rail, 0.2, 0.32, TIMBER, 0.03, width_at=lambda t: (1.0, 0.4 + 0.6 * min(1.0, 8 * min(t, 1 - t))))
            for i in range(2, len(path) - 2, 2):
                p = path[i]
                g = b.ground(p[0], z + sz * w / 2)
                if p[1] - g > 0.35:
                    c.log((p[0], g - 0.4, z + sz * (w / 2 - 0.02)), (p[0], p[1] - 0.2, z + sz * (w / 2 - 0.06)), 0.13, 0.12, TIMBER, 7)
            for i in range(3, len(path) - 5, 2):
                p, q = path[i], path[i + 2]
                ga = b.ground(p[0], z + sz * w / 2)
                c.beam((p[0], ga + 0.12, z + sz * (w / 2 + 0.06)), (q[0], q[1] - 0.32, z + sz * (w / 2 + 0.06)), 0.07, 0.15, TIMBER, 0.012)
        cuts = [0, 4, 6, 8, 11, 13, 15, 17, 19]
        for i, j in zip(cuts[:-1], cuts[1:]):
            p, q = path[i], path[j]
            l = float(np.linalg.norm(q - p))
            pitch = math.atan2(q[1] - p[1], q[0] - p[0])
            n_ = np.array([-math.sin(pitch), math.cos(pitch), 0])
            b.collider('box', tuple((p + q) / 2 - n_ * 0.15), half=(w / 2, 0.15, l / 2 + 0.04), yaw=-math.pi / 2, pitch=pitch, surface='wood')
        b.point('ramp', tuple(path[8]), -math.pi / 2)

    def bank(self):
        b, c = self.b, self.stone
        cx, cz = 170.5, 327.25
        r0, r1, high = 5.6, 11.6, 2.3
        na, nr = 40, 9
        a0, a1 = -math.pi / 2 - 0.25, math.pi / 2 + 0.25
        rows, tris = [], []

        def lift(t, k):
            fade = float(smoothstep(0, 0.2, k) * smoothstep(1, 0.8, k))
            return high * t ** 1.7 * fade

        def spot_(r, a, k):
            t = min(1.0, max(0.0, (r - r0) / (r1 - r0)))
            x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
            return (x, max(b.ground(x, z), -0.1) + lift(t, k) + 0.015, z)
        for i in range(na + 1):
            k = i / na
            a = a0 + (a1 - a0) * k
            row = [spot_(r0 + (r1 - r0) * j / nr, a, k) for j in range(nr + 1)]
            rows.append(row)
        g = np.array(rows)
        wood = self.c
        for i in range(na * 3):
            k0, k1 = i / (na * 3), (i + 1) / (na * 3)
            a = a0 + (a1 - a0) * (k0 + k1) / 2
            k = (k0 + k1) / 2
            if lift(1.0, k) < 0.05:
                continue
            for j in range(3):
                ra, rb = r0 + 0.6 + (r1 - r0 - 0.6) * j / 3, r0 + 0.6 + (r1 - r0 - 0.6) * (j + 1) / 3
                p, q = np.array(spot_(ra, a, k)), np.array(spot_(rb, a, k))
                w = (a1 - a0) / (na * 3) * (ra + rb) / 2
                plank(wood, p + (0, 0.012, 0), q + (0, 0.012, 0), (-math.sin(a), 0, math.cos(a)), w * 1.04, PALE, 0.07, 0.01, dark=wood.rng.uniform(0, 0.34))
        c.sheet(g - (0, 0.07, 0), 'sand_dry', flip=True)
        outer = []
        for i in range(na + 1):
            k = i / na
            a = a0 + (a1 - a0) * k
            top = np.array(spot_(r1, a, k))
            col = [top + (0, 0.02, 0)]
            for q, f in ((0.55, 0.92), (1.6, 0.45), (3.0, 0.0)):
                x, z = cx + math.cos(a) * (r1 + q), cz + math.sin(a) * (r1 + q)
                gr = b.ground(x, z)
                bump = 0.16 * fractal(x, z, 1.4, 3, 3)
                col.append(np.array([x, gr - (0.12 if f == 0 else 0) + max(0, top[1] - gr) * f + bump * (f > 0), z]))
            outer.append(col)
        c.sheet(np.array(outer), 'sand_dry', flip=True)
        rim = [np.array(spot_(r1 + 0.1, a0 + (a1 - a0) * i / na, i / na)) + (0, 0.1, 0) for i in range(3, na - 2)]
        wood.tube(rim, 0.15, 'bark', 7)
        for i in range(0, len(rim), 4):
            wood.lashing(rim[i], rim[min(i + 1, len(rim) - 1)] - rim[max(0, i - 1)], 0.3, 0.3, 3, 0.03)
        verts = [p for row in rows for p in row]
        faces = []
        for i in range(na):
            for j in range(nr):
                a = i * (nr + 1) + j
                faces += [a, a + nr + 2, a + 1, a, a + nr + 1, a + nr + 2]
        base = len(verts)
        for i in range(na + 1):
            verts.append(tuple(outer[i][2]))
        for i in range(na):
            p, q = i * (nr + 1) + nr, (i + 1) * (nr + 1) + nr
            faces += [p, base + i + 1, base + i, p, q, base + i + 1]
        b.data['colliders'].append({'shape': 'mesh', 'points': rounded(np.array(verts).ravel()), 'indices': faces, 'surface': 'wood'})
        for i, a in enumerate((-0.95, -0.5, 0.0, 0.5, 0.95)):
            x, z = cx + math.cos(a) * (r1 + 0.95), cz + math.sin(a) * (r1 + 0.95)
            y = spot_(r1, a, 0.5)[1]
            yaw = math.atan2(cx - x, cz - z)
            with self.c.at((x, y - 0.1, z), yaw=yaw):
                self.c.slab([(-0.85, 0.35), (0.85, 0.35), (0.85, 1.15), (-0.85, 1.15)], 0.08, 'planks_white', 0.02)
                for q in (-0.42, 0.32):
                    self.c.slab([(q - 0.22, 0.42), (q + 0.02, 0.42), (q + 0.34, 0.75), (q + 0.02, 1.08), (q - 0.22, 1.08), (q + 0.1, 0.75)], 0.03, 'matte_black', 0.004, None, (0, 0, 0.05))
                for s in (-0.6, 0.6):
                    self.c.log((s, -0.9, -0.08), (s, 1.22, -0.08), 0.07, 0.06, TIMBER, 6)
            del i

    def kicker(self):
        b, c = self.b, self.c
        x, z = 163.5, LANE_B
        end = ramp(b, c, (x, b.ground(x, z) - 0.015, z), math.pi / 2, 6.6, 5.0, 1.35, 21)
        b.point('ramp', tuple(end), math.pi / 2)

    def pyramid(self):
        b = self.b
        b.model('caixote', lambda c: crate(c, 1.0, PALE, TIMBER, 3), reach=300, seed=85)
        b.model('caixote_vermelho_g', lambda c: crate(c, 1.0, 'planks_red', TIMBER, 4), reach=300, seed=86)
        b.model('barril', lambda c: barrel(c, 0.42, 1.0), reach=300, seed=87)
        for n in ('caixote', 'caixote_vermelho_g'):
            b.body(n, 24, 'wood', [{'shape': 'box', 'at': (0, 0.5, 0), 'half': (0.495, 0.495, 0.495)}], friction=0.6, sink=0.45)
        b.body('barril', 26, 'wood', [{'shape': 'cylinder', 'at': (0, 0.5, 0), 'radius': 0.41, 'height': 0.99}], friction=0.5, sink=0.4)
        cx, cz = 143.6, LANE_B
        count = 0
        base = max(b.ground(cx + dx, cz + dz) for dx in (-2, 0, 2) for dz in (-2, 0, 2))
        for level_ in range(4):
            n = 4 - level_
            for i in range(n):
                for j in range(n):
                    x, z = cx + (i - (n - 1) / 2) * 1.04, cz + (j - (n - 1) / 2) * 1.04
                    y = b.ground(x, z) + 0.01 if level_ == 0 else base + level_ * 1.0 + 0.012 * level_
                    if level_ == 0:
                        y = max(y, base - 0.03)
                    red = (i + j + level_) % 4 == 0
                    b.loose('caixote_vermelho_g' if red else 'caixote', (x, y, z), b.rng.choice((0, math.pi / 2, math.pi)) + b.rng.uniform(-0.03, 0.03), 1.0, b.rng.uniform(0.88, 1.08))
                    count += 1
        for i, (dx, dz) in enumerate(((-3.1, -1.6), (-3.2, 1.2), (3.2, -1.5), (3.1, 1.7), (-0.8, 3.0), (0.9, -3.1))):
            x, z = cx + dx, cz + dz
            b.loose('barril', (x, b.ground(x, z) + 0.01, z), i, 1.0, b.rng.uniform(0.9, 1.05))
            count += 1
        log(f'piramide com {count} pecas')

    def tyres(self):
        b = self.b
        b.model('pneu', lambda c: tyre(c, 0.46, 0.27, 'rubber', 16), reach=260, seed=88)
        b.body('pneu', 9, 'soft', [{'shape': 'cylinder', 'at': (0, 0.15, 0), 'radius': 0.45, 'height': 0.29}], friction=0.9, restitution=0.35, sink=0.5)
        for i in range(12):
            x = 126.2 + i * 0.96
            z = 340.2 + 0.7 * math.sin(i * 0.28)
            g = b.ground(x, z)
            for k in range(3):
                b.loose('pneu', (x + b.rng.uniform(-0.03, 0.03), g + 0.01 + k * 0.303, z + b.rng.uniform(-0.03, 0.03)), b.rng.uniform(0, 3))

    def balls(self):
        b = self.b
        arts = (('matte_white', 'paint_red', 'matte_white', 'paint_blue', 'matte_white', 'paint_yellow'), ('matte_white', 'matte_black') * 3)
        for i, mats in enumerate(arts):
            name = f'bolao_{i}'
            b.model(name, lambda c, m=mats: beach_ball(c, 1.2, m), reach=420, seed=89 + i)
            b.body(name, 6, 'ball', [{'shape': 'ball', 'at': (0, 1.2, 0), 'radius': 1.2}], friction=0.5, restitution=0.8, sink=0.05)
        for i, (x, z) in enumerate(((127.6, 329.6), (130.9, 327.3), (131.6, 330.7), (124.2, 312.4), (163.8, 326.6), (166.6, 329.0))):
            b.loose(f'bolao_{(i % 3 == 1) * 1}', level(b, x, z, 0.0), i * 1.1, (1.0, 0.94, 1.06, 1.0, 1.05, 0.95)[i])

    def dominoes(self):
        b = self.b
        arts = ('onda', 'noite', 'coral', 'sol', 'mar', 'cera')
        for art in arts:
            def make(c, art=art):
                surfboard(c, 2.45, 0.66, 0.1, art, 5, 0.42, 0.0, 'matte_white' if art == 'noite' else 'matte_black', None, False, y=0.07)
                c.block((0.72, 0.2, 0.3), TIMBER, 0.03, 0.0, (0, 0.1, 0))
            b.model(f'domino_{art}', make, reach=300, seed=91)
            b.body(f'domino_{art}', 16, 'wood', [{'shape': 'box', 'at': (0, 0.1, 0), 'half': (0.36, 0.1, 0.15)}, {'shape': 'box', 'at': (0, 1.3, 0), 'half': (0.3, 1.18, 0.05)}], friction=0.55, sink=0.2)
        knots = [(135.0, 324.6), (140.0, 326.8), (146.0, 327.6), (152.0, 325.9), (157.0, 325.2), (160.6, 327.2)]
        path = smooth([(x, 0, z) for x, z in knots], 0.2)
        run = np.concatenate([[0], np.cumsum([float(np.linalg.norm(path[i + 1] - path[i])) for i in range(len(path) - 1)])])
        n = 24
        gap = run[-1] / (n - 1)
        for i in range(n):
            s = i * gap
            x, z = np.interp(s, run, [p[0] for p in path]), np.interp(s, run, [p[2] for p in path])
            xa, za = np.interp(min(s + 0.2, run[-1]), run, [p[0] for p in path]), np.interp(min(s + 0.2, run[-1]), run, [p[2] for p in path])
            xb, zb = np.interp(max(s - 0.2, 0), run, [p[0] for p in path]), np.interp(max(s - 0.2, 0), run, [p[2] for p in path])
            b.loose(f'domino_{arts[i % 6]}', level(b, x, z, 0.005), math.atan2(xa - xb, za - zb) + math.pi, 1.0, b.rng.uniform(0.94, 1.04), 'domino')
        log(f'dominos a cada {gap:.2f} m')

    def bags(self):
        b, c = self.b, self.c
        x, z = 128.8, LANE_B - 0.4
        g = min(b.ground(x, z - 4), b.ground(x, z + 4))
        h = 5.4
        for s in (-1, 1):
            for q in (-1, 1):
                c.log((x + q * 1.35, b.ground(x, z + s * 4.3) - 0.5, z + s * 4.5), (x - q * 0.22, g + h + 0.45, z + s * 4.15), 0.2, 0.14, TIMBER, 8, 2)
            c.lashing((x, g + h, z + s * 4.17), (0, 1, 0.001), 0.52, 0.42, 6, 0.036, up=(0, 0, 1))
            b.collider('cylinder', (x, g + 1.4, z + s * 4.4), radius=0.7, height=2.8, surface='wood')
        c.log((x, g + h - 0.05, z - 5.2), (x, g + h - 0.05, z + 5.2), 0.21, 0.19, TIMBER, 9, 3)
        for s in (-1, 1):
            horn(c, (x, g + h - 0.05, z + s * 5.15), (0, 0.1, s), (0, 1, 0), 0.8, 0.28, 0.3, TIMBER, 400, 14)
        for i in range(3):
            c.lashing((x, g + h - 0.05, z - 2.4 + i * 2.4), (0, 0, 1), 0.4, 0.4, 4, 0.034)

        def sack(q):
            q.rope([(0, 0, 0), (0, -2.3, 0)], 0.05, ROPE, 3)
            q.lathe([(0.0, -4.35), (0.38, -4.28), (0.56, -3.95), (0.52, -3.2), (0.36, -2.72), (0.14, -2.52), (0.17, -2.42), (0.24, -2.3), (0.12, -2.28)], 'canvas', 12)
            q.lashing((0, -2.52, 0), (0, 1, 0.001), 0.3, 0.3, 4, 0.03, up=(0, 0, 1))
            for y in (-3.05, -3.75):
                k = 0.5 if y < -3.5 else 0.47
                q.lathe([(k + 0.05, y - 0.07), (k + 0.075, y), (k + 0.05, y + 0.07)], 'cloth_red', 12)
        b.model('saco_areia', sack, reach=260, seed=93)
        for i in range(3):
            b.mover(f'saco {i}', ['saco_areia'], 'swing', at=(x, g + h - 0.1, z - 2.4 + i * 2.4), yaw=0, angle=0.62, period=3.4 + i * 0.25, axis='x', phase=i * 0.31, solid=[{'shape': 'ball', 'at': (0, -3.65, 0), 'radius': 0.55}])

    def logs(self):
        b, c = self.b, self.c
        b.model('tora', lambda q: q.log((-2.1, 0, 0), (2.1, 0, 0), 0.34, 0.32, 'bark', 11, 3, 0.03, cap_m='wood_plain'), reach=300, seed=94)
        b.body('tora', 70, 'wood', [{'shape': 'box', 'at': (0, 0, 0), 'half': (2.08, 0.23, 0.23)}, *[{'shape': 'ball', 'at': (x, 0, 0), 'radius': 0.33} for x in (-1.75, -0.6, 0.6, 1.75)]], friction=0.7, sink=0.55)
        x, z = 147.8, 309.2
        g = b.ground(x, z)
        for s in (-1, 1):
            c.beam((x + s * 1.5, b.ground(x, z - 1.8) + 0.05, z - 1.8), (x + s * 1.5, b.ground(x, z + 1.6) + 0.02, z + 1.6), 0.24, 0.3, TIMBER, 0.03)
            c.log((x + s * 1.5, g - 0.5, z + 1.15), (x + s * 1.5, g + 0.72, z + 1.05), 0.11, 0.1, TIMBER, 7)
            c.log((x + s * 1.5, g - 0.3, z - 1.75), (x + s * 1.5, g + 1.5, z - 1.65), 0.11, 0.1, TIMBER, 7)
        y = lambda q: b.ground(x, q) + 0.24
        rows = [(z + 0.55, 0), (z - 0.14, 0), (z - 0.83, 0), (z + 0.2, 1), (z - 0.48, 1), (z - 0.14, 2)]
        for q, k in rows:
            b.loose('tora', (x + b.rng.uniform(-0.1, 0.1), y(q) + 0.33 + k * 0.59, q), b.rng.choice((0, math.pi)))
        for i in range(6):
            zz = 326.0 + i * 1.25
            g0, g1 = b.ground(120.0, zz), b.ground(124.6, zz)
            c.log((119.8, g0 - 0.12, zz), (124.8, g1 - 0.12, zz + 0.1), 0.2, 0.18, 'bark', 9, 3, 0.05, cap_m='wood_plain')
            b.collider('cylinder', (122.3, (g0 + g1) / 2 - 0.12, zz + 0.05), radius=0.19, height=5.0, roll=math.pi / 2, surface='wood')

    def extras(self, lip):
        b, c = self.b, self.c
        b.spot(level(b, 126.5, 314.8), 2.7, 'cheer')
        b.spot(level(b, 140.5, 314.2), math.pi, 'photo')
        b.spot(level(b, 142.0, 314.0), math.pi + 0.2, 'clap')
        for i, (x, z) in enumerate(((125.0, 325.0), (137.0, 331.3), (152.5, 331.0), (156.5, 314.6))):
            g = b.ground(x, z)
            turn = (0.3, 1.5, -1.6, -1.4)[i]
            with c.at((x, g, z), yaw=turn):
                c.log((0, -0.4, 0), (0, 1.9, 0), 0.085, 0.07, TIMBER, 7)
                for y, k in ((1.55, 1), (1.12, -1)):
                    c.slab([(-0.55 * k, -0.15), (0.42 * k, -0.17), (0.68 * k, 0.0), (0.42 * k, 0.17), (-0.55 * k, 0.15), (-0.45 * k, 0.0)], 0.06, 'planks_yellow' if k > 0 else 'planks_white', 0.012, rotation(0, 0, 0.05 * k), (0, y, 0.09))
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
    p.extras(lip)
