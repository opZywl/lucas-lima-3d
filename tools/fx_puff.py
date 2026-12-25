import os
import sys
import time

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fx_fluid import Fluid, Noise, smooth

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, 'blender', 'out', 'fx')
OUT = os.path.join(ROOT, 'public', 'assets', 'fx')
NOTES = os.path.join(ROOT, 'notes', 'clima')
CELLS = 72
FRAMES = 64
COLUMNS = 8
SIZE = 128
CROP = 0.8
THICK = 9.5


def simulate():
    shape = (CELLS,) * 3
    cell = 2.0 / CELLS
    fluid = Fluid(shape, cell, ('smoke', 'heat'))
    c = (np.arange(CELLS, dtype=np.float32) + 0.5) * cell - 1
    x, y, z = np.meshgrid(c, c, c, indexing='ij', sparse=True)
    bumps = Noise(shape, 5, waves=5, tilt=0.5).at(0)
    far = np.sqrt(x * x + y * y + (z + 0.34) ** 2)
    ball = smooth(0.36, 0.2, far + bumps * 0.055)
    fluid.fields['smoke'] = ball * (1 + bumps * 0.25).clip(0.3, 1.6)
    fluid.fields['heat'] = ball * (1 + bumps * 0.35)
    puff = [Noise(shape, 40 + i, waves=5, tilt=0.4).at(0) for i in range(3)]
    for axis, spread in enumerate((x, y, z + 0.34)):
        fluid.velocity[axis] = (ball * (puff[axis] * 0.62 + spread * 2.4)).astype(np.float32)
    stir = [Noise(shape, 80 + i, waves=4, tilt=0.7) for i in range(3)]
    edge = smooth(0.8, 1.0, np.maximum(np.maximum(np.abs(x), np.abs(y)), np.abs(z))) * 9
    fluid.project()
    dt = 1 / 30
    frames = []
    start = time.time()
    for frame in range(FRAMES):
        frames.append(fluid.fields['smoke'].copy())
        for _ in range(1 if frame else 1):
            f = fluid.fields
            fluid.velocity[2] += dt * 2.3 * f['heat']
            live = smooth(0, 0.2, f['smoke'])
            for axis in range(3):
                fluid.velocity[axis] += dt * 0.55 * stir[axis].at(frame * 0.05) * live
                fluid.velocity[axis] *= np.exp(-(0.55 + edge) * dt)
            fluid.confine(5.0, dt)
            fluid.project(swell=f['heat'] * 0.9 * np.exp(-frame / 14))
            fluid.advance(dt)
            fluid.fields['heat'] *= np.exp(-1.5 * dt)
            fluid.fields['smoke'] = np.clip(gaussian_filter(fluid.fields['smoke'], 0.18) * np.exp(-edge * dt), 0, 2)
        if frame % 16 == 0:
            print('puff', frame, f'{time.time() - start:.0f}s', flush=True)
    return np.stack(frames), cell


def shade(smoke, cell, frame):
    fade = 1 - smooth(0.42, 1.0, frame / (FRAMES - 1)) * 0.93
    core = gaussian_filter(smoke, 0.55)
    veil = gaussian_filter(smoke, 2.3)
    sigma = (smooth(0.02, 1.05, core) * 0.7 + smooth(0.0, 0.75, veil) * 0.42) * THICK * fade
    octaves = ((1.0, 1.0), (0.42, 0.52), (0.16, 0.3))
    total = sum(w for _, w in octaves)
    lights = []
    for axis, sign in ((0, 1), (2, 1), (1, 1), (0, -1), (2, -1), (1, -1)):
        order = sigma if sign < 0 else np.flip(sigma, axis)
        depth = (np.cumsum(order, axis=axis) - order * 0.5) * cell
        depth = depth if sign < 0 else np.flip(depth, axis)
        lights.append(sum(w * np.exp(-depth * a) for a, w in octaves) / total)
    ahead = np.cumsum(sigma, axis=1) * cell
    through = np.exp(-(ahead - sigma * cell * 0.5))
    slab = 1 - np.exp(-sigma * cell)
    share = through * slab
    alpha = 1 - np.exp(-ahead[:, -1])
    maps = [(share * light).sum(1) for light in lights]
    return [m.T[::-1] for m in maps], alpha.T[::-1]


