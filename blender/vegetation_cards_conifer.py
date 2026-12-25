import math
import numpy as np
from vegetation_sprites import Canvas, Sheet, Sprite, splat, tone

BARK = tone('#5a4632')
BARK_YOUNG = tone('#6e5a3c')
FIR_BOXES = {
    'cross': ((0.1886, 0.045, 0.4296, 0.315), (0.3055, 0.311), (0.288, 0.048)),
    'single': ((0.5375, 0.0964, 0.5915, 0.230), (0.5587, 0.2275), (0.5677, 0.0996)),
    'trident': ((0.651, 0.0386, 0.9386, 0.3715), (0.8075, 0.368), (0.831, 0.0424)),
    'pair': ((0.3846, 0.2873, 0.4604, 0.3837), (0.4328, 0.379), (0.4405, 0.2905)),
    'fork': ((0.4925, 0.257, 0.632, 0.4017), (0.540, 0.3985), (0.5517, 0.260)),
    'spray': ((0.304, 0.398, 0.645, 0.778), (0.4823, 0.7744), (0.499, 0.4017)),
    'fan': ((0.633, 0.4518, 0.958, 0.8316), (0.7888, 0.829), (0.786, 0.4576))
}
FIR_LENGTH = {'cross': 0.25, 'single': 0.13, 'trident': 0.31, 'pair': 0.09, 'fork': 0.14, 'spray': 0.37, 'fan': 0.36}


def fir_sprites():
    sheet = Sheet('fir_tree_01_twig_diff.jpg', 'fir_tree_01_twig_alpha.png', 'fir_tree_01_twig_nor_gl.jpg')
    return {k: sheet.sprite(box, base, tip, grade=(0.92, 1.0, 1.02), saturation=0.92) for k, (box, base, tip) in FIR_BOXES.items()}


def fir_lateral(canvas, sprites, rng, start, angle, length, gain, bend):
    heavy = ['spray', 'fan', 'trident', 'spray']
    pos = np.array(start, float)
    done = 0.0
    points = [pos.copy()]
    plan = []
    while done < length:
        t = done / max(length, 1e-3)
        a = angle + bend * t + rng.normal(0, 0.05)
        kind = heavy[rng.integers(len(heavy))] if length - done > 0.26 else ('cross' if length - done > 0.16 else 'fork')
        size = FIR_LENGTH[kind] * rng.uniform(0.86, 1.1)
        plan.append((kind, pos.copy(), a, size, t))
        step = size * 0.42
        pos = pos + np.array([math.cos(a), math.sin(a)]) * step
        points.append(pos.copy())
        done += step
    canvas.stem([tuple(p) for p in points], 0.0042, 0.0018, BARK_YOUNG * 0.6, BARK_YOUNG * 0.8, shadow=0.2)
    for kind, p, a, size, t in plan:
        fresh = max(0.0, t - 0.45)
        tint = (1 + 0.38 * fresh, 1 + 0.22 * fresh, 1 - 0.12 * fresh)
        canvas.stamp(sprites[kind], p, a, size, width=rng.uniform(0.85, 1.08), pitch=rng.uniform(-0.35, 0.35), roll=rng.uniform(-0.5, 0.5), mirror=rng.random() < 0.5, gain=gain * rng.uniform(0.9, 1.1) * (1 + 0.15 * fresh), tint=tint, shadow=0.34, blur=0.014)


