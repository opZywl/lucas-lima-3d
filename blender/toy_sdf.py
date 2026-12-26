import math

import numpy as np

F = np.float32
TAU = math.tau


def vec(*v):
    return np.array(v, F)


def norm(*v):
    s = v[0] * v[0]
    for c in v[1:]:
        s = s + c * c
    return np.sqrt(s)


def at(p, x=0.0, y=0.0, z=0.0):
    return p[0] - F(x), p[1] - F(y), p[2] - F(z)


def rot(a, b, angle):
    c, s = F(math.cos(angle)), F(math.sin(angle))
    return a * c + b * s, b * c - a * s


def pitch(p, angle):
    y, z = rot(p[1], p[2], angle)
    return p[0], y, z


def yaw(p, angle):
    z, x = rot(p[2], p[0], angle)
    return x, p[1], z


def roll(p, angle):
    x, y = rot(p[0], p[1], angle)
    return x, y, p[2]


def both(p):
    return np.abs(p[0]), p[1], p[2]


def meet(a, b, r=0.0):
    if r <= 0:
        return np.maximum(a, b)
    r = F(r)
    return np.minimum(-r, np.maximum(a, b)) + norm(np.maximum(r + a, 0), np.maximum(r + b, 0))


def join(a, b, r=0.0):
    if r <= 0:
        return np.minimum(a, b)
    r = F(r)
    return np.maximum(r, np.minimum(a, b)) - norm(np.maximum(r - a, 0), np.maximum(r - b, 0))


def cut(a, b, r=0.0):
    return meet(a, -b, r)


def any_of(*shapes):
    out = shapes[0]
    for s in shapes[1:]:
        out = np.minimum(out, s)
    return out


def ball(p, r):
    return norm(*p) - F(r)


def egg(p, rx, ry, rz):
    k0 = norm(p[0] / F(rx), p[1] / F(ry), p[2] / F(rz))
    k1 = norm(p[0] / F(rx * rx), p[1] / F(ry * ry), p[2] / F(rz * rz))
    return k0 * (k0 - 1) / np.maximum(k1, F(1e-4))


def box(p, hx, hy, hz, r=0.0):
    x = np.abs(p[0]) - F(hx - r)
    y = np.abs(p[1]) - F(hy - r)
    z = np.abs(p[2]) - F(hz - r)
    return norm(np.maximum(x, 0), np.maximum(y, 0), np.maximum(z, 0)) + np.minimum(np.maximum(x, np.maximum(y, z)), 0) - F(r)


