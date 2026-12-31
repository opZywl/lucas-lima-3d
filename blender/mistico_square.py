from mistico_ground import *
from natal_market import awning, counter, heap, basket, shelf, mug, valance

BOOK = (258.6, -69.45)
FRONT = facing_to(*BOOK, 247.5, -73.5)
OPEN = 0.42


def page_curve(w, bulge=0.34, n=9, side=1, wide=0.0):
    t = np.linspace(0, 1, n)
    x = side * (0.05 + t * w)
    z = bulge * np.sin(math.pi * np.clip(t, 0, 1) ** 0.62) * np.exp(-t * 1.1) * 1.5
    return x, z


def leaf(v):
    c = Clay(921)
    w, h = 2.45, 3.45
    n = 9
    t = np.linspace(0, 1, n)
    z = 0.05 + t * w
    x = 0.26 * np.sin(t * math.pi * 0.9) ** 1.3
    grid = np.stack([np.stack([x + 0.05 * np.sin(q * 2.1), np.full(n, q * h), z], 1) for q in np.linspace(0, 1, 4)])
    for s in (-1, 1):
        c.sheet(grid + (s * 0.012, 0, 0), CREAM, (s, 0, 0))
        for q in range(9):
            y = h * (0.86 - q * 0.085)
            a, b = 0.14, 0.9 if q % 4 != 3 else 0.55
            k = np.linspace(a, b, 5)
            line = np.stack([np.interp(k, t, x) + 0.05 * math.sin(y / h * 2.1) + s * 0.026, np.full(5, y), 0.05 + k * w], 1)
            c.sheet(np.stack([line, line + (0, 0.075, 0)]), PLUM if q == 0 else 'cloth_blue', (s, 0, 0))
    v.proto('folha', c, reach=240)


