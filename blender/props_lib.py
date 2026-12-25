import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import time
import kit
import props_pack
from kit import *

CLOCK = [time.time()]


def lap(label):
    now = time.time()
    if '-time' in sys.argv:
        print(f'[{now - CLOCK[0]:.1f}s] {label}')
    CLOCK[0] = now


AREA = os.path.join(SRC, 'props')
PH = os.path.join(AREA, 'ph')
TEX = os.path.join(AREA, 'tex')
HDR = os.path.join(AREA, 'hdr')
BAKE = os.path.join(AREA, 'bake')
VIEW = os.path.join(OUT, 'props')
os.makedirs(BAKE, exist_ok=True)
os.makedirs(VIEW, exist_ok=True)

SOCKETS = {}
KEEP = set()
_make = kit.obj


def tag(o, var=None, shift=True):
    me = o.data
    a = me.attributes.get('var') or me.attributes.new('var', 'FLOAT', 'FACE')
    a.data.foreach_set('value', [random.random() if var is None else var] * len(me.polygons))
    if shift and me.uv_layers:
        uv = me.uv_layers[0]
        n = len(me.loops)
        co = np.empty(n * 2, 'f4')
        uv.data.foreach_get('uv', co)
        co = co.reshape(-1, 2) + np.array([random.uniform(0, 7), random.uniform(0, 7)], 'f4')
        uv.data.foreach_set('uv', co.ravel())
    return o


def obj(name, me, materials, **kw):
    o = _make(name, me, materials, **kw)
    return tag(o, shift=kw.get('uv', True))


kit.obj = obj


def grain(o, axis=None, shift=True):
    me = o.data
    uv = me.uv_layers[0]
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    if axis is None:
        axis = int(np.argmax(co.max(0) - co.min(0)))
    vi = np.empty(len(me.loops), 'i4')
    me.loops.foreach_get('vertex_index', vi)
    nor = np.empty(len(me.polygons) * 3, 'f4')
    me.polygons.foreach_get('normal', nor)
    nor = np.abs(nor.reshape(-1, 3))
    total = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('loop_total', total)
    face = np.repeat(np.argmax(nor, axis=1), total)
    others = [a for a in range(3) if a != axis]
    p = co[vi]
    u = np.where(face == axis, p[:, others[0]], p[:, axis])
    v = np.where(face == axis, p[:, others[1]], np.where(face == others[0], p[:, others[1]], p[:, others[0]]))
    off = np.array([random.uniform(0, 7), random.uniform(0, 7)]) if shift else np.zeros(2)
    out = np.stack([u + off[0], v + off[1]], 1)
    uv.data.foreach_set('uv', out.astype('f4').ravel())
    return o


def plank(size, at=(0, 0, 0), m=None, yaw=0.0, rot=None, bevel=0.004, axis=None, name='plank', center=False, segments=1, **kw):
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if not center:
        bmesh.ops.translate(bm, vec=(0, 0, sy / 2), verts=bm.verts)
    kit._bevel(bm, bevel, segments)
    o = kit.from_bm(name, bm, m, at=at, yaw=yaw, rot=rot, **kw)
    return grain(o, axis)


def beam(a, b, width, height, m, bevel=0.004, roll=0.0, name='beam', **kw):
    pa, pb = P(*a), P(*b)
    d = pb - pa
    o = plank((width, height, d.length), (0, 0, 0), m, bevel=bevel, center=True, name=name, axis=1, **kw)
    q = d.to_track_quat('Y', 'Z')
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = q @ Quaternion((0, 1, 0), roll)
    o.location = (pa + pb) / 2
    return o


def rod(a, b, r, m, seg=10, r2=None, caps=True, name='rod', bevel=0.0, **kw):
    pa, pb = P(*a), P(*b)
    d = pb - pa
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    kit._bevel(bm, bevel, angle=50)
    o = kit.from_bm(name, bm, m, **kw)
    grain(o, 2)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    o.location = (pa + pb) / 2
    return o


def catmull(points, per=8, closed=False):
    p = np.array(points, float)
    n = len(p)
    out = []
    spans = n if closed else n - 1
    for i in range(spans):
        a = p[(i - 1) % n] if closed or i else 2 * p[0] - p[1]
        b, c = p[i], p[(i + 1) % n]
        d = p[(i + 2) % n] if closed or i + 2 < n else 2 * p[-1] - p[-2]
        for k in range(per):
            t = k / per
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed:
        out.append(p[-1])
    return [tuple(v) for v in out]


def pipe(path, r, m, seg=8, closed=False, caps=True, name='pipe', smooth_path=0, radii=None, twist=0.0, squash=1.0, **kw):
    pts = [P(*p) for p in (catmull(path, smooth_path, closed) if smooth_path else path)]
    n = len(pts)
    if smooth_path and radii is not None and len(radii) != n:
        radii = list(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(radii)), radii))
    t0 = (pts[1] - pts[0]).normalized()
    side = t0.orthogonal().normalized()
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rings, along, s, prev = [], [], 0.0, t0
    for i, p in enumerate(pts):
        a = pts[(i - 1) % n] if closed or i else p
        b = pts[(i + 1) % n] if closed or i < n - 1 else p
        t = (b - a).normalized()
        side = prev.rotation_difference(t) @ side
        prev = t
        up = t.cross(side).normalized()
        if i:
            s += (pts[i] - pts[i - 1]).length
        rr = radii[i] if radii is not None else r
        ring = []
        for j in range(seg):
            ang = 2 * math.pi * j / seg + twist * s
            ring.append(bm.verts.new(p + side * math.cos(ang) * rr + up * math.sin(ang) * rr * squash))
        rings.append(ring)
        along.append(s)
    if closed:
        along.append(s + (pts[0] - pts[-1]).length)
    girth = 2 * math.pi * r
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for j in range(seg):
            k = (j + 1) % seg
            f = bm.faces.new((a[j], a[k], b[k], b[j]))
            for loop, (u, v) in zip(f.loops, ((along[i], j), (along[i], j + 1), (along[i + 1], j + 1), (along[i + 1], j))):
                loop[uv].uv = (u, v / seg * girth)
    if caps and not closed:
        for ring in (rings[0][::-1], rings[-1]):
            f = bm.faces.new(ring)
            for loop, ang in zip(f.loops, np.linspace(0, 2 * math.pi, seg, endpoint=False)):
                loop[uv].uv = (math.cos(ang) * r, math.sin(ang) * r)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return lay(kit.from_bm(name, bm, m, uv=False, angle=kw.pop('angle', 70), **kw))


