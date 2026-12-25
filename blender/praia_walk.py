from praia_things import *

LIFT = 0.045
HALF = 3.3
OFFSET = 9.15
WEST, EAST = -108.0, 142.0
OPENINGS = [(-94.5, 2.6), (-59.5, 2.4), (-17.0, 2.4), (16.6, 2.8), (PIER_X, 3.4), (BRIDGE_X, 2.7)]
TRACKS = {
    -94.5: [(-94.5, 286.6), (-94.6, 298), (-96.6, 306)],
    -59.5: [(-59.5, 287.2), (-59.6, 295), (-61.2, 304)],
    -17.0: [(-17.0, 287.2), (-17.0, 298), (-15.4, 305)],
    16.6: [(16.6, 287.2), (16.6, 293), (16.7, 298.5), (16.3, 304), (15.2, 308.5)],
}


class Promenade:
    def __init__(self, b):
        self.b = b
        s0, s1 = b.road.at_x(WEST), b.road.at_x(EAST)
        self.line = Line([b.road.flat(s, OFFSET) for s in np.arange(s0, s1 + 0.5, 1.5)])

    def y(self, x, z):
        return self.b.ground(x, z) + LIFT

    def place(self, x, u=0.0, lift=0.0):
        s = self.line.at_x(x)
        px, pz = self.line.flat(s, u)
        return (px, self.y(px, pz) + lift, pz), self.line.yaw(s)

    def open_at(self, x, margin=0.0):
        return any(abs(x - c) < h + margin for c, h in OPENINGS)

    def floor(self, c):
        ss = np.linspace(0, self.line.length, int(self.line.length / 2.5) + 1)
        us = [-HALF, -1.1, 1.1, HALF]
        rows, uvs, dark = [], [], []
        for s in ss:
            row = []
            for u in us:
                x, z = self.line.flat(s, u)
                row.append((x, self.y(x, z), z))
            rows.append(row)
            uvs.append([(s, 3.0 - u * 0.91) for u in us])
            wear = 0.05 + 0.1 * fractal(s, 0, 14, 3)
            dark.append([0.16, wear, wear, 0.16])
        c.sheet(np.array(rows), 'mosaic_wave', np.array(uvs), flip=False, dark=np.array(dark))

    def plaza(self, c, center, r, seed, medal=True):
        x0, z0 = center
        n = 48
        y = max(self.y(x0 + math.cos(a) * r * 0.8, z0 + math.sin(a) * r * 0.8) for a in np.linspace(0, TAU, 9)) + 0.004
        waves = round(TAU * r * 0.72 / 6)
        rings = [r, r * 0.8, r * 0.6, r * 0.42]
        g = [[(x0 + math.cos(TAU * j / n) * q, y, z0 + math.sin(TAU * j / n) * q) for j in range(n + 1)] for q in rings]
        uv = [[(waves * 6 * j / n, q * 0.95) for j in range(n + 1)] for q in rings]
        c.sheet(np.array(g), 'mosaic_wave', np.array(uv), flip=True)
        inner = rings[-1]
        with c.at((x0, y - 0.02, z0)):
            c.lathe([(inner + 0.16, 0.0), (inner + 0.16, 0.024), (inner - 0.02, 0.028), (inner - 0.02, 0.01)], 'concrete_light', 36)
            c.fan([(math.cos(-TAU * j / 36) * inner, 0.02, math.sin(-TAU * j / 36) * inner) for j in range(36)], 'matte_black')
        blocks = 40
        for j in range(blocks):
            a = TAU * (j + 0.5) / blocks
            low = self.b.ground(x0 + math.cos(a) * (r + 0.7), z0 + math.sin(a) * (r + 0.7))
            deep = max(0.35, y - low + 0.35)
            c.stone((TAU * r / blocks - 0.02, deep + 0.1, 0.42), 'concrete_light', 0.035, 0.008, (x0 + math.cos(a) * (r + 0.17), y + 0.06 - deep / 2, z0 + math.sin(a) * (r + 0.17)), rotation(-a + math.pi / 2), dark=c.rng.uniform(0, 0.25))
        if medal:
            self.b.add(self.sign(x0, y + 0.012, z0, inner * 1.05), slice=0, shadow=False)
        self.b.collider('cylinder', (x0, y - 0.25, z0), radius=round(r + 0.3, 2), height=0.5, surface='stone')
        return y

    def sign(self, x, y, z, size):
        o = text('{.}', size, 0.02, (0, 0, 0), 'matte_white', bevel=0.0)
        o.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))
        o.location = P(x, y, z + size * 0.34)
        return o

    def kerb(self, c, side):
        s, end = 0.0, self.line.length
        r = c.rng
        while s < end - 0.2:
            l = min(r.uniform(0.9, 1.35), end - s)
            u = side * (HALF + 0.16)
            x, z = self.line.flat(s + l / 2, u)
            yaw = self.line.yaw(s + l / 2)
            gate = side > 0 and self.open_at(x) or side < 0 and self.open_at(x, 0.4)
            h = 0.02 if gate else 0.12 + r.uniform(-0.008, 0.01)
            y = self.y(x, z)
            deep = 0.3
            c.stone((0.33, h + deep, l - 0.018), 'concrete_light', 0.03 if not gate else 0.012, 0.006, (x, y + (h - deep) / 2, z), rotation(yaw), ends=False, dark=r.uniform(0, 0.28))
            s += l

    def solids(self):
        b, line = self.b, self.line
        n = 9
        for i in range(n):
            s0, s1 = line.length * i / n, line.length * (i + 1) / n
            (xa, za), (xb, zb) = line.flat(s0), line.flat(s1)
            ya, yb = self.y(xa, za), self.y(xb, zb)
            l = math.hypot(xb - xa, zb - za)
            b.collider('box', ((xa + xb) / 2, (ya + yb) / 2 - 0.2, (za + zb) / 2), half=(HALF + 0.1, 0.2, l / 2 + 0.05), yaw=heading(xb - xa, zb - za), pitch=math.atan2(yb - ya, l), surface='stone')

    def tracks(self, c):
        for points in TRACKS.values():
            track(self.b, c, points, 3.5, 0.52)

    def gates(self, c):
        for x, half in OPENINGS[:3]:
            for side in (-1, 1):
                (px, y, pz), yaw = self.place(x + side * (half + 0.35), HALF + 0.35)
                post(c, (px, y, pz), 1.5, 0.34, 'knob', TIMBER, 0.34, True, MOSS, 0.86)

    def dress(self):
        b = self.b
        b.model('poste', lamp_post, solids=[{'shape': 'cylinder', 'at': (0, 1.2, 0), 'radius': 0.3, 'height': 2.4, 'surface': 'wood'}], seed=3)
        b.model('lanterna', lambda c: lantern(c, (0, 0, 0), 1.25, chain=0.16), seed=4)
        b.model('banco', bench, reach=210, seed=5)
        b.body('banco', 125, 'wood', [{'shape': 'box', 'at': (0, 0.25, 0.0), 'half': (1.1, 0.25, 0.3)}, {'shape': 'box', 'at': (0, 0.75, -0.26), 'half': (1.1, 0.24, 0.07)}], friction=0.8, sink=0.45)
        b.model('canteiro', planter, solids=[{'shape': 'box', 'at': (0, 0.4, 0), 'half': (0.95, 0.4, 0.95), 'surface': 'wood'}], seed=6)
        b.model('lixeira', bin_, reach=160, seed=7)
        b.body('lixeira', 16, 'wood', [{'shape': 'cylinder', 'at': (0, 0.5, 0), 'radius': 0.33, 'height': 1.0}], friction=0.7, sink=0.4)
        b.model('bicicletario', bike_rack, reach=150, seed=8)
        b.model('bicicleta', bicycle, reach=130, seed=9)
        b.model('bicicleta_b', lambda c: bicycle(c, 'paint_white'), reach=130, seed=10)
        wheel = {'shape': 'box', 'at': (0, 0.52, 0), 'half': (0.07, 0.5, 0.82)}
        for name in ('bicicleta', 'bicicleta_b'):
            b.body(name, 14, 'metal', [wheel], friction=0.6)
        b.model('ducha', shower, solids=[{'shape': 'cylinder', 'at': (0, 1.2, 0), 'radius': 0.2, 'height': 2.4, 'surface': 'wood'}], reach=170, seed=12)
        b.model('bebedouro', fountain_post, solids=[{'shape': 'cylinder', 'at': (0, 0.5, 0), 'radius': 0.42, 'height': 1.0}], reach=130, seed=13)
        lamps = [-104, -84, -70, -50, -30, -6, 8.5, 36, 54, 88, 100, 126, 138]
        for i, x in enumerate(lamps):
            at, yaw = self.place(x, -HALF + 0.32)
            b.place('poste', at, yaw + math.pi / 2, 1.0, b.rng.uniform(0.9, 1.08))
            hook = rotation(yaw + math.pi / 2) @ np.array(HOOK) + np.array(at)
            b.place('lanterna', tuple(hook), yaw, 1.0)
        b.mover('lanternas do calcadao', ['lanterna'], 'swing', angle=0.11, period=3.1)
        beds = [-101, -88, -76, -52, -38, -26, -8, 26.4, 40, 58, 84, 96, 122, 134]
        for i, x in enumerate(beds):
            at, yaw = self.place(x, HALF - 1.05)
            b.place('canteiro', at, yaw + b.rng.choice((0, math.pi / 2)), 1.0, b.rng.uniform(0.9, 1.1))
            green(b, at, i, 'agave' if x == 26.4 else None)
        seats = [-98, -91, -73, -49, -35, -23, -12.6, 24.0, 44, 61, 87.5, 118.5, 130.5, 104]
        for x in seats:
            at, yaw = self.place(x, HALF - 0.55)
            b.loose('banco', (at[0], at[1] + 0.004, at[2]), yaw + math.pi / 2, 1.0, b.rng.uniform(0.9, 1.08))
        for x in (-80, -45, -11, 33, 60, 92, 124):
            at, yaw = self.place(x, -HALF + 0.42)
            b.loose('lixeira', (at[0], at[1] + 0.004, at[2]), b.rng.uniform(0, TAU))
        for x, kinds in ((-33.5, 'bab'), (47.5, 'abba')):
            at, yaw = self.place(x, -HALF + 0.75)
            b.place('bicicletario', at, yaw + math.pi / 2)
            for k, kind in enumerate(kinds):
                bike, _ = self.place(x + (k - (len(kinds) - 1) / 2) * 0.72, -HALF + 0.95)
                b.loose('bicicleta' if kind == 'a' else 'bicicleta_b', bike, yaw + math.pi / 2 + b.rng.uniform(-0.05, 0.05), 1.0)
        for x in (-63.8, -21.0, 25.4):
            at, yaw = self.place(x, HALF + 0.95)
            b.place('ducha', (at[0], b.ground(at[0], at[2]) + 0.02, at[2]), yaw + math.pi / 2)
        for x in (-66.5, 34.0, 82.5):
            at, yaw = self.place(x, HALF - 0.6)
            b.place('bebedouro', at, yaw)
            b.point('fountain', (at[0], at[1] + 1.02, at[2]), 0, height=0.28, radius=0.2, basin=0.12)


