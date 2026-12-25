import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['natal']


def ringed(profile, m, seg=24, at=(0, 0, 0), **kw):
    o = lathe(profile, at=(0, 0, 0), m=m, seg=seg, **kw)
    mids = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1]) for a, b in zip(profile, profile[1:])]
    score = 0.0
    for f in o.data.polygons:
        c = f.center
        r = math.hypot(c.x, c.y)
        _, _, dr, dy = min(mids, key=lambda k: abs(k[0] - r) + abs(k[1] - c.z))
        out = (f.normal.x * c.x + f.normal.y * c.y) / max(r, 1e-6)
        score += f.area * (out * dy - f.normal.z * dr)
    if score < 0:
        flip(o)
    return place(o, at)


def sled():
    ash = wood('sled_ash', 'oak_veneer_01', 0.9, '#b98a55', 1.0, 1.0, vary=0.2, worn=0.6, dirt=0.55, rough=0.42)
    red = painted('sled_red', '#7c1016', 'oak_veneer_01', 0.8, rough=0.36, chips=0.55, dirt=0.4)
    iron = coated('sled_iron', '#2a2a2c', 0.45, 0.8, chips=0.4, rust=0.55, dirt=0.4)
    cord = rope('sled_rope', '#c8b48c', 3, 0.016, 0.0055)
    parts = []
    side = 0.185
    runner = [(0, 0.022, 0.56), (0, 0.020, 0.30), (0, 0.020, 0.0), (0, 0.021, -0.30), (0, 0.032, -0.44), (0, 0.075, -0.555), (0, 0.150, -0.615), (0, 0.235, -0.620), (0, 0.290, -0.580)]
    for sx in (-1, 1):
        path = catmull([(sx * side, y, z) for _, y, z in runner], 3)
        parts.append(bar(path, 0.026, 0.032, red, 0.004))
        shoe = [(x, y - 0.0185, z) if z > -0.40 else (x, y - 0.0185 * max(0.0, 1 - (-0.40 - z) / 0.22) , z - 0.0185 * min(1.0, (-0.40 - z) / 0.16)) for x, y, z in path[:20]]
        parts.append(bar(shoe, 0.022, 0.004, iron, 0.0))
        for z in (0.36, -0.02, -0.34):
            parts.append(beam((sx * side, 0.030, z), (sx * (side - 0.012), 0.205, z), 0.030, 0.020, red, bevel=0.003))
            parts.append(screw((sx * (side + 0.0125), 0.052, z), iron, 0.0065, 'x' if sx < 0 else '-x', 0.004))
    for z in (0.36, -0.02, -0.34):
        arch = catmull([(-0.205, 0.202, z), (-0.10, 0.216, z), (0.10, 0.216, z), (0.205, 0.202, z)], 3)
        parts.append(bar(arch, 0.034, 0.022, red, 0.004))
    for i, x in enumerate((-0.160, -0.080, 0.0, 0.080, 0.160)):
        front = -0.52 - (0.05 if abs(x) < 0.09 else 0.0) - (0.02 if x == 0 else 0)
        o = plank((0.066, 0.013, 0.50 - front), (x, 0.227, (0.50 + front) / 2), ash, bevel=0.004, segments=2)
        parts.append(o)
        for z in (0.36, -0.02, -0.34):
            parts.append(screw((x, 0.2395, z), iron, 0.0055, 'y', 0.0025))
    parts.append(rod((-0.215, 0.290, -0.580), (0.215, 0.290, -0.580), 0.0125, ash, 12, bevel=0.002))
    line = catmull([(-0.150, 0.290, -0.594), (-0.165, 0.180, -0.70), (-0.13, 0.035, -0.86), (-0.02, 0.008, -0.99), (0.10, 0.012, -0.93), (0.16, 0.060, -0.80), (0.165, 0.20, -0.68), (0.150, 0.290, -0.594)], 4)
    parts.append(pipe(line, 0.0055, cord, 6))
    for sx in (-1, 1):
        parts.append(pipe([(sx * 0.150 + 0.018 * math.cos(a) * 0.35, 0.290 + 0.0175 * math.sin(a), -0.580 + 0.0175 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], 0.0055, cord, 5, closed=True))
    return Item('sled', parts, sharp=38, density=1.0, limit=2700, **phys(7.5, 'box', 'wood', friction=0.18, restitution=0.1, biomes=HERE, box=(0.42, 0.24, 1.14)))


def candy_cane():
    red, white = '#9c0e16', '#f1ece2'

    def swirl(g):
        u, v, _ = g.xyz(g.uv(1.0))
        ph = g.math('FRACT', v / (2 * math.pi * 0.065) + u / 0.34 + 40)
        band = lambda a, b: ph.step(a - 0.012, a + 0.012) * ph.step(b + 0.012, b - 0.012)
        k = (band(0.10, 0.44) + band(0.60, 0.665) + band(0.79, 0.855)).clamp()
        return g.mix(white, g.shade(red, g.noise(14, 4, 0.6, seed=3.0).line(0.2, 0.8, 0.85, 1.15)), k)

    sugar = plastic('candy_sugar', swirl, 0.17, scuff=0.35, dirt=0.35, grain=0.10, fade=0.04, low=0.10)
    r = 0.225
    path = [(0, 0.0, 0), (0, 0.012, 0), (0, 0.035, 0), (0, 0.32, 0), (0, 0.66, 0), (0, 1.0, 0), (0, 1.31 - 0.0, 0)]
    for a in np.linspace(16, 196, 11):
        path.append((r - r * math.cos(math.radians(a)), 1.31 + r * math.sin(math.radians(a)), 0))
    a, b = np.array(path[-2]), np.array(path[-1])
    d = (b - a) / np.linalg.norm(b - a)
    path += [tuple(b + d * 0.022), tuple(b + d * 0.034)]
    path = [(x - 0.10, y, z) for x, y, z in path]
    radii = [0.046, 0.060, 0.065] + [0.065] * (len(path) - 6) + [0.065, 0.058, 0.040]
    return Item('candy_cane', pipe(path, 0.065, sugar, 14, radii=radii), sharp=70, **phys(9, 'hull', 'glass', friction=0.45, restitution=0.2, biomes=HERE))


def cocoa_mug():
    speck = lambda g: g.mix('#86121a', '#eee5d6', g.cells(48, None, 'F1').step(0.17, 0.11) * g.split(g.cells(48, None, 'F1', 'Color'))[0].step(0.45, 0.5))
    enamel = coated('mug_enamel', speck, 0.16, 0.0, chips=0.42, rust=0.45, dirt=0.3, grain=0.05, bare='#26282c', low=0.05)
    inner = coated('mug_inner', '#ece6da', 0.18, 0.0, chips=0.2, rust=0.4, dirt=0.3, grain=0.05, bare='#26282c')
    rim = coated('mug_rim', '#17181b', 0.24, 0.0, chips=0.5, rust=0.4, dirt=0.2, grain=0.06, bare='#75777b')
    g = Graph('cocoa')
    sw = g.noise(4.2, 5, 0.55, seed=2.0, distort=1.6)
    foam = (g.noise(9, 5, 0.6, seed=4.0, distort=1.0).step(0.50, 0.68) + g.cells(60, None, 'F1').step(0.09, 0.05) * 0.7).clamp()
    cocoa = g.finish(g.mix(g.mix('#2c1409', '#54290f', sw.step(0.35, 0.7)), '#9a6a43', foam * 0.75), g.lerp(0.12, 0.5, foam), 0.0, g.bump(foam + sw * 0.4, 0.006, 0.7))
    marsh = fabric('marshmallow', lambda g: g.mix('#f4ede2', '#e8c9ae', g.noise(12, 4, 0.6, seed=5.0).step(0.60, 0.80) * 0.55), 'crepe_satin', 0.4, rough=0.75, contrast=0.15, bump=0.2, dirt=0.35)
    R, H = 0.36, 0.70
    outer = ringed([(0.0, 0.006), (R - 0.045, 0.006), (R - 0.040, 0.0), (R - 0.020, 0.0), (R - 0.006, 0.010), (R, 0.030), (R, H * 0.5), (R, H - 0.020), (R + 0.004, H - 0.012)], enamel, 36)
    lip = ringed([(R + 0.003, H - 0.013), (R + 0.012, H - 0.010), (R + 0.0145, H), (R + 0.009, H + 0.010), (R - 0.002, H + 0.011), (R - 0.010, H + 0.004), (R - 0.0105, H - 0.012)], rim, 36)
    well = ringed([(R - 0.0095, H - 0.010), (R - 0.0100, H - 0.115)], inner, 36)
    top = ringed([(R - 0.009, H - 0.108), (R - 0.03, H - 0.112), (R * 0.5, H - 0.110), (0.0, H - 0.111)], cocoa, 36)
    handle = catmull([(R - 0.010, H - 0.13, 0), (R + 0.075, H - 0.115, 0), (R + 0.165, H - 0.175, 0), (R + 0.195, H - 0.32, 0), (R + 0.145, H - 0.465, 0), (R + 0.055, H - 0.535, 0), (R - 0.010, H - 0.565, 0)], 3)
    parts = [outer, lip, well, top, strip(handle, 0.085, rim, 0.017, 4, cup=0.012, ups=np.array([(0.0, 0.0, 0.0)] * len(handle)) + np.cross(np.gradient(np.array(handle), axis=0), np.array([0, 0, 1.0])) / np.linalg.norm(np.gradient(np.array(handle), axis=0), axis=1)[:, None])]
    rng = random.Random(6)
    for i, (x, z, s) in enumerate(((-0.13, -0.10, 1.0), (0.09, -0.16, 0.95), (0.16, 0.06, 1.05), (-0.06, 0.13, 1.0), (0.015, -0.01, 0.92), (-0.215, 0.055, 0.85))):
        o = lathe([(0.0, 0.0), (0.050, 0.0), (0.066, 0.006), (0.073, 0.020), (0.073, 0.072), (0.066, 0.087), (0.050, 0.094), (0.0, 0.0945)], m=marsh, seg=14)
        parts.append(place(o, (x, H - 0.145 + (0.02 if i == 4 else 0), z), yaw=rng.uniform(0, 6), pitch=rng.uniform(-0.5, 0.5), roll=rng.uniform(-0.6, 0.6), scale=s))
    return Item('cocoa_mug', parts, sharp=45, density=0.75, **phys(38, 'cylinder', 'metal', friction=0.45, restitution=0.2, biomes=HERE, radius=R, height=H))


def cocoa_sign():
    return scanned('cocoa_sign', 'standing_chalkboard_01', phys(9, 'box', 'wood', friction=0.6, biomes=['natal', 'lucas', 'praia']), tris=1400, extrude=0.003, density=0.8)


def nutcracker():
    red, ivory, black = '#840d13', '#e9ddc4', '#101012'
    lac = dict(rough=0.2, chips=0.22, dirt=0.35, bump=0.25, fade=0.05)
    R_ = painted('nc_red', red, **lac)
    W_ = painted('nc_ivory', ivory, **lac)
    K_ = painted('nc_black', black, **lac)
    S_ = painted('nc_skin', '#d9a27a', **lac)
    P_ = painted('nc_pink', '#b9433c', **lac)
    G_ = coated('nc_gold', '#b98a33', 0.28, 0.92, chips=0.12, rust=0.0, dirt=0.5, grain=0.1, bare='#5a3a14')
    fur = fabric('nc_fur', '#ece6da', 'terry_cloth', 0.10, rough=0.97, bump=2.2, dirt=0.55, contrast=1.2)
    plume = fabric('nc_plume', red, 'terry_cloth', 0.09, rough=0.97, bump=2.2, dirt=0.5, contrast=1.2)
    parts = [
        plank((0.60, 0.085, 0.50), (0, 0, 0), K_, bevel=0.010, segments=2),
        plank((0.565, 0.012, 0.465), (0, 0.083, 0), G_, bevel=0.004),
        plank((0.53, 0.050, 0.43), (0, 0.093, 0), R_, bevel=0.010, segments=2)
    ]
    for sx in (-1, 1):
        x = sx * 0.108
        parts.append(ringed([(0.070, 0.142), (0.088, 0.146), (0.091, 0.160), (0.086, 0.190), (0.080, 0.26), (0.084, 0.36), (0.094, 0.425), (0.096, 0.432)], K_, 18, (x, 0, 0.018)))
        toe = ball(1.0, (0, 0, 0), K_, seg=14, scale=(0.078, 0.062, 0.150))
        each_vertex(toe, lambda v: np.stack([v[:, 0], np.maximum(v[:, 1], -0.034), v[:, 2]], 1))
        parts.append(place(toe, (x, 0.177, -0.072)))
        parts.append(ringed([(0.095, 0.428), (0.103, 0.433), (0.104, 0.446), (0.096, 0.452)], G_, 18, (x, 0, 0.018)))
        parts.append(ringed([(0.080, 0.445), (0.083, 0.50), (0.092, 0.62), (0.100, 0.76)], W_, 18, (x, 0, 0.018)))
        parts.append(strip([(x + sx * 0.0845, 0.455, 0.018), (x + sx * 0.0875, 0.55, 0.018), (x + sx * 0.0985, 0.72, 0.018)], 0.020, G_, 0.004, 1, ups=[(sx, 0, 0)] * 3))
    parts += [
        ringed([(0.20, 0.690), (0.243, 0.690), (0.250, 0.700), (0.246, 0.715), (0.222, 0.86), (0.196, 0.975), (0.19, 0.985)], R_, 28),
        ringed([(0.2470, 0.698), (0.2555, 0.702), (0.2510, 0.728), (0.2430, 0.731)], G_, 28),
        ringed([(0.190, 0.968), (0.2035, 0.972), (0.2050, 0.980), (0.2050, 1.020), (0.2035, 1.028), (0.190, 1.032)], K_, 28),
        ringed([(0.190, 1.025), (0.199, 1.10), (0.216, 1.20), (0.221, 1.255), (0.213, 1.300), (0.180, 1.335), (0.120, 1.352), (0.085, 1.355)], R_, 28),
        ringed([(0.088, 1.345), (0.122, 1.350), (0.126, 1.362), (0.120, 1.384), (0.085, 1.390)], G_, 24)
    ]
    for w, h, t, m in ((0.092, 0.072, 0.016, G_), (0.056, 0.038, 0.021, K_)):
        parts.append(plank((w, h, t), (0, 1.0 - h / 2, -0.205), m, bevel=0.004, segments=2))
    face_r = lambda y: np.interp(y, [1.03, 1.10, 1.20, 1.255], [0.190, 0.199, 0.216, 0.221])
    for i, y in enumerate((1.085, 1.145, 1.205, 1.262)):
        rr = float(face_r(y)) + 0.004
        for sx in (-1, 1):
            a = sx * 0.36
            parts.append(place(ball(0.0135, (0, 0, 0), G_, seg=8, scale=(1, 1, 0.7)), (math.sin(a) * rr, y, -math.cos(a) * rr)))
        arc = [(math.sin(a) * (rr + 0.001), y - 0.010 * math.cos(a / 0.36 * math.pi / 2), -math.cos(a) * (rr + 0.001)) for a in np.linspace(-0.36, 0.36, 7)]
        parts.append(pipe(arc, 0.0062, G_, 5))
    arm_l = [(0, 1.262, 0), (0.030, 1.21, 0.004), (0.040, 1.10, 0.004), (0.036, 1.02, -0.004), (0.030, 0.905, -0.022)]
    arm_r = [(0, 1.262, 0), (0.032, 1.20, 0.004), (0.050, 1.09, 0.0), (0.048, 1.035, -0.035), (0.044, 1.035, -0.150)]
    for sx, path in ((-1, arm_l), (1, arm_r)):
        pts = [(sx * (0.240 + x), y, z) for x, y, z in path]
        parts.append(pipe(pts, 0.055, R_, 12, smooth_path=3, radii=[0.046, 0.062, 0.057, 0.055, 0.050]))
        a, b = np.array(pts[-2]), np.array(pts[-1])
        d = (b - a) / np.linalg.norm(b - a)
        parts.append(rod(tuple(b - d * 0.012), tuple(b + d * 0.045), 0.060, G_, 16, bevel=0.006))
        parts.append(place(ball(1.0, (0, 0, 0), W_, seg=12, scale=(0.046, 0.050, 0.050)), tuple(b + d * 0.080)))
        parts.append(place(ringed([(0.0, 0.030), (0.045, 0.028), (0.078, 0.018), (0.088, 0.004), (0.085, -0.006), (0.0, -0.010)][::-1], G_, 18), (sx * 0.262, 1.296, 0), roll=-sx * 0.28))
        for k in range(16):
            t = k / 16 * 2 * math.pi
            px, pz = math.cos(t) * 0.080, math.sin(t) * 0.080
            parts.append(place(rod((px, -0.002, pz), (px * 1.06, -0.050, pz * 1.06), 0.0085, G_, 4, r2=0.0095, caps=False), (sx * 0.262, 1.296, 0), roll=-sx * 0.28))
    hand = np.array([0.240 + 0.044, 1.035, -0.150 - 0.080])
    parts.append(rod((hand[0], 0.143, hand[2]), (hand[0], 1.60, hand[2]), 0.0155, K_, 10))
    parts.append(place(ball(0.044, (0, 0, 0), G_, seg=14), (hand[0], 1.632, hand[2])))
    for y in (0.150, 1.570, 1.592):
        parts.append(ringed([(0.015, y - 0.008), (0.024, y - 0.005), (0.024, y + 0.005), (0.015, y + 0.008)], G_, 12, (hand[0], 0, hand[2])))
    parts += [
        ringed([(0.100, 1.372), (0.146, 1.384), (0.160, 1.402), (0.162, 1.50), (0.162, 1.66), (0.158, 1.675)], S_, 28),
        ringed([(0.158, 1.655), (0.170, 1.658), (0.172, 1.668), (0.172, 1.690), (0.168, 1.698)], G_, 28),
        ringed([(0.166, 1.690), (0.1675, 1.75), (0.178, 1.88), (0.186, 1.950), (0.184, 1.962), (0.170, 1.972), (0.10, 1.985), (0.0, 1.988)], K_, 28),
        ringed([(0.182, 1.925), (0.1905, 1.928), (0.1915, 1.948), (0.1855, 1.955)], G_, 28)
    ]
    visor = [[(math.sin(a) * (0.168 + r), 1.668 - 0.028 * r / 0.09 - 0.006 * (1 - math.cos(a)) , -math.cos(a) * (0.168 + r)) for r in (0.0, 0.085 * math.cos(a) ** 0.6)] for a in np.linspace(-1.30, 1.30, 13)]
    parts.append(grid(visor, K_, thickness=0.010, angle=40))
    parts.append(place(ringed([(0.0, 0.012), (0.018, 0.011), (0.040, 0.007), (0.048, 0.003), (0.048, 0.0), (0.0, 0.0)][::-1], G_, 20), (0, 1.812, -0.169), pitch=-math.pi / 2 + 0.07))
    parts.append(place(ball(1.0, (0, 0, 0), plume, seg=12, scale=(0.040, 0.105, 0.040)), (0, 1.985, -0.165)))
    parts.append(place(ball(1.0, (0, 0, 0), fur, seg=10, scale=(0.033, 0.028, 0.033)), (0, 1.888, -0.176)))
    f = lambda x, y, lift: (x, y, -math.sqrt(max(0.0, (0.162 + lift) ** 2 - x * x)))
    for sx in (-1, 1):
        a = sx * 0.40
        parts.append(place(ball(1.0, (0, 0, 0), W_, seg=12, scale=(0.030, 0.025, 0.009)), f(sx * 0.062, 1.592, 0.000), yaw=-a))
        parts.append(place(ball(1.0, (0, 0, 0), K_, seg=10, scale=(0.0145, 0.0155, 0.007)), f(sx * 0.058, 1.590, 0.007), yaw=-a))
        brow = [f(sx * x, 1.592 + dy, 0.006) for x, dy in ((0.026, 0.038), (0.050, 0.052), (0.076, 0.050), (0.098, 0.036))]
        parts.append(pipe(brow, 0.0085, fur, 6, radii=[0.0085, 0.0105, 0.0095, 0.005]))
        parts.append(place(ball(1.0, (0, 0, 0), P_, seg=12, scale=(0.029, 0.027, 0.008)), f(sx * 0.098, 1.528, 0.000), yaw=-sx * 0.65))
        mous = [f(sx * 0.004, 1.512, 0.016), f(sx * 0.040, 1.516, 0.024), f(sx * 0.082, 1.503, 0.022), f(sx * 0.118, 1.522, 0.016), f(sx * 0.130, 1.546, 0.010)]
        parts.append(pipe(mous, 0.018, fur, 8, smooth_path=2, radii=[0.016, 0.0205, 0.0165, 0.010, 0.004]))
        side = [[(math.sin(b) * r, y, -math.cos(b) * r) for b, r in ((sx * 1.18, 0.168), (sx * 1.55, 0.186), (sx * 2.05, 0.190), (sx * 2.6, 0.186), (sx * math.pi, 0.183))] for y in (1.665, 1.60, 1.50, 1.415, 1.375)]
        o = grid(side, fur, angle=80)
        parts.append(outward_from(o, (0, 1.5, 0)))
    parts.append(place(ball(1.0, (0, 0, 0), S_, seg=12, scale=(0.021, 0.028, 0.030)), (0, 1.556, -0.172)))
    parts.append(plank((0.120, 0.052, 0.020), (0, 1.446, -0.160), K_, bevel=0.003))
    parts.append(plank((0.106, 0.020, 0.012), (0, 1.474, -0.1705), W_, bevel=0.002))
    parts.append(plank((0.100, 0.015, 0.012), (0, 1.449, -0.1705), W_, bevel=0.002))
    beard = np.zeros((9, 9, 3))
    for i, t in enumerate(np.linspace(0, 1, 9)):
        for j, s in enumerate(np.linspace(-1, 1, 9)):
            half = 0.128 * (1 - t) ** 0.55 + 0.012
            x = s * half
            y = 1.452 - 0.012 * abs(s) * 0 + 0.052 * abs(s) ** 3 * (1 - t) - t * 0.245
            z = -(0.168 + 0.040 * math.sin(math.pi * min(1, t * 1.25 + 0.15)) * (1 - 0.65 * s * s) - 0.075 * abs(s) ** 2.4 * (1 - t * 0.6)) - 0.02 * t
            beard[i, j] = (x + 0.006 * math.sin(t * 14 + j), y, z + 0.004 * math.sin(j * 2.1 + t * 9))
    parts.append(outward_from(grid(beard, fur, angle=80), (0, 1.35, 0)))
    parts.append(plank((0.052, 0.42, 0.030), (0, 1.02, 0.232), K_, bevel=0.006))
    return Item('nutcracker', parts, sharp=40, density=1.0, limit=4300, **phys(65, 'box', 'wood', friction=0.6, restitution=0.08, biomes=HERE, box=(0.60, 2.0, 0.50)))


def outward_from(o, center):
    me = o.data
    c = Vector(P(*center))
    total = sum((p.center - c).dot(p.normal) for p in me.polygons)
    return flip(o) if total < 0 else o


def wooden():
    return [sled(), candy_cane(), cocoa_mug(), cocoa_sign(), nutcracker()]


run({'natal_wood': (wooden, dict(size=1024))})