def bake():
    path = os.path.join(WORK, 'puff.npy')
    if '--reuse' in sys.argv and os.path.exists(path):
        frames, cell = np.load(path).astype(np.float32), 2.0 / CELLS
    else:
        frames, cell = simulate()
        np.save(path, frames.astype(np.float16))
    rows = FRAMES // COLUMNS
    a = np.zeros((rows * SIZE, COLUMNS * SIZE, 4), np.float32)
    b = np.zeros_like(a)
    c = (np.arange(SIZE) + 0.5) / SIZE * 2 - 1
    rim = smooth(1.0, 0.74, np.sqrt(c[None, :] ** 2 + c[:, None] ** 2))
    for frame in range(FRAMES):
        maps, alpha = shade(frames[frame], cell, frame)
        cut = int(round(CELLS * (1 - CROP) / 2))
        lift = int(round(CELLS * 0.02))
        window = (slice(cut - lift, CELLS - cut - lift), slice(cut, CELLS - cut))
        maps, alpha = [m[window] for m in maps], alpha[window]
        grow = lambda m: np.clip(cv2.resize(m.astype(np.float32), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC), 0, None) * rim
        r, col = divmod(frame, COLUMNS)
        area = (slice(r * SIZE, (r + 1) * SIZE), slice(col * SIZE, (col + 1) * SIZE))
        alpha = grow(alpha)
        shades = [grow(m) / np.maximum(alpha, 0.02) for m in maps]
        shades = [cv2.GaussianBlur(s.astype(np.float32), (0, 0), 0.8) for s in shades]
        for k in range(3):
            a[area][..., k] = shades[k]
            b[area][..., k] = shades[k + 3]
        a[area][..., 3] = b[area][..., 3] = alpha
    peak = float(max(np.percentile(a[..., :3][a[..., 3] > 0.05], 99.8), np.percentile(b[..., :3][b[..., 3] > 0.05], 99.8)))
    print('pico', peak, 'alfa', float(a[..., 3].max()))
    for name, data in (('a', a), ('b', b)):
        coded = np.sqrt(np.clip(data[..., :3] / peak, 0, 1))
        solid = data[..., 3:] > 0.004
        blur = np.dstack([cv2.GaussianBlur((coded[..., k] * solid[..., 0]).astype(np.float32), (0, 0), 6) for k in range(3)]) / np.maximum(cv2.GaussianBlur(solid[..., 0].astype(np.float32), (0, 0), 6), 1e-3)[..., None]
        coded = np.where(solid, coded, blur)
        picture = np.round(np.clip(np.dstack([coded, data[..., 3:]]), 0, 1) * 255).astype(np.uint8)
        if name == 'b':
            picture = picture[..., :3]
        file = os.path.join(OUT, f'puff_{name}.webp')
        Image.fromarray(picture).save(file, quality=74, alpha_quality=82, method=6, exact=True)
        print(file, f'{os.path.getsize(file) / 1024:.0f} KB')
    sun = np.array([0.55, 0.62, 0.0, 0.0, 0.0, 0.35])
    strip = []
    for frame in range(0, FRAMES, 7):
        r, col = divmod(frame, COLUMNS)
        area = (slice(r * SIZE, (r + 1) * SIZE), slice(col * SIZE, (col + 1) * SIZE))
        lit = sum(a[area][..., k] * sun[k] ** 2 + b[area][..., k] * sun[k + 3] ** 2 for k in range(3))
        sky = sum(a[area][..., k] + b[area][..., k] for k in range(3)) / 6
        colour = lit[..., None] * np.array([1.5, 1.15, 0.8]) + sky[..., None] * np.array([0.3, 0.38, 0.5])
        cover = a[area][..., 3:]
        strip.append(colour * cover + np.array([0.12, 0.17, 0.24]) * (1 - cover))
    sheet = np.clip(np.hstack(strip), 0, 1) ** (1 / 2.2)
    Image.fromarray(np.round(sheet * 255).astype(np.uint8)).resize((1900, 1900 // len(strip))).save(os.path.join(NOTES, 'sim_puff.jpg'), quality=90)
    print('PEAK', round(peak, 4))


bake()