def track(b, c, points, width=3.5, step=0.52, m=PALE, lift=0.035, sides=True):
    path = smooth([(x, 0, z) for x, z in points], 0.2)
    path = resample([(p[0], 0, p[2]) for p in path], step)
    edges = [[], []]
    for i in range(len(path) - 1):
        x, z = (path[i][0] + path[i + 1][0]) / 2, (path[i][2] + path[i + 1][2]) / 2
        d = unit(path[i + 1] - path[i])
        side = np.array([-d[2], 0, d[0]])
        w = width * c.rng.uniform(0.94, 1.03)
        turn = c.rng.uniform(-0.03, 0.03)
        along = d * math.cos(turn) + side * math.sin(turn)
        across = side * math.cos(turn) - d * math.sin(turn)
        ends = []
        for s in (-1, 1):
            q = np.array([x, 0, z]) + across * s * w / 2
            q[1] = b.ground(q[0], q[2]) + lift
            ends.append(q)
        h0, h1 = b.ground(x - along[0] * 0.3, z - along[2] * 0.3), b.ground(x + along[0] * 0.3, z + along[2] * 0.3)
        rise = np.array([along[0], (h1 - h0) / 0.6, along[2]])
        slim(c, ends[0], ends[1], rise, step * c.rng.uniform(0.78, 0.86), m, 0.03, c.rng.uniform(0, 0.26))
        for k in (0, 1):
            edges[k].append(ends[k])
    if sides:
        for k in (0, 1):
            c.tube([p + (0, 0.05, 0) for p in edges[k][::2]], 0.07, ROPE, 6, skew=0.7)


