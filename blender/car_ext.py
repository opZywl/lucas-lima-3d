import math
import numpy as np
import car_lib as L
from car_lib import add, bolt, both, cbox, circle, cup, cylinder, explicit, fillet, join, loft, node, orient, panel, pipe, Plane, plate, rbox, rect, revolve, ribbon, rnd, rotation, spring, sunk, text_mesh, tube, unit, washer_bolt, wrap
import car_shape as S
import car_body as B
from car_shape import V, V_in


def spot(surf, a, b):
    e = 1e-3
    p, n = surf([a], [b])
    ta = unit(surf([a + e], [b])[0] - p)[0]
    tb = unit(surf([a], [b + e])[0] - p)[0]
    return p[0], n[0], ta, tb


def soft_step(t, w):
    return np.where(t < -w, 0.0, np.where(t > w, t, (t + w) ** 2 / (4 * w)))


FLARE = [(0.088, 0.800), (0.087, 0.834), (0.079, 0.848), (0.052, 0.946), (0.043, 0.964), (0.034, 0.969), (0.008, 0.970), (-0.001, 0.963), (-0.003, 0.900)]
FLARE_LOW = [(0.088, 0.80), (0.081, 0.846), (0.046, 0.965), (0.0, 0.968), (0.0, 0.80)]


def flare(front):
    c = -S.AXLE if front else S.AXLE
    path = S.arch(front) - [c, 0]
    n = S.path_normals(path, np.array([0, 0.42]))
    prof = FLARE_LOW if L.LOD else FLARE
    rings = [[(x, y + ny * e, c + z + nz * e) for e, x in prof] for (z, y), (nz, ny) in zip(path, n)]
    p = orient(loft(rings, 'plastic', ring=False, caps=False, angle=40), (1, 0, 0))
    ends = []
    for ring, d in ((rings[0], (0, -1, 0)), (rings[-1], (0, -1, 0))):
        r = np.array(ring)
        k = L.fill([np.stack([r[:, 0], np.hypot(r[:, 1] - r[-1, 1], r[:, 2] - r[-1, 2])], 1)])[1]
        ends.append(orient(L.Part(r, [tuple(t) for t in k], fin='plastic'), d))
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    bolts = []
    for s in np.linspace(0.07, length[-1] - 0.07, 7):
        z, y = np.interp(s, length, path[:, 0]), np.interp(s, length, path[:, 1])
        nz, ny = np.interp(s, length, n[:, 0]), np.interp(s, length, n[:, 1])
        bolts.append(washer_bolt((0.9695, y + ny * 0.023, c + z + nz * 0.023), (1, 0, 0), 0.0055, 0.0035, 'steel_dark'))
    rings = [[(x, y + ny * 0.006, c + z + nz * 0.006) for x in (0.945, 0.80, 0.60, 0.42)] for (z, y), (nz, ny) in zip(path, n)]
    liner = loft(rings, 'liner', ring=False, caps=False, angle=50)
    fn, _ = L.face_area_normals(liner)
    if (fn * (np.array([0.7, 0.42, c]) - liner.v[liner.f[:, 0]])).sum() < 0:
        liner.flip()
    k = path[:, 1] > 0.56
    poly = [(c + z + nz * 0.006, y + ny * 0.006) for (z, y), (nz, ny) in zip(path[k], n[k])]
    a, b = poly[0], poly[-1]
    poly = [(a[0], 0.56)] + poly + [(b[0], 0.56)]
    wall = panel(explicit(lambda z, y: np.full_like(z, 0.42), 'x'), poly, fin='liner', lip=0, walls=False)
    return join(p, ends, bolts, liner, wall)


def bumper_front():
    w = 0.03

    def zf(x, y):
        return -2.070 + 0.40 * soft_step(np.abs(x) - 0.47, w) + 0.16 * soft_step(y - 0.590, 0.012) + 0.42 * soft_step(0.520 - y, 0.012)
    surf = explicit(zf, '-z')
    out = rnd([(-0.925, 0.592, 0.02), (-0.62, 0.450, 0.05), (0.62, 0.450, 0.05), (0.925, 0.592, 0.02), (0.925, 0.655, 0.015), (0.50, 0.668, 0.03), (-0.50, 0.668, 0.03), (-0.925, 0.655, 0.015)])
    al = sorted(s * v for s in (-1, 1) for v in (0.2, 0.44, 0.47, 0.50, 0.66, 0.80))
    fog = [circle(0.036, L.fine(20, 32), (x, 0.585)) for x in (-0.70, 0.70)]
    fair = rect(0.190, 0.036, 0.016, (0, 0.556))
    add(panel(surf, out, fog + [fair], 'powder', lip=0.009, depth=0.150, al=al, bl=[0.508, 0.532, 0.578, 0.602], seg=3, longest=0.25))
    p, n, ta, tb = spot(surf, 0, 0.556)
    hawse = plate(p + n * 0.0135, -ta, tb, rect(0.262, 0.078, 0.026), 0.014, 0.005, 'aluminium', [rect(0.182, 0.030, 0.0148)], back=False, seg=2)
    add(hawse, cup(surf, rect(0.186, 0.032, 0.015, (0, 0.556)), 0.0, 0.05, 'shell'))
    for x in (-0.113, 0.113):
        add(bolt(p + ta * x + n * 0.0135, n, 0.007, 0.005, 'steel_dark'))
    for x in (-0.70, 0.70):
        q, m, _, _ = spot(surf, x, 0.585)
        add(revolve([(0.0375, -0.004), (0.0375, 0.005), (0.033, 0.0065), (0.031, 0.004), (0.028, -0.014), (0.0, -0.018)], L.fine(20, 32), q, m, fins=['gloss_black', 'gloss_black', 'gloss_black', 'chrome', 'chrome']))
        node('light_head', revolve([(0.013, -0.018), (0.010, -0.010), (0.0, -0.007)], L.fine(10, 16), q, m, 'light'))
        node('glass', revolve([(0.032, 0.0045), (0.018, 0.0085), (0.0, 0.0098)], L.fine(16, 28), q, m, 'lens_clear'))
    for x in (-0.355, 0.355):
        shackle((x, 0.520, zf(np.array([x]), np.array([0.520]))[0]), -1)
    for x in (-0.80, 0.80):
        q, m, ta, tb = spot(surf, x, 0.628)
        for d in (-0.03, 0.03):
            add(washer_bolt(q + ta * d, m, 0.007, 0.005))
    cap = L.explicit(lambda x, z: np.full_like(x, 0.655), 'y')
    add(panel(cap, [(-0.90, -1.83), (0.90, -1.83), (0.90, -1.91), (0.50, -2.045), (-0.50, -2.045), (-0.90, -1.91)], fin='powder', lip=0, walls=False))


