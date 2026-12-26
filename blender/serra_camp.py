from serra_village import *

FIRE = (-297.5, 66.5)


def canvas_sheet(c, grid, m, both=True, dark=None, thick=0.02, trim_=None):
    g = np.asarray(grid, float)
    du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g[0], axis=0), axis=1))])
    dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g[:, 0], axis=0), axis=1))])
    uv = [[(u, v) for u in du] for v in dv]
    c.sheet(g, m, uv=uv, dark=dark)
    if both:
        n = np.cross(g[1:, 1:] - g[:-1, :-1], g[1:, :-1] - g[:-1, 1:])
        n = n.reshape(-1, 3).sum(0)
        n /= np.linalg.norm(n) + 1e-9
        c.sheet(g - n * thick, m, uv=uv, flip=True, dark=np.full(g.shape[:2], 0.25) if dark is None else np.clip(np.asarray(dark) + 0.2, 0, 1))


def ridge_tent(c, w=3.0, d=4.0, h=2.5, m='canvas', patch_=None, seed=0, band=None):
    r = random.Random(seed)
    nu, nv = 9, 7
    wall = 0.32
    ridge = lambda v: h - 0.16 * math.sin(math.pi * v)
    for s in (-1, 1):
        g = []
        for j in range(nv + 1):
            q = j / nv
            row = []
            for i in range(nu + 1):
                v = i / nu
                sag_ = 0.17 * math.sin(math.pi * q) * (0.6 + 0.4 * math.sin(math.pi * v)) + 0.035 * math.sin(v * math.pi * 6) * q
                x = lerp(0.03, w / 2, q ** 0.94) - sag_ * 0.7
                y = lerp(ridge(v), wall * 0.12 + 0.07 * abs(math.sin(v * math.pi * 4)), q) - sag_ * 0.55
                row.append((s * x, y, lerp(-d / 2, d / 2, v)))
            g.append(row)
        g = np.array(g)
        canvas_sheet(c, g if s > 0 else g[:, ::-1], m)
        if band:
            canvas_sheet(c, (g[4:6] + (s * 0.02, 0.02, 0)) if s > 0 else (g[4:6] + (s * 0.02, 0.02, 0))[:, ::-1], band, both=False)
        if patch_:
            k, t = r.uniform(0.25, 0.7), r.uniform(0.3, 0.55)
            a = lambda u, q: (s * (lerp(0.03, w / 2, q ** 0.94) - 0.17 * math.sin(math.pi * q) * 0.6 + 0.03), lerp(ridge(u), wall * 0.12, q) - 0.17 * math.sin(math.pi * q) * 0.4 + 0.03, lerp(-d / 2, d / 2, u))
            p = [[a(k + du, t + dq) for du in (0, 0.06, 0.13)] for dq in (0, 0.09, 0.18)]
            canvas_sheet(c, p if s > 0 else [q[::-1] for q in p], patch_, both=False)
    for z, back in ((-d / 2, False), (d / 2, True)):
        for s in (-1, 1):
            c.log((s * (w / 2 + 0.12), -0.3, z), (-s * 0.42, h + 0.62, z), 0.085, 0.065, 'bark', 8, 2, 0.04, cap_m='wood_plain')
        c.lashing((0, h + 0.08, z), (1, 0, 0), 0.24, 0.3, 4, 0.026)
        if back:
            g = [[(x * lerp(1, 0.04, q), lerp(0.05, ridge(1), q), z - 0.05 + 0.05 * math.sin(x * 5)) for x in np.linspace(-w / 2 + 0.1, w / 2 - 0.1, 7)] for q in np.linspace(0, 1, 5)]
            canvas_sheet(c, g, m)
        else:
            for s in (-1, 1):
                g = []
                for q in np.linspace(0, 1, 6):
                    out = s * lerp(w / 2 - 0.1, 0.05, q)
                    inn = s * lerp(w / 2 * 0.58 + 0.1 * math.sin(q * 6), 0.02, q ** 0.7)
                    g.append([(lerp(out, inn, t), lerp(0.05, ridge(0) - 0.02, q), z - 0.03 - 0.22 * math.sin(math.pi * t) * (1 - q)) for t in np.linspace(0, 1, 5)])
                canvas_sheet(c, g if s < 0 else [row[::-1] for row in g], m)
                c.tube([(s * w * 0.31, 1.0, z - 0.12), (s * w * 0.38, 0.95, z - 0.2), (s * w * 0.44, 0.98, z - 0.1)], 0.025, 'cloth_red', 5)
    c.log((0, h + 0.03, -d / 2 - 0.35), (0, h + 0.03, d / 2 + 0.35), 0.075, 0.07, 'bark', 8, 3, 0.03, cap_m='wood_plain')
    for s in (-1, 1):
        for z in (-d / 2, 0, d / 2):
            e = (s * (w / 2 + 1.05), 0.02, z * 1.12)
            c.tube([(s * (w / 2 - 0.55), 0.85, z), e], 0.012, ROPE, 4)
            c.log((e[0] - s * 0.05, -0.2, e[2]), (e[0] + s * 0.1, 0.24, e[2]), 0.035, 0.028, 'wood_plain', 6)
    c.beam((0, 0.04, -d / 2 + 0.5), (0, 0.04, d / 2 - 0.2), w * 0.72, 0.06, 'planks_deck', 0.0)
    for s in (-1, 1):
        c.beam((s * 0.52, 0.17, -d / 2 + 0.9), (s * 0.52, 0.17, d / 2 - 0.4), 0.72, 0.2, 'knit' if s < 0 else 'cloth_red', 0.06, segments=2, wobble=0.03)
        c.beam((s * 0.52 - 0.28, 0.33, d / 2 - 0.65), (s * 0.52 + 0.28, 0.33, d / 2 - 0.65), 0.32, 0.14, 'cloth_white', 0.05)


