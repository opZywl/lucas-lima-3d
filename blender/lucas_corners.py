from lucas_projects import *

SOCIAL = [('github', 'github.svg', 'GitHub'), ('curriculo', 'resume.svg', 'Resume||Currículo'), ('gmail', 'mail.svg', 'Email||E-mail'), ('discord', 'discord.svg', 'Discord'), ('linkedin', 'linkedin.svg', 'LinkedIn')]


def totem(hub, q, x, z, data):
    id_, file, label = data
    yaw = 0.42 if z < 0 else math.pi - 0.42
    s = Site(hub, f'totem_{id_}', 0, 0, 80 + q, at=(x, z), yaw=yaw)
    c, objs = s.c, []
    for k, (w, h, y) in enumerate(((2.5, 0.34, -0.04), (2.0, 0.3, 0.28))):
        c.box((w, h, w * 0.82), (0, y, 0), STONE if k == 0 else BLACK, c=0.1)
    c.beam((0, 0.55, 0), (0, 4.05, 0), 1.42, 0.82, WOOD, c=0.16, step=1.4, taper=0.93)
    for y in (0.62, 1.32):
        band(c, 0, y, 0, 1.4, 0.82, 0.16)
    for sx in (-1, 1):
        c.rail([(sx * 0.86, 0.5, 0), (sx * 0.98, 1.4, 0), (sx * 0.8, 2.3, 0), (sx * 0.95, 3.2, 0), (sx * 1.35, 3.95, 0), (sx * 1.15, 4.6, 0), (sx * 0.8, 4.45, 0)], np.array([0.42, 0.36, 0.32, 0.36, 0.36, 0.3, 0.2]), np.array([0.6, 0.56, 0.52, 0.52, 0.5, 0.42, 0.3]), WOOD, (0, 0, 1), 0.08)
        for z_ in (-1, 1):
            led(c, [(sx * 0.6, 0.85, z_ * 0.43), (sx * 0.57, 1.9, z_ * 0.42)], 0.05, 0.04, (0, 0, z_))
    slope = swoop(1.15, 0.95, 1.3, 0.2, 5, 0.05)
    slope = Slope(slope.p + (0, 4.0))
    hip_roof(c, slope, 0, 0, row=0.45, wide=0.5, plain=())
    spike(c, (0, 4.8, 0), 0.9, 0.08, ball=0.13)
    for z_, turn_ in ((1, 0), (-1, math.pi)):
        with c.at(yaw=turn_):
            a = np.linspace(0, TAU, 25)
            ring = np.stack([np.cos(a), np.sin(a), np.zeros(25)], 1)
            c.disc(0.98, (0, 2.95, 0.46), 'matte_black', 24)
            c.rail(ring * 1.06 + (0, 2.95, 0.46), 0.2, 0.26, WOOD, (0, 0, 1), 0.04, caps=(False, False), skip=(0, 6, 7))
            led(c, ring * 0.93 + (0, 2.95, 0.5), 0.05, 0.05)
            icon(c, objs if z_ > 0 else [], file, 1.28, (0, 2.95, 0.53), LINE, 0.09)
    for o in objs:
        o.location, o.rotation_euler = P(*s.to(0, 0, 0)), (0, 0, s.yaw)
        hub.add(o, shadow=False)
        hub.count['totens'] = hub.count.get('totens', 0) + triangles([o])
    s.text(label, (0, 1.62, 0.43), size=0.34, width=1.3, glow=1)
    s.solid((2.3, 4, 1.7))
    hub.point('panel', s.to(0, 0, 3.2), s.yaw + math.pi, panel={'kind': 'social', 'id': id_}, radius=5)
    s.lamp((0, 2.95, 1.9), 170)
    for sx in (-1, 1):
        s.lamp((sx * 1.7, 0.15, 1.7), 700, (sx * 0.4, 3.0, 0), 70)


