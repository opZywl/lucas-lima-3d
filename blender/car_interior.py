import math
import numpy as np
import car_lib as L
from car_lib import add, both, cbox, circle, cylinder, explicit, fillet, flipped, join, loft, node, orient, panel, Plane, plate, rbox, rect, revolve, rnd, rotation, slab, sunk, tube, unit
import car_shape as S
import car_body as B

WHEEL = dict(at=(-0.380, 1.060, -0.330), tilt=math.radians(24), r=0.185)
SEAT = (-0.380, 0.830, 0.080)
EYE = (-0.380, 1.500, 0.060)


def shell():
    up = lambda y: explicit(lambda x, z: np.full_like(x, y), 'y')
    add(panel(up(0.540), [(-0.765, -0.700), (0.765, -0.700), (0.765, 0.740), (-0.765, 0.740)], fin='cab_carpet', lip=0, walls=False, longest=0.4))
    add(panel(up(0.680), [(-0.44, 0.740), (0.44, 0.740), (0.44, 1.820), (-0.44, 1.820)], fin='cab_carpet', lip=0, walls=False, longest=0.4))
    add(panel(Plane((0, 0, 0.740), (-1, 0, 0), (0, 1, 0)), [(-0.765, 0.54), (0.765, 0.54), (0.765, 0.70), (-0.765, 0.70)], fin='cab_carpet', lip=0, walls=False))
    add(panel(Plane((0, 0, -0.700), (1, 0, 0), (0, 1, 0)), [(-0.765, 0.54), (0.765, 0.54), (0.765, 1.10), (-0.765, 1.10)], fin='cab_carpet', lip=0, walls=False))
    box = rnd([(0.740, 0.700), (0.740, 0.880), (0.900, 0.985), (1.700, 0.985), (1.820, 0.900), (1.820, 0.680), (0.740, 0.680)], 0.05)
    add(both(panel(Plane((0.420, 0, 0), (0, 0, 1), (0, 1, 0)), box, fin='cab_mid', lip=0, walls=False)))
    top = [(0.420, 0.740), (0.775, 0.740), (0.775, 1.820), (0.420, 1.820)]
    add(both(panel(up(0.985), top, fin='cab_mid', lip=0, walls=False, longest=0.4)))
    inner = flipped(sunk(S.cabin, 0.034))
    zz = B.pillar_z(np.array([1.10, 1.665]))
    upper = [(zz[0] - 0.03, 1.10), (1.735, 1.10), (1.690, 1.665), (zz[1] - 0.03, 1.665)]
    holes = [L.inset(L.ccw(w), -0.010)[0] for w in (B.door_window(), B.quarter_window())]
    add(both(panel(inner, upper, holes, 'cab_soft', lip=0.0, depth=0.0, longest=0.5, walls=False)))
    for w in (B.door_window(), B.quarter_window()):
        r = L.densify(L.inset(L.ccw(w), -0.010)[0], longest=0.4)
        a, _ = sunk(S.cabin, 0.034)(r[:, 0], r[:, 1])
        b, _ = sunk(S.cabin, 0.010)(r[:, 0], r[:, 1])
        ring = loft([a, b], 'cab_soft', ring=True, caps=False, angle=50)
        fn, area = L.face_area_normals(ring)
        mid = np.array([ring.v[f[f >= 0]].mean(0) for f in ring.f])
        if (((mid - a.mean(0)) * fn).sum(1) * area).sum() > 0:
            ring.flip()
        add(both(ring))
    lower = [(-0.62, 0.55), (0.72, 0.55), (0.72, 0.985), (1.80, 0.985), (1.80, 1.10), (-0.62, 1.10)]
    wall = explicit(lambda z, y: S.side_x(z) - 0.055 - 0.012 * np.clip((np.asarray(y) - 0.9) / 0.2, 0, 1), '-x')
    add(both(panel(wall, lower, fin='cab_mid', lip=0, walls=False, longest=0.4)))
    head = explicit(lambda x, z: S.roof_y(x, z) - S.rib(np.asarray(x, float), np.asarray(z, float)) - 0.050, '-y')
    add(panel(head, S.roof_outline(0.060, 30), fin='cab_roof', lip=0, walls=False, al=[-0.4, 0, 0.4], bl=[-0.2, 0.4, 1.0, 1.5]))
    back = flipped(sunk(S.back, 0.040))
    add(panel(back, [(-0.655, 0.68), (0.655, 0.68), (0.655, 1.15), (0.610, 1.655), (-0.610, 1.655), (-0.655, 1.15)], [L.inset(L.ccw(B.gate_window()), -0.012)[0]], 'cab_mid', lip=0, walls=False, longest=0.5))


