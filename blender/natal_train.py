from natal_rail import *

PLAIN = {'planks_weathered': 'planks_dark', 'cloth_red': 'paint_red', 'bulb_red': 'bulb_warm', 'bark': 'metal_black', 'paint_blue': 'paint_red', 'paint_green': 'hedge', 'paint_yellow': 'metal_gold', 'metal_brushed': 'metal_black'}


def wheel(c, x, y, z, r, side, spokes=6, m='paint_red'):
    with c.at(x, y, z, yaw=side * math.pi / 2, pitch=0.0):
        with c.at(pitch=math.pi / 2):
            c.lathe([(r * 0.8, -0.03), (r * 0.82, 0.07), (r, 0.07), (r * 1.0, -0.05), (r * 1.09, -0.06), (r * 1.09, -0.1)], 'metal_brushed', 14)
            c.lathe([(r * 0.26, 0.02), (r * 0.24, 0.13), (0.01, 0.15)], 'metal_black', 7)
        for q in range(spokes):
            a = q * TAU / spokes
            bar(c, (math.cos(a) * r * 0.15, math.sin(a) * r * 0.15, 0.04), (math.cos(a) * r * 0.84, math.sin(a) * r * 0.84, 0.04), r * 0.2, 0.07, m)


def bogie(c, z, r=0.42, gap=0.62):
    for sx in (-1, 1):
        for dz in (-gap, gap):
            wheel(c, sx * 0.76, r, z + dz, r, sx, 5, 'metal_black')
        bar(c, (sx * 0.92, r + 0.05, z - gap - 0.3), (sx * 0.92, r + 0.05, z + gap + 0.3), 0.2, 0.12, 'metal_black', (sx, 0, 0))


def barrel_snow(c, half, rise, y, z0, z1, thick=0.24, seed=1, bare=0.0, n=9):
    wob = Wobble(seed)
    a = np.linspace(-1, 1, n)
    zs = np.r_[z0 - 0.04, z0 - 0.06, np.linspace(z0 + 0.15, z1 - 0.15, 6), z1 + 0.06, z1 + 0.04]
    kz = np.r_[0.0, 0.62, np.ones(6), 0.62, 0.0]
    ka = np.r_[0.0, 0.78, np.ones(n - 4), 0.78, 0.0]
    grid = []
    for z, k in zip(zs, kz):
        x = a * (half - bare) * 1.02
        base = y + rise * (1 - (a * (1 - bare / half)) ** 2)
        lift = thick * k * ka * (1 + 0.24 * wob(x * 1.4, z * 0.9))
        grid.append(np.stack([x, base + lift - 0.01, np.full(n, z)], 1))
    c.sheet(np.array(grid), SNOW, upward)


def barrel_roof(c, half, rise, y, z0, z1, m='matte_black', trim_='paint_white', thick=0.24, seed=1):
    a = np.linspace(-1, 1, 9)
    arc_ = lambda k, z, dy=0.0: np.stack([a * half * k, y + rise * (1 - a * a) + dy, np.full(9, z)], 1)
    c.sheet(np.stack([arc_(1.0, z) for z in (z0, (z0 + z1) / 2, z1)]), m, (0, 1, 0))
    c.sheet(np.stack([arc_(1.0, z, -0.07) for z in (z0, z1)]), m, (0, -1, 0))
    for z, s in ((z0, -1), (z1, 1)):
        path = np.vstack([[(-half - 0.16, y + 0.12, z)], arc_(1.0, z, -0.02), [(half + 0.16, y + 0.12, z)]])
        c.rail(path, 0.17, 0.12, trim_, (0, 0, s), profile=FLAT, caps=(False, False))
    for sx in (-1, 1):
        c.rail([(sx * half, y - 0.02, z0), (sx * half, y - 0.02, z1)], 0.1, 0.12, trim_, (sx, 0, 0), profile=FLAT, caps=(False, False))
    barrel_snow(c, half, rise, y, z0 + 0.02, z1 - 0.02, thick, seed)


def headlamp(c, x, y, z, r=0.26):
    with c.at(x, y, z, pitch=-math.pi / 2):
        c.lathe([(0.02, -r * 1.1), (r * 0.7, -r * 0.8), (r, -r * 0.1), (r * 1.12, r * 0.1), (r * 0.94, r * 0.12)], GOLD, 10)
        c.lathe([(r * 0.94, r * 0.06), (r * 0.6, r * 0.26), (0.01, r * 0.34)], BULB, 10)


