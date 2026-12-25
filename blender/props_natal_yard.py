import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['natal']


def reindeer():
    wire = coated('reindeer_wire', '#c0a067', 0.34, 0.92, chips=0.1, rust=0.0, dirt=0.35, grain=0.1, bare='#6d5836')
    bulb = glow('bulb_warm')
    body = [(0.0, 0.955, 0.475, 0.030, 0.045), (0.0, 0.940, 0.415, 0.118, 0.140), (0.0, 0.925, 0.265, 0.160, 0.182), (0.0, 0.915, 0.080, 0.158, 0.176), (0.0, 0.915, -0.120, 0.165, 0.198), (0.0, 0.945, -0.285, 0.150, 0.208), (0.0, 1.050, -0.405, 0.108, 0.165), (0.0, 1.195, -0.490, 0.078, 0.118), (0.0, 1.325, -0.550, 0.068, 0.096), (0.0, 1.405, -0.625, 0.071, 0.080), (0.0, 1.378, -0.745, 0.051, 0.056), (0.0, 1.345, -0.850, 0.034, 0.037), (0.0, 1.338, -0.885, 0.012, 0.014)]
    st = np.array(body)
    centre = st[:, :3]
    tan = np.gradient(centre, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    lines, spots = [], []

    def around_at(i, a):
        t = tan[i]
        up = np.array([0, 1.0, 0]) - t * t[1]
        up /= np.linalg.norm(up)
        return centre[i] + np.array([1.0, 0, 0]) * math.cos(a) * st[i, 3] + up * math.sin(a) * st[i, 4]

    def wired(points, closed=False, r=0.0056, sides=3, bulbs=True, step_=0.115):
        lines.append(pipe([tuple(p) for p in points], r, wire, sides, closed=closed, caps=False, angle=80))
        if not bulbs:
            return
        p = np.array(points)
        if closed:
            p = np.vstack([p, p[:1]])
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        n = max(1, int(s[-1] / step_))
        for k in range(n):
            d = (k + 0.5) * s[-1] / n
            spots.append(np.array([np.interp(d, s, p[:, j]) for j in range(3)]))

    for k in range(8):
        a = math.pi * 2 * (k + 0.5) / 8
        wired([around_at(i, a) for i in range(len(st))], bulbs=k % 2 == 0)
    for i in range(1, len(st) - 1):
        wired([around_at(i, a) for a in np.linspace(0, 2 * math.pi, 10)[:-1]], closed=True, bulbs=i % 2 == 1)
    legs = {
        'fl': [(-0.092, 0.840, -0.300, 0.060), (-0.092, 0.480, -0.288, 0.034), (-0.088, 0.135, -0.300, 0.021), (-0.088, 0.050, -0.312, 0.026), (-0.088, 0.0, -0.322, 0.034)],
        'fr': [(0.092, 0.840, -0.300, 0.060), (0.094, 0.600, -0.450, 0.036), (0.092, 0.330, -0.330, 0.022), (0.092, 0.262, -0.330, 0.026), (0.092, 0.215, -0.345, 0.033)],
        'bl': [(-0.100, 0.850, 0.310, 0.078), (-0.104, 0.590, 0.255, 0.048), (-0.096, 0.425, 0.385, 0.028), (-0.094, 0.130, 0.350, 0.021), (-0.094, 0.0, 0.325, 0.033)],
        'br': [(0.100, 0.850, 0.340, 0.078), (0.104, 0.600, 0.330, 0.048), (0.096, 0.430, 0.470, 0.028), (0.094, 0.130, 0.470, 0.021), (0.094, 0.0, 0.450, 0.033)]
    }
    for leg in legs.values():
        fine = np.array(catmull(leg, 2))
        for k in range(3):
            a = math.pi * 2 / 3 * k + 0.6
            wired([(x + math.cos(a) * r, y, z + math.sin(a) * r) for x, y, z, r in fine], bulbs=k % 2 == 0, step_=0.12)
        for x, y, z, r in fine[[1, 2, 4, 6, 8]]:
            wired([(x + math.cos(a) * r, y, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 6)[:-1]], closed=True, bulbs=False)
    for sx in (-1, 1):
        beam_ = catmull([(sx * 0.030, 1.472, -0.600), (sx * 0.085, 1.560, -0.540), (sx * 0.185, 1.660, -0.500), (sx * 0.250, 1.790, -0.505), (sx * 0.225, 1.915, -0.570), (sx * 0.160, 1.985, -0.640)], 3)
        wired(beam_, r=0.0062, step_=0.075)
        for i, d in ((3, (0.01, 0.125, -0.115)), (6, (0.035, 0.150, -0.055)), (9, (0.115, 0.115, 0.010)), (11, (0.055, 0.130, 0.035))):
            a = np.array(beam_[i])
            d = np.array([d[0] * sx, d[1], d[2]])
            wired([a, a + d * 0.55 + np.array([0, 0.012, 0]), a + d], r=0.0054, step_=0.08)
        ear = [(sx * 0.055, 1.462, -0.575), (sx * 0.115, 1.500, -0.545), (sx * 0.165, 1.490, -0.530), (sx * 0.120, 1.455, -0.552)]
        wired(ear, closed=True, step_=0.2)
    wired([(0.0, 0.995, 0.480), (0.0, 1.030, 0.535), (0.0, 0.985, 0.575), (0.0, 0.925, 0.525)], closed=True, step_=0.12)
    keep = []
    for p in spots:
        if all(np.linalg.norm(p - q) > 0.070 for q in keep):
            keep.append(p)
    lamps = [place(ico(0.0125, (0, 0, 0), bulb, sub=0, scale=(1, 1.35, 1)), tuple(p + np.array([0, 0.006, 0])), yaw=random.uniform(0, 6)) for p in keep]
    print('[rena] fios', len(lines), 'lampadas', len(lamps))
    return Item('reindeer', lines + [join(lamps, 'lamps')], sharp=80, density=0.32, **phys(11, 'box', 'metal', friction=0.5, restitution=0.15, biomes=HERE, box=(0.42, 1.95, 1.42)))


def basket():
    return wrapped('wicker_basket_01', 'wicker_basket_01', phys(0.7, 'box', 'wood', biomes=['natal', 'praia', 'serra']), 0.0042, 0.0078, 0.0050, 1500, 0.012, density=1.35, sharp=60)


def yard():
    return [
        reindeer(),
        wrapped('wine_barrel_01', 'wine_barrel_01', phys(48, 'cylinder', 'wood', friction=0.55, restitution=0.1, biomes=['natal', 'praia']), 0.0125, 0.018, 0.0155, 1900, 0.022),
        scanned('wooden_lantern_01', 'wooden_lantern_01', phys(1.8, 'box', 'wood', biomes=['natal', 'serra', 'praia']), tris=1900, extrude=0.002, density=1.5, glows={'wooden_lantern_01_glass': 'window_warm'}),
        scanned('stone_fire_pit', 'stone_fire_pit', phys(320, 'cylinder', 'stone', dynamic=False, biomes=['natal', 'serra', 'praia']), tris=2600, extrude=0.02, density=0.75),
        basket()
    ]


run({'natal_yard': (yard, dict(size=1024))})
