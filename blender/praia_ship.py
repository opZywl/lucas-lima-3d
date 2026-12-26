from praia_sand import *

SHIP = (-83.0, 327.5, -103.5, 342.0)


def skin(c, rings, m, caps=(True, True), dark=0.0):
    rings = [np.asarray(r, float) for r in rings]
    a, b = rings[0], rings[1]
    n = np.cross(a[1] - a[0], b[0] - a[0])
    if n @ ((a[0] + a[1]) / 2 - a.mean(0)) < 0:
        rings = [r[::-1] for r in rings]
    c.rings(rings, m, caps=caps, dark=dark)


class Hull:
    def __init__(self, b):
        x0, z0, x1, z1 = SHIP
        self.axis = unit(np.array([x1 - x0, 0, z1 - z0]))
        self.side = np.cross((0, 1, 0), self.axis)
        self.length = math.hypot(x1 - x0, z1 - z0)
        self.o = np.array([x0, b.ground((x0 + x1) / 2, (z0 + z1) / 2) - 1.25, z0])
        self.basis = np.stack([self.side, (0, 1, 0), self.axis], 1) @ rotation(0, -0.012, 0.13)

    def half(self, t):
        return 4.2 * math.sin(math.pi * (0.15 + 0.79 * t)) ** 0.62

    def deep(self, t):
        return 4.35 + 3.4 * max(0.0, t - 0.45) ** 2 * 3.0 + 2.4 * max(0.0, 0.3 - t)

    def local(self, t, k, s, push=0.0):
        a = min(k, 1.0) * math.pi / 2
        over = max(0.0, k - 1.0)
        x = self.half(t) * math.sin(a) ** 0.72 + push * math.sin(a) + over * 0.5
        y = self.deep(t) * (1 - math.cos(a) ** 1.2 + over * 1.05) - push * math.cos(a) * 0.8
        return np.array([s * x, y, self.length * t])

    def at(self, t, k, s, push=0.0):
        return self.o + self.basis @ self.local(t, k, s, push)

    def world(self, x, y, z):
        return self.o + self.basis @ np.array([x, y, z], float)


def strake(c, h, s, k0, k1, t0, t1, m, seed, dark=0.0):
    r = random.Random(seed)
    n = max(2, round((t1 - t0) * h.length / 1.9))
    rings = []
    for i in range(n + 1):
        t = t0 + (t1 - t0) * i / n
        a, b = k0, k1 + 0.02
        if i in (0, n):
            a, b = a + r.uniform(0.0, 0.04), b - r.uniform(0.0, 0.05)
        rings.append([h.at(t, a, s, 0.14), h.at(t, b, s, 0.06), h.at(t, b, s, 0.0), h.at(t, a, s, 0.05)])
    skin(c, rings, m, dark=dark + r.uniform(0, 0.2))


def ribs(c, h):
    gaps = {(5, 1), (6, 1), (3, -1)}
    n = 14
    for i in range(n):
        t = 0.03 + 0.92 * i / (n - 1)
        for s in (-1, 1):
            if (i, s) in gaps:
                continue
            fore = t > 0.56
            top = 1.0 if fore else (1.2 if (i, s) != (4, -1) else 0.86)
            path = [h.at(t, k, s, -0.12) for k in np.linspace(0.12 if not fore else 0.5, top, 8 if not fore else 5)]
            c.path_beam(path, 0.42, 0.44, TIMBER, 0.06, up=h.axis, width_at=lambda q: 1.12 - 0.3 * q)
            if top > 1.1:
                d = unit(path[-1] - path[-2])
                e, f, g = frame_of(d, h.axis)
                carve(c, path[-1] - d * 0.05, head(0.36, 0, 'knob'), TIMBER, basis=np.stack([e, g, np.cross(e, g)], 1))
                c.lashing(path[-2], d, 0.36, 0.38, 4, 0.032, up=h.axis)


