from serra_props import *
DECK_Y = 0.5
HALL = 28.0
WIDE = 10.8


def portal_top(x, half=3.5, spring=3.2, rise=1.15):
    return DECK_Y + spring + rise * math.sqrt(max(0.0, 1 - (x / half) ** 2))


def column(c, x, z, top, w=0.6, carved=True, seed=0):
    levels = [(-0.1, w * 1.5), (0.3, w * 1.5), (0.42, w * 1.05), (top * 0.5, w * 0.92), (top * 0.52, w * 1.16), (top * 0.6, w * 1.16), (top * 0.62, w * 0.9), (top, w * 0.95)]
    carve(c, (x, DECK_Y, z), levels, TIMBER)
    if carved:
        carve(c, (x, DECK_Y + top * 0.53, z), [(0, w * 1.24), (top * 0.06, w * 1.24)], GOLD, caps=(True, True))


def longhouse(c, inner):
    d, w = HALL, WIDE
    y0, wall = DECK_Y, 3.0
    plinth(c, w + 0.9, d + 0.9, y0, (0.95, 0.5), 3, 0.12, deep=0.4, skip=(FRONT, -4.0, 4.0), top=False)
    roof = fitted(d + 4.8, w / 2 + 2.0, 9.4, w / 2, y0 + wall + 0.2, lift=2.9, flare=0.3, tip=0.8, prow=2.4, power=2.4, sharp=1.75)
    skin = ('roof_shingles', 'planks_blue')
    cover(c, roof, 4, 1.05, 'planks_blue', 0.12, 5, start=0.0, stop=0.36, lift_by=0.5)
    cover(c, roof, 4, 1.05, 'roof_shingles', 0.12, 6, start=0.33, stop=0.7, lift_by=0.24)
    cover(c, roof, 4, 1.05, 'roof_shingles', 0.12, 7, start=0.67, stop=1.0, lift_by=0.0)
    for s in (1, -1):
        for q, up in ((0.355, 0.42), (0.695, 0.2)):
            c.path_beam([roof.at(s, u, q, up) for u in np.linspace(-1, 1, 11)], 0.24, 0.3, GOLD, 0.05)
    lining(c, roof, PALE, 10, 7, 0.08, 0.35)
    line = [roof.raw(1, u, 0) + (0, 0.42, 0) for u in np.linspace(-1, 1, 15)]
    c.path_beam(line, 0.66, 0.8, TIMBER, 0.14)
    for u in np.linspace(-0.84, 0.84, 8):
        p = roof.raw(1, u, 0) + (0, 0.74, 0)
        c.slab([(-0.42, 0), (0.42, 0), (0.4, 0.34), (0.0, 1.0), (-0.4, 0.34)], 0.26, GOLD, 0.05, rotation(math.pi / 2), p)
    for end in (-1, 1):
        big = end < 0
        tip = roof.raw(1, end, 0) + (0, 0.42, 0)
        horn(c, tip, (0, 0.35, end), (0, 1, 0), size=3.3 if big else 2.4, w=0.66, h=0.74, n=15, turn=430)
        for s in (1, -1):
            for lift, thick, board, push, m in ((0.12, 0.3, 0.8, 0.02, TIMBER), (0.56, 0.2, 0.3, 0.2, GOLD)) if big else ((0.12, 0.28, 0.66, 0.02, TIMBER),):
                pts = [roof.at(s, end, q, lift) + (0, 0, end * push) for q in np.linspace(0, 1.0, 10)]
                way = unit(pts[-1] - pts[-2])
                p = pts[-1]
                for _ in range(4):
                    a = 0.34 * s
                    way = np.array([way[0] * math.cos(a) - way[1] * math.sin(a), way[0] * math.sin(a) + way[1] * math.cos(a), 0])
                    p = p + way * 0.3
                    pts.append(p)
                c.path_beam(pts, thick, board, m, 0.05, width_at=lambda t: (1.0, 1.0 - 0.25 * t))
            for q in (0.34, 0.86):
                p = roof.at(s, end, q, -0.34)
                c.beam(p + (0, 0, end * 0.3), p - (0, 0, end * 2.6), 0.44, 0.48, TIMBER, 0.08)
    u = d / roof.length
    with c.at((0, 0, -d / 2), yaw=FRONT):
        top = lambda x: roof.height(-x, u) - 0.15
        boards(c, -w / 2, w / 2, lambda x: portal_top(x) if abs(x) < 3.5 else y0, top, 'planks_deck', 0.46, 0.1, 9, holes=((-1.25, 1.25, 6.35, 8.85),), peak=0)
        path = [(-3.6, y0, 0.18), (-3.6, y0 + 2.0, 0.18)] + [(-3.6 * math.cos(math.pi * i / 14), portal_top(-3.5 * math.cos(math.pi * i / 14)) + 0.04, 0.18) for i in range(15)] + [(3.6, y0 + 2.0, 0.18), (3.6, y0, 0.18)]
        c.path_beam(path, 0.6, 0.76, TIMBER, 0.12, up=(0, 0, 1))
        for i in range(7):
            a = math.pi * (i + 1) / 8
            x = -3.62 * math.cos(a)
            rivet(c, (x, portal_top(-3.5 * math.cos(a)) + 0.04, 0.56), (0, 0, 1), 0.12, GOLD)
        for s in (-1, 1):
            x = s * 4.5
            tall = top(4.42 * 1.1) - 0.1
            carve(c, (x, -0.1, 0.3), [(0, 1.3), (0.7, 1.3), (0.86, 0.94), (tall - 1.2, 0.84), (tall - 1.1, 1.06), (tall - 0.66, 1.06), (tall - 0.56, 0.84), (tall, 0.9)], TIMBER)
            for y in (0.95, tall - 1.0):
                carve(c, (x, y, 0.3), [(0, 1.12), (0.22, 1.12)], GOLD, caps=(True, True))
            c.block((1.6, 0.6, 1.5), ROCK, 0.14, 0.04, (x, 0.08, 0.3), rotation(0.05 * s), scale=2.0)
        beam_ = [(x, y0 + 4.9 + 0.75 * (1 - (x / 3.9) ** 2), 0.26) for x in np.linspace(-3.9, 3.9, 9)]
        c.path_beam(beam_, 0.5, 0.62, TIMBER, 0.1, up=(0, 0, 1))
        for s in (-1, 1):
            brace(c, (s * 1.7, y0 + 5.9, 0.2), (s * 3.2, top(3.3) - 0.35, 0.2), 0.34, 0.5, TIMBER, 5, up=(-s * 0.7, 0.7, 0))
            shield(c, (s * 2.75, y0 + 6.35, 0.42), rotation(s * 0.12), 0.62, 'planks_red', 'planks_white', GOLD, 4, True)
        porthole(c, 0, 7.6, 1.15, z=0.14, w=0.3, depth=0.42, n=22, spokes=4)
        c.beam((-1.9, 9.2, 0.24), (1.9, 9.2, 0.24), 0.4, 0.42, TIMBER, 0.07)
        shield(c, (0, 10.35, 0.36), np.eye(3), 0.82, 'matte_black', 'matte_black', 'planks_white', 4, False)
    with c.at((0, 0, d / 2), yaw=BACK):
        boards(c, -w / 2, w / 2, y0, lambda x: roof.height(x, u) - 0.15, 'planks_deck', 0.7, 0.1, 19, peak=0)
        c.beam((-3.7, y0 + 5.0, 0.2), (3.7, y0 + 5.0, 0.2), 0.5, 0.56, TIMBER, 0.08)
        porthole(c, 0, 7.6, 0.8, z=0.1, w=0.24, depth=0.3, n=16, spokes=3)
    with c.at((0, 0, d / 2 - 0.12), yaw=FRONT):
        boards(c, -w / 2, w / 2, y0, lambda x: roof.height(-x, u) - 0.15, (PALE, BRIGHT), 0.8, 0.06, 29, peak=0)
    frames = np.linspace(-d / 2, d / 2, 7)
    paints = ('planks_red', 'planks_blue', 'planks_yellow', 'planks_green', 'planks_red', 'planks_blue')
    for s, yaw in ((1, RIGHT), (-1, LEFT)):
        with c.at((s * w / 2, 0, 0), yaw=yaw):
            boards(c, -d / 2, d / 2, y0, y0 + wall + 0.15, 'planks_deck', 0.7, 0.1, 40 + s)
            c.beam((-d / 2, y0 + 0.14, 0.14), (d / 2, y0 + 0.14, 0.14), 0.4, 0.4, TIMBER, 0.06, segments=4, wobble=0.03)
            for i, z in enumerate((frames[:-1] + frames[1:]) / 2):
                if i % 2:
                    porthole(c, z, y0 + 1.6, 0.5, z=0.1, w=0.18, spokes=2)
                else:
                    shield(c, (z, y0 + 1.55, 0.3), rotation(0, -0.12), 0.72, paints[i if s > 0 else 5 - i], 'planks_white', IRON, 4, True)
        with c.at((s * (w / 2 - 0.1), 0, 0), yaw=-yaw):
            boards(c, -d / 2, d / 2, y0, y0 + wall + 0.4, (PALE, BRIGHT), 1.2, 0.05, 50 + s)
        for z in frames:
            k = z / (roof.length / 2)
            foot = np.array([s * (w / 2 + 1.75), -0.2, z])
            head_ = np.array([s * (w / 2 + 0.55), roof.height(w / 2 + 0.9, k) - 0.35, z])
            c.beam(foot, head_, 0.56, 0.6, TIMBER, 0.1, up=(0, 0, 1), taper=0.8)
            c.block((1.1, 0.7, 1.0), ROCK, 0.14, 0.05, foot + (0, 0.25, 0), rotation(z), scale=2.0)
            c.beam((s * (w / 2 + 0.05), y0 + 1.7, z), (s * (w / 2 + 1.2), y0 + 1.25, z), 0.3, 0.32, TIMBER, 0.05)
    for z in frames[1:-1]:
        k = z / (roof.length / 2)
        top = roof.height(3.6, k) - y0 - 0.3
        for s in (-1, 1):
            column(inner, s * 3.9, z, top, 0.54)
            brace(inner, (s * 3.7, y0 + top - 2.2, z), (s * 1.5, y0 + top + 0.55, z), 0.34, 0.5, TIMBER, 4, up=(-s * 0.6, 0.8, 0))
        c.beam((-3.65, y0 + top - 0.05, z), (3.65, y0 + top - 0.05, z), 0.42, 0.5, TIMBER, 0.07, segments=2, bow=0.35)
        c.beam((0, y0 + top + 0.4, z), (0, roof.height(0, k) - 0.3, z), 0.38, 0.38, TIMBER, 0.05, up=(0, 0, 1))
    n = 15
    for i in range(n):
        x = -w / 2 + 0.1 + (w - 0.2) * (i + 0.5) / n
        c.beam((x, y0 - 0.04, -d / 2 - 0.35), (x, y0 - 0.04, d / 2 - 0.1), (w - 0.2) / n - 0.02, 0.09, DECK, 0.0, dark=c.rng.uniform(0, 0.12))
    return roof


