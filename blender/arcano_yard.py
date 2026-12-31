from mathutils.geometry import delaunay_2d_cdt

import arcano_fire
import arcano_ice
import arcano_volt
from arcano_parts import *

HEART = np.array((180.0, 16.25, -13.4))
RADIUS = 3.2
RIM = 11.7
GLYPHS = {
    '<': (((0.28, 0.42), (-0.22, 0)), ((-0.22, 0), (0.28, -0.42))),
    '>': (((-0.28, 0.42), (0.22, 0)), ((0.22, 0), (-0.28, -0.42))),
    '/': (((0.24, 0.48), (-0.24, -0.48)),),
    '=': (((-0.3, 0.16), (0.3, 0.16)), ((-0.3, -0.16), (0.3, -0.16))),
    '+': (((-0.32, 0), (0.32, 0)), ((0, -0.32), (0, 0.32))),
    '{': (((0.24, 0.46), (0.02, 0.4)), ((0.02, 0.4), (0.0, 0.08)), ((0.0, 0.08), (-0.2, 0)), ((-0.2, 0), (0.0, -0.08)), ((0.0, -0.08), (0.02, -0.4)), ((0.02, -0.4), (0.24, -0.46))),
    '}': (((-0.24, 0.46), (-0.02, 0.4)), ((-0.02, 0.4), (0.0, 0.08)), ((0.0, 0.08), (0.2, 0)), ((0.2, 0), (0.0, -0.08)), ((0.0, -0.08), (-0.02, -0.4)), ((-0.02, -0.4), (-0.24, -0.46))),
    ';': (((-0.02, 0.26), (0.02, 0.18)), ((0.04, -0.14), (-0.12, -0.44))),
}


def stroke(a, b, w=0.1):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = unit(b - a)
    n = np.array((-d[1], d[0])) * w / 2
    a, b = a - d * w * 0.4, b + d * w * 0.4
    return np.array([a - n, b - n, b + n, a + n])


def ring(centre, r, n):
    a = np.linspace(0, TAU, n, endpoint=False)
    return np.stack([centre[0] + np.cos(a) * r, centre[1] + np.sin(a) * r], 1)


