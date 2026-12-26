from lucas_gates import *

PURPLE = '#9333ea'
VIOLET = 'led_purple'
WIDE, HIGH = 6.0, 3.375
PLACES = [(38.4, -9.2), (41.9, 9.2), (45.4, -9.2), (48.9, 9.2), (52.4, -9.2), (55.9, 9.2), (59.4, -9.2), (62.9, 9.2), (66.4, -9.2), (69.9, 9.2), (73.4, -9.2), (76.9, 9.2), (80.2, -9.4), (97.4, -9.6), (99.2, 9.6)]


def purple_gate(hub, x=33.4):
    s = Site(hub, 'portao_projetos', 0, x, 71)
    c, half = s.c, 6.6
    for sx in (-1, 1):
        with c.at(sx * half, 0, 0):
            batter = lambda v: 0.95 + 0.2 * (1 - np.asarray(v, float) / 1.5)
            for q in range(4):
                masonry(c, -1.12, 1.12, 0, 1.5, STONE, (0.95, 0.7), 0.16, side_fold(q, batter), back=False, gap=0.0)
            c.box((2.1, 0.22, 2.1), (0, 1.45, 0), STONE, c=0.07)
            c.beam((0, 1.6, 0), (-sx * 0.25, 8.0, 0), 1.15, 1.15, WOOD, c=0.2, step=2.2, taper=0.86)
            for y in (2.0, 5.2):
                band(c, -sx * 0.25 * (y - 1.6) / 6.4, y, 0, 1.12, 1.12, 0.26)
            for z in (-1, 1):
                for e in (-0.34, 0.34):
                    led(c, [(e, 1.7, z * 0.6), (e - sx * 0.13, 4.8, z * 0.56), (e - sx * 0.25, 7.6, z * 0.51)], 0.1, 0.07, (0, 0, z), VIOLET)
        p = slim_brace(4.4, 6)
        half_ = p[len(p) // 2:]
        curve = np.stack([sx * (half - 0.8) - sx * (half_[:, 0] * -1 + half_[0, 0]) * 1.0, 7.15 + half_[:, 1] * 0.95, np.zeros(len(half_))], 1)
        c.rail(curve[::-1], 0.42, 0.5, WOOD, (0, 0, 1), 0.08)
        for z in (-1, 1):
            led(c, curve[::-1] + (0, 0, z * 0.27), 0.08, 0.06, (0, 0, z), VIOLET)
    carved(c, (-half - 2.5, 7.75, 0), (half + 2.5, 7.75, 0), 0.92, 1.05, WOOD, step=2.2, cc=0.12)
    for z in (-1, 1):
        for y in (7.4, 8.1):
            led(c, [(-half - 1.6, y, z * 0.55), (0, y, z * 0.55), (half + 1.6, y, z * 0.55)], 0.08, 0.06, (0, 0, z), VIOLET)
    c.box((12.4, 0.16, 0.5), (0, 8.26, 0), IRON, c=0.03, along='x')
    for x_ in np.linspace(-5.6, 5.6, 6):
        c.beam((x_, 8.3, -0.45), (x_, 10.1, -0.3), 0.14, 0.14, IRON, c=0.02)
        bar(c, (x_, 8.3, -1.0), (x_, 9.6, -0.36), 0.1, 0.1, IRON)
    bar(c, (-6.2, 9.7, -0.34), (6.2, 9.7, -0.34), 0.14, 0.12, IRON)
    size = 2.62
    body = text('PROJECTS', size, 0.52, m='matte_black', bevel=0.04, res=5)
    front = plate('PROJECTS', size, -0.045, 0.05, VIOLET)
    for o, dz in ((body, 0), (front, 0.3)):
        x_, y_, z_ = s.to(0, 8.42, dz)
        o.location, o.rotation_euler = P(x_, y_, z_), (0, 0, s.yaw)
        hub.add(o, shadow=o is body)
        hub.count['portao_projetos'] = hub.count.get('portao_projetos', 0) + triangles([o])
    hub.glow(np.array([s.to(px, 8.0, 0.95) for px in np.linspace(-6, 6, 7)]), 26, 0.25, 0.3, PURPLE)
    for sx in (-1, 1):
        s.solid((2.3, 9, 2.3), (sx * half, 0, 0))
        s.lamp((sx * (half - 1.4), 0.25, 2.6), 2600, (sx * half, 6.5, 0), 70, PURPLE)
        s.lamp((sx * (half - 1.4), 0.25, -2.6), 2200, (sx * half, 6.5, 0), 70, PURPLE)
        s.wash_floor(sx * 3.2, 2.4)
        s.mover(f'lampiao_roxo{sx}', ['lampiao_roxo'], 'swing', (sx * (half + 2.0), 7.2, 0), angle=0.1, period=2.7 + sx * 0.2)
    s.text('Things I built, straight ahead||O que eu já fiz, logo em frente', (0, 7.76, 0.56), size=0.5, width=11, glow=1)


def wash_floor(self, x, z):
    a, b = self.to(x, 6.6, z), self.to(x, 0, z + 0.4)
    self.hub.wash(a, b, 420, (4.0, 1.0), PURPLE, 130)


Site.wash_floor = wash_floor


def purple_lantern(hub, name='lampiao_roxo'):
    c = Clay(33)
    c.tube([(0, 0.2, 0), (0, -0.75, 0)], 0.03, IRON, 4, caps=(False, False))
    paper_lantern(c, -1.5, 0.46, 0.7, VIOLET, ribs=5)
    c.lathe([(0.66, -0.84), (0.36, -0.64), (0.03, -0.52)], IRON, 9)
    c.lathe([(0.64, -0.86), (0.03, -0.82)], IRON, 9)
    hub.proto(name, c, shadow=False, reach=260)


def frame_body(c, y):
    w, h, t = WIDE + 0.1, HIGH + 0.1, 0.46
    c.slab((w + 0.5, h + 0.5, 0.14), (0, y - 0.3, -0.24), WOOD)
    for sy in (0, 1):
        yy = y - t / 2 if sy == 0 else y + HIGH + t / 2
        carved(c, (-w / 2 - 0.62, yy, 0), (w / 2 + 0.62, yy, 0), t, 0.46, WOOD, size=0.95, step=3.2, cc=0.07)
    for sx in (-1, 1):
        c.beam((sx * (w / 2 + t / 2), y - 0.2, 0), (sx * (w / 2 + t / 2), y + HIGH + 0.2, 0), t, 0.4, WOOD, c=0.07, caps=(False, False), step=3)
        for sy in (0, 1):
            with c.at(sx * (w / 2 + t / 2), y - t / 2 if sy == 0 else y + HIGH + t / 2, 0.22):
                c.box((0.62, 0.62, 0.1), (0, -0.31, 0), IRON, c=0.02)
                for ax, ay in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
                    c.stud((ax * 0.2, ay * 0.2, 0.1), 0.06)
    a, b, lo, hi = -w / 2 + 0.02, w / 2 - 0.02, y - 0.02, y + HIGH + 0.02
    led(c, [(a, lo, 0.16), (a, hi, 0.16), (b, hi, 0.16), (b, lo, 0.16), (a, lo, 0.16)], 0.045, 0.04)


def easel(hub, name='moldura_a'):
    c = Clay(41)
    y = 1.55
    frame_body(c, y)
    for sx in (-1, 1):
        c.beam((sx * 2.9, 0, 0.02), (sx * 1.15, 7.6, -0.62), 0.44, 0.4, WOOD, c=0.07, step=2.6)
        c.beam((sx * 2.3, 0, -2.6), (sx * 1.05, 7.0, -0.85), 0.34, 0.34, WOOD, c=0.05, step=3)
        c.box((0.95, 0.3, 0.9), (sx * 2.95, 0, 0.05), STONE, c=0.08)
        bar(c, (sx * 2.62, 1.4, -0.16), (sx * 2.05, 1.4, -2.2), 0.2, 0.2, WOOD, (0, 1, 0))
    c.beam((-2.9, 6.2, -0.7), (2.9, 6.2, -0.7), 0.3, 0.3, WOOD, c=0.05)
    c.box((3.3, 0.34, 0.5), (0, 7.1, -0.72), WOOD, c=0.06, along='x')
    for sx in (-1, 1):
        for q in range(4):
            ring = np.array([(sx * 1.27 + math.cos(a) * 0.32, 6.0 + q * 0.12, -0.52 + math.sin(a) * 0.36) for a in np.linspace(0, TAU, 8)])
            c.tube(ring, 0.06, 'rope', 4, caps=(False, False), out=(0, 1, 0))
        curl(c, (sx * 0.25, 7.4, -0.72), 1.3, WOOD, sx, 0.24, 0.24)
    c.box((6.7, 0.2, 0.62), (0, y - 0.7, 0.12), WOOD, c=0.05, along='x', step=3)
    hub.proto(name, c, solids=[{'shape': 'box', 'at': (0, 3, -0.3), 'half': (3.7, 3, 0.55), 'surface': 'wood'}])
    return y


def hanging(hub, name='moldura_b'):
    c = Clay(43)
    y = 1.7
    frame_body(c, y)
    top = 7.1
    for sx in (-1, 1):
        x = sx * 4.25
        c.box((1.1, 0.6, 1.1), (x, -0.05, -0.05), STONE, c=0.12)
        c.beam((x, 0.5, -0.05), (x, top + 0.5, -0.05), 0.56, 0.56, WOOD, c=0.09, step=2.6, taper=0.86)
        for q in (0.9, 5.2):
            band(c, x, q, -0.05, 0.54, 0.54, 0.18, studs=False)
        bent(c, (x, 5.6, -0.05), (sx * 3.0, top - 0.2, -0.05), 0.3, 0.3, (sx * 0.2, 0.25, 0), WOOD, n=5)
        for q in range(9):
            yy = lerp(y + HIGH + 0.5, top - 0.25, q / 8)
            with c.at(sx * 2.5, yy, 0, yaw=0 if q % 2 else math.pi / 2):
                a = np.linspace(0, TAU, 7)
                c.tube(np.stack([np.cos(a) * 0.08, np.sin(a) * 0.14, np.zeros(7)], 1), 0.032, IRON, 4, caps=(False, False), out=(0, 0, 1))
        c.tube(catenary((sx * 3.3, 1.2, 0), (x - sx * 0.2, 0.7, 0), 0.12, 5), 0.045, 'rope', 5)
    carved(c, (-5.5, top, -0.05), (5.5, top, -0.05), 0.5, 0.56, WOOD, step=3, cc=0.08)
    with c.at(0, 0, -0.05, yaw=math.pi / 2):
        slope = swoop(1.35, 1.35, 1.25, 0.2, 5)
        slope = Slope(slope.p + (0, top + 0.35))
        gable_roof(c, slope, -4.7, 4.7, (0.2, 0.2), 0.3, 0.4, row=0.8, wide=1.1, board=0.3, ridge_w=0.3, n=5, crest=False, back_line=False)
    hub.proto(name, c, solids=[{'shape': 'box', 'at': (0, 3, -0.05), 'half': (4.6, 3, 0.35), 'surface': 'wood'}])
    return y


def shrine(hub, name='moldura_c'):
    c = Clay(47)
    y = 1.75
    frame_body(c, y)
    for q, z in ((0, 0.62), (2, 0.62)):
        with c.at(0, 0, -0.1, yaw=q * math.pi / 2):
            masonry(c, -4.0, 4.0, 0, 0.95, STONE, (1.1, 0.95), 0.16, w=z, back=False, gap=0.0)
    for sx in (-1, 1):
        with c.at(sx * 4.0, 0, -0.1, yaw=sx * math.pi / 2):
            masonry(c, -0.62, 0.62, 0, 0.95, STONE, (1.2, 0.95), 0.16, back=False, gap=0.0)
        c.beam((sx * 3.62, 1.0, -0.1), (sx * 3.62, 6.3, -0.1), 0.5, 0.5, WOOD, c=0.08, step=2.7)
        bent(c, (sx * 3.62, 5.2, 0.1), (sx * 3.62, 6.1, 1.0), 0.28, 0.28, (0, -0.1, 0.15), WOOD, (1, 0, 0), 4)
        lantern_hook(c, sx * 4.5, 5.6, 0.1, sx)
    c.box((8.4, 0.2, 1.7), (0, 0.93, -0.1), BLACK, c=0.05, along='x', step=3)
    carved(c, (-4.8, 6.3, -0.1), (4.8, 6.3, -0.1), 0.46, 0.5, WOOD, step=3)
    with c.at(0, 0, -0.1, yaw=math.pi / 2):
        slope = swoop(1.75, 2.0, 1.35, 0.35, 6)
        slope = Slope(slope.p + (0, 6.5))
        gable_roof(c, slope, -4.3, 4.3, (0.3, 0.3), 0.5, 0.55, row=0.85, wide=1.1, board=0.36, ridge_w=0.34, n=6, crest=False, back_line=True)
    hub.proto(name, c, solids=[{'shape': 'box', 'at': (0, 3, -0.1), 'half': (4.15, 3, 0.8), 'surface': 'stone'}])
    return y


def lantern_hook(c, x, y, z, sx):
    c.tube([(x - sx * 0.7, y + 0.3, z), (x, y + 0.42, z), (x + sx * 0.05, y + 0.1, z)], 0.035, IRON, 5)
    with c.at(x + sx * 0.05, 0, z):
        paper_lantern(c, y - 0.35, 0.28, 0.42)


def projects(hub):
    purple_lantern(hub)
    purple_gate(hub)
    kinds = [('moldura_a', easel(hub)), ('moldura_b', hanging(hub)), ('moldura_c', shrine(hub))]
    order = [0, 1, 2, 1, 0, 2, 1, 0, 2, 0, 1, 2, 0, 1, 2]
    for q, (x, z) in enumerate(PLACES):
        name, y = kinds[order[q]]
        turn_ = 0.5 if q < 13 else 0.42
        yaw = -turn_ if z < 0 else math.pi + turn_
        hub.place(name, (x, FLOOR, z), yaw)
        m = frame(x, FLOOR, z, yaw)
        to = lambda *p: tuple(float(v) for v in np.array(p) @ m[:3, :3].T + m[:3, 3])
        hub.screen(f'projeto{q}', to(0, y + HIGH / 2, 0.02), yaw + math.pi, WIDE, HIGH, kind='project', index=q)
        hub.point('panel', to(0, 0, 4.4), yaw + math.pi, panel={'kind': 'project', 'index': q}, radius=6.5)
        hub.wash(to(0, y + HIGH / 2, 0.5), to(0, 0, 4.6), 520, (6.0, 3.0), WHITE, 150)
        hub.text(f'{q + 1:02d}', to(-WIDE / 2 - 0.25, y - 0.24, 0.26), yaw + math.pi, size=0.36, glow=1, align='center')