def hearth(c, z=3.6, w=1.5, l=4.6):
    with c.at((0, DECK_Y, z)):
        for yaw, run, reach in ((FRONT, w, l), (BACK, w, l), (RIGHT, l, w), (LEFT, l, w)):
            with c.at((0, 0, 0), yaw=yaw):
                stones(c, lambda x, y, q: (x - run / 2, y, reach / 2 + q), run, 0.52, (0.5, 0.27), (ROCK, WARM), 0.09, seed=int(yaw * 10) + 5, scale=2.2)
        c.sheet([[(-w / 2, 0.42, -l / 2), (w / 2, 0.42, -l / 2)], [(-w / 2, 0.42, l / 2), (w / 2, 0.42, l / 2)]], 'gravel', flip=True, dark=np.full((2, 2), 0.7))
        for i in range(9):
            a = c.rng.uniform(-0.4, 0.4)
            q = -l / 2 + 0.6 + (l - 1.2) * i / 8
            c.log((-0.42 * math.cos(a), 0.5 + 0.1 * (i % 2), q - 0.4 * math.sin(a)), (0.42 * math.cos(a), 0.56 + 0.12 * (i % 3), q + 0.4 * math.sin(a)), 0.085, 0.07, 'bark', 6, lip=0.0, dark=0.5)
        for q in (-1, 1):
            for x in (-1, 1):
                c.beam((x * (w / 2 + 0.12), 0, q * (l / 2 - 0.5)), (x * (w / 2 + 0.02), 2.2, q * (l / 2 - 0.5)), 0.12, 0.12, IRON, 0.02, up=(0, 0, 1))
            c.beam((-w / 2 - 0.2, 2.15, q * (l / 2 - 0.5)), (w / 2 + 0.2, 2.15, q * (l / 2 - 0.5)), 0.1, 0.1, IRON, 0.0)
        c.tube([(0, 2.15, -l / 2 + 0.5), (0, 1.5, -l / 2 + 0.5)], 0.02, IRON, 4)
        c.lathe([(0.0, 0.86), (0.22, 0.9), (0.36, 1.08), (0.36, 1.3), (0.28, 1.42), (0.34, 1.46), (0.3, 1.46), (0.25, 1.38)], IRON, 12, (0, 0, -l / 2 + 0.5))