def engine(v):
    c = Clay(701)
    black, brass, red = 'metal_black', GOLD, 'paint_red'
    for z in (-0.35, 1.05):
        for sx in (-1, 1):
            wheel(c, sx * 0.78, 0.66, z, 0.66, sx, 8, red)
    for z in (-2.45, -1.55):
        for sx in (-1, 1):
            wheel(c, sx * 0.76, 0.42, z, 0.42, sx, 5, red)
    for sx in (-1, 1):
        wheel(c, sx * 0.76, 0.42, 2.75, 0.42, sx, 5, red)
        c.box((0.09, 0.13, 1.7), (sx * 0.98, 0.56, 0.35), 'metal_brushed', c=0.03, along='z')
        c.box((0.34, 0.42, 0.9), (sx * 0.92, 0.5, -1.95), black, c=0.05, along='z')
        c.box((0.08, 0.08, 1.7), (sx * 0.98, 0.68, -0.85), 'metal_brushed', c=0.02, along='z')
        c.box((0.5, 0.11, 4.4), (sx * 0.98, 1.16, -0.85), PALE, c=0.03, along='z')
        c.rail([(sx * 1.24, 1.21, -3.0), (sx * 1.24, 1.21, 1.3)], 0.12, 0.1, brass, (sx, 0, 0), profile=FLAT)
        loaf(c, [(sx * 1.02, 1.26, -2.7), (sx * 1.0, 1.26, -1.6), (sx * 1.03, 1.26, -0.5)], 0.3, 0.1, slim=True)
    c.box((1.3, 0.34, 6.6), (0, 0.82, 0.1), black, c=0.05, along='z')
    ring = [(0.0, -3.05), (0.5, -3.05), (0.74, -3.0), (0.86, -2.86), (0.86, -2.2)]
    with c.at(0, 1.98, 0, pitch=math.pi / 2):
        c.lathe([(r, -z) for r, z in ring[1:]][::-1], black, 16)
        c.lathe([(0.84, -1.5), (0.84, 2.2)][::1], WOOD, 16)
        for z in (-2.2, -1.2, -0.2, 0.8):
            c.lathe([(0.84, -z - 0.07), (0.9, -z - 0.05), (0.9, -z + 0.05), (0.84, -z + 0.07)], brass, 16)
    c.disc(0.56, (0, 1.98, -3.06), black, 16, (0, 0, -1))
    with c.at(0, 1.98, -3.07, yaw=math.pi):
        wreath(c, (0, 0, 0.0), 0.44, n=12)
        for q in range(8):
            a = q * TAU / 8
            c.stud((math.cos(a) * 0.66, math.sin(a) * 0.66, -0.02), 0.045, brass)
    c.lathe_at((0, 2.72, -2.5), [(0.36, 0.0), (0.22, 0.12), (0.2, 0.62), (0.44, 1.0), (0.56, 1.12), (0.58, 1.24), (0.44, 1.3), (0.36, 1.22), (0.3, 0.9)], black, 14)
    c.lathe_at((0, 2.72, -2.5), [(0.58, 1.1), (0.63, 1.15), (0.6, 1.24)], brass, 14)
    c.lathe_at((0, 2.72, -1.25), [(0.36, 0.0), (0.3, 0.12), (0.3, 0.42), (0.2, 0.6), (0.01, 0.66)], brass, 12)
    for sx in (-1, 1):
        c.tube([(sx * 0.2, 2.76, -0.3), (sx * 0.2, 3.3, -0.3), (0, 3.42, -0.3)], 0.035, black, 5)
    c.lathe_at((0, 2.96, -0.3), [(0.2, 0.0), (0.16, 0.1), (0.11, 0.28), (0.02, 0.38)], brass, 10)
    headlamp(c, 0, 3.02, -3.02, 0.29)
    for sx in (-1, 1):
        headlamp(c, sx * 0.78, 1.22, -3.42, 0.15)
    horn(c, (-1.35, 0.98, -3.32), (1.35, 0.98, -3.32), 0.34, 0.24, 'paint_red', (0, 0, 1), 0.12)
    for sx in (-1, 1):
        g = np.array([[(sx * x, y, z) for x, y, z in ((0.0, 0.9, -3.45), (0.62, 0.9, -3.4), (1.25, 0.9, -3.2))], [(sx * x, y, z) for x, y, z in ((0.0, 0.5, -3.75), (0.7, 0.5, -3.55), (1.35, 0.5, -3.2))], [(sx * x, y, z) for x, y, z in ((0.0, 0.1, -4.25), (0.8, 0.1, -3.8), (1.5, 0.1, -3.25))]])
        c.sheet(g, WOOD, (0, 0.4, -1))
        c.sheet(g + (0, 0, 0.07), WOOD, (0, -0.4, 1))
        c.rail(g[2] + (0, 0.02, 0), 0.1, 0.08, 'metal_brushed', (0, 0, -1), profile=FLAT)
        for q in range(3):
            p, r = g[0][q] - (0, 0.02, 0.02), g[2][q] + (0, 0.06, -0.02)
            c.rail([p, g[1][q] - (0, 0, 0.03), r], 0.08, 0.07, black, (0, 0.4, -1), profile=FLAT, caps=(False, False), skip=(3,))
    z0, z1, w = 1.45, 3.45, 1.16
    for sx in (-1, 1):
        with c.at(sx * w, 0, (z0 + z1) / 2, yaw=sx * math.pi / 2):
            planks(c, -1.0, 1.0, 0.75, 1.9, 'matte_black', (0.4, 0.6), 0.02, 2, w=0.0)
            ribbon(c, [(-0.86, 0.95, 0.045), (0.86, 0.95, 0.045), (0.86, 1.74, 0.045), (-0.86, 1.74, 0.045), (-0.86, 0.95, 0.045)], 0.05, 0.02, 'paint_white')
            for px in (-0.92, 0.0, 0.92):
                bar(c, (px, 1.86, 0.0), (px, 3.1, 0.0), 0.15, 0.13, WOOD)
            for px in (-0.46, 0.46):
                c.face([(px - 0.4, 1.94, -0.03), (px + 0.4, 1.94, -0.03), (px + 0.4, 2.96, -0.03), (px - 0.4, 2.96, -0.03)], GLOW, (0, 0, 1))
            bar(c, (-1.02, 1.9, 0.02), (1.02, 1.9, 0.02), 0.12, 0.14, 'paint_white')
    for z, s in ((z0, -1), (z1, 1)):
        with c.at(0, 0, z, yaw=0 if s > 0 else math.pi):
            planks(c, -w, w, 0.75, 1.95, 'matte_black', (0.4, 0.6), 0.02, 2)
            for px in (-0.75, 0.75):
                c.face([(px - 0.3, 1.98, -0.02), (px + 0.3, 1.98, -0.02), (px + 0.3, 2.9, -0.02), (px - 0.3, 2.9, -0.02)], GLOW, (0, 0, 1))
            for px in (-1.1, 0.4, -0.4, 1.1):
                bar(c, (px, 1.9, 0.0), (px, 3.1, 0.0), 0.16, 0.12, WOOD)
            bar(c, (-w, 3.02, 0.0), (w, 3.02, 0.0), 0.2, 0.12, WOOD)
    barrel_roof(c, 1.42, 0.52, 3.08, z0 - 0.42, z1 + 0.5, seed=3)
    for q in range(9):
        gem(c, (-1.42, 2.98, z0 - 0.3 + q * 0.35), 0.05)
        gem(c, (1.42, 2.98, z0 - 0.3 + q * 0.35), 0.05)
    v.proto('maria', c.swap(PLAIN), reach=420)


