import gzip
import hashlib
import json
import os
import pickle
import sys
import time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dragons_shape import nest
from mata_shape import smooth

ROOT = os.path.dirname(HERE)
OUT = os.environ.get('GLOAM_OUT') or os.path.join(ROOT, 'public', 'assets', 'gloam')
KEEP = os.path.join(HERE, 'out', 'gloam')
FIELDS = 14


def casts():
    from importlib import import_module
    out = {}
    for name, module in (('dog', 'mata_dog'), ('wolf', 'mata_wolf'), ('keeper', 'mata_keeper')):
        if os.path.exists(os.path.join(HERE, module + '.py')):
            out[name] = (import_module(module), module)
    return out


def shadow(b, detail=170, reach=0.13):
    size = float(np.ptp(np.concatenate([p.points for p in b.pieces])[:, 2]))
    far = b.level > 0
    nest(b.pieces, reach * size, detail=detail if not far else int(detail * 0.6), count=32 if not far else 20)
    coarse = [p.shade for p in b.pieces]
    nest(b.pieces, 0.035 * size, detail=int(detail * 1.5) if not far else detail, count=24 if not far else 16)
    for piece, wide in zip(b.pieces, coarse):
        piece.fine = piece.shade
        piece.shade = np.minimum(1.0, 0.25 + 0.75 * np.minimum(wide, 0.35 + 0.65 * piece.fine))


def octahedral(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9)
    x, y = n[:, 0], n[:, 2]
    fold = n[:, 1] < 0
    fx = np.where(fold, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    fy = np.where(fold, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.clip(np.round((np.stack([fx, fy], 1) * 0.5 + 0.5) * 255), 0, 255).astype(int)


def packed(b, unit):
    rows, faces, first = [], [], 0
    for piece in b.pieces:
        used, index = np.unique(piece.faces.ravel(), return_inverse=True)
        count = len(used)
        weight = np.round(np.clip(piece.weights[used], 0, 1) * 255).astype(int)
        joints = piece.joints[used]
        byte = lambda v, k=255: np.clip(np.round(np.asarray(v)[used] * k), 0, 255).astype(int)
        rows.append(np.column_stack([
            np.round(piece.points[used] * unit).astype(int) + 32768, octahedral(piece.normals[used]), joints, weight, byte(piece.tone), byte(piece.shade), byte(piece.glow, 128), byte(piece.ember) // 8 * 8 + piece.kind
        ]))
        faces.append(index.reshape(-1, 3) + first)
        first += count
    return np.vstack(rows), np.vstack(faces)


def squeeze(values, wide):
    half = 1 << (8 * wide - 1)
    step = ((np.diff(values, prepend=0) + half) & (2 * half - 1)) - half
    zig = np.where(step < 0, -2 * step - 1, 2 * step).astype(np.uint32)
    return b''.join(((zig >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(wide))


def made(name, module, file, level):
    os.makedirs(KEEP, exist_ok=True)
    texts = b''.join(open(os.path.join(HERE, key), 'rb').read() for key in (file + '.py', 'mata_shape.py', 'dragons_sculpt.py'))
    stamp = hashlib.sha1(texts + str(level).encode()).hexdigest()
    kept = os.path.join(KEEP, f'{name}{level}.pickle')
    if os.path.exists(kept):
        ready = pickle.load(open(kept, 'rb'))
        if ready['stamp'] == stamp:
            return ready['beast']
    b = getattr(module, name)(level)
    if hasattr(module, 'finish'):
        shadow(b)
        module.finish(b)
    else:
        shadow(b)
        embers(b)
    b.stool = None
    b.dyes = {}
    pickle.dump({'stamp': stamp, 'beast': b}, open(kept, 'wb'))
    return b


def embers(b):
    for piece in b.pieces:
        if not getattr(piece, 'folds', False):
            continue
        p = piece.points
        paw = smooth(1.0, 0.5, p[:, 1]) * smooth(0.02, 0.12, p[:, 1])
        fold = smooth(0.62, 0.3, piece.fine)
        piece.ember = np.maximum(piece.ember, np.clip(fold * (0.55 + 0.6 * paw), 0, 1))


def main():
    start = time.time()
    only = [a for a in sys.argv[1:] if not a.startswith('-')]
    if '--' in sys.argv:
        only = [a for a in sys.argv[sys.argv.index('--') + 1:] if not a.startswith('-')]
    beasts, blob = {}, []
    for name, (module, file) in casts().items():
        if only and name not in only:
            continue
        own = {'levels': []}
        for level in (0, 1):
            b = made(name, module, file, level)
            unit = 32000 / max(float(np.abs(np.concatenate([p.points for p in b.pieces])).max()), 0.1) if level == 0 else own['unit']
            own['unit'] = round(unit, 3)
            rows, faces = packed(b, own['unit'])
            assert rows[:, :3].min() >= 0 and rows[:, :3].max() < 65536 and len(rows) < 65536
            raw = b''.join([squeeze(rows[:, i], 2 if i < 3 else 1) for i in range(rows.shape[1])] + [squeeze(faces.ravel(), 2)])
            own['levels'].append([len(rows), len(faces)])
            blob.append(raw)
            cloud = np.concatenate([p.points for p in b.pieces])
            if level == 0:
                own['bones'] = b.rig if hasattr(b, 'rig') else None
                own['box'] = [round(float(v), 3) for v in (*cloud.min(0), *cloud.max(0))]
                own['frames'] = getattr(b, 'frames', {})
                own['tips'] = getattr(b, 'tips', {})
            print(name, level, 'vertices', len(rows), 'triangulos', len(faces), 'ossos', len(b.index), round(time.time() - start, 1), 's', flush=True)
        beasts[name] = own
    if only:
        return
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'gloam.bin'), 'wb') as f:
        f.write(gzip.compress(b''.join(blob), 9, mtime=0))
    with open(os.path.join(OUT, 'gloam.json'), 'w') as f:
        json.dump({'beasts': beasts}, f, separators=(',', ':'))
    print('KB', os.path.getsize(os.path.join(OUT, 'gloam.bin')) // 1024, os.path.getsize(os.path.join(OUT, 'gloam.json')) // 1024, round(time.time() - start, 1), 's')


if __name__ == '__main__':
    main()
