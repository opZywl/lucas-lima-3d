import math
import numpy as np
import car_lib as L
from car_lib import add, both, circle, join, loft, panel, plate, rect, revolve, rnd, sunk, tube, unit, bolt, Plane
import car_shape as S
from car_shape import V, V_in

GAP = 0.006
STRIPE = [(V(1.036), V(1.047), 'stripe_white'), (V(1.0265), V(1.0300), 'stripe_white')]
STRIPE_LINES = [V(1.036), V(1.047), V(1.0265), V(1.0300)]
BL = sorted([v for v in S.V_LINES if abs(v - V(1.0)) > 1e-6] + [V(0.97)] + STRIPE_LINES)
AL = S.Z_LINES
DOOR = (-0.658, 0.420)
DOOR_TOP = 1.652
SCREEN_EDGE, PILLAR_BACK = 0.088, 0.066
GATE_EDGE, REAR_SIDE = 0.075, 0.075
ys = np.linspace


def screen_corner(y):
    y = np.asarray(y, float)
    x = np.full_like(y, 0.76)
    for _ in range(12):
        z = S.screen_z(x, y)
        x = S.cabin_x(z, y)
    return x, z


def rear_corner(y):
    y = np.asarray(y, float)
    x = np.full_like(y, 0.74)
    for _ in range(12):
        z = S.back_z(x, y)
        x = S.cabin_x(z, y)
    return x, z


def pillar_z(y):
    return screen_corner(y)[1] + PILLAR_BACK


def gate_x(y):
    y = np.asarray(y, float)
    x = rear_corner(np.maximum(y, S.BELT))[0] - GATE_EDGE
    return np.minimum(x, 0.672)


def corner_strip(levels, front):
    rings = []
    for y in levels:
        xc, zc = (screen_corner if front else rear_corner)(np.array([y]))
        xc, zc = xc[0], zc[0]
        t = 0.045
        s = 1 if front else -1
        surf = S.screen_z if front else S.back_z
        edge = SCREEN_EDGE if front else GATE_EDGE - GAP
        back = PILLAR_BACK if front else REAR_SIDE - GAP
        x0 = xc - edge
        pts = [(x0, surf(np.array([x0]), np.array([y]))[0])]
        x1 = xc - t
        p1 = np.array([x1, surf(np.array([x1]), np.array([y]))[0]])
        pc = np.array([xc, zc])
        p2 = np.array([S.cabin_x(np.array([zc + s * t]), np.array([y]))[0], zc + s * t])
        n = 3 if L.LOD else 6
        for k in range(n + 1):
            f = k / n
            pts.append(tuple((1 - f) ** 2 * p1 + 2 * f * (1 - f) * pc + f * f * p2))
        zb = zc + s * back
        pts.append((S.cabin_x(np.array([zb]), np.array([y]))[0], zb))
        first, last = np.array(pts[0]), np.array(pts[-1])
        lead = [(first[0] + 0.0, first[1] + s * 0.013)]
        tail = [(last[0] - 0.013, last[1])]
        rings.append([(p[0], y, p[1]) for p in lead + pts + tail])
    p = loft(np.array(rings), 'paint_black', ring=False, caps=False, angle=50)
    c = p.v.mean(0) - np.array([0.3, 0, -0.3 if front else 0.3])
    fn, area = L.face_area_normals(p)
    if ((p.v[p.f[:, 0]] - c) * fn * area[:, None]).sum() < 0:
        p.flip()
    return p


def ring_panel(surf, hole, width, sink, fin, lip=0.0015, depth=0.008, **kw):
    hole = L.ccw(hole)
    return panel(sunk(surf, sink), hole, [L.inset(hole, width)[0]], fin, lip, depth, **kw)