def bell_tent(c, r=2.4, h=3.3, wall=0.95, m='canvas', stripe='cloth_red', seed=0, n=12):
    P_ = lambda a, q, y: (math.cos(a) * q, y, math.sin(a) * q)
    for i in range(n):
        a0, a1 = -math.pi / 2 + TAU * (i - 0.5) / n, -math.pi / 2 + TAU * (i + 0.5) / n
        g = []
        for q in np.linspace(0, 1, 6):
            row = []
            for t in np.linspace(0, 1, 4):
                a = lerp(a0, a1, t)
                k = math.sin(math.pi * t)
                rad = lerp(0.12, r + 0.12, q) * (1 - 0.035 * k * q)
                y = lerp(h, wall, q) - 0.26 * math.sin(math.pi * q) * 0.75 - 0.05 * k * q
                row.append(P_(a, rad, y))
            g.append(row)
        canvas_sheet(c, g, m if i % 2 or not stripe else stripe)
        g = [[P_(lerp(a0, a1, t), r + 0.13 - 0.03 * math.sin(math.pi * t), wall - 0.05 * math.sin(math.pi * t) + 0.02 - q * (0.2 + 0.1 * math.sin(math.pi * t))) for t in np.linspace(0, 1, 5)] for q in (0, 1)]
        canvas_sheet(c, g, stripe or m)
        if i:
            g = [[P_(lerp(a0, a1, t), r - 0.03 + 0.05 * q * math.sin(TAU * t), lerp(wall - 0.05, 0.0, q)) for t in np.linspace(0, 1, 4)] for q in (0, 0.5, 1)]
            canvas_sheet(c, g, m)
        p = P_(a0, r, 0)
        c.log(P_(a0, r, -0.2), P_(a0, r + 0.02, wall + 0.12), 0.045, 0.04, 'bark', 6, lip=0)
        e = P_(a0, r + 1.35, 0.02)
        c.tube([P_(a0, r + 0.1, wall), e], 0.012, ROPE, 4)
        c.log(P_(a0, r + 1.32, -0.2), P_(a0, r + 1.45, 0.24), 0.035, 0.028, 'wood_plain', 6)
    for s in (-1, 1):
        c.tube([(s * 0.62, wall - 0.1, -r + 0.05), (s * 0.72, 0.5, -r - 0.05), (s * 0.66, 0.05, -r + 0.02)], 0.11, m, 7)
    c.log((0, -0.1, 0), (0, h + 0.55, 0), 0.075, 0.06, 'bark', 8)
    knob(c, (0, h + 0.55, 0), 0.11)
    c.lathe([(0.3, h - 0.34), (0.2, h - 0.05), (0.07, h + 0.14)], stripe or 'cloth_red', 12)
    disc(c, (0, 0.05, 0), r - 0.15, 'knit', 16, rotation(0, -math.pi / 2))
    for i, (x, z, a, mm) in enumerate(((-1.15, 0.35, 0.2, 'cloth_blue'), (1.1, 0.45, -0.2, 'cloth_green'))):
        with c.at((x, 0, z), yaw=a):
            c.beam((0, 0.17, -0.85), (0, 0.17, 0.95), 0.72, 0.22, mm, 0.06, segments=2, wobble=0.03)
            c.beam((-0.27, 0.35, 0.72), (0.27, 0.35, 0.72), 0.3, 0.14, 'cloth_white', 0.05)


