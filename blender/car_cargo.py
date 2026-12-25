import math, random
import numpy as np
import car_lib as L
from car_lib import Part, both, cbox, circle, cylinder, fillet, join, loft, node, orient, panel, Plane, plate, rbox, rect, revolve, rnd, rotation, slab, soft, tube, unit

L.FINISH.update({
    'c_white': ('cargo', '#eeece6', 0.40, 0.0, 0.1),
    'c_black': ('cargo', '#121213', 0.42, 0.0, 0.1),
    'c_paper': ('cargo', '#efece4', 0.62, 0.0, 0.2),
    'c_paper_black': ('cargo', '#18181a', 0.55, 0.0, 0.2),
    'c_kraft': ('cargo', '#a57a4b', 0.80, 0.0, 0.5),
    'c_red': ('cargo', '#a3141a', 0.48, 0.0, 0.2),
    'c_felt': ('cargo', '#b5161c', 0.92, 0.0, 1.0),
    'c_velvet': ('cargo', '#6b452b', 0.95, 0.0, 1.0),
    'c_rope': ('cargo', '#b29a6c', 0.92, 0.0, 1.0),
    'c_strap': ('cargo', '#1d1d1f', 0.75, 0.0, 0.8),
    'c_strap_light': ('cargo', '#d8d5cc', 0.75, 0.0, 0.8),
    'c_wood': ('cargo', '#5b4330', 0.88, 0.0, 1.0),
    'c_wood_light': ('cargo', '#c09a68', 0.70, 0.0, 0.7),
    'c_olive': ('cargo', '#474c34', 0.86, 0.0, 1.0),
    'c_mustard': ('cargo', '#b07a24', 0.72, 0.0, 0.8),
    'c_canvas': ('cargo', '#8c8468', 0.90, 0.0, 1.0),
    'c_teal': ('cargo', '#2d6f78', 0.45, 0.0, 0.2),
    'c_steel': ('cargo', '#8f9093', 0.40, 1.0, 0.2),
    'c_lens': ('cargo', '#e6eaee', 0.08, 0.0, 0.0),
    'fir': ('fir', '#ffffff', 0.85, 0.0, 0.0),
    'bulb': ('bulb', '#ffd9a0', 0.4, 0.0, 0.0),
})
L.NAMES[:] = list(L.FINISH)
L.INDEX.update({n: i for i, n in enumerate(L.NAMES)})
DECK = 1.850


def sprig(o, d, up, length, width, cell=None, curl=0.0):
    d, up = unit(d), np.asarray(up, float)
    s = unit(np.cross(d, up))
    n = np.cross(s, d)
    u0 = 0.5 * (cell if cell is not None else random.randrange(2))
    rows = []
    for t in (0.0, 0.55, 1.0):
        c = np.asarray(o, float) + d * length * t - n * curl * t * t
        rows.append((c - s * width / 2, c + s * width / 2, t))
    v, uv, f, quv = [], [], [], []
    for a, b, t in rows:
        v += [a, b]
    for i in range(2):
        f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        t0, t1 = rows[i][2], rows[i + 1][2]
        quv.append([(u0 + 0.01, t0), (u0 + 0.49, t0), (u0 + 0.49, t1), (u0 + 0.01, t1)])
    p = Part(v, f, fin='fir')
    p.uv = np.array(quv, float)
    p.n = np.tile(unit(n + d * 0.25), (len(f), 4, 1))
    return p


