from natal_rail import *

CLOTHS = ('cloth_red', 'cloth_white', 'cloth_green', 'cloth_blue')


def valance(c, x0, x1, y, z, tones, tooth=0.42, drop=0.3, out=(0, 0, 1)):
    n = max(2, int(round((x1 - x0) / tooth)))
    for q in range(n):
        a, b = lerp(x0, x1, q / n), lerp(x0, x1, (q + 1) / n)
        m = tones[q % len(tones)]
        shape = [(a, y, z), (b, y, z), (b, y - drop * 0.6, z + 0.02), ((a + b) / 2, y - drop, z + 0.03), (a, y - drop * 0.6, z + 0.02)]
        c.face(shape, m, out)
        c.face([(p[0], p[1], p[2] - 0.015) for p in shape], m, (-out[0], -out[1], -out[2]))


def awning(c, half, z0, z1, y0, y1, tones, strips=8, sag=0.16, snow=True, seed=1):
    xs = np.linspace(-half, half, strips + 1)
    t = np.linspace(0, 1, 5)
    line = np.stack([lerp(y1, y0, t) - sag * np.sin(t * math.pi), lerp(z0, z1, t)], 1)
    for q in range(strips):
        g = np.array([[(x, y, z) for x in (xs[q], xs[q + 1])] for y, z in line])
        c.sheet(g, tones[q % len(tones)], (0, 1, 0.2))
        c.sheet(g - (0, 0.02, 0), tones[q % len(tones)], (0, -1, -0.2))
    valance(c, -half, half, float(line[-1][0]), float(line[-1][1]) + 0.01, tones, 2 * half / strips)
    if snow:
        wob = Wobble(seed)
        a = np.array([-1.0, -0.98, -0.6, 0.0, 0.6, 0.98, 1.0]) * half * 0.98
        ka = np.array([0.0, 0.7, 1.0, 1.0, 1.0, 0.7, 0.0])
        k = np.array([0.02, 0.05, 0.3, 0.55, 0.76, 0.8])
        kz = np.array([0.0, 0.75, 1.0, 1.0, 0.7, 0.0])
        grid = []
        for u, w in zip(k, kz):
            edge = 1 + 0.1 * wob(a * 1.7, 2.0) * (u > 0.7)
            uu = np.clip(u * edge, 0, 1)
            y = np.interp(uu, t, line[:, 0]) + 0.19 * w * ka * (1 + 0.3 * wob(a * 1.5, u * 4))
            grid.append(np.stack([a, y, np.interp(uu, t, line[:, 1])], 1))
        c.sheet(np.array(grid), SNOW, upward)


def counter(c, half, z, m=PALE, drape=None, high=0.96, deep=0.75):
    for q in range(max(4, int(half * 2 / 0.44))):
        n = max(4, int(half * 2 / 0.44))
        a, b = lerp(-half, half, q / n), lerp(-half, half, (q + 1) / n)
        c.face([(a + 0.012, 0.02, z), (b - 0.012, 0.02, z), (b - 0.012, high - 0.05, z), (a + 0.012, high - 0.05, z)], m, (0, 0, 1), (0, 1, 0))
    c.face([(-half, 0, z - 0.03), (half, 0, z - 0.03), (half, high - 0.05, z - 0.03), (-half, high - 0.05, z - 0.03)], WOOD, (0, 0, 1))
    c.box((half * 2 + 0.16, 0.09, deep), (0, high - 0.07, z - deep / 2 + 0.12), WOOD, c=0.03, along='x', step=1.4)
    for sx in (-1, 1):
        c.face([(sx * half, 0, z), (sx * half, high - 0.05, z), (sx * half, high - 0.05, z - deep + 0.1), (sx * half, 0, z - deep + 0.1)], m, (sx, 0, 0))
    if drape:
        valance(c, -half - 0.02, half + 0.02, high - 0.03, z + 0.05, drape, 0.5, 0.42)


