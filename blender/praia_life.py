from praia_shade import *

GROUPS = [
    dict(at=(2.6, 321.6), n=5, shade='guarda_sol_a', bed='espreguica_b', wind='quebra_vento_a', turn=0.12),
    dict(at=(5.6, 333.4), n=3, shade='guarda_sol_d', bed='espreguica_a', wind=None, turn=-0.2),
    dict(at=(23.4, 330.6), n=4, shade='guarda_sol_c', bed='espreguica_a', wind='quebra_vento_c', turn=0.05),
    dict(at=(47.6, 326.8), n=6, shade='guarda_sol_b', bed='espreguica_c', wind='quebra_vento_b', turn=-0.1),
    dict(at=(62.4, 328.8), n=2, shade='guarda_sol_c', bed='espreguica_a', wind=None, turn=0.2),
    dict(at=(84.0, 324.4), n=5, shade='guarda_sol_a', bed='espreguica_b', wind='quebra_vento_a', turn=0.1),
    dict(at=(95.4, 321.4), n=3, shade='palapa', bed='espreguica_c', wind=None, turn=-0.15),
    dict(at=(-75.4, 321.4), n=3, shade='guarda_sol_c', bed='espreguica_c', wind='quebra_vento_c', turn=0.3),
    dict(at=(7.4, 345.4), n=3, shade='guarda_sol_b', bed='espreguica_a', wind=None, turn=0.06),
    dict(at=(62.0, 343.6), n=2, shade='guarda_sol_a', bed='espreguica_b', wind=None, turn=-0.1),
    dict(at=(-46.0, 346.6), n=4, shade='guarda_sol_d', bed='espreguica_a', wind=None, turn=0.0, flat=True),
]


def props(b):
    for i, art in enumerate(PARASOLS):
        b.model(art, lambda c: parasol(c, art), reach=360, seed=61 + i)
        b.body(art, 12, 'soft', [{'shape': 'cylinder', 'at': (0, 0.06, 0), 'radius': 0.42, 'height': 0.12}, {'shape': 'cylinder', 'at': (0, 1.2, 0), 'radius': 0.07, 'height': 2.2}, {'shape': 'cylinder', 'at': (0, 2.0, 0), 'radius': 0.95, 'height': 0.12}], sink=0.2)
    b.model('palapa', lambda c: palapa(c, seed=5), solids=[{'shape': 'cylinder', 'at': (0, 1.1, 0), 'radius': 0.12, 'height': 2.2, 'surface': 'wood'}], reach=360, seed=64)
    for i, (name, one, two) in enumerate((('quebra_vento_a', 'cloth_red', CREAM), ('quebra_vento_b', 'cloth_blue', CREAM), ('quebra_vento_c', 'paint_yellow', CREAM))):
        b.model(name, lambda c: windbreak(c, one, two, seed=i), reach=300, seed=165 + i)
        b.body(name, 10, 'soft', [{'shape': 'box', 'at': (0, 0.6, 0.0), 'half': (2.5, 0.58, 0.14)}], friction=0.8, sink=0.2)
    b.model('espreguica_a', lambda c: lounger(c, PLAIN, CREAM, INK), reach=200, seed=65)
    b.model('espreguica_b', lambda c: lounger(c, PLAIN, 'cloth_red', CREAM), reach=200, seed=66)
    b.model('espreguica_c', lambda c: lounger(c, TIMBER, 'cloth_blue', CREAM), reach=200, seed=67)
    for name in ('espreguica_a', 'espreguica_b', 'espreguica_c'):
        b.body(name, 13, 'wood', [{'shape': 'box', 'at': (0, 0.24, -0.25), 'half': (0.34, 0.2, 0.7)}, {'shape': 'box', 'at': (0, 0.58, 0.72), 'half': (0.33, 0.25, 0.3)}], friction=0.7)
    b.model('toalha_a', lambda c: towel(c, 'cloth_red', CREAM, 1), shadow=False, reach=150, seed=68)
    b.model('toalha_b', lambda c: towel(c, INK, CREAM, 2), shadow=False, reach=150, seed=69)
    b.model('toalha_c', lambda c: towel(c, 'cloth_blue', CREAM, 3), shadow=False, reach=150, seed=70)
    b.model('isopor', cooler, reach=130, seed=71)
    b.body('isopor', 7, 'plastic')
    b.model('balde', bucket, reach=90, seed=72)
    b.body('balde', 0.5, 'plastic', [{'shape': 'cylinder', 'at': (0, 0.12, 0), 'radius': 0.14, 'height': 0.24}])
    b.model('bola', lambda c: beach_ball(c, 0.27), reach=170, seed=73)
    b.body('bola', 0.4, 'ball', [{'shape': 'ball', 'at': (0, 0.27, 0), 'radius': 0.27}], friction=0.5, restitution=0.75, sink=0.08)
    b.model('castelo_torre', lambda c: castle_tower(c), reach=120, seed=74)
    b.model('castelo_alto', lambda c: castle_tower(c, 0.3, 0.95, cone=True), reach=120, seed=75)
    b.model('castelo_muro', castle_wall, reach=120, seed=76)
    b.body('castelo_torre', 5, 'sand', [{'shape': 'cylinder', 'at': (0, 0.3, 0), 'radius': 0.27, 'height': 0.6}], friction=0.9)
    b.body('castelo_alto', 7, 'sand', [{'shape': 'cylinder', 'at': (0, 0.5, 0), 'radius': 0.29, 'height': 1.0}], friction=0.9)
    b.body('castelo_muro', 5, 'sand', friction=0.9)
    b.model('caiaque_a', lambda c: kayak(c, 'paint_red'), reach=260, seed=77)
    b.model('caiaque_b', lambda c: kayak(c, 'paint_yellow'), reach=260, seed=78)
    b.model('caiaque_c', lambda c: kayak(c, 'paint_blue'), reach=260, seed=79)
    for n in ('a', 'b', 'c'):
        b.body(f'caiaque_{n}', 24, 'plastic', [{'shape': 'box', 'at': (0, 0.19, 0), 'half': (0.33, 0.18, 1.45)}], friction=0.35, sink=0.12)


