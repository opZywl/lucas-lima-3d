from lucas_center import *

RING = 97.5


def house(hub, name, angle, make, radius=RING, **kw):
    s = Site(hub, name, angle, radius, seed=int(angle * 7) % 997 + 3, **kw)
    make(s)
    s.done()
    return s


def garage(s):
    barn(s, 15, 12, 6.2, 6.4, SKY, GRAPE, IVORY, IVORY, CHALK)
    with s.c.at(0, 0, 0.2):
        cog(s.c, (2.6, 14.2, 0.2), 2.5, 0.9, CORN, 9, RED)
        wrench(s.c, (-1.2, 14.4, 1.0), 1.25, IVORY, 0.65, RED)
        plank(s.c, (0.2, 10.4, 0.1), (0.6, 14.0, 0.1), 0.5, 0.5, PLUM, step=9)
    for x in (-5.4, 5.6):
        s.loose('barril', (x * 1.15, 0, 3.0), 0.4)
    s.loose('barril', (7.8, 0, 3.4), 0.4)


def bookshop(s):
    c = s.c
    w, d, h = 14.0, 11.0, 7.2
    s.pivot = -d / 2
    plinth(c, w, d, 0.95)
    body(c, w, d, 0.3, h + 0.6, MINT)
    belt(c, w, d, h - 0.2, IVORY, 0.7, 0.4)
    belt(c, w, d, 0.95, IVORY, 0.4)
    puff(c, (w + 1.0, 0.5, d + 1.0), (0, h + 0.5, -d / 2), PLUM, 0.2, n=3)
    book(c, (0, h + 3.0, -d / 2 + 1.6), 16.5, 10.5, RED, IVORY, 0.5)
    for x in (-4.2, 4.2):
        plank(c, (x, h + 0.9, -d + 2.4), (x, h + 5.2, -d + 2.6), 0.8, 0.8, PLUM)
    entrance(s, 0, 3.0, 4.4, leaf=BLUE)
    for x in (-4.6, 4.6):
        window(c, x, 1.9, 3.3, 3.4, IVORY, 'flat', bars=(2, 1), sill=PLUM)
        glow_front(s, [(x, 3.2, 0)], 380)
    for sx in (-1, 1):
        with c.at(sx * w / 2, 0, -d / 2, sx * math.pi / 2):
            window(c, 0, 2.2, 2.6, 3.2, IVORY, sill=PLUM)
    for q, (m, ww) in enumerate(((RED, 2.4), (CORN, 2.1), (BLUE, 1.8))):
        puff(c, (ww, 0.5, 1.6), (6.9 + 0.1 * q, 0.02 + q * 0.5, 2.0), m, 0.1, seg=1, yaw=0.3 - q * 0.35)
        puff(c, (ww - 0.12, 0.3, 1.62), (6.9 + 0.1 * q, 0.12 + q * 0.5, 2.04), IVORY, 0.04, seg=1, n=1, yaw=0.3 - q * 0.35)
    s.solid((w, h + 2, d), (0, 0, -d / 2))
    s.lamp((0, h + 7.5, 3.0), 900, (0, h + 3, -3), 110)


def trio(hub, angle, looks, seed=0):
    for q, look_ in enumerate(looks):
        k = q - 1
        lean = (0.42, -0.2, -0.38)[q] * (1 if seed % 2 == 0 else -0.8)
        a = angle + k * 4.35
        floors, tall, rise, wall, second, roof, leaf, boxes = look_
        s = Site(hub, f'sobrado{int(angle)}', a, RING + (0.5, 0.0, 0.7)[q], seed=int(angle) + q, lean=(lean, 0.0), flare=0.0)
        townhouse(s, 7.0, 9.5, floors, tall, rise, wall, second, roof, leaf=leaf, boxes=boxes, hoist=q == 1, over=0.75)
        if q != 1:
            smoke(s, chimney(s.c, 1.7, -5.6, 0.3 + floors * tall + 1.0, 0.3 + floors * tall + rise * 0.96, 0.9))
        s.done()


def bakery(s):
    cottage(s, 13.5, 11.5, 6.8, 6.6, CREAM, GRAPE, IVORY, BARN, SKY, low=CORN, attic=0, chim=-1, door_w=3.0)
    c = s.c
    donut(c, (0, 12.9, 1.0), 3.1, 1.45)
    for x in (-1.4, 1.4):
        plank(c, (x, 8.4, 0.2), (x * 1.2, 10.4, 0.8), 0.5, 0.5, PLUM, step=9)
    s.lamp((0, 11.6, 5.0), 900)


