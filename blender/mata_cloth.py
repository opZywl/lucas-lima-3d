import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.environ.get('GLOAM_OUT') or os.path.join(ROOT, 'public', 'assets', 'gloam')
WIDE, TALL, FINE = 1024, 576, 2
W, H = WIDE * FINE, TALL * FINE
DYES = {
    'plum': '#5b3273', 'indigo': '#34408f', 'teal': '#22707a', 'moss': '#5c7336', 'wine': '#8e2f4c', 'ochre': '#c98f35',
    'rose': '#b8647a', 'slate': '#51628a', 'cream': '#d8c6a0', 'night': '#2a2456', 'rust': '#b2562f', 'sky': '#4f86b8'
}
THREAD = ('#f0dfb4', '#f2b65a', '#9fd8d0', '#e9a0b4')


def rgb(text):
    return tuple(int(text[i:i + 2], 16) for i in (1, 3, 5))


def mixed(a, b, t):
    return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))


def cells(dice):
    out = []
    y = -60
    row = 0
    while y < H + 40:
        tall = int(dice.uniform(150, 235))
        x = -int(dice.uniform(20, 170))
        while x < W + 40:
            wide = int(dice.uniform(140, 290))
            if dice.random() < 0.28 and wide > 190:
                cut = int(tall * dice.uniform(0.4, 0.6))
                out += [(x, y, wide, cut), (x, y + cut, wide, tall - cut)]
            else:
                out.append((x, y, wide, tall))
            x += wide
        y += tall
        row += 1
    return out


def bent(points, dice, amount=9):
    return [(x + dice.uniform(-amount, amount), y + dice.uniform(-amount, amount)) for x, y in points]