def eased(path):
    q = np.asarray(path, float)
    q = np.concatenate([[2 * q[0] - q[1]], q, [2 * q[-1] - q[-2]]])
    out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        for t in (0, 0.5):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [q[-2]]


def shackle(p, s):
    p = np.array(p, float)
    d = np.array([0, 0, s], float)
    tab = plate(p + d * 0.0, (1, 0, 0), (0, 1, 0), rect(0.026, 0.084, 0.006), 0.012, 0.003, 'powder', back=False)
    if s < 0:
        tab = plate(p + d * 0.010, (-1, 0, 0), (0, 1, 0), rect(0.070, 0.092, 0.010), 0.014, 0.003, 'powder', back=False)
    else:
        tab = plate(p + d * 0.010, (1, 0, 0), (0, 1, 0), rect(0.070, 0.092, 0.010), 0.014, 0.003, 'powder', back=False)
    ear = [(0.0, -0.028), (0.040, -0.028), (0.056, -0.012), (0.056, 0.012), (0.040, 0.028), (0.0, 0.028)]
    lug = panel(Plane(p + d * 0.006 + np.array([0.012 * s, 0, 0]), d, (0, 1, 0)), rnd(ear, 0.014), [circle(0.012, 10, (0.034, 0.0))], 'powder', lip=0.003, depth=0.024, back=True)
    c = p + d * 0.040
    bow = [c + np.array([x, y, 0]) + d * z for x, y, z in ((-0.030, 0, 0), (-0.032, -0.022, 0.004), (-0.036, -0.050, 0.010), (-0.028, -0.078, 0.014), (0, -0.092, 0.016), (0.028, -0.078, 0.014), (0.036, -0.050, 0.010), (0.032, -0.022, 0.004), (0.030, 0, 0))]
    add(tab, lug, tube(bow if L.LOD else eased(bow), 0.0085, 6, 'mark_white'))
    add(cylinder(0.0085, 0.092, c - np.array([0.046, 0, 0]), (1, 0, 0), 8, 0.002, 'steel_dark'))
    for x in (-0.031, 0.031):
        add(cylinder(0.0155, 0.017, c + np.array([x - 0.0085, 0, 0]), (1, 0, 0), 10, 0.003, 'mark_white'))
    for x in (-0.024, 0.024):
        add(bolt(p + d * 0.010 + np.array([x, 0.033, 0]), d, 0.006, 0.004))


def winch():
    y, z = 0.722, -1.994
    ax = (1, 0, 0)
    ridges = [(0.034, 0.0)]
    n = 5 if L.LOD else 11
    for i in range(n):
        x = 0.006 + 0.196 * i / n
        ridges += [(0.041, x), (0.0445, x + 0.098 / n * 0.9), (0.041, x + 0.196 / n * 0.92)]
    ridges.append((0.034, 0.208))
    add(revolve(ridges, L.fine(12, 16), (-0.104, y, z), ax, 'rope_white', smooth=80))
    for x in (-0.116, 0.104):
        add(cylinder(0.057, 0.012, (x, y, z), ax, 16, 0.003, 'cast'))
    motor = [(0.0, 0.0), (0.050, 0.0), (0.054, 0.004)]
    for i in range(4):
        motor += [(0.054, 0.016 + 0.032 * i), (0.050, 0.019 + 0.032 * i), (0.050, 0.028 + 0.032 * i), (0.054, 0.031 + 0.032 * i)]
    motor += [(0.054, 0.150), (0.048, 0.156), (0.0, 0.156)]
    add(revolve(motor, L.fine(14, 22), (0.116, y, z), ax, 'powder', smooth=50))
    add(revolve([(0.0, 0.0), (0.040, 0.0), (0.046, 0.006), (0.046, 0.030), (0.056, 0.034), (0.056, 0.110), (0.050, 0.118), (0.030, 0.120), (0.030, 0.128), (0.0, 0.128)], L.fine(14, 22), (-0.244, y, z), ax, 'powder', smooth=50))
    for dy, dz in ((0.052, -0.030), (0.052, 0.030)):
        add(cylinder(0.007, 0.232, (-0.116, y + dy, z + dz), ax, 6, 0.001, 'steel'))
    add(cbox((0.44, 0.012, 0.11), (0, 0.664, z), 0.003, 'powder'))
    rope = fillet([(0.02, y - 0.040, z - 0.018), (0.015, 0.650, -2.035), (0.0, 0.560, -2.045), (0.0, 0.556, -2.100)], 0.03, 3)
    add(tube(rope, 0.0052, 6, 'rope_white'))
    hook = [(0.0, 0.556, -2.092), (0.0, 0.552, -2.112), (0.0, 0.530, -2.122), (0.0, 0.508, -2.112), (0.0, 0.500, -2.096), (0.0, 0.508, -2.082)]
    add(cylinder(0.011, 0.020, (0, 0.556, -2.088), (0, 0, -1), 8, 0.002, 'steel_dark'))
    add(tube(fillet(hook, 0.02, 2), 0.0062, 6, 'mark_white'))


def bull_bar():
    path = fillet([(-0.425, 0.640, -2.015), (-0.410, 0.80, -2.045), (-0.355, 1.045, -2.022), (0.355, 1.045, -2.022), (0.410, 0.80, -2.045), (0.425, 0.640, -2.015)], 0.085, 5)
    add(tube(path, 0.0215, 10, 'powder', up=(0, 0, 1)))
    for s in (-1, 1):
        add(tube(fillet([(s * 0.402, 0.84, -2.044), (s * 0.402, 0.84, -1.96), (s * 0.440, 0.70, -1.90)], 0.04, 3), 0.014, 8, 'powder'))
        add(cbox((0.075, 0.014, 0.075), (s * 0.424, 0.668, -2.018), 0.003, 'powder'))
        for d in (-0.027, 0.027):
            add(bolt((s * 0.424 + d, 0.675, -2.018 - 0.026), (0, 1, 0), 0.006, 0.005))


