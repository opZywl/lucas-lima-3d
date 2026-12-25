from lucas_things import *

SPAN = 6.25


def pylon(c, sx, top=11.4, plinth=3.4, roof_=3.4):
    with c.at(sx * SPAN, 0, 0):
        batter = lambda v: 1.3 + 0.32 * (1 - np.asarray(v, float) / plinth)
        for q in range(4):
            masonry(c, -1.6, 1.6, 0, plinth, STONE, (1.15, 0.8), 0.2, side_fold(q, batter), back=False, gap=0.0)
        c.box((3.0, 0.32, 3.0), (0, plinth - 0.06, 0), STONE, c=0.1)
        corners = ((-1, 1), (1, 1), (-1, -1), (1, -1))
        for ax, az in corners:
            c.beam((ax * 1.0, plinth + 0.2, az * 1.0), (ax * 0.8, top, az * 0.8), 0.64, 0.64, WOOD, c=0.1, caps=(False, False), step=2.7)
        taper = lambda v: np.interp(np.asarray(v, float), [plinth, top], [0.86, 0.7])
        for q in range(4):
            fold = side_fold(q, taper, taper)
            planks(c, -0.7, 0.7, plinth + 0.2, top, WOOD, (0.4, 0.55), 0.05, 2.7, fold)
            with c.at(yaw=q * math.pi / 2):
                window(c, 0, plinth + 3.0, 0.5, 2.0, 'point', 'window_white', 0.12, 0.16, (0, 2), z=0.84, sill=False)
        for y in (plinth + 0.7, plinth + 2.4):
            band(c, 0, y, 0, float(taper(y)) * 2 + 1.0, float(taper(y)) * 2 + 1.0, 0.24)
        slope = swoop(2.35, roof_, 1.45, 0.4, 7, 0.05)
        slope = Slope(slope.p + (0, top + 0.05 - slope.p[-1, 1]))
        hip_roof(c, slope, 0, 0, row=0.75, wide=0.8, plain=())
        spike(c, (0, top + roof_ - 0.55, 0), 1.9, 0.13, ball=0.17)
    return slope


