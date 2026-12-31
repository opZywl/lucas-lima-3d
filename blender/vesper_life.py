from vesper_light import *
from vesper_terrace import *

FALLS = (((274.45, 92.5), (-0.09, -1.0), 27.3), ((260.5, 108.2), (-0.94, -0.34), 26.2))
HUT = (263.6, 87.2)
GARDEN = (288.6, 157.0)
LINE = (306.4, 146.7)


def foam(k):
    c = Clay(171)
    rows = []
    for t in np.linspace(0, 1, 6):
        z = lerp(1.35, -1.35, t)
        w = 0.36 * math.sin(math.pi * (0.06 + 0.88 * t)) ** 0.8
        rows.append([(-w, 0.0, z), (0.0, 0.2 * math.sin(math.pi * t), z), (w, 0.0, z)])
    c.sheet(np.array(rows), 'snow_fresh', (0, 1, 0))
    k.proto('espuma', c, shadow=False, reach=240)
    c = Clay(172)
    for r0, r1, n, m, y in ((0.0, 1.0, 11, 'snow_fresh', 0.05), (1.35, 1.75, 13, 'ice', 0.03), (2.2, 2.42, 15, 'snow_fresh', 0.02)):
        a = np.arange(n) * TAU / n
        w = 1 + 0.12 * np.sin(a * 3 + r1) + 0.08 * np.where(np.arange(n) % 2, 1, -1)
        outer = np.stack([np.sin(a) * r1 * w, np.full(n, y), np.cos(a) * r1 * w], 1)
        if r0 < 0.01:
            c.face(outer, m, (0, 1, 0))
        else:
            inner = np.stack([np.sin(a) * r0 * w, np.full(n, y), np.cos(a) * r0 * w], 1)
            c.sheet(np.stack([np.vstack([inner, inner[:1]]), np.vstack([outer, outer[:1]])]), m, (0, 1, 0))
    k.proto('remanso', c, shadow=False, reach=200)


def spout(c, at, a):
    with c.at(*at, yaw=a):
        chunk(c, (2.5, 3.0, 0.6), (0, -1.5, -0.1), BLOCK, e=0.2, grow=0.94, bottom=True)
        bead(c, (0, 0.15, 0.42), 1.02, TRIM, 12, 8, (1.0, 1.02, 0.72))
        for s in (-1, 1):
            c.tube([(s * 0.62, 0.85, 0.3), (s * 0.84, 1.36, 0.26), (s * 0.92, 1.72, 0.2)], [0.3, 0.17, 0.02], TRIM, 6)
            torus(c, (s * 0.4, 0.36, 1.05), 0.33, 0.09, BRASS, 12, 5, (s * 0.24, 0.05, 1))
            c.disc(0.32, (s * 0.41, 0.36, 1.06), AMBER, 10, (s * 0.24, 0.05, 1))
            c.disc(0.12, (s * 0.38, 0.33, 1.1), DARK, 8, (s * 0.24, 0.05, 1))
        c.tube([(0, 0.2, 1.04), (0, -0.02, 1.34), (0, -0.2, 1.42)], [0.2, 0.15, 0.02], BRASS, 6)
        path = [(0, -0.62, 0.3), (0, -0.62, 1.0), (0, -0.7, 1.55)]
        for x in (-0.52, 0.52):
            c.rail([(x + p[0], p[1] + 0.2, p[2]) for p in path], 0.2, 0.46, BRASS, (0, 1, 0), 0.05)
        c.rail(path, 1.0, 0.14, BRASS, (0, 1, 0), 0.03)


def cascade(k, c, index):
    (x, z), out, y = FALLS[index]
    o = unit(np.array((out[0], 0.0, out[1])))
    side = np.array((o[2], 0.0, -o[0]))
    a = math.atan2(o[0], o[2])
    p = np.array((x, y, z)) + o * 1.0
    spout(c, p, a)
    base = p + np.array((0, -0.5, 0))
    drop = base[1] - LAKE
    line = np.array([base + o * u + np.array((0, -v * drop, 0)) for u, v in ((0.5, -0.01), (1.5, 0.0), (2.05, 0.08), (2.45, 0.26), (2.75, 0.55), (2.95, 0.82), (3.05, 1.04))])
    flow = smooth_path(line, 2)
    t = np.linspace(0, 1, len(flow))
    for shift, wide, m, lift in ((0.0, 0.46, 'ice', 0.0), (-0.42, 0.13, 'snow_fresh', 0.06), (0.38, 0.1, 'snow_fresh', 0.07)):
        w = wide * (1 + 0.55 * t)
        off = shift * (1 + 0.8 * t) + 0.06 * np.sin(t * 9 + index + shift * 5)
        grid = np.stack([flow + side * (off + s * w)[:, None] + o * (lift + (0.1 if abs(s) < 0.1 else 0.0)) for s in (-1.0, 0.0, 1.0)])
        c.sheet(grid, m, o)
    long = float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum())
    for q, shift in enumerate((-0.2, 0.24)):
        points = [rounded(v + side * shift * (1 + 0.5 * i / 6) + o * 0.16) for i, v in enumerate(line)]
        k.mover(f'cascata_{index}_{q}', ['espuma'], 'path', points=points, closed=False, speed=6.4 + q * 0.7, count=4, gap=round((long + 3) / 4, 2), tilt=0.0, phase=0.13 + q * 0.4)
    foot = line[-1] * (1, 0, 1) + (0, LAKE, 0)
    k.mover(f'remanso_{index}', ['remanso'], 'spin', at=rounded(foot + np.array((0, 0.05, 0))), axis='y', speed=0.35 * (-1) ** index)
    for q in range(6):
        b = q * TAU / 6 + index
        boulder(c, (foot[0] + math.sin(b) * 2.7, 14.1, foot[2] + math.cos(b) * 2.7), (0.8, 1.2 + 0.4 * (q % 2), 0.75), CLIFF if q % 3 else MOSS, 7, 4)
    k.lamp(tuple(foot + o * 2.4 + np.array((0, 2.0, 0))), '#9fe0ff', 420, 0.5)
    k.point('sound', tuple(foot), a, kind='waterfall', radius=24)
    return foot


