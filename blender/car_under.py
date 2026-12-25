import math
import numpy as np
import car_lib as L
from car_lib import add, both, cbox, cylinder, explicit, fillet, join, loft, node, orient, panel, rbox, rect, revolve, rnd, slab, spring, tube, unit
import car_shape as S


def level(y):
    return explicit(lambda x, z: np.full_like(x, y), '-y')


def pans():
    def flat_pan(y, x, z0, z1, fin='shell'):
        return panel(level(y), [(-x, z0), (x, z0), (x, z1), (-x, z1)], fin=fin, lip=0, walls=False, longest=0.45)
    add(flat_pan(0.500, 0.805, -0.705, 0.705, 'liner'))
    add(flat_pan(0.640, 0.425, 0.705, 1.835, 'liner'))
    add(flat_pan(0.700, 0.425, -1.860, -0.705))
    for z, y0, y1, s in ((-0.705, 0.500, 0.720, -1), (0.705, 0.500, 0.660, 1)):
        surf = L.Plane((0, 0, z), (-s * -1.0, 0, 0), (0, 1, 0)) if s > 0 else L.Plane((0, 0, z), (-1, 0, 0), (0, 1, 0))
        add(panel(surf, [(-0.805, y0), (0.805, y0), (0.805, y1), (-0.805, y1)], fin='liner', lip=0, walls=False))
    add(both(cbox((0.030, 0.050, 1.44), (0.800, 0.492, 0.0), 0.006, 'shell')))


def frame():
    path = [(-1.930, 0.560), (-1.640, 0.592), (-1.020, 0.592), (-0.760, 0.462), (0.740, 0.462), (0.980, 0.606), (1.620, 0.606), (1.900, 0.545)]
    pts = S.rnd_open([(z, y, 0.16) for z, y in path], 22)
    rings = []
    for z, y in pts:
        rings.append([(0.335, y - 0.048, z), (0.385, y - 0.048, z), (0.385, y + 0.048, z), (0.335, y + 0.048, z)])
    add(both(orient(loft(rings, 'powder', ring=True, caps=True, angle=30), (1, 0, 0))))
    for z, y in ((-0.72, 0.470), (0.06, 0.455), (0.72, 0.465), (1.66, 0.590)):
        add(tube([(-0.35, y, z), (0.35, y, z)], 0.030, 6, 'powder', caps=False))
    add(both(cbox((0.055, 0.070, 0.055), (0.395, 0.640, -1.300), 0.004, 'powder')))


def drivetrain():
    add(rbox((0.300, 0.210, 0.520), (0.0, 0.545, -1.080), 0.035, 2, 'cast'))
    add(revolve([(0.0, 0.0), (0.150, 0.0), (0.160, 0.020), (0.110, 0.180), (0.090, 0.480), (0.070, 0.520), (0.0, 0.520)], 14, (0.0, 0.560, -0.800), (0, 0, 1), 'cast', smooth=50))
    add(rbox((0.340, 0.180, 0.210), (0.060, 0.505, -0.200), 0.040, 2, 'cast'))
    for x, z0, z1 in ((0.140, -0.300, -1.170), (0.100, -0.100, 1.165)):
        a, b = np.array([x, 0.468, z0]), np.array([x, 0.424, z1])
        d = unit(b - a)
        add(tube([a, b], 0.027, 10, 'steel_dark', caps=False))
        for p in (a + d * 0.03, b - d * 0.03):
            add(cylinder(0.044, 0.030, p - d * 0.015, d, 10, 0.004, 'cast'))
    add(rbox((0.300, 0.190, 0.800), (-0.570, 0.480, 0.080), 0.045, 2, 'plastic'))
    for z in (-0.18, 0.34):
        add(cbox((0.318, 0.012, 0.035), (-0.570, 0.382, z), 0.003, 'galvanised'))