def chandelier(c, r=0.95):
    c.tube([(0, 0, 0), (0, -1.5, 0)], 0.022, IRON, 4)
    for i in range(4):
        a = TAU * i / 4
        c.tube([(0, -1.4, 0), (math.cos(a) * r, -2.15, math.sin(a) * r)], 0.016, IRON, 4)
    flat = rotation(0, -math.pi / 2)
    hoop(c, (0, -2.2, 0), r, 0.12, 0.1, TIMBER, 18, flat)
    hoop(c, (0, -2.2, 0), r + 0.075, 0.03, 0.14, IRON, 18, flat)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        candle(c, (math.cos(a) * r, -2.15, math.sin(a) * r), 0.17, 0.035)


def throne(c):
    y = DECK_Y
    c.block((3.4, 0.4, 2.0), BRIGHT, 0.08, 0.0, (0, y + 0.17, 12.6))
    for x in (-0.68, 0.68):
        post(c, (x, y + 0.2, 13.2), 2.6, 0.28, 'spire', foot=0, band=False, collar=False)
        c.beam((x, y + 1.0, 13.2), (x, y + 1.05, 12.2), 0.22, 0.2, TIMBER, 0.04)
        c.beam((x, y + 0.3, 12.35), (x, y + 1.0, 12.35), 0.2, 0.2, TIMBER, 0.04, up=(0, 0, 1))
    c.beam((-0.65, y + 0.8, 12.75), (0.65, y + 0.8, 12.75), 0.95, 0.24, 'planks_red', 0.06)
    with c.at((0, y + 0.8, 13.2), yaw=FRONT):
        boards(c, -0.58, 0.58, 0, lambda x: 1.6 + 0.4 * math.cos(x * 2.6), GOLD, 0.27, 0.1, 3, z=-0.04, peak=0)
        shield(c, (0, 1.3, 0.14), np.eye(3), 0.3, 'matte_black', 'matte_black', 'planks_white', 4, False)


