from arcano_den import glow_clay, signpost
from arcano_timber import *

O = np.array((327.0, 30.5, -85.0))
AIM = math.radians(27.9)
WAY = np.array((math.cos(AIM), 0.0, math.sin(AIM)))
SIDE = np.array((-math.sin(AIM), 0.0, math.cos(AIM)))
YAW = yaw_of(WAY[0], WAY[2])
WALL, GATE = 13.2, 15.8
TREE = O + WAY * 4.4
KEEP = O - WAY * 10.5
DAWN = light('#ffb98a')


def polar(a, r, y=0.0, centre=O):
    q = AIM + math.radians(a)
    return centre + np.array((math.cos(q) * r, y, math.sin(q) * r))


def yard(w, u, y=0.0):
    return O + WAY * w + SIDE * u + UP * y


class Warm(Heap):
    def put(self, piece, m, uv=None, angle=None, glow=None):
        return super().put(piece, m, uv, angle, DAWN * 0.2 if glow is None else glow)


def rosy(foot, power=0.55, low=0.16, fade=3.2):
    return lambda p: DAWN * (low + power * np.exp(-np.clip(p[:, 1] - foot, 0, None) / fade))[:, None]


HEARTS = {'roof_shingles': 'terracotta', 'terracotta': 'plaster_warm', 'roof_planks': 'terracotta'}
BUD = (0, 0.12, 0.3, 0.5, 0.7, 0.86, 1.0), (1.2, 1.4, 1.42, 1.16, 0.74, 0.4, 0.1)


def petals(heap, at, r, tall, m, count=5, lean=(0.0, 0.0), turn=0.0, glow=0.5):
    at, tilt = np.asarray(at, float), np.array((lean[0], 0.0, lean[1])) * tall
    around = np.linspace(0, TAU, count * 3, endpoint=False)
    rows = []
    for t in (0.0, 0.12, 0.3, 0.5, 0.68, 0.84, 0.95, 1.0):
        rr = np.interp(t, *BUD) * r * (1 + 0.03 * np.cos(count * (around - turn)) * (1 - t))
        rows.append(at + tilt * t ** 1.6 + UP * tall * t + np.stack([np.cos(around) * rr, 0 * around, np.sin(around) * rr], 1))
    loft(np.array(rows), HEARTS[m], heap, True, 2.2, (False, True), glow=lambda p: DAWN * (glow * (1.3 - (p[:, 1] - at[1]) / tall))[:, None], angle=60)
    high = 0.7
    steps = np.array((0.0, 0.18, 0.4, 0.62, 0.8, 0.92, 1.0))
    wide = np.array((1.0, 1.14, 1.06, 0.8, 0.5, 0.26, 0.02))
    flare = np.array((0.1, 0.12, 0.13, 0.15, 0.24, 0.38, 0.58))
    for k in range(count):
        a0 = turn + TAU * (k + 0.5) / count
        rows = []
        for q, w, f in zip(steps, wide, flare):
            half = TAU / count * 0.53 * w
            ring = []
            for side, thin in ((np.linspace(-1, 1, 5), 0.0), (np.linspace(1, -1, 3), 0.075)):
                for u in side:
                    rr = (np.interp(q * high, *BUD) + f - 0.045 * u * u - thin) * r
                    ring.append((math.cos(a0 + u * half) * rr, tall * high * q - 0.035 * tall * abs(u) * (0 < q < 1), math.sin(a0 + u * half) * rr))
            rows.append(at + np.array(ring) + tilt * (q * high) ** 1.6)
        rows = np.array(rows)
        loft(rows, m, heap, True, 2.2, glow=DAWN * (glow * (1.1 - 0.8 * np.repeat(steps, 9)))[:, None], angle=60, runs=steps * tall * high, core=at + UP * tall * 0.3)
    return at + UP * tall + tilt


def finial(clay, tip, size=1.0, kind='ball'):
    clay.lathe([(0.26 * size, -0.55 * size), (0.2 * size, -0.2 * size), (0.08 * size, 0.0), (0.07 * size, 0.42 * size)], 'metal_gold', 7, tip)
    if kind == 'star':
        frame = stand(YAW)
        clay.slab(star(0.5 * size), 0.16 * size, 'glow_star', 0.03, frame, np.asarray(tip) + UP * 0.86 * size)
    else:
        clay.lathe([(0.0, 0.36 * size), (0.2 * size, 0.46 * size), (0.27 * size, 0.66 * size), (0.2 * size, 0.86 * size), (0.0, 0.96 * size)], 'metal_gold', 8, tip)


def turret(b, stone, trim, at, r, tall, roof, m, windows, seed, lean=(0.0, 0.0), tip='ball', wall='plaster_white', count=5, cols=18):
    at = np.asarray(at, float)
    foot = at - UP
    t = Trunk([foot, foot + UP * (tall * 0.4 + 1) + np.array((lean[0], 0, lean[1])) * tall * 0.3, foot + UP * (tall + 1) + np.array((lean[0], 0, lean[1])) * tall], [(0, r * 1.2), (1.3, r * 1.14), (tall * 0.36 + 1, r * 1.07), (tall * 0.8 + 1, r * 0.95), (tall + 1.2, r * 1.0)])
    t.skin(stone, wall, 1.2, tall + 1, cols, 1.3, 4.0, glow=rosy(at[1]))
    t.skin(stone, 'plaster_warm', 0.0, 1.55, cols, 0.75, 4.0, lift=0.2, glow=rosy(at[1], 0.4))
    t.belt(stone, 'plaster_warm', 1.6, 0.2, cols, 6, 0.12)
    t.belt(stone, 'plaster_warm', tall + 0.75, 0.3, cols, 7, 0.16, 0.34)
    for k in range(int(r * 4)):
        q = TAU * k / int(r * 4)
        trim.lathe([(0.0, -0.36), (0.2, -0.16), (0.2, 0.05)], 'plaster_warm', 5, t.surface(tall + 0.45, q, 0.22))
    dice = random.Random(seed)
    for k in range(int(r * tall * 0.55)):
        q, s = dice.uniform(0, TAU), dice.uniform(2.0, tall + 0.2)
        if any(abs((q - AIM - math.radians(w[1]) + math.pi) % TAU - math.pi) < 0.2 + w[2] / r / 1.6 and abs(s - w[0] - 1) < w[3] * 0.5 + 0.7 for w in windows):
            continue
        p, frame = t.basis(s, q, -0.02)
        trim.block((dice.uniform(0.4, 0.62), dice.uniform(0.22, 0.3), 0.16), 'plaster_warm', 0, 0.03, p, frame)
    for s, a, w, h, kind in windows:
        window(trim, t.basis(s + 1, AIM + math.radians(a), 0.02), w, h, 'window_warm', 'planks_brown', 'plaster_warm', kind, bars=kind in ('arch', 'round'), deep=0.36)
        if kind == 'arch':
            p, frame = t.basis(s + 1, AIM + math.radians(a), 0.02)
            flowers(b, trim, p + frame @ (0, -h / 2 - 0.34, 0.42), frame, w + 0.5, seed + int(s * 10))
    top = petals(stone, t.centre(tall + 1.0) - UP * 0.1, r, roof, m, count, lean, seed)
    finial(trim, top - UP * 0.1, 0.55 + r * 0.16, tip)
    b.collider('cylinder', rounded(at + UP * tall / 2), radius=round(r * 1.12, 2), height=round(tall, 2))
    return t, top


def flowers(b, clay, at, frame, wide, seed):
    at = np.asarray(at, float)
    clay.block((wide, 0.32, 0.4), 'planks_brown', 0, 0.02, at, frame)
    clay.block((wide - 0.06, 0.22, 0.4), 'hedge', 0, 0.05, at + frame @ (0, 0.22, 0.02), frame)
    dice = random.Random(seed)
    many = max(3, int(wide / 0.42))
    for k in range(many):
        p = at + frame @ (-wide / 2 + wide * (k + 0.5) / many, 0.34 + dice.uniform(0, 0.12), dice.uniform(-0.06, 0.14))
        clay.lathe([(0.0, -0.1), (0.16, 0.02), (0.0, 0.13)], ('cloth_red', 'paint_yellow', 'cloth_white')[(k + seed) % 3], 5, p)


