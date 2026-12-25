from praia_ship import *

GATE_X, GATE_HALF = 16.6, 2.8
SAILS = {
    'vela_ponto': dict(bands=[(0.13, 'cloth_black'), (0.17, 'cloth_white'), (0.2, 'cloth_black'), (1.0, 'cloth_white')], warp=lambda u: 0.05 * math.sin(u * 5.5), dot='cloth_red'),
    'vela_ondas': dict(bands=[(0.14, 'cloth_blue'), (0.22, 'cloth_white'), (0.34, 'cloth_blue'), (0.42, 'cloth_white'), (0.55, 'cloth_blue'), (0.63, 'cloth_white'), (1.0, 'cloth_blue')], warp=lambda u: 0.045 * math.sin(u * 9.4)),
    'vela_sol': dict(bands=[(0.22, 'cloth_white'), (0.26, 'cloth_black'), (0.62, 'paint_yellow'), (0.66, 'cloth_black'), (1.0, 'cloth_white')], warp=lambda u: -0.16 * math.sin(math.pi * u)),
    'vela_coral': dict(bands=[(0.2, 'cloth_red'), (0.34, 'cloth_white'), (0.54, 'cloth_red'), (0.68, 'cloth_white'), (1.0, 'cloth_red')], warp=lambda u: 0.26 * (u - 0.5)),
    'vela_noite': dict(bands=[(0.3, 'cloth_black'), (0.36, 'cloth_white'), (0.47, 'cloth_black'), (0.53, 'cloth_white'), (0.64, 'cloth_black'), (0.7, 'cloth_white'), (1.0, 'cloth_black')], warp=lambda u: -0.3 * abs(u - 0.42)),
}
TALL, LOW = 7.7, 1.15


def edges(t):
    return -0.35 - 0.95 * math.sin(math.pi * t ** 0.9) * (1 - 0.3 * t) + 0.42 * t, 3.75 * (1 - t) ** 0.62 * (1 + 0.1 * math.sin(math.pi * t)) + 0.08


def belly(u, t):
    return 0.85 * math.sin(math.pi * min(1, max(0, u)) ** 0.85) * math.sin(math.pi * min(1, 0.16 + 0.8 * (1 - t))) ** 0.8


def spot(u, t):
    a, b = edges(t)
    return (a + (b - a) * u, LOW + TALL * t, belly(u, t))


def sail(c, art):
    spec = SAILS[art]
    stops, mats, low = [0.0], [], 0.0
    for end, m in spec['bands']:
        k = max(1, round((end - low) / 0.075))
        for i in range(k):
            stops.append(low + (end - low) * (i + 1) / k)
            mats.append(m)
        low = end
    cols = 8
    row = lambda t: [spot(j / cols, min(1.0, max(0.0, t + spec['warp'](j / cols) * math.sin(math.pi * t) ** 0.6 if 0 < t < 1 else t))) for j in range(cols + 1)]
    grid = np.array([row(t) for t in stops])
    i = 0
    while i < len(mats):
        k = i
        while k < len(mats) and mats[k] == mats[i]:
            k += 1
        part = grid[i:k + 1]
        flat = np.stack([part[:, :, 0], part[:, :, 1]], -1)
        c.sheet(part, mats[i], uv=flat)
        c.sheet(part - (0, 0, 0.03), mats[i], uv=flat, flip=True, dark=np.full(part.shape[:2], 0.08))
        i = k
    rim = [grid[0][j] for j in range(cols + 1)] + [grid[k][-1] for k in range(1, len(grid))] + [grid[k][0] for k in range(len(grid) - 2, 0, -1)]
    c.tube(rim, 0.05, ROPE, 5, closed=True, skew=0.7)
    for t in (0.24, 0.47, 0.7):
        c.tube([np.array(spot(u, t)) + (0, 0.1 * math.sin(math.pi * u), 0.03) for u in np.linspace(0.0, 1.0, 6)], 0.03, PLAIN, 4)
    if 'dot' in spec:
        for push, flip in ((0.03, False), (-0.06, True)):
            rings = []
            for q in (0.001, 0.45, 0.9):
                ring = []
                for a in np.linspace(0, TAU, 25):
                    x, y = 1.02 + math.cos(a) * q, LOW + TALL * 0.5 + math.sin(a) * q
                    t = (y - LOW) / TALL
                    e, f = edges(t)
                    ring.append((x, y, belly((x - e) / (f - e), t) + push))
                rings.append(ring)
            c.sheet(np.array(rings), spec['dot'], flip=not flip)


