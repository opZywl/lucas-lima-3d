from praia_walk import *

DECK_Y = 5.05
HALF_W = 3.3
START, NECK, END = 286.72, 383.0, 401.0
WIDE = 11.0
HUT = (336.0, 347.0, 7.2)


def barnacles(c, base, axis, r, length, count, seed=0, m='concrete_light'):
    q = random.Random(seed)
    side, top, f = frame_of(axis)
    base = np.asarray(base, float)
    for _ in range(count):
        a, t = q.uniform(0, TAU), q.random() ** 0.8 * length
        d = side * math.cos(a) + top * math.sin(a)
        s = q.uniform(0.035, 0.085)
        o = base + f * t + d * (r * 0.96)
        u, v, n = frame_of(d + f * q.uniform(-0.2, 0.2))
        ring = lambda k, h: [o + (u * math.cos(-TAU * j / 5) + v * math.sin(-TAU * j / 5)) * s * k + n * h * s for j in range(5)]
        c.rings([ring(1, -0.2), ring(0.62, 0.8)], m, caps=(False, False), faces_per_side=[list(range(5))])
        c.fan(ring(0.55, 0.62), 'matte_black', 0.2)


def weed(c, base, axis, r, count, seed=0, m='hedge'):
    q = random.Random(seed)
    side, top, f = frame_of(axis)
    base = np.asarray(base, float)
    for _ in range(count):
        a = q.uniform(0, TAU)
        d = side * math.cos(a) + top * math.sin(a)
        w = np.cross(d, (0, 1, 0)) * q.uniform(0.05, 0.1)
        o = base + d * (r * 1.02) + f * q.uniform(-0.25, 0.25)
        l = q.uniform(0.25, 0.6)
        pts = [o + w, o - w, o - w * 0.5 + d * 0.05 - (0, l, 0), o + w * 0.6 + d * 0.06 - (0, l * 0.9, 0)]
        c.raw(pts, [(0, 1, 2, 3), (3, 2, 1, 0)], m, dark=0.35)


def pile(c, b, x, z, top, lean=(0, 0), r=0.24, sea=True, seed=0):
    low = b.ground(x + lean[0], z + lean[1]) - 0.7
    h = top - low
    foot = np.array([x + lean[0], low, z + lean[1]])
    head_ = np.array([x, top, z])
    c.log(foot, head_, r * 1.12, r * 0.95, TIMBER, 9, max(2, int(h / 2)), 0.05)
    if sea and low < 0.2:
        axis = head_ - foot
        at = foot + axis * max(0.0, (-0.9 - low)) / axis[1]
        barnacles(c, at, axis, r * 1.06, 1.45, 15, seed)
        tide = foot + axis * (0.35 - low) / axis[1]
        weed(c, tide, axis, r * 1.04, 7, seed + 5)
    return foot, head_


def bent(c, b, z, half, posts, top, seed=0):
    r = random.Random(seed)
    cap_y = top - 0.62
    heads = []
    for i, x in enumerate(posts):
        out = 0.10 * (1 if x > 0 else -1 if x < 0 else 0)
        depth = cap_y - b.ground(PIER_X + x, z)
        heads.append(pile(c, b, PIER_X + x, z + r.uniform(-0.05, 0.05), cap_y + 0.05, (out * depth, r.uniform(-0.1, 0.1)), 0.25 if abs(x) > 1 else 0.21, True, seed * 7 + i))
    c.beam((PIER_X - half - 0.35, cap_y, z), (PIER_X + half + 0.35, cap_y, z), 0.4, 0.4, TIMBER, 0.05, segments=2, wobble=0.02)
    for s in (-1, 1):
        x = PIER_X + s * (half + 0.35)
        horn(c, (x, cap_y, z), (s, 0.0, 0), (0, 1, 0), 0.42, 0.34, 0.3, TIMBER, 330, 9)
    for foot, head_ in heads:
        c.lashing(head_ - (0, 0.18, 0), (0, 1, 0.001), 0.5, 0.5, 4, 0.035, up=(0, 0, 1))
    lo = max(b.ground(PIER_X, z) + 0.7, 0.45)
    if cap_y - lo > 1.6:
        for s in (-1, 1):
            a = np.array(heads[0][0] if s > 0 else heads[-1][0])
            axis = (heads[0][1] - heads[0][0]) if s > 0 else (heads[-1][1] - heads[-1][0])
            start = a + axis * (lo - a[1]) / axis[1]
            stop = np.array([PIER_X + s * (abs(posts[0]) - 0.1), cap_y - 0.35, z])
            off = np.array([0, 0, 0.27 * s])
            c.beam(start + off, stop + off, 0.13, 0.27, TIMBER, 0.025, up=(0, 0, 1), roll=math.pi / 2)
            for p in (start, stop):
                rivet(c, p + off * 1.28, (0, 0, s), 0.05)


