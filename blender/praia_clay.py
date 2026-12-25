from contextlib import contextmanager

from mathutils.geometry import tessellate_polygon

from biome import *

TAU = math.tau
ROWS = {
    'planks_dark': (2.0, 'u', [0.057, 0.161, 0.269, 0.38, 0.499, 0.613, 0.724, 0.832]),
    'planks_weathered': (2.0, 'u', [0.122, 0.26, 0.403, 0.543, 0.687, 0.836, 0.979]),
    'planks_brown': (1.5, 'u', [0.0, 0.136, 0.25, 0.371, 0.472, 0.576, 0.696, 0.798, 0.9]),
    'planks_deck': (2.25, 'u', [0.077, 0.148, 0.223, 0.292, 0.364, 0.435, 0.508, 0.581, 0.652, 0.72, 0.792, 0.864, 0.934]),
    'log_wall': (2.0, 'u', [0.004, 0.155, 0.364, 0.525, 0.705, 0.841, 1.0]),
    'roof_planks': (1.5, 'v', [0.05, 0.125, 0.203, 0.287, 0.37, 0.466, 0.538, 0.633, 0.719, 0.801, 0.885, 0.968]),
    'planks_white': (1.8, 'v', None), 'planks_red': (1.8, 'v', None), 'planks_green': (1.8, 'v', None),
    'wood_plain': (1.0, 'v', None), 'bark': (2.0, 'v', None), 'thatch': (2.0, 'v', None),
}
SMOOTH = math.cos(math.radians(75))


def rotation(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    x = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    z = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return y @ x @ z


def quaternion(m):
    q = Matrix(m.tolist()).to_quaternion()
    return [round(v, 6) for v in (q.x, q.y, q.z, q.w)]


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-12)


def frame_of(direction, up=(0, 1, 0)):
    f = unit(direction)
    side = np.cross(f, up)
    if np.linalg.norm(side) < 1e-3:
        side = np.cross(f, (0, 0, 1))
    side = unit(side)
    return side, unit(np.cross(side, f)), f


def heading(tx, tz):
    return math.atan2(-tx, -tz)