def grid(points, m, name='grid', closed_u=False, closed_v=False, thickness=0.0, uvs=None, angle=60, **kw):
    p = np.asarray(points, float)
    nu, nv = p.shape[:2]
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new('UVMap')
    verts = [[bm.verts.new(P(*p[i, j])) for j in range(nv)] for i in range(nu)]
    if uvs is None:
        du = np.linalg.norm(np.diff(p, axis=0), axis=-1).mean(1)
        dv = np.linalg.norm(np.diff(p, axis=1), axis=-1).mean(0)
        us, vs = np.concatenate([[0], np.cumsum(du)]), np.concatenate([[0], np.cumsum(dv)])
        us = np.append(us, us[-1] + (du.mean() if len(du) else 0))
        vs = np.append(vs, vs[-1] + (dv.mean() if len(dv) else 0))
        pick = lambda i, j: (us[i], vs[j])
    else:
        pick = lambda i, j: tuple(uvs[i % nu][j % nv])
    for i in range(nu if closed_u else nu - 1):
        for j in range(nv if closed_v else nv - 1):
            ii, jj = (i + 1) % nu, (j + 1) % nv
            q = [verts[i][j], verts[ii][j], verts[ii][jj], verts[i][jj]]
            if len(set(q)) < 4:
                continue
            f = bm.faces.new(q)
            for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[layer].uv = pick(a, b)
    bm.normal_update()
    o = kit.from_bm(name, bm, m, uv=False, angle=angle, **kw)
    if thickness:
        modifier(o, 'SOLIDIFY', thickness=thickness, offset=0.0)
        apply(o)
        smooth(o, angle)
    return o


def flip(o):
    o.data.flip_normals()
    return o


def weld(o, dist=1e-5):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bm.to_mesh(o.data)
    bm.free()
    return o


def outward(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def reset_normals(o, angle=40, weighted=False):
    me = o.data
    a = me.attributes.get('custom_normal')
    if a:
        me.attributes.remove(a)
    smooth(o, angle)
    if weighted:
        modifier(o, 'WEIGHTED_NORMAL', keep_sharp=True, weight=50)
        apply(o)
    return o


def decimate(o, tris):
    now = triangles([o])
    if now > tris:
        modifier(o, 'DECIMATE', ratio=tris / now, use_collapse_triangulate=True)
        apply(o)
    return o


def subdivide(o, levels=1, simple=False):
    modifier(o, 'SUBSURF', levels=levels, render_levels=levels, subdivision_type='SIMPLE' if simple else 'CATMULL_CLARK')
    return apply(o)


def solidify(o, thickness, offset=-1.0):
    modifier(o, 'SOLIDIFY', thickness=thickness, offset=offset)
    return apply(o)


def each_vertex(o, fn):
    me = o.data
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    out = fn(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1))
    back = np.stack([out[:, 0], -out[:, 2], out[:, 1]], 1)
    me.vertices.foreach_set('co', back.astype('f4').ravel())
    me.update()
    return o


def bounds(objs):
    bpy.context.view_layer.update()
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in objs:
        if o.type != 'MESH' or not len(o.data.vertices):
            continue
        co = np.empty(len(o.data.vertices) * 3, 'f4')
        o.data.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        m = np.array(o.matrix_world)
        co = co @ m[:3, :3].T + m[:3, 3]
        co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
        lo, hi = np.minimum(lo, co.min(0)), np.maximum(hi, co.max(0))
    return lo, hi


class Sock:
    __slots__ = ('g', 's')

    def __init__(self, g, s):
        self.g, self.s = g, s

    def __add__(self, o):
        return self.g.math('ADD', self, o)

    __radd__ = __add__

    def __sub__(self, o):
        return self.g.math('SUBTRACT', self, o)

    def __rsub__(self, o):
        return self.g.math('SUBTRACT', o, self)

    def __mul__(self, o):
        return self.g.math('MULTIPLY', self, o)

    __rmul__ = __mul__

    def __truediv__(self, o):
        return self.g.math('DIVIDE', self, o)

    def __pow__(self, o):
        return self.g.math('POWER', self, o)

    def clamp(self):
        return self.g.math('ADD', self, 0.0, clamp=True)

    def step(self, a, b, c=0.0, d=1.0, kind='SMOOTHSTEP'):
        n = self.g.new('ShaderNodeMapRange')
        n.interpolation_type = kind
        for k, v in zip(('Value', 'From Min', 'From Max', 'To Min', 'To Max'), (self, a, b, c, d)):
            self.g.put(n.inputs[k], v)
        return Sock(self.g, n.outputs[0])

    def line(self, a, b, c=0.0, d=1.0):
        return self.step(a, b, c, d, 'LINEAR')


_LUMA = {}


def luma(path):
    if path not in _LUMA:
        img = kit._image(path, True)
        px = np.empty(len(img.pixels), 'f4')
        img.pixels.foreach_get(px)
        px = px.reshape(-1, img.channels)[:, :3]
        lin = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
        _LUMA[path] = float((lin @ np.array([0.2126, 0.7152, 0.0722], 'f4')).mean())
    return _LUMA[path]


