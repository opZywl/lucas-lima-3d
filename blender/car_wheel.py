import math
import numpy as np
import car_lib as L
from car_lib import Part, bolt, cbox, circle, cylinder, explicit, join, loft, orient, panel, Plane, plate, quads, rect, revolve, rnd, soft, unit, washer_bolt

R, HALF = 0.420, 0.145
PITCHES = 28
ROUND = 40
SIDE_V, TREAD_V, TREAD_W = (0.02, 0.44), (0.50, 0.94), 0.125

CARCASS = [(0.2280, 0.1000), (0.2330, 0.1125), (0.2420, 0.1225), (0.2560, 0.1300), (0.2750, 0.1375), (0.3000, 0.1435), (0.3250, 0.1450), (0.3500, 0.1425), (0.3720, 0.1370), (0.3880, 0.1300), (0.4000, 0.1200), (0.4070, 0.1060), (0.4085, 0.0600), (0.4090, 0.0)]
SIDE_R = np.array([p[0] for p in CARCASS[:12]])
SIDE_L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.array(CARCASS[:12]), axis=0), axis=1))])


def crown(x):
    return R - 0.0065 * (np.abs(x) / 0.118) ** 2.6


def side_uv(theta, r, outer):
    t = np.interp(r, SIDE_R, SIDE_L) / SIDE_L[-1]
    return np.stack([(-theta if outer else theta) / math.pi, SIDE_V[0] + (SIDE_V[1] - SIDE_V[0]) * t], -1)


def tread_uv(theta, x):
    s = theta / (2 * math.pi) * PITCHES / 4
    return np.stack([s, TREAD_V[0] + (TREAD_V[1] - TREAD_V[0]) * (np.clip(x / TREAD_W, -1, 1) * 0.5 + 0.5)], -1)


def polar(theta, r, x):
    return np.stack(np.broadcast_arrays(x, r * np.cos(theta), r * np.sin(theta)), -1)


def assign_uv(p, mode):
    q = p.v[np.where(p.f < 0, p.f[:, :1], p.f)]
    th = np.arctan2(q[..., 2], q[..., 1])
    th = th[:, :1] + (th - th[:, :1] + math.pi) % (2 * math.pi) - math.pi
    r = np.hypot(q[..., 1], q[..., 2])
    if mode == 'tread':
        p.uv = tread_uv(th, q[..., 0])
    else:
        outer = q[..., 0].mean(1) > 0
        p.uv = np.where(outer[:, None, None], side_uv(th, r, True), side_uv(th, r, False))
    return p


FAR = 20


def far(count):
    return int(math.ceil(count / 0.45))


def carcass():
    seg = far(FAR) if L.LOD else ROUND
    pick = lambda ids: [CARCASS[i] for i in ids][::-1]
    outer = pick((0, 3, 6, 9, 13) if L.LOD else (0, 1, 2, 3, 5, 7, 9, 10, 11, 13))
    inner = pick((0, 9, 13) if L.LOD else (0, 4, 8, 11, 13))
    p = join(revolve(outer, seg, axis=(1, 0, 0), fin='tyre', smooth=70), revolve(inner, far(12) if L.LOD else 28, axis=(1, 0, 0), fin='tyre', smooth=70).mirror())
    assign_uv(p, 'side')
    fn, _ = L.face_area_normals(p)
    mid = np.abs(p.v[np.where(p.f < 0, p.f[:, :1], p.f)][..., 0]).max(1) < 0.1065
    t = assign_uv(p.copy(), 'tread')
    p.uv[mid] = t.uv[mid]
    return p


CENTER = [(8, 7), (34, 4), (43, 13), (85, 10), (76, 38), (64, 57), (34, 59), (5, 44)]
SHOULDER = [(5, 73), (41, 67), (50, 75), (86, 77), (88, 119), (3, 119)]
MM = 2 * math.pi * R * 1000 / PITCHES


