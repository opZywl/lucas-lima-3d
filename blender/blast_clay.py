import bpy, bmesh, json, math, os, struct, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit

TAU = math.tau
OUT = os.path.join(kit.OUT, 'blast')
os.makedirs(OUT, exist_ok=True)


def spin(x=0.0, y=0.0, z=0.0):
    return Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(x, 4, 'X') @ Matrix.Rotation(z, 4, 'Z')


def place(at=(0, 0, 0), turn=(0, 0, 0), scale=(1, 1, 1)):
    return Matrix.Translation(at) @ spin(*turn) @ Matrix.Diagonal((*scale, 1))


def curve(points, count, closed=False):
    p = np.array(points, float)
    if closed:
        p = np.vstack([p[-1:], p, p[:2]])
    else:
        p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    spans = len(p) - 3
    dense = []
    for i in range(spans):
        a, b, c, d = p[i:i + 4]
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        dense.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    dense = np.vstack([*dense, p[-2][None]])
    walked = np.r_[0, np.cumsum(np.linalg.norm(np.diff(dense, axis=0), axis=1))]
    at = np.linspace(0, walked[-1], count + 1)[:-1] if closed else np.linspace(0, walked[-1], count)
    return np.stack([np.interp(at, walked, dense[:, k]) for k in range(3)], 1)


def grid(rows, paint=None, loop=True, wick=None):
    bm = bmesh.new()
    layer = bm.verts.layers.float.new('wick')
    made = []
    for j, row in enumerate(rows):
        spot = np.asarray(row, float)
        single = len(spot) > 1 and np.allclose(spot, spot[0], atol=1e-6)
        ring = [bm.verts.new(spot[0])] * len(spot) if single else [bm.verts.new(v) for v in spot]
        if wick is not None:
            for v in ring:
                v[layer] = wick[j]
        made.append(ring)
    count = len(made[0])
    for j in range(len(made) - 1):
        a, b = made[j], made[j + 1]
        for i in range(count if loop else count - 1):
            k = (i + 1) % count
            quad = []
            for v in (a[i], a[k], b[k], b[i]):
                if v not in quad:
                    quad.append(v)
            if len(quad) < 3:
                continue
            face = bm.faces.new(quad)
            face.material_index = paint(j, i) if paint else 0
    if loop:
        outward(bm)
    return bm


def outward(bm):
    middle = Vector()
    for v in bm.verts:
        middle += v.co
    middle /= max(1, len(bm.verts))
    size = 0
    for f in bm.faces:
        f.normal_update()
        size += f.normal.dot(f.calc_center_median() - middle) * f.calc_area()
    if size < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def lathe(profile, seg=24, paint=None, lift=None, swell=None, twist=None):
    rows = []
    for j, (r, y) in enumerate(profile):
        row = []
        for i in range(seg):
            a = -TAU * i / seg + (twist(j, i) if twist else 0)
            k = r + (swell(j, i) if swell and r > 1e-6 else 0)
            h = y + (lift(j, i) if lift and r > 1e-6 else 0)
            row.append((math.sin(a) * k, h, math.cos(a) * k))
        rows.append(row)
    return grid(rows, paint)


def globe(radius, lats, seg=24, paint=None, sway=None, swell=None, twist=None):
    rx, ry = radius if isinstance(radius, tuple) else (radius, radius)
    rows = []
    for j, lat in enumerate(lats):
        row = []
        for i in range(seg):
            pole = abs(lat) > 89.9
            t = math.radians(lat + (sway(j, i) if sway and not pole else 0))
            k = swell(j) if swell else 0
            a = -TAU * i / seg + (twist(j, i) if twist else 0)
            r = 0 if pole else math.cos(t) * (rx + k)
            row.append((math.sin(a) * r, math.sin(t) * (ry + k), math.cos(a) * r))
        rows.append(row)
    return grid(rows, paint)


