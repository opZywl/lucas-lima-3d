import biome
import numpy as np
from kit import MATS


def islands(keys, triangles):
    _, ids = np.unique(keys, axis=0, return_inverse=True)
    ids = ids.ravel()
    corner = ids[triangles.ravel()].reshape(-1, 3)
    label = np.arange(ids.max() + 1)
    while True:
        least = label[corner].min(1)
        new = label.copy()
        np.minimum.at(new, corner.ravel(), np.repeat(least, 3))
        new = new[new]
        if (new == label).all():
            break
        label = new
    _, label = np.unique(label, return_inverse=True)
    return label.ravel()[ids]


def fold(values, label, steps=160):
    count = label.max() + 1
    out = np.empty_like(values)
    for axis in range(values.shape[1]):
        v = values[:, axis]
        low, high = np.full(count, np.inf), np.full(count, -np.inf)
        np.minimum.at(low, label, v)
        np.maximum.at(high, label, v)
        base = np.floor(low)
        room = np.full(count, 2.0)
        for size in (4.0, 8.0, 16.0, 32.0, 64.0, 128.0, 256.0):
            room = np.where(high - base > room - 1e-6, size, room)
        grid = room / (2 ** np.ceil(np.log2(steps * np.minimum(room / 2, 8))))
        moved = v - base[label] + room[label]
        out[:, axis] = np.minimum(np.round(moved / grid[label]) * grid[label], room[label] * 2 - grid[label])
    return out


def turn(normal, levels):
    total = np.abs(normal).sum(1, keepdims=True)
    n = normal / np.where(total < 1e-9, 1, total)
    u, v = n[:, 0].copy(), n[:, 2].copy()
    under = n[:, 1] < 0
    side = np.where(n >= 0, 1.0, -1.0)
    u[under], v[under] = ((1 - np.abs(n[:, 2])) * side[:, 0])[under], ((1 - np.abs(n[:, 0])) * side[:, 2])[under]
    u, v = np.round(u * levels) / levels, np.round(v * levels) / levels
    y = 1 - np.abs(u) - np.abs(v)
    x, z = u.copy(), v.copy()
    under = y < 0
    x[under], z[under] = ((1 - np.abs(v)) * np.where(u >= 0, 1.0, -1.0))[under], ((1 - np.abs(u)) * np.where(v >= 0, 1.0, -1.0))[under]
    out = np.stack([x, y, z], 1)
    return out / np.linalg.norm(out, axis=1, keepdims=True)


class Slim(biome.Glb):
    levels = 24
    dim = 20

    def _normals(self, normal):
        table = np.zeros((len(normal), 4), 'i1')
        table[:, :3] = np.round(np.clip(normal, -1, 1) * 127)
        index = self._accessor(table, 'VEC3', 5120, 34962, normalized=True)
        self.views[self.accessors[index]['bufferView']]['byteStride'] = 4
        return index

    def add(self, name, soup, pick, material=None, color=True, extras=None, at=None):
        rows = np.nonzero(np.repeat(pick, 3))[0]
        if not len(rows):
            return
        spec = MATS.get(material, {})
        position = np.round(soup.position[rows] * 400) / 400
        normal = soup.normal[rows].astype(float)
        level = normal[:, 1] > 0.996
        normal = np.where(level[:, None], np.round(normal, 4), turn(normal, self.levels))
        texture = soup.uv[rows].astype(float)
        tone = soup.color[rows].astype(float)
        tone[:, :3] = 0
        tone[:, 3] = np.round(tone[:, 3] * self.dim) / self.dim
        floor = extras and extras.get('floor')
        if floor:
            pass
        elif spec.get('drawn'):
            texture = fold(texture, islands(np.round(np.concatenate([position, texture], 1), 4), np.arange(len(rows)).reshape(-1, 3)))
        else:
            texture[:] = 0
        if 'emissive' in spec:
            tone[:] = (0, 0, 0, 1)
        table = np.concatenate([position, normal, texture, tone], 1).astype('f4')
        _, first, inverse = np.unique(table, axis=0, return_index=True, return_inverse=True)
        table = table[first]
        attributes = {
            'POSITION': self._accessor(table[:, :3] - (np.array(at, 'f4') if at else 0), 'VEC3', 5126, 34962, True),
            'NORMAL': self._normals(table[:, 3:6]),
            'TEXCOORD_0': self._accessor(table[:, 6:8].copy(), 'VEC2', 5126, 34962),
            'COLOR_0': self._accessor(np.round(np.clip(table[:, 8:12], 0, 1) * 65535).astype('<u2'), 'VEC4', 5123, 34962, normalized=True)
        }
        primitive = {'attributes': attributes, 'indices': self._accessor(inverse.ravel().astype('<u4'), 'SCALAR', 5125, 34963), 'material': self.material(material)}
        self.meshes.append({'primitives': [primitive], 'name': name})
        node = {'mesh': len(self.meshes) - 1, 'name': name}
        if at:
            node['translation'] = [float(v) for v in at]
        if extras:
            node['extras'] = extras
        self.nodes.append(node)
        self.triangles += len(rows) // 3


biome.Glb = Slim
