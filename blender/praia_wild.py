from praia_park import *

def camp(b):
    c = b.clay('fogueira', 106)
    x, z = -88.4, 311.0
    g = b.ground(x, z)
    r = random.Random(4)
    for i in range(13):
        a = TAU * i / 13
        q = r.uniform(0.28, 0.42)
        px, pz = x + math.cos(a) * 1.25, z + math.sin(a) * 1.25
        c.boulder(q, MOSS if i % 3 else ROCK, 1, (1.1, 0.85, 1), 0.25, (px, b.ground(px, pz) + q * 0.35, pz))
    for i in range(8):
        a = TAU * i / 8 + 0.2
        c.log((x + math.cos(a) * 0.85, g - 0.05, z + math.sin(a) * 0.85), (x - math.cos(a) * 0.12, g + 1.25, z - math.sin(a) * 0.12), 0.11, 0.075, 'bark', 7, 1, cap_m=PLAIN)
    b.point('fire', (x, g + 0.12, z), size=1.4)
    b.point('sound', (x, g, z), kind='fire', radius=16)
    b.collider('cylinder', (x, g + 0.4, z), radius=1.4, height=0.9)
    for i, a in enumerate((-0.3, 0.75, 1.8, 2.85, 3.95, 5.0)):
        px, pz = x + math.cos(a) * 3.9, z + math.sin(a) * 3.9
        t = np.array([-math.sin(a), 0, math.cos(a)])
        p, q = np.array([px, 0, pz]) - t * 1.15, np.array([px, 0, pz]) + t * 1.15
        p[1], q[1] = b.ground(p[0], p[2]) + 0.24, b.ground(q[0], q[2]) + 0.24
        c.log(p, q, 0.29, 0.27, 'bark', 10, 3, 0.05, cap_m=PLAIN)
        if i in (1, 2, 4):
            b.spot((px, b.ground(px, pz) + 0.02, pz), heading(x - px, z - pz), 'sit', 0.5)
        del i
    for s in (-1, 1):
        with c.at((x + s * 6.4, b.ground(x + s * 6.4, z - 2.2), z - 2.2), yaw=0.3 * s):
            post(c, (0, 0, 0), 2.6, 0.24, 'spire', TIMBER, 0.3)
    p = [(x + s * 6.4, b.ground(x + s * 6.4, z - 2.2) + 2.5, z - 2.2) for s in (-1, 1)]
    hang(b, 'varal_9', p[0], p[1], 9)


def starfish(c, at, r, m='paint_red', spin=0.0, up=(0, 1, 0)):
    side, top, f = frame_of(up, (0, 0, 1))
    pts = []
    for i in range(10):
        a = spin + TAU * i / 10
        q = r if i % 2 == 0 else r * 0.36
        pts.append((math.cos(a) * q, math.sin(a) * q))
    o = np.asarray(at, float)
    ring = [o + side * x + top * y for x, y in pts]
    mid = o + f * r * 0.24
    verts = ring + [mid]
    faces = [(i, (i + 1) % 10, 10) for i in range(10)]
    n = np.cross(np.array(verts[1]) - verts[0], np.array(verts[10]) - verts[0])
    if n @ f < 0:
        faces = [t[::-1] for t in faces]
    c.raw(verts, faces, m)


