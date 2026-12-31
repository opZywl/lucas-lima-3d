import json

from arcano_den import glow_clay, glyph, rock, signpost
from arcano_timber import *

LAYOUT = json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))
ROAD = np.array(LAYOUT['roads']['grove']['points'], float)
DOOR = np.array((251.8, 27.6, -108.0))
CREAM, BOARD = np.array((255, 240, 212)), np.array((116, 78, 132))


def gap(x, z):
    return float(np.min(np.hypot(ROAD[:, 0] - x, ROAD[:, 2] - z)))


def road_y(x, z):
    return float(ROAD[np.argmin(np.hypot(ROAD[:, 0] - x, ROAD[:, 2] - z)), 1])


def on(b, x, z, lift=0.0):
    return np.array((x, float(b.ground(x, z)) + lift, z))


def near(x, z):
    i = int(np.argmin(np.hypot(ROAD[:, 0] - x, ROAD[:, 2] - z)))
    return ROAD[i], unit(np.array((ROAD[i][0] - x, 0.0, ROAD[i][2] - z)))


def seat(b, x, z, r, deep):
    here = float(b.ground(x, z))
    low = min(float(b.ground(x + math.cos(a) * r, z + math.sin(a) * r)) for a in np.linspace(0, TAU, 8, endpoint=False))
    return np.array((x, max(min(low, here), here - deep), z))


def sky_rock(heap, b, x, z, tall, face, seed, moss='hedge'):
    dice = np.random.default_rng(seed)
    base = on(b, x, z)
    way = unit(np.array((math.cos(face), 0, math.sin(face))))
    side = np.array((-way[2], 0, way[0]))
    top = base[1] + tall
    a = np.linspace(0, TAU, 11, endpoint=False) + dice.uniform(0, 0.3)
    rows = []
    for t, along, r, jag in ((0.0, -0.5, 3.0, 0.16), (0.3, -0.35, 2.5, 0.13), (0.62, 0.0, 2.15, 0.1), (0.88, 0.45, 2.3, 0.08), (1.0, 0.6, 2.1, 0.05)):
        rr = r * (1 + dice.uniform(-jag, jag, 11)) * (1 + 0.34 * np.maximum(0, np.cos(a)) ** 2 * t)
        y = base[1] - 0.9 + (tall + 0.9) * t
        rows.append(base * (1, 0, 1) + UP * y + way * (np.cos(a) * rr + along)[:, None] + side * (np.sin(a) * rr)[:, None])
    loft(np.array(rows), 'rock_cliff', heap, True, 3.0, (False, moss), angle=26)
    for k in range(3):
        q = face + math.pi + (k - 1) * 0.7
        d = np.array((math.cos(q), 0, math.sin(q)))
        p = on(b, x + d[0] * (3.2 + 0.4 * k), z + d[2] * (3.2 + 0.4 * k))
        rock(heap, p - UP * 0.1, (1.5 - 0.2 * k, tall * (0.42 - 0.08 * k), 1.3 - 0.15 * k), 'rock_cliff', seed * 7 + k, 10, moss)
    centre = base * (1, 0, 1) + way * 0.6 + UP * top
    b.collider('cylinder', rounded(centre - UP * (tall / 2 + 0.05)), radius=2.0, height=round(tall + 0.1, 2))
    b.point('rock', centre + UP * 0.02, yaw_of(way[0], way[2]), kind='wolf')
    b.data['clear'].append([round(x, 1), round(z, 1), 5.5])
    return centre


def fallen(heap, b, path, radii, seed, stubs=()):
    log = Soft(0.35)
    p, _ = log.path(path, radii, 1.0, knots=0.05, seed=seed)
    s = measure(p) / measure(p)[-1]
    for t, turn, far, r in stubs:
        i = int(np.searchsorted(s, t))
        way = unit(p[min(i + 1, len(p) - 1)] - p[i - 1])
        side = unit(np.cross(way, UP))
        up = np.cross(side, way)
        d = side * math.cos(turn) + up * math.sin(turn)
        log.path([p[i], p[i] + d * far * 0.6 + way * far * 0.1, p[i] + d * far + way * far * 0.35], (r, r * 0.7, r * 0.4), 0.7, seed=seed + int(t * 100))
    return log