def tender(v):
    c = Clay(702)
    bogie(c, 0.0, 0.42, 0.78)
    c.box((2.0, 0.2, 3.3), (0, 0.86, 0), WOOD, c=0.04, along='z')
    for q in range(4):
        reach, wide = (1.6, 1.08) if q % 2 == 0 else (1.08, 1.6)
        with c.at(yaw=q * math.pi / 2):
            planks(c, -wide, wide, 1.04, 1.95, 'matte_black', (0.4, 0.6), 0.02, 2, w=reach)
            ribbon(c, [(-wide + 0.14, 1.2, reach + 0.045), (wide - 0.14, 1.2, reach + 0.045), (wide - 0.14, 1.8, reach + 0.045), (-wide + 0.14, 1.8, reach + 0.045), (-wide + 0.14, 1.2, reach + 0.045)], 0.05, 0.02, 'paint_white')
            bar(c, (-wide - 0.04, 1.97, reach), (wide + 0.04, 1.97, reach), 0.12, 0.16, WOOD)
    rng = random.Random(5)
    for row in range(3):
        for q in range(5 - row):
            x = (q - (4 - row) / 2) * 0.4
            r = rng.uniform(0.17, 0.21)
            z = rng.uniform(-0.05, 0.05)
            c.rail([(x, 1.95 + row * 0.33, -1.4 + z), (x, 1.95 + row * 0.33, 1.4 + z)], r * 2, r * 2, 'bark', (0, 1, 0), profile=circle(0.5, 6, rng.random()), cap_m='wood_plain')
    loaf(c, [(0, 2.74, -1.3), (0.05, 2.78, 0), (0, 2.74, 1.3)], 0.95, 0.24)
    v.proto('tender', c.swap(PLAIN), reach=380)


