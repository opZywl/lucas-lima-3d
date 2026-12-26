from natal_market import *

ICE = 35.43
RINK = (-88.0, -372.0, 25.0, 12.8)
HUT_AT = (-55.0, -359.0)


def planar(c, grid, m, scale=1.0):
    g = np.asarray(grid, float)
    rows, cols = g.shape[:2]
    start = c.put(g)
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols - 1), indexing='ij')
    i, j = i.ravel(), j.ravel()
    corners = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
    index = np.stack([start + a * cols + b for a, b in corners], 1)
    tex = np.stack([g[a, b][:, [0, 2]] * scale for a, b in corners], 1)
    n = np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0])
    if n[1] < 0:
        index, tex = index[:, ::-1], tex[:, ::-1]
    c.quads(index, tex, m)


def oval(k, a, spec, y, wob=0.0):
    x, z, rx, rz = spec
    r = np.broadcast_to(np.asarray(k, float), np.shape(a)) + wob
    return np.stack([x + np.sin(a) * rx * r, np.broadcast_to(np.asarray(y, float), np.shape(a)), z + np.cos(a) * rz * r], -1)


def ice(v):
    c = Clay(901)
    a = np.linspace(0, TAU, 49)
    planar(c, np.array([oval(k, a, RINK, ICE) for k in (0.02, 0.2, 0.4, 0.6, 0.8, 1.04)]), 'ice')
    v.clay(c, 'gelo:piso', floor=True, shadow=False)
    c = Clay(902)
    wob = Wobble(12)
    lake = (plan.LAKE[0], plan.LAKE[1], plan.LAKE[2] * 1.0, plan.LAKE[3] * 0.985)
    inner = oval(1.0, a, RINK, ICE + 0.03, 0.02 * wob(np.sin(a) * 4, np.cos(a) * 4))
    inner[-1] = inner[0]
    outer = oval(1.0, a, lake, ICE + 0.16)
    rows = [inner + (0, -0.05, 0)] + [lerp(inner, outer, t) + np.stack([0 * a, 0.10 * np.sin(t * math.pi) * (1 + 0.8 * wob(np.sin(a) * 5 + t * 3, np.cos(a) * 5)), 0 * a], 1) for t in (0.08, 0.35, 0.65, 1.0)]
    for r in rows:
        r[-1] = r[0]
    planar(c, np.array(rows), PACKED)
    v.clay(c, 'gelo:neve', floor=True, shadow=False)
    c = Clay(903)
    rng = random.Random(14)
    gate = math.atan2(RINK[2], 6.0)
    spans = [(math.radians(104), math.radians(250)), (math.radians(262), math.radians(436))]
    for lo, hi in spans:
        at_ = lo
        while at_ < hi - 0.05:
            wide = min(hi - at_, rng.uniform(0.26, 0.5))
            run = np.linspace(at_, at_ + wide, 5)
            bank(c, oval(1.045, run, RINK, ICE), rng.uniform(1.1, 1.6), rng.uniform(0.32, 0.55), seed=rng.randrange(9999))
            at_ += wide + rng.uniform(-0.03, 0.05)
    for _ in range(16):
        b = rng.uniform(0, TAU)
        k = rng.uniform(1.22, 1.36)
        p = oval(k, np.array([b]), RINK, ICE)[0]
        if math.hypot((p[0] - plan.LAKE[0]) / plan.LAKE[2], (p[2] - plan.LAKE[1]) / plan.LAKE[3]) < 0.86:
            r = rng.uniform(1.2, 2.6)
            mound(c, p[0], ICE + 0.05, p[2], r * 1.3, r * 0.8, r * 0.26, rng.uniform(0, 6), 9, 2, rng.randrange(9999))
    for q in range(4):
        b = rng.uniform(0, TAU)
        p = np.array((RINK[0] + rng.uniform(-14, 14), ICE + 0.008, RINK[1] + rng.uniform(-6, 6)))
        path = [p]
        for _ in range(rng.randint(4, 6)):
            b += rng.uniform(-0.6, 0.6)
            p = p + (math.cos(b) * rng.uniform(1.0, 2.2), 0, math.sin(b) * rng.uniform(1.0, 2.2))
            path.append(p)
        c.rail(np.array(path), np.linspace(0.07, 0.02, len(path)), 0.006, SNOW, (0, 1, 0), profile=FLAT, caps=(False, False), skip=(0, 2, 3))
    v.clay(c, 'gelo:borda')
    v.collider('box', (plan.LAKE[0], ICE - 0.4, plan.LAKE[1]), half=(plan.LAKE[2], 0.4, plan.LAKE[3]), surface='ice')


