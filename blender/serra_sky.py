from serra_trees import *

R = 8.0
YC = 10.0


def hull(y):
    low = YC - 0.574 * R
    if y >= low:
        k = min(1.0, max(-1.0, (y - YC) / R))
        return R * math.sqrt(max(0.0, 1 - k * k)) * (1 - 0.02 * max(0, k))
    r = 0.819 * R - (low - y) * 0.7
    if y < 0.6:
        r = 0.819 * R - (low - 0.6) * 0.7 - (0.6 - y) * 0.45
    return r


def skin(a, y, out=0.0):
    r = hull(y)
    slope = (hull(min(y + 0.05, YC + R - 0.001)) - hull(y - 0.05)) / 0.1
    n = unit((1, -slope, 0))
    q = r + n[0] * out
    return np.array([math.sin(a) * q, y + n[1] * out, math.cos(a) * q])


def envelope(c, pick, gores=16):
    ys = [-1.4, 0.2, 1.9, 3.6, 5.4, 7.2, 9.0, 10.8, 12.6, 14.2, 15.6, 16.8, 17.6, 17.98]
    for g in range(gores):
        a0, a1 = TAU * g / gores, TAU * (g + 1) / gores
        mid = (a0 + a1) / 2
        for k, (y0, y1) in enumerate(zip(ys[:-1], ys[1:])):
            puff = lambda y: 0.05 * hull(y) * TAU / gores
            grid = [[skin(a0, y), skin(mid, y, puff(y)), skin(a1, y)] for y in (y0, y1)]
            uv = [[(j * hull(y) * TAU / gores / 2, y) for j in range(3)] for y in (y0, y1)]
            c.sheet(grid, pick(g, k), uv=uv)
    c.lathe([(1.0, 17.9), (0.9, 18.08), (0.0, 18.16)], pick(0, 3), 12)
    for g in range(0, gores, 2):
        a = TAU * g / gores
        c.tube([skin(a, y, 0.05) for y in ys[::2]], 0.045, ROPE, 3)


BRACE = [(0.30, 0.5), (0.17, 0.485), (0.11, 0.40), (0.11, 0.17), (0.07, 0.06), (-0.04, 0.0), (0.07, -0.06), (0.11, -0.17), (0.11, -0.40), (0.17, -0.485), (0.30, -0.5)]


def emblem_patch(c, turn, size=6.6, y0=9.4, m='cloth_white'):
    def place(x, y):
        h = y0 + y
        return skin(turn + x / hull(y0), h, 0.2)
    w = 0.088 * size
    for s in (-1, 1):
        path = [(-(0.44 - x) * size * 0.98, y * size) for x, y in BRACE]
        path = [(-x if s > 0 else x, y) for x, y in path]
        pts = resample([(x, y, 0) for x, y in path], size * 0.05)
        left, right = [], []
        for i, p in enumerate(pts):
            d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            n = np.array([-d[1], d[0], 0])
            left.append(place(*(p + n * w / 2)[:2]))
            right.append(place(*(p - n * w / 2)[:2]))
        c.sheet([left, right], m, scale=1.0, flip=True)
    ring = [place(math.cos(-TAU * i / 14) * size * 0.075, math.sin(-TAU * i / 14) * size * 0.075) for i in range(14)]
    c.raw(ring, [tuple(range(13, -1, -1))], m)