def section(w, y0, y1, r=0.32, n=5):
    pts = []
    for cx, cy, a0 in ((w - r, y0 + r, -math.pi / 2), (w - r, y1 - r, 0), (-w + r, y1 - r, math.pi / 2), (-w + r, y0 + r, math.pi)):
        for i in range(n):
            a = a0 + math.pi / 2 * i / (n - 1)
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def camper(c, low='paint_yellow', high='paint_white'):
    zs = (-2.5, -2.46, -2.32, -2.0, -1.4, 0.0, 1.4, 2.05, 2.36, 2.46)
    nose = lambda z: 1 - 0.13 * smoothstep(1.7, 2.5, abs(z)) ** 1.5 - 0.02
    slope = lambda z: 0.42 * smoothstep(-1.2, -2.5, z) + 0.12 * smoothstep(1.9, 2.46, z)
    lower, upper = [], []
    for z in zs[::-1]:
        k = nose(z)
        w = 0.98 * k
        lower.append([(x, y, z) for x, y in section(w, 0.42 + 0.1 * (1 - k) * 4, 1.22, 0.17, 4)])
        up = [(x * (1 - 0.13 * smoothstep(1.2, 2.2, y)), y, z + slope(z) * smoothstep(1.2, 2.2, y)) for x, y in section(w * 0.985, 1.14, 2.22 - 0.05 * (1 - k), 0.3, 5)]
        upper.append(up)
    c.rings(lower, low, caps=(True, True))
    c.rings(upper, high, caps=(True, True))
    for s in (-1, 1):
        c.path_beam([(s * 0.985 * nose(z), 1.2, z) for z in zs], 0.05, 0.06, 'metal_brushed', 0.0, up=(0, 1, 0))
        for i, (z0, z1) in enumerate(((-1.72, -0.86), (-0.74, 0.32), (0.44, 1.62))):
            x = lambda y, z: s * (0.98 * nose(z) * 0.985 * (1 - 0.13 * smoothstep(1.2, 2.2, y)) + 0.012)
            q = [(x(1.36, z0), 1.36, z0 + slope(z0) * 0.1), (x(1.36, z1), 1.36, z1), (x(1.93, z1), 1.93, z1), (x(1.93, z0), 1.93, z0 + slope(z0) * 0.55)]
            c.raw(q if s < 0 else q[::-1], [(0, 1, 2, 3)], 'glass_dark')
            for a, e in zip(q, q[1:] + q[:1]):
                c.beam(a, e, 0.05, 0.05, 'metal_brushed', 0.0)
            if i == 2:
                g = [[(x(y, lerp(z0, z1, t)) + s * 0.015, y, lerp(z0 + 0.05, z1 - 0.05, t)) for t in np.linspace(0, 1, 6)] for y in (1.88, 1.62)]
                canvas_sheet(c, g if s < 0 else [r[::-1] for r in g], 'cloth_red', both=False)
        for z in (-1.5, 1.45):
            with c.at((s * 0.86, 0.36, z), yaw=RIGHT * s):
                hoop(c, (0, 0, 0), 0.27, 0.18, 0.24, 'rubber', 16)
                disc(c, (0, 0, 0.1), 0.23, 'metal_brushed', 12)
                orb(c, (0, 0, 0.1), 0.09, 'metal_brushed', 8)
            arc_ = [(s * 0.965, 0.38 + 0.44 * math.sin(a), z + 0.46 * math.cos(a)) for a in np.linspace(0, math.pi, 8)]
            c.path_beam(arc_, 0.09, 0.05, high, 0.01, up=(s, 0, 0))
        front_z = -2.5
        with c.at((s * 0.6, 0.86, front_z + 0.02), yaw=FRONT):
            hoop(c, (0, 0, 0.02), 0.16, 0.05, 0.08, 'metal_brushed', 14)
            disc(c, (0, 0, 0.045), 0.145, 'window_white', 14)
        with c.at((s * 0.72, 0.9, 2.44), yaw=BACK):
            c.beam((0, -0.16, 0.02), (0, 0.16, 0.02), 0.11, 0.05, 'paint_red', 0.015, up=(0, 0, 1))
        mir = np.array((s * 0.98, 1.42, -1.98))
        c.tube([mir, mir + (s * 0.24, 0.14, -0.03)], 0.016, 'metal_brushed', 5)
        c.beam(mir + (s * 0.24, 0.04, -0.03), mir + (s * 0.24, 0.3, -0.03), 0.14, 0.05, 'metal_brushed', 0.015, up=(0, 0, 1))
    zf = lambda y: -2.5 + 0.42 * smoothstep(1.2, 2.2, y) - 0.012
    for x0, x1 in ((-0.76, -0.03), (0.03, 0.76)):
        q = [(x0, 1.34, zf(1.34)), (x1, 1.34, zf(1.34)), (x1 * 0.93, 1.94, zf(1.94)), (x0 * 0.93, 1.94, zf(1.94))]
        c.raw(q[::-1], [(0, 1, 2, 3)], 'glass_dark')
        for a, e in zip(q, q[1:] + q[:1]):
            c.beam(a, e, 0.055, 0.05, 'metal_brushed', 0.0)
    for z, s in ((-2.6, -1), (2.52, 1)):
        c.path_beam([(-0.98, 0.52, z + 0.22 * -s), (-0.86, 0.5, z), (0.86, 0.5, z), (0.98, 0.52, z + 0.22 * -s)], 0.16, 0.09, 'metal_brushed', 0.03)
    c.beam((-0.3, 0.6, 2.53), (0.3, 0.6, 2.53), 0.14, 0.02, 'matte_white', 0.0, up=(0, 1, 0))
    for x in (-0.72, 0.72):
        c.tube([(x, 2.2, -1.2), (x, 2.36, -1.15), (x, 2.36, 1.9), (x, 2.18, 1.95)], 0.028, 'metal_brushed', 6)
    for z in np.linspace(-1.1, 1.8, 6):
        c.tube([(-0.72, 2.36, z), (0.72, 2.36, z)], 0.02, 'metal_brushed', 5)
    c.beam((-0.45, 2.5, -0.9), (0.5, 2.5, -0.9), 0.52, 0.24, 'cloth_red', 0.06)
    c.beam((-0.55, 2.48, -0.25), (0.42, 2.48, -0.22), 0.5, 0.2, 'planks_brown', 0.03)
    c.log((-0.6, 2.52, 0.35), (0.6, 2.52, 0.38), 0.15, 0.15, 'canvas', 9)
    c.log((-0.55, 2.5, 0.72), (0.55, 2.5, 0.7), 0.13, 0.13, 'cloth_blue', 9)
    for z in (0.35, 0.72):
        for x in (-0.3, 0.3):
            hoop(c, (x, 2.51, z), 0.155, 0.03, 0.04, ROPE, 9, rotation(RIGHT))
    c.beam((0.0, 2.5, 1.3), (0.02, 2.5, 1.32), 0.62, 0.24, 'planks_green', 0.03)


