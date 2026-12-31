from mistico_homes import *

MIDDLE = 189.4
REACH = 7.4
INNER_W, SPRING, CROWN = 5.4, 3.3, 3.75


def along(v, s0):
    p0, t = ROW.at(s0), ROW.way(s0)
    yaw = math.atan2(-t[0], -t[1])
    cy, sy = math.cos(yaw), math.sin(yaw)
    z = np.linspace(-9, 9, 13)
    y = np.array([v.terrain.height(*(float(k) for k in ROW.at(s0 - q))) for q in z])
    slope, lift = np.polyfit(z, y, 1)

    def flex(p):
        p = np.array(p, float)
        q = p.reshape(-1, 3)
        w = ROW.side(s0 - q[:, 2], q[:, 0]) - p0
        out = np.stack([w[:, 0] * cy - w[:, 1] * sy, q[:, 1] + slope * q[:, 2], w[:, 0] * sy + w[:, 1] * cy], 1)
        return out.reshape(p.shape)
    return flex, yaw, float(lift), float(slope)


def bow(z):
    a, b = ROW.way(MIDDLE - z), ROW.way(MIDDLE)
    return math.atan2(-a[0], -a[1]) - math.atan2(-b[0], -b[1])


def resample(points, n):
    p = smooth_path(np.c_[np.asarray(points, float), np.zeros(len(points))], 6)[:, :2]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    k = np.linspace(0, s[-1], n)
    return np.stack([np.interp(k, s, p[:, 0]), np.interp(k, s, p[:, 1])], 1)


def mirrored(half):
    half = np.asarray(half, float)
    return np.vstack([half, half[-2::-1] * (-1, 1)])


def vault(w, spring, crown, foot=-0.8, n=11):
    a = np.linspace(0, math.pi, n)
    return np.vstack([[(w, foot)], [(w, spring * 0.5)], np.stack([np.cos(a) * w, spring + np.sin(a) * crown], 1), [(-w, spring * 0.5)], [(-w, foot)]])


class Face:
    INNER = [(4.85, -0.7), (4.85, 1.4), (4.8, 3.2), (4.35, 4.75), (3.2, 6.05), (1.65, 6.75), (0.0, 6.92)]
    OUTER = [(7.3, -0.9), (7.9, 2.4), (8.1, 5.8), (7.8, 8.6), (6.7, 10.9), (4.4, 12.3), (0.0, 12.8)]
    DEPTH = ((0, 0.14, 0.4, 0.68, 0.9, 1.0), (0.15, 0.7, 1.2, 1.05, 0.4, -0.5))

    def __init__(self, c, skin, back=INKWOOD, n=27):
        self.c = c
        self.inner, self.outer = mirrored(resample(self.INNER, 14)), mirrored(resample(self.OUTER, 14))
        fine_i, fine_o = mirrored(resample(self.INNER, 60)), mirrored(resample(self.OUTER, 60))
        k = np.linspace(0, 1, 40)
        self.map = (fine_i[None] + (fine_o - fine_i)[None] * k[:, None, None]).reshape(-1, 2)
        self.lift = np.repeat(np.interp(k, *self.DEPTH), len(fine_i))
        rows = []
        for q in (0.0, 0.07, 0.2, 0.42, 0.66, 0.86, 0.96, 1.0):
            rows.append(np.c_[self.inner + (self.outer - self.inner) * q, np.full(len(self.inner), np.interp(q, *self.DEPTH))])
        rows.append(np.c_[self.outer * (0.985, 0.99), np.full(len(self.inner), -1.6)])
        rows.append(np.c_[self.outer * (0.9, 0.93), np.full(len(self.inner), -2.3)])
        c.sheet(np.stack(rows), skin, lambda g: g[1, 0] * 0 + (0, 0, 1))
        c.sheet(np.stack([np.c_[self.outer * (0.9, 0.93), np.full(len(self.inner), -2.3)], np.c_[self.inner * (1.3, 1.3), np.full(len(self.inner), -2.35)]]), back, (0, 0, -1))

    def z(self, x, y):
        return float(self.lift[np.argmin(np.hypot(self.map[:, 0] - x, self.map[:, 1] - y))])

    def lips(self, m='cloth_red'):
        p = mirrored(resample(self.INNER, 12))
        n = len(p)
        fat = 0.27 + 0.2 * np.sin(np.linspace(0, 1, n) * math.pi) ** 1.5 + 0.08 * np.exp(-((np.linspace(0, 1, n) - 0.5) / 0.16) ** 2)
        self.c.tube(np.c_[p * (1.01, 1.0), np.full(n, 0.34)], fat, m, 8, caps=(False, False), out=(0, 0, 1))