def frames(path, closed=False):
    p = np.asarray(path, float)
    n = len(p)
    ahead = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    if not closed:
        ahead[0], ahead[-1] = p[1] - p[0], p[-1] - p[-2]
    t = ahead / np.maximum(np.linalg.norm(ahead, axis=1), 1e-9)[:, None]
    side = np.cross(t[0], (0, 1, 0) if abs(t[0][1]) < 0.9 else (1, 0, 0))
    side /= np.linalg.norm(side)
    out = []
    for k in range(n):
        side = side - t[k] * (side @ t[k])
        side /= np.linalg.norm(side)
        out.append((side.copy(), np.cross(side, t[k])))
    return p, t, out


def tube(path, radius=0.05, seg=8, paint=None, closed=False, flat=1.0, wick=None, tips=(0.55, 0.55), up=None):
    p, t, sides = frames(path, closed)
    n = len(p)
    radii = np.full(n, radius, float) if np.isscalar(radius) else np.asarray(radius, float)
    rows, burn = [], []
    if up is not None:
        turned = []
        for k in range(n):
            u = np.asarray(up[k] if np.ndim(up) > 1 else up, float)
            u = u - t[k] * (u @ t[k])
            u /= np.linalg.norm(u)
            turned.append((np.cross(t[k], u), u))
        sides = turned

    def ring(k, r, push):
        a, b = sides[k]
        c = p[k] + t[k] * push
        return [c + a * math.cos(q) * r + b * math.sin(q) * r * flat for q in np.linspace(0, TAU, seg, endpoint=False)]

    mark = (lambda k: wick[0] + (wick[1] - wick[0]) * k / max(n - 1, 1)) if wick else (lambda k: 0.0)
    if closed:
        rows = [ring(k, radii[k], 0) for k in range(n)]
        rows.append(rows[0])
        burn = [mark(k) for k in range(n)] + [mark(n - 1)]
        bm = grid(rows, paint, wick=burn if wick else None)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    else:
        rows.append([p[0] - t[0] * radii[0] * tips[0]] * seg)
        rows.append(ring(0, radii[0] * 0.72, -radii[0] * tips[0] * 0.6))
        rows += [ring(k, radii[k], 0) for k in range(n)]
        rows.append(ring(n - 1, radii[-1] * 0.72, radii[-1] * tips[1] * 0.6))
        rows.append([p[-1] + t[-1] * radii[-1] * tips[1]] * seg)
        burn = [mark(0)] * 2 + [mark(k) for k in range(n)] + [mark(n - 1)] * 2
        own = (lambda j, i: paint(min(max(j - 2, 0), n - 2), i)) if paint else None
        bm = grid(rows, own, wick=burn if wick else None)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def rbox(size, bevel=0.05, segments=1, taper=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper:
            k = 1 + (taper - 1) * (v.co.y / size[1] + 0.5)
            v.co.x *= k
            v.co.z *= k
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, profile=0.6, affect='EDGES', clamp_overlap=True)
    return bm


def slab(outline, depth, bevel=0.0, segments=2, side=1):
    bm = bmesh.new()
    low = [bm.verts.new((x, y, -depth / 2)) for x, y in outline]
    high = [bm.verts.new((x, y, depth / 2)) for x, y in outline]
    n = len(outline)
    bm.faces.new(high)
    bm.faces.new(low[::-1])
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((low[i], low[k], high[k], high[i])).material_index = side
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        bm.faces.ensure_lookup_table()
        rims = {e for f in bm.faces[:2] for e in f.edges}
        bmesh.ops.bevel(bm, geom=list(rims), offset=bevel, segments=segments, profile=0.55, affect='EDGES', clamp_overlap=True, material=0)
    return bm


def patch(outline, radius, facing, lift=0.008, up=(0, 1, 0), rings=2):
    rx, ry = radius if isinstance(radius, tuple) else (radius, radius)
    z = Vector(facing).normalized()
    x = Vector(up).cross(z).normalized()
    y = z.cross(x)
    points = np.asarray(outline, float)
    middle = points.mean(0)
    rows = []
    for k in np.linspace(0, 1, rings + 1):
        row = []
        for u, v in middle + (points - middle) * k:
            d = (x * u + y * v + z * rx * math.sqrt(max(0.05, 1 - (u * u + v * v) / (rx * rx)))).normalized()
            scale = 1 / math.sqrt((d.x ** 2 + d.z ** 2) / (rx + lift) ** 2 + d.y ** 2 / (ry + lift) ** 2)
            row.append(d * scale)
        rows.append(row)
    bm = grid(rows)
    fix_outward(bm)
    return bm