def roots(k, c):
    rng = random.Random(61)
    edge, _ = even(curve(ISLE + ISLE[:1], 1.0), 3.1)
    n = outward(edge)
    for (x, z), m in zip(edge, n):
        if math.hypot(x - DRUM[0], z - DRUM[1]) < 16 or 126 < z < 138 or math.hypot(x - 286, z - 87) < 7 or rng.random() < 0.42:
            continue
        o = np.array((m[0], 0.0, m[1]))
        side = np.array((o[2], 0.0, -o[0])) * rng.choice((-1, 1))
        top = rng.uniform(19.5, 24.0)
        base = np.array((x, 0.0, z)) + o * 1.2
        path = [base + (0, top, 0) - o * 0.8, base + (0, top - 0.6, 0) + o * 0.9 + side * 0.4, base + (0, lerp(top, 14, 0.42), 0) + o * 1.7 + side * rng.uniform(0.6, 1.6), base + (0, 16.6, 0) + o * 2.5 + side * rng.uniform(0.4, 2.2), base + (0, 13.6, 0) + o * rng.uniform(4.2, 5.6) + side * rng.uniform(1.4, 3.2)]
        thick = rng.uniform(0.38, 0.66)
        c.tube(path, np.interp(np.linspace(0, 1, len(path)), [0, 0.3, 1], [thick * 0.5, thick, 0.12]), 'bark', 4, caps=(False, False))


def ivy(k, c, s):
    for name, y0, y1, a, wide, seed in (('vespera', 33.0, 47.0, -2.2, 0.85, 1), ('vespera', 32.0, 40.0, -2.9, 0.7, 2), ('corner', 17.0, 30.0, -2.9, 0.8, 3), ('owls', 18.0, 33.0, -2.5, 0.85, 4), ('plum', 20.0, 36.0, -2.0, 0.8, 5), ('spire', 20.0, 40.0, -2.4, 0.7, 6), ('south', 20.0, 38.0, 0.7, 0.8, 7), ('east', 18.0, 34.0, 1.2, 0.8, 8), ('owls', 20.0, 29.0, -1.2, 0.7, 9)):
        vine(c, s[name][0], y0, y1, a, wide, MOSS if seed % 3 == 0 else VINE, seed)


def boat(k):
    c = Clay(174)
    rows = []
    for t in np.linspace(0, 1, 8):
        z = lerp(-1.7, 1.7, t)
        w = 0.72 * math.sin(math.pi * (0.1 + 0.82 * t)) ** 0.6
        up = 0.5 * abs(2 * t - 1) ** 2.4
        rows.append([(-w, 0.42 + up, z), (-w * 0.8, 0.05 + up * 0.6, z), (0, -0.12 + up * 0.8, z), (w * 0.8, 0.05 + up * 0.6, z), (w, 0.42 + up, z)])
    rows = np.array(rows)
    skin(c, rows, TEAL, (0, -1, 0))
    skin(c, rows + (0, 0.05, 0), MAUVE, (0, 1, 0))
    for side in (0, 4):
        c.rail(rows[:, side] + (0, 0.02, 0), 0.12, 0.1, BRASS, (0, 1, 0), 0.03)
    for z in (-0.6, 0.55):
        c.box((1.2, 0.07, 0.34), (0, 0.32, z), MAUVE, c=0.02, bottom=True)
    c.tube([(0, 0.6, 1.5), (0, 1.5, 1.72), (0, 1.62, 1.95)], 0.05, TIMBER, 5)
    lantern(c, (0, 1.2, 1.98), 0.5)
    k.proto('bote', c, reach=260)


