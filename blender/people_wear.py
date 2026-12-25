import json, math, os
import numpy as np
from mathutils import Vector
from people_fabric import PATCH
from people_rig import BONES, INDEX

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KINDS = {'beanie': 1, 'santa': 2, 'straw': 3, 'glasses': 4, 'scarf': 5, 'pack': 6, 'phone': 7, 'call': 8, 'photo': 9}
SKULL = {'man': (0.112, 0.100, 0.086, 0.084), 'woman': (0.110, 0.099, 0.082, 0.082), 'girl': (0.093, 0.084, 0.072, 0.066), 'boy': (0.092, 0.080, 0.070, 0.064)}
SCALE = {'man': 1.0, 'woman': 0.95, 'girl': 0.8, 'boy': 0.8}
TAU = math.pi * 2
LOW, HIGH = math.radians(-52), math.radians(90)
AZ, EL = 64, 48


def unit(v):
    v = np.asarray(v, 'f8')
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def aim(a, e):
    return np.stack(np.broadcast_arrays(np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)), -1)


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


class Frame:
    def __init__(self, name, rig, co, tri, tree, place, turn, eyes, weights):
        self.name, self.rig, self.co, self.tri, self.tree = name, rig, co, tri, tree
        self.place, self.turn, self.eyes, self.weights = place, turn, eyes, weights
        self.k = SCALE[rig]
        self.eye = (eyes['L'] + eyes['R']) / 2
        self.head = np.array([0, self.eye[1] + 0.045 * self.k, place[INDEX['head'], 2]])
        self.cap = self.measure()

    def bone(self, name):
        return self.place[INDEX[name]]

    def cast(self, origin, direction, far=0.7):
        d = Vector(direction).normalized()
        o = Vector(origin)
        hit = self.tree.ray_cast(o + d * far, -d)
        return np.array(hit[0]) if hit[0] is not None else None

    def skull(self, a, e):
        front, back, side, top = SKULL[self.rig]
        d = aim(a, e)
        z = np.where(d[..., 2] < 0, d[..., 2] / front, d[..., 2] / back)
        return 1 / np.sqrt((d[..., 0] / side) ** 2 + (np.maximum(d[..., 1], 0) / top) ** 2 + z ** 2)

    def measure(self):
        a = np.arange(AZ) / AZ * TAU
        e = np.linspace(LOW, HIGH, EL)
        aa, ee = np.meshgrid(a, e, indexing='ij')
        base = self.skull(aa, ee)
        d = aim(aa, ee)
        out = np.empty((AZ, EL))
        for i in range(AZ):
            for j in range(EL):
                hit = self.cast(self.head, d[i, j], 0.4)
                out[i, j] = np.linalg.norm(hit - self.head) if hit is not None else base[i, j]
        out = np.clip(out, base * 0.97, base * 1.07)
        for _ in range(6):
            out = (np.roll(out, 1, 0) + np.roll(out, -1, 0) + out * 2) / 4
            pad = np.pad(out, ((0, 0), (1, 1)), mode='edge')
            out = (pad[:, :-2] + pad[:, 2:] + out * 2) / 4
        out[:, -1] = out[:, -1].mean()
        return out

    def radius(self, a, e):
        x = np.mod(np.asarray(a, 'f8') / TAU, 1) * AZ
        y = np.clip((np.asarray(e, 'f8') - LOW) / (HIGH - LOW), 0, 1) * (EL - 1)
        x0, y0 = np.floor(x).astype(int) % AZ, np.minimum(np.floor(y).astype(int), EL - 2)
        fx, fy = x - np.floor(x), y - y0
        g = self.cap
        x1 = (x0 + 1) % AZ
        return (g[x0, y0] * (1 - fx) + g[x1, y0] * fx) * (1 - fy) + (g[x0, y0 + 1] * (1 - fx) + g[x1, y0 + 1] * fx) * fy

    def rim(self, a, front=0.05, side=0.012, back=-0.022):
        c = np.cos(a)
        return self.eye[1] - self.head[1] + self.k * (side + np.where(c > 0, front - side, back - side) * c * c)

    def elevation(self, a, height):
        a, height = np.broadcast_arrays(np.asarray(a, 'f8'), np.asarray(height, 'f8'))
        low, high = np.full(a.shape, LOW), np.full(a.shape, HIGH)
        for _ in range(26):
            mid = (low + high) / 2
            under = self.radius(a, mid) * np.sin(mid) < height
            low, high = np.where(under, mid, low), np.where(under, high, mid)
        return (low + high) / 2

    def shrink(self, co, weights):
        v = np.asarray(co, 'f8') - self.head
        r = np.linalg.norm(v, axis=1)
        a = np.arctan2(v[:, 0], -v[:, 2])
        e = np.arcsin(np.clip(v[:, 1] / np.maximum(r, 1e-9), -1, 1))
        below = np.maximum(self.rim(a) - v[:, 1], 0)
        limit = self.radius(a, e) - 0.004 + np.where(below > 0, 0.003 + below * 0.9, 0)
        held = ease((weights[:, INDEX['head']] - 0.35) / 0.4)
        return (np.clip(1 - limit / np.maximum(r, 1e-6), 0, 1) * held).astype('f4')

    def torso(self, points, keep=('neck', 'chest', 'spine1', 'spine', 'hips')):
        out = np.zeros((len(points), len(BONES)), 'f4')
        fold = np.zeros((len(BONES), len(BONES)), 'f4')
        for i, name in enumerate(BONES):
            target = name if name in keep else None
            if target is None:
                side = name[-1]
                target = 'neck' if name == 'head' else 'clavicle' + side if name.startswith(('clavicle', 'arm', 'fore', 'hand', 'thumb', 'index', 'fingers')) and 'clavicle' + side in keep else 'hips' if name.startswith(('thigh', 'calf', 'foot', 'toe')) else 'chest'
            fold[i, INDEX[target if target in keep else 'chest']] = 1
        for i, p in enumerate(points):
            _, _, face, _ = self.tree.find_nearest(Vector(p))
            out[i] = self.weights[self.tri[face]].mean(0) @ fold
        return out / np.maximum(out.sum(1, keepdims=True), 1e-6)

    def clear(self, p, gap):
        q, n, _, _ = self.tree.find_nearest(Vector(p))
        q, n = np.array(q), np.array(n)
        return q + n * gap if (p - q) @ n < gap else np.asarray(p, 'f8')


