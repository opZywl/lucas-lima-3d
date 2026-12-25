import bpy, bmesh, json, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'public', 'assets')
SRC = os.path.join(ROOT, 'assets-src')
OUT = os.path.join(ROOT, 'blender', 'out')
FONTS = os.path.join(ROOT, 'blender', 'fonts')
MATS = json.load(open(os.path.join(ROOT, 'shared', 'materials.json'), encoding='utf8'))
os.makedirs(OUT, exist_ok=True)


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def reset(seed=1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    np.random.seed(seed)
    noise.seed_set(seed)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.world = bpy.data.worlds.new('mundo')
    return scene


def P(x, y=0.0, z=0.0):
    return Vector((x, -z, y))


def linear(color):
    if not isinstance(color, str):
        return tuple(color)[:3]
    h = color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def collection(name, parent=None):
    coll = bpy.data.collections.get(name)
    if not coll:
        coll = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(coll)
    return coll


def _image(path, color):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return img


def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def material(name, color='#808080', rough=0.5, metal=0.0, emissive=None, power=0.0, opacity=1.0, coat=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = principled(m)
    b.inputs['Base Color'].default_value = (*linear(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emissive:
        b.inputs['Emission Color'].default_value = (*linear(emissive), 1)
        b.inputs['Emission Strength'].default_value = power
    if opacity < 1:
        b.inputs['Alpha'].default_value = opacity
        m.surface_render_method = 'BLENDED'
    m.diffuse_color = (*linear(color), opacity)
    return m


def textured(m, folder, size=1.0, tint='#ffffff', rough=None, files=('color.jpg', 'normal.jpg', 'arm.jpg')):
    t = m.node_tree
    b = principled(m)
    uv = t.nodes.new('ShaderNodeUVMap')
    mp = t.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / size,) * 3
    t.links.new(uv.outputs[0], mp.inputs[0])

    def tex(file, color):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = _image(os.path.join(folder, file), color)
        t.links.new(mp.outputs[0], n.inputs[0])
        return n

    mul = t.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1
    mul.inputs['B'].default_value = (*linear(tint), 1)
    t.links.new(tex(files[0], True).outputs[0], mul.inputs['A'])
    t.links.new(mul.outputs['Result'], b.inputs['Base Color'])
    if rough is None:
        sep = t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(tex(files[2], False).outputs[0], sep.inputs[0])
        t.links.new(sep.outputs[1], b.inputs['Roughness'])
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(tex(files[1], False).outputs[0], nm.inputs['Color'])
    t.links.new(nm.outputs[0], b.inputs['Normal'])
    return m


def grassy_top(m, rock='#6f7073', grass='#5d7a34'):
    t = m.node_tree
    facing = t.nodes.new('ShaderNodeNewGeometry')
    split = t.nodes.new('ShaderNodeSeparateXYZ')
    ramp = t.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.6
    ramp.color_ramp.elements[0].color = (*linear(rock), 1)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (*linear(grass), 1)
    t.links.new(facing.outputs['Normal'], split.inputs[0])
    t.links.new(split.outputs[2], ramp.inputs[0])
    t.links.new(ramp.outputs[0], principled(m).inputs['Base Color'])


def mat(name):
    if not isinstance(name, str):
        return name
    found = bpy.data.materials.get(name)
    if found:
        return found
    spec = MATS.get(name)
    if not spec:
        raise KeyError(f'material fora da tabela: {name}')
    m = material(name, spec.get('color', spec.get('tint', '#9a9a9a')), spec.get('rough', 0.8), spec.get('metal', 0.0), spec.get('emissive'), spec.get('power', 0), spec.get('opacity', 1))
    if spec.get('kind') == 'cliff':
        grassy_top(m)
    folder = os.path.join(SRC, 'tex', spec.get('tex', '-'))
    if spec.get('tex') and os.path.exists(os.path.join(folder, 'color.jpg')):
        textured(m, folder, spec.get('size', 2), spec.get('tint', '#ffffff'), spec.get('rough'))
    return m


def uv_meters(o, layer='UVMap'):
    me = o.data
    uv = me.uv_layers.get(layer) or me.uv_layers.new(name=layer)
    n = len(me.loops)
    if not n:
        return o
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3) * np.array(o.scale[:], 'f4')
    vi = np.empty(n, 'i4')
    me.loops.foreach_get('vertex_index', vi)
    nor = np.empty(len(me.polygons) * 3, 'f4')
    me.polygons.foreach_get('normal', nor)
    nor = np.abs(nor.reshape(-1, 3))
    total = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('loop_total', total)
    axis = np.repeat(np.argmax(nor + np.array([0, 0, 1e-4], 'f4'), axis=1), total)
    p = co[vi]
    out = np.where((axis == 2)[:, None], p[:, [0, 1]], np.where((axis == 0)[:, None], p[:, [1, 2]], p[:, [0, 2]]))
    uv.data.foreach_set('uv', out.astype('f4').ravel())
    return o


def smooth(o, angle=35):
    me = o.data
    if len(me.polygons):
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(angle))
        me.update()
    return o


def obj(name, me, materials, at=(0, 0, 0), yaw=0.0, coll=None, uv=True, angle=35, rot=None):
    o = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(o)
    for m in materials if isinstance(materials, (list, tuple)) else [materials]:
        me.materials.append(mat(m))
    if uv:
        uv_meters(o)
    if angle is not None:
        smooth(o, angle)
    o.location = P(*at)
    o.rotation_euler = rot if rot else (0, 0, yaw)
    return o


def from_bm(name, bm, materials, **kw):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return obj(name, me, materials, **kw)


def _bevel(bm, width, segments=2, angle=30):
    if width <= 0:
        return
    bm.normal_update()
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    bmesh.ops.bevel(bm, geom=edges, offset=width, segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)


def mesh(name, verts, faces, materials, **kw):
    me = bpy.data.meshes.new(name)
    me.from_pydata([P(*v) for v in verts], [], faces)
    me.validate()
    return obj(name, me, materials, **kw)


def box(size, at=(0, 0, 0), m='matte_white', yaw=0.0, bevel=0.0, name='box', center=False, **kw):
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if not center:
        bmesh.ops.translate(bm, vec=(0, 0, sy / 2), verts=bm.verts)
    _bevel(bm, bevel)
    return from_bm(name, bm, m, at=at, yaw=yaw, **kw)


def cyl(r, h, at=(0, 0, 0), m='matte_white', seg=24, r2=None, bevel=0.0, name='cyl', yaw=0.0, center=False, **kw):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if not center:
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    _bevel(bm, bevel, angle=50)
    return from_bm(name, bm, m, at=at, yaw=yaw, **kw)


def ball(r, at=(0, 0, 0), m='matte_white', seg=24, name='ball', scale=(1, 1, 1), **kw):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2), radius=r)
    bmesh.ops.scale(bm, vec=(scale[0], scale[2], scale[1]), verts=bm.verts)
    return from_bm(name, bm, m, at=at, angle=kw.pop('angle', 80), **kw)