def fir_tree(x=-0.235):
    random.seed(4)
    y, z0, length = DECK + 0.235, -0.330, 1.980
    parts = [tube([(x, y - 0.02, z0 - 0.09), (x, y, z0 + 0.6), (x, y, z0 + length * 0.96)], [0.030, 0.022, 0.006], 7, 'c_wood')]
    parts.append(revolve([(0.0305, 0.0), (0.0305, 0.004), (0.0, 0.004)], 10, (x, y - 0.02, z0 - 0.090), (0, 0, -1), 'c_wood_light'))
    layers = 7 if L.LOD else 12
    for i in range(layers):
        t = i / (layers - 1)
        z = z0 + 0.05 + (length - 0.26) * t ** 0.92
        radius = 0.330 * (1 - t) ** 0.72 + 0.055
        count = max(4, int(round((5 if L.LOD else 9) * (1 - 0.45 * t))))
        for k in range(count):
            a = 2 * math.pi * (k + 0.5 * (i % 2) + random.uniform(-0.2, 0.2)) / count
            out = np.array([math.cos(a), math.sin(a), 0])
            lean = random.uniform(0.95, 1.35)
            d = unit(out + np.array([0, 0, lean]))
            ln = radius / math.sin(math.atan2(1, lean)) * random.uniform(0.86, 1.08)
            tip = y + d[1] * ln
            if tip < DECK + 0.02:
                d = unit(d * [1.15, max(0.0, (DECK + 0.02 - y) / (d[1] * ln)), 1])
            o = np.array([x, y, z]) + out * 0.012
            w = 0.60 * ln * random.uniform(0.85, 1.1)
            parts.append(sprig(o, d, out, ln, max(0.12, min(w, 0.30)), curl=0.05))
            if not L.LOD and k % 2 == 0:
                parts.append(sprig(o, d, np.cross(d, out), ln * 0.92, max(0.10, min(w, 0.26)), curl=0.0))
    parts.append(sprig((x, y, z0 + length - 0.20), (0, 0.02, 1), (0, 1, 0), 0.24, 0.16))
    parts.append(sprig((x, y, z0 + length - 0.20), (0, 0.02, 1), (1, 0, 0), 0.24, 0.16))
    for zc, rx, ry in ((0.10, 0.285, 0.232), (0.62, 0.225, 0.195), (1.12, 0.160, 0.150)):
        a = np.linspace(-0.35, math.pi + 0.35, 6 if L.LOD else 13)
        loop = [(x + rx * math.cos(q), y + ry * math.sin(q), zc + 0.01 * math.sin(3 * q)) for q in a]
        loop = [(x + rx + 0.055, DECK - 0.012, zc)] + loop + [(x - rx - 0.055, DECK - 0.012, zc)]
        parts.append(tube(loop, 0.0062, 5, 'c_rope', caps=False))
    return parts


def bow(c, n, up, r, fin):
    n, up = unit(n), unit(up)
    s = np.cross(up, n)
    parts = []
    for q in (-1, 1):
        ring = []
        for a in np.linspace(-0.55, 0.55, 5 if L.LOD else 7):
            t = (a + 0.55) / 1.1
            k = math.sin(math.pi * t)
            ring.append(np.asarray(c) + s * q * r * k * 1.0 + n * r * (0.62 * math.sin(2 * math.pi * t) * 0.5 + 0.30 * k) + up * 0.0)
        a = [p + up * r * 0.20 * (0.45 + 0.55 * math.sin(math.pi * i / (len(ring) - 1))) for i, p in enumerate(ring)]
        b = [p - up * r * 0.20 * (0.45 + 0.55 * math.sin(math.pi * i / (len(ring) - 1))) for i, p in enumerate(ring)]
        parts.append(loft([a, b], fin, ring=False, caps=False, angle=70))
        parts.append(loft([b, a], fin, ring=False, caps=False, angle=70))
        e = np.asarray(c) + s * q * r * 0.55 - up * r * 0.95 + n * r * 0.10
        w = s * 0.18 * r
        for flip in (False, True):
            t = Part([np.asarray(c) - w * 0.5, np.asarray(c) + w * 0.5, e + w, e - w], [(0, 1, 2, 3)], fin=fin)
            soft(t)
            if (t.n[0, 0] @ n < 0) != flip:
                t.flip()
            t.v = t.v + n * 0.002
            parts.append(t)
    parts.append(rbox((r * 0.34, r * 0.34, r * 0.26), (0, 0, 0), r * 0.08, 1, fin, rot=np.stack([s, up, n], 1)).move(*(np.asarray(c) + n * r * 0.12)))
    return parts


def gift(c, size, paper, ribbon, yaw=0.0):
    w, h, d = size
    parts = [cbox(size, (0, h / 2, 0), 0.005, paper)]
    t = 0.0015
    b = min(w, d) * 0.13
    parts.append(slab((b, h + 2 * t, d + 2 * t), (0, h / 2, 0), ribbon))
    parts.append(slab((w + 2 * t, h + 2 * t + 0.0006, b), (0, h / 2, 0), ribbon))
    parts += bow((0, h + 0.004, 0), (0, 1, 0), (0, 0, -1), min(w, d) * 0.34, ribbon)
    return join(parts).rot('y', yaw).move(*c)


