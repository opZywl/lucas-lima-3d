import struct

from praia_clay import *

LAYOUT = json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))
PALMS = ('palm_a', 'palm_b', 'palm_c')
PIER_X = 71.25
BRIDGE_X = 113.0
SEA = 0.0


def fractal(x, z, scale=10.0, seed=0.0, octaves=3):
    return noise.fractal(Vector((x / scale + seed * 7.13, z / scale - seed * 3.71, seed * 1.7)), 1.0, 2.0, octaves)


def wild():
    folder = os.path.join(ROOT, 'public', 'assets', 'terrain')
    info = json.load(open(os.path.join(folder, 'plants.json')))
    data = np.fromfile(os.path.join(folder, 'plants.bin'), dtype=np.dtype([('x', '<u2'), ('z', '<u2'), ('r', 'u1', 4)]))
    out, at = {}, 0
    for name, count in info['species']:
        rows = data[at:at + count]
        at += count
        x, z = (rows['x'] / 65535 - 0.5) * info['size'], (rows['z'] / 65535 - 0.5) * info['size']
        keep = (x > -190) & (x < 220) & (z > 240) & (z < 390)
        out[name] = np.stack([x[keep], z[keep], rows['r'][keep, 1] / 128], 1)
    return out


class Beach(Biome):
    def __init__(self):
        super().__init__('praia', (20, 320), half=192, chunk=64, lit=False, seed=11)
        self.wild = wild()
        self.trees = np.concatenate([self.wild[n] for n in PALMS])
        self.clays = []
        west, east = (np.array(LAYOUT['roads'][n]['points'], float) for n in ('ring_sw', 'beach'))
        points = np.concatenate([west[west[:, 0] > -160], east[1:]])
        self.road = Line(points[:, (0, 2)])
        image = bpy.data.images.load(os.path.join(ROOT, 'public', 'assets', 'terrain', 'soil_b.webp'))
        image.colorspace_settings.name = 'Non-Color'
        w, h = image.size
        flat = np.empty(w * h * 4, 'f4')
        image.pixels.foreach_get(flat)
        self.damp = flat.reshape(h, w, 4)[::-1][2 * w:, :, 0]

    def wet(self, x, z):
        h, w = self.damp.shape
        return float(self.damp[min(h - 1, max(0, int(z / LAYOUT['size'] * h + h / 2))), min(w - 1, max(0, int(x / LAYOUT['size'] * w + w / 2)))])

    def collider(self, shape, at, half=None, radius=None, height=None, yaw=0.0, pitch=0.0, roll=0.0, surface='stone'):
        super().collider(shape, at, half, radius, height, yaw, pitch, roll, surface)
        self.data['colliders'][-1]['quat'] = [round(float(v), 5) for v in quaternion(rotation(yaw, pitch, roll))]

    def near(self, x, z, r):
        d = np.hypot(self.trees[:, 0] - x, self.trees[:, 1] - z)
        return [(round(float(t[0]), 1), round(float(t[1]), 1), round(float(q), 1)) for t, q in zip(self.trees, d) if q < r]

    def free(self, name, x, z, r):
        hits = self.near(x, z, r)
        if hits:
            log(f'ARVORE em {name}: {hits}')
        return not hits

    def lowest(self, x, z, r, n=8):
        return min(self.ground(x + math.cos(TAU * i / n) * r, z + math.sin(TAU * i / n) * r) for i in range(n))

    def highest(self, x, z, r, n=8):
        return max(self.ground(x + math.cos(TAU * i / n) * r, z + math.sin(TAU * i / n) * r) for i in range(n))

    def clay(self, name, seed=0, **options):
        c = Clay(name, seed)
        self.clays.append((c, options))
        return c

    def flush(self):
        total = 0
        for c, options in self.clays:
            if not c.count:
                continue
            total += c.triangles()
            log(f'{c.name}: {c.triangles()} tri, {len(c.names)} materiais')
            self.add(c.object(), slice=0, **options)
        self.clays = []
        return total

    def model(self, name, make, solids=(), shadow=True, reach=None, seed=0):
        c = Clay(name, seed)
        make(c)
        log(f'modelo {name}: {c.triangles()} tri, {len(c.names)} materiais')
        self.proto(name, c.object(), solids, shadow, reach, slice=0)

    def _bake(self, o, kind, layer, samples):
        super()._bake(o, kind, layer, samples)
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
        flat[:, :3] = np.maximum(flat[:, :3], np.clip(-shade, 0, 1)[:, None])
        attr.data.foreach_set('color', flat.ravel())


class Line:
    def __init__(self, points):
        p = np.array(points, float)
        self.p = p
        self.s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1])))])
        self.length = float(self.s[-1])
        self.tx, self.tz = np.gradient(p[:, 0], self.s), np.gradient(p[:, 1], self.s)

    def flat(self, s, u=0.0):
        x, z = float(np.interp(s, self.s, self.p[:, 0])), float(np.interp(s, self.s, self.p[:, 1]))
        tx, tz = self.dir(s)
        return x - tz * u, z + tx * u

    def dir(self, s):
        tx, tz = float(np.interp(s, self.s, self.tx)), float(np.interp(s, self.s, self.tz))
        k = math.hypot(tx, tz)
        return tx / k, tz / k

    def yaw(self, s):
        tx, tz = self.dir(s)
        return heading(tx, tz)

    def at_x(self, x):
        return float(np.interp(x, self.p[:, 0], self.s))


def facing(dx, dz):
    return heading(dx, dz)


def spread(yaw):
    f = np.array([-math.sin(yaw), 0, -math.cos(yaw)])
    return np.array([math.cos(yaw), 0, -math.sin(yaw)]), f
