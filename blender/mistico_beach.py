from mistico_south import *
from mistico_homes import *

FIRELIGHT = '#ff9a48'
MOONGOLD = '#ffe3a0'


def moon_swing(v):
    c = Clay(1901)
    r, low = 1.28, -4.15
    moon(c, (0, low, 0), r, GLOW, 0.42, roll=math.pi / 2, bite=0.94)
    for sx in (-1, 1):
        horn = (sx * r * 0.76, low + r * 0.6, 0)
        c.tube([(sx * 0.52, 0.1, 0), horn], 0.032, 'rope', 4, caps=(False, False))
        ball_(c, horn, 0.1, BRASS, 7, 4)
        c.tube([horn, (horn[0] * 1.12, horn[1] - 0.42, 0)], 0.012, 'rope', 3)
        star(c, (horn[0] * 1.12, horn[1] - 0.55, 0), 0.17, STARRY, 0.3)
    with c.at(0, low - 0.37, 0, scale=(1.0, 0.3, 0.8)):
        ball_(c, (0, 0, 0), 0.46, 'cloth_red', 11, 6)
    v.proto('balanco_lua', c, reach=260)


def moon_tree(v):
    moon_swing(v)
    x, z = 220.6, 167.4
    s = Lot(v, 'arvore_balanco', (x, z), 0.0, 1902)
    c = s.c
    trunk = smooth_path([(0.1, -0.8, 0), (-0.3, 0.8, 0), (-0.6, 2.3, 0.05), (-0.2, 3.9, 0.1), (0.9, 5.05, 0.05), (2.5, 5.45, 0), (4.1, 5.1, 0), (5.3, 4.65, 0), (5.95, 5.1, 0), (5.6, 5.65, 0), (5.15, 5.35, 0)], 4)
    k = np.linspace(0, 1, len(trunk))
    c.tube(trunk, np.interp(k, [0, 0.06, 0.2, 0.45, 0.7, 0.9, 1], [1.05, 0.66, 0.5, 0.42, 0.28, 0.13, 0.06]), TIMBER, 11, caps=(False, True))
    for q in range(5):
        b = q * TAU / 5 + 0.4
        o = np.array((math.sin(b), 0, math.cos(b)))
        g = s.ground(*(o * 1.7)[[0, 2]])
        c.tube([tuple(o * 0.35 + (0, 0.75, 0)), tuple(o * 0.95 + (0, 0.2 + g * 0.4, 0)), tuple(o * 1.75 + (0, g - 0.12, 0))], [0.34, 0.24, 0.1], TIMBER, 6, caps=(False, True))
    for path, r in (([(-0.45, 3.1, 0.05), (-1.5, 4.4, 0.35), (-2.2, 5.5, 0.3)], [0.32, 0.22, 0.12]), ([(0.5, 4.8, 0.05), (0.35, 6.0, -0.5), (0.9, 7.0, -0.8)], [0.3, 0.2, 0.12]), ([(2.3, 5.4, 0), (2.7, 6.1, 0.4), (2.6, 6.7, 0.5)], [0.2, 0.15, 0.1])):
        c.tube(smooth_path(path, 3), np.interp(np.linspace(0, 1, 7), [0, 0.5, 1], r), TIMBER, 7, caps=(False, True))
    for name, at, k_ in (('bush_b', (-2.25, 5.1, 0.3), 1.35), ('bush_a', (-1.2, 5.6, 1.0), 1.15), ('bush_b', (0.9, 6.55, -0.8), 1.7), ('bush_a', (0.1, 6.1, 0.5), 1.35), ('bush_b', (2.6, 6.25, 0.5), 1.15), ('bush_flower', (1.7, 5.9, 0.2), 1.3)):
        px, py, pz = s.to(*at)
        v.plant(name, px, pz, None, k_, 1.0, py)
    for at, drop in (((-2.9, 5.2, 0.6), 0.9), ((3.3, 6.2, 0.9), 0.7), ((-1.0, 5.8, 1.6), 1.1)):
        c.tube([at, (at[0], at[1] - drop, at[2])], 0.014, 'rope', 3)
        star(c, (at[0], at[1] - drop - 0.2, at[2]), 0.24, STARRY, 0.3)
    for sx in (-0.52, 0.52):
        c.tube([(4.1 + sx, 5.42 - sx * 0.3, 0), (4.1 + sx, 4.8, 0)], 0.05, BRASS, 5)
    s.mover('balanco da lua', ['balanco_lua'], 'swing', (4.1, 4.86, 0), 0.0, axis='x', angle=0.2, period=4.7)
    s.lamp((4.1, 1.6, 1.3), 46, MOONGOLD, 0.6)
    s.lamp((-1.4, 3.4, 2.4), 26, MOONGOLD, 0.5)
    joke(s, 'MOON FOR ONE.\nNO PUSHING.||LUA DE UM LUGAR.\nNÃO EMPURRE.', 1.0, 3.3, 2.4, 0.95, 0.29, yaw=0.12)
    s.point('perch', (2.1, 5.85, 0.1), kind='owl')
    s.point('perch', (0.9, 8.75, -0.8), kind='owl')
    s.drum(0.62, 5.0, (-0.3, -0.4, 0), 'wood')
    s.clear(4.2)
    s.clear(2.6, (4.1, 0, 0))
    s.done()