def smoothstep(a, b, t):
    t = np.clip((np.asarray(t, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


class Clay:
    def __init__(self, name='clay', seed=0):
        self.name, self.rng = name, random.Random(seed)
        self.co, self.loops, self.sizes, self.uv, self.mat, self.dark = [], [], [], [], [], []
        self.count, self.names = 0, []
        self.stack = [(np.eye(3), np.zeros(3), 1.0)]

    @contextmanager
    def at(self, position=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0, scale=1.0, basis=None):
        r, t, s = self.stack[-1]
        own = rotation(yaw, pitch, roll) if basis is None else np.asarray(basis, float)
        self.stack.append((r @ own, r @ (np.asarray(position, float) * s) + t, s * scale))
        try:
            yield self
        finally:
            self.stack.pop()

    def world(self, p):
        r, t, s = self.stack[-1]
        return tuple(float(v) for v in r @ (np.asarray(p, float) * s) + t)

    def slot(self, m):
        if m not in self.names:
            self.names.append(m)
        return self.names.index(m)

    def emit(self, verts, faces, uvs, m, dark=0.0):
        v = np.asarray(verts, float).reshape(-1, 3)
        r, t, s = self.stack[-1]
        self.co.append((v * s) @ r.T + t)
        base, slot = self.count, self.slot(m)
        flat = not hasattr(dark, '__len__')
        for face, uv in zip(faces, uvs):
            self.loops.extend(base + int(i) for i in face)
            self.sizes.append(len(face))
            self.uv.extend(uv)
            self.mat.append(slot)
            self.dark.extend([dark] * len(face) if flat else [dark[i] for i in face])
        self.count += len(v)

    def triangles(self):
        return sum(n - 2 for n in self.sizes)

    def project(self, verts, faces, scale=1.0, shift=None):
        v = np.asarray(verts, float)
        du, dv = shift if shift is not None else (self.rng.random() * 8, self.rng.random() * 8)
        out = []
        for face in faces:
            p = v[list(face)]
            n = np.abs(np.cross(p[1] - p[0], p[2] - p[0]) + (np.cross(p[2] - p[0], p[3] - p[0]) if len(p) > 3 else 0))
            k = int(np.argmax(n + np.array([0, 1e-6, 0])))
            a, b = ((2, 1), (0, 2), (0, 1))[k]
            out.append([(q[a] * scale + du, (q[b] if k != 1 else -q[b]) * scale + dv) for q in p])
        return out

    def raw(self, verts, faces, m, scale=1.0, shift=None, dark=0.0):
        self.emit(verts, faces, self.project(verts, faces, scale, shift), m, dark)

    def grain(self, m, width):
        size, axis, seams = ROWS.get(m, (1.0, 'v', None))
        if seams:
            k = self.rng.randrange(len(seams) - 1)
            a, b = seams[k] + 0.008, seams[k + 1] - 0.008
            low, high = ((1 - b) * size, (1 - a) * size) if axis == 'u' else (a * size, b * size)
            room = high - low
            if width < room:
                low += self.rng.random() * (room - width)
                zoom = 1.0
            else:
                zoom = width / room
        else:
            low, zoom = self.rng.random() * size, 1.0
        start = self.rng.random() * size * 3

        def uv(along, across):
            u, v = start + along / zoom, low + across / zoom
            return (u, v) if axis == 'u' else (v, u)
        return uv

    def rings(self, rings, m, closed=True, caps=(True, True), cap_m=None, length=None, around=None, faces_per_side=None, dark=0.0):
        rings = [np.asarray(r, float) for r in rings]
        k, n = len(rings[0]), len(rings)
        verts = np.concatenate(rings)
        if length is None:
            mids = np.array([r.mean(0) for r in rings])
            length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mids, axis=0), axis=1))])
        mid = rings[n // 2]
        edge = [float(np.linalg.norm(mid[(j + 1) % k] - mid[j])) for j in range(k)]
        sides = faces_per_side or [[j] for j in range(k if closed else k - 1)]
        faces, uvs = [], []
        for side in sides:
            uv = self.grain(m, sum(edge[j] for j in side))
            across = 0.0
            for j in side:
                a, b = across, across + edge[j]
                across = b
                for i in range(n - 1):
                    p, q = i * k, (i + 1) * k
                    faces.append((p + j, p + (j + 1) % k, q + (j + 1) % k, q + j))
                    uvs.append([uv(length[i], a), uv(length[i], b), uv(length[i + 1], b), uv(length[i + 1], a)])
        self.emit(verts, faces, uvs, m, dark)
        for end, on in enumerate(caps):
            if not on:
                continue
            ring = rings[0][::-1] if end == 0 else rings[-1]
            self.fan(ring, cap_m or m, dark)

    def fan(self, ring, m, dark=0.0):
        ring = np.asarray(ring, float)
        c = ring.mean(0)
        n = unit(np.cross(ring[1] - ring[0], ring[2] - ring[1]))
        side, up, _ = frame_of(n)
        width = float(np.ptp(ring @ up)) + 1e-3
        uv = self.grain(m, width)
        low = (ring @ up).min()
        flat = [uv(float((p - c) @ side), float(p @ up - low)) for p in ring]
        self.emit(ring, [tuple(range(len(ring)))], [flat], m, dark)

    def beam(self, a, b, w=0.3, h=0.3, m='planks_dark', chamfer=0.035, up=(0, 1, 0), segments=1, wobble=0.0, taper=1.0, bow=0.0, ends=True, roll=0.0, cap_m=None, dark=0.0):
        a, b = np.asarray(a, float), np.asarray(b, float)
        side, top, f = frame_of(b - a, up)
        if roll:
            side, top = side * math.cos(roll) + top * math.sin(roll), top * math.cos(roll) - side * math.sin(roll)
        size = np.linalg.norm(b - a)
        c = min(chamfer, w * 0.4, h * 0.4)
        stops = [i / segments for i in range(segments + 1)]
        rings, r = [], self.rng

        def ring(t, inset, shake=None):
            k = lerp(1, taper, t)
            x, y = w / 2 * k - inset, h / 2 * k - inset
            e = max(c - inset * 0.6, 0.002)
            pts = [(-x + e, -y), (-x, -y + e), (-x, y - e), (-x + e, y), (x - e, y), (x, y - e), (x, -y + e), (x - e, -y)] if c > 0 else [(-x, -y), (-x, y), (x, y), (x, -y)]
            mid = a + f * size * t + top * bow * 4 * t * (1 - t)
            jig = shake or (0, 0, 0, 0)
            return [mid + side * (px * (1 + jig[0]) + jig[2]) + top * (py * (1 + jig[1]) + jig[3]) for px, py in pts]
        for i, t in enumerate(stops):
            jig = tuple(r.uniform(-wobble, wobble) for _ in range(2)) + tuple(r.uniform(-wobble, wobble) * min(w, h) * 0.5 for _ in range(2)) if wobble else None
            if c > 0 and ends and i in (0, segments):
                inner = ring(t, c * 0.8, jig)
                outer = ring(t, 0, jig)
                shift = f * c * (1 if i == 0 else -1)
                outer = [p + shift for p in outer]
                rings += [inner, outer] if i == 0 else [outer, inner]
            else:
                rings.append(ring(t, 0, jig))
        groups = [[0, 1], [2, 3], [4, 5], [6, 7]] if c > 0 else None
        self.rings(rings, m, caps=(ends, ends), faces_per_side=groups, cap_m=cap_m, dark=dark)

    def path_beam(self, path, w, h, m='planks_dark', chamfer=0.03, up=(0, 1, 0), closed_ends=True, width_at=None, cap_m=None, dark=0.0, sides=None):
        path = [np.asarray(p, float) for p in path]
        n = len(path)
        rings = []
        for i, p in enumerate(path):
            t = unit(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
            side, top, _ = frame_of(t, up)
            k = width_at(i / (n - 1)) if width_at else (1.0, 1.0)
            kw, kh = k if isinstance(k, tuple) else (k, k)
            x, y = w / 2 * kw, h / 2 * kh
            c = min(chamfer, x * 0.6, y * 0.6)
            pts = [(-x + c, -y), (-x, -y + c), (-x, y - c), (-x + c, y), (x - c, y), (x, y - c), (x, -y + c), (x - c, -y)] if chamfer > 0 else [(-x, -y), (-x, y), (x, y), (x, -y)]
            rings.append([p + side * a + top * b for a, b in pts])
        self.rings(rings, m, caps=(closed_ends, closed_ends), faces_per_side=[[0, 1], [2, 3], [4, 5], [6, 7]] if chamfer > 0 else None, cap_m=cap_m, dark=dark)

    def log(self, a, b, r=0.15, r2=None, m='wood_plain', sides=9, segments=1, wobble=0.04, bow=0.0, cap_m=None, lip=0.02, caps=(True, True), dark=0.0):
        a, b = np.asarray(a, float), np.asarray(b, float)
        side, top, f = frame_of(b - a)
        size = np.linalg.norm(b - a)
        r2 = r if r2 is None else r2
        spin = self.rng.random() * TAU
        lump = [1 + self.rng.uniform(-wobble, wobble) for _ in range(sides)]
        rings = []

        def ring(t, k, push=0.0):
            rad = lerp(r, r2, t) * k
            mid = a + f * (size * t + push) + top * bow * 4 * t * (1 - t)
            return [mid + (side * math.cos(spin + TAU * j / sides) + top * math.sin(spin + TAU * j / sides)) * rad * lump[j] for j in range(sides)]
        for i in range(segments + 1):
            t = i / segments
            if i == 0 and caps[0] and lip:
                rings += [ring(t, 0.86), ring(t, 1, lip)]
            elif i == segments and caps[1] and lip:
                rings += [ring(t, 1, -lip), ring(t, 0.86)]
            else:
                rings.append(ring(t, 1 + self.rng.uniform(-wobble, wobble) * 0.5))
        rings = [r_[::-1] for r_ in rings]
        self.rings(rings, m, caps=caps, cap_m=cap_m, faces_per_side=[list(range(sides))], dark=dark)

    def tube(self, path, r, m='rope', sides=6, closed=False, caps=False, skew=0.0, dark=0.0):
        path = [np.asarray(p, float) for p in path]
        n = len(path)
        rings, length, run = [], [], 0.0
        for i, p in enumerate(path):
            before, after = path[(i - 1) % n] if closed or i else p, path[(i + 1) % n] if closed or i < n - 1 else p
            side, top, _ = frame_of(after - before)
            if i:
                run += float(np.linalg.norm(p - path[i - 1]))
            length.append(run)
            rad = r(i / max(1, n - 1)) if callable(r) else r
            rings.append([p + (side * math.cos(-TAU * j / sides) + top * math.sin(-TAU * j / sides)) * rad for j in range(sides)])
        if closed:
            rings.append(rings[0])
            length.append(run + float(np.linalg.norm(path[0] - path[-1])))
        if not skew:
            self.rings(rings, m, caps=(caps, caps), faces_per_side=[list(range(sides))], length=length, dark=dark)
            return
        rad = r if not callable(r) else r(0.5)
        k = sides
        verts = np.concatenate(rings)
        around = TAU * rad / k
        faces, uvs = [], []
        for i in range(len(rings) - 1):
            for j in range(k):
                faces.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
                uvs.append([(q * around * 2 + s * skew, s * 0.8) for q, s in ((j, length[i]), (j + 1, length[i]), (j + 1, length[i + 1]), (j, length[i + 1]))])
        self.emit(verts, faces, uvs, m, dark)

    def rope(self, path, r=0.05, m='thatch', lobes=3, turn=0.55, step=None, dark=0.0):
        path = resample(path, step or r * 1.5)
        n, k = len(path), lobes * 2
        rings, run, length = [], 0.0, []
        for i, p in enumerate(path):
            side, top, _ = frame_of(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
            if i:
                run += float(np.linalg.norm(p - path[i - 1]))
            length.append(run)
            spin = run / r * turn
            ring = []
            for j in range(k):
                a = -(TAU * j / k) + spin
                q = r * (1.12 if j % 2 == 0 else 0.72)
                ring.append(p + (side * math.cos(a) + top * math.sin(a)) * q)
            rings.append(ring)
        self.rings(rings, m, caps=(False, False), faces_per_side=[list(range(k))], length=length, dark=dark)

    def lashing(self, center, axis, w, h, turns=4, r=0.022, m='thatch', up=(0, 1, 0)):
        side, top, f = frame_of(axis, up)
        c = np.asarray(center, float)
        n = 3 if turns > 3 else 2
        step = turns * r * 1.95 / n
        tilt = self.rng.uniform(-0.07, 0.07)
        rows = 2 * n + 1
        verts, shade, runs = [], [], []
        for i in range(rows):
            lift = r * (1.5 if i % 2 else 0.35)
            x, y = w / 2 + lift, h / 2 + lift
            e = min(x, y) * 0.36
            loop = [(x - e, -y), (x, -y + e), (x, y - e), (x - e, y), (-x + e, y), (-x, y - e), (-x, -y + e), (-x + e, -y)]
            o = c + f * (i - (rows - 1) / 2) * step / 2
            verts += [o + side * a + top * b + f * a * tilt for a, b in loop]
            shade += [0.0 if i % 2 else 0.6] * 8
            runs.append([math.hypot(loop[(j + 1) % 8][0] - loop[j][0], loop[(j + 1) % 8][1] - loop[j][1]) for j in range(8)])
        around = np.concatenate([[0], np.cumsum(runs[1])])
        faces, uvs = [], []
        for i in range(rows - 1):
            for j in range(8):
                k = (j + 1) % 8
                faces.append(((i + 1) * 8 + j, (i + 1) * 8 + k, i * 8 + k, i * 8 + j))
                uvs.append([(q * step * 0.8 + around[s] * 0.9, around[s]) for q, s in ((i + 1, j), (i + 1, j + 1), (i, j + 1), (i, j))])
        self.emit(verts, faces, uvs, m, shade)

    def stone(self, size, m='rock_moss', chamfer=0.06, jitter=0.03, center=(0, 0, 0), basis=None, scale=1.0, dark=0.0, ends=True):
        sx, sy, sz = (v / 2 for v in size)
        e = min(chamfer, sx * 0.8, sy * 0.8, sz * 0.8)
        r = self.rng
        jig = lambda k=1.0: r.uniform(-jitter, jitter) * k
        corners = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
        shift = [(jig(), jig()) for _ in corners]
        low = [(a * sx + d[0], -sy, b * sz + d[1]) for (a, b), d in zip(corners, shift)]
        mid = [(a * sx + d[0], sy - e + jig(0.6), b * sz + d[1]) for (a, b), d in zip(corners, shift)]
        top = [(a * (sx - e) + jig(0.5), sy + jig(0.6), b * (sz - e) + jig(0.5)) for a, b in corners]
        v = np.array(low + mid + top)
        if basis is not None:
            v = v @ np.asarray(basis, float).T
        v = v + np.asarray(center, float)
        faces = [(8, 9, 10, 11)]
        for k in range(4):
            n = (k + 1) % 4
            faces.append((4 + k, 4 + n, 8 + n, 8 + k))
            if ends or k in (1, 3):
                faces.append((k, n, 4 + n, 4 + k))
        self.raw(v, faces, m, scale, dark=dark)

    def solid(self, verts, faces, m='cliff', dark=0.0):
        self.emit(verts, faces, [[(0.0, 0.0)] * len(f) for f in faces], m, dark)

    def slab(self, outline, thickness, m='planks_dark', bevel=0.02, basis=None, origin=(0, 0, 0), grain='x', wobble=0.0, back=True, dark=0.0, side_m=None):
        pts = np.asarray(outline, float)
        if wobble:
            pts = pts + np.array([[self.rng.uniform(-wobble, wobble), self.rng.uniform(-wobble, wobble)] for _ in pts])
        area = 0.5 * float(np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]))
        if area < 0:
            pts = pts[::-1]
        n = len(pts)
        before, after = np.roll(pts, 1, 0), np.roll(pts, -1, 0)
        d1, d2 = pts - before, after - pts
        d1 /= np.linalg.norm(d1, axis=1)[:, None] + 1e-9
        d2 /= np.linalg.norm(d2, axis=1)[:, None] + 1e-9
        n1, n2 = np.stack([-d1[:, 1], d1[:, 0]], 1), np.stack([-d2[:, 1], d2[:, 0]], 1)
        mid = n1 + n2
        mid /= np.maximum(0.6, np.sum(mid * n1, 1))[:, None]
        inner = pts + mid * bevel
        b = np.eye(3) if basis is None else np.asarray(basis, float)
        o = np.asarray(origin, float)

        def lift(flat, z):
            return np.array([o + b[:, 0] * x + b[:, 1] * y + b[:, 2] * z for x, y in flat])
        t = thickness / 2
        layers = [lift(inner, t), lift(pts, t - bevel), lift(pts, -t + bevel), lift(inner, -t)]
        verts = np.concatenate(layers)
        axis = 0 if grain == 'x' else 1
        span = float(np.ptp(pts[:, 1 - axis])) + 1e-3
        low = float(pts[:, 1 - axis].min())
        uv = self.grain(m, span)
        flat = [uv(float(p[axis]), float(p[1 - axis] - low)) for p in inner]
        outer = [uv(float(p[axis]), float(p[1 - axis] - low)) for p in pts]
        tris = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in inner]])
        fixed = []
        for tri in tris:
            a_, b_, c_ = (inner[i] for i in tri)
            cross = (b_[0] - a_[0]) * (c_[1] - a_[1]) - (b_[1] - a_[1]) * (c_[0] - a_[0])
            if abs(cross) > 1e-9:
                fixed.append(tuple(tri) if cross > 0 else tuple(reversed(tri)))
        faces, uvs = [], []
        for tri in fixed:
            faces.append(tri)
            uvs.append([flat[i] for i in tri])
            if back:
                rev = tuple(3 * n + i for i in reversed(tri))
                faces.append(rev)
                uvs.append([flat[i - 3 * n] for i in rev])
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(pts, -1, 0) - pts, axis=1))])
        edge = self.grain(side_m or m, thickness)
        for i in range(n):
            j = (i + 1) % n
            for k in range(3 if back else 2):
                faces.append((k * n + j, k * n + i, (k + 1) * n + i, (k + 1) * n + j))
                if k == 1:
                    uvs.append([edge(run[i + 1], bevel), edge(run[i], bevel), edge(run[i], thickness - bevel), edge(run[i + 1], thickness - bevel)])
                else:
                    top, low_ = (flat, outer) if k == 0 else (outer, flat)
                    uvs.append([top[j], top[i], low_[i], low_[j]])
        self.emit(verts, faces, uvs, m, dark)

    def block(self, size, m='cliff', chamfer=0.06, jitter=0.03, center=(0, 0, 0), basis=None, bottom=True, scale=1.0, dark=0.0):
        sx, sy, sz = (v / 2 for v in size)
        c = min(chamfer, sx * 0.8, sy * 0.8, sz * 0.8)
        r = self.rng
        verts, index = [], {}
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    j = [r.uniform(-jitter, jitter) for _ in range(3)]
                    for axis in range(3):
                        p = [x * (sx - (0 if axis == 0 else c)), y * (sy - (0 if axis == 1 else c)), z * (sz - (0 if axis == 2 else c))]
                        index[(x, y, z, axis)] = len(verts)
                        verts.append([p[k] + j[k] for k in range(3)])
        i = lambda x, y, z, a: index[(x, y, z, a)]
        faces = []
        for s in (-1, 1):
            quads = [
                [i(s, -1, -1, 0), i(s, 1, -1, 0), i(s, 1, 1, 0), i(s, -1, 1, 0)],
                [i(-1, s, -1, 1), i(-1, s, 1, 1), i(1, s, 1, 1), i(1, s, -1, 1)],
                [i(-1, -1, s, 2), i(1, -1, s, 2), i(1, 1, s, 2), i(-1, 1, s, 2)],
            ]
            faces += [q if s > 0 else q[::-1] for q in quads]
        for s in (-1, 1):
            for t in (-1, 1):
                a = [i(s, t, -1, 0), i(s, t, -1, 1), i(s, t, 1, 1), i(s, t, 1, 0)]
                b = [i(s, -1, t, 0), i(s, 1, t, 0), i(s, 1, t, 2), i(s, -1, t, 2)]
                d = [i(-1, s, t, 1), i(-1, s, t, 2), i(1, s, t, 2), i(1, s, t, 1)]
                faces += [a if s * t > 0 else a[::-1], b if s * t > 0 else b[::-1], d if s * t > 0 else d[::-1]]
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    tri = [i(x, y, z, 0), i(x, y, z, 1), i(x, y, z, 2)]
                    faces.append(tri if x * y * z > 0 else tri[::-1])
        v = np.array(verts)
        if basis is not None:
            v = v @ np.asarray(basis, float).T
        v = v + np.asarray(center, float)
        if not bottom:
            faces = [f for k, f in enumerate(faces) if k != 1]
        self.raw(v, faces, m, scale, dark=dark)

    def boulder(self, r, m='cliff', sub=2, squash=(1, 0.8, 1), rough=0.28, center=(0, 0, 0), seed=None, flat=0.0, scale=1.0, dark=0.0):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        bm.verts.ensure_lookup_table()
        v = np.array([p.co[:] for p in bm.verts])
        faces = [tuple(p.index for p in f.verts) for f in bm.faces]
        bm.free()
        s = self.rng.random() * 90 if seed is None else seed
        out = []
        for p in v:
            q = Vector(p)
            cell = noise.cell(q * 1.6 + Vector((s, s, s)))
            d = 1 + rough * (noise.fractal(q * 1.1 + Vector((s, -s, s * 0.5)), 1.0, 2.0, 3) + (cell - 0.5) * 0.5)
            w = np.array(p) * d
            w = np.array([w[0] * squash[0], w[2] * squash[1], w[1] * squash[2]])
            if flat and w[1] > flat:
                w[1] = flat + (w[1] - flat) * 0.25
            out.append(w * r)
        verts = np.array(out) + np.asarray(center, float)
        self.raw(verts, [f[::-1] for f in faces], m, scale, dark=dark)

    def lathe(self, profile, m='metal_black', sides=12, center=(0, 0, 0), squash=1.0, dark=0.0):
        c = np.asarray(center, float)
        rings, length, run, last = [], [], 0.0, None
        for r, y in profile:
            r = max(r, 0.0015)
            if last:
                run += math.hypot(r - last[0], y - last[1])
            last = (r, y)
            length.append(run)
            rings.append([c + np.array([r * math.cos(-TAU * j / sides), y, r * math.sin(-TAU * j / sides) * squash]) for j in range(sides)])
        if profile[-1][1] < profile[0][1]:
            rings = [r_[::-1] for r_ in rings]
        ends = (profile[0][0] > 0.004, profile[-1][0] > 0.004)
        self.rings(rings, m, caps=ends, faces_per_side=[list(range(sides))], length=length, dark=dark)

    def sheet(self, grid, m, uv=None, flip=False, dark=None, scale=1.0, keep=None):
        g = np.asarray(grid, float)
        rows, cols = g.shape[:2]
        verts = g.reshape(-1, 3)
        faces = []
        for i in range(rows - 1):
            for j in range(cols - 1):
                if keep is not None and not keep[i][j]:
                    continue
                a = i * cols + j
                face = (a, a + 1, a + cols + 1, a + cols)
                faces.append(face[::-1] if flip else face)
        shade = 0.0 if dark is None else np.asarray(dark, float).ravel().tolist()
        if uv is None:
            self.raw(verts, faces, m, scale, dark=shade)
        else:
            flat = np.asarray(uv, float).reshape(-1, 2)
            self.emit(verts, faces, [[tuple(flat[i]) for i in f] for f in faces], m, shade)

    def ribbon(self, left, right, m, uv=None, dark=0.0):
        verts = np.concatenate([np.asarray(left, float), np.asarray(right, float)])
        n = len(left)
        faces = [(i + n, i + n + 1, i + 1, i) for i in range(n - 1)]
        if uv is None:
            uv = [(p[0], -p[2]) for p in verts]
        self.emit(verts, faces, [[uv[i] for i in f] for f in faces], m, dark)

    def patch(self, points, m, y=None, uv=None, dark=0.0):
        pts = np.asarray(points, float)
        flat = [Vector((p[0], -p[2], 0)) for p in pts]
        area = sum(flat[i].x * flat[(i + 1) % len(flat)].y - flat[(i + 1) % len(flat)].x * flat[i].y for i in range(len(flat)))
        faces = []
        for tri in tessellate_polygon([flat]):
            a, b, c = (flat[i] for i in tri)
            cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
            if abs(cross) > 1e-9:
                faces.append(tuple(tri) if cross > 0 else tuple(reversed(tri)))
        del area
        uv = uv or [(p[0], -p[2]) for p in pts]
        self.emit(pts, faces, [[uv[i] for i in f] for f in faces], m, dark)

    def object(self):
        me = bpy.data.meshes.new(self.name)
        co = np.concatenate(self.co)
        loops = np.array(self.loops, 'i4')
        sizes = np.array(self.sizes, 'i4')
        starts = np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype('i4')
        me.vertices.add(len(co))
        me.vertices.foreach_set('co', np.stack([co[:, 0], -co[:, 2], co[:, 1]], 1).astype('f4').ravel())
        me.loops.add(len(loops))
        me.loops.foreach_set('vertex_index', loops)
        me.polygons.add(len(sizes))
        me.polygons.foreach_set('loop_start', starts)
        me.polygons.foreach_set('loop_total', sizes)
        me.polygons.foreach_set('material_index', np.array(self.mat, 'i4'))
        me.polygons.foreach_set('use_smooth', np.ones(len(sizes), bool))
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', np.array(self.uv, 'f4').ravel())
        dark = me.attributes.new('escuro', 'FLOAT', 'CORNER')
        dark.data.foreach_set('value', np.array(self.dark, 'f4'))
        for name in self.names:
            me.materials.append(mat(name))
        me.update(calc_edges=True)
        normals = corner_normals(np.stack([co[:, 0], -co[:, 2], co[:, 1]], 1), loops, sizes, starts)
        me.normals_split_custom_set(normals.tolist())
        me.update()
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def corner_normals(co, loops, sizes, starts):
    face_of = np.repeat(np.arange(len(sizes)), sizes)
    p = co[loops]
    follow = np.arange(len(loops)) + 1
    ends = starts + sizes - 1
    follow[ends] = starts
    q = co[loops[follow]]
    base = co[loops[starts]][face_of]
    cross = np.cross(p - base, q - base)
    area = np.stack([np.bincount(face_of, cross[:, k], len(sizes)) for k in range(3)], 1)
    size = np.linalg.norm(area, axis=1) + 1e-14
    normal = area / size[:, None]
    order = np.argsort(loops, kind='stable')
    vert = loops[order]
    first = np.concatenate([[True], vert[1:] != vert[:-1]])
    group = np.cumsum(first) - 1
    begin = np.nonzero(first)[0]
    count = np.diff(np.concatenate([begin, [len(vert)]]))
    own = np.arange(len(vert))
    reps = count[group]
    a = np.repeat(own, reps)
    offset = np.arange(len(a)) - np.repeat(np.concatenate([[0], np.cumsum(reps)[:-1]]), reps)
    b = begin[group[a]] + offset
    fa, fb = face_of[order[a]], face_of[order[b]]
    near = np.einsum('ij,ij->i', normal[fa], normal[fb]) > SMOOTH
    weight = np.where(near, size[fb], 0)
    out = np.stack([np.bincount(a, weight * normal[fb][:, k], len(vert)) for k in range(3)], 1)
    out /= np.linalg.norm(out, axis=1)[:, None] + 1e-14
    result = np.empty_like(out)
    result[order] = out
    return result