def slim(c, a, b_, along, width, m=PALE, bevel=0.02, dark=0.0):
    a, b_ = np.asarray(a, float), np.asarray(b_, float)
    f, s = unit(b_ - a), unit(along)
    up = unit(np.cross(f, s))
    if up[1] < 0:
        up = -up
    s = np.cross(up, f)
    h, l = width / 2, float(np.linalg.norm(b_ - a))
    ring = lambda p: [p - s * h - up * bevel * 2.2, p - s * (h - bevel), p + s * (h - bevel), p + s * h - up * bevel * 2.2]
    uv = c.grain(m, width)
    across = (0, bevel, width - bevel, width)
    faces = [(j, j + 4, j + 5, j + 1) for j in range(3)]
    uvs = [[uv(0, across[j]), uv(l, across[j]), uv(l, across[j + 1]), uv(0, across[j + 1])] for j in range(3)]
    verts = np.array(ring(a) + ring(b_))
    if np.cross(verts[5] - verts[1], verts[6] - verts[1]) @ up < 0:
        faces, uvs = [q[::-1] for q in faces], [t[::-1] for t in uvs]
    c.emit(verts, faces, uvs, m, dark)


def plank(c, a, b_, along, width, m=PALE, thick=0.07, bevel=0.014, dark=0.0):
    a, b_ = np.asarray(a, float), np.asarray(b_, float)
    f = unit(b_ - a)
    s = unit(along)
    up = unit(np.cross(f, s))
    if up[1] < 0:
        up = -up
    s = np.cross(up, f)
    h = width / 2
    l = float(np.linalg.norm(b_ - a))
    ring = lambda p, e: [p - s * h - up * thick, p - s * h - up * bevel, p - s * (h - bevel), p + s * (h - bevel), p + s * h - up * bevel, p + s * h - up * thick]
    r0, r1 = ring(a, 0), ring(b_, 0)
    verts = np.array(r0 + r1)
    uv = c.grain(m, width)
    faces, uvs = [], []
    across = [0, thick - bevel, thick, thick + width, thick + width + bevel, 2 * thick + width]
    for j in range(5):
        q = (j, j + 1, j + 7, j + 6)
        t = [(0, across[j]), (0, across[j + 1]), (l, across[j + 1]), (l, across[j])]
        faces.append(q)
        uvs.append([uv(x, min(width, max(0, y - thick))) for x, y in t])
    caps = [(0, 5, 4, 3, 2, 1), (6, 7, 8, 9, 10, 11)]
    n = np.cross(verts[1] - verts[0], verts[7] - verts[0])
    if np.dot(n, -s) < 0:
        faces = [q[::-1] for q in faces]
        uvs = [t[::-1] for t in uvs]
        caps = [q[::-1] for q in caps]
    c.emit(verts, faces, uvs, m, dark)
    c.emit(verts, caps, [[uv((verts[i] - verts[q[0]]) @ s, (verts[i] - verts[q[0]]) @ up) for i in q] for q in caps], m, min(0.9, dark + 0.1))


