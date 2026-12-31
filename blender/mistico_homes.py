from mistico_shops import *


def carpet_protos(v):
    c = Clay(1741)
    n, k = 17, 13
    u, w = np.linspace(-1, 1, n), np.linspace(-1, 1, k)
    a, b = np.meshgrid(u, w)
    lift = 0.36 * np.sin(a * 2.7 + 0.5) + 0.24 * np.cos(b * 2.3 + a) + 3.0 * np.clip(np.abs(a) - 0.7, 0, 1) ** 1.5 + 2.6 * np.clip(b - 0.62, 0, 1) ** 1.6
    g = np.stack([a * 5.7 - 0.25 * np.clip(np.abs(a) - 0.7, 0, 1) * np.sign(a), lift, b * 4.6], -1)
    for j in range(k - 1):
        for i in range(n - 1):
            ring = min(i, n - 2 - i, j, k - 2 - j)
            ca, cb = abs((u[i] + u[i + 1]) / 2), abs((w[j] + w[j + 1]) / 2)
            m = AMBER if ring == 0 else 'cloth_red' if ring == 1 else BRASS if ring == 2 and (i + j) % 2 else AMBER if ca / 0.2 + cb / 0.26 < 1 else 'cloth_red' if ca / 0.42 + cb / 0.5 < 1 else 'cloth_blue'
            c.sheet(g[j:j + 2, i:i + 2], m, (0, 1, 0))
    c.sheet(g - (0, 0.09, 0), PLUM, (0, -1, 0))
    rim = np.vstack([g[0], g[1:, -1], g[-1, ::-1][1:], g[::-1, 0][1:]]) - (0, 0.045, 0)
    c.tube(rim, 0.09, AMBER, 5, caps=(False, False))
    for s, row in ((-1, g[:, 0]), (1, g[:, -1])):
        for q in range(15):
            p = np.array([np.interp(q / 14 * (k - 1), np.arange(k), row[:, t]) for t in range(3)])
            c.tube([p, p + (s * 0.34, -0.12, 0.03), p + (s * 0.5, -0.5, 0.03 * (-1) ** q)], [0.045, 0.07, 0.04], AMBER, 4, caps=(False, True))
    for sx in (-1, 1):
        for sz in (-1, 1):
            c.tube([(sx * 4.7, 0.35, sz * 3.7), (sx * 4.0, -1.0, sz * 3.35), (sx * 3.55, -2.3, sz * 3.1)], 0.05, 'rope', 4)
            ball_(c, (sx * 4.7, 0.5, sz * 3.7), 0.2, BRASS, 7, 5)
    question(c, (2.5, 0.1, -1.7), 2.4, 0.8, 0.28, 'brick_red', TEAL, 0.3)
    v.proto('tapete_telhado', c, reach=420, slice=0)
    c = Clay(1742)
    chains(c, 0.8, 0.7)
    c.tube([(0, -1.25, -1.1), (0, -1.25, 1.1)], 0.4, 'cloth_red', 11, caps=(True, True))
    for z in (-1.12, 1.12):
        t = np.linspace(0, 2.2 * TAU, 20)
        c.tube(np.stack([np.cos(t) * np.linspace(0.36, 0.05, 20), -1.25 + np.sin(t) * np.linspace(0.36, 0.05, 20), np.full(20, z)], 1), 0.03, AMBER, 4)
    for z in (-0.85, 0.85):
        c.tube([(0, -1.25, z - 0.08), (0, -1.25, z + 0.08)], 0.415, AMBER, 11, caps=(False, False))
    flap = [(0.38, -1.3), (0.42, -1.6), (0.32, -1.92), (0.38, -2.2)]
    zs = (-1.1, -0.92, -0.8, -0.36, 0.36, 0.8, 0.92, 1.1)
    tones = ('cloth_red', AMBER, 'cloth_red', 'cloth_blue', 'cloth_red', AMBER, 'cloth_red')
    for q in range(7):
        for d, way in ((0.0, 1), (-0.03, -1)):
            c.sheet([[(x + d, y, z) for z in zs[q:q + 2]] for x, y in flap], tones[q], (way, 0, 0))
    for q in range(7):
        z = lerp(-1.04, 1.04, q / 6)
        c.tube([(0.37, -2.2, z), (0.37, -2.42, z)], [0.04, 0.05], AMBER, 4, caps=(False, True))
    v.proto('placa_tapete_rolo', c, reach=260)


def roll_(c, at, high, m, line, pitch=0.0, roll=0.0, r=0.3):
    with c.at(*at, pitch=pitch, roll=roll):
        c.tube([(0, 0, 0), (0, high, 0)], r, m, 11, caps=(False, True))
        for y in (0.22, 0.42, high - 0.42, high - 0.22):
            c.tube([(0, y - 0.05, 0), (0, y + 0.05, 0)], r + 0.015, line, 11, caps=(False, False))
        t = np.linspace(0, 2.4 * TAU, 22)
        k = np.linspace(r * 0.9, 0.04, 22)
        c.tube(np.stack([np.cos(t) * k, np.full(22, high + 0.01), np.sin(t) * k], 1), 0.028, line, 4)


