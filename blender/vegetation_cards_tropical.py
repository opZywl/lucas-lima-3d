import math
import cv2
import numpy as np
from vegetation_sprites import Canvas, Card, Sheet, Sprite, tone, unit
from vegetation_cards_broadleaf import flower_head


def noise1(rng, n, cells):
    xs = np.linspace(0, cells, n)
    v = rng.random(cells + 2)
    i = xs.astype(int)
    f = xs - i
    f = f * f * (3 - 2 * f)
    return v[i] * (1 - f) + v[i + 1] * f


def noise2(rng, h, w, cy, cx):
    return cv2.resize(rng.random((max(2, cy), max(2, cx)), np.float32), (w, h), interpolation=cv2.INTER_CUBIC)


def blade(seed, length=0.86, width=0.044, w=88, h=1024, young='#7d9a3c', deep='#3f6b24', rib='#b9b760', dry='#a58a4c', dryness=0.12, split=True):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    t = 1 - (y + 0.5) / h
    q = ((x + 0.5) / w * 2 - 1) * 1.08
    prof = np.minimum(1, 0.42 + t * 5.5) * np.power(np.clip(1 - t ** 2.6, 0, 1), 0.85)
    wob = (noise1(rng, h, 9) - 0.5)[:, None] * 0.05
    qq = q + wob
    edge = (prof - np.abs(qq)) * w / 2
    a = np.clip(edge + 0.5, 0, 1)
    if split:
        cut = rng.uniform(0.82, 0.93)
        a *= 1 - np.clip((t - cut) * 60, 0, 1) * (np.abs(qq - 0.05) < 0.16 * (t - cut) / (1 - cut + 1e-6) + 0.03)
    c0, c1, cr, cd = tone(young), tone(deep), tone(rib), tone(dry)
    mixv = np.clip(0.55 + 0.35 * (noise2(rng, h, w, 9, 3) - 0.5) - 0.25 * t, 0, 1)[..., None]
    rgb = c0 * (1 - mixv) + c1 * mixv
    streak = noise2(rng, h, w, 3, 34) * 0.6 + noise2(rng, h, w, 14, 48) * 0.4
    rgb = rgb * (0.84 + 0.32 * streak)[..., None]
    ribm = np.exp(-(qq / 0.075) ** 2)[..., None] * np.clip(1.15 - t, 0, 1)[..., None]
    rgb = rgb * (1 - 0.75 * ribm) + cr * 0.75 * ribm
    d = np.clip((t - (1 - dryness * 1.4)) / (dryness * 1.4 + 1e-6), 0, 1) ** 0.7
    d = np.clip(d + (noise2(rng, h, w, 22, 5) > 0.93) * 0.35 * dryness * 5, 0, 1)[..., None]
    rgb = rgb * (1 - d) + cd * d
    side = np.where(qq > 0, 1.0, -1.0)
    n = unit(np.dstack([side * 0.55 + qq * 0.3, np.zeros_like(q), np.full_like(q, 0.9)]))
    rgb = rgb * (0.93 + 0.1 * side)[..., None]
    return Sprite(rgb.astype(np.float32), a.astype(np.float32), n.astype(np.float32), (w / 2, h - 1), (w / 2, 1)), length, width


def leaflets(seed, width=512, height=1024, count=12, metres=(0.56, 0.9), **colors):
    rng = np.random.default_rng(seed)
    ppm = height / metres[1]
    c = Canvas(width, height, ppm, origin=(0.0, 0.004))
    real = width / ppm
    order = rng.permutation(count)
    for k, i in enumerate(order):
        sprite, length, w = blade(seed * 31 + i, **colors)
        x = (i + 0.5) / count * real
        s = length * rng.uniform(0.93, 1.0)
        aspect = (w * rng.uniform(0.92, 1.08) / 88) / (s / sprite.length)
        for shift in (-real, 0, real):
            if -0.1 < x + shift < real + 0.1:
                c.stamp(sprite, (x + shift, 0.0), math.pi / 2 + rng.normal(0, 0.012), s, width=aspect, gain=0.8 + 0.3 * k / count, tint=(1 + rng.normal(0, 0.05), 1, 1), shadow=0.3, blur=0.006, mirror=rng.random() < 0.5)
    return c.finish()


