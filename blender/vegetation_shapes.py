import math, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = os.path.join(ROOT, 'public', 'assets', 'vegetation', 'shapes.webp')
SIDE = 1024
FINE = 4
SPREAD = 14
CELLS = {
    'clump_a': (0, 0, 256, 256), 'clump_b': (256, 0, 256, 256), 'clump_c': (512, 0, 256, 256), 'long': (768, 0, 256, 256),
    'bloom': (0, 256, 256, 256), 'needles': (256, 256, 256, 256), 'daisy': (512, 256, 256, 256),
    'bark': (768, 256, 64, 256), 'rings': (832, 256, 64, 256), 'birch': (896, 256, 64, 256), 'solid': (960, 256, 64, 256),
    'bough_a': (0, 512, 256, 512), 'bough_b': (256, 512, 256, 512), 'frond': (512, 512, 192, 512), 'banana': (704, 512, 160, 512), 'fern': (864, 512, 160, 512)
}


def rect(name, pad=3):
    x, y, w, h = CELLS[name]
    return (x + pad) / SIDE, (y + pad) / SIDE, (x + w - pad) / SIDE, (y + h - pad) / SIDE


class Page:
    def __init__(self, name, seed):
        _, _, self.w, self.h = CELLS[name]
        self.rng = np.random.default_rng(seed)
        size = (self.w * FINE, self.h * FINE)
        self.mask = Image.new('L', size, 0)
        self.tone = Image.new('L', size, 0)
        self.grow = np.zeros((size[1], size[0]), np.float32)
        self.unit = self.w * FINE

    def shape(self, points, tone, origin=None, reach=None):
        flat = [(float(x) * self.unit, float(y) * self.unit) for x, y in points]
        ImageDraw.Draw(self.mask).polygon(flat, fill=255)
        ImageDraw.Draw(self.tone).polygon(flat, fill=int(np.clip(tone, 0.02, 0.98) * 255))
        spot = Image.new('L', self.mask.size, 0)
        ImageDraw.Draw(spot).polygon(flat, fill=255)
        inside = np.asarray(spot) > 0
        if origin is None:
            self.grow[inside] = 0.5
            return
        ys, xs = np.nonzero(inside)
        away = np.hypot(xs / self.unit - origin[0], ys / self.unit - origin[1]) / reach
        self.grow[inside] = np.clip(away, 0, 1)

    def petal(self, x, y, angle, length, width, tone, tip=0.55, stem=0.0):
        t = np.linspace(0, 1, 26)
        half = width * 0.5 * np.sin(math.pi * t ** (0.62 + tip * 0.34)) ** (0.62 if tip > 0.4 else 0.9)
        half = np.maximum(half, stem * (1 - t))
        along, across = np.array([math.cos(angle), math.sin(angle)]), np.array([-math.sin(angle), math.cos(angle)])
        base = np.array([x, y])
        left = [base + along * length * a + across * b for a, b in zip(t, half)]
        right = [base + along * length * a - across * b for a, b in zip(t[::-1], half[::-1])]
        self.shape(left + right, tone, base, length)

    def disc(self, x, y, radius, tone, squash=1.0):
        a = np.linspace(0, 2 * math.pi, 40)
        self.shape([(x + math.cos(k) * radius, y + math.sin(k) * radius * squash) for k in a], tone)

    def cell(self):
        solid = np.asarray(self.mask) > 127
        inner = ndimage.distance_transform_edt(solid)
        outer, near = ndimage.distance_transform_edt(~solid, return_indices=True)
        field = np.clip(0.5 + (inner - outer) / (2 * SPREAD * FINE), 0, 1)
        tone = np.asarray(self.tone, np.float32)[near[0], near[1]] / 255
        grow = self.grow[near[0], near[1]]
        small = lambda a: a.reshape(self.h, FINE, self.w, FINE).mean((1, 3))
        return np.stack([small(tone), small(field), small(grow)], 2)


def clump(name, seed, wide, rings):
    page = Page(name, seed)
    rng = page.rng
    page.disc(0.5, 0.5, 0.27, 0.2)
    for count, away, length in rings:
        turn = rng.uniform(0, 6.28)
        for i in rng.permutation(count):
            a = turn + 2 * math.pi * i / count + rng.normal(0, 0.1)
            r = away * rng.uniform(0.86, 1.12)
            size = length * rng.uniform(0.86, 1.12)
            page.petal(0.5 + math.cos(a) * r, 0.5 + math.sin(a) * r, a + rng.normal(0, 0.34), size, size * wide * rng.uniform(0.9, 1.12), rng.uniform(0.05, 0.95), 0.72)
    return page.cell()


