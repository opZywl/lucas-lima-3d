import json, math, os, shutil, sys, tempfile
import cv2, numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vegetation_atlas import PUBLIC, chain, ktx, write_png
from vegetation_build import RAW, SPECIES
from vegetation_pack import read_glb
from vegetation_sprites import SRC

WIDTH = 2048
PART = 1024
GAP = 6
PIXELS = 158
AZIMUTHS = 8
ELEVATIONS = (4.0, 40.0)
SNOWY = ('fir_a', 'fir_b', 'fir_c', 'fir_small', 'birch_bare')
LAYOUT = os.path.join(SRC, 'impostors_layout.json')
BAKE = os.path.join(SRC, 'bake')


def layout():
    frames, species = [], {}
    for name, (group, kind, _) in SPECIES.items():
        if kind != 'tree':
            continue
        points = np.concatenate([mesh[0] for key, mesh in read_glb(os.path.join(RAW, name + '.glb')).items() if key.startswith(name + '_0_')])
        half = float(np.hypot(points[:, 0], points[:, 2]).max()) + 0.05
        low, high = max(-0.12, float(points[:, 1].min())), float(points[:, 1].max()) + 0.05
        scale = min(PIXELS / (high - low), 176 / (2 * half))
        species[name] = {'group': group, 'half': round(half, 3), 'low': round(low, 3), 'high': round(high, 3), 'scale': scale, 'plain': -1, 'snowy': -1}
        for snow in (False, True) if name in SNOWY else (False,):
            for level, elevation in enumerate(ELEVATIONS):
                e = math.radians(elevation)
                w = math.ceil(2 * half * scale / 4) * 4
                h = math.ceil(((high - low) * math.cos(e) + 2 * half * math.sin(e)) * scale / 4) * 4
                for k in range(AZIMUTHS):
                    frames.append({'species': name, 'snow': snow, 'level': level, 'azimuth': k, 'size': (w, h)})
    order = sorted(range(len(frames)), key=lambda i: (-frames[i]['size'][1], frames[i]['species'], frames[i]['snow'], frames[i]['level'], frames[i]['azimuth']))
    x, y, row = GAP, GAP, 0
    for i in order:
        w, h = frames[i]['size']
        if x + w + GAP > WIDTH:
            x, y, row = GAP, y + row + GAP, 0
        if y // PART != (y + h) // PART:
            x, y, row = GAP, (y // PART + 1) * PART + GAP, 0
        frames[i]['rect'] = [x, y, w, h]
        x += w + GAP
        row = max(row, h)
    height = math.ceil((y + row + GAP) / 256) * 256
    for i, frame in enumerate(frames):
        key = 'snowy' if frame['snow'] else 'plain'
        if frame['level'] == 0 and frame['azimuth'] == 0:
            species[frame['species']][key] = i
        del frame['size']
    json.dump({'width': WIDTH, 'height': height, 'part': PART, 'azimuths': AZIMUTHS, 'elevations': ELEVATIONS, 'species': species, 'frames': frames}, open(LAYOUT, 'w'), indent=1)
    print(len(frames), 'quadros', WIDTH, height)


LEVEL = {
    'fir_a': (1.33, 1), 'fir_b': (1.29, 1), 'fir_c': (1.46, 1), 'fir_small': (1.4, 1),
    'araucaria_a': (1.14, 1), 'araucaria_b': (1.25, 1),
    'leafy_a': (0.97, 1), 'leafy_b': (0.77, 1), 'ipe_white': (0.8, 1), 'birch_bare': (0.76, 1),
    'palm_a': (1.03, 1), 'palm_b': (1.04, 1), 'palm_c': (1.04, 1)
}


def linear(png):
    v = cv2.imread(png, cv2.IMREAD_COLOR)[..., ::-1].astype(np.float32) / 255
    v = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)
    return cv2.resize(v, (WIDTH, v.shape[0] * WIDTH // v.shape[1]), interpolation=cv2.INTER_AREA)


def pack():
    info = json.load(open(LAYOUT))
    size = info['height']
    parts = math.ceil(size / PART)
    read = lambda kind: np.concatenate([linear(os.path.join(BAKE, f'{kind}_{i}.png')) for i in range(parts)])[:size]
    alpha = read('alpha')[..., 0]
    solid = np.maximum(alpha, 1e-3)[..., None]
    color = np.clip(read('color') / solid, 0, 1.4)
    normal = np.clip(read('normal') / solid, 0, 1) * 2 - 1
    normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-4)
    rects = {str(i): tuple(f['rect']) for i, f in enumerate(info['frames'])}
    for frame in info['frames']:
        x, y, w, h = frame['rect']
        color[y:y + h, x:x + w] *= LEVEL.get(frame['species'], (1, 1))[1 if frame['snow'] else 0]
    alpha = np.clip(alpha * 1.12, 0, 1)
    tmp = tempfile.mkdtemp()
    colors, normals = [], []
    for i, (rgb, a, n) in enumerate(chain(color, alpha, normal, rects, last=8)):
        c, d = os.path.join(tmp, f'c{i}.png'), os.path.join(tmp, f'n{i}.png')
        write_png(c, rgb, a)
        v = n * 0.5 + 0.5
        write_png(d, np.repeat(v[..., :1], 3, 2), v[..., 1], gamma=False)
        colors.append(c)
        if i:
            normals.append(d)
    shutil.copy(colors[0], os.path.join(SRC, 'atlas_impostors.png'))
    ktx(colors, os.path.join(PUBLIC, 'far_color.ktx2'), 'R8G8B8A8_SRGB', len(colors), quality=150)
    ktx(normals, os.path.join(PUBLIC, 'far_normal.ktx2'), 'R8G8B8A8_UNORM', len(normals), quality=90)
    shutil.rmtree(tmp)
    rect = lambda r: [round(r[0] / WIDTH, 6), round(r[1] / size, 6), round((r[0] + r[2]) / WIDTH, 6), round((r[1] + r[3]) / size, 6)]
    out = {'atlas': {'size': [WIDTH, size], 'azimuths': AZIMUTHS, 'elevations': list(ELEVATIONS), 'frames': [rect(f['rect']) for f in info['frames']]}}
    for name, one in info['species'].items():
        out[name] = {k: one[k] for k in ('half', 'low', 'high', 'plain', 'snowy')}
    json.dump(out, open(os.path.join(RAW, 'impostors.json'), 'w'))
    print('impostores', size, len(rects))


if __name__ == '__main__':
    {'layout': layout, 'pack': pack}[sys.argv[1]]()
