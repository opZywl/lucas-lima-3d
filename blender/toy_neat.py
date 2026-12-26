import toy_cargo as C
import toy_gear as G
import toy_inside as I
import toy_wheel as W
from toy_sdf import _batched, _slopes
from toy_shape import *


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def lean(f, p):
    return unit(_slopes(f, np.asarray(p, F), e=0.0025).astype(float))


def weld(v, tris, n):
    key = np.round(np.concatenate([v * 20000, n * 200], 1)).astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return v[first].astype(F), back.reshape(-1)[tris].astype(np.int32), n[first].astype(F)


def weave(grid, normal, loop=(True, True)):
    nu, nv = grid.shape[:2]
    ids = np.arange(nu * nv).reshape(nu, nv)
    a = ids if loop[0] else ids[:-1]
    b = np.roll(ids, -1, 0) if loop[0] else ids[1:]
    quads = np.stack([a, b, np.roll(b, -1, 1), np.roll(a, -1, 1)], -1) if loop[1] else np.stack([a[:, :-1], b[:, :-1], b[:, 1:], a[:, 1:]], -1)
    quads = quads.reshape(-1, 4)
    v = grid.reshape(-1, 3)
    n = unit(normal.reshape(-1, 3))
    tris = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
    side = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    keep = (side * side).sum(1) > 1e-14
    tris, side = tris[keep], side[keep]
    if (side * (n[tris[:, 0]] + n[tris[:, 1]] + n[tris[:, 2]])).sum(1).mean() < 0:
        tris = tris[:, ::-1]
    return weld(v, tris, n)


def merge(*meshes):
    v, t, n = [], [], []
    base = 0
    for a, b, c in meshes:
        v.append(a)
        t.append(b + base)
        n.append(c)
        base += len(a)
    return np.concatenate(v), np.concatenate(t), np.concatenate(n)


def flip(mesh):
    v, t, n = mesh
    k = np.array([-1, 1, 1], F)
    return v * k, t[:, ::-1], n * k


def twin(mesh):
    return merge(mesh, flip(mesh))


def hoop(count, wide, tall=None, turn=0.0):
    tall = wide if tall is None else tall
    a = turn + np.arange(count) * TAU / count
    grow = 1 / math.sqrt(math.cos(math.pi / count))
    return np.stack([np.cos(a) * wide, np.sin(a) * tall], 1) * grow, unit(np.stack([np.cos(a) / wide, np.sin(a) / tall], 1))


def sweep(path, up, ring, loop=True, shut=True):
    path = np.asarray(path, float)
    ahead = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0) if loop else np.gradient(path, axis=0))
    up = np.broadcast_to(np.asarray(up, float), path.shape)
    side = unit(np.cross(ahead, up))
    up = np.cross(side, ahead)
    spots, lay = np.asarray(ring[0], float), np.asarray(ring[1], float)
    grid = path[:, None] + side[:, None] * spots[None, :, :1] + up[:, None] * spots[None, :, 1:]
    normal = side[:, None] * lay[None, :, :1] + up[:, None] * lay[None, :, 1:]
    return weave(grid, normal, (loop, shut))


def lathe(profile, count, home=(0, 0, 0), axis=(0, 0, 1)):
    rows = np.array(profile, float)
    c = unit(np.array(axis, float))
    a = unit(np.cross(c, [0, 1.0, 0] if abs(c[1]) < 0.9 else [1.0, 0, 0]))
    b = np.cross(c, a)
    turn = np.arange(count) * TAU / count
    out = np.cos(turn)[:, None] * a + np.sin(turn)[:, None] * b
    grid = np.array(home, float) + out[:, None] * rows[None, :, :1] + c * rows[None, :, 1:2]
    normal = out[:, None] * rows[None, :, 2:3] + c * rows[None, :, 3:4]
    return weave(grid, normal, (True, False))


def bowl(r, deep, angles, back=0.0):
    a = np.radians(np.array(angles, float))
    lay = unit(np.stack([np.sin(a) / r, np.cos(a) / deep], 1))
    return np.concatenate([np.stack([np.sin(a) * r, np.cos(a) * deep + back], 1), lay], 1)