def stump(name, seed, tall, r, eyes):
    soft = Soft(0.3)
    soft.path([(0, -0.4, 0), (0.03, tall * 0.5, 0), (0.0, tall, 0.04)], (r * 1.12, r, r * 0.94), 0.5, seed=seed)
    dice = random.Random(seed)
    for k in range(5):
        a = TAU * k / 5 + dice.uniform(-0.2, 0.2)
        d = np.array((math.cos(a), 0, math.sin(a)))
        soft.path([(d * r * 0.5) + UP * 0.45, d * r * 1.35 + UP * 0.12, d * r * 2.1 - UP * 0.25], (r * 0.5, r * 0.32, r * 0.12), 0.4, seed=k)
    soft.dig((0, tall * 0.52, -r * 0.95), (r * 0.52, r * 0.46, r * 0.5))
    heap = Heap(name)
    sprout(heap, soft, 360, seed, 0.03, 0.14, edge=0.7)
    look = Clay(name + '_olhos', 2)
    for s in (-1, 1):
        look.lathe([(0.0, -0.1), (0.075, -0.02), (0.06, 0.06), (0.0, 0.1)], eyes, 6, (s * r * 0.19, tall * 0.53, -r * 0.62))
    return heap, look


def tilted(clay, b, at, yaw, w, h, body, size, tall, lean, seed, tone='#fff0d8'):
    x, z = at
    room = gap(x, z)
    if room < 3.6:
        print('PERTO DA RUA', at, round(room, 2))
    return signpost(b, clay, (x, 0, z), yaw, w, h, body, size, tall, lean, seed=seed, tone=tone)


