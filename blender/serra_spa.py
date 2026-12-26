from serra_grow import *

SPA = (-270.6, -20.6)
WATER = FLOOR + 0.41


def shore(a):
    return 4.35 + 0.45 * math.sin(2 * a + 0.8) + 0.28 * math.sin(3 * a + 2.1)


def duck(c, at, yaw=0.0, k=1.0):
    with c.at(at, yaw=yaw, scale=k):
        body = [(0.0, -0.1), (0.2, -0.09), (0.31, 0.0), (0.33, 0.1), (0.25, 0.2), (0.1, 0.25), (0.0, 0.25)]
        c.rings([[(math.cos(-TAU * j / 14) * max(r, 0.004) * 0.86, y + (0.13 if math.sin(-TAU * j / 14) > 0.75 else 0) * (y > 0.05) * (r > 0.1), math.sin(-TAU * j / 14) * max(r, 0.004) * 1.22) for j in range(14)] for r, y in body], 'paint_yellow', caps=(False, False), faces_per_side=[list(range(14))])
        c.lathe([(0.0, 0.18), (0.13, 0.2), (0.2, 0.32), (0.205, 0.42), (0.15, 0.53), (0.05, 0.58), (0.0, 0.585)], 'paint_yellow', 14, (0, 0, -0.2))
        c.block((0.17, 0.05, 0.16), 'terracotta', 0.02, 0.0, (0, 0.37, -0.44))
        c.block((0.13, 0.03, 0.12), 'terracotta', 0.012, 0.0, (0, 0.335, -0.42))
        for s in (-1, 1):
            orb(c, (s * 0.115, 0.455, -0.345), 0.034, IRON, 7)
            c.boulder(0.15, 'paint_yellow', 1, (0.35, 0.62, 1.1), 0.0, (s * 0.28, 0.12, 0.08))


