import math
import numpy as np
from life_shape import TAU, ZONE, Beast, rays, unit

SIDES = ((1, 'R'), (-1, 'L'))


def rig(*rows):
    out, index = [], {}
    for name, parent, *at in rows:
        for s, side in (SIDES if '?' in name else ((1, ''),)):
            own = name.replace('?', side)
            index[own] = len(out)
            out.append([own, index[parent.replace('?', side)] if parent else -1, round(at[0] * s, 4), round(at[1], 4), round(at[2], 4)])
    return out


def at(s, *p):
    return np.array((p[0] * s, p[1], p[2]), float)


def ramp(a, c, v):
    v = min(1, max(0, (v - a) / (c - a)))
    return v * v * (3 - 2 * v)


def table(xs, *columns):
    return lambda v: np.array([np.interp(v, xs, column) for column in columns])


def flow(points, count, closed=False):
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, count)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for v in np.linspace(0, len(p) - 1, count):
        i = min(int(v), len(p) - 2)
        t = v - i
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


class Drake(Beast):
    def pick(self, count, least=4, share=0.5):
        if not self.level:
            return list(range(count))
        return sorted(set(np.round(np.linspace(0, count - 1, max(least, int(round(count * share))))).astype(int).tolist()))

    def trunk(self, path, sizes, zone, tie, share, n=14, ups=None, power=2.0, caps=(True, True), under=1.0, wobble=None):
        path, sizes = np.asarray(path, float), np.asarray(sizes, float)
        way = unit(np.gradient(path, axis=0))
        a = np.linspace(0, TAU, self.few(n, 6), endpoint=False)
        c, s = np.cos(a), np.sin(a)
        if power != 2.0:
            k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
            c, s = c * k, s * k
        flat = np.where(s < 0, under, 1.0)
        rings = []
        for i in range(len(path)):
            ref = np.array((0, 1, 0), float) if ups is None else np.asarray(ups[i], float)
            up = unit(ref - way[i] * (ref @ way[i]))
            side = np.cross(way[i], up)
            swell = np.ones(len(a)) if wobble is None else wobble(i, a)
            rings.append(path[i] + (c * swell)[:, None] * side * sizes[i][0] + (s * swell * flat)[:, None] * up * sizes[i][1])
        return self.loft(rings, zone, tie, share, caps)

    def web(self, lead, trail, own, tie, zone, s=1, thick=0.016, camber=0.08, n=14, keep=None, bulge=None):
        a = np.linspace(0, TAU, self.few(n, 8), endpoint=False)
        columns = keep if self.level and keep else range(len(lead))
        rings = []
        for u in columns:
            p, q = np.asarray(lead[u], float), np.asarray(trail[u], float)
            ring = []
            for w in a:
                t = 0.5 - 0.5 * math.cos(w)
                spot = p + (q - p) * t
                spot[1] += math.sin(t * math.pi) * (camber if bulge is None else bulge[u]) + math.sin(w) * thick
                ring.append(at(s, *spot))
            rings.append(np.array(ring))
        return self.loft(rings, zone, tie, [own[u] for u in columns])

    def cord(self, path, radii, zone, tie, share=None, n=5, far=3, out=None, caps=(False, False), flat=1.0):
        p = np.asarray(path, float)
        r = np.broadcast_to(np.asarray(radii, float), len(p))
        way = unit(np.gradient(p, axis=0))
        ref = np.asarray(out, float) if out is not None else np.array((0, 1, 0) if abs(unit(p[-1] - p[0])[1]) < 0.8 else (0, 0, 1), float)
        n = far if self.level else n
        angle = np.linspace(0, TAU, n, endpoint=False) + math.pi / 2
        rings = []
        for i in range(len(p)):
            up = unit(ref - way[i] * (ref @ way[i]))
            side = np.cross(way[i], up)
            rings.append(p[i] + (np.cos(angle)[:, None] * side + np.sin(angle)[:, None] * up * flat) * r[i])
        return self.loft(rings, zone, tie, share, caps)

    def spar(self, lead, trail, own, tie, zone, s, start, end, r, camber=0.08, lift=0.004, steps=5, n=4, reach=0.985, bend=1.5):
        lead, trail = np.asarray(lead, float), np.asarray(trail, float)
        columns = np.arange(len(lead))
        run = np.linspace(0.03, reach, 3 if self.level else steps)
        spots, shares = [], []
        for t in run:
            u = start + (end - start) * min(1, t * bend) ** 0.8
            p, q = (np.array([np.interp(u, columns, side[:, i]) for i in range(3)]) for side in (lead, trail))
            spot = p + (q - p) * t
            spot[1] += math.sin(t * math.pi) * camber + lift
            spots.append(at(s, *spot))
            shares.append(float(np.interp(u, columns, own)))
        return self.cord(spots, np.linspace(r, r * 0.3, len(run)), zone, tie, shares, n=n)

    def frame(self, out, roll=0.0):
        out = unit(out)
        lat = unit(np.cross((0, 1, 0), out))
        up = np.cross(out, lat)
        if roll:
            c, s = math.cos(roll), math.sin(roll)
            lat, up = lat * c + up * s, up * c - lat * s
        return out, lat, up

    def orb(self, spot, r, out, tie='head', ball='bell', pupil='ink', tall=1.12, deep=0.62, hole=0.52, wide=0.8, spark=0.27, sparks=((0.34, 0.42),), roll=0.0, n=16, rim=None):
        spot = np.asarray(spot, float)
        out, lat, up = self.frame(out, roll)
        n = self.few(n, 8)
        stops = [0.0, hole * 0.55, hole, 0.95, 1.4, 1.9] if not self.level else [0.0, hole, 1.1, 1.8]
        zones_at = [pupil if q < hole + 1e-6 else (rim if rim and q > 1.3 else ball) for q in stops[1:]]
        a = np.linspace(0, TAU, n, endpoint=False)
        points = [spot + out * r * deep]
        for q in stops[1:]:
            k = wide if q <= hole + 1e-6 else 1.0
            points += list(spot + (np.cos(a)[:, None] * lat * k + np.sin(a)[:, None] * up * tall) * math.sin(q) * r + out * math.cos(q) * r * deep)
        faces, zones = [], []
        for j in range(n):
            faces.append((0, 1 + j, 1 + (j + 1) % n))
            zones.append(ZONE[zones_at[0]])
        for i in range(1, len(stops) - 1):
            p, q = 1 + (i - 1) * n, 1 + i * n
            for j in range(n):
                j2 = (j + 1) % n
                faces += [(p + j, q + j, q + j2), (p + j, q + j2, p + j2)]
                zones += [ZONE[zones_at[i]]] * 2
        piece = self.add(points, faces, np.array(zones), tie)
        flat = np.cross(piece.points[piece.faces[0][1]] - piece.points[piece.faces[0][0]], piece.points[piece.faces[0][2]] - piece.points[piece.faces[0][0]])
        if flat @ out < 0:
            piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
        if spark and not self.level:
            for x, y in sparks:
                ahead = 1.0 if lat[2] < 0 else -1.0
                mid = spot + (lat * x * ahead + up * y * tall) * r + out * r * deep * math.sqrt(max(0.05, 1 - x * x - y * y)) * 1.02
                self.dot(mid, r * spark, out, 'white', tie, mid - out * r * 0.35)
        return spot, out, lat, up

    def lid(self, spot, r, out, zone='fur', tie='head', tall=1.12, deep=0.62, rest=46, shut=-16, top=82, puff=1.1, span=82, roll=0.0, tilt=0.0, n=9, rows=4, low=False):
        out, lat, up = self.frame(out, roll)
        spot = np.asarray(spot, float)
        n, rows = (n, rows) if not self.level else (6, 2)
        sign = -1.0 if low else 1.0
        ahead = 1.0 if lat[2] < 0 else -1.0
        lam = np.radians(np.linspace(-span, span, n))

        def sheet(edge):
            points = []
            for i in range(rows + 1):
                f = i / rows
                for q in lam:
                    end = edge + tilt * math.sin(q) * ahead
                    beta = math.radians(top + (end - top) * f) * sign
                    k = puff if i < rows else puff * 0.97
                    points.append(spot + (lat * math.cos(beta) * math.sin(q) + up * math.sin(beta) * tall) * r * k + out * math.cos(beta) * math.cos(q) * r * deep * k)
            f = edge
            for q in lam:
                end = edge + tilt * math.sin(q) * ahead
                beta = math.radians(end) * sign
                points.append(spot + (lat * math.cos(beta) * math.sin(q) + up * math.sin(beta) * tall) * r * 0.9 + out * math.cos(beta) * math.cos(q) * r * deep * 0.9)
            return np.array(points)

        points, closed = sheet(rest), sheet(shut)
        faces = []
        for i in range(rows + 1):
            for j in range(n - 1):
                a, b, c, d = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j
                faces += [(a, b, c), (a, c, d)]
        faces = np.array(faces)
        middle = points[faces[len(faces) // 4]].mean(0) - spot
        tri = points[faces[len(faces) // 4]]
        if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ middle < 0:
            faces = faces[:, ::-1]
        limit = 0.2265
        move = np.clip(closed - points, -limit, limit)
        piece = self.add(points, faces, zone, tie, shut=points + move)
        tri = piece.points[piece.faces[len(piece.faces) // 4]]
        if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ (tri.mean(0) - spot) < 0:
            piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
        return piece

    def curl(self, base, axis, start, r0, r1, turns, thick, zone, tie, slide=(0, 0, 0), steps=14, n=8, thin=0.35):
        axis, start = unit(axis), unit(start)
        side = np.cross(axis, start)
        base = np.asarray(base, float)
        middle = base - start * r0
        run = np.linspace(0, 1, 6 if self.level else steps)
        path = [middle + (start * math.cos(t * turns * TAU) + side * math.sin(t * turns * TAU)) * (r0 + (r1 - r0) * t) + np.asarray(slide, float) * t for t in run]
        return self.cord(path, [thick * (1 - (1 - thin) * t ** 1.3) if t < 1 else thick * 0.05 for t in run], zone, tie, n=n, far=4)

    def spike(self, spot, way, long, r, zone, tie, n=7, bend=(0, 0, 0)):
        spot, way = np.asarray(spot, float), unit(way)
        steps = (0, 0.45, 0.8, 1.0) if not self.level else (0, 1.0)
        path = [spot + way * long * t + np.asarray(bend, float) * t * t for t in steps]
        radii = [r * (1 - 0.86 * t ** 1.4) for t in steps]
        return self.tube(path, radii, zone, tie, n=n)

    def scute(self, spot, up, way, wide, long, tall, zone, tie, n=8):
        up = unit(up)
        way = unit(np.asarray(way, float) - up * (np.asarray(way, float) @ up))
        side = np.cross(way, up)
        spot = np.asarray(spot, float)
        n = self.few(n, 6)
        a = np.linspace(0, TAU, n, endpoint=False)
        rings = [spot + np.cos(a)[:, None] * side * wide * k + np.sin(a)[:, None] * way * long * k + up * (h * tall + 0.0) for k, h in ((1.02, -0.35), (1.0, 0.25), (0.72, 0.82), (0.3, 1.0))]
        return self.loft(rings, zone, tie, caps=(False, True))


def nest(pieces, reach, floor=0.42, strong=1.0, count=32, detail=128):
    points = np.concatenate([p.points for p in pieces])
    low, high = points.min(0), points.max(0)
    cell = float((high - low).max()) / detail
    size = np.ceil((high - low) / cell).astype(int) + 5
    full = np.zeros(size, bool)
    for piece in pieces:
        a, b, c = (piece.points[piece.faces[:, i]] for i in range(3))
        long = np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1))
        for step in np.unique(np.ceil(long / cell / 0.7).astype(int)):
            own = np.ceil(long / cell / 0.7).astype(int) == step
            m = max(1, min(int(step), 90))
            u, v = np.meshgrid(np.arange(m + 1), np.arange(m + 1), indexing='ij')
            keep = u + v <= m
            u, v = u[keep] / m, v[keep] / m
            spots = a[own][:, None] + (b[own] - a[own])[:, None] * u[None, :, None] + (c[own] - a[own])[:, None] * v[None, :, None]
            grid = ((spots.reshape(-1, 3) - low) / cell).astype(int) + 2
            full[grid[:, 0], grid[:, 1], grid[:, 2]] = True
    fan = rays(count)
    steps = max(4, int(reach / cell))
    for piece in pieces:
        n = piece.normals
        side = unit(np.cross(np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]), n))
        up = np.cross(n, side)
        way = fan[None, :, :1] * side[:, None] + fan[None, :, 1:2] * up[:, None] + fan[None, :, 2:] * n[:, None]
        start = piece.points + n * cell * 2.1
        dark = np.zeros((len(n), count))
        open_ = np.ones((len(n), count), bool)
        for q in range(steps):
            d = q * cell
            spots = ((start[:, None] + way * d - low) / cell).astype(int) + 2
            inside = ((spots >= 0) & (spots < size)).all(-1)
            spots = np.clip(spots, 0, size - 1)
            hit = full[spots[..., 0], spots[..., 1], spots[..., 2]] & inside & open_
            dark[hit] = (1 - q / steps) ** 0.7
            open_ &= ~hit
        piece.shade = np.maximum(floor, 1 - strong * dark.mean(1))
