import gzip, hashlib, json, os, pickle, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dragons_shape import Drake, nest
from dragons_zoo import KINDS, SOLIDS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('ZOO') or os.path.join(ROOT, 'public', 'assets', 'sky')
KEEP = os.path.join(ROOT, 'blender', 'out', 'zoo')
UNIT, SHUT, CHUNK = 12000, 560, 32
OWN = {'breu': 16}
SNAP = {'marulho': 8, 'fossa': 8, 'ilheu': 4, 'net': 4, 'coal': 8}
PARTS = ('body', 'plain', 'crown')
FIELDS = ('x', 'y', 'z', 'turn0', 'turn1', 'bone0', 'bone1', 'share', 'shade', 'zone', 'shut0', 'shut1', 'shut2')


def octahedral(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9)
    x, y = n[:, 0], n[:, 2]
    fold = n[:, 1] < 0
    fx = np.where(fold, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    fy = np.where(fold, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.clip(np.round((np.stack([fx, fy], 1) * 0.5 + 0.5) * 255), 0, 255).astype(int)


def packed(piece, name):
    corners = piece.faces.ravel()
    pairs, index = np.unique(np.stack([corners, np.repeat(piece.zones, 3)], 1), axis=0, return_inverse=True)
    spot, zone = pairs[:, 0], pairs[:, 1]
    snap = SNAP.get(name, 4)
    place = np.round(piece.points[spot] * UNIT / snap).astype(int) * snap
    assert np.abs(place).max() < 32768, (name, np.abs(piece.points).max(0))
    shut = np.round(piece.shut[spot] * SHUT).astype(int)
    assert np.abs(shut).max() < 128, (name, np.abs(piece.shut).max())
    weight = np.round(np.clip(piece.weights[spot], 0, 1) * 255).astype(int)
    weight = np.where(weight > 251, 255, weight // 6 * 6)
    joints = piece.joints[spot]
    joints[:, 1] = np.where(weight >= 255, joints[:, 0], joints[:, 1])
    rows = np.column_stack([place + 32768, octahedral(piece.normals[spot]), joints, weight, np.minimum(255, np.round(np.clip(piece.shade[spot], 0, 1) * 42.5).astype(int) * 6), zone + OWN.get(name, 0), shut + 128])
    faces = index.reshape(-1, 3)
    seen, first = np.unique(faces.ravel(), return_index=True)
    order = seen[np.argsort(first)]
    back = np.empty(len(rows), int)
    back[order] = np.arange(len(order))
    return rows[order], back[faces]


def squeeze(values, wide):
    half = 1 << (8 * wide - 1)
    step = ((np.diff(values, prepend=0) + half) & (2 * half - 1)) - half
    zig = np.where(step < 0, -2 * step - 1, 2 * step).astype(np.uint32)
    return b''.join(((zig >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(wide))


def main():
    start = time.time()
    here = os.path.dirname(os.path.abspath(__file__))
    os.makedirs(KEEP, exist_ok=True)
    texts = {name: open(os.path.join(here, name), 'rb').read() for name in sorted(os.listdir(here)) if name.startswith(('dragons_', 'life_shape')) and name.endswith('.py')}
    vertices, triangles, first, chunk, species = [], [], 0, 0, {}
    for name, (rig, make) in KINDS.items():
        runs = {part: [] for part in PARTS}
        own = [texts[key] for key in ('life_shape.py', 'dragons_shape.py', 'dragons_build.py', make.__module__ + '.py')] + ([texts['dragons_sculpt.py'], texts['dragons_breu_wing.py']] if name == 'breu' else [])
        stamp = hashlib.sha1(name.encode() + b''.join(own)).hexdigest()
        kept = os.path.join(KEEP, f'{name}.pickle')
        ready = pickle.load(open(kept, 'rb')) if os.path.exists(kept) else {}
        made, tips = (ready['made'], ready['tips']) if ready.get('stamp') == stamp else ([], {})
        low, high = np.full(3, np.inf), np.full(3, -np.inf)
        report = []
        for level in (0, 1) if not made else ():
            b = Drake(rig, level, 0.5)
            b.id = name
            make(b)
            tips = getattr(b, 'tips', {})
            reach = getattr(b, 'reach', 0.3) * max(0.5, float(np.ptp(np.concatenate([p.points for p in b.pieces])[:, 2])))
            detail = getattr(b, 'detail', 128)
            nest(b.pieces, reach, detail=detail if not level else int(detail * 0.62), count=32 if not level else 20)
            for piece in b.pieces:
                piece.shade = getattr(piece, 'keep', piece.shade)
            made.append({part: [(*packed(piece, name), piece.points.min(0), piece.points.max(0)) for piece in b.pieces if piece.part == part] for part in PARTS})
        if ready.get('stamp') != stamp:
            pickle.dump({'stamp': stamp, 'made': made, 'tips': tips}, open(kept, 'wb'))
        for parts in made:
            for part in PARTS:
                faces = []
                for rows, index, least, most in parts[part]:
                    vertices.append(rows)
                    faces.append(index + first)
                    first += len(rows)
                    low, high = np.minimum(low, least), np.maximum(high, most)
                faces = np.concatenate(faces) if faces else np.zeros((0, 3), int)
                count = -(-len(faces) // CHUNK)
                blank = np.repeat(faces[-1:, :1], 3, 1) if len(faces) else np.zeros((1, 3), int)
                triangles.append(np.vstack([faces, np.repeat(blank, count * CHUNK - len(faces), 0)]))
                runs[part].append([chunk, count])
                chunk += count
                report.append(len(faces))
        species[name] = {'bones': rig, 'tips': tips, 'lids': {}, 'box': [round(float(v), 3) for v in (*low, *high)], 'parts': runs}
        print(name, 'ossos', len(rig), 'triangulos', report, 'caixa', species[name]['box'], round(time.time() - start, 1), 's', flush=True)
    vertices, triangles = np.concatenate(vertices), np.concatenate(triangles).ravel()
    planes = [squeeze(vertices[:, i], 2 if i < 3 else 1) for i in range(len(FIELDS))]
    raw = b''.join(planes) + squeeze(triangles, 3)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'zoo.bin'), 'wb') as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    meta = {'unit': UNIT, 'shut': SHUT, 'vertices': len(vertices), 'triangles': len(triangles) // 3, 'species': species}
    with open(os.path.join(OUT, 'zoo.json'), 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    for write in SOLIDS:
        write(OUT)
    print('vertices', len(vertices), 'triangulos', len(triangles) // 3, 'KB', os.path.getsize(os.path.join(OUT, 'zoo.bin')) // 1024, 'cru', len(raw) // 1024, round(time.time() - start, 1), 's')


main()
