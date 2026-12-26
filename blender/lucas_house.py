from lucas_icon import *


def glow_front(s, spots, power=330):
    for x, y, z in spots:
        s.lamp((x, y, z + 1.5), power)


def entrance(s, x, w, h, z=0.0, leaf=BARN, trim=IVORY, y=0.0, **kw):
    c = s.c
    door(c, x, w, h, leaf, trim, z, y, **kw)
    with c.at(x, y + h + 0.95, z + 0.05):
        plank(c, (0, 0.55, 0), (0, 0.75, 1.15), 0.16, 0.16, IRON, (1, 0, 0), step=9)
        with c.at(0, -0.85, 1.1):
            lamp_head(c, 0, 0.72)
    s.pool(x, z + 2.4, 760, 4.4, 126)


def smoke(s, at, size=0.7):
    s.point('smoke', at, size=size)


def cottage(s, w=14.0, d=12.0, h=7.4, rise=8.6, wall=CREAM, roof=TILE, trim=IVORY, post=PLUM, leaf=BARN, low=None, boxes=HONEY, door_x=0.0, door_w=3.0, door_h=4.4, win=2.5, chim=1, attic=2.6, shade=None, corner=True, cap=None, over=1.4, dip=0.8, smoke_=True, plain=False):
    c = s.c
    s.pivot = -d / 2
    plinth(c, w, d, 0.95)
    body(c, w, d, 0.3, h + 0.2, wall)
    if low:
        body(c, w + 0.12, d + 0.12, 0.6, h * 0.42, low, z=-d / 2)
        belt(c, w, d, h * 0.42 - 0.1, trim, 0.4)
    belt(c, w, d, h - 0.42, post, 0.55)
    if corner:
        for sx in (-1, 1):
            plank(c, (sx * (w / 2 - 0.28), 0.85, 0.06), (sx * (w / 2 - 0.28), h - 0.2, 0.06), 0.66, 0.5, post, r=0.16)
    slope, drop = pitched(c, w, -d, 0, h, rise, roof, trim, over, wall=wall, cap=cap, dip=dip)
    entrance(s, door_x, door_w, door_h, leaf=leaf, trim=trim)
    if not plain:
        for sx in (-1, 1):
            x = sx * (w / 4 + door_w / 4 + 0.15) + door_x * 0.3
            window(c, x, 2.4, win, 3.1, trim, sill=post, box_=boxes)
            glow_front(s, [(x, 3.2, 0.0)])
        for sx in (-1, 1):
            with c.at(sx * w / 2, 0, -d / 2, yaw=sx * math.pi / 2):
                window(c, 0, 2.5, 2.3, 3.0, trim, sill=post)
                s.lamp((sx * (w / 2 + 1.6), 3.4, -d / 2), 300)
    if attic:
        window(c, 0, h + 1.0, attic, attic, trim, 'round')
        s.lamp((0, h + 2.4, 1.6), 240)
    if chim:
        top = chimney(c, chim * w * 0.27, -d * 0.62, h + rise * 0.28, h + rise * 0.95)
        if smoke_:
            smoke(s, top)
    s.solid((w, h + 3, d), (0, 0, -d / 2))
    return slope, drop