def awning(c, x0, reach, z0, z1, y0=2.12, y1=1.78):
    n = 8
    for i in range(n):
        a, e = lerp(z0, z1, i / n), lerp(z0, z1, (i + 1) / n)
        g = [[(lerp(x0, x0 - reach, q), lerp(y0, y1, q) - 0.13 * math.sin(math.pi * q), z) for z in (a, e)] for q in np.linspace(0, 1, 5)]
        g.append([(x0 - reach - 0.02, y1 - 0.2, a), (x0 - reach - 0.02, y1 - 0.2, e)])
        canvas_sheet(c, [r[::-1] for r in g], ('cloth_red', 'canvas')[i % 2])
    for z in (z0, z1):
        c.log((x0 - reach, -0.1, z), (x0 - reach, y1 + 0.12, z), 0.035, 0.03, 'wood_plain', 7)
        c.tube([(x0 - reach, y1 + 0.05, z), (x0 - reach - 0.95, 0.02, z * 1.12)], 0.01, ROPE, 4)


def hammock(c, a, e, m='cloth_blue', second='canvas', width=0.95):
    a, e = np.array(a, float), np.array(e, float)
    line = sag(a, e, 0.62, 14)
    d = unit(e - a)
    r = np.array([-d[2], 0, d[0]])
    left, right, mid = [], [], []
    for i, p in enumerate(line):
        t = i / 14
        w = width / 2 * max(0.0, math.sin(math.pi * min(1, max(0, (t - 0.14) / 0.72)))) ** 0.45 if 0.14 < t < 0.86 else 0.02
        left.append(p - r * w + (0, 0.13 * w, 0))
        right.append(p + r * w + (0, 0.13 * w, 0))
        mid.append(p - (0, 0.17 * w, 0))
    for k in range(2, 12):
        g = [[left[k], (left[k] + mid[k]) / 2 - (0, 0.03, 0), mid[k], (right[k] + mid[k]) / 2 - (0, 0.03, 0), right[k]], [left[k + 1], (left[k + 1] + mid[k + 1]) / 2 - (0, 0.03, 0), mid[k + 1], (right[k + 1] + mid[k + 1]) / 2 - (0, 0.03, 0), right[k + 1]]]
        canvas_sheet(c, g, m if k % 2 else second)
    for k0, k1, end in ((2, 0, a), (12, 14, e)):
        for q in np.linspace(0, 1, 5):
            c.tube([lerp(left[k0], right[k0], q), end], 0.01, ROPE, 3)


