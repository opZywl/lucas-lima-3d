import json, math, os, struct, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix

import kit as K

INKS = ['stripe_a', 'stripe_b', 'rope', 'cowl', 'dark', 'steel', 'cream', 'blade', 'wood']
RING, MOTOR, BLADE, BOARD = range(4)
WIDE, LONG, ROUND, TUBE = 1.3, 2.32, 1.02, 0.34
WATER = 0.5
SEGMENTS, STEPS, SIDES = 20, 8, 16
HINGE = np.array([0.0, 1.02, 2.62])
PROP = np.array([0.0, -0.1, 3.02])
UNIT = 8000
OUT = os.path.join(K.ROOT, 'public', 'assets', 'car', 'boat.bin')

pieces = []


def ink(name):
    return INKS.index(name)


def add(points, normals, faces, tone, role, core=None, shade=None, along=None):
    count = len(points)
    fill = lambda value, other: np.full(count, other, float) if value is None else np.broadcast_to(np.asarray(value, float), (count,)).copy()
    pieces.append({
        'p': np.asarray(points, float), 'n': np.asarray(normals, float), 'f': np.asarray(faces, int).reshape(-1, 3),
        'ink': np.broadcast_to(np.asarray(tone), (count,)).astype(int), 'role': np.full(count, role),
        'core': np.asarray(points if core is None else core, float) if core is None or np.ndim(core) > 1 else np.tile(np.asarray(core, float), (count, 1)),
        'shade': fill(shade, 1), 'along': fill(along, 0)
    })


def outline():
    a, b, r = WIDE - ROUND, LONG - ROUND, ROUND
    quarter = math.pi * r / 2
    sides = [2 * a, quarter, 2 * b, quarter, 2 * a, quarter, 2 * b, quarter]
    total = sum(sides)

    def at(t):
        s = (t % 1) * total + a
        s %= total
        for k, side in enumerate(sides):
            if s <= side + 1e-9:
                break
            s -= side
        u = s / side
        corner = [(a, -b, -90), (a, b, 0), (-a, b, 90), (-a, -b, 180)]
        if k % 2:
            x, z, from_ = corner[k // 2]
            angle = math.radians(from_ + 90 * u)
            return np.array([x + r * math.cos(angle), z + r * math.sin(angle)]), np.array([math.cos(angle), math.sin(angle)])
        if k == 0:
            return np.array([-a + 2 * a * u, -b - r]), np.array([0.0, -1.0])
        if k == 2:
            return np.array([a + r, -b + 2 * b * u]), np.array([1.0, 0.0])
        if k == 4:
            return np.array([a - 2 * a * u, b + r]), np.array([0.0, 1.0])
        return np.array([-a - r, b - 2 * b * u]), np.array([-1.0, 0.0])
    return at, total


AT, AROUND = outline()
soft = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))


def spine(t):
    (x, z), (ox, oz) = AT(t)
    bow = soft((-z - 0.9) / 1.5)
    return np.array([x, WATER + 0.02 + 0.13 * bow, z]), np.array([ox, 0.0, oz]), 1 + 0.07 * bow


def swell(f):
    return 0.93 + 0.085 * np.sqrt(np.clip(np.sin(math.pi * f), 0, 1))


def skin(t, angle, over=0.0):
    f = (t * SEGMENTS + 0.5) % 1
    core, out, big = spine(t)
    r = TUBE * big * swell(f) + over
    way = out * math.cos(angle) + np.array([0, 1.0, 0]) * math.sin(angle)
    return core + way * r, way, core


def ends(core):
    return float(np.clip((LONG - core[2]) / (2 * LONG), 0, 1))