def raft(c, paint, trim, seed=0):
    with c.at((0, 0.12, 0)):
        hull(c, 5.2, 1.75, 0.7, 4, paint, trim, TIMBER, 10, 0.8, True, trim)
        for z, w in ((-1.0, 0.74), (0.75, 0.78), (1.6, 0.6)):
            c.beam((-w, 0.62, z), (w, 0.62, z), 0.3, 0.07, PALE, 0.02)
        c.log((0, 0.1, -0.5), (0.05, 9.3, -0.5), 0.12, 0.065, PLAIN, 8, 3, bow=-0.006)
        c.log((-0.55, 1.0, -0.44), (4.0, 1.12, -0.44), 0.062, 0.05, PLAIN, 7, 2)
        c.lashing((0.0, 1.06, -0.46), (0, 1, 0.001), 0.22, 0.3, 4, 0.026, up=(0, 0, 1))
        c.lashing((0.0, 0.72, -0.5), (0, 1, 0.001), 0.25, 0.25, 4, 0.03, up=(0, 0, 1))
        c.lathe([(0.0, 9.2), (0.13, 9.3), (0.11, 9.42), (0.0, 9.55)], 'paint_red', 8, (0.05, 0, -0.5))
        for a in ((0, 0.75, -2.5), (0, 0.8, 2.5)):
            c.tube([a, (0.04, 8.6, -0.5)], 0.02, ROPE, 4)
        c.tube([(3.9, 1.12, -0.42), (1.2, 0.8, 1.8)], 0.018, ROPE, 4)
        with c.at((0.0, 0.25, 2.55), pitch=0.2):
            c.slab([(-0.05, -0.55), (0.42, -0.5), (0.36, 0.3), (0.05, 0.62), (-0.05, 0.6)], 0.06, trim, 0.012, np.array([[0, 0, 1.0], [0, 1.0, 0], [-1.0, 0, 0]]).T)
            c.beam((0, 0.55, 0.05), (0, 0.72, -0.95), 0.05, 0.05, PLAIN, 0.01)
    for z in (-1.35, 1.2):
        c.log((-1.25, 0.06, z), (1.25, 0.06, z + 0.1), 0.13, 0.12, 'bark', 8, cap_m=PLAIN)


