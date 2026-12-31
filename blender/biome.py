import struct
import time

from mathutils.bvhtree import BVHTree

from kit import *

BIOMES_OUT = os.path.join(OUT, 'biomes')
LIGHT_RANGE = 8.0
LANDS = {'vesper': 'mistico', 'trilhos': 'mistico', 'arcano': 'mistico'}
SIZE = 1024
_t0 = time.time()


def log(message):
    print(f'[{time.time() - _t0:6.1f}s] {message}', flush=True)


class Terrain:
    def __init__(self):
        self.h = np.load(os.path.join(OUT, 'height.npy'), mmap_mode='r')
        self.water = np.load(os.path.join(OUT, 'water.npy'), mmap_mode='r')
        self.layers = np.load(os.path.join(OUT, 'layers.npy'), mmap_mode='r')
        self.clear = np.load(os.path.join(OUT, 'clear.npy'), mmap_mode='r')

    def _sample(self, grid, x, z):
        px = np.clip(np.asarray(x, float) + SIZE / 2, 0, SIZE - 1e-3)
        pz = np.clip(np.asarray(z, float) + SIZE / 2, 0, SIZE - 1e-3)
        ix, iz = px.astype(int), pz.astype(int)
        fx, fz = px - ix, pz - iz
        a, b, c, d = grid[iz, ix], grid[iz, ix + 1], grid[iz + 1, ix], grid[iz + 1, ix + 1]
        return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz

    def height(self, x, z):
        out = self._sample(self.h, x, z)
        return float(out) if np.ndim(out) == 0 else out

    def slope(self, x, z):
        dx = self.height(x + 1, z) - self.height(x - 1, z)
        dz = self.height(x, z + 1) - self.height(x, z - 1)
        return math.degrees(math.atan(math.hypot(dx, dz) / 2))

    def layer(self, index, x, z):
        return float(self._sample(self.layers[index], x, z)) / 255

    def blocked(self, x, z):
        return float(self._sample(self.clear, x, z)) / 255

    def wet(self, x, z):
        return float(self.water[int(round(z + SIZE / 2)), int(round(x + SIZE / 2))]) > -500

    def patch(self, center, half, step=1.0, sink=0.0, name='chao'):
        n = int(round(2 * half / step)) + 1
        xs = np.linspace(center[0] - half, center[0] + half, n)
        zs = np.linspace(center[1] - half, center[1] + half, n)
        gx, gz = np.meshgrid(xs, zs)
        gy = self.height(gx.ravel(), gz.ravel()) - sink
        me = bpy.data.meshes.new(name)
        me.vertices.add(n * n)
        me.vertices.foreach_set('co', np.stack([gx.ravel(), -gz.ravel(), gy], 1).astype('f4').ravel())
        i = np.arange((n - 1) * n).reshape(n - 1, n)[:, :-1].ravel()
        quads = np.stack([i, i + n, i + n + 1, i + 1], 1).astype('i4')
        me.loops.add(quads.size)
        me.loops.foreach_set('vertex_index', quads.ravel())
        me.polygons.add(len(quads))
        me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype='i4'))
        me.polygons.foreach_set('loop_total', np.full(len(quads), 4, 'i4'))
        uv = me.uv_layers.new(name='UVMap')
        u = np.stack([(gx.ravel() - xs[0]) / (2 * half), (gz.ravel() - zs[0]) / (2 * half)], 1)
        uv.data.foreach_set('uv', u[quads.ravel()].astype('f4').ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(quads), bool))
        me.update(calc_edges=True)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def slice_grid(o, step):
    me = o.data
    if not len(me.vertices) or not step:
        return o
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    low, high = co.min(0), co.max(0)
    if (high - low).max() <= step * 1.5:
        return o
    bm = bmesh.new()
    bm.from_mesh(me)
    for axis in range(3):
        extent = high[axis] - low[axis]
        cuts = int(math.ceil(extent / step)) - 1
        if cuts < 1 or cuts > 400:
            continue
        normal = [0, 0, 0]
        normal[axis] = 1
        for k in range(1, cuts + 1):
            point = [0, 0, 0]
            point[axis] = low[axis] + extent * k / (cuts + 1)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=point, plane_no=normal)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return o


