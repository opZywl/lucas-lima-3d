from mistico_props import *

PAVE = 'cobble'
WALK = 'concrete_floor'
KERB = BLOCKS
SQUARE_Y = 25.4


def strip(v, c, road, s0, s1, offs, lifts, m, step=1.5, wild=0.0, seed=1):
    s = np.linspace(s0, s1, max(2, int(round((s1 - s0) / step)) + 1))
    offs, lifts = np.asarray(offs, float), np.asarray(lifts, float)
    wob = Wobble(seed)
    rows = []
    for q in s:
        o = offs.copy()
        if wild:
            far = np.argmax(np.abs(o))
            o[far] += np.sign(o[far]) * wild * float(wob(q * 0.45, seed * 1.7))
        rows.append(road.side(q, o))
    g = drape_on(v, np.array(rows))
    g[..., 1] += lifts
    c.sheet(g, m, (0, 1, 0))


def crossing(road, r=12.7, at=SQUARE):
    s = np.linspace(0, road.length, 1200)
    d = np.hypot(*(road.at(s) - np.array(at)).T)
    near = s[d < r]
    return float(near.min()), float(near.max())


def street(v):
    a, b = crossing(ROW)
    c = Clay(900)
    for q, (s0, s1) in enumerate(((5.2, a + 0.5), (b - 0.5, ROW.length - 4.6))):
        strip(v, c, ROW, s0, s1, np.linspace(-3.2, 3.2, 7), np.full(7, 0.04), PAVE, 1.5)
        for side in (-1, 1):
            strip(v, c, ROW, s0, s1, np.array((3.14, 3.2, 3.5, 3.56)) * side, (0.02, 0.088, 0.088, 0.055), KERB, 1.5)
            strip(v, c, ROW, s0, s1, np.array((3.5, 4.1, 4.7, 5.2)) * side, (0.066, 0.066, 0.066, -0.03), WALK, 1.5, 0.22, 11 + q * 2 + side)
    v.clay(c, 'rua', floor=True, shadow=False)
    c = Clay(901)
    star(c, (0, 0.045, 0), 0.17, STARRY, 0.22, pitch=-math.pi / 2)
    v.proto('estrela_chao', c, reach=150, shadow=False)
    for s0, s1 in ((8, a), (b, ROW.length - 6)):
        for q, s in enumerate(np.arange(s0, s1, 4.6)):
            for side in (-1, 1):
                x, z = ROW.side(s, side * 3.35)
                v.place('estrela_chao', (float(x), v.terrain.height(x, z) + 0.07, float(z)), q * 0.7, 1.0)
    return a, b


COBBLE = 2.0
RINGS = [(k * COBBLE / 9, n) for k, n in ((6, 12), (12, 24), (19, 24), (27, 48), (34, 48), (42, 48), (50, 96), (57, 96))]


def mesh_of(rings):
    corners, tris = [(0.0, 0.0)], []
    first, r0, n0 = None, 0.0, 0
    for r, n in rings:
        start = len(corners)
        corners += [(r, q * TAU / n) for q in range(n)]
        for q in range(n):
            a, b = start + q, start + (q + 1) % n
            if first is None:
                tris.append(((0, q * TAU / n), (a, q * TAU / n), (b, (q + 1) * TAU / n)))
                continue
            k = q * n0 // n
            near = first + k % n0, k * TAU / n0
            if n == n0 or q % 2 == 0:
                tris.append((near, (a, q * TAU / n), (b, (q + 1) * TAU / n)))
            if n == n0 or q % 2:
                far = first + (k + 1) % n0, (k + 1) * TAU / n0
                tris.append((near, (b, (q + 1) * TAU / n), far) if n == n0 else (near, (a, q * TAU / n), far))
                if n != n0:
                    tris.append((far, (a, q * TAU / n), (b, (q + 1) * TAU / n)))
        first, r0, n0 = start, r, n
    return np.array(corners), tris


def clipped(piece, shape):
    out = [np.asarray(q, float) for q in piece]
    for a, b in zip(shape, np.roll(shape, -1, axis=0)):
        far = [(b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) for q in out]
        kept = []
        for i, q in enumerate(out):
            j = (i + 1) % len(out)
            if far[i] >= 0:
                kept.append(q)
            if (far[i] >= 0) != (far[j] >= 0):
                kept.append(q + (out[j] - q) * (far[i] / (far[i] - far[j])))
        out = kept
        if len(out) < 3:
            return []
    return [q for i, q in enumerate(out) if np.hypot(*(q - out[i - 1])) > 1e-3]


def signed(q):
    x, z = np.asarray(q, float).T
    return float(x @ np.roll(z, -1) - z @ np.roll(x, -1)) / 2