def glass_eye(c, r, m=TIMBER):
    with c.at(pitch=math.pi / 2):
        c.lathe([(r + 0.3, -0.5), (r + 0.42, 0.1), (r + 0.34, 0.34), (r + 0.1, 0.42), (r, 0.22)], m, 22)
    c.disc(r + 0.02, (0, 0, 0.24), GLOW, 22, (0, 0, 1))
    for q in range(2):
        with c.at(roll=0.2 + q * math.pi / 2):
            c.face([(-0.045, -r, 0.27), (0.045, -r, 0.27), (0.045, r, 0.27), (-0.045, r, 0.27)], m, (0, 0, 1))


def brow(c, pts, r, m='thatch'):
    p = smooth_path(pts, 3)
    n = len(p)
    k = np.linspace(0, 1, n)
    for dy, dz, f in ((0.08, 0, 1.0), (-0.14, 0.1, 0.8)):
        c.tube(p + (0, dy, dz), r * f * np.sin(np.pi * np.clip(k * 0.94 + 0.03, 0, 1)) ** 0.55 + 0.02, m, 6, caps=(True, True))


def awake(s, c, z):
    with c.at(0, 0, z):
        f = Face(c, ROSE)
        f.lips()
        for sx, m in ((-1, BRASS), (1, CREAM)):
            c.box((0.98, 0.95, 0.34), (sx * 0.52, 6.02, 0.22), m, c=0.1)
        for sx in (-1, 1):
            x, y = sx * 2.75, 9.55
            with c.at(x, y, f.z(x, y) - 0.12, yaw=sx * 0.13, pitch=-0.05):
                glass_eye(c, 1.28)
            brow(c, [(sx * 1.35, 11.35, 1.15), (sx * 2.6, 12.0, 1.1), (sx * 4.2, 11.6, 0.7), (sx * 4.9, 11.0, 0.35)], 0.3)
            brow(c, [(sx * 0.15, 7.75, 1.35), (sx * 1.5, 7.72, 1.6), (sx * 3.1, 7.05, 1.65), (sx * 4.7, 7.25, 1.5), (sx * 5.7, 8.35, 1.3), (sx * 5.2, 8.95, 1.35), (sx * 4.85, 8.5, 1.45)], 0.5)
            with c.at(sx * 5.75, 6.3, f.z(sx * 5.75, 6.3) + 0.02, yaw=sx * 0.35):
                c.disc(0.95, (0, 0, 0.05), 'cloth_red', 18, (0, 0, 1))
            with c.at(sx * 8.05, 7.6, -0.9, yaw=sx * 0.5, scale=(0.62, 1.35, 0.95)):
                ball_(c, (0, 0, 0), 1.25, ROSE, 13, 9)
                c.disc(0.75, (sx * 0.12, -0.05, 1.12), 'cloth_red', 14, (0, 0, 1))
            c.tube([(sx * 8.25, 6.1, -0.6), (sx * 8.3, 5.55, -0.55)], 0.045, BRASS, 4)
            lantern_(c, (sx * 8.3, 4.95, -0.55), 0.32)
        bay(c, 0, 7.95, f.z(0, 8.2) - 0.2, 1.75, 1.15, TIMBER, PLUM, GLOW, 5, 0.75, 1.0)
        hat = Hat(8.6, 4.0, 12.05, 6.6, (3.0, 0.7), 1.35, 0.32, wave=0.3, spin=0.6, at=(0.0, -0.6))
        hat.scales(c, TEAL, 9, 1.12, AMBER, 0.06, 0.16, 0.0, INDIGO, 4)
        hat.under(c, INKWOOD, 32, 1.0)
        hat.band(c, 0.09, 0.2, AMBER, 0.12, 30)
        hat.tassel(c, 'star', 0.66, 0.9)
        peep(c, hat, 0.36, 0.0, 1.05, AMBER, GLOW, 'arch', 0.7)
    for sx in (-1, 1):
        s.mover(f'olho galeria {sx}', ['pupila_coruja'], 'swing', (sx * 2.75 + sx * 0.05, 9.6, z + 1.62), sx * 0.13, axis='z', angle=0.9, period=5.2, phase=0.0, scale=1.12)