def outline(points, grow, step=0.2, bend=20):
    pts = np.array(points, float)
    after = np.roll(pts, -1, 0)
    if (pts[:, 0] * after[:, 1] - after[:, 0] * pts[:, 1]).sum() < 0:
        pts = pts[::-1]
    out = []
    total = len(pts)
    way = lambda a, b: math.atan2(-(b[0] - a[0]), b[1] - a[1])
    for i in range(total):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % total]
        from_, to = way(a, b), way(b, c)
        turn = (to - from_) % TAU
        many = max(1, round(turn / TAU * bend))
        out += [b + grow * np.array([math.cos(from_ + turn * k / many), math.sin(from_ + turn * k / many)]) for k in range(many + 1)]
        off = grow * np.array([math.cos(to), math.sin(to)])
        far = np.linalg.norm(c - b)
        many = max(1, math.ceil(far / step))
        out += [b + off + (c - b) * k / many for k in range(1, many)]
    return np.array(out)


def block(hu, hv, r, u=0.0, v=0.0):
    return [(u + a * (hu - r), v + b * (hv - r)) for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))]


def cast(f, start, way, far, rounds=28):
    way = np.array(way, float)
    lo, hi = np.zeros(len(start)), np.full(len(start), float(far))
    for _ in range(rounds):
        mid = (lo + hi) / 2
        inside = _batched(f, F(start + way * mid[:, None])) < 0
        hi, lo = np.where(inside, mid, hi), np.where(inside, lo, mid)
    return start + way * hi[:, None]


def front(xy, z=-1.35, f=hull):
    return cast(f, np.column_stack([xy, np.full(len(xy), z)]), (0, 0, 1), 1.1)


def back(xy):
    return cast(hull, np.column_stack([xy, np.full(len(xy), 2.0)]), (0, 0, -1), 1.0)


def flank(zy):
    return cast(hull, np.column_stack([np.full(len(zy), 1.1), zy[:, 1], zy[:, 0]]), (-1, 0, 0), 0.6)


def seal(path, fat, sides=6):
    up = lean(hull, path)
    return sweep(path + up * 0.002, up, hoop(sides, fat, turn=TAU / 12))


def seal_windscreen():
    return seal(front(outline(block(*SCREEN[2:]), SCREEN[4], 0.24) + SCREEN[:2]), 0.032)


def seal_backlight():
    return seal(back(outline(block(*REAR[2:]), REAR[4], 0.24) + REAR[:2]), 0.032)


def seal_door():
    return seal(flank(outline(SIDE, 0.07, 0.26)), 0.032)


def seal_porthole():
    a = np.arange(22) * TAU / 22
    z, y, r = PORT
    return seal(flank(np.column_stack([z + np.cos(a) * r, y + np.sin(a) * r])), 0.04)


LINE = 0.0105


def seam(path, f, lift=0.0):
    up = lean(f, path)
    ring = np.array([(-LINE, -0.004), (0, 0.003), (LINE, -0.004)]), np.array([(-0.5, 1), (0, 1), (0.5, 1)])
    return sweep(path + up * np.reshape(lift, (-1, 1)), up, ring, shut=False)


def ring_of(f, middle, count, reach):
    a = np.arange(720) * TAU / 720
    way = np.column_stack([np.cos(a), np.sin(a)])
    lo, hi = np.zeros(720), np.full(720, float(reach))
    for _ in range(26):
        mid = (lo + hi) / 2
        inside = f(F(np.array(middle) + way * mid[:, None])) < 0
        lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
    path = np.array(middle) + way * hi[:, None]
    ahead = np.roll(path, -1, 0) - path
    head = np.arctan2(ahead[:, 1], ahead[:, 0])
    bend = np.abs((head - np.roll(head, 1) + math.pi) % TAU - math.pi)
    cost = np.concatenate([[0], np.cumsum(np.linalg.norm(ahead, axis=1) * 5 + np.minimum(bend, 0.5) * 3)])
    spots = np.interp(np.arange(count) * cost[-1] / count, cost, np.arange(721))
    whole = np.vstack([path, path[:1]])
    return np.column_stack([np.interp(spots, np.arange(721), whole[:, k]) for k in range(2)])


def seam_door():
    zone = lambda q: door_zone((np.full(len(q), F(0.85)), q[:, 1], q[:, 0]), 0.004)
    path = flank(ring_of(zone, (-0.08, 1.2), 60, 1.2))
    over = 0.015 * (np.abs(path[:, 1] - 1.235) < 0.066)
    return seam(path, hull, over)


def seam_hood():
    path = outline(block(0.624, 0.364, 0.14, 0, -1.22), 0.14, 0.3)
    path = cast(hull, np.column_stack([path[:, 0], np.full(len(path), 1.6), path[:, 1]]), (0, -1, 0), 0.6)
    return seam(path, hull, 0.002)


