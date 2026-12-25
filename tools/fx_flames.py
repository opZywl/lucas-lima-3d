import os
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, 'blender', 'out', 'fx')
NOTES = os.path.join(ROOT, 'notes', 'clima')


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def integrate(fuel, heat, cell, axis=1, body=9.0, soot=1.1):
    burn = smooth(0.0, 0.22, fuel)
    hot = smooth(0.02, 0.72, fuel)
    emit = burn * (0.3 + hot * 1.0) * smooth(0.0, 0.9, heat + 0.35)
    absorb = burn * body + smooth(0.05, 0.6, heat) * soot
    depth = np.cumsum(absorb, axis=axis) * cell
    through = np.exp(-depth)
    slab = 1 - np.exp(-absorb * cell)
    source = np.where(absorb > 1e-4, emit / np.maximum(absorb, 1e-4) * body, 0)
    share = through * slab
    light = (share * source).sum(axis)
    weight = (share * burn).sum(axis)
    warm = (share * burn * hot).sum(axis) / np.maximum(weight, 1e-4)
    alpha = 1 - np.exp(-(burn * body).sum(axis) * cell)
    return light.T[::-1], alpha.T[::-1], warm.T[::-1]


def colour(light, warm):
    i = np.clip(light, 0, 2)[..., None]
    h = np.clip(warm, 0, 1)[..., None]
    deep, orange, gold, pale = (np.array(c) for c in ([0.62, 0.05, 0.006], [1.6, 0.34, 0.03], [2.4, 1.02, 0.16], [3.0, 2.1, 0.9]))
    tone = deep + (orange - deep) * smooth(0.12, 0.42, h) + (gold - orange) * smooth(0.36, 0.7, h) + (pale - gold) * smooth(0.66, 1.0, h)
    return tone * i


if __name__ == '__main__':
    name = sys.argv[1]
    fuel = np.load(os.path.join(WORK, f'{name}_fuel.npy'), mmap_mode='r')
    heat = np.load(os.path.join(WORK, f'{name}_heat.npy'), mmap_mode='r')
    cell = float(np.load(os.path.join(WORK, f'{name}_cell.npy'))[0])
    picks = [int(a) for a in sys.argv[2:]] or list(range(0, len(fuel), max(1, len(fuel) // 10)))[:10]
    out = []
    for k in picks:
        light, alpha, warm = integrate(fuel[k].astype(np.float32), heat[k].astype(np.float32), cell)
        rgb = colour(light, warm) + np.array([0.02, 0.028, 0.05]) * (1 - alpha[..., None])
        glow = cv2.GaussianBlur(rgb.astype(np.float32), (0, 0), 7) * 0.22
        rgb = rgb + glow
        out.append(np.clip(rgb / (1 + rgb * 0.45), 0, 1) ** (1 / 2.2))
    print(name, fuel.shape, 'luz', float(light.max()), 'calor', float(warm.max()))
    im = Image.fromarray(np.round(np.hstack(out) * 255).astype(np.uint8))
    wide = 1900
    im = im.resize((wide, int(im.height * wide / im.width)), Image.LANCZOS)
    im.save(os.path.join(NOTES, f'sim_{name}.jpg'), quality=90)
