from lucas_halls import *


def ring_deck(c, y, r0, r1, thick=0.2, m=WOOD, n=20, posts=14, high=1.1, line=True, brackets=10, rail=True):
    c.lathe([(r0, y - thick), (r1, y - thick), (r1 + 0.05, y - thick / 2), (r1, y), (r0, y)], m, n)
    for q in range(brackets):
        with c.at(yaw=(q + 0.5) * TAU / brackets):
            bracket(c, 0, y - thick, r0, r1 - r0 - 0.15, (r1 - r0) * 1.1, 0.3, m)
    if rail:
        for q in range(posts):
            a = q * TAU / posts
            x, z = math.sin(a) * (r1 - 0.14), math.cos(a) * (r1 - 0.14)
            c.beam((x, y, z), (x, y + high, z), 0.15, 0.15, m, c=0.02, caps=(False, True))
        for h, t in ((high, 0.13), (high * 0.52, 0.08)):
            c.lathe([(r1 - 0.21, y + h - t / 2), (r1 - 0.07, y + h - t / 2), (r1 - 0.07, y + h + t / 2), (r1 - 0.21, y + h + t / 2)], m, n)
    if line:
        a = np.linspace(0, TAU, n + 1)
        ring = np.stack([np.sin(a) * (r1 + 0.06), np.full(n + 1, y - thick * 0.5), np.cos(a) * (r1 + 0.06)], 1)
        led(c, ring, 0.07, 0.06, unit(ring * (1, 0, 1)))


def hoop(c, y, r, h=0.3, out=0.14, m=IRON, n=20):
    c.lathe([(r - 0.12, y - h / 2), (r + out, y - h / 2), (r + out, y + h / 2), (r - 0.12, y + h / 2)], m, n)


def windmill(s, radius=5.0, stone=5.2, body=14.5, cap=6.2, glass='window_white'):
    c, top = s.c, stone + body
    with c.at(0, 0, -radius):
        swell = lambda v: radius * (1 + 0.12 * np.clip(1 - np.asarray(v, float) / stone, 0, 1) ** 2)
        fold = round_fold(swell, radius)
        full = TAU * radius
        masonry(c, 1.6, full - 1.6, 0, 3.7, STONE, (1.45, 0.85), 0.26, fold)
        masonry(c, 0, full, 3.7, stone, STONE, (1.6, 0.8), 0.24, fold)
        r0 = radius * 0.93
        taper = lambda v: lerp(r0, radius * 0.6, np.clip((np.asarray(v, float) - stone) / body, 0, 1) ** 0.85)
        planks(c, 0, TAU * r0, stone, top, WOOD, (0.7, 1.05), 0.08, 2.6, round_fold(taper, r0))
        for k in (0.33, 0.66, 0.97):
            y = stone + body * k
            hoop(c, y, float(taper(y)), 0.34, 0.12, WOOD if k > 0.9 else IRON)
        for a, k in ((0.0, 0.17), (-0.75, 0.42), (0.7, 0.5), (0.0, 0.62)):
            y = stone + body * k
            with c.at(yaw=a):
                window(c, 0, y, 1.15, 2.0, 'arch', 'window_warm' if k == 0.42 else glass, 0.2, 0.3, (1, 2), z=float(taper(y + 1)) + 0.05)
        for a in (-0.8, 0.85):
            with c.at(yaw=a):
                window(c, 0, 1.9, 0.95, 1.6, 'arch', glass, 0.24, 0.34, (1, 1), z=float(swell(2.6)) + 0.32)
        ring_deck(c, stone, radius * 0.9, radius + 1.9)
        r = float(taper(top)) + 1.25
        slope = swoop(r, cap, 1.4, 0.35, 8, 0.05)
        slope = Slope(slope.p + (0, top + 0.05 - slope.p[-1, 1]))
        cone_roof(c, slope, n=20)
        spike(c, (0, float(slope.p[0, 1]) - 0.4, 0), 2.6, 0.17, ball=0.24)
        axle = top + 1.3
        carved(c, (0, axle, 0.6), (0, axle, radius * 0.6 + 2.0), 0.7, 0.7, WOOD, (0, 1, 0), (False, False))
        for sx in (-1, 1):
            bent(c, (sx * 0.9, top - 0.5, radius * 0.6), (sx * 0.2, axle - 0.35, radius * 0.6 + 1.5), 0.26, 0.26, (0, -0.1, 0.2), WOOD, (1, 0, 0), 4)
    door(c, 0, 0, 2.1, 3.0, z=radius * 0.11)
    portal(c, 2.1, 3.0, radius * 0.11 + 0.1, panel=(1.7, 3.9))
    s.mover('velas', ['moinho_velas'], 'spin', (0, axle, -radius + radius * 0.6 + 2.15), axis='z', speed=0.26)
    s.drum(radius * 1.12, 20, (0, 0, -radius))
    return top + cap


