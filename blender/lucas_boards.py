from lucas_gates import *

PLACES = [(38.4, -9.2), (41.9, 9.2), (45.4, -9.2), (48.9, 9.2), (52.4, -9.2), (55.9, 9.2), (59.4, -9.2), (62.9, 9.2), (66.4, -9.2), (69.9, 9.2), (73.4, -9.2), (76.9, 9.2), (80.2, -9.4), (97.4, -9.6), (99.2, 9.6)]
ORDER = [0, 1, 2, 1, 0, 2, 1, 0, 2, 0, 1, 2, 0, 1, 2]
WIDE, HIGH = 6.0, 3.375
LOW = (1.6, 1.75, 1.8)
SOCIAL = [(-39.0, -9.4, 'github', 'GitHub'), (-48.5, 9.4, 'curriculo', 'Resume||Curr\u00edculo'), (-58.0, -9.4, 'gmail', 'Email||E-mail'), (-67.5, 9.4, 'discord', 'Discord'), (-77.0, -9.4, 'linkedin', 'LinkedIn')]


def picture(c, y, w=WIDE, h=HIGH):
    c.face([(-w / 2 - 0.1, y - 0.1, -0.04), (w / 2 + 0.1, y - 0.1, -0.04), (w / 2 + 0.1, y + h + 0.1, -0.04), (-w / 2 - 0.1, y + h + 0.1, -0.04)], INK, (0, 0, 1))


def frame_monitor(c, y):
    picture(c, y)
    crt(c, WIDE, HIGH, 2.6, CORN, IVORY, 0.66, y=y, n=3)
    plank(c, (0, 0.2, -1.0), (0, y - 0.5, -0.9), 2.2, 1.3, GRAPE, r=0.3)
    puff(c, (4.6, 0.5, 3.2), (0, 0, -0.7), GRAPE, 0.22, n=2)
    for x in (2.2, 2.75):
        bead(c, (x, y - 0.42, 0.36), 0.17, RED if x < 2.5 else GREEN, 8, 5)
    for x in (-1, 1):
        c.loft([np.array([(x * (1.3 + e), y + HIGH + 0.62, z) for e, z in ((0.0, -0.2), (1.9, -0.2), (1.9, -0.9), (0.0, -0.9))]), np.array([(x * (1.6 + e), y + HIGH + 2.1, z) for e, z in ((0.62, -0.48), (0.8, -0.48), (0.8, -0.62), (0.62, -0.62))])], CORN, caps=(False, True))


def frame_arcade(c, y):
    picture(c, y)
    w = WIDE / 2 + 0.7
    side = np.array([(0.6, 0), (0.95, 1.1), (0.5, 1.5), (0.35, y + HIGH + 0.45), (1.15, y + HIGH + 0.8), (1.15, y + HIGH + 1.95), (0.7, y + HIGH + 2.35), (-1.6, y + HIGH + 2.2), (-2.1, 0)])
    for x in (-1, 1):
        rings = [np.stack([np.full(9, x * (w + e)), side[:, 1], side[:, 0]], 1) for e in (-0.28, 0.28)]
        c.loft(rings, BLUE, caps=(True, True))
        edge = np.vstack([side, side[:1]])
        c.rail(np.stack([np.full(10, x * w), edge[:, 1], edge[:, 0]], 1), 0.3, 0.72, YELLOW, (1, 0, 0), 0.08, caps=(False, False))
    puff(c, (w * 2, y + HIGH + 2.0, 1.7), (0, 0.0, -1.1), INDIGO, 0.2, n=1, seg=1)
    puff(c, (w * 2, 1.15, 0.8), (0, 0, 0.35), INDIGO, 0.1, seg=1)
    with c.at(0, 1.32, 0.62, 0, 0.42):
        puff(c, (w * 2 - 0.4, 0.26, 1.15), (0, -0.1, 0), IVORY, 0.1, seg=1)
        c.tube([(-1.9, 0.1, 0), (-1.8, 0.75, 0.05)], 0.09, IRON, 7)
        bead(c, (-1.8, 0.86, 0.05), 0.27, RED, 10, 6)
        for q, m in enumerate((RED, YELLOW, GREEN, BLUE)):
            bead(c, (0.7 + q * 0.62, 0.17, 0.12 * (-1) ** q), 0.2, m, 9, 5, (1, 0.7, 1))
    puff(c, (w * 2 - 0.5, 1.12, 0.6), (0, y + HIGH + 0.82, 0.72), GLOW, 0.12, seg=1)
    for q in range(5):
        with c.at((q - 2) * 1.25, y + HIGH + 1.38, 1.05):
            (star(c, (0, 0, 0), 0.42, RED, 0.14) if q % 2 == 0 else c.disc(0.3, (0, 0, 0), BLUE, 12))
    for s in (-1, 1):
        plank(c, (s * (WIDE / 2 + 0.2), y - 0.2, 0.12), (s * (WIDE / 2 + 0.2), y + HIGH + 0.3, 0.12), 0.4, 0.42, IVORY, step=9)
    for q in (y - 0.28, y + HIGH + 0.24):
        plank(c, (-WIDE / 2 - 0.4, q, 0.12), (WIDE / 2 + 0.4, q, 0.12), 0.52, 0.42, IVORY, step=9)


