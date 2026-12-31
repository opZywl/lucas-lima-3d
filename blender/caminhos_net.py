from caminhos_clay import *

LAYOUT = json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))
HUB = (0.0, 0.0, 116.0)
NATAL = (0.0, -330.0, 66.0)
SERRA = (-318.0, 0.0, 54.0)
SNOW_LINE = -190.0


def fractal(x, z, scale=10.0, seed=0.0, octaves=3):
    return noise.fractal(Vector((x / scale + seed * 7.13, z / scale - seed * 3.71, seed * 1.7)), 1.0, 2.0, octaves)


def region(x, z):
    best, name = 1e9, 'lucas'
    anchors = {'lucas': (0, 0, 150), 'natal': (0, -330, 150), 'praia': (20, 310, 120), 'serra': (-318, 0, 140)}
    for key, (ax, az, r) in anchors.items():
        d = math.hypot(x - ax, z - az) / r
        if d < best:
            best, name = d, key
    return name


SHORE = 4.0


class Road:
    def __init__(self, name, points, widths, surface, terrain, spans=(), tunnels=()):
        p, w = np.array(points, float), np.array(widths, float)
        keep = np.concatenate([[True], np.hypot(np.diff(p[:, 0]), np.diff(p[:, 2])) > 0.05])
        p, w = p[keep], w[keep]
        self.name, self.surface, self.terrain = name, surface, terrain
        self.p, self.w = p, w
        self.s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 2])))])
        self.length = float(self.s[-1])
        self.tx, self.tz = np.gradient(p[:, 0], self.s), np.gradient(p[:, 2], self.s)
        self.spans = [self.stretch(q) for q in spans]
        self.tunnels = [self.stretch(q) for q in tunnels]

    def stretch(self, points):
        ends = [self.locate(points[k][0], points[k][2])[0] for k in (0, -1)]
        return min(ends), max(ends)

    def xz(self, s):
        return float(np.interp(s, self.s, self.p[:, 0])), float(np.interp(s, self.s, self.p[:, 2]))

    def dir(self, s):
        tx, tz = float(np.interp(s, self.s, self.tx)), float(np.interp(s, self.s, self.tz))
        k = math.hypot(tx, tz)
        return tx / k, tz / k

    def yaw(self, s):
        return heading(*self.dir(s))

    def half(self, s):
        return float(np.interp(s, self.s, self.w)) / 2

    def flat(self, s, u=0.0):
        x, z = self.xz(s)
        tx, tz = self.dir(s)
        return x - tz * u, z + tx * u

    def deck(self, s):
        return float(np.interp(s, self.s, self.p[:, 1]))

    def bridge(self, s, margin=0.0):
        return any(a - margin <= s <= b + margin for a, b in self.spans)

    def y(self, s, u=0.0):
        if self.bridge(s):
            return self.deck(s)
        ground = self.terrain.height(*self.flat(s, u))
        return max(ground, self.deck(s)) if self.bridge(s, SHORE) else ground

    def landfall(self, s, way):
        for d in np.arange(0.6, SHORE, 0.1):
            q = s + way * d
            if all(self.terrain.height(*self.flat(q, u)) > self.deck(q) - 0.03 for u in np.linspace(-0.6, 0.6, 7) * self.half(q)):
                return q + way * 0.2
        return s + way * SHORE

    def at(self, s, u=0.0, lift=0.0):
        x, z = self.flat(s, u)
        return np.array([x, self.y(s, u) + lift, z])

    def ground(self, s, u=0.0, lift=0.0):
        x, z = self.flat(s, u)
        return np.array([x, self.terrain.height(x, z) + lift, z])

    def basis(self, s):
        tx, tz = self.dir(s)
        return np.array([[-tz, 0, tx], [0, 1, 0], [-tx, 0, -tz]]).T

    def locate(self, x, z):
        d = np.hypot(self.p[:, 0] - x, self.p[:, 2] - z)
        i = int(np.argmin(d))
        best = (1e9, 0.0, 0.0)
        for k in (i - 1, i):
            if k < 0 or k + 1 >= len(self.p):
                continue
            ax, az, bx, bz = self.p[k, 0], self.p[k, 2], self.p[k + 1, 0], self.p[k + 1, 2]
            ex, ez = bx - ax, bz - az
            size = math.hypot(ex, ez)
            t = min(1.0, max(0.0, ((x - ax) * ex + (z - az) * ez) / size ** 2))
            qx, qz = x - ax - ex * t, z - az - ez * t
            dist = math.hypot(qx, qz)
            if dist < best[0]:
                best = (dist, self.s[k] + size * t, (qx * -ez + qz * ex) / size)
        return float(best[1]), float(best[2])

    def away(self, x, z):
        px, pz = self.xz(self.locate(x, z)[0])
        return math.hypot(px - x, pz - z)

    def crossing(self, x, z, radius, start=True):
        inside = np.hypot(self.p[:, 0] - x, self.p[:, 2] - z) < radius
        fine = np.linspace(0, self.length, int(self.length * 10) + 1)
        px, pz = np.interp(fine, self.s, self.p[:, 0]), np.interp(fine, self.s, self.p[:, 2])
        inside = np.hypot(px - x, pz - z) < radius
        hit = np.nonzero(inside[:-1] != inside[1:])[0]
        if not len(hit):
            return 0.0 if start else self.length
        return float(fine[hit[0] if start else hit[-1]])

    def steps(self, a, b, step):
        n = max(1, int(round((b - a) / step)))
        return [a + (b - a) * i / n for i in range(n + 1)]

    def bend(self, s, reach=6.0):
        a, b = self.dir(max(0, s - reach)), self.dir(min(self.length, s + reach))
        return math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) / (2 * reach)


