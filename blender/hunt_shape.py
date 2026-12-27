import math
import numpy as np

TAU = math.tau


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def vec(*v):
    return np.array(v, float)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def spin(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cx, sx, cz, sz = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def flow(points, count, closed=False):
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, count)[:, None]
    q = np.vstack([p[-1:], p, p[:2]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    span = len(p) if closed else len(p) - 1
    out = []
    for v in np.linspace(0, span, count, endpoint=not closed):
        i = min(int(v), span - 1)
        t = v - i
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def curve(keys):
    xs, ys = [k[0] for k in keys], [k[1] for k in keys]
    n = len(xs)
    slope = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = [slope[0]] + [0.0 if slope[i - 1] * slope[i] <= 0 else 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]) for i in range(1, n - 1)] + [slope[-1]]

    def at(x):
        x = min(max(x, xs[0]), xs[-1])
        i = min(max(np.searchsorted(xs, x, side='right') - 1, 0), n - 2)
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        return ys[i] * (2 * t ** 3 - 3 * t * t + 1) + m[i] * h * (t ** 3 - 2 * t * t + t) + ys[i + 1] * (3 * t * t - 2 * t ** 3) + m[i + 1] * h * (t ** 3 - t * t)

    return at


def hashed(*v):
    s = math.sin(sum((i + 1) * 127.1 * x for i, x in enumerate(v)) + 3.7) * 43758.5453
    return s - math.floor(s)


class Piece:
    def __init__(self, points, faces, zones, ties, crease, belly, burn, shade):
        self.points, self.faces, self.zones, self.ties = points, faces, zones, ties
        self.belly, self.burn, self.shade, self.warm = belly, burn, shade, np.zeros(len(points))
        self.crease = crease


