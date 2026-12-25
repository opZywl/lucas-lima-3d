import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['serra']


@once
def nylon(name, color, rough=0.52, paint=None, creases=1.0, low=0.0, dirt=0.3):
    g = Graph(name)
    c = base_color(g, color)
    big = g.noise(2.1, 4, 0.55, seed=2.0)
    weave = g.noise(420, 2, 0.6, seed=3.0)
    fold = None
    for k, (s, w) in enumerate(((3.2, 1.0), (7.5, 0.55), (15.0, 0.25))):
        n = g.noise(s, 3, 0.45, seed=5.0 + k, distort=0.9)
        one = (1 - g.math('ABSOLUTE', n - 0.5) * 7).clamp() * w
        fold = one if fold is None else fold + one
    c = g.hsv(c, 0.5, 1.0, (big - 0.5) * 0.22 + (weave - 0.5) * 0.10 + 1)
    c = g.mix(c, g.hsv(c, 0.5, 0.92, 1.28), fold.step(0.8, 1.5) * 0.35)
    k = g.grime(dirt, 0.06, 8)
    c = g.mix(c, g.hsv(c, 0.5, 1.05, 0.30), k * 0.75)
    if low:
        c = g.mix(c, '#584a37', g.low_dirt(low) * 0.5)
    r = (rough + (big - 0.5) * 0.12 + k * 0.2).clamp()
    n = g.bump(fold * 0.6 + big * 0.8, 0.016 * creases, 0.9)
    if paint:
        c, r, n = paint(g, c, r, n)
    return g.finish(c, r, 0.0, n)


D, H = 1.50, 1.30


def pole_at(s):
    a = s * math.pi / 2
    return D * math.sin(a) ** 0.94, H * math.cos(a) ** 0.80 if s < 1 else 0.0


def skin(side, s, w, off=0.0):
    d, y = pole_at(s)
    e = 0.012
    a0, a1 = (side * math.pi / 2 - math.pi / 4), (side * math.pi / 2 + math.pi / 4)

    def raw(s_, w_):
        d_, y_ = pole_at(min(max(s_, 0.0), 1.0))
        p, q = np.array([math.cos(a0) * d_, y_, math.sin(a0) * d_]), np.array([math.cos(a1) * d_, y_, math.sin(a1) * d_])
        m = p + (q - p) * w_
        pull = math.sin(math.pi * w_) * math.sin(math.pi * min(s_, 1.0)) ** 0.8
        m[0] *= 1 - 0.055 * pull
        m[2] *= 1 - 0.055 * pull
        m[1] -= 0.030 * pull
        return m

    p = raw(s, w)
    if off:
        ds = raw(s + e, w) - raw(s - e, w)
        dw = raw(s, w + e) - raw(s, w - e)
        n = np.cross(ds, dw)
        length = np.linalg.norm(n)
        n = n / length if length > 1e-9 else np.array([0, 1.0, 0])
        out = np.array([p[0], 0.8, p[2]])
        if n @ out < 0:
            n = -n
        p = p + n * off
    return p


def panel(fn, nu, nv, m, seed=0, amp=0.004):
    rng = np.random.default_rng(seed)
    pts = [[fn(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)]
    p = np.array(pts)
    p[1:-1, 1:-1] += rng.normal(0, amp, p[1:-1, 1:-1].shape)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, nv // 2], axis=0), axis=1))])
    uvs = []
    for i in range(nu + 1):
        w = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[i], axis=0), axis=1))])
        uvs.append([(along[i], w[j] - w[-1] / 2) for j in range(nv + 1)])
    o = grid(p, m, uvs=uvs, angle=60)
    c = np.array([0.0, 0.25, 0.0])
    score = 0.0
    for f in o.data.polygons:
        q = f.center
        score += (Vector((q.x, q.y, q.z - c[1]))).dot(f.normal) * f.area
    if score < 0:
        flip(o)
    return lay(o)


