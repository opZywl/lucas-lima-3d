from caminhos_net import *

DECK_LAP = 1.2
FILLET = 7.0
MOUTHS = [('south', 'coast'), ('east', 'coast')]


def cold(net, road, s):
    x, z = road.xz(s)
    value = float(np.mean([net.terrain.layer(3, *road.xz(min(max(s + k, 0), road.length))) for k in (-6, -3, 0, 3, 6)]))
    if road.name == 'north':
        end = road.tunnels[0][1]
        value *= float(smoothstep(end - 5, end + 4, s))
    return value


def grid(road, stations, offsets, lifts, snap=None):
    ss = np.asarray(stations, float)
    us = np.asarray(offsets, float)
    if us.ndim == 1:
        us = np.tile(us, (len(ss), 1))
    ls = np.asarray(lifts, float)
    if ls.ndim == 1:
        ls = np.tile(ls, (len(ss), 1))
    x, z = np.interp(ss, road.s, road.p[:, 0]), np.interp(ss, road.s, road.p[:, 2])
    tx, tz = np.interp(ss, road.s, road.tx), np.interp(ss, road.s, road.tz)
    k = np.hypot(tx, tz)
    tx, tz = tx / k, tz / k
    px, pz = x[:, None] - tz[:, None] * us, z[:, None] + tx[:, None] * us
    for row, (cx, cz, r) in (snap or {}).items():
        d = np.hypot(px[row] - cx, pz[row] - cz)
        px[row], pz[row] = cx + (px[row] - cx) * r / d, cz + (pz[row] - cz) * r / d
    y = road.terrain.height(px.ravel(), pz.ravel()).reshape(px.shape)
    return np.stack([px, y + ls, pz], -1)