def long(seed):
    page = Page('long', seed)
    rng = page.rng
    for i in rng.permutation(13):
        lean = (i - 6) / 6
        a = -math.pi / 2 + lean * 1.12 + rng.normal(0, 0.05)
        length = (0.9 - 0.32 * abs(lean) ** 1.4) * rng.uniform(0.9, 1.04)
        page.petal(0.5 + lean * 0.04, 0.965, a, length, 0.135 * rng.uniform(0.9, 1.12), rng.uniform(0.08, 0.95), 0.3, 0.03)
    return page.cell()


def bloom(seed):
    page = Page('bloom', seed)
    rng = page.rng
    spots = [(0.5, 0.5), (0.26, 0.32), (0.72, 0.28), (0.24, 0.68), (0.55, 0.77), (0.79, 0.6)]
    for x, y in spots:
        turn, size = rng.uniform(0, 6.28), rng.uniform(0.15, 0.185)
        for k in range(5):
            a = turn + 2 * math.pi * k / 5
            page.petal(x, y, a, size, size * 0.98, rng.uniform(0.35, 0.98), 0.95, 0.02)
        page.disc(x, y, size * 0.24, 0.04)
    return page.cell()


def needles(seed):
    page = Page('needles', seed)
    rng = page.rng
    page.disc(0.5, 0.5, 0.2, 0.2)
    for count, length in ((15, 0.46), (11, 0.36), (7, 0.26)):
        turn = rng.uniform(0, 6.28)
        for i in rng.permutation(count):
            a = turn + 2 * math.pi * i / count + rng.normal(0, 0.06)
            page.petal(0.5, 0.5, a, length * rng.uniform(0.86, 1.03), 0.1, rng.uniform(0.08, 0.95), 0.1, 0.05)
    return page.cell()


def daisy(seed):
    page = Page('daisy', seed)
    rng = page.rng
    for i in range(9):
        a = 2 * math.pi * i / 9 + rng.normal(0, 0.05)
        page.petal(0.5 + math.cos(a) * 0.06, 0.5 + math.sin(a) * 0.06, a, 0.4 * rng.uniform(0.94, 1.03), 0.23, 0.72 if i % 2 else 0.95, 0.85, 0.04)
    return page.cell()


def bough(name, seed, fingers=8):
    page = Page(name, seed)
    rng = page.rng
    page.shape([(0.46, 1.95), (0.36, 1.55), (0.41, 0.9), (0.47, 0.35), (0.53, 0.35), (0.59, 0.9), (0.64, 1.55), (0.54, 1.95)], 0.3)
    for i in range(fingers):
        t = i / (fingers - 1)
        y = 1.8 - 1.4 * t
        reach = 0.52 * (0.72 + 0.42 * math.sin(math.pi * min(1, 0.22 + t * 0.62))) * (1 - 0.42 * t)
        for side in (-1, 1):
            spread = 1.0 - 0.5 * t + rng.normal(0, 0.06)
            a = -math.pi / 2 + side * spread
            page.petal(0.5 + side * 0.02, y + rng.normal(0, 0.02), a, reach * rng.uniform(0.92, 1.06), 0.23 * (1 - 0.3 * t), rng.uniform(0.1, 0.95), 0.34, 0.07)
    page.petal(0.5, 0.62, -math.pi / 2, 0.56, 0.2, 0.8, 0.3, 0.08)
    return page.cell()


def frond(seed, pairs=11):
    page = Page('frond', seed)
    rng = page.rng
    for i in range(pairs):
        t = i / (pairs - 1)
        y = 2.34 - 1.98 * t
        reach = 0.56 * math.sin(math.pi * min(1, 0.26 + t * 0.6)) ** 0.8 * (1 - 0.2 * t)
        for side in (-1, 1):
            a = -math.pi / 2 + side * (1.06 - 0.62 * t + rng.normal(0, 0.03))
            page.petal(0.5, y, a, reach * rng.uniform(0.95, 1.04), 0.185 * (1 - 0.2 * t), 0.3 + 0.5 * rng.random(), 0.16, 0.06)
    page.petal(0.5, 0.52, -math.pi / 2, 0.48, 0.16, 0.7, 0.2, 0.06)
    page.shape([(0.455, 2.64), (0.47, 1.4), (0.488, 0.3), (0.512, 0.3), (0.53, 1.4), (0.545, 2.64)], 0.95)
    return page.cell()