class Graph:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self._cache = {}

    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, socket, value):
        if isinstance(value, Sock):
            self.t.links.new(value.s, socket)
        elif isinstance(value, str):
            socket.default_value = (*linear(value), 1)
        elif value is not None:
            if isinstance(value, (tuple, list)) and socket.type == 'RGBA' and len(value) == 3:
                value = (*value, 1)
            socket.default_value = value

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        for s, v in zip(n.inputs, (a, b, c)):
            if v is not None:
                self.put(s, v)
        return Sock(self, n.outputs[0])

    def vmath(self, op, a, b=None, scale=None):
        n = self.new('ShaderNodeVectorMath', operation=op)
        self.put(n.inputs[0], a)
        if b is not None:
            self.put(n.inputs[1], b)
        if scale is not None:
            self.put(n.inputs['Scale'], scale)
        return Sock(self, n.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else n.outputs[0])

    def mix(self, a, b, f, mode='MIX'):
        n = self.new('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True)
        self.put(n.inputs['Factor'], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return Sock(self, n.outputs[2])

    def lerp(self, a, b, f):
        n = self.new('ShaderNodeMix', data_type='FLOAT', clamp_factor=True)
        self.put(n.inputs['Factor'], f)
        self.put(n.inputs[2], a)
        self.put(n.inputs[3], b)
        return Sock(self, n.outputs[0])

    def shade(self, color, k):
        if isinstance(k, Sock):
            c = self.new('ShaderNodeCombineColor')
            for s in c.inputs:
                self.put(s, k)
            return self.mix(color, Sock(self, c.outputs[0]), 1.0, 'MULTIPLY')
        return self.mix(color, (k, k, k, 1), 1.0, 'MULTIPLY')

    def rgb(self, r, g, b):
        c = self.new('ShaderNodeCombineColor')
        for s, v in zip(c.inputs, (r, g, b)):
            self.put(s, v)
        return Sock(self, c.outputs[0])

    def split(self, color):
        n = self.new('ShaderNodeSeparateColor')
        self.put(n.inputs[0], color)
        return [Sock(self, s) for s in n.outputs]

    def xyz(self, v):
        n = self.new('ShaderNodeSeparateXYZ')
        self.put(n.inputs[0], v)
        return [Sock(self, s) for s in n.outputs]

    def vec(self, x, y, z):
        n = self.new('ShaderNodeCombineXYZ')
        for s, v in zip(n.inputs, (x, y, z)):
            self.put(s, v)
        return Sock(self, n.outputs[0])

    def hsv(self, color, h=0.5, s=1.0, v=1.0):
        n = self.new('ShaderNodeHueSaturation')
        for k, x in (('Hue', h), ('Saturation', s), ('Value', v), ('Color', color)):
            self.put(n.inputs[k], x)
        return Sock(self, n.outputs[0])

    def bw(self, color):
        n = self.new('ShaderNodeRGBToBW')
        self.put(n.inputs[0], color)
        return Sock(self, n.outputs[0])

    def ramp(self, f, stops, kind='LINEAR'):
        n = self.new('ShaderNodeValToRGB')
        n.color_ramp.interpolation = kind
        e = n.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (pos, color) in zip(e, sorted(stops, key=lambda s: s[0])):
            el.position = pos
            el.color = (*linear(color), 1)
        self.put(n.inputs[0], f)
        return Sock(self, n.outputs[0])

    def attr(self, name, out='Fac'):
        key = ('attr', name, out)
        if key not in self._cache:
            n = self.new('ShaderNodeAttribute', attribute_name=name)
            self._cache[key] = Sock(self, n.outputs[out])
        return self._cache[key]

    def var(self):
        return self.attr('var')

    def loc(self):
        return self.attr('loc', 'Vector')

    def geo(self, out='Normal'):
        key = ('geo', out)
        if key not in self._cache:
            self._cache[key] = Sock(self, self.new('ShaderNodeNewGeometry').outputs[out])
        return self._cache[key]

    def uv(self, size=1.0, turn=False, offset=None, layer='UVMap', stretch=(1, 1)):
        key = ('uv', size, turn, str(offset), layer, stretch)
        if key not in self._cache:
            n = self.new('ShaderNodeUVMap', uv_map=layer)
            mp = self.new('ShaderNodeMapping')
            self.t.links.new(n.outputs[0], mp.inputs[0])
            mp.inputs['Scale'].default_value = (stretch[0] / size, stretch[1] / size, 1)
            if turn:
                mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
            if offset is not None:
                self.put(mp.inputs['Location'], offset)
            self._cache[key] = Sock(self, mp.outputs[0])
        return self._cache[key]

    def image(self, path, color=True, vector=None, box=None, interpolation='Cubic'):
        n = self.new('ShaderNodeTexImage', interpolation=interpolation)
        n.image = kit._image(path, color)
        if box is not None:
            n.projection = 'BOX'
            n.projection_blend = box
        if vector is not None:
            self.put(n.inputs[0], vector)
        return Sock(self, n.outputs[0])

    def noise(self, scale=5.0, detail=4.0, rough=0.5, vector=None, seed=0.0, distort=0.0, color=False):
        n = self.new('ShaderNodeTexNoise', noise_dimensions='4D')
        self.put(n.inputs['Vector'], self.loc() if vector is None else vector)
        for k, v in (('W', seed), ('Scale', scale), ('Detail', detail), ('Roughness', rough), ('Distortion', distort)):
            self.put(n.inputs[k], v)
        return Sock(self, n.outputs[1 if color else 0])

    def cells(self, scale=5.0, vector=None, feature='F1', out='Distance', randomness=1.0):
        n = self.new('ShaderNodeTexVoronoi', feature=feature)
        self.put(n.inputs['Vector'], self.loc() if vector is None else vector)
        self.put(n.inputs['Scale'], scale)
        self.put(n.inputs['Randomness'], randomness)
        return Sock(self, n.outputs[out])

    def stretch(self, vector, x=1.0, y=1.0, z=1.0, rot=None, at=None):
        mp = self.new('ShaderNodeMapping')
        self.put(mp.inputs[0], vector)
        mp.inputs['Scale'].default_value = (x, y, z)
        if rot:
            mp.inputs['Rotation'].default_value = rot
        if at:
            mp.inputs['Location'].default_value = at
        return Sock(self, mp.outputs[0])

    def ao(self, distance=0.1, samples=8):
        key = ('ao', distance)
        if key not in self._cache:
            n = self.new('ShaderNodeAmbientOcclusion', samples=samples, only_local=False)
            n.inputs['Distance'].default_value = distance
            self._cache[key] = Sock(self, n.outputs['AO'])
        return self._cache[key]

    def bevel(self, radius=0.005, normal=None, samples=6):
        n = self.new('ShaderNodeBevel', samples=samples)
        n.inputs['Radius'].default_value = radius
        if normal is not None:
            self.put(n.inputs['Normal'], normal)
        return Sock(self, n.outputs[0])

    def edges(self, radius=0.01, gain=6.0):
        key = ('edges', radius, gain)
        if key not in self._cache:
            d = self.vmath('DOT_PRODUCT', self.bevel(radius), self.geo('Normal'))
            open_side = self.ao(max(radius * 4, 0.02)).step(0.55, 0.85)
            self._cache[key] = ((1 - d) * gain * open_side).clamp()
        return self._cache[key]

    def bump(self, height, distance=0.002, strength=1.0, normal=None):
        n = self.new('ShaderNodeBump')
        n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = distance
        self.put(n.inputs['Height'], height)
        if normal is not None:
            self.put(n.inputs['Normal'], normal)
        return Sock(self, n.outputs[0])

    def normal_map(self, color, strength=1.0, layer='UVMap'):
        n = self.new('ShaderNodeNormalMap', uv_map=layer)
        self.put(n.inputs['Color'], color)
        n.inputs['Strength'].default_value = strength
        return Sock(self, n.outputs[0])

    def tex(self, name, size=1.0, turn=False, normal=1.0, stretch=(1, 1)):
        folder = os.path.join(TEX, name)
        v = self.uv(size, turn, stretch=stretch)
        color = self.image(os.path.join(folder, 'color.jpg'), True, v)
        arm = self.split(self.image(os.path.join(folder, 'arm.jpg'), False, v))
        if turn and normal:
            n = self.bump(self.bw(self.image(os.path.join(folder, 'height.jpg'), False, v)), 0.004 * normal * size) if os.path.exists(os.path.join(folder, 'height.jpg')) else None
        else:
            n = self.normal_map(self.image(os.path.join(folder, 'normal.jpg'), False, v), normal) if normal else None
        return color, arm[1], n, arm[0]

    def triplanar(self, name, size=1.0, blend=0.35, bump=0.01, coord=None):
        folder = os.path.join(TEX, name)
        v = self.stretch(self.loc() if coord is None else coord, 1 / size, 1 / size, 1 / size)
        color = self.image(os.path.join(folder, 'color.jpg'), True, v, blend)
        rough = self.split(self.image(os.path.join(folder, 'arm.jpg'), False, v, blend))[1]
        height = self.bw(self.image(os.path.join(folder, 'height.jpg'), False, v, blend)) if bump else None
        return color, rough, self.bump(height, bump) if bump else None, height

    def relative(self, color, name, contrast=1.0):
        mean = luma(os.path.join(TEX, name, 'color.jpg'))
        k = self.bw(color) / mean
        return (k - 1) * contrast + 1 if contrast != 1 else k

    def grime(self, amount=1.0, distance=0.08, scale=9.0):
        n = self.noise(scale, 6, 0.6, seed=3.3)
        cavity = 1 - self.ao(distance).step(0.25, 0.95)
        return ((cavity * 1.15 + n.step(0.42, 0.75) * 0.35) * amount).clamp()

    def low_dirt(self, height=0.25, scale=8.0, seed=5.0):
        z = self.xyz(self.loc())[2]
        n = self.noise(scale, 5, 0.6, seed=seed)
        return (1 - z.line(0.0, height) + (n - 0.5) * 1.1).step(0.35, 0.95)

    def finish(self, color, rough=0.5, metal=0.0, normal=None, ao=None, keep=False, emissive=None):
        out = self.new('ShaderNodeOutputMaterial')
        p = self.new('ShaderNodeBsdfPrincipled')
        self.put(p.inputs['Base Color'], color)
        self.put(p.inputs['Roughness'], rough)
        self.put(p.inputs['Metallic'], metal)
        if normal is not None:
            self.put(p.inputs['Normal'], normal)
        self.t.links.new(p.outputs[0], out.inputs[0])
        ec = self.new('ShaderNodeEmission')
        self.put(ec.inputs[0], color)
        eo = self.new('ShaderNodeEmission')
        occ = self.ao(0.25).line(0.0, 1.0) if ao is None else ao
        self.put(eo.inputs[0], self.rgb(occ, rough, metal))
        SOCKETS[self.m.name] = dict(out=out.inputs[0], full=p.outputs[0], color=ec.outputs[0], orm=eo.outputs[0])
        return self.m


def flat(name, color, rough=0.5, metal=0.0):
    if bpy.data.materials.get(name):
        return bpy.data.materials[name]
    return Graph(name).finish(color, rough, metal)


def glow(name):
    m = mat(name)
    KEEP.add(m.name)
    return m


def walk_image(socket):
    seen = set()
    stack = [socket]
    while stack:
        s = stack.pop()
        for link in s.links:
            n = link.from_node
            if n in seen:
                continue
            seen.add(n)
            if n.type == 'TEX_IMAGE' and n.image:
                return n.image
            stack += list(n.inputs)
    return None


def scan_material(m, tint=None, rough=None, tweak=None, keep_glass=True):
    p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    base, orm, nor = (walk_image(p.inputs[k]) for k in ('Base Color', 'Roughness', 'Normal'))
    g = Graph(f'{m.name}_src')
    v = g.uv(1.0)

    def pick(img, color):
        n = g.new('ShaderNodeTexImage', interpolation='Cubic')
        img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
        n.image = img
        g.put(n.inputs[0], v)
        return Sock(g, n.outputs[0])

    color = pick(base, True) if base else tuple(p.inputs['Base Color'].default_value)
    if tint:
        color = g.mix(color, tint, 1.0, 'MULTIPLY')
    if orm:
        a, r, k = g.split(pick(orm, False))
    else:
        a, r, k = 1.0, p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value
    normal = g.normal_map(pick(nor, False)) if nor else None
    if tweak:
        color, r, k, normal = tweak(g, color, r, k, normal)
    return g.finish(color, r if rough is None else rough, k, normal, a)


def load_scan(name, parts=None, skip=None):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH, name, f'{name}.gltf'), merge_vertices=True)
    fresh = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    world = {o.name: o.matrix_world.copy() for o in fresh}
    keep = []
    for o in fresh:
        good = o.type == 'MESH' and (parts is None or any(o.name.startswith(p) for p in parts)) and not (skip and any(s in o.name for s in skip))
        if good:
            o.parent = None
            o.matrix_world = world[o.name]
            freeze(o)
            keep.append(o)
    for o in fresh:
        if o not in keep:
            bpy.data.objects.remove(o)
    return keep


