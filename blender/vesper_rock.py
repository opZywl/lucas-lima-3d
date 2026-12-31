from vesper_bridge import *


def shore(k):
    c = Clay(71)
    rng = random.Random(8)
    edge, _ = even(curve(ISLE + ISLE[:1], 1.0), 4.4)
    n = outward(edge)
    skip = [(257, 131), (333, 130), (285, 87)]
    calm = [(274.1, 88.5, 5.4), (256.6, 106.8, 5.6), (263.6, 87.2, 5.6), (262.0, 81.0, 5.0)]
    for q, ((x, z), m) in enumerate(zip(edge, n)):
        if min(math.hypot(x - a, z - b) for a, b in skip) < 6.5:
            continue
        if math.hypot(x - DRUM[0], z - DRUM[1]) < 15 and rng.random() < 0.6:
            continue
        way = rng.uniform(3.4, 6.4)
        px, pz = x + m[0] * way, z + m[1] * way
        big = rng.uniform(2.2, 4.2)
        tall = rng.uniform(2.6, 8.4)
        into = Clay(1) if any(math.hypot(px - a, pz - b) < r for a, b, r in calm) else c
        boulder(into, (px, 12.4, pz), (big, tall + 2.4, big * rng.uniform(0.8, 1.15)), CLIFF, 7, 4)
        if rng.random() < 0.62:
            boulder(into, (px, 12.4 + (tall + 2.4) * 0.7, pz), (big * 0.74, (tall + 2.4) * 0.36, big * 0.74), MOSS, 7, 3, 0.1)
        if rng.random() < 0.7:
            far = way + rng.uniform(2.2, 4.4)
            small = rng.uniform(0.9, 1.9)
            boulder(into, (x + m[0] * far + rng.uniform(-2, 2), 13.6, z + m[1] * far + rng.uniform(-2, 2)), (small, rng.uniform(1.8, 2.8), small), CLIFF, 6, 3)
    k.clay(c, 'pedras')


PIT = (277.8, 308.2, 134.05, 136.95)
GRATES = ((262.6, 271.4), (315.0, 325.4))
SLOT = 1.32


