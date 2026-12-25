from costa_site import *

ROPE = 'rope'


def post(p, at, h=1.35, w=0.24, low=0.4, m=DARK):
    x, y, z = at
    p.beam(m, (x, y - low, z), (x, y + h, z), w, taper=0.88)


def torch(s, at, h=2.1, size=0.35, low=0.4):
    p = s.p
    x, y, z = at
    p.beam(DARK, (x, y - low, z), (x, y + h, z), 0.24, taper=0.8, caps=False)
    iron = getattr(s, 'iron', 'metal_black')
    with p.at((x, y + h, z)):
        p.lathe(iron, [(0.10, -0.08), (0.27, 0.30)], 6)
        if iron == 'metal_black':
            p.lathe(iron, [(0.24, 0.28), (0.02, 0.06)], 6)
    s.fire((x, y + h + 0.24, z), size)


def rail(p, points, drop=0.16, r=0.06, low=True):
    for a, b in zip(points, points[1:]):
        gap = float(np.linalg.norm(np.array(b) - np.array(a)))
        p.rope(a, b, drop * gap / 3, r, 3, 3)
        if low:
            p.rope(np.array(a) - (0, 0.5, 0), np.array(b) - (0, 0.5, 0), drop * gap / 3.4, r * 0.8, 3, 2)


