import hashlib, os
import bpy
import numpy as np
import openvdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from folk_field import slope

LEVELS = 3
ZONES = ['skin', 'hair', 'top', 'trim', 'bottom', 'shoe', 'extra', 'edge', 'leg', 'hand', 'item', 'sole', 'white', 'ink', 'metal', 'plain']
ZONE = {name: i for i, name in enumerate(ZONES)}
STORE = {}
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'folk')
PROBE = np.random.default_rng(5).random((3000, 3))


class Piece:
    def __init__(self, points, faces, normals, skin, zone, tint=(1, 1, 1), uv=None, shrink=None):
        count = len(points)
        self.points = np.asarray(points, 'f8')
        self.faces = np.asarray(faces, 'i4').reshape(-1, 3)
        self.normals = np.asarray(normals, 'f8')
        self.joints, self.weights = skin(self.points)
        self.zone = np.full(count, ZONE[zone], 'u1')
        self.tint = np.broadcast_to(np.asarray(tint, 'f8'), (count, 3)).copy()
        self.uv = np.zeros((count, 2)) if uv is None else np.asarray(uv, 'f8')
        self.shrink = np.zeros(count) if shrink is None else np.clip(shrink(self.points), 0, 1)
        self.shade = np.ones(count)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def facing(points, faces, count, twins=None):
    a, b, c = (points[faces[:, i]] for i in range(3))
    flat = np.cross(b - a, c - a)
    out = np.zeros((count, 3))
    for i in range(3):
        np.add.at(out, faces[:, i], flat)
    if twins is not None:
        merged = np.zeros_like(out)
        np.add.at(merged, twins, out)
        out = merged[twins]
    return unit(out)


def loft(rings, sides, axis='y', turn=0.0, power=2.0):
    rings = [r for r in rings]
    n = len(rings)
    theta = np.linspace(0, 2 * np.pi, sides + 1) + turn
    points, uv = [], []
    for center, radii, v in rings:
        c, s = np.cos(theta), np.sin(theta)
        if power != 2.0:
            k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
            c, s = c * k, s * k
        a, b = radii if np.ndim(radii) else (radii, radii)
        if axis == 'y':
            ring = np.stack([np.full_like(c, center[0]) + a * s, np.full_like(c, center[1]), center[2] + b * c], 1)
        else:
            ring = np.stack([np.full_like(c, center[0]), center[1] + a * c, center[2] + b * s], 1)
        points.append(ring)
        uv.append(np.stack([np.linspace(0, 1, sides + 1), np.full_like(c, v)], 1))
    points, uv = np.concatenate(points), np.concatenate(uv)
    w = sides + 1
    faces = []
    for i in range(n - 1):
        for j in range(sides):
            a, b, c, d = i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j
            faces += [(a, b, c), (a, c, d)]
    faces = np.array(faces)
    area = np.linalg.norm(np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]]), axis=1)
    faces = faces[area > 1e-9]
    twins = np.arange(len(points))
    twins[sides::w] = np.arange(0, len(points), w)
    for i, (_, radii, _) in enumerate(rings):
        if np.max(radii) < 1e-6:
            twins[i * w:(i + 1) * w] = i * w
    normals = facing(points, faces, len(points), twins)
    middle = np.array([r[0] for r in rings]).mean(0)
    spine = points - np.repeat(np.array([r[0] for r in rings]), w, 0)
    if (normals * spine).sum() < 0 or ((normals * spine).sum() == 0 and (normals * (points - middle)).sum() < 0):
        faces = faces[:, ::-1]
        normals = -normals
    return points, faces, normals, uv


def skim(steps, level):
    return [step[:3] for step in steps if len(step) < 4 or step[3] >= level]