def guitar(c):
    body = []
    for i in range(18):
        a = TAU * i / 18
        r = 0.19 * (1 + 0.16 * math.cos(2 * a) - 0.06 * math.sin(a))
        body.append((math.cos(a) * r * (0.92 if math.sin(a) > 0 else 1.06), math.sin(a) * r * 1.25))
    c.slab(body, 0.09, 'planks_brown', 0.015)
    disc(c, (0, 0.04, 0.05), 0.052, 'matte_black', 12)
    c.beam((0, 0.18, 0.045), (0, 0.72, 0.045), 0.055, 0.03, TIMBER, 0.006, up=(0, 0, 1))
    c.beam((0, 0.7, 0.04), (0, 0.86, 0.02), 0.085, 0.025, TIMBER, 0.006, up=(0, 0, 1))
    c.beam((-0.05, -0.1, 0.055), (0.05, -0.1, 0.055), 0.025, 0.015, TIMBER, 0.0)
    for x in (-0.015, 0.0, 0.015):
        c.tube([(x, -0.1, 0.066), (x, 0.8, 0.055)], 0.0025, 'metal_brushed', 3)


def kettle(c, at, r=0.17):
    x, y, z = at
    with c.at(at):
        c.lathe([(0.0, 0.0), (r * 0.86, 0.01), (r, 0.09), (r * 0.9, 0.2), (r * 0.5, 0.28), (r * 0.18, 0.3), (r * 0.16, 0.34), (0.0, 0.36)], 'metal_brushed', 12)
        c.tube([(r * 0.8, 0.12, 0), (r * 1.45, 0.2, 0), (r * 1.6, 0.29, 0)], 0.026, 'metal_brushed', 6)
        c.tube([(-r * 0.7, 0.22, 0), (-r * 0.6, 0.42, 0), (r * 0.6, 0.42, 0), (r * 0.7, 0.22, 0)], 0.012, IRON, 5)


