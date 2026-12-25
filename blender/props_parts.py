import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_sdf import *
from props_mats import *


def soften(o, width, segments=2, angle=30):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    kit._bevel(bm, width, segments, angle)
    bm.to_mesh(o.data)
    bm.free()
    uv_meters(o)
    return o


def strip(path, width, m, thickness=0.0012, across=2, cup=0.0, widths=None, ups=None, ripple=None, notch=0.0, name='strip', twist=None):
    p = np.array(path, float)
    n = len(p)
    t = np.gradient(p, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    if ups is None:
        up = np.array([0, 1.0, 0]) if abs(t[0][1]) < 0.9 else np.array([0, 0, 1.0])
        ups = []
        for i in range(n):
            up = up - t[i] * (up @ t[i])
            up /= max(np.linalg.norm(up), 1e-9)
            ups.append(up)
    ups = np.array(ups, float)
    side = np.cross(t, ups)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    if twist is not None:
        a = np.asarray(twist)[:, None]
        side, ups = side * np.cos(a) + ups * np.sin(a), ups * np.cos(a) - side * np.sin(a)
    w = np.full(n, width) if widths is None else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(widths)), widths) * width
    s = np.linspace(-1, 1, across + 1)
    pts = np.zeros((n, across + 1, 3))
    for j, v in enumerate(s):
        lift = cup * v * v
        if ripple is not None:
            lift = lift + ripple(np.linspace(0, 1, n), v)
        pts[:, j] = p + side * (v * w / 2)[:, None] + ups * np.broadcast_to(lift, (n,))[:, None]
    if notch:
        for j, v in enumerate(s):
            pts[-1, j] -= t[-1] * notch * (1 - abs(v))
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    uvs = [[(length[i], v * w[i] / 2) for v in s] for i in range(n)]
    o = grid(pts, m, name=name, uvs=uvs, angle=55)
    if thickness:
        thicken(o, thickness, width * 1.06)
        smooth(o, 55)
    return lay(o)


def thicken(o, thickness, shift):
    n = len(o.data.polygons)
    modifier(o, 'SOLIDIFY', thickness=thickness, offset=0.0)
    apply(o)
    me = o.data
    uv = props_pack.read_uv(o, 'UVMap')
    totals = np.array([p.loop_total for p in me.polygons])
    face = np.repeat(np.arange(len(totals)), totals)
    uv[(face >= n) & (face < 2 * n), 1] += shift
    props_pack.write_uv(o, uv, 'UVMap')
    return o


def loop_path(L, H, per=2):
    pts = [(0, 0.010), (0.26 * L, 0.50 * H), (0.62 * L, 0.98 * H), (0.92 * L, 0.88 * H), (1.0 * L, 0.48 * H), (0.84 * L, 0.13 * H), (0.42 * L, 0.03 * H), (0, 0.004)]
    return catmull([(u, v, 0) for u, v in pts], per)


def bow(size, width, m, loops=4, tails=2, at=(0, 0, 0), yaw=0.0, droop=0.0, seed=0, tail_length=1.0, thickness=0.0012):
    rng = random.Random(seed)
    parts = []
    layers = [(1.0, 1.0, 0.0)] if loops == 2 else [(1.0, 0.92, 0.0), (0.72, 1.25, 0.95)] if loops == 4 else [(1.0, 0.80, 0.0), (0.88, 1.15, 1.05), (0.55, 1.35, 0.52)]
    for scale, high, turn_ in layers:
        for k in range(2):
            L = size * scale * rng.uniform(0.94, 1.06)
            H = size * 0.56 * scale * high * rng.uniform(0.92, 1.08)
            path = loop_path(L, H)
            fold = rng.uniform(0.7, 1.3)
            lean = rng.uniform(0.16, 0.34) * rng.choice((-1, 1))
            o = strip(path, width * 1.22, m, thickness, 4, cup=-width * 0.13, widths=[0.26, 0.74, 1.0, 1.06, 1.06, 1.0, 0.74, 0.26],
                      ripple=lambda t, v, f=fold: np.sin(v * 5.0 + 0.6 * f) * width * 0.11 * f * (np.abs(t - 0.5) * 2) ** 1.3 + np.sin(t * 9 + v * 2) * width * 0.03)
            place(o, (0, 0, 0), pitch=lean)
            place(o, (0, 0, 0), yaw=turn_ + k * math.pi + rng.uniform(-0.12, 0.12))
            parts.append(o)
    for k in range(tails):
        L = size * 1.25 * tail_length * rng.uniform(0.9, 1.1)
        a = [(0, 0.004, 0), (0.28 * L, 0.030 * size / 0.2, 0.02 * L), (0.58 * L, 0.012, -0.03 * L), (0.82 * L, 0.028 * size / 0.2, 0.015 * L), (L, 0.006, 0.0)]
        o = strip(catmull(a, 2), width, m, thickness, 4, widths=[0.36, 0.85, 1.0, 1.0, 1.0], cup=width * 0.05, notch=width * 0.42)
        place(o, (0, 0, 0), yaw=0.75 + k * (math.pi - 0.35) + rng.uniform(-0.15, 0.15))
        parts.append(o)
    knot = ball(1.0, (0, 0, 0), m, seg=12, scale=(width * 0.40, width * 0.34, width * 0.46))
    each_vertex(knot, lambda v: v * (1 + 0.10 * np.sin(np.arctan2(v[:, 1], v[:, 2]) * 4)[:, None]))
    uv_meters(knot)
    place(knot, (0, width * 0.24, 0))
    parts.append(knot)
    o = join(parts, 'bow')
    return place(o, at, yaw=yaw)


