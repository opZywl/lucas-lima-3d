from arcano_alva import AIM, DAWN, O, SIDE, TREE, WALL, WAY, polar, rosy
from arcano_den import glow_clay, signpost
from arcano_timber import *


def on(b, x, z, up=0.0):
    return np.array((x, float(b.ground(x, z)) + up, z))


def hill(heap, b, x, z, r, tall, seed, squash=1.0):
    dice = np.random.default_rng(seed)
    a = np.linspace(0, TAU, 22, endpoint=False)
    wave = 1 + 0.07 * np.sin(a * 2 + seed) + 0.05 * np.sin(a * 3 + seed * 2)
    rows = []
    for t in (1.0, 0.93, 0.8, 0.62, 0.42, 0.22, 0.06):
        rr = r * t * (wave * t + 1 - t)
        px, pz = x + np.cos(a) * rr, z + np.sin(a) * rr * squash
        base = np.array([float(b.ground(u, v)) for u, v in zip(px, pz)])
        rise = tall * (0.5 + 0.5 * math.cos(math.pi * t)) ** 0.8
        rows.append(np.stack([px, base + rise - (0.35 if t == 1.0 else 0), pz], 1))
    top = float(b.ground(x, z)) + tall
    loft(np.array(rows), 'hedge', heap, True, 4.0, (False, True), glow=DAWN * 0.1, angle=70, core=(x, top - r, z))
    b.collider('cylinder', rounded((x, top - tall / 2 - 0.3, z)), radius=round(r * 0.42, 2), height=round(tall, 2))
    return np.array((x, top, z))


def models(b):
    c = Clay('cerquinha', 3)
    for k in range(4):
        x = -0.75 + 0.5 * k
        c.slab([(-0.1, 0.0), (0.1, 0.0), (0.1, 0.72), (0.0, 0.86), (-0.1, 0.72)], 0.07, 'cloth_white', 0.01, np.eye(3), (x, 0.02, 0))
    for y in (0.24, 0.56):
        c.block((2.04, 0.1, 0.06), 'cloth_white', 0, 0, (0, y, -0.06))
    b.model('cerquinha', c, reach=130)

    h = Heap('margarida')
    for x, z, s in ((0, 0, 1.0), (0.3, 0.16, 0.8), (-0.2, 0.28, 0.7)):
        petal = [np.array((x + math.cos(TAU * k / 10) * (0.13 if k % 2 == 0 else 0.07) * s, 0.17 * s, z + math.sin(TAU * k / 10) * (0.13 if k % 2 == 0 else 0.07) * s)) for k in range(10)]
        h.put(Piece(np.array(petal + [np.array((x, 0.21 * s, z))]), [(k, 10, (k + 1) % 10) for k in range(10)]), 'cloth_white')
        h.put(orb((x, 0.215 * s, z), (0.05 * s, 0.035 * s, 0.05 * s), 5, 3), 'paint_yellow')
    b.model('margarida', h, reach=70, shadow=False)

    for name, tone, cloth in (('caminha_a', 'cloth_blue', 'cloth_red'), ('caminha_b', 'paint_yellow', 'cloth_green')):
        c = Clay(name, 4)
        c.lathe([(1.0, 0.0), (1.12, 0.12), (1.08, 0.34), (0.9, 0.4), (0.78, 0.26), (0.02, 0.24)], tone, 14, (0, 0, 0), 0.78)
        c.lathe([(0.8, 0.2), (0.84, 0.3), (0.6, 0.38), (0.02, 0.4)], 'cloth_white', 12, (0, 0, 0), 0.76)
        c.block((0.8, 0.24, 0.44), 'cloth_white', 0.1, 0.03, (-0.52, 0.5, 0.0), np.array(((0.0, 0, 1), (0, 1, 0), (-1, 0, 0.0))).T)
        c.block((0.72, 0.1, 1.2), cloth, 0.04, 0.02, (0.42, 0.42, 0.0))
        c.block((0.18, 0.13, 1.22), 'cloth_white', 0.04, 0.01, (0.06, 0.43, 0.0))
        b.model(name, c, reach=120)

    c = Clay('fardo', 5)
    c.tube([(-0.6, 0.72, 0), (-0.56, 0.72, 0), (0.56, 0.72, 0), (0.6, 0.72, 0)], lambda t: 0.72 if 0.1 < t < 0.9 else 0.62, 'thatch', 13, caps=True)
    for x in (-0.3, 0.3):
        c.tube([(x, 0.72 + 0.735 * math.sin(q), 0.735 * math.cos(q)) for q in np.linspace(0, TAU, 13)], 0.035, 'cloth_red', 4)
    b.model('fardo', c, reach=170)

    for k, (tone, band) in enumerate((('paint_blue', 'metal_gold'), ('cloth_red', 'cloth_white'), ('cloth_green', 'paint_yellow'))):
        c = Clay(f'chapeuzinho_{k}', k)
        with c.at((0, -0.72, 0)):
            c.lathe([(0.0, 0.02), (0.34, 0.0), (0.36, -0.03), (0.17, -0.02), (0.15, 0.18), (0.09, 0.42)], tone, 9)
            c.tube([(0, 0.4, 0), (-0.03, 0.56, 0.0), (0.02, 0.7, 0.0), (0.1, 0.66, 0)], lambda t: 0.09 * (1 - t) + 0.012, tone, 7)
            c.lathe([(0.175, 0.0), (0.18, 0.09), (0.165, 0.1)], band, 9)
        b.model(f'chapeuzinho_{k}', c, reach=110, shadow=False)
        b.mover(f'chapeuzinho_{k}', [f'chapeuzinho_{k}'], 'swing', axis='x', angle=0.16, period=2.6 + 0.5 * k)