def polygonise(field, low, high, voxel):
    low, high = np.array(low, 'f8') - voxel * 3, np.array(high, 'f8') + voxel * 3
    shape = np.ceil((high - low) / voxel).astype(int) + 1
    axes = [low[i] + np.arange(shape[i]) * voxel for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([field(chunk) for chunk in np.array_split(grid, max(1, len(grid) // 200000))])
    band = voxel * 3
    store = openvdb.FloatGrid(band)
    store.copyFromArray(np.clip(d, -band, band).reshape(shape).astype('f4'))
    points, tris, quads = store.convertToPolygons(0.0, 0.0)
    return points * voxel + low, [tuple(int(i) for i in f) for f in quads] + [tuple(int(i) for i in f) for f in tris]


def thinned(points, faces, target, symmetric):
    mesh = bpy.data.meshes.new('folk')
    mesh.from_pydata([tuple(p) for p in points], [], faces)
    mesh.validate()
    thing = bpy.data.objects.new('folk', mesh)
    bpy.context.collection.objects.link(thing)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    for _ in range(4):
        count = sum(len(p.vertices) - 2 for p in thing.data.polygons)
        if count <= target * 1.04:
            break
        m = thing.modifiers.new('d', 'DECIMATE')
        m.ratio = target / count
        m.use_collapse_triangulate = True
        m.use_symmetry = symmetric
        m.symmetry_axis = 'X'
        bpy.ops.object.modifier_apply(modifier='d')
    mesh = thing.data
    mesh.calc_loop_triangles()
    v = np.empty(len(mesh.vertices) * 3, 'f4')
    mesh.vertices.foreach_get('co', v)
    t = np.empty(len(mesh.loop_triangles) * 3, 'i4')
    mesh.loop_triangles.foreach_get('vertices', t)
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(mesh)
    return v.reshape(-1, 3).astype('f8'), t.reshape(-1, 3)


def pruned(points, faces, hidden):
    gone = hidden(points)
    kept = [f for f in faces if not all(gone[i] for i in f)]
    used = np.unique(np.concatenate([np.array(f) for f in kept]))
    index = np.full(len(points), -1)
    index[used] = np.arange(len(used))
    return points[used], [tuple(int(index[i]) for i in f) for f in kept]


def cast(key, field, low, high, targets, level, voxel=0.008, symmetric=True, hidden=None):
    low, high = np.array(low, 'f8'), np.array(high, 'f8')
    stamp = hashlib.sha1(np.round(field(low + PROBE * (high - low)), 6).tobytes() + repr((low.tolist(), high.tolist(), targets[level], voxel, symmetric, bool(hidden))).encode()).hexdigest()[:20]
    file = os.path.join(CACHE, f'{stamp}.npz')
    if os.path.exists(file):
        kept = np.load(file)
        return kept['points'], kept['faces'], kept['normals']
    result = carved(field, low, high, targets, level, voxel, symmetric, hidden)
    os.makedirs(CACHE, exist_ok=True)
    np.savez(file, points=result[0], faces=result[1], normals=result[2])
    return result


def carved(field, low, high, targets, level, voxel, symmetric, hidden):
    key = hashlib.sha1(np.round(field(low + PROBE * (high - low)), 6).tobytes() + repr((low.tolist(), high.tolist(), voxel, bool(hidden))).encode()).hexdigest()
    if key not in STORE:
        STORE[key] = polygonise(field, low, high, voxel)
        if hidden:
            STORE[key] = pruned(*STORE[key], hidden)
    points, faces = thinned(*STORE[key], targets[level], symmetric)
    for _ in range(3):
        g = slope(field, points)
        steep = np.maximum((g * g).sum(1), 0.05)
        points = points - g * (np.clip(field(points), -voxel, voxel) / steep)[:, None]
    normals = unit(slope(field, points))
    a, b, c = (points[faces[:, i]] for i in range(3))
    flat = np.cross(b - a, c - a)
    if (flat * normals[faces[:, 0]]).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces, normals


def rays(count):
    i = np.arange(count) + 0.5
    phi, r = i * 2.399963, np.sqrt(i / count)
    return np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)], 1)


RAYS = rays(40)


def tree(pieces):
    points, faces, base = [], [], 0
    for piece in pieces:
        points.append(piece.points)
        faces.append(piece.faces + base)
        base += len(piece.points)
    points, faces = np.concatenate(points), np.concatenate(faces)
    return BVHTree.FromPolygons([tuple(p) for p in points], [tuple(int(i) for i in f) for f in faces])


def shaded(piece, trees, reach=0.24, floor=0.32):
    n = piece.normals
    helper = np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    side = unit(np.cross(helper, n))
    up = np.cross(n, side)
    for i in range(len(n)):
        start = Vector(piece.points[i] + n[i] * 0.004)
        ways = RAYS[:, :1] * side[i] + RAYS[:, 1:2] * up[i] + RAYS[:, 2:] * n[i]
        dark = 0.0
        for way in ways:
            near = reach
            for thing in trees:
                hit = thing.ray_cast(start, Vector(way), near)
                if hit[0] is not None:
                    near = min(near, hit[3])
            dark += (1 - near / reach) ** 0.7 if near < reach else 0
        piece.shade[i] = max(floor, 1 - 1.15 * dark / len(RAYS))