def bulb_house(s):
    r = 5.2
    c = s.c
    s.pivot = -r
    n = 20
    with c.at(0, 0, -r):
        c.lathe(smooth_path([(r * 1.1, 0.2), (r * 1.0, 3.0), (r * 0.98, 6.0), (r * 1.08, 8.2)], 3), PEACH, n)
        c.lathe([(r * 1.26, 0.0), (r * 1.26, 0.6), (r * 1.18, 0.9), (r * 1.04, 1.0)], LILAC, n)
        torus(c, (0, 8.3, 0), r * 1.1, 0.5, IVORY, n, 7, (0, 1, 0))
        c.lathe([(r * 1.1, 8.4), (r * 0.74, 9.5), (r * 0.66, 9.7)], PLUM, n)
        for q in range(4):
            torus(c, (0, 9.9 + q * 0.72, 0), r * (0.66 - q * 0.02), 0.42, (GOLD, STEEL)[q % 2], n, 7, (0, 1, 0))
        t = np.linspace(-0.98, math.pi / 2, 11)
        c.lathe(np.vstack([[(r * 0.58, 12.6)], np.stack([np.cos(t) * 5.0 + 1e-3, 17.3 + np.sin(t) * 5.0], 1)]), GLOW, 24)
        for q in range(6):
            a = q * TAU / 6 + 0.3
            sausage(c, [(math.sin(a) * 6.1, 17.3 + 3.2, math.cos(a) * 6.1), (math.sin(a) * 7.6, 17.3 + 4.4, math.cos(a) * 7.6)], 0.26, YELLOW, 7)
    for a in (-0.85, 0.85):
        with c.at(0, 0, -r, yaw=a):
            window(c, 0, 2.6, 2.1, 3.0, IVORY, z=r * 1.0, sill=PLUM, box_=HONEY)
        s.lamp((math.sin(a) * (r + 1.7), 3.6, math.cos(a) * (r + 1.7) - r), 300)
    entrance(s, 0, 2.9, 4.0, z=0.12, leaf=GREEN)
    s.lamp((0, 17.3, 3.2), 5200)
    s.lamp((0, 13.0, 2.4), 1500)
    s.drum(r * 1.1, 9, (0, 0, -r))


def ferris(hub, angle=245.0):
    s = Site(hub, 'roda', angle, RING + 5.5, seed=8)
    c = s.c
    high, r = 14.6, 11.4
    for z in (-2.3, 2.3):
        for x in (-1, 1):
            plank(c, (x * 6.4, 0, z * 1.5), (x * 0.4, high + 0.4, z), 1.0, 0.8, BARN, step=5, grow=0.72)
        plank(c, (-4.4, 4.6, z * 1.36), (4.4, 4.6, z * 1.36), 0.6, 0.5, IVORY, step=9)
        for x in (-1, 1):
            puff(c, (2.0, 0.8, 2.0), (x * 6.4, 0, z * 1.5), LILAC, 0.25)
    c.tube([(0, high, -2.9), (0, high, 2.9)], 0.62, GOLD, 12)
    puff(c, (4.6, 0.42, 3.6), (0, 0, 3.9), HONEY, 0.15)
    for x in (-3.4, 3.4):
        puff(c, (0.7, 1.5, 3.0), (x, 0, 4.2), IVORY, 0.2)
    house_ = (6.9, 3.6)
    puff(c, (2.6, 3.0, 2.4), (house_[0] + 2.2, 0, house_[1]), SKY, 0.3, foot=True)
    with c.at(house_[0] + 2.2, 0, house_[1]):
        c.lathe([(0.02, 4.6), (1.0, 3.9), (2.1, 3.0), (2.15, 2.8)], RED, 10)
        window(c, 0, 1.2, 1.2, 1.2, IVORY, 'flat', 1.2, 0.2, 0.24)
    cabins = [{'shape': 'ball', 'at': [round(-math.sin(q * TAU / 10) * 11.5, 3), round(math.cos(q * TAU / 10) * 11.5, 3), 0], 'radius': 1.8} for q in range(10)]
    s.mover('roda', ['roda'], 'spin', (0, high, 0), axis='z', speed=0.16, steady=True, waits=[6.6, 4.4], solid=cabins)
    s.solid((3.0, 9, 5.4), (-5.4, 0, 0))
    s.solid((3.0, 9, 5.4), (5.4, 0, 0))
    s.solid((2.6, 3, 2.4), (house_[0] + 2.2, 0, house_[1]))
    s.pool(0, 6.5, 1500, 5.4, 140)
    s.lamp((0, high, 5.5), 2600)
    s.done()