def deck(c, z0, z1, half, y, center=PIER_X, seed=0, m=PALE, keep=None):
    r = random.Random(seed)
    z = z0
    while z < z1 - 0.05:
        w = min(r.uniform(0.21, 0.31), z1 - z)
        e = [r.uniform(-0.05, 0.09) for _ in range(2)]
        lift = r.uniform(-0.007, 0.0)
        a, b_ = center - half - e[0], center + half + e[1]
        spans = keep(z + w / 2, a, b_) if keep else [(a, b_)]
        for p, q in spans:
            plank(c, (p, y + lift, z + w / 2), (q, y + lift, z + w / 2), (0, 0, 1), w - r.uniform(0.012, 0.024), m, 0.085, 0.012, dark=r.uniform(0, 0.34))
        z += w


def rail_post(c, h=1.12, w=0.2, style='knob'):
    carve(c, (0, -0.55, 0), [(0, w), (0.55, w), (0.62, w * 0.78), (h * 0.55 + 0.55, w * 0.86), (h * 0.6 + 0.55, w * 1.12), (h * 0.68 + 0.55, w * 1.12), (h * 0.72 + 0.55, w * 0.8), (h * 0.84 + 0.55, w * 0.8)] + head(w * 0.92, h * 0.84 + 0.55, style)[1:], TIMBER)
    carve(c, (0, 0.04, 0), [(0, w * 1.1), (0.05, w * 1.1)], IRON, caps=(True, True))


def lamp_mast(c):
    rail_post(c, 1.3, 0.26, 'none')
    carve(c, (0, 1.0, 0), [(0, 0.2), (1.7, 0.16), (1.74, 0.22), (1.86, 0.24), (1.98, 0.14), (2.1, 0.03)], TIMBER)
    path = smooth([(0, 2.1, 0.05), (0, 2.5, 0.28), (0, 2.62, 0.55), (0, 2.5, 0.72)], 0.12)
    c.path_beam(path, 0.09, 0.12, TIMBER, 0.02, up=(1, 0, 0), width_at=lambda t: 1 - 0.3 * t)
    horn(c, path[-1], unit(path[-1] - path[-2]), (0, 0, -1), 0.32, 0.08, 0.09, TIMBER, 380, 11)
    c.lashing((0, 2.22, 0.08), (0, 0.8, 0.5), 0.17, 0.19, 3, 0.02, up=(1, 0, 0))