def scan(name, parts=None, skip=None, tris=1500, yaw=0.0, scale=1.0, keep=(), drop=0.0, tweak=None, tint=None, rough=None, turn=None, cull=True, prepare=None, glows=None, remove=(), swap=None):
    objs = load_scan(name, parts, skip)
    for o in objs if remove else []:
        drop_material(o, remove)
    if prepare:
        objs = prepare(objs)
    done = {}
    for o in objs:
        for i, m in enumerate(o.data.materials):
            if any(m.name.startswith(k) for k in keep):
                continue
            lit = next((v for k, v in (glows or {}).items() if m.name.startswith(k)), None)
            if lit:
                o.data.materials[i] = glow(lit)
                continue
            if m.name not in done:
                done[m.name] = swap[m.name]() if swap and m.name in swap else scan_material(m, tint, rough, tweak)
            o.data.materials[i] = done[m.name]
    high = join(objs, f'{name}_high') if len(objs) > 1 else objs[0]
    high.name = f'{name}_high'
    if turn is not None:
        high.data.transform(turn)
    high.data.transform(Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Scale(scale, 4))
    seat(high, drop)
    tag(high, shift=False)
    low = high.copy()
    low.data = high.data.copy()
    low.name = name
    bpy.context.scene.collection.objects.link(low)
    a = low.data.attributes.get('custom_normal')
    if a:
        low.data.attributes.remove(a)
    if glows:
        drop_material(high, list(KEEP), exact=True)
    weld(low)
    lap(f'import {name}')
    if cull:
        cull_hidden(low)
        lap('cull')
    decimate(low, tris)
    lap('decimate')
    return low, high


