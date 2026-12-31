from mistico_blob import *


def lying(c, w, h, d, m, ribs=(), line=BRASS, over=0.36, cover=0.3, lines=4):
    for y in (0.0, h - cover):
        c.box((w, cover, d), (0, y, 0), m, c=0.09, along='x')
    half, front, low, high = w / 2 - over * 0.8, d / 2 - over, cover, h - cover
    c.sheet([[(x, y, front) for x in np.linspace(-half, half, 5)] for y in (low, high)], CREAM, (0, 0, 1))
    for s in (-1, 1):
        c.sheet([[(s * half, y, z) for z in (-d / 2, 0, front)] for y in (low, high)], CREAM, (s, 0, 0))
    for q in range(lines):
        y = lerp(low, high, (q + 0.7) / (lines + 0.4))
        c.face([(-half, y, front + 0.012), (half, y, front + 0.012), (half, y + 0.05, front + 0.012), (-half, y + 0.05, front + 0.012)], PALEWOOD, (0, 0, 1))
        for s in (-1, 1):
            c.face([(s * (half + 0.012), y, -d / 2), (s * (half + 0.012), y, front), (s * (half + 0.012), y + 0.05, front), (s * (half + 0.012), y + 0.05, -d / 2)], PALEWOOD, (s, 0, 0))
    t = np.linspace(0, 1, 7)
    y, z = t * h, -d / 2 - 0.42 * np.sin(t * math.pi) ** 0.7
    c.sheet([np.stack([np.full(7, x), y, z], 1) for x in (-w / 2, 0, w / 2)], m, (0, 0, -1))
    for s in (-1, 1):
        c.face(np.stack([np.full(7, s * w / 2), y, z], 1), m, (s, 0, 0))
    for x in ribs:
        c.rail(np.stack([np.full(7, x), y, z - 0.05], 1), 0.24, 0.14, line, (0, 0, -1), profile=FLAT, caps=(True, True))


def open_book(c, long=4.9, deep=6.6, ang=0.66, m=INDIGO):
    high = long * math.sin(ang) + 0.1
    for s in (-1, 1):
        with c.at(0, high, 0, roll=-s * ang):
            c.box((long, 0.2, deep), (s * long / 2, -0.1, 0), m, c=0.07, along='x')
            for z in (-1, 1):
                c.box((0.6, 0.28, 0.6), (s * (long - 0.28), -0.14, z * (deep / 2 - 0.28)), BRASS, c=0.08)
            star(c, (s * long * 0.55, 0.12, 0.2), 0.95, STARRY, 0.12, pitch=-math.pi / 2, roll=0.3 * s)
            for q in range(4):
                star(c, (s * long * (0.2 + 0.2 * q), 0.12, 2.3 * (-1) ** q), 0.26, STARRY, 0.14, pitch=-math.pi / 2, roll=q)
            k = np.linspace(0.03, 0.95, 9)
            thick = 0.66 * np.sin(math.pi * (0.1 + 0.86 * k)) ** 0.6
            edge = deep / 2 - 0.26
            low = np.stack([s * k * long, -0.1 - thick], 1)
            c.sheet([np.c_[low, np.full(9, z)] for z in (-edge, 0, edge)], CREAM, (0, -1, 0))
            for z in (-1, 1):
                roof_ = np.stack([s * k * long, np.full(9, -0.09)], 1)
                c.sheet([np.c_[low, np.full(9, z * edge)], np.c_[roof_, np.full(9, z * edge)]], CREAM, (0, 0, z))
                for f in (0.3, 0.6):
                    line = np.stack([s * k * long, -0.1 - thick * f], 1)
                    c.sheet([np.c_[line, np.full(9, z * (edge + 0.012))], np.c_[line + (0, 0.04), np.full(9, z * (edge + 0.012))]], PALEWOOD, (0, 0, z))
    c.tube([(0, high + 0.02, -deep / 2 - 0.08), (0, high + 0.02, deep / 2 + 0.08)], 0.3, m, 9, caps=(True, True))
    for q in range(4):
        z = lerp(-deep / 2 + 0.6, deep / 2 - 0.6, q / 3)
        c.tube([(0, high + 0.02, z - 0.1), (0, high + 0.02, z + 0.1)], 0.36, BRASS, 9, caps=(True, True))
    return high


