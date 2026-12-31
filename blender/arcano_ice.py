from arcano_parts import *

AT = np.array((195.4, 16.4, -21.3))
FACE = math.radians(128)
WAY = np.array((math.cos(FACE), 0, math.sin(FACE)))
CIRCLE = AT + WAY * 10.0
COLD = '#7fe2ff'


def quartz(heap, base, tip, r, m='ice', seed=0, sides=6, shoulder=0.74, glow=0.5, foot=0.86):
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    dice = np.random.default_rng(seed + 100)
    way = unit(tip - base)
    side = unit(np.cross(way, SOUTH if abs(way[2]) < 0.9 else EAST))
    tall = np.cross(side, way)
    long = np.linalg.norm(tip - base)
    a = np.linspace(0, TAU, sides, endpoint=False) + dice.uniform(0, 1)
    wide = r * dice.uniform(0.86, 1.14, sides)
    ring = side * (np.cos(a) * wide)[:, None] + tall * (np.sin(a) * wide)[:, None]
    ends = long * shoulder + dice.uniform(-0.5, 0.5, sides) * r * 0.95
    off = (side * dice.uniform(-0.3, 0.3) + tall * dice.uniform(-0.3, 0.3)) * r
    rows, runs = [], []
    for t in (0, 0.12, 0.3, 0.55, 0.8, 1.0):
        rows.append(base + way * (ends * t)[:, None] + ring * (foot + (1 - foot) * min(1, t * 1.6)))
        runs.append(long * shoulder * t)
    for t in (0.5, 0.985):
        rows.append((rows[5] * (1 - t)) + (tip + off * (1 - t) * 0.6) * t)
        runs.append(long * (shoulder + (1 - shoulder) * t))
    rows = np.array(rows)
    h = np.repeat(np.array(runs) / long, sides + 1)
    dice2 = np.tile(np.r_[dice.uniform(0.55, 1.25, sides), 1.0], len(rows))
    shine = light(COLD) * (glow * (0.35 + 1.5 * np.clip(1 - h * 3.2, 0, 1) ** 1.5 + 1.7 * np.clip(h * 2.6 - 1.75, 0, 1)) * dice2)[:, None]
    loft(rows, m, heap, True, 3.0, glow=shine, angle=14, runs=runs)
    return tip