def groups(b):
    r = random.Random(77)
    count = 0
    towels = ('toalha_a', 'toalha_b', 'toalha_c')
    for k, g in enumerate(GROUPS):
        (cx, cz), n, yaw = g['at'], g['n'], g['turn']
        turn = rotation(yaw)
        front = n if g.get('flat') else (n + 1) // 2
        spots = [((i - (front - 1) / 2) * 4.1, 2.1 if n > front else 0.0) for i in range(front)] + [((i - (n - front - 1) / 2) * 4.1, -2.3) for i in range(n - front)]
        for i, (px, pz) in enumerate(spots):
            p = turn @ np.array([px + r.uniform(-0.45, 0.45), 0, pz + r.uniform(-0.5, 0.5)])
            x, z = cx + p[0], cz + p[2]
            if b.near(x, z, 1.7):
                log(f'guarda-sol pulou palmeira em {x:.1f} {z:.1f}')
                continue
            count += 1
            size, tone = r.uniform(0.95, 1.1), r.uniform(0.94, 1.06)
            if g['shade'] == 'palapa':
                b.place('palapa', level(b, x, z), r.uniform(0, TAU), size, tone)
            else:
                b.loose(g['shade'], level(b, x, z, 0.0), r.uniform(0, TAU), size, tone)
            look = yaw + math.pi + r.uniform(-0.12, 0.12)
            for s in (-1, 1):
                q = rotation(look) @ np.array([s * 1.05, 0, -0.35 + r.uniform(-0.2, 0.2)])
                px_, pz_ = x + q[0], z + q[2]
                face = look + s * r.uniform(-0.02, 0.14)
                if r.random() < 0.68:
                    b.loose(g['bed'], level(b, px_, pz_, 0.0), face, 1.0, r.uniform(0.92, 1.06))
                else:
                    b.place(towels[(i + k + (s > 0)) % 3], level(b, px_, pz_ + 0.3, 0.012), face, 1.05)
            if r.random() < 0.55:
                b.loose('isopor', level(b, x + r.uniform(-0.4, 0.4), z - r.uniform(1.0, 1.5)), r.uniform(0, 3))
            elif r.random() < 0.6:
                b.loose('bola', level(b, x + r.uniform(-1.2, 1.2), z + r.uniform(1.7, 2.4)), 0, r.uniform(0.9, 1.3))
        if g['wind']:
            wide = (front - 1) * 4.1 / 2
            for s, dx, dz, lean in ((-1, -wide - 2.0, -1.2, 1.12), (1, -0.5 * wide, -5.2, 0.12)):
                p = turn @ np.array([dx, 0, dz])
                x, z = cx + p[0], cz + p[2]
                if not b.near(x, z, 1.6):
                    b.loose(g['wind'], level(b, x, z), yaw + lean, 1.0, r.uniform(0.95, 1.05))
    log(f'{count} guarda-sois')
    for x, z, name, turn in ((9.6, 339.0, 'toalha_a', 0.2), (30.6, 334.6, 'toalha_b', -0.4), (55.4, 324.2, 'toalha_c', 0.5), (89.4, 332.0, 'toalha_a', 1.0), (13.8, 346.8, 'toalha_c', -0.1), (-66.6, 318.8, 'toalha_b', 0.3)):
        b.place(name, level(b, x, z, 0.012), turn, 1.05)
    b.spot(level(b, 9.6, 339.0, 0.03), 0.2 + math.pi, 'lie')
    b.spot(level(b, 30.6, 334.6, 0.03), -0.4 + math.pi, 'lie')
    b.spot(level(b, 55.4, 324.2, 0.03), 0.5 + math.pi, 'sitGround')
    b.spot(level(b, 56.9, 324.9), 1.6, 'sitGround')
    b.spot(level(b, 89.4, 332.0, 0.03), 1.0, 'sitGround')
    b.spot(level(b, 13.8, 346.8, 0.03), math.pi, 'sitGround')
    b.spot(level(b, 0.4, 327.0), 2.6, 'talk')
    b.spot(level(b, 1.7, 327.9), -0.9, 'listen')
    b.spot(level(b, 46.2, 332.0), math.pi, 'photo')
    b.spot(level(b, 84.6, 329.8), math.pi - 0.3, 'wave')


