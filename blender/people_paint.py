import numpy as np
from PIL import Image, ImageDraw


def blur(x, radius):
    if x.ndim == 3:
        return np.stack([blur(x[..., i], radius) for i in range(x.shape[2])], -1)
    reach = int(np.ceil(radius * 2.5))
    kernel = np.exp(-0.5 * (np.arange(-reach, reach + 1) / radius) ** 2)
    kernel /= kernel.sum()
    out = np.pad(x.astype('f4'), reach, mode='edge')
    out = sum(k * out[i:i + x.shape[0], :] for i, k in enumerate(kernel))
    return sum(k * out[:, i:i + x.shape[1]] for i, k in enumerate(kernel))


def grow(mask, size):
    return blur(mask.astype('f4'), size / 2) > 0.12


def heal(color, mask, box, shift):
    x0, y0, x1, y1 = box
    pad = 40
    area = slice(max(0, y0 - pad), y1 + pad), slice(max(0, x0 - pad), x1 + pad)
    part, hole = color[area].copy(), mask[area]
    known = (~hole).astype('f4')
    fill = part.copy()
    todo = hole.copy()
    for radius in (3, 6, 12, 24):
        weight = blur(known, radius)
        smooth = blur(part * known[..., None], radius) / np.maximum(weight, 1e-4)[..., None]
        ready = todo & (weight > 0.12)
        fill[ready] = smooth[ready]
        todo &= ~ready
    soft = blur(fill, 3)
    detail = np.roll(color - blur(color, 4), shift, (0, 1))[area]
    fill[hole] = np.clip(soft[hole] + detail[hole], 0, 1)
    out = color.copy()
    out[area] = fill
    return out


def rect(shape, box):
    x0, y0, x1, y1 = box
    out = np.zeros(shape[:2], bool)
    out[y0:y1, x0:x1] = True
    return out


def neutral(color, mask, value, level):
    soft = np.clip(blur(mask.astype('f4'), 0.8), 0, 1)[..., None]
    plain = np.clip(value * level, 0, 1)[..., None] * np.array([1.0, 0.995, 0.98])
    return color * (1 - soft) + plain * soft


def linear(x):
    return np.where(x <= 0.04045, x / 12.92, ((np.maximum(x, 1e-6) + 0.055) / 1.055) ** 2.4)


def display(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-8) ** (1 / 2.4) - 0.055)


def relevel(color, mask, target, plain=False, contrast=0.8):
    light = linear(color)
    level = light @ np.array([0.2126, 0.7152, 0.0722])
    middle = np.median(level[mask])
    fresh = target * np.clip(level / middle, 0, 6) ** contrast
    bright = np.clip((level - 0.1) / 0.18, 0, 1)
    fresh = np.clip(fresh * (1 - bright) + np.maximum(level, target) * bright, 0, 0.85)
    out = fresh[..., None] * (np.array([1.0, 0.99, 0.965]) if plain else light / np.maximum(level, 1e-5)[..., None])
    soft = np.clip(blur(mask.astype('f4'), 0.8), 0, 1)[..., None]
    return color * (1 - soft) + display(out) * soft


def clean(color, areas):
    canvas = Image.new('L', (color.shape[1], color.shape[0]), 0)
    for points in areas:
        ImageDraw.Draw(canvas).polygon(points, fill=1)
    mask = np.asarray(canvas) > 0
    spread_over = lambda part, radius: blur(color * part[..., None], radius) / np.maximum(blur(part.astype('f4'), radius), 1e-4)[..., None]
    low = spread_over(mask, 3.5)
    level = low.mean(-1)
    fresh = mask & (level > np.percentile(level[mask], 50))
    out = spread_over(fresh, 16) + (color - low) * 0.8
    soft = np.clip(blur(mask.astype('f4'), 3) * 2 - 1, 0, 1)[..., None]
    return color * (1 - soft) + np.clip(out, 0, 1) * soft


TOP, BOTTOM = 2, 3


def suit(color, kind, zone, data):
    return relevel(color, (kind == 1) & ((zone == TOP) | (zone == BOTTOM)), 0.22, True)


def tweed(color, kind, zone, data):
    color = relevel(color, (kind == 1) & (zone == TOP), 0.24, True, 0.9)
    return relevel(color, (kind == 1) & (zone == BOTTOM), 0.16, True)


