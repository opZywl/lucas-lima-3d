import re
import kit
from serra_build import *
from serra_cull import survey
import serra_slim

LAYOUT = json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))
PORTFOLIO = json.load(open(os.path.join(ROOT, 'public', 'assets', 'data', 'portfolio.json'), encoding='utf8'))
VILLAGE = (-318.0, 0.0)
FLOOR = 24.0
SUMMIT = (-456.0, -108.0)
CAMP = (-300.0, 66.0)
FALLS = (-306.0, -182.0)
ZONES = (('vila', -318.0, 0.0), ('camp', -300.0, 72.0), ('queda', -300.0, -190.0), ('topo', -462.0, -108.0), ('subida', -346.0, -86.0), ('encosta', -396.0, -108.0), ('lama', -282.0, -116.0), ('leste', -262.0, -50.0))
GLOW = ('bulb_warm', 'bulb_red', 'bulb_green', 'bulb_blue', 'led_white', 'glass_dark', 'ice', 'turf', 'thatch')
SMALL = 90
CASTS = 0.03
STAMP = 14000


def palette():
    text = open(os.path.join(ROOT, 'src', 'core', 'palette.ts'), encoding='utf8').read()
    tones = dict(re.findall(r"(\w+): \['(#[0-9a-f]{6})', [\d.]+\]", text))
    own = re.search(r"\n  serra: \{\n(.*?)\n  \}", text, re.S)
    tones.update(re.findall(r"(\w+): '(#[0-9a-f]{6})'", own.group(1)) if own else ())
    tones.update({'turf': '#7fb83a', 'glass_dark': '#3a3560', 'ice': '#8fd8e8'})
    return {k: np.array([int(v[i:i + 2], 16) / 255 for i in (1, 3, 5)]) for k, v in tones.items()}


TONES = palette()


def nearest(name, others):
    mine = TONES.get(name)
    rows = [(float(np.linalg.norm(mine - TONES[o])), o) for o in others if o != name and o in TONES and o not in GLOW] if mine is not None else []
    return min(rows) if rows else (9.0, name)


def compact(c, keep, limit):
    sizes, slots = np.array(c.sizes) - 2, np.array(c.mat)
    if keep is not None:
        sizes, slots = sizes[keep], slots[keep]
    count = {c.names[i]: int(sizes[slots == i].sum()) for i in np.unique(slots)}
    while len(count) > limit:
        spare = [n for n in count if n not in GLOW]
        if len(spare) < 2:
            break
        small = min(spare, key=count.get)
        gap, target = nearest(small, spare)
        if gap > 8:
            break
        count[target] += count.pop(small)
        a, z = c.names.index(small), c.names.index(target)
        c.mat = [z if m == a else m for m in c.mat]


def small_image(path, color, limit=512):
    name = os.path.basename(os.path.dirname(path)) + '/' + os.path.basename(path)
    img = bpy.data.images.get(name)
    if img:
        return img
    img = bpy.data.images.load(path)
    img.name = name
    if max(img.size) > limit:
        img.scale(limit, limit)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return img


kit._image = small_image


def face(x, z, tx, tz):
    return heading(tx - x, tz - z)


def front(yaw, d=1.0):
    return -math.sin(yaw) * d, -math.cos(yaw) * d


def side(yaw, d=1.0):
    return math.cos(yaw) * d, -math.sin(yaw) * d


def around(angle, radius, center=VILLAGE):
    a = math.radians(angle)
    return center[0] + math.cos(a) * radius, center[1] + math.sin(a) * radius


def turned(yaw, x, y, z):
    c, s = math.cos(yaw), math.sin(yaw)
    return x * c + z * s, y, -x * s + z * c


class Track:
    def __init__(self, points, width, terrain, lift=0.0):
        p = np.array(points, float)
        if p.shape[1] == 3:
            p = p[:, [0, 2]]
        self.p, self.width, self.terrain = p, width, terrain
        self.s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        self.length = float(self.s[-1])
        self.tx, self.tz = np.gradient(p[:, 0], self.s), np.gradient(p[:, 1], self.s)

    def xz(self, s, u=0.0):
        x, z = float(np.interp(s, self.s, self.p[:, 0])), float(np.interp(s, self.s, self.p[:, 1]))
        tx, tz = self.dir(s)
        return x - tz * u, z + tx * u

    def dir(self, s):
        tx, tz = float(np.interp(s, self.s, self.tx)), float(np.interp(s, self.s, self.tz))
        k = math.hypot(tx, tz) + 1e-9
        return tx / k, tz / k

    def yaw(self, s):
        return heading(*self.dir(s))

    def at(self, s, u=0.0, lift=0.0):
        x, z = self.xz(s, u)
        return np.array([x, self.terrain.height(x, z) + lift, z])

    def locate(self, x, z):
        fine = np.linspace(0, self.length, int(self.length * 4) + 1)
        px, pz = np.interp(fine, self.s, self.p[:, 0]), np.interp(fine, self.s, self.p[:, 1])
        d = np.hypot(px - x, pz - z)
        i = int(np.argmin(d))
        return float(fine[i]), float(d[i])


