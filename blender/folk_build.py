import json, os, sys, time
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import folk_body as body
import voo_wear as wear
from folk_frame import BONES
from folk_gear import EMOTES, GEAR, ITEMS
from folk_hair import BEARDS, STYLES
from folk_hats import FACE, HATS
from folk_mesh import LEVELS, ZONES, shaded, tree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'people')
UNIT = 8000

PARTS = {'head': (body.head, ('shirt',))}
for name, (center, radii) in {'button': ((0, 1.362, -0.207), (0.031, 0.027, 0.029)), 'long': ((0, 1.366, -0.214), (0.027, 0.041, 0.036)), 'wide': ((0, 1.356, -0.205), (0.043, 0.027, 0.028))}.items():
    PARTS[f'nose:{name}'] = (body.nose(center, radii), ('head',))
for kind in ('open', 'fist', 'point'):
    for side in 'RL':
        PARTS[f'hand:{kind}{side}'] = (body.hands(kind, side), ('self',))
for name in ('shirt', 'buttoned', 'turtleneck', 'bare', 'swimsuit', 'coat', 'puffer', 'dress'):
    PARTS[f'torso:{name}'] = (getattr(body, name), ('head', 'self', 'pelvis', 'trousers', 'sleeves'))
PARTS['hood'] = (body.hood, ('head', 'self', 'shirt'))
for kind in ('bare', 'short', 'long', 'puff'):
    PARTS[f'arm:{kind}'] = ((lambda kind: lambda level: [piece for side in 'RL' for piece in (body.arms(side) if kind == 'bare' else body.sleeves(kind, side))(level)])(kind), ('shirt', 'head'))
PARTS['pelvis'] = (body.pelvis, ('shirt', 'trousers'))
PARTS['skirt'] = (body.skirt, ('shirt', 'self', 'sneaker'))
PARTS['leg:bare'] = (body.both(body.SHANK, 'leg'), ('pelvis', 'self', 'sneaker'))
PARTS['leg:trousers'] = (body.both(body.PANTS + body.TURNUP, 'bottom'), ('shirt', 'self', 'sneaker'))
PARTS['leg:shorts'] = (body.both(body.SHORTS, 'bottom'), ('shirt', 'self'))
PARTS['socks'] = (body.both(body.SOCKS, 'trim'), ('sneaker', 'self'))
for name in ('sneaker', 'boot', 'sandal', 'barefoot', 'skate'):
    PARTS[f'foot:{name}'] = (getattr(body, name), ('self', 'trousers'))
PARTS['bootcuff'] = (body.bootcuff, ('self',))
for prefix, table, near in (('hair', STYLES, ('head', 'self', 'shirt')), ('beard', BEARDS, ('head', 'self', 'shirt')), ('hat', HATS, ('head', 'self')), ('eyes', FACE, ('head',)), ('gear', GEAR, ('head', 'self', 'shirt', 'sleeves')), ('item', ITEMS, ('self',)), ('emote', EMOTES, ())):
    for name, make in table.items():
        PARTS[f'{prefix}:{name}'] = (make, near)
PARTS['torso:robe'] = (wear.robe, ('head', 'self', 'pelvis', 'trousers', 'sleeves'))
PARTS['arm:bell'] = (wear.bell, ('shirt', 'head'))
for prefix, table, near in (('hat', wear.HATS, ('head', 'self')), ('beard', wear.BEARDS, ('head', 'self', 'shirt')), ('gear', wear.GEAR, ('head', 'self', 'shirt', 'sleeves'))):
    for name, make in table.items():
        PARTS[f'{prefix}:{name}'] = (make, near)

STAGE = {'head': body.head, 'shirt': body.shirt, 'pelvis': body.pelvis, 'trousers': body.both(body.PANTS + body.TURNUP, 'bottom'), 'sneaker': body.sneaker, 'sleeves': lambda level: [piece for side in 'RL' for piece in body.sleeves('long', side)(level)]}


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def merge(rows, level):
    joined = {key: np.concatenate([getattr(p, key) for _, p in rows]) for key in ('points', 'normals', 'joints', 'weights', 'zone', 'tint', 'uv', 'shrink', 'shade')}
    part = np.concatenate([np.full(len(p.points), index) for index, p in rows])
    faces, base = [], 0
    for _, p in rows:
        faces.append(p.faces + base)
        base += len(p.points)
    faces = np.concatenate(faces)
    count = len(part)
    weights = np.round(joined['weights'] * 255).astype(int)
    weights[np.arange(count), weights.argmax(1)] += 255 - weights.sum(1)
    if level == 2:
        order = np.argsort(-weights, 1)
        weights = np.take_along_axis(weights, order, 1)
        joined['joints'] = np.take_along_axis(joined['joints'], order, 1)
    color = np.concatenate([linear(np.clip(joined['tint'], 0, 1)), joined['shade'][:, None]], 1)
    blocks = [
        np.round(np.concatenate([joined['points'], np.zeros((count, 1))], 1) * UNIT).astype('<i2'),
        np.round(np.concatenate([joined['normals'], np.zeros((count, 1))], 1) * 127).astype('i1'),
        np.round(color * 255).astype('u1'),
        joined['joints'].astype('u1'),
        weights.astype('u1'),
        np.stack([part, joined['zone'], np.round(joined['shrink'] * 255), np.zeros(count)], 1).astype('u1'),
        np.round(np.clip(np.stack([joined['uv'][:, 0], joined['uv'][:, 1] / 2], 1), 0, 1) * 65535).astype('<u2'),
        faces.astype('<u2').ravel()
    ]
    data = b''.join(block.tobytes() for block in blocks)
    return data + b'\0' * (-len(data) % 4), count, len(faces) * 3


def main():
    start = time.time()
    names = list(PARTS)
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    levels, counts = [], {name: [0] * LEVELS for name in names}
    built = {name: [make(level) for level in range(LEVELS)] for name, (make, _) in PARTS.items()}
    print('shapes', round(time.time() - start, 1), 's')
    trees = {name: tree(make(1)) for name, make in STAGE.items()}
    for name, (_, near) in PARTS.items():
        for level in range(LEVELS):
            pieces = built[name][level]
            if not pieces:
                continue
            if 'fast' not in only and near:
                around = [tree(pieces) if key == 'self' else trees[key] for key in near]
                for piece in pieces:
                    shaded(piece, around)
            counts[name][level] = sum(len(p.faces) for p in pieces)
    print('shade', round(time.time() - start, 1), 's')
    blob, offset = [], 0
    for level in range(LEVELS):
        rows = [(i, piece) for i, name in enumerate(names) for piece in built[name][level]]
        data, vertices, indices = merge(rows, level)
        levels.append({'at': offset, 'vertices': vertices, 'indices': indices})
        blob.append(data)
        offset += len(data)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'folk.bin'), 'wb') as f:
        f.write(b''.join(blob))
    index = {name: i for i, (name, _, _) in enumerate(BONES)}
    meta = {'unit': UNIT, 'bones': [{'name': name, 'parent': index[parent] if parent else -1, 'at': [round(float(v), 4) for v in at]} for name, parent, at in BONES], 'zones': ZONES, 'parts': names, 'triangles': [counts[name] for name in names], 'levels': levels}
    with open(os.path.join(OUT, 'folk.json'), 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    print(len(names), 'parts', levels, offset, 'bytes')
    for name in names:
        print(f'{name}:{"/".join(str(c) for c in counts[name])}', end='  ')
    print()


main()