def skid():
    def y(x, z):
        return 0.325 + 0.42 * soft_step(-1.66 - z, 0.03) + 0.0 * x
    surf = explicit(y, '-y')
    out = rnd([(-0.33, -1.955), (0.33, -1.955), (0.30, -1.36), (-0.30, -1.36)], 0.03)
    slots = [rect(0.026, 0.15, 0.0125, (x, -1.80)) for x in (-0.18, -0.09, 0, 0.09, 0.18)]
    add(panel(surf, out, slots, 'aluminium', lip=0.002, depth=0.007, bl=[-1.69, -1.66, -1.63], al=[-0.2, 0.2]))
    for x in (-0.26, 0.26):
        for z in (-1.90, -1.72, -1.52, -1.40):
            p, n, _, _ = spot(surf, x * (0.95 if z > -1.6 else 1.05), z)
            add(washer_bolt(p, n, 0.008, 0.005))


def grille():
    mask = sunk(S.lower, 0.028)
    cy = 0.8785
    holes = [circle(0.119, L.fine(36, 56), (s * 0.585, V(cy))) for s in (-1, 1)]
    mouth = rect(0.846, 0.206, 0.022, (0, V(cy)))
    al = [s * v for s in (-1, 1) for v in (0.2, 0.435, 0.72, 0.742, 0.755)] + [0]
    add(panel(mask, B.brace(*B.GRILLE, g=0.002), holes + [mouth], 'gloss_black', lip=0.002, depth=0.022, al=al, bl=[V(cy)], longest=0.12))
    xs = np.linspace(-0.424, 0.424, 5 if L.LOD else 9)
    x0, z0, nx, nz = S.plan(xs)
    n = 6
    for i in range(n):
        y = cy - 0.103 + 0.206 * (i + 0.5) / n
        sec = [(-0.004, -0.0075), (0.0, -0.004), (0.0, 0.004), (-0.004, 0.0075), (-0.040, 0.0025), (-0.040, -0.0045)]
        rings = [[(x + a * d, y + h, z + b * d) for d, h in sec] for x, z, a, b in zip(x0 - nx * 0.0335, z0 - nz * 0.0335, nx, nz)]
        add(orient(loft(rings, 'powder', ring=True, caps=False, angle=50), (0, 0, -1)))
    if not L.LOD:
        for x in np.linspace(-0.39, 0.39, 14):
            z = float(np.interp(abs(x), S.PX[:40], S.PZ[:40]))
            add(L.slab((0.004, 0.206, 0.020), (x, cy, z + 0.066), 'plastic_smooth'))
    add(panel(sunk(S.lower, 0.088), rect(0.95, 0.23, 0.01, (0, V(cy))), fin='shell', lip=0, walls=False, longest=0.2))
    add(cup(S.lower, mouth, 0.045, 0.088, 'shell', floor=False, longest=0.2))
    badge(cy)


def badge(cy):
    o = np.array([0, cy, S.FRONT + 0.010])
    a, b = (-1, 0, 0), (0, 1, 0)
    n = np.array([0, 0, -1.0])
    add(plate(o, a, b, rect(0.158, 0.158, 0.036), 0.050, 0.004, 'gloss_black', back=False, seg=2))
    outer = rect(0.150, 0.150, 0.033)
    add(panel(Plane(o + n * 0.0012, a, b), outer, [L.inset(L.ccw(outer), 0.0028)[0]], 'chrome', lip=0.0006, depth=0.002))
    add(L.logo(0.104, o, a, b, 0.0035, 0.0007, 'mark_white', bar=True, steps=2))


def headlight(s):
    p, n, ta, tb = spot(S.lower, s * 0.585, V(0.8785))
    o = p - n * 0.028
    seg = L.fine(32, 56)
    add(revolve([(0.1215, -0.004), (0.1215, 0.011), (0.1185, 0.0145), (0.110, 0.0150), (0.1068, 0.012), (0.1068, 0.0)], seg, o, n, 'gloss_black'))
    node('light_ring', revolve([(0.1062, 0.002), (0.1062, 0.0115), (0.1045, 0.0138), (0.0965, 0.0138), (0.0948, 0.0115), (0.0948, 0.002)], seg, o, n, 'light', smooth=60))
    bowl = [(0.0945, 0.0110), (0.0900, 0.0060), (0.0900, -0.0040), (0.0830, -0.0150), (0.0660, -0.0300), (0.0480, -0.0350)]
    add(revolve(bowl, L.fine(24, 40), o, n, fins=['steel_dark', 'gloss_black', 'chrome', 'chrome', 'steel_dark'], smooth=60))
    add(revolve([(0.0520, -0.0350), (0.0520, -0.0100), (0.0495, -0.0070), (0.0450, -0.0085), (0.0430, -0.0140)], L.fine(22, 40), o, n, 'chrome', smooth=30))
    node('light_head', revolve([(0.0435, -0.0130), (0.0400, -0.0020), (0.0310, 0.0060), (0.0170, 0.0110), (0.0, 0.0125)], L.fine(18, 32), o, n, 'light', smooth=70))
    m = np.stack([ta, tb, n], 1)
    for d in (-1, 1):
        c = o + ta * d * 0.0715 - n * 0.008
        add(cbox((0.040, 0.020, 0.026), c, 0.003, 'plastic_smooth', rot=m))
        node('light_head', cbox((0.030, 0.0050, 0.004), c + n * 0.0135, 0.0012, 'light', rot=m))
    if not L.LOD:
        for k in range(18):
            a = 2 * math.pi * (k + 0.5) / 18
            if abs(math.sin(a)) < 0.24:
                continue
            e = ta * math.cos(a) + tb * math.sin(a)
            r = np.stack([e, np.cross(n, e), n], 1)
            add(L.slab((0.026, 0.0016, 0.012), o + e * 0.075 - n * 0.017, 'steel_dark', rot=r @ rotation('y', -0.62)))
    node('glass', revolve([(0.1062, 0.0130), (0.0900, 0.0185), (0.0560, 0.0240), (0.0, 0.0268)], L.fine(24, 40), o, n, 'lens_clear', smooth=60))