def block(poly, base, flipx):
    pts = np.array(poly, float)
    th = pts[:, 0] / MM * (2 * math.pi / PITCHES)
    x = pts[:, 1] / 1000
    if flipx:
        th, x = -th, -x
    order = L.ccw(np.stack([th * R, x], 1))
    c = order.mean(0)
    low = L.inset(order, -0.0016)[0]
    _, tri = L.fill([order])
    n = len(order)
    top = polar(order[:, 0] / R + base, crown(order[:, 1]), order[:, 1])
    bot = polar(low[:, 0] / R + base, crown(low[:, 1]) - 0.0118, low[:, 1])
    rad = polar(order[:, 0] / R + base, 1.0, 0.0)
    slope = 0.0065 * 2.6 / 0.118 * (np.abs(order[:, 1]) / 0.118) ** 1.6 * np.sign(order[:, 1])
    nt = unit(rad + np.stack([slope, np.zeros(n), np.zeros(n)], 1))
    v = np.concatenate([top, bot])
    walls = [i for i in range(n) if not (abs(order[i, 1]) > 0.118 and abs(order[(i + 1) % n, 1]) > 0.118)]
    f = [tuple(t) for t in tri] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in walls]
    p = Part(v, f, fin='tyre')
    fn, _ = L.face_area_normals(p)
    if (fn[0] * rad[0]).sum() < 0:
        p.f = p.f.copy()
        tris = p.f[:, 3] < 0
        p.f[tris] = p.f[tris][:, [2, 1, 0, 3]]
        p.f[~tris] = p.f[~tris][:, ::-1]
        fn = -fn
    nn = np.repeat(fn[:, None], 4, 1)
    k = len(tri)
    nn[:k] = nt[np.where(p.f[:k] < 0, 0, p.f[:k])]
    p.n = nn
    return assign_uv(p, 'tread')


def lug(base, s0, s1, deep, flipx):
    rows = [(crown(np.array(0.119)), 0.119), (0.4005, 0.1335), (0.3700, 0.1430)] if deep else [(crown(np.array(0.119)), 0.119), (0.3900, 0.1385)]
    a = 2 * math.pi / PITCHES
    t0, t1 = s0 / MM * a, s1 / MM * a
    if flipx:
        t0, t1 = -t1, -t0
    sx = -1 if flipx else 1
    outer, inner = [], []
    for i, (r, x) in enumerate(rows):
        k = 0.004 * i
        outer.append([polar(base + t0 + k, r, sx * x), polar(base + t1 - k, r, sx * x)])
        inner.append([polar(base + t0 + k - 0.003, r - 0.006, sx * (x - 0.0075)), polar(base + t1 - k + 0.003, r - 0.006, sx * (x - 0.0075))])
    v = np.array(outer + inner).reshape(-1, 3)
    m = len(rows)
    f = []
    for i in range(m - 1):
        a0, a1, b0, b1 = 2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3
        o = 2 * m
        f += [(a0, a1, b1, b0), (a0, b0, o + b0, o + a0), (a1, o + a1, o + b1, b1)]
    e = 2 * (m - 1)
    f.append((e, e + 1, 2 * m + e + 1, 2 * m + e))
    p = Part(v, f, fin='tyre')
    fn, _ = L.face_area_normals(p)
    d = polar(base + (t0 + t1) / 2, 0.6, sx * 1.0)
    if fn[0] @ d < 0:
        p.flip()
    soft(p, 50)
    return assign_uv(p, 'side')


def far_block(corners, base, step, flipx):
    pts = np.array(corners, float)
    th = pts[:, 0] / 100 * step
    x = pts[:, 1] / 1000
    if flipx:
        th, x = -th, -x
    v = polar(th + base, crown(x), x)
    rad = polar(th + base, 1.0, 0.0)
    p = Part(v, [(0, 1, 2, 3)], fin='tyre')
    p.n = unit(rad)[None]
    fn, _ = L.face_area_normals(p)
    if fn[0] @ rad[0] < 0:
        p.f = p.f[:, ::-1].copy()
        p.n = p.n[:, ::-1].copy()
    return assign_uv(p, 'tread')


def far_lug(base, step, flipx):
    sx = -1 if flipx else 1
    t = [k * step / 100 * sx for k in (4, 88)]
    v = np.array([polar(base + t[0], crown(np.array(0.119)), sx * 0.119), polar(base + t[1], crown(np.array(0.119)), sx * 0.119), polar(base + t[1], 0.382, sx * 0.1405), polar(base + t[0], 0.382, sx * 0.1405)])
    p = Part(v, [(0, 1, 2, 3)], fin='tyre')
    soft(p)
    if p.n[0, 0] @ polar(base + t[0], 0.55, sx * 1.0) < 0:
        p.flip()
    return assign_uv(p, 'side')


