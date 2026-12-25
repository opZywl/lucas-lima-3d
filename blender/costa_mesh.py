import openvdb
from biome import *
import costa_store
from costa_field import F4, blur


def polygons(grid, field, band=2.5):
    limit = float(grid.voxel * band)
    g = openvdb.FloatGrid(limit)
    g.copyFromArray(np.clip(field, -limit, limit).astype('f4'))
    points, triangles_, quads = g.convertToPolygons(0.0, 0.0)
    points = points.astype('f4') * grid.voxel + grid.lo
    quads = np.asarray(quads, 'i4').reshape(-1, 4)
    faces = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]], np.asarray(triangles_, 'i4').reshape(-1, 3)])
    a, b, c = (points[faces[:, i]] for i in range(3))
    middle = (a + b + c) / 3
    out = np.cross(b - a, c - a)
    pick = np.random.default_rng(1).integers(0, len(faces), min(4000, len(faces)))
    ahead = grid.sample(field, middle[pick] + out[pick] / np.maximum(np.linalg.norm(out[pick], axis=1, keepdims=True), 1e-9) * grid.voxel * 0.5)
    if (ahead > 0).mean() < 0.5:
        faces = faces[:, ::-1]
    return points, faces


def pieces(count, faces):
    label = np.arange(count)
    for _ in range(400):
        low = label[faces].min(1)
        before = label.copy()
        for i in range(3):
            np.minimum.at(label, faces[:, i], low)
        label = label[label]
        if (label == before).all():
            break
    return label


def compact(points, faces):
    used, back = np.unique(faces.ravel(), return_inverse=True)
    return points[used], back.reshape(-1, 3)


def tidy(points, faces, least):
    label = pieces(len(points), faces)
    size = np.bincount(label[faces[:, 0]], minlength=len(points))
    return compact(points, faces[size[label[faces[:, 0]]] >= least])


def raw_mesh(name, points, faces):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(points))
    me.vertices.foreach_set('co', np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1).astype('f4').ravel())
    me.loops.add(len(faces) * 3)
    me.loops.foreach_set('vertex_index', faces.astype('i4').ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', np.arange(len(faces), dtype='i4') * 3)
    me.update(calc_edges=True)
    return me


def reduce(points, faces, target):
    if len(faces) <= target:
        return points, faces
    me = raw_mesh('bruta', points, faces)
    o = bpy.data.objects.new('bruta', me)
    bpy.context.scene.collection.objects.link(o)
    modifier(o, 'DECIMATE', ratio=target / len(faces))
    apply(o)
    me = o.data
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    tri = np.empty(len(me.loop_triangles) * 3, 'i4')
    me.loop_triangles.foreach_get('vertices', tri)
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    co = co.reshape(-1, 3)
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), tri.reshape(-1, 3)


def carve(spec):
    file = costa_store.path(spec, f'malha{spec.get("tris", (9000, 2200))[0]}-{spec.get("tris", (9000, 2200))[1]}')
    if os.path.exists(file):
        return dict(np.load(file))
    made = costa_store.sculpt(spec)
    g = made.g
    many, few = spec.get('tris', (9000, 2200))
    points, faces = polygons(g, made.field)
    label = pieces(len(points), faces)
    low = np.full(len(points), 1e9)
    np.minimum.at(low, label, points[:, 1])
    size = np.bincount(label[faces[:, 0]], minlength=len(points))
    good = (low[label] < 0.5) & (size[label] > 60)
    faces = faces[good[faces[:, 0]]]
    faces = faces[points[faces][:, :, 1].max(1) > g.lo[1] + g.voxel * 1.6]
    out = {}
    if made.turf is not None and made.turf.any:
        points[:, 1] -= 0.75 * np.clip((-made.turf.at(points) - 0.1) / 0.5, 0, 1)
        grid, field = made.turf.volume(spec.get('turf_voxel', 0.5))
        tp, tf = polygons(grid, field)
        tl = pieces(len(tp), tf)
        size = np.bincount(tl[tf[:, 0]], minlength=len(tp))
        tf = tf[size[tl[tf[:, 0]]] > 260]
        if len(tf):
            tp, tf = tidy(*reduce(*compact(tp, tf), few), 16)
            tn = grid.gradient(blur(field, 1), tp.astype(F4), grid.voxel * 1.2)
            out.update(turf_points=tp, turf_faces=tf, turf_normals=tn, turf_dark=made.occlusion(tp + tn * 0.25, tn, (1.4, 3.5, 8), (0.3, 0.35, 0.3)))
    points, faces = tidy(*reduce(*compact(points, faces), many), 10)
    normals = g.gradient(blur(made.field, 1), points.astype(F4), g.voxel)
    out.update(points=points, faces=faces, normals=normals, dark=made.occlusion(points, normals))
    np.savez_compressed(file, **out)
    return out


