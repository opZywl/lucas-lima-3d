from mistico_station import *

LAKE = 15.0


def frame_photo(v):
    x, z = 198.7, 18.5
    s = Lot(v, 'moldura', (x, z), facing_to(x, z, 192.4, 11.8), 1200)
    c = s.c
    w, h, y0 = 5.5, 4.9, 0.72
    loop = [(-w / 2, y0), (w / 2, y0), (w / 2, y0 + h), (-w / 2, y0 + h)]
    for q in range(4):
        a, b = np.array(loop[q]), np.array(loop[(q + 1) % 4])
        t = unit(b - a)
        n = np.array((t[1], -t[0]))
        for off, size, deep in ((0.0, 0.34, 0.34), (0.26, 0.16, 0.22), (-0.22, 0.12, 0.2)):
            p, r = a - t * off + n * off, b + t * off + n * off
            k = np.linspace(0, 1, 5)
            bow = np.sin(k * math.pi) * 0.07 * (1 if q % 2 else -1)
            c.rail(np.stack([p[0] + (r[0] - p[0]) * k + n[0] * bow, p[1] + (r[1] - p[1]) * k + n[1] * bow, np.zeros(5)], 1), size, deep, BRASS, (0, 0, 1), 0.05)
    for q, (px, py) in enumerate(loop):
        star(c, (px, py, 0.16), 0.5, STARRY, 0.3)
        ball_(c, (px, py, -0.1), 0.34, BRASS, 10, 7)
    moon(c, (0, y0 + h + 0.85, 0), 0.72, STARRY, 0.24, roll=0.35)
    for sx in (-1, 1):
        c.tube(smooth_path([(sx * 0.5, y0 + h + 0.2, 0), (sx * 1.1, y0 + h + 0.75, 0), (sx * 1.7, y0 + h + 0.5, 0), (sx * 1.55, y0 + h + 0.24, 0), (sx * 1.3, y0 + h + 0.36, 0)], 4), 0.07, BRASS, 6)
        c.tube(smooth_path([(sx * (w / 2 + 0.1), y0 + 0.1, 0), (sx * (w / 2 + 0.2), 0.2, 0.1), (sx * (w / 2 + 0.55), -0.4, 0.2)], 3), 0.15, BRASS, 7)
        c.tube(smooth_path([(sx * (w / 2 - 0.4), y0 - 0.05, 0), (sx * (w / 2 - 0.2), 0.1, -0.5), (sx * (w / 2), -0.5, -1.0)], 3), 0.1, BRASS, 6)
        c.box((0.8, 0.5, 0.8), (sx * (w / 2 + 0.4), -0.42, 0.12), BLOCKS, c=0.08)
        s.solid((0.7, h + 1.2, 0.5), (sx * (w / 2 + 0.1), -0.3, 0), surface='metal')
    c.box((3.7, 0.56, 0.1), (0, y0 - 0.32, 0.2), MIDNIGHT, c=0.04, along='x')
    s.text('VESPER CASTLE||CASTELO DE VÉSPER', (0, y0 - 0.04, 0.262), size=0.36, color='#ffd773', width=3.4, glow=1.4)
    s.solid((w, 0.7, 0.4), (0, 0, 0), surface='metal')
    s.lamp((0, 1.5, 2.1), 24, AMBERLIGHT, 0.5)
    s.point('perch', (-w / 2, y0 + h + 0.36, 0), kind='owl')
    s.point('perch', (w / 2, y0 + h + 0.36, 0), kind='owl')
    s.done()
    c = Clay(1203)
    px, pz = 192.4, 11.8
    y = v.terrain.height(px, pz)
    for sx in (-1, 1):
        with c.at(px, y + 0.03, pz, yaw=facing_to(px, pz, x, z)):
            ball_(c, (sx * 0.24, 0.0, 0.0), 0.12, STARRY, 8, 3)
            ball_(c, (sx * 0.24, 0.0, 0.26), 0.15, STARRY, 8, 3)
    v.clay(c, 'pegadas', shadow=False)