def castles(b):
    r = random.Random(5)
    for cx, cz, big in ((14.6, 342.6, 1.0), (57.4, 345.8, 1.2), (-1.8, 344.6, 0.95), (92.6, 336.6, 1.1), (-55.8, 347.4, 1.25)):
        turn = r.uniform(0, TAU)
        for i in range(4):
            a = turn + TAU * i / 4
            b.loose('castelo_torre', level(b, cx + math.cos(a) * 0.95 * big, cz + math.sin(a) * 0.95 * big), r.uniform(0, 3), big, r.uniform(0.95, 1.05))
            a += TAU / 8
            if i:
                b.loose('castelo_muro', level(b, cx + math.cos(a) * 0.7 * big, cz + math.sin(a) * 0.7 * big), -a + math.pi / 2, big * 0.95)
        b.loose('castelo_alto', level(b, cx, cz), 0, big)
        b.loose('balde', level(b, cx + 1.5 * big, cz + 0.7), r.uniform(0, 3))
    b.spot(level(b, 13.0, 341.4), -2.2, 'sitGround')
    b.spot(level(b, 56.0, 347.2), -0.7, 'sitGround')


def guard_tower(c):
    h = 2.75
    feet = {}
    for sx in (-1, 1):
        for sz in (-1, 1):
            a, t = np.array([sx * 1.75, -0.5, sz * 1.6]), np.array([sx * 1.2, h, sz * 1.1])
            c.log(a, t, 0.17, 0.14, TIMBER, 8, 2, bow=0.012)
            feet[(sx, sz)] = (a, t)
            c.stone((0.62, 0.5, 0.56), MOSS, 0.09, 0.05, (sx * 1.68, 0.1, sz * 1.52))
    at = lambda k, t: feet[k][0] + (feet[k][1] - feet[k][0]) * t
    for p, q in (((-1, -1), (-1, 1)), ((1, -1), (1, 1)), ((-1, 1), (1, 1))):
        c.beam(at(p, 0.25), at(q, 0.93), 0.1, 0.16, 'planks_white', 0.0)
        c.beam(at(q, 0.25), at(p, 0.93), 0.1, 0.16, 'planks_white', 0.0)
        c.lashing((at(p, 0.59) + at(q, 0.59)) / 2, (0, 1, 0.001), 0.26, 0.26, 4, 0.024, up=(0, 0, 1))
    w = 1.62
    for i in range(9):
        q = -w + 2 * w * (i + 0.5) / 9
        plank(c, (-w - 0.05, h + 0.12, q), (w + 0.05, h + 0.12, q), (0, 0, 1), 2 * w / 9 - 0.014, PALE, 0.08, dark=c.rng.uniform(0, 0.28))
    for s in (-1, 1):
        c.path_beam([(s * 1.25, h - 0.06, -2.25), (s * 1.25, h - 0.1, 0), (s * 1.25, h - 0.06, 2.1)], 0.2, 0.26, TIMBER, 0.03)
        for e in (-1, 1):
            horn(c, (s * 1.25, h - 0.06, 2.1 if e > 0 else -2.25), (0, 0.1, e), (0, 1, 0), 0.42, 0.17, 0.2, TIMBER, 380, 9)
    y = h + 0.16
    for s in (-1, 1):
        for e in (-1, 1):
            panel(c, [(-0.98, 0), (0.98, 0), (0.98, 0.95), (-0.98, 0.95)], 'planks_striped', rotation(s * e * math.pi / 2), (s * (1.12 + 0.02 * e), y, -0.12), shift=(0.05, 0))
        c.beam((s * 1.12, y + 0.98, -1.15), (s * 1.12, y + 0.98, 0.9), 0.15, 0.09, 'planks_white', 0.02)
        for z in (-1.12, 0.88):
            c.beam((s * 1.12, y - 0.05, z), (s * 1.12, y + 2.1, z), 0.15, 0.15, 'planks_white', 0.025, up=(0, 0, 1))
        panel(c, [(-1.1, 0), (1.1, 0), (1.1, 2.0), (-1.1, 2.0)], 'planks_white', rotation(0.0 if s > 0 else math.pi), (0, y, -1.12 + 0.02 * s))
        panel(c, [(-1.05, 0), (1.05, 0), (1.05, 0.92), (-1.05, 0.92)], 'planks_red', rotation(0.0 if s > 0 else math.pi), (0, y, 0.88 + 0.025 * s))
    c.beam((-1.05, y + 0.96, 0.9), (1.05, y + 0.96, 0.9), 0.14, 0.09, 'planks_white', 0.02)
    with c.at((0, y + 0.48, 0.97)):
        ring_buoy(c, 0.3, 0.07)
    with c.at((0, 0, -0.12)):
        height = shell(c, 1.75, 1.75, y + 2.0, 3.1, 'planks_red', 5, 0.3, alt='planks_white')
        for s in (-1, 1):
            barge(c, 1.78, height, s * 1.57, 0.11, 0.26, TIMBER, 0.3, 0.25)
        c.path_beam([(0, height(0, 0) + 0.3 * (q / 1.55) ** 2 + 0.07, q) for q in (-1.62, -0.8, 0, 0.8, 1.62)], 0.26, 0.18, TIMBER, 0.03)
    ladder(c, (-0.0, 0.0, -3.05), (0.0, h + 0.75, -1.75), 0.66, 8)
    c.log((1.35, h, 1.5), (1.45, h + 4.6, 1.5), 0.055, 0.04, TIMBER, 6)
    for s in (-1, 1):
        with c.at((s * 1.2, y + 0.45, -0.1), yaw=s * math.pi / 2, roll=0.22):
            c.slab([(-0.12, -0.42), (0.12, -0.42), (0.15, 0.1), (0.05, 0.42), (-0.05, 0.42), (-0.15, 0.1)], 0.1, 'paint_yellow', 0.03, None, (0, 0, 0.08))


