import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['natal']


def lump_of_coal(at, r, m, seed):
    rng = np.random.default_rng(seed)
    o = ico(r, (0, 0, 0), m, sub=1)
    each_vertex(o, lambda v: v * (0.78 + rng.random((len(v), 1)) * 0.42) * np.array([1.0, 0.92, 0.72]))
    uv_meters(o)
    return place(o, at, yaw=rng.uniform(0, 6))


def snow_body(name, radius, squash, m, seed, tris, voxel, clods=26, flat_top=True):
    height = radius * squash * 2
    pad = radius * 1.22
    f = Field((-pad, -0.06, -pad), (pad, height + 0.12, pad), voxel)
    cy = height * 0.47
    f.ell((0, cy, 0), (radius, radius * squash, radius), k=0)
    rng = np.random.default_rng(seed)
    for _ in range(clods):
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        s = radius * rng.uniform(0.12, 0.26)
        f.ell(d * np.array([radius, radius * squash, radius]) * (0.99 - s / radius * 0.80) + np.array([0, cy, 0]), (s, s * 0.8, s), k=radius * 0.09)
    f.noise(radius * 0.055, radius * 0.9, 3, seed)
    f.noise(radius * 0.030, radius * 0.20, 3, seed + 1)
    f.box((0, -0.5, 0), (3, 0.5, 3), 0.0, 0.03, op='cut')
    if flat_top:
        f.box((0, height * 0.955 + 0.5, 0), (3, 0.5, 3), 0.0, 0.05, op='cut')
    return lumpy(f, voxel, m, tris, name)


def snowman_base(m):
    low, high = snow_body('snowman_base', 0.56, 0.90, m, 4, 1000, 0.014)
    return Item('snowman_base', low, high, uv='box', extrude=0.03, sharp=80, density=0.8, **phys(130, 'ball', 'snow', friction=0.8, restitution=0.04, biomes=HERE, radius=0.52))


def twig_arm(side, bark_, seed):
    rng = random.Random(seed)
    s = side
    main = [(s * 0.34, 0.44, 0.0), (s * 0.52, 0.53, -0.03), (s * 0.68, 0.58, 0.01), (s * 0.80, 0.70, -0.02), (s * 0.90, 0.80, -0.01)]
    parts = [pipe(main, 0.013, bark_, 7, smooth_path=3, radii=[0.0165, 0.0135, 0.0125, 0.0095, 0.0045])]
    for t, d, l in ((3, (0.05, 0.14, -0.05), 1.0), (3, (0.15, 0.01, 0.06), 0.9), (2, (0.05, 0.13, 0.07), 0.8), (2, (0.12, -0.05, -0.07), 0.7)):
        a = np.array(main[t])
        d = np.array([d[0] * s, d[1], d[2]]) * l
        parts.append(pipe([tuple(a - d * 0.02), tuple(a + d * 0.5 + np.array([0, 0.012, 0])), tuple(a + d)], 0.006, bark_, 5, smooth_path=2, radii=[0.0085, 0.0062, 0.0025]))
    knots = [ball(0.0175, main[k], bark_, seg=7) for k in (1, 3)]
    return parts + knots


def snowman_torso(m):
    low, high = snow_body('snowman_torso', 0.42, 0.88, m, 9, 900, 0.011)
    bark_ = bark('snow_twig', 'bark_willow', 0.30, '#4a3626', 0.7)
    coal = cast('coal', '#111113', 0.42, 0.0, dirt=0.2, worn=0.10)
    own = twig_arm(1, bark_, 3) + twig_arm(-1, bark_, 8)
    for i, y in enumerate((0.20, 0.35, 0.50)):
        z = 0.42 * math.sqrt(max(0.0, 1 - ((y - 0.347) / 0.37) ** 2))
        own.append(lump_of_coal((0.004 * (-1) ** i, y, -z * 0.985), 0.030, coal, 20 + i))
    return combo('snowman_torso', own, [(low, high)], phys(55, 'ball', 'snow', friction=0.8, restitution=0.04, biomes=HERE, radius=0.385), uv='mixed', extrude=0.02, sharp=80, density=0.9)