def hut(k):
    x, z = HUT
    a = towards(x, z) + 0.12
    deck = LAKE + 0.7
    c = Clay(173)
    rng = c.rng
    with c.at(x, deck, z, a):
        for q in range(8):
            w = 5.0 - 0.12 * abs(q - 3.5)
            c.box((w, 0.14, 0.62), (rng.uniform(-0.08, 0.08), -0.07, -2.5 + q * 0.68), (MAUVE, ASH, MAUVE)[q % 3], yaw=rng.uniform(-0.02, 0.02), c=0.03, bottom=True)
        for px in (-2.1, 2.1):
            for pz in (-2.4, 0.0, 2.4):
                c.tube([(px, -4.4, pz), (px + rng.uniform(-0.08, 0.08), 0.1, pz)], [0.19, 0.16], TIMBER, 6)
        for q in range(9):
            c.box((1.7, 0.12, 0.56), (0.9, -0.09, 3.1 + q * 0.62), (ASH, MAUVE)[q % 2], yaw=rng.uniform(-0.04, 0.04), c=0.03, bottom=True)
        for pz in (4.6, 7.9):
            for px in (0.1, 1.7):
                c.tube([(px, -4.4, pz), (px, 0.62 if pz > 7 else 0.05, pz)], [0.15, 0.13], TIMBER, 6)
        c.rail([(0.2, -0.2, 2.6), (0.2, -0.2, 8.4)], 0.12, 0.14, TIMBER, (0, 1, 0), 0.02)
        c.rail([(1.6, -0.2, 2.6), (1.6, -0.2, 8.4)], 0.12, 0.14, TIMBER, (0, 1, 0), 0.02)
        t = Tower(0, -0.75, [(0.0, 1.8, RUBBLE), (0.7, 1.72, CREAMY), (2.7, 1.86, None)], (0.12, 0.05), 12, 1.4, 9)
        t.body(c)
        t.course(c, 0.62, 0.22, 0.12).course(c, 2.45, 0.24, 0.14)
        doorway(c, tuple(t.spot(0.02, 0.1, -0.06)), 0.1, 1.05, 1.95, SEA, False)
        for b in (-1.25, 1.35):
            t.window(c, 'round', 1.55, b, 0.62)
        h = Hat((0.12, 2.7, -0.7), 2.15, 6.4, 1.5, ((0, 0), (0.36, -8), (0.6, 44), (0.8, 110), (1, 150)), 0.86, 0.46, 0.7, 0.24, ((0.4, 0.05, 0.12),), 14, 11, TEAL, 0.17, 12, 0.09)
        h.build(c)
        h.band(c, 0.16, 0.07)
        h.sky(c, 7, (0.42, 0.62), (0.26, 0.66), True)
        c.tube([(1.75, 0.5, 8.2), (1.95, 1.75, 8.45), (2.1, 1.95, 8.9)], 0.06, TIMBER, 5)
        lantern(c, (2.1, 1.5, 8.95), 0.6)
        chunk(c, (0.8, 0.7, 0.8), (-1.85, 0, 1.5), MAUVE, 0.3, e=0.06)
        chunk(c, (0.6, 0.5, 0.6), (-1.75, 0.7, 1.45), ASH, -0.2, e=0.05)
        with c.at(-1.9, 0, 0.35):
            c.lathe([(0.34, 0.0), (0.42, 0.4), (0.34, 0.8), (0.001, 0.8)], MAUVE, 9)
        for q in range(2):
            c.tube([(2.0 + q * 0.18, 0.02, -0.3 - q * 0.2), (1.72 + q * 0.12, 2.3, -0.9 - q * 0.2)], 0.045, ASH, 5)
        c.tube([(0.5, 0.35, 8.1), (0.2, 1.5, 9.0), (-0.1, 2.35, 10.2)], [0.055, 0.04, 0.02], MAUVE, 5)
        c.tube([(-0.1, 2.35, 10.2), (-0.12, 0.6, 10.3), (-0.12, -0.35, 10.3)], 0.014, TRIM, 4)
        solid_star(c, (-0.12, -0.62, 10.3), 0.42, STAR, 0.32)
        chunk(c, (0.5, 0.42, 0.5), (0.55, 0, 7.55), BRASS, e=0.08)
    k.clay(c, 'casinha')
    place = lambda px, py, pz: tuple(np.array((x, deck + py, z)) + turn(a) @ np.array((px, 0.0, pz)))
    k.collider('box', place(0, -0.45, 0), half=(2.55, 0.45, 2.7), yaw=a, surface='wood')
    k.collider('box', place(0.9, -0.3, 5.8), half=(0.85, 0.3, 2.9), yaw=a, surface='wood')
    k.collider('cylinder', place(0.05, 1.7, -0.72), radius=1.9, height=3.4)
    k.mover('bote', ['bote'], 'bob', at=rounded(place(-0.9, LAKE - deck + 0.05, 6.2)), yaw=round(a + 0.12, 4), lift=0.07, roll=0.05, period=4.3)
    k.lamp(place(2.0, 1.5, 9.3), LAMPLIGHT, 120, 0.2)
    k.lamp(place(-0.6, 2.2, 1.9), LAMPLIGHT, 140, 0.25)
    k.lamp(place(0.2, 2.4, 0.9), LAMPLIGHT, 70, 0.2)
    k.point('smoke', place(0.12, 8.6, -0.7), 0, size=0.35)
    return a


def crooked(k, c, t):
    begin = math.atan2(HUT[0] - t.x, HUT[1] - t.z)
    rng = random.Random(5)
    steps = [(begin + 0.1 + q * 0.19, LAKE + 0.75 + q * 0.46) for q in range(16)]
    for a, y in steps:
        p = t.spot(y, a, 0.8)
        chunk(c, (1.75, 0.22, 1.02), (p[0], y, p[2]), (MAUVE, ASH)[rng.random() < 0.35], a + math.pi / 2 + rng.uniform(-0.07, 0.07), roll=rng.uniform(-0.05, 0.05), e=0.04, grow=0.98, bottom=True)
        if rng.random() < 0.6:
            c.tube([t.spot(y - 1.1, a, -0.1), t.spot(y - 0.04, a, 1.3)], 0.09, TIMBER, 5)
    posts_ = [t.spot(y + 0.2 + rng.uniform(-0.05, 0.05), a, 1.6) for a, y in steps[::3]]
    for p in posts_:
        c.tube([p, p + (rng.uniform(-0.08, 0.08), 1.05, rng.uniform(-0.08, 0.08))], [0.08, 0.06], TIMBER, 5)
    c.tube(smooth_path([p + (0, 0.88 - 0.12 * (q % 2), 0) for q, p in enumerate(posts_)], 3), 0.035, TRIM, 4)
    a, y = steps[-1]
    doorway(c, tuple(t.spot(y + 0.24, a + 0.24, -0.05)), a + 0.24, 1.15, 2.1, TEAL, True)


