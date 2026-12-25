import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['serra']


def split_log(length, r, angle, bark_, core, end, seed, at=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0):
    rng = random.Random(seed)
    n = max(3, int(angle / 0.42))
    arc = [(math.cos(a) * r * rng.uniform(0.95, 1.05), math.sin(a) * r * rng.uniform(0.95, 1.05)) for a in np.linspace(-angle / 2, angle / 2, n + 1)]
    full = angle > 6.2
    ring = arc[:-1] if full else arc + [(-r * 0.10 * rng.uniform(0.6, 1.4), 0.0)]
    k = len(ring)
    zs = [-length / 2, -length / 6, length / 6, length / 2]
    wob = [(rng.uniform(-0.008, 0.008), rng.uniform(-0.008, 0.008), rng.uniform(0.95, 1.05)) for _ in zs]
    rows = [[(x * w[2] + w[0], y * w[2] + w[1], z + rng.uniform(-0.006, 0.006) * (abs(z) > length / 3)) for x, y in ring] for z, w in zip(zs, wob)]
    o_parts = []
    edges = [(j, (j + 1) % k) for j in range(k)]
    barked = edges if full else edges[:k - 2]
    split = [] if full else edges[k - 2:]
    peri = np.concatenate([[0], np.cumsum([math.dist(ring[a], ring[b]) for a, b in edges])])
    off = rng.uniform(0, 5), rng.uniform(0, 5)
    for group, m in ((barked, bark_), (split, core)):
        if not group:
            continue
        bm = bmesh.new()
        layer = bm.loops.layers.uv.new('UVMap')
        vs = {}

        def vert(i, j):
            if (i, j) not in vs:
                vs[i, j] = bm.verts.new(P(*rows[i][j]))
            return vs[i, j]

        for i in range(len(zs) - 1):
            for a, b in group:
                f = bm.faces.new((vert(i, a), vert(i, b), vert(i + 1, b), vert(i + 1, a)))
                for loop, uv in zip(f.loops, ((zs[i], peri[a]), (zs[i], peri[a + 1]), (zs[i + 1], peri[a + 1]), (zs[i + 1], peri[a]))):
                    loop[layer].uv = (uv[0] + off[0], uv[1] + off[1])
        bm.normal_update()
        c = Vector(P(0, 0, 0))
        mid = np.mean([p for r_ in rows for p in r_], axis=0)
        total = sum((f.calc_center_median() - Vector(P(*mid))).dot(f.normal) for f in bm.faces)
        if total < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        o_parts.append(lay(kit.from_bm('side', bm, m, uv=False, angle=75)))
    for i, s in ((0, -1), (len(zs) - 1, 1)):
        bm = bmesh.new()
        layer = bm.loops.layers.uv.new('UVMap')
        f = bm.faces.new([bm.verts.new(P(*p)) for p in rows[i]])
        for loop, (x, y) in zip(f.loops, ring):
            loop[layer].uv = (x, y)
        bm.normal_update()
        if f.normal.dot(Vector(P(0, 0, s))) < 0:
            f.normal_flip()
        o_parts.append(kit.from_bm('end', bm, end, uv=False, angle=None))
    for o in o_parts:
        o.data.attributes['var'].data.foreach_set('value', [rng.random()] * len(o.data.polygons))
    o = join(o_parts, 'log')
    return place(o, at, yaw=yaw, pitch=pitch, roll=roll)


def timber(prefix, r=0.13, tone='#c39a66', char=0.0):
    return bark(f'{prefix}_bark', 'pine_bark', 0.55, '#5c4632' if not char else '#1d1815', 0.9), wood(f'{prefix}_core', 'rough_wood', 0.6, tone if not char else '#2a211b', 1.1, worn=0.3, dirt=0.4, rough=0.8, bump=1.6), rings(f'{prefix}_end', tone if not char else '#33281f', (0, 0), r, cracks=0.7)