def lamp_rings():
    x, y, z = G.LAMP
    a = np.radians([-35, 10, 55, 95, 140, 185])
    rows = np.stack([0.158 + np.cos(a) * 0.037, np.sin(a) * 0.046, np.cos(a) / 0.037, np.sin(a) / 0.046], 1)
    return twin(lathe(rows, 28, (x, y, z), (0, 0, -1)))


def lens_head():
    x, y, z = G.LAMP
    return twin(lathe(bowl(0.142, 0.075, (0, 30, 52, 70), -0.01), 28, (x, y, z), (0, 0, -1)))


def bar():
    path = smooth([(-0.64, 2.02, -0.55), (-0.61, 2.1, -0.62), (-0.45, 2.13, -0.655), (0, 2.145, -0.69), (0.45, 2.13, -0.655), (0.61, 2.1, -0.62), (0.64, 2.02, -0.55)], 3)
    cup = np.concatenate([bowl(0.102, 0.085, (180, 128, 90, 57), -0.035), [(0.066, 0.012, 0, 1)]])
    return merge(sweep(path, (0, 0, -1), hoop(5, 0.032), loop=False), *[lathe(cup, 12, spot, (0, 0, -1)) for spot in G.BAR])


def lens_bar():
    return merge(*[lathe(bowl(0.08, 0.036, (0, 45, 82), 0.005), 14, spot, (0, 0, -1)) for spot in G.BAR])


def button(at_, r, deep, count, angles):
    x, y, z = at_
    return lambda: twin(lathe(bowl(r, deep, angles), count, (x, y, z), (0, 0, 1)))


def hooks():
    a = np.arange(13) * TAU / 13
    ring = lambda r: np.column_stack([np.zeros(13), np.sin(a) * r, np.cos(a) * r])
    one = lambda y, z, r, fat: sweep(ring(r) + (0.47, y, z), (1, 0, 0), hoop(5, fat))
    return twin(merge(one(0.6, -1.93, 0.062, 0.026), one(0.56, 1.83, 0.058, 0.025)))


def rack():
    tilt = lambda z, y: y - 0.03 * (z - 0.55)
    path = outline(block(0.71, 0.76, 0.2, 0, 0.55), 0.2, 9, 24)
    rail = lambda y, sides, fat: sweep(np.column_stack([path[:, 0], tilt(path[:, 1], y), path[:, 1]]), (0, 1, 0), hoop(sides, fat, turn=math.pi / sides))
    out = [rail(2.2, 6, 0.035), rail(2.12, 5, 0.022)]
    u, v, e = 0.055, 0.018, 0.009
    spots = [(-u, -v + e), (-u, v - e), (-u + e, v), (u - e, v), (u, v - e), (u, -v + e), (u - e, -v), (-u + e, -v)]
    lay = [(-1, 0), (-1, 0), (0, 1), (0, 1), (1, 0), (1, 0), (0, -1), (0, -1)]
    for z in (-0.02, 0.36, 0.74, 1.12):
        y = tilt(z, 2.12)
        out.append(sweep([(-0.71, y, z), (0.71, y, z)], (0, 1, 0), (np.array(spots), np.array(lay)), loop=False))
    for z in (-0.02, 0.55, 1.12):
        for x in (-0.71, 0.71):
            out.append(sweep([(x, tilt(z, 2.02), z), (x, tilt(z, 2.2), z)], (0, 0, 1), hoop(6, 0.034), loop=False))
    return merge(*out)


def brace_half(steps=5):
    arc = lambda x, y, a, b: [(x + math.cos(k) * 2.7, y + math.sin(k) * 2.7) for k in np.radians(np.linspace(a, b, steps))]
    rows = [(9.4, 4.0), *arc(8, 6.7, -90, -180), *arc(2.6, 9.3, 0, 90)]
    return np.array([((x - 12) / 16, (12 - y) / 16) for x, y in rows])