def wreath(c):
    random.seed(9)
    c = np.asarray(c, float)
    r = 0.150
    ring = [c + np.array([r * math.cos(a), r * math.sin(a), 0]) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)]
    parts = [tube(ring, 0.014, 5, 'c_wood', closed=True, up=(0, 0, 1))]
    n = 16 if L.LOD else 34
    for i in range(n):
        a = 2 * math.pi * i / n
        e = np.array([math.cos(a), math.sin(a), 0])
        t = np.array([-math.sin(a), math.cos(a), 0])
        side = (-1, 0, 1)[i % 3]
        d = unit(t + e * 0.55 * side + np.array([0, 0, -0.42 + 0.25 * abs(side)]))
        parts.append(sprig(c + e * (r + 0.008 * side), d, (0, 0, -1), 0.105, 0.075, curl=0.01))
    for i in range(9):
        a = 2 * math.pi * (i + 0.35) / 9
        e = np.array([math.cos(a), math.sin(a), 0])
        parts.append(L.revolve([(0, -0.009), (0.0078, -0.0045), (0.0078, 0.0045), (0, 0.009)], 7, c + e * (r + random.uniform(-0.018, 0.018)) + np.array([0, 0, -0.026]), (0, 0, -1), 'c_red', smooth=100))
    parts += bow(c + np.array([0.118, 0.118, -0.036]), (0, 0, -1), (-0.7, 0.7, 0), 0.050, 'c_red')
    bulbs = []
    for i in range(6 if L.LOD else 10):
        a = 2 * math.pi * (i + 0.8) / (6 if L.LOD else 10)
        e = np.array([math.cos(a), math.sin(a), 0])
        lamp = revolve([(0.0, -0.011), (0.0085, -0.005), (0.0085, 0.004), (0.0, 0.010)], 6, c + e * (r + 0.022 * (-1) ** i) + np.array([0, 0, -0.040]), (0, 0, -1), 'bulb', smooth=100)
        lamp.uv = np.full((len(lamp.f), 4, 2), (i * 0.618034 + 0.31) % 1)
        bulbs.append(lamp)
    return parts, bulbs


def antler(s):
    o = np.array([s * 0.585, 1.915, -0.355])
    k = lambda x, y, z: o + np.array([s * x, y, z])
    main = fillet([k(0, 0, 0), k(0.030, 0.110, 0.012), k(0.115, 0.215, 0.030), k(0.120, 0.350, 0.020)], 0.10, 4)
    n = len(main)
    parts = [tube(main, np.linspace(0.0195, 0.0105, n), 7, 'c_velvet')]
    for a, b, c in ((k(0.036, 0.118, 0.013), k(-0.020, 0.170, 0.000), k(-0.030, 0.232, -0.010)), (k(0.088, 0.180, 0.024), k(0.155, 0.205, 0.030), k(0.196, 0.272, 0.024))):
        path = fillet([a, b, c], 0.05, 3)
        parts.append(tube(path, np.linspace(0.0150, 0.0095, len(path)), 6, 'c_velvet'))
    parts.append(cylinder(0.026, 0.030, o - np.array([0, 0.016, 0]), (0, 1, 0), 10, 0.004, 'c_strap'))
    return parts


def fairy(count=30):
    import car_ext
    r = car_ext.RACK
    loop = rnd([(-r['x'], r['z0']), (r['x'], r['z0']), (r['x'], r['z1']), (-r['x'], r['z1'])], 0.085, 22)
    seg = np.linalg.norm(np.roll(loop, -1, 0) - loop, axis=1)
    run = np.concatenate([[0], np.cumsum(seg)])
    closed = np.concatenate([loop, loop[:1]])

    def at(s):
        s = s % run[-1]
        return np.array([np.interp(s, run, closed[:, 0]), np.interp(s, run, closed[:, 1])])
    wire, bulbs = [], []
    c = np.array([0, 0.6])
    step = run[-1] / count
    for i in range(count):
        for t in (0.0, 0.5):
            p = at((i + t) * step)
            out = unit(p - c)
            q = p + out * 0.020
            wire.append((q[0], r['top'] + (0.010 if t == 0 else -0.032), q[1]))
        p = at((i + 0.5) * step)
        out = unit(p - c)
        q = p + out * 0.024
        lamp = revolve([(0.0, -0.046), (0.0100, -0.038), (0.0122, -0.026), (0.0070, -0.010), (0.0, -0.010)], 6, (q[0], r['top'] - 0.030, q[1]), fin='bulb', smooth=100)
        lamp.uv = np.full((len(lamp.f), 4, 2), (i * 0.618034) % 1)
        bulbs.append(lamp)
        bulbs.append(revolve([(0.0062, -0.011), (0.0062, 0.004), (0, 0.004)], 5, (q[0], r['top'] - 0.030, q[1]), fin='c_strap'))
    return [tube(wire, 0.0030, 4, 'c_strap', closed=True, up=(0, 1, 0))], bulbs


