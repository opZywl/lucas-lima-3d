from serra_bridge import *
TREES = (
    {'at': (-283.5, -45.5), 'deck': 34.8, 'r': 1.2, 'style': 'hut', 'door': 3.4, 'paint': 'planks_red', 'seed': 3},
    {'at': (-281.2, -58.6), 'deck': 36.4, 'r': 1.05, 'style': 'hut', 'door': 0.7, 'paint': 'planks_blue', 'seed': 8},
    {'at': (-256.5, -74.5), 'deck': 37.2, 'r': 1.1, 'style': 'watch', 'door': 0.0, 'paint': 'planks_yellow', 'seed': 14},
)
OUT = 3.75
HILL = (-350.4, -60.2)


def bole(c, path, radii, m='bark', sides=12, lobes=(), seed=0, caps=(False, True), dark=0.0, cap_m='wood_plain', twist=0.0):
    p = np.asarray(path, float)
    rings = []
    for i, q in enumerate(p):
        d = p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]
        side_, up, f = frame_of(d, (0, 0, 1) if abs(unit(d)[1]) > 0.7 else (0, 1, 0))
        flare = lobes[i] if i < len(lobes) else 0.0
        ring = []
        for j in range(sides):
            a = TAU * j / sides + twist * i
            k = radii[i] * (1 + flare * math.cos(5 * a + seed) + 0.05 * math.sin(3 * a + i * 1.3 + seed))
            ring.append(q + side_ * math.cos(a) * k + up * math.sin(a) * k)
        rings.append(ring[::-1])
    c.rings(rings, m, caps=caps, cap_m=cap_m, faces_per_side=[list(range(sides))], dark=dark)


def polar(a, r, y=0.0):
    return np.array([math.sin(a) * r, y, math.cos(a) * r])


def wedge(c, corners, thick, m, grain=0.34, dark=0.0):
    top = [np.asarray(p, float) for p in corners]
    low = [p - (0, thick, 0) for p in top]
    uv = c.grain(m, grain)
    long = np.linalg.norm(top[1] - top[0])
    a, b = np.linalg.norm(top[3] - top[0]), np.linalg.norm(top[2] - top[1])
    flat = [uv(0, 0), uv(long, 0), uv(long, b), uv(0, a)]
    edge = lambda n, h: [uv(0, 0), uv(n, 0), uv(n, h), uv(0, h)]
    normal = np.cross(top[1] - top[0], top[2] - top[0])[1]
    faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    uvs = [flat, flat[::-1], edge(long, thick), edge(b, thick), edge(long, thick), edge(a, thick)]
    if normal < 0:
        faces, uvs = [f[::-1] for f in faces], [u[::-1] for u in uvs]
    c.emit(top + low, faces, uvs, m, dark)


def round_deck(c, r0, r1, n=30, m=DECK, thick=0.14, skip=()):
    n = int(n * 0.62)
    for i in range(n):
        a0, a1 = TAU * (i + 0.02) / n, TAU * (i + 0.975) / n
        mid = (a0 + a1) / 2
        inner = r0
        for low, high, r in skip:
            if low < mid < high:
                inner = r
        out = r1 + c.rng.uniform(-0.1, 0.14)
        wedge(c, [polar(a0, inner), polar(a0, out), polar(a1, out), polar(a1, inner)], thick, m, dark=c.rng.uniform(0, 0.12))
    hoop(c, (0, -thick - 0.12, 0), r1 - 0.3, 0.3, 0.3, TIMBER, 18, rotation(0, -math.pi / 2))


def rope_rail(c, r, gaps, h=0.95, n=9):
    spots = [TAU * i / n for i in range(n)]
    shut = lambda a: any(abs((a - g + math.pi) % TAU - math.pi) < w for g, w in gaps)
    for a in spots:
        if not shut(a):
            p = polar(a, r)
            c.beam(p - (0, 0.2, 0), p + (0, h + 0.12, 0), 0.25, 0.25, TIMBER, 0.06, up=polar(a, 1))
            knob(c, tuple(p + (0, h + 0.16, 0)), 0.17, sides=8)
    for a, e in zip(spots, spots[1:] + [TAU]):
        if shut(a) or shut(e) or shut((a + e) / 2):
            continue
        for q in (0.42, 0.92):
            c.tube(sag(polar(a, r, h * q), polar(e, r, h * q), 0.16, 5), 0.065, ROPE, 6, skew=0.6)


