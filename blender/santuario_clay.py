import json
import math
import os

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'blender', 'out', 'santuario')
TAU = math.tau


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def linear(code):
    c = np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def blend(a, b, t):
    t = np.asarray(t, float)
    return a + (b - a) * (t[..., None] if t.ndim else t)


def ladder(stops, v):
    xs = [s[0] for s in stops]
    tones = np.array([linear(s[1]) if isinstance(s[1], str) else s[1] for s in stops])
    return np.stack([np.interp(v, xs, tones[:, k]) for k in range(3)], -1)


def smoothed(points, tris):
    face = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    out = np.zeros_like(points)
    for k in range(3):
        for c in range(3):
            out[:, c] += np.bincount(tris[:, k], face[:, c], len(points))
    return unit(out)


class Piece:
    def __init__(self, points, tris, normals=None, tone=None, **traits):
        self.points = np.asarray(points, float)
        self.tris = np.asarray(tris, int).reshape(-1, 3)
        n = len(self.points)
        self.normals = smoothed(self.points, self.tris) if normals is None else np.asarray(normals, float)
        self.tone = np.broadcast_to(np.ones(3) if tone is None else np.asarray(linear(tone) if isinstance(tone, str) else tone, float), (n, 3)).copy()
        self.shade = np.ones(n)
        self.glow = np.zeros((n, 3))
        self.extra = {}
        for key, value in traits.items():
            self.set(key, value)

    def set(self, key, value):
        value = np.asarray(value, float)
        shape = (len(self.points),) + (value.shape[-1:] if value.ndim == 2 or (value.ndim == 1 and len(value) != len(self.points)) else ())
        self.extra[key] = np.broadcast_to(value, shape).copy()
        return self

    def get(self, key):
        return self.extra.get(key, np.zeros(len(self.points)))

    def take(self, keep):
        keep = np.asarray(keep)
        tris = self.tris[keep]
        used = np.unique(tris)
        back = np.full(len(self.points), -1)
        back[used] = np.arange(len(used))
        out = Piece(self.points[used], back[tris], self.normals[used], self.tone[used])
        out.shade, out.glow = self.shade[used], self.glow[used]
        out.extra = {k: v[used] for k, v in self.extra.items()}
        return out

    def flip(self):
        self.tris = self.tris[:, ::-1]
        self.normals = -self.normals
        return self

    def turn(self, matrix, shift=(0, 0, 0)):
        self.points = self.points @ np.asarray(matrix).T + np.asarray(shift)
        self.normals = unit(self.normals @ np.linalg.inv(np.asarray(matrix)))
        if np.linalg.det(matrix) < 0:
            self.tris = self.tris[:, ::-1]
        return self

    def move(self, x, y, z):
        self.points = self.points + (x, y, z)
        return self

    def copy(self):
        out = Piece(self.points.copy(), self.tris.copy(), self.normals.copy(), self.tone.copy())
        out.shade, out.glow = self.shade.copy(), self.glow.copy()
        out.extra = {k: v.copy() for k, v in self.extra.items()}
        return out