def garden(k):
    x, z = GARDEN
    c = Clay(175)
    rng = c.rng
    r = 2.75
    n = 13
    a = np.linspace(0, TAU, n + 1)
    c.loft([np.stack([x + np.sin(a[:-1]) * q, np.full(n, WARD + y), z + np.cos(a[:-1]) * q], 1) for q, y in ((r, -0.1), (r * 0.97, 0.5), (r * 0.9, 0.58), (r * 0.82, 0.5))], RUBBLE, caps=(False, False))
    c.face(np.stack([x + np.sin(a[:-1]) * r * 0.84, np.full(n, WARD + 0.47), z + np.cos(a[:-1]) * r * 0.84], 1), MOSS, (0, 1, 0))
    for q in range(8):
        b, d = rng.random() * TAU, rng.uniform(0.5, 1.9)
        px, pz, tall = x + math.sin(b) * d, z + math.cos(b) * d, rng.uniform(0.5, 1.7)
        lean = rng.uniform(-0.12, 0.12)
        c.tube([(px, WARD + 0.4, pz), (px + lean, WARD + 0.45 + tall, pz)], [0.13, 0.09], TRIM, 6)
        with c.at(px + lean, WARD + 0.42 + tall, pz):
            c.lathe([(0.001, 0.42), (0.26, 0.34), (0.5, 0.1), (0.52, -0.02), (0.1, 0.02)], ('glow_mint', VIOLET, 'glow_pink')[q % 3], 9)
    for q in range(4):
        b = q * TAU / 4 + 0.6
        crystal(c, (x + math.sin(b) * 1.5, WARD + 0.4, z + math.cos(b) * 1.5), rng.uniform(1.4, 2.6), rng.uniform(0.24, 0.36), (VIOLET, 'glow_mint')[q % 2], (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)))
    k.clay(c, 'jardim')
    k.collider('cylinder', (x, WARD + 0.7, z), radius=r, height=1.6)
    k.lamp((x, WARD + 2.6, z), '#8dffd6', 190, 0.6)
    k.lamp((x + 2.4, WARD + 1.6, z - 1.6), SPELL, 120, 0.4)