def far_tread():
    parts = []
    step = 2 * math.pi / FAR
    for i in range(FAR):
        for flipx, k in ((False, i), (True, i + 0.42)):
            parts.append(far_block([(6, 5), (84, 9), (74, 58), (8, 60)], k * step, step, flipx))
            parts.append(far_block([(4, 73), (88, 77), (88, 119), (4, 119)], k * step, step, flipx))
            parts.append(far_lug(k * step, step, flipx))
    return parts


def tyre():
    parts = [carcass()]
    if L.LOD:
        return join(parts + far_tread())
    a = 2 * math.pi / PITCHES
    for i in range(PITCHES):
        parts += [block(CENTER, i * a, False), block(SHOULDER, i * a, False), block(CENTER, (i + 0.42) * a, True), block(SHOULDER, (i + 0.42) * a, True)]
        parts += [lug(i * a, 3, 88, i % 2 == 0, False), lug((i + 0.42) * a, 3, 88, i % 2 == 1, True)]
    return join(parts)


DISH = np.array([(0.040, 0.052), (0.058, 0.0505), (0.086, 0.0500), (0.094, 0.0525), (0.104, 0.0630), (0.114, 0.0695), (0.126, 0.0710), (0.140, 0.0680), (0.160, 0.0600), (0.180, 0.0500), (0.196, 0.0400), (0.206, 0.0330)])


def smooth_dish():
    r = np.linspace(DISH[0, 0], DISH[-1, 0], 1200)
    x = np.interp(r, DISH[:, 0], DISH[:, 1])
    for _ in range(3):
        k = np.hanning(95)
        k /= k.sum()
        x = np.convolve(np.pad(x, 47, mode='reflect', reflect_type='odd'), k, 'valid')
    return r, x


DR, DX = smooth_dish()


def dish_x(r):
    return np.interp(r, DR, DX)


def dish(a, b):
    a, b = np.asarray(a, float), np.asarray(b, float)
    r = np.hypot(a, b)
    e = 0.0025
    d = (dish_x(r + e) - dish_x(r - e)) / (2 * e)
    s = np.maximum(r, 1e-6)
    return np.stack([dish_x(r), a, b], 1), unit(np.stack([np.ones_like(r), -d * a / s, -d * b / s], 1))


WINDOWS = 8


def turned(points, angle):
    c, s = math.cos(angle), math.sin(angle)
    points = np.asarray(points, float)
    return np.stack([points[:, 0] * c - points[:, 1] * s, points[:, 0] * s + points[:, 1] * c], 1)


SPREAD = np.array([-1.0, -0.60, -0.22, 0.22, 0.60]) * math.pi / WINDOWS


def window_loop():
    r0, r1, h0, h1 = 0.1345, 0.1850, 0.0205, 0.0350
    pts = [(r0, -h0, 0.0120), (r0, h0, 0.0120), (r1, h1, 0.0165), (r1, -h1, 0.0165)]
    return np.array(rnd(pts, step=-3))


def sector_loop():
    lo, hi, half = 0.1190, 0.1965, math.pi / WINDOWS
    ray = lambda r, t: (r * math.cos(t), r * math.sin(t))
    a, b = 0.60 * half, 0.22 * half
    return np.array([ray(0.1420, -half), ray(lo, -half), ray(lo, -a), ray(lo, -b), ray(lo, b), ray(lo, a), ray(lo, half), ray(0.1420, half), ray(0.1710, half), ray(hi, half), ray(hi, a), ray(hi, b), ray(hi, -b), ray(hi, -a), ray(hi, -half), ray(0.1710, -half)])


def strip(rows, normals):
    n = len(rows[0])
    v = np.concatenate(rows)
    f = []
    for i in range(len(rows) - 1):
        for j in range(n):
            k = (j + 1) % n
            f.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    p = Part(v, quads(f), vn=np.concatenate(normals), fin='rim')
    fn, _ = L.face_area_normals(p)
    mean = np.asarray(p.n).mean(1)
    if (fn * mean).sum() < 0:
        p.flip(False)
    return p