def ink(height, bold, place, up, tall, deep):
    r = 0.066 * bold * height
    e = min(r * 0.42, tall * 0.8)
    spots = np.array([(-r, -deep), (-r, tall - e), (-r + e, tall), (r - e, tall), (r, tall - e), (r, -deep)])
    lay = np.array([(-1, 0), (-1, 0.15), (-0.12, 1), (0.12, 1), (1, 0.15), (1, 0)])
    half = brace_half() * height
    rows = []
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        spot = place(half * (sx, sy))
        way = up(spot)
        rows.append(sweep(spot, way, (spots, lay), loop=False, shut=False))
        for end, inner in ((0, 1), (-1, -2))[:2 if sy > 0 else 1]:
            tip, normal = spot[end], way[end]
            out = unit(tip - spot[inner])
            out = unit(out - normal * (out @ normal))
            side = np.cross(out, normal)
            a = np.linspace(-math.pi / 2, math.pi / 2, 5)
            fan = np.sin(a)[:, None] * side + np.cos(a)[:, None] * out
            lines = [(r, -deep, 1, 0), (r, tall - e, 1, 0.15), (r - e, tall, 0.12, 1), (0, tall, 0, 1)]
            grid = np.stack([tip + fan * w + normal * h for w, h, _, _ in lines], 1)
            lays = np.stack([fan * w + normal * h for _, _, w, h in lines], 1)
            rows.append(weave(grid, lays, (False, False)))
    middle = place(np.zeros((1, 2)))
    normal = up(middle)[0]
    dot = 0.119 * (0.6 + 0.4 * bold) * height
    rows.append(lathe([(0, tall, 0, 1), (dot - e, tall, 0.12, 1), (dot, tall - e, 1, 0.15), (dot, -deep, 1, 0)], 16, middle[0], normal))
    return merge(*rows)


def badge():
    place = lambda q: front(q + (0, 1.0), -2.2, tub)
    return ink(0.29, 1.6, place, lambda p: lean(tub, p), 0.056, -0.02)


def cover_mark():
    x, y, z = G.SPARE

    def place(q):
        r = np.linalg.norm(q, axis=1)
        return np.column_stack([q[:, 0] + x, q[:, 1] + y, z + 0.135 + 0.035 * (1 - (r / 0.35) ** 2)])

    def up(p):
        q = p - (x, y, 0)
        return unit(np.column_stack([q[:, 0] * 0.57, q[:, 1] * 0.57, np.ones(len(p))]))
    return ink(0.335, 1.55, place, up, 0.02, 0.012)


def steering():
    a = np.arange(28) * TAU / 28
    ring = sweep(np.column_stack([np.cos(a) * 0.165, np.sin(a) * 0.165, a * 0]), (0, 0, 1), hoop(6, 0.028))
    spokes = []
    for turn in (0.5 * math.pi, math.pi * 1.17, -math.pi * 0.17):
        c, s = math.cos(turn), math.sin(turn)
        spokes.append(sweep([(0, 0, -0.008), (c * 0.16, s * 0.16, 0)], (0, 0, 1), hoop(6, 0.026, 0.014), loop=False))
    hub = lathe(bowl(0.054, 0.032, (0, 45, 90, 130)), 14, (0, 0, -0.004))
    return merge(ring, *spokes, hub)


def dials():
    out = []
    for x, y, z, r in I.GAUGES:
        c, s = math.cos(-0.34), math.sin(-0.34)
        way = np.array([0, -s, c])
        out.append(lathe(bowl(r, 0.016, (0, 60, 90)), 20, np.array([x, y, z]) + way * 0.068, way))
    return merge(*out)


def coil():
    a = np.linspace(-TAU * 3.25, TAU * 3.25, 66)
    path = np.column_stack([np.cos(a) * 0.122, a / TAU * 0.0785, np.sin(a) * 0.122])
    up = np.column_stack([np.cos(a), a * 0, np.sin(a)])
    return sweep(path, up, hoop(4, 0.0125, 0.03), loop=False)


def damper():
    rows = [(0.06, -0.3, 0, -1), (0.16, -0.3, 0.6, -0.8), (0.168, -0.262, 0.7, 0.7), (0.062, -0.25, 0.4, 0.9), (0.058, 0.02, 1, 0.1), (0.036, 0.04, 0.6, 0.8), (0.034, 0.262, 1, 0), (0.155, 0.275, 0.4, -0.9), (0.16, 0.3, 0.7, 0.7)]
    return lathe(rows, 8, (0, 0, 0), (0, 1, 0))


def tyre():
    a = np.radians([-58, -4, 48, 90])
    half = WIDE / 2 - 0.006
    side = [(0.383 + np.sin(k) * 0.1 + (0.013 if k > 0 else -0.013) * (abs(k) > 0.1), half - 0.1 + np.cos(k) * 0.1, np.sin(k), np.cos(k)) for k in a]
    return lathe([*side, *[(r, -h, u, -w) for r, h, u, w in side[::-1]]], 32, (0, 0, 0), (1, 0, 0))