def gate(b, heap, trim):
    x, y, z = DOOR
    trees = Soft(0.5)
    left = ((245.9, 26.2, -109.0), (245.6, 30.6, -109.2), (246.2, 34.4, -108.6), (248.4, 37.4, -108.0), (251.4, 38.8, -107.9), (254.2, 38.4, -108.4))
    right = ((257.8, 26.2, -107.0), (258.5, 30.2, -106.8), (258.0, 34.0, -107.4), (255.6, 37.0, -108.2), (252.4, 38.2, -108.7), (249.4, 38.6, -108.6))
    trees.path(left, (1.95, 1.4, 1.22, 1.0, 0.72, 0.3), 0.9, knots=0.06, seed=1)
    trees.path(right, (1.9, 1.36, 1.18, 0.96, 0.66, 0.26), 0.9, knots=0.06, seed=2)
    limbs = (
        (((246.2, 34.2, -108.6), (243.4, 37.6, -109.6), (240.8, 40.4, -108.4), (239.6, 44.4, -109.2)), (0.95, 0.66, 0.42, 0.12)),
        (((246.4, 35.4, -108.6), (246.2, 40.2, -109.4), (244.8, 44.2, -108.0), (245.4, 48.0, -108.6)), (0.9, 0.6, 0.38, 0.1)),
        (((242.8, 38.2, -109.4), (240.0, 38.6, -111.2), (237.4, 40.6, -111.0)), (0.42, 0.26, 0.08)),
        (((258.2, 33.6, -107.2), (261.2, 36.6, -106.4), (263.4, 40.2, -107.4), (265.8, 41.8, -106.6)), (0.95, 0.64, 0.42, 0.12)),
        (((257.6, 35.2, -107.6), (258.6, 39.8, -106.8), (257.4, 43.8, -108.2), (258.8, 47.4, -107.6)), (0.9, 0.58, 0.36, 0.1)),
        (((262.2, 38.4, -106.8), (262.0, 42.0, -105.4), (263.0, 45.0, -105.6)), (0.4, 0.24, 0.08)),
        (((251.4, 38.8, -107.9), (251.0, 42.4, -108.6), (252.6, 45.6, -108.0)), (0.6, 0.38, 0.1)),
        (((248.6, 37.4, -108.0), (248.0, 36.0, -105.8), (248.6, 35.6, -104.2)), (0.5, 0.3, 0.12)),
        (((255.4, 37.0, -108.2), (256.0, 35.8, -105.8), (255.4, 35.3, -104.4)), (0.46, 0.28, 0.1)),
    )
    for k, (path, radii) in enumerate(limbs):
        trees.path(path, radii, 0.9, knots=0.1, seed=k + 5)
    for foot, ways in (((245.9, -109.0), ((200, 5.0), (150, 4.4), (100, 3.4), (255, 4.2))), ((257.8, -107.0), ((-20, 4.8), (30, 4.6), (80, 3.6), (-75, 4.0)))):
        for turn, far in ways:
            q = math.radians(turn)
            d = np.array((math.cos(q), 0, math.sin(q)))
            e = np.cross(UP, d)
            pts = [on(b, foot[0] + d[0] * u + e[0] * v, foot[1] + d[2] * u + e[2] * v, up) for u, v, up in ((0.7, 0, 1.7), (1.9, 0.2, 0.6), (far * 0.7, 0.6, 0.18), (far, 0.2, -0.4))]
            trees.path(pts, (0.8, 0.56, 0.38, 0.16), 0.7, knots=0.08, seed=turn + 300)
    faces = ((np.array((245.75, 32.3, -109.0)), 0.5, 1.28), (np.array((258.35, 31.9, -107.0)), -0.5, 1.26))
    for centre, turn, r in faces:
        look = stand(yaw_of(math.sin(turn), math.cos(turn)))
        for dx, dy, w, h, roll in ((-0.55, 0.42, 0.34, 0.44, 0.35), (0.55, 0.36, 0.38, 0.4, -0.35), (0.02, -0.85, 0.56, 0.26, 0.12 * np.sign(turn))):
            c, s = math.cos(roll), math.sin(roll)
            trees.dig(centre + look @ (dx, dy, r - 0.08), (w, h, 0.62), look @ np.array(((c, -s, 0), (s, c, 0), (0, 0, 1.0))))
        for s in (-1, 1):
            a = centre + look @ (s * 0.98, 0.78, r - 0.32)
            trees.path([a, centre + look @ (s * 0.52, 1.06, r + 0.04), centre + look @ (s * 0.12, 0.72, r + 0.06)], (0.12, 0.2, 0.13), 0.3, blend=0.16, seed=3)
        trees.path([centre + look @ (0, 0.1, r - 0.2), centre + look @ (0.03, -0.22, r + 0.34), centre + look @ (0, -0.46, r + 0.1)], (0.18, 0.24, 0.12), 0.3, blend=0.18, seed=4)
    _, top = sprout(heap, trees, 4200, 9.0, 0.07, 0.28)
    dice = random.Random(3)
    tips = [p for path, _ in limbs[:7] for p in (path[-1], (np.asarray(path[-1]) + path[-2]) / 2, path[-2])]
    for k, p in enumerate(tips):
        for j in range(2):
            q = np.asarray(p, float) + (dice.uniform(-0.7, 0.7), dice.uniform(-0.3, 0.6), dice.uniform(-0.7, 0.7))
            b.place('ramo' if (k + j) % 3 else 'ramo_claro', rounded(q), dice.uniform(0, TAU), dice.uniform(1.3, 2.1))
    for p in perches(top, 10, 8, unburied(b, lambda q: q[1] > 34), 0.82, 1.6):
        b.place('ramo', rounded(p), dice.uniform(0, TAU), dice.uniform(0.8, 1.3))
    for k, (px, pz, y0, s) in enumerate(((247.2, -107.6, 36.0, 0.9), (249.8, -107.8, 37.6, 0.7), (254.0, -108.0, 37.2, 0.8), (256.4, -107.6, 35.4, 1.0))):
        b.place('cipo', rounded((px, y0, pz)), k * 1.3, s)
    for (px, py, pz), drop in (((248.6, 35.5, -104.4), 0.5), ((255.4, 35.2, -104.6), 0.7), ((261.0, 36.2, -106.3), 1.6)):
        trim.tube([(px, py, pz), (px, py - drop, pz)], 0.03, 'rope', 4)
        b.place('lampiao_apagado', rounded((px, py - drop, pz)), px, 1.2)

    at = np.array((x + 0.05, y + 7.45, z + 0.95))
    frame = stand(math.pi, 0, 0.02)
    wide, rows = 6.9, 3
    chips = np.random.default_rng(8)
    for k in range(rows):
        v = 0.66 - 0.66 * k
        cut = (0.9, 1.55, 0.55)[k]
        trim.block((wide - cut, 0.62, 0.17), 'planks_brown', 0.03, 0.02, at + frame @ (-cut / 2, v, -0.1), frame)
        edge = wide / 2 - cut
        for j in range(9):
            t = (j + chips.uniform(0.1, 0.9)) / 9
            size = 0.34 * (1 - t) + 0.07
            p = at + frame @ (edge + 0.12 + t * (1.9 + cut), v + chips.uniform(-0.22, 0.22) + 0.55 * t * t, -0.1 + chips.uniform(-0.1, 0.3) * t)
            trim.block((size, size, 0.16 * (1 - t) + 0.05), 'planks_brown', 0.0, 0.0, p, stand(math.pi + chips.uniform(-0.8, 0.8) * t, chips.uniform(-0.6, 0.6) * t, chips.uniform(-1, 1) * t))
    trim.block((0.22, 2.1, 0.14), 'planks_dark', 0.03, 0, at + frame @ (-2.6, 0, -0.26), frame)
    trim.block((0.22, 2.1, 0.14), 'planks_dark', 0.03, 0, at + frame @ (0.9, 0, -0.26), frame)
    for u, hang in ((-2.6, (249.2, 37.4, -107.6)), (0.9, (252.7, 37.8, -107.8))):
        p = at + frame @ (u, 1.0, -0.2)
        trim.tube([p, hang], 0.07, 'rope', 6)
    en, pt = ' THE VANISHED FOREST ', 'FLORESTA DESAPARECIDA'
    fade = lambda t: '#%02x%02x%02x' % tuple(int(v) for v in CREAM + (BOARD - CREAM) * np.clip((t - 0.42) / 0.52, 0, 1) ** 1.3)
    for k, (e, p) in enumerate(zip(en, pt)):
        t = k / 20
        spot = at + frame @ ((k - 10) * 0.312, 0.42 + 0.10 * max(0, t - 0.6) * math.sin(k * 2.3) * 4, 0.05 + 0.05 * max(0, t - 0.7))
        if e + p != '  ':
            b.text(f'{e}||{p}', rounded(spot), math.pi, 0.5, fade(t), 0.0, None, glow=round(0.55 * (1 - t), 2))
    b.text('KEEPER OF THE PEACE:||QUEM MANTÉM A PAZ AQUI:', rounded(at + frame @ (1.02, -0.5, 0.03)), math.pi, 0.31, '#f3dcc0', 0.0, 4.3, 'right', glow=0.4)
    b.text('NOBODY.||NINGUÉM.', rounded(at + frame @ (1.18, -0.5, 0.05)), math.pi, 0.31, '#c79cc4', 0.0, 2.0, 'left', glow=0.25)
    b.lamp(at + SOUTH * 2.6 + UP * 0.4, '#9fc4ff', 60, 0.5)
    b.lamp((252, 31.0, -103.0), '#8ff2d4', 40, 0.6)
    for px, pz, r in ((245.8, -109.0, 1.45), (258.2, -106.9, 1.45)):
        b.collider('cylinder', rounded(on(b, px, pz, 2.6)), radius=r, height=6.4)
    b.point('perch', (252.8, 39.45, -108.0), math.pi, kind='owl')
    b.data['clear'] += [[245.5, -109, 4.5], [258.5, -107, 4.5], [252, -104, 7]]


