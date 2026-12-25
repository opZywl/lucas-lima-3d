import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_hull import *

HERE = ['serra']


def trail_sign():
    post_m = bark('trail_post', 'pine_bark', 0.55, '#6b5139', 1.1)
    end_m = rings('trail_end', '#c39a66', (0, 0), 0.085, cracks=0.8)
    board_m = wood('trail_board', 'rough_wood', 0.9, '#bd8f5c', 0.62, vary=0.10, worn=0.5, dirt=0.35, rough=0.62, bump=1.0)
    frame_m = wood('trail_frame', 'rough_wood', 0.7, '#5d4028', 1.0, vary=0.18, worn=0.7, dirt=0.5, rough=0.62, bump=1.2)
    roof_m = wood('trail_roof', 'weathered_planks', 0.8, '#6f6152', 1.0, vary=0.30, worn=0.6, dirt=0.7, rough=0.85, bump=1.6)
    bolt = cast('trail_bolt', '#2a2a2c', 0.5, 0.8)
    stone = flat_stone('trail_stone')
    X, W, Hh, cy = 1.02, 1.86, 0.94, 1.36
    parts = []
    rng = random.Random(5)
    for sx in (-1, 1):
        zs = [0.0, 0.5, 1.0, 1.6, 2.12]
        path = [(sx * X + rng.uniform(-0.012, 0.012), y, rng.uniform(-0.010, 0.010)) for y in zs]
        parts.append(chunk(pipe(path, 0.080, post_m, 12, radii=[0.092, 0.083, 0.080, 0.078, 0.074], caps=False), 1.1))
        cap = lathe([(0.0, 2.128), (0.055, 2.126), (0.075, 2.116)], at=(path[-1][0], 0, path[-1][2]), m=end_m, seg=12)
        flat_uv(cap, path[-1])
        parts.append(cap)
        for k in range(5):
            a = k * 2 * math.pi / 5 + sx
            r = rng.uniform(0.07, 0.105)
            parts.append(pebble((sx * X + math.cos(a) * 0.165, r * 0.35, math.sin(a) * 0.165), r, stone, rng))
    n = 5
    h = Hh / n
    for i in range(n):
        y = cy - Hh / 2 + h * i + 0.002
        parts.append(plank((W, h - 0.004, 0.030), (0, y, -0.078), board_m, bevel=0.0035, axis=0))
    for sy in (-1, 1):
        parts.append(plank((W + 0.18, 0.082, 0.050), (0, cy + sy * (Hh / 2 + 0.036) - 0.041, -0.084), frame_m, bevel=0.007, axis=0))
    for sx in (-1, 1):
        parts.append(plank((0.082, Hh + 0.006, 0.048), (sx * (W / 2 + 0.036), cy - Hh / 2 - 0.003, -0.0835), frame_m, bevel=0.007, axis=2))
        for sy in (-1, 1):
            parts.append(place(cyl(0.017, 0.010, (0, 0, 0), bolt, seg=8, bevel=0.003), (sx * (W / 2 + 0.036), cy + sy * (Hh / 2 + 0.036), -0.110), pitch=-math.pi / 2))
        for y in (cy - 0.36, cy + 0.36):
            parts.append(plank((0.10, 0.070, 0.05), (sx * (X - 0.03), y - 0.035, -0.062), frame_m, bevel=0.006, axis=0))
    parts.append(plank((2 * X + 0.42, 0.085, 0.085), (0, 2.10, 0.0), frame_m, bevel=0.009, axis=0))
    for sx in (-1, 1):
        parts.append(beam((sx * (X - 0.05), 1.84, 0), (sx * (X - 0.31), 2.11, 0), 0.055, 0.055, frame_m, bevel=0.006))
    for sz in (-1, 1):
        for row in range(3):
            t = row / 3
            wz, wy = 0.045 + 0.105 * row, 2.300 - 0.068 * row
            x = -(X + 0.30)
            while x < X + 0.29:
                w = min(rng.uniform(0.17, 0.27), X + 0.30 - x)
                if w < 0.07:
                    break
                o = plank((w - 0.006, 0.016, 0.165), (0, 0, 0), roof_m, bevel=0.0, axis=1, center=True)
                place(o, (0, 0, 0), roll=rng.uniform(-0.012, 0.012), yaw=rng.uniform(-0.015, 0.015))
                parts.append(place(o, (x + w / 2, wy, sz * (wz + 0.035)), pitch=sz * 0.565 + rng.uniform(-0.02, 0.02)))
                x += w
    for sx in (-1, 0, 1):
        for sz in (-1, 1):
            parts.append(beam((sx * (X + 0.12), 2.285, 0.0), (sx * (X + 0.12), 2.085, sz * 0.33), 0.05, 0.05, frame_m, bevel=0.005))
    for sz, r in ((-1, -0.62), (1, 0.62)):
        parts.append(plank((2 * (X + 0.31), 0.018, 0.115), (0, 2.318, sz * 0.040), roof_m, bevel=0.004, axis=0, rot=None))
        place(parts[-1], (0, 0, 0))
        spin(parts[-1], (0, 2.336, 0.0), sz * 0.565)
    return Item('trail_sign', parts, sharp=45, density=1.0, **phys(140, 'box', 'wood', dynamic=False, friction=0.7, biomes=['serra', 'natal'], box=(2.7, 2.34, 0.70), solids=[dict(shape='cylinder', radius=0.085, height=2.12, center=[sx * X, 1.06, 0]) for sx in (-1, 1)] + [dict(shape='box', half=[1.0, 0.56, 0.05], center=[0, cy, -0.07])], blank=dict(center=[0, cy, -0.0945], normal=[0, 0, -1], width=1.74, height=0.84, tone='light')))