LUG = [(0.014, 0.536, 0, 1, 0.081), (0.1, 0.536, 0, 1, 0.083), (0.165, 0.527, 0.3, 0.95, 0.08), (0.206, 0.501, 0.66, 0.75, 0.072), (0.223, 0.452, 0.98, 0.2, 0.063), (0.214, 0.398, 1, -0.1, 0.055)]


def tread():
    rows = np.array(LUG, float)
    x, r = rows[:, 0], rows[:, 1]
    normal = unit(rows[:, 2:4])
    out = []
    for side in (1, -1):
        for k in range(W.LUGS):
            turn = k * TAU / W.LUGS - side * TAU / W.LUGS / 4 - 0.16 * x / 0.2 * TAU / W.LUGS
            c, s = np.cos(turn), np.sin(turn)
            spot = np.column_stack([side * x, r * c, r * s])
            up = np.column_stack([side * normal[:, 0], normal[:, 1] * c, normal[:, 1] * s])
            wide = np.column_stack([x * 0, -s, c])
            w = rows[:, 4:5]
            grid, lay = [], []
            for across, sink, tilt, high in ((-1, 0.055, -1, 0.1), (-1, 0, -0.62, 0.8), (1, 0, 0.62, 0.8), (1, 0.055, 1, 0.1)):
                grid.append(spot + wide * across * (w - (0.017 if sink == 0 else 0)) - up * sink)
                lay.append(wide * tilt + up * high)
            grid, lay = np.stack(grid, 1), np.stack(lay, 1)
            out.append(weave(grid, lay, (False, False)))
            end = np.tile([-side, 0, 0], (4, 1)).astype(float) + lay[0] * 0.35
            out.append(weave(grid[0][[[0, 1], [3, 2]]], end[[[0, 1], [3, 2]]], (False, False)))
    return merge(*out)


def rim():
    a = np.radians([-28, 22, 72, 122, 172, 218])
    lip = lathe(np.stack([0.262 + np.cos(a) * 0.03, 0.165 + np.sin(a) * 0.03, np.cos(a), np.sin(a)], 1), 30, (0, 0, 0), (1, 0, 0))
    barrel = lathe([(0.243, 0.16, -1, 0), (0.243, -0.13, -1, 0)], 24, (0, 0, 0), (1, 0, 0))
    least, most, home = 0.05, 0.25, 0.17
    third = math.radians(36)
    ends = [math.atan2(q * math.sin(third), q * math.cos(third) - home) for q in (most, least)]
    half = [ends[0] / 3, ends[0] * 2 / 3, ends[0], (ends[0] * 2 + ends[1]) / 3, (ends[0] + ends[1] * 2) / 3, ends[1]]
    turns = np.array([0, *half, *[-k for k in half[::-1]]])
    way = np.column_stack([np.cos(turns), np.sin(turns)])
    far = []
    for u, v in way:
        lo, hi = 0.0, 0.5
        for _ in range(40):
            mid = (lo + hi) / 2
            px, py = home + u * mid, v * mid
            q = math.hypot(px, py)
            inside = least - 1e-9 <= q <= most + 1e-9 and abs(math.atan2(py, px)) <= third + 1e-9
            lo, hi = (mid, hi) if inside else (lo, mid)
        far.append(lo)
    far = np.array(far)[:, None]
    hole = way * (0.053, 0.062)
    face = lambda flat: 0.107 + 0.05 * ((flat ** 2).sum(1) / 0.0676)
    out = [lip, barrel]
    inner = -unit(way / (0.053, 0.062))
    for k in range(5):
        c, s = math.cos(k * TAU / 5), math.sin(k * TAU / 5)
        place = lambda flat, high: np.column_stack([high, flat[:, 0] * c - flat[:, 1] * s, flat[:, 0] * s + flat[:, 1] * c])
        rows, lays = [], []
        wall = np.column_stack([np.zeros(len(turns)), inner[:, 0] * c - inner[:, 1] * s, inner[:, 0] * s + inner[:, 1] * c])
        for flat, sink, mix in ((way * far, 0, 0), (hole * 1.22, 0, 0.12), (hole, 0.012, 0.75), (hole * 0.98, 0.06, 1)):
            flat = flat + (home, 0)
            up = unit(place(-flat * 1.479, np.ones(len(flat))))
            rows.append(place(flat, face(flat) - sink))
            lays.append(up * (1 - mix) + wall * mix)
        out.append(weave(np.stack(rows, 1), np.stack(lays, 1), (True, False)))
    return merge(*out)


def cap():
    rows = bowl(0.075, 0.07, (0, 40, 82), 0.1)
    return lathe(rows, 14, (0, 0, 0), (1, 0, 0))