def exhaust_line():
    pipe = fillet([(0.170, 0.560, -1.150), (0.215, 0.480, -0.880), (0.225, 0.420, -0.500), (0.500, 0.415, -0.230), (0.545, 0.415, -0.060)], 0.10, 3)
    add(tube(pipe, 0.026, 8, 'exhaust', caps=False))
    body = [(0.0, 0.0), (0.050, 0.004), (0.098, 0.030), (0.104, 0.060), (0.104, 0.500), (0.098, 0.530), (0.050, 0.556), (0.0, 0.560)]
    p = revolve(body, 16, (0, 0, 0), (0, 0, 1), 'exhaust', smooth=50)
    p.scale(1.15, 0.72, 1.0)
    add(p.move(0.565, 0.420, -0.070))
    tail = fillet([(0.565, 0.420, 0.485), (0.560, 0.430, 0.760), (0.480, 0.680, 1.060), (0.475, 0.690, 1.380), (0.520, 0.415, 1.560)], 0.12, 3)
    add(tube(tail, 0.026, 8, 'exhaust', caps=False))


def weighted(p, w):
    p = L.ensure(p)
    q = p.v[np.where(p.f < 0, p.f[:, :1], p.f)]
    k = w(q) if callable(w) else np.full(q.shape[:2], float(w))
    p.uv = np.stack([np.clip(k, 0, 1), np.zeros_like(k)], -1)
    return p


def axle(front):
    z = -S.AXLE if front else S.AXLE
    s = -1 if front else 1
    y = S.HUB
    x = 0.140 if front else 0.100
    fixed = [tube([(-0.665, y, z), (0.665, y, z)], 0.040, 8, 'powder', caps=False)]
    pump = [(0.0, -0.112), (0.040, -0.110), (0.088, -0.092), (0.112, -0.060), (0.120, -0.012), (0.120, 0.012), (0.104, 0.050), (0.070, 0.090), (0.046, 0.128), (0.046, 0.150), (0.0, 0.150)]
    fixed.append(revolve(pump, 14, (x, y, z), (0, 0, -s), 'cast', smooth=50))
    for i in range(8):
        a = 2 * math.pi * i / 8
        fixed.append(L.bolt((x + 0.104 * math.cos(a), y + 0.104 * math.sin(a), z + s * 0.072), (0, 0, s), 0.008, 0.007, 'steel_dark'))
    for q in (-1, 1):
        fixed.append(cylinder(0.072, 0.075, (q * 0.655, y, z), (q, 0, 0), 10, 0.006, 'cast'))
        fixed.append(cbox((0.110, 0.020, 0.120), (q * 0.520, y + 0.046, z), 0.004, 'powder'))
        fixed.append(cbox((0.050, 0.080, 0.050), (q * 0.555, y - 0.020, z + s * 0.090), 0.004, 'powder'))
    if front:
        fixed.append(tube([(-0.610, y - 0.030, z - 0.150), (0.610, y - 0.030, z - 0.150)], 0.016, 8, 'steel_dark'))
        fixed.append(cylinder(0.026, 0.300, (0.060, y - 0.030, z - 0.190), (1, 0, 0), 10, 0.004, 'shock'))
        for q in (-1, 1):
            fixed.append(cbox((0.040, 0.030, 0.160), (q * 0.620, y - 0.020, z - 0.085), 0.004, 'cast'))
    parts = [weighted(join(fixed), 1.0)]
    y0, y1 = y + 0.056, 0.830
    for q in (-1, 1):
        coil = spring((q * 0.520, y0, z), 0.054, y1 - y0, 4.5, 0.0085, 4, 8, 'spring')
        parts.append(weighted(coil, lambda v: (y1 - v[..., 1]) / (y1 - y0)))
        lo, hi = np.array([q * 0.555, y - 0.030, z + s * 0.100]), np.array([q * 0.500, 0.900, z + s * 0.175])
        d = unit(hi - lo)
        parts.append(weighted(cylinder(0.030, 0.270, lo, d, 8, 0.004, 'shock', bottom=False), 1.0))
        parts.append(weighted(tube([lo + d * 0.250, hi], 0.011, 6, 'chrome', caps=False), 0.0))
        parts.append(weighted(cylinder(0.034, 0.130, hi - d * 0.150, d, 8, 0.004, 'rubber', bottom=False), 0.0))
        a, b = np.array([q * 0.390, y - 0.045, z]), np.array([q * 0.390, 0.462, z - s * 0.640])
        arm = tube([a, a + (b - a) * 0.5, b], 0.024, 6, 'powder')
        parts.append(weighted(arm, lambda v, a=a, b=b: 1 - np.abs(v[..., 2] - a[2]) / abs(b[2] - a[2])))
    return parts


def suspension():
    node('suspension', axle(True), axle(False))


def build():
    L.run(pans, frame, drivetrain, exhaust_line, suspension)
