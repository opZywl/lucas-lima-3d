import os, shutil
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PH = os.path.join(ROOT, 'assets-src', 'props', 'ph')


def opened(path):
    keep = path + '.orig'
    if not os.path.exists(keep):
        shutil.copyfile(path, keep)
    return Image.open(keep).convert('RGB')


def cover(im, boxes, k, soft=3, seed=1):
    a = np.asarray(im).astype('f4')
    rng = np.random.default_rng(seed)
    for x0, y0, x1, y1 in boxes:
        x0, y0, x1, y1 = (int(v * k) for v in (x0, y0, x1, y1))
        ring = np.concatenate([a[y0 - 6:y0 - 1, x0:x1].reshape(-1, 3), a[y1 + 1:y1 + 6, x0:x1].reshape(-1, 3), a[y0:y1, x0 - 6:x0 - 1].reshape(-1, 3), a[y0:y1, x1 + 1:x1 + 6].reshape(-1, 3)])
        tone = np.median(ring, axis=0)
        h, w = y1 - y0, x1 - x0
        noise = np.asarray(Image.fromarray((rng.random((h // 6 + 2, w // 6 + 2)) * 255).astype('u1')).resize((w, h), Image.BICUBIC)).astype('f4') / 255 - 0.5
        fine = rng.random((h, w)) - 0.5
        patch = tone[None, None] * (1 + noise[..., None] * 0.14 + fine[..., None] * 0.05)
        mask = np.zeros((h, w), 'f4')
        mask[soft:-soft, soft:-soft] = 1
        mask = np.asarray(Image.fromarray((mask * 255).astype('u1')).filter(ImageFilter.GaussianBlur(soft / 1.5))).astype('f4')[..., None] / 255
        a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - mask) + patch * mask
    return Image.fromarray(np.clip(a, 0, 255).astype('u1'))


def erase_letters(im, jobs, k):
    a = np.asarray(im).astype('f4')
    for (x0, y0, x1, y1), (sx, sy) in jobs:
        x0, y0, x1, y1, sx, sy = (int(v * k) for v in (x0, y0, x1, y1, sx, sy))
        area = a[y0:y1, x0:x1]
        src = a[sy:sy + y1 - y0, sx:sx + x1 - x0]
        light = ((area[..., 1] > 105) & (area[..., 0] - area[..., 1] < 105)).astype('u1') * 255
        mask = Image.fromarray(light).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2.5))
        m = np.asarray(mask).astype('f4')[..., None] / 255
        a[y0:y1, x0:x1] = area * (1 - m) + src * m
    return Image.fromarray(np.clip(a, 0, 255).astype('u1'))


p = os.path.join(PH, 'CoffeeCart_01', 'textures', 'CoffeeCart_01_props_diff_2k.jpg')
im = opened(p)
k = im.width / 1000
im = cover(im, [(346, 106, 374, 162), (298, 256, 316, 334), (566, 194, 596, 262), (224, 206, 246, 266), (858, 574, 920, 638), (922, 566, 968, 644), (414, 674, 490, 702), (430, 612, 478, 626), (722, 492, 748, 548), (722, 612, 748, 672), (762, 126, 798, 218), (790, 455, 804, 552), (790, 575, 804, 672), (742, 502, 790, 550), (742, 622, 790, 670), (725, 130, 764, 208), (704, 100, 724, 222), (446, 826, 524, 884), (146, 214, 184, 282), (837, 912, 886, 952)], k)
im.save(p, quality=95)

p = os.path.join(PH, 'lifebuoy', 'textures', 'lifebuoy_diff_2k.jpg')
im = opened(p)
k = im.width / 1000
im = erase_letters(im, [((780, 170, 925, 385), (380, 380)), ((612, 676, 760, 905), (400, 690))], k)
im.save(p, quality=95)


def graft(im, jobs, k, soft=10):
    a = np.asarray(im).astype('f4')
    for (x0, y0, x1, y1), sy in jobs:
        x0, y0, x1, y1, sy = (int(v * k) for v in (x0, y0, x1, y1, sy))
        h, w = y1 - y0, x1 - x0
        mask = np.zeros((h, w), 'u1')
        mask[soft * 2:-soft * 2, soft * 2:-soft * 2] = 255
        m = np.asarray(Image.fromarray(mask).filter(ImageFilter.GaussianBlur(soft))).astype('f4')[..., None] / 255
        src = a[sy:sy + h, x0:x1]
        keep = np.median(a[y0:y1, x0:x1], axis=(0, 1)) / np.maximum(np.median(src, axis=(0, 1)), 1)
        a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + src * keep * m
    return Image.fromarray(np.clip(a, 0, 255).astype('u1'))


for kind in ('diff', 'arm'):
    p = os.path.join(PH, 'wooden_crate_02', 'textures', f'wooden_crate_02_{kind}_2k.jpg')
    im = opened(p)
    im = graft(im, [((14, 642, 132, 766), 532), ((214, 650, 336, 770), 534)], im.width / 900)
    im.save(p, quality=95)
print('ok')
