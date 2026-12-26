import math
import numpy as np
from vegetation_mesh import GOLDEN, UP, Plant, across, bezier, normal, polar, rotate, step


class Crown:
    def __init__(self, puffs, center, radii):
        self.puffs = [(np.asarray(c, float), np.asarray(r, float), dice) for c, r, dice in puffs]
        self.center, self.radii = np.asarray(center, float), np.asarray(radii, float)

    def lit(self, j, soft=0.34):
        center, radii, _ = self.puffs[j]

        def light(P):
            own = normal((P - center) / radii)
            whole = normal((P - self.center) / self.radii)
            N = normal(own * (1 - soft) + whole * soft + UP * 0.1)
            gap = np.full(len(P), 9.0)
            for k, (c, r, _) in enumerate(self.puffs):
                if k != j:
                    gap = np.minimum(gap, np.linalg.norm((P - c) / r, axis=1))
            ao = (0.34 + 0.66 * step(0.72, 1.3, gap)) * (0.62 + 0.38 * step(-0.95, 0.35, own[:, 1]))
            return N, ao

        return light

    def buried(self, p, j, deep=0.74):
        return any(np.linalg.norm((p - c) / r) < deep for k, (c, r, _) in enumerate(self.puffs) if k != j)

    def dress(self, plant, lod, cells, cards, size, hue='leaf', core=0.74, extra=None, floor=0.0, flat=1.0):
        rng = plant.rng
        for j, (center, radii, dice) in enumerate(self.puffs):
            lit = self.lit(j)
            wide = float(radii.mean())
            deep = lambda P: (lit(P)[0], lit(P)[1] * 0.72)
            plant.ball(center, radii * core, 1 if lod == 0 else 0, deep, 'deep', dice, 0.1, 0.05)
            scales = (round(cards * 0.42), max(6, round(cards * 0.19)), 6)[lod]
            fins = (round(cards * 0.3), max(3, round(cards * 0.08)), 0)[lod]
            grow = (1.0, 1.56, 2.05)[lod]
            for i in range(scales + fins):
                fin = i >= scales
                k, count = (i - scales, fins) if fin else (i, scales)
                y = 1 - 2 * (k + 0.5) / count
                r = math.sqrt(1 - y * y)
                a = k * GOLDEN + dice * 6 + (1.3 if fin else 0)
                u = normal(np.array([math.cos(a) * r, y * flat, math.sin(a) * r]) + rng.normal(0, 0.16 if fin else 0.07, 3))
                p = center + u * radii * (rng.uniform(0.88, 1.0) if lod == 0 else 0.88)
                if self.buried(p, j) or p[1] < floor:
                    continue
                spin = rng.uniform(0, 6.28)
                side = across(u)
                around = side * math.cos(spin) + np.cross(u, side) * math.sin(spin)
                if fin:
                    direction, face = u * 0.9 + around * rng.uniform(0, 0.45), np.cross(u, around)
                    p = p + u * wide * 0.06
                else:
                    face = normal(u + around * rng.uniform(0.05, 0.34))
                    direction = np.cross(face, across(face)) * math.cos(spin) + across(face) * math.sin(spin)
                chosen = cells[int(rng.random() * len(cells))]
                plant.card(chosen, p, direction, face, size * wide * grow * rng.uniform(0.92, 1.16), lit, hue, dice, (0.45, 1.0))
            if extra:
                cell, some, big, tone = extra
                some = max(3, round(some * (1 if lod == 0 else 0.45)))
                for i in range(some):
                    y = 0.96 - 1.1 * (i + 0.5) / some
                    r = math.sqrt(max(0, 1 - y * y))
                    a = i * GOLDEN + dice * 9 + 1.1
                    u = np.array([math.cos(a) * r, y, math.sin(a) * r])
                    p = center + u * radii * 1.04
                    if self.buried(p, j, 0.9):
                        continue
                    face = normal(u + rng.normal(0, 0.22, 3))
                    plant.card(cell, p, across(face), face, big * wide * (1 if lod == 0 else 1.5) * rng.uniform(0.85, 1.15), lit, tone, dice, (0.6, 1.0))


