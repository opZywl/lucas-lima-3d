import math
import numpy as np
from vegetation_sprites import Canvas, Sheet, Sprite, splat, tone

TWIG = tone('#5b4a38')
GREEN_TWIG = tone('#6c7040')


def leaf_set(files, entries, **kw):
    sheet = Sheet(*files)
    return [sheet.sprite(box, base, tip, **{**kw, **extra}) for box, base, tip, extra in entries]


def island_leaves():
    files = ('island_tree_01_leaves_diff.jpg', 'island_tree_01_leaves_alpha.png', 'island_tree_01_leaves_nor_gl.jpg')
    return leaf_set(files, [
        ((0.016, 0.02, 0.146, 0.405), (0.0945, 0.398), (0.09, 0.024), {}),
        ((0.164, 0.02, 0.338, 0.393), (0.276, 0.39), (0.272, 0.024), {}),
        ((0.517, 0.049, 0.65, 0.363), (0.596, 0.36), (0.597, 0.055), {}),
        ((0.216, 0.576, 0.355, 1.0), (0.32, 0.985), (0.28, 0.58), {}),
        ((0.017, 0.629, 0.183, 1.0), (0.09, 0.985), (0.082, 0.632), {})
    ], clean=9, grade=(0.8, 1.0, 1.0), saturation=0.9)


def jacaranda_leaves():
    files = ('jacaranda_tree_leaves_diff.jpg', 'jacaranda_tree_leaves_alpha.png', 'jacaranda_tree_leaves_nor_gl.jpg')
    return leaf_set(files, [
        ((0.16, 0.021, 0.99, 0.473), (0.166, 0.224), (0.985, 0.2), {}),
        ((0.0, 0.323, 0.43, 0.697), (0.003, 0.497), (0.425, 0.53), {'polygon': [(0, 0.45), (0.1, 0.36), (0.25, 0.32), (0.31, 0.4), (0.43, 0.42), (0.43, 0.61), (0.36, 0.62), (0.25, 0.7), (0.0, 0.7)]}),
        ((0.244, 0.588, 1.0, 0.996), (0.998, 0.802), (0.25, 0.86), {})
    ], grade=(0.86, 1.0, 0.95), saturation=0.95)


def glossy_leaves():
    files = ('periwinkle_plant_diffuse.jpg', 'periwinkle_plant_opacity.png', 'periwinkle_plant_nor_gl.jpg')
    return leaf_set(files, [
        ((0.604, 0.797, 0.876, 0.971), (0.607, 0.965), (0.872, 0.81), {}),
        ((0.316, 0.799, 0.61, 0.97), (0.32, 0.965), (0.604, 0.812), {}),
        ((0.549, 0.659, 0.746, 0.759), (0.552, 0.712), (0.742, 0.705), {}),
        ((0.585, 0.066, 0.751, 0.144), (0.588, 0.09), (0.748, 0.115), {}),
        ((0.204, 0.118, 0.369, 0.2), (0.207, 0.148), (0.366, 0.165), {})
    ], grade=(0.95, 0.95, 1.0), saturation=0.88)


def pale_leaves():
    files = ('searsia_lucida_diffuse.jpg', 'searsia_lucida_alpha.png', 'searsia_lucida_nor_gl.jpg')
    return leaf_set(files, [
        ((0.054, 0.076, 0.189, 0.212), (0.183, 0.205), (0.058, 0.082), {}),
        ((0.031, 0.207, 0.173, 0.389), (0.165, 0.38), (0.036, 0.215), {}),
        ((0.363, 0.229, 0.499, 0.378), (0.37, 0.37), (0.49, 0.236), {}),
        ((0.181, 0.232, 0.323, 0.396), (0.31, 0.39), (0.187, 0.238), {})
    ], grade=(0.82, 0.95, 0.85))