def heap(c, x, y, z, r, m, rows=3, n=6, tones=None):
    k = 0
    for row in range(rows):
        count = max(1, n - row * 2)
        for q in range(count):
            a = q * TAU / count + row * 0.5
            rr = r * 2.0 * (rows - row - 0.9) * 0.62 if count > 1 else 0
            ball_(c, (x + math.cos(a) * rr, y + r + row * r * 1.45, z + math.sin(a) * rr), r, tones[k % len(tones)] if tones else m, 6, 3)
            k += 1


def basket(c, x, y, z, r=0.26, h=0.18, m='thatch'):
    c.lathe_at((x, y, z), [(r * 0.8, 0), (r, h), (r * 1.06, h + 0.02), (r * 0.94, h + 0.01), (r * 0.86, h * 0.5), (0.01, h * 0.5)], m, 9)


def breads(c, half):
    for q, x in enumerate((-1.25, -0.55, 0.15)):
        basket(c, x, 0.98, -0.42, 0.3, 0.16)
        for i in range(4):
            with c.at(x + 0.13 * math.cos(i * 1.7), 1.1 + 0.05 * (i % 2), -0.42 + 0.13 * math.sin(i * 1.7), yaw=i * 0.8 + q, scale=(1.5, 0.75, 0.8)):
                ball_(c, (0, 0, 0), 0.105, 'wood_plain', 7, 4)
    c.lathe_at((1.05, 0.0, 0.42), [(0.24, 0), (0.3, 0.62), (0.27, 0.62), (0.24, 0.3), (0.01, 0.3)], 'thatch', 9)
    for i in range(7):
        a = i * 0.9
        c.tube([(1.05 + 0.07 * math.cos(a), 0.3, 0.42 + 0.07 * math.sin(a)), (1.05 + 0.2 * math.cos(a), 1.02 + 0.05 * (i % 3), 0.42 + 0.2 * math.sin(a))], [0.05, 0.035], 'wood_plain', 5)
    for y in (1.62, 2.02):
        shelf(c, half, y)
        for i in range(6):
            with c.at(lerp(-half + 0.4, half - 0.4, i / 5), y + 0.1, -2.05, yaw=0.3 * (i % 3 - 1), scale=(1.6, 0.9, 0.95)):
                ball_(c, (0, 0, 0), 0.12, 'wood_plain', 7, 3)


def shelf(c, half, y, z=-2.05, deep=0.42):
    c.box((half * 2 - 0.2, 0.06, deep), (0, y - 0.06, z), PALE, c=0.015, along='x', step=1.6)


def cheeses(c, half):
    for x, y, r, h, m in ((-1.2, 0.98, 0.3, 0.17, 'paint_yellow'), (-1.2, 1.15, 0.28, 0.16, 'paint_red'), (-0.45, 0.98, 0.33, 0.2, 'paint_yellow'), (0.3, 0.98, 0.24, 0.15, 'canvas'), (0.3, 1.13, 0.24, 0.15, 'canvas'), (0.3, 1.28, 0.23, 0.14, 'paint_yellow'), (1.05, 0.98, 0.32, 0.19, 'paint_red')):
        c.lathe_at((x, y, -0.42), [(r * 0.94, 0), (r, h * 0.2), (r, h * 0.8), (r * 0.94, h), (0.01, h)], m, 12)
    for y in (1.62, 2.05):
        shelf(c, half, y)
        for i in range(5):
            r = (0.2, 0.24, 0.18)[i % 3]
            c.lathe_at((lerp(-half + 0.45, half - 0.45, i / 4), y, -2.05), [(r * 0.94, 0), (r, 0.03), (r, 0.15), (r * 0.94, 0.18), (0.01, 0.18)], ('paint_yellow', 'canvas', 'paint_red')[(i + (y > 2)) % 3], 10)