def knit(color, kind, zone, data):
    return shorts(relevel(color, (kind == 1) & (zone == TOP), 0.28, True, 0.9), kind, zone, data)


def curls(color, kind, zone, data):
    color = relevel(color, (kind == 1) & (zone == TOP), 0.055, False, 1)
    return shorts(relevel(color, (kind == 1) & (zone == BOTTOM), 0.022, True), kind, zone, data)


def leather(color, kind, zone, data):
    color = relevel(color, (kind == 1) & (zone == TOP), 0.2, True, 0.9)
    return relevel(color, (kind == 1) & (zone == BOTTOM), 0.1)


def elder(color, kind, zone, data):
    color = relevel(color, (kind == 1) & (zone == TOP), 0.11, False, 1)
    return relevel(color, (kind == 1) & (zone == BOTTOM), 0.045)


def denim(color, kind, zone, data):
    color = relevel(color, (kind == 1) & (zone == TOP), 0.085, False, 0.95)
    return relevel(color, (kind == 1) & (zone == BOTTOM), 0.14, False, 0.95)


def plaid(color, kind, zone, data):
    return clean(color, [
        [(264, 708), (290, 693), (330, 679), (373, 670), (400, 675), (440, 689), (478, 703), (498, 722), (468, 720), (446, 710), (425, 708), (395, 713), (380, 726), (370, 724), (356, 713), (340, 709), (318, 709), (300, 713), (285, 722), (268, 730)],
        [(464, 720), (500, 722), (505, 745), (505, 772), (498, 786), (478, 794), (462, 786), (457, 768), (456, 748), (465, 738)],
        [(402, 768), (420, 763), (445, 761), (470, 778), (494, 782), (482, 794), (462, 802), (440, 809), (420, 807), (405, 797)],
        [(254, 758), (275, 750), (302, 754), (325, 760), (344, 768), (346, 790), (335, 801), (318, 809), (300, 807), (278, 796), (258, 778)],
        [(251, 736), (275, 719), (288, 734), (297, 752), (275, 754), (256, 762), (249, 750)]
    ])


def polo(color, kind, zone, data):
    return neutral(color, rect(color.shape, (0, 955, 236, 988)) & (kind == 1), np.ones(color.shape[:2]), 0.5)


def swim(color, kind, zone, data):
    y, x = np.mgrid[0:color.shape[0], 0:color.shape[1]].astype('f4')
    trunks = rect(color.shape, (196, 170, 650, 242)) & (kind > 0)
    shade = np.clip(0.9 + (blur(np.where(trunks, np.clip(color.max(-1), 0, 0.14), 0.08), 5) - 0.08) * 1.2, 0.8, 1.1)
    out = neutral(color, trunks, shade, 0.7)
    for x0, x1 in ((311, 332), (539, 514)):
        middle = x0 + (x1 - x0) * np.clip((y - 170) / 72, 0, 1)
        stripe = np.clip(6.5 - np.abs(x - middle), 0, 1) * trunks
        out = out * (1 - stripe[..., None]) + np.array([0.97, 0.97, 0.95]) * stripe[..., None]
    return out


def girl(color, kind, zone, data):
    for box, shift in (((86, 430, 114, 468), (0, -36)), ((728, 494, 760, 522), (0, 40))):
        color = heal(color, rect(color.shape, box), box, shift)
    r, g, b = np.moveaxis(color, -1, 0)
    cloth = (kind == 1) & (g < r * 0.93) & (b > g * 1.04)
    return neutral(color, cloth, np.clip(r * 1.04, 0, 0.93), 1)


def boy(color, kind, zone, data):
    r, g, b = np.moveaxis(color, -1, 0)
    box = (112, 388, 236, 488)
    odd = rect(color.shape, box) & ((g > b * 0.74) | (r > b * 0.42) | (b > 0.72))
    color = heal(color, grow(odd, 7) & rect(color.shape, (104, 380, 244, 496)), box, (0, -240))
    r, g, b = np.moveaxis(color, -1, 0)
    blue = (kind == 1) & (b > 0.06) & (b > r * 1.9) & (g < b * 0.84)
    out = neutral(color, blue, b / 0.66, 0.74)
    y, x = np.mgrid[0:color.shape[0], 0:color.shape[1]].astype('f4')
    body = blue & rect(color.shape, (0, 322, 622, 550))
    for middle, half in ((172, 14), (198, 3.5), (146, 3.5), (622 - 172, 14), (622 - 198, 3.5), (622 - 146, 3.5)):
        stripe = np.clip(half - np.abs(x - middle), 0, 1) * body * 0.92
        out = out * (1 - stripe[..., None]) + np.clip(np.array([0.97, 0.96, 0.93]) * (b / 0.62)[..., None], 0, 1) * stripe[..., None]
    return out