def cone_roof(c, y0, r0, y1, r1, rows=6, tile=0.55, m=(PALE, BRIGHT), seed=0, bend=1.45, thick=0.055, bell=0.0):
    prof = lambda t: (r1 + (r0 - r1) * (1 - t) ** bend + bell * math.sin(math.pi * t), y0 + (y1 - y0) * t)
    rnd = random.Random(seed)
    kinds = m if isinstance(m, (tuple, list)) else (m,)
    rows, tile, thick = max(3, int(round(rows * 0.68))), tile * 1.75, thick * 2.5
    slope = math.hypot(r0 - r1, y1 - y0)

    def at(a, t, out):
        t = min(max(t, -0.08), 1.0)
        r, y = prof(max(t, 0.0))
        if t < 0:
            r, y = r - t * slope * 0.8, y + t * slope * 0.4
        q = prof(min(max(t, 0) + 0.02, 1.0))
        p = prof(max(min(t, 1) - 0.02, 0.0))
        dr, dy = q[0] - p[0], q[1] - p[1]
        k = math.hypot(dr, dy) + 1e-9
        return polar(a, r + dy / k * out, y - dr / k * out)
    rim = ((0.0, 0.38), (0.26, 0.0), (0.74, 0.0), (1.0, 0.38))
    soft = thick * 0.8 / slope
    for k in range(rows):
        t0, t1 = k / rows, min(1.0, (k + 1.4) / rows)
        n = max(6, int(round(TAU * prof(t0)[0] / tile)))
        for i in range(n):
            a0, a1 = TAU * (i + 0.5 * (k % 2)) / n, TAU * (i + 0.5 * (k % 2) + 0.985) / n
            jag = rnd.uniform(-0.1, 0.06) / rows
            lift = thick * rnd.uniform(0.95, 1.4)
            edge = [(lerp(a0, a1, q), t0 + jag + h / rows) for q, h in rim]
            v = [at(a, t + soft, lift) for a, t in edge] + [at(a, t, lift * 0.55) for a, t in edge] + [at(a, t + soft * 0.3, -thick * 0.4) for a, t in edge] + [at(a1, t1, 0.02), at(a0, t1, 0.02)]
            faces = [(0, 1, 2, 3, 12, 13)]
            for q in range(3):
                faces += [(q, 4 + q, 5 + q, 1 + q), (4 + q, 8 + q, 9 + q, 5 + q)]
            c.raw(np.array(v), faces, kinds[0] if rnd.random() < 0.8 else kinds[-1], dark=rnd.uniform(0, 0.12))
    ts = np.linspace(0, 1, 5)
    under = [[polar(TAU * j / 18, prof(t)[0] - 0.03, prof(t)[1] - 0.03) for j in range(19)] for t in ts]
    c.sheet(under, PALE, flip=True, dark=np.full((5, 19), 0.35), scale=0.6)
    hoop(c, (0, y0 - 0.03, 0), r0 - 0.08, 0.2, 0.22, TIMBER, 20, rotation(0, -math.pi / 2))
    return prof


def hut(c, r, h, paint, seed, door_at, trunk):
    n = 14
    wall, tiles, frame = (('planks_yellow', 'roof_shingles', 'planks_white'), ('planks_red', 'planks_blue', 'planks_white'))[seed % 2]
    for i in range(n):
        a = TAU * (i + 0.5) / n
        q = polar(a, r)
        c.beam(q, q + polar(a, 0.1, h + c.rng.uniform(0, 0.12)), TAU * r / n * 1.03, 0.13, wall, 0.0, up=polar(a, 1), dark=c.rng.uniform(0, 0.1))
    for y in (0.14, h - 0.1):
        hoop(c, (0, y, 0), r + 0.08, 0.2, 0.28, TIMBER, 20, rotation(0, -math.pi / 2))
    with c.at(tuple(polar(door_at, r + 0.02)), yaw=door_at):
        door(c, 0, 0.0, 1.05, 1.8, paint, z=0.12, arch=0.45, seed=seed, thick=0.26)
    for k, turn in enumerate((1.35, 2.55, -1.35, -2.55)):
        a = door_at + turn
        with c.at(tuple(polar(a, r + 0.04)), yaw=a):
            porthole(c, 0, 1.2, 0.46 if k % 2 else 0.54, frame, z=0.1, spokes=3 if k % 2 else 0, bars=2)
    return cone_roof(c, h - 0.45, r + 1.25, h + 3.5, trunk * 0.72, 7, 0.56, (tiles,), seed)