def ferris_wheel(hub, r=11.4):
    c = Clay(23)
    for z in (-1.05, 1.05):
        torus(c, (0, 0, z), r, 0.34, IVORY, 40, 6)
        torus(c, (0, 0, z), r * 0.42, 0.2, IVORY, 24, 5)
    colors = (RED, YELLOW, BLUE, GREEN, RED, YELLOW, BLUE, GREEN, RED, YELLOW)
    n = 10
    for q in range(n):
        a = q * TAU / n
        with c.at(roll=a):
            for z in (-1.05, 1.05):
                plank(c, (0, 0.6, z), (0, r, z), 0.3, 0.26, IVORY, step=9)
            c.tube([(0, r, -1.1), (0, r, 1.1)], 0.18, IRON, 7)
            bead(c, (0, r + 0.1, 0), 1.75, colors[q], 14, 8)
            torus(c, (0, r + 0.1, 0), 1.76, 0.2, IVORY, 18, 5, (1, 0, 0))
            c.disc(0.3, (0, r * 0.71, 1.2), GLOW, 8)
            c.disc(0.36, (0, r, 1.42), GLOW, 8)
    for z, f in ((1.3, 1), (-1.3, -1)):
        c.disc(1.5, (0, 0, z), RED, 18, (0, 0, f))
        torus(c, (0, 0, z), 1.5, 0.22, GOLD, 18, 5)
        star(c, (0, 0, z + f * 0.12), 1.0, YELLOW, 0.3)
    c.tube([(0, 0, -1.3), (0, 0, 1.3)], 1.4, RED, 14)
    hub.proto('roda', c, reach=900)


def mushrooms(s, roofs=(RED, GRAPE, CORN)):
    s.pivot = -4
    mushroom(s, 3.4, 5.4, 6.4, 4.8, roof=roofs[0], leaf=GREEN, z=-4.4, x=-0.6, lean=0.04)
    mushroom(s, 2.1, 3.4, 3.9, 3.0, roof=roofs[1], leaf=BARN, z=-1.4, x=7.0, lean=-0.08, dots=7)
    mushroom(s, 1.5, 2.2, 2.7, 2.1, roof=roofs[2], leaf=BLUE, z=0.0, x=-6.4, lean=0.1, dots=6)
    s.pool(0, 2.0, 700)


def pencil_house(s):
    cottage(s, 12.5, 11.0, 6.8, 8.0, MILK, TILE, IVORY, SKY, CORN, low=None, chim=0, attic=2.4, door_w=2.8)
    pencil(s.c, (7.4, 0.3, -1.6), (10.0, 17.2, -2.6), 1.15, YELLOW)
    puff(s.c, (3.4, 1.6, 3.4), (7.6, 0, -1.8), RED, 0.4)
    s.solid((3.0, 8, 3.0), (7.9, 0, -1.8))


def arcade(s):
    c = s.c
    w, d, h = 13.0, 11.0, 9.4
    s.pivot = -d / 2
    plinth(c, w, d, 0.9)
    body(c, w, d, 0.3, h, INDIGO, 1.2)
    belt(c, w, d, h - 0.5, CORN, 0.9, 0.5)
    belt(c, w, d, 5.2, CORN, 0.45, 0.3)
    puff(c, (w + 0.4, 0.5, d + 0.4), (0, h, -d / 2), GRAPE, 0.2, n=3)
    entrance(s, 0, 3.4, 4.2, leaf=RED, trim=CORN)
    for x in (-4.4, 4.4):
        window(c, x, 1.6, 2.8, 2.9, CORN, 'flat', bars=(1, 1), sill=None)
        glow_front(s, [(x, 3.0, 0)], 360)
    for q, m in enumerate((RED, YELLOW, GREEN, SKY, RED, YELLOW, GREEN)):
        k = -4.5 + q * 1.5
        puff(c, (1.1, 1.1, 0.4), (k, 6.4 + 0.75 * (q % 2), 0.05), m, 0.12, seg=1)
    gamepad(c, (0, h + 3.7, -1.2), 9.4, IVORY, 0, -0.12, 0.06)
    for x in (-1.8, 1.8):
        plank(c, (x, h + 0.2, -2.2), (x, h + 3.0, -1.6), 0.6, 0.6, PLUM, step=9)
    s.solid((w, h + 4, d), (0, 0, -d / 2))
    s.lamp((0, h + 1.0, 3.6), 1200)


