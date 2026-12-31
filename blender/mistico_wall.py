from mistico_hat import *


class Storey:
    def __init__(self, y0, y1, w, d, m=LILAC, at=(0.0, 0.0), power=5.0):
        self.y0, self.y1, self.w, self.d, self.m, self.at0, self.power = y0, y1, w, d, m, at, power
        self.shape = oval(w, d, power)

    def at(self, u, y, out=0.0):
        u, y = np.broadcast_arrays(np.asarray(u, float), np.asarray(y, float))
        p = around(self.shape, u) + self.normal(u) * np.asarray(out)[..., None] if np.ndim(out) else around(self.shape, u) + self.normal(u) * out
        return np.stack([p[..., 0] + self.at0[0], y, p[..., 1] + self.at0[1]], -1)

    def normal(self, u):
        u = np.asarray(u, float)
        t = unit(around(self.shape, u + 0.004) - around(self.shape, u - 0.004))
        return np.stack([-t[..., 1], t[..., 0]], -1)

    def side(self, q):
        return (self.w, self.d) if q % 2 == 0 else (self.d, self.w)

    def front(self, x, q=0):
        a, b = self.side(q)
        return reach_at(a, b, x, self.power)

    def share(self, x, q=0):
        a, b = self.side(q)
        z = reach_at(a, b, x, self.power)
        yaw = q * math.pi / 2
        px, pz = x * math.cos(yaw) + z * math.sin(yaw), -x * math.sin(yaw) + z * math.cos(yaw)
        s, ring, _ = self.shape
        return float(s[np.argmin(np.hypot(ring[:, 0] - px, ring[:, 1] - pz))])


def shell(c, storeys, step=1.15, wide=1.25, floor=INKWOOD):
    for q, s in enumerate(storeys):
        n = max(16, int(round(s.shape[2] / wide)))
        rows = max(2, int(math.ceil((s.y1 - s.y0) / step)) + 1)
        u = np.linspace(0, 1, n, endpoint=False)
        c.loft([s.at(u, y) for y in np.linspace(s.y0, s.y1, rows)], s.m, True, (False, False))
        if q:
            low = storeys[q - 1]
            u = np.linspace(0, 1, n + 1)
            if s.w > low.w + 0.05 or s.at0 != low.at0:
                c.sheet(np.stack([low.at(u, s.y0 + 0.02, -0.15), s.at(u, s.y0 + 0.02, 0.05)]), floor, (0, -1, 0))


def hoop(c, s, y, tall=0.3, deep=0.2, m=TIMBER, out=0.05, wide=1.0):
    n = max(18, int(round(s.shape[2] / wide)))
    u = np.linspace(0, 1, n + 1)
    normal = s.normal(u)
    c.rail(s.at(u, y, out), tall, deep, m, np.stack([normal[:, 0], np.zeros(n + 1), normal[:, 1]], 1), profile=FLAT, caps=(False, False), skip=(3,))


def stud_(c, s, u, y0, y1, w=0.26, deep=0.18, m=TIMBER, out=0.05, step=1.2, slant=0.0, bow=0.0):
    n = max(2, int(math.ceil((y1 - y0) / step)) + 1)
    k = np.linspace(0, 1, n)
    us = u + slant * k + bow * np.sin(k * math.pi)
    normal = s.normal(us)
    c.rail(s.at(us, y0 + (y1 - y0) * k, out), w, deep, m, np.stack([normal[:, 0], np.zeros(n), normal[:, 1]], 1), profile=FLAT, caps=(False, False), skip=(3,))


def timbered(c, s, count=9, m=TIMBER, w=0.26, braces=True, skip=(), rail_=None, ends=(True, True), phase=0.0):
    if ends[0]:
        hoop(c, s, s.y0 + 0.12, 0.32, 0.24, m)
    if ends[1]:
        hoop(c, s, s.y1 - 0.1, 0.28, 0.22, m)
    y0, y1 = s.y0 + 0.1, s.y1 - 0.08
    if rail_:
        hoop(c, s, lerp(y0, y1, rail_), 0.18, 0.15, m)
    for q in range(count):
        u = (q + phase) / count
        if any(min(abs(u - a), 1 - abs(u - a)) < b for a, b in skip):
            continue
        stud_(c, s, u, y0, y1, w * (0.9 + 0.2 * c.rng.random()), 0.18, m)
        if braces:
            way = 1 if q % 2 else -1
            far = u + way / count * 0.92
            if not any(min(abs(far % 1 - a), 1 - abs(far % 1 - a)) < b + 0.01 for a, b in skip):
                stud_(c, s, u + way * 0.004, y0 + 0.1, y1 - 0.1, w * 0.72, 0.13, m, slant=way / count * 0.88, bow=way * 0.012)