def trunk_path(rng, height, lean, bend, steps, start=-0.4):
    y = np.linspace(start, height, steps)
    t = np.clip(y / height, 0, 1)
    a, b = rng.uniform(0, 6.28, 2)
    return np.stack([lean[0] * t ** 1.5 + bend * np.sin(t * 4.2 + a) * t, y, lean[1] * t ** 1.5 + bend * np.sin(t * 3.7 + b) * t], 1)


def along(path, y):
    return np.array([np.interp(y, path[:, 1], path[:, 0]), y, np.interp(y, path[:, 1], path[:, 2])])


class Leafy:
    def __init__(self, seed, height, reach, fork, puffs, cells, size=0.96, cards=54, thick=0.36, flat=0.8, swell=0.5, bark=('bark', 'bark'), extra=None, lean=0.5, droop=0.0):
        self.seed, self.height, self.reach, self.fork, self.cells, self.size, self.cards, self.thick, self.bark, self.extra = seed, height, reach, fork, cells, size, cards, thick, bark, extra
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, fork, rng.uniform(-lean, lean, 2), 0.12, 6)
        top = self.path[-1]
        half = (height - fork) * 0.5
        center = np.array([top[0], fork + half * 1.02, top[2]])
        radii = np.array([reach, half, reach])
        made = []
        ring = puffs - 1
        for i in range(ring):
            a = 2 * math.pi * i / ring + rng.normal(0, 0.12) + 0.5
            level = (-0.34 if i % 2 else 0.06) - droop + rng.normal(0, 0.06)
            r = reach * swell * rng.uniform(0.88, 1.08)
            away = reach - r * 0.98
            made.append((center + np.array([math.cos(a) * away, level * half, math.sin(a) * away]), np.array([r, r * flat, r]), rng.random()))
        r = reach * swell * 1.22
        made.append((center + np.array([0, half - r * flat * 1.0, 0]), np.array([r, r * flat, r]), rng.random()))
        self.crown = Crown(made, center - UP * half * 0.3, radii * np.array([1, 1.15, 1]))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        sides = (8, 5, 3)[lod]
        cell, hue = self.bark
        path = self.path if lod == 0 else self.path[[0, 2, 5]] if lod == 1 else self.path[[0, 5]]
        t = np.linspace(0, 1, len(path))
        plant.tube(path, self.thick * (1 - 0.34 * t), sides, cell, hue, ao=(1, 0.72), flare=0.55 if lod == 0 else 0.3)
        top = self.path[-1]
        if lod < 2:
            for center, radii, dice in self.crown.puffs:
                gap = np.linalg.norm(center - top)
                line = bezier(top - UP * 0.5, top + UP * gap * 0.3, center - UP * gap * 0.3, center, np.linspace(0, 1, 5 if lod == 0 else 3))
                plant.tube(line, np.linspace(self.thick * 0.5, self.thick * 0.2, len(line)), 5 if lod == 0 else 3, cell, hue, dice, 0.05, (0.7, 0.4))
        self.crown.dress(plant, lod, self.cells, self.cards, self.size, extra=self.extra, floor=self.fork * 0.55)
        return plant