def jacket(color, kind, zone, data):
    top, low = color.max(-1), color.min(-1)
    r, g, b = np.moveaxis(color, -1, 0)
    loud = (kind == 1) & (top > 0.07) & (top - low > top * 0.34) & (b > g * 0.95)
    grain = np.clip(top - blur(top, 1.5), -0.02, 0.02)
    color = relevel(color, (kind == 1) & (zone == TOP), 0.2, True)
    color = relevel(color, (kind == 1) & (zone == BOTTOM), 0.085)
    return neutral(color, grow(loud, 5) & (kind == 1), 1 + grain, 0.8)


def spread(image, known):
    size = image.shape[0]
    stack = []
    value, weight = image * known[..., None], known.astype('f4')[..., None]
    while size > 1:
        stack.append((value, weight))
        size //= 2
        value = value.reshape(size, 2, size, 2, -1).sum((1, 3))
        weight = weight.reshape(size, 2, size, 2, 1).sum((1, 3))
        scale = np.where(weight > 1, 1 / np.maximum(weight, 1e-9), 1)
        value, weight = value * scale, weight * scale
    fill = value / np.maximum(weight, 1e-9)
    for value, weight in reversed(stack):
        fill = fill.repeat(2, 0).repeat(2, 1)
        fill = value + fill * (1 - weight)
    return np.where(known[..., None], image, fill)


def tank(color, kind, zone, data):
    pants = (zone == 3) & (kind == 1)
    value = color.max(-1)
    level = np.median(value[pants])
    return neutral(color, pants, np.clip(value / level, 0, 1.7) ** 0.75, 0.62)


def heights(data, size, low, high, wide):
    grid = np.full((size, size), -1.0, 'f4')
    place, uv = data['position0'], data['uv0']
    for t in data['index0']:
        p = place[t]
        if data['extra0'][t[0], 1] or p[:, 1].max() < low or p[:, 1].min() > high or np.abs(p[:, 0]).max() > wide:
            continue
        a, b, c = np.stack([uv[t, 0] * size, (1 - uv[t, 1]) * size], -1)
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(area) < 1e-6:
            continue
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 2, 0)
        x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 2, size - 1)
        y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
        v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area
        w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area
        slack = 1.6 / max(abs(area) ** 0.5, 1)
        inside = (v > -slack) & (w > -slack) & (v + w < 1 + slack)
        spot = grid[y0:y1 + 1, x0:x1 + 1]
        value = p[0, 1] + v * (p[1, 1] - p[0, 1]) + w * (p[2, 1] - p[0, 1])
        spot[inside] = np.maximum(spot[inside], value[inside])
    return grid


def shorts(color, kind, zone, data):
    tall = heights(data, color.shape[0], 0.72, 1.0, 0.26)
    skirt = blur((color.sum(-1) < 0.4).astype('f4'), 1.5) > 0.5
    cloth = np.clip((tall - 0.768) / 0.004, 0, 1) * ~(skirt | (zone == 2))
    hem = np.clip(1 - np.abs(tall - 0.774) / 0.003, 0, 1)
    grain = np.clip(color.max(-1) - blur(color.max(-1), 3), -0.03, 0.03)
    dark = (0.075 + grain - 0.03 * hem)[..., None] * np.array([1.0, 0.95, 1.0])
    return color * (1 - cloth[..., None]) + np.clip(dark, 0.02, 1) * cloth[..., None]


RULES = {'suit': suit, 'tweed': tweed, 'knit': knit, 'leather': leather, 'curls': curls, 'tank': tank, 'elder': elder, 'jacket': jacket, 'denim': denim, 'plaid': plaid, 'polo': polo, 'swim': swim, 'girl': girl, 'boy': boy}
