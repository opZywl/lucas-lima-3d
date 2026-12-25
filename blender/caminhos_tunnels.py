from caminhos_bridges import *

WALL, SPRING, APEX = 5.3, 2.5, 6.75
OUTSIDE = 3.4


def outline(wall=WALL, spring=SPRING, apex=APEX, n=14, foot=-0.35):
    arch = [(wall * math.cos(a), spring + (apex - spring) * math.sin(a) ** 0.92) for a in np.linspace(math.pi, 0, n + 1)]
    return [(-wall, foot), (-wall, spring * 0.5)] + arch + [(wall, spring * 0.5), (wall, foot)]


def vault(u, wall, spring, apex):
    if abs(u) >= wall:
        return spring
    return spring + (apex - spring) * math.sqrt(1 - (u / wall) ** 2) ** 0.92


class Shell:
    def __init__(self, b, road, stretch, thick, seed):
        self.b, self.road, self.seed = b, road, seed
        self.a, self.z = stretch[0] - OUTSIDE, stretch[1] + OUTSIDE
        self.thick = thick
        self.uncut = np.load(os.path.join(OUT, 'uncut.npy'), mmap_mode='r')

    def natural(self, x, z):
        return float(self.b.terrain._sample(self.uncut, x, z))

    def top(self, s, u):
        x, z = self.road.flat(s, u)
        wild = self.natural(x, z)
        roof_ = self.road.y(min(max(s, self.a), self.z)) + APEX + self.thick - 0.035 * u * u
        n = noise.fractal(Vector((x / 5.2, z / 5.2, self.seed)), 1.0, 2.0, 3)
        n2 = noise.fractal(Vector((x / 1.9, z / 1.9, self.seed + 4)), 1.0, 2.0, 2)
        k = 1 - float(smoothstep(10.4, 13.2, abs(u)))
        gap = wild + 0.3 - roof_
        body = max(wild + 0.3, roof_) + 0.35 * math.exp(-abs(gap)) + n * 0.75 + n2 * 0.18
        return lerp(wild - 1.0, body, k)

    def bulge(self, x, y, z, u, v):
        q = Vector((x / 6.5, y / 2.6, z / 6.5))
        n = noise.fractal(q + Vector((self.seed * 3.1, 0, 0)), 1.0, 2.0, 3)
        ledge = math.sin(y * 1.35 + n * 2.6) * 0.32
        far = float(smoothstep(6.6, 10.5, abs(u)))
        return 0.15 + far * (0.75 + n * 1.0 + ledge + (1 - v) ** 1.4 * 1.5) + (1 - far) * (0.12 + n * 0.18)

    def sheet(self, c, detail=True):
        road = self.road
        inner = 5.95
        side = [6.7, 7.6, 8.6, 9.6, 10.6, 11.6, 12.6, 13.6, 14.8, 16.2, 17.8, 19.6, 21.4]
        mid = list(np.linspace(-inner, inner, 13))
        us = [-q for q in side[::-1]] + [-inner] + mid + [inner] + side
        opening = [abs(u) <= inner and k not in (len(side), len(us) - len(side) - 1) for k, u in enumerate(us)]
        rows = 13
        cols = len(us)

        def face(at, out):
            lines = []
            base_y = road.y(at)
            for i in range(rows + 1):
                v = i / rows
                line = []
                for u, hole in zip(us, opening):
                    crest = self.top(at, u) if abs(u) < 13.0 else self.natural(*road.flat(at, u)) + 0.15
                    foot = self.b.terrain.height(*road.flat(at + out * 1.4, u)) - 0.9
                    if hole:
                        foot = base_y + vault(u, inner, SPRING, APEX + 0.55) - 0.1
                    crest = max(crest, foot + 0.4)
                    y = lerp(foot, crest, v)
                    x, z = road.flat(at, u)
                    d = self.bulge(x, y, z, u, v) * (1 - 0.75 * v ** 6)
                    p = road.flat(at + out * d, u)
                    line.append((p[0], y, p[1]))
                lines.append(line)
            return lines
        first = face(self.a, -1)
        last = face(self.z, 1)[::-1]
        middle = []
        steps = road.steps(self.a, self.z, 2.0)[1:-1]
        for s in steps:
            middle.append([(lambda p, u=u, s=s: (p[0], self.top(s, u), p[1]))(road.flat(s, u)) for u in us])
        g = np.array(first + middle + last)
        keep = []
        for i in range(len(g) - 1):
            roofed = rows <= i < rows + len(middle) + 1
            line = []
            for j in range(cols - 1):
                if abs(us[j + 1] - us[j]) < 1e-6:
                    line.append(False)
                elif roofed:
                    line.append(max(abs(us[j]), abs(us[j + 1])) < 13.7)
                else:
                    line.append(True)
            keep.append(line)
        c.sheet(g, 'cliff', keep=keep)

    def lid(self):
        ss = self.road.steps(self.a, self.z, 5.0)
        us = [-13.0, -9.5, -5.0, 0, 5.0, 9.5, 13.0]
        points, faces = [], []
        for s in ss:
            for u in us:
                x, z = self.road.flat(s, u)
                points += [x, self.top(s, u), z]
        n = len(us)
        for i in range(len(ss) - 1):
            for j in range(n - 1):
                q = i * n + j
                faces += [q, q + 1, q + n + 1, q, q + n + 1, q + n]
        self.b.data['colliders'].append({'shape': 'mesh', 'points': rounded(points), 'indices': faces, 'surface': 'grass' if self.road.name == 'south' else 'snow'})