class Pier:
    def __init__(self, b):
        self.b = b

    def rails(self, c):
        b, y = self.b, DECK_Y
        b.model('guarda', lambda q: rail_post(q), reach=230, seed=21)
        b.model('mastro_luz', lamp_mast, seed=22)
        runs = []
        x0, x1 = PIER_X - HALF_W + 0.05, PIER_X + HALF_W - 0.05
        hut0, hut1 = HUT[0], HUT[1]
        runs.append(((x0, 290.4), (x0, NECK)))
        runs.append(((x1, 290.4), (x1, hut0)))
        runs.append(((x1, hut1), (x1, NECK)))
        w0, w1 = PIER_X - WIDE + 0.2, PIER_X + WIDE - 0.2
        runs.append(((x0, NECK + 0.2), (w0, NECK + 0.2)))
        runs.append(((w0, NECK + 0.2), (w0, END - 0.2)))
        runs.append(((w0, END - 0.2), (PIER_X - 3.6, END - 0.2)))
        runs.append(((x1, NECK + 0.2), (w1, NECK + 0.2)))
        runs.append(((w1, NECK + 0.2), (w1, END - 4.4)))
        runs.append(((PIER_X + 5.6, END - 0.2), (PIER_X + 3.6, END - 0.2)))
        e = PIER_X + HALF_W + HUT[2]
        runs.append(((x1, hut0 + 0.1), (e, hut0 + 0.1)))
        runs.append(((e, hut0 + 0.1), (e, hut1 - 0.1)))
        runs.append(((e, hut1 - 0.1), (x1, hut1 - 0.1)))
        lamps = 0
        for (ax, az), (bx, bz) in runs:
            l = math.hypot(bx - ax, bz - az)
            n = max(1, round(l / 3.0))
            yaw = heading(bx - ax, bz - az)
            if abs(bx - ax) < 0.1:
                inside = math.pi / 2 if ax < PIER_X else -math.pi / 2
            else:
                inside = 0.0 if az < 392 and not (hut1 - 0.2 < az < hut1) else math.pi
            pts = [(ax + (bx - ax) * i / n, az + (bz - az) * i / n) for i in range(n + 1)]
            for i, (x, z) in enumerate(pts):
                lamp = l > 20 and i % 4 == 2
                b.place('mastro_luz' if lamp else 'guarda', (x, y, z), inside, 1.0, b.rng.uniform(0.86, 1.1))
                if lamp:
                    hook = rotation(inside) @ np.array([0, 2.5, 0.62]) + (x, y, z)
                    b.place('lanterna', tuple(hook), inside, 0.8)
                    lamps += 1
            for i in range(n):
                for h, drop, r in ((0.92, 0.12, 0.034), (0.5, 0.1, 0.026)):
                    c.tube(sag((pts[i][0], y + h, pts[i][1]), (pts[i + 1][0], y + h, pts[i + 1][1]), drop * b.rng.uniform(0.6, 1.4), 5), r, ROPE, 5, skew=0.8)
            b.collider('box', ((ax + bx) / 2, y + 0.5, (az + bz) / 2), half=(0.09, 0.55, l / 2), yaw=yaw, surface='wood')

    def frame(self, c):
        b, y = self.b, DECK_Y
        zs = [292.6] + [298.6 + 6 * i for i in range(14)] + [382.4]
        for i, z in enumerate(zs):
            if y - 0.62 - b.ground(PIER_X, z) < 0.7:
                continue
            bent(c, b, z, HALF_W, (-2.75, 0.0, 2.75) if z > 330 else (-2.75, 2.75), y, i + 1)
            if z > 303:
                for s in (-1, 1):
                    depth = y - b.ground(PIER_X + s * 2.75, z)
                    b.collider('cylinder', (PIER_X + s * (2.75 + 0.05 * depth), y - depth / 2, z), radius=0.32, height=depth, surface='wood')
        for i, z in enumerate((388.0, 394.4, 400.2)):
            bent(c, b, z, WIDE, (-10.2, -5.2, 0.0, 5.2, 10.2), y, 40 + i)
        for x in (-2.6, 0.0, 2.6):
            for k in range(8):
                z0, z1 = START + 1.0 + k * (NECK - START) / 8, START + 1.0 + (k + 1) * (NECK - START) / 8
                c.beam((PIER_X + x, y - 0.27, z0 - 0.3), (PIER_X + x, y - 0.27, z1), 0.26, 0.36, TIMBER, 0.03, segments=2, wobble=0.015)
        for x in np.linspace(-WIDE + 0.6, WIDE - 0.6, 8):
            c.beam((PIER_X + x, y - 0.27, NECK), (PIER_X + x, y - 0.27, END), 0.24, 0.36, TIMBER, 0.03)
        for x in (-WIDE, WIDE):
            c.beam((PIER_X + x, y - 0.24, NECK - 0.1), (PIER_X + x, y - 0.24, END + 0.1), 0.16, 0.4, TIMBER, 0.03)
        for z in (NECK, END):
            for s in (-1, 1):
                c.beam((PIER_X + s * (HALF_W if z == NECK else 0), y - 0.24, z), (PIER_X + s * (WIDE + 0.1), y - 0.24, z), 0.16, 0.4, TIMBER, 0.03)
        for s in (-1, 1):
            c.beam((PIER_X + s * (HALF_W + 0.04), y - 0.2, START + 3.0), (PIER_X + s * (HALF_W + 0.04), y - 0.2, NECK), 0.12, 0.36, TIMBER, 0.02, segments=9, wobble=0.012)

    def floor(self, c):
        y = DECK_Y
        hx0, hx1 = PIER_X + HALF_W, PIER_X + HALF_W + HUT[2]
        deck(c, START, NECK, HALF_W, y, seed=1)
        deck(c, NECK, END, WIDE, y, seed=2, keep=lambda z, a, b_: [(a, PIER_X - 3.4), (PIER_X - 3.38, PIER_X + 3.38), (PIER_X + 3.4, b_)])
        deck(c, HUT[0], HUT[1], HUT[2] / 2, y - 0.004, (hx0 + hx1) / 2 + 0.03, 3)
        b = self.b
        for z0, z1 in ((START, 335.0), (335.0, NECK)):
            b.collider('box', (PIER_X, y - 0.2, (z0 + z1) / 2), half=(HALF_W + 0.05, 0.2, (z1 - z0) / 2), surface='wood')
        b.collider('box', (PIER_X, y - 0.2, (NECK + END) / 2), half=(WIDE, 0.2, (END - NECK) / 2), surface='wood')
        b.collider('box', ((hx0 + hx1) / 2, y - 0.204, (HUT[0] + HUT[1]) / 2), half=(HUT[2] / 2, 0.2, (HUT[1] - HUT[0]) / 2), surface='wood')

    def gate(self, c):
        b, z = self.b, 289.6
        y = DECK_Y
        for s in (-1, 1):
            x = PIER_X + s * 4.35
            g = b.ground(x, z)
            for i in range(7):
                a = TAU * i / 7 + 0.2 * s
                c.block((1.0, 1.0, 0.7), MOSS if i % 3 else ROCK, 0.12, 0.07, (x + math.cos(a) * 0.8, g + 0.12, z + math.sin(a) * 0.8), rotation(-a + math.pi / 2, 0.12), bottom=False)
            for i in range(5):
                a = TAU * i / 5 + 0.7
                c.block((0.8, 0.6, 0.55), ROCK if i % 2 else MOSS, 0.1, 0.05, (x + math.cos(a) * 0.62, g + 0.8, z + math.sin(a) * 0.62), rotation(-a + math.pi / 2, 0.1), bottom=False)
            lean = -s * 0.055
            with c.at((x, g, z), roll=-lean):
                w = 0.82
                carve(c, (0, 0, 0), [(-0.5, w * 1.1), (1.1, w * 1.08), (1.5, w), (2.9, w * 0.93), (2.94, w * 0.8), (3.1, w * 0.8), (3.14, w * 0.93), (4.6, w * 0.86), (4.64, w * 0.74), (4.78, w * 0.74), (4.82, w * 0.9), (6.7, w * 0.8), (6.74, w * 1.0), (7.0, w * 1.05), (7.06, w * 0.8), (8.1, w * 0.72)], TIMBER, 0.2, caps=(False, True))
                for q in (1.75, 5.4):
                    c.lashing((0, q, 0), (0, 1, 0.001), w * 0.98, w * 0.98, 6, 0.042, up=(0, 0, 1))
                for f in (-1, 1):
                    spiral(c, (0, 3.75, f * w * 0.47), np.stack([(f, 0, 0), (0, 1, 0), (0, 0, f)], 1).astype(float), 0.62, 0.09, PALE, 1.5, s * f > 0, 18, 0.24)
                    spiral(c, (0, 2.2, f * w * 0.48), np.stack([(f, 0, 0), (0, 1, 0), (0, 0, f)], 1).astype(float), 0.5, 0.08, PALE, 1.5, s * f < 0, 18, 0.24)
            b.collider('cylinder', (x, g + 2.5, z), radius=0.85, height=5.0, surface='wood')
        top = y + 7.0
        for dz, h, w, l, rise in ((0.0, top - 0.95, 0.5, 6.1, 0.35), (0.0, top + 0.05, 0.62, 6.9, 0.62)):
            path = [(PIER_X + x, h + rise * (abs(x) / l) ** 2.2, z + dz) for x in np.linspace(-l, l, 13)]
            c.path_beam(path, w * 0.8, w, TIMBER, 0.06, width_at=lambda t: 0.82 + 0.28 * math.sin(math.pi * t))
            for s in (-1, 1):
                end = np.array(path[-1 if s > 0 else 0])
                horn(c, end, (s, 0.32, 0), (0, 1, 0), 1.15 if h > top else 0.7, w * 0.72, w * 0.7, TIMBER, 420, 17)
        with c.at((PIER_X, top + 0.62, z), yaw=math.pi / 2):
            gable(c, 1.75, 1.5, 9.6, 3, 0.5, 0.18, 0.12, 71, 0.34, 1.6)
        for x in (-3.4, -1.7, 0, 1.7, 3.4):
            c.beam((PIER_X + x, top + 0.2, z), (PIER_X + x, top + 1.0, z), 0.2, 0.24, TIMBER, 0.03, up=(0, 0, 1))
        width = 6.0
        board = [(-width / 2, -0.62), (-width / 4, -0.72), (0, -0.76), (width / 4, -0.72), (width / 2, -0.62), (width / 2 + 0.24, -0.1), (width / 2 + 0.02, 0.5), (width / 4, 0.6), (0, 0.66), (-width / 4, 0.6), (-width / 2 - 0.02, 0.5), (-width / 2 - 0.24, -0.1)]
        c.slab(board, 0.14, PALE, 0.03, None, (PIER_X, top - 1.95, z))
        for s in (-1, 1):
            rim = [(PIER_X + x * 1.0, top - 1.95 + v, z + s * 0.075) for x, v in board]
            c.tube(rim, 0.055, ROPE, 5, closed=True, skew=0.8)
        for x in (-2.4, 2.4):
            c.tube([(PIER_X + x, top - 0.7, z), (PIER_X + x, top - 1.42, z)], 0.045, ROPE, 5, skew=0.7)
        for f in (0.0, math.pi):
            b.text('PIER||PÍER', (PIER_X, top - 1.99, z + (0.09 if f else -0.09)), f, 0.98, '#1c1612', width=5.0)
        for s in (-1, 1):
            c.tube([(PIER_X + s * 3.35, top - 1.1, z), (PIER_X + s * 3.35, top - 1.72, z)], 0.014, IRON, 4)
            b.place('lanterna', (PIER_X + s * 3.35, top - 1.72, z), 0, 1.15)

    def hut(self, c):
        b, y = self.b, DECK_Y
        x, z = PIER_X + HALF_W + 4.3, (HUT[0] + HUT[1]) / 2
        zs = (HUT[0] + 0.3, HUT[1] - 0.3)
        for i, zz in enumerate(zs + (z,)):
            for dx in (HUT[2] - 0.4, HUT[2] / 2):
                px = PIER_X + HALF_W + dx
                foot, head_ = pile(c, b, px, zz, y - 0.5, (0.1 * (y - b.ground(px, zz)) * (dx > 4), 0), 0.22, True, 90 + i)
            c.beam((PIER_X + HALF_W - 0.4, y - 0.42, zz), (PIER_X + HALF_W + HUT[2] + 0.3, y - 0.42, zz), 0.3, 0.36, TIMBER, 0.04)
        for dx in (0.4, HUT[2] / 2, HUT[2] - 0.2):
            c.beam((PIER_X + HALF_W + dx, y - 0.2, HUT[0]), (PIER_X + HALF_W + dx, y - 0.2, HUT[1]), 0.18, 0.24, TIMBER, 0.02)
        with c.at((x, y, z), yaw=-math.pi / 2):
            bar(c, 4.6, 3.2, 31)
        hood(c, (x, y, z), 3.0, 2.5, 5.7, 1.9, 1.3, 4, 3.0, 1.0, 34, saddle=0.55, seed=5, horns=1.05)
        for dz in (-3.6, 3.6):
            for dx in (-2.3, 2.3):
                c.log((x + dx * 0.88, y - 0.1, z + dz * 0.62), (x + dx * 0.78, y + 2.75, z + dz * 0.56), 0.13, 0.1, TIMBER, 8, 2, bow=0.02)
        b.collider('box', (x, y + 0.55, z), half=(1.65, 0.55, 2.35), surface='wood')

    def jump(self, c):
        b, y = self.b, DECK_Y
        ramp(b, c, (PIER_X, y, 392.6), math.pi, 7.6, 5.4, 1.35, 16)

    def tower(self, c):
        b, y = self.b, DECK_Y
        x, z = PIER_X + 8.2, END - 2.3
        h = 6.2
        feet = []
        for sx in (-1, 1):
            for sz in (-1, 1):
                a, t = np.array([x + sx * 1.7, y, z + sz * 1.6]), np.array([x + sx * 1.05, y + h, z + sz * 1.0])
                c.log(a, t + (t - a) * 0.04, 0.2, 0.15, TIMBER, 8, 2, bow=0.01)
                feet.append((a, t))
        at = lambda i, k: feet[i][0] + (feet[i][1] - feet[i][0]) * k
        for i, j in ((0, 1), (2, 3), (0, 2), (1, 3)):
            for k0, k1 in ((0.06, 0.5), (0.52, 0.96)):
                c.beam(at(i, k0), at(j, k1), 0.09, 0.14, TIMBER, 0.02)
                c.beam(at(j, k0), at(i, k1), 0.09, 0.14, TIMBER, 0.02)
            c.beam(at(i, 0.51), at(j, 0.51), 0.14, 0.2, TIMBER, 0.02)
        for i in range(4):
            c.lashing(at(i, 0.51), feet[i][1] - feet[i][0], 0.36, 0.36, 4, 0.03)
        for k in (0.5, 1.0):
            hh = y + h * k
            w = 1.75 if k < 1 else 1.55
            for q in np.linspace(-w, w, 9):
                plank(c, (x - w, hh + 0.08, z + q), (x + w, hh + 0.08, z + q), (0, 0, 1), w * 2 / 9 + 0.03, PALE, 0.08, dark=c.rng.uniform(0, 0.25))
            for sx in (-1, 1):
                c.beam((x + sx * w * 0.8, hh - 0.08, z - w), (x + sx * w * 0.8, hh - 0.08, z + w), 0.16, 0.2, TIMBER, 0.03)
        for k, l, lift in ((0.5, 3.6, 0.0), (1.0, 4.4, 0.1)):
            hh = y + h * k + 0.16
            path = [(x, hh, z - 1.4), (x, hh + 0.03, z + 1.4), (x, hh + 0.05 + lift, z + 1.4 + l * 0.5), (x, hh + 0.0 + lift, z + 1.4 + l)]
            c.path_beam(path, 0.62, 0.09, 'planks_white', 0.02)
            c.beam((x - 0.32, hh + lift - 0.02, z + 1.2 + l), (x + 0.32, hh + lift - 0.02, z + 1.2 + l), 0.2, 0.12, 'paint_red', 0.02)
            for s in (-1, 1):
                c.log((x + s * 0.38, hh - 0.04, z + 1.3), (x + s * 0.38, hh + 0.95, z + 1.3), 0.05, 0.045, TIMBER, 6)
        ladder(c, (x, y, z - 2.3), (x, y + h + 0.9, z - 1.25), 0.62, 16)
        for sx in (-1, 1):
            for za, zb in ((-1.5, 1.4),):
                hh = y + h + 0.1
                for q in np.linspace(za, zb, 4):
                    c.log((x + sx * 1.45, hh, z + q), (x + sx * 1.45, hh + 1.0, z + q), 0.055, 0.045, TIMBER, 6)
                c.tube(sag((x + sx * 1.45, hh + 0.9, z + za), (x + sx * 1.45, hh + 0.9, z + zb), 0.08, 5), 0.034, ROPE, 5, skew=0.7)
        roof_y = y + h + 0.1
        for sx in (-1, 1):
            c.log((x + sx * 1.35, roof_y, z - 1.4), (x + sx * 1.2, roof_y + 2.4, z - 1.2), 0.09, 0.075, TIMBER, 7)
            c.log((x + sx * 1.35, roof_y, z + 0.5), (x + sx * 1.2, roof_y + 2.4, z + 0.3), 0.09, 0.075, TIMBER, 7)
        hood(c, (x, roof_y, z - 0.45), 2.0, 2.2, 4.3, 0, 0, 3, 3.0, 1.0, 22, seed=8, horns=1)
        b.collider('box', (x, y + 1.6, z), half=(1.75, 1.6, 1.65), surface='wood')
        b.point('perch', (x, roof_y + 5.8, z - 0.45), 0)

    def mast(self, c):
        b, y = self.b, DECK_Y
        x, z = PIER_X - 7.2, END - 4.6
        h = 15.0
        c.log((x, y - 0.6, z), (x, y + h * 0.62, z), 0.3, 0.23, TIMBER, 10, 3)
        c.log((x, y + h * 0.56, z + 0.3), (x, y + h, z + 0.3), 0.18, 0.09, TIMBER, 8, 2)
        c.lashing((x, y + h * 0.59, z + 0.15), (0, 1, 0.001), 0.6, 0.8, 6, 0.04, up=(0, 0, 1))
        c.lathe([(0.34, -0.42), (0.95, 0.0), (1.0, 0.1), (1.02, 0.75), (0.95, 0.78), (0.92, 0.12), (0.3, 0.08)], PALE, 14, (x, y + h * 0.56, z))
        for i in range(8):
            a = TAU * i / 8
            c.log((x + math.cos(a) * 0.98, y + h * 0.56, z + math.sin(a) * 0.98), (x + math.cos(a) * 1.03, y + h * 0.56 + 0.95, z + math.sin(a) * 1.03), 0.05, 0.04, TIMBER, 5)
        for q, l in ((0.5, 4.2), (0.84, 2.6)):
            c.path_beam([(x - l, y + h * q + 0.25, z), (x, y + h * q, z), (x + l, y + h * q + 0.25, z)], 0.2, 0.24, TIMBER, 0.04, width_at=lambda t: 0.6 + 0.6 * math.sin(math.pi * t))
        c.lathe([(0.34, y - 0.02), (0.4, y + 0.1), (0.36, y + 0.34), (0.32, y + 0.4)], IRON, 10, (x, 0, z))
        for sx, sz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            foot = np.array([x + sx * 3.2, y + 0.1, z + sz * 3.6])
            c.tube([foot, (x + sx * 0.15, y + h * 0.8, z + 0.2)], 0.03, ROPE, 5, skew=0.7)
        b.collider('cylinder', (x, y + 2, z), radius=0.42, height=4, surface='wood')
        b.point('flag', (x, y + h + 0.1, z + 0.3), 0.6, width=3.4, height=1.9, color='#141414', style='flag', emblem='dot')
        b.point('perch', (x - 4.0, y + h * 0.5 + 0.45, z), 0)
        b.point('perch', (x + 4.0, y + h * 0.5 + 0.45, z), 0)
        return (x, y + h * 0.8, z)