HEAD = (I.NECK[0], I.NECK[1] + 0.2, I.NECK[2])


def phones():
    x, y, z = HEAD
    a = np.linspace(-0.12, math.pi + 0.12, 15)
    path = np.column_stack([x + np.cos(a) * 0.206, y + 0.005 + np.sin(a) * 0.212, np.full(15, z - 0.005)])
    up = np.column_stack([np.cos(a), np.sin(a), a * 0])
    band = sweep(path, up, hoop(6, 0.03, 0.014), loop=False)
    cup = np.concatenate([[(0.044, 0.05, 0, 1), (0.066, 0.046, 0.35, 1)], bowl(0.088, 0.045, (82, 125))])
    ears = [lathe(cup, 16, (x + side * 0.196, y - 0.02, z - 0.005), (side, 0, 0)) for side in (-1, 1)]
    return merge(band, *ears)


def phones_cap():
    x, y, z = HEAD
    return merge(*[lathe([(0, 0.052, 0, 1), (0.045, 0.049, 0.1, 1)], 16, (x + side * 0.196, y - 0.02, z - 0.005), (side, 0, 0)) for side in (-1, 1)])


def cord(path, up, sizes, sides=5):
    path = np.asarray(path, float)
    ahead = unit(np.gradient(path, axis=0))
    up = np.broadcast_to(np.asarray(up, float), path.shape)
    side = unit(np.cross(ahead, up))
    up = np.cross(side, ahead)
    a = np.arange(sides) * TAU / sides
    ring = side[:, None] * np.cos(a)[None, :, None] + up[:, None] * np.sin(a)[None, :, None]
    return weave(path[:, None] + ring * np.asarray(sizes, float)[:, None, None], ring, (False, True))


def stuck(mesh, spot, way, wide=1.0, tall=1.0):
    v, t, n = mesh
    c = unit(np.asarray(way, float))
    a = unit(np.cross([0, 1.0, 0], c))
    b = np.cross(c, a)
    turn = np.stack([a, b, c])
    size = np.array([wide, tall, 1.0])
    return ((v * size) @ turn + spot).astype(F), t, unit((n / size) @ turn).astype(F)


def on_face(x, y):
    start = np.column_stack([HEAD[0] + np.asarray(x, float), HEAD[1] + np.asarray(y, float), np.full(np.size(x), HEAD[2] - 0.4)])
    spot = cast(I.face, start, (0, 0, 1), 0.4)
    return spot, lean(I.face, spot)


EYE = (0.053, 0.014)


def eyes():
    out = []
    for side in (-1, 1):
        spot, way = on_face([side * EYE[0]], [EYE[1]])
        out.append(stuck(lathe(bowl(0.0225, 0.013, (0, 38, 66, 90), -0.002), 14), spot[0], way[0], 1, 1.5))
    return merge(*out)


def glints():
    out = []
    for side in (-1, 1):
        spot, way = on_face([side * EYE[0]], [EYE[1]])
        a = unit(np.cross([0, 1.0, 0], way[0]))
        out.append(stuck(lathe(bowl(0.0078, 0.004, (0, 50, 90), 0.0082), 8), spot[0] - a * 0.007 + (0, 0.0135, 0), way[0]))
    return merge(*out)


def brows():
    t = np.linspace(-1, 1, 6)
    out = []
    for side in (-1, 1):
        spot, way = on_face(side * EYE[0] + t * 0.031, EYE[1] + 0.06 - 0.012 * t * t - side * t * 0.004)
        out.append(cord(spot + way * 0.003, way, [0, 0.0085, 0.0105, 0.0105, 0.0085, 0]))
    return merge(*out)


def smile():
    t = np.linspace(-1, 1, 10)
    spot, way = on_face(0.006 + t * 0.045, -0.071 + 0.022 * t * t + 0.006 * t)
    return cord(spot + way * 0.001, way, [0, 0.0062, 0.0072, 0.0076, 0.0078, 0.0078, 0.0076, 0.0072, 0.0062, 0], 4)


