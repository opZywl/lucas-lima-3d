from serra_craft import *
FRONT, BACK, RIGHT, LEFT = math.pi, 0.0, math.pi / 2, -math.pi / 2
GLASS = 'paint_yellow'


def fractal(x, z, scale=10.0, seed=0.0, octaves=3):
    return noise.fractal(Vector((x / scale + seed * 7.13, z / scale - seed * 3.71, seed * 1.7)), 1.0, 2.0, octaves)


def call(value):
    return value if callable(value) else lambda _: value


class Roof:
    def __init__(self, length, half, rise, base=0.0, lift=0.9, flare=0.26, tip=0.3, prow=0.7, belly=0.0, power=2.2, sharp=1.9, other=None, drop=0.0):
        self.length, self.lift, self.flare, self.tip, self.prow, self.belly, self.power, self.sharp = length, lift, flare, tip, prow, belly, power, sharp
        self.half = {1: half, -1: other or half}
        self.base = {1: base, -1: base - drop}
        self.top = base + rise
        self.v = np.linspace(0, 1.1, 45)
        self.run, self.slope = {}, {}
        for side in (1, -1):
            p = np.array([self.raw(side, 0, v) for v in self.v])
            d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
            self.slope[side] = float(np.interp(1.0, self.v, d))
            self.run[side] = d / self.slope[side]

    def raw(self, side, u, v):
        k = abs(u)
        grow = k ** self.power
        ridge = self.top + self.lift * grow
        eave = self.base[side] + self.tip * grow
        w = max(0.0, 1 - v)
        f = (1 - self.flare) * w ** self.sharp + self.flare * (1 - v)
        half = self.half[side] * (1 - self.belly * k * k)
        z = u * self.length / 2 + math.copysign(self.prow * w ** 1.6 * k ** 5, u)
        return np.array([side * half * v, eave + (ridge - eave) * f, z])

    def at(self, side, u, s, lift=0.0):
        v = float(np.interp(s, self.run[side], self.v))
        p = self.raw(side, u, v)
        if not lift:
            return p
        e = 0.01
        along = self.raw(side, min(u + e, 1), v) - self.raw(side, max(u - e, -1), v)
        down = self.raw(side, u, min(v + e, 1.1)) - self.raw(side, u, max(v - e, 0))
        n = np.cross(along, down) * side
        return p + n / (np.linalg.norm(n) + 1e-9) * lift

    def height(self, x, u=0.0):
        side = 1 if x >= 0 else -1
        half = self.half[side] * (1 - self.belly * u * u)
        return float(self.raw(side, u, min(1.1, abs(x) / half))[1])