HOOK = (0.0, 3.62, 1.02)


def lamp_post(c):
    h = 4.1
    for i in range(5):
        a = TAU * i / 5 + 0.3
        c.stone((0.34, 0.5, 0.26), MOSS if i % 2 else ROCK, 0.05, 0.03, (math.cos(a) * 0.25, 0.1, math.sin(a) * 0.25), rotation(-a + math.pi / 2))
    carve(c, (0, 0, 0), [(-0.3, 0.38), (0.35, 0.36), (0.42, 0.29), (1.5, 0.27), (1.55, 0.33), (1.7, 0.33), (1.75, 0.27)], TIMBER)
    carve(c, (0, 1.72, 0), [(0, 0.25), (1.4, 0.215)], TIMBER, spin=1.5, caps=(False, False))
    carve(c, (0, 3.08, 0), [(0, 0.27), (0.05, 0.31), (0.2, 0.31), (0.26, 0.24), (0.8, 0.22), (0.86, 0.3), (1.0, 0.32), (1.12, 0.24), (1.26, 0.06)], TIMBER)
    for y in (0.5, 1.5, 3.12):
        carve(c, (0, y, 0), [(0, 0.34 if y < 1 else 0.36 if y < 3 else 0.33), (0.045, 0.34 if y < 1 else 0.36 if y < 3 else 0.33)], IRON, caps=(True, True))
    path = [(0, 3.3, 0.05), (0, 3.72, 0.34), (0, 3.98, 0.68), (0, 3.96, 1.0), (0, 3.78, 1.13)]
    path = smooth(path, 0.12)
    c.path_beam(path, 0.13, 0.17, TIMBER, 0.03, up=(1, 0, 0), width_at=lambda t: 1 - 0.3 * t)
    horn(c, path[-1], unit(path[-1] - path[-2]), (0, 0, -1), 0.44, 0.115, 0.13, TIMBER, 400, 13)
    brace(c, (0, 2.62, 0.1), (0, 3.66, 0.52), 0.09, 0.35, TIMBER, 5, up=(0, 0.4, -1))
    c.lashing((0, 3.5, 0.16), (0, 0.8, 0.6), 0.2, 0.24, 4, 0.022, up=(1, 0, 0))
    c.tube([(0, 3.94, 1.02), (0, 3.62, 1.02)], 0.014, IRON, 4)