def boulders(c, s, high, m=ROCKS, size=1.15, out=0.16, gap=None, rows=None):
    rows = rows or max(1, int(round(high / 0.62)))
    rng = c.rng
    for r in range(rows):
        n = max(8, int(round(s.shape[2] / (size * rng.uniform(0.9, 1.1)))))
        shift = rng.random() / n
        lo, hi = r * high / rows, (r + 1) * high / rows
        for q in range(n):
            a, b = (q + 0.02) / n + shift, (q + 0.98) / n + shift
            mid = ((a + b) / 2) % 1
            if gap and min(abs(mid - gap[0]), 1 - abs(mid - gap[0])) < gap[1]:
                continue
            k = rng.uniform(0.75, 1.25) * out
            us = np.array([a, a + (b - a) * 0.2, b - (b - a) * 0.2, b])
            ys = np.array([lo + 0.02, lerp(lo, hi, 0.22), lerp(lo, hi, 0.78), hi - 0.02]) + s.y0
            normal = s.normal(np.array(mid))
            out3 = np.array((normal[0], 0, normal[1]))
            ring = [s.at(us[[0, 3, 3, 0]], ys[[0, 0, 3, 3]]), s.at(us[[1, 2, 2, 1]], ys[[1, 1, 2, 2]]) + out3 * k]
            c.face(ring[1], m, out3)
            c.sheet(np.stack([np.vstack([ring[0], ring[0][:1]]), np.vstack([ring[1], ring[1][:1]])]), m, lambda g: out3 * 0.3 - (0, 1, 0))


def rim_of(w, h, style, grow=0.0):
    a = w / 2 + grow
    if style == 'round':
        t = np.linspace(-math.pi / 2, 1.5 * math.pi, 13)
        return np.stack([np.cos(t) * a, w / 2 + np.sin(t) * a], 1)
    if style == 'arch':
        t = np.linspace(math.pi, 0, 7)
        return np.vstack([[(-a, 0)], np.stack([np.cos(t) * a, h - w / 2 + np.sin(t) * a], 1), [(a, 0)]])
    return np.array([(-a, 0), (-a, h + grow), (a, h + grow), (a, 0)], float)


def pip(c, at, r, m):
    x, y, z = at
    start = c.put([(x + r, y, z), (x, y, z + r), (x - r, y, z), (x, y, z - r), (x, y + r, z), (x, y - r, z)])
    for q in range(4):
        i, j = start + q, start + (q + 1) % 4
        c.ngon([j, i, start + 4], [(0, 0), (r, 0), (r / 2, r)], m)
        c.ngon([i, j, start + 5], [(0, 0), (r, 0), (r / 2, r)], m)


def pane(c, x, y, w, h, z, style='arch', glass=GLOW, m=TIMBER, bars=(1, 1), frame_=0.2, deep=0.26, box_=None, shut=None, sill=True):
    inner, outer = rim_of(w, h, style), rim_of(w, h, style, frame_)
    n = len(inner)
    lay = lambda p, d: np.c_[p, np.full(n, d)]
    with c.at(x, y, z):
        c.face(lay(inner, 0.035)[:n - 1 if style == 'round' else n][::-1], glass, (0, 0, 1))
        c.sheet(np.stack([lay(inner, 0.03), lay(inner, deep), lay(outer, deep), lay(outer, -0.02)]), m, (0, 0, 1))
        top = lambda px: h if style == 'flat' else (h - w / 2 if style == 'arch' else w / 2) + math.sqrt(max(0.0, (w / 2) ** 2 - px * px))
        for q in range(bars[0]):
            px = lerp(-w / 2, w / 2, (q + 1) / (bars[0] + 1))
            low = w - top(px) if style == 'round' else 0.0
            c.face([(px - 0.035, low, 0.07), (px + 0.035, low, 0.07), (px + 0.035, top(px), 0.07), (px - 0.035, top(px), 0.07)], m, (0, 0, 1))
        for q in range(bars[1]):
            py = lerp(0, h - w / 2 if style == 'arch' else w if style == 'round' else h, (q + 1) / (bars[1] + 1))
            half = math.sqrt(max(0.0, (w / 2) ** 2 - (py - w / 2) ** 2)) if style == 'round' else w / 2
            c.face([(-half, py - 0.032, 0.066), (half, py - 0.032, 0.066), (half, py + 0.032, 0.066), (-half, py + 0.032, 0.066)], m, (0, 0, 1))
        if sill and style != 'round':
            c.slab((w + frame_ * 3.0, 0.15, deep * 1.7), (0, -0.155, deep * 0.7), m, skip=('back',))
        if shut:
            wide = min(0.5, w * 0.46)
            for sx in (-1, 1):
                shutter(c, sx * (w / 2 + frame_ * 0.9 + wide / 2), 0.0, wide, h * 0.8, shut)
        if box_:
            c.slab((w * 1.1, 0.24, 0.3), (0, -0.4, deep * 0.2 + 0.16), box_, skip=('back',))
            for q in range(7):
                fx = lerp(-w * 0.5, w * 0.5, q / 6)
                pip(c, (fx, -0.1 + 0.05 * (q % 2), deep * 0.2 + 0.18), 0.15, LEAF)
                pip(c, (fx + 0.04, 0.0 + 0.07 * (q % 2), deep * 0.2 + 0.24), 0.08, (PINKY, AMBER, 'cloth_red')[q % 3])


