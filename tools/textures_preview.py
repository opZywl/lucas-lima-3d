import os
import sys

import cv2
import numpy as np
from PIL import Image

from textures_common import CACHE, PUBLIC, ROOT, load, quantize, save, to_srgb
from textures_field import decode_normal

SHOTS = os.path.join(ROOT, 'notes', 'tex')


def lit(normal, light, view=(0, 0, 1), power=90):
    sun = np.array(light, np.float32)
    sun /= np.linalg.norm(sun)
    half = sun + np.array(view, np.float32)
    half /= np.linalg.norm(half)
    return np.clip(normal @ sun, 0, 1), np.clip(normal @ half, 0, 1) ** power


def extras():
    noise = np.asarray(Image.open(os.path.join(PUBLIC, 'tex', 'noise.webp')))
    print('noise', noise.shape, noise.reshape(-1, 4).min(0), noise.reshape(-1, 4).mean(0).round(1), noise.reshape(-1, 4).max(0), noise.reshape(-1, 4).std(0).round(1))
    tiles = [np.dstack([np.roll(noise[..., i], (170, 170), (0, 1))] * 3) for i in range(4)]
    save(os.path.join(SHOTS, 'extras_noise.jpg'), np.vstack([np.hstack(tiles[:2]), np.hstack(tiles[2:])]), 92)
    normal = decode_normal(load(os.path.join(CACHE, 'png', 'water_n.png')))
    slope = normal[..., :2] / normal[..., 2:]
    print('water slope rms', slope.std((0, 1)).round(3), 'mean', slope.mean((0, 1)).round(4))
    diffuse, shine = lit(np.tile(normal, (2, 2, 1)), (0.5, 0.45, 0.75), power=60)
    fresnel = 0.02 + 0.98 * (1 - np.clip(np.tile(normal, (2, 2, 1)) @ np.array([0, -0.94, 0.34], np.float32), 0, 1)) ** 5
    sea = np.array([0.01, 0.09, 0.13]) * diffuse[..., None] + np.array([0.35, 0.55, 0.8]) * fresnel[..., None] + shine[..., None] * 0.5
    save(os.path.join(SHOTS, 'extras_water.jpg'), quantize(to_srgb(np.clip(sea, 0, 1))), 92)
    froth = load(os.path.join(CACHE, 'png', 'foam.png')).astype(np.float32) / 255
    print('foam mean', froth.mean((0, 1)).round(3))
    base = np.array([0.02, 0.24, 0.27])
    white = np.array([0.85, 0.9, 0.9])
    over = lambda amount: quantize(to_srgb(base + (white - base) * np.clip(amount, 0, 1)[..., None]))
    roll = lambda image: np.roll(image, (300, 300), (0, 1))
    save(os.path.join(SHOTS, 'extras_foam.jpg'), np.hstack([over(roll(froth[..., 0])), over(roll(froth[..., 1]))]), 92)