def cover(c, roof, rows, width=0.5, m=PALE, thick=0.05, seed=0, over=1.45, sides=(1, -1), jag=0.4, shade=0.14, span=(-1, 1), start=0.0, stop=1.0, lift_by=0.0, lichen=0.0, big=1.7):
    r = random.Random(seed)
    kinds = m if isinstance(m, (list, tuple)) else (m,)
    rows = max(2, int(round(rows / big)))
    width *= big
    thick *= 1.9
    reach = roof.length * (span[1] - span[0]) / 2
    n = max(3, int(round(reach / width)))
    slim = 0.012 / reach
    rim = ((0.0, 0.0), (0.24, 1.0), (0.76, 1.0), (1.0, 0.0))
    for side in sides:
        slope = roof.slope[side]
        step = (stop - start) / rows
        soft = thick * 0.75 / slope
        for row in range(rows):
            shift = (row % 2) * 0.5
            for i in range(-1 if shift else 0, n):
                a, b = max((i + shift) / n, 0), min((i + 1 + shift) / n, 1)
                if b - a < 0.25 / n:
                    continue
                u0, u1 = lerp(span[0], span[1], a + slim), lerp(span[0], span[1], b - slim)
                low = start + (row + 1) * step + r.uniform(-0.05, 0.1) * step
                high = max(start, low - step * over)
                lift = thick * r.uniform(0.95, 1.5)
                tilt = r.uniform(-0.12, 0.12) * step
                pick = kinds[0] if len(kinds) == 1 or r.random() < 0.78 else kinds[r.randrange(1, len(kinds))]
                at = lambda u, s, q: roof.at(side, u, s, q + lift_by)
                edge = [(lerp(u0, u1, q), low - jag * step * (1 - k) + tilt * (q - 0.5)) for q, k in rim]
                v = [at(u0, high, 0.004), at(u1, high, 0.004)]
                v += [at(u, s - soft, lift) for u, s in edge] + [at(u, s, lift * 0.55) for u, s in edge] + [at(u, s - soft * 0.3, -thick * 0.3) for u, s in edge]
                faces = [(0, 1, 5, 4, 3, 2)]
                for k in range(3):
                    faces += [(2 + k, 3 + k, 7 + k, 6 + k), (6 + k, 7 + k, 11 + k, 10 + k)]
                faces += [(0, 2, 6, 10), (1, 13, 9, 5)]
                if side < 0:
                    faces = [f[::-1] for f in faces]
                w = (u1 - u0) * roof.length / 2
                uv = c.grain(pick, w)
                flat = [(0, 0), (w, 0)] + [((u - u0) * roof.length / 2, (s - high) * slope + e) for e in (-thick, 0, thick) for u, s in edge]
                c.emit(v, faces, [[uv(flat[k][1], flat[k][0]) for k in f] for f in faces], pick, r.uniform(0, shade))


def lining(c, roof, m=PALE, nu=6, ns=6, drop=0.07, dark=0.3, sides=(1, -1)):
    for side in sides:
        g = [[roof.at(side, u, s, -drop) for u in np.linspace(-1, 1, nu + 1)] for s in np.linspace(0, 1, ns + 1)]
        uv = [[(u * roof.length / 2, s * roof.slope[side]) for u in np.linspace(-1, 1, nu + 1)] for s in np.linspace(0, 1, ns + 1)]
        c.sheet(g, m, uv=uv, flip=side > 0, dark=np.full((ns + 1, nu + 1), dark))


def turf(c, roof, thick=0.26, ns=6, seed=0, sides=(1, -1), m='turf', logs=True):
    nu = max(6, int(roof.length / 0.95))
    us, ss = np.linspace(-0.985, 0.985, nu + 1), np.linspace(0, 0.985, ns + 1)
    for side in sides:
        def lift(i, j):
            edge = min(1.0, 0.55 + 0.9 * min(i, nu - i) / nu * 3)
            x = us[i] * roof.length / 2
            return thick * edge * (0.95 + 0.75 * fractal(x + side * 9, ss[j] * roof.slope[side], 1.7, seed + 2))
        g = np.array([[roof.at(side, u, s, lift(i, j)) for i, u in enumerate(us)] for j, s in enumerate(ss)])
        c.sheet(g, m, flip=side < 0)
        low = np.array([roof.at(side, u, 1.0, -0.03) for u in us])
        c.sheet([g[-1], low], m, flip=side < 0, dark=np.full((2, nu + 1), 0.25))
        for end, flip in ((0, side > 0), (nu, side < 0)):
            foot = np.array([roof.at(side, us[end], s, -0.03) for s in ss])
            c.sheet([g[:, end], foot], m, flip=flip, dark=np.full((2, ns + 1), 0.25))
        if logs:
            path = [roof.at(side, u, 0.97, 0.1) + np.array([side * 0.16, 0.0, 0.0]) for u in np.linspace(-1.02, 1.02, 7)]
            c.tube(path, lambda t: 0.12 + 0.02 * math.sin(t * 19 + seed), 'bark', 7, caps=True)
            for u in np.linspace(-0.85, 0.85, max(3, int(roof.length / 2.4))):
                p = roof.at(side, u, 0.97, 0.0) + np.array([side * 0.31, 0.0, 0.0])
                c.beam(p + (0, -0.22, 0), p + (side * 0.04, 0.24, 0), 0.07, 0.07, TIMBER, 0.0)