def rug(c, wide, tall, m, trim, seed):
    rng = random.Random(seed)
    n = 6
    u = np.linspace(-1, 1, n)
    rows = []
    for t in np.linspace(0, 1, 5):
        rows.append(np.stack([u * wide / 2, np.full(n, -tall * t) - 0.05 * np.abs(u) * t, 0.1 * np.sin(u * 4 + seed) * t + 0.02], 1))
    rows = np.array(rows)
    for lift, way in ((0.02, 1), (-0.02, -1)):
        c.sheet(rows + (0, 0, lift), m, (0, 0, way))
    for lift, way in ((0.045, 1), (-0.045, -1)):
        for edge in (0, -2):
            pair = np.stack([lerp(rows[:, edge % n], rows[:, (edge + 1) % n], v) for v in ((0.25, 0.6) if edge == 0 else (0.4, 0.75))], 1)
            c.sheet(pair + (0, 0, lift), trim, (0, 0, way))
        star_ = np.array([(math.sin(q * math.pi / 5) * (0.34 if q % 2 == 0 else 0.15), -tall * 0.5 + math.cos(q * math.pi / 5) * (0.34 if q % 2 == 0 else 0.15), lift * 1.6 + rows[2][n // 2][2]) for q in range(10)])
        patch(c, np.vstack([star_, star_.mean(0)]), [(q, (q + 1) % 10, 10) for q in range(10)], trim, (0, 0, way))
    for q in range(7):
        px = lerp(-wide / 2 + 0.08, wide / 2 - 0.08, q / 6)
        c.tube([(px, -tall - 0.02, 0.05), (px + rng.uniform(-0.04, 0.04), -tall - 0.3, 0.05)], [0.05, 0.02], trim, 4, caps=(False, False))


def laundry(k):
    x, z = LINE
    a = math.pi
    c = Clay(176)
    rng = c.rng
    spots = [(-6.4, 0.0), (0.0, 0.25), (6.4, 0.0)]
    with c.at(x, WARD, z, a):
        for px, pz in spots:
            c.tube([(px, -0.2, pz), (px + rng.uniform(-0.1, 0.1), 3.7, pz)], [0.17, 0.11], TIMBER, 7)
            c.tube([(px - 0.7, 3.3, pz), (px + 0.7, 3.42, pz)], 0.08, TIMBER, 5)
            bead(c, (px, 3.8, pz), 0.17, BRASS, 7, 5)
        for (p0, z0), (p1, z1) in zip(spots, spots[1:]):
            c.tube(smooth_path([(p0, 3.4, z0), ((p0 + p1) / 2, 3.12, (z0 + z1) / 2), (p1, 3.4, z1)], 4), 0.035, TRIM, 4, caps=(False, False))
        with c.at(-8.6, 0, 0.7):
            c.lathe([(0.95, 0.0), (1.2, 0.75), (1.26, 0.8), (1.12, 0.8), (1.05, 0.62)], MAUVE, 13)
            for y, r in ((0.2, 1.03), (0.6, 1.17)):
                torus(c, (0, y, 0), r, 0.05, BRASS, 14, 4, (0, 1, 0))
            for q in range(7):
                b = q * TAU / 7
                bead(c, (math.sin(b) * 0.62 * (q % 3 > 0), 0.72 + 0.1 * (q % 2), math.cos(b) * 0.62 * (q % 3 > 0)), 0.42, 'snow_fresh', 7, 5)
            c.tube([(0.5, 0.7, 0.2), (0.95, 1.9, 0.5)], 0.05, ASH, 5)
        with c.at(8.3, 0, 0.5, 0.4):
            c.lathe([(0.5, 0.0), (0.66, 0.5), (0.6, 0.5), (0.5, 0.3)], 'thatch', 10)
            c.tube([(-0.35, 0.42, 0.0), (0.3, 0.5, 0.1)], 0.22, 'cloth_red', 7)
            c.tube([(-0.2, 0.62, -0.15), (0.35, 0.6, -0.1)], 0.18, 'cloth_blue', 7)
        for q, (px, w, m, trim) in enumerate(((-4.7, 1.9, 'cloth_red', STAR), (1.7, 1.7, 'cloth_green', TRIM))):
            with c.at(px, 3.16, 0.12):
                rug(c, w, 2.35, m, trim, q + 2)
        with c.at(-8.6, 0, 2.5, 0.25):
            chunk(c, (0.16, 1.3, 0.16), (0, 0, 0), TIMBER, e=0.03)
            chunk(c, (2.7, 1.25, 0.12), (0, 1.15, 0.06), MAUVE, e=0.05, bottom=True)
    k.clay(c, 'varal', detail=True)
    for name, w, m, trim, seed in (('tapete_a', 2.0, 'cloth_blue', STAR, 5), ('tapete_b', 1.8, 'cloth_white', BRASS, 7)):
        c = Clay(177 + seed)
        rug(c, w, 2.35, m, trim, seed)
        k.proto(name, c, reach=130)
    place = lambda px, py, pz: tuple(np.array((x, WARD + py, z)) + turn(a) @ np.array((px, 0.0, pz)))
    k.mover('tapete_a', ['tapete_a'], 'swing', at=rounded(place(-1.9, 3.16, 0.16)), yaw=round(a, 4), axis='x', angle=0.32, period=2.6)
    k.mover('tapete_b', ['tapete_b'], 'swing', at=rounded(place(4.4, 3.16, 0.16)), yaw=round(a, 4), axis='x', angle=0.5, period=1.7)
    for px, pz in spots:
        k.collider('cylinder', place(px, 1.8, pz), radius=0.2, height=3.8, surface='wood')
    k.collider('cylinder', place(-8.6, 0.5, 0.7), radius=1.25, height=1.4, surface='wood')
    k.collider('box', place(8.3, 0.4, 0.5), half=(0.7, 0.6, 0.7), yaw=a, surface='wood')
    k.text('LAUNDRY||LAVANDERIA', place(-8.55, 2.14, 2.66), a + 0.25 + math.pi, size=0.32, color='#fff0c8')
    k.text('Do not wring the ones that complain||Não torça os que reclamarem', place(-8.55, 1.62, 2.66), a + 0.25 + math.pi, size=0.15, color='#fff0c8')
    for px in (-7.4, 0.0, 6.2):
        k.lamp(place(px, 3.3, 2.4), LAMPLIGHT, 85, 0.3)
    k.spot(place(-7.3, 0, 2.1), a + math.pi - 0.9, 'talk')
    for px, pz in spots[:2]:
        seat(k, place(px + 0.5, 3.5, pz), a, kind='owl')
    k.point('carpet', (303.6, WARD + 0.02, 154.4), -math.pi / 2, dock='ward')
    k.point('lights', (289.0, WARD + 15.0, 113.0), 0, radius=12.0, height=5.0, count=36)


SHOPS = (
    ('HATS TO MEASURE||CHAPÉUS SOB MEDIDA', 'from tower size up||de torre para cima', 'hat', 'roof_shingles', 'cloth_white'),
    ('COFFEE POTION||POÇÃO DE CAFÉ', 'wakes even Mondays||acorda até segunda-feira', 'brew', 'cloth_red', 'cloth_white'),
    ('USED SPELLS||FEITIÇOS USADOS', 'warranty ends at midnight||garantia até a meia-noite', 'spell', 'cloth_blue', 'planks_yellow'),
    ('WANDS: NEW BATTERIES||VARINHAS: TROCO A PILHA', 'while you vanish||enquanto você some', 'wand', 'cloth_green', 'cloth_white'),
    ('LOST AND FOUND||ACHADOS E PERDIDOS', 'the invisible cloak is here, we think||a capa invisível está aqui, achamos', 'lost', 'planks_brown', 'planks_yellow')
)


def goods(c, kind):
    if kind == 'hat':
        with c.at(-1.72, 0, 0.42):
            c.tube([(0, 0, 0), (0, 1.05, 0)], 0.05, TIMBER, 5)
            c.lathe([(0.24, 0.0), (0.05, 0.1)], TIMBER, 7)
            Hat((0, 1.0, 0), 0.3, 1.15, 1.2, LOP, 0.85, 0.75, 0.16, 0.2, n=9, rows=6, m=SEA, hem=0.05, seed=5, tip=0.03).build(c)
    elif kind == 'brew':
        for q, (x, r, m) in enumerate(((0.36, 0.13, 'glow_mint'), (0.76, 0.16, 'glow_pink'), (1.14, 0.12, 'glow_volt'))):
            with c.at(x, 1.02, 0.34):
                c.lathe([(r, 0.0), (r * 1.25, r * 1.1), (r * 0.42, r * 2.3), (r * 0.42, r * 3.1)], known(m, STAR), 7, caps=(False, True))
    elif kind == 'spell':
        c.slab((1.5, 0.5, 0.42), (0.78, 0.0, 0.42), TIMBER, skip=('bottom', 'back'))
        for q, (x, y, r, m) in enumerate(((0.34, 0.62, 0.2, 'glow_ice'), (0.78, 0.68, 0.26, STAR), (1.2, 0.6, 0.18, 'glow_pink'))):
            solid_star(c, (x, y, 0.42), r, known(m, STAR), 0.4, 0.2 * q - 0.2, 5, 0.5, 0.3 * q)
    elif kind == 'wand':
        with c.at(-1.72, 0, 0.42):
            c.lathe([(0.24, 0.0), (0.3, 0.28), (0.26, 0.62), (0.2, 0.6)], ASH, 8)
            torus(c, (0, 0.46, 0), 0.29, 0.03, BRASS, 8, 3, (0, 1, 0))
            for q in range(5):
                a = q * TAU / 5
                top = (math.sin(a) * 0.3, 1.0 + 0.1 * (q % 3), math.cos(a) * 0.16)
                c.tube([(math.sin(a) * 0.1, 0.4, math.cos(a) * 0.08), top], [0.035, 0.022], (MAUVE, TIMBER)[q % 2], 4, caps=(False, False))
                bead(c, top, 0.055, (STAR, known('glow_ice', STAR))[q % 2], 5, 4)
    else:
        c.tube([(-0.3, 3.0, 0.3), (0.0, 3.24, 0.34), (0.3, 3.0, 0.3), (-0.3, 3.0, 0.3)], 0.025, BRASS, 4, caps=(False, False))
        c.tube([(0.0, 3.24, 0.34), (0.0, 3.42, 0.3)], 0.02, BRASS, 4, caps=(False, False))
        c.slab((0.42, 0.26, 0.02), (0.0, 2.7, 0.32), 'cloth_white', roll=0.12, skip=('bottom', 'back'))
        with c.at(-1.72, 0, 0.42, 0.3):
            c.slab((0.5, 0.36, 0.34), (0, 0, 0), ASH, skip=('bottom',))
            c.tube([(0.05, 0.3, 0), (0.12, 1.15, 0.04), (0.02, 1.22, 0.1)], 0.028, TIMBER, 4)
            c.lathe([(0.03, 0.42), (0.13, 0.55), (0.05, 1.02)], 'cloth_red', 6)


def bunting(c, p, n, s):
    spot = lambda v, y, off: np.array([np.interp(v, s, p[:, 0]) - np.interp(v, s, n[:, 0]) * off, y, np.interp(v, s, p[:, 1]) - np.interp(v, s, n[:, 1]) * off])
    tones = ('cloth_red', 'planks_yellow', 'cloth_green', 'cloth_white', 'cloth_blue')
    knots = [STALLS[0] - 5.0, *[(a + b) / 2 for a, b in zip(STALLS, STALLS[1:])], STALLS[-1] + 4.4]
    for q, (a, b) in enumerate(zip(knots, knots[1:])):
        count = int((b - a) / 0.72)
        t = np.linspace(0, 1, count + 1)
        line = np.array([spot(lerp(a, b, u), WARD + 6.1 - 1.15 * math.sin(u * math.pi), 3.82) for u in t])
        c.tube(line[::2] if count % 2 == 0 else np.vstack([line[::2], line[-1:]]), 0.022, TIMBER, 3, caps=(False, False))
        bead(c, tuple(line[0]), 0.1, BRASS, 5, 3)
        for j in range(count):
            l, r = lerp(line[j], line[j + 1], 0.14), lerp(line[j], line[j + 1], 0.86)
            want = np.array((spot(a, 0, 1.0) - spot(a, 0, 0.0)))
            c.face([l, r, (l + r) / 2 - (0, 0.62, 0)], tones[(j + q) % 5], want)


def shops(k):
    c = Clay(181)
    p, _, s = ramp_line(2.7)
    n = outward(p)
    front = gate_arch(2.2, 1.9, 3.75)
    niche = np.vstack([[(-2.2, -0.05)], front, [(2.2, -0.05)]])
    leaf = np.vstack([[(-0.56, 0.0)], gate_arch(0.56, 1.7, 2.45)[::2], [(0.56, 0.0)]])
    up = lambda pts, z: np.c_[pts, np.full(len(pts), z)]
    for v, (name, note, kind, m, other) in zip(STALLS, SHOPS):
        px, pz, nx, nz = (float(np.interp(v, s, q)) for q in (p[:, 0], p[:, 1], n[:, 0], n[:, 1]))
        a = math.atan2(-nx, -nz)
        x, z = px - nx * 3.55, pz - nz * 3.55
        with c.at(x, WARD, z, a):
            panel(c, up(niche, 0.17), BLUSH, (0, 0, 1), (0.74, 0.4))
            c.rail(up(niche, 0.2), 0.36, 0.3, TRIM, (0, 0, 1), caps=(False, False), profile=SQUARE)
            panel(c, up(leaf + (-1.0, 0.0), 0.24), m, (0, 0, 1))
            c.rail(up(leaf + (-1.0, 0.0), 0.24), 0.15, 0.16, TIMBER, (0, 0, 1), caps=(False, False), profile=SQUARE)
            c.disc(0.2, (-1.0, 1.72, 0.26), AMBER, 8)
            bead(c, (-0.62, 1.08, 0.3), 0.06, BRASS, 6, 4)
            c.slab((1.4, 0.12, 0.42), (-1.0, 0, 0.36), SLAB, skip=('bottom', 'back'))
            pane(c, 'wide', (0.78, 0.98, 0.16), 0, 0.64, AMBER, deep=0.2, thick=0.2)
            for q in range(6):
                l, r = -0.16 + q * 0.32, 0.16 + q * 0.32
                c.quads(c.put([(l, 2.98, 0.2), (r, 2.98, 0.2), (r, 2.58, 1.0), (l, 2.58, 1.0), (l, 2.4, 1.0), (r, 2.4, 1.0)]) + np.array([(0, 3, 2, 1), (3, 4, 5, 2)]), np.zeros((2, 4, 2)), other if q % 2 else m)
            chunk(c, (3.7, 0.6, 0.14), (0, 3.86, 0.2), MAUVE, e=0.05, grow=1.0, bottom=True)
            goods(c, kind)
            c.tube([(-2.05, 2.75, 0.2), (-2.05, 2.95, 0.5), (-2.05, 2.8, 0.66)], 0.04, TIMBER, 4, caps=(False, False))
            lantern(c, (-2.05, 2.1, 0.66), 0.42)
            to = lambda *q: tuple(c.world(q))
            k.text(name, to(0, 4.16, 0.36), a + math.pi, size=0.27, color='#ffe9b8', glow=0.55)
            k.text(note, to(0, 3.3, 0.22), a + math.pi, size=0.125, color='#ffe9b8', glow=0.3)
            k.lamp(to(-1.5, 2.6, 1.7), LAMPLIGHT, 190, 0.3)
            k.lamp(to(0.8, 2.0, 1.6), LAMPLIGHT, 130, 0.3)
        if kind in ('hat', 'brew', 'lost'):
            k.spot((x - nx * 1.7 - nz * 0.5, WARD, z - nz * 1.7 + nx * 0.5), a + math.pi, {'hat': 'photo', 'brew': 'talk', 'lost': 'phone'}[kind])
    bunting(c, p, n, s)
    k.clay(c, 'vendinhas', detail=True)


def braziers(k):
    x, z = DRUM
    c = Clay(178)
    for s in (-1, 1):
        a = WEST + s * 0.42
        px, pz = x + math.sin(a) * 13.35, z + math.cos(a) * 13.35
        with c.at(px, HIGH + 1.3, pz):
            c.lathe([(0.2, 0.0), (0.16, 0.5), (0.3, 0.62), (0.58, 0.95), (0.5, 0.95), (0.3, 0.75), (0.001, 0.72)], BRASS, 9)
        k.point('fire', (px, HIGH + 2.05, pz), 0, size=0.7)
        k.lamp((px + math.sin(a) * -0.9, HIGH + 2.9, pz + math.cos(a) * -0.9), '#ff9a4a', 190, 0.3)
    k.clay(c, 'braseiros')


def gateposts(k):
    c = Clay(179)
    for q, (x, z) in enumerate(((278.25, 162.75), (280.3, 156.75))):
        way = math.atan2(DRUM[0] - x, DRUM[1] - z)
        chunk(c, (1.7, 2.3, 1.7), (x, HIGH - 0.6, z), BLOCK, way, e=0.16)
        chunk(c, (2.0, 0.34, 2.0), (x, HIGH + 1.62, z), TRIM, way, e=0.1, bottom=True)
        k.place(f'coruja{2 - q * 2}', (x, HIGH + 1.92, z), way + (0.35 if q else -0.35), 1.15)
        k.collider('box', (x, HIGH + 0.7, z), half=(0.85, 1.4, 0.85), yaw=way)
    k.clay(c, 'terraco:guardas')


def hidden(k, foot):
    k.point('spark', (291.6, WARD, 153.6), 0)
    k.point('spark', (265.4, WARD, 137.4), 0)
    k.point('spark', (float(foot[0]), LAKE, float(foot[2])), 0)
    k.point('spark', (DRUM[0] - 23.0, HIGH + 3.9, DRUM[1]), 0)


def life(k, s):
    foam(k)
    c = Clay(170)
    foot = [cascade(k, c, q) for q in range(len(FALLS))]
    roots(k, c)
    ivy(k, c, s)
    crooked(k, c, s['corner'][0])
    k.clay(c, 'raizes')
    boat(k)
    hut(k)
    garden(k)
    laundry(k)
    shops(k)
    tunnel(k)
    signpost(k)
    climb(k)
    braziers(k)
    gateposts(k)
    hidden(k, foot[0])


def tunnel(k):
    c = Clay(187)
    at, a = k.mouth(0.0, 32.9)
    with c.at(*at, a):
        to = lambda *q: tuple(c.world(q))
        solid_star(c, (0, -1.34, 0.5), 0.72, STAR, 0.4)
        chunk(c, (6.9, 1.42, 0.16), (0, -0.52, 0.16), MAUVE, e=0.06, grow=1.0, bottom=True)
        for s in (-1, 1):
            chunk(c, (0.2, 1.7, 0.24), (s * 3.2, -0.66, 0.16), TIMBER, e=0.05, grow=1.0, bottom=True)
            bead(c, (s * 3.2, 0.66, 0.32), 0.09, BRASS, 6, 4)
        k.text('MIND YOUR HAT||CUIDADO COM O CHAPÉU', to(0, 0.42, 0.36), a + math.pi, size=0.44, color='#ffe9b8', glow=0.6)
        k.text('the last one is still up here||o último ainda está aqui em cima', to(-0.2, -0.2, 0.36), a + math.pi, size=0.21, color='#e4d6ff', glow=0.35)
        with c.at(2.75, 0.84, 0.3, 0.4, roll=-0.24):
            Hat((0, 0, 0), 0.42, 1.5, 1.2, LOP, 0.85, 0.75, 0.16, 0.2, n=9, rows=6, m=SEA, hem=0.06, seed=9, tip=0.03).build(c)
    for v in (-4.7, 4.7):
        at, a = k.mouth(v, 28.2)
        with c.at(*at, a):
            c.tube([(0, 1.35, 0.0), (0, 1.62, 0.6), (0, 1.3, 0.95)], 0.07, TIMBER, 5, caps=(False, False))
            lantern(c, (0, 0.1, 0.95), 0.8)
            k.lamp(tuple(c.world((0, 0.6, 1.7))), LAMPLIGHT, 190, 0.35)
    k.clay(c, 'corte:placa', detail=True)


WAYS = (
    ('STAR HALL||SALÃO DAS ESTRELAS', 3.34, 1.86, 1, 0.06, MAUVE, 0.27),
    ('MOON TERRACE||TERRAÇO DA LUA', 2.76, 1.62, -1, 0.14, SEA, 0.27),
    ('OWL TOWER||CORUJAL', 2.2, 1.2, 1, 0.12, TIMBER, 0.27),
    ('MONDAY (CLOSED)||SEGUNDA (FECHADA)', 1.68, 1.6, -1, -0.2, ASH, 0.23)
)


def signpost(k):
    c = Clay(191)
    x, z, a = 288.3, 111.3, 3.0
    with c.at(x, WARD + 0.34, z, a):
        c.lathe([(0.36, -0.1), (0.3, 0.12), (0.14, 0.22)], SLAB, 7)
        c.tube([(0, 0.1, 0), (0.03, 2.1, 0), (-0.02, 3.8, 0)], [0.12, 0.1, 0.08], TIMBER, 6)
        solid_star(c, (-0.02, 4.06, 0), 0.34, STAR, 0.4)
        for text, y, half, way, turn_, m, size in WAYS:
            with c.at(0.12 * way, y, 0.17, turn_):
                w = np.array([(-half, -0.22), (half - 0.06, -0.24), (half + 0.34, 0.0), (half - 0.06, 0.24), (-half - 0.05, 0.22), (-half + 0.12, 0.0)]) * (way, 1)
                front, back = np.c_[w, np.full(6, 0.05)], np.c_[w, np.full(6, -0.05)]
                patch(c, front, [(0, 1, 3, 4, 5), (1, 2, 3)], m, (0, 0, 1))
                patch(c, back, [(0, 1, 3, 4, 5), (1, 2, 3)], m, (0, 0, -1))
                for q in range(6):
                    p, r = front[q], front[(q + 1) % 6]
                    c.face([p, r, r - (0, 0, 0.1), p - (0, 0, 0.1)], TIMBER, np.r_[(p + r)[:2] / 2, 0.0])
                k.text(text, rounded(c.world((0, 0, 0.075))), a + turn_ + math.pi, size=size, color='#ffe9b8', glow=0.45)
    k.clay(c, 'orbitas:rumos', detail=True)


def climb(k):
    p, y, s = ramp_line(2.7)
    n = outward(p)
    for v in np.arange(11.0, s[-1] - 8.0, 14.2):
        x, h, z, u, w = (float(np.interp(v, s, q)) for q in (p[:, 0], y, p[:, 1], n[:, 0], n[:, 1]))
        k.place('candeia', (x + u * 3.36, h + 1.1, z + w * 3.36), math.atan2(-u, -w))
        k.lamp((x + u * 2.4, h + 2.6, z + w * 2.4), LAMPLIGHT, 130, 0.25)


def colours(k, s):
    teal, aqua, pink = '#2aa3b3', '#5ad9e0', '#ff74aa'
    pennon(k, s['dome'][0], 66.8, towards(*DOME) - 0.34, 1.9, 8.4, pink)
    for q, tone in ((10, pink), (12, aqua), (14, pink)):
        pennon(k, s['drum'], 44.6, q * TAU / 16 + 0.1 + TAU / 32, 1.6, 6.8, tone)
    pennon(k, s['east'][0], 46.2, 2.6, 1.5, 6.4, pink)
    pennon(k, s['south'][0], 55.0, 1.2, 1.5, 7.6, teal)
    pennon(k, s['plum'][0], 46.4, 1.2, 1.5, 6.4, pink)