def fix_outward(bm):
    bm.normal_update()
    if sum(f.normal.dot(f.calc_center_median()) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)


def oval(a, b, n=14, power=2.0):
    t = np.linspace(0, TAU, n, endpoint=False)
    shape = lambda v: np.sign(v) * np.abs(v) ** (2 / power)
    return np.stack([shape(np.cos(t)) * a, shape(np.sin(t)) * b], 1)


class Clay:
    def __init__(self, name, **extras):
        self.name = name
        self.extras = extras
        self.corners = []

    def add(self, bm, colors, at=(0, 0, 0), turn=(0, 0, 0), scale=(1, 1, 1), angle=42, matrix=None, tint=None, mark=None):
        colors = [colors] if isinstance(colors, str) else colors
        paints = np.array([kit.linear(c) for c in colors])
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        m = matrix if matrix is not None else place(at, turn, scale)
        me.transform(m)
        if m.determinant() < 0:
            me.flip_normals()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(angle))
        me.update()
        me.calc_loop_triangles()
        count = len(me.loop_triangles)
        loops = np.empty(count * 3, 'i4')
        me.loop_triangles.foreach_get('loops', loops)
        owner = np.empty(count, 'i4')
        me.loop_triangles.foreach_get('material_index', owner)
        vertex = np.empty(len(me.loops), 'i4')
        me.loops.foreach_get('vertex_index', vertex)
        co = np.empty(len(me.vertices) * 3, 'f4')
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)[vertex[loops]]
        normal = np.empty(len(me.loops) * 3, 'f4')
        me.corner_normals.foreach_get('vector', normal)
        normal = normal.reshape(-1, 3)[loops]
        burn = np.zeros(len(me.vertices), 'f4')
        if 'wick' in me.attributes:
            me.attributes['wick'].data.foreach_get('value', burn)
        who = np.repeat(np.clip(owner, 0, len(paints) - 1), 3)
        color = paints[who]
        burn = burn[vertex[loops]] if mark is None else np.broadcast_to(np.atleast_1d(np.asarray(mark, 'f4')), (len(paints),))[who]
        if tint:
            color = np.array([np.asarray(tint(p, n, c)) for p, n, c in zip(co, normal, color)])
        self.corners.append((co, normal, color, burn))
        bpy.data.meshes.remove(me)
        return self

    def bake(self, reach=0.6, rays=40, power=0.9, floor=None):
        co, normal, color, burn = [np.concatenate(k) for k in zip(*self.corners)]
        key = np.round(np.c_[co * 4096, normal * 90, color * 400, burn[:, None] * 500]).astype('i8')
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        back = back.reshape(-1)
        index = back.reshape(-1, 3)
        keep = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])
        index = index[keep]
        p, n, c, w = co[first], normal[first], color[first], burn[first]
        verts = p.tolist()
        faces = index.tolist()
        if floor is not None:
            base = len(verts)
            verts += [(-60, floor, -60), (60, floor, -60), (60, floor, 60), (-60, floor, 60)]
            faces += [(base, base + 2, base + 1), (base, base + 3, base + 2)]
        tree = BVHTree.FromPolygons(verts, faces)
        k = np.arange(rays) + 0.5
        height = np.sqrt(1 - k / rays)
        swing = k * math.pi * (3 - math.sqrt(5))
        fan = np.stack([np.cos(swing) * np.sqrt(k / rays), np.sin(swing) * np.sqrt(k / rays), height], 1)
        shade = np.empty(len(p))
        for i in range(len(p)):
            z = Vector(n[i]).normalized()
            x = z.orthogonal().normalized()
            y = z.cross(x)
            start = Vector(p[i]) + z * 0.012
            blocked = 0.0
            for a, b, h in fan:
                hit = tree.ray_cast(start, x * a + y * b + z * h, reach)
                if hit[3] is not None:
                    blocked += 1 - (hit[3] / reach) ** 1.5
            shade[i] = 1 - power * blocked / rays
        self.mesh = {'p': p, 'n': n, 'c': np.c_[c, np.clip(shade, 0, 1)], 'w': w, 'index': index}
        return self

    @property
    def triangles(self):
        return len(self.mesh['index'])


