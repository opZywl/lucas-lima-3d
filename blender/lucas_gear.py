from lucas_tops import *


SHAPES = {}


def shape(name, c, solids=()):
    SHAPES[name] = (c, solids)


def stamp(hub, name, at, yaw=0.0):
    c, solids = SHAPES[name]
    if not hasattr(hub, 'extra'):
        hub.extra = Clay(99)
    hub.extra.merge(c, frame(*at, yaw))
    k, s = math.cos(yaw), math.sin(yaw)
    for item in solids:
        x, y, z = item['at']
        hub.collider(item['shape'], (at[0] + x * k + z * s, at[1] + y, at[2] - x * s + z * k), item.get('half'), item.get('radius'), item.get('height'), yaw, surface=item['surface'])


def post_lamp(hub):
    c = Clay(2)
    c.lathe([(0.66, 0.0), (0.66, 0.3), (0.5, 0.52), (0.24, 0.8)], IRON, 10)
    path = np.array([(0, 0.7, 0), (0.05, 2.6, 0), (-0.03, 4.4, 0), (0.0, 5.2, 0.1), (0.0, 5.64, 0.45), (0.0, 5.7, 0.95), (0.0, 5.34, 1.36)])
    c.rail(path, [0.21, 0.19, 0.17, 0.16, 0.15, 0.14, 0.11], [0.21, 0.19, 0.17, 0.16, 0.15, 0.14, 0.11], IRON, (1, 0, 0), profile=circle(1.0, 7), caps=(False, True))
    for y in (1.02, 4.6):
        torus(c, (0, y, 0.03 if y > 4 else 0), 0.24, 0.1, GOLD, 8, 4, (0, 1, 0))
    with c.at(0, 3.72, 1.36):
        lamp_head(c, 0, 0.98, IRON, GLOW, RED, 8)
    shape('poste', c, [{'shape': 'cylinder', 'at': (0, 2.4, 0), 'radius': 0.34, 'height': 4.8, 'surface': 'metal'}])


def bench(hub):
    c = Clay(3)
    for s in (-1, 1):
        puff(c, (0.34, 0.62, 0.95), (s * 0.95, 0, 0), IRON, 0.12, seg=1, n=1)
        plank(c, (s * 0.95, 0.5, -0.4), (s * 0.95, 1.42, -0.66), 0.26, 0.24, IRON, step=9)
    for z in (-0.18, 0.28):
        plank(c, (-1.4, 0.7, z), (1.4, 0.7, z), 0.4, 0.2, HONEY, (0, 1, 0), 0.06, step=9)
    plank(c, (-1.4, 1.22, -0.5), (1.4, 1.22, -0.5), 0.46, 0.2, HONEY, r=0.06, step=9)
    hub.proto('banco', c, reach=110)
    hub.body('banco', 45, 'wood', [{'shape': 'box', 'at': (0, 0.4, 0), 'half': (1.4, 0.4, 0.48)}, {'shape': 'box', 'at': (0, 1.1, -0.52), 'half': (1.4, 0.34, 0.14)}])


def planter(hub):
    for name, dots, r in (('vaso_a', RED, 0.86), ('vaso_b', YELLOW, 0.86)):
        c = Clay(5 if dots == RED else 6)
        pot(c, (0, 0, 0), 0.82, 1.05, PEACH, IVORY, 14, False)
        bush(c, (0, 1.42, 0), 0.92, LEAF, 5, (dots, 9))
        hub.proto(name, c, reach=120)
        hub.body(name, 55, 'stone', [{'shape': 'cylinder', 'at': (0, 0.55, 0), 'radius': 0.9, 'height': 1.1}, {'shape': 'ball', 'at': (0, 1.5, 0), 'radius': 0.8}])


def crate(hub):
    c = Clay(7)
    k = 0.6
    puff(c, (1.12, 1.12, 1.12), (0, 0.04, 0), HONEY, 0.05, foot=True, n=1, seg=1)
    for a in (-1, 1):
        for b in (-1, 1):
            plank(c, (a * 0.52, 0, b * 0.52), (a * 0.52, 1.2, b * 0.52), 0.2, 0.2, PLUM, step=9)
            plank(c, (a * 0.52, 0.6 + b * 0.5, -0.6), (a * 0.52, 0.6 + b * 0.5, 0.6), 0.2, 0.2, PLUM, (0, 1, 0), step=9)
            plank(c, (-0.6, 0.6 + b * 0.5, a * 0.52), (0.6, 0.6 + b * 0.5, a * 0.52), 0.2, 0.2, PLUM, (0, 1, 0), step=9)
    for q in range(4):
        with c.at(0, 0.6, 0, q * math.pi / 2):
            plank(c, (-0.42, -0.42, 0.57), (0.42, 0.42, 0.57), 0.18, 0.12, PLUM, step=9)
    hub.proto('caixa', c, reach=130)
    hub.body('caixa', 20, 'wood', [{'shape': 'box', 'at': (0, k, 0), 'half': (k, k, k)}])


