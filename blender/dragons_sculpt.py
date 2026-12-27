import heapq
import numpy as np
from life_shape import ZONE, unit
from dragons_shape import flow


def melt(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def carve(a, b, k):
    return -melt(-a, b, k)


def rows(p, table, power=2.0):
    table = np.asarray(table, float)
    order = np.argsort(table[:, 0])
    table = table[order]
    z = np.clip(p[:, 2], table[0, 0], table[-1, 0])
    yc, w, up, dn = (hermite(z, table[:, 0], table[:, i]) for i in range(1, 5))
    dy = p[:, 1] - yc
    h = np.where(dy > 0, up, dn)
    x, y = np.abs(p[:, 0]) / w, np.abs(dy) / h
    k = np.maximum((x ** power + y ** power) ** (1 / power), 1e-6)
    size = np.hypot(p[:, 0], dy)
    body = np.where(k > 0.02, size * (1 - 1 / k), -np.minimum(w, h))
    return np.where(p[:, 2] != z, np.hypot(np.maximum(body, 0), p[:, 2] - z) + np.minimum(body, 0) * 0, body)


def hermite(v, xs, ys):
    slope = np.gradient(ys, xs)
    i = np.clip(np.searchsorted(xs, v, 'right') - 1, 0, len(xs) - 2)
    wide = xs[i + 1] - xs[i]
    t = (v - xs[i]) / wide
    return ys[i] * (1 + 2 * t) * (1 - t) ** 2 + slope[i] * wide * t * (1 - t) ** 2 + ys[i + 1] * t * t * (3 - 2 * t) + slope[i + 1] * wide * t * t * (t - 1)


def rope(p, path, radii, fine=4, flat=(1, 1, 1)):
    path, radii = np.asarray(path, float), np.asarray(radii, float)
    count = (len(path) - 1) * fine + 1
    path = flow(path, count)
    radii = np.interp(np.linspace(0, 1, count), np.linspace(0, 1, len(radii)), radii)
    flat = np.asarray(flat, float)
    q, line = p / flat, path / flat
    best = np.full(len(p), np.inf)
    for a, b, r, s in zip(line[:-1], line[1:], radii[:-1], radii[1:]):
        way = b - a
        t = np.clip(((q - a) @ way) / max(way @ way, 1e-9), 0, 1)
        away = np.linalg.norm(q - a - t[:, None] * way, axis=1) - (r + (s - r) * t)
        best = np.minimum(best, away)
    return best


def blob(p, at, r, turn=None):
    q = p - np.asarray(at, float)
    if turn is not None:
        q = q @ turn
    r = np.asarray(r, float)
    a = np.linalg.norm(q / r, axis=1)
    b = np.maximum(np.linalg.norm(q / (r * r), axis=1), 1e-9)
    return np.where(a > 1e-6, a * (a - 1) / b, -r.min())


def around(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cx, sx, cz, sz = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def steps(*stops):
    out = [stops[0][0]]
    for (a, first), (b, last) in zip(stops[:-1], stops[1:]):
        count = max(1, int(round(2 * (b - a) / (first + last))))
        f = np.linspace(0, 1, count + 1)[1:]
        grown = first * f + (last - first) * f * f / 2
        out += list(a + (b - a) * grown / grown[-1])
    return np.array(out)


def mirrored(half):
    half = np.asarray(half, float) + (half[1] - half[0]) * 0.5
    return np.concatenate([-half[::-1], half])


def slope(f, p, e=0.004):
    out = np.zeros_like(p)
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        out[:, i] = f(p + d) - f(p - d)
    return out / (2 * e)


def nets(f, xs, ys, zs, relax=5, keep=0.5):
    nx, ny, nz = len(xs), len(ys), len(zs)
    grid = np.stack(np.meshgrid(xs, ys, zs, indexing='ij'), -1).reshape(-1, 3)
    v = f(grid).reshape(nx, ny, nz)
    solid = v < 0
    total = np.zeros((nx - 1, ny - 1, nz - 1, 3))
    count = np.zeros((nx - 1, ny - 1, nz - 1))
    lines = (xs, ys, zs)
    for axis in range(3):
        a = np.moveaxis(v, axis, 0)
        lo, hi = a[:-1], a[1:]
        cut = (lo < 0) != (hi < 0)
        t = np.where(cut, lo / np.where(cut, lo - hi, 1), 0)
        line = lines[axis]
        along = line[:-1].reshape(-1, 1, 1) + t * np.diff(line).reshape(-1, 1, 1)
        others = [i for i in range(3) if i != axis]
        for da in (0, 1):
            for db in (0, 1):
                sa = slice(da, a.shape[1] - 1 + da)
                sb = slice(db, a.shape[2] - 1 + db)
                c = cut[:, sa, sb]
                point = np.zeros(c.shape + (3,))
                point[..., axis] = along[:, sa, sb]
                point[..., others[0]] = lines[others[0]][sa].reshape(1, -1, 1)
                point[..., others[1]] = lines[others[1]][sb].reshape(1, 1, -1)
                point *= c[..., None]
                total += np.moveaxis(point, 0, axis)
                count += np.moveaxis(c, 0, axis)
    live = count > 0
    index = np.full(live.shape, -1)
    index[live] = np.arange(live.sum())
    points = total[live] / count[live][:, None]
    quads = []
    for axis in range(3):
        s = np.moveaxis(solid, axis, 0)
        cells = np.moveaxis(index, axis, 0)
        c = s[:-1, 1:-1, 1:-1] != s[1:, 1:-1, 1:-1]
        i, j, k = np.nonzero(c)
        a, b, d, e = cells[i, j, k], cells[i, j + 1, k], cells[i, j + 1, k + 1], cells[i, j, k + 1]
        out = s[:-1, 1:-1, 1:-1][c]
        if axis == 1:
            out = ~out
        quads.append(np.where(out[:, None], np.stack([a, b, d, e], 1), np.stack([a, e, d, b], 1)))
    quads = np.concatenate(quads)
    quads = quads[(quads >= 0).all(1)]
    edge = np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)])
    edge = np.concatenate([edge, edge[:, ::-1]])
    for _ in range(relax):
        total = np.zeros_like(points)
        many = np.zeros(len(points))
        np.add.at(total, edge[:, 0], points[edge[:, 1]])
        np.add.at(many, edge[:, 0], 1)
        move = total / np.maximum(many, 1)[:, None] - points
        n = unit(slope(f, points))
        points = points + (move - n * (move * n).sum(1, keepdims=True)) * keep
        for _ in range(2):
            g = slope(f, points)
            points = points - g * (f(points) / np.maximum((g * g).sum(1), 0.05))[:, None]
    normals = unit(slope(f, points))
    p = points[quads]
    n = normals[quads]
    one = np.linalg.norm(p[:, 0] - p[:, 2], axis=1) * (1.3 - (n[:, 0] * n[:, 2]).sum(1))
    two = np.linalg.norm(p[:, 1] - p[:, 3], axis=1) * (1.3 - (n[:, 1] * n[:, 3]).sum(1))
    faces = np.where((one <= two)[:, None, None], quads[:, [[0, 1, 2], [0, 2, 3]]], quads[:, [[1, 2, 3], [1, 3, 0]]]).reshape(-1, 3)
    tri = points[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    faces = np.where(((flat * normals[faces].mean(1)).sum(1) < 0)[:, None], faces[:, ::-1], faces)
    return points, faces, normals


def melted(points, faces, bones, near, rounds=3, sharp=5.0):
    names = list(bones)
    raw = np.zeros((len(points), len(names)))
    for i, name in enumerate(names):
        for a, b, r in bones[name]:
            a, b = np.asarray(a, float), np.asarray(b, float)
            side = np.sign(a[0] + b[0])
            way = b - a
            t = np.clip(((points - a) @ way) / max(way @ way, 1e-9), 0, 1)
            away = np.linalg.norm(points - a - t[:, None] * way, axis=1) / r
            if side:
                away = np.where(points[:, 0] * side < -0.02, 9.0, away)
            raw[:, i] = np.maximum(raw[:, i], 1 / np.maximum(away, 0.05) ** sharp)
    raw /= raw.sum(1, keepdims=True)
    edge = np.concatenate([faces[:, [i, (i + 1) % 3]] for i in range(3)])
    edge = np.concatenate([edge, edge[:, ::-1]])
    many = np.zeros(len(points))
    np.add.at(many, edge[:, 0], 1)
    for _ in range(rounds):
        total = np.zeros_like(raw)
        np.add.at(total, edge[:, 0], raw[edge[:, 1]])
        raw = raw * 0.4 + total / many[:, None] * 0.6
    first = raw.argmax(1)
    pair = np.zeros((len(names), len(names)), bool)
    for i, name in enumerate(names):
        for other in near[name]:
            pair[i, names.index(other)] = pair[names.index(other), i] = True
    rest = np.where(pair[first], raw, 0)
    second = rest.argmax(1)
    row = np.arange(len(points))
    a, b = raw[row, first], rest[row, second]
    return [names[i] for i in first], [names[i] for i in second], a / np.maximum(a + b, 1e-9)


def set_in(beast, points, faces, normals, zone, first, second, weight, scale):
    piece = beast.add(points / scale, faces, zone if isinstance(zone, np.ndarray) else ZONE[zone] * np.ones(len(faces), int), 'body')
    index = beast.index
    piece.joints = np.array([[index[a], index[b]] for a, b in zip(first, second)])
    piece.weights = np.asarray(weight, float)
    piece.normals = normals.copy()
    tri = piece.points[piece.faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (flat * piece.normals[piece.faces].mean(1)).sum() < 0:
        piece.faces = piece.faces[:, ::-1]
    return piece


def thinned(points, faces, goal, care=None, long=0.02):
    keep = (points[faces][:, :, 0] > -1e-6).all(1)
    faces = faces[keep]
    goal = goal // 2
    seen = np.unique(faces)
    back = np.full(len(points), -1)
    back[seen] = np.arange(len(seen))
    points, faces = points[seen].copy(), back[faces]
    rim = np.abs(points[:, 0]) < 1e-6
    points[rim, 0] = 0
    care = np.ones(len(points)) if care is None else care(points)
    tri = points[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(flat, axis=1)
    n = flat / np.maximum(area, 1e-12)[:, None]
    plane = np.concatenate([n, -(n * tri[:, 0]).sum(1, keepdims=True)], 1)
    quad = plane[:, :, None] * plane[:, None, :] * area[:, None, None]
    q = np.zeros((len(points), 4, 4))
    for i in range(3):
        np.add.at(q, faces[:, i], quad)
    edges = {}
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            key = (u, v) if u < v else (v, u)
            edges[key] = edges.get(key, 0) + 1
    wall = np.array([0, 1.0, 0, 0])
    for (u, v), count in edges.items():
        if count == 1 and not (rim[u] and rim[v]):
            way = points[v] - points[u]
            size = np.linalg.norm(way)
            side = np.cross(way / max(size, 1e-9), n[0])
            side /= max(np.linalg.norm(side), 1e-9)
            pl = np.append(side, -side @ points[u])
            for w in (u, v):
                q[w] += np.outer(pl, pl) * size * 4
    around_ = [set() for _ in points]
    alive = [list(map(int, f)) for f in faces]
    for i, f in enumerate(alive):
        for v in f:
            around_[v].add(i)
    open_ = {v for key, count in edges.items() if count == 1 for v in key}
    stamp = [0] * len(points)

    q = [tuple(float(m[i][j]) * (1 if i == j else 2) for i in range(4) for j in range(i, 4)) for m in q]
    points = [tuple(map(float, p)) for p in points]
    care = [float(c) for c in care]
    rim = [bool(r) for r in rim]

    def price(u, v):
        a, b, qa, qb = points[u], points[v], q[u], q[v]
        middle = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
        fixed_u, fixed_v = u in open_ or rim[u], v in open_ or rim[v]
        if fixed_u and fixed_v:
            if rim[u] != rim[v] or ((u, v) not in edges and (v, u) not in edges):
                return None
            options = (a, b, middle) if rim[u] else (a, b)
        elif fixed_u:
            options = (a,)
        elif fixed_v:
            options = (b,)
        else:
            options = (a, b, middle)
        size = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
        extra = 1e-5 * size + long * 1e-3 * size * size
        weight = max(care[u], care[v])
        best = None
        m = [i + j for i, j in zip(qa, qb)]
        for p in options:
            x, y, z = p
            cost = (m[0] * x * x + m[1] * x * y + m[2] * x * z + m[3] * x + m[4] * y * y + m[5] * y * z + m[6] * y + m[7] * z * z + m[8] * z + m[9]) * weight + extra
            if best is None or cost < best[0]:
                best = (cost, p)
        return best

    heap = []
    for u, v in edges:
        found = price(u, v)
        if found:
            heapq.heappush(heap, (found[0], u, v, 0, 0, found[1]))
    count = len(alive)
    while count > goal and heap:
        cost, u, v, su, sv, spot = heapq.heappop(heap)
        if stamp[u] != su or stamp[v] != sv or not around_[u] or not around_[v]:
            continue
        shared = around_[u] & around_[v]
        ring_u = {w for i in around_[u] for w in alive[i]} - {u, v}
        ring_v = {w for i in around_[v] for w in alive[i]} - {u, v}
        if len(ring_u & ring_v) != len(shared):
            continue
        bad = False
        for i in (around_[u] | around_[v]) - shared:
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = (points[w] for w in alive[i])
            (dx, dy, dz), (ex, ey, ez), (fx, fy, fz) = (spot if w in (u, v) else points[w] for w in alive[i])
            px, py, pz, rx, ry, rz = bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az
            nx, ny, nz = py * rz - pz * ry, pz * rx - px * rz, px * ry - py * rx
            px, py, pz, rx, ry, rz = ex - dx, ey - dy, ez - dz, fx - dx, fy - dy, fz - dz
            mx, my, mz = py * rz - pz * ry, pz * rx - px * rz, px * ry - py * rx
            size = (mx * mx + my * my + mz * mz) ** 0.5
            sides = max(px * px + py * py + pz * pz, rx * rx + ry * ry + rz * rz, (rx - px) ** 2 + (ry - py) ** 2 + (rz - pz) ** 2)
            if size < 1e-7 or nx * mx + ny * my + nz * mz < 0.3 * (nx * nx + ny * ny + nz * nz) ** 0.5 * size or size / sides < 0.12:
                bad = True
                break
        if bad:
            continue
        points[u] = spot
        q[u] = tuple(i + j for i, j in zip(q[u], q[v]))
        care[u] = max(care[u], care[v])
        rim[u] = rim[u] or rim[v]
        if v in open_:
            open_.add(u)
        for i in shared:
            for w in alive[i]:
                around_[w].discard(i)
            alive[i] = None
            count -= 1
        for i in list(around_[v]):
            alive[i] = [u if w == v else w for w in alive[i]]
            around_[u].add(i)
        around_[v] = set()
        stamp[u] += 1
        stamp[v] += 1
        ring = {w for i in around_[u] for w in alive[i]} - {u}
        for w in ring:
            edges[(u, w) if u < w else (w, u)] = 1
            found = price(u, w)
            if found:
                heapq.heappush(heap, (found[0], u, w, stamp[u], stamp[w], found[1]))
    points, rim = np.array(points), np.array(rim)
    faces = np.array([f for f in alive if f is not None])
    seen = np.unique(faces)
    back = np.full(len(points), -1)
    back[seen] = np.arange(len(seen))
    points, faces, rim = points[seen], back[faces], rim[seen]
    other = np.arange(len(points)) + len(points)
    other[rim] = np.nonzero(rim)[0]
    seen = np.unique(np.concatenate([np.arange(len(points)), other]))
    both = np.vstack([points, points * (-1, 1, 1)])
    back = np.full(len(both), -1)
    back[seen] = np.arange(len(seen))
    return both[seen], back[np.vstack([faces, other[faces][:, ::-1]])]


def seated(f, points, faces, rounds=2):
    edge = np.concatenate([faces[:, [i, (i + 1) % 3]] for i in range(3)])
    edge = np.concatenate([edge, edge[:, ::-1]])
    for turn in range(rounds):
        total = np.zeros_like(points)
        many = np.zeros(len(points))
        np.add.at(total, edge[:, 0], points[edge[:, 1]])
        np.add.at(many, edge[:, 0], 1)
        n = unit(slope(f, points))
        move = total / np.maximum(many, 1)[:, None] - points
        move -= n * (move * n).sum(1, keepdims=True)
        move[np.abs(points[:, 0]) < 1e-6, 0] = 0
        points = points + move * 0.25
        for _ in range(2):
            g = slope(f, points)
            points = points - g * (f(points) / np.maximum((g * g).sum(1), 0.05))[:, None]
    return points, unit(slope(f, points))


def sculpted(f, grid, goal, care=None, relax=4):
    points, faces, _ = nets(f, *grid, relax)
    points[np.abs(points[:, 0]) < 1e-3, 0] = 0
    points, faces = thinned(points, faces, goal, care)
    points, normals = seated(f, points, faces)
    tri = points[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    faces = np.where(((flat * normals[faces].mean(1)).sum(1) < 0)[:, None], faces[:, ::-1], faces)
    return points, faces, normals
