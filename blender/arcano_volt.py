from arcano_parts import *

AT = np.array((161.5, 16.2, -19.5))
FACE = math.radians(31)
CIRCLE = AT + np.array((math.cos(FACE), 0, math.sin(FACE))) * 10.7


def bolt(clay, a, b, wide, m, seed=0, kinks=5, wild=0.28, thin=0.35):
    a, b = np.asarray(a, float), np.asarray(b, float)
    dice = np.random.default_rng(seed)
    way = unit(b - a)
    side = unit(np.cross(way, UP if abs(way[1]) < 0.9 else EAST))
    tall = np.cross(side, way)
    long = np.linalg.norm(b - a)
    path = [a]
    for k in range(1, kinks):
        t = k / kinks
        sign = 1 if k % 2 else -1
        path.append(a + (b - a) * t + side * sign * wild * long / kinks * dice.uniform(0.7, 1.3) + tall * dice.uniform(-0.25, 0.25) * long / kinks)
    path.append(b)
    clay.path_beam(path, wide, wide * thin, m, 0.0, up=tall, width_at=lambda t: 1.05 - 0.8 * t)


def volt(b):
    x, y, z = AT
    stone, trim = Heap('overclock'), Clay('overclock', 11)
    t = Trunk([(x, y - 1, z), (x - 0.2, y + 1.6, z), (x - 1.6, y + 6.2, z + 0.1), (x - 2.7, y + 9.6, z + 0.3), (x - 0.9, y + 14, z), (x + 1.7, y + 18.4, z - 0.4), (x + 0.9, y + 21.4, z - 0.3), (x - 0.7, y + 24.6, z), (x - 0.9, y + 26.6, z)],
              [(0, 5.2), (1.2, 4.9), (2.6, 4.3), (6, 3.75), (10.4, 3.45), (11.4, 3.5), (15, 2.95), (19.8, 2.75), (22, 2.45), (24.6, 1.75), (28, 1.5)], twist=2.6, power=3.4, lobes=((3, 0.02, 0.6, 0.3),))
    top = t.long
    spark = light('#ffe45c', 1.0)
    crown = t.centre(top) + UP * 3.35
    shine = lambda p: spark * np.clip(1.7 - np.linalg.norm(p - crown, axis=1) / 8.5, 0, 1.2)[:, None]
    t.skin(stone, 'stone_blocks', 1.4, 24.4, 28, 0.95, 3.2, glow=shine)
    t.skin(stone, 'stone_wall', 0.0, 2.1, 28, 0.6, 3.6, lift=lambda s: 0.34 - 0.1 * np.maximum(0, s - 1.6))
    t.belt(stone, 'stone_wall', 2.15, 0.26, 28, 6, 0.2, 0.3)
    t.skin(stone, 'metal_black', 24.2, top, 16, 0.8, 4.0, caps=(False, True))
    for s, size, m in ((6.3, 0.2, 'metal_rust'), (10.7, 0.42, 'metal_rust'), (11.4, 0.2, 'metal_gold'), (15.4, 0.2, 'metal_rust'), (19.9, 0.4, 'metal_rust'), (20.55, 0.18, 'metal_gold'), (23.2, 0.2, 'metal_rust')):
        t.belt(stone, m, s, size, 20, 4, 0.08)
    for k in range(8):
        t.belt(stone, 'metal_rust' if k % 2 else 'metal_gold', 24.5 + k * 0.44, 0.24, 14, 4, 0.24 - k * 0.012)
    for k in range(5):
        a = TAU * k / 5 + 0.35
        d = np.array((math.cos(a), 0, math.sin(a)))
        ring = [crown + d * r + UP * h for r, h in ((1.3, -3.5), (2.5, -2.9), (3.35, -1.4), (3.5, 0.2), (3.1, 1.7), (2.1, 2.9), (0.9, 3.55))]
        trim.tube(flow(ring, 0.8), lambda q: 0.25 - 0.13 * q, 'metal_rust', 5)
        trim.lathe([(0.0, -0.3), (0.24, -0.16), (0.3, 0.06), (0.2, 0.24), (0.0, 0.32)], 'glow_volt', 7, ring[3] + d * 0.32)
    trim.lathe([(1.05, 0.0), (1.12, 0.2), (0.75, 0.42), (0.3, 0.6), (0.16, 1.3), (0.1, 1.5)], 'metal_gold', 10, crown + UP * 3.35)
    core = Heap('nucleo')
    dice = np.random.default_rng(3)
    core.put(orb(crown, 1.25, 14, 9), 'glow_volt')
    for k in range(7):
        a, h = TAU * k / 7 + 0.3, -1.75 + dice.uniform(-0.25, 0.25)
        r = dice.uniform(0.75, 1.05)
        core.put(orb(crown + (math.cos(a) * 1.55, h, math.sin(a) * 1.55), (r, r * 0.72, r), 9, 6), 'concrete_dark', glow=light('#8a5cff', 0.5))
    glass = Heap('vidro')
    glass.put(orb(crown, 3.0, 22, 14), 'glass_clear')
    storm = [Clay(f'raios_{k}', 40 + k) for k in range(2)]
    for k, one in enumerate(storm):
        for q in range(4):
            a, up = TAU * q / 4 + k, (0.75, -0.3, 0.35, 0.95)[q] * (1 if k else -0.6) + 0.15
            d = unit((math.cos(a), up, math.sin(a)))
            bolt(one, d * 0.9, d * 2.85, 0.34, 'glow_volt', q * 5 + k)
        b.model(f'raios_{k}', one, shadow=False, reach=900)
        b.mover(f'tempestade_{k}', [f'raios_{k}'], 'spin', at=rounded(crown), axis='y' if k else 'x', speed=1.5 if k else -1.1, steady=True)
    sign = Clay('cata_raio', 5)
    zig = [(0.25, 0.0), (1.02, 1.62), (0.42, 1.62), (0.95, 3.1), (-0.35, 1.28), (0.24, 1.28), (-0.28, 0.0)]
    sign.slab([(q * 1.05, w * 1.05) for q, w in zig], 0.34, 'glow_volt', 0.06, np.eye(3), (0, 0, 0))
    b.model('cata_raio', sign, reach=900, shadow=False)
    b.mover('cata_raio', ['cata_raio'], 'spin', at=rounded(crown + UP * 4.75), axis='y', speed=0.7, steady=True)

    for s, a, lean, long in ((20.2, 20, 0.5, 4.6), (20.2, 150, 0.7, 5.4), (20.2, 265, 0.45, 4.2), (10.9, 195, 0.8, 4.4)):
        p, out, up, side = t.spot(s, math.radians(a), 0.1)
        ends = [p, p + out * 0.9 + UP * 0.5, p + out * (1.0 + lean) + UP * long * 0.55, p + out * (1.35 + lean * 0.6) + side * 0.4 + UP * long]
        trim.tube(flow(ends, 0.7), lambda q: 0.13 - 0.06 * q, 'metal_rust', 6)
        trim.lathe([(0.02, -0.32), (0.27, -0.14), (0.3, 0.08), (0.16, 0.28), (0.02, 0.5)], 'glow_volt', 8, ends[-1])

    floor = y + 2.25
    seat = podium(b, trim, t, FACE, floor)
    s_door = floor + 0.05 - (y - 1)
    door(trim, t.basis(s_door, FACE, 0.0, 1.0), 1.7, 2.9, 'planks_brown', 'stone_wall', 'metal_gold')
    for s, a, w, h, kind in ((7.6, 88, 1.15, 2.1, 'arch'), (7.9, -34, 1.05, 1.9, 'arch'), (13.2, 52, 1.2, 2.2, 'arch'), (13.0, 118, 1.0, 1.9, 'arch'), (17.6, 82, 1.1, 2.1, 'arch'), (17.9, 14, 1.0, 1.9, 'arch'), (22.0, 48, 1.0, 1.0, 'round'), (22.0, 128, 1.0, 1.0, 'round'), (8.4, 188, 1.0, 1.9, 'arch'), (14.0, 215, 1.0, 1.8, 'arch'), (17.4, 170, 1.0, 1.9, 'arch'), (13.5, 290, 1.0, 1.8, 'arch')):
        window(trim, t.basis(s, math.radians(a), 0.02), w, h, 'window_warm', 'planks_dark', 'stone_wall', kind)

    p, out, up, side = t.spot(7.95, FACE + 0.06, 0.62)
    out = unit(out * (1, 0, 1))
    yaw = yaw_of(out[0], out[2])
    frame = stand(yaw, 0, 0.07)
    board(trim, p, frame, 5.5, 1.25, 'planks_dark', 'metal_rust', seed=3)
    letters(b, 'OVERCLOCK', p + out * 0.09, yaw, 0.92, 'glow_volt', tilt=0.07)
    for q in (-2.1, 2.1):
        trim.beam(p + frame[:, 0] * q - out * 0.2, t.centre(9.6) + frame[:, 0] * q * 0.6, 0.18, 0.18, 'metal_rust', 0.03)

    ring = 11.5
    a = np.linspace(math.radians(-52), math.radians(146), 15)
    deck = [[t.surface(ring, q, k) + UP * h for q in a] for k, h in ((-0.2, 0.0), (1.55, 0.0), (1.62, -0.12), (1.5, -0.3), (-0.2, -0.42))]
    loft(np.array(deck).transpose(1, 0, 2), 'planks_deck', stone, True, 3.0, (True, True))
    posts = [t.surface(ring, q, 1.45) for q in a]
    for p in posts:
        trim.log(p - UP * 0.1, p + UP * 1.0, 0.085, 0.075, 'planks_dark', 6)
    trim.tube([p + UP * 0.98 for p in posts], 0.075, 'metal_rust', 6)
    trim.tube([p + UP * 0.5 for p in posts], 0.045, 'rope', 5)
    for q in a[1::3]:
        foot = t.surface(ring - 1.7, q, 0.0)
        trim.beam(foot, t.surface(ring - 0.3, q, 1.2), 0.2, 0.2, 'planks_dark', 0.04)

    kite = Clay('pipa', 9)
    far = np.array((-10.5, 7.5, 3.5))
    kite.tube(serra_clay.sag((0, 0, 0), far, 1.1, 9), 0.035, 'cloth_white', 4)
    frame = stand(yaw_of(0.35, 0.94), 0.5, 0.35)
    flat = [(0, 1.7), (1.15, 0.35), (0, -1.6), (-1.15, 0.35)]
    for tone, some in (('paint_yellow', (0, 1, 2)), ('concrete_dark', (0, 2, 3))):
        kite.slab([flat[i] for i in some], 0.09, tone, 0.02, frame, far)
    tail = [far - frame[:, 1] * 1.6 + np.array((-0.45 * k + 0.35 * math.sin(k * 1.9), -0.85 * k, 0.25 * math.cos(k * 1.4))) for k in range(6)]
    kite.tube(flow(tail, 0.5), 0.045, 'cloth_white', 4)
    for k, p in enumerate(tail[1:]):
        for s in (-1, 1):
            kite.slab([(0, 0), (0.42 * s, 0.2), (0.42 * s, -0.2)], 0.07, ('cloth_red', 'paint_yellow')[k % 2], 0.01, frame, p)
    b.model('pipa', kite, reach=320, shadow=False)
    b.mover('pipa', ['pipa'], 'swing', at=rounded(t.surface(20.2, math.radians(150), 1.4) + UP * 5.4), axis='z', angle=0.1, period=6.3)

    stair(trim, AT, 5.75, math.radians(112), math.radians(64.5), y - 0.06, floor, 6)
    b.shed(stone, trim, core)
    b.shed(glass, shadow=False)

    b.collider('cylinder', (x, y + 3, z), radius=4.5, height=7.0)
    b.collider('cylinder', (x - 1.6, y + 10, z), radius=3.5, height=8.0)
    face = np.array((math.cos(FACE), 0, math.sin(FACE)))
    b.point('mage', seat, yaw_of(*face[[0, 2]]), kind='volt')
    b.point('books', AT + UP * 14.5, 0.0, radius=8.5, height=10.0, count=9)
    b.lamp(crown, '#ffe45c', 1500, 1.2)
    b.lamp(seat + face * 0.8 + UP * 2.6, '#ffd070', 60, 0.3)
    b.lamp(CIRCLE + UP * 3.6, '#ffe45c', 130, 0.6)
    b.lamp(t.surface(12.6, math.radians(60), 1.9), '#ffc060', 50, 0.25)
    return t, crown
