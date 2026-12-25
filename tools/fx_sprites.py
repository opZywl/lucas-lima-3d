import math
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'fx')
NOTES = os.path.join(ROOT, 'notes', 'clima')
os.makedirs(OUT, exist_ok=True)


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def fractal(shape, seed, tilt=1.1, low=2, high=256):
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(shape[0])[:, None] * shape[0]
    fx = np.fft.rfftfreq(shape[1])[None, :] * shape[1]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    band = f ** -tilt * (f >= low) * np.exp(-(f / high) ** 2)
    phase = rng.uniform(0, 2 * np.pi, f.shape)
    out = np.fft.irfft2(band * np.exp(1j * phase), s=shape)
    return (out - out.mean()) / out.std()


def grid(n):
    c = (np.arange(n) + 0.5) / n * 2 - 1
    return np.meshgrid(c, c)


def save(name, layers, quality=86, lossless=False):
    data = np.round(np.clip(np.dstack(layers), 0, 1) * 255).astype(np.uint8)
    path = os.path.join(OUT, name)
    Image.fromarray(data).save(path, quality=quality, method=6, lossless=lossless, exact=True)
    print(name, data.shape, f'{os.path.getsize(path) / 1024:.0f} KB')
    return data


def flake_clump(n, seed):
    rng = np.random.default_rng(seed)
    x, y = grid(n)
    mass = np.zeros((n, n))
    for _ in range(17):
        a, r = rng.uniform(0, 2 * np.pi), abs(rng.normal(0, 0.27))
        w = rng.uniform(0.09, 0.2)
        mass += np.exp(-((x - r * np.cos(a)) ** 2 + (y - r * np.sin(a)) ** 2) / (w * w)) * rng.uniform(0.35, 1)
    fuzz = fractal((n, n), seed + 5, 0.7, 6, 60)
    body = smooth(0.18, 1.1, mass + fuzz * 0.13 * (mass > 0.05)) * smooth(0.95, 0.62, np.hypot(x, y))
    return body, np.clip(0.72 + fuzz * 0.1 - y * 0.22, 0, 1)


def flake_star(n, seed):
    big = n * 4
    im = Image.new('L', (big, big), 0)
    pen = ImageDraw.Draw(im)
    rng = np.random.default_rng(seed)
    arms = [(t, rng.uniform(0.12, 0.3) * (1 - t * 0.55)) for t in (0.25, 0.42, 0.58, 0.74)]
    c = big / 2
    reach = big * 0.4
    for k in range(6):
        a = k * math.pi / 3 + 0.12
        ex, ey = c + math.cos(a) * reach, c + math.sin(a) * reach
        pen.line((c, c, ex, ey), fill=255, width=int(big * 0.034))
        for t, size in arms:
            bx, by = c + math.cos(a) * reach * t, c + math.sin(a) * reach * t
            for s in (-1, 1):
                b = a + s * math.pi / 3
                pen.line((bx, by, bx + math.cos(b) * reach * size, by + math.sin(b) * reach * size), fill=235, width=int(big * 0.026))
    pen.ellipse((c - big * 0.06, c - big * 0.06, c + big * 0.06, c + big * 0.06), fill=255)
    body = np.asarray(im.filter(ImageFilter.GaussianBlur(big * 0.012)).resize((n, n), Image.LANCZOS)) / 255
    x, y = grid(n)
    haze = np.exp(-(x * x + y * y) / 0.13) * 0.34
    return np.clip(body * 1.05 + haze, 0, 1), np.clip(0.8 - y * 0.15, 0, 1)


def droplets(n, seed, count, spread, size):
    rng = np.random.default_rng(seed)
    x, y = grid(n)
    body, shade = np.zeros((n, n)), np.zeros((n, n))
    for _ in range(count):
        a, r = rng.uniform(0, 2 * np.pi), abs(rng.normal(0, spread))
        cx, cy = r * np.cos(a), r * np.sin(a)
        w = rng.uniform(0.35, 1) * size
        d = np.hypot((x - cx), (y - cy) * rng.uniform(0.7, 1)) / w
        body = np.maximum(body, smooth(1.0, 0.75, d) * 0.82)
        shade = np.maximum(shade, np.exp(-(((x - cx + w * 0.3) ** 2 + (y - cy + w * 0.35) ** 2) / (w * w * 0.1))) + smooth(0.55, 0.95, d) * smooth(1.05, 0.95, d) * 0.6)
    mist = np.exp(-(x * x + y * y) / (spread * spread * 3 + 0.02)) * 0.2
    return np.clip(np.maximum(body, mist), 0, 1), np.clip(0.35 + shade * 0.65, 0, 1)