def windmill_sails(hub, name='moinho_velas', reach=10.6):
    c = Clay(5)
    c.tube([(0, 0, -0.45), (0, 0, 0.45)], 0.62, WOOD, 10)
    for z in (-0.3, 0.3):
        c.tube([(0, 0, z - 0.07), (0, 0, z + 0.07)], 0.67, IRON, 10)
    c.stud((0, 0, 0.45), 0.4, IRON)
    for q in range(4):
        with c.at(0, 0, 0.12 * (-1) ** q, roll=q * math.pi / 2 + 0.3):
            c.beam((0, 0.2, 0), (0, reach, 0), 0.36, 0.3, WOOD, taper=0.5, step=5)
            for x in (0.62, 1.24, 1.86):
                bar(c, (x, 2.0, 0.02), (x, reach - 0.25, 0.02), 0.08, 0.1)
            for y in np.arange(2.0, reach, 1.05):
                bar(c, (-0.3, y, 0.05), (1.95, y, 0.05), 0.08, 0.1)
            us, vs = np.linspace(0.12, 1.84, 4), np.linspace(2.1, reach * 0.93, 9)
            uu, vv = np.meshgrid(us, vs)
            depth = -0.06 - 0.16 * np.sin((uu - 0.12) / 1.72 * math.pi) * (0.6 + 0.4 * np.sin(vv * 1.3))
            grid = np.stack([uu, vv, depth], 2)
            c.sheet(grid, 'cloth_white', (0, 0, 1))
            c.sheet(grid - (0, 0, 0.02), 'cloth_white', (0, 0, -1))
            led(c, [(1.98, 2.0, 0.08), (1.98, reach - 0.2, 0.08)], 0.08, 0.07)
    hub.proto(name, c)


def square_shaft(s, half, y0, y1, belts=3, glass='window_white', slit=(0.9, 2.6), thick=0.66, warm=0.15):
    c = s.c
    for q in range(4):
        with c.at(yaw=q * math.pi / 2):
            planks(c, -half + 0.1, half - 0.1, y0, y1, WOOD, (0.55, 0.85) if q != 2 else (1.5, 2.0), 0.08, 2.5, w=half - 0.12)
            if q == 2:
                continue
            levels = np.linspace(y0, y1, belts + 1)
            for n, (a, b) in enumerate(zip(levels, levels[1:])):
                carved(c, (-half - 0.45, a + 0.2, half + 0.08), (half + 0.45, a + 0.2, half + 0.08), 0.4, 0.42, WOOD, wall=True, size=0.9)
                for sx in (-1, 1):
                    bent(c, (sx * (half - 0.3), a + 0.4, half + 0.04), (sx * 0.75, b - 0.1, half + 0.04), 0.28, 0.26, (sx * 0.35, 0.2, 0), WOOD, n=5, wall=True, caps=(False, False))
                window(c, 0, a + (b - a) * 0.34, slit[0], min(slit[1], (b - a) * 0.52), 'point', 'window_warm' if s.rng.random() < warm else glass, 0.16, 0.24, (0, 2), z=half - 0.04, sill=False)
    for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        k = half - 0.05
        c.beam((sx * k, y0 - 0.2, sz * k), (sx * k, y1 + 0.2, sz * k), thick, thick, WOOD, c=0.09, caps=(False, False), step=2.4)