def patch(name, s, t):
    a, b = PATCH[name]
    x = a + 3 + (b - a - 6) * s
    y = 4 + 84 * t
    return np.stack([x / 1024, 1 - y / 1024], -1)


def sheet(points, fabric, across=1, down=None, wrap=True, flip=False):
    rows, cols = points.shape[:2]
    down = np.linspace(0, 1, rows) if down is None else np.asarray(down, 'f8')
    span = cols if wrap else cols - 1
    index = np.arange(rows * cols).reshape(rows, cols)
    tri, uv = [], []
    for i in range(rows - 1):
        base_t = math.floor((down[i] + down[i + 1]) / 2 + 1e-9)
        for j in range(span):
            k = (j + 1) % cols
            base_s = math.floor((j + 0.5) * across / span)
            s0, s1 = j * across / span - base_s, (j + 1) * across / span - base_s
            t0, t1 = down[i] - base_t, down[i + 1] - base_t
            quad = [(index[i, j], s0, t0), (index[i, k], s1, t0), (index[i + 1, k], s1, t1), (index[i + 1, j], s0, t1)]
            for corner in ((0, 1, 2), (0, 2, 3)):
                corner = corner[::-1] if flip else corner
                a, b, c = (points.reshape(-1, 3)[quad[n][0]] for n in corner)
                if np.linalg.norm(np.cross(b - a, c - a)) < 1e-10:
                    continue
                tri.append([quad[n][0] for n in corner])
                uv.append([patch(fabric, quad[n][1], quad[n][2]) for n in corner])
    return points.reshape(-1, 3), np.array(tri), np.array(uv)


def merge(parts):
    co, tri, uv, zone, start = [], [], [], [], 0
    for (c, t, u), z in parts:
        co.append(c)
        tri.append(t + start)
        uv.append(u)
        zone.append(np.full(len(t), z, 'i4'))
        start += len(c)
    return np.concatenate(co).astype('f4'), np.concatenate(tri), np.concatenate(uv).astype('f4'), np.concatenate(zone)


def rigid(count, **share):
    out = np.zeros((count, len(BONES)), 'f4')
    for name, value in share.items():
        out[:, INDEX[name]] = value
    return out


def finish(kind, parts, weights=None, crease=50):
    co, tri, uv, zone = merge(parts)
    if weights is None:
        weights = rigid(len(co), head=1)
    elif callable(weights):
        weights = weights(co)
    return dict(co=co, tri=tri, uv=uv, zone=zone, weights=weights, kind=KINDS[kind], crease=crease)


def ball(center, radius, rows=7, cols=10, seed=0, bump=0.0):
    rng = np.random.default_rng(seed)
    e = np.linspace(-math.pi / 2, math.pi / 2, rows)[:, None]
    a = (np.arange(cols) / cols * TAU)[None, :]
    lump = 1 + bump * (rng.random((rows, cols)) - 0.5)
    lump[0], lump[-1] = 1, 1
    return center + aim(a, e) * radius * lump[..., None]