def clod(n, seed, rough):
    x, y = grid(n)
    turn = np.arctan2(y, x)
    rng = np.random.default_rng(seed)
    edge = 0.56 + sum(rng.normal(0, rough / k) * np.cos(k * turn + rng.uniform(0, 6.3)) for k in range(2, 9))
    d = np.hypot(x, y) / edge
    bumps = fractal((n, n), seed + 3, 1.0, 3, 40)
    body = smooth(1.04, 0.88, d + bumps * 0.02)
    dome = np.sqrt(np.clip(1 - d * d, 0, 1)) + bumps * 0.07
    gy, gx = np.gradient(gaussian_filter(dome, n / 90))
    light = np.clip(0.52 - gy * n * 0.075 - gx * n * 0.035, 0.05, 1)
    return body, light


def blade(n, seed):
    big = n * 4
    im = Image.new('L', (big, big), 0)
    pen = ImageDraw.Draw(im)
    rng = np.random.default_rng(seed)
    bend = rng.uniform(-0.3, 0.3)
    left, right = [], []
    for i in range(24):
        t = i / 23
        cx = big * (0.5 + bend * (t - 0.5) ** 2 * 2.4 - bend * 0.3)
        w = big * 0.062 * math.sin(math.pi * min(1, 0.12 + t * 0.88)) ** 0.7
        yy = big * (0.95 - t * 0.9)
        left.append((cx - w, yy))
        right.append((cx + w, yy))
    pen.polygon(left + right[::-1], fill=255)
    body = np.asarray(im.resize((n, n), Image.LANCZOS)) / 255
    x, y = grid(n)
    return body, np.clip(0.62 - x * 1.2, 0.2, 1)


def glow(n):
    x, y = grid(n)
    r = np.hypot(x, y)
    return smooth(1, 0, r) ** 2, np.exp(-r * r / 0.02)


def glint(n):
    x, y = grid(n)
    r = np.hypot(x, y)
    rays = np.exp(-np.abs(x) * 26) * smooth(0.95, 0, np.abs(y)) ** 2 + np.exp(-np.abs(y) * 26) * smooth(0.95, 0, np.abs(x)) ** 2
    diagonal = np.exp(-np.abs(x - y) * 32) * smooth(0.5, 0, r) + np.exp(-np.abs(x + y) * 32) * smooth(0.5, 0, r)
    return np.clip(rays + diagonal * 0.4 + np.exp(-r * r / 0.012), 0, 1) * smooth(1, 0.85, r), np.exp(-r * r / 0.01)


def bits():
    n = 128
    cells = [
        flake_clump(n, 3), flake_clump(n, 17), flake_star(n, 5), flake_star(n, 12),
        droplets(n, 21, 9, 0.3, 0.13), droplets(n, 22, 24, 0.36, 0.075), droplets(n, 23, 1, 0.0001, 0.5), droplets(n, 24, 46, 0.4, 0.045),
        clod(n, 31, 0.12), clod(n, 32, 0.17), clod(n, 33, 0.2), clod(n, 34, 0.1),
        blade(n, 41), blade(n, 42), glow(n), glint(n),
    ]
    sheet = np.zeros((n * 4, n * 4, 3))
    for i, (body, shade) in enumerate(cells):
        r, c = divmod(i, 4)
        rim = np.ones((n, n))
        rim[:2] = rim[-2:] = 0
        rim[:, :2] = rim[:, -2:] = 0
        sheet[r * n:(r + 1) * n, c * n:(c + 1) * n, 0] = body * rim
        sheet[r * n:(r + 1) * n, c * n:(c + 1) * n, 1] = shade
        sheet[r * n:(r + 1) * n, c * n:(c + 1) * n, 2] = gaussian_filter(body, 4) * rim
    return save('bits.webp', [sheet[..., k] for k in range(3)], 84)


def outline(kind, count=90):
    left, right = [], []
    for i in range(count):
        t = i / (count - 1)
        body = math.sin(math.pi * t ** 0.82) ** 0.85
        if kind == 'birch':
            w = 0.3 * math.sin(math.pi * t ** 0.62) ** 0.8 * (1 + 0.07 * math.sin(t * 74))
        elif kind == 'oak':
            w = 0.25 * body * (1 + 0.42 * math.sin(t * 30 - 1.0)) + 0.015
        elif kind == 'beech':
            w = 0.27 * body * (1 + 0.03 * math.sin(t * 52))
        elif kind == 'willow':
            w = 0.1 * math.sin(math.pi * t ** 0.8) ** 0.7
        elif kind == 'petal':
            w = 0.34 * math.sin(math.pi * min(1, t * 0.93) ** 1.35) ** 0.62
        elif kind == 'curl':
            w = 0.2 * body * (1 + 0.16 * math.sin(t * 17))
        else:
            w = 0.085 * math.sin(math.pi * t ** 0.6) ** 0.5
        left.append((-w, t))
        right.append((w, t))
    return left, right