class Serra(Biome):
    lean = False

    def __init__(self, lean=False):
        super().__init__('serra', (-350, -40), half=236, chunk=4000, lit=False, seed=11)
        self.data['clear'], self.data['bare'] = [], []
        self.lean = lean
        self.trail = Track(LAYOUT['roads']['summit']['points'], 5.0, self.terrain)
        self.count = {}
        self.pending, self.sources = [], {}

    def add(self, objs, *args, **kw):
        kw.setdefault('slice', 0)
        return super().add(objs, *args, **kw)

    def proto(self, name, objs, *args, limit=3, **kw):
        kw.setdefault('slice', 0)
        if isinstance(objs, Clay):
            keep = survey([objs])[0][0] if self.lean else None
            compact(objs, keep, limit)
            self.sources[name] = objs
            objs = objs.object(keep)
        return super().proto(name, objs, *args, **kw)

    def clay(self, c, **kw):
        if not c.sizes:
            return None
        key = c.name.split(':')[0]
        self.count[key] = self.count.get(key, 0) + c.triangles()
        self.pending.append(c)
        return None

    def stamps(self):
        busy = {p for m in self.data['movers'] for p in m['protos']} | {item['proto'] for item in self.data['loose']}
        c = Clay('miudezas', 5)
        gone = []
        for name, rows in list(self.data['instances'].items()):
            if name in busy or name not in self.sources:
                continue
            source = self.sources[name]
            if rows and source.triangles() * len(rows) > STAMP:
                continue
            for x, y, z, yaw, scale, tint in rows:
                c.stamp(source, (x, y, z), yaw, scale, dark=max(0.0, 1 - tint) * 0.5)
            gone.append(name)
        for name in gone:
            bpy.data.objects.remove(self.protos.pop(name)['object'])
            del self.data['instances'][name]
        if c.sizes:
            self.pending.append(c)
        log(f'{len(gone)} modelos viraram pecas fixas, {c.triangles()} triangulos; seguem {", ".join(self.protos)}')

    def flush(self, lean=False):
        self.stamps()
        clays = self.pending
        rows = survey(clays, lambda x, z: self.terrain.height(x, z) - 0.12) if lean and clays else [(None, None)] * len(clays)
        dropped, wrong, parts = 0, {}, []
        spots = np.array([(x, z) for _, x, z in ZONES])
        table = {}
        for c, (keep, flipped) in zip(clays, rows):
            sizes, slots = np.array(c.sizes), np.array(c.mat)
            starts = np.concatenate([[0], np.cumsum(sizes)[:-1]])
            co = np.concatenate(c.co)[np.array(c.loops)]
            keep = np.ones(len(sizes), bool) if keep is None else keep
            dropped += int((sizes[~keep] - 2).sum())
            if flipped is not None:
                for i in np.unique(slots[flipped]):
                    wrong[f'{c.name}/{c.names[i]}'] = int(((slots == i) & flipped).sum())
            mid = np.add.reduceat(co, starts, axis=0) / sizes[:, None]
            zone = np.argmin((mid[:, None, 0] - spots[None, :, 0]) ** 2 + (mid[:, None, 2] - spots[None, :, 1]) ** 2, axis=1)
            span = np.linalg.norm(np.cross(co[starts + 1] - co[starts], co[starts + 2] - co[starts]), axis=1) * (sizes - 2) / 2
            parts.append((c, keep, zone, slots))
            for i in np.unique(slots):
                for k in np.unique(zone[keep & (slots == i)]):
                    pick = keep & (slots == i) & (zone == k)
                    cell = table.setdefault((int(k), c.names[i]), [0, 0.0])
                    cell[0] += int((sizes[pick] - 2).sum())
                    cell[1] += float(span[pick].sum())
        swap, cast = {}, {}
        for k, (title, *_) in enumerate(ZONES):
            mine = {n: v for (z, n), v in table.items() if z == k}
            for name in sorted(mine, key=lambda n: mine[n][0]):
                if name in GLOW or mine[name][0] >= SMALL:
                    continue
                gap, target = nearest(name, [n for n in mine if mine[n][0] >= SMALL])
                if gap < 0.42:
                    swap[(k, name)] = target
                    mine[target] = [a + e for a, e in zip(mine[target], mine[name])]
                    mine[name] = [0, 0.0]
            total = sum(v[1] for v in mine.values()) + 1e-6
            for name, v in mine.items():
                cast[(k, name)] = not name.startswith(('bulb', 'led', 'glass', 'paint', 'dirt', 'mud', 'ice', 'hedge')) and v[1] / total > CASTS
            used = {n: v for n, v in mine.items() if v[0]}
            log(f'zona {title}: {sum(v[0] for v in used.values())} triangulos, {len(used)} materiais, sombra de {sum(cast[(k, n)] for n in used)}: ' + ', '.join(f'{n} {v[0]}' for n, v in sorted(used.items(), key=lambda q: -q[1][0])))
        for c, keep, zone, slots in parts:
            for k in np.unique(zone[keep]):
                now = np.array([c.slot(swap.get((int(k), n), n)) for n in list(c.names)])[slots]
                c.mat = now.tolist()
                shade = np.array([cast.get((int(k), n), False) for n in c.names])[now]
                for on in (True, False):
                    pick = keep & (zone == k) & (shade == on)
                    if pick.any():
                        self.add(c.object(pick), shadow=on)
                        o, flag = self.statics[-1]
                        self.statics[-1] = (o, flag + 8 * int(k))
            c.mat = slots.tolist()
        self.pending = []
        if lean:
            log(f'{dropped} triangulos escondidos fora')
            log('viradas: ' + ', '.join(f'{k} {v}' for k, v in sorted(wrong.items(), key=lambda i: -i[1])[:40]))

    def clearing(self, x, z, radius):
        self.data['clear'].append(rounded((x, z, radius), 2))

    def bare(self, x, z, radius):
        self.data['bare'].append(rounded((x, z, radius), 1))

    def lane(self, points, width):
        p = np.asarray(points, float)
        run = np.concatenate([[0], np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, -1])))])
        for s in np.linspace(0, run[-1], max(2, int(run[-1] / (width * 0.55)) + 1)):
            self.bare(float(np.interp(s, run, p[:, 0])), float(np.interp(s, run, p[:, -1])), width / 2)

    def drop(self, x, z):
        return self.terrain.height(x, z)

    def wall(self, at, yaw, x, y, z, half, pitch=0.0, roll=0.0, surface='wood', turn=0.0):
        dx, dy, dz = turned(yaw, x, y, z)
        self.collider('box', (at[0] + dx, at[1] + dy, at[2] + dz), half=half, yaw=yaw + turn, pitch=pitch, roll=roll, surface=surface)

    def prism(self, left, right, depth, surface='wood', slender=False):
        a, e = np.asarray(left, float), np.asarray(right, float)
        n = len(a)
        down = np.array([0, depth, 0])
        points = np.concatenate([a, e, a - down, e - down])
        l, r, m, q = 0, n, 2 * n, 3 * n
        quads = []
        for i in range(n - 1):
            j = i + 1
            quads += [(l + i, r + i, r + j, l + j), (m + i, m + j, q + j, q + i), (r + i, q + i, q + j, r + j), (l + i, l + j, m + j, m + i)]
        k = n - 1
        quads += [(l, m, q, r), (l + k, r + k, q + k, m + k)]
        index = [v for a_, b_, c_, d_ in quads for v in (a_, b_, c_, a_, c_, d_)]
        item = {'shape': 'mesh', 'points': np.round(points, 3).ravel().tolist(), 'indices': index, 'surface': surface}
        if slender:
            item['slender'] = True
        self.data['colliders'].append(item)

    def barrier(self, line, height, thick=0.14, surface='wood', slender=True, depth=None):
        p = np.asarray(line, float)
        d = np.gradient(p, axis=0)
        d[:, 1] = 0
        d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        r = np.stack([-d[:, 2], np.zeros(len(p)), d[:, 0]], 1) * thick
        top = p + (0, height, 0)
        self.prism(top - r, top + r, depth or height + 0.3, surface, slender)

    def _bake(self, o, kind, layer, samples):
        super()._bake(o, kind, layer, max(samples, 96) if kind == 'AO' else samples)
        me = o.data
        dark = me.attributes.get('escuro')
        if kind != 'AO' or not dark:
            return
        attr = me.color_attributes[layer]
        flat = np.empty(len(attr.data) * 4, 'f4')
        attr.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        shade = np.zeros(len(dark.data), 'f4')
        dark.data.foreach_get('value', shade)
        flat[:, :3] *= (1 - np.clip(shade, 0, 0.95))[:, None]
        attr.data.foreach_set('color', flat.ravel())

    def _stand_ins(self, loose=False):
        made = super()._stand_ins(loose)
        if loose:
            for item in self.data['movers']:
                start = item.get('at') or (item['points'][0] if item.get('points') else None)
                if start is None:
                    continue
                for name in item['protos']:
                    made.append(copy(self.protos[name]['object'], start, item.get('yaw', 0), item.get('scale', 1), coll=collection('substitutos')))
        return made