def gate(hub, name, angle, words, seed, hint, radius=108.6):
    s = Site(hub, f'portao_{name}', angle, radius, seed)
    c = s.c
    slope = None
    for sx in (-1, 1):
        slope = pylon(c, sx)
        s.solid((3.4, 11, 3.4), (sx * SPAN, 0, 0))
    reach = SPAN + 3.0
    carved(c, (-reach, 7.45, 0), (reach, 7.45, 0), 1.0, 1.15, WOOD, step=2.2, cc=0.12)
    carved(c, (-SPAN - 2.2, 10.35, 0), (SPAN + 2.2, 10.35, 0), 0.8, 0.9, WOOD, step=2.4, cc=0.1)
    for sx in (-1, 1):
        for z in (-0.62, 0.62):
            bent(c, (sx * (SPAN - 1.2), 4.9, z), (sx * (SPAN - 3.1), 7.0, z), 0.42, 0.36, (sx * 0.35, 0.35, 0), WOOD, n=6, cc=0.07)
        for y in (7.45, 10.35):
            band(c, sx * (SPAN - 1.55), y - 0.62 if y < 8 else y - 0.5, 0, 0.42, 1.32 if y < 8 else 1.06, 1.24 if y < 8 else 1.0, studs=False)
    planks(c, -4.6, 4.6, 7.95, 9.98, WOOD, (0.6, 0.95), 0.04, 2.4, w=0.2)
    with c.at(yaw=math.pi):
        planks(c, -4.6, 4.6, 7.95, 9.98, WOOD, (0.6, 0.95), 0.04, 2.4, w=0.2)
    with c.at(0, 0, 0, yaw=math.pi / 2):
        ridge = swoop(1.95, 2.2, 1.3, 0.3, 6)
        ridge = Slope(ridge.p + (0, 10.85))
        gable_roof(c, ridge, -4.2, 4.2, (0.3, 0.3), 0.4, 0.7, row=0.8, wide=0.85, finial=0.01, board=0.36, ridge_w=0.36, n=7, crest=False, back_line=True)
    for z in (-1, 1):
        led(c, [(-SPAN + 1.7, 6.9, z * 0.52), (0, 6.9, z * 0.52), (SPAN - 1.7, 6.9, z * 0.52)], 0.09, 0.08, (0, -0.4, z))
    for sx in (-1, 1):
        emblem_side(c, (sx * 5.35, 12.9, 0.0), 2.9, sx)
    s.text(words, (0, 8.98, 0.27), size=1.5, width=8.6, glow=1.6)
    s.text('PLAZA||PRAÇA', (0, 8.98, -0.27), math.pi, size=1.5, width=8.6, glow=1.6)
    for sx in (-1, 1):
        s.mover(f'lampiao_{name}{sx}', ['lampiao'], 'swing', (sx * (reach - 0.55), 6.9, 0), angle=0.09, period=2.9 + sx * 0.23)
        s.lamp((sx * (reach - 0.55), 5.4, 0.4), 420)
        s.lamp((sx * 9.4, 0.3, 5.2), 5200, (sx * 5.2, 9.5, 0), 60)
        s.lamp((sx * 9.4, 0.3, -5.2), 3800, (sx * 5.2, 9.5, 0), 60)
        x, y, z = s.to(sx * (12.6 if name == 'leste' else 9.8), 0, 3.4 if name == 'leste' else 6.2)
        hub.place('braseiro', (x, y, z), s.yaw)
        hub.point('fire', (x, y + 1.42, z), 0, size=0.7)
        hub.lamp((x, y + 2.3, z), WARM, 700, 0.35)
    s.hint = slope
    hint(s, reach)
    return s


def emblem_side(c, at, height, sx):
    p = slim_brace(height, 5)
    path = np.stack([at[0] + sx * p[:, 0] * 0.6, at[1] + p[:, 1], np.full(len(p), at[2])], 1)
    c.rail(path, 0.3, 0.34, WOOD, (0, 0, 1), 0.06)


def lampiao(hub, name='lampiao'):
    c = Clay(31)
    c.tube([(0, 0.2, 0), (0, -0.75, 0)], 0.03, IRON, 4, caps=(False, False))
    paper_lantern(c, -1.55, 0.52, 0.78, ribs=5)
    c.lathe([(0.72, -0.82), (0.4, -0.62), (0.03, -0.5)], IRON, 9)
    c.lathe([(0.7, -0.84), (0.03, -0.8)], IRON, 9)
    c.tube([(0, -2.35, 0), (0, -2.75, 0)], 0.045, 'rope', 5)
    hub.proto(name, c, shadow=False, reach=260)


def snow_on(c, slope, share=0.72, lift=0.17):
    rng = c.rng
    length = slope.length
    for q in range(4):
        a = q * math.pi / 2
        cs, sn = round(math.cos(a)), round(math.sin(a))
        us = np.linspace(-1, 1, 9)
        ends = share * length * np.array([rng.uniform(0.82, 1.12) for _ in us])
        grid = []
        for k in np.linspace(0, 1, 6):
            row = []
            for u, e in zip(us, ends):
                v = max(0.02, e * k)
                p, y = slope.at(v)
                nx, ny = slope.normal(v)
                w = lift * (1 - 0.75 * k ** 5) + 0.05
                x, z = u * (float(p) + w * 0.5), float(p) + float(nx) * w
                row.append((x * cs + z * sn, float(y) + float(ny) * w, -x * sn + z * cs))
            grid.append(row)
        c.sheet(grid, 'snow_fresh', (sn, 0.6, cs))