def trim(c, roof, m=TIMBER, board=0.36, thick=0.11, ridge=0.3, horns=0.9, cross=0.0, tails=0, curls=0.0, ends=(-1, 1), purlins=True, sides=(1, -1), turn=410, back_horns=None, lean=True):
    board, thick, ridge = board * 1.2, thick * 1.5, ridge * 1.25
    line = [roof.raw(1, u, 0) + (0, 0.05, 0) for u in np.linspace(-1, 1, 9)]
    c.path_beam(line, ridge, ridge * 1.1, m, ridge * 0.24)
    for end in ends:
        size = horns if end < 0 or back_horns is None else back_horns
        if size:
            tip = roof.raw(1, end, 0) + (0, 0.05, 0)
            horn(c, tip, (0, 0.3, end), (0, 1, 0), size=size * 1.1, w=ridge * 0.98, h=ridge * 0.95, m=m, turn=turn)
        for side in sides:
            pts = [roof.at(side, end, s, 0.05) + (0, 0, end * 0.06) for s in np.linspace(0, 1.0, 6)]
            if cross:
                d = unit(pts[0] - pts[1])
                pts = [pts[0] + d * cross, pts[0] + d * cross * 0.5] + pts
            way = unit(pts[-1] - pts[-2])
            p = pts[-1]
            for q in range(3):
                a = 0.36 * side
                way = np.array([way[0] * math.cos(a) - way[1] * math.sin(a), way[0] * math.sin(a) + way[1] * math.cos(a), way[2]])
                p = p + way * 0.18
                pts.append(p)
            c.path_beam(pts, thick, board, m, 0.03, width_at=lambda t: (1.0, 1.0 - 0.3 * t))
            if curls and (end < 0 or not lean):
                spiral(c, roof.at(side, end, 0.985, 0.0) + (0, -board * 0.35, end * 0.05), np.eye(3), curls * 1.15, thick * 1.1, m, flip=side > 0, n=11, weight=0.32)
        if purlins:
            for side in sides:
                p = roof.at(side, end, 0.62, -0.24)
                c.beam(p + (0, 0, end * 0.2), p - (0, 0, end * 1.3), 0.3, 0.32, m, 0.05)
    if tails:
        for side in sides:
            for u in np.linspace(-0.88, 0.88, max(3, int(round(tails * 0.7)))):
                c.beam(roof.at(side, u, 0.7, -0.2), roof.at(side, u, 1.05, -0.16), 0.2, 0.25, m, 0.04)


def hoop(c, center, radius, w, h, m=TIMBER, n=14, basis=None, squash=1.0, dark=0.0, start=0.0, end=TAU):
    b = np.eye(3) if basis is None else np.asarray(basis, float)
    o = np.asarray(center, float)
    rings = []
    full = abs(end - start - TAU) < 1e-6
    n = max(5, int(round(n * 0.8))) if n > 9 else n
    for a in np.linspace(start, end, n + 1):
        x, y = math.cos(a), math.sin(a) * squash
        ring = [(radius - w / 2, h / 2), (radius + w / 2, h / 2), (radius + w / 2, -h / 2), (radius - w / 2, -h / 2)]
        rings.append([o + b @ np.array([x * q, y * q, z]) for q, z in ring])
    c.rings(rings, m, caps=(not full, not full), dark=dark)


def disc(c, center, radius, m, n=14, basis=None, squash=1.0, dark=0.0):
    b = np.eye(3) if basis is None else np.asarray(basis, float)
    o = np.asarray(center, float)
    c.fan([o + b @ np.array([math.cos(TAU * i / n) * radius, math.sin(TAU * i / n) * radius * squash, 0]) for i in range(n)], m, dark)