def bay(c, x, y, z, w=2.2, h=1.7, m=TIMBER, top=TEAL, glass=GLOW, sides=5, foot=1.0, cap=1.1):
    r = w / 2
    with c.at(x, y, z, scale=(1, 1, 0.72)):
        a = np.linspace(-math.pi / 2, math.pi / 2, sides + 1)
        ring = lambda k, yy: np.stack([np.sin(a) * r * k, np.full(sides + 1, yy), np.cos(a) * r * k], 1)
        c.sheet(np.stack([ring(0.97, 0.0), ring(1.0, h)]), glass, (0, 0, 1))
        for q, v in enumerate(a):
            c.tube([(math.sin(v) * r, -0.05, math.cos(v) * r), (math.sin(v) * r * 1.03, h + 0.05, math.cos(v) * r * 1.03)], 0.085, m, 5, caps=(False, False))
        for yy, tall in ((0.0, 0.2), (h * 0.55, 0.09), (h, 0.24)):
            k = 1.05 if tall > 0.1 else 1.01
            c.rail(ring(k, yy), tall, 0.14, m, ring(1.0, 0.0), profile=FLAT, caps=(False, False))
        c.sheet(np.stack([ring(1.06, -0.1), ring(0.72, -foot * 0.5), ring(0.12, -foot)]), m, (0, -0.4, 1))
        c.sheet(np.stack([ring(1.28, h + 0.02), ring(1.24, h + 0.14), ring(0.72, h + cap * 0.42), ring(0.34, h + cap * 0.75), ring(0.03, h + cap)]), top, (0, 0.6, 1))
        c.sheet(np.stack([ring(1.28, h + 0.02), ring(0.6, h + 0.1)]), INKWOOD, (0, -1, 0))
        ball_(c, (0, h + cap + 0.08, 0.06), 0.13, BRASS)


def peep(c, hat, t, u, size=1.0, m=TEAL, glass=GLOW, style='arch', out=0.7):
    p = hat.skin(t, u, 0.0)
    o = p - hat.spine.at(np.array(t))
    yaw = math.atan2(o[0], o[2])
    w, h = size, size * 1.35
    with c.at(float(p[0]), float(p[1]) - h * 0.36, float(p[2]), yaw):
        shape = outline(w + 0.5, h + 0.3, 'arch', 5)
        back = -size * 1.7
        path = np.c_[shape, np.zeros(len(shape))]
        c.sheet(np.stack([path + (0, 0, out * 0.92), path * (0.98, 1, 1) + (0, 0.05, back)]), LILAC, (0, 1, 0))
        c.face(path + (0, 0, out * 0.92), TIMBER, (0, 0, 1))
        roof_ = outline(w + 1.0, h + 0.62, 'arch', 5)[1:-1]
        over = np.c_[roof_, np.zeros(len(roof_))]
        c.sheet(np.stack([over + (0, -0.02, out * 1.35), over * (1.02, 1, 1) + (0, 0.09, out * 1.38), over + (0, 0.09, back)]), m, (0, 1, 0))
        c.sheet(np.stack([over + (0, -0.02, out * 1.35), over * (0.9, 0.96, 1) + (0, -0.02, back * 0.4)]), INKWOOD, (0, -1, 0))
        pane(c, 0, 0.22, w * 0.86, h * 0.84, out * 0.92, style, glass, TIMBER, (1, 1), 0.13, 0.16, sill=False)


def entry(c, s, x, y, w, h, m='planks_red', z=None, lift=0.0, frame_=0.3, arch=True, lite=True):
    z = s.front(x) + 0.02 if z is None else z
    door(c, x, y, w, h, m, z, frame_, 1, arch, False, lite)
    return z


def stoop(c, x, z, w, rise, m=BLOCKS, deep=0.9):
    if rise < 0.1:
        return
    slab(c, (w + 0.5, rise, deep), (x, 0, z + deep / 2 - 0.1), m)
    steps(c, x, z + deep - 0.12, w, rise, m, snow=False)


def corbels(c, s, count, drop=0.5, reach=0.35, m=TIMBER, skip=()):
    for q in range(count):
        u = q / count
        if any(min(abs(u - a), 1 - abs(u - a)) < b for a, b in skip):
            continue
        a, b = s.at(u, s.y0 - drop, -reach + 0.02), s.at(u, s.y0 + 0.02, 0.02)
        n = s.normal(np.array(u))
        c.rail([a, (a + b) / 2 + np.array((n[0], 0, n[1])) * 0.1 - (0, 0.06, 0), b], 0.22, 0.2, m, (n[0], 0.6, n[1]), profile=FLAT, caps=(False, False))
