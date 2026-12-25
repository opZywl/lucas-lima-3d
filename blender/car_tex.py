import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets-src', 'car', 'tex')
FONTS = os.path.join(ROOT, 'blender', 'fonts')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)


def font(size, bold=True):
    return ImageFont.truetype(os.path.join(FONTS, f"SpaceGrotesk-{'Bold' if bold else 'Medium'}.ttf"), size)


def save(name, a):
    a = np.clip(a, 0, 1)
    Image.fromarray((a * 255 + 0.5).astype('uint8')).save(os.path.join(OUT, name))
    print(name, a.shape)


def blur(a, r, wrap=True):
    pad = int(r * 4) + 2
    b = np.pad(a, pad, mode='wrap' if wrap else 'edge')
    k = np.exp(-0.5 * (np.arange(-pad + 1, pad) / r) ** 2)
    k /= k.sum()
    b = np.apply_along_axis(lambda m: np.convolve(m, k, 'same'), 0, b)
    b = np.apply_along_axis(lambda m: np.convolve(m, k, 'same'), 1, b)
    return b[pad:-pad, pad:-pad]


def spectral(n, beta, seed, lo=1, hi=None):
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    k = np.hypot(*np.meshgrid(f, f))
    k[0, 0] = 1
    amp = k ** -beta
    amp[k < lo] = 0
    if hi:
        amp *= np.exp(-(k / hi) ** 4)
    amp[0, 0] = 0
    s = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) * amp))
    return (s - s.mean()) / s.std()


def normal_map(h, scale_u, scale_v=None):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * scale_u
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 0.5 * (scale_v or scale_u)
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def norm01(a, lo=2, hi=98):
    p, q = np.percentile(a, [lo, hi])
    return np.clip((a - p) / (q - p), 0, 1)


def grain():
    n = 256
    cells = spectral(n, 0.2, 3, 14, 62)
    fine = spectral(n, 0.0, 4, 40, 110)
    h = np.tanh(cells * 0.9) * 0.7 + fine * 0.25
    save('grain_n.png', normal_map(h, 0.62))


def dirt():
    n = 512
    cloud = norm01(spectral(n, 1.55, 21, 2, 90))
    streak = norm01(spectral(n, 1.0, 22, 6, 160))
    drops = np.zeros((n, n))
    yy, xx = np.mgrid[0:n, 0:n]
    for _ in range(420):
        r = rng.pareto(2.4) * 1.5 + 1.1
        r = min(r, 11)
        cx, cy = rng.uniform(0, n, 2)
        w = int(r * 2.4 + 3)
        xs, ys = (np.arange(-w, w + 1) + int(cx)) % n, (np.arange(-w, w + 1) + int(cy)) % n
        dx, dy = np.meshgrid(np.arange(-w, w + 1) + int(cx) - cx, np.arange(-w, w + 1) + int(cy) - cy)
        a = np.arctan2(dy, dx)
        q = np.hypot(dx, dy) / (r * (1 + 0.16 * np.sin(a * 3 + cx) + 0.10 * np.sin(a * 7 + cy)))
        drops[np.ix_(ys, xs)] = np.maximum(drops[np.ix_(ys, xs)], np.clip(1.6 - q * 1.3, 0, 1) * rng.uniform(0.55, 1))
    fine = norm01(spectral(n, 0.35, 23, 20, 240))
    save('dirt.png', np.stack([cloud, np.clip(drops, 0, 1), fine * 0.7 + streak * 0.3], -1))


W, H = 1024, 1024
SIDE, TREAD = (0.02, 0.44), (0.50, 0.94)


def text_on(draw, body, size, x, y, bold=True, spacing=0, wrap=W):
    f = font(size, bold)
    widths = [draw.textlength(c, font=f) for c in body]
    total = sum(widths) + spacing * (len(body) - 1)
    cx = x - total / 2
    for c, w in zip(body, widths):
        for off in (-wrap, 0, wrap):
            draw.text((cx + off, y), c, font=f, fill=255, anchor='lm')
        cx += w + spacing
    return total