def frame_tele(c, y):
    picture(c, y)
    crt(c, WIDE, HIGH, 2.3, RED, IVORY, 0.7, y=y, n=4)
    for x in (-1, 1):
        for z in (-0.35, -1.6):
            plank(c, (x * 2.3, y - 0.6, z), (x * 2.95, 0, z + (0.3 if z > -1 else -0.3)), 0.42, 0.42, PLUM, step=9, grow=0.6)
        plank(c, (x * 0.35, y + HIGH + 0.6, -0.8), (x * 1.9, y + HIGH + 2.7, -0.9), 0.15, 0.15, IRON, step=9)
        bead(c, (x * 1.94, y + HIGH + 2.8, -0.9), 0.27, GOLD, 9, 6)
    dome(c, (0, y + HIGH + 0.6, -0.8), 0.72, PLUM, 12, 4)
    for q, x in enumerate((1.9, 2.55)):
        with c.at(x, y - 0.42, 0.34, 0, math.pi / 2):
            c.lathe([(0.24, 0), (0.22, 0.16), (0.001, 0.18)], INK, 10)


def frames(hub):
    makers = (frame_monitor, frame_arcade, frame_tele)
    for q, make in enumerate(makers):
        c = Clay(40 + q)
        make(c, LOW[q])
        deep = (2.8, 2.9, 2.5)[q]
        shape('tela_' + 'abc'[q], c, [{'shape': 'box', 'at': (0, 2.9, 0.4 - deep / 2), 'half': (3.75, 2.9, deep / 2), 'surface': 'wood'}])