def write(path, clays):
    blob = bytearray()
    views, accessors, meshes, nodes = [], [], [], []

    def accessor(array, kind, component, target, normalized=False, bounds=False):
        while len(blob) % 4:
            blob.append(0)
        raw = np.ascontiguousarray(array).tobytes()
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), 'target': target})
        blob.extend(raw)
        entry = {'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind}
        if normalized:
            entry['normalized'] = True
        if bounds:
            entry['min'], entry['max'] = array.min(0).tolist(), array.max(0).tolist()
        accessors.append(entry)
        return len(accessors) - 1

    for i, clay in enumerate(clays):
        m = clay.mesh
        attributes = {
            'POSITION': accessor(m['p'].astype('<f4'), 'VEC3', 5126, 34962, bounds=True),
            'NORMAL': accessor(m['n'].astype('<f4'), 'VEC3', 5126, 34962),
            'COLOR_0': accessor(np.round(np.clip(m['c'], 0, 1) * 65535).astype('<u2'), 'VEC4', 5123, 34962, True),
            'TEXCOORD_0': accessor(np.c_[m['w'], np.zeros(len(m['w']))].astype('<f4'), 'VEC2', 5126, 34962)
        }
        index = accessor(m['index'].reshape(-1).astype('<u2'), 'SCALAR', 5123, 34963)
        meshes.append({'name': clay.name, 'primitives': [{'attributes': attributes, 'indices': index, 'material': 0}]})
        nodes.append({'name': clay.name, 'mesh': i, **({'extras': clay.extras} if clay.extras else {})})
    while len(blob) % 4:
        blob.append(0)
    document = {
        'asset': {'version': '2.0', 'generator': 'lucas-lima-3d'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
        'nodes': nodes, 'meshes': meshes, 'materials': [{'name': 'clay', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.8}}],
        'bufferViews': views, 'accessors': accessors, 'buffers': [{'byteLength': len(blob)}]
    }
    text = json.dumps(document, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)))
        f.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    print(f'[blast] {os.path.basename(path)} {os.path.getsize(path) / 1024:.0f} KB', {c.name: c.triangles for c in clays})


def show(clays, path, spots, eye, target, lens=50, size=(1500, 700), samples=20, floor='#8a6fd0', turns=None):
    kit.reset()
    sun = kit.sun(48, 35, 3.2)
    kit.sky('day', 0.75)
    m = bpy.data.materials.new('clay')
    m.use_nodes = True
    b = kit.principled(m)
    b.inputs['Roughness'].default_value = 0.6
    ink = m.node_tree.nodes.new('ShaderNodeVertexColor')
    ink.layer_name = 'ink'
    mul = m.node_tree.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 0.7
    m.node_tree.links.new(ink.outputs[0], mul.inputs['A'])
    m.node_tree.links.new(ink.outputs[1], mul.inputs['B'])
    m.node_tree.links.new(mul.outputs['Result'], b.inputs['Base Color'])
    for i, (clay, at) in enumerate(zip(clays, spots)):
        g = clay.mesh
        me = bpy.data.meshes.new(clay.name)
        me.from_pydata([(x, -z, y) for x, y, z in g['p']], [], g['index'].tolist())
        layer = me.color_attributes.new('ink', 'FLOAT_COLOR', 'POINT')
        layer.data.foreach_set('color', g['c'].astype('f4').ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in g['n']])
        me.materials.append(m)
        o = bpy.data.objects.new(clay.name, me)
        bpy.context.scene.collection.objects.link(o)
        o.location = kit.P(*at)
        if turns:
            o.rotation_euler = (0, 0, turns[i])
    ground = kit.box((200, 0.1, 200), (0, -0.1, 0), kit.material('ground', floor, 0.9), uv=False)
    kit.shot(path, eye, target, lens=lens, size=size, samples=samples)