def boxed(points, faces, seed=0):
    corner = points[faces]
    face = np.abs(np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]))
    face[:, 1] *= 0.7
    axis = face.argmax(1)
    pick = np.array([[2, 1], [0, 2], [0, 1]])[axis]
    rows = np.arange(len(faces))[:, None]
    uv = np.stack([corner[rows, [[0, 1, 2]], pick[:, :1]], corner[rows, [[0, 1, 2]], pick[:, 1:]]], -1)
    return uv + axis[:, None, None] * 2.7 + seed


def solid(name, points, faces, normals, dark, m, at, crisp=0.35):
    points = points + np.array([at[0], 0, at[1]], 'f4')
    me = raw_mesh(name, points, faces)
    me.materials.append(mat(m))
    me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    flat = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('normal', flat)
    own = np.stack([normals[:, 0], -normals[:, 2], normals[:, 1]], 1)
    mixed = own * (1 - crisp) + flat.reshape(-1, 3) * crisp
    mixed /= np.maximum(np.linalg.norm(mixed, axis=1, keepdims=True), 1e-6)
    me.normals_split_custom_set_from_vertices(mixed.tolist())
    me.uv_layers.new(name='UVMap')
    flat_uv = np.zeros(len(faces) * 6, 'f4') if m in ('cliff', 'turf') else boxed(points, faces, len(name) * 0.7).astype('f4').ravel()
    me.uv_layers[0].data.foreach_set('uv', flat_uv)
    a = me.attributes.new('cava', 'FLOAT', 'POINT')
    a.data.foreach_set('value', (np.clip(dark, 0, 0.95) + 0.02).astype('f4'))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def stand(spec):
    data = carve(spec)
    x, z = spec['at']
    made = [solid(spec['name'], data['points'], data['faces'], data['normals'], data['dark'], spec.get('rock', 'cliff'), (x, z))]
    if 'turf_points' in data:
        made.append(solid(spec['name'] + ' relva', data['turf_points'], data['turf_faces'], data['turf_normals'], data['turf_dark'], 'turf', (x, z), 0.2))
    return made


class Coast(Biome):
    def _bake(self, o, kind, layer, samples):
        super()._bake(o, kind, layer, samples)
        hollow = o.data.attributes.get('cava')
        if kind != 'AO' or not hollow:
            return
        me = o.data
        dark = np.empty(len(me.vertices), 'f4')
        hollow.data.foreach_get('value', dark)
        vertex = np.empty(len(me.loops), 'i4')
        me.loops.foreach_get('vertex_index', vertex)
        dark = dark[vertex]
        attr = me.color_attributes[layer]
        flat = np.empty(len(me.loops) * 4, 'f4')
        attr.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        rock = dark > 0.01
        flat[rock, :3] = np.sqrt(np.clip(flat[rock, :3], 0, 1)) * (1 - dark[rock])[:, None]
        attr.data.foreach_set('color', flat.ravel())