def book(v):
    s = Lot(v, 'livro', BOOK, FRONT, 920, y=v.terrain.height(*BOOK) + 0.05)
    c = s.c
    rim = lambda r, y, n=26, wob=0.0: np.stack([np.sin(np.linspace(0, TAU, n, endpoint=False)) * r, np.full(n, y), np.cos(np.linspace(0, TAU, n, endpoint=False)) * r], 1)
    c.loft([rim(3.3, -0.1), rim(3.3, 0.22), rim(3.22, 0.3)], BLOCKS, True, (False, True))
    base = Storey(0.3, 1.1, 5.4, 4.6, ROCKS, power=2.4)
    boulders(c, base, 0.72, ROCKS, 1.0, 0.13)
    c.loft([base.at(np.linspace(0, 1, 26, endpoint=False), 0.28, -0.1), base.at(np.linspace(0, 1, 26, endpoint=False), 1.0, -0.12)], ROCKS, True, (False, False))
    top = Storey(1.0, 1.24, 6.3, 5.3, BLOCKS, power=2.4)
    u = np.linspace(0, 1, 32, endpoint=False)
    c.loft([top.at(u, 1.0, -0.12), top.at(u, 1.06), top.at(u, 1.2), top.at(u, 1.26, -0.08)], BLOCKS, True, (True, True))
    y0 = 1.26
    w, h = 2.75, 3.85
    for side in (-1, 1):
        with c.at(0, y0, -0.5, yaw=-side * OPEN):
            c.box((w, h, 0.16), (side * (w / 2 + 0.12), 0, -0.12), PLUM, c=0.05)
            for x, y in ((w - 0.02, 0.14), (w - 0.02, h - 0.14)):
                c.box((0.5, 0.5, 0.24), (side * x, y - 0.25, -0.12), BRASS, c=0.08)
            x, z = page_curve(w - 0.28, side=side)
            low, high = 0.14, h - 0.14
            g = np.stack([np.stack([x, np.full(len(x), y), z + 0.16], 1) for y in np.linspace(low, high, 4)])
            c.sheet(g, CREAM, (0, 0, 1))
            for y, way in ((low, -1), (high, 1)):
                c.sheet(np.stack([np.stack([x, np.full(len(x), y), z + 0.16], 1), np.stack([x, np.full(len(x), y), np.full(len(x), -0.05)], 1)]), 'cloth_white', (0, way, 0))
            c.sheet(np.array([[(float(x[-1]), y, z_) for z_ in (-0.05, float(z[-1]) + 0.16)] for y in (low, high)]), 'cloth_white', (side, 0, 0))
            for q in range(6):
                zz = lerp(-0.03, float(z[-1]) + 0.13, (q + 0.5) / 6)
                c.box((0.02, high - low - 0.06, 0.014), (float(x[-1]) + side * 0.004, low + 0.03, zz), PALEWOOD, c=0.0)
    c.tube([(0, y0, -0.62), (0, y0 + h, -0.62)], 0.26, INDIGO, 10, caps=(True, True))
    for q in range(4):
        c.lathe_at((0, y0 + 0.4 + q * 0.95, -0.62), [(0.27, -0.09), (0.33, 0), (0.27, 0.09)], BRASS, 10)
    c.tube(smooth_path([(0.12, y0 + h - 0.1, -0.35), (0.3, y0 + h + 0.28, 0.1), (0.36, y0 + h - 0.3, 0.62), (0.3, y0 + 1.6, 0.72), (0.5, y0 + 0.5, 0.75), (0.7, y0 + 0.02, 1.2), (0.6, y0 - 0.4, 2.7)], 3), 0.07, 'cloth_red', 5, out=None)
    def on_page(side, x, y, z):
        m = frame(0, y0, -0.5, -side * OPEN)
        return tuple(float(q) for q in np.array((x, y, z)) @ m[:3, :3].T + m[:3, 3])
    s.screen('livro da praca', on_page(1, 1.62, 1.98, 0.44), 1.98, 2.5, -OPEN, kind='project', index=0, style='paper', glow=0.55)
    s.text('ONCE UPON\nA TIME THERE\nWAS A BUG.||ERA UMA VEZ\nUM BUG.', on_page(-1, -1.52, 2.62, 0.46), OPEN, size=0.42, color='#4a2a6a', width=2.0)
    s.text('IT BECAME A FEATURE\nAND LIVED HAPPILY\nEVER AFTER.||ELE VIROU FUNCIONALIDADE\nE VIVEU FELIZ PARA SEMPRE.', on_page(-1, -1.52, 1.35, 0.46), OPEN, size=0.2, color='#6b4a7c', width=1.95)
    with c.at(*on_page(-1, -1.52, 0.5, 0.42), OPEN):
        star(c, (-0.62, 0.02, 0.03), 0.16, AMBER, 0.2)
        star(c, (0.62, 0.02, 0.03), 0.16, AMBER, 0.2)
        moon(c, (0, 0.04, 0.03), 0.24, 'cloth_blue', 0.12)
    for side in (-1, 1):
        p = on_page(side, side * 1.5, 2.05, -0.215)
        with c.at(*p, -side * OPEN + math.pi):
            if side > 0:
                ring_ = np.linspace(0, TAU, 25)
                c.tube(np.stack([np.cos(ring_) * 0.95, np.sin(ring_) * 0.95, np.full(25, 0.02)], 1), 0.06, BRASS, 5, caps=(False, False))
            else:
                star(c, (0, 0, 0.02), 0.85, STARRY, 0.16)
                for q in range(5):
                    a = q * TAU / 5 + 0.9
                    star(c, (math.cos(a) * 1.05, math.sin(a) * 1.35, 0.02), 0.2, BRASS, 0.2, roll=q)
    s.text('{.}', on_page(1, 1.5, 2.05, -0.23), -OPEN + math.pi, size=0.95, color='#ffd773', width=1.8, glow=1.4)
    for q, (phase, angle, period) in enumerate(((0.0, 1.02, 9.0), (2.4, 0.9, 13.0))):
        s.mover(f'folha {q}', ['folha'], 'swing', (0, y0 + 0.16 + q * 0.03, -0.32), 0.0, axis='y', angle=angle, period=period, phase=phase)
    s.drum(3.3, 0.36, (0, -0.1, 0), 'stone')
    s.solid((6.0, 1.2, 4.8), (0, 0.1, 0), surface='stone')
    s.solid((5.6, 3.9, 1.2), (0, y0, -0.2))
    for x, z in ((-2.5, 1.6), (2.5, 1.6)):
        c.lathe_at((x, y0, z), [(0.2, 0), (0.24, 0.05), (0.1, 0.1), (0.09, 0.34), (0.02, 0.36)], CREAM, 9)
        ball_(c, (x, y0 + 0.46, z), 0.1, 'glow_fire', 7, 5)
        s.lamp((x, y0 + 0.95, z + 0.1), 24, AMBERLIGHT, 0.25)
    with c.at(2.35, y0, 0.6, yaw=0.4):
        c.lathe([(0.02, 0), (0.24, 0.0), (0.27, 0.12), (0.16, 0.3), (0.1, 0.34), (0.13, 0.4)], INDIGO, 10)
        c.tube(smooth_path([(0, 0.3, 0), (0.1, 0.9, 0.0), (0.36, 1.4, 0.04), (0.72, 1.62, 0.02)], 3), [0.03, 0.06, 0.1, 0.13, 0.15, 0.14, 0.12, 0.08, 0.05, 0.02], 'cloth_blue', 5)
    cat(c, (-1.9, y0, 1.25), 0.5, 1.15)
    s.lamp((0, y0 + 2.8, 4.2), 52, AMBERLIGHT, 0.7, aim=(0, y0 + 1.8, 0))
    s.lamp((0, y0 + 2.0, -2.6), 40, VIOLET, 0.7)
    s.point('panel', (0, 0, 5.4), panel={'kind': 'projects'}, radius=5.2)
    s.point('perch', (-2.0, y0 + h, -1.35), 0.0, kind='owl')
    s.point('perch', (2.0, y0 + h, -1.35), 0.0, kind='owl')
    s.point('books', (0, y0 + h + 1.2, 0), radius=5.0, height=4.0, count=7)
    s.done()
    return s