def boards(c, x0, x1, low, high, m=BRIGHT, width=0.34, thick=0.07, seed=0, holes=(), shade=0.12, jut=0.05, z=0.0, peak=None, big=1.55):
    r = random.Random(seed)
    low, high = call(low), call(high)
    kinds = m if isinstance(m, (list, tuple)) else (m,)
    width = min(width * big, max(x1 - x0, 0.1))
    thick *= 1.25
    cuts = sorted(e for h in holes for e in h[:2] if x0 < e < x1)
    x = x0
    while x < x1 - 1e-3:
        w = width * r.uniform(0.8, 1.25)
        if x1 - x - w < width * 0.5:
            w = x1 - x
        for edge in cuts:
            if x + 0.02 < edge < x + w + width * 0.3:
                w = edge - x
                break
        a, b = x + 0.009, x + w - 0.009
        x += w
        spans = [(None, None)]
        for hx0, hx1, hy0, hy1 in holes:
            if a < hx1 - 0.03 and b > hx0 + 0.03:
                spans = [(None, hy0), (hy1, None)]
        pick = kinds[0] if len(kinds) == 1 or r.random() < 0.74 else kinds[r.randrange(1, len(kinds))]
        shadow, push = r.uniform(0, shade), r.uniform(0, jut)
        for bottom, top in spans:
            la, lb = (low(a), low(b)) if bottom is None else (bottom, bottom)
            ha, hb = (high(a), high(b)) if top is None else (min(top, high(a)), min(top, high(b)))
            if max(ha - la, hb - lb) < 0.08:
                continue
            ha, hb = max(ha, la + 0.03), max(hb, lb + 0.03)
            outline = [(a, la), (b, lb), (b, hb), (a, ha)]
            if peak is not None and a < peak < b and top is None:
                outline.insert(3, (peak, high(peak)))
            c.slab(outline, thick, pick, 0.03, origin=(0, 0, z + thick / 2 + push), grain='y', back=False, dark=shadow)


def logs(c, x0, x1, y0, y1, r=0.17, m='wood_plain', over=0.35, seed=0, z=0.0, holes=(), sides=9, dark=0.0, cap_m=None):
    rnd = random.Random(seed)
    r *= 1.4
    n = max(1, int(round((y1 - y0) / (r * 1.86))))
    step = (y1 - y0) / n
    for i in range(n):
        y = y0 + step * (i + 0.5)
        k = r * rnd.uniform(0.96, 1.08)
        parts = [(x0 - over * rnd.uniform(0.8, 1.2), x1 + over * rnd.uniform(0.8, 1.2))]
        for hx0, hx1, hy0, hy1 in holes:
            if hy0 - r * 0.5 < y < hy1 + r * 0.5:
                parts = [q for a, b in parts for q in ((a, min(b, hx0)), (max(a, hx1), b)) if q[1] - q[0] > 0.15]
        for a, b in parts:
            c.log((a, y, z), (b, y, z), k, k * rnd.uniform(0.95, 1.02), m, sides, 1, 0.03, lip=0.06, dark=dark + rnd.uniform(0, 0.12), cap_m=cap_m or PALE)


def door(c, x, y, w=1.15, h=2.2, paint='planks_red', frame=TIMBER, arch=0.5, z=0.06, seed=0, thick=0.24, straps=True):
    top = lambda q: y + h - arch + math.sqrt(max(0.0, 1 - (2 * (q - x) / w) ** 2)) * arch
    boards(c, x - w / 2, x + w / 2, y, top, paint, w / 5.4, 0.07, seed, z=z, jut=0.015, shade=0.06)
    n = 8
    e = 0.13
    path = [(x - w / 2 - e, y - 0.02, z + 0.04), (x - w / 2 - e, y + (h - arch) * 0.5, z + 0.04)]
    path += [(x - math.cos(math.pi * i / n) * (w / 2 + e), y + h - arch + math.sin(math.pi * i / n) * (arch + e), z + 0.04) for i in range(n + 1)]
    path += [(x + w / 2 + e, y + (h - arch) * 0.5, z + 0.04), (x + w / 2 + e, y - 0.02, z + 0.04)]
    c.path_beam(path, thick * 1.35, 0.36, frame, 0.06, up=(0, 0, 1))
    c.block((w + 0.9, 0.2, 0.6), WARM, 0.06, 0.02, (x, y - 0.08, z + 0.22), bottom=False, scale=2.0)
    if straps:
        for q in (0.2, 0.62):
            yy = y + h * q
            c.slab([(x - w / 2, yy - 0.08), (x + w * 0.16, yy - 0.06), (x + w * 0.24, yy - 0.13), (x + w * 0.4, yy), (x + w * 0.24, yy + 0.13), (x + w * 0.16, yy + 0.06), (x - w / 2, yy + 0.08)], 0.05, IRON, 0.015, origin=(0, 0, z + 0.13), back=False)
        c.tube([(x + w * 0.31 + math.cos(a) * 0.1, y + h * 0.43 + math.sin(a) * 0.11, z + 0.17) for a in np.linspace(0, TAU, 9)[:-1]], 0.03, 'metal_gold', 5, closed=True)


