import json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from life_shape import ZONES, shaded

args = [a for a in sys.argv[sys.argv.index('--') + 1:] if a != '--'] if '--' in sys.argv else []
PACK = args[0] if args else 'zoo'
if PACK == 'sky':
    from sky_zoo import ZOO, beast, bones
    extra = lambda name: {}
elif PACK == 'skies':
    from voo_zoo import ZOO, beast, bones
    extra = lambda name: {}
else:
    from life_rigs import TIPS
    from life_zoo import ZOO, beast, bones, mouth
    extra = lambda name: {**{key: [round(v, 4) for v in at] for key, at in TIPS[name].items()}, 'mouth': [round(float(v), 4) for v in mouth(name)]}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, NAME = os.path.join(ROOT, 'public', 'assets', 'skies' if PACK == 'skies' else 'life'), 'flock' if PACK == 'skies' else PACK
UNIT, SHUT, CHUNK = 12000, 1500 if PACK == 'zoo' else 560, 32
PARTS = ('body', 'plain', 'crown')


def octahedral(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9)
    x, y = n[:, 0], n[:, 2]
    fold = n[:, 1] < 0
    fx = np.where(fold, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    fy = np.where(fold, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.clip(np.round((np.stack([fx, fy], 1) * 0.5 + 0.5) * 255), 0, 255).astype(np.uint32)


def packed(piece):
    corners = piece.faces.ravel()
    zones = np.repeat(piece.zones, 3)
    pairs, index = np.unique(np.stack([corners, zones], 1), axis=0, return_inverse=True)
    at, zone = pairs[:, 0], pairs[:, 1].astype(np.uint32)
    place = np.round(piece.points[at] * UNIT).astype(int)
    assert np.abs(place).max() < 32768
    place = (place + 32768).astype(np.uint32)
    shut = np.round(piece.shut[at] * SHUT).astype(int)
    assert np.abs(shut).max() < 128, np.abs(piece.shut).max()
    shut = (shut + 128).astype(np.uint32)
    turn = octahedral(piece.normals[at])
    joints = piece.joints[at].astype(np.uint32)
    weight = np.round(np.clip(piece.weights[at], 0, 1) * 255).astype(np.uint32)
    shade = np.round(np.clip(piece.shade[at], 0, 1) * 255).astype(np.uint32)
    rows = np.stack([
        place[:, 0] | place[:, 1] << 16,
        place[:, 2] | joints[:, 0] << 16 | joints[:, 1] << 24,
        turn[:, 0] | turn[:, 1] << 8 | weight << 16 | shade << 24,
        zone | shut[:, 0] << 8 | shut[:, 1] << 16 | shut[:, 2] << 24
    ], 1)
    return rows, index.reshape(-1, 3)


def main():
    start = time.time()
    vertices, triangles, first, chunk, species = [], [], 0, 0, {}
    for name in ZOO:
        runs = {part: [] for part in PARTS}
        low, high = np.full(3, np.inf), np.full(3, -np.inf)
        report = []
        for level in (0, 1):
            b = beast(name, level)
            reach = 0.3 * max(0.5, float(np.ptp(np.concatenate([p.points for p in b.pieces])[:, 2])))
            for group in (('body',), ('plain',), ('crown',)) if PACK == 'skies' else (('body', 'plain'), ('crown',)):
                own = [p for p in b.pieces if p.part in group]
                if own:
                    shaded(own, reach)
            for part in PARTS:
                faces = []
                for piece in (p for p in b.pieces if p.part == part):
                    rows, index = packed(piece)
                    vertices.append(rows)
                    faces.append(index + first)
                    first += len(rows)
                    low, high = np.minimum(low, piece.points.min(0)), np.maximum(high, piece.points.max(0))
                faces = np.concatenate(faces) if faces else np.zeros((0, 3), int)
                count = -(-len(faces) // CHUNK)
                triangles.append(np.vstack([faces, np.zeros((count * CHUNK - len(faces), 3), int)]))
                runs[part].append([chunk, count])
                chunk += count
                report.append(len(faces))
        rig = bones(name)
        species[name] = {
            'bones': rig,
            'tips': extra(name),
            'lids': {bone[0]: {'axis': [1, 0, 0], 'close': 1} for bone in rig if bone[0].startswith('lid')},
            'box': [round(float(v), 3) for v in (*low, *high)],
            'parts': runs
        }
        print(name, 'triangulos', report, round(time.time() - start, 1), 's', flush=True)
    vertices, triangles = np.concatenate(vertices).astype('<u4'), np.concatenate(triangles)
    assert len(vertices) < 65536
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f'{NAME}.bin'), 'wb') as f:
        f.write(vertices.tobytes())
        f.write(triangles.astype('<u2').tobytes())
    meta = {'unit': UNIT, 'shut': SHUT, 'zones': ZONES, 'vertices': len(vertices), 'triangles': len(triangles), 'species': species}
    with open(os.path.join(OUT, f'{NAME}.json'), 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    print('vertices', len(vertices), 'triangulos', len(triangles), 'KB', os.path.getsize(os.path.join(OUT, f'{NAME}.bin')) // 1024)


main()