def divide(piece, f, refine=None):
    f = np.where(np.abs(f) < 1e-6, 1e-6, f)
    tris = piece.tris
    low = f[tris] < 0
    many = low.sum(1)
    whole_in, whole_out = tris[many == 3], tris[many == 0]
    mixed, lone = tris[(many == 1) | (many == 2)], (many[(many == 1) | (many == 2)] == 1)
    marks = low[(many == 1) | (many == 2)]
    odd = np.where(lone, marks.argmax(1), (~marks).argmax(1))
    pick = lambda k: mixed[np.arange(len(mixed)), (odd + k) % 3]
    a, b, c = pick(0), pick(1), pick(2)
    pairs = np.sort(np.vstack([np.stack([a, b], 1), np.stack([a, c], 1)]), axis=1)
    edges, back = np.unique(pairs, axis=0, return_inverse=True)
    back = back.ravel()
    i, j = edges.T
    t = f[i] / (f[i] - f[j])
    points = piece.points[i] + (piece.points[j] - piece.points[i]) * t[:, None]
    if refine is not None:
        for _ in range(3):
            g = refine(points)
            side = np.sign(f[j] - f[i])
            long = np.abs(f[j] - f[i])
            t = np.clip(t - g * side / np.maximum(long, 1e-3), 0.02, 0.98)
            points = piece.points[i] + (piece.points[j] - piece.points[i]) * t[:, None]
    normals = unit(piece.normals[i] * (1 - t)[:, None] + piece.normals[j] * t[:, None])
    n = len(piece.points)
    p, q = back[:len(a)] + n, back[len(a):] + n
    tips = np.stack([a, p, q], 1)
    rest = np.vstack([np.stack([p, b, c], 1), np.stack([p, c, q], 1)])
    twice = np.concatenate([lone, lone])
    full = Piece(np.vstack([piece.points, points]), tris, np.vstack([piece.normals, normals]))
    inside = np.vstack([whole_in, tips[lone], rest[~twice]])
    outside = np.vstack([whole_out, tips[~lone], rest[twice]])
    out = []
    for part in (inside, outside):
        full.tris = part
        out.append(full.take(np.ones(len(part), bool)))
    return out


def merged(pieces):
    pieces = [p for p in pieces if len(p.tris)]
    first = np.concatenate([[0], np.cumsum([len(p.points) for p in pieces])])
    out = Piece(np.concatenate([p.points for p in pieces]), np.concatenate([p.tris + f for p, f in zip(pieces, first)]), np.concatenate([p.normals for p in pieces]), np.concatenate([p.tone for p in pieces]))
    out.shade = np.concatenate([p.shade for p in pieces])
    out.glow = np.concatenate([p.glow for p in pieces])
    keys = {k: v.shape[1:] for p in pieces for k, v in p.extra.items()}
    for key, shape in keys.items():
        out.extra[key] = np.concatenate([p.extra.get(key, np.zeros((len(p.points),) + shape)) for p in pieces])
    return out


def split(points, tris, tone, sharp=None):
    corner = tris.ravel()
    key = np.concatenate([corner[:, None], np.repeat(np.arange(len(tris)) if sharp is None else sharp, 3)[:, None]], 1)
    rows, back = np.unique(key, axis=0, return_inverse=True)
    return rows[:, 0], back.reshape(-1, 3)


def grid(rows, closed=False, caps=(False, False), flip=False):
    rows = np.asarray(rows, float)
    n, m = rows.shape[:2]
    points = rows.reshape(-1, 3)
    a = np.arange(n * m).reshape(n, m)
    right = np.roll(a, -1, 1) if closed else a[:, 1:]
    left = a if closed else a[:, :-1]
    p, q, r, s = left[:-1].ravel(), right[:-1].ravel(), right[1:].ravel(), left[1:].ravel()
    d1 = np.linalg.norm(points[p] - points[r], axis=1)
    d2 = np.linalg.norm(points[q] - points[s], axis=1)
    short = d1 <= d2
    tris = np.concatenate([np.stack([p, q, r], 1)[short], np.stack([p, r, s], 1)[short], np.stack([p, q, s], 1)[~short], np.stack([q, r, s], 1)[~short]])
    extra, more = [], []
    for end, cap in zip((0, n - 1), caps):
        if not cap:
            continue
        ring = a[end]
        hub = len(points) + len(more)
        more.append(points[ring].mean(0))
        fan = np.stack([np.roll(ring, -1), ring, np.full(m, hub)], 1)
        extra.append(fan if end == 0 else fan[:, ::-1])
    if more:
        points = np.vstack([points, more])
        tris = np.concatenate([tris, *extra])
    side = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    tris = tris[(side * side).sum(1) > 1e-10]
    return points, tris[:, ::-1] if flip else tris


def outward(points, tris, centre):
    side = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    away = points[tris].mean(1) - np.asarray(centre)
    return tris if (side * away).sum() > 0 else tris[:, ::-1]