def shrine(b, stone, trim):
    i = int(np.argmin(np.hypot(ROAD[:, 0] - 272.0, ROAD[:, 2] + 160.3)))
    along = unit((ROAD[i + 1] - ROAD[i - 1]) * (1, 0, 1))
    out = np.array((-along[2], 0.0, along[0]))
    spot = ROAD[i] + out * 5.35
    x, z = float(spot[0]), float(spot[2])
    y = float(ROAD[i][1]) + 1.95
    yaw = yaw_of(-out[0], -out[2])
    frame = stand(yaw)
    with trim.at((x, y, z), yaw):
        trim.block((3.3, 1.0, 2.5), 'stone_wall', 0.16, 0.1, (0, -1.75, 0.1))
        trim.block((3.0, 0.86, 2.3), 'stone_wall', 0.14, 0.08, (0.05, -0.98, 0.1))
        trim.block((2.7, 0.72, 2.2), 'stone_wall', 0.12, 0.06, (0, -0.24, 0.04))
        for k, (dx, dz, r) in enumerate(((-1.75, -0.95, 0.42), (1.8, -0.8, 0.5), (1.45, -1.35, 0.26))):
            rock(stone, np.array((x, y, z)) + frame @ (-dx, -1.72 + 0.3 * r, -dz), (r * 1.25, r * 0.85, r), 'granite_rough', k + 21, 9, 'hedge')
        for dx, dz, w, d in ((-1.1, -0.9, 0.8, 0.5), (0.9, -1.02, 1.0, 0.32), (1.25, 0.4, 0.4, 1.1)):
            trim.block((w, 0.12, d), 'hedge', 0.05, 0.03, (dx, 0.14, dz))
        trim.block((2.1, 0.34, 1.8), 'stone_wall', 0.08, 0.05, (0, 0.24, 0.05))
        for s in (-1, 1):
            for w in (-1, 1):
                trim.log((s * 0.82, 0.35, w * 0.62 + 0.05), (s * 0.78, 2.1, w * 0.6 + 0.05), 0.1, 0.085, 'planks_dark', 7)
            roof = stand(0, 0, s * 0.62)
            trim.block((1.5, 0.12, 2.1), 'planks_brown', 0.03, 0.02, (s * 0.62, 2.48, 0.05), roof)
            for k in range(3):
                trim.block((0.44, 0.1, 2.2), 'hedge', 0.04, 0.03, (s * (0.22 + 0.42 * k), 2.86 - 0.3 * k, 0.05), roof)
        trim.block((0.22, 0.2, 2.3), 'planks_dark', 0.05, 0, (0, 3.0, 0.05))
        trim.block((0.95, 0.2, 0.7), 'cloth_red', 0.09, 0, (0, 0.52, 0.05))
        trim.block((1.7, 1.5, 0.08), 'planks_dark', 0.02, 0, (0, 1.2, 0.72))
        for k, (dx, dz, h) in enumerate(((-0.95, -0.85, 0.34), (-0.72, -0.98, 0.22), (0.82, -0.92, 0.3), (1.02, -0.7, 0.18), (0.6, -1.02, 0.16))):
            trim.lathe([(0.075, -0.04), (0.07, h), (0.0, h + 0.01)], 'cloth_white', 7, (dx, 0.12, dz))
            trim.lathe([(0.0, h), (0.045, h + 0.08), (0.0, h + 0.2)], 'glow_star', 6, (dx, 0.12, dz))
    at = np.array((x, y + 1.22, z)) + frame[:, 2] * 0.1
    dot = Heap('ponto_virgula')
    dot.put(orb(at + UP * 0.32, (0.19, 0.19, 0.12), 12, 8), 'glow_star')
    dot.put(orb(at - UP * 0.2, (0.19, 0.19, 0.12), 12, 8), 'glow_star')
    tail = flow([at - UP * 0.24 + frame[:, 0] * 0.12, at - UP * 0.44 + frame[:, 0] * 0.08, at - UP * 0.62 - frame[:, 0] * 0.12], 0.08)
    trim.tube(tail, lambda t: 0.12 * (1 - t) + 0.01, 'glow_star', 7)
    glass = Heap('redoma')
    glass.put(orb(at - UP * 0.1, (0.62, 0.78, 0.55), 14, 10), 'glass_clear')
    b.shed(dot)
    b.shed(glass, shadow=False)
    post = ROAD[i] - along * 3.1 + out * 4.3
    tilted(trim, b, (float(post[0]), float(post[2])), yaw + 0.12, 2.3, 1.15, 'REST AREA FOR\nLOST SEMICOLONS||ABRIGO DO PONTO\nE VÍRGULA PERDIDO', 0.26, 1.5, 0.05, 11)
    b.collider('box', rounded((x, y + 0.6, z)), half=(1.5, 2.5, 1.2), yaw=yaw)
    b.lamp(at + frame[:, 2] * 1.6 + UP * 0.3, '#ffd27a', 46, 0.3)
    b.point('perch', rounded((x, y + 3.12, z)), yaw, kind='owl')
    b.data['clear'].append([round(x, 1), round(z, 1), 4.5])