def even(points, gap):
    points = np.array(points, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    n = max(1, int(round(d[-1] / gap)))
    t = np.linspace(0, d[-1], n + 1)
    return np.stack([np.interp(t, d, points[:, i]) for i in range(3)], 1)


def trail(s, index, a0, a1, y0, y1, width=2.3, gap=0.45, samples=72, ease=0.0):
    t = np.linspace(0, 1, samples)
    y = y0 + (y1 - y0) * t
    angle = a0 + (a1 - a0) * t
    far = np.array([s.skin(index, a, v)[0] for a, v in zip(angle, y)])
    grown = far.copy()
    for shift in (-2, -1, 1, 2):
        grown = np.maximum(grown, np.roll(far, shift) * (0.985 if abs(shift) > 1 else 1))
    grown[:2], grown[-2:] = far[:2], far[-2:]
    wide = np.concatenate([[grown[0]] * 3, grown, [grown[-1]] * 3])
    soft = np.convolve(wide, np.array([1, 2, 3, 4, 3, 2, 1]) / 16, 'valid')
    soft = np.maximum(soft, far * 0.93) + gap + width / 2
    out = []
    for a, v, r in zip(angle, y, soft):
        cx, cz = s.axis(index, v)
        out.append((cx + math.sin(a) * r, v, cz + math.cos(a) * r))
    out = np.array(out)
    flat = np.concatenate([[0], np.cumsum(np.hypot(np.diff(out[:, 0]), np.diff(out[:, 2])))])
    out[:, 1] = y0 + (y1 - y0) * flat / flat[-1]
    return out


def stairs(s, path, width=2.3, tread=0.95, every=4.4, reach=4.2, index=0, m=PALE, lamps=0):
    p = s.p
    steps = even(path, tread)
    n = len(steps)
    turned = []
    for i in range(n):
        d = steps[min(i + 1, n - 1)] - steps[max(i - 1, 0)]
        turned.append(math.atan2(d[0], d[2]))
    for i in range(n):
        x, y, z = steps[i]
        w = width + p.rng.uniform(-0.12, 0.22)
        p.block(m, (w, 0.2, tread * 1.02), (x, y - 0.2 + p.rng.uniform(-0.03, 0.03), z), turned[i] + p.rng.uniform(-0.03, 0.03), lids='tb')
    posts = []
    stops = even(path, every)
    k = len(stops)
    for i in range(k):
        d = stops[min(i + 1, k - 1)] - stops[max(i - 1, 0)]
        along = unit((d[0], 0, d[2]))
        cx, cz = s.axis(index, stops[i][1])
        out = np.array([along[2], 0, -along[0]])
        if out[0] * (stops[i][0] - cx) + out[2] * (stops[i][2] - cz) < 0:
            out = -out
        edge = stops[i] + out * (width / 2 + 0.05)
        inner = stops[i] - out * (width / 2 + 1.6)
        p.beam(DARK, inner - (0, 0.4, 0), edge + out * 0.5 - (0, 0.4, 0), 0.36, 0.38)
        angle = math.atan2(edge[0] - cx, edge[2] - cz)
        low = stops[i][1] - reach * p.rng.uniform(0.85, 1.25)
        if low > 0.5:
            foot = np.array(s.spotted(index, angle, low, -0.35))
            if np.linalg.norm(foot - edge) < reach * 2.1:
                p.beam(DARK, foot, edge - (0, 0.5, 0) - out * 0.1, 0.34, 0.34, caps=False)
        else:
            p.beam(DARK, (edge[0], -5, edge[2]), edge - (0, 0.4, 0), 0.4, caps=False)
        head = edge + out * 0.06 + (0, 1.2, 0)
        p.beam(DARK, edge + out * 0.06 - (0, 0.5, 0), head + (0, 0.14, 0), 0.26, taper=0.9)
        posts.append(head)
        if lamps and i % lamps == lamps // 2:
            torch(s, edge + out * 0.06, 1.5)
    rail(p, posts)
    return posts


def bridge(s, a, b, width=2.1, sag=0.085, plank=0.78, gate=True, every=3):
    p = s.p
    a, b = np.array(a, float), np.array(b, float)
    span = float(np.linalg.norm(b - a))
    n = max(4, int(round(span / plank)))
    way = sagging(a, b, sag * span, n)
    side = unit(np.cross(b - a, (0, 1, 0))) * width / 2
    for i in range(1, n):
        d = way[i + 1] - way[i - 1]
        yaw = math.atan2(d[0], d[2])
        if p.rng.random() < 0.04:
            continue
        p.block(PALE, (width + p.rng.uniform(-0.1, 0.3), 0.10, plank * p.rng.uniform(0.62, 0.8)), tuple(way[i] + (0, p.rng.uniform(-0.02, 0.02), 0)), yaw + p.rng.uniform(-0.05, 0.05), roll=p.rng.uniform(-0.03, 0.03), lids='tb')
    parts = 12
    for q in (-1, 1):
        low = sagging(a + side * q * 1.02, b + side * q * 1.02, sag * span, parts)
        high = sagging(a + side * q * 1.12 + (0, 1.35, 0), b + side * q * 1.12 + (0, 1.35, 0), sag * span * 0.86, parts)
        p.tube(ROPE, low - (0, 0.05, 0), 0.14, 4)
        p.tube(ROPE, high, 0.12, 4)
        for i in range(1, parts):
            for u in (0.0, 0.5):
                f = low[i] + (low[min(i + 1, parts)] - low[i]) * u
                g = high[i] + (high[min(i + 1, parts)] - high[i]) * u
                p.tube(ROPE, [f, g], 0.045, 3)
    if gate:
        for end, sign in ((a, -1), (b, 1)):
            d = unit((b[0] - a[0], 0, b[2] - a[2])) * sign
            base = end + d * 0.2
            for q in (-1, 1):
                foot = base + side * q * 1.2
                p.beam(DARK, foot - (0, 1.6, 0), foot + (0, 3.1, 0) + side * q * 0.08, 0.42, taper=0.85)
                back = base + side * q * 1.2 + d * 2.6
                p.rope(foot + (0, 2.4, 0), back - (0, 0.1, 0), 0.1, 0.06, 3, 2)
            headed(p, base + side * -1.75 + (0, 2.75, 0), base + side * 1.75 + (0, 2.75, 0), 0.36, 0.4)
    return way


def deck(s, at, yaw, w, d, struts=(), m=PALE, board=0.62, fence='', index=None, drop=6.0, legs=False, gap=()):
    p = s.p
    made = []
    with p.at(at, yaw):
        n = max(3, int(round(d / board)))
        for i in range(n):
            z = -d / 2 + d * (i + 0.5) / n
            p.block(m, (w + p.rng.uniform(-0.2, 0.35), 0.16, d / n * 0.94), (p.rng.uniform(-0.08, 0.08), -0.16 + p.rng.uniform(-0.015, 0.015), z), lids='tb')
        for x in np.linspace(-w / 2 + 0.35, w / 2 - 0.35, max(3, int(round(w / 3.4)))):
            headed(p, (x, -0.38, -d / 2 - 0.35), (x, -0.38, d / 2 + 0.2), 0.34, 0.4, plain=True)
        corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
        names = 'nesw'
        for k, side in enumerate(names):
            if side not in fence:
                continue
            a, b = np.array(corners[k]), np.array(corners[(k + 1) % 4])
            count = max(1, int(round(np.linalg.norm(b - a) / 2.2)))
            heads = []
            for i in range(count + 1):
                q = a + (b - a) * i / count
                p.beam(DARK, (q[0] * 0.97, -0.3, q[1] * 0.97), (q[0] * 0.985, 1.2, q[1] * 0.985), 0.2, taper=0.9)
                heads.append((q[0] * 0.985, 1.06, q[1] * 0.985))
            if side in gap:
                continue
            for i, (u, v) in enumerate(zip(heads, heads[1:])):
                p.beam(DARK, np.array(u), np.array(v), 0.13, 0.15, caps=False)
                p.beam(DARK, np.array(u) - (0, 0.5, 0), np.array(v) - (0, 0.5, 0), 0.10, 0.12, caps=False)
        edges = [tuple(p.world((x, -0.5, z))) for x, z in struts]
    ox, oz = s.p.world((0, 0, 0))[0], s.p.world((0, 0, 0))[2]
    for x, y, z in edges:
        lx, lz = x - ox, z - oz
        if legs:
            low = s.under(lx, y - 0.2, lz)
            p.beam(DARK, (lx, max(low - 0.5, -6), lz), (lx, y, lz), 0.4, taper=0.9, caps=False)
        else:
            cx, cz = s.axis(index, y - drop)
            foot = s.spotted(index, math.atan2(lx - cx, lz - cz), y - drop * p.rng.uniform(0.85, 1.15), -0.5)
            p.beam(DARK, foot, (lx, y, lz), 0.42, taper=0.9, caps=False)
            made.append(foot)
    return made


def terrace(s, at, yaw, w, d, legs=5, fence='nwe', gap=(), fall=17.0):
    p = s.p
    deck(s, at, yaw, w, d, fence=fence, gap=gap)
    y = at[1]
    ox, _, oz = p.world((0, 0, 0))
    with p.at(at, yaw):
        feet = [p.world((x, -0.5, z)) for x in np.linspace(-w / 2 + 0.6, w / 2 - 0.6, legs) for z in (-d / 2 + 0.3, 0.2)]
        headed(p, (-w / 2 - 0.4, -0.72, -d / 2 + 0.3), (w / 2 + 0.4, -0.72, -d / 2 + 0.3), 0.42, 0.46, plain=True)
    for k, (fx, fy, fz) in enumerate(feet):
        x, z = fx - ox, fz - oz
        low = s.under(x, y - 0.8, z, fall)
        if y - low < fall - 0.5:
            p.beam(DARK, (x, low - 0.8, z), (x, y - 0.6, z), 0.46, taper=0.9, caps=False)
            if k % 2 == 0 and y - low > 4:
                for q in (-1, 1):
                    along = np.array([math.cos(yaw), 0, -math.sin(yaw)]) * q * 2.2
                    p.beam(DARK, np.array((x, y - 3.2, z)), np.array((x, y - 0.7, z)) + along, 0.26, 0.24, caps=False)
            continue
        cx, cz = s.axis(0, y - fall * 0.5)
        way = unit((cx - x, 0, cz - z))
        hit = s.ray((x, y - fall * 0.5, z), way, 24)
        if hit:
            p.beam(DARK, np.array(hit[0]) + way * 0.6, (x, y - 0.6, z), 0.44, taper=0.9, caps=False)
