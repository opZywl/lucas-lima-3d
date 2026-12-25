import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils.bvhtree import BVHTree
from people_bake import CARDS, TURN, part
from people_cast import CAST, LODS
from people_rig import BONES, INDEX, SOURCE, nearest
import people_wear as wear

BASE = os.path.join(SRC, 'people')
AXES = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], 'f8')
BACK = AXES.T
ZONES = {'plain': 0, 'top': 1, 'bottom': 2, 'accent': 3, 'card': 4}


def corner_data(me):
    n = len(me.loops)
    normal = np.empty(n * 3, 'f4')
    me.corner_normals.foreach_get('vector', normal)
    uv = np.empty(n * 2, 'f4')
    me.uv_layers['atlas'].data.foreach_get('uv', uv)
    vertex = np.empty(n, 'i4')
    me.loops.foreach_get('vertex_index', vertex)
    return normal.reshape(-1, 3), uv.reshape(-1, 2), vertex


def positions(me):
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def reduce_groups(body):
    groups = [INDEX[nearest(g.name)] for g in body.vertex_groups]
    weights = np.zeros((len(body.data.vertices), len(BONES)), 'f4')
    for i, v in enumerate(body.data.vertices):
        for g in v.groups:
            weights[i, groups[g.group]] += g.weight
    total = weights.sum(1, keepdims=True)
    return weights / np.maximum(total, 1e-6)


def limit(weights, count=4):
    order = np.argsort(-weights, axis=1)[:, :count]
    top = np.take_along_axis(weights, order, axis=1)
    top /= np.maximum(top.sum(1, keepdims=True), 1e-6)
    whole = np.floor(top * 255).astype('i4')
    whole[:, 0] += 255 - whole.sum(1)
    order = np.where(whole > 0, order, 0)
    return order.astype('u1'), whole.astype('u1')


def rig_data(rig, scale=1.0):
    place = np.empty((len(BONES), 3))
    turn = np.empty((len(BONES), 3, 3))
    names = {nearest(b.name): b for b in rig.data.bones if b.name.split(' ', 1)[-1] in SOURCE.values()}
    for i, bone in enumerate(BONES):
        m = TURN @ rig.matrix_world @ names[bone].matrix_local
        place[i] = AXES @ np.array(m.translation)
        turn[i] = AXES @ np.array(m.to_3x3().normalized())
    eyes = {}
    for b in rig.data.bones:
        if b.name.endswith((' LEye', ' REye')):
            eyes[b.name[-4]] = AXES @ np.array((TURN @ rig.matrix_world @ b.matrix_local).translation)
    return place, turn, eyes


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-8) ** (1 / 2.4) - 0.055)