def coach(v, name, body, band_, frame_, seed, lights=True, sign=None):
    c = Clay(seed)
    half, long = 1.15, 5.6
    for z in (-1.9, 1.9):
        bogie(c, z)
    c.box((2.1, 0.22, long + 1.1), (0, 0.84, 0), WOOD, c=0.05, along='z')
    for sx in (-1, 1):
        with c.at(sx * half, 0, 0, yaw=sx * math.pi / 2):
            planks(c, -long / 2, long / 2, 1.02, 1.72, band_, (0.3, 0.45), 0.02, 3)
            planks(c, -long / 2, long / 2, 1.7, 3.02, body, (0.3, 0.45), 0.02, 3)
            for y, h in ((1.06, 0.12), (1.72, 0.12), (2.98, 0.16)):
                bar(c, (-long / 2 - 0.02, y, 0.03), (long / 2 + 0.02, y, 0.03), h, 0.12, frame_)
            for q in range(4):
                x = lerp(-long / 2, long / 2, (q + 0.5) / 4)
                window(c, x, 1.86, 0.86, 0.94, 'arch' if name == 'vagao_b' else 'flat', z=0.03, bars=(1, 1), frame_=0.1, deep=0.12, m=frame_, sill=False, snow=False)
            if lights:
                n = 4
                for q in range(n):
                    a, b = lerp(-long / 2, long / 2, q / n), lerp(-long / 2, long / 2, (q + 1) / n)
                    p = catenary((a, 2.98, 0.14), (b, 2.98, 0.14), 0.2, 5)
                    sprig(c, p, 0.07, step=0.3)
                    for i in (1, 2, 3):
                        gem(c, p[i] + (0, -0.05, 0.09), 0.05)
    for z, s in ((-long / 2, -1), (long / 2, 1)):
        with c.at(0, 0, z, yaw=0 if s > 0 else math.pi):
            planks(c, -half, half, 1.02, 3.3, body, (0.3, 0.45), 0.02, 3)
            window(c, 0, 1.06, 0.74, 1.75, 'flat', z=0.03, bars=(1, 2), frame_=0.1, deep=0.1, m=frame_, sill=False, snow=False)
            for sx in (-1, 1):
                bar(c, (sx * 1.0, 0.95, 0.5), (sx * 1.0, 1.9, 0.5), 0.07, 0.07, 'metal_black')
                bar(c, (sx * 0.45, 0.95, 0.5), (sx * 0.45, 1.9, 0.5), 0.07, 0.07, 'metal_black')
                bar(c, (sx * 0.42, 1.88, 0.5), (sx * 1.03, 1.88, 0.5), 0.07, 0.08, GOLD)
    barrel_roof(c, 1.36, 0.5, 3.06, -long / 2 - 0.62, long / 2 + 0.62, seed=seed, trim_=frame_)
    v.proto(name, c.swap(PLAIN), reach=400)


