from mistico_signs import *


def lamp_by(s, x, y, z, power=55.0, reach=0.55):
    s.c.tube(smooth_path([(x, y - 0.25, z - 0.05), (x, y + 0.12, z + reach * 0.55), (x, y + 0.02, z + reach)], 3), 0.045, IRONS, 5)
    lantern_(s.c, (x, y - 0.42, z + reach), 0.2)
    s.lamp((x, y - 0.55, z + reach + 0.55), power, AMBERLIGHT, 0.25)


def footing(s, w, d, h=9.0, z=0.0):
    s.solid((w, h + 1.0, d), (0, -1.0, z))
    s.clear(max(w, d) * 0.5 + 3.4)
    s.mown(w / 2 + 0.3, d / 2 + 0.5)


def hat_house(v):
    s = lot(v, 'chapeus', 37.0, -9.6, 1101, crook(13.0, 3.7, 0.1, (0.35, 0.25), 0.05), 4.1)
    c = s.c
    w, d, top = 7.6, 7.2, 3.6
    base = Storey(-0.9, 0.55, w + 0.5, d + 0.5, ROCKS)
    wall = Storey(0.5, top, w, d, ROSE)
    shell(c, [wall])
    doorway = (wall.share(-1.55), 0.045)
    boulders(c, base, 1.45, ROCKS, 1.25, 0.2, (base.share(-1.55), 0.035))
    timbered(c, wall, 11, TIMBER, 0.28, True, ((wall.share(-1.55), 0.055), (wall.share(1.7), 0.075), (0.25, 0.05), (0.75, 0.05)), phase=0.5)
    z = entry(c, wall, -1.55, 0.35, 1.5, 2.45, 'planks_green')
    stoop(c, -1.55, z, 1.5, 0.35)
    pane(c, 1.7, 0.95, 2.35, 2.05, wall.front(1.7), 'arch', GLOW, TIMBER, (2, 1), 0.26, 0.32)
    for q in (1, 3):
        with c.at(yaw=q * math.pi / 2):
            pane(c, 0, 1.15, 1.35, 1.35, wall.front(0, q) + 0.02, 'round', GLOW, TIMBER, (1, 1), 0.24, 0.3)
    hats_pile(c, 1.15, 1.02, z + 0.12, (TEAL, AMBER), 0.4, 2)
    hats_pile(c, 2.25, 1.02, z + 0.12, ('cloth_red', MOSS), 0.36, 5)
    hat = Hat(w, d, top - 0.05, 9.2, (3.1, 1.5), 1.75, 0.34, wave=0.34, spin=0.8)
    hat.felt(c, PLUM, 34, 20, 0.055, 1.4)
    hat.under(c, INKWOOD, 34)
    hat.edge(c, AMBER, 0.12, 40)
    hat.band(c, 0.1, 0.235, AMBER, 0.12, 36)
    p, q = hat.skin(0.12, 0.0, 0.16), hat.skin(0.22, 0.0, 0.16)
    lean = math.atan2(float(p[2] - q[2]), float(q[1] - p[1]))
    m = (p + q) / 2
    buckle(c, (float(m[0]), float(m[1]), float(m[2]) + 0.1), 2.5, 1.75, BRASS, None, 0.34, 0.34, 0.0, -lean)
    with c.at(float(m[0]), float(m[1]), float(m[2]) + 0.06, 0.0, -lean):
        pane(c, 0, -0.72, 1.7, 1.42, 0.0, 'flat', GLOW, TIMBER, (2, 1), 0.12, 0.16, sill=False)
    peep(c, hat, 0.36, 0.09, 0.95, AMBER, GLOW, 'arch', 0.62)
    peep(c, hat, 0.3, 0.76, 0.95, AMBER, GLOW, 'arch', 0.62)
    peep(c, hat, 0.3, 0.27, 0.95, AMBER, GLOW, 'arch', 0.62)
    hat.tassel(c, 'star', 0.62, 0.9)
    hat.stars(c, 11, 0.42, STARRY, 0.27, 0.8, 5)
    tip = question(c, (-2.5, top + 1.5, -1.9), 3.7, 1.25, 0.44, 'brick_red', TEAL, 0.3)
    s.point('smoke', tip, size=0.9)
    brim = [hat.skin(0.0, u, 0.0) for u in (-0.055, 0.0, 0.055)]
    high = min(float(q[1]) for q in brim) - 0.62
    reach = max(float(q[2]) for q in brim) - 0.1
    for q in (brim[0], brim[2]):
        x, y, z_ = s.straight(*(float(t) for t in q))
        s.k.tube([(x, y + 0.05, reach), (x, y - 0.42, reach)], 0.05, BRASS, 5)
    plaque(s, 'BOTTOMLESS HATS||CHAPÉUS SEM FUNDO', 0.0, high, reach, 5.0, 0.8, INKWOOD, BRASS, size=0.48)
    lamp_by(s, -2.75, 2.9, wall.front(-2.75))
    lamp_by(s, 3.3, 2.9, wall.front(3.3) - 0.1, 45)
    hats_pile(c, -3.35, 0.0, z + 1.0, ('cloth_blue', 'cloth_red', AMBER, TEAL), 0.8, 9)
    s.point('perch', (2.3, 4.0, 4.6), kind='owl')
    s.point('letterbox', (-1.55, 0.05, z + 2.0))
    footing(s, w + 0.2, d + 0.2, 8)
    return s


