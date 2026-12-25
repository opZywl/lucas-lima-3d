import openvdb

from praia_things import *


def lattice(ix, iy, iz, seed):
    with np.errstate(over='ignore'):
        h = ix.astype('i8').astype('u4') * np.uint32(374761393) + iy.astype('i8').astype('u4') * np.uint32(668265263) + iz.astype('i8').astype('u4') * np.uint32(2246822519) + np.uint32((seed * 3266489917) & 0xffffffff)
        h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
        h ^= h >> np.uint32(16)
    return h.astype('f4') / 4294967295.0


def hum(x, y, z, size, seed=0, octaves=3):
    total, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        k = 2 ** o / size
        p = [q * k + 17.3 * o for q in (x, y, z)]
        i = [np.floor(q) for q in p]
        f = [q - n for q, n in zip(p, i)]
        f = [q * q * (3 - 2 * q) for q in f]
        v = 0.0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (f[0] if a else 1 - f[0]) * (f[1] if b else 1 - f[1]) * (f[2] if c else 1 - f[2])
                    v = v + w * lattice(i[0] + a, i[1] + b, i[2] + c, seed + o * 7)
        total = total + amp * (v * 2 - 1)
        norm += amp
        amp *= 0.5
    return total / norm


def cracks(x, z, size, seed=0):
    px, pz = x / size, z / size
    ix, iz = np.floor(px), np.floor(pz)
    near, second, pick = np.full(px.shape, 9.0, 'f4'), np.full(px.shape, 9.0, 'f4'), np.zeros(px.shape, 'f4')
    zero = np.zeros_like(ix)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            cx, cz = ix + a, iz + b
            jx, jz = lattice(cx, zero, cz, seed), lattice(cx, zero + 5, cz, seed)
            d = np.hypot(cx + 0.15 + 0.7 * jx - px, cz + 0.15 + 0.7 * jz - pz)
            closer = d < near
            second = np.where(closer, near, np.minimum(second, d))
            pick = np.where(closer, lattice(cx, zero + 11, cz, seed), pick)
            near = np.where(closer, d, near)
    return (second - near) * size, pick


def beds(level, thin, thick, seed):
    r = np.random.default_rng(seed)
    edges = [-60.0]
    while edges[-1] < 60:
        edges.append(edges[-1] + r.uniform(thin, thick))
    edges = np.array(edges, 'f4')
    at = np.clip(np.searchsorted(edges, level) - 1, 0, len(edges) - 2)
    low, high = edges[at], edges[at + 1]
    return at, (level - low) / (high - low), r.random(len(edges)).astype('f4')[at]


def weather(d, x, y, z, size=1.0, seed=0, dip=(0.05, 0.03), ledge=0.2, block=0.16, grit=0.1):
    level = y + dip[0] * x + dip[1] * z + hum(x, y * 0.3, z, 9 * size, seed + 1, 2) * 0.5 * size
    at, u, hard = beds(level, 0.42 * size, 1.15 * size, seed + 2)
    joint = np.exp(-((np.minimum(u, 1 - u)) / 0.1) ** 2)
    bend = hum(x, y, z, 2.6 * size, seed + 3, 2) * 0.7 * size
    edge, pick = cracks(x + bend + 0.5 * size * np.sin(at * 1.7), z - bend + 0.5 * size * np.cos(at * 2.3), 1.7 * size, seed + 4)
    groove = np.exp(-(edge / (0.13 * size)) ** 2)
    slope = (u - 0.5) * 0.16 * size
    return d - (hard - 0.45) * 2 * ledge * size + joint * 0.13 * size - (pick - 0.5) * 2 * block * size + groove * 0.16 * size + slope + hum(x, y, z, 1.3 * size, seed + 5, 3) * grit * size


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def hull_of(fn, lo, hi, voxel, tris):
    n = [int(math.ceil((h - l) / voxel)) + 1 for l, h in zip(lo, hi)]
    axes = [l + voxel * np.arange(k, dtype='f4') for l, k in zip(lo, n)]
    x, y, z = np.meshgrid(*axes, indexing='ij')
    field = np.asarray(fn(x, y, z), 'f4')
    limit = voxel * 3
    grid = openvdb.FloatGrid(limit)
    grid.copyFromArray(np.clip(field, -limit, limit))
    points, triangles, quads = grid.convertToPolygons(0.0, 0.0)
    points = np.asarray(points, 'f4') * voxel + np.array(lo, 'f4')
    quads = np.asarray(quads, 'i4').reshape(-1, 4)
    faces = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]], np.asarray(triangles, 'i4').reshape(-1, 3)])
    a, b, c = (points[faces[:, i]] for i in range(3))
    if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0:
        faces = faces[:, ::-1]
    label = np.arange(len(points))
    for _ in range(300):
        before = label.copy()
        low = label[faces].min(1)
        for i in range(3):
            np.minimum.at(label, faces[:, i], low)
        label = label[label]
        if (label == before).all():
            break
    main = np.bincount(label[faces[:, 0]]).argmax()
    faces = faces[label[faces[:, 0]] == main]
    return thin(points, faces, tris)


