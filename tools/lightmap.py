import json
import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = os.path.join(ROOT, 'blender', 'out', 'biomes')
TARGETS = os.path.join(ROOT, 'public', 'assets', 'biomes')
SIDE = 1024
GAIN = 8
EDGE = 0.04
SHARED = {'mistico': {'members': ['mistico', 'vesper', 'trilhos', 'arcano'], 'center': [256, 1], 'half': [120, 196]}}


def read(name):
    source = os.path.join(SOURCES, f'light_{name}.npy')
    return np.load(source).astype(np.float32) if os.path.exists(source) else None


def clean(light):
    smooth = cv2.bilateralFilter(light, 7, 0.05, 2.2)
    return smooth * 0.8 + cv2.GaussianBlur(light, (0, 0), 1.2) * 0.2


def write(name, code):
    noise = (np.random.default_rng(3).random(code.shape) - 0.5) / 255
    image = np.clip(np.round((code + noise) * 255), 0, 255).astype(np.uint8)[:, :, ::-1]
    target = os.path.join(TARGETS, f'light_{name}.webp')
    os.makedirs(TARGETS, exist_ok=True)
    fresh = f'{target}.{os.getpid()}.webp'
    cv2.imwrite(fresh, image, [cv2.IMWRITE_WEBP_QUALITY, 90])
    os.replace(fresh, target)
    print(f'[luz] {os.path.relpath(target, ROOT)} {os.path.getsize(target) // 1024} KB, media {code.mean():.3f}, maximo {code.max():.2f}')


def fade(n):
    at = (np.arange(n, dtype=np.float32) + 0.5) / n
    t = np.clip(np.minimum(at, 1 - at) / EDGE, 0, 1)
    return t * t * (3 - 2 * t)


def gather(title, members, center, half):
    total = np.zeros((SIDE, SIDE, 3), np.float32)
    ticks = ((np.arange(SIDE, dtype=np.float32) + 0.5) / SIDE) * 2 - 1
    for name in members:
        light, made = read(name), os.path.join(SOURCES, f'{name}.json')
        if light is None or not os.path.exists(made):
            continue
        with open(made, encoding='utf8') as file:
            spec = json.load(file)['light']
        n, reach = light.shape[0], spec['half']
        code = clean(light)
        glow = code * code * spec['gain'] * (fade(n)[:, None] * fade(n)[None, :])[:, :, None]
        blur = [0.5 * max((half[i] / reach) ** 2 * (n / SIDE) ** 2 - 1, 0) ** 0.5 for i in (0, 1)]
        if max(blur) > 0.05:
            glow = cv2.GaussianBlur(glow, (0, 0), sigmaX=max(blur[0], 0.05), sigmaY=max(blur[1], 0.05))
        column = ((center[0] + ticks * half[0] - spec['center'][0]) / reach * 0.5 + 0.5) * n - 0.5
        row = ((center[1] + ticks * half[1] - spec['center'][1]) / reach * 0.5 + 0.5) * n - 0.5
        total += cv2.remap(glow, np.tile(column, (SIDE, 1)), np.tile(row[:, None], (1, SIDE)), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    write(title, np.sqrt(np.clip(total / GAIN, 0, 1)))
    for name in members:
        path = os.path.join(TARGETS, f'{name}.json')
        if not os.path.exists(path):
            continue
        with open(path, encoding='utf8') as file:
            data = json.load(file)
        data['light'] = {'map': title, 'center': center, 'half': half, 'gain': GAIN}
        with open(path, 'w', encoding='utf8', newline='') as file:
            json.dump(data, file, separators=(',', ':'), ensure_ascii=False)
        single = os.path.join(TARGETS, f'light_{name}.webp')
        if name != title and os.path.exists(single):
            os.remove(single)


names = sys.argv[1:]
for title, frame in SHARED.items():
    if set(names) & set(frame['members']):
        gather(title, **frame)
        names = [name for name in names if name not in frame['members']]
for name in names:
    light = read(name)
    if light is not None:
        write(name, clean(light))