def round_tower(s):
    tower(s, 5.0, 15.5, 12.0, MILK, INDIGO, IVORY, PLUM, BARN)


def stripe_tower(s):
    tower(s, 4.6, 18.0, 10.5, IVORY, TILE, IVORY, PLUM, BLUE, (-1.5, 0.4), stripes_=RED, flag=YELLOW)


def phones_house(s):
    cottage(s, 13.0, 11.5, 7.2, 7.8, PEACH, INDIGO, IVORY, PLUM, CORN, low=None, attic=2.4, chim=0)
    headphones(s.c, (0, 12.0, 0.8), 5.6, IVORY, RED)
    s.lamp((0, 13.5, 4.6), 700)


def shell(s):
    c = s.c
    r = 9.0
    s.pivot = -4
    n = 9
    for q, m in enumerate((RED, IVORY, YELLOW, IVORY, SKY)):
        k = r - q * 0.75
        t = np.linspace(0, math.pi, 17)
        z = -q * 1.7 - 0.4
        path = np.stack([np.cos(t) * k, np.sin(t) * k * 1.0 + 0.9, np.full(17, z)], 1)
        c.rail(path, 1.75, 1.0, m, unit(path - (0, 0.9, z)), 0.3, caps=(True, True))
    k = r - 3.4
    t = np.linspace(0, math.pi, 15)
    c.face(np.stack([np.cos(t) * k, np.sin(t) * k + 0.9, np.full(15, -8.0)], 1), INDIGO, (0, 0, 1))
    star(c, (0, 5.0, -7.7), 2.0, YELLOW, 0.5)
    puff(c, (r * 2 + 1.2, 0.95, 9.5), (0, 0, -4.0), HONEY, 0.3, n=3)
    for q in range(3):
        puff(c, (4.4, 0.32, 0.9), (0, 0.63 - q * 0.31, 1.0 + q * 0.6), PLUM, 0.1, seg=1)
    drums(c, (0, 0.95, -4.2))
    note(c, (-r - 1.6, 5.4, -1.0), 1.7, INK, 0.25)
    note(c, (r + 1.7, 7.0, -1.4), 1.4, RED, -0.25)
    for x in (-1, 1):
        plank(c, (x * (r + 1.4), 0, -1.2), (x * (r + 1.5), 5.4 if x < 0 else 7.0, -1.2), 0.32, 0.32, PLUM, step=9)
        puff(c, (1.9, 3.2, 1.8), (x * 7.2, 0.95, -1.4), INK, 0.25, foot=True)
        c.disc(0.66, (x * 7.2, 1.95, -0.48), IRON, 14)
        torus(c, (x * 7.2, 1.95, -0.48), 0.66, 0.1, GOLD, 14, 5)
        c.disc(0.42, (x * 7.2, 3.3, -0.48), IRON, 12)
        torus(c, (x * 7.2, 3.3, -0.48), 0.42, 0.08, GOLD, 12, 5)
    s.solid((r * 2 + 1.2, 0.95, 9.0), (0, 0, -4.2), surface='wood')
    s.solid((r * 2, 9, 1.2), (0, 0, -8.6))
    s.solid((1.6, 8, 8), (-r, 0, -4))
    s.solid((1.6, 8, 8), (r, 0, -4))
    s.lamp((0, 8.2, -2.6), 2600, (0, 1, -4), 130)
    s.pool(0, 4.0, 1300, 5.0, 140)
    s.point('sound', (0, 2, -3), kind='music', radius=26)


