from mistico_wall import *


class Lot(Nook):
    def __init__(self, *args, **kw):
        super().__init__(*args, **kw)
        self.k = Clay(self.seed + 55)

    def done(self):
        if self.k.total:
            out = Clay(1)
            out.merge(self.k, self.m)
            self.v.clay(out, f'{self.name}:reto')
        self.k = Clay(self.seed + 56)
        return super().done()

    def straight(self, x, y, z):
        return tuple(float(q) for q in self.bend((x, y, z)))


def lot(v, name, s, off, seed, flex=None, door=None, turn_=0.0, slide=0.0):
    x, z = ROW.side(s + slide, off)
    tx, tz = ROW.at(s)
    yaw = facing_to(x, z, tx, tz) + turn_
    reach = door or 4.2
    y = v.terrain.height(x + math.sin(yaw) * reach, z + math.cos(yaw) * reach)
    return Lot(v, name, (float(x), float(z)), yaw, seed, y=y, flex=flex)


def plaque(s, body, x, y, z, w, h, m=INKWOOD, line=BRASS, ink='#ffe9c0', size=None, tilt=0.0, glow=0.9, deep=0.14, shape='board'):
    at = s.straight(x, y, z)
    with s.k.at(*at, 0.0, -tilt):
        s.k.box((w, h, deep), (0, -h / 2, 0), m, c=0.05, along='x')
        for q in (-1, 1):
            s.k.box((w + 0.1, 0.09, deep + 0.06), (0, q * h / 2 - 0.045, 0), line, c=0.02, along='x')
            ball_(s.k, (q * (w / 2 + 0.05), 0, 0), h * 0.16, line, 7, 4)
    n = np.array((0.0, 0.0, deep / 2 + 0.012)) @ turn(0, -tilt).T
    p = np.array(at) + n
    q = p @ s.m[:3, :3].T + s.m[:3, 3]
    s.v.text(body, tuple(float(t) for t in q), s.yaw + math.pi, size=size or h * 0.56, color=ink, width=w * 0.92, pitch=tilt, glow=glow)


def arm(c, x, y, z, long, m=IRONS, r=0.07, curl_=True):
    c.tube([(x, y, z), (x, y, z + long)], r, m, 6, caps=(False, True))
    c.tube(smooth_path([(x, y - long * 0.36, z), (x, y - long * 0.3, z + long * 0.22), (x, y - long * 0.05, z + long * 0.5)], 4), r * 0.75, m, 5)
    if curl_:
        a = np.linspace(0, 1.55 * TAU, 16)
        k = np.linspace(1, 0.18, 16) * long * 0.13
        c.tube(np.stack([np.full(16, x), y + long * 0.13 - np.cos(a) * k, z + long + np.sin(a) * k], 1), r * 0.7, m, 5)
    ball_(c, (x, y, z + long), r * 1.7, BRASS, 7, 4)


def chains(c, drop, spread, m=IRONS):
    for q in (-1, 1):
        c.tube([(0, 0, q * spread), (0, -drop, q * spread * 0.92)], 0.035, m, 4)


def wand_sign(v):
    c = Clay(801)
    chains(c, 0.75, 0.95)
    path = smooth_path([(0, -1.0, -1.75), (0, -1.12, -1.0), (0, -0.98, -0.35), (0, -1.12, 0.35), (0, -0.92, 1.0), (0, -0.98, 1.6)], 3)
    n = len(path)
    c.tube(path, np.interp(np.linspace(0, 1, n), [0, 0.1, 0.3, 0.36, 1], [0.2, 0.3, 0.24, 0.17, 0.085]), TIMBER, 8, caps=(True, True))
    for k, r in ((0.06, 0.34), (0.3, 0.29), (0.36, 0.25)):
        q = int(k * (n - 1))
        t = unit(path[q + 1] - path[q])
        c.tube([path[q] - t * 0.07, path[q] + t * 0.07], r, BRASS, 8, caps=(True, True))
    star(c, (0, -0.95, 1.98), 0.56, STARRY, 0.4, yaw=math.pi / 2)
    for q, (dy, dz, r) in enumerate(((0.42, 2.45, 0.17), (-0.55, 2.35, 0.14), (0.3, 1.25, 0.12))):
        star(c, (0, -0.95 + dy, dz), r, STARRY, 0.4, yaw=math.pi / 2, roll=q)
    v.proto('placa_varinha', c, reach=260)