def wools(c, half):
    tones = ('knit', 'cloth_red', 'cloth_white', 'cloth_blue', 'cloth_green')
    for i, x in enumerate((-1.2, -0.4, 0.4, 1.2)):
        basket(c, x, 0.98, -0.42, 0.3, 0.17)
        heap(c, x, 1.06, -0.42, 0.12, None, 2, 5, tones[i % 3:] + tones[:i % 3])
    shelf(c, half, 1.62)
    for i in range(7):
        x = lerp(-half + 0.35, half - 0.35, i / 6)
        for k in range(2 + i % 2):
            c.box((0.36, 0.09, 0.34), (x, 1.62 + k * 0.095, -2.05), tones[(i + k) % 5], c=0.03, along='x')
    for i, x in enumerate(np.linspace(-half + 0.5, half - 0.5, 6)):
        m = tones[(i * 2 + 1) % 5]
        g = np.array([[(x + dx, y, -0.22 + 0.05 * math.sin(y * 5 + i)) for dx in (-0.1, 0.1)] for y in np.linspace(2.42, 1.62 - 0.1 * (i % 2), 4)])
        c.sheet(g, m, (0, 0, 1))
        c.sheet(g - (0, 0, 0.015), m, (0, 0, -1))
    c.tube([(-half, 2.43, -0.22), (half, 2.43, -0.22)], 0.025, WOOD, 4)


def toys(c, half):
    for i, x in enumerate((-1.3, -0.95, -0.6, -1.12, -0.78, -0.95)):
        row = 0 if i < 3 else 1 if i < 5 else 2
        c.box((0.3, 0.3, 0.3), (x, 0.98 + row * 0.3, -0.45), ('paint_red', 'paint_blue', 'paint_yellow', 'paint_green', 'paint_white', 'paint_red')[i], c=0.02, yaw=0.12 * (i % 3 - 1))
    for i in range(3):
        x = 0.05 + i * 0.36
        c.box((0.28, 0.16, 0.2), (x, 1.04, -0.42), ('paint_red', 'paint_blue', 'paint_yellow')[i], c=0.02, along='x')
        for sx in (-0.09, 0.09):
            c.tube([(x + sx, 1.03, -0.55), (x + sx, 1.03, -0.29)], 0.05, WOOD, 6)
    c.lathe_at((-0.05, 1.18, -0.42), [(0.045, 0), (0.045, 0.1), (0.07, 0.16), (0.01, 0.17)], 'metal_black', 6)
    for i in range(3):
        c.lathe_at((1.25, 0.98 + 0.0, -0.3 - i * 0.22), [(0.01, 0), (0.09, 0.09), (0.1, 0.13), (0.02, 0.16), (0.018, 0.24)], ('paint_red', 'paint_white', 'paint_green')[i], 7)
    for y in (1.62, 2.04):
        shelf(c, half, y)
        for i in range(6):
            x = lerp(-half + 0.35, half - 0.35, i / 5)
            if (i + (y > 2)) % 2:
                c.box((0.26, 0.24, 0.26), (x, y, -2.05), ('paint_green', 'paint_red', 'paint_yellow')[i % 3], c=0.02, yaw=0.2)
            else:
                ball_(c, (x, y + 0.13, -2.05), 0.13, ('paint_blue', 'paint_white', 'paint_red')[i % 3], 8, 4)
                ball_(c, (x, y + 0.32, -2.05), 0.08, 'wood_plain', 6, 3)