def watch(c, r, h, seed, trunk):
    for i in range(5):
        a = TAU * (i + 0.5) / 5
        carve(c, tuple(polar(a, r)), [(0, 0.42), (0.5, 0.38), (0.58, 0.29), (h - 0.42, 0.27), (h - 0.34, 0.4), (h, 0.4)], TIMBER)
        for s in (-1, 1):
            e = polar(a + s * 0.3, r * 0.985, h - 0.05)
            brace(c, tuple(polar(a, r, h - 0.85)), tuple(e), 0.2, 0.5, TIMBER, 4, up=tuple(polar(a, 1)))
    hoop(c, (0, h + 0.05, 0), r + 0.02, 0.3, 0.32, TIMBER, 18, rotation(0, -math.pi / 2))
    return cone_roof(c, h - 0.35, r + 1.05, h + 2.6, trunk * 0.72, 6, 0.62, ('thatch', 'planks_yellow'), seed, 1.3, 0.085)


def treehouse(b, c, spec, doors):
    x, z = spec['at']
    ground = b.drop(x, z)
    deck_y, r = spec['deck'], spec['r']
    high = deck_y - ground
    seed = spec['seed']
    rnd = random.Random(seed)
    top = high + (6.4 if spec['style'] == 'hut' else 5.4)
    with c.at((x, ground, z)):
        ys = [-0.7, 0.15, 0.7, 1.6, 3.2, high * 0.62, high, high + 2.4, top]
        lean = [np.array([0.12 * math.sin(y * 0.4 + seed), y, 0.1 * math.sin(y * 0.33 + seed * 2)]) for y in ys]
        for i in (6, 7):
            lean[i][0] = lean[i][2] = 0.0
        radii = [r * k for k in (2.0, 1.62, 1.3, 1.1, 0.98, 0.86, 0.74, 0.66, 0.44)]
        bole(c, lean, radii, 'bark', 14, (0.26, 0.24, 0.18, 0.1, 0.05), seed)
        for i in range(6):
            a = TAU * i / 6 + seed
            reach = r * rnd.uniform(2.4, 3.3)
            path = [polar(a, r * 0.75, 1.25), polar(a + 0.1, r * 1.45, 0.42), polar(a + 0.22, reach * 0.78, 0.08), polar(a + 0.3, reach, -0.45)]
            for p in path[1:]:
                p[1] += b.drop(x + p[0], z + p[2]) - ground
            bole(c, path, [0.42, 0.34, 0.22, 0.1], 'bark', 7, (), seed + i, (False, True))
        for i in range(8):
            a = TAU * i / 8 + 0.3
            c.path_beam([polar(a, r * 0.72, high - 2.7), polar(a, r * 0.72 + 0.85, high - 1.75), polar(a, OUT - 0.55, high - 0.28)], 0.3, 0.34, TIMBER, 0.07, up=tuple(polar(a, 1)))
        for q in (high - 2.8, high - 2.5):
            hoop(c, (0, q, 0), r * 0.86, 0.2, 0.22, ROPE, 14, rotation(0, -math.pi / 2))
    crowns = []
    with c.at((x, deck_y, z)):
        round_deck(c, r * 0.8, OUT)
        gaps = [(a, 0.36) for a in doors]
        rope_rail(c, OUT - 0.16, gaps)
        if spec['style'] == 'hut':
            prof = hut(c, 2.25, 2.0, spec['paint'], seed, spec['door'], r)
            for a in (spec['door'] + 0.62, spec['door'] - 0.62):
                p = polar(a, 2.42, 1.75)
                b.place('lanterna', (x + p[0], deck_y + p[1], z + p[2]), a, 0.8)
        else:
            prof = watch(c, 2.6, 2.35, seed, r)
        n = 5
        for i in range(n):
            a = TAU * i / n + seed * 0.7
            y0 = high * 0 + (4.3 if spec['style'] == 'hut' else 3.6) + 0.35 * (i % 2)
            reach = rnd.uniform(2.6, 3.6)
            tip = polar(a + 0.2, reach, y0 + rnd.uniform(1.5, 2.3))
            bole(c, [polar(a, r * 0.3, y0), polar(a, reach * 0.45, y0 + 0.55), polar(a + 0.12, reach * 0.8, y0 + 1.25), tip], [0.34, 0.27, 0.2, 0.13], 'bark', 7, (), seed + i, (False, True))
            crowns.append((x + tip[0], deck_y + tip[1], z + tip[2]))
    for i, (px, py, pz) in enumerate(crowns):
        b.plant(('leafy_a', 'leafy_b')[i % 2], px, pz, scale=rnd.uniform(0.5, 0.64), y=py - 1.9)
    b.plant('leafy_b', x, z, scale=0.72, y=deck_y + top - high - 2.6)
    b.collider('cylinder', (x, ground + 1.5, z), radius=r * 1.35, height=3.6, surface='wood')
    for i, a in enumerate((0.8, 2.9, 5.0)):
        p = polar(a + seed, OUT - 0.25, -0.3)
        b.place('lanterna', (x + p[0], deck_y + p[1], z + p[2]), a, 1.0)
    return x, deck_y, z