def around(cols):
    return (np.arange(cols) / cols * TAU)[None, :]


def shell(frame, a, height, lift):
    e = frame.elevation(a, height)
    return frame.head + aim(a, e) * (frame.radius(a, e) + lift)[..., None]


def beanie(frame):
    k = frame.k
    cols = 28
    a = around(cols)
    rim = frame.rim(a)
    cuff = [(0.004, 0.001), (-0.002, 0.006), (0.002, 0.011), (0.022, 0.0125), (0.042, 0.011), (0.047, 0.006)]
    low = np.concatenate([shell(frame, a, rim + h * k, lift) for h, lift in cuff])
    parts = [(sheet(low, 'knit', 2, [0, 0.07, 0.14, 0.36, 0.6, 0.72], flip=True), 3)]
    start = frame.elevation(a, rim + 0.041 * k)
    rows = []
    for t in (0, 0.14, 0.32, 0.5, 0.68, 0.84, 0.95, 1):
        e = start + (HIGH - start) * t
        loose = 0.006 + 0.016 * ease(t * 1.15) + 0.0022 * np.sin(a * 7 + 1.1) * math.sin(math.pi * min(1, t * 1.1))
        rows.append(frame.head + aim(a, e) * (frame.radius(a, e) + loose * k)[..., None] + np.array([0, 0, 0.012 * k * ease(t)]))
    parts.append((sheet(np.concatenate(rows), 'knit', 2, [0, 0.25, 0.5, 0.75, 1, 1.25, 1.45, 1.55], flip=True), 3))
    if frame.rig in ('girl', 'boy') or frame.name in ('knit', 'tweed'):
        top = rows[-1].mean((0, 1)) if rows[-1].ndim == 3 else rows[-1].mean(0)
        parts.append((sheet(ball(top + np.array([0, 0.018 * k, 0]), 0.031 * k, 8, 12, 3, 0.16), 'fur', 1, flip=True), 0))
    return finish('beanie', parts)


def tube(path, radii, cols, start_x=(1, 0, 0), noise=0.0, seed=1):
    path = np.asarray(path, 'f8')
    tangent = unit(np.gradient(path, axis=0))
    x = np.asarray(start_x, 'f8')
    rng = np.random.default_rng(seed)
    rows = []
    a = np.arange(cols) / cols * TAU
    for p, t, r in zip(path, tangent, radii):
        x = unit(x - t * (x @ t))
        z = np.cross(x, t)
        r = np.broadcast_to(np.asarray(r, 'f8'), (2,))
        ring = np.sin(a)[:, None] * x * r[0] - np.cos(a)[:, None] * z * r[1]
        rows.append(p + ring * (1 + noise * (rng.random(cols)[:, None] - 0.5)))
    return np.stack(rows)


def spline(points, count):
    points = np.asarray(points, 'f8')
    keys = np.concatenate([[2 * points[0] - points[1]], points, [2 * points[-1] - points[-2]]])
    out = []
    for u in np.linspace(0, len(points) - 1, count):
        i = min(int(u), len(points) - 2)
        t = u - i
        p0, p1, p2, p3 = keys[i:i + 4]
        out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.array(out)


def santa(frame):
    k = frame.k
    cols = 24
    a = around(cols)
    rim = frame.rim(a, 0.046, 0.012, -0.018)
    rng = np.random.default_rng(4)
    band = []
    for h, lift in ((0.006, 0.001), (-0.004, 0.010), (0.004, 0.0195), (0.022, 0.0235), (0.040, 0.0205), (0.050, 0.011), (0.047, 0.002)):
        band.append(shell(frame, a, rim + h * k, (lift + (rng.random(cols)[None] - 0.5) * 0.004) * k))
    parts = [(sheet(np.concatenate(band), 'fur', 4, [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1], flip=True), 0)]
    start = frame.elevation(a, rim + 0.036 * k)
    rows = []
    for t in (0, 0.2, 0.42):
        e = start + (HIGH - start) * t
        rows.append(frame.head + aim(a, e) * (frame.radius(a, e) + (0.007 + 0.012 * t) * k)[..., None])
    top = frame.radius(0, HIGH)
    side = 1
    keys = np.array([[0, top + 0.022, 0.008], [0.016 * side, top + 0.062, 0.022], [0.052 * side, top + 0.075, 0.036], [0.092 * side, top + 0.046, 0.046], [0.114 * side, top - 0.008, 0.05], [0.122 * side, top - 0.06, 0.05]])
    line = frame.head + spline(keys * np.array([k, k, k]), 11)
    radii = np.interp(np.linspace(0, 1, 11), [0, 0.2, 0.4, 0.6, 0.8, 1], [0.061, 0.046, 0.036, 0.028, 0.02, 0.011]) * k
    cone = tube(line, radii, cols, noise=0.1, seed=6)
    a1 = np.arange(cols) / cols * TAU
    crease = 1 + 0.05 * np.sin(a1 * 3 + np.linspace(0, 5, 11)[:, None])
    cone = line[:, None] + (cone - line[:, None]) * crease[..., None]
    rows = np.concatenate([np.concatenate(rows), cone])
    parts.append((sheet(rows, 'felt', 2, np.linspace(0, 2, 15)[:len(rows)], flip=True), 0))
    parts.append((sheet(ball(line[-1] - np.array([0, 0.016 * k, 0]), 0.031 * k, 8, 12, 5, 0.16), 'fur', 1, flip=True), 0))
    return finish('santa', parts, crease=70)