def lining(c, b, road, a, z, seed, warm=True):
    ss = road.steps(a, z, 2.6)
    ring = outline(n=12)
    low = [k for k in range(len(ring))]
    g = []
    for i, s in enumerate(ss):
        row = []
        for k, (u, y) in enumerate(ring):
            x, q = road.flat(s, u)
            n = fractal(x + y, q, 2.0, seed + 1, 2) * 0.1
            row.append((*road.flat(s, u * (1 + n * 0.12)), y + (n if 3 < k < len(ring) - 4 else 0)))
        base = road.y(s)
        g.append([(p[0], base + p[2], p[1]) for p in row])
    run = np.concatenate([[0], np.cumsum([math.hypot(ring[k + 1][0] - ring[k][0], ring[k + 1][1] - ring[k][1]) for k in low[:-1]])])
    uv = [[(s, r) for r in run] for s in ss]
    keep = [[1 < j < len(ring) - 3 for j in range(len(ring) - 1)] for _ in ss[1:]]
    c.sheet(g, PALE, uv=uv, keep=keep, flip=True, dark=np.full((len(ss), len(ring)), 0.2))
    size = z - a
    for side in (-1, 1):
        def wall(k, y, d, side=side):
            s = z - k if side > 0 else a + k
            p = road.flat(s, side * (WALL + 0.02 - d))
            return np.array([p[0], road.y(s) - 0.3 + y, p[1]])
        stones(c, wall, size, SPRING + 0.34, (1.3, 0.68), (ROCK, MOSS), 0.1, seed=seed + side)
        backing(c, wall, size, SPRING + 0.34, cols=int(size / 4), rows=1)
        rows = []
        for s in ss:
            rows.append([road.at(s, side * u, l) for u, l in ((4.4, -0.05), (4.43, 0.1), (4.52, 0.135), (5.36, 0.15))])
        c.sheet(rows, ROCK, flip=side < 0, uv=[[(u, s) for u in (0, 0.1, 0.2, 1.1)] for s in ss])
        for p, q in zip(road.steps(a - 0.2, z + 0.2, 6.2), road.steps(a - 0.2, z + 0.2, 6.2)[1:]):
            solid_box(b, road.at(p, side * 5.35, 3.2), road.at(q, side * 5.35, 3.2), 0.5, 3.6, 'stone', 0.1)
    ribs = road.steps(a + 1.4, z - 1.4, 4.2)
    frame = outline(WALL - 0.2, SPRING, APEX - 0.22, 11, 0.1)
    for i, s in enumerate(ribs):
        base = road.basis(s)
        with c.at(road.at(s), basis=base):
            lean = c.rng.uniform(-0.04, 0.04)
            c.path_beam([(u, y, y * lean * 0.4) for u, y in frame[2:-2]], 0.42, 0.46, TIMBER, 0.06, up=(0, 0, 1), closed_ends=False)
            for side in (-1, 1):
                c.beam((side * (WALL - 0.2), 0.0, 0), (side * (WALL - 0.22), SPRING + 0.2, 0), 0.5, 0.5, TIMBER, 0.06, segments=2, wobble=0.03, tip=False, ends=False)
                c.block((0.8, 0.5, 0.86), MOSS, 0.08, 0.04, (side * (WALL - 0.24), 0.22, 0), scale=2, bottom=False)
                c.block((0.62, 0.16, 0.66), IRON, 0.02, 0.0, (side * (WALL - 0.22), SPRING + 0.12, 0))
                brace(c, (side * (WALL - 0.45), SPRING + 0.9, 0), (side * 1.9, APEX - 0.5, 0), 0.2, 0.5, TIMBER, 4, up=(-side, -1, 0))
            c.block((0.5, 0.62, 0.62), TIMBER, 0.06, 0.02, (0, APEX - 0.42, 0))
            c.beam((-2.1, APEX - 0.62, 0), (2.1, APEX - 0.62, 0), 0.22, 0.26, TIMBER, 0.03)
    for deg in (32, 62, 118, 148):
        t = math.radians(deg)
        u, y = (WALL - 0.06) * math.cos(t), SPRING + (APEX - 0.08 - SPRING) * math.sin(t) ** 0.92
        cuts = road.steps(a + 0.2, z - 0.2, 7.0)
        for p, q in zip(cuts, cuts[1:]):
            c.log(road.at(p - 0.15, u, y), road.at(q + 0.15, u, y), 0.13, 0.12, 'log_wall', 6, 1, 0.05, lip=0, caps=(False, False))
    for side, lift in ((1, 3.55), (1, 3.32), (-1, 3.45)):
        for p, q in zip(ribs, ribs[1:]):
            u = side * (WALL - 0.52)
            c.tube(sag(road.at(p, u, lift), road.at(q, u, lift), 0.2, 5), 0.026, IRON, 3)
    for i, s in enumerate(ribs):
        side = 1 if i % 2 else -1
        with c.at(road.at(s), basis=road.basis(s)):
            horn(c, (side * (WALL - 0.42), 2.95, 0), (-side, 0.35, 0), size=0.5, w=0.13, h=0.13, turn=330, n=6)
            c.beam((side * (WALL - 0.4), 3.42, 0), (side * 4.32, 3.42, 0), 0.12, 0.14, TIMBER, 0.02)
        b.hang.append(('lantern_big' if warm else 'lantern_white', road.at(s, side * 4.42, 3.36), road.yaw(s), 0.8))
    return ribs


