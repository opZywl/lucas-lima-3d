from serra_trail import *


def along(line, t):
    p = np.asarray(line, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return np.array([np.interp(t * d[-1], d, p[:, k]) for k in range(3)])


def rope_bridge(c, a, e, width=1.0, drop=1.0, plank=0.3, high=0.95, tall=0.0, cords=1.1, gaps=0.0, thick=0.06, m=(PALE, BRIGHT), rope=0.045, wild=0.05):
    a, e = np.asarray(a, float), np.asarray(e, float)
    plank, thick, rope, cords = max(plank, 0.5), max(thick * 1.9, 0.13), rope * 1.65, cords * 1.35
    line = np.array(sag(a, e, drop, 24))
    size = float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum())
    f = unit((e - a) * (1, 0, 1))
    r = np.array([-f[2], 0, f[0]])
    half = width / 2
    n = max(4, int(round(size / plank)))
    for i in range(n):
        if c.rng.random() < gaps:
            continue
        p, q = along(line, i / n), along(line, (i + 1) / n)
        d = unit(q - p)
        up = unit(np.cross(r, d))
        mid = (p + q) / 2 + up * c.rng.uniform(-0.015, 0.015)
        tilt = d * c.rng.uniform(-wild, wild) * 0.6
        w = half + c.rng.uniform(0.02, 0.16)
        c.beam(mid - r * w - tilt, mid + r * w + tilt, size / n * 0.9, thick, m[0] if c.rng.random() < 0.6 else m[1], 0.03, up=up, dark=c.rng.uniform(0, 0.12))
    for s in (-1, 1):
        under = [along(line, t) + r * s * half * 0.86 - (0, thick * 0.5 + rope, 0) for t in np.linspace(0, 1, 13)]
        c.tube(under, rope, ROPE, 6, skew=0.5, dark=0.1)
        rails = []
        for t in np.linspace(0, 1, 17):
            h = high + tall * (2 * t - 1) ** 2
            rails.append(along(line, t) + r * s * (half + 0.1 + 0.05 * h) + (0, h, 0))
        c.tube(rails, rope * 1.15, ROPE, 6, skew=0.5)
        k = max(2, int(round(size / cords)))
        for i in range(k + 1):
            t = i / k
            h = high + tall * (2 * t - 1) ** 2
            foot, head_ = along(line, t) + r * s * half * 0.9, along(line, t) + r * s * (half + 0.1 + 0.05 * h) + (0, h, 0)
            c.tube([foot - (0, 0.06, 0), head_], rope * 0.62, ROPE, 4)
    return line, r


def bridge_post(c, base, h, w=0.42, m=TIMBER, light=True):
    x, y, z = base
    carve(c, (x, y - 0.6, z), [(0, w * 1.35), (1.0, w * 1.3), (1.06, w), (h * 0.5, w * 0.92), (h * 0.52, w * 1.2), (h * 0.58, w * 1.2), (h * 0.6, w * 0.9), (h + 0.45, w * 0.8)], m)
    carve(c, (x, y + h - 0.15, z), head(w * 0.95, 0.0, 'knob'), m, caps=(False, True))
    for q in (0.0, 0.16):
        c.lashing((x, y + h - 0.55 - q, z), (0, 1, 0), w * 0.96, w * 0.96, 3, 0.034, up=(0, 0, 1))


def drive_way(b, line, r, half, safe=1.25, surface='wood', depth=0.35):
    p = np.array([along(line, t) for t in np.linspace(0, 1, 13)])
    b.prism(p - r * half, p + r * half, depth, surface)
    for s in (-1, 1):
        b.barrier(p + r * s * (half + 0.05), safe, 0.1, 'wood', True, 1.5)