def rect(u, v, hu, hv, r=0.0):
    x = np.abs(u) - F(hu - r)
    y = np.abs(v) - F(hv - r)
    return norm(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - F(r)


def slab(d, w, half, r=0.0):
    return meet(d, np.abs(w) - F(half), r)


def cyl(p, r, half, edge=0.0, axis='y'):
    x, y, z = p
    if axis == 'x':
        a, b, c = y, z, x
    elif axis == 'z':
        a, b, c = x, y, z
    else:
        a, b, c = x, z, y
    return slab(norm(a, b) - F(r), c, half, edge)


def torus(p, major, minor, axis='y'):
    x, y, z = p
    if axis == 'x':
        a, b, c = y, z, x
    elif axis == 'z':
        a, b, c = x, y, z
    else:
        a, b, c = x, z, y
    return norm(norm(a, b) - F(major), c) - F(minor)


def limb(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    ax, ay, az = a
    dx, dy, dz = b[0] - ax, b[1] - ay, b[2] - az
    x, y, z = at(p, ax, ay, az)
    t = np.clip((x * F(dx) + y * F(dy) + z * F(dz)) / F(dx * dx + dy * dy + dz * dz), 0, 1)
    return norm(x - t * F(dx), y - t * F(dy), z - t * F(dz)) - (F(ra) + t * F(rb - ra))


def smooth(points, n=8):
    pts = np.array(points, float)
    if len(pts) < 3:
        return pts
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for t in np.arange(n) / n:
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return np.array(out)


def pipe(p, points, r, n=6, end=None):
    pts = smooth(points, n)
    radii = np.linspace(r, r if end is None else end, len(pts))
    out = None
    for i in range(len(pts) - 1):
        d = limb(p, pts[i], pts[i + 1], radii[i], radii[i + 1])
        out = d if out is None else np.minimum(out, d)
    return out


def poly(u, v, points):
    pts = np.array(points, float)
    n = len(pts)
    best = np.full(u.shape, 1e9, F)
    inside = np.zeros(u.shape, bool)
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        wx, wy = u - F(ax), v - F(ay)
        t = np.clip((wx * F(ex) + wy * F(ey)) / F(ex * ex + ey * ey), 0, 1)
        dx, dy = wx - t * F(ex), wy - t * F(ey)
        best = np.minimum(best, dx * dx + dy * dy)
        if ay != by:
            inside ^= ((v < F(ay)) != (v < F(by))) & (u < F((bx - ax) / (by - ay)) * (v - F(ay)) + F(ax))
    d = np.sqrt(best)
    return np.where(inside, -d, d)


def stroke(u, v, points, r):
    out = None
    for (ax, ay), (bx, by) in zip(points[:-1], points[1:]):
        ex, ey = bx - ax, by - ay
        wx, wy = u - F(ax), v - F(ay)
        t = np.clip((wx * F(ex) + wy * F(ey)) / F(ex * ex + ey * ey + 1e-12), 0, 1)
        d = (wx - t * F(ex)) ** 2 + (wy - t * F(ey)) ** 2
        out = d if out is None else np.minimum(out, d)
    return np.sqrt(out) - F(r)


def _brace():
    half = [(9.4, 4.0)]
    half += [(8 + math.cos(math.radians(a)) * 2.7, 6.7 + math.sin(math.radians(a)) * 2.7) for a in range(-90, -181, -15)]
    half += [(2.6 + math.cos(math.radians(a)) * 2.7, 9.3 + math.sin(math.radians(a)) * 2.7) for a in range(0, 91, 15)]
    full = half + [(x, 24 - y) for x, y in half[-2::-1]]
    return [((x - 12) / 16, (12 - y) / 16) for x, y in full]


BRACE = _brace()


def mark(u, v, height, bold=1.0):
    k = F(1 / height)
    u, v = u * k, v * k
    braces = stroke(-np.abs(u), v, BRACE, 0.066 * bold)
    dot = norm(u, v) - F(0.119 * (0.6 + 0.4 * bold))
    return np.minimum(braces, dot) * F(height)


def wrap(angle, count):
    step = F(TAU / count)
    return angle - step * np.round(angle / step)


def helix(p, coil, wire, step):
    x, y, z = p
    r = norm(x, z)
    a = np.arctan2(z, x) / F(TAU)
    off = y / F(step) - a
    off = (off - np.round(off)) * F(step)
    lean = F(math.cos(math.atan2(step, TAU * coil)))
    return norm(r - F(coil), off * lean) - F(wire)


CORNERS = np.array([(i >> 2 & 1, i >> 1 & 1, i & 1) for i in range(8)])
EDGES = [(a, a | bit) for bit in (4, 2, 1) for a in range(8) if not a & bit]


def field(f, lo, n, h, chunk=500000):
    size = 8
    counts = [int(math.ceil(k / size)) for k in n]
    values = np.empty(n, F)
    index = np.stack(np.meshgrid(*[np.arange(c) for c in counts], indexing='ij'), -1).reshape(-1, 3)
    middle = lo + (index * size + (size - 1) / 2) * h
    gap = np.concatenate([f(tuple(F(part[:, k]) for k in range(3))) for part in np.array_split(middle, max(1, len(middle) // chunk + 1))])
    reach = h * size * 0.95
    offset = np.stack(np.meshgrid(*[np.arange(size)] * 3, indexing='ij'), -1).reshape(-1, 3)
    for which in (np.nonzero(np.abs(gap) > reach)[0],):
        for q in which:
            a = index[q] * size
            values[a[0]:a[0] + size, a[1]:a[1] + size, a[2]:a[2] + size] = 1 if gap[q] > 0 else -1
    near = np.nonzero(np.abs(gap) <= reach)[0]
    step = max(1, chunk // size ** 3)
    for start in range(0, len(near), step):
        cells = index[near[start:start + step]] * size
        grid = (cells[:, None, :] + offset[None]).reshape(-1, 3)
        point = lo + grid * h
        got = f(tuple(F(point[:, k]) for k in range(3)))
        keep = (grid < np.array(n)).all(1)
        grid = grid[keep]
        values[grid[:, 0], grid[:, 1], grid[:, 2]] = got[keep]
    return values


def slope(f, p, e=0.0016):
    out = []
    for k in range(3):
        a = [c for c in p]
        b = [c for c in p]
        a[k] = p[k] + F(e)
        b[k] = p[k] - F(e)
        out.append((f(tuple(a)) - f(tuple(b))) / F(2 * e))
    return np.stack(out, 1)


def _batched(f, v, chunk=400000):
    return np.concatenate([f(tuple(part[:, k] for k in range(3))) for part in np.array_split(v, max(1, len(v) // chunk + 1))])


def _slopes(f, v, chunk=200000, e=0.0016):
    return np.concatenate([slope(f, tuple(part[:, k] for k in range(3)), e) for part in np.array_split(v, max(1, len(v) // chunk + 1))])


def settle(f, v, h, rounds=3):
    for _ in range(rounds):
        d = _batched(f, v)
        g = _slopes(f, v)
        s = d / np.maximum((g * g).sum(1), 0.25)
        v = v - g * np.clip(s, -0.6 * h, 0.6 * h)[:, None]
    return v.astype(F)


def surface(f, lo, hi, h, relax=2):
    lo = np.array(lo, float)
    hi = np.array(hi, float)
    n = tuple(int(k) for k in np.ceil((hi - lo) / h).astype(int) + 1)
    values = field(f, lo, n, h)
    solid = values < 0
    count = np.zeros([k - 1 for k in n], np.uint8)
    for dx, dy, dz in CORNERS:
        count += solid[dx:n[0] - 1 + dx, dy:n[1] - 1 + dy, dz:n[2] - 1 + dz]
    live = (count > 0) & (count < 8)
    cells = np.argwhere(live)
    if not len(cells):
        raise RuntimeError('superficie vazia')
    ids = np.full(live.shape, -1, np.int32)
    ids[live] = np.arange(len(cells))
    corner = np.stack([values[cells[:, 0] + c[0], cells[:, 1] + c[1], cells[:, 2] + c[2]] for c in CORNERS], 1)
    total = np.zeros((len(cells), 3), F)
    hits = np.zeros(len(cells), F)
    for a, b in EDGES:
        va, vb = corner[:, a], corner[:, b]
        cross = (va < 0) != (vb < 0)
        t = np.where(cross, va / np.where(cross, va - vb, 1), 0)
        spot = CORNERS[a] + (CORNERS[b] - CORNERS[a]) * t[:, None]
        total += spot * cross[:, None]
        hits += cross
    v = (lo + (cells + total / hits[:, None]) * h).astype(F)
    quads = []
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        head = [slice(None)] * 3
        tail = [slice(None)] * 3
        head[axis] = slice(0, -1)
        tail[axis] = slice(1, None)
        a, b = solid[tuple(head)], solid[tuple(tail)]
        flip = np.argwhere(a != b)
        flip = flip[(flip[:, u] > 0) & (flip[:, w] > 0) & (flip[:, u] < n[u] - 1) & (flip[:, w] < n[w] - 1)]
        ring = []
        for du, dw in ((1, 1), (0, 1), (0, 0), (1, 0)):
            c = flip.copy()
            c[:, u] -= du
            c[:, w] -= dw
            ring.append(ids[c[:, 0], c[:, 1], c[:, 2]])
        ring = np.stack(ring, 1)
        inward = a[flip[:, 0], flip[:, 1], flip[:, 2]]
        ring[~inward] = ring[~inward][:, ::-1]
        quads.append(ring)
    quads = np.concatenate(quads)
    v = settle(f, v, h, 2)
    if relax:
        pairs = np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)])
        pairs = np.concatenate([pairs, pairs[:, ::-1]])
        share = np.bincount(pairs[:, 0], minlength=len(v)).astype(F)
        for _ in range(relax):
            mean = np.stack([np.bincount(pairs[:, 0], v[pairs[:, 1], k], len(v)) / share for k in range(3)], 1)
            g = _slopes(f, v)
            g /= np.maximum(norm(g[:, 0], g[:, 1], g[:, 2]), 1e-5)[:, None]
            move = mean - v
            move -= g * (move * g).sum(1)[:, None]
            v = settle(f, (v + move * 0.7).astype(F), h, 1)
        v = settle(f, v, h, 1)
    short = ((v[quads[:, 0]] - v[quads[:, 2]]) ** 2).sum(1) <= ((v[quads[:, 1]] - v[quads[:, 3]]) ** 2).sum(1)
    tris = np.concatenate([quads[short][:, [0, 1, 2]], quads[short][:, [0, 2, 3]], quads[~short][:, [0, 1, 3]], quads[~short][:, [1, 2, 3]]])
    normal = _slopes(f, v, e=0.0025)
    normal /= np.maximum(norm(normal[:, 0], normal[:, 1], normal[:, 2]), 1e-5)[:, None]
    side = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    lean = (side * (normal[tris[:, 0]] + normal[tris[:, 1]] + normal[tris[:, 2]])).sum(1)
    big = (side * side).sum(1) > 1e-16
    tris = tris[big]
    if lean[big].mean() < 0:
        tris = tris[:, ::-1]
    return v, tris.astype(np.int32), normal.astype(F)


def compact(v, tris, *rest):
    used = np.zeros(len(v), bool)
    used[tris] = True
    remap = np.cumsum(used) - 1
    return (v[used], remap[tris].astype(np.int32), *[r[used] for r in rest])
