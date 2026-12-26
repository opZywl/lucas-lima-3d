from lucas_ring import *

GATE = 108.6


def beam_sign(s, half, y, label, m, trim, text='#fff8ee', glow=0.9):
    c = s.c
    w = half * 2 + 1.2
    t = np.linspace(-1, 1, 9)
    top = np.stack([t * w / 2, y + 1.5 + 0.5 * (1 - t * t), np.zeros(9)], 1)
    low = np.stack([t * w / 2, y - 1.35 + 0.5 * (1 - t * t), np.zeros(9)], 1)
    for z, f in ((0.42, 1), (-0.42, -1)):
        c.sheet(np.stack([low + (0, 0, z), top + (0, 0, z)]), m, (0, 0, f))
    for p in (top, low):
        c.rail(p, 0.62, 1.15, trim, (0, 0, 1), 0.2, caps=(True, True))
    body_ = label.split('||')
    tall = 1.75 if max(len(v) for v in body_) < 8 else 1.5
    s.text(label, (0, y + 0.52, 0.44), size=tall, width=w - 2.2, glow=glow, color=text)
    s.text('PLAZA||PRA\u00c7A', (0, y + 0.52, -0.44), math.pi, size=1.75, width=w - 2.2, glow=glow, color=text)


def common(s, half, high=8.0):
    for x in (-half, half):
        s.solid((1.9, high, 1.9), (x, 0, 0))
        s.lamp((x * 0.92, 4.6, 2.2), 420)
        s.lamp((x * 0.92, 4.6, -2.2), 420)
    s.pool(0, 2.6, 1500, 6.8, 120)
    s.pool(0, -3.4, 1100, 6.8, 110)
    s.lamp((0, 6.2, 4.0), 900, (0, 9, 0), 120)


def cane(c, x, side, high=8.6, r=0.72):
    p = [(x, 0.0, 0), (x, high * 0.5, 0), (x, high, 0)]
    a = np.linspace(0, math.pi * 1.08, 9)[1:]
    path = np.vstack([np.linspace(p[0], p[2], 9), np.stack([x + side * (1.5 - np.cos(a) * 1.5), high + np.sin(a) * 1.5, np.zeros(8)], 1)])
    path = smooth_path(path, 2)
    n = len(path)
    cuts = list(range(0, n - 1, 3)) + [n - 1]
    for q in range(len(cuts) - 1):
        c.tube(path[cuts[q]:cuts[q + 1] + 1], r, (RED, IVORY)[q % 2], 12, caps=(q == 0, q == len(cuts) - 2), out=(0, 0, 1))


def gate_north(hub):
    s = Site(hub, 'portao', 270, GATE, seed=61)
    c = s.c
    half = 7.7
    for x in (-1, 1):
        cane(c, x * half, x, 9.4)
        puff(c, (2.8, 1.0, 2.8), (x * half, 0, 0), SNOW, 0.4)
        lamp = (x * (half + 3.0), 8.4, 0)
        with c.at(*lamp):
            lamp_head(c, -1.75, 1.05, IRON, GLOW, RED)
    beam_sign(s, half - 0.4, 8.3, 'CHRISTMAS||NATAL', GREEN, IVORY)
    for q in range(7):
        k = -1 + q / 3
        bead(c, (k * 6.6, 10.15 + 0.5 * (1 - k * k), 0), 0.72 + 0.12 * (q % 2), SNOW, 10, 6, (1.5, 0.62, 1.0))
    star(c, (0, 12.4, 0), 1.7, GLOW, 0.7)
    star(c, (0, 12.4, 0), 2.05, GOLD, 0.45)
    for q, m in enumerate((RED, GOLD, BLUE, GOLD, RED)):
        x = (q - 2) * 2.5
        c.tube([(x, 6.9 + 0.3, 0), (x, 6.3, 0)], 0.05, IRON, 5)
        bead(c, (x, 5.85 - 0.25 * (q % 2), 0), 0.5, m, 12, 8)
    common(s, half)
    s.done()