def townhouse(s, w=8.0, d=10.0, floors=3, tall=4.0, rise=7.0, wall=CREAM, second=None, roof=TILE, trim=IVORY, post=PLUM, leaf=BARN, base=PALE, hoist=True, over=0.9, boxes=None, dip=0.35, win=2):
    c = s.c
    s.pivot = -d / 2
    plinth(c, w, d, 0.9, out=0.32)
    y, half = 0.3, w / 2
    for q in range(floors):
        k = q * 0.36
        m = (wall, second or wall)[q % 2]
        body(c, w + k, d + k, y, y + tall + 0.05, m, 0.7, z=-d / 2)
        belt(c, w + k, d + k, y + tall - 0.3, post, 0.5, 0.26)
        z = k / 2
        if q:
            for n in range(win):
                x = lerp(-half, half, (n + 0.5) / win)
                window(c, x, y + 0.75, 1.75, 2.35, trim, 'arch' if q % 2 else 'flat', z, 0.3, 0.36, sill=post, box_=boxes if q == 1 else None)
                s.lamp((x, y + 1.8, z + 1.5), 170)
        y += tall
    top = w + (floors - 1) * 0.36
    entrance(s, 0, 2.5, 3.1, leaf=leaf, trim=trim, thick=0.42)
    pitched(c, top, -d - 0.3, (floors - 1) * 0.18, y, rise, roof, trim, over, 1.1, 0.5, 1.2, 0.35, dip, 4, wall)
    window(c, 0, y + 0.8, 1.9, 1.9, trim, 'round', (floors - 1) * 0.18, 0.3, 0.36)
    if hoist:
        z = (floors - 1) * 0.18
        plank(c, (0, y + rise * 0.62, z - 0.4), (0, y + rise * 0.62 + 0.15, z + 2.4), 0.36, 0.4, post, (0, 1, 0))
        c.tube([(0, y + rise * 0.62, z + 2.1), (0, y + rise * 0.62 - 2.6, z + 2.1)], 0.06, ROPE, 5, caps=(False, False))
        torus(c, (0, y + rise * 0.62 - 2.85, z + 2.1), 0.26, 0.09, IRON, 10, 5)
    s.solid((w, y, d), (0, 0, -d / 2))


def tower(s, r=5.0, h=16.0, rise=12.0, wall=MILK, roof=INDIGO, trim=IVORY, post=PLUM, leaf=BARN, bend=(1.6, 0.6), over=1.5, rows=5, crown=1.0, stripes_=None, balcony=True, flag=RED):
    c = s.c
    s.pivot = -r
    n = 20
    profile = np.array([(r * 1.16, 0.2), (r * 1.02, h * 0.16), (r * 0.94, h * 0.42), (r * 0.96, h * 0.66), (r * 1.1, h * 0.86), (r * 1.16, h)])
    path = smooth_path(profile, 3)
    with c.at(0, 0, -r):
        if stripes_:
            cuts = np.linspace(0, len(path) - 1, 6).astype(int)
            for q in range(5):
                c.lathe(path[cuts[q]:cuts[q + 1] + 1], (wall, stripes_)[q % 2], n)
        else:
            c.lathe(path, wall, n)
        c.lathe([(r * 1.3, 0.0), (r * 1.3, 0.6), (r * 1.24, 0.9), (r * 1.05, 1.0)], LILAC, n)
        hat(c, r * 1.16, h, rise, roof, trim, over, n, rows, 1.5, 0.6, bend)
    radius = lambda y: float(np.interp(y, path[:, 1], path[:, 0]))
    if balcony:
        y = h * 0.6
        with c.at(0, y, -r):
            c.lathe([(radius(y) - 0.2, -0.9), (radius(y) + 1.15, -0.1), (radius(y) + 1.25, 0.1), (radius(y) + 1.2, 0.3), (radius(y) - 0.2, 0.3)], post, n)
            rail = radius(y) + 1.05
            torus(c, (0, 1.35, 0), rail, 0.17, trim, n, 6, (0, 1, 0))
            for q in range(14):
                a = q * TAU / 14
                c.tube([(math.sin(a) * rail, 0.3, math.cos(a) * rail), (math.sin(a) * rail, 1.3, math.cos(a) * rail)], 0.11, trim, 5, caps=(False, False))
    for y, count, w, tall in ((h * 0.3, 3, 1.8, 2.6), (h * 0.62, 3, 1.9, 2.8), (h * 0.86, 5, 1.3, 1.5)):
        for q in range(count):
            a = (q - (count - 1) / 2) * (0.95 if count == 3 else 0.62)
            if y < h * 0.35 and q == 1:
                continue
            with c.at(0, 0, -r, yaw=a):
                window(c, 0, y, w, tall, trim, z=radius(y + tall / 2) - 0.06, thick=0.3, sill=post if y < h * 0.8 else None)
            s.lamp((math.sin(a) * (radius(y) + 1.6), y + 1.2, math.cos(a) * (radius(y) + 1.6) - r), 230)
    entrance(s, 0, 2.7, 3.7, z=radius(2) - r - 0.02, leaf=leaf, trim=trim)
    top = (bend[0], h + rise + 1.4, bend[1] - r)
    if flag:
        s.point('flag', top, width=3.2, height=1.4, color='#ff5a4a' if flag == RED else '#ffd24a', style='pennant')
    s.drum(r * 1.12, h, (0, 0, -r))
    return radius