def charred(name, tex='pine_bark', size=0.55, color='#6d523a', reach=0.21, turn_=True):
    g = Graph(name)
    c, r, n, _ = g.tex(tex, size, turn_, 2.4)
    c = g.shade(color, g.relative(c, tex, 1.1))
    c = g.shade(c, (g.var() - 0.5) * 0.35 + 1)
    x, y, z = g.xyz(g.loc())
    d = g.math('SQRT', x * x + y * y) + (g.noise(9, 4, 0.6, seed=2.0) - 0.5) * 0.20
    burn = d.step(reach + 0.05, reach - 0.03)
    warp = g.vmath('ADD', g.loc(), g.vmath('SCALE', g.noise(20, 3, 0.6, seed=4.0, color=True), scale=0.03))
    gap = g.cells(46, warp, 'DISTANCE_TO_EDGE').step(0.0, 0.10)
    ashy = g.noise(24, 5, 0.65, seed=6.0).step(0.50, 0.72)
    coal = g.mix('#0a0908', '#1f1b19', gap)
    coal = g.mix(coal, '#8a8580', ashy * 0.55)
    c = g.mix(c, coal, burn)
    c = g.mix(c, '#0e0b08', g.grime(0.4, 0.08, 9) * 0.6)
    n = g.bump(gap * burn, 0.007, 1.0, n)
    return g.finish(c, g.lerp((r * 0.4 + 0.55).clamp(), 0.88, burn), 0.0, n)


def fire_logs():
    low, high = scan('stone_fire_pit', tris=2300)
    bark_, core, end = charred('fire_bark'), charred('fire_core', 'rough_wood', 0.6, '#b08a5a', 0.24), charred('fire_end', 'rough_wood', 0.35, '#b98f5e', 0.24)
    own = []
    n = 6
    for i in range(n):
        a = i * 2 * math.pi / n + 0.35 + 0.13 * (-1) ** i
        rr = 0.265
        o = split_log(0.66 - 0.06 * (i % 2), 0.070 - 0.007 * (i % 3), 6.283 if i % 2 else 3.7, bark_, core, end, 30 + i)
        place(o, (0, 0, 0), pitch=0.0, roll=i * 1.3)
        place(o, (math.cos(a) * rr, 0.320 + 0.012 * (i % 3), math.sin(a) * rr), yaw=-a + math.pi / 2, pitch=0.60 + 0.05 * (i % 2))
        own.append(o)
    ash = snow('fire_ash', '#7b756f', '#1c1917', 0.96, 1.4, 0.4)
    bed = grid([[(math.cos(a) * r, 0.118 + 0.05 * (1 - r / 0.42) ** 1.0 + 0.012 * math.sin(a * 5 + r * 20), math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 15)[:-1]] for r in (0.42, 0.28, 0.14, 0.02)], ash, closed_v=True, angle=80)
    own.append(up_facing(bed))
    return combo('fire_pit_logs', own, [(low, high)], phys(330, 'cylinder', 'stone', dynamic=False, friction=0.85, biomes=['serra', 'natal', 'praia'], radius=0.72, height=0.36, flame=[0, 0.34, 0]), uv='mixed', extrude=0.02, density=0.9)


def up_facing(o):
    total = sum(p.normal.z * p.area for p in o.data.polygons)
    return flip(o) if total < 0 else o


def axe_stump():
    low, high = scan('wooden_axe', tris=1100)
    bark_ = bark('stump_bark', 'pine_bark', 0.6, '#5a4430', 1.3)
    f = Field((-0.42, -0.06, -0.42), (0.42, 0.56, 0.42), 0.0105)
    n = 9
    rng = np.random.default_rng(3)
    for i in range(12):
        y0, y1 = i / 12 * 0.40, (i + 1) / 12 * 0.40
        w = lambda y: 0.215 + 0.075 * max(0, 1 - y / 0.16) ** 2
        f.cone((0, y0, 0), (0, y1, 0), w(y0), w(y1), 0.0)
    f.box((0, 0.43 + 0.25, 0), (1, 0.25, 1), 0.0, 0.004, op='cut')
    f.box((0, -0.5, 0), (3, 0.5, 3), 0.0, 0.01, op='cut')
    for i in range(6):
        a = i * 1.05 + rng.uniform(-0.2, 0.2)
        f.cone((math.cos(a) * 0.20, 0.10, math.sin(a) * 0.20), (math.cos(a) * 0.35, -0.01, math.sin(a) * 0.35), 0.075, 0.035, 0.06)
    f.box((0, -0.5, 0), (3, 0.5, 3), 0.0, 0.01, op='cut')
    f.noise(0.018, 0.16, 3, 9)
    body = relax(f.mesh('stump_high', bark_), 1)
    cut_top(body, 0.4295)
    top_m = rings('stump_top', '#c7a06d', (0, 0), 0.225, cracks=0.9)
    rim = rim_of(body, 0.405)
    disc = [[(math.cos(a) * rim(a) * k, 0.4300 + 0.0025 * math.sin(a * 3 + k * 7) * (k < 0.99), math.sin(a) * rim(a) * k) for a in np.linspace(0, 2 * math.pi, 41)[:-1]] for k in (1.0, 0.85, 0.52, 0.22, 0.012)]
    top = up_facing(grid(disc, top_m, closed_v=True, uvs=[[(p[0], -p[2]) for p in row] for row in disc], angle=80))
    uv_shell(body)
    stump_low = body.copy()
    stump_low.data = body.data.copy()
    bpy.context.scene.collection.objects.link(stump_low)
    decimate(stump_low, 760)
    lid = [[(math.cos(a) * rim(a) * k, 0.4300, math.sin(a) * rim(a) * k) for a in np.linspace(0, 2 * math.pi, 25)[:-1]] for k in (1.0, 0.012)]
    top_low = up_facing(grid(lid, top_m, closed_v=True, uvs=[[(p[0], -p[2]) for p in row] for row in lid], angle=80))
    lo, hi = bounds([high])
    edge = Vector(P(0, float(lo[1]) + 0.54, float(hi[2])))
    aim = Matrix.Translation(P(-0.055, 0.388, 0.015)) @ Matrix.Rotation(-1.15, 4, 'Z') @ Matrix.Rotation(0.10, 4, 'Y') @ Matrix.Rotation(math.radians(122), 4, 'X') @ Matrix.Translation(-edge)
    for o in (low, high):
        o.data.transform(aim)
    return low, high, stump_low, top_low, body, top