def towers(b):
    b.model('salva_vidas', guard_tower, solids=[{'shape': 'box', 'at': (0, 1.4, 0), 'half': (1.6, 1.5, 1.5), 'surface': 'wood'}], seed=90)
    for x, z, yaw in ((-67.5, 336.5, 0.1), (37.0, 330.5, -0.12), (101.5, 331.0, 0.08)):
        g = b.lowest(x, z, 1.8)
        b.place('salva_vidas', (x, g, z), yaw, 1.0, b.rng.uniform(0.95, 1.05))
        tip = rotation(yaw) @ np.array([1.45, 2.75 + 4.5, 1.5]) + (x, g, z)
        b.point('flag', tuple(tip), 0.4, width=1.7, height=0.95, color='#c9281f', style='flag')
        out = rotation(yaw) @ np.array([0.1, 2.91, 0.45]) + (x, g, z)
        b.spot(tuple(out), yaw + math.pi, 'idle')
        perch = rotation(yaw) @ np.array([0, 2.75 + 0.16 + 2.0 + 2.2, -1.4]) + (x, g, z)
        b.point('perch', tuple(perch), 0)


def volley(b):
    cx, cz = 25.5, 319.0
    c = b.clay('volei', 61)
    x0, x1, z0, z1 = cx - 8, cx + 8, cz - 4, cz + 4
    for sz in (-1, 1):
        g = b.ground(cx, cz + sz * 4.7)
        painted(c, (cx, g, cz + sz * 4.7), [(-0.5, 0.9, 1.0, 1.0, TIMBER), (0.9, 1.15, 1.12, 1.12, 'planks_white'), (1.15, 1.5, 1.0, 1.0, 'planks_red'), (1.5, 1.75, 1.12, 1.12, 'planks_white'), (1.75, 2.75, 0.94, 0.86, TIMBER)], 0.24)
        carve(c, (cx, g + 2.75, cz + sz * 4.7), head(0.21, 0, 'knob'), 'planks_yellow', caps=(True, True))
        c.lashing((cx, g + 2.4, cz + sz * 4.7), (0, 1, 0.001), 0.26, 0.26, 4, 0.026, up=(0, 0, 1))
        c.tube([(cx, g + 2.5, cz + sz * 4.7), (cx, g - 0.02, cz + sz * 6.4)], 0.022, ROPE, 4)
        b.collider('cylinder', (cx, g + 1.3, cz + sz * 4.7), radius=0.15, height=2.6, surface='wood')
    base = b.ground(cx, cz)
    top, low = base + 2.42, base + 1.4
    a, d = np.array([cx, 0, cz - 4.55]), np.array([cx, 0, cz + 4.55])
    net(c, a + (0, top, 0), d + (0, top, 0), a + (0, low, 0), d + (0, low, 0), 20, 4, 0.06, 0.018)
    for q, m in ((top, 'cloth_red'), (low, 'cloth_white')):
        c.beam(a + (0, q, 0), d + (0, q, 0), 0.04, 0.11, m, 0.0)
    pts = [(x0, z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0)]
    tape(b, b.clay('fitas do volei', 66, shadow=False, detail=True), pts, 'cloth_blue', 0.12)
    team = [(-5.6, -1.9, 'idle'), (-2.6, 1.4, 'cheer'), (-5.9, 2.3, 'clap'), (5.4, 2.0, 'idle'), (2.8, -1.2, 'cheer'), (6.1, -2.4, 'idle')]
    for dx, dz, pose in team:
        b.spot(level(b, cx + dx, cz + dz), math.atan2(dx, dz * 0.4), pose)
    for dx, dz, turn in ((-2.2, -6.1, math.pi), (0.9, -6.4, math.pi - 0.2)):
        b.spot(level(b, cx + dx, cz + dz), turn, 'clap' if dx < 0 else 'sitGround')
    b.loose('bola', level(b, cx + 1.4, cz + 0.6), 0, 1.0)