def fleet(b):
    hulls = (('barco_azul', 'planks_white', 'planks_blue'), ('barco_coral', 'planks_white', 'planks_red'), ('barco_noite', TIMBER, 'planks_yellow'))
    for i, (name, paint, trim) in enumerate(hulls):
        b.model(name, lambda c: raft(c, paint, trim, i), solids=[{'shape': 'box', 'at': (0, 0.6, 0), 'half': (0.85, 0.6, 2.5), 'surface': 'wood'}], seed=140 + i)
    for i, name in enumerate(SAILS):
        b.model(name, lambda c: sail(c, name), seed=150 + i)
    b.mover('velas na areia', list(SAILS), 'swing', axis='y', angle=0.15, period=5.4)
    c = b.clay('areia dos barcos', 136, shadow=False)
    line = [(26.2, 344.0, 0.10, 0, 'vela_ponto'), (32.6, 346.6, -0.08, 1, 'vela_ondas'), (39.6, 344.8, 0.14, 2, 'vela_sol'), (46.4, 346.2, -0.04, 0, 'vela_coral'), (53.2, 343.6, 0.16, 1, 'vela_noite'), (-21.0, 347.4, -0.14, 2, 'vela_coral'), (-27.8, 348.6, 0.08, 0, 'vela_noite'), (81.6, 343.4, 0.12, 1, 'vela_ponto')]
    for i, (x, z, yaw, kind, art) in enumerate(line):
        b.free(art, x, z, 1.6)
        y = b.lowest(x, z, 1.4) + 0.05
        b.place(hulls[kind][0], (x, y, z), yaw, 1.0, b.rng.uniform(0.95, 1.06))
        s = rotation(yaw) @ np.array([0, 0.12, -0.42])
        b.place(art, (x + s[0], y + s[1], z + s[2]), yaw, 1.0)
        for e in (-1, 1):
            p = rotation(yaw) @ np.array([e * 1.0, 0, -0.4])
            mound(b, c, x + p[0], z + p[2], 1.1, 2.2, 0.26, yaw, i * 3 + e, 14, 0.0)
        for e in (-1, 1):
            p = rotation(yaw) @ np.array([e * 1.7, 0, 3.4])
            q = rotation(yaw) @ np.array([0, 0.75, 2.4])
            g = b.ground(x + p[0], z + p[2])
            c.tube(sag((x + q[0], y + q[1], z + q[2]), (x + p[0], g + 0.2, z + p[2]), 0.16, 4), 0.024, ROPE, 4)
            c.log((x + p[0], g - 0.3, z + p[2]), (x + p[0] + 0.1 * e, g + 0.34, z + p[2] + 0.12), 0.05, 0.045, TIMBER, 6)


SIGN = dict(bands=[(0.055, 'paint_red'), (0.07, 'matte_white'), (0.115, 'matte_black'), (0.13, 'matte_white'), (0.16, 'paint_yellow'), (0.86, 'matte_white'), (0.885, 'paint_yellow'), (0.9, 'matte_white'), (0.935, 'matte_black'), (0.95, 'matte_white'), (1.0, 'paint_red')], warp=lambda v: 0.035 * math.sin(v * 2.6))