def clock_tower(s, half=3.7, base=6.0, shaft=13.5, stage=6.0, bell=4.4, roof=10.0, glass='window_white', dial=2.25):
    c = s.c
    with c.at(0, 0, -half):
        batter = lambda v: half + 0.15 + 1.0 * np.clip(1 - np.asarray(v, float) / base, 0, 1) ** 1.5
        for q in range(4):
            fold = side_fold(q, batter)
            k = half + 0.9
            if q == 0:
                masonry(c, -k, -1.65, 0, 4.2, STONE, (1.2, 0.8), 0.24, fold)
                masonry(c, 1.65, k, 0, 4.2, STONE, (1.2, 0.8), 0.24, fold)
                masonry(c, -k, k, 4.2, base, STONE, (1.3, 0.9), 0.24, fold)
            else:
                masonry(c, -k, k, 0, base, STONE, (1.6, 1.0), 0.24, fold)
        c.box((half * 2 + 1.0, 0.34, half * 2 + 1.0), (0, base - 0.12, 0), STONE, c=0.08)
        y1 = base + shaft
        square_shaft(s, half, base + 0.1, y1, 3, glass)
        h2 = half + 1.05
        y2 = y1 + stage
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for k in (-0.78, -0.26, 0.26, 0.78):
                    bracket(c, k * half, y1 + 0.35, half - 0.1, 1.15, 1.9, 0.36)
                planks(c, -h2 + 0.1, h2 - 0.1, y1 + 0.3, y2, WOOD, (0.55, 0.8) if q != 2 else (1.5, 2), 0.07, 2.4, w=h2 - 0.12)
                for y, t in ((y1 + 0.4, 0.5), (y2 - 0.1, 0.44)):
                    carved(c, (-h2 - 0.4, y, h2 + 0.05), (h2 + 0.4, y, h2 + 0.05), t, t, WOOD, wall=True)
                if q == 2:
                    continue
                y = (y1 + y2) / 2 + 0.15
                c.disc(dial, (0, y, h2 + 0.16), 'screen', 28)
                a = np.linspace(0, TAU, 25)
                ring = np.stack([np.cos(a), np.sin(a), np.zeros(25)], 1)
                c.rail(ring * (dial + 0.16) + (0, y, h2 + 0.2), 0.34, 0.34, WOOD, (0, 0, 1), 0.05, caps=(False, False), skip=(0, 6, 7))
                led(c, ring * (dial + 0.42) + (0, y, h2 + 0.24), 0.09, 0.09)
                for n in range(12):
                    b = n * TAU / 12
                    long = 0.44 if n % 3 == 0 else 0.24
                    with c.at(0, y, h2 + 0.19, roll=b):
                        bar(c, (0, dial - 0.14 - long, 0), (0, dial - 0.14, 0), 0.16 if n % 3 == 0 else 0.09, 0.04, IRON)
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            k = h2 - 0.08
            c.beam((sx * k, y1 + 0.2, sz * k), (sx * k, y2 + bell + 0.2, sz * k), 0.62, 0.62, WOOD, c=0.09, caps=(False, False), step=2.4)
        c.box((h2 * 2 + 0.5, 0.24, h2 * 2 + 0.5), (0, y2, 0), WOOD, c=0.05)
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for sx in (-1, 1):
                    bent(c, (sx * (h2 - 0.35), y2 + bell * 0.5, h2 - 0.1), (sx * 0.25, y2 + bell - 0.2, h2 - 0.1), 0.3, 0.3, (sx * 0.4, 0.5, 0), WOOD, n=6, caps=(False, False))
                for h in (0.62, 1.1):
                    c.beam((-h2, y2 + 0.24 + h, h2 - 0.1), (h2, y2 + 0.24 + h, h2 - 0.1), 0.13, 0.16, WOOD, c=0.02, caps=(False, False))
        c.beam((-h2, y2 + bell - 0.2, 0), (h2, y2 + bell - 0.2, 0), 0.4, 0.44, WOOD)
        slope = swoop(h2 + 1.5, roof, 1.55, 0.6, 9, 0.06)
        slope = Slope(slope.p + (0, y2 + bell + 0.1 - slope.p[-1, 1]))
        hip_roof(c, slope, 0, 0, row=0.92, wide=0.95)
        spike(c, (0, y2 + bell + roof - 0.9, 0), 3.4, 0.2, ball=0.3)
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            spike(c, (sx * (h2 + 1.2), y2 + bell + 0.45, sz * (h2 + 1.2)), 1.3, 0.1, ball=0.13)
    y = (y1 + y2) / 2 + 0.15
    for n, (sx, sz, yaw) in enumerate(((0, 1, 0), (1, 0, math.pi / 2), (-1, 0, -math.pi / 2))):
        at = (sx * (h2 + 0.24), y, -half + sz * (h2 + 0.24))
        s.mover(f'hora{n}', ['ponteiro_hora'], 'turn', at, yaw, axis='z', seconds=43200, clock=True)
        s.mover(f'minuto{n}', ['ponteiro_minuto'], 'turn', at, yaw, axis='z', seconds=3600, clock=True)
    s.mover('sino', ['sino'], 'swing', (0, y2 + bell - 0.42, -half), angle=0.32, period=3.4)
    door(c, 0, 0, 2.2, 3.3, z=0.72)
    portal(c, 2.2, 3.3, 0.84, panel=(1.75, 4.3))
    s.solid((half * 2 + 2, 16, half * 2 + 2), (0, 0, -half))
    return y2 + bell + roof