def blink_front(s):
    half, y0, y1 = B.GRILLE
    ym = (y0 + y1) / 2
    w = half - 0.013
    pts = [(w - 0.004, y0 + 0.052, 0), (w, ym - 0.036, 0.022), (w + 0.031, ym - 0.004, 0.006), (w + 0.031, ym + 0.004, 0.006), (w, ym + 0.036, 0.022), (w - 0.004, y1 - 0.052, 0)]
    path = S.rnd_open(pts, 20)
    path = np.stack([path[:, 0] * s, V(path[:, 1])], 1)
    node('light_blink_r' if s > 0 else 'light_blink_l', panel(sunk(S.lower, 0.020), ribbon(path, 0.0085), fin='light', lip=0.0015, depth=0.008))


def side_blink(s):
    name = 'light_blink_r' if s > 0 else 'light_blink_l'
    p = plate((s * 0.8305, 0.965, -0.775), (0, 0, -s), (0, 1, 0), rect(0.070, 0.020, 0.008), 0.006, 0.0018, 'light', back=False)
    q, n, ta, tb = spot(S.side, -0.765, V(0.968))
    q = q * [s, 1, 1]
    add(plate(q + np.array([s * 0.004, 0, 0]), (0, 0, -s), (0, 1, 0), rect(0.084, 0.030, 0.012), 0.008, 0.002, 'gloss_black', back=False))
    node(name, plate(q + np.array([s * 0.0075, 0, 0]), (0, 0, -s), (0, 1, 0), rect(0.070, 0.017, 0.007), 0.006, 0.0018, 'light', back=False))


def tail(s):
    u1 = S.U_END - 0.690
    u0 = u1 - 0.112
    v0 = V(0.854)

    def surf(a, b):
        p, n = S.lower(np.asarray(a, float) + u0, np.asarray(b, float) + v0)
        return p, n
    side = lambda q: q if s > 0 else q.mirror()
    al = [0.012 * i for i in range(1, 9)]
    hole = [(a - u0, b - v0) for a, b in B.lamp_outline()]
    add(side(cup(surf, hole, 0.012, 0.022, 'gloss_black', al=al)))
    path = S.rnd_open([(0.101, 0.141, 0), (0.057, 0.141, 0.024), (0.057, 0.030, 0.020), (0.0335, 0.0035, 0.004), (0.0335, -0.0035, 0.004), (0.057, -0.030, 0.020), (0.057, -0.141, 0.024), (0.101, -0.141, 0)], 18)
    node('light_tail', side(panel(sunk(surf, 0.0085), ribbon(path, 0.0125), fin='light', lip=0.002, depth=0.012, al=al, longest=0.05)))
    for a, b in ((0.036, 0.118), (-0.118, -0.036)):
        n = 1 if L.LOD else 5
        for k in range(n):
            h = (b - a) / n
            c = a + h * (k + 0.5)
            p, m, ta, tb = spot(surf, 0.0885, c)
            node('light_brake', side(cbox((0.026, h - 0.0028, 0.008), p - m * 0.0165, 0.002, 'light', rot=np.stack([ta, tb, np.cross(ta, tb)], 1))))
    node('light_reverse', side(panel(sunk(surf, 0.0125), rect(0.026, 0.050, 0.006, (0.0885, 0)), fin='light', lip=0.002, depth=0.008)))
    name = 'light_blink_r' if s > 0 else 'light_blink_l'
    for a, b in ((0.030, 0.143), (-0.143, -0.030)):
        node(name, side(panel(sunk(surf, 0.0105), rect(0.015, b - a, 0.005, (0.0185, (a + b) / 2)), fin='light', lip=0.002, depth=0.010, al=[0.014, 0.018, 0.023])))
    node('glass', side(panel(sunk(surf, 0.0020), [(a, b) for a, b in L.inset(L.ccw(hole), 0.0008)[0]], fin='lens_smoke', lip=0.0012, depth=0.006, al=al)))


def flaps():
    for z, y0, y1, logo in ((-0.728, 0.225, 0.470, False), (1.806, 0.225, 0.560, True)):
        for s in (-1, 1):
            o = (s * 0.815, (y0 + y1) / 2, z)
            add(plate(o, (1, 0, 0), (0, 1, 0), rect(0.280, y1 - y0, 0.018), 0.008, 0.002, 'rubber', longest=0.2))
            if logo:
                add(L.logo(0.150, (s * 0.815, y0 + 0.085, z), (1, 0, 0), (0, 1, 0), 0.0015, 0, 'mark_white', steps=1))
                add(cbox((0.270, 0.028, 0.006), (s * 0.815, y1 - 0.030, z + 0.003), 0.0015, 'steel'))


def steps():
    zs = [-0.655, -0.615, -0.30, 0.0, 0.30, 0.615, 0.655]
    rings = []
    for z in zs:
        k = 0.030 if abs(z) > 0.64 else 0.0
        sec = rnd([(0.800, 0.398 + k * 0.4, 0.010), (0.930 - k, 0.398 + k * 0.4, 0.022), (0.958 - k, 0.428, 0.020), (0.946 - k, 0.462 - k * 0.2, 0.012), (0.800, 0.462 - k * 0.2, 0.010)], step=-2)
        rings.append([(x, y, z) for x, y in sec])
    p = orient(loft(rings, 'powder', ring=True, caps=True, angle=40), (1, 0, 0))
    pads = []
    for z in (-0.33, 0.33):
        pads.append(cbox((0.108, 0.008, 0.50), (0.874, 0.464, z), 0.0025, 'rubber'))
        if not L.LOD:
            for i in range(6):
                pads.append(L.slab((0.006, 0.004, 0.485), (0.829 + 0.018 * i, 0.4685, z), 'aluminium' if i in (0, 5) else 'rubber'))
    arms = [tube([(0.82, 0.425, z), (0.60, 0.44, z), (0.40, 0.53, z)], 0.018, 6, 'powder', caps=False) for z in (-0.45, 0.0, 0.45)]
    add(both(p, pads, arms))


