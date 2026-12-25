import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['natal']
SPRIGS = {1: (0.285, 0.215), 2: (0.235, 0.115), 3: (0.270, 0.200)}


def shoots(kind):
    rng = np.random.default_rng(kind)
    if kind == 2:
        out = [((0.0, 0.0), (0.205, 0.004))]
        for i, t in enumerate(np.linspace(0.12, 0.66, 5)):
            s = 1 if i % 2 else -1
            a = s * rng.uniform(0.55, 0.75)
            L = 0.055 * (1.05 - t)
            out.append(((0.205 * t, 0.004 * t), (0.205 * t + math.cos(a) * L, math.sin(a) * L)))
        return out
    L0 = 0.245 if kind == 1 else 0.230
    out = [((0.0, 0.0), (L0, rng.uniform(-0.008, 0.008)))]
    for i, t in enumerate(np.linspace(0.08, 0.80, 11)):
        s = 1 if i % 2 else -1
        a = s * rng.uniform(0.62, 0.86)
        L = (0.128 * (1 - t) + 0.026) * rng.uniform(0.86, 1.1)
        out.append(((L0 * t, 0.0), (L0 * t + math.cos(a) * L, math.sin(a) * L)))
    return out


def needles(kind, m, stem):
    rng = np.random.default_rng(10 + kind)
    verts, faces, var, tip = [], [], [], []
    rods = []
    for (a, b) in shoots(kind):
        a, b = np.array([a[0], 0.0, a[1]]), np.array([b[0], 0.0, b[1]])
        d = b - a
        L = float(np.linalg.norm(d))
        d /= L
        side = np.cross(d, [0, 1.0, 0])
        rods.append(rod(tuple(a), tuple(b), 0.0022, stem, 6, r2=0.0010))
        n = int(L * (1500 if kind != 3 else 1700))
        for k in range(n):
            t = (k + rng.random()) / n
            roll = k * 2.399 + rng.uniform(-0.3, 0.3)
            out = side * math.cos(roll) + np.array([0, 1.0, 0]) * math.sin(roll) * 0.62
            lean = rng.uniform(0.62, 0.95) * (1 - 0.45 * t ** 4)
            u = d * math.cos(lean) + out * math.sin(lean)
            u /= np.linalg.norm(u)
            ln = rng.uniform(0.016, 0.022) * (1 - 0.35 * t ** 5)
            p = a + d * L * t
            q = p + u * ln + np.array([0, 0.0015, 0])
            w = np.cross(u, [0.2, 1.0, 0.1])
            w /= np.linalg.norm(w)
            h = np.cross(u, w)
            r = 0.00092
            i = len(verts)
            verts += [p + w * r, p - w * r * 0.6 + h * r, p - w * r * 0.6 - h * r, p + u * ln * 0.7 + w * r * 0.8, p + u * ln * 0.7 - w * r * 0.5 + h * r * 0.8, p + u * ln * 0.7 - w * r * 0.5 - h * r * 0.8, q]
            faces += [(i, i + 1, i + 4, i + 3), (i + 1, i + 2, i + 5, i + 4), (i + 2, i, i + 3, i + 5), (i + 3, i + 4, i + 6), (i + 4, i + 5, i + 6), (i + 5, i + 3, i + 6)]
            v = float(rng.random())
            var += [v] * 6
            tip += [t] * 6
    me = bpy.data.meshes.new('needles')
    me.from_pydata([tuple(P(*v)) for v in verts], [], faces)
    o = kit.obj('needles', me, m, uv=False, angle=None)
    o.data.attributes['var'].data.foreach_set('value', var)
    a = o.data.attributes.new('tip', 'FLOAT', 'FACE')
    a.data.foreach_set('value', tip)
    return join([outward(o)] + rods, f'sprig_{kind}_high')


def needle_mat(name, dark, light, young, value=1.0):
    g = Graph(name)
    v = g.var()
    t = g.attr('tip')
    c = g.mix(dark, light, v ** 1.4)
    c = g.mix(c, young, t.step(0.80, 1.0) * 0.55)
    c = g.mix(c, '#7a5a34', v.step(0.965, 0.975) * 0.8)
    c = g.hsv(c, 0.5, 1.0, g.noise(14, 3, 0.5, seed=2.0).line(0.2, 0.8, 0.75, 1.2) * value)
    occ = g.ao(0.02).line(0.15, 0.85, 0.30, 1.0)
    return g.finish(g.shade(c, occ), 0.52, 0.0, None, occ)