def doors():
    parts = [rbox((0.050, 0.060, 0.520), (0.722, 0.915, 0.020), 0.016, 2, 'cab_dark')]
    parts.append(tube(fillet([(0.740, 0.960, 0.190), (0.690, 0.965, 0.190), (0.690, 0.965, 0.030), (0.740, 0.960, 0.030)], 0.025, 2), 0.0095, 6, 'cab_metal'))
    parts.append(cbox((0.014, 0.160, 0.560), (0.752, 0.680, -0.020), 0.005, 'cab_dark'))
    parts.append(cylinder(0.052, 0.008, (0.752, 0.690, -0.420), (-1, 0, 0), 16, 0.003, 'cab_gloss'))
    add(both(parts))


def dashboard():
    def warp(v):
        t = np.clip((v[:, 2] + 0.12) / 0.24, 0, 1)
        v[:, 1] -= 0.018 * t * (v[:, 1] > 0)
        return v
    add(rbox((1.440, 0.075, 0.250), (0, 1.088, -0.640), 0.026, 3, 'cab_dark', warp=warp))
    face = Plane((0, 0, -0.535), (1, 0, 0), (0, 1, 0))
    add(panel(face, rect(1.420, 0.215, 0.020, (0, 0.952)), fin='cab_mid', lip=0.006, depth=0.12))
    add(plate((0.400, 0.985, -0.531), (1, 0, 0), (0, 1, 0), rect(0.500, 0.096, 0.014), 0.008, 0.003, 'cab_roof', back=False))
    add(L.text_mesh('LUCAS LIMA', 0.034, (0.400, 0.986, -0.5305), (1, 0, 0), (0, 1, 0), 0.0012, 0, 'cab_gloss', res=1, spacing=1.12))
    rail = fillet([(0.165, 1.052, -0.530), (0.165, 1.052, -0.478), (0.640, 1.052, -0.478), (0.640, 1.052, -0.530)], 0.028, 3)
    add(tube(rail, 0.0125, 8, 'cab_dark'))
    for x in (-0.655, -0.150, 0.655, 0.150):
        add(revolve([(0.036, 0.0), (0.036, 0.007), (0.031, 0.010), (0.028, 0.004), (0.0, 0.002)], L.fine(14, 28), (x, 0.905 if abs(x) < 0.3 else 0.985, -0.529), (0, 0, 1), fins=['cab_metal', 'cab_metal', 'cab_gloss', 'cab_gloss']))
        for k in (-0.014, 0.0, 0.014):
            add(slab((0.052, 0.003, 0.006), (x, (0.905 if abs(x) < 0.3 else 0.985) + k, -0.523), 'cab_dark'))
    add(rbox((0.250, 0.150, 0.045), (0, 1.030, -0.515), 0.014, 2, 'cab_gloss'))
    for i in range(6):
        x = -0.080 + 0.032 * i
        add(cbox((0.022, 0.036, 0.012), (x, 0.928, -0.526), 0.003, 'cab_gloss'))
        add(slab((0.010, 0.018, 0.012), (x, 0.931, -0.516), 'cab_metal', rot=rotation('x', 0.35)))

    def hood(v):
        t = np.clip((v[:, 2] + 0.09) / 0.18, 0, 1)
        v[:, 1] += 0.012 * t * (v[:, 1] > 0)
        return v
    add(rbox((0.350, 0.125, 0.150), (-0.380, 1.142, -0.600), 0.030, 3, 'cab_dark', warp=hood))


def gauge_plane():
    t = math.radians(12)
    return Plane((-0.380, 1.146, -0.5235), (1, 0, 0), (0, math.cos(t), -math.sin(t)))