def snow_ledge(c, a, b, y, w, h=0.34):
    n = max(4, int((b - a) / 0.8))
    xs = np.linspace(a, b, n)
    k = np.array([c.rng.uniform(0.75, 1.15) for _ in xs])
    k[0] = k[-1] = 0.45
    half = np.array([(0.5, -0.1), (0.46, 0.35), (0.25, 0.8), (0, 0.95), (-0.25, 0.8), (-0.46, 0.35), (-0.5, -0.1)])
    c.rail(np.stack([xs, np.full(n, y), np.zeros(n)], 1), w * (0.86 + 0.14 * k), h * k, 'snow_fresh', (0, 1, 0), profile=half * (1, 1))


def north(s, reach):
    c = s.c
    for sx in (-1, 1):
        with c.at(sx * SPAN, 0, 0):
            snow_on(c, s.hint)
            for q in range(4):
                with c.at(yaw=q * math.pi / 2):
                    with c.at(0, 0, 1.32):
                        snow_ledge(c, -1.45, 1.45, 3.62, 0.5, 0.3)
    snow_ledge(c, SPAN + 1.3, reach + 0.6, 8.0, 0.95, 0.36)
    snow_ledge(c, -reach - 0.6, -SPAN - 1.3, 8.0, 0.95, 0.36)
    with c.at(0, 0, 0):
        snow_ledge(c, -4.5, 4.5, 13.25, 1.5, 0.45)
    for q in range(34):
        x = c.rng.uniform(-reach, reach)
        if SPAN - 1.7 < abs(x) < SPAN + 1.7:
            continue
        long = c.rng.uniform(0.25, 0.95)
        with c.at(x, 6.95, c.rng.choice((-0.42, 0.42))):
            c.lathe([(0.075, 0), (0.05, -long * 0.45), (0.004, -long)], 'ice', 5)
    for x, z in ((-10.6, 2.5), (10.6, 2.5), (-11.8, -1.2), (11.8, -1.2)):
        px, _, pz = s.to(x, 0, z)
        s.hub.plant('fir_small', px, pz, scale=1.25 if z > 0 else 1.6, y=FLOOR - 0.05)


def shell(c, at, r, turn_=0.0, out=1):
    with c.at(*at, roll=turn_, yaw=0 if out > 0 else math.pi):
        a = np.linspace(-1.05, 1.05, 15)
        edge = np.stack([np.sin(a) * r * (1 + 0.05 * (np.arange(15) % 2)), np.cos(a) * r, np.where(np.arange(15) % 2, 0.1, 0.2) * r], 1)
        mid = np.stack([np.sin(a) * r * 0.55, np.cos(a) * r * 0.55, np.where(np.arange(15) % 2, 0.22, 0.3) * r], 1)
        low = np.stack([np.sin(a) * r * 0.12, np.cos(a) * r * 0.12 - 0.06 * r, np.full(15, 0.1 * r)], 1)
        c.sheet(np.stack([low, mid, edge]), 'matte_white', (0, 0, 1))
        c.box((r * 0.5, r * 0.18, r * 0.16), (0, -r * 0.1, 0.05 * r), 'matte_white', c=0.02)