def arch_street(v):
    s0 = 11.0
    x, z = ROW.at(s0)
    tx, tz = ROW.at(0.0)
    s = Lot(v, 'arco', (float(x), float(z)), facing_to(x, z, tx, tz), 1210)
    c = s.c
    half = 4.75
    for sx, bend_ in ((-1, 0.5), (1, -0.35)):
        g = s.ground(sx * half, 0)
        path = smooth_path([(sx * half, g - 0.4, 0), (sx * (half + 0.35), 1.6, 0.05), (sx * (half - 0.1), 3.4, 0), (sx * (half + 0.25), 5.2, -0.05), (sx * (half - 0.55 + bend_ * 0.2), 6.6 + bend_, 0)], 4)
        c.tube(path, np.linspace(0.34, 0.2, len(path)), TIMBER, 8, caps=(False, True))
        c.lathe_at((sx * half, g, 0), [(0.75, -0.3), (0.78, 0.15), (0.6, 0.34), (0.42, 0.42)], ROCKS, 10)
        for y in (1.1, 4.2):
            q = int(np.argmin(np.abs(path[:, 1] - y)))
            c.lathe_at(tuple(path[q]), [(0.3, -0.1), (0.38, -0.08), (0.38, 0.08), (0.3, 0.1)], BRASS, 9)
        s.drum(0.42, 6.0, (sx * half, g, 0), 'wood')
        h = Hat(1.0, 1.0, 6.45 + bend_, 1.9, (sx * 0.8, 0.1), 0.42, 0.3, wave=0.08, power=2.0, at=(sx * (half - 0.45), 0))
        h.scales(c, (TEAL, PLUM)[sx > 0], 5, 0.4, AMBER, 0.1, 0.07)
        h.under(c, INKWOOD, 18, 0.1)
        h.tassel(c, 'star', 0.2, 0.25)
        lantern_(c, (sx * (half - 1.0), 5.0, 0.1), 0.3, ring=0.75)
        s.lamp((sx * (half - 1.2), 4.4, 0.8), 56, AMBERLIGHT, 0.4)
        s.point('perch', (sx * (half - 0.45 + sx * 0), 6.9 + bend_, 0.6), kind='owl')
    beam_ = smooth_path([(-half + 0.1, 6.5, 0), (-2.2, 6.9, 0), (0, 6.55, 0), (2.4, 6.75, 0), (half - 0.1, 6.15, 0)], 4)
    c.tube(beam_, 0.2, TIMBER, 8, caps=(True, True))
    with c.at(0, 5.72, 0.0, roll=-0.05):
        c.box((6.0, 1.05, 0.2), (0, -0.52, 0), INKWOOD, c=0.06, along='x')
        for y in (-0.52, 0.46):
            c.box((6.2, 0.1, 0.3), (0, y - 0.02, 0), BRASS, c=0.02, along='x')
    for sx in (-2.2, 2.2):
        c.tube([(sx, 6.15, 0), (sx, 6.75, 0)], 0.035, IRONS, 4)
    m = s.m[:3, :3]
    for yaw in (0.0, math.pi):
        n = np.array((math.sin(yaw), 0, math.cos(yaw))) * 0.115
        at = s.to(n[0], 5.72 + n[1], n[2])
        v.text('INSIDE-OUT STREET||RUA DO AVESSO', at, s.yaw + yaw + math.pi + math.pi, size=0.7, color='#ffe9c0', width=5.6, pitch=math.pi, glow=1.4)
    cat(c, (0.9, 6.78, 0), 0.0, 1.1)
    s.done()
    b = Lot(v, 'bem_vindo', (199.4, -2.3), facing_to(199.4, -2.3, 194.8, 5.4), 1220)
    for sx in (-1.25, 1.25):
        b.c.tube(smooth_path([(sx, -0.4, 0), (sx * 1.05, 0.9, 0), (sx * 0.98, 2.3, 0)], 3), 0.1, TIMBER, 7)
        ball_(b.c, (sx * 0.98, 2.4, 0), 0.15, STARRY, 8, 5)
    plaque(b, 'MYSTIC\nLOGIC ENDS HERE.||MÍSTICO\nA LÓGICA ACABA AQUI.', 0, 1.62, 0.12, 3.0, 1.15, INKWOOD, BRASS, size=0.36, glow=1.2)
    b.lamp((0, 1.2, 1.6), 34, AMBERLIGHT, 0.4)
    b.solid((2.9, 2.2, 0.3), (0, 0, 0))
    b.done()