def spiral_stair(b, c, spec, up_to, start=0.0, way=1):
    x, z = spec['at']
    ground = b.drop(x, z)
    r = spec['r']
    n = int(round(up_to / 0.36))
    with c.at((x, ground, z)):
        rails = []
        for i in range(n + 1):
            a = start + way * i * 0.4
            y = 0.2 + i * 0.36
            q = r * float(np.interp(y, (0, 0.7, 1.6, 3.2, 8), (1.6, 1.3, 1.08, 0.96, 0.8)))
            p0, p1 = polar(a, q - 0.12, y), polar(a, q + 1.16, y)
            c.beam(p0, p1, 0.5, 0.17, ('planks_yellow', DECK)[i % 2], 0.03, dark=c.rng.uniform(0, 0.1))
            if i % 2 == 0:
                c.beam(polar(a, q - 0.1, y - 0.6), polar(a, q + 0.75, y - 0.1), 0.17, 0.18, TIMBER, 0.02)
                c.beam(p1 - polar(a, 0.1) - (0, 0.1, 0), p1 - polar(a, 0.1) + (0, 0.98, 0), 0.17, 0.17, TIMBER, 0.03, up=polar(a, 1))
                knob(c, tuple(p1 - polar(a, 0.1) + (0, 1.02, 0)), 0.12, sides=7)
                rails.append(p1 - polar(a, 0.1) + (0, 0.86, 0))
        c.tube(rails, 0.062, ROPE, 6, skew=0.6)
        a = start + way * n * 0.4
        for k in range(4):
            e = a + way * (0.36 + k * 0.33)
            wedge(c, [polar(e - 0.155, r * 0.74, up_to + 0.22), polar(e - 0.155, r + 1.35, up_to + 0.22), polar(e + 0.155, r + 1.35, up_to + 0.22), polar(e + 0.155, r * 0.74, up_to + 0.22)], 0.16, DECK, dark=c.rng.uniform(0, 0.1))
        e = a + way * 1.0
        c.beam(polar(e, r * 0.7, up_to - 0.9), polar(e, r + 1.1, up_to + 0.1), 0.24, 0.26, TIMBER, 0.05)
        ladder(c, tuple(polar(e, r + 0.95, up_to + 0.2)), tuple(polar(e, r + 0.62, spec['deck'] - ground + 0.75)), 0.62)
    return a