def porthole(c, x, y, r=0.45, frame=TIMBER, z=0.05, bars=2, glass=GLASS, w=0.16, depth=0.22, n=16, spokes=0):
    w, depth = w * 1.35, depth * 1.15
    disc(c, (x, y, z + 0.04), r, glass, n)
    hoop(c, (x, y, z + 0.06), r + w * 0.35, w, depth, frame, n)
    for i in range(max(spokes, 2 if bars else 0)):
        a = math.pi * i / max(spokes, 2) + (math.pi / 2 if not spokes else 0)
        d = np.array([math.cos(a), math.sin(a), 0]) * r
        p = np.array([x, y, z + 0.08])
        c.beam(p - d, p + d, 0.09, 0.07, frame, 0.02, ends=False)
    if spokes:
        hoop(c, (x, y, z + 0.1), 0.06, 0.13, 0.12, frame, 8)


def window(c, x, y, w=0.8, h=0.95, paint=None, frame=TIMBER, z=0.05, arch=0.0, box=None, glass=GLASS, seed=0, cross=True):
    r = random.Random(seed + int(x * 31) + int(y * 17))
    if arch:
        n = 8
        curve = [(x - math.cos(math.pi * i / n) * w / 2, y + h / 2 - arch + math.sin(math.pi * i / n) * arch, z + 0.03) for i in range(n + 1)]
        c.fan([(x + w / 2, y - h / 2, z + 0.03)] + [curve[n - i] for i in range(n + 1)] + [(x - w / 2, y - h / 2, z + 0.03)], glass)
        e = 0.08
        path = [(x - w / 2 - e, y - h / 2, z + 0.06)] + [(x - math.cos(math.pi * i / n) * (w / 2 + e), y + h / 2 - arch + math.sin(math.pi * i / n) * (arch + e), z + 0.06) for i in range(n + 1)] + [(x + w / 2 + e, y - h / 2, z + 0.06)]
        c.path_beam(path, 0.2, 0.25, frame, 0.04, up=(0, 0, 1), closed_ends=False)
    else:
        c.fan([(x - w / 2, y - h / 2, z + 0.03), (x + w / 2, y - h / 2, z + 0.03), (x + w / 2, y + h / 2, z + 0.03), (x - w / 2, y + h / 2, z + 0.03)], glass)
        for s in (-1, 1):
            c.beam((x + s * (w / 2 + 0.07), y - h / 2 - 0.02, z + 0.06), (x + s * (w / 2 + 0.07), y + h / 2 + 0.02, z + 0.06), 0.19, 0.22, frame, 0.03, up=(0, 0, 1), ends=False)
        c.beam((x - w / 2 - 0.24, y + h / 2 + 0.1, z + 0.08), (x + w / 2 + 0.24, y + h / 2 + 0.1, z + 0.08), 0.3, 0.23, frame, 0.05)
    c.beam((x - w / 2 - 0.24, y - h / 2 - 0.09, z + 0.12), (x + w / 2 + 0.24, y - h / 2 - 0.09, z + 0.12), 0.36, 0.18, frame, 0.04)
    if cross:
        c.beam((x, y - h / 2, z + 0.06), (x, y + h / 2, z + 0.06), 0.085, 0.07, frame, 0.02, ends=False, up=(0, 0, 1))
        c.beam((x - w / 2, y + h * 0.06, z + 0.06), (x + w / 2, y + h * 0.06, z + 0.06), 0.07, 0.085, frame, 0.02, ends=False)
    if paint:
        for s in (-1, 1):
            with c.at((x + s * (w / 2 + 0.17), y, z + 0.09), yaw=-s * r.uniform(0.1, 0.55), roll=r.uniform(-0.05, 0.05)):
                k = w * 0.56
                q = [(0, -h / 2), (s * k, -h / 2 - 0.03), (s * k, h / 2 - arch * 0.35 + 0.04), (0, h / 2)]
                c.slab(q, 0.09, paint, 0.03, grain='y', back=False, dark=r.uniform(0, 0.06))
                for yy in (-0.26, 0.24):
                    c.beam((s * 0.05, yy * h, 0.06), (s * (k - 0.05), yy * h, 0.06), 0.07, 0.15, frame, 0.02)
    if box:
        c.beam((x - w / 2 - 0.16, y - h / 2 - 0.24, z + 0.3), (x + w / 2 + 0.16, y - h / 2 - 0.24, z + 0.3), 0.34, 0.3, BRIGHT, 0.05)
        c.boulder(0.24, 'hedge', 2, (w * 2.5, 0.85, 0.8), 0.3, (x, y - h / 2 - 0.04, z + 0.31))
        for i in range(5):
            orb(c, (x + (i - 2) * w * 0.27, y - h / 2 + r.uniform(0.06, 0.16), z + 0.42 + r.uniform(-0.05, 0.08)), 0.1, ('planks_red', 'paint_yellow', 'planks_white')[i % 3], 5)