def spin(o, pivot, pitch):
    p = P(*pivot)
    o.data.transform(Matrix.Translation(p) @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Translation(-p))
    return o


def flat_uv(o, center):
    co = np.empty(len(o.data.vertices) * 3, 'f4')
    o.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    vi = np.empty(len(o.data.loops), 'i4')
    o.data.loops.foreach_get('vertex_index', vi)
    o.data.uv_layers[0].data.foreach_set('uv', np.stack([co[vi, 0] - center[0], co[vi, 1] + center[2]], 1).astype('f4').ravel())
    return lay(o)


@once
def flat_stone(name, tex='boulder'):
    g = Graph(name)
    a = g.noise(6, 6, 0.62, seed=1.0)
    b = g.noise(34, 5, 0.65, seed=2.0)
    fine = g.noise(150, 4, 0.7, seed=3.0)
    c = g.ramp(a * 0.55 + b * 0.35 + fine * 0.10, [(0.30, '#4c4a46'), (0.48, '#77746d'), (0.62, '#97938a'), (0.76, '#b4afa3')])
    c = g.mix(c, '#6a7043', g.noise(9, 5, 0.6, seed=6.0).step(0.54, 0.70) * 0.5)
    c = g.mix(c, '#1f1c18', g.grime(0.5, 0.05, 9) * 0.7)
    return g.finish(c, 0.88, 0.0, g.bump(a * 0.6 + b * 0.5 + fine * 0.15, 0.016, 1.0))


def pebble(at, r, m, rng):
    o = ico(1.0, (0, 0, 0), m, sub=2)
    k = np.array([rng.uniform(0.8, 1.25), rng.uniform(0.6, 0.85), rng.uniform(0.8, 1.2)]) * r
    ph = [rng.uniform(0, 6) for _ in range(6)]

    def shape(p):
        d = 1 + 0.10 * np.sin(p[:, 0] * 3.1 + ph[0]) + 0.10 * np.sin(p[:, 1] * 3.7 + ph[1]) + 0.08 * np.sin(p[:, 2] * 4.3 + ph[2]) + 0.05 * np.sin(p[:, 0] * 7 + p[:, 2] * 5 + ph[3])
        return p * d[:, None] * k

    each_vertex(o, shape)
    decimate(o, 96)
    uv_meters(o)
    return place(o, at, yaw=rng.uniform(0, 6))