def around(w, h, d, off, axis, r=0.007, seg=3):
    a, b = ((w if axis == 'x' else d) / 2 + off, h + off)
    pts = []
    for cu, cv, a0 in ((a - r, off * 0 + r - off, -90), (a - r, b - r, 0), (-a + r, b - r, 90), (-a + r, r - off, 180)):
        for t in np.linspace(a0, a0 + 90, seg):
            pts.append((cu + r * math.cos(math.radians(t)), cv + r * math.sin(math.radians(t))))
    return [((u, v, 0) if axis == 'x' else (0, v, u)) for u, v in pts]


def band(w, h, d, axis, width, m, at=0.0, thick=0.0022):
    path = around(w, h, d, 0.0006, axis)
    n = len(path)
    p = np.array(path)
    c = np.array([0, h / 2, 0])
    out = around(w, h, d, thick, axis)
    q = np.array(out)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new('UVMap')
    side = np.array([0, 0, 1.0]) if axis == 'x' else np.array([1.0, 0, 0])
    rows = []
    for i in range(n):
        rows.append([bm.verts.new(P(*(v + side * (s * width / 2 + at)))) for v, s in ((p[i], -1), (q[i], -0.96), (q[i], 0.96), (p[i], 1))])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([q, q[:1]]), axis=0), axis=1))])
    for i in range(n):
        a, b = rows[i], rows[(i + 1) % n]
        for j in range(3):
            f = bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
            v = (-width / 2, -width / 2 * 0.96, width / 2 * 0.96, width / 2)
            for loop, uv in zip(f.loops, ((s[i], v[j]), (s[i], v[j + 1]), (s[i + 1], v[j + 1]), (s[i + 1], v[j]))):
                loop[layer].uv = uv
    bm.normal_update()
    if sum((f.calc_center_median() - Vector(P(*c))).dot(f.normal) for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return lay(kit.from_bm('band', bm, m, uv=False, angle=40))


def bar(path, width, height, m, bevel=0.003, closed=False, name='bar'):
    prof = [(-width / 2, -height / 2), (width / 2, -height / 2), (width / 2, height / 2), (-width / 2, height / 2)]
    if bevel:
        b = bevel
        prof = [(-width / 2 + b, -height / 2), (width / 2 - b, -height / 2), (width / 2, -height / 2 + b), (width / 2, height / 2 - b), (width / 2 - b, height / 2), (-width / 2 + b, height / 2), (-width / 2, height / 2 - b), (-width / 2, -height / 2 + b)]
    p = np.array(path, float)
    n, k = len(p), len(prof)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new('UVMap')
    rows, s = [], [0.0]
    pts = [P(*v) for v in p]
    ref = None
    for i in range(n):
        a, b = pts[(i - 1) % n] if closed or i else pts[i], pts[(i + 1) % n] if closed or i < n - 1 else pts[i]
        t = (b - a).normalized()
        side = t.cross(Vector((0, 0, 1)))
        if side.length < 1e-3:
            side = ref or Vector((1, 0, 0))
        side.normalize()
        if ref and side.dot(ref) < 0:
            side = -side
        ref = side
        up = side.cross(t).normalized()
        rows.append([bm.verts.new(pts[i] + side * x + up * y) for x, y in prof])
        if i:
            s.append(s[-1] + (pts[i] - pts[i - 1]).length)
    edge = np.concatenate([[0], np.cumsum([math.dist(prof[j], prof[(j + 1) % k]) for j in range(k)])])
    off = random.uniform(0, 5), random.uniform(0, 5)
    for i in range(n if closed else n - 1):
        a, b = rows[i], rows[(i + 1) % n]
        s1 = s[i + 1] if i + 1 < n else s[i] + (pts[0] - pts[i]).length
        for j in range(k):
            f = bm.faces.new((a[j], a[(j + 1) % k], b[(j + 1) % k], b[j]))
            for loop, uv in zip(f.loops, ((s[i], edge[j]), (s[i], edge[j + 1]), (s1, edge[j + 1]), (s1, edge[j]))):
                loop[layer].uv = (uv[0] + off[0], uv[1] + off[1])
    if not closed:
        for ring in (rows[0][::-1], rows[-1]):
            f = bm.faces.new(ring)
            for loop, (x, y) in zip(f.loops, prof[::-1] if ring is not rows[-1] else prof):
                loop[layer].uv = (x + off[0], y + off[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return lay(kit.from_bm(name, bm, m, uv=False, angle=40))


def screw(at, m, r=0.006, axis='y', h=0.003):
    o = cyl(r, h, (0, 0, 0), m, seg=8, bevel=h * 0.35)
    if axis == 'z':
        return place(o, at, pitch=math.pi / 2)
    if axis == '-z':
        return place(o, at, pitch=-math.pi / 2)
    if axis == 'x':
        return place(o, at, roll=math.pi / 2)
    if axis == '-x':
        return place(o, at, roll=-math.pi / 2)
    return place(o, at)


def lumpy(shape, voxel, m, tris, name, sink=0.0, extra=None):
    high = relax(shape.mesh(f'{name}_high', m), 1)
    low = high.copy()
    low.data = high.data.copy()
    bpy.context.scene.collection.objects.link(low)
    decimate(low, tris)
    return low, high