def tube():
    angles = [math.tau * k / SIDES for k in range(SIDES)]
    for s in range(SEGMENTS):
        points, normals, cores, shade, along = [], [], [], [], []
        for i in range(STEPS + 1):
            t = (s - 0.5 + i / STEPS) / SEGMENTS
            f = min(max(i / STEPS, 0.004), 0.996)
            core, out, big = spine(t)
            r = TUBE * big * swell(f)
            tilt = 0.085 * TUBE * (swell(min(f + 0.02, 0.999)) - swell(max(f - 0.02, 0.001))) / 0.085 / (0.04 * AROUND / SEGMENTS)
            forward = np.cross([0, 1.0, 0], out)
            for k, a in enumerate(angles):
                way = out * math.cos(a) + np.array([0, 1.0, 0]) * math.sin(a)
                points.append(core + way * (r + (0.03 if k == 0 else 0)))
                n = way + forward * np.clip(tilt, -0.55, 0.55)
                normals.append(n / np.linalg.norm(n))
                cores.append(core)
                under = 0.5 - 0.5 * math.cos(a)
                shade.append(1 - 0.42 * under ** 1.5 - 0.12 * max(0, -math.sin(a)) - 0.16 * (1 - min(1, 6 * min(f, 1 - f))))
                along.append(ends(core))
        faces = []
        for i in range(STEPS):
            for k in range(SIDES):
                a, b = i * SIDES + k, i * SIDES + (k + 1) % SIDES
                c, d = a + SIDES, b + SIDES
                faces += [(a, b, d), (a, d, c)]
        points, normals = np.array(points), np.array(normals)
        add(points, normals, facing(points, normals, faces), ink('stripe_a' if s % 2 == 0 else 'stripe_b'), RING, np.array(cores), shade, along)


def facing(points, normals, faces):
    faces = np.asarray(faces, int)
    a, b, c = (points[faces[:, k]] for k in range(3))
    flip = (np.cross(b - a, c - a) * normals[faces[:, 0]]).sum(1) < 0
    faces[flip] = faces[flip][:, ::-1]
    return faces


def rope():
    points, normals, cores, along, faces = [], [], [], [], []
    path = []
    turns = SEGMENTS * 6
    for i in range(turns):
        t = (i / 6 - 0.5) / SEGMENTS
        f = (i % 6) / 6
        dip = 4 * f * (1 - f)
        at, way, core = skin(t, 0.62 - 0.36 * dip, 0.022 + 0.012 * dip)
        path.append((at, way, core))
    for i, (at, way, core) in enumerate(path):
        ahead = path[(i + 1) % turns][0] - path[i - 1][0]
        ahead /= np.linalg.norm(ahead)
        side = np.cross(ahead, way)
        side /= np.linalg.norm(side)
        for k in range(5):
            a = math.tau * k / 5
            n = way * math.cos(a) + side * math.sin(a)
            points.append(at + n * 0.021)
            normals.append(n)
            cores.append(core)
            along.append(ends(core))
    for i in range(turns):
        j = (i + 1) % turns
        for k in range(5):
            a, b, c, d = i * 5 + k, i * 5 + (k + 1) % 5, j * 5 + k, j * 5 + (k + 1) % 5
            faces += [(a, b, d), (a, d, c)]
    points, normals = np.array(points), np.array(normals)
    add(points, normals, facing(points, normals, faces), ink('rope'), RING, np.array(cores), 0.95, along)
    for s in range(SEGMENTS):
        t = (s - 0.5) / SEGMENTS
        patch(t, 0.62, 0.12, 0.13, 0.036, 'dark')


def patch(t, angle, wide, tall, thick, tone):
    grid, rows = 4, 4
    points, normals, cores, faces = [], [], [], []
    for i in range(grid + 1):
        for j in range(rows + 1):
            u, v = i / grid * 2 - 1, j / rows * 2 - 1
            rim = max(abs(u), abs(v)) > 0.99
            at, way, core = skin(t + u * wide / 2 / AROUND, angle + v * tall / 2 / TUBE, -0.02 if rim else thick)
            points.append(at)
            normals.append(way)
            cores.append(core)
    for i in range(grid):
        for j in range(rows):
            a = i * (rows + 1) + j
            faces += [(a, a + 1, a + rows + 2), (a, a + rows + 2, a + rows + 1)]
    points, normals = np.array(points), np.array(normals)
    add(points, normals, facing(points, normals, faces), ink(tone), RING, np.array(cores), 0.95, [ends(c) for c in cores])