def camp(v):
    x, z = 229.3, 173.4
    s = Lot(v, 'fogueira', (x, z), 0.0, 1910)
    c = s.c
    for q in range(9):
        b = q * TAU / 9 + 0.2
        px, pz = math.sin(b) * 0.82, math.cos(b) * 0.82
        ball_(c, (px, s.ground(px, pz) + 0.07, pz), 0.21 + 0.05 * (q % 2), ROCKS, 7, 4)
    for q in range(5):
        b = q * TAU / 5 + 0.5
        d = np.array((math.sin(b), 0, math.cos(b)))
        c.tube([tuple(d * 0.6 + (0, 0.04, 0)), tuple(d * -0.06 + (0, 0.52, 0))], [0.12, 0.08], TIMBER, 6, caps=(True, False))
    for px, pz, r in ((1.25, 0.75, 0.24), (-0.55, 1.35, 0.2)):
        g = s.ground(px, pz)
        c.tube([(px, g - 0.1, pz), (px * 0.55, 0.72, pz * 0.55), (px * 0.16, 1.12, pz * 0.16)], 0.028, PALEWOOD, 4)
        star(c, (px * 0.12, 1.2, pz * 0.12), r, STARRY, 0.34, yaw=0.4, roll=0.3)
    s.point('fire', (0, 0.16, 0), size=1.05)
    s.point('sound', (0, 0.4, 0), kind='fire', radius=16)
    s.lamp((0, 0.95, 0), 80, FIRELIGHT, 0.5)
    s.drum(0.86, 0.6, (0, -0.2, 0))
    joke(s, 'ROASTED STARS.\nBLOW FIRST.||ESTRELA ASSADA.\nSOPRE ANTES.', 3.3, 1.5, 2.3, 0.95, 0.3, yaw=0.15)
    s.clear(4.4)
    s.mown(1.5, 1.5)
    s.done()
    for dx, dz, poses in ((-2.35, 1.0, ('sit', 'sit')), (0.7, -2.45, ('sit',)), (-1.9, -1.75, ('sit',))):
        seat(v, x + dx, z + dz, x, z, poses)


def boot_(c, at, yaw, k=1.0):
    with c.at(*at, yaw, scale=k):
        c.lathe([(0.27, 0.1), (0.24, 0.45), (0.25, 1.0), (0.32, 1.06), (0.33, 1.2), (0.26, 1.22), (0.16, 1.1)], 'planks_yellow', 9)
        with c.at(0, 0.16, 0.24, scale=(0.95, 0.7, 1.35)):
            ball_(c, (0, 0, 0), 0.29, 'planks_yellow', 9, 5)


def caught(v):
    c = Clay(1921)
    star(c, (0, 0.05, 0), 0.62, STARRY, 0.34, roll=0.16)
    for sx in (-1, 1):
        ball_(c, (sx * 0.13, 0.12, 0.19), 0.06, MIDNIGHT, 6, 4)
    c.tube(smooth_path([(-0.1, -0.05, 0.2), (0, 0.0, 0.21), (0.1, -0.05, 0.2)], 2), 0.022, MIDNIGHT, 4)
    v.proto('estrela_pescada', c, reach=180, shadow=False)