def resample(path, step):
    p = np.asarray(path, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    n = max(2, int(round(d[-1] / step)) + 1)
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, p[:, k]) for k in range(3)], 1)


def sag(a, b, drop, n=8):
    a, b = np.asarray(a, float), np.asarray(b, float)
    return [a + (b - a) * t - np.array([0, drop * 4 * t * (1 - t), 0]) for t in np.linspace(0, 1, n + 1)]


def arc(center, radius, start, end, n, plane='xy'):
    out = []
    for a in np.linspace(start, end, n + 1):
        x, y = radius * math.cos(a), radius * math.sin(a)
        out.append((center[0] + x, center[1] + y, center[2]) if plane == 'xy' else (center[0], center[1] + y, center[2] + x))
    return out


def curl(turns=1.6, size=1.0, thick=0.2, n=26, tail=0.5, tight=0.16):
    outer, inner = [], []
    for i in range(n + 1):
        t = i / n
        a = t * turns * TAU
        r = size * (1 - t) ** 0.85 * 0.5 + size * tight * 0.35
        w = thick * size * (1 - 0.55 * t)
        x, y = math.cos(a), math.sin(a)
        outer.append((x * (r + w / 2), y * (r + w / 2)))
        inner.append((x * max(r - w / 2, 0.012 * size), y * max(r - w / 2, 0.012 * size)))
    return outer + inner[::-1]