def templates():
    bright = needle_mat('needle_bright', '#15301a', '#3f6330', '#7d9a4c')
    dim = needle_mat('needle_dim', '#0a180d', '#1a3018', '#2a4020', 0.75)
    stem = bark('sprig_stem', 'bark_willow', 0.1, '#5a4024', 0.4)
    out = []
    for k, (w, h) in SPRIGS.items():
        high = needles(k, dim if k == 3 else bright, stem)
        quad = grid([[(x, 0.0, z) for z in (-h / 2, h / 2)] for x in (-0.012, w - 0.012)], bright, uvs=[[(x, z) for z in (-h / 2, h / 2)] for x in (-0.012, w - 0.012)])
        if quad.data.polygons[0].normal.z < 0:
            flip(quad)
        out.append(Item(f'sprig_{k}', lay(quad), high, uv='keep', density=4.6, extrude=0.045, ghost=k, weighted=False))
    return out


def card(kind, at, forward, normal, scale=1.0, curl=0.0, cup=0.0):
    w, h = SPRIGS[kind]
    f = np.array(forward, float)
    f /= np.linalg.norm(f)
    n = np.array(normal, float)
    n -= f * (n @ f)
    n /= np.linalg.norm(n)
    s = np.cross(f, n)
    pts, uvs = [], []
    for x in np.linspace(-0.012, w - 0.012, 3):
        t = max(0.0, x / w)
        row, ruv = [], []
        for z in (-h / 2, 0.0, h / 2):
            p = np.array(at) + (f * x + s * z + n * (curl * t * t * w + cup * (abs(z) / (h / 2)) * h * 0.5)) * scale
            row.append(tuple(p))
            ruv.append((x, z))
        pts.append(row)
        uvs.append(ruv)
    return pts, uvs, kind


def foliage(cards, m):
    verts, faces, uvs, kinds = [], [], [], []
    for pts, uv, kind in cards:
        i = len(verts)
        nu, nv = len(pts), len(pts[0])
        verts += [tuple(P(*p)) for row in pts for p in row]
        flat = [q for row in uv for q in row]
        for a in range(nu - 1):
            for b in range(nv - 1):
                q = (a * nv + b, a * nv + b + 1, (a + 1) * nv + b + 1, (a + 1) * nv + b)
                faces.append(tuple(i + k for k in q))
                uvs += [flat[k] for k in q]
                kinds.append(kind)
    me = bpy.data.meshes.new('foliage')
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', np.array(uvs, 'f4').ravel())
    a = me.attributes.new('sprig', 'INT', 'FACE')
    a.data.foreach_set('value', kinds)
    o = _plain('foliage', me, m)
    return o


def _plain(name, me, m):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o


def mini_bauble(at, r, m, cap):
    o = [ball(r, (0, 0, 0), m, seg=12), cyl(r * 0.24, r * 0.26, (0, r * 0.94, 0), cap, seg=8)]
    return [place(x, at, pitch=random.uniform(-0.4, 0.4), roll=random.uniform(-0.4, 0.4)) for x in o]


def balls():
    red = coated('ball_red', '#8f0d15', 0.10, 0.55, chips=0.0, rust=0, dirt=0.2, grain=0.03)
    gold_ = coated('ball_gold', '#c49642', 0.20, 0.95, chips=0.0, rust=0, dirt=0.25, grain=0.06)
    black = coated('ball_black', '#0f0f12', 0.12, 0.2, chips=0.0, rust=0, dirt=0.15, grain=0.03)
    ivory = coated('ball_ivory', '#e9e0cc', 0.24, 0.1, chips=0.0, rust=0, dirt=0.3, grain=0.05)
    return red, gold_, black, ivory


