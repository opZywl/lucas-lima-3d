import gzip, json, math, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hunt_shape import Kit
from hunt_ships import BARGE, CHASER, PATROL, SHIP, barge, chaser, patrol

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'hunt')
UNIT, BELLY, CHUNK = 1200, 56, 32
KINDS = {'patrol': (SHIP, PATROL, patrol), 'chaser': (SHIP, CHASER, chaser), 'barge': (SHIP, BARGE, barge)}

try:
    from hunt_props import PROPS
    KINDS.update(PROPS)
except ImportError as missing:
    if 'hunt_props' not in str(missing):
        raise
try:
    from hunt_men import MEN
    KINDS.update(MEN)
except ImportError as missing:
    if 'hunt_men' not in str(missing):
        raise
try:
    from hunt_camp import CAMP
    KINDS.update(CAMP)
except ImportError as missing:
    if 'hunt_camp' not in str(missing):
        raise
try:
    from hunt_peak import PEAK
    KINDS.update(PEAK)
except ImportError as missing:
    if 'hunt_peak' not in str(missing):
        raise


def octahedral(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9)
    x, y = n[:, 0], n[:, 2]
    fold = n[:, 1] < 0
    fx = np.where(fold, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    fy = np.where(fold, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.clip(np.round((np.stack([fx, fy], 1) * 0.5 + 0.5) * 255), 0, 255).astype(int)


def byte(v):
    return np.clip(np.round(v * 255), 0, 255).astype(int)


def packed(m, name):
    place = np.round(m['p'] * UNIT).astype(int)
    assert np.abs(place).max() < 32768, (name, np.abs(m['p']).max(0))
    belly = np.round(m['belly'] * BELLY).astype(int)
    assert np.abs(belly).max() < 128, (name, np.abs(m['belly']).max())
    share = byte(m['ties'][:, 2])
    first, second = m['ties'][:, 0].astype(int), m['ties'][:, 1].astype(int)
    second = np.where(share >= 255, first, second)
    rows = np.column_stack([place + 32768, octahedral(m['n']), share, byte(m['shade']), first, second, m['zone'], belly + 128, byte(m['warm']), np.where(m['burn'] >= 1, 255, np.minimum(byte(m['burn']), 250))])
    rows, index = np.unique(rows, axis=0, return_inverse=True)
    faces = index.reshape(-1)[m['f']]
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
    seen, at = np.unique(faces.ravel(), return_index=True)
    order = seen[np.argsort(at)]
    back = np.zeros(len(rows), int)
    back[order] = np.arange(len(order))
    return rows[order], back[faces]


WIDE = [2, 2, 2] + [1] * 10


def squeeze(values, wide):
    half = 1 << (8 * wide - 1)
    step = ((np.diff(values, prepend=0) + half) & (2 * half - 1)) - half
    zig = np.where(step < 0, -2 * step - 1, 2 * step).astype(np.uint32)
    return b''.join(((zig >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(wide))


def main():
    start = time.time()
    only = [a for a in sys.argv[1:] if a in KINDS]
    vertices, triangles, first, chunk, kinds = [], [], 0, 0, {}
    for name, (zones, bones, make) in KINDS.items():
        if only and name not in only:
            continue
        runs, report, low, high, kept = {}, [], np.full(3, np.inf), np.full(3, -np.inf), None
        for level in (0, 1):
            kit = Kit(zones, bones, level)
            bake = make(kit) or {}
            done = kit.finish(**bake)
            if not level:
                kept = kit
            for part, meshes in done.items():
                faces, own = [], 0
                for m in meshes:
                    rows, index = packed(m, name)
                    vertices.append(rows)
                    faces.append(index + first)
                    first += len(rows)
                    low, high = np.minimum(low, m['p'].min(0)), np.maximum(high, m['p'].max(0))
                faces = np.concatenate(faces) if faces else np.zeros((0, 3), int)
                count = -(-len(faces) // CHUNK)
                blank = np.repeat(faces[-1:, :1], 3, 1)
                triangles.append(np.vstack([faces, np.repeat(blank, count * CHUNK - len(faces), 0)]))
                runs.setdefault(part, []).append([chunk, count])
                chunk += count
                report.append((part, len(faces)))
        kinds[name] = {'bones': kept.bones, 'parts': runs, 'marks': kept.marks, 'solids': kept.solids, 'box': [round(float(v), 3) for v in (*low, *high)]}
        print(name, 'bones', len(kept.bones), 'triangles', report if len(report) < 9 else (sum(c for _, c in report[: len(report) // 2]), sum(c for _, c in report[len(report) // 2:])), 'box', [round(v, 1) for v in kinds[name]['box']], round(time.time() - start, 1), 's', flush=True)
    vertices, triangles = np.concatenate(vertices), np.concatenate(triangles).ravel()
    raw = b''.join(squeeze(vertices[:, i], WIDE[i]) for i in range(len(WIDE))) + squeeze(triangles, 3)
    os.makedirs(OUT, exist_ok=True)
    name = 'fleet' if not only else 'fleet.part'
    folder = OUT if not only else os.path.join(ROOT, 'notes', 'cacadores')
    with open(os.path.join(folder, name + '.bin'), 'wb') as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    with open(os.path.join(folder, name + '.json'), 'w', encoding='utf8') as f:
        json.dump({'unit': UNIT, 'belly': BELLY, 'vertices': len(vertices), 'triangles': len(triangles) // 3, 'kinds': kinds}, f, separators=(',', ':'))
    print('vertices', len(vertices), 'triangles', len(triangles) // 3, 'KB', os.path.getsize(os.path.join(folder, name + '.bin')) // 1024, '+', os.path.getsize(os.path.join(folder, name + '.json')) // 1024, round(time.time() - start, 1), 's')


if __name__ == '__main__':
    main()