def stone_lamp(c, at, yaw=0.0, k=1.0):
    with c.at(at, yaw=yaw, scale=k):
        c.block((0.62, 0.3, 0.62), WARM, 0.08, 0.03, (0, 0.08, 0), scale=2.0)
        carve(c, (0, 0.2, 0), [(0, 0.34), (0.1, 0.27), (0.62, 0.23), (0.72, 0.36), (0.82, 0.42)], ROCK)
        for sx in (-1, 1):
            for sz in (-1, 1):
                c.beam((sx * 0.16, 1.0, sz * 0.16), (sx * 0.16, 1.36, sz * 0.16), 0.08, 0.08, TIMBER, 0.0, up=(0, 0, 1))
        c.lathe([(0.0, 1.03), (0.1, 1.04), (0.115, 1.18), (0.07, 1.3), (0.0, 1.32)], 'bulb_warm', 8)
        c.rings([[(x * q, y, z * q) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for q, y in ((0.22, 1.33), (0.4, 1.36), (0.38, 1.43), (0.2, 1.62), (0.07, 1.74))], MOSS, caps=(True, True), faces_per_side=[[0], [1], [2], [3]], scale=2.0) if False else c.lathe([(0.0, 1.34), (0.4, 1.36), (0.41, 1.43), (0.2, 1.58), (0.09, 1.72), (0.0, 1.76)], MOSS, 6)


def pool(b, c):
    cx, cz = SPA
    n = 40
    def ripple(k, lift=0.0):
        return [(cx + math.cos(-TAU * i / n) * (shore(-TAU * i / n) + 0.15) * k, WATER + lift, cz + math.sin(-TAU * i / n) * (shore(-TAU * i / n) + 0.15) * k) for i in range(n)]
    c.rings([ripple(k) for k in (1.0, 0.72, 0.44, 0.16, 0.004)], 'planks_blue', caps=(False, False), faces_per_side=[list(range(n))])
    for x, z, r in ((-1.7, 1.2, 0.62), (0.9, -1.9, 0.5), (1.9, 1.5, 0.74), (-2.4, -1.3, 0.46), (3.4, 0.0, 0.8)):
        c.tube([(cx + x + math.cos(TAU * i / 14) * r, WATER + 0.02, cz + z + math.sin(TAU * i / 14) * r * 0.86) for i in range(14)], 0.035, 'cloth_white', 4, closed=True)
    rnd = random.Random(5)
    a = 0.0
    while a < TAU:
        size = rnd.uniform(0.5, 0.82)
        r = shore(a) + 0.32
        x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
        west = abs((a - math.pi + math.pi) % TAU - math.pi) < 0.62
        if not west:
            c.boulder(size, MOSS if rnd.random() < 0.62 else ROCK, 2, (1.15, rnd.uniform(0.62, 0.95), 1.0), 0.24, (x, FLOOR + 0.12, z), seed=int(a * 100), scale=2.0)
        else:
            c.boulder(size * 0.8, MOSS, 1, (1.1, 0.5, 1.0), 0.2, (x, FLOOR + 0.1, z), seed=int(a * 100), scale=2.0)
        a += size * 1.55 / r
    for i in range(7):
        q = i * 2.4 + 0.5
        k = 1.4 + 1.9 * (i % 3) / 2
        c.boulder(rnd.uniform(0.2, 0.36), MOSS, 1, (1.2, 0.6, 1), 0.2, (cx + math.cos(q) * k * 1.15 + 0.6, WATER - 0.05, cz + math.sin(q) * k * 1.15), seed=i, scale=2.0)
    back = ((4.9, -2.5, 0.7, 1.35), (5.7, -0.9, 1.0, 1.75), (5.4, 1.1, 0.8, 1.5), (4.6, 2.9, 0.5, 1.25), (6.6, 0.4, 2.2, 1.5), (6.5, -1.9, 1.9, 1.25), (6.0, 2.3, 1.6, 1.1), (3.1, 4.4, 0.3, 1.0), (3.2, -4.4, 0.35, 1.05), (7.3, -0.8, 3.2, 1.0))
    for i, (x, z, y, r) in enumerate(back):
        c.boulder(r, (MOSS, ROCK, MOSS)[i % 3], 2, (1.08, 0.92, 1.0), 0.3, (cx + x, FLOOR + y, cz + z), seed=20 + i, scale=2.0)
    top = np.array([cx + 5.3, FLOOR + 2.42, cz - 0.05])
    c.beam(top + (1.1, 0.32, 0.0), top + (-0.9, -0.06, 0.0), 0.36, 0.1, BRIGHT, 0.02)
    for s in (-1, 1):
        c.beam(top + (1.1, 0.42, s * 0.18), top + (-0.92, 0.04, s * 0.18), 0.07, 0.24, TIMBER, 0.015)
    c.beam(top + (0.0, 0.36, -0.5), top + (0.0, 0.36, 0.5), 0.12, 0.12, TIMBER, 0.02)
    for s in (-1, 1):
        c.beam(top + (0.02, 0.42, s * 0.42), top + (0.1, -1.6, s * 0.5), 0.12, 0.12, TIMBER, 0.02, up=(1, 0, 0))
    run = [(1.0, 0.36), (-0.9, 0.02), (-1.08, -0.05), (-1.24, -0.5), (-1.34, -1.2), (-1.4, top[1] * 0 - (top[1] - WATER) + 0.02)]
    sheet = [[top + (x, y, w * (0.15 + 0.02 * i)) for w in (-1, -0.3, 0.3, 1)] for i, (x, y) in enumerate(run)]
    c.sheet(sheet, 'ice', scale=1.0)
    c.sheet(sheet, 'ice', flip=True, scale=1.0)
    for i in range(6):
        q = TAU * i / 6
        c.boulder(0.13, 'cloth_white', 1, (1, 0.4, 1), 0.2, (top[0] - 1.42 + math.cos(q) * 0.24, WATER + 0.01, top[2] + math.sin(q) * 0.3), seed=i)


def bath_deck(b, c):
    cx, cz = SPA
    x0, x1, z0, z1, y = cx - 7.4, cx - 4.35, cz - 3.2, cz + 3.2, FLOOR + 0.52
    n = int((z1 - z0) / 0.3)
    for i in range(n):
        z = lerp(z0, z1, (i + 0.5) / n)
        cut = 0.55 * (1 - ((z - cz) / 3.2) ** 2)
        c.beam((x0 - c.rng.uniform(0, 0.09), y - 0.04, z), (x1 - 0.1 + cut + c.rng.uniform(0, 0.08), y - 0.04, z), 0.285, 0.09, DECK if c.rng.random() < 0.6 else BRIGHT, 0.012, dark=c.rng.uniform(0, 0.22))
    for x in (x0 + 0.35, (x0 + x1) / 2, x1 - 0.2):
        c.beam((x, y - 0.2, z0 + 0.1), (x, y - 0.2, z1 - 0.1), 0.2, 0.24, TIMBER, 0.03)
    for i, (dx, dy) in enumerate(((0.3, 0.17), (0.66, 0.0))):
        c.beam((x0 - dx, FLOOR + 0.13 + dy, cz - 1.5), (x0 - dx, FLOOR + 0.13 + dy, cz + 1.5), 0.36, 0.13, DECK, 0.02)
    for z in (z0 + 0.1, z1 - 0.1):
        post(c, (x0 + 0.2, FLOOR, z), 1.25, 0.24)
        post(c, (x1 - 0.5, FLOOR, z), 1.25, 0.24)
        c.tube(sag((x0 + 0.2, FLOOR + 1.0, z), (x1 - 0.5, FLOOR + 1.0, z), 0.16, 6), 0.045, ROPE, 6, skew=0.6)
    bucket(c, (x0 + 0.55, y, z0 + 0.7), 0.2, 0.3, BRIGHT)
    bucket(c, (x0 + 0.95, y, z0 + 0.55), 0.17, 0.26, PALE)
    stool(c, (x0 + 1.5, y, z0 + 0.62), 0.22, 0.34, BRIGHT)
    for i in range(4):
        c.block((0.5, 0.09, 0.34), ('cloth_white', 'cloth_red', 'cloth_white', 'cloth_blue')[i], 0.035, 0.01, (x0 + 0.55, y + 0.06 + i * 0.095, z1 - 0.65), rotation(0.1 * i))
    with c.at((x0 + 0.7, y, cz + 0.2)):
        for s in (-1, 1):
            c.beam((0, 0, s * 0.75), (0, 1.55, s * 0.62), 0.1, 0.12, TIMBER, 0.02, up=(1, 0, 0))
        c.beam((0, 1.5, -0.95), (0, 1.5, 0.95), 0.1, 0.12, TIMBER, 0.02)
        for z, m, q in ((-0.32, 'cloth_red', 0.72), (0.3, 'cloth_white', 0.6)):
            rows = [[(0.07 * math.cos(t * math.pi) * 1.0 if 0 < t < 1 else (0.07 if t <= 0 else -0.07), 1.57 if 0 < t < 1 else 1.55 - (q if t <= 0 else q * 0.8), z + w * 0.24) for w in (-1, 0, 1)] for t in (0, 0.3, 0.7, 1)]
            c.sheet(rows, m)
            c.sheet(rows, m, flip=True)
    b.collider('box', ((x0 + x1) / 2 + 0.1, FLOOR + 0.26, cz), half=((x1 - x0) / 2 + 0.2, 0.26, 3.25), surface='wood')


def notice(b, c, at, yaw):
    x, z = at
    y = b.drop(x, z)
    with c.at((x, y, z), yaw=yaw):
        for s in (-1, 1):
            post(c, (s * 1.12, 0, 0), 2.35, 0.24, 'knob')
        c.beam((-1.45, 2.12, 0), (1.45, 2.12, 0), 0.2, 0.22, TIMBER, 0.035)
        for s in (-1, 1):
            c.tube([(s * 0.75, 2.05, 0), (s * 0.75, 1.82, 0)], 0.03, ROPE, 5)
        plaque(c, 2.05, 0.9, 'planks_blue', 0.12, 0.2, (0, 1.46, 0))
        plaque(c, 1.82, 0.68, 'planks_white', 0.12, 0.16, (0, 1.46, 0.06))
        small_roof(c, 1.55, 2.3, 0.55, 0.5, 'plank', 0.35, 5, skin='planks_blue')
    fx, fz = math.sin(yaw), math.cos(yaw)
    b.text('CAPYBARAS ONLY||SÓ CAPIVARAS', (x + fx * 0.135, y + 1.46, z + fz * 0.135), yaw + math.pi, 0.235, '#302a4c', width=1.6)
    b.collider('box', (x, y + 1.1, z), half=(1.35, 1.1, 0.16), yaw=yaw, surface='wood')


def spa(b):
    cx, cz = SPA
    b.clearing(cx, cz, 9.5)
    c = Clay('fonte termal', 230)
    pool(b, c)
    bath_deck(b, c)
    notice(b, c, (cx - 5.6, cz + 5.3), -2.2)
    for i, (x, z, yaw) in enumerate(((-7.6, -4.4, 0.3), (-7.9, 4.2, 0.8), (0.3, 5.9, 1.2), (0.6, -5.9, 0.2))):
        stone_lamp(c, (cx + x, b.drop(cx + x, cz + z) - 0.02, cz + z), yaw, 1.0)
        b.lamp((cx + x, FLOOR + 1.2, cz + z), '#ffc27a', 22, 0.1)
    duck(c, (cx - 1.0, WATER + 0.02, cz + 1.9), 0.7, 1.15)
    for i in range(8):
        a = i * 2.39
        r = 1.0 + 2.4 * ((i * 0.37) % 1)
        orb(c, (cx + math.cos(a) * r - 0.4, WATER + 0.025, cz + math.sin(a) * r), 0.105, 'paint_yellow', 8)
    b.clay(c)
    c = Clay('jardim da fonte', 231)
    flags(c, b, [(-287.2, -14.2), (-283.6, -17.0), (-279.4, -20.2)], 1.5, 0.62, 4)
    patch_of(b, c, cx + 4.2, cz + 6.9, 'red', 1.0, 2)
    patch_of(b, c, cx + 3.4, cz - 7.4, 'brown', 0.85, 5)
    b.clay(c)
    b.collider('cylinder', (cx, FLOOR + 0.5, cz), radius=5.05, height=1.3, surface='stone')
    b.collider('cylinder', (cx + 6.1, FLOOR + 1.6, cz), radius=2.7, height=3.6, surface='stone')
    for i, (x, z, yaw, pose) in enumerate(((-1.6, -1.5, 2.2, 'swim'), (0.7, -2.4, 0.6, 'swim'), (1.9, 0.2, 4.4, 'swim'), (0.4, 1.2, 1.3, 'swim'), (1.5, 2.6, 3.3, 'swim'), (-5.6, 1.4, 4.6, 'rest'), (-5.9, -1.3, 5.2, 'rest'))):
        y = FLOOR if pose == 'swim' else FLOOR + 0.53
        b.point('animal', (cx + x, y, cz + z), yaw, kind='capybara', pose=pose, radius=0.7 if pose == 'swim' else 0.0)
    for x, z, size in ((1.0, 0.0, 0.8), (-1.8, 2.0, 0.62), (4.0, -0.2, 0.62)):
        b.point('smoke', (cx + x, WATER + 0.1, cz + z), size=size, kind='steam')
    for i in range(18):
        a = TAU * i / 18
        r = shore(a) + 1.15 + 0.4 * (i % 3)
        if math.cos(a) < -0.45:
            continue
        b.plant(('fern', 'reed', 'fern', 'flower_white', 'grass_tuft')[i % 5], cx + math.cos(a) * r, cz + math.sin(a) * r, scale=0.8 + 0.12 * (i % 4))
    b.plant('birch_bare' if False else 'leafy_b', cx + 9.0, cz + 4.6, scale=0.7)
    b.plant('ipe_white', cx + 2.2, cz - 8.8, scale=0.75)


def sample(b):
    protos(b)
    trail_protos(b)
    spa(b)
    x, z = SPA
    return [('a', (x - 12, 28.2, z + 5), (x, 24.7, z), 28), ('b', (x - 3, 26.6, z + 9.5), (x + 1, 24.6, z - 1), 26), ('c', (x - 1.5, 25.6, z - 1), (x + 5, 25.6, z), 24)]