def banana_leaf(seed, width=512, height=1024, tears=17, metres=2.3):
    rng = np.random.default_rng(seed)
    h, w = height * 2, width * 2
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    v = 1 - (y + 0.5) / h
    u = (x + 0.5) / w * 2 - 1 + 0.03 * np.sin(v * 5 + seed)
    au = np.abs(u)
    side = (u > 0).astype(int)
    vv = np.clip((v - 0.09) / 0.9, 0, 1)
    prof = 0.9 * np.power(np.clip(np.sin(np.pi * np.power(vv, 0.8)), 0, 1), 0.42) * (vv > 0) * (vv < 1)
    edge_wave = np.stack([noise1(rng, h, 24), noise1(rng, h, 24)], 1)
    prof = prof * (0.95 + 0.07 * (edge_wave[(h - 1 - y).astype(int), side] - 0.5))
    a = np.clip((prof - au) * w / 2 + 0.5, 0, 1)
    lat = v - 0.13 * au ** 1.25
    edge_dry = np.zeros_like(a)
    for s in (0, 1):
        for _ in range(tears):
            at, start, open_ = rng.uniform(0.13, 0.93), rng.uniform(0.12, 0.72), rng.uniform(0.003, 0.02)
            depth = np.clip((au / np.maximum(prof, 1e-3) - start) / (1 - start), 0, 1)
            half = open_ * depth ** 0.8 + 0.0008
            gap = np.abs(lat - at) - half
            hit = (side == s) & (depth > 0)
            a = np.where(hit, np.minimum(a, np.clip(gap * h + 0.5, 0, 1)), a)
            edge_dry = np.where(hit, np.maximum(edge_dry, np.exp(-np.clip(gap, 0, 1) * 260) * depth), edge_dry)
    c0, c1 = tone('#8aa640'), tone('#4b7a27')
    big = noise2(rng, h, w, 12, 6)
    vein = 0.5 + 0.5 * np.sin(lat * 620 + 2 * noise2(rng, h, w, 20, 4))
    vein2 = noise1(rng, 4096, 900)[np.clip(lat * 4095, 0, 4095).astype(int)]
    m = np.clip(0.35 + 0.55 * big + 0.12 * vein, 0, 1)[..., None]
    rgb = (c0 * (1 - m) + c1 * m) * (0.82 + 0.34 * vein2)[..., None]
    border = np.clip(1 - (prof - au) * 9, 0, 1) ** 2 * 0.35
    dry = np.clip(edge_dry * 0.85 + border * (big > 0.45), 0, 1)[..., None]
    rgb = rgb * (1 - dry) + tone('#8c7440') * dry
    ribw = 0.05 * (1 - 0.75 * v) + 0.004
    stalk = au < ribw * np.where(v < 0.1, 1.15, 1)
    a = np.maximum(a, np.clip((ribw * 1.05 - au) * w / 2 + 0.5, 0, 1) * (v < 0.985))
    r = np.clip(1 - au / ribw, 0, 1)
    rib = tone('#b3c06a') * (0.62 + 0.45 * np.sqrt(r))[..., None]
    rgb = np.where(stalk[..., None], rib, rgb * (1 - 0.35 * np.exp(-(np.clip(au - ribw, 0, 1)) * 40))[..., None])
    slope = np.cos(lat * 620) * 0.22 + (vein2 - 0.5) * 0.5
    n = np.dstack([np.where(stalk, u / np.maximum(ribw, 1e-3) * 0.8, np.sign(u) * -0.12), np.where(stalk, 0, slope), np.ones_like(a)])
    small = lambda im: cv2.resize(im, (width, height), interpolation=cv2.INTER_AREA)
    sa = small(a.astype(np.float32))
    rgb = small((rgb * a[..., None]).astype(np.float32)) / np.maximum(sa, 1e-4)[..., None]
    return Card(rgb, sa, unit(small(n.astype(np.float32))), metres * width / height, metres)