def flares():
    spots = np.array([(0.8, -0.042), (1.0, -0.045), (1.04, -0.028), (1.058, 0.012), (1.044, 0.048), (1.0, 0.068), (0.95, 0.052), (0.8, 0.042)])
    lay = unit(np.array([(0, -1), (0.15, -1), (0.75, -0.65), (1, 0), (0.75, 0.65), (0.1, 1), (-0.25, 1), (0, 1)], float))
    heart = np.array([0.94, 0.005])
    low, high = -math.radians(79), math.radians(59)
    turns = np.concatenate([[low, low, low + 0.05], np.linspace(low + 0.05, high - 0.05, 14)[1:-1], [high - 0.05, high, high]])
    sizes = np.ones(len(turns))
    sizes[[0, -1]] = 0
    sizes[[1, -2]] = 0.84
    lie = np.zeros(len(turns))
    lie[[0, 1]] = -1, -0.7
    lie[[-1, -2]] = 1, 0.7
    out = []
    for s in (1, -1):
        up = np.column_stack([turns * 0, np.cos(turns), s * np.sin(turns)])
        way = np.column_stack([turns * 0, -np.sin(turns), s * np.cos(turns)])
        flat = heart + (spots[None] - heart) * sizes[:, None, None]
        home = np.array([0, R, s * AXLE])
        grid = home + np.array([1.0, 0, 0]) * flat[:, :, :1] + up[:, None] * (0.645 + flat[:, :, 1:])
        side = np.array([1.0, 0, 0]) * lay[None, :, :1] + up[:, None] * lay[None, :, 1:]
        normal = side * (1 - np.abs(lie))[:, None, None] + way[:, None] * lie[:, None, None]
        out.append(weave(grid, normal, (False, False)))
    return twin(merge(*out))


def flap(center, low, high):
    wide, half, thick = 0.16, (high - low) / 2, 0.016
    big = outline(block(wide, half, 0.06), 0.06, 9, 16)
    small = outline(block(wide - 0.013, half - 0.013, 0.047), 0.047, 9, 16)
    rows = []
    lays = []
    for flat, z, tilt in ((big * 0, thick, 0), (small, thick, 0.15), (big, 0, 1), (small, -thick, 0.15), (big * 0, -thick, 0)):
        rows.append(np.column_stack([SEAT + 0.04 + flat[:, 0], (low + high) / 2 + flat[:, 1], np.full(len(flat), center + z)]))
        out = unit(big) * tilt
        lays.append(np.column_stack([out, np.full(len(flat), np.sign(z) * (1 - tilt * 0.5))]))
    return weave(np.stack(rows, 1), np.stack(lays, 1), (True, False))


def flap_panel(center, low, high):
    wide, half, z = 0.122, (high - low) / 2 - 0.038, center + 0.016
    big = outline(block(wide, half, 0.034), 0.034, 9, 12)
    small = outline(block(wide - 0.008, half - 0.008, 0.026), 0.026, 9, 12)
    rows, lays = [], []
    for flat, lift, tilt in ((big * 0, 0.007, 0), (small, 0.007, 0.1), (big, -0.002, 1)):
        rows.append(np.column_stack([SEAT + 0.04 + flat[:, 0], (low + high) / 2 + flat[:, 1], np.full(len(flat), z + lift)]))
        lays.append(np.column_stack([unit(big) * tilt, np.full(len(flat), 1 - tilt * 0.6)]))
    return weave(np.stack(rows, 1), np.stack(lays, 1), (True, False))


def bumper_rear():
    x = np.linspace(-0.47, 0.47, 8)
    r = 0.12
    ends = np.radians([35, 65, 90])
    whole = np.concatenate([-0.47 - np.sin(ends[::-1]) * 0.105, x, 0.47 + np.sin(ends) * 0.105])
    size = np.concatenate([np.cos(ends[::-1]), np.ones(8), np.cos(ends)])
    lie = np.concatenate([-np.sin(ends[::-1]), np.zeros(8), np.sin(ends)])
    a = np.arange(9) * TAU / 9
    ring = np.column_stack([a * 0, np.sin(a), np.cos(a)])
    grid = np.column_stack([whole, whole * 0 + 0.64, 1.72 - 0.1 * (whole / 0.6) ** 2])[:, None] + ring[None] * (size * r * 1.03)[:, None, None]
    normal = ring[None] * size[:, None, None] + np.array([1.0, 0, 0]) * lie[:, None, None]
    return weave(grid, normal, (False, True))


def tailpipe():
    path = smooth(G.PIPE, 3)
    x, y, z = G.PIPE[-1]
    tip = [(0.05, 0.005, 0, -1), (0.07, 0.008, 0.7, -0.7), (0.077, 0.03, 1, 0), (0.077, 0.14, 1, 0), (0.068, 0.155, 0.3, 1), (0.054, 0.152, -0.6, 0.8), (0.05, 0.03, -1, 0), (0, 0.03, 0, 1)]
    return merge(sweep(path, (0, 1, 0), hoop(8, 0.05), loop=False), lathe(tip, 14, (x, y, z), (0, 0, 1)))