def door(g, c, r, n):
    x, _, z = g.xyz(g.loc())
    e = g.math('SQRT', (x / 0.50) * (x / 0.50) + ((z - 0.11) / 0.84) * ((z - 0.11) / 0.84))
    above = z.step(0.098, 0.104)
    inner = e.step(1.0, 0.995) * above
    zip_ = (g.math('ABSOLUTE', e - 1.0).step(0.034, 0.028) * above + g.math('ABSOLUTE', z - 0.11).step(0.014, 0.011) * e.step(1.03, 1.02)).clamp()
    teeth = g.math('ABSOLUTE', e - 1.0).step(0.010, 0.006) * above
    w = g.math('SQRT', (x / 0.29) * (x / 0.29) + ((z - 0.60) / 0.21) * ((z - 0.60) / 0.21))
    mesh_ = w.step(1.0, 0.985)
    hem = g.math('ABSOLUTE', w - 1.03).step(0.06, 0.045)
    c = g.mix(c, g.shade(c, 0.92), inner)
    c = g.mix(c, '#101113', mesh_ * 0.92)
    c = g.mix(c, '#c2561c', hem)
    c = g.mix(c, '#1d1e20', zip_)
    c = g.mix(c, '#8f8d88', teeth)
    n = g.bump(zip_ * 0.8 + teeth * 0.7 + hem * 0.8 - mesh_ * 0.4, 0.0045, 1.0, n)
    return c, g.lerp(r, 0.85, mesh_), n


def bathtub(g, c, r, n):
    z = g.xyz(g.loc())[2]
    k = z.step(0.088, 0.080)
    seam = g.math('ABSOLUTE', z - 0.092).step(0.010, 0.007)
    c = g.mix(c, '#2b2d30', k)
    c = g.mix(c, '#7d7a72', seam * 0.6)
    return c, g.lerp(r, 0.6, k), g.bump(seam, 0.003, 0.8, n)


def tent_dome():
    grey = '#cfccc2'
    wall = nylon('dome_wall', grey, 0.6, bathtub, low=0.30)
    front = nylon('dome_front', grey, 0.6, lambda g, c, r, n: door(g, *bathtub(g, c, r, n)), low=0.22)
    fly = nylon('dome_fly', '#c2561c', 0.46, dirt=0.25)
    black = nylon('dome_tape', '#1f2022', 0.7, creases=0.2)
    pole_m = coated('dome_pole', '#2a2b2e', 0.32, 0.8, chips=0.1, rust=0.0, dirt=0.2)
    peg_m = coated('dome_peg', '#a4662a', 0.35, 0.8, chips=0.2, rust=0.0, dirt=0.4)
    cord = rope('dome_cord', '#d9c54a', 2, 0.012, 0.0028, dirt=0.2)
    parts = []
    for side in range(4):
        is_front = side == 3
        parts.append(panel(lambda u, v, q=side: skin(q, 0.40 + 0.60 * u, v), 7, 8, front if is_front else wall, side))
        lift = 0.30 if is_front else 0.20
        hem = lambda v, k=lift: 0.86 - k * math.sin(math.pi * v) ** 0.85
        over = panel(lambda u, v, q=side, h=hem: skin(q, 0.015 + (h(v) - 0.015) * u, v, 0.034), 6, 8, fly, 10 + side, 0.003)
        parts.append(over)
        edge = [tuple(skin(side, hem(v), v, 0.036)) for v in np.linspace(0, 1, 13)]
        parts.append(chunk(pipe(edge, 0.0075, black, 5), 1.4))
    for k in range(2):
        a = math.pi / 4 + k * math.pi / 2
        arc = []
        for s in np.linspace(-0.88, 0.88, 17):
            d, y = pole_at(abs(s))
            sg = 1 if s >= 0 else -1
            out = 0.042 + 0.006 * k
            arc.append((math.cos(a) * (d * sg + sg * out * abs(s)), y + out * (1 - abs(s) * 0.7), math.sin(a) * (d * sg + sg * out * abs(s))))
        parts.append(chunk(strip(arc, 0.046, black, 0.003, 1, ups=[(math.cos(a) * s, 1 - abs(s) * 0.75, math.sin(a) * s) for s in np.linspace(-0.88, 0.88, 17)]), 1.4))
        for sg in (-1, 1):
            low = []
            for s in (0.84, 0.90, 0.95, 1.0):
                d, y = pole_at(s)
                low.append((math.cos(a) * sg * (d + 0.018), y + 0.012, math.sin(a) * sg * (d + 0.018)))
            parts.append(pipe(low, 0.0075, pole_m, 8))
            for s in (0.885, 0.955):
                d, y = pole_at(s)
                parts.append(soften(place(box((0.030, 0.028, 0.030), (0, 0, 0), black, bevel=0, center=True), (math.cos(a) * sg * (d + 0.010), y + 0.010, math.sin(a) * sg * (d + 0.010)), yaw=-a), 0.006, 1))
            foot = np.array([math.cos(a) * sg * (D + 0.02), 0.0, math.sin(a) * sg * (D + 0.02)])
            u = np.array([math.cos(a) * sg, 0, math.sin(a) * sg])
            parts.append(strip([tuple(foot - u * 0.02 + np.array([0, 0.012, 0])), tuple(foot + u * 0.05 + np.array([0, 0.008, 0])), tuple(foot + u * 0.10 + np.array([0, 0.006, 0]))], 0.026, black, 0.003, 1))
            parts += peg(foot + u * 0.09, u, peg_m)
            d, y = pole_at(0.86)
            start = np.array([math.cos(a) * sg * (d + 0.05), y + 0.02, math.sin(a) * sg * (d + 0.05)])
            end = np.array([math.cos(a) * sg * (D + 0.62), 0.015, math.sin(a) * sg * (D + 0.62)])
            parts.append(pipe([tuple(start + (end - start) * t - np.array([0, 0.012 * math.sin(math.pi * t), 0])) for t in (0, 0.5, 1)], 0.0032, cord, 4))
            slider = start + (end - start) * 0.72
            parts.append(soften(place(box((0.010, 0.040, 0.012), (0, 0, 0), black, bevel=0, center=True), tuple(slider)), 0.003, 1))
            parts += peg(end - np.array([0, 0.015, 0]), u, peg_m)
    top = lathe([(0.0, 1.352), (0.045, 1.350), (0.062, 1.343), (0.066, 1.332), (0.06, 1.322)], m=black, seg=14)
    parts.append(top)
    pull = skin(3, 0.72, 0.5, 0.012)
    for x in (-0.36, 0.36):
        t = 0.11 + 0.84 * math.sqrt(max(0, 1 - (x / 0.50) ** 2))
        z = -math.sqrt(max(0.0, 1.0)) * front_depth(x, t)
        parts.append(rod((x, t, z - 0.012), (x + 0.008, t - 0.055, z - 0.022), 0.004, cord, 6))
    return Item('tent_dome', parts, sharp=60, weighted=False, density=1.0, **phys(4.5, 'box', 'soft', dynamic=False, friction=0.7, restitution=0.05, biomes=HERE, box=(2.1, 1.25, 2.1), solids=[dict(shape='cylinder', radius=1.12, height=0.72, center=[0, 0.36, 0]), dict(shape='ball', radius=0.95, center=[0, 0.36, 0])], door=[0, 0, -1.08]))