def collar(c, frame, wall, spring, apex, deep, m=(ROCK, MOSS), n=15, size=0.95, jut=0.35, key=1.25):
    with c.at(frame[0], basis=frame[1]):
        pts = [(wall * math.cos(a), spring + (apex - spring) * math.sin(a) ** 0.92) for a in np.linspace(math.pi, 0, n * 4 + 1)]
        run = np.concatenate([[0], np.cumsum([math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) for k in range(len(pts) - 1)])])
        for i in range(n):
            t = (i + 0.5) / n * run[-1]
            x, y = np.interp(t, run, [p[0] for p in pts]), np.interp(t, run, [p[1] for p in pts])
            x1, y1 = np.interp(t + 0.1, run, [p[0] for p in pts]), np.interp(t + 0.1, run, [p[1] for p in pts])
            x0, y0 = np.interp(t - 0.1, run, [p[0] for p in pts]), np.interp(t - 0.1, run, [p[1] for p in pts])
            a = math.atan2(y1 - y0, x1 - x0)
            k = key if i == n // 2 else 1.0
            nx, ny = -math.sin(a), math.cos(a)
            c.block((run[-1] / n - 0.04, size * k, deep), m[i % len(m)], 0.09, 0.03, (x + nx * size * k / 2, y + ny * size * k / 2, jut * k), rotation(0, 0, a), scale=2)
        for side in (-1, 1):
            y = -0.4
            r = random.Random(int(frame[0][0] * 7) + side)
            while y < spring - 0.05:
                h = min(spring - y, r.uniform(0.5, 0.75))
                if spring - y - h < 0.25:
                    h = spring - y
                w = size * r.uniform(1.0, 1.35)
                c.block((w, h - 0.03, deep * r.uniform(0.95, 1.1)), m[r.randrange(len(m))], 0.09, 0.03, (side * (wall + w / 2), y + h / 2, jut), scale=2)
                y += h