def pools(b):
    c = b.clay('pocas de mare', 107)
    r = random.Random(21)
    for k, (x, z, w) in enumerate(((-126.0, 344.0, 3.1), (-118.6, 339.4, 2.3), (-133.4, 338.6, 2.5))):
        g = b.lowest(x, z, w * 0.8)
        n = 13
        for i in range(n):
            a = TAU * i / n + r.uniform(-0.12, 0.12)
            q = w * r.uniform(0.95, 1.18)
            size = r.uniform(0.5, 1.15) * (w / 2.6)
            px, pz = x + math.cos(a) * q, z + math.sin(a) * q
            c.boulder(size, 'cliff' if i % 3 else MOSS, 2 if size > 0.7 else 1, (1.15, r.uniform(0.5, 0.85), 1), 0.3, (px, b.ground(px, pz) + size * 0.12, pz))
            if r.random() < 0.55:
                starfish(c, (px + math.cos(a) * -size * 0.7, b.ground(px, pz) + size * 0.62, pz - math.sin(a) * size * 0.7), 0.19, ('paint_red', 'paint_yellow')[i % 2], r.random() * 6, (-math.cos(a) * 0.7, 1, -math.sin(a) * 0.7))
        ring = [(x + math.cos(TAU * i / 20) * w, z + math.sin(TAU * i / 20) * w) for i in range(20)]
        y = g + 0.13
        c.fan([(px, g + 0.03, pz) for px, pz in ring][::-1], 'sand_wet', 0.25)
        c.fan([(px, y, pz) for px, pz in ring][::-1], 'glass_clear', 0.0)
        for i in range(4):
            a, q = r.uniform(0, TAU), r.uniform(0, w * 0.65)
            starfish(c, (x + math.cos(a) * q, g + 0.05, z + math.sin(a) * q), r.uniform(0.14, 0.24), ('paint_red', 'paint_yellow', CORAL)[i % 3], r.random() * 6)
        for i in range(9):
            a, q = r.uniform(0, TAU), r.uniform(0, w * 0.8)
            c.boulder(r.uniform(0.07, 0.2), MOSS, 1, (1, 0.6, 1), 0.2, (x + math.cos(a) * q, g + 0.05, z + math.sin(a) * q))
        b.collider('cylinder', (x, g + 0.1, z), radius=w * 1.05, height=0.55)
        del k
    px, pz = -133.4, 338.6
    b.point('spark', (px, b.ground(px, pz) + 0.1, pz - 0.2))


def drift(c, seed=0, l=3.6):
    r = random.Random(seed)
    path = [np.array([-l / 2 + l * t, 0.16 + 0.3 * math.sin(t * 2.6 + seed) * t, 0.34 * math.sin(t * 4 + seed)]) for t in np.linspace(0, 1, 9)]
    c.tube(path, lambda t: 0.23 - 0.15 * t, 'planks_weathered', 8, caps=True)
    for i in range(4):
        p = path[2 + i]
        d = unit(np.array([0.7, r.uniform(0.3, 1.1), r.choice((-1, 1)) * r.uniform(0.5, 1.1)]))
        q = r.uniform(0.5, 1.2)
        c.tube([p, p + d * q * 0.5 + (0, 0.05, 0), p + d * q + (0, 0.16, 0)], lambda t: 0.09 - 0.06 * t, 'planks_weathered', 6)
    for i in range(5):
        a = TAU * i / 5
        c.tube([path[0], path[0] + (-0.22, math.cos(a) * 0.22, math.sin(a) * 0.22), path[0] + (-0.5, math.cos(a) * 0.5, math.sin(a) * 0.5)], lambda t: 0.1 - 0.075 * t, 'planks_weathered', 5)


def shore(b):
    b.model('madeira_a', lambda c: drift(c, 1, 3.8), reach=260, seed=111)
    b.model('madeira_b', lambda c: drift(c, 5, 2.7), reach=260, seed=112)
    r = random.Random(8)
    for x, z in ((-109, 349.5), (-72, 350.5), (-46, 351.5), (-11, 352.8), (32, 352.4), (96, 347.5), (141, 341.2), (173, 340.4)):
        b.place(r.choice(('madeira_a', 'madeira_b')), level(b, x, z, -0.02), r.uniform(0, TAU), r.uniform(0.8, 1.2), r.uniform(0.95, 1.15))
    c = b.clay('praia miudezas', 108, detail=True)
    for i in range(16):
        x, z = r.uniform(-140, 176), 346 + r.uniform(-6, 4)
        g = b.ground(x, z)
        if g > 0.15:
            starfish(c, (x, g + 0.01, z), r.uniform(0.15, 0.24), r.choice(('paint_red', 'paint_yellow')), r.random() * 6)
    bottle(b, c)
    nest(b)