def _bounds(o):
    co = np.empty(len(o.data.vertices) * 3, 'f4')
    o.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3) * np.array(o.scale[:], 'f4')
    return co.min(0), co.max(0)


def _quat(yaw=0.0, pitch=0.0, roll=0.0):
    q = Euler((pitch, yaw, roll), 'ZXY').to_quaternion()
    return [round(v, 5) for v in (q.x, q.y, q.z, q.w)]


def rounded(values, digits=3):
    return [round(float(v), digits) for v in values]


def bulwark(long, wide, high, deep=0.35, stern=0.86):
    rim = [(0, -long), (wide * 0.72, -long * 0.55), (wide, 0), (wide * stern, long), (-wide * stern, long), (-wide, 0), (-wide * 0.72, -long * 0.55)]
    points = rounded(v for y, k in ((-deep, 0.7), (high, 1.0)) for x, z in rim for v in (x * k, y, z * k))
    return [{'shape': 'hull', 'at': (0, 0, 0), 'points': points, 'surface': 'wood'}]


class Soup:
    def __init__(self, me, matrix=None):
        me.calc_loop_triangles()
        tris = len(me.loop_triangles)
        loops = np.empty(tris * 3, 'i4')
        me.loop_triangles.foreach_get('loops', loops)
        mats = np.empty(tris, 'i4')
        me.loop_triangles.foreach_get('material_index', mats)
        vi = np.empty(len(me.loops), 'i4')
        me.loops.foreach_get('vertex_index', vi)
        co = np.empty(len(me.vertices) * 3, 'f4')
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        nor = np.empty(len(me.loops) * 3, 'f4')
        me.corner_normals.foreach_get('vector', nor)
        nor = nor.reshape(-1, 3)
        uv = np.zeros((len(me.loops), 2), 'f4')
        if me.uv_layers.active:
            flat = np.empty(len(me.loops) * 2, 'f4')
            me.uv_layers.active.data.foreach_get('uv', flat)
            uv = flat.reshape(-1, 2)
        self.loops, self.material = loops, mats
        p = co[vi[loops]]
        self.position = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
        n = nor[loops]
        self.normal = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
        self.uv = np.stack([uv[loops][:, 0], -uv[loops][:, 1]], 1)
        self.color = np.ones((len(loops), 4), 'f4')
        self.names = [m.name if m else 'matte_white' for m in me.materials] or ['matte_white']

    def paint(self, me, layer_light, layer_ao):
        def read(name):
            a = me.color_attributes.get(name)
            if not a:
                return None
            flat = np.empty(len(a.data) * 4, 'f4')
            a.data.foreach_get('color', flat)
            return flat.reshape(-1, 4)[:, :3][self.loops]
        light, ao = read(layer_light), read(layer_ao)
        if light is not None:
            self.color[:, :3] = np.sqrt(np.clip(light / LIGHT_RANGE, 0, 1))
        else:
            self.color[:, :3] = 0
        if ao is not None:
            self.color[:, 3] = np.clip(ao.mean(1), 0, 1)
        key = np.concatenate([np.round(self.position * 500), np.round(self.normal * 12)], 1).astype('i4')
        _, inverse = np.unique(key, axis=0, return_inverse=True)
        inverse = inverse.ravel()
        count = np.bincount(inverse)
        for c in range(4):
            self.color[:, c] = (np.bincount(inverse, self.color[:, c]) / count)[inverse]