class Keel:
    def __init__(self, y0, long=3.35, wide=2.55, high=1.5):
        self.y0, self.long, self.wide, self.high = y0, long, wide, high

    def at(self, k, q, out=0.0):
        k, q = np.broadcast_arrays(np.asarray(k, float), np.asarray(q, float))
        w = self.wide * np.sqrt(np.clip(1 - np.abs(k) ** 2.6, 0, 1)) + 0.05
        y = self.y0 + self.high * (1 - np.abs(q) ** 2.3) * (1 - 0.35 * np.abs(k) ** 3) - 0.62 * np.abs(k) ** 2.6
        return np.stack([k * (self.long + out), y + out * (1 - np.abs(q)), np.sin(q * math.pi / 2) * (w + out)], -1)

    def build(self, c):
        k = np.linspace(-1, 1, 13)
        t = np.linspace(-1, 1, 9)
        g = np.stack([self.at(k, q) for q in t])
        c.sheet(g, 'planks_red', (0, 1, 0))
        c.sheet(np.stack([g[0] + (0, 0.05, 0), g[-1] + (0, 0.05, 0)]), INKWOOD, (0, -1, 0))
        for side in (-1, 1):
            c.tube(self.at(k, side * 1.0), 0.1, CREAM, 6)
            c.sheet(np.stack([self.at(k[1:-1], side * q, 0.035) for q in (0.9, 0.78, 0.64)]), CREAM, (0, 0.6, side))
        for end in (-1, 1):
            q = np.linspace(1.0, 0.0, 6)
            c.rail(self.at(end * 1.0, q) * (1, 1, 0) + (end * 0.02, -0.04, 0), 0.2, 0.24, BRASS, (end, 0, 0), profile=FLAT)
        c.rail(self.at(k, 0.0) + (0, 0.07, 0), 0.16, 0.26, BRASS, (0, 1, 0), profile=FLAT)
        for m in (-0.62, 0.62):
            c.rail(self.at(m, np.linspace(-0.6, 0.6, 7), 0.04), 0.14, 0.08, TIMBER, (0, 1, 0), profile=FLAT, caps=(False, False))