def asleep(s, c, z):
    with c.at(0, 0, z, yaw=math.pi):
        f = Face(c, MINT)
        f.lips(PLUM)
        for sx in (-1, 1):
            x, y = sx * 2.75, 8.5
            with c.at(x, y, f.z(x, y) + 0.05, yaw=sx * 0.13, pitch=-0.05):
                a = np.linspace(math.pi + 0.25, TAU - 0.25, 11)
                c.tube(np.stack([np.cos(a) * 1.35, 0.55 + np.sin(a) * 0.95, np.full(11, 0.12)], 1), 0.13, TIMBER, 6, caps=(True, True))
                for q in range(5):
                    b = math.pi + 0.5 + q * (math.pi - 1.0) / 4
                    c.tube([(math.cos(b) * 1.35, 0.55 + math.sin(b) * 0.95, 0.12), (math.cos(b) * 1.72, 0.5 + math.sin(b) * 1.4, 0.3)], [0.08, 0.03], TIMBER, 4, caps=(False, True))
            brow(c, [(sx * 1.5, 10.15, 1.15), (sx * 2.7, 10.4, 1.1), (sx * 4.3, 9.85, 0.75)], 0.24, CREAM)
            with c.at(sx * 5.75, 6.3, f.z(sx * 5.75, 6.3) + 0.02, yaw=sx * 0.35):
                c.disc(0.95, (0, 0, 0.05), PINKY, 18, (0, 0, 1))
        with c.at(0, 7.85, f.z(0, 7.8), scale=(1.15, 0.85, 1.0)):
            ball_(c, (0, 0, 0.1), 0.85, MINT, 14, 9)
        hat = Hat(8.6, 4.0, 11.95, 6.2, (-4.6, 2.2), 1.0, 0.95, wave=0.2, spin=1.7, at=(0.0, -0.6), peak=0.72)
        hat.felt(c, 'cloth_blue', 26, 15, 0.05, 2.0)
        hat.under(c, INKWOOD, 30, 1.0)
        hat.band(c, 0.0, 0.1, CREAM, 0.3, 30)
        hat.stars(c, 9, 0.46, STARRY, 0.2, 0.75, 4)
        hat.tassel(c, 'pom', 1.0, 0.3)
    for q, (x, y, size) in enumerate(((3.9, 13.4, 1.0), (5.2, 14.8, 1.5), (6.9, 16.6, 2.1))):
        s.text('Z', (-x, y, z - 1.4), math.pi, size=size, color='#fff0c8', width=4.0, glow=1.6)
    s.mover('ronco', ['bolha'], 'bob', (0.9, 7.7, z - 2.1), 0.0, lift=0.3, roll=0.25, period=4.4, scale=1.5)