def boats(v):
    c = Clay(1230)
    n = 11
    k = np.linspace(-1, 1, n)
    half = 0.72 * np.sqrt(np.clip(1 - np.abs(k) ** 2.6, 0.0, 1)) + 0.03
    lift = 0.42 + 0.34 * np.abs(k) ** 2.4
    rows = []
    for t in np.linspace(-1, 1, 9):
        rows.append(np.stack([half * np.sin(t * math.pi / 2), -0.18 + (lift + 0.18) * abs(t) ** 2.2, k * 1.75], 1))
    hull = np.array(rows)
    c.sheet(hull, 'planks_red', lambda g: g[0, 5] - g[4, 5] + (0, -0.4, 0))
    c.sheet(hull * (0.9, 1, 0.95) + (0, 0.05, 0), PALEWOOD, (0, 1, 0))
    for side in (0, -1):
        c.tube(hull[side], 0.055, BRASS, 6)
    for z in (-0.7, 0.6):
        c.box((1.1, 0.06, 0.3), (0, 0.26, z), PALEWOOD, c=0.02, along='x')
    c.tube([(0, 0.0, -0.05), (0, 0.8, -0.05)], 0.05, TIMBER, 6)
    a = np.linspace(0, TAU, 14, endpoint=False)
    prof = ((0.2, 0.62), (0.52, 0.82), (0.66, 1.18), (0.62, 1.52), (0.36, 1.82), (0.18, 1.9))
    c.loft([np.stack([np.sin(a) * r, np.full(14, y), np.cos(a) * r - 0.05], 1) for r, y in prof], 'window_warm', True, (True, True))
    for r, y in prof[1:-1]:
        b = np.linspace(0, TAU, 15)
        c.tube(np.stack([np.sin(b) * (r + 0.01), np.full(15, y), np.cos(b) * (r + 0.01) - 0.05], 1), 0.025, TIMBER, 4, caps=(False, False))
    c.lathe_at((0, 1.88, -0.05), [(0.22, 0), (0.12, 0.14), (0.02, 0.3)], PLUM, 9)
    v.proto('barco_lanterna', c, reach=240)
    c = Clay(1231)
    c.sheet(hull * (1.15, 1, 1.15), 'planks_blue', lambda g: g[0, 5] - g[4, 5] + (0, -0.4, 0))
    c.sheet(hull * (1.04, 1, 1.1) + (0, 0.05, 0), PALEWOOD, (0, 1, 0))
    for side in (0, -1):
        c.tube(hull[side] * (1.15, 1, 1.15), 0.06, CREAM, 6)
    for z in (-0.8, 0.5):
        c.box((1.3, 0.06, 0.32), (0, 0.27, z), PALEWOOD, c=0.02, along='x')
    for sx in (-1, 1):
        c.tube([(sx * 0.2, 0.36, 1.3), (sx * 0.34, 0.5, -0.5)], 0.03, TIMBER, 5)
        c.box((0.17, 0.03, 0.62), (sx * 0.36, 0.5, -0.8), TIMBER, c=0.01)
    v.proto('bote', c, reach=180)
    for name, tone, seed in (('ninfeia_a', PINKY, 1), ('ninfeia_b', MINTY, 2)):
        c = Clay(1233 + seed)
        a = np.linspace(0.3, TAU - 0.05, 15)
        for q, (x, z, r) in enumerate(((0, 0, 0.62), (0.95, 0.35, 0.42), (-0.3, 0.95, 0.36))):
            rim = np.stack([x + np.cos(a + q) * r, np.full(15, 0.03), z + np.sin(a + q) * r], 1)
            c.face(np.vstack([[(x, 0.02, z)], rim]), LEAF, (0, 1, 0))
            c.tube(rim, 0.03, LEAF, 4)
        for ring_, count, r, h in ((0, 7, 0.34, 0.16), (1, 5, 0.2, 0.3)):
            for q in range(count):
                b = q * TAU / count + ring_ * 0.4
                d, s_ = np.array((math.sin(b), 0, math.cos(b))), np.array((math.cos(b), 0, -math.sin(b)))
                p = [d * 0.05, d * r * 0.6 + s_ * 0.09 + (0, h * 0.55, 0), d * r + (0, h, 0), d * r * 0.6 - s_ * 0.09 + (0, h * 0.55, 0)]
                c.face([tuple(t + (0, 0.05, 0)) for t in p], tone, tuple(-d * 0.4 + (0, 1, 0)))
                c.face([tuple(t + (0, 0.045, 0)) for t in p], tone, tuple(d * 0.4 - (0, 1, 0)))
        ball_(c, (0, 0.18, 0), 0.075, STARRY, 7, 4)
        v.proto(name, c, reach=150, shadow=False)


