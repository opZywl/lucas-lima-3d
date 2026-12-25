import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['praia']


def beach_ball():
    r = 0.45
    tones = ['#f3efe4', '#c8382a', '#f3efe4', '#e0a32a', '#f3efe4', '#1f6f95']

    def panels(g):
        x, y, z = g.xyz(g.loc())
        ang = g.math('ARCTAN2', y, x) / (2 * math.pi) + 0.5
        c = tones[0]
        for i, t in enumerate(tones[1:], 1):
            c = g.mix(c, t, ang.step(i / 6 - 0.0004, i / 6 + 0.0004))
        rad = g.math('SQRT', x * x + y * y)
        cap = rad.step(0.078, 0.076)
        c = g.mix(c, '#f3efe4', cap)
        seam = g.math('PINGPONG', ang * 6 + 6, 0.5) * (2 * math.pi / 6) * rad
        weld = (seam.step(0.0065, 0.0050) + g.math('ABSOLUTE', rad - 0.077).step(0.0055, 0.0040)).clamp()
        g._weld = weld
        return g.shade(c, 1 - weld * 0.16)

    vinyl = plastic('beach_vinyl', panels, 0.14, scuff=0.25, dirt=0.3, grain=0.03, fade=0.04, edge=0.0)
    o = lathe([(0.0, 0.0)] + [(math.sin(a) * r, r - math.cos(a) * r) for a in np.linspace(0, math.pi, 21)[1:-1]] + [(0.0, 2 * r)], m=vinyl, seg=30)

    def puff(v):
        c = v - np.array([0, r, 0])
        ang = np.arctan2(-c[:, 2], c[:, 0])
        side = np.hypot(c[:, 0], c[:, 2]) / r
        k = 1 + 0.010 * side * np.abs(np.sin(ang * 3)) - 0.012 * (1 - side) ** 2
        return np.array([0, r, 0]) + c * k[:, None]

    each_vertex(o, puff)
    valve = [cyl(0.0125, 0.004, (0, 0, 0), plastic('beach_valve', '#e9e5da', 0.3), seg=12, bevel=0.0012), cyl(0.0062, 0.008, (0, 0, 0), plastic('beach_valve', '#e9e5da', 0.3), seg=10, bevel=0.0015)]
    a, b = 0.95, 0.5
    d = np.array([math.cos(b) * math.cos(a), math.sin(b), -math.cos(b) * math.sin(a)])
    for x in valve:
        x.rotation_mode = 'QUATERNION'
        x.rotation_quaternion = P(*d).to_track_quat('Z', 'Y')
        x.location = P(*(np.array([0, r, 0]) + d * r * 1.004))
    return Item('beach_ball', [o] + valve, sharp=80, density=0.72, **phys(0.45, 'ball', 'ball', friction=0.45, restitution=0.78, biomes=['praia', 'lucas'], radius=r, center=(0, r, 0)))


def solid_faces():
    t = (1 + math.sqrt(5)) / 2
    pent = np.array([(0, s1, s2 * t) for s1 in (-1, 1) for s2 in (-1, 1)] + [(s1, s2 * t, 0) for s1 in (-1, 1) for s2 in (-1, 1)] + [(s2 * t, 0, s1) for s1 in (-1, 1) for s2 in (-1, 1)], float)
    pent /= np.linalg.norm(pent, axis=1, keepdims=True)
    d = pent @ pent.T
    near = d > 0.4
    hexa = []
    for i in range(12):
        for j in range(i + 1, 12):
            for k in range(j + 1, 12):
                if near[i, j] and near[j, k] and near[i, k]:
                    v = pent[i] + pent[j] + pent[k]
                    hexa.append(v / np.linalg.norm(v))
    return pent, np.array(hexa)


def sphere_pair(name, r, m, field, sub_low=4, sub_high=8):
    low = ico(r, (0, 0, 0), m, sub=sub_low)
    high = ico(r, (0, 0, 0), m, sub=sub_high, name=f'{name}_high')
    me = high.data
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    n = co / np.linalg.norm(co, axis=1, keepdims=True)
    lift, zone_, seam = field(n)
    me.vertices.foreach_set('co', (n * (r + lift)[:, None]).astype('f4').ravel())
    for key, v in (('zone', zone_), ('seam', seam)):
        a = me.attributes.new(key, 'FLOAT', 'POINT')
        a.data.foreach_set('value', v.astype('f4'))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    for o in (low, high):
        o.data.transform(Matrix.Translation((0, 0, r)))
    return low, high


