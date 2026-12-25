import inspect
import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from textures_common import CACHE, PUBLIC, digest, fresh, pool, quantize, remember, save
from textures_encode import create
from textures_field import blur, cells, edge_distance, encode_normal, fbm, frequencies, grid_points, jittered, mix, normal_from_height, normalized, rng, smoothstep, spectral

TARGET = os.path.join(PUBLIC, 'tex')
WORK = os.path.join(CACHE, 'png')
WATER_TILE = 6.0


def spread(field):
    order = np.argsort(field, axis=None, kind='stable')
    ranks = np.empty(field.size, np.float32)
    ranks[order] = np.linspace(0, 1, field.size, dtype=np.float32)
    return ranks.reshape(field.shape)


def blue_noise(size, seed, rounds=24):
    fx, fy = frequencies((size, size))
    high = 1 - np.exp(-(np.hypot(fx, fy) / 0.27) ** 4)
    field = rng(seed).uniform(0, 1, (size, size)).astype(np.float32)
    for _ in range(rounds):
        field = spread(np.fft.irfft2(np.fft.rfft2(field - 0.5) * high, s=(size, size)).astype(np.float32))
    return field


def worley(size, count, octaves, seed):
    x, y = grid_points(1.0, size)
    total, weight = np.zeros((size, size), np.float32), 0.0
    for octave in range(octaves):
        distance, _ = cells(jittered(count * 2 ** octave, seed + octave, 0.5), x, y, 1.0, 2)
        amount = 0.5 ** octave
        total += amount * np.clip(1 - distance[..., 0] * count * 2 ** octave, 0, 1)
        weight += amount
    return total / weight