def hall(s, c):
    zs = np.linspace(-REACH + 0.3, REACH - 0.3, 9)
    inside = vault(INNER_W, SPRING, CROWN)
    n = len(inside)
    grid = lambda p: np.stack([np.c_[p, np.full(len(p), z)] for z in zs])
    low, high = inside[:3], inside[2:n - 2]
    c.sheet(grid(low), BUTTER, (-1, 0, 0))
    c.sheet(grid(inside[n - 3:]), BUTTER, (1, 0, 0))
    c.sheet(grid(high), MIDNIGHT, (-1, 0, 0))
    for sx in (-1, 1):
        c.rail(np.stack([np.full(9, sx * (INNER_W - 0.05)), np.full(9, SPRING), zs], 1), 0.3, 0.24, BRASS, (-sx, 0, 0), profile=FLAT, caps=(False, False))
        c.rail(np.stack([np.full(9, sx * (INNER_W - 0.03)), np.full(9, 0.55), zs], 1), 0.95, 0.16, INKWOOD, (-sx, 0, 0), profile=FLAT, caps=(False, False))
        wall = np.array([(6.35, -1.2), (6.55, 0.3), (6.4, 1.15)])
        c.sheet(grid(wall * (sx, 1)), ROCKS, (sx, 0, 0))
        c.sheet(grid(np.array([(6.2, 1.1), (6.45, 2.4), (6.3, 4.1)]) * (sx, 1)), LILAC, (sx, 0, 0))
        for z in np.linspace(-REACH + 1.4, REACH - 1.4, 6):
            c.rail([(sx * 6.28, 1.05, z), (sx * 6.5, 2.4, z), (sx * 6.38, 4.1, z)], 0.3, 0.2, TIMBER, (sx, 0, 0), profile=FLAT, caps=(False, False))
        for z in (-3.4, 0.0, 3.4):
            with c.at(sx * 6.5, 2.55, z, yaw=sx * math.pi / 2):
                portal(c, 0.62, 0.35)
        eave = np.array([(7.35, 3.45), (6.98, 4.9), (6.2, 6.35), (5.0, 7.7), (3.4, 8.75), (1.6, 9.35), (0.0, 9.55)])
        t = np.linspace(0, 1, len(eave))
        skin = lambda k, out: np.array([np.interp(k, t, eave[:, i]) for i in (0, 1)]) + np.array((math.sin(1.45 * (1 - k)), math.cos(1.45 * (1 - k)))) * out
        rows, teeth = 8, 11
        lines = np.linspace(-REACH + 0.6, REACH - 0.6, teeth * 2 + 1)
        for r in range(rows):
            a, b = r / rows, (r + 1) / rows
            g = []
            for part in range(3):
                line = []
                for i, z in enumerate(lines):
                    drop = 0.32 if (i + r) % 2 else 0.0
                    p = skin(min(1.0, b + 0.02), 0.0) if part == 0 else skin(max(-0.02, a - drop / rows), 0.17 if part == 1 else 0.0)
                    line.append((p[0] * sx, p[1], z))
                g.append(line)
            c.sheet(g, PLUM if r % 4 != 2 else 'roof_clay', (sx * 0.5, 1, 0))
        c.sheet(grid(np.array([(7.3, 3.4), (6.3, 3.75)]) * (sx, 1)), INKWOOD, (0, -1, 0))
    c.tube(np.stack([np.zeros(9), np.full(9, 9.62), zs], 1), 0.24, AMBER, 6, caps=(False, False))
    for z in (-REACH + 1.4, -2.3, 2.3, REACH - 1.4):
        rib = vault(INNER_W - 0.02, SPRING, CROWN - 0.02, 0.0, 9)[1:-1]
        c.rail(np.c_[rib, np.full(len(rib), z)], 0.34, 0.26, TIMBER, np.c_[-rib[:, 0], np.where(rib[:, 1] > SPRING, SPRING - rib[:, 1], 0) - 1e-3, np.zeros(len(rib))], profile=FLAT, caps=(False, False))
    rng = random.Random(3)
    for q in range(24):
        a = math.pi * (0.12 + 0.76 * ((q * 0.381966) % 1))
        z = lerp(-REACH + 0.9, REACH - 0.9, (q + 0.5) / 24)
        p = (math.cos(a) * (INNER_W - 0.03), SPRING + math.sin(a) * (CROWN - 0.03), z)
        star(c, p, rng.uniform(0.16, 0.4), STARRY, 0.15, yaw=math.pi / 2 if math.cos(a) < 0 else -math.pi / 2, pitch=(math.pi / 2 - abs(math.pi / 2 - a)) * 0.9, roll=q, back=False)