def sun(b, trim, at):
    frame = stand(YAW, 0.1, 0.06)
    f = lambda x, y, z=0.0: np.asarray(at) + frame @ (x, y, z)
    face = Heap('sol')
    disc = orb((0, 0, 0), (1.75, 1.7, 0.62), 22, 12)
    face.put(Piece(f(0, 0) + disc.points @ frame.T, disc.tris), 'paint_yellow', angle=80, glow=light('#ffb23e', 0.5))
    b.shed(face, shadow=False)
    for k in range(14):
        a = TAU * k / 14
        d = np.array((math.cos(a), math.sin(a), 0))
        s = np.array((-d[1], d[0], 0))
        r0, w = 1.72, 0.42 if k % 2 == 0 else 0.3
        r1 = (2.9 if k % 2 == 0 else 2.45) - 0.42 * max(0, -math.sin(a)) ** 3
        flat = [tuple((d * r0 - s * w)[:2]), tuple((d * (r0 + 0.5) - s * w * 0.8)[:2]), tuple((d * r1 + s * 0.12)[:2]), tuple((d * (r0 + 0.5) + s * w * 0.8)[:2]), tuple((d * r0 + s * w)[:2])]
        trim.slab(flat, 0.26, 'paint_yellow' if k % 2 == 0 else 'metal_rust', 0.05, frame, f(0, 0, 0.12))
    skin = lambda x, y: 0.62 * math.sqrt(max(0.05, 1 - (x / 1.75) ** 2 - (y / 1.7) ** 2))
    arc = lambda x, y, r, a0, a1, n=7: [f(x + r * math.cos(q), y + r * math.sin(q) * 0.72, skin(x + r * math.cos(q), y + r * math.sin(q) * 0.72) + 0.03) for q in np.linspace(math.radians(a0), math.radians(a1), n)]
    trim.tube(arc(-0.62, 0.3, 0.38, 200, 340), 0.085, 'cloth_black', 5)
    for x0 in (-0.92, -0.62, -0.32):
        trim.tube([f(x0, 0.08 - 0.06 * (x0 == -0.62), skin(x0, 0.1) + 0.02), f(x0 * 1.04, -0.12 - 0.05 * (x0 == -0.62), skin(x0, -0.1) + 0.06)], 0.05, 'cloth_black', 4)
    eye = orb((0, 0, 0), (0.33, 0.24, 0.16), 12, 7)
    for m, x, y, z, k in (('cloth_white', 0.62, 0.2, 0.0, 1.0), ('cloth_black', 0.6, 0.14, 0.12, 0.48)):
        h = Heap('sol_olho')
        h.put(Piece(f(x, y, skin(x, y) + z) + eye.points * k @ frame.T, eye.tris), m)
        b.shed(h, shadow=False)
    lid = orb((0, 0, 0), (0.38, 0.2, 0.2), 12, 7)
    h = Heap('sol_palpebra')
    h.put(Piece(f(0.62, 0.36, skin(0.62, 0.34) + 0.03) + lid.points @ frame.T, lid.tris), 'metal_gold')
    b.shed(h, shadow=False)
    trim.tube(arc(0.0, -0.42, 0.64, 203, 337, 9), 0.095, 'cloth_black', 5)
    cheek = Heap('sol_bochecha')
    for x in (-1.05, 1.05):
        blob = orb((0, 0, 0), (0.24, 0.18, 0.08), 10, 6)
        cheek.put(Piece(f(x, -0.36, skin(x, -0.36) + 0.01) + blob.points @ frame.T, blob.tris), 'cloth_red', glow=light('#ff5a78', 0.35))
    b.shed(cheek, shadow=False)
    hat = Clay('sol_touca', 7)
    cap = [f(-0.5, 1.2, 0.05), f(-0.62, 1.95, 0.05), f(-0.2, 2.65, 0.1), f(0.75, 2.85, 0.2), f(1.6, 2.35, 0.3), f(1.95, 1.65, 0.36)]
    hat.tube(flow(cap, 0.35), lambda t: 0.98 * (1 - t) ** 0.8 + 0.07, 'paint_blue', 12)
    band = [f(-0.42 + 1.12 * math.cos(q), 1.26 + 0.2 * math.sin(q * 1.0) * 0.3 - 0.1 * math.cos(q), 0.05 + 0.86 * math.sin(q)) for q in np.linspace(0, TAU, 17)]
    hat.tube(band, 0.2, 'cloth_white', 7)
    glow_clay(b, hat, light('#5f86ff', 0.3))
    trim.slab(star(0.34), 0.14, 'glow_star', 0.03, frame, f(2.0, 1.36, 0.4))


def gatehouse(b, stone, trim):
    mid = O + WAY * GATE
    hole, low, half = 4.0, 2.3, 1.1
    q = np.linspace(math.radians(-39), math.radians(219), 33)
    c, s = np.cos(q), np.sin(q)
    inner = np.stack([hole * c, low + hole * s], 1)
    up = np.maximum(s, 0)
    outer = np.stack([5.5 * np.sign(c) * np.abs(c) ** 0.55, low + 5.0 * up ** 0.75 + 1.9 * np.exp(-((np.degrees(q) - 90) / 24) ** 2) + np.where(s < 0, 2.6 * s / 0.63, 0)], 1)
    at = lambda flat, z: mid + SIDE * flat[:, :1] + UP * flat[:, 1:2] + WAY * z
    ring = outer - (0, low)
    grown = ring * (1 - 0.16 / np.linalg.norm(ring, axis=1))[:, None] + (0, low)
    rows = np.stack([at(outer, -half + 0.16), at(outer, half - 0.16), at(grown, half), at(inner, half), at(inner, -half), at(grown, -half)], 1)
    loft(rows, 'plaster_white', stone, True, 4.0, angle=40, glow=rosy(O[1], 0.42, 0.16, 4.0), core=None)
    loft(np.stack([at(outer, half - 0.1), at(outer + (0, 0.22), half - 0.1), at(outer + (0, 0.22), -half + 0.1), at(outer, -half + 0.1)], 1)[4:-4], 'plaster_warm', stone, True, 4.0, (True, True), angle=50)
    for k in range(17):
        a = math.radians(-36 + 252 * k / 16)
        d, e = np.array((math.cos(a), math.sin(a))), np.array((-math.sin(a), math.cos(a)))
        frame = np.stack([-(SIDE * e[0] + UP * e[1]), SIDE * d[0] + UP * d[1], WAY], 1)
        if np.linalg.det(frame) < 0:
            frame[:, 0] *= -1
        p = mid + SIDE * d[0] * (hole + 0.2) + UP * (low + d[1] * (hole + 0.2))
        for z, soft in ((half, 0.1), (-half, 0)):
            trim.block((1.0, 0.72, 0.34), 'roof_shingles' if k % 2 else 'plaster_warm', soft, 0.02, p + WAY * z, frame)
    out = stand(YAW)
    for s_ in (-1, 1):
        hinge = mid + SIDE * s_ * 4.35 + WAY * 1.35
        frame = stand(YAW + s_ * 1.72)
        leaf_ = [(0.0, 0.05), (3.3, 0.05), (3.3, 6.0), (2.9, 6.05), (1.9, 5.75), (0.9, 5.0), (0.25, 3.9), (0.0, 2.6)]
        swing = np.stack([-SIDE * s_, UP, WAY], 1)
        turn = math.radians(-97) * s_
        spin = np.array(((math.cos(turn), 0, math.sin(turn)), (0, 1, 0), (-math.sin(turn), 0, math.cos(turn))))
        face = spin @ np.stack([-SIDE * s_, UP, np.cross(-SIDE * s_, UP)], 1)
        trim.slab(leaf_, 0.26, 'planks_brown', 0.05, face, hinge, grain='y')
        for y in (0.9, 2.6, 4.3):
            trim.block((2.4 if y < 4 else 1.6, 0.26, 0.42), 'metal_gold', 0.05, 0, hinge + face @ (1.9 if y < 4 else 2.4, y, 0), face)
        trim.slab(heart(0.62), 0.4, 'window_warm', 0.03, face, hinge + face @ (2.05, 3.5, 0))
    p = mid - WAY * (half + 0.24) + UP * 7.0
    trim.block((5.2, 0.8, 0.2), 'planks_brown', 0.1, 0.02, p, out)
    b.text('SWEET DREAMS||BONS SONHOS', rounded(p - WAY * 0.13), YAW + math.pi, 0.52, '#fff1c8', 0.0, 4.8, glow=0.6)
    near, _ = turret(b, stone, trim, mid - WAY * 0.1 + SIDE * 6.7, 2.05, 7.6, 4.8, 'roof_shingles', ((3.0, 92, 0.95, 0.95, 'heart'), (5.6, -2, 0.8, 1.4, 'arch'), (5.4, 100, 0.8, 1.4, 'arch'), (3.2, 170, 0.9, 0.9, 'heart')), 2, (0.05, 0.03), 'star')
    turret(b, stone, trim, mid - WAY * 0.1 - SIDE * 6.7, 2.2, 6.4, 4.4, 'terracotta', ((2.9, -6, 0.95, 0.95, 'heart'), (4.7, 6, 0.8, 1.3, 'arch'), (4.6, -100, 0.8, 1.3, 'arch'), (3.0, 190, 0.9, 0.9, 'heart')), 3, (-0.04, -0.03))
    sun(b, trim, mid + WAY * (half + 0.35) + UP * 9.95)
    trim.beam(mid + UP * 8.7 - WAY * 0.6, mid + UP * 9.8 + WAY * 1.0, 0.5, 0.5, 'planks_brown', 0.05)
    p = mid + WAY * (half + 0.24) + UP * 7.0
    trim.block((6.4, 0.86, 0.2), 'planks_brown', 0.12, 0.02, p, out)
    trim.block((6.0, 0.1, 0.24), 'metal_gold', 0.03, 0, p + UP * 0.4, out)
    trim.block((6.0, 0.1, 0.24), 'metal_gold', 0.03, 0, p - UP * 0.4, out)
    b.text("DAYSTAR CASTLE||CASTELO D'ALVA", rounded(p + WAY * 0.13), YAW, 0.58, '#fff1c8', 0.0, 6.0, glow=0.75)
    p, frame = near.basis(3.3, AIM + 0.55, 0.06, 0.8)
    trim.slab([(x * 0.66, y * 0.92) for x, y in circle(1.0, 16)], 0.18, 'planks_brown', 0.05, frame, p)
    trim.tube([p + frame @ (0.64 * math.cos(q), 0.9 * math.sin(q), 0.1) for q in np.linspace(0, TAU, 17)], 0.07, 'metal_gold', 6)
    knob = orb((0, 0, 0), (0.36, 0.36, 0.24), 14, 8)
    h = Heap('campainha')
    h.put(Piece(p + frame @ (0, -0.2, 0.16) + knob.points @ frame.T, knob.tris), 'window_warm')
    b.shed(h, shadow=False)
    ring_ = p + frame @ (0, 1.02, 0.5)
    trim.tube([p + frame @ (0, 1.5, -0.1), p + frame @ (0, 1.62, 0.3), ring_], 0.06, 'metal_gold', 6)
    trim.lathe([(0.0, 0.02), (0.1, 0.0), (0.2, -0.18), (0.25, -0.42), (0.38, -0.6), (0.34, -0.62), (0.0, -0.5)], 'metal_gold', 12, ring_)
    trim.lathe([(0.0, -0.76), (0.1, -0.68), (0.0, -0.56)], 'metal_black', 7, ring_)
    b.lamp(mid + UP * 6.0 + WAY * 5.4, '#ffd08a', 210, 1.0)
    b.lamp(mid + UP * 4.6, '#ffc48a', 110, 0.8)
    for s_ in (-1, 1):
        b.collider('box', rounded(mid + SIDE * s_ * 5.0 + UP * 1.6), half=(0.85, 2.2, 1.15), yaw=YAW)
    b.point('flag', mid + SIDE * 6.7 + WAY * 0.2 + UP * 13.9, YAW, width=1.5, height=0.8, color='#ff9f7a', style='pennant')


