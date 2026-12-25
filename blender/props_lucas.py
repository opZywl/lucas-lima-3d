import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_mats import *

HERE = ['lucas']


def rounded(w, h, r, seg=4):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for a in np.linspace(a0, a0 + 90, seg):
            pts.append((cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))))
    return pts


def bench_modern():
    stone = granite('bench_stone', True)
    side = granite('bench_stone_side', False, '#101011', honed=0.42)
    metal_ = steel('bench_steel', '#b9babd', 0.26, axis=0, streak=0.7)
    led = glow('led_white')
    parts = []
    slab = box((2.4, 0.085, 0.5), (0, 0.375, 0), stone, bevel=0)
    kit_bevel(slab, 0.007, 3)
    slab.data.materials.append(side)
    for f in slab.data.polygons:
        f.material_index = 0 if abs(f.normal.z) > 0.8 else 1
    parts.append(slab)
    for z in (-0.2508, 0.2508):
        parts.append(box((2.386, 0.007, 0.004), (0, 0.414, z), metal_, bevel=0.0012))
    for x in (-0.82, 0.82):
        w, h, t, d = 0.42, 0.36, 0.012, 0.09
        ring = [(0, -w / 2 + 0.03, 0), (0, w / 2 - 0.03, 0)]
        path = []
        for cz, cy, a0 in ((w / 2 - 0.035, 0.035, -90), (w / 2 - 0.035, h - 0.035, 0), (-w / 2 + 0.035, h - 0.035, 90), (-w / 2 + 0.035, 0.035, 180)):
            for a in np.linspace(a0, a0 + 90, 5):
                path.append((cz + 0.035 * math.cos(math.radians(a)), cy + 0.035 * math.sin(math.radians(a))))
        bm = bmesh.new()
        rows = []
        for cz, cy in path:
            n = np.array([cz, cy - h / 2])
            inner = (cz * (1 - 2 * t / w), h / 2 + (cy - h / 2) * (1 - 2 * t / h))
            rows.append([bm.verts.new(P(x + sx * d / 2, y, z)) for sx, (z, y) in ((-1, (cz, cy)), (1, (cz, cy)), (1, inner), (-1, inner))])
        k = len(rows)
        for i in range(k):
            a, b = rows[i], rows[(i + 1) % k]
            for j in range(4):
                bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        frame = kit.from_bm('frame', bm, metal_, angle=40)
        kit_bevel(frame, 0.0016, 1, 50)
        parts.append(frame)
        parts.append(box((d + 0.03, 0.014, 0.3), (x, 0.361, 0), metal_, bevel=0.002))
        for fz in (-0.15, 0.15):
            parts.append(cyl(0.022, 0.006, (x, -0.0005, fz), rubber('bench_foot'), seg=14))
    parts.append(box((1.5, 0.03, 0.05), (0, 0.345, 0), metal_, bevel=0.002))
    parts.append(box((1.5, 0.004, 0.022), (0, 0.341, 0), led, bevel=0))
    for z in (-0.232, 0.232):
        parts.append(box((2.24, 0.009, 0.012), (0, 0.3672, z), led, bevel=0))
    return Item('bench_modern', parts, **phys(420, 'box', 'stone', dynamic=False, friction=0.6, biomes=HERE))


def kit_bevel(o, width, segments=2, angle=30):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    kit._bevel(bm, width, segments, angle)
    bm.to_mesh(o.data)
    bm.free()
    uv_meters(o)
    return o