def willow_leaves():
    files = ('shrub_02_diffuse.jpg', 'shrub_02_alpha.png', 'shrub_02_nor_gl.jpg')
    return leaf_set(files, [
        ((0.52, 0.316, 0.625, 0.86), (0.57, 0.85), (0.565, 0.32), {}),
        ((0.822, 0.361, 0.942, 0.818), (0.93, 0.812), (0.826, 0.365), {}),
        ((0.669, 0.409, 0.794, 0.823), (0.785, 0.818), (0.673, 0.412), {}),
        ((0.165, 0.29, 0.31, 0.86), (0.264, 0.845), (0.238, 0.295), {'polygon': [(0.24, 0.29), (0.31, 0.5), (0.305, 0.7), (0.275, 0.86), (0.255, 0.86), (0.165, 0.55)]})
    ], clean=7, grade=(0.82, 1.02, 0.86), saturation=1.15)


def serrated_leaves():
    files = ('shrub_01_diffuse.jpg', 'shrub_01_alpha.png', 'shrub_01_nor_gl.jpg')
    return leaf_set(files, [
        ((0.438, 0.0, 0.686, 0.4), (0.594, 0.385), (0.57, 0.02), {}),
        ((0.2, 0.409, 0.474, 0.8), (0.367, 0.79), (0.33, 0.415), {}),
        ((0.742, 0.128, 0.884, 0.35), (0.823, 0.345), (0.787, 0.132), {}),
        ((0.71, 0.39, 0.93, 0.77), (0.815, 0.762), (0.86, 0.395), {'polygon': [(0.85, 0.385), (0.93, 0.56), (0.85, 0.7), (0.83, 0.77), (0.8, 0.77), (0.71, 0.62), (0.75, 0.5)]})
    ], clean=9, grade=(0.82, 0.95, 0.95), saturation=0.88)


def sprig(c, leaves, rng, start, angle, length, leaf, spacing, gain, wood, curl=0.6, radius=0.0032, spread=0.95, upright=0.35, flat=0.75, tint_range=0.12, terminal=True):
    pos = np.array(start, float)
    a = angle
    pts = [pos.copy()]
    plan = []
    steps = max(2, int(length / spacing))
    side = 1 if rng.random() < 0.5 else -1
    for i in range(steps):
        a += rng.normal(0, 0.1) * curl
        pos = pos + np.array([math.cos(a), math.sin(a)]) * length / steps
        pts.append(pos.copy())
        t = (i + 1) / steps
        plan.append((pos.copy(), a + side * (spread * rng.uniform(0.7, 1.25)), leaf * rng.uniform(0.72, 1.12) * (1 - 0.25 * t), t))
        if rng.random() < 0.35:
            plan.append((pos.copy(), a - side * (spread * rng.uniform(0.6, 1.3)), leaf * rng.uniform(0.6, 1.0) * (1 - 0.25 * t), t))
        side = -side
    if terminal:
        plan.append((pos.copy(), a + rng.normal(0, 0.15), leaf * rng.uniform(0.75, 1.0), 1))
    c.stem([tuple(p) for p in pts], radius, radius * 0.45, wood, wood * 1.2, shadow=0.2)
    for p, la, size, t in plan:
        pitch = rng.uniform(-1, 1) * (1.15 - flat)
        roll = rng.uniform(-1, 1) * (1.35 - flat)
        g = gain * rng.uniform(1 - tint_range, 1 + tint_range) * (1 + 0.12 * t)
        warm = rng.normal(0, 0.05)
        c.stamp(leaves[rng.integers(len(leaves))], p, la, size, pitch=pitch, roll=roll, width=rng.uniform(0.85, 1.1), mirror=rng.random() < 0.5, gain=g, tint=(1 + warm + 0.08 * t, 1 + 0.03 * t, 1 - warm), shadow=0.42, blur=0.011)