def hinges():
    parts = []
    z0 = B.DOOR[0] - B.GAP / 2
    for y in (0.640, 0.930):
        p, n, ta, tb = spot(S.side, z0, V(y))
        m = np.stack([ta, tb, -n], 1)
        parts.append(cylinder(0.0095, 0.084, p + n * 0.012 - tb * 0.042, tb, 10, 0.002, 'powder'))
        for d, w in ((-0.036, 0.056), (0.050, 0.086)):
            q, nn, _, _ = spot(S.side, z0 + d, V(y))
            parts.append(cbox((w, 0.052, 0.011), q + nn * 0.0045, 0.003, 'powder', rot=m))
            for e in (-0.32, 0.32):
                parts.append(washer_bolt(q + ta * e * w + nn * 0.0098, nn, 0.0058, 0.0035))
    add(both(parts))


def handle(surf, a, b, w, h, flip):
    p, n, ta, tb = spot(surf, a, b)
    m = np.stack([ta, tb, np.cross(ta, tb)], 1)
    out = n
    parts = [rbox((w * 0.90, 0.026, 0.013), p + out * 0.006 - tb * 0.004, 0.006, 2, 'powder', rot=m)]
    parts.append(cbox((0.022, 0.030, 0.034), p - ta * flip * w * 0.40 - out * 0.008, 0.004, 'powder', rot=m))
    parts.append(cylinder(0.0125, 0.024, p + ta * flip * w * 0.37 - out * 0.010 - tb * 0.002, out, 14, 0.002, 'chrome'))
    parts.append(cbox((0.030, 0.034, 0.024), p + ta * flip * w * 0.37 - out * 0.012, 0.004, 'powder', rot=m))
    return parts


def handles():
    c = (0.28, V(0.961))
    parts = [cup(S.side, B.grip_outline(), 0.010, 0.034, 'plastic_smooth')]
    parts += handle(S.side, *c, 0.158, 0.05, 1)
    add(both(parts))


def mirror():
    y = 1.205
    zc = float(B.pillar_z(np.array([y]))[0]) + 0.085
    p, n, ta, tb = spot(S.cabin, zc, y)
    sail = rnd([(zc - 0.052, 1.166), (zc + 0.072, 1.166), (zc + 0.072, 1.200), (zc + 0.030, 1.300)], 0.014)
    parts = [panel(sunk(S.cabin, -0.002), sail, fin='plastic_smooth', lip=0.003, depth=0.012)]
    parts.append(tube(fillet([p - n * 0.01, p + n * 0.055 + np.array([0, -0.004, -0.010]), p + n * 0.125 + np.array([0, 0.022, -0.020])], 0.05, 4), 0.0165, 8, 'plastic_smooth'))
    c = np.array([0.968, 1.262, zc - 0.022])

    def warp(v):
        t = np.clip(v[:, 2] / 0.055, -1, 1)
        v[:, 0] *= 1 - 0.10 * np.clip(-t, 0, 1)
        v[:, 1] *= 1 - 0.12 * np.clip(-t, 0, 1)
        return v
    r = rotation('y', math.radians(-6))
    parts.append(rbox((0.186, 0.216, 0.105), c, 0.030, 3, 'plastic', rot=r, warp=warp))
    f = r @ np.array([0, 0, 1.0])
    a = r @ np.array([1.0, 0, 0])
    q = c + f * 0.0525
    parts.append(panel(Plane(q + f * 0.0005, a, (0, 1, 0)), rect(0.156, 0.186, 0.020), [rect(0.146, 0.176, 0.017)], 'gloss_black', lip=0.001, depth=0.003))
    parts.append(panel(Plane(q + f * 0.0002, a, (0, 1, 0)), rect(0.147, 0.177, 0.017), fin='mirror', lip=0, walls=False))
    add(both(parts))
    for s in (-1, 1):
        m = [plate(c * [s, 1, 1] - f * [s, 1, 1] * 0.0530 + np.array([s * 0.02, 0.055, 0]), (-1, 0, 0), (0, 1, 0), rect(0.090, 0.010, 0.004), 0.004, 0.001, 'light', back=False)]
        node('light_blink_r' if s > 0 else 'light_blink_l', m)


def snorkel():
    ysamp = [1.125, 1.25, 1.40, 1.55, 1.68]
    xc, zc = B.screen_corner(np.array(ysamp))
    pts = [np.array([0.846, 0.965, -0.985]), np.array([0.858, 1.045, -0.965])]
    pts += [np.array([x + 0.040, y, z + 0.022]) for x, y, z in zip(xc, ysamp, zc)]
    top = pts[-1] + np.array([-0.006, 0.105, 0.045])
    pts.append(top)
    path = fillet(pts, 0.12, 4)
    rings = []
    for i, p in enumerate(path):
        t = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        a = unit(np.cross(t, [1, 0, 0]))
        a = a if a[2] < 0 else -a
        b = unit(np.cross(a, t))
        b = b if b[0] > 0 else -b
        sec = rnd([(-0.040, -0.024), (0.040, -0.024), (0.034, 0.026), (-0.034, 0.026)], 0.013, -2)
        rings.append([p + a * u + b * v for u, v in sec])
    add(orient(loft(rings, 'plastic', ring=True, caps=True, angle=45), (1, 0, 0)))
    base = rnd([(-1.070, V(0.925)), (-0.900, V(0.925)), (-0.900, V(1.015)), (-1.070, V(1.015))], 0.022)
    add(panel(sunk(S.side, -0.016), base, fin='plastic', lip=0.008, depth=0.020, seg=2))
    for z in (-1.052, -0.918):
        for y in (0.942, 0.998):
            q, n, _, _ = spot(S.side, z, V(y))
            add(washer_bolt(q + n * 0.016, n, 0.0055, 0.004))
    head = top + np.array([0.0, 0.050, -0.022])

    def warp(v):
        t = (v[:, 2] + 0.075) / 0.15
        v[:, 1] += -0.020 * t * (v[:, 1] > 0)
        v[:, 0] *= 1 - 0.16 * t
        return v
    add(rbox((0.112, 0.105, 0.150), head, 0.022, 3, 'plastic', warp=warp))
    f = head + np.array([0, 0.0, -0.0752])
    add(panel(Plane(f, (-1, 0, 0), (0, 1, 0)), rect(0.090, 0.080, 0.012), fin='shell', lip=0, walls=False))
    for k in range(5):
        add(cbox((0.090, 0.0045, 0.010), f + np.array([0, -0.028 + 0.014 * k, -0.002]), 0.001, 'plastic_smooth'))
    for i in (3, 5):
        q = pts[i]
        add(cbox((0.050, 0.020, 0.090), q + np.array([-0.020, 0, 0.010]), 0.004, 'powder', rot=rotation('x', -0.45)))


