import numpy as np

ROCK = 'stone_wall'
STONES = (
    (2.2852, -2.4258), (0.7852, -2.2383), (0.9492, -0.0352), (2.4492, -1.0898), (1.0898, -0.4336), (2.4023, -0.9727), (0.2695, -1.418), (2.543, -2.8477),
    (1.6289, -1.1367), (2.7773, -0.7852), (1.6758, -1.8164), (2.1914, -2.0273), (1.4883, -2.4727), (2.9883, -0.8086), (1.2773, -2.8242), (0.1523, -2.2617),
    (1.0195, -2.5898), (2.2617, -2.168), (0.8086, -2.8945), (0.5039, -1.582), (1.8164, -1.043), (0.9492, -2.3086), (1.0195, -1.7227), (2.3789, -0.2695)
)
LINEN = (0.0981, -0.1129)
EVEN = {'canvas': LINEN, 'cloth_red': LINEN, 'cloth_green': LINEN, 'cloth_white': LINEN, 'cloth_black': LINEN, 'plaster_warm': (0.8828, -1.0391), 'plaster_white': (0.3828, -1.7266)}
SOFT = {'hedge': 180.0, 'snow_fresh': 82.0, 'snow_packed': 82.0, ROCK: 84.0}
EDGE = 54.0


def pieces(loops, sizes, count):
    label = np.arange(count)
    start = np.cumsum(sizes) - sizes
    for _ in range(600):
        low = np.minimum.reduceat(label[loops], start)
        fresh = label.copy()
        np.minimum.at(fresh, loops, np.repeat(low, sizes))
        fresh = fresh[fresh]
        if np.array_equal(fresh, label):
            break
        label = fresh
    return label


def toned(names, tags, loops, sizes, uv, count, seed=0):
    corner = np.repeat(tags, sizes)
    for index, name in enumerate(names):
        mine = corner == index
        if name in EVEN:
            uv[mine] = EVEN[name]
        elif name == ROCK and mine.any():
            stone = pieces(loops, sizes, count)[loops[mine]].astype('u8')
            uv[mine] = np.array(STONES, 'f4')[((stone * 2654435761 + 7919 * (seed + 1)) >> 11) % len(STONES)]
    return uv


def cuts(names):
    return np.array([np.cos(np.radians(SOFT.get(n, EDGE))) if SOFT.get(n, EDGE) < 180 else -1.1 for n in names])


def columns(rng, rows, size, widths, closed):
    a, b = rng.choice(rows)
    lo, hi = (1 - b) * size, (1 - a) * size
    span = hi - lo
    v, way = (lo, 1) if rng.random() < 0.5 else (hi, -1)
    out = [v]
    for w in widths:
        w = float(w)
        if w >= span * 0.97:
            v = hi if v - lo < span / 2 else lo
        else:
            if way > 0 and v + w > hi + 0.012:
                way = -1
            elif way < 0 and v - w < lo - 0.012:
                way = 1
            v = min(hi, max(lo, v + way * w))
        out.append(v)
    if closed and abs(out[-1] - out[0]) < 0.6 * float(widths[-1]) + 0.03:
        out[-1] = out[0]
    return out, span