def planking(c, h):
    k = np.linspace(0.2, 1.0, 8)
    for s in (-1, 1):
        for j in range(7):
            m = (TIMBER, PALE, TIMBER, PALE, TIMBER, PALE, 'planks_red')[j]
            strake(c, h, s, k[j], k[j + 1], 0.55 + 0.018 * ((j * 5) % 4), 0.985, m, j + 20 * s)
        for j, t0, t1, m in ((1, 0.0, 0.54, PALE), (2, 0.04, 0.5, TIMBER), (4, 0.02, 0.27, PALE), (6, 0.0, 0.31, TIMBER)) if s < 0 else ((1, 0.0, 0.33, TIMBER), (2, 0.02, 0.28, PALE), (3, 0.08, 0.3, TIMBER), (5, 0.0, 0.22, PALE)):
            strake(c, h, s, k[j], k[j + 1], t0, t1, m, j * 3 + 50 * s, 0.05)
        rail = [h.at(t, 1.02, s, 0.06) for t in np.linspace(0.55, 0.985, 8)]
        c.path_beam(rail, 0.36, 0.26, TIMBER, 0.05)
        wale = [h.at(t, 0.6, s, 0.16) for t in np.linspace(0.56, 0.98, 7)]
        c.path_beam(wale, 0.2, 0.24, TIMBER, 0.05)
    keel = [h.world(0, -0.1, h.length * t) for t in (-0.02, 0.3, 0.6)]
    c.path_beam(keel, 0.6, 0.7, TIMBER, 0.08)


def prow(c, h):
    path = []
    for t in np.linspace(0, 1, 15):
        a = t * 1.62
        path.append(h.world(0, 0.4 + 10.4 * t ** 1.05, h.length * 0.93 + 3.5 * math.sin(a) - 0.8 * t * t))
    c.path_beam(path, 0.66, 1.25, TIMBER, 0.12, up=h.axis, width_at=lambda t: (1.12 - 0.42 * t, 1.12 - 0.5 * t))
    tip = unit(path[-1] - path[-2])
    horn(c, path[-1] - tip * 0.12, tip, h.axis, 2.5, 0.44, 0.62, TIMBER, 540, 26, 0.32, 0.9, 0.3)
    for i in (3, 5, 7, 9, 11):
        d = unit(path[i + 1] - path[i - 1])
        w = 1.12 - 0.5 * i / 14
        c.lashing(path[i], d, 0.72 * (1.12 - 0.42 * i / 14), 1.28 * w, 5, 0.05, up=h.axis)
    for s in (-1, 1):
        e = h.basis[:, 0] * s
        for i, size in ((6, 1.1), (10, 0.86)):
            d = unit(path[i + 1] - path[i - 1])
            spiral(c, path[i] + (path[i + 1] - path[i]) * 0.5 + e * 0.33, np.stack([np.cross(d, e), d, e], 1), size, 0.1, 'planks_white', 1.6, s > 0, 20, 0.2)