def pier(v):
    x0, z0, z1 = 212.6, 24.6, 38.2
    deck = 15.72
    s = Lot(v, 'pier', (x0, z0), 0.0, 1240, y=deck)
    long = z1 - z0
    f = Clay(1241)
    xs = np.linspace(-1.35, 1.35, 4)
    f.sheet(np.array([[(x, 0.0, z) for z in np.linspace(-0.6, long, 10)] for x in xs]), 'planks_deck', (0, 1, 0))
    f.sheet(np.array([[(x, 0.0, z) for z in np.linspace(long, long + 4.0, 4)] for x in np.linspace(-3.0, 3.0, 5)]), 'planks_deck', (0, 1, 0))
    out = Clay(1242)
    out.merge(f, s.m)
    v.clay(out, 'pier:piso', floor=True, shadow=False)
    c = s.c
    for sx in (-1.4, 1.4):
        c.rail([(sx, -0.1, -0.6), (sx, -0.1, long)], 0.24, 0.16, TIMBER, (1, 0, 0), profile=FLAT)
    c.rail([(-3.05, -0.1, long + 4.0), (3.05, -0.1, long + 4.0)], 0.24, 0.16, TIMBER, (0, 0, 1), profile=FLAT)
    c.rail([(-3.05, -0.1, long), (3.05, -0.1, long)], 0.24, 0.16, TIMBER, (0, 0, -1), profile=FLAT)
    for sx in (-3.05, 3.05):
        c.rail([(sx, -0.1, long), (sx, -0.1, long + 4.0)], 0.24, 0.16, TIMBER, (1, 0, 0), profile=FLAT)
    posts = [(sx * 1.55, z) for z in (2.0, 5.6, 9.2, 12.6) for sx in (-1, 1)] + [(sx * 2.95, z) for z in (long + 0.4, long + 3.7) for sx in (-1, 1)]
    for q, (x, z) in enumerate(posts):
        tall = 0.62 + 0.14 * (q % 3)
        low = min(-1.0, s.ground(x, z) - 0.4)
        c.tube(smooth_path([(x, low, z), (x * 1.02, -0.4, z), (x, tall, z + 0.04)], 2), 0.13, EARTH, 7, caps=(False, True))
        c.lathe_at((x, tall - 0.2, z), [(0.15, -0.05), (0.17, 0), (0.15, 0.05)], BRASS, 8)
        if q % 2 == 0 or q > 7:
            lantern_(c, (x, tall + 0.34, z), 0.21)
            s.lamp((x * 0.8, tall + 0.5, z), 28, AMBERLIGHT, 0.3)
    s.solid((2.9, 0.5, long + 0.8), (0, -0.5, long / 2 - 0.2))
    s.solid((6.2, 0.5, 4.1), (0, -0.5, long + 2.0))
    for q, (x, z, yaw) in enumerate(((x0 - 3.1, z0 + 7.6, 0.2), (x0 + 3.0, z0 + 10.4, -0.25), (x0 + 5.0, z1 + 2.2, 1.0))):
        v.mover(f'barco lanterna {q}', ['barco_lanterna'], 'bob', at=[x, LAKE, z], yaw=yaw, lift=0.07, roll=0.05, period=4.4 + q * 0.7)
        v.lamp((x, LAKE + 1.4, z), AMBERLIGHT, 40, 0.4)
    v.spot((x0 - 0.9, deck, z1 + 2.6), 2.4, 'fish')
    v.spot((x0 + 1.5, deck, z1 + 1.0), 2.6, 'photo')
    v.spot((x0 + 2.2, deck, z1 + 1.5), -0.9, 'talk')
    s.point('spark', (2.2, 0.9, long + 3.2))
    s.point('perch', (-2.95, 1.3, long + 3.74), kind='owl')
    s.done()


