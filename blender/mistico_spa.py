from mistico_beach import *

YUZU = 'planks_yellow'
SOUP = 1.36


def duck(c, at, k=1.0, yaw=0.0):
    with c.at(*at, yaw, scale=k):
        with c.at(0, 0.09, 0, scale=(0.8, 0.62, 1.15)):
            ball_(c, (0, 0, 0), 0.17, YUZU, 9, 6)
        ball_(c, (0, 0.27, 0.1), 0.105, YUZU, 8, 5)
        c.tube([(0, 0.26, 0.18), (0, 0.245, 0.29)], [0.045, 0.02], 'terracotta', 5, caps=(False, True))
        for sx in (-1, 1):
            ball_(c, (sx * 0.06, 0.3, 0.18), 0.018, MIDNIGHT, 5, 3)


def spa(v):
    x, z = 260.5, -87.9
    s = Lot(v, 'spa', (x, z), facing_to(x, z, 260.2, -78.0), 977)
    c = s.c
    c.lathe([(0.02, 0.3), (0.62, 0.34), (1.02, 0.56), (1.22, 0.9), (1.2, 1.16), (1.06, 1.3), (1.2, 1.38), (1.2, 1.48), (1.02, 1.48), (0.98, 1.28)], IRONS, 20)
    c.disc(1.0, (0, SOUP, 0), MINTY, 20, (0, 1, 0))
    for b, k, r in ((0.7, 0.72, 0.13), (2.4, 0.8, 0.1), (3.9, 0.76, 0.15), (5.3, 0.82, 0.09)):
        ball_(c, (math.sin(b) * k, SOUP + 0.01, math.cos(b) * k), r, MINTY, 7, 4)
    for b, k in ((1.5, 0.74), (4.7, 0.7), (0.15, 0.8)):
        c.disc(0.13, (math.sin(b) * k, SOUP + 0.015, math.cos(b) * k), YUZU, 9, (0, 1, 0))
    duck(c, (0.62, SOUP - 0.03, 0.5), 1.15, 0.5)
    for q in range(3):
        b = q * TAU / 3 + 0.55
        c.tube([(math.sin(b) * 0.74, 0.5, math.cos(b) * 0.74), (math.sin(b) * 1.02, -0.06, math.cos(b) * 1.02)], [0.14, 0.09], IRONS, 6)
    for sx in (-1, 1):
        a = np.linspace(0, TAU, 11)
        c.tube(np.stack([np.full(11, sx * 1.27), 0.98 + np.sin(a) * 0.19, np.cos(a) * 0.19], 1), 0.036, BRASS, 5, caps=(False, False))
    for q in range(6):
        b = q * TAU / 6 + 0.3
        c.tube([(math.sin(b) * 1.18, 0.05, math.cos(b) * 1.18), (math.sin(b + 0.5) * 0.2, 0.15, math.cos(b + 0.5) * 0.2)], 0.085, EARTH, 6)
        c.tube([(math.sin(b + 0.5) * 0.5, 0.02, math.cos(b + 0.5) * 0.5), (math.sin(b + 0.5) * 0.62, 0.46, math.cos(b + 0.5) * 0.62)], [0.13, 0.01], 'glow_fire', 5, caps=(False, False))
    for b, high in ((-0.62, 0.42), (-1.12, 0.82)):
        px, pz = math.sin(b) * 1.62, math.cos(b) * 1.62
        c.lathe_at((px, 0, pz), [(0.3, -0.12), (0.27, high - 0.03), (0.24, high)], TIMBER, 9)
        c.disc(0.24, (px, high, pz), PALEWOOD, 9, (0, 1, 0))
    for sz in (-0.85, 0.35):
        c.tube([(1.62, -0.1, sz), (1.64, 1.5, sz)], 0.045, TIMBER, 5)
    c.tube([(1.64, 1.42, -0.98), (1.64, 1.42, 0.48)], 0.04, PALEWOOD, 5)
    for sx in (-1, 1):
        c.sheet(np.array([[(1.64 + sx * 0.05, 1.47 - q * 0.33, pz) for pz in (-0.62, -0.02)] for q in range(3)]), 'cloth_red', (sx, 0, 0))
    plaque(s, 'CAPYBARA SPA\nNOT THE SOUP||SPA DE CAPIVARA\nNÃO É A SOPA', 0, 1.16, 1.26, 1.9, 0.62, INKWOOD, BRASS, size=0.23, tilt=-0.06, glow=1.2)
    s.point('animal', (0, SOUP - 0.62, -0.14), kind='capybara', pose='rest', radius=0.5, crown=True)
    s.point('sound', (0, 1.4, 0), kind='cauldron')
    s.point('smoke', (-0.3, SOUP + 0.7, -0.5), size=0.45)
    s.lamp((0.2, 2.6, 0.9), 26, MINTLIGHT, 0.4)
    s.lamp((0, 0.8, 2.1), 7, AMBERLIGHT, 0.3)
    s.drum(1.24, 1.5, (0, -0.02, 0), 'metal')
    s.clear(2.6)
    s.mown(1.9, 1.9)
    s.done()
    for px, pz, pose in ((262.0, -85.2, 'photo'), (260.4, -84.7, 'watch')):
        v.spot((px, v.terrain.height(px, pz), pz), facing_to(px, pz, x, z) + math.pi, pose)


