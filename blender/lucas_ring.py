from lucas_life import *


def light(s, half, high, power=6000, out=5.6, warm=False, spread=84):
    for sx in (-1, 1):
        s.lamp((sx * half * 0.72, 0.25, out), power, (sx * half * 0.42, high * 0.62, -1.5), spread)
    s.lamp((0, 3.4, 2.6), 240, color=WARM if warm else WHITE)


def drape(s, x, y, z=0.62, wide=1.35, tall=4.4):
    for sx in ((-1, 1) if x else (1,)):
        s.point('flag', (sx * x, y, z), width=wide, height=tall, color=INK, style='banner', emblem='dot')


def streamer(s, y, z, x=0.0, long=3.6, tall=1.15):
    s.point('flag', (x, y, z), width=long, height=tall, color='#dcdde2', style='pennant')


def gallows(s, x, high=8.6, side=1):
    s.c.beam((x, 0, 0.62), (x, high, 0.62), 0.4, 0.4, WOOD, c=0.06, taper=0.8, step=3)
    s.c.box((0.8, 0.5, 0.8), (x, 0, 0.62), STONE, c=0.1)
    carved(s.c, (x - side * 0.5, high - 0.55, 0.62), (x + side * 2.3, high - 0.55, 0.62), 0.24, 0.26, WOOD)
    bent(s.c, (x + side * 0.1, high - 2.0, 0.62), (x + side * 1.3, high - 0.65, 0.62), 0.18, 0.18, (side * 0.1, 0.15, 0), WOOD, n=4)
    s.point('flag', (x + side * 1.3, high - 0.7, 0.66), width=1.6, height=4.8, color=INK, style='banner', emblem='dot')


def sign(s, x, y, z, proto='placa_a', reach=1.5):
    s.c.beam((x, y, z), (x, y, z + reach), 0.14, 0.16, WOOD, (0, 1, 0), c=0.02)
    s.c.tube([(x, y - 0.75, z), (x, y - 0.06, z + reach * 0.8)], 0.035, IRON, 4)
    s.mover(f'{proto}_{s.name}', [proto], 'swing', (x, y - 0.1, z + reach * 0.55), math.pi / 2, angle=0.13, period=round(2.3 + s.rng.random(), 2), phase=round(s.rng.random() * 6, 2))


def signs(hub):
    for name, kind in (('placa_a', 'chave'), ('placa_b', 'engrenagem')):
        c = Clay(61)
        for sx in (-0.36, 0.36):
            c.tube([(sx, 0.05, 0), (sx, -0.26, 0)], 0.018, IRON, 4, caps=(False, False))
        c.box((1.05, 1.0, 0.1), (0, -1.28, 0), WOOD, c=0.06, along='x')
        for z in (-1, 1):
            if kind == 'chave':
                emblem(c, (0, -0.76, z * 0.06), 0.62, LINE, 0.03, 0.13, z)
            else:
                a = np.linspace(0, TAU, 25)
                r = np.where(np.arange(25) % 3 == 0, 0.33, 0.25)
                led(c, np.stack([np.cos(a) * r, -0.77 + np.sin(a) * r, np.full(25, z * 0.065)], 1), 0.05, 0.03, (0, 0, z))
                led(c, np.stack([np.cos(a) * 0.1, -0.77 + np.sin(a) * 0.1, np.full(25, z * 0.065)], 1)[::3], 0.04, 0.03, (0, 0, z))
        hub.proto(name, c, shadow=False, reach=150)


def wall(hub, a0, a1, r, seed, gate_=False):
    s = Site(hub, f'muro_{seed}', (a0 + a1) / 2, r, seed)
    c = s.c
    span = math.radians(abs(a1 - a0)) * r
    h = 2.6
    masonry(c, -span / 2, span / 2, 0, h, STONE, (1.4, 0.85), 0.2, back=False, gap=0.0)
    coping(c, -span / 2, span / 2, h - 0.03, STONE, 1.3, 0.24, 0.8, w=0.0)
    n = max(2, int(span / 3.2))
    for q in range(n):
        x = lerp(-span / 2 + 0.5, span / 2 - 0.5, q / max(1, n - 1))
        c.beam((x, h, -0.1), (x, h + 1.9, -0.1), 0.24, 0.24, WOOD, c=0.04)
    for y in (h + 0.75, h + 1.55):
        c.beam((-span / 2, y, -0.1), (span / 2, y, -0.1), 0.17, 0.12, WOOD, c=0.02, step=3, caps=(False, False))
    s.solid((span, 5, 0.8))
    if span > 6:
        s.hub.point('fire', s.to(0, 3.1, 0.7), s.yaw, size=0.35)
        torch(c, (0, 2.0, 0.25))
        s.lamp((0, 3.3, 1.0), 420, color=WARM)
        side = 1 if seed % 2 else -1
        gallows(s, -side * (span / 2 - 1.0), side=side)
        s.lamp((side * 0.4, 0.3, 3.4), 1500, (-side * (span / 2 - 2.0), 6.2, 0.6), 60)
    return s