def scarf_ring(radius, y, tilt, m, seed, half=(0.040, 0.055), n=36, k=8):
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6, 4)
    pts = np.zeros((n, k, 3))
    for i in range(n):
        a = 2 * math.pi * i / n
        swell = 1 + 0.16 * math.sin(a * 5 + ph[0]) + 0.08 * math.sin(a * 11 + ph[1])
        for j in range(k):
            b = 2 * math.pi * j / k
            r = radius + math.cos(b) * half[0] * swell
            h = y + math.sin(b) * half[1] * (2 - swell) + math.sin(a + ph[2]) * tilt + math.sin(a * 3 + ph[3]) * 0.006
            pts[i, j] = (math.cos(a) * r, h, math.sin(a) * r)
    girth = 2 * math.pi * math.sqrt((half[0] ** 2 + half[1] ** 2) / 2)
    o = grid(pts, m, closed_u=True, closed_v=True, angle=80)
    uv = props_pack.read_uv(o, 'UVMap')
    faces = np.array([p.loop_total for p in o.data.polygons])
    idx = np.repeat(np.arange(len(faces)), faces)
    corner = np.tile(np.array([[0, 0], [1, 0], [1, 1], [0, 1]]), (len(faces), 1))
    i, j = idx // k, idx % k
    uv[:, 0] = (i + corner[:, 0]) / n * 2 * math.pi * radius
    uv[:, 1] = (j + corner[:, 1]) / k * girth
    props_pack.write_uv(o, uv, 'UVMap')
    return lay(outward(o))


def fringe(at, across, down, m, count=7, length=0.055):
    parts = []
    for i in range(count):
        t = (i + 0.5) / count - 0.5
        a = np.array(at) + np.array(across) * t
        b = a + np.array(down) * length + np.array([random.uniform(-0.006, 0.006), 0, random.uniform(-0.006, 0.006)])
        parts.append(pipe([tuple(a), tuple((a + b) / 2 + np.array([0, 0, -0.003])), tuple(b)], 0.0062, m, 5, radii=[0.0045, 0.0072, 0.0035]))
    return parts


def snowman_head(m):
    low, high = snow_body('snowman_head', 0.295, 0.93, m, 14, 800, 0.008, clods=18, flat_top=False)
    coal = cast('coal', '#111113', 0.42, 0.0, dirt=0.2, worn=0.10)
    red, cream = '#7f0f16', '#e9dfca'
    wool = fabric('scarf_wool', stripes(red, cream, 0.062, 0, 0.002), 'knitted_fleece', 0.16, rough=0.96, bump=1.6, dirt=0.35, contrast=1.1)
    tassel = fabric('scarf_tassel', red, 'knitted_fleece', 0.10, rough=0.96, bump=1.2)
    felt = fabric('hat_felt', '#131315', 'caban', 0.34, rough=0.88, bump=0.8, dirt=0.3, contrast=0.8, fade=0.16)
    satin_ = fabric('hat_ribbon', red, 'crepe_satin', 0.12, rough=0.42, bump=0.5, dirt=0.4)
    carrot = plastic('carrot', lambda g: g.mix('#c4500f', '#e98a2c', g.noise(1.0, 4, 0.6, vector=g.stretch(g.loc(), 9, 150, 9), seed=2.0).step(0.35, 0.68)), 0.48, scuff=0.0, dirt=0.35, grain=0.5, fade=0.12)
    cy, R = 0.262, 0.292
    on = lambda x, y, lift=0.0: (x, y, -math.sqrt(max(0.0, (R + lift) ** 2 - x * x - ((y - cy) / 0.93) ** 2)))
    own = []
    for sx in (-1, 1):
        own.append(lump_of_coal(on(sx * 0.092, 0.335, -0.006), 0.031, coal, 40 + sx))
    for i, a in enumerate(np.linspace(-0.62, 0.62, 6)):
        own.append(lump_of_coal(on(math.sin(a) * 0.150, 0.262 - math.cos(a) * 0.098, -0.004), 0.0165, coal, 50 + i))
    own.append(pipe([(0, 0.268, -0.25), (0.002, 0.270, -0.33), (0.008, 0.266, -0.42), (0.018, 0.255, -0.50), (0.022, 0.246, -0.535)], 0.034, carrot, 12, smooth_path=2, radii=[0.037, 0.0345, 0.030, 0.024, 0.017, 0.0105, 0.004]))
    hat = [
        lathe([(0.0, 0.0), (0.150, 0.0), (0.236, 0.010), (0.246, 0.018), (0.244, 0.0255), (0.232, 0.0225), (0.168, 0.0125), (0.1555, 0.018), (0.1525, 0.030), (0.150, 0.15), (0.157, 0.262), (0.1565, 0.272), (0.149, 0.277), (0.08, 0.2745), (0.0, 0.272)], m=felt, seg=30),
        lathe([(0.1528, 0.020), (0.1562, 0.022), (0.1545, 0.070), (0.1512, 0.072)], m=satin_, seg=30)
    ]
    each_vertex(hat[0], lambda v: v + np.stack([0 * v[:, 0], (np.hypot(v[:, 0], v[:, 2]) > 0.2) * 0.010 * np.cos(np.arctan2(v[:, 2], v[:, 0]) * 2), 0 * v[:, 0]], 1))
    for o in hat:
        own.append(place(o, (0.022, 0.488, 0.012), yaw=0.4, pitch=0.05, roll=-0.13))
    own.append(scarf_ring(0.232, 0.060, 0.010, wool, 3))
    own.append(scarf_ring(0.212, 0.122, -0.012, wool, 6, half=(0.036, 0.040)))
    tail = catmull([(-0.085, 0.10, -0.245), (-0.115, 0.055, -0.300), (-0.138, -0.03, -0.345), (-0.152, -0.13, -0.385), (-0.160, -0.215, -0.412)], 3)
    own.append(strip(tail, 0.115, wool, 0.017, 4, cup=0.010, widths=[0.62, 0.92, 1.0, 1.0, 1.02], ups=[(0, 0.35, -1)] * len(tail)))
    own += fringe((-0.161, -0.222, -0.414), (0.112, 0.0, 0.012), (-0.02, -1.0, -0.10), tassel)
    own.append(place(ball(1.0, (0, 0, 0), wool, seg=12, scale=(0.060, 0.050, 0.042)), (-0.088, 0.094, -0.262), yaw=-0.3, roll=0.4))
    return combo('snowman_head', own, [(low, high)], phys(24, 'ball', 'snow', friction=0.8, restitution=0.04, biomes=HERE, radius=0.275), uv='mixed', extrude=0.014, sharp=80, density=1.25)