def goal_frame(v, x, z, yaw, w=4.6, h=2.1, deep=1.3):
    s = Site(v, f'trave_{int(x)}', (x, z), yaw, 911, y=ICE)
    c = s.c
    for sx in (-1, 1):
        c.tube([(sx * w / 2, 0, 0), (sx * w / 2, h, 0)], 0.085, 'paint_red', 8)
        c.tube([(sx * w / 2, h, 0), (sx * w / 2 * 0.94, h * 0.96, -deep * 0.55), (sx * w / 2 * 0.9, 0.04, -deep)], 0.045, 'paint_white', 6)
        s.v.collider('cylinder', s.to(sx * w / 2, h / 2, 0), radius=0.1, height=h, surface='metal')
    c.tube([(-w / 2, h, 0), (w / 2, h, 0)], 0.085, 'paint_red', 8)
    c.tube([(-w / 2 * 0.9, 0.04, -deep), (w / 2 * 0.9, 0.04, -deep)], 0.045, 'paint_white', 6)
    back = lambda t: np.array((0, lerp(h, 0.04, t), 0)) + (0, -0.04 * h * math.sin(t * math.pi) * 0, -deep * (t ** 0.6))
    for q in range(13):
        x_ = lerp(-w / 2, w / 2, q / 12)
        c.tube([np.array((x_ * lerp(1, 0.9, t), 0, 0)) + back(t) for t in (0, 0.3, 0.65, 1)], 0.012, 'rope', 3, caps=(False, False))
    for t in (0.12, 0.3, 0.5, 0.7, 0.88):
        k = lerp(1, 0.9, t) * w / 2
        p = back(t)
        c.tube([p + (-k, 0, 0), p + (k, 0, 0)], 0.012, 'rope', 3, caps=(False, False))
        for sx in (-1, 1):
            c.tube([(sx * k, p[1], p[2]), (sx * w / 2, p[1], -0.02)], 0.012, 'rope', 3, caps=(False, False))
    s.point('goal', (0, 0, 0), width=w, height=h)
    s.solid((w * 0.9, h * 0.8, 0.12), (0, 0, -deep), surface='metal')
    return s


def mast_proto(v):
    c = Clay(23)
    slab(c, (1.1, 0.42, 1.1), (0, -0.1, 0), STONE, skip=())
    slab(c, (0.8, 0.3, 0.8), (0, 0.31, 0), STONE, 0.3, skip=())
    c.beam((0, 0.5, 0), (0, 6.0, 0), 0.42, 0.42, WOOD, c=0.08, step=1.9, taper=0.72, caps=(False, True))
    for y in (0.95, 3.9):
        band(c, 0, y, 0, 0.42, 0.42, 0.15, GOLD, studs=False)
    c.lathe_at((0, 5.98, 0), [(0.2, 0), (0.27, 0.05), (0.27, 0.16), (0.12, 0.26), (0.17, 0.44), (0.1, 0.6), (0.01, 0.92)], GOLD, 8)
    horn(c, (-1.25, 4.75, 0), (1.25, 4.75, 0), 0.22, 0.24, lift=0.2)
    for sx in (-1, 1):
        bent(c, (sx * 0.12, 3.95, 0), (sx * 0.85, 4.66, 0), 0.13, 0.14, (sx * 0.14, -0.14, 0), WOOD, n=4, plain=True)
    loaf(c, [(-1.0, 4.88, 0), (-0.55, 4.88, 0), (-0.22, 4.88, 0)], 0.24, 0.14, slim=True)
    loaf(c, [(0.22, 4.88, 0), (0.6, 4.88, 0), (1.0, 4.88, 0)], 0.24, 0.14, slim=True)
    mound(c, 0, 0, 0, 1.15, 1.0, 0.3, 0.4, 8, 2, 7)
    v.proto('mastro', c, reach=200, solids=[{'shape': 'cylinder', 'at': (0, 2.6, 0), 'radius': 0.42, 'height': 5.2, 'surface': 'wood'}])
    c = Clay(24)
    n = 25
    t = np.linspace(0, 1, n)
    far, up = 22.9, 8.7
    path = np.stack([t * far, t ** 1.25 * up - 1.9 * np.sin(t * math.pi) * (1 - 0.35 * t), np.zeros(n)], 1)
    c.tube(path, 0.016, IRON, 3, caps=(False, False))
    for q in range(1, n - 1):
        gem(c, path[q] - (0, 0.08, 0), 0.075, BULB)
    v.proto('raio', c, reach=260, shadow=False)
    v.mover('raios', ['raio'], 'swing', axis='x', angle=0.018, period=4.1)