def rug(c, x, y, z, w, h, tones, yaw=0.0):
    with c.at(x, y, z, yaw):
        n = len(tones)
        wave = lambda t: 0.09 * math.sin(t * 5.0)
        for q, m in enumerate(tones):
            a, b = -h * q / n, -h * (q + 1) / n
            for d, way in ((0.0, 1), (-0.025, -1)):
                c.sheet([[(px, a, wave(a) + d) for px in (-w / 2, 0, w / 2)], [(px, b, wave(b) + d) for px in (-w / 2, 0, w / 2)]], m, (0, 0, way))
        for q in range(6):
            px = lerp(-w / 2 + 0.06, w / 2 - 0.06, q / 5)
            c.tube([(px, -h, wave(-h)), (px, -h - 0.2, wave(-h))], [0.03, 0.04], AMBER, 4, caps=(False, True))


def carpets(v):
    carpet_protos(v)
    s = lot(v, 'tapetes', 150.0, 11.6, 1741, crook(10.0, 3.9, 0.12, (0.1, 0.15), 0.05), 4.8)
    c = s.c
    base = Storey(-1.4, 0.55, 7.9, 6.8, ROCKS, power=4.4)
    wall = Storey(0.5, 4.0, 7.5, 6.4, SKY, power=4.4)
    boulders(c, base, 1.95, ROCKS, 1.4, 0.2, (base.share(-1.8), 0.035))
    shell(c, [wall], 1.2, 1.2)
    timbered(c, wall, 10, TIMBER, 0.28, True, ((wall.share(-1.8), 0.06), (wall.share(1.45), 0.08), (0.25, 0.05), (0.75, 0.05), (0.5, 0.05)), phase=0.3)
    z = entry(c, wall, -1.8, 0.35, 1.5, 2.4, 'planks_blue')
    stoop(c, -1.8, z, 1.5, 0.35)
    pane(c, 1.45, 0.95, 2.5, 1.9, wall.front(1.45) + 0.05, 'arch', GLOW, TIMBER, (3, 1), 0.24, 0.32)
    for q in (1, 2, 3):
        with c.at(yaw=q * math.pi / 2):
            with c.at(0, 2.0, wall.front(0, q) + 0.08):
                portal(c, 0.68, 0.3)
    u = np.linspace(0, 1, 26, endpoint=False)
    c.face(wall.at(u, 3.8, -0.1), GLOW, (0, 1, 0))
    for q in range(5):
        x = lerp(-2.9, 2.9, q / 4)
        d = wall.front(x) + 0.35
        c.box((0.24, 0.24, d * 2), (x, 3.92, 0), TIMBER, c=0.03, along='z', step=2.0)
    s.mover('tapete_telhado', ['tapete_telhado'], 'bob', (0, 5.25, 0.25), 0.0, lift=0.34, roll=0.06, period=6.4)
    s.lamp((0, 4.65, 0), 130, AMBERLIGHT, 0.8)
    for x, z_ in ((0.0, 4.4), (-4.6, 0), (4.6, 0)):
        s.lamp((x, 4.3, z_), 40, AMBERLIGHT, 0.5)
    for q, (x, z_, high, m, line, p, r) in enumerate(((3.95, 3.35, 2.3, 'cloth_blue', AMBER, -0.12, 0.1), (4.5, 2.9, 2.0, 'cloth_green', CREAM, -0.05, -0.12), (4.75, 3.6, 1.7, PLUM, AMBER, 0.05, 0.08), (0.05, 4.0, 1.5, 'cloth_red', CREAM, -0.1, 0.0))):
        roll_(c, (x, 0, z_), high, m, line, p, r, 0.27 + 0.03 * (q % 2))
    for q in range(3):
        c.tube([(-4.9, 0.27 + 0.42 * (q == 2), 2.4 + 0.56 * q - (0.86 if q == 2 else 0)), (-7.0, 0.27 + 0.42 * (q == 2), 2.6 + 0.56 * q - (0.86 if q == 2 else 0))], 0.27, ('cloth_red', AMBER, TEAL)[q], 10, caps=(True, True))
    g = s.ground(-8.3, 0.4)
    c.tube([(-8.3, g - 0.3, 0.4), (-8.4, 3.0, 0.4)], 0.1, TIMBER, 6, caps=(False, True))
    line = catenary((-3.8, 3.3, 0.4), (-8.35, 2.95, 0.4), 0.35, 8)
    c.tube(line, 0.03, 'rope', 4)
    for q, t in enumerate((0.24, 0.52, 0.8)):
        p = [float(np.interp(t * 7, np.arange(len(line)), np.asarray(line)[:, i])) for i in range(3)]
        rug(c, p[0], p[1], p[2], 1.1, 1.75, ((AMBER, 'cloth_red', CREAM, 'cloth_red', AMBER), ('cloth_blue', CREAM, 'cloth_green', CREAM, 'cloth_blue'), (PLUM, AMBER, 'cloth_blue', AMBER, PLUM))[q], 0.1 * (q - 1))
    sign_post(s, 5.9, 5.3, 'placa_tapete_rolo', 5.3)
    plaque(s, 'CARPETS & CO.||TAPETES & CIA', 0.0, 3.62, wall.front(0) + 0.42, 4.5, 0.74, INKWOOD, BRASS, size=0.5)
    joke(s, 'TEST FLIGHTS DAILY.\nLANDINGS SOMETIMES.||VOO DE TESTE TODO DIA.\nPOUSO, SÓ ÀS VEZES.', -4.6, 5.4, 2.5, 0.95, 0.26, yaw=-0.15)
    lamp_by(s, -3.0, 2.7, wall.front(3.0) - 0.1, 46)
    s.point('letterbox', (-1.8, 0.05, 5.4))
    s.point('perch', (-8.4, 3.1, 0.4), kind='owl')
    footing(s, 7.7, 6.6, 6.0)
    s.done()
    return s


