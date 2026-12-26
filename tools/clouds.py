import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2
import numpy as np
from PIL import Image
from scipy.fft import fftfreq, irfftn, rfftfreq, rfftn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, 'blender', 'out', 'clouds')
SHAPE = (256, 132, 128)
SPAN = (4.0, 4.0 * 132 / 256, 2.0)
LIGHTS = ('right', 'left', 'top', 'bottom', 'front', 'back')
KINDS = ('heap', 'heap', 'heap', 'heap', 'tower', 'tower', 'bank', 'bank', 'wisp', 'wisp')
COLUMNS = 2


def noise(rng, size, octaves, gain=0.5, puffy=False):
    axes = [fftfreq(n, 1 / n) / n * 128 for n in SHAPE[:2]] + [rfftfreq(SHAPE[2], 1 / SHAPE[2]) / SHAPE[2] * 128]
    fx, fy, fz = np.meshgrid(*axes, indexing='ij', sparse=True)
    reach = np.sqrt(fx ** 2 + fy ** 2 + fz ** 2).astype(np.float32)
    white = rfftn(rng.normal(0, 1, SHAPE).astype(np.float32), workers=2)
    total = np.zeros(SHAPE, np.float32)
    weight, amount = 0.0, 1.0
    for octave in range(octaves):
        center = size * 0.62 * 2 ** octave
        band = np.exp(-((reach - center) / (center * 0.42)) ** 2)
        layer = irfftn(white * band, s=SHAPE, workers=2).astype(np.float32)
        layer /= layer.std() + 1e-6
        total += amount * (np.abs(layer) * 1.25 - 0.9 if puffy else layer * 0.6)
        weight += amount
        amount *= gain
    return total / weight