def mast(v, x, z, yaw, power=60.0, y=None, side=True):
    y = v.terrain.height(x, z) if y is None else y
    v.place('mastro', (x, y, z), yaw)
    for sx in (-1, 1):
        lx, lz = x + math.cos(yaw) * 1.12 * sx, z - math.sin(yaw) * 1.12 * sx
        v.place('lampiao', (lx, y + 4.62, lz), yaw, 1.0)
        v.lamp((lx, y + 3.4, lz), WARM, power, 0.22)
    return np.array((x, y + 5.72, z))


def hut(v):
    x, z = HUT_AT
    s = Site(v, 'patins', (x, z), facing(x, z, RINK[0], RINK[1]), 921, y=36.0)
    s.depth = 4.6
    house(s, 6.4, 4.6, 'eave', 0.35, (('plank', 2.8, 'planks_blue'),), 3.0, 1.9, (1.1, 2.1), shut=None, windows={0: ()}, chim=(-0.3, 0.6), crest_=1.0, thick=0.4, over=0.9, smoke=0.7, back_=False)
    c = s.c
    with c.at(-0.95, 0, 0.05):
        c.face([(-1.5, 1.25, 0.02), (1.5, 1.25, 0.02), (1.5, 2.6, 0.02), (-1.5, 2.6, 0.02)], GLOW, (0, 0, 1))
        for px in (-1.5, -0.5, 0.5, 1.5):
            bar(c, (px, 1.2, 0.08), (px, 2.65, 0.08), 0.12, 0.14, WOOD)
        c.box((3.4, 0.1, 0.62), (0, 1.14, 0.3), PALE, c=0.02, along='x')
        awning(c, 1.75, 0.0, 1.05, 2.62, 3.0, ('cloth_blue', 'cloth_white'), 7, 0.06, True, 3)
        for q in range(5):
            x_ = -1.2 + q * 0.6
            for sx in (-0.08, 0.08):
                c.box((0.1, 0.16, 0.24), (x_ + sx, 1.26, 0.32), ('matte_black', 'paint_white', 'paint_red')[q % 3], c=0.03, along='z')
                c.box((0.02, 0.05, 0.3), (x_ + sx, 1.23, 0.32), 'metal_brushed', c=0.005, along='z')
    c.box((3.3, 0.66, 0.1), (-0.9, 3.35, 0.72), WOOD, c=0.03, along='x')
    loaf(c, [(-2.5, 4.0, 0.72), (-0.9, 4.0, 0.72), (0.7, 4.0, 0.72)], 0.2, 0.13, slim=True)
    s.text('ICE RINK||PISTA DE GELO', (-0.9, 3.68, 0.79), size=0.42, color='#fff3dc', width=3.0, glow=1.0)
    s.lamp((-0.9, 2.0, 1.0), 80)
    s.spot((-0.9, 0.35, -0.5), 0.0, 'wave')
    s.spot((-1.4, 0, 1.75), math.pi + 0.2, 'talk')
    s.spot((-0.5, 0, 1.9), math.pi - 0.4, 'listen')
    return s


def rink(v):
    ice(v)
    goal_frame(v, RINK[0] - 18.5, RINK[1], math.pi / 2)
    goal_frame(v, RINK[0] + 18.5, RINK[1], -math.pi / 2)
    v.point('ball', (RINK[0], ICE, RINK[1]), radius=0.75)
    tops = []
    for a in (76, 128, 190, 216, 242, 284, 318, 356, 396):
        b = math.radians(a)
        x, z = RINK[0] + math.sin(b) * (RINK[2] + 2.6), RINK[1] + math.cos(b) * (RINK[3] + 2.4)
        if v.terrain.height(x, z) > ICE + 1.4:
            x, z = RINK[0] + math.sin(b) * (RINK[2] + 1.5), RINK[1] + math.cos(b) * (RINK[3] + 1.4)
        y = max(ICE, v.terrain.height(x, z))
        tops.append(mast(v, x, z, facing(x, z, RINK[0], RINK[1]) + math.pi / 2, 110, y))
    for a, b in zip(tops, tops[1:] + tops[:1]):
        span = float(np.linalg.norm((b - a)[[0, 2]]))
        if 7 < span < 24:
            hang(v, 'varal', a, b, 10.0)
    hut(v)
    for q, (dx, dz, r, yaw) in enumerate(((-9, -2, 5.5, 0.4), (-4, 3, 7.0, 2.0), (3, -4, 6.0, 3.4), (8, 2, 5.0, 5.0), (12, -1, 4.2, 1.2), (-13, 2, 4.5, 4.1), (1, 1, 9.0, 0.0))):
        v.spot((RINK[0] + dx, ICE, RINK[1] + dz), yaw, 'skate', r)
    for x, z in ((-62.6, -363.4), (-61.8, -366.3)):
        y = max(ICE + 0.1, v.terrain.height(x, z))
        v.place('banco', (x, y, z), facing(x, z, RINK[0], RINK[1]))
    v.spot((-62.2, max(ICE + 0.1, v.terrain.height(-62.6, -363.4)), -363.4), facing(-62.6, -363.4, RINK[0], RINK[1]) + math.pi, 'sit', 0.48)
    v.point('spark', (RINK[0] - 27.5, ICE + 1.0, RINK[1] - 4.0))
    v.point('sound', (RINK[0], ICE + 1, RINK[1]), kind='crowd', radius=26)


