import json, math, os, struct
import numpy as np
from scipy import ndimage
from vegetation_sprites import SRC

LAYOUT = json.load(open(os.path.join(SRC, 'layout.json'), encoding='utf8')) if os.path.exists(os.path.join(SRC, 'layout.json')) else {}
BARKS = ['fir', 'araucaria', 'leafy', 'ipe', 'birch', 'palm']
UP = np.array([0.0, 1.0, 0.0])
_silhouettes = {}


def normal(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def polar(yaw, pitch=0.0):
    return np.array([math.cos(yaw) * math.cos(pitch), math.sin(pitch), math.sin(yaw) * math.cos(pitch)])


def rotate(v, axis, angle):
    axis = normal(axis)
    c, s = math.cos(angle), math.sin(angle)
    return v * c + np.cross(axis, v) * s + axis * (axis @ v) * (1 - c)


def bezier(a, b, c, d, t):
    t = np.asarray(t)[:, None]
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3


def silhouette(name, samples=64):
    if name not in _silhouettes:
        a = np.load(os.path.join(SRC, 'cards', name + '.npz'))['a'].astype(np.float32) > 0.35
        h, w = a.shape
        rows = []
        for i in range(samples):
            band = a[int(i / samples * h):max(int((i + 1) / samples * h), int(i / samples * h) + 1)].any(0)
            xs = np.nonzero(band)[0]
            rows.append((xs[0] / w, (xs[-1] + 1) / w) if len(xs) else (0.5, 0.5))
        rows = np.array(rows[::-1])
        full = np.nonzero(rows[:, 1] > rows[:, 0])[0]
        _silhouettes[name] = (rows, full[0] / samples, (full[-1] + 1) / samples)
    return _silhouettes[name]


def extents(name, stops):
    rows, low, high = silhouette(name)
    n = len(rows)
    out = []
    for i, s in enumerate(stops):
        lo = (stops[i - 1] + s) / 2 if i else s
        hi = (stops[i + 1] + s) / 2 if i < len(stops) - 1 else s
        a, b = int(np.clip(math.floor(lo * n) - 1, 0, n - 1)), int(np.clip(math.ceil(hi * n) + 1, 1, n))
        part = rows[a:b]
        part = part[part[:, 1] > part[:, 0]]
        out.append((max(0.0, part[:, 0].min() - 0.012), min(1.0, part[:, 1].max() + 0.012)) if len(part) else (0.45, 0.55))
    return np.array(out)


class Part:
    def __init__(self):
        self.P, self.N, self.UV, self.C, self.I, self.T = [], [], [], [], [], []
        self.count = 0

    def add(self, P, N, UV, C, I):
        self.P.append(np.asarray(P, np.float64))
        self.N.append(np.asarray(N, np.float64))
        self.UV.append(np.asarray(UV, np.float64))
        self.C.append(np.asarray(C, np.float64))
        self.I.append(np.asarray(I, np.int64).reshape(-1, 3) + self.count)
        self.count += len(P)

    def arrays(self):
        if not self.P:
            return None
        return np.concatenate(self.P), np.concatenate(self.N), np.concatenate(self.UV), np.concatenate(self.C), np.concatenate(self.I)

    @property
    def triangles(self):
        return sum(len(i) for i in self.I)


class Plant:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.leaf, self.bark = Part(), Part()

    def tube(self, points, radii, sides, bark, tile=1.2, phase=0.5, cap=False, weight=0.0, part=None, rect=None, flare=None, roots=0, lit=0.0):
        pts = np.asarray(points, float)
        n = len(pts)
        tangent = normal(np.gradient(pts, axis=0))
        ref = np.array([1.0, 0, 0]) if abs(tangent[0][0]) < 0.9 else np.array([0, 0, 1.0])
        side = normal(np.cross(tangent[0], ref))
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        turns = max(1, round(2 * math.pi * float(radii[0]) / tile))
        P, N, UV, C = [], [], [], []
        layer = BARKS.index(bark) / 8 if bark else 0
        for i in range(n):
            side = normal(side - tangent[i] * (side @ tangent[i]))
            other = np.cross(tangent[i], side)
            for k in range(sides + 1):
                a = 2 * math.pi * k / sides
                d = side * math.cos(a) + other * math.sin(a)
                r = radii[i]
                if roots and flare is not None:
                    r *= 1 + flare[i] * (0.55 + 0.45 * math.cos(a * roots + 1.3))
                P.append(pts[i] + d * r)
                N.append(d)
                if rect is None:
                    UV.append((k / sides * turns, -length[i] / tile))
                elif rect[4]:
                    UV.append((rect[0] + (rect[2] - rect[0]) * length[i] / length[-1], rect[1] + (rect[3] - rect[1]) * (0.08 + 0.84 * abs(2 * k / sides - 1))))
                else:
                    UV.append((rect[0] + (rect[2] - rect[0]) * (0.08 + 0.84 * abs(2 * k / sides - 1)), rect[3] + (rect[1] - rect[3]) * (0.02 + 0.96 * length[i] / length[-1])))
                C.append((phase, max(lit, weight * i / max(1, n - 1)), layer))
        I = []
        row = sides + 1
        for i in range(n - 1):
            for k in range(sides):
                a, b, c, d = i * row + k, i * row + k + 1, (i + 1) * row + k, (i + 1) * row + k + 1
                I += [(a, c, b), (b, c, d)]
        if cap:
            P.append(pts[-1] + tangent[-1] * radii[-1] * 0.6)
            N.append(tangent[-1])
            UV.append(UV[(n - 1) * row])
            C.append(C[-1])
            top = len(P) - 1
            I += [((n - 1) * row + k, top, (n - 1) * row + k + 1) for k in range(sides)]
        (part or self.bark).add(P, N, UV, C, I)

    def strip(self, name, root, direction, up, length, width=1.0, segs=3, fold=0.0, droop=0.0, lift=0.0, twist=0.0, phase=None, flutter=(0.1, 1.0), cols=3, mirror=False, span=(0.0, 1.0), trim=True, bow=0.0):
        rng = self.rng
        info = LAYOUT[name]
        x0, y0, x1, y1 = info['rect']
        w = info['size'][0] / info['size'][1] * length * width
        stops = np.linspace(span[0], span[1], segs + 1)
        if trim:
            _, low, high = silhouette(name)
            stops = np.linspace(max(span[0], low), min(span[1], high), segs + 1)
        ext = extents(name, stops) if trim else np.tile([0.01, 0.99], (segs + 1, 1))
        ox = info['origin'][0]
        d, n = normal(direction), normal(up)
        side = normal(np.cross(d, n))
        n = np.cross(side, d)
        p = np.asarray(root, float) + d * length * stops[0]
        phase = rng.random() if phase is None else phase
        P, N, UV, C = [], [], [], []
        previous = stops[0]
        for i, s in enumerate(stops):
            u = (s - stops[0]) / max(1e-6, stops[-1] - stops[0])
            if i:
                bend = -(droop * (u - (i - 1) / segs)) + lift * (u ** 2.2 - ((i - 1) / segs) ** 2.2)
                d = rotate(d, side, bend)
                n = np.cross(side, d)
                p = p + d * length * (s - previous)
                previous = s
            sd = rotate(side, d, twist * u) if twist else side
            nn = np.cross(sd, d)
            left, right = (ext[i][0] - ox) * w, (ext[i][1] - ox) * w
            if mirror:
                left, right = -right, -left
                ul, ur = ext[i][1], ext[i][0]
            else:
                ul, ur = ext[i][0], ext[i][1]
            v = y1 + (y0 - y1) * s
            points = [(left, ul), (0.0, ox), (right, ur)] if cols == 3 else [(left, ul), (right, ur)]
            for off, tex in points:
                q = p + sd * off * math.cos(fold) - nn * abs(off) * math.sin(fold)
                if bow and cols == 3 and off == 0:
                    q = q + nn * bow * w * math.sin(math.pi * min(1, 0.15 + 0.7 * u))
                P.append(q)
                N.append(nn)
                UV.append((x0 + (x1 - x0) * tex, v))
                C.append((phase, flutter[0] + (flutter[1] - flutter[0]) * max(u, min(1, abs(off) / (w * 0.5 + 1e-6)) * 0.6), 0))
        I = []
        for i in range(segs):
            for k in range(cols - 1):
                a, b, c, e = i * cols + k, i * cols + k + 1, (i + 1) * cols + k, (i + 1) * cols + k + 1
                I += [(a, b, c), (b, e, c)] if (i + k) % 2 else [(a, e, c), (a, b, e)]
        self.leaf.add(P, N, UV, C, I)
        return p


class Shade:
    def __init__(self, part, cell=0.28, cover=0.55, extra=None, seed=2):
        P, _, _, _, I = part.arrays()
        rng = np.random.default_rng(seed)
        a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
        area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        count = max(20000, len(I) * 6)
        pick = rng.choice(len(I), count, p=area / area.sum())
        r1, r2 = np.sqrt(rng.random(count)), rng.random(count)
        pts = a[pick] * (1 - r1)[:, None] + b[pick] * (r1 * (1 - r2))[:, None] + c[pick] * (r1 * r2)[:, None]
        self.cell = cell
        self.low = P.min(0) - cell * 2
        shape = np.ceil((P.max(0) + cell * 2 - self.low) / cell).astype(int) + 1
        grid = np.zeros(shape)
        idx = np.floor((pts - self.low) / cell).astype(int)
        np.add.at(grid, tuple(idx.T), area.sum() / count * cover)
        self.density = ndimage.gaussian_filter(grid / cell ** 3 * 0.5, 0.8)

    def light(self, P, rays=56, steps=15, reach=4.2, start=0.22):
        i = np.arange(rays) + 0.5
        y = 1 - 2 * i / rays
        r = np.sqrt(1 - y * y)
        a = math.pi * (1 + math.sqrt(5)) * i
        dirs = np.stack([r * np.cos(a), y, r * np.sin(a)], 1)
        dist = np.linspace(start, reach, steps)
        step = dist[1] - dist[0]
        through = np.empty((len(P), rays), np.float32)
        for k, d in enumerate(dirs):
            q = P[:, None, :] + d[None, None, :] * dist[None, :, None]
            coords = ((q - self.low) / self.cell - 0.5).reshape(-1, 3).T
            rho = ndimage.map_coordinates(self.density, coords, order=1, mode='constant', cval=0).reshape(len(P), steps)
            below = q[..., 1] < 0
            rho = np.where(below, 1.2, rho)
            through[:, k] = np.exp(-rho.sum(1) * step)
        weight = 0.3 + 0.7 * np.clip(dirs[:, 1] + 0.25, 0, 1)
        ao = (through * weight).sum(1) / weight.sum()
        bent = normal((through[:, :, None] * dirs[None]).sum(1) + np.array([0, 1e-3, 0]))
        return ao, bent


def finish(plant, shade, height, normals, ao_gamma=0.8, ao_floor=0.12, sway_power=1.8):
    out = {}
    for key, part in (('leaf', plant.leaf), ('bark', plant.bark)):
        data = part.arrays()
        if data is None:
            continue
        P, N, UV, C, I = data
        ao, bent = shade.light(P) if shade else (np.ones(len(P)), N)
        ao = ao_floor + (1 - ao_floor) * np.clip(ao / 0.82, 0, 1) ** ao_gamma
        if key == 'leaf':
            N = normals(P, N, bent)
        else:
            N = normal(N)
        sway = np.clip(P[:, 1] / height, 0, 1) ** sway_power
        color = np.stack([ao, sway, C[:, 0], np.where(key == 'bark', C[:, 2], C[:, 1])], 1)
        out[key] = (P.astype(np.float32), N.astype(np.float32), UV.astype(np.float32), np.clip(color * 255 + 0.5, 0, 255).astype(np.uint8), I.astype(np.uint32))
    return out


def write_glb(path, meshes):
    views, accessors, nodes, items, blob = [], [], [], [], bytearray()

    def push(data, kind, comp, target, bounds=False, normalized=False):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': data.nbytes, 'target': target})
        blob.extend(data.tobytes())
        acc = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(data) if kind != 'SCALAR' else data.size, 'type': kind}
        if bounds:
            acc['min'], acc['max'] = [float(v) for v in data.min(0)], [float(v) for v in data.max(0)]
        if normalized:
            acc['normalized'] = True
        accessors.append(acc)
        return len(accessors) - 1

    for name, (P, N, UV, C, I) in meshes.items():
        attributes = {'POSITION': push(P, 'VEC3', 5126, 34962, True), 'NORMAL': push(N, 'VEC3', 5126, 34962), 'TEXCOORD_0': push(UV, 'VEC2', 5126, 34962), 'COLOR_0': push(C, 'VEC4', 5121, 34962, normalized=True)}
        index = push(I.reshape(-1).astype(np.uint16 if len(P) < 65536 else np.uint32), 'SCALAR', 5123 if len(P) < 65536 else 5125, 34963)
        items.append({'name': name, 'primitives': [{'attributes': attributes, 'indices': index, 'material': 0}]})
        nodes.append({'name': name, 'mesh': len(items) - 1})
    doc = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': items, 'materials': [{'name': 'vegetation'}], 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    blob.extend(b'\0' * (-len(blob) % 4))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(blob)))
        f.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