def bottle(b, c):
    x, z = -33.0, 353.6
    g = b.ground(x, z)
    with c.at((x, g + 0.1, z), yaw=0.5, pitch=0.0, roll=1.15):
        c.lathe([(0.1, -0.2), (0.12, -0.18), (0.12, 0.14), (0.05, 0.26), (0.045, 0.38), (0.055, 0.39)], 'glass_clear', 10)
        c.lathe([(0.04, 0.36), (0.045, 0.45), (0.0, 0.46)], 'bark', 8)
        c.log((0, -0.15, 0), (0, 0.15, 0), 0.05, 0.05, CREAM, 8)
    b.point('panel', level(b, x, z - 2.6), math.pi, panel={'kind': 'about'}, radius=4)


def nest(b):
    c = b.clay('ninho', 109)
    x, z = -136.0, 325.0
    r = random.Random(6)
    n = 16
    pts = []
    for i in range(n):
        a = TAU * i / n
        px, pz = x + math.cos(a) * 2.1, z + math.sin(a) * 2.1
        g = b.ground(px, pz)
        h = r.uniform(0.7, 0.95)
        c.log((px, g - 0.3, pz), (px + r.uniform(-0.05, 0.05), g + h, pz + r.uniform(-0.05, 0.05)), 0.05, 0.04, 'bark', 6)
        pts.append(np.array([px, g + h * 0.75, pz]))
    c.tube(pts, 0.022, ROPE, 5, closed=True, skew=0.7)
    c.tube([p - (0, 0.3, 0) for p in pts], 0.022, ROPE, 5, closed=True, skew=0.7)
    g = b.ground(x, z)
    c.lathe([(1.15, -0.05), (0.95, 0.12), (0.6, 0.2), (0.35, 0.1), (0.0, 0.05)], 'sand_dry', 16, (x, g, z))
    for i in range(9):
        a = TAU * i / 7
        q = 0.2 if i < 7 else 0.05
        c.lathe([(0.0, -0.06), (0.05, -0.03), (0.06, 0.02), (0.035, 0.06), (0.0, 0.075)], 'matte_white', 8, (x + math.cos(a) * q, g + 0.13, z + math.sin(a) * q))
    with c.at((x + 2.35, b.ground(x + 2.35, z - 1.3), z - 1.3), yaw=2.6):
        c.log((0, -0.4, 0), (0, 1.35, 0), 0.06, 0.05, TIMBER, 7)
        c.slab([(-0.62, 0.8), (0.6, 0.78), (0.66, 1.25), (-0.58, 1.28)], 0.06, PALE, 0.014, None, (0, 0, 0.07))
    p = rotation(2.6) @ np.array([0.01, 1.03, 0.105]) + (x + 2.35, b.ground(x + 2.35, z - 1.3), z - 1.3)
    b.text('TURTLE NEST||NINHO DE TARTARUGA', tuple(p), 2.6 + math.pi, 0.15, '#17120f', width=1.1)
    for dx, dz in ((4.2, 6.5), (5.4, 8.8), (3.4, 10.6)):
        b.point('animal', level(b, x + dx, z + dz), math.pi, kind='turtle', pose='stand', radius=2.5)


def poster(b, walk):
    for x, z, kind, scale in ((23.6, 289.6, 'bush_flower', 1.0), (29.2, 290.6, 'agave', 1.3), (30.6, 291.6, 'beach_grass', 1.2), (12.4, 293.4, 'beach_grass', 1.3), (25.4, 292.0, 'beach_grass', 1.1), (0.4, 291.6, 'beach_grass', 1.2), (-0.5, 290.4, 'agave', 0.9), (33.2, 289.2, 'bush_flower', 1.0), (36.0, 291.0, 'agave', 1.0), (38.5, 289.4, 'beach_grass', 1.3), (56.5, 289.0, 'bush_flower', 0.9), (61.5, 289.6, 'agave', 1.2)):
        if not b.near(x, z, 1.2):
            b.plant(kind, x, z, None, scale)