def barrel(hub):
    c = Clay(8)
    c.lathe([(0.001, 0.04), (0.44, 0.0), (0.5, 0.05), (0.62, 0.45), (0.64, 0.7), (0.62, 0.95), (0.5, 1.35), (0.44, 1.4), (0.42, 1.32), (0.001, 1.32)], BARN, 14)
    for y, r in ((0.24, 0.575), (1.16, 0.575), (0.7, 0.65)):
        torus(c, (0, y, 0), r, 0.06, GOLD, 14, 5, (0, 1, 0))
    hub.proto('barril', c, reach=130)
    hub.body('barril', 26, 'wood', [{'shape': 'cylinder', 'at': (0, 0.7, 0), 'radius': 0.62, 'height': 1.4}])


def can(hub):
    for name, m, spot in (('lata_a', RED, IVORY), ('lata_b', BLUE, YELLOW)):
        c = Clay(9)
        c.lathe([(0.001, 0.05), (0.5, 0.05), (0.56, 0.0), (0.62, 0.05), (0.62, 0.22)], STEEL, 16)
        c.lathe([(0.62, 0.22), (0.62, 1.38)], m, 16)
        c.lathe([(0.62, 1.38), (0.62, 1.52), (0.57, 1.58), (0.52, 1.5), (0.001, 1.5)], STEEL, 16)
        for q in range(2):
            with c.at(yaw=q * math.pi):
                p = [(math.sin(a) * 0.63, 0.8 + math.sin(b) * 0.36, math.cos(a) * 0.63) for a, b in [(math.cos(t) * 0.6, t) for t in np.linspace(0, TAU, 12, endpoint=False)]]
                c.face(p, spot, (0, 0, 1))
        hub.proto(name, c, reach=150)
        hub.body(name, 7, 'metal', [{'shape': 'cylinder', 'at': (0, 0.79, 0), 'radius': 0.62, 'height': 1.58}], friction=0.5, restitution=0.25)


def cone(hub):
    c = Clay(10)
    puff(c, (0.9, 0.12, 0.9), (0, 0, 0), PEACH, 0.05, seg=1)
    c.lathe([(0.36, 0.1), (0.28, 0.42)], RED, 12)
    c.lathe([(0.28, 0.42), (0.2, 0.7)], SNOW, 12)
    c.lathe([(0.2, 0.7), (0.09, 1.06), (0.05, 1.12), (0.001, 1.13)], RED, 12)
    hub.proto('cone', c, reach=110)
    hub.body('cone', 3, 'plastic', [{'shape': 'box', 'at': (0, 0.06, 0), 'half': (0.45, 0.06, 0.45)}, {'shape': 'cylinder', 'at': (0, 0.56, 0), 'radius': 0.2, 'height': 1.0}])


def domino(hub):
    for name, dots in (('domino_a', ((0, 0.9), (-0.45, 2.3), (0.45, 3.1))), ('domino_b', ((-0.45, 0.5), (0.45, 1.3), (0, 2.7))), ('domino_c', ((-0.45, 0.5), (0.45, 0.5), (-0.45, 1.3), (0.45, 1.3), (0, 2.7)))):
        c = Clay(11)
        puff(c, (1.9, 3.6, 0.6), (0, 0, 0), IVORY, 0.16, foot=True, seg=1)
        for f in (0, math.pi):
            with c.at(yaw=f):
                plank(c, (-0.72, 1.8, 0.3), (0.72, 1.8, 0.3), 0.12, 0.07, INK, step=9)
                for x, y in dots:
                    c.disc(0.2, (x, y, 0.315), INK, 12)
        hub.proto(name, c, reach=170)
        hub.body(name, 40, 'wood', [{'shape': 'box', 'at': (0, 1.8, 0), 'half': (0.95, 1.8, 0.3)}], friction=0.55)


def seats(hub):
    c = Clay(12)
    c.lathe([(0.001, 0.62), (0.4, 0.62), (0.46, 0.68), (0.4, 0.78), (0.001, 0.8)], RED, 12)
    for q in range(4):
        a = q * math.pi / 2 + math.pi / 4
        plank(c, (math.cos(a) * 0.22, 0.64, math.sin(a) * 0.22), (math.cos(a) * 0.38, 0, math.sin(a) * 0.38), 0.13, 0.13, PLUM, step=9)
    hub.proto('banquinho', c, reach=80)
    hub.body('banquinho', 6, 'wood', [{'shape': 'cylinder', 'at': (0, 0.4, 0), 'radius': 0.42, 'height': 0.8}])
    c = Clay(13)
    c.lathe([(0.55, 0.0), (0.5, 0.08), (0.14, 0.2), (0.12, 1.0)], IRON, 12)
    c.lathe([(0.001, 0.98), (0.92, 1.0), (0.98, 1.06), (0.92, 1.14), (0.001, 1.14)], HONEY, 16)
    c.tube([(0, 1.1, 0), (0, 3.4, 0)], 0.07, IRON, 7)
    n = 8
    a = np.linspace(0, TAU, n * 2 + 1)
    for q in range(n):
        s = a[q * 2:q * 2 + 3]
        grid = np.stack([np.stack([np.sin(s) * r, np.full(3, y), np.cos(s) * r], 1) for r, y in ((0.02, 3.62), (0.85, 3.4), (1.62, 2.86), (1.7, 2.66))])
        c.sheet(grid, (RED, IVORY)[q % 2], (0, 1, 0))
        c.sheet(grid[:3] - (0, 0.05, 0), (RED, IVORY)[q % 2], (0, -1, 0))
    bead(c, (0, 3.68, 0), 0.12, GOLD, 8, 5)
    hub.proto('mesa', c, reach=110)
    hub.body('mesa', 22, 'wood', [{'shape': 'cylinder', 'at': (0, 0.1, 0), 'radius': 0.55, 'height': 0.2}, {'shape': 'cylinder', 'at': (0, 1.05, 0), 'radius': 0.95, 'height': 0.2}, {'shape': 'cylinder', 'at': (0, 3.1, 0), 'radius': 1.3, 'height': 0.7}])


