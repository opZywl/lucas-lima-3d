import re

import serra_clay
from biome import *
from santuario_clay import Piece, divide, limb, merged, shell, simplify, unit
from santuario_clay import ball as orb, join as melt

TAU = math.tau
EAST, UP, SOUTH = np.eye(3)
EMBER = 'brasa'
SKY = 9.0


def palette(place='arcano'):
    source = open(os.path.join(ROOT, 'src', 'core', 'palette.ts'), encoding='utf8').read()
    pairs = r"(\w+):\s*\[?'(#[0-9a-fA-F]{6})'"

    def block(head):
        found = re.search(head + r"\s*\{(.*?)\n\s*\}", source, re.S)
        return dict(re.findall(pairs, found.group(1))) if found else {}
    return {**block(r'PAINTS[^=]*='), **block(r'const MYSTIC ='), **block(place + r':')}


def flow(points, step=0.5, closed=False):
    p = np.asarray(points, float)
    n = len(p)
    if n < 3:
        k = max(2, int(math.ceil(np.linalg.norm(p[-1] - p[0]) / step)) + 1)
        return p[0] + (p[-1] - p[0]) * np.linspace(0, 1, k)[:, None]
    e = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        t = np.linspace(0, 1, max(2, int(math.ceil(np.linalg.norm(c - b) / step)) + 1))[:-1, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack(out) if closed else np.vstack(out + [p[-1:]])


def measure(path):
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])


def boxed(corners):
    normal = np.abs(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])) + (0, 1e-9, 0)
    axis = normal.argmax(1)
    out = np.empty((len(corners), 3, 2))
    for k, (u, v) in enumerate(((2, 1), (0, 2), (0, 1))):
        own = axis == k
        out[own] = corners[own][:, :, (u, v)]
    return out


def creased(points, tris, angle):
    _, weld = np.unique(np.round(points * 1000).astype(int), axis=0, return_inverse=True)
    corner = weld.ravel()[tris].ravel()
    cross = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    size = np.linalg.norm(cross, axis=1) + 1e-14
    normal = cross / size[:, None]
    face = np.repeat(np.arange(len(tris)), 3)
    order = np.argsort(corner, kind='stable')
    ranked = corner[order]
    begin = np.nonzero(np.concatenate([[True], ranked[1:] != ranked[:-1]]))[0]
    count = np.diff(np.concatenate([begin, [len(ranked)]]))
    group = np.repeat(np.arange(len(begin)), count)
    reps = count[group]
    a = np.repeat(np.arange(len(ranked)), reps)
    b = begin[group[a]] + np.arange(len(a)) - np.repeat(np.cumsum(reps) - reps, reps)
    fa, fb = face[order[a]], face[order[b]]
    weight = np.where((normal[fa] * normal[fb]).sum(1) > math.cos(math.radians(angle)), size[fb], 0)
    out = np.stack([np.bincount(a, weight * normal[fb, k], len(ranked)) for k in range(3)], 1)
    result = np.empty_like(out)
    result[order] = unit(out)
    return result.reshape(-1, 3, 3)


def light(tone, power=1.0):
    return np.array(linear(tone)) * power