def islands_of(tri, uv):
    parent = list(range(len(tri)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    seen = {}
    for t, corners in enumerate(tri):
        for c, v in enumerate(corners):
            key = (int(v), round(float(uv[t, c, 0]), 5), round(float(uv[t, c, 1]), 5))
            if key in seen:
                parent[find(t)] = find(seen[key])
            else:
                seen[key] = t
    return np.array([find(t) for t in range(len(tri))])


def zones(name, me, weights, groups, island):
    spec = CAST[name]
    maps = np.load(os.path.join(BASE, 'bake', name, 'maps.npz'))
    color = srgb(maps['color'].astype('f4'))
    normal, uv, vertex = corner_data(me)
    co = positions(me) @ AXES.T
    kinds = [part(m.name) for m in me.materials]
    size = color.shape[0]

    def look(points):
        x = np.clip((points[:, 0] * size).astype(int), 0, size - 1)
        y = np.clip(((1 - points[:, 1]) * size).astype(int), 0, size - 1)
        return color[y, x]

    head = INDEX['head']
    face = [p.index for p in me.polygons if kinds[p.material_index] == 'head' and all(co[v, 2] < 0 and weights[v, head] > 0.9 for v in p.vertices)]
    tone = np.median(np.concatenate([look(uv[list(me.polygons[i].loop_indices)]) for i in face]), axis=0)

    def chroma(rgb):
        total = rgb.sum(-1, keepdims=True) + 0.05
        return rgb / total

    islands = {}
    skin = np.zeros(len(me.polygons), bool)
    samples = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]], 'f4')
    samples /= samples.sum(1, keepdims=True)
    for p in me.polygons:
        islands.setdefault(int(island[p.index]), []).append(p.index)
        if kinds[p.material_index] == 'body':
            rgb = np.median(look(samples @ uv[list(p.loop_indices)]), axis=0)
            near = np.linalg.norm(chroma(rgb) - chroma(tone))
            skin[p.index] = near < spec.get('skin', 0.05) and spec.get('dim', 0.45) < (rgb.sum() + 0.05) / (tone.sum() + 0.05) < 1.75
    zone = np.array([ZONES['card'] if kinds[p.material_index] == 'opacity' else 0 for p in me.polygons], 'i4')
    grip = [i for i, bone in enumerate(BONES) if bone.startswith(('hand', 'thumb', 'index', 'fingers'))]
    report = []
    for faces in islands.values():
        if kinds[me.polygons[faces[0]].material_index] != 'body':
            continue
        points = co[[v for i in faces for v in me.polygons[i].vertices]]
        area = sum(me.polygons[i].area for i in faces)
        bare = sum(me.polygons[i].area for i in faces if skin[i]) / max(area, 1e-9)
        low, high, middle = points[:, 1].min(), points[:, 1].max(), points[:, 1].mean()
        hip = spec['hip']
        kind = 'plain' if high < hip * 0.36 else 'top' if middle > hip * 1.03 or high > hip * 1.28 else 'bottom'
        spot = uv[[l for i in faces for l in me.polygons[i].loop_indices]] * size
        middle = ((spot[:, 0].min() + spot[:, 0].max()) / 2, size - (spot[:, 1].min() + spot[:, 1].max()) / 2)
        for label in ('plain', 'accent'):
            if any(x0 <= middle[0] <= x1 and y0 <= middle[1] <= y1 for x0, y0, x1, y1 in spec.get(label, [])):
                kind = label
        bones = weights[[v for i in faces for v in me.polygons[i].vertices]].sum(0)
        if bones[grip].sum() > bones.sum() * 0.5:
            bare = 1
            skin[faces] = True
        for i in faces:
            cloth = kind == 'bottom' and spec.get('legs') or (not skin[i] if bare < 0.8 else False)
            zone[i] = ZONES[kind] if cloth else 0
        report.append((round(area, 3), kind, round(bare, 2), round(float(low), 2), round(float(high), 2), round(middle[0]), round(middle[1])))
    report.sort(reverse=True)
    print('zonas', report[:10], 'tom', tone.round(2).tolist())
    ball = {g.index for g in groups if g.name.endswith((' LEye', ' REye'))}
    eye = [all(any(g.group in ball and g.weight > 0.9 for g in me.vertices[v].groups) for v in p.vertices) for p in me.polygons]
    sort = np.array([3 if eye[p.index] else 2 if kinds[p.material_index] in CARDS else 1 if kinds[p.material_index] == 'head' or skin[p.index] else 0 for p in me.polygons], 'u1')
    return zone, sort, tone


