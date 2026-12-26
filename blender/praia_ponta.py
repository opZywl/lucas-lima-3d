from praia_wild import *


def bobber(c, r=0.15):
    c.lathe([(0.0, -r), (r * 0.8, -r * 0.6), (r, 0.0)], 'matte_white', 9)
    c.lathe([(r, 0.0), (r * 0.8, r * 0.62), (r * 0.25, r * 0.95), (r * 0.2, r * 1.5), (0.0, r * 1.55)], 'paint_red', 9)


def rods(b, c):
    y = DECK_Y
    b.model('boia_linha', bobber, reach=140, seed=171)
    b.mover('boias de pesca', ['boia_linha'], 'bob', lift=0.16, roll=0.3, period=2.6)
    spots = [(PIER_X - HALF_W, 351.5, -1), (PIER_X - HALF_W, 365.0, -1), (PIER_X + HALF_W, 371.6, 1), (PIER_X - WIDE, 392.0, -1), (PIER_X - 5.4, END, 0), (PIER_X + WIDE, 386.6, 1)]
    for i, (x, z, s) in enumerate(spots):
        out = np.array([s, 0, 0]) if s else np.array([0, 0, 1.0])
        a, tip = np.array([x, y + 0.5, z]) - out * 0.6, np.array([x, y + 2.75, z]) + out * 2.7
        c.tube(smooth([a, (a + tip) / 2 + (0, 0.34, 0), tip], 0.6), lambda t: 0.055 - 0.03 * t, ('paint_yellow', 'paint_red', 'paint_blue')[i % 3], 6)
        c.lathe([(0.0, -0.1), (0.12, -0.06), (0.12, 0.06), (0.0, 0.1)], 'matte_black', 8, tuple(a + (tip - a) * 0.2 - (0, 0.05, 0)))
        end = tip + out * 0.8
        c.tube([tip, (end[0], 0.12, end[2])], 0.014, CREAM, 3)
        b.place('boia_linha', (float(end[0]), 0.06, float(end[2])), i * 1.1)
        p = np.array([x, y, z]) - out * 1.0 + np.array([out[2], 0, out[0]]) * 0.3
        b.spot(tuple(p), math.atan2(-out[0], -out[2]), 'idle')
        with c.at((p[0] + 0.55 * out[2], y, p[2] + 0.85 * abs(out[0]))):
            bucket(c, ('paint_blue', 'paint_yellow')[i % 2], 'matte_white')


def crane(b, c):
    y = DECK_Y
    x, z = PIER_X - 9.4, 386.6
    painted(c, (x, y, z), [(-0.6, 0.5, 1.2, 1.15, TIMBER), (0.5, 0.65, 1.3, 1.3, SNOWY), (0.65, 1.5, 1.05, 1.0, 'planks_red'), (1.5, 1.65, 1.2, 1.2, SNOWY), (1.65, 4.7, 0.98, 0.84, TIMBER)], 0.56)
    carve(c, (x, y + 4.7, z), head(0.5, 0, 'knob'), 'planks_yellow', caps=(True, True))
    tip = np.array([x - 3.9, y + 5.5, z])
    c.beam((x + 0.9, y + 3.5, z), tuple(tip), 0.3, 0.36, 'planks_yellow', 0.06)
    c.beam((x - 0.1, y + 2.1, z), (x - 1.9, y + 4.55, z), 0.22, 0.24, TIMBER, 0.04)
    horn(c, tip, (-1, 0.42, 0), (0, 1, 0), 0.7, 0.28, 0.3, 'planks_yellow', 380, 10)
    disc(c, tuple(tip + (0.1, -0.24, -0.12)), (0, 0, 1), 0.24, 'paint_red', 12, 0.24)
    c.tube([(x + 0.1, y + 5.05, z), (x - 2.0, y + 5.5, z), tuple(tip + (0.1, 0.12, 0))], 0.05, ROPE, 5, skew=0.8)
    c.tube([tuple(tip + (0.3, 0, 0.06)), (x + 0.3, y + 1.2, z + 0.32)], 0.04, ROPE, 5, skew=0.8)
    c.lathe([(0.3, y + 0.95), (0.18, y + 1.0), (0.18, y + 1.4), (0.3, y + 1.45)], PLAIN, 10, (x + 0.35, 0, z + 0.4))

    def load(q):
        q.tube([(0, 0, 0), (0, -2.1, 0)], 0.055, ROPE, 5, skew=0.8)
        q.lashing((0, -2.1, 0), (0, 1, 0.001), 0.24, 0.24, 4, 0.045, up=(0, 0, 1))
        prof = [(0.1, -2.1), (0.72, -2.55), (0.98, -3.15), (0.86, -3.75), (0.3, -4.08)]
        for i in range(8):
            a = TAU * i / 8
            q.tube([(math.cos(a) * r, h, math.sin(a) * r) for r, h in prof], 0.036, CREAM, 4)
        for r, h in prof[1:]:
            q.tube([(math.cos(a) * r, h, math.sin(a) * r) for a in np.linspace(0, TAU, 9)[:-1]], 0.036, CREAM, 4, closed=True)
        with q.at((-0.24, -3.9, 0.1), yaw=0.4):
            q.block((0.8, 0.72, 0.72), 'planks_blue', 0.08, 0.0, (0, 0.38, 0))
        with q.at((0.42, -3.86, -0.2), yaw=0.2, roll=0.24):
            barrel(q, 0.3, 0.8, 'planks_red', IRON, 10, SNOWY)
        ball(q, (0.1, -3.0, 0.3), 0.3, 'paint_yellow', 8, 0.95, 5)
    b.model('carga', load, reach=260, seed=172)
    b.mover('carga do guindaste', ['carga'], 'swing', at=tuple(float(v) for v in tip + (-0.1, -0.2, 0)), yaw=0, angle=0.2, period=4.4, axis='z')
    b.collider('cylinder', (x, y + 1.4, z), radius=0.5, height=2.8, surface='wood')