def ball_skin(name, tones, grain_scale=900, rough=0.42):
    g = Graph(name)
    z = g.attr('zone')
    c = tones[0]
    for i, t in enumerate(tones[1:], 1):
        c = g.mix(c, t, z.step(i - 0.55, i - 0.45, kind='LINEAR'))
    seam = g.attr('seam')
    c = g.shade(c, seam.line(0.0, 1.0, 1.0, 0.30))
    smear = g.noise(16, 5, 0.65, seed=2.0)
    c = g.mix(c, '#8f7b5c', smear.step(0.56, 0.80) * 0.28 + g.grime(0.4, 0.01, 40) * 0.2)
    pebble = g.cells(grain_scale, None, 'SMOOTH_F1')
    return g.finish(c, (rough + (smear - 0.5) * 0.25 + seam * 0.25).clamp(), 0.0, g.bump(pebble, 0.0005, 0.5))


def football():
    pent, hexa = solid_faces()

    def field(n):
        s = np.concatenate([(n @ pent.T) / 2.32744, (n @ hexa.T) / 2.26728], 1)
        order = np.sort(s, axis=1)
        gap = (order[:, -1] - order[:, -2]) * 2.3
        zone_ = (s.argmax(1) < 12).astype('f4')
        w = np.clip(gap / 0.055, 0, 1)
        groove = np.exp(-(gap / 0.0125) ** 2)
        return 0.0016 * np.sqrt(w) - 0.0026 * groove, zone_, np.clip(np.exp(-(gap / 0.009) ** 2), 0, 1)

    low, high = sphere_pair('football', 0.11, ball_skin('football_skin', ['#ece7da', '#141416']), field)
    return Item('football', low, high, uv='smart', extrude=0.006, sharp=180, density=2.0, **phys(0.43, 'ball', 'ball', friction=0.55, restitution=0.7, biomes=['praia', 'lucas', 'serra'], radius=0.111, center=(0, 0.11, 0)))


def volleyball():
    def field(n):
        a = np.abs(n)
        k = a.argmax(1)
        m = a.max(1)
        u = np.stack([n[:, 1], n[:, 2], n[:, 0]], 1)[np.arange(len(n)), k] / m
        v = np.stack([n[:, 2], n[:, 0], n[:, 1]], 1)[np.arange(len(n)), k] / m
        u, v = np.arctan(u) / (math.pi / 4), np.arctan(v) / (math.pi / 4)
        third = 0.345
        gap = np.minimum(np.abs(np.abs(u) - third), np.minimum(1 - np.abs(u), 1 - np.abs(v)) * 1.0) * 0.785
        strip_ = np.where(np.abs(u) < third, 1.0, 0.0)
        zone_ = np.where(strip_ > 0, (k == 0) * 1.0 + (k == 1) * 2.0, 0.0)
        groove = np.exp(-(gap / 0.014) ** 2)
        return 0.0014 * np.sqrt(np.clip(gap / 0.06, 0, 1)) - 0.0022 * groove, zone_, np.clip(np.exp(-(gap / 0.010) ** 2), 0, 1)

    low, high = sphere_pair('volleyball', 0.105, ball_skin('volley_skin', ['#ece5d2', '#c2472c', '#1f5f7d'], 700, 0.5), field)
    return Item('volleyball', low, high, uv='smart', extrude=0.006, sharp=180, density=1.9, **phys(0.27, 'ball', 'ball', friction=0.55, restitution=0.75, biomes=['praia'], radius=0.106, center=(0, 0.105, 0)))


def husk_mat(name, color, dark, fibre=1.0, rough=0.9):
    g = Graph(name)
    x, y, z = g.xyz(g.loc())
    ang = g.math('ARCTAN2', y, x)
    hair = g.noise(1.0, 4, 0.7, vector=g.vec(ang * 26, z * 14, 0.0), seed=1.0)
    fine = g.noise(1.0, 3, 0.7, vector=g.vec(ang * 90, z * 40, 1.0), seed=4.0)
    c = g.mix(dark, color, (hair * 0.7 + fine * 0.4).step(0.30, 0.72))
    c = g.mix(c, dark, g.grime(0.6, 0.02, 20) * 0.6)
    return g.finish(c, rough, 0.0, g.bump(hair * 0.7 + fine * 0.5, 0.004 * fibre, 0.9))