def thin(points, faces, tris):
    used, back = np.unique(faces.ravel(), return_inverse=True)
    points, faces = points[used], back.reshape(-1, 3)
    me = bpy.data.meshes.new('bruta')
    me.vertices.add(len(points))
    me.vertices.foreach_set('co', points.astype('f4').ravel())
    me.loops.add(len(faces) * 3)
    me.loops.foreach_set('vertex_index', faces.astype('i4').ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', np.arange(len(faces), dtype='i4') * 3)
    me.update(calc_edges=True)
    o = bpy.data.objects.new('bruta', me)
    bpy.context.scene.collection.objects.link(o)
    if len(faces) > tris:
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio = tris / len(faces)
        apply(o)
    me = o.data
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    tri = np.empty(len(me.loop_triangles) * 3, 'i4')
    me.loop_triangles.foreach_get('vertices', tri)
    bpy.data.objects.remove(o)
    return co.reshape(-1, 3), tri.reshape(-1, 3)


def lump(x, y, z, at, rx, rz, h, turn=0.0, power=2.6, tilt=(0.0, 0.0), waist=0.86, foot=1.16, soft=0.25):
    cs, sn = math.cos(turn), math.sin(turn)
    px, pz = (x - at[0]) * cs - (z - at[1]) * sn, (x - at[0]) * sn + (z - at[1]) * cs
    t = np.clip(y / h, -0.4, 1.1)
    wide = np.interp(t, [-0.4, 0.0, 0.2, 0.62, 0.9, 1.1], [foot * 1.1, foot, 1.0, waist, waist * 1.03, waist * 0.92])
    q = (np.abs(px / (rx * wide)) ** power + np.abs(pz / (rz * wide)) ** power) ** (1 / power)
    side = (q - 1) * min(rx, rz) * 0.95
    top = y - h - tilt[0] * px - tilt[1] * pz
    return -melt(-side, -top, soft)


def crag(lumps, size, seed, voxel=0.15, tris=1200, ledge=0.2, block=0.16):
    reach = max(max(abs(p[0][0]) + p[1], abs(p[0][1]) + p[1], abs(p[0][1]) + p[2]) for p in lumps) * 1.35 + 0.6
    tall = max(p[3] for p in lumps) * 1.25 + 0.6

    def field(x, y, z):
        d = None
        for p in lumps:
            q = lump(x, y, z, *p)
            d = q if d is None else melt(d, q, 0.3)
        return weather(d, x, y, z, size, seed, ledge=ledge, block=block)
    return hull_of(field, (-reach, -0.9, -reach), (reach, tall, reach), voxel, tris)


def crown(points, x, z, r=0.8):
    d = np.hypot(points[:, 0] - x, points[:, 2] - z)
    near = points[d < r]
    return float(near[:, 1].max()) if len(near) else None


ROCKS = {
    'rocha_longa': ([((-1.5, 0.1), 2.5, 1.7, 1.75, 0.2, 2.8, (0.05, -0.08)), ((1.5, -0.25), 2.1, 1.5, 2.5, -0.35, 2.5, (-0.1, 0.06)), ((0.4, 1.35), 1.7, 1.0, 0.95, 0.5, 2.4, (0.0, -0.12))], 0.72, 3, 1300),
    'rocha_alta': ([((0.0, 0.0), 2.0, 1.75, 3.5, 0.3, 2.5, (0.36, -0.14), 0.6, 1.22, 0.9), ((-1.5, 0.5), 1.5, 1.35, 2.15, -0.2, 2.5, (0.24, 0.12), 0.68, 1.2, 0.7), ((1.55, 0.8), 1.3, 1.15, 1.2, 0.6, 2.4, (-0.12, 0.0), 0.76, 1.16, 0.5)], 0.86, 8, 1400),
    'rocha_baixa': ([((0.0, 0.0), 1.5, 1.1, 0.95, 0.4, 2.5, (0.08, 0.05)), ((1.25, 0.8), 0.8, 0.7, 0.55, 0.0, 2.3), ((-1.3, -0.5), 0.7, 0.6, 0.42, 0.2, 2.3)], 0.42, 14, 620),
}


def models(b):
    b.rocks = {}
    for name, (lumps, size, seed, tris) in ROCKS.items():
        points, faces = crag(lumps, size, seed, 0.13 if tris > 700 else 0.09, tris)
        b.rocks[name] = points
        b.model(name, lambda c: c.solid(points, faces), reach=None if tris > 700 else 240, seed=seed)


def rock(b, name, x, z, yaw=0.0, scale=1.0, sink=0.25, green=(), solid=True):
    y = b.lowest(x, z, 1.4 * scale) - sink * scale
    b.place(name, (x, y, z), yaw, scale, b.rng.uniform(0.94, 1.05))
    points = b.rocks[name]
    cs, sn = math.cos(yaw), math.sin(yaw)
    for kind, px, pz, size in green:
        top = crown(points, px, pz, 0.5)
        if top is not None:
            b.plant(kind, x + (px * cs + pz * sn) * scale, z + (-px * sn + pz * cs) * scale, None, size, 1.0, y + (top - 0.12) * scale)
    if solid:
        half = np.abs(points[points[:, 1] > 0.3]).max(0)
        b.collider('box', (x, y + half[1] * scale * 0.42, z), half=(half[0] * scale * 0.82, half[1] * scale * 0.42, half[2] * scale * 0.78), yaw=yaw, surface='stone')


def arch(b):
    s = b.road.at_x(-128.0)
    cx, cz = b.road.flat(s)
    tx, tz = b.road.dir(s)
    along, across = np.array([tx, 0, tz]), np.array([-tz, 0, tx])
    base = b.ground(cx, cz)

    def field(u, y, v):
        sway = hum(u, y * 0.5, v, 11, 5, 2)
        uu, vv = u + sway * 1.1, v + hum(u + 40, y * 0.5, v, 9, 6, 2) * 1.0
        roof = 14.6 - 0.010 * (uu + 4.5) ** 2 - 2.3 * smoothstep(9.0, 15.5, uu) - 3.4 * smoothstep(-13, -20, uu) - 3.0 * smoothstep(14.5, 19.5, uu)
        thick = np.interp(y, [-4, 0, 3, 8, 11.5, 14, 16], [6.2, 5.3, 4.2, 3.3, 3.5, 4.0, 3.7]) * (1 + 0.20 * smoothstep(9, 17, np.abs(uu))) + 0.9 * smoothstep(-9, -14, uu)
        wall = np.abs(vv) - thick
        ends = np.abs(uu + 1.0) - 19.2 - 0.25 * (4 - np.clip(y, -4, 12)) * 0.6
        body = -melt(-melt_max(wall, y - roof), -ends, 0.6)
        lean = uu + 0.25 + 0.06 * (y - 4)
        high = np.maximum(y - 3.6, 0) / 6.1
        hole = (np.sqrt((lean / 8.1) ** 2 + high ** 2) - 1) * 6.6
        hole = np.where(y < 3.6, np.abs(lean) - 8.1 - 0.05 * (3.6 - y), hole)
        flare = 0.16 * np.abs(vv)
        body = melt_max(body, -(hole - flare * 0.5) + 0.0)
        return weather(body, u, y, v, 2.5, 21, (0.10, -0.05), 0.24, 0.24, 0.1)
    points, faces = hull_of(field, (-23.5, -4.0, -8.5), (22.5, 17.5, 8.5), 0.3, 9600)
    world = np.array([cx, base, cz]) + points[:, :1] * across + points[:, 2:] * along + points[:, 1:2] * np.array([0, 1.0, 0])
    if np.cross(across, (0, 1, 0)) @ along < 0:
        faces = faces[:, ::-1]
    c = b.clay('arco de pedra', 101)
    c.solid(world, faces)
    at = lambda u, y, v=0.0: np.array([cx, base + y, cz]) + across * u + along * v
    turn = heading(tx, tz)
    for u, h, w in ((-13.2, 9.0, 4.6), (13.4, 8.0, 4.4)):
        p = at(u, 0)
        b.collider('box', (p[0], base + h / 2 - 1, p[2]), half=(w, h / 2, 4.3), yaw=turn, surface='stone')
    for i, (u, v, kind, scale) in enumerate(((-10, 1.5, 'bush_a', 1.3), (-5, -1.4, 'fern', 1.8), (-1, 1.2, 'bush_flower', 1.4), (3, -0.8, 'grass_tuft', 1.8), (6, 1.3, 'fern', 1.9), (9.5, -1.0, 'bush_b', 1.2), (-14, -1.8, 'palm_c', 0.7), (-15.5, 1.6, 'agave', 1.5), (12.5, 0.6, 'palm_c', 0.62), (14.8, -1.2, 'agave', 1.3), (-7.5, 0.4, 'grass_tuft', 1.9), (1.2, -1.7, 'fern', 1.6))):
        p = at(u, 0, v)
        top = crown(world, p[0], p[2], 0.9)
        if top and top > base + 5:
            b.plant(kind, float(p[0]), float(p[2]), None, scale, 1.0, top - 0.2)
        del i
    for u, v, kind, scale in ((21.0, 4.5, 'bush_flower', 1.3), (-21, 5, 'bush_flower', 1.3), (-9.8, 6.6, 'agave', 1.1), (10.6, 7.0, 'agave', 1.2), (-10.2, -6.8, 'fern', 1.7), (11.0, -6.6, 'bush_a', 1.0), (14.5, 8.2, 'palm_c', 0.9), (-15.5, -8.2, 'palm_c', 0.95)):
        p = at(u, 0, v)
        b.plant(kind, float(p[0]), float(p[2]), None, scale)
    board(b, at, across, along, world, base)
    r = b.rng
    for u, v, name, size in ((-9.9, 5.6, 'rocha_baixa', 0.9), (10.4, -5.9, 'rocha_baixa', 1.0), (17.8, 6.2, 'rocha_baixa', 1.5), (-18.8, -6.2, 'rocha_baixa', 1.6)):
        p = at(u, 0, v)
        rock(b, name, float(p[0]), float(p[2]), r.uniform(0, TAU), size, 0.2, solid=False)
    p = at(23.5, 0, -1.5)
    b.point('spark', (float(p[0]), b.ground(p[0], p[2]) + 0.1, float(p[2])))
    top = crown(world, *at(1.0, 0)[[0, 2]], 1.0)
    b.point('perch', tuple(at(1.0, top - base + 0.05)), 0)


def melt_max(a, b, k=0.5):
    return -melt(-a, -b, k)


def board(b, at, across, along, world, base):
    c = b.clay('arco placa', 102)
    roof = min(p[1] for p in world if abs((p - at(0, 0)) @ across) < 1.6 and abs((p - at(0, 0)) @ along) < 2 and p[1] > base + 6) - base
    y = roof - 2.05
    out = unit(across)
    basis = np.stack([out, (0, 1, 0), np.cross(out, (0, 1, 0))], 1)
    c.log(at(-3.4, y + 1.0), at(3.4, y + 1.0), 0.17, 0.15, TIMBER, 9, 3, bow=0.015)
    for u in (-2.6, 2.6):
        c.rope([at(u, roof + 0.7), at(u, y + 1.02)], 0.055)
        c.lashing(at(u, y + 1.0), out, 0.34, 0.34, 5, 0.034)
        c.rope([at(u * 0.86, y + 0.98), at(u * 0.86, y + 0.42)], 0.042)
    shape = [(-2.75, -0.62), (-1.2, -0.76), (0.2, -0.7), (1.5, -0.78), (2.7, -0.6), (3.0, -0.05), (2.72, 0.55), (1.3, 0.66), (-0.4, 0.6), (-1.5, 0.68), (-2.72, 0.56), (-2.98, 0.0)]
    c.slab(shape, 0.2, 'planks_blue', 0.04, basis, at(0, y - 0.12))
    rim = [at(px * 1.0, y - 0.12 + py) for px, py in shape]
    c.tube(rim, 0.085, TIMBER, 5, closed=True)
    for s in (-1, 1):
        front = heading(*(along * s)[[0, 2]])
        b.text('BEACH||PRAIA', tuple(at(0, y - 0.16, s * 0.125)), front, 1.05, '#fbf6ea', width=4.9)
    for s in (-1, 1):
        p = at(s * 3.2, y + 0.55)
        c.tube([p + (0, 0.36, 0), p], 0.016, IRON, 4)
        b.place('lanterna', tuple(p), 0, 1.5)