def natal():
    parts = fir_tree()
    parts.append(gift((0.330, DECK, 0.060), (0.300, 0.230, 0.300), 'c_paper', 'c_red', 0.12))
    parts.append(gift((0.300, DECK, 0.480), (0.360, 0.170, 0.280), 'c_paper_black', 'c_paper', -0.10))
    parts.append(gift((0.355, DECK, 0.900), (0.260, 0.260, 0.260), 'c_red', 'c_paper', 0.20))
    parts.append(gift((0.270, DECK + 0.170, 0.470), (0.200, 0.130, 0.170), 'c_kraft', 'c_paper', 0.35))
    parts.append(gift((0.340, DECK, 1.290), (0.300, 0.150, 0.340), 'c_kraft', 'c_paper_black', -0.06))
    for z in (0.06, 0.90):
        strap = [(0.640, DECK + 0.02, z), (0.545, DECK + 0.236 + (0.030 if z > 0.5 else 0), z), (0.120, DECK + 0.236 + (0.030 if z > 0.5 else 0), z), (0.075, DECK, z)]
        parts.append(tube(strap, 0.011, 4, 'c_strap', squash=0.14, caps=False, up=(0, 0, 1)))
    leaves, sparks = wreath((0, 0.8785, -1.966))
    parts += leaves
    for s in (-1, 1):
        parts += antler(s)
    parts.append(revolve([(0.0, -0.056), (0.022, -0.052), (0.041, -0.039), (0.053, -0.020), (0.057, 0.0), (0.053, 0.020), (0.041, 0.039), (0.022, 0.052), (0.0, 0.056)], 16, (0, 1.052, -2.060), (0, 0, -1), 'c_felt', smooth=100))
    wire, bulbs = fairy(16 if L.LOD else 34)
    node('cargo_natal', parts, wire, bulbs + sparks)


def surfboard(length, width, scheme):
    n = 9 if L.LOD else 18
    t = np.linspace(0, 1, n)
    t = 0.5 - 0.5 * np.cos(math.pi * t)
    half = width / 2 * np.clip(np.sin(math.pi * np.clip(t, 0, 1) ** 0.86) ** 0.52, 0.02, 1)
    half = np.where(t > 0.86, np.maximum(half, width / 2 * 0.36 * np.clip((1.012 - t) / 0.14, 0, 1) ** 0.45), half)
    half[0], half[-1] = 0.006, width * 0.07
    thick = 0.066 * np.clip(np.sin(math.pi * np.clip(t * 0.92 + 0.04, 0, 1)) ** 0.55, 0.12, 1)
    rocker = 0.115 * np.clip((0.35 - t) / 0.35, 0, 1) ** 2 + 0.030 * np.clip((t - 0.75) / 0.25, 0, 1) ** 2
    prof = [(0.0, 0.5), (0.10, 0.5), (0.14, 0.495), (0.55, 0.45), (0.62, 0.43), (0.90, 0.24), (1.0, 0.0), (0.90, -0.26), (0.60, -0.45), (0.14, -0.5), (0.0, -0.5)]
    ring = prof + [(-x, y) for x, y in prof[-2:0:-1]]
    rings = [[(x * h, c * w + r, (q - 0.5) * length) for x, c in ring] for q, h, w, r in zip(t, half, thick, rocker)]
    p = orient(loft(rings, scheme[0], ring=True, caps=True, angle=60), (0, 1, 0))
    c = np.array([p.v[f[f >= 0]].mean(0) for f in p.f])
    q = c[:, 2] / length + 0.5
    h = np.maximum(np.interp(q, t, half), 1e-4)
    rel = np.abs(c[:, 0]) / h
    p.fin[(rel > 0.10) & (rel < 0.14)] = L.INDEX[scheme[1]]
    p.fin[(rel > 0.55) & (rel < 0.62)] = L.INDEX[scheme[1]]
    if len(scheme) > 2:
        p.fin[q < 0.16] = L.INDEX[scheme[2]]
    fins = []
    for x, z, k in ((0.0, 0.415, 1.0), (-0.115, 0.330, 0.85), (0.115, 0.330, 0.85)):
        out = rnd([(0, 0), (0.105 * k, 0), (0.125 * k, 0.105 * k), (0.095 * k, 0.110 * k)], 0.012)
        zz = z * length
        base = -float(np.interp(z + 0.5, t, thick)) * 0.5 + float(np.interp(z + 0.5, t, rocker)) + 0.006
        fins.append(panel(Plane((x + 0.004, base, zz), (0, 0, 1), (0, -1, 0)), out, fin=scheme[1], lip=0.002, depth=0.008, back=True))
    return join(p, fins)


