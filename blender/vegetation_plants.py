import math
import numpy as np
from vegetation_mesh import LAYOUT, UP, Plant, bezier, normal, polar, rotate
from vegetation_trees import GOLDEN, along, atlas_rect


def inner_rect(name, x0, y0, x1, y1):
    r = LAYOUT[name]['rect']
    return (r[0] + (r[2] - r[0]) * x0, r[1] + (r[3] - r[1]) * y0, r[0] + (r[2] - r[0]) * x1, r[1] + (r[3] - r[1]) * y1, False)


class Palm:
    def __init__(self, seed, H, lean, fronds=25, L=4.5, coconuts=8, thick=0.135, bend=0.4):
        self.seed, self.H, self.L, self.thick, self.coconuts = seed, H, L, thick, coconuts
        rng = np.random.default_rng(seed)
        yaw = rng.uniform(0, 6.28)
        out = polar(yaw)
        side = polar(yaw + math.pi / 2)
        a = np.array([0, -0.35, 0]) - out * 0.12
        self.path = bezier(a, out * lean * bend + UP * H * 0.3, out * lean * 0.92 + side * lean * 0.12 + UP * H * 0.66, out * lean + side * lean * 0.18 + UP * H, np.linspace(0, 1, 17))
        self.top = self.path[-1]
        self.tilt = normal(self.path[-1] - self.path[-3])
        self.fronds = []
        for i in range(fronds):
            age = (i + 0.5) / fronds
            self.fronds.append((i * GOLDEN + rng.normal(0, 0.16), age, L * (0.66 + 0.42 * math.sin(math.pi * min(1, 0.18 + age * 0.72))) * rng.uniform(0.92, 1.07), rng.random()))

    def frond(self, plant, yaw, age, L, dice, lod):
        rng = plant.rng
        out = polar(yaw)
        pitch = 1.36 - 1.72 * age ** 0.92 + rng.normal(0, 0.06)
        droop = 0.62 + 0.62 * math.sin(math.pi * min(1, 0.25 + age * 0.75)) + rng.normal(0, 0.08)
        stations = 9 if lod == 0 else 5
        across = np.cross(out, UP)
        sway = rng.normal(0, 0.1)
        pts, tans = [self.top + self.tilt * 0.05 + out * 0.1], []
        angle = pitch
        for i in range(stations):
            s = i / (stations - 1)
            angle = pitch - droop * s ** 1.35
            d = out * math.cos(angle) + UP * math.sin(angle) + across * sway * s
            tans.append(normal(d))
            if i < stations - 1:
                pts.append(pts[-1] + tans[-1] * L / (stations - 1))
        pts, tans = np.array(pts), np.array(tans)
        name = 'palm_a' if age < 0.8 or dice > 0.6 else 'palm_b'
        rib = inner_rect('banana_a', 0.492, 0.35, 0.512, 0.9)
        r = np.linspace(0.034, 0.005, stations)
        if lod == 0:
            plant.tube(pts, r, 3, None, part=plant.leaf, rect=rib, phase=dice)
        else:
            plant.tube(pts[[0, 2, 4]], r[[0, 2, 4]] * 1.2, 3, None, part=plant.leaf, rect=rib, phase=dice)
        at = lambda s: (np.array([np.interp(s, np.linspace(0, 1, stations), pts[:, k]) for k in range(3)]), normal(np.array([np.interp(s, np.linspace(0, 1, stations), tans[:, k]) for k in range(3)])))
        groups = 13 if lod == 0 else 6
        x0, y0, x1, y1 = LAYOUT[name]['rect']
        rise = 0.42 - 1.15 * age
        for flank in (-1, 1):
            for g in range(groups):
                sa, sb = 0.17 + 0.83 * g / groups, 0.17 + 0.83 * (g + 1.12) / groups
                sb = min(sb, 1.0)
                mid = (sa + sb) / 2
                pa, ta = at(sa)
                pb, tb = at(sb)
                length = 0.92 * (0.42 + 0.58 * math.sin(math.pi * min(1, 0.2 + mid * 0.72))) * (1 - 0.35 * max(0, mid - 0.7) / 0.3) * rng.uniform(0.9, 1.08)
                sweep = 0.5 + 0.62 * mid ** 2
                window = min(0.94, (sb - sa) * L / LAYOUT[name]['size'][0])
                off = rng.uniform(0, max(0.0, 1 - window))
                ua, ub = x0 + (x1 - x0) * off, x0 + (x1 - x0) * (off + window)
                lift = rise + rng.normal(0, 0.14) + 0.25 * (1 - mid)
                sag = 0.55 + 0.75 * age + rng.normal(0, 0.14)
                base = plant.leaf.count
                P, N, UV, C = [], [], [], []
                rows = 3 if lod == 0 else 2
                for p, t, u in ((pa, ta, ua), (pb, tb, ub)):
                    side = normal(np.cross(t, UP)) * flank
                    up = np.cross(side, t) * flank
                    up = up if up[1] > 0 else -up
                    q = p
                    for k in range(rows):
                        v = k / (rows - 1)
                        if k:
                            e = lift - sag * (k - 0.35) / (rows - 1)
                            d = normal(side * math.cos(sweep) * math.cos(e) + t * math.sin(sweep) + up * math.sin(e))
                            q = q + d * length / (rows - 1)
                        P.append(q)
                        N.append(normal(up + side * 0.35 * v))
                        UV.append((u, y1 - (y1 - y0) * (0.006 + 0.99 * v)))
                        C.append((dice, 0.15 + 0.35 * mid + 0.5 * v, 0))
                I = []
                for k in range(rows - 1):
                    a, b, c, d_ = k, k + 1, rows + k, rows + k + 1
                    I += [(a, c, b), (b, c, d_)]
                plant.leaf.add(P, N, UV, C, I)

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        n = len(self.path)
        t = np.linspace(0, 1, n)
        radii = self.thick * (1 - 0.34 * t)
        flare = 0.95 * np.exp(-np.clip(self.path[:, 1] + 0.05, 0, None) / 0.3)
        if lod == 0:
            plant.tube(self.path, radii, 9, 'palm', tile=0.85, flare=flare, roots=9)
            top = self.path[-1]
            plant.tube([top - self.tilt * 0.45, top - self.tilt * 0.05, top + self.tilt * 0.4], [self.thick * 0.72, self.thick * 1.12, 0.05], 7, None, part=plant.leaf, rect=inner_rect('fibre', 0.02, 0.02, 0.98, 0.98))
        else:
            sub = [0, 5, 10, 16]
            plant.tube(self.path[sub], radii[sub] * 1.1, 4, None, part=plant.leaf, rect=atlas_rect('strip_palm', True), lit=0.66)
        for yaw, age, L, dice in self.fronds:
            if lod == 1 and dice < 0.12:
                continue
            self.frond(plant, yaw, age, L, dice, lod)
        for i in range(self.coconuts if lod == 0 else 3):
            a = i * 2.2 + rng.normal(0, 0.3)
            c = self.top + polar(a) * rng.uniform(0.2, 0.32) - UP * rng.uniform(0.08, 0.34)
            self.coconut(plant, c, 0.125 * rng.uniform(0.85, 1.1) * (1 if lod == 0 else 1.5), 6 if lod == 0 else 4, 4 if lod == 0 else 2)
        return plant

    def coconut(self, plant, center, radius, seg, rings):
        x0, y0, x1, y1, _ = inner_rect('coconut', 0.04, 0.04, 0.96, 0.96)
        P, N, UV, C, I = [], [], [], [], []
        for i in range(rings + 1):
            v = i / rings
            for k in range(seg + 1):
                a = 2 * math.pi * k / seg
                d = np.array([math.sin(math.pi * v) * math.cos(a), math.cos(math.pi * v) * 1.22, math.sin(math.pi * v) * math.sin(a)])
                P.append(center + d * radius)
                N.append(normal(d))
                UV.append((x0 + (x1 - x0) * k / seg, y0 + (y1 - y0) * v))
                C.append((0.5, 0.05, 0))
        for i in range(rings):
            for k in range(seg):
                a, b = i * (seg + 1) + k, (i + 1) * (seg + 1) + k
                if i:
                    I.append((a, a + 1, b))
                if i < rings - 1:
                    I.append((b, a + 1, b + 1))
        plant.leaf.add(P, N, UV, C, I)

    def normals(self, P, N, bent):
        out = normal(P - (self.top - UP * 1.6))
        return normal(N * 0.75 + out * 0.35 + bent * 0.4 + UP * 0.15)