def flask(v):
    c = Clay(1752)
    ball_(c, (0, 0, 0), 0.36, MINTY, 11, 8)
    ball_(c, (0.13, 0.16, 0.24), 0.08, CREAM, 6, 4)
    v.proto('bolha', c, reach=230, shadow=False)
    s = lot(v, 'pocoes', 160.5, -11.4, 1751, crook(13.0, 9.0, 0.0, (-0.7, 0.45), 0.0, 1.5), 4.7)
    c = s.c
    base = Storey(-1.4, 1.2, 5.9, 5.9, ROCKS, power=2.0)
    boulders(c, base, 2.6, ROCKS, 1.35, 0.24, (0.0, 0.055), 4)
    c.lathe([(2.7, 1.0), (3.2, 1.08), (3.22, 1.38), (2.9, 1.5)], BRASS, 28)
    bulb = Blob([(0.9, 2.4, 2.4), (1.4, 2.95, 2.95), (2.6, 3.55, 3.55), (4.2, 3.75, 3.75), (5.8, 3.3, 3.3), (7.0, 2.2, 2.2), (7.8, 1.38, 1.38), (8.6, 1.14, 1.14), (10.0, 1.1, 1.1), (10.35, 1.24, 1.24), (10.5, 1.42, 1.42)], 2.0)
    bulb.loft(c, 'window_mint', np.linspace(0.95, 5.3, 8), 30, (False, False))
    bulb.loft(c, 'window_violet', np.r_[5.3, 5.9, 6.6, 7.2, 7.8, 8.6, 9.6, 10.2, 10.5], 30, (False, False))
    bulb.ring(c, 5.3, 0.1, MINTY, 0.0, 31)
    bulb.ring(c, 10.45, 0.17, BRASS, 0.02, 25)
    bulb.ring(c, 7.9, 0.13, BRASS, 0.03, 25)
    for q in range(7):
        bulb.rib(c, (q + 0.5) * TAU / 7, 1.2, 7.9, 0.13, TIMBER, 0.06, 11, 6)
    bulb.ring(c, 3.05, 0.13, TIMBER, 0.05, 31)
    rng = random.Random(9)
    for q in range(26):
        a, y, r = q * 2.399, rng.uniform(1.8, 5.1), rng.uniform(0.09, 0.3)
        p, yaw, pitch = bulb.skin(a, y)
        with c.at(*p, yaw, pitch):
            c.disc(r, (0, 0, 0.03), MINTY, 10, (0, 0, 1))
            c.disc(r * 0.3, (r * 0.3, r * 0.35, 0.045), CREAM, 6, (0, 0, 1))
    for a, y, w in ((0.46, 3.6, 1.15), (-0.46, 3.6, 1.15), (1.4, 3.7, 1.15), (-1.4, 3.7, 1.15), (2.6, 3.7, 1.15), (0.0, 6.0, 0.85)):
        port(c, bulb, 0, y, w, w, 'round', a=a)
    porch(c, 0, 0.3, 1.9, 3.85, 1.5, 2.3, LILAC, 'cloth_green', 'planks_green', 0.45)
    stoop(c, 0, 4.0, 1.5, 0.3)
    with c.at(0.05, 10.25, 0, roll=0.13):
        c.lathe([(1.02, 0), (1.24, 0.9), (1.38, 1.5), (1.24, 1.66), (0.01, 1.68)], PALEWOOD, 15)
        for q in range(9):
            a = q * 2.4
            k = 0.45 + 0.9 * (q % 3) / 2
            c.disc(0.09, (math.sin(a) * (1.13 + 0.14 * k), k, math.cos(a) * (1.13 + 0.14 * k)), EARTH, 6, (math.sin(a), 0, math.cos(a)))
    s.point('smoke', (0.3, 12.2, 0), size=0.7)
    for q, (x, y, z) in enumerate(((1.5, 11.6, 0.6), (1.0, 13.0, -0.4), (1.9, 14.2, 0.3))):
        s.mover(f'bolha {q}', ['bolha'], 'bob', (x, y, z), 0.0, lift=0.55, roll=0.2, period=3.6 + q * 0.9, scale=1.0 - 0.18 * q)
    c.tube(smooth_path([(1.0, 9.2, 0.1), (2.5, 10.2, 0.3), (4.4, 9.5, 0.7), (5.55, 7.7, 1.2)], 4), 0.2, BRASS, 8)
    t = np.linspace(0, 3.5 * TAU, 46)
    c.tube(np.stack([4.95 + np.cos(t) * 0.6, np.linspace(7.75, 3.4, 46), 1.2 + np.sin(t) * 0.6], 1), 0.13, BRASS, 6)
    c.tube(smooth_path([(4.35, 3.4, 1.2), (4.3, 2.6, 1.5), (4.7, 2.1, 2.2), (4.95, 1.75, 2.35)], 3), 0.13, BRASS, 6)
    c.tube([(4.95, -0.6, 1.2), (4.95, 8.2, 1.2)], 0.13, TIMBER, 6, caps=(False, True))
    barrel(c, (4.95, 0, 2.4), 0.62, 1.25, INKWOOD)
    c.disc(0.5, (4.95, 1.27, 2.4), MINTY, 12, (0, 1, 0))
    ball_(c, (4.95, 1.5, 2.38), 0.08, MINTY, 6, 4)
    for x, z, m, p in ((-4.7, 1.9, 'window_rose', [(1.3, 0), (1.38, 0.25), (0.42, 2.5), (0.4, 3.2), (0.58, 3.32)]), (-6.4, 0.9, 'window_violet', [(0.72, 0), (0.8, 0.2), (0.8, 2.3), (0.32, 3.1), (0.32, 3.9), (0.45, 4.0)])):
        g = s.ground(x, z)
        c.lathe_at((x, g - 0.1, z), p, m, 16)
        top = p[-1][1] + g - 0.1
        c.lathe_at((x, top - 0.1, z), [(p[-1][0] * 0.75, 0), (p[-1][0] * 0.95, 0.5), (0.01, 0.52)], PALEWOOD, 10)
        for r, y in ((p[1][0] + 0.03, 0.3), (p[-1][0] + 0.02, p[-1][1] - 0.05)):
            c.lathe_at((x, g - 0.1, z), [(r - 0.05, y - 0.07), (r, y - 0.05), (r, y + 0.05), (r - 0.05, y + 0.07)], BRASS, 16)
        s.drum(p[1][0], 3.0, (x, g, z))
    for sx in (-1.7, 1.7):
        s.k.tube([(sx, 3.4, 3.6), (sx, 4.2, 4.2)], 0.06, IRONS, 5)
    plaque(s, 'POTIONS & PATCHES||POÇÕES & PATCHES', 0, 4.3, 4.35, 4.7, 0.78, INKWOOD, BRASS, size=0.5)
    joke(s, 'SHAKE WELL.\nTHEN RUN.||AGITE ANTES DE USAR.\nDEPOIS CORRA.', 2.9, 5.7, 2.4, 0.95, 0.28, yaw=0.12)
    lamp_by(s, -1.45, 2.5, 3.7, 46, 0.45)
    lamp_by(s, 1.45, 2.5, 3.7, 46, 0.45)
    for q in range(3):
        a = q * TAU / 3 + 0.5
        s.lamp((math.sin(a) * 5.4, 3.4, math.cos(a) * 5.4), 44, MINTLIGHT, 0.8)
    s.point('panel', (0, 0, 6.2), panel={'kind': 'stack'}, radius=4.0)
    s.point('perch', (4.95, 8.3, 1.2), kind='owl')
    s.point('letterbox', (0.0, 0.05, 5.9))
    s.drum(3.55, 11.0, (0, -0.4, 0))
    s.drum(0.9, 3.0, (4.95, 0, 1.7), 'metal')
    s.clear(7.5)
    s.mown(7.0, 4.2)
    s.done()
    return s