def clock_parts(hub):
    for name, reach, wide, z in (('ponteiro_hora', 1.3, 0.24, 0.05), ('ponteiro_minuto', 1.95, 0.16, 0.12)):
        c = Clay(3)
        c.rail([(0, -0.42, z), (0, 0.1, z), (0, reach * 0.68, z), (0, reach * 0.76, z), (0, reach, z)], [wide * 1.1, wide, wide * 0.7, wide * 1.7, 0.03], 0.05, IRON, (0, 0, 1), 0.01)
        c.disc(0.2, (0, 0, z + 0.05), IRON, 12)
        hub.proto(name, c, shadow=False)
    c = Clay(4)
    c.lathe([(0.02, 0.0), (0.3, -0.06), (0.52, -0.3), (0.62, -0.9), (0.82, -1.35), (1.02, -1.52), (0.96, -1.6), (0.7, -1.3), (0.5, -0.4)], 'metal_gold', 16)
    c.tube([(0, 0.2, 0), (0, -1.6, 0)], 0.06, IRON, 5)
    c.lathe([(0.001, -1.5), (0.17, -1.62), (0.17, -1.78), (0.001, -1.9)], IRON, 8)
    hub.proto('sino', c)


def storey(s, w, back, y0, y1, z, count=3, style='flat', glass='window_white', tall=1.9, wide=1.2, braces=True, warm=0.2, jetty=0.0, skip=()):
    c, half = s.c, w / 2
    planks(c, -half, half, y0, y1, WOOD, (0.42, 0.68), 0.07, 2.2, w=z)
    for sx in (-1, 1):
        with c.at(sx * half, 0, (z + back) / 2, yaw=sx * math.pi / 2):
            k = (z - back) / 2
            planks(c, -k, k, y0, y1, WOOD, (0.8, 1.2), 0.06, 2.8)
            c.beam((-k, y0 + 0.1, 0.1), (k, y0 + 0.1, 0.1), 0.3, 0.3, WOOD, wall=True, step=3, caps=(False, False))
            window(c, 0, y0 + (y1 - y0) * 0.3, wide, tall, style, glass, 0.16, 0.22, (1, 2), z=0.04)
        c.beam((sx * (half - 0.1), y0, z + 0.06), (sx * (half - 0.1), y1, z + 0.06), 0.52, 0.52, WOOD, c=0.07, caps=(False, False), step=2.4)
    carved(c, (-half - 0.55, y0 + 0.14, z + 0.14), (half + 0.55, y0 + 0.14, z + 0.14), 0.46, 0.5, WOOD)
    if jetty:
        n = max(3, int(w / 2.4))
        for q in range(n):
            bracket(c, lerp(-half + 0.35, half - 0.35, q / (n - 1)), y0, z - jetty, jetty + 0.05, jetty * 1.5, 0.32)
    for q in range(count):
        if q in skip:
            continue
        x = lerp(-half, half, (q + 0.5) / count)
        window(c, x, y0 + (y1 - y0) * 0.27, wide, tall, style, 'window_warm' if s.rng.random() < warm else glass, 0.17, 0.24, (1, 2), z=z + 0.05)
        if braces:
            k = w / count
            for sx in (-1, 1):
                if q == 0 and sx < 0 or q == count - 1 and sx > 0:
                    continue
                c.beam((x + sx * k / 2, y0 + 0.3, z + 0.08), (x + sx * k / 2, y1, z + 0.08), 0.3, 0.3, WOOD, wall=True, c=0.05, caps=(False, False), step=2.6)


