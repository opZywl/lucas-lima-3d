from natal_rink import *
from natal_ground import drape, ribbon_ground, PAVE

PAIRS = ((-37.0, -321.9, -332.4), (-54.5, -321.3, -331.6), (36.0, -321.6, -332.2), (50.5, -320.8, -331.9))
GATES = ((0.0, -300.8, 0.0, 6.5), (-62.5, -325.4, -math.pi / 2, 6.1), (62.2, -325.5, math.pi / 2, 6.1))


def gate_proto(v):
    c = Clay(61)
    slab(c, (1.96, 0.5, 1.96), (0, -0.2, 0), STONE, 0.07, skip=())
    slab(c, (1.66, 0.62, 1.66), (0, 0.28, 0), STONE, -0.05, skip=())
    slab(c, (1.36, 0.4, 1.36), (0, 0.88, 0), STONE, 0.05, skip=())
    mound(c, 0, 0, 0, 1.75, 1.6, 0.36, 0.3, 11, 2, 9)
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        dollop(c, (sx * 0.62, 1.24, sz * 0.62), 0.24, 0.16, 6)
    c.beam((0, 1.2, 0), (0, 5.2, 0), 0.8, 0.8, WOOD, c=0.13, step=1.4, taper=0.84, caps=(False, False))
    for y in (1.5, 3.2, 4.85):
        band(c, 0, y, 0, 0.8 * lerp(1, 0.86, (y - 1.2) / 4), 0.8 * lerp(1, 0.86, (y - 1.2) / 4), 0.17, GOLD, studs=False)
    for yaw in (0.0, math.pi):
        with c.at(yaw=yaw):
            knot(c, (0, 2.36, 0.4), 0.33, GOLD, 0.1, 0.08, 18)
    horn(c, (-1.85, 4.5, 0), (1.85, 4.5, 0), 0.32, 0.32, lift=0.36)
    for sx in (-1, 1):
        bent(c, (sx * 0.3, 3.45, 0), (sx * 1.12, 4.38, 0), 0.18, 0.2, (sx * 0.2, -0.18, 0), WOOD, n=5, plain=True)
        loaf(c, [(sx * 0.5, 4.67, 0), (sx * 0.95, 4.67, 0), (sx * 1.45, 4.7, 0)], 0.34, 0.18, slim=True)
    c.box((1.36, 0.17, 1.36), (0, 5.14, 0), WOOD, c=0.04)
    c.box((0.74, 0.98, 0.74), (0, 5.3, 0), GLOW, c=0.03)
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        bar(c, (sx * 0.5, 5.28, sz * 0.5), (sx * 0.5, 6.34, sz * 0.5), 0.17, 0.17, WOOD)
    for q in range(4):
        with c.at(yaw=q * math.pi / 2):
            c.box((0.06, 1.0, 0.05), (0, 5.3, 0.4), WOOD, c=0.0)
            c.box((0.8, 0.06, 0.05), (0, 5.74, 0.4), WOOD, c=0.0, along='x')
            c.box((1.16, 0.16, 0.16), (0, 6.24, 0.5), WOOD, c=0.03, along='x')
    slope = swoop(1.12, 1.5, 1.5, 0.3, 7, 0.05)
    slope = Slope(slope.p + (0, 6.32 - slope.p[-1, 1]))
    cone(c, slope, 3, 12, 1, 0.3, 0.42, 0.5, 0.2, eave=0.18)
    finial(c, (0, float(slope.p[0, 1]) - 0.1, 0), 0.95)
    v.proto('marco', c, reach=240, solids=[{'shape': 'cylinder', 'at': (0, 2.6, 0), 'radius': 0.86, 'height': 5.2, 'surface': 'stone'}])