def coconut():
    m = husk_mat('coco_brown', '#8b7050', '#33241a', 1.6)
    f = Field((-0.10, -0.02, -0.10), (0.10, 0.18, 0.10), 0.0036)
    f.ell((0, 0.074, 0), (0.0725, 0.075, 0.0725), k=0)
    for i in range(3):
        a = i * 2 * math.pi / 3
        f.ell((math.cos(a) * 0.038, 0.078, math.sin(a) * 0.038), (0.0365, 0.064, 0.0365), k=0.02)
    for i in range(3):
        a = i * 2 * math.pi / 3 + 1.0
        f.ell((math.cos(a) * 0.021, 0.150, math.sin(a) * 0.021), (0.0095, 0.012, 0.0095), k=0.006, op='cut')
    f.noise(0.0045, 0.045, 3, 3)
    low, high = lumpy(f, 0.0036, m, 620, 'coconut')
    return Item('coconut', low, high, uv='box', extrude=0.006, sharp=80, density=2.0, **phys(0.75, 'ball', 'wood', friction=0.65, restitution=0.25, biomes=HERE, radius=0.074, center=(0, 0.076, 0)))


def coconut_open():
    g = Graph('coco_green')
    x, y, z = g.xyz(g.loc())
    ang = g.math('ARCTAN2', y, x)
    big = g.noise(9, 4, 0.55, seed=2.0)
    streak = g.noise(1.0, 4, 0.7, vector=g.vec(ang * 9, z * 9, 0.0), seed=3.0)
    c = g.mix('#41591f', '#8b9440', (big * 0.5 + streak * 0.6).step(0.35, 0.75))
    c = g.mix(c, '#8a6a3a', g.noise(28, 5, 0.65, seed=6.0).step(0.60, 0.74) * 0.75)
    c = g.mix(c, '#5b4526', z.step(0.035, 0.0) * 0.6)
    green = g.finish(c, (big * 0.25 + 0.30).clamp(), 0.0, g.bump(streak, 0.0016, 0.7))
    g = Graph('coco_cut')
    x, y, z = g.xyz(g.loc())
    rad = g.math('SQRT', x * x + y * y) + (g.noise(22, 4, 0.6, seed=2.0) - 0.5) * 0.008
    fib = g.noise(1.0, 4, 0.7, vector=g.vec(g.math('ARCTAN2', y, x) * 30, rad * 60, 0.0), seed=4.0)
    c = g.mix('#f2ecda', '#d9c79a', rad.step(0.030, 0.036))
    c = g.mix(c, '#c9b98a', fib * rad.step(0.034, 0.040))
    c = g.mix(c, '#8f9a4a', rad.step(0.060, 0.070))
    flesh = g.finish(c, 0.6, 0.0, g.bump(fib, 0.0025, 0.7))
    r = 0.088
    prof = [(0.0, 0.0), (0.022, 0.001), (0.046, 0.011), (0.068, 0.034), (0.083, 0.068), (0.088, 0.103), (0.084, 0.138), (0.074, 0.166), (0.062, 0.186)]
    shell = lathe(prof, m=green, seg=26)
    each_vertex(shell, lambda v: v * np.stack([1 + 0.035 * np.cos(np.arctan2(v[:, 2], v[:, 0]) * 3 + 0.6), np.ones(len(v)), 1 + 0.035 * np.cos(np.arctan2(v[:, 2], v[:, 0]) * 3 + 0.6)], 1))
    top = lathe([(0.0615, 0.1855), (0.050, 0.1935), (0.036, 0.1955), (0.0285, 0.1935), (0.0270, 0.186), (0.024, 0.170), (0.0, 0.166)], m=flesh, seg=26)
    each_vertex(top, lambda v: v * np.stack([1 + 0.035 * np.cos(np.arctan2(v[:, 2], v[:, 0]) * 3 + 0.6), np.ones(len(v)), 1 + 0.035 * np.cos(np.arctan2(v[:, 2], v[:, 0]) * 3 + 0.6)], 1))
    straw_m = plastic('coco_straw', stripes('#f2ede2', '#b3241d', 0.0085, 0, 0.0006), 0.3, scuff=0.1, dirt=0.2)
    straw = pipe([(0.004, 0.168, 0.004), (-0.004, 0.235, -0.004), (-0.012, 0.290, -0.010), (-0.030, 0.318, -0.024), (-0.062, 0.332, -0.048)], 0.0042, straw_m, 8, smooth_path=2)
    return Item('coconut_open', [shell, top, straw], sharp=45, density=2.0, **phys(1.7, 'cylinder', 'wood', friction=0.65, restitution=0.15, biomes=HERE, radius=0.088, height=0.194))


