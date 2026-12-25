from natal_rail import *

DECK = 6.5


def flight(c, x, z0, y1, w, run, steps_=30, m=PALE):
    for q in range(steps_):
        t = q / steps_
        y = y1 * (1 - (q + 1) / steps_)
        z = z0 + run * (q + 0.5) / steps_
        c.rail([(x - w / 2, y + 0.04, z), (x + w / 2, y + 0.04, z)], run / steps_ * 1.3, 0.09, m, (0, 1, 0), profile=FLAT, skip=(3,), caps=(False, False))
        if q % 3 == 1:
            for sx in (-1, 1):
                pad(c, x + sx * (w / 2 - 0.3), y + 0.08, z, 0.6, run / steps_ * 1.2, 0.1)
    way = unit(np.array((0, -y1, run)))
    for sx in (-1, 1):
        a, b = np.array((x + sx * (w / 2 + 0.1), y1 - 0.1, z0 - 0.1)), np.array((x + sx * (w / 2 + 0.1), -0.1, z0 + run))
        c.rail([a, (a + b) / 2, b], 0.2, 0.55, WOOD, (0, run, y1), profile=FLAT, caps=(False, True))
        posts = 4
        tops = []
        for q in range(posts):
            t = q / (posts - 1)
            p = lerp(a, b, t)
            big = q in (0, posts - 1)
            c.rail([p - (0, 0.35, 0), p + (0, 1.35 if big else 1.15, 0)], 0.3 if big else 0.2, 0.3 if big else 0.2, WOOD, (0, 0, 1), profile=FLAT, caps=(False, True))
            dollop(c, p + (0, 1.33 if big else 1.13, 0), 0.24 if big else 0.16, 0.18, 6)
            tops.append(p + (0, 1.08, 0))
        for p, r in zip(tops, tops[1:]):
            c.rail([p, r], 0.13, 0.16, WOOD, (0, 1, 0), profile=FLAT, caps=(False, False))
            c.rail([p - (0, 0.45, 0), r - (0, 0.45, 0)], 0.09, 0.11, WOOD, (0, 1, 0), profile=FLAT, caps=(False, False))
            path = catenary(p + (sx * 0.12, 0, 0), r + (sx * 0.12, 0, 0), 0.3, 7)
            sprig(c, path, 0.1, step=0.3)
            for i in range(1, 6):
                gem(c, path[i] + (sx * 0.1, -0.04, 0), 0.055)
            loaf(c, [p + (0, 0.07, 0), (p + r) / 2 + (0, 0.07, 0), r + (0, 0.07, 0)], 0.2, 0.11, slim=True)
    return way


def bench_proto(v):
    c = Clay(41)
    for sx in (-0.85, 0.85):
        c.rail([(sx, 0, 0.02), (sx, 0.42, 0.02)], 0.12, 0.44, WOOD, (0, 0, 1), profile=FLAT, caps=(False, False))
        c.rail([(sx, 0.38, -0.2), (sx, 0.98, -0.3)], 0.1, 0.1, WOOD, (0, 0, 1), profile=FLAT)
    for z in (-0.12, 0.05, 0.22):
        c.box((2.1, 0.06, 0.155), (0, 0.42, z), PALE, c=0.02, along='x')
    for y in (0.66, 0.86):
        c.box((2.1, 0.15, 0.05), (0, y, -0.235 - (y - 0.4) * 0.12), PALE, c=0.02, along='x')
    loaf(c, [(-0.95, 0.97, -0.3), (0, 0.97, -0.3), (0.95, 0.97, -0.3)], 0.14, 0.08, slim=True)
    v.proto('banco', c, reach=95, solids=[{'shape': 'box', 'at': (0, 0.42, -0.05), 'half': (1.0, 0.42, 0.28), 'surface': 'wood'}])