def bin_(c):
    barrel(c, 0.3, 0.82, PALE, IRON, 12, INKED)
    c.lathe([(0.3, 0.84), (0.36, 0.86), (0.33, 0.95), (0.16, 1.05), (0.07, 1.07), (0.08, 1.13), (0.0, 1.17)], TIMBER, 10)


INKED = 'matte_black'


def planter(c):
    s = 0.92
    for i in range(4):
        with c.at((0, 0, 0), yaw=i * math.pi / 2):
            for k in range(3):
                y = 0.18 + k * 0.23
                c.beam((-s + 0.1, y, s - 0.06), (s - 0.1, y, s - 0.06), 0.1, 0.215, PALE, 0.02, ends=False, dark=c.rng.uniform(0, 0.18))
            c.beam((-s, 0.8, s - 0.05), (s, 0.8, s - 0.05), 0.2, 0.075, TIMBER, 0.02)
            c.stone((s * 1.3, 0.14, 0.2), 'concrete_light', 0.03, 0.01, (0, 0.03, s - 0.04))
            with c.at((s - 0.05, 0, s - 0.05)):
                carve(c, (0, 0, 0), [(-0.1, 0.25), (0.86, 0.23), (0.9, 0.17), (0.95, 0.17), (0.99, 0.25), (1.08, 0.25), (1.17, 0.06)], TIMBER)
            c.lashing((s - 0.05, 0.42, s - 0.05), (0, 1, 0.001), 0.24, 0.24, 4, 0.02, up=(0, 0, 1))
    c.patch([(-s + 0.1, 0.72, s - 0.1), (s - 0.1, 0.72, s - 0.1), (s - 0.1, 0.72, -s + 0.1), (-s + 0.1, 0.72, -s + 0.1)], 'sand_dry')