def instruments():
    g = gauge_plane()
    add(panel(g, rect(0.300, 0.094, 0.020), fin='cab_gloss', lip=0.002, depth=0.012))
    parts = []

    def face(outline, surf, box):
        p = panel(surf, outline, fin='light', lip=0, walls=False)
        o = np.asarray(outline, float)
        lo, hi = o.min(0), o.max(0)
        q = p.v[np.where(p.f < 0, p.f[:, :1], p.f)] - surf.o
        a, b = (q @ surf.a - lo[0]) / (hi[0] - lo[0]), (q @ surf.b - lo[1]) / (hi[1] - lo[1])
        x0, y0, x1, y1 = box
        p.uv = np.stack([x0 + (x1 - x0) * a, y0 + (y1 - y0) * b], -1)
        return p
    lift = Plane(g.o + g.n * 0.0015, g.a, g.b)
    parts.append(face(rect(0.284, 0.0832, 0.014), lift, (0.0, 1 - 300 / 512, 1.0, 1.0)))
    screen = Plane((0, 1.032, -0.4915), (1, 0, 0), (0, 1, 0))
    parts.append(face(rect(0.222, 0.122, 0.008), screen, (0.0, 0.0, 386 / 1024, 212 / 512)))
    node('light_interior', parts)
    for x in (-0.088, 0.088):
        c = g.o + g.a * x + g.n * 0.0015
        add(revolve([(0.0430, 0.0), (0.0430, 0.006), (0.0400, 0.008), (0.0385, 0.004)], L.fine(20, 44), c, g.n, 'cab_metal', smooth=50))


def steering():
    r = WHEEL['r']
    ring = [(r * math.cos(a), r * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 16 if L.LOD else 44, endpoint=False)]
    parts = [tube(ring, 0.0150, 8, 'cab_leather_dark', closed=True, up=(0, 0, 1))]
    for a in (math.radians(8), math.radians(172), math.radians(270)):
        d = np.array([math.cos(a), math.sin(a), 0])
        n = np.array([-d[1], d[0], 0])
        rings = []
        for t, w, z in ((0.048, 0.030, -0.018), (0.110, 0.022, -0.012), (0.178, 0.019, -0.002)):
            rings.append([d * t + n * w / 2 + [0, 0, z + 0.004], d * t - n * w / 2 + [0, 0, z + 0.004], d * t - n * w / 2 + [0, 0, z - 0.004], d * t + n * w / 2 + [0, 0, z - 0.004]])
        parts.append(orient(loft(rings, 'cab_metal', ring=True, caps=False, angle=40), (0, 0, 1)))
    parts.append(revolve([(0.050, -0.040), (0.058, -0.030), (0.058, -0.004), (0.052, 0.006), (0.030, 0.010), (0.0, 0.011)], 20 if L.LOD else 40, fin='cab_dark', axis=(0, 0, 1)))
    parts.append(L.logo(0.056, (0, 0, 0.0108), (1, 0, 0), (0, 1, 0), 0.0010, 0, 'cab_roof', steps=1, walls=False))
    parts.append(cylinder(0.026, 0.045, (0, 0, -0.080), (0, 0, 1), 12, 0.003, 'cab_dark'))
    t = WHEEL['tilt']
    m = rotation('x', -t)
    node('steering_wheel', parts, pivot=WHEEL['at'], rot=m)
    o = np.array(WHEEL['at'], float)
    axis = m @ np.array([0, 0, 1.0])
    add(tube([o - axis * 0.075, o - axis * 0.260], 0.030, 10, 'cab_dark'))
    for s in (-1, 1):
        add(tube([o - axis * 0.095 + np.array([s * 0.02, 0, 0]), o - axis * 0.080 + np.array([s * 0.150, 0.025, 0])], 0.0075, 6, 'cab_dark'))


def seat(x):
    parts = []

    def cushion(v):
        t = np.abs(v[:, 0]) / 0.25
        v[:, 1] += np.where(v[:, 1] > 0, 0.030 * t ** 3, 0)
        return v
    parts.append(rbox((0.500, 0.150, 0.520), (x, 0.755, 0.080), 0.045, 3, 'cab_leather', rot=rotation('x', 0.10), warp=cushion))
    parts.append(rbox((0.300, 0.030, 0.400), (x, 0.8235, 0.065), 0.014, 2, 'cab_leather_dark', rot=rotation('x', 0.10)))
    m = rotation('x', 0.24)

    def backrest(v):
        t = np.abs(v[:, 0]) / 0.25
        v[:, 2] -= np.where(v[:, 2] < 0, 0.034 * t ** 3, 0)
        v[:, 0] *= 1 - 0.12 * np.clip(v[:, 1] / 0.32, 0, 1) ** 2
        return v
    parts.append(rbox((0.500, 0.640, 0.125), (x, 1.085, 0.385), 0.045, 3, 'cab_leather', rot=m, warp=backrest))
    parts.append(rbox((0.290, 0.480, 0.030), np.array([x, 1.075, 0.385]) + m @ np.array([0, 0, -0.057]), 0.014, 2, 'cab_leather_dark', rot=m))
    for k in range(-2, 3):
        parts.append(slab((0.270, 0.004, 0.006), np.array([x, 1.075, 0.385]) + m @ np.array([0, k * 0.080, -0.0725]), 'cab_gloss', rot=m))
        parts.append(slab((0.270, 0.004, 0.004), np.array([x, 0.8235, 0.065]) + rotation('x', 0.10) @ np.array([0, 0.0155, k * 0.070]), 'cab_gloss', rot=rotation('x', 0.10)))
    c = np.array([x, 1.085, 0.385])
    for d in (-0.055, 0.055):
        parts.append(tube([c + m @ np.array([d, 0.30, 0]), c + m @ np.array([d, 0.38, 0])], 0.0065, 6, 'cab_metal', caps=False))
    parts.append(rbox((0.250, 0.165, 0.085), c + m @ np.array([0, 0.420, -0.004]), 0.032, 3, 'cab_leather', rot=m))
    parts.append(cbox((0.420, 0.130, 0.420), (x, 0.625, 0.090), 0.010, 'cab_dark'))
    return parts


