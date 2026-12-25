import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_cards import *

HERE = ['praia']
TILE = 0.5


def goal(net_m):
    white = coated('goal_white', '#e9e6de', 0.32, 0.0, chips=0.4, rust=0.55, dirt=0.4, low=0.22, bare='#9a9791')
    grey = coated('goal_grey', '#8f918f', 0.42, 0.75, chips=0.3, rust=0.5, dirt=0.4, low=0.2)
    W, H, D, T = 2.5, 2.0, 1.5, 0.60
    z0 = -D / 2
    r = 0.05
    parts = []
    frame = [(-W, 0.0, z0), (-W, 0.6, z0), (-W, 1.3, z0), (-W, H - 0.02, z0)]
    for sx in (-1, 1):
        parts.append(chunk(pipe([(sx * W, y, z0) for y in (0.0, 0.7, 1.4, H + 0.03)], r, white, 16), 0.72))
        parts.append(chunk(pipe([(sx * W, H - 0.02, z0 + 0.03), (sx * W, H - 0.02, z0 + T - 0.10), (sx * W, H - 0.045, z0 + T), (sx * W, H - 0.16, z0 + T + 0.085), (sx * W, 0.16, z0 + D - 0.10), (sx * W, 0.055, z0 + D - 0.035), (sx * W, 0.022, z0 + D - 0.085), (sx * W, 0.022, z0 + 0.04)], 0.021, grey, 8), 1.3))
        parts.append(ball(0.052, (sx * W, H + 0.0, z0), white, seg=14))
    xs = np.linspace(-W, W, 6)
    parts.append(chunk(pipe([(x, H, z0) for x in xs], r, white, 16, caps=False), 1.0))
    parts.append(chunk(pipe([(x, 0.022, z0 + D - 0.075) for x in xs], 0.021, grey, 8, caps=False), 1.0))
    parts.append(chunk(pipe([(x, H - 0.05, z0 + T) for x in xs], 0.014, grey, 8, caps=False), 1.0))
    cord = rope('net_cord', '#dcd9cf', 2, 0.02, 0.006, dirt=0.4)
    rng = np.random.default_rng(2)
    ph = rng.uniform(0, 6, 6)

    def sag(u, v):
        return math.sin(math.pi * u) ** 0.6 * math.sin(math.pi * v) ** 0.8

    def back(u, v):
        x = -W + 2 * W * u
        a, b = np.array([H - 0.05, z0 + T]), np.array([0.03, z0 + D - 0.06])
        y, z = a + (b - a) * v
        k = sag(u, v) * (0.11 + 0.05 * math.sin(u * 9 + ph[0]) + 0.03 * math.sin(v * 7 + ph[1]))
        return (x, y - k * 0.42, z + k * 0.92)

    def roof(u, v):
        x = -W + 2 * W * u
        k = sag(u, v) * (0.055 + 0.02 * math.sin(u * 11 + ph[2]))
        return (x, H + 0.01 - 0.05 * v - k, z0 + 0.03 + (T - 0.03) * v)

    def side(sx):
        def at(u, v):
            z_far = (z0 + T) + ((z0 + D - 0.06) - (z0 + T)) * v
            z = z0 + 0.03 + (z_far - z0 - 0.03) * u
            y = (H - 0.03) * (1 - v) + 0.03 * v - 0.03 * u * (1 - v)
            return (sx * (W + sag(u, v) * 0.05), y, z)
        return at

    cards = net_surface(back, 10, 4, 1, TILE) + net_surface(roof, 10, 1, 1, TILE)
    for sx in (-1, 1):
        cards += net_surface(side(sx), 2, 4, 1, TILE)
    solids = [dict(shape='cylinder', radius=r, height=H, center=[sx * W, H / 2, z0]) for sx in (-1, 1)] + [dict(shape='cylinder', radius=r, height=2 * W, center=[0, H, z0], axis='x'), dict(shape='box', half=[W, 0.04, 0.04], center=[0, 0.03, z0 + D - 0.07])]
    net = [dict(shape='box', half=[W, 1.03, 0.02], center=[0, 1.0, round(z0 + (T + D) / 2 + 0.02, 3)], pitch=0.42), dict(shape='box', half=[0.02, 1.0, 0.5], center=[-W, 1.0, round(z0 + 0.55, 3)]), dict(shape='box', half=[0.02, 1.0, 0.5], center=[W, 1.0, round(z0 + 0.55, 3)])]
    return Item('goal', parts, sharp=45, density=0.8, late=sheet(cards, net_m), sheer=True, **phys(48, 'box', 'metal', dynamic=False, friction=0.4, restitution=0.35, biomes=['praia', 'lucas'], box=(5.1, 2.05, 1.55), solids=solids, net=net, mouth=dict(center=[0, 1.0, z0], width=4.9, height=1.95)))