def books(v):
    s = lot(v, 'livraria', 30.5, 10.9, 1701, crook(14.0, 8.0, 0.0, (-0.5, 0.25), 0.03), 4.4)
    c = s.c
    boulders(c, Storey(-1.2, 0.12, 8.3, 6.4, ROCKS), 1.3, ROCKS, 1.5, 0.2, rows=2)
    with c.at(0, 0.08, 0, yaw=0.05):
        lying(c, 8.8, 3.3, 6.8, PLUM, (-3.4, -1.2, 1.2, 3.4))
        z = 3.05
        door(c, -2.35, 0.3, 1.5, 2.4, 'planks_yellow', z, 0.26, 1, True, False, True)
        pane(c, 1.4, 0.82, 3.2, 1.72, z, 'arch', GLOW, TIMBER, (3, 1), 0.24, 0.34)
        for q in (1, 3):
            with c.at(yaw=q * math.pi / 2):
                pane(c, -0.4, 0.95, 1.3, 1.45, 4.12, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.28)
    stoop(c, -2.35, 3.4, 1.6, 0.36)
    with c.at(-0.25, 3.4, -0.1, yaw=math.pi - 0.1):
        lying(c, 7.8, 2.5, 6.3, TEAL, (-3.3, -1.95, 1.95, 3.3))
        for x in (-2.62, 2.62):
            with c.at(x, 0.82, -3.5, yaw=math.pi):
                pane(c, 0, 0, 0.86, 0.86, 0.0, 'round', GLOW, TIMBER, (1, 1), 0.16, 0.24)
    a = -0.1
    s.text('404||404', (-0.25 + math.sin(a) * 3.62, 3.4 + 1.42, -0.1 + math.cos(a) * 3.62), a, size=1.25, color='#ffd773', width=3.2, glow=1.6)
    s.text('BOOKSHOP||LIVRARIA', (-0.25 + math.sin(a) * 3.6, 3.4 + 0.62, -0.1 + math.cos(a) * 3.6), a, size=0.42, color='#fff0d0', width=3.2, glow=1.2)
    with c.at(0.35, 5.92, 0.05, yaw=0.2):
        lying(c, 6.7, 2.0, 5.5, AMBER, (-2.4, 2.4), PLUM)
        for x in (-1.95, 0.0, 1.95):
            pane(c, x, 0.42, 1.0, 1.12, 2.4, 'arch', GLOW, TIMBER, (1, 1), 0.18, 0.26)
    with c.at(0.1, 7.88, 0, yaw=-0.12):
        high = open_book(c)
        for q in (-1, 1):
            c.face([(-3.2, 0.0, q * 2.75), (3.2, 0.0, q * 2.75), (0, 2.45, q * 2.75)], LILAC, (0, 0, q))
            with c.at(yaw=0 if q > 0 else math.pi):
                pane(c, 0, 0.32, 1.15, 1.15, 2.77, 'round', GLOW, TIMBER, (1, 1), 0.18, 0.26)
    path = smooth_path([(0.25, 11.1, 3.3), (0.5, 9.9, 3.85), (0.42, 8.5, 3.6), (0.85, 6.9, 3.7), (0.75, 5.5, 4.05), (1.0, 4.3, 4.1)], 3)
    for z in (0.0, -0.03):
        c.sheet(np.stack([path + (-0.22, 0, z), path + (0.22, 0, z)], 1), 'cloth_red', (0, 0, 1 if z == 0 else -1))
        for sx in (-1, 1):
            p = path[-1]
            c.face([(p[0] + sx * 0.22, p[1], p[2] + z), (p[0], p[1], p[2] + z), (p[0] + sx * 0.22, p[1] - 0.42, p[2] + z)], 'cloth_red', (0, 0, 1 if z == 0 else -1))
    smoke(s, question(c, (2.7, 8.6, -1.7), 3.3, 1.0, 0.36, 'brick_red', AMBER, 0.2), 0.8)
    for sx in (-0.26, 0.26):
        c.tube([(3.7 + sx, 0.0, 5.0), (3.0 + sx, 5.75, 3.55)], 0.06, TIMBER, 5)
    for q in range(8):
        k = (q + 0.7) / 8.4
        x, y, z = lerp(3.7, 3.0, k), 5.75 * k, lerp(5.0, 3.55, k)
        c.tube([(x - 0.28, y, z), (x + 0.28, y, z)], 0.045, TIMBER, 4)
    for q, m in enumerate(('cloth_red', 'cloth_blue')):
        tome(c, 1.15, 0.22, 0.86, (0.4, 0.22 * q, 4.7), m, 0.2 + 0.4 * q)
    s.spot((0.4, 0.0, 4.75), 0.0, 'read', 0.44)
    lamp_by(s, -3.5, 2.75, 3.1)
    lamp_by(s, -1.15, 2.75, 3.1, 40)
    s.lamp((-0.3, 5.6, 5.2), 40, AMBERLIGHT, 0.4, aim=(-0.3, 4.6, 3.5))
    joke(s, 'BOOK NOT FOUND.\nTRY THE ROOF.||LIVRO NÃO ENCONTRADO.\nTENTE NO TELHADO.', -4.7, 5.0, 2.5, 0.95, 0.27, yaw=-0.2)
    s.point('books', (0.1, 13.4, 0), radius=4.6, height=3.4, count=7)
    s.point('perch', (0.0, high + 8.2, 2.6), kind='owl')
    s.point('letterbox', (-2.35, 0.05, 5.4))
    footing(s, 8.8, 6.9, 11)
    s.done()
    return s


POST = (('github', 'GitHub', 'github.svg', MIDNIGHT), ('linkedin', 'LinkedIn', 'linkedin.svg', 'cloth_blue'), ('discord', 'Discord', 'discord.svg', PLUM), ('gmail', 'Email||E-mail', 'mail.svg', 'cloth_red'), ('curriculo', 'Resume||Currículo', 'resume.svg', TEAL))