def banana(seed):
    page = Page('banana', seed)
    rng = page.rng
    t = np.linspace(0, 1, 60)
    y = 2.9 - 2.8 * t
    half = 0.43 * np.sin(math.pi * np.clip(0.015 + t * 0.985, 0, 1)) ** 0.5
    half[-1] = 0.02
    cut = np.ones(60)
    for side in (-1, 1):
        edge = half.copy()
        for k in sorted(rng.uniform(0.18, 0.9, 6)):
            deep = rng.uniform(0.35, 0.72)
            gap = np.abs(t - k)
            edge *= 1 - deep * np.clip(1 - gap / 0.028, 0, 1)
        points = [(0.5 + side * e, v) for e, v in zip(edge, y)] + [(0.5, 0.1), (0.5, 2.9)]
        page.shape(points, 0.35 if side < 0 else 0.6)
    page.shape([(0.455, 3.16), (0.47, 1.6), (0.492, 0.2), (0.508, 0.2), (0.53, 1.6), (0.545, 3.16)], 0.97)
    return page.cell()


def fern(seed, pairs=10):
    page = Page('fern', seed)
    rng = page.rng
    for i in range(pairs):
        t = i / (pairs - 1)
        y = 2.72 - 2.2 * t
        reach = 0.47 * math.sin(math.pi * min(1, 0.3 + t * 0.62)) ** 0.8
        for side in (-1, 1):
            page.petal(0.5, y, -math.pi / 2 + side * (1.2 - 0.4 * t), reach * rng.uniform(0.94, 1.05), 0.215 * (1 - 0.25 * t), rng.uniform(0.2, 0.95), 0.7, 0.07)
    page.petal(0.5, 0.56, -math.pi / 2, 0.42, 0.18, 0.75, 0.5, 0.07)
    page.shape([(0.46, 3.16), (0.475, 1.6), (0.49, 0.4), (0.51, 0.4), (0.525, 1.6), (0.54, 3.16)], 0.3)
    return page.cell()


def streaks(kind, seed):
    rng = np.random.default_rng(seed)
    _, _, w, h = CELLS['bark']
    grid = rng.normal(0, 1, (h * 2, w))
    if kind == 'bark':
        noise = ndimage.gaussian_filter(grid, (26, 2.4), mode='wrap')[:h]
        tone = 0.5 + noise / np.abs(noise).max() * 0.46
        tone = np.round(tone * 5) / 5 * 0.7 + tone * 0.3
    elif kind == 'rings':
        y = np.arange(h)[:, None] / h
        wave = ndimage.gaussian_filter(grid, (3, 9), mode='wrap')[:h]
        saw = (y * 16 + wave / np.abs(wave).max() * 0.16) % 1
        tone = np.where(saw < 0.2, 0.12, 0.46 + 0.46 * saw)
    elif kind == 'birch':
        tone = np.full((h, w), 0.86)
        for _ in range(26):
            y, x, half, tall = rng.integers(4, h - 4), rng.integers(0, w), rng.integers(6, 20), rng.integers(2, 5)
            for dy in range(-tall, tall + 1):
                reach = int(half * math.sqrt(max(0, 1 - (dy / (tall + 0.5)) ** 2)))
                tone[np.clip(y + dy, 0, h - 1), np.clip(np.arange(x - reach, x + reach), 0, w - 1)] = 0.06
    else:
        tone = np.full((h, w), 0.5)
    tone = ndimage.gaussian_filter(tone, 0.7, mode='nearest')
    return np.stack([np.clip(tone, 0, 1), np.ones((h, w)), np.full((h, w), 0.5)], 2)


def draw():
    sheet = np.zeros((SIDE, SIDE, 3), np.float32)
    parts = {
        'clump_a': clump('clump_a', 3, 0.7, ((11, 0.235, 0.245), (8, 0.13, 0.23), (5, 0.02, 0.2))), 'clump_b': clump('clump_b', 11, 0.74, ((9, 0.225, 0.26), (6, 0.11, 0.25), (4, 0.02, 0.21))), 'clump_c': clump('clump_c', 19, 0.68, ((13, 0.25, 0.225), (9, 0.15, 0.22), (6, 0.04, 0.2))),
        'long': long(5), 'bloom': bloom(7), 'needles': needles(13), 'daisy': daisy(17),
        'bark': streaks('bark', 21), 'rings': streaks('rings', 23), 'birch': streaks('birch', 29), 'solid': streaks('solid', 0),
        'bough_a': bough('bough_a', 31), 'bough_b': bough('bough_b', 37, 7), 'frond': frond(41), 'banana': banana(43), 'fern': fern(47)
    }
    for name, image in parts.items():
        x, y, w, h = CELLS[name]
        sheet[y:y + h, x:x + w] = image
    os.makedirs(os.path.dirname(SHEET), exist_ok=True)
    steps = np.array([20, 128, 10], np.float32)
    Image.fromarray((np.round(np.clip(sheet, 0, 1) * steps) / steps * 255 + 0.5).astype(np.uint8)).save(SHEET, lossless=True, method=6)
    print(f'[folhas] {SHEET} {os.path.getsize(SHEET) / 1024:.0f} KB')
    return sheet


if __name__ == '__main__':
    draw()