def ring_of_stones(b, stone, trim):
    x, z = 220.0, -149.5
    centre = on(b, x, z)
    dice = np.random.default_rng(14)
    tops = []
    for k in range(10):
        a = TAU * k / 10 + 0.25
        if k == 9:
            continue
        r = 6.4
        p = on(b, x + math.cos(a) * r, z + math.sin(a) * r, -0.4)
        tall = (2.6, 3.3, 3.3, 2.0, 2.9, 1.7, 3.1, 3.1, 2.3)[k] + 0.4
        out = np.array((math.cos(a), 0, math.sin(a)))
        side = np.array((-out[2], 0, out[0]))
        flat = np.array(((-1, -0.6), (-0.4, -1), (0.7, -0.9), (1, 0.2), (0.6, 1), (-0.7, 0.9)))
        rows = []
        for t in (0, 0.4, 0.8, 1.0):
            q = flat * ((0.72, 0.42) if k % 3 else (0.8, 0.46)) * (1 - 0.22 * t) * (1 + dice.uniform(-0.08, 0.08, (6, 2)))
            rows.append(p + side * (q[:, 0] + 0.06 * math.sin(k * 2.0) * t * tall)[:, None] + out * (q[:, 1] + 0.05 * math.cos(k * 3.0) * t * tall)[:, None] + UP * (tall * t + (dice.uniform(-0.12, 0.12, 6) if t == 1 else 0))[:, None] if t == 1 else p + side * (q[:, 0] + 0.06 * math.sin(k * 2.0) * t * tall)[:, None] + out * (q[:, 1] + 0.05 * math.cos(k * 3.0) * t * tall)[:, None] + UP * tall * t)
        loft(np.array(rows), 'granite_rough', stone, True, 3.0, (False, True), angle=24)
        mid = rows[-1].mean(0)
        moss = [mid + (rows[-1] - mid) * k + UP * h for k, h in ((1.07, -0.24), (1.09, 0.02), (0.8, 0.13), (0.4, 0.17))]
        moss[0][::2] += UP * 0.13
        loft(np.array(moss), 'hedge', stone, True, 3.0, (False, True), angle=60)
        tops.append(p + UP * tall)
        b.collider('cylinder', rounded(p + UP * tall / 2), radius=0.72, height=round(tall, 2))
    for i, j in ((1, 2), (6, 7)):
        a, c = tops[i], tops[j]
        way = unit(c - a)
        side = unit(np.cross(way, UP))
        trim.block((float(np.linalg.norm(c - a)) + 1.5, 0.62, 0.95), 'granite_rough', 0.12, 0.07, (a + c) / 2 + UP * 0.26, np.stack([way, np.cross(side, way), side], 1))
    runes = Clay('circulo_runas', 5)
    for k, (i, code) in enumerate(((0, '<'), (1, '{'), (2, '}'), (4, ';'), (6, '='), (7, '+'), (8, '>'))):
        a = TAU * i / 10 + 0.25
        d = np.array((math.cos(a), 0, math.sin(a)))
        p = on(b, x + d[0] * 5.9, z + d[2] * 5.9, 1.7)
        glyph(runes, code, p, stand(yaw_of(-d[0], -d[2])), 0.62, 'cloth_green', 0.12, 0.2)
    glow_clay(b, runes, light('#6dffd8', 0.9))
    for k in range(11):
        a = TAU * k / 11
        p = on(b, x + math.cos(a) * 2.5, z + math.sin(a) * 2.5, -0.05)
        b.place('cogu_menta' if k % 3 else 'cogu_rosa', rounded(p), k * 2.0, 0.5 + 0.22 * ((k * 5) % 4) / 3)
    trim.lathe([(1.3, -0.3), (1.34, 0.18), (1.2, 0.3), (0.02, 0.3)], 'stone_wall', 14, centre)
    b.lamp(centre + UP * 2.4, '#6affd0', 120, 0.8)
    b.lamp(centre + UP * 9, '#8fb4ff', 260, 2.0)
    b.point('spark', centre + UP * 0.3, 0.0)
    b.point('perch', rounded((tops[1] + tops[2]) / 2 + UP * 0.6), yaw_of(-0.3, -1), kind='owl')
    b.data['clear'] += [[x, z, 9.5], [230, -155, 4.5], [237, -160, 4.5]]