def rampart(stone, path, tops, d0=0.0):
    path = np.asarray(path, float)
    way = np.gradient(path, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    out = np.stack([way[:, 2], 0 * way[:, 0], -way[:, 0]], 1)
    out *= np.sign(((path - O) * out).sum(1))[:, None]
    rows = [[c + o * d + UP * h for d, h in ((-0.62, d0 - 0.5), (-0.5, 0.35), (-0.42, tall - 0.3), (-0.2, tall), (0.2, tall), (0.42, tall - 0.3), (0.5, 0.35), (0.62, d0 - 0.5))] for c, o, tall in zip(path, out, tops)]
    loft(np.array(rows), 'plaster_white', stone, True, 3.0, (True, True), glow=rosy(O[1], 0.5, 0.14, 1.6), angle=50, core=None)


def ring_wall(b, stone, trim):
    tall = lambda q: 2.45 + 0.28 * math.sin(math.radians(q) * 9)
    for s_ in (1, -1):
        a = np.linspace(127, 37, 25)
        bend = [polar(q * s_, WALL + 0.12 * math.sin(math.radians(q) * 7)) for q in a]
        neck = [yard(w, u * s_) for w, u in ((11.5, 7.46), (12.5, 7.12), (13.4, 6.92), (14.3, 6.8))]
        rampart(stone, (bend + neck)[::-s_], ([tall(q) for q in a] + [2.6, 2.72, 2.84, 2.9])[::-s_])
        for k, q in enumerate(np.arange(41, 125, 7.6)):
            stone.put(orb(polar(q * s_, WALL, tall(q) + 0.02), (0.46, 0.44, 0.46), 7, 4), 'plaster_warm' if k % 2 else 'roof_shingles')
        stone.put(orb(yard(12.1, 7.24 * s_, 2.7), (0.5, 0.48, 0.5), 8, 5), 'roof_shingles')
        dice = random.Random(int(31 * s_))
        for k in range(22):
            q = dice.uniform(38, 124) * s_
            side = dice.choice((-1, 1))
            p = polar(q, WALL + side * 0.44, dice.uniform(0.6, 1.9))
            trim.block((dice.uniform(0.4, 0.66), dice.uniform(0.22, 0.32), 0.16), 'plaster_warm', 0, 0.03, p, stand(yaw_of(*(polar(q, 1) - O)[[0, 2]])))
        for k in range(8):
            q0, q1 = 35 + 92 * k / 8, 35 + 92 * (k + 1) / 8
            p = polar((q0 + q1) / 2 * s_, WALL, 1.2)
            turn = yaw_of(*(polar((q0 + q1) / 2 * s_, 1) - O)[[0, 2]])
            b.collider('box', rounded(p), half=(round(WALL * math.radians(q1 - q0) / 2 + 0.15, 2), 1.4, 0.5), yaw=turn)
        way = unit(yard(14.2, 6.8 * s_) - yard(10.8, 7.75 * s_))
        b.collider('box', rounded(yard(12.5, 7.2 * s_, 1.2)), half=(0.5, 1.4, 1.8), yaw=yaw_of(way[0], way[2]))
    for foot in (polar(128, 11.9), polar(232, 11.8)):
        way = unit(foot - KEEP)
        path = [KEEP + way * d for d in np.linspace(4.98, np.linalg.norm(foot - KEEP) - 1.6, 5)]
        rampart(stone, path, [3.1, 2.95, 2.85, 2.9, 3.0])
        for k in range(2):
            stone.put(orb(path[1 + k * 2] + UP * 2.95, (0.44, 0.42, 0.44), 8, 5), 'roof_shingles' if k else 'plaster_warm')
        b.collider('box', rounded(path[2] + UP * 1.4), half=(0.5, 1.6, 1.4), yaw=yaw_of(way[0], way[2]))
    for k, (q, side, s) in enumerate(((46, 1, 0.9), (52, 1, 1.0), (58, 1, 0.8), (88, -1, 0.9), (108, 1, 1.1), (112, 1, 0.8), (-44, 1, 0.9), (-50, 1, 1.1), (-90, -1, 1.0), (-104, 1, 0.9), (-109, 1, 1.0))):
        for j in range(3):
            p = polar(q + j * 1.7 - 1.7, WALL + side * 0.55, 0.7 + 0.75 * j)
            b.place('roseira', rounded(p), k + j * 2.0, s)


def sheep_face(heap, clay, at, frame, size=1.0):
    f = lambda x, y, z: np.asarray(at) + frame @ (np.array((x, y, z)) * size)
    for x, y, r in ((-0.3, 0.12, 0.2), (-0.16, 0.3, 0.21), (0.08, 0.36, 0.22), (0.28, 0.22, 0.21), (0.34, 0.0, 0.17), (-0.36, -0.08, 0.17)):
        knob = orb((0, 0, 0), (r * size, r * size, 0.12 * size), 9, 5)
        heap.put(Piece(f(x, y, 0.04) + knob.points @ frame.T, knob.tris), 'cloth_white')
    head = orb((0, 0, 0), (0.27 * size, 0.33 * size, 0.16 * size), 11, 7)
    heap.put(Piece(f(0, -0.06, 0.1) + head.points @ frame.T, head.tris), 'terracotta')
    for s_ in (-1, 1):
        ear = orb((0, 0, 0), (0.16 * size, 0.08 * size, 0.06 * size), 7, 4)
        heap.put(Piece(f(0.34 * s_, 0.02, 0.08) + ear.points @ frame.T, ear.tris), 'terracotta')
        clay.tube([f(0.12 * s_ + 0.07 * math.cos(q), 0.0 - 0.05 * math.sin(q), 0.26) for q in np.linspace(0, math.pi, 6)], 0.016 * size, 'granite_black', 4)
    clay.tube([f(0.07 * math.cos(q), -0.2 - 0.045 * math.sin(q), 0.25) for q in np.linspace(0, math.pi, 6)], 0.014 * size, 'granite_black', 4)


def parlour(b, trim):
    frame = np.stack([-SIDE, UP, WAY], 1)
    hall = lambda x, y, z: KEEP + frame @ (x, y, z)
    with trim.at(KEEP, YAW):
        trim.block((2.6, 4.4, 0.9), 'plaster_white', 0.12, 0.04, (0, 2.2, 4.0))
        trim.block((3.1, 0.3, 1.2), 'planks_brown', 0.07, 0.02, (0, 2.25, 3.85))
        trim.slab(arch(1.6, 1.7, 7), 0.1, 'granite_black', 0.02, np.stack([-EAST, UP, -SOUTH], 1), (0, 0.12, 3.54), back=False)
        for k in range(7):
            q = math.pi * k / 6
            trim.block((0.34, 0.3, 0.2), 'roof_shingles' if k % 2 else 'plaster_warm', 0.04, 0.02, (math.cos(q) * 0.95, 1.0 + math.sin(q) * 0.95, 3.5), np.array(((math.sin(q), math.cos(q), 0), (-math.cos(q), math.sin(q), 0), (0, 0, 1.0))))
        for k in range(3):
            trim.log((-0.5 + 0.1 * k, 0.24 + 0.14 * (k == 1), 3.3), (0.5 - 0.1 * k, 0.24 + 0.14 * (k == 1), 3.36), 0.1, 0.09, 'bark', 6)
        trim.block((1.7, 1.36, 0.12), 'metal_gold', 0.06, 0.02, (0, 3.26, 3.5))
        trim.block((1.4, 1.06, 0.1), 'cloth_blue', 0, 0, (0, 3.26, 3.42))
        for x in (-1.25, 1.25):
            trim.lathe([(0.1, 0.0), (0.14, 0.05), (0.04, 0.1), (0.04, 0.24), (0.1, 0.28)], 'metal_gold', 8, (x, 2.4, 3.6))
            trim.lathe([(0.06, 0.26), (0.06, 0.52), (0.0, 0.53)], 'cloth_white', 6, (x, 2.4, 3.6))
            trim.lathe([(0.0, 0.52), (0.05, 0.6), (0.0, 0.74)], 'glow_star', 6, (x, 2.4, 3.6))
        for z in (-2.6, 0.0, 2.5):
            trim.block((2 * math.sqrt(4.7 ** 2 - z * z), 0.32, 0.34), 'planks_dark', 0, 0.02, (0, 4.3, z))
        trim.block((3.6, 0.05, 2.6), 'cloth_red', 0.02, 0, (0, 0.09, 0.9))
        trim.block((3.2, 0.06, 2.2), 'cloth_white', 0.02, 0, (0, 0.1, 0.9))
        for k, (x, z, tone, q) in enumerate(((-1.5, 2.3, 'cloth_blue', 0.6), (1.4, 2.2, 'paint_yellow', -0.4), (0.9, 0.2, 'cloth_green', 0.3), (-2.9, -1.0, 'cloth_red', 1.1))):
            trim.block((0.95, 0.34, 0.95), tone, 0.15, 0.03, (x, 0.25, z), stand(q))
            trim.lathe([(0.0, 0.0), (0.09, 0.03), (0.0, 0.06)], 'metal_gold', 6, (x, 0.42, z))
        with trim.at((-2.3, 0.0, 0.6)):
            trim.lathe([(0.85, 0.86), (0.92, 0.9), (0.88, 0.98), (0.02, 0.98)], 'planks_brown', 16, (0.0, 0.05, 0.0))
            trim.lathe([(0.45, 0.02), (0.12, 0.2), (0.1, 0.8), (0.4, 0.9)], 'planks_dark', 9, (0.0, 0.05, 0.0))
            for k, (r_, y, tone) in enumerate(((0.58, 0.0, 'cloth_red'), (0.44, 0.3, 'cloth_white'), (0.29, 0.58, 'paint_yellow'))):
                trim.lathe([(r_, 0.0), (r_, 0.24), (r_ - 0.05, 0.3), (0.02, 0.3)], tone, 14, (0.0, 1.04 + y, 0.0))
                for j in range(7 - k):
                    q = TAU * j / (7 - k)
                    trim.lathe([(0.0, -0.05), (0.06, 0.01), (0.0, 0.07)], 'cloth_white' if k != 1 else 'cloth_red', 5, (math.cos(q) * r_ * 0.86, 1.36 + y, math.sin(q) * r_ * 0.86))
            trim.lathe([(0.03, 0), (0.03, 0.26), (0.0, 0.26)], 'cloth_white', 5, (0.0, 1.92, 0.0))
            trim.lathe([(0.0, 0.0), (0.05, 0.08), (0.0, 0.2)], 'glow_star', 6, (0.0, 2.18, 0.0))
        with trim.at((2.5, 0.0, 0.7), 0.95):
            trim.block((1.7, 0.5, 1.5), 'cloth_green', 0.16, 0.03, (0, 0.42, 0))
            trim.block((1.8, 1.7, 0.5), 'cloth_green', 0.2, 0.03, (0, 1.05, 0.7))
            for x in (-0.86, 0.86):
                trim.block((0.4, 0.95, 1.5), 'cloth_green', 0.16, 0.03, (x, 0.55, 0.0))
            trim.block((1.1, 0.24, 1.0), 'cloth_white', 0.1, 0.03, (0, 0.72, -0.1))
            trim.block((0.7, 0.6, 0.22), 'cloth_red', 0.09, 0.03, (0.1, 1.06, 0.34))
        dice = random.Random(12)
        for s_ in (-1, 1):
            with trim.at((s_ * 2.75, 0.0, 3.05), s_ * 0.72):
                for y in (0.1, 0.95, 1.8, 2.65):
                    trim.block((2.0, 0.1, 0.5), 'planks_brown', 0, 0.01, (0, y, 0))
                for x in (-1.0, 1.0):
                    trim.block((0.1, 2.65, 0.54), 'planks_dark', 0, 0.01, (x, 1.38, 0))
                for y in (0.15, 1.0, 1.85):
                    x = -0.86
                    while x < 0.8:
                        w, h = dice.uniform(0.1, 0.2), dice.uniform(0.42, 0.64)
                        if dice.random() < 0.8:
                            trim.block((w * 0.92, h, 0.36), dice.choice(('cloth_red', 'cloth_blue', 'cloth_green', 'paint_yellow', 'cloth_white')), 0, 0.01, (x + w / 2, y + h / 2, -0.04))
                        x += w
    soft = Heap('salao')
    sheep_face(soft, trim, hall(0, 3.2, -3.34), stand(YAW), 1.25)
    ring_ = [hall(0.95 * math.cos(q), 3.25, 0.4 + 0.95 * math.sin(q)) for q in np.linspace(0, TAU, 17)]
    trim.tube(ring_, 0.07, 'metal_gold', 6)
    stars = Heap('lustre')
    for k in range(6):
        q = TAU * k / 6
        p = hall(0.95 * math.cos(q), 3.25, 0.4 + 0.95 * math.sin(q))
        trim.tube([p, hall(0, 4.4, 0.4)], 0.025, 'metal_gold', 4)
        knob = orb((0, 0, 0), (0.17, 0.2, 0.17), 8, 6)
        stars.put(Piece(p + UP * 0.2 + knob.points, knob.tris), 'glow_star')
    b.shed(stars, shadow=False)
    tones = ('cloth_red', 'paint_yellow', 'cloth_green', 'cloth_white', 'cloth_blue')
    for z, sag in ((2.45, 0.7), (-1.0, 0.8)):
        half = 3.9 if z > 0 else 4.2
        line = [hall(x, 4.1 - sag * (1 - (x / half) ** 2), z) for x in np.linspace(-half, half, 13)]
        trim.tube(line, 0.02, 'rope', 4)
        for k in range(12):
            u, v = line[k], line[k + 1]
            m = (u + v) / 2
            for turn in (0, 1):
                soft.put(Piece(np.array([u + (m - u) * 0.12, m - UP * 0.42, v + (m - v) * 0.12]), [(0, 1, 2) if turn else (0, 2, 1)]), tones[k % 5])
    b.shed(soft, shadow=False)
    fires = Clay('lareira', 5)
    from arcano_fire import flame
    for k, (x, tall_, rr, m) in enumerate(((-0.34, 0.85, 0.22, 'glow_fire'), (0.05, 1.15, 0.29, 'glow_volt'), (0.38, 0.75, 0.2, 'glow_fire'))):
        with fires.at(hall(x, 0.16, -3.36)):
            flame(fires, tall_, rr, m, k + 2, 7, 7)
    b.shed(fires, shadow=False)
    b.lamp(hall(0, 1.4, -2.4), '#ff9a4a', 90, 0.4)
    b.lamp(hall(0, 2.9, 0.6), '#ffd9a0', 150, 0.7)


def keep(b, stone, trim):
    r, tall = 4.7, 9.0
    base = KEEP - UP
    t = Trunk([base, base + UP * 5, base + UP * (tall + 1)], [(0, r * 1.12), (1.2, r * 1.1), (3.6, r * 1.09), (6.6, r * 1.0), (tall + 1.2, r * 0.94)])
    gap, high = math.radians(24), 5.35
    glow = rosy(O[1], 0.6, 0.18, 4.0)
    a = AIM + np.linspace(gap, TAU - gap, 34)
    s = np.linspace(1.0, high, 5)
    rows = t.surface(s[:, None], a[None])
    shine = glow(rows.reshape(-1, 3))
    loft(rows, 'plaster_white', stone, False, 4.0, glow=shine, core=t.centre(3), runs=s)
    t.skin(stone, 'plaster_white', high, tall + 1, 38, 1.2, 4.0, glow=glow)
    a = AIM + np.linspace(gap + 0.05, TAU - gap - 0.05, 32)
    rows = np.stack([t.surface(q, a, 0.22) for q in (0.0, 1.55)])
    loft(rows, 'plaster_warm', stone, False, 4.0, glow=glow(rows.reshape(-1, 3)), core=t.centre(1))
    a = AIM + np.linspace(gap, TAU - gap, 30)
    rows = np.stack([t.surface(q, a, k) for q, k in ((0.95, -0.35), (3.2, -0.35), (high + 0.4, -0.4))])
    piece, uv = loft(rows, None, None, False, 4.0, core=t.centre(3))
    piece.flip()
    stone.put(piece, 'plaster_warm', uv, glow=DAWN * 0.55)
    ring = t.surface(high + 0.1, np.linspace(0, TAU, 24, endpoint=False), -0.3)
    lid = Piece(np.vstack([ring, t.centre(high + 0.1)[None]]), [(k, (k + 1) % 24, 24) for k in range(24)])
    n = np.cross(lid.points[lid.tris[:, 1]] - lid.points[lid.tris[:, 0]], lid.points[lid.tris[:, 2]] - lid.points[lid.tris[:, 0]])
    if n[:, 1].sum() > 0:
        lid.flip()
    stone.put(lid, 'planks_brown', glow=DAWN * 0.4)
    floor_ = Heap('sala')
    disc = t.surface(1.06, np.linspace(0, TAU, 24, endpoint=False), -0.2)
    lid = Piece(np.vstack([disc, t.centre(1.06)[None]]), [(k, (k + 1) % 24, 24) for k in range(24)])
    n = np.cross(lid.points[lid.tris[:, 1]] - lid.points[lid.tris[:, 0]], lid.points[lid.tris[:, 2]] - lid.points[lid.tris[:, 0]])
    if n[:, 1].sum() < 0:
        lid.flip()
    floor_.put(lid, 'planks_deck')
    b.shed(floor_, shadow=False)

    w, h = 3.5, 4.2
    front = KEEP + WAY * (t.reach(3.0, AIM) - 0.2)
    frame = np.stack([-SIDE, UP, WAY], 1)
    arc = np.array(arch(w, h, 12)[1:] + arch(w, h, 12)[:1])
    big = np.array([(np.clip(x * 1.35, -2.35, 2.35), min(4.75, y * 1.16 + 0.05)) for x, y in arc])
    at = lambda flat, z: np.array([front + frame @ (x, y, z) for x, y in flat])
    loft(np.stack([at(big, -0.7), at(big, 0.55), at(big * 0.97 + (0, 0.04), 0.72), at(arc * 1.05, 0.72), at(arc, 0.55), at(arc, -0.9)], 1), 'plaster_warm', stone, True, 4.0, (True, True), angle=45, glow=DAWN * 0.35)
    for k in range(9):
        q = math.pi * k / 8
        p = front + frame @ ((w / 2 + 0.34) * math.cos(q), h - w / 2 + (w / 2 + 0.34) * math.sin(q), 0.74)
        d, e = np.array((math.cos(q), math.sin(q), 0)), np.array((math.sin(q), -math.cos(q), 0))
        trim.block((0.74, 0.62, 0.22), 'roof_shingles' if k % 2 else 'plaster_white', 0.08, 0.02, p, np.stack([frame @ e, frame @ d, WAY], 1))
    for s_ in (-1, 1):
        hinge = front + frame @ (s_ * (w / 2 + 0.14), 0.06, 1.0)
        turn = s_ * math.radians(200)
        axis = np.stack([-frame[:, 0] * s_ * math.cos(abs(turn)) + WAY * math.sin(abs(turn)), UP, np.cross(-frame[:, 0] * s_ * math.cos(abs(turn)) + WAY * math.sin(abs(turn)), UP)], 1)
        leaf_ = [(0, 0), (1.7, 0), (1.7, 4.05), (1.35, 4.0), (0.75, 3.7), (0.3, 3.15), (0.0, 2.5)]
        trim.slab(leaf_, 0.18, 'planks_brown', 0.04, axis, hinge, grain='y')
        for y in (0.8, 2.3):
            trim.block((1.3, 0.2, 0.28), 'metal_gold', 0.04, 0, hinge + axis @ (0.85, y, 0), axis)
    for k in range(2):
        trim.block((4.2 + 0.8 * k, 0.16, 0.7), 'plaster_white', 0.05, 0.02, front + frame @ (0, -0.0 - 0.0 * k, 0.95 + 0.62 * k) - UP * (0.02 + 0.06 * k), frame)

    parlour(b, trim)
    b.lamp(front + WAY * 2.4 + UP * 3.2, '#ffcf96', 110, 0.5)

    t.belt(stone, 'plaster_warm', high + 0.35, 0.2, 36, 6, 0.1)
    t.belt(stone, 'plaster_warm', tall + 0.72, 0.36, 36, 7, 0.2, 0.4)
    for k in range(20):
        trim.lathe([(0.0, -0.4), (0.23, -0.18), (0.23, 0.05)], 'plaster_warm', 5, t.surface(tall + 0.34, TAU * k / 20, 0.26))
    for a, s, w_, h_, kind in ((0, 7.4, 1.9, 1.9, 'heart'), (46, 7.2, 1.5, 1.5, 'moon'), (-46, 7.2, 1.0, 1.7, 'arch'), (88, 7.0, 1.0, 1.7, 'arch'), (-88, 7.2, 1.4, 1.4, 'moon'), (62, 3.6, 1.0, 1.7, 'arch'), (-62, 3.6, 1.0, 1.7, 'arch'), (140, 6.8, 1.3, 1.3, 'heart'), (-140, 6.8, 1.0, 1.7, 'arch'), (152, 4.0, 1.0, 1.6, 'arch'), (-152, 4.0, 1.0, 1.6, 'arch')):
        q = AIM + math.radians(a)
        window(trim, t.basis(s, q, 0.02), w_, h_, 'window_warm', 'planks_brown', 'plaster_warm', kind, bars=kind == 'arch', deep=0.42)
        if kind == 'arch':
            p, f_ = t.basis(s, q, 0.02)
            flowers(b, trim, p + f_ @ (0, -h_ / 2 - 0.34, 0.42), f_, w_ + 0.6, int(s * 10 + a))
    p, f_ = t.basis(1.95, AIM + math.pi, 0.1)
    window(trim, (p, f_), 1.5, 1.9, 'planks_dark', 'planks_brown', 'plaster_warm', 'arch', bars=False, deep=0.5)
    trim.slab(heart(0.26), 0.12, 'window_warm', 0.02, f_, p + f_ @ (0, 0.25, 0.2), back=False)
    trim.lathe([(0.0, -0.07), (0.07, 0.0), (0.0, 0.07)], 'metal_gold', 6, p + f_ @ (0.48, -0.25, 0.26))
    trim.block((1.5, 0.1, 0.9), 'cloth_red', 0.03, 0.01, p + f_ @ (0, -0.98, 0.75), f_)
    for k in range(5):
        q = p + f_ @ (0.35 * (-1) ** k, 0, 1.7 + 0.95 * k)
        stone.put(orb((q[0], float(b.ground(q[0], q[2])) + 0.0, q[2]), (0.5, 0.09, 0.4), 9, 4), 'plaster_warm' if k % 2 else 'plaster_white')
    for a, s, k in ((166, 2.0, 0), (163, 3.0, 1), (165, 4.0, 2), (168, 5.0, 3), (164, 6.0, 4), (172, 6.7, 5), (-166, 2.0, 6), (-168, 3.0, 7), (-165, 4.0, 8), (118, 2.2, 9), (120, 3.2, 10)):
        p = t.surface(s, AIM + math.radians(a), 0.12)
        b.place('roseira', rounded(p), k * 1.3, 1.0 + 0.1 * (k % 3))
    top = petals(stone, t.centre(tall + 1.0) - UP * 0.1, r * 0.93, 8.0, 'roof_shingles', 6, (0.03, 0.05), 0.3)
    finial(trim, top - UP * 0.15, 1.35, 'star')
    spout = [t.surface(5.0, AIM - math.pi / 2, -0.3), t.surface(5.2, AIM - math.pi / 2, 1.3), t.surface(6.6, AIM - math.pi / 2, 2.5), t.surface(9.2, AIM - math.pi / 2, 3.1), t.surface(11.4, AIM - math.pi / 2, 4.3)]
    trim.tube(flow(spout, 0.7), lambda q: 0.95 - 0.42 * q, 'plaster_white', 11)
    lip = np.asarray(spout[-1])
    trim.lathe([(0.52, -0.4), (0.74, -0.1), (0.76, 0.12), (0.56, 0.2), (0.4, 0.0)], 'plaster_warm', 11, lip)
    b.point('smoke', lip + UP * 0.8, 0.0, size=1.1)
    grip = [t.surface(9.0, AIM + math.pi / 2, -0.2), t.surface(9.5, AIM + math.pi / 2, 1.6), t.surface(8.4, AIM + math.pi / 2, 3.1), t.surface(5.8, AIM + math.pi / 2, 3.3), t.surface(3.6, AIM + math.pi / 2, 2.0), t.surface(3.0, AIM + math.pi / 2, -0.2)]
    trim.tube(flow(grip, 0.8), 0.46, 'plaster_warm', 9)
    b.collider('box', rounded(KEEP - WAY * 1.4 + UP * 4.5), half=(4.6, 5.0, 3.4), yaw=YAW)
    for s_ in (-1, 1):
        b.collider('box', rounded(KEEP + SIDE * s_ * 3.5 + WAY * 2.6 + UP * 4.5), half=(1.35, 5.0, 1.6), yaw=YAW)
    b.lamp(KEEP + UP * 13 + WAY * 6.5, '#ffb98a', 380, 1.2)
    return t


def apple(heap, p, size, turn, n=10):
    rows = ((0.02, -0.17), (0.12, -0.23), (0.22, -0.12), (0.285, 0.07), (0.25, 0.21), (0.14, 0.24), (0.02, 0.13))
    q = np.array([(r * math.cos(TAU * k / n), y, r * math.sin(TAU * k / n)) for r, y in rows for k in range(n)])
    tris = [t for i in range(len(rows) - 1) for k in range(n) for t in ((i * n + k, (i + 1) * n + k, i * n + (k + 1) % n), (i * n + (k + 1) % n, (i + 1) * n + k, (i + 1) * n + (k + 1) % n))]
    heap.put(Piece(p + q * size, tris), 'paint_yellow', angle=80, glow=light('#ff9a1c') * (0.4 + 0.5 * np.clip(0.5 - q[:, 1] * 2, 0, 1))[:, None])
    way = (math.cos(turn), 0.25, math.sin(turn))
    leaf(heap, p + UP * 0.2 * size, way, UP, 0.36 * size, 0.22 * size, 'cloth_green')


def apple_tree(b, heap, trim):
    base = TREE - UP * 0.3
    soft = Soft(0.35)
    soft.path([base, base + (0.35, 1.7, 0.1), base + (-0.1, 3.4, -0.2), base + (0.2, 5.0, 0.0)], (0.92, 0.6, 0.52, 0.42), 0.6, knots=0.08, seed=4)
    for q, far, up in ((0.3, 2.2, 6.4), (2.2, 2.0, 6.9), (4.1, 2.3, 6.2), (5.4, 1.7, 7.2)):
        d = np.array((math.cos(q), 0, math.sin(q)))
        soft.path([base + (0.1, 4.2, -0.1), base + d * far * 0.5 + UP * (4.2 + (up - 4.2) * 0.55), base + d * far + UP * up], (0.4, 0.28, 0.16), 0.6, seed=int(q * 10))
    for k in range(6):
        d = np.array((math.cos(k * TAU / 6), 0, math.sin(k * TAU / 6)))
        soft.path([base + UP * 0.9, base + d * 0.95 + UP * 0.42, base + d * 1.9 + UP * 0.1], (0.42, 0.28, 0.08), 0.4, seed=k)
    sprout(heap, soft, 560, 2.0, 0.08, 0.2, bark='wood_plain', edge=3)
    crown = Soft(0.7)
    blobs = ((0, 7.4, 0, 2.3), (1.7, 6.8, 0.6, 1.8), (-1.5, 7.0, 0.9, 1.75), (0.4, 6.9, -1.8, 1.8), (-0.9, 8.4, -0.6, 1.7), (0.9, 8.6, 0.5, 1.6), (-0.4, 6.6, 1.9, 1.5), (-1.4, 6.7, -1.65, 1.55))
    for x, y, z, r in blobs:
        p = base + (x, y, z)
        crown.path([p, p + (0.05, 0.05, 0)], (r, r), 1.0)
    piece = crown.mesh(0.42, 950, 0.1)
    q = piece.points
    piece.points = q + piece.normals * (0.16 * np.sin(q[:, 0] * 4.1) * np.sin(q[:, 1] * 4.7 + 1) * np.sin(q[:, 2] * 4.3 + 2))[:, None]
    heap.put(piece, 'hedge', glow=light('#ffd98a') * (0.10 + 0.3 * np.clip((base[1] + 7.4 - q[:, 1]) / 2.6, 0, 1))[:, None])
    gold = Heap('macas')
    dice = np.random.default_rng(10)
    out = piece.points + piece.normals * 0.05
    order = np.argsort(dice.uniform(size=len(out)))
    some = []
    for i in order:
        if piece.normals[i, 1] < 0.55 and all(np.linalg.norm(out[i] - out[j]) > 1.05 for j in some):
            some.append(i)
            if len(some) == 21:
                break
    for i in some:
        p = out[i]
        apple(gold, p - UP * 0.12, 1.15, 2.4 * i)
        trim.tube([p + UP * 0.02, p + UP * 0.28 + (0.04, 0, 0)], 0.025, 'planks_dark', 4)
    b.shed(gold, shadow=False)
    for p in perches(piece, 20, 12, None, -0.45, 0.95):
        size = dice.uniform(0.85, 1.35)
        for k in range(4):
            q = TAU * k / 4 + dice.uniform(-0.4, 0.4)
            leaf(heap, p - UP * 0.1, (math.cos(q), dice.uniform(0.2, 0.9), math.sin(q)), UP, dice.uniform(0.6, 0.95) * size, dice.uniform(0.36, 0.5) * size, 'hedge', light('#ffe08a', 0.3 + 0.08 * (k % 3)))
    b.collider('cylinder', rounded(base + UP * 2.4), radius=0.95, height=5.0)
    seat_ = Clay('balanco', 4)
    for s in (-1, 1):
        seat_.tube([(s * 0.34, 0.0, 0), (s * 0.36, -3.6, 0)], 0.028, 'rope', 4)
    seat_.block((0.95, 0.09, 0.42), 'planks_brown', 0.03, 0.01, (0, -3.62, 0))
    b.model('balanco', seat_, reach=120)
    b.mover('balanco', ['balanco'], 'swing', at=rounded(base + (1.05, 4.95, 1.3)), axis='x', angle=0.2, period=3.1)
    b.lamp(TREE + UP * 4.6 + WAY * 1.6, '#ffc861', 170, 0.6)
    for a in (45, 135, 225, 315):
        b.lamp(TREE + (polar(a, 1) - O) * 6.4 + UP * 3.6, '#ffcf8c', 130, 0.9)


def garlands(b, trim):
    bulbs = Heap('varal_luz')
    crown = TREE + UP * 7.4
    for p in (yard(GATE - 1.7, 5.9, 5.9), yard(GATE - 1.7, -5.8, 5.2), polar(232, 9.4, 6.4), polar(128, 9.3, 4.9), polar(76, 11.7, 4.4)):
        far = np.linalg.norm(p - crown)
        line = [crown + (p - crown) * t - UP * far * 0.36 * t * (1 - t) for t in np.linspace(0.12, 1, 15)]
        trim.tube(line, 0.025, 'rope', 3)
        s = measure(np.array(line))
        for k, d in enumerate(np.arange(2.2, s[-1] - 0.3, 0.95)):
            q = np.array([np.interp(d, s, np.array(line)[:, i]) for i in range(3)])
            bulbs.put(orb(q - UP * 0.13, (0.1, 0.14, 0.1), 5, 3), 'glow_star')
    b.shed(bulbs, shadow=False)


def court(b):
    from arcano_yard import mosaic, ring
    flat = lambda p: np.asarray(p)[[0, 2]]
    c = flat(TREE)
    w = flat(WAY)
    s = flat(SIDE)

    def apron(r, half):
        bow = np.linspace(math.radians(-126), math.radians(126), 23)
        return np.array([c + w * 7.4 - s * half, c + w * 11.9 - s * half] + [c + w * (14.7 + r * math.cos(q)) + s * r * math.sin(q) for q in bow] + [c + w * 11.9 + s * half, c + w * 7.4 + s * half])

    patch = lambda d0, d1, u0, u1: np.array([c + w * d0 - s * u0, c + w * d1 - s * u1, c + w * d1 + s * u1, c + w * d0 + s * u0])
    layers = [(apron(3.8, 3.55), 'plaster_white'), (ring(c, 9.2, 54), 'plaster_white'), (ring(c, 8.8, 54), 'floor_cream'), (apron(3.4, 3.2), 'floor_cream')]
    for k in range(12):
        a0 = AIM + TAU * (k + 0.5) / 12
        d0, d1 = np.array((math.cos(a0 - 0.13), math.sin(a0 - 0.13))), np.array((math.cos(a0 + 0.13), math.sin(a0 + 0.13)))
        tip = np.array((math.cos(a0), math.sin(a0)))
        layers.append((np.array([c + d0 * 4.3, c + tip * (8.2 if k % 2 else 6.7), c + d1 * 4.3]), 'paint_yellow' if k % 2 else 'floor_ember'))
    layers.append((patch(-8.5, -10.3, 1.9, 2.0), 'floor_cream'))
    layers += [(patch(13.65, 16.15, 2.5, 2.5), 'cloth_blue'), (patch(13.9, 15.9, 2.25, 2.25), 'cloth_red')]
    layers.append((ring(c, 4.15, 36), 'plaster_white'))
    layers.append((ring(c, 3.7, 36), None))
    dice = np.random.default_rng(3)
    grid = np.stack(np.meshgrid(np.arange(c[0] - 10, c[0] + 18, 1.5), np.arange(c[1] - 10, c[1] + 13, 1.5)), -1).reshape(-1, 2)
    grid = grid + dice.uniform(-0.3, 0.3, grid.shape)
    from arcano_yard import within
    keep_ = np.zeros(len(grid), bool)
    for loop, m in layers[:4]:
        keep_ |= within(np.asarray(loop), grid)
    keep_ &= np.linalg.norm(grid - c, axis=1) > 4.4
    floor = Heap('corte')
    warm = lambda q: DAWN * (0.2 + 0.34 * np.exp(-((np.linalg.norm(q[:, [0, 2]] - c, axis=1) - 4.5) / 5.5) ** 2))[:, None]
    mosaic(floor, layers, b.ground_at, grid[keep_], glow=warm)
    b.shed(floor, shadow=False)
    for k in range(12):
        a0 = TAU * k / 12
        b.data['mown'].append([round(float(c[0] + math.cos(a0) * 6.5), 2), round(float(c[1] + math.sin(a0) * 6.5), 2), 2.7, 2.5, round(-a0, 3)])
    lane = yard(16.7, 0)
    b.data['mown'].append([round(float(lane[0]), 2), round(float(lane[2]), 2), 6.3, 3.7, round(-AIM, 3)])
    for half in ((5.0, 3.1), (3.1, 5.0)):
        b.data['mown'].append([round(float(KEEP[0]), 2), round(float(KEEP[2]), 2), *half, round(-AIM, 3)])
    q = c + w * 14.9
    b.text('WIPE YOUR PAWS||LIMPE AS PATAS', rounded((q[0], float(b.ground(*q)) + 0.07, q[1])), YAW, 0.52, '#fff6e6', math.pi / 2, 4.2, glow=0.25)


def counter(b, trim, at, yaw):
    frame = stand(yaw)
    f = lambda u, v, w: at + frame @ (u, v, w)
    for s_ in (-1, 1):
        trim.log(f(1.5 * s_, -0.3, 0), f(1.42 * s_, 2.55, 0), 0.14, 0.11, 'planks_brown', 7)
        trim.lathe([(0.0, 0.0), (0.17, 0.09), (0.0, 0.26)], 'metal_gold', 7, f(1.42 * s_, 2.52, 0))
        trim.block((0.26, 0.2, 1.1), 'planks_brown', 0.05, 0.02, f(1.5 * s_, 0.06, 0), frame)
    trim.block((3.1, 0.24, 0.2), 'planks_brown', 0.06, 0.02, f(0, 2.4, 0), frame)
    trim.block((3.1, 0.5, 0.2), 'planks_brown', 0.06, 0.02, f(0, 0.62, 0), frame)
    wool = Heap('contador')
    for row, (left, right) in enumerate(((3, 1), (1, 3), (4, 1), (2, 2))):
        y = 2.1 - 0.32 * row
        trim.tube([f(-1.45, y, 0), f(1.45, y, 0)], 0.026, 'metal_gold', 5)
        for k in range(left + right):
            u = -1.2 + 0.31 * k if k < left else 1.2 - 0.31 * (k - left)
            dark = row == 2 and k == left - 1
            wool.put(orb(f(u, y, 0), (0.15, 0.14, 0.15), 7, 5), 'planks_dark' if dark else 'cloth_white')
            wool.put(orb(f(u - 0.03, y + 0.0, 0.14), (0.07, 0.085, 0.06), 6, 4), 'terracotta')
    b.shed(wool)
    b.text('COUNTING SHEEP||CONTANDO CARNEIRINHOS', rounded(f(0, 0.62, 0.115)), yaw, 0.2, '#fff1c8', 0.0, 2.6, glow=0.35)
    b.collider('box', rounded(f(0, 1.2, 0)), half=(1.6, 1.4, 0.35), yaw=yaw)


def tea(b, trim, at):
    trim.lathe([(0.95, 0.62), (1.05, 0.66), (1.0, 0.76), (0.02, 0.76)], 'planks_brown', 15, at)
    trim.lathe([(0.5, 0.0), (0.16, 0.14), (0.14, 0.55), (0.45, 0.66)], 'planks_dark', 9, at)
    trim.lathe([(0.0, 0.0), (0.3, 0.04), (0.36, 0.2), (0.3, 0.38), (0.12, 0.44), (0.14, 0.5), (0.0, 0.54)], 'plaster_white', 11, at + UP * 0.76)
    trim.tube([at + (0.28, 0.92, 0), at + (0.5, 1.0, 0), at + (0.6, 1.2, 0)], lambda q: 0.075 - 0.035 * q, 'plaster_white', 6)
    trim.tube([at + (-0.28, 1.1, 0), at + (-0.52, 1.08, 0), at + (-0.5, 0.86, 0), at + (-0.3, 0.84, 0)], 0.035, 'metal_gold', 5)
    for k in range(4):
        q = TAU * (k + 0.5) / 4
        d = np.array((math.cos(q), 0, math.sin(q)))
        trim.lathe([(0.02, 0.0), (0.1, 0.02), (0.13, 0.16), (0.1, 0.12), (0.0, 0.11)], ('cloth_red', 'paint_yellow', 'cloth_blue', 'cloth_green')[k], 8, at + d * 0.7 + UP * 0.76)
        trim.lathe([(0.36, 0.0), (0.4, 0.3), (0.42, 0.42), (0.02, 0.5)], 'planks_dark', 9, at + d * 1.75)
        trim.lathe([(0.4, 0.42), (0.38, 0.54), (0.02, 0.58)], ('cloth_red', 'paint_yellow', 'cloth_blue', 'cloth_green')[k], 9, at + d * 1.75)
    b.collider('cylinder', rounded(at + UP * 0.6), radius=1.7, height=1.2)
    post = on(b, at - unit(TREE - at) * 1.95)
    top = post + UP * 3.3
    way = unit((TREE - at) * (1, 0, 1))
    trim.tube([post - UP * 0.2, post + UP * 2.2, top + way * 0.25, top + way * 0.8 + UP * 0.08, top + way * 1.15 - UP * 0.2], lambda q: 0.09 - 0.035 * q, 'metal_gold', 6)
    b.place('lampiao', rounded(top + way * 1.15 - UP * 0.2), yaw_of(way[0], way[2]), 0.9)
    b.lamp(top + way * 1.15 - UP * 1.2, '#ffd9a0', 70, 0.3)


def on(b, p):
    return np.array((p[0], float(b.ground(p[0], p[2])), p[2]))


def waiting(b, trim):
    x, z = 360.2, -55.8
    at = np.array((x, float(b.ground(x, z)), z))
    way = unit(np.array((0.66, 0.0, -0.75)))
    yaw = yaw_of(way[0], way[2])
    frame = stand(yaw)
    f = lambda u, v, w: at + frame @ (u, v, w)
    for u in (-1.75, 0.0, 1.75):
        trim.block((0.34, 1.4, 1.1), 'planks_dark', 0.08, 0.03, f(u, 0.06, 0.1), frame)
        trim.block((0.24, 1.9, 0.24), 'planks_dark', 0.06, 0.02, f(u, 1.6, -0.5), frame)
    for k in range(3):
        trim.block((4.3, 0.17, 0.36), 'planks_brown', 0.05, 0.03, f(0, 0.84, 0.48 - 0.4 * k), frame)
    for k in range(3):
        trim.block((4.3, 0.42, 0.16), 'planks_brown', 0.06, 0.03, f(0, 1.3 + 0.48 * k, -0.36), frame)
    for k in range(4):
        trim.beam(f(1.1 + 0.16 * k, 1.44, -0.262), f(1.24 + 0.16 * k, 1.1, -0.262), 0.05, 0.02, 'cloth_white', 0)
    trim.block((0.9, 0.14, 0.34), 'plaster_warm', 0.03, 0.02, f(-1.2, 0.95, 0.44), frame @ stand(0.35) @ np.diag((-1.0, 1, -1)))
    b.text('MONSTERS, PLEASE WAIT||MONSTROS, AGUARDEM AQUI', rounded(f(0, 2.26, -0.27)), yaw, 0.3, '#fff1c8', 0.0, 3.9, glow=0.4)
    trim.log(f(-2.85, -0.8, -0.1), f(-2.85, 3.2, -0.1), 0.11, 0.09, 'planks_dark', 7)
    trim.block((1.9, 1.1, 0.26), 'metal_black', 0.08, 0.01, f(-2.85, 3.3, 0.0), frame)
    trim.block((2.04, 0.12, 0.34), 'metal_gold', 0.03, 0, f(-2.85, 3.88, 0.0), frame)
    b.text('NOW SERVING\nNULL||SENHA ATUAL\nNULL', rounded(f(-2.85, 3.3, 0.145)), yaw, 0.3, '#ffd34a', 0.0, 1.7, glow=1.1)
    trim.block((0.5, 0.62, 0.42), 'cloth_red', 0.08, 0.02, f(-2.85, 1.35, 0.1), frame)
    trim.block((0.3, 0.05, 0.1), 'granite_black', 0, 0, f(-2.85, 1.36, 0.31), frame)
    trim.block((0.2, 0.42, 0.012), 'cloth_white', 0, 0.01, f(-2.85, 1.14, 0.35), frame)
    trim.lathe([(0.46, 0.0), (0.56, 0.05), (0.46, 0.3), (0.36, 0.28), (0.3, 0.12), (0.0, 0.1)], 'cloth_blue', 12, on(b, f(-0.9, 0.0, 1.55)))
    b.lamp(f(-0.6, 2.7, 1.9), '#ffd9a0', 46, 0.4)
    b.collider('box', rounded(f(0, 1.1, 0)), half=(2.2, 1.3, 0.6), yaw=yaw)
    b.collider('box', rounded(f(-2.85, 1.9, 0)), half=(0.4, 2.2, 0.3), yaw=yaw)
    b.data['clear'].append([round(float(at[0]), 1), round(float(at[2]), 1), 5])


def slippers(b, trim):
    at = on(b, yard(GATE + 2.7, 8.6))
    way = unit(WAY * 0.9 + SIDE * 0.42)
    yaw = yaw_of(way[0], way[2])
    frame = stand(yaw)
    f = lambda u, v, w: at + frame @ (u, v, w)
    trim.block((3.1, 0.12, 0.74), 'planks_brown', 0.03, 0.02, f(0, 0.42, 0), frame)
    for u in (-1.42, 1.42):
        trim.block((0.18, 0.76, 0.6), 'planks_dark', 0, 0.02, f(u, 0.02, 0), frame)
        trim.block((0.16, 1.3, 0.14), 'planks_dark', 0, 0.02, f(u, 0.78, -0.42), frame)
    trim.block((3.3, 0.44, 0.14), 'planks_brown', 0.05, 0.02, f(0, 1.3, -0.36), frame)
    b.text('SLIPPERS: SIZES 0 TO N||PANTUFAS: DO 0 AO N', rounded(f(0, 1.3, -0.28)), yaw, 0.24, '#fff1c8', 0.0, 2.9, glow=0.4)
    soft, u = Warm('pantufas'), -1.4
    for k, (size, tone, puff) in enumerate(((0.17, 'cloth_red', 'cloth_white'), (0.25, 'paint_yellow', 'cloth_red'), (0.36, 'cloth_green', 'paint_yellow'), (0.5, 'cloth_blue', 'cloth_white'), (0.66, 'cloth_red', 'paint_yellow'), (1.5, 'cloth_blue', 'cloth_red'))):
        foot = f(u + 0.5 * size, 0.48, 0) if k < 5 else on(b, f(2.5, 0.0, 0.35))
        for s in (-1, 1):
            c = foot + frame[:, 0] * s * size * 0.25
            trim.block((0.4 * size, 0.1 * size + 0.02, size), tone, 0, 0.01, c + UP * (0.05 * size + 0.01), frame @ stand(0.07 * s))
            toe = orb((0, 0, 0), (0.22 * size, 0.2 * size, 0.33 * size), 8, 4)
            soft.put(Piece(c + UP * 0.12 * size + frame[:, 2] * 0.2 * size + toe.points @ frame.T, toe.tris), tone)
            soft.put(orb(c + UP * 0.32 * size + frame[:, 2] * 0.24 * size, 0.09 * size, 6, 4), puff)
        u += size + 0.13
    b.shed(soft, shadow=False)
    b.collider('box', rounded(f(0, 0.8, -0.05)), half=(1.6, 0.95, 0.42), yaw=yaw)
    b.collider('box', rounded(f(2.5, 0.25, 0.35)), half=(0.78, 0.3, 0.78), yaw=yaw)
    p = f(0.75, 0, 0.35)
    b.data['mown'].append([round(float(p[0]), 2), round(float(p[2]), 2), 2.9, 1.05, round(math.atan2(way[0], way[2]), 3)])


def roses(b):
    h, dice = Heap('roseira'), np.random.default_rng(4)
    for k in range(7):
        p = np.array((dice.uniform(-0.4, 0.4), dice.uniform(-0.3, 0.4), dice.uniform(-0.12, 0.12)))
        h.put(orb(p, (0.3, 0.24, 0.2), 7, 5), 'hedge', glow=light('#3cb894', 0.12))
    for k in range(5):
        p = np.array((dice.uniform(-0.5, 0.5), dice.uniform(-0.3, 0.5), 0.2 * (-1) ** k))
        h.put(orb(p, (0.13, 0.13, 0.12), 6, 5), 'cloth_red' if k % 2 else 'cloth_white', glow=light('#ff9aa8', 0.2))
    b.model('roseira', h, reach=110, shadow=False)


def pill(w, h, n=9):
    r = h / 2
    a = np.linspace(-math.pi / 2, math.pi / 2, n)
    return [(w / 2 - r + r * math.cos(q), r * math.sin(q)) for q in a] + [(-w / 2 + r - r * math.cos(q), -r * math.sin(q)) for q in a]


def switch(b, trim, at, frame):
    c = np.asarray(at) + frame @ (0, 2.02, -0.06)
    for u in (-0.85, 0.85):
        trim.block((0.2, 1.0, 0.16), 'planks_dark', 0.04, 0, c + frame @ (u, -0.62, -0.12), frame)
    trim.slab(pill(3.1, 1.36), 0.3, 'plaster_white', 0.07, frame, c)
    trim.slab(pill(2.7, 0.98), 0.12, 'glow_mint', 0.03, frame, c + frame @ (0, 0, 0.16), back=False)
    knob = orb((0, 0, 0), (0.56, 0.56, 0.34), 16, 8)
    h = Heap('chave')
    h.put(Piece(c + frame @ (0.86, 0, 0.3) + knob.points @ frame.T, knob.tris), 'plaster_white', glow=light('#fff0c8', 0.7))
    b.shed(h)
    b.text('ON||ATIVO', rounded(c + frame @ (-0.42, 0, 0.26)), yaw_of(frame[0, 2], frame[2, 2]), 0.52, '#0d4a48', 0.0, 1.7, glow=0.2)


def alva(b):
    roses(b)
    stone, trim = Warm('alva'), Clay('alva_detalhes', 51)
    court(b)
    gatehouse(b, stone, trim)
    ring_wall(b, stone, trim)
    keep(b, stone, trim)
    turret(b, stone, trim, polar(232, 11.8), 2.7, 7.4, 5.6, 'terracotta', ((3.0, 60, 1.0, 1.6, 'arch'), (5.6, 30, 1.3, 1.3, 'moon'), (5.4, -90, 0.9, 1.5, 'arch'), (3.2, -150, 1.0, 1.6, 'arch')), 6, (0.05, -0.04), 'star')
    turret(b, stone, trim, polar(128, 11.9), 2.9, 5.6, 5.0, 'roof_planks', ((3.0, -60, 1.2, 1.2, 'heart'), (3.2, 60, 1.0, 1.6, 'arch'), (3.2, 150, 1.0, 1.6, 'arch')), 7, (-0.05, 0.05))
    turret(b, stone, trim, polar(-74, WALL), 1.55, 4.4, 3.6, 'roof_planks', ((2.6, 0, 0.8, 0.8, 'moon'), (2.7, 180, 0.7, 1.2, 'arch')), 8, (0.03, 0.06))
    turret(b, stone, trim, polar(76, WALL), 1.7, 4.9, 3.9, 'roof_shingles', ((2.9, 0, 0.85, 0.85, 'heart'), (3.0, 180, 0.7, 1.2, 'arch')), 9, (-0.04, 0.02))
    heap = Heap('alva_arvore')
    apple_tree(b, heap, trim)
    garlands(b, trim)
    p = signpost(b, trim, (350.7, 0, -60.9), yaw_of(0.86, 0.5), 5.4, 2.0, 'DAYSTAR CASTLE. SAFE MODE:\nNO MONSTERS ALLOWED.||CASTELO D\'ALVA. MODO SEGURO:\nNENHUM MONSTRO ENTRA.', 0.42, 2.6, 0.03, seed=5, tone='#fff3cf')
    switch(b, trim, p, stand(yaw_of(0.86, 0.5), 0, 0.03))
    for a, r, thing in ((55, 11.5, 'counter'), (-95, 10.1, 'tea')):
        q = polar(a, r)
        q[1] = float(b.ground(q[0], q[2]))
        if thing == 'tea':
            tea(b, trim, q)
        else:
            counter(b, trim, q, yaw_of(*(TREE - q)[[0, 2]]))
    waiting(b, trim)
    slippers(b, trim)
    b.shed(stone, heap)
    glow_clay(b, trim, lambda q: DAWN * (0.14 + 0.16 * np.exp(-np.clip(q[:, 1] - O[1], 0, None) / 4))[:, None], True)
    b.lamp(p + UP * 1.4 + (2.2, 0, 1.4), '#ffd9a0', 60, 0.4)
    b.point('dome', (331, 30.5, -82), 0.0, radius=27, height=28)
    b.point('spark', TREE - WAY * 5.2, 0.0)
    b.data['clear'] += [[331, -82, 24], [342, -74, 9], [350, -71, 8], [357, -65, 7], [364, -60, 5], [356, -57, 5], [352, -81, 8], [350.7, -60.9, 6.5]]