class Fir:
    def __init__(self, seed, height, reach, tiers, base=1.1, boughs=11, thick=0.2, lean=0.25, slim=0.92):
        self.seed, self.height, self.reach, self.tiers, self.base, self.boughs, self.thick, self.slim = seed, height, reach, tiers, base, boughs, thick, slim
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, height * 0.94, rng.uniform(-lean, lean, 2), 0.04, 9)

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        H, path = self.height, self.path
        show = path[[0, 1, 3]] if lod == 0 else path[[0, 2]]
        plant.tube(show, self.thick * (1.15 - 0.5 * np.linspace(0, 1, len(show))), (7, 4, 3)[lod], 'bark', 'bark', ao=(1, 0.4), flare=0.5)
        tiers = self.tiers if lod < 2 else max(3, round(self.tiers * 0.7))
        span = (H - self.base) / (tiers * 0.86)
        for i in range(tiers):
            t = i / tiers
            low = self.base + (H - self.base) * t * 0.93
            reach = self.reach * (1 - t) ** self.slim * (0.94 + 0.12 * rng.random()) + 0.12
            top = min(H, low + span * 1.5)
            center = along(path, low)
            phase = rng.random()
            turn = rng.uniform(0, 6.28)
            if lod == 2:
                plant.skirt(center, top, low - reach * 0.12, reach, 7, 'leaf', phase, 0.26, (0.72, 0.92), turn, 0.3)
                continue
            last = i == tiers - 1
            crest = along(path, min(H * 0.985, low + span * (0.62 if last else 1.02)))
            plant.skirt(center, crest[1] - span * 0.06, low + span * 0.2, reach * 0.58, 5 if lod else 7, 'deep', phase, 0.1, (0.24, 0.36), turn, 0.15)
            count = max(5, round(self.boughs * (0.6 + 0.4 * (1 - t)) * (1 if lod == 0 else 0.6)))
            for k in range(count):
                a = turn + 2 * math.pi * k / count + rng.normal(0, 0.05)
                far = reach * rng.uniform(0.92, 1.1)
                fall = crest[1] - low + reach * 0.1
                slope = math.atan2(fall, far)
                length = math.hypot(fall, far) * 1.06
                wide = 2 * math.pi * reach / count * (1.9 if lod == 0 else 1.8)
                bend = 0.62 if lod == 0 else 0.5
                plant.strip('bough_a' if (k + i) % 2 else 'bough_b', crest - UP * (0.05 * (k % 2)) * span, polar(a, bend * 0.5 - slope), UP, length, min(wide, length * 0.8), 3 if lod == 0 else 2, 0.3, bend, 0.0, 'leaf', phase, (0.05, 0.9), (0.42, 1.0), 3 if lod == 0 else 2, None, 0.4, 0.35)
        tip = along(path, H * 0.94)
        if lod < 2:
            plant.skirt(tip, H + 0.35 * self.thick * 5, H * 0.94 - 0.25, 0.3 * self.reach ** 0.5, 5, 'leaf', 0.5, 0.35, (1, 0.8), 0.4, 0.5)
        return plant


class Araucaria:
    def __init__(self, seed, height, reach, whorls, thick=0.4, pom=1.3):
        self.seed, self.height, self.reach, self.thick = seed, height, reach, thick
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, height * 0.94, rng.uniform(-0.4, 0.4, 2), 0.08, 9)
        self.arms, poms = [], []
        for level, count, share in whorls:
            turn = rng.uniform(0, 6.28)
            for i in range(count):
                a = turn + 2 * math.pi * i / count + rng.normal(0, 0.1)
                length = reach * share * rng.uniform(0.9, 1.06)
                y = height * level + rng.normal(0, 0.12)
                root = along(self.path, y)
                out = polar(a)
                tip = root + out * length + UP * length * rng.uniform(0.3, 0.44)
                self.arms.append((root, root + out * length * 0.45 - UP * length * 0.06, root + out * length * 0.95 + UP * length * 0.02, tip))
                size = pom * (0.72 + 0.4 * share) * rng.uniform(0.92, 1.1)
                poms.append((tip + UP * size * 0.16, np.array([size, size * 0.5, size]), rng.random()))
        top = along(self.path, height * 0.94)
        poms.append((top + UP * pom * 0.1, np.array([pom * 1.2, pom * 0.66, pom * 1.2]), rng.random()))
        self.crown = Crown(poms, np.array([top[0], height * 0.72, top[2]]), np.array([reach, height * 0.32, reach]))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        path = self.path if lod == 0 else self.path[[0, 3, 6, 8]] if lod == 1 else self.path[[0, 8]]
        t = np.linspace(0, 1, len(path))
        plant.tube(path, self.thick * (1 - 0.45 * t), (8, 5, 3)[lod], 'bark', 'pine', ao=(1, 0.8), flare=0.45)
        if lod < 2:
            for i, arm in enumerate(self.arms):
                line = bezier(*arm, np.linspace(0, 1, 6 if lod == 0 else 4))
                plant.tube(line, np.linspace(self.thick * 0.36, self.thick * 0.17, len(line)), 5 if lod == 0 else 3, 'bark', 'pine', self.crown.puffs[i][2], 0.05, (0.75, 0.5))
        self.crown.dress(plant, lod, ('needles',), 32, 1.24, core=0.62)
        return plant