def net(c, a, b_, p, q, cols, rows, sag_, r, m='cloth_white', sides=3):
    a, b_, p, q = (np.asarray(v, float) for v in (a, b_, p, q))
    push = np.cross(unit(b_ - a), unit(p - a))

    def at(u, v):
        top, low = a + (b_ - a) * u, p + (q - p) * u
        return top + (low - top) * v + push * sag_ * math.sin(math.pi * v) * math.sin(math.pi * u) - np.array([0, abs(sag_) * 0.4 * math.sin(math.pi * u), 0])
    for i in range(cols + 1):
        c.tube([at(i / cols, v) for v in np.linspace(0, 1, 5)], r, m, sides)
    for j in range(rows + 1):
        c.tube([at(u, j / rows) for u in np.linspace(0, 1, 9)], r, m, sides)


def kayaks(b):
    c = b.clay('caiaques', 62)
    x, z = 88.4, 344.4
    r = random.Random(9)
    for i in range(6):
        px, pz = x + i * 1.35, z - 1.0 + r.uniform(-0.3, 0.3)
        b.loose(('caiaque_a', 'caiaque_b', 'caiaque_c')[i % 3], level(b, px, pz, 0.03), r.uniform(-0.12, 0.12) + 0.1, 1.0, r.uniform(0.95, 1.05))
    px, pz = 98.6, 341.6
    g = b.ground(px, pz)
    for s in (-1, 1):
        c.log((px + s * 0.95, g - 0.4, pz), (px + s * 0.95, g + 1.5, pz), 0.1, 0.085, TIMBER, 7)
    for y in (0.6, 1.25):
        c.log((px - 1.2, g + y, pz), (px + 1.2, g + y, pz), 0.07, 0.065, TIMBER, 7)
    for i in range(5):
        with c.at((px - 0.8 + i * 0.4, g + 0.02, pz - 0.35), pitch=0.2, roll=r.uniform(-0.05, 0.05)):
            paddle(c, PLAIN, ('paint_yellow', 'paint_red', 'paint_blue')[i % 3])
    b.spot(level(b, 95.0, 341.5), 2.6, 'talk')
    b.spot(level(b, 94.0, 343.0), -0.8, 'listen')


def slack(b):
    c = b.clay('slackline', 63)
    ends = []
    for x, z in ((57.6, 318.6), (49.8, 312.4)):
        g = b.ground(x, z)
        post(c, (x, g, z), 1.4, 0.36, 'knob', TIMBER, 0.24)
        ends.append(np.array([x, g + 0.85, z]))
        b.collider('cylinder', (x, g + 0.8, z), radius=0.24, height=1.6, surface='wood')
    c.path_beam(sag(ends[0], ends[1], 0.12, 8), 0.07, 0.012, 'cloth_red', 0.0)
    mid = (ends[0] + ends[1]) / 2 - (0, 0.12, 0)
    d = ends[1] - ends[0]
    b.spot(tuple(mid + (0, 0.01, 0)), heading(d[0], d[2]), 'dance')
    b.spot(level(b, mid[0] + 1.6, mid[2] + 1.8), heading(-1.6, -1.8), 'clap')