def inlay(c, plan, high, tris, shape, lift, m, axis):
    shape = np.asarray(shape, float)
    shape = shape if signed(shape) > 0 else shape[::-1]
    low, top = shape.min(0), shape.max(0)
    along = unit(np.asarray(axis, float))
    known, points, faces = {}, [], []
    for t in tris:
        ids = [k for k, _ in t]
        flat = plan[ids]
        if (flat.max(0) < low).any() or (flat.min(0) > top).any():
            continue
        piece = clipped(flat if signed(flat) > 0 else flat[::-1], shape)
        if len(piece) < 3 or signed(piece) < 1e-4:
            continue
        way = np.linalg.solve(np.stack([flat[1] - flat[0], flat[2] - flat[0]], 1), (np.array(piece) - flat[0]).T).T
        rise = high[ids[0]] + way @ (high[ids[1:]] - high[ids[0]])
        face = []
        for (x, z), y in zip(piece, rise):
            key = round(x * 500), round(z * 500)
            if key not in known:
                known[key] = len(points)
                points.append((x, y + lift, z))
            if known[key] not in face:
                face.append(known[key])
        if len(face) > 2:
            faces.append(face[::-1])
    start = c.put(np.array(points))
    uv = np.array(points)[:, [0, 2]]
    uv = np.stack([uv @ along, uv @ (-along[1], along[0])], 1)
    for face in faces:
        c.ngon(start + np.array(face), uv[face], m)


def plaza(v, ways):
    cx, cz = SQUARE
    c = Clay(902)
    n = 96
    a = np.linspace(0, TAU, n + 1)
    dirs = np.stack([np.sin(a), np.cos(a)], 1)
    def ring(r, lift):
        return drape_on(v, np.array(SQUARE) + dirs * r, lift)
    corners, tris = mesh_of(RINGS)
    plan = np.stack([cx + np.sin(corners[:, 1]) * corners[:, 0], cz + np.cos(corners[:, 1]) * corners[:, 0]], 1)
    high = drape_on(v, plan, 0.05)[:, 1]
    start = c.put(np.stack([plan[:, 0], high, plan[:, 1]], 1))
    for t in tris:
        ids = [k for k, _ in t]
        r = corners[ids, 0]
        turns = max(1, round(TAU * (r.min() + r.max()) / 2 / COBBLE))
        uv = np.stack([np.array([a for _, a in t]) / TAU * turns * COBBLE, r], 1)
        order = [0, 1, 2] if signed(plan[ids]) < 0 else [2, 1, 0]
        c.ngon(start + np.array(ids)[order], uv[order], PAVE)
    def is_way(x, z, extra=0.0):
        return any(road.gap(x, z) < extra for road in ways)
    run = []
    runs = []
    for q in range(n * 2 + 1):
        b = q * TAU / (n * 2)
        x, z = cx + math.sin(b) * 12.9, cz + math.cos(b) * 12.9
        if is_way(x, z, 0.15) or (x < 251.0 and -86.0 < z < -79.0):
            if len(run) > 2:
                runs.append(run)
            run = []
        else:
            run.append(b)
    if len(run) > 2:
        runs.append(run)
    for run in runs:
        d = np.stack([np.sin(run), np.cos(run)], 1)
        grid = [drape_on(v, np.array(SQUARE) + d * r, h) for r, h in ((12.62, 0.03), (12.68, 0.1), (13.02, 0.1), (13.1, -0.02))]
        c.sheet(np.stack(grid), KERB, (0, 1, 0))
    star_ = star_points(11.2, 0.47, 5, math.pi)
    core = np.array(SQUARE)
    lay = lambda shape, lift, m, axis=(1.0, 0.0): inlay(c, plan, high, tris, shape, lift, m, axis)
    for q in range(0, 10, 2):
        lay(core + np.array(((0.0, 0.0), star_[q - 1], star_[q], star_[q + 1])), 0.014, WALK, star_[q])
    for q in range(10):
        p0, p1 = star_[q], star_[(q + 1) % 10]
        away = unit(np.array((p1[1] - p0[1], p0[0] - p1[0]))) * 0.12
        lay(core + np.array((p0 - away, p1 - away, p1 + away, p0 + away)), 0.028, BRASS)
    a = np.arange(25) * TAU / 24
    dirs = np.stack([np.sin(a), np.cos(a)], 1)
    lay(core + dirs[:24] * 2.5, 0.028, 'cloth_blue')
    lay(core + dirs[:24] * 1.9, 0.042, INDIGO)
    for q in range(24):
        lay(core + np.array((dirs[q] * 2.44, dirs[q + 1] * 2.44, dirs[q + 1] * 2.6, dirs[q] * 2.6)), 0.042, BRASS)
    gold = star_points(1.75, 0.46, 5)
    for q in range(0, 10, 2):
        lay(core + np.array(((0.0, 0.0), gold[q - 1], gold[q], gold[q + 1])), 0.056, AMBER)
    v.clay(c, 'praca:piso', floor=True, shadow=False)
    for q in range(40):
        b = q * TAU / 40
        x, z = cx + math.sin(b) * 12.1, cz + math.cos(b) * 12.1
        if not is_way(x, z, -0.4):
            v.place('estrela_chao', (x, v.terrain.height(x, z) + 0.05, z), b, 1.15)
    c = Clay(903)
    for q in range(5):
        p = core + star_[q * 2] * 1.0
        y = v.terrain.height(*p)
        star(c, (float(p[0]), y + 0.1, float(p[1])), 0.42, STARRY, 0.16, pitch=-math.pi / 2)
    v.clay(c, 'praca:estrelas', shadow=False)