def pressed_dish():
    parts = []
    turn = np.concatenate([SPREAD + 2 * math.pi * i / WINDOWS for i in range(WINDOWS)])
    ring = lambda r: np.stack([r * np.cos(turn), r * np.sin(turn)], 1)
    for radii in ((0.0465, 0.0580, 0.0840, 0.0925, 0.0985, 0.1065, 0.1190), (0.1965, 0.2070)):
        sets = [dish(*ring(r).T) for r in radii]
        parts.append(strip([q[0] for q in sets], [q[1] for q in sets]))
    hole, edge = window_loop(), sector_loop()
    middle = np.array([0.160, 0.0])
    for i in range(WINDOWS):
        a = 2 * math.pi * i / WINDOWS
        out, inn = turned(edge, a), turned(hole, a)
        toward = turned([middle], a)[0] - inn
        toward /= np.linalg.norm(toward, axis=1, keepdims=True)
        p0, n0 = dish(*out.T)
        p1, n1 = dish(*inn.T)
        p2, n2 = dish(*(inn + toward * 0.0016).T)
        flat_dir = np.concatenate([np.zeros((len(inn), 1)), toward], 1)
        parts.append(strip([p0, p1], [n0, unit(n1 + flat_dir * 0.12)]))
        parts.append(strip([p1, p2 - n2 * 0.0085], [unit(n1 + flat_dir * 0.12), unit(flat_dir + n2 * 0.05)]))
    return join(parts)


def far_dish():
    ring = lambda r, n: np.stack([r * np.cos(2 * math.pi * np.arange(n) / n), r * np.sin(2 * math.pi * np.arange(n) / n)], 1)
    sets = [dish(*ring(r, FAR).T) for r in (0.0460, 0.1080, 0.1540, 0.2070)]
    parts = [strip([q[0] for q in sets], [q[1] for q in sets])]
    for i in range(WINDOWS):
        a = 2 * math.pi * i / WINDOWS
        hole = turned([(0.1345, -0.0190), (0.1345, 0.0190), (0.1580, 0.0295), (0.1840, 0.0250), (0.1840, -0.0250), (0.1580, -0.0295)], a)
        spots, normals = dish(*hole.T)
        p = Part(spots + normals * 0.0022, [(0, 1, 2, 3), (0, 3, 4, 5)], vn=normals, fin='rim_black')
        fn, _ = L.face_area_normals(p)
        if fn[0][0] < 0:
            p.flip(False)
        parts.append(p)
    parts.append(revolve([(0.0505, 0.0500), (0.0440, 0.0600), (0.0, 0.0640)], far(10), axis=(1, 0, 0), fin='rim_black', smooth=60))
    return parts


def rim():
    seg = far(FAR) if L.LOD else ROUND
    prof = [(0.2300, 0.0990), (0.2362, 0.1080), (0.2330, 0.1138), (0.2265, 0.1125), (0.2205, 0.1030), (0.2155, 0.0800), (0.2050, 0.0300), (0.2030, -0.0620), (0.2270, -0.1100)]
    if L.LOD:
        prof = [prof[i] for i in (0, 2, 4, 6)]
    parts = [revolve(prof, seg, axis=(1, 0, 0), fin='rim', smooth=60)]
    if L.LOD:
        return join(parts + far_dish())
    parts.append(pressed_dish())
    parts.append(revolve([(0.0505, 0.044), (0.0505, 0.0555), (0.0480, 0.0580), (0.0450, 0.0580), (0.0300, 0.0625), (0.0, 0.0640)], 20, axis=(1, 0, 0), fins=['rim_chrome'] * 3 + ['rim_black'] * 2, smooth=50))
    mark = L.logo(0.060, (0, 0, 0), (0, 0, -1), (0, 1, 0), 0.0012, 0.0, 'rim_mark', steps=1, walls=False)
    d = np.hypot(mark.v[:, 1], mark.v[:, 2])
    mark.v[:, 0] += np.interp(d, [0, 0.030, 0.044], [0.0641, 0.0627, 0.0592])
    parts.append(mark)
    for i in range(6):
        a = 2 * math.pi * (i + 0.5) / 6
        c = np.array([0.0495, 0.0715 * math.cos(a), 0.0715 * math.sin(a)])
        parts.append(revolve([(0.0118, 0.0), (0.0096, 0.0165), (0.0066, 0.0210), (0.0, 0.0212)], 6, c, (1, 0, 0), 'rim_chrome', smooth=25))
    parts.append(cylinder(0.0042, 0.030, (0.098, 0.2125 * math.cos(0.40), 0.2125 * math.sin(0.40)), (0.8, -0.6 * math.cos(0.40), -0.6 * math.sin(0.40)), 6, 0.001, 'rim_black'))
    return join(parts)