def lamp_post():
    paint = coated('lamp_paint', '#111112', 0.4, 0.35, chips=0.18, rust=0.2, dirt=0.18, low=0.1)
    bolt = steel('lamp_bolt', '#96948f', 0.35, dirt=0.6)
    led = glow('led_white')
    parts = [plank((0.26, 0.014, 0.26), (0, 0, 0), paint, bevel=0.002), plank((0.15, 0.045, 0.15), (0, 0.013, 0), paint, bevel=0.006, segments=2)]
    H, A, R = 6.0, 1.35, 0.11
    path = [(0, 0.02, 0, 0.1), (0, 1.0, 0, 0.096), (0, 2.6, 0, 0.09), (0, 4.4, 0, 0.082), (0, H - R - 0.036, 0, 0.074)]
    for a in np.linspace(12, 90, 6):
        path.append((0, H - 0.036 - R + R * math.sin(math.radians(a)), -R + R * math.cos(math.radians(a)), 0.072))
    path += [(0, H - 0.036, -0.6, 0.066), (0, H - 0.036, -A, 0.056)]
    prof = rounded(1, 1, 0.16, 3)
    bm = bmesh.new()
    rows = []
    for i, (x, y, z, w) in enumerate(path):
        a = path[max(i - 1, 0)]
        b = path[min(i + 1, len(path) - 1)]
        t = Vector((0, b[1] - a[1], b[2] - a[2])).normalized()
        n = Vector((0, -t.z, t.y))
        rows.append([bm.verts.new(P(x + px * w, y + n.y * py * w, z + n.z * py * w)) for px, py in prof])
    k = len(prof)
    layer = bm.loops.layers.uv.new('UVMap')
    edge = np.concatenate([[0], np.cumsum([math.dist(prof[j], prof[(j + 1) % k]) for j in range(k)])])
    along = np.concatenate([[0], np.cumsum([math.dist(path[i][:3], path[i + 1][:3]) for i in range(len(path) - 1)])])
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        shift = 20.0 * min(i, 4) if i < len(rows) - 2 else 200.0
        for j in range(k):
            f = bm.faces.new((a[j], a[(j + 1) % k], b[(j + 1) % k], b[j]))
            for loop, (u, v, w) in zip(f.loops, ((along[i], edge[j], path[i][3]), (along[i], edge[j + 1], path[i][3]), (along[i + 1], edge[j + 1], path[i + 1][3]), (along[i + 1], edge[j], path[i + 1][3]))):
                loop[layer].uv = (u + shift, v * w)
    for ring in (rows[0], rows[-1]):
        f = bm.faces.new(ring)
        for loop, (px, py) in zip(f.loops, prof):
            loop[layer].uv = (px * 0.1 - 40, py * 0.1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(lay(kit.from_bm('pole', bm, paint, uv=False, angle=50)))
    parts.append(box((0.026, 0.006, A - 0.24), (0, H - 0.036 - 0.0335, -(A + 0.16) / 2), led, bevel=0))
    parts.append(box((0.026, 1.7, 0.006), (0, H - 0.18 - 1.7, -0.0395), led, bevel=0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            parts.append(cyl(0.013, 0.012, (sx * 0.1, 0.014, sz * 0.1), bolt, seg=6, bevel=0.0015, yaw=random.random()))
    parts.append(plank((0.062, 0.3, 0.004), (0, 0.62, 0.0485), paint, bevel=0.0015))
    return Item('lamp_post', parts, density=0.55, **phys(95, 'cylinder', 'metal', dynamic=False, radius=0.06, biomes=HERE))


def tripod():
    alu = coated('tripod_black', '#17171a', 0.38, 0.55, chips=0.3, rust=0.05, dirt=0.2)
    grey = steel('tripod_tube', '#5e6064', 0.33, streak=0.35)
    soft = rubber('tripod_rubber', '#141414', 0.75)
    knob = plastic('tripod_knob', '#1a1a1b', 0.5, scuff=0.3)
    top, foot, R = 1.12, 0.0, 0.47
    parts = [cyl(0.042, 0.075, (0, top - 0.045, 0), alu, seg=20, bevel=0.005), rod((0, 0.72, 0), (0, 1.36, 0), 0.0125, grey, 14), cyl(0.024, 0.03, (0, top + 0.03, 0), knob, seg=14, bevel=0.003), cyl(0.014, 0.012, (0, 0.71, 0), soft, seg=12, bevel=0.002)]
    for i in range(3):
        a = math.pi / 2 + i * 2 * math.pi / 3
        dx, dz = math.cos(a), math.sin(a)
        p = lambda t: (dx * (0.045 + (R - 0.045) * t), (top - 0.012) + (0.022 - (top - 0.012)) * t, dz * (0.045 + (R - 0.045) * t))
        parts.append(rod(p(0.0), p(0.42), 0.0145, alu, 12))
        parts.append(rod(p(0.40), p(0.72), 0.0118, grey, 12))
        parts.append(rod(p(0.70), p(0.985), 0.0092, grey, 10))
        for t, r in ((0.40, 0.019), (0.70, 0.0165)):
            parts.append(rod(p(t - 0.022), p(t + 0.018), r, knob, 12, bevel=0.002))
            q = p(t)
            parts.append(box((0.012, 0.034, 0.016), (q[0] + dx * 0.02, q[1] - 0.012, q[2] + dz * 0.02), knob, bevel=0.003, yaw=-a))
        parts.append(rod(p(0.96), p(1.0), 0.0135, soft, 12, r2=0.017, bevel=0.002))
        hinge = p(0.0)
        parts.append(box((0.03, 0.034, 0.03), (hinge[0], hinge[1] - 0.02, hinge[2]), alu, bevel=0.004, yaw=-a))
        m = p(0.33)
        parts.append(beam((0, 0.80, 0), (m[0], m[1], m[2]), 0.012, 0.005, alu, bevel=0.001))
    parts.append(cyl(0.021, 0.022, (0, 0.79, 0), alu, seg=14, bevel=0.002))
    parts.append(cyl(0.027, 0.05, (0, 1.36, 0), alu, seg=20, bevel=0.004))
    parts.append(rod((-0.034, 1.425, 0), (0.034, 1.425, 0), 0.022, alu, 16, bevel=0.003))
    parts.append(box((0.055, 0.012, 0.062), (0, 1.447, 0), alu, bevel=0.003))
    parts.append(pipe([(0.02, 1.415, 0.02), (0.03, 1.39, 0.09), (0.04, 1.34, 0.2)], 0.0055, grey, 8, smooth_path=4))
    parts.append(rod((0.036, 1.358, 0.158), (0.046, 1.31, 0.262), 0.0105, soft, 12, bevel=0.003))
    parts.append(rod((-0.034, 1.42, 0), (-0.056, 1.42, 0), 0.0125, knob, 10, bevel=0.002))
    low, high = scan('Camera_01', skip=['strap'], remove=['Camera_01_strap'], tris=1700, turn=Matrix.Rotation(math.pi, 4, 'Z'), swap={'Camera_01_lens': lambda: flat('lens_dark', '#07070a', 0.09)})
    for o in (low, high):
        place(o, (0, 1.459, 0))
    return combo('camera_tripod', parts, [(low, high)], phys(5.5, 'hull', 'metal', friction=0.5, biomes=HERE), uv='mixed', density=1.5, extrude=0.0015)


def cafe():
    return [
        scanned('cafe_table', 'outdoor_table_chair_set_01', phys(14, 'box', 'wood', biomes=['lucas', 'natal', 'praia']), parts=['outdoor_table_chair_set_01_table'], tris=2200, extrude=0.002),
        scanned('cafe_chair', 'outdoor_table_chair_set_01', phys(6, 'box', 'wood', biomes=['lucas', 'natal', 'praia']), parts=['outdoor_table_chair_set_01_chair_01'], tris=2800, extrude=0.002)
    ]


def plaza():
    return [bench_modern(), lamp_post(), tripod()] + cafe()


def cart():
    return [scanned('CoffeeCart_01', 'CoffeeCart_01', phys(85, 'box', 'metal', friction=0.3, biomes=['lucas', 'natal', 'praia']), prepare=lambda objs: drop_loose(objs, lambda lo, hi: lo[0] < -0.75), tris=6500, extrude=0.003)]


if __name__ == '__main__':
    run({
        'lucas_plaza': (plaza, dict(size=1024)),
        'lucas_cart': (cart, dict(size=1024))
    })