def front_depth(x, y):
    best, depth = 9.0, 1.0
    for s in np.linspace(0.4, 1.0, 80):
        for w in np.linspace(0.05, 0.95, 40):
            p = skin(3, s, w)
            e = abs(p[0] - x) + abs(p[1] - y)
            if e < best:
                best, depth = e, -p[2]
    return depth


def peg(at, u, m):
    u = np.array(u, float)
    a, b = at + u * 0.018 + np.array([0, 0.045, 0]), at - u * 0.05 + np.array([0, -0.11, 0])
    hook = a - u * 0.026 + np.array([0, 0.004, 0])
    return [rod(tuple(a), tuple(b), 0.0048, m, 6), rod(tuple(a + np.array([0, -0.004, 0])), tuple(hook), 0.0048, m, 6)]


def tent_canvas():
    def seams(g, base='#d9cdb2'):
        u, v, _ = g.xyz(g.uv(1.0))
        t = g.math('ABSOLUTE', g.math('PINGPONG', u + 0.02, 0.45) - 0.225)
        line = t.step(0.012, 0.009) - t.step(0.004, 0.002) * 0.4
        c = g.hsv(base, 0.5, 1.0, (g.noise(1.4, 3, 0.5, seed=21.0) - 0.5) * 0.25 + 1)
        return g.mix(c, '#a8987a', line * 0.65)

    canvas = fabric('canvas_cream', seams, 'rough_linen', 0.34, rough=0.95, contrast=0.55, bump=0.7, dirt=0.5, folds=1.1, low=0.34)
    flap_m = fabric('canvas_flap', '#d9cdb2', 'rough_linen', 0.34, rough=0.95, contrast=0.55, bump=0.7, dirt=0.5, folds=0.6, low=0.30)
    pole_m = wood('canvas_pole', 'rough_wood', 0.7, '#8f6a43', 1.1, worn=0.5, dirt=0.5, rough=0.72, bump=1.5, low=0.18)
    lash = rope('canvas_lash', '#cdb88b', 3, 0.022, 0.007)
    peg_m = wood('canvas_peg', 'rough_wood', 0.4, '#a27b4e', 1.0, worn=0.6, dirt=0.6)
    floor_m = fabric('canvas_floor', '#4a4a3b', 'rough_linen', 0.4, rough=0.9, contrast=0.7, dirt=0.6)
    wool = fabric('canvas_wool', plaid, 'rough_linen', 0.30, rough=0.98, contrast=0.6, folds=0.5)
    pillow = fabric('canvas_pillow', '#e4dccb', 'rough_linen', 0.22, rough=0.95, contrast=0.4, folds=0.7)
    metal_ = coated('canvas_lamp', '#2b2623', 0.4, 0.8, chips=0.35, rust=0.4, dirt=0.4)
    W, L, R = 1.16, 2.7, 1.74
    ridge = lambda z: R - 0.045 * (1 - (z / (L / 2)) ** 2)
    rng = np.random.default_rng(4)
    parts = []

    def side(sx):
        pts, uvs = [], []
        nu, nv = 10, 7
        for i in range(nu + 1):
            u = i / nu
            z = -L / 2 + L * u
            row, uv = [], []
            for j in range(nv + 1):
                v = j / nv
                x, y = sx * W * v, ridge(z) * (1 - v) + 0.035 * v
                k = math.sin(math.pi * v) * (0.050 + 0.018 * math.sin(u * 5 * math.pi * 2 + 1)) * (0.55 + 0.45 * math.sin(math.pi * u))
                hem = abs(math.sin(u * 5 * math.pi)) * max(0, (v - 0.6) / 0.4) ** 1.6
                x -= sx * (k * 0.83 + hem * 0.035)
                y -= k * 0.55 - hem * 0.050
                row.append((x, y, z + rng.normal(0, 0.003)))
                uv.append((z, v * 2.09))
            pts.append(row)
            uvs.append(uv)
        o = grid(pts, canvas, uvs=uvs, angle=60)
        if sum(f.normal.x * f.area for f in o.data.polygons) * sx < 0:
            flip(o)
        lay(o)
        thicken(o, 0.005, 2.3)
        return smooth_lay(o)

    for sx in (-1, 1):
        parts.append(side(sx))
        parts.append(flap(sx, W, R, -L / 2, flap_m, rng))
        parts.append(back_wall(sx, W, R, L / 2, flap_m, rng))
        for z in (-L / 2 - 0.05, L / 2 + 0.05):
            parts.append(rod((sx * (W - 0.03), 0.0, z + 0.022 * sx), (-sx * 0.15, 2.02, z + 0.022 * sx), 0.027, pole_m, 8, r2=0.023, bevel=0.005))
        for i in range(6):
            z = -L / 2 + L * i / 5
            parts.append(rod((sx * (W + 0.06), 0.09, z), (sx * (W + 0.015), -0.12, z), 0.014, peg_m, 6, r2=0.007))
            parts.append(pipe([(sx * (W - 0.03), 0.05, z), (sx * (W + 0.03), 0.055, z + 0.012), (sx * (W + 0.055), 0.050, z), (sx * (W + 0.03), 0.045, z - 0.012)], 0.0055, lash, 3, closed=True))
    parts.append(rod((0, R + 0.028, -L / 2 - 0.30), (0, R + 0.028, L / 2 + 0.30), 0.026, pole_m, 8, bevel=0.005))
    for z in (-L / 2 - 0.05, L / 2 + 0.05):
        for k in range(3):
            turn_ = [(math.cos(a) * 0.052, R + 0.012 + math.sin(a) * 0.045, z + (k - 1) * 0.016 + 0.006 * math.cos(a * 2)) for a in np.linspace(0, 2 * math.pi, 10)[:-1]]
            parts.append(pipe(turn_, 0.0075, lash, 4, closed=True))
        s = 1 if z > 0 else -1
        far = (0, 0.02, s * (L / 2 + 1.02))
        parts.append(pipe([(0, R + 0.03, z + s * 0.17), (0, R * 0.52, s * (L / 2 + 0.60)), far], 0.0065, lash, 5))
        parts.append(rod((0, 0.11, far[2] + s * 0.05), (0, -0.12, far[2] - s * 0.02), 0.016, peg_m, 6, r2=0.008))
    parts.append(plank((2.10, 0.012, L - 0.10), (0, 0.0, 0.02), floor_m, bevel=0.004))
    bed = soften(box((0.66, 0.10, 1.88), (0.42, 0.012, 0.22), wool, bevel=0), 0.036, 2)
    parts.append(bed)
    rest = ball(1.0, (0, 0, 0), pillow, seg=11, scale=(0.27, 0.075, 0.18))
    each_vertex(rest, lambda p: np.stack([np.sign(p[:, 0]) * np.abs(p[:, 0] / 0.27) ** 0.72 * 0.27, p[:, 1], np.sign(p[:, 2]) * np.abs(p[:, 2] / 0.18) ** 0.72 * 0.18], 1))
    uv_meters(rest)
    parts.append(place(rest, (0.42, 0.165, 0.92), yaw=0.08))
    lx, ly, lz = 0.0, R - 0.36, -L / 2 - 0.05
    parts.append(lathe([(0.0, ly - 0.002), (0.052, ly), (0.055, ly + 0.014), (0.044, ly + 0.026)], at=(lx, 0, lz), m=metal_, seg=12))
    parts.append(lathe([(0.040, ly + 0.024), (0.045, ly + 0.055), (0.043, ly + 0.100), (0.036, ly + 0.118)], at=(lx, 0, lz), m=glow('window_warm'), seg=12))
    parts.append(lathe([(0.044, ly + 0.114), (0.050, ly + 0.122), (0.034, ly + 0.150), (0.016, ly + 0.165), (0.0, ly + 0.168)], at=(lx, 0, lz), m=metal_, seg=12))
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        parts.append(rod((math.cos(a) * 0.049, ly + 0.012, lz + math.sin(a) * 0.049), (math.cos(a) * 0.047, ly + 0.122, lz + math.sin(a) * 0.047), 0.0028, metal_, 5))
    parts.append(pipe([(-0.046, ly + 0.120, lz), (-0.034, ly + 0.20, lz), (0, ly + 0.235, lz), (0.034, ly + 0.20, lz), (0.046, ly + 0.120, lz)], 0.0028, metal_, 5))
    parts.append(pipe([(0, ly + 0.232, lz), (0, R - 0.02, lz)], 0.004, lash, 5))
    return Item('tent_canvas', parts, sharp=55, weighted=False, density=0.9, **phys(38, 'box', 'soft', dynamic=False, friction=0.75, restitution=0.05, biomes=HERE, box=(2.35, 1.75, 2.8), solids=[dict(shape='box', half=[0.62, 0.45, 1.35], center=[0, 0.45, 0]), dict(shape='box', half=[1.12, 0.12, 1.35], center=[0, 0.12, 0]), dict(shape='box', half=[0.28, 0.45, 1.35], center=[0, 1.3, 0])], door=[0, 0, -1.4], light=[0, round(ly + 0.07, 3), round(lz, 3)]))