def windmill(s, r=5.2, h=17.0, wall=MILK, roof=TILE, trim=IVORY, leaf=BLUE):
    c = s.c
    s.pivot = -r
    path = smooth_path([(r * 1.2, 0.2), (r * 1.02, h * 0.25), (r * 0.82, h * 0.6), (r * 0.72, h * 0.94), (r * 0.8, h)], 3)
    n = 18
    radius = lambda y: float(np.interp(y, path[:, 1], path[:, 0]))
    with c.at(0, 0, -r):
        c.lathe(path[:4], CORN, n)
        c.lathe(path[3:], wall, n)
        c.lathe([(r * 1.34, 0.0), (r * 1.34, 0.6), (r * 1.26, 0.9), (r * 1.1, 1.0)], LILAC, n)
        for y in (h * 0.28, h * 0.9):
            torus(c, (0, y, 0), radius(y) + 0.08, 0.26, PLUM, n, 6, (0, 1, 0))
        hat(c, r * 0.78, h, 6.2, roof, trim, 1.1, n, 3, 1.15, 0.35, (0.0, -0.4))
    for y, a in ((h * 0.34, -0.7), (h * 0.34, 0.7), (h * 0.62, 0.0)):
        with c.at(0, 0, -r, yaw=a):
            window(c, 0, y, 1.8, 2.5, trim, z=radius(y + 1.2) - 0.08, thick=0.3, sill=PLUM)
        s.lamp((math.sin(a) * (radius(y) + 1.6), y + 1.2, math.cos(a) * (radius(y) + 1.6) - r), 230)
    entrance(s, 0, 2.8, 3.9, z=radius(2) - r, leaf=leaf, trim=trim)
    hub_y, z = h + 0.9, radius(h) - r + 0.4
    c.tube([(0, hub_y, z - 2), (0, hub_y, z + 1.1)], 0.5, PLUM, 9)
    s.mover('pas', ['pas'], 'spin', (0, hub_y, z + 1.2), axis='z', speed=0.42)
    s.drum(r * 1.1, h, (0, 0, -r))


def windmill_sails(hub, reach=10.5):
    c = Clay(9)
    c.tube([(0, 0, -0.5), (0, 0, 0.55)], 0.85, PLUM, 12)
    bead(c, (0, 0, 0.6), 0.62, GOLD, 10, 6)
    for q in range(4):
        with c.at(roll=q * math.pi / 2):
            plank(c, (0, 0.4, 0), (0, reach, 0), 0.42, 0.34, PLUM, grow=0.72)
            t = np.linspace(2.4, reach - 0.2, 6)
            wide = np.array([1.5, 2.1, 2.45, 2.6, 2.55, 2.2])
            for side, m in ((1, (RED, IVORY)[q % 2]),):
                grid = np.stack([np.stack([np.full(6, 0.12), t, np.full(6, 0.12)], 1), np.stack([wide * 0.5, t, np.full(6, 0.34)], 1), np.stack([wide, t, np.full(6, 0.08)], 1)])
                c.sheet(grid, m, (0, 0, 1))
                c.sheet(grid - (0, 0, 0.12), m, (0, 0, -1))
            for y in t[::2]:
                plank(c, (0, y, 0.1), (2.3, y, 0.12), 0.16, 0.14, PLUM, step=9)
    hub.proto('pas', c, reach=900)