def project_gate(hub):
    s = Site(hub, 'rua', at=(33.4, 0), yaw=-math.pi / 2, seed=44)
    c = s.c
    half = 7.9
    for x in (-1, 1):
        puff(c, (2.2, 9.4, 1.7), (x * half, 0, 0), GRAPE, 0.4, 1.06, foot=True, rows=3)
        puff(c, (3.0, 1.0, 2.5), (x * half, 0, 0), CORN, 0.3)
        for q, m in enumerate((RED, YELLOW, GREEN)):
            bead(c, (x * half, 7.6 - q * 0.85, 0.9), 0.3, m, 10, 6)
        s.solid((2.2, 9, 1.9), (x * half, 0, 0))
        s.lamp((x * half * 0.86, 4.4, 2.6), 520)
    puff(c, (half * 2 + 2.6, 3.5, 1.5), (0, 8.6, 0), GRAPE, 0.45, n=3, foot=True)
    puff(c, (half * 2 + 1.6, 2.6, 0.3), (0, 9.05, 0.72), INDIGO, 0.12, seg=1, foot=True)
    puff(c, (half * 2 + 1.6, 2.6, 0.3), (0, 9.05, -0.72), INDIGO, 0.12, seg=1, foot=True)
    s.text('PROJECTS||PROJETOS', (0, 10.75, 0.9), size=1.9, width=14.5, color='#ffffff', glow=1.6)
    s.text('Fifteen builds, straight ahead||Quinze projetos, logo em frente', (0, 9.55, 0.9), size=0.62, width=14.5, color='#ffd24a', glow=1.0)
    s.text('PLAZA||PRA\u00c7A', (0, 10.4, -0.9), math.pi, size=1.9, width=14.5, color='#ffffff', glow=1.4)
    for x in (-1, 1):
        for q in range(6):
            bead(c, (x * (half + 1.0), 8.9 + q * 0.56, 0.62), 0.16, GLOW, 7, 4)
    s.pool(0, 2.6, 1500, 7.6, 120)
    s.pool(0, -3.0, 1100, 7.6, 120)
    s.mover('seta', ['seta'], 'bob', (4.4, 12.4, 0.0), lift=0.45, roll=0.12, period=2.6)
    c2 = Clay(45)
    with c2.at(-0.6, 1.4, 0):
        cursor(c2, 1.5)
    hub.proto('seta', c2, reach=300)
    s.done()


def projects(hub):
    frames(hub)
    project_gate(hub)
    for q, (x, z) in enumerate(PLACES):
        turn_ = 0.42 if q > 12 else 0.5
        yaw = -turn_ if z < 0 else math.pi + turn_
        kind = ORDER[q]
        y = LOW[kind]
        s = Site(hub, f'projeto{q}', at=(x, z), yaw=yaw, seed=80 + q)
        stamp(hub, 'tela_' + 'abc'[kind], on(x, z), yaw)
        s.screen(f'projeto{q}', (0, y + HIGH / 2, 0.02), WIDE, HIGH, kind='project', index=q)
        s.text(f'{q + 1:02d}', (-WIDE / 2 + 0.55, y - 0.34 if kind != 1 else y - 0.28, 0.38), size=0.52, color='#302a4c')
        s.point('panel', (0, 0, 4.4), panel={'kind': 'project', 'index': q}, radius=6.5)
        s.pool(0, 3.6, 900, 4.4, 134)
        s.lamp((0, y + HIGH / 2, 2.6), 260, color='#ffe2b8')


def glyph_code(c):
    for x in (-1, 1):
        plank(c, (x * 0.75, 0.75, 0), (x * 1.6, 0, 0), 0.34, 0.24, IVORY, step=9)
        plank(c, (x * 1.6, 0, 0), (x * 0.75, -0.75, 0), 0.34, 0.24, IVORY, step=9)
    plank(c, (-0.32, -0.95, 0), (0.32, 0.95, 0), 0.32, 0.24, YELLOW, step=9)


def glyph_page(c):
    puff(c, (1.9, 2.4, 0.26), (0, -1.2, 0), IVORY, 0.12, foot=True, seg=1)
    bead(c, (-0.45, 0.62, 0.16), 0.3, RED, 10, 6, (1, 1, 0.5))
    for q, (x, w) in enumerate(((0.45, 0.7), (0, 1.4), (0, 1.4), (-0.2, 1.0))):
        plank(c, (x - w / 2, 0.62 - q * 0.45, 0.16), (x + w / 2, 0.62 - q * 0.45, 0.16), 0.17, 0.1, PLUM, step=9)


def glyph_mail(c):
    puff(c, (2.7, 1.8, 0.3), (0, -0.9, 0), IVORY, 0.12, foot=True, seg=1)
    for a, b in (((-1.2, 0.75), (0, -0.15)), ((1.2, 0.75), (0, -0.15))):
        plank(c, (*a, 0.18), (*b, 0.2), 0.18, 0.1, PLUM, step=9)


