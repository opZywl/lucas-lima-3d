from arcano_timber import *

STONE = np.array((215.0, 41.6, -180.0))
BED = np.array((217.2, 41.6, -187.5))
FLOOR = 41.6
REACH = 15.4
FACE = unit((23.0, 0, 9.0))


def plank_text(b, body, at, yaw, size, width, tone='#ffe9c8', glow=0.45, pitch=0.0):
    b.text(body, rounded(at), yaw, size, tone, pitch, width, glow=glow)


def signpost(b, clay, at, yaw, w, h, body, size, tall=1.9, lean=0.04, m='planks_brown', seed=1, tone='#fff0d8', post='planks_dark'):
    at = np.asarray(at, float)
    base = float(b.ground(at[0], at[2]))
    frame = stand(yaw, 0, lean)
    p = np.array((at[0], base + tall, at[2]))
    board(clay, p, frame, w, h, m, post, 0.14, seed)
    for s in ((-1, 1) if w > 2.2 else (0,)):
        q = p + frame @ (s * w * 0.33, 0, -0.3)
        foot = np.array((q[0], float(b.ground(q[0], q[2])) - 0.4, q[2]))
        clay.log(foot, q + frame[:, 1] * (h * 0.5 + 0.28), 0.13, 0.1, post, 7)
        b.collider('cylinder', rounded((foot + q) / 2), radius=0.16, height=round(float(q[1] - foot[1]), 2))
    plank_text(b, body, p + frame[:, 2] * 0.03, yaw, size, w * 0.9, tone)
    return p


def bone(clay, long=1.5, r=0.13, m='cloth_white'):
    clay.tube([(-long / 2, r * 1.3, 0), (0, r * 1.15, 0), (long / 2, r * 1.3, 0)], lambda t: r * (0.85 + 0.5 * abs(2 * t - 1) ** 3), m, 7)
    for s in (-1, 1):
        for q in (-1, 1):
            clay.lathe([(0.02, -r * 1.35), (r * 1.1, -r * 0.8), (r * 1.4, 0), (r * 1.1, r * 0.8), (0.02, r * 1.35)], m, 7, (s * (long / 2 + r * 0.35), r * 1.35, q * r * 1.0))


def tyre(clay, r=0.62, thick=0.24, m='rubber', bites=()):
    ring = 14
    a = np.linspace(0, TAU, ring, endpoint=False)
    rows = []
    for q in np.linspace(0, TAU, 8, endpoint=False):
        cut = np.array([0.55 if any(abs((k - math.radians(e) + math.pi) % TAU - math.pi) < 0.3 for e in bites) else 1.0 for k in a])
        rr = r + math.cos(q) * thick * 0.72 * (cut if math.cos(q) > 0 else 1)
        rows.append(np.stack([np.cos(a) * rr, np.full(ring, thick * (1 + math.sin(q))), np.sin(a) * rr], 1))
    heap = Heap('pneu')
    loft(np.array(rows + rows[:1]), m, heap, True, 1.0, core=None, angle=50)
    return heap


def glyph(clay, code, at, frame, size, m, thick=0.03, w=0.13):
    from arcano_yard import GLYPHS
    for u, v in GLYPHS[code]:
        a = np.asarray(at) + frame @ (u[0] * size, u[1] * size, 0)
        c = np.asarray(at) + frame @ (v[0] * size, v[1] * size, 0)
        way = unit(c - a)
        clay.beam(a - way * w * size * 0.4, c + way * w * size * 0.4, w * size, thick, m, 0, up=frame[:, 2])