def clock_tower(s, half=3.9, h=20.0, roof=TILE, wall=BRICK, trim=IVORY, post=PLUM, rise=9.5, dial=2.7):
    c = s.c
    s.pivot = -half
    w = half * 2
    plinth(c, w, w, 1.2, out=0.6)
    body(c, w, w, 0.4, h, wall, 0.8)
    for y in (4.9, h - 7.0):
        belt(c, w, w, y, trim, 0.6, 0.34)
    for sx in (-1, 1):
        for sz in (0, -w):
            plank(c, (sx * (half - 0.2), 1.0, sz + (0.05 if sz == 0 else -0.05)), (sx * (half - 0.2), h, sz + (0.05 if sz == 0 else -0.05)), 0.75, 0.6, post, r=0.18)
    face = h - 3.1
    puff(c, (w + 1.7, 7.4, w + 1.7), (0, h - 6.6, -half), CREAM, 0.9, 1.04, foot=True, edge=0.5, gap=2.4, rows=3)
    belt(c, w + 1.7, w + 1.7, h + 0.45, post, 0.55, 0.3, z=-half)
    for q in range(4):
        with c.at(0, 0, -half, yaw=q * math.pi / 2):
            z = half + 0.9
            if q != 2:
                c.disc(dial, (0, face, z + 0.1), GLOW, 28)
                torus(c, (0, face, z + 0.06), dial + 0.08, 0.36, trim, 28, 7)
                for k in range(12):
                    a = k * TAU / 12
                    long = 0.62 if k % 3 == 0 else 0.34
                    with c.at(math.sin(a) * dial * 0.8, face + math.cos(a) * dial * 0.8, z + 0.13, roll=-a):
                        c.box((0.24 if k % 3 == 0 else 0.17, long, 0.08), (0, -long / 2, 0), INK, c=0.03)
    for q, turn_ in enumerate((0, math.pi / 2, -math.pi / 2)):
        x, z = math.sin(turn_) * (half + 1.08), math.cos(turn_) * (half + 1.08) - half
        for name, seconds in (('ponteiro_hora', 43200), ('ponteiro_minuto', 3600)):
            s.mover(f'{name}{q}', [name], 'turn', (x, face, z), turn_, axis='z', seconds=seconds, clock=True)
        s.lamp((x * 1.35, face, (z + half) * 1.35 - half), 420)
    pitched_hat(c, w + 1.7, h + 0.9, rise, roof, trim, z=-half)
    entrance(s, 0, 2.6, 3.6, leaf=GREEN, trim=trim)
    for y in (6.6, 10.2):
        window(c, 0, y, 1.7, 2.3, trim, z=0.0, thick=0.3, sill=post)
        s.lamp((0, y + 1.1, 1.5), 210)
    s.solid((w, h, w), (0, 0, -half))


def pitched_hat(c, w, y, rise, m, trim, z=0.0, over=0.95, rows=4, n=4, thick=0.3, curve=1.5, flare=0.5):
    slope = swoop(w / 2 + over, rise, curve, flare, 8, 0.1)
    slope = Slope(slope.p + (0, y))
    size = slope.length / rows
    k = 9
    for side in range(4):
        with c.at(0, 0, z, yaw=side * math.pi / 2):
            for q in range(rows):
                v0, v1 = max(0.0, q * size - 0.08), (q + 1) * size
                u = np.linspace(-1, 1, k)
                bite = np.where((np.arange(k) + q) % 2, 0.12, -0.06)
                bite[0] = bite[-1] = 0
                grid = []
                for t, lift in ((0.0, 0.02), (0.5, 0.55), (0.9, 0.95), (1.0, 0.72), (1.0, 0.0)):
                    v = np.minimum(lerp(v0, v1, t) + bite * t, slope.length)
                    x, h = slope.at(v)
                    nx, ny = slope.normal(v)
                    grid.append(np.stack([u * (x + 0.02), h + ny * lift * thick, x + nx * lift * thick], 1))
                c.sheet(np.stack(grid), m, (0, 1, 0.6))
            x, h = slope.at(slope.length)
            c.sheet(np.array([[(-x, h, x), (x, h, x)], [(-w / 2 + 0.3, y, w / 2 - 0.3), (w / 2 - 0.3, y, w / 2 - 0.3)]]), PLUM, (0, -1, 0))
            v = np.linspace(0, slope.length + 0.3, 8)
            x, h = slope.at(np.minimum(v, slope.length))
            c.rail(np.stack([x + 0.03, h + 0.16, x + 0.03], 1), 0.42, 0.42, trim, (0.6, 1, 0.6), 0.14)
            c.rail([(-x[-1], h[-1], x[-1] + 0.05), (x[-1], h[-1], x[-1] + 0.05)], 0.34, 0.4, trim, (0, 0, 1), 0.1)
    finial(c, (0, y + rise - 0.2, z), 1.0)