def skeleton(c, rng, center, radii, wood, arms=7, base=0.009):
    spine = [np.array([0.0, 0.0])]
    a = math.pi / 2 + rng.normal(0, 0.1)
    for _ in range(6):
        a += rng.normal(0, 0.14)
        spine.append(spine[-1] + np.array([math.cos(a), math.sin(a)]) * (center[1] + radii[1] * 0.4) / 6)
    c.stem([tuple(p) for p in spine], base, base * 0.4, wood * 0.7, wood, shadow=0)
    for i in range(arms):
        node = spine[1 + i % 5]
        az = rng.uniform(0.1, math.pi - 0.1) if i % 3 else rng.uniform(-0.3, math.pi + 0.3)
        end = center + radii * np.array([math.cos(az), math.sin(az)]) * rng.uniform(0.4, 0.62)
        mid = node * 0.45 + end * 0.55 + rng.normal(0, 0.02, 2)
        c.stem([tuple(node), tuple(mid), tuple(end)], base * 0.5, base * 0.22, wood * 0.8, wood, shadow=0.1)
    return spine


def spots(rng, count, center, radii, spread=0.8):
    out = []
    for i in range(count):
        q = math.sqrt((i + 0.5) / count)
        az = i * math.pi * (3 - math.sqrt(5)) + rng.normal(0, 0.25)
        ring = 1 + 0.16 * math.sin(3 * az + center[0] * 9 + count) + 0.1 * math.sin(5 * az + count * 1.7)
        out.append((q, center + radii * np.array([math.cos(az), math.sin(az)]) * q * spread * ring, az))
    return out


def cluster(leaves, seed, size=512, ppm=520, leaf=0.1, spacing=0.036, sprigs=74, reach=0.18, wood=TWIG, flat=0.72, dark=0.36, curl=0.7, gaps=0.06, box=(0.455, 0.43)):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.03))
    H = size / ppm
    center, radii = np.array([0.0, 0.52 * H]), np.array([box[0] * H, box[1] * H])
    skeleton(c, rng, center, radii, wood)
    jobs = []
    for q, p, az in spots(rng, sprigs, center, radii):
        if q > 0.6 and rng.random() < gaps * 2:
            continue
        away = p - np.array([0, 0.2 * H])
        out = math.atan2(away[1], away[0]) + rng.normal(0, 0.45)
        jobs.append((rng.random() + 0.45 * (1 - q), p, out, reach * rng.uniform(0.7, 1.15)))
    jobs.sort(key=lambda j: j[0])
    for order, (_, p, out, length) in enumerate(jobs):
        gain = dark + (1.1 - dark) * (order / max(1, len(jobs) - 1)) ** 0.8
        start = p - np.array([math.cos(out), math.sin(out)]) * length * 0.5
        sprig(c, leaves, rng, start, out, length, leaf, spacing, gain, wood, curl=curl, flat=flat)
    c.volume(0.08, 0.55)
    return c.finish()


def feather_cluster(leaves, seed, size=512, ppm=470, count=40, length=0.4, dark=0.36):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.03))
    H = size / ppm
    center, radii = np.array([0.0, 0.51 * H]), np.array([0.45 * H, 0.42 * H])
    skeleton(c, rng, center, radii, TWIG)
    jobs = []
    for q, p, az in spots(rng, count, center, radii, 0.7):
        away = p - np.array([0, 0.24 * H])
        jobs.append((rng.random() + 0.4 * (1 - q), p, math.atan2(away[1], away[0]) + rng.normal(0, 0.4)))
    jobs.sort(key=lambda j: j[0])
    for order, (_, p, out) in enumerate(jobs):
        gain = dark + (1.12 - dark) * (order / max(1, len(jobs) - 1)) ** 0.8
        warm = rng.normal(0, 0.05)
        size_leaf = length * rng.uniform(0.75, 1.1)
        start = p - np.array([math.cos(out), math.sin(out)]) * size_leaf * 0.45
        c.stamp(leaves[rng.choice([0, 0, 2, 2, 1])], start, out, size_leaf, pitch=rng.uniform(-0.6, 0.6), roll=rng.uniform(-0.7, 0.7), mirror=rng.random() < 0.5, gain=gain, tint=(1 + warm, 1, 1 - warm), shadow=0.36, blur=0.016)
    c.volume(0.08, 0.55)
    return c.finish()