def gates(v):
    for q, (x, z, yaw, half) in enumerate(GATES):
        way = np.array((math.cos(yaw), -math.sin(yaw)))
        tops = []
        for side in (-1, 1):
            px, pz = np.array((x, z)) + way * half * side
            y = v.terrain.height(px, pz)
            v.place('marco', (px, y, pz), yaw)
            for sx in (-1, 1):
                lx, lz = np.array((px, pz)) + way * 1.62 * sx
                v.place('lampiao', (lx, y + 4.42, lz), yaw, 1.15)
                v.lamp((lx, y + 3.2, lz), WARM, 46, 0.25)
            tops.append(np.array((px, y + 6.1, pz)) - np.array((way[0], 0, way[1])) * side * 0.7)
            for face_ in (0.0, math.pi):
                nx, nz = math.sin(yaw + face_), math.cos(yaw + face_)
                v.point('flag', (px + nx * 0.62, y + 4.38, pz + nz * 0.62), yaw + face_ + math.pi, width=0.95, height=2.3, color='#8f1a1d' if side < 0 else '#1f4a33', style='banner')
        hang(v, 'varal', tops[0], tops[1], 10.0)


def masts(v):
    for a in plan.RING:
        x, z = polar(a, 25.4)
        top = mast(v, x, z, facing(x, z), 85, LEVEL)
        v.place('raio', tuple(float(k) for k in top), facing(x, z) - math.pi / 2)
        plan.TOPS.append(top)
    for a, b in zip(plan.TOPS, plan.TOPS[1:] + plan.TOPS[:1]):
        hang(v, 'varal', a, b, 10.0, -0.1)
    for x, z0, z1 in PAIRS:
        a, b = (mast(v, x, z, 0.0, 80) for z in (z0, z1))
        hang(v, 'varal', a, b, 10.0)
        for z, way in ((z0, -1), (z1, 1)):
            v.point('flag', (x, v.terrain.height(x, z) + 4.5, z + way * 0.02), math.pi / 2, width=0.8, height=1.7, color='#8f1a1d', style='banner')


def street_lamps(v):
    ways = (
        (-6.1, -292.0, -2, -292), (12.6, -286.5, 7, -286), (12.4, -273.4, 7, -273), (14.0, -280.6, 8, -280), (8.2, -261.6, 2.5, -262.5),
        (-27.4, -357.2, -30, -353), (-39.2, -353.0, -37.0, -357.5), (-43.8, -366.4, -46, -363), (39.4, -339.2, 38, -343.6), (47.0, -350.6, 48, -346), (62.0, -341.2, 57.6, -341.4),
        (-3.6, -364.4, 0, -364), (3.6, -371.2, 0, -371), (22.2, -355.4, 18.4, -358)
    )
    for x, z, tx, tz in ways:
        if plan.lane_gap(x, z) < 0.35:
            continue
        lamp_post(v, x, z, facing(x, z, tx, tz) - math.pi / 2, 85)


