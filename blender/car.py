import importlib, math, os, random, sys, time
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import car_lib as L
import car_sight

MODULES = ['car_body', 'car_ext', 'car_wheel', 'car_under', 'car_interior', 'car_cargo']
DATA = os.path.join(K.SRC, 'car', 'bake')
TEX = os.path.join(K.SRC, 'car', 'tex')
GLB = os.path.join(K.OUT, 'car.glb')
os.makedirs(DATA, exist_ok=True)
SIZE = 2048
CONTACT = (3.1, 5.4)
DENSITY = {'shell': 0.12, 'liner': 0.45, 'cast': 0.6, 'galvanised': 0.6, 'exhaust': 0.6, 'rubber': 0.8, 'steel_dark': 0.7, 'paint_black': 1.25, 'paint_white': 1.0, 'stripe_white': 1.0}
FILMED = ('glass', 'light_', 'contact')


def assemble(lod):
    L.LOD = lod
    L.STATIC.clear()
    L.NODES.clear()
    random.seed(7)
    np.random.seed(7)
    for name in MODULES:
        importlib.import_module(name).build()
    return L.join(L.STATIC)


def components(p):
    q = p.copy()
    L.weld(q)
    parent = np.arange(len(q.v))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for f in q.f:
        ids = [find(i) for i in f if i >= 0]
        m = min(ids)
        for i in ids:
            parent[i] = m
    return np.array([find(f[0]) for f in q.f])


def edit(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def uv_islands(p, uv):
    q = p.copy()
    L.weld(q)
    mask = q.f >= 0
    faces = np.repeat(np.arange(len(q.f)), mask.sum(1))
    keys = np.round(np.concatenate([q.f[mask][:, None].astype(float), uv[mask] * 1e5], 1)).astype(np.int64)
    _, corner = np.unique(keys, axis=0, return_inverse=True)
    corner = corner.ravel()
    parent = np.arange(len(q.f))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    order = np.argsort(corner, kind='stable')
    for i, j in zip(order[:-1], order[1:]):
        if corner[i] == corner[j]:
            a, b = find(faces[i]), find(faces[j])
            if a != b:
                parent[max(a, b)] = min(a, b)
    return np.array([find(i) for i in range(len(q.f))])


def split_rings(p, uv):
    isl = uv_islands(p, uv)
    corners = np.where((p.f >= 0)[..., None], uv, uv[:, :1])
    lo, hi = corners.min(1), corners.max(1)
    e, f = uv[:, 2] - uv[:, 0], np.where((p.f[:, 3] < 0)[:, None], uv[:, 2], uv[:, 3]) - uv[:, 1]
    area = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2
    ids, inv = np.unique(isl, return_inverse=True)
    n = len(ids)
    a, b = np.full((n, 2), 1e9), np.full((n, 2), -1e9)
    np.minimum.at(a, inv, lo)
    np.maximum.at(b, inv, hi)
    size = np.maximum(b - a, 1e-9)
    use = np.bincount(inv, area, n) / (size[:, 0] * size[:, 1])
    ring = (use < 0.42) & (size.min(1) > np.percentile(size.max(1), 80))
    mid = corners.mean(1)
    rel = (mid - (a + b)[inv] / 2) / size[inv]
    side = np.floor((np.degrees(np.arctan2(rel[:, 1], rel[:, 0])) + 45) / 90).astype(int) % 4
    shift = np.where(ring[inv], side + 1, 0)
    print(f'ilhas {n}, aneis cortados {int(ring.sum())}')
    return uv + shift[:, None, None] * np.array([40.0, 0.0])


def unwrap(p):
    t = time.time()
    o = L.to_object(p, 'atlas')
    layer = o.data.uv_layers.new(name='Atlas')
    o.data.uv_layers.active = layer
    edit(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mask = p.f >= 0
    uv = np.empty(len(o.data.loops) * 2, 'f4')
    o.data.uv_layers['Atlas'].data.foreach_get('uv', uv)
    full = np.zeros((len(p.f), 4, 2))
    full[mask] = uv.reshape(-1, 2)
    comp = components(p)
    order = np.argsort(comp, kind='stable')
    first = {}
    for i in order:
        first.setdefault(comp[i], i)
    groups = [L.FINISH[n][0] for n in L.NAMES]
    weight = np.array([DENSITY.get(n, 0.62 if g == 'cabin' else 1.0) for n, g in zip(L.NAMES, groups)])
    k = weight[p.fin[[first[c] for c in comp]]]
    full *= k[:, None, None]
    full = split_rings(p, full)
    o.data.uv_layers['Atlas'].data.foreach_set('uv', full[mask].astype('f4').ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.0011, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.uv_layers['Atlas'].data.foreach_get('uv', uv)
    full[mask] = uv.reshape(-1, 2)
    print(f'atlas em {time.time() - t:.1f}s, uso {coverage(p, full):.2f}')
    return o, full


def coverage(p, uv):
    a, b, c = uv[:, 0], uv[:, 1], uv[:, 2]
    d = np.where((p.f[:, 3] < 0)[:, None], c, uv[:, 3])
    e, f = c - a, d - b
    return float(np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum() / 2)


def bake_setup(samples):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    K.gpu()
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.cycles.use_adaptive_sampling = False
    s.cycles.max_bounces = 2
    s.render.bake.margin = 6
    s.render.bake.margin_type = 'EXTEND'
    s.render.bake.use_clear = True
    return s


def bake_material(name, image, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    if kind == 'edge':
        e = t.nodes.new('ShaderNodeEmission')
        ao = t.nodes.new('ShaderNodeAmbientOcclusion')
        ao.inside = True
        ao.only_local = True
        ao.samples = 16
        ao.inputs['Distance'].default_value = 0.011
        sub = t.nodes.new('ShaderNodeMath')
        sub.operation = 'SUBTRACT'
        sub.inputs[0].default_value = 1.0
        t.links.new(ao.outputs['AO'], sub.inputs[1])
        t.links.new(sub.outputs[0], e.inputs['Color'])
        t.links.new(e.outputs[0], out.inputs[0])
    else:
        d = t.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs[0].default_value = (1, 1, 1, 1)
        t.links.new(d.outputs[0], out.inputs[0])
    if image:
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = image
        t.nodes.active = n
        n.select = True
    return m


def new_image(name, w, h):
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    return img


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, 'f4')
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)[..., 0]


def use(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), 'i4'))