def ramp(b, c, at, yaw, length, width, height, degrees=16, m=PALE, solids=2, wings=True, sand=False):
    x0, y0, z0 = at
    side, f = spread(yaw)
    o = np.array(at, float)
    n = 12
    end = math.tan(math.radians(degrees))
    power = max(1.05, end * length / height)
    prof = [(length * i / n, height * (i / n) ** power) for i in range(n + 1)]
    run = np.concatenate([[0], np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(n)])])
    s = 0.0
    r = c.rng
    while s < run[-1] - 0.04:
        w = min(r.uniform(0.2, 0.29), run[-1] - s)
        mid = s + w / 2
        a, h = np.interp(mid, run, [p[0] for p in prof]), np.interp(mid, run, [p[1] for p in prof])
        a2, h2 = np.interp(min(mid + 0.1, run[-1]), run, [p[0] for p in prof]), np.interp(min(mid + 0.1, run[-1]), run, [p[1] for p in prof])
        a1, h1 = np.interp(max(mid - 0.1, 0), run, [p[0] for p in prof]), np.interp(max(mid - 0.1, 0), run, [p[1] for p in prof])
        d = f * (a2 - a1) + np.array([0, h2 - h1, 0])
        p = o + f * a + (0, h + 0.012, 0)
        e = [r.uniform(-0.03, 0.1) for _ in range(2)]
        plank(c, p - side * (width / 2 + e[0]), p + side * (width / 2 + e[1]), d, w - 0.018, m, 0.09, 0.014, dark=r.uniform(0, 0.3))
        s += w
    for k in (-1, 1):
        path = [o + f * a + side * k * (width / 2 - 0.1) + (0, h - 0.2, 0) for a, h in prof]
        path[0] = path[0] + np.array([0, 0.08, 0])
        path.append(path[-1] + unit(path[-1] - path[-2]) * 0.5)
        c.path_beam(path, 0.2, 0.3, TIMBER, 0.03, width_at=lambda t: (1.0, 0.35 + 0.65 * min(1, t * 3)))
        horn(c, path[-1], unit(path[-1] - path[-2]), (0, 1, 0), 0.62, 0.2, 0.24, TIMBER, 380, 13)
        for q in (0.45, 0.72, 0.97):
            a, h = prof[int(q * n)]
            if h > 0.3:
                g = o + f * a + side * k * (width / 2 - 0.1)
                c.log((g[0], g[1] - 0.5, g[2]), (g[0], g[1] + h - 0.2, g[2]), 0.12, 0.11, TIMBER, 7)
    a, h = prof[-1]
    for t in (0.35, 0.7):
        if h * t > 0.25:
            c.beam(o + f * (a - 0.1) - side * width / 2 + (0, h * t, 0), o + f * (a - 0.1) + side * width / 2 + (0, h * t, 0), 0.12, 0.2, TIMBER, 0.02)
    c.beam(o + f * (a - 0.05) - side * width / 2 + (0, 0.1, 0), o + f * (a - 0.05) + side * width / 2 + (0, h - 0.3, 0), 0.1, 0.18, TIMBER, 0.02)
    c.beam(o + f * (a - 0.05) + side * width / 2 + (0, 0.1, 0), o + f * (a - 0.05) - side * width / 2 + (0, h - 0.3, 0), 0.1, 0.18, TIMBER, 0.02)
    cuts = np.linspace(0, n, solids + 1).round().astype(int)
    for i in range(solids):
        (a0, h0), (a1, h1) = prof[cuts[i]], prof[cuts[i + 1]]
        if i == 0:
            h0 -= 0.02
        l = math.hypot(a1 - a0, h1 - h0)
        pitch = math.atan2(h1 - h0, a1 - a0)
        mid = o + f * (a0 + a1) / 2 + (0, (h0 + h1) / 2 + 0.012, 0)
        n_ = -f * math.sin(pitch) + np.array([0, math.cos(pitch), 0])
        b.collider('box', tuple(mid - n_ * 0.12), half=(width / 2, 0.12, l / 2 + 0.03), yaw=yaw, pitch=pitch, surface='wood')
    return o + f * length + (0, height, 0)