def torch(c, at):
    x, y, z = at
    c.box((0.26, 0.5, 0.1), (x, y - 0.1, z), IRON, c=0.02)
    c.tube([(x, y + 0.1, z), (x, y + 0.5, z + 0.36), (x, y + 0.95, z + 0.45)], [0.05, 0.06, 0.09], WOOD, 6)
    with c.at(x, y + 0.86, z + 0.44):
        c.lathe([(0.1, 0), (0.17, 0.16), (0.14, 0.2), (0.001, 0.17)], IRON, 8)


def halls_north(hub):
    front = 97.5
    s = Site(hub, 'casas_no', 192.5, front, 11)
    tops = warehouses(s, [dict(w=6.0, h=12, rise=7, floors=3), dict(w=6.8, h=15.5, rise=8.5, floors=4), dict(w=5.6, h=10.5, rise=6.6, floors=3)])
    light(s, 8, 16)
    sign(s, -6.2, 5.0, 0.2)
    s = Site(hub, 'barco', 206.5, front, 13)
    boat_hall(s)
    light(s, 9, 11, 7000, 6.5)
    s = Site(hub, 'moinho', 220.5, front + 1, 17)
    windmill(s, 5.4, 5.6, 16.0, 6.8)
    light(s, 5, 20, 9000, 7)
    s = Site(hub, 'guindaste', 232.5, front, 19)
    crane_house(s, 10.0, 10.5, 3.8, (4.8, 4.4, 4.0), 8.2)
    light(s, 6, 16, 7000)
    s = Site(hub, 'torre', 245.5, front + 1, 23, lean=(0.35, 0.25))
    crown = stave_tower(s, [(7.4, 8.0, 2.2, 4.4), (5.6, 6.2, 2.0, 3.8), (4.1, 5.0, 1.7, 3.2), (2.7, 4.0, 1.4, 0)], base=3.4, spire=12.0, door_=(2.8, 4.0), ball=0.42)
    light(s, 7, 24, 14000, 8.5, spread=78)
    s.lamp((0, 16, 6.0), 5200, (0, 34, -7), 80)
    streamer(s, crown + 2.4, -7.4, long=5.2, tall=1.6)
    s = Site(hub, 'salao_n', 259.5, front, 29)
    hall(s, 14.5, 15, 2.2, 6.8, 11, face='round', posts=5, out=1.7)
    drape(s, 3.63, 8.9, tall=5.0)
    light(s, 7, 15)
    sign(s, 5.4, 5.6, 0.3, 'placa_b')
    s = Site(hub, 'grande', 280.5, front, 31)
    hall(s, 14.5, 15, 2.2, 6.4, 12, face='grand', posts=5, out=1.7, curve=1.5)
    drape(s, 3.63, 8.5, tall=4.8)
    light(s, 7, 15)
    s = Site(hub, 'relogio', 293.5, front + 1, 37, lean=(-0.2, 0.15))
    streamer(s, clock_tower(s, 3.9, 6.4, 15.0, 6.4, 4.6, 10.5, dial=2.4) + 1.6, -3.9, long=4.4)
    light(s, 4, 26, 12000, 8, spread=70)
    s.lamp((0, 10, 7.0), 4200, (0, 26, 0), 80)
    s = Site(hub, 'casas_ne', 306.5, front, 41)
    warehouses(s, [dict(w=5.4, h=11.5, rise=6.6, floors=3), dict(w=6.0, h=14, rise=7.6, floors=4), dict(w=5.6, h=16.5, rise=8, floors=4, hoist=False), dict(w=5.2, h=10, rise=6.2, floors=3)])
    light(s, 10, 16, 7000)
    sign(s, 8.6, 4.8, 0.2, 'placa_b')
    s = Site(hub, 'casa_longa', 321.0, front, 43)
    longhouse(s)
    light(s, 10, 9, 5600)
    s = Site(hub, 'redonda', 334.0, front, 47)
    streamer(s, round_tower(s, 5.4, 17.5, 4.8, 10.5) + 2.2, -5.4)
    light(s, 4.5, 20, 10000, 7)
    s = Site(hub, 'salao_l', 346.4, front + 1, 53)
    hall(s, 11.5, 13, 2.0, 6.0, 9.5, face='loft', posts=4, out=1.5)
    light(s, 5.5, 13)


