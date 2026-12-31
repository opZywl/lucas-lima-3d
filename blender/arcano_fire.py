from arcano_parts import *

AT = np.array((180.0, 16.2, -35.0))
FACE = math.radians(90)
CIRCLE = AT + np.array((0, 0, 13.6))
CRACKS = (
    ((2.2, 60), (3.6, 53), (4.6, 58), (6.2, 47), (7.6, 52), (9.4, 40), (10.6, 44)),
    ((4.6, 58), (5.4, 66), (6.9, 69)),
    ((6.2, 47), (6.6, 36), (7.9, 28)),
    ((1.8, 122), (3.2, 130), (4.4, 124), (5.8, 136), (7.4, 130), (8.7, 141), (10.2, 136), (11.6, 146)),
    ((5.8, 136), (5.4, 149), (6.6, 158)),
    ((8.7, 141), (9.6, 152), (9.3, 163)),
    ((2.6, 26), (4.2, 32), (5.4, 24), (6.6, 28)),
    ((3.0, 200), (4.6, 206), (6.4, 198), (8.0, 208), (9.2, 202)),
    ((16.2, 70), (17.4, 78), (18.6, 72), (19.8, 80)),
    ((16.0, 128), (17.6, 120), (19.0, 127)),
)


def flame(clay, h, r, m, seed=0, sides=8, rows=10):
    dice = random.Random(seed)
    bend, roll = dice.uniform(0.1, 0.2) * h, dice.uniform(0, TAU)
    path = [np.array((math.cos(roll) * bend * math.sin(t * 4.6) * t, h * t, math.sin(roll) * bend * math.sin(t * 4.6) * t)) for t in np.linspace(0, 1, rows)]
    clay.tube(path, lambda t: max(0.02, r * math.sin(math.pi * min(1, t + 0.05) ** 0.6) ** 0.9), m, sides)


def kettle(clay, m='metal_rust', trim='metal_gold'):
    clay.lathe([(0.02, -1.28), (0.34, -1.24), (0.5, -1.02), (0.5, -0.82), (0.36, -0.62), (0.2, -0.57)], m, 10)
    clay.lathe([(0.24, -0.6), (0.2, -0.5), (0.07, -0.46), (0.09, -0.38), (0.02, -0.33)], trim, 8)
    clay.tube(flow([(0.4, -1.0, 0), (0.72, -0.86, 0), (0.84, -0.6, 0)], 0.2), lambda t: 0.11 - 0.05 * t, m, 6)
    clay.tube([(0.42 * math.cos(q), -0.75 + 0.62 * math.sin(q), 0) for q in np.linspace(0.1, math.pi - 0.1, 8)], 0.045, trim, 5)
    clay.tube([(0, 0, 0), (0, -0.15, 0)], 0.04, 'metal_black', 4)