def fence(b, path):
    p = flow([np.array((x, 0.0, z)) for x, z in path], 0.3)
    s = measure(p)
    many = int(s[-1] / 2.02)
    at = np.stack([np.interp(np.arange(many + 1) * 2.02, s, p[:, k]) for k in (0, 1, 2)], 1)
    for u, v in zip(at[:-1], at[1:]):
        mid, way = (u + v) / 2, unit(v - u)
        b.place('cerquinha', rounded(on(b, mid[0], mid[2], -0.04)), yaw_of(way[2], -way[0]), 1.0)


def ladder(b, clay, foot, top, wide=0.5, m='planks_brown'):
    foot, top = np.asarray(foot, float), np.asarray(top, float)
    way = unit(top - foot)
    side = unit(np.cross(way, UP))
    for s in (-1, 1):
        clay.log(foot + side * s * wide / 2, top + side * s * wide / 2 + way * 0.25, 0.05, 0.045, m, 4)
    many = int(np.linalg.norm(top - foot) / 0.34)
    for k in range(many):
        p = foot + (top - foot) * (k + 0.7) / many
        clay.log(p - side * wide * 0.56, p + side * wide * 0.56, 0.035, 0.035, m, 4)


def stable(b, heap, trim, x, z, yaw):
    base = on(b, x, z)
    frame = stand(yaw)
    f = lambda u, v, w: base + frame @ (u, v, w)
    with trim.at(base, yaw):
        for u in (-2.5, 2.5):
            for w in (-1.7, 1.7):
                trim.log((u, -0.4, w), (u, 2.7 + (0.7 if w < 0 else 0), w), 0.17, 0.15, 'planks_dark', 8)
        for k in range(6):
            trim.block((5.1, 0.42, 0.12), 'plaster_white' if k % 2 else 'plaster_warm', 0, 0.02, (0, 0.24 + 0.44 * k, 1.72))
        for s in (-1, 1):
            for k in range(3):
                trim.block((0.12, 0.42, 3.4), 'plaster_white' if k % 2 else 'plaster_warm', 0, 0.02, (s * 2.52, 0.24 + 0.44 * k, 0))
        trim.block((5.4, 0.3, 0.3), 'planks_brown', 0.05, 0.02, (0, 3.32, -1.72))
        trim.block((4.9, 0.06, 3.2), 'thatch', 0, 0.02, (0, 0.06, 0))
        trim.block((2.0, 0.62, 0.6), 'planks_brown', 0.06, 0.02, (-1.2, 0.42, 1.2))
        trim.block((1.8, 0.2, 0.42), 'thatch', 0.08, 0.05, (-1.2, 0.76, 1.2))
        trim.block((3.0, 0.8, 0.18), 'planks_brown', 0.06, 0.02, (0, 4.42, -2.2))
        for s in (-1, 1):
            trim.block((0.14, 0.9, 0.12), 'planks_dark', 0, 0, (s * 1.0, 3.95, -2.06))
    lamp_ = Heap('lampada_estabulo')
    lamp_.put(orb(f(1.0, 2.35, -0.4), (0.2, 0.26, 0.2), 9, 6), 'glow_star')
    b.shed(lamp_, shadow=False)
    trim.tube([f(1.0, 2.6, -0.4), f(1.0, 3.2, -0.4)], 0.025, 'metal_black', 4)
    u = np.linspace(-3.1, 3.1, 9)
    rows = []
    for w, y, bulge in ((-2.45, 3.44, 0.0), (-2.5, 3.72, 0.04), (-1.4, 3.66, 0.16), (0.0, 3.3, 0.2), (1.4, 2.96, 0.14), (2.35, 2.76, 0.02), (2.3, 2.52, 0.0)):
        rows.append([f(q, y + bulge * math.cos(q * 0.5) + 0.05 * math.sin(q * 2.3 + w), -w) for q in u])
    piece, _ = loft(np.array(rows), 'hedge', heap, False, 4.0, core=f(0, 0.5, 0), angle=50, glow=DAWN * 0.12)
    under = Piece(piece.points - UP * 0.16, piece.tris.copy()).flip()
    heap.put(under, 'planks_brown', glow=DAWN * 0.25)
    dice = random.Random(8)
    for k in range(11):
        q, w = dice.uniform(-2.7, 2.7), dice.uniform(-2.0, 1.8)
        b.place('margarida', rounded(f(q, 3.72 - 0.2 * (w + 2.0) + 0.02, w)), dice.uniform(0, TAU), 1.3)
    b.text('NAPS ONLY||SÓ SONECA', rounded(f(0, 4.42, 2.31)), yaw, 0.5, '#fff1d0', 0, 2.7, glow=0.4)
    b.collider('box', rounded(f(0, 1.4, -1.72)), half=(2.6, 1.5, 0.2), yaw=yaw)
    for s in (-1, 1):
        b.collider('box', rounded(f(s * 2.52, 1.0, 0)), half=(0.2, 1.4, 1.8), yaw=yaw)
    b.collider('box', rounded(f(0, 3.45, 0)), half=(3.0, 0.35, 2.3), yaw=yaw)
    b.lamp(f(0.2, 2.0, 0.6), '#ffcf8a', 90, 0.5)
    b.point('roof', rounded(f(0.4, 3.62, 0.0)), yaw, kind='goat')
    return base