def cooler():
    body_m = plastic('cooler_body', '#1c4e66', 0.38, scuff=0.7, dirt=0.4, grain=0.35, low=0.08)
    lid_m = plastic('cooler_lid', '#ebe5d8', 0.36, scuff=0.6, dirt=0.45, grain=0.35)
    dark = plastic('cooler_dark', '#17181a', 0.45, scuff=0.5, dirt=0.3)
    w, h, d = 0.56, 0.30, 0.36
    body = box((w, h, d), (0, 0.012, 0), body_m, bevel=0)
    each_vertex(body, lambda v: np.stack([v[:, 0] * (0.93 + 0.07 * v[:, 1] / h), v[:, 1], v[:, 2] * (0.92 + 0.08 * v[:, 1] / h)], 1))
    parts = [soften(body, 0.022, 3)]
    lip = soften(box((w + 0.020, 0.024, d + 0.020), (0, h - 0.006, 0), body_m, bevel=0), 0.006, 2)
    lid = soften(box((w + 0.014, 0.052, d + 0.014), (0, h + 0.020, 0), lid_m, bevel=0), 0.016, 3)
    inset = soften(box((w - 0.09, 0.010, d - 0.09), (0, h + 0.066, 0), lid_m, bevel=0), 0.0048, 2)
    parts += [lip, lid, inset]
    for x in (-0.13, 0.0, 0.13):
        parts.append(soften(box((0.070, 0.005, d - 0.15), (x, h + 0.0755, 0), lid_m, bevel=0), 0.002, 1))
    for sx in (-1, 1):
        x = sx * (w / 2 + 0.004)
        parts.append(soften(box((0.016, 0.060, 0.155), (x, h - 0.090, 0), dark, bevel=0), 0.005, 2))
        parts.append(rod((x, h - 0.020, 0), (x + sx * 0.018, h - 0.020, 0), 0.014, dark, 12, bevel=0.002))
    grip = catmull([(-(w / 2 + 0.018), h - 0.020, 0), (-(w / 2 + 0.019), h - 0.020, 0.10), (-(w / 2 + 0.010), h - 0.030, d / 2 + 0.014), (-0.18, h - 0.040, d / 2 + 0.026), (0.18, h - 0.040, d / 2 + 0.026), (w / 2 + 0.010, h - 0.030, d / 2 + 0.014), (w / 2 + 0.019, h - 0.020, 0.10), (w / 2 + 0.018, h - 0.020, 0)], 2)
    parts.append(pipe(grip, 0.0075, dark, 7))
    parts.append(soften(box((0.075, 0.050, 0.014), (0, h - 0.012, -(d / 2 + 0.012)), dark, bevel=0), 0.004, 2))
    parts.append(place(cyl(0.017, 0.014, (0, 0, 0), dark, seg=14, bevel=0.003), (0.20, 0.052, -(d * 0.46 + 0.004)), pitch=-math.pi / 2))
    for sx in (-1, 1):
        for sz in (-1, 1):
            parts.append(soften(box((0.070, 0.016, 0.040), (sx * 0.19, 0.0, sz * 0.12), dark, bevel=0), 0.004, 1))
    return Item('cooler_box', parts, sharp=40, density=0.95, **phys(9, 'box', 'plastic', friction=0.5, restitution=0.15, biomes=['praia', 'serra'], box=(0.58, 0.375, 0.38)))