def wreath():
    rng = np.random.default_rng(3)
    red, gold_, black, ivory = balls()
    R, cy = 0.355, 0.535
    cards = []
    steps = 30
    for i in range(steps):
        a = 2 * math.pi * i / steps + rng.uniform(-0.05, 0.05)
        radial = np.array([math.cos(a), math.sin(a), 0.0])
        flow = np.array([-math.sin(a), math.cos(a), 0.0])
        front = np.array([0, 0, -1.0])
        for lane, (dr, dz, flare, kind, s) in enumerate(((0.035, 0.012, 0.62, 3, 0.98), (-0.035, 0.012, -0.62, 3, 0.90), (0.030, -0.030, 0.44, 1, 0.95), (-0.030, -0.030, -0.46, 1, 0.86), (0.0, -0.062, rng.uniform(-0.2, 0.2), 1 if i % 2 else 2, 0.88))):
            f = flow * math.cos(flare + rng.uniform(-0.14, 0.14)) + radial * math.sin(flare + rng.uniform(-0.14, 0.14))
            f = f + front * rng.uniform(0.04, 0.26) * (0.3 if lane < 2 else 1)
            n = front + radial * (dr * 7 + rng.uniform(-0.25, 0.25)) + flow * rng.uniform(-0.25, 0.25)
            at = radial * (R + dr) + np.array([0, cy, dz]) - flow * 0.05
            cards.append(card(kind, at, f, n, s * rng.uniform(0.92, 1.08), curl=-rng.uniform(0.0, 0.22), cup=-rng.uniform(0.05, 0.25)))
    dark = fabric('wreath_core', '#101a0f', 'pine_bark', 0.2, contrast=0.8, dirt=0.4)
    core = pipe([(math.cos(a) * R, cy + math.sin(a) * R, 0.02) for a in np.linspace(0, 2 * math.pi, 25)[:-1]], 0.048, dark, 7, closed=True)
    parts = [core]
    satin_ = fabric('greens_satin', '#850e15', 'crepe_satin', 0.12, rough=0.36, bump=0.5, dirt=0.45)
    ribbon = bow(0.165, 0.062, satin_, 4, 0, seed=21)
    parts.append(place(ribbon, (0.0, cy - R - 0.010, -0.118), pitch=-math.pi / 2 + 0.12))
    for sx, l, sw in ((-1, 0.27, 0.10), (1, 0.30, 0.085)):
        tail = catmull([(sx * 0.008, cy - R - 0.010, -0.122), (sx * 0.045, cy - R - 0.07, -0.142), (sx * sw * 0.85, cy - R - l * 0.38 - 0.03, -0.122), (sx * sw * 1.15, cy - R - 0.155, -0.138), (sx * sw * 1.45, max(0.012, cy - R - 0.175), -0.150)], 3)
        parts.append(strip(tail, 0.060, satin_, 0.0014, 4, cup=0.006, ups=[(0, 0, -1)] * len(tail), widths=[0.4, 0.9, 1.0, 1.0, 1.0], notch=0.025))
    for i, (a, dr, r, m) in enumerate(((0.35, 0.01, 0.042, gold_), (0.95, -0.03, 0.034, red), (1.55, 0.03, 0.046, black), (2.15, -0.02, 0.036, gold_), (2.75, 0.02, 0.043, red), (3.45, -0.01, 0.036, ivory), (5.95, 0.0, 0.037, ivory), (4.05, 0.035, 0.040, black), (5.40, 0.03, 0.040, red))):
        parts += mini_bauble((math.cos(a) * (R + dr), cy + math.sin(a) * (R + dr), -0.108), r, m, gold_)
    lamp = glow('bulb_warm')
    lights = []
    for i in range(22):
        a = 2 * math.pi * (i + 0.5) / 22
        dr = (0.075, -0.06, 0.02)[i % 3]
        lights.append(ico(0.0095, (math.cos(a) * (R + dr), cy + math.sin(a) * (R + dr), -0.105 - 0.012 * (i % 2)), lamp, sub=0, scale=(1, 1.3, 1)))
    return Item('wreath', parts + lights, sharp=60, late=foliage(cards, dark), **phys(2.4, 'cylinder', 'soft', dynamic=False, friction=0.7, biomes=HERE, axis='z'))


def garland():
    rng = np.random.default_rng(8)
    red, gold_, black, ivory = balls()
    curve = lambda x: 0.16 + 0.27 * x * x
    cards = []
    steps = 44
    for i in range(steps):
        x = -1 + 2 * (i + 0.5) / steps
        t = np.array([1.0, 0.54 * x, 0.0])
        t /= np.linalg.norm(t)
        up = np.array([-t[1], t[0], 0.0])
        z = np.array([0, 0, 1.0])
        base = np.array([x, curve(x), 0.0])
        for lane in range(4):
            a = lane * math.pi / 2 + i * 0.9 + rng.uniform(-0.3, 0.3)
            out = up * math.sin(a) + z * math.cos(a)
            kind = 3 if lane == 0 else (1 if lane != 2 else 2)
            r = 0.012 if kind == 3 else 0.030
            f = t * math.cos(0.55) + out * math.sin(0.55) * rng.uniform(0.7, 1.1)
            n = out - t * 0.35 + np.cross(t, out) * rng.uniform(-0.5, 0.5)
            cards.append(card(kind, base + out * r - t * 0.075, f, n, rng.uniform(0.62, 0.78), curl=-rng.uniform(0, 0.2), cup=-rng.uniform(0.05, 0.3)))
    dark = fabric('wreath_core', '#101a0f', 'pine_bark', 0.2, contrast=0.8, dirt=0.4)
    parts = [pipe([(x, curve(x), 0) for x in np.linspace(-1, 1, 15)], 0.026, dark, 6)]
    for x, m, r in ((-0.80, red, 0.036), (-0.42, gold_, 0.030), (-0.08, black, 0.038), (0.30, ivory, 0.030), (0.66, red, 0.034), (0.90, gold_, 0.028)):
        parts += mini_bauble((x, curve(x) - 0.062, -0.052), r, m, gold_)
    lamp = glow('bulb_warm')
    lights = [ico(0.0085, (x, curve(x) + 0.045 * math.sin(i * 2.1), -0.074 - 0.014 * math.cos(i * 1.3)), lamp, sub=0, scale=(1, 1.3, 1)) for i, x in enumerate(np.linspace(-0.96, 0.96, 20))]
    return Item('fir_garland', parts + lights, sharp=60, late=foliage(cards, dark), **phys(2.0, 'box', 'soft', dynamic=False, friction=0.7, biomes=HERE))