def frame_at(road, s, outward):
    base = road.basis(s)
    if outward > 0:
        base = base @ rotation(math.pi)
    return road.at(s), base


def hub_portal(c, b, road, s, outward, label, key):
    o, base = frame_at(road, s, outward)
    yaw = road.yaw(s) + (math.pi if outward < 0 else 0)
    collar(c, (o, base), 5.3, SPRING, APEX, 1.7, ('granite_black',), 11, 1.0, 0.35)
    with c.at(o, basis=base):
        for side in (-1, 1):
            carve(c, (side * 7.35, -0.8, 1.0), [(0, 2.5), (0.8, 2.4), (1.0, 2.15), (8.2, 1.75), (9.9, 1.7), (10.3, 1.2)], 'granite_black', 0.07, rotation(0, 0, side * 0.05))
            c.beam((side * 6.2, 0.1, 1.85), (side * 5.96, 7.8, 1.75), 0.03, 0.03, 'led_white', 0.0)
            c.beam((side * 9.7, -0.6, 0.6), (side * 9.2, 5.2, 0.4), 1.7, 1.9, 'granite_black', 0.12, segments=2, taper=0.72)
            c.beam((side * 11.6, -0.6, 0.5), (side * 11.2, 2.9, 0.3), 1.5, 1.7, 'granite_black', 0.1, segments=1, taper=0.76)
            for y in (0.9, 7.6):
                c.beam((side * 6.2, y, 1.02), (side * 8.6, y + side * 0.0, 1.02), 0.12, 2.22, IRON, 0.02)
        c.beam((-9.6, 8.55, 1.0), (9.6, 8.55, 1.0), 2.0, 1.25, 'granite_black', 0.1, segments=3, wobble=0.01)
        c.beam((-5.96, 7.88, 1.94), (5.96, 7.88, 1.94), 0.03, 0.03, 'led_white', 0.0)
        c.beam((-10.4, 9.36, 0.9), (10.4, 9.36, 0.9), 1.0, 0.42, TIMBER, 0.05, segments=4, wobble=0.015)
        for side in (-1, 1):
            horn(c, (side * 10.3, 9.36, 0.9), (side, 0, 0), size=1.5, w=0.4, h=0.8)
            c.beam((side * 4.4, 9.05, 2.05), (side * 4.4, 9.05, 0.2), 0.5, 0.55, TIMBER, 0.05)
    p = o + base @ np.array([0, 8.6, 2.03])
    b.text(label, p, yaw, 0.92, '#ffffff', key=key, glow=1.6, width=12)
    for side in (-1, 1):
        q = o + base @ np.array([side * 7.3, 3.2, 1.0])
        b.data['colliders'].append({'shape': 'box', 'at': rounded(q), 'quat': quaternion(base), 'half': [1.2, 4.0, 1.15], 'surface': 'stone'})
        b.hang.append(('lantern_white', o + base @ np.array([side * 4.4, 8.75, 2.35]), yaw))