def straw(c, upper, lower, thick=0.16, m='thatch', jag=0.12, bulge=0.06, closed=False, drop=None, under=True, dark=0.0, seed=0, steps=2, teeth=False):
    up, low = np.asarray(upper, float), np.asarray(lower, float)
    r = random.Random(seed)
    n = len(up)
    fall = low - up
    size = np.linalg.norm(fall, axis=1)[:, None] + 1e-9
    way = fall / size
    along = np.roll(up, -1, 0) - np.roll(up, 1, 0)
    if not closed:
        along[0], along[-1] = up[1] - up[0], up[-1] - up[-2]
    out = np.cross(along, way)
    out /= np.linalg.norm(out, axis=1)[:, None] + 1e-9
    if out[:, 1].mean() < 0:
        out = -out
    tips = np.array([[(r.uniform(0.75, 1.1) if i % 2 else r.uniform(-0.3, -0.1)) * jag if teeth else r.uniform(-0.35, 1.0) * jag] for i in range(n)])
    rows = []
    for i in range(steps + 1):
        t = i / steps
        lift = bulge * math.sin(math.pi * min(1.0, t * 0.9)) + thick * 0.35 * t
        rows.append(up + fall * t + out * lift + (way * tips if i == steps else 0))
    edge = rows[-1] - out * thick * 0.55 - way * 0.02
    rows.append(edge)
    if under:
        rows.append(up + fall * 0.55 - out * thick * 0.75)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(low, axis=0), axis=1))])
    last = run[-1] + float(np.linalg.norm(low[0] - low[-1]))
    verts = np.concatenate(rows)
    uv = c.grain(m, 0.5)
    faces, uvs, shade = [], [], []
    down = [0.0]
    for a, b in zip(rows[:-1], rows[1:]):
        down.append(down[-1] + float(np.linalg.norm(b - a, axis=1).mean()))
    count = len(rows)
    tone = [0.42] + [0.0] * (steps - 1) + [0.0, 0.35] + ([0.75] if under else [])
    tone = [min(0.95, k + dark) for k in tone]
    flip = np.dot(np.cross(along[0], way[0]), out[0]) < 0
    for i in range(count - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            q = (i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j)
            s0, s1 = run[j], run[k] if k else last
            t = [uv(down[i], s0), uv(down[i], s1), uv(down[i + 1], s1), uv(down[i + 1], s0)]
            if flip:
                q, t = q[::-1], t[::-1]
            faces.append(q)
            uvs.append(t)
    for i in range(count):
        shade += [tone[i]] * n
    c.emit(verts, faces, uvs, m, shade)


def pod(half=0.0, radius=3.0, corner=2.0, wide=1.0, n=28, spin=0.0):
    out = []
    for i in range(n):
        a = spin + TAU * i / n
        cs, sn = math.cos(a), math.sin(a)
        q = (abs(cs) ** corner + abs(sn) ** corner) ** (-1 / corner)
        x, z = cs * q * radius, sn * q * radius * wide
        x += half * max(-1.0, min(1.0, cs * 2.2))
        out.append((x, z))
    return out


def cloth(c, grid, m, thick=0.02, back=None, dark=None, uv_scale=1.0):
    g = np.asarray(grid, float)
    du = np.gradient(g, axis=0)
    dv = np.gradient(g, axis=1)
    n = np.cross(dv, du)
    n /= np.linalg.norm(n, axis=2)[:, :, None] + 1e-9
    a, b = g + n * thick / 2, g - n * thick / 2
    su = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))])
    sv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2).mean(0))])
    uv = np.stack(np.meshgrid(sv, -su), -1) * uv_scale
    c.sheet(a, m, uv, dark=dark)
    c.sheet(b, back or m, uv, flip=True, dark=dark)
    rim = lambda p, q: c.sheet(np.stack([p, q], 0), m)
    rim(b[0], a[0])
    rim(a[-1], b[-1])
    rim(a[:, 0], b[:, 0])
    rim(b[:, -1], a[:, -1])


def disc(c, at, normal, r, m, sides=14, thick=0.02, up=(0, 1, 0)):
    side, top, f = frame_of(normal, up)
    at = np.asarray(at, float)
    ring = lambda q, d: [at + (side * math.cos(-TAU * j / sides) + top * math.sin(-TAU * j / sides)) * q + f * d for j in range(sides)]
    c.rings([ring(r, 0), ring(r, thick * 0.7), ring(r * 0.94, thick)], m, caps=(False, True), faces_per_side=[list(range(sides))])


def smooth(path, step=0.3, closed=False):
    p = [np.asarray(q, float) for q in path]
    n = len(p)
    out = []
    for i in range(n if closed else n - 1):
        a, b = p[(i - 1) % n] if closed or i else p[i], p[i]
        d, e = p[(i + 1) % n], p[(i + 2) % n] if closed or i < n - 2 else p[min(i + 1, n - 1)]
        k = max(1, int(np.linalg.norm(d - b) / step))
        for j in range(k):
            t = j / k
            out.append(0.5 * ((2 * b) + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
    if not closed:
        out.append(p[-1])
    return out