def fir_bough(sprites, seed, width=512, height=1024, ppm=440, reach=0.6, gaps=0.0, density=1.0, cover=1.0):
    rng = np.random.default_rng(seed)
    c = Canvas(width, height, ppm, origin=(0.5, 0.008))
    total = height / ppm * 0.86
    sway = rng.uniform(-0.05, 0.05)
    spine = lambda s: np.array([sway * math.sin(s * math.pi) + 0.012 * math.sin(s * 9 + seed), s * total])
    c.stem([tuple(spine(s)) for s in np.linspace(0, 0.97, 16)], 0.013, 0.004, BARK * 0.6, BARK_YOUNG * 0.8, shadow=0)
    jobs = []
    spacing = 0.07 / density
    count = int(total / spacing)
    side = 1 if rng.random() < 0.5 else -1
    for i in range(count):
        s = 0.045 + (i + rng.uniform(-0.3, 0.3)) / count * 0.9
        for flank in (side, -side) if rng.random() < 0.6 else (side,):
            if rng.random() < gaps:
                continue
            profile = min(1, 0.35 + max(0, s - 0.03) / 0.16) * (1 - s) ** 0.82
            length = reach * profile * rng.uniform(0.74, 1.16) + 0.07
            spread = math.radians(62 - 20 * s) + rng.normal(0, 0.09)
            jobs.append((rng.uniform(0, 1) + 0.35 * s, s, flank, length, spread))
        side = -side
    over = int(count * 0.8 * cover)
    for i in range(over):
        s = 0.12 + (i + rng.random()) / over * 0.8
        flank = rng.choice([-1, 1])
        jobs.append((1.1 + rng.random() * 0.5, s, flank, 0.08 + 0.16 * reach * (1 - s), math.radians(rng.uniform(12, 48))))
    jobs.sort()
    for order, (_, s, flank, length, spread) in enumerate(jobs):
        gain = 0.66 + 0.46 * order / len(jobs)
        angle = math.pi / 2 - flank * spread
        fir_lateral(c, sprites, rng, spine(s), angle, length, gain * rng.uniform(0.92, 1.08), flank * 0.3)
    for k, (s, kind) in enumerate([(0.74, 'trident'), (0.82, 'cross'), (0.9, 'trident'), (0.97, 'cross')]):
        c.stamp(sprites[kind], spine(s), math.pi / 2 + rng.normal(0, 0.08), FIR_LENGTH[kind] * (0.95 - 0.12 * k), gain=1.05 + 0.05 * k, tint=(1.12, 1.08, 0.95), shadow=0.3, blur=0.014)
    c.volume(0.05, 0.55)
    return c.finish()


def fir_leader(sprites, seed, width=256, height=512, ppm=440):
    rng = np.random.default_rng(seed)
    c = Canvas(width, height, ppm, origin=(0.5, 0.01))
    total = height / ppm * 0.84
    c.stem([(0.006 * math.sin(s * 7), s * total) for s in np.linspace(0, 0.95, 10)], 0.011, 0.004, BARK, BARK_YOUNG, shadow=0)
    levels = [0.05, 0.16, 0.27, 0.40, 0.53, 0.68, 0.8]
    for s in levels:
        arms = [(-1, 0.75), (1, 0.75), (-1, 0.45), (1, 0.45), (0, 0.2)]
        rng.shuffle(arms)
        for flank, open_ in arms:
            a = math.pi / 2 - flank * (open_ * (1 - 0.4 * s) + rng.normal(0, 0.12))
            fir_lateral(c, sprites, rng, (0, s * total), a, (0.21 * (1 - s) + 0.05) * rng.uniform(0.8, 1.1), rng.uniform(0.75, 1.05), -flank * 0.35)
    for s, kind in ((0.72, 'trident'), (0.86, 'cross'), (0.97, 'single')):
        c.stamp(sprites[kind], (0, s * total), math.pi / 2 + rng.normal(0, 0.04), FIR_LENGTH[kind] * 0.85, gain=1.1, shadow=0.3, blur=0.014)
    c.volume(0.05, 0.5)
    return c.finish()