def weave(size, base, dice, kind, second):
    w, h = size
    tile = Image.new('RGB', (w, h), base)
    pen = ImageDraw.Draw(tile)
    light, dark = mixed(base, (255, 255, 255), 0.16), mixed(base, (0, 0, 0), 0.22)
    if kind == 'stripes':
        gap = int(dice.integers(18, 34))
        for x in range(-h, w + h, gap):
            pen.line([(x, 0), (x, h)], fill=second, width=max(4, gap // 4))
    elif kind == 'slant':
        gap = int(dice.integers(22, 34))
        for x in range(-h, w + h, gap):
            pen.line([(x, 0), (x + h, h)], fill=mixed(base, second, 0.7), width=gap // 3)
    elif kind == 'plaid':
        gap = int(dice.integers(40, 60))
        for x in range(gap // 2, w + gap, gap):
            pen.line([(x, 0), (x, h)], fill=mixed(base, second, 0.55), width=gap // 3)
            pen.line([(x + gap // 3, 0), (x + gap // 3, h)], fill=light, width=3)
        over = Image.new('RGB', (w, h), base)
        cross = ImageDraw.Draw(over)
        for y in range(gap // 2, h + gap, gap):
            cross.line([(0, y), (w, y)], fill=mixed(base, second, 0.55), width=gap // 3)
            cross.line([(0, y + gap // 3), (w, y + gap // 3)], fill=light, width=3)
        tile = Image.blend(tile, over, 0.5)
    elif kind == 'dots':
        gap = int(dice.integers(30, 44))
        for j, y in enumerate(range(0, h + gap, gap)):
            for x in range((j % 2) * gap // 2, w + gap, gap):
                r = gap * 0.17
                pen.ellipse([x - r, y - r, x + r, y + r], fill=second)
    elif kind == 'stars':
        gap = 58
        for j, y in enumerate(range(20, h + gap, gap)):
            for x in range(18 + (j % 2) * gap // 2, w + gap, gap):
                star(pen, x, y, 11, second)
    elif kind == 'cord':
        for x in range(0, w, 12):
            pen.line([(x, 0), (x, h)], fill=dark, width=4)
            pen.line([(x + 5, 0), (x + 5, h)], fill=light, width=3)
    elif kind == 'knit':
        for y in range(0, h + 16, 16):
            for x in range(0, w + 16, 16):
                pen.line([(x, y), (x + 8, y + 9), (x + 16, y)], fill=light, width=4)
                pen.line([(x, y + 5), (x + 8, y + 14), (x + 16, y + 5)], fill=dark, width=3)
    return tile


def star(pen, x, y, r, fill, turn=0.3, inner=0.44):
    pen.polygon([(x + math.cos(turn + i * math.pi / 5) * r * (1 if i % 2 == 0 else inner), y + math.sin(turn + i * math.pi / 5) * r * (1 if i % 2 == 0 else inner)) for i in range(10)], fill=fill)


def paw(pen, x, y, r, fill):
    pen.ellipse([x - r * 0.62, y - r * 0.18, x + r * 0.62, y + r * 0.82], fill=fill)
    for a, far, size in ((-1.02, 0.86, 0.23), (-0.36, 0.98, 0.26), (0.36, 0.98, 0.26), (1.02, 0.86, 0.23)):
        cx, cy = x + math.sin(a) * r * far, y + r * 0.2 - math.cos(a) * r * far
        pen.ellipse([cx - r * size, cy - r * size * 1.15, cx + r * size, cy + r * size * 1.15], fill=fill)


def bone(pen, x, y, r, fill, turn=-0.5):
    c, s = math.cos(turn), math.sin(turn)
    at = lambda u, v: (x + u * c - v * s, y + u * s + v * c)
    pen.polygon([at(-r * 0.7, -r * 0.18), at(r * 0.7, -r * 0.18), at(r * 0.7, r * 0.18), at(-r * 0.7, r * 0.18)], fill=fill)
    for u in (-0.76, 0.76):
        for v in (-0.22, 0.22):
            cx, cy = at(u * r, v * r)
            pen.ellipse([cx - r * 0.27, cy - r * 0.27, cx + r * 0.27, cy + r * 0.27], fill=fill)


def braces(pen, x, y, r, fill):
    for side in (-1, 1):
        path = [(side * 0.34, -0.82), (side * 0.56, -0.8), (side * 0.62, -0.56), (side * 0.6, -0.22), (side * 0.86, 0), (side * 0.6, 0.22), (side * 0.62, 0.56), (side * 0.56, 0.8), (side * 0.34, 0.82)]
        pen.line([(x + u * r, y + v * r) for u, v in path], fill=fill, width=int(r * 0.2), joint='curve')
        for u, v in (path[0], path[-1]):
            k = r * 0.1
            pen.ellipse([x + u * r - k, y + v * r - k, x + u * r + k, y + v * r + k], fill=fill)
    k = r * 0.15
    pen.ellipse([x - k, y + r * 0.2, x + k, y + r * 0.2 + 2 * k], fill=fill)


def moon(pen, x, y, r, fill, back):
    pen.ellipse([x - r, y - r, x + r, y + r], fill=fill)
    pen.ellipse([x - r * 0.45, y - r * 1.05, x + r * 1.35, y + r * 0.75], fill=back)


def stitches(pen, a, b, dye, dice, across=True):
    way = np.array(b, float) - a
    long = np.linalg.norm(way)
    if long < 30:
        return
    way /= long
    side = np.array((-way[1], way[0]))
    gap = 21
    for i in range(int(long // gap)):
        at = np.array(a, float) + way * (i + 0.5) * gap + side * dice.uniform(-1.5, 1.5)
        if across:
            lean = way * 3.5 + side * 8.5
            pen.line([tuple(at - lean), tuple(at + lean)], fill=dye, width=5)
        else:
            pen.line([tuple(at - way * 6), tuple(at + way * 6)], fill=dye, width=5)


def cloth(seed=12):
    dice = np.random.default_rng(seed)
    sheet = Image.new('RGB', (W, H), rgb(DYES['night']))
    seams = Image.new('L', (W, H), 0)
    dark = ImageDraw.Draw(seams)
    lines = []
    names = list(DYES)
    chances = np.array([1.5, 1.4, 1.2, 1.1, 1.1, 0.75, 0.8, 1.1, 0.4, 1.3, 0.7, 0.7])
    kinds = ['plain', 'stripes', 'slant', 'plaid', 'dots', 'stars', 'cord', 'knit']
    odds = np.array([3.0, 1.2, 0.8, 1.6, 1.1, 0.8, 1.1, 0.9])
    last = None
    placed = []
    for index, (x, y, w, h) in enumerate(cells(dice)):
        for _ in range(8):
            name = names[int(dice.choice(len(names), p=chances / chances.sum()))]
            close = [n for (cx, cy, cw, ch, n) in placed if abs(cx + cw / 2 - x - w / 2) < (cw + w) / 2 + 6 and abs(cy + ch / 2 - y - h / 2) < (ch + h) / 2 + 6]
            if name != last and name not in close:
                break
        last = name
        placed.append((x, y, w, h, name))
        base = mixed(rgb(DYES[name]), (0, 0, 0), float(dice.uniform(0.0, 0.14)))
        second = rgb(DYES[names[int(dice.integers(len(names)))]])
        if abs(sum(second) - sum(base)) < 90:
            second = mixed(base, (255, 246, 220), 0.45)
        kind = kinds[int(dice.choice(len(kinds), p=odds / odds.sum()))]
        tile = weave((w + 40, h + 40), base, dice, kind, second)
        corners = bent([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], dice, 8)
        mask = Image.new('L', (w + 40, h + 40), 0)
        ImageDraw.Draw(mask).polygon([(cx - x + 20, cy - y + 20) for cx, cy in corners], fill=255)
        sheet.paste(tile, (x - 20, y - 20), mask)
        dark.line(corners + [corners[0]], fill=255, width=9, joint='curve')
        lines.append((corners, THREAD[int(dice.integers(len(THREAD)))], dice.random() < 0.6))
    marks = ImageDraw.Draw(sheet)
    signs = [('paw', 0.36, 0.36), ('braces', 0.55, 0.26), ('moon', 0.72, 0.42), ('bone', 0.26, 0.62), ('star', 0.47, 0.6), ('paw', 0.83, 0.2), ('braces', 0.17, 0.22), ('bone', 0.63, 0.66), ('moon', 0.09, 0.5), ('star', 0.9, 0.62)]
    for sign, u, v in signs:
        x, y = u * W, v * H
        own = min(placed, key=lambda c: abs(c[0] + c[2] / 2 - x) + abs(c[1] + c[3] / 2 - y))
        x, y = own[0] + own[2] / 2, own[1] + own[3] / 2
        r = min(own[2], own[3]) * 0.36
        base = rgb(DYES[own[4]])
        marks.rounded_rectangle([own[0] + 14, own[1] + 14, own[0] + own[2] - 14, own[1] + own[3] - 14], 8, fill=base)
        ink = rgb('#f3e2bb') if sum(base) < 390 else rgb('#33265c')
        {'paw': lambda: paw(marks, x, y, r, ink), 'braces': lambda: braces(marks, x, y, r * 1.1, ink), 'moon': lambda: moon(marks, x, y, r * 0.85, ink, base), 'bone': lambda: bone(marks, x, y, r * 1.15, ink), 'star': lambda: star(marks, x, y, r * 1.1, ink)}[sign]()
    pixels = np.asarray(sheet, float) / 255
    noise = dice.normal(0, 1, (H, W))
    thread = 0.5 * noise + 0.35 * np.sin(np.arange(W) * math.pi / 2.2)[None] + 0.35 * np.sin(np.arange(H) * math.pi / 2.2)[:, None]
    pixels *= (1 + 0.035 * thread)[..., None]
    broad = np.asarray(Image.fromarray(np.uint8(np.clip(dice.normal(128, 60, (12, 22)), 0, 255))).resize((W, H), Image.BICUBIC), float) / 255 - 0.5
    pixels *= (1 + 0.16 * broad)[..., None]
    line = np.asarray(seams, float) / 255
    soft = np.asarray(seams.filter(ImageFilter.GaussianBlur(16)), float) / 255
    pixels *= (1 - np.clip(soft * 1.5, 0, 0.42) - 0.42 * line)[..., None]
    sheet = Image.fromarray(np.uint8(np.clip(pixels, 0, 1) * 255))
    pen = ImageDraw.Draw(sheet)
    for corners, dye, across in lines:
        ink = rgb(dye)
        for a, b in ((corners[0], corners[1]), (corners[0], corners[3])):
            stitches(pen, (a[0] + 3, a[1] + 4), (b[0] + 3, b[1] + 4), mixed((0, 0, 0), ink, 0.25), dice, across)
        state = dice.bit_generator.state
        for a, b in ((corners[0], corners[1]), (corners[0], corners[3])):
            stitches(pen, a, b, ink, dice, across)
        dice.bit_generator.state = state
    return sheet.resize((WIDE, TALL), Image.LANCZOS)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, 'cloak.webp')
    cloth().save(path, quality=80, method=6)
    print(path, os.path.getsize(path) // 1024, 'KB')