def foredeck(b, c, h):
    r = random.Random(5)
    n = 15
    t0, t1 = 0.655, 0.94
    level = lambda t: h.deep(t) * 0.72
    for i in range(n):
        t = t0 + (t1 - t0) * (i + 0.5) / n
        y = level(t)
        wide = h.half(t) * 0.93 - 0.1
        plank(c, h.world(-wide, y, h.length * t), h.world(wide, y, h.length * t), h.axis + (0, 0.12, 0), h.length * (t1 - t0) / n - 0.03, PALE, 0.09, dark=r.uniform(0, 0.25))
    y = level(t0)
    wide = h.half(t0) * 0.93
    c.beam(h.world(-wide, y - 0.18, h.length * t0), h.world(wide, y - 0.18, h.length * t0), 0.26, 0.34, TIMBER, 0.05)
    for q in np.linspace(-0.82, 0.82, 7):
        c.slab([(-0.42, 0), (0.42, 0), (0.42, y - 1.0), (-0.42, y - 1.0)], 0.1, PALE if round(q * 7) % 2 else TIMBER, 0.02, h.basis @ rotation(math.pi), h.world(q * wide, 0.8, h.length * (t0 + 0.012)), grain='y', dark=r.uniform(0, 0.2))
    ladder(c, h.world(-1.2, 1.2, h.length * t0 - 1.2), h.world(-1.2, y + 0.2, h.length * t0 - 0.1), 0.66, 8)
    top = h.world(h.half(0.74) * 0.98, level(0.74) + 0.55, h.length * 0.74)
    out = unit(h.basis[:, 0] * (1, 0, 1))
    foot = top + out * 6.6
    foot[1] = b.ground(foot[0], foot[2]) + 0.12
    way = [top - out * 0.9 + (0, 0.05, 0), top, top + (foot - top) * 0.45 + (0, -0.32, 0), top + (foot - top) * 0.82 + (0, -0.34, 0), foot, foot + out * 0.9]
    way = smooth(way, 0.9)
    c.path_beam(way, 1.05, 0.08, 'planks_yellow', 0.02)
    along = unit(np.cross(out, (0, 1, 0)))
    for s in (-1, 1):
        c.path_beam([p + along * s * 0.54 + (0, 0.13, 0) for p in way], 0.1, 0.34, 'planks_red', 0.03)
    for q in (2, 5):
        p = way[min(q, len(way) - 2)]
        for s in (-1, 1):
            f = p + along * s * 0.5
            c.log((f[0], b.ground(f[0], f[2]) - 0.4, f[2]), tuple(f - (0, 0.05, 0)), 0.09, 0.08, TIMBER, 7)
    rows, cols = 6, 6
    g = []
    for i in range(rows + 1):
        q = i / rows
        row = []
        for j in range(cols + 1):
            t = 0.63 + 0.19 * j / cols
            a = h.at(t, 1.02, -1, 0.2)
            e = a - out * 2.5
            e[1] = b.ground(e[0], e[2]) + 0.05
            row.append(a + (e - a) * q - (0, 0.45 * math.sin(math.pi * q), 0))
        g.append(row)
    for i in range(rows + 1):
        c.tube(g[i], 0.036, ROPE, 4, skew=0.7)
    for j in range(cols + 1):
        c.tube([g[i][j] for i in range(rows + 1)], 0.036, ROPE, 4, skew=0.7)
    return top


def roundel(c, art=0):
    a, k, e = (('matte_white', 'matte_black', 'paint_red'), ('matte_black', 'matte_white', 'paint_yellow'), ('paint_red', 'matte_white', 'matte_black'))[art]
    n = 20
    ring = lambda q, z: [(math.cos(-TAU * j / n) * q, math.sin(-TAU * j / n) * q, z) for j in range(n)]
    for (q0, z0), (q1, z1), m in (((0.62, -0.05), (0.62, 0.05), TIMBER), ((0.62, 0.05), (0.54, 0.08), TIMBER), ((0.54, 0.07), (0.4, 0.105), a), ((0.4, 0.105), (0.26, 0.13), k), ((0.26, 0.13), (0.13, 0.145), e)):
        c.rings([ring(q0, z0), ring(q1, z1)], m, caps=(False, False), faces_per_side=[list(range(n))])
    c.rings([ring(0.14, 0.13), ring(0.12, 0.2), ring(0.05, 0.24)], IRON, caps=(False, True), faces_per_side=[list(range(n))])
    for i in range(6):
        t = TAU * i / 6 + 0.3
        c.beam((math.cos(t) * 0.15, math.sin(t) * 0.15, 0.135), (math.cos(t) * 0.53, math.sin(t) * 0.53, 0.082), 0.045, 0.02, k if i % 2 else e, 0.0, up=(0, 0, 1), ends=False)