def whip_base():
    x, y, z = G.WHIP
    foot = lathe([(0.058, -0.02, 1, 0), (0.056, 0.05, 1, 0.15), (0.042, 0.082, 0.5, 1), (0, 0.09, 0, 1)], 12, (x, y, z), (0, 1, 0))
    a = np.linspace(0, TAU * 3.2, 24)
    path = np.column_stack([x + np.cos(a) * 0.027, y + 0.08 + a / TAU * 0.043, z + np.sin(a) * 0.027])
    return merge(foot, sweep(path, np.column_stack([np.cos(a), a * 0, np.sin(a)]), hoop(4, 0.011), loop=False))


def cover():
    x, y, z = G.SPARE
    dome = lambda r: 0.135 + 0.035 * (1 - (r / 0.35) ** 2)
    rows = [(0, dome(0), 0, 1), (0.19, dome(0.19), 0.11, 1), (0.305, dome(0.305), 0.2, 1), (0.336, 0.127, 0.75, 0.7), (0.345, 0.1, 1, 0), (0.345, 0.05, 1, 0)]
    return lathe(rows, 40, (x, y, z), (0, 0, 1))


def speaker(rows, count, y):
    out = [lathe(rows, count, (x, C.TOP + y, 0.86), (0, 0, side)) for x in (-0.335, 0.335) for side in (-1, 1)]
    return merge(*out)


def cones():
    rows = [(0.187, 0.182, 1, 0.1), (0.168, 0.208, 0.1, 1), (0.146, 0.186, -0.8, 0.6), (0.11, 0.166, -0.35, 1), (0.06, 0.156, -0.2, 1)]
    return merge(speaker(rows, 22, 0.2), speaker(bowl(0.062, 0.035, (0, 48, 86), 0.165), 12, 0.43))


def dust_caps():
    return speaker(bowl(0.076, 0.045, (0, 45, 86), 0.168), 16, 0.2)


a_, b_, c_ = G.TAIL
NEAT = {
    'seal_windscreen': seal_windscreen, 'seal_backlight': seal_backlight, 'seal_door': seal_door, 'seal_porthole': seal_porthole,
    'seam_door': seam_door, 'seam_hood': seam_hood, 'lamp_rings': lamp_rings, 'lens_head': lens_head, 'bar': bar, 'lens_bar': lens_bar,
    'lens_tail': button((a_, b_ + 0.095, c_ + 0.078), 0.088, 0.05, 18, (0, 42, 84)),
    'lens_blink_rear': button((a_, b_ - 0.052, c_ + 0.078), 0.058, 0.04, 14, (0, 42, 84)),
    'lens_reverse': button((a_, b_ - 0.148, c_ + 0.078), 0.04, 0.032, 12, (0, 45, 84)),
    'hooks': hooks, 'rack': rack, 'badge': badge, 'cover_mark': cover_mark, 'steering': steering, 'lens_dial': dials,
    'flares': flares, 'flap_front': lambda: flap(-0.665, 0.34, 0.72), 'flap_rear': lambda: flap(1.9, 0.58, 0.9), 'flap_panel_front': lambda: flap_panel(-0.665, 0.34, 0.72), 'flap_panel_rear': lambda: flap_panel(1.9, 0.58, 0.9), 'bumper_rear': bumper_rear,
    'tailpipe': tailpipe, 'whip_base': whip_base, 'cover': cover, 'coil': coil, 'damper': damper, 'tyre': tyre, 'tread': tread, 'rim': rim, 'cap': cap, 'cargo_lucas_cone': cones, 'cargo_lucas_dust': dust_caps, 'phones': phones, 'phones_cap': phones_cap,
    'eyes': eyes, 'glints': glints, 'brows': brows, 'smile': smile,
}
SKIN = {'shell': hull, 'door': hull}


def base_of(name):
    return name[:-2] if name[-2:] in ('_l', '_r') else name


def neat(name):
    make = NEAT.get(base_of(name))
    if not make:
        return None
    mesh = make()
    return flip(mesh) if name.endswith('_l') else mesh


def smoothed(name, v, n):
    skin = SKIN.get(base_of(name))
    if skin is None:
        return n
    slope_ = lean(skin, v).astype(F)
    on = (np.abs(_batched(skin, v)) < 0.013) & ((slope_ * n).sum(1) > 0.15)
    return np.where(on[:, None], slope_, n)