def frames(path, up=(0, 1, 0)):
    path = np.asarray(path, float)
    way = unit(np.gradient(path, axis=0))
    ups = np.broadcast_to(np.asarray(up, float), path.shape)
    tall = unit(ups - way * (ups * way).sum(1, keepdims=True))
    return way, np.cross(way, tall), tall


def tube(path, sizes, n=10, up=(0, 1, 0), power=2.0, caps=(True, True), swell=None, tone=None, **traits):
    path = np.asarray(path, float)
    sizes = np.broadcast_to(np.asarray(sizes, float).reshape(-1, 1) if np.ndim(sizes) < 2 else np.asarray(sizes, float), (len(path), 2 if np.ndim(sizes) == 2 else 1))
    if sizes.shape[1] == 1:
        sizes = np.repeat(sizes, 2, 1)
    _, side, tall = frames(path, up)
    a = np.linspace(0, TAU, n, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    if power != 2.0:
        k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
        c, s = c * k, s * k
    rows = path[:, None] + side[:, None] * (c[None, :, None] * sizes[:, None, :1]) + tall[:, None] * (s[None, :, None] * sizes[:, None, 1:])
    if swell is not None:
        rows = path[:, None] + (rows - path[:, None]) * swell(np.arange(len(path))[:, None] / max(1, len(path) - 1), a[None, :])[..., None]
    points, tris = grid(rows, True, caps)
    mid = path[len(path) // 2]
    ring = rows[len(path) // 2]
    t = np.cross(rows[len(path) // 2, 1] - ring[0], rows[min(len(path) - 1, len(path) // 2 + 1), 0] - ring[0])
    if t @ (ring[0] - mid) < 0:
        tris = tris[:, ::-1]
    return Piece(points, tris, None, tone, **traits)


def ball(centre, sizes, n=10, m=6, tone=None, **traits):
    lat = np.linspace(-math.pi / 2, math.pi / 2, m + 1)
    lon = np.linspace(0, TAU, n, endpoint=False)
    rows = np.stack([np.cos(lat)[:, None] * np.cos(lon), np.broadcast_to(np.sin(lat)[:, None], (m + 1, n)), np.cos(lat)[:, None] * np.sin(lon)], -1) * np.broadcast_to(np.asarray(sizes, float), 3) + np.asarray(centre, float)
    points, tris = grid(rows, True)
    tris = outward(points, tris, centre)
    normals = unit((points - np.asarray(centre)) / np.broadcast_to(np.asarray(sizes, float), 3) ** 2)
    used = np.unique(tris)
    back = np.zeros(len(points), int)
    back[used] = np.arange(len(used))
    return Piece(points[used], back[tris], normals[used], tone, **traits)


def facets(piece, angle=34):
    points, tris = piece.points, piece.tris
    face = unit(np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]]))
    corner = tris.ravel()
    owner = np.repeat(np.arange(len(tris)), 3)
    order = np.argsort(corner, kind='stable')
    limit = math.cos(math.radians(angle))
    start = np.searchsorted(corner[order], np.arange(len(points) + 1))
    size = np.linalg.norm(np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]]), axis=1)
    normals = np.zeros((len(corner), 3))
    for v in range(len(points)):
        slots = order[start[v]:start[v + 1]]
        own = face[owner[slots]]
        near = (own @ own.T > limit) * size[owner[slots]][None]
        normals[slots] = unit(near @ own)
    key = np.concatenate([corner[:, None], np.round(normals * 60)], 1).astype(int)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    out = Piece(points[corner[first]], back.reshape(-1, 3), normals[first], piece.tone[corner[first]])
    out.shade, out.glow = piece.shade[corner[first]], piece.glow[corner[first]]
    out.extra = {k: v[corner[first]] for k, v in piece.extra.items()}
    return out


def fan(count, seed=3):
    i = np.arange(count) + 0.5
    z = np.sqrt(1 - i / count * 0.97)
    a = i * 2.399963 + seed
    r = np.sqrt(1 - z * z)
    return np.stack([np.cos(a) * r, np.sin(a) * r, z], 1)