def ico(r, at=(0, 0, 0), m='rock_cliff', sub=3, name='ico', scale=(1, 1, 1), **kw):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=(scale[0], scale[2], scale[1]), verts=bm.verts)
    return from_bm(name, bm, m, at=at, angle=kw.pop('angle', 60), **kw)


def prism(points, height, at=(0, 0, 0), m='matte_white', bevel=0.0, name='prism', yaw=0.0, **kw):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, -z, 0)) for x, z in points])
    bm.normal_update()
    if f.normal.z > 0:
        f.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[f], use_keep_orig=True)
    bmesh.ops.translate(bm, vec=(0, 0, height), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _bevel(bm, bevel)
    return from_bm(name, bm, m, at=at, yaw=yaw, **kw)


def lathe(profile, at=(0, 0, 0), m='matte_white', seg=32, name='lathe', yaw=0.0, **kw):
    bm = bmesh.new()
    rings = []
    for r, y in profile:
        if r <= 1e-5:
            rings.append([bm.verts.new((0, 0, y))])
        else:
            rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), y)) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) > 2:
                bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm(name, bm, m, at=at, yaw=yaw, **kw)


def sweep(profile, path, m='matte_white', closed=False, caps=True, name='sweep', banks=None, loop=True, **kw):
    pts = [P(*p) for p in path]
    n = len(pts)
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        a = pts[(i - 1) % n] if closed or i else p
        b = pts[(i + 1) % n] if closed or i < n - 1 else p
        t = (b - a).normalized()
        side = t.cross(Vector((0, 0, 1)))
        side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
        up = side.cross(t).normalized()
        if banks:
            q = Quaternion(t, banks[i])
            side, up = q @ side, q @ up
        rings.append([bm.verts.new(p + side * x + up * y) for x, y in profile])
    k = len(profile)
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for j in range(k if loop else k - 1):
            bm.faces.new((a[j], a[(j + 1) % k], b[(j + 1) % k], b[j]))
    if caps and not closed and loop and k > 2:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    if loop:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        bm.normal_update()
        if sum(f.normal.z for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return from_bm(name, bm, m, **kw)


def tube(path, r, m='metal_black', seg=8, closed=False, name='tube', **kw):
    ring = [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
    return sweep(ring, path, m, closed=closed, name=name, angle=kw.pop('angle', 60), **kw)


def text(body, size=1.0, depth=0.2, at=(0, 0, 0), m='matte_white', yaw=0.0, font='Bold', bevel=0.01, align='CENTER', name='text', res=6, flat=False, **kw):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.font = bpy.data.fonts.load(os.path.join(FONTS, f'SpaceGrotesk-{font}.ttf'), check_existing=True)
    cu.size = size
    cu.extrude = depth / 2
    cu.bevel_depth = bevel
    cu.bevel_resolution = 1
    cu.resolution_u = res
    cu.align_x = align
    tmp = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(tmp)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    if not flat:
        me.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    me.materials.clear()
    return obj(name, me, m, at=at, yaw=yaw, **kw)


def displace(o, strength, scale=1.0, octaves=4, axis=None, seed=0.0):
    me = o.data
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    nor = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, nor):
        d = noise.fractal((v.co + off) / scale, 1.0, 2.0, octaves) * strength
        v.co += (Vector(axis) if axis else n) * d
    me.update()
    return smooth(uv_meters(o), 60)


def modifier(o, kind, **kw):
    md = o.modifiers.new(kind.lower(), kind)
    for k, v in kw.items():
        setattr(md, k, v)
    return md


def apply(o):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = o.data
    o.modifiers.clear()
    o.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return o


def cut(o, other, op='DIFFERENCE'):
    modifier(o, 'BOOLEAN', object=other, operation=op, solver='EXACT')
    apply(o)
    bpy.data.objects.remove(other)
    return smooth(uv_meters(o))


def copy(o, at=None, yaw=None, scale=None, linked=True, coll=None):
    c = o.copy()
    if not linked:
        c.data = o.data.copy()
    (coll or o.users_collection[0]).objects.link(c)
    if at is not None:
        c.location = P(*at)
    if yaw is not None:
        c.rotation_euler = (0, 0, yaw)
    if scale is not None:
        c.scale = (scale,) * 3 if isinstance(scale, (int, float)) else (scale[0], scale[2], scale[1])
    return c


def join(objs, name):
    objs = [o for o in objs if o]
    bpy.context.view_layer.update()
    for o in objs:
        if o.data.users > 1:
            o.data = o.data.copy()
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def freeze(o):
    bpy.context.view_layer.update()
    if o.data.users > 1:
        o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
    return o


def triangles(objs=None):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (objs or bpy.context.scene.objects) if o.type == 'MESH')