def lower_side():
    s = S.side
    ledge = V_in(0.060)
    front = S.arch(True, 0.03)
    front = front[(front[:, 1] > 0.508) & ~((front[:, 0] < -S.AXLE) & (front[:, 1] < 0.765))]
    fender = [(-1.845, V(0.775))] + [(-1.845, V_in(0.172)), (-0.900, V_in(0.172)), (-0.900, ledge), (DOOR[0] - GAP, ledge), (DOOR[0] - GAP, V(0.503)), (-0.742, V(0.503))] + [(z, V(y)) for z, y in front]
    parts = [panel(s, fender, fin='paint_black', al=AL, bl=BL, marks=STRIPE)]
    lamp = [(DOOR[0], V(0.538), 0.045), (DOOR[1], V(0.538), 0.045), (DOOR[1], V_in(0.058), 0.004), (DOOR[0], V_in(0.058), 0.004)]
    grip = grip_outline()
    parts.append(panel(s, rnd(lamp), [grip], 'paint_black', al=AL, bl=BL, marks=STRIPE))
    rear = S.arch(False, 0.03)
    rear = rear[(rear[:, 1] > 0.482) & ~((rear[:, 0] > S.AXLE) & (rear[:, 1] < 0.80))][::-1]
    d = DOOR
    quarter = [(d[0] + 0.002, V(0.478)), (0.734, V(0.478))] + [(z, V(y)) for z, y in rear[::-1][::1][::-1]] + [(1.772, V(0.81)), (1.772, ledge), (d[1] + GAP, ledge), (d[1] + GAP, V(0.532) + 0.045)]
    quarter += [(d[1] + GAP - 0.045 * (1 - math.cos(a)), V(0.532) + 0.045 * (1 - math.sin(a))) for a in np.linspace(0.3, math.pi / 2, 4)]
    quarter += [(d[0] + 0.002, V(0.532))]
    return parts, quarter


def grip_outline():
    return rnd([(0.195, V(0.930)), (0.365, V(0.930)), (0.365, V(0.992)), (0.195, V(0.992))], 0.016)


def fuel(quarter):
    c = (0.60, V(0.925))
    return circle(0.066, 24, c)


def body_side():
    parts, quarter = lower_side()
    s = S.side
    left = parts + [panel(s, quarter, fin='paint_black', al=AL, bl=BL, marks=STRIPE)]
    right = parts + [panel(s, quarter, [fuel(quarter)], 'paint_black', al=AL, bl=BL, marks=STRIPE)]
    c, n = S.side([0.60], [V(0.925)])
    c, n = c[0], n[0]
    cap = [revolve([(0.0, -0.030), (0.066, -0.030)], 24, c, n, 'shell'),
           revolve([(0.050, -0.030), (0.050, -0.010), (0.047, -0.006), (0.030, -0.005), (0.0, -0.005)], 24, c, n, 'plastic_smooth'),
           L.cbox((0.016, 0.082, 0.016), c - n * 0.002, 0.004, 'plastic_smooth', rot=L.rotation('x', 0.5))]
    add([p.mirror() for p in left], right, cap)
    shell = [(-1.84, V(0.70)), (-1.84, V_in(0.16)), (-0.91, V_in(0.16)), (-0.91, V_in(0.05)), (1.77, V_in(0.05)), (1.77, V(0.80))]
    fa, ra = S.arch(True, 0.036), S.arch(False, 0.036)
    ra = ra[(ra[:, 1] > 0.49) & ~((ra[:, 0] > S.AXLE) & (ra[:, 1] < 0.80))]
    fa = fa[(fa[:, 1] > 0.49) & ~((fa[:, 0] < -S.AXLE) & (fa[:, 1] < 0.765))]
    out = shell + [(z, V(y)) for z, y in ra] + [(0.72, V(0.485)), (-0.735, V(0.485))] + [(z, V(y)) for z, y in fa]
    add(both(panel(sunk(s, 0.0135), out, fin='shell', lip=0, al=AL[::3], bl=[V(0.7), V(0.9), S.V_ARC, S.V_TOP], walls=False)))


def corners():
    u0, u1 = S.u_of_z(1.778), S.U_END - 0.672 - GAP
    top = V_in(0.036)
    lines = [u0 + (u1 - u0) * t for t in np.linspace(0, 1, 9)]
    lamp = lamp_outline()
    out = [(u0, V(0.605)), (u1, V(0.605)), (u1, top), (u0, top)]
    add(both(panel(S.lower, out, [lamp], 'paint_black', al=lines, bl=BL, marks=STRIPE)))
    top_cap = [(S.side_x(1.774) - 0.036, 1.774)]
    a = np.linspace(u0, u1, 8)
    rim = S.lower(a, np.full(8, V_in(0.034)))[0]
    y = float(rim[:, 1].mean())
    surf = L.explicit(lambda x, z: np.full_like(x, y - 0.0005), 'y')
    poly = [(p[0], p[2]) for p in rim] + [(0.660, 1.80), (0.660, 1.70), (0.72, 1.70), (0.772, 1.774)]
    add(both(panel(surf, poly, fin='paint_black', lip=0, walls=False)))
    levels = [S.BELT - 0.012, 1.25, 1.40, 1.55, 1.64, 1.708]
    add(both(corner_strip(levels, False)))