def snail(v):
    s = lot(v, 'caracol', 199.0, -12.2, 1771, crook(12.0, 9.0, 0.0, (0.25, 0.3), 0.0, 1.4), 4.6)
    c = s.c
    way = -1.0
    path = smooth_path([(way * -6.6, 0.1, 0.1), (way * -4.6, 0.5, 0.0), (way * -1.6, 0.85, 0.0), (way * 2.0, 0.95, 0.2), (way * 4.3, 1.5, 0.7), (way * 5.5, 3.0, 1.3), (way * 5.9, 4.3, 1.8)], 4)
    n = len(path)
    k = np.linspace(0, 1, n)
    c.tube(path, np.interp(k, [0, 0.12, 0.34, 0.6, 0.78, 0.9, 1], [0.1, 0.7, 1.25, 1.3, 1.1, 0.98, 1.0]), MINT, 13, caps=(True, True))
    head = path[-1]
    ball_(c, tuple(head + (0, 0.1, 0.1)), 1.12, MINT, 15, 10)
    foot = path[: int(n * 0.76)] * (1, 0, 1)
    wide = np.interp(k[: len(foot)], [0, 0.12, 0.34, 0.6, 0.78], [0.03, 0.85, 1.65, 1.75, 1.45])
    wave = 1 + 0.07 * np.cos(np.arange(len(foot)) * 1.9)
    c.sheet([np.stack([foot[:, 0], np.full(len(foot), 0.34), foot[:, 2] + wide * wave * 0.72], 1), np.stack([foot[:, 0], np.full(len(foot), 0.05), foot[:, 2] + wide * wave], 1), np.stack([foot[:, 0], np.full(len(foot), -0.6), foot[:, 2] + wide * wave], 1)], MINT, (0, 0.5, 1))
    c.sheet([np.stack([foot[:, 0], np.full(len(foot), 0.34), foot[:, 2] - wide * wave * 0.72], 1), np.stack([foot[:, 0], np.full(len(foot), 0.05), foot[:, 2] - wide * wave], 1), np.stack([foot[:, 0], np.full(len(foot), -0.6), foot[:, 2] - wide * wave], 1)], MINT, (0, 0.5, -1))
    hx, hy, hz = (float(q) for q in head)
    face_ = math.atan2(way * 0.5, 1.0)
    with c.at(hx, hy + 0.1, hz + 0.1, yaw=face_):
        for sx in (-1, 1):
            stalk = smooth_path([(sx * 0.45, 0.8, 0.3), (sx * 0.62, 1.6, 0.5), (sx * 0.86, 2.3, 0.7)], 3)
            c.tube(stalk, np.linspace(0.24, 0.17, len(stalk)), MINT, 8)
            ball_(c, (sx * 0.88, 2.55, 0.72), 0.48, CREAM, 12, 8)
            c.disc(0.24, (sx * 0.88 - sx * 0.08, 2.52, 1.2), MIDNIGHT, 12, (0, 0, 1))
            c.disc(0.07, (sx * 0.88 - sx * 0.02, 2.62, 1.215), CREAM, 7, (0, 0, 1))
            c.disc(0.24, (sx * 0.62, -0.16, 0.94), ROSE, 11, (sx * 0.55, -0.1, 1))
            c.tube(smooth_path([(sx * 0.88 - 0.36, 3.02, 0.9), (sx * 0.88, 3.16, 0.95), (sx * 0.88 + 0.36, 3.0, 0.9)], 2), 0.07, TIMBER, 5, caps=(True, True))
        a = np.linspace(-2.5, -0.64, 9)
        c.tube(np.stack([np.cos(a) * 0.52, 0.18 + np.sin(a) * 0.4, 1.08 - 0.12 * np.abs(np.cos(a))], 1), 0.06, PLUM, 6, caps=(True, True))
        hat = Hat(1.5, 1.4, 0.92, 1.9, (0.7, 0.1), 0.34, 0.3, wave=0.05, power=2.0)
        with c.at(0.0, 0.0, -0.15, roll=0.06):
            hat.felt(c, 'cloth_red', 14, 9, 0.03, 2)
            hat.under(c, INKWOOD, 14, 0.05)
            hat.band(c, 0.1, 0.24, AMBER, 0.03, 14)
    cx, cy = 1.25, 4.5
    n = 64
    t = np.linspace(0, 2.35 * TAU, n)
    r = 3.25 * np.exp(-0.127 * t)
    thick = 0.43 * r + 0.04
    a = -math.pi / 2 - 0.75 - way * t
    line = np.stack([cx + np.cos(a) * r, cy + np.sin(a) * r, 0.75 * (1 - r / 3.25)], 1)
    c.tube(line, thick, ROSE, 13, caps=(True, True))
    ball_(c, (cx, cy, 0.62), 0.62, ROSE, 12, 7)
    crease = np.stack([cx + np.cos(a) * (r + thick * 0.93), cy + np.sin(a) * (r + thick * 0.93), line[:, 2] + thick * 0.34], 1)
    c.tube(crease[: n - 14], np.maximum(0.05, thick[: n - 14] * 0.1), AMBER, 5)
    for q in range(4, 56, 5):
        d = unit(line[q + 1] - line[q - 1]) * 0.1 * thick[q]
        c.tube([line[q] - d, line[q] + d], thick[q] * 1.02 + 0.02, (PLUM, 'cloth_red')[q % 2], 13, caps=(False, False))
    for q in range(6):
        i = 7 + q * 5
        w = thick[i] * 0.42
        for side in (1, -1) if q < 4 else (1,):
            with c.at(float(line[i][0]), float(line[i][1]), float(line[i][2]) + side * (thick[i] + 0.02), yaw=0.0 if side > 0 else math.pi):
                portal(c, float(w), 0.4 * w + 0.12, spin=0.3 * q, rim_=0.32 * w)
    top = float((line[:, 1] + thick).max())
    peak = float(line[int(np.argmax(line[:, 1] + thick)), 0])
    for sx in (-1, 1):
        c.rail([(peak - 1.35, top + 0.06, sx * 0.55), (peak + 1.35, top + 0.06, sx * 0.55)], 0.12, 0.14, TIMBER, (0, 0, 1))
    for sx in (-1.05, 0.0, 1.05):
        c.box((0.14, 0.12, 1.5), (peak + sx, top - 0.05, 0), TIMBER, c=0.02, along='z')
    for x, y, w, h, m in ((-0.5, 0.14, 1.5, 0.72, 'planks_red'), (0.72, 0.14, 0.8, 1.05, 'cloth_blue'), (-0.42, 0.88, 1.1, 0.56, AMBER)):
        c.box((w, h, 0.72), (peak + x, top + y, 0.0), m, c=0.08, along='x')
        for sx in (-0.3, 0.3):
            c.box((0.1, h + 0.05, 0.77), (peak + x + sx * w, top + y - 0.02, 0.0), INKWOOD, c=0.01)
        c.tube([(peak + x - 0.16, top + y + h, 0), (peak + x - 0.12, top + y + h + 0.14, 0), (peak + x + 0.12, top + y + h + 0.14, 0), (peak + x + 0.16, top + y + h, 0)], 0.035, INKWOOD, 4)
    porch(c, 0.9, 0.35, 0.6, 2.5, 1.35, 2.15, BUTTER, PLUM, 'planks_yellow', 0.42)
    stoop(c, 0.9, 2.65, 1.35, 0.35)
    smoke(s, question(c, (cx + 1.95, cy + 2.2, -0.4), 3.1, 0.9, 0.32, 'brick_red', TEAL, 0.0), 0.7)
    lantern_(c, (peak + 1.5, top + 0.75, 0.5), 0.22)
    joke(s, 'MOVING HOUSE.\nARRIVAL: 2087.||DE MUDANÇA.\nCHEGADA: 2087.', way * -3.6, 4.6, 2.4, 0.95, 0.29, yaw=-way * 0.15)
    lamp_by(s, 2.05, 2.3, 2.35, 46, 0.45)
    s.lamp((hx, hy + 2.4, hz + 2.2), 40, AMBERLIGHT, 0.5, aim=(hx, hy + 1.0, hz))
    s.lamp((cx - 1.5, 5.4, 4.0), 60, '#ffb0d0', 0.7, aim=(cx, cy, 0))
    s.point('perch', (cx + 0.7, top + 1.25, 0.1), kind='owl')
    s.point('letterbox', (0.9, 0.05, 4.9))
    s.point('animal', (hx, hy + 0.2, hz + 1.2), kind='snail')
    s.solid((11.0, 2.4, 2.8), (way * -0.3, -0.4, 0.2))
    s.solid((7.6, 7.0, 2.4), (cx, 1.4, 0.2))
    s.solid((2.2, 5.0, 2.2), (hx - way * 0.2, 0.0, hz))
    s.clear(9.0)
    s.mown(7.6, 3.0)
    s.done()
    return s