def station(v):
    spec = plan.STATION
    s = Site(v, 'estacao', spec['at'], spec['yaw'], 801, y=LEVEL)
    c = s.c
    half, back, front = spec['w'] / 2, -6.35, 0.5
    floor = Clay(802)
    xs, zs = np.linspace(-half, half, 17), np.linspace(back, front, 6)
    floor.sheet(np.array([[(x, DECK, z) for x in xs] for z in zs]), 'planks_deck', (0, 1, 0), turned=True)
    out = Clay(803)
    out.merge(floor, s.m)
    v.clay(out, 'estacao:piso', floor=True)
    c.sheet(np.array([[(x, DECK - 0.12, z) for x in np.linspace(-half, half, 6)] for z in (back, front)]), WOOD, (0, -1, 0))
    for z, sz in ((front, 1), (back, -1)):
        with c.at(0, 0, z, yaw=0 if sz > 0 else math.pi):
            carved(c, (-half - 0.5, DECK - 0.28, 0.02), (half + 0.5, DECK - 0.28, 0.02), 0.42, 0.46, step=3.2)
    for sx in (-1, 1):
        with c.at(sx * half, 0, (front + back) / 2, yaw=sx * math.pi / 2):
            carved(c, (-3.7, DECK - 0.28, 0.02), (3.7, DECK - 0.28, 0.02), 0.42, 0.46, step=3)
    for x in (-11.4, -7.6, 7.6, 11.4):
        for z in (front - 0.35, back + 0.35):
            post(c, x, z, -0.2, DECK - 0.45, 0.46, foot=True, step=2.0)
            for dx in (-1, 1):
                if abs(x + dx * 1.7) < 12.4:
                    bent(c, (x + dx * 0.15, DECK - 2.4, z), (x + dx * 1.6, DECK - 0.5, z), 0.24, 0.24, (dx * 0.2, -0.2, 0), WOOD, n=4, plain=True)
        c.rail([(x, DECK - 1.2, front - 0.3), (x, DECK - 1.2, back + 0.3)], 0.26, 0.34, WOOD, (0, 1, 0), profile=FLAT)
        c.rail([(x, 0.6, front - 0.3), (x, DECK - 1.3, back + 0.3)], 0.2, 0.14, WOOD, (1, 0, 0), profile=FLAT)
    body = 6.0
    with c.at(0, 0, -0.25):
        for q in range(4):
            wide, reach = (body, 0.0) if q % 2 == 0 else (2.75, body)
            with c.at(0, 0, -2.75, yaw=q * math.pi / 2):
                w = 2.75 if q % 2 == 0 else body
                masonry(c, -wide, wide, 0, 2.7, STONE, (1.3, 0.8) if q != 2 else (2.4, 1.3), 0.2, w=w)
                planks(c, -wide, wide, 2.6, DECK - 0.4, WOOD, (0.34, 0.5) if q != 2 else (1, 1.5), 0.05, 2, w=w)
                if q != 2:
                    carved(c, (-wide - 0.35, 2.75, w + 0.14), (wide + 0.35, 2.75, w + 0.14), 0.32, 0.34, step=3)
                loaf(c, [(x, 2.9, w + 0.2) for x in np.linspace(-wide, wide, 4)], 0.3, 0.16, slim=True)
        for x in (-4.4, -2.7, 2.7, 4.4):
            window(c, x, 3.35, 1.0, 1.8, 'arch', z=0.05, bars=(1, 2), shut=None)
        for sx in (-1, 1):
            window(c, sx * 3.9, 0.85, 1.7, 1.35, 'arch', z=0.2, bars=(3, 1), frame_=0.2, deep=0.24)
            s.lamp((sx * 3.9, 1.6, 1.6), 60)
    flight(c, 0, front, DECK, 3.4, 8.7)
    for sx in (-1, 1):
        s.place('poste', (sx * 3.0, 0, front + 8.4), math.pi if sx < 0 else 0.0)
        s.place('lampiao', (sx * (3.0 + 1.22), 3.62, front + 8.4))
        s.lamp((sx * 4.2, 2.5, front + 8.4), 70)
    c.face([(-1.5, 0.05, front - 0.68), (1.5, 0.05, front - 0.68), (1.5, 3.0, front - 0.68), (-1.5, 3.0, front - 0.68)], 'matte_black', (0, 0, 1))
    y = DECK
    rail_y = 1.02
    for a, b in ((-half, -1.75), (1.75, half)):
        n = 5
        for q in range(n + 1):
            x = lerp(a, b, q / n)
            bar(c, (x, y, front - 0.1), (x, y + rail_y, front - 0.1), 0.15, 0.15, WOOD)
            bar(c, (x, y, front - 0.2), (x, y + rail_y, front - 0.2), 0.15, 0.02, WOOD, (0, 0, -1))
        for h, t in ((rail_y, 0.17), (0.5, 0.1)):
            c.rail([(a, y + h, front - 0.12), (b, y + h, front - 0.12)], t, t * 0.9, WOOD, (0, 1, 0), profile=FLAT, caps=(False, False))
        loaf(c, [(x, y + rail_y + 0.06, front - 0.12) for x in np.linspace(a, b, 5)], 0.26, 0.15, slim=True)
        for q in range(n):
            p = catenary((lerp(a, b, q / n), y + 0.95, front + 0.02), (lerp(a, b, (q + 1) / n), y + 0.95, front + 0.02), 0.26, 6)
            sprig(c, p, 0.09, step=0.3)
            for i in (1, 2, 3, 4):
                gem(c, p[i] + (0, -0.05, 0.09), 0.055)
    for x in (-half, half):
        for h in (rail_y, 0.5):
            c.rail([(x, y + h, back + 1.0), (x, y + h, front - 0.1)], 0.14, 0.13, WOOD, (0, 1, 0), profile=FLAT)
        for z in (back + 1.0, (back + front) / 2):
            bar(c, (x, y, z), (x, y + rail_y, z), 0.15, 0.15, WOOD)
    mid = (front + back) / 2
    reach = 9.4
    slope = fit(2.85, 2.7, y + 3.55, 0.75, 1.42, 0.42, 9)
    with c.at(0, 0, mid + 0.1, yaw=math.pi / 2):
        r = roof(c, slope, -reach, reach, (0.7, 0.7), 0.7, 0.45, seed=81, thick=0.46, bare=1, crests=(1.3, 1.3), rafters=5, wall=2.85, n=7, rows=4)
        line = lambda t: float(np.interp(abs(t), slope.p[:, 0], slope.p[:, 1])) - 0.12
        for sz in (-1, 1):
            with c.at(0, 0, sz * (reach - 0.2), yaw=0 if sz > 0 else math.pi):
                planks(c, -2.85, 2.85, y + 3.55, line, WOOD, (0.4, 0.6), 0.05, 2)
                planks(c, -2.85, 2.85, y + 3.55, line, WOOD, (0.8, 1.2), 0.0, 3, w=-0.08)
                carved(c, (-3.2, y + 3.5, 0.1), (3.2, y + 3.5, 0.1), 0.34, 0.36, step=3)
                knot(c, (0, y + 4.55, 0.12), 0.9)
        for side in (-1, 1):
            for k, p in enumerate(eave_points(r, side)):
                w = p[2], p[1], -p[0] + mid + 0.1
                if k % 2 == 0:
                    s.place('gelo_a' if k % 4 else 'gelo_b', w, 0.0 if side < 0 else math.pi, 1.0)
    for x in np.linspace(-reach + 0.6, reach - 0.6, 5):
        for z in (mid + 2.85, mid - 2.6):
            post(c, x, z, y, y + 3.6, 0.32, step=1.8)
            band(c, x, y + 0.35, z, 0.33, 0.33, 0.12, studs=False)
            for dx in (-1, 1):
                if abs(x + dx) < reach:
                    bent(c, (x + dx * 0.1, y + 2.5, z), (x + dx * 1.15, y + 3.5, z), 0.17, 0.2, (dx * 0.18, -0.16, 0), WOOD, n=4, plain=True)
    for z in (mid + 2.85, mid - 2.6):
        c.beam((-reach, y + 3.62, z), (reach, y + 3.62, z), 0.3, 0.34, WOOD, step=3)
    for x in (-6.4, -2.1, 2.1, 6.4):
        s.place('lampiao', (x, y + 3.45, mid + 2.85), 0.0, 1.0)
        s.lamp((x, y + 2.6, mid + 2.2), 62)
    gable_y = y + 4.2
    with c.at(0, 0, mid + 2.2):
        inner, _ = mini_roof(c, 1.9, 2.3, gable_y + 0.7, -1.9, 1.5, 83, 1.1, 0.6, 0.34, inlay=GOLD)
        top = lambda q: float(np.interp(abs(q), inner.p[:, 0], inner.p[:, 1])) - 0.08
        planks(c, -1.9, 1.9, gable_y - 0.55, top, WOOD, (0.32, 0.46), 0.04, 2, w=1.4)
        carved(c, (-2.3, gable_y - 0.55, 1.5), (2.3, gable_y - 0.55, 1.5), 0.32, 0.34)
        for sx in (-1, 1):
            with c.at(sx * 1.9, 0, 0.0, yaw=sx * math.pi / 2):
                planks(c, -1.4, 1.4, gable_y - 0.55, gable_y + 0.8, WOOD, (0.7, 0.9), 0.0, 3)
        clock_y = gable_y + 0.72
        c.disc(0.92, (0, clock_y, 1.5), 'plaster_warm', 22, (0, 0, 1))
        s.lamp((0, clock_y - 1.5, 3.1), 46, aim=(0, clock_y, 1.5), angle=80)
        with c.at(0, clock_y, 1.5, pitch=math.pi / 2):
            c.lathe([(0.88, -0.05), (0.9, 0.1), (1.12, 0.1), (1.14, -0.05)], PALE, 22)
        for n in range(12):
            with c.at(0, clock_y, 1.52, roll=n * TAU / 12):
                bar(c, (0, 0.62 if n % 3 == 0 else 0.7, 0), (0, 0.82, 0), 0.09 if n % 3 == 0 else 0.05, 0.03, IRON)
    at_ = (0, clock_y, mid + 2.2 + 1.56)
    s.mover('hora_estacao', ['ponteiro_hora'], 'turn', at_, math.pi, axis='z', seconds=43200, clock=True, scale=0.52)
    s.mover('minuto_estacao', ['ponteiro_minuto'], 'turn', at_, math.pi, axis='z', seconds=3600, clock=True, scale=0.52)
    c.box((4.4, 0.8, 0.12), (0, y + 2.62, mid + 3.05), WOOD, c=0.04, along='x')
    for sx in (-1, 1):
        c.tube([(sx * 1.9, y + 3.4, mid + 3.05), (sx * 1.9, y + 3.5, mid + 3.05)], 0.03, IRON, 4)
    s.text('STATION||ESTAÇÃO', (0, y + 3.02, mid + 3.12), size=0.62, color='#fff3dc', width=4.0, glow=1.0)
    for sx in (-1, 1):
        with c.at(sx * 9.9, y, back + 1.2):
            for px in (-0.85, 0.85):
                bar(c, (px, 0, 0), (px, 2.25, 0), 0.14, 0.14, WOOD)
            c.box((2.1, 0.62, 0.1), (0, 1.5, 0), 'matte_black', c=0.02, along='x')
            loaf(c, [(-1.0, 2.13, 0), (0, 2.13, 0), (1.0, 2.13, 0)], 0.18, 0.12, slim=True)
        s.text('NATAL', (sx * 9.9, y + 1.81, back + 1.27), size=0.5, color='#ffffff', width=1.9)
        s.text('NATAL', (sx * 9.9, y + 1.81, back + 1.13), yaw=math.pi, size=0.5, color='#ffffff', width=1.9)
    for x in (-7.6, -4.4, 4.4, 7.6):
        s.place('banco', (x, y, mid + 2.2), math.pi)
    v.prop('wooden_crate_02', s.to(-5.8, y, mid - 0.4), s.yaw + 0.3, 1.0, True)
    v.prop('wooden_crate_01', s.to(-5.7, y + 0.464, mid - 0.4), s.yaw - 0.2, 1.0, True)
    v.prop('gift_a', s.to(5.9, y, mid - 0.9), s.yaw + 0.4, 1.2, True)
    v.prop('gift_c', s.to(6.6, y, mid - 0.6), s.yaw - 0.4, 1.2, True)
    s.loose('caixote', (9.0, y, mid + 1.6), 0.3)
    s.loose('barril', (-9.2, y, mid + 1.7), 0.0)
    for at, yaw, pose, seat in (((-2.2, y, back + 1.3), math.pi, 'wave', None), ((-1.3, y, back + 1.4), math.pi - 0.3, 'phone', None), ((3.1, y, back + 1.5), 2.6, 'talk', None), ((3.9, y, back + 1.9), -0.6, 'listen', None), ((-7.9, y, mid + 2.05), math.pi, 'sit', 0.48), ((4.2, y, mid + 2.05), math.pi, 'sit', 0.48), ((8.2, y, back + 1.4), math.pi - 0.2, 'photo', None), ((0.5, y, mid), 0.2, 'idle', None)):
        s.spot(at, yaw, pose, seat)
    s.solid((half * 2, 0.4, front - back), (0, DECK - 0.4, mid), surface='wood')
    s.solid((12.6, DECK - 0.5, 5.7), (0, 0, -3.0), surface='stone')
    for x in (-9.5, 9.5):
        s.solid((4.4, DECK - 0.5, 5.4), (x, 0, mid), surface='wood')
    ang = math.atan2(DECK, 8.7)
    long = math.hypot(DECK, 8.7)
    s.solid((3.6, 0.3, long), (0, DECK / 2 - 0.25, front + 4.35), pitch=ang, surface='wood')
    s.point('spark', (11.4, y + 1.1, mid - 1.4))
    s.point('perch', (0, gable_y + 3.35, mid + 4.2))
    return s