class Birch(Leafy):
    def __init__(self, seed, height, reach):
        self.seed, self.height, self.reach = seed, height, reach
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, height * 0.93, rng.uniform(-0.5, 0.5, 2), 0.16, 9)
        self.arms, puffs = [], []
        for i in range(7):
            y = height * (0.36 + 0.083 * i)
            a = i * GOLDEN + 0.4
            length = reach * (1.05 - 0.08 * i) * rng.uniform(0.9, 1.08)
            root, out = along(self.path, y), polar(a)
            tip = root + out * length * 0.82 + UP * length * 0.78
            self.arms.append((root, root + out * length * 0.45 + UP * length * 0.1, root + out * length * 0.78 + UP * length * 0.4, tip))
            size = (1.02 - 0.05 * i) * rng.uniform(0.9, 1.12)
            puffs.append((tip, np.array([size, size * 0.82, size]), rng.random()))
        top = self.path[-1]
        puffs.append((top + UP * 0.1, np.array([0.95, 0.95, 0.95]), rng.random()))
        self.crown = Crown(puffs, np.array([0, height * 0.66, 0]), np.array([reach, height * 0.34, reach]))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        path = self.path if lod == 0 else self.path[[0, 3, 6, 8]] if lod == 1 else self.path[[0, 8]]
        plant.tube(path, 0.24 * (1 - 0.72 * np.linspace(0, 1, len(path))), (8, 5, 3)[lod], 'birch', 'pale', ao=(1, 0.9), flare=0.4)
        if lod < 2:
            for i, arm in enumerate(self.arms):
                line = bezier(*arm, np.linspace(0, 1, 5 if lod == 0 else 3))
                plant.tube(line, np.linspace(0.095, 0.04, len(line)), 5 if lod == 0 else 3, 'birch', 'pale', self.crown.puffs[i][2], 0.05, (0.95, 0.7))
        self.crown.dress(plant, lod, ('clump_b', 'clump_c'), 44, 1.04)
        return plant