def letterwall(s, cx, cz, yaw, items, title=None, gap=2.35, seed=1):
    c = s.k
    n = len(items)
    w = gap * n + 0.4
    g = s.ground(cx, cz)
    out = lambda dx, y, dz: (cx + math.cos(yaw) * dx + math.sin(yaw) * dz, g + y, cz - math.sin(yaw) * dx + math.cos(yaw) * dz)
    rng = random.Random(seed)
    with c.at(cx, g, cz, yaw):
        c.box((w + 0.3, 0.62, 0.74), (0, -0.4, 0), ROCKS, c=0.1, along='x', step=1.6)
        c.box((w, 3.0, 0.2), (0, 0.2, -0.2), TIMBER, c=0.03, along='x', step=2.2)
        for sx in (-1, 1):
            c.rail(smooth_path([(sx * w / 2, -0.4, -0.08), (sx * (w / 2 + 0.12), 1.6, -0.08), (sx * w / 2, 3.5, -0.08)], 2), 0.3, 0.34, INKWOOD, (0, 0, 1), 0.05)
        x = np.linspace(-w / 2 - 0.5, w / 2 + 0.5, 11)
        sway = 0.14 * np.sin(x * 1.25 + seed) + 0.25 * np.abs(x / (w / 2 + 0.5)) ** 3
        rows = [np.stack([x, y + sway, np.full(11, z)], 1) for y, z in ((3.14, 0.9), (3.42, 0.55), (3.68, 0.1), (3.72, -0.15), (3.3, -0.7))]
        c.sheet(rows, 'roof_shingles', (0, 1, 0.3))
        c.sheet([rows[0] - (0, 0.02, 0), rows[2] - (0, 0.3, 0), rows[-1] - (0, 0.02, 0)], INKWOOD, (0, -1, 0))
        c.rail(rows[0], 0.16, 0.12, AMBER, (0, 0, 1), profile=FLAT, caps=(True, True))
        many = int(w / 0.52)
        for r, y in enumerate((0.36, 0.82)):
            for q in range(many):
                px = lerp(-w / 2 + 0.32, w / 2 - 0.32, q / (many - 1))
                c.face([(px - 0.2, y, -0.085), (px + 0.2, y, -0.085), (px + 0.2, y + 0.36, -0.085), (px - 0.2, y + 0.36, -0.085)], MIDNIGHT, (0, 0, 1))
                if rng.random() < 0.62:
                    t = rng.uniform(-0.05, 0.05)
                    c.face([(px - 0.14, y + 0.02, 0.0), (px + 0.14, y + 0.02 + t, 0.0), (px + 0.14, y + 0.2 + t, 0.05), (px - 0.14, y + 0.2, 0.05)], (CREAM, 'cloth_white', BUTTER)[q % 3], (0, 0, 1))
            c.box((w - 0.1, 0.07, 0.3), (0, y - 0.075, 0.0), PALEWOOD, c=0.01, along='x')
        for q, (_, _, file, m) in enumerate(items):
            px = (q - (n - 1) / 2) * gap
            with c.at(px, 1.5, 0.16, roll=0.045 * (-1) ** q):
                shape = outline(1.62, 1.72, 'arch', 6)
                k = len(shape)
                front = np.c_[shape, np.full(k, 0.5)]
                c.face(front, m, (0, 0, 1))
                c.sheet([np.c_[shape, np.full(k, -0.3)], front], m, lambda q_: q_[0, k // 2] * (0, 1, 0))
                c.rail(front * (1.0, 1.0, 1), 0.12, 0.12, BRASS, (0, 0, 1), profile=FLAT, caps=(False, False))
                with c.at(0, 0.98, 0.5):
                    glyph(c, file, 1.02, CREAM, 0.03)
                c.box((0.9, 0.08, 0.03), (0, 0.2, 0.505), CREAM if m == MIDNIGHT else MIDNIGHT, c=0.0, along='x')
                c.tube([(0.86, 0.5, 0.2), (0.98, 1.2, 0.2)], 0.035, BRASS, 5)
                c.face([(0.97, 0.9, 0.21), (1.0, 1.24, 0.21), (1.42, 1.16, 0.21), (1.38, 0.86, 0.21)], 'cloth_red', (0, 0, 1))
                c.face([(0.97, 0.9, 0.19), (1.0, 1.24, 0.19), (1.42, 1.16, 0.19), (1.38, 0.86, 0.19)], 'cloth_red', (0, 0, -1))
        if title:
            c.box((4.7, 0.86, 0.16), (0, 3.62, 0.62), INKWOOD, c=0.05, along='x')
            for y in (3.6, 4.44):
                c.box((4.9, 0.1, 0.24), (0, y, 0.62), BRASS, c=0.02, along='x')
            for sx in (-1, 1):
                star(c, (sx * 2.5, 4.05, 0.7), 0.34, STARRY, 0.3)
    keep, s.flex = s.flex, None
    if title:
        s.text(title, out(0, 4.06, 0.72), yaw, size=0.56, color='#ffe9c0', width=4.3, glow=1.4)
    for q, (id_, label, _, _) in enumerate(items):
        px = (q - (n - 1) / 2) * gap
        s.text(label, out(px, 1.36, 0.32), yaw, size=0.24, color='#ffe9c0', width=gap * 0.86, glow=0.8)
        s.point('panel', out(px, 0.0, 2.5), yaw, panel={'kind': 'social', 'id': id_}, radius=2.4)
    for q in range(n):
        px = (q - (n - 1) / 2) * gap
        s.lamp(out(px, 3.0, 1.5), 28, AMBERLIGHT, 0.3, aim=out(px, 1.6, 0.2))
    x, y, z = out(0, 1.6, -0.05)
    s.solid((w + 0.4, 3.4, 0.7), (x, y - 1.7, z), yaw)
    s.flex = keep


def eye_proto(v):
    c = Clay(1712)
    c.disc(0.5, (0, -0.3, 0), MIDNIGHT, 18, (0, 0, 1))
    c.disc(0.15, (0.16, -0.12, 0.02), CREAM, 10, (0, 0, 1))
    c.disc(0.07, (-0.18, -0.46, 0.02), CREAM, 8, (0, 0, 1))
    v.proto('pupila_coruja', c, reach=220, shadow=False)


def owl(v):
    eye_proto(v)
    s = lot(v, 'correio', 129.0, -10.7, 1711, crook(12.0, 8.0, 0.0, (0.3, 0.35), 0.03), 4.8)
    c = s.c
    body = Blob([(-1.2, 2.9, 2.6), (0.2, 3.45, 3.1), (2.3, 3.95, 3.5), (4.3, 3.75, 3.3), (5.7, 3.3, 2.95), (7.1, 3.5, 3.0), (8.3, 3.0, 2.6), (9.0, 1.9, 1.7), (9.25, 0.3, 0.3)], 2.3)
    body.loft(c, SKY, np.linspace(-1.2, 9.25, 13), 28)
    base = Storey(-0.9, 0.5, 7.3, 6.6, ROCKS, power=2.3)
    boulders(c, base, 1.4, ROCKS, 1.35, 0.2, (base.share(0), 0.05))
    feathers(c, body, -0.92, 0.92, 3.75, 5.6, 4, 0.82, (CREAM, LILAC), 0.05, 1.5)
    for q in (-1, 1):
        a0, a1 = sorted((q * 1.02, q * 2.4))
        feathers(c, body, a0, a1, 1.5, 5.7, 5, 0.98, (TEAL, INDIGO, TEAL), 0.26, 1.65, lift=0.2)
        c.tube(body.at(np.linspace(q * 0.98, q * 2.45, 8), 5.8, 0.2), [0.12, 0.3, 0.4, 0.42, 0.42, 0.38, 0.28, 0.1], TEAL, 7, caps=(True, True))
        with c.at(q * 1.42, 6.75, 2.3, yaw=q * 0.2):
            with c.at(pitch=math.pi / 2):
                c.lathe([(1.5, 0.0), (1.7, 0.3), (1.64, 0.56), (1.34, 0.7)], CREAM, 22)
                c.lathe([(1.36, 0.6), (1.4, 0.82), (1.2, 0.9), (1.12, 0.74)], BRASS, 22)
            c.disc(1.2, (0, 0, 0.74), GLOW, 24, (0, 0, 1))
            for b in (0.0, math.pi / 2):
                with c.at(roll=b + 0.3):
                    c.box((0.07, 2.3, 0.05), (0, -1.15, 0.77), TIMBER, c=0.0)
            with c.at(0, 0, 0.92, roll=-q * 0.2):
                a = np.linspace(0.1, math.pi - 0.1, 11)
                lid = np.stack([np.cos(a) * 1.3, np.sin(a) * 1.3, np.zeros(11)], 1)
                lid[:, 1] = np.maximum(lid[:, 1], 0.42)
                c.face(lid, INDIGO, (0, 0, 1))
                c.tube([(-1.3, 0.42, 0.02), (0, 0.36, 0.06), (1.3, 0.42, 0.02)], 0.09, MIDNIGHT, 6, caps=(True, True))
        x, z = q * 1.42 + math.sin(q * 0.2) * 0.86, 2.3 + math.cos(0.2) * 0.86
        s.mover(f'olho {q}', ['pupila_coruja'], 'swing', (x, 6.62, z), q * 0.2, axis='z', angle=1.0, period=7.0, phase=0.0)
        c.tube(smooth_path([(q * 0.12, 7.5, 3.1), (q * 1.3, 8.35, 2.9), (q * 2.5, 9.2, 2.3), (q * 3.35, 10.5, 1.7), (q * 4.0, 10.2, 1.4)], 3), np.interp(np.linspace(0, 1, 13), [0, 0.3, 0.6, 1], [0.2, 0.5, 0.5, 0.05]), INDIGO, 8, caps=(True, True))
        port(c, body, q * 2.45, 1.35, 1.1, 1.1, 'round')
        for i in range(3):
            x = q * (2.35 + (i - 1) * 0.4)
            c.tube(smooth_path([(x * 0.98, 0.42, 3.0), (x, 0.5, 3.7), (x * 1.02 + 0.1 * (i - 1), 0.02, 4.25)], 2), [0.3, 0.3, 0.26, 0.2, 0.08], AMBER, 6, caps=(False, True))
    feathers(c, body, -0.8, 0.8, 8.0, 8.8, 2, 0.8, (INDIGO, TEAL), 0.08, 1.4)
    beak = smooth_path([(0, 6.7, 2.6), (0, 6.15, 3.5), (0, 5.4, 4.0), (0, 4.9, 3.75)], 4)
    c.tube(beak, np.interp(np.linspace(0, 1, len(beak)), [0, 0.35, 0.7, 1], [0.3, 0.54, 0.38, 0.03]), AMBER, 8, caps=(True, True))
    with c.at(0.0, 4.62, 4.05, roll=0.1):
        envelope(c, 2.3, 1.45, 0.18)
    porch(c, 0, 0.35, 2.3, 3.6, 1.6, 2.4, SKY, TEAL, 'planks_red', 0.5)
    stoop(c, 0, 3.75, 1.6, 0.35)
    smoke(s, question(c, (-0.9, 8.7, -1.2), 2.7, 0.9, 0.34, 'brick_red', AMBER, 0.2), 0.8)
    lamp_by(s, -1.55, 2.6, 3.45, 30, 0.5)
    lamp_by(s, 1.55, 2.6, 3.45, 30, 0.5)
    s.lamp((0, 4.6, 6.4), 34, AMBERLIGHT, 0.5, aim=(0, 4.6, 3.6))
    letterwall(s, 8.35, 2.6, -0.16, POST[:3], 'OWL POST||CORREIO CORUJA', seed=1)
    letterwall(s, -7.1, 2.9, 0.16, POST[3:], None, seed=4)
    for x, y, z in ((-3.4, 10.55, 1.7), (3.4, 10.55, 1.7)):
        s.point('perch', (x, y, z), kind='owl')
    s.point('letterbox', (0, 0.05, 5.7))
    s.point('letterbox', (5.2, 0.05, 5.4))
    s.solid((7.4, 9.2, 6.4), (0, -0.6, 0))
    s.clear(9.5)
    s.mown(9.5, 3.6, (0.6, 0, 1.0))
    s.done()
    return s


def cup_sign(v):
    c = Clay(1722)
    chains(c, 0.7, 0.62)
    c.lathe_at((0, -2.15, 0), [(0.1, 0), (0.55, 0.02), (0.6, 0.1), (0.95, 0.75), (1.0, 1.3), (0.9, 1.32), (0.84, 0.8), (0.1, 0.5)], LILAC, 16)
    c.lathe_at((0, -0.98, 0), [(0.88, 0.0), (0.01, 0.02)], 'planks_red', 16)
    b = np.linspace(-1.35, 1.35, 9)
    c.tube(np.stack([np.zeros(9), -1.45 + np.sin(b) * 0.42, -0.86 - np.cos(b) * 0.5], 1), 0.12, 'cloth_blue', 7)
    for y in (-2.0, -0.98):
        r = 0.72 if y < -1.5 else 1.0
        a = np.linspace(0, TAU, 19)
        c.tube(np.stack([np.cos(a) * r, np.full(19, y), np.sin(a) * r], 1), 0.045, 'cloth_blue', 5, caps=(False, False))
    moon(c, (0, -0.55, 0.62), 0.62, STARRY, 0.3, yaw=math.pi / 2, roll=0.3)
    for q in (-1, 1):
        star(c, (q * 0.98, -1.45, 0.0), 0.3, 'cloth_blue', 0.2, yaw=q * math.pi / 2)
    v.proto('placa_xicara', c, reach=260)


def table_proto(v):
    c = Clay(1723)
    c.lathe([(0.34, -0.1), (0.2, 0.2), (0.17, 0.62)], CREAM, 9)
    c.lathe([(0.2, 0.52), (0.72, 0.6), (0.84, 0.7), (0.76, 0.78), (0.01, 0.8)], 'cloth_red', 16)
    for q in range(5):
        a = q * TAU / 5
        c.disc(0.09, (math.sin(a) * 0.62, 0.795, math.cos(a) * 0.62), CREAM, 8, (0, 1, 0))
    for q in (-1, 1):
        c.lathe_at((q * 1.18, 0, 0), [(0.2, -0.1), (0.12, 0.3), (0.34, 0.36), (0.36, 0.42), (0.28, 0.46), (0.01, 0.47)], PALEWOOD, 11)
        c.lathe_at((q * 0.36, 0.8, 0.1 * q), [(0.02, 0), (0.09, 0.0), (0.14, 0.12), (0.12, 0.12), (0.01, 0.08)], LILAC, 9)
    lantern_(c, (0, 1.12, -0.05), 0.15)
    v.proto('mesa_lua', c, reach=130, solids=[{'shape': 'cylinder', 'at': (0, 0.4, 0), 'radius': 0.8, 'height': 0.8, 'surface': 'wood'}])


def table(v, s, x, z, yaw):
    g = s.ground(x, z)
    s.place('mesa_lua', (x, g, z), yaw)
    for q in (-1, 1):
        s.spot((x + math.cos(yaw) * q * 1.18, g, z - math.sin(yaw) * q * 1.18), yaw - q * math.pi / 2, 'sit', 0.46)
    s.lamp((x, g + 1.5, z), 24, AMBERLIGHT, 0.2)


def teapot(v):
    cup_sign(v)
    table_proto(v)
    s = lot(v, 'cafe', 133.0, 12.0, 1721, crook(11.0, 8.0, 0.0, (-0.25, 0.15), 0.03), 5.9)
    c = s.c
    c.lathe([(4.3, -1.8), (4.5, -0.1), (5.4, 0.3), (5.72, 0.44), (5.6, 0.52), (4.5, 0.24), (0.1, 0.2)], LILAC, 34)
    for r, y, m in ((5.68, 0.5, 'cloth_blue'), (4.9, 0.36, 'cloth_blue')):
        a = np.linspace(0, TAU, 35)
        c.tube(np.stack([np.cos(a) * r, np.full(35, y), np.sin(a) * r], 1), 0.07, m, 5, caps=(False, False))
    pot = Blob([(0.2, 2.5, 2.5), (0.55, 3.05, 3.05), (1.6, 3.9, 3.9), (3.0, 4.15, 4.15), (4.3, 3.65, 3.65), (5.2, 2.8, 2.8), (5.6, 2.35, 2.35)], 2.0)
    pot.loft(c, LILAC, np.linspace(0.2, 5.6, 10), 30, (False, False))
    for y, r in ((0.55, 0.12), (1.25, 0.06), (4.55, 0.06), (5.6, 0.17)):
        pot.ring(c, y, r, 'cloth_blue', 0.02, 31)
    for q in range(12):
        a = 0.62 + q * (TAU - 1.24) / 11
        p, yaw, pitch = pot.skin(a, 3.75 + 0.18 * (-1) ** q)
        with c.at(*p, yaw, pitch):
            if q % 2:
                star(c, (0, 0, 0.01), 0.36, 'cloth_blue', 0.12, roll=q, back=False)
            else:
                moon(c, (0, 0, 0.01), 0.42, 'cloth_blue', 0.1, roll=0.4)
    porch(c, 0, 0.42, 2.4, 4.4, 1.6, 2.45, LILAC, 'cloth_blue', 'planks_blue', 0.5)
    for a in (0.82, -0.82, 1.75, -1.75, 2.7, -2.7):
        port(c, pot, 0, 1.7, 1.25, 1.25, 'round', a=a)
    c.lathe([(2.2, 5.5), (2.2, 5.95)], GLOW, 24)
    with c.at(0.12, 5.72, 0.0, roll=-0.1):
        c.lathe([(2.0, 0.0), (2.55, 0.02), (2.72, 0.14), (2.5, 0.32), (1.9, 0.85), (1.0, 1.24), (0.3, 1.38)], LILAC, 26)
        a = np.linspace(0, TAU, 27)
        c.tube(np.stack([np.cos(a) * 2.7, np.full(27, 0.15), np.sin(a) * 2.7], 1), 0.09, 'cloth_blue', 5, caps=(False, False))
        c.lathe([(0.3, 1.3), (0.5, 1.45), (0.3, 1.62), (0.16, 1.8)], 'cloth_blue', 11)
        moon(c, (0, 2.42, 0), 0.66, STARRY, 0.3, roll=0.35)
    s.point('smoke', (1.9, 6.0, 0.9), size=0.6)
    spout = smooth_path([(-3.2, 1.7, 0.4), (-4.7, 2.3, 0.6), (-5.35, 3.8, 0.7), (-5.6, 5.0, 0.75), (-6.4, 5.8, 0.8)], 4)
    n = len(spout)
    c.tube(spout, np.interp(np.linspace(0, 1, n), [0, 0.3, 1], [1.15, 0.86, 0.42]), LILAC, 11, caps=(False, False))
    t = unit(spout[-1] - spout[-2])
    c.tube([spout[-1] - t * 0.12, spout[-1] + t * 0.05], 0.5, 'cloth_blue', 11, caps=(False, True), out=None)
    c.disc(0.36, spout[-1] + t * 0.07, MIDNIGHT, 11, t)
    s.point('smoke', tuple(float(q) for q in spout[-1] + t * 0.4), size=0.9)
    c.tube(smooth_path([(3.3, 4.6, 0), (4.8, 5.1, 0), (6.0, 4.3, 0), (5.9, 2.7, 0), (4.8, 1.5, 0), (3.7, 1.3, 0)], 4), 0.36, 'cloth_blue', 9)
    cat(c, (4.7, 5.35, 0.0), 0.7, 1.15)
    for sx in (-1.6, 1.6):
        s.k.tube([(sx, 3.6, 4.0), (sx, 4.4, 4.35)], 0.06, IRONS, 5)
    plaque(s, 'FULL MOON CAFÉ||CAFÉ LUA CHEIA', 0, 4.62, 4.5, 4.5, 0.78, INKWOOD, BRASS, size=0.5)
    sign_post(s, 5.7, 5.5, 'placa_xicara')
    for x, z, yaw in ((8.4, 3.6, 0.5), (8.8, 0.4, 0.1), (-8.0, 4.0, -0.4)):
        table(v, s, x, z, yaw)
    joke(s, "TODAY'S TEA:\nTOMORROW'S.||CHÁ DE HOJE:\nO DE AMANHÃ.", -4.5, 6.0, 2.1, 0.95, 0.28, yaw=-0.2)
    lamp_by(s, -1.55, 2.6, 4.2, 46, 0.45)
    lamp_by(s, 1.55, 2.6, 4.2, 46, 0.45)
    s.lamp((0, 3.0, 7.0), 40, AMBERLIGHT, 0.5, aim=(0, 2.4, 3.0))
    s.point('perch', (0.3, 8.75, 0), kind='owl')
    s.point('letterbox', (0, 0.05, 6.6))
    s.drum(5.55, 1.6, (0, -1.1, 0))
    s.drum(4.15, 6.2, (0, 0.2, 0))
    s.clear(9.5)
    s.mown(9.4, 4.4, (0, 0, 0.6))
    s.done()
    return s


def clock_protos(v):
    for name, long, w in (('avesso_h', 0.92, 0.16), ('avesso_m', 1.36, 0.11)):
        c = Clay(1732)
        c.box((w, long, 0.04), (0, -0.12, 0), PLUM, c=0.02)
        c.face([(-w * 1.5, long - 0.18, 0.045), (w * 1.5, long - 0.18, 0.045), (0, long + 0.2, 0.045)], PLUM, (0, 0, 1))
        moon(c, (0, long * 0.62, 0.02), w * 1.6, PLUM, 0.2)
        v.proto(name, c, reach=230, shadow=False)
    c = Clay(1733)
    n = 12
    a = np.linspace(0, TAU, n * 4, endpoint=False)
    r = np.where((np.arange(n * 4) % 4) < 2, 1.02, 0.82)
    ring = np.stack([np.cos(a) * r, np.sin(a) * r], 1)
    hub_ = np.stack([np.cos(a) * 0.5, np.sin(a) * 0.5], 1)
    for z, way in ((0.13, 1), (-0.13, -1)):
        loop = lambda p: np.vstack([np.c_[p, np.full(len(p), z)], [np.r_[p[0], z]]])
        c.sheet([loop(hub_), loop(ring)], BRASS, (0, 0, way))
        for q in range(4):
            with c.at(roll=q * math.pi / 4):
                c.box((0.14, 1.05, 0.06), (0, -0.52, z * 0.6), BRASS, c=0.0)
    edge = np.vstack([ring, ring[:1]])
    c.sheet([np.c_[edge, np.full(len(edge), -0.13)], np.c_[edge, np.full(len(edge), 0.13)]], BRASS, lambda g: g[0, 0] * (1, 1, 0))
    c.tube([(0, 0, -0.25), (0, 0, 0.25)], 0.16, IRONS, 8, caps=(True, True))
    v.proto('engrenagem', c, reach=230)
    c = Clay(1734)
    c.tube([(0, 0, 0), (0, -1.75, 0)], 0.055, BRASS, 6)
    with c.at(0, -2.05, 0, pitch=math.pi / 2):
        c.lathe([(0.02, -0.1), (0.4, -0.08), (0.5, 0.0), (0.4, 0.08), (0.02, 0.1)], BRASS, 18)
    star(c, (0, -2.05, 0.1), 0.3, STARRY, 0.24)
    v.proto('pendulo', c, reach=230)


def clock(v):
    clock_protos(v)
    s = lot(v, 'relojoeiro', 145.5, -10.7, 1731, crook(15.0, 10.0, 0.0, (0.95, 0.5), 0.05, 1.3), 4.4)
    c = s.c
    base = Storey(-1.1, 0.55, 6.4, 6.0, ROCKS)
    low, mid, top = Storey(0.5, 3.3, 6.0, 5.6, BUTTER), Storey(3.3, 5.8, 4.7, 4.5, BUTTER), Storey(5.8, 9.9, 7.4, 6.0, BUTTER)
    shell(c, [low, mid, top], 1.4, 1.4)
    boulders(c, base, 1.6, ROCKS, 1.35, 0.2, (base.share(-1.45), 0.04))
    u = np.linspace(0, 1, 29)
    c.sheet([low.at(u, 3.12, 0.55), low.at(u, 3.3, 0.5), mid.at(u, 4.0, 0.02)], PLUM, lambda g: np.array((0, 1, 0)))
    c.sheet([low.at(u, 3.12, 0.55), low.at(u, 3.2, -0.1)], INKWOOD, (0, -1, 0))
    timbered(c, low, 9, TIMBER, 0.27, True, ((low.share(-1.45), 0.06), (low.share(1.35), 0.08), (0.25, 0.05), (0.75, 0.05)), phase=0.4, ends=(True, False))
    timbered(c, top, 12, TIMBER, 0.27, True, ((0.0, 0.13), (0.25, 0.05), (0.75, 0.05)), phase=0.5)
    corbels(c, top, 14, 0.75, 0.75, TIMBER, ((0.0, 0.06),))
    for x in (0.115, 0.885, 0.385, 0.615):
        stud_(c, mid, x, 3.6, 5.8, 0.26, 0.2, TIMBER)
    z = entry(c, low, -1.45, 0.35, 1.45, 2.3, 'planks_green')
    stoop(c, -1.45, z, 1.45, 0.35)
    pane(c, 1.35, 0.95, 2.1, 1.75, low.front(1.35), 'arch', GLOW, TIMBER, (2, 1), 0.22, 0.32)
    pane(c, 0, 4.1, 1.75, 1.6, mid.front(0) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
    s.mover('pendulo', ['pendulo'], 'swing', (0, 5.72, mid.front(0) + 0.62), 0.0, axis='z', angle=0.36, period=2.4)
    for q in (1, 3):
        with c.at(yaw=q * math.pi / 2):
            pane(c, 0.2, 1.2, 1.1, 1.3, low.front(0.2, q) + 0.02, 'arch', GLOW, TIMBER, (1, 1), 0.2, 0.26)
            pane(c, 0, 7.0, 1.3, 1.3, top.front(0, q) + 0.02, 'round', GLOW, TIMBER, (1, 1), 0.2, 0.26)
        s.mover(f'engrenagem {q}', ['engrenagem'], 'spin', ((2.95, 4.75, 2.0) if q == 1 else (-2.95, 4.75, 2.0)), 0.0, axis='z', speed=0.6 if q == 1 else -0.6, steady=True)
        x = 2.95 if q == 1 else -2.95
        c.tube([(x * 0.7, 4.75, 1.9), (x, 4.75, 2.0)], 0.1, IRONS, 6)
    y, r = 7.85, 1.72
    z = top.front(0) + 0.04
    with c.at(0, y, z):
        c.disc(r, (0, 0, 0.06), 'window_warm', 30, (0, 0, 1))
        a = np.linspace(0, TAU, 33)
        for k, t, m in ((1.05, 0.17, BRASS), (0.72, 0.03, PLUM)):
            c.tube(np.stack([np.cos(a) * r * k, np.sin(a) * r * k, np.full(33, 0.08)], 1), t, m, 6, caps=(False, False))
        for q in range(12):
            if q % 3:
                b = q * TAU / 12
                with c.at(math.sin(b) * r * 0.86, math.cos(b) * r * 0.86, 0.08, roll=-b):
                    c.box((0.09, 0.26, 0.03), (0, -0.13, 0), PLUM, c=0.0)
        with c.at(pitch=math.pi / 2):
            c.lathe([(0.2, 0.1), (0.2, 0.26), (0.1, 0.32), (0.01, 0.33)], BRASS, 10)
        for b in range(4):
            t = b * math.pi / 2 + math.pi / 4
            star(c, (math.cos(t) * r * 1.45, math.sin(t) * r * 1.3, 0.05), 0.3, BRASS, 0.3, back=False)
    for body, dx, dy in (('12', 0, 1), ('9', 1, 0), ('6', 0, -1), ('3', -1, 0)):
        s.text(body, (dx * r * 0.84, y + dy * r * 0.84, z + 0.1), size=0.46, color='#5b2a78', width=1.0, glow=0.2)
    s.mover('avesso h', ['avesso_h'], 'spin', (0, y, z + 0.16), 0.0, axis='z', speed=0.05, steady=True)
    s.mover('avesso m', ['avesso_m'], 'spin', (0, y, z + 0.22), 0.0, axis='z', speed=0.6, steady=True, phase=1.3)
    s.lamp((0, 6.6, z + 2.4), 46, AMBERLIGHT, 0.4, aim=(0, y, z))
    for sx, drop in ((-1, 2.6), (1, 3.4)):
        x = sx * 1.75
        c.tube([(x, 5.8, mid.front(0) + 0.6), (x, 5.8 - drop + 0.7, mid.front(0) + 0.6)], 0.035, BRASS, 4)
        c.lathe_at((x, 5.8 - drop - 0.2, mid.front(0) + 0.6), [(0.02, -0.1), (0.16, 0.05), (0.27, 0.35), (0.22, 0.72), (0.08, 0.95)], EARTH, 9)
    hat = Hat(7.4, 6.0, 9.85, 6.4, (2.7, 0.9), 0.9, 0.34, wave=0.2, spin=1.0)
    hat.scales(c, PLUM, 9, 1.12, AMBER, 0.07, 0.15, 0.0, 'roof_clay', 4)
    hat.under(c, INKWOOD, 28)
    hat.tassel(c, 'bell', 0.5, 0.7)
    peep(c, hat, 0.17, 0.0, 1.1, AMBER, 'glow_fire', 'arch', 0.75)
    p = hat.skin(0.17, 0.0, 0.0)
    y0, z0 = float(p[1]) + 0.35, float(p[2]) + 0.8
    a = np.linspace(0, 4 * TAU, 25)
    c.tube(np.stack([float(p[0]) + np.cos(a) * 0.12, y0 + np.sin(a) * 0.12, z0 + np.linspace(0, 1.0, 25)], 1), 0.03, IRONS, 4)
    ball_(c, (float(p[0]), y0 + 0.1, z0 + 1.2), 0.32, 'cloth_blue', 10, 7)
    ball_(c, (float(p[0]), y0 + 0.42, z0 + 1.4), 0.22, 'cloth_blue', 9, 6)
    c.tube([(float(p[0]), y0 + 0.42, z0 + 1.56), (float(p[0]), y0 + 0.38, z0 + 1.9)], [0.1, 0.01], AMBER, 5)
    for sx in (-0.13, 0.13):
        ball_(c, (float(p[0]) + sx, y0 + 0.5, z0 + 1.56), 0.05, MIDNIGHT, 5, 3)
    smoke(s, question(c, (-2.0, 10.9, -1.4), 3.0, 1.0, 0.36, 'brick_red', TEAL, 0.2), 0.8)
    plaque(s, 'BACKWARDS CLOCKS||RELOJOEIRO DO AVESSO', 0.2, 2.98, low.front(0) + 0.62, 4.9, 0.62, INKWOOD, BRASS, size=0.4)
    joke(s, 'OPEN YESTERDAY\n9 TO 6.||ABERTO ONTEM\nDAS 9 ÀS 6.', 3.9, 4.9, 2.1, 0.95, 0.28, yaw=0.15)
    lamp_by(s, -2.55, 2.5, low.front(2.55), 46)
    s.point('perch', (3.4, 9.95, 3.4), kind='owl')
    s.point('letterbox', (-1.45, 0.05, 5.6))
    footing(s, 6.6, 6.2, 11)
    s.done()
    return s