def south(s, reach):
    c = s.c
    for sx in (-1, 1):
        for y0, y1, r in ((5.0, 5.9, 1.45), (9.2, 9.8, 1.28)):
            with c.at(sx * SPAN, 0, 0):
                k = 5 if y0 < 6 else 4
                for q in range(k):
                    y = lerp(y0, y1, q / (k - 1))
                    a = np.array([k_ * math.pi / 2 + e for k_ in range(4) for e in (0.62, 0.95)] + [TAU + 0.62])
                    ring = np.stack([np.sin(a) * r * 0.94, np.full(9, y), np.cos(a) * r * 0.94], 1)
                    trim(c, ring, 0.23, 0.2, 'rope', unit(ring * (1, 0, 1)))
        for z in (1, -1):
            shell(c, (sx * SPAN, 7.0, z * 1.16), 0.85, 0, z)
            shell(c, (sx * (SPAN - 0.0), 1.5, z * 1.72), 0.7, 0, z)
    for k in range(2):
        a, b = (-SPAN - 2.6 if k == 0 else SPAN + 0.6), (-SPAN - 0.6 if k == 0 else SPAN + 2.6)
        xs = np.linspace(a, b, 5)
        for x in xs:
            c.tube(catenary((x, 6.9, 0.1), (x + 0.2, 3.9 + 0.35 * math.sin(x * 3), 0.35), 0.1, 4), 0.018, 'rope', 3, caps=(False, False))
        for y in np.linspace(6.6, 4.2, 5):
            c.tube(catenary((a, y, 0.15), (b + 0.15, y, 0.2), 0.18, 5), 0.018, 'rope', 3, caps=(False, False))
        for x, y in ((a + 0.4, 5.1), (a + 1.3, 4.5), (b - 0.3, 5.6)):
            with c.at(x, y, 0.42):
                t = np.linspace(0, math.pi, 6)
                c.lathe(np.stack([np.sin(t) * 0.2 + 1e-4, -np.cos(t) * 0.2], 1), 'matte_white', 8)
    a = np.linspace(0, TAU, 17)
    for sx in (-1, 1):
        ring = np.stack([sx * (SPAN + 0.0) + np.cos(a) * 0.62, 4.5 + np.sin(a) * 0.62, np.full(17, 1.62)], 1)
        c.tube(ring, 0.16, 'matte_white', 7, caps=(False, False), out=(0, 0, 1))
        for q in range(4):
            b = q * math.pi / 2 + 0.4
            with c.at(sx * SPAN + math.cos(b) * 0.62, 4.5 + math.sin(b) * 0.62, 1.62, roll=b):
                c.box((0.36, 0.2, 0.36), (0, -0.1, 0), 'matte_black', c=0.05)
    for q, x in enumerate((-9.0, 9.2)):
        with c.at(x, 0, 1.0, yaw=0.3 * (1 if x < 0 else -1), pitch=-0.16):
            y = np.linspace(0.02, 3.0, 9)
            w = 0.34 * np.sin(np.clip(y / 3.0, 0.03, 0.985) * math.pi) ** 0.55
            grid = np.stack([np.stack([k * w, y, 0.05 - 0.1 * abs(k) * 0.4 + 0.02 * (y - 1.5) ** 2 * 0.3], 1) for k in (-1, -0.5, 0, 0.5, 1)])
            c.sheet(grid, 'planks_white', (0, 0, 1))
            c.sheet(grid - (0, 0, 0.07), 'matte_black', (0, 0, -1))