def candles(c, half):
    rng = c.rng
    for tier, (y, z) in enumerate(((0.98, -0.2), (1.1, -0.45), (1.22, -0.7))):
        if tier:
            c.box((half * 2 - 0.3, 0.12 * tier, 0.24), (0, 0.98, z), PALE, c=0.02, along='x')
        for i in range(9):
            x = lerp(-half + 0.3, half - 0.3, i / 8) + rng.uniform(-0.03, 0.03)
            h, r = rng.uniform(0.12, 0.3), rng.uniform(0.035, 0.06)
            c.lathe_at((x, y, z), [(r, 0), (r, h), (0.008, h + 0.005)], ('matte_white', 'paint_red', 'canvas')[(i + tier) % 3], 6)
            gem(c, (x, y + h + 0.045, z), 0.026, tall=2.0)
    for y in (1.62, 2.04):
        shelf(c, half, y)
        for i in range(8):
            x = lerp(-half + 0.3, half - 0.3, i / 7)
            h = 0.16 + 0.1 * ((i * 3) % 4) / 3
            c.lathe_at((x, y, -2.05), [(0.06, 0), (0.06, h), (0.01, h)], ('paint_red', 'matte_white', 'paint_green')[i % 3], 6)
            if i % 2:
                gem(c, (x, y + h + 0.04, -2.05), 0.024, tall=2.0)


def fruits(c, half):
    for i, x in enumerate((-1.15, -0.05, 1.05)):
        with c.at(x, 0.98, -0.42, pitch=0.28):
            c.box((0.92, 0.17, 0.66), (0, 0, 0), PALE, c=0.02, along='x')
            for a in range(6):
                for b in range(4):
                    ball_(c, (-0.36 + a * 0.145 + (b % 2) * 0.05, 0.2 + 0.02 * ((a + b) % 2), -0.22 + b * 0.145), 0.078, ('paint_red', 'paint_yellow', 'paint_green')[i], 5, 3)
    for sx in (-1, 1):
        c.lathe_at((sx * 1.55, 0, 0.42), [(0.26, 0), (0.33, 0.5), (0.3, 0.5), (0.26, 0.36), (0.01, 0.36)], 'thatch', 9)
        heap(c, sx * 1.55, 0.34, 0.42, 0.085, 'paint_red' if sx < 0 else 'paint_yellow', 2, 7)


def honeys(c, half):
    for row, (y, z, n) in enumerate(((0.98, -0.18, 8), (0.98, -0.42, 7), (1.18, -0.42, 6), (0.98, -0.66, 7), (1.2, -0.66, 5))):
        for i in range(n):
            x = lerp(-half + 0.35, half - 0.35, i / (n - 1))
            c.lathe_at((x, y, z), [(0.07, 0), (0.08, 0.03), (0.08, 0.13), (0.06, 0.15)], 'terracotta', 7)
            c.lathe_at((x, y + 0.14, z), [(0.085, 0.0), (0.075, 0.04), (0.01, 0.05)], ('cloth_white', 'cloth_red')[(i + row) % 2], 7)
    for y in (1.62, 2.04):
        shelf(c, half, y)
        for i in range(9):
            x = lerp(-half + 0.3, half - 0.3, i / 8)
            c.lathe_at((x, y, -2.05), [(0.08, 0), (0.09, 0.04), (0.09, 0.2), (0.05, 0.24), (0.05, 0.28), (0.01, 0.28)], 'terracotta' if i % 3 else 'paint_white', 7)


def heart(c, x, y, z, r, m, out=0.02):
    t = np.linspace(0, TAU, 13)[:-1]
    px = 0.85 * np.sin(t) ** 3
    py = (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) / 17
    for s in (-1, 1):
        c.face(np.stack([x + px * r, y + py * r, np.full(12, z + s * out)], 1), m, (0, 0, s))
    return np.stack([x + px * r * 0.8, y + py * r * 0.8, np.full(12, z + out + 0.012)], 1)


