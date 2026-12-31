from arcano_parts import *


def braid(points, wide, phase, turns, step=0.8):
    p = flow(points, step)
    s = measure(p)
    t = s / s[-1]
    way = unit(np.gradient(p, axis=0))
    side = unit(np.cross(way, SOUTH))
    tall = np.cross(side, way)
    a = phase + TAU * turns * t
    size = np.interp(t, np.linspace(0, 1, len(wide)), wide)[:, None]
    return p + side * np.cos(a)[:, None] * size + tall * np.sin(a)[:, None] * size


def leaf(heap, base, way, up, long, wide, m='hedge', glow=None):
    way = unit(way)
    side = unit(np.cross(way, up))
    up = np.cross(side, way)
    base = np.asarray(base, float)
    rows = []
    for t, w, h in ((0.0, 0.12, 0.0), (0.3, 0.92, 0.1), (0.62, 1.0, 0.08), (0.86, 0.55, -0.04), (1.0, 0.03, -0.16)):
        c = base + way * long * t + up * h * long
        rows.append([c - side * wide * w / 2 + up * 0.05 * w * long, c, c + side * wide * w / 2 + up * 0.05 * w * long])
    p = np.array(rows).reshape(-1, 3)
    tris = []
    for r in range(4):
        for c in range(2):
            i = r * 3 + c
            tris += [(i, i + 1, i + 4), (i, i + 4, i + 3)]
    tris = np.array(tris)
    out = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
    if (out @ up).sum() < 0:
        tris = tris[:, ::-1]
    heap.put(Piece(np.vstack([p, p - up * 0.012]), np.vstack([tris, tris[:, ::-1] + len(p)])), m, angle=40, glow=glow)


def foliage(b):
    for name, tone in (('ramo', 'hedge'), ('ramo_claro', 'cloth_green')):
        h, dice = Heap(name), np.random.default_rng(len(name))
        for k in range(5):
            a = TAU * k / 5 + dice.uniform(-0.3, 0.3)
            d = np.array((math.cos(a), dice.uniform(0.25, 1.0), math.sin(a)))
            leaf(h, (0, -0.05, 0), d, UP, dice.uniform(0.7, 1.05), dice.uniform(0.55, 0.75), tone)
        b.model(name, h, reach=120, shadow=False)
    vine = Clay('cipo', 3)
    path = flow([(0, 0.2, 0), (0.12, -0.9, 0.05), (-0.1, -2.0, -0.06), (0.05, -3.2, 0.04)], 0.5)
    vine.tube(path, lambda t: 0.055 - 0.035 * t, 'bark', 4)
    h, dice = Heap('cipo_folhas'), np.random.default_rng(7)
    for k, p in enumerate(path[1:]):
        for q in range(2):
            a = k * 2.2 + q * math.pi
            leaf(h, p, (math.cos(a), -0.55, math.sin(a)), UP, 0.5 - 0.02 * k, 0.28, 'hedge')
    b.model('cipo', vine, h, reach=120, shadow=False)
    b.mover('cipo', ['cipo'], 'swing', axis='x', angle=0.08, period=4.3)


def march(soft, start, way, far=9.0, step=0.12):
    way = unit(way)
    t = np.arange(0, far, step)
    p = np.asarray(start, float) + way * t[:, None]
    d = soft(p[:, 0], p[:, 1], p[:, 2])
    hit = np.nonzero(d < 0)[0]
    return p[hit[0]] if len(hit) else None


def inland(piece):
    _, weld = np.unique(np.round(piece.points * 500).astype(int), axis=0, return_inverse=True)
    t = weld.ravel()[piece.tris]
    edge = np.sort(np.concatenate([t[:, (0, 1)], t[:, (1, 2)], t[:, (2, 0)]]), 1)
    some, count = np.unique(edge, axis=0, return_counts=True)
    free = np.zeros(weld.max() + 1, bool)
    free[some[count == 1].ravel()] = True
    return np.where(free[weld.ravel()], -0.15, 1.0)


