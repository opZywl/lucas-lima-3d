import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils.bvhtree import BVHTree
from people_cast import CAST
import addon_utils

BASE = os.path.join(SRC, 'people')
SIZE = 1024
DENSITY = {'body': 1.0, 'head': 0.92, 'opacity': 0.62, 'glasses': 0.3}
CARDS = ('opacity', 'glasses')
STRIP = 0.09
TURN = Matrix.Rotation(math.pi, 4, 'Z')


def bring(name):
    addon_utils.enable('io_scene_fbx')
    bpy.ops.import_scene.fbx(filepath=os.path.join(BASE, 'fbx', CAST[name]['source'] + '.fbx'), use_anim=False)
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    return body, rig


def part(material_name):
    return next(p for p in ('glasses', 'body', 'head', 'opacity') if p in material_name.lower())


def image(name, file, color):
    path = os.path.join(BASE, 'tex', CAST[name]['source'], file + '.png')
    if not os.path.exists(path):
        return None
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    img.alpha_mode = 'CHANNEL_PACKED'
    return img


def clean(body):
    me = body.data
    me.transform(TURN @ body.matrix_world)
    body.parent = None
    body.matrix_world = Matrix.Identity(4)
    kinds = [part(m.name) for m in me.materials]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    cards = [f for f in bm.faces if kinds[f.material_index] in CARDS]
    if cards:
        top = max(v.co.z for v in bm.verts)
        middle = Vector((0, 0, top - 0.12))
        pairs = {}
        for f in cards:
            key = tuple(sorted(tuple(round(x, 4) for x in v.co) for v in f.verts))
            pairs.setdefault(key, []).append(f)
        extra = []
        for group in pairs.values():
            group.sort(key=lambda f: f.normal.dot(f.calc_center_median() - middle), reverse=True)
            extra += group[1:]
        bmesh.ops.delete(bm, geom=extra, context='FACES')
        bm.faces.ensure_lookup_table()
    solid = [f for f in bm.faces if kinds[f.material_index] not in CARDS]
    index = {v: i for i, v in enumerate(bm.verts)}
    tree = BVHTree.FromPolygons([v.co for v in bm.verts], [[index[v] for v in f.verts] for f in solid])
    rnd = np.random.default_rng(1)
    dirs = rnd.normal(size=(64, 3))
    dirs = [Vector(d / np.linalg.norm(d)) for d in dirs]

    def visible(f):
        c = f.calc_center_median()
        for p in [c] + [c.lerp(v.co, 0.8) for v in f.verts]:
            for d in dirs:
                if f.normal.dot(d) > 0.05 and tree.ray_cast(p + f.normal * 0.0008 + d * 0.0004, d)[0] is None:
                    return True
        return False

    shown = {f for f in bm.faces if kinds[f.material_index] in CARDS or visible(f)}
    halo = {g for f in shown for v in f.verts for g in v.link_faces}
    gone = [f for f in bm.faces if f not in shown and (f not in halo or kinds[f.material_index] == 'head' and all(abs(v.co.x) < 0.045 for v in f.verts) and f.calc_center_median().z > max(v.co.z for v in bm.verts) - 0.26)]
    print('faces', len(bm.faces), 'ocultas', len(bm.faces) - len(shown), 'removidas', len(gone))
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(me)
    bm.free()
    me.update()


def shader(name, material, target, mode):
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    kind = part(material.name)
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'source'

    def tex(suffix, color):
        img = image(name, f'{kind}_{suffix}', color)
        if not img:
            return None
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        node.interpolation = 'Linear'
        tree.links.new(uv.outputs[0], node.inputs[0])
        return node

    if mode == 'normal':
        bsdf = tree.nodes.new('ShaderNodeBsdfDiffuse')
        node = tex('normal', False)
        if node:
            nm = tree.nodes.new('ShaderNodeNormalMap')
            nm.uv_map = 'source'
            tree.links.new(node.outputs[0], nm.inputs['Color'])
            tree.links.new(nm.outputs[0], bsdf.inputs['Normal'])
        tree.links.new(bsdf.outputs[0], out.inputs[0])
    else:
        glow = tree.nodes.new('ShaderNodeEmission')
        node = tex('color' if mode in ('color', 'alpha') else 'specular', mode == 'color')
        if mode == 'alpha':
            if kind in CARDS and node:
                tree.links.new(node.outputs[1], glow.inputs[0])
            else:
                glow.inputs[0].default_value = (1, 1, 1, 1)
        elif node:
            tree.links.new(node.outputs[0], glow.inputs[0])
        else:
            glow.inputs[0].default_value = (0.05, 0.05, 0.05, 1)
        tree.links.new(glow.outputs[0], out.inputs[0])
    slot = tree.nodes.new('ShaderNodeTexImage')
    slot.image = target
    tree.nodes.active = slot
    slot.select = True


def unwrap(body):
    me = body.data
    me.uv_layers[0].name = 'source'
    atlas = me.uv_layers.new(name='atlas')
    n = len(me.loops)
    uv = np.empty(n * 2, 'f4')
    me.uv_layers['source'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    scale = np.empty(n, 'f4')
    shift = np.zeros((n, 2), 'f4')
    for p in me.polygons:
        kind = part(me.materials[p.material_index].name)
        for l in p.loop_indices:
            scale[l] = DENSITY[kind]
            shift[l] = {'body': (0, 0), 'head': (2, 0), 'opacity': (4, 0), 'glasses': (6, 0)}[kind]
    atlas.data.foreach_set('uv', (uv * scale[:, None] + shift).ravel())
    me.uv_layers.active = atlas
    atlas.active_render = True
    for o in bpy.context.scene.objects:
        o.select_set(o == body)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, merge_overlap=True, margin_method='FRACTION', margin=0.0035, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    out = np.empty(n * 2, 'f4')
    me.uv_layers['atlas'].data.foreach_get('uv', out)
    out = out.reshape(-1, 2)
    out[:, 1] *= 1 - STRIP
    me.uv_layers['atlas'].data.foreach_set('uv', out.ravel())
    print('atlas', out.min(0).round(3).tolist(), out.max(0).round(3).tolist())


def bake(name):
    reset()
    start = time.time()
    body, rig = bring(name)
    clean(body)
    unwrap(body)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    gpu()
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 10
    scene.render.bake.margin_type = 'EXTEND'
    scene.render.bake.use_selected_to_active = False
    scene.render.bake.normal_space = 'TANGENT'
    folder = os.path.join(BASE, 'bake', name)
    os.makedirs(folder, exist_ok=True)
    maps = {}
    for mode in ('color', 'alpha', 'specular', 'normal'):
        target = bpy.data.images.new(mode, SIZE, SIZE, alpha=False, float_buffer=True)
        target.colorspace_settings.name = 'Non-Color'
        for m in body.data.materials:
            shader(name, m, target, mode)
        bpy.ops.object.bake(type='NORMAL' if mode == 'normal' else 'EMIT', use_clear=True)
        px = np.empty(SIZE * SIZE * 4, 'f4')
        target.pixels.foreach_get(px)
        maps[mode] = px.reshape(SIZE, SIZE, 4)[::-1, :, :3].astype('f2')
    np.savez_compressed(os.path.join(folder, 'maps.npz'), **maps)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(folder, 'body.blend'), compress=True)
    print(f'[bake] {name} {time.time() - start:.1f}s')


if __name__ == '__main__':
    for who in args():
        bake(who)