def rigging(b, c, h):
    foot = h.world(0.35, -0.2, h.length * 0.585)
    way = unit(np.array([0, 1, 0]) + h.basis[:, 0] * 0.13 + h.axis * 0.05)
    c.log(foot, foot + way * 9.8, 0.46, 0.35, TIMBER, 11, 4)
    c.log(foot + way * 9.0 + h.axis * 0.38, foot + way * 15.4 + h.axis * 0.38, 0.26, 0.13, TIMBER, 9, 2)
    c.lashing(foot + way * 9.4 + h.axis * 0.19, way, 0.9, 1.15, 7, 0.055, up=h.axis)
    c.lashing(foot + way * 3.0, way, 0.88, 0.88, 6, 0.05, up=h.axis)
    nest = foot + way * 12.4 + h.axis * 0.2
    c.lathe([(0.42, -0.6), (1.2, -0.05), (1.3, 0.1), (1.34, 0.95), (1.24, 0.98), (1.16, 0.12), (0.4, 0.1)], PALE, 14, tuple(nest))
    for q in (0.12, 0.82):
        c.tube([tuple(nest + (math.cos(a) * 1.35, q, math.sin(a) * 1.35)) for a in np.linspace(0, TAU, 15)[:-1]], 0.05, IRON, 4, closed=True)
    across = unit(np.cross((0, 1, 0), h.axis))
    yard = foot + way * 11.0 + h.axis * 0.75
    spar = [yard + across * q + (0, 0.028 * q * q, 0) for q in (-5.4, -2.7, 0, 2.7, 5.4)]
    c.path_beam(spar, 0.34, 0.38, TIMBER, 0.08, width_at=lambda t: 0.62 + 0.6 * math.sin(math.pi * t))
    for s, p in ((-1, spar[0]), (1, spar[-1])):
        horn(c, p, across * s + (0, 0.25, 0), (0, 1, 0), 0.7, 0.2, 0.22, TIMBER, 400, 13)
    for q in np.linspace(-4.2, 4.2, 7):
        c.lashing(yard + across * q + (0, 0.028 * q * q - 0.02, 0), across, 0.4, 0.42, 2, 0.04)
    c.lashing(yard - h.axis * 0.2, way, 0.8, 1.0, 5, 0.05, up=h.axis)
    turn = math.atan2(h.axis[0], h.axis[2])
    b.point('flag', tuple(yard + h.axis * 0.24 - (0, 0.16, 0)), turn, width=9.2, height=5.4, color='#17161a', style='banner', emblem='dot')
    for s in (-1, 1):
        for q in (0.44, 0.51, 0.575):
            a = h.at(q, 1.12, s, 0.1)
            a[1] = max(a[1], b.ground(a[0], a[2]) + 0.2)
            c.tube([a, foot + way * 10.4], 0.034, ROPE, 4, skew=0.7)
        a, d = h.at(0.44, 1.12, s, 0.1), h.at(0.575, 1.12, s, 0.1)
        for t in np.linspace(0.08, 0.8, 8):
            c.tube([a + (foot + way * 10.4 - a) * t, d + (foot + way * 10.4 - d) * t], 0.022, ROPE, 4)
        end = foot + h.axis * s * 11.5 + across * 1.0
        end[1] = b.ground(end[0], end[2]) + 0.1 if s < 0 else h.at(0.95, 1.0, 1)[1]
        c.tube(sag(foot + way * 14.6, end, 0.6, 7), 0.04, ROPE, 4, skew=0.7)
    b.point('flag', tuple(foot + way * 15.5 + h.axis * 0.38), 0.5, width=4.2, height=1.5, color='#c23a26', style='pennant')
    b.point('perch', tuple(spar[0] + (0, 0.35, 0)), 0)
    b.collider('cylinder', (foot[0], b.ground(foot[0], foot[2]) + 2, foot[2]), radius=0.55, height=4.2, surface='wood')
    return foot, way