def gate_south(hub):
    s = Site(hub, 'portao', 90, GATE, seed=62)
    c = s.c
    half = 7.7
    for x, m, n in ((-1, SKY, CORN), (1, CORN, RED)):
        for q, (dx, lean, k, a) in enumerate(((0.0, 0.0, 1.0, m), (1.5, 0.16, 0.82, n))):
            with c.at(x * (half + dx), 0, -0.25 * q, 0, 0, -x * lean):
                h = 10.6 * k
                t = np.linspace(0, 1, 11)
                w = 1.05 * k * np.sin(np.clip(t * 0.94 + 0.05, 0, 1) * math.pi) ** 0.55
                path = np.stack([np.zeros(11), t * h, np.zeros(11)], 1)
                c.rail(path, np.maximum(w * 2, 0.1), np.maximum(0.5 * np.sin(np.clip(t * 0.94 + 0.05, 0, 1) * math.pi) ** 0.4, 0.08), a, (0, 0, 1), 0.12)
                for z in (0.27, -0.27):
                    c.sheet(np.stack([np.stack([np.full(7, e), np.linspace(h * 0.12, h * 0.9, 7), np.full(7, z)], 1) for e in (-0.16, 0.16)]), IVORY, (0, 0, z))
        dome(c, (x * half, -0.1, 0), 1.7, SAND, 12, 4, (1.2, 0.62, 1.1))
    beam_sign(s, half - 0.4, 8.3, 'BEACH||PRAIA', BLUE, IVORY)
    with c.at(0, 10.55, 0):
        t = np.linspace(0, math.pi, 13)
        c.loft([np.stack([np.cos(t) * r, np.sin(t) * r, np.full(13, z)], 1) for r, z in ((1.9, -0.4), (2.15, -0.15), (2.15, 0.15), (1.9, 0.4))], YELLOW, caps=(True, True))
        for q in range(7):
            a = (q + 0.5) * math.pi / 7
            d = np.array([math.cos(a), math.sin(a), 0])
            sausage(c, [d * 2.7, d * (3.7 if q % 2 else 3.3)], [0.36, 0.2], YELLOW, 8)
        for x in (-0.62, 0.62):
            bead(c, (x, 1.0, 0.42), 0.2, INK, 8, 5)
        a = np.linspace(-2.6, -0.55, 7)
        sausage(c, np.stack([np.cos(a) * 0.62, 0.86 + np.sin(a) * 0.42, np.full(7, 0.44)], 1), 0.09, INK, 6)
    common(s, half)
    s.done()


def gate_west(hub):
    s = Site(hub, 'portao', 180, GATE, seed=63)
    c = s.c
    half = 7.7
    for x in (-1, 1):
        plank(c, (x * half, 0, 0), (x * (half - 0.25), 10.6, 0), 1.7, 1.7, PLUM, r=0.5, step=3)
        for y in (2.0, 6.2):
            torus(c, (x * (half - 0.05 - y * 0.02), y, 0), 1.12, 0.2, ROPE, 12, 5, (0, 1, 0))
        plank(c, (x * half, 6.4, 0), (x * (half - 3.2), 9.2, 0), 0.7, 0.7, PLUM, step=9)
        puff(c, (2.9, 0.9, 2.9), (x * half, 0, 0), LILAC, 0.35)
        with c.at(x * (half + 1.6), 7.0, 0):
            lamp_head(c, -1.7, 1.05, IRON, GLOW, RED)
        plank(c, (x * half, 6.4, 0), (x * (half + 1.9), 7.1, 0), 0.34, 0.34, PLUM, step=9)
    beam_sign(s, half - 0.4, 8.3, 'HIGHLANDS||SERRA', BARN, CORN)
    for x, h, r, m in ((-2.6, 3.0, 2.3, INDIGO), (0.4, 4.6, 3.0, GRAPE), (3.2, 2.7, 2.1, INDIGO)):
        with c.at(x, 10.0, 0, scale=(1, 1, 0.5)):
            c.lathe([(r, 0.0), (r * 0.42, h * 0.62)], m, 7)
            c.lathe([(r * 0.5, h * 0.56), (r * 0.42, h * 0.64), (r * 0.16, h * 0.95), (0.001, h)], SNOW, 7)
    common(s, half)
    s.done()


def gate_east(hub):
    s = Site(hub, 'portao', 0, GATE, seed=64)
    c = s.c
    half = 8.9
    for x in (-1, 1):
        with c.at(x * half, 0, 0):
            c.lathe([(1.7, 0), (1.7, 0.5), (1.3, 0.9), (1.12, 3.0), (1.12, 7.6), (1.5, 8.6), (1.5, 10.0)], CREAM, 14)
            for y in (3.0, 8.5):
                torus(c, (0, y, 0), 1.2 if y < 5 else 1.55, 0.24, PLUM, 14, 6, (0, 1, 0))
            hat(c, 1.5, 10.0, 3.9, TILE, IVORY, 0.7, 14, 3, 1.4, 0.35)
            for a in (0, math.pi):
                with c.at(yaw=a):
                    window(c, 0, 4.4, 1.0, 1.7, IVORY, z=1.06, thick=0.22, deep=0.3)
    beam_sign(s, half - 0.4, 8.3, 'LOOKOUT||MIRANTE', INDIGO, CORN)
    with c.at(0, 11.7, 0, 0, -0.14):
        for x in (-1, 1):
            c.tube([(x * 0.95, 0, -1.5), (x * 1.0, 0, -0.2), (x * 1.05, 0, -0.1), (x * 1.15, 0, 1.8)], [0.62, 0.8, 1.0, 1.12], INK, 14)
            c.disc(0.92, (x * 1.15, 0, 1.83), GLOW, 14)
            torus(c, (x * 1.15, 0, 1.8), 1.06, 0.14, GOLD, 14, 5)
        c.tube([(-0.8, 0.1, 0.4), (0.8, 0.1, 0.4)], 0.42, RED, 10)
    common(s, half)
    s.done()


def gates(hub):
    gate_north(hub)
    gate_south(hub)
    gate_west(hub)
    gate_east(hub)