class Canoe(Hull):
    def _raw(self, t, v):
        b, s, k, e = self.B * self.at('plan', t), self.at('sheer', t), self.at('keel', t), self.at('full', t)
        a = v * math.pi / 2
        x = b * (e * math.sin(a) ** 0.70 + (1 - e) * v ** 1.05)
        y = k + (s - k) * (e * (1 - math.cos(a)) ** 1.05 + (1 - e) * v ** 1.10)
        curl = math.sin(math.pi * min(1, v)) * 0.05 - (1 - v) ** 2.2 * 0.20
        end = max(0.0, 1 - min(t, 1 - t) / 0.12) ** 2
        z = -self.L / 2 + self.L * t + (curl * end) * (-1 if t < 0.5 else 1)
        return np.array([x, y, z])


def canoe():
    red = painted('canoe_red', '#8f2418', 'oak_veneer_01', 1.2, rough=0.30, chips=0.10, dirt=0.35, bump=0.12, under_color='#8d6a48', low=0.10)
    cedar = wood('canoe_cedar', 'oak_veneer_01', 0.9, '#b4753d', 1.05, vary=0.16, worn=0.2, dirt=0.6, rough=0.42)
    ash = wood('canoe_ash', 'oak_veneer_01', 0.9, '#c79a5f', 1.0, vary=0.14, worn=0.5, dirt=0.4, rough=0.42)
    cane = wicker_mat('canoe_cane')
    blade = wood('canoe_blade', 'oak_veneer_01', 0.8, '#b98a52', 1.0, worn=0.4, dirt=0.4, rough=0.42)
    plan = [(0, 0.0), (0.04, 0.16), (0.10, 0.36), (0.22, 0.70), (0.36, 0.93), (0.50, 1.0)]
    mirror = lambda t: t + [(1 - a, b) for a, b in t[-2::-1]]
    h = Canoe(4.7, 0.435, mirror(plan), mirror([(0, 0.585), (0.05, 0.495), (0.13, 0.425), (0.28, 0.375), (0.42, 0.362), (0.50, 0.360)]), mirror([(0, 0.075), (0.06, 0.030), (0.16, 0.012), (0.34, 0.004), (0.50, 0.002)]), 0, 0, mirror([(0, 0.0), (0.06, 0.12), (0.16, 0.50), (0.30, 0.82), (0.42, 0.93), (0.50, 0.95)]))
    ts = np.array([0.0, 0.015, 0.045, 0.09, 0.15, 0.23, 0.32, 0.42, 0.50, 0.58, 0.68, 0.77, 0.85, 0.91, 0.955, 0.985, 1.0])
    inner = ts[3:-3]
    parts = []
    for side in (-1, 1):
        parts.append(h.strake(ts, 0.0, 1.0, red, side, 0.0, rows=8))
        parts.append(h.strake(inner, 0.0, 1.0, cedar, side, 0.0, rows=6, inner=-0.010))
        parts.append(chunk(bar(h.edge(ts[1:-1], 1.0, side, 0.004, 0.004), 0.034, 0.026, ash, 0.0), 1.4))
        for t in np.linspace(0.135, 0.865, 17):
            rib = [tuple(h.point(t, v, -0.0125, side)) for v in (0.0, 0.18, 0.40, 0.66, 0.97)]
            parts.append(rib_bar(rib, 0.044, 0.007, cedar))
    for s in (0, 1):
        stem = [tuple(h.point(float(s), v, 0.0) + np.array([0, 0, (1 if s else -1) * 0.004])) for v in np.linspace(1.0, 0.0, 7)]
        parts.append(rib_bar(stem, 0.020, 0.022, ash))
        t0, t1 = (0.012, 0.105) if not s else (0.988, 0.895)
        deck = []
        for t in np.linspace(t0, t1, 4):
            p = h.point(t, 1.0, -0.004)
            deck.append([(p[0] * k, p[1] + 0.010 + 0.012 * (1 - k * k), p[2]) for k in (-1, -0.5, 0, 0.5, 1)])
        parts.append(up_face(grid(deck, ash, angle=40)))
        p = h.point(t1, 1.0, -0.004)
        parts.append(plank((p[0] * 2, 0.024, 0.018), (0, p[1] - 0.004, p[2]), ash, bevel=0.003, axis=0))
    keel = [(0, h.at('keel', t) - 0.004, h.point(t, 0.0)[2]) for t in np.linspace(0.08, 0.92, 11)]
    parts.append(chunk(rib_bar(keel, 0.022, 0.014, ash), 1.4))
    for t, wide in ((0.205, 0.0), (0.735, 0.0)):
        z = h.point(t, 0.9)[2]
        half = lambda zz: h.point((zz + 2.35) / 4.7, 0.86, -0.012)[0]
        for dz in (-0.125, 0.125):
            parts.append(plank((half(z + dz) * 2, 0.020, 0.038), (0, 0.262, z + dz), ash, bevel=0.004, axis=0))
        w = min(half(z - 0.125), half(z + 0.125)) * 2 - 0.10
        for sx in (-1, 1):
            parts.append(plank((0.036, 0.020, 0.215), (sx * w / 2, 0.262, z), ash, bevel=0.004, axis=1))
        parts.append(plank((w - 0.03, 0.008, 0.215), (0, 0.270, z), cane, bevel=0.0))
        for sx in (-1, 1):
            for dz in (-0.125, 0.125):
                parts.append(rod((sx * (half(z + dz) - 0.03), 0.280, z + dz), (sx * (half(z + dz) - 0.022), h.point(0.5, 1.0)[1] + 0.012, z + dz), 0.006, ash, 6))
    yoke_t = 0.5
    p = h.point(yoke_t, 1.0, -0.01)
    ys = []
    for k in np.linspace(-1, 1, 9):
        w = 0.030 + 0.030 * math.exp(-((abs(k) - 0.42) / 0.2) ** 2) - 0.004 * (abs(k) < 0.1)
        ys.append([(k * p[0], p[1] - 0.002, -w), (k * p[0], p[1] + 0.018, -w), (k * p[0], p[1] + 0.018, w - 0.045 * math.exp(-(k / 0.18) ** 2)), (k * p[0], p[1] - 0.002, w - 0.045 * math.exp(-(k / 0.18) ** 2))])
    parts.append(outward(grid(ys, ash, closed_v=True, angle=35)))
    parts += paddle_parts(blade, red)
    return Item('canoe', parts, sharp=42, density=1.0, limit=3900, **phys(32, 'box', 'wood', friction=0.45, restitution=0.08, biomes=['serra', 'lucas'], box=(0.90, 0.42, 4.7), waterline=0.13))


