import numpy as np


def dot(a, b):
    return (a * b).sum(-1)


def size(v):
    return np.sqrt(np.maximum((v * v).sum(-1), 1e-18))


def egg(c, r):
    c, r = np.array(c, 'f8'), np.array(r if np.ndim(r) else (r, r, r), 'f8')

    def f(p):
        q = (p - c) / r
        a = size(q)
        return a * (a - 1) / np.maximum(size(q / r), 1e-9)
    return f


def pill(a, b, ra, rb=None):
    a, b = np.array(a, 'f8'), np.array(b, 'f8')
    rb = ra if rb is None else rb
    line = b - a
    square = max(float(line @ line), 1e-12)

    def f(p):
        t = np.clip(dot(p - a, line) / square, 0, 1)
        return size(p - a - t[:, None] * line) - (ra + (rb - ra) * t)
    return f


def chain(points, radii, k=0.0):
    parts = [pill(points[i], points[i + 1], radii[i], radii[i + 1]) for i in range(len(points) - 1)]
    return blend(k, *parts)


def slab(c, half, soft):
    c, half = np.array(c, 'f8'), np.array(half, 'f8') - soft

    def f(p):
        q = np.abs(p - c) - half
        return size(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - soft
    return f


def hoop(c, big, small, axis=1, stretch=(1, 1, 1)):
    c, stretch = np.array(c, 'f8'), np.array(stretch, 'f8')
    flat = [i for i in range(3) if i != axis]

    def f(p):
        q = (p - c) / stretch
        return np.hypot(np.hypot(q[:, flat[0]], q[:, flat[1]]) - big, q[:, axis]) - small
    return f


def plane(point, normal):
    point, normal = np.array(point, 'f8'), np.array(normal, 'f8')
    normal = normal / np.linalg.norm(normal)
    return lambda p: (p - point) @ normal


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def blend(k, *parts):
    def f(p):
        d = parts[0](p)
        for part in parts[1:]:
            d = smin(d, part(p), k)
        return d
    return f


def meet(k, a, b):
    return lambda p: -smin(-a(p), -b(p), k)


def carve(k, a, b):
    return lambda p: -smin(-a(p), b(p), k)


def grown(f, amount):
    return lambda p: f(p) - amount


def bumpy(f, amount, scale, seed=0.0):
    def g(p):
        q = p * scale + seed
        w = np.sin(q[:, 0] + 1.7 * np.sin(q[:, 1] * 0.8)) * np.sin(q[:, 1] * 1.1 + 0.6) * np.sin(q[:, 2] + 1.3 * np.sin(q[:, 0] * 0.7))
        return f(p) - amount * w
    return g


def mirror(f):
    def g(p):
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        return f(q)
    return g


def turned(f, center, angles):
    center = np.array(center, 'f8')
    x, y, z = np.radians(angles)
    rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    m = rz @ ry @ rx
    return lambda p: f((p - center) @ m + center)


def slope(f, p, h=0.0015):
    out = np.empty_like(p)
    for i in range(3):
        step = np.zeros(3)
        step[i] = h
        out[:, i] = f(p + step) - f(p - step)
    return out / (2 * h)


def ramp(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)