class Pavement:
    def __init__(self, b, net, seed=7):
        self.b, self.net, self.rng = b, net, random.Random(seed)
        self.base, self.verge, self.marks = Clay('pista', 1), Clay('acostamento', 2), Clay('marcas', 3)
        self.mouths = {}
        self.pavers, self.kerbs, self.stones, self.tufts = [], [], [], []

    def build(self):
        for minor, major in MOUTHS:
            self.mouth(minor, major)
        for name in ('north', 'south', 'west', 'east', 'ring_nw', 'coast'):
            self.asphalt(name)
            self.verges(name)
            self.paint(name)
            self.wear(name)
            self.snow(name)
        for name in ('lighthouse', 'summit'):
            self.dirt(name)
        self.thresholds()
        return [self.base.object(), self.verge.object()], [self.marks.object()]

    def span(self, name):
        a, z = self.net.range[name]
        cut = self.mouths.get(name)
        return a, cut['stop'] if cut else z

    def pieces(self, name):
        a, z = self.span(name)
        out = []
        for x, y in sorted(self.net[name].spans):
            out.append((a, x - DECK_LAP + 0.1))
            a = y + DECK_LAP - 0.1
        out.append((a, z))
        return out

    def snaps(self, name, a, z, count):
        first, last = self.net.range[name]
        circles = {'north': (HUB, NATAL), 'south': (HUB, None), 'west': (HUB, SERRA), 'east': (HUB, None), 'ring_nw': (NATAL, SERRA), 'coast': (SERRA, NATAL)}[name]
        out = {}
        if abs(a - first) < 0.01 and circles[0]:
            out[0] = circles[0]
        if abs(z - last) < 0.01 and circles[1]:
            out[count - 1] = circles[1]
        return out

    def asphalt(self, name):
        road = self.net[name]
        for a, z in self.pieces(name):
            ss = road.steps(a, z, 2.8)
            chill = [cold(self.net, road, s) for s in ss]
            us, dark = [], []
            for s in ss:
                h = road.half(s)
                lane = h / 2
                us.append([-(h + 0.12), -(h - 0.24), -(lane + 0.8), -(lane - 0.8), 0, lane - 0.8, lane + 0.8, h - 0.24, h + 0.12])
                wear = 0.2 + 0.12 * fractal(s, 0, 30, 3)
                dark.append([0.3, 0.02, wear, wear, 0.0, wear, wear, 0.02, 0.3])
            lifts = [-0.022, 0.010, 0.014, 0.017, 0.019, 0.017, 0.014, 0.010, -0.022]
            g = grid(road, ss, us, lifts, self.snaps(name, a, z, len(ss)))
            uv = np.stack([g[:, :, 0], -g[:, :, 2]], -1)
            icy = [(chill[i] + chill[i + 1]) / 2 > 0.5 for i in range(len(ss) - 1)]
            for m, wanted in (('asphalt', False), ('asphalt_snow', True)):
                keep = [[icy[i] == wanted] * 8 for i in range(len(ss) - 1)]
                if any(k[0] for k in keep):
                    self.base.sheet(g, m, uv, keep=keep, dark=np.array(dark) * (0.4 if wanted else 1))
            for i in range(len(ss) - 1):
                if icy[i] != icy[max(0, i - 1)]:
                    self.creep(road, ss[i], -1 if icy[i] else 1)

    def creep(self, road, s, way):
        ss = [s + way * d for d in np.arange(-0.6, 22, 0.9)]
        ss = [q for q in ss if 0 < q < road.length and not road.bridge(q, 2)]
        if len(ss) < 3:
            return
        ss.sort()
        h = road.half(s)
        us = np.linspace(-h, h, 13)
        lifts = []
        for q in ss:
            far = abs(q - s) / 21
            row = []
            for u in us:
                x, z = road.flat(q, u)
                row.append(0.022 + min(0.012, (fractal(x, z, 2.6, 4, 3) * 0.9 + 0.62 - far * 1.25 + abs(u) / h * 0.18) * 0.05))
            lifts.append(row)
        g = grid(road, ss, us, lifts)
        self.base.sheet(g, 'asphalt_snow', np.stack([g[:, :, 0], -g[:, :, 2]], -1))

    def cut(self, name, s, side):
        for mouth in self.mouths.values():
            if mouth['major'] == name and mouth['side'] == side and mouth['from'] < s < mouth['to']:
                return True
        if name == 'coast' and side == 1:
            t, _ = self.net['coast'].locate(*self.net['lighthouse'].xz(4.5))
            if abs(s - t) < 4.6:
                return True
        return False

    def ground_of(self, name, s, side):
        x, z = self.net[name].flat(s, side * (self.net[name].half(s) + 2))
        if self.net.terrain.layer(4, x, z) > 0.28:
            return 'sand_dry'
        return {'lucas': 'gravel', 'natal': 'gravel'}.get(region(x, z), 'dirt')

    def shoulder(self, points, normals, m, amounts):
        rows = []
        for (x, z), (nx, nz), k in zip(points, normals, amounts):
            n1, n2 = fractal(x, z, 1.7, 5, 3), fractal(x, z, 3.1, 6, 3)
            offs = [-0.42 + n1 * 0.34, 0.06, 0.48 + n1 * 0.1, 0.92 + n2 * 0.3, 1.32 + n2 * 0.75]
            lifts = [-0.02, 0.021 + n1 * 0.012, 0.034 + n2 * 0.014, 0.018, -0.09]
            row = []
            for o, l in zip(offs, lifts):
                px, pz = x + nx * o, z + nz * o
                row.append((px, self.net.terrain.height(px, pz) + l * k - (1 - k) * 0.09, pz))
            rows.append(row)
        g = np.array(rows)
        a, b_, c = g[0, 0], g[0, 1], g[1, 0]
        up = (b_[2] - a[2]) * (c[0] - a[0]) - (b_[0] - a[0]) * (c[2] - a[2])
        self.verge.sheet(g, m, np.stack([g[:, :, 0], -g[:, :, 2]], -1), flip=up < 0)

    def verges(self, name):
        road = self.net[name]
        for a, z in self.pieces(name):
            ss = road.steps(a, z, 2.0)
            for side in (-1, 1):
                run, last = [], None
                for s in ss + [None]:
                    kind = None
                    if s is not None and not self.cut(name, s, side) and cold(self.net, road, s) < 0.85 and not self.indoors(road, s):
                        kind = self.ground_of(name, s, side)
                    if kind != last:
                        if last and len(run) > 1:
                            self.run(road, run, side, last)
                        run = [run[-1]] if run and kind else []
                    if kind:
                        run.append(s)
                    last = kind

    def indoors(self, road, s, margin=0.0):
        return any(a - margin < s < z + margin for a, z in road.tunnels)

    def run(self, road, ss, side, m):
        points, normals, amounts = [], [], []
        for i, s in enumerate(ss):
            tx, tz = road.dir(s)
            points.append(road.flat(s, side * road.half(s)))
            normals.append((-tz * side, tx * side))
            chill = cold(self.net, road, s)
            amounts.append(max(0.0, 1 - chill * 1.6))
        self.shoulder(points, normals, m, amounts)

    def mouth(self, minor, major):
        m, t = self.net[minor], self.net[major]
        end = m.xz(m.length)
        ts, tu = t.locate(*m.xz(m.length - 12))
        side = 1 if tu > 0 else -1
        edge = t.half(ts)
        far = lambda s: abs(t.locate(*m.xz(s))[1]) - edge
        lo, hi = m.length - 40, m.length
        for _ in range(40):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if far(mid) > 0 else (lo, mid)
        s_edge = hi
        h, r = m.half(m.length), FILLET
        stop = s_edge - r
        t0, _ = t.locate(*m.xz(s_edge))
        tdir = t.dir(t0)
        mdir = m.dir(s_edge)
        sign = 1 if (-mdir[1] * tdir[0] + mdir[0] * tdir[1]) > 0 else -1
        rows, lifts, left, right = [], [], [], []
        angles = [0, 14, 28, 42, 56, 68, 79, 90]
        fan = [-1, -0.72, -0.4, 0, 0.4, 0.72, 1]
        for i, deg in enumerate(angles):
            a = math.radians(deg)
            wide = h + r * (1 - math.cos(a))
            s = s_edge - r * (1 - math.sin(a))
            cx, cz = m.xz(s)
            q, _ = t.locate(cx, cz)
            k = float(smoothstep(0.0, 1.0, math.sin(a)))
            ma, ta = m.dir(s), t.dir(q)
            rx, rz = -ma[1] * (1 - k) + ta[0] * sign * k, ma[0] * (1 - k) + ta[1] * sign * k
            size = math.hypot(rx, rz)
            rx, rz = rx / size, rz / size
            line = [(cx + rx * wide * f, cz + rz * wide * f) for f in fan]
            line = [(line[0][0] - rx * 0.12, line[0][1] - rz * 0.12)] + line + [(line[-1][0] + rx * 0.12, line[-1][1] + rz * 0.12)]
            rows.append(line)
            lifts.append([-0.022, 0.010, 0.013, 0.016, 0.018, 0.016, 0.013, 0.010, -0.022])
            ox, oz = (rx, rz) if deg < 45 else (0, 0)
            left.append((line[1], (-rx, -rz), deg))
            right.append((line[-2], (rx, rz), deg))
            del ox, oz
        ta = t.dir(t0)
        inward = (ta[1] * side, -ta[0] * side)
        rows.append([(x + inward[0] * 0.5, z + inward[1] * 0.5) for x, z in rows[-1]])
        lifts.append([-0.03] * 9)
        g = np.array([[(x, self.net.terrain.height(x, z) + l, z) for (x, z), l in zip(row, up)] for row, up in zip(rows, lifts)])
        self.base.sheet(g, 'asphalt', np.stack([g[:, :, 0], -g[:, :, 2]], -1), dark=np.tile([0.3, 0.02, 0.1, 0.2, 0.05, 0.2, 0.1, 0.02, 0.3], (len(rows), 1)))
        kind = self.ground_of(minor, stop, 1)
        ends = []
        for arc_ in (left, right):
            pts, nor = [], []
            for i, (p, n, deg) in enumerate(arc_):
                j, k = max(0, i - 1), min(len(arc_) - 1, i + 1)
                ex, ez = arc_[k][0][0] - arc_[j][0][0], arc_[k][0][1] - arc_[j][0][1]
                d = math.hypot(ex, ez)
                nx, nz = -ez / d, ex / d
                if nx * n[0] + nz * n[1] < 0 and deg < 60 or deg >= 60 and nx * -mdir[0] + nz * -mdir[1] < 0:
                    nx, nz = -nx, -nz
                pts.append(p)
                nor.append((nx, nz))
            ends.append(t.locate(*pts[-1])[0])
            self.shoulder(pts, nor, kind, [1] * len(pts))
            self.kerb_line(pts, nor)
        self.mouths[minor] = {'stop': stop, 'edge': s_edge, 'major': major, 'side': side, 'from': min(ends), 'to': max(ends), 'end': end}
        for f in np.arange(-0.86, -0.05, 0.16):
            p0, p1 = m.at(s_edge - 1.0, f * h, 0.031), m.at(s_edge - 1.0, (f + 0.1) * h, 0.031)
            q0, q1 = m.at(s_edge - 0.55, f * h, 0.031), m.at(s_edge - 0.55, (f + 0.1) * h, 0.031)
            self.marks.ribbon([p0, q0], [p1, q1], 'paint_white')

    def kerb_line(self, pts, nor, gap=0.98):
        path = np.array([(x + nx * 0.12, 0, z + nz * 0.12) for (x, z), (nx, nz) in zip(pts, nor)])
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        n = int(d[-1] / gap)
        for i in range(n):
            s = (i + 0.5) * d[-1] / n
            x, z = np.interp(s, d, path[:, 0]), np.interp(s, d, path[:, 2])
            x2, z2 = np.interp(s + 0.2, d, path[:, 0]), np.interp(s + 0.2, d, path[:, 2])
            x1, z1 = np.interp(s - 0.2, d, path[:, 0]), np.interp(s - 0.2, d, path[:, 2])
            self.kerbs.append((x, self.net.terrain.height(x, z), z, heading(x2 - x1, z2 - z1)))

    def dash(self, road, s0, s1, u, width, wear=0.16, cell=0.42):
        n = max(1, int(round((s1 - s0) / cell)))
        r = self.rng
        keep = [r.random() > wear for _ in range(n)]
        i = 0
        while i < n:
            if not keep[i]:
                i += 1
                continue
            j = i
            while j < n and keep[j]:
                j += 1
            ss = [s0 + (s1 - s0) * k / n for k in range(i, j + 1)]
            if len(ss) > 4:
                ss = ss[:1] + ss[2:-2:3] + ss[-1:]
            left, right = [], []
            for k, s in enumerate(ss):
                rag = 0.05 if k in (0, len(ss) - 1) else 0.0
                left.append(road.at(s + r.uniform(-rag, rag) * 3, u - width / 2 + r.uniform(-0.012, 0.012), 0.031))
                right.append(road.at(s + r.uniform(-rag, rag) * 3, u + width / 2 + r.uniform(-0.012, 0.012), 0.031))
            self.marks.ribbon(left, right, 'paint_white')
            i = j

    def paint(self, name):
        road = self.net[name]
        for a, z in self.pieces(name):
            s = a + 5
            while s < z - 5:
                if cold(self.net, road, s) < 0.25:
                    self.dash(road, s, min(z - 2, s + 3.2), 0.0, 0.16)
                s += 9.0
            for side in (-1, 1):
                s = a + 1.5
                while s < z - 2:
                    size = self.rng.uniform(4, 11)
                    end = min(z - 1.5, s + size)
                    mid = (s + end) / 2
                    if cold(self.net, road, mid) < 0.25 and self.rng.random() > 0.12 and not self.cut(name, s, side) and not self.cut(name, end, side) and not self.cut(name, mid, side):
                        self.dash(road, s, end, side * (road.half(mid) - 0.42), 0.12, 0.07, 0.8)
                    s = end + self.rng.choice([0.25, 0.4, 0.9])

    def blot(self, road, s, u, long, wide, m, lift, points=11, rough=0.2):
        r = self.rng
        turn = r.uniform(-0.12, 0.12)
        out = []
        for i in range(points):
            a = TAU * i / points
            square = 1 / max(abs(math.cos(a)), abs(math.sin(a)), 0.72)
            k = square * r.uniform(1 - rough, 1 + rough * 0.4)
            dx, dy = math.cos(a) * long / 2 * k, math.sin(a) * wide / 2 * k
            q = s + dx * math.cos(turn) - dy * math.sin(turn)
            v = u + dx * math.sin(turn) + dy * math.cos(turn)
            limit = road.half(s) - 0.16
            out.append(road.at(q, max(-limit, min(limit, v)), lift))
        self.marks.patch(out[::-1], m)
        return out

    def seam(self, ring, width=0.05, m='rubber', lift=0.004):
        n = len(ring)
        left, right = [], []
        c = np.mean(ring, axis=0)
        for i in range(n + 1):
            p = np.array(ring[i % n])
            d = unit(p - c)
            w = width * self.rng.uniform(0.5, 1.3)
            left.append(p + d * w * 0.5 + (0, lift, 0))
            right.append(p - d * w * 0.5 + (0, lift, 0))
        self.marks.ribbon(left, right, m)

    def crack(self, road, s, u, size):
        r = self.rng
        a = r.uniform(0, TAU)
        q, v = s, u
        line, limit = [], road.half(s) - 0.3
        for _ in range(int(size / 0.42)):
            line.append((q, max(-limit, min(limit, v))))
            a += r.uniform(-0.75, 0.75)
            q, v = q + math.cos(a) * 0.42, v + math.sin(a) * 0.42
        left, right = [], []
        for i, (q, v) in enumerate(line):
            w = 0.018 * math.sin(math.pi * (i + 0.6) / (len(line) + 0.2)) + 0.004
            left.append(road.at(q, v - w, 0.027))
            right.append(road.at(q, v + w, 0.027))
        up = np.cross(np.array(right[0]) - left[0], np.array(left[1]) - left[0])[1]
        self.marks.ribbon(*((left, right) if up > 0 else (right, left)), 'rubber')

    def wear(self, name):
        road, r = self.net[name], self.rng
        for a, z in self.pieces(name):
            s = a + r.uniform(6, 14)
            while s < z - 6:
                if cold(self.net, road, s) < 0.3 and not self.indoors(road, s, 2):
                    h = road.half(s)
                    pick = r.random()
                    if pick < 0.36:
                        ring = self.blot(road, s, r.uniform(-h * 0.6, h * 0.6), r.uniform(1.4, 4.5), r.uniform(0.8, 2.0), 'granite_rough', 0.0245)
                        self.seam(ring)
                    elif pick < 0.8:
                        for _ in range(r.randint(1, 3)):
                            self.crack(road, s + r.uniform(-2, 2), r.uniform(-h * 0.7, h * 0.7), r.uniform(2, 5.5))
                s += r.uniform(9, 22)

    def snow(self, name):
        road = self.net[name]
        for a, z in self.pieces(name):
            ss = [s for s in road.steps(a, z, 1.9)]
            chill = [cold(self.net, road, s) for s in ss]
            for side in (-1, 1):
                rows, group = [], []
                for s, c in zip(ss, chill):
                    skip = c < 0.12 or self.cut(name, s, side) or self.indoors(road, s, -4)
                    if skip:
                        if len(rows) > 1:
                            group.append(rows)
                        rows = []
                        continue
                    h = road.half(s)
                    x, zed = road.flat(s, side * h)
                    n1, n2, n3 = fractal(x, zed, 1.6, 8, 3), fractal(x, zed, 4.2, 9, 3), fractal(x, zed, 11, 10, 2)
                    full = float(smoothstep(0.12, 0.8, c)) * float(smoothstep(0, 4, min(s - a, z - s) + 0.4))
                    tall = (0.27 + n3 * 0.2 + n2 * 0.12) * full
                    offs = [-1.25, -0.8 + n2 * 0.3, -0.42 + n1 * 0.2, -0.1 + n1 * 0.12, 0.28, 0.68 + n1 * 0.12, 1.15 + n2 * 0.2, 1.75, 2.5 + n2 * 0.4]
                    lifts = [-0.03, 0.012 + n1 * 0.035, 0.028 + n1 * 0.03, 0.05 + 0.1 * tall, tall * 0.62, tall * (1 + n1 * 0.35), tall * (0.9 + n2 * 0.4), tall * 0.42, -0.12]
                    lifts = [l if full > 0.5 else l * full * 2 - (1 - full * 2) * 0.08 for l in lifts]
                    row = []
                    for o, l in zip(offs, lifts):
                        px, pz = road.flat(s, side * (h + o))
                        row.append((px, self.net.terrain.height(px, pz) + l, pz))
                    rows.append(row)
                if len(rows) > 1:
                    group.append(rows)
                for rows in group:
                    g = np.array(rows)
                    self.verge.sheet(g, 'snow_fresh', np.stack([g[:, :, 0], -g[:, :, 2]], -1), flip=side < 0)

    def dirt(self, name):
        road, r = self.net[name], self.rng
        a, z = self.net.range[name]
        if name == 'lighthouse':
            a = self.net['coast'].half(0) - 0.4
            while abs(self.net['coast'].locate(*road.xz(a))[1]) < 3.6:
                a += 0.2
        ss = road.steps(a, z, 1.6)
        rows, ruts = [], []
        for s in ss:
            h = road.half(s)
            x, zed = road.flat(s)
            n = [fractal(x + k * 3.1, zed - k * 1.7, 1.9, 13 + k, 3) for k in range(5)]
            fade = float(smoothstep(0, 2.5, min(s - a + 0.5, z - s + 0.5)))
            offs = [-h - 0.5 + n[0] * 0.5, -h + 0.25, -1.62 + n[1] * 0.1, -1.0 + n[1] * 0.1, -0.5, 0.5, 1.0 + n[2] * 0.1, 1.62 + n[2] * 0.1, h - 0.25, h + 0.5 + n[3] * 0.5]
            lifts = [-0.08, 0.05 + n[0] * 0.05, 0.03, 0.028, 0.075 + n[4] * 0.05, 0.08 + n[4] * 0.05, 0.028, 0.03, 0.05 + n[3] * 0.05, -0.08]
            rows.append([(*road.flat(s, o), l * fade - (1 - fade) * 0.05) for o, l in zip(offs, lifts)])
            ruts.append((offs[2], offs[3], offs[6], offs[7], fade))
        g = np.array([[(x, self.net.terrain.height(x, q) + l, q) for x, q, l in row] for row in rows])
        self.verge.sheet(g, 'dirt', np.stack([g[:, :, 0], -g[:, :, 2]], -1), dark=np.tile([0.1, 0, 0.3, 0.3, 0, 0, 0.3, 0.3, 0, 0.1], (len(ss), 1)))
        for lane in (0, 2):
            left, right = [], []
            grids = []
            for s, rut in zip(ss, ruts):
                x, q = road.flat(s, rut[lane])
                n1 = fractal(x, q, 2.3, 20 + lane, 3)
                lo, hi = rut[lane] - 0.02, rut[lane + 1] + 0.02
                mid = (lo + hi) / 2
                k = rut[4]
                row = [(lo, 0.02), (mid - 0.13, 0.034 + n1 * 0.02), (mid + 0.13, 0.034 - n1 * 0.02), (hi, 0.02)]
                grids.append([(*road.flat(s, u), l * k - (1 - k) * 0.06) for u, l in row])
            g = np.array([[(x, self.net.terrain.height(x, q) + l, q) for x, q, l in row] for row in grids])
            self.verge.sheet(g, 'mud', np.stack([g[:, :, 0], -g[:, :, 2]], -1))
            del left, right
        for s in np.arange(a + 3, z - 2, 1.7):
            if r.random() < 0.7:
                self.tufts.append(('grass_tuft', *road.flat(s, r.uniform(-0.3, 0.3)), r.uniform(0.6, 1.0)))
            for side in (-1, 1):
                if r.random() < 0.5:
                    self.stones.append((*road.flat(s, side * (road.half(s) + r.uniform(0.1, 1.0))), r.uniform(0.5, 1.5)))

    def thresholds(self):
        for name, start, circle, kind in (
            ('north', True, HUB, 'hub'), ('south', True, HUB, 'hub'), ('west', True, HUB, 'hub'), ('east', True, HUB, 'hub'),
            ('north', False, NATAL, 'stone'), ('ring_nw', True, NATAL, 'stone'), ('coast', False, NATAL, 'stone'),
            ('west', False, SERRA, 'stone'), ('ring_nw', False, SERRA, 'stone'), ('coast', True, SERRA, 'stone')):
            road = self.net[name]
            s = self.net.range[name][0 if start else 1]
            h = road.half(s) + 0.35
            cx, cz, radius = circle
            for row, depth in ((0, 0.3), (1, 0.86)):
                n = int(round(2 * h / (0.86 if row == 0 else 0.98)))
                for i in range(n):
                    u = -h + (i + 0.5) * 2 * h / n
                    x, z = road.flat(s, u)
                    d = math.hypot(x - cx, z - cz)
                    reach = radius + depth
                    x, z = cx + (x - cx) * reach / d, cz + (z - cz) * reach / d
                    self.pavers.append((kind, x, self.net.terrain.height(x, z), z, math.atan2(x - cx, z - cz), 2 * h / n))
            if kind == 'hub':
                pts = []
                for u in np.linspace(-h, h, 13):
                    x, z = road.flat(s, u)
                    d = math.hypot(x - cx, z - cz)
                    pts.append((cx + (x - cx) * (radius + 0.575) / d, cz + (z - cz) * (radius + 0.575) / d))
                left = [(x + (cx - x) / radius * 0.03, self.net.terrain.height(x, z) + 0.036, z + (cz - z) / radius * 0.03) for x, z in pts]
                right = [(x - (cx - x) / radius * 0.03, self.net.terrain.height(x, z) + 0.036, z - (cz - z) / radius * 0.03) for x, z in pts]
                up = np.cross(np.array(right[0]) - left[0], np.array(left[1]) - left[0])[1]
                self.marks.ribbon(*((left, right) if up > 0 else (right, left)), 'led_white')