def clock_hands(hub):
    for name, reach, wide, z in (('ponteiro_hora', 1.45, 0.34, 0.06), ('ponteiro_minuto', 2.2, 0.24, 0.16)):
        c = Clay(3)
        c.rail([(0, -0.5, z), (0, 0.1, z), (0, reach * 0.62, z), (0, reach * 0.74, z), (0, reach, z)], [wide * 1.1, wide, wide * 0.8, wide * 2.0, 0.05], 0.09, INK, (0, 0, 1), 0.02)
        c.disc(0.32, (0, 0, z + 0.07), GOLD, 12)
        hub.proto(name, c, shadow=False)


def barn(s, w=15.0, d=13.0, h=6.0, rise=7.0, wall=BARN, roof=GRAPE, trim=IVORY, post=IVORY, leaf=CHALK, sign_=None):
    c = s.c
    s.pivot = -d / 2
    plinth(c, w, d, 0.7)
    body(c, w, d, 0.3, h + 0.2, wall)
    belt(c, w, d, h - 0.35, post, 0.5)
    slope = Slope([(0.05, h + rise), (w * 0.28, h + rise * 0.74), (w * 0.46, h + rise * 0.12), (w / 2 + 0.9, h - 0.9)])
    a, b = -d - 0.8, 1.2
    drop = sagging(a, b, 0.6, 0.3)
    tiles(c, slope, a, b, roof, 5, drop, 0.32)
    soffit(c, slope, a, b, drop, PLUM, 1.8)
    for z in (a, b):
        rake(c, slope, z, drop, trim)
    ridge(c, slope, a, b, drop, trim)
    gable(c, slope, h - 0.2, 0.0, wall, drop, w / 2 - 0.02, 1)
    gable(c, slope, h - 0.2, -d, wall, drop, w / 2 - 0.02, -1)
    gw, gh = 6.4, 5.0
    c.face([(-gw / 2, 0.06, 0.09), (gw / 2, 0.06, 0.09), (gw / 2, gh, 0.09), (-gw / 2, gh, 0.09)], INK, (0, 0, 1))
    c.face([(-gw / 2 + 0.3, 0.1, 0.13), (gw / 2 - 0.3, 0.1, 0.13), (gw / 2 - 0.3, gh - 1.4, 0.13), (-gw / 2 + 0.3, gh - 1.4, 0.13)], GLOW, (0, 0, 1))
    frame_of(c, np.array([(-gw / 2, 0), (-gw / 2, gh), (gw / 2, gh), (gw / 2, 0)], float), trim, 0.55, 0.55)
    for sx in (-1, 1):
        with c.at(sx * (gw / 2 + 0.2), 0, 0.5, yaw=-sx * 0.5):
            puff(c, (gw / 2, gh - 0.1, 0.32), (sx * gw / 4, 0.06, 0), leaf, 0.12, foot=True, seg=1)
            for p, q in (((0.12, 0.2), (gw / 2 - 0.12, gh - 0.4)), ((gw / 2 - 0.12, 0.2), (0.12, gh - 0.4))):
                plank(c, (sx * p[0], p[1], 0.2), (sx * q[0], q[1], 0.2), 0.42, 0.18, wall, step=9)
    for q in range(4):
        plank(c, (-gw / 2 + 0.5, 0.9 + q * 0.78, 0.2), (gw / 2 - 0.5, 0.9 + q * 0.78, 0.2), 0.16, 0.12, INK, step=9)
    window(c, 0, h + 1.2, 2.6, 2.4, trim, 'round')
    s.pool(0, 3.4, 1500, 4.0, 140)
    s.lamp((0, h + 2.4, 1.6), 240)
    s.solid((w, h + 3, d), (0, 0, -d / 2))