def cutting(k, opened=False):
    c = Clay(72)
    p = rails(119, 170, 2)
    n = outward(p, (296, 400))
    for sign in (1, -1):
        rows = [np.stack([p[:, 0] + n[:, 0] * 3.3 * sign, np.full(len(p), y), p[:, 1] + n[:, 1] * 3.3 * sign], 1) for y in (24.5, 27.6, 30.6)]
        c.sheet(np.stack(rows), RUBBLE, (-n[len(p) // 2, 0] * sign, 0, -n[len(p) // 2, 1] * sign))
    def span(a, b):
        xs = np.linspace(a, b, max(2, int((b - a) / 2.4) + 1))
        return np.stack([xs, np.interp(xs, p[:, 0], p[:, 1])], 1), np.stack([np.interp(xs, p[:, 0], n[:, j]) for j in (0, 1)], 1)

    flat = lambda q: np.stack([q[:, 0], np.full(len(q), 30.55), q[:, 1]], 1)
    for a, b in ((259.6, GRATES[0][0]), (GRATES[0][1], PIT[0]), (PIT[1], GRATES[1][0]), (GRATES[1][1], p[-1, 0])) if opened else ((259.6, p[-1, 0]),):
        m, o = span(a, b)
        c.sheet(np.stack([flat(m + o * v) for v in (-3.3, 0, 3.3)]), FOOT, (0, -1, 0))
    for a, b in GRATES if opened else ():
        m, o = span(a, b)
        for s in (-1, 1):
            c.sheet(np.stack([flat(np.c_[m[:, 0], m[:, 1] + s * SLOT]), flat(m + o * 3.3 * (s if o[0, 1] > 0 else -s))]), FOOT, (0, -1, 0))
    if opened:
        m, o = span(PIT[0], PIT[1])
        for v, z in ((3.3, PIT[2]), (-3.3, PIT[3])):
            c.sheet(np.stack([flat(m + o * v), flat(np.stack([m[:, 0], np.full(len(m), z)], 1))]), FOOT, (0, -1, 0))
    for x in np.arange(263.0, 325.0, 4.4):
        i = int(np.argmin(np.abs(p[:, 0] - x)))
        a, b = p[i] - n[i] * 3.25, p[i] + n[i] * 3.25
        path = [(a[0], 26.6, a[1]), (a[0] * 0.94 + b[0] * 0.06, 29.4, a[1] * 0.94 + b[1] * 0.06), (a[0] * 0.8 + b[0] * 0.2, 30.45, a[1] * 0.8 + b[1] * 0.2), (a[0] * 0.2 + b[0] * 0.8, 30.45, a[1] * 0.2 + b[1] * 0.8), (a[0] * 0.06 + b[0] * 0.94, 29.4, a[1] * 0.06 + b[1] * 0.94), (b[0], 26.6, b[1])]
        for part in ((path[:3], path[3:]) if opened and PIT[0] < x < PIT[1] else (path,)):
            c.rail(part, 0.7, 0.36, TRIM, (1, 0, 0), 0.08, skip=(4, 5, 6))
    for j, x in enumerate(np.arange(263.0, 332.0, 7.2)):
        i = int(np.argmin(np.abs(p[:, 0] - x)))
        for sign in ((1, -1)[j % 2],):
            q = p[i] + n[i] * 3.15 * sign
            way = math.atan2(*(-n[i] * sign))
            lantern(c, (q[0] + math.sin(way) * 0.42, 27.7, q[1] + math.cos(way) * 0.42), 0.7)
            k.lamp((q[0] + math.sin(way) * 0.9, 28.3, q[1] + math.cos(way) * 0.9), LAMPLIGHT, 130, 0.3)
    k.clay(c, 'corte')


def ground(k, opened=False):
    c = Clay(73)
    zs = np.linspace(93.5, 126.0, 14)
    west = np.array([(278.5, 94.8), (272.0, 95.4), (267.5, 98.0), (262.2, 104.6), (259.9, 111.0), (258.8, 117.0), (258.8, 124.0), (259.0, 128.0)])
    east = np.array([(297.5, 90.0), (306.0, 91.4), (318.4, 94.4), (326.0, 100.0), (331.0, 110.0), (333.0, 120.0), (333.0, 128.0)])
    rows = []
    for z in zs:
        a, b = np.interp(z, west[:, 1], west[:, 0]) + 0.4, np.interp(z, east[:, 1], east[:, 0]) - 0.4
        x = np.linspace(a, b, 27)
        rows.append(np.stack([x, np.array([max(k.ground(q, z) + 0.05, 31.03) if k.ground(q, z) > 30.9 or abs(q - 289.5) > 4.6 else k.ground(q, z) + 0.05 for q in x]), np.full(27, z)], 1))
    c.sheet(np.stack(rows), PAVE, (0, 1, 0))
    deck = lambda a, b, zs_: c.sheet(np.stack([np.stack([np.linspace(a, b, max(2, int((b - a) / 2.4))), np.full(max(2, int((b - a) / 2.4)), 31.03), np.full(max(2, int((b - a) / 2.4)), z)], 1) for z in zs_]), PAVE, (0, 1, 0))
    if opened:
        line = rails(119, 170)
        full = (126.0, 129.0, 132.5, 136.0, 139.5, 143.0)
        for a, b, stops in ((260.6, HALL[0], GRATES[0]), (HALL[1], 328.6, GRATES[1])):
            deck(a, stops[0], full)
            deck(stops[1], b, full)
            grate(k, c, line, *stops)
        deck(HALL[0], HALL[1], (126.0, HALL[2] + 0.1))
    else:
        deck(260.6, 328.6, (126.0, 129.0, 132.5, 136.0, 139.5, 143.0))
    south = np.array([(262.0, 143.0), (263.0, 150.0), (274.0, 160.5), (292.0, 165.0)])
    rows = []
    for z in np.linspace(143.0, 163.0, 8):
        a, b = np.interp(z, south[:, 1], south[:, 0]), np.interp(z, [143.0, 150.0, 156.0, 163.0], [328.0, 324.0, 318.0, 308.0])
        x = np.linspace(a, b, 20)
        rows.append(np.stack([x, np.full(20, 31.03), np.full(20, z)], 1))
    c.sheet(np.stack(rows), PAVE, (0, 1, 0))
    x, z = ORRERY
    star(c, x, z, 8.6, 16, SLAB, 31.05, 0.62, 0.0)
    star(c, x, z, 8.2, 8, FOOT, 31.065, 0.42, TAU / 16)
    star(c, x, z, 8.2, 8, TRIM, 31.08, 0.34, 0.0)
    a = np.linspace(0, TAU, 49)
    for r0, r1, m in ((8.8, 9.5, FOOT), (9.5, 9.8, TRIM)):
        c.sheet(np.stack([np.stack([x + np.sin(a) * r, np.full(49, 31.055), z + np.cos(a) * r], 1) for r in (r0, r1)]), m, (0, 1, 0))
    k.clay(c, 'chao', floor=True, shadow=False)
    k.collider('box', (294.6, 30.52, 134.9), half=(34.2, 0.5, 7.6))


def grate(k, c, line, a, b):
    xs = np.linspace(a, b, max(3, int((b - a) / 2.2) + 1))
    zs = np.interp(xs, line[:, 0], line[:, 1])
    row = lambda z, y=31.03: np.stack([xs, np.full(len(xs), y), z], 1)
    for s, far in ((-1, 126.0), (1, 143.0)):
        edge = zs + s * SLOT
        c.sheet(np.stack([row(lerp(far, edge, t)) for t in (0, 0.5, 1)]), PAVE, (0, 1, 0))
        c.sheet(np.stack([row(edge, 30.55), row(edge)]), BLOCK, (0, 0, -s))
        c.rail(row(edge + s * 0.12, 31.05), 0.28, 0.06, BRASS, (0, 1, 0), 0.02, caps=(False, False), skip=(6, 7, 0))
        c.rail(row(zs + s * SLOT / 3, 31.01), 0.09, 0.1, BRASS, (0, 1, 0), 0.02, caps=(False, False), skip=(6, 7, 0))
    for x, s in ((a, 1), (b, -1)):
        z = float(np.interp(x, line[:, 0], line[:, 1]))
        ends = np.array([[(x, y, z - SLOT), (x, y, z + SLOT)] for y in (30.55, 31.03)])
        c.sheet(ends, BLOCK, (s, 0, 0))
        c.rail([(x - s * 0.12, 31.05, z - SLOT - 0.26), (x - s * 0.12, 31.05, z + SLOT + 0.26)], 0.28, 0.06, BRASS, (0, 1, 0), 0.02, skip=(6, 7, 0))
    for x in np.linspace(a, b, int((b - a) / 0.95) + 1)[1:-1]:
        z = float(np.interp(x, line[:, 0], line[:, 1]))
        c.rail([(x, 31.01, z - SLOT), (x, 31.01, z + SLOT)], 0.12, 0.12, BRASS, (0, 1, 0), 0.02, caps=(False, False), skip=(6, 7, 0))
    glass = Clay(74)
    glass.sheet(np.stack([row(zs + s * SLOT, 31.052) for s in (-1, 1)]), 'glass_clear', (0, 1, 0))
    k.clay(glass, 'interior:vidro', shadow=False, detail=True)


def star(c, x, z, r, points, m, y, inner, turn_):
    a = np.arange(points * 2) * math.pi / points + turn_
    k = np.where(np.arange(points * 2) % 2, inner, 1.0) * r
    ring = np.stack([x + np.sin(a) * k, np.full(len(a), y), z + np.cos(a) * k], 1)
    mid = np.array((x, y, z))
    patch(c, np.vstack([ring, mid]), [(q, (q + 1) % len(a), len(a)) for q in range(len(a))], m, (0, 1, 0))
