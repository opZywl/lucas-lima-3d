from costa_wood import *

INSIDE = 'planks_dark'


class Hull:
    def __init__(self, length, beam, height, draft, bow=1.2, stern=0.9, rake=0.6, full=2.6, square=0.0, strakes=6, stations=12, lap=0.035):
        self.L, self.B, self.H, self.D = length, beam, height, draft
        self.bow, self.stern, self.rake, self.full, self.square = bow, stern, rake, full, square
        self.strakes, self.stations, self.lap = strakes, stations, lap

    def half(self, t):
        e = 2 * t - 1
        b = self.B / 2 * max(0.0, 1 - abs(e) ** self.full) ** 0.62
        if e < 0 and self.square:
            b = max(b, self.B / 2 * self.square * (1 - 0.25 * (e * e)))
        return b

    def sheer(self, t):
        e = 2 * t - 1
        return self.H + (self.bow * max(0, e) ** 2.3 if e > 0 else self.stern * abs(e) ** 2.5)

    def keel(self, t):
        e = 2 * t - 1
        return -self.D + self.D * (0.55 if e > 0 else (0.2 if self.square else 0.5)) * abs(e) ** 5

    def point(self, t, s, side=1, out=0.0):
        e = 2 * t - 1
        low, high = self.keel(t), self.sheer(t)
        g = (1 - math.cos(min(s, 1) * math.pi / 2)) ** 1.05
        y = low + (high - low) * (g + max(0, s - 1))
        sharp = 0.72 + 0.75 * abs(e) ** 3
        x = self.half(t) * math.sin(min(s, 1) * math.pi / 2) ** sharp
        k = (y - low) / max(high - low, 0.01)
        z = self.L / 2 - self.L * t - (self.rake * max(0, e) ** 3 - (0 if self.square else self.rake * 0.8) * max(0, -e) ** 3) * k ** 1.3
        return ((x + out) * side, y, z)

    def skin(self, p, m, top=None, trim=None):
        ts = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, self.stations + 1))
        ts = 0.45 * ts + 0.55 * np.linspace(0, 1, self.stations + 1)
        ss = np.linspace(0, 1, self.strakes + 1) ** 0.82
        for side in (-1, 1):
            for i in range(self.strakes):
                a, b = ss[i], ss[i + 1]
                low = [self.point(t, a, side, self.lap) for t in ts]
                high = [self.point(t, min(b * 1.015, 1), side, 0.0) for t in ts]
                under = [self.point(t, a, side, -0.01) for t in ts]
                paint = top if top and i >= self.strakes - 1 else (trim if trim and i == self.strakes - 2 else m)
                p.sheet(paint, [low, high], flip=side < 0)
                if i:
                    p.sheet(paint, [under, low], flip=side < 0)
            inner = [[self.point(t, s, side, -0.05 if s > 0 else 0) for t in ts] for s in (0, 0.42, 0.72, 0.99)]
            p.sheet(INSIDE, inner, flip=side > 0)
            rail = [np.array(self.point(t, 1.0, side, 0.0)) + (0, 0.03, 0) for t in ts]
            p.timber(DARK_, rail, 0.05 + 0.028 * self.B, 0.07 + 0.03 * self.B)
        if self.square:
            ring = [self.point(0, s, 1)[:2] for s in np.linspace(0.25, 1, 5)]
            shape = ring + [(-x, y) for x, y in ring[::-1]]
            z = self.point(0, 0.8)[2]
            p.wall(top or m, shape, z, back=True)
            p.wall(INSIDE, shape, z - 0.03)

    def spine(self, p, w=0.14, h=0.2, rise=0.0, tail=0.0):
        lows = [np.array((0, self.keel(t) - h * 0.3, self.point(t, 0.0)[2])) for t in np.linspace(0, 1, 9)]
        front = [np.array(self.point(1.0, s)) * (0, 1, 1) + (0, 0, -h * 0.25) for s in (0.5, 0.8, 1.0)]
        back = [] if self.square else [np.array(self.point(0.0, s)) * (0, 1, 1) + (0, 0, h * 0.25) for s in (1.0, 0.8, 0.5)]
        path = back + lows + front
        p.timber(DARK_, path, w, h, up=(1, 0, 0), turn=[math.pi / 2] * len(path))
        return front[-1], (back[0] if back else None)

    def ribs(self, p, count, w=0.09, top=0.97):
        for t in np.linspace(0.16, 0.84, count):
            path = [np.array(self.point(t, s, -1, -0.09)) for s in np.linspace(top, 0.18, 4)] + [np.array(self.point(t, s, 1, -0.09)) for s in np.linspace(0.18, top, 4)]
            p.timber(DARK_, path, w, w * 1.1, up=(0, 0, 1), caps=False)

    def bench(self, p, t, y, w=0.28, m='planks_weathered'):
        s = 0.1
        while s < 1 and self.point(t, s)[1] < y:
            s += 0.02
        x, _, z = self.point(t, s)
        p.block(m, ((x - 0.03) * 2, 0.06, w), (0, y, z), lids='tb')

    def deck(self, p, y, t0=0.06, t1=0.94, m='planks_deck', n=9):
        rows = []
        for t in np.linspace(t0, t1, n):
            s = 0.02
            while s < 1 and self.point(t, s)[1] < y:
                s += 0.02
            x, _, z = self.point(t, s)
            rows.append([(-x, y, z), (0, y + 0.05, z), (x, y, z)])
        p.sheet(m, rows, flip=False, along=0)