RACK = dict(x=0.650, z0=-0.405, z1=1.615, y=1.842, top=1.912)


def rack():
    r = RACK
    corner = 0.085
    loop = rnd([(-r['x'], r['z0']), (r['x'], r['z0']), (r['x'], r['z1']), (-r['x'], r['z1'])], corner, 22)
    for y, rad in ((r['top'], 0.0145), (r['y'], 0.0125)):
        add(tube([(x, y, z) for x, z in loop], rad, 8, 'powder', closed=True, up=(0, 1, 0)))
    for z in np.linspace(r['z0'] + 0.13, r['z1'] - 0.13, 6):
        for s in (-1, 1):
            add(tube([(s * r['x'], r['y'], z), (s * r['x'], r['top'], z)], 0.0085, 6, 'powder', caps=False))
    for x in (-0.38, 0.0, 0.38):
        for z in (r['z0'], r['z1']):
            add(tube([(x, r['y'], z), (x, r['top'], z)], 0.0085, 6, 'powder', caps=False))
    for z in np.linspace(r['z0'] + 0.17, r['z1'] - 0.17, 8):
        add(cbox((2 * r['x'] - 0.01, 0.016, 0.062), (0, r['y'], z), 0.004, 'powder'))
    for x in (-0.47, 0.47):
        add(cbox((0.034, 0.030, r['z1'] - r['z0'] - 0.10), (x, r['y'] - 0.022, (r['z0'] + r['z1']) / 2), 0.004, 'powder'))
    for z in (-0.20, 0.60, 1.40):
        for s in (-1, 1):
            foot = [(0.500, 1.832), (0.700, 1.822), (0.752, 1.735), (0.752, 1.690), (0.744, 1.690), (0.742, 1.730), (0.694, 1.812), (0.500, 1.820)]
            poly = [(s * x, y) for x, y in foot]
            add(panel(Plane((0, 0, z + 0.027), (1, 0, 0), (0, 1, 0)), poly, fin='powder', lip=0.0015, depth=0.054, back=True))
            add(washer_bolt((s * 0.7535, 1.712, z), (s, 0, 0), 0.007, 0.005))
    light_bar()


def light_bar():
    y, z, w, h = 1.905, -0.500, 1.060, 0.078
    add(rbox((w, h, 0.060), (0, y, z + 0.012), 0.010, 2, 'powder'))
    n = 11
    if not L.LOD:
        for k in range(16):
            add(L.slab((0.004, h - 0.016, 0.014), (-w / 2 + 0.04 + (w - 0.08) * k / 15, y, z + 0.047), 'powder'))
    face = Plane((0, y, z - 0.0185), (-1, 0, 0), (0, 1, 0))
    cell = (w - 0.034) / n
    holes = [circle(cell * 0.452, 10, (-w / 2 + 0.017 + cell * (i + 0.5), 0)) for i in range(n)]
    add(panel(face, rect(w - 0.006, h - 0.006, 0.008), holes, 'gloss_black', lip=0.001, depth=0.004))
    for i in range(n):
        x = -(-w / 2 + 0.017 + cell * (i + 0.5))
        c = (x, y, z - 0.0185)
        add(revolve([(cell * 0.452, -0.001), (cell * 0.40, -0.012), (cell * 0.12, -0.024)], 10, c, (0, 0, -1), 'chrome', smooth=60))
        node('light_bar', revolve([(cell * 0.150, -0.024), (cell * 0.11, -0.0175), (0, -0.0155)], 6, c, (0, 0, -1), 'light', smooth=70))
    node('glass', panel(Plane((0, y, z - 0.0225), (-1, 0, 0), (0, 1, 0)), rect(w - 0.008, h - 0.008, 0.008), fin='lens_clear', lip=0.002, depth=0.004))
    for s in (-1, 1):
        x = s * (w / 2 + 0.006)
        add(plate((x, y - 0.012, z + 0.012), (0, 0, -s), (0, 1, 0), rnd([(-0.030, 0.036), (-0.030, -0.080), (0.030, -0.080), (0.030, 0.036)], 0.012), 0.006, 0.0015, 'powder'))
        add(washer_bolt((x + s * 0.0001, y, z + 0.012), (s, 0, 0), 0.0075, 0.005))
        add(cbox((0.012, 0.020, 0.130), (s * (w / 2 + 0.004), y - 0.080, z + 0.060), 0.003, 'powder'))


def wordmark():
    size = 0.1360
    left = -0.622
    for body, y in (('LUCAS', 0.905), ('LIMA', 0.782)):
        t = text_mesh(body, size, (left, y, 0), (1, 0, 0), (0, 1, 0), 0.0060, 0.0010, 'mark_white', align='LEFT', res=2)
        add(wrap(t, S.back))
    add(wrap(panel(Plane((0, 0, 0.0035), (1, 0, 0), (0, 1, 0)), rect(0.012 * 0 + 0.420, 0.0055, 0.0026, (left + 0.216, 0.714)), fin='mark_white', lip=0.0008, depth=0.0035), S.back))