def drop_material(o, names, exact=False):
    idx = {i for i, m in enumerate(o.data.materials) if m and (m.name in names if exact else any(m.name.startswith(n) for n in names))}
    if not idx:
        return o
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in idx], context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    return o


def lean(o, tris):
    me = o.data
    a = me.attributes.get('custom_normal')
    if a:
        me.attributes.remove(a)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.2), verts=bm.verts, edges=bm.edges, delimit={'MATERIAL', 'UV', 'SEAM'})
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(me)
    bm.free()
    return decimate(o, tris)


def drop_loose(objs, test):
    for o in objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        seen, dead = set(), []
        for f in bm.faces:
            if f in seen:
                continue
            stack, group = [f], []
            seen.add(f)
            while stack:
                g = stack.pop()
                group.append(g)
                for v in g.verts:
                    for h in v.link_faces:
                        if h not in seen:
                            seen.add(h)
                            stack.append(h)
            co = np.array([(v.co.x, v.co.z, -v.co.y) for g in group for v in g.verts])
            if test(co.min(0), co.max(0)):
                dead += group
        if dead:
            bmesh.ops.delete(bm, geom=dead, context='FACES')
            bm.to_mesh(o.data)
        bm.free()
    return objs


def cull_hidden(o, rays=40, reach=20.0):
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    golden = math.pi * (3 - math.sqrt(5))
    dirs = [Vector((math.cos(golden * i) * math.sqrt(1 - z * z), math.sin(golden * i) * math.sqrt(1 - z * z), z)) for i, z in enumerate(np.linspace(-0.98, 0.98, rays))]
    dead = []
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        spots = [c] + [c.lerp(v.co, 0.8) for v in f.verts]
        seen = False
        for d in dirs:
            if d.dot(n) < 0.05:
                continue
            for q in spots:
                if tree.ray_cast(q + n * 1e-4, d, reach)[0] is None:
                    seen = True
                    break
            if seen:
                break
        if not seen:
            dead.append(f)
    if dead:
        bmesh.ops.delete(bm, geom=dead, context='FACES')
        bm.to_mesh(o.data)
    bm.free()
    return o


def seat(o, drop=0.0, center=True):
    lo, hi = bounds([o])
    mid = (lo + hi) / 2
    o.data.transform(Matrix.Translation(P(-mid[0] if center else 0, -lo[1] - drop, -mid[2] if center else 0)))
    return o


class Item:
    def __init__(self, name, parts, high=None, uv='smart', density=1.0, angle=62, sharp=35, weighted=True, extrude=0.008, seat_it=False, limit=None, late=None, ghost=False, sheer=False, spin=0, **meta):
        parts = parts if isinstance(parts, (list, tuple)) else [parts]
        parts = [p for p in parts if p]
        for p in parts:
            freeze(p)
        self.name = name
        self.high = high
        self.uv = uv
        self.density = density
        self.angle = angle
        self.sharp = sharp
        self.weighted = weighted
        self.extrude = extrude
        self.late = late
        self.ghost = ghost
        self.sheer = sheer
        self.spin = spin
        self.meta = meta
        o = join(parts, name) if len(parts) > 1 else parts[0]
        o.name = name
        o.data.name = name
        if seat_it:
            seat(o)
        self.low = o
        if limit and not high and triangles([o]) > limit:
            shade(o, sharp, weighted)
            self.high = high = copy(o, linked=False)
            high.name = f'{name}_high'
            drop_material(high, list(KEEP), exact=True)
            lean(o, limit)
            self.extrude = min(extrude, 0.004)
        for x in [o] + ([high] if high else []):
            me = x.data
            co = np.empty(len(me.vertices) * 3, 'f4')
            me.vertices.foreach_get('co', co)
            a = me.attributes.get('loc') or me.attributes.new('loc', 'FLOAT_VECTOR', 'POINT')
            a.data.foreach_set('vector', co)
        self.extra = self._split_glow()
        shade(self.low, sharp, weighted)

    def _split_glow(self):
        o = self.low
        idx = [i for i, m in enumerate(o.data.materials) if m and m.name in KEEP]
        if not idx:
            return None
        mi = np.empty(len(o.data.polygons), 'i4')
        o.data.polygons.foreach_get('material_index', mi)
        mask = np.isin(mi, idx)
        if not mask.any():
            return None
        other = o.copy()
        other.data = o.data.copy()
        other.name = f'{self.name}_glow'
        o.users_collection[0].objects.link(other)
        for ob, drop in ((o, mask), (other, ~mask)):
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(drop)[0]], context='FACES')
            bm.to_mesh(ob.data)
            bm.free()
        return other


def shade(o, sharp=35, weighted=True):
    a = o.data.attributes.get('custom_normal')
    if a:
        o.data.attributes.remove(a)
    smooth(o, sharp)
    if weighted:
        modifier(o, 'WEIGHTED_NORMAL', keep_sharp=True, weight=50)
        apply(o)
    return o


