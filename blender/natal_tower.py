from natal_houses import *


def square_ring(c, half, y, w, h, m=WOOD, over=0.4):
    for q in range(4):
        with c.at(yaw=q * math.pi / 2):
            carved(c, (-half - over, y, half + 0.06), (half + over, y, half + 0.06), w, h, m, size=0.9, step=4)


def snow_ledge(c, half, y, deep=0.5, h=0.22, back=False):
    for q in range(4):
        if q == 2 and not back:
            continue
        with c.at(yaw=q * math.pi / 2):
            loaf(c, [(t * half, y, half - deep * 0.3) for t in (-1.0, -0.35, 0.3, 1.0)], deep, h, slim=True)


def hands(v):
    for name, reach, wide, z in (('ponteiro_hora', 1.18, 0.26, 0.05), ('ponteiro_minuto', 1.78, 0.17, 0.11)):
        c = Clay(3)
        c.rail([(0, -0.4, -z), (0, 0.1, -z), (0, reach * 0.62, -z), (0, reach * 0.74, -z), (0, reach, -z)], [wide * 1.1, wide * 0.9, wide * 0.6, wide * 1.8, 0.03], 0.05, IRON, (0, 0, -1), profile=FLAT)
        c.disc(0.2, (0, 0, -z - 0.05), GOLD, 10, (0, 0, -1))
        v.proto(name, c, shadow=False, reach=150)
    c = Clay(4)
    c.lathe([(0.02, 0.0), (0.3, -0.06), (0.52, -0.3), (0.62, -0.9), (0.82, -1.35), (1.02, -1.52), (0.96, -1.6), (0.7, -1.3), (0.5, -0.4)], GOLD, 14)
    c.lathe([(0.64, -0.86), (0.7, -0.94), (0.66, -1.02)], GOLD, 14)
    c.tube([(0, 0.2, 0), (0, -1.6, 0)], 0.06, IRON, 5)
    c.lathe([(0.004, -1.5), (0.17, -1.62), (0.17, -1.78), (0.004, -1.9)], IRON, 7)
    v.proto('sino', c, reach=140)


def dial(c, half, y, r=2.02):
    a = np.linspace(0, TAU, 25)
    rings = np.stack([np.stack([np.cos(a) * r * k, y + np.sin(a) * r * k, np.full(25, half + 0.14 + 0.05 * (1 - k))], 1) for k in (1.0, 0.62, 0.24, 0.02)])
    c.sheet(rings, 'plaster_warm', (0, 0, 1))
    ring = np.stack([np.cos(a), np.sin(a), np.zeros(25)], 1)
    c.rail(ring * (r + 0.17) + (0, y, half + 0.24), 0.36, 0.42, WOOD, (0, 0, 1), profile=SOFT, caps=(False, False), skip=(5,))
    c.rail(ring * (r + 0.4) + (0, y, half + 0.2), 0.1, 0.3, PALE, (0, 0, 1), profile=FLAT, caps=(False, False), skip=(3,))
    for n in range(12):
        long = 0.46 if n % 3 == 0 else 0.26
        with c.at(0, y, half + 0.2, roll=n * TAU / 12):
            bar(c, (0, r - 0.12 - long, 0), (0, r - 0.12, 0), 0.17 if n % 3 == 0 else 0.1, 0.04, IRON)
    loaf(c, [(math.cos(b) * (r + 0.42), y + math.sin(b) * (r + 0.42) - 0.03, half + 0.27) for b in np.linspace(0.95, math.pi - 0.95, 6)], 0.4, 0.24)


def skirt_roof(c, inner, outer, y0, rise, seed=1, thick=0.34, brackets_=2):
    slope = Slope([(inner, y0 + rise), (lerp(inner, outer, 0.4), y0 + rise * 0.48), (lerp(inner, outer, 0.75), y0 + rise * 0.14), (outer, y0)])
    square_shingles(c, slope, bare=1)
    ring_blanket(c, slope, 0, 0, thick, 0.22, 28, 9.0, 3, seed, 0.12)
    for q in range(4):
        with c.at(yaw=q * math.pi / 2):
            for k in np.linspace(-0.8, 0.8, brackets_ + 1):
                bracket(c, k * inner, y0 + 0.05, inner - 0.05, outer - inner - 0.12, 1.2, 0.2)


