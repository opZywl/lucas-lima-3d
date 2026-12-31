from mistico_square import *

RAIL = np.array(LAYOUT['rails'][0]['points'], float)
LINE = RAIL[326:396][::-1]
DECK = 27.72
WEST, EAST_END = 222.0, 247.5
INNER = -90.0
RAMP_N, RAMP_S = -84.7, -79.0
TOP_X, FOOT_X = 234.0, 250.4
ROOM = (241.0, -87.5)


def axis_z(x):
    return np.interp(x, LINE[:, 0], LINE[:, 2])


def edge_z(x, off=1.70):
    x = np.asarray(x, float)
    k = (axis_z(x + 0.8) - axis_z(x - 0.8)) / 1.6
    return axis_z(x) + off * np.sqrt(1 + k * k)


def rail_top(x):
    return np.interp(x, LINE[:, 0], LINE[:, 1])


def skirt(v, c, top, m=ROCKS, out=(0, 0, 1), sink=0.35, cap=True, rows=4, flip=False):
    top = np.asarray(top, float)
    low = drape_on(v, top[:, [0, 2]], -sink)
    low[:, 1] = np.minimum(low[:, 1], top[:, 1] - 0.05)
    k = np.linspace(0, 1, rows)
    c.sheet(np.stack([low + (top - low) * t for t in k]), m, out)
    if cap:
        o = np.asarray(out, float)
        c.rail(top + o * 0.02 - (0, 0.12, 0), 0.24, 0.24, BLOCKS, tuple(o), 0.04)