class Dark:
    def __init__(self, pieces, cell=0.6, margin=3):
        tri = np.concatenate([p.points[p.tris] for p in pieces])
        self.low = tri.min((0, 1)) - margin * cell
        self.cell = cell
        self.size = np.ceil((tri.max((0, 1)) - self.low) / cell).astype(int) + margin + 1
        self.full = np.zeros(self.size, bool)
        long = np.maximum(np.linalg.norm(tri[:, 1] - tri[:, 0], axis=1), np.maximum(np.linalg.norm(tri[:, 2] - tri[:, 0], axis=1), np.linalg.norm(tri[:, 2] - tri[:, 1], axis=1)))
        steps = np.clip(np.ceil(long / cell / 0.8).astype(int), 1, 80)
        for m in np.unique(steps):
            own = tri[steps == m]
            u, v = np.meshgrid(np.arange(m + 1), np.arange(m + 1), indexing='ij')
            keep = u + v <= m
            u, v = u[keep] / m, v[keep] / m
            for part in np.array_split(own, max(1, len(own) * len(u) // 2000000 + 1)):
                spots = part[:, None, 0] + (part[:, 1] - part[:, 0])[:, None] * u[None, :, None] + (part[:, 2] - part[:, 0])[:, None] * v[None, :, None]
                g = ((spots.reshape(-1, 3) - self.low) / cell).astype(int)
                self.full[g[:, 0], g[:, 1], g[:, 2]] = True

    def hit(self, spots):
        g = ((spots - self.low) / self.cell).astype(int)
        inside = ((g >= 0) & (g < self.size)).all(-1)
        g = np.clip(g, 0, self.size - 1)
        return self.full[g[..., 0], g[..., 1], g[..., 2]] & inside

    def shade(self, piece, reach=9.0, count=28, floor=0.3, strong=1.0, start=2.2, chunk=20000):
        rays = fan(count)
        steps = max(3, int(reach / self.cell / 1.15))
        out = []
        for at in range(0, len(piece.points), chunk):
            p, n = piece.points[at:at + chunk], piece.normals[at:at + chunk]
            side = unit(np.cross(np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]), n))
            up = np.cross(n, side)
            ways = rays[None, :, :1] * side[:, None] + rays[None, :, 1:2] * up[:, None] + rays[None, :, 2:] * n[:, None]
            base = p + n * self.cell * start
            free = np.ones((len(p), count), bool)
            dark = np.zeros((len(p), count))
            for q in range(steps):
                met = self.hit(base[:, None] + ways * (q * self.cell * 1.15)) & free
                dark[met] = (1 - q / steps) ** 0.6
                free &= ~met
            out.append(dark.mean(1))
        dark = np.concatenate(out)
        piece.shade = np.clip(1 - strong * dark, floor, 1)
        return piece

    def sees(self, points, normals, lamp, start=2.0, step=0.9, skip=1.2):
        way = np.asarray(lamp) - points
        far = np.linalg.norm(way, axis=1)
        way = way / np.maximum(far, 1e-6)[:, None]
        base = points + normals * self.cell * start
        free = np.ones(len(points), bool)
        most = float(far.max())
        t = 0.0
        while t < most:
            live = free & (far - skip > t)
            if not live.any():
                break
            free[live] &= ~self.hit(base[live] + way[live] * t)
            t += self.cell * step
        return free