class Banana:
    def __init__(self, seed, H=3.4):
        self.seed, self.H = seed, H
        rng = np.random.default_rng(seed)
        self.leaves = [(i * GOLDEN + rng.normal(0, 0.25), (i + 0.5) / 10, rng.random()) for i in range(10)]
        self.top = np.array([rng.normal(0, 0.06), 1.75, rng.normal(0, 0.06)])

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        rib = inner_rect('banana_a', 0.485, 0.55, 0.52, 0.98)
        path = np.array([[0, -0.2, 0], [0.0, 0.5, 0.0], self.top * np.array([0.7, 0.68, 0.7]), self.top])
        plant.tube(path, [0.14, 0.12, 0.095, 0.06], 7 if lod == 0 else 4, None, part=plant.leaf, rect=rib)
        for yaw, age, dice in self.leaves:
            out = polar(yaw)
            pitch = 1.38 - 1.05 * age
            root = self.top - UP * 0.35 * age + out * 0.03
            L = (1.55 + 0.75 * math.sin(math.pi * min(1, 0.3 + 0.6 * age))) * rng.uniform(0.9, 1.1)
            plant.strip('banana_a' if dice < 0.55 else 'banana_b', root, polar(yaw, pitch), normal(UP - out * 0.2), L * 1.12, width=1.0, segs=6 if lod == 0 else 3, cols=3, fold=-0.36 + 0.5 * age, droop=1.25 + 0.75 * age, twist=rng.normal(0, 0.35), phase=dice, mirror=rng.random() < 0.5, flutter=(0.05, 0.9))
        return plant

    def normals(self, P, N, bent):
        return normal(N * 0.9 + normal(P - self.top + UP) * 0.35 + UP * 0.2)