def agave_leaf(seed, width=160, height=1024, metres=1.0):
    rng = np.random.default_rng(seed)
    h, w = height * 2, width * 2
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    v = 1 - (y + 0.5) / h
    u = (x + 0.5) / w * 2 - 1
    prof = 0.84 * np.power(np.clip(np.sin(np.pi * np.clip(0.16 + v * 0.84, 0, 1) ** 0.8), 0, 1), 0.7) * (1 - v ** 14)
    prof = np.maximum(prof, 0.05 * (1 - v))
    tooth = np.power(0.5 + 0.5 * np.cos(v * 2 * np.pi * 34 + 0.5 * np.sin(v * 40)), 9) * 0.13 * (v < 0.94)
    a = np.clip((prof + tooth - np.abs(u)) * w / 2 + 0.5, 0, 1)
    thorn = (np.abs(u) > prof)[..., None]
    c0, c1 = tone('#7f9a86'), tone('#4f7360')
    m = np.clip(noise2(rng, h, w, 7, 4) * 0.8 + 0.25 * np.abs(u), 0, 1)[..., None]
    rgb = c0 * (1 - m) + c1 * m
    rgb = rgb * (0.86 + 0.28 * noise2(rng, h, w, 6, 60))[..., None]
    band = np.clip(np.sin(v * 21 + 2.2 * np.abs(u)) * 2 - 1.1, 0, 1)[..., None] * 0.22
    rgb = rgb * (1 - band) + tone('#b9c7b4') * band
    tipm = np.clip((v - 0.95) * 22, 0, 1)[..., None]
    rgb = np.where(thorn, tone('#5a3a26'), rgb) * (1 - tipm) + tone('#3c2418') * tipm
    rgb = rgb * (0.55 + 0.45 * np.clip(v * 5, 0, 1))[..., None]
    n = np.dstack([u * 0.35, np.zeros_like(u), np.ones_like(u)])
    small = lambda im: cv2.resize(im, (width, height), interpolation=cv2.INTER_AREA)
    sa = small(a.astype(np.float32))
    rgb = small((rgb * a[..., None]).astype(np.float32)) / np.maximum(sa, 1e-4)[..., None]
    return Card(rgb, sa, unit(small(n.astype(np.float32))), metres * width / height, metres)


def fern_card(sheet, box, base, tip, width, height, metres, tint):
    c = Canvas(width, height, height / metres, origin=(0.5, 0.004))
    sprite = sheet.sprite(box, base, tip, grade=tint)
    c.stamp(sprite, (0, 0), math.pi / 2, metres * 0.97, shadow=0)
    return c.finish()


def grass_blades():
    sheet = Sheet('grass_medium_02_diffuse.jpg', 'grass_medium_02_alpha.png', 'grass_medium_02_nor_gl.jpg')
    boxes = [((0.031, 0.016, 0.174, 0.965), (0.045, 0.955), (0.15, 0.02)), ((0.858, 0.022, 0.98, 1.0), (0.945, 0.99), (0.905, 0.06)), ((0.147, 0.164, 0.3, 0.8), (0.155, 0.79), (0.24, 0.18)), ((0.36, 0.231, 0.408, 0.727), (0.371, 0.724), (0.392, 0.235)), ((0.67, 0.171, 0.829, 0.894), (0.69, 0.89), (0.75, 0.19))]
    dry = [((0.45, 0.056, 0.613, 0.763), (0.47, 0.76), (0.6, 0.06)), ((0.551, 0.447, 0.632, 0.805), (0.61, 0.8), (0.556, 0.45)), ((0.795, 0.26, 0.851, 0.62), (0.806, 0.615), (0.84, 0.265))]
    fresh = [sheet.sprite(b, p, q, grade=(0.78, 0.95, 0.7)) for b, p, q in boxes]
    old = [sheet.sprite(b, p, q, grade=(0.85, 0.8, 0.72)) for b, p, q in dry]
    return fresh, old


