import json, math, os, struct
import numpy as np
from vegetation_shapes import CELLS, SIDE, rect

UP = np.array([0.0, 1.0, 0.0])
GOLDEN = math.pi * (3 - math.sqrt(5))
HUES = ['leaf', 'deep', 'bloom', 'bark', 'pale', 'palm', 'stem', 'coconut', 'white', 'yellow', 'pink', 'heart', 'cattail', 'pine', 'rib', 'dry']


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
    t = np.asarray(t, float)[:, None]
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3


def step(low, high, value):
    t = np.clip((np.asarray(value, float) - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def across(direction):
    side = np.cross(direction, UP)
    return normal(side) if np.linalg.norm(side) > 0.08 else np.array([1.0, 0, 0])


def globe(detail):
    g = (1 + math.sqrt(5)) / 2
    points = [normal(p) for p in [(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]]
    faces = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(detail):
        known, split = {}, []

        def middle(a, b):
            key = (min(a, b), max(a, b))
            if key not in known:
                known[key] = len(points)
                points.append(normal(points[a] + points[b]))
            return known[key]

        for a, b, c in faces:
            ab, bc, ca = middle(a, b), middle(b, c), middle(c, a)
            split += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        faces = split
    return np.array(points), np.array(faces)


GLOBES = [globe(0), globe(1), globe(2)]


class Plant:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.P, self.N, self.UV, self.C, self.I = [], [], [], [], []
        self.count = 0

    def add(self, P, N, uv, C, I, hue):
        uv = np.asarray(uv, float)
        shift = HUES.index(hue)
        self.P.append(np.asarray(P, float))
        self.N.append(normal(N))
        self.UV.append(np.stack([(shift + np.clip(uv[:, 0], 0.001, 0.999)) / len(HUES), uv[:, 1]], 1))
        self.C.append(np.asarray(C, float))
        self.I.append(np.asarray(I, int).reshape(-1, 3) + self.count)
        self.count += len(P)

    @property
    def triangles(self):
        return sum(len(i) for i in self.I)

    def tube(self, points, radii, sides, cell, hue, phase=0.5, flutter=0.0, ao=(1.0, 1.0), flare=0.0, roots=5, cap=False):
        pts = np.asarray(points, float)
        n = len(pts)
        radii = np.broadcast_to(np.asarray(radii, float), n)
        x0, y0, x1, y1 = rect(cell)
        tangent = normal(np.gradient(pts, axis=0))
        side = across(tangent[0])
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        P, N, uv, C, I = [], [], [], [], []
        for i in range(n):
            t = length[i] / length[-1]
            side = normal(side - tangent[i] * (side @ tangent[i]))
            other = np.cross(tangent[i], side)
            for k in range(sides + 1):
                a = 2 * math.pi * k / sides
                d = side * math.cos(a) + other * math.sin(a)
                bulge = 1 + flare * math.exp(-length[i] / (radii[0] * 2.2)) * (0.75 + 0.35 * math.cos(a * roots + 1.3)) if flare else 1
                P.append(pts[i] + d * radii[i] * bulge)
                N.append(d)
                uv.append((x0 + (x1 - x0) * abs(2 * k / sides - 1), y1 + (y0 - y1) * t))
                C.append((ao[0] + (ao[1] - ao[0]) * t, 0, phase, flutter * t))
        row = sides + 1
        for i in range(n - 1):
            for k in range(sides):
                a, b, c, d = i * row + k, i * row + k + 1, (i + 1) * row + k, (i + 1) * row + k + 1
                I += [(a, c, b), (b, c, d)]
        if cap:
            P.append(pts[-1] + tangent[-1] * radii[-1] * 0.8)
            N.append(tangent[-1])
            uv.append(uv[-1])
            C.append(C[-1])
            top = len(P) - 1
            I += [((n - 1) * row + k, top, (n - 1) * row + k + 1) for k in range(sides)]
        self.add(P, N, uv, C, I, hue)

    def strip(self, cell, root, direction, up, length, width, segs=3, fold=0.0, droop=0.0, lift=0.0, hue='leaf', phase=None, flutter=(0.1, 1.0), ao=(0.5, 1.0), cols=3, shape=None, puffed=0.35, bright=0.0):
        phase = self.rng.random() if phase is None else phase
        x0, y0, x1, y1 = rect(cell)
        d = normal(direction)
        side = np.cross(d, normal(up))
        side = normal(side) if np.linalg.norm(side) > 1e-3 else across(d)
        n = np.cross(side, d)
        p = np.asarray(root, float)
        P, N, uv, C, I = [], [], [], [], []
        for i in range(segs + 1):
            t = i / segs
            if i:
                bend = -droop / segs + lift * (t ** 2.2 - ((i - 1) / segs) ** 2.2)
                d = rotate(d, side, bend)
                n = np.cross(side, d)
                p = p + d * length / segs
            half = width * 0.5 * (shape(t) if shape else 1)
            for k in range(cols):
                off = 2 * k / (cols - 1) - 1
                P.append(p + side * off * half * math.cos(fold) - n * abs(off) * half * math.sin(fold))
                N.append(n + side * off * puffed + UP * bright)
                uv.append((x0 + (x1 - x0) * (off * 0.5 + 0.5), y1 + (y0 - y1) * t))
                C.append((ao[0] + (ao[1] - ao[0]) * t, 0, phase, flutter[0] + (flutter[1] - flutter[0]) * t))
        for i in range(segs):
            for k in range(cols - 1):
                a, b, c, e = i * cols + k, i * cols + k + 1, (i + 1) * cols + k, (i + 1) * cols + k + 1
                I += [(a, b, c), (b, e, c)] if (i + k) % 2 else [(a, e, c), (a, b, e)]
        self.add(P, N, uv, C, I, hue)
        return p, d

    def card(self, cell, center, grow, face, size, lit, hue='leaf', phase=0.5, flutter=(0.25, 1.0), ratio=1.0):
        x0, y0, x1, y1 = rect(cell)
        grow = normal(grow)
        side = normal(np.cross(grow, face))
        half = size * 0.5
        P = [center + side * half * ratio * a + grow * half * b for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1))]
        N, ao = lit(np.array(P))
        C = [(ao[k], 0, phase, flutter[0] if k < 2 else flutter[1]) for k in range(4)]
        self.add(P, N, [(x0, y1), (x1, y1), (x0, y0), (x1, y0)], C, [(0, 1, 2), (1, 3, 2)], hue)

    def ball(self, center, radii, detail, lit=None, hue='deep', phase=0.5, flutter=0.12, rough=0.0, ao=0.6, cell='solid'):
        points, faces = GLOBES[detail]
        x0, y0, x1, y1 = rect(cell, 12)
        push = 1 + rough * self.rng.uniform(-1, 1, len(points))[:, None]
        P = np.asarray(center) + points * np.asarray(radii) * push
        N, shade = lit(P) if lit else (points / np.asarray(radii), np.full(len(P), ao))
        uv = np.stack([x0 + (x1 - x0) * (points[:, 0] * 0.5 + 0.5), y0 + (y1 - y0) * (points[:, 1] * 0.5 + 0.5)], 1)
        C = np.stack([shade, np.zeros(len(P)), np.full(len(P), phase), np.full(len(P), flutter)], 1)
        self.add(P, N, uv, C, faces, hue)

    def skirt(self, center, top, low, radius, points, hue='deep', phase=0.5, jag=0.24, ao=(0.3, 0.9), turn=0.0, flutter=0.2, tilt=0.7, sink=0.0):
        x0, y0, x1, y1 = rect('solid', 12)
        middle = ((x0 + x1) / 2, (y0 + y1) / 2)
        P, N, C = [np.array([center[0], top, center[2]])], [UP], [(ao[0], 0, phase, flutter * 0.3)]
        rim = points * 2
        for k in range(rim):
            a = turn + 2 * math.pi * k / rim
            tip = k % 2 == 0
            r = radius * (1 if tip else 1 - jag)
            P.append(np.array([center[0] + math.cos(a) * r, low - (sink if tip else 0), center[2] + math.sin(a) * r]))
            N.append(polar(a) + UP * tilt)
            C.append((ao[1], 0, phase, flutter))
        self.add(P, N, [middle] * len(P), C, [(0, 1 + (k + 1) % rim, 1 + k) for k in range(rim)], hue)

    def finish(self, height, power=1.8):
        P, N, UV, C, I = (np.concatenate(v) for v in (self.P, self.N, self.UV, self.C, self.I))
        C[:, 1] = np.clip(P[:, 1] / height, 0, 1) ** power
        return P.astype(np.float32), N.astype(np.float32), UV.astype(np.float32), np.clip(C * 255 + 0.5, 0, 255).astype(np.uint8), I.astype(np.uint32)


def write_glb(path, meshes):
    views, accessors, nodes, items, blob = [], [], [], [], bytearray()

    def push(data, kind, comp, target, bounds=False, normalized=False):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': data.nbytes, 'target': target})
        blob.extend(data.tobytes())
        one = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(data) if kind != 'SCALAR' else data.size, 'type': kind}
        if bounds:
            one['min'], one['max'] = [float(v) for v in data.min(0)], [float(v) for v in data.max(0)]
        if normalized:
            one['normalized'] = True
        accessors.append(one)
        return len(accessors) - 1

    for name, (P, N, UV, C, I) in meshes.items():
        attributes = {'POSITION': push(P, 'VEC3', 5126, 34962, True), 'NORMAL': push(N, 'VEC3', 5126, 34962), 'TEXCOORD_0': push(UV, 'VEC2', 5126, 34962), 'COLOR_0': push(C, 'VEC4', 5121, 34962, normalized=True)}
        wide = len(P) >= 65536
        index = push(I.reshape(-1).astype(np.uint32 if wide else np.uint16), 'SCALAR', 5125 if wide else 5123, 34963)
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