class Agave:
    def __init__(self, seed, size=0.95, leaves=30):
        self.seed, self.H, self.leaves = seed, size, leaves

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        count = self.leaves if lod == 0 else 15
        for i in range(count):
            t = (i + 0.5) / count
            yaw = i * GOLDEN
            pitch = 1.42 - 1.24 * t ** 0.8 + rng.normal(0, 0.05)
            L = self.H * (0.62 + 0.42 * math.sin(math.pi * (0.25 + 0.6 * t))) * rng.uniform(0.92, 1.06)
            out = polar(yaw)
            plant.strip('agave', out * 0.05 + UP * 0.03, polar(yaw, pitch), normal(UP - out * 0.3), L, width=0.92 if lod == 0 else 1.2, segs=4 if lod == 0 else 2, cols=3, fold=-0.62, droop=-0.18 + 0.3 * t, lift=0.12, phase=0.5, flutter=(0, 0.06))
        return plant

    def normals(self, P, N, bent):
        return normal(N * 0.9 + bent * 0.4)


class Fern:
    def __init__(self, seed, L=0.95, fronds=26):
        self.seed, self.H, self.L, self.fronds = seed, L * 0.75, L, fronds

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        for i in range(self.fronds):
            t = (i + 0.5) / self.fronds
            yaw, pitch = i * GOLDEN + rng.normal(0, 0.15), 1.32 - 0.92 * t + rng.normal(0, 0.06)
            name = 'fern_a' if rng.random() < 0.5 else 'fern_b'
            length, twist, phase, mirror = self.L * rng.uniform(0.74, 1.08), rng.normal(0, 0.3), rng.random(), rng.random() < 0.5
            if lod and i % 4 == 3:
                continue
            out = polar(yaw)
            plant.strip(name, out * 0.03, polar(yaw, pitch), normal(UP - out * 0.3), length, width=1.3 if lod == 0 else 1.65, segs=4 if lod == 0 else 3, cols=3, fold=0.42, droop=1.2 + 0.4 * t, twist=twist, phase=phase, mirror=mirror, flutter=(0.05, 0.9))
        return plant

    def normals(self, P, N, bent):
        return normal(N * 0.6 + UP * 0.6 + normal(P + UP * 0.1) * 0.3)


