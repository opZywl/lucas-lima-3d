import biome
import natal_plan as plan
from biome import *

CALM = {'snow_fresh': (2.8696, -1.4399), 'snow_packed': (1.7126, -0.7385)}
HIGH = 2.4
LEAN = (-0.416, 0.62, -0.666)
AWAY = np.array((-0.53, -0.848))
OPEN = ('snow_fresh', 'snow_packed', 'ice', 'cobble', 'hedge')
DRY = ('braseiro',)
COVER, HALL_COVER = 6.0, 15.0
FEW = 300
CASTERS = ('planks_dark', 'snow_fresh', 'planks_brown', 'planks_red', 'planks_blue', 'planks_green', 'planks_yellow', 'planks_white', 'log_wall')


def directions(n=14):
    k = np.arange(n) + 0.5
    phi, z = k * 2.39996, 1 - k / n * 0.94
    r = np.sqrt(1 - z * z)
    return np.stack([np.cos(phi) * r, np.sin(phi) * r, z], 1)


class TightSoup(biome.Soup):
    def __init__(self, me, matrix=None):
        super().__init__(me, matrix)
        tris = len(me.loop_triangles)
        self.keep = np.ones(tris, bool)
        mark = me.attributes.get('oculto')
        poly = np.empty(tris, 'i4')
        me.loop_triangles.foreach_get('polygon_index', poly)
        if mark:
            hidden = np.zeros(len(me.polygons), 'i4')
            mark.data.foreach_get('value', hidden)
            self.keep = hidden[poly] == 0
        base = 36.0 if me.attributes.get('grupo') else 0.0
        roof = me.attributes.get('abrigo')
        if roof:
            under = np.zeros(len(me.polygons), 'i4')
            roof.data.foreach_get('value', under)
            self._shelter(np.repeat(under[poly] == 1, 3))
        corner = np.repeat(self.material, 3)
        low = np.repeat(self.position[:, 1].reshape(-1, 3).min(1), 3)
        for index, name in enumerate(self.names):
            mine = corner == index
            if name in CALM:
                self.uv[mine] = np.round(self.position[mine][:, [0, 2]] * 16) / 16
                self.uv[mine & (low > base + (HIGH if base else 0.7))] = CALM[name]
            elif name == 'cobble' and base:
                self.normal[mine] = LEAN
            elif 'emissive' in MATS.get(name, {}):
                self.uv[mine] = 0
                self.normal[mine] = (0, 1, 0)

    def _shelter(self, dry):
        rows = np.nonzero(dry & (self.normal[:, 1] > 0.3))[0]
        if not len(rows):
            return
        side = self.normal[rows][:, [0, 2]]
        long = np.linalg.norm(side, axis=1)
        side = np.where(long[:, None] > 0.35, side / np.maximum(long, 1e-6)[:, None], AWAY)
        self.normal[rows] = np.stack([side[:, 0] * 0.954, np.full(len(rows), 0.3), side[:, 1] * 0.954], 1)

    def paint(self, me, layer_light, layer_ao):
        super().paint(me, layer_light, layer_ao)
        corner = np.repeat(self.material, 3)
        for index, name in enumerate(self.names):
            if 'emissive' in MATS.get(name, {}):
                self.color[corner == index] = (0, 0, 0, 1)
        self.color[:, :3] = np.round(self.color[:, :3] * 80) / 80
        self.color[:, 3] = np.round(self.color[:, 3] * 40) / 40


class TightGlb(biome.Glb):
    few = None

    def add(self, name, soup, pick, material=None, color=True, extras=None, at=None):
        pick = pick & soup.keep
        if name.startswith('static/'):
            if pick.sum() < FEW:
                self.few = self.few if self.few is not None else {}
                key = (material, name.rsplit('/', 1)[1])
                held = self.few.get(key)
                self.few[key] = (soup, pick if held is None else held[1] | pick, extras, name if held is None else f'static/r_r/{material}/{key[1]}')
                return None
        else:
            self.flush()
            if extras and material not in CASTERS:
                extras = {**extras, 'shadow': False}
        return super().add(name, soup, pick, material, color, extras, at)

    def flush(self):
        few, self.few = self.few or {}, None
        for (material, _), (soup, pick, extras, name) in few.items():
            super().add(name, soup, pick, material, True, extras)

    def save(self, path):
        self.flush()
        return super().save(path)