def bonfire(b, c, at, r=1.05):
    x, z = at
    y = b.drop(x, z)
    with c.at((x, y, z)):
        for i in range(12):
            a = TAU * i / 12
            c.boulder(c.rng.uniform(0.2, 0.29), ROCK if i % 3 else MOSS, 1, (1.1, 0.8, 0.95), 0.25, (math.cos(a) * r, 0.08, math.sin(a) * r), scale=2.0, dark=0.15)
        for i in range(9):
            a = TAU * i / 9 + 0.2
            c.log((math.cos(a) * 0.62, 0.02, math.sin(a) * 0.62), (math.cos(a + 0.4) * 0.07, 0.75 + 0.08 * (i % 3), math.sin(a + 0.4) * 0.07), 0.085, 0.06, 'bark', 7, cap_m='wood_plain', dark=0.35)
        disc(c, (0, 0.03, 0), r * 0.85, 'gravel', 14, rotation(0, -math.pi / 2), dark=0.7)
        for i in range(3):
            a = TAU * i / 3 + 0.5
            c.log((math.cos(a) * 1.35, -0.1, math.sin(a) * 1.35), (-math.cos(a) * 0.1, 2.5, -math.sin(a) * 0.1), 0.05, 0.04, 'bark', 7)
        c.lashing((0, 2.32, 0), (1, 0, 0), 0.2, 0.2, 4, 0.02)
        c.tube([(0, 2.3, 0), (0, 1.62, 0)], 0.012, IRON, 4)
        kettle(c, (0, 1.2, 0), 0.2)
    b.collider('cylinder', (x, y + 0.25, z), radius=r + 0.15, height=0.7, surface='stone')
    b.point('fire', (x, y + 0.12, z), size=1.35)
    b.point('sound', (x, y + 0.5, z), kind='fire', radius=18)


def lights(b, c, posts, drop=0.75, step=1.15):
    for a, e in zip(posts[:-1], posts[1:]):
        pts = sag(a, e, drop, 14)
        c.tube(pts, 0.032, 'rubber', 4)
        for i, q in enumerate(resample(pts, step)[1:-1]):
            with c.at(tuple(q)):
                c.lathe([(0.05, 0.02), (0.075, -0.07), (0.14, -0.18), (0.115, -0.29), (0.0, -0.34)], ('bulb_warm', 'bulb_red', 'bulb_warm', 'bulb_blue', 'bulb_warm', 'bulb_green')[i % 6], 7)


