import math
import numpy as np


def read_uv(o, layer='atlas'):
    uv = o.data.uv_layers[layer]
    co = np.empty(len(uv.data) * 2, 'f4')
    uv.data.foreach_get('uv', co)
    return co.reshape(-1, 2).astype('f8')


def write_uv(o, co, layer='atlas'):
    o.data.uv_layers[layer].data.foreach_set('uv', co.astype('f4').ravel())


def islands(o, co):
    me = o.data
    n = len(me.loops)
    vi = np.empty(n, 'i4')
    me.loops.foreach_get('vertex_index', vi)
    starts = np.empty(len(me.polygons), 'i4')
    totals = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('loop_start', starts)
    me.polygons.foreach_get('loop_total', totals)
    span = max(float(np.ptp(co, axis=0).max()), 1e-9)
    q = np.round((co - co.min(0)) / span * 2e5).astype('i8')
    key = vi.astype('i8') * 1000003 + q[:, 0] * 200003 + q[:, 1]
    _, uvv = np.unique(key, return_inverse=True)
    uvv = uvv.ravel()
    label = np.arange(uvv.max() + 1)
    while True:
        low = np.minimum.reduceat(label[uvv], starts)
        new = label.copy()
        np.minimum.at(new, uvv, np.repeat(low, totals))
        new = new[new]
        if (new == label).all():
            break
        label = new
    face = label[uvv[starts]]
    loop = np.repeat(face, totals)
    me.calc_loop_triangles()
    lt = np.empty(len(me.loop_triangles) * 3, 'i4')
    me.loop_triangles.foreach_get('loops', lt)
    lt = lt.reshape(-1, 3)
    tri = loop[lt[:, 0]]
    return [(np.nonzero(loop == k)[0], lt[tri == k]) for k in np.unique(face)]


def align(p):
    best = None
    for deg in range(0, 90, 5):
        a = math.radians(deg)
        q = p @ np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        w, h = np.ptp(q, axis=0)
        cost = w * h * (1.0 if deg == 0 else 1.02)
        if best is None or cost < best[0]:
            best = (cost, a)
    a = best[1]
    q = p @ np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    return q - q.min(0)


def raster(tris, scale, pad):
    t = tris * scale + pad
    hi = t.max((0, 1))
    w, h = int(math.ceil(hi[0] + pad)) + 1, int(math.ceil(hi[1] + pad)) + 1
    mask = np.zeros((h, w), bool)
    lo = np.floor(t.min(1) - pad).astype(int).clip(0)
    up = np.ceil(t.max(1) + pad).astype(int)
    e = np.roll(t, -1, 1) - t
    area = e[:, 0, 0] * e[:, 1, 1] - e[:, 0, 1] * e[:, 1, 0]
    sign = np.where(area >= 0, 1.0, -1.0)
    nx, ny = -e[:, :, 1] * sign[:, None], e[:, :, 0] * sign[:, None]
    ln = np.maximum(np.hypot(nx, ny), 1e-9)
    nx, ny = nx / ln, ny / ln
    d = -(nx * t[:, :, 0] + ny * t[:, :, 1])
    slack = 0.5 * (np.abs(nx) + np.abs(ny)) + pad
    for i in range(len(t)):
        x0, y0, x1, y1 = lo[i, 0], lo[i, 1], up[i, 0], up[i, 1]
        if x1 - x0 <= 2 and y1 - y0 <= 2:
            mask[y0:y1, x0:x1] = True
            continue
        x = np.arange(x0, x1) + 0.5
        y = (np.arange(y0, y1) + 0.5)[:, None]
        ok = nx[i, 0] * x + ny[i, 0] * y + d[i, 0] + slack[i, 0] >= 0
        ok &= nx[i, 1] * x + ny[i, 1] * y + d[i, 1] + slack[i, 1] >= 0
        ok &= nx[i, 2] * x + ny[i, 2] * y + d[i, 2] + slack[i, 2] >= 0
        mask[y0:y1, x0:x1] |= ok
    rows, cols = np.nonzero(mask.any(1))[0], np.nonzero(mask.any(0))[0]
    return mask[:rows[-1] + 1, :cols[-1] + 1]