def gate():
    x = -0.560
    y = 1.055
    p, n, ta, tb = spot(S.back, x, y)
    add(plate(p + n * 0.004, ta, tb, rect(0.150, 0.062, 0.016), 0.008, 0.003, 'plastic_smooth', back=False))
    add(plate(p + n * 0.0046, ta, tb, rect(0.112, 0.040, 0.012, (-0.012, 0)), 0.001, 0.0, 'shell', back=False))
    add(rbox((0.104, 0.022, 0.012), p + n * 0.013 - ta * 0.012, 0.005, 2, 'powder', rot=np.stack([ta, tb, n], 1)))
    add(cylinder(0.0115, 0.012, p + n * 0.004 + ta * 0.058, n, 14, 0.002, 'chrome'))
    for y in (0.780, 1.000, 1.560):
        gx = float(B.gate_x(np.array([y]))[0]) + 0.003
        p, n, ta, tb = spot(S.back, gx, y)
        m = np.stack([ta, tb, n], 1)
        add(cylinder(0.010, 0.080, p + n * 0.012 - tb * 0.040, tb, 10, 0.002, 'powder'))
        if y < 1.4:
            add(cbox((0.080, 0.052, 0.010), p - ta * 0.050 + n * 0.005, 0.003, 'powder', rot=m))
            for d in (-0.072, -0.030):
                add(washer_bolt(p + ta * d + n * 0.010, n, 0.006, 0.0035))
        else:
            add(cbox((0.040, 0.046, 0.010), p - ta * 0.026 + n * 0.005, 0.003, 'powder', rot=m))
    c = SPARE
    for y in (0.86, 1.14):
        q0, n0, _, _ = spot(S.back, 0.640, y)
        q1, _, _, _ = spot(S.back, c[0] - 0.02, y)
        add(tube(fillet([q0 + n0 * 0.012, q0 + n0 * 0.040 - np.array([0.05, 0, 0]), q1 + n0 * 0.040], 0.03, 3), 0.0165, 8, 'powder'))
    p, n, _, _ = spot(S.back, c[0], c[1])
    add(cbox((0.11, 0.36, 0.030), (c[0], c[1], p[2] + 0.030), 0.006, 'powder'))
    add(cylinder(0.085, 0.110, (c[0], c[1], p[2] + 0.030), (0, 0, 1), 20, 0.004, 'powder'))
    q, n, ta, tb = spot(S.back, 0.0, 1.6315)
    bar = rect(0.360, 0.016, 0.007)
    add(plate(q + n * 0.010, ta, tb, rect(0.385, 0.030, 0.012), 0.014, 0.004, 'gloss_black', back=False, seg=2))
    node('light_brake', plate(q + n * 0.0135, ta, tb, bar, 0.006, 0.0015, 'light', back=False))


SPARE = (0.232, 1.015, 2.012)
PLATE = (-0.270, 0.5565)


def bumper_rear():
    def zr(x, y):
        return 1.982 - 0.34 * soft_step(np.abs(x) - 0.60, 0.03) - 0.16 * soft_step(y - 0.600, 0.010) - 0.35 * soft_step(0.505 - y, 0.010)
    surf = explicit(zr, 'z')
    out = rnd([(-0.905, 0.565, 0.02), (-0.70, 0.462, 0.05), (0.70, 0.462, 0.05), (0.905, 0.565, 0.02), (0.905, 0.632, 0.014), (-0.905, 0.632, 0.014)])
    hole = rect(0.424, 0.136, 0.012, PLATE)
    al = sorted([s * v for s in (-1, 1) for v in (0.3, 0.57, 0.60, 0.63, 0.80)])
    add(panel(surf, out, [hole], 'powder', lip=0.009, depth=0.150, al=al, bl=[0.495, 0.515, 0.590, 0.610], seg=3, longest=0.25))
    add(cup(surf, hole, 0.006, 0.026, 'powder', longest=0.1))
    q = np.array([PLATE[0], PLATE[1], 1.982 - 0.020])
    face = rect(0.400, 0.1165, 0.009)
    node('light_plate', panel(Plane(q, (1, 0, 0), (0, 1, 0)), face, fin='light', lip=0.0015, depth=0.004))
    rim = L.inset(L.ccw(face), 0.0035)[0]
    add(panel(Plane(q + np.array([0, 0, 0.0012]), (1, 0, 0), (0, 1, 0)), rim, [L.inset(rim, 0.0032)[0]], 'mark_black', lip=0.0004, depth=0.0012))
    add(text_mesh('LL 3D', 0.118, q + np.array([0.018, -0.002, 0]), (1, 0, 0), (0, 1, 0), 0.0022, 0.0, 'mark_black', res=2, spacing=1.08))
    add(L.logo(0.040, q + np.array([-0.166, 0, 0]), (1, 0, 0), (0, 1, 0), 0.0020, 0.0, 'mark_black', steps=1))
    for x in (PLATE[0] - 0.11, PLATE[0] + 0.11):
        add(cbox((0.060, 0.016, 0.018), (x, PLATE[1] + 0.0665, 1.980), 0.003, 'plastic_smooth'))
        node('light_plate', cbox((0.044, 0.004, 0.010), (x, PLATE[1] + 0.0575, 1.980), 0.001, 'light'))
    for x in (-0.575, 0.575):
        shackle((x, 0.548, zr(np.array([x]), np.array([0.548]))[0]), 1)
    cap = explicit(lambda x, z: np.full_like(x, 0.6235), 'y')
    add(panel(cap, [(-0.88, 1.80), (0.88, 1.80), (0.88, 1.875), (0.60, 1.965), (-0.60, 1.965), (-0.88, 1.875)], fin='powder', lip=0, walls=False))
    pads = [rect(0.36, 0.060, 0.012, (s * 0.44, 1.918)) for s in (-1, 1)]
    for r in pads:
        add(panel(explicit(lambda x, z: np.full_like(x, 0.628), 'y'), r, fin='rubber', lip=0.002, depth=0.005))
    add(cbox((0.075, 0.075, 0.24), (0, 0.432, 1.890), 0.005, 'powder'))
    add(panel(Plane((0, 0.432, 2.0102), (1, 0, 0), (0, 1, 0)), rect(0.052, 0.052, 0.004), fin='shell', lip=0, walls=False))


def exhaust():
    path = fillet([(0.52, 0.415, 1.55), (0.60, 0.415, 1.72), (0.605, 0.405, 1.93), (0.605, 0.385, 2.005)], 0.08, 4)
    add(tube(path, 0.030, 14, 'exhaust', caps=False))
    d = unit(path[-1] - path[-2])
    add(revolve([(0.033, -0.09), (0.036, -0.085), (0.036, -0.002), (0.0345, 0.0), (0.0315, 0.0), (0.030, -0.003), (0.030, -0.07)], 18, path[-1], d, fins=['chrome', 'chrome', 'chrome', 'chrome', 'chrome', 'shell']))
    add(revolve([(0.030, -0.07), (0.0, -0.07)], 12, path[-1], d, 'shell'))