def lift(b, c, spec):
    x, z = spec['at']
    y = spec['deck']
    hx, hz = HILL
    gy = b.drop(hx, hz)
    way = heading(hx - x, hz - z)
    fx, fz = front(way)
    start = np.array([x + fx * 4.9, y + 3.35, z + fz * 4.9])
    end = np.array([hx - fx * 1.2, gy + 4.3, hz - fz * 1.2])
    with c.at((x, y, z), yaw=way):
        for s in (-1, 1):
            c.beam((s * 0.8, -0.2, -3.5), (s * 0.34, 3.75, -3.9), 0.34, 0.34, TIMBER, 0.08, up=(0, 0, 1))
        c.beam((0, 3.62, -2.2), (0, 3.62, -5.2), 0.42, 0.44, 'planks_red', 0.1)
        horn(c, (0, 3.62, -5.15), (0, 0.1, -1), (0, 1, 0), size=0.7, w=0.34, h=0.36, n=8)
        c.beam((0, 1.9, -3.7), (0, 3.5, -4.7), 0.24, 0.26, TIMBER, 0.05)
    with c.at((hx, gy, hz), yaw=way + math.pi):
        for s in (-1, 1):
            c.beam((s * 1.1, -0.8, 0.2), (s * 0.34, 4.6, 0), 0.46, 0.46, TIMBER, 0.1, up=(0, 0, 1), segments=2, wobble=0.04)
        c.beam((0, 4.55, 0.8), (0, 4.55, -1.5), 0.44, 0.46, 'planks_red', 0.1)
        c.beam((0, 0.4, 1.9), (0, 4.4, 0.3), 0.34, 0.36, TIMBER, 0.07)
        horn(c, (0, 4.55, -1.45), (0, 0.1, -1), (0, 1, 0), size=0.7, w=0.36, h=0.38, n=8)
        small_roof(c, 1.9, 4.9, 0.95, 0.9, 'plank', 0.5, 4, skin='planks_yellow')
        for i in range(4):
            c.boulder(0.72, MOSS if i % 2 else ROCK, 1, (1.1, 0.8, 1), 0.25, (math.cos(i * 1.6) * 1.1, 0.0, math.sin(i * 1.6) * 0.9), scale=2.0)
    line = sag(start, end, 3.2, 18)
    c.tube(line, 0.075, ROPE, 6, skew=0.4)
    c.tube([p + (0, 0.36, 0) for p in line], 0.05, ROPE, 5)
    p = Clay('cesto', 61)
    r = 0.72
    for q in (-0.26, 0.26):
        with p.at((0, 0.15, q), yaw=RIGHT):
            hoop(p, (0, 0, 0), 0.19, 0.1, 0.12, 'planks_yellow', 12)
    p.beam((0, 0.15, -0.42), (0, 0.15, 0.42), 0.1, 0.18, TIMBER, 0.03)
    p.beam((0, 0.13, 0), (0, -0.8, 0), 0.13, 0.13, IRON, 0.02, up=(0, 0, 1))
    for i in range(4):
        a = TAU * i / 4 + 0.78
        p.tube([(0, -0.72, 0), polar(a, r * 0.98, -1.6)], 0.045, ROPE, 5)
    p.lathe([(0.0, -2.5), (r * 0.7, -2.46), (r * 0.98, -2.1), (r * 1.05, -1.62), (r * 0.86, -1.6), (r * 0.7, -2.15), (0.0, -2.2)], 'thatch', 14)
    hoop(p, (0, -1.6, 0), r, 0.19, 0.2, 'planks_red', 16, rotation(0, -math.pi / 2))
    hoop(p, (0, -2.02, 0), r * 0.98, 0.12, 0.16, 'planks_white', 16, rotation(0, -math.pi / 2))
    sack(p, (0.22, -2.2, 0.12), 0.32, 0.72, 'canvas', seed=3)
    for i in range(3):
        orb(p, (-0.28 + 0.2 * i, -1.66 + 0.06 * (i % 2), -0.3 + 0.1 * (i % 2)), 0.17, 'cloth_red', 8)
    p.beam((-0.34, -1.72, 0.28), (0.1, -1.7, 0.34), 0.36, 0.3, 'cloth_blue', 0.06)
    b.proto('cesto', p, reach=420)
    b.mover('cesto', ['cesto'], 'path', points=[rounded(p) for p in line], speed=1.7, closed=False, bounce=True, tilt=0.05, phase=0.3)


