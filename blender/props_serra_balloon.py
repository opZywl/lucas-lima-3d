import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *
from props_serra_tents import nylon
from props_serra_trail import wicker_mat

HERE = ['serra', 'natal', 'praia', 'lucas']
GORES = 24
SHAPE = [(3.20, 1.22), (4.30, 1.98), (5.70, 3.08), (7.20, 4.30), (8.80, 5.42), (10.40, 6.22), (12.00, 6.60), (13.50, 6.42), (14.90, 5.72), (16.10, 4.60), (17.00, 3.18), (17.58, 1.75), (17.84, 0.55), (17.88, 0.02)]


def profile(count):
    fine = np.array(catmull([(r, y, 0) for y, r in SHAPE], 16))[:, :2]
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    t = np.linspace(0, s[-1], count)
    return np.stack([np.interp(t, s, fine[:, 0]), np.interp(t, s, fine[:, 1])], 1), t


def cloth(name, dark, inner=False):
    def paint(g, c, r, n):
        u, v, _ = g.xyz(g.uv(1.0))
        z = g.xyz(g.loc())[2]
        half = g.attr('half')
        t = (g.math('ABSOLUTE', u) / half).clamp()
        slope = t * 0.85 if dark else 1.70 - t * 0.85
        a = (z - (8.55 + slope) if dark else z - (8.55 + slope)).step(-0.006, 0.006)
        b = (z - (13.05 + slope)).step(-0.006, 0.006)
        flip_ = a - b
        ink, paper = '#121214', '#e9e6de'
        tone = g.mix(ink if dark else paper, paper if dark else ink, flip_)
        cap = z.step(17.27, 17.28)
        tone = g.mix(tone, paper, cap)
        soft = (g.noise(1.1, 4, 0.55, seed=41.0) - 0.5) * 0.16 + 1
        tone = g.shade(tone, soft)
        edge = (t).step(0.955, 0.985)
        seam = g.math('ABSOLUTE', g.math('PINGPONG', v, 0.62) - 0.31).step(0.012, 0.004)
        ring = g.math('ABSOLUTE', z - 17.27).step(0.045, 0.03)
        tone = g.mix(tone, g.hsv(tone, 0.5, 1.0, 0.55), (seam * 0.45).clamp())
        tone = g.mix(tone, '#4b4a48', edge * 0.75)
        tone = g.mix(tone, '#26262a', ring)
        if inner:
            tone = g.shade(tone, 0.42)
        pucker = g.noise(1.0, 3, 0.55, vector=g.vec(u * 1.2, v * 4.2, 3.0), seed=6.0)
        n2 = g.bump(pucker * 0.8 + g.noise(1.6, 4, 0.55, seed=9.0) * 0.6 - seam * 0.10 + edge * 0.16, 0.06, 0.85)
        return tone, (r + 0.04).clamp(), n2
    return nylon(name, '#ffffff', 0.50, paint, creases=0.0, dirt=0.0)


def gore(index, m, rows, cols, scale, inside=False, top=None):
    pts, s = profile(rows)
    if top:
        pts, s = pts[:top], s[:top]
    a0 = index * 2 * math.pi / GORES
    step_ = math.pi / GORES
    grid_, uvs, halves = [], [], []
    for (r, y), v in zip(pts, s):
        row, uv = [], []
        half = r * math.tan(step_)
        for k in np.linspace(-1, 1, cols + 1):
            a = a0 + k * step_
            swell = 1 + 0.030 * (1 - k * k) * min(1.0, r / 2.0)
            rr = r * swell - (0.02 if inside else 0.0)
            row.append((math.cos(a) * rr, y, math.sin(a) * rr))
            uv.append((k * half, v))
        grid_.append(row)
        uvs.append(uv)
        halves.append(max(half, 0.02))
    o = grid(grid_, m, uvs=uvs, angle=60)
    out = sum(f.normal.x * math.cos(a0) * f.area - f.normal.y * math.sin(a0) * f.area for f in o.data.polygons)
    if (out < 0) != inside:
        flip(o)
    at = o.data.attributes.new('half', 'FLOAT', 'POINT')
    at.data.foreach_set('value', np.repeat(halves, cols + 1).astype('f4'))
    chunk(o, 3.4, 1, 24.8)
    flag(o, 1)
    o['shrink'] = scale
    return o


def flag(o, value):
    a = o.data.attributes.get('spun') or o.data.attributes.new('spun', 'INT', 'FACE')
    a.data.foreach_set('value', [value] * len(o.data.polygons))
    return o


def ring_path(w, d, r, y, steps=5):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for a in np.linspace(a0, a0 + 90, steps):
            pts.append((cx + math.cos(math.radians(a)) * r, y, cz + math.sin(math.radians(a)) * r))
    return pts


def wall(w, d, r, rows, m, out=True):
    base = np.array(ring_path(w, d, r, 0.0))
    loop = np.vstack([base, base[:1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))])
    pts, uvs = [], []
    for y, k in rows:
        pts.append([(p[0] * k, y, p[2] * k) for p in loop])
        uvs.append([(q, y) for q in s])
    o = grid(pts, m, uvs=uvs, angle=50)
    c = sum(f.center.x * f.normal.x + f.center.y * f.normal.y for f in o.data.polygons)
    if (c < 0) == out:
        flip(o)
    return chunk(o, 1.5)