def halls_south(hub):
    front = 97.5
    s = Site(hub, 'salao_e', 13.6, front + 1, 59)
    hall(s, 11.5, 13, 2.0, 6.4, 10, face='lancets', posts=4, out=1.5)
    light(s, 5.5, 13)
    s = Site(hub, 'oficina', 26.6, front, 61)
    workshop(s)
    light(s, 7, 14)
    s.lamp((0, 3.8, -3.4), 700)
    s = Site(hub, 'domo', 40.0, front, 67)
    dome_tower(s)
    light(s, 5, 13, 7000)
    s = Site(hub, 'casas_se', 53.0, front, 71)
    warehouses(s, [dict(w=6.2, h=14.5, rise=8, floors=4), dict(w=5.4, h=11, rise=6.6, floors=3), dict(w=6.4, h=12.5, rise=7.4, floors=3)])
    light(s, 8, 15)
    sign(s, 6.6, 5.0, 0.2)
    s = Site(hub, 'torre_s', 66.0, front + 1, 73)
    streamer(s, stave_tower(s, [(5.4, 6.4, 1.8, 3.6), (4.0, 5.0, 1.6, 3.0), (2.6, 3.8, 1.3, 0)], base=2.8, spire=10.0) + 2.4, -5.4, long=4.2)
    light(s, 5, 18, 9000, 7)
    s = Site(hub, 'salao_s', 79.0, front, 79)
    hall(s, 13.5, 14, 2.2, 6.2, 10.5, face='loft', posts=5, out=1.6)
    drape(s, 3.38, 8.3, wide=1.2, tall=4.6)
    light(s, 6.5, 14)
    s = Site(hub, 'salao_so', 101.0, front, 83)
    hall(s, 13.5, 14, 2.2, 6.6, 11.5, face='grand', posts=5, out=1.7, curve=1.5)
    drape(s, 3.38, 8.7, wide=1.2, tall=4.8)
    light(s, 6.5, 15)
    s = Site(hub, 'casas_so', 114.0, front, 89)
    warehouses(s, [dict(w=5.6, h=10.5, rise=6.4, floors=3, hoist=False), dict(w=6.4, h=14, rise=8, floors=4), dict(w=5.8, h=12, rise=7, floors=3)])
    light(s, 8, 15)
    s = Site(hub, 'casa_longa_s', 128.0, front, 97)
    longhouse(s, 21.0, 10.0, dormers=(-5.6, 5.6), chimneys=(0.4,), bays=6)
    light(s, 10, 9, 5600)
    s = Site(hub, 'oficina_o', 142.0, front, 101)
    workshop(s, 14.5, 13, racks=False)
    light(s, 7, 14)
    s.lamp((0, 3.8, -3.4), 700, color=WARM)
    s = Site(hub, 'redonda_o', 154.6, front, 103)
    streamer(s, round_tower(s, 5.0, 14.0, 4.4, 9.4) + 2.2, -5.0)
    light(s, 4.5, 17, 8000, 7)
    s = Site(hub, 'salao_o', 167.0, front, 107)
    hall(s, 13.5, 14, 2.2, 6.0, 10.5, face='lancets', posts=5, out=1.6)
    drape(s, 3.38, 8.1, wide=1.2, tall=4.5)
    light(s, 6.5, 14)
    sign(s, -5.4, 5.4, 0.3)


def ring(hub):
    signs(hub)
    windmill_sails(hub, reach=11.4)
    clock_parts(hub)
    crane_load(hub)
    fan(hub)
    halls_north(hub)
    halls_south(hub)
    for q, (a0, a1) in enumerate(((198.2, 199.6), (213.8, 216.4), (225.0, 228.4), (236.6, 240.2), (250.8, 254.6), (285.6, 289.8), (297.4, 299.8), (313.6, 314.2), (328.2, 330.2), (338.0, 342.4), (18.0, 21.2), (31.8, 35.8), (44.2, 47.4), (59.0, 61.8), (70.2, 74.4), (105.6, 108.6), (119.8, 121.2), (134.8, 136.8), (147.0, 150.8), (158.6, 162.4))):
        wall(hub, a0 - 0.4, a1 + 0.4, 104.0, 200 + q)