def broom_shape(c, long=3.8, handle=TIMBER, straw='thatch', tie_m='cloth_red'):
    path = smooth_path([(0, 0.0, -long * 0.5), (0, 0.1, -long * 0.16), (0, -0.02, long * 0.16), (0, 0.06, long * 0.3)], 3)
    c.tube(path, 0.1, handle, 7, caps=(True, True))
    p = [(0.1, 0.0), (0.24, 0.12), (0.2, 0.26), (0.44, 0.62), (0.5, 1.0), (0.36, 1.42), (0.05, 1.5)]
    with c.at(0, 0.05, long * 0.24, pitch=math.pi / 2):
        c.lathe(p, straw, 11)
        for y, r in ((0.13, 0.27), (0.27, 0.25)):
            c.lathe([(r - 0.04, y - 0.05), (r, y - 0.04), (r, y + 0.04), (r - 0.04, y + 0.05)], tie_m, 11)
        for q in range(11):
            a = q * TAU / 11 + 0.2
            c.tube([(math.sin(a) * 0.36, 0.9, math.cos(a) * 0.36), (math.sin(a) * 0.42, 1.35, math.cos(a) * 0.42), (math.sin(a) * 0.3, 1.72 + 0.1 * (q % 3), math.cos(a) * 0.3)], [0.1, 0.09, 0.02], straw, 4)


def broom_sign(v):
    c = Clay(802)
    chains(c, 0.8, 0.85)
    with c.at(0, -1.0, -0.35, pitch=-0.1, scale=1.05):
        broom_shape(c, 3.9)
    v.proto('placa_vassoura', c, reach=260)


def envelope(c, w=2.6, h=1.7, deep=0.3, paper=CREAM, flap='cloth_white', seal='cloth_red'):
    c.box((w, h, deep), (0, -h / 2, 0), paper, c=0.08, along='x')
    for s in (-1, 1):
        z = s * (deep / 2 + 0.015)
        c.face([(-w / 2 + 0.05, h / 2 - 0.05, z), (w / 2 - 0.05, h / 2 - 0.05, z), (0, -h * 0.08, z + s * 0.07)], flap, (0, 0, s))
        with c.at(0, -h * 0.05, z + s * 0.07, pitch=s * math.pi / 2):
            c.lathe([(0.3, -0.05), (0.33, 0.03), (0.2, 0.1), (0.01, 0.1)], seal, 10)


def hats_pile(c, x, y, z, tones=(TEAL, 'cloth_red', AMBER), k=0.62, seed=1):
    lift = y
    for q, m in enumerate(tones):
        size = k * (1 - q * 0.1)
        with c.at(x + 0.05 * math.sin(seed + q * 2), lift, z + 0.05 * math.cos(seed + q), yaw=seed + q * 1.3, roll=0.07 * (q % 2 * 2 - 1)):
            h = Hat(size, size, 0, size * 1.5, (size * 0.5 * (1 if q % 2 else -1), 0.1), size * 0.42, 0.3, wave=0.05, power=2.0)
            h.felt(c, m, 11, 7, 0.03, q)
            h.under(c, m, 11, 0.05)
            h.band(c, 0.1, 0.24, BRASS if q % 2 else CREAM, 0.03, 11)
        lift += size * 0.42