class Net:
    def __init__(self, terrain):
        roads = LAYOUT['roads']
        spans, tunnels = {}, {}
        for item in LAYOUT['bridges']:
            spans.setdefault(item['road'], []).append(item['points'])
        for item in LAYOUT['tunnels']:
            tunnels.setdefault(item['road'], []).append(item['points'])
        self.terrain = terrain
        self.roads = {}
        for name in ('north', 'south', 'west', 'east', 'ring_nw', 'lighthouse', 'summit'):
            r = roads[name]
            self.roads[name] = Road(name, r['points'], [r['width']] * len(r['points']), r['surface'], terrain, spans.get(name, ()), tunnels.get(name, ()))
        points, widths, group = [], [], []
        for name in ('ring_sw', 'beach', 'ring_e'):
            r = roads[name]
            points += r['points']
            widths += [r['width']] * len(r['points'])
            group += [name] * len(r['points'])
        widths = np.array(widths, float)
        soft = np.convolve(np.pad(widths, 6, mode='edge'), np.ones(13) / 13, mode='valid')
        self.roads['coast'] = Road('coast', points, soft, 'asphalt', terrain, spans.get('ring_sw', []) + spans.get('beach', []) + spans.get('ring_e', []))
        self.group = group
        self.others = [Road(name, r['points'], [r['width']] * len(r['points']), r['surface'], terrain) for name, r in roads.items() if name in ('castle', 'row', 'grove', 'haven', 'shore')]
        g = self.roads
        self.range = {
            'north': (g['north'].crossing(*HUB), g['north'].crossing(*NATAL, start=False)),
            'south': (g['south'].crossing(*HUB), g['south'].length),
            'west': (g['west'].crossing(*HUB), g['west'].crossing(*SERRA, start=False)),
            'east': (g['east'].crossing(*HUB), g['east'].length),
            'ring_nw': (g['ring_nw'].crossing(*NATAL), g['ring_nw'].crossing(*SERRA, start=False)),
            'coast': (g['coast'].crossing(*SERRA), g['coast'].crossing(*NATAL, start=False)),
            'lighthouse': (0.0, g['lighthouse'].crossing(240, 342, 14.5, start=False)),
            'summit': (g['summit'].crossing(*SERRA), g['summit'].crossing(-456, -108, 10.5, start=False)),
        }

    def __getitem__(self, name):
        return self.roads[name]

    def parts(self, name, margin=0.0):
        a, b = self.range[name]
        out = []
        for x, y in sorted(self.roads[name].spans):
            out.append((a, x - margin))
            a = y + margin
        out.append((a, b))
        return out

    def near(self, x, z, skip=()):
        best = (1e9, None, 0, 0)
        for name, road in self.roads.items():
            if name in skip:
                continue
            s, u = road.locate(x, z)
            px, pz = road.xz(s)
            d = math.hypot(px - x, pz - z)
            if d < best[0]:
                best = (d, road, s, u)
        return best

    def free(self, x, z, margin=0.0):
        d, road, s, _ = self.near(x, z)
        return d > road.half(s) + margin and all(other.away(x, z) > other.half(0) + margin + 0.6 for other in self.others)