def trees(b):
    b.clearing(*TREES[0]['at'], 5)
    b.clearing(*TREES[1]['at'], 5)
    b.clearing(*TREES[2]['at'], 5)
    link = []
    for one, two in zip(TREES[:-1], TREES[1:]):
        dx, dz = two['at'][0] - one['at'][0], two['at'][1] - one['at'][1]
        link.append(math.atan2(dx, dz))
    way = heading(HILL[0] - TREES[0]['at'][0], HILL[1] - TREES[0]['at'][1])
    west = math.atan2(*front(way))
    doors = ([link[0], west], [link[0] + math.pi, link[1]], [link[1] + math.pi])
    for i, (spec, gates) in enumerate(zip(TREES, doors)):
        c = Clay(f'casa na arvore {i}', 210 + i)
        treehouse(b, c, spec, gates)
        if i == 0:
            spiral_stair(b, c, spec, spec['deck'] - b.drop(*spec['at']) - 3.0, 2.2)
            lift(b, c, spec)
        if i == 1:
            with c.at((spec['at'][0], 0, spec['at'][1])):
                a = 4.6
                p, q = polar(a, OUT + 0.05), polar(a, OUT + 0.25)
                low = b.drop(spec['at'][0] + q[0], spec['at'][1] + q[2])
                for s in (-0.24, 0.24):
                    t = polar(a + math.pi / 2, s)
                    c.tube([(p + t) * (1, 0, 1) + (0, spec['deck'] - 0.05, 0), (q + t) * (1, 0, 1) + (0, low + 0.2, 0)], 0.055, ROPE, 6, skew=0.6)
                for k in range(int((spec['deck'] - low) / 0.5)):
                    y = low + 0.4 + k * 0.5
                    e = lerp(q, p, (y - low) / (spec['deck'] - low))
                    t = polar(a + math.pi / 2, 0.3)
                    c.log((e + t) * (1, 0, 1) + (0, y, 0), (e - t) * (1, 0, 1) + (0, y, 0), 0.075, 0.075, 'planks_yellow', 6, lip=0.0)
        if i == 2:
            x, z = spec['at']
            telescope(c, (x + 2.7, spec['deck'], z + 1.0), face(x + 2.7, z + 1.0, -224, 0), -0.15)
            low = b.drop(x - 3.4, z - 2.4)
            ladder(c, (x - 4.0, low - 0.1, z - 2.75), (x - 2.95, spec['deck'] + 0.8, z - 2.05), 0.6)
            for s, h in ((0.5, 0.0), (2.3, 0.3)):
                b.point('flag', (x, spec['deck'] + 5.3 + h, z), s, width=1.5, height=0.8, color='#f0463a' if h else '#fff8ee', style='pennant')
        b.clay(c)
    c = Clay('pontes entre arvores', 214)
    for (one, two), a in zip(zip(TREES[:-1], TREES[1:]), link):
        p = np.array([one['at'][0], one['deck'], one['at'][1]]) + polar(a, OUT - 0.15)
        q = np.array([two['at'][0], two['deck'], two['at'][1]]) - polar(a, OUT - 0.15)
        size = np.linalg.norm(q - p)
        rope_bridge(c, p, q, 0.95, 0.35 if size < 12 else 1.35, 0.27, 0.95, 0.0, 0.95, 0.04, 0.05, wild=0.12)
    b.clay(c)


def sample(b):
    protos(b)
    trail_protos(b)
    trees(b)
    return [('a', (-262, 33, -36), (-281, 36, -53), 26), ('b', (-291, 30, -36), (-283, 34.5, -46), 24), ('c', (-268, 33.5, -84), (-262, 37, -70), 24), ('d', (-271, 40, -66), (-256, 38.5, -74), 26)]