def parapet(s, c, a, b, high=0.58, thick=0.34, m=ROCKS, solid=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    way = b - a
    flat = unit(way * (1, 0, 1))
    side = np.array((flat[2], 0, -flat[0]))
    n = max(2, int(np.linalg.norm(way) / 1.6) + 1)
    t = np.linspace(0, 1, n)[:, None]
    line = a + way * t
    for k in (-1, 1):
        c.sheet(np.stack([line + side * k * thick / 2, line + side * k * thick / 2 + (0, high, 0)]), m, tuple(side * k))
    c.rail(line + (0, high + 0.05, 0), 0.18, thick + 0.16, BLOCKS, tuple(side), 0.04)
    for p in (a, b):
        c.box((thick + 0.2, high + 0.28, thick + 0.2), (p[0], p[1] - 0.05, p[2]), BLOCKS, c=0.05)
        ball_(c, (p[0], p[1] + high + 0.42, p[2]), 0.17, BRASS, 9, 6)
    if solid:
        mid = (a + b) / 2
        long = float(np.linalg.norm(way * (1, 0, 1)))
        x, y, z = s.to(mid[0], mid[1] + high / 2, mid[2])
        s.v.collider('box', (x, y, z), half=(thick / 2 + 0.02, high / 2 + 0.05, long / 2), yaw=s.yaw + math.atan2(flat[0], flat[2]), pitch=-math.atan2(way[1], long), surface='stone')


def platforms(v):
    f, w = Clay(1000), Clay(1001)
    xs = np.linspace(WEST, EAST_END, 18)
    rows = []
    for t in (0.0, 0.09, 0.32, 0.55, 0.78, 1.0):
        rows.append(np.stack([xs, np.full(18, DECK), edge_z(xs) + (INNER - edge_z(xs)) * t], 1))
    f.sheet(np.stack(rows[1:]), WALK, (0, 1, 0))
    f.sheet(np.stack(rows[:2]), BLOCKS, (0, 1, 0))
    line = np.stack([xs, np.full(18, DECK + 0.012), edge_z(xs) + 0.62], 1)
    f.sheet(np.stack([line, line + (0, 0, 0.13)]), AMBER, (0, 1, 0))
    gx = np.linspace(WEST, TOP_X, 9)
    f.sheet(np.array([[(x, DECK, z) for x in gx] for z in np.linspace(INNER, RAMP_S, 8)]), PAVE, (0, 1, 0))
    f.sheet(np.array([[(x, DECK, z) for x in np.linspace(TOP_X, EAST_END, 9)] for z in np.linspace(INNER, RAMP_N, 4)]), WALK, (0, 1, 0))
    zs = np.linspace(RAMP_N, RAMP_S, 6)
    foot = np.array([v.terrain.height(FOOT_X, z) + 0.035 for z in zs])
    t = np.linspace(0, 1, 13)
    f.sheet(np.array([[(lerp(TOP_X, FOOT_X, q), lerp(DECK, y, q), z) for q in t] for z, y in zip(zs, foot)]), PAVE, (0, 1, 0))
    for q in np.linspace(0.06, 0.94, 13):
        x = lerp(TOP_X, FOOT_X, q)
        f.sheet(np.array([[(x + dx, lerp(DECK, y, q) + 0.016 - dx * (DECK - y) / (FOOT_X - TOP_X), z) for z, y in zip(zs, foot)] for dx in (-0.09, 0.09)]), BLOCKS, (0, 1, 0))
    ex = 211.0
    off = np.array((1.7, 3.0, 4.4, 5.8, 7.2))
    k = np.linspace(0, 1, 9)
    slope = []
    for q in k:
        x = lerp(WEST, ex, q)
        z = np.array([edge_z(x, o) for o in off])
        low = np.array([v.terrain.height(ex, float(edge_z(ex, o))) + 0.03 for o in off])
        slope.append(np.stack([np.full(5, x), lerp(DECK, low, q), z], 1))
    slope = np.stack(slope)
    f.sheet(slope, PAVE, (0, 1, 0))
    v.clay(f, 'estacao:piso', floor=True, shadow=False)
    skirt(v, w, np.stack([xs, np.full(18, DECK), edge_z(xs)], 1), out=(0, 0, -1), rows=2)
    sx = np.linspace(WEST, TOP_X, 10)
    skirt(v, w, np.stack([sx, np.full(10, DECK), np.full(10, RAMP_S)], 1), out=(0, 0, 1), rows=5)
    rx = np.linspace(TOP_X, FOOT_X, 12)
    skirt(v, w, np.stack([rx, lerp(DECK, foot[-1], np.linspace(0, 1, 12)), np.full(12, RAMP_S)], 1), out=(0, 0, 1), rows=4)
    wz = np.linspace(RAMP_S, float(edge_z(WEST, 7.2)), 8)
    skirt(v, w, np.stack([np.full(8, WEST), np.full(8, DECK), wz], 1), out=(-1, 0, 0), rows=5)
    skirt(v, w, slope[:, -1], out=(0, 0, 1), rows=3)
    skirt(v, w, slope[:, 0], out=(0, 0, -1), rows=2)
    ez = np.linspace(float(edge_z(EAST_END)), RAMP_N, 8)
    skirt(v, w, np.stack([np.full(8, EAST_END), np.full(8, DECK), ez], 1), out=(1, 0, 0), rows=3)
    bx = np.linspace(TOP_X, EAST_END, 10)
    ramp_y = lerp(DECK, foot[0], (bx - TOP_X) / (FOOT_X - TOP_X))
    w.sheet(np.stack([np.stack([bx, ramp_y - 0.1, np.full(10, RAMP_N)], 1), np.stack([bx, np.full(10, DECK), np.full(10, RAMP_N)], 1)]), ROCKS, (0, 0, 1))
    w.rail(np.stack([bx, np.full(10, DECK - 0.1), np.full(10, RAMP_N + 0.03)], 1), 0.24, 0.24, BLOCKS, (0, 0, 1), 0.04)
    v.clay(w, 'estacao:muro')
    return foot


def arcade(s, foot_at):
    c = s.c
    for q, x in enumerate((-16.0, -12.6, -9.2)):
        base = float(s.ground(x, 11.0))
        with c.at(x, base, 11.03):
            w, h = 2.3, 2.75
            shape = outline(w, h, 'arch', 7)
            c.face(np.c_[shape, np.full(len(shape), 0.04)], ('window_violet', GLOW, 'window_mint')[q], (0, 0, 1))
            c.rail(np.array([(p[0] * 1.09, p[1] * 1.04, 0.06) for p in shape]), 0.4, 0.34, BLOCKS, (0, 0, 1), 0.06)
            for x_ in (-0.38, 0.38):
                c.box((0.1, h * 0.92, 0.1), (x_, 0, 0.09), TIMBER, c=0.01)
            for y_ in (0.9, 1.75):
                c.box((w * 0.94, 0.1, 0.1), (0, y_, 0.09), TIMBER, c=0.01, along='x')
        s.lamp((x, base + 1.5, 12.6), 34, (VIOLET, AMBERLIGHT, MINTLIGHT)[q], 0.5)


def petal(c, yaw, base_r, y0, long, wide, lean, m, rib=BRASS, n=9, cols=5, curl_=1.0, cup=0.34, thick=0.06, veins=True):
    k = np.linspace(0, 1, n)
    r = base_r + lean * (0.12 * k + 0.25 * k ** 2 + 0.63 * k ** 4 * curl_)
    y = y0 + long * (np.sin(k * 1.72) / math.sin(1.45) * 0.98)
    half = wide * np.sin(math.pi * np.clip(0.2 + 0.8 * k, 0, 0.985)) ** 0.62
    u = np.linspace(-1, 1, cols)
    grid = np.stack([np.stack([half[i] * u, y[i] - cup * 0.25 * half[i] * u * u * k[i], r[i] - cup * half[i] * u * u * (1 - 0.55 * k[i])], 1) for i in range(n)])
    with c.at(yaw=yaw):
        c.sheet(grid, m, (0, 0.35, 1))
        c.sheet(grid - (0, 0, thick), m, (0, -0.35, -1))
        c.tube(grid[:, 0], 0.065, rib, 5, caps=(False, False))
        c.tube(grid[:, -1], 0.065, rib, 5, caps=(False, False))
        c.tube(grid[:, cols // 2] + (0, 0, 0.02), np.linspace(0.085, 0.04, n), rib, 5, caps=(False, True))
        if veins:
            for q in (0.32, 0.58):
                i = int(q * (n - 1))
                for side in (0, -1):
                    c.tube([grid[i, cols // 2] + (0, 0, 0.03), (grid[i + 1, cols // 2] + grid[i + 1, side]) / 2 + (0, 0, 0.03), grid[i + 2, side]], 0.035, rib, 4, caps=(False, False))


def flower(s, y0, r):
    c = s.c
    for q in range(9):
        petal(c, q * TAU / 9, r - 0.55, y0, 4.3, 1.42, 2.5, 'window_rose', n=8)
    for q in range(6):
        petal(c, (q + 0.5) * TAU / 6, r - 1.35, y0 + 0.2, 4.5, 1.12, 0.9, GLOW, veins=False, n=7)
    for q in range(9):
        a = (q + 0.5) * TAU / 9
        k = np.linspace(0, 1, 6)
        rr = r - 0.4 + 1.55 * k ** 0.8
        yy = y0 + 0.27 + 0.34 * np.sin(k * math.pi) - 0.08 * k ** 2
        half = 1.05 * np.sin(math.pi * np.clip(0.28 + 0.72 * k, 0, 0.99)) ** 0.7
        grid = np.stack([np.stack([half[i] * np.linspace(-1, 1, 4), yy[i] - 0.12 * np.linspace(-1, 1, 4) ** 2, np.full(4, rr[i])], 1) for i in range(6)])
        with c.at(yaw=a):
            c.sheet(grid, TEAL, (0, 1, 0.2))
            c.sheet(grid - (0, 0.05, 0), TEAL, (0, -1, -0.2))
            c.tube(grid[:, 1:3].mean(1) + (0, 0.02, 0), 0.04, BRASS, 4)
    c.lathe([(r - 0.1, y0 - 0.25), (r + 0.12, y0 - 0.12), (r + 0.12, y0 + 0.12), (r - 0.2, y0 + 0.3), (r - 1.3, y0 + 0.4)], BRASS, 30)
    for q in range(5):
        a = q * TAU / 5
        tip = (math.sin(a) * 0.75, y0 + 5.0 + 0.25 * (q % 2), math.cos(a) * 0.75)
        c.tube(smooth_path([(math.sin(a) * 0.3, y0 + 0.3, math.cos(a) * 0.3), (math.sin(a) * 0.35, y0 + 3.0, math.cos(a) * 0.35), tip], 3), 0.05, BRASS, 5)
        star(c, tip, 0.34, STARRY, 0.4, yaw=a)


def dial(s, x, y, z, yaw, r=0.95):
    c = s.c
    with c.at(x, y, z, yaw=yaw):
        c.disc(r, (0, 0, 0.02), 'window_warm', 26, (0, 0, 1))
        a = np.linspace(0, TAU, 29)
        c.tube(np.stack([np.cos(a) * r * 1.04, np.sin(a) * r * 1.04, np.full(29, 0.05)], 1), 0.11, BRASS, 6, caps=(False, False))
        for q in range(12):
            b = q * TAU / 12
            if q == 6:
                star(c, (0, -r * 0.8, 0.05), 0.17, PLUM, 0.2, back=False)
                continue
            with c.at(math.sin(b) * r * 0.8, math.cos(b) * r * 0.8, 0.05, roll=-b):
                c.box((0.07 if q % 3 else 0.11, 0.2, 0.03), (0, -0.1, 0), PLUM, c=0.0)
        ball_(c, (0, 0, 0.13), 0.1, BRASS, 8, 5)
    p = s.straight(x + math.sin(yaw) * 0.09, y, z + math.cos(yaw) * 0.09)
    return p


def hands(v):
    for name, long, w in (('ponteiro_h', 0.52, 0.1), ('ponteiro_m', 0.78, 0.065)):
        c = Clay(1010)
        c.box((w, long, 0.03), (0, -long, 0), PLUM, c=0.01)
        moon(c, (0, -long * 0.8, 0.01), w * 1.7, PLUM, 0.2)
        v.proto(name, c, reach=160, shadow=False)


def clock_tower(s, x):
    c = s.c
    w = 2.5
    high = 11.6
    with c.at(x, high, 0, roll=math.pi):
        body = Storey(0.9, 7.2, w, w, BUTTER, power=6.0)
        shell(c, [body], 1.0, 1.0)
        for y in (1.0, 3.0, 5.4, 7.1):
            hoop(c, body, y, 0.28, 0.2, TIMBER)
        for u in (0.115, 0.385, 0.615, 0.885):
            stud_(c, body, u, 0.9, 7.2, 0.3, 0.2, TIMBER)
        for q in range(4):
            with c.at(yaw=q * math.pi / 2):
                pane(c, 0, 1.45, 0.8, 1.1, body.front(0) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.16, 0.22, sill=False)
        foot = Storey(-0.1, 0.95, w + 0.7, w + 0.7, ROCKS, power=6.0)
        boulders(c, foot, 1.05, ROCKS, 0.8, 0.14)
        a = np.linspace(0, TAU, 20, endpoint=False)
        wob = Wobble(5)
        ring = lambda r, y: np.stack([np.sin(a) * r * (1 + 0.12 * wob(np.cos(a) * 3, y)), np.full(20, y), np.cos(a) * r * (1 + 0.12 * wob(np.cos(a) * 3, y))], 1)
        c.loft([ring(1.9, 0.1), ring(2.1, -0.15), ring(1.7, -0.55), ring(0.9, -0.95), ring(0.1, -1.1)], EARTH, True, (True, True))
        for q in range(7):
            b = q * 2.4
            r = 0.3 + 1.2 * (q / 7)
            c.tube(smooth_path([(math.sin(b) * r, -0.7 + r * 0.2, math.cos(b) * r), (math.sin(b) * r * 1.2, -1.3, math.cos(b) * r * 1.2), (math.sin(b + 0.6) * (r + 0.4), -1.75 - 0.2 * (q % 3), math.cos(b + 0.6) * (r + 0.4))], 3), [0.12, 0.11, 0.1, 0.08, 0.06, 0.05, 0.03], PALEWOOD, 5)
        hat = Hat(w, w, 7.2, 4.35, (0.25, 0.15), 0.75, 0.0, wave=0.08, spin=0.4, peak=0.99, power=6.0)
        hat.scales(c, PLUM, 8, 0.7, AMBER, 0.08, 0.12)
        hat.under(c, INKWOOD, 26, 0.2)
        hat.edge(c, BRASS, 0.06, 28)
    ball_(c, (x - 0.25, 0.22, 0.15), 0.34, BRASS, 12, 7)
    for q, yaw in enumerate((0.0, math.pi, -math.pi / 2)):
        z = w / 2 + 0.05
        p = dial(s, x + math.sin(yaw) * z, 7.35, math.cos(yaw) * z, yaw)
        s.mover(f'hora avesso {q}', ['ponteiro_h'], 'turn', p, yaw, axis='z', seconds=43200, clock=True)
        s.mover(f'minuto avesso {q}', ['ponteiro_m'], 'turn', (p[0] + math.sin(yaw) * 0.04, p[1], p[2] + math.cos(yaw) * 0.04), yaw, axis='z', seconds=3600, clock=True)
        s.lamp((x + math.sin(yaw) * 3.0, 6.4, math.cos(yaw) * 3.0), 32, AMBERLIGHT, 0.4, aim=(x, 7.35, 0))
    s.drum(0.55, 2.6, (x - 0.2, 0, 0.1), 'stone')
    s.solid((3.4, 7.6, 3.4), (x, 4.2, 0))
    s.point('perch', (x, high + 1.0, 0.3), kind='owl')
    s.point('perch', (x - 1.2, high + 0.35, 1.2), kind='owl')


def alcove(s, x):
    c = s.c
    w, d, h = 3.6, 4.4, 3.35
    wall = Storey(0.0, h, w, d, SKY, at=(x, 0.0), power=6.0)
    shape = outline(2.3, 2.6, 'arch', 7)
    n = 40
    u = np.linspace(0.5 + 0.082, 1.5 - 0.082, n)
    grid = np.stack([wall.at(u, y) for y in (0.0, 1.1, 2.2, h)])
    c.sheet(grid, SKY, lambda g: g[0, 0] - np.array((x, 0, 0)))
    inner = np.stack([wall.at(u, y, -0.28) for y in (0.0, 1.1, 2.2, h)])
    c.sheet(inner, 'plaster_warm', lambda g: np.array((x, 0, 0)) - g[0, 0])
    with c.at(x, 0, -d / 2, yaw=math.pi):
        arch_ = np.c_[shape, np.zeros(len(shape))]
        c.rail(arch_[1:-1] * (1.04, 1.02, 1), 0.34, 0.36, BLOCKS, (0, 0, 1), 0.05)
        for sx in (-1, 1):
            c.sheet(np.array([[(sx * a_, y, 0.0) for a_ in (1.15, 1.36)] for y in (0, h * 0.6, h)]), SKY, (0, 0, 1))
        c.sheet(np.array([[(q, 2.35 + (0 if j == 0 else h - 2.35), 0.0) for q in np.linspace(-1.36, 1.36, 5)] for j in (0, 1)]), SKY, (0, 0, 1))
    hoop(c, wall, h - 0.12, 0.3, 0.24, TIMBER)
    c.sheet(np.stack([wall.at(np.linspace(0, 1, 25), h - 0.3, -0.2), np.repeat([(x, h - 0.3, 0)], 25, 0)]), INKWOOD, (0, -1, 0))
    with c.at(x, 0, d / 2 - 0.52, yaw=math.pi):
        c.box((2.0, 1.5, 0.6), (0, 0, 0), BLOCKS, c=0.05, along='x')
        c.box((2.3, 0.16, 0.8), (0, 1.5, 0.02), TIMBER, c=0.03, along='x')
        c.face(np.c_[outline(1.15, 1.05, 'arch', 6), np.full(len(outline(1.15, 1.05, 'arch', 6)), 0.32)], 'glow_fire', (0, 0, 1))
        for q in range(3):
            c.tube([(-0.45 + q * 0.12, 0.12 + 0.1 * (q == 1), 0.42), (0.42 - q * 0.1, 0.12 + 0.1 * (q == 1), 0.4)], 0.09, EARTH, 6, caps=(True, True))
        tomes(c, (-0.72, 1.66, 0.0), 3, 5, 0.55)
        pumpkin(c, (0.6, 1.66, 0.02), 0.2)
        cat(c, (0.0, 1.66, 0.05), 0.3, 0.7)
    s.point('fire', (x, 0.1, d / 2 - 0.75), size=0.5)
    s.lamp((x, 1.2, 0.6), 34, '#ff9a50', 0.4)
    s.lamp((x, 1.5, -d / 2 - 1.3), 34, '#ffae62', 0.5)
    hat = Hat(w, d, h - 0.05, 4.2, (1.5, -0.7), 0.75, 0.32, wave=0.14, spin=1.4, at=(x, 0.0))
    hat.scales(c, MOSS, 8, 0.85, AMBER, 0.08, 0.13)
    hat.under(c, INKWOOD, 28, 0.25)
    hat.tassel(c, 'bell', 0.32, 0.5)
    tip = question(c, (x - 0.9, h + 0.5, 1.2), 2.6, 0.8, 0.28, 'brick_red', TEAL, 0.3)
    s.point('smoke', tip, size=0.7)
    s.solid((w, h + 0.4, 0.5), (x, 0, d / 2 - 0.2))
    for sx in (-1, 1):
        s.solid((0.6, h + 0.4, d - 0.6), (x + sx * (w / 2 - 0.2), 0, 0.1))
    s.point('perch', (x + 1.4, h + 3.3, -0.6), kind='owl')
    plaque(s, 'LOST AND FOUND\n(MOSTLY LOST)||ACHADOS E PERDIDOS\n(MAIS PERDIDOS)', x, 2.3, d / 2 + 0.1, 2.5, 0.9, INKWOOD, BRASS, size=0.27, glow=1.0)
    c.box((2.4, 0.09, 0.44), (x, 1.02, d / 2 + 0.2), PALEWOOD, c=0.02, along='x', bottom=True)
    for sx in (-0.95, 0.95):
        c.box((0.09, 0.3, 0.3), (x + sx, 0.74, d / 2 + 0.14), TIMBER, c=0.02, bottom=True)
    Hat(0.3, 0.3, 1.13, 0.55, (0.16, 0.02), 0.13, 0.2, wave=0.02, power=2.0, at=(x - 0.72, d / 2 + 0.2)).felt(c, PLUM, 12, 7, 0.02, 1)
    c.tube(smooth_path([(x - 0.1, 1.6, d / 2 + 0.16), (x - 0.1, 1.24, d / 2 + 0.16), (x + 0.04, 1.17, d / 2 + 0.24), (x + 0.2, 1.17, d / 2 + 0.26)], 2), 0.095, 'cloth_red', 7, caps=(True, True))
    tomes(c, (x + 0.72, 1.11, d / 2 + 0.2), 2, 9, 0.42)


def hall_(v):
    s = Lot(v, 'estacao', ROOM, 0.0, 1100, y=DECK)
    c = s.c
    r = 3.05
    wall = Storey(0.0, 4.9, r * 2, r * 1.78, LILAC, power=2.5)
    shell(c, [wall], 1.2, 1.1)
    base = Storey(0.0, 0.62, r * 2 + 0.3, r * 1.78 + 0.3, ROCKS, power=2.5)
    boulders(c, base, 0.62, ROCKS, 0.95, 0.15, (0.0, 0.075), 1)
    for y in (0.7, 4.0, 4.8):
        hoop(c, wall, y, 0.26, 0.24, TIMBER)
    for u in (0.105, 0.2, 0.3, 0.395, 0.605, 0.7, 0.8, 0.895):
        stud_(c, wall, u, 0.0, 4.9, 0.32, 0.26, TIMBER)
    for q in (0, 2):
        with c.at(yaw=q * math.pi / 2):
            z = wall.front(0, q)
            door(c, 0, 0.0, 2.3, 3.15, 'planks_blue', z + 0.06, 0.34, 2, True, False, True)
            star(c, (0, 3.72, z + 0.3), 0.36, STARRY, 0.3)
    for u in (0.15, 0.25, 0.35, 0.65, 0.75, 0.85):
        p, n = wall.at(np.array(u), 0.0), wall.normal(np.array(u))
        with c.at(float(p[0]), 0, float(p[2]), yaw=math.atan2(n[0], n[1])):
            pane(c, 0, 1.0, 1.0, 2.5, 0.04, 'arch', GLOW, TIMBER, (1, 3), 0.18, 0.26)
    flower(s, 4.95, r + 0.15)
    clock_tower(s, -5.55)
    alcove(s, 5.0)
    for yaw, z in ((0.0, 3.55), (math.pi, 3.55)):
        q = 0 if yaw == 0 else 1
        with s.k.at(0, 0, 0, yaw=yaw):
            for sx in (-2.6, 2.6):
                s.k.tube(smooth_path([(sx, 4.2, 2.3), (sx, 4.5, 2.9), (sx, 4.42, z)], 3), 0.06, IRONS, 5)
            s.k.box((7.2, 1.42, 0.16), (0, 3.62, z), INKWOOD, c=0.06, along='x')
            for y in (3.62, 4.98):
                s.k.box((7.4, 0.12, 0.26), (0, y - 0.02, z), BRASS, c=0.03, along='x')
            for sx in (-3.62, 3.62):
                star(s.k, (sx, 4.34, z + 0.06), 0.42, STARRY, 0.3)
        n = (math.sin(yaw), math.cos(yaw))
        s.text('INSIDE-OUT\nSTATION||ESTAÇÃO\nDO AVESSO', (0, 4.33, z * n[1] + 0.09 * n[1]), yaw, size=0.62, color='#ffe9c0', width=6.4, glow=1.5)
        s.lamp((0, 3.3, (z + 1.3) * n[1]), 60, AMBERLIGHT, 0.5, aim=(0, 4.3, z * n[1]))
        for sx in (-2.4, 2.4):
            s.lamp((sx, 2.2, 4.0 * n[1]), 34, AMBERLIGHT, 0.4)
    s.lamp((0, 8.2, 5.4), 60, '#ff8fc0', 0.8)
    s.lamp((0, 8.2, -5.4), 60, '#ff8fc0', 0.8)
    s.solid((6.2, 5.2, 4.8), (0, 0, 0))
    s.point('letterbox', (2.6, 0.03, -3.6), math.pi)
    for sx in (-1.6, 1.7):
        x, z = ROOM[0] + sx * 1.35, ROOM[1] - 3.0
        seat(v, x, z, x, z - 8, ('sit',) if sx < 0 else ('sit', 'sit'), y=DECK) if sx > 0 else None
    s.done()
    board = Lot(v, 'partidas', (233.6, -88.6), facing_to(233.6, -88.6, 227.0, -92.0), 1120, y=DECK)
    b = board.c
    for sx in (-1.35, 1.35):
        b.rail(smooth_path([(sx, 0, 0), (sx * 1.06, 1.4, 0), (sx * 0.98, 2.95, 0)], 2), 0.2, 0.18, TIMBER, (0, 0, 1), 0.04)
        ball_(b, (sx * 0.98, 3.05, 0), 0.17, BRASS, 8, 5)
    b.box((3.0, 1.95, 0.14), (0, 0.85, 0.0), MIDNIGHT, c=0.04, along='x')
    for y in (0.85, 2.7):
        b.box((3.16, 0.12, 0.24), (0, y, 0), BRASS, c=0.02, along='x')
    board.text('DEPARTURES||PARTIDAS', (0, 2.45, 0.09), size=0.34, color='#ffd773', width=2.7, glow=1.4)
    for q, (when, where) in enumerate((('NOW||AGORA', 'round the lake||volta no lago'), ('YESTERDAY||ONTEM', 'already back||já voltou'), ('WHENEVER||QUANDO DER', 'mind the gap||olhe o vão'))):
        y = 2.02 - q * 0.4
        board.text(when, (-1.4, y, 0.09), size=0.24, color='#9ff5da', width=1.45, align='left', glow=1.3)
        board.text(where, (1.4, y, 0.09), size=0.2, color='#ffe9c0', width=1.3, align='right', glow=1.0)
    board.text('THIS IS THE BACK.\nTHE TRAIN IS ON THE FRONT.||ESTE É O VERSO.\nO TREM PASSA NA FRENTE.', (0, 1.85, -0.09), math.pi, size=0.27, color='#ffe9c0', width=2.7, glow=1.0)
    board.solid((3.1, 3.0, 0.4), (0, 0, 0))
    board.lamp((0, 2.9, 1.2), 30, AMBERLIGHT, 0.4, aim=(0, 1.8, 0))
    board.done()
    return s


def trolley(v, x, z, yaw):
    s = Lot(v, 'carrinho', (x, z), yaw, 1130, y=DECK)
    c = s.c
    c.box((2.3, 0.12, 1.15), (0, 0.42, 0), TIMBER, c=0.03, along='x')
    for sx in (-0.8, 0.8):
        for sz in (-0.52, 0.52):
            with c.at(sx, 0.28, sz, pitch=math.pi / 2):
                c.lathe([(0.02, -0.05), (0.28, -0.05), (0.28, 0.05), (0.02, 0.05)], BRASS, 12)
    c.rail(smooth_path([(1.15, 0.45, 0), (1.35, 0.95, 0), (1.3, 1.35, 0)], 2), 0.07, 0.07, BRASS, (0, 0, 1), 0.02)
    c.tube([(1.3, 1.35, -0.42), (1.3, 1.35, 0.42)], 0.045, BRASS, 6, caps=(True, True))
    for size, at, m, yaw_ in (((1.25, 0.6, 0.8), (-0.35, 0.54, 0), 'planks_red', 0.06), ((0.95, 0.42, 0.62), (-0.42, 1.16, 0.02), 'planks_blue', -0.12), ((0.72, 0.5, 0.6), (0.72, 0.54, 0.05), 'planks_green', 0.2)):
        c.box(size, at, m, c=0.05, yaw=yaw_, along='x')
        with c.at(*at, yaw=yaw_):
            for k in (-0.3, 0.3):
                c.box((0.09, size[1] + 0.03, size[2] + 0.04), (k * size[0], -0.01, 0), BRASS, c=0.01, along='z')
            c.box((0.16, 0.12, 0.04), (0, size[1] * 0.6, size[2] / 2 + 0.01), BRASS, c=0.01, along='x')
    x0, y0 = 0.72, 1.05
    for q in range(10):
        a = q * TAU / 10
        c.tube([(x0 + math.sin(a) * 0.26, y0, math.cos(a) * 0.26), (x0 + math.sin(a) * 0.27, y0 + 0.42, math.cos(a) * 0.27), (x0 + math.sin(a) * 0.16, y0 + 0.62, math.cos(a) * 0.16), (x0, y0 + 0.7, 0)], 0.014, BRASS, 4)
    c.lathe_at((x0, y0, 0), [(0.28, 0), (0.29, 0.05), (0.02, 0.05)], BRASS, 12)
    ball_(c, (x0, y0 + 0.75, 0), 0.05, BRASS, 6, 4)
    ball_(c, (x0, y0 + 0.23, 0), 0.15, CREAM, 9, 6)
    for sx in (-1, 1):
        c.disc(0.055, (x0 + sx * 0.06, y0 + 0.29, 0.14), STARRY, 9, (0, 0, 1))
    c.lathe_at((x0, y0 + 0.2, 0.16), [(0.025, 0), (0.0, -0.05)], AMBER, 5)
    s.solid((2.5, 1.7, 1.2), (0, 0, 0))
    s.done()


def boarding(v):
    x, z = 243.4, -93.3
    c = Clay(1140)
    a = np.linspace(0, TAU, 49)
    ring = lambda r: np.stack([x + np.cos(a) * r, np.full(49, DECK + 0.022), z + np.sin(a) * r], 1)
    for r0, r1, m in ((2.28, 2.42, MINTY), (1.86, 1.92, STARRY), (2.6, 2.64, MINTY)):
        c.sheet(np.stack([ring(r0), ring(r1)]), m, (0, 1, 0))
    p = star_points(1.84, 0.46, 5) + (x, z)
    q_ = np.vstack([p, p[:1]])
    d = unit(np.gradient(q_, axis=0))
    side = np.stack([-d[:, 1], d[:, 0]], 1) * 0.05
    for i in range(10):
        e0, e1 = q_[i], q_[i + 1]
        t = unit(e1 - e0)
        s_ = np.array((-t[1], t[0])) * 0.045
        c.face([(e0[0] - s_[0], DECK + 0.024, e0[1] - s_[1]), (e1[0] - s_[0], DECK + 0.024, e1[1] - s_[1]), (e1[0] + s_[0], DECK + 0.024, e1[1] + s_[1]), (e0[0] + s_[0], DECK + 0.024, e0[1] + s_[1])], MINTY, (0, 1, 0))
    for q in range(12):
        b = q * TAU / 12
        c.disc(0.09 if q % 3 else 0.15, (x + math.cos(b) * 2.1, DECK + 0.024, z + math.sin(b) * 2.1), STARRY, 8, (0, 1, 0))
    v.clay(c, 'embarque', shadow=False)


def east_side(v):
    x0, x1, x2 = 257.8, 274.0, 285.0
    wide = 4.4
    xs = np.linspace(x0, x1, 13)
    top = lambda x: rail_top(x) + 1.10
    f, w = Clay(1150), Clay(1151)
    off = np.linspace(1.7, 1.7 + wide, 5)
    grid = np.stack([np.stack([xs, top(xs), edge_z(xs, o)], 1) for o in off])
    f.sheet(grid, WALK, (0, 1, 0))
    line = np.stack([xs, top(xs) + 0.012, edge_z(xs, 2.3)], 1)
    f.sheet(np.stack([line, line + (0, 0, 0.13)]), AMBER, (0, 1, 0))
    k = np.linspace(0, 1, 9)
    slope = np.stack([np.stack([lerp(x1, x2, k), lerp(top(x1), np.array([v.terrain.height(x2, float(edge_z(x2, o))) + 0.03 for _ in k]), k), edge_z(lerp(x1, x2, k), o)], 1) for o in off])
    f.sheet(slope, WALK, (0, 1, 0))
    v.clay(f, 'plataforma_leste:piso', floor=True, shadow=False)
    skirt(v, w, grid[0], out=(0, 0, -1), rows=2)
    skirt(v, w, grid[-1], out=(0, 0, 1), rows=3)
    skirt(v, w, slope[0], out=(0, 0, -1), rows=2)
    skirt(v, w, slope[-1], out=(0, 0, 1), rows=2)
    skirt(v, w, grid[:, 0], out=(-1, 0, 0), rows=2)
    v.clay(w, 'plataforma_leste:muro')
    for a, b in ((257.8, 263.2), (263.2, 268.6), (268.6, 274.0)):
        m = (a + b) / 2
        p0, p1 = np.array((a, float(edge_z(a, 1.7 + wide / 2)))), np.array((b, float(edge_z(b, 1.7 + wide / 2))))
        way = p1 - p0
        y = float(top(m))
        v.collider('box', ((p0[0] + p1[0]) / 2, y - 0.8, (p0[1] + p1[1]) / 2), half=(wide / 2, 0.8, float(np.linalg.norm(way)) / 2 + 0.12), yaw=math.atan2(way[0], way[1]), pitch=-math.atan2(float(top(b) - top(a)), float(np.linalg.norm(way))), surface='stone')
    p0, p1 = np.array((x1, float(edge_z(x1, 1.7 + wide / 2)))), np.array((x2, float(edge_z(x2, 1.7 + wide / 2))))
    way = p1 - p0
    y1 = v.terrain.height(float(p1[0]), float(p1[1])) + 0.02
    long = float(np.linalg.norm(way))
    ang = math.atan2(float(top(x1)) - y1, long)
    v.collider('box', ((p0[0] + p1[0]) / 2, (float(top(x1)) + y1) / 2 - 0.3 / math.cos(ang), (p0[1] + p1[1]) / 2), half=(wide / 2, 0.3, long / 2 / math.cos(ang)), yaw=math.atan2(way[0], way[1]), pitch=ang, surface='stone')
    for q, x in enumerate((261.2, 268.6)):
        z = float(edge_z(x, 4.75))
        y = float(top(x))
        s = Lot(v, f'guarda_{q}', (x, z), 0.0, 1160 + q, y=y, flex=crook(4.4, 3.0, 0, (0.3 * (-1) ** q, 0.1), 0.1))
        c = s.c
        c.lathe([(0.5, 0.0), (0.42, 0.12), (0.26, 0.5), (0.2, 1.8), (0.24, 2.7), (0.42, 3.0)], CREAM, 12)
        c.lathe([(0.3, 2.95), (2.2, 2.72), (2.42, 2.78), (2.36, 3.12), (1.9, 3.6), (1.1, 3.98), (0.3, 4.14), (0.01, 4.16)], ('cloth_red', PLUM)[q], 26)
        for i in range(11):
            b, rr = i * 2.4, 0.45 + 1.6 * math.sqrt((i + 0.4) / 11)
            yy = float(np.interp(rr, (0.3, 1.1, 1.9, 2.36), (4.14, 3.98, 3.6, 3.12)))
            with c.at(math.sin(b) * rr, yy - 0.03, math.cos(b) * rr, yaw=b, pitch=min(1.1, 0.12 + rr * 0.32)):
                c.lathe([(0.2 + 0.09 * (i % 3), 0.0), (0.16 + 0.08 * (i % 3), 0.05), (0.01, 0.07)], CREAM, 9)
        for i in range(16):
            b = i * TAU / 16
            c.face([(math.sin(b) * 0.4, 2.93, math.cos(b) * 0.4), (math.sin(b + 0.05) * 2.1, 2.72, math.cos(b + 0.05) * 2.1), (math.sin(b - 0.05) * 2.1, 2.72, math.cos(b - 0.05) * 2.1)], PINKY if q else STARRY, (0, -1, 0))
        s.lamp((0, 2.2, 0.8), 60, AMBERLIGHT, 0.6)
        s.lamp((0, 2.2, -1.4), 40, AMBERLIGHT, 0.6)
        s.drum(0.42, 3.0, (0, 0, 0), 'wood')
        s.point('perch', (0.3, 4.16, 0), kind='owl')
        s.done()
        for sx in (-1.35, 1.35):
            seat(v, x + sx, z + 0.1, x + sx, z - 6, ('sit',) if sx < 0 else ('sit', 'sit'), y=y)
    s = Lot(v, 'placa_leste', (259.4, float(edge_z(259.4, 5.6))), 0.0, 1170, y=float(top(259.4)))
    for sx in (-1.1, 1.1):
        s.c.tube([(sx, 0, 0), (sx * 1.04, 2.4, 0)], 0.08, TIMBER, 6)
    plaque(s, 'INSIDE-OUT STATION||ESTAÇÃO DO AVESSO', 0, 2.05, 0.1, 2.7, 0.55, INKWOOD, BRASS, size=0.27)
    s.done()


def station(v):
    hands(v)
    foot = platforms(v)
    hall_(v)
    s = Lot(v, 'cais', (240.0, -90.0), 0.0, 1180, y=DECK)
    arcade(s, foot)
    c = s.c
    L = lambda x, y, z: (x - 240.0, y - DECK, z + 90.0)
    parapet(s, c, L(WEST + 0.2, DECK, RAMP_S - 0.2), L(TOP_X, DECK, RAMP_S - 0.2))
    parapet(s, c, L(TOP_X, DECK, RAMP_S - 0.2), L(FOOT_X - 2.4, lerp(DECK, foot[-1], (FOOT_X - 2.4 - TOP_X) / (FOOT_X - TOP_X)), RAMP_S - 0.2))
    parapet(s, c, L(WEST + 0.2, DECK, RAMP_S - 0.2), L(WEST + 0.2, DECK, float(edge_z(WEST, 7.2))))
    parapet(s, c, L(EAST_END - 0.2, DECK, float(edge_z(EAST_END)) + 1.0), L(EAST_END - 0.2, DECK, RAMP_N - 0.3))
    n = 3
    cut = np.linspace(WEST, EAST_END, n + 1)
    for a, b in zip(cut[:-1], cut[1:]):
        za, zb = float(edge_z(a)), float(edge_z(b))
        mid = ((a + b) / 2, (min(za, zb) + INNER) / 2)
        way = math.atan2(zb - za, b - a)
        deep = INNER - (za + zb) / 2 + 0.3
        v.collider('box', ((a + b) / 2, DECK - 1.0, (za + zb) / 2 + deep / 2), half=((b - a) / 2 + 0.1, 1.0, deep / 2), yaw=-way, surface='stone')
    v.collider('box', ((WEST + TOP_X) / 2, DECK - 2.2, (INNER + RAMP_S) / 2), half=((TOP_X - WEST) / 2, 2.2, (RAMP_S - INNER) / 2), surface='stone')
    v.collider('box', ((TOP_X + EAST_END) / 2, DECK - 1.6, (INNER + RAMP_N) / 2), half=((EAST_END - TOP_X) / 2, 1.6, (RAMP_N - INNER) / 2), surface='stone')
    low = float(foot.mean())
    long = FOOT_X - TOP_X
    ang = math.atan2(DECK - low, long)
    v.collider('box', ((TOP_X + FOOT_X) / 2, (DECK + low) / 2 - 0.5 / math.cos(ang), (RAMP_N + RAMP_S) / 2), half=((RAMP_S - RAMP_N) / 2, 0.5, long / 2 / math.cos(ang)), yaw=math.pi / 2, pitch=ang, surface='stone')
    ex = 211.0
    p0, p1 = np.array((WEST, float(edge_z(WEST, 4.45)))), np.array((ex, float(edge_z(ex, 4.45))))
    way = p1 - p0
    y1 = v.terrain.height(float(p1[0]), float(p1[1])) + 0.02
    long = float(np.linalg.norm(way))
    ang = math.atan2(DECK - y1, long)
    v.collider('box', ((p0[0] + p1[0]) / 2, (DECK + y1) / 2 - 0.4 / math.cos(ang), (p0[1] + p1[1]) / 2), half=(2.75, 0.4, long / 2 / math.cos(ang)), yaw=math.atan2(way[0], way[1]), pitch=ang, surface='stone')
    s.done()
    trolley(v, 246.2, -90.9, 0.25)
    boarding(v)
    east_side(v)
    for x, z, tx, tz in ((222.9, -79.9, 228, -86), (236.2, -85.4, 236.0, -82), (249.6, -85.8, 247, -82)):
        y = DECK if x < 240 else v.terrain.height(x, z)
        yaw = math.atan2(-(tz - z), tx - x)
        v.place('poste_torto', (x, y, z), yaw, 1.0)
        lx, lz = x + math.cos(yaw) * 1.12, z - math.sin(yaw) * 1.12
        v.lamp((lx, y + 2.9, lz), AMBERLIGHT, 64, 0.3)
        v.point('perch', (x + math.cos(yaw) * 0.55, y + 4.46, z - math.sin(yaw) * 0.55), yaw + math.pi / 2, kind='owl')
    for q, (x, z) in enumerate(((224.2, -93.0), (229.4, -92.2), (236.0, -91.6), (228.0, -84.5), (236.4, -83.0), (246.0, -81.9))):
        y = DECK if x < TOP_X + 0.5 or z < -90 else lerp(DECK, float(foot.mean()), (x - TOP_X) / (FOOT_X - TOP_X))
        v.place('lanterna_solta', (x, y + 5.6 + 0.4 * (q % 2), z), q, 1.1)
        v.lamp((x, y + 4.6, z), AMBERLIGHT, 26, 0.35)
    for q, (x, z) in enumerate(((223.4, -88.6), (224.3, -88.9), (232.8, -80.4))):
        v.loose('barrica' if q < 2 else 'engradado', (x, DECK + 0.02, z), q, 1.0)
    for q, (x, z) in enumerate(((233.2, -87.2), (238.0, -90.3), (244.2, -90.3))):
        v.place(('vaso_a', 'vaso_b')[q % 2], (x, DECK, z), q, 1.4)
    v.spot((236.4, DECK, -92.0), 0.3, 'watch')
    v.spot((231.0, DECK, -90.7), 2.9, 'map')
    v.spot((230.0, DECK, -90.2), -1.9, 'talk')
    v.spot((263.9, float(rail_top(263.9)) + 1.10, float(edge_z(263.9, 3.4))), 0.2, 'wave')
    v.point('spark', (223.3, DECK + 1.0, -80.6))