def ground():
    bm = K.bmesh.new()
    K.bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=8)
    me = bpy.data.meshes.new('ground')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('ground', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def spawn(names):
    import car_preview as P
    return {n: P.place(n, *L.NODES[n]) for n in names}


def bake_atlas():
    p = assemble(0)
    print('estatico', p.tris())
    o, uv = unwrap(p)
    s = bake_setup(192)
    s.world.light_settings.distance = 0.55
    plain = bake_material('plain', None, 'ao')
    g = ground()
    use(g, plain)
    others = spawn([n for n in L.NODES if n.startswith(('wheel_', 'calliper_', 'spare', 'suspension', 'steering'))])
    for q in others.values():
        use(q, plain)
    res = {}
    for kind, samples in (('ao', 256), ('edge', 24)):
        t = time.time()
        img = new_image(kind, SIZE, SIZE)
        use(o, bake_material(kind, img, kind))
        edit(o)
        o.data.uv_layers.active = o.data.uv_layers['Atlas']
        s.cycles.samples = samples
        bpy.ops.object.bake(type={'ao': 'AO', 'edge': 'EMIT'}[kind], uv_layer='Atlas')
        res[kind] = pixels(img)
        print(f'{kind} {time.time() - t:.1f}s media {res[kind].mean():.3f} max {res[kind].max():.2f}')
    np.savez_compressed(os.path.join(DATA, 'atlas.npz'), uv=uv.astype('f4'), ao=res['ao'].astype('f2'), edge=res['edge'].astype('f2'), faces=len(p.f))


def bake_corner(o, distance, samples):
    s = bake_setup(samples)
    s.world.light_settings.distance = distance
    s.render.bake.target = 'VERTEX_COLORS'
    a = o.data.color_attributes.get('AO') or o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
    o.data.color_attributes.active_color = a
    use(o, bake_material('corner', None, 'ao'))
    edit(o)
    bpy.ops.object.bake(type='AO')
    c = np.empty(len(o.data.loops) * 4, 'f4')
    o.data.color_attributes['AO'].data.foreach_get('color', c)
    s.render.bake.target = 'IMAGE_TEXTURES'
    return c.reshape(-1, 4)[:, 0]


def bake_nodes(lod):
    p = assemble(lod)
    plain = bake_material('plain', None, 'ao')
    body = L.to_object(p, 'body')
    use(body, plain)
    g = ground()
    use(g, plain)
    solid = [n for n in L.NODES if not n.startswith(FILMED)]
    objs = spawn(solid)
    for o in objs.values():
        use(o, plain)
    out = {}

    def only(*names):
        for n, o in objs.items():
            o.hide_render = n not in names
    wheels = [n for n in solid if n.startswith('wheel_')]
    t = time.time()
    body.hide_render = g.hide_render = True
    only('wheel_fr')
    out['wheel'] = bake_corner(objs['wheel_fr'], 0.070, 256) * bake_corner(objs['wheel_fr'], 0.32, 256) ** 0.9
    if lod == 0:
        only('wheel_fr', 'calliper_fr')
        out['calliper_fr'] = bake_corner(objs['calliper_fr'], 0.10, 128)
        out['calliper_fl'] = out['calliper_fr']
        body.hide_render = g.hide_render = False
        only(*wheels, 'suspension', 'steering_wheel')
        out['suspension'] = bake_corner(objs['suspension'], 0.45, 192)
        out['steering_wheel'] = bake_corner(objs['steering_wheel'], 0.30, 128)
        for n in ('cargo_natal', 'cargo_praia', 'cargo_serra'):
            only(n, 'spare')
            out[n] = bake_corner(objs[n], 0.22, 192)
            print(n, f'{time.time() - t:.1f}s')
        for n in ('antenna', 'wiper_l', 'wiper_r'):
            only(n)
            out[n] = bake_corner(objs[n], 0.10, 64)
        only(*wheels, 'suspension')
        contact(g)
    else:
        body.hide_render = g.hide_render = False
        only(*wheels, 'spare', 'suspension', 'steering_wheel', 'antenna', *[n for n in solid if n.startswith('calliper')])
        out['body'] = bake_corner(body, 0.55, 192)
        for n in ('suspension', 'steering_wheel', 'antenna', 'calliper_fl', 'calliper_fr', 'calliper_rl', 'calliper_rr'):
            out[n] = bake_corner(objs[n], 0.35, 64)
    np.savez_compressed(os.path.join(DATA, f'nodes{lod}.npz'), **{k: v.astype('f2') for k, v in out.items()})
    print(f'vertices assados em {time.time() - t:.1f}s', {k: round(float(v.mean()), 2) for k, v in out.items()})


def contact(g):
    w, d = CONTACT
    bpy.data.objects.remove(g)
    me = bpy.data.meshes.new('contact')
    me.from_pydata([K.P(-w / 2, 0, d / 2), K.P(w / 2, 0, d / 2), K.P(w / 2, 0, -d / 2), K.P(-w / 2, 0, -d / 2)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', np.array([0, 0, 1, 0, 1, 1, 0, 1], 'f4'))
    o = bpy.data.objects.new('contact', me)
    bpy.context.scene.collection.objects.link(o)
    img = new_image('contact', 192, 320)
    use(o, bake_material('contact', img, 'ao'))
    s = bake_setup(512)
    s.world.light_settings.distance = 1.6
    edit(o)
    bpy.ops.object.bake(type='AO')
    np.save(os.path.join(DATA, 'contact.npy'), pixels(img))


def signature(part):
    return np.array([len(part.f), len(part.v), round(float(np.abs(part.v).sum()) * 1e3)], 'i8')


def watch(seconds=48):
    start = time.time()
    p = assemble(0)
    path = os.path.join(DATA, 'sight.npz')
    jobs = {'body': (p, (0, 0, 0)), 'wheel': (L.WHEEL, None), 'suspension': (L.NODES['suspension'][0], (0, 0, 0))}
    old = dict(np.load(path)) if os.path.exists(path) else {}
    marks = {}
    for name, (part, _) in jobs.items():
        fresh = name in old and np.array_equal(old.get(name + '_key'), signature(part))
        marks[name] = old[name] if fresh else np.full(len(part.f), -1, 'i1')
    around, body = car_sight.eyes(), car_sight.tree([p])
    until = time.time() + seconds
    done = car_sight.look(L.WHEEL, marks['wheel'], car_sight.sphere(300, 1.3, (0, 0, 0)), car_sight.tree([L.WHEEL]), until)
    done = car_sight.look(jobs['suspension'][0], marks['suspension'], around, body, until, ((0, 0, 0), (0, -0.09, 0), (0, 0.09, 0))) and done
    done = car_sight.look(p, marks['body'], around, body, until) and done
    np.savez_compressed(path, **marks, **{name + '_key': signature(part) for name, (part, _) in jobs.items()})
    for name, (part, _) in jobs.items():
        tris = np.where(part.f[:, 3] >= 0, 2, 1)
        print(name, 'faltam', int((marks[name] < 0).sum()), 'faces, ocultos', int(tris[marks[name] == 0].sum()), 'de', int(tris.sum()), 'triangulos')
    print('visibilidade', 'completa' if done else 'parcial: rode de novo', f'{time.time() - start:.1f}s')


def smooth_image(a, r):
    k = np.exp(-0.5 * (np.arange(-3, 4) / r) ** 2)
    k /= k.sum()
    p = np.pad(a, 3, mode='edge')
    p = np.apply_along_axis(lambda m: np.convolve(m, k, 'same'), 0, p)
    p = np.apply_along_axis(lambda m: np.convolve(m, k, 'same'), 1, p)
    return p[3:-3, 3:-3]


def write_png(name, a):
    h, w = a.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), 'f4')
    rgba[..., :3] = np.clip(a, 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(DATA, name + '.png')
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def textures():
    d = np.load(os.path.join(DATA, 'atlas.npz'))
    ao = np.clip(d['ao'].astype('f4'), 0, 1)
    raw = d['edge'].astype('f4')
    edge = np.clip((raw - 0.05) * 2.2, 0, 1) * (1 - np.clip((raw - 0.62) / 0.2, 0, 1))
    write_png('body_ao', np.repeat(smooth_image(ao, 0.6)[..., None], 3, -1))
    write_png('body_edge', np.repeat(smooth_image(edge, 0.6)[..., None], 3, -1))
    c = np.load(os.path.join(DATA, 'contact.npy'))
    h, w = c.shape
    y, x = np.mgrid[0:h, 0:w]
    fade = np.minimum(np.minimum(x, w - 1 - x) / (w * 0.10), np.minimum(y, h - 1 - y) / (h * 0.07)).clip(0, 1)
    fade = fade * fade * (3 - 2 * fade)
    k = (1 - np.clip(c, 0, 1)) * fade
    write_png('contact', np.repeat(k[..., None], 3, -1))


def gltf_output():
    g = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if 'Occlusion' not in [i.name for i in g.interface.items_tree]:
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def slot_image(m, path, slot, color=False):
    t = m.node_tree
    b = K.principled(m)
    n = t.nodes.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(path, check_existing=True)
    n.image.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    if slot == 'normal':
        nm = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(n.outputs[0], nm.inputs['Color'])
        t.links.new(nm.outputs[0], b.inputs['Normal'])
    elif slot == 'occlusion':
        g = t.nodes.new('ShaderNodeGroup')
        g.node_tree = gltf_output()
        t.links.new(n.outputs[0], g.inputs['Occlusion'])
    elif slot == 'emission':
        t.links.new(n.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 1
    else:
        t.links.new(n.outputs[0], b.inputs['Base Color'])
        if slot == 'mask':
            t.links.new(n.outputs[1], b.inputs['Alpha'])


def materials():
    shade, edge = os.path.join(DATA, 'body_ao.png'), os.path.join(DATA, 'body_edge.png')
    out = {}
    for name, slots in {
        'paint': [(shade, 'occlusion'), (os.path.join(TEX, 'dirt.png'), 'normal')],
        'trim': [(edge, 'occlusion'), (os.path.join(TEX, 'grain_n.png'), 'normal')],
        'wheel': [(os.path.join(TEX, 'wheel_n.png'), 'normal'), (os.path.join(TEX, 'wheel_c.png'), 'occlusion')],
        'moving': [(os.path.join(TEX, 'wheel_l.png'), 'occlusion')],
        'cabin': [], 'glass': [], 'cargo': [], 'bulb': [], 'lod1': [],
        'fir': [(os.path.join(TEX, 'fir.png'), 'mask')],
        'contact': [(os.path.join(DATA, 'contact.png'), 'base')],
        'light_interior': [(os.path.join(TEX, 'dash.png'), 'emission')],
        'light': [],
    }.items():
        m = K.material(name, '#808080', 0.5)
        for path, slot in slots:
            slot_image(m, path, slot, color=slot in ('emission', 'mask'))
        out[name] = m
    return out


def finished(p, name, material, uv=None, ao=None, parent=None, colors=True):
    q = p.copy() if uv is not None else p
    if uv is not None:
        q.uv = uv
    if q.uv is None:
        q.uv = np.zeros((len(q.f), 4, 2))
    q.uv = np.nan_to_num(q.uv)
    o = L.to_object(q, name)
    mask = q.f >= 0
    me = o.data
    if colors:
        table = np.array([[*(int(L.FINISH[n][1][i:i + 2], 16) / 255 for i in (1, 3, 5))] for n in L.NAMES])
        fin = np.array([L.FINISH[n][2:5] for n in L.NAMES], float)
        ids = np.repeat(q.fin, mask.sum(1))
        c = np.ones((len(ids), 4), 'f4')
        c[:, :3] = table[ids]
        if ao is not None:
            c[:, 3] = np.clip(ao, 0, 1)
        att = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        att.data.foreach_set('color', c.ravel())
        f = me.attributes.new('_FINISH', 'FLOAT_VECTOR', 'CORNER')
        f.data.foreach_set('vector', fin[ids].astype('f4').ravel())
    me.attributes.remove(me.attributes['fin'])
    me.materials.append(material)
    if parent:
        o.parent = parent
    return o


def empty(name, pivot=None, rot=None, parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    if pivot is not None:
        e.location = K.P(*pivot)
    if rot is not None:
        c = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
        e.rotation_mode = 'QUATERNION'
        e.rotation_quaternion = K.Matrix((c @ np.asarray(rot) @ c.T).tolist()).to_quaternion()
    if parent:
        e.parent = parent
    return e


def subset_corner(p, mask, *arrays):
    keep = np.repeat(mask, (p.f >= 0).sum(1))
    return [None if a is None else a[keep] for a in arrays]


def wrap_wheel(p):
    base = np.floor(p.uv[..., 0].min(1))
    p.uv = np.stack([(p.uv[..., 0] - base[:, None]) / 2, p.uv[..., 1]], -1)
    return p


def pieces(p, ao=None, uv=None):
    groups = np.array([L.FINISH[n][0] for n in L.NAMES])[p.fin]
    for g in dict.fromkeys(groups):
        m = groups == g
        q = L.subset(p, m)
        yield g, q, None if uv is None else uv[m], subset_corner(p, m, ao)[0]


def export():
    textures()
    mats = materials()
    p = assemble(0)
    d = np.load(os.path.join(DATA, 'atlas.npz'))
    assert int(d['faces']) == len(p.f), 'atlas velho: rode bake'
    ao0 = {k: v.astype('f4') for k, v in np.load(os.path.join(DATA, 'nodes0.npz')).items()}
    sight = np.load(os.path.join(DATA, 'sight.npz'))

    def shown(name, part):
        assert np.array_equal(sight[name + '_key'], signature(part)) and (sight[name] >= 0).all(), f'visibilidade velha de {name}: rode sight'
        return sight[name] > 0
    root = empty('body')
    keep = shown('body', p)
    for g, q, uv, _ in pieces(L.subset(p, keep), uv=d['uv'].astype(float)[keep]):
        finished(q, f'body_{g}', mats[g], uv=uv, parent=root)
    turn = L.rotation('y', math.pi)
    keep = shown('wheel', L.WHEEL)
    wheel_part, wheel_shade = wrap_wheel(L.subset(L.WHEEL, keep)), subset_corner(L.WHEEL, keep, ao0['wheel'])[0]
    wheel_mesh = None
    calliper = None
    for name, (part, pivot, rot) in list(L.NODES.items()):
        if name.startswith('wheel_') or name == 'spare':
            e = empty(name, pivot)
            if wheel_mesh is None:
                o = finished(wheel_part, 'wheel_mesh', mats['wheel'], ao=wheel_shade)
                wheel_mesh = o.data
            else:
                o = bpy.data.objects.new('wheel_mesh', wheel_mesh)
                bpy.context.scene.collection.objects.link(o)
            o.name = name + '_mesh'
            o.parent = e
            if name == 'spare':
                o.rotation_euler = (0, 0, -math.pi / 2)
            elif name[-1] == 'l':
                o.rotation_euler = (0, 0, math.pi)
            continue
        e = empty(name, pivot, rot)
        if name.startswith('light_'):
            finished(part, name + '_mesh', mats['light_interior'] if name == 'light_interior' else mats['light'], parent=e, colors=False)
            continue
        ao = ao0.get(name, ao0.get({'calliper_rl': 'calliper_fl', 'calliper_rr': 'calliper_fr'}.get(name, ''), None))
        if name == 'suspension':
            keep = shown(name, part)
            part, ao = L.subset(part, keep), subset_corner(part, keep, ao)[0]
        for g, q, uv, a in pieces(part, ao):
            mat = mats['moving'] if g in ('trim', 'cabin') else mats[g]
            finished(q, f'{name}_{g}', mat, ao=a, parent=e)
    empty('cargo_lucas')
    w, l = CONTACT
    surf = L.Plane((0, 0, 0), (1, 0, 0), (0, 0, -1))
    xs, zs = np.linspace(-w / 2, w / 2, 9), np.linspace(-l / 2, l / 2, 15)
    v = [(x, 0, z) for z in zs for x in xs]
    f = [(j * 9 + i, (j + 1) * 9 + i, (j + 1) * 9 + i + 1, j * 9 + i + 1) for j in range(14) for i in range(8)]
    c = L.Part(v, f)
    c.uv = np.stack([c.v[c.f][..., 0] / w + 0.5, 0.5 - c.v[c.f][..., 2] / l], -1)
    finished(c, 'contact_mesh', mats['contact'], parent=empty('contact'), colors=False)

    low = assemble(1)
    ao1 = {k: v.astype('f4') for k, v in np.load(os.path.join(DATA, 'nodes1.npz')).items()}
    top = empty('car_lod1')
    parts, shade, hidden = [low], [ao1['body']], [np.zeros(len(low.f), bool)]
    for n in ('suspension', 'steering_wheel', 'antenna', 'calliper_fl', 'calliper_fr', 'calliper_rl', 'calliper_rr'):
        part, pivot, rot = L.NODES[n]
        q = L.ensure(part.copy())
        q.uv = None
        if rot is not None:
            q.matrix(rot)
        if pivot is not None:
            q.move(*pivot)
        parts.append(q)
        shade.append(ao1[n])
        hidden.append(np.ones(len(q.f), bool))
    everything = L.join(parts)
    everything.uv = None
    shade = np.concatenate(shade)
    group = lambda test: np.array([test(n) for n in L.NAMES])[everything.fin]
    mid = np.nanmean(np.where((everything.f >= 0)[..., None], everything.v[everything.f], np.nan), 1)
    under = (mid[:, 1] < 0.56) & (np.abs(mid[:, 0]) < 0.80) & (np.abs(mid[:, 2]) < 1.85)
    black, white = group(lambda n: n == 'paint_black'), group(lambda n: n in ('paint_white', 'stripe_white'))
    marks = group(lambda n: n in ('mark_white', 'mark_black'))
    cabin = group(lambda n: L.FINISH[n][0] == 'cabin')
    under = (under | np.concatenate(hidden)) & ~(black | white | marks | cabin)
    for key, m in (('black', black), ('white', white), ('marks', marks), ('cabin', cabin), ('under', under), ('trim', ~(black | white | marks | cabin | under))):
        print('lod1', key, L.subset(everything, m).tris())
        finished(L.subset(everything, m), 'lod1_' + key, mats['lod1'], ao=subset_corner(everything, m, shade)[0], parent=top)
    glass = L.NODES['glass'][0]
    finished(glass, 'lod1_glass', mats['glass'], parent=top)
    wheel_low = wrap_wheel(L.WHEEL.copy())
    finished(wheel_low, 'lod1_wheel', mats['wheel'], ao=ao1['wheel'], parent=top)
    print('lod1', everything.tris(), 'vidro', glass.tris(), 'roda', wheel_low.tris(), 'total', everything.tris() + glass.tris() + 5 * wheel_low.tris())
    bpy.context.view_layer.update()
    K.export(GLB, images=True, export_vertex_color='NAME', export_vertex_color_name='Color', export_all_vertex_colors=False, export_yup=True, export_apply=False)


if __name__ == '__main__':
    K.reset(7)
    for job in K.args() or ['atlas', 'nodes', 'export']:
        t = time.time()
        {'atlas': bake_atlas, 'nodes': lambda: bake_nodes(0), 'low': lambda: bake_nodes(1), 'sight': watch, 'export': export}[job]()
        print(f'{job}: {time.time() - t:.1f}s')