def wheel():
    h = np.zeros((H, W))
    mask = np.zeros((H, W))
    cavity = np.ones((H, W))
    y0, y1 = int((1 - SIDE[1]) * H), int((1 - SIDE[0]) * H)
    sh = y1 - y0
    t = (np.arange(sh) + 0.5) / sh
    band = np.zeros((sh, W))
    band += 0.9 * np.exp(-((t - 0.05) / 0.012) ** 2)[:, None]
    for c, a, w in ((0.205, 0.55, 0.0055), (0.225, 0.55, 0.0055), (0.790, 0.8, 0.010), (0.815, 0.5, 0.006), (0.885, 0.7, 0.010), (0.905, 0.5, 0.006)):
        band += a * np.exp(-((t - c) / w) ** 2)[:, None]
    ribs = (np.sin(np.arange(W) / W * 2 * math.pi * 150) > 0.1).astype(float)
    band += 0.5 * ribs[None] * ((t > 0.835) & (t < 0.872))[:, None]
    knurl = (np.sin(np.arange(W) / W * 2 * math.pi * 96) > 0).astype(float)
    band += 0.55 * knurl[None] * ((t > 0.095) & (t < 0.185))[:, None]
    wide = 4096
    k = wide / 2048
    cy = sh * 0.475

    def layer(items):
        img = Image.new('L', (wide, int(sh * k)), 0)
        d = ImageDraw.Draw(img)
        for body, size, x, y, bold, gap in items:
            text_on(d, body, int(size * k), wide * x, y * k, bold, gap * k, wrap=wide)
        return np.asarray(img.resize((W, sh), Image.LANCZOS), float) / 255
    b = layer([('LUCAS LIMA', 148, 0.33, cy, True, 9), ('{.}', 138, 0.80, cy - 6, True, 4)])
    s = layer([('33x11.50 R17 LT', 34, 0.17, sh * 0.725, False, 2), ('ALL TERRAIN', 34, 0.45, sh * 0.725, False, 3), ('LL 3D  M+S', 34, 0.78, sh * 0.725, False, 3), ('TUBELESS   LOAD RANGE E   RADIAL', 22, 0.30, sh * 0.262, False, 2), ('ROTATION FREE   MAX 65 PSI', 22, 0.77, sh * 0.262, False, 2)])
    edge = blur(b, 1.2)
    band += edge * 1.25 + blur(s, 0.8) * 0.75
    mask[y0:y1] = np.clip((blur(b, 0.9) - 0.42) * 6, 0, 1)
    h[y0:y1] = band
    cavity[y0:y1] = np.clip(1 - 0.35 * np.clip(blur(band, 3) - band, 0, 1), 0, 1)

    v0, v1 = int((1 - TREAD[1]) * H), int((1 - TREAD[0]) * H)
    th = v1 - v0
    tread = np.ones((th, W)) * 1.0
    r = np.random.default_rng(5)
    img = Image.new('L', (W * 2, th * 2), 0)
    d = ImageDraw.Draw(img)
    pitch = W * 2 / 4
    for row, (xc, half, count, amp) in enumerate(((0.095, 0.024, 3, 5), (0.033, 0.026, 3, 7), (-0.033, 0.026, 3, 7), (-0.095, 0.024, 3, 5))):
        yc = (0.5 - xc / 0.25) * th * 2
        hh = half / 0.25 * th * 2 * 0.82
        for p in range(4):
            for k in range(count):
                x = (p + (k + 1) / (count + 1) * 0.92 + (0.0 if row < 2 else 0.42)) * pitch
                pts = []
                for q in np.linspace(-1, 1, 9):
                    pts.append((x + amp * 2 * (1 if int((q + 1) * 4) % 2 else -1) + q * 10, yc + q * hh))
                for off in (-W * 2, 0, W * 2):
                    d.line([(a + off, c) for a, c in pts], fill=255, width=7, joint='curve')
    sipes = np.asarray(img.resize((W, th), Image.LANCZOS), float) / 255
    tread -= sipes * 1.5
    tread += blur(rng.normal(size=(th, W)), 1.2) * 0.12
    h[v0:v1] = tread
    cavity[v0:v1] = 1 - 0.72 * np.clip(blur(sipes, 0.8) * 1.2, 0, 1)
    rough = norm01(spectral(1024, 1.0, 31, 3, 260))
    n = normal_map(h, 0.95, 1.7)
    guard = np.zeros((H, W), bool)
    guard[y0 - 3:y1 + 3] = guard[v0 - 3:v1 + 3] = True
    for e in (y0, y1, v0, v1):
        n[max(e - 2, 0):e + 2] = (0.5, 0.5, 1.0)
    n[~guard] = (0.5, 0.5, 1.0)
    save('wheel_n.png', n)
    save('wheel_c.png', np.repeat((cavity * (0.86 + 0.14 * rough))[..., None], 3, -1))
    save('wheel_l.png', np.repeat(mask[..., None], 3, -1))