class Glb:
    def __init__(self):
        self.nodes, self.meshes, self.views, self.accessors, self.materials = [], [], [], [], []
        self.blob = bytearray()
        self._material = {}
        self.triangles = 0

    def _view(self, array, target):
        while len(self.blob) % 4:
            self.blob.append(0)
        data = array.tobytes()
        self.views.append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': len(data), 'target': target})
        self.blob += data
        return len(self.views) - 1

    def _accessor(self, array, kind, component, target, bounds=False, normalized=False):
        a = {'bufferView': self._view(array, target), 'componentType': component, 'count': len(array), 'type': kind}
        if normalized:
            a['normalized'] = True
        if bounds:
            a['min'], a['max'] = [float(v) for v in array.min(0)], [float(v) for v in array.max(0)]
        self.accessors.append(a)
        return len(self.accessors) - 1

    def material(self, name):
        if name not in self._material:
            self._material[name] = len(self.materials)
            self.materials.append({'name': name})
        return self._material[name]

    def add(self, name, soup, pick, material=None, color=True, extras=None, at=None):
        rows = np.nonzero(np.repeat(pick, 3))[0]
        if not len(rows):
            return
        cols = [np.round(soup.position[rows], 4), np.round(soup.normal[rows], 3)]
        if material:
            cols.append(np.round(soup.uv[rows], 4))
        if color:
            cols.append(np.round(soup.color[rows], 3))
        table = np.concatenate(cols, 1).astype('f4')
        _, first, inverse = np.unique(table, axis=0, return_index=True, return_inverse=True)
        table = table[first]
        attributes = {'POSITION': self._accessor(table[:, :3] - (np.array(at, 'f4') if at else 0), 'VEC3', 5126, 34962, True)}
        if material:
            attributes['NORMAL'] = self._accessor(table[:, 3:6].copy(), 'VEC3', 5126, 34962)
            attributes['TEXCOORD_0'] = self._accessor(table[:, 6:8].copy(), 'VEC2', 5126, 34962)
        if color:
            k = 8 if material else 6
            attributes['COLOR_0'] = self._accessor(np.round(np.clip(table[:, k:k + 4], 0, 1) * 65535).astype('<u2'), 'VEC4', 5123, 34962, normalized=True)
        primitive = {'attributes': attributes, 'indices': self._accessor(inverse.ravel().astype('<u4'), 'SCALAR', 5125, 34963)}
        if material:
            primitive['material'] = self.material(material)
        self.meshes.append({'primitives': [primitive], 'name': name})
        node = {'mesh': len(self.meshes) - 1, 'name': name}
        if at:
            node['translation'] = [float(v) for v in at]
        if extras:
            node['extras'] = extras
        self.nodes.append(node)
        self.triangles += len(rows) // 3

    def save(self, path):
        while len(self.blob) % 4:
            self.blob.append(0)
        doc = {'asset': {'version': '2.0', 'generator': 'lucas-lima-3d'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(self.nodes)))}], 'nodes': self.nodes, 'meshes': self.meshes, 'materials': self.materials, 'accessors': self.accessors, 'bufferViews': self.views, 'buffers': [{'byteLength': len(self.blob)}]}
        if not self.materials:
            doc.pop('materials')
        text_ = json.dumps(doc, separators=(',', ':')).encode()
        text_ += b' ' * (-len(text_) % 4)
        total = 12 + 8 + len(text_) + 8 + len(self.blob)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, total))
            f.write(struct.pack('<I4s', len(text_), b'JSON') + text_)
            f.write(struct.pack('<I4s', len(self.blob), b'BIN\x00') + self.blob)