def giant_bauble(name, m, cap, ring, seg=26):
    r = 0.35
    pts = [(math.sin(a) * r, r - math.cos(a) * r) for a in np.linspace(0, math.pi - 0.20, 17)]
    o = lathe([(0.0, 0.0)] + pts[1:], m=m, seg=seg)
    neck = [(0.066, 0.690), (0.076, 0.694), (0.079, 0.706), (0.077, 0.752), (0.071, 0.764), (0.030, 0.768), (0.0, 0.769)]
    crown = lathe(neck, m=cap, seg=20)
    each_vertex(crown, lambda v: v * np.stack([1 + 0.035 * np.sign(np.cos(np.arctan2(v[:, 2], v[:, 0]) * 10)) * (v[:, 1] < 0.72), np.ones(len(v)), 1 + 0.035 * np.sign(np.cos(np.arctan2(v[:, 2], v[:, 0]) * 10)) * (v[:, 1] < 0.72)], 1))
    loop = pipe([(math.cos(a) * 0.036, 0.794 + math.sin(a) * 0.040, 0) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], 0.0062, ring, 6, closed=True)
    return Item(name, [o, crown, loop], sharp=50, density=1.0, **phys(4.0, 'ball', 'glass', friction=0.35, restitution=0.45, biomes=HERE, radius=0.35, center=(0, 0.35, 0)))


def big_baubles():
    cap = coated('cap_gold', '#c59a48', 0.30, 0.95, chips=0.12, rust=0, dirt=0.4, grain=0.1, bare='#7d6236')
    flake = lambda base: (lambda g: g.hsv(base, 0.5, 1.0, g.split(g.cells(900, None, 'F1', 'Color'))[0].line(0, 1, 0.7, 1.35)))
    a = coated('giant_red', flake('#8f0c15'), 0.07, 0.45, chips=0.06, rust=0, dirt=0.25, grain=0.02, bare='#c9b48a')

    def frost(g):
        z = g.xyz(g.loc())[2]
        x, y, _ = g.xyz(g.loc())
        ang = g.math('ARCTAN2', y, x)
        zig = g.math('PINGPONG', ang * 0.35 * 6 / math.pi + 10, 0.35) * 0.30
        t = z - 0.35 + zig - 0.05
        line = lambda c, w: g.math('ABSOLUTE', t - c).step(w + 0.0022, w)
        k = (line(0.0, 0.012) + line(0.052, 0.0045) + line(-0.052, 0.0045) + line(0.080, 0.002) + line(-0.080, 0.002)).clamp()
        return g.mix('#c0913c', '#f1e8d4', k)

    b = coated('giant_gold', frost, 0.24, 0.85, chips=0.05, rust=0, dirt=0.3, grain=0.12, bare='#7d6236')

    def meridian(g):
        x, y, z = g.xyz(g.loc())
        ang = g.math('ARCTAN2', y, x)
        r = g.math('SQRT', x * x + y * y)
        d = g.math('PINGPONG', ang + 20, math.pi / 9) * r
        wide = d.step(0.0165, 0.0145)
        belt = g.math('ABSOLUTE', z - 0.35)
        gold_ = belt.step(0.046, 0.044)
        inner = belt.step(0.034, 0.032)
        c = g.mix('#101013', '#ece4d3', wide)
        c = g.mix(c, '#b98d3f', gold_)
        return g.mix(c, '#101013', inner)

    c = coated('giant_black', meridian, 0.11, 0.05, chips=0.05, rust=0, dirt=0.25, grain=0.03, bare='#8d8578')
    return [giant_bauble('bauble_a', a, cap, cap), giant_bauble('bauble_b', b, cap, cap), giant_bauble('bauble_c', c, cap, cap)]


def greens():
    return templates() + [wreath(), garland()] + big_baubles()


run({'natal_greens': (greens, dict(size=1024, over=2, samples=12))})