def monolith(b, stone, trim):
    x, y, z = STONE
    dice = np.random.default_rng(4)
    yaw = yaw_of(FACE[0], FACE[2])
    frame = stand(yaw)
    out = frame[:, 2]
    shine = light('#6dffd8', 0.75)

    def slab_(foot, wide, deep, tall, lean, seed, cut):
        d = np.random.default_rng(seed)
        flat = np.array(((-1, -0.75), (-0.55, -1), (0.6, -1), (1, -0.6), (0.95, 0.7), (0.5, 1), (-0.6, 0.95), (-1, 0.6))) * (wide / 2, deep / 2)
        rows = []
        for t in (0, 0.12, 0.35, 0.6, 0.82, 1.0):
            size = 1 - 0.3 * t ** 1.6 + (0.1 if t == 0 else 0)
            jag = 1 + d.uniform(-0.05, 0.05, (8, 2))
            top = np.where(t == 1.0, cut[0] * flat[:, 0] + cut[1] * flat[:, 1], 0)
            q = flat * size * jag
            rows.append(np.asarray(foot) + frame[:, 0] * (q[:, 0] + lean[0] * t * tall)[:, None] + out * (q[:, 1] + lean[1] * t * tall)[:, None] + UP * (tall * t + top)[:, None])
        loft(np.array(rows), 'granite_rough', stone, True, 3.0, (False, True), angle=24)
    slab_((x, y - 0.4, z), 3.0, 1.9, 6.5, (0.015, -0.02), 7, (0.42, 0.1))
    slab_(np.array((x, y - 0.4, z)) + frame[:, 0] * 1.72 + out * 0.2, 1.35, 1.5, 4.5, (0.075, 0.03), 9, (-0.7, 0.2))
    for k, (dx, dz, s) in enumerate(((-1.9, 0.6, 0.5), (2.4, 1.1, 0.42), (-1.3, -1.5, 0.6), (1.2, -1.5, 0.45))):
        p = np.array((x, y, z)) + frame[:, 0] * dx + out * dz
        rock(stone, p - UP * 0.1, (s, s * 0.62, s * 0.8), 'granite_rough', 60 + k)
    moss_ = Heap('pedra_musgo')
    for k in range(5):
        p = np.array((x, y + 5.72 + 0.1 * k, z)) + frame[:, 0] * (-0.75 + 0.36 * k) + out * dice.uniform(-0.35, 0.35)
        moss_.put(orb(p, (0.42, 0.2, 0.5), 9, 6), 'hedge')
    runes = Clay('runas', 3)
    for k, (code, u, v, size) in enumerate((('{', -0.62, 4.75, 0.66), ('<', 0.02, 5.0, 0.52), ('}', 0.6, 4.75, 0.66), (';', -0.7, 3.62, 0.56), ('=', 0.0, 3.9, 0.5), ('/', 0.66, 3.55, 0.6), ('+', -0.02, 2.75, 0.5))):
        depth = 0.93 * (1 - 0.3 * (v / 6.5) ** 1.6) - 0.02 * v
        glyph(runes, code, np.array((x, y - 0.4, z)) + frame @ (u + 0.015 * v, v, depth), frame, size, 'cloth_green', 0.07, 0.2)
    b.shed(moss_)
    glow_clay(b, runes, shine)
    for k in range(3):
        for j in range(4):
            a = np.array((x, y - 0.4, z)) + frame @ (1.05 - 2.0 * (k == 1) - 0.13 * j + 0.2 * k, 1.55 + 0.5 * k - 0.06 * j, 0.98 - 0.04 * k)
            trim.beam(a, a + frame @ (-0.18, -0.85, 0.05), 0.07, 0.05, 'granite_black', 0, up=out)
    at = np.array((x, y - 0.4, z)) + frame @ (0.05, 2.02, 0.92)
    trim.block((0.62, 0.62, 0.22), 'metal_black', 0.07, 0.0, at, frame)
    for u in (-1, 1):
        for v in (-1, 1):
            trim.block((0.12, 0.12, 0.08), 'metal_rust', 0.03, 0.0, at + frame @ (u * 0.21, v * 0.21, 0.13), frame)
    hub = at + frame @ (0, -0.4, 0.3)
    ring_ = [hub + frame @ (0.46 * math.cos(q), 0.46 * math.sin(q), 0.12 * math.sin(q)) for q in np.linspace(0, TAU, 15)]
    trim.tube(ring_, 0.095, 'metal_black', 7)
    trim.tube([at + frame @ (-0.13, 0.05, 0.1), at + frame @ (-0.1, 0.12, 0.34), at + frame @ (0.1, 0.12, 0.34), at + frame @ (0.13, 0.05, 0.1)], 0.07, 'metal_black', 6)
    b.point('chain', hub + frame @ (0, -0.46, 0.1), yaw, radius=14.0)
    b.collider('box', rounded((x, y + 2.9, z)), half=(1.45, 3.1, 0.9), yaw=yaw)
    b.collider('box', rounded(np.array((x, y + 1.9, z)) + frame[:, 0] * 1.75), half=(0.7, 2.1, 0.75), yaw=yaw)