def paddle_parts(m, tip):
    zs = [0.0, 0.06, 0.16, 0.30, 0.44, 0.52, 0.555]
    ws = [0.016, 0.038, 0.074, 0.088, 0.082, 0.058, 0.022]
    th = [0.014, 0.011, 0.0075, 0.006, 0.005, 0.004, 0.003]
    prof = [(1, 0), (0.5, 0.9), (0, 1), (-0.5, 0.9), (-1, 0), (-0.5, -0.9), (0, -1), (0.5, -0.9)]
    o = [outward(grid([[(x * w, y * t, z) for x, y in prof] for z, w, t in zip(zs, ws, th)], m, closed_v=True, angle=60))]
    o.append(chunk(pipe([(0, 0, 0.02), (0, 0, -0.30), (0, 0, -0.62), (0, 0, -0.86)], 0.0145, m, 8), 1.2))
    o.append(soften(box((0.095, 0.024, 0.034), (0, 0, -0.875), tip, bevel=0, center=True), 0.010, 2))
    return [place(x, (0.10, 0.052, 0.42), yaw=0.10, pitch=-0.03) for x in o]


def up_face(o):
    if sum(p.normal.z * p.area for p in o.data.polygons) < 0:
        flip(o)
    return o


@once
def wicker_mat(name, color='#c8a468', a=0.026, b=0.009):
    g = Graph(name)
    u, v, _ = g.xyz(g.uv(1.0))
    row = g.math('FLOOR', v / b)
    odd = g.math('PINGPONG', row, 1.0)
    over = g.math('SINE', (u / a + odd) * math.pi) * 0.5 + 0.5
    cane = g.math('ABSOLUTE', g.math('SINE', v / b * math.pi))
    stake = g.math('ABSOLUTE', g.math('SINE', (u / a + 0.5) * math.pi)).step(0.72, 0.95)
    high = cane * (over * 0.75 + 0.25)
    fibre = g.noise(1.0, 4, 0.7, vector=g.vec(u * 26, v * 700, 0.0), seed=1.0)
    c = g.hsv(color, 0.5, 1.0, (fibre - 0.5) * 0.6 + (g.noise(3.5, 4, 0.6, seed=2.0) - 0.5) * 0.5 + 1)
    c = g.shade(c, high.line(0.0, 0.7, 0.22, 1.05))
    c = g.mix(c, '#2b1d0e', g.grime(0.55, 0.05, 10) * 0.6)
    return g.finish(c, 0.62, 0.0, g.bump(high + stake * 0.12 * (1 - over), b * 0.9, 1.0))