def export(path, objs=None, images=False, animations=False, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        o.select_set(objs is None or o in objs)
    options = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=not animations, export_image_format='AUTO' if images else 'NONE', export_animations=animations, export_extras=True, export_attributes=True, export_tangents=False, export_lights=False, export_cameras=False)
    options.update(kw)
    bpy.ops.export_scene.gltf(**options)
    print(f'[export] {os.path.relpath(path, ROOT)} {os.path.getsize(path) / 1024:.0f} KB, {triangles(objs)} triangulos')


def gpu():
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    bpy.context.scene.cycles.device = 'GPU'


def sky(kind='day', strength=1.0, hdr=None, rotation=0.0):
    w = bpy.context.scene.world
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputWorld')
    bg = t.nodes.new('ShaderNodeBackground')
    bg.inputs[1].default_value = strength
    t.links.new(bg.outputs[0], out.inputs[0])
    if hdr and os.path.exists(hdr):
        env = t.nodes.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(hdr, check_existing=True)
        co = t.nodes.new('ShaderNodeTexCoord')
        mp = t.nodes.new('ShaderNodeMapping')
        mp.inputs['Rotation'].default_value = (0, 0, rotation)
        t.links.new(co.outputs['Generated'], mp.inputs[0])
        t.links.new(mp.outputs[0], env.inputs[0])
        t.links.new(env.outputs[0], bg.inputs[0])
    else:
        bg.inputs[0].default_value = {'day': (0.42, 0.6, 0.95, 1), 'dusk': (0.16, 0.2, 0.42, 1), 'night': (0.012, 0.013, 0.016, 1), 'studio': (0.6, 0.6, 0.62, 1)}[kind]


def sun(elevation=45, azimuth=30, strength=4.0, color='#fff4e2', size=0.5):
    li = bpy.data.lights.new('sol', 'SUN')
    li.energy = strength
    li.color = linear(color)
    li.angle = math.radians(size)
    o = bpy.data.objects.new('sol', li)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = (math.radians(90 - elevation), 0, math.radians(azimuth))
    return o


def shot(path, eye, target, lens=35, size=(960, 540), samples=32, engine='CYCLES', exposure=0.0, look='AgX'):
    path = path if os.path.isabs(path) else os.path.join(ROOT, path)
    scene = bpy.context.scene
    cam = bpy.data.objects.get('camera') or bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    cam.data.lens = lens
    cam.data.clip_end = 5000
    cam.location = P(*eye)
    cam.rotation_euler = (P(*target) - P(*eye)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    r = scene.render
    r.resolution_x, r.resolution_y = size
    r.image_settings.file_format = 'JPEG'
    r.image_settings.quality = 88
    r.filepath = path
    scene.view_settings.view_transform = look
    scene.view_settings.exposure = exposure
    if engine == 'CYCLES':
        r.engine = 'CYCLES'
        gpu()
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 6
    else:
        r.engine = 'BLENDER_EEVEE'
        scene.eevee.taa_render_samples = samples
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    print(f'[shot] {path}')