def ramp(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def field(job):
    index, kind = job
    rng = np.random.default_rng(900 + index * 17)
    x, y, z = np.meshgrid(*[np.linspace(-span / 2, span / 2, n, dtype=np.float32) for span, n in zip(SPAN, SHAPE)], indexing='ij')
    if kind in ('heap', 'tower'):
        balls = []
        if kind == 'heap':
            lean = rng.uniform(-0.35, 0.35)
            for k in range(9):
                t = -1 + k / 4 + rng.uniform(-0.05, 0.05)
                radius = 0.34 * (1 - 0.5 * t * t) * rng.uniform(0.88, 1.12)
                balls.append((t * 1.3, rng.uniform(-0.2, 0.2), -0.62 + radius * 0.55, radius))
            for k in range(6):
                t = -0.68 + k * 0.272 + rng.uniform(-0.07, 0.07)
                radius = 0.33 * rng.uniform(0.82, 1.15)
                balls.append((t * 1.15 + lean * 0.3, rng.uniform(-0.22, 0.22), -0.28 + rng.uniform(-0.04, 0.12), radius))
            for k in range(3):
                t = -0.3 + k * 0.3 + rng.uniform(-0.08, 0.08)
                balls.append((t + lean, rng.uniform(-0.12, 0.12), 0.1 + rng.uniform(-0.06, 0.22), rng.uniform(0.25, 0.34)))
        else:
            for k in range(5):
                t = -1 + k / 2 + rng.uniform(-0.1, 0.1)
                radius = 0.33 * (1 - 0.35 * t * t) * rng.uniform(0.9, 1.1)
                balls.append((t * 0.78, rng.uniform(-0.18, 0.18), -0.62 + radius * 0.55, radius))
            sway = rng.uniform(-0.22, 0.22)
            for k in range(7):
                rise = k / 6
                radius = (0.4 - 0.13 * rise) * rng.uniform(0.88, 1.12)
                balls.append((sway * rise + rng.uniform(-0.2, 0.2) * (1.1 - rise), rng.uniform(-0.15, 0.15), -0.35 + rise * 0.92, radius))
        for scale, children in ((0.56, 5), (0.5, 4)):
            for cx, cy, cz, radius in list(balls):
                for _ in range(children):
                    way = rng.normal(0, 1, 3)
                    way[2] = abs(way[2]) * 0.9 - 0.15
                    way /= np.linalg.norm(way)
                    small = radius * scale * rng.uniform(0.75, 1.2)
                    if small < 0.05:
                        continue
                    balls.append((cx + way[0] * radius * 0.8, cy + way[1] * radius * 0.8, cz + way[2] * radius * 0.8, small))
        distance = np.full(SHAPE, 1.0, np.float32)
        steps = [span / n for span, n in zip(SPAN, SHAPE)]
        for cx, cy, cz, radius in balls:
            window = []
            for c, step, n, span in zip((cx, cy, cz), steps, SHAPE, SPAN):
                low = int(max(0, (c - radius - 0.35 + span / 2) / step))
                high = int(min(n, (c + radius + 0.35 + span / 2) / step + 1))
                window.append(slice(low, high))
            w = tuple(window)
            distance[w] = np.minimum(distance[w], np.sqrt((x[w] - cx) ** 2 + (y[w] - cy) ** 2 + (z[w] - cz) ** 2) - radius)
        distance -= 0.062 * noise(rng, 9, 4, 0.52, True) - 0.012 * noise(rng, 26, 2)
        flat = -0.62 + 0.05 * noise(rng, 5, 2)
        distance = np.maximum(distance, (flat - z) * 0.8)
        body = ramp(0.01, -0.045, distance)
        density = body * (0.45 + 0.55 * ramp(-0.65, 0.1, z)) * 46
    else:
        tall = 0.5 if kind == 'bank' else 0.34
        lumps = noise(rng, 3.2, 4, 0.55)
        fine = noise(rng, 9, 4, 0.55, True)
        shell = np.sqrt((x / 1.75) ** 2 + (y / 0.85) ** 2 + ((z + 0.12) / tall) ** 2)
        body = np.clip(1.12 - shell + lumps * 0.55 - fine * 0.32, 0, 1)
        density = body ** 1.5 * (9.0 if kind == 'bank' else 4.2)
    rim = np.minimum.reduce([ramp(0, 0.12, SPAN[0] / 2 - np.abs(x)), ramp(0, 0.12, SPAN[1] / 2 - np.abs(y)), ramp(0, 0.08, SPAN[2] / 2 - np.abs(z))])
    density = (density * rim).astype(np.float32)
    density[density < 0.02] = 0
    np.save(os.path.join(WORK, f'field_{index}.npy'), density)
    return index, kind, float(density.max()), float((density > 0.5).mean())


def pack():
    read = lambda index, light: cv2.imread(os.path.join(WORK, f'{index}_{light}.exr'), cv2.IMREAD_UNCHANGED)
    rows = -(-len(KINDS) // COLUMNS)
    first = read(0, 'top')
    height, width = first.shape[:2]
    sheets = [np.zeros((rows * height, COLUMNS * width, 4), np.float32) for _ in range(2)]
    peaks = []
    for index in range(len(KINDS)):
        passes = {light: read(index, light) for light in LIGHTS}
        alpha = np.clip(np.mean([p[..., 3] for p in passes.values()], axis=0), 0, 1)
        lit = {light: np.maximum(p[..., :3].mean(-1), 0) / np.maximum(alpha, 0.04) for light, p in passes.items()}
        peaks.append([float(np.percentile(lit[light][alpha > 0.5], 99)) if (alpha > 0.5).any() else 0 for light in LIGHTS])
        row, column = divmod(index, COLUMNS)
        spot = (slice(row * height, (row + 1) * height), slice(column * width, (column + 1) * width))
        for sheet, names in zip(sheets, (('right', 'top', 'back'), ('left', 'bottom', 'front'))):
            for channel, light in enumerate(names):
                value = lit[light]
                solid = alpha > 0.02
                spread = cv2.inpaint(np.clip(value * 255, 0, 255).astype(np.uint8), (~solid).astype(np.uint8), 3, cv2.INPAINT_TELEA).astype(np.float32) / 255
                sheet[spot + (channel,)] = np.where(solid, value, spread)
            sheet[spot + (3,)] = alpha
    top = round(float(np.max(peaks)) * 1.12, 3)
    json.dump({'columns': COLUMNS, 'rows': rows, 'peak': top, 'kinds': list(KINDS)}, open(os.path.join(ROOT, 'shared', 'clouds.json'), 'w'), separators=(',', ':'))
    pages = [(f'puffs_{name}', np.sqrt(np.clip(sheet[..., :3] / top, 0, 1)), 84) for name, sheet in zip('ab', sheets)]
    for name, page, quality in [*pages, ('puffs_shape', sheets[0][..., 3], 88)]:
        picture = Image.fromarray(np.round(page * 255).astype(np.uint8))
        path = os.path.join(ROOT, 'public', 'assets', 'sky', f'{name}.webp')
        picture.save(path, 'WEBP', quality=quality, method=6)
        print(os.path.basename(path), picture.size, os.path.getsize(path) // 1024, 'KB')
    print('picos', [[round(v, 2) for v in row] for row in peaks])
    warm = np.array([1.0, 0.86, 0.7])
    cool = np.array([0.45, 0.6, 0.85])
    a, b = sheets
    key = a[..., 0] * 0.35 + a[..., 1] * 0.5 + b[..., 2] * 0.15
    fill = (a[..., 0] + a[..., 1] + a[..., 2] + b[..., 0] + b[..., 1] + b[..., 2]) / 6
    look = key[..., None] * warm * 4.2 + fill[..., None] * cool * 1.3
    backdrop = np.array([0.18, 0.36, 0.62])
    alpha = a[..., 3:4]
    final = np.clip((look * alpha + backdrop * (1 - alpha)), 0, 1) ** (1 / 2.2)
    Image.fromarray(np.round(final * 255).astype(np.uint8)).save(os.path.join(ROOT, 'notes', 'clouds.jpg'), quality=90)


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    start = time.time()
    if 'pack' in sys.argv:
        pack()
    else:
        only = [int(a) for a in sys.argv[1:] if a.isdigit()] or range(len(KINDS))
        with ProcessPoolExecutor(3) as pool:
            for result in pool.map(field, [(i, KINDS[i]) for i in only]):
                print(*result)
    print(f'{time.time() - start:.1f}s')