def grill(b):
    c = b.clay('churrasco', 64)
    x, z = 63.0, 322.5
    g = b.ground(x, z)
    for i in range(12):
        a = TAU * i / 12
        for k in range(2):
            c.stone((0.38, 0.27, 0.3), ROCK if (i + k) % 3 else MOSS, 0.05, 0.03, (x + math.cos(a + k * 0.26) * 0.68, g + 0.1 + k * 0.25, z + math.sin(a + k * 0.26) * 0.68), rotation(-a - k * 0.26 + math.pi / 2))
    for i in range(3):
        a = TAU * i / 3
        c.log((x + math.cos(a) * 1.25, g - 0.2, z + math.sin(a) * 1.25), (x - math.cos(a) * 0.12, g + 2.35, z - math.sin(a) * 0.12), 0.06, 0.045, TIMBER, 6)
    c.lashing((x, g + 2.15, z), (0, 1, 0.001), 0.2, 0.2, 5, 0.026, up=(0, 0, 1))
    c.tube([(x, g + 2.1, z), (x, g + 1.25, z)], 0.014, IRON, 4)
    c.lathe([(0.52, g + 0.92), (0.54, g + 0.95), (0.0, g + 0.96)], IRON, 14, (x, 0, z))
    for i in range(3):
        a = TAU * i / 3
        c.tube([(x + math.cos(a) * 0.5, g + 0.95, z + math.sin(a) * 0.5), (x, g + 1.25, z)], 0.01, IRON, 4)
    for i in range(6):
        a = TAU * i / 6
        c.beam((x + math.cos(a) * 0.16, g + 1.0, z + math.sin(a) * 0.16), (x + math.cos(a) * 0.42, g + 1.0, z + math.sin(a) * 0.42), 0.08, 0.05, 'paint_red' if i % 2 else BRIGHT, 0.012)
    b.point('fire', (x, g + 0.28, z), size=0.5)
    b.point('smoke', (x, g + 1.6, z), size=0.4)
    b.collider('cylinder', (x, g + 0.4, z), radius=0.85, height=0.9)
    for a, pose in ((0.4, 'talk'), (1.9, 'listen'), (3.5, 'idle')):
        px, pz = x + math.cos(a) * 1.9, z + math.sin(a) * 1.9
        b.spot(level(b, px, pz), heading(x - px, z - pz), pose)