def letters(body, size):
    K.text(body, size, 0.0, bevel=0, name='marca', res=3, flat=True, m='matte_white', uv=False, angle=None)
    o = bpy.data.objects['marca']
    me = o.data
    me.calc_loop_triangles()
    points = np.array([v.co[:] for v in me.vertices])
    faces = np.array([t.vertices[:] for t in me.loop_triangles])
    bpy.data.objects.remove(o)
    points[:, 0] -= (points[:, 0].min() + points[:, 0].max()) / 2
    points[:, 1] -= (points[:, 1].min() + points[:, 1].max()) / 2
    return points, faces


def emblem(t, angle, size, tone='cream'):
    flat, faces = letters('{.}', size)
    made = [skin(t - x / AROUND, angle + y / TUBE, 0.012) for x, y, _ in flat]
    points = np.array([m[0] for m in made])
    normals = np.array([m[1] for m in made])
    cores = np.array([m[2] for m in made])
    add(points, normals, facing(points, normals, faces), ink(tone), RING, cores, 1, [ends(c) for c in cores])


def gather(o, tone, role, core=HINGE, shade=1.0):
    bpy.context.view_layer.update()
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    m = np.array(o.matrix_world)
    points = np.array([v.co[:] for v in me.vertices]) @ m[:3, :3].T + m[:3, 3]
    turn = np.linalg.inv(m[:3, :3])
    corners, normals = [], []
    for tri in me.loop_triangles:
        for vertex, n in zip(tri.vertices, tri.split_normals):
            corners.append(points[vertex])
            normals.append(np.array(n[:]) @ turn)
    corners, normals = np.array(corners), np.array(normals)
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    game = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)
    corners, normals = game(corners), game(normals)
    keys = np.round(np.hstack([corners * 1e4, normals * 60])).astype(int)
    _, first, index = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    faces = index.reshape(-1, 3)
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
    add(corners[first], normals[first], faces, ink(tone), role, core, shade(corners[first], normals[first]) if callable(shade) else shade)
    bpy.data.objects.remove(o)