def lamps_street(v, a, b):
    rows = [(20.0, 1), (27.5, -1), (43.6, 1), (60.9, 1), (59.4, -1), (90.0, 1), (90.4, -1)]
    for s, side in rows:
        x, z = ROW.side(s, side * 4.75)
        tx, tz = ROW.at(s)
        post(v, float(x), float(z), float(tx), float(tz))
    for s, side in ((127.0, 1), (132.4, -1), (138.6, 1), (152.6, -1), (160.6, 1), (168.6, -1), (206.4, -1)):
        x, z = ROW.side(s, side * 4.75)
        tx, tz = ROW.at(s)
        post(v, float(x), float(z), float(tx), float(tz))


def lanterns(v, a, b):
    rng = random.Random(77)
    spots = []
    for s in np.arange(11, a, 6.3):
        x, z = ROW.side(s + rng.uniform(-1.5, 1.5), rng.uniform(-2.6, 2.6))
        spots.append((float(x), float(z), rng.uniform(5.7, 7.6)))
    for q in range(12):
        t = q * TAU / 12 + 0.2
        r = rng.uniform(6.2, 11.0)
        spots.append((SQUARE[0] + math.sin(t) * r, SQUARE[1] + math.cos(t) * r, rng.uniform(5.4, 8.6)))
    for s in (129.0, 137.0, 146.5, 156.0, 165.0, 173.0):
        x, z = ROW.side(s, rng.uniform(-2.4, 2.4))
        spots.append((float(x), float(z), rng.uniform(5.7, 7.2)))
    for s, off in ((202.6, -3.4), (207.6, 3.3)):
        x, z = ROW.side(s, off)
        spots.append((float(x), float(z), 5.9))
    floaters(v, spots)
    for s in (40.0, 78.0):
        x, z = ROW.at(s)
        v.point('lights', (float(x), v.terrain.height(x, z), float(z)), 0.0, radius=13, height=9, count=9)
    v.point('lights', (SQUARE[0], SQUARE_Y, SQUARE[1]), 0.0, radius=11, height=10, count=14)