def observatory(s, r=6.0, h=9.0, wall=MILK, roof=SKY, trim=IVORY):
    c = s.c
    s.pivot = -r
    n = 24
    with c.at(0, 0, -r):
        c.lathe([(r * 1.12, 0.2), (r * 1.02, h * 0.3), (r, h * 0.7), (r * 1.06, h)], wall, n)
        c.lathe([(r * 1.26, 0.0), (r * 1.26, 0.6), (r * 1.18, 0.9), (r * 1.04, 1.0)], LILAC, n)
        torus(c, (0, h, 0), r * 1.1, 0.5, CORN, n, 7, (0, 1, 0))
        t = np.linspace(0, math.pi / 2, 7)
        c.lathe(np.stack([np.cos(t) * r * 1.04 + 1e-3, h + 0.2 + np.sin(t) * r * 0.98], 1), roof, n)
        for q in range(6):
            with c.at(yaw=q * TAU / 6 + 0.52):
                path = np.stack([np.zeros(6), h + 0.25 + np.sin(t[:-1]) * r, np.cos(t[:-1]) * r * 1.05], 1)
                c.rail(path, 0.32, 0.3, trim, unit(path * (1, 1, 1) - (0, h, 0)), 0.09)
        with c.at(0, h + 2.7, 0.4, pitch=-0.6):
            c.tube([(0, 0, 1.0), (0, 0, r + 1.2), (0, 0, r + 1.25), (0, 0, r + 3.4)], [1.1, 1.1, 1.35, 1.5], IVORY, 14)
            c.tube([(0, 0, r + 3.3), (0, 0, r + 3.9)], 1.75, RED, 14)
            c.disc(1.35, (0, 0, r + 3.93), GLOW, 14)
            c.tube([(0, 0, r + 0.6), (0, 0, r + 1.2)], 1.5, RED, 14)
    for a in (-0.85, 0.85):
        with c.at(0, 0, -r, yaw=a):
            window(c, 0, 3.0, 2.2, 3.0, trim, z=r * 1.01, sill=PLUM)
        s.lamp((math.sin(a) * (r + 1.7), 3.6, math.cos(a) * (r + 1.7) - r), 300)
    entrance(s, 0, 2.9, 4.0, z=0.1, leaf=BLUE, trim=trim)
    s.drum(r * 1.1, h + 3, (0, 0, -r))


def mushroom(s, r=3.2, h=5.0, cap=6.2, tall=4.6, wall=MILK, roof=RED, leaf=GREEN, z=None, x=0.0, lean=0.0, dots=9):
    c = s.c
    z = -r if z is None else z
    n = 20
    path = smooth_path([(r * 1.12, 0.0), (r * 1.0, h * 0.35), (r * 0.82, h * 0.75), (r * 0.8, h + 0.4)], 3)
    with c.at(x, 0, z, roll=lean):
        c.lathe(path, wall, n)
        c.lathe([(r * 0.8, h - 0.1), (cap * 0.72, h + 0.15), (cap * 0.98, h + 0.45)], CREAM, n)
        t = np.linspace(-0.12, math.pi / 2, 9)
        c.lathe(np.stack([np.cos(t) * cap + 1e-3, h + 0.75 + np.sin(t) * tall], 1), roof, n)
        for q in range(dots):
            a, b = q * 2.4, (0.28, 0.62, 0.98)[q % 3]
            size = cap * (0.19 if b < 0.9 else 0.15) * c.rng.uniform(0.85, 1.2)
            y = h + 0.75 + math.sin(b) * tall
            k = math.cos(b) * cap
            out = unit(np.array([math.sin(a) * math.cos(b) / cap, math.sin(b) / tall, math.cos(a) * math.cos(b) / cap]))
            at = np.array([math.sin(a) * k, y, math.cos(a) * k])
            c.disc(size, at + out * 0.1, SNOW, 12, out)
            torus(c, at + out * 0.02, size, 0.1, SNOW, 12, 5, out)
        door(c, 0, 1.9, 2.7, leaf, IVORY, r * 1.02, thick=0.36)
        for a in (-0.95, 0.95):
            with c.at(yaw=a):
                window(c, 0, 1.9, 1.15, 1.15, IVORY, 'round', r * 0.93, 0.26, 0.32)
        s_top = (0, h + 2.4, r * 1.1)
    s.lamp((x, h - 1.0, z + r + 1.7), 520)
    s.drum(r * 1.0, h, (x, 0, z))
    return s_top