def select(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def edit(objs, fn):
    select(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='SELECT')
    try:
        bpy.ops.uv.select_all(action='SELECT')
    except RuntimeError:
        pass
    fn()
    bpy.ops.object.mode_set(mode='OBJECT')


def lay(o):
    a = o.data.attributes.get('laid') or o.data.attributes.new('laid', 'INT', 'FACE')
    a.data.foreach_set('value', [1] * len(o.data.polygons))
    return o


def chunk(o, size=1.2, axis=0, jump=20.0):
    me = o.data
    uv = props_pack.read_uv(o, 'UVMap')
    totals = np.array([p.loop_total for p in me.polygons])
    starts = np.concatenate([[0], np.cumsum(totals)[:-1]])
    middle = np.add.reduceat(uv[:, axis], starts) / totals
    uv[:, axis] += np.repeat(np.floor(middle / size), totals) * jump
    props_pack.write_uv(o, uv, 'UVMap')
    return lay(o)


def laid_mask(o):
    a = o.data.attributes.get('laid')
    n = len(o.data.polygons)
    if not a:
        return np.zeros(n, bool)
    v = np.empty(n, 'i4')
    a.data.foreach_get('value', v)
    return v == 1


def shrinkage(o):
    me = o.data
    k = np.ones(len(me.polygons), 'f4')
    a = me.attributes.get('squeeze')
    if a:
        a.data.foreach_get('value', k)
        k[k <= 0] = 1.0
    return np.repeat(k, [p.loop_total for p in me.polygons])[:, None]


def atlas_uv(items, cells=256, pixels=1024):
    kept = {}
    for it in items:
        me = it.low.data
        if not me.uv_layers:
            me.uv_layers.new(name='UVMap')
        me.uv_layers[0].name = 'UVMap'
        me.uv_layers.active = me.uv_layers[0]
        a = me.uv_layers.get('atlas') or me.uv_layers.new(name='atlas')
        me.uv_layers.active = a
        me.uv_layers[0].active_render = True
        mask = laid_mask(it.low)
        if mask.any():
            kept[it.name] = (np.repeat(mask, [p.loop_total for p in me.polygons]), props_pack.read_uv(it.low, 'UVMap'))
    for it in items:
        if it.uv == 'box':
            cluster_seams(it.low)
    for it in items:
        if it.uv == 'keep' or (it.name in kept and kept[it.name][0].all()):
            continue
        if it.uv in ('smart', 'mixed'):
            edit([it.low], lambda: bpy.ops.uv.smart_project(angle_limit=math.radians(it.angle), island_margin=0.0, margin_method='FRACTION', area_weight=0.3, correct_aspect=False))
        else:
            edit([it.low], lambda: bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=0.0, iterations=24))
    for it in items:
        if it.name in kept:
            mask, uv = kept[it.name]
            co = props_pack.read_uv(it.low)
            co[mask] = uv[mask] * shrinkage(it.low)[mask] + np.array([50.0, 50.0])
            props_pack.write_uv(it.low, co)
    lap('unwrap')
    count, used, density = props_pack.pack([i.low for i in items], cells, pixels=pixels, weights={i.low.name: i.density for i in items})
    lap(f'pack {count} ilhas {density:.0f} px/m')
    return used


def stamp(items):
    frames = {}
    for it in items:
        if it.ghost:
            here = np.concatenate([props_pack.read_uv(it.low, 'UVMap'), np.ones((len(it.low.data.loops), 1))], 1)
            frames[it.ghost] = np.linalg.lstsq(here, props_pack.read_uv(it.low, 'atlas'), rcond=None)[0]
    for it in items:
        if not it.late:
            continue
        me = it.late.data
        kind = np.empty(len(me.polygons), 'i4')
        me.attributes['sprig'].data.foreach_get('value', kind)
        loop = np.repeat(kind, [p.loop_total for p in me.polygons])
        uv = props_pack.read_uv(it.late, 'UVMap')
        out = np.zeros_like(uv)
        for k, frame in frames.items():
            hit = loop == k
            out[hit] = np.concatenate([uv[hit], np.ones((hit.sum(), 1))], 1) @ frame
        props_pack.write_uv(it.late, out, 'UVMap')
        me.attributes.remove(me.attributes['sprig'])


def ghost_mask(items, size, grow=3):
    mask = np.zeros((size, size), bool)
    for it in items:
        if it.ghost:
            uv = props_pack.read_uv(it.low, 'atlas') * size
            lo, hi = np.floor(uv.min(0)).astype(int) - grow, np.ceil(uv.max(0)).astype(int) + grow
            mask[max(lo[1], 0):hi[1], max(lo[0], 0):hi[0]] = True
    return mask


def cluster_seams(o, rounds=14, tolerance=0.35):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    axes = [Vector(a) for a in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    score = np.array([[f.normal.dot(a) for a in axes] for f in bm.faces])
    label = score.argmax(1)
    near = [[(e.link_faces[0] if e.link_faces[1] == f else e.link_faces[1]).index for e in f.edges if len(e.link_faces) == 2] for f in bm.faces]
    for _ in range(rounds):
        new = label.copy()
        for i, n in enumerate(near):
            if not n:
                continue
            votes = np.bincount(label[n], minlength=6)
            k = int(votes.argmax())
            if k != label[i] and votes[k] > votes[label[i]] and score[i, k] > tolerance:
                new[i] = k
        if (new == label).all():
            break
        label = new
    seen = np.full(len(near), -1)
    groups = []
    for i in range(len(near)):
        if seen[i] >= 0:
            continue
        stack, members = [i], []
        seen[i] = len(groups)
        while stack:
            j = stack.pop()
            members.append(j)
            for n in near[j]:
                if seen[n] < 0 and label[n] == label[i]:
                    seen[n] = len(groups)
                    stack.append(n)
        groups.append(members)
    area = np.array([f.calc_area() for f in bm.faces])
    total = area.sum()
    for members in sorted(groups, key=lambda g: area[g].sum()):
        if area[members].sum() > total * 0.012:
            continue
        own = seen[members[0]]
        around = [seen[n] for j in members for n in near[j] if seen[n] != own]
        if around:
            seen[members] = np.bincount(around).argmax()
    for e in bm.edges:
        e.seam = len(e.link_faces) != 2 or bool(seen[e.link_faces[0].index] != seen[e.link_faces[1].index])
    bm.to_mesh(o.data)
    bm.free()
    return o


def route(kind, image):
    for m in bpy.data.materials:
        spec = SOCKETS.get(m.name)
        if not spec:
            continue
        t = m.node_tree
        t.links.new(spec[{'color': 'color', 'orm': 'orm', 'normal': 'full', 'full': 'full'}[kind]], spec['out'])
        if image:
            n = t.nodes.get('bake') or t.nodes.new('ShaderNodeTexImage')
            n.name = 'bake'
            n.image = image
            for other in t.nodes:
                other.select = False
            n.select = True
            t.nodes.active = n


def push_pull(px, mask):
    levels = [(px * mask[..., None], mask.astype('f4'))]
    while min(levels[-1][0].shape[:2]) > 1:
        c, w = levels[-1]
        h, k = c.shape[0] // 2, c.shape[1] // 2
        c2 = c[:h * 2, :k * 2].reshape(h, 2, k, 2, -1).sum((1, 3))
        w2 = w[:h * 2, :k * 2].reshape(h, 2, k, 2).sum((1, 3))
        d = np.maximum(w2, 1e-6)
        seen = w2 > 0
        levels.append((np.where(seen[..., None], c2 / d[..., None], 0), seen.astype('f4')))
    fill = levels[-1][0]
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(fill, 2, 0), 2, 1)
        if up.shape[0] < c.shape[0] or up.shape[1] < c.shape[1]:
            up = np.pad(up, ((0, c.shape[0] - up.shape[0]), (0, c.shape[1] - up.shape[1]), (0, 0)), 'edge')
        fill = np.where(w[..., None] > 0, c, up[:c.shape[0], :c.shape[1]])
    return fill