class Kit:
    def __init__(self, zones, bones, level=0):
        self.level = level
        self.zone = {name: i for i, name in enumerate(zones)}
        self.bones, self.index = [], {}
        for name, parent, *at in bones:
            self.index[name] = len(self.bones)
            self.bones.append([name, self.index[parent] if parent else -1, *[round(float(v), 4) for v in at]])
        self.parts, self.part = {}, 'body'
        self.lamps, self.marks, self.solids = [], {}, []
        self.frames = [(np.eye(3), np.zeros(3))]
        self.bone = self.bones[0][0]

    def into(self, name):
        self.part = name
        self.parts.setdefault(name, [])

    def push(self, at=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0, k=1.0):
        m, t = self.frames[-1]
        self.frames.append((m @ spin(yaw, pitch, roll) * k, m @ np.asarray(at, float) + t))

    def pop(self):
        self.frames.pop()

    def place(self, p):
        m, t = self.frames[-1]
        return np.asarray(p, float) @ m.T + t

    def mark(self, name, at, yaw=0.0, **more):
        p = self.place(at)
        m = self.frames[-1][0]
        ahead = m @ vec(-math.sin(yaw), 0, -math.cos(yaw))
        self.marks[name] = [round(float(v), 3) for v in (*p, math.atan2(-ahead[0], -ahead[2]))]

    def solid_box(self, at, half, yaw=0.0, pitch=0.0, roll=0.0, surface='wood'):
        self.solids.append({'at': [round(float(v), 3) for v in at], 'half': [round(float(v), 3) for v in half], 'turn': [round(float(v), 4) for v in (yaw, pitch, roll)], 'surface': surface})

    def solid_hull(self, points, surface='wood'):
        self.solids.append({'points': [round(float(v), 3) for p in points for v in p], 'surface': surface})

    def add(self, points, faces, zone, bone=None, crease=52, belly=None, burn=None, shade=None, raw=False):
        points = np.asarray(points, float).reshape(-1, 3)
        faces = np.asarray(faces, int).reshape(-1, 3)
        if not raw:
            points = self.place(points)
        n = len(points)
        if isinstance(zone, str):
            zones = np.full(len(faces), self.zone[zone])
        else:
            zones = np.array([self.zone[z] if isinstance(z, str) else z for z in zone])
        bone = bone or self.bone
        if isinstance(bone, str):
            ties = np.tile([self.index[bone], self.index[bone], 1.0], (n, 1))
        else:
            first, second, share = bone
            ties = np.stack([np.full(n, self.index[first]), np.full(n, self.index[second]), 1 - np.clip(np.broadcast_to(share, n), 0, 1)], 1).astype(float)
        piece = Piece(points, faces, zones, ties, crease, np.zeros(n) if belly is None else np.asarray(belly, float), np.ones(n) if burn is None else np.asarray(burn, float), np.ones(n) if shade is None else np.asarray(shade, float))
        self.parts.setdefault(self.part, []).append(piece)
        return piece

    def few(self, n, least=4):
        return n if not self.level else max(least, int(round(n * 0.5)))

    def loft(self, rings, zone, bone=None, caps=(True, True), closed=True, crease=52, share=None, burn=None, belly=None):
        rings = np.asarray(rings, float)
        m, n = rings.shape[:2]
        points = rings.reshape(-1, 3)
        faces, zones = [], []
        around = n if closed else n - 1
        for i in range(m - 1):
            for j in range(around):
                a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
                faces += [(a, b, c), (a, c, d)]
                z = zone(i / max(1, m - 1), j / n) if callable(zone) else zone
                zones += [z, z]
        extra = 0
        for end, on in ((0, caps[0]), (m - 1, caps[1])):
            if not on:
                continue
            tip = m * n + extra
            extra += 1
            points = np.vstack([points, rings[end].mean(0)])
            z = zone(0.0 if end == 0 else 1.0, 0.0) if callable(zone) else zone
            for j in range(n):
                a, b = end * n + j, end * n + (j + 1) % n
                faces.append((b, a, tip) if end == 0 else (a, b, tip))
                zones.append(z)
        tie = bone
        if share is not None:
            s = np.repeat(np.asarray(share, float), n)
            if caps[0]:
                s = np.append(s, share[0])
            if caps[1]:
                s = np.append(s, share[-1])
            tie = (bone[0], bone[1], s)
        spread = lambda v: None if v is None else np.concatenate([np.repeat(np.asarray(v, float), n), np.asarray(v, float)[[0, -1]][:extra]])
        return self.facing(self.add(points, faces, zones, tie, crease, spread(belly), spread(burn)))

    def facing(self, piece):
        p, f = piece.points, piece.faces
        mid = p.mean(0)
        if (np.cross(p[f[:, 1]] - mid, p[f[:, 2]] - mid) * (p[f[:, 0]] - mid)).sum() < 0:
            piece.faces = f[:, ::-1]
        return piece

    def frame(self, path, ref=None):
        way = unit(np.gradient(path, axis=0))
        if ref is None:
            ref = vec(0, 1, 0) if abs(unit(path[-1] - path[0])[1]) < 0.8 else vec(0, 0, 1)
        up = unit(np.asarray(ref, float) - way * (way @ np.asarray(ref, float))[:, None])
        side = np.cross(way, up)
        for i in range(1, len(path)):
            if side[i] @ side[i - 1] < 0:
                side[i], up[i] = -side[i], -up[i]
        return way, side, up

    def tube(self, path, radii, zone, bone=None, n=8, caps=(True, True), flat=1.0, share=None, ref=None, crease=70, start=0.0, far=4):
        path = np.asarray(path, float)
        r = np.broadcast_to(np.asarray(radii, float), len(path)).copy()
        if self.level:
            if len(path) > 4:
                pick = np.unique(np.round(np.linspace(0, len(path) - 1, max(3, len(path) // 2))).astype(int))
                path, r = path[pick], r[pick]
                share = None if share is None else np.asarray(share, float)[pick]
            n = min(n, far)
        way, side, up = self.frame(path, ref)
        a = np.linspace(0, TAU, n, endpoint=False) + start + math.pi / n
        rings = [path[i] + (np.cos(a)[:, None] * side[i] + np.sin(a)[:, None] * up[i] * flat) * r[i] for i in range(len(path))]
        return self.loft(rings, zone, bone, caps, crease=crease, share=share)

    def bar(self, a, b, w, h, zone, bone=None, bevel=0.22, ref=(0, 1, 0), taper=1.0, share=None, caps=True):
        a, b = np.asarray(a, float), np.asarray(b, float)
        way = unit(b - a)
        ref = np.asarray(ref, float)
        if abs(way @ ref) > 0.95:
            ref = vec(0, 0, 1) if abs(way[2]) < 0.9 else vec(1, 0, 0)
        up = unit(ref - way * (way @ ref))
        side = np.cross(way, up)
        c = min(w, h) * bevel
        x, y = w / 2, h / 2
        flat = [(x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c), (-x + c, -y), (x - c, -y), (x, -y + c)] if bevel and not self.level else [(x, y), (-x, y), (-x, -y), (x, -y)]
        flat = np.array(flat)
        rings = [p + (flat[:, :1] * side + flat[:, 1:] * up) * k for p, k in ((a, 1.0), (b, taper))]
        return self.loft(rings, zone, bone, (caps, caps), crease=40, share=share)

    def box(self, at, half, zone, bone=None, bevel=0.12, yaw=0.0, pitch=0.0, roll=0.0, taper=(1.0, 1.0)):
        x, y, z = half
        c = min(half) * bevel * 2 if bevel < 1 else bevel
        if not bevel or self.level:
            p = np.array([(sx * x, sy * y, sz * z) for sy in (-1, 1) for sz in (-1, 1) for sx in (-1, 1)], float)
            p[p[:, 1] > 0] *= (taper[0], 1, taper[1])
            f = [(0, 2, 3), (0, 3, 1), (4, 5, 7), (4, 7, 6), (0, 1, 5), (0, 5, 4), (2, 6, 7), (2, 7, 3), (0, 4, 6), (0, 6, 2), (1, 3, 7), (1, 7, 5)]
            return self.facing(self.add(p @ spin(yaw, pitch, roll).T + np.asarray(at, float), f, zone, bone, 40))
        outline = [(x, z - c), (x - c, z), (-x + c, z), (-x, z - c), (-x, -z + c), (-x + c, -z), (x - c, -z), (x, -z + c)]
        rings = []
        for h, k in ((-y, 1), (-y + c, 0), (y - c, 0), (y, 1)):
            t = 1 if h > 0 else 0
            tx, tz = 1 + (taper[0] - 1) * t, 1 + (taper[1] - 1) * t
            rings.append([(math.copysign(max(0, abs(a) - c * k), a) * tx, h, math.copysign(max(0, abs(b) - c * k), b) * tz) for a, b in outline])
        rings = np.array(rings) @ spin(yaw, pitch, roll).T + np.asarray(at, float)
        return self.loft(rings, zone, bone, (True, True), crease=58)

    def lathe(self, at, profile, zone, bone=None, n=12, yaw=0.0, pitch=0.0, roll=0.0, caps=(True, True), crease=48, squash=(1, 1), least=6):
        n = self.few(n, least)
        a = np.linspace(0, TAU, n, endpoint=False) + math.pi / n
        rings = np.array([[(math.cos(w) * r * squash[0], y, math.sin(w) * r * squash[1]) for w in a] for r, y in profile])
        rings = rings @ spin(yaw, pitch, roll).T + np.asarray(at, float)
        return self.loft(rings, zone, bone, caps, crease=crease)

    def bead(self, at, r, zone, bone=None, n=10, rows=6, yaw=0.0, pitch=0.0, roll=0.0, least=5):
        r = np.broadcast_to(np.asarray(r, float), 3)
        n, rows = self.few(n, least), self.few(rows, 3)
        a = np.linspace(0, TAU, n, endpoint=False)
        rings = np.array([[(math.sin(t) * math.cos(w), -math.cos(t), math.sin(t) * math.sin(w)) for w in a] for t in np.linspace(0, math.pi, rows + 1)[1:-1]])
        rings = (rings * r) @ spin(yaw, pitch, roll).T
        tips = np.array([(0, -r[1], 0), (0, r[1], 0)]) @ spin(yaw, pitch, roll).T
        piece = self.loft(rings + np.asarray(at, float), zone, bone, (True, True), crease=80)
        m, t = self.frames[-1]
        piece.points[-2:] = (tips + np.asarray(at, float)) @ m.T + t
        return piece

    def ring(self, at, r, thick, zone, bone=None, n=14, k=5, yaw=0.0, pitch=0.0, roll=0.0, stretch=(1, 1), tall=1.0, arc=1.0):
        n, k = self.few(n, 6), max(3, self.few(k, 3))
        whole = arc >= 1
        a = np.linspace(0, TAU * arc, n + (0 if whole else 1), endpoint=not whole)
        b = np.linspace(0, TAU, k, endpoint=False) + math.pi / k
        rings = np.array([[((r + thick * math.cos(w)) * math.cos(q) * stretch[0], thick * tall * math.sin(w), (r + thick * math.cos(w)) * math.sin(q) * stretch[1]) for w in b] for q in a])
        rings = rings @ spin(yaw, pitch, roll).T + np.asarray(at, float)
        if whole:
            rings = np.concatenate([rings, rings[:1]])
        return self.loft(rings, zone, bone, (not whole, not whole), crease=75)

    def rivets(self, spots, out, r=0.07, zone='iron', bone=None):
        if self.level:
            return
        out = unit(out)
        lat = unit(np.cross((0, 1, 0) if abs(out[1]) < 0.9 else (1, 0, 0), out))
        up = np.cross(out, lat)
        for spot in spots:
            spot = np.asarray(spot, float)
            a = np.linspace(0, TAU, 5, endpoint=False)
            p = np.vstack([spot + (np.cos(a)[:, None] * lat + np.sin(a)[:, None] * up) * r, [spot + out * r * 0.75]])
            f = [(j, (j + 1) % 5, 5) for j in range(5)]
            piece = self.add(p, f, zone, bone, 80)
            q = piece.points
            m = self.frames[-1][0]
            if np.cross(q[1] - q[0], q[5] - q[0]) @ (m @ out) < 0:
                piece.faces = piece.faces[:, ::-1]

    def lantern(self, at, k=1.0, bone=None, power=1.0, reach=4.0):
        at = np.asarray(at, float)
        self.push(at, k=k)
        self.lathe((0, 0, 0), [(0.1, 0.02), (0.15, -0.08), (0.34, -0.2), (0.32, -0.27)], 'iron', bone, 6, caps=(True, True), crease=30)
        self.lathe((0, 0, 0), [(0.23, -0.27), (0.31, -0.45), (0.29, -0.66), (0.2, -0.76)], 'glow', bone, 6, caps=(False, False), crease=60)
        self.lathe((0, 0, 0), [(0.27, -0.74), (0.27, -0.84), (0.12, -0.92)], 'iron', bone, 6, caps=(False, True), crease=30)
        if not self.level:
            for i in range(3):
                a = i * TAU / 3 + 0.5
                c, s = math.cos(a), math.sin(a)
                self.bar((c * 0.3, -0.25, s * 0.3), (c * 0.28, -0.76, s * 0.28), 0.05, 0.05, 'iron', bone, 0)
            self.ring((0, 0.07, 0), 0.08, 0.025, 'iron', bone, 7, 3, pitch=math.pi / 2)
        spot = self.place((0, -0.5, 0))
        self.pop()
        self.lamps.append((spot, power, reach))
        return spot

    def finish(self, reach=1.2, detail=130, floor=0.36, strong=1.05, rays_count=26, hearth=0):
        pieces = [p for part in self.parts.values() for p in part]
        out = {}
        for part, group in self.parts.items():
            out[part] = [creased(p) for p in group]
        flat = [m for group in out.values() for m in group]
        nest(flat, reach, floor, strong, rays_count, detail if not self.level else int(detail * 0.7))
        for m in flat:
            glow = hearth * np.clip(0.62 - 0.38 * m['n'][:, 2] + 0.2 * m['n'][:, 1], 0, 1)
            for spot, power, far in self.lamps:
                way = spot - m['p']
                away = np.maximum(np.linalg.norm(way, axis=1), 0.05)
                facing = np.clip((m['n'] * way).sum(1) / away * 0.72 + 0.28, 0, 1)
                glow += power * facing * np.clip(1 - away / (far * 2.4), 0, 1) ** 1.6 * 1.35 / (1 + (away / far) ** 2 * 1.7)
            m['warm'] = np.clip(glow * (0.35 + 0.65 * m['shade']), 0, 1)
        del pieces
        return out


def creased(piece):
    p, f = piece.points, piece.faces
    flat = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    size = np.linalg.norm(flat, axis=1)
    keep = size > 1e-9
    f, flat, zones = f[keep], flat[keep], piece.zones[keep]
    way = unit(flat)
    limit = math.cos(math.radians(piece.crease))
    around = [[] for _ in p]
    for i, face in enumerate(f):
        for v in face:
            around[v].append(i)
    spots, normals, own, seen = [], [], np.zeros_like(f), {}
    zone = []
    for i, face in enumerate(f):
        for k, v in enumerate(face):
            near = around[v]
            total = sum((flat[j] for j in near if way[j] @ way[i] > limit), np.zeros(3))
            n = unit(total)
            key = (v, int(zones[i]), *np.round(n * 60).astype(int))
            at = seen.get(key)
            if at is None:
                at = seen[key] = len(spots)
                spots.append(v)
                normals.append(n)
                zone.append(zones[i])
            own[i, k] = at
    spots = np.array(spots, int)
    return {'p': p[spots], 'n': np.array(normals), 'f': own, 'zone': np.array(zone, int), 'ties': piece.ties[spots], 'belly': piece.belly[spots], 'burn': piece.burn[spots], 'shade': piece.shade[spots]}


def fan(count):
    i = np.arange(count) + 0.5
    phi, r = i * 2.399963, np.sqrt(i / count)
    return np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)], 1)


def nest(meshes, reach, floor, strong, count, detail):
    points = np.concatenate([m['p'] for m in meshes])
    low, high = points.min(0), points.max(0)
    cell = float((high - low).max()) / detail
    size = np.ceil((high - low) / cell).astype(int) + 5
    full = np.zeros(size, bool)
    for m in meshes:
        a, b, c = (m['p'][m['f'][:, i]] for i in range(3))
        long = np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1))
        steps = np.clip(np.ceil(long / cell / 0.7).astype(int), 1, 110)
        for step in np.unique(steps):
            own = steps == step
            u, v = np.meshgrid(np.arange(step + 1), np.arange(step + 1), indexing='ij')
            keep = u + v <= step
            u, v = u[keep] / step, v[keep] / step
            spots = a[own][:, None] + (b[own] - a[own])[:, None] * u[None, :, None] + (c[own] - a[own])[:, None] * v[None, :, None]
            grid = ((spots.reshape(-1, 3) - low) / cell).astype(int) + 2
            full[grid[:, 0], grid[:, 1], grid[:, 2]] = True
    rays = fan(count)
    steps = max(4, int(reach / cell))
    for m in meshes:
        n = m['n']
        side = unit(np.cross(np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]), n))
        up = np.cross(n, side)
        way = rays[None, :, :1] * side[:, None] + rays[None, :, 1:2] * up[:, None] + rays[None, :, 2:] * n[:, None]
        start = m['p'] + n * cell * 2.1
        dark = np.zeros((len(n), count))
        alive = np.ones((len(n), count), bool)
        for q in range(steps):
            spots = ((start[:, None] + way * q * cell - low) / cell).astype(int) + 2
            inside = ((spots >= 0) & (spots < size)).all(-1)
            spots = np.clip(spots, 0, size - 1)
            hit = full[spots[..., 0], spots[..., 1], spots[..., 2]] & inside & alive
            dark[hit] = (1 - q / steps) ** 0.7
            alive &= ~hit
        m['shade'] = m['shade'] * np.maximum(floor, 1 - strong * dark.mean(1))