def carpet_dock(v):
    x, z, top = 222.0, 19.0, 17.62
    s = Lot(v, 'tapete', (x, z), 0.0, 1250, y=top)
    r = 5.7
    n = 40
    a = np.linspace(0, TAU, n + 1)
    f = Clay(1251)
    f.sheet(np.stack([np.stack([x + np.sin(a) * q, np.full(n + 1, top + (0.0 if q < r - 0.1 else -0.02)), z + np.cos(a) * q], 1) for q in (0.02, 1.6, 3.2, 4.6, r)]), WALK, (0, 1, 0))
    for r0, r1, m, h in ((5.0, 5.14, BRASS, 0.014), (r - 0.36, r, BLOCKS, 0.03)):
        f.sheet(np.stack([np.stack([x + np.sin(a) * q, np.full(n + 1, top + h), z + np.cos(a) * q], 1) for q in (r0, r1)]), m, (0, 1, 0))
    p = star_points(4.9, 0.5, 8)
    core = np.array((x, z))
    ring = np.vstack([p, p[:1]]) + core
    for q in range(16):
        f.face([(core[0], top + 0.012, core[1]), (ring[q][0], top + 0.012, ring[q][1]), (ring[q + 1][0], top + 0.012, ring[q + 1][1])], PAVE, (0, 1, 0))
    v.clay(f, 'tapete:piso', floor=True, shadow=False)
    c = s.c
    rim = lambda q, y: np.stack([np.sin(a) * q, np.full(n + 1, y), np.cos(a) * q], 1)
    c.sheet(np.stack([rim(r + 0.45, -2.6), rim(r + 0.2, -1.2), rim(r, 0.0)]), ROCKS, lambda g: g[1, 0] - (0, g[1, 0, 1], 0))
    c.rail(rim(r + 0.02, -0.14), 0.26, 0.26, BLOCKS, rim(1.0, 0), 0.04)
    for q in range(12):
        b = q * TAU / 12 + 0.13
        if math.cos(b) < -0.55:
            continue
        star(c, (math.sin(b) * (r - 0.18), 0.05, math.cos(b) * (r - 0.18)), 0.16, STARRY, 0.25, pitch=-math.pi / 2)
    for sx in (-1, 1):
        b = sx * 2.15
        px, pz = math.sin(b) * (r + 0.55), math.cos(b) * (r + 0.55)
        c.tube(smooth_path([(px, -1.4, pz), (px * 1.02, 0.6, pz), (px * 0.99, 1.6, pz)], 3), 0.16, TIMBER, 8, caps=(False, True))
        ball_(c, (px * 0.99, 1.9, pz), 0.34, 'window_mint', 12, 8)
        c.lathe_at((px * 0.99, 1.55, pz), [(0.12, 0), (0.24, 0.1), (0.26, 0.2)], BRASS, 9)
        s.lamp((px * 0.8, 1.9, pz * 0.8), 28, MINTLIGHT, 0.4)
        s.drum(0.24, 3.0, (px, -1.2, pz), 'wood')
    s.solid((r * 1.66, 2.4, r * 1.66), (0, -2.42, 0), surface='stone')
    for q in range(1):
        s.solid((r * 1.66, 2.4, r * 1.66), (0, -2.421, 0), yaw=math.pi / 4, surface='stone')
    board = Lot(v, 'placa_tapete', (215.6, 15.2), facing_to(215.6, 15.2, 214.5, 9.0), 1260)
    board.c.tube([(-0.9, -0.3, 0), (-0.94, 1.6, 0)], 0.08, TIMBER, 6)
    board.c.tube([(0.9, -0.3, 0), (0.94, 1.6, 0)], 0.08, TIMBER, 6)
    plaque(board, 'CARPET TAXI||TAPETE-TÁXI', 0, 1.3, 0.12, 2.3, 0.62, 'cloth_red', BRASS, size=0.36, glow=1.2)
    board.solid((2.2, 1.6, 0.3), (0, 0, 0))
    board.done()
    v.point('carpet', (x, top + 0.02, z), math.pi, dock='shore')
    s.done()