def picture(s, c, index, x, z, yaw, w=3.42, h=1.92, y=1.36):
    with c.at(x, y, z, yaw):
        c.box((w + 0.5, h + 0.5, 0.1), (0, -0.25, -0.12), INKWOOD, c=0.02, along='x')
        buckle(c, (0, h / 2, 0.0), w + 0.18, h + 0.18, BRASS, None, 0.2, 0.18)
        c.tube(smooth_path([(0, h + 0.2, 0.0), (0, h + 0.5, 0.12), (0, h + 0.46, 0.42)], 2), 0.04, BRASS, 4)
        c.tube([(-0.75, h + 0.42, 0.44), (0.75, h + 0.42, 0.44)], 0.08, GLOW, 6, caps=(True, True))
    n = np.array((math.sin(yaw), math.cos(yaw)))
    p = (x + n[0] * 0.02, y + h / 2, z + n[1] * 0.02)
    s.screen(f'galeria{index}', p, w, h, yaw + bow(z), kind='project', index=index, style='paper', glow=0.95)
    s.point('panel', (x + n[0] * 2.2, 0.0, z + n[1] * 2.2), yaw + bow(z), panel={'kind': 'project', 'index': index}, radius=2.6)
    s.lamp((x + n[0] * 0.8, y + h + 0.35, z + n[1] * 0.8), 26, AMBERLIGHT, 0.3)


def palate(s):
    x, y, z = s.straight(0.0, 6.08, 1.0)
    turn_ = bow(1.0)
    with s.k.at(x, y, z, turn_):
        s.k.box((4.6, 0.62, 0.12), (0, -0.31, 0), INKWOOD, c=0.04, along='x')
        for q in (-0.35, 0.29):
            s.k.box((4.7, 0.08, 0.18), (0, q, 0), BRASS, c=0.02, along='x')
        for sx in (-1.7, 1.7):
            s.k.tube([(sx, 0.3, 0), (sx, 0.72, 0)], 0.04, IRONS, 4)
        for sx in (-2.45, 2.45):
            star(s.k, (sx, 0.0, 0.05), 0.3, STARRY, 0.2)
    keep, s.flex = s.flex, None
    for side in (1, -1):
        s.text('THE ROOF OF THE MOUTH HAS STARS||O CÉU DA BOCA TEM ESTRELAS', (x + math.sin(turn_) * side * 0.075, y, z + math.cos(turn_) * side * 0.075), turn_ + (0.0 if side > 0 else math.pi), size=0.34, color='#ffe9c0', width=4.2, glow=1.3)
    s.flex = keep


def uvula(v):
    c = Clay(1802)
    c.tube([(0, 0.1, 0), (0, -0.45, 0)], [0.16, 0.12], 'cloth_red', 7)
    ball_(c, (0, -0.62, 0), 0.3, PINKY, 11, 8)
    v.proto('campainha', c, reach=150)