def araucaria_rope(seed, length=0.5, radius=0.012, leaf=0.052, count=300, bend=0.0, taper=0.5, size=512, ppm=900):
    rng = np.random.default_rng(seed)
    pts, nor, col = [], [], []
    dark, fresh, dry = tone('#2b4424'), tone('#6f8b48'), tone('#7d5f3a')
    golden = math.pi * (3 - math.sqrt(5))
    many = 2600
    for i in range(count):
        s = (i + 0.5) / count
        az = i * golden + rng.normal(0, 0.14)
        size_leaf = leaf * (1 - taper * abs(s - 0.35) ** 1.2) * rng.uniform(0.85, 1.12)
        t = rng.random(many) ** 0.85
        q = rng.uniform(-1, 1, many)
        profile = np.where(t < 0.28, 0.62 + 1.36 * t, np.maximum(1 - (np.maximum(t - 0.28, 0) / 0.72) ** 1.5, 0))
        half = size_leaf * 0.145
        opening = 0.95 + 0.2 * rng.random() - 0.55 * s
        curve = opening * (1.05 - 0.4 * t)
        out = radius * (1 - 0.55 * s) + size_leaf * np.sin(curve) * t
        up = size_leaf * np.cos(curve) * t
        keel = (1 - np.abs(q)) * half * 0.4
        x_, y_, z_ = q * profile * half, s * length + up, out + keel
        nrm = np.stack([np.sign(q) * 0.5, np.full_like(q, 0.45), np.full_like(q, 0.74)], 1)
        ca, sa = math.cos(az), math.sin(az)
        px, pz = x_ * ca + z_ * sa, -x_ * sa + z_ * ca
        nx, nz = nrm[:, 0] * ca + nrm[:, 2] * sa, -nrm[:, 0] * sa + nrm[:, 2] * ca
        px = px + bend * (y_ / length) ** 2 * length
        pts.append(np.stack([px, y_, pz], 1))
        nor.append(np.stack([nx, nrm[:, 1], nz], 1))
        blend = np.clip(0.2 + 0.8 * max(0, s - 0.6) + 0.22 * t + rng.normal(0, 0.08), 0, 1)[:, None]
        c = dark * (1 - blend) + fresh * blend
        point = np.clip((t - 0.9) * 8, 0, 1)[:, None]
        c = c * (1 - 0.6 * point) + dry * 0.6 * point
        if s < 0.1 and rng.random() < 0.4:
            c = c * 0.5 + dry * 0.4
        col.append(c * (0.88 + 0.24 * np.abs(q))[:, None] * rng.uniform(0.82, 1.14))
    rgb, a, n = splat(np.concatenate(pts).astype(np.float32), np.concatenate(nor).astype(np.float32), np.concatenate(col).astype(np.float32), size, ppm, center=(0, length * 0.5))
    base = (size / 2, size / 2 + length * 0.5 * ppm)
    tip = (size / 2, size / 2 - length * 0.5 * ppm)
    return Sprite(rgb, a, n, base, tip)


def araucaria_ropes():
    return [araucaria_rope(11, bend=0.0), araucaria_rope(12, bend=0.14), araucaria_rope(13, bend=-0.1, count=260), araucaria_rope(14, length=0.4, bend=0.06, count=240, ppm=1050)]


def araucaria_fan(ropes, seed, size=512, ppm=430, opening=1.3, count=22, reach=0.62):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.05))
    jobs = []
    for i in range(count):
        f = (i + 0.5) / count * 2 - 1 + rng.normal(0, 0.05)
        jobs.append((rng.random() + 0.5 * (1 - abs(f)), f))
    jobs.sort()
    wood = tone('#4d3a28')
    for order, (_, f) in enumerate(jobs):
        a = math.pi / 2 - f * opening
        length = reach * (1 - 0.22 * abs(f)) * rng.uniform(0.62, 1.12)
        root = np.array([f * 0.06, 0.02 + 0.05 * rng.random()])
        c.stem([tuple(root), tuple(root + np.array([math.cos(a), math.sin(a)]) * length * 0.3)], 0.007, 0.005, wood, shadow=0.15)
        c.stamp(ropes[rng.integers(len(ropes))], root + np.array([math.cos(a), math.sin(a)]) * length * 0.1, a, length, width=rng.uniform(1.0, 1.25), pitch=rng.uniform(-0.4, 0.4), mirror=rng.random() < 0.5, gain=0.68 + 0.45 * order / count, shadow=0.42, blur=0.018)
    c.volume(0.05, 0.6)
    return c.finish()