def west(s, reach):
    c = s.c
    for sx in (-1, 1):
        with c.at(sx * SPAN, 0, 0):
            for q in range(4):
                with c.at(yaw=q * math.pi / 2):
                    for k in range(3):
                        with c.at(c.rng.uniform(-1.3, 1.3), 0, 1.7, yaw=c.rng.uniform(0, 3)):
                            r = c.rng.uniform(0.3, 0.55)
                            t = np.linspace(0, 1.75, 5)
                            c.lathe(np.stack([np.cos(t) * r * c.rng.uniform(1.0, 1.3) + 1e-3, np.sin(t) * r * 0.9 - 0.05], 1), 'rock_moss', 7)
        for z in (-1, 1):
            peaks = [(sx * SPAN + dx, h) for dx, h in ((-1.5, 0.0), (-0.95, 0.75), (-0.62, 0.55), (0.0, 1.5), (0.42, 0.95), (0.78, 1.12), (1.5, 0.0))]
            pts = np.array([(x, 5.0 + h, z * 1.32) for x, h in peaks])
            c.face(pts if z > 0 else pts[::-1], 'matte_black', (0, 0, z), (1, 0, 0))
            led(c, pts[1:-1] + (0, 0.02, z * 0.03), 0.07, 0.05, (0, 0, z))
    with c.at(0, 0, 0):
        n = 90
        for q in range(n):
            x = lerp(-SPAN + 1.6, SPAN - 1.6, q / (n - 1))
            y = 10.02 - 0.5 * abs(math.sin(q / (n - 1) * math.pi * 3))
            for z in (-0.56, 0.56):
                a = c.rng.uniform(0, 3)
                d = np.array([math.cos(a) * 0.22, -c.rng.uniform(0.18, 0.4), math.sin(a) * 0.1])
                p = np.array([x, y, z])
                c.face([p + (0.07, 0.03, 0), p + d + (0.02, 0, 0), p + (-0.07, 0.03, 0)], 'hedge', (0, 0, z), d)
    for x, z in ((-10.9, 1.6), (10.9, 1.6), (-12.4, -2.0), (12.4, -2.0)):
        px, _, pz = s.to(x, 0, z)
        s.hub.plant('fir_small' if z > 0 else 'fir_c', px, pz, scale=1.15 if z > 0 else 0.9, y=FLOOR - 0.05)
    for x in (-9.2, 9.2, -11.6, 11.6):
        px, _, pz = s.to(x, 0, 3.6)
        s.hub.plant('fern', px, pz, scale=1.6, y=FLOOR - 0.02)


def east(s, reach):
    c = s.c
    c.box((2.6, 0.24, 2.6), (0, 13.05, 0), WOOD, c=0.06)
    for ax, az in ((-1, 1), (1, 1), (0, -1.1)):
        c.beam((ax * 0.85, 13.25, az * 0.8), (0, 15.2, 0), 0.17, 0.17, WOOD, c=0.03)
    with c.at(0, 15.45, 0, yaw=2.62, pitch=-0.5):
        c.tube([(0, 0, -1.7), (0, 0, -0.4), (0, 0, -0.35), (0, 0, 1.2), (0, 0, 1.25), (0, 0, 2.7)], [0.26, 0.26, 0.36, 0.36, 0.47, 0.47], 'metal_black', 14, caps=(True, True))
        for z, r in ((-1.75, 0.3), (-0.4, 0.4), (1.2, 0.52), (2.6, 0.54)):
            c.tube([(0, 0, z), (0, 0, z + 0.14)], r, 'metal_brushed', 14)
        c.disc(0.42, (0, 0, 2.77), 'screen', 14)
        c.tube([(0, 0.5, -0.9), (0, 0.5, 0.2)], 0.08, 'metal_brushed', 7)
    for z in (-1, 1):
        for sx in (-1, 1):
            with c.at(sx * SPAN, 5.9, z * 1.3, yaw=0 if z > 0 else math.pi):
                a = np.linspace(0, TAU, 17)
                c.rail(np.stack([np.cos(a) * 0.95, np.sin(a) * 0.95, np.zeros(17)], 1), 0.12, 0.12, 'metal_brushed', (0, 0, 1), 0.02, caps=(False, False), skip=(0, 7, 6))
                for q in range(8):
                    long = 0.86 if q % 2 == 0 else 0.5
                    with c.at(roll=q * math.pi / 4):
                        for side in (-1, 1):
                            p = [(0, 0, 0.12), (side * 0.13, 0.17, 0.02), (0, long, 0.03)]
                            c.face(p, LINE if side > 0 and q % 2 == 0 else 'metal_brushed', (0, 0, 1))


def gates(hub):
    lampiao(hub)
    out = []
    for name, angle, words, seed, hint in (('norte', 270, 'CHRISTMAS||NATAL', 41, north), ('sul', 90, 'BEACH||PRAIA', 43, south), ('oeste', 180, 'HIGHLANDS||SERRA', 47, west), ('leste', 0, 'LOOKOUT||MIRANTE', 53, east)):
        out.append(gate(hub, name, angle, words, seed, hint))
    return out
