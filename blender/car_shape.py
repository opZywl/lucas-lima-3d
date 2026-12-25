import math
import numpy as np
from car_lib import unit, explicit

RAD = math.pi / 180
FRONT, REAR, WIDE = -1.93, 1.852, 0.835
AXLE, TRACK, HUB, TYRE, TYRE_W = 1.30, 0.82, 0.42, 0.42, 0.29
BELT, EAVE = 1.112, 1.700
SHOULDER = 1.106


def heading(segs, start):
    s, th = [0.0], [start]
    for length, turn in segs:
        k = max(4, int(abs(turn) / (1.5 * RAD)), int(length / 0.03))
        for i in range(1, k + 1):
            s.append(s[-1] + length / k)
            th.append(th[-1] + turn / k)
    s, th = np.array(s), np.array(th)
    mid = (th[1:] + th[:-1]) / 2
    ds = np.diff(s)
    a = np.concatenate([[0], np.cumsum(np.cos(mid) * ds)])
    b = np.concatenate([[0], np.cumsum(np.sin(mid) * ds)])
    return s, a, b, th


def solve_plan():
    lf, ls, lr = 0.74, 1.4, 0.74
    rf, rr = 0.075, 0.055
    turn = [4.0, 82.6, 2.9, 0.9, 2.6, 84.0, 3.0]
    for _ in range(12):
        segs = [(lf, turn[0]), (rf * turn[1] * RAD, turn[1]), (0.95, turn[2]), (ls, turn[3]), (0.95, turn[4]), (rr * turn[5] * RAD, turn[5]), (lr, turn[6])]
        s, x, z, th = heading([(a, b * RAD) for a, b in segs], 0.0)
        z = z + FRONT
        lf += WIDE - x.max()
        ls += REAR - z[-1]
        lr += x[-1]
    return s, x, z, th


PS, PX, PZ, PT = solve_plan()
U_END = PS[-1]


def plan(u):
    u = np.asarray(u, float)
    a = np.abs(u)
    sg = np.where(u < 0, -1.0, 1.0)
    x, z, t = np.interp(a, PS, PX), np.interp(a, PS, PZ), np.interp(a, PS, PT)
    return x * sg, z, np.sin(t) * sg, -np.cos(t)


def u_of_z(z):
    return np.interp(np.asarray(z, float), PZ, PS)


def side_x(z):
    return np.interp(np.asarray(z, float), PZ, PX)


def solve_profile():
    r = 0.026
    segs = [(0.09, 7.0), (0.28, 2.0), (0.232, 1.0), (r * 82.5 * RAD, 82.5), (0.20, 3.0)]
    s, o, y, ph = heading([(a, b * RAD) for a, b in segs], 0.0)
    ph = ph - 9.5 * RAD
    mid = (ph[1:] + ph[:-1]) / 2
    ds = np.diff(s)
    o = np.concatenate([[0], np.cumsum(-np.sin(mid) * ds)])
    y = np.concatenate([[0], np.cumsum(np.cos(mid) * ds)])
    end = np.searchsorted(s, sum(a for a, _ in segs[:4]) - 1e-9)
    y += SHOULDER - y[end]
    o -= o.max()
    return s, o, y, ph, s[end], sum(a for a, _ in segs[:3])


VS, VO, VY, VP, V_TOP, V_ARC = solve_profile()
V_END = VS[-1]


def V(y):
    k = np.searchsorted(VS, V_TOP) + 1
    return np.interp(np.asarray(y, float), VY[:k], VS[:k])


def V_in(d):
    k = np.searchsorted(VS, V_ARC)
    return np.interp(np.asarray(d, float), -VO[k:], VS[k:])