def picture(pieces, eye, at, size=(960, 540), fov=45, sun=(0.62, 0.42, 0.66), mood=None, haze=0.0, near=0.5, glow=1.0, sea=True):
    import cv2
    mood = mood or {'sun': linear('#cfd8ee') * 1.7, 'low': linear('#3a3470') * 0.7, 'high': linear('#7f8fb8') * 0.62, 'sky': linear('#5b6a86'), 'top': linear('#2b3350'), 'sea': linear('#1d3a55'), 'air': linear('#5f6f8c')}
    w, h = size
    eye, at = np.asarray(eye, float), np.asarray(at, float)
    ahead = unit(at - eye)
    right = unit(np.cross(ahead, (0, 1, 0)))
    up = np.cross(right, ahead)
    f = h / 2 / math.tan(math.radians(fov) / 2)
    image = np.zeros((h, w, 3), np.float32)
    yy = (h / 2 - np.arange(h)) / f
    rise = ahead[1] + up[1] * yy
    flat = np.where(rise[:, None] > 0, blend(mood['sky'], mood['top'], np.clip(rise * 1.6, 0, 1)), mood['sea'] if sea else mood['sky'])
    if sea and eye[1] > 0.5:
        far = np.where(rise < -1e-3, eye[1] / np.maximum(-rise, 1e-3), 1e9)
        flat = np.where(rise[:, None] < 0, blend(mood['sea'], mood['air'], 1 - np.exp(-far * max(haze, 0.0006))), flat)
    image[:] = flat[:, None]
    sun = unit(sun)
    polys, depth, tone = [], [], []
    for p in pieces:
        if not len(p.tris):
            continue
        q = p.points - eye
        cam = np.stack([q @ right, q @ up, q @ ahead], 1)
        tri = cam[p.tris]
        ok = tri[:, :, 2].min(1) > near
        mid = p.points[p.tris].mean(1)
        n = unit(p.normals[p.tris].mean(1))
        ok &= (np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]) * tri.mean(1)).sum(1) > 0
        if not ok.any():
            continue
        tri, mid, n = tri[ok], mid[ok], n[ok]
        spot = np.stack([w / 2 + tri[:, :, 0] / tri[:, :, 2] * f, h / 2 - tri[:, :, 1] / tri[:, :, 2] * f], -1)
        seen = (spot[:, :, 0].max(1) > 0) & (spot[:, :, 0].min(1) < w) & (spot[:, :, 1].max(1) > 0) & (spot[:, :, 1].min(1) < h)
        ids = p.tris[ok][seen]
        spot, tri, mid, n = spot[seen], tri[seen], mid[seen], n[seen]
        base = p.tone[ids].mean(1)
        ao = p.shade[ids].mean(1)
        lit = np.clip((n @ sun + 0.06) / 0.48, 0, 1)
        lit = lit * lit * (3 - 2 * lit)
        rise_ = (n[:, 1] * 0.5 + 0.5)[:, None]
        shade = mood['low'] + (mood['high'] - mood['low']) * rise_ ** 2
        c = base * mood['sun'] * lit[:, None] * 0.32 + base * shade * (0.45 + 0.55 * ao[:, None]) * (1 - 0.5 * lit[:, None]) + p.glow[ids].mean(1) * glow
        far = np.linalg.norm(mid - eye, axis=1)
        low = np.exp(-np.maximum(mid[:, 1], 0) / 40)
        c = blend(c, mood['air'], 1 - np.exp(-far * haze * low))
        polys.append(spot)
        depth.append(tri[:, :, 2].mean(1))
        tone.append(c)
    spot, depth, tone = np.concatenate(polys), np.concatenate(depth), np.concatenate(tone)
    order = np.argsort(-depth)
    fixed = np.round(np.clip(spot, -4000, 6000) * 16).astype(np.int32)
    for i in order:
        cv2.fillConvexPoly(image, fixed[i], tone[i].tolist(), cv2.LINE_8, 4)
    peak = image.max(-1, keepdims=True)
    over = np.maximum(peak - 0.78, 0)
    image = image * (np.minimum(peak, 0.78) + over / (over / 0.22 + 1)) / np.maximum(peak, 1e-4)
    code = np.where(image <= 0.0031308, image * 12.92, 1.055 * np.maximum(image, 1e-6) ** (1 / 2.4) - 0.055)
    return (np.clip(code, 0, 1) * 255).astype(np.uint8)