def crane_house(s, w=9.5, d=10.0, base=3.6, floors=(4.6, 4.2, 3.8), rise=7.5, reach=8.5, glass='window_white'):
    c, half = s.c, w / 2
    stone_base(c, w, d, base, 0.45, (1.2, 0.75), gaps=[(-1.95, 1.95)])
    y, z = base - 0.05, 0.0
    planks(c, -1.95, 1.95, 2.9, base, WOOD, (0.5, 0.7), 0.05, 2)
    for q, tall in enumerate(floors):
        storey(s, w + q * 0.5, -d, y, y + tall, z, 3, ('arch', 'flat', 'point')[q], glass, tall * 0.48, 1.25, jetty=0.75 if q else 0)
        y += tall
        z += 0.75 if q < len(floors) - 1 else 0
    top, wide = y, w + (len(floors) - 1) * 0.5
    slope = swoop(wide / 2 + 1.2, rise, 1.35, 0.4)
    slope = Slope(slope.p + (0, top + 0.25 - float(np.interp(wide / 2, slope.p[:, 0], slope.p[:, 1]))))
    roof_y = lambda x: float(np.interp(abs(x), slope.p[:, 0], slope.p[:, 1]))
    planks(c, -wide / 2, wide / 2, top, lambda x: roof_y(x) - 0.12, WOOD, (0.45, 0.7), 0.07, 2.2, w=z)
    with c.at(0, 0, -d, yaw=math.pi):
        planks(c, -wide / 2, wide / 2, 0, lambda x: roof_y(x) - 0.12, WOOD, (1.4, 1.9), 0.05, 4)
    gable_roof(c, slope, -d, z, (0.6, 1.0), 1.2, 0.8, finial=2.0)
    window(c, 0, top + 0.5, 1.7, 1.7, 'round', glass, 0.28, 0.34, (1, 1), z=z + 0.05)
    root, tip = np.array((0, top + 2.6, z - 2.0)), np.array((0, top + 5.0, z + reach))
    for sx in (-0.55, 0.55):
        carved(c, root + (sx, 0, 0), tip + (sx * 0.5, 0, 0), 0.46, 0.62, WOOD, (0, 1, 0), (False, True), size=0.9)
        bent(c, (sx * 2.2, top - 0.6, z + 0.1), root + (tip - root) * 0.62 + (sx * 0.7, -0.3, 0), 0.34, 0.36, (0, -0.5, 0.5), WOOD, (1, 0, 0), 6)
    for k in (0.36, 0.56, 0.76, 0.94):
        p = root + (tip - root) * k
        c.beam(p + (-0.62, 0.1, 0), p + (0.62, 0.1, 0), 0.2, 0.26, WOOD, (0, 1, 0), step=4)
    wheel = tip + (0, 0.42, -0.5)
    with c.at(*wheel, yaw=math.pi / 2):
        a = np.linspace(0, TAU, 17)
        c.rail(np.stack([np.cos(a) * 0.62, np.sin(a) * 0.62, np.zeros(17)], 1), 0.16, 0.22, IRON, (0, 0, 1), 0.03, caps=(False, False))
        for q in range(4):
            with c.at(roll=q * math.pi / 4):
                bar(c, (-0.6, 0, 0), (0.6, 0, 0), 0.1, 0.1, IRON)
    a = np.linspace(0, 1, 9)
    c.tube(np.stack([np.zeros(9), lerp(wheel[1] + 0.6, top + 1.4, a) - 0.4 * np.sin(a * math.pi), lerp(wheel[2], z + 0.1, a)], 1), 0.05, 'rope', 5, caps=(False, False))
    led(c, np.stack([root + (tip - root) * 0.28 + (0, 0.36, 0), tip + (0, 0.3, 0.1)]), 0.09, 0.07, (0, 1, 0))
    door(c, 0, 0, 3.0, 2.9, False, z=0.16)
    s.mover('carga', ['carga'], 'swing', (0, float(wheel[1] - 0.6), float(wheel[2] + 0.62)), angle=0.05, period=5.2, axis='x')
    s.solid((w + 1.2, 16, d), (0, 0, -d / 2))
    return roof_y(0)