def cup_sign(hub):
    c = Clay(35)
    for sx in (-0.42, 0.42):
        c.tube([(sx, 0.12, 0), (sx, -0.3, 0)], 0.02, IRON, 4, caps=(False, False))
    a = np.linspace(0, TAU, 21)
    ring = np.stack([np.cos(a) * 0.72, -1.0 + np.sin(a) * 0.72, np.zeros(21)], 1)
    c.disc(0.7, (0, -1.0, 0.05), WOOD, 20)
    c.disc(0.7, (0, -1.0, -0.05), WOOD, 20, (0, 0, -1))
    c.rail(ring, 0.12, 0.2, WOOD, (0, 0, 1), 0.03, caps=(False, False))
    for z in (-1, 1):
        cup = np.array([(-0.3, -0.82), (0.3, -0.82), (0.26, -1.18), (0.16, -1.3), (-0.16, -1.3), (-0.26, -1.18)])
        c.face(np.c_[cup, np.full(6, z * 0.09)], LINE, (0, 0, z))
        h = arc2(0.32, -1.02, 0.14, 90, -90, 6)
        led(c, np.c_[h, np.full(6, z * 0.085)], 0.05, 0.04, (0, 0, z))
        for x in (-0.13, 0.05, 0.2):
            led(c, [(x, -0.74, z * 0.085), (x + 0.05, -0.64, z * 0.085), (x - 0.02, -0.53, z * 0.085)], 0.035, 0.04, (0, 0, z))
    hub.proto('placa_cafe', c, shadow=False, reach=160)


def laptop(c, at, yaw=0.0):
    with c.at(*at, yaw):
        c.box((0.36, 0.018, 0.25), (0, 0, 0), 'metal_brushed', c=0.004, along='x')
        c.slab((0.3, 0.002, 0.1), (0, 0.018, -0.03), 'matte_black', skip=('bottom',))
        with c.at(0, 0.018, -0.125, pitch=-0.3):
            c.slab((0.36, 0.24, 0.012), (0, 0, 0), 'metal_brushed')
            c.face([(-0.165, 0.015, 0.008), (0.165, 0.015, 0.008), (0.165, 0.225, 0.008), (-0.165, 0.225, 0.008)], 'screen', (0, 0, 1))