def ship(b):
    h = Hull(b)
    c = b.clay('navio', 103)
    ribs(c, h)
    planking(c, h)
    prow(c, h)
    top = foredeck(b, c, h)
    rigging(b, c, h)
    for i in range(3):
        b.model(f'rodela_{i}', lambda q: roundel(q, i), reach=200, seed=120 + i)
    for s in (-1, 1):
        for i, t in enumerate(np.linspace(0.60, 0.90, 5)):
            if s > 0 and 0.7 < t < 0.78:
                continue
            p, d = h.at(t, 0.93, s, 0.16), h.basis[:, 0] * s + h.axis * -0.18 * (t - 0.5)
            b.place(f'rodela_{i % 3}', tuple(p), math.atan2(d[0], d[2]), 1.0)
    turn = heading(h.axis[0], h.axis[2])
    for s in (-1, 1):
        a, d = h.at(0.57, 0.62, s), h.at(0.95, 0.62, s)
        mid = (a + d) / 2
        b.collider('box', (mid[0], b.ground(mid[0], mid[2]) + 1.6, mid[2]), half=(0.3, 1.8, float(np.linalg.norm((d - a)[[0, 2]])) / 2), yaw=heading(*(d - a)[[0, 2]]), surface='wood')
        for lo, hi in (((0.02, 0.5),) if s < 0 else ((0.02, 0.31),)):
            a, d = h.at(lo, 0.7, s), h.at(hi, 0.7, s)
            mid = (a + d) / 2
            b.collider('box', (mid[0], b.ground(mid[0], mid[2]) + 1.2, mid[2]), half=(0.24, 1.4, float(np.linalg.norm((d - a)[[0, 2]])) / 2), yaw=heading(*(d - a)[[0, 2]]), surface='wood')
    p = h.world(0, 0, h.length * 0.66)
    b.collider('box', (p[0], b.ground(p[0], p[2]) + 1.6, p[2]), half=(3.4, 1.8, 0.25), yaw=turn, surface='wood')
    p = h.world(0, 0, h.length * 1.03)
    b.collider('cylinder', (p[0], b.ground(p[0], p[2]) + 2.0, p[2]), radius=0.9, height=4.4, surface='wood')
    start = np.array([SHIP[0], 0, SHIP[1]]) - h.axis * 10.2
    end = ramp(b, c, (start[0], b.ground(start[0], start[2]) - 0.015, start[2]), turn, 7.0, 4.6, 1.75, 21, ('planks_white', 'planks_red', 3))
    b.point('ramp', tuple(end), turn)
    hit = np.array([SHIP[0], 0, SHIP[1]]) + h.axis * 2.6
    b.point('spark', (hit[0], end[1] + 1.25, hit[2]))
    r = random.Random(12)
    for i in range(9):
        t = r.uniform(-0.05, 0.9)
        p = np.array([SHIP[0], 0, SHIP[1]]) + h.axis * h.length * t + h.side * r.choice((-1, 1)) * r.uniform(5.6, 8.4)
        a = r.uniform(0, TAU)
        d = np.array([math.cos(a), 0, math.sin(a)]) * r.uniform(0.8, 1.7)
        g = b.ground(p[0], p[2])
        c.beam(p - d + (0, g + 0.02, 0), p + d + (0, g + r.uniform(0.05, 0.4), 0), 0.34, 0.09, PALE if i % 2 else TIMBER, 0.02, wobble=0.03)
    deck_ = h.world(0.6, h.deep(0.8) * 0.72 + 0.09, h.length * 0.8)
    b.spot(tuple(deck_), turn + math.pi, 'wave')
    q = top + unit(h.basis[:, 0] * (1, 0, 1)) * 8.6
    b.spot((q[0], b.ground(q[0], q[2]), q[2]), heading(*(-h.basis[:, 0])[[0, 2]]), 'clap')
    q = np.array([SHIP[0], 0, SHIP[1]]) + h.axis * 6 - h.side * 8.2
    b.spot((q[0], b.ground(q[0], q[2]), q[2]), heading(*h.side[[0, 2]]), 'photo')
    sand = b.clay('areia do navio', 104, shadow=False)
    for s, t, rx, rz, k in ((-1, 0.8, 5.0, 2.4, 0.85), (1, 0.86, 4.2, 2.2, 0.7), (-1, 0.32, 4.6, 2.0, 0.6), (1, 0.14, 3.6, 1.9, 0.6), (0, 1.05, 3.4, 3.0, 0.8), (0, 0.6, 3.2, 2.0, 0.35)):
        p = h.world(s * (h.half(t) * 0.85), 0, h.length * t)
        mound(b, sand, p[0], p[2], rx, rz, k, math.atan2(-h.axis[2], h.axis[0]), int(t * 100) + s, 18, 0.1)