def ground(side=1024, tiled=0, *names):
    from textures_ground import LAYERS, STORE
    import json
    side, tiled = int(side), int(tiled)
    rows = []
    for name in names or [name for name, _ in LAYERS]:
        packed = load(os.path.join(STORE, f'{name}_c.png'), cv2.IMREAD_UNCHANGED)
        detail = load(os.path.join(STORE, f'{name}_n.png'), cv2.IMREAD_UNCHANGED)
        packed, detail = packed[..., [2, 1, 0, 3]], detail[..., [2, 1, 0, 3]]
        with open(os.path.join(STORE, f'{name}.json'), encoding='utf8') as source:
            print(name, json.load(source))
        x, y = detail[..., 0] / 127.5 - 1, detail[..., 1] / 127.5 - 1
        normal = np.dstack([x, y, np.sqrt(np.clip(1 - x * x - y * y, 0.01, 1))]).astype(np.float32)
        diffuse, shine = lit(normal, (0.62, 0.42, 0.66), power=30)
        from textures_common import to_linear
        albedo = to_linear(packed[..., :3] / 255)
        gloss = (1 - detail[..., 2:3] / 255) ** 2
        shaded = albedo * (diffuse[..., None] * 1.35 + 0.35 * detail[..., 3:4] / 255) + shine[..., None] * gloss * 0.4
        if tiled:
            shrink = lambda image: np.tile(cv2.resize(image, (side // tiled, side // tiled), interpolation=cv2.INTER_AREA), (tiled, tiled, 1))
            tiles = [shrink(packed[..., :3]), quantize(to_srgb(np.clip(shrink(shaded.astype(np.float32)), 0, 1)))]
        else:
            window = np.s_[:side, :side]
            tiles = [packed[..., :3][window], quantize(to_srgb(np.clip(shaded, 0, 1)))[window], np.dstack([packed[..., 3]] * 3)[window], detail[..., :3][window]]
        rows.append(np.hstack(tiles))
    save(os.path.join(SHOTS, f'ground_{"tiled" if tiled else "close"}.jpg'), np.vstack(rows), 90)



def moods():
    import re
    with open(os.path.join(ROOT, 'src', 'sky', 'moods.ts'), encoding='utf8') as source:
        text = source.read()
    found = {}
    for name in ('lucas', 'natal', 'praia', 'serra'):
        row = re.search(rf'^\s+{name}: \{{(.+)\}}', text, re.M).group(1)
        number = lambda key: float(re.search(rf'\b{key}: ([\d.]+)', row).group(1))
        tint = [float(v) for v in re.search(r'\btint: \[([^\]]+)\]', row).group(1).split(',')]
        found[name] = dict(sky=number('sky'), exposure=number('exposure'), saturation=number('saturation'), contrast=number('contrast'), tint=tint)
    return found


def filmic(image, mood):
    to_wide = np.array([[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0113], [0.0164, 0.0880, 0.8956]])
    to_narrow = np.array([[1.6605, -0.5876, -0.0728], [-0.1246, 1.1329, -0.0083], [-0.0182, -0.1006, 1.1187]])
    inset = np.array([[0.856627153315983, 0.137318972929847, 0.11189821299995], [0.0951212405381588, 0.761241990602591, 0.0767994186031903], [0.0482516061458583, 0.101439036467562, 0.811302368396859]])
    outset = np.array([[1.1271005818144368, -0.1413297634984383, -0.14132976349843826], [-0.11060664309660323, 1.157823702216272, -0.11060664309660294], [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405]])
    x = (image * mood['sky'] * mood['exposure']) @ to_wide.T
    x = np.log2(np.maximum(x @ inset, 1e-10))
    x = np.clip((x + 12.47393) / 16.5, 0, 1)
    x2, x4 = x * x, x ** 4
    x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
    x = np.maximum(x @ outset, 0) ** 2.2
    base = to_srgb(np.clip(x @ to_narrow.T, 0, 1))
    grey = (base @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    colour = (grey + (base - grey) * mood['saturation']) * np.array(mood['tint'])
    return np.clip((colour - 0.5) * mood['contrast'] + 0.5, 0, 1)


def eye(image, azimuth, elevation, fov=50, size=(1280, 640)):
    width, height = size
    focal = height / 2 / np.tan(np.radians(fov / 2))
    x, y = np.meshgrid(np.arange(width) - width / 2 + 0.5, height / 2 - np.arange(height) - 0.5)
    e, a = np.radians(elevation), np.radians(azimuth)
    ahead, up = focal * np.cos(e) - y * np.sin(e), focal * np.sin(e) + y * np.cos(e)
    az = a + np.arctan2(x, ahead)
    el = np.arctan2(up, np.hypot(x, ahead))
    u = ((az / (2 * np.pi) + 0.25) % 1) * image.shape[1] - 0.5
    v = (0.5 - el / np.pi) * image.shape[0] - 0.5
    padded = np.pad(image, ((0, 0), (2, 2), (0, 0)), mode='wrap')
    return cv2.remap(padded, (u + 2).astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def opened(name):
    import json
    with open(os.path.join(ROOT, 'shared', 'skies.json'), encoding='utf8') as source:
        spec = json.load(source)[name]
    packed = np.minimum((np.asarray(Image.open(os.path.join(PUBLIC, 'sky', f'{name}.webp')).convert('RGB')).astype(np.float32) / 255) ** 2.2, 0.985)
    return packed / (1 - packed) / spec['scale'], spec


def sky(*names):
    looks = moods()
    for name in names:
        image, spec = opened(name)
        sun = spec['sun']
        views = [(sun['azimuth'], min(sun['elevation'], 26)), (sun['azimuth'] + 180, 20), (sun['azimuth'] - 95, 14), ({'lucas': 335}.get(name, sun['azimuth'] + 90), 24)]
        shown = [quantize(filmic(eye(image, *view), looks[name])) for view in views]
        whole = quantize(filmic(cv2.resize(image, (2560, 1280), interpolation=cv2.INTER_AREA), looks[name]))[:760]
        for view, picture in zip(views, shown):
            print(name, view, 'top', picture[:20].mean((0, 1)).round(1), 'horizon', picture[-160:].mean((0, 1)).round(1))
        save(os.path.join(SHOTS, f'sky_{name}.jpg'), np.vstack([whole, np.hstack(shown[:2]), np.hstack(shown[2:])]), 90)


if __name__ == '__main__':
    globals()[sys.argv[1]](*sys.argv[2:])