def natal_portal(c, b, road, s, outward):
    o, base = frame_at(road, s, outward)
    yaw = road.yaw(s) + (math.pi if outward < 0 else 0)
    collar(c, (o, base), 5.3, SPRING, APEX, 1.5, (ROCK, MOSS), 13, 0.95, 0.3)
    with c.at(o, basis=base):
        for side in (-1, 1):
            x = side * 6.9
            for i in range(3):
                c.block((2.5 - i * 0.28, 0.62, 2.5 - i * 0.28), ROCK if i % 2 else MOSS, 0.1, 0.05, (x, -0.3 + i * 0.58, 1.7), rotation(i * 0.06), scale=2, bottom=False)
            cap(c, (x, 1.18, 1.7), 2.1, 2.1, 0.16)
            carve(c, (x, 1.1, 1.7), [(0, 1.3), (0.5, 1.26), (0.62, 1.0), (0.95, 1.0), (1.05, 1.24), (3.2, 1.16), (3.3, 0.92), (3.42, 0.92), (3.52, 1.14), (3.66, 1.14), (3.76, 0.92), (3.88, 0.92), (3.98, 1.12), (6.2, 1.04), (6.35, 1.3), (6.8, 1.36), (7.0, 1.0)], TIMBER, 0.24)
            for y in (2.0, 2.55):
                carve(c, (x, y, 1.7), [(0, 1.24), (0.14, 1.24)], 'planks_red', 0.24, caps=(True, True))
            for y in (3.35, 5.4):
                spiral(c, (x, y, 2.33), np.eye(3), 0.62, 0.16, 'planks_red', 1.3, flip=side < 0, n=14)
            brace(c, (x - side * 0.4, 5.0, 1.7), (x - side * 3.2, 7.55, 1.7), 0.5, -0.6, TIMBER, 6, 0.5, up=(-side, 0.8, 0))
            horn(c, (side * 8.8, 8.1, 1.7), (side, 0, 0), size=1.55, w=0.55, h=0.6)
            for d in (0.4, 3.1):
                c.beam((x, 8.45, 1.7), (x, 8.45, 1.7 + (d - 1.7)), 0.3, 0.34, TIMBER, 0.05)
        c.beam((-9.0, 8.05, 1.7), (9.0, 8.05, 1.7), 0.75, 0.86, TIMBER, 0.09, segments=6, wobble=0.015, bow=0.22)
        c.beam((-7.6, 7.42, 1.7), (7.6, 7.42, 1.7), 0.42, 0.42, 'planks_red', 0.05, segments=4, bow=0.12)
        for z in (0.3, 3.1):
            c.beam((-8.2, 8.62, z), (8.2, 8.62, z), 0.34, 0.36, TIMBER, 0.05, segments=2)
        turn = rotation(math.pi / 2)
        roof(c, 2.9, 1.9, 17.6, 5, 0.62, PALE, TIMBER, PALE, turn, (0, 8.6, 1.7), 3, 1.7, 0.3, 0.42, ridge=0.36)
        for x in (-4.4, 4.4):
            c.block((0.9, 1.0, 0.9), TIMBER, 0.06, 0.0, (x, 10.7, 1.7))
        c.block((6.2, 1.3, 1.0), TIMBER, 0.08, 0.0, (0, 10.9, 1.7))
        roof(c, 1.95, 1.7, 9.6, 4, 0.58, PALE, TIMBER, PALE, turn, (0, 11.2, 1.7), 8, 1.5, 0.3, 0.38, ridge=0.32)
        for x in np.linspace(-7, 7, 9):
            c.beam((x, 8.5, -0.9), (x, 8.5, 4.35), 0.24, 0.28, TIMBER, 0.04)
        icicles(c, (-8.4, 8.42, 4.5), (8.4, 8.42, 4.5), 46, 0.62, seed=4)
        icicles(c, (-4.6, 11.05, 3.55), (4.6, 11.05, 3.55), 22, 0.45, seed=5)
        spots = [(-6.2, 7.2), (-2.2, 7.35), (2.2, 7.35), (6.2, 7.2)]
        for (x0, y0), (x1, y1) in zip(spots, spots[1:]):
            garland(c, (x0, y0, 2.12), (x1, y1, 2.12), 0.55, 0.17, step=0.5)
        for x, y in spots:
            bow(c, (x, y + 0.02, 2.36), np.eye(3), 0.6)
        ring = [(math.cos(t) * 0.78, 9.55 + math.sin(t) * 0.78, 4.35) for t in np.linspace(0, TAU, 15)[:-1]]
        c.tube(ring, 0.2, 'hedge', 6, closed=True)
        for k, (x, y, z) in enumerate(ring):
            orb(c, (x * 1.0, y, z + 0.2), 0.07, 'bulb_warm' if k % 2 else 'paint_red')
        bow(c, (0, 8.8, 4.55), np.eye(3), 0.85)
    for side in (-1, 1):
        q = o + base @ np.array([side * 6.9, 3.4, 1.7])
        b.data['colliders'].append({'shape': 'box', 'at': rounded(q), 'quat': quaternion(base), 'half': [0.85, 4.0, 0.9], 'surface': 'wood'})
        b.hang.append(('lantern_big', o + base @ np.array([side * 3.4, 7.2, 2.6]), yaw))
        b.hang.append(('lantern_big', o + base @ np.array([side * 8.3, 7.9, 3.0]), yaw))
        for d, face in ((2.35, 0),):
            b.point('flag', o + base @ np.array([side * 8.85, 7.7, d]), yaw + face, width=0.9, height=3.4, color='#a5171c', style='banner')
    b.text('PLAZA||PRAÇA', o + base @ np.array([0, 8.08, 2.12]), yaw, 0.62, '#f3e3c0', key=None, glow=0.6, width=6)