def towel(s, x, z, yaw, tone):
    t = np.linspace(-1.08, 1.08, 4)
    for half, lift, m in ((0.54, 0.035, tone), (0.38, 0.051, 'cloth_white'), (0.27, 0.067, tone)):
        grid = []
        for sx in (-1, 1):
            row = [(x + sx * half * math.cos(yaw) + q * math.sin(yaw), z - sx * half * math.sin(yaw) + q * math.cos(yaw)) for q in t]
            grid.append([(px, s.ground(px, pz) + lift, pz) for px, pz in row])
        s.c.sheet(np.array(grid), m, (0, 1, 0))


def moonbath(v):
    x, z = 260.4, 188.3
    s = Lot(v, 'banho_lua', (x, z), facing_to(x, z, 258.0, 160.0), 1950)
    c = s.c
    for px, pz, yaw, tone in ((-2.1, 0.1, 0.16, 'cloth_blue'), (0.0, -0.1, -0.1, 'cloth_red'), (2.1, 0.15, 0.24, 'cloth_green')):
        towel(s, px, pz, yaw, tone)
    s.spot((0.0, s.ground(0.0, -0.1) + 0.07, -0.1), math.pi - 0.1, 'lie')
    s.spot((2.1, s.ground(2.1, 0.15) + 0.07, 0.15), math.pi + 0.24, 'lie')
    s.point('animal', (-2.1, s.ground(-2.1, 0.1) + 0.06, 0.1), 0.6, kind='cat', pose='rest', radius=0.5)
    px, pz = -1.05, -1.5
    g = s.ground(px, pz)
    pole = smooth_path([(px, g - 0.3, pz), (px - 0.06, g + 1.3, pz), (px + 0.02, g + 2.6, pz + 0.05), (px + 0.5, g + 3.0, pz + 0.3)], 3)
    c.tube(pole, 0.05, PALEWOOD, 6)
    end = pole[-1]
    c.tube([tuple(end), (end[0], end[1] - 0.35, end[2])], 0.014, 'rope', 3)
    moon(c, (end[0], end[1] - 0.85, end[2]), 0.5, GLOW, 0.24, roll=0.4)
    s.lamp((end[0], end[1] - 1.1, end[2] + 0.5), 30, MOONGOLD, 0.4)
    c.lathe_at((1.05, s.ground(1.05, 0.9), 0.9), [(0.1, 0.0), (0.11, 0.26), (0.05, 0.3), (0.05, 0.38), (0.0, 0.39)], MINTY, 8)
    duck(c, (-0.95, s.ground(-0.95, 0.95), 0.95), 1.3, 0.8)
    joke(s, 'MOONBATHING.\nSPF ZERO.||BANHO DE LUA.\nFATOR ZERO.', -4.0, -0.7, 2.3, 0.95, 0.3, yaw=math.pi - 0.2)
    s.clear(3.6)
    s.clear(2.2, (-4.0, 0, -0.7))
    s.mown(3.3, 1.7)
    s.done()


CRITTERS = (
    ('capybara', 'sit', 259.0, -85.7, 260.5, -87.9, 0.5),
    ('cat', 'sit', 268.3, -70.3, 262.0, -74.0, 1.4),
    ('cat', 'sit', 247.0, 185.4, 250.6, 181.4, 0.6),
    ('dog', 'sit', 235.0, -92.2, 226.0, -94.4, 0.5),
    ('fox', 'sit', 224.6, 171.0, 229.3, 173.4, 0.6),
    ('hare', 'graze', 225.6, -48.4, 230.0, -52.0, 4.0),
    ('hare', 'graze', 227.7, -50.2, 224.0, -46.0, 4.0),
    ('hare', 'stand', 223.4, -50.6, 228.0, -47.0, 4.0),
    ('crab', 'stand', 235.0, 175.8, 239.0, 172.0, 3.0),
    ('crab', 'stand', 232.6, 172.4, 236.0, 169.0, 3.0),
)


def critters(v):
    for kind, pose, x, z, tx, tz, room in CRITTERS:
        y = DECK if kind == 'dog' else v.terrain.height(x, z)
        v.point('animal', (x, y, z), facing_to(x, z, tx, tz) + math.pi, kind=kind, pose=pose, radius=room)
    for x, z in ((268.4, 189.5), (316.5, -21.0), (257.4, -58.6)):
        v.point('spark', (x, v.terrain.height(x, z) + 1.0, z))