def unburied(b, test=None):
    return lambda p: p[1] > float(b.ground(p[0], p[2])) + 0.05 and (test is None or test(p))


def perches(piece, count, seed, test=None, up=0.86, apart=1.4):
    dice = np.random.default_rng(seed)
    some = np.nonzero(piece.normals[:, 1] > up)[0]
    dice.shuffle(some)
    out = []
    for i in some:
        p = piece.points[i]
        if (test is None or test(p)) and all(np.linalg.norm(p - q) > apart for q in out):
            out.append(p)
            if len(out) == count:
                break
    return out


def fronts(p, tris):
    n = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
    size = np.linalg.norm(n, axis=1)
    return n / np.maximum(size, 1e-9)[:, None], size / 2


def part_by(piece, f, near=0.36):
    f = np.where(np.abs(f) < 1e-6, 1e-6, f)
    t = piece.tris
    edges = np.sort(np.concatenate([t[:, (0, 1)], t[:, (1, 2)], t[:, (2, 0)]]), 1)
    edges, count = np.unique(edges, axis=0, return_counts=True)
    fixed = np.zeros(len(f), bool)
    fixed[edges[count == 1].ravel()] = True
    cut = edges[f[edges[:, 0]] * f[edges[:, 1]] < 0]
    both = np.vstack([cut, cut[:, ::-1]])
    gap = f[both[:, 0]] / (f[both[:, 0]] - f[both[:, 1]])
    keep = (gap < near) & ~fixed[both[:, 0]]
    both, gap = both[keep], gap[keep]
    order = np.argsort(gap)
    own, first = np.unique(both[order, 0], return_index=True)
    pick = order[first]
    old = fronts(piece.points, t)[0]
    stay = np.zeros(len(f), bool)
    for _ in range(4):
        go = ~stay[own]
        points, normals = piece.points.copy(), piece.normals.copy()
        a, to, k = own[go], both[pick, 1][go], gap[pick][go][:, None]
        points[a] = points[a] * (1 - k) + piece.points[to] * k
        normals[a] = unit(normals[a] * (1 - k) + piece.normals[to] * k)
        bad = (fronts(points, t)[0] * old).sum(1) < 0.5
        if not bad.any():
            break
        stay[t[bad].ravel()] = True
    f = f.copy()
    f[a] = 1e-6
    out = divide(Piece(points, t, normals), f)
    return [q.take(fronts(q.points, q.tris)[1] > 1e-5) if len(q.tris) else q for q in out]


def sprout(heap, soft, target, seed, error=0.07, h=0.3, chill=None, moss='hedge', bark='bark', edge=0.6, glow=None):
    piece = soft.mesh(h, target, error)
    q = piece.points
    wave = np.sin(q[:, 0] * 1.7 + seed) * np.sin(q[:, 2] * 1.3 + seed * 2.1) + 0.6 * np.sin(q[:, 0] * 3.9 + q[:, 2] * 3.1 + seed)
    if soft.pits:
        dark, piece = part_by(piece, soft.pit(piece.points), 0.2)
        if len(dark.tris):
            heap.put(dark, 'matte_black')
        q = piece.points
        wave = np.sin(q[:, 0] * 1.7 + seed) * np.sin(q[:, 2] * 1.3 + seed * 2.1) + 0.6 * np.sin(q[:, 0] * 3.9 + q[:, 2] * 3.1 + seed)
    top, rest = part_by(piece, edge + 0.15 * wave - piece.normals[:, 1])
    for part, m, cold_m in ((top, moss, 'snow_fresh'), (rest, bark, 'ice')):
        if not len(part.tris):
            continue
        if m == moss:
            part.points = part.points + part.normals * (0.09 * inland(part))[:, None]
        cold, warm = part_by(part, chill(part.points)) if chill else (None, part)
        for some, tone in ((cold, cold_m), (warm, m)):
            if some is not None and len(some.tris):
                heap.put(some, tone, None if m == moss else soft.grain(some), glow=None if glow is None else glow(some.points))
    return piece, top