def grove(b):
    heap, stone, trim = Heap('mata'), Heap('mata_pedra'), Clay('mata_detalhes', 41)
    gate(b, heap, trim)
    for path, radii, seed, stubs in (
            (((249.6, 41.6, -127.2), (254.2, 39.2, -123.0), (259.2, 36.7, -119.0), (264.0, 33.6, -114.8), (268.2, 30.6, -111.2)), (1.35, 1.12, 1.0, 0.86, 0.72), 51, ((0.3, 1.2, 2.2, 0.36), (0.55, 2.2, 1.8, 0.3), (0.72, 0.9, 1.6, 0.26))),
            (((261.0, 46.2, -149.6), (261.8, 47.4, -155.0), (262.8, 47.7, -161.0), (263.8, 47.0, -167.0), (264.8, 45.4, -173.0)), (1.2, 1.0, 0.92, 0.8, 0.62), 52, ((0.24, 2.0, 2.4, 0.36), (0.7, 1.1, 2.0, 0.3)))):
        log = fallen(heap, b, path, radii, seed, stubs)
        _, top = sprout(heap, log, 1000, seed, 0.06, 0.28)
        dice = random.Random(seed)
        for k, p in enumerate(perches(top, 12, seed, unburied(b), 0.85, 1.1)):
            if k < 7:
                b.place('cogu_menta' if k % 3 else 'cogu_rosa', rounded(p - UP * 0.04), dice.uniform(0, TAU), dice.uniform(0.5, 1.1))
            else:
                b.place('ramo', rounded(p), dice.uniform(0, TAU), dice.uniform(0.8, 1.3))
        for k in (1, 2, 3):
            p = np.asarray(path[k], float)
            if gap(p[0], p[2]) < 7:
                b.place('cipo', rounded(p - UP * radii[k] * 0.8), k, 0.55)
        under = min(range(41), key=lambda i: gap(*flow(path, 1.0)[min(i, len(flow(path, 1.0)) - 1)][[0, 2]]))
        p = flow(path, 1.0)[min(under, len(flow(path, 1.0)) - 1)]
        print('TRONCO vao livre', round(float(p[1] - max(radii) - road_y(p[0], p[2])), 2))
    for x, z, tall, look, seed in ((245.4, -119.4, 2.6, (252, -104), 3), (285.6, -119.0, 3.0, (282, -128), 4), (282.4, -139.4, 2.4, (292, -138), 5), (263.4, -186.0, 2.8, (258, -191), 6), (236.4, -194.4, 2.4, (243, -184), 7)):
        c = sky_rock(stone, b, x, z, tall, math.atan2(look[1] - z, look[0] - x), seed)
        print('PEDRA', rounded(c), 'rua', round(gap(x, z), 1))
    shrine(b, stone, trim)
    ring_of_stones(b, stone, trim)

    tilted(trim, b, (264.9, -117.4), yaw_of(-0.75, -0.6), 3.1, 1.2, 'YOU SAW\nNOTHING||VOCÊ NÃO\nVIU NADA', 0.42, 1.9, 0.06, 12)
    p = tilted(trim, b, (297.6, -144.6), yaw_of(-0.8, 0.6), 2.9, 0.72, 'NOTHING||NADA', 0.46, 1.9, -0.05, 13)
    frame = stand(yaw_of(-0.8, 0.6), 0, -0.05)
    trim.slab([(0.0, 0.62), (0.75, 0.0), (0.0, -0.62)], 0.14, 'planks_brown', 0.02, frame, p + frame @ (1.45, 0, -0.07))
    px, pz = 285.3, -151.1
    g = on(b, px, pz)
    yaw = yaw_of(0.62, -0.78)
    frame = stand(yaw, 0.08, 0.03)
    c = g + UP * 2.5
    for u, v, w, h in ((0, 1.42, 2.56, 0.3), (0, -1.42, 2.56, 0.3), (-1.13, 0, 0.3, 2.6), (1.13, 0, 0.3, 2.6)):
        trim.block((w, h, 0.24), 'metal_gold', 0.09, 0.01, c + frame @ (u, v, 0), frame)
        trim.block((w - 0.3 if w > 1 else 0.12, h - 0.3 if h > 1 else 0.12, 0.3), 'planks_dark', 0.03, 0, c + frame @ (u * 0.93, v * 0.945, 0), frame)
    for u in (-1, 1):
        for v in (-1, 1):
            trim.lathe([(0.0, -0.18), (0.25, -0.06), (0.25, 0.06), (0.0, 0.18)], 'metal_gold', 8, c + frame @ (u * 1.13, v * 1.42, 0.02))
        trim.log(g + frame @ (u * 0.85, -0.4, -0.2), c + frame @ (u * 0.85, -1.3, -0.1), 0.13, 0.11, 'planks_dark', 7)
    trim.log(g + frame @ (0, -0.3, -1.6), c + frame @ (0, 1.2, -0.16), 0.11, 0.09, 'planks_dark', 7)
    trim.block((1.7, 0.4, 0.1), 'planks_brown', 0.03, 0.0, c + frame @ (0, -1.86, 0.1), frame)
    b.text('PORTRAIT OF THE KEEPER||RETRATO DO GUARDIÃO', rounded(c + frame @ (0, -1.86, 0.17)), yaw, 0.2, '#fff0d8', 0.08, 1.6, glow=0.4)
    print('RETRATO rua', round(gap(px, pz), 2))

    dice = random.Random(77)
    clusters = (
        (262.4, -112.6, 'menta', ((0, 0, 1.5), (1.3, 0.5, 0.9), (-0.9, 1.0, 0.7), (0.4, -1.2, 0.55))),
        (268.4, -129.6, 'rosa', ((0, 0, 3.0), (-2.2, 0.6, 1.8), (1.6, 1.5, 1.2), (-0.8, -1.9, 1.0), (2.4, -0.9, 0.8))),
        (281.6, -121.4, 'menta', ((0, 0, 1.6), (1.6, 0.4, 1.0), (-1.0, -0.9, 0.7))),
        (298.6, -137.8, 'menta', ((0, 0, 2.6), (1.7, -1.4, 1.6), (0.6, 2.2, 1.1), (2.6, 0.8, 0.9))),
        (286.6, -161.8, 'menta', ((0, 0, 2.0), (-1.7, 0.5, 1.2), (1.2, 1.2, 0.8))),
        (256.8, -166.4, 'rosa', ((0, 0, 2.2), (1.8, -0.7, 1.3), (-1.4, -1.0, 0.9), (0.4, -2.0, 0.7))),
        (250.0, -156.6, 'menta', ((0, 0, 1.5), (-1.3, 0.6, 1.0), (1.2, 0.9, 0.6))),
        (246.4, -174.6, 'menta', ((0, 0, 1.7), (0.6, 1.8, 1.1), (1.4, -1.0, 0.7))),
        (256.2, -196.0, 'menta', ((0, 0, 2.8), (2.0, -0.9, 1.6), (-1.8, -1.2, 1.1), (0.4, -2.4, 0.8))),
        (271.2, -188.8, 'rosa', ((0, 0, 1.8), (1.6, 0.8, 1.1), (-1.3, 1.2, 0.8))),
        (287.6, -204.6, 'menta', ((0, 0, 2.2), (1.9, -0.6, 1.3), (-1.6, -1.0, 0.9))))
    for x, z, kind, some in clusters:
        for dx, dz, s in some:
            q = seat(b, x + dx, z + dz, 0.2 * s + 0.05, 0.2 * s)
            if gap(q[0], q[2]) < 2.9 + s * 0.6:
                print('COGUMELO na rua', rounded(q), s)
                continue
            b.place(f'cogu_{kind}', rounded(q - UP * 0.08 * s), dice.uniform(0, TAU), s)
            if s > 1.4:
                b.collider('cylinder', rounded(q + UP * 0.5 * s), radius=round(0.17 * s, 2), height=round(1.0 * s, 2))
        big = max(q[2] for q in some)
        b.lamp(on(b, x, z, 1.1 * big + 0.6), '#6affd0' if kind == 'menta' else '#ff9ad8', 36 * big, 0.5)
        b.data['clear'].append([x, z, 2.4 + big * 0.7])

    for k, (seed, tall, r, tone) in enumerate(((61, 1.7, 0.75, 'glow_star'), (62, 2.3, 0.6, 'glow_ice'))):
        h, look = stump(f'toco_{k}', seed, tall, r, tone)
        b.model(f'toco_{k}', h, look, reach=170)
    for k, (x, z) in enumerate(((257.2, -124.6), (270.6, -118.6), (279.0, -131.8), (299.0, -150.6), (278.6, -165.2), (244.6, -157.2), (249.8, -182.4), (264.6, -198.6), (279.4, -192.4))):
        road, way = near(x, z)
        size = 1.0 + 0.25 * (k % 3)
        spot = road * (1, 0, 1) - way * (3.9 + 0.75 * size)
        q = spot + UP * max(float(b.ground(*(spot + way * 0.95 * size)[[0, 2]])) - 0.1, float(b.ground(spot[0], spot[2])) - 0.55 * size)
        b.place(f'toco_{k % 2}', rounded(q), yaw_of(way[0], way[2]), size)
        b.collider('cylinder', rounded(q + UP * 0.8), radius=0.8, height=1.8)
        b.data['clear'].append([round(float(q[0]), 1), round(float(q[2]), 1), 2.2])
    eyes = Clay('olhos', 6)
    for k, (x, z, up, tone, s) in enumerate(((241.0, -113.6, 1.6, 'glow_star', 1.0), (274.6, -115.4, 2.2, 'glow_ice', 1.0), (292.6, -124.4, 1.4, 'glow_star', 0.8), (303.6, -146.6, 2.6, 'glow_ice', 1.3), (296.2, -160.2, 1.2, 'glow_star', 0.9), (268.8, -152.8, 0.7, 'glow_star', 0.6), (243.8, -150.4, 2.0, 'glow_ice', 1.1), (252.6, -174.2, 1.5, 'glow_star', 0.9), (243.6, -196.6, 2.2, 'glow_ice', 1.2), (274.4, -204.6, 1.8, 'glow_star', 1.0))):
        q = on(b, x, z, up)
        way = near(x, z)[1]
        f = stand(yaw_of(way[0], way[2]), 0, 0.05 * (-1) ** k)
        for side in (-1, 1):
            tilt = f @ np.array(((math.cos(side * 0.32), -math.sin(side * 0.32), 0), (math.sin(side * 0.32), math.cos(side * 0.32), 0), (0, 0, 1.0)))
            eyes.slab([(-0.15 * s, 0), (-0.05 * s, -0.075 * s), (0.08 * s, -0.06 * s), (0.15 * s, 0.02), (0.05 * s, 0.075 * s), (-0.07 * s, 0.06 * s)], 0.04, tone, 0, tilt, q + f @ (side * 0.24 * s, 0, 0))
    b.shed(heap, stone, trim)
    b.shed(eyes, shadow=False)
    for p, yaw in (((262.4, 48.62, -158.6), 0.4), ((283.0, 47.0, -146.0), -1.0)):
        ok = float(b.ground(p[0], p[2]))
        if p[1] > ok:
            b.point('perch', p, yaw, kind='owl')
    b.lamp((272, 52, -150), '#8fb4ff', 240, 2.5)


def dark_lantern(b):
    lantern(b, 'lampiao_apagado', 'granite_black', 'metal_black', 'metal_rust')