def cot(b, heap, trim, x, z, yaw):
    base = on(b, x, z)
    frame = stand(yaw)
    f = lambda u, v, w: base + frame @ (u, v, w)
    with trim.at(base, yaw):
        for k in range(4):
            tone = 'plaster_white' if k % 2 else 'plaster_warm'
            trim.block((2.5, 0.46, 0.14), tone, 0, 0.02, (0, 0.2 + 0.48 * k, 0.95))
            for s in (-1, 1):
                trim.block((0.14, 0.46, 1.9), tone, 0, 0.02, (s * 1.2, 0.2 + 0.48 * k, 0))
                trim.block((0.72, 0.46, 0.14), tone, 0, 0.02, (s * 0.92, 0.2 + 0.48 * k, -0.95))
        trim.block((1.2, 0.3, 0.2), 'planks_brown', 0.05, 0.01, (0, 1.72, -0.98))
        trim.block((2.2, 0.08, 1.7), 'thatch', 0, 0.02, (0, 0.06, 0))
        trim.block((2.8, 0.16, 2.4), 'planks_brown', 0.05, 0.02, (0, 2.0, 0))
        trim.slab(heart(0.24), 0.08, 'glow_star', 0.02, stand(0), (0, 1.74, -1.1))
    lid = [f(0, 2.1, 0) + frame @ (math.cos(a) * r * 1.34, h, math.sin(a) * r * 1.14) for r, h in ((1.02, -0.05), (1.04, 0.1), (0.8, 0.22), (0.35, 0.27)) for a in np.linspace(0, TAU, 14, endpoint=False)]
    loft(np.array(lid).reshape(4, 14, 3), 'hedge', heap, True, 3.0, (False, True), glow=DAWN * 0.12, angle=60)
    b.collider('box', rounded(f(0, 1.05, 0)), half=(1.35, 1.15, 1.1), yaw=yaw)
    b.lamp(f(0, 1.2, 0.2), '#ffcf8a', 30, 0.3)
    b.point('roof', rounded(f(0, 2.36, 0)), yaw, kind='goat')
    ladder(b, trim, f(1.75, 0.0, 0.1), f(1.3, 2.1, 0.1))