def greens(b, walk):
    r = random.Random(31)
    for i in range(70):
        x = r.uniform(-118, 146)
        s = walk.line.at_x(x)
        if any(abs(x - q) < h + 1.8 for q, h in OPENINGS) or 0 < x < 21.5:
            continue
        side = r.random() < 0.3
        u = -(HALF + r.uniform(0.7, 1.15)) if side else HALF + r.uniform(0.8, 2.2)
        px, pz = walk.line.flat(s, u)
        kiosk = any(a < px < d for a, d in ((-107.5, -99.5), (-52.5, -40.5), (-11.9, -1.4), (42.8, 53.2), (89, 100), (-40, -34), (-30.2, -21.6), (78.4, 87.2), (102, 108)))
        if kiosk and u > 0 or b.near(px, pz, 0.8):
            continue
        kind = r.choice(('beach_grass', 'beach_grass', 'agave', 'flower_white', 'flower_yellow', 'bush_flower') if not side else ('beach_grass', 'flower_white', 'flower_pink'))
        b.plant(kind, px, pz, None, r.uniform(0.7, 1.15) * (0.7 if kind == 'agave' else 1))


def sparks(b, walk):
    b.point('spark', (PIER_X, b.ground(PIER_X, 337.6), 337.6))
    b.point('spark', (PIER_X + 8.2, DECK_Y, NECK + 9.6))
    x, z = -70.0, 308.6
    b.point('spark', level(b, x, z))
    b.point('spark', level(b, 178.0, 316.0))


def contact(b):
    c = b.clay('contato', 113)
    x, z = PIER_X - 8.6, NECK + 5.4
    y = DECK_Y
    with c.at((x, y, z), yaw=math.pi / 2):
        for s in (-1, 1):
            carve(c, (s * 1.25, 0, 0), [(-0.1, 0.3), (1.9, 0.27), (1.95, 0.21), (2.05, 0.21), (2.1, 0.28), (2.6, 0.25)] + head(0.25, 2.6, 'knob')[1:], TIMBER)
        c.slab([(-1.3, 1.0), (1.3, 1.0), (1.42, 1.65), (1.3, 2.3), (-1.3, 2.3), (-1.42, 1.65)], 0.12, PALE, 0.025)
        with c.at((0, 2.75, 0), yaw=math.pi / 2):
            gable(c, 0.85, 0.7, 3.5, 2, 0.24, 0.13, 0.08, 7, 0.36, 1.6, step=0.4)
        c.block((0.8, 0.5, 0.42), 'paint_red', 0.06, 0.0, (0.0, 0.72, 0.12))
        c.beam((-0.26, 0.84, 0.345), (0.26, 0.84, 0.345), 0.05, 0.02, 'matte_black', 0.0, up=(0, 1, 0))
        c.beam((0, 0, 0.1), (0, 0.5, 0.1), 0.16, 0.16, TIMBER, 0.02, up=(0, 0, 1))
    b.collider('box', (x, y + 1.2, z), half=(1.4, 1.2, 0.3), yaw=math.pi / 2, surface='wood')
    b.text('CONTACT||CONTATO', (x + 0.07, y + 1.93, z), -math.pi / 2, 0.42, '#17120f', width=2.4)
    b.text('contato@lucas-lima.dev', (x + 0.07, y + 1.4, z), -math.pi / 2, 0.21, '#17120f', width=2.4)
    b.point('panel', (x + 3.4, y, z), -math.pi / 2, panel={'kind': 'socials'}, radius=5)


def build(b, walk):
    camp(b)
    pools(b)
    shore(b)
    poster(b, walk)
    greens(b, walk)
    sparks(b, walk)
    contact(b)
    b.point('spawn', (16.6, b.ground(16.6, 275.6), 275.6), math.pi + 0.09)