def build(b, at, yaw):
    c, inner = Clay('casa longa', 7), Clay('casa longa: dentro', 8)
    with c.at(at, yaw=yaw), inner.at(at, yaw=yaw):
        roof = longhouse(c, inner)
        hearth(inner)
        throne(inner)
        bend = storybook(roof.top, 0.07, belly=0.0)
        c.warp(0, bend)
        inner.warp(0, bend)
        ramp(c)
    b.clay(c)
    b.clay(inner)
    place = lambda x, y, z: (at[0] + turned(yaw, x, y, z)[0], at[1] + y, at[2] + turned(yaw, x, y, z)[2])
    ring = Clay('lustre', 9)
    chandelier(ring)
    b.proto('lustre', ring, reach=120)
    for i, z in enumerate((-8.6, -1.0, 9.4)):
        b.mover(f'lustre{i}', ['lustre'], 'swing', at=place(0, roof.height(0, z / 16) - 1.0, z), yaw=yaw, angle=0.05, period=4.6 + i * 0.4, axis='z' if i % 2 else 'x', phase=i * 0.3)
    b.wall(at, yaw, 0, DECK_Y / 2 - 0.15, 0, (WIDE / 2 + 0.4, DECK_Y / 2 + 0.15, HALL / 2 + 0.35))
    b.wall(at, yaw, 0, DECK_Y - 0.36, -HALL / 2 - 2.2, (4.0, 0.2, 2.05), pitch=-math.atan2(DECK_Y, 3.8))
    for s in (-1, 1):
        b.wall(at, yaw, s * (WIDE / 2 + 0.9), 1.9, 0, (1.05, 1.9, HALL / 2 + 0.4))
        b.wall(at, yaw, s * 4.55, 2.5, -HALL / 2 - 0.2, (0.85, 2.5, 0.6))
        for z in np.linspace(-HALL / 2, HALL / 2, 7)[1:-1]:
            x, y, q = place(s * 3.9, 2.2, z)
            b.collider('cylinder', (x, y, q), radius=0.3, height=3.6, surface='wood')
    b.wall(at, yaw, 0, 3, HALL / 2, (WIDE / 2, 3, 0.3))
    b.wall(at, yaw, 0, DECK_Y + 0.26, 3.6, (0.82, 0.28, 2.35), surface='stone')
    b.wall(at, yaw, 0, DECK_Y + 1.0, 12.8, (1.7, 1.0, 1.0))
    for z in (2.2, 4.9):
        b.point('fire', place(0, DECK_Y + 0.55, z), size=1.0)
    b.point('smoke', place(0, roof.top + 1.6, 1.0), size=1.1)
    return roof, place