def kicker_ramp():
    ply = plywood('ramp_ply')
    edge_m = wood('ramp_stud', 'rough_wood', 0.8, '#b58a57', 1.0, vary=0.22, worn=0.5, dirt=0.55, rough=0.78, bump=1.2, low=0.12)
    steel_ = coated('ramp_steel', '#4a4b4e', 0.38, 0.9, chips=0.3, rust=0.45, dirt=0.4)
    bolt = cast('ramp_bolt', '#3a3a3c', 0.45, 0.9)
    paint_m = painted('ramp_paint', '#1a1a1b', 'rough_wood', 0.8, rough=0.5, chips=0.5, dirt=0.4, under_color='#b58a57', low=0.12)
    L, W, Hh = 4.0, 3.0, 1.2
    top = lambda z: Hh * ((L / 2 - z) / L) ** 1.55 * 0.985 + 0.018
    parts = []
    zs = np.linspace(L / 2, -L / 2, 13)
    skin_ = 0.018
    for k in range(2):
        for r_, (a, b) in enumerate(((0, 6), (6, 12))):
            x0, x1 = (-W / 2, -0.0025) if k == 0 else (0.0025, W / 2)
            run_ = zs[a:b + 1].copy()
            if r_ == 0:
                run_[-1] += 0.0025
            else:
                run_[0] -= 0.0025
            rows, uvs = [], []
            s = 0.0
            prev = None
            for z in run_:
                y = top(z)
                if prev is not None:
                    s += math.hypot(z - prev[0], y - prev[1])
                prev = (z, y)
                rows.append([(x0, y - skin_, z), (x0, y, z), (x1, y, z), (x1, y - skin_, z)])
                uvs.append([(s, -0.03), (s, 0.0), (s, x1 - x0), (s, x1 - x0 + 0.03)])
            o = up_face(grid(rows, ply, uvs=uvs, angle=35))
            parts.append(chunk(o, 1.1))
    def inside(z, drop):
        return top(z) - skin_ - drop
    for x in (-W / 2 + 0.03, -0.5, 0.5, W / 2 - 0.03):
        m = paint_m if abs(x) > 1 else edge_m
        rows = []
        for z in [L / 2 - 0.20] + [float(q) for q in zs[1:-1]] + [-L / 2 + 0.045]:
            y = inside(z, 0.004)
            low = max(0.045, y - 0.115)
            rows.append([(x - 0.022, low, z), (x + 0.022, low, z), (x + 0.022, y, z), (x - 0.022, y, z)])
        o = outward(grid(rows, m, closed_v=True, angle=35))
        grain(o, 1)
        parts.append(o)
        parts.append(plank((0.045, 0.090, 3.16), (x, 0.0, -0.38), m, bevel=0.004, axis=1))
        for z in (0.60, -0.10, -0.75, -1.35, -1.93):
            y = inside(z, 0.10)
            if y > 0.16:
                parts.append(plank((0.044, y - 0.09, 0.088), (x, 0.09, z), m, bevel=0.004, axis=2))
        if abs(x) > 1:
            sx = 1 if x > 0 else -1
            parts.append(beam((x + sx * 0.024, 0.07, 0.62), (x + sx * 0.024, inside(-1.30, 0.13), -1.30), 0.020, 0.085, m, bevel=0.003))
            for z in (0.60, -0.10, -0.75, -1.35, -1.93):
                for y in (0.045, inside(z, 0.055)):
                    if y > 0.03:
                        parts.append(place(cyl(0.013, 0.008, (0, 0, 0), bolt, seg=6, bevel=0.0), (x + sx * 0.022, y, z), roll=-sx * math.pi / 2))
    for z in (-1.945, -1.35, -0.75, -0.10, 0.60):
        y = inside(z, 0.115)
        for yy in ([0.10, y - 0.05] if y > 0.45 else [max(0.02, y - 0.05)]):
            parts.append(plank((W - 0.08, 0.088, 0.040), (0, yy, z + 0.066), edge_m, bevel=0.004, axis=0))
    parts.append(beam((-W / 2 + 0.10, 0.18, -1.925), (0.42, inside(-1.95, 0.16), -1.925), 0.09, 0.022, edge_m, bevel=0.003))
    parts.append(beam((W / 2 - 0.10, 0.18, -1.945), (-0.42, inside(-1.95, 0.16), -1.945), 0.09, 0.022, edge_m, bevel=0.003))
    y = top(-L / 2)
    parts.append(soften(box((W + 0.01, 0.060, 0.008), (0, y - 0.058, -L / 2 - 0.004), steel_, bevel=0), 0.002, 1))
    slope = math.atan2(top(-L / 2) - top(-L / 2 + 0.1), 0.1)
    parts.append(place(plank((W + 0.01, 0.006, 0.095), (0, 0, 0), steel_, bevel=0.0, center=True, axis=0), (0, top(-L / 2 + 0.046) + 0.003, -L / 2 + 0.044), pitch=slope))
    parts.append(place(plank((W - 0.01, 0.005, 0.24), (0, 0, 0), steel_, bevel=0.0, center=True, axis=0), (0, 0.0195, L / 2 + 0.03), pitch=0.10))
    for sx in np.linspace(-1.42, 1.42, 7):
        parts.append(place(cyl(0.010, 0.004, (0, 0, 0), bolt, seg=6), (sx, top(-L / 2 + 0.05) + 0.006, -L / 2 + 0.05), pitch=slope))
    profile = [[round(float(z), 3), round(float(top(z)), 3)] for z in np.linspace(L / 2, -L / 2, 9)]
    return Item('kicker_ramp', parts, sharp=40, density=0.9, **phys(210, 'hull', 'wood', dynamic=False, friction=0.85, restitution=0.05, biomes=['serra', 'praia', 'natal', 'lucas'], box=(3.0, 1.2, 4.0), profile=profile))


