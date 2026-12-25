import numpy as np


def noise(shape, scale, seed):
    rng = np.random.default_rng(seed)
    h, w = shape
    gh, gw = max(2, int(h / scale) + 2), max(2, int(w / scale) + 2)
    grid = rng.random((gh, gw))
    y, x = np.mgrid[0:h, 0:w] / scale
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = y - y0, x - x0
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    return (grid[y0, x0] * (1 - fx) + grid[y0, x0 + 1] * fx) * (1 - fy) + (grid[y0 + 1, x0] * (1 - fx) + grid[y0 + 1, x0 + 1] * fx) * fy


def relief(height, strength):
    gx = np.gradient(height, axis=1) * strength
    gy = np.gradient(height, axis=0) * strength
    n = np.stack([-gx, gy, np.ones_like(height)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


PATCH = {'knit': (0, 288), 'fur': (296, 440), 'felt': (448, 560), 'straw': (568, 760), 'nylon': (768, 920), 'glass': (928, 968), 'black': (976, 1016)}


def paint(color, rough, normal, row):
    y, x = np.mgrid[0:row, 0:1024].astype('f4')
    base = np.zeros((row, 1024, 3), 'f4') + 0.5
    height = np.zeros((row, 1024), 'f4')
    r = np.full((row, 1024), 0.9, 'f4')

    def zone(name):
        a, b = PATCH[name]
        return slice(0, row), slice(max(0, a - 4), min(1024, b + 4))

    s = zone('knit')
    px, py = x[s] / 9.0, y[s] / 6.0
    lean = np.abs((px % 1) - 0.5) * 2
    stitch = np.sin(np.pi * (px % 1)) ** 0.6 * (0.55 + 0.45 * np.sin((py + lean * 0.9) * 2 * np.pi) ** 2)
    fuzz = noise(stitch.shape, 2.2, 3)
    height[s] = stitch * 2.2 + fuzz * 0.5
    base[s] = (0.5 + 0.42 * stitch + 0.1 * (fuzz - 0.5))[..., None]
    r[s] = 0.95

    s = zone('fur')
    f = noise(height[s].shape, 3.2, 5) * 0.6 + noise(height[s].shape, 1.6, 6) * 0.4
    height[s] = f * 3
    base[s] = (0.8 + 0.2 * f)[..., None] * np.array([1.0, 0.99, 0.97])
    r[s] = 1

    s = zone('felt')
    f = noise(height[s].shape, 1.8, 7) * 0.5 + noise(height[s].shape, 9, 8) * 0.5
    height[s] = f * 0.8
    base[s] = np.array([0.62, 0.045, 0.05]) * (0.85 + 0.3 * f)[..., None]
    r[s] = 0.92

    s = zone('straw')
    px, py = x[s] / 7.0, y[s] / 7.0
    over = ((px.astype(int) + py.astype(int)) % 2).astype('f4')
    a = np.where(over > 0, np.sin(np.pi * (py % 1)), np.sin(np.pi * (px % 1)))
    grain = noise(a.shape, 1.5, 9) * 0.3 + noise(a.shape, 14, 10) * 0.5
    height[s] = a * 1.8
    base[s] = np.array([0.86, 0.72, 0.47]) * (0.62 + 0.34 * a + 0.18 * (grain - 0.4))[..., None]
    r[s] = 0.75

    s = zone('nylon')
    weave = 0.5 + 0.5 * np.sin(x[s] * 1.9) * np.sin(y[s] * 1.9)
    fold = noise(weave.shape, 22, 11)
    height[s] = weave * 0.35 + fold * 1.5
    base[s] = (0.62 + 0.12 * weave + 0.2 * (fold - 0.5))[..., None]
    r[s] = 0.72

    s = zone('glass')
    base[s] = np.array([0.018, 0.02, 0.024])
    r[s] = 0.16

    s = zone('black')
    base[s] = np.array([0.03, 0.03, 0.033])
    r[s] = 0.42

    color[:row] = np.clip(base, 0, 1)
    rough[:row] = r
    normal[:row] = relief(height, 0.8)