def dressing(v):
    rng = random.Random(5)
    def on(s, off, lift=0.0):
        x, z = ROW.side(s, off)
        return float(x), v.terrain.height(x, z) + lift, float(z)
    for s, off in ((30.8, -6.4), (42.6, -6.2), (60.9, -6.1), (61.7, -6.9), (77.6, -5.9), (88.6, -6.0), (66.8, 6.4), (24.0, 6.6), (139.4, -6.3), (152.0, -6.6), (156.8, 6.4), (171.2, -6.6), (204.4, -7.2)):
        v.loose('abobora', on(s, off, 0.02), rng.uniform(-0.6, 0.6) + facing_to(*ROW.side(s, off), *ROW.at(s)), rng.uniform(0.85, 1.35))
    for s, off in ((31.6, -7.1), (60.2, -6.9), (62.3, -6.2), (89.3, -6.6), (152.9, -6.1), (204.9, -6.3)):
        v.loose('abobrinha', on(s, off, 0.02), rng.uniform(0, 6), rng.uniform(0.8, 1.2))
    for s, off in ((43.4, -6.9), (71.3, -5.9), (89.9, -7.4), (168.6, -6.8)):
        v.loose('barrica', on(s, off, 0.02), rng.uniform(0, 6), rng.uniform(0.9, 1.05))
    for s, off in ((44.3, -6.1), (90.8, -6.6), (167.6, -6.3)):
        v.loose('engradado', on(s, off, 0.02), rng.uniform(0, 1.5), rng.uniform(0.9, 1.1))
    for s, off in ((32.4, -5.7), (41.6, -5.75), (62.9, -5.65), (69.4, -5.65), (72.7, -5.6), (75.7, -5.6), (79.3, -5.65), (86.4, -5.65), (126.9, -5.7), (131.2, -5.7), (131.0, 5.6), (135.0, 5.6), (142.0, -5.7), (146.3, -5.7), (149.8, 5.7), (153.8, 5.7), (158.4, -5.7), (162.6, -5.7), (171.4, -5.75), (175.7, -5.75), (196.9, -5.75), (201.0, -5.75)):
        v.place('vaso_a' if rng.random() < 0.5 else 'vaso_b', on(s, off), rng.uniform(0, 6), rng.uniform(1.0, 1.35))
    for s, off, name in ((25.0, -5.9, 'arvore_lua'), (57.4, -6.2, 'arvore_mola'), (92.6, -6.2, 'arvore_lua'), (52.0, 6.3, 'arvore_lua'), (151.6, -8.4, 'arvore_mola'), (167.8, -9.0, 'arvore_lua'), (207.6, 7.0, 'arvore_mola')):
        v.place(name, on(s, off), rng.uniform(-0.5, 0.5) + facing_to(*ROW.side(s, off), *ROW.at(s)), rng.uniform(0.9, 1.12))
    for s in (49.2, 94.0, 161.6, 208.0):
        x, _, z = on(s, 6.1)
        tx, tz = ROW.side(s, 20)
        seat(v, x, z, float(tx), float(tz), ('sit', 'sit') if s in (49.2, 161.6) else ('sit',))
    for s in np.arange(37.0, 48.0, 2.02):
        x, y, z = on(s, 7.4)
        v.place('cerquinha', (x, y - 0.05, z), facing_to(x, z, *ROW.at(s)), 1.0)
    for q in range(42):
        s, off = rng.uniform(14, 100) if q < 26 else rng.uniform(127, 208), rng.choice((-1, 1)) * rng.uniform(6.0, 15.0)
        x, y, z = on(s, off)
        if min(math.hypot(x - i.x, z - i.z) for i in SITES) < 6.8 or foreign(x, z) or cramped(v, s, x, z):
            continue
        v.place('cogumelo_a' if q % 2 else 'cogumelo_b', (x, y - 0.03, z), rng.uniform(0, 6), rng.uniform(0.7, 1.5))
    x, y, z = on(77.8, -5.75)
    v.place('vassoureiro', (x, y, z), facing_to(x, z, *ROW.at(77.8)), 0.9)
    v.point('broomrack', (x, y, z), facing_to(x, z, *ROW.at(77.8)) + math.pi)


def cramped(v, s, x, z):
    return s > 120 and any(math.hypot(x - a, z - b) < r - 1.0 for a, b, r in v.data['clear'])


def greens(v):
    rng = random.Random(21)
    def spread(items, s0, s1, off0, off1, count, k0, k1, tint=(0.9, 1.1), free=5.6):
        made = 0
        for _ in range(count * 12):
            if made >= count:
                return
            s, off = rng.uniform(s0, s1), rng.uniform(off0, off1)
            x, z = (float(q) for q in ROW.side(s, off))
            if min(math.hypot(x - i.x, z - i.z) for i in SITES) < free or v.terrain.wet(x, z):
                continue
            if min(road.gap(x, z) for road in (ROW, GROVE, CASTLE, EAST)) < 2.4 or math.hypot(x - MIRRORS[0], z - MIRRORS[1]) < 21 or math.hypot(x - SQUARE[0], z - SQUARE[1]) < 14.5:
                continue
            if 206 < x < 252 and z < -76 or foreign(x, z, 1.5) or cramped(v, s, x, z):
                continue
            name, scale = rng.choice(items), rng.uniform(k0, k1)
            if on_track(name, x, z, scale):
                continue
            tone = rng.uniform(*tint)
            made += 1
            if min(math.hypot(x - one['at'][0], z - one['at'][2]) for one in v.data['spots'] + v.data['loose']) > 1.2 + min(1.7, SPECIES[name].get('crownRadius', 0.5)) * scale:
                v.plant(name, x, z, None, scale, tone)
    spread(('leafy_a', 'leafy_b', 'birch_bare'), 8, 100, -30, -14, 16, 0.75, 1.15, free=7.5)
    spread(('bush_flower', 'bush_a'), 10, 100, -13, -6, 26, 0.7, 1.2)
    spread(('bush_flower', 'bush_a', 'bush_b'), 10, 100, 6, 14, 22, 0.6, 1.0)
    spread(('leafy_b', 'birch_bare'), 12, 60, 12, 26, 4, 0.7, 0.95, free=9)
    spread(('fir_small', 'fir_a'), 20, 100, -44, -26, 12, 0.7, 1.1, free=8)
    spread(('bush_flower', 'bush_a'), 126, 235, -13, -6, 26, 0.7, 1.2)
    spread(('leafy_a', 'leafy_b', 'birch_bare'), 126, 235, -28, -13, 14, 0.75, 1.1, free=7.5)
    spread(('bush_flower', 'bush_b'), 126, 235, 6, 13, 20, 0.6, 1.0)