def cafe(hub, x=-43.0, z=47.0):
    s = Site(hub, 'cafe', 0, 0, 91, at=(x, z), yaw=heading(math.degrees(math.atan2(z, x))))
    c = s.c
    w, d, h = 6.4, 3.6, 3.3
    with c.at(0, 0, -5.4):
        masonry(c, -w / 2, w / 2, 0, 1.05, STONE, (0.95, 0.55), 0.12)
        c.box((w + 0.5, 0.14, 0.86), (0, 1.06, 0.16), PALE, c=0.04, along='x', step=1.6)
        for sx in (-1, 1):
            post(c, sx * (w / 2 - 0.1), 0, 0, h + 0.2, 0.42, step=1.7)
            with c.at(sx * w / 2, 0, -d / 2, yaw=sx * math.pi / 2):
                planks(c, -d / 2, d / 2, 0, h + 0.2, WOOD, (0.4, 0.6), 0.05, 1.7)
                window(c, 0, 1.3, 1.2, 1.3, 'arch', 'window_warm', 0.16, 0.2, (1, 1), z=0.05)
        with c.at(0, 0, -d + 0.1):
            planks(c, -w / 2, w / 2, 0, h + 0.2, WOOD, (0.4, 0.6), 0.04, 1.7)
            for y in (1.5, 2.15):
                c.box((w - 1.2, 0.07, 0.34), (0, y, 0.2), PALE, c=0.015, along='x')
                for q in range(11):
                    px = lerp(-w / 2 + 0.95, w / 2 - 0.95, q / 10)
                    r = c.rng.uniform(0.06, 0.1)
                    with c.at(px, y + 0.07, 0.2):
                        c.lathe([(r, 0), (r, c.rng.uniform(0.14, 0.3)), (r * 0.4, 0.34), (0.001, 0.34)], c.rng.choice(('matte_white', 'matte_black', 'metal_brushed')), 7)
        with c.at(-1.5, 1.2, 0.02):
            c.box((0.9, 0.62, 0.5), (0, 0, 0), 'metal_brushed', c=0.05)
            c.box((0.94, 0.09, 0.54), (0, 0.62, 0), 'matte_black', c=0.02)
            for px in (-0.22, 0.22):
                c.tube([(px, 0.32, 0.25), (px, 0.32, 0.42)], 0.035, 'matte_black', 6)
        for q in range(9):
            with c.at(0.2 + (q % 3) * 0.13, 1.2 + (q // 3) * 0.085, 0.1):
                c.lathe([(0.035, 0), (0.05, 0.08), (0.042, 0.08)], 'matte_white', 7)
        with c.at(1.9, 1.2, 0.05):
            c.slab((0.95, 0.42, 0.5), (0, 0, 0), 'glass_clear', skip=('bottom',))
            for q in range(4):
                with c.at(-0.3 + q * 0.2, 0.02, 0):
                    c.lathe([(0.07, 0), (0.08, 0.05), (0.03, 0.09), (0.001, 0.09)], 'planks_weathered', 7)
        stripes(c, w + 0.7, h + 0.15, 0.0, 2.1)
        slope = swoop(d / 2 + 0.9, 2.1, 1.3, 0.25, 6)
        slope = Slope(slope.p + (0, h + 0.35))
        with c.at(0, 0, -d / 2, yaw=math.pi / 2):
            gable_roof(c, slope, -w / 2, w / 2, (0.5, 0.5), 0.6, 0.4, row=0.62, wide=0.7, board=0.36, ridge_w=0.34, n=6, finial=1.1)
            for sz in (-1, 1):
                with c.at(0, 0, sz * w / 2, yaw=0 if sz > 0 else math.pi):
                    planks(c, -d / 2, d / 2, h, lambda u: float(np.interp(abs(u), slope.p[:, 0], slope.p[:, 1])) - 0.1, WOOD, (0.4, 0.6), 0.04, 2)
        chimney(c, 1.9, -d / 2 - 0.4, h + 1.4, h + 3.3, 0.72)
    s.point('smoke', (1.9, 6.9, -5.4 - d / 2 - 0.4), size=0.6)
    s.text('ABOUT||SOBRE', (0, 3.75, -4.65), size=0.62, width=4, glow=2)
    s.text('Coffee, code and a chat||Café, código e conversa', (0, 0.62, -5.24), size=0.26, width=5, glow=0.6)
    s.solid((w + 0.4, 5, d + 0.6), (0, 0, -5.4 - d / 2))
    poles = [(-5.6, -1.6), (5.6, -1.6), (-5.2, 5.4), (5.2, 5.4)]
    for px, pz in poles:
        c.box((0.7, 0.4, 0.7), (px, -0.05, pz), STONE, c=0.08)
        c.beam((px, 0.3, pz), (px, 4.6, pz), 0.24, 0.24, WOOD, c=0.04, taper=0.8, step=2.2)
        s.solid((0.5, 4, 0.5), (px, 0, pz), surface='wood')
    ends = [((-3.0, 4.0, -4.6), poles[2]), ((3.0, 4.0, -4.6), poles[3]), (poles[0], poles[1]), (poles[2], poles[3]), (poles[0], poles[3]), (poles[1], poles[2])]
    for q, (a, b) in enumerate(ends):
        a = np.array(a if len(a) == 3 else (a[0], 4.5, a[1]))
        b = np.array(b if len(b) == 3 else (b[0], 4.5, b[1]))
        flat = b - a
        span = float(np.linalg.norm(flat))
        mid = (a + b) / 2
        s.mover(f'cordao{q}', ['cordao'], 'swing', tuple(mid), math.atan2(-flat[2], flat[0]), angle=0.05, period=3.1 + q * 0.21, scale=round(span / 9, 3), phase=q * 0.9)
    for px, pz, k in ((-3.0, 0.4, 0), (0.2, 1.9, 1), (3.3, 0.2, 2), (-2.6, 3.8, 3), (2.9, 4.0, 4)):
        s.hub.place('mesa', s.to(px, 0, pz), s.yaw + k)
        for n in range(2 + (k % 2)):
            a = k * 0.9 + n * TAU / (2 + k % 2)
            at = s.to(px + math.sin(a) * 0.92, 0, pz + math.cos(a) * 0.92)
            hub.loose('cadeira', at, s.yaw + a + math.pi, group='cafe')
        if k in (1, 3):
            laptop(s.d, (px, 0.79, pz), k * 1.1)
        s.lamp((px, 4.1, pz), 150, color=WARM)
    s.lamp((0, 2.7, -6.4), 260, color=WARM)
    s.lamp((0, 2.5, -4.2), 170, color=WARM)
    s.mover('placa_cafe', ['placa_cafe'], 'swing', (-3.9, 4.1, -4.6), angle=0.14, period=2.6)
    c.beam((-3.2, 4.25, -4.6), (-4.7, 4.25, -4.6), 0.12, 0.14, WOOD, c=0.02)
    easel_board(s, 4.4, -3.1)
    hub.point('panel', s.to(0, 0, -1.6), s.yaw + math.pi, panel={'kind': 'about'}, radius=5.5)
    hub.point('sound', s.to(0, 1.5, -2), 0, kind='cafe', radius=18)
    return s


def stripes(c, w, y, z, reach, drop=0.75, m=('cloth_black', 'cloth_white')):
    n = 11
    xs = np.linspace(-w / 2, w / 2, n + 1)
    t = np.linspace(0, 1, 5)
    for q in range(n):
        side = [np.stack([np.full(5, x), y - drop * t - 0.12 * np.sin(t * math.pi), z + 0.2 + reach * t], 1) for x in xs[q:q + 2]]
        c.sheet(np.stack(side), m[q % 2], (0, 1, 0.3))
        c.sheet(np.stack(side) - (0, 0.015, 0), m[q % 2], (0, -1, -0.3))
        a, b, mid = side[0][-1], side[1][-1], (side[0][-1] + side[1][-1]) / 2
        flap = np.array([a, b, b - (0, 0.24, 0), mid - (0, 0.36, 0), a - (0, 0.24, 0)])
        c.face(flap, m[q % 2], (0, 0, 1))
        c.face(flap - (0, 0, 0.01), m[q % 2], (0, 0, -1))
    c.tube([(-w / 2, y - drop + 0.01, z + 0.2 + reach), (w / 2, y - drop + 0.01, z + 0.2 + reach)], 0.035, IRON, 5)
    for sx in (-1, 1):
        c.tube([(sx * (w / 2 - 0.1), y - drop, z + 0.2 + reach), (sx * (w / 2 - 0.1), y - 0.9 - drop, z + 0.1)], 0.03, IRON, 5)


def easel_board(s, x, z):
    c = s.c
    with c.at(x, 0, z, yaw=-0.35):
        for sx in (-0.42, 0.42):
            c.beam((sx, 0, 0.28), (sx * 0.9, 1.5, 0.02), 0.07, 0.06, WOOD, c=0.01)
            c.beam((sx, 0, -0.42), (sx * 0.9, 1.46, -0.02), 0.06, 0.05, WOOD, c=0.01)
        with c.at(0, 0.34, 0.21, pitch=-0.17):
            c.slab((0.86, 1.05, 0.04), (0, 0, 0), 'matte_black')
            for q in range(5):
                bar(c, (-0.32, 0.86 - q * 0.16, 0.025), (0.32 - (q * 7 % 3) * 0.12, 0.86 - q * 0.16, 0.025), 0.035, 0.008, 'matte_white')


def books(c, at, count, yaw=0.0, lying=False):
    tones = ('matte_white', 'matte_black', 'cloth_black', 'planks_weathered', 'concrete_dark', 'cloth_white')
    with c.at(*at, yaw):
        k = 0.0
        for q in range(count):
            t, h = c.rng.uniform(0.03, 0.07), c.rng.uniform(0.2, 0.3)
            m = c.rng.choice(tones)
            if lying:
                c.slab((h, t, h * 0.74), (0, k, 0), m, c.rng.uniform(-0.3, 0.3), skip=('bottom',))
            else:
                c.slab((t, h, h * 0.72), (k + t / 2, 0, 0), m, skip=('bottom', 'back'))
            k += t + 0.004
        return k


def now_board(hub, x=42.0, z=46.0):
    s = Site(hub, 'agora', 0, 0, 97, at=(x, z), yaw=heading(math.degrees(math.atan2(z, x))))
    c = s.c
    w, h, y = 4.0, 2.4, 1.9
    c.slab((w + 0.6, h + 0.6, 0.14), (0, y - 0.3, -0.22), WOOD)
    for yy in (y - 0.26, y + h + 0.26):
        carved(c, (-w / 2 - 1.3, yy, 0), (w / 2 + 1.3, yy, 0), 0.46, 0.46, WOOD, cc=0.07)
    for sx in (-1, 1):
        post(c, sx * (w / 2 + 0.36), -0.02, 0, y + h + 1.5, 0.56, foot=True, bands=(0.6,))
        bent(c, (sx * (w / 2 + 0.36), y + h - 0.2, 0.2), (sx * (w / 2 + 0.36), y + h + 0.9, 1.3), 0.28, 0.28, (0, -0.1, 0.2), WOOD, (1, 0, 0), 5)
        lantern_hook(c, sx * (w / 2 + 1.25), y + h - 0.35, 0, sx)
    led(c, [(-w / 2, y, 0.12), (-w / 2, y + h, 0.12), (w / 2, y + h, 0.12), (w / 2, y, 0.12), (-w / 2, y, 0.12)], 0.045, 0.04)
    with c.at(0, 0, 0.1, yaw=math.pi / 2):
        slope = swoop(1.75, 1.9, 1.3, 0.3, 6)
        slope = Slope(slope.p + (0, y + h + 1.0))
        gable_roof(c, slope, -3.2, 3.2, (0.3, 0.3), 0.7, 0.5, row=0.62, wide=0.75, board=0.36, ridge_w=0.34, n=6, finial=1.1)
    s.screen('agora', (0, y + h / 2, 0.02), w, h, kind='now')
    hub.point('panel', s.to(0, 0, 3.6), s.yaw + math.pi, panel={'kind': 'now'}, radius=5.5)
    s.wash_white((0, y + h / 2, 0.5), (0, 0, 4), 380, (4, 2.4))
    s.solid((5.6, 5, 0.9))
    s.text('NOW||AGORA', (0, y + h + 0.26, 0.24), size=0.36, glow=1.4)
    with c.at(-5.0, 0, 1.6, yaw=0.62):
        c.box((2.6, 0.12, 1.0), (0, 0.84, 0), PALE, c=0.03, along='x', step=1.4)
        for sx in (-1, 1):
            for sz in (-1, 1):
                c.beam((sx * 1.15, 0, sz * 0.4), (sx * 1.08, 0.85, sz * 0.36), 0.14, 0.14, WOOD, c=0.02)
            bar(c, (sx * 1.12, 0.26, -0.38), (sx * 1.12, 0.26, 0.38), 0.09, 0.09, WOOD, (sx, 0, 0))
        bar(c, (-1.1, 0.26, 0), (1.1, 0.26, 0), 0.09, 0.09)
        laptop(c, (0.1, 0.96, 0.08), 0.1)
        books(c, (-0.85, 0.96, -0.05), 5, 0.3, True)
        with c.at(0.72, 0.96, 0.2):
            c.lathe([(0.04, 0), (0.045, 0.1), (0.037, 0.1), (0.035, 0.02), (0.001, 0.02)], 'matte_white', 9)
        c.tube([(0.95, 0.96, -0.3), (0.95, 1.5, -0.32), (0.62, 1.72, -0.2)], 0.02, IRON, 5)
        with c.at(0.56, 1.68, -0.17, pitch=0.5):
            c.lathe([(0.02, 0.1), (0.13, -0.06), (0.12, -0.06)], IRON, 9)
            c.disc(0.1, (0, -0.05, 0), 'bulb_warm', 8, (0, -1, 0))
        s.lamp_local(c, (0.5, 1.5, -0.1), 60, WARM)
    s.solid((2.6, 1, 1.4), (-5.0, 0, 1.6), 0.62, 'wood')
    hub.loose('banquinho', s.to(-4.5, 0, 2.7), s.yaw + 0.3, group='agora')
    with c.at(4.9, 0, 1.5, yaw=-0.5):
        c.box((0.6, 0.3, 0.6), (0, -0.04, 0), STONE, c=0.07)
        c.beam((0, 0.2, 0), (0, 2.5, 0), 0.2, 0.2, WOOD, c=0.03, step=1.3)
        carved(c, (-0.2, 2.35, 0), (1.9, 2.35, 0), 0.14, 0.16, WOOD, ends=(True, True))
        for x_ in (0.35, 1.55):
            c.tube([(x_, 2.3, 0), (x_, 2.0, 0)], 0.018, IRON, 4, caps=(False, False))
        c.box((1.6, 0.56, 0.1), (0.95, 1.44, 0), WOOD, c=0.04, along='x')
        t = np.linspace(0, math.pi, 7)
        for z_ in (-1, 1):
            with c.at(0.34 if z_ > 0 else 1.56, 1.72, z_ * 0.07):
                c.lathe(np.stack([np.sin(t) * 0.075 + 1e-4, -np.cos(t) * 0.075], 1), 'led_green', 9)
    m = s.m @ frame(4.9, 0, 1.5, -0.5)
    for z_, turn_, x_ in ((1, math.pi, 1.08), (-1, 0.0, 0.82)):
        at = tuple(float(v) for v in np.array((x_, 1.72, z_ * 0.055)) @ m[:3, :3].T + m[:3, 3])
        hub.text('Available||Disponível', at, s.yaw - 0.5 + turn_, size=0.24, width=1.1, glow=0.8)
    return s


def lamp_local(self, c, at, power, color):
    p = np.array(at) @ c.frames[-1][:3, :3].T + c.frames[-1][:3, 3]
    self.lamp(tuple(p), power, color=color)


def wash_white(self, at, aim, power, size):
    self.hub.wash(self.to(*at), self.to(*aim), power, size, WHITE, 150)


Site.lamp_local = lamp_local
Site.wash_white = wash_white


def corners(hub):
    cup_sign(hub)
    for q, ((x, z), data) in enumerate(zip([(-39, -9.4), (-48.5, 9.4), (-58, -9.4), (-67.5, 9.4), (-77, -9.4)], SOCIAL)):
        totem(hub, q, x, z, data)
    cafe(hub)
    now_board(hub)