def rim_of(o, y, steps=48):
    co = np.empty(len(o.data.vertices) * 3, 'f4')
    o.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    co = co[(co[:, 2] > y)]
    ang = np.arctan2(-co[:, 1], co[:, 0]) % (2 * math.pi)
    r = np.hypot(co[:, 0], co[:, 1])
    slot = (ang / (2 * math.pi) * steps).astype(int) % steps
    top = np.array([r[slot == i].max() if (slot == i).any() else np.nan for i in range(steps)])
    top = np.where(np.isnan(top), np.nanmean(top), top)
    return lambda a: float(np.interp((a % (2 * math.pi)) / (2 * math.pi) * steps - 0.5, np.arange(-1, steps + 1), np.concatenate([[top[-1]], top, [top[0]]]))) + 0.003


def cut_top(o, y):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > y - 0.001], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    return o


def uv_shell(o):
    me = o.data
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    vi = np.empty(len(me.loops), 'i4')
    me.loops.foreach_get('vertex_index', vi)
    p = co[vi]
    ang = np.arctan2(p[:, 1], p[:, 0])
    starts = np.array([q.loop_start for q in me.polygons])
    totals = np.array([q.loop_total for q in me.polygons])
    base = np.repeat(ang[starts], totals)
    ang = np.where(ang - base > math.pi, ang - 2 * math.pi, np.where(base - ang > math.pi, ang + 2 * math.pi, ang))
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    me.uv_layers[0].data.foreach_set('uv', np.stack([p[:, 2], ang * 0.24], 1).astype('f4').ravel())
    return o


def stump_with_axe():
    low, high, stump_low, top_low, body, top = axe_stump()
    own_high = [body, top, high]
    item = Item('axe_stump', [stump_low, top_low, low], join(own_high, 'axe_stump_high'), uv='smart', extrude=0.014, sharp=60, density=1.1, **phys(75, 'cylinder', 'wood', dynamic=False, friction=0.8, biomes=HERE, radius=0.25, height=0.43))
    return item


def picnic():
    return scanned('wooden_picnic_table', 'wooden_picnic_table', phys(85, 'box', 'wood', friction=0.7, biomes=['serra', 'lucas']), tris=2600, extrude=0.006, density=0.8)


def lantern():
    return scanned('camp_lantern', 'Lantern_01', phys(1.4, 'cylinder', 'metal', friction=0.5, restitution=0.15, biomes=['serra', 'natal', 'praia']), tris=2600, extrude=0.003, density=2.0, glows={'Lantern_01_glass': 'window_warm'})