def glyph_chat(c):
    with c.at(0, -0.75, 0):
        bubble(c, 2.7, 1.7, 0.3, IVORY, 1)
    for q in range(3):
        bead(c, ((q - 1) * 0.7, 0.1, 0.18), 0.24, (RED, YELLOW, GREEN)[q], 9, 6)


def glyph_case(c):
    puff(c, (2.6, 1.7, 0.4), (0, -1.0, 0), PEACH, 0.16, foot=True, seg=1)
    plank(c, (-1.25, -0.15, 0.2), (1.25, -0.15, 0.2), 0.16, 0.12, PLUM, step=9)
    puff(c, (0.42, 0.42, 0.2), (0, -0.36, 0.2), GOLD, 0.08, seg=1)
    t = np.linspace(0, math.pi, 7)
    sausage(c, np.stack([np.cos(t) * 0.55, 0.68 + np.sin(t) * 0.42, np.zeros(7)], 1), 0.13, PLUM, 7)


def contact_gate(hub):
    s = Site(hub, 'contato', at=(-33.4, 0), yaw=math.pi / 2, seed=46)
    c = s.c
    half = 7.8
    p = handset(c, (-half, 7.0, 0), (half, 7.0, 0), 4.0, 1.0, RED)
    for x in (-1, 1):
        puff(c, (2.6, 6.2, 2.4), (x * half, 0, 0), IVORY, 0.5, 0.86, foot=True, rows=2)
        puff(c, (3.2, 0.9, 3.0), (x * half, 0, 0), SKY, 0.3)
        with c.at(x * half, 6.4, 0):
            c.lathe([(1.35, -0.5), (1.72, 0.1), (1.72, 0.7), (1.3, 1.15)], INK, 16)
        for q in range(3):
            for k in range(3):
                bead(c, (x * half + (k - 1) * 0.5, 2.2 + q * 0.62, 1.2 - q * 0.05), 0.2, (YELLOW, SKY, YELLOW)[k], 7, 4)
        s.solid((2.6, 7, 2.6), (x * half, 0, 0))
        s.lamp((x * half * 0.85, 4.4, 2.8), 520)
    puff(c, (11.0, 2.0, 0.7), (0, 7.7, 0), INDIGO, 0.3, n=3, foot=True)
    for x in (-3.8, 3.8):
        c.tube([(x, 9.6, 0), (x * 0.96, 10.8, 0)], 0.12, IRON, 6)
    s.text('CONTACT||CONTATO', (0, 8.7, 0.37), size=1.35, width=10.2, color='#ffffff', glow=1.5)
    s.text('PLAZA||PRA\u00c7A', (0, 8.7, -0.37), math.pi, size=1.35, width=10.2, color='#ffffff', glow=1.4)
    s.pool(0, 2.8, 1500, 7.2, 120)
    s.pool(0, -3.0, 1100, 7.2, 120)
    s.done()


def socials(hub):
    contact_gate(hub)
    looks = [(INDIGO, glyph_code), (SKY, glyph_page), (BARN, glyph_mail), (GRAPE, glyph_chat), (BLUE, glyph_case)]
    for q, (x, z, id_, label) in enumerate(SOCIAL):
        yaw = 0.42 if z < 0 else math.pi - 0.42
        s = Site(hub, 'social', at=(x, z), yaw=yaw, seed=110 + q, lean=((-1) ** q * 0.35, 0.0))
        c = s.c
        m, glyph = looks[q]
        plank(c, (0.9, 0, -0.55), (0.9, 3.4, -0.55), 0.62, 0.55, PLUM, r=0.16)
        puff(c, (2.2, 0.55, 2.0), (0.9, 0, -0.55), LILAC, 0.22)
        with c.at(0, 2.35, 0):
            bubble(c, 5.0, 4.3, 0.9, IVORY, -1)
            puff(c, (4.45, 3.75, 0.2), (0, 0.27, 0.42), m, 0.75, foot=True, n=3, seg=1)
        with c.at(0, 5.05, 0.72, scale=1.12):
            glyph(c)
        s.text(label, (0, 3.32, 0.66), size=0.8, width=4.0, color='#ffffff', glow=1.2)
        s.solid((5.0, 6.8, 1.0), (0, 0, -0.2), surface='wood')
        s.point('panel', (0, 0, 3.2), panel={'kind': 'social', 'id': id_}, radius=5)
        s.pool(0, 3.0, 900, 4.6, 130)
        s.lamp((0, 4.8, 3.4), 420, color='#ffe2b8')
        s.done()