class Palm:
    def __init__(self, seed, height, lean, fronds=13, length=4.6, bend=0.4, thick=0.24):
        self.seed, self.height, self.length, self.thick = seed, height, length, thick
        rng = np.random.default_rng(seed)
        yaw = rng.uniform(0, 6.28)
        out, side = polar(yaw), polar(yaw + math.pi / 2)
        self.path = bezier(-UP * 0.4 - out * 0.1, out * lean * bend + UP * height * 0.3, out * lean * 0.92 + side * lean * 0.12 + UP * height * 0.66, out * lean + side * lean * 0.18 + UP * height, np.linspace(0, 1, 11))
        self.top = self.path[-1]
        self.fronds = [(i * GOLDEN + rng.normal(0, 0.12), (i + 0.5) / fronds, rng.random()) for i in range(fronds)]

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        path = self.path if lod == 0 else self.path[[0, 3, 6, 10]] if lod == 1 else self.path[[0, 5, 10]]
        t = np.linspace(0, 1, len(path))
        plant.tube(path, self.thick * (1 - 0.36 * t), (8, 5, 3)[lod], 'rings', 'palm', ao=(1, 0.8), flare=0.7, roots=7)
        crest = self.top + normal(self.path[-1] - self.path[-2]) * 0.12
        for i, (yaw, age, dice) in enumerate(self.fronds):
            if lod == 1 and i % 4 == 3 or lod == 2 and i % 3 == 2:
                continue
            pitch = 1.12 - 1.24 * age ** 0.9 + rng.normal(0, 0.05)
            length = self.length * (0.74 + 0.32 * math.sin(math.pi * min(1, 0.24 + age * 0.62))) * rng.uniform(0.95, 1.05)
            out = polar(yaw)
            plant.strip('frond', crest + out * 0.08, polar(yaw, pitch), UP, length, length * (0.42 if lod == 0 else 0.46), (6, 3, 2)[lod], 0.5, 1.12 + 0.5 * age, 0, 'leaf', dice, (0.05, 1.0), (0.5, 1.0), 3 if lod < 2 else 2, None, 0.45, 0.5)
        if lod < 2:
            for i in range(5 if lod == 0 else 3):
                a = i * 2.51 + 0.3
                plant.ball(self.top + polar(a) * 0.3 - UP * (0.16 + 0.1 * (i % 2)), (0.21, 0.24, 0.21), 1 if lod == 0 else 0, None, 'coconut', 0.5, 0.05, ao=0.8)
            plant.ball(self.top + UP * 0.02, (self.thick * 1.1, 0.34, self.thick * 1.1), 0, None, 'rib', 0.5, 0.05, ao=0.6)
        return plant


class Bush:
    def __init__(self, seed, puffs, cells, cards=30, size=1.05, extra=None):
        self.seed, self.cells, self.cards, self.size, self.extra = seed, cells, cards, size, extra
        rng = np.random.default_rng(seed)
        made = [(np.array([x, y, z]), np.array([r, r * 0.86, r]), rng.random()) for x, y, z, r in puffs]
        self.height = max(c[1] + r[1] for c, r, _ in made)
        reach = max(math.hypot(c[0], c[2]) + r[0] for c, r, _ in made)
        self.crown = Crown(made, np.array([0, self.height * 0.25, 0]), np.array([reach, self.height * 0.8, reach]))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        self.crown.dress(plant, lod, self.cells, self.cards, self.size, extra=self.extra, floor=0.02)
        return plant


class Fountain:
    def __init__(self, seed, cell, count, length, width, pitch=(1.4, 0.35), droop=0.9, fold=0.2, segs=(3, 2), few=0.5, core=None, hue='leaf', shape=None, puffed=0.35, spread=0.05, ao=(0.45, 1.0), cols=(3, 2)):
        self.seed, self.cell, self.count, self.length, self.width, self.pitch, self.droop, self.fold = seed, cell, count, length, width, pitch, droop, fold
        self.segs, self.few, self.core, self.hue, self.shape, self.puffed, self.spread, self.ao, self.cols = segs, few, core, hue, shape, puffed, spread, ao, cols

    def build(self, lod):
        plant = Plant(self.seed)
        rng = plant.rng
        count = self.count if lod == 0 else max(3, math.ceil(self.count * self.few))
        if self.core:
            plant.ball((0, self.core[1] * 0.5, 0), self.core, 1 if lod == 0 else 0, None, 'deep', 0.5, 0.05, 0.08, 0.45)
        for i in range(count):
            t = (i + 0.5) / count
            yaw = i * GOLDEN + rng.normal(0, 0.12)
            out = polar(yaw)
            pitch = self.pitch[0] + (self.pitch[1] - self.pitch[0]) * t ** 0.85 + rng.normal(0, 0.05)
            length = self.length * (0.78 + 0.3 * math.sin(math.pi * (0.2 + 0.6 * t))) * rng.uniform(0.9, 1.1)
            wide = self.width * (1 if lod == 0 else 1.3)
            plant.strip(self.cell, out * self.spread * (0.4 + t) - UP * 0.04, polar(yaw, pitch), normal(UP - out * 0.3), length, wide, self.segs[min(lod, 1)], self.fold, self.droop * (0.6 + 0.6 * t), 0, self.hue, rng.random(), (0.05, 1.0), self.ao, self.cols[min(lod, 1)], self.shape, self.puffed, 0.35)
        return plant