def tyre_stack():
    out_low, out_high = [], []
    y = 0.0
    for i, (dx, dz, tilt, yaw) in enumerate(((0.0, 0.0, 0.0, 0.2), (0.025, -0.018, 0.012, 1.4), (-0.022, 0.020, -0.018, 2.9), (0.012, 0.028, 0.020, 4.1))):
        low, high = scan('old_tyre', tris=760, turn=Matrix.Rotation(math.pi / 2, 4, 'X'))
        for o in (low, high):
            place(o, (dx, y, dz), yaw=yaw, roll=tilt)
        out_low.append(low)
        out_high.append(high)
        y += 0.158
    return Item('tyre_stack', out_low, join(out_high, 'tyre_stack_high'), uv='keep', extrude=0.010, sharp=50, density=1.0, **phys(34, 'cylinder', 'plastic', friction=0.9, restitution=0.35, biomes=['serra', 'praia', 'lucas'], radius=0.31, height=0.64))


def tyre():
    return scanned('old_tyre', 'old_tyre', phys(8.5, 'cylinder', 'plastic', friction=0.9, restitution=0.45, biomes=['serra', 'praia', 'lucas'], axis='z'), tris=900, extrude=0.010)


def straw_side(name):
    g = Graph(name)
    x, y, _ = g.xyz(g.uv(1.0))
    total = None
    for k, (ang, w) in enumerate(((0.0, 0.42), (0.22, 0.30), (-0.30, 0.28))):
        ca, sa = math.cos(ang), math.sin(ang)
        u, v = x * ca + y * sa, y * ca - x * sa
        v = v + (g.noise(4.0, 2, 0.5, vector=g.vec(u, v, k * 3.1), seed=11.0 + k) - 0.5) * 0.10
        n = g.noise(1.0, 3, 0.72, vector=g.vec(u * 7, v * 210, k * 5.0), seed=2.0 + k)
        total = n * w if total is None else total + n * w
    chaff = g.noise(85, 4, 0.7, seed=6.0)
    big = g.noise(3.0, 5, 0.6, seed=8.0)
    t = total + (chaff - 0.5) * 0.22 + (big - 0.5) * 0.30
    c = g.ramp(t, [(0.30, '#35260f'), (0.44, '#8c6b32'), (0.55, '#c6a159'), (0.70, '#efdca4')])
    c = g.mix(c, '#8f8a72', big.step(0.52, 0.74) * 0.30)
    c = g.mix(c, '#2d210f', g.grime(0.45, 0.05, 9) * 0.6)
    return g.finish(c, 0.95, 0.0, g.bump(total + chaff * 0.25, 0.030, 1.0))


def straw_end(name):
    g = Graph(name)
    x, y, _ = g.xyz(g.uv(1.0))
    d = g.math('SQRT', x * x + y * y)
    ang = g.math('ARCTAN2', y, x)
    lump = g.noise(5.5, 5, 0.62, vector=g.vec(x, y, 0.0), seed=1.0)
    sp = d * 13 + ang / (2 * math.pi) + (lump - 0.5) * 3.4
    swirl = g.math('PINGPONG', sp, 0.5) * 2
    fib = g.noise(1.0, 4, 0.75, vector=g.vec(ang * 9, d * 120 + (lump - 0.5) * 30, 0.0), seed=2.0)
    cut_ = g.noise(115, 5, 0.75, seed=3.0)
    tuft = g.noise(26, 5, 0.7, seed=5.0)
    t = swirl * 0.045 + fib * 0.38 + cut_ * 0.34 + tuft * 0.30
    c = g.ramp(t, [(0.34, '#35260f'), (0.46, '#85642d'), (0.57, '#bf9a52'), (0.70, '#ead79c')])
    c = g.mix(c, '#7d7258', lump.step(0.50, 0.72) * 0.35)
    c = g.mix(c, '#2d210f', g.grime(0.5, 0.08, 9) * 0.5)
    return g.finish(c, 0.95, 0.0, g.bump(swirl * 0.16 + fib * 0.6 + cut_ * 0.55 + tuft * 0.7, 0.034, 1.0))