def dilate(px, mask, rounds=2):
    c, w = px * mask[..., None], mask.astype('f4')
    for _ in range(rounds):
        total, weight = np.zeros_like(c), np.zeros_like(w)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = 1.0 if dx == 0 or dy == 0 else 0.5
                total += np.roll(c, (dy, dx), (0, 1)) * k
                weight += np.roll(w, (dy, dx), (0, 1)) * k
        fresh = (w == 0) & (weight > 0)
        c[fresh] = total[fresh] / weight[fresh][:, None]
        w[fresh] = 1
    return c, w > 0


def pixels(img):
    w, h = img.size
    px = np.empty(w * h * 4, 'f4')
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def store(px, path, size, color, bad=None, cards=None):
    mask = px[..., 3] > 0.5
    alpha = None if cards is None else np.where(cards, mask, 1.0).astype('f4')
    if bad is not None:
        mask &= ~bad
    rgb = push_pull(*dilate(px[..., :3], mask))
    while rgb.shape[0] > size:
        k = rgb.shape[0] // 2
        rgb = rgb.reshape(k, 2, k, 2, 3).mean((1, 3))
        if alpha is not None:
            alpha = alpha.reshape(k, 2, k, 2).mean((1, 3))
    out = bpy.data.images.new(os.path.basename(path), rgb.shape[1], rgb.shape[0], alpha=alpha is not None)
    out.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    full = np.ones((*rgb.shape[:2], 4), 'f4')
    full[..., :3] = np.clip(rgb, 0, 1)
    if alpha is not None:
        full[..., 3] = alpha
    out.pixels.foreach_set(full.ravel())
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    return out