def green(b, at, i, only=None):
    x, y, z = at
    top = y + 0.68
    r = b.rng
    kinds = ('palm_c', 'banana_plant', 'agave', 'palm_c')
    kind = only or kinds[i % 4]
    scale = {'palm_c': 0.6, 'banana_plant': 0.85, 'agave': 1.25}[kind] * r.uniform(0.92, 1.1)
    b.plant(kind, x, z, None, scale, 1.0, top)
    for k in range(7):
        a = TAU * k / 7 + r.uniform(-0.3, 0.3)
        q = r.uniform(0.42, 0.66)
        b.plant(('flower_white', 'flower_yellow', 'flower_white', 'flower_pink', 'fern')[(i + k) % 5], x + math.cos(a) * q, z + math.sin(a) * q, None, r.uniform(0.85, 1.25) * (0.7 if (i + k) % 5 == 4 else 1), 1.0, top)


def bike_rack(c):
    for i in range(5):
        x = (i - 2) * 0.72
        c.path_beam(smooth([(x, -0.05, 0.4), (x, 0.55, 0.38), (x, 0.8, 0.12), (x, 0.55, -0.14), (x, -0.05, -0.16)], 0.16), 0.07, 0.07, TIMBER, 0.014, up=(1, 0, 0))
    c.beam((-1.75, 0.06, 0.4), (1.75, 0.06, 0.4), 0.1, 0.1, TIMBER, 0.02)
    c.beam((-1.75, 0.06, -0.16), (1.75, 0.06, -0.16), 0.1, 0.1, TIMBER, 0.02)


def bicycle(c, m='paint_red'):
    for z in (-0.52, 0.52):
        ring = [(0, 0.33 + math.cos(a) * 0.31, z + math.sin(a) * 0.31) for a in np.linspace(0, TAU, 17)[:-1]]
        c.tube(ring, 0.026, 'rubber', 5, closed=True)
        for k in range(4):
            a = math.pi * k / 4
            c.beam((0, 0.33 + math.cos(a) * 0.3, z + math.sin(a) * 0.3), (0, 0.33 - math.cos(a) * 0.3, z - math.sin(a) * 0.3), 0.007, 0.007, 'metal_brushed', 0.0, ends=False)
        c.tube(arc((0, 0.33, z), 0.36, 0.35, 2.4, 6, 'yz'), 0.016, m, 4)
    crank, seat, head_ = (0, 0.3, 0.06), (0, 0.78, 0.22), (0, 0.8, -0.34)
    for p, q in ((crank, seat), (seat, head_), (crank, (0, 0.7, -0.36)), (crank, (0, 0.33, 0.52)), (seat, (0, 0.33, 0.52)), ((0, 0.95, -0.31), (0, 0.33, -0.52))):
        c.tube([p, q], 0.019, m, 5)
    c.tube([(0, 0.78, 0.22), (0, 0.9, 0.25)], 0.013, 'metal_brushed', 5)
    c.path_beam([(0, 0.92, 0.38), (0, 0.93, 0.24), (0, 0.92, 0.1)], 0.13, 0.05, 'matte_black', 0.018, width_at=lambda t: 1.25 - 0.8 * t)
    c.tube([(-0.28, 0.98, -0.16), (-0.24, 1.02, -0.29), (0, 0.97, -0.33), (0.24, 1.02, -0.29), (0.28, 0.98, -0.16)], 0.014, 'metal_brushed', 5)
    c.lathe([(0.12, 0.62), (0.15, 0.82), (0.155, 0.83), (0.14, 0.82), (0.11, 0.64)], ROPE, 8, (0, 0, -0.62))