def straw(frame):
    k = frame.k
    cols = 32
    a = around(cols)
    line = frame.rim(a, 0.052, 0.034, 0.012)
    base = shell(frame, a, line, 0.004)
    flat = base - frame.head
    ring = flat[..., [0, 2]]
    level = flat[..., 1]
    top = frame.radius(0, HIGH) + 0.022 * k
    rows = [base]
    for t, scale in ((0.1, 1.0), (0.3, 0.985), (0.62, 0.94), (0.86, 0.88), (0.97, 0.8), (1.0, 0.68), (0.97, 0.36), (0.94, 0.0)):
        y = level * (1 - t) + top * t
        pinch = 1 - 0.1 * ease((t - 0.45) / 0.4) * np.exp(-((np.abs(np.sin(a)) - 0.72) / 0.28) ** 2) * (np.cos(a) > 0)
        dent = -0.012 * k * (scale < 0.5) * (1 - scale)
        rows.append(frame.head + np.stack([ring[..., 0] * scale * pinch, y + dent, ring[..., 1] * scale], -1))
    crown = np.concatenate(rows)
    parts = [(sheet(crown, 'straw', 4, [0, 0.12, 0.3, 0.58, 0.82, 0.92, 1, 1.4, 1.85], flip=True), 0)]
    ribbon = []
    for t, lift in ((0.015, 0.0006), (0.03, 0.0024), (0.27, 0.0022), (0.285, 0.0004)):
        y = level * (1 - t) + top * t
        out = unit(np.stack([ring[..., 0], np.zeros_like(y), ring[..., 1]], -1))
        ribbon.append(frame.head + np.stack([ring[..., 0], y, ring[..., 1]], -1) + out * lift)
    parts.append((sheet(np.concatenate(ribbon), 'black', 2, flip=True), 0))
    size = 0.078 * k
    under, over = [], []
    for s in (0, 0.25, 0.5, 0.75, 1):
        out = unit(np.stack([ring[..., 0], np.zeros_like(level), ring[..., 1]], -1))
        lift = k * (0.017 * np.sin(a) ** 2 * s ** 2 - 0.012 * np.abs(np.cos(a)) ** 1.5 * s ** 1.5 + 0.002 * np.sin(a * 5 + 1) * s)
        p = frame.head + np.stack([ring[..., 0], level, ring[..., 1]], -1) + out * size * s
        p[..., 1] += lift
        over.append(p + np.array([0, 0.0022 * (1 - s * 0.6), 0]))
        under.append(p - np.array([0, 0.0012, 0]))
    parts.append((sheet(np.concatenate(over + under[::-1]), 'straw', 4, [0, 0.25, 0.5, 0.75, 1, 1.06, 1.3, 1.55, 1.8, 2][:10]), 0))
    return finish('straw', parts, crease=42)