def sheet(shots, path, columns=2):
    import cv2
    h, w = shots[0].shape[:2]
    rows = math.ceil(len(shots) / columns)
    page = np.zeros((rows * h, columns * w, 3), np.uint8)
    for i, shot in enumerate(shots):
        r, c = divmod(i, columns)
        page[r * h:(r + 1) * h, c * w:(c + 1) * w] = shot
    os.makedirs(os.path.dirname(path), exist_ok=True)
    cv2.imwrite(path, page[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])


def save(name, groups, meta=None):
    os.makedirs(OUT, exist_ok=True)
    table = {'meta': meta or {}, 'groups': []}
    blob = bytearray()
    for label, piece, options in groups:
        entry = {'name': label, 'points': len(piece.points), 'tris': len(piece.tris), 'options': options, 'fields': []}
        fields = {'position': piece.points, 'normal': piece.normals, 'tone': piece.tone, 'shade': piece.shade, 'glow': piece.glow, **piece.extra}
        for key, value in fields.items():
            data = np.asarray(value, '<f4').reshape(len(piece.points), -1)
            entry['fields'].append([key, data.shape[1], len(blob)])
            blob += data.tobytes()
        entry['index'] = len(blob)
        blob += np.asarray(piece.tris, '<u4').tobytes()
        table['groups'].append(entry)
    with open(os.path.join(OUT, f'{name}.bin'), 'wb') as f:
        f.write(blob)
    with open(os.path.join(OUT, f'{name}.json'), 'w') as f:
        json.dump(table, f)


CORNERS = np.array([(i >> 2 & 1, i >> 1 & 1, i & 1) for i in range(8)])
EDGES = [(a, a | bit) for bit in (4, 2, 1) for a in range(8) if not a & bit]


def join(a, b, r=0.0):
    if not r:
        return np.minimum(a, b)
    k = np.maximum(r - np.abs(a - b), 0)
    return np.minimum(a, b) - k * k / (4 * r)


def meet(a, b, r=0.0):
    return -join(-a, -b, r)


def cut(a, b, r=0.0):
    return meet(a, -b, r)


def box(x, y, z, half, r=0.0):
    q = [np.abs(v) - h + r for v, h in zip((x, y, z), half)]
    out = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
    return out + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - r


def egg(x, y, z, sizes):
    a, b, c = sizes
    k = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2)
    return (k - 1) * min(sizes) * 0.5 + (k - 1) * k / np.maximum(np.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2), 1e-4) * 0.5