def instruments():
    s = 2
    w, h = 1024, 512
    img = Image.new('RGB', (w * s, h * s), (3, 3, 4))
    d = ImageDraw.Draw(img)
    ink, dim, red = (244, 244, 246), (120, 120, 126), (255, 60, 40)

    def dial(cx, cy, r, marks, label, sub):
        a0, a1 = math.radians(222), math.radians(-42)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(52, 52, 56), width=3)
        n = len(marks) - 1
        for i in range(n * 5 + 1):
            t = i / (n * 5)
            a = a0 + (a1 - a0) * t
            major = i % 5 == 0
            r0 = r * (0.80 if major else 0.88)
            d.line([(cx + math.cos(a) * r0, cy - math.sin(a) * r0), (cx + math.cos(a) * r * 0.95, cy - math.sin(a) * r * 0.95)], fill=ink if major else dim, width=7 if major else 3)
            if major:
                d.text((cx + math.cos(a) * r * 0.63, cy - math.sin(a) * r * 0.63), marks[i // 5], font=font(int(r * 0.19)), fill=ink, anchor='mm')
        d.text((cx, cy + r * 0.42), label, font=font(int(r * 0.13), False), fill=dim, anchor='mm')
        d.text((cx, cy + r * 0.70), sub, font=font(int(r * 0.17)), fill=ink, anchor='mm')
    px = lambda m: int((0.142 + m) / 0.284 * w * s)
    cy, r = 150 * s, int(0.0385 / 0.284 * w * s)
    dial(px(-0.088), cy, r, ['0', '20', '40', '60', '80', '100', '120'], 'km/h', 'LL 3D')
    dial(px(0.088), cy, r, ['0', '1', '2', '3', '4', '5', '6'], 'x1000', '4x4')
    d.text((px(0), cy - 16 * s), '{.}', font=font(86 * s), fill=ink, anchor='mm')
    d.text((px(0), cy + 52 * s), 'LUCAS LIMA', font=font(21 * s), fill=ink, anchor='mm')
    d.rectangle([px(-0.022), cy + 78 * s, px(0.022), cy + 81 * s], fill=(60, 60, 64))
    x1, y0 = 386 * s, 300 * s
    d.rectangle([0, y0, x1, h * s], fill=(8, 8, 9))
    for i in range(9):
        d.line([(0, y0 + i * 24 * s), (x1, y0 + i * 24 * s)], fill=(22, 22, 24), width=2)
    for i in range(17):
        d.line([(i * 24 * s, y0), (i * 24 * s, h * s)], fill=(22, 22, 24), width=2)
    road = [(24, 190), (90, 160), (136, 172), (186, 128), (216, 92), (282, 100), (360, 60)]
    d.line([(x * s, y0 + y * s) for x, y in road], fill=(92, 92, 98), width=7 * s, joint='curve')
    d.line([(x * s, y0 + y * s) for x, y in road[:5]], fill=ink, width=4 * s, joint='curve')
    c = (216 * s, y0 + 92 * s)
    d.ellipse([c[0] - 10 * s, c[1] - 10 * s, c[0] + 10 * s, c[1] + 10 * s], fill=ink)
    d.ellipse([c[0] - 5 * s, c[1] - 5 * s, c[0] + 5 * s, c[1] + 5 * s], fill=(8, 8, 9))
    d.text((18 * s, y0 + 32 * s), '{.}', font=font(46 * s), fill=ink, anchor='lm')
    d.text((18 * s, y0 + 72 * s), 'LUCAS', font=font(22 * s), fill=ink, anchor='lm')
    d.text((18 * s, y0 + 96 * s), 'LIMA', font=font(22 * s), fill=ink, anchor='lm')
    d.text((370 * s, y0 + 192 * s), 'N 3D', font=font(18 * s, False), fill=dim, anchor='rm')
    img.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, 'dash.png'))
    print('dash.png')


