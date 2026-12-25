import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_hull import *

HERE = ['praia']


def rowing_boat():
    white = painted('boat_white', '#e6e0d0', 'weathered_planks', 0.9, rough=0.46, chips=0.55, dirt=0.5, bump=0.9, under_color='#8f7452', low=0.16)
    teal = painted('boat_teal', '#17505a', 'weathered_planks', 0.9, rough=0.44, chips=0.6, dirt=0.4, bump=0.9, under_color='#b9ad94')
    inside = wood('boat_inside', 'weathered_planks', 0.9, '#8d6c48', 1.0, vary=0.18, worn=0.5, dirt=0.75, rough=0.72, bump=1.2)
    trim = wood('boat_trim', 'oak_veneer_01', 0.9, '#9a673a', 1.05, vary=0.18, worn=0.7, dirt=0.5, rough=0.5)
    iron = coated('boat_iron', '#5b5a58', 0.45, 0.85, chips=0.3, rust=0.6, dirt=0.4)
    line_ = rope('boat_rope', '#bda574', 3, 0.028, 0.0095)
    h = Hull(3.6, 0.68, [(0, 0.0), (0.05, 0.20), (0.14, 0.45), (0.30, 0.78), (0.50, 0.98), (0.62, 1.0), (0.82, 0.90), (1.0, 0.70)],
             [(0, 0.80), (0.15, 0.665), (0.35, 0.555), (0.55, 0.515), (0.8, 0.535), (1.0, 0.60)],
             [(0, 0.095), (0.12, 0.045), (0.4, 0.03), (0.7, 0.04), (0.88, 0.085), (1.0, 0.155)], 0.42, 0.10,
             [(0, 0.0), (0.1, 0.15), (0.3, 0.72), (0.55, 0.95), (0.8, 0.85), (1.0, 0.65)])
    ts = np.array([0.0, 0.03, 0.08, 0.15, 0.24, 0.35, 0.47, 0.60, 0.73, 0.86, 1.0])
    vs = np.linspace(0, 1, 8)
    parts = []
    for side in (-1, 1):
        for j in range(7):
            parts.append(h.strake(ts, vs[j], vs[j + 1], teal if j == 6 else white, side, 0.013))
        parts.append(h.strake(ts[1:], 0.0, 1.0, inside, side, 0.0, rows=6, inner=-0.012))
        rail = h.edge(ts, 1.0, side, 0.006, 0.010)
        parts.append(chunk(bar(rail, 0.060, 0.034, trim, 0.0), 1.4))
        parts.append(chunk(bar(h.edge(ts[2:-1], 0.72, side, -0.024), 0.020, 0.045, trim, 0.0), 1.4))
        for t in (0.20, 0.32, 0.44, 0.56, 0.68, 0.80, 0.91):
            rib = [tuple(h.point(t, v, -0.022, side)) for v in (0.0, 0.16, 0.34, 0.54, 0.76, 0.985)]
            parts.append(rib_bar(rib, 0.026, 0.016, trim))
        x, y, z = h.point(0.56, 1.0, 0.0, side)
        parts.append(soften(box((0.050, 0.030, 0.17), (x, y + 0.026, z), trim, bevel=0), 0.006, 1))
        parts.append(pipe([(x, y + 0.158, z - 0.050), (x, y + 0.112, z - 0.050), (x, y + 0.080, z - 0.030), (x, y + 0.072, z), (x, y + 0.080, z + 0.030), (x, y + 0.112, z + 0.050), (x, y + 0.158, z + 0.050)], 0.0085, iron, 6))
        parts.append(rod((x, y + 0.03, z), (x, y + 0.076, z), 0.010, iron, 8))
    stem = [tuple(h.point(0.0, v, 0.0) + np.array([0, 0, -0.012])) for v in np.linspace(1.0, 0.0, 6)]
    stem[0] = (0, stem[0][1] + 0.05, stem[0][2] - 0.01)
    keel = stem + [(0, h.at('keel', t) - 0.014, h.point(t, 0.0)[2]) for t in (0.10, 0.25, 0.45, 0.65, 0.85, 1.0)]
    parts.append(chunk(rib_bar(keel, 0.036, 0.050, trim), 1.4))
    parts.append(transom(h, white, 0.030, rise=0.035))
    parts.append(beam((-0.475, 0.633, 1.885), (0.475, 0.633, 1.885), 0.050, 0.030, trim, bevel=0.004))
    for t, y in ((0.205, 0.420), (0.475, 0.360), (0.735, 0.365)):
        z = h.point(t, 0.7)[2]
        half = 0.0
        for v in np.linspace(0.2, 1, 40):
            p = h.point(t, v, -0.03)
            if p[1] <= y:
                half = p[0]
        parts.append(plank((half * 2, 0.026, 0.235), (0, y, z), trim, bevel=0.004, axis=0))
    z = h.point(0.93, 0.7)[2]
    for i in range(3):
        parts.append(plank((0.86 - 0.035 * i, 0.022, 0.118), (0, 0.375, z - 0.125 + 0.122 * i), trim, bevel=0.004, axis=0))
    for x in (-0.185, -0.062, 0.062, 0.185):
        parts.append(plank((0.105, 0.016, 2.02 if abs(x) < 0.1 else 1.56), (x, 0.098 + abs(x) * 0.05, 0.14 if abs(x) < 0.1 else 0.34), inside, bevel=0.003, axis=1))
    for sx, yaw in ((-1, 0.055), (1, -0.075)):
        parts += oar((sx * 0.235, 0.405, -0.10), yaw, trim, teal)
    coil = []
    for k in range(4):
        r = 0.105 - 0.009 * k
        coil += [(math.cos(a) * r, 0.012 + 0.017 * (k + a / 6.283), math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 11)[:-1]]
    parts.append(place(pipe(coil, 0.0095, line_, 6), (0.02, 0.112, -0.86)))
    parts.append(pipe([(0.012, 0.70, -1.52), (0.03, 0.52, -1.35), (0.06, 0.24, -1.15), (0.08, 0.15, -1.00)], 0.0095, line_, 6, smooth_path=2))
    parts.append(pipe([(math.cos(a) * 0.030, 0.70 + math.sin(a) * 0.030, -1.50) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], 0.006, iron, 5, closed=True))
    return Item('rowing_boat', parts, sharp=40, density=1.0, **phys(95, 'box', 'wood', friction=0.55, restitution=0.06, biomes=HERE, box=(1.36, 0.56, 3.7), waterline=0.24))