def lamp_outline(grow=0.0):
    u1 = S.U_END - 0.690
    u0 = u1 - 0.112
    g = grow
    return rnd([(u0 - g, V(0.690 - g)), (u1 + g, V(0.690 - g)), (u1 + g, V(1.018 + g)), (u0 - g, V(1.018 + g))], 0.018 + g)


GRILLE = (0.742, 0.745, 1.012)


def brace(half, y0, y1, r=0.05, nib=0.030, tip=0.013, g=0.0):
    ym = (y0 + y1) / 2
    w = half + g
    y0, y1 = y0 - g, y1 + g
    side = [(w, y0, r), (w, ym - tip * 2.6, 0.022), (w + nib, ym - tip, 0.008), (w + nib, ym + tip, 0.008), (w, ym + tip * 2.6, 0.022), (w, y1, r)]
    pts = side + [(-x, y, q) for x, y, q in side[::-1]]
    return [(x, V(y)) for x, y in rnd(pts, step=L.fine(None, 11))]


def fascia():
    ue = S.u_of_z(-1.851)
    um = 0.655
    top, low = V_in(0.055), V(0.600)
    edge = V(1.062)
    c = [(-ue, low), (ue, low), (ue, top), (um + GAP, top), (um + GAP, edge), (-um - GAP, edge), (-um - GAP, top), (-ue, top)]
    lines = [s * x for s in (-1, 1) for x in (0.12, 0.36, 0.6, 0.70, 0.735, 0.752, 0.77, 0.79, 0.81, 0.83)] + [0]
    hole = brace(*GRILLE)
    add(panel(S.lower, c, [hole], 'paint_black', lip=0.004, depth=0.030, al=lines, bl=BL, longest=0.12, seg=2, marks=[]))
    ring = brace(*GRILLE, g=0.014)
    add(panel(sunk(S.lower, -0.0025), ring, [brace(*GRILLE, g=0.006)], 'stripe_white', lip=0.001, depth=0.004, longest=0.12))
    add(panel(sunk(S.lower, 0.0135), [(-ue, low), (ue, low), (ue, V(1.09)), (-ue, V(1.09))], [brace(*GRILLE, g=0.004)], 'shell', lip=0, longest=0.2, walls=False))


def hood():
    e = S.HOOD_END
    out = rnd([(-0.648, 0.0), (0.648, 0.0), (0.648, e), (-0.648, e)], 0.018)
    slots = [rect(0.115, 0.250, 0.016, (x, 0.40)) for x in (-0.50, 0.50)]
    add(panel(S.hood, out, slots, 'paint_black', lip=0.0035, depth=0.016, al=S.HOOD_X, bl=S.HOOD_S, seg=1))
    for x in (-0.50, 0.50):
        add(panel(sunk(S.hood, 0.004), rect(0.113, 0.248, 0.015, (x, 0.40)), fin='plastic', lip=0, walls=False))
        for k in range(6):
            s = 0.302 + 0.039 * k
            p, n = S.hood([x], [s])
            t = unit(np.cross([1, 0, 0], n[0]))
            m = np.stack([np.array([1.0, 0, 0]), n[0], t], 1)
            tilt = L.rotation('x', math.radians(-24))
            add(L.slab((0.100, 0.006, 0.031), p[0] + n[0] * 0.002, 'plastic', rot=m @ tilt))
    y = lambda x, z: 1.1395 - 0.010 * (x / 0.7) ** 2
    xs = np.linspace(-0.70, 0.70, 9)
    back = [(x, S.screen_z(x, 1.125) + 0.012) for x in xs[::-1]]
    cowl = [(-0.70, -0.899), (0.70, -0.899)] + back
    add(panel(L.explicit(y, 'y'), cowl, fin='plastic', lip=0.002, depth=0.03, longest=0.2))
    for s in (-1, 1):
        for k in range(7):
            x = s * (0.10 + 0.032 * k)
            add(L.slab((0.012, 0.004, 0.024), (x, y(x, 0) + 0.001, -0.884), 'shell'))
    for s in (-1, 1):
        add(L.cbox((0.06, 0.05, 0.10), (s * 0.70, 1.108, -0.865), 0.01, 'paint_black'))


def door_window():
    a = np.array([1.158, 1.605])
    z = pillar_z(a) + GAP + 0.043
    return rnd([(z[0], a[0], 0.028), (DOOR[1] - 0.050, a[0], 0.03), (DOOR[1] - 0.050, a[1], 0.045), (z[1], a[1], 0.035)])


def quarter_window():
    return rnd([(0.505, 1.158), (1.590, 1.158), (1.575, 1.605), (0.505, 1.605)], 0.05)