class Clump:
    def __init__(self, seed, names, size, cards=7, spread=0.2, open_=0.28, droop=0.5, segs=3, width=1.0, thin=3):
        self.seed, self.names, self.H, self.cards, self.spread, self.open, self.droop, self.segs, self.width, self.thin = seed, names, size, cards, spread, open_, droop, segs, width, thin

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        count = self.cards if lod == 0 else max(2, math.ceil(self.cards / 2.2))
        for i in range(count):
            yaw = i * GOLDEN + rng.normal(0, 0.2)
            out = polar(yaw)
            q = math.sqrt((i + 0.4) / count)
            root = out * self.spread * q - UP * 0.03
            lean = self.open * (0.35 + q) * rng.uniform(0.7, 1.25)
            d = normal(UP * math.cos(lean) + out * math.sin(lean))
            face = normal(np.cross(np.cross(d, out + rng.normal(0, 0.35, 3)), d))
            plant.strip(self.names[i % len(self.names)], root, d, face, self.H * rng.uniform(0.86, 1.12), width=self.width * (1 if lod == 0 else 1.25), segs=self.segs if lod == 0 else 1, cols=2, droop=self.droop * rng.uniform(0.6, 1.3) if lod == 0 else 0, phase=rng.random(), mirror=rng.random() < 0.5, flutter=(0, 1.0))
        return plant

    def normals(self, P, N, bent):
        return normal(UP * 0.95 + normal(P * np.array([1, 0.2, 1]) + UP * 0.02) * 0.35 + N * 0.12)


class Bush:
    def __init__(self, seed, names, H, R, cards=44, inner=20, width=1.0, arch=0.55, ragged=0.16):
        self.seed, self.names, self.H, self.R, self.width, self.arch = seed, names, H, R, width, arch
        rng = np.random.default_rng(seed)
        self.center = np.array([0, H * 0.3, 0])
        self.radii = np.array([R, H * 0.72, R])
        lobe = rng.uniform(0, 6.28, 3)
        self.cards = []
        for i in range(cards + inner):
            deep = i >= cards
            q = ((i % cards) + 0.5) / cards
            y = -0.06 + 1.04 * q ** 1.25
            r = math.sqrt(max(0.0, 1 - min(1, y * y)))
            a = i * GOLDEN + rng.normal(0, 0.22)
            uneven = 1 + ragged * (math.sin(a * 2 + lobe[0]) + 0.7 * math.sin(a * 3 + lobe[1] + y * 3))
            surface = np.array([math.cos(a) * r * R * uneven, y * H * (0.9 + 0.1 * uneven), math.sin(a) * r * R * uneven]) * rng.uniform(0.86, 1.06) * (0.62 if deep else 1)
            if deep:
                surface = np.array([surface[0] * 0.78, H * rng.uniform(0.18, 0.62), surface[2] * 0.78])
            root = np.array([surface[0], 0, surface[2]]) * rng.uniform(-0.25, 0.2) + UP * max(-0.03, surface[1] * rng.uniform(0.0, 0.3) * (0 if deep else 1))
            self.cards.append((root, surface, rng.random(), rng.uniform(-0.75, 0.75), rng.uniform(0.9, 1.15)))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        for i, (root, surface, dice, roll, wide) in enumerate(self.cards):
            if lod == 1 and i % 3:
                continue
            away = surface - root
            length = np.linalg.norm(away)
            d = normal(away + UP * length * self.arch * 0.35)
            side = normal(np.cross(d, UP)) if abs(d[1]) < 0.96 else np.array([math.cos(i), 0, math.sin(i)])
            face = rotate(np.cross(side, d), d, roll)
            plant.strip(self.names[int(dice * len(self.names))], root, d, face, length * 1.06, width=self.width * wide * (1 if lod == 0 else 1.55), segs=2 if lod == 0 else 1, cols=3 if lod == 0 else 2, fold=0.34, droop=self.arch if lod == 0 else 0, phase=dice, mirror=dice * 53 % 1 > 0.5, flutter=(0.2, 1.0))
        return plant

    def normals(self, P, N, bent):
        out = normal((P - self.center * np.array([1, 0.4, 1])) / self.radii)
        return normal(out * 0.85 + bent * 0.35 + UP * 0.3 + N * np.sign((N * out).sum(1, keepdims=True) + 1e-6) * 0.34)