def glow_clay(b, clay, tone, shadow=False):
    o = clay.object()
    me = o.data
    layer = me.color_attributes.new(name=EMBER, type='FLOAT_COLOR', domain='CORNER')
    if callable(tone):
        at, own = np.empty(len(me.vertices) * 3, 'f4'), np.empty(len(me.loops), 'i4')
        me.vertices.foreach_get('co', at)
        me.loops.foreach_get('vertex_index', own)
        at = at.reshape(-1, 3)[own]
        tone = tone(np.stack([at[:, 0], at[:, 2], -at[:, 1]], 1))
    layer.data.foreach_set('color', np.c_[np.broadcast_to(tone, (len(me.loops), 3)), np.ones(len(me.loops))].astype('f4').ravel())
    b.count[clay.name] = b.count.get(clay.name, 0) + clay.triangles()
    b.add(o, shadow=shadow, slice=0)


def rock(heap, at, sizes, m='granite_rough', seed=0, n=9, moss=None):
    dice = np.random.default_rng(seed)
    piece = orb((0, 0, 0), (1, 1, 1), n, 6)
    p = piece.points
    for _ in range(9):
        d = unit(dice.normal(size=3) * (1, 0.8, 1))
        lift = p @ d - dice.uniform(0.66, 0.86)
        p = p - d * np.maximum(lift, 0)[:, None]
    turn = dice.uniform(0, TAU)
    c, s = math.cos(turn), math.sin(turn)
    p = p * np.asarray(sizes)
    p = np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], p[:, 2] * c - p[:, 0] * s], 1) + np.asarray(at, float)
    normal = unit(np.cross(p[piece.tris[:, 1]] - p[piece.tris[:, 0]], p[piece.tris[:, 2]] - p[piece.tris[:, 0]]))
    if moss:
        top = normal[:, 1] > 0.8
        heap.put(Piece(p, piece.tris[top]), moss, angle=40)
        heap.put(Piece(p, piece.tris[~top]), m, angle=24)
    else:
        heap.put(Piece(p, piece.tris), m, angle=24)