def fire(b):
    x, y, z = AT
    stone, trim = Heap('firewall'), Clay('firewall', 12)
    t = Trunk([(x, y - 1, z), (x, y + 2, z), (x + 0.1, y + 6, z), (x + 0.5, y + 12, z - 0.2), (x + 1.2, y + 17, z - 0.5), (x + 1.5, y + 23, z - 0.6)],
              [(0, 7.4), (1.2, 7.2), (3, 7.1), (6.5, 7.15), (9.5, 6.7), (12.5, 5.6), (15.2, 4.75), (17.2, 4.75), (19.2, 5.5), (20.6, 5.95), (24, 6.0)], power=2.3, lobes=((3, 0.018, 1.0, 0.12), (5, 0.012, 0.3, -0.2)))
    ember = light('#ff7426', 1.0)
    paths = []
    for crack in CRACKS:
        fine = flow([(s, a / 14.0, 0) for s, a in crack], 0.5)
        paths.append((fine[:, 0], np.radians(fine[:, 1] * 14.0)))
    spots = np.concatenate([t.surface(s, a) for s, a in paths])
    hearth = t.surface(21.0, FACE) * (0, 1, 0) + t.centre(21.0) * (1, 0, 1)

    def shine(p):
        far = np.min(np.linalg.norm(p[:, None] - spots[None], axis=2), axis=1)
        crown = np.clip((p[:, 1] - hearth[1] + 3.2) / 4.0, 0, 1)
        return ember * (1.9 * np.exp(-far / 0.42) + 0.55 * np.exp(-far / 1.5) + 0.55 * crown ** 2)[:, None]
    t.skin(stone, 'brick_red', 1.2, 21.4, 38, 0.76, 3.2, glow=shine)
    t.skin(stone, 'concrete_panels', 0.0, 1.9, 32, 0.6, 5.0, lift=lambda s: 0.45 - 0.12 * np.maximum(0, s - 1.3))
    t.belt(stone, 'concrete_panels', 1.95, 0.3, 32, 6, 0.24, 0.34)
    for s, a in paths:
        wide = np.interp(np.linspace(0, 1, len(s)), (0, 0.25, 0.8, 1), (0.1, 0.24, 0.16, 0.03))
        way = np.gradient(t.surface(s, a), axis=0)
        out = np.array([t.spot(q, w)[1] for q, w in zip(s, a)])
        side = unit(np.cross(way, out))
        mid = t.surface(s, a, 0.05)
        jag = np.random.default_rng(len(s)).uniform(0.7, 1.35, (2, len(s)))
        loft(np.stack([mid - side * (wide * jag[0])[:, None], mid + out * 0.03, mid + side * (wide * jag[1])[:, None]], 1), 'glow_fire', stone, closed=False, core=t.centre(6))
    inner = t.centre(20.2)
    rows = [t.surface(s, np.linspace(0, TAU, 26, endpoint=False), lift, turned=True) for s, lift in ((21.4, 0.0), (21.9, 0.05), (22.0, -0.35), (21.2, -0.85), (20.2, -1.3))]
    loft(rows[:3], 'concrete_panels', stone, True, 5.0)
    piece, uv = loft(rows[2:], None, None, True, 3.2, core=inner)
    piece.flip()
    stone.put(piece, 'brick_red', uv, glow=ember * 1.9)
    bed = t.surface(20.25, np.linspace(0, TAU, 26, endpoint=False), -1.28, turned=True)
    stone.put(Piece(np.vstack([bed, bed.mean(0) + UP * 0.35]), [(k, (k + 1) % 26, 26) for k in range(26)][::1]), 'glow_fire')
    for k in range(9):
        a = TAU * (k + 0.5) / 9
        p, frame = t.basis(21.6, a, -0.32, 0.6)
        trim.block((1.95, 2.3, 1.05), 'concrete_panels', 0.2, 0.05, p + frame[:, 1] * 1.0, frame)
        trim.block((2.1, 0.34, 1.2), 'metal_rust', 0.09, 0.0, p + frame[:, 1] * 2.2, frame)
    t.belt(stone, 'metal_gold', 21.1, 0.2, 32, 6, 0.12)
    t.belt(stone, 'metal_rust', 19.0, 0.18, 30, 6, 0.08)
    for s0, r0, s1, r1 in ((15.9, 0.0, 13.0, 1.9),):
        a = np.linspace(0, TAU, 40, endpoint=False)
        flare = np.linspace(0, 1, 6)
        brim = [t.surface(s0 + (s1 - s0) * q ** 0.8, a + 0.02 * np.sin(a * 5), r0 + (r1 - r0) * q ** 1.5) for q in flare]
        loft(brim, 'roof_clay', stone, True, 3.2)
        lip = [brim[-1], brim[-1] - UP * 0.3, t.surface(s1 + 0.25, a, r1 * 0.35)]
        loft(lip, 'concrete_panels', stone, True, 4.0, core=t.centre(s1) + UP * 1.2)
    t.belt(stone, 'metal_gold', 16.0, 0.2, 30, 6, 0.1)

    floor = y + 2.25
    seat = podium(b, trim, t, FACE, floor, 2.3, 0.75, 'concrete_panels')
    mouth = np.array((seat[0], floor + 0.05, max(t.surface(q, FACE)[2] for q in np.linspace(floor + 1 - y, floor + 4.6 - y, 9)) + 0.02))
    frame = np.stack([EAST, UP, SOUTH], 1)
    w, h = 3.5, 3.7
    outer, hole = np.array(arch(w + 1.5, h + 0.75, 10)[1:] + arch(w + 1.5, h + 0.75, 10)[:1]), np.array(arch(w, h, 10)[1:] + arch(w, h, 10)[:1])
    ring = [[mouth + frame @ (q[0], q[1], d) for q in some] for some, d in ((outer, -0.6), (outer, 0.95), (outer * 0.985, 1.12), (hole * 1.03, 1.12), (hole, 0.95), (hole, -0.6))]
    loft(np.array(ring).transpose(1, 0, 2), 'concrete_panels', stone, True, 5.0, angle=50, glow=ember * 0.12)
    back = arch(w + 0.1, h + 0.05, 10)
    trim.slab(back, 0.12, 'glow_fire', 0.02, frame, mouth + SOUTH * 0.13, back=False)
    fires = Clay('fornalha', 4)
    for k, (dx, tall, r, m, dz) in enumerate(((-1.0, 1.9, 0.42, 'glow_star', 0.5), (0.15, 2.7, 0.6, 'glow_volt', 0.42), (1.05, 1.7, 0.4, 'glow_star', 0.52), (-0.45, 1.4, 0.34, 'glow_volt', 0.66), (0.62, 1.2, 0.3, 'glow_volt', 0.68))):
        with fires.at(mouth + (dx, -0.02, dz)):
            flame(fires, tall, r, m, k + 3, 7, 8)
    for k in range(3):
        fires.log(mouth + (-1.2 + k * 0.3, 0.16 + 0.1 * (k == 1), 0.72 - k * 0.1), mouth + (0.7 + k * 0.35, 0.2 + 0.22 * (k == 1), 0.62 + 0.12 * k), 0.17, 0.15, 'bark', 7)
    for q in range(-3, 4):
        a = math.pi / 2 - q * 0.38
        spot = mouth + ((w / 2 + 0.36) * math.cos(a), h - w / 2 + (w / 2 + 0.36) * math.sin(a), 1.1)
        side = np.array((math.sin(a), -math.cos(a), 0))
        trim.block((0.86, 0.92, 0.34), 'brick_red' if q % 2 else 'metal_rust', 0.1, 0.02, spot, np.stack([side, np.array((math.cos(a), math.sin(a), 0)), SOUTH], 1))
    for a in (62, 118):
        window(trim, t.basis(11.0, math.radians(a), 0.03), 1.75, 1.75, 'window_warm', 'metal_rust', kind='round', thick=0.34, deep=0.6)
    for s, a, w_, h_ in ((17.7, 76, 1.05, 1.9), (17.7, 108, 1.05, 1.9)):
        window(trim, t.basis(s, math.radians(a), 0.02), w_, h_, 'window_warm', 'planks_dark', 'metal_rust')
    p = t.surface(8.35, FACE, 0.62)
    yaw = math.pi
    board(trim, p, stand(yaw, 0, -0.045), 5.3, 1.3, 'planks_dark', 'metal_rust', seed=6)
    letters(b, 'FIREWALL', p + SOUTH * 0.09, yaw, 0.98, 'glow_fire', tilt=-0.045)
    for q in (-2.0, 2.0):
        trim.beam(p + (q, 0.3, -0.2), p + (q * 0.9, 1.0, -1.6), 0.18, 0.18, 'metal_rust', 0.03)

    big, small = Clay('labareda', 2), Clay('chama', 2)
    flame(big, 5.2, 1.25, 'glow_fire', 5, 9, 11)
    flame(small, 4.3, 0.85, 'glow_volt', 8, 8, 10)
    b.model('labareda', big, shadow=False, reach=900)
    b.model('chama', small, shadow=False, reach=900)
    heart_ = t.centre(20.4)
    for k in range(8):
        a = TAU * k / 8 + 0.2
        b.place('labareda', rounded(heart_ + (math.cos(a) * 3.1, 0, math.sin(a) * 3.1)), a * 2.3, 0.78 + 0.3 * ((k * 5) % 3) / 2)
    b.place('labareda', rounded(heart_), 1.0, 1.34)
    for k in range(6):
        a = TAU * k / 6 + 0.5
        b.place('chama', rounded(heart_ + (math.cos(a) * 3.95, 0.1, math.sin(a) * 3.95)), a * 1.7, 0.72 + 0.2 * (k % 2))
        b.place('chama', rounded(heart_ + (math.cos(a) * 1.5, 0.3, math.sin(a) * 1.5)), a * 2.9, 1.25 + 0.12 * (k % 2))
    b.mover('labareda', ['labareda'], 'swing', axis='x', angle=0.1, period=1.7)
    b.mover('chama', ['chama'], 'swing', axis='z', angle=0.13, period=1.2)

    tea = Clay('chaleira', 7)
    kettle(tea)
    b.model('chaleira', tea, reach=150, shadow=False)
    for a, scale in ((40, 1.15), (72, 0.95), (106, 1.2), (138, 1.0), (170, 1.1), (8, 1.0)):
        p = t.surface(13.0, math.radians(a), 1.55) - UP * 0.2
        b.place('chaleira', rounded(p), -math.radians(a), scale)
    b.mover('chaleira', ['chaleira'], 'swing', axis='z', angle=0.12, period=2.6)

    pipe = [t.surface(10.5, math.radians(196), -0.4), t.surface(10.7, math.radians(196), 1.1), t.surface(12.4, math.radians(199), 2.5), t.surface(15.0, math.radians(203), 2.7), t.surface(17.0, math.radians(200), 3.6), t.surface(20.5, math.radians(202), 2.9), t.surface(23.6, math.radians(200), 3.1)]
    trim.tube(flow(pipe, 0.9), 0.52, 'metal_rust', 9)
    for k in (2, 3, 4, 5):
        way = unit(np.asarray(pipe[min(k + 1, 6)]) - pipe[k - 1])
        side = unit(np.cross(way, UP + 0.01))
        trim.tube([pipe[k] - way * 0.16, pipe[k] + way * 0.16], 0.66, 'metal_gold', 9, caps=True)
    tip = np.asarray(pipe[-1])
    trim.lathe([(0.5, -0.3), (0.72, 0.1), (0.72, 0.4), (0.5, 0.5), (0.3, 0.2)], 'metal_gold', 9, tip)
    trim.lathe([(0.95, 0.95), (0.6, 1.3), (0.08, 1.75), (0.02, 1.95)], 'metal_rust', 9, tip)
    for q in range(3):
        a = TAU * q / 3
        trim.beam(tip + (math.cos(a) * 0.6, 0.35, math.sin(a) * 0.6), tip + (math.cos(a) * 0.6, 1.02, math.sin(a) * 0.6), 0.09, 0.09, 'metal_rust', 0)

    stair(trim, t.centre(1.0), 8.0, math.radians(140), math.radians(109.5), y - 0.1, floor, 6, 1.6, 'concrete_panels')
    b.shed(stone, trim)
    b.shed(fires, shadow=False)
    b.collider('cylinder', (x, y + 3, z), radius=7.0, height=7.0)
    b.collider('cylinder', (x + 0.4, y + 11, z), radius=5.8, height=9.0)
    b.point('mage', seat + SOUTH * 1.05, math.pi, kind='fire')
    b.point('books', AT + UP * 14, 0.0, radius=10.5, height=9.0, count=9)
    b.point('fire', heart_ + UP * 0.6, 0.0, size=2.2)
    b.point('smoke', tip + UP * 1.6, 0.0, size=1.5)
    b.lamp(heart_ + UP * 3.4, '#ff9040', 1700, 1.0)
    b.lamp(mouth + (0, 1.9, 1.7), '#ff7a2c', 170, 0.6)
    b.lamp(CIRCLE + UP * 3.8, '#ff7f36', 150, 0.6)
    return t