def gingers(c, half):
    for i, x in enumerate(np.linspace(-half + 0.35, half - 0.35, 7)):
        y = 2.08 - 0.12 * (i % 2)
        path = heart(c, x, y, -0.2, 0.2, 'wood_plain')
        c.rail(np.vstack([path, path[:1]]), 0.03, 0.02, 'paint_white', (0, 0, 1), profile=FLAT, caps=(False, False), skip=(3,))
        c.tube([(x, y + 0.1, -0.2), (x, 2.44, -0.2)], 0.01, 'cloth_red', 3)
    c.tube([(-half, 2.45, -0.2), (half, 2.45, -0.2)], 0.025, WOOD, 4)
    for x, s in ((-1.05, 1.0), (0.0, 1.25), (1.05, 0.9)):
        with c.at(x, 0.98, -0.45, yaw=0.15 * x, scale=s):
            c.slab((0.42, 0.26, 0.34), (0, 0, 0), 'wood_plain', skip=('bottom', 'top'))
            for sx in (-1, 1):
                c.face([(0, 0.52, 0.22), (0, 0.52, -0.22), (sx * 0.27, 0.23, -0.22), (sx * 0.27, 0.23, 0.22)], 'paint_white', (sx, 1, 0))
            for sz in (-1, 1):
                c.face([(-0.21, 0.26, sz * 0.17), (0.21, 0.26, sz * 0.17), (0, 0.5, sz * 0.17)], 'wood_plain', (0, 0, sz))
            c.face([(-0.05, 0, 0.175), (0.05, 0, 0.175), (0.05, 0.16, 0.175), (-0.05, 0.16, 0.175)], BULB, (0, 0, 1))
    shelf(c, half, 1.62)
    for i in range(6):
        x = lerp(-half + 0.4, half - 0.4, i / 5)
        c.lathe_at((x, 1.62, -2.05), [(0.1, 0), (0.11, 0.2), (0.11, 0.22), (0.01, 0.24)], ('paint_red', 'paint_white')[i % 2], 8)