def frog(v, x, z):
    s = Lot(v, 'sapo', (x, z), facing_to(x, z, 205.0, 14.0), 1270)
    c = s.c
    boulder = Storey(-0.5, 0.42, 1.5, 1.3, ROCKS, power=2.2)
    u = np.linspace(0, 1, 13, endpoint=False)
    c.loft([boulder.at(u, -0.6, 0.12), boulder.at(u, 0.1, 0.05), boulder.at(u, 0.36, -0.12), boulder.at(u, 0.44, -0.4)], ROCKS, True, (False, True))
    with c.at(0, 0.42, 0):
        with c.at(0, 0.3, 0, scale=(1.12, 0.86, 1.0)):
            ball_(c, (0, 0, 0), 0.4, MOSS, 12, 8)
        with c.at(0, 0.56, 0.14, scale=(1.2, 0.78, 1.0)):
            ball_(c, (0, 0, 0), 0.28, MOSS, 12, 7)
        for sx in (-1, 1):
            ball_(c, (sx * 0.2, 0.76, 0.18), 0.115, MOSS, 9, 6)
            c.disc(0.085, (sx * 0.215, 0.78, 0.292), CREAM, 11, (sx * 0.15, 0.1, 1))
            c.disc(0.04, (sx * 0.218, 0.78, 0.3), MIDNIGHT, 8, (sx * 0.15, 0.1, 1))
            c.tube(smooth_path([(sx * 0.32, 0.2, -0.1), (sx * 0.56, 0.16, 0.12), (sx * 0.46, 0.03, 0.34), (sx * 0.6, 0.02, 0.46)], 3), 0.075, MOSS, 6)
            c.tube([(sx * 0.2, 0.3, 0.3), (sx * 0.22, 0.02, 0.42)], 0.05, MOSS, 6)
        c.tube(smooth_path([(-0.2, 0.52, 0.4), (0, 0.46, 0.45), (0.2, 0.52, 0.4)], 3), 0.022, PLUM, 4)
        b = np.linspace(0, TAU, 11)
        r, y = 0.17, 0.86
        zig = np.where(np.arange(11) % 2 == 0, 0.2, 0.09)
        base_ = np.stack([np.sin(b) * r, np.full(11, y), np.cos(b) * r], 1)
        c.sheet(np.stack([base_, base_ * (1.12, 1, 1.12) + np.stack([np.zeros(11), zig, np.zeros(11)], 1)]), STARRY, lambda g: g[0, 0] - (0, y, 0))
        c.sheet(np.stack([base_ * (0.96, 1, 0.96), base_ * (1.08, 1, 1.08) + np.stack([np.zeros(11), zig, np.zeros(11)], 1)]), STARRY, lambda g: -(g[0, 0] - (0, y, 0)))
    s.lamp((0, 1.4, 0.9), 14, AMBERLIGHT, 0.3)
    s.drum(0.6, 0.9, (0, -0.4, 0))
    s.done()