def square_shingles(c, slope, bare=1, soffit=WOOD, lip=0.13, row=0.6, wide=0.8):
    length = slope.length
    for q in range(4):
        a = q * math.pi / 2
        cs, sn = round(math.cos(a)), round(math.sin(a))

        def fold(u, v, w, cs=cs, sn=sn):
            v = np.asarray(v, float)
            p, y = slope.at(v)
            nx, ny = slope.normal(v)
            x, z = np.asarray(u, float), p + nx * w
            return np.stack(np.broadcast_arrays(x * cs + z * sn, y + ny * w, -x * sn + z * cs), -1).astype(float)

        half = lambda v: float(slope.at(v)[0])
        shingles(c, fold, lambda v: -half(v), half, length, WOOD, row, wide, 0.12, tail=0.05, first=max(0, length - bare * row))
        vs = np.linspace(0, length, 4)
        c.sheet(np.stack([fold(np.linspace(-half(v), half(v), 4), v, -lip) for v in vs]), soffit, fold(0, length / 2, -1.0) - fold(0, length / 2, 0.0))
        e = np.linspace(-half(length), half(length), 4)
        c.sheet(np.stack([fold(e, length, 0.0), fold(e, length, -lip)]), soffit, (sn, 0, cs))


def tower(v, at, yaw):
    s = Site(v, 'torre', at, yaw, 91, y=LEVEL)
    c, half = s.c, 3.4
    base, shaft, stage, bell, lamp_, cap = 5.6, 8.6, 5.4, 3.4, 2.1, 6.4
    with c.at(0, 0, -half - 0.6):
        batter = lambda q: half + 0.1 + 1.05 * np.clip(1 - np.asarray(q, float) / base, 0, 1) ** 1.5
        k = half + 0.75
        for q in range(4):
            fold = side_fold(q, batter)
            if q == 0:
                masonry(c, -k, -1.5, 0, 3.6, STONE, (1.2, 0.8), 0.24, fold)
                masonry(c, 1.5, k, 0, 3.6, STONE, (1.2, 0.8), 0.24, fold)
                masonry(c, -k, k, 3.6, base, STONE, (1.3, 0.95), 0.24, fold)
            else:
                masonry(c, -k, k, 0, base, STONE, (1.7, 1.1), 0.24, fold)
            with c.at(yaw=q * math.pi / 2):
                loaf(c, [(t * (half + 0.55), base + 0.04, half + 0.22) for t in (-1, -0.4, 0.35, 1)], 0.66, 0.26)
                if q in (1, 3):
                    window(c, 0, 2.7, 0.9, 1.5, 'arch', z=half + 0.72, bars=(1, 2))
        y1 = base + shaft
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                planks(c, -half + 0.08, half - 0.08, base, y1, WOOD, (0.5, 0.78) if q != 2 else (1.3, 1.8), 0.07, 2.3, w=half - 0.1)
                for sx in (-1, 1):
                    bent(c, (sx * (half - 0.2), base + 0.4, half + 0.02), (sx * 0.5, base + shaft * 0.52, half + 0.02), 0.26, 0.24, (sx * 0.4, 0.2, 0), WOOD, n=5, wall=True, caps=(False, False), plain=True)
                    bent(c, (sx * (half - 0.2), base + shaft * 0.98, half + 0.02), (sx * 0.5, base + shaft * 0.56, half + 0.02), 0.26, 0.24, (sx * 0.4, -0.2, 0), WOOD, n=5, wall=True, caps=(False, False), plain=True)
                if q != 2:
                    window(c, 0, base + 1.1, 1.0, 2.0, 'point', z=half - 0.02, bars=(1, 2))
                    window(c, 0, base + shaft * 0.62, 1.0, 1.9, 'point', z=half - 0.02, bars=(1, 2))
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            c.rail([(sx * half, base - 0.2, sz * half), (sx * half * 0.99, base + shaft / 2, sz * half * 0.99), (sx * half, y1 + 0.2, sz * half)], 0.62, 0.62, WOOD, (0, 0, 1), 0.09, caps=(False, False))
        square_ring(c, half, base + 0.25, 0.4, 0.42)
        square_ring(c, half, base + shaft * 0.54, 0.34, 0.36, over=0.3)
        h2 = half + 0.85
        y2 = y1 + stage
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for t in (-0.8, -0.27, 0.27, 0.8):
                    bracket(c, t * half, y1 + 0.2, half - 0.1, 0.95, 1.6, 0.32)
                planks(c, -h2 + 0.08, h2 - 0.08, y1 + 0.1, y2, WOOD, (0.5, 0.75) if q != 2 else (1.3, 1.8), 0.06, 1.8, w=h2 - 0.1)
                dial(c, h2, (y1 + y2) / 2 + 0.1)
        square_ring(c, h2, y1 + 0.2, 0.44, 0.46)
        square_ring(c, h2, y2 - 0.1, 0.4, 0.42)
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            c.rail([(sx * h2, y1, sz * h2), (sx * h2, y2 + 0.2, sz * h2)], 0.54, 0.54, WOOD, (0, 0, 1), 0.08, caps=(False, False))
        skirt_roof(c, h2 - 0.75, h2 + 1.15, y2 + 0.02, 1.35, 5)
        h3 = h2 - 0.8
        y3 = y2 + 1.0
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            c.rail([(sx * h3, y2 + 0.4, sz * h3), (sx * h3 * 0.97, y3 + bell, sz * h3 * 0.97)], 0.5, 0.5, WOOD, (0, 0, 1), 0.08, caps=(False, False))
        c.box((h3 * 2 + 0.4, 0.22, h3 * 2 + 0.4), (0, y3, 0), WOOD, c=0.05)
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                for sx in (-1, 1):
                    bent(c, (sx * (h3 - 0.25), y3 + bell * 0.45, h3 - 0.08), (sx * 0.2, y3 + bell - 0.15, h3 - 0.08), 0.26, 0.28, (sx * 0.35, 0.45, 0), WOOD, n=6, caps=(False, False), plain=True)
                for h_ in (0.55, 0.95):
                    bar(c, (-h3, y3 + 0.2 + h_, h3 - 0.08), (h3, y3 + 0.2 + h_, h3 - 0.08), 0.12, 0.14, WOOD)
                loaf(c, [(-h3 + 0.3, y3 + 1.2, h3 - 0.08), (0, y3 + 1.2, h3 - 0.08), (h3 - 0.3, y3 + 1.2, h3 - 0.08)], 0.26, 0.15, slim=True)
        c.beam((-h3, y3 + bell - 0.25, 0), (h3, y3 + bell - 0.25, 0), 0.36, 0.4, WOOD)
        y4 = y3 + bell
        skirt_roof(c, h3 - 0.95, h3 + 0.95, y4 + 0.02, 1.2, 8, 0.3)
        h4 = h3 - 0.95
        y5 = y4 + 0.75
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                c.face([(-h4 + 0.1, y5, h4 - 0.12), (h4 - 0.1, y5, h4 - 0.12), (h4 - 0.1, y5 + lamp_, h4 - 0.12), (-h4 + 0.1, y5 + lamp_, h4 - 0.12)], GLOW, (0, 0, 1))
                for t in (-0.34, 0.34):
                    bar(c, (t * h4, y5, h4 - 0.06), (t * h4, y5 + lamp_, h4 - 0.06), 0.08, 0.1, WOOD)
                for t in (0.33, 0.66):
                    bar(c, (-h4, y5 + lamp_ * t, h4 - 0.07), (h4, y5 + lamp_ * t, h4 - 0.07), 0.07, 0.09, WOOD)
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            bar(c, (sx * h4, y4 + 0.4, sz * h4), (sx * h4, y5 + lamp_ + 0.1, sz * h4), 0.36, 0.36, WOOD, (0, 0, sz))
            bar(c, (sx * h4, y4 + 0.4, sz * h4), (sx * h4, y5 + lamp_ + 0.1, sz * h4), 0.36, 0.36, WOOD, (0, 0, -sz))
        square_ring(c, h4, y5 + lamp_, 0.26, 0.28, over=0.24)
        top = y5 + lamp_ + 0.1
        slope = swoop(h4 + 1.15, cap, 1.6, 0.45, 9, 0.05)
        slope = Slope(slope.p + (0, top - slope.p[-1, 1]))
        square_shingles(c, slope, bare=1)
        ring_blanket(c, slope, 0, 0, 0.36, 0.24, 28, 7.0, 6, 12, 0.35)
        finial(c, (0, float(slope.p[0, 1]) - 0.35, 0), 2.6, GOLD, 0.15)
        for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
            r, yy = (float(t) for t in slope.at(slope.length))
            with c.at(sx * r, yy, sz * r, yaw=math.atan2(sx, sz) - math.pi / 2):
                curl(c, (0.05, 0.1, 0), 0.75, 1, WOOD, 0.18, 0.16, WAVE, profile=FLAT)
        door(c, 0, 0, 1.9, 3.0, z=half + 0.62, leaf=2)
        portal(c, 1.9, 3.0, half + 0.72, thick=0.52)
        for sx in (-1, 1):
            c.box((0.9, 0.5, 0.9), (sx * 2.4, 0, half + 1.65), STONE, c=0.07)
        for ax, az in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            bank(c, [(ax * t, 0, az * (half + 1.25)) for t in np.linspace(1.9, half + 1.3, 4)], 1.3, 0.5, seed=ax + az * 3 + 9, bias=0.0)
    y = (y1 + y2) / 2 + 0.1
    for n, (sx, sz, turn_) in enumerate(((0, 1, 0), (1, 0, math.pi / 2), (0, -1, math.pi), (-1, 0, -math.pi / 2))):
        at_ = (sx * (h2 + 0.27), y, -half - 0.6 + sz * (h2 + 0.27))
        s.mover(f'hora{n}', ['ponteiro_hora'], 'turn', at_, turn_ + math.pi, axis='z', seconds=43200, clock=True)
        s.mover(f'minuto{n}', ['ponteiro_minuto'], 'turn', at_, turn_ + math.pi, axis='z', seconds=3600, clock=True)
        s.lamp((sx * (h2 + 1.5), y - 2.6, -half - 0.6 + sz * (h2 + 1.5)), 90, size=0.3, aim=(sx * h2, y + 0.6, -half - 0.6 + sz * h2), angle=110)
    s.mover('sino', ['sino'], 'swing', (0, y3 + bell - 0.45, -half - 0.6), angle=0.3, period=3.4)
    s.lamp((0, y3 + 1.5, -half - 0.6), 160, size=0.4)
    s.lamp((0, y5 + 1.0, -half - 0.6 + h4 + 1.4), 60)
    s.lamp((0, 2.6, 1.6), 70)
    s.lamp((0, 3.7, 0.95), 30)
    s.solid((half * 2 + 2.0, 14, half * 2 + 2.0), (0, 0, -half - 0.6), surface='stone')
    s.point('sound', (0, y3, 0), kind='wind', radius=12)
    s.point('perch', (h3 + 0.7, y4 + 0.62, -half - 0.6 + h3 + 0.7))
    s.point('animal', (0, y4 + 1.14, -half - 0.6 + h3 - 0.1), kind='owl', pose='perch', radius=0)
    print('torre', round(float(slope.p[0, 1]), 1), flush=True)
    return s