def disc():
    n = 14 if L.LOD else 22
    x = -0.018
    if L.LOD:
        return revolve([(0.200, x - 0.03), (0.0, x - 0.03)], far(10), axis=(-1, 0, 0), fin='rim_black')
    prof = [(0.080, x - 0.013), (0.1680, x - 0.013), (0.1680, x + 0.013), (0.094, x + 0.013), (0.090, 0.036), (0.050, 0.036)]
    fins = ['rotor', 'rotor_vent', 'rotor', 'rotor_hat', 'rotor_hat']
    return revolve(prof, n, axis=(1, 0, 0), fins=fins, smooth=30)


def wheel():
    return join(tyre(), rim(), disc())


def calliper():
    x0, x1 = -0.062, 0.022
    rings = []
    angles = np.radians(np.linspace(-34, 34, 3 if L.LOD else 7))
    for i, a in enumerate(angles):
        k = 1 - 0.20 * (abs(a) / angles[-1]) ** 4
        sec = rnd([(0.112, x0 + 0.008), (0.180 * (0.9 + 0.1 * k), x0 + 0.004), (0.188 * (0.9 + 0.1 * k), -0.018), (0.180 * (0.9 + 0.1 * k), x1 - 0.004), (0.114, x1 - 0.004)], 0.008, -2)
        rings.append([(x, r * math.sin(a), r * math.cos(a)) for r, x in sec])
    p = orient(loft(rings, 'calliper', ring=True, caps=True, angle=42), (0, 0, 1))
    parts = [p]
    if not L.LOD:
        for a in (-0.30, 0.0, 0.30):
            c = np.array([x1 - 0.005, 0.146 * math.sin(a), 0.146 * math.cos(a)])
            parts.append(cylinder(0.0195, 0.007, c, (1, 0, 0), 10, 0.002, 'calliper', bottom=False))
        for a in (-0.50, 0.50):
            c = np.array([x1 - 0.006, 0.152 * math.sin(a), 0.152 * math.cos(a)])
            parts.append(bolt(c, (1, 0, 0), 0.0075, 0.008, 'steel_dark'))
        parts.append(cbox((0.030, 0.150, 0.020), (-0.052, 0.0, 0.100), 0.004, 'cast'))
        parts.append(L.tube(L.fillet([(-0.050, 0.05, 0.15), (-0.080, 0.09, 0.13), (-0.150, 0.14, 0.07), (-0.260, 0.22, 0.02)], 0.05, 3), 0.0055, 6, 'rubber'))
    return join(parts)


L.FINISH.update({
    'tyre': ('wheel', '#161617', 0.88, 0.0, 1.0),
    'rim': ('wheel', '#ebe9e3', 0.34, 0.0, 0.0),
    'rim_black': ('wheel', '#0c0b0c', 0.22, 0.0, 0.0),
    'rim_mark': ('wheel', '#f4f3ef', 0.40, 0.0, 0.0),
    'rim_chrome': ('wheel', '#c9cacd', 0.20, 1.0, 0.0),
    'rotor': ('wheel', '#8e8f92', 0.30, 1.0, 0.0),
    'rotor_vent': ('wheel', '#1b1a1a', 0.80, 0.4, 0.0),
    'rotor_hat': ('wheel', '#4a4a4c', 0.55, 0.8, 0.0),
    'calliper': ('trim', '#d9d8d4', 0.40, 0.0, 0.0),
})
L.NAMES[:] = list(L.FINISH)
L.INDEX.update({n: i for i, n in enumerate(L.NAMES)})


def build():
    import car_shape as S
    w, c = wheel(), calliper()
    L.WHEEL = w
    turn = L.rotation('y', math.pi)
    for name, x, z in (('fl', -S.TRACK, -S.AXLE), ('fr', S.TRACK, -S.AXLE), ('rl', -S.TRACK, S.AXLE), ('rr', S.TRACK, S.AXLE)):
        left = x < 0
        L.node('wheel_' + name, w.copy().matrix(turn) if left else w, pivot=(x, S.HUB, z))
        cc = c.copy()
        if left:
            cc = cc.mirror()
        L.node('calliper_' + name, cc, pivot=(x, S.HUB, z))
    import car_ext
    back = L.rotation('y', -math.pi / 2)
    L.node('spare', w.copy().matrix(back), pivot=car_ext.SPARE)
    print('roda', w.tris(), 'pneu', tyre().tris(), 'aro', rim().tris(), 'disco', disc().tris(), 'pinca', c.tris())