def limb(x, y, z, a, b, ra, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    rb = ra if rb is None else rb
    d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return np.sqrt((x - a[0] - d[0] * t) ** 2 + (y - a[1] - d[1] * t) ** 2 + (z - a[2] - d[2] * t) ** 2) - (ra + (rb - ra) * t)


def slopes(f, p, e):
    out = np.empty_like(p)
    for k in range(3):
        a, b = p.copy(), p.copy()
        a[:, k] += e
        b[:, k] -= e
        out[:, k] = f(*a.T) - f(*b.T)
    return out / (2 * e)


def shell(f, lo, hi, h, relax=1, keep=None):
    lo = np.asarray(lo, float)
    n = tuple(int(k) for k in np.ceil((np.asarray(hi, float) - lo) / h).astype(int) + 1)
    values = np.empty(n)
    ys, zs = np.meshgrid(lo[1] + np.arange(n[1]) * h, lo[2] + np.arange(n[2]) * h, indexing='ij')
    for at in range(0, n[0], 12):
        xs = lo[0] + np.arange(at, min(n[0], at + 12)) * h
        x = np.broadcast_to(xs[:, None, None], (len(xs),) + ys.shape)
        values[at:at + 12] = f(x, np.broadcast_to(ys, x.shape), np.broadcast_to(zs, x.shape))
    solid = values < 0
    count = np.zeros([k - 1 for k in n], np.uint8)
    for dx, dy, dz in CORNERS:
        count += solid[dx:n[0] - 1 + dx, dy:n[1] - 1 + dy, dz:n[2] - 1 + dz]
    live = (count > 0) & (count < 8)
    cells = np.argwhere(live)
    ids = np.full(live.shape, -1, np.int64)
    ids[live] = np.arange(len(cells))
    corner = np.stack([values[cells[:, 0] + c[0], cells[:, 1] + c[1], cells[:, 2] + c[2]] for c in CORNERS], 1)
    total, hits = np.zeros((len(cells), 3)), np.zeros(len(cells))
    for a, b in EDGES:
        va, vb = corner[:, a], corner[:, b]
        cross = (va < 0) != (vb < 0)
        t = np.where(cross, va / np.where(cross, va - vb, 1), 0)
        total += (CORNERS[a] + (CORNERS[b] - CORNERS[a]) * t[:, None]) * cross[:, None]
        hits += cross
    v = lo + (cells + total / hits[:, None]) * h
    quads = []
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        head, tail = [slice(None)] * 3, [slice(None)] * 3
        head[axis], tail[axis] = slice(0, -1), slice(1, None)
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

    def settle(v, rounds):
        for _ in range(rounds):
            g = slopes(f, v, h * 0.2)
            step = f(*v.T)[:, None] * g / np.maximum((g * g).sum(1, keepdims=True), 0.2)
            v = v - np.clip(step, -h * 0.6, h * 0.6)
        return v

    v = settle(v, 2)
    if relax:
        pairs = np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)])
        pairs = np.concatenate([pairs, pairs[:, ::-1]])
        share = np.maximum(np.bincount(pairs[:, 0], minlength=len(v)), 1)
        for _ in range(relax):
            mean = np.stack([np.bincount(pairs[:, 0], v[pairs[:, 1], k], len(v)) / share for k in range(3)], 1)
            g = unit(slopes(f, v, h * 0.2))
            move = mean - v
            v = settle(v + (move - g * (move * g).sum(1, keepdims=True)) * 0.7, 1)
    short = ((v[quads[:, 0]] - v[quads[:, 2]]) ** 2).sum(1) <= ((v[quads[:, 1]] - v[quads[:, 3]]) ** 2).sum(1)
    tris = np.concatenate([quads[short][:, [0, 1, 2]], quads[short][:, [0, 2, 3]], quads[~short][:, [0, 1, 3]], quads[~short][:, [1, 2, 3]]])
    normals = unit(slopes(f, v, h * 0.35))
    side = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    lean = (side * normals[tris].sum(1)).sum(1)
    if lean.mean() < 0:
        tris = tris[:, ::-1]
    if keep is not None:
        tris = tris[keep(v[tris].mean(1))]
    used = np.unique(tris)
    back = np.full(len(v), -1)
    back[used] = np.arange(len(used))
    return Piece(v[used], back[tris], normals[used])


def simplify(piece, target, error=0.6, lock=False, bend=0.35):
    target = min(target, len(piece.tris))
    import subprocess
    import tempfile
    with tempfile.TemporaryDirectory() as folder:
        spot = os.path.join(folder, 'mesh')
        with open(spot, 'wb') as f:
            f.write(np.array([len(piece.points), len(piece.tris), target, 1 if lock else 0], '<u4').tobytes())
            f.write(np.array([error, bend], '<f4').tobytes())
            f.write(piece.points.astype('<f4').tobytes() + piece.normals.astype('<f4').tobytes() + piece.tris.astype('<u4').tobytes())
        subprocess.run(['node', os.path.join(ROOT, 'dev', 'santuario.simplify.mjs'), spot], check=True)
        tris = np.frombuffer(open(spot + '.out', 'rb').read(), '<u4').reshape(-1, 3).astype(int)
    used = np.unique(tris)
    back = np.full(len(piece.points), -1)
    back[used] = np.arange(len(used))
    out = Piece(piece.points[used], back[tris], piece.normals[used], piece.tone[used])
    out.shade, out.glow = piece.shade[used], piece.glow[used]
    out.extra = {k: v[used] for k, v in piece.extra.items()}
    return out