def shop(v, name, at_s, off, seed, tone, roof_m, door_m, door_x, window_x, flop, high=7.2, w=7.8, d=7.2, lean=(0, 0), twist=0.0, tassel='ball', patch=AMBER, spare=None, bay_x=None, chim=(2.3, -1.6), pot=AMBER, belly=0.09, stretch=1.0, round_up=False):
    s = lot(v, name, at_s, off, seed, crook(13.5, 5.9 * stretch, belly, lean, twist), 4.1)
    c = s.c
    low, mid, top = 0.5, 3.35, 6.1 * stretch
    base = Storey(-0.9, 0.55, w + 0.45, d + 0.45, ROCKS)
    ground = Storey(low, mid, w, d, tone)
    upper = Storey(mid, top, w + 0.85, d + 0.85, tone)
    shell(c, [ground, upper])
    boulders(c, base, 1.45, ROCKS, 1.25, 0.2, (base.share(door_x), 0.035))
    gaps = ((ground.share(door_x), 0.055), (ground.share(window_x), 0.085), (0.25, 0.05), (0.75, 0.05))
    timbered(c, ground, 10, TIMBER, 0.27, True, gaps, phase=0.35, ends=(True, False))
    ups = [-2.35, 2.35] if bay_x is not None else [-2.5, 0.0, 2.5]
    timbered(c, upper, 14, TIMBER, 0.26, True, tuple((upper.share(x), 0.04) for x in ups) + (((upper.share(bay_x), 0.06),) if bay_x is not None else ()) + ((0.25, 0.045), (0.75, 0.045), (0.5, 0.045)), phase=0.5)
    corbels(c, upper, 16, 0.55, 0.42, TIMBER, ((upper.share(door_x), 0.03),))
    z = entry(c, ground, door_x, 0.35, 1.45, 2.4, door_m)
    stoop(c, door_x, z, 1.45, 0.35)
    pane(c, window_x, 0.95, 2.6, 1.95, ground.front(window_x), 'arch', GLOW, TIMBER, (3, 1), 0.24, 0.32)
    for x in ups:
        pane(c, x, mid + 0.75, 1.05, 1.35, upper.front(x) + 0.02, 'round' if round_up else 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26, None, None)
    if bay_x is not None:
        bay(c, bay_x, mid + 0.62, upper.front(bay_x) - 0.12, 2.1, 1.5, TIMBER, roof_m, GLOW, 5, 1.0, 1.05)
    for q in (1, 3):
        with c.at(yaw=q * math.pi / 2):
            pane(c, 0.3, 1.2, 1.1, 1.3, ground.front(0.3, q) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
            pane(c, -0.4, mid + 0.8, 1.1, 1.3, upper.front(-0.4, q) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
    with c.at(yaw=math.pi):
        pane(c, 0, mid + 0.8, 1.1, 1.3, upper.front(0) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
    hat = Hat(w + 0.85, d + 0.85, top - 0.05, high, flop, 0.95, 0.3, wave=0.2, spin=seed)
    hat.scales(c, roof_m, 10, 1.0, patch, 0.06, 0.15, 0.0, spare, 4)
    hat.under(c, INKWOOD, 32)
    hat.tassel(c, tassel, 0.46, 0.7)
    peep(c, hat, 0.2, 0.02, 1.0, roof_m, GLOW, 'arch', 0.7)
    tip = question(c, (chim[0], top + 0.9, chim[1]), 3.4, 1.1 if chim[0] > 0 else -1.1, 0.4, 'brick_red', pot, 0.2)
    s.point('smoke', tip, size=0.8)
    lamp_by(s, door_x + (1.35 if door_x < 0 else -1.35), 2.75, ground.front(door_x))
    s.ground_, s.upper_, s.hat, s.top, s.door_z = ground, upper, hat, top, z
    s.point('letterbox', (door_x, 0.05, z + 2.0))
    footing(s, w + 0.5, d + 0.5, 9)
    return s


def hung(s, proto, x, y, z, reach=1.9, angle=0.16, period=3.4):
    arm(s.c, x, y, z, reach + 1.4)
    s.mover(f'{s.name}:{proto}', [proto], 'swing', (x, y - 0.06, z + reach), 0.0, axis='z', angle=angle, period=period)


def wands(v):
    s = shop(v, 'varinhas', 66.0, -9.9, 1201, MINT, TEAL, 'planks_red', -2.3, 1.35, (-3.0, 1.3), 7.8, lean=(-0.35, 0.3), twist=-0.06, tassel='star', spare=INDIGO, bay_x=0.0, chim=(2.5, -1.7), pot=AMBER)
    plaque(s, 'CROOKED WANDS||VARINHAS TORTAS', 0.55, 3.55, s.upper_.front(0) + 0.18, 4.9, 0.78, INKWOOD, BRASS, size=0.46)
    hung(s, 'placa_varinha', 3.6, 6.2, s.upper_.front(3.6) - 0.1, 2.1)
    c = s.c
    for q in range(7):
        x = 0.35 + q * 0.33
        c.tube(smooth_path([(x, 1.0, s.ground_.front(1.3) + 0.16), (x + 0.05 * (-1) ** q, 1.35, s.ground_.front(1.3) + 0.15), (x + 0.02, 1.62 + 0.12 * (q % 3), s.ground_.front(1.3) + 0.14)], 2), 0.04, (TIMBER, PALEWOOD, 'planks_red')[q % 3], 5)
        ball_(c, (x + 0.02, 1.68 + 0.12 * (q % 3), s.ground_.front(1.3) + 0.14), 0.07, (STARRY, MINTY, PINKY)[q % 3], 7, 4)
    s.done()
    return s


def brooms(v):
    s = shop(v, 'vassouraria', 82.5, -9.9, 1301, SKY, MOSS, 'planks_yellow', 2.3, -1.35, (3.0, 1.0), 7.0, lean=(0.4, 0.25), twist=0.07, tassel='bell', spare=TEAL, chim=(-2.4, -1.8), pot='cloth_red', round_up=True)
    plaque(s, 'BROOM WORKS||VASSOURARIA', -0.6, 3.55, s.upper_.front(0) + 0.18, 4.4, 0.78, INKWOOD, BRASS, size=0.5)
    hung(s, 'placa_vassoura', -3.6, 6.2, s.upper_.front(3.6) - 0.1, 2.0, 0.18, 3.1)
    for q, x in enumerate((-3.75, -3.35, 3.55)):
        z = s.ground_.front(x) + 0.32
        with s.c.at(x, 1.75, z, yaw=0.3 * (q - 1), pitch=-math.pi / 2 + 0.1):
            broom_shape(s.c, 3.0, (TIMBER, 'planks_red', INKWOOD)[q], 'thatch', ('cloth_red', 'cloth_blue', 'cloth_green')[q])
    s.done()
    return s


def thin(v):
    s = lot(v, 'magrela', 74.2, -9.1, 1401, crook(17.0, 11.0, 0.0, (0.2, 0.9), 0.05, 2.0, ((0, 3.0, 6.4, 8.2, 10.2, 12.0, 20.0), (1.0, 0.94, 0.92, 1.22, 1.42, 1.3, 1.25))), 4.1)
    c = s.c
    w, d = 2.7, 6.8
    base = Storey(-0.9, 0.55, w + 0.35, d + 0.35, ROCKS)
    floors = [Storey(0.5, 3.3, w, d, BUTTER), Storey(3.3, 6.0, w, d, BUTTER), Storey(6.0, 8.6, w, d, BUTTER), Storey(8.6, 11.0, w, d, BUTTER)]
    shell(c, floors, 1.0, 1.0)
    boulders(c, base, 1.45, ROCKS, 1.0, 0.16, (base.share(0), 0.05))
    for q, f in enumerate(floors):
        hoop(c, f, f.y0 + 0.1, 0.3, 0.24, TIMBER)
        for u in (0.115, 0.885, 0.385, 0.615):
            stud_(c, f, u, f.y0, f.y1, 0.24, 0.2, TIMBER)
    hoop(c, floors[-1], 10.9, 0.3, 0.26, TIMBER)
    z = entry(c, floors[0], 0, 0.35, 1.05, 2.3, 'planks_blue', frame_=0.24)
    stoop(c, 0, z, 1.05, 0.35)
    pane(c, 0, 3.95, 0.95, 1.4, floors[1].front(0) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.18, 0.26, 'planks_red')
    pane(c, 0, 6.55, 0.95, 1.3, floors[2].front(0) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.18, 0.26)
    balcony(c, 0, 6.4, 1.7, 0.85, floors[2].front(0), TIMBER, 4, 2, 0.75, False, False)
    for x in (-0.62, 0.62):
        pane(c, x, 9.25, 0.82, 0.82, floors[3].front(x) + 0.05, 'round', GLOW, TIMBER, (1, 1), 0.17, 0.26)
    c.tube([(0, 9.35, floors[3].front(0)), (0, 9.2, floors[3].front(0) + 0.5), (0, 8.95, floors[3].front(0) + 0.42)], [0.1, 0.2, 0.16], 'cloth_red', 7, caps=(True, True))
    for q in (1, 3):
        with c.at(yaw=q * math.pi / 2):
            for x in (-1.9, 0.3):
                pane(c, x, 9.2, 0.85, 1.2, floors[3].front(x, q) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.17, 0.24)
    hat = Hat(w, d, 10.95, 6.4, (-1.2, 3.4), 0.75, 0.42, wave=0.12, spin=2.0)
    hat.scales(c, INDIGO, 9, 0.8, AMBER, 0.05, 0.12, 0.0, PLUM, 3)
    hat.under(c, INKWOOD, 28)
    hat.tassel(c, 'moon', 0.55, 0.8)
    tip = question(c, (0.35, 11.6, -2.3), 2.9, 0.8, 0.27, 'brick_red', TEAL, 0.0)
    s.point('smoke', tip, size=0.6)
    lamp_by(s, 0.95, 2.95, floors[0].front(0.95) - 0.05, 40, 0.5)
    s.solid((w, 12, d), (0, -1.0, 0))
    s.clear(6)
    s.mown(w / 2 + 0.6, d / 2 + 0.4)
    s.done()
    return s


def upside(v):
    high = 11.0
    s = lot(v, 'avesso', 51.0, -11.6, 1501, crook(14.0, 7.0, 0.0, (0.7, 0.3), 0.0, 1.4), 3.0, slide=1.0)
    c = s.c
    w, d = 6.6, 6.2
    with c.at(0, high, 0, roll=math.pi):
        ground = Storey(0.0, 2.95, w, d, LILAC)
        upper = Storey(2.95, 5.5, w + 0.7, d + 0.7, LILAC)
        shell(c, [ground, upper])
        timbered(c, ground, 10, TIMBER, 0.26, True, ((ground.share(-1.5), 0.055), (ground.share(1.5), 0.07), (0.25, 0.05), (0.75, 0.05)), phase=0.35, ends=(True, False))
        timbered(c, upper, 12, TIMBER, 0.25, True, ((upper.share(-1.7), 0.045), (upper.share(1.7), 0.045), (0.25, 0.045), (0.75, 0.045)), phase=0.5)
        corbels(c, upper, 14, 0.5, 0.35, TIMBER)
        z = entry(c, ground, -1.5, 0.12, 1.4, 2.3, 'planks_red')
        slab(c, (2.0, 0.16, 1.1), (-1.5, 0.0, z + 0.45), BLOCKS, skip=())
        pane(c, 1.5, 0.75, 1.9, 1.7, ground.front(1.5), 'arch', GLOW, TIMBER, (2, 1), 0.22, 0.3)
        for x in (-1.7, 1.7):
            pane(c, x, 3.55, 1.05, 1.3, upper.front(x) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
        for q in (1, 2, 3):
            with c.at(yaw=q * math.pi / 2):
                pane(c, 0, 0.95, 1.1, 1.3, ground.front(0, q) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
                pane(c, 0, 3.6, 1.1, 1.3, upper.front(0, q) + 0.02, 'round', GLOW, TIMBER, (1, 1), 0.2, 0.26)
        hat = Hat(w + 0.7, d + 0.7, 5.45, 5.6, (1.9, 0.9), 0.95, 0.0, wave=0.18, spin=1.1, peak=0.985)
        hat.scales(c, 'roof_clay', 9, 0.95, AMBER, 0.07, 0.15)
        hat.under(c, INKWOOD, 30)
        peep(c, hat, 0.24, 0.98, 1.0, 'roof_clay', GLOW, 'arch', 0.7)
        tip = question(c, (-2.35, 6.2, -1.2), 3.0, 1.0, 0.38, 'brick_red', TEAL, 0.4)
        rim = 5.5
        a = np.linspace(0, TAU, 26, endpoint=False)
        wob = Wobble(5)
        k = 1 + 0.1 * wob(np.cos(a) * 3, np.sin(a) * 3)
        layer = lambda r, y, wild=1.0: np.stack([np.sin(a) * r * (1 + (k - 1) * wild), np.full(26, y) + 0.12 * wob(np.sin(a) * 4, y * 3) * wild, np.cos(a) * r * (1 + (k - 1) * wild)], 1)
        c.loft([layer(2.6, 0.02, 0.2), layer(4.6, 0.03, 0.6), layer(rim, -0.05), layer(rim + 0.12, -0.3)], LEAF, True, (False, False), facing=(0, 1, 0))
        c.loft([layer(rim + 0.1, -0.28), layer(rim * 0.9, -0.95), layer(rim * 0.66, -1.6, 1.6), layer(rim * 0.36, -2.15, 1.8), layer(0.4, -2.45)], EARTH, True, (False, True))
        rng = random.Random(12)
        for q in range(13):
            b, r = q * 2.4 + 0.4, rng.uniform(1.0, 4.4)
            x0, z0 = math.sin(b) * r, math.cos(b) * r
            y0 = -float(np.interp(r, [0.4, 2.0, 3.6, 5.0], [2.35, 2.05, 1.5, 0.8]))
            long = rng.uniform(0.9, 2.0)
            c.tube(smooth_path([(x0, y0 + 0.3, z0), (x0 * 1.06, y0 - long * 0.4, z0 * 1.06), (x0 * 1.02 + rng.uniform(-0.5, 0.5), y0 - long * 0.75, z0 + rng.uniform(-0.5, 0.5)), (x0 + rng.uniform(-0.8, 0.8), y0 - long, z0 + rng.uniform(-0.8, 0.8))], 3), [0.19, 0.17, 0.15, 0.13, 0.11, 0.1, 0.08, 0.06, 0.05, 0.03], PALEWOOD, 5)
        n = 20
        for q in range(n):
            b = q * TAU / n
            if abs((b + 0.3) % TAU - 0.02) < 0.32:
                continue
            x0, z0 = math.sin(b) * 5.0, math.cos(b) * 5.0
            c.box((0.42, 1.0, 0.1), (x0, 0.0, z0), CREAM, c=0.03, yaw=b)
            c.face([(x0 + math.cos(b) * t, 1.0 + h, z0 - math.sin(b) * t) for t, h in ((-0.21, 0), (0.21, 0), (0, 0.28))], CREAM, (math.sin(b), 0, math.cos(b)))
        ring = np.linspace(0.12, TAU - 0.62, 24)
        for y in (0.3, 0.72):
            c.rail(np.stack([np.sin(ring) * 4.92, np.full(24, y), np.cos(ring) * 4.92], 1), 0.12, 0.08, CREAM, np.stack([np.sin(ring), np.zeros(24), np.cos(ring)], 1), profile=FLAT)
        for x0, z0, r in ((4.0, 1.4, 0.95), (-3.9, 2.0, 0.8), (3.2, -3.0, 0.9), (-3.4, -2.8, 0.7)):
            c.tube([(x0, 0, z0), (x0, r * 1.7, z0)], 0.12, EARTH, 6)
            ball_(c, (x0, r * 2.2, z0), r, ('cloth_red', 'hedge', PLUM, 'hedge')[int(abs(x0 * 10)) % 4], 10, 7)
        c.tube([(-0.2, 0, 4.4), (-0.2, 1.05, 4.4)], 0.07, TIMBER, 5)
        c.box((0.42, 0.34, 0.6), (-0.2, 1.05, 4.4), 'cloth_red', c=0.06)
    m_ = frame(0, high, 0, 0, 0, math.pi)
    mouth = np.array(tip) @ m_[:3, :3].T + m_[:3, 3]
    s.point('smoke', tuple(float(q) for q in mouth), size=1.0)
    door_x, foot = 1.5, high - 0.12 - 2.3
    for sx in (-0.42, 0.42):
        c.tube([(door_x + sx, 0.0, 5.7), (door_x + sx * 0.9, foot + 1.2, ground.front(1.5) + 0.3)], 0.085, PALEWOOD, 6)
    for q in range(17):
        k = (q + 0.6) / 17.5
        y, z1 = lerp(0.0, foot + 1.2, k), lerp(5.7, ground.front(1.5) + 0.3, k)
        c.tube([(door_x - 0.44, y, z1), (door_x + 0.44, y, z1)], 0.055, PALEWOOD, 5)
    for b, lean_ in ((0.9, 0.0), (2.6, 0.2), (4.3, -0.1)):
        x0, z0 = math.sin(b), math.cos(b)
        c.tube(smooth_path([(x0 * 5.0, -0.2, z0 * 5.0), (x0 * 4.5 + lean_, 2.6, z0 * 4.5), (x0 * 3.85, 5.35, z0 * 3.6)], 3), [0.22, 0.21, 0.2, 0.19, 0.18, 0.17, 0.17], TIMBER, 7)
        c.tube([(x0 * 3.85 - z0 * 0.7, 5.42, z0 * 3.6 + x0 * 0.7), (x0 * 3.85 + z0 * 0.7, 5.42, z0 * 3.6 - x0 * 0.7)], 0.16, TIMBER, 6)
        s.drum(0.4, 2.6, (x0 * 4.85, 0, z0 * 4.85), 'wood')
    for q in range(6):
        b = q * TAU / 6 + 0.3
        with c.at(math.sin(b) * 1.5 + 1.0, 0, math.cos(b) * 1.35, yaw=b):
            c.box((0.95, 0.42, 0.7), (0, -0.12, 0), ROCKS, c=0.12)
    s.drum(2.3, 3.2, (-0.3, 0, 0), 'stone')
    s.solid((w, 7.0, d), (0, 4.4, 0))
    s.lamp((-1.6, 3.2, 4.6), 52, AMBERLIGHT, 0.5)
    s.lamp((3.2, 1.6, 4.2), 34, AMBERLIGHT, 0.4)
    s.point('perch', (0, high + 2.45, 0), kind='owl')
    s.clear(9)
    s.mown(3.0, 3.0)
    s.done()
    board = Lot(v, 'aviso_avesso', tuple(float(q) for q in ROW.side(46.0, -5.6)), facing_to(*ROW.side(46.0, -5.6), *ROW.at(38.0)), 1555)
    for sx in (-1.35, 1.35):
        board.c.tube([(sx, -0.3, 0), (sx * 1.05, 1.9, 0)], 0.09, TIMBER, 6)
    plaque(board, 'THIS HOUSE IS FINE.\nIT IS YOU WHO IS UPSIDE DOWN.||ESTA CASA ESTÁ CERTA.\nQUEM ESTÁ AO CONTRÁRIO É VOCÊ.', 0, 1.55, 0.14, 3.3, 1.0, 'planks_yellow', TIMBER, '#2b1c4a', 0.3)
    board.drum(0.3, 1.6, (-1.35, 0, 0), 'wood')
    board.drum(0.3, 1.6, (1.35, 0, 0), 'wood')
    board.done()
    return s


def floating(v):
    c = Clay(1601)
    w, d = 5.2, 4.8
    flex = crook(9.0, 3.2, 0.12, (0.3, 0.2), 0.06)
    wall = Storey(0.0, 3.2, w, d, BUTTER)
    shell(c, [wall])
    timbered(c, wall, 9, TIMBER, 0.24, True, ((wall.share(-1.05), 0.07), (wall.share(1.2), 0.06), (0.25, 0.06), (0.75, 0.06), (0.5, 0.05)), phase=0.5)
    z = entry(c, wall, -1.05, 0.1, 1.3, 2.25, 'planks_blue')
    pane(c, 1.2, 0.95, 1.15, 1.35, wall.front(1.2), 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.28, 'planks_red')
    for q in (1, 2, 3):
        with c.at(yaw=q * math.pi / 2):
            pane(c, 0, 0.95, 1.2, 1.35, wall.front(0, q) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.28)
    hat = Hat(w, d, 3.15, 6.0, (2.2, 1.0), 0.95, 0.32, wave=0.2, spin=0.3)
    hat.scales(c, 'cloth_red', 9, 0.9, AMBER, 0.06, 0.14, 0.0, 'roof_clay', 3)
    hat.under(c, INKWOOD, 28)
    hat.tassel(c, 'bell', 0.44, 0.6)
    peep(c, hat, 0.22, 0.02, 0.9, 'cloth_red', GLOW, 'arch', 0.62)
    tip = question(c, (-1.4, 3.9, -1.1), 2.7, 0.85, 0.32, 'brick_red', TEAL, 0.2)
    rng = random.Random(4)
    wob = Wobble(9)
    a = np.linspace(0, TAU, 22, endpoint=False)
    ring = lambda r, y, k=1.0: np.stack([np.sin(a) * r * (1 + 0.12 * k * wob(np.cos(a) * 3, y * 2)), np.full(22, y) + 0.1 * k * wob(np.sin(a) * 4, y), np.cos(a) * r * 0.95 * (1 + 0.12 * k * wob(np.cos(a) * 3, y * 2))], 1)
    c.loft([ring(2.2, 0.06, 0), ring(3.25, 0.05, 0.4), ring(3.4, -0.2)], LEAF, True, (False, False), facing=(0, 1, 0))
    c.loft([ring(3.38, -0.18), ring(2.95, -0.75), ring(2.0, -1.45, 1.5), ring(1.0, -2.0, 1.6), ring(0.3, -2.3)], EARTH, True, (False, True))
    for q in range(9):
        b, r = q * 2.4, rng.uniform(0.5, 2.6)
        x0, z0, y0 = math.sin(b) * r, math.cos(b) * r, -float(np.interp(r, [0.3, 1.2, 2.2, 3.2], [2.1, 1.8, 1.2, 0.5]))
        long = rng.uniform(0.6, 1.5)
        c.tube(smooth_path([(x0, y0 + 0.25, z0), (x0 * 1.05, y0 - long * 0.5, z0 * 1.05), (x0 + rng.uniform(-0.6, 0.6), y0 - long, z0 + rng.uniform(-0.6, 0.6))], 3), [0.14, 0.13, 0.11, 0.09, 0.07, 0.05, 0.03], PALEWOOD, 5)
    for x0, m_, z0 in ((2.3, 'cloth_red', 2.2), (2.75, AMBER, 1.5), (-2.6, PINKY, 2.0), (-2.9, AMBER, 1.2), (2.9, PINKY, -0.6)):
        c.tube([(x0, 0, z0), (x0, 0.34, z0)], 0.03, LEAF, 4)
        ball_(c, (x0, 0.45, z0), 0.17, m_, 7, 4)
    lantern_(c, (-2.05, 2.05, z + 0.42), 0.2)
    c.tube([(-2.05, 2.5, z + 0.42), (-2.05, 2.62, z - 0.05)], 0.04, IRONS, 5)
    for sx in (-0.32, 0.32):
        c.tube([(-1.05 + sx, 0.08, z + 0.75), (-1.05 + sx, -2.6, z + 0.85)], 0.035, 'rope', 4)
    for q in range(6):
        c.tube([(-1.42, -0.25 - q * 0.42, z + 0.78), (-0.68, -0.25 - q * 0.42, z + 0.78)], 0.05, PALEWOOD, 5)
    c.warp(lambda p: np.where((np.asarray(p)[..., 1:2] > 0.0), flex(np.asarray(p)), p))
    link = 0.36
    n = 13
    for q in range(n):
        y = -2.25 - q * link * 1.3
        b = np.linspace(0, TAU, 9)
        side = (math.cos(q * math.pi / 2), math.sin(q * math.pi / 2))
        c.tube(np.stack([np.cos(b) * link * 0.52 * side[0], y + np.sin(b) * link * 0.86, np.cos(b) * link * 0.52 * side[1]], 1), 0.075, IRONS, 5, caps=(False, False))
    v.proto('casa_solta', c, reach=420, slice=0)
    x, z = ROW.side(73.0, 11.6)
    tx, tz = ROW.at(73.0)
    x, z = float(x), float(z)
    yaw = facing_to(x, z, tx, tz)
    y = v.terrain.height(x, z)
    s = Lot(v, 'buraco', (x, z), yaw, 1602, y=y)
    lift = 5.4
    s.mover('casa_solta', ['casa_solta'], 'bob', (0, lift, 0), 0.0, lift=0.42, roll=0.075, period=7.5, solid=[{'shape': 'box', 'at': (0, 3.0, 0), 'half': (2.7, 3.2, 2.5)}])
    s.point('smoke', (tip[0], tip[1] + lift, tip[2]), size=0.7)
    g = s.c
    r = 3.3
    rim = Storey(-0.6, 0.75, r * 2, r * 2, ROCKS, power=2.0)
    boulders(g, rim, 1.35, ROCKS, 1.2, 0.24)
    n = 24
    b = np.linspace(0, TAU, n + 1)
    rounds = lambda q, h: np.stack([np.sin(b) * q, np.full(n + 1, h), np.cos(b) * q], 1)
    g.sheet(np.stack([rounds(r + 0.12, 0.7), rounds(r + 0.05, 0.86), rounds(r - 0.38, 0.84), rounds(r - 0.45, 0.6)]), BLOCKS, (0, 1, 0))
    g.sheet(np.stack([rounds(r - 0.42, 0.75), rounds(r - 0.55, 0.12)]), INKWOOD, lambda q: -q[0, 0] + q[0].mean(0))
    g.face(rounds(r - 0.5, 0.13)[:-1], MIDNIGHT, (0, 1, 0))
    g.lathe_at((0, 0.1, 0), [(0.7, 0), (0.62, 0.22), (0.2, 0.3), (0.01, 0.3)], IRONS, 10)
    s.drum(r + 0.2, 1.6, (0, -0.7, 0))
    for q, (px, py, pz) in enumerate(((0.9, 0.0, r + 1.3), (0.9, 0.0, r + 0.75))):
        slab(g, (2.0 - 0.3 * q, 0.2 + 0.2 * q, 0.7), (px, 0.0, pz), BLOCKS, skip=())
    g.tube([(-2.4, 0, r + 1.0), (-2.45, 1.2, r + 1.0)], 0.07, TIMBER, 5)
    g.box((0.44, 0.36, 0.62), (-2.45, 1.2, r + 1.0), 'cloth_blue', c=0.06)
    s.lamp((0, 2.2, r + 1.2), 50, AMBERLIGHT, 0.4)
    s.lamp((0, 1.4, -r - 1.0), 30, AMBERLIGHT, 0.4)
    s.point('letterbox', (0.9, 0.05, r + 2.3))
    plaque(s, 'THE HOUSE WENT OUT.\nBACK SOON.||A CASA SAIU.\nVOLTA LOGO.', 2.9, 1.45, r + 0.9, 2.1, 0.9, 'planks_yellow', TIMBER, '#2b1c4a', 0.27)
    g.tube([(2.9, -0.2, r + 0.8), (2.9, 1.2, r + 0.8)], 0.08, TIMBER, 6)
    s.clear(8)
    s.mown(3.2, 3.2)
    s.done()
    return s


def west(v):
    hat_house(v).done()
    upside(v)
    wands(v)
    thin(v)
    brooms(v)
    floating(v)