def tongue(v):
    c = Clay(1803)
    s = np.linspace(MIDDLE - REACH - 9.6, MIDDLE - REACH + 1.2, 13)
    half = np.array([0.02, 1.35, 2.0, 2.35, 2.5, 2.55, 2.5, 2.45, 2.45, 2.45, 2.5, 2.5, 2.5])
    lay = lambda f, up: drape_on(v, np.stack([ROW.side(s, half * k) for k in f], 1), up)
    c.sheet(lay(np.linspace(-1, 1, 7), 0.062), 'cloth_red', (0, 1, 0))
    c.sheet(lay(np.array((-0.045, 0.0, 0.045)), 0.074)[1:], PLUM, (0, 1, 0))
    v.clay(c, 'galeria:lingua', floor=True, shadow=False)


def gallery(v):
    uvula(v)
    flex, yaw, lift, slope = along(v, MIDDLE)
    x, z = (float(q) for q in ROW.at(MIDDLE))
    s = Lot(v, 'galeria', (x, z), yaw, 1801, y=lift, flex=flex)
    c = s.c
    hall(s, c)
    awake(s, c, REACH)
    asleep(s, c, -REACH)
    tongue(v)
    for q, (sx, z) in enumerate(((1, 4.65), (-1, 4.65), (1, 0.0), (-1, 0.0), (1, -4.65), (-1, -4.65))):
        picture(s, c, q + 1, sx * 4.92, z, -sx * (math.pi / 2 - 0.3))
    palate(s)
    s.mover('campainha', ['campainha'], 'swing', (0, 6.95, 5.3), 0.0, axis='z', angle=0.3, period=1.9)
    for z in (-4.6, 0.0, 4.6):
        s.lamp((0, 5.6, z), 180, AMBERLIGHT, 0.5)
    s.lamp((0, 5.0, REACH + 6.0), 150, '#ffd2b8', 0.8, aim=(0, 8.6, REACH))
    s.lamp((0, 5.0, -REACH - 6.0), 110, '#bfe8ff', 0.8, aim=(0, 8.6, -REACH))
    for sx in (-1, 1):
        s.lamp((sx * 8.3, 4.4, REACH + 0.4), 34, AMBERLIGHT, 0.3)
        s.lamp((sx * 8.6, 3.0, 0.0), 40, AMBERLIGHT, 0.5)
    tip = question(c, (-3.6, 7.9, -1.6), 4.0, 1.2, 0.42, 'brick_red', AMBER, 0.3)
    smoke(s, tip, 0.9)
    plaque(s, 'JAW-DROP GALLERY||GALERIA BOCA ABERTA', 0, 12.35, REACH + 2.25, 7.4, 1.05, INKWOOD, BRASS, size=0.68, glow=1.3)
    joke(s, "SHHH! THIS ONE IS ASLEEP.\nDON'T HONK.||SHHH! ESTE AQUI ESTÁ DORMINDO.\nNÃO BUZINE.", 6.9, -REACH - 2.9, 3.3, 0.95, 0.27, yaw=math.pi + 0.3)
    for z in (-3.6, 3.6):
        for sx in (-1, 1):
            s.solid((2.7, 7.4, 7.3), (sx * (INNER_W + 0.36), -1.0, z), bow(z))
        s.solid((13.2, 2.3, 7.3), (0, 7.05, z), bow(z))
    for z in (REACH - 0.6, -REACH + 0.6):
        for sx in (-1, 1):
            s.solid((3.3, 8.4, 3.0), (sx * 6.2, -1.2, z), bow(z))
        s.solid((15.0, 5.6, 2.6), (0, 7.1, z), bow(z))
    s.point('perch', (6.6, 11.6, REACH - 0.4), kind='owl')
    s.point('perch', (0.0, 9.95, 0.0), kind='owl')
    s.point('sound', (0, 5.0, -REACH - 1.0), kind='snore')
    s.point('sound', (0, 0, 0), kind='hall', radius=8.4, width=10.8, height=7)
    for z in (-6.5, 0.0, 6.5):
        s.clear(9.5, (0, 0, z))
    s.mown(7.4, 9.0)
    s.done()
    return s