def freight(v):
    c = Clay(705)
    long = 5.6
    for z in (-1.9, 1.9):
        bogie(c, z)
    c.box((2.2, 0.22, long + 0.6), (0, 0.84, 0), WOOD, c=0.05, along='z')
    for sx in (-1, 1):
        with c.at(sx * 1.12, 0, 0, yaw=sx * math.pi / 2):
            planks(c, -long / 2, long / 2, 1.04, 1.72, 'planks_red', (0.3, 0.34), 0.03, 3)
            for q in range(5):
                x = lerp(-long / 2 + 0.05, long / 2 - 0.05, q / 4)
                bar(c, (x, 0.95, 0.06), (x, 1.84, 0.06), 0.16, 0.13, 'paint_white')
            loaf(c, [(x, 1.72, -0.02) for x in np.linspace(-long / 2, long / 2, 4)], 0.2, 0.1, slim=True)
    for z, s in ((-long / 2, -1), (long / 2, 1)):
        with c.at(0, 0, z, yaw=0 if s > 0 else math.pi):
            planks(c, -1.12, 1.12, 1.04, 1.72, 'planks_red', (0.3, 0.34), 0.03, 3)
            bar(c, (-1.12, 1.74, 0), (1.12, 1.74, 0), 0.12, 0.14, 'paint_white')
    rng = random.Random(3)
    spots = [(-0.5, 1.02, -2.1, 0.95, 'paint_blue', 'paint_white'), (0.5, 1.02, -1.95, 0.85, 'paint_white', 'cloth_red'), (-0.45, 1.02, -1.05, 0.9, 'paint_green', GOLD), (0.55, 1.02, -0.95, 1.05, 'paint_red', 'paint_white'), (-0.05, 1.95, -1.6, 0.7, 'paint_yellow', 'cloth_red'), (0.52, 1.02, 0.15, 0.8, 'matte_black', GOLD), (-0.5, 1.02, 0.1, 1.0, 'paint_red', GOLD)]
    for x, y, z, size, paper, tape in spots:
        with c.at(x, y, z, yaw=rng.uniform(-0.25, 0.25)):
            c.box((size, size, size), (0, 0, 0), paper, c=0.03)
            c.sheet(np.array([[(-size * 0.09, size + 0.015, z_) for z_ in (-size / 2, size / 2)], [(size * 0.09, size + 0.015, z_) for z_ in (-size / 2, size / 2)]]), tape, (0, 1, 0))
            c.sheet(np.array([[(x_, size + 0.018, -size * 0.09) for x_ in (-size / 2, size / 2)], [(x_, size + 0.018, size * 0.09) for x_ in (-size / 2, size / 2)]]), tape, (0, 1, 0))
            for sx in (-1, 1):
                c.sheet(np.array([[(sx * (size / 2 + 0.012), y_, -size * 0.09) for y_ in (0, size)], [(sx * (size / 2 + 0.012), y_, size * 0.09) for y_ in (0, size)]]), tape, (sx, 0, 0))
            with c.at(0, size + 0.02, 0, pitch=-math.pi / 2):
                tie(c, (0, 0, 0), size * 0.62, tape, tails=False)
    with c.at(0, 1.05, 1.75):
        c.lathe([(0.5, -0.05), (0.58, 0.5), (0.5, 0.56), (0.42, 0.5)], WOOD, 9)
        c.lathe([(0.13, 0.4), (0.1, 1.2)], 'bark', 6)
        for k, (r, y, h) in enumerate(((1.0, 0.75, 0.95), (0.78, 1.35, 0.85), (0.5, 1.9, 0.85))):
            n = 9
            a = np.linspace(0, TAU, n, endpoint=False) + k * 0.4
            jag = np.where(np.arange(n) % 2 == 0, 1.0, 0.72)
            rings = [np.stack([np.cos(a) * r * jag, y - 0.12 * jag, np.sin(a) * r * jag], 1), np.stack([np.cos(a) * r * 0.5, np.full(n, y + h * 0.42), np.sin(a) * r * 0.5], 1), np.stack([np.cos(a) * 0.04, np.full(n, y + h), np.sin(a) * 0.04], 1)]
            c.loft(np.array(rings), GREEN, True, (False, False), facing=rings[0][0] - rings[0].mean(0))
            for q in range(0, n, 2):
                gem(c, (math.cos(a[q]) * r, y - 0.14, math.sin(a[q]) * r), 0.06, (BULB, 'bulb_red')[q % 4 // 2])
        shape = [(math.sin(q * TAU / 10) * (0.24 if q % 2 == 0 else 0.1), 2.86 + math.cos(q * TAU / 10) * (0.24 if q % 2 == 0 else 0.1)) for q in range(10)]
        for s in (-1, 1):
            c.face([(x, y, s * 0.03) for x, y in shape], BULB, (0, 0, s))
    v.proto('vagao_c', c.swap(PLAIN), reach=400)


def train(v):
    engine(v)
    tender(v)
    coach(v, 'vagao_a', 'planks_brown', 'matte_black', 'paint_white', 703)
    coach(v, 'vagao_b', 'planks_white', 'planks_dark', WOOD, 704)
    freight(v)
    p = plan.track(3.0)
    v.mover('trem', ['maria', 'tender', 'vagao_a', 'vagao_b', 'vagao_c', 'vagao_a'], 'path', points=[rounded(q) for q in p], speed=4.2, tilt=0.03)