def car_basket(c):
    y = -5.6
    w, d, h = 1.0, 0.85, 1.25
    c.rings([[(x * w * k, y + q, z * d * k) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for q, k in ((0, 0.9), (0.4, 0.98), (h, 1.0))], 'thatch', caps=(True, False), faces_per_side=[[0], [1], [2], [3]])
    c.rings([[(x * w * 0.9, y + q, z * d * 0.9) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for q in (h, 0.1)][::-1], 'thatch', caps=(False, False), faces_per_side=[[0], [1], [2], [3]], dark=0.4)
    c.beam((-w, y + 0.1, 0), (w, y + 0.1, 0), d * 1.7, 0.08, 'planks_deck', 0.0)
    for q in (0.42, h):
        for x0, z0, x1, z1 in ((-w, d, w, d), (w, d, w, -d), (w, -d, -w, -d), (-w, -d, -w, d)):
            c.beam((x0, y + q, z0), (x1, y + q, z1), 0.15 if q == h else 0.08, 0.13 if q == h else 0.08, 'bark', 0.02 if q == h else 0.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = np.array((sx * w * 0.95, y + h, sz * d * 0.95))
            c.beam(p, (sx * 0.62, y + h + 1.75, sz * 0.55), 0.08, 0.08, TIMBER, 0.0, up=(0, 0, 1))
            for k in (-0.35, 0.35):
                a = math.atan2(sx, sz) + k
                c.tube([p, skin(a, -1.4)], 0.028, ROPE, 3)
        sack(c, (sx * (w + 0.2), y + 0.3, 0), 0.26, 0.62, 'canvas', seed=int(sx * 3 + 9))
    c.beam((-0.62, y + h + 1.75, 0), (0.62, y + h + 1.75, 0), 1.1, 0.07, IRON, 0.0)
    c.lathe([(0.2, y + h + 1.75), (0.26, y + h + 2.0), (0.2, y + h + 2.2), (0.0, y + h + 2.2)], IRON, 8)
    c.lathe([(0.12, y + h + 2.2), (0.2, y + h + 2.55), (0.1, y + h + 3.05), (0.0, y + h + 3.4)], 'bulb_warm', 7)


PATTERNS = {
    'aurora': lambda g, k: 'cloth_red' if (k + (g % 4 if g % 4 < 3 else 1)) % 5 < 2 else 'planks_yellow' if (k + (g % 4 if g % 4 < 3 else 1)) % 5 < 3 else 'canvas',
    'retalhos': lambda g, k: ('planks_yellow', 'cloth_blue', 'cloth_red', 'canvas')[(g * 7 + k * 5 + (g * k) % 3) % 4],
    'faixas': lambda g, k: 'canvas' if k in (4, 5, 8) else 'cloth_blue' if (g + k) % 2 and 5 < k < 8 else 'cloth_red' if g % 2 else 'planks_yellow',
    'gomos': lambda g, k: 'planks_yellow' if k in (3, 9) else ('roof_shingles', 'canvas')[g // 2 % 2],
    'preto': lambda g, k: 'cloth_black' if k not in (2, 10) else 'cloth_white',
}
FLEET = (
    ('preto', (-352.0, 76.0, -24.0), 11, 2.5, 0.7, 0.1),
    ('aurora', (-306.0, 70.0, -76.0), 16, 3.0, 0.9, 0.35),
    ('retalhos', (-378.0, 92.0, 34.0), 13, 3.0, 0.8, 0.55),
    ('gomos', (-292.0, 82.0, 74.0), 17, 3.5, 0.9, 0.75),
    ('faixas', (-262.0, 98.0, -8.0), 15, 3.0, 1.0, 0.9),
)


def sky_fleet(b):
    p = Clay('balao cesto', 220)
    car_basket(p)
    b.proto('balao_cesto', p, reach=900, shadow=False)
    s = Clay('balao sombra', 219)
    s.lathe([(0.0, 2.6), (4.4, 4.2), (6.9, 7.4), (7.5, 10.2), (6.2, 14.0), (3.0, 16.6), (0.0, 17.3)], 'cloth_black', 12)
    b.proto('balao_sombra', s, reach=900)
    for i, (name, at, radius, height, speed, phase) in enumerate(FLEET):
        c = Clay(f'balao {name}', 221 + i)
        pick = PATTERNS[name]
        envelope(c, pick)
        if name == 'preto':
            for turn in (math.pi / 2, -math.pi / 2):
                emblem_patch(c, turn)
        b.proto(f'balao_{name}', c, reach=900, shadow=False, limit=4)
        b.mover(f'balao {name}', [f'balao_{name}', 'balao_cesto', 'balao_sombra'], 'drift', at=at, yaw=0.0, radius=radius, height=height, speed=speed, phase=phase)


def sample(b):
    protos(b)
    sky_fleet(b)
    for m, q in zip(b.data['movers'], range(9)):
        if m['kind'] == 'drift':
            m['at'] = ((q % 9 - 3) * 19.0, 9.0, 0.0)
    return [('a', (0, 9, -78), (0, 13, 0), 28), ('b', (-26, 5, -24), (-19, 7, 0), 24)]