def streak(v, c, p, half, seed, m=PACKED, lift=0.045, rough=0.34):
    p = np.asarray(p, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    wob = Wobble(seed)
    k = np.array([-1.0, -0.66, 0.66, 1.0]) if half < 0.6 else np.array([-1.0, -0.76, 0.0, 0.76, 1.0])
    rise = np.where(np.abs(k) > 0.9, -0.018, 0.034 + 0.016 * (np.abs(k) < 0.1))
    u = np.linspace(0, 1, len(p))
    half = half * np.clip(np.sin(u * math.pi), 0, 1) ** 0.45 + 0.03
    end = np.clip(np.minimum(u, 1 - u) * 9, 0, 1)
    rows = []
    for i, q in enumerate(p):
        lo, hi = (half[i] * (1 + rough * float(wob(i * 0.9, s * 3))) for s in (-1, 1))
        rows.append(q + n[i] * np.where(k < 0, k * lo, k * hi)[:, None])
    g = drape(v, np.array(rows), lift)
    g[..., 1] += np.where(rise > 0, rise * (0.3 + 0.7 * end[:, None]), rise)
    c.sheet(g, m, (0, 1, 0))


def snow_on_roads(v):
    c = Clay(330)
    rng = random.Random(12)
    q = 0
    for r, half, low, high, gap in ((19.0, 0.42, 14, 40, 4), (23.9, 1.0, 16, 34, 5), (14.9, 0.75, 14, 34, 8), (9.5, 1.2, 20, 44, 6), (16.6, 0.3, 8, 18, 26), (21.6, 0.3, 8, 18, 24)):
        a = rng.uniform(0, 30)
        stop = a + 356
        while a < stop - low:
            wide = rng.uniform(low, high)
            k = np.radians(np.linspace(a, min(a + wide, stop), max(4, int(wide * r * 0.0175 / 1.5))))
            rr = r + rng.uniform(-0.15, 0.15)
            streak(v, c, np.stack([np.sin(k) * rr, -330 + np.cos(k) * rr], 1), half * rng.uniform(0.75, 1.2), 600 + q, PACKED if q % 3 else SNOW, 0.045 + 0.0006 * (q % 9))
            a += wide + rng.uniform(1, gap)
            q += 1
    ways = plan.lanes()
    for name, cut in (('entrada', (2, 24)), ('oeste', (2, 40)), ('leste', (2, 40)), ('salao', (0, 99)), ('estacao', (0, 99)), ('patio', (0, 99)), ('torre', (0, 99))):
        points, wide = ways[name]
        p = plan.spline(points, 1.5) if len(points) > 2 else np.linspace(points[0], points[1], max(2, int(math.dist(*points) / 1.5)))
        if name == 'entrada':
            p = p[(p[:, 1] < -262.5) & (p[:, 1] > -304)]
        elif name in ('oeste', 'leste'):
            p = p[np.abs(p[:, 0]) < 66]
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        n = np.stack([-t[:, 1], t[:, 0]], 1)
        for off, half in ((0.0, 0.42), (-(wide - 0.75), 0.85), (wide - 0.75, 0.85)):
            i = rng.randint(0, 2)
            while i < len(p) - 4:
                long = rng.randint(5, 12)
                part = p[i:i + long] + n[i:i + long] * (off + rng.uniform(-0.2, 0.2))
                if len(part) >= 4:
                    streak(v, c, part, half * rng.uniform(0.7, 1.15), 700 + q, PACKED if q % 3 else SNOW, 0.036 + 0.0006 * (q % 9))
                    q += 1
                i += long + rng.randint(0, 2)
    v.clay(c, 'neve_pisada', floor=True, shadow=False)


def threshold(v):
    c = Clay(331)
    rng = random.Random(8)
    ends = (((2.05, -261.4), (0.42, 0.91), 4.9), ((-65.4, -325.0), (-0.98, 0.17), 4.3), ((65.4, -325.2), (0.98, 0.15), 4.5))
    for (x, z), (tx, tz), half in ends:
        n = int(half * 2 / 1.1)
        for row in (0, 1):
            for q in range(n + row):
                off = lerp(-half, half, (q + 0.5 - 0.5 * row) / n)
                px, pz = x - tz * off + tx * row * 0.75, z + tx * off + tz * row * 0.75
                y = v.terrain.height(px, pz)
                e = 0.6
                pitch = math.atan2(v.terrain.height(px + tx * e, pz + tz * e) - v.terrain.height(px - tx * e, pz - tz * e), 2 * e)
                c.slab((1.02 * rng.uniform(0.92, 1.0), 0.3, 0.7), (px, y - 0.25 + rng.uniform(0, 0.015), pz), STONE, yaw=math.atan2(tx, tz), pitch=-pitch)
    v.clay(c, 'soleira', floor=True, shadow=False)


def fir_lights(v):
    c = Clay(62)
    n = 46
    k = np.linspace(0, 1, n)
    y = 0.55 + 4.25 * k ** 0.86
    r = 1.16 * (1 - (y / 5.15)) ** 0.82 + 0.05
    a = k * TAU * 6.4
    for q in range(n):
        gem(c, (math.sin(a[q]) * r[q], y[q], math.cos(a[q]) * r[q]), 0.066, (BULB, BULB, 'bulb_red')[q % 3])
    c.lathe_at((0, 4.9, 0), [(0.02, 0), (0.17, 0.2), (0.02, 0.44)], BULB, 5)
    v.proto('pisca', c, reach=190, shadow=False)


def firs(v, room):
    fir_lights(v)
    rng = random.Random(73)
    fixed = [(-9.6, -308.6, 0.72), (10.6, -309.4, 0.66), (-9.2, -296.2, 0.86), (15.6, -287.2, 0.92), (-4.6, -286.6, 0.7), (-5.0, -272.4, 0.9), (17.8, -274.8, 1.0)]
    made = 0
    spots = list(fixed)
    for _ in range(6000):
        if len(spots) >= 30:
            break
        x, z = rng.uniform(-68, 72), rng.uniform(-394, -268)
        if math.hypot(x, z + 330) < 27 or v.terrain.slope(x, z) > 24:
            continue
        g = room.gap(x, z)
        if 1.25 < g < 3.4 and room.under_rail(x, z) > 3.2 and all(math.hypot(x - a, z - b) > 9.5 for a, b, _ in spots):
            spots.append((x, z, rng.uniform(0.6, 1.02)))
    for x, z, k in spots:
        if room.gap(x, z) < 0.6 or room.under_rail(x, z) < 2.4:
            continue
        yaw = rng.uniform(0, TAU)
        v.plant('fir_small', x, z, yaw, k)
        v.place('pisca', (x, v.terrain.height(x, z) - 0.06, z), yaw, k)
        if plan.lane_gap(x, z) < 4.5:
            v.collider('cylinder', (x, v.terrain.height(x, z) + 1.0, z), radius=0.3, height=2.0, surface='wood')
        v.lamp((x + 0.5, v.terrain.height(x, z) + 1.0, z + 0.9), WARM, 26, 0.3)
        room.take(x, z, 1.1 * k + 0.2)
        made += 1
    return made


def jump(v):
    way = np.array((-0.88, -0.475))
    way /= np.linalg.norm(way)
    x, z = -50.9, -368.7
    yaw = math.atan2(way[0], way[1])
    long, high, half = 6.4, 1.15, 1.8
    y0 = v.terrain.height(x, z)
    s = Site(v, 'rampa', (x, z), yaw, 1301, y=y0)
    c = s.c
    k = np.linspace(0, 1, 9)
    lift = high * k ** 1.35
    base = np.array([s.ground(0, q * long) for q in k])
    top = lift
    grid = np.array([[(sx * half * (1.0 if abs(sx) < 1 else 1.04), float(h) + (0.03 if abs(sx) < 1 else -0.04), q * long) for sx in (-1, -0.5, 0, 0.5, 1)] for q, h in zip(k, top)])
    c.sheet(grid, PACKED, (0, 1, 0))
    for sx in (-1, 1):
        edge = grid[:, 0 if sx < 0 else 4]
        foot = np.array([(sx * (half + 0.45 + 0.5 * q), min(-0.12, float(b) - 0.15), q * long) for q, b in zip(k, base)])
        c.sheet(np.array([foot, (foot + edge) / 2 + (sx * 0.16, 0.12, 0), edge]), SNOW, (sx, 0.4, 0))
    lipped = grid[-1]
    foot = np.stack([lipped[:, 0] * 1.24, np.full(5, float(base[-1]) - 0.2), lipped[:, 2] + 0.25], 1)
    c.sheet(np.array([foot, lipped]), SNOW, (0, 0, 1))
    for sx in (-1, 1):
        c.rail([(sx * (half + 0.35), 0.1, 0.3), (sx * (half + 0.35), 1.7, 0.3)], 0.16, 0.16, WOOD, (0, 0, 1), profile=FLAT, caps=(False, True))
        c.face([(sx * (half + 0.35), 1.7, 0.3), (sx * (half + 0.35), 1.18, 0.3), (sx * (half + 1.15), 1.44, 0.3)], 'cloth_red', (0, 0, -1))
        c.face([(sx * (half + 0.35), 1.7, 0.31), (sx * (half + 0.35), 1.18, 0.31), (sx * (half + 1.15), 1.44, 0.31)], 'cloth_red', (0, 0, 1))
    for a, b in zip(range(0, 8, 2), range(2, 9, 2)):
        p, q = np.array((k[a] * long, top[a])), np.array((k[b] * long, top[b]))
        pitch = math.atan2(q[1] - p[1], q[0] - p[0])
        mid = (p + q) / 2
        at = s.to(0, mid[1] - 0.15 * math.cos(pitch), mid[0] + 0.15 * math.sin(pitch))
        v.collider('box', at, half=(half, 0.15, float(np.linalg.norm(q - p)) / 2 + 0.03), yaw=yaw + math.pi, pitch=pitch, surface='snow')
    tip = s.to(0, high, long)
    v.point('ramp', tip, yaw + math.pi)
    return s, tip