def volleyball_net(net_m):
    post_m = wood('volley_post', 'rough_wood', 0.8, '#8a6a48', 1.1, worn=0.4, dirt=0.5, rough=0.8, bump=1.4, low=0.25)
    pad = fabric('volley_pad', '#a93a25', 'rough_linen', 0.3, rough=0.75, contrast=0.4, dirt=0.4, low=0.3)
    tape = fabric('volley_tape', '#e8e2d3', 'rough_linen', 0.12, rough=0.85, contrast=0.5, dirt=0.45)
    lace = rope('volley_rope', '#cfc4a6', 3, 0.022, 0.007)
    steel_ = coated('volley_steel', '#8d8a84', 0.4, 0.8, chips=0.2, rust=0.5, dirt=0.4)
    X, H, top, low = 4.72, 2.62, 2.43, 1.43
    droop = lambda u: 0.035 * (1 - (2 * u - 1) ** 2)
    parts = []
    for sx in (-1, 1):
        parts.append(rod((sx * (X + 0.02), -0.05, 0), (sx * X, H, 0), 0.052, post_m, 14, r2=0.045, bevel=0.006))
        parts.append(lathe([(0.053, 0.25), (0.085, 0.255), (0.092, 0.275), (0.090, 1.0), (0.087, 1.72), (0.080, 1.745), (0.050, 1.75)], at=(sx * (X + 0.012), 0, 0), m=pad, seg=16))
        for y in (0.42, 0.98, 1.55):
            parts.append(lathe([(0.090, y - 0.018), (0.0945, y - 0.016), (0.0940, y + 0.016), (0.089, y + 0.018)], at=(sx * (X + 0.012), 0, 0), m=tape, seg=16))
        for y in (top - 0.035, low + 0.03):
            parts.append(pipe([(sx * (X - 0.01), y, 0.0), (sx * 4.60, y - 0.004, 0.0), (sx * 4.51, y - 0.006, 0.0)], 0.007, lace, 6))
            parts.append(pipe([(sx * X + math.cos(a) * 0.053, y + 0.006 * a / 6.28, math.sin(a) * 0.053) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 0.0075, lace, 5, closed=True))
        parts.append(pipe([(sx * (X + 0.03), H - 0.10, 0), (sx * (X + 0.50), 1.27, 0), (sx * (X + 0.97), 0.02, 0)], 0.0065, lace, 6))
        chunk(parts[-1], 1.2)
        parts.append(rod((sx * (X + 0.93), 0.10, 0), (sx * (X + 1.02), -0.14, 0), 0.014, steel_, 8, bevel=0.002))
        parts.append(strip([(sx * 4.50, top, 0), (sx * 4.50, (top + low) / 2, 0), (sx * 4.50, low, 0)], 0.055, tape, 0.006, 1, ups=[(0, 0, -1)] * 3))
        stripes_ = plastic('volley_antenna', stripes('#efe9dc', '#b3261f', 0.10, 0, 0.001), 0.35, scuff=0.2, dirt=0.2)
        parts.append(pipe([(sx * 4.46, low + 0.02, -0.012), (sx * 4.46, 2.4, -0.012), (sx * 4.46, 3.10, -0.012)], 0.0055, stripes_, 6))
    us = np.linspace(0, 1, 13)
    for y, w in ((top, 0.075), (low, 0.052)):
        parts.append(chunk(strip([(-4.5 + 9.0 * u, y - 0.03 - droop(u), 0) for u in us], w, tape, 0.007, 2, ups=[(0, 0, -1)] * len(us)), 1.5))
    rng = np.random.default_rng(6)
    ph = rng.uniform(0, 6, 4)

    def field(u, v):
        x = -4.48 + 8.96 * u
        y = top - 0.05 - droop(u) - (top - low - 0.05) * v
        return (x, y, 0.028 * math.sin(u * 13 + ph[0]) * math.sin(math.pi * v) + 0.015 * math.sin(u * 31 + v * 4 + ph[1]))

    cards = net_surface(field, 18, 2, 1, TILE)
    solids = [dict(shape='cylinder', radius=0.09, height=2.6, center=[sx * X, 1.3, 0]) for sx in (-1, 1)]
    net = [dict(shape='box', half=[4.5, 0.5, 0.03], center=[0, 1.93, 0])]
    return Item('volleyball_net', parts, sharp=45, density=0.75, late=sheet(cards, net_m), sheer=True, **phys(60, 'box', 'wood', dynamic=False, friction=0.5, restitution=0.2, biomes=['praia'], box=(9.6, 2.62, 0.2), solids=solids, net=net))


def paddle():
    ash = wood('paddle_wood', 'oak_veneer_01', 0.8, '#b98952', 1.05, vary=0.1, worn=0.5, dirt=0.35, rough=0.35)
    tip = painted('paddle_tip', '#b23a24', 'oak_veneer_01', 0.8, rough=0.35, chips=0.55, dirt=0.35)
    shaft = [(0, 0.44, 0), (0, 0.62, 0), (0, 0.95, 0), (0, 1.38, 0), (0, 1.415, 0)]
    parts = [pipe(shaft, 0.0145, ash, 12, radii=[0.0125, 0.0150, 0.0150, 0.0140, 0.0135])]
    grip = pipe([(-0.058, 1.424, 0), (-0.050, 1.426, 0), (-0.022, 1.430, 0), (0.022, 1.430, 0), (0.050, 1.426, 0), (0.058, 1.424, 0)], 0.017, ash, 10, radii=[0.009, 0.0165, 0.0185, 0.0185, 0.0165, 0.009])
    parts.append(grip)
    ys = np.array([0.0, 0.006, 0.025, 0.07, 0.13, 0.22, 0.32, 0.41, 0.47, 0.53, 0.60])
    ws = np.array([0.030, 0.052, 0.072, 0.086, 0.090, 0.087, 0.078, 0.058, 0.034, 0.018, 0.0135])
    ths = np.array([0.003, 0.0042, 0.0048, 0.0056, 0.0064, 0.0075, 0.0090, 0.0105, 0.0120, 0.0130, 0.0130])
    prof = [(1.0, 0.0), (0.92, 0.62), (0.45, 0.92), (0.0, 1.0), (-0.45, 0.92), (-0.92, 0.62), (-1.0, 0.0), (-0.92, -0.62), (-0.45, -0.92), (0.0, -1.0), (0.45, -0.92), (0.92, -0.62)]
    for m, a, b in ((tip, 0, 5), (ash, 4, 11)):
        pts = [[(x * ws[i], ys[i], z * ths[i]) for x, z in prof] for i in range(a, b)]
        o = grid(pts, m, closed_v=True, angle=60, uvs=[[(ys[i], (j if j <= 6 else 12 - j) * 0.028 + (0.5 if j >= 6 else 0)) for j in range(12)] for i in range(a, b)])
        parts.append(outward(o))
    cap = grid([[(x * ws[0] * s, 0.0, z * ths[0] * s) for x, z in prof] for s in (1.0, 0.02)], tip, closed_v=True)
    parts.append(outward(cap))
    parts.append(lathe([(0.0, 0.0), (0.0145, 0.0), (0.0162, 0.004), (0.0162, 0.030), (0.0145, 0.034)], at=(0, 1.0, 0), m=tip, seg=12))
    return Item('paddle', parts, sharp=50, density=1.6, **phys(1.1, 'box', 'wood', friction=0.5, restitution=0.2, biomes=['praia', 'serra'], box=(0.18, 1.44, 0.04)))


def sport():
    net_m = plastic('net_nylon', '#e6e3d8', 0.6, scuff=0.0, dirt=0.35)
    return [net_tile(1, TILE, 4, net_m), goal(net_m), volleyball_net(net_m), paddle()]


run({'praia_sport': (sport, dict(size=1024, over=2, samples=12))})