def scope(b, c):
    y = DECK_Y
    x, z = PIER_X + 9.4, 392.6
    for i in range(3):
        a = TAU * i / 3 + 0.5
        c.log((x + math.cos(a) * 0.5, y, z + math.sin(a) * 0.5), (x, y + 1.15, z), 0.06, 0.05, TIMBER, 6)
    with c.at((x, y + 1.3, z), yaw=2.2, pitch=0.16):
        c.log((0, 0, -0.62), (0, 0, 0.1), 0.1, 0.12, 'metal_gold', 9, 1, 0.0)
        c.log((0, 0, 0.1), (0, 0, 0.8), 0.15, 0.17, 'paint_red', 10, 1, 0.0)
        c.log((0, 0, 0.8), (0, 0, 0.9), 0.2, 0.2, 'metal_gold', 10, 1, 0.0)
    b.spot((x - 0.62, y, z - 0.72), 2.2 + math.pi, 'photo')
    b.spot((x + 0.5, y, z - 1.5), -math.pi / 2, 'wave')


def cargo(b, c):
    y = DECK_Y
    rows = [('caixote_azul_g', PIER_X - 5.6, 384.6, 0.0, 0.2, 1.0), ('caixote', PIER_X - 6.75, 384.7, 0.0, -0.1, 1.0), ('caixote_vermelho_g', PIER_X - 6.1, 384.65, 1.01, 0.5, 0.94), ('barril', PIER_X - 5.5, 386.0, 0.0, 0.0, 1.0), ('barril', PIER_X + 5.4, 384.6, 0.0, 0.0, 1.0), ('barril', PIER_X + 6.4, 384.9, 0.0, 1.0, 1.0), ('caixote', PIER_X + 5.7, 386.1, 0.0, 0.3, 1.0)]
    for name, x, z, up, yaw, k in rows:
        b.loose(name, (x, y + 0.012 + up, z), yaw, k, b.rng.uniform(0.94, 1.05))
    for x, z, yaw in ((PIER_X + 9.9, 388.8, -math.pi / 2), (PIER_X - 9.9, 397.8, math.pi / 2)):
        b.loose('banco', (x, y + 0.012, z), yaw, 1.0, 1.0)
    coil = [(PIER_X - 9.2 + math.cos(a) * (0.62 - a * 0.006), y + 0.08 + a * 0.016, 394.6 + math.sin(a) * (0.62 - a * 0.006)) for a in np.linspace(0, TAU * 3, 31)]
    c.tube(coil, 0.085, ROPE, 5, skew=0.7)
    with c.at((PIER_X - 8.0, y + 0.02, 400.0), yaw=0.35, roll=0.1):
        c.log((0, 0.2, 0), (0, 2.0, 0), 0.1, 0.08, 'cloth_black', 8, 1, 0.0)
        c.log((-0.55, 1.75, 0), (0.55, 1.75, 0), 0.07, 0.07, PLAIN, 7, 1, 0.0)
        c.tube(arc((0, 1.0, 0), 0.82, math.pi * 1.05, math.pi * 1.95, 9), 0.1, 'cloth_black', 7, caps=True)
        c.tube(arc((0, 2.16, 0), 0.17, 0, TAU, 9)[:-1], 0.05, 'cloth_black', 6, closed=True)
        for s in (-1, 1):
            c.slab([(s * 0.62, 0.62), (s * 1.0, 0.7), (s * 0.84, 1.0)], 0.12, 'cloth_black', 0.02)


def build(b):
    c = b.clay('ponta do pier', 170)
    rods(b, c)
    crane(b, c)
    scope(b, c)
    cargo(b, c)
    y = DECK_Y
    for p, q in (((PIER_X - 7.2, y + 7.4, 396.4), (PIER_X - 2.9, y + 3.2, 384.0)), ((PIER_X - 7.2, y + 7.4, 396.6), (PIER_X + 7.0, y + 8.0, 397.4))):
        hang(b, 'varal_9', p, q, 9)