def praia():
    a = surfboard(2.02, 0.520, ('c_white', 'c_black'))
    b = surfboard(1.86, 0.500, ('c_black', 'c_white', 'c_white'))
    flip = rotation('z', math.pi)
    a.matrix(flip).rot('y', 0.030).move(-0.330, DECK + 0.034, 0.610)
    b.matrix(flip).rot('y', -0.075).move(-0.255, DECK + 0.108, 0.640)
    parts = [a, b]
    parts.append(L.logo(0.230, (-0.262, DECK + 0.108 + 0.0335, 0.560), (1, 0, 0), (0, 0, -1), 0.0012, 0, 'c_white', steps=2, walls=False).rot('y', -0.075, (-0.262, 0, 0.560)))
    for z in (0.050, 1.120):
        path = [(-0.645, DECK + 0.010, z), (-0.625, DECK + 0.070, z), (-0.500, DECK + 0.150, z), (-0.250, DECK + 0.156, z), (-0.030, DECK + 0.142, z), (0.005, DECK + 0.050, z), (0.015, DECK - 0.004, z)]
        parts.append(tube(path, 0.0140, 4, 'c_strap', squash=0.12, caps=False, up=(0, 0, 1)))
        parts.append(cbox((0.040, 0.012, 0.046), (-0.130, DECK + 0.158, z), 0.003, 'c_steel'))
    u0, u1 = np.array([0.130, DECK + 0.062, -0.330]), np.array([0.130, DECK + 0.062, 1.560])
    n = 10 if L.LOD else 16
    folds = []
    for t, r in ((0.12, 0.020), (0.16, 0.050), (0.45, 0.062), (0.72, 0.046), (0.88, 0.020)):
        c = u0 + (u1 - u0) * t
        folds.append([c + np.array([math.cos(q), math.sin(q), 0]) * r * (1.0 if i % 2 else 0.80) for i, q in enumerate(np.linspace(0, 2 * math.pi, n, endpoint=False))])
    f = orient(loft(folds, 'c_white', ring=True, caps=True, angle=70), (0, 1, 0))
    col = np.array([math.atan2(*(f.v[q[q >= 0]].mean(0)[:2] - u0[:2])[::-1]) for q in f.f])
    f.fin[(np.floor((col + math.pi) / (2 * math.pi) * n / 2).astype(int) % 2) == 0] = L.INDEX['c_black']
    parts.append(f)
    parts.append(tube([u0, u1], 0.0135, 7, 'c_wood_light'))
    parts.append(tube([u0 + (0, 0, 1.02), u0 + (0, 0, 1.05)], 0.057, 10, 'c_strap', caps=False))
    c = np.array([0.420, DECK, 0.250])
    parts.append(rbox((0.330, 0.270, 0.520), c + (0, 0.140, 0), 0.030, 3, 'c_white'))
    parts.append(rbox((0.346, 0.070, 0.536), c + (0, 0.305, 0), 0.026, 3, 'c_teal'))
    parts.append(cbox((0.060, 0.012, 0.300), c + (0, 0.345, 0), 0.004, 'c_white'))
    for s in (-1, 1):
        parts.append(tube(fillet([c + (0, 0.230, s * 0.258), c + (0, 0.230, s * 0.292)], 0.01, 2), 0.030, 6, 'c_teal'))
        parts.append(cbox((0.014, 0.060, 0.040), c + (-0.170, 0.255, s * 0.120), 0.003, 'c_black'))
    for i, (z, fin) in enumerate(((0.760, 'c_white'), (0.930, 'c_teal'), (1.095, 'c_black'))):
        spiral = [(0.0, 0.0), (0.030, 0.0), (0.030, 0.003), (0.052, 0.003), (0.052, 0.0), (0.074, 0.0), (0.078, 0.006), (0.078, 0.374), (0.074, 0.380), (0.0, 0.380)]
        parts.append(revolve(spiral, 14, (0.235, DECK + 0.078, z), (1, 0, 0), fin, smooth=40))
        parts.append(revolve([(0.0785, 0.0), (0.0795, 0.004), (0.0795, 0.040), (0.0785, 0.044)], 14, (0.395, DECK + 0.078, z), (1, 0, 0), 'c_black' if fin != 'c_black' else 'c_white'))
    node('cargo_praia', parts)