def fir():
    s = 2
    n = 512
    img = Image.new('RGBA', (n * s, n * s), (24, 44, 30, 0))
    d = ImageDraw.Draw(img)
    r = np.random.default_rng(8)
    for cell in range(2):
        x0 = (128 + 256 * cell) * s
        greens = [(30, 58, 36), (42, 78, 46), (56, 96, 54), (26, 50, 34), (70, 108, 62)]

        def needles(a, b, length, count, w):
            a, b = np.array(a, float), np.array(b, float)
            t = (b - a) / np.linalg.norm(b - a)
            p = np.array([-t[1], t[0]])
            for i in range(count):
                k = (i + r.uniform(-0.3, 0.3)) / count
                o = a + (b - a) * k
                for side in (-1, 1):
                    ln = length * (1 - 0.45 * k) * r.uniform(0.8, 1.12)
                    e = o + (t * r.uniform(0.62, 0.95) + p * side * r.uniform(0.62, 0.92)) * ln
                    d.line([tuple(o), tuple(e)], fill=(*greens[r.integers(len(greens))], 255), width=int(w))
        base, tip = (x0, (n - 6) * s), (x0 + r.uniform(-8, 8) * s, 16 * s)
        for i in range(9):
            k = 0.10 + 0.80 * i / 9
            y = base[1] + (tip[1] - base[1]) * k
            for side in (-1, 1):
                ln = (104 * (1 - k) ** 0.75 + 16) * s * r.uniform(0.88, 1.06)
                a = (x0, y)
                b = (x0 + side * ln * 0.86, y - ln * 0.72)
                d.line([a, b], fill=(70, 50, 34, 255), width=3 * s)
                needles(a, b, 25 * s, int(17 * (1 - k) + 9), 2.6 * s)
        d.line([base, tip], fill=(78, 56, 38, 255), width=5 * s)
        needles(base, tip, 30 * s, 46, 2.8 * s)
    a = np.asarray(img.resize((n, n), Image.LANCZOS), float) / 255
    rgb, al = a[..., :3], a[..., 3]
    solid = al > 0.5
    fillc = np.where(solid[..., None], rgb, 0)
    wsum = solid.astype(float)
    for _ in range(5):
        fillc = np.stack([blur(fillc[..., i], 2.0, False) for i in range(3)], -1)
        wsum = blur(wsum, 2.0, False)
    bleed = fillc / np.maximum(wsum, 1e-3)[..., None]
    save('fir.png', np.concatenate([np.where(solid[..., None], rgb, np.clip(bleed, 0, 1)), np.clip((al - 0.18) * 1.6, 0, 1)[..., None]], -1))


if __name__ == '__main__':
    jobs = dict(grain=grain, dirt=dirt, wheel=wheel, instruments=instruments, fir=fir)
    for name in (sys.argv[1:] or jobs):
        jobs[name]()