biome.Soup, biome.Glb = TightSoup, TightGlb


class Bakery(Biome):
    patch_ = None
    open_ = ()

    def _raise_floor(self, floor, merged):
        n = len(floor.data.vertices)
        low, high = np.empty(n * 3, 'f4'), np.empty(n * 3, 'f4')
        floor.data.vertices.foreach_get('co', low)
        super()._raise_floor(floor, merged)
        floor.data.vertices.foreach_get('co', high)
        self.patch_ = (floor, low, high)

    def _sink(self, down):
        if self.patch_:
            floor, low, high = self.patch_
            floor.data.vertices.foreach_set('co', low if down else high)
            floor.data.update()

    def _bake(self, o, kind, layer, samples):
        whole = 'grupo' in o.data.attributes
        if kind == 'AO':
            self.scene.world.light_settings.distance = 1.9 if whole else 1.2
            if whole:
                self._sink(True)
            super()._bake(o, kind, layer, 32)
            self._ease(o, layer, whole)
            if whole:
                self._sink(False)
        else:
            super()._bake(o, kind, layer, samples)
            if whole:
                self._spread(o, layer)

    def _loops(self, me):
        n = len(me.polygons)
        start, size = np.empty(n, 'i4'), np.empty(n, 'i4')
        me.polygons.foreach_get('loop_start', start)
        me.polygons.foreach_get('loop_total', size)
        vi = np.empty(len(me.loops), 'i4')
        me.loops.foreach_get('vertex_index', vi)
        co = np.empty(len(me.vertices) * 3, 'f4')
        me.vertices.foreach_get('co', co)
        return start, size, vi, co.reshape(-1, 3)

    def _fill(self, values, bad, start, size):
        good = ~bad
        many = np.add.reduceat(good.astype('f4'), start)
        total = np.stack([np.add.reduceat(values[:, k] * good, start) for k in range(values.shape[1])], 1)
        mean = total / np.maximum(many, 1)[:, None]
        owner = np.repeat(np.arange(len(start)), size)
        use = bad & (many[owner] > 0)
        values[use] = mean[owner][use]
        return values

    def _ease(self, o, layer, whole):
        me = o.data
        start, size, vi, co = self._loops(me)
        attr = me.color_attributes[layer]
        flat = np.empty(len(attr.data) * 4, 'f4')
        attr.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        ao = flat[:, :3].mean(1)
        bad = ao < 0.03
        self.bad_ = bad.copy() if whole else None
        hidden = self._hidden(me, ao, start, size, vi, co, whole)
        self._roofs(o, start, size, vi, co, whole)
        ao = self._fill(ao[:, None], bad, start, size)[:, 0]
        ao = 0.2 + 0.8 * np.clip(ao, 0, 1) ** 0.8
        if whole:
            flags = np.empty(len(me.polygons), 'i4')
            me.attributes['grupo'].data.foreach_get('value', flags)
            slots = np.empty(len(me.polygons), 'i4')
            me.polygons.foreach_get('material_index', slots)
            names = [m.name.split('.')[0] for m in me.materials]
            far = np.hypot(co[vi[start], 0], -co[vi[start], 1] + 330) > 9
            casts = np.isin(slots, [i for i, n in enumerate(names) if n in CASTERS]) | (np.isin(slots, [i for i, n in enumerate(names) if n == 'hedge']) & ~far)
            flags = np.where(casts, flags, flags & ~1)
            me.attributes['grupo'].data.foreach_set('value', flags.astype('i4'))
            ground = np.nonzero(flags & 4)[0]
            if len(ground):
                tree = BVHTree.FromPolygons([Vector(p) for p in co], [tuple(int(q) for q in vi[start[f]:start[f] + size[f]]) for f in ground])
                covered = {}
                for f in ground:
                    for q in range(start[f], start[f] + size[f]):
                        v = int(vi[q])
                        if v not in covered:
                            covered[v] = tree.ray_cast(Vector(co[v]) + Vector((0, 0, 0.003)), Vector((0, 0, 1)), 0.3)[0] is not None
                        ao[q] = 0.94 if covered[v] else max(ao[q], 0.45)
        flat[:, :3] = ao[:, None]
        attr.data.foreach_set('color', flat.ravel())
        mark = me.attributes.get('oculto') or me.attributes.new('oculto', 'INT', 'FACE')
        mark.data.foreach_set('value', hidden.astype('i4'))

    def _roofs(self, o, start, size, vi, co, whole):
        me = o.data
        under = np.zeros(len(start), 'i4')
        names = [m.name.split('.')[0] for m in me.materials]
        if whole:
            normal, middle = np.empty(len(start) * 3, 'f4'), np.empty(len(start) * 3, 'f4')
            me.polygons.foreach_get('normal', normal)
            me.polygons.foreach_get('center', middle)
            slots = np.empty(len(start), 'i4')
            me.polygons.foreach_get('material_index', slots)
            open_ = np.isin(slots, [i for i, n in enumerate(names) if n in OPEN or 'emissive' in MATS.get(n, {})])
            middle = middle.reshape(-1, 3)
            fires = np.array([p['at'] for p in self.data['points'] if p['name'] == 'fire'] or [(0, -99, 0)], 'f4')
            tree = BVHTree.FromPolygons([Vector(p) for p in co], [tuple(int(q) for q in vi[a:a + n]) for a, n in zip(start, size)])
            hx, hz = plan.HALL['at']
            cy, sy = math.cos(plan.HALL['yaw']), math.sin(plan.HALL['yaw'])
            for f in np.nonzero((normal.reshape(-1, 3)[:, 2] > 0.3) & ~open_)[0]:
                x, y, z = middle[f, 0], middle[f, 2], -middle[f, 1]
                if (np.hypot(fires[:, 0] - x, fires[:, 2] - z) + np.abs(fires[:, 1] - y) * 0.6).min() < 1.1:
                    under[f] = 1
                    continue
                a, b = (x - hx) * cy - (z - hz) * sy, (x - hx) * sy + (z - hz) * cy
                reach = HALL_COVER if abs(a) < 6.7 and -26.4 < b < 0.9 else COVER
                miss = 0
                for dx, dy in ((0, 0), (0.27, 0.1), (-0.1, 0.27), (-0.27, -0.1), (0.1, -0.27)):
                    if tree.ray_cast(Vector((middle[f, 0] + dx, middle[f, 1] + dy, middle[f, 2] + 0.03)), Vector((0, 0, 1)), reach)[0] is None:
                        miss += 1
                        if miss > 1:
                            break
                under[f] = miss < 2
            log(f'{int(under.sum())} faces abrigadas da neve')
        elif o.name.split('.')[0] in DRY:
            under[:] = 1
        mark = me.attributes.get('abrigo') or me.attributes.new('abrigo', 'INT', 'FACE')
        mark.data.foreach_set('value', under)

    def _hidden(self, me, ao, start, size, vi, co, whole):
        darkest = np.maximum.reduceat(ao, start)
        maybe = np.nonzero(darkest < 0.02)[0]
        out = np.zeros(len(start), bool)
        if not len(maybe):
            return out
        polys = [tuple(int(q) for q in vi[a:a + n]) for a, n in zip(start, size)]
        solid = [Vector(p) for p in co]
        if whole and self.patch_:
            floor = self.patch_[0]
            first = len(solid)
            solid += [v.co.copy() for v in floor.data.vertices]
            polys += [tuple(first + int(q) for q in p.vertices) for p in floor.data.polygons]
        tree = BVHTree.FromPolygons(solid, polys)
        ways = directions()
        for f in maybe:
            p = me.polygons[int(f)]
            n = np.array(p.normal)
            s = np.cross(n, (0, 0, 1) if abs(n[2]) < 0.9 else (1, 0, 0))
            s /= np.linalg.norm(s) or 1
            t = np.cross(n, s)
            at = p.center + p.normal * 0.004
            for w in ways:
                if tree.ray_cast(at, Vector(s * w[0] + t * w[1] + n * w[2]), 0.8)[0] is None:
                    break
            else:
                out[f] = True
        log(f'{me.name}: {int(out.sum())} de {len(out)} faces escondidas')
        return out

    def _spread(self, o, layer):
        me = o.data
        start, size, _, _ = self._loops(me)
        attr = me.color_attributes[layer]
        flat = np.empty(len(attr.data) * 4, 'f4')
        attr.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        light = flat[:, :3].copy()
        flat[:, :3] = self._fill(light, self.bad_ & (light.mean(1) < 0.02), start, size)
        attr.data.foreach_set('color', flat.ravel())