def well(v, x, z):
    s = Lot(v, 'poco', (x, z), facing_to(x, z, *SQUARE), 930)
    c = s.c
    r = 1.25
    wall = Storey(-0.3, 0.85, r * 2, r * 2, ROCKS, power=2.0)
    boulders(c, wall, 1.15, ROCKS, 0.8, 0.14, rows=2)
    n = 24
    b = np.linspace(0, TAU, n + 1)
    hoop_ = lambda q, h: np.stack([np.sin(b) * q, np.full(n + 1, h), np.cos(b) * q], 1)
    c.sheet(np.stack([hoop_(r + 0.12, 0.78), hoop_(r + 0.14, 0.95), hoop_(r - 0.24, 0.95), hoop_(r - 0.28, 0.55)]), BLOCKS, (0, 1, 0))
    c.face(hoop_(r - 0.26, 0.66)[:-1], MIDNIGHT, (0, 1, 0))
    rng = random.Random(3)
    for q in range(12):
        a, k = q * 2.4, (r - 0.42) * math.sqrt((q + 0.5) / 12)
        star(c, (math.sin(a) * k, 0.7 + 0.03 * (q % 3), math.cos(a) * k), rng.uniform(0.07, 0.15), STARRY, 0.3, pitch=-math.pi / 2, roll=q)
    for sx in (-1, 1):
        c.rail(smooth_path([(sx * 1.32, -0.2, 0), (sx * 1.42, 1.2, 0), (sx * 1.26, 2.45, 0)], 3), 0.22, 0.22, TIMBER, (0, 0, 1), 0.04)
    c.tube([(-1.4, 1.95, 0), (1.4, 1.95, 0)], 0.1, TIMBER, 8, caps=(True, True))
    c.tube(np.stack([np.linspace(-0.5, 0.5, 40), 1.95 + np.cos(np.linspace(0, 8 * TAU, 40)) * 0.12, np.sin(np.linspace(0, 8 * TAU, 40)) * 0.12], 1), 0.03, 'rope', 4)
    c.tube([(0.1, 1.85, 0.1), (0.1, 1.42, 0.1)], 0.025, 'rope', 4)
    c.lathe_at((0.1, 1.02, 0.1), [(0.02, 0), (0.2, 0.0), (0.26, 0.4), (0.22, 0.4), (0.18, 0.1)], PALEWOOD, 10)
    star(c, (0.1, 1.46, 0.1), 0.24, STARRY, 0.4)
    c.tube([(1.4, 1.95, 0), (1.62, 1.95, 0), (1.62, 1.65, 0), (1.86, 1.65, 0)], 0.04, IRONS, 5)
    hat = Hat(3.0, 2.4, 2.4, 2.5, (0.9, 0.3), 0.45, 0.3, wave=0.1, spin=1.2, power=3.0)
    hat.scales(c, TEAL, 6, 0.6, AMBER, 0.08, 0.09)
    hat.under(c, INKWOOD, 22, 0.2)
    hat.tassel(c, 'star', 0.26, 0.35)
    s.lamp((0, 1.35, 0), 45, AMBERLIGHT, 0.4)
    s.lamp((0, 1.2, 2.2), 22, VIOLET, 0.4)
    s.drum(r + 0.2, 1.2, (0, -0.2, 0))
    plaque(s, 'WISHES: 1 STAR EACH.\nNO REFUNDS.||PEDIDOS: 1 ESTRELA CADA.\nSEM DEVOLUÇÃO.', 0, 0.72, r + 0.22, 1.7, 0.5, INKWOOD, BRASS, size=0.15, glow=1.0)
    s.point('perch', (0, 4.6, 0), kind='owl')
    s.done()
    return s