def lantern_(c, at, r=0.24, m=GLOW, cage=IRONS, ring=0.0):
    x, y, z = at
    with c.at(x, y, z):
        c.lathe([(r * 0.55, -r * 1.1), (r * 1.02, -r * 0.55), (r * 1.04, r * 0.35), (r * 0.6, r * 0.95)], m, 8)
        c.lathe([(0.01, -r * 1.5), (r * 0.72, -r * 1.05), (r * 0.5, -r * 0.98)], cage, 8)
        c.lathe([(r * 1.22, r * 0.62), (r * 0.5, r * 1.35), (0.01, r * 2.2)], cage, 8)
        for q in range(4):
            a = q * TAU / 4 + 0.4
            c.tube([(math.sin(a) * r * 0.6, -r * 1.08, math.cos(a) * r * 0.6), (math.sin(a) * r * 1.06, -r * 0.3, math.cos(a) * r * 1.06), (math.sin(a) * r * 0.95, r * 0.75, math.cos(a) * r * 0.95)], r * 0.08, cage, 3)
        if ring:
            c.tube([(0, r * 2.1, 0), (0, r * 2.1 + ring, 0)], 0.02, cage, 3)


HUNG = 0.34


def hang(s, at, r, ring=0.0):
    s.place('lanterna_fixa', at, 0.0, r / HUNG)
    if ring:
        x, y, z = at
        s.c.tube([(x, y + r * 2.1, z), (x, y + r * 2.1 + ring, z)], 0.02, IRONS, 3)


def protos(v):
    wand_sign(v)
    broom_sign(v)
    c = Clay(811)
    c.lathe([(0.42, -0.1), (0.44, 0.1), (0.3, 0.2), (0.24, 0.42)], BLOCKS, 9)
    path = smooth_path([(0, 0.35, 0), (0.1, 1.4, 0.0), (-0.1, 2.6, 0.0), (0.04, 3.7, 0.0), (0.42, 4.35, 0.0), (0.95, 4.3, 0.0), (1.12, 3.95, 0)], 4)
    c.tube(path, np.interp(np.linspace(0, 1, len(path)), [0, 0.6, 1], [0.13, 0.1, 0.06]), IRONS, 7)
    for y, x, r in ((0.62, 0.02, 0.2), (2.55, -0.1, 0.17)):
        c.lathe_at((x, y, 0), [(r * 0.7, -0.09), (r, 0), (r * 0.7, 0.09)], BRASS, 8)
    c.tube(smooth_path([(-0.02, 3.1, 0), (0.3, 3.3, 0), (0.42, 3.66, 0), (0.24, 3.86, 0), (0.12, 3.7, 0)], 3), 0.045, IRONS, 5)
    lantern_(c, (1.12, 3.45, 0), 0.31, ring=0.02)
    v.proto('poste_torto', c, reach=190, solids=[{'shape': 'cylinder', 'at': (0, 1.7, 0), 'radius': 0.24, 'height': 3.4, 'surface': 'metal'}])
    c = Clay(812)
    lantern_(c, (0, 0, 0), 0.34)
    c.lathe_at((0, -0.62, 0), [(0.01, -0.3), (0.05, -0.12), (0.03, 0.0)], BRASS, 5)
    v.proto('lanterna_solta', c, reach=230, shadow=False)
    c = Clay(813)
    lantern_(c, (0, 0, 0), HUNG)
    v.proto('lanterna_fixa', c, reach=170, shadow=False)


def post(v, x, z, tx, tz, power=62.0, scale=1.0):
    y = v.terrain.height(x, z)
    yaw = math.atan2(-(tz - z), tx - x)
    v.place('poste_torto', (x, y, z), yaw, scale)
    lx, lz = x + math.cos(yaw) * 1.12 * scale, z - math.sin(yaw) * 1.12 * scale
    v.lamp((lx, y + 2.9 * scale, lz), AMBERLIGHT, power, 0.3)
    v.point('perch', (x + math.cos(yaw) * 0.55 * scale, y + 4.46 * scale, z - math.sin(yaw) * 0.55 * scale), yaw + math.pi / 2, kind='owl')


def floaters(v, spots):
    for x, z, lift in spots:
        v.place('lanterna_solta', (x, v.terrain.height(x, z) + lift, z), v.rng.uniform(0, TAU), v.rng.uniform(0.85, 1.25))
        v.lamp((x, v.terrain.height(x, z) + lift - 0.9, z), AMBERLIGHT, 20, 0.35)
    v.mover('lanternas', ['lanterna_solta'], 'bob', lift=0.32, roll=0.12, period=5.2)