def plait(c, a, b, normal, width=0.3, turns=4, r=0.045, m=BRIGHT, strands=2, per=6, flat=0.6):
    a, b = np.asarray(a, float), np.asarray(b, float)
    n = unit(normal)
    f = unit(b - a)
    side = np.cross(f, n)
    turns, r, strands = max(1.5, turns * 0.62), r * 1.7, min(strands, 2)
    count = max(6, int(turns * min(per, 5)))
    size = np.linalg.norm(b - a)
    for k in range(strands):
        path = []
        for i in range(count + 1):
            t = i / count
            p = TAU * (turns * t + k / strands)
            path.append(a + f * size * t + side * math.sin(p) * width / 2 + n * r * 0.75 * math.cos(p * (strands if strands == 2 else 2) + k))
        c.path_beam(path, r * 2.2, r * 1.9 * flat, m, 0.0, up=n, closed_ends=True)


def steps(c, w, count, rise=0.18, run=0.32, m=WARM, seed=0, z=0.0, y=0.0, wood=False):
    r = random.Random(seed)
    for i in range(count):
        top = y + rise * (count - i)
        k = w + 0.12 * i
        if wood:
            c.beam((-k / 2, top - 0.08, z + run * (i + 0.5)), (k / 2, top - 0.08, z + run * (i + 0.5)), run * 1.1, 0.17, DECK, 0.04)
            continue
        x = -k / 2
        while x < k / 2 - 0.05:
            d = min(r.uniform(0.9, 1.6), k / 2 - x)
            if k / 2 - x - d < 0.5:
                d = k / 2 - x
            c.block((d - 0.02, rise + 0.25, run + 0.1), m, 0.045, 0.014, (x + d / 2, top - (rise + 0.25) / 2, z + run * (i + 0.5)), bottom=False, scale=2.0, dark=r.uniform(0, 0.18))
            x += d