def meadow(b):
    models(b)
    heap, trim = Heap('campina'), Clay('campina_detalhes', 61)
    dice = random.Random(5)
    tops = [hill(heap, b, 328.8, -64.8, 4.0, 1.5, 1, 0.8), hill(heap, b, 335.6, -61.4, 3.4, 1.1, 2, 0.9), hill(heap, b, 349.4, -90.4, 3.6, 1.3, 3, 0.9)]
    for k, (x, z, turn, kind) in enumerate(((332.9, -69.4, 0.6, 'a'), (333.6, -66.4, -0.7, 'b'), (328.9, -70.0, 1.5, 'b'), (339.0, -65.4, 2.6, 'a'), (338.9, -100.4, 0.2, 'b'), (341.6, -101.4, 1.4, 'a'))):
        b.place('caminha_' + kind, rounded(on(b, x, z, 0.04)), turn, 1.05 - 0.08 * (k % 3))
        b.data['mown'].append([x, z, 1.0, 0.85, round(turn, 2)])
    b.place('caminha_a', rounded(tops[0] - UP * 0.08), 2.0, 1.1)

    base = stable(b, heap, trim, 352.7, -82.0, yaw_of(0.93, 0.36))
    b.data['mown'].append([352.7, -82.0, 2.7, 2.0, round(math.atan2(0.93, 0.36), 3)])
    cot(b, heap, trim, 329.6, -60.2, yaw_of(0.6, -0.5))
    p = polar(92, WALL, 3.1)
    b.point('perch', rounded(p), yaw_of(*(O - p)[[0, 2]]), kind='owl')
    for x, z, turn, up in ((354.6, -85.8, 0.4, 0), (353.4, -87.4, 1.7, 0), (325.6, -58.4, 0.9, 0), (339.2, -58.6, 2.2, 0)):
        b.place('fardo', rounded(on(b, x, z, up)), turn, 0.95)
        b.collider('cylinder', rounded(on(b, x, z, 0.6)), radius=0.75, height=1.3)
    x, z, turn = 344.4, -91.4, 0.5
    with trim.at(on(b, x, z), turn):
        trim.block((2.4, 0.5, 0.8), 'planks_brown', 0.07, 0.03, (0, 0.42, 0))
        trim.block((2.12, 0.06, 0.56), 'glass_dark', 0, 0, (0, 0.66, 0))
        for s in (-1, 1):
            trim.block((0.2, 0.6, 0.96), 'planks_dark', 0.05, 0.02, (s * 1.0, 0.3, 0))
    b.collider('box', rounded(on(b, x, z, 0.4)), half=(1.2, 0.45, 0.42), yaw=turn)

    fence(b, ((318.4, -57.6), (325.0, -55.8), (333.0, -55.0), (340.0, -56.0), (344.6, -58.6)))
    fence(b, [polar(q, 24.4)[[0, 2]] for q in (-49, -58, -68, -78, -92)])
    for k in range(44):
        q, r = dice.uniform(28, 332), dice.uniform(WALL + 1.6, WALL + 9)
        p = polar(q, r)
        if 330 < p[0] < 356 and -80 < p[2] < -66 or float(b.ground(p[0], p[2])) > 33:
            continue
        b.place('margarida', rounded(on(b, p[0], p[2])), dice.uniform(0, TAU), dice.uniform(1.6, 2.4))
    for k in range(18):
        q = TAU * k / 18 + dice.uniform(-0.15, 0.15)
        p = TREE + np.array((math.cos(q), 0, math.sin(q))) * dice.uniform(1.6, 3.4)
        b.place('margarida', rounded(on(b, p[0], p[2])), q, dice.uniform(1.6, 2.4))
    for t in tops:
        for k in range(5):
            q, r = dice.uniform(0, TAU), dice.uniform(0.6, 1.4)
            b.place('margarida', rounded(t + (math.cos(q) * r, -0.12 * r * r * 0.5, math.sin(q) * r)), q, 1.4)

    a, c = on(b, 331.2, -102.6), on(b, 336.2, -100.7)
    for p in (a, c):
        trim.log(p - UP * 0.4, p + UP * 2.2, 0.16, 0.12, 'planks_dark', 7)
        trim.lathe([(0.0, 0.0), (0.2, 0.08), (0.0, 0.3)], 'metal_gold', 7, p + UP * 2.18)
        b.collider('cylinder', rounded(p + UP), radius=0.2, height=2.4)
    way = unit(c - a)
    side = unit(np.cross(way, UP))
    rows = []
    for t in np.linspace(0.1, 0.9, 9):
        p = a + (c - a) * t + UP * (1.85 - 1.1 * math.sin(math.pi * t))
        w = 0.75 * math.sin(math.pi * np.clip((t - 0.02) / 0.96, 0, 1)) ** 0.5
        rows.append([p + side * w * s + UP * 0.34 * s * s * w for s in np.linspace(-1, 1, 5)])
    net = Heap('rede')
    piece, _ = loft(np.array(rows), 'cloth_red', net, False, 2.0, core=(a + c) / 2 + UP * 9)
    net.put(Piece(piece.points - UP * 0.05, piece.tris.copy()).flip(), 'cloth_red')
    b.shed(net)
    for p, row in ((a, rows[0]), (c, rows[-1])):
        for q in (row[0], row[2], row[-1]):
            trim.tube([p + UP * 1.9, q], 0.03, 'rope', 4)
    trim.block((0.7, 0.2, 0.4), 'cloth_white', 0.08, 0.02, np.asarray(rows[2][2]) + UP * 0.16, np.stack([side, UP, -way], 1))

    a, c = polar(-52, WALL + 0.9, 0), polar(-86, WALL + 1.1, 0)
    a, c = on(b, a[0], a[2]), on(b, c[0], c[2])
    mid = on(b, *((a + c) / 2 + (polar(-69, 1) - O) * 2.0)[[0, 2]])
    line = []
    for p, q in ((a, mid), (mid, c)):
        for t in np.linspace(0, 1, 9)[(1 if len(line) else 0):]:
            line.append(p + (q - p) * t + UP * (2.55 - 0.32 * math.sin(math.pi * t)))
    trim.tube(line, 0.03, 'rope', 4)
    for p in (a, mid, c):
        trim.log(p - UP * 0.4, p + UP * 2.7, 0.1, 0.08, 'planks_dark', 6)
        trim.block((0.9, 0.09, 0.09), 'planks_dark', 0, 0, p + UP * 2.58, stand(yaw_of(*(c - a)[[0, 2]])))
    turn = yaw_of(*(c - a)[[0, 2]]) + math.pi / 2
    hang = [i for i in range(len(line)) if i not in (0, 8, 16)]
    for k, i in enumerate(hang):
        b.place(f'chapeuzinho_{k % 3}', rounded(line[i]), turn + 0.3 * (-1) ** k, 0.95 + 0.12 * (k % 2))
        trim.block((0.06, 0.16, 0.07), 'planks_brown', 0, 0, line[i] - UP * 0.02)

    p = on(b, 328.0, -104.0)
    with trim.at(p, 0.4):
        trim.block((1.3, 0.12, 1.1), 'planks_brown', 0.03, 0.02, (0, 0.62, 0))
        for s in (-1, 1):
            for w in (-1, 1):
                trim.log((s * 0.5, -0.3, w * 0.4), (s * 0.45, 0.6, w * 0.36), 0.07, 0.06, 'planks_dark', 6)
        trim.lathe([(0.56, 0.68), (0.62, 0.86), (0.6, 1.08), (0.5, 1.34), (0.32, 1.56), (0.02, 1.66)], 'thatch', 13, (0, 0, 0))
        for y, r in ((0.86, 0.64), (1.08, 0.62), (1.32, 0.53)):
            trim.tube([(math.cos(q) * r, y, math.sin(q) * r) for q in np.linspace(0, TAU, 14)], 0.035, 'metal_gold', 4)
        trim.slab([(x * 0.16, y * 0.2) for x, y in circle(1.0, 9)], 0.06, 'granite_black', 0.01, np.stack([-EAST, UP, -SOUTH], 1), (0, 0.84, -0.62), back=False)
    b.collider('cylinder', rounded(p + UP * 0.8), radius=0.7, height=1.7)

    bees = Clay('abelhas', 2)
    for at, turn in (((0.0, 0.0, 0.0), 0.3), ((0.7, 0.35, 0.4), 1.4), ((-0.5, 0.6, 0.6), -1.0)):
        with bees.at(at, turn, math.pi / 2, scale=1.5):
            bees.lathe([(0.0, -0.12), (0.07, -0.07), (0.08, 0.0)], 'paint_yellow', 7)
            bees.lathe([(0.082, 0.0), (0.075, 0.05)], 'granite_black', 7)
            bees.lathe([(0.075, 0.05), (0.045, 0.1), (0.0, 0.13)], 'paint_yellow', 7)
            for s in (-1, 1):
                bees.slab([(0.0, 0.0), (0.13 * s, 0.05), (0.16 * s, 0.12), (0.05 * s, 0.1)], 0.012, 'cloth_white', 0.002, np.eye(3), (0.03 * s, 0.0, 0.06))
    b.model('abelhas', bees, reach=60, shadow=False)
    b.mover('abelhas', ['abelhas'], 'drift', at=rounded(p + UP * 1.7), radius=0.8, height=0.2, speed=1.1, face=False)

    x, z = 322.6, -101.2
    c = on(b, x, z)
    pond = Heap('laguinho')
    a = np.linspace(0, TAU, 20, endpoint=False)
    rim = np.stack([np.cos(a) * 1.7 * (1 + 0.1 * np.sin(a * 2 + 1)), np.zeros(20), np.sin(a) * 1.25 * (1 + 0.1 * np.sin(a * 3))], 1)
    pond.put(Piece(np.vstack([c + rim + UP * 0.1, c + UP * 0.1]), [(k, 20, (k + 1) % 20) for k in range(20)]), 'glass_dark')
    b.shed(pond, floor=True, shadow=False)
    b.data['mown'].append([x, z, 2.1, 1.7, 0])
    for k in range(14):
        q = TAU * k / 14
        r = 0.26 + 0.1 * ((k * 5) % 3)
        heap.put(orb(c + (math.cos(q) * 1.85, 0.06, math.sin(q) * 1.4), (r * 1.2, r * 0.8, r), 8, 5), 'plaster_white' if k % 3 else 'plaster_warm')
    for dx, dz, r in ((0.7, 0.3, 0.3), (-0.6, -0.3, 0.24), (-0.9, 0.3, 0.2)):
        trim.lathe([(r, 0.13), (r * 1.05, 0.16), (0.02, 0.17)], 'hedge', 9, c + (dx, 0, dz))
    trim.lathe([(0.0, 0.16), (0.14, 0.2), (0.05, 0.32), (0.0, 0.3)], 'cloth_red', 7, c + (0.7, 0, 0.3))

    q = polar(98, WALL)
    out = polar(98, 1) - O
    ladder(b, trim, on(b, *(q + out * 1.25)[[0, 2]]), q + UP * 2.55 + out * 0.3)
    q = polar(-60, WALL)
    out = polar(-60, 1) - O
    ladder(b, trim, on(b, *(q + out * 1.2)[[0, 2]]), q + UP * 2.5 + out * 0.3)
    ladder(b, trim, base + stand(yaw_of(0.93, 0.36)) @ (-3.6, 0.0, 0.4), base + stand(yaw_of(0.93, 0.36)) @ (-3.0, 3.35, 0.4))

    signpost(b, trim, (357.9, 0, -70.3), yaw_of(0.65, 0.76), 2.6, 1.0, 'SLOW: SHEEP\nDREAMING||DEVAGAR: OVELHAS\nSONHANDO', 0.27, 1.4, -0.05, seed=9)
    b.shed(heap)
    nook = base + UP * 1.6
    glow_clay(b, trim, lambda q: DAWN * (0.1 + 0.34 * np.exp(-(((q - nook) * (1, 1.2, 1)) ** 2).sum(1) / 6.5))[:, None], True)
    for x, z, r in ((343.8, -63.4, 4.1), (344.6, -97.0, 4.4), (323.2, -60.4, 4.0), (317.2, -103.8, 4.2)):
        b.point('pasture', rounded(on(b, x, z)), 0.0, radius=r)
        b.data['clear'].append([x, z, r + 1.0])
    b.data['clear'] += [[340, -62, 6], [331, -61, 7], [346, -92, 6], [334, -101, 6]]