def blossom(seed, view, size=320, ppm=4000):
    rng = np.random.default_rng(seed)
    many = 900000
    lobe = rng.integers(0, 5, many)
    u = rng.random(many)
    w = rng.uniform(-1, 1, many)
    white, throat, blush = tone('#f6f3f2'), tone('#d8cc8c'), tone('#ead9df')
    tube = u < 0.3
    tt = u / 0.3
    v = np.clip((u - 0.3) / 0.7, 0, 1)
    big = rng.uniform(0.86, 1.12, 5)[lobe]
    phase, amp = rng.uniform(0, 6.28, 5)[lobe], rng.uniform(0.6, 1.5, 5)[lobe]
    lean = rng.uniform(-0.12, 0.12, 5)[lobe]
    fold = np.sin(w * 5.2 + phase) * v ** 1.6 * amp
    fine = np.sin(w * 12 + phase * 3 + v * 5) * v ** 3
    reach_ = (0.25 + 0.75 * v) * (1 - 0.3 * np.abs(w) ** 2.2 * v) * big
    half = math.pi / 5 * (1.05 - 0.12 * v)
    ang = lobe * 2 * math.pi / 5 + w * half + lean * v
    r_lobe = 0.0048 + 0.028 * reach_ * (0.3 + 0.7 * v)
    z_lobe = 0.007 * np.sin(v * 2.1) - 0.016 * v ** 2.4 + 0.0042 * fold + 0.0013 * fine
    r = np.where(tube, 0.0048 * np.minimum(1, tt * 2.2), r_lobe)
    z = np.where(tube, -0.0025 + 0.002 * tt, z_lobe)
    p = np.stack([r * np.cos(ang), r * np.sin(ang), z], 1)
    slope = -amp * 0.5 * v ** 1.4 * np.cos(w * 5.2 + phase) - 0.25 * v ** 3 * np.cos(w * 12 + phase * 3 + v * 5)
    dish = 0.75 * v - 0.35
    n = np.where(tube[:, None], np.stack([np.cos(ang) * -0.3, np.sin(ang) * -0.3, np.ones(many)], 1), np.stack([-np.sin(ang) * slope + np.cos(ang) * dish, np.cos(ang) * slope + np.sin(ang) * dish, np.ones(many)], 1))
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    warm = np.clip(1 - v * 4.5, 0, 1)[:, None] * 0.42
    c = white * (0.86 + 0.14 * v)[:, None] + (blush - white) * (0.45 * np.clip(0.5 - 0.5 * fold / np.maximum(amp, 0.1), 0, 1) * v)[:, None]
    c = np.where(tube[:, None], throat * (0.92 + 0.1 * tt[:, None]), c * (1 - warm) + throat * warm)
    c = c * (0.93 + 0.07 * np.cos(w * math.pi * 0.5))[:, None]
    pitch, roll = view
    cp, sp, cr, sr = math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    p, n = p @ R.T, n @ R.T
    rgb, a, nn = splat(p.astype(np.float32), n.astype(np.float32), c.astype(np.float32), size, ppm)
    return Sprite(rgb, a, nn, (size / 2, size / 2 + 0.03 * ppm), (size / 2, size / 2 - 0.03 * ppm))


def blossoms():
    front = [blossom(s, (r, s * 0.7)) for s, r in ((1, 0.2), (2, -0.35), (3, 0.5))]
    tilted = [blossom(s, (r, s * 0.5)) for s, r in ((4, -0.85), (5, -1.0), (6, -0.7), (9, -1.1))]
    side = [blossom(s, (-1.4, s * 0.6)) for s in (7, 8)]
    return front, tilted, side