def glasses(frame):
    k = frame.k * (0.97 if frame.rig == 'woman' else 1)
    gap = abs(frame.eyes['L'][0] - frame.eyes['R'][0]) / 2
    n = 14
    a = np.arange(n) / n * TAU
    wide, tall = 0.0285 * k, 0.0225 * k
    round_x = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.72
    round_y = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.78
    front = frame.eye[2]
    for x in (-0.012, 0, 0.012):
        for y in (0.004, 0.012):
            hit = frame.cast((x, frame.eye[1] + y, frame.eye[2]), (0, 0, -1), 0.2)
            front = min(front, hit[2]) if hit is not None else front
    plane = min(front + 0.002, frame.eye[2] - 0.026 * k)
    parts, bends = [], []

    def place(x, y, lift=0.0):
        x = np.asarray(x, 'f8')
        return np.stack(np.broadcast_arrays(x, frame.eye[1] + 0.001 * k + y, plane + 3.2 * (np.abs(x) / k) ** 2.0 * k * 0.9 + lift), -1)

    for side in (-1, 1):
        middle = side * (gap + 0.0015 * k)
        skew = 0.0035 * k * side * round_x * (round_y > 0)
        outline = lambda grow, lift: place(middle + (wide + grow) * round_x, (tall + grow) * round_y + skew, lift)
        rim = np.stack([outline(-0.0012, 0.0012), outline(-0.0012, -0.002), outline(0.0026, -0.0022), outline(0.0032, 0.0016), outline(-0.0012, 0.0012)])
        parts.append((sheet(rim, 'black', 1), 0))
        lens = np.stack([outline(-0.0008, 0), outline(-0.013 * k, -0.0008), np.repeat(place([middle], 0.0, -0.001), n, 0)])
        parts.append((sheet(lens, 'glass', 1), 0))
    inner = gap - wide + 0.002 * k
    xs = np.linspace(-inner, inner, 5)
    bridge = np.stack([place(xs, 0.0055 * k + 0.002 * k * np.cos(xs / inner * 1.4) + dy, lift) for dy, lift in ((0.002, -0.001), (0.002, -0.0035), (-0.002, -0.0035), (-0.002, -0.001))], 1)
    parts.append((sheet(bridge, 'black', 1), 0))
    outer = gap + wide + 0.002 * k
    ear = frame.head[2] + 0.004 * k
    for side in (-1, 1):
        begin = place([side * outer], 0.0085 * k)[0]
        line = []
        for t in np.linspace(0, 1, 6):
            z = begin[2] + (ear - begin[2]) * t
            y = begin[1] - 0.004 * k * t
            hit = frame.cast((0, y, z), (side, 0, 0), 0.3)
            wall = min(abs(hit[0]) + 0.0025, 0.088 * k) if hit is not None else 0
            line.append([side * max(wall if t > 0.15 else 0, outer - 0.004 * k * t), y, z])
        for i in range(1, 5):
            line[i][0] = side * max(abs(line[i][0]), (abs(line[i - 1][0]) + abs(line[i + 1][0])) / 2)
        line.append([line[-1][0] * 0.99, line[-1][1] - 0.012 * k, ear + 0.013 * k])
        line.append([line[-1][0] * 0.97, line[-1][1] - 0.026 * k, ear + 0.019 * k])
        line = np.array(line)
        half = np.array([0.0032, 0.003, 0.0026, 0.0024, 0.0024, 0.0026, 0.003, 0.0024]) * k
        ring = np.stack([line + np.stack([np.full(8, sx * 0.0011), half * sy, np.zeros(8)], -1) for sx, sy in ((1, 1), (1, -1), (-1, -1), (-1, 1))], 1)
        parts.append((sheet(ring, 'black', 1), 0))
    return finish('glasses', parts, crease=40)