def seats():
    add(seat(-0.380), seat(0.380))
    add(rbox((0.800, 0.140, 0.460), (0, 0.800, 1.060), 0.045, 3, 'cab_leather', rot=rotation('x', 0.08)))
    m = rotation('x', 0.20)
    add(rbox((0.800, 0.520, 0.120), (0, 1.080, 1.340), 0.045, 3, 'cab_leather', rot=m))
    for x in (-0.20, 0.20):
        add(rbox((0.270, 0.380, 0.026), np.array([x, 1.070, 1.340]) + m @ np.array([0, 0, -0.056]), 0.012, 2, 'cab_leather_dark', rot=m))
        add(rbox((0.220, 0.120, 0.075), np.array([x, 1.080, 1.340]) + m @ np.array([0, 0.330, 0]), 0.028, 2, 'cab_leather', rot=m))


def console():
    add(rbox((0.200, 0.200, 0.720), (0, 0.660, -0.080), 0.026, 2, 'cab_dark'))
    add(rbox((0.190, 0.100, 0.320), (0, 0.800, 0.150), 0.026, 2, 'cab_leather_dark'))
    for x, z, h in ((-0.030, -0.300, 0.200), (0.045, -0.190, 0.140)):
        a, b = np.array([x, 0.755, z]), np.array([x, 0.755 + h, z + 0.030])
        add(revolve([(0.032, 0.0), (0.020, 0.030), (0.008, 0.050)], 10, a, unit(b - a), 'cab_leather_dark', smooth=60))
        add(tube([a, b], 0.0065, 6, 'cab_metal', caps=False))
        add(revolve([(0.0, -0.020), (0.012, -0.016), (0.021, 0.0), (0.019, 0.012), (0.010, 0.020), (0.0, 0.022)], 12, b, unit(b - a), 'cab_roof', smooth=80))
    for x in (-0.440, -0.330):
        add(cbox((0.060, 0.080, 0.012), (x, 0.640, -0.560), 0.004, 'cab_metal', rot=rotation('x', -0.5)))


def roll_bar():
    r = 0.0225
    hoop = fillet([(-0.690, 0.560, 0.565), (-0.690, 1.120, 0.565), (-0.625, 1.640, 0.565), (0.625, 1.640, 0.565), (0.690, 1.120, 0.565), (0.690, 0.560, 0.565)], 0.13, 4)
    add(tube(hoop, r, 10, 'cab_roof', caps=False, up=(0, 0, 1)))
    add(tube([(-0.655, 1.380, 0.565), (0.655, 1.380, 0.565)], 0.0180, 8, 'cab_roof', caps=False))
    for s in (-1, 1):
        add(tube(fillet([(s * 0.560, 1.640, 0.565), (s * 0.590, 1.625, 1.20), (s * 0.640, 1.020, 1.690)], 0.16, 4), r, 8, 'cab_roof', caps=False))
    add(both(tube([(0.655, 1.36, 0.570), (0.640, 1.18, 0.500), (0.560, 0.86, 0.300)], 0.011, 4, 'cab_belt', squash=0.25, caps=False)))


def mirror():
    add(rbox((0.240, 0.070, 0.032), (0, 1.585, -0.520), 0.014, 2, 'cab_gloss', rot=rotation('x', -0.12)))
    add(tube([(0, 1.605, -0.535), (0, 1.660, -0.560)], 0.008, 6, 'cab_dark'))
    for x in (-0.380, 0.380):
        add(cbox((0.340, 0.014, 0.130), (x, 1.652, -0.440), 0.005, 'cab_roof'))


def build():
    L.run(shell, doors, dashboard, instruments, steering, seats, console, roll_bar, mirror)