def gate_window():
    return rnd([(-0.545, 1.170), (0.545, 1.170), (0.515, 1.592), (-0.515, 1.592)], 0.045)


def screen_outline(g=0.0):
    y = np.array([1.128, 1.672])
    x = screen_corner(y)[0] - SCREEN_EDGE - GAP - 0.002 + g
    return rnd([(-x[0], y[0] - g), (x[0], y[0] - g), (x[1], y[1] + g), (-x[1], y[1] + g)], 0.03)


CL = [1.12, 1.26, 1.40, 1.54, 1.66]


def upper_side():
    yy = np.array([1.116, DOOR_TOP])
    z = pillar_z(yy) + GAP
    door = rnd([(z[0], yy[0], 0.003), (DOOR[1], yy[0], 0.003), (DOOR[1], yy[1], 0.03), (z[1], yy[1], 0.03)])
    al = [-0.6, -0.4, -0.2, 0, 0.2, 0.6, 0.85, 1.1, 1.35, 1.6]
    parts = [panel(S.cabin, door, [door_window()], 'paint_black', al=al, bl=CL)]
    yt = np.array([1.660, 1.708])
    zt = pillar_z(yt)
    zr = rear_corner(np.array([1.708, 1.660, 1.40, 1.112]))[1] - REAR_SIDE
    mono = [(zt[1], 1.708), (zr[0], 1.708), (zr[1], 1.660), (zr[2], 1.40), (zr[3], 1.112), (DOOR[1] + GAP, 1.112), (DOOR[1] + GAP, 1.630), (DOOR[1] + GAP - 0.010, 1.652), (DOOR[1] - 0.022, 1.6585), (zt[0] + 0.004, 1.6585)]
    parts.append(panel(S.cabin, mono, [quarter_window()], 'paint_black', al=al, bl=CL))
    parts.append(corner_strip([S.BELT - 0.012, 1.25, 1.40, 1.55, 1.64, 1.708], True))
    for win in (door_window(), quarter_window()):
        parts.append(ring_panel(S.cabin, win, 0.012, 0.004, 'rubber', 0.0025, 0.010))
    shell = [(-0.80, 1.09), (1.70, 1.09), (1.66, 1.70), (-0.55, 1.70)]
    parts.append(panel(sunk(S.cabin, 0.0135), shell, [L.inset(L.ccw(w), -0.004)[0] for w in (door_window(), quarter_window())], 'shell', lip=0, longest=0.3, walls=False))
    belt = [(DOOR[0] + 0.0, 1.110), (DOOR[1], 1.110), (DOOR[1], 1.121), (DOOR[0], 1.121)]
    parts.append(panel(sunk(S.cabin, -0.004), belt, fin='rubber', lip=0.002, depth=0.008, longest=0.25))
    add(both(parts))


def tailgate():
    yy = [0.650, 0.9, S.BELT, 1.25, 1.40, 1.55, 1.664]
    gx = [float(gate_x(np.array([y]))[0]) for y in yy]
    out = [(x, y) for x, y in zip(gx, yy)] + [(-x, y) for x, y in zip(gx[::-1], yy[::-1])]
    out = rnd([(x, y, 0.035 if i in (0, 6, 7, 13) else 0) for i, (x, y) in enumerate(out)])
    al = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]
    bl = [0.75, 0.9, 1.05, 1.13, 1.3, 1.5, 1.63]
    add(panel(S.back, out, [gate_window()], 'paint_black', lip=0.004, depth=0.016, al=al, bl=bl, seg=1))
    x = rear_corner(np.array([1.671, 1.708]))[0] - GATE_EDGE + GAP
    add(panel(S.back, [(-x[0], 1.671), (x[0], 1.671), (x[1], 1.708), (-x[1], 1.708)], fin='paint_black', lip=0.002, longest=0.2))
    add(panel(S.back, [(-0.672, 0.600), (0.672, 0.600), (0.672, 0.644), (-0.672, 0.644)], fin='paint_black', lip=0.003, longest=0.25))
    shell = [(-0.70, 0.60), (0.70, 0.60), (0.70, 1.10), (0.655, 1.69), (-0.655, 1.69), (-0.70, 1.10)]
    add(panel(sunk(S.back, 0.0145), shell, [L.inset(L.ccw(gate_window()), -0.004)[0]], 'shell', lip=0, longest=0.3, walls=False))
    add(ring_panel(S.back, gate_window(), 0.012, 0.004, 'rubber', 0.0025, 0.010))