def jerry(c, yaw, fin):
    parts = [rbox((0.168, 0.400, 0.345), (0, 0.205, 0), 0.030, 2, fin)]
    for s in (-1, 1):
        for a in (-1, 1):
            parts.append(slab((0.010, 0.022, 0.360), (s * 0.083, 0.200, 0), fin, rot=rotation('x', a * 0.76)))
    for x in (-0.045, 0.0, 0.045):
        parts.append(tube(fillet([(x, 0.395, -0.100), (x, 0.440, -0.075), (x, 0.440, 0.060), (x, 0.395, 0.085)], 0.02, 2), 0.0075, 5, fin, caps=False))
    parts.append(cylinder(0.030, 0.050, (0, 0.392, 0.125), (0, 0.8, 0.6), 10, 0.005, 'c_black'))
    return join(parts).rot('y', yaw).move(*c)


def roll(c, r, length, fin, straps, axis=(1, 0, 0)):
    ax = unit(axis)
    o = np.asarray(c, float) - ax * length / 2
    prof = [(0.0, 0.010), (r * 0.30, 0.010), (r * 0.30, 0.0), (r * 0.42, 0.0), (r * 0.42, 0.008), (r * 0.62, 0.008), (r * 0.62, 0.0), (r * 0.74, 0.0), (r * 0.74, 0.008), (r * 0.90, 0.006), (r, 0.022)]
    for t in (0.18, 0.5, 0.82):
        prof += [(r * 1.0, length * (t - 0.075)), (r * 0.93, length * t), (r * 1.0, length * (t + 0.075))]
    prof += [(r, length - 0.022), (r * 0.90, length - 0.006), (r * 0.42, length - 0.004), (0.0, length - 0.012)]
    parts = [revolve(prof, 18, o, ax, fin, smooth=44)]
    for t in (0.18, 0.5, 0.82):
        parts.append(revolve([(r * 0.945, length * t - 0.018), (r * 0.965, length * t - 0.016), (r * 0.965, length * t + 0.016), (r * 0.945, length * t + 0.018)], 18, o, ax, straps, smooth=30))
    return parts