def smooth_lay(o):
    smooth(o, 55)
    return lay(o)


def plaid(g):
    u, v, _ = g.xyz(g.uv(1.0))
    band_ = lambda x, w, at, half: g.math('ABSOLUTE', g.math('PINGPONG', x + at, w) - w / 2).step(half, half - 0.003)
    c = g.mix('#7d2a20', '#1f2a2e', band_(u, 0.12, 0.0, 0.030) * 0.55)
    c = g.mix(c, '#1f2a2e', band_(v, 0.12, 0.02, 0.030) * 0.55)
    c = g.mix(c, '#d8c79c', band_(u, 0.12, 0.045, 0.0045) * 0.8)
    return g.mix(c, '#d8c79c', band_(v, 0.12, 0.065, 0.0045) * 0.8)


def flap(sx, W, R, z0, m, rng):
    nu, nv = 9, 5
    fx = lambda u: np.interp(u, [0, 0.18, 0.36, 0.52, 0.60, 0.72, 0.86, 1.0], [0.0, 0.10, 0.27, 0.46, 0.55, 0.63, 0.70, 0.76])
    tie = lambda u: 1 - 0.75 * math.exp(-((u - 0.58) / 0.10) ** 2)
    pts = []
    for i in range(nu + 1):
        u = i / nu
        ex, ey = W * u * 0.985, R * (1 - u) + 0.03 * u
        row = []
        for j in range(nv + 1):
            v = j / nv
            x = ex + (fx(u) - ex) * v
            y = ey - 0.02 * v * math.sin(math.pi * u)
            k = min(1.0, u * 2.2) * tie(u)
            z = z0 - 0.012 - 0.045 * k * (0.5 - 0.5 * math.cos(v * 2.5 * 2 * math.pi / 1.0)) * (0.4 + 0.6 * u) - 0.02 * v
            row.append((sx * x, y, z))
        pts.append(row)
    p = np.array(pts)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, 2], axis=0), axis=1))])
    uvs = []
    for i in range(nu + 1):
        w = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[i], axis=0), axis=1))])
        uvs.append([(along[i], w[j]) for j in range(nv + 1)])
    o = grid(p, m, uvs=uvs, angle=60)
    if sum(f.normal.y * f.area for f in o.data.polygons) < 0:
        flip(o)
    lay(o)
    thicken(o, 0.005, 0.75)
    return smooth_lay(o)