def fishing_boat():
    paint = lambda n, c, **kw: painted(f'fish_{n}', c, 'weathered_planks', 1.0, **{**dict(rough=0.42, chips=0.6, dirt=0.5, bump=0.9, under_color='#a08a68'), **kw})
    red = paint('red', '#6f1f17', rough=0.7, low=0.3)
    blue = paint('blue', '#134a78')
    white = paint('white', '#e8e2d2')
    yellow = paint('yellow', '#d29a1e')
    green = paint('green', '#1f6b52')
    deck_m = wood('fish_deck', 'weathered_planks', 1.0, '#8f7656', 1.0, vary=0.2, worn=0.4, dirt=0.75, rough=0.8, bump=1.2)
    trim = wood('fish_trim', 'oak_veneer_01', 0.9, '#8a5a32', 1.05, vary=0.18, worn=0.7, dirt=0.55, rough=0.5)
    iron = coated('fish_iron', '#5b5a58', 0.45, 0.85, chips=0.3, rust=0.65, dirt=0.4)
    line_ = rope('fish_rope', '#b99f6c', 3, 0.04, 0.0135)
    black = rubber('fish_tyre', '#19191a', low=0.0, dirt=0.6)
    pane = plastic('fish_glass', '#10171c', 0.06, scuff=0.1, dirt=0.5, grain=0.0)
    float_m = plastic('fish_float', '#cf4a16', 0.42, scuff=0.6, dirt=0.5)
    netm = fabric('fish_net', '#1f5a4a', 'hessian_230', 0.20, rough=0.95, bump=2.4, contrast=1.7, dirt=0.7)
    h = Hull(6.0, 1.02, [(0, 0.0), (0.04, 0.22), (0.12, 0.52), (0.25, 0.83), (0.45, 1.0), (0.65, 1.0), (0.85, 0.90), (1.0, 0.74)],
             [(0, 1.62), (0.12, 1.36), (0.30, 1.12), (0.52, 1.0), (0.78, 1.02), (1.0, 1.14)],
             [(0, 0.16), (0.1, 0.07), (0.35, 0.05), (0.7, 0.06), (0.9, 0.14), (1.0, 0.24)], 0.66, 0.16,
             [(0, 0.0), (0.1, 0.2), (0.28, 0.75), (0.5, 0.97), (0.8, 0.90), (1.0, 0.72)])
    ts = np.array([0.0, 0.025, 0.07, 0.14, 0.23, 0.34, 0.46, 0.59, 0.72, 0.86, 1.0])
    bands = [(0.0, 0.22, red), (0.22, 0.42, red), (0.42, 0.55, red), (0.55, 0.585, white), (0.585, 0.70, blue), (0.70, 0.82, blue), (0.82, 0.91, white), (0.91, 1.0, green)]
    parts = []
    for side in (-1, 1):
        for a, b, m in bands:
            parts.append(h.strake(ts, a, b, m, side, 0.004))
        parts.append(h.strake(ts[2:], 0.62, 1.0, white, side, 0.0, rows=2, inner=-0.045))
        parts.append(chunk(bar(h.edge(ts, 1.0, side, -0.012, 0.018), 0.110, 0.045, trim, 0.0), 1.4))
        parts.append(chunk(bar(h.edge(ts, 0.825, side, 0.020), 0.055, 0.062, yellow, 0.010), 1.4))
        for t in (0.40, 0.68):
            x, y, z = h.point(t, 0.80, 0.085, side)
            parts += tyre((x, y - 0.10, z), 0.255, black, line_, side)
    stem = [tuple(h.point(0.0, v) + np.array([0, 0, -0.020])) for v in np.linspace(1.0, 0.0, 6)]
    stem[0] = (0, stem[0][1] + 0.13, stem[0][2] - 0.02)
    keel = stem + [(0, h.at('keel', t) - 0.022, h.point(t, 0.0)[2]) for t in (0.12, 0.3, 0.5, 0.7, 0.88, 1.0)]
    parts.append(chunk(rib_bar(keel, 0.085, 0.105, red), 1.4))
    parts.append(transom(h, blue, 0.05, rise=0.05))
    parts.append(beam((-0.74, 1.165, 3.14), (0.74, 1.165, 3.14), 0.085, 0.045, trim, bevel=0.005))

    def deck(t0, t1, drop, n, rows=9):
        out = []
        for t in np.linspace(t0, t1, rows):
            y = h.at('sheer', t) - drop
            half = max(h.point(t, v, -0.045)[0] for v in np.linspace(0.5, 1, 12) if h.point(t, v)[1] <= y + 0.02)
            z = h.point(t, 0.9)[2]
            out.append([(half * s, y + 0.030 * (1 - s * s), z) for s in np.linspace(-1, 1, n)])
        return up_facing(grid(out, deck_m, uvs=[[(q[2], q[0]) for q in row] for row in out], angle=40))

    parts.append(chunk(deck(0.035, 0.345, 0.115, 5, 7), 1.4))
    parts.append(chunk(deck(0.345, 0.985, 0.44, 5, 9), 1.4))
    y0 = h.at('sheer', 0.345)
    half = h.point(0.345, 0.9, -0.05)[0]
    parts.append(plank((half * 1.96, 0.40, 0.035), (0, y0 - 0.50, h.point(0.345, 0.9)[2]), white, bevel=0.005, axis=0))
    floor = h.at('sheer', 0.8) - 0.44
    cx, cz, cw, cd, ch = 0.0, 1.42, 1.10, 1.18, 1.52
    base = floor
    walls = [((cw, 0.55, 0.04), (0, base, cz - cd / 2)), ((cw, 0.55, 0.04), (0, base, cz + cd / 2)), ((0.04, 0.55, cd), (-cw / 2, base, cz)), ((0.04, 0.55, cd), (cw / 2, base, cz))]
    for size_, at in walls:
        parts.append(plank(size_, at, white, bevel=0.005, axis=0 if size_[0] > size_[2] else 2))
    y1 = base + 0.55
    wh = 0.62
    for sx in (-1, 1):
        for sz in (-1, 1):
            parts.append(plank((0.085, wh, 0.085), (sx * (cw / 2 - 0.02), y1 - 0.01, cz + sz * (cd / 2 - 0.02)), white, bevel=0.006))
    parts.append(plank((0.06, wh, 0.05), (0, y1 - 0.01, cz - cd / 2), white, bevel=0.005))
    for sx in (-1, 1):
        parts.append(plank((0.05, wh, 0.06), (sx * (cw / 2), y1 - 0.01, cz), white, bevel=0.005))
    parts.append(plank((cw - 0.04, wh, 0.012), (0, y1 - 0.01, cz - cd / 2 + 0.006), pane, bevel=0))
    for sx in (-1, 1):
        parts.append(plank((0.012, wh, cd - 0.04), (sx * (cw / 2 - 0.006), y1 - 0.01, cz), pane, bevel=0))
    parts.append(plank((cw - 0.04, wh, 0.012), (0, y1 - 0.01, cz + cd / 2 - 0.006), pane, bevel=0))
    parts.append(plank((cw + 0.02, 0.05, 0.06), (0, y1 - 0.03, cz - cd / 2 - 0.012), blue, bevel=0.006, axis=0))
    for sx in (-1, 1):
        parts.append(plank((0.06, 0.05, cd + 0.02), (sx * (cw / 2 + 0.012), y1 - 0.03, cz), blue, bevel=0.006, axis=1))
    top = y1 + wh
    parts.append(plank((cw + 0.10, 0.085, cd + 0.10), (0, top - 0.02, cz), blue, bevel=0.008, axis=1))
    roof = [[(x, top + 0.065 + 0.075 * (1 - (x / 0.72) ** 2), z) for x in np.linspace(-0.72, 0.72, 7)] for z in (cz - cd / 2 - 0.28, cz, cz + cd / 2 + 0.16)]
    parts.append(grid(roof, white, thickness=0.036, angle=40))
    parts.append(chunk(rod((0, h.at('sheer', 0.33) - 0.12, -1.02), (0, 3.35, -0.98), 0.055, trim, 10, r2=0.036, bevel=0.006), 9))
    parts.append(rod((0, 1.62, -0.96), (0, 2.42, 0.78), 0.032, trim, 8, bevel=0.004))
    for a, b in (((0, 3.28, -0.98), (0, 1.70, -3.02)), ((0, 3.28, -0.98), (-0.98, 1.06, -0.30)), ((0, 3.28, -0.98), (0.98, 1.06, -0.30)), ((0, 3.28, -0.98), (0, 2.42, 0.78)), ((0, 3.28, -0.98), (0, 2.10, 1.25))):
        parts.append(pipe([a, tuple((np.array(a) + np.array(b)) / 2 - np.array([0, 0.03, 0])), b], 0.0075, line_, 4, caps=False))
    lamp = glow('bulb_warm')
    lamps = [ball(0.052, (0, 3.42, -0.98), lamp, seg=10)]
    parts.append(cyl(0.040, 0.05, (0, 3.345, -0.98), iron, seg=10, bevel=0.004))
    f = Field((-0.62, 0.40, -0.75), (0.62, 1.10, 0.62), 0.028)
    f.ell((0.0, 0.60, -0.08), (0.50, 0.26, 0.46), k=0)
    for x, y, z, r in ((-0.26, 0.70, 0.12, 0.24), (0.24, 0.66, -0.26, 0.24), (0.10, 0.80, 0.05, 0.22), (-0.18, 0.64, -0.34, 0.22), (0.32, 0.62, 0.18, 0.20)):
        f.ell((x, y, z), (r, r * 0.62, r), k=0.09)
    f.noise(0.10, 0.22, 3, 4)
    heap = f.mesh('heap', netm)
    decimate(heap, 420)
    uv_meters(heap)
    parts.append(heap)
    rng = random.Random(4)
    for k in range(9):
        a = k * 2.4
        parts.append(place(lathe([(0.0, -0.045), (0.030, -0.040), (0.045, -0.015), (0.045, 0.015), (0.030, 0.040), (0.0, 0.045)], m=float_m, seg=8), (math.cos(a) * 0.30, 0.84 - 0.02 * k + 0.03, -0.05 + math.sin(a) * 0.30), pitch=rng.uniform(0, 3), roll=rng.uniform(0, 3)))
    for x, y, z, r in ((0.50, h.at('sheer', 0.20) + 0.055, -1.52, 0.165), (-0.36, h.at('sheer', 0.16) + 0.06, -1.78, 0.140)):
        parts.append(ball(r, (x, y, z), float_m, seg=14))
        parts.append(cyl(0.026, 0.05, (x, y + r - 0.012, z), black, seg=8))
    coil = []
    for k in range(5):
        r = 0.20 - 0.012 * k
        coil += [(math.cos(a) * r, 0.014 + 0.025 * (k + a / 6.283), math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 11)[:-1]]
    parts.append(place(chunk(pipe(coil, 0.0135, line_, 5), 1.4), (0.02, h.at('sheer', 0.22) - 0.085, -1.66)))
    parts.append(box((0.13, 0.17, 0.13), (0, h.at('sheer', 0.09) - 0.10, -2.40), trim, bevel=0.012))
    parts.append(rod((-0.15, h.at('sheer', 0.09) + 0.025, -2.40), (0.15, h.at('sheer', 0.09) + 0.025, -2.40), 0.020, iron, 8, bevel=0.003))
    names = []
    for side in (-1, 1):
        p, q = h.point(0.13, 0.765, 0.012, side), h.point(0.255, 0.765, 0.012, side)
        d = q - p
        n = np.cross([0, 1.0, 0], d) * (1 if side > 0 else -1)
        n /= np.linalg.norm(n)
        n = n if n[0] * side > 0 else -n
        c = (p + q) / 2 + n * 0.012
        names.append(dict(center=[round(float(x), 4) for x in c], normal=[round(float(x), 4) for x in n], width=0.62, height=0.13))
    return Item('fishing_boat', parts + lamps, sharp=40, density=0.8, limit=5300, **phys(900, 'box', 'wood', friction=0.6, restitution=0.04, biomes=HERE, box=(2.04, 1.15, 6.1), waterline=0.52, blank=names[1], blanks=names))


def up_facing(o):
    total = sum(p.normal.z * p.area for p in o.data.polygons)
    return flip(o) if total < 0 else o


def boats():
    return [rowing_boat(), fishing_boat()]


run({'praia_boats': (boats, dict(size=1024))})