def bowling(v):
    a, b = np.array(plan.BOWL['start']), np.array(plan.BOWL['end'])
    way = (b - a) / np.linalg.norm(b - a)
    yaw = math.atan2(-way[0], -way[1])
    s = Site(v, 'boliche', tuple(a), yaw, 931, y=LEVEL)
    long = 34.0
    c = s.c
    lane = Clay(932)
    grid = []
    for z in np.linspace(0.6, -long - 1.5, 20):
        row = []
        for x in np.linspace(-1.75, 1.75, 4):
            row.append((x, max(0.05, s.ground(x, z) + 0.05), z))
        grid.append(row)
    lane.sheet(np.array(grid), 'ice', (0, 1, 0))
    out = Clay(933)
    out.merge(lane, s.m)
    v.clay(out, 'boliche:pista', floor=True, shadow=False)
    for sx in (-1, 1):
        zs = np.linspace(0.2, -long - 2.2, 15)
        bank(c, [(sx * (2.35 + 0.08 * math.sin(z)), s.ground(sx * 2.35, z), z) for z in zs], 1.25, 0.62, seed=5 + sx, bias=0.0)
        s.solid((0.8, 0.55, long + 2), (sx * 2.45, 0, -long / 2 - 1.0), surface='snow')
        for z in np.linspace(-3, -long + 1, 5):
            c.rail([(sx * 2.4, 0.2, z), (sx * 2.4, 1.5, z)], 0.17, 0.17, WOOD, (0, 0, 1), profile=FLAT, caps=(False, True))
            dollop(c, (sx * 2.4, 1.48, z), 0.15, 0.13, 6)
        tops = [(sx * 2.4, 1.36, z) for z in np.linspace(-3, -long + 1, 5)]
        for p, q in zip(tops, tops[1:]):
            string_lights(c, p, q, 0.42, 0.8, 0.06, n=7)
    with c.at(0, 0, -long - 1.6):
        bank(c, [(x, 0, 0.4) for x in np.linspace(-3.0, 3.0, 5)], 2.6, 1.5, seed=77, taper=False)
        for sx in (-1, 1):
            post(c, sx * 2.9, 0.2, -0.2, 4.3, 0.4, step=2.2, bands=(1.8,))
            dollop(c, (sx * 2.9, 4.28, 0.2), 0.3, 0.24)
        carved(c, (-3.5, 3.9, 0.2), (3.5, 3.9, 0.2), 0.36, 0.4, step=3)
        c.box((5.3, 1.5, 0.14), (0, 2.1, 0.16), 'planks_white', c=0.03, along='x')
        for row in range(4):
            for q in range(row + 1):
                x, y = (q - row / 2) * 0.44 - 1.6, 2.32 + row * 0.27
                ball_(c, (x, y, 0.27), 0.085, 'paint_red', 7, 4)
                ball_(c, (x, y + 0.12, 0.27), 0.05, 'matte_white', 6, 3)
        loaf(c, [(-3.2, 4.08, 0.2), (0, 4.08, 0.2), (3.2, 4.08, 0.2)], 0.4, 0.22)
        s.text('STRIKE!', (0.75, 2.86, -long - 1.6 + 0.24), size=0.86, color='#b0201f', width=3.0)
    s.lamp((0, 3.6, -long + 1.2), 160, size=0.3)
    s.lamp((0, 2.6, -long * 0.5), 60)
    s.solid((6.4, 2.6, 1.6), (0, 0, -long - 1.8), surface='snow')
    first = -long + 6.2
    s.point('pins', (0, 0.05, first))
    for row in range(4):
        for q in range(row + 1):
            s.loose('pino', ((q - row / 2) * 0.98, 0.06, first - row * 0.86), 0.0, group='pins')
    for at, r in (((-4.6, 0, 1.6), 0.85), ((-6.1, 0, 0.9), 0.78), ((-5.2, 0, 0.1), 0.72), ((-5.3, 1.25, 0.9), 0.66)):
        ball_(c, (at[0], at[1] + r * 0.94, at[2]), r, SNOW, 14, 9)
    s.solid((3.0, 1.4, 2.6), (-5.3, 0, 0.9), surface='snow')
    s.loose('bolao', (-0.75, 0.05, -2.4))
    s.loose('bolao', (0.95, 0.05, -3.1))
    s.spot((3.7, 0, -1.0), math.pi / 2 + 0.4, 'cheer')
    s.spot((3.9, 0, -2.2), math.pi / 2 + 0.9, 'clap')
    s.spot((3.6, 0, 0.3), math.pi / 2 + 0.1, 'photo')
    x, z = plan.SIGN
    t = Site(v, 'placa_boliche', (x, z), facing(x, z, 3.5, -288.0), 941)
    c = t.c
    for sx in (-1, 1):
        post(c, sx * 1.75, 0, -0.3, 3.3, 0.34, step=1.8, foot=True)
        dollop(c, (sx * 1.75, 3.28, 0), 0.26, 0.2)
    c.box((4.1, 1.25, 0.14), (0, 1.55, 0.05), 'planks_white', c=0.04, along='x')
    for y in (1.5, 2.86):
        c.box((4.4, 0.18, 0.22), (0, y, 0.05), WOOD, c=0.03, along='x')
    loaf(c, [(-2.1, 3.02, 0.05), (0, 3.02, 0.05), (2.1, 3.02, 0.05)], 0.3, 0.2)
    c.face([(2.15, 1.75, 0.13), (2.75, 2.18, 0.13), (2.15, 2.6, 0.13)], 'paint_red', (0, 0, 1))
    c.face([(2.15, 1.75, 0.0), (2.75, 2.18, 0.0), (2.15, 2.6, 0.0)], 'paint_red', (0, 0, -1))
    t.text('BOWLING||BOLICHE', (0, 2.18, 0.13), size=0.8, color='#1c1a1a', width=3.8)
    t.lamp((0, 3.4, 1.5), 70, aim=(0, 2.1, 0), angle=100)
    t.solid((4.2, 3.0, 0.4), (0, 0, 0))
    return s