def snow(heap, at, sizes, m='snow_fresh', glow=0.0, n=10):
    piece = orb(at, sizes, n, max(5, n // 2 + 1))
    heap.put(piece, m, glow=light('#cfeaff', glow) if glow else None)


def ice(b):
    x, y, z = AT
    stone, trim = Heap('freeze'), Clay('freeze', 13)
    t = Trunk([(x, y - 1, z), (x, y + 2, z), (x + 0.3, y + 6, z - 0.1), (x + 0.1, y + 10, z - 0.2), (x - 0.1, y + 13, z - 0.2)], [(0, 4.5), (1.4, 4.25), (3, 3.95), (7, 3.5), (9.6, 3.35), (10.8, 3.5), (13, 3.0)], twist=0.5)
    cold = light(COLD)
    base = lambda p: cold * (0.5 * np.clip(1 - (p[:, 1] - y - 0.4) / 3.6, 0, 1) ** 1.4 + 0.5 * np.clip((p[:, 1] - y - 6.6) / 3.4, 0, 1) ** 2 + 0.05)[:, None]
    t.skin(stone, 'ice', 1.2, 12.4, 9, 1.4, 3.2, glow=base, angle=16)
    t.skin(stone, 'concrete_light', 0.0, 2.0, 18, 0.7, 4.0, lift=lambda s: 0.5 - 0.16 * np.maximum(0, s - 1.2))
    t.belt(stone, 'snow_fresh', 2.05, 0.3, 26, 6, 0.24, 0.3)
    for s, size, m in ((6.55, 0.2, 'concrete_light'), (9.5, 0.26, 'metal_gold')):
        t.belt(stone, m, s, size, 24, 6, 0.1)
    dice = np.random.default_rng(6)

    deck = 10.4
    a = np.linspace(0, TAU, 27, endpoint=False)
    loft([t.surface(deck, a, k) + UP * h for k, h in ((-0.3, 0.0), (1.05, 0.0), (1.2, -0.18), (1.0, -0.5), (0.2, -1.05))], 'concrete_light', stone, True, 3.0, core=t.centre(deck) - UP * 0.5)
    for k in range(27):
        q = TAU * (k + 0.5) / 27
        if abs((q - math.radians(222) + math.pi) % TAU - math.pi) < 0.32:
            continue
        tall = (1.0, 1.75, 1.25, 2.3, 1.1, 1.5)[k % 6] * dice.uniform(0.85, 1.15)
        p = t.surface(deck, q, 0.9)
        out = unit((p - t.centre(deck)) * (1, 0, 1))
        way = unit(UP + out * dice.uniform(0.12, 0.3))
        trim.tube([p - UP * 0.1, p + way * tall * 0.35, p + way * tall], lambda w: max(0.012, 0.21 * (1 - w) ** 0.8), ('ice', 'concrete_light', 'glow_ice')[(k * 2) % 3] if k % 6 == 3 else ('ice', 'concrete_light')[k % 2], 6)

    hub = AT + UP * 9.0
    lean = {}
    cluster = (
        (-150, 0.35, 23.4, 1.95, 2.9, 'ice', 0.6), (-52, 0.9, 18.6, 1.5, 3.4, 'ice', 0.65), (24, 1.2, 14.6, 1.25, 4.4, 'concrete_light', 0.4),
        (168, 1.2, 16.2, 1.35, 4.8, 'ice', 0.6), (228, 1.3, 13.2, 1.15, 5.0, 'concrete_light', 0.4), (-96, 1.5, 11.0, 1.05, 5.4, 'ice', 0.6),
        (66, 1.9, 8.6, 0.85, 4.6, 'ice', 0.8), (190, 2.2, 7.0, 0.8, 4.6, 'ice', 0.8), (-20, 2.0, 7.6, 0.85, 5.0, 'ice', 0.7))
    for k, (turn, off, tall, r, spread, m, glow) in enumerate(cluster):
        d = np.array((math.cos(math.radians(turn)), 0, math.sin(math.radians(turn))))
        foot = hub + d * off - UP * (0 if k else 2)
        tip = hub + d * (off + spread * tall / 20) + UP * tall
        lean[k] = quartz(stone, foot, tip, r, m, k, 6 if k % 3 else 7, 0.76 if k else 0.8, glow)
    main = lean[0]
    for k, (turn, off, tall, r) in enumerate(((100, 2.4, 3.4, 0.36), (-70, 2.5, 4.6, 0.42), (205, 2.6, 4.2, 0.4), (10, 2.6, 3.8, 0.38), (150, 2.5, 3.0, 0.32))):
        d = np.array((math.cos(math.radians(turn)), 0, math.sin(math.radians(turn))))
        quartz(stone, hub + d * off + UP * 1.0, hub + d * (off + tall * 0.42) + UP * (1.2 + tall), r, 'glow_ice', 30 + k, 5, 0.7, 0)
    for k, (turn, out, tall, r, m) in enumerate(((-72, 4.6, 5.2, 0.8, 'ice'), (-52, 5.4, 3.0, 0.5, 'glow_ice'), (-88, 5.2, 3.6, 0.6, 'concrete_light'), (28, 4.7, 4.6, 0.72, 'ice'), (45, 5.3, 2.6, 0.42, 'glow_ice'), (222, 4.7, 4.4, 0.7, 'ice'), (238, 5.4, 2.6, 0.44, 'glow_ice'), (-15, 4.8, 3.4, 0.6, 'concrete_light'))):
        q = math.radians(turn)
        d = np.array((math.cos(q), 0, math.sin(q)))
        p = AT + d * out
        p[1] = float(b.ground(p[0], p[2])) - 0.5
        quartz(stone, p, p + d * tall * 0.42 + UP * (tall + 0.5), r, m, 50 + k, 6, 0.72, 0.8 if m != 'glow_ice' else 0)

    globe = hub + WAY * 3.9 + UP * 5.2
    R = 3.2
    trim.lathe([(0.35, -R - 2.6), (0.7, -R - 1.7), (0.95, -R - 0.9), (1.5, -R - 0.05), (2.0, -R + 0.42), (2.3, -R + 0.8), (2.2, -R + 0.95), (1.7, -R + 0.8)], 'concrete_light', 16, globe)
    trim.lathe([(2.2, -R + 0.72), (2.46, -R + 0.8), (2.46, -R + 1.0), (2.16, -R + 1.08)], 'metal_gold', 16, globe)
    scene = Heap('globo')
    floor_ = globe - UP * 0.95
    snow(scene, floor_ - UP * 1.02, (2.62, 1.3, 2.62), glow=0.35, n=18)
    toy = Clay('casinha', 4)
    yaw = yaw_of(WAY[0], WAY[2])
    with toy.at(floor_ + (0.1, 0.12, 0), yaw + 0.25, scale=1.25):
        toy.block((1.25, 1.0, 1.0), 'plaster_warm', 0.05, 0.02, (0, 0.42, 0))
        for s in (-1, 1):
            toy.block((0.95, 0.13, 1.35), 'roof_clay', 0.03, 0, (s * 0.38, 1.12, 0), basis_of(s * 0.72))
            toy.block((0.85, 0.12, 1.3), 'snow_fresh', 0.04, 0, (s * 0.4, 1.23, 0), basis_of(s * 0.72))
        toy.block((0.2, 0.55, 0.2), 'brick_red', 0.03, 0, (0.36, 1.4, 0.2))
        toy.slab(arch(0.34, 0.6, 5), 0.06, 'planks_brown', 0.01, np.stack([-EAST, UP, -SOUTH], 1), (0, 0.02, -0.5), back=False)
        for s in (-1, 1):
            toy.slab(circle(0.15, 8), 0.06, 'glow_star', 0.01, np.stack([-EAST, UP, -SOUTH], 1), (s * 0.4, 0.55, -0.5), back=False)
    side = np.array((-WAY[2], 0, WAY[0]))
    for d, h in ((side * 1.65 + WAY * 0.1, 2.0), (-side * 1.55 - WAY * 0.5, 2.4), (side * 0.85 - WAY * 1.4, 1.8), (-side * 1.6 + WAY * 0.8, 1.3)):
        p = floor_ + d - UP * 0.12
        toy.log(p - UP * 0.1, p + UP * h * 0.3, 0.07, 0.06, 'bark', 6)
        for k in range(3):
            q = p + UP * h * (0.22 + 0.24 * k)
            toy.lathe([(0.46 * h / 1.6 * (1 - k * 0.24), 0), (0.02, h * 0.36)], 'hedge' if k < 2 else 'snow_fresh', 8, q)
    glass = Heap('globo_vidro')
    glass.put(orb(globe, R, 22, 14), 'glass_clear')
    flakes = Clay('neve_globo', 8)
    for k in range(34):
        d = unit(dice.normal(size=3)) * R * dice.uniform(0.35, 0.86)
        if d[1] < -1.0:
            d[1] = -d[1]
        flakes.block((0.09, 0.09, 0.09), 'led_white', 0.0, 0.0, d, basis_of(k))
    b.model('neve_globo', flakes, reach=110, shadow=False)
    b.mover('neve_globo', ['neve_globo'], 'spin', at=rounded(globe), axis='y', speed=0.55, steady=True)
    for turn, tall, r in ((-66, 4.4, 0.52), (68, 4.0, 0.48), (-92, 5.8, 0.62), (94, 5.4, 0.6)):
        q = FACE + math.radians(turn)
        d = np.array((math.cos(q), 0, math.sin(q)))
        p = globe - UP * (R + 1.2) + d * 1.1 - WAY * 0.4
        quartz(stone, p, p + d * (tall * 0.5) + UP * tall, r, 'ice', 80 + turn, 6, 0.72, 0.8)

    big = Clay('flocos', 5)
    for k, (turn, out, up_, size) in enumerate(((20, 6.6, 12.5, 1.25), (140, 7.4, 17.5, 1.0), (250, 6.4, 20.5, 1.35), (310, 7.2, 14.5, 0.85), (80, 5.6, 24.0, 0.9))):
        q = math.radians(turn)
        d = np.array((math.cos(q), 0, math.sin(q)))
        p, frame = d * out + UP * up_, stand(yaw_of(d[0], d[2]), 0.2 * (-1) ** k, 0.3 * k)
        flake(big, p, frame, size)
    b.model('flocos', big, reach=900, shadow=False)
    b.mover('flocos', ['flocos'], 'spin', at=rounded(AT + UP * 0.22), axis='y', speed=0.16, steady=True)

    floor = y + 2.25
    seat = podium(b, trim, t, FACE, floor, m='concrete_light', top='snow_packed')
    s_door = floor + 0.05 - (y - 1)
    door(trim, t.basis(s_door, FACE, 0.05, 1.0), 1.7, 2.9, 'planks_dark', 'snow_packed', 'metal_gold')
    for s, a_, w, h, kind in ((5.6, 62, 1.0, 1.8, 'arch'), (5.7, 196, 1.0, 1.8, 'arch'), (8.0, 92, 0.95, 1.6, 'arch'), (8.0, 166, 0.95, 1.6, 'arch'), (8.0, 20, 0.95, 1.6, 'arch'), (5.6, -40, 1.0, 1.8, 'arch'), (7.9, 260, 0.95, 1.6, 'arch')):
        window(trim, t.basis(s, math.radians(a_), 0.05), w, h, 'window_warm', 'snow_packed', 'concrete_light', kind)
    p, out, up, sd = t.spot(8.15, FACE, 0.62)
    out = unit(out * (1, 0, 1))
    yaw = yaw_of(out[0], out[2])
    frame = stand(yaw, 0, 0.05)
    board(trim, p, frame, 4.0, 1.25, 'planks_dark', 'metal_gold', seed=8)
    letters(b, 'FREEZE', p + out * 0.09, yaw, 0.95, 'glow_ice', tilt=0.05)
    for k in range(9):
        q = p + frame[:, 0] * (-1.8 + k * 0.45) + frame[:, 1] * 0.6 - out * 0.1
        tall = (0.5, 0.9, 0.65, 1.15, 0.55)[k % 5]
        trim.tube([q, q + UP * tall], lambda w: max(0.01, 0.12 * (1 - w)), 'ice', 6)

    stair(trim, AT, 5.2, FACE - math.radians(84), FACE - math.radians(35), y - 0.06, floor, 6, 1.5, 'concrete_light')
    fall = [t.surface(deck, FACE - math.radians(100), 0.7) + UP * 0.2, t.surface(deck - 0.5, FACE - math.radians(98), 1.5), t.surface(7.6, FACE - math.radians(94), 1.25), t.surface(5.0, FACE - math.radians(86), 1.75)]
    for turn, r, h in ((76, 6.45, 2.95), (58, 6.7, 2.2), (42, 6.75, 1.25), (30, 7.1, 0.35)):
        q = FACE - math.radians(turn)
        fall.append(np.array((x + math.cos(q) * r, y + h, z + math.sin(q) * r)))
    path = flow(fall, 0.42)
    way = unit(np.gradient(path, axis=0))
    s = measure(path) / measure(path)[-1]
    out_ = unit((path - AT) * (1, 0, 1))
    up_ = unit(np.cross(way, np.cross(UP, way) + 1e-6))
    up_ = np.where((s < 0.55)[:, None], unit(out_ - way * (out_ * way).sum(1)[:, None]), unit(UP - way * way[:, 1:2]))
    up_ = unit(up_ + 0)
    across = unit(np.cross(way, up_))
    q = np.linspace(0, TAU, 14, endpoint=False)
    wide = np.interp(s, (0, 0.2, 0.5, 0.9, 1), (0.95, 0.85, 0.72, 0.62, 0.95))
    rows = []
    for k in range(len(path)):
        rip = 1 + 0.14 * np.cos(q * 5 + k * 0.35) + 0.06 * np.sin(q * 3 - k * 0.8)
        rows.append(path[k] + across[k] * (np.cos(q) * wide[k] * rip)[:, None] + up_[k] * (np.sin(q) * 0.42 * rip)[:, None])
    loft(rows, 'ice', stone, True, 2.0, (True, True), glow=cold * 0.35)
    foot = path[-1]
    for k in range(7):
        a_ = TAU * k / 7
        snow(stone, (foot[0] + math.cos(a_) * 0.9, float(b.ground(foot[0], foot[2])) + 0.1, foot[2] + math.sin(a_) * 0.9), (0.75, 0.42 + 0.12 * (k % 3), 0.75), glow=0.2)
    for k in range(5):
        a_ = TAU * k / 5 + 0.3
        p = foot + (math.cos(a_) * 0.6, -0.2, math.sin(a_) * 0.6)
        trim.tube([p, p + unit((math.cos(a_) * 0.5, 1, math.sin(a_) * 0.5)) * (0.9 + 0.3 * (k % 2))], lambda w: max(0.01, 0.17 * (1 - w)), 'ice', 6)
    b.shed(stone, scene, trim, toy)
    b.shed(glass, shadow=False)

    b.collider('cylinder', (x, y + 4, z), radius=4.2, height=9.5)
    b.point('mage', seat, yaw_of(WAY[0], WAY[2]), kind='ice')
    b.point('books', AT + UP * 13, 0.0, radius=7.6, height=9.0, count=9)
    b.lamp(globe + WAY * 3.6 + UP * 1.0, '#8fe6ff', 260, 0.6)
    b.lamp(hub + UP * 16 + WAY * 4.5, '#7fdcff', 700, 1.0)
    b.lamp(floor_ + UP * 1.6 + WAY * 2.0, '#ffd9a0', 60, 0.3)
    b.lamp(CIRCLE + UP * 3.6, '#7fdcff', 130, 0.6)
    b.lamp(seat + WAY * 0.8 + UP * 2.6, '#a8ecff', 60, 0.3)
    return t


def basis_of(turn):
    c, s = math.cos(turn), math.sin(turn)
    return np.array(((c, s, 0), (-s, c, 0), (0, 0, 1.0)))


def flake(clay, at, frame, r, m='glow_ice'):
    at = np.asarray(at, float)
    for k in range(6):
        a = TAU * k / 6
        d = frame[:, 0] * math.cos(a) + frame[:, 1] * math.sin(a)
        side = frame[:, 1] * math.cos(a) - frame[:, 0] * math.sin(a)
        clay.beam(at, at + d * r, r * 0.13, r * 0.1, m, 0, up=frame[:, 2])
        for t, w in ((0.48, 0.3), (0.74, 0.22)) if r > 1.1 else ((0.58, 0.32),):
            for s in (-1, 1):
                clay.beam(at + d * r * t, at + d * r * (t + w * 0.75) + side * s * r * w, r * 0.1, r * 0.08, m, 0, up=frame[:, 2])