def sand_castle():
    m = sandy('castle_sand', '#cdb083', wet=0.12, scale=0.6)
    f = Field((-0.68, -0.04, -0.68), (0.68, 0.90, 0.68), 0.0088)
    f.ell((0, 0.0, 0), (0.62, 0.075, 0.62), k=0)
    f.box((0, 0.13, 0), (0.30, 0.13, 0.30), 0.012, 0.045)

    def tower(x, z, r, h, teeth, base=0.0):
        n = 10
        for i in range(n):
            a, b = i / n, (i + 1) / n
            f.cone((x, base + h * a, z), (x, base + h * b, z), r * (1 - 0.17 * a), r * (1 - 0.17 * b), 0.004)
        f.box((x, base + h + 0.25 + r * 0.05, z), (r * 1.6, 0.25, r * 1.6), 0.0, 0.004, op='cut')
        top = base + h
        rr = r * 0.90
        f.box((x, top - 0.012, z), (rr * 0.80, 0.014, rr * 0.80), 0.004, 0.006)
        for i in range(teeth):
            a = 2 * math.pi * i / teeth + 0.3
            f.box((x + math.cos(a) * rr * 0.82, top + 0.020, z + math.sin(a) * rr * 0.82), (0.025, 0.038, 0.017), 0.004, 0.004, rot=turn(-a + math.pi / 2))

    for sx in (-1, 1):
        for sz in (-1, 1):
            tower(sx * 0.300, sz * 0.300, 0.118, 0.40 if sz > 0 else 0.35, 7)
    tower(0.0, 0.03, 0.185, 0.56, 9)
    tower(0.0, 0.03, 0.098, 0.20, 6, base=0.555)
    for s in np.linspace(-0.17, 0.17, 5):
        for (x, z, r) in ((s, -0.292, 0), (s, 0.292, 0), (-0.292, s, 1), (0.292, s, 1)):
            f.box((x, 0.275, z), (0.022, 0.026, 0.016) if not r else (0.016, 0.026, 0.022), 0.005, 0.006)
    f.box((0, 0.085, -0.31), (0.052, 0.085, 0.06), 0.01, 0.006, op='cut')
    f.ell((0, 0.165, -0.31), (0.052, 0.052, 0.07), 0.006, op='cut')
    for x, y, z in ((0.0, 0.36, -0.135), (-0.075, 0.45, -0.115), (0.075, 0.45, -0.115), (0.30, 0.24, -0.405), (-0.30, 0.24, -0.405)):
        f.box((x, y, z), (0.015, 0.032, 0.05), 0.012, 0.004, op='cut')
    f.noise(0.014, 0.20, 3, 5)
    f.noise(0.0085, 0.045, 2, 6)
    f.box((0, -0.5, 0), (3, 0.5, 3), 0.0, 0.01, op='cut')
    low, high = lumpy(f, 0.0088, m, 3400, 'sand_castle')
    pole = wood('castle_pole', 'oak_veneer_01', 0.3, '#a98250', dirt=0.2)
    flag = fabric('castle_flag', '#b3261f', 'rough_linen', 0.14, dirt=0.15)
    cloth = [[(0.004 + u * 0.125, 0.985 - v * 0.075 * (1 - u * 0.86) - u * 0.014, 0.03 + 0.012 * math.sin(u * 5.5)) for v in (0, 0.5, 1)] for u in np.linspace(0, 1, 6)]
    own = [rod((0, 0.72, 0.03), (0, 0.990, 0.03), 0.0042, pole, 6), grid(cloth, flag, thickness=0.0012, angle=70)]
    shell_m = plastic('castle_shell', lambda g: g.mix('#e8d6c0', '#c98a6a', g.math('SINE', g.xyz(g.loc())[2] * 700) * 0.5 + 0.5), 0.4, scuff=0.1, dirt=0.4)
    for i, (x, y, z) in enumerate(((0.0, 0.232, -0.314), (-0.20, 0.13, -0.318), (0.20, 0.13, -0.318))):
        own.append(place(ball(1.0, (0, 0, 0), shell_m, seg=10, scale=(0.026, 0.024, 0.010)), (x, y, z), roll=0.3 * i))
    return combo('sand_castle', own, [(low, high)], phys(140, 'cylinder', 'sand', dynamic=False, friction=0.9, restitution=0.0, biomes=HERE, radius=0.46, height=0.74), uv='mixed', extrude=0.022, sharp=70, density=0.75)


def toys():
    return [beach_ball(), football(), volleyball(), coconut(), coconut_open(), cooler(), sand_castle()]


run({'praia_toys': (toys, dict(size=1024, over=2))})