class Heap:
    def __init__(self, name):
        self.name, self.rows = name, []

    def put(self, piece, m, uv=None, angle=None, glow=None):
        if piece is None or not len(piece.tris):
            return piece
        points, tris = piece.points, piece.tris
        flat = boxed(points[tris]) if uv is None else np.asarray(uv, float)
        if flat.ndim == 2:
            flat = flat[tris]
        normals = piece.normals[tris] if angle is None else creased(points, tris, angle)
        shine = np.zeros((len(tris), 3, 3)) if glow is None else np.broadcast_to(np.asarray(glow, float), (len(points), 3))[tris]
        self.rows.append((points, tris, normals, flat, m, shine))
        return piece

    def triangles(self):
        return sum(len(r[1]) for r in self.rows)

    def build(self):
        if not self.rows:
            return None
        names = list(dict.fromkeys(r[4] for r in self.rows))
        first = np.cumsum([0] + [len(r[0]) for r in self.rows])
        co = np.concatenate([r[0] for r in self.rows])
        loops = np.concatenate([r[1] + f for r, f in zip(self.rows, first)]).ravel().astype('i4')
        normals = np.concatenate([r[2] for r in self.rows]).reshape(-1, 3)
        uv = np.concatenate([r[3] for r in self.rows]).reshape(-1, 2)
        shine = np.concatenate([r[5] for r in self.rows]).reshape(-1, 3)
        slots = np.concatenate([np.full(len(r[1]), names.index(r[4])) for r in self.rows]).astype('i4')
        many = len(slots)
        me = bpy.data.meshes.new(self.name)
        me.vertices.add(len(co))
        me.vertices.foreach_set('co', np.stack([co[:, 0], -co[:, 2], co[:, 1]], 1).astype('f4').ravel())
        me.loops.add(many * 3)
        me.loops.foreach_set('vertex_index', loops)
        me.polygons.add(many)
        me.polygons.foreach_set('loop_start', np.arange(0, many * 3, 3, dtype='i4'))
        me.polygons.foreach_set('loop_total', np.full(many, 3, 'i4'))
        me.polygons.foreach_set('material_index', slots)
        me.polygons.foreach_set('use_smooth', np.ones(many, bool))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype('f4').ravel())
        for name in names:
            me.materials.append(mat(name))
        me.update(calc_edges=True)
        me.normals_split_custom_set(np.stack([normals[:, 0], -normals[:, 2], normals[:, 1]], 1).tolist())
        if shine.any():
            layer = me.color_attributes.new(name=EMBER, type='FLOAT_COLOR', domain='CORNER')
            layer.data.foreach_set('color', np.c_[shine, np.ones(len(shine))].astype('f4').ravel())
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


class Clay(serra_clay.Clay):
    def slot(self, m):
        if m not in self.names:
            self.names.append(m)
        return self.names.index(m)

    def block(self, size, m='cliff', chamfer=0.06, jitter=0.03, center=(0, 0, 0), basis=None, bottom=True, scale=1.0, dark=0.0):
        if chamfer > 0:
            return super().block(size, m, chamfer, jitter, center, basis, bottom, scale, dark)
        half = np.asarray(size, float) / 2
        v = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * half
        if jitter:
            v = v + np.array([[self.rng.uniform(-jitter, jitter) for _ in range(3)] for _ in v])
        if basis is not None:
            v = v @ np.asarray(basis, float).T
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        self.raw(v + np.asarray(center, float), faces if bottom else faces[:2] + faces[3:], m, scale, dark=dark)


def loft(rows, m=None, heap=None, closed=True, span=4.0, caps=(False, False), glow=None, angle=None, shift=(0.0, 0.0), runs=None, core=None):
    rows = np.asarray(rows, float)
    n, k = rows.shape[:2]
    if closed:
        rows = np.concatenate([rows, rows[:, :1]], 1)
        k += 1
    across = np.linalg.norm(np.diff(rows, axis=1), axis=2).mean(0)
    u = np.concatenate([[0], np.cumsum(across)])
    if closed:
        u *= max(1, round(u[-1] / span)) * span / u[-1]
    v = measure(rows.mean(1)) if runs is None else np.asarray(runs, float)
    if runs is None and v[-1] < 0.2 * u[-1]:
        v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=2).mean(1))])
    points = rows.reshape(-1, 3)
    grid = np.arange(n * k).reshape(n, k)
    p, q, r, s = grid[:-1, :-1].ravel(), grid[:-1, 1:].ravel(), grid[1:, 1:].ravel(), grid[1:, :-1].ravel()
    d1, d2 = np.linalg.norm(points[p] - points[r], axis=1), np.linalg.norm(points[q] - points[s], axis=1)
    short = d1 <= d2
    tris = np.concatenate([np.stack([p, q, r], 1)[short], np.stack([p, r, s], 1)[short], np.stack([p, q, s], 1)[~short], np.stack([q, r, s], 1)[~short]])
    cross = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    tris, cross = tris[(cross ** 2).sum(1) > 1e-12], cross[(cross ** 2).sum(1) > 1e-12]
    mid = np.repeat(rows[:, :-1 if closed else None].mean(1), k, 0) if core is None else np.broadcast_to(np.asarray(core, float), points.shape)
    if (cross * (points[tris].mean(1) - mid[tris].mean(1))).sum() < 0:
        tris = tris[:, ::-1]
    uv = np.stack([np.tile(u + shift[0], n), np.repeat(v + shift[1], k)], 1)
    _, weld = np.unique(np.round(points * 1000).astype(int), axis=0, return_inverse=True)
    weld = weld.ravel()
    face = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    total = np.zeros((weld.max() + 1, 3))
    for c in range(3):
        np.add.at(total, weld[tris[:, c]], face)
    piece = Piece(points, tris, unit(total)[weld])
    if heap is not None:
        heap.put(piece, m, uv, angle, glow(points) if callable(glow) else glow)
        for end, cap in zip((0, n - 1), caps):
            if cap:
                ring = rows[end, :-1] if closed else rows[end]
                hub = ring.mean(0)
                fan = np.stack([np.arange(len(ring)), np.roll(np.arange(len(ring)), -1), np.full(len(ring), len(ring))], 1)
                lid = np.vstack([ring, hub])
                way = hub - rows[1 if end == 0 else n - 2].mean(0)
                c = np.cross(lid[fan[:, 1]] - lid[fan[:, 0]], lid[fan[:, 2]] - lid[fan[:, 0]])
                heap.put(Piece(lid, fan if (c @ way).sum() > 0 else fan[:, ::-1]), cap if isinstance(cap, str) else m)
    return piece, uv