def den(b):
    heap, stone, trim = Heap('toca'), Heap('toca_pedra'), Clay('toca_detalhes', 31)
    cave = Soft(0.55)
    hub = BED + np.array((0.3, 0.0, -3.4))
    size = np.array((10.2, 9.8, 8.6))

    def skin(p):
        q = (p - hub) / size
        r = np.linalg.norm(q, axis=1)
        d = np.abs(r - 1) * size.min() * 0.92 - 0.42
        rise = np.clip((p[:, 1] - 43.4) / 5.2, 0, 1)
        front = p[:, 2] - (BED[2] - 3.4 + 5.4 * rise * rise * (3 - 2 * rise) + 0.6 * np.sin(p[:, 0] * 1.3) + 0.3 * np.sin(p[:, 0] * 2.9 + 1.0))
        return np.maximum(np.maximum(d, front), 41.0 - p[:, 1])
    cave.skins.append(skin)
    ribs = (
        (((213.6, 51.6, -198.0), (208.9, 52.2, -193.0), (206.9, 49.2, -188.0), (207.3, 45.2, -184.6), (206.6, 41.0, -183.2)), (1.25, 1.05, 0.9, 0.92, 1.25)),
        (((221.6, 51.4, -198.0), (226.2, 51.6, -192.6), (228.2, 48.4, -187.8), (227.8, 44.8, -185.0), (228.4, 41.0, -183.8)), (1.2, 1.0, 0.86, 0.88, 1.2)),
        (((206.9, 47.6, -187.0), (210.0, 50.9, -185.8), (214.4, 52.3, -185.2), (219.6, 52.5, -185.3), (224.8, 50.9, -186.0), (228.2, 47.4, -187.2)), (0.6, 0.78, 0.9, 0.86, 0.74, 0.55)),
        (((216.4, 52.6, -198.4), (213.6, 53.4, -192.4), (212.6, 52.4, -186.6), (211.8, 50.6, -184.2)), (0.95, 0.8, 0.66, 0.3)),
        (((219.0, 52.6, -198.4), (221.4, 53.6, -192.6), (221.2, 52.7, -187.0), (222.4, 50.0, -184.6), (222.0, 48.2, -184.4)), (0.95, 0.78, 0.6, 0.34, 0.12)),
        (((206.6, 41.4, -183.4), (204.6, 41.9, -181.6), (203.2, 42.4, -178.6), (201.6, 43.4, -176.4)), (0.8, 0.5, 0.36, 0.16)),
        (((228.2, 41.4, -184.0), (230.4, 41.6, -183.6), (232.6, 41.4, -184.8), (234.4, 41.0, -187.4)), (0.8, 0.46, 0.32, 0.12)),
    )
    for k, (path, radii) in enumerate(ribs):
        cave.path(path, radii, 1.0, knots=0.1, seed=k + 60)
    _, top = sprout(heap, cave, 3100, 5.0, 0.08, 0.36)

    old = Soft(0.5)
    trunk = ((217.4, 45.5, -200.6), (217.3, 50.0, -200.2), (216.8, 55.0, -199.6), (215.8, 60.0, -199.0), (215.2, 63.4, -198.6))
    old.path(trunk, (3.3, 2.7, 2.3, 2.0, 1.75), 1.0, knots=0.05, seed=80)
    limbs = (
        (((215.6, 60.6, -199.0), (211.4, 62.4, -198.0), (208.6, 65.8, -197.0), (206.6, 66.6, -194.4), (204.8, 69.4, -192.8)), (1.2, 0.85, 0.6, 0.4, 0.12)),
        (((209.6, 64.6, -197.4), (207.4, 67.6, -198.8), (207.8, 70.6, -200.4)), (0.46, 0.3, 0.1)),
        (((216.4, 58.4, -199.4), (221.4, 60.8, -198.6), (224.6, 64.8, -199.2), (228.4, 66.0, -197.4), (230.4, 69.2, -196.6)), (1.1, 0.8, 0.56, 0.38, 0.12)),
        (((223.8, 63.8, -199.0), (224.4, 67.8, -200.6), (223.0, 71.0, -201.0)), (0.44, 0.28, 0.1)),
        (((215.2, 62.6, -198.6), (213.8, 66.4, -199.2), (214.6, 70.4, -199.8), (213.4, 74.0, -199.0)), (1.05, 0.62, 0.36, 0.1)),
        (((216.0, 62.4, -198.8), (218.2, 65.6, -198.0), (218.0, 69.0, -196.6)), (0.85, 0.44, 0.12)),
        (((218.8, 48.6, -199.6), (223.6, 48.6, -198.4), (227.6, 47.0, -195.8)), (1.5, 0.9, 0.3)),
        (((215.6, 48.8, -199.8), (210.8, 50.4, -198.6), (206.4, 50.0, -196.0)), (1.5, 0.9, 0.3)),
        (((217.4, 48.4, -198.6), (217.6, 52.2, -196.8), (217.4, 53.0, -194.0)), (1.5, 1.0, 0.5)),
    )
    for k, (path, radii) in enumerate(limbs):
        old.path(path, radii, 1.0, knots=0.1, seed=k + 90)
    look = stand(yaw_of(0.42, 0.9), -0.1)
    face = np.array((216.7, 56.4, -199.5))
    for dx, dy, w, h, roll in ((-0.86, 0.55, 0.5, 0.7, 0.3), (0.84, 0.45, 0.58, 0.62, -0.3), (0.05, -1.35, 0.82, 0.5, 0.1)):
        c, s = math.cos(roll), math.sin(roll)
        frame = look @ np.array(((c, -s, 0), (s, c, 0), (0, 0, 1.0)))
        old.dig(face + look @ (dx, dy, 2.12), (w, h, 1.0), frame)
    _, crown = sprout(heap, old, 2100, 7.0, 0.08, 0.34)
    eyes = Clay('olhos_velho', 3)
    for dx, dy in ((-0.86, 0.5), (0.84, 0.42)):
        eyes.lathe([(0.0, -0.2), (0.15, -0.1), (0.19, 0.03), (0.1, 0.18), (0.0, 0.22)], 'glow_star', 8, face + look @ (dx + 0.08, dy, 1.72))

    monolith(b, stone, trim)

    straw = Heap('palha')
    a = np.linspace(0, TAU, 22, endpoint=False)
    dice = np.random.default_rng(12)
    rim = 1 + 0.08 * np.sin(a * 3 + 1) + 0.05 * np.sin(a * 7)
    rows = [np.stack([BED[0] + np.cos(a) * 4.7 * q * rim, np.full(22, FLOOR + h) + dice.uniform(-0.03, 0.03, 22), BED[2] + np.sin(a) * 3.5 * q * rim], 1) for q, h in ((1.0, -0.05), (0.96, 0.16), (0.82, 0.3), (0.6, 0.26), (0.3, 0.2), (0.02, 0.2))]
    loft(np.array(rows), 'thatch', straw, True, 2.0, core=BED - UP * 3, runs=(0, 0.3, 0.9, 1.8, 3.0, 4.2))
    for k in range(70):
        q, r = dice.uniform(0, TAU), dice.uniform(0.55, 1.1)
        p = BED + (math.cos(q) * 4.7 * r, 0.1 if r > 0.95 else 0.26, math.sin(q) * 3.5 * r)
        d = unit((dice.normal(), dice.uniform(0.0, 0.5), dice.normal()))
        s = unit(np.cross(d, UP)) * 0.035
        tip = p + d * dice.uniform(0.4, 0.85)
        straw.put(Piece(np.array([p - s, p + s, tip]), np.array(((0, 1, 2), (2, 1, 0)))), 'thatch')
    b.point('bed', BED + UP * 0.24, yaw_of(0.25, 1.0), radius=3.6)

    for k, (dx, dz, lift, bites) in enumerate(((-6.4, 1.6, 0.0, (40,)), (-7.0, 0.2, 0.0, ()), (-6.7, 0.9, 0.46, (200, 250)), (7.2, 1.3, 0.0, ()), (6.7, -0.4, 0.0, (120,)))):
        name = f'pneu_{k}'
        p = BED + (dx, lift, dz)
        b.model(name, tyre(None, 0.66, 0.23, bites=bites), reach=120)
        b.place(name, rounded(p), k * 1.3, 1.0)
    wheel = Clay('roda_mordida', 5)
    wheel.lathe([(0.02, 0.2), (0.12, 0.26), (0.2, 0.18), (0.42, 0.14), (0.46, 0.28), (0.5, 0.28), (0.5, 0.02), (0.02, 0.02)], 'metal_gold', 12)
    b.model('roda', tyre(None, 0.74, 0.2, bites=(20, 55, 160)), wheel, reach=120)
    b.place('roda', rounded((224.6, FLOOR + 0.02, -180.6)), 0.5, 1.25)

    for size, name in ((1.5, 'osso'), (3.4, 'ossao')):
        c = Clay(name, 5)
        bone(c, size, 0.12 if size < 2 else 0.17)
        b.model(name, c, reach=150)
    for x, z, yaw, scale in ((219.2, -176.8, 0.4, 1.0), (221.6, -183.6, 1.9, 0.85), (211.4, -173.6, 2.4, 1.1), (226.4, -179.0, 0.9, 0.9), (212.2, -184.6, 1.2, 0.8), (217.4, -170.2, 2.9, 1.0), (228.6, -172.6, 0.2, 0.8), (223.0, -186.4, 2.2, 1.0), (209.6, -177.2, 0.1, 0.9)):
        b.place('osso', rounded((x, FLOOR, z)), yaw, scale)
    b.place('ossao', rounded((225.8, FLOOR, -168.8)), 0.55, 1.0)

    for tone, name in (('paint_red', 'try'), ('paint_blue', 'catch'), ('paint_yellow', 'finally')):
        c = Clay(f'tigela_{name}', 3)
        c.lathe([(1.22, 0.0), (1.3, 0.08), (1.06, 0.38), (0.96, 0.39), (0.92, 0.3), (0.84, 0.2)], tone, 16)
        c.lathe([(0.9, 0.24), (0.5, 0.27), (0.02, 0.27)], {'try': 'mud', 'catch': 'paint_blue', 'finally': 'thatch'}[name], 14)
        if name != 'catch':
            for k in range(14):
                q, r = k * 2.4, 0.18 + 0.045 * k
                c.block((0.16, 0.12, 0.16), 'planks_brown' if name == 'try' else 'roof_clay', 0, 0.02, (math.cos(q) * r, 0.31, math.sin(q) * r), stand(q))
        b.model(f'tigela_{name}', c, reach=170)
    plate = Clay('placas', 6)
    for (x, z), name, tone in (((220.4, -168.4), 'try', '#fff3e6'), ((224.2, -171.2), 'catch', '#fff3e6'), ((226.6, -175.4), 'finally', '#fff3e6')):
        d = unit((x - STONE[0], 0, z - STONE[2]))
        yaw = yaw_of(d[0], d[2])
        b.place(f'tigela_{name}', rounded((x, FLOOR, z)), yaw, 1.0)
        frame = stand(yaw, 0.95)
        p = np.array((x, FLOOR + 0.19, z)) + d * 1.62
        plate.block((1.5, 0.52, 0.09), 'planks_brown', 0.03, 0.0, p, frame)
        for s in (-1, 1):
            for v in (-1, 1):
                plate.slab(circle(0.24, 9), 0.09, 'planks_brown', 0.02, frame, p + frame @ (s * 0.82, v * 0.2, 0.0), back=False)
        plank_text(b, name, p + frame[:, 2] * 0.07, yaw, 0.38, 1.5, tone, 0.6, pitch=0.95)

    for k, q in enumerate(np.radians(np.arange(-41, 110, 4.3))):
        x, z = STONE[0] + math.cos(q) * REACH, STONE[2] + math.sin(q) * REACH
        g = float(b.ground(x, z))
        if abs(g - FLOOR) < 0.7:
            b.place('pedrinha', rounded((x, g, z)), k * 1.7, 0.85 + 0.3 * ((k * 7) % 5) / 5)

    for k, (x, z, tone, r) in enumerate(((232.4, -170.2, 'bola_a', 0.55), (233.4, -181.8, 'bola_b', 0.45), (230.9, -166.6, 'bola_c', 0.6))):
        c = Clay(tone, k)
        c.lathe([(0.0, 0.0), (0.38, 0.08), (0.71, 0.3), (0.92, 0.62), (1.0, 1.0)], ('paint_red', 'paint_yellow', 'cloth_green')[k], 14)
        c.lathe([(1.0, 1.0), (1.02, 0.94), (1.02, 1.06), (1.0, 1.0)], 'matte_white', 14)
        c.lathe([(1.0, 1.0), (0.92, 1.38), (0.71, 1.7), (0.38, 1.92), (0.0, 2.0)], ('paint_yellow', 'paint_blue', 'cloth_red')[k], 14)
        b.model(tone, c, reach=170)
        b.place(tone, rounded((x, float(b.ground(x, z)), z)), k, r)
        b.collider('cylinder', rounded((x, float(b.ground(x, z)) + r, z)), radius=r * 0.95, height=r * 2)

    signpost(b, trim, (234.8, 0, -181.2), yaw_of(0.62, 0.78), 4.6, 1.25, 'DOG HANDLES EXCEPTIONS||CÃO TRATA EXCEÇÕES', 0.5, 2.0, -0.05, seed=4)
    paw = stand(yaw_of(0.93, -0.12), 0, -0.05)
    p = np.array((234.0, float(b.ground(234.0, -174.6)) + 3.12, -174.6))
    trim.slab(circle(0.27, 10, 0.85), 0.12, 'cloth_white', 0.02, paw, p, back=False)
    for dx, dy, r in ((-0.33, 0.26, 0.11), (-0.12, 0.42, 0.12), (0.12, 0.42, 0.12), (0.33, 0.26, 0.11)):
        trim.slab(circle(r, 8, 1.25), 0.12, 'cloth_white', 0.02, paw, p + paw @ (dx, dy, 0), back=False)

    b.shed(heap, stone, straw)
    b.shed(trim, plate, eyes)
    dice = random.Random(6)
    for k, q in enumerate(perches(top, 9, 21, unburied(b, lambda q: q[1] > 50), 0.86, 2.2)):
        b.place('ramo' if k % 2 else 'ramo_claro', rounded(q), dice.uniform(0, TAU), dice.uniform(0.9, 1.4))
    for x, z, s, kind in ((204.0, -178.6, 1.7, 'menta'), (204.6, -180.8, 1.0, 'menta'), (203.4, -176.4, 1.2, 'rosa'), (232.6, -188.4, 1.8, 'menta'), (233.8, -189.6, 1.1, 'rosa'), (234.0, -187.2, 0.8, 'menta'), (203.6, -169.0, 1.4, 'rosa'), (202.9, -167.2, 0.9, 'menta'), (236.6, -190.4, 1.3, 'menta'), (221.6, -161.6, 1.3, 'menta'), (223.2, -160.8, 0.9, 'rosa')):
        b.place(f'cogu_{kind}', rounded((x, float(b.ground(x, z)) - 0.06, z)), dice.uniform(0, TAU), s)
    for x, y, z, s in ((209.6, 50.0, -184.8, 1.1), (213.0, 51.0, -184.4, 0.8), (218.4, 51.2, -184.6, 1.0), (224.2, 50.0, -185.4, 1.15)):
        b.place('cipo', rounded((x, y, z)), x, s)
    b.lamp((205.6, 45.2, -178.6), '#6affd0', 70, 0.5)
    b.lamp((232.0, 45.0, -187.4), '#6affd0', 70, 0.5)
    b.lamp((204.8, 44.8, -168.4), '#ff9ad8', 46, 0.4)
    b.lamp((217.0, 47.4, -188.4), '#ffb27a', 150, 0.9)
    b.lamp((218.0, 52.0, -174.0), '#8fb4ff', 420, 2.0)
    b.lamp((222.4, 43.4, -161.6), '#6affd0', 34, 0.4)
    b.point('perch', (217.5, 53.05, -193.9), yaw_of(0.4, 0.9), kind='owl')
    b.point('spark', rounded((220.8, float(b.ground(220.8, -186.6)), -186.6)), 0.0)
    b.data['clear'] += [[223, -176, 17], [217, -192, 14], [234, -174, 5], [212, -199, 8]]
    b.data['mown'].append([223, -176, 16, 16, 0])


def pebbles(b):
    h = Heap('pedrinha')
    rock(h, (0, 0.07, 0), (0.25, 0.17, 0.2), 'matte_white', 3, 7)
    b.model('pedrinha', h, reach=120, shadow=False)