def back_wall(sx, W, R, z0, m, rng):
    nu, nv = 5, 3
    pts = [[(sx * (W * (i / nu) * 0.985 * (1 - j / nv)), R * (1 - i / nu) + 0.03 * i / nu, z0 + 0.012 + 0.018 * math.sin(i * 1.7 + j * 2.1) * (0 < i) - 0.01 * (j == nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    uvs = [[(q[1], q[0]) for q in row] for row in pts]
    o = grid(pts, m, uvs=uvs, angle=60)
    if sum(f.normal.y * f.area for f in o.data.polygons) > 0:
        flip(o)
    lay(o)
    thicken(o, 0.005, 1.3)
    return smooth_lay(o)


@once
def foam(name, color, rib=0.026, rough=0.85):
    g = Graph(name)
    u, v, _ = g.xyz(g.uv(1.0))
    a = g.math('SINE', u * 2 * math.pi / rib) * 0.5 + 0.5
    b = g.math('SINE', v * 2 * math.pi / rib) * 0.5 + 0.5
    cell = a * b
    big = g.noise(4, 4, 0.55, seed=2.0)
    fine = g.noise(240, 3, 0.7, seed=3.0)
    c = g.hsv(color, 0.5, 1.0, (big - 0.5) * 0.4 + (cell - 0.35) * 0.5 + (fine - 0.5) * 0.3 + 1)
    c = g.mix(c, '#6b5b45', g.noise(7, 5, 0.65, seed=6.0).step(0.56, 0.78) * 0.35)
    return g.finish(c, rough, 0.0, g.bump(cell + fine * 0.08, 0.006, 1.0))


def sleeping_mat():
    m = foam('mat_foam', '#3b5560')
    pillow = nylon('mat_pillow', '#7c868b', 0.62, creases=0.8)
    band_ = nylon('mat_band', '#17181a', 0.7, creases=0.2)
    path = [(0, 0.008 + 0.004 * math.sin(z * 9), z) for z in np.linspace(-0.92, 0.66, 9)]
    turns, r0 = 1.9, 0.092
    for t in np.linspace(0, 1, 19):
        a = -math.pi / 2 + t * turns * 2 * math.pi
        r = r0 * (1 - 0.72 * t)
        path.append((0, 0.006 + r0 + math.sin(a) * r, 0.74 + math.cos(a) * r))
    o = strip(path, 0.56, m, 0.013, 1, ups=None)
    parts = [o]
    rest = ball(1.0, (0, 0, 0), pillow, seg=16, scale=(0.21, 0.055, 0.135))
    each_vertex(rest, lambda p: np.stack([np.sign(p[:, 0]) * np.abs(p[:, 0] / 0.21) ** 0.7 * 0.21, p[:, 1], np.sign(p[:, 2]) * np.abs(p[:, 2] / 0.135) ** 0.7 * 0.135], 1))
    uv_meters(rest)
    parts.append(place(rest, (0.01, 0.068, -0.70), yaw=0.12))
    for x in (-0.15, 0.15):
        ring = [(x, 0.006 + r0 + math.sin(a) * (r0 + 0.010), 0.74 + math.cos(a) * (r0 + 0.010)) for a in np.linspace(-1.2, 3.9, 13)]
        parts.append(strip(ring, 0.022, band_, 0.002, 1, ups=[(0, math.sin(a), math.cos(a)) for a in np.linspace(-1.2, 3.9, 13)]))
    return Item('sleeping_mat', parts, sharp=50, weighted=False, density=1.7, **phys(0.9, 'box', 'soft', friction=0.8, restitution=0.1, biomes=HERE, box=(0.56, 0.05, 1.75), solids=[dict(shape='box', half=[0.28, 0.012, 0.80], center=[0, 0.012, -0.12]), dict(shape='cylinder', radius=0.1, height=0.56, center=[0, 0.1, 0.74], axis='x')]))


def pack_shell(rows, m, seg=20, power=3.4, name='shell'):
    pts = []
    for y, w, d, zc in rows:
        ring = []
        for a in np.linspace(0, 2 * math.pi, seg + 1)[:-1]:
            c, s = math.cos(a), math.sin(a)
            r = (abs(c) ** power + abs(s) ** power) ** (-1 / power)
            ring.append((c * r * w / 2, y, zc + s * r * d / 2))
        pts.append(ring)
    first, last = np.mean(pts[0], axis=0), np.mean(pts[-1], axis=0)
    pts = [[tuple(first + (np.array(p) - first) * 0.02) for p in pts[0]]] + pts + [[tuple(last + (np.array(p) - last) * 0.02) for p in pts[-1]]]
    o = outward(grid(pts, m, closed_v=True, angle=60))
    uv_meters(o)
    return o


def backpack():
    olive = nylon('bp_olive', '#4d5a3c', 0.72, creases=0.7, dirt=0.45, low=0.10)
    dark = nylon('bp_dark', '#25282a', 0.74, creases=0.6, dirt=0.4, low=0.10)
    lid_m = nylon('bp_lid', '#a8641f', 0.70, creases=0.7, dirt=0.4)
    strap = nylon('bp_strap', '#1b1c1e', 0.78, creases=0.15)
    tan = leather('bp_leather', '#7a4a24')
    buckle = plastic('bp_buckle', '#1a1b1d', 0.42, scuff=0.2, dirt=0.3)
    steel_ = steel('bp_bottle', '#a9abae', 0.30, axis=2)
    cap = plastic('bp_cap', '#202224', 0.45)
    foam_ = foam('bp_mat', '#5b6a70', 0.022)
    zip_ = rope('bp_zip', '#8f7a3a', 2, 0.008, 0.004, dirt=0.4)
    parts = [pack_shell([(0.000, 0.24, 0.13, 0.0), (0.012, 0.29, 0.17, 0.0), (0.05, 0.315, 0.195, 0.0), (0.18, 0.330, 0.215, -0.004), (0.34, 0.335, 0.220, -0.006), (0.48, 0.325, 0.210, -0.004), (0.58, 0.305, 0.190, 0.0), (0.625, 0.27, 0.165, 0.0)], olive)]
    parts.append(pack_shell([(0.002, 0.285, 0.168, 0.0), (0.05, 0.322, 0.202, 0.0), (0.105, 0.330, 0.212, -0.001), (0.112, 0.322, 0.204, -0.001)], dark))
    parts.append(pack_shell([(0.600, 0.315, 0.225, -0.006), (0.612, 0.338, 0.248, -0.008), (0.655, 0.340, 0.250, -0.008), (0.690, 0.315, 0.225, -0.004), (0.705, 0.25, 0.165, 0.0)], lid_m))
    front = pack_shell([(0.0, 0.17, 0.040, 0.0), (0.015, 0.205, 0.062, 0.0), (0.10, 0.215, 0.076, 0.0), (0.20, 0.210, 0.072, 0.0), (0.262, 0.190, 0.052, 0.0), (0.275, 0.150, 0.030, 0.0)], olive, 18)
    parts.append(place(front, (0, 0.115, -0.122)))
    arch = [(-0.093, 0.20, -0.150), (-0.092, 0.30, -0.152), (-0.080, 0.355, -0.148), (-0.045, 0.374, -0.144), (0, 0.379, -0.143), (0.045, 0.374, -0.144), (0.080, 0.355, -0.148), (0.092, 0.30, -0.152), (0.093, 0.20, -0.150)]
    parts.append(pipe(arch, 0.0048, zip_, 5))
    parts.append(soften(box((0.012, 0.034, 0.005), (0.093, 0.166, -0.157), tan, bevel=0), 0.002, 1))
    for sx in (-1, 1):
        pocket = pack_shell([(0.0, 0.050, 0.10, 0.0), (0.014, 0.074, 0.130, 0.0), (0.11, 0.088, 0.142, 0.0), (0.185, 0.092, 0.146, 0.0), (0.192, 0.080, 0.132, 0.0)], dark, 16)
        parts.append(place(pocket, (sx * 0.172, 0.045, 0.004)))
        x = sx * 0.088
        run_ = [(x, 0.655, -0.137), (x, 0.600, -0.134), (x, 0.520, -0.125), (x, 0.440, -0.124), (x, 0.395, -0.150), (x, 0.300, -0.166)]
        parts.append(strip(run_, 0.022, strap, 0.0025, 1, ups=[(0, 0, -1)] * 6))
        parts.append(soften(box((0.034, 0.046, 0.014), (x, 0.488, -0.131), buckle, bevel=0), 0.004, 1))
        shoulder = [(sx * 0.055, 0.615, 0.092), (sx * 0.066, 0.632, 0.140), (sx * 0.082, 0.585, 0.190), (sx * 0.098, 0.470, 0.205), (sx * 0.112, 0.340, 0.180), (sx * 0.122, 0.230, 0.140), (sx * 0.130, 0.130, 0.105)]
        path = catmull(shoulder, 2)
        parts.append(strip(path, 0.062, dark, 0.013, 2, cup=-0.006, widths=[0.9, 1.0, 1.05, 1.0, 0.85, 0.45, 0.42], ups=[(0, 0.2, 1)] * len(path)))
        for y, z0 in ((0.33, 0.0), (0.53, 0.0)):
            side_ = [(sx * 0.118, y + 0.02, -0.098), (sx * 0.168, y + 0.01, -0.052), (sx * 0.172, y, 0.0), (sx * 0.164, y - 0.012, 0.062)]
            parts.append(strip(side_, 0.018, strap, 0.0025, 1, ups=[(sx * 0.6, 0, -0.8), (sx, 0, -0.3), (sx, 0, 0), (sx, 0, 0.3)]))
    parts.append(lathe([(0.0, 0.055), (0.030, 0.056), (0.036, 0.064), (0.036, 0.262), (0.032, 0.280), (0.022, 0.292), (0.021, 0.300)], at=(0.184, 0, 0.004), m=steel_, seg=14))
    parts.append(lathe([(0.0245, 0.298), (0.0255, 0.302), (0.0255, 0.330), (0.022, 0.336), (0.0, 0.337)], at=(0.184, 0, 0.004), m=cap, seg=14))
    roll = []
    for t in np.linspace(0, 1, 26):
        a = t * 2.6 * 2 * math.pi
        r = 0.016 + 0.058 * t
        roll.append((0, 0.777 + math.sin(a) * r, math.cos(a) * r))
    ups = [(0, math.sin(t * 2.6 * 2 * math.pi), math.cos(t * 2.6 * 2 * math.pi)) for t in np.linspace(0, 1, 26)]
    parts.append(chunk(strip(roll, 0.46, foam_, 0.010, 1, ups=ups), 0.6))
    for sx in (-1, 1):
        x = sx * 0.125
        ring = [(x, 0.777 + math.sin(a) * 0.084, math.cos(a) * 0.084) for a in np.linspace(-1.25, 4.4, 15)]
        parts.append(strip(ring, 0.024, tan, 0.003, 1, ups=[(0, math.sin(a), math.cos(a)) for a in np.linspace(-1.25, 4.4, 15)]))
        parts.append(soften(box((0.034, 0.030, 0.008), (x, 0.745, -0.090), buckle, bevel=0), 0.003, 1))
    parts.append(pipe([(-0.045, 0.640, 0.092), (-0.040, 0.690, 0.118), (0, 0.705, 0.124), (0.040, 0.690, 0.118), (0.045, 0.640, 0.092)], 0.0085, strap, 6))
    for o in parts:
        place(o, (0, 0, 0), pitch=-0.06)
    return Item('backpack', parts, seat_it=True, sharp=50, weighted=False, density=2.6, **phys(11, 'box', 'soft', friction=0.75, restitution=0.05, biomes=HERE, box=(0.42, 0.84, 0.36)))


def tents():
    return [tent_dome(), tent_canvas(), sleeping_mat(), backpack()]


if __name__ == '__main__':
    run({'serra_tents': (tents, dict(size=1024))})