def antenna():
    base = np.array([-0.700, 1.725, 1.560])
    x, z = base[0], base[2]
    y = float(S.roof_y(np.array([x]), np.array([z]))[0])
    o = np.array([x, y, z])
    n = S.roof([x], [z])[1][0]
    up = unit(np.array([-0.05, 1, 0.10]))
    add(revolve([(0.022, -0.004), (0.022, 0.006), (0.017, 0.012), (0.012, 0.020), (0.010, 0.034), (0, 0.034)], 14, o, up, 'plastic_smooth'))
    p = o + up * 0.034
    whip = [revolve([(0.0052, 0.0), (0.0072, 0.008), (0.0060, 0.014), (0.0076, 0.021), (0.0060, 0.027), (0.0076, 0.034), (0.0060, 0.040), (0.0070, 0.047), (0.0040, 0.060)], 8, fin='steel_dark', smooth=40)]
    hs = [0.055, 0.075, 0.20, 0.35, 0.50, 0.65, 0.80, 0.93]
    whip.append(tube([(0, h, 0) for h in hs], [0.0050, 0.0040, 0.0036, 0.0032, 0.0028, 0.0024, 0.0020, 0.0017], 5, 'plastic_smooth'))
    whip.append(L.revolve([(0.0, 0.925), (0.0050, 0.927), (0.0068, 0.934), (0.0050, 0.941), (0, 0.943)], 8, fin='mark_white', smooth=80))
    u, v, w = L.frame_of(up)
    node('antenna', whip, pivot=p, rot=np.stack([np.cross(up, [0, 0, 1]) / np.linalg.norm(np.cross(up, [0, 0, 1])), up, np.cross(np.cross(up, [0, 0, 1]) / np.linalg.norm(np.cross(up, [0, 0, 1])), up)], 1))


WIPERS = {'wiper_l': (-0.460, 0.48), 'wiper_r': (0.110, 0.46)}
BLADE = [(-0.0014, 0.0004), (0.0014, 0.0004), (0.0016, 0.0076), (0.0076, 0.0084), (0.0068, 0.0114), (-0.0008, 0.0160), (-0.0072, 0.0102), (-0.0072, 0.0082), (-0.0016, 0.0076)]
BAR = [(-1, -0.45), (-0.62, -1), (0.62, -1), (1, -0.45), (1, 0.45), (0.62, 1), (-0.62, 1), (-1, 0.45)]


def glass_depth(o, m, x, y):
    k = 0.0
    for _ in range(12):
        w = o + m @ np.array([x, y, k])
        k += (float(S.screen_z(w[0], w[1])) + 0.006 - w[2]) / m[2, 2]
    return k


def wipers():
    for name, (x, blade) in WIPERS.items():
        p, n, ta, tb = spot(S.screen, x, 1.150)
        if ta[0] < 0:
            ta = -ta
        if tb[1] < 0:
            tb = -tb
        m = np.stack([ta, tb, np.cross(ta, tb)], 1)
        o = p + n * 0.012
        depth = lambda r: glass_depth(o, m, r, 0.012)
        c = blade * 0.55
        rings = []
        for k, wide in ((-0.5, 0.5), (-0.485, 1), (-0.3, 1), (-0.1, 1), (0.1, 1), (0.3, 1), (0.485, 1), (0.5, 0.5)):
            r = c + k * blade
            rings.append([(r, 0.012 + u * wide, depth(r) - h * (0.55 + 0.45 * wide)) for u, h in BLADE])
        parts = [loft(rings, 'plastic', angle=35)]
        rise = depth(c) - 0.0215
        bar = [(-0.012, 0.0, -0.0050, 0.0070, 0.0035), (-0.006, 0.0, -0.0060, 0.0098, 0.0050), (0.062, 0.004, -0.0075, 0.0082, 0.0046), (0.074, 0.005, -0.0068, 0.0056, 0.0028), (c - 0.030, 0.011, rise, 0.0046, 0.0020), (c + 0.016, 0.012, rise + 0.001, 0.0044, 0.0020)]
        parts.append(loft([[(r, y + u * w, z + v * t) for u, v in BAR] for r, y, z, w, t in bar], 'plastic_smooth', angle=50))
        parts.append(cbox((0.050, 0.0180, 0.0100), (c, 0.012, depth(c) - 0.0170), 0.0028, 'plastic_smooth'))
        parts.append(revolve([(0.0125, -0.013), (0.0140, 0.004), (0.0130, 0.0115), (0.0085, 0.0145), (0, 0.0152)], 14, (0, 0, 0), (0, 0, -1), 'plastic_smooth'))
        for q in parts:
            outward(q)
        node(name, *parts, pivot=o, rot=m)


def outward(p):
    tri = np.concatenate([p.f[:, [0, 1, 2]], p.f[p.f[:, 3] >= 0][:, [0, 2, 3]]])
    a, b, c = (p.v[tri[:, k]] for k in range(3))
    if (a * np.cross(b, c)).sum() < 0:
        p.flip()
    return p


def hood_details():
    for s in (-1, 1):
        for z, y in ((-1.80, 1.118),):
            p, n, ta, tb = spot(S.hood, s * 0.600, 0.86)
            m = np.stack([np.cross(n, tb), n, tb], 1)
            add(cbox((0.030, 0.012, 0.090), p + n * 0.007, 0.004, 'rubber', rot=m))
            add(cbox((0.040, 0.009, 0.030), p + n * 0.004 + tb * 0.040, 0.003, 'steel_dark', rot=m))
            add(cbox((0.040, 0.009, 0.026), p + n * 0.004 - tb * 0.044, 0.003, 'steel_dark', rot=m))
    for s in (-1, 1):
        p, n, ta, tb = spot(S.hood, s * 0.30, 0.10)
        add(revolve([(0.010, 0), (0.010, 0.005), (0.006, 0.009), (0, 0.009)], 10, p, n, 'plastic_smooth'))


def flares():
    for front in (True, False):
        add(both(flare(front)))


def lamps():
    for s in (-1, 1):
        headlight(s)
        blink_front(s)
        side_blink(s)


def tails():
    for s in (-1, 1):
        tail(s)


def build():
    L.run(flares, bumper_front, winch, bull_bar, skid, grille, lamps, tails, flaps, steps, hinges, handles, mirror, snorkel, rack, wordmark, gate, bumper_rear, exhaust, antenna, wipers, hood_details)