ARC_LINES = [V_ARC + (V_TOP - V_ARC) * t for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
V_LINES = [V(0.52), V(0.60), V(0.72), V(0.86), V(1.0)] + ARC_LINES
Z_LINES = [round(-1.85 + 0.185 * i, 4) for i in range(21)]


def profile(v):
    v = np.asarray(v, float)
    return np.interp(v, VS, VO), np.interp(v, VS, VY), np.interp(v, VS, VP)


def lower(u, v):
    x, z, nx, nz = plan(u)
    o, y, ph = profile(v)
    c, s = np.cos(ph), np.sin(ph)
    return np.stack([x + nx * o, y, z + nz * o], 1), np.stack([nx * c, s, nz * c], 1)


def side(z, v):
    return lower(u_of_z(z), v)


def solve_hood():
    r = 0.05
    n = 1.0
    for _ in range(8):
        segs = [(n, 3.2), (r * 80 * RAD, 80.0), (0.004, 0.5)]
        s, f, d, ps = heading([(a, b * RAD) for a, b in segs], 1.0 * RAD)
        n += (-0.905 - f[-1]) - (FRONT - 0.006)
    return s, f, d, ps, n


HS, HF, HD, HP, HOOD_FLAT = solve_hood()
HOOD_Y = 1.156


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hood_offset(x, s):
    a = np.abs(x)
    crown = -0.012 * (x / 0.65) ** 2
    dome = 0.017 * smoothstep(0.375, 0.325, a)
    return crown + dome


HOOD_END = HS[-1]
FACE = np.searchsorted(PX, 0.70)


def hood(x, s):
    x, s = np.asarray(x, float), np.asarray(s, float)
    z, y, ps = -0.905 - np.interp(s, HS, HF), HOOD_Y - np.interp(s, HS, HD), np.interp(s, HS, HP)
    e = 1e-3
    h = hood_offset(x, s)
    dh = (hood_offset(x + e, s) - hood_offset(x - e, s)) / (2 * e)
    ny, nz = np.cos(ps), -np.sin(ps)
    w = (s / HOOD_END) ** 2
    bow = (np.interp(np.abs(x), PX[:FACE], PZ[:FACE]) - FRONT) * w
    db = np.tan(np.interp(np.abs(x), PX[:FACE], PT[:FACE])) * np.sign(x) * w
    n = np.stack([-dh + db * np.sin(ps), ny, nz], 1)
    return np.stack([x, y + ny * h, z + nz * h + bow], 1), unit(n)


HOOD_S = [0, 0.25, 0.5, 0.75, HOOD_FLAT] + [HOOD_FLAT + (HOOD_END - HOOD_FLAT) * t for t in (0.2, 0.4, 0.6, 0.8)]
HOOD_X = sorted([0, 0.15, -0.15, 0.5, -0.5] + [s * v for s in (-1, 1) for v in (0.325, 0.342, 0.358, 0.375)])


def ty(y):
    return (np.asarray(y, float) - BELT) / (EAVE - BELT)


def cabin_x(z, y):
    z = np.asarray(z, float)
    t = ty(y)
    x0 = side_x(z) - 0.063
    x1 = 0.716 - 0.012 * ((z - 0.5) / 1.3) ** 2
    return x0 + (x1 - x0) * t + 0.007 * 4 * t * (1 - t)


def screen_z(x, y):
    t = ty(y)
    return -0.872 + 0.288 * t + 0.050 * (np.asarray(x, float) / 0.7) ** 2 - 0.006 * 4 * t * (1 - t)


def back_z(x, y):
    t = (np.asarray(y, float) - 0.64) / 1.06
    return REAR - 0.004 - 0.062 * t - 0.010 * (np.asarray(x, float) / 0.7) ** 2 + 0.006 * 4 * t * (1 - t)


cabin = explicit(cabin_x, 'x')
screen = explicit(screen_z, '-z')
back = explicit(back_z, 'z')

ROOF = dict(w=0.738, z0=-0.632, z1=1.818, r=0.13, edge=0.05)
RIBS = (-0.44, -0.22, 0.0, 0.22, 0.44)


def roof_sdf(x, z):
    cx, cz = 0.0, (ROOF['z0'] + ROOF['z1']) / 2
    qx = np.abs(x - cx) - (ROOF['w'] - ROOF['r'])
    qz = np.abs(z - cz) - ((ROOF['z1'] - ROOF['z0']) / 2 - ROOF['r'])
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - ROOF['r']


def rib(x, z):
    h = np.zeros_like(x)
    fade = smoothstep(-0.46, -0.40, z) * smoothstep(1.66, 1.60, z)
    for c in RIBS:
        h += smoothstep(0.034, 0.020, np.abs(x - c))
    return h * fade * 0.010


def roof_y(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    y = 1.764 - 0.022 * (x / 0.7) ** 2 - 0.016 * ((z - 0.6) / 1.2) ** 2
    e = ROOF['edge']
    d = np.clip(roof_sdf(x, z) + e, 0, e * 0.985)
    return y - e * (1 - np.sqrt(1 - (d / e) ** 2)) + rib(x, z)


roof = explicit(roof_y, 'y')


def roof_outline(d, step=15):
    from car_lib import rnd
    w, a, b = ROOF['w'] - d, ROOF['z0'] + d, ROOF['z1'] - d
    r = max(ROOF['r'] - d, 0.02)
    return rnd([(-w, a), (w, a), (w, b), (-w, b)], r, step)


def arch(front=True, grow=0.0):
    from car_lib import rnd
    s = 1 if front else 1
    c = -AXLE if front else AXLE
    g = grow
    if front:
        pts = [(0.545, 0.44, 0), (0.470, 0.735, 0.12), (0.300, 0.950, 0.13), (-0.305, 0.950, 0.13), (-0.465, 0.735, 0.12), (-0.490, 0.58, 0)]
    else:
        pts = [(0.480, 0.58, 0), (0.455, 0.735, 0.12), (0.295, 0.950, 0.13), (-0.300, 0.950, 0.13), (-0.470, 0.735, 0.12), (-0.545, 0.44, 0)]
    pts = [(p[0] * s, p[1], p[2]) for p in pts]
    path = rnd_open(pts)
    if g:
        path = offset_open(path, g)
    return path + [c, 0]


def rnd_open(pts, step=20):
    from car_lib import fillet
    import car_lib as L
    out = [np.array(pts[0][:2], float)]
    for i in range(1, len(pts) - 1):
        a, p, b = (np.array(q[:2], float) for q in pts[i - 1:i + 2])
        d1, d2 = unit(p - a), unit(b - p)
        turn = math.acos(max(-1, min(1, float(d1 @ d2))))
        t = min(pts[i][2] * math.tan(turn / 2), np.linalg.norm(p - a) * 0.49, np.linalg.norm(b - p) * 0.49)
        rr = t / math.tan(turn / 2)
        c = p + unit(d2 - d1) * math.hypot(t, rr)
        e0 = unit(p - d1 * t - c)
        k = max(2, int(math.ceil(math.degrees(turn) / (step * (2.2 if L.LOD else 1)))))
        for j in range(k + 1):
            f = turn * j / k
            out.append(c + rr * (e0 * math.cos(f) + d1 * math.sin(f)))
    out.append(np.array(pts[-1][:2], float))
    return np.array(out)


def path_normals(path, away):
    t = np.empty_like(path)
    t[1:-1] = unit(unit(path[2:] - path[1:-1]) + unit(path[1:-1] - path[:-2]))
    t[0], t[-1] = unit(path[1] - path[0]), unit(path[-1] - path[-2])
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    if ((path - away) * n).sum() < 0:
        n = -n
    return n


def offset_open(path, d, away=(0.0, 0.42)):
    n = path_normals(path, np.asarray(away, float))
    e = unit(path[1:] - path[:-1])
    ne = np.stack([-e[:, 1], e[:, 0]], 1)
    if (ne * n[:-1]).sum() < 0:
        ne = -ne
    s = np.ones(len(path))
    s[:-1] = 1 / np.maximum((n[:-1] * ne).sum(1), 0.5)
    return path + n * (d * s)[:, None]