def hatstall(v, name, x, z, seed, tones, title, goods, panel=None):
    yaw = facing_to(x, z, *SQUARE)
    y = v.terrain.height(x + math.sin(yaw) * 1.6, z + math.cos(yaw) * 1.6)
    s = Lot(v, name, (x, z), yaw, seed, y=y, flex=crook(5.5, 2.4, 0.04, (0.25 * (-1) ** seed, 0.1), 0.03))
    c = s.c
    half, deep, high = 1.7, 2.3, 2.75
    for sx in (-1, 1):
        for z_ in (0.0, -deep):
            c.rail(smooth_path([(sx * half, -0.5, z_), (sx * (half + 0.08), 1.2, z_), (sx * half, high, z_)], 2), 0.2, 0.2, TIMBER, (0, 0, 1), 0.04, caps=(False, False))
        with c.at(sx * half, 0, -deep / 2, yaw=sx * math.pi / 2):
            for w, face_ in ((0.04, 1), (-0.04, -1)):
                c.sheet(np.array([[(x_, y_, w) for x_ in (-deep / 2, 0, deep / 2)] for y_ in (-0.3, 1.1)]), PALEWOOD, (0, 0, face_), turned=True)
    with c.at(0, 0, -deep):
        c.sheet(np.array([[(x_, y_, 0.05) for x_ in np.linspace(-half, half, 4)] for y_ in (-0.3, 1.2, high)]), INKWOOD, (0, 0, 1), turned=True)
        c.sheet(np.array([[(x_, y_, -0.05) for x_ in np.linspace(-half, half, 4)] for y_ in (-0.3, 1.2, high)]), PALEWOOD, (0, 0, -1), turned=True)
    counter(c, half - 0.06, 0.05, PALEWOOD, (tones[1], tones[0]), 1.0, 0.7)
    hat = Hat(half * 2 + 0.1, deep + 0.1, high - 0.1, 3.2, (1.2 * (-1) ** seed, 0.5), 0.72, 0.3, wave=0.12, spin=seed, power=4.0, at=(0, -deep / 2))
    n = 30
    u = np.linspace(0, 1, n + 1)
    ts = np.linspace(0, 1, 9)
    for q in range(n):
        g = np.stack([hat.skin(np.full(2, t), np.array((u[q], u[q + 1]))) for t in ts])
        c.sheet(g, tones[q // 3 % 2], g[1, 0] - hat.spine.at(np.array(0.1)) + (0, 0.4, 0))
    hat.under(c, tones[1], 28, 0.1)
    hat.edge(c, BRASS, 0.05, 30)
    hat.tassel(c, 'star', 0.3, 0.4)
    goods(c, half)
    lantern_(c, (0, high - 0.62, -0.95), 0.22, ring=0.3)
    s.lamp((0, 1.95, -0.95), 50, AMBERLIGHT, 0.35)
    s.lamp((0, 2.2, 1.0), 34, AMBERLIGHT, 0.35)
    plaque(s, title, 0, high + 0.04, 0.66, 2.5, 0.5, INKWOOD, BRASS, size=0.3, tilt=-0.08)
    s.solid((half * 2 + 0.2, 3.0, deep + 0.2), (0, -0.4, -deep / 2))
    s.spot((0.35, 0, -1.25), 0.0, 'talk')
    if panel:
        s.point('panel', (0, 0, 2.6), panel={'kind': panel}, radius=2.6)
    s.spot((-0.6, 0, 1.25), math.pi + 0.3, 'listen')
    s.point('perch', (0, high + 1.75, -deep / 2), kind='owl')
    s.done()
    return s


def potions(c, half):
    tones = (MINTY, PINKY, STARRY, 'glow_ice', 'glow_fire', 'glow_volt')
    for q in range(7):
        x = lerp(-half + 0.35, half - 0.35, q / 6)
        k = 0.8 + 0.35 * ((q * 5) % 3) / 2
        m = tones[q % 6]
        if q % 2:
            c.lathe_at((x, 0.98, -0.18), [(0.02, 0), (0.15 * k, 0.02), (0.19 * k, 0.14 * k), (0.15 * k, 0.27 * k), (0.06 * k, 0.36 * k)], m, 10)
        else:
            c.lathe_at((x, 0.98, -0.18), [(0.02, 0), (0.17 * k, 0.01), (0.05 * k, 0.32 * k)], m, 10)
        c.lathe_at((x, 0.98 + 0.33 * k, -0.18), [(0.055 * k, 0), (0.05 * k, 0.14 * k), (0.085 * k, 0.16 * k), (0.02, 0.17 * k)], 'glass_clear', 8)
        ball_(c, (x, 0.98 + 0.53 * k, -0.18), 0.05, PALEWOOD, 6, 4)
    for y in (1.5, 1.98):
        shelf(c, half, y, -1.98, 0.42)
        for q in range(8):
            x = lerp(-half + 0.28, half - 0.28, q / 7)
            m = tones[(q * 2 + (y > 1.7)) % 6]
            c.lathe_at((x, y, -1.98), [(0.02, 0), (0.12, 0.02), (0.14, 0.12), (0.05, 0.24), (0.05, 0.31), (0.02, 0.32)], m, 8)


def owls_mail(c, half):
    for q in range(6):
        with c.at(lerp(-half + 0.3, half - 0.3, q / 5), 0.99, -0.2 - 0.06 * (q % 2), yaw=0.4 * (q % 3 - 1), pitch=-math.pi / 2 + 0.12):
            c.box((0.42, 0.28, 0.035), (0, 0, 0), (CREAM, 'cloth_white')[q % 2], c=0.01, along='x')
            ball_(c, (0, 0.14, 0.03), 0.045, ('cloth_red', 'cloth_blue')[q % 2], 7, 3)
    for y in (1.5, 1.98):
        shelf(c, half, y, -1.98, 0.42)
        for q in range(9):
            x = lerp(-half + 0.24, half - 0.24, q / 8)
            c.tube([(x, y + 0.05, -2.1), (x, y + 0.05 + 0.02 * (q % 2), -1.78)], 0.055, CREAM, 7, caps=(True, True))
            c.tube([(x, y + 0.05, -1.95), (x, y + 0.05, -1.91)], 0.062, ('cloth_red', 'cloth_blue', 'cloth_green')[q % 3], 7)


def sweets(c, half):
    tones = ('cloth_red', AMBER, PINKY, 'cloth_blue', MINTY)
    for q, x in enumerate((-1.2, -0.55, 0.1)):
        basket(c, x, 0.98, -0.2, 0.28, 0.16, 'thatch')
        heap(c, x, 1.06, -0.2, 0.1, None, 2, 6, tones[q:] + tones[:q])
    for q in range(3):
        x = 0.72 + q * 0.32
        c.tube([(x, 0.98, -0.2), (x, 1.42, -0.2)], 0.022, CREAM, 5)
        a = np.linspace(0, 2.4 * TAU, 30)
        k = np.linspace(0.16, 0.02, 30)
        c.tube(np.stack([x + np.cos(a) * k, 1.52 + np.sin(a) * k, np.full(30, -0.2)], 1), 0.028, tones[q], 5)
    for y in (1.5, 1.98):
        shelf(c, half, y, -1.98, 0.42)
        for q in range(7):
            x = lerp(-half + 0.3, half - 0.3, q / 6)
            c.lathe_at((x, y, -1.98), [(0.02, 0), (0.13, 0.0), (0.13, 0.24), (0.08, 0.28), (0.1, 0.33), (0.02, 0.36)], tones[(q + int(y > 1.7)) % 5], 9)


def signpost(v, x, z, tx, tz):
    s = Lot(v, 'placas', (x, z), facing_to(x, z, tx, tz), 960)
    c = s.c
    path = smooth_path([(0, -0.3, 0), (0.1, 1.2, 0), (-0.08, 2.5, 0), (0.06, 3.7, 0), (0, 4.4, 0)], 4)
    c.tube(path, np.linspace(0.19, 0.11, len(path)), TIMBER, 8, caps=(False, True))
    c.lathe([(0.6, -0.2), (0.62, 0.1), (0.42, 0.24), (0.2, 0.28)], ROCKS, 9)
    arms = (('HERE||AQUI', 4.0, 1, 0.09, 1.9, 'planks_yellow'), ('YESTERDAY||ONTEM', 3.35, -1, -0.12, 2.2, 'planks_blue'), ('MAYBE||TALVEZ', 2.72, 1, -0.07, 1.9, 'planks_red'), ('FOLLOW THE CAT||SIGA O GATO', 2.08, -1, 0.1, 2.6, 'planks_green'))
    for body, y, side, roll, w, m in arms:
        x0 = float(np.interp(y, path[:, 1], path[:, 0]))
        with s.k.at(x0, y, 0.2, 0.0, 0.0, 0.0):
            pts = [(-0.3 * side, -0.24, 0), (side * (w - 0.42), -0.24, 0), (side * w, 0, 0), (side * (w - 0.42), 0.24, 0), (-0.3 * side, 0.24, 0)]
            for z_, face_ in ((0.05, 1), (-0.05, -1)):
                s.k.face([(p[0], p[1], z_) for p in pts], m, (0, 0, face_))
            loop = np.array(pts + pts[:1], float)
            s.k.sheet(np.stack([loop + (0, 0, -0.05), loop + (0, 0, 0.05)]), INKWOOD, lambda g: g[0, 1] * (0, 1, 0) + (0, -1e-3, 0))
        s.text(body, (x0 + side * (w - 0.55) / 2, y, 0.262), size=0.3, color='#2b1c4a' if m == 'planks_yellow' else '#fff3dc', width=w - 0.55, glow=0.5)
        for sy in (-0.12, 0.12):
            c.stud((x0, y + sy, 0.25), 0.035, BRASS)
    cat(c, (0.0, 4.4, 0.0), 0.3, 1.2, INDIGO)
    s.drum(0.3, 4.4, (0, 0, 0), 'wood')
    s.point('perch', (0.9, 4.26, 0.2), kind='owl')
    s.done()
    return s


def plinth(v, name, x, z, spell, tx, tz):
    y = v.terrain.height(x, z)
    s = Lot(v, f'pedestal_{name}', (x, z), facing_to(x, z, tx, tz), 970 + len(name))
    c = s.c
    c.lathe([(1.24, -0.4), (1.26, 0.12), (1.14, 0.2), (0.98, 0.22), (0.92, 0.46), (0.96, 0.5), (0.9, 0.55), (0.01, 0.55)], BLOCKS, 20)
    c.lathe([(0.985, 0.27), (1.0, 0.3), (0.985, 0.38), (0.95, 0.42)], BRASS, 20)
    for q in range(6):
        a = q * TAU / 6
        star(c, (math.sin(a) * 0.97, 0.33, math.cos(a) * 0.97), 0.12, STARRY, 0.3, yaw=a)
    s.drum(1.0, 0.62, (0, -0.07, 0))
    s.v.point('wand', (x, y + 0.55, z), s.yaw + math.pi, spell=spell)
    s.done()
    return s


def square(v):
    leaf(v)
    book(v)
    well(v, 269.2, -66.6)
    hatstall(v, 'banca_pocoes', 263.0, -87.3, 941, ('cloth_blue', 'cloth_white'), 'POTIONS & PATCHES||POÇÕES & PATCHES', potions, 'stack')
    hatstall(v, 'banca_cartas', 268.3, -85.5, 942, ('cloth_red', 'cloth_white'), 'FLYING MAIL||CARTAS VOADORAS', owls_mail)
    hatstall(v, 'banca_doces', 272.0, -81.6, 943, ('cloth_green', 'cloth_white'), 'EXPLODING SWEETS||DOCES QUE ESTOURAM', sweets)
    signpost(v, 253.6, -64.8, 247.0, -72.0)
    plinth(v, 'praca', 265.6, -71.6, 'clone', 264.0, -78.0)
    seat(v, 255.6, -63.4, 262.0, 0.0, ('sit', 'sit'))
    seat(v, 266.4, -62.9, 285.0, 0.0, ('sit',))
    seat(v, 250.3, -65.3, 254.0, -73.0, ('read',))
    v.place('caldeirao', (260.0, v.terrain.height(260.0, -87.0), -87.0), 0.3, 1.0)
    v.lamp((260.0, v.terrain.height(260.0, -87.0) + 1.7, -86.6), MINTLIGHT, 34, 0.4)
    for x, z in ((247.4, -77.9), (271.2, -69.8), (273.9, -79.6), (258.9, -63.3), (247.6, -66.2)):
        post(v, x, z, *SQUARE, power=70, scale=1.05)
    for q, (x, z) in enumerate(((248.4, -64.6), (271.6, -67.6), (266.0, -86.6), (270.6, -84.0))):
        v.loose('abobora', (x, v.terrain.height(x, z) + 0.05, z), facing_to(x, z, *SQUARE), 1.0 + 0.12 * (q % 3))
    for q, (x, z) in enumerate(((252.6, -63.9), (265.4, -87.6), (274.6, -83.0))):
        v.loose('livrao_%d' % q, (x, v.terrain.height(x, z) + 0.05, z), q * 1.1, 1.0)
        v.loose('livrao_%d' % ((q + 1) % 3), (x + 0.05, v.terrain.height(x, z) + 0.31, z), q * 1.1 + 0.4, 1.0)
    for x, z in ((272.6, -84.4), (273.5, -84.0)):
        v.loose('barrica', (x, v.terrain.height(x, z) + 0.05, z), 0.3)
    for x, z in ((258.7, -88.5), (244.9, -65.0)):
        v.place('caixa_carta', (x, v.terrain.height(x, z), z), facing_to(x, z, *SQUARE), 1.1)
        yaw = facing_to(x, z, *SQUARE)
        v.point('letterbox', (x + math.sin(yaw) * 1.2, v.terrain.height(x, z) + 0.05, z + math.cos(yaw) * 1.2), yaw + math.pi)
    for q, (x, z) in enumerate(((257.3, -62.7), (264.5, -62.2), (267.4, -65.2), (271.0, -65.4), (261.2, -88.6), (266.0, -88.0))):
        v.place(('vaso_a', 'vaso_b')[q % 2], (x, v.terrain.height(x, z), z), q, 1.25)