def hut(v):
    caught(v)
    x, z = 250.6, 181.4
    s = Lot(v, 'pescador', (x, z), facing_to(x, z, 248.4, 187.6), 1920, y=17.34, flex=crook(7.5, 3.0, 0.0, (0.3, -0.12), 0.05))
    c = s.c
    low, water = s.ground(0, 0), LAKE - 17.34
    r = 3.15
    a = np.linspace(0, TAU, 17)
    rim = lambda q, y: np.stack([np.sin(a) * q, np.full(17, y), np.cos(a) * q], 1)
    c.sheet(np.stack([rim(1.4, 0.0), rim(r, 0.0)]), 'planks_deck', (0, 1, 0))
    c.sheet(np.stack([rim(r, 0.0), rim(r + 0.02, -0.26)]), TIMBER, lambda g: g[0, 0] - g[0, 8])
    for q in range(5):
        b = q * TAU / 5 + 0.62
        px, pz = math.sin(b) * 2.45, math.cos(b) * 2.45
        g = s.ground(px * 1.12, pz * 1.12)
        c.tube([(px, -0.2, pz), (px * 1.09, (g - 0.2) * 0.5, pz * 1.09), (px * 1.12, g + 0.9, pz * 1.12)], 0.16, TIMBER, 7, caps=(False, False))
        if g < water + 0.7:
            boot_(c, (px * 1.12, min(g, water - 0.2), pz * 1.12), b, 1.25)
    body = Blob(((0.0, 1.75, 1.65), (0.5, 2.02, 1.92), (1.4, 2.14, 2.04), (2.2, 1.98, 1.88), (2.75, 1.75, 1.65)), fine=3)
    body.loft(c, 'planks_blue', n=20, caps=(False, False))
    for y in (0.5, 2.15):
        body.ring(c, y, 0.075, BRASS, n=19, sides=4)
    porch(c, 0.0, 0.0, 1.5, 2.4, 1.1, 1.8, CREAM, 'cloth_red', 'planks_yellow', 0.3)
    for b in (-0.98, 0.98, -2.25, 2.25):
        p, yaw, pitch = body.skin(b, 1.5)
        with c.at(*p, yaw, pitch):
            portal(c, 0.4, 0.3)
    keel = Keel(2.55)
    keel.build(c)
    tip = question(c, (1.25, 3.6, -0.4), 1.9, 0.8, 0.19, 'brick_red', TEAL, 0.3)
    smoke(s, tip, 0.6)
    plaque(s, 'BAIT & LIES||ISCAS E MENTIRAS', 0.0, 2.66, 2.72, 3.1, 0.54, INKWOOD, BRASS, size=0.37, glow=1.2)
    name = keel.at(0.05, 0.77, 0.06)
    s.text('UNSINKABLE||INAFUNDÁVEL', tuple(float(q) for q in name), size=0.36, color='#7a1f45', width=2.8, pitch=0.5, glow=0.4)
    for b in (0.95, 1.65, 2.35, -2.35, -1.65, -0.95):
        px, pz = math.sin(b) * (r - 0.12), math.cos(b) * (r - 0.12)
        c.tube([(px, -0.1, pz), (px * 1.01, 0.86, pz * 1.01)], 0.065, TIMBER, 5, caps=(False, True))
    for run in ((0.95, 1.65, 2.35), (-2.35, -1.65, -0.95)):
        line = np.vstack([catenary((math.sin(p) * (r - 0.12), 0.74, math.cos(p) * (r - 0.12)), (math.sin(q) * (r - 0.12), 0.74, math.cos(q) * (r - 0.12)), 0.16, 4)[: None if q == run[-1] else -1] for p, q in zip(run, run[1:])])
        c.tube(line, 0.03, 'rope', 4)
    far = 6.35
    c.sheet(np.array([[(px, 0.0 if pz < 5 else 0.03, pz) for pz in (2.9, 4.6, far)] for px in (-0.85, 0.85)]), 'planks_deck', (0, 1, 0))
    for sx in (-1, 1):
        c.rail([(sx * 0.88, -0.08, 2.9), (sx * 0.88, -0.05, far)], 0.12, 0.2, TIMBER, (0, 1, 0), profile=FLAT)
    c.tube(smooth_path([(-1.95, s.ground(-1.95, 5.1) - 0.3, 5.1), (-2.03, 1.0, 5.1), (-1.95, 1.95, 5.05), (-1.75, 2.25, 5.05)], 3), 0.075, TIMBER, 6, caps=(False, True))
    lantern_(c, (-1.75, 1.72, 5.05), 0.24, ring=0.1)
    s.lamp((-1.4, 1.6, 5.1), 16, AMBERLIGHT, 0.3)
    lantern_(c, (-2.5, 1.62, 1.9), 0.2, ring=0.3)
    s.lamp((-2.1, 1.6, 2.7), 14, AMBERLIGHT, 0.3)
    s.lamp((0, 2.0, 3.6), 20, AMBERLIGHT, 0.4)
    rod = smooth_path([(2.45, 0.35, -1.3), (3.3, 1.7, -1.75), (4.4, 2.75, -2.3), (5.5, 2.95, -2.85)], 3)
    c.tube(rod, np.linspace(0.06, 0.02, len(rod)), PALEWOOD, 5)
    c.tube([tuple(rod[-1]), (rod[-1][0], water + 0.5, rod[-1][2])], 0.012, CREAM, 3)
    s.mover('estrela pescada', ['estrela_pescada'], 'bob', (float(rod[-1][0]), water + 0.12, float(rod[-1][2])), 0.0, lift=0.16, roll=0.2, period=3.1)
    s.lamp((float(rod[-1][0]), water + 1.1, float(rod[-1][2])), 20, MOONGOLD, 0.4)
    cat(c, (2.35, 0.0, -1.75), math.pi - 1.2, 0.95)
    joke(s, 'FISHING TALE: 1 COIN.\nTRUE ONE: 10.||HISTÓRIA DE PESCADOR: 1 MOEDA.\nVERDADEIRA: 10.', 3.3, 5.9, 3.0, 0.95, 0.25, yaw=-0.25)
    s.spot((-1.75, 0.0, -2.2), 3.45, 'fish')
    s.point('perch', tuple(float(q) for q in keel.at(-0.7, 0.0) + (0, 0.2, 0)), kind='owl')
    s.point('perch', (-1.95, 2.34, 5.06), kind='owl')
    s.drum(r - 0.05, -low + 0.1, (0, low - 0.1, 0), 'wood')
    s.drum(2.05, 4.0, (0, 0, 0), 'wood')
    s.solid((1.8, 0.7, far - 2.6), (0, -0.7, (far + 2.8) / 2))
    s.clear(4.6)
    s.clear(2.4, (0, 0, 5.4))
    s.clear(1.8, (3.3, 0, 5.9))
    s.done()


def beach(v):
    moon_tree(v)
    camp(v)
    hut(v)
    rng = random.Random(77)
    for q, (x, z) in enumerate(((233.5, 166.0), (236.4, 169.8), (239.2, 171.6), (242.6, 173.3), (245.0, 170.2), (247.9, 174.2), (255.8, 178.0), (258.6, 181.6), (262.0, 183.2), (256.9, 174.6))):
        if v.terrain.height(x, z) < LAKE - 0.05:
            v.place('ninfeia_a' if q % 3 else 'ninfeia_b', (x, LAKE, z), rng.uniform(0, 6), rng.uniform(0.9, 1.5))