def blossom_ball(c, flowers, rng, center, radius, count, gain):
    front, tilted, side = flowers
    squash = rng.uniform(0.75, 1.1)
    turn = rng.random() * 6.283
    jobs = sorted(((math.sqrt((i + 0.4) / count) * rng.uniform(0.8, 1.2), i * math.pi * (3 - math.sqrt(5)) + turn + rng.normal(0, 0.4)) for i in range(count)), reverse=True)
    for q, az in jobs:
        kind = side if q > 0.93 else tilted if q > 0.3 else front
        d = np.array([math.cos(az), math.sin(az)])
        length = 0.058 * rng.uniform(0.78, 1.22)
        shade = gain * (0.9 + 0.2 * d[1] * min(q, 1)) * (1.03 - 0.12 * q * q) * rng.uniform(0.9, 1.05)
        cool = rng.uniform(-0.015, 0.03)
        p = center + d * np.array([1, squash]) * radius * q
        c.stamp(kind[rng.integers(len(kind))], p - d * length * 0.45, az + rng.normal(0, 0.3), length, mirror=rng.random() < 0.5, gain=shade, tint=(1 - cool, 1 - cool * 0.6, 1 + cool), shadow=0.17, blur=0.008, roll=rng.uniform(-0.75, 0.75), pitch=rng.uniform(-0.5, 0.5))


def ipe_cluster(flowers, seed, size=512, ppm=560, clumps=15, gap=0.142):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.03))
    wood = tone('#3a2f28')
    H = W = size / ppm
    center, radii = np.array([0.0, 0.54 * H]), np.array([0.4 * H, 0.35 * H])
    spine = skeleton(c, rng, center, radii * 0.8, wood, arms=5, base=0.0095)
    chosen = []
    for _ in range(6000):
        if len(chosen) >= clumps:
            break
        az, q = rng.random() * 6.283, math.sqrt(rng.random())
        p = center + radii * np.array([math.cos(az), math.sin(az)]) * q
        if all(np.linalg.norm(p - o) > gap * rng.uniform(0.8, 1.15) for o in chosen):
            chosen.append(p)
    order = rng.permutation(len(chosen))
    for p in chosen:
        node = min(spine[1:], key=lambda q: np.linalg.norm(p - q) + 2 * max(0, q[1] + 0.05 - p[1]))
        mid = node * 0.5 + p * 0.5 + np.array([(p - node)[0] * 0.12, -0.02])
        c.stem([tuple(node), tuple(mid), tuple(p)], 0.0052, 0.0026, wood * 0.8, wood, shadow=0.1)
    inside = lambda p, r: np.clip(p, [-W / 2 + r, 0.02 + r], [W / 2 - r, H * 0.965 - r])
    for k, i in enumerate(order):
        depth = k / max(1, len(order) - 1)
        reach = rng.uniform(0.03, 0.075)
        parts = [chosen[i] + rng.normal(0, 1, 2) * reach * np.array([1, 0.8]) for _ in range(int(rng.integers(2, 6)))]
        parts.sort(key=lambda p: p[1])
        low, high = parts[0][1], parts[-1][1] + 1e-3
        for p in parts:
            rise = (p[1] - low) / (high - low)
            size_ball = rng.uniform(0.026, 0.07)
            blossom_ball(c, flowers, rng, inside(p, size_ball + 0.034), size_ball, int(rng.integers(6, 17)), (0.68 + 0.28 * depth) * (0.82 + 0.26 * rise))
        for _ in range(int(rng.integers(1, 5))):
            out = rng.random() * 6.283
            d = np.array([math.cos(out), math.sin(out)])
            c.stamp(flowers[1][rng.integers(len(flowers[1]))], inside(chosen[i] + d * rng.uniform(0.07, 0.125), 0.06), out, rng.uniform(0.036, 0.055), gain=0.72 + 0.26 * depth, shadow=0.14, blur=0.007, roll=rng.uniform(-0.8, 0.8))
    c.volume(0.07, 0.6)
    return c.finish()