def loft(rows, seg=20, name='casco', power=3.2):
    verts, faces = [], []
    for cy, cz, wide, deep in rows:
        for k in range(seg):
            a = math.tau * k / seg
            c, s = math.cos(a), math.sin(a)
            verts.append((math.copysign(abs(c) ** (2 / power), c) * wide, cy, cz + math.copysign(abs(s) ** (2 / power), s) * deep))
    for r in range(len(rows) - 1):
        for k in range(seg):
            a, b = r * seg + k, r * seg + (k + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    faces.append(tuple(range(seg)))
    faces.append(tuple(reversed(range((len(rows) - 1) * seg, len(rows) * seg))))
    o = K.mesh(name, verts, faces, 'matte_white', uv=False, angle=42)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return K.smooth(o, 42)


def board():
    plank = K.box((0.66, 0.4, 0.075), (0, 0.76, 2.53), bevel=0.03, uv=False)
    gather(plank, 'wood', BOARD, (0, 0.78, 2.4))
    for x in (-0.24, 0.24):
        points, normals, faces = [], [], []
        core = np.array([x, WATER + 0.02, LONG])
        for i in range(13):
            a = -1.1 + i / 12 * 3.6
            way = np.array([0, math.sin(a), math.cos(a)])
            for w in (-0.045, 0.045):
                points.append(core + way * (TUBE + 0.024) + np.array([w, 0, 0]))
                normals.append(way)
        for i in range(12):
            a = i * 2
            faces += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
        points, normals = np.array(points), np.array(normals)
        add(points, normals, facing(points, normals, faces), ink('dark'), RING, np.tile(core, (len(points), 1)), 0.95, 0.0)
        knob = K.cyl(0.042, 0.06, (x * 0.62, 1.0, 2.43), seg=10, bevel=0.012, uv=False, rot=(math.pi / 2, 0, 0))
        gather(knob, 'steel', BOARD, (0, 0.78, 2.4))


def motor():
    z = 2.86
    base = loft([(0.9, z - 0.03, 0.12, 0.19), (0.95, z - 0.01, 0.22, 0.29), (1.03, z, 0.255, 0.33), (1.07, z, 0.255, 0.33)], name='base')
    gather(base, 'dark', MOTOR)
    lid = loft([(1.07, z, 0.262, 0.336), (1.13, z, 0.28, 0.355), (1.27, z - 0.01, 0.28, 0.355), (1.39, z - 0.035, 0.258, 0.325), (1.475, z - 0.07, 0.205, 0.26), (1.51, z - 0.09, 0.12, 0.16)], name='tampa')
    gather(lid, 'cowl', MOTOR)
    band = loft([(1.16, z, 0.2855, 0.3605), (1.235, z - 0.004, 0.2865, 0.3615)], name='faixa')
    gather(band, 'cream', MOTOR)
    vent = K.box((0.2, 0.035, 0.1), (0, 1.475, z + 0.09), bevel=0.012, uv=False)
    gather(vent, 'dark', MOTOR)
    neck = loft([(0.98, z - 0.03, 0.15, 0.21), (0.72, z - 0.02, 0.1, 0.165), (0.36, z, 0.068, 0.15), (0.14, z + 0.01, 0.058, 0.15), (-0.08, z + 0.02, 0.05, 0.13)], seg=14, name='perna', power=2.2)
    gather(neck, 'dark', MOTOR)
    plate = loft([(0.125, z + 0.05, 0.15, 0.25), (0.15, z + 0.05, 0.155, 0.255), (0.17, z + 0.05, 0.145, 0.245)], seg=16, name='chapa', power=2.6)
    gather(plate, 'steel', MOTOR)
    pod = K.ball(0.1, (0, PROP[1], z + 0.01), seg=16, scale=(0.95, 0.95, 2.5), uv=False)
    gather(pod, 'dark', MOTOR)
    skeg = K.mesh('quilha', [(-0.014, -0.14, z - 0.12), (0.014, -0.14, z - 0.12), (-0.014, -0.14, z + 0.14), (0.014, -0.14, z + 0.14), (-0.008, -0.33, z + 0.1), (0.008, -0.33, z + 0.1), (-0.008, -0.33, z - 0.0), (0.008, -0.33, z - 0.0)], [(0, 2, 4, 6), (1, 7, 5, 3), (2, 3, 5, 4), (4, 5, 7, 6), (6, 7, 1, 0)], 'matte_white', uv=False, angle=30)
    gather(skeg, 'dark', MOTOR)
    for side in (-1, 1):
        jaw = K.box((0.055, 0.3, 0.2), (side * 0.13, 0.86, 2.66), bevel=0.018, uv=False)
        gather(jaw, 'steel', MOTOR)
    pin = K.cyl(0.034, 0.34, (0, HINGE[1] - 0.02, HINGE[2] + 0.02), seg=10, bevel=0.008, center=True, uv=False, rot=(0, math.pi / 2, 0))
    gather(pin, 'steel', MOTOR)
    grip = K.tube([(0, 1.12, 2.62), (0, 1.17, 2.5), (0, 1.19, 2.36), (0, 1.19, 2.22)], 0.026, seg=8, uv=False)
    gather(grip, 'steel', MOTOR)
    hand = K.tube([(0, 1.19, 2.32), (0, 1.19, 2.12)], 0.042, seg=10, uv=False)
    gather(hand, 'dark', MOTOR)
    flat, faces = letters('{.}', 0.19)
    back = np.array([[x, 1.33 + y, 0] for x, y, _ in flat])
    back[:, 2] = z + 0.345 - 0.3 * np.clip(back[:, 1] - 1.27, 0, 1) - 0.9 * back[:, 0] ** 2 + 0.004
    normals = np.tile([0, 0.12, 0.99], (len(back), 1))
    add(back, normals, facing(back, normals, faces), ink('cream'), MOTOR, HINGE)


def blades():
    x, y, z = PROP
    hub = K.lathe([(0, 0), (0.075, 0), (0.08, 0.05), (0.07, 0.13), (0.035, 0.19), (0, 0.205)], (x, y, z), seg=14, uv=False, rot=(-math.pi / 2, 0, 0), angle=50)
    gather(hub, 'dark', BLADE, PROP)
    rows, spans = 7, 5
    for b in range(3):
        turn = math.tau * b / 3
        points, normals, faces = [], [], []
        for face in (1, -1):
            for i in range(rows):
                u = i / (rows - 1)
                r = 0.055 + 0.23 * u
                chord = 0.2 * (math.sin(math.pi * min(1, 0.2 + 0.72 * u)) ** 0.7) + 0.015
                pitch = math.radians(62 - 34 * u)
                for j in range(spans):
                    v = (j / (spans - 1) - 0.5) * chord
                    thick = 0.016 * (1 - (2 * j / (spans - 1) - 1) ** 2) * (1.1 - u) + 0.002
                    a = turn + v * math.cos(pitch) / r * 0.92 + 0.35 * u
                    depth = 0.085 + v * math.sin(pitch) + face * thick
                    points.append((x + r * math.cos(a), y + r * math.sin(a), z + depth))
                    normals.append((-math.sin(a) * math.sin(pitch) * -face, math.cos(a) * math.sin(pitch) * -face, face * math.cos(pitch)))
        size = rows * spans
        for side in range(2):
            for i in range(rows - 1):
                for j in range(spans - 1):
                    a = side * size + i * spans + j
                    faces += [(a, a + 1, a + spans + 1), (a, a + spans + 1, a + spans)]
        points, normals = np.array(points), np.array(normals)
        normals /= np.linalg.norm(normals, axis=1, keepdims=True)
        faces = facing(points, normals, faces)
        add(points, normals, faces, ink('blade'), BLADE, PROP)


def octahedral(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9)
    x, y = n[:, 0], n[:, 2]
    fold = n[:, 1] < 0
    fx = np.where(fold, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    fy = np.where(fold, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.clip(np.round(np.stack([fx, fy], 1) * 127), -127, 127).astype(np.int8)


def save():
    total, faces = 0, []
    for piece in pieces:
        faces.append(piece['f'] + total)
        total += len(piece['p'])
    every = lambda key: np.concatenate([piece[key] for piece in pieces])
    index = np.concatenate(faces).ravel()
    assert total < 65536
    place = np.round(every('p') * UNIT).astype(int)
    core = np.round(every('core') * UNIT).astype(int)
    assert max(abs(place).max(), abs(core).max()) < 32768
    octet = lambda v: np.clip(np.round(v * 255), 0, 255).astype(np.uint8)
    mark = np.stack([every('ink').astype(np.uint8), every('role').astype(np.uint8), octet(every('shade')), octet(every('along'))], 1)
    with open(OUT, 'wb') as f:
        f.write(struct.pack('<4I', total, len(index), UNIT, 0))
        f.write(place.astype('<i2').tobytes())
        f.write(core.astype('<i2').tobytes())
        f.write(octahedral(every('n')).tobytes())
        f.write(mark.tobytes())
        f.write(index.astype('<u2').tobytes())
    print(f'boat.bin {os.path.getsize(OUT) / 1024:.0f} KB, {total} vertices, {len(index) // 3} triangulos, de {every("p").min(0).round(2)} a {every("p").max(0).round(2)}')


K.reset()
tube()
rope()
patch(0.62, 1.25, 0.16, 0.16, 0.03, 'dark')
patch(0.62, 1.25, 0.075, 0.075, 0.07, 'cream')
emblem(0.0, 0.18, 0.4)
emblem(0.25, 0.18, 0.4, 'cowl')
emblem(0.75, 0.18, 0.4, 'cowl')
board()
motor()
blades()
save()