def roof():
    rings = [S.roof_outline(d) for d in (0.010, 0.020, 0.032, 0.046)]
    pts = np.concatenate(rings)
    al = sorted([s * v for v in (0.62,) for s in (-1, 1)] + [c + o for c in S.RIBS for o in (-0.036, -0.0235, 0.0235, 0.036)])
    bl = [-0.46, -0.43, -0.40, -0.1, 0.2, 0.5, 0.8, 1.1, 1.4, 1.60, 1.63, 1.66]
    if L.LOD:
        pts, al, bl = rings[-1], [-0.4, 0, 0.4], [-0.3, 0.2, 0.7, 1.2, 1.6]
    grid = np.stack(np.meshgrid(al, bl), -1).reshape(-1, 2)
    grid = grid[S.roof_sdf(grid[:, 0], grid[:, 1]) < -0.060]
    add(panel(S.roof, S.roof_outline(0.0022), fin='paint_white', lip=0, depth=0.0, pts=np.concatenate([pts, grid]), clear=0.004, walls=False))
    o = S.roof_outline(0.0)
    y = float(np.median(S.roof_y(*S.roof_outline(0.0022).T)))
    prof = [(-0.004, y + 0.003), (0.0, y - 0.004), (0.001, y - 0.016), (0.010, y - 0.018), (0.0125, y - 0.012), (0.0150, y - 0.012), (0.0155, y - 0.022), (0.013, y - 0.026), (-0.012, y - 0.027), (-0.030, y - 0.020)]
    if L.LOD:
        prof = [(-0.004, y + 0.003), (0.0, y - 0.016), (0.015, y - 0.014), (0.013, y - 0.026), (-0.03, y - 0.02)]
    _, m = L.inset(o, 0.0)
    rings = [np.stack([o[:, 0] - m[:, 0] * d, np.full(len(o), h), o[:, 1] - m[:, 1] * d], 1) for d, h in prof]
    p = loft(np.array(rings), 'paint_white', ring=True, caps=False, angle=40)
    fn, a = L.face_area_normals(p)
    c = np.array([0, y - 0.01, 0.6])
    if (((p.v[p.f[:, 0]] - c) * [1, 0, 1]) * fn * a[:, None]).sum() < 0:
        p.flip()
    add(p)
    under = [(q[0], q[1]) for q in S.roof_outline(0.02)]
    add(panel(L.explicit(lambda x, z: np.full_like(x, y - 0.020), '-y'), under, [L.inset(L.ccw(under), 0.09)[0]], 'shell', lip=0, walls=False))


def screen_frame():
    out = screen_outline()
    add(ring_panel(S.screen, L.inset(L.ccw(out), -0.004)[0], 0.007, 0.001, 'rubber', 0.002, 0.012, longest=0.2))
    add(ring_panel(S.screen, L.inset(L.ccw(out), 0.002)[0], 0.040, 0.0052, 'gloss_black', 0, 0.0, longest=0.2, walls=False))
    x = screen_corner(np.array([1.676, 1.708]))[0] - SCREEN_EDGE
    add(panel(S.screen, [(-x[0], 1.6765), (x[0], 1.6765), (x[1], 1.708), (-x[1], 1.708)], fin='paint_black', lip=0.002, longest=0.2))
    for surf, win in ((S.back, gate_window()),):
        add(ring_panel(surf, L.inset(L.ccw(win), 0.010)[0], 0.026, 0.0078, 'gloss_black', 0, 0, walls=False))


def glass():
    parts = []
    out = L.inset(L.ccw(screen_outline()), 0.001)[0]
    parts.append(panel(sunk(S.screen, 0.006), out, fin='glass', lip=0, walls=False, al=np.linspace(-0.6, 0.6, 9), bl=[1.2, 1.3, 1.4, 1.5, 1.6]))
    side = [panel(sunk(S.cabin, 0.0085), L.inset(L.ccw(w), 0.004)[0], fin='glass', lip=0, walls=False, al=[-0.5, -0.25, 0, 0.25, 0.75, 1, 1.25], bl=[1.26, 1.38, 1.5]) for w in (door_window(), quarter_window())]
    parts += both(side)
    parts.append(panel(sunk(S.back, 0.0085), L.inset(L.ccw(gate_window()), 0.004)[0], fin='glass', lip=0, walls=False, al=np.linspace(-0.4, 0.4, 5), bl=[1.27, 1.38, 1.49]))
    L.node('glass', parts)


def build():
    L.run(glass, body_side, corners, fascia, hood, upper_side, tailgate, roof, screen_frame)