def chimney(c, x, z, y0, y1, w=0.95, seed=0, m=(ROCK, WARM), pot=True):
    r = random.Random(seed)
    w *= 1.12
    y, k = y0, 0
    sway = r.uniform(-1, 1)
    while y < y1:
        h = r.uniform(0.44, 0.62)
        t = (y - y0) / (y1 - y0)
        q = w * lerp(1.08, 0.9, t)
        px, pz = x + sway * 0.14 * math.sin(t * 3.2), z + 0.08 * math.cos(t * 4 + seed)
        c.block((q * r.uniform(0.97, 1.06), h + 0.02, q * r.uniform(0.97, 1.06)), m[k % 2], 0.12, 0.03, (px, y + h / 2, pz), rotation(r.uniform(-0.14, 0.14)), scale=2.2, dark=r.uniform(0, 0.12))
        y += h
        k += 1
    c.block((w * 1.32, 0.26, w * 1.32), m[0], 0.09, 0.02, (x, y + 0.11, z), rotation(0.08), scale=2.2)
    if pot:
        c.lathe([(0.24, 0.0), (0.3, 0.08), (0.24, 0.2), (0.25, 0.5), (0.34, 0.58), (0.34, 0.7), (0.22, 0.7), (0.2, 0.3)], 'terracotta', 12, (x, y + 0.2, z))
        return y + 1.0
    return y + 0.3


def plinth(c, w, d, h, size=(0.72, 0.42), seed=0, bulge=0.1, faces=(FRONT, BACK, RIGHT, LEFT), batter=0.1, top=True, skip=None, m=(ROCK, WARM), deep=0.35):
    for i, yaw in enumerate(faces):
        run, reach = (w, d / 2) if yaw in (FRONT, BACK) else (d, w / 2)
        keep = None
        if skip and skip[0] == yaw:
            keep = lambda x, y, a, b: not (skip[1] < x - run / 2 < skip[2])
        with c.at((0, -deep, 0), yaw=yaw):
            place = lambda x, y, z: (x - run / 2, y, reach + z - batter * y / max(h, 0.1))
            stones(c, place, run, h + deep, size, m, bulge, seed=seed * 7 + i, keep=keep)
            backing(c, place, run, h + deep, ROCK, 4, 1, keep=keep)
    if top:
        c.sheet([[(-w / 2 + batter, h - 0.01, -d / 2 + batter), (w / 2 - batter, h - 0.01, -d / 2 + batter)], [(-w / 2 + batter, h - 0.01, d / 2 - batter), (w / 2 - batter, h - 0.01, d / 2 - batter)]], m[0], flip=True, scale=0.7)


def shield(c, center, basis, r=0.46, face='planks_red', other='planks_yellow', rim=IRON, parts=4, boss=True):
    b = np.asarray(basis, float)
    o = np.asarray(center, float)
    n = 16
    k_ = r / 0.46
    dome = lambda q: 0.11 * k_ * (1 - (q / r) ** 2)
    for k in range(parts):
        a0, a1 = TAU * k / parts, TAU * (k + 1) / parts
        arc_ = np.linspace(a0, a1, max(2, n // parts) + 1)
        ring = lambda q: [o + b @ np.array([math.cos(a) * q, math.sin(a) * q, dome(q) + 0.03]) for a in arc_]
        c.sheet([ring(0.02), ring(r * 0.62), ring(r)], face if k % 2 == 0 else other, flip=False, scale=1.0)
    hoop(c, o + b @ np.array([0, 0, 0.02]), r, 0.1 * k_, 0.12 * k_, rim, n, b)
    if boss:
        rings = [[o + b @ np.array([math.cos(a) * q, math.sin(a) * q, z]) * k_ for a in np.linspace(0, TAU, 9)[:-1]] for q, z in ((0.17, 0.08), (0.14, 0.19), (0.07, 0.24))]
        c.rings(rings, rim, caps=(False, True))


def knob(c, at, r=0.12, m=TIMBER, sides=8):
    x, y, z = at
    c.lathe([(r * 0.55, -r * 0.6), (r * 0.6, 0.0), (r, r * 0.55), (r * 1.05, r * 1.2), (r * 0.7, r * 1.9), (0.0, r * 2.2)], m, sides, (x, y, z))
