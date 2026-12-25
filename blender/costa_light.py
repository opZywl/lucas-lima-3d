from costa_gear import *

HOME = (240.0, 342.0)
WHITE, BLACK = 'plaster_white', 'matte_black'


def girth(y, low=1.66, high=17.6, foot=3.9, head=2.5):
    t = max(0.0, min(1.0, (y - low) / (high - low)))
    return head + (foot - head) * (1 - t) ** 1.7


def ring(p, m, r, y, w, h, seg=28, soft=0.0):
    path = [(r * math.cos(a), y, r * math.sin(a)) for a in np.linspace(0, math.tau, seg + 1)]
    p.timber(m, path, w, h, caps=False, soft=soft)


def tower_body(p, seg=28):
    p.lathe('stone_wall', [(5.9, -2.2), (5.6, 0.0), (5.3, 1.3)], seg, 0.006)
    p.lathe('stone_blocks', [(5.25, 1.24), (5.55, 1.26), (5.58, 1.56), (5.46, 1.66), (3.4, 1.66)], seg)
    levels = [1.66, 4.9, 8.2, 11.4, 14.5, 17.7]
    for i, (a, b) in enumerate(zip(levels, levels[1:])):
        dark = i % 2 == 1
        off = 0.05 if dark else 0.0
        rows = [(girth(y) + off, y) for y in np.linspace(a, b, 4)]
        if dark:
            rows = [(girth(a), a)] + rows + [(girth(b), b)]
        p.lathe(BLACK if dark else WHITE, rows, seg)
    p.lathe('stone_wall', [(girth(1.66) + 0.42, 1.6), (girth(1.66) + 0.36, 2.05), (girth(2.3) + 0.04, 2.35)], seg, 0.01)


def gallery(p, floor=18.2, seg=28, posts=14):
    r = girth(17.6)
    for k in range(posts):
        a = math.tau * (k + 0.5) / posts
        c, s = math.cos(a), math.sin(a)
        path = [(c * q, y, s * q) for q, y in ((r - 0.1, 15.3), (r + 0.34, 15.9), (r + 0.95, 16.9), (r + 1.75, 17.62), (r + 2.35, 17.9))]
        p.timber(DARK, path, 0.3, [0.34, 0.62, 0.6, 0.5, 0.34], up=(0, 1, 0), soft=0.3)
        p.beam(DARK, (c * (r + 2.12), 17.7, s * (r + 2.12)), (c * (r + 2.2), 19.5, s * (r + 2.2)), 0.24, taper=0.85, soft=0.3)
        p.block('metal_black', (0.34, 0.14, 0.34), (c * (r + 2.2), 19.44, s * (r + 2.2)), -a, taper=0.5, lids='t')
    p.lathe('planks_deck', [(r - 0.2, 17.92), (r + 2.45, 17.92), (r + 2.5, 18.2), (1.7, 18.2)], seg)
    ring(p, DARK, r + 2.48, 18.02, 0.16, 0.42, seg)
    ring(p, DARK, r + 2.17, 19.3, 0.16, 0.18, seg)
    ring(p, DARK, r + 2.15, 18.75, 0.1, 0.12, seg)
    for k in range(posts):
        a, b = math.tau * (k + 0.5) / posts, math.tau * (k + 1.5) / posts
        for u, v in ((18.3, 19.25), (19.25, 18.3)):
            p.beam(DARK, ((r + 2.15) * math.cos(a), u, (r + 2.15) * math.sin(a)), ((r + 2.15) * math.cos(b), v, (r + 2.15) * math.sin(b)), 0.08, 0.1, caps=False)