def rocket(s, r=3.4, h=21.0, skin=IVORY, second=RED, glass=GLOW):
    c = s.c
    s.pivot = -r - 2.0
    z = -r - 2.4
    n = 20
    base = 3.2
    path = smooth_path([(r * 0.62, base), (r * 0.95, base + 2.4), (r * 1.08, base + 6.5), (r * 0.98, base + 11.0), (r * 0.62, base + 14.6), (0.05, base + 18.2)], 4)
    cut = [int(np.searchsorted(path[:, 1], base + v)) for v in (1.8, 11.4)]
    with c.at(0, 0, z):
        c.lathe(path[:cut[0] + 1], second, n)
        c.lathe(path[cut[0]:cut[1] + 1], skin, n)
        c.lathe(path[cut[1]:], second, n)
        for y in (path[cut[0], 1], path[cut[1], 1]):
            torus(c, (0, y, 0), float(np.interp(y, path[:, 1], path[:, 0])) + 0.02, 0.24, CORN, n, 6, (0, 1, 0))
        c.lathe([(r * 0.62, base + 0.1), (r * 0.86, base - 0.9), (r * 0.8, base - 0.95), (r * 0.5, base)], IRON, n)
        c.disc(r * 0.7, (0, base - 0.7, 0), GLOW, n, (0, -1, 0))
        for q in range(3):
            with c.at(yaw=q * TAU / 3 + math.pi / 3):
                fin = np.array([(0, base + 7.0, r * 0.98), (0, base + 5.2, r * 1.5), (0, base + 2.4, r * 2.0), (0, base - 1.4, r * 2.35), (0, base - 3.1, r * 2.3)])
                c.rail(fin, 0.62, np.array([0.7, 1.7, 2.3, 1.9, 1.1]), second, (0, 0, 1), 0.24)
                puff(c, (1.5, 0.5, 2.0), (0, 0, r * 2.28), IRON, 0.2)
        for y, size in ((base + 9.4, 2.5), (base + 5.6, 1.7)):
            k = float(np.interp(y, path[:, 1], path[:, 0]))
            window(c, 0, y - size / 2, size, size, CORN, 'round', k - 0.1, 0.42, 0.5, (0, 0), glass=glass)
        door(c, 0, 1.9, 2.7, SNOW, CORN, r * 1.02, base + 0.6, step=None, thick=0.34)
    with c.at(0, 0, z + r * 1.0):
        for k in range(7):
            puff(c, (2.3, 0.26, 0.7), (0, 0.42 + k * 0.5, 2.9 - k * 0.42), HONEY, 0.1, seg=1, foot=True, n=1)
        for sx in (-1, 1):
            plank(c, (sx * 1.2, 0.1, 3.2), (sx * 1.2, 3.8, 0.2), 0.22, 0.34, PLUM, (1, 0, 0), step=9)
    for sx in (-1, 1):
        x = sx * 6.4
        plank(c, (x, 0, z - 1.2), (x * 0.86, 13.5, z - 1.2), 0.7, 0.7, BARN, grow=0.7)
        for q in range(6):
            y = 1.6 + q * 2.1
            k = lerp(1, 0.86, y / 13.5)
            plank(c, (x * k - sx * 0.1, y, z - 1.2), (x * k - sx * 2.2, y + 0.4, z - 0.6), 0.26, 0.26, CHALK, step=9)
        bead(c, (x * 0.86, 13.9, z - 1.2), 0.5, GLOW, 10, 6)
        s.solid((0.9, 10, 0.9), (x, 0, z - 1.2))
    s.point('smoke', (0, 1.2, z), size=1.1)
    s.lamp((0, 9.5, z + r + 2.4), 700)
    s.lamp((0, 1.0, z + 1.5), 900)
    s.pool(0, 1.6, 700, 4.2)
    s.drum(r * 1.05, h, (0, 0, z))
    s.solid((2.6, 2.2, 3.0), (0, 0, z + r + 1.7), surface='wood')