def boot(v):
    s = lot(v, 'bota', 174.5, -11.8, 1781, crook(13.0, 9.0, 0.0, (-0.6, 0.2), 0.0, 1.5), 4.6)
    c = s.c
    toe = 1.0
    xs = np.array([-2.9, -2.6, -1.4, 0.4, 2.2, 3.6, 4.8, 5.7, 6.1])
    tall = np.array([1.2, 2.5, 3.2, 3.5, 2.9, 2.5, 2.35, 1.7, 0.7])
    wide = np.array([1.1, 1.85, 2.15, 2.2, 2.2, 2.35, 2.25, 1.6, 0.6])
    a = np.linspace(-math.pi / 2, 1.5 * math.pi, 20, endpoint=False)
    rings = []
    for x, h, w in zip(xs, tall, wide):
        y = np.where(np.sin(a) > 0, 1.0 + np.abs(np.sin(a)) ** 0.8 * (h - 1.0 if h > 1.3 else 0.3), 1.0 - np.abs(np.sin(a)) ** 0.5 * 0.6)
        rings.append(np.stack([np.full(20, toe * x), y, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.7 * w], 1))
    c.loft(rings, PLUM, True, (True, True))
    sole = np.linspace(0, TAU, 33)
    edge = np.stack([1.6 + np.sign(np.cos(sole)) * np.abs(np.cos(sole)) ** 0.75 * 4.75, np.sign(np.sin(sole)) * np.abs(np.sin(sole)) ** 0.72 * 2.5], 1)
    edge[:, 1] *= np.interp(edge[:, 0], [-3.2, -0.6, 1.0, 4.0, 6.4], [0.82, 0.92, 0.84, 1.02, 0.8])
    lay = lambda y, k: np.stack([toe * (1.6 + (edge[:-1, 0] - 1.6) * k), np.full(32, y), edge[:-1, 1] * k], 1)
    c.loft([lay(-0.9, 0.98), lay(0.42, 1.0), lay(0.72, 1.02), lay(0.8, 0.96)], INKWOOD, True, (False, True), facing=(1, 0, 0))
    c.tube(np.vstack([lay(0.62, 1.03), lay(0.62, 1.03)[:1]]), 0.09, AMBER, 5, caps=(False, False))
    shaft = Storey(2.4, 7.6, 4.5, 4.3, PLUM, at=(-0.5 * toe, 0.0), power=2.6)
    wob = np.linspace(2.4, 7.6, 7)
    u = np.linspace(0, 1, 26, endpoint=False)
    c.loft([shaft.at(u, y, 0.16 * math.sin(q * 2.2) + 0.05 * q) for q, y in enumerate(wob)], PLUM, True, (False, False))
    for y, r, m in ((7.55, 0.42, CREAM), (7.95, 0.34, CREAM)):
        c.tube(np.vstack([shaft.at(u, y, 0.32), shaft.at(u[:1], y, 0.32)]), r, m, 7, caps=(False, False))
    for q in range(5):
        c.loft([shaft.at(u, 8.0 + q * 0.32, 0.1), shaft.at(u, 8.34 + q * 0.32, 0.1)], ('cloth_red', CREAM)[q % 2], True, (False, False))
    hat = Hat(4.6, 4.4, 9.55, 5.6, (1.9, 0.9), 0.8, 0.34, wave=0.16, spin=2.0, at=(-0.5 * toe, 0.0), power=2.6)
    hat.scales(c, MOSS, 8, 0.95, AMBER, 0.08, 0.13, 0.0, TEAL, 3)
    hat.under(c, INKWOOD, 26, 0.2)
    hat.tassel(c, 'pom', 0.46, 0.6)
    peep(c, hat, 0.2, 0.02, 0.85, MOSS, GLOW, 'arch', 0.6)
    for q in range(5):
        y = 4.1 + q * 0.72
        for sz in (-1, 1):
            p0 = shaft.at(0.25 + sz * 0.055, y, 0.2)
            ball_(c, tuple(float(t) for t in p0), 0.13, BRASS, 7, 4)
        p, r = shaft.at(0.195, y, 0.26), shaft.at(0.305, y + 0.72 if q < 4 else y, 0.26)
        o, w = shaft.at(0.305, y, 0.26), shaft.at(0.195, y + 0.72 if q < 4 else y, 0.26)
        mid = shaft.at(0.25, y + (0.36 if q < 4 else 0), 0.42)
        c.tube([p, mid, r], 0.075, AMBER, 5)
        c.tube([o, mid, w], 0.075, AMBER, 5)
    strap = shaft.at(np.linspace(0.62, 1.4, 22), 3.75, 0.16)
    strap[:, 1] += np.linspace(0.35, -0.2, 22)
    c.rail(strap, 0.62, 0.14, AMBER, strap * (1, 0, 1) - (-0.5 * toe, 0, 0), profile=FLAT, caps=(True, True))
    p, n_ = shaft.at(0.03, 3.62, 0.3), shaft.normal(np.array(0.03))
    buckle(c, tuple(float(t) for t in p), 1.25, 1.05, BRASS, GLOW, 0.2, 0.22, math.atan2(n_[0], n_[1]))
    with c.at(-0.5 * toe, 6.05, shaft.front(0) + 0.34):
        portal(c, 0.72, 0.5)
    for q in (2, 3):
        yaw = q * math.pi / 2
        p = shaft.at(q / 4, 5.6, 0.08)
        with c.at(float(p[0]) + math.sin(yaw) * 0.25, 5.7, float(p[2]) + math.cos(yaw) * 0.25, yaw=yaw):
            portal(c, 0.62, 0.5)
    for yaw in (0.0, math.pi):
        with c.at(3.9 * toe, 1.62, 2.3 * math.cos(yaw), yaw):
            portal(c, 0.56, 0.5)
    c.sheet([[(toe * (1.75 + dx), 1.35 + dy, 2.26 - 0.1 * abs(dy - 0.4)) for dx in (0, 0.9)] for dy in (0, 0.85)], 'cloth_blue', (0, 0, 1))
    for q in range(4):
        for dx, dy, roll in ((0.22 * q + 0.1, 0.02, 0), (0.22 * q + 0.1, 0.84, 0)):
            c.box((0.12, 0.05, 0.03), (toe * (1.75 + dx), 1.32 + dy, 2.27), CREAM, c=0.0, along='x')
    porch(c, -1.0 * toe, 0.42, 1.4, 2.75, 1.4, 2.2, BUTTER, MOSS, 'planks_red', 0.42)
    stoop(c, -1.0 * toe, 2.95, 1.4, 0.42)
    smoke(s, question(c, (-1.7 * toe, 10.6, -1.0), 2.7, 0.9, 0.3, 'brick_red', AMBER, 0.2), 0.7)
    joke(s, 'LOOKING FOR ONE GIANT\nWITH THE OTHER SHOE.||PROCURA-SE GIGANTE\nCOM O OUTRO PÉ.', 4.4 * toe, 5.0, 2.8, 0.95, 0.27, yaw=0.12 * toe)
    lamp_by(s, -2.3 * toe, 2.4, 2.4, 46, 0.45)
    s.lamp((3.4, 2.8, 4.2), 40, AMBERLIGHT, 0.5)
    s.point('perch', (4.6 * toe, 2.6, 0.0), kind='owl')
    s.point('letterbox', (-1.0 * toe, 0.05, 5.1))
    s.solid((9.4, 3.2, 4.5), (1.6 * toe, -0.4, 0))
    s.drum(2.4, 7.4, (-0.5 * toe, 2.4, 0), 'wood')
    s.clear(8.2)
    s.mown(5.6, 3.0, (1.4, 0, 0))
    s.done()
    return s