def lantern_room(p, floor=18.2, sides=10):
    r = 1.95
    angles = [math.tau * k / sides for k in range(sides)]
    p.lathe(BLACK, [(r, floor), (r, floor + 0.85), (r + 0.12, floor + 0.88), (r + 0.12, floor + 1.02), (r - 0.1, floor + 1.02)], sides)
    top = floor + 3.35
    for k, a in enumerate(angles):
        c, s = math.cos(a), math.sin(a)
        p.beam(DARK, (c * r, floor + 1.0, s * r), (c * r, top, s * r), 0.17, up=(c, 0, s), caps=False)
        b = angles[(k + 1) % sides]
        e, f = math.cos(b), math.sin(b)
        q = r - 0.04
        p.sheet('glass_clear', [[(c * q, floor + 1.0, s * q), (e * q, floor + 1.0, f * q)], [(c * q, top, s * q), (e * q, top, f * q)]], flip=True)
        p.beam('metal_black', (c * r, floor + 2.15, s * r), (e * r, floor + 2.15, f * r), 0.06, 0.07, caps=False)
    p.lathe(DARK, [(r - 0.12, top - 0.05), (r + 0.2, top - 0.05), (r + 0.34, top + 0.22), (r - 0.1, top + 0.22)], sides * 2)
    p.lathe('metal_gold', [(0.0, floor + 0.9), (0.62, floor + 1.0), (0.7, floor + 1.25), (0.5, floor + 1.32)], 14)
    p.lathe('led_white', [(0.0, floor + 1.45), (0.34, floor + 1.65), (0.4, floor + 2.1), (0.34, floor + 2.6), (0.0, floor + 2.8)], 10)
    p.lathe('glass_clear', [(0.5, floor + 1.32), (0.86, floor + 1.75), (0.92, floor + 2.12), (0.86, floor + 2.5), (0.5, floor + 2.95)], 14)
    p.lathe('metal_gold', [(0.5, floor + 2.9), (0.6, floor + 3.05), (0.0, floor + 3.2)], 14)
    with p.at((0, top + 0.14, 0)):
        cone_roof(p, 3.15, 0.0, 4.5, 16, 6, tip=1.1)
        p.lathe('metal_gold', [(0.0, 5.75), (0.2, 5.6), (0.24, 5.42), (0.18, 5.25), (0.1, 5.2)], 10)
        p.beam('metal_black', (0, 5.5, 0), (0, 7.4, 0), 0.07, taper=0.6)
    return floor + 2.1, top + 7.3


def entrance(p):
    r = girth(2.6)
    with p.at((0, 1.66, -r - 0.12)):
        p.block('stone_blocks', (2.5, 3.2, 1.0), (0, -0.05, 0.42), lids='')
        door(p, 1.4, 2.4, 'planks_red')
        roof = Roof(1.35, 1.1, 2.75, 4.0, over=0.45, horn=0.35, flare=1.5)
        with p.at((0, 0.1, -0.2)):
            shingles(p, roof, rows=4, segs=2, lip=0.1)
            for end in (-1, 1):
                gable(p, roof, end, w=0.14, h=0.3, reach=0.75)
            for side in (-1, 1):
                p.timber(DARK, [(side * 1.05, 1.55, 0.3), (side * 1.12, 1.9, -0.25), (side * 1.2, 2.72, -0.75)], 0.18, 0.22, up=(1, 0, 0), soft=0.3)
    for i in range(6):
        y = 1.66 - 0.277 * (i + 1)
        p.block('stone_blocks', (2.9 + 0.12 * i, 0.277 + (1.5 if i == 5 else 0.6), 0.44), (0, y - (1.5 if i == 5 else 0.6), -5.35 - 0.36 * i), p.rng.uniform(-0.02, 0.02), lids='t')
    for side in (-1, 1):
        p.block('stone_wall', (0.55, 2.0, 2.4), (side * 1.85, -0.9, -6.1), taper=0.94, lids='t')
        p.block('stone_blocks', (0.72, 0.16, 2.6), (side * 1.85, 1.1, -6.1), taper=0.95, lids='tb')


def windows(p):
    for a, y in ((0.7, 5.9), (2.5, 6.2), (-1.4, 9.2), (0.35, 12.3), (3.0, 12.7), (1.9, 9.6), (-0.4, 14.9), (-2.2, 14.9)):
        r = girth(y + 0.5)
        with p.at((-math.sin(a) * (r - 0.02), y, -math.cos(a) * (r - 0.02)), yaw=a, pitch=0.05):
            window(p, 0.78, 1.15, deep=0.2)
            for side in (-1, 1):
                p.beam(DARK, (side * 0.85, 1.12, -0.34), (0, 1.62, -0.36), 0.2, 0.16, up=(0, 0, 1))


def lighthouse(b):
    y = b.ground(*HOME)
    p = Pile(201)
    with p.at((HOME[0], y, HOME[1])):
        tower_body(p)
        gallery(p)
        lamp, tip = lantern_room(p)
        entrance(p)
        windows(p)
        for k, a in enumerate((2.2, 3.4, 4.3)):
            barrel(p, (5.0 * math.cos(a) * 0.86, 1.66, 5.0 * math.sin(a) * 0.86))
    b.add(p.objects('farol', 46), slice=0)
    b.point('beam', (HOME[0], y + lamp, HOME[1]))
    b.point('flag', (HOME[0], y + tip, HOME[1]), 0.6, width=2.6, height=0.9, color='#1f1d1c', style='pennant')
    b.point('perch', (HOME[0] + 4.3, y + 19.5, HOME[1] + 2.0), 2.2)
    b.collider('cylinder', (HOME[0], y + 4, HOME[1]), radius=5.6, height=8.0)
    b.collider('box', (HOME[0], y + 0.4, HOME[1] - 6.3), half=(2.2, 0.9, 1.4))
    return p.triangles