def star_leaf(count=360):
    points = []
    for i in range(count):
        a = i / count * 2 * math.pi
        lobes = [(0, 1.0, 0.36), (0.95, 0.86, 0.3), (-0.95, 0.86, 0.3), (1.95, 0.58, 0.26), (-1.95, 0.58, 0.26)]
        r = 0.2
        for at, size, width in lobes:
            d = (a - at + math.pi) % (2 * math.pi) - math.pi
            r = max(r, 0.46 * size * math.exp(-(d / width) ** 2) * (1 + 0.1 * math.cos(d * 26)))
        points.append((math.sin(a) * r, 0.46 + math.cos(a) * r * 1.05))
    return points


LEAVES = [
    ('birch', (226, 168, 42), (247, 208, 96)), ('oak', (176, 92, 30), (222, 142, 58)), ('beech', (206, 120, 34), (240, 176, 74)), ('star', (196, 62, 26), (238, 128, 48)),
    ('willow', (150, 158, 58), (206, 204, 104)), ('petal', (232, 74, 96), (252, 150, 150)), ('curl', (128, 78, 42), (178, 122, 70)), ('palm', (118, 156, 52), (196, 206, 98)),
]


def leaves():
    n, scale = 256, 4
    big = n * scale
    sheet = Image.new('RGBA', (n * 4, n * 2))
    rng = np.random.default_rng(8)
    for index, (kind, dark, light) in enumerate(LEAVES):
        mask = Image.new('L', (big, big), 0)
        veins = Image.new('L', (big, big), 0)
        pen, ink = ImageDraw.Draw(mask), ImageDraw.Draw(veins)
        at = lambda x, t: (big * (0.5 + x * 0.92), big * (0.9 - t * 0.8))
        if kind == 'star':
            pen.polygon([at(x, t) for x, t in star_leaf()], fill=255)
            for a in (0, 0.95, -0.95, 1.95, -1.95):
                size = 0.4 if abs(a) < 1 else 0.24
                ink.line([at(0, 0.44), at(math.sin(a) * size, 0.46 + math.cos(a) * size)], fill=255, width=int(big * 0.008))
        else:
            left, right = outline(kind)
            pen.polygon([at(*p) for p in left] + [at(*p) for p in right[::-1]], fill=255)
            ink.line([at(0, 0.0), at(0, 0.97)], fill=255, width=int(big * 0.009))
            if kind not in ('petal', 'palm'):
                for k in range(1, 9):
                    t = k / 9.6
                    w = max(p[0] for p in right[int(t * 88):int(t * 88) + 2])
                    for s in (-1, 1):
                        ink.line([at(0, t), at(s * w * 0.9, min(1, t + 0.13))], fill=190, width=int(big * 0.005))
        if kind != 'petal':
            pen.line([at(0, -0.1), at(0.01, 0.05)], fill=255, width=int(big * 0.012))
        m = np.asarray(mask.resize((n, n), Image.LANCZOS)) / 255.0
        v = np.asarray(veins.filter(ImageFilter.GaussianBlur(big * 0.0018)).resize((n, n), Image.LANCZOS)) / 255.0
        inside = gaussian_filter(m, 9)
        mottle = fractal((n, n), 60 + index, 1.0, 3, 50)
        t = np.clip(0.35 + mottle * 0.2 + (1 - inside) * 0.55 + v * 0.35, 0, 1)[..., None]
        colour = np.array(dark) * (1 - t) + np.array(light) * t
        if kind != 'petal':
            rust = smooth(0.8, 1.9, fractal((n, n), 90 + index, 1.2, 4, 60) + (1 - inside) * 1.1)[..., None]
            colour = colour * (1 - rust * 0.55) + np.array([96, 50, 24]) * rust * 0.55
        spread = cv2.inpaint(np.clip(colour, 0, 255).astype(np.uint8), (m < 0.4).astype(np.uint8), 5, cv2.INPAINT_TELEA) if False else np.clip(colour, 0, 255).astype(np.uint8)
        cell = Image.fromarray(np.dstack([spread, np.round(m * 255).astype(np.uint8)]), 'RGBA')
        sheet.paste(cell, ((index % 4) * n, (index // 4) * n))
    path = os.path.join(OUT, 'leaves.webp')
    sheet.save(path, quality=82, method=6, exact=True, alpha_quality=80)
    print('leaves.webp', sheet.size, f'{os.path.getsize(path) / 1024:.0f} KB')
    return sheet


def comet(shape, seed, count, width, tail, head):
    rng = np.random.default_rng(seed)
    h, w = shape
    seeds = np.zeros(shape)
    ys, xs = rng.integers(0, h, count), rng.integers(0, w, count)
    np.add.at(seeds, (ys, xs), rng.uniform(0.3, 1, count) ** 2)
    y = np.arange(h)
    down = np.where(y < h / 2, np.exp(-(y / head) ** 2), np.exp((y - h) / tail))
    x = np.minimum(np.arange(w), w - np.arange(w))
    side = np.exp(-(x / width) ** 2)
    kernel = down[:, None] * side[None, :]
    out = np.fft.irfft2(np.fft.rfft2(seeds) * np.fft.rfft2(kernel), s=shape)
    return np.maximum(out, 0)


def warp(layer, sway):
    h, w = layer.shape
    yy, xx = np.meshgrid(np.arange(h, dtype=np.float32), np.arange(w, dtype=np.float32), indexing='ij')
    big = np.pad(layer, 64, mode='wrap').astype(np.float32)
    return cv2.remap(big, (xx + sway + 64).astype(np.float32), yy + 64, cv2.INTER_LINEAR)


def level(layer, low, high):
    a, b = np.percentile(layer, low), np.percentile(layer, high)
    return np.clip((layer - a) / (b - a), 0, 1)


def strands():
    shape = (1024, 512)
    sway = gaussian_filter(fractal(shape, 71, 1.7, 1, 12), (14, 3), mode='wrap')
    sway = sway / np.abs(sway).max() * 26
    bulk = level(warp(comet(shape, 72, 420, 11, 210, 26) + comet(shape, 73, 900, 5, 150, 14) * 0.7, sway), 8, 99)
    fine = level(warp(comet(shape, 74, 3600, 1.3, 90, 6) + comet(shape, 75, 1700, 2.3, 130, 8), sway), 25, 99.4)
    spray = level(gaussian_filter(np.random.default_rng(76).random(shape) ** 14, (2.4, 1.1), mode='wrap') * (0.25 + bulk), 40, 99.7)
    torn = level(gaussian_filter(fractal(shape, 77, 1.25, 3, 90), (7, 1), mode='wrap') + bulk * 1.4, 2, 98)
    print('fios', bulk.mean(), fine.mean(), torn.mean(), spray.mean())
    return save('strands.webp', [bulk, np.clip(fine + spray * 0.5, 0, 1), torn], 80)


def emblem():
    n, scale = 256, 4
    big = n * scale
    im = Image.new('L', (big, big), 0)
    pen = ImageDraw.Draw(im)
    line = int(big * 0.062)
    for s in (-1, 1):
        x = lambda v: big * (0.5 + s * v)
        path = []
        for i in range(60):
            t = i / 59
            y = 0.2 + 0.6 * t
            lean = 0.2 + 0.09 * (abs(t - 0.5) < 0.5) * (1 - (2 * t - 1) ** 2) ** 0.5 * 0
            if t < 0.13 or t > 0.87:
                k = (0.13 - t if t < 0.13 else t - 0.87) / 0.13
                lean = 0.24 - 0.07 * k ** 1.6
            elif 0.36 < t < 0.64:
                k = 1 - abs(t - 0.5) / 0.14
                lean = 0.24 + 0.075 * smooth(0, 1, np.float64(k))
            else:
                lean = 0.24
            path.append((x(lean), big * y))
        pen.line(path, fill=255, width=line, joint='curve')
        for p in (path[0], path[-1]):
            pen.ellipse((p[0] - line / 2, p[1] - line / 2, p[0] + line / 2, p[1] + line / 2), fill=255)
    r = big * 0.058
    pen.ellipse((big / 2 - r, big * 0.62 - r, big / 2 + r, big * 0.62 + r), fill=255)
    body = np.asarray(im.resize((n, n), Image.LANCZOS)) / 255.0
    return save('emblem.webp', [body, body, body], 90)


if __name__ == '__main__':
    wanted = sys.argv[1:] or ['bits', 'leaves', 'strands', 'emblem']
    made = {name: globals()[name]() for name in wanted}
    tiles = []
    for name, data in made.items():
        im = data if isinstance(data, Image.Image) else Image.fromarray(data)
        if im.mode == 'RGBA':
            back = Image.new('RGBA', im.size, (52, 60, 66, 255))
            back.alpha_composite(im)
            im = back
        tiles.append(im.convert('RGB').resize((int(im.width * 640 / im.height), 640)))
    sheet = Image.new('RGB', (sum(t.width for t in tiles), 640))
    x = 0
    for t in tiles:
        sheet.paste(t, (x, 0))
        x += t.width
    sheet.save(os.path.join(NOTES, 'sprites.jpg'), quality=88)