DARK_ = 'planks_dark'


def curl(p, root, lean=(0, 1, 0), size=1.0, turns=1.35, w=0.3, thick=0.6, m=DARK_, forward=-1, straight=1.0, steps=22):
    root = np.array(root, float)
    path, high, wide = [root - (0, 0.35 * size, 0)], [thick], [w]
    angle = math.pi / 2 - 0.35 * 1.0
    pos = root.copy()
    reach = straight * size
    for i in range(4):
        path.append(pos.copy())
        high.append(thick * (1 - 0.06 * i))
        wide.append(w * (1 - 0.03 * i))
        pos = pos + np.array((0, math.sin(angle), forward * math.cos(angle))) * reach / 3
        angle += 0.09
    r = 0.62 * size
    total = turns * math.tau
    for i in range(steps):
        k = i / (steps - 1)
        path.append(pos.copy())
        high.append(thick * (0.78 - 0.56 * k))
        wide.append(w * (0.88 + 0.35 * k))
        step = total / steps
        radius = r * (1 - 0.86 * k) + 0.03
        angle -= step
        pos = pos + np.array((0, math.sin(angle), forward * math.cos(angle))) * radius * step
    p.timber(m, path, wide, high, up=(1, 0, 0), soft=0.35, turn=[math.pi / 2] * len(path))
    return path


def cuffs(p, path, picks, w, m='metal_gold'):
    for i, h in picks:
        a, c = np.array(path[i]), np.array(path[i + 1])
        d = unit(c - a)
        p.timber(m, [a, a + d * 0.16], w, h, up=(1, 0, 0), turn=[math.pi / 2] * 2)


def sail_shape(width, drop, belly=0.9, taper=0.08, lift=0.18):
    def f(u, v):
        x = width / 2 * u * (1 + taper * v)
        y = -drop * v + lift * drop * v * (u * u - 0.35) * 0.5
        z = -belly * math.sin(math.pi * min(1, 0.12 + 0.86 * v)) * (1 - 0.62 * u * u)
        return np.array((x, y, z))
    return f


def sail(p, at, width, drop, stripes=('cloth_red', 'canvas'), cols=8, rows=6, belly=0.9, taper=0.08, hem=True):
    f = sail_shape(width, drop, belly, taper)
    with p.at(at):
        us, vs = np.linspace(-1, 1, cols + 1), np.linspace(0, 1, rows + 1)
        for i in range(cols):
            m = stripes[i % len(stripes)]
            q = [[f(u, v) for u in np.linspace(us[i], us[i + 1], 2)] for v in vs]
            p.sheet(m, q, along=0)
            p.sheet(m, [[r + (0, 0, 0.015) for r in row] for row in q], flip=True, along=0)
        if hem:
            p.tube('rope', [f(-1, v) for v in vs], 0.035, 3)
            p.tube('rope', [f(1, v) for v in vs], 0.035, 3)
            p.tube('rope', [f(u, 1) for u in us], 0.035, 3)
    def cloth(u, v):
        a, c = min(max((u + 1) / 2 * cols, 0), cols - 1e-6), min(max(v * rows, 0), rows - 1e-6)
        i, j = int(a), int(c)
        a, c = a - i, c - j
        q = [[f(us[i + x], vs[j + y]) for x in (0, 1)] for y in (0, 1)]
        return (q[0][0] * (1 - a) + q[0][1] * a) * (1 - c) + (q[1][0] * (1 - a) + q[1][1] * a) * c
    return cloth


def emblem(p, f, at, size, m='cloth_white', body='{.}', lift=0.045):
    o = text(body, size, 0.0, m=m, bevel=0.0, flat=True, res=3)
    slice_grid(o, size * 0.16)
    me = o.data
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    tri = np.empty(len(me.loop_triangles) * 3, 'i4')
    me.loop_triangles.foreach_get('vertices', tri)
    tri = tri.reshape(-1, 3)
    bpy.data.objects.remove(o)
    mid = (co.min(0) + co.max(0)) / 2
    wide, tall = f.size
    out = []
    for side in (1, -1):
        pts = []
        for x, y, _ in co - mid:
            u, v = -side * x / (wide / 2) * -1, f.center - y / tall
            q = f(max(-1, min(1, u * (1 if side == 1 else 1))), v)
            pts.append(q + (0, 0, -lift if side == 1 else lift))
        a, b, c = (np.array(pts)[tri[:, i]] for i in range(3))
        n = np.cross(b - a, c - a)[:, 2].mean()
        want = -1 if side == 1 else 1
        t = tri if n * want > 0 else tri[:, ::-1]
        with p.at(at):
            p.put(m, pts, t, np.zeros((len(t), 3, 2)))
    return out