def crane_load(hub, drop=9.0):
    c = Clay(9)
    c.tube([(0, 0, 0), (0, -drop, 0)], 0.05, 'rope', 5, caps=(False, False))
    with c.at(0, -drop, 0):
        c.box((0.34, 0.6, 0.26), (0, -0.4, 0), IRON, c=0.05)
        a = np.linspace(-0.6, 3.9, 9)
        c.tube(np.stack([np.sin(a) * 0.22, -0.68 - np.cos(a) * -0.22 - 0.1, np.zeros(9)], 1), 0.06, IRON, 5)
        for sx in (-1, 1):
            for sz in (-1, 1):
                c.tube([(0, -0.85, 0), (sx * 1.15, -2.95, sz * 0.95)], 0.035, 'rope', 4, caps=(False, False))
        for z in (-0.72, 0, 0.72):
            c.box((2.7, 0.16, 0.5), (0, -3.1, z), PALE, c=0.03, along='x')
        for x in (-0.95, 0.95):
            c.box((0.22, 0.2, 2.1), (x, -3.3, 0), WOOD, c=0.03, along='z')
        crate(c, 1.15, (-0.62, -2.94, 0.15), 0.1)
        crate(c, 0.8, (0.62, -2.94, 0.35), -0.24)
        barrel(c, (0.55, -2.94, -0.5), 0.42, 1.05)
    hub.proto('carga', c, slice=0)


def crate(c, size, at, yaw=0.0, m=PALE):
    k = size / 2
    with c.at(*at, yaw):
        c.slab((size * 0.94, size * 0.94, size * 0.94), (0, size * 0.03, 0), m, skip=('bottom',))
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for y in (size * 0.09, size * 0.91):
                    bar(c, (-k, y, k), (k, y, k), size * 0.17, size * 0.08, WOOD)
                bar(c, (-k + size * 0.08, 0, k), (-k + size * 0.08, size, k), size * 0.16, size * 0.09, WOOD)
                bar(c, (-k + size * 0.16, size * 0.16, k - 0.01), (k - size * 0.02, size * 0.86, k - 0.01), size * 0.13, size * 0.05, WOOD)
        for x in (-k + size * 0.05, 0, k - size * 0.05):
            c.box((size * 0.15, size * 0.06, size), (x, size * 0.97, 0), WOOD, c=0.01, along='z')


def barrel(c, at, r=0.42, h=1.1, m=WOOD, lid=True):
    with c.at(*at):
        c.lathe([(r * 0.8, 0), (r * 0.95, h * 0.22), (r, h * 0.5), (r * 0.95, h * 0.78), (r * 0.8, h)], m, 14)
        c.lathe([(r * 0.8, h), (r * 0.74, h), (r * 0.72, h - 0.05), (0.01, h - 0.05)], PALE if lid else 'matte_black', 14)
        for y, k in ((0.1, 0.89), (0.3, 0.99), (0.7, 0.99), (0.9, 0.89)):
            c.lathe([(r * k - 0.01, h * y - 0.035), (r * k + 0.025, h * y - 0.03), (r * k + 0.025, h * y + 0.03), (r * k - 0.01, h * y + 0.035)], IRON, 14)