def cafe(hub):
    s = Site(hub, 'cafe', at=(-43, 47), yaw=math.atan2(43, -47), seed=47)
    c = s.c
    r = 5.3
    s.pivot = -r
    with c.at(0, 0, -r):
        cup(c, (0, 0, 0), r, IVORY, RED, PLUM, False, math.pi, True)
        c.lathe([(r * 1.28, 0.0), (r * 1.28, 0.42), (r * 1.2, 0.62), (r * 0.6, 0.66)], SKY, 28)
        for q, (x, z, k) in enumerate(((-1.6, 0.4, 1.0), (0.8, -0.8, 1.25), (2.2, 1.0, 0.8))):
            swirl(c, (x, r * 1.62, z), 1.5 * k)
        for a in (-0.82, 0.82):
            with c.at(yaw=a):
                window(c, 0, 2.2, 2.3, 2.3, RED, 'round', r * 0.83)
    entrance(s, 0, 3.0, 4.3, z=-0.85, leaf=BARN, trim=HONEY)
    awning(c, 5.4, 6.9, -0.35, 1.9, 0.9, RED, IVORY, 7)
    puff(c, (8.2, 2.1, 0.6), (0, 10.0, -0.1), PLUM, 0.35, foot=True, n=3)
    s.text('ABOUT||SOBRE', (0, 11.25, 0.22), size=1.35, width=7.4, color='#fff1d6', glow=1.5)
    s.text('Coffee, code and a chat||Caf\u00e9, c\u00f3digo e conversa', (0, 10.4, 0.22), size=0.46, width=7.4, color='#ffd24a', glow=1.0)
    for x in (-3.0, 3.0):
        plank(c, (x, 8.0, -0.6), (x, 10.4, -0.3), 0.3, 0.3, PLUM, step=9)
    s.drum(5.4, 9.5, (0, 0, -r))
    s.point('panel', (0, 0, 3.4), panel={'kind': 'about'}, radius=5.5)
    s.point('sound', (0, 1.5, 0), kind='cafe', radius=18)
    smoke(s, (0.4, r * 1.62 + 5.0, -r), 1.0)
    for a in (-0.82, 0.82):
        s.lamp((math.sin(a) * (r + 1.2), 3.4, math.cos(a) * (r + 1.2) - r), 420)
    s.lamp((0, 9.0, 3.4), 900, (0, 10.6, 0), 110)
    for x, z in ((-7.0, 1.4), (7.2, 1.0), (-8.8, -3.6), (8.8, -4.0)):
        s.loose('mesa', (x, 0, z))
        for a in (0.4, 2.3, 4.5):
            s.loose('banquinho', (x + math.cos(a) * 1.55, 0, z + math.sin(a) * 1.55), a)
        s.lamp((x, 3.0, z), 420)
    s.done()