def gateway(b, walk):
    c = b.clay('portal da praia', 137)
    (x0, y, z0), yaw = walk.place(GATE_X, HALF + 0.42)
    w = 0.6
    top = y + 5.7
    for s in (-1, 1):
        x = x0 + s * (GATE_HALF + 0.55)
        g = b.ground(x, z0)
        for i in range(8):
            a = TAU * i / 8 + 0.2 * s
            c.stone((0.74, 0.95, 0.62), MOSS if i % 3 else ROCK, 0.12, 0.05, (x + math.cos(a) * 0.62, g + 0.12, z0 + math.sin(a) * 0.62), rotation(-a + math.pi / 2, 0.1))
        for i in range(6):
            a = TAU * i / 6 + 0.5
            c.stone((0.6, 0.5, 0.46), ROCK if i % 2 else MOSS, 0.1, 0.04, (x + math.cos(a) * 0.46, g + 0.7, z0 + math.sin(a) * 0.46), rotation(-a + math.pi / 2, 0.08))
        lean = -s * 0.045
        spans = [(-0.4, 1.35, 1.12, 1.04, TIMBER), (1.35, 1.5, 1.2, 1.2, 'planks_white'), (1.5, 2.05, 0.98, 0.98, 'planks_red'), (2.05, 2.2, 1.2, 1.2, 'planks_white'), (2.2, 4.1, 1.0, 0.92, TIMBER), (4.1, 4.22, 1.1, 1.1, 'planks_white'), (4.22, 4.62, 0.9, 0.9, 'planks_blue'), (4.62, 4.74, 1.1, 1.1, 'planks_white'), (4.74, 6.7, 0.9, 0.8, TIMBER)]
        painted(c, (x, y, z0), spans, w, lean)
        with c.at((x, y, z0), roll=lean):
            carve(c, (0, 6.7, 0), head(w * 0.86, 0, 'spire'), TIMBER)
            for f in (-1, 1):
                spiral(c, (0, 3.2, f * w * 0.5), np.stack([(f, 0, 0), (0, 1, 0), (0, 0, f)], 1).astype(float), 0.56, 0.1, 'planks_white', 1.55, s * f > 0, 18, 0.22)
            c.lashing((0, 5.05, 0), (0, 1, 0.001), w * 0.92, w * 0.92, 6, 0.04, up=(0, 0, 1))
            c.path_beam(smooth([(s * 0.2, 5.0, 0), (s * 0.9, 5.22, 0), (s * 1.75, 5.12, 0)], 0.3), 0.17, 0.2, TIMBER, 0.03)
            horn(c, (s * 1.75, 5.12, 0), (s, -0.1, 0), (0, 1, 0), 0.4, 0.15, 0.17, TIMBER, 380, 11)
        b.collider('cylinder', (x, g + 2.0, z0), radius=0.62, height=4.0, surface='wood')
        b.point('flag', (x + s * 1.2, y + 4.98, z0), 0.0, width=1.1, height=2.9, color='#17161a' if s > 0 else '#c23a26', style='banner', emblem='dot')
        for dx, dz, kind, size in ((s * 1.2, 0.8, 'flower_white', 1.2), (s * 1.0, 1.15, 'flower_pink', 1.2), (s * 1.55, 0.35, 'flower_yellow', 1.1), (s * 1.75, 1.2, 'agave', 0.9), (s * 0.9, 1.6, 'fern', 1.0)):
            b.plant(kind, x + dx, z0 + dz, None, size)
    reach = GATE_HALF + 0.55
    for h, w0, w1, over, rise in ((top - 0.45, 0.3, 0.36, 1.5, 0.42), (top + 0.42, 0.42, 0.46, 2.1, 0.75)):
        path = [(x0 + q, h + rise * (abs(q) / (reach + over)) ** 2.0, z0) for q in np.linspace(-reach - over, reach + over, 13)]
        c.path_beam(path, w0, w1, TIMBER, 0.07, width_at=lambda t: 0.8 + 0.3 * math.sin(math.pi * t))
        for s in (-1, 1):
            horn(c, np.array(path[-1 if s > 0 else 0]), (s, 0.36, 0), (0, 1, 0), 0.62 if h < top else 1.0, w0 * 0.82, w1 * 0.8, TIMBER, 420, 15)
        for s in (-1, 1):
            c.lashing((x0 + s * (reach - 0.13), h + rise * (reach / (reach + over)) ** 2, z0), (1, 0, 0), w0 * 1.1, w1 * 1.1, 5, 0.04)
    for q in (-1.15, 0.0, 1.15):
        carve(c, (x0 + q, top - 0.3, z0), [(0, 0.2), (0.6, 0.2)], TIMBER, caps=(False, False))
    hang_y = top - 1.42
    with c.at((x0 - 2.72, hang_y, z0), roll=-math.pi / 2):
        surfboard(c, 5.44, 1.2, 0.15, SIGN, 10, 0.3, 0.004, 'matte_white', None, False)
    for q in (-1.9, 1.9):
        c.rope([(x0 + q, top - 0.5, z0), (x0 + q, hang_y + 0.5, z0)], 0.04)
        c.lashing((x0 + q, hang_y, z0), (1, 0, 0), 0.17, 1.12, 4, 0.034)
    for f in (0.0, math.pi):
        b.text('BEACH||PRAIA', (x0, hang_y - 0.03, z0 + (0.1 if f else -0.1)), f, 0.92, '#15110e', width=3.4)
    for s in (-1, 1):
        p = (x0 + s * (reach + 0.75), top - 1.05, z0)
        c.tube([(p[0], p[1] + 0.75, p[2]), p], 0.014, IRON, 4)
        b.place('lanterna', p, 0, 1.2)


def build(b, walk):
    fleet(b)
    gateway(b, walk)