def pumpkin_house(v):
    s = lot(v, 'moranga', 84.0, 10.8, 1791, crook(9.0, 6.0, 0.0, (0.35, 0.2), 0.0, 1.4), 4.4)
    c = s.c
    n, ribs, r, high = 60, 10, 3.45, 5.6
    a = np.linspace(0, TAU, n, endpoint=False)
    rib = 1 - 0.13 * (0.5 + 0.5 * np.cos(a * ribs + math.pi)) ** 2.0
    f = np.array([-0.24, -0.08, 0.08, 0.3, 0.55, 0.77, 0.91, 0.98, 0.94])
    k = np.array([0.5, 0.74, 0.92, 1.03, 1.0, 0.8, 0.52, 0.26, 0.08])
    c.loft([np.stack([np.sin(a) * rib * r * q, np.full(n, t * high), np.cos(a) * rib * r * q], 1) for t, q in zip(f, k)], ORANGE, True, (False, True), facing=(0, 0, 1))
    c.uv = [np.full_like(q, 0.3) for q in c.uv]

    def on(x, y):
        q = float(np.interp(y / high, f, k)) * r
        t = math.asin(max(-1.0, min(1.0, x / q)))
        return q * math.cos(t) * (1 - 0.13 * (0.5 + 0.5 * math.cos(t * ribs + math.pi)) ** 2.0) + 0.035
    for sx in (-1, 1):
        x, y = sx * 1.75, 4.05
        with c.at(x, y, on(x, y) - 0.02, yaw=math.asin(x / r) * 0.8, pitch=-0.3, roll=0.22 * sx):
            star(c, (0, 0, 0.0), 0.92, TIMBER, 0.12, inner=0.52, back=False)
            star(c, (0, 0, 0.06), 0.72, GLOW, 0.2, inner=0.52, back=False)
    for yaw in (1.15, 2.2, -1.15, -2.2, math.pi):
        with c.at(yaw=yaw):
            pane(c, 0, 1.6, 1.15, 1.4, r * 0.98, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.3)
    porch(c, 0, 0.3, 2.2, 3.75, 1.45, 2.2, ORANGE, MOSS, 'planks_green', 0.45)
    stoop(c, 0, 3.95, 1.45, 0.3)
    stem = smooth_path([(0, 5.2, 0), (0.05, 5.9, 0), (0.35, 6.6, 0.05), (1.1, 7.1, 0.15), (1.6, 7.6, 0.2)], 4)
    c.tube(stem, np.interp(np.linspace(0, 1, len(stem)), [0, 0.25, 0.8, 1], [0.95, 0.5, 0.36, 0.44]), MOSS, 9, caps=(False, False))
    t = unit(stem[-1] - stem[-2])
    c.disc(0.32, stem[-1] + t * 0.01, MIDNIGHT, 9, t)
    s.point('smoke', tuple(float(q) for q in stem[-1] + t * 0.3), size=0.7)
    rng = random.Random(6)
    for q in range(6):
        b = q * TAU / 6 + 0.35
        p = [(math.sin(b) * 0.6, 5.35, math.cos(b) * 0.6), (math.sin(b + 0.1) * 1.9, 5.35, math.cos(b + 0.1) * 1.9), (math.sin(b - 0.06) * 3.0, 4.4, math.cos(b - 0.06) * 3.0)]
        c.tube(smooth_path(p, 3), 0.075, MOSS, 5)
        o = np.array((math.sin(b), 0, math.cos(b)))
        side = np.array((math.cos(b), 0, -math.sin(b)))
        root = np.array((0, 5.42, 0)) + o * 0.5
        w = np.array([0.1, 0.62, 0.8, 0.5, 0.04])
        g = np.stack([[root + o * d + side * sx * w[i] + (0, h - 0.12 * abs(sx), 0) for sx in (-1, 0, 1)] for i, (d, h) in enumerate(((0.0, 0.1), (0.6, 0.3), (1.2, 0.18), (1.75, -0.12), (2.15, -0.5)))])
        c.sheet(g, LEAF, (0, 1, 0))
        c.sheet(g - (0, 0.03, 0), LEAF, (0, -1, 0))
    curl_ = np.linspace(0, 3.4 * TAU, 34)
    c.tube(np.stack([-0.9 - np.linspace(0, 1.5, 34), 5.75 + np.sin(curl_) * 0.24, 0.6 + np.cos(curl_) * 0.24], 1), 0.045, MOSS, 4)
    joke(s, "DON'T KNOCK.\nIT ECHOES.||NÃO BATA.\nFAZ ECO.", -3.3, 5.1, 1.9, 0.95, 0.3, yaw=-0.15)
    lamp_by(s, 1.4, 2.45, 3.6, 46, 0.45)
    lamp_by(s, -1.4, 2.45, 3.6, 40, 0.45)
    for x, z, k_ in ((3.7, 3.4, 1.5), (4.6, 2.5, 1.0), (-3.9, 2.8, 1.25)):
        s.loose('abobora', (x, s.ground(x, z) + 0.02, z), 0.4 * x, k_)
    s.lamp((0, 4.2, 6.0), 50, AMBERLIGHT, 0.6, aim=(0, 3.4, 2.0))
    s.point('perch', (0.9, 7.5, 0.1), kind='owl')
    s.point('letterbox', (0, 0.05, 5.9))
    s.drum(3.3, 5.4, (0, -0.4, 0), 'wood')
    s.clear(7.0)
    s.mown(3.9, 4.0)
    s.done()
    return s