class Trunk:
    def __init__(self, spine, radii, twist=0.0, power=2.0, lobes=(), step=0.45):
        self.path = flow(spine, step)
        self.s = measure(self.path)
        self.long = float(self.s[-1])
        self.radii = np.asarray(radii, float)
        self.twist, self.power, self.lobes = twist, power, lobes
        way = unit(np.gradient(self.path, axis=0))
        self.way = way
        self.side = unit(EAST - way * (way @ EAST)[:, None])
        self.front = np.cross(self.side, way)

    def _mix(self, table, s):
        return np.stack([np.interp(s, self.s, table[:, k]) for k in range(3)], -1)

    def centre(self, s):
        s = np.asarray(s, float)
        over = np.maximum(s - self.long, 0)[..., None]
        return self._mix(self.path, s) + self.way[-1] * over + self.way[0] * np.minimum(s, 0)[..., None]

    def spin(self, s):
        return self.twist * np.asarray(s, float) / self.long

    def radius(self, s):
        return np.interp(s, self.radii[:, 0], self.radii[:, 1])

    def reach(self, s, a):
        r = self.radius(s)
        c, w = np.cos(a), np.sin(a)
        if self.power != 2.0:
            r = r * (np.abs(c) ** self.power + np.abs(w) ** self.power) ** (-1 / self.power)
        for many, size, phase, climb in self.lobes:
            r = r * (1 + size * np.cos(many * a + phase + climb * np.asarray(s, float)))
        return r

    def surface(self, s, a, lift=0.0, turned=False):
        s, a = np.broadcast_arrays(np.asarray(s, float), np.asarray(a, float))
        own = a if turned else a - self.spin(s)
        real = own + self.spin(s)
        r = self.reach(s, own) + lift
        return self.centre(s) + self._mix(self.side, s) * (np.cos(real) * r)[..., None] + self._mix(self.front, s) * (np.sin(real) * r)[..., None]

    def spot(self, s, a, lift=0.0):
        p = self.surface(s, a, lift)
        up = unit(self.surface(s + 0.2, a) - self.surface(s - 0.2, a))
        way = self.surface(s, a + 0.05) - self.surface(s, a - 0.05)
        out = unit(np.cross(up, way) * (1 if np.cross(up, way) @ (p - self.centre(s)) > 0 else -1))
        side = np.cross(up, out)
        return p, out, up, side

    def basis(self, s, a, lift=0.0, upright=0.0):
        p, out, up, side = self.spot(s, a, lift)
        if upright:
            up = unit(up * (1 - upright) + UP * upright)
            side = unit(np.cross(up, out))
            out = np.cross(side, up)
        return p, np.stack([side, up, out], 1)

    def skin(self, heap, m, s0, s1, cols=24, step=0.7, span=4.0, lift=0.0, caps=(False, False), glow=None, angle=None, stops=None):
        s = np.linspace(s0, s1, max(2, int(math.ceil((s1 - s0) / step)) + 1)) if stops is None else np.asarray(stops, float)
        a = np.linspace(0, TAU, cols, endpoint=False)
        lifts = lift(s)[:, None] if callable(lift) else lift
        rows = self.surface(s[:, None], a[None], lifts, turned=True)
        shine = None
        if glow is not None:
            full = np.concatenate([rows, rows[:, :1]], 1).reshape(-1, 3)
            shine = glow(full) if callable(glow) else glow
        return loft(rows, m, heap, True, span, caps, shine, angle, runs=s)

    def belt(self, heap, m, s, size, cols=24, sides=6, lift=0.0, tall=None, a0=0.0, a1=TAU, climb=0.0):
        whole = a1 - a0 >= TAU - 1e-6 and not climb
        a = np.linspace(a0, a1, cols, endpoint=not whole)
        rise = s + climb * (a - a0) / TAU
        core = self.surface(rise, a, lift)
        out = unit(core - self.centre(rise))
        up = self._mix(self.way, rise)
        q = np.linspace(0, TAU, sides, endpoint=False) + math.pi / sides
        thin = np.full(cols, 1.0) if whole else np.minimum(1, np.minimum(np.arange(cols), np.arange(cols)[::-1]) / 1.5 + 0.35)
        rows = core[:, None] + (out[:, None] * np.cos(q)[None, :, None] * size + up[:, None] * np.sin(q)[None, :, None] * (tall or size)) * thin[:, None, None]
        if whole:
            rows = np.concatenate([rows, rows[:1]])
        return loft(rows, m, heap, True, 2.0, (not whole, not whole))