def scarf(frame):
    k = frame.k
    neck = frame.bone('neck')
    cols = 26
    a = np.arange(cols) / cols * TAU
    front = (np.cos(a) + 1) / 2
    level = neck[1] + k * (0.024 - 0.05 * front ** 1.5)
    dirs = aim(a, 0.0)
    reach = np.empty(cols)
    for i in range(cols):
        found = []
        for h in (0.0, 0.02, 0.035):
            hit = frame.cast((0, level[i] + h * k, neck[2] - 0.008 * k), dirs[i], 0.3)
            found.append(np.linalg.norm((hit - np.array([0, level[i] + h * k, neck[2] - 0.008 * k]))) if hit is not None else 0.06)
        reach[i] = np.clip(np.median(found), 0.056 * k, 0.106 * k)
    for _ in range(4):
        reach = np.maximum(reach, (np.roll(reach, 1) + np.roll(reach, -1)) / 2)
        reach = (np.roll(reach, 1) + np.roll(reach, -1) + 2 * reach) / 4
    parts = []
    minor = 10
    phi = np.arange(minor) / minor * TAU
    loops = ((0.016, 0.0, 0.017, 0.030, 0.4, 0.007), (-0.018, 0.013, 0.019, 0.033, 2.6, -0.011))
    for index, (up, out, thick, tall, phase, tip) in enumerate(loops):
        rows = []
        for f in phi:
            fold = 1 + 0.17 * np.sin(3 * f + 2 * a + phase) + 0.09 * np.sin(5 * f - 3 * a + phase * 2)
            r = reach + k * (0.004 + out + thick + thick * np.cos(f) * fold - 0.35 * tall * np.sin(f) * (0.4 + 0.6 * (index == 1)))
            y = level + k * (up + tall * np.sin(f) * (0.92 + 0.08 * fold) + tip * np.sin(a + 0.5))
            rows.append(np.stack([np.sin(a) * r, y, neck[2] - 0.008 * k - np.cos(a) * r], -1))
        rows.append(rows[0])
        parts.append((sheet(np.stack(rows), 'knit', 2, np.linspace(0, 2, minor + 1)), 3))
    ring = sum(len(p[0][0]) for p in parts)
    for side, length, wide, lean, depth in ((-1, 0.33, 0.047, 0.018, 0.012), (1, 0.25, 0.043, 0.01, 0.024)):
        rows = []
        steps = max(5, int(length * k / 0.034))
        previous = None
        for i in range(steps + 1):
            t = i / steps
            x = side * k * (0.026 + lean * t * 1.6)
            y = level[0] - k * (0.012 + length * t)
            surface = []
            for dx in (-0.8, 0, 0.8):
                hit = frame.cast((x + dx * wide * k, y, 0.05), (0, 0, -1), 0.6)
                if hit is not None:
                    surface.append(hit[2])
            z = (min(surface) if surface else (previous if previous is not None else -0.1)) - depth * k
            z = min(z, -reach[0] + neck[2] - 0.02 * k) if i == 0 else min(z, previous + 0.006)
            previous = z
            width = wide * k * (0.72 + 0.28 * ease(t * 2.2))
            row = []
            for j in range(10):
                f = j / 10 * TAU
                wave = 0.0045 * k * math.sin(f * 2 + 1.2 + t * 2) * (0.6 + 0.4 * t)
                row.append([x + width * math.cos(f), y - 0.004 * math.sin(f * 3), z - 0.0085 * k * math.sin(f) + (wave if math.sin(f) >= -0.01 else -wave * 0.4)])
            rows.append(row)
        rows = np.array(rows)
        cap = np.repeat(rows[-1:].mean(1, keepdims=True), 10, 1)
        parts.append((sheet(np.concatenate([rows, cap]), 'knit', 1, list(np.linspace(0, 2, steps + 1)) + [2]), 3))

    def bind(co):
        weights = frame.torso(co)
        weights[:ring] = weights[:ring] * 0.5 + rigid(ring, neck=0.4, chest=0.6) * 0.5
        return weights

    return finish('scarf', parts, bind, crease=75)


def block(center, half, rows=9, cols=18, power=5.0, taper=0.0):
    e = np.linspace(-math.pi / 2, math.pi / 2, rows)[:, None]
    a = (np.arange(cols) / cols * TAU + math.pi / cols)[None, :]
    d = aim(a, e)
    size = (np.abs(d) ** power).sum(-1) ** (-1 / power)
    p = d * size[..., None]
    p[..., 0] *= 1 - taper * ease((p[..., 1] + 0.2) / 1.2)
    return center + p * np.asarray(half)