def cottage(b, at=(227.6, 344.0)):
    yaw = facing(0.80, -0.60)
    y = b.ground(*at)
    p = Pile(203)
    with p.at((at[0], y - 0.06, at[1]), yaw):
        made = hut(p, 6.6, 9.0, 2.7, 5.2, cover='turf', base=0.5, horn=1.4, skin=WHITE, depth=2.6, windows=2)
        for side in (-1, 1):
            for x, z, s in ((side * 1.55, -4.95, 0.9),):
                p.block(PALE, (1.15, 0.36, 0.42), (x + side * 0.45, 1.05, z), lids='tb')
        logs(p, (3.75, 0.0, 1.5), math.pi / 2)
        for k in range(3):
            barrel(p, (-3.95, 0.0, -1.4 + k * 0.95), 0.38, 0.95)
        with p.at((3.9, 0, -3.1), -0.4):
            p.beam(DARK, (0, 0, 0), (0.5, 2.3, 0), 0.07, caps=False)
            p.beam(DARK, (0.4, 0, 0.2), (0.62, 2.1, 0.1), 0.06, caps=False)
        front = p.world((0, 0, -7.2))
        lamp = p.world((1.15, 2.95, -5.35))
    b.add(p.objects('casa do faroleiro', 40), slice=0)
    for at_ in made.smoke:
        b.point('smoke', at_, size=0.9)
    b.collider('box', (at[0], y + 2.2, at[1]), half=(3.75, 2.6, 4.95), yaw=yaw)
    b.place('lanterna', lamp, yaw)
    return p.triangles


def logs(p, at, yaw, rows=4, wide=2.6):
    with p.at(at, yaw):
        for k in range(rows):
            n = 8 - k
            for i in range(n):
                x = (i - (n - 1) / 2) * wide / 8
                r = 0.155 * p.rng.uniform(0.85, 1.08)
                y = 0.16 + k * 0.27
                p.tube('bark', [(x, y, -0.55 + p.rng.uniform(-0.05, 0.05)), (x, y, 0.55)], r, 6)
                with p.at((x, y, -0.55), pitch=-math.pi / 2):
                    p.plate('wood_plain', [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, math.tau, 6, endpoint=False)], 0.0)


def seat(b):
    p = Pile(205)
    for x in (-0.85, 0.85):
        p.timber(DARK, [(x, 0, -0.32), (x, 0.42, -0.26)], 0.16, 0.2, up=(0, 0, 1), soft=0.3)
        p.timber(DARK, [(x, 0, 0.34), (x, 0.45, 0.24), (x, 0.8, 0.34), (x, 1.12, 0.5)], 0.15, [0.2, 0.2, 0.17, 0.12], up=(0, 0, 1), soft=0.3)
        p.beam(DARK, (x, 0.38, -0.34), (x, 0.38, 0.3), 0.12, 0.12, caps=True)
    for z in (-0.22, 0.0, 0.2):
        p.block(PALE, (2.25, 0.07, 0.19), (0, 0.44, z), p.rng.uniform(-0.008, 0.008), lids='tb')
    for y, z in ((0.72, 0.27), (0.96, 0.38)):
        p.block(PALE, (2.3, 0.18, 0.06), (0, y, z), pitch=0.38, lids='tb')
    b.proto('banco_costa', p.objects('banco_costa'), [{'shape': 'box', 'at': (0, 0.5, 0.05), 'half': (1.1, 0.5, 0.4), 'surface': 'wood'}], reach=240, slice=0)