def bake_pass(kind, image, items, samples):
    scene = bpy.context.scene
    scene.cycles.samples = samples
    route(kind, image)
    mode = 'NORMAL' if kind == 'normal' else 'EMIT'
    common = dict(type=mode, margin=0, use_clear=False, uv_layer='atlas')
    own = [i for i in items if not i.high]
    if own:
        for k, it in enumerate(own):
            it.low.location = ((k % 8) * 60, (k // 8) * 60, 0)
        lows = [i.low for i in own]
        hide_all_but(lows)
        select(lows)
        bpy.ops.object.bake(use_selected_to_active=False, **common)
        for it in own:
            it.low.location = (0, 0, 0)
    for it in items:
        if it.high:
            hide_all_but([it.low, it.high])
            select([it.high, it.low], it.low)
            bpy.ops.object.bake(use_selected_to_active=True, cage_extrusion=it.extrude, max_ray_distance=it.extrude * 2.2, **common)
    hide_all_but(None)


def hide_all_but(objs):
    for o in bpy.context.scene.objects:
        o.hide_render = objs is not None and o not in objs


def blended(m):
    name = f'{m.name}_sheer'
    other = bpy.data.materials.get(name)
    if not other:
        other = m.copy()
        other.name = name
        t = other.node_tree
        p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        paint = p.inputs['Base Color'].links[0].from_node
        t.links.new(paint.outputs[1], p.inputs['Alpha'])
        other['blend'] = True
    return other


def final_material(name, color, normal, orm, masked=False):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    p = t.nodes.new('ShaderNodeBsdfPrincipled')
    t.links.new(p.outputs[0], out.inputs[0])

    def tex(img):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = img
        return n

    paint = tex(color)
    t.links.new(paint.outputs[0], p.inputs['Base Color'])
    if masked:
        t.links.new(paint.outputs[1], p.inputs['Alpha'])
        m['masked'] = True
    sep = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(tex(orm).outputs[0], sep.inputs[0])
    t.links.new(sep.outputs[1], p.inputs['Roughness'])
    t.links.new(sep.outputs[2], p.inputs['Metallic'])
    if normal:
        nm = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(tex(normal).outputs[0], nm.inputs['Color'])
        t.links.new(nm.outputs[0], p.inputs['Normal'])
    group = bpy.data.node_groups.get('glTF Material Output')
    if not group:
        group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        group.nodes.new('NodeGroupInput')
    gn = t.nodes.new('ShaderNodeGroup')
    gn.node_tree = group
    t.links.new(sep.outputs[0], gn.inputs[0])
    return m


def bake_group(group, items, size=1024, color=None, normal=None, orm=None, samples=24, over=1, cells=256, view=True, tile=(480, 400)):
    lap('build')
    fill = atlas_uv(items, cells, size)
    stamp(items)
    cards = ghost_mask(items, size * over) if any(i.ghost for i in items) else None
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    gpu()
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    work = size * over
    raw = {}
    for kind in ('normal', 'color', 'orm'):
        img = bpy.data.images.new(f'{group}_{kind}_work', work, work, alpha=True)
        img.generated_color = (0, 0, 0, 0)
        img.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'
        bake_pass(kind, img, items, samples)
        raw[kind] = pixels(img)
        bpy.data.images.remove(img)
        lap(kind)
    bad = raw['normal'][..., 2] < 0.6 if any(i.high for i in items) else None
    saved = {k: store(raw[k], os.path.join(BAKE, f'{group}_{k}.png'), v, k == 'color', bad, cards if k == 'color' else None) for k, v in (('color', color or size), ('orm', orm or size // 2), ('normal', normal or size))}
    m = final_material(f'props_{group}', saved['color'], saved['normal'], saved['orm'], any(i.late and not i.sheer for i in items))
    for it in items:
        if it.ghost:
            bpy.data.objects.remove(it.low)
            bpy.data.objects.remove(it.high)
    items = [it for it in items if not it.ghost]
    for it in items:
        close(it, m)
    path = os.path.join(BAKE, f'{group}.blend')
    bpy.data.libraries.write(path, {it.low for it in items}, fake_user=True, compress=True, path_remap='ABSOLUTE')
    json.dump({it.name: {**it.meta, 'group': group} for it in items}, open(os.path.join(BAKE, f'{group}.json'), 'w'), indent=1)
    lines = [f'{it.name} {triangles([it.low])}t {"x".join(str(round(float(v), 2)) for v in (bounds([it.low])[1] - bounds([it.low])[0]))}' for it in items]
    print(f'[bake] {group} {size}px uso {fill * 100:.0f}% | ' + ' | '.join(lines))
    if view:
        for it in items:
            portrait(it.low, os.path.join(VIEW, group, f'{it.name}.jpg'), size=tile, others=[x.low for x in items])
            lap('view')
    return items


def close(it, m):
    o = it.low
    me = o.data
    me.materials.clear()
    me.materials.append(m)
    me.polygons.foreach_set('material_index', [0] * len(me.polygons))
    first = me.uv_layers['atlas']
    first.active = True
    me.uv_layers.remove(me.uv_layers['UVMap'])
    me.uv_layers['atlas'].name = 'UVMap'
    me.uv_layers['UVMap'].active_render = True
    parts = [o]
    if it.extra:
        e = it.extra.data
        while len(e.uv_layers) > 1:
            e.uv_layers.remove(e.uv_layers[-1])
        if e.uv_layers:
            e.uv_layers[0].name = 'UVMap'
        parts.append(it.extra)
    for x in parts:
        for name in ('var', 'loc', 'laid', 'tip', 'zone', 'half', 'squeeze'):
            a = x.data.attributes.get(name)
            if a:
                x.data.attributes.remove(a)
    if it.late:
        it.late.data.materials.clear()
        it.late.data.materials.append(blended(m) if it.sheer else m)
        parts.append(it.late)
    if it.extra:
        used = sorted({p.material_index for p in it.extra.data.polygons})
        mats = [it.extra.data.materials[i] for i in used]
        mi = [used.index(p.material_index) for p in it.extra.data.polygons]
        it.extra.data.materials.clear()
        for x in mats:
            it.extra.data.materials.append(x)
        it.extra.data.polygons.foreach_set('material_index', mi)
        shade(it.extra, it.sharp, False)
    if it.spin:
        parts += spun(it.low, it.spin)
    if len(parts) > 1:
        it.low = join(parts, it.name)
    a = it.low.data.attributes.get('spun')
    if a:
        it.low.data.attributes.remove(a)
    it.low.name = it.name
    it.low.data.name = it.name


def spun(o, count):
    flags = np.empty(len(o.data.polygons), 'i4')
    o.data.attributes['spun'].data.foreach_get('value', flags)
    base = copy(o, linked=False)
    bm = bmesh.new()
    bm.from_mesh(base.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(flags != 1)[0]], context='FACES')
    bm.to_mesh(base.data)
    bm.free()
    out = []
    for k in range(1, count):
        x = base if k == count - 1 else copy(base, linked=False)
        x.matrix_world = Matrix.Rotation(k * 2 * math.pi / count, 4, 'Z')
        out.append(x)
    for x in out:
        freeze(x)
    return out


def stage(kind='studio'):
    scene = bpy.context.scene
    for o in list(scene.objects):
        if o.name in ('sol', 'chao_view'):
            bpy.data.objects.remove(o)
    sky('studio', 0.85 if kind == 'studio' else 0.6, os.path.join(HDR, 'studio_small_08.hdr' if kind == 'studio' else 'kloofendal_48d_partly_cloudy_puresky.hdr'), 0.7)
    sun(44, 205, 4.2)
    f = _make('chao_view', bpy.data.meshes.new('chao_view'), 'matte_black', uv=False, angle=None)
    f.data.from_pydata([(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [], [(0, 1, 2, 3)])
    f.data.materials.clear()
    f.data.materials.append(material('chao_view', '#6b6a6d', 0.9))


def portrait(o, path, size=(480, 400), angle=(0.62, 0.42, -0.78), lens=60, fit=1.12, samples=20, others=(), kind='studio', at=None, zoom=1.0):
    if not bpy.data.objects.get('chao_view'):
        stage(kind)
    for x in bpy.context.scene.objects:
        if x.type == 'MESH' and x.name != 'chao_view':
            x.hide_render = x != o
    lo, hi = bounds([o])
    mid = (lo + hi) / 2 if at is None else np.array(at, float)
    r = float(np.linalg.norm(hi - lo)) / 2 / zoom
    d = np.array(angle, float)
    d /= np.linalg.norm(d)
    fov = 2 * math.atan(18 / lens * size[1] / size[0])
    eye = mid + d * r * fit / math.sin(fov / 2)
    bpy.context.scene.render.use_persistent_data = True
    shot(path, tuple(eye), tuple(mid), lens=lens, size=size, samples=samples)
    for x in bpy.context.scene.objects:
        x.hide_render = False


ALL = ['lucas', 'natal', 'praia', 'serra']


def phys(mass, shape, impact, dynamic=True, friction=0.6, restitution=0.12, biomes=None, **kw):
    return dict(mass=mass, shape=shape, impact=impact, dynamic=dynamic, friction=friction, restitution=restitution, biomes=biomes or ALL, **kw)


def scanned(id, name, meta, extrude=0.006, density=1.0, sharp=40, weighted=True, uv='keep', **kw):
    low, high = scan(name, **kw)
    return Item(id, low, high, uv=uv, extrude=extrude, density=density, sharp=sharp, weighted=weighted, **meta)


def place(o, at=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0, scale=1.0):
    m = Matrix.Translation(P(*at)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Scale(scale, 4)
    o.matrix_world = m @ o.matrix_basis
    return freeze(o)


def combo(name, own, scans, meta, **kw):
    for o in own:
        freeze(o)
    high = [copy(o, linked=False) for o in own if not any(m.name in KEEP for m in o.data.materials)] + [h for _, h in scans]
    low = list(own) + [l for l, _ in scans]
    return Item(name, low, join(high, f'{name}_high'), **kw, **meta)


def run(groups):
    names = [a for a in args() if not a.startswith('-')]
    for name in names or list(groups):
        fn, options = groups[name]
        reset(sum(map(ord, name)))
        SOCKETS.clear()
        KEEP.clear()
        if '-look' in args():
            route_look(fn(), name)
        else:
            bake_group(name, fn(), **options)


def route_look(items, name):
    route('full', None)
    for it in items:
        if it.spin:
            it.low = join([it.low] + spun(it.low, it.spin), it.name)
        if it.extra:
            it.extra.parent = it.low
    for it in items:
        portrait(it.high or it.low, os.path.join(VIEW, name, f'{it.name}.jpg'), samples=16)
        print('[look]', it.name, triangles([it.low]), [round(float(v), 2) for v in bounds([it.low])[1] - bounds([it.low])[0]])