def drums(c, at):
    with c.at(*at):
        with c.at(0, 1.25, 0, 0, math.pi / 2):
            c.lathe([(1.15, -0.8), (1.25, -0.7), (1.25, 0.7), (1.15, 0.8)], RED, 18)
            c.disc(1.15, (0, 0.8, 0), IVORY, 18, (0, 1, 0))
        for x, y, z, r, h in ((-0.85, 2.35, 0.1, 0.62, 0.6), (0.85, 2.35, 0.1, 0.62, 0.6), (-2.0, 0.75, 0.5, 0.72, 0.8), (2.0, 0.65, 0.5, 0.86, 1.1)):
            with c.at(x, y, z, 0, 0.28):
                c.lathe([(r * 0.96, 0), (r, 0.05), (r, h - 0.05), (r * 0.96, h)], RED, 14)
                c.disc(r * 0.96, (0, h + 0.01, 0), IVORY, 14, (0, 1, 0))
                torus(c, (0, h, 0), r, 0.06, GOLD, 14, 5, (0, 1, 0))
            c.tube([(x, 0, z), (x, y + 0.1, z)], 0.07, IRON, 6)
        for x, y in ((-2.4, 3.4), (2.5, 3.6)):
            c.tube([(x, 0, -0.2), (x, y, -0.2)], 0.06, IRON, 6)
            with c.at(x, y, -0.2, 0, 0.25, 0.12):
                c.lathe([(0.001, 0.12), (0.2, 0.08), (0.95, -0.03), (0.001, -0.02)], GOLD, 16)


def camera_house(s):
    cottage(s, 12.0, 11.0, 6.4, 5.6, MILK, INDIGO, IVORY, BARN, BLUE, low=SKY, attic=0, chim=0, dip=0.4)
    camera(s.c, (0, 10.0, -2.4), 7.4, INK, 0.0, 0.06, -0.06)
    puff(s.c, (4.6, 1.2, 3.6), (0, 9.2, -2.6), PLUM, 0.3)
    s.lamp((0, 11.8, 5.2), 900)


def ice_house(s):
    cottage(s, 13.0, 11.0, 6.6, 6.4, MILK, TILE, IVORY, SKY, BLUE, low=MINT, attic=0, chim=0)
    icecream(s.c, (0, 15.0, 0.6), 2.1, -0.12)
    for x in (-1.2, 1.2):
        plank(s.c, (x * 1.6, 8.0, 0.2), (x * 0.7, 11.5, 0.6), 0.45, 0.45, PLUM, step=9)
    s.lamp((0, 13.0, 5.4), 1000)


def teapot(s):
    c = s.c
    s.pivot = -7
    n = 24
    with c.at(0, 0, -7.0):
        c.lathe([(5.4, 0.0), (5.4, 0.55), (5.1, 0.8)], LILAC, n)
        t = np.linspace(-1.05, 1.0, 10)
        c.lathe(np.stack([np.cos(t) * 7.4, 5.9 + np.sin(t) * 5.9], 1), SKY, n)
        torus(c, (0, 5.6, 0), 7.34, 0.4, IVORY, n, 6, (0, 1, 0))
        top = 5.9 + math.sin(1.0) * 5.9
        torus(c, (0, top, 0), 4.15, 0.5, IVORY, n, 7, (0, 1, 0))
        dome(c, (0, top, 0), 4.0, RED, n, 5, (1, 0.55, 1))
        bead(c, (0, top + 2.7, 0), 0.95, GOLD, 12, 8)
        sausage(c, [(6.2, 4.0, 0), (8.6, 5.4, 0), (9.4, 8.0, 0), (11.2, 10.2, 0)], [1.7, 1.25, 0.95, 0.85], SKY, 12, (True, False))
        torus(c, (11.15, 10.15, 0), 0.86, 0.26, IVORY, 14, 6, (0.62, 0.78, 0))
        t = np.linspace(-1.5, 1.6, 11)
        path = np.stack([-6.4 - np.cos(t) * 3.4, 6.2 + np.sin(t) * 3.1, np.zeros(11)], 1)
        c.rail(path, 1.0, 1.0, IVORY, (0, 0, 1), 0.3)
        for a in (-0.72, 0.72):
            with c.at(yaw=a):
                window(c, 0, 3.0, 2.2, 2.2, IVORY, 'round', 7.0)
    entrance(s, 0, 3.0, 4.2, z=-0.3, leaf=BARN)
    for x in (-5.0, 5.0):
        s.lamp((x, 4.2, 0.4), 320)
    smoke(s, (11.7, 10.9, -7.0), 0.8)
    s.drum(7.2, 11, (0, 0, -7))