def palm(c, at, basis, size, thick=0.16, m=PALE, leaf=BRIGHT):
    b = np.asarray(basis, float)
    o = np.asarray(at, float)
    left, right = [], []
    for i in range(9):
        t = i / 8
        x = math.sin(t * 1.25) * 0.42 - 0.12
        w = lerp(0.13, 0.055, t) * (1.12 if i % 2 else 0.94)
        left.append(((x - w) * size, t * 1.25 * size))
        right.append(((x + w) * size, t * 1.25 * size))
    c.slab(right + left[::-1], thick, m, 0.02, b, o, grain='y')
    top = (math.sin(1.25) * 0.42 - 0.12, 1.25)
    for deg, long in ((172, 0.78), (140, 0.86), (106, 0.72), (72, 0.74), (38, 0.86), (6, 0.8), (-28, 0.6), (208, 0.6)):
        a = math.radians(deg)
        up, down = [], []
        for i in range(8):
            t = i / 7
            droop = -0.42 * t * t * long
            x, y = math.cos(a) * long * t, math.sin(a) * long * t * 0.75 + droop
            w = 0.1 * math.sin(math.pi * min(1, t * 0.9 + 0.1)) + 0.012
            jag = 0.045 if i % 2 else 0.0
            nx, ny = -math.sin(a) * 0.9, math.cos(a)
            up.append(((top[0] + x + nx * (w - jag)) * size, (top[1] + y + ny * (w - jag)) * size))
            down.append(((top[0] + x - nx * (w - jag)) * size, (top[1] + y - ny * (w - jag)) * size))
        c.slab(up + down[::-1], thick * 0.7, leaf, 0.012, b, o + b @ np.array([0, 0, 0.05 + 0.02 * (deg % 5)]))
    for x, y in ((-0.05, 1.18), (0.1, 1.14), (0.02, 1.08)):
        orb(c, o + b @ np.array([(top[0] + x) * size, y * size, 0.1]), 0.075 * size, TIMBER, 7)