def light_post(b):
    p = Pile(207)
    p.block('stone_wall', (0.62, 0.5, 0.62), (0, -0.15, 0), taper=0.8, lids='t')
    p.beam(DARK, (0, 0, 0), (0, 3.5, 0), 0.24, taper=0.8, soft=0.3)
    p.timber(DARK, [(0, 2.6, 0), (0, 3.05, -0.35), (0, 3.3, -0.8), (0, 3.28, -1.15), (0, 3.1, -1.22)], 0.13, [0.2, 0.19, 0.16, 0.13, 0.1], up=(1, 0, 0), soft=0.3, turn=[math.pi / 2] * 5)
    for y in (0.7, 2.45):
        p.block('metal_black', (0.29, 0.09, 0.29), (0, y, 0), lids='')
    b.proto('poste_lanterna', p.objects('poste_lanterna'), [{'shape': 'cylinder', 'at': (0, 1.5, 0), 'radius': 0.2, 'height': 3.0, 'surface': 'wood'}], slice=0)


def light(b, x, z, yaw, lift=0.0, y=None):
    y = b.ground(x, z) if y is None else y
    b.place('poste_lanterna', (x, y + lift, z), yaw)
    b.place('lanterna', (x - math.sin(yaw) * 1.18, y + lift + 3.1, z - math.cos(yaw) * 1.18), yaw)


def cliff_fence(b, points, seed=211):
    p = Pile(seed)
    line = even([(x, 0, z) for x, z in points], 2.5)
    heads = []
    for x, _, z in line:
        y = b.ground(x, z)
        lean = p.rng.uniform(-0.05, 0.05), p.rng.uniform(-0.05, 0.05)
        p.beam(DARK, (x, y - 0.5, z), (x + lean[0], y + 1.12 + p.rng.uniform(-0.04, 0.1), z + lean[1]), 0.21, taper=0.82, soft=0.3)
        heads.append(np.array((x + lean[0], y + 0.98, z + lean[1])))
    for a, c in zip(heads, heads[1:]):
        for drop in (0.0, 0.46):
            sag = p.rng.uniform(-0.05, 0.03)
            d = unit(c - a) * 0.16
            p.timber(PALE, [a - d - (0, drop, 0), (a + c) / 2 - (0, drop - sag, 0), c + d - (0, drop + p.rng.uniform(-0.03, 0.03), 0)], 0.075, 0.15)
    b.add(p.objects('cerca da falesia'), slice=0)
    for a, c in zip(heads[::2], heads[2::2] + ([heads[-1]] if len(heads) % 2 == 0 else [])):
        d = c - a
        flat = math.hypot(d[0], d[2])
        if flat < 0.1:
            continue
        b.collider('box', tuple((a + c) / 2 - (0, 0.45, 0)), half=(0.08, 0.6, flat / 2), yaw=math.atan2(d[0], d[2]), pitch=-math.atan2(d[1], flat), surface='wood')


def flight(p, ground, a, c, width=2.0, rail=True, legs=3.2):
    a, c = np.array(a, float), np.array(c, float)
    d = c - a
    flat = math.hypot(d[0], d[2])
    yaw = math.atan2(d[0], d[2])
    side = np.array([math.cos(yaw), 0, -math.sin(yaw)]) * width / 2
    n = max(2, int(round(abs(d[1]) / 0.24)))
    for q in (-1, 1):
        p.beam(DARK, a + side * q - (0, 0.18, 0), c + side * q - (0, 0.18, 0), 0.16, 0.42)
    for i in range(n):
        m = a + d * (i + 0.5) / n
        p.block(PALE, (width + 0.1, 0.08, flat / n * 1.18), (m[0], m[1] - 0.04, m[2]), yaw + p.rng.uniform(-0.01, 0.01), lids='tb')
    k = max(1, int(round(flat / legs)))
    for q in (-1, 1):
        heads = []
        for i in range(k + 1):
            m = a + d * i / k + side * q * 1.06
            low = min(ground(m[0], m[2]) - 0.5, m[1] - 0.6)
            p.beam(DARK, (m[0], max(low, -4), m[2]), (m[0], m[1] + 1.1, m[2]), 0.2, taper=0.9, soft=0.3)
            heads.append(m + (0, 1.0, 0))
        for u, v in zip(heads, heads[1:]):
            p.beam(DARK, u, v, 0.09, 0.14, caps=False)
            p.beam(DARK, u - (0, 0.5, 0), v - (0, 0.5, 0), 0.07, 0.11, caps=False)


