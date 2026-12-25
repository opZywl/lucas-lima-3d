from serra_clay import *

REACH = 6.0
LIFT = 0.006


def sphere(n):
    out = []
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(1 - y * y)
        a = i * math.pi * (3 - math.sqrt(5))
        out.append((math.cos(a) * r, y, math.sin(a) * r))
    return np.array(out)


SKY = sphere(66)


class Scene:
    def __init__(self, clays, height=None):
        self.height = height
        co, polys, base = [], [], 0
        for c in clays:
            v = np.concatenate(c.co)
            co.append(v)
            loops, at = c.loops, 0
            for n in c.sizes:
                polys.append([base + i for i in loops[at:at + n]])
                at += n
            base += len(v)
        self.co, self.polys = np.concatenate(co), polys
        self.tree = BVHTree.FromPolygons(self.co.tolist(), polys)

    def buried(self, x, y, z):
        return self.height is not None and y < self.height(x, z)

    def open(self, p, d, own=-1):
        left, q = REACH, p
        while left > 0:
            hit, n, index, far = self.tree.ray_cast(q, d, left)
            if hit is None:
                break
            if n.dot(d) > 0 and index != own:
                return False
            left -= far + 0.001
            q = hit + d * 0.001
        if self.height is None or d.y > 0:
            return True
        return not (self.buried(p.x + d.x * 0.5, p.y + d.y * 0.5, p.z + d.z * 0.5) or self.buried(p.x + d.x * 1.6, p.y + d.y * 1.6, p.z + d.z * 1.6) or self.buried(p.x + d.x * REACH, p.y + d.y * REACH, p.z + d.z * REACH))


def seen(scene, points, normal, dirs, need=1, own=-1):
    n = Vector(normal)
    count = 0
    for q in points:
        p = Vector(q) + n * LIFT
        if scene.open(p, n, own):
            return True
        for d in dirs:
            if scene.open(p, d, own):
                count += 1
                if count >= need:
                    return True
    return False


def survey(clays, height=None):
    scene = Scene(clays, height)
    sizes = np.array([len(p) for p in scene.polys])
    starts = np.concatenate([[0], np.cumsum(sizes)[:-1]])
    loops = np.concatenate([np.array(p) for p in scene.polys])
    p = scene.co[loops]
    owner = np.repeat(np.arange(len(sizes)), sizes)
    follow = np.arange(len(loops)) + 1
    follow[starts + sizes - 1] = starts
    root = p[starts][owner]
    cross = np.cross(p - root, p[follow] - root)
    normal = np.stack([np.bincount(owner, cross[:, k], len(sizes)) for k in range(3)], 1)
    area = np.linalg.norm(normal, axis=1)
    normal /= area[:, None] + 1e-14
    mid = np.stack([np.bincount(owner, p[:, k], len(sizes)) for k in range(3)], 1) / sizes[:, None]
    facing = normal @ SKY.T
    rays = [Vector(d) for d in SKY]
    rank = np.argsort(-(facing + SKY[:, 1] * 0.8), axis=1)
    back = np.argsort(facing - SKY[:, 1] * 0.8, axis=1)
    keep = np.ones(len(sizes), bool)
    flipped = np.zeros(len(sizes), bool)
    for i in range(len(sizes)):
        if area[i] < 1e-10:
            keep[i] = False
            continue
        a, n = starts[i], sizes[i]
        corners = p[a:a + n]
        points = [mid[i]] + [mid[i] + (corners[j] - mid[i]) * 0.72 for j in range(0, n, max(1, n // 4))]
        row = facing[i]
        dirs = [rays[j] for j in rank[i] if row[j] > 0.06]
        edges = np.linalg.norm(np.roll(corners, -1, 0) - corners, axis=1).max()
        if seen(scene, points, normal[i], dirs, 5 if area[i] / 2 / edges < 0.05 else 1, i):
            continue
        keep[i] = False
        if seen(scene, points[:1], -normal[i], [rays[j] for j in back[i][:20] if row[j] < -0.06]):
            flipped[i] = True
    out, at = [], 0
    for c in clays:
        n = len(c.sizes)
        out.append((keep[at:at + n], flipped[at:at + n]))
        at += n
    return out