def bermuda():
    sheet = Sheet('grass_bermuda_01_diffuse.jpg', 'grass_bermuda_01_alpha.png', 'grass_bermuda_01_nor_gl.jpg')
    boxes = [((0.355, 0.029, 0.471, 0.312), (0.4, 0.31), (0.39, 0.035)), ((0.777, 0.321, 0.937, 0.548), (0.88, 0.545), (0.89, 0.325)), ((0.538, 0.36, 0.717, 0.547), (0.65, 0.545), (0.64, 0.365)), ((0.279, 0.404, 0.461, 0.539), (0.365, 0.537), (0.365, 0.41)), ((0.051, 0.418, 0.187, 0.542), (0.11, 0.54), (0.11, 0.42)), ((0.229, 0.629, 0.386, 0.986), (0.34, 0.984), (0.285, 0.635)), ((0.697, 0.664, 0.865, 0.991), (0.79, 0.989), (0.77, 0.67)), ((0.422, 0.685, 0.615, 0.991), (0.53, 0.989), (0.51, 0.69))]
    return [sheet.sprite(b, p, q, grade=(0.95, 1.0, 0.8)) for b, p, q in boxes]


def plume(seed):
    rng = np.random.default_rng(seed)
    c = Canvas(160, 512, 1400, origin=(0.5, 0.01))
    straw, seedc = tone('#a88f5e'), tone('#7d5f45')
    c.stem([(0, 0), (0.004, 0.17), (0.0, 0.34)], 0.0022, 0.001, straw, shadow=0)
    for i in range(150):
        t = rng.random() ** 0.85
        y0 = 0.08 + 0.25 * t
        f = rng.choice([-1, 1])
        ln = 0.055 * (1 - 0.75 * t) * rng.uniform(0.5, 1.1)
        a = math.pi / 2 - f * rng.uniform(0.2, 0.75)
        p = np.array([0, y0])
        e = p + np.array([math.cos(a), math.sin(a)]) * ln
        e2 = e + np.array([math.cos(a - f * 0.35), math.sin(a - f * 0.35)]) * ln * 0.45
        c.stem([tuple(p), tuple(e), tuple(e2)], 0.0009, 0.0017, seedc * rng.uniform(0.8, 1.5), straw * rng.uniform(0.8, 1.2), shadow=0.12, noise=0.3, seed=i)
    card = c.finish()
    return Sprite(card.rgb, card.a, card.n, (80, 507), (80, 20))


def reed_card(fresh, old, plumes, seed, width=512, height=1024, metres=2.4):
    rng = np.random.default_rng(seed)
    c = Canvas(width, height, height / metres, origin=(0.5, 0.004))
    W = width / height * metres
    for i in range(26):
        x = rng.normal(0, 0.09) * W
        lean = rng.normal(0, 0.13) + x * 0.35
        ln = metres * rng.uniform(0.55, 0.84)
        top = np.array([x + math.sin(lean) * ln, math.cos(lean) * ln])
        mid = np.array([x * 0.9 + math.sin(lean) * ln * 0.45, ln * 0.5])
        shade = 0.5 + 0.55 * i / 26
        c.stem([(x, 0), tuple(mid), tuple(top)], 0.0055, 0.0028, tone('#7c7f45') * shade, tone('#9a9a58') * shade, shadow=0.2, seed=i)
        for k in range(rng.integers(3, 6)):
            t = rng.uniform(0.18, 0.92)
            p = np.array([x, 0]) * (1 - t) + top * t
            f = rng.choice([-1, 1])
            c.stamp((fresh + old[:1])[rng.integers(len(fresh) + 1)], p, math.pi / 2 - f * rng.uniform(0.25, 0.75), rng.uniform(0.4, 0.75), width=rng.uniform(0.9, 1.3), mirror=f < 0, gain=shade * 1.05, tint=(1.05, 1, 0.85), shadow=0.2, blur=0.012)
        if rng.random() < 0.55:
            c.stamp(plumes[rng.integers(len(plumes))], top - np.array([math.sin(lean), math.cos(lean)]) * 0.05, math.pi / 2 - lean + rng.normal(0, 0.12), rng.uniform(0.3, 0.42), width=1.1, mirror=rng.random() < 0.5, gain=shade * 1.05, shadow=0.15, blur=0.01)
    return c.finish()