def landing(p, ground, at, yaw, w=3.0, d=3.0):
    with p.at(at, yaw):
        n = int(d / 0.34)
        for i in range(n):
            p.block(PALE, (w + p.rng.uniform(-0.06, 0.1), 0.09, d / n * 0.95), (0, -0.09, -d / 2 + d * (i + 0.5) / n), lids='tb')
        for x in (-w / 2 + 0.15, w / 2 - 0.15):
            p.beam(DARK, (x, -0.25, -d / 2), (x, -0.25, d / 2), 0.2, 0.28)
            for z in (-d / 2 + 0.2, d / 2 - 0.2):
                gx, gy, gz = p.world((x, 0, z))
                p.beam(DARK, (x, max(ground(gx, gz) - at[1] - 0.5, -8), z), (x, -0.2, z), 0.28, caps=False)


def yard(b):
    g = b.ground
    cliff_fence(b, [(221.5, 351.5), (226.5, 356.2), (233, 359.6), (241, 360.6), (249, 358.6), (256, 354), (260.5, 347.5), (262.5, 340), (262, 332)])
    b.place('banco_costa', b.on(251.5, 353.2), facing(0.55, 0.83))
    b.place('banco_costa', b.on(232.5, 356.2), facing(-0.35, 0.94))
    b.place('banco_costa', b.on(257.2, 340.5), facing(1.0, 0.1))
    for x, z, yaw in ((233.8, 327.5, facing(1, 0.2)), (249.2, 331.5, facing(-1, 0.1)), (247.5, 350.5, facing(0.3, 1)), (222.8, 349.6, facing(-0.6, 0.8))):
        light(b, x, z, yaw)
    p = Pile(213)
    for i in range(13):
        x, z = 240.6 + p.rng.uniform(-0.75, 0.75), 334.6 - i * 0.42 + p.rng.uniform(-0.1, 0.1)
        ring_ = [(x + p.rng.uniform(0.32, 0.5) * math.cos(a), z + p.rng.uniform(0.24, 0.36) * math.sin(a)) for a in np.linspace(0, math.tau, 6, endpoint=False)]
        y = max(g(*q) for q in ring_) + 0.03
        p.plate('stone_blocks', ring_, y)
        for (x0, z0), (x1, z1) in zip(ring_, ring_[1:] + ring_[:1]):
            p.sheet('stone_blocks', [[(x0, y - 0.25, z0), (x1, y - 0.25, z1)], [(x0, y, z0), (x1, y, z1)]], flip=True)
    line(p, g, (221.2, 340.2), (225.2, 335.4))
    b.add(p.objects('patio do farol'), slice=0)
    q = Pile(215)
    flight(q, g, (223.6, g(223.6, 350.0) + 0.05, 350.0), (215.2, 9.3, 352.4))
    landing(q, g, (213.9, 9.3, 352.8), 0.0, 3.2, 3.4)
    flight(q, g, (213.4, 9.3, 354.6), (211.8, 1.62, 364.2))
    b.add(q.objects('escada do porto'), slice=0)
    b.collider('box', (219.6, 12.2, 351.2), half=(1.1, 3.6, 4.6), yaw=math.pi / 2, surface='wood')
    return p.triangles + q.triangles


def line(p, g, a, c):
    ya, yc = g(*a), g(*c)
    for x, y, z in ((a[0], ya, a[1]), (c[0], yc, c[1])):
        p.beam(DARK, (x, y - 0.4, z), (x, y + 2.1, z), 0.14, taper=0.85, soft=0.3)
        p.beam(DARK, (x - 0.35, y + 2.0, z - 0.3), (x + 0.35, y + 2.0, z + 0.3), 0.1)
    top_a, top_c = np.array((a[0], ya + 2.02, a[1])), np.array((c[0], yc + 2.02, c[1]))
    way = sagging(top_a, top_c, 0.22, 10)
    p.tube(ROPE, way, 0.018, 3)
    d = unit(top_c - top_a)
    for i, (t0, t1, m, h) in enumerate(((0.12, 0.32, 'cloth_white', 1.15), (0.38, 0.52, 'cloth_blue', 0.9), (0.57, 0.86, 'canvas', 1.3))):
        rows = []
        for v in np.linspace(0, 1, 4):
            rows.append([way[0] + (top_c - top_a) * t + (0, -0.22 * 4 * t * (1 - t) - h * v, 0) + np.array([-d[2], 0, d[0]]) * 0.16 * math.sin(v * 2.2 + t * 14) * v for t in np.linspace(t0, t1, 5)])
        p.sheet(m, rows)
        p.sheet(m, rows, flip=True)


def headland(b):
    seat(b)
    light_post(b)
    made = [lighthouse(b), cottage(b), yard(b)]
    log(f'farol {made[0]}, casa {made[1]}, patio {made[2]} triangulos')
