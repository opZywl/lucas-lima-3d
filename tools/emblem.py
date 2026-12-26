import os

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'fx')


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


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
    path = os.path.join(OUT, 'emblem.webp')
    Image.fromarray(np.round(np.dstack([body] * 3) * 255).astype(np.uint8)).save(path, quality=90, method=6)
    print('emblem.webp', f'{os.path.getsize(path) / 1024:.0f} KB')


if __name__ == '__main__':
    emblem()