def beach_portal(c, b, road, s, outward):
    o, base = frame_at(road, s, outward)
    yaw = road.yaw(s) + (math.pi if outward < 0 else 0)
    collar(c, (o, base), 5.3, SPRING, APEX, 1.4, (ROCK, 'sand_dry')[:1] + (MOSS,), 13, 0.85, 0.3)
    with c.at(o, basis=base):
        for side in (-1, 1):
            for i in range(2):
                c.block((2.3 - i * 0.4, 0.7, 2.2 - i * 0.4), ROCK if i % 2 else MOSS, 0.12, 0.06, (side * 7.0, -0.25 + i * 0.6, 1.5), rotation(i * 0.1), scale=2, bottom=False)
            c.log((side * 7.15, 0.2, 1.5), (side * 6.35, 8.7, 1.4), 0.68, 0.5, 'log_wall', 11, 5, 0.07)
            c.log((side * 8.35, 0.0, 1.9), (side * 6.5, 7.4, 1.75), 0.36, 0.26, 'log_wall', 9, 3, 0.07)
            for y, t in ((2.2, 5), (5.2, 6), (7.5, 8)):
                x = side * lerp(7.15, 6.35, (y - 0.2) / 8.5)
                r = lerp(0.68, 0.5, (y - 0.2) / 8.5)
                wrap = [(r + (0.09 if i % 2 else 0.015), y + i * 0.062) for i in range(t * 2 + 1)]
                c.lathe(wrap, ROPE, 9, (x, 0, 1.5 - 0.1 * y / 8.5))
            horn(c, (side * 9.0, 7.95, 1.5), (side, 0.1, 0), size=1.7, w=0.6, h=0.55, m=PALE)
            orb(c, (side * 7.75, 4.6, 2.15), 0.36, 'planks_red', 9)
            orb(c, (side * 7.55, 3.95, 2.2), 0.29, BRIGHT if side > 0 else 'planks_red', 9)
            c.tube([(side * 6.9, 7.4, 2.1), (side * 7.4, 5.9, 2.2), (side * 7.7, 4.8, 2.15), (side * 7.55, 3.9, 2.2), (side * 7.5, 3.2, 2.15)], 0.035, ROPE, 5, skew=0.7)
        c.log((-9.3, 7.9, 1.5), (9.3, 7.95, 1.5), 0.52, 0.44, 'log_wall', 11, 7, 0.06, bow=0.25)
        c.log((-7.4, 7.0, 1.62), (7.4, 6.98, 1.62), 0.26, 0.24, 'log_wall', 9, 4, 0.06)
        c.rope(sag((-7.0, 7.7, 2.1), (0, 7.55, 2.2), 0.9, 12), 0.11)
        c.rope(sag((0, 7.55, 2.2), (7.0, 7.7, 2.1), 0.9, 12), 0.11)
        for x in (-7.0, 0, 7.0):
            band(c, (x, 7.9 + (0.25 if x == 0 else 0), 1.5), (1, 0, 0), 1.0, 1.0, 0.66, ridges=5)
        for x in np.arange(-5.8, 6.0, 0.98):
            tall = 1.25 + 0.3 * math.cos(x * 0.5) + c.rng.uniform(-0.15, 0.15)
            c.beam((x, 8.35, 1.45), (x + c.rng.uniform(-0.05, 0.05), 8.35 + tall, 1.4), 0.86, 0.13, PALE, 0.03, up=(0, 0, 1), wobble=0.02)
        palm(c, (-0.35, 8.55, 1.75), np.eye(3), 1.85, 0.2)
        turn = rotation(math.pi / 2)
        for side, x0, x1 in ((-1, -9.2, -5.4), (1, 5.4, 9.2)):
            g = []
            for t, y, z in ((0, 9.15, 1.4), (0.3, 8.95, 2.1), (0.7, 8.62, 2.85), (1.0, 8.2, 3.35)):
                g.append([(lerp(x0, x1, j / 6), y + fractal(j, t * 5, 2, 3) * 0.12 - (0.16 if t == 1 and j % 2 else 0), z) for j in range(7)])
            c.sheet(g, 'thatch', uv=[[(lerp(x0, x1, j / 6), -i * 0.8) for j in range(7)] for i in range(4)], flip=True)
            low = [[(x, y - 0.14, z - 0.04) for x, y, z in row] for row in g]
            c.sheet(low, 'thatch', uv=[[(lerp(x0, x1, j / 6), -i * 0.8) for j in range(7)] for i in range(4)])
        del turn
    for side in (-1, 1):
        q = o + base @ np.array([side * 6.95, 3.0, 1.5])
        b.data['colliders'].append({'shape': 'box', 'at': rounded(q), 'quat': quaternion(base), 'half': [0.8, 3.8, 0.8], 'surface': 'wood'})
        b.hang.append(('lantern_big', o + base @ np.array([side * 3.6, 6.72, 1.9]), yaw))
        b.point('flag', o + base @ np.array([side * 8.7, 7.4, 2.05]), yaw, width=0.85, height=2.8, color='#2b6ea8' if side > 0 else '#eab33c', style='banner')
    b.text('PLAZA||PRAÇA', o + base @ np.array([0, 7.02, 1.92]), yaw, 0.5, '#fbf3df', key=None, width=5)


def build(b, net):
    out = []
    for name, thick, seed in (('north', 1.6, 11), ('south', 1.5, 23)):
        road = net[name]
        stretch = road.tunnels[0]
        c = Clay(f'tunel_{name}', seed)
        shell = Shell(b, road, stretch, thick, seed)
        shell.sheet(c)
        shell.lid()
        ribs = lining(c, b, road, shell.a - 0.1, shell.z + 0.1, seed)
        label = 'CHRISTMAS||NATAL' if name == 'north' else 'BEACH||PRAIA'
        hub_portal(c, b, road, shell.a, -1, label, None)
        (natal_portal if name == 'north' else beach_portal)(c, b, road, shell.z, 1)
        for k in (2, len(ribs) - 3):
            b.lamp(road.at(ribs[k] + 1.7, 0, 5.1), '#ffb469', 60, 0.2, real=True, reach=20)
        log(f'tunel {name}: {c.triangles()} triangulos')
        b.data['clear'].append(rounded((*road.xz((shell.a + shell.z) / 2), 13)))
        b.data['clear'].append(rounded((*road.xz(shell.a + 4), 15)))
        b.data['clear'].append(rounded((*road.xz(shell.z - 4), 15)))
        out.append(c)
    return out