def araucaria_star(ropes, seed, size=512, ppm=430, count=24, reach=0.52):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.5))
    order = rng.permutation(count)
    for k, i in enumerate(order):
        inner = k / count
        a = i / count * 2 * math.pi + rng.normal(0, 0.1)
        length = reach * (1 - 0.42 * inner) * rng.uniform(0.85, 1.12)
        c.stamp(ropes[rng.integers(len(ropes))], np.array([math.cos(a), math.sin(a)]) * -0.03, a, length, width=rng.uniform(1.0, 1.3), pitch=0.25 + 0.75 * inner, mirror=rng.random() < 0.5, gain=0.62 + 0.55 * inner, shadow=0.4, blur=0.02)
    c.volume(0.06, 0.6)
    return c.finish()


def dead_branch(seed, width=256, height=768, ppm=440):
    rng = np.random.default_rng(seed)
    c = Canvas(width, height, ppm, origin=(0.5, 0.01))
    gray = tone('#6b6258')

    def grow(p, a, length, r, depth):
        points = [p]
        steps = max(3, int(length / 0.08))
        kids = []
        for i in range(steps):
            a += rng.normal(0, 0.09)
            p = p + np.array([math.cos(a), math.sin(a)]) * length / steps
            points.append(p)
            if depth < 2 and i > 0 and rng.random() < 0.8:
                kids.append((p, a + rng.choice([-1, 1]) * rng.uniform(0.6, 1.1), length * rng.uniform(0.16, 0.34) * (1.2 - i / steps), r * 0.45))
        c.stem([tuple(q) for q in points], r, r * 0.35, gray * 0.9, gray * 1.1, shadow=0.1, seed=seed + depth)
        for kid in kids:
            grow(*kid, depth + 1)

    grow(np.array([0.0, 0.0]), math.pi / 2, height / ppm * 0.9, 0.011, 0)
    return c.finish()


def fir_spray(sprites, seed, size=512, ppm=440):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.01))
    H = size / ppm
    c.stem([(0, 0), (0.02, 0.16), (0.0, 0.34)], 0.01, 0.005, BARK * 0.6, BARK_YOUNG * 0.8, shadow=0)
    jobs = []
    for i in range(30):
        f = rng.uniform(-1, 1)
        jobs.append((rng.random() + 0.4 * (1 - abs(f)), f, rng.uniform(0.02, 0.4)))
    jobs.sort()
    for order, (_, f, y) in enumerate(jobs):
        length = (H * 0.8 - y) * (1 - 0.3 * abs(f)) * rng.uniform(0.55, 0.95)
        fir_lateral(c, sprites, rng, (f * 0.05, y), math.pi / 2 - f * 1.05, length, 0.62 + 0.5 * order / 30, f * 0.25)
    c.volume(0.05, 0.55)
    return c.finish()


CARDS = {
    'fir_bough_a': lambda s: fir_bough(s['fir'], 21, reach=0.6),
    'fir_bough_b': lambda s: fir_bough(s['fir'], 34, reach=0.56, density=0.95, gaps=0.05),
    'fir_bough_c': lambda s: fir_bough(s['fir'], 57, reach=0.62, density=0.85, gaps=0.14, cover=0.6),
    'fir_tip_a': lambda s: fir_bough(s['fir'], 71, width=512, height=512, reach=0.52, density=1.1),
    'fir_tip_b': lambda s: fir_bough(s['fir'], 88, width=512, height=512, reach=0.5, density=0.95, gaps=0.08),
    'fir_spray': lambda s: fir_spray(s['fir'], 12),
    'fir_leader': lambda s: fir_leader(s['fir'], 5),
    'fir_dead': lambda s: dead_branch(8),
    'araucaria_fan_a': lambda s: araucaria_fan(s['rope'], 3),
    'araucaria_fan_b': lambda s: araucaria_fan(s['rope'], 9, count=17, opening=1.12, reach=0.7),
    'araucaria_star': lambda s: araucaria_star(s['rope'], 4)
}
SOURCES = {'fir': fir_sprites, 'rope': araucaria_ropes}
