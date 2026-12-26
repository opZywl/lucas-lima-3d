import json
import math
import struct

import numpy as np

KINDS = {5126: '<f4', 5123: '<u2', 5125: '<u4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
SCATTERED = ('tronco_mar', 'pedra_mar_a', 'pedra_mar_b', 'pedra_mar_c', 'covo', 'banco_costa')


def load(path):
    with open(path, 'rb') as f:
        f.read(12)
        size, _ = struct.unpack('<I4s', f.read(8))
        doc = json.loads(f.read(size))
        size, _ = struct.unpack('<I4s', f.read(8))
        return doc, f.read(size)


def meshes(path):
    doc, blob = load(path)

    def take(index):
        a = doc['accessors'][index]
        v = doc['bufferViews'][a['bufferView']]
        kind, wide = KINDS[a['componentType']], WIDE[a['type']]
        flat = np.frombuffer(blob, kind, a['count'] * wide, v.get('byteOffset', 0) + a.get('byteOffset', 0))
        return flat.reshape(-1, wide) if wide > 1 else flat
    out = []
    for node in doc['nodes']:
        primitive = doc['meshes'][node['mesh']]['primitives'][0]
        data = {key: take(index) for key, index in primitive['attributes'].items()}
        out.append({'name': node['name'], 'extras': node.get('extras'), 'material': doc['materials'][primitive['material']]['name'], 'data': data, 'index': take(primitive['indices'])})
    return out


def weld(a, b):
    count = len(a['data']['POSITION'])
    data = {key: np.concatenate([a['data'][key], b['data'][key]]) for key in a['data']}
    return {**a, 'data': data, 'index': np.concatenate([a['index'], b['index'] + count])}


def save(path, items):
    blob, views, accessors, names, shapes, nodes = bytearray(), [], [], [], [], []

    def store(array, target, **more):
        while len(blob) % 4:
            blob.append(0)
        raw = array.tobytes()
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), 'target': target})
        blob.extend(raw)
        code = {'f': 5126, 'u': 5123 if array.dtype.itemsize == 2 else 5125}[array.dtype.kind]
        accessors.append({'bufferView': len(views) - 1, 'componentType': code, 'count': len(array), 'type': 'SCALAR' if array.ndim == 1 else f'VEC{array.shape[1]}', **more})
        return len(accessors) - 1
    for item in items:
        if item['material'] not in names:
            names.append(item['material'])
        attributes = {}
        for key, array in item['data'].items():
            more = {'min': [float(v) for v in array.min(0)], 'max': [float(v) for v in array.max(0)]} if key == 'POSITION' else {'normalized': True} if array.dtype.kind == 'u' else {}
            attributes[key] = store(array, 34962, **more)
        shapes.append({'name': item['name'], 'primitives': [{'attributes': attributes, 'indices': store(item['index'].astype('<u4'), 34963), 'material': names.index(item['material'])}]})
        nodes.append({'mesh': len(shapes) - 1, 'name': item['name'], **({'extras': item['extras']} if item['extras'] else {})})
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'lucas-lima-3d'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': shapes, 'materials': [{'name': n} for n in names], 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00'))
        f.write(blob)


def swept(items, paths):
    zones = []
    for w in items:
        for i in range(0, len(w.along), 6):
            zones.append((float(w.spots[i][0]), float(w.spots[i][1]), float(w.half[i]) + 1.6, float(w.high[i])))
        zones += [(float(x), float(z), 3.4, None) for x, z in paths[w.name][::2]]
        if w.big:
            (x, z), turn = w.mouth_at
            a = math.radians(turn)
            zones += [(float(x + math.sin(a) * d), float(z - math.cos(a) * d), 5.5 + 0.35 * d, 0.0) for d in range(2, 40, 3)]

    def inside(x, y, z, tall=2.5):
        return any((x - q[0]) ** 2 + (z - q[1]) ** 2 < q[2] ** 2 and (q[3] is None or y - 1 < q[3] + 4 and y + tall > q[3] - 0.7) for q in zones)
    return inside


def merge(base, extra, out, cells, items, paths):
    stock, fresh = meshes(base + '.glb'), meshes(extra + '.glb')
    with open(base + '.json', encoding='utf-8') as f:
        data = json.load(f)
    with open(extra + '.json', encoding='utf-8') as f:
        more = json.load(f)
    known = {item['name'].split('/')[1] for item in stock if item['name'].startswith('proto/')}
    places = {item['name']: k for k, item in enumerate(stock)}
    added = 0
    for item in fresh:
        kind, name, *rest = item['name'].split('/')
        if kind == 'proto':
            if name in known:
                continue
        else:
            item['name'] = '/'.join((kind, cells(name), *rest))
        added += len(item['index']) // 3
        if item['name'] in places:
            k = places[item['name']]
            stock[k] = weld(stock[k], item)
        else:
            places[item['name']] = len(stock)
            stock.append(item)
    inside = swept(items, paths)
    gone = 0
    for name in SCATTERED:
        rows = data['instances'].get(name, [])
        kept = [r for r in rows if not inside(r[0], r[1], r[2])]
        gone += len(rows) - len(kept)
        data['instances'][name] = kept
    for name, rows in data['plants'].items():
        kept = [r for r in rows if not inside(r[0], r[1], r[2], 6.0)]
        gone += len(rows) - len(kept)
        data['plants'][name] = kept
    for name, rows in more['instances'].items():
        data['instances'].setdefault(name, []).extend(rows)
        if name not in known and rows:
            data['protos'][name] = more['protos'][name]
    data['instances'] = {name: rows for name, rows in data['instances'].items() if name in data['protos']}
    data['points'] += more['points']
    data['colliders'] += more['solids'] + more['colliders']
    for key in ('mown', 'clear', 'lights'):
        data[key] = data.get(key, []) + more[key]
    save(out + '.glb', stock)
    with open(out + '.json', 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    return added, gone, len(stock)