def drinks(c, half):
    for x in (-0.95, 0.75):
        with c.at(x, 0.98, -0.42):
            for a in range(3):
                b = a * TAU / 3
                bar(c, (math.sin(b) * 0.26, 0, math.cos(b) * 0.26), (math.sin(b) * 0.2, 0.12, math.cos(b) * 0.2), 0.05, 0.05, IRON)
            c.lathe([(0.1, 0.08), (0.3, 0.14), (0.38, 0.32), (0.34, 0.5), (0.39, 0.54), (0.36, 0.56), (0.31, 0.5), (0.3, 0.46), (0.01, 0.46)], 'metal_black', 12)
            c.tube([(0.1, 0.42, 0.0), (0.3, 0.72, 0.1)], 0.02, 'wood_plain', 5)
    for i in range(6):
        mug(c, -0.32 + 0.14 * (i % 3), 0.98 + 0.12 * (i // 3), -0.3 - 0.02 * i, ('paint_red', 'paint_white')[i % 2])
    for y in (1.62, 2.0):
        shelf(c, half, y)
        for i in range(8):
            mug(c, lerp(-half + 0.35, half - 0.35, i / 7), y, -2.02, ('paint_white', 'paint_red', 'paint_green')[i % 3])


def mug(c, x, y, z, m):
    c.lathe_at((x, y, z), [(0.045, 0), (0.052, 0.02), (0.05, 0.11), (0.04, 0.11), (0.04, 0.08), (0.005, 0.08)], m, 7)
    c.tube([(x + 0.05, y + 0.09, z), (x + 0.09, y + 0.06, z), (x + 0.05, y + 0.02, z)], 0.01, m, 4)


def baubles(c, half):
    tones = (GOLD, 'paint_red', 'matte_white', 'paint_blue', 'paint_green')
    for row, y in enumerate((2.4, 2.05)):
        for i in range(8 - row):
            x = lerp(-half + 0.3 + row * 0.2, half - 0.3 - row * 0.2, i / (7 - row))
            r = 0.09 + 0.03 * ((i * 2 + row) % 3) / 2
            c.tube([(x, 2.46, -0.2 - row * 0.12), (x, y - 0.1, -0.2 - row * 0.12)], 0.008, GOLD, 3)
            ball_(c, (x, y - 0.12 - r, -0.2 - row * 0.12), r, tones[(i + row * 2) % 5], 8, 5)
    c.tube([(-half, 2.46, -0.2), (half, 2.46, -0.2)], 0.025, WOOD, 4)
    for i, x in enumerate((-1.2, -0.4, 0.4, 1.2)):
        c.box((0.66, 0.12, 0.6), (x, 0.98, -0.42), PALE, c=0.02, along='x')
        for a in range(4):
            for b in range(3):
                ball_(c, (x - 0.22 + a * 0.147, 1.14, -0.58 + b * 0.16), 0.068, tones[(i + a + b) % 5], 6, 3)
    shelf(c, half, 1.62)
    for i in range(5):
        x = lerp(-half + 0.4, half - 0.4, i / 4)
        c.lathe_at((x, 1.62, -2.05), [(0.04, 0), (0.12, 0.02), (0.02, 0.06), (0.16, 0.12), (0.02, 0.3)], ('paint_green', GOLD)[i % 2], 8)


def lamps_for_sale(c, half):
    for i, x in enumerate(np.linspace(-half + 0.35, half - 0.35, 6)):
        lantern(c, x, 2.05 - 0.14 * (i % 2), -0.22, 0.26 + 0.04 * (i % 2), BULB if i % 2 else GLOW, 0.22 + 0.14 * (i % 2), snow=False)
    c.tube([(-half, 2.46, -0.22), (half, 2.46, -0.22)], 0.03, WOOD, 4)
    for i, x in enumerate((-1.2, -0.62, 0.05, 0.7, 1.25)):
        lantern(c, x, 0.98 + 0.24, -0.42, 0.34 - 0.05 * (i % 2), (GLOW, BULB)[i % 2], 0, snow=False)
    shelf(c, half, 1.62)
    for i in range(4):
        lantern(c, lerp(-half + 0.45, half - 0.45, i / 3), 1.84, -2.05, 0.3, GLOW, 0, GOLD, snow=False)


GOODS = (breads, wools, candles, fruits, cheeses, gingers, lamps_for_sale, toys, baubles, drinks, honeys)
NAMES = ('BREAD||PÃES', 'WOOL||LÃS', 'CANDLES||VELAS', 'FRUIT||FRUTAS', 'CHEESE||QUEIJOS', 'GINGERBREAD||PÃO DE MEL', 'LANTERNS||LANTERNAS', 'TOYS||BRINQUEDOS', 'BAUBLES||ENFEITES', 'HOT DRINKS||BEBIDAS QUENTES', 'HONEY||MEL')
STYLE = ('casa', 'toldo', 'casa', 'toldo', 'pavilhao', 'casa', 'toldo', 'casa', 'toldo', 'pavilhao', 'casa')
TONES = (('cloth_red', 'cloth_white'), ('cloth_red', 'cloth_white'), ('cloth_green', 'cloth_white'), ('cloth_green', 'cloth_white'), ('cloth_red', 'canvas'), ('cloth_red', 'cloth_white'), ('cloth_blue', 'cloth_white'), ('cloth_blue', 'cloth_white'), ('cloth_red', 'cloth_white'), ('cloth_green', 'canvas'), ('canvas',))


def rear(c, index, half, high, z, tones):
    with c.at(0, 0, z, yaw=math.pi):
        planks(c, -half, half, 0.03, high, WOOD if index % 2 else 'planks_brown', (0.36, 0.54), 0.05, 3)
        for y in (0.5, 1.72):
            c.rail([(-half, y, 0.055), (half, y, 0.055)], 0.15, 0.08, PALE, (0, 0, 1), profile=FLAT, caps=(False, False))
        valance(c, -half - 0.04, half + 0.04, high - 0.02, 0.1, tones, 0.4, 0.3)
        if index % 3 == 0:
            wreath(c, (0.0, 1.22, 0.13), 0.4)
        elif index % 3 == 1:
            for sx in (-1, 1):
                c.tube([(sx * 0.5 - 0.16, 0.1, 0.42), (sx * 0.5 + 0.1 * sx, 1.55, 0.12)], 0.028, 'wood_plain', 5)
            c.lathe_at((0.52, 0.02, 0.44), [(0.2, 0), (0.13, 0.12), (0.05, 0.34), (0.03, 0.36)], 'canvas', 8)
            c.box((0.34, 0.4, 0.04), (-0.68, 0.02, 0.43), 'metal_brushed', c=0.01, along='x')
        else:
            for dx, r, h in ((-0.95, 0.3, 0.62), (-0.35, 0.27, 0.52), (0.9, 0.32, 0.6)):
                c.lathe_at((dx, 0.0, 0.42), [(r * 0.86, 0.0), (r, h * 0.2), (r * 0.94, h * 0.6), (r * 0.42, h * 0.86), (r * 0.34, h * 0.92), (r * 0.6, h * 1.06), (0.02, h)], 'canvas', 9)


def stall(v, index, x, z):
    s = Site(v, f'barraca_{index}', (x, z), facing(x, z), 860 + index * 7, y=LEVEL)
    c = s.c
    half, deep, style, tones = 1.85, 2.5, STYLE[index], TONES[index]
    high = 2.62
    for sx in (-1, 1):
        for z_, top in ((-0.02, high), (-deep, high - 0.1 if style == 'casa' else high + 0.1)):
            c.rail([(sx * half, -0.1, z_), (sx * half, 1.3, z_), (sx * (half + 0.04), top, z_)], 0.24, 0.24, WOOD, (0, 0, 1), 0.05, caps=(False, False))
            slab(c, (0.42, 0.2, 0.42), (sx * half, -0.03, z_), STONE, 0.1 * sx)
        with c.at(sx * half, 0, -deep / 2, yaw=sx * math.pi / 2):
            for w, face_ in ((0.04, 1), (-0.04, -1)):
                c.sheet(np.array([[(x_, y, w) for x_ in (-deep / 2, 0, deep / 2)] for y in (0.04, 1.15)]), PALE, (0, 0, face_), turned=True)
        bent(c, (sx * half, high - 0.75, 0), (sx * (half - 0.7), high - 0.06, 0), 0.14, 0.16, (sx * 0.1, 0.1, 0), WOOD, n=4, plain=True)
    with c.at(0, 0, -deep):
        c.sheet(np.array([[(x_, y, 0.05) for x_ in np.linspace(-half, half, 4)] for y in (0.04, 1.2, high)]), WOOD, (0, 0, 1), turned=True)
    rear(c, index, half, high, -deep - 0.04, tones)
    carved(c, (-half - 0.3, high, 0.0), (half + 0.3, high, 0.0), 0.26, 0.28, size=0.9, step=3)
    counter(c, half - 0.1, -0.02, PALE if index % 2 else 'planks_brown', tones if index % 3 != 1 else None)
    if style == 'casa':
        with c.at(0, 0, 0):
            slope, r = mini_roof(c, half, 1.65, high + 0.1, -deep, 0.25, 40 + index, 0.8, 0.45, 0.32, inlay=PALE)
            top = lambda q: float(np.interp(abs(q), slope.p[:, 0], slope.p[:, 1])) - 0.09
            planks(c, -half, half, high + 0.05, top, WOOD, (0.34, 0.46), 0.03, 2, w=0.16)
            for sx in (-1, 1):
                for p in eave_points(r, sx, 2.4):
                    s.place('gelo_a', tuple(p), sx * math.pi / 2, 0.62)
        sign_y, sign_z = high + 0.66, 0.24
    elif style == 'toldo':
        awning(c, half + 0.32, -deep - 0.1, 1.1, high - 0.22, high + 0.72, tones, 9, 0.12, True, index)
        for sx in (-1, 1):
            c.tube([(sx * (half + 0.2), high - 0.02, 0.0), (sx * (half + 0.26), high - 0.2, 1.06)], 0.035, WOOD, 4)
        sign_y, sign_z = high - 0.62, 0.42
        c.box((2.6, 0.42, 0.06), (0, sign_y - 0.21, sign_z - 0.05), WOOD, c=0.02, along='x') if index != 6 else None
    else:
        tip = high + 1.75
        n = 12
        a = np.linspace(0, TAU, n + 1) + math.pi / n
        k = 1 / np.maximum(np.abs(np.sin(a)), np.abs(np.cos(a)))
        k = np.minimum(k, 1.32)
        rows = [(1.0, high - 0.05), (0.72, high + 0.38), (0.42, high + 0.86), (0.16, high + 1.4), (0.02, tip)]
        for q in range(n):
            g = np.array([[(math.sin(a[i]) * k[i] * (half + 0.45) * f, y, -deep / 2 + math.cos(a[i]) * k[i] * (deep / 2 + 0.5) * f) for i in (q, q + 1)] for f, y in rows])
            c.sheet(g, tones[q % len(tones)], g[1][0] - (0, high, -deep / 2) + (0, 0.6, 0))
            c.sheet(g - (0, 0.02, 0), tones[q % len(tones)], (0, high, -deep / 2) - g[1][0] - (0, 0.6, 0))
        valance(c, -half - 0.4, half + 0.4, high - 0.03, 0.55, tones, 0.42, 0.26)
        for q in range(5):
            b = q * TAU / 5 + index
            p = np.array([(math.sin(b) * (half + 0.4) * f, y + 0.02, -deep / 2 + math.cos(b) * (deep / 2 + 0.4) * f) for f, y in ((0.62, high + 0.55), (0.42, high + 0.88), (0.22, high + 1.24))])
            c.rail(p, [0.5, 0.62, 0.3], [0.1, 0.16, 0.1], SNOW, unit(np.array((math.sin(b), 1.2, math.cos(b)))), profile=SLIM, skip=(4,), caps=(False, False))
        finial(c, (0, tip - 0.1, -deep / 2), 0.8)
        sign_y, sign_z = high + 0.02, 0.18
    GOODS[index](c, half)
    s.text(NAMES[index], (0, sign_y, sign_z), size=0.34, color='#ffe9c4', width=2.4, glow=0.6)
    s.place('lampiao', (0.0, high - 0.12, -1.25), 0.0, 0.85)
    s.lamp((0, 2.0, -1.0), 75, size=0.3)
    s.lamp((0, 2.2, 0.85), 40)
    s.solid((half * 2 + 0.3, 2.4, deep + 0.2), (0, 0, -deep / 2))
    return s


def market(v):
    rng = random.Random(41)
    sellers = ('talk', 'idle', 'wave', 'talk', 'cheer', 'talk', 'idle', 'wave', 'talk', 'idle', 'talk')
    crowd = {0: (('listen', -0.4), ('talk', 0.6)), 1: (('phone', 0.3),), 2: (('photo', 0.0), ('idle', 0.9)), 4: (('talk', -0.5), ('listen', 0.4)), 6: (('photo', -0.6), ('talk', 0.5)), 7: (('cheer', 0.0), ('clap', 0.9)), 9: (('talk', -0.7), ('listen', 0.1), ('idle', 0.9)), 10: (('idle', 0.2),)}
    made = []
    for q, (x, z, a) in enumerate(plan.STALLS):
        s = stall(v, q, x, z)
        s.spot((rng.uniform(-0.7, 0.7), 0, -1.35), rng.uniform(-0.2, 0.2), sellers[q])
        for pose, dx in crowd.get(q, ()):
            s.spot((dx, 0, 1.05 + rng.uniform(0, 0.4)), math.pi + rng.uniform(-0.35, 0.35) - dx * 0.35, pose)
        if q == 9:
            for dx in (-0.95, 0.75):
                s.point('smoke', (dx, 1.56, -0.42), size=0.28)
        if q % 2:
            s.loose('caixote', (2.55 * (1 if q % 4 == 1 else -1), 0, -0.4), rng.uniform(0, 1.5), 0.9)
        else:
            s.loose('barril', (2.5 * (1 if q % 4 == 0 else -1), 0, -0.5), 0, 0.9)
        made.append(s)
    return made