def news(hub):
    s = Site(hub, 'agora', at=(42, 46), yaw=math.atan2(-42, -46), seed=48)
    c = s.c
    w, h, d = 9.0, 5.0, 3.4
    y = 0.9
    puff(c, (w, h, d), (0, y, -d / 2 - 0.05), PEACH, 0.8, foot=True, n=4, seg=3)
    for x in (-3.0, 3.0):
        puff(c, (1.5, 1.0, 2.4), (x, 0, -d / 2), PLUM, 0.25)
    x0, y0 = -1.5, 1.9 + 1.2 + 0.15
    s_w, s_h = 4.0, 2.4
    with c.at(x0, y0 - s_h / 2, 0):
        frame_of(c, np.array([(-s_w / 2 - 0.2, -0.2), (s_w / 2 + 0.2, -0.2), (s_w / 2 + 0.2, s_h + 0.2), (-s_w / 2 - 0.2, s_h + 0.2), (-s_w / 2 - 0.2, -0.2)]), IVORY, 0.52, 0.5)
        c.face([(-s_w / 2 - 0.1, -0.1, 0.0), (s_w / 2 + 0.1, -0.1, 0.0), (s_w / 2 + 0.1, s_h + 0.1, 0.0), (-s_w / 2 - 0.1, s_h + 0.1, 0.0)], INK, (0, 0, 1))
    s.screen('agora', (x0, y0, 0.03), s_w, s_h, kind='now')
    with c.at(2.75, 3.75, 0, 0, math.pi / 2):
        c.lathe([(1.25, -0.05), (1.25, 0.2), (1.05, 0.28), (0.98, 0.12), (0.001, 0.12)], IVORY, 20)
        for q in range(3):
            torus(c, (0, 0.13, 0), 0.25 + q * 0.27, 0.07, INK, 16, 5, (0, 1, 0))
    for q in range(3):
        with c.at(2.0 + q * 0.75, 1.85, 0.02, 0, math.pi / 2):
            c.lathe([(0.28, 0), (0.25, 0.26), (0.001, 0.3)], (RED, YELLOW, GREEN)[q], 10)
    with c.at(0, y + h, -d / 2):
        for x in (-1, 1):
            with c.at(x * 2.0, -0.1, 0, 0, 0, -x * 0.32):
                c.tube([(0, 0, 0), (0, 0.7, 0)], 0.2, IRON, 8)
                t = np.linspace(0, math.pi / 2, 6)
                c.lathe(np.stack([np.cos(t) * 1.5 + 1e-3, 0.7 + np.sin(t) * 1.3], 1), GOLD, 18)
                c.disc(1.5, (0, 0.7, 0), PLUM, 18, (0, -1, 0))
                bead(c, (0, 2.15, 0), 0.26, IRON, 8, 5)
        plank(c, (0, 0, 0), (0, 2.6, 0), 0.3, 0.3, IRON, step=9)
        bead(c, (0, 2.85, 0), 0.5, RED, 10, 7)
        plank(c, (3.7, -0.3, -0.6), (5.4, 4.6, -0.8), 0.13, 0.13, STEEL, step=9)
        bead(c, (5.44, 4.7, -0.8), 0.26, RED, 8, 5)
    puff(c, (6.4, 1.5, 0.5), (-0.6, y + h + 0.05, 0.05), INDIGO, 0.3, foot=True, n=3)
    s.text('NOW||AGORA', (-0.6, y + h + 0.8, 0.32), size=1.15, width=5.6, color='#ffffff', glow=1.6)
    s.text('Available||Dispon\u00edvel', (x0 + 0.2, 1.42, 0.06), size=0.5, width=3.6, color='#302a4c')
    c.disc(0.16, (x0 - 1.75, 1.42, 0.08), GREEN, 12)
    s.solid((w, h + 1, d), (0, 0, -d / 2))
    s.point('panel', (0, 0, 3.6), panel={'kind': 'now'}, radius=5.5)
    s.pool(0, 3.2, 1200, 4.8, 134)
    s.lamp((x0, y0, 2.4), 260, color='#ffe2b8')
    s.lamp((0, 8.6, 3.6), 600)
    s.done()


def boards(hub):
    projects(hub)
    socials(hub)
    cafe(hub)
    news(hub)