class Banana(Fountain):
    def build(self, lod):
        plant = Plant(self.seed)
        rng = plant.rng
        top = np.array([0.05, 1.5, 0.03])
        plant.tube([[0, -0.2, 0], [0.02, 0.7, 0], top], [0.2, 0.17, 0.12], 7 if lod == 0 else 4, 'solid', 'rib', ao=(0.6, 0.9))
        count = 9 if lod == 0 else 6
        for i in range(count):
            t = (i + 0.5) / count
            yaw = i * GOLDEN
            out = polar(yaw)
            length = (1.7 + 0.6 * math.sin(math.pi * (0.2 + 0.6 * t))) * rng.uniform(0.94, 1.06)
            plant.strip('banana', top - UP * 0.25 * t + out * 0.03, polar(yaw, 1.3 - 0.95 * t), normal(UP - out * 0.2), length, length * 0.4, 5 if lod == 0 else 2, 0.28, 1.2 + 0.4 * t, 0, 'leaf', rng.random(), (0.05, 0.9), (0.6, 1.0), 3, None, 0.35, 0.4)
        return plant


class Reed(Fountain):
    def build(self, lod):
        plant = super().build(lod)
        for i in range(4 if lod == 0 else 2):
            a = i * 1.9 + 0.4
            root = polar(a) * 0.16
            top = root + polar(a) * 0.2 + UP * (1.75 + 0.16 * (i % 3))
            plant.tube([root - UP * 0.05, top], [0.022, 0.016], 3, 'solid', 'stem', 0.2 * i, 0.4)
            plant.ball(top - UP * 0.08, (0.062, 0.2, 0.062), 1 if lod == 0 else 0, None, 'cattail', 0.2 * i, 0.5, ao=0.9)
        return plant


class Flowers:
    def __init__(self, seed, hue, count=5, height=0.34, size=0.21):
        self.seed, self.hue, self.count, self.height, self.size = seed, hue, count, height, size

    def build(self, lod):
        plant = Plant(self.seed)
        rng = plant.rng
        for i in range(self.count if lod == 0 else 3):
            a = i * GOLDEN + rng.normal(0, 0.2)
            out = polar(a)
            root = out * 0.2 * math.sqrt((i + 0.3) / self.count)
            tall = self.height * rng.uniform(0.72, 1.12)
            head = root + out * 0.07 + UP * tall
            face = normal(UP + out * rng.uniform(0.35, 0.8))
            size = self.size * rng.uniform(0.86, 1.14) * (1 if lod == 0 else 1.25)
            phase = rng.random()
            bright = lambda P: (np.repeat(normal(face + UP)[None], len(P), 0), np.ones(len(P)))
            plant.card('daisy', head, across(face), face, size, bright, self.hue, phase, (0.7, 1.0))
            if lod == 0:
                plant.strip('solid', root - UP * 0.03, normal(head - root), out, tall + 0.03, 0.022, 1, 0, 0, 0, 'stem', phase, (0, 0.8), (0.6, 0.9), 2)
                plant.ball(head + face * 0.012, np.array([1, 1, 1]) * size * 0.15, 0, None, 'heart', phase, 0.85, ao=1.0)
                for flank in (-1, 1):
                    plant.strip('solid', root, polar(a + flank * 1.4, 0.75), UP, tall * 0.55, 0.055, 2, 0.2, 0.7, 0, 'stem', phase, (0, 0.5), (0.6, 1.0), 2, lambda t: math.sin(math.pi * (0.12 + 0.86 * t)))
        return plant


blade = lambda t: (1 - t) ** 0.7 * 0.94 + 0.03
sword = lambda t: math.sin(math.pi * (0.24 + 0.755 * t)) ** 0.85