def backpack(frame):
    k = {'man': 1.0, 'woman': 0.93, 'girl': 0.72, 'boy': 0.72}[frame.rig]
    chest, neck = frame.bone('chest'), frame.bone('neck')
    top = neck[1] - 0.055 * k
    half = np.array([0.142, 0.205, 0.072]) * k
    middle = top - half[1]
    back = []
    for y in np.linspace(middle - half[1] * 0.5, top - 0.06 * k, 5):
        for x in (-0.06, 0, 0.06):
            hit = frame.cast((x * k, y, 0), (0, 0, 1), 0.5)
            if hit is not None:
                back.append(hit[2])
    wall = float(np.percentile(back, 70))
    center = np.array([0, middle, wall + half[2] - 0.006 * k])
    parts = [(sheet(block(center, half, 11, 20, 4.2, 0.1), 'nylon', 2, np.linspace(0, 2, 11), flip=True), 3)]
    parts.append((sheet(block(center + np.array([0, -0.075 * k, half[2] * 1.02]), half * np.array([0.78, 0.44, 0.42]), 8, 16, 4.5, 0.04), 'nylon', 1, flip=True), 3))
    parts.append((sheet(block(center + np.array([0, half[1] * 0.62, half[2] * 0.62]), half * np.array([0.93, 0.34, 0.5]), 7, 16, 3.2, 0.1), 'nylon', 1, flip=True), 3))
    handle = spline([[-0.03 * k, 0, 0], [-0.018 * k, 0.026 * k, 0], [0.018 * k, 0.026 * k, 0], [0.03 * k, 0, 0]], 7) + center + np.array([0, half[1] - 0.006 * k, -0.03 * k])
    parts.append((sheet(tube(handle, [(0.004 * k, 0.009 * k)] * 7, 6, (0, 1, 0)), 'black', 1, flip=True), 0))
    body = sum(len(p[0][0]) for p in parts)
    broad = {'man': 0.098, 'woman': 0.084, 'girl': 0.068, 'boy': 0.068}[frame.rig]
    for side in (-1, 1):
        peak = frame.cast((side * broad, neck[1] - 0.12 * k, neck[2] - 0.005), (0, 1, 0), 0.165 * k)
        high = peak[1] if peak is not None else neck[1]
        keys = [[side * broad * 0.72, top - 0.035 * k, wall + 0.018 * k]]
        behind = frame.cast((side * broad * 0.92, high - 0.045 * k, 0), (0, 0, 1), 0.5)
        keys.append([side * broad * 0.92, high - 0.035 * k, (behind[2] if behind is not None else wall)])
        keys.append([side * broad, high, neck[2] - 0.004])
        for drop, wide in ((0.055, 1.06), (0.12, 1.14), (0.19, 1.24), (0.25, 1.38)):
            hit = frame.cast((side * broad * wide, high - drop * k, 0), (0, 0, -1), 0.5)
            keys.append([side * broad * wide, high - drop * k, hit[2] if hit is not None else keys[-1][2] + 0.02])
        flank = frame.cast((0, high - 0.33 * k, neck[2] - 0.01), (side, 0, 0), 0.6)
        reach = min(abs(flank[0]), 0.19 * k) if flank is not None else 0.15 * k
        keys.append([side * reach, high - 0.335 * k, neck[2] - 0.01])
        keys.append([side * half[0] * 0.8, center[1] - half[1] * 0.62, wall + 0.03 * k])
        line = spline(keys, 24)

        def over(p, i):
            p = np.array(frame.clear(p, 0.007))
            if p[1] > high - 0.3 * k:
                for x in (-0.018, 0, 0.018):
                    if p[2] > neck[2] + 0.012 * k:
                        hit = frame.cast((p[0] + x * k, p[1], neck[2]), (0, 0, 1), 0.5)
                        if hit is not None:
                            p[2] = max(p[2], hit[2] + 0.006)
                    elif p[2] < neck[2] - 0.045 * k:
                        hit = frame.cast((p[0] + x * k, p[1], neck[2]), (0, 0, -1), 0.5)
                        if hit is not None:
                            p[2] = min(p[2], hit[2] - 0.006)
                    if p[1] > high - 0.07 * k:
                        hit = frame.cast((p[0] + x * k, high - 0.12 * k, p[2]), (0, 1, 0), 0.165 * k)
                        if hit is not None:
                            p[1] = max(p[1], hit[1] + 0.006)
            return p

        solid = [over(p, i) for i, p in enumerate(line)]
        for _ in range(3):
            solid = [solid[0]] + [over((solid[i - 1] + 2 * solid[i] + solid[i + 1]) / 4, i) for i in range(1, 23)] + [solid[-1]]
        solid = np.array(solid)
        tangent = unit(np.gradient(solid, axis=0))
        rows = []
        for i, p in enumerate(solid):
            q, n, _, _ = frame.tree.find_nearest(Vector(p))
            n = unit(np.array(n))
            t = i / 23
            half_width = k * (0.026 if t < 0.62 else 0.026 + (0.0105 - 0.026) * ease((t - 0.62) / 0.12))
            across = unit(np.cross(tangent[i], n))
            if across @ np.array([side, 0, 0]) < 0 and abs(across[0]) > 0.3:
                across = -across
            if rows and across @ last < 0:
                across = -across
            last = across
            thick = 0.0055 * k
            rows.append([p - across * half_width, p - across * half_width * 0.7 + n * thick, p + across * half_width * 0.7 + n * thick, p + across * half_width])
        parts.append((sheet(np.array(rows), 'nylon', 1, np.linspace(0, 3, 24), wrap=False, flip=side > 0), 3))

    def bind(co):
        weights = frame.torso(co, ('neck', 'chest', 'spine1', 'spine', 'hips', 'clavicleL', 'clavicleR'))
        weights[:body] = rigid(body, chest=0.7, spine1=0.3)
        return weights

    return finish('pack', parts, bind, crease=48)


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def pose(frame, clip, at):
    folder = os.path.join(ROOT, 'public', 'assets', 'people')
    meta = json.load(open(os.path.join(folder, 'clips.json'), encoding='utf8'))
    words = np.fromfile(os.path.join(folder, 'clips.bin'), '<u2')
    group = 'm' if frame.rig in ('man', 'boy') else 'f'
    entry = next(c for c in meta['clips'] if c['name'] == clip and c['set'] == group)
    stride = 3 + len(BONES) * 3
    row = words[entry['at'] // 2 + stride * int(entry['frames'] * at):][:stride]
    hips = row[:3].astype('<u2').view('<i2') / 16000 * frame.place[0, 1]
    spin = []
    for b in range(len(BONES)):
        a = row[3 + b * 3:6 + b * 3].astype(int)
        big = (a[0] >> 15) | ((a[1] >> 15) << 1)
        c = ((a & 32767) / 32767 - 0.5) * math.sqrt(2)
        q = np.zeros(4)
        for i in range(3):
            q[(big + 1 + i) & 3] = c[i]
        q[big] = math.sqrt(max(0, 1 - (c ** 2).sum()))
        spin.append(quat_matrix(q) @ frame.turn[b].T)
    where = np.zeros((len(BONES), 3))
    where[0] = hips
    for b in range(1, len(BONES)):
        p = meta['parents'][b]
        where[b] = where[p] + spin[p] @ (frame.place[b] - frame.place[p])
    return where, spin


def handset(frame, kind):
    k = {'man': 1.0, 'woman': 1.0, 'girl': 0.92, 'boy': 0.92}[frame.rig]
    where, spin = pose(frame, {'phone': 'phone', 'call': 'call', 'photo': 'photo'}[kind], 0.5)
    at = lambda name: where[INDEX[name]]
    skin = lambda name, p: where[INDEX[name]] + spin[INDEX[name]] @ (np.asarray(p) - frame.place[INDEX[name]])
    eye = skin('head', frame.eye)
    hand, thumb, index, fingers = at('handR'), at('thumbTipR'), at('indexTipR'), at('fingersTipR')
    knuckle = (at('indexR') + at('fingersR')) / 2
    if kind == 'phone':
        center = knuckle * 0.45 + (index + fingers) / 2 * 0.35 + thumb * 0.2
        normal = unit(eye - center)
        reach = unit(knuckle - hand)
        up = np.array([0, 1, 0]) * 0.55 + reach * 0.6
    elif kind == 'call':
        side = 1 if hand[0] > 0 else -1
        ear = skin('head', frame.head + np.array([side * 0.088 * k, -0.05 * k, 0.008]))
        mouth = skin('head', frame.eye + np.array([side * 0.045 * k, -0.075 * k, -0.005]))
        up = ear - mouth
        center = ear - unit(up) * 0.045 + np.array([side * 0.012, 0, 0])
        normal = -(center - skin('head', frame.head + np.array([0, -0.06 * k, 0.0])))
        grip = (knuckle + thumb + fingers) / 3
        center = center * 0.6 + grip * 0.4
    else:
        left = (at('thumbTipL') + at('indexTipL')) / 2
        right = (thumb + index) / 2
        center = (left + right) / 2
        normal = unit(eye - center)
        up = left - right
    normal = unit(normal)
    up = unit(up - normal * (up @ normal))
    across = np.cross(up, normal)
    if kind == 'phone':
        center = center - normal * 0.004
    half = np.array([0.0355, 0.0735, 0.0042])
    outline = []
    for angle in np.arange(12) / 12 * TAU:
        c, s = math.cos(angle), math.sin(angle)
        outline.append([math.copysign(abs(c) ** 0.35, c), math.copysign(abs(s) ** 0.2, s)])
    outline = np.array(outline)
    axes = np.stack([across, up, normal], 1)
    rows = []
    for depth, scale in ((1, 0.0), (1.0, 0.95), (0.6, 1.0), (-0.6, 1.0), (-1, 0.94), (-1, 0.0)):
        local = np.stack([outline[:, 0] * half[0] * (scale if scale < 0.5 else 1 - (1 - scale) * 0.8), outline[:, 1] * half[1] * (scale if scale < 0.5 else 1 - (1 - scale) * 0.4), np.full(12, depth * half[2])], -1)
        rows.append(center + local @ axes.T)
    rows = np.stack(rows)
    b = INDEX['handR']
    rows = (rows - where[b]) @ spin[b] + frame.place[b]
    parts = [(sheet(rows[:2], 'glass', 1), 0), (sheet(rows[1:], 'black', 1), 0)]
    return finish(kind, parts, lambda co: rigid(len(co), handR=1), crease=35)


MAKERS = {'beanie': beanie, 'santa': santa, 'straw': straw, 'glasses': glasses, 'scarf': scarf, 'pack': backpack}


def make(kind, frame):
    return MAKERS[kind](frame) if kind in MAKERS else handset(frame, kind)
