import math
import numpy as np

TAU = math.tau
ZONES = ['fur', 'soft', 'dark', 'ink', 'white', 'blush', 'gear', 'bell', 'mark', 'horn']
ZONE = {name: i for i, name in enumerate(ZONES)}


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def turned(points, yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cx, sx, cz, sz = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    m = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return np.asarray(points, float) @ m.T


def leaned(points, up):
    up = unit(up)
    side = unit(np.cross((0, 0, 1) if abs(up[2]) < 0.9 else (0, 1, 0), up))
    front = np.cross(side, up)
    p = np.asarray(points, float)
    return p[:, :1] * side + p[:, 1:2] * up + p[:, 2:] * front


class Piece:
    def __init__(self, part, points, faces, zones, joints, weights, shut):
        self.part, self.points, self.zones = part, points, zones
        self.joints, self.weights, self.shut = joints, weights, shut
        a, b, c = (points[faces[:, i]] for i in range(3))
        flat = np.cross(b - a, c - a)
        keep = np.linalg.norm(flat, axis=1) > 1e-10
        faces, flat, self.zones = faces[keep], flat[keep], zones[keep]
        if (np.cross(points[faces[:, 1]], points[faces[:, 2]]) * points[faces[:, 0]]).sum() < 0:
            faces, flat = faces[:, ::-1], -flat
        self.faces = faces
        normals = np.zeros_like(points)
        for i in range(3):
            np.add.at(normals, faces[:, i], flat)
        self.normals = unit(normals)
        self.shade = np.ones(len(points))


class Beast:
    def __init__(self, bones, level=0, mid=0.0):
        self.level, self.mid = level, mid
        self.index = {bone[0]: i for i, bone in enumerate(bones)}
        self.joint = {bone[0]: np.array(bone[2:], float) for bone in bones}
        self.part = 'body'
        self.pieces = []

    def few(self, n, least=5):
        return n if not self.level else max(least, int(round(n * 0.58)))

    def bones(self, tie, where, share=None):
        count = len(where)
        if isinstance(tie, str):
            return np.full((count, 2), self.index[tie]), np.ones(count)
        ids = np.array([self.index[name] for name in tie])
        if share is None:
            share = self.along(tie, where)
        share = np.clip(np.asarray(share, float), 0, len(ids) - 1)
        low = np.minimum(np.floor(share).astype(int), len(ids) - 1)
        high = np.minimum(low + 1, len(ids) - 1)
        return np.stack([ids[low], ids[high]], 1), 1 - (share - low)

    def along(self, names, where, soft=0.4):
        spots = np.array([self.joint[name] for name in names])
        last = len(spots) - 2
        best, share = np.full(len(where), np.inf), np.zeros(len(where))
        for i in range(last + 1):
            a, b = spots[i], spots[i + 1]
            line = b - a
            t = ((where - a) @ line) / (line @ line)
            held = np.clip(t, None if i == 0 else 0, None if i == last else 1)
            away = np.linalg.norm(where - (a + held[:, None] * line), axis=1)
            own = i + 0.5 * smooth((held - 1 + soft) / soft)
            if i:
                own -= 0.5 * (1 - smooth(held / soft))
            if i == last:
                own += 0.5 * smooth((held - 1) / soft)
            near = away < best - 1e-9
            best, share = np.where(near, away, best), np.where(near, own, share)
        return share

    def add(self, points, faces, zone, tie, share=None, shut=None):
        points, faces = np.asarray(points, float), np.asarray(faces, int).reshape(-1, 3)
        zones = zone if isinstance(zone, np.ndarray) else np.full(len(faces), ZONE[zone])
        joints, weights = self.bones(tie, points, share)
        piece = Piece(self.part, points, faces, zones, joints, weights, np.zeros_like(points) if shut is None else shut - points)
        self.pieces.append(piece)
        return piece

    def loft(self, rings, zone, tie, share=None, caps=(True, True)):
        rings = np.asarray(rings, float)
        m, n = rings.shape[:2]
        points = rings.reshape(-1, 3)
        shares = None if share is None else np.repeat(np.asarray(share, float), n)
        i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij')
        a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
        faces = np.concatenate([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], 2).reshape(-1, 3)
        zones = [np.repeat(np.array([[ZONE[zone(q / max(1, m - 2), (k + self.mid) / n) if callable(zone) else zone] for k in range(n)] for q in range(m - 1)]).ravel(), 2)]
        for end, on in ((0, caps[0]), (m - 1, caps[1])):
            if not on:
                continue
            tip = len(points)
            points = np.vstack([points, rings[end].mean(0)])
            if shares is not None:
                shares = np.append(shares, share[end])
            ring = end * n + np.arange(n)
            fan = np.stack([ring, np.roll(ring, -1), np.full(n, tip)], 1)
            faces = np.vstack([faces, fan[:, ::-1] if end == 0 else fan])
            own = [ZONE[zone(0.0 if end == 0 else 1.0, (k + self.mid) / n) if callable(zone) else zone] for k in range(n)]
            zones.append(np.array(own))
        return self.add(points, faces, np.concatenate(zones), tie, shares)

    def loaf(self, rows, zone, tie, n=14, x=0.0, under=0.86, lean=0.0, power=2.0):
        rows = [row[:4] for row in rows if not self.level or len(row) == 4]
        a = np.linspace(0, TAU, self.few(n, 6), endpoint=False)
        c, s = np.cos(a), np.sin(a)
        if power != 2.0:
            k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
            c, s = c * k, s * k
        flat = np.where(s < 0, under, 1.0)
        return self.loft([np.stack([x + c * w, y + s * h * flat, z + lean * s * h], 1) for z, y, w, h in rows], zone, tie)

    def bead(self, at, r, zone, tie, n=10, rows=6, k=(1, 1, 1), yaw=0.0, pitch=0.0, roll=0.0, up=None):
        n, rows = self.few(n), self.few(rows, 3)
        t = np.linspace(0, math.pi, rows + 1)
        a = np.linspace(0, TAU, n, endpoint=False)
        points = [(0, -1, 0)] + [(math.sin(q) * math.cos(w), -math.cos(q), math.sin(q) * math.sin(w)) for q in t[1:-1] for w in a] + [(0, 1, 0)]
        faces = []
        last = len(points) - 1
        for j in range(n):
            j2 = (j + 1) % n
            faces.append((0, 1 + j, 1 + j2))
            faces.append((last, last - n + j2, last - n + j))
            for i in range(rows - 2):
                p, q = 1 + i * n, 1 + (i + 1) * n
                faces += [(p + j, q + j, q + j2), (p + j, q + j2, p + j2)]
        local = np.array(points, float) * k * r
        local = leaned(local, up) if up is not None else turned(local, yaw, pitch, roll)
        return self.add(local + np.asarray(at, float), faces, zone, tie)

    def tube(self, path, radii, zone, tie, share=None, n=8, ends=(True, True), flat=1.0, out=None):
        p = np.asarray(path, float)
        r = np.broadcast_to(np.asarray(radii, float), len(p)).copy()
        s = None if share is None else np.asarray(share, float)
        if self.level and len(p) > 4 and s is None:
            pick = np.unique(np.round(np.linspace(0, len(p) - 1, 4)).astype(int))
            p, r = p[pick], r[pick]
        a, b = unit(p[0] - p[1]), unit(p[-1] - p[-2])
        steps = [(0.72, 0.68)] if self.level else [(0.98, 0.16), (0.72, 0.68)]
        head = [(p[0] + a * r[0] * q, r[0] * k) for q, k in steps] if ends[0] else []
        tail = [(p[-1] + b * r[-1] * q, r[-1] * k) for q, k in steps[::-1]] if ends[1] else []
        q = np.array([v[0] for v in head] + list(p) + [v[0] for v in tail])
        k = np.array([v[1] for v in head] + list(r) + [v[1] for v in tail])
        share = None if s is None else np.concatenate([np.full(len(head), s[0]), s, np.full(len(tail), s[-1])])
        way = unit(np.gradient(q, axis=0))
        ref = np.asarray(out, float) if out is not None else np.array((0, 1, 0) if abs(unit(p[-1] - p[0])[1]) < 0.8 else (0, 0, 1), float)
        angle = np.linspace(0, TAU, self.few(n, 5), endpoint=False)
        rings = []
        for i in range(len(q)):
            up = unit(ref - way[i] * (ref @ way[i]))
            side = np.cross(way[i], up)
            rings.append(q[i] + (np.cos(angle)[:, None] * side + np.sin(angle)[:, None] * up * flat) * k[i])
        return self.loft(rings, zone, tie, share)

    def ring(self, at, r, thick, zone, tie, n=16, k=6, up=(0, 1, 0), stretch=(1, 1)):
        n, k = self.few(n, 8), self.few(k, 4)
        a = np.linspace(0, TAU, n, endpoint=False)
        b = np.linspace(0, TAU, k, endpoint=False)
        local = np.array([((r + thick * math.cos(w)) * math.cos(q) * stretch[0], thick * math.sin(w), (r + thick * math.cos(w)) * math.sin(q) * stretch[1]) for q in a for w in b])
        faces = []
        for i in range(n):
            for j in range(k):
                p, q = i * k, ((i + 1) % n) * k
                faces += [(p + j, q + j, q + (j + 1) % k), (p + j, q + (j + 1) % k, p + (j + 1) % k)]
        return self.add(leaned(local, up) + np.asarray(at, float), faces, zone, tie)

    def leaf(self, root, tip, wide, thick, zone, tie, share=None, facing=(0, 0, -1), shape=((0.0, 0.55), (0.28, 0.95), (0.55, 1.0), (0.8, 0.66), (1.0, 0.1)), n=8, bow=0.0):
        root, tip = np.asarray(root, float), np.asarray(tip, float)
        way = unit(tip - root)
        out = np.asarray(facing, float)
        out = unit(out - way * (out @ way))
        side = np.cross(way, out)
        a = np.linspace(0, TAU, self.few(n, 6), endpoint=False)
        rings = []
        for t, w in shape:
            mid = root + (tip - root) * t + out * bow * math.sin(t * math.pi)
            rings.append(mid + np.cos(a)[:, None] * side * wide * w + np.sin(a)[:, None] * out * thick * (0.35 + 0.65 * w))
        ties = None if share is None else [np.interp(t, *share) for t, _ in shape]
        return self.loft(rings, zone, tie, ties)

    def eye(self, at, r, out, tie='head', tall=1.18, deep=0.5, zone='ink', spark=True, arc=0.62, fine=(10, 6)):
        at, out = np.asarray(at, float), unit(out)
        lat = unit(np.cross((0, 1, 0), out))
        up = np.cross(out, lat)
        n, rows = self.few(fine[0], 7), self.few(fine[1], 4)
        t = np.linspace(0, math.pi, rows + 1)
        a = np.linspace(0, TAU, n, endpoint=False)
        ball = np.array([(0, 0, -1)] + [(math.sin(q) * math.cos(w), math.sin(q) * math.sin(w), -math.cos(q)) for q in t[1:-1] for w in a] + [(0, 0, 1)])
        last = len(ball) - 1
        faces = []
        for j in range(n):
            j2 = (j + 1) % n
            faces += [(0, 1 + j2, 1 + j), (last, last - n + j, last - n + j2)]
            for i in range(rows - 2):
                p, q = 1 + i * n, 1 + (i + 1) * n
                faces += [(p + j, p + j2, q + j2), (p + j, q + j2, q + j)]
        lay = lambda u, v, w: at + (u[:, None] * lat + v[:, None] * up) * r + w[:, None] * out * r
        u, v, w = ball.T
        closed = lay(u * 1.12, (-0.42 + arc * u * u) * tall + v * 0.17, w * deep * 0.9)
        self.add(lay(u, v * tall, w * deep), faces, zone, tie, shut=closed)
        if spark and not self.level:
            ahead = 1.0 if lat[2] < 0 else -1.0
            if abs(out[2]) > 0.8:
                ahead = 1.0
            mid = at + (lat * 0.3 * ahead + up * 0.42 * tall) * r + out * r * deep * 0.72
            self.dot(mid, r * 0.36, out, 'white', tie, at - out * r * 0.5)

    def dot(self, at, r, out, zone, tie, gone=None, n=7):
        out = unit(out)
        lat = unit(np.cross((0, 1, 0), out))
        up = np.cross(out, lat)
        a = np.linspace(0, TAU, n, endpoint=False)
        rim = np.stack([np.cos(a), np.sin(a)], 1) * r
        points = np.vstack([at + rim[:, :1] * lat + rim[:, 1:] * up, [at + out * r * 0.55], [at - out * r * 0.4]])
        faces = [(j, (j + 1) % n, n) for j in range(n)] + [((j + 1) % n, j, n + 1) for j in range(n)]
        shut = None if gone is None else np.broadcast_to(np.asarray(gone, float), points.shape) + (points - at) * 0.1
        return self.add(points, faces, zone, tie, shut=shut)

    def line(self, path, r, zone, tie, n=5):
        if self.level:
            return None
        return self.tube(path, r, zone, tie, n=n)


def rays(count):
    i = np.arange(count) + 0.5
    phi, r = i * 2.399963, np.sqrt(i / count)
    return np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)], 1)


def shaded(pieces, reach, floor=0.4, strong=1.0, count=36):
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    points, faces, base = [], [], 0
    for piece in pieces:
        points.append(piece.points)
        faces.append(piece.faces + base)
        base += len(piece.points)
    points, faces = np.concatenate(points), np.concatenate(faces)
    tree = BVHTree.FromPolygons([tuple(p) for p in points], [tuple(int(i) for i in f) for f in faces])
    fan = rays(count)
    for piece in pieces:
        n = piece.normals
        side = unit(np.cross(np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]), n))
        up = np.cross(n, side)
        for i in range(len(n)):
            start = Vector(piece.points[i] + n[i] * reach * 0.02)
            dark = 0.0
            for way in fan[:, :1] * side[i] + fan[:, 1:2] * up[i] + fan[:, 2:] * n[i]:
                hit = tree.ray_cast(start, Vector(way), reach)
                if hit[0] is not None:
                    dark += (1 - hit[3] / reach) ** 0.7
            piece.shade[i] = max(floor, 1 - strong * dark / count)
