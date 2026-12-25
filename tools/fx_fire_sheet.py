import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fx_flames import NOTES, ROOT, WORK, colour, integrate, smooth

OUT = os.path.join(ROOT, 'public', 'assets', 'fx')
FRAMES = 64
COLUMNS = 8
WIDE, TALL = 128, 256
CROPS = {'torch': (0.74, 1.48), 'bonfire': (1.9, 2.64)}


def frames(name):
    fuel = np.load(os.path.join(WORK, f'{name}_fuel.npy'), mmap_mode='r')
    heat = np.load(os.path.join(WORK, f'{name}_heat.npy'), mmap_mode='r')
    cell, floor = np.load(os.path.join(WORK, f'{name}_cell.npy'))
    across, up = CROPS[name]
    n = fuel.shape[1]
    half = int(round(across / cell / 2))
    low = int(round(floor / cell)) - 1
    high = low + int(round(up / cell))
    body = 9.0 if name == 'torch' else 4.2
    made = []
    for k in range(len(fuel)):
        light, alpha, warm = integrate(gaussian_filter(fuel[k].astype(np.float32), 0.75), heat[k].astype(np.float32), float(cell), body=body, soot=1.1 if name == 'torch' else 0.5)
        layers = []
        for layer in (light, alpha, warm * alpha):
            layer = layer[::-1][low:high, n // 2 - half:n // 2 + half][::-1]
            layers.append(np.clip(cv2.resize(layer.astype(np.float32), (WIDE, TALL), interpolation=cv2.INTER_CUBIC), 0, None))
        made.append(np.stack(layers))
    made = np.stack(made)
    extra = len(made) - FRAMES
    loop = made[:FRAMES].copy()
    for i in range(extra):
        k = smooth(0, 1, (i + 0.5) / extra)
        loop[i] = made[FRAMES + i] * (1 - k) + made[i] * k
    x = np.abs((np.arange(WIDE) + 0.5) / WIDE * 2 - 1)
    y = (np.arange(TALL) + 0.5) / TALL
    foot = (1 - y)[:, None] - 0.045 * (x[None, :] / 0.42) ** 2
    mask = smooth(1.0, 0.86, x)[None, :] * smooth(0.0, 0.08, y)[:, None] * smooth(-0.012, 0.075, foot)
    return loop * mask


def main():
    sheet = np.zeros((COLUMNS * TALL, COLUMNS * WIDE * 2, 3), np.float32)
    strips = []
    for side, name in enumerate(CROPS):
        if not os.path.exists(os.path.join(WORK, f'{name}_fuel.npy')):
            print('sem', name)
            continue
        loop = frames(name)
        peak = float(np.percentile(loop[:, 0], 99.93))
        print(name, 'pico', peak, 'alfa', float(loop[:, 1].max()))
        for i in range(FRAMES):
            r, c = divmod(i, COLUMNS)
            light, alpha, warm = loop[i]
            light = np.clip(light / peak, 0, 1)
            warm = warm / np.maximum(alpha, 1e-3)
            solid = (alpha > 0.01).astype(np.float32)
            wide = cv2.GaussianBlur(warm * solid, (0, 0), 4) / np.maximum(cv2.GaussianBlur(solid, (0, 0), 4), 1e-3)
            warm = np.where(solid > 0, warm, wide)
            area = (slice(r * TALL, (r + 1) * TALL), slice((c + side * COLUMNS) * WIDE, (c + 1 + side * COLUMNS) * WIDE))
            sheet[area] = np.dstack([np.sqrt(light), alpha, np.clip(warm, 0, 1)])
            if i % 7 == 0:
                rgb = colour(light * 0.9, warm) + np.array([0.02, 0.028, 0.05]) * (1 - alpha[..., None])
                strips.append(np.clip(rgb / (1 + rgb * 0.45), 0, 1) ** (1 / 2.2))
    path = os.path.join(OUT, 'fire.webp')
    Image.fromarray(np.round(np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save(path, quality=80, method=6)
    print(path, f'{os.path.getsize(path) / 1024:.0f} KB')
    Image.fromarray(np.round(np.hstack(strips) * 255).astype(np.uint8)).save(os.path.join(NOTES, 'fire_sheet.jpg'), quality=90)


main()