def fatten(ext, scale, least):
    return np.maximum(1.0, least / np.maximum(ext * scale, 1e-9))


def attempt(shapes, scale, size, pad, order, least):
    occ = np.zeros((size, size), 'f4')
    place = {}
    for k in order:
        s = shapes[k]
        m = raster(s * fatten(s.max((0, 1)), scale, least), scale, pad)
        best = None
        solid = m.sum() > m.size * 0.92 or m.size < 40
        spectrum = None if solid else np.fft.rfft2(occ)
        table = np.pad(occ, ((1, 0), (1, 0))).cumsum(0).cumsum(1) if solid else None
        for turn in range(2 if solid else 4):
            r = np.rot90(m, turn)
            h, w = r.shape
            if h > size or w > size:
                continue
            if solid:
                hit = table[h:, w:] - table[:-h, w:] - table[h:, :-w] + table[:-h, :-w]
            else:
                hit = np.fft.irfft2(spectrum * np.conj(np.fft.rfft2(r.astype('f4'), (size, size))), (size, size))[:size - h + 1, :size - w + 1]
            free = np.nonzero((hit < 0.5).ravel())[0]
            if not len(free):
                continue
            y, x = np.divmod(free, size - w + 1)
            cost = np.maximum(y + h, 0) * 1.0 + (x + w) * 0.12
            j = int(cost.argmin())
            if best is None or cost[j] < best[0]:
                best = (float(cost[j]), turn, int(x[j]), int(y[j]), r)
        if best is None:
            return None
        _, turn, x, y, r = best
        occ[y:y + r.shape[0], x:x + r.shape[1]] += r
        place[k] = (turn, x, y, r.shape, m.shape)
    return place


def areas(o, tris):
    me = o.data
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    vi = np.empty(len(me.loops), 'i4')
    me.loops.foreach_get('vertex_index', vi)
    t = co[vi[tris]]
    return np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2


def pack(objs, size=256, pad=0.55, pixels=1024, weights=None):
    pieces, shapes = [], []
    least = 3.2 * size / pixels
    for o in objs:
        co = read_uv(o)
        w = (weights or {}).get(o.name, 1.0)
        for loops, tris in islands(o, co):
            if not len(tris):
                continue
            local = align(co[loops])
            index = np.full(len(co), -1)
            index[loops] = np.arange(len(loops))
            t = local[index[tris]]
            flat = np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])).sum() / 2
            real = float(areas(o, tris).sum())
            k = w * math.sqrt(real / max(flat, 1e-14)) if flat > 1e-12 else w
            pieces.append((o, loops, local * k))
            shapes.append(t * k)
    area = sum(np.abs((s[:, 1, 0] - s[:, 0, 0]) * (s[:, 2, 1] - s[:, 0, 1]) - (s[:, 1, 1] - s[:, 0, 1]) * (s[:, 2, 0] - s[:, 0, 0])).sum() / 2 for s in shapes)
    longest = max(float(s.max()) for s in shapes)
    order = sorted(range(len(shapes)), key=lambda k: -float(shapes[k].max((0, 1)).prod()) - float(shapes[k].max()) ** 2 * 0.15)
    scale = min(math.sqrt(size * size * 0.84 / max(area, 1e-12)), (size - 3) / longest)
    found, last = None, None
    for _ in range(40):
        found = attempt(shapes, scale, size, pad, order, least)
        if found:
            break
        last = scale
        scale *= 0.95
    if found and last:
        middle = (scale + last) / 2
        better = attempt(shapes, middle, size, pad, order, least)
        if better:
            found, scale = better, middle
    data = {o.name: read_uv(o) for o in objs}
    for k, (o, loops, local) in enumerate(pieces):
        turn, x, y, (h, w), (mh, mw) = found[k]
        p = local * fatten(shapes[k].max((0, 1)), scale, least) * scale + pad
        for _ in range(turn):
            p = np.stack([p[:, 1], mw - p[:, 0]], 1)
            mh, mw = mw, mh
        data[o.name][loops] = (p + np.array([x, y])) / size
    for o in objs:
        write_uv(o, data[o.name])
    return len(shapes), area * scale * scale / size / size, scale * pixels / size