@once
def plywood(name):
    g = Graph(name)
    c, r, n, _ = g.tex('plywood', 1.1, False, 0.8)
    c = g.shade('#c69a63', g.relative(c, 'plywood', 1.25))
    c = g.shade(c, (g.var() - 0.5) * 0.24 + 1)
    x, y, z = g.xyz(g.loc())
    lane = (g.math('ABSOLUTE', g.math('ABSOLUTE', x) - 0.78) + (g.noise(1.6, 3, 0.5, seed=31.0) - 0.5) * 0.10).step(0.24, 0.08)
    streak = g.noise(1.0, 5, 0.7, vector=g.stretch(g.loc(), 46, 1.1, 1.1), seed=2.0)
    tread = g.math('SINE', (y * 24 + g.math('PINGPONG', x * 14, 1.0) * 1.3) * math.pi).step(-0.2, 0.5)
    rub = (lane * streak.step(0.34, 0.66) * (tread * 0.35 + 0.65)).clamp()
    c = g.mix(c, '#1c1a18', rub * 0.62)
    c = g.mix(c, '#6d573b', g.noise(3.2, 5, 0.65, seed=6.0).step(0.50, 0.72) * 0.45)
    mud = (z.line(0.35, 0.0) * g.noise(5.0, 5, 0.65, seed=8.0).step(0.36, 0.62)).clamp()
    c = g.mix(c, '#4e3f2c', mud * 0.65)
    chev = g.math('ABSOLUTE', g.math('PINGPONG', x + 0.375, 0.75) - 0.375)
    e = g.edges(0.006)
    c = g.mix(c, g.hsv(c, 0.5, 0.8, 1.5), e * 0.4)
    c = g.mix(c, '#17120d', g.grime(0.4, 0.05, 11) * 0.6)
    return g.finish(c, (r * 0.4 + 0.42 + rub * 0.12).clamp(), 0.0, n)


def trail():
    return [trail_sign(), canoe(), kicker_ramp()]


if __name__ == '__main__':
    run({'serra_trail': (trail, dict(size=1024))})