def birch_spray(seed, width=448, height=896, ppm=560, least=0.0, deepest=3):
    rng = np.random.default_rng(seed)
    c = Canvas(width, height, ppm, origin=(0.5, 0.008))
    H, W = height / ppm, width / ppm
    wood, fine = tone('#3f3836'), tone('#574c4b')

    def grow(p, a, length, r, depth, hang):
        steps = max(4, int(length / 0.04))
        pts = [p]
        kids = []
        side = 1 if rng.random() < 0.5 else -1
        for i in range(steps):
            t = i / steps
            a += rng.normal(0, 0.075) + hang * 0.03 * (1 if a > math.pi / 2 else -1) * t
            p = p + np.array([math.cos(a), math.sin(a)]) * length / steps
            if abs(p[0]) > W * 0.485 or p[1] > H * 0.985:
                break
            pts.append(p)
            if depth < 3 and t > 0.05 and rng.random() < (1.0 if depth == 0 else 0.85):
                kids.append((p, a + side * rng.uniform(0.3, 0.62), length * rng.uniform(0.28, 0.5) * (1.15 - t) * (0.95 if depth == 0 else 0.85), max(r * (1 - 0.6 * t) * 0.55, 0.0016), depth + 1, hang))
                side = -side
        if len(pts) > 2 and depth <= deepest:
            c.stem([tuple(q) for q in pts], max(r, least), max(r * 0.35, 0.0013, least * 0.8), (wood if depth < 1 else fine) * (0.8 + 0.12 * depth), fine, shadow=0.0, seed=seed + depth, noise=0.12)
        for kid in kids:
            if kid[2] > 0.045:
                grow(*kid)

    grow(np.array([0.0, 0.0]), math.pi / 2, H * 0.92, 0.0085, 0, 1.0)
    return c.finish()


def birch_levels(seed=401, count=7, ppm=560):
    return [birch_spray(seed, width=512, height=1024, least=0.27 * 2 ** level / ppm, deepest=3 if level < 2 else 2 if level < 3 else 1) for level in range(1, count)]