def farm(s):
    barn(s, 15, 12.5, 6.2, 7.0, BARN, STRAW, IVORY, IVORY, CHALK)
    for x, z in ((-8.4, 2.0), (-9.6, 3.6), (8.6, 2.2)):
        s.loose('barril', (x, 0, z))


def post_office(s):
    cottage(s, 12.6, 11.0, 6.8, 6.6, CREAM, TILE, IVORY, SKY, BLUE, low=SKY, attic=0, chim=1)
    envelope(s.c, (0, 10.2, 1.2), 7.0, 4.8, IVORY, RED, 0, -0.08)
    for x in (-1.6, 1.6):
        plank(s.c, (x, 8.0, 0.2), (x, 10.4, 1.0), 0.45, 0.45, PLUM, step=9)
    s.lamp((0, 11.5, 5.4), 850)
    x, z = 8.6, 3.0
    s.c.tube([(x, 0, z), (x, 1.5, z)], 0.24, PLUM, 8)
    with s.c.at(x, 1.4, z):
        t = np.linspace(0, math.pi, 9)
        shape = np.vstack([np.stack([np.cos(t) * 0.75, 0.75 + np.sin(t) * 0.75], 1), [(-0.75, 0.0), (0.75, 0.0)]])
        s.c.loft([np.c_[shape, np.full(len(shape), e)] for e in (-1.1, 1.1)], RED)
        plank(s.c, (0.82, 0.6, 0.2), (0.82, 1.7, 0.2), 0.22, 0.14, YELLOW, (1, 0, 0), step=9)
    s.solid((1.6, 3, 2.4), (x, 0, z))


HOMES = [
    (3, 4.0, 6.6, CREAM, PEACH, INDIGO, BARN, HONEY),
    (4, 3.7, 7.4, SKY, MILK, TILE, CORN, None),
    (3, 3.7, 6.0, CORN, CREAM, GRAPE, GREEN, HONEY)
]
MORE = [
    (3, 3.8, 6.4, MINT, MILK, TILE, RED, HONEY),
    (3, 4.2, 7.8, PEACH, CREAM, GRAPE, BLUE, HONEY),
    (4, 3.6, 6.0, MILK, SKY, INDIGO, BARN, None)
]
LAST = [
    (4, 3.7, 6.6, BRICK, CREAM, INDIGO, GREEN, None),
    (3, 4.0, 6.2, CREAM, MINT, GRAPE, BARN, HONEY),
    (3, 3.7, 7.6, SKY, CREAM, TILE, CORN, HONEY)
]


def ring(hub):
    ferris_wheel(hub)
    house(hub, 'oficina', 193, garage, flare=0.03)
    house(hub, 'livraria', 206, bookshop, flare=0.05)
    house(hub, 'moinho', 220.6, windmill, radius=RING + 1.0)
    trio(hub, 232.8, HOMES)
    ferris(hub, 246)
    house(hub, 'padaria', 258.4, bakery, lean=(0.2, 0.0), flare=0.05)
    house(hub, 'ideia', 281.4, bulb_house)
    house(hub, 'relogio', 293.6, clock_tower, lean=(-0.12, 0.0))
    house(hub, 'foguete', 307, rocket)
    house(hub, 'cupula', 320.5, observatory)
    house(hub, 'cogumelos', 334, mushrooms)
    house(hub, 'lapis', 347, pencil_house, flare=0.05)
    house(hub, 'fliperama', 13.6, arcade, flare=0.06)
    house(hub, 'torre', 26, round_tower, lean=(0.2, 0.0))
    house(hub, 'fones', 38.6, phones_house, flare=0.05)
    trio(hub, 51.6, MORE, 1)
    house(hub, 'concha', 65, shell)
    house(hub, 'retrato', 78.4, camera_house, flare=0.05)
    house(hub, 'sorvete', 101.6, ice_house, flare=0.05)
    trio(hub, 115, LAST)
    house(hub, 'listrada', 128, stripe_tower, lean=(-0.15, 0.0))
    house(hub, 'celeiro', 141, farm, flare=0.04)
    house(hub, 'bule', 154.4, teapot)
    house(hub, 'correio', 167, post_office, flare=0.05)