def sailboat(c, stripe='cloth_red', m=PALE):
    hull(c, 6.4, 2.1, 0.95, 5, m, TIMBER, TIMBER, 12, 0.6, True, 'planks_white')
    with c.at((0, -0.32, 0)):
        c.log((0, 0.4, -0.7), (0, 7.4, -0.5), 0.1, 0.06, TIMBER, 7, 2)
        c.log((0.1, 1.55, -0.6), (0.9, 1.45, 2.9), 0.06, 0.045, TIMBER, 6)
        c.log((0.05, 5.9, -1.5), (0.35, 7.3, 1.1), 0.055, 0.04, TIMBER, 6)
        rows, cols = 8, 6
        grid = []
        for i in range(rows + 1):
            t = i / rows
            row = []
            for j in range(cols + 1):
                u = j / cols
                fore = np.array([0.02, 1.6 + 5.0 * t, -0.62 - 0.75 * t])
                aft = np.array([0.88 - 0.55 * t, 1.5 + 5.55 * t, 2.85 - 1.85 * t])
                p = fore + (aft - fore) * u
                p[0] += 0.62 * math.sin(math.pi * u) * math.sin(math.pi * (0.12 + 0.8 * t))
                row.append(p)
            grid.append(row)
        g = np.array(grid)
        for i in range(0, rows, 2):
            part = g[i:i + 3]
            m_ = stripe if (i // 2) % 2 == 0 else CREAM
            c.sheet(part, m_, flip=True)
            c.sheet(part + (0.012, 0, 0), m_)
    c.beam((-0.8, 0.62, 1.4), (0.8, 0.62, 1.4), 0.32, 0.06, PLAIN, 0.01)
    c.beam((-0.85, 0.62, -1.3), (0.85, 0.62, -1.3), 0.3, 0.06, PLAIN, 0.01)


def rowboat(c, band='paint_blue', m='planks_white'):
    hull(c, 4.4, 1.7, 0.72, 4, m, PALE, TIMBER, 10, 0.4, True, band)
    for z in (-0.9, 0.2, 1.2):
        c.beam((-0.68, 0.46, z), (0.68, 0.46, z), 0.28, 0.05, PLAIN, 0.01)
    for s in (-1, 1):
        c.log((s * 0.35, 0.56, -1.5), (s * 0.7, 0.62, 1.1), 0.028, 0.024, PLAIN, 6)
        c.slab([(-0.08, 0), (0.08, 0), (0.09, 0.5), (0, 0.6), (-0.09, 0.5)], 0.02, PLAIN, 0.005, rotation(0, math.pi / 2 + 0.03), (s * 0.72, 0.62, 1.1))


def buoy(c, m='paint_red'):
    c.lathe([(0.0, -0.6), (0.62, -0.55), (0.8, -0.34), (0.8, -0.04)], m, 14)
    c.lathe([(0.8, -0.04), (0.83, 0.0), (0.83, 0.16), (0.8, 0.2)], 'paint_white', 14)
    c.lathe([(0.8, 0.2), (0.8, 0.3), (0.7, 0.4), (0.0, 0.42)], m, 14)
    feet = [(math.cos(TAU * (i + 0.5) / 4), math.sin(TAU * (i + 0.5) / 4)) for i in range(4)]
    for i, (x, z) in enumerate(feet):
        c.log((x * 0.56, 0.36, z * 0.56), (x * 0.3, 1.62, z * 0.3), 0.055, 0.045, 'paint_white', 6)
        px, pz = feet[(i + 1) % 4]
        for low, wide in ((0.8, 0.47), (1.24, 0.38)):
            c.beam((x * wide, low, z * wide), (px * wide, low, pz * wide), 0.05, 0.09, m, 0.01)
    c.lathe([(0.0, 1.56), (0.46, 1.58), (0.46, 1.7), (0.0, 1.71)], 'paint_white', 12)
    c.lathe([(0.17, 1.71), (0.2, 1.8), (0.2, 2.0), (0.15, 2.08)], 'bulb_warm', 10)
    c.lathe([(0.3, 2.04), (0.3, 2.1), (0.0, 2.3)], m, 10)
    c.tube([(0, 2.2, 0), (0, 3.0, 0)], 0.026, IRON, 5)
    c.slab([(0.0, 2.52), (0.62, 2.74), (0.0, 2.96)], 0.02, m, 0.004)


HULLS = {
    'veleiro': (3.1, 0.98, 0.62),
    'bote': (2.1, 0.8, 0.5),
}


def bulwark(kind):
    long, wide, high = HULLS[kind]
    rim = [(0, -long), (wide * 0.72, -long * 0.55), (wide, 0), (wide * 0.86, long), (-wide * 0.86, long), (-wide, 0), (-wide * 0.72, -long * 0.55)]
    points = [round(v, 3) for y, k in ((-0.35, 0.7), (high, 1.0)) for x, z in rim for v in (x * k, y, z * k)]
    return [{'shape': 'hull', 'at': (0, 0, 0), 'points': points, 'surface': 'wood'}]


def boats(b):
    b.model('veleiro_a', lambda c: sailboat(c, 'cloth_red'), reach=900, seed=95)
    b.model('veleiro_b', lambda c: sailboat(c, INK, 'planks_blue'), reach=900, seed=96)
    b.model('bote_a', lambda c: rowboat(c), reach=320, seed=97)
    b.model('bote_b', lambda c: rowboat(c, 'paint_red', PALE), reach=320, seed=98)
    b.model('boia', buoy, reach=320, seed=99)
    loops = [
        ('veleiro_a', [(-60, 0, 410), (20, 0, 428), (110, 0, 420), (150, 0, 445), (60, 0, 470), (-50, 0, 455), (-95, 0, 430), (-60, 0, 410)], 2.6, 0.0),
        ('veleiro_b', [(10, 0, 400), (-40, 0, 396), (-110, 0, 412), (-90, 0, 442), (-10, 0, 440), (45, 0, 418), (10, 0, 400)], 2.1, 0.45),
        ('veleiro_a', [(150, 0, 402), (180, 0, 430), (130, 0, 462), (90, 0, 440), (110, 0, 408), (150, 0, 402)], 2.3, 0.2),
    ]
    for i, (name, pts, speed, phase) in enumerate(loops):
        path = [tuple(round(float(v), 2) for v in p) for p in smooth(pts[:-1], 9, True)]
        path.append(path[0])
        b.mover(f'veleiro {i}', [name], 'path', points=path, speed=speed, closed=True, follow='water', tilt=0.12, phase=phase, solid=bulwark('veleiro'))
        b.place(name, (path[0][0], 0.0, path[0][2]), 0.0, 1.0)
        b.data['instances'][name].pop()
    for i, (name, x, z, yaw) in enumerate((('bote_a', PIER_X - 6.8, 372.0, 0.2), ('bote_b', PIER_X - 7.6, 379.5, -0.35), ('bote_b', PIER_X + 13.4, 389.0, 0.1), ('bote_a', 128.0, 356.0, 1.1))):
        b.mover(f'bote {i}', [name], 'bob', at=(x, 0.0, z), yaw=yaw, lift=0.06, roll=0.07, period=3.0 + i * 0.4, phase=i * 0.23, solid=bulwark('bote'))
    for i, (x, z) in enumerate(((-30, 378), (5, 382), (40, 378), (104, 368), (122, 372), (-70, 376))):
        b.mover(f'boia {i}', ['boia'], 'bob', at=(x, 0.05, z), yaw=0, lift=0.1, roll=0.16, period=2.5 + i * 0.2, phase=i * 0.17, solid=[{'shape': 'cylinder', 'at': (0, 0.1, 0), 'radius': 0.82, 'height': 1.2, 'surface': 'metal'}])


def kite(c, m='cloth_red', n=INK):
    pts = [(0, 1.5, 0), (-1.0, 0.2, 0.12), (0, -1.6, 0), (1.0, 0.2, 0.12)]
    mid = (0, 0.2, -0.12)
    for i in range(4):
        q = [pts[i], pts[(i + 1) % 4], mid]
        c.raw(q, [(0, 1, 2), (2, 1, 0)], m if i in (0, 2) else n)
    c.beam(pts[0], pts[2], 0.025, 0.025, PLAIN, 0.0)
    c.beam(pts[1], pts[3], 0.025, 0.025, PLAIN, 0.0)
    path = [np.array([0.25 * math.sin(i * 0.9), -1.6 - i * 0.42, 0.1 * math.cos(i)]) for i in range(11)]
    c.tube(path, 0.015, CREAM, 4)
    for i in range(1, 11):
        p = path[i]
        c.raw([p, p + (0.2, 0.09, 0), p + (0.2, -0.09, 0), p - (0.2, -0.09, 0), p - (0.2, 0.09, 0)], [(0, 1, 2), (2, 1, 0), (0, 3, 4), (4, 3, 0)], (m, CREAM, n)[i % 3])


def kites(b):
    b.model('pipa_a', kite, shadow=False, reach=500, seed=101)
    b.model('pipa_b', lambda c: kite(c, 'cloth_blue', CREAM), shadow=False, reach=500, seed=102)
    b.mover('pipa vermelha', ['pipa_a'], 'drift', at=(4, 27, 352), yaw=0.3, radius=5.5, height=2.2, speed=1.6, scale=1.5)
    b.mover('pipa azul', ['pipa_b'], 'drift', at=(-40, 31, 356), yaw=-0.4, radius=6.5, height=2.6, speed=1.4, scale=1.4, phase=0.4)
    b.mover('pipa parque', ['pipa_a'], 'drift', at=(150, 29, 350), yaw=0.1, radius=5.0, height=2.0, speed=1.7, scale=1.6, phase=0.7)
    b.spot(level(b, 1.0, 349.0), math.pi, 'wave')


def walks(b, walk):
    line = walk.line
    def loop(x0, x1, u0, u1, step=9):
        s0, s1 = line.at_x(x0), line.at_x(x1)
        go = [line.flat(s, u0) for s in np.arange(s0, s1, step)] + [line.flat(s1, u0)]
        back = [line.flat(s, u1) for s in np.arange(s1, s0, -step)] + [line.flat(s0, u1)]
        return go + back
    b.walk(loop(-106, -8, -1.7, -0.3), 5, True, 'stroll')
    b.walk(loop(-2, 68, -1.6, -0.2), 5, True, 'walk')
    b.walk(loop(74, 140, -1.7, -0.3), 3, True, 'stroll')
    b.walk([(-110, 344.4), (-90, 347.4), (-73, 347.2), (-73, 344.6), (-90, 344.8), (-108, 342)], 2, True, 'stroll')
    b.walk([(-60, 349.4), (-33, 350.0), (-33, 344.4), (-58, 343.8)], 2, True, 'stroll')
    b.walk([(-7, 341.4), (3, 340.4), (17, 341.0), (22.5, 344.0), (19, 349.6), (4, 349.9), (-7, 349.2)], 3, True, 'stroll')
    cx, cz = -39.0, 326.0
    b.walk([(cx - 17, cz - 5), (cx - 4, cz + 2), (cx + 10, cz - 3), (cx + 17, cz + 4), (cx + 6, cz + 8), (cx - 8, cz + 6)], 4, True, 'run')
    b.walk([(cx + 15, cz - 7), (cx + 2, cz - 9), (cx - 13, cz - 8), (cx - 15, cz + 3), (cx + 1, cz - 3)], 3, True, 'run')


def animals(b):
    for x, z, kind, pose, radius in ((-13, 331, 'dog', 'stand', 6), (21, 339.5, 'dog', 'stand', 5), (24, 283.6, 'dog', 'sit', 1), (-9.5, 290.5, 'cat', 'rest', 0.5), (58, 340, 'gull', 'stand', 3), (-40, 350, 'gull', 'stand', 4), (-37, 349, 'gull', 'stand', 4), (104, 339, 'gull', 'stand', 3), (-118, 341, 'crab', 'stand', 2.5), (-126, 345, 'crab', 'stand', 2.5), (-108, 347, 'crab', 'stand', 3), (150, 338, 'crab', 'stand', 3)):
        b.point('animal', level(b, x, z), b.rng.uniform(0, TAU), kind=kind, pose=pose, radius=radius)
    b.point('animal', (PIER_X - 3.2, DECK_Y + 1.13, 356.6), 1.2, kind='gull', pose='perch', radius=0)
    b.point('animal', (PIER_X + 3.2, DECK_Y + 1.13, 366.4), -1.0, kind='gull', pose='perch', radius=0)


def build(b, walk):
    props(b)
    groups(b)
    castles(b)
    towers(b)
    volley(b)
    kayaks(b)
    slack(b)
    grill(b)
    boats(b)
    kites(b)
    walks(b, walk)
    animals(b)
    for x, z in ((-90, 352), (0, 356), (120, 350)):
        b.point('sound', (x, 0.5, z), kind='waves', radius=70)