def flower_head(petals, core, seed, size=192, ppm=5200, radius=0.0165, count=9):
    rng = np.random.default_rng(seed)
    many = 260000
    k = rng.integers(0, count, many)
    u = np.sqrt(rng.random(many))
    w = rng.uniform(-1, 1, many)
    half = 0.24 * np.sin(np.clip(u * 0.92 + 0.08, 0, 1) * math.pi) ** 0.7
    az = k * 2 * math.pi / count + rng.uniform(-0.07, 0.07, count)[k]
    r = radius * (0.12 + 0.88 * u) * rng.uniform(0.9, 1.06, count)[k]
    lx, ly = r, w * half * radius
    p = np.stack([lx * np.cos(az) - ly * np.sin(az), lx * np.sin(az) + ly * np.cos(az), 0.003 * np.sin(u * 2.4) + 0.0012 * rng.random(count)[k] - 0.0025 * w * w], 1)
    n = np.stack([np.cos(az) * 0.25 - np.sin(az) * w * 0.35, np.sin(az) * 0.25 + np.cos(az) * w * 0.35, np.ones(many)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    c = petals * (0.72 + 0.28 * u + 0.05 * np.sin(w * 13))[:, None] * rng.uniform(0.9, 1.05, count)[k][:, None]
    m = 60000
    rr, aa = 0.0052 * np.sqrt(rng.random(m)), rng.random(m) * 6.283
    q = np.stack([rr * np.cos(aa), rr * np.sin(aa), 0.0045 + 0.002 * np.cos(rr / 0.0052 * 1.5)], 1)
    qn = np.stack([q[:, 0] / 0.0052 * 0.8, q[:, 1] / 0.0052 * 0.8, np.ones(m)], 1)
    qn /= np.linalg.norm(qn, axis=1, keepdims=True)
    qc = core * rng.uniform(0.55, 1.1, m)[:, None]
    rgb, a, nn = splat(np.concatenate([p, q]).astype(np.float32), np.concatenate([n, qn]).astype(np.float32), np.concatenate([c, qc]).astype(np.float32), size, ppm)
    return Sprite(rgb, a, nn, (size / 2, size / 2 + 0.0165 * ppm), (size / 2, size / 2 - 0.0165 * ppm))


def flowering_cluster(leaves, heads, seed, blooms=30, size=384, ppm=480, bloom=0.052, sprigs=52):
    rng = np.random.default_rng(seed)
    c = Canvas(size, size, ppm, origin=(0.5, 0.03))
    H = size / ppm
    center, radii = np.array([0.0, 0.5 * H]), np.array([0.43 * H, 0.4 * H])
    skeleton(c, rng, center, radii, GREEN_TWIG, base=0.007)
    jobs = sorted(((rng.random() + 0.4 * (1 - q), p) for q, p, _ in spots(rng, sprigs, center, radii)), key=lambda j: j[0])
    for order, (_, p) in enumerate(jobs):
        away = p - np.array([0, 0.18 * H])
        out = math.atan2(away[1], away[0]) + rng.normal(0, 0.45)
        sprig(c, leaves, rng, p - np.array([math.cos(out), math.sin(out)]) * 0.07, out, 0.15, 0.085, 0.036, 0.42 + 0.66 * order / len(jobs), GREEN_TWIG, flat=0.7)
    for q, p, _ in spots(rng, blooms, center, radii, 0.92):
        if rng.random() < 0.85:
            c.stamp(heads[rng.integers(len(heads))], p + rng.normal(0, 0.02, 2), rng.random() * 6.283, bloom * rng.uniform(0.75, 1.15), pitch=rng.uniform(-0.8, 0.8), gain=rng.uniform(0.82, 1.04), shadow=0.35, blur=0.008)
    c.volume(0.07, 0.5)
    return c.finish()


def daisies():
    return [flower_head(tone('#f4f1ec'), tone('#e0a92c'), s) for s in (1, 2, 3)]


CARDS = {
    'leafy_a1': lambda s: cluster(s['island'], 101),
    'leafy_a2': lambda s: cluster(s['island'], 142, sprigs=62, gaps=0.12),
    'leafy_a3': lambda s: cluster(s['island'], 173, sprigs=84, leaf=0.092),
    'leafy_b1': lambda s: feather_cluster(s['feather'], 201),
    'leafy_b2': lambda s: feather_cluster(s['feather'], 219, count=34, length=0.44),
    'leafy_b3': lambda s: feather_cluster(s['feather'], 233, count=48, length=0.36),
    'ipe_1': lambda s: ipe_cluster(s['blossom'], 301),
    'ipe_2': lambda s: ipe_cluster(s['blossom'], 317, clumps=13, gap=0.155),
    'ipe_3': lambda s: ipe_cluster(s['blossom'], 338, clumps=18, gap=0.13),
    'birch': lambda s: birch_spray(401, width=512, height=1024),
    'bush_a1': lambda s: cluster(s['glossy'], 501, size=384, ppm=480, leaf=0.075, spacing=0.03, sprigs=66, reach=0.15, wood=GREEN_TWIG),
    'bush_a2': lambda s: cluster(s['pale'] + s['glossy'][:2], 517, size=384, ppm=480, leaf=0.07, spacing=0.03, sprigs=66, reach=0.15, wood=GREEN_TWIG),
    'bush_b': lambda s: cluster(s['willow'], 541, size=512, ppm=540, leaf=0.12, spacing=0.034, sprigs=58, reach=0.18, wood=TWIG),
    'bush_flower1': lambda s: flowering_cluster(s['serrated'], s['daisy'], 561),
    'bush_flower2': lambda s: flowering_cluster(s['serrated'], s['daisy'], 577, blooms=16)
}
SOURCES = {'island': island_leaves, 'feather': jacaranda_leaves, 'glossy': glossy_leaves, 'pale': pale_leaves, 'willow': willow_leaves, 'serrated': serrated_leaves, 'blossom': blossoms, 'daisy': daisies}