def shower(c):
    c.lathe([(0.75, -0.1), (0.75, 0.05), (0.7, 0.09), (0.55, 0.05), (0.0, 0.03)], 'concrete_light', 14)
    post(c, (0, 0.03, -0.42), 2.5, 0.24, 'spire', TIMBER, 0.0, True)
    path = smooth([(0, 2.15, -0.38), (0, 2.5, -0.2), (0, 2.52, 0.05), (0, 2.34, 0.1)], 0.1)
    c.path_beam(path, 0.08, 0.1, TIMBER, 0.02, up=(1, 0, 0))
    c.lathe([(0.17, 2.18), (0.18, 2.22), (0.06, 2.33), (0.03, 2.36)], 'metal_gold', 12, (0, 0, 0.1))
    c.tube([(0.1, 0.1, -0.3), (0.1, 1.2, -0.3)], 0.018, 'metal_gold', 5)
    disc(c, (0.0, 1.1, -0.29), (0, 0, 1), 0.07, 'metal_gold', 8, 0.04)


def fountain_post(c):
    c.lathe([(0.34, -0.1), (0.34, 0.12), (0.26, 0.18), (0.2, 0.3), (0.19, 0.7), (0.28, 0.8), (0.4, 0.88), (0.43, 0.98), (0.4, 1.02), (0.33, 1.0), (0.26, 0.92), (0.0, 0.9)], 'granite_rough', 14)
    for i in range(6):
        a = TAU * i / 6
        c.stone((0.1, 0.36, 0.07), 'concrete_light', 0.02, 0.0, (math.cos(a) * 0.2, 0.5, math.sin(a) * 0.2), rotation(-a + math.pi / 2))
    c.lathe([(0.03, 0.9), (0.025, 1.0), (0.04, 1.03), (0.0, 1.06)], 'metal_gold', 8)


def mow(b, p, q, half, over=0.5):
    dx, dz = q[0] - p[0], q[1] - p[1]
    b.data.setdefault('mown', []).append([round(v, 2) for v in ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, math.hypot(dx, dz) / 2 + over, half, -math.atan2(dz, dx))])


def lawn(b, w):
    n = 28
    spots = [w.line.flat(w.line.length * i / n) for i in range(n + 1)]
    for p, q in zip(spots[:-1], spots[1:]):
        mow(b, p, q, HALF + 0.6)
    for (x, z), r in ((w.line.flat(-2.5), 6.9), (w.line.flat(w.line.length + 2.5), 6.1)):
        for turn in (0.0, math.pi / 4):
            c, s = math.cos(turn) * r * 0.78, math.sin(turn) * r * 0.78
            mow(b, (x - c, z - s), (x + c, z + s), r * 0.78, 0.0)
    for points in TRACKS.values():
        for p, q in zip(points[:-1], points[1:]):
            mow(b, p, q, 2.0)
    b.data['mown'] += [[x, z, hx, hz, 0] for x, z, hx, hz in ((48, 292.5, 5.5, 6.1), (-46.5, 293.9, 6.3, 5.0), (-46.5, 288.0, 2.3, 1.8), (-6.7, 293.9, 5.6, 4.8), (-6.7, 288.0, 2.3, 1.8), (94.5, 292.8, 5.7, 6.5), (94.5, 302, 2.2, 3.8), (-103.4, 291.3, 4.5, 5.0), (-70, 303, 5.4, 3.8), (71.25, 291, 4.4, 5.0), (113, 290.5, 3.4, 4.4))]


def build(b):
    w = Promenade(b)
    ground = b.clay('calcadao', 1, shadow=False)
    w.floor(ground)
    y_w = w.plaza(ground, w.line.flat(-2.5), 6.4, 1)
    y_e = w.plaza(ground, w.line.flat(w.line.length + 2.5), 5.6, 2)
    del y_w, y_e
    edge = b.clay('guias', 2)
    w.kerb(edge, -1)
    w.kerb(edge, 1)
    wood = b.clay('esteiras', 3)
    w.tracks(wood)
    w.gates(wood)
    w.solids()
    w.dress()
    lawn(b, w)
    return w