def hay_bale():
    straw = straw_side('hay_side')
    twine = rope('hay_twine', '#d8c79c', 2, 0.012, 0.004)
    end = straw_end('hay_end')
    R, W = 0.62, 1.20
    n = 36
    rng = np.random.default_rng(5)
    bump_ = rng.uniform(-0.012, 0.012, n)

    def shell(rows, count, amp):
        pts = []
        for x_, k in rows:
            pts.append([(x_, R + math.sin(a) * R * k * (1 + amp[i % len(amp)]), math.cos(a) * R * k * (1 + amp[i % len(amp)])) for i, a in enumerate(np.linspace(0, 2 * math.pi, count + 1)[:-1])])
        return pts

    flat_ = lambda pts: [[(q[0], q[1] if q[1] > 0.014 else 0.0 + max(0.0, q[1]) * 0.3, q[2]) for q in row] for row in pts]
    body = flat_(shell([(-W / 2, 0.965), (-W / 2 + 0.035, 0.995), (-W / 4, 1.0), (0, 1.004), (W / 4, 1.0), (W / 2 - 0.035, 0.995), (W / 2, 0.965)], n, bump_))
    arc = [2 * math.pi * R * j / n for j in range(n + 1)]
    o = outward(grid(body, straw, closed_v=True, uvs=None, angle=70))
    uv = props_pack.read_uv(o, 'UVMap')
    props_pack.write_uv(o, uv[:, ::-1], 'UVMap')
    lay(o)
    parts = [o]
    for sx in (-1, 1):
        cap = flat_(shell([(sx * W / 2, 0.965), (sx * (W / 2 - 0.012), 0.70), (sx * (W / 2 + 0.006), 0.38), (sx * (W / 2 - 0.004), 0.02)], n, bump_))
        q = grid(cap, end, closed_v=True, uvs=[[(p[2] * sx, p[1] - R) for p in row] for row in cap], angle=80)
        if sum(p.normal.x * p.area for p in q.data.polygons) * sx < 0:
            flip(q)
        parts.append(q)
    for x_ in (-0.46, -0.30, -0.14, 0.02, 0.17, 0.33, 0.47):
        path = [(x_ + 0.01 * math.sin(i), R + math.sin(a) * R * (1.008 + bump_[i % n]), math.cos(a) * R * (1.008 + bump_[i % n])) for i, a in enumerate(np.linspace(0, 2 * math.pi, n + 1)[:-1])]
        path = [(p[0], max(p[1], 0.003), p[2]) for p in path]
        parts.append(chunk(pipe(path, 0.0055, twine, 3, closed=True), 1.0))
    return Item('hay_bale', parts, sharp=70, density=0.95, **phys(230, 'cylinder', 'soft', friction=0.85, restitution=0.05, biomes=HERE, axis='x', radius=0.62, length=1.2, center=(0, 0.62, 0)))


def log_pile():
    bark_, core, end = timber('pile', 0.115)
    rng = random.Random(8)
    parts = []
    stake = wood('pile_stake', 'rough_wood', 0.7, '#8a6c4a', 1.0, worn=0.4, dirt=0.6, rough=0.85, bump=1.5)
    rows, step_ = 5, 0.198
    k = 0
    for row in range(rows):
        count = 8 - (row % 2)
        for i in range(count):
            x = (i - (count - 1) / 2) * 0.215 + rng.uniform(-0.010, 0.010)
            y = 0.150 + row * 0.176
            shape = rng.random()
            r = rng.uniform(0.100, 0.118)
            angle = 6.283 if shape < 0.55 else (3.3 if shape < 0.8 else 2.1)
            o = split_log(0.52, r if angle > 6 else r * 1.30, angle, bark_, core, end, 100 + k)
            if angle < 6:
                place(o, (0, 0, 0), roll=rng.choice((math.pi / 2, -math.pi / 2, 0.4, 2.6)))
                lo, hi = bounds([o])
                place(o, (-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, 0))
            else:
                place(o, (0, 0, 0), roll=rng.uniform(0, 6))
            parts.append(place(o, (x, y, rng.uniform(-0.02, 0.02)), yaw=rng.uniform(-0.03, 0.03) + (math.pi if k % 2 else 0)))
            k += 1
    for z in (-0.15, 0.15):
        parts.append(beam((-0.93, 0.024, z), (0.93, 0.024, z), 0.075, 0.048, stake, bevel=0.006))
    for sx in (-1, 1):
        for z in (-0.15, 0.15):
            parts.append(beam((sx * 0.875, 0.0, z), (sx * 0.915, 1.08, z), 0.060, 0.060, stake, bevel=0.007))
    return Item('log_pile', parts, sharp=50, density=1.0, **phys(260, 'box', 'wood', dynamic=False, friction=0.8, biomes=['serra', 'natal'], box=(1.90, 1.05, 0.54)))


def camp():
    return [fire_logs(), stump_with_axe(), picnic(), lantern()]


def farm():
    return [tyre_stack(), tyre(), hay_bale(), log_pile()]


run({
    'serra_camp': (camp, dict(size=1024)),
    'serra_farm': (farm, dict(size=1024))
})