def tussock(fresh, old, seed, width=512, height=512, metres=0.95, count=170, warm=(1.12, 1.0, 0.74), dry=0.24, spread=0.52, thin=0.42):
    rng = np.random.default_rng(seed)
    ppm = height / metres
    c = Canvas(width, height, ppm, origin=(0.5, 0.012))
    W = width / ppm
    for i in range(count):
        f = rng.normal(0, 0.5)
        f = max(-1.25, min(1.25, f))
        x = f * W * 0.13 + rng.normal(0, 0.012)
        ln = metres * rng.uniform(0.4, 0.88) * (1 - 0.3 * abs(f))
        bank = old if rng.random() < dry else fresh
        s = bank[rng.integers(len(bank))]
        shade = 0.45 + 0.62 * i / count
        c.stamp(s, (x, 0), math.pi / 2 - f * spread, ln, width=thin * rng.uniform(0.8, 1.25), mirror=f < 0, gain=shade, tint=np.array(warm) * (1 + rng.normal(0, 0.06, 3)), shadow=0.2, blur=0.008)
    c.volume(0.05, 0.3)
    return c.finish()


def meadow_tuft(sprites, fresh, seed, width=512, height=256, metres=0.34, count=26, tint=(0.95, 1, 0.8)):
    rng = np.random.default_rng(seed)
    ppm = height / metres
    c = Canvas(width, height, ppm, origin=(0.5, 0.012))
    W = width / ppm
    for i in range(count * 2):
        x = rng.uniform(-0.4, 0.4) * W
        shade = 0.42 + 0.6 * i / (count * 2)
        ln = metres * rng.uniform(0.45, 0.88) * (1 - 0.6 * abs(x) / (0.5 * W))
        if i % 3:
            c.stamp(sprites[rng.integers(len(sprites))], (x, 0), math.pi / 2 - x * 1.1 + rng.normal(0, 0.12), ln, mirror=rng.random() < 0.5, gain=shade * 1.25, tint=tint, width=rng.uniform(0.55, 0.9), shadow=0.25, blur=0.005)
        else:
            c.stamp(fresh[rng.integers(len(fresh))], (x, 0), math.pi / 2 - x * 1.4 + rng.normal(0, 0.2), ln * 1.02, mirror=rng.random() < 0.5, gain=shade, tint=(1, 1, 0.8), width=0.55, shadow=0.2, blur=0.005)
    c.volume(0.025, 0.3)
    return c.finish()


def flower_card(heads, sprites, seed, width=256, height=256, metres=0.34, count=11, bloom=0.05, stem='#5c7a34', tall=(0.45, 0.88)):
    rng = np.random.default_rng(seed)
    ppm = height / metres
    c = Canvas(width, height, ppm, origin=(0.5, 0.012))
    W = width / ppm
    for i in range(16):
        x = rng.uniform(-0.3, 0.3) * W
        c.stamp(sprites[rng.integers(len(sprites))], (x, 0), math.pi / 2 - x * 3 + rng.normal(0, 0.2), metres * rng.uniform(0.25, 0.5), mirror=rng.random() < 0.5, gain=0.6 + 0.5 * i / 16, shadow=0.25, blur=0.005)
    for i in range(count):
        x = rng.uniform(-0.16, 0.16) * W
        top = np.array([np.clip(x * 2.4 + rng.normal(0, 0.03), -0.42 * W, 0.42 * W), metres * rng.uniform(*tall)])
        mid = np.array([x * 1.2, top[1] * 0.55])
        green = tone(stem)
        c.stem([(x, 0), tuple(mid), tuple(top)], 0.0016, 0.0013, green * 0.7, green, shadow=0.1)
        tilt = rng.uniform(-1.05, 0.2)
        c.stamp(heads[rng.integers(len(heads))], top - np.array([0, bloom * 0.5 * math.cos(tilt)]), math.pi / 2 + rng.normal(0, 0.2), bloom * rng.uniform(0.85, 1.12), pitch=tilt, gain=0.85 + 0.2 * i / count, shadow=0.2, blur=0.005)
    return c.finish()


def photo_heads():
    dand = Sheet('dandelion_01_diffuse.jpg', 'dandelion_01_alpha.png', 'dandelion_01_nor_gl.jpg')
    peri = Sheet('periwinkle_plant_diffuse.jpg', 'periwinkle_plant_opacity.png', 'periwinkle_plant_nor_gl.jpg')
    yellow = [dand.sprite((0.578, 0.021, 0.788, 0.24), (0.683, 0.235), (0.683, 0.03)), dand.sprite((0.805, 0.019, 1.0, 0.24), (0.903, 0.235), (0.903, 0.03))]
    pink = [peri.sprite((0.288, 0.246, 0.526, 0.488), (0.407, 0.486), (0.407, 0.25), grade=(0.95, 0.9, 1.05), saturation=0.8), peri.sprite((0.796, 0.598, 0.967, 0.772), (0.881, 0.77), (0.881, 0.6), grade=(0.95, 0.9, 1.05), saturation=0.8)]
    return yellow, pink


