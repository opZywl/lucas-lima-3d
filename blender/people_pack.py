import io, json, os, struct, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people_cast import CAST
from people_fabric import paint
from people_paint import RULES, blur, spread

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, 'assets-src', 'people')
OUT = os.path.join(ROOT, 'public', 'assets', 'people')
SIZE = 1024
STRIP = 0.09


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-8) ** (1 / 2.4) - 0.055)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def raster(uv, value, margin=12):
    image = Image.new('L', (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(image)
    uv = uv.copy()
    uv[..., 1] = 1 - uv[..., 1]
    for corners, kind in zip(uv * SIZE, value):
        draw.polygon([tuple(c) for c in corners], fill=int(kind) + 1, outline=int(kind) + 1)
    grid = np.asarray(image)
    for _ in range(margin):
        grown = np.asarray(Image.fromarray(grid).filter(ImageFilter.MaxFilter(3)))
        grid = np.where(grid == 0, grown, grid)
    return grid


def textures(name, data):
    maps = np.load(os.path.join(BASE, 'bake', name, 'maps.npz'))
    color = srgb(maps['color'].astype('f4'))
    alpha = np.clip(maps['alpha'].astype('f4')[..., 0], 0, 1)
    shine = maps['specular'].astype('f4').mean(-1)
    normal = maps['normal'].astype('f4') * 2 - 1
    bad = (normal[..., 2] < 0.25) | ~np.isfinite(normal).all(-1)
    normal[bad] = (0, 0, 1)
    kind = raster(data['sortUv'], data['sort'])
    zone = raster(data['uv0'][data['index0']], data['extra0'][data['index0'][:, 0], 0])
    if name in RULES:
        color = RULES[name](color, kind, zone, data)
    tone = data['tone']
    chroma = color / (color.sum(-1, keepdims=True) + 0.05)
    far = np.linalg.norm(chroma - tone / (tone.sum() + 0.05), axis=-1)
    dark = color.sum(-1) / (tone.sum() + 1e-3)
    hair = blur(np.clip(step(0.035, 0.09, far) + step(0.5, 0.28, dark), 0, 1), 1.2)
    cloth = np.clip(0.93 - shine * 1.35, 0.42, 0.97)
    skin = np.clip(0.62 - shine * 1.1, 0.34, 0.75)
    mane = np.clip(CAST[name].get('mane', 0.66) - shine * 0.9, 0.42, 0.92)
    rough = np.where(kind == 1, cloth, np.where(kind == 2, skin * (1 - hair) + mane * hair, np.where(kind == 3, mane, np.where(kind == 4, 0.17, 0.85))))
    cover = np.ones((SIZE, SIZE), 'f4')
    cards = kind == 3
    if cards.any():
        cover = np.where(cards, np.clip((alpha - 0.12) / 0.7, 0, 1), 1)
        strong = blur(np.where(cards[..., None], color * alpha[..., None], 0), 2.5) / np.maximum(blur(np.where(cards, alpha, 0), 2.5), 0.02)[..., None]
        color = np.where(cards[..., None], color * alpha[..., None] + np.clip(strong, 0, 1) * (1 - alpha[..., None]), color)
    known = raster(data['sortUv'], data['sort'], 2) > 0
    color = spread(color, known)
    normal = spread(normal, known)
    normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-6)
    rough = spread(rough[..., None], known)[..., 0]
    cover = spread(cover[..., None], known)[..., 0]
    row = int(round(SIZE * STRIP))
    cover[:row + 6] = 1
    paint(color, rough, normal, row)
    rgba = np.concatenate([color, rough[..., None]], -1)
    half = lambda x: x.reshape(SIZE // 2, 2, SIZE // 2, 2, -1).mean((1, 3))
    small = half(normal)
    small /= np.maximum(np.linalg.norm(small, axis=-1, keepdims=True), 1e-6)
    packed = np.concatenate([small[..., :2] * 0.5 + 0.5, half(cover[..., None])], -1)
    return Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype('u1'), 'RGBA'), Image.fromarray((packed * 255 + 0.5).astype('u1'), 'RGB')


def png(image):
    stream = io.BytesIO()
    image.save(stream, 'PNG')
    return stream.getvalue()


def glb(path, data, images):
    blob = bytearray()
    views, accessors, meshes, nodes = [], [], [], []

    def view(raw, target=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), **({'target': target} if target else {})})
        blob.extend(raw)
        return len(views) - 1

    def accessor(array, kind, component, target, normalized=False, bounds=False):
        entry = {'bufferView': view(array.tobytes(), target), 'componentType': component, 'count': len(array), 'type': kind}
        if normalized:
            entry['normalized'] = True
        if bounds:
            entry['min'], entry['max'] = array.min(0).tolist(), array.max(0).tolist()
        accessors.append(entry)
        return len(accessors) - 1

    level = 0
    while f'position{level}' in data:
        uv = data[f'uv{level}'].copy()
        uv[:, 1] = 1 - uv[:, 1]
        attributes = {
            'POSITION': accessor(data[f'position{level}'].astype('<f4'), 'VEC3', 5126, 34962, bounds=True),
            'NORMAL': accessor(data[f'normal{level}'].astype('<f4'), 'VEC3', 5126, 34962),
            'TEXCOORD_0': accessor(uv.astype('<f4'), 'VEC2', 5126, 34962),
            'JOINTS_0': accessor(data[f'joints{level}'].astype('u1'), 'VEC4', 5121, 34962),
            'WEIGHTS_0': accessor(data[f'weights{level}'].astype('u1'), 'VEC4', 5121, 34962, normalized=True),
            '_EXTRA': accessor(data[f'extra{level}'].astype('u1'), 'VEC4', 5121, 34962),
        }
        index = accessor(data[f'index{level}'].reshape(-1).astype('<u2'), 'SCALAR', 5123, 34963)
        meshes.append({'name': f'lod{level}', 'primitives': [{'attributes': attributes, 'indices': index, 'material': 0}]})
        nodes.append({'name': f'lod{level}', 'mesh': level})
        level += 1
    pictures = [{'mimeType': 'image/png', 'bufferView': view(png(image)), 'name': label} for label, image in images]
    document = {
        'asset': {'version': '2.0', 'generator': 'lucas-lima-3d'},
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
        'materials': [{'name': 'person', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.5, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.8}, 'normalTexture': {'index': 1}}],
        'textures': [{'source': 0, 'sampler': 0}, {'source': 1, 'sampler': 0}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': pictures, 'bufferViews': views, 'accessors': accessors, 'buffers': [{'byteLength': len(blob)}],
    }
    while len(blob) % 4:
        blob.append(0)
    document['buffers'][0]['byteLength'] = len(blob)
    text = json.dumps(document, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)))
        f.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


def pack(name, quick):
    data = dict(np.load(os.path.join(BASE, 'bake', name, 'mesh.npz')))
    color, normal = textures(name, data)
    folder = os.path.join(ROOT, 'blender', 'out', 'people')
    os.makedirs(folder, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    raw = os.path.join(folder, f'{name}.glb')
    color.save(os.path.join(folder, f'{name}_color.png'))
    glb(raw, data, [('color', color), ('normal', normal)])
    if quick:
        return
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'pack.mjs'), raw, os.path.join(OUT, f'{name}.glb'), '--quality', '190', '--keep-normal-uastc'], check=True, cwd=ROOT)


if __name__ == '__main__':
    for who in sys.argv[1:]:
        if not who.startswith('-'):
            pack(who, '--raw' in sys.argv)