def camp(b):
    c = Clay('acampamento', 76)
    drop = b.drop
    b.clearing(CAMP[0], CAMP[1], 21)
    fx, fz = FIRE
    y = drop(fx, fz)
    pave_ring = Clay('acampamento: chao', 77)
    strip(pave_ring, b, [(-316.5, 66), (-309, 66.4), (-303, 66.6)], 5.0, seed=9)
    ringed = [(fx + math.cos(a) * 3.3, fz + math.sin(a) * 3.3) for a in np.linspace(0, TAU, 25)]
    strip(pave_ring, b, ringed, 5.4, seed=10, closed=True, ruts=0.2)
    for p in ((-297.5, 58.5), (-289.5, 62.5), (-290.5, 73), (-299, 76)):
        flags(pave_ring, b, [(lerp(fx, p[0], 0.55), lerp(fz, p[1], 0.55)), p], 1.0, 0.5, seed=int(p[0]))
    b.clay(pave_ring, shadow=False)
    bonfire(b, c, FIRE)
    tents = ((-297.8, 53.6, 'ridge', 'canvas', 'cloth_red', 'cloth_blue'), (-285.2, 60.2, 'bell', 'canvas', 'cloth_green', None), (-285.8, 74.6, 'ridge', 'cloth_red', 'canvas', 'cloth_white'), (-299.6, 81.2, 'bell', 'canvas', 'cloth_red', None))
    for i, (x, z, kind, m, other, band) in enumerate(tents):
        yaw = face(x, z, fx, fz) + (0.12, -0.1, 0.1, -0.12)[i]
        with c.at((x, drop(x, z), z), yaw=yaw):
            if kind == 'ridge':
                ridge_tent(c, 3.2, 4.2, 2.65, m, other, i + 3, band)
            else:
                bell_tent(c, 2.35, 3.4, 0.95, m, other, i)
        b.collider('box' if kind == 'ridge' else 'cylinder', (x, drop(x, z) + 0.9, z), half=(1.5, 0.95, 2.1) if kind == 'ridge' else None, radius=None if kind == 'ridge' else 2.4, height=None if kind == 'ridge' else 1.9, yaw=yaw, surface='wood')
        dx, dz = front(yaw, 2.5)
        if kind == 'ridge':
            b.place('lanterna', (x + dx * 0.72, drop(x, z) + 2.45, z + dz * 0.72), yaw, 0.7)
    vx, vz, vyaw = -309.4, 57.4, 0.32
    with c.at((vx, drop(vx, vz) + 0.02, vz), yaw=vyaw):
        camper(c)
    with c.at((vx, drop(vx, vz) + 0.02, vz), yaw=vyaw + math.pi):
        awning(c, -0.86, 2.3, -1.7, 1.4)
        with c.at((-2.2, 0, 0.3), yaw=RIGHT + 0.1):
            table(c, 1.5, 0.7, 0.72, 4)
            kettle(c, (0.35, 0.74, 0.05), 0.12)
            for x_ in (-0.4, -0.2, 0.05):
                c.lathe([(0.045, 0.0), (0.05, 0.1), (0.04, 0.1), (0.035, 0.01)], ('paint_red', 'paint_white', 'paint_blue')[int(x_ * 10) % 3], 8, (x_, 0.745, -0.12))
        bench_at = (-3.0, 0, -0.9)
        with c.at(bench_at, yaw=0.4):
            stool(c)
    b.collider('box', (vx, drop(vx, vz) + 1.2, vz), half=(1.0, 1.1, 2.5), yaw=vyaw, surface='metal')
    seats = []
    for i, a in enumerate((25, 100, 172, 245, 318)):
        r = 3.35
        x, z = fx + math.cos(math.radians(a)) * r, fz + math.sin(math.radians(a)) * r
        yaw = face(x, z, fx, fz)
        if i == 2:
            continue
        with c.at((x, drop(x, z), z), yaw=yaw):
            c.log((-1.25, 0.24, 0.0), (1.25, 0.22, 0.05), 0.27, 0.25, 'bark', 11, 3, 0.05, cap_m='wood_plain')
            c.beam((-1.1, 0.43, 0.02), (1.1, 0.42, 0.03), 0.34, 0.08, 'wood_plain', 0.03)
            for s in (-0.8, 0.8):
                c.log((s, 0.03, -0.3), (s, 0.03, 0.34), 0.09, 0.09, 'bark', 7, cap_m='wood_plain')
        b.collider('box', (x, drop(x, z) + 0.24, z), half=(1.25, 0.26, 0.28), yaw=yaw, surface='wood')
        seats.append((x, z, yaw))
    with c.at((seats[1][0] + 1.0, drop(*seats[1][:2]) + 0.3, seats[1][1] + 0.36), yaw=seats[1][2] + 0.4, pitch=0.28):
        guitar(c)
    poles = [(-304.4, 74.2), (-309.2, 71.0), (-306.8, 77.6)]
    for x, z in poles:
        c.log((x, drop(x, z) - 0.4, z), (x, drop(x, z) + 2.5, z), 0.15, 0.12, 'bark', 9, 2, 0.05, cap_m='wood_plain')
        b.collider('cylinder', (x, drop(x, z) + 1.2, z), radius=0.16, height=2.6, surface='wood')
    top = lambda p, k=1.55: (p[0], drop(*p) + k, p[1])
    hammock(c, top(poles[0]), top(poles[1]), 'cloth_blue', 'canvas')
    hammock(c, top(poles[0], 1.7), top(poles[2], 1.6), 'cloth_red', 'canvas')
    high = [(-304.0, 58.4), (-292.0, 57.2), (-287.6, 67.4), (-293.6, 78.2), (-304.4, 74.2)]
    for x, z in high[:-1]:
        c.log((x, drop(x, z) - 0.4, z), (x + 0.05, drop(x, z) + 4.3, z), 0.11, 0.08, 'bark', 8, 2, 0.04, cap_m='wood_plain')
        for i in range(3):
            a = TAU * i / 3
            c.boulder(0.2, MOSS, 1, (1.1, 0.7, 1), 0.25, (x + math.cos(a) * 0.25, drop(x, z) + 0.02, z + math.sin(a) * 0.25), scale=2.0)
        b.collider('cylinder', (x, drop(x, z) + 1.5, z), radius=0.14, height=3.0, surface='wood')
    line = [(x, drop(x, z) + 4.2, z) for x, z in high[:-1]]
    lights(b, c, line + [line[0]], 0.7)
    b.place('lenha', (-292.2, drop(-292.2, 80.6), 80.6), 2.5)
    b.prop('canoe', (-312.2, drop(-312.2, 76.0) + 0.42, 76.0), 0.15, 1.0, dynamic=False)
    with c.at((-312.2, drop(-312.2, 76.0), 76.0), yaw=0.15):
        for z in (-1.3, 1.3):
            c.beam((-0.65, 0.36, z), (0.65, 0.36, z), 0.14, 0.12, TIMBER, 0.02)
            for s in (-1, 1):
                c.beam((s * 0.7, -0.1, z - 0.2), (s * 0.45, 0.42, z), 0.09, 0.09, TIMBER, 0.0, up=(0, 0, 1))
                c.beam((s * 0.7, -0.1, z + 0.2), (s * 0.45, 0.42, z), 0.09, 0.09, TIMBER, 0.0, up=(0, 0, 1))
    b.collider('box', (-312.2, drop(-312.2, 76) + 0.5, 76.0), half=(0.55, 0.5, 2.3), yaw=0.15, surface='wood')
    for x, z, a in ((-294.6, 55.9, 0.4), (-287.0, 63.6, 2.0), (-300.9, 77.4, 4.0)):
        b.prop('backpack', (x, drop(x, z), z), a, 0.75, dynamic=True)
    b.prop('axe_stump', (-290.2, drop(-290.2, 82.2), 82.2), 0.6, 1.0, dynamic=False)
    for x, z in ((-303.2, 61.2), (-302.4, 60.6)):
        b.loose('caixote', (x, drop(x, z), z), 0.5)
    b.loose('barril', (-306.8, drop(-306.8, 52.6), 52.6), 0.5)
    b.loose('balde', (-294.0, drop(-294, 70.2), 70.2), 0.5)
    rnd = random.Random(8)
    for species, x, z, k in (('fir_a', -291.5, 88.0, 0.9), ('fir_b', -283.0, 83.0, 0.85), ('fir_c', -279.6, 67.0, 0.8), ('fir_small', -281.0, 54.0, 1.1), ('leafy_b', -289.4, 49.6, 0.7), ('fir_small', -305.0, 88.0, 1.2), ('birch_bare', -311.4, 83.0, 0.8), ('birch_bare', -309.8, 85.2, 0.7)):
        b.plant(species, x, z, scale=k)
    for i in range(34):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(13, 19)
        x, z = CAMP[0] + math.cos(a) * r, CAMP[1] + math.sin(a) * r
        if x < -311:
            continue
        b.plant(rnd.choice(('fern', 'fern', 'bush_a', 'flower_yellow', 'flower_white', 'grass_tuft')), x, z, scale=rnd.uniform(0.8, 1.3))
    b.clay(c)
    return seats


def sample(b):
    protos(b)
    trail_protos(b)
    village_protos(b)
    camp(b)
    return [('a', (-313, 28.5, 66.4), (-296, 24.6, 66.5), 20), ('b', (-296, 26, 72), (-309, 24.6, 57), 24), ('c', (-286, 30, 88), (-299, 24, 66), 24)]