def balloon():
    black, white = cloth('balloon_black', True), cloth('balloon_white', False)
    dim_a, dim_b = cloth('balloon_black_in', True, True), cloth('balloon_white_in', False, True)
    weave = wicker_mat('balloon_wicker', '#b98a4c', 0.075, 0.021)
    hide = leather('balloon_leather', '#4a2c17', 0.5, 0.6)
    pad = leather('balloon_pad', '#6d4322', 0.5, 0.55)
    tube_ = steel('balloon_steel', '#b4b6ba', 0.28, axis=2)
    dark = coated('balloon_frame', '#2b2c2f', 0.4, 0.85, chips=0.2, rust=0.2, dirt=0.3)
    brass = coated('balloon_brass', '#a8813d', 0.35, 1.0, chips=0.0, rust=0.0, dirt=0.4)
    wire = rope('balloon_wire', '#a9a59a', 2, 0.05, 0.012, dirt=0.2)
    timber_ = wood('balloon_skid', 'rough_wood', 0.8, '#8a6239', 1.0, worn=0.6, dirt=0.6)
    skirt_m = nylon('balloon_skirt', '#18181a', 0.62, creases=0.9)
    bag = fabric('balloon_bag', '#b9a887', 'rough_linen', 0.2, contrast=0.8, folds=0.9)
    line_ = rope('balloon_rope', '#c9b37f', 3, 0.05, 0.014)
    floor_m = wood('balloon_floor', 'plywood', 0.8, '#a8814f', 1.0, dirt=0.7)
    parts = []
    for i, (m, mi) in enumerate(((black, dim_a), (white, dim_b))):
        parts.append(squeeze(gore(i, m, 15, 2, 1.0), 0.52))
        parts.append(squeeze(gore(i, mi, 15, 1, 0.3, True, 8), 0.16))
    w, d, h = 1.34, 1.12, 1.14
    parts.append(wall(w, d, 0.14, [(0.075, 0.965), (0.16, 0.985), (0.45, 0.998), (0.80, 1.0), (h, 1.0)], weave))
    parts.append(wall(w - 0.09, d - 0.09, 0.11, [(0.11, 0.99), (h, 1.0)], weave, False))
    parts.append(wall(w + 0.022, d + 0.022, 0.145, [(0.060, 0.955), (0.075, 0.972), (0.215, 0.990), (0.228, 0.985)], hide))
    parts.append(plank((w - 0.12, 0.04, d - 0.12), (0, 0.075, 0), floor_m, bevel=0.0))
    parts.append(chunk(pipe(ring_path(w - 0.045, d - 0.045, 0.13, h + 0.018, 5), 0.052, pad, 8, closed=True, squash=0.9), 1.4))
    for y in (0.44, 0.80):
        parts.append(chunk(pipe(ring_path(w + 0.03, d + 0.03, 0.15, y, 4), 0.017, line_, 5, closed=True), 1.4))
    for x in (-0.42, 0, 0.42):
        parts.append(plank((0.085, 0.062, d + 0.06), (x, 0.0, 0), timber_, bevel=0.010, axis=1))
    fw, fd, fy = 0.78, 0.66, 2.02
    for sx in (-1, 1):
        for sz in (-1, 1):
            foot = np.array([sx * (w / 2 - 0.075), h - 0.02, sz * (d / 2 - 0.075)])
            head = np.array([sx * fw / 2, fy, sz * fd / 2])
            mid = (foot + head) / 2 + np.array([sx * 0.025, 0, sz * 0.02])
            parts.append(pipe([tuple(foot), tuple(mid), tuple(head)], 0.034, pad, 8, smooth_path=2))
            parts.append(ball(0.034, tuple(head + np.array([0, 0.012, 0])), dark, seg=8))
            for q in (-1, 1):
                a = math.atan2(sz, sx) + q * 0.20 + (sx * sz * 0.0)
                end = (math.cos(a) * 1.26, 3.26, math.sin(a) * 1.26)
                parts.append(pipe([tuple(head + np.array([0, 0.02, 0])), end], 0.012, wire, 4))
                parts.append(place(box((0.030, 0.075, 0.018), (0, 0, 0), dark, bevel=0, center=True), tuple(np.array(end) * 0.97 + np.array(head) * 0.03 - np.array([0, 0.02, 0])), yaw=-a))
    for z in (-fd / 2, fd / 2):
        parts.append(rod((-fw / 2, fy, z), (fw / 2, fy, z), 0.022, dark, 8))
    for x in (-fw / 2, 0, fw / 2):
        parts.append(rod((x, fy, -fd / 2), (x, fy, fd / 2), 0.022, dark, 8))
    for sx in (-1, 1):
        x = sx * 0.19
        parts.append(lathe([(0.0, fy - 0.045), (0.075, fy - 0.040), (0.105, fy - 0.01), (0.105, fy + 0.055), (0.088, fy + 0.060)], at=(x, 0, 0), m=dark, seg=14))
        parts.append(lathe([(0.112, fy + 0.050), (0.124, fy + 0.060), (0.130, fy + 0.36), (0.122, fy + 0.36), (0.112, fy + 0.10)], at=(x, 0, 0), m=tube_, seg=16))
        coil = []
        for t in np.linspace(0, 1, 22):
            a = t * 3.0 * 2 * math.pi
            coil.append((x + math.cos(a) * 0.082, fy + 0.10 + 0.22 * t, math.sin(a) * 0.082))
        parts.append(pipe(coil, 0.0095, brass, 4))
        parts.append(pipe([(x, fy - 0.04, 0.03), (x + sx * 0.05, fy - 0.12, 0.08), (x + sx * 0.02, fy - 0.17, 0.02)], 0.011, dark, 6, smooth_path=2))
        parts.append(lathe([(0.0, 0.115), (0.125, 0.118), (0.142, 0.140), (0.142, 0.760), (0.115, 0.815), (0.050, 0.835), (0.048, 0.880), (0.0, 0.882)], at=(sx * 0.44, 0, 0.30), m=tube_, seg=14))
        parts.append(lathe([(0.144, 0.30), (0.150, 0.302), (0.150, 0.345), (0.144, 0.347)], at=(sx * 0.44, 0, 0.30), m=hide, seg=14))
    n = 36
    rows, uvs = [], []
    for k, (y, r) in enumerate(((3.27, 1.235), (3.05, 1.16), (2.82, 1.13), (2.60, 1.15))):
        ring = []
        for i in range(n + 1):
            a = i * 2 * math.pi / n
            wave = 0.028 * math.sin(a * 12) * (k / 3)
            lift = 0.045 * abs(math.sin(a * 6)) * (k == 3)
            ring.append((math.cos(a) * (r + wave), y + lift, math.sin(a) * (r + wave)))
        rows.append(ring)
        uvs.append([(i * 2 * math.pi / n * 1.17, y) for i in range(n + 1)])
    sk = grid(rows, skirt_m, uvs=uvs, angle=70)
    c = sum(f.center.x * f.normal.x + f.center.y * f.normal.y for f in sk.data.polygons)
    if c < 0:
        flip(sk)
    lay(sk)
    thicken(sk, 0.012, 0.8)
    smooth(sk, 60)
    parts.append(squeeze(chunk(sk, 1.9), 0.5))
    parts.append(squeeze(chunk(pipe([(math.cos(a) * 1.245, 3.24, math.sin(a) * 1.245) for a in np.linspace(0, 2 * math.pi, 25)[:-1]], 0.026, dark, 6, closed=True), 2.0), 0.6))
    for x, z, yaw in ((0.36, -d / 2 - 0.085, 0.0), (-0.30, -d / 2 - 0.085, 0.1), (w / 2 + 0.085, 0.12, 1.5)):
        sack = lathe([(0.0, -0.17), (0.060, -0.165), (0.082, -0.13), (0.086, -0.04), (0.070, 0.05), (0.034, 0.085), (0.030, 0.10), (0.046, 0.125), (0.040, 0.13), (0.0, 0.128)], m=bag, seg=8)
        each_vertex(sack, lambda p: p * np.array([1.0, 1.0, 0.82]) + np.stack([0.006 * np.sin(p[:, 1] * 40), 0 * p[:, 0], 0.006 * np.sin(p[:, 1] * 31 + p[:, 0] * 40)], 1))
        uv_meters(sack)
        parts.append(place(sack, (x, 0.60, z), yaw=yaw))
        parts.append(pipe([(math.cos(a) * 0.036 + x, 0.690, math.sin(a) * 0.032 + z) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], 0.007, line_, 5, closed=True))
        off = np.array([0, 0, 0.075]) if yaw < 1 else np.array([-0.075, 0, 0])
        parts.append(pipe([(x, 0.70, z), tuple(np.array([x, 0.80, z]) + off * 0.5), tuple(np.array([x, h + 0.02, z]) + off * 0.7)], 0.007, line_, 5))
    for o in parts:
        if not o.data.attributes.get('spun'):
            flag(o, 0)
    return Item('balloon', parts, sharp=62, weighted=False, density=1.0, spin=GORES // 2, **phys(420, 'hull', 'soft', dynamic=False, friction=0.6, restitution=0.2, biomes=HERE, box=(13.4, 17.9, 13.4), solids=[dict(shape='box', half=[0.67, 0.58, 0.56], center=[0, 0.58, 0]), dict(shape='ball', radius=6.5, center=[0, 11.6, 0])], burner=[0, 2.45, 0], basket=[0, 0.12, 0]))


def squeeze(o, k):
    uv = props_pack.read_uv(o, 'UVMap')
    a = o.data.attributes.get('squeeze') or o.data.attributes.new('squeeze', 'FLOAT', 'FACE')
    a.data.foreach_set('value', [k] * len(o.data.polygons))
    return o


def sky_things():
    return [balloon()]


if __name__ == '__main__':
    run({'serra_balloon': (sky_things, dict(size=1024))})