def crest(z):
    roof = fitted(HALL + 4.8, WIDE / 2 + 2.0, 9.4, WIDE / 2, DECK_Y + 3.2, lift=2.9, flare=0.3, tip=0.8, prow=2.4, power=2.4, sharp=1.75)
    return float(roof.raw(1, z / (roof.length / 2), 0)[1]) + 0.8


def ramp(c):
    z0, z1 = -HALL / 2 - 0.35, -HALL / 2 - 4.2
    n = 4
    for i in range(n):
        a, e = lerp(z0, z1, i / n), lerp(z0, z1, (i + 1) / n)
        ya, ye = DECK_Y * (1 - i / n), DECK_Y * (1 - (i + 1) / n)
        x = -4.1 - 0.12 * i
        while x < 4.1 + 0.12 * i - 0.05:
            w = min(c.rng.uniform(1.3, 2.3), 4.1 + 0.12 * i - x)
            if 4.1 + 0.12 * i - x - w < 0.6:
                w = 4.1 + 0.12 * i - x
            j = lambda: c.rng.uniform(-0.012, 0.004)
            v = [(x + 0.015, ya + j(), a - 0.012), (x + w - 0.015, ya + j(), a - 0.012), (x + w - 0.015, ye + j(), e + 0.012), (x + 0.015, ye + j(), e + 0.012)]
            low = [(p[0], p[1] - 0.1, p[2]) for p in v]
            c.raw(v + low, [(0, 1, 2, 3), (1, 0, 4, 5), (2, 1, 5, 6), (3, 2, 6, 7), (0, 3, 7, 4)], ROCK if c.rng.random() < 0.6 else WARM, 2.0, dark=c.rng.uniform(0, 0.18))
            x += w
    for s in (-1, 1):
        for i in range(5):
            z = lerp(z0 - 0.3, z1 + 0.2, i / 4)
            y = DECK_Y * (1 - (z - z0) / (z1 - z0))
            c.block((0.55, 0.75, 0.95), WARM if i % 2 else ROCK, 0.1, 0.05, (s * (4.5 + 0.1 * i), y - 0.12, z), rotation(c.rng.uniform(-0.2, 0.2)), scale=2.0)


def sample(b):
    build(b, (0, 0, 0), 0.0)
    return [('a', (-17, 4.2, -40), (0, 6.6, 0), 30), ('b', (4, 2.4, -22), (0, 4.2, 0), 26), ('c', (34, 16, 16), (0, 5, 0), 30)]