def shoreline(v):
    rng = random.Random(33)
    for q in range(34):
        x = rng.uniform(182, 246)
        z = rng.uniform(30, 47) + (6 if x < 196 else 0)
        if 198 < x < 222 and z < 44:
            continue
        if not v.terrain.wet(x, z) and v.terrain.height(x, z) > 14.7:
            continue
        v.place('ninfeia_a' if q % 3 else 'ninfeia_b', (x, LAKE, z), rng.uniform(0, 6), rng.uniform(0.8, 1.5))
    v.mover('ninfeias', ['ninfeia_a', 'ninfeia_b'], 'bob', lift=0.03, roll=0.03, period=5.0)
    made = 0
    while made < 46:
        x, z = rng.uniform(184, 248), rng.uniform(22, 42)
        y = v.terrain.height(x, z)
        if not 14.55 < y < 15.35 or 198 < x < 209.5 or abs(x - 212.6) < 2.6:
            continue
        v.plant('reed', x, z, None, rng.uniform(0.8, 1.3))
        made += 1
    for x, z, yaw in ((209.8, 27.4, 0.5), (217.4, 26.3, -0.7)):
        v.place('bote', (x, v.terrain.height(x, z) + 0.16, z), yaw, 1.0)
        v.collider('box', (x, v.terrain.height(x, z) + 0.45, z), half=(0.75, 0.32, 1.9), yaw=yaw, surface='wood')
    seat(v, 216.2, 20.9, 262.0, 90.0, ('sit', 'sit'))
    seat(v, 231.6, 20.4, 285.0, 110.0, ('sit',))
    for q, (x, z) in enumerate(((228.2, 26.0), (229.6, 27.9), (230.6, 30.0), (232.4, 31.6), (234.8, 32.8))):
        c = Clay(1280 + q)
        r = 0.9 + 0.12 * (q % 2)
        u = np.linspace(0, TAU, 12, endpoint=False)
        wob = Wobble(q)
        ring = lambda k, y: np.stack([x + np.sin(u) * r * k * (1 + 0.08 * wob(np.cos(u) * 2, q)), np.full(12, y), z + np.cos(u) * r * k * (1 + 0.08 * wob(np.cos(u) * 2, q))], 1)
        c.loft([ring(1.06, 13.0), ring(1.05, 14.8), ring(1.0, 15.22), ring(0.86, 15.3)], ROCKS, True, (False, True))
        v.clay(c, 'pedras_passo')
        v.collider('cylinder', (x, 14.3, z), radius=r, height=2.0, surface='stone')
    c = Clay(1290)
    x, z = 237.8, 33.6
    u = np.linspace(0, TAU, 20, endpoint=False)
    c.loft([np.stack([x + np.sin(u) * r, np.full(20, y), z + np.cos(u) * r], 1) for r, y in ((2.6, 11.6), (2.5, 14.8), (2.4, 15.24), (2.2, 15.32))], ROCKS, True, (False, True))
    v.clay(c, 'pedras_passo')
    v.collider('cylinder', (x, 13.4, z), radius=2.4, height=3.8, surface='stone')
    seat(v, x, z, 285.0, 120.0, ('sit', 'sit'), y=15.32)
    frog(v, 219.6, 27.6)
    for q, (x, z) in enumerate(((262.4, 41.6), (259.3, 43.9), (264.9, 44.8), (279.0, 40.4), (281.8, 37.9), (246.2, 38.6))):
        v.spot((x, LAKE - 0.9, z), q * 1.1, 'swim')
    plinth(v, 'margem', 212.4, 17.2, 'float', 210.0, 9.0)


def shore(v):
    boats(v)
    frame_photo(v)
    arch_street(v)
    pier(v)
    carpet_dock(v)
    shoreline(v)