class Soft:
    def __init__(self, melt_=0.6):
        self.melt = melt_
        self.bones, self.pits, self.skins = [], [], []

    def dig(self, at, size, frame=None):
        self.pits.append((np.asarray(at, float), np.asarray(size, float), np.eye(3) if frame is None else frame))

    def pit(self, p, slack=0.09):
        out = np.full(len(p), SKY)
        for at, size, frame in self.pits:
            q = (p - at) @ frame / size
            out = np.minimum(out, (np.linalg.norm(q, axis=1) - 1) * size.min() - slack)
        return out

    def path(self, points, radii, step=0.9, run=0.0, knots=0.0, seed=0, blend=None):
        p = flow(points, step)
        s = measure(p)
        t = s / s[-1]
        r = np.interp(t, np.linspace(0, 1, len(radii)), radii)
        if knots:
            dice = np.random.default_rng(seed + 11)
            r = r * (1 + knots * np.interp(s, np.linspace(0, s[-1], max(3, int(s[-1] / 1.7))), dice.uniform(-1, 1, max(3, int(s[-1] / 1.7)))))
        for i in range(len(p) - 1):
            self.bones.append((p[i], p[i + 1], float(r[i]), float(r[i + 1]), self.melt if blend is None else blend, run + float(s[i]), run + float(s[i + 1])))
        return p, r

    def __call__(self, x, y, z):
        shape = np.shape(x)
        p = np.stack([np.ravel(x), np.ravel(y), np.ravel(z)], 1)
        out = np.full(len(p), SKY)
        low, high = p.min(0), p.max(0)
        for a, b, ra, rb, k, _, _ in self.bones:
            mid = (a + b) / 2
            far = np.linalg.norm(b - a) / 2 + max(ra, rb) + k + 1.3
            if (mid + far < low).any() or (mid - far > high).any():
                continue
            near = np.nonzero(((p - mid) ** 2).sum(1) < far * far)[0]
            if len(near):
                q = p[near]
                out[near] = melt(out[near], limb(q[:, 0], q[:, 1], q[:, 2], a, b, ra, rb), k)
        for skin in self.skins:
            out = melt(out, skin(p), self.melt)
        if self.pits:
            out = np.maximum(out, -self.pit(p, 0.0))
        return out.reshape(shape)

    def mesh(self, h=0.3, target=None, error=0.06, keep=None, bend=0.5):
        ends = np.array([np.r_[np.minimum(a - ra, b - rb), np.maximum(a + ra, b + rb)] for a, b, ra, rb, *_ in self.bones])
        piece = shell(self, ends[:, :3].min(0) - 2.5 * h, ends[:, 3:].max(0) + 2.5 * h, h, relax=1, keep=keep)
        return simplify(piece, target, error, bend=bend) if target else piece

    def grain(self, piece, wide=1.0):
        a, b = np.array([q[0] for q in self.bones]), np.array([q[1] for q in self.bones])
        ra, rb = np.array([q[2] for q in self.bones]), np.array([q[3] for q in self.bones])
        run = np.array([q[5] for q in self.bones])
        d = b - a
        long = np.linalg.norm(d, axis=1)
        way = d / long[:, None]
        ref = np.where(np.abs(way[:, 1:2]) > 0.92, [[1.0, 0, 0]], [[0, 1.0, 0]])
        side = unit(np.cross(way, ref))
        tall = np.cross(side, way)
        mid = piece.points[piece.tris].mean(1)
        own = np.empty(len(mid), int)
        for i in range(0, len(mid), 2000):
            q = mid[i:i + 2000, None] - a[None]
            t = np.clip((q * d[None]).sum(2) / (long ** 2)[None], 0, 1)
            own[i:i + 2000] = (np.linalg.norm(q - d[None] * t[..., None], axis=2) - (ra + (rb - ra) * t)).argmin(1)
        q = piece.points[piece.tris] - a[own][:, None]
        v = run[own][:, None] + (q * way[own][:, None]).sum(2)
        turn = np.arctan2((q * tall[own][:, None]).sum(2), (q * side[own][:, None]).sum(2))
        turn = turn[:, :1] + (turn - turn[:, :1] + math.pi) % TAU - math.pi
        size = np.maximum(0.4, np.round((ra + rb)[own] / 2 * TAU / 2.4) * 2.4 / TAU)
        return np.stack([turn * size[:, None] * wide, v], 2)