def snow_ball_giant(m):
    r = 0.9
    f = Field((-1.05, -0.1, -1.05), (1.05, 1.95, 1.05), 0.024)
    f.ell((0, r, 0), (r - 0.02,) * 3, k=0)
    rng = np.random.default_rng(5)
    for _ in range(34):
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        s = rng.uniform(0.10, 0.24)
        f.ell(d * (0.89 - s * 0.80) + np.array([0, r, 0]), (s * 1.3, s, s), k=0.08)
    f.noise(0.045, 0.8, 3, 7)
    f.noise(0.026, 0.18, 3, 8)
    low, high = lumpy(f, 0.024, m, 1300, 'snow_ball_giant')
    return Item('snow_ball_giant', low, high, uv='box', extrude=0.05, sharp=80, density=0.55, **phys(480, 'ball', 'snow', friction=0.8, restitution=0.03, biomes=HERE, radius=0.9, center=(0, 0.9, 0)))


def snow_pin():
    k = 1.1 / 15
    prof = [(0.0, 0.0), (0.93, 0.0), (1.02, 0.09), (1.414, 0.75), (1.72, 1.45), (1.953, 2.25), (2.248, 3.375), (2.3825, 4.5), (2.265, 5.875), (1.8595, 7.25), (1.50, 8.05), (1.2485, 8.625), (0.983, 9.375), (0.898, 10.0), (0.935, 10.875), (1.047, 11.75), (1.16, 12.625), (1.255, 13.35), (1.235, 13.85), (1.08, 14.35), (0.80, 14.72), (0.42, 14.93), (0.0, 15.0)]
    red = lambda g, c: g.mix(c, g.shade('#8a1019', g.noise(24, 5, 0.65, seed=12.0).line(0.2, 0.8, 0.65, 1.35)), ((g.xyz(g.loc())[2] - 0.700).step(-0.0195, -0.0175) * (0.700 - g.xyz(g.loc())[2]).step(-0.0195, -0.0175) + (g.xyz(g.loc())[2] - 0.768).step(-0.0125, -0.0105) * (0.768 - g.xyz(g.loc())[2]).step(-0.0125, -0.0105)).clamp())
    m = ice('pin_ice', '#d3e8ef', '#5f9ab3', 0.10, overlay=red)
    o = lathe([(r * k, y * k) for r, y in prof], m=m, seg=26)
    return Item('snow_pin', o, sharp=70, density=1.0, **phys(16, 'hull', 'glass', friction=0.25, restitution=0.35, biomes=HERE))


def snow_things():
    m = snow('packed_snow')
    return [snowman_base(m), snowman_torso(m), snowman_head(m), snow_ball_giant(m), snow_pin()]


run({'natal_snow': (snow_things, dict(size=1024))})