def noise():
    size = 512
    soft = fbm(size, 4, 6, 301, 0.52)
    ridged = fbm(size, 4, 6, 341, 0.5, ridged=True)
    channels = [
        np.clip(0.5 + soft / soft.std() * 0.185, 0, 1),
        normalized(worley(size, 6, 4, 321)),
        blue_noise(size, 331),
        0.25 + 0.75 * normalized(ridged)
    ]
    file = os.path.join(TARGET, 'noise.webp')
    partial = f'{file}.{os.getpid()}.part'
    Image.fromarray(quantize(np.dstack(channels))).save(partial, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    os.replace(partial, file)


def even(field, reach):
    energy = np.sqrt(np.maximum(blur(field ** 2, reach), 1e-12))
    return field / (energy / energy.mean()) ** 0.75


def ripples(size, tile, bands, seed, chop):
    fx, fy = frequencies((size, size))
    kx, ky = 2 * np.pi * fx * size / tile, 2 * np.pi * fy * size / tile
    k = np.hypot(kx, ky)
    k[0, 0] = 1
    spectrum = np.zeros(k.shape, np.complex64)
    for index, (longest, shortest, slope, heading, focus) in enumerate(bands):
        low, high = 2 * np.pi / longest, 2 * np.pi / shortest
        shape = np.exp(-(low / k) ** 4) * np.exp(-(k / high) ** 2) * k ** -2.0
        facing = np.abs((kx * np.cos(heading) + ky * np.sin(heading)) / k)
        shape = shape * (0.2 + facing ** focus)
        shape[0, 0] = 0
        field = np.fft.irfft2(np.fft.rfft2(rng(seed + index).standard_normal((size, size))) * shape, s=(size, size)).astype(np.float32)
        wave = np.fft.rfft2(even(field, longest / tile * size * 0.5))
        gradient = np.fft.irfft2(1j * kx * wave, s=(size, size)) ** 2 + np.fft.irfft2(1j * ky * wave, s=(size, size)) ** 2
        spectrum += (wave * slope / np.sqrt(gradient.mean())).astype(np.complex64)
    height = np.fft.irfft2(spectrum, s=(size, size)).astype(np.float32)
    push_x = np.fft.irfft2(-1j * kx / k * spectrum, s=(size, size)).astype(np.float32) * size / tile * chop
    push_y = np.fft.irfft2(-1j * ky / k * spectrum, s=(size, size)).astype(np.float32) * size / tile * chop
    pad = 32
    around = lambda image: np.pad(image, pad, mode='wrap')
    x, y = np.meshgrid(np.arange(size, dtype=np.float32), np.arange(size, dtype=np.float32))
    sx, sy = x.copy(), y.copy()
    wide_x, wide_y = around(push_x), around(push_y)
    for _ in range(14):
        dx = cv2.remap(wide_x, sx + pad, sy + pad, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
        dy = cv2.remap(wide_y, sx + pad, sy + pad, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
        sx, sy = mix(sx, x - dx, 0.8), mix(sy, y - dy, 0.8)
    return cv2.remap(around(height), sx + pad, sy + pad, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)


def water():
    size = 1024
    bands = ((1.15, 0.3, 0.17, 0.35, 3.0), (0.3, 0.07, 0.13, 1.15, 1.2))
    height = ripples(size, WATER_TILE, bands, 401, 1.05)
    normal = cv2.resize(normal_from_height(height, WATER_TILE / size), (512, 512), interpolation=cv2.INTER_AREA)
    file = os.path.join(WORK, 'water_n.png')
    save(file, encode_normal(normal / np.linalg.norm(normal, axis=2, keepdims=True)))
    create([file], os.path.join(TARGET, 'water_n.ktx2'), ('uastc', 1.0), False)


def lace(size, seed):
    x, y = grid_points(1.0, size)
    swirl = lambda offset, amount, count: amount * fbm(size, count, 3, seed + offset)
    wx, wy = swirl(1, 0.075, 3) + swirl(2, 0.018, 14), swirl(3, 0.075, 3) + swirl(4, 0.018, 14)
    px, py = x + wx, y + wy
    crowd = normalized(fbm(size, 3, 4, seed + 5))
    total = np.zeros((size, size), np.float32)
    settings = ((9, 0.0085, 1.0, 0.0), (21, 0.0052, 0.85, 0.32), (48, 0.0030, 0.7, 0.55))
    for index, (count, width, strength, threshold) in enumerate(settings):
        points = jittered(count, seed + 11 + index, 0.72)
        _, near = cells(points, px, py, 1.0, 7)
        edge = np.maximum(edge_distance(points, px, py, near), 0)
        local = width * (0.35 + 1.5 * normalized(fbm(size, 5, 3, seed + 21 + index)))
        body = np.exp(-(edge / local) ** 1.35)
        gate = smoothstep(threshold, threshold + 0.3, np.clip(crowd * 0.75 + blur(total, 5) * 0.75, 0, 1)) if index else 1.0
        total = 1 - (1 - total) * (1 - strength * body * gate)
    tatter = 0.55 + 0.45 * smoothstep(0.22, 0.6, normalized(fbm(size, 24, 3, seed + 41)))
    patches = smoothstep(0.62, 0.95, crowd) * 0.35 * smoothstep(0.3, 0.7, normalized(spectral(size, seed + 42, 20, 300, 0.8)))
    return np.clip(total * tatter + patches, 0, 1)


def packed(size, seed, classes):
    random = rng(seed)
    centers, radii = np.zeros((0, 2)), np.zeros(0)
    for low, high, tries in classes:
        for _ in range(tries):
            radius = random.uniform(low, high)
            count = int(0.5 * size * size / (np.pi * radius ** 2))
            found = random.uniform(0, size, (count, 2))
            sizes = radius * random.uniform(0.88, 1.12, count)
            if len(centers):
                reach = high + radii.max() + 2
                near, index = cKDTree(centers, boxsize=size).query(found, k=min(12, len(centers)), distance_upper_bound=reach)
                known = np.append(radii, 0)[index]
                clear = (near - known > sizes[:, None] * 0.93).all(1)
                found, sizes = found[clear], sizes[clear]
            if not len(found):
                continue
            pairs = cKDTree(found, boxsize=size).query_pairs(2 * sizes.max(), output_type='ndarray')
            drop = np.zeros(len(found), bool)
            for a, b in pairs:
                if drop[a] or drop[b]:
                    continue
                gap = found[a] - found[b]
                gap -= size * np.round(gap / size)
                drop[b] = np.hypot(*gap) < (sizes[a] + sizes[b]) * 0.93
            centers, radii = np.concatenate([centers, found[~drop]]), np.concatenate([radii, sizes[~drop]])
    return centers, radii


def bubbles(size, seed):
    random = rng(seed)
    centers, radii = packed(size, seed + 2, ((9, 13, 1), (5, 7.5, 2), (3.2, 4.4, 4), (2.0, 2.8, 6)))
    canvas = np.zeros((size, size), np.float32)
    for (cx, cy), radius, strength in zip(centers, radii, random.uniform(0.55, 1, len(radii))):
        reach = int(np.ceil(radius)) + 2
        ix, iy = int(cx), int(cy)
        yy, xx = np.mgrid[iy - reach:iy + reach + 1, ix - reach:ix + reach + 1]
        distance = np.hypot(xx - cx, yy - cy)
        rim = np.exp(-((distance - radius * 0.88) / max(0.75, radius * 0.12)) ** 2)
        film = np.clip((radius - distance) / 1.5, 0, 1) * 0.12
        glint = np.exp(-(((xx - cx + radius * 0.38) ** 2 + (yy - cy + radius * 0.38) ** 2) / (radius * 0.2 + 0.35) ** 2))
        window = np.ix_(yy[:, 0] % size, xx[0] % size)
        canvas[window] = np.maximum(canvas[window], np.clip(rim * 0.9 + film + glint * 0.7, 0, 1) * strength)
    return canvas


def foam():
    size = 512
    data = np.dstack([cv2.resize(lace(size * 2, 501), (size, size), interpolation=cv2.INTER_AREA), bubbles(size, 551), np.zeros((size, size), np.float32)])
    file = os.path.join(WORK, 'foam.png')
    save(file, quantize(data))
    create([file], os.path.join(TARGET, 'foam.ktx2'), ('uastc', 2.0), False)


MAKERS = {'noise.webp': (noise, blue_noise, worley, spread), 'water_n.ktx2': (water, ripples, even), 'foam.ktx2': (foam, lace, bubbles, packed)}


def make(name):
    output = os.path.join(TARGET, name)
    stamp = digest(name, WATER_TILE, *[inspect.getsource(part) for part in MAKERS[name]])
    if fresh(output, stamp):
        return name, False
    MAKERS[name][0]()
    remember(output, stamp)
    return name, True


def run(names=None):
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    chosen = [name for name in MAKERS if not names or name in names]
    done = [name for name, changed in pool(make, chosen, 3) if changed]
    for name in chosen:
        print(f'{name}: {os.path.getsize(os.path.join(TARGET, name)) / 1024:.0f} KB', flush=True)
    print(f'made {len(done)}: {" ".join(done)}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1:])
