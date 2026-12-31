from caminhos_clay import *
from trilhos_line import LAYOUT, MERE, Line

LINE = Line()
WALL, PALE, MILD, DARK, MOSS = 'stone_blocks', 'concrete_light', 'stone_wall', 'concrete_dark', 'rock_moss'
HAT, GOLD, NIGHT, IRON = 'roof_shingles', 'metal_gold', 'metal_black', 'metal_brushed'
STONES, SLEEPER, LEAF = 'gravel', 'planks_dark', 'hedge'


def cloth(c, grid, m, out, uv=None, scale=1.0, dark=0.0):
    g = np.asarray(grid, float)
    rows, cols = g.shape[:2]
    if uv is None:
        du = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2).mean(0))]
        dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))]
        uv = np.stack(np.meshgrid(du, dv), 2) / scale
    uv = np.asarray(uv, float)
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols - 1), indexing='ij')
    i, j = i.ravel(), j.ravel()
    index = np.stack([i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j], 1)
    p = g.reshape(-1, 3)
    normal = np.cross(p[index[:, 2]] - p[index[:, 0]], p[index[:, 3]] - p[index[:, 1]])
    want = np.asarray(out, float)
    if want.ndim > 1:
        want = want.reshape(-1, 3)[index[:, 0]]
    if (normal * want).sum() < 0:
        index = index[:, ::-1]
    flat = uv.reshape(-1, 2)
    c.emit(p, index.tolist(), flat[index].tolist(), m, dark)


def loop_cloth(c, rings, m, scale=1.0, cap=None, foot=None):
    g = np.asarray(rings, float)
    g = np.concatenate([g, g[:, :1]], 1)
    middle = g[:, :-1].mean(1, keepdims=True)
    cloth(c, g, m, g - middle, scale=scale)
    for ring, on, way in ((g[-1, :-1], cap, 1), (g[0, :-1], foot, -1)):
        if not on:
            continue
        away = g[-1, :-1].mean(0) - g[0, :-1].mean(0)
        n = np.cross(ring[1] - ring[0], ring[2] - ring[1])
        c.fan(ring if n @ away * way > 0 else ring[::-1], on if isinstance(on, str) else m)


def turned(c, profile, m, sides=8, at=(0, 0, 0), start=0.0, cap=False, squash=1.0):
    a = np.linspace(0, TAU, sides, endpoint=False) + start
    rings = [np.stack([at[0] + np.cos(a) * r, np.full(sides, at[1] + y), at[2] + np.sin(a) * r * squash], 1) for r, y in profile]
    loop_cloth(c, rings, m, cap=cap)


def bent(c, path, radii, m, sides=8, cap=False, start=0.0, squash=1.0):
    path = np.asarray(path, float)
    n = len(path)
    rings = []
    ref = np.array([1.0, 0, 0])
    for i, p in enumerate(path):
        t = unit(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
        b = unit(np.cross(t, ref))
        q = np.cross(b, t)
        ref = q
        a = np.linspace(0, TAU, sides, endpoint=False) + start
        rings.append(p + (np.cos(a)[:, None] * q + np.sin(a)[:, None] * b) * radii[i] * np.array([1, 1, squash]))
    loop_cloth(c, rings, m, cap=cap)


def orb(c, r, m, at=(0, 0, 0), sides=8, rows=4, squash=(1, 1, 1)):
    v = np.linspace(-math.pi / 2, math.pi / 2, rows + 1)
    v[0], v[-1] = -1.5, 1.5
    a = np.linspace(0, TAU, sides, endpoint=False)
    rings = [np.stack([at[0] + np.cos(a) * math.cos(q) * r * squash[0], np.full(sides, at[1] + math.sin(q) * r * squash[1]), at[2] + np.sin(a) * math.cos(q) * r * squash[2]], 1) for q in v]
    loop_cloth(c, rings, m)


def pointed(half, rise, keen=0.5, n=5):
    a = np.linspace(0, math.pi / 2, n + 1)
    x = np.cos(a) * half
    y = rise * ((1 - keen) * np.sin(a) + keen * (1 - np.cos(a)))
    x[-1] = 0
    return np.concatenate([np.stack([-x, y], 1), np.stack([x[:-1][::-1], y[:-1][::-1]], 1)])


def grown(curve, thick):
    p = np.asarray(curve, float)
    d = np.gradient(p, axis=0)
    mid = len(p) // 2
    normal = np.stack([-d[:, 1], d[:, 0]], 1)
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    normal[mid] = (0, 1.25)
    normal[0], normal[-1] = (-1, 0), (1, 0)
    return p + normal * thick