def coconut_patch(size=128):
    rng = np.random.default_rng(3)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    base = tone('#6f7f33') * (1 - y[..., None]) + tone('#8c7440') * y[..., None]
    fibre = noise2(rng, size, size, 5, 40)
    spots_ = noise2(rng, size, size, 9, 9)
    rgb = base * (0.72 + 0.4 * fibre)[..., None]
    rgb = np.where((spots_ > 0.75)[..., None], rgb * 0.65 + tone('#6a4f30') * 0.35, rgb)
    return Card(rgb.astype(np.float32), np.ones((size, size), np.float32), np.dstack([np.zeros((size, size)), np.zeros((size, size)), np.ones((size, size))]).astype(np.float32), 0.2, 0.2)


def fibre_patch(size=128):
    rng = np.random.default_rng(4)
    h = w = size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    weave = 0.5 + 0.25 * np.sin((x + y) * 0.55 + 3 * noise2(rng, h, w, 6, 6)) + 0.25 * np.sin((x - y) * 0.6 + 3 * noise2(rng, h, w, 6, 6))
    rgb = tone('#8a6b42') * (0.35 + 0.85 * weave * (0.7 + 0.6 * noise2(rng, h, w, 40, 10)))[..., None]
    return Card(rgb.astype(np.float32), np.ones((h, w), np.float32), np.dstack([np.zeros((h, w)), np.zeros((h, w)), np.ones((h, w))]).astype(np.float32), 0.2, 0.2)


def fern_sheet():
    return Sheet('fern_02_diffuse.jpg', 'fern_02_alpha.png', 'fern_02_nor_gl.jpg')


CARDS = {
    'palm_a': lambda s: leaflets(7),
    'palm_b': lambda s: leaflets(19, young='#a3a04a', deep='#6f7c30', dry='#94713c', dryness=0.3),
    'banana_a': lambda s: banana_leaf(3),
    'banana_b': lambda s: banana_leaf(8, tears=26),
    'agave': lambda s: agave_leaf(5),
    'fern_a': lambda s: fern_card(s['fern'], (0.312, 0.023, 0.457, 0.764), (0.41, 0.76), (0.37, 0.026), 224, 1024, 0.95, (0.85, 1.0, 0.8)),
    'fern_b': lambda s: fern_card(s['fern'], (0.087, 0.11, 0.236, 0.95), (0.168, 0.945), (0.178, 0.113), 224, 1024, 1.05, (0.82, 1.0, 0.78)),
    'reed': lambda s: reed_card(*s['blade'], s['plume'], 5),
    'beach_a': lambda s: tussock(*s['blade'], 6, width=448, height=448),
    'beach_b': lambda s: tussock(*s['blade'], 14, width=448, height=448, count=110, dry=0.34),
    'tuft_a': lambda s: meadow_tuft(s['low'], s['blade'][0], 7, width=448, height=224),
    'tuft_b': lambda s: meadow_tuft(s['low'], s['blade'][0], 9, width=448, height=224, count=20, tint=(1.1, 1.0, 0.75)),
    'flower_white': lambda s: flower_card(s['white'], s['low'], 3),
    'flower_yellow': lambda s: flower_card(s['photo'][0], s['low'], 4, bloom=0.045),
    'flower_pink': lambda s: flower_card(s['photo'][1], s['low'], 5, bloom=0.05),
    'coconut': lambda s: coconut_patch(),
    'fibre': lambda s: fibre_patch()
}
SOURCES = {
    'fern': fern_sheet,
    'blade': grass_blades,
    'low': bermuda,
    'plume': lambda: [plume(s) for s in (1, 2, 3)],
    'photo': photo_heads,
    'white': lambda: [flower_head(tone('#f4f1ec'), tone('#e0a92c'), s, count=13) for s in (11, 12)]
}