def pin_protos(v):
    c = Clay(51)
    line = [(0.30, 0.0), (0.40, 0.12), (0.43, 0.34), (0.38, 0.6), (0.25, 0.78), (0.27, 0.84), (0.31, 0.97), (0.27, 1.14), (0.12, 1.26), (0.01, 1.28)]
    c.lathe(line, SNOW, 12)
    c.lathe([(0.25, 0.74), (0.31, 0.77), (0.31, 0.85), (0.25, 0.88)], 'cloth_red', 10)
    for q, x in enumerate((0.09, 0.2)):
        g = np.array([[(x + dx, y, 0.3 + 0.06 * (0.8 - y)) for dx in (-0.055, 0.055)] for y in (0.8, 0.62, 0.44 + 0.08 * q)])
        c.sheet(g + (0, 0, 0.05), 'cloth_red', (0, 0, 1))
    c.tube([(0, 1.0, 0.26), (0.02, 0.99, 0.52)], [0.045, 0.006], 'terracotta', 5)
    for sx in (-1, 1):
        ball_(c, (sx * 0.1, 1.08, 0.255), 0.032, 'matte_black', 5, 3)
    for q in range(3):
        ball_(c, (0, 0.3 + q * 0.15, 0.415 - 0.03 * q), 0.03, 'matte_black', 5, 3)
    c.lathe_at((0, 1.2, 0), [(0.25, 0.0), (0.25, 0.03), (0.165, 0.04), (0.16, 0.24), (0.01, 0.25)], 'matte_black', 10)
    c.lathe_at((0, 1.2, 0), [(0.172, 0.05), (0.172, 0.11)], 'cloth_red', 10)
    v.proto('pino', c, reach=170)
    v.body('pino', 11, 'snow', parts=[{'shape': 'cylinder', 'at': (0, 0.36, 0), 'radius': 0.4, 'height': 0.72}, {'shape': 'ball', 'at': (0, 1.0, 0), 'radius': 0.3}], friction=0.5, restitution=0.2)
    c = Clay(52)
    ball_(c, (0, 0.72, 0), 0.72, SNOW, 16, 10)
    v.proto('bolao', c, reach=170)
    v.body('bolao', 260, 'snow', parts=[{'shape': 'ball', 'at': (0, 0.72, 0), 'radius': 0.72}], friction=0.4, restitution=0.25)
