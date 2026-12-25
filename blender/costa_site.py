from mathutils.bvhtree import BVHTree
from costa_house import *
from costa_mesh import carve


class Site:
    def __init__(self, b, spec, seed=1):
        self.b, self.spec = b, spec
        self.p = Pile(seed)
        self.at = spec['at']
        self.rng = random.Random(seed * 7 + 3)
        data = carve(spec)
        points = [tuple(map(float, q)) for q in data['points']]
        faces = [tuple(map(int, f)) for f in data['faces']]
        if 'turf_points' in data:
            n = len(points)
            points += [tuple(map(float, q)) for q in data['turf_points']]
            faces += [tuple(int(i) + n for i in f) for f in data['turf_faces']]
        self.tree = BVHTree.FromPolygons([Vector(q) for q in points], faces)
        self.pillars = spec['pillars']
        self.iron = DARK
        self.busy = []
        away = np.array((self.at[0], 0.0, self.at[1]))
        self.p.toward = -away / np.linalg.norm(away)

    def open(self):
        return self.p.at((self.at[0], 0, self.at[1]))

    def ray(self, a, d, far=500.0):
        hit = self.tree.ray_cast(Vector(a), Vector(d).normalized(), far)
        return None if hit[0] is None else (tuple(hit[0]), tuple(hit[1]))

    def top(self, x, z, high=300.0):
        hit = self.ray((x, high, z), (0, -1, 0))
        return hit[0][1] if hit else None

    def under(self, x, y, z, fall=60.0):
        hit = self.ray((x, y, z), (0, -1, 0), fall)
        return hit[0][1] if hit else y - fall

    def seat(self, x, z, w, l, yaw=0.0, share=0.55, near=None):
        c, s = math.cos(yaw), math.sin(yaw)
        high = 300.0 if near is None else near + 7.0
        found = []
        for u in np.linspace(-0.5, 0.5, 5):
            for v in np.linspace(-0.5, 0.5, 5):
                y = self.top(x + u * w * c + v * l * s, z - u * w * s + v * l * c, high)
                found.append(-99 if y is None else y)
        found.sort()
        middle = near if near is not None else found[17]
        good = [y for y in found if abs(y - middle) < 5]
        return good[int((len(good) - 1) * share)], good[0], found[0]

    def axis(self, index, y):
        p = self.pillars[index]
        t = max(0.0, min(1.4, y / p['h']))
        bend = t ** p.get('bend', 1.5)
        k = max(0.0, min(1.0, (t - 0.62) / 0.36))
        over = k * k * (3 - 2 * k)
        lean, hook = p.get('lean', (0, 0)), p.get('hook', (0, 0))
        return p['x'] + lean[0] * bend + hook[0] * over, p['z'] + lean[1] * bend + hook[1] * over

    def skin(self, index, angle, y, far=70.0):
        cx, cz = self.axis(index, y)
        ox, oz = math.sin(angle), math.cos(angle)
        hit = self.ray((cx + ox * far, y, cz + oz * far), (-ox, 0, -oz), far)
        if not hit:
            return self.pillars[index]['r'] * 0.6, (cx, cz)
        x, _, z = hit[0]
        return max((x - cx) * ox + (z - cz) * oz, 1.0), (cx, cz)

    def spotted(self, index, angle, y, away=0.0):
        r, (cx, cz) = self.skin(index, angle, y)
        return cx + math.sin(angle) * (r + away), y, cz + math.cos(angle) * (r + away)

    def note(self, name, at, yaw=0.0, **data):
        self.b.point(name, self.p.world(at), yaw + self.p.yaw, **data)

    def fire(self, at, size=0.35):
        self.note('fire', at, size=size)

    def smoke(self, at, size=1.0):
        self.b.point('smoke', at, size=size)

    def flag(self, at, yaw, width, height, color, style='banner', **more):
        self.note('flag', at, yaw, width=width, height=height, color=color, style=style, **more)

    def perch(self, at, yaw=0.0):
        self.note('perch', at, yaw)

    def close(self):
        return self.p.objects(self.spec['name'] + ' vila')


def facing(dx, dz):
    return math.atan2(-dx, -dz)