def bar(c, w=4.6, d=3.0, seed=0, front=True, m=PALE):
    r = random.Random(seed)
    h = 1.06
    for z in (d / 2, -d / 2):
        basis = np.eye(3) if z > 0 else rotation(math.pi)
        planks_up(c, basis, (0, 0, z), w, h, m, 0.05, 0.22, seed + int(z * 10))
    for s in (-1, 1):
        planks_up(c, rotation(s * math.pi / 2), (s * w / 2, 0, 0), d, h, m, 0.05, 0.22, seed + s + 5)
    for z in (d / 2, -d / 2):
        c.beam((-w / 2 - 0.25, h + 0.05, z + (0.12 if z > 0 else -0.12)), (w / 2 + 0.25, h + 0.05, z + (0.12 if z > 0 else -0.12)), 0.52, 0.1, TIMBER, 0.03, segments=2, wobble=0.01)
    for s in (-1, 1):
        c.beam((s * (w / 2 + 0.08), h + 0.045, -d / 2), (s * (w / 2 + 0.08), h + 0.045, d / 2), 0.44, 0.09, TIMBER, 0.03)
        for z in (-d / 2, d / 2):
            carve(c, (s * (w / 2 + 0.02), 0, z), [(-0.1, 0.24), (h - 0.05, 0.22)], TIMBER)
            c.lashing((s * (w / 2 + 0.02), 0.55, z), (0, 1, 0.001), 0.24, 0.24, 4, 0.02, up=(0, 0, 1))
    y = h + 0.1
    for i in range(7):
        x = -w / 2 + 0.3 + (w - 0.6) * i / 6 + r.uniform(-0.1, 0.1)
        z = d / 2 + 0.12 + r.uniform(-0.1, 0.1)
        if i % 3 == 0:
            coconut(c, (x, y + 0.11, z), 0.12, True, True)
        elif i % 3 == 1:
            c.lathe([(0.03, y), (0.035, y + 0.02), (0.045, y + 0.16), (0.04, y + 0.165), (0.03, y + 0.05)], 'glass_clear', 7, (x, 0, z))
            c.lathe([(0.034, y + 0.03), (0.04, y + 0.13), (0.0, y + 0.13)], 'paint_yellow' if i % 2 else 'paint_red', 7, (x, 0, z))
        else:
            c.lathe([(0.045, y), (0.05, y + 0.02), (0.05, y + 0.2), (0.02, y + 0.27), (0.02, y + 0.34)], ('paint_green', 'glass_dark')[i % 2], 7, (x, 0, z))
    for k in range(3):
        c.beam((-w / 2 + 0.3, 1.62 + k * 0.36, -d * 0.18), (w / 2 - 0.3, 1.62 + k * 0.36, -d * 0.18), 0.3, 0.05, TIMBER, 0.01)
        for i in range(9):
            x = -w / 2 + 0.5 + (w - 1.0) * i / 8 + r.uniform(-0.05, 0.05)
            yy = 1.645 + k * 0.36
            hh = r.uniform(0.16, 0.27)
            c.lathe([(0.04, yy), (0.045, yy + hh * 0.6), (0.016, yy + hh * 0.8), (0.016, yy + hh)], r.choice(('paint_green', 'glass_dark', 'paint_yellow', 'paint_red', 'matte_white')), 6, (x, 0, -d * 0.18))
    for s in (-1, 1):
        c.beam((s * (w / 2 - 0.35), 0, -d * 0.18), (s * (w / 2 - 0.35), 2.6, -d * 0.18), 0.12, 0.12, TIMBER, 0.02, up=(0, 0, 1))


def build(b, walk):
    p = Pier(b)
    floor = b.clay('pier piso', 21)
    p.floor(floor)
    frame = b.clay('pier estrutura', 22)
    p.frame(frame)
    p.gate(frame)
    p.jump(frame)
    p.tower(frame)
    top = p.mast(frame)
    p.hut(frame)
    small = b.clay('pier cordas', 23)
    p.rails(small)
    x, y, z = top
    for sx, sz in ((-1, -1), (1, -1)):
        bunting(small, (x, y - 0.2, z + 0.2), (PIER_X + (sx * 10.6 if sx < 0 else 10.6), DECK_Y + 2.2, NECK + 0.6), 1.4, 0.55, size=0.5)
    return p