def within(loop, p):
    a, b = loop, np.roll(loop, -1, 0)
    x, z = p[:, 0][:, None], p[:, 1][:, None]
    cross = (a[:, 1] > z) != (b[:, 1] > z)
    with np.errstate(divide='ignore', invalid='ignore'):
        at = (b[:, 0] - a[:, 0]) * (z - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
    return ((x < at) & cross).sum(1) % 2 == 1


def mosaic(heap, layers, height, inner=(), lift=0.03, glow=None):
    points, edges = [], []
    for loop, _ in layers:
        first = len(points)
        points += [tuple(q) for q in loop]
        edges += [(first + k, first + (k + 1) % len(loop)) for k in range(len(loop))]
    points += [tuple(q) for q in inner]
    verts, _, faces, *_ = delaunay_2d_cdt([Vector(q) for q in points], edges, [], 0, 1e-4)
    p = np.array([tuple(q) for q in verts])
    tris = np.array([f for f in faces if len(f) == 3])
    mid = p[tris].mean(1)
    pick = np.full(len(tris), -1)
    for k, (loop, m) in enumerate(layers):
        pick[within(np.asarray(loop), mid)] = k
    cross = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
    tris[cross > 0] = tris[cross > 0][:, ::-1]
    solid = np.abs(cross) > 1e-6
    q = np.stack([p[:, 0], height(p[:, 0], p[:, 1]) + lift, p[:, 1]], 1)
    for m in dict.fromkeys(m for _, m in layers if m):
        own = solid & np.isin(pick, [k for k, (_, n) in enumerate(layers) if n == m])
        if own.any():
            piece = Piece(q, tris[own], np.tile(UP, (len(q), 1)))
            heap.put(piece, m, q[:, (0, 2)], glow=glow and glow(q))


def emblem(kind, centre, r):
    if kind == 'volt':
        flat = [np.array(((0.15, 1.0), (-0.62, -0.12), (-0.06, -0.12), (-0.22, -1.0), (0.62, 0.22), (0.08, 0.22), (0.5, 1.0)))]
    elif kind == 'fire':
        flat = [np.array(((0.0, 1.05), (-0.18, 0.55), (-0.5, 0.2), (-0.62, -0.3), (-0.42, -0.8), (0.0, -1.0), (0.42, -0.8), (0.62, -0.3), (0.45, 0.12), (0.3, -0.08), (0.24, 0.45)))]
    else:
        flat = []
        for k in range(6):
            a = TAU * k / 6
            d, n = np.array((math.cos(a), math.sin(a))), np.array((-math.sin(a), math.cos(a)))
            flat.append(stroke(d * 0.1, d, 0.13))
            for s in (-1, 1):
                flat.append(stroke(d * 0.5, d * 0.78 + n * s * 0.27, 0.1))
    return [np.stack([centre[0] + q[:, 0] * r, centre[1] - q[:, 1] * r], 1) for q in flat]


def yard(b):
    ground = lambda x, z: np.where(np.hypot(x - 180, z + 14) < 11.6, np.maximum(b.ground_at(x, z), 16.25), b.ground_at(x, z))
    heart_ = HEART[[0, 2]]
    a = np.linspace(math.radians(118), math.radians(422), 54)
    disc = np.stack([180 + np.cos(a) * RIM, -13.6 + np.sin(a) * RIM], 1)
    apron = np.array(((186.8, -2.6), (188.8, -1.2), (184.4, -1.05), (180.0, -1.0), (175.6, -1.05), (171.2, -1.2), (173.2, -2.6)))
    edge = np.vstack([disc, apron])
    hub = np.array((180.0, -12.6))
    inside = hub + (edge - hub) * (1 - 0.62 / np.linalg.norm(edge - hub, axis=1))[:, None]
    layers = [(edge, 'concrete_floor'), (inside, 'cobble')]
    circles = [('volt', arcano_volt.CIRCLE, 'glow_volt'), ('fire', arcano_fire.CIRCLE, 'glow_fire'), ('ice', arcano_ice.CIRCLE, 'glow_ice')]
    for kind, at, glow in circles:
        at = np.asarray(at)[[0, 2]]
        way = unit(at - heart_)
        side = np.array((-way[1], way[0]))
        for s in (-1, 1):
            layers.append((stroke(heart_ + way * 2.7 + side * s * 0.34, at - way * (RADIUS + 0.42) + side * s * 0.34, 0.12), 'concrete_floor'))
        for k, t in enumerate(np.linspace(3.1, np.linalg.norm(at - heart_) - RADIUS - 0.7, 4)):
            c = heart_ + way * t
            layers.append((np.array([c - way * 0.26, c + side * 0.16, c + way * 0.26, c - side * 0.16]), 'metal_gold'))
    layers += [(ring(heart_, 2.55, 36), 'concrete_floor'), (ring(heart_, 2.3, 36), 'granite_black'), (ring(heart_, 1.95, 32), 'concrete_floor')]
    for k in range(12):
        q = TAU * k / 12
        c = heart_ + np.array((math.cos(q), math.sin(q))) * 2.12
        layers.append((ring(c, 0.09, 6), ('glow_volt', 'glow_fire', 'glow_ice')[k % 3]))
    for kind, at, glow in circles:
        at = np.asarray(at)[[0, 2]]
        layers += [(ring(at, RADIUS + 0.28, 44), 'concrete_floor'), (ring(at, RADIUS, 44), glow), (ring(at, RADIUS - 0.13, 44), 'granite_black'), (ring(at, 2.2, 36), glow), (ring(at, 2.09, 36), 'granite_rough')]
        tower = {'volt': arcano_volt.AT, 'fire': arcano_fire.AT, 'ice': arcano_ice.AT}[kind][[0, 2]]
        look = math.atan2(*(tower - at)[::-1])
        for k in range(12):
            q = look + TAU * (k + 0.5) / 12
            out, along = np.array((math.cos(q), math.sin(q))), np.array((-math.sin(q), math.cos(q)))
            c = at + out * 2.63
            for u, v in GLYPHS['{</=>+;}</=>'[k]]:
                layers.append((stroke(c + along * u[0] * 0.66 + out * u[1] * 0.66, c + along * v[0] * 0.66 + out * v[1] * 0.66, 0.08), glow))
        layers += [(q, glow) for q in emblem(kind, at, 1.35)]
        b.point('circle', rounded((at[0], float(ground(at[0], at[1])) + 0.04, at[1])), yaw_of(*(tower - at)), kind=kind, radius=RADIUS)
    dice = np.random.default_rng(5)
    grid = np.stack(np.meshgrid(np.arange(168.4, 192, 1.35), np.arange(-25, -1.4, 1.35)), -1).reshape(-1, 2) + dice.uniform(-0.3, 0.3, (int(np.ceil((192 - 168.4) / 1.35)) * int(np.ceil((25 - 1.4) / 1.35)), 2))
    keep = within(inside, grid) & (np.linalg.norm(grid - heart_, axis=1) > 2.9)
    for _, at, _ in circles:
        keep &= np.linalg.norm(grid - np.asarray(at)[[0, 2]], axis=1) > RADIUS + 0.6
    floor = Heap('patio')
    mosaic(floor, layers, ground, grid[keep])
    b.shed(floor, floor=True, shadow=False)

    trim = Clay('patio_detalhes', 23)
    x, y, z = HEART
    trim.lathe([(1.86, -0.2), (1.8, 0.16), (1.62, 0.26), (1.56, 0.56), (1.7, 0.68), (1.68, 0.8), (1.58, 0.84), (0.02, 0.84)], 'stone_blocks', 20, HEART)
    trim.lathe([(1.58, 0.3), (1.68, 0.34), (1.66, 0.46), (1.57, 0.48)], 'metal_gold', 20, HEART)
    trim.lathe([(1.0, 0.8), (0.96, 0.92), (0.7, 0.96), (0.02, 0.96)], 'metal_gold', 16, HEART)
    for k, m in enumerate(('glow_volt', 'glow_fire', 'glow_ice') * 3):
        q = TAU * k / 9
        trim.lathe([(0.0, -0.13), (0.13, 0.0), (0.0, 0.13)], m, 6, HEART + (math.cos(q) * 1.68, 0.4, math.sin(q) * 1.68))
    b.collider('cylinder', (x, y + 0.42, z), radius=1.68, height=0.84)
    b.point('wand', HEART + UP * 0.94, math.pi, spell='storm')

    posts = (((168.6, -7.4), 'glow_volt', '#ffe070', 0.35), ((174.4, -24.4), 'glow_fire', '#ff9a50', -0.3), ((186.1, -23.8), 'glow_fire', '#ff9a50', 0.25), ((191.2, -7.6), 'glow_ice', '#a0e8ff', -0.35))
    for (px, pz), m, tone, lean in posts:
        base = np.array((px, float(b.ground(px, pz)), pz))
        path = [base - UP * 0.3, base + (0.1 * lean, 1.5, 0), base + (lean * 0.9, 3.1, 0.15), base + (lean * 0.4, 4.4, 0.05), base + (-lean * 0.9, 5.0, 0)]
        trim.tube(flow(path, 0.6), lambda t: 0.2 - 0.1 * t, 'bark', 7)
        tip = np.asarray(path[-1])
        trim.lathe([(0.5, -0.1), (0.34, 0.0), (0.2, 0.05)], 'metal_rust', 8, base)
        trim.tube([tip, tip - UP * 0.35], 0.03, 'metal_black', 4)
        trim.lathe([(0.02, 0.16), (0.2, 0.08), (0.42, -0.12), (0.4, -0.2)][::-1], 'metal_rust', 9, tip - UP * 0.42)
        trim.lathe([(0.02, -0.92), (0.24, -0.82), (0.36, -0.54), (0.32, -0.3), (0.2, -0.16)], m, 9, tip - UP * 0.42)
        b.collider('cylinder', rounded(base + UP * 1.4), radius=0.24, height=3.0)
        b.lamp(tip - UP * 1.2 + (0, 0, 0.7), tone, 55, 0.35)
    b.shed(trim)

    piles, dice = ('livros_0', 'livros_1', 'livros_2'), random.Random(31)
    seats = []
    for module, turns, r, y0, count, wide in ((arcano_volt, (112, 64.5), 5.75, 16.14, 6, 0.5), (arcano_fire, (140, 109.5), 8.0, 16.1, 6, 0.52), (arcano_ice, (44, 93), 5.2, 16.34, 6, 0.48)):
        centre = module.AT
        for k in range(count):
            q = math.radians(turns[0] + (turns[1] - turns[0]) * k / (count - 1))
            top = y0 + (module.AT[1] + 2.25 - y0) * (k + 1) / count
            seats.append((np.array((centre[0] + math.cos(q) * (r + wide), top, centre[2] + math.sin(q) * (r + wide))), 0.42 if k % 2 else 0.55))
    for p, size in seats:
        pile = dice.choice(piles), rounded(p), dice.uniform(0, TAU), size * dice.uniform(0.9, 1.15)
        if float(b.ground(p[0], p[2])) < p[1] + 0.12:
            b.place(*pile)
    for px, pz, size in ((176.4, -24.9, 1.5), (175.2, -25.5, 1.1), (184.6, -25.2, 1.4), (166.9, -11.0, 1.2), (192.9, -12.0, 1.2), (170.4, -5.1, 1.35), (189.5, -5.3, 1.1)):
        b.place(dice.choice(piles[:2]), rounded((px, float(b.ground(px, pz)) - 0.02, pz)), dice.uniform(0, TAU), size)

    brew = Clay('caldeirao', 3)
    brew.lathe([(0.3, 0.32), (0.75, 0.42), (1.0, 0.8), (1.02, 1.15), (0.86, 1.42), (0.94, 1.54), (0.98, 1.66), (0.86, 1.7), (0.78, 1.5)], 'metal_black', 14)
    brew.lathe([(0.8, 1.5), (0.4, 1.56), (0.02, 1.58)], 'glow_mint', 12)
    for k in range(3):
        q = TAU * k / 3
        brew.tube([(math.cos(q) * 0.5, 0.5, math.sin(q) * 0.5), (math.cos(q) * 0.82, 0.24, math.sin(q) * 0.82), (math.cos(q) * 0.86, 0.0, math.sin(q) * 0.86)], 0.1, 'metal_black', 6)
        brew.log((math.cos(q + 0.5) * 0.75, 0.12, math.sin(q + 0.5) * 0.75), (math.cos(q + 0.5) * -0.35, 0.16, math.sin(q + 0.5) * -0.35), 0.1, 0.09, 'bark', 6)
    brew.tube([(0.25, 1.5, 0.1), (0.75, 2.1, 0.35), (0.95, 2.6, 0.5)], 0.05, 'wood_plain', 5)
    for k, (dx, dz, r) in enumerate(((0.3, -0.3, 0.16), (-0.35, 0.1, 0.2), (0.02, 0.4, 0.13), (-0.1, -0.45, 0.1))):
        brew.lathe([(r, 0.0), (r * 0.8, r * 0.7), (0.0, r)], 'glow_mint', 7, (dx, 1.55, dz))
    b.model('caldeirao', brew, reach=170)
    spot = (172.3, float(b.ground(172.3, -22.4)), -22.4)
    b.place('caldeirao', rounded(spot), 0.6, 1.1)
    b.collider('cylinder', rounded(np.array(spot) + UP * 0.9), radius=1.15, height=1.8)
    b.lamp(np.array(spot) + UP * 2.6, '#7dffd0', 40, 0.4)
    b.point('smoke', np.array(spot) + UP * 2.0, 0.0, size=0.5)
    b.point('sound', np.array(spot) + UP * 1.6, 0.0, kind='cauldron')

    b.point('spark', rounded((175.4, float(ground(175.4, -18.9)), -18.9)), 0.0)
    b.data['mown'].append([180, -13, 13.5, 13, 0])
    b.data['clear'] += [[180, -14, 13.5], [161.5, -19.5, 9], [180, -35, 11], [195.4, -21.3, 7.5], [166.4, -4.5, 6], [192.7, -4.8, 6], [180, -2, 11], [172, -28, 7], [188.5, -28, 7], [198.5, -9, 3]]
