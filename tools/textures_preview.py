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
    side, tiled = int(side), int(tiled)
    rows = []
    for name in names or [name for name, _ in LAYERS]:
        packed = load(os.path.join(STORE, f'{name}_c.png'), cv2.IMREAD_UNCHANGED)[..., [2, 1, 0, 3]]
        if tiled:
            shrunk = cv2.resize(packed[..., :3], (side // tiled, side // tiled), interpolation=cv2.INTER_AREA)
            rows.append(np.tile(shrunk, (tiled, tiled, 1)))
        else:
            rows.append(np.hstack([packed[:side, :side, :3], np.dstack([packed[..., 3]] * 3)[:side, :side]]))
    save(os.path.join(SHOTS, f'ground_{"tiled" if tiled else "close"}.jpg'), np.vstack(rows), 90)


if __name__ == '__main__':
    globals()[sys.argv[1]](*sys.argv[2:])