class Biome:
    def __init__(self, name, center, half=128, chunk=96, lit=False, seed=1, mood=None):
        self.scene = reset(seed)
        self.name, self.center, self.half, self.chunk, self.lit, self.mood = name, center, half, chunk, lit, mood or name
        self.terrain = Terrain()
        self.rng = random.Random(seed)
        self.statics, self.protos, self.lamps = [], {}, []
        self.detail = 0
        self.data = {'id': name, 'center': [center[0], self.terrain.height(*center), center[1]], 'half': half, 'instances': {}, 'plants': {}, 'colliders': [], 'lights': [], 'points': [], 'walks': [], 'spots': [], 'texts': [], 'screens': [], 'movers': [], 'bodies': {}, 'loose': []}

    def ground(self, x, z):
        return self.terrain.height(x, z)

    def on(self, x, z, lift=0.0):
        return (x, self.terrain.height(x, z) + lift, z)

    def add(self, objs, solid=None, surface=None, shadow=True, detail=False, floor=False, slice=None):
        objs = objs if isinstance(objs, (list, tuple)) else [objs]
        bpy.context.view_layer.update()
        for o in objs:
            if o.modifiers:
                apply(o)
            if solid:
                self.solid(o, solid, surface)
            if slice is None:
                slice_ = 2.5 if self.lit else 8.0
            else:
                slice_ = slice
            if slice_:
                if o.data.users > 1:
                    o.data = o.data.copy()
                slice_grid(o, slice_)
            self.statics.append((o, (1 if shadow else 0) + (2 if detail else 0) + (4 if floor else 0)))
        return objs[0] if len(objs) == 1 else objs

    def solid(self, o, shape='box', surface=None):
        surface = surface or self._surface(o)
        q = o.rotation_euler.to_quaternion()
        quat = rounded((q.x, q.z, -q.y, q.w), 5)
        low, high = _bounds(o)
        mid = Vector([(a + b) / 2 for a, b in zip(low, high)])
        world = q @ mid + o.location
        at = rounded((world.x, world.z, -world.y))
        half = [max(0.01, float(b - a) / 2) for a, b in zip(low, high)]
        if shape == 'box':
            self.data['colliders'].append({'shape': 'box', 'at': at, 'quat': quat, 'half': rounded((half[0], half[2], half[1])), 'surface': surface})
        elif shape == 'cylinder':
            self.data['colliders'].append({'shape': 'cylinder', 'at': at, 'quat': quat, 'radius': round(max(half[0], half[1]), 3), 'height': round(half[2] * 2, 3), 'surface': surface})
        elif shape == 'ball':
            self.data['colliders'].append({'shape': 'ball', 'at': at, 'radius': round(max(half), 3), 'surface': surface})
        elif shape in ('mesh', 'hull'):
            me = o.data
            co = np.empty(len(me.vertices) * 3, 'f4')
            me.vertices.foreach_get('co', co)
            m = np.array(Matrix.LocRotScale(o.location, q, o.scale))
            p = np.c_[co.reshape(-1, 3), np.ones(len(me.vertices))] @ m.T
            points = np.round(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1), 3)
            item = {'shape': shape, 'points': points.ravel().tolist(), 'surface': surface}
            if shape == 'mesh':
                me.calc_loop_triangles()
                tri = np.empty(len(me.loop_triangles) * 3, 'i4')
                me.loop_triangles.foreach_get('vertices', tri)
                item['indices'] = tri.tolist()
            self.data['colliders'].append(item)
        else:
            raise ValueError(shape)

    def _surface(self, o):
        for m in o.data.materials:
            if m and m.name in MATS:
                return MATS[m.name].get('surface', 'stone')
        return 'stone'

    def collider(self, shape, at, half=None, radius=None, height=None, yaw=0.0, pitch=0.0, roll=0.0, surface='stone'):
        item = {'shape': shape, 'at': rounded(at), 'quat': _quat(yaw, pitch, roll), 'surface': surface}
        if half:
            item['half'] = rounded(half)
        if radius:
            item['radius'] = radius
        if height:
            item['height'] = height
        self.data['colliders'].append(item)

    def proto(self, name, objs, solids=(), shadow=True, reach=None, slice=1.2):
        objs = [o for o in (objs if isinstance(objs, (list, tuple)) else [objs])]
        for o in objs:
            if o.modifiers:
                apply(o)
            freeze(o)
        joined = join(objs, f'proto:{name}') if len(objs) > 1 else objs[0]
        joined.name = f'proto:{name}'
        if slice:
            slice_grid(joined, slice)
        for c in list(joined.users_collection):
            c.objects.unlink(joined)
        collection('protos').objects.link(joined)
        self.protos[name] = {'object': joined, 'shadow': shadow, 'reach': reach, 'solids': list(solids)}
        self.data['instances'][name] = []
        return joined

    def place(self, name, at, yaw=0.0, scale=1.0, tint=1.0):
        spec = self.protos[name]
        self.data['instances'][name].append(rounded((*at, yaw, scale, tint), 4))
        c, s = math.cos(yaw), math.sin(yaw)
        for solid in spec['solids']:
            x, y, z = solid.get('at', (0, 0, 0))
            item = {**solid, 'at': rounded((at[0] + (x * c + z * s) * scale, at[1] + y * scale, at[2] + (-x * s + z * c) * scale)), 'quat': _quat(yaw)}
            for key in ('half',):
                if key in item:
                    item[key] = rounded([v * scale for v in item[key]])
            for key in ('radius', 'height'):
                if key in item:
                    item[key] = round(item[key] * scale, 3)
            item.setdefault('surface', 'stone')
            self.data['colliders'].append(item)

    def body(self, name, mass, impact='wood', parts=None, friction=None, restitution=None, sink=None):
        o = self.protos[name]['object']
        if parts is None:
            low, high = _bounds(o)
            mid, half = (low + high) / 2, (high - low) / 2
            parts = [{'shape': 'box', 'at': rounded((mid[0], mid[2], -mid[1])), 'half': rounded((half[0], half[2], half[1]))}]
        item = {'mass': mass, 'impact': impact, 'parts': parts}
        for key, value in (('friction', friction), ('restitution', restitution), ('sinkRatio', sink)):
            if value is not None:
                item[key] = value
        self.data['bodies'][name] = item

    def loose(self, name, at, yaw=0.0, scale=1.0, tint=1.0, group=None):
        if name not in self.data['bodies']:
            raise ValueError(f'{name}: chame b.body() antes de b.loose()')
        item = {'proto': name, 'at': rounded(at), 'yaw': round(yaw, 4), 'scale': round(scale, 3), 'tint': round(tint, 3)}
        if group:
            item['group'] = group
        self.data['loose'].append(item)

    def plant(self, species, x, z, yaw=None, scale=1.0, tint=1.0, y=None):
        y = self.terrain.height(x, z) - 0.06 if y is None else y
        yaw = self.rng.uniform(0, math.tau) if yaw is None else yaw
        self.data['plants'].setdefault(species, []).append(rounded((x, y, z, yaw, scale, tint)))

    def lamp(self, at, color='#ffd9a0', power=40.0, size=0.15, real=False, reach=14.0, angle=None, aim=None):
        self.lamps.append({'at': at, 'color': color, 'power': power, 'size': size, 'angle': angle, 'aim': aim})
        if real:
            self.data['lights'].append({'at': rounded(at), 'color': color, 'power': power, 'reach': reach})

    def point(self, name, at, yaw=0.0, **data):
        self.data['points'].append({'name': name, 'at': rounded(at), 'yaw': round(yaw, 4), **data})

    def text(self, body, at, yaw=0.0, size=0.4, color='#ffffff', pitch=0.0, width=None, align='center', key=None, glow=0.0):
        self.data['texts'].append({'text': body, 'at': rounded(at), 'yaw': round(yaw, 4), 'pitch': round(pitch, 4), 'size': size, 'color': color, 'width': width, 'align': align, 'key': key, 'glow': glow})

    def screen(self, name, at, yaw, width, height, pitch=0.0, **data):
        self.data['screens'].append({'name': name, 'at': rounded(at), 'yaw': round(yaw, 4), 'pitch': round(pitch, 4), 'width': width, 'height': height, **data})

    def mover(self, name, protos, kind, **data):
        self.data['movers'].append({'name': name, 'protos': protos, 'kind': kind, **data})

    def walk(self, path, count=2, loop=True, pace='stroll'):
        self.data['walks'].append({'path': [rounded(p) for p in path], 'loop': loop, 'count': count, 'pace': pace, 'biome': LANDS.get(self.name, self.name)})

    def spot(self, at, yaw, pose, seat=None):
        item = {'at': rounded(at), 'yaw': round(yaw, 4), 'pose': pose, 'biome': LANDS.get(self.name, self.name)}
        if seat is not None:
            item['seat'] = seat
        self.data['spots'].append(item)

    def _cycles(self, samples):
        s = self.scene
        s.render.engine = 'CYCLES'
        gpu()
        s.cycles.samples = samples
        s.cycles.use_denoising = False
        s.cycles.max_bounces = 4
        s.cycles.diffuse_bounces = 3
        s.cycles.sample_clamp_indirect = 6
        s.render.bake.use_pass_direct = True
        s.render.bake.use_pass_indirect = True
        s.render.bake.use_pass_color = False
        s.render.bake.margin = 2

    def _light_scene(self, glow):
        self.scene.world.use_nodes = True
        nodes = self.scene.world.node_tree.nodes
        for n in nodes:
            if n.type == 'BACKGROUND':
                n.inputs[1].default_value = 0
        for name, spec in MATS.items():
            m = bpy.data.materials.get(name)
            if m and spec.get('emissive'):
                principled(m).inputs['Emission Strength'].default_value = spec.get('power', 1) * glow
        for i, lamp in enumerate(self.lamps):
            spot = lamp['angle'] is not None
            li = bpy.data.lights.new(f'lampada{i}', 'SPOT' if spot else 'POINT')
            li.energy, li.color, li.shadow_soft_size = lamp['power'], linear(lamp['color']), lamp['size']
            o = bpy.data.objects.new(li.name, li)
            o.location = P(*lamp['at'])
            if spot:
                li.spot_size = math.radians(lamp['angle'])
                li.spot_blend = 0.5
                o.rotation_euler = (P(*lamp['aim']) - P(*lamp['at'])).to_track_quat('-Z', 'Y').to_euler()
            self.scene.collection.objects.link(o)

    def _bake(self, o, kind, layer, samples):
        self._cycles(samples)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        me = o.data
        attr = me.color_attributes.get(layer) or me.color_attributes.new(name=layer, type='FLOAT_COLOR', domain='CORNER')
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = me.color_attributes.find(layer)
        bpy.ops.object.bake(type=kind, target='VERTEX_COLORS', **({'pass_filter': {'DIRECT', 'INDIRECT'}} if kind == 'DIFFUSE' else {}))

    def finish(self, bake=True, samples=48, glow=1.0, map_size=1024, map_half=None):
        os.makedirs(BIOMES_OUT, exist_ok=True)
        bpy.context.view_layer.update()
        glb = Glb()
        keys = {}
        merged = None
        if self.statics:
            objs = []
            for o, flag in self.statics:
                freeze(o)
                a = o.data.attributes.new('grupo', 'INT', 'FACE')
                a.data.foreach_set('value', np.full(len(o.data.polygons), flag, 'i4'))
                for layer in list(o.data.uv_layers)[1:]:
                    o.data.uv_layers.remove(layer)
                if o.data.uv_layers:
                    o.data.uv_layers[0].name = 'UVMap'
                objs.append(o)
            merged = join(objs, 'estatico')
            log(f'{len(objs)} pecas unidas, {triangles([merged])} triangulos')
        protos = bpy.data.collections.get('protos')
        floor = None
        if bake:
            self.scene.world.light_settings.distance = 3.0
            floor = self.terrain.patch(self.center, map_half or self.half, 1.0, 0.12)
            floor.data.materials.append(material('chao', '#4a4a4a', 0.9))
            if merged:
                self._raise_floor(floor, merged)
            if protos:
                protos.hide_render = True
            stand = self._stand_ins()
            if merged:
                self._bake(merged, 'AO', 'ao', 24)
                log('oclusao assada')
            if self.lit:
                self._light_scene(glow)
                if merged:
                    self._bake(merged, 'DIFFUSE', 'luz', samples)
                    log('luz assada nas pecas')
                self._bake_floor(floor, samples * 3, map_size, map_half or self.half)
                log('luz assada no chao')
            for o in stand:
                bpy.data.objects.remove(o)
            if protos:
                protos.hide_render = False
                bpy.data.objects.remove(floor)
                floor = None
                if merged:
                    merged.hide_render = True
                for name, spec in self.protos.items():
                    for other in self.protos.values():
                        other['object'].hide_render = other is not spec
                    self._bake(spec['object'], 'AO', 'ao', 32)
                for other in self.protos.values():
                    other['object'].hide_render = False
                if merged:
                    merged.hide_render = False
                log(f'{len(self.protos)} modelos repetidos com oclusao')
            elif floor:
                bpy.data.objects.remove(floor)
        if merged:
            soup = Soup(merged.data)
            soup.paint(merged.data, 'luz', 'ao')
            flags = np.empty(len(merged.data.polygons), 'i4')
            merged.data.attributes['grupo'].data.foreach_get('value', flags)
            poly = np.empty(len(merged.data.loop_triangles), 'i4')
            merged.data.loop_triangles.foreach_get('polygon_index', poly)
            flag = flags[poly]
            mid = soup.position.reshape(-1, 3, 3).mean(1)
            cx = np.floor((mid[:, 0] - self.center[0]) / self.chunk + 0.5).astype(int)
            cz = np.floor((mid[:, 2] - self.center[1]) / self.chunk + 0.5).astype(int)
            code = np.stack([cx, cz, soup.material, flag], 1)
            for row in np.unique(code, axis=0):
                pick = (code == row).all(1)
                name = soup.names[min(row[2], len(soup.names) - 1)]
                glb.add(f'static/{row[0]}_{row[1]}/{name}/{row[3]}', soup, pick, name, extras={'shadow': bool(row[3] & 1), 'detail': bool(row[3] & 2), 'floor': bool(row[3] & 4)})
        for name, spec in self.protos.items():
            me = spec['object'].data
            soup = Soup(me)
            soup.paint(me, 'luz', 'ao')
            for index, m in enumerate(soup.names):
                pick = soup.material == index
                if pick.any():
                    glb.add(f'proto/{name}/{m}', soup, pick, m, extras={'shadow': spec['shadow'], 'reach': spec['reach']})
        out = os.path.join(BIOMES_OUT, self.name)
        glb.save(out + '.glb')
        self.data['protos'] = {n: {'shadow': s['shadow'], 'reach': s['reach']} for n, s in self.protos.items()}
        if self.detail:
            self.data['detail'] = self.detail
        with open(out + '.json', 'w', encoding='utf8') as f:
            json.dump(self.data, f, separators=(',', ':'), ensure_ascii=False, default=float)
        count = sum(len(v) for v in self.data['instances'].values())
        log(f'{self.name}: {glb.triangles} triangulos, {len(glb.nodes)} malhas, {len(glb.materials)} materiais, {count} instancias, {len(self.data["colliders"])} colisores, {os.path.getsize(out + ".glb") // 1024} KB')

    def _raise_floor(self, floor, merged):
        me = merged.data
        flags = np.empty(len(me.polygons), 'i4')
        me.attributes['grupo'].data.foreach_get('value', flags)
        chosen = np.nonzero(flags & 4)[0]
        if not len(chosen):
            return
        co = np.empty(len(me.vertices) * 3, 'f4')
        me.vertices.foreach_get('co', co)
        tree = BVHTree.FromPolygons([Vector(v) for v in co.reshape(-1, 3)], [tuple(me.polygons[int(i)].vertices) for i in chosen])
        down = Vector((0, 0, -1))
        for v in floor.data.vertices:
            hit = tree.ray_cast(Vector((v.co.x, v.co.y, v.co.z + 5)), down, 6)[0]
            if hit:
                v.co.z = max(v.co.z, hit.z + 0.025)
        floor.data.update()

    def _stand_ins(self, loose=False):
        made = []
        coll = collection('substitutos')
        for item in self.data['loose'] if loose else []:
            made.append(copy(self.protos[item['proto']]['object'], item['at'], item['yaw'], item['scale'], coll=coll))
        for name, spec in self.protos.items():
            for x, y, z, yaw, scale, _ in self.data['instances'][name]:
                made.append(copy(spec['object'], (x, y, z), yaw, scale, coll=coll))
        return made

    def _bake_floor(self, floor, samples, size, half):
        self._cycles(samples)
        img = bpy.data.images.new('luz_chao', size, size, float_buffer=True, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        t = floor.data.materials[0].node_tree
        node = t.nodes.new('ShaderNodeTexImage')
        node.image = img
        t.nodes.active = node
        bpy.ops.object.select_all(action='DESELECT')
        floor.select_set(True)
        bpy.context.view_layer.objects.active = floor
        bpy.ops.object.bake(type='DIFFUSE', target='IMAGE_TEXTURES', pass_filter={'DIRECT', 'INDIRECT'}, margin=2)
        flat = np.empty(size * size * 4, 'f4')
        img.pixels.foreach_get(flat)
        rgb = flat.reshape(size, size, 4)[:, :, :3]
        coded = np.sqrt(np.clip(rgb * math.pi / LIGHT_RANGE, 0, 1))
        np.save(os.path.join(BIOMES_OUT, f'light_{self.name}.npy'), coded.astype('f2'))
        self.data['light'] = {'center': list(self.center), 'half': half, 'gain': LIGHT_RANGE}

    def preview(self, path, eye, target, lens=30, size=(1280, 720), samples=48, exposure=0.0, night=None, sky_strength=1.0):
        night = self.lit if night is None else night
        if not bpy.data.objects.get('previa'):
            g = self.terrain.patch(self.center, self.half * 1.6, 1.5, 0.02, 'previa')
            code = np.argmax(self.terrain.layers[:, :, :], axis=0)
            names = ['#5c703a', '#46482a', '#6c6863', '#e8eef6', '#dcc79c', '#a58a64', '#80664b', '#3c3a3c']
            for i, tone in enumerate(names):
                g.data.materials.append(material(f'camada{i}', tone, 0.9))
            centers = np.empty(len(g.data.polygons) * 3, 'f4')
            g.data.polygons.foreach_get('center', centers)
            centers = centers.reshape(-1, 3)
            px = np.clip((centers[:, 0] + SIZE / 2).round().astype(int), 0, SIZE)
            pz = np.clip((-centers[:, 1] + SIZE / 2).round().astype(int), 0, SIZE)
            g.data.polygons.foreach_set('material_index', code[pz, px].astype('i4'))
            suns = json.load(open(os.path.join(ROOT, 'shared', 'layout.json')))['suns']
            tone = {'lucas': ('#c9d2ea', 0.25), 'natal': ('#ffa776', 0.5), 'praia': ('#fff1da', 4.2), 'serra': ('#ffc48a', 3.4), 'mistico': ('#b4c4ff', 1.1)}.get(self.mood, ('#fff4e2', 3.5))
            s = suns.get(self.mood, {'elevation': 40, 'azimuth': 140})
            li = sun(s['elevation'], 0, tone[1], tone[0], 0.6)
            a, e = math.radians(s['azimuth']), math.radians(s['elevation'])
            li.rotation_euler = (P(math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e))).to_track_quat('Z', 'Y').to_euler()
            sky({'lucas': 'night', 'natal': 'dusk', 'mistico': 'dusk'}.get(self.mood, 'day'), sky_strength)
            if night:
                for i, lamp in enumerate(self.lamps):
                    pl = bpy.data.lights.new(f'previa{i}', 'POINT')
                    pl.energy, pl.color, pl.shadow_soft_size = lamp['power'], linear(lamp['color']), lamp['size']
                    o = bpy.data.objects.new(pl.name, pl)
                    o.location = P(*lamp['at'])
                    self.scene.collection.objects.link(o)
            self._previews = self._stand_ins(True)
            protos = bpy.data.collections.get('protos')
            if protos:
                protos.hide_render = True
        shot(path, eye, target, lens, size, samples, exposure=exposure)

    def clear_preview(self):
        for o in getattr(self, '_previews', []):
            bpy.data.objects.remove(o)
        for o in list(bpy.data.objects):
            if o.name.startswith(('previa', 'sol')):
                bpy.data.objects.remove(o)
        protos = bpy.data.collections.get('protos')
        if protos:
            protos.hide_render = False