def mossy(heap, piece, soft, bark='bark', moss='hedge', edge=0.62, ragged=0.55, seed=0.0, glow=None):
    q = piece.points
    wave = np.sin(q[:, 0] * 1.7 + seed) * np.sin(q[:, 2] * 1.3 + seed * 2.1) + 0.6 * np.sin(q[:, 0] * 3.9 + q[:, 2] * 3.1 + seed)
    top, rest = divide(piece, edge + ragged * 0.35 * wave - piece.normals[:, 1])
    if len(top.tris):
        top.points = top.points + top.normals * 0.05
        heap.put(top, moss, glow=None if glow is None else glow(top.points))
    if len(rest.tris):
        heap.put(rest, bark, soft.grain(rest), glow=None if glow is None else glow(rest.points))
    return top, rest


class Arcane(Biome):
    ease = (0.16, 0.84, 0.85)

    def __init__(self, *args, **kw):
        super().__init__(*args, **kw)
        tones = palette(self.name)
        for name, spec in MATS.items():
            if name in tones and not spec.get('emissive'):
                principled(mat(name)).inputs['Base Color'].default_value = (*linear(tones[name]), 1)
                mat(name).diffuse_color = (*linear(tones[name]), 1)
        self.data['mown'], self.data['clear'] = [], []
        self.count = {}

    def ground_at(self, x, z):
        return self.terrain.height(np.asarray(x, float), np.asarray(z, float))

    def _light_scene(self, glow):
        for m in bpy.data.materials:
            for node in m.node_tree.nodes if m.use_nodes else ():
                if node.type == 'BSDF_PRINCIPLED':
                    node.inputs['Metallic'].default_value = 0
        super()._light_scene(glow)

    def shed(self, *things, shadow=True, detail=False, floor=False):
        for thing in things:
            if isinstance(thing, Heap):
                many, o = thing.triangles(), thing.build()
            else:
                many, o = thing.triangles(), thing.object() if thing.count else None
            if o is None:
                continue
            key = thing.name.split(':')[0]
            self.count[key] = self.count.get(key, 0) + many
            self.add(o, shadow=shadow, detail=detail, floor=floor, slice=0)

    def model(self, name, *things, **kw):
        objs = [t.build() if isinstance(t, Heap) else t.object() for t in things]
        self.count['proto ' + name] = sum(t.triangles() for t in things)
        return self.proto(name, [o for o in objs if o], slice=0, **kw)

    def _bake(self, o, kind, layer, samples):
        whole = 'grupo' in o.data.attributes
        if kind == 'AO':
            self.scene.world.light_settings.distance = 2.4 if whole else 1.2
            super()._bake(o, kind, layer, 32)
            self._retouch(o.data, layer, lambda c: self.ease[0] + self.ease[1] * np.clip(c, 0, 1) ** self.ease[2])
            return
        super()._bake(o, kind, layer, samples)
        ember = o.data.color_attributes.get(EMBER) if whole else None
        if ember:
            own = np.empty(len(ember.data) * 4, 'f4')
            ember.data.foreach_get('color', own)
            self._retouch(o.data, layer, lambda c: c + own.reshape(-1, 4)[:, :3])

    def _retouch(self, me, layer, change):
        attribute = me.color_attributes[layer]
        flat = np.empty(len(attribute.data) * 4, 'f4')
        attribute.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        flat[:, :3] = change(flat[:, :3])
        attribute.data.foreach_set('color', flat.ravel())