def serra():
    parts = roll((0.0, DECK + 0.142, -0.150), 0.142, 1.140, 'c_canvas', 'c_strap')
    parts += roll((-0.060, DECK + 0.105, 0.115), 0.105, 0.980, 'c_olive', 'c_strap_light')

    def sag(v):
        t = np.abs(v[:, 2]) / 0.36
        v[:, 1] *= 1 - 0.16 * t ** 2
        v[:, 0] *= 1 - 0.10 * t ** 2
        return v
    parts.append(rbox((0.400, 0.290, 0.720), (-0.390, DECK + 0.142, 0.640), 0.100, 3, 'c_mustard', warp=sag, cuts=2))
    for z in (0.44, 0.84):
        ring = [(-0.390 + 0.204 * math.cos(a), DECK + 0.142 + 0.144 * math.sin(a), z) for a in np.linspace(-0.6, math.pi + 0.6, 12)]
        parts.append(tube(ring, 0.017, 4, 'c_strap', squash=0.16, caps=False, up=(0, 0, 1)))
    parts.append(tube(fillet([(-0.390, DECK + 0.282, 0.46), (-0.390, DECK + 0.335, 0.52), (-0.390, DECK + 0.335, 0.76), (-0.390, DECK + 0.282, 0.82)], 0.03, 2), 0.011, 5, 'c_strap', caps=False))
    parts.append(jerry((0.500, DECK, 0.420), 0.0, 'c_olive'))
    parts.append(jerry((0.310, DECK, 0.420), 0.0, 'c_olive'))
    parts.append(tube([(0.620, DECK + 0.18, 0.420), (0.595, DECK + 0.300, 0.420), (0.215, DECK + 0.300, 0.420), (0.200, DECK, 0.420)], 0.015, 4, 'c_strap', squash=0.14, caps=False, up=(0, 0, 1)))
    random.seed(12)
    logs = [(-0.10, 0.052), (0.02, 0.050), (0.135, 0.055), (-0.045, 0.142), (0.075, 0.145), (0.015, 0.230)]
    for x, y in logs:
        r = random.uniform(0.046, 0.055)
        ln = random.uniform(0.40, 0.46)
        z = 1.300 + random.uniform(-0.02, 0.02)
        c = np.array([0.330 + x, DECK + y, z - ln / 2])
        parts.append(revolve([(r * 0.98, 0.0), (r, 0.004), (r * 1.03, ln * 0.5), (r, ln - 0.004), (r * 0.98, ln)], 9, c, (0, 0, 1), 'c_wood', smooth=60))
        parts.append(revolve([(0.0, 0.0), (r * 0.98, 0.0)], 9, c, (0, 0, 1), 'c_wood_light'))
        parts.append(revolve([(r * 0.98, ln), (0.0, ln)], 9, c, (0, 0, 1), 'c_wood_light'))
    for z in (1.19, 1.41):
        ring = [(0.500, DECK + 0.0, z), (0.522, DECK + 0.060, z), (0.480, DECK + 0.150, z), (0.400, DECK + 0.268, z), (0.300, DECK + 0.268, z), (0.190, DECK + 0.120, z), (0.170, DECK + 0.050, z), (0.190, DECK, z)]
        parts.append(tube(ring, 0.0065, 5, 'c_rope', caps=False))
    for i in range(5):
        a = np.linspace(0, 2 * math.pi, 12 if L.LOD else 20, endpoint=False)
        r = 0.150 - 0.012 * (i % 3)
        parts.append(tube([(-0.330 + r * math.cos(q), DECK + 0.014 + 0.019 * i + 0.004 * math.sin(2 * q + i), 1.300 + r * math.sin(q)) for q in a], 0.0105, 5, 'c_rope', closed=True, up=(0, 1, 0)))
    y, x = 1.948, 0.672
    parts.append(tube([(x, y, 0.02), (x, y, 1.080)], 0.0155, 7, 'c_wood_light'))
    parts.append(tube(fillet([(x, y - 0.052, 0.0), (x, y - 0.052, -0.065), (x, y + 0.052, -0.065), (x, y + 0.052, 0.0), (x, y, 0.030)], 0.025, 2), 0.0095, 6, 'c_black'))
    blade = rnd([(-0.082, 0.0), (0.082, 0.0), (0.088, 0.170), (0.0, 0.245), (-0.088, 0.170)], 0.022)
    parts.append(panel(Plane((x + 0.012, y, 1.080), (0, -1, 0), (0, 0, 1)), blade, fin='c_steel', lip=0.002, depth=0.005, back=True))
    parts.append(tube([(x, y, 1.030), (x + 0.004, y, 1.140)], [0.019, 0.012], 7, 'c_steel'))
    for z in (0.300, 0.900):
        parts.append(cbox((0.052, 0.060, 0.026), (x - 0.008, y - 0.006, z), 0.005, 'c_strap'))
    for s in (-1, 1):
        o = np.array([s * 0.360, 2.035, -0.400])
        parts.append(revolve([(0.0, 0.0), (0.030, 0.002), (0.062, 0.022), (0.082, 0.062), (0.086, 0.074), (0.086, 0.088), (0.079, 0.090), (0.077, 0.082)], 18, o, (0, 0, -1), 'c_black', smooth=50))
        parts.append(revolve([(0.077, 0.083), (0.050, 0.089), (0.0, 0.092)], 18, o, (0, 0, -1), 'c_lens', smooth=60))
        parts.append(tube([o + (0, -0.080, -0.045), o + (0, -0.125, -0.030)], 0.009, 6, 'c_black'))
        parts.append(slab((0.004, 0.140, 0.006), o + (0, 0, -0.094), 'c_black'))
        parts.append(slab((0.140, 0.004, 0.006), o + (0, 0, -0.094), 'c_black'))
    node('cargo_serra', parts)


def build():
    L.run(natal, praia, serra)