def mast(hub):
    c = Clay(14)
    c.lathe([(0.8, 0.0), (0.8, 0.35), (0.62, 0.55), (0.34, 0.7)], BARN, 12)
    n = 9
    for q in range(n):
        y0, y1 = 0.6 + q * 1.05, 0.6 + (q + 1) * 1.05
        c.lathe([(lerp(0.32, 0.2, q / n), y0), (lerp(0.32, 0.2, (q + 1) / n), y1)], (IVORY, RED)[q % 2], 10)
    bead(c, (0, 10.4, 0), 0.5, GOLD, 12, 8)
    shape('mastro', c, [{'shape': 'cylinder', 'at': (0, 3, 0), 'radius': 0.42, 'height': 6, 'surface': 'wood'}])


def lanterns(hub):
    c = Clay(16)
    c.lathe([(0.2, -0.5), (0.52, -0.3), (0.62, 0.02), (0.52, 0.34), (0.22, 0.54)], GLOW, 12)
    for y in (-0.52, 0.5):
        c.lathe([(0.24, y - 0.02), (0.28, y + 0.03), (0.24, y + 0.1), (0.001, y + 0.1)], RED, 10)
    c.tube([(0, -0.5, 0), (0, -1.0, 0)], [0.05, 0.12], RED, 6)
    hub.proto('lanterna', c, shadow=False, reach=220)
    c = Clay(17)
    lamp_head(c, -1.75, 0.95, IRON, GLOW, RED)
    c.tube([(0, 0, 0), (0, -0.1, 0)], 0.05, IRON, 5)
    hub.proto('lampiao', c, reach=120)


def bunting(hub):
    for name, colors in (('fita_a', (RED, IVORY, YELLOW, BLUE)), ('fita_b', (YELLOW, GREEN, IVORY, RED))):
        c = Clay(18)
        span, sag, n = 16.0, 1.5, 11
        p = catenary((-span / 2, 0, 0), (span / 2, 0, 0), sag, n * 2 + 1)
        c.tube(p, 0.045, ROPE, 5, caps=(False, False))
        for q in range(n):
            a, b = p[q * 2 + 0] + (0.12, 0, 0), p[q * 2 + 2] - (0.12, 0, 0)
            tip = (a + b) / 2 - (0, 1.15, 0)
            m = colors[q % len(colors)]
            for z, f in ((0.012, 1), (-0.012, -1)):
                c.face([a + (0, 0, z), b + (0, 0, z), tip + (0, 0, z)], m, (0, 0, f))
        hub.proto(name, c, reach=190)


def flyers(hub):
    c = Clay(19)
    paper_plane(c, 1.0)
    hub.proto('aviao', c, reach=260)


def gear(hub):
    for make in (post_lamp, bench, planter, crate, barrel, can, cone, domino, seats, mast, lanterns, bunting, flyers):
        make(hub)
    windmill_sails(hub)
    clock_hands(hub)


def lamp_post(hub, x, z, yaw, power=950):
    stamp(hub, 'poste', on(x, z), yaw)
    s, k = math.sin(yaw), math.cos(yaw)
    lx, lz = x + s * 1.36, z + k * 1.36
    hub.lamp((lx, FLOOR + 4.1, lz), WARM, power, 0.3, angle=132, aim=(lx, FLOOR, lz))


def pyramid(hub, name, x, z, rows, step, tall, yaw=0.0, other=None, group=None):
    n = 0
    for r in range(rows):
        for q in range(rows - r):
            k = (q - (rows - r - 1) / 2) * step
            proto = (name, other or name)[(q + r) % 2]
            hub.loose(proto, on(x + math.cos(yaw) * k, z - math.sin(yaw) * k, r * tall + 0.005), yaw + (q * 0.7 + r if 'lata' in name else 0), group=group)
            n += 1
    return n


def heap(hub, name, x, z, base, step, tall, yaw=0.0, group=None):
    for r in range(base):
        k = base - r
        for a in range(k):
            for b in range(k):
                u, v = (a - (k - 1) / 2) * step, (b - (k - 1) / 2) * step
                hub.loose(name, on(x + math.cos(yaw) * u + math.sin(yaw) * v, z - math.sin(yaw) * u + math.cos(yaw) * v, r * tall + 0.005), yaw, group=group)