def to_object(name, co, tri, uv, weights, zone, extra=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata((co @ BACK.T).tolist(), [], tri.tolist())
    layer = me.uv_layers.new(name='atlas')
    layer.data.foreach_set('uv', uv.reshape(-1).astype('f4'))
    for label in ZONES:
        me.materials.append(material(label))
    me.polygons.foreach_set('material_index', zone.astype('i4'))
    me.polygons.foreach_set('use_smooth', [True] * len(tri))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for b, bone in enumerate(BONES):
        group = o.vertex_groups.new(name=bone)
        for i in np.nonzero(weights[:, b] > 1e-4)[0]:
            group.add([int(i)], float(weights[i, b]), 'REPLACE')
    return o


def from_object(o):
    me = o.data
    co = positions(me) @ AXES.T
    weights = np.zeros((len(me.vertices), len(BONES)), 'f4')
    for i, v in enumerate(me.vertices):
        for g in v.groups:
            weights[i, g.group] = g.weight
    weights /= np.maximum(weights.sum(1, keepdims=True), 1e-6)
    uv = np.empty(len(me.loops) * 2, 'f4')
    me.uv_layers['atlas'].data.foreach_get('uv', uv)
    tri = np.empty(len(me.loops), 'i4')
    me.loops.foreach_get('vertex_index', tri)
    zone = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('material_index', zone)
    return dict(co=co, tri=tri.reshape(-1, 3), uv=uv.reshape(-1, 3, 2), weights=weights, zone=zone)


class Surface:
    def __init__(self, piece, island):
        self.co, self.uv, self.tri = piece['co'], piece['uv'], piece['tri']
        self.parts = []
        for key in np.unique(island):
            ids = np.nonzero(island == key)[0]
            corners = self.co[self.tri[ids]].reshape(-1, 3)
            flat = np.concatenate([self.uv[ids].reshape(-1, 2), np.zeros((len(ids) * 3, 1))], 1)
            faces = np.arange(len(ids) * 3).reshape(-1, 3).tolist()
            self.parts.append((ids, BVHTree.FromPolygons([Vector(v) for v in corners], faces), BVHTree.FromPolygons([Vector(v) for v in flat], faces)))

    def sample(self, face, q):
        a, b, c = self.co[self.tri[face]]
        v0, v1, v2 = b - a, c - a, np.array(q) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = max(d00 * d11 - d01 * d01, 1e-14)
        v = min(max((d11 * d20 - d01 * d21) / den, 0), 1)
        w = min(max((d00 * d21 - d01 * d20) / den, 0), 1 - v)
        uv = self.uv[face]
        return uv[0] * (1 - v - w) + uv[1] * v + uv[2] * w

    def at(self, part, point, old):
        ids, tree, _ = part
        point = Vector(point)
        near = tree.find_nearest(point)[3]
        options = [self.sample(ids[k], q) for q, _, k, _ in tree.find_nearest_range(point, near + 0.0004)]
        return min(options, key=lambda uv: np.abs(uv - old).max())

    def project(self, piece):
        out = piece['uv'].copy()
        moved = kept = 0
        for t, tri in enumerate(piece['tri']):
            corners, old = piece['co'][tri], piece['uv'][t]
            middle, spot = Vector(corners.mean(0)), Vector((*old.mean(0), 0))
            best = None
            for part in self.parts:
                far = part[2].find_nearest(spot, 0.05)[3]
                near = part[1].find_nearest(middle, 0.12)[3] if far is not None else None
                if near is not None and (best is None or far * 100 + near * 40 < best[0]):
                    best = (far * 100 + near * 40, part)
            if best is None:
                continue
            fresh = np.stack([self.at(best[1], corners[c], old[c]) for c in range(3)])
            edges = np.maximum(np.linalg.norm(corners - corners[[1, 2, 0]], axis=1), 1e-5)
            before = (np.linalg.norm(old - old[[1, 2, 0]], axis=1) / edges).max()
            after = (np.linalg.norm(fresh - fresh[[1, 2, 0]], axis=1) / edges).max()
            if np.abs(fresh - old).max() > 0.07 or after > max(before * 1.8, 1.4):
                kept += 1
                continue
            moved = max(moved, np.abs(fresh - old).max())
            out[t] = fresh
        piece['uv'] = out
        return moved, kept


def simplify(piece, target):
    count = len(piece['tri'])
    if count <= target:
        return {k: piece[k] for k in ('co', 'tri', 'uv', 'weights', 'zone')}
    o = to_object('lod', piece['co'], piece['tri'], piece['uv'], piece['weights'], piece['zone'])
    modifier(o, 'DECIMATE', ratio=target / count, use_collapse_triangulate=True)
    apply(o)
    out = from_object(o)
    bpy.data.objects.remove(o)
    return out


def normals_from(source_tree, source_corner, source_normal, piece):
    co, tri = piece['co'], piece['tri']
    picked = np.empty((len(co), 3), 'f4')
    for i, p in enumerate(co):
        q, _, index, _ = source_tree.find_nearest(Vector(p))
        a, b, d = source_corner[index]
        v0, v1, v2 = b - a, d - a, np.array(q) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = max(d00 * d11 - d01 * d01, 1e-14)
        v = min(max((d11 * d20 - d01 * d21) / den, 0), 1)
        w = min(max((d00 * d21 - d01 * d20) / den, 0), 1 - v)
        picked[i] = source_normal[index][0] * (1 - v - w) + source_normal[index][1] * v + source_normal[index][2] * w
    picked /= np.maximum(np.linalg.norm(picked, axis=1, keepdims=True), 1e-6)
    corner = co[tri]
    flat = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
    flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-12)
    out = picked[tri]
    wrong = np.einsum('tcx,tx->tc', out, flat) < -0.15
    return np.where(wrong[:, :, None], flat[:, None, :], out).astype('f4')


def smooth_normals(piece, crease=50):
    corner = piece['co'][piece['tri']]
    flat = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
    unit = flat / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-12)
    key = np.unique(np.round(piece['co'], 5), axis=0, return_inverse=True)[1].reshape(-1)
    around = {}
    for t, tri in enumerate(piece['tri']):
        for v in tri:
            around.setdefault(int(key[v]), []).append(t)
    edge = math.cos(math.radians(crease))
    out = np.empty(piece['tri'].shape + (3,), 'f4')
    for t, tri in enumerate(piece['tri']):
        for c, v in enumerate(tri):
            total = sum(flat[o] for o in around[int(key[v])] if unit[o] @ unit[t] >= edge)
            size = np.linalg.norm(total)
            out[t, c] = total / size if size > 1e-12 else unit[t]
    return out


def bundle(pieces):
    rows = []
    for piece in pieces:
        joint, weight = limit(piece['weights'])
        tri = piece['tri']
        n = len(tri) * 3
        flat = tri.reshape(-1)
        row = np.empty((n, 20), 'f4')
        row[:, 0:3] = piece['co'][flat]
        row[:, 3:6] = piece['normal'].reshape(-1, 3)
        row[:, 6:8] = piece['uv'].reshape(-1, 2)
        row[:, 8:12] = joint[flat]
        row[:, 12:16] = weight[flat]
        row[:, 16] = np.repeat(piece['zone'], 3)
        row[:, 17] = piece.get('kind', 0)
        row[:, 18] = np.round(np.clip(piece['shrink'][flat], 0, 1) * 255) if 'shrink' in piece else 0
        row[:, 19] = piece.get('hair', np.zeros(len(piece['co'])))[flat] if 'hair' in piece else 0
        rows.append(row)
    rows = np.concatenate(rows)
    key = np.round(rows * np.array([2e4] * 3 + [200] * 3 + [8192] * 2 + [1] * 12, 'f4')).astype('i4')
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    index = inverse.reshape(-1)
    rows = rows[first]
    index = index.reshape(-1, 3)
    good = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])
    index = index[good]
    return dict(position=rows[:, 0:3], normal=rows[:, 3:6], uv=rows[:, 6:8], joints=rows[:, 8:12].astype('u1'), weights=rows[:, 12:16].astype('u1'), extra=rows[:, 16:20].astype('u1'), index=index.astype('u2'))


def build(name):
    start = time.time()
    bpy.ops.wm.open_mainfile(filepath=os.path.join(BASE, 'bake', name, 'body.blend'))
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    me = body.data
    place, turn, eyes = rig_data(rig)
    weights = reduce_groups(body)
    normal, uv, vertex = corner_data(me)
    co = positions(me) @ AXES.T
    ground = co[:, 1].min()
    co[:, 1] -= ground
    CAST[name]['hip'] = place[INDEX['hips'], 1]
    island = islands_of(vertex.reshape(-1, 3), uv.reshape(-1, 3, 2))
    zone, sort, tone = zones(name, me, weights, body.vertex_groups, island)
    kinds = np.array([part(m.name) for m in me.materials])
    group = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('material_index', group)
    card = kinds[group] == 'opacity'
    tri = vertex.reshape(-1, 3)
    normal = (normal @ AXES.T).reshape(-1, 3, 3)
    normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-6)
    middle = np.array([0, eyes['L'][1] + 0.035, place[INDEX['head'], 2]])
    if card.any():
        out = co[tri[card]] - middle
        out /= np.maximum(np.linalg.norm(out, axis=2, keepdims=True), 1e-6)
        mixed = normal[card] * 0.35 + out
        normal[card] = mixed / np.maximum(np.linalg.norm(mixed, axis=2, keepdims=True), 1e-6)
    whole = dict(co=co, tri=tri, uv=uv.reshape(-1, 3, 2), weights=weights, zone=zone, normal=normal)
    corners = co[tri]
    tree = BVHTree.FromPolygons([Vector(v) for v in co], tri.tolist())
    firm = ~np.isin(kinds[group], CARDS)
    solid = BVHTree.FromPolygons([Vector(v) for v in co], tri[firm].tolist())
    frame = wear.Frame(name, CAST[name]['rig'], co, tri[firm], solid, place, turn, eyes, weights)
    extras = [wear.make(kind, frame) for kind in CAST[name].get('wear', '').split()]
    result = {}
    surface = Surface(whole, island)
    for level, target in enumerate(LODS):
        if level == 0 and len(tri) <= target:
            piece = dict(whole)
        else:
            piece = simplify(whole, target)
            moved, kept = surface.project(piece)
            print(f'   uv ajustada em ate {moved * 1024:.0f} px, {kept} triangulos mantidos')
            piece['normal'] = normals_from(tree, corners, normal, piece)
        piece['shrink'] = frame.shrink(piece['co'], piece['weights'])
        pieces = [piece]
        for item in extras:
            small = dict(item) if level == 0 else simplify(item, max(16, int(len(item['tri']) * (0.4 if level == 1 else 0.14))))
            small['kind'] = item['kind']
            small['normal'] = smooth_normals(small, item.get('crease', 50))
            pieces.append(small)
        data = bundle(pieces)
        for key, value in data.items():
            result[f'{key}{level}'] = value
        print(f'lod{level}: {len(piece["tri"])} corpo, {len(data["index"])} total, {len(data["position"])} vertices')
    np.savez_compressed(os.path.join(BASE, 'bake', name, 'mesh.npz'), place=place, turn=turn, head=frame.head, ground=ground, wear=np.array([w['kind'] for w in extras], 'i4'), sort=sort, sortUv=uv.reshape(-1, 3, 2), tone=tone, **result)
    print(f'[build] {name} altura {co[:, 1].max():.3f} {time.time() - start:.1f}s')


if __name__ == '__main__':
    for who in args():
        build(who)
