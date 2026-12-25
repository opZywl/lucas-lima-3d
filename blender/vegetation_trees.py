import math
import numpy as np
from vegetation_mesh import LAYOUT, UP, Plant, bezier, normal, polar, rotate

GOLDEN = math.pi * (3 - math.sqrt(5))


def atlas_rect(name, sideways=False):
    return (*LAYOUT[name]['rect'], sideways)


def lying(direction, turn):
    side = normal(np.cross(direction, UP))
    return normal(np.cross(side, direction) * math.cos(turn) + side * math.sin(turn))


def trunk_path(rng, H, lean, bend, steps, start=-0.35):
    y = np.linspace(start, H, steps)
    t = np.clip(y / H, 0, 1)
    a, b = rng.uniform(0, 6.28, 2)
    x = lean[0] * t ** 1.6 + bend * np.sin(t * 5.1 + a) * t * (1 - t * 0.6)
    z = lean[1] * t ** 1.6 + bend * np.sin(t * 4.3 + b) * t * (1 - t * 0.6)
    return np.stack([x, y, z], 1)


def along(path, y):
    return np.array([np.interp(y, path[:, 1], path[:, 0]), y, np.interp(y, path[:, 1], path[:, 2])])


class Fir:
    def __init__(self, seed, H, R, base=1.2, whorls=30, thick=0.0145, lean=0.2, ragged=0.16, sag=1.0, shape=0.86):
        self.seed, self.H, self.R, self.base = seed, H, R, base
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, H, (rng.normal(0, lean), rng.normal(0, lean)), 0.06, 14)
        self.r0 = H * thick
        lobe = rng.uniform(0, 6.28, 3)
        self.branches = []
        t = 0.0
        turn = rng.uniform(0, 6.28)
        index = 0
        while t < 0.97:
            y = base + t * (H - base)
            reach = R * (1 - t) ** shape * (0.72 + 0.28 * min(1, t / 0.12)) + 0.12
            count = int(round(7 - 3 * t + rng.uniform(-0.6, 0.6)))
            turn += GOLDEN
            for k in range(count):
                if rng.random() < 0.05:
                    continue
                az = turn + 2 * math.pi * k / count + rng.normal(0, 0.16)
                uneven = 1 + ragged * (math.sin(az * 2 + lobe[0]) * 0.5 + math.sin(az * 3 + t * 9 + lobe[1]) * 0.5)
                length = reach * uneven * rng.uniform(0.78, 1.12)
                self.branches.append((index, y + rng.normal(0, 0.05), az, length, t, rng.random(), True))
                index += 1
            for _ in range(rng.integers(2, 5)):
                self.branches.append((index, y + rng.uniform(0.1, 0.4) * (1 - t * 0.6), rng.uniform(0, 6.28), reach * rng.uniform(0.42, 0.78), t, rng.random(), False))
                index += 1
            t += (1 - 0.52 * t) / whorls
        self.dead = [(rng.uniform(0.35, 1) * base + 0.2, rng.uniform(0, 6.28), rng.uniform(0.6, 1.25)) for _ in range(6)]
        self.sag = sag

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        H, path = self.H, self.path
        if lod == 0:
            ys = path[:, 1]
            radii = self.r0 * (1 - np.clip(ys / H, 0, 1)) ** 0.85 + 0.014
            flare = 0.75 * np.exp(-np.clip(ys + 0.1, 0, None) / 0.28)
            plant.tube(path, radii, 8, 'fir', tile=1.1, flare=flare, roots=5)
            for y, az, length in self.dead:
                plant.strip('fir_dead', along(path, y), polar(az, rng.uniform(-0.45, 0.05)), UP, length, segs=1, cols=2, phase=0.3, flutter=(0, 0.2))
        else:
            sub = path[[0, 4, 9, 13]]
            plant.tube(sub, self.r0 * 1.1 * (1 - np.clip(sub[:, 1] / H, 0, 1)) ** 0.85 + 0.014, 4, None, part=plant.leaf, rect=atlas_rect('strip_fir'), lit=0.66)
        for i, y, az, length, t, dice, main in self.branches:
            if lod == 1 and (i % 5 in (1, 3) or (not main and i % 2)):
                continue
            wide = 1.0 if lod == 0 else 1.42
            root = along(path, y) + polar(az) * self.r0 * (1 - y / H) * 0.6
            pitch = -0.22 * self.sag + (0.66 + 0.22 * self.sag) * t ** 1.35 + rng.normal(0, 0.08)
            droop = (0.6 - 0.38 * t) * self.sag * rng.uniform(0.7, 1.3)
            lift = (0.52 - 0.3 * t) * rng.uniform(0.6, 1.3)
            direction = polar(az, pitch)
            fold = rng.uniform(0.32, 0.58)
            phase = dice
            if length > 1.22:
                name = ('fir_bough_a', 'fir_bough_b', 'fir_bough_c')[int(dice * 3)]
                plant.strip(name, root, direction, UP, length * 1.05, width=wide * rng.uniform(1.0, 1.25) * min(1.35, 2.1 / length), segs=3 if lod == 0 else 2, fold=fold, droop=droop, lift=lift, phase=phase, mirror=dice > 0.5)
            else:
                name = 'fir_tip_a' if dice < 0.55 else 'fir_tip_b'
                plant.strip(name, root, direction, UP, length * 1.08 + 0.1, width=wide * rng.uniform(0.82, 1.05), segs=2 if lod == 0 else 1, fold=fold * 1.1, droop=droop * 0.8, lift=lift, phase=phase, mirror=dice > 0.5)
            if length > 0.9 and (lod == 0 or i % 5 == 0):
                hang = lying(direction, (1.18 + rng.uniform(-0.22, 0.22)) * (1 if dice > 0.5 else -1))
                start = root + direction * length * 0.06 - UP * length * 0.07
                plant.strip('fir_bough_c' if dice < 0.4 else 'fir_bough_b', start, normal(direction - UP * 0.1), hang, length * rng.uniform(0.86, 0.97), width=0.72 * wide * min(1.3, 2.0 / length), segs=2 if lod == 0 else 1, cols=2, droop=droop * 1.1, lift=lift * 0.8, phase=phase, mirror=dice < 0.5)
            if lod == 0 and main and length > 1.0:
                for flank in (-1, 1):
                    if rng.random() < 0.6:
                        at = root + direction * length * rng.uniform(0.28, 0.55) - UP * droop * length * 0.09
                        d = polar(az + flank * rng.uniform(0.55, 1.0), pitch - rng.uniform(0.25, 0.7))
                        plant.strip('fir_spray' if rng.random() < 0.6 else 'fir_tip_b', at, d, UP, length * rng.uniform(0.36, 0.52) + 0.15, width=rng.uniform(0.85, 1.1), segs=1, fold=0.5, droop=0.5, phase=phase, mirror=flank > 0)
        top = along(path, H * 0.945)
        for k in range(2):
            plant.strip('fir_leader', top, UP + polar(rng.uniform(0, 6)) * 0.03, polar(k * math.pi / 2 + 0.4), H * 0.055 + 0.62, segs=1, cols=2, phase=0.5, flutter=(0.1, 0.6))
        return plant

    def normals(self, P, N, bent):
        axis = np.stack([np.interp(P[:, 1], self.path[:, 1], self.path[:, 0]), P[:, 1], np.interp(P[:, 1], self.path[:, 1], self.path[:, 2])], 1)
        t = np.clip((P[:, 1] - self.base) / (self.H - self.base), 0, 1)
        out = P - axis
        out[:, 1] = 0.42 * self.R * (1 - t) + 0.25
        return normal(normal(out) * 0.85 + bent * 0.5 + N * 0.35)


class Araucaria:
    def __init__(self, seed, H, R, crown=0.62, whorls=6, arms=6, flat=1.0, thick=0.021, mature=False):
        self.seed, self.H, self.R, self.crown = seed, H, R, crown
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, H * 0.965, (rng.normal(0, 0.25), rng.normal(0, 0.25)), 0.07, 13)
        self.r0 = H * thick
        self.arms = []
        turn = rng.uniform(0, 6.28)
        for k in range(whorls):
            f = k / (whorls - 1)
            y = H * (crown + (0.945 - crown) * f ** 0.86)
            count = arms + (1 if k % 2 else 0) - (1 if f > 0.8 else 0)
            turn += 0.9
            for i in range(count):
                az = turn + 2 * math.pi * i / count + rng.normal(0, 0.13)
                if mature:
                    L = R * (1.0 - 0.56 * f ** 1.8) * rng.uniform(0.86, 1.08)
                    sag = (-0.1 + 0.2 * f) * L * rng.uniform(0.7, 1.2)
                    rise = (0.4 - 0.1 * f) * L * rng.uniform(0.88, 1.14)
                else:
                    L = R * (1 - 0.5 * f ** 1.6 * flat) * rng.uniform(0.84, 1.1)
                    sag = (-0.16 + 0.3 * f) * L * rng.uniform(0.7, 1.2)
                    rise = (0.2 + 0.22 * f) * L * rng.uniform(0.85, 1.2) + (0.25 + 0.5 * f) * (1 - flat)
                self.arms.append((y + rng.normal(0, 0.12), az, L, sag, rise, f, rng.random()))
        self.stubs = [(H * rng.uniform(0.3, crown), rng.uniform(0, 6.28), rng.uniform(0.2, 0.7)) for _ in range(5)]
        self.center = np.array([0, H * (crown + 0.62 * (1 - crown)), 0])

    def tuft(self, plant, at, axis, size, lod, phase):
        rng = plant.rng
        axis = normal(axis)
        ref = np.cross(axis, UP)
        ref = normal(ref) if np.linalg.norm(ref) > 0.1 else np.array([1.0, 0, 0])
        count = (4 if size > 0.98 else 3) if lod == 0 else 2
        spin = rng.uniform(0, 6.28)
        for i in range(count):
            a = spin + i * 2 * math.pi / count + rng.normal(0, 0.2)
            radial = normal(rotate(ref, axis, a))
            d = normal(axis * 0.72 + radial * 0.62)
            plant.strip('araucaria_fan_a' if rng.random() < 0.55 else 'araucaria_fan_b', at - axis * size * 0.08, d, normal(axis * 0.62 - radial * 0.8), size * rng.uniform(0.9, 1.1), width=1.02 if lod == 0 else 1.2, segs=2 if lod == 0 else 1, cols=2, droop=-0.35, phase=phase, mirror=rng.random() < 0.5, flutter=(0.05, 0.5))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        H, path = self.H, self.path
        shape = lambda ys: self.r0 * (1 - 0.62 * np.clip(ys / H, 0, 1) ** 1.1)
        if lod == 0:
            plant.tube(path, shape(path[:, 1]), 9, 'araucaria', tile=1.3, flare=0.5 * np.exp(-np.clip(path[:, 1] + 0.1, 0, None) / 0.35), roots=6, cap=True)
            for y, az, length in self.stubs:
                p = along(path, y)
                plant.tube([p, p + polar(az, 0.1) * (self.r0 + length * 0.5), p + polar(az, 0.25) * (self.r0 + length)], [0.045, 0.035, 0.02], 4, 'araucaria', cap=True)
        else:
            sub = path[[0, 5, 9, 12]]
            plant.tube(sub, shape(sub[:, 1]) * 1.05, 5, None, part=plant.leaf, rect=atlas_rect('strip_araucaria'), lit=0.66)
        for y, az, L, sag, rise, f, dice in self.arms:
            p0, out = along(path, y), polar(az)
            curl = np.cross(UP, out) * rng.normal(0, 0.08) * L
            ctrl = (p0, p0 + out * 0.42 * L + UP * (sag * 0.7 + 0.18 * f * L), p0 + out * 0.86 * L + UP * (sag + 0.1 * f * L) + curl, p0 + out * L + UP * (sag + rise) + curl)
            line = lambda t: bezier(*ctrl, np.atleast_1d(t))
            pts = line(np.linspace(0, 0.97, 6 if lod == 0 else 4))
            r = np.linspace(0.02 * L + 0.012, 0.018, len(pts))
            if lod == 0:
                plant.tube(pts, r, 4, 'araucaria', tile=1.0, phase=dice)
            else:
                plant.tube(pts, r * 1.15, 3, None, part=plant.leaf, rect=atlas_rect('strip_araucaria'), lit=0.66, phase=dice)
            size = 1.12 + 0.1 * rng.normal()
            tip, before = line(1.0)[0], line(0.9)[0]
            self.tuft(plant, tip - UP * 0.1, normal(tip - before) + UP * 0.8, size, lod, dice)
            stations = [0.5, 0.62, 0.73, 0.83, 0.93] if L > 0.62 * self.R else [0.56, 0.72, 0.88]
            for k, s in enumerate(stations if lod == 0 else stations[1::2]):
                here, ahead = line(s)[0], line(min(1, s + 0.05))[0]
                forward = normal(ahead - here)
                flank = 1 if (k + int(dice * 7)) % 2 else -1
                for side in ((flank, -flank) if lod == 0 and rng.random() < 0.5 else (flank,)):
                    d = normal(forward * 0.75 + np.cross(forward, UP) * side * rng.uniform(0.65, 1.0) + UP * rng.uniform(0.2, 0.5))
                    reach = L * rng.uniform(0.1, 0.2) * (1.25 - 0.4 * s)
                    end = here + d * reach
                    if lod == 0:
                        plant.tube([here, end], [0.022, 0.014], 3, 'araucaria', phase=dice)
                    self.tuft(plant, end, d * 0.5 + UP * 0.9, size * rng.uniform(0.76, 0.96), lod, dice)
        top = along(path, H * 0.962)
        for k in range(4 if lod == 0 else 2):
            a = k * math.pi / 2 + 0.3
            self.tuft(plant, top + polar(a) * 0.32, UP + polar(a) * 0.5, 1.0, lod, 0.5)
        return plant

    def normals(self, P, N, bent):
        out = normal((P - self.center) * np.array([1, 1.9, 1]) + UP * 0.6)
        return normal(out * 0.55 + bent * 0.6 + N * 0.45 + UP * 0.15)


class Broadleaf:
    def __init__(self, seed, H, R, fork, names, bark, lumps=9, size=1.05, cards=66, lump=0.46, flat=1.0, thick=0.2, limb=0.5, twigs=7, spread=0.6, lean=0.25, low=0.15, sides=6):
        self.seed, self.H, self.R, self.fork, self.names, self.bark = seed, H, R, fork, names, bark
        self.size, self.thick, self.limb, self.twigs, self.sides = size, thick, limb, twigs, sides
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, fork, (rng.normal(0, lean), rng.normal(0, lean)), 0.05, 6)
        top = self.path[-1]
        half = (H - fork) * 0.5
        self.center = np.array([top[0], fork + half * (1.04 + low * 0.2), top[2]])
        self.radii = np.array([R, half, R])
        self.lumps = []
        for i in range(lumps):
            q = (i + 0.5) / lumps
            y = 1 - q * (1.22 + low)
            r = math.sqrt(max(0, 1 - y * y))
            az = i * GOLDEN + rng.normal(0, 0.22)
            radius = R * lump * rng.uniform(0.84, 1.16)
            room = (self.radii - radius * np.array([0.92, 0.78, 0.92])) * rng.uniform(0.86, 1.04)
            pos = self.center + np.array([math.cos(az) * r, y, math.sin(az) * r]) * room
            self.lumps.append((pos, radius * np.array([1, 0.82 * flat, 1]), rng.random()))
        self.boughs = self.divide(rng)
        self.cards = []
        for j, (pos, rad, dice) in enumerate(self.lumps):
            n = int(cards * (rad[0] / (R * lump)) ** 2)
            for i in range(n):
                y = 1 - 2 * (i + 0.5) / n
                r = math.sqrt(1 - y * y)
                az = i * GOLDEN + dice * 6
                u = normal(np.array([math.cos(az) * r, y, math.sin(az) * r]) + rng.normal(0, 0.16, 3))
                depth = rng.uniform(0.72, 1.02) if rng.random() < 0.86 else rng.uniform(0.35, 0.7)
                p = pos + u * rad * depth
                buried = any(np.linalg.norm((p - q) / s) < 0.62 for k, (q, s, _) in enumerate(self.lumps) if k != j)
                if buried or p[1] < fork * 0.62:
                    continue
                crown = normal((p - self.center) / self.radii)
                outward = normal(u * 0.75 + crown * 0.45 + UP * 0.1 + rng.normal(0, 0.2, 3))
                face = normal(outward + rng.normal(0, 0.2, 3))
                self.cards.append((p, face, outward, dice * 0.5 + rng.random() * 0.5, rng.uniform(0.84, 1.18), rng.random(), rng.uniform(-math.pi, math.pi), j, rng.random() < 0.52))

    def divide(self, rng):
        top = self.path[-1]
        flat = np.array([math.atan2(p[2] - top[2], p[0] - top[0]) for p, _, _ in self.lumps])
        count = 3 if len(self.lumps) < 9 else 4
        turn = rng.uniform(0, 6.28)
        groups = [[] for _ in range(count + 1)]
        for j, (p, r, _) in enumerate(self.lumps):
            middle = math.hypot(p[0] - top[0], p[2] - top[2]) < self.R * 0.24
            groups[count if middle else int(((flat[j] - turn) % (2 * math.pi)) / (2 * math.pi) * count)].append(j)
        return [g for g in groups if g]

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        ys = self.path[:, 1]
        r_top = self.thick * 0.74
        radii = self.thick - (self.thick - r_top) * np.clip(ys / self.fork, 0, 1)
        rect = atlas_rect('strip_' + self.bark)
        if lod == 0:
            tip = normal(self.path[-1] - self.path[-2])
            dome = np.vstack([self.path, self.path[-1] + tip * r_top * 0.45, self.path[-1] + tip * r_top * 0.78, self.path[-1] + tip * r_top * 0.92])
            rounds = np.concatenate([radii, r_top * np.array([0.84, 0.5, 0.04])])
            plant.tube(dome, rounds, 9, self.bark, tile=1.2, flare=0.62 * np.exp(-np.clip(dome[:, 1] + 0.08, 0, None) / 0.25), roots=5)
        else:
            plant.tube(self.path[[0, 3, 5]], radii[[0, 3, 5]] * 1.05, 5, None, part=plant.leaf, rect=rect, lit=0.66)
        top = self.path[-1]
        total = sum(r[0] ** 2 for _, r, _ in self.lumps)
        lean = normal(self.path[-1] - self.path[-2])
        below = self.path[-2] * 0.55 + top * 0.45
        limb = lambda pts, rr, sides, phase, tile=1.0: plant.tube(pts, rr, sides, self.bark, tile=tile, phase=phase) if lod == 0 else plant.tube(pts, rr * 1.08, 3, None, part=plant.leaf, rect=rect, lit=0.66, phase=phase)
        for g, group in enumerate(self.boughs):
            share = sum(self.lumps[j][1][0] ** 2 for j in group) / total
            heart = np.mean([self.lumps[j][0] for j in group], axis=0)
            away = heart - top
            flat = np.array([away[0], 0, away[2]])
            r = r_top * min(0.86, math.sqrt(share) * 1.12) * (0.82 + self.limb * 0.36)
            split = top + away * rng.uniform(0.34, 0.5) + flat * 0.06 + rng.normal(0, 0.1, 3)
            path = (below, top + lean * 0.12 + flat * 0.03, split - normal(away + UP * 0.6) * np.linalg.norm(split - top) * 0.36, split)
            pts = bezier(*path, np.linspace(0, 1, 6 if lod == 0 else 3))
            taper = np.linspace(r, r * 0.7, len(pts))
            limb(pts, taper, self.sides + 1, self.lumps[group[0]][2] * 0.4)
            heading = normal(path[3] - path[2])
            for j in group:
                pos, rad, dice = self.lumps[j]
                own = r * 0.7 * min(0.92, math.sqrt(rad[0] ** 2 / total / share) * 1.05)
                gap = np.linalg.norm(pos - split)
                back = pts[-2] * 0.4 + split * 0.6
                ctrl = (back, split + heading * gap * 0.3, pos - UP * gap * 0.24 + rng.normal(0, 0.14, 3), pos + (pos - self.center) * 0.12)
                line = bezier(*ctrl, np.linspace(0, 1, 6 if lod == 0 else 3))
                limb(line, np.linspace(own, own * 0.34, len(line)), self.sides - 1, dice * 0.5)
                if lod:
                    continue
                for k in range(self.twigs):
                    s = rng.uniform(0.35, 1.0)
                    p = bezier(*ctrl, np.array([s]))[0]
                    u = normal(np.array([rng.normal(), rng.normal() * 0.8 + 0.2, rng.normal()]))
                    end = pos + u * rad * rng.uniform(0.62, 0.86)
                    mid = (p + end) / 2 + UP * 0.12 + rng.normal(0, 0.09, 3)
                    plant.tube([p, mid, end], [own * (0.66 - 0.32 * s), own * 0.25, 0.008], 3, self.bark, tile=0.8, phase=dice * 0.5)
        for i, (p, face, outward, phase, scale, dice, turn, j, twig) in enumerate(self.cards):
            if lod == 1 and i % 3:
                continue
            grow = 1.0 if lod == 0 else 1.55
            name = self.names[int(dice * len(self.names))]
            q = p if lod == 0 else p - normal(p - self.lumps[j][0]) * 0.12
            if twig:
                self.twig_card(plant, name, q, outward, self.size * scale * grow, turn, phase, dice)
            else:
                self.leaf_card(plant, name, q, face, self.size * scale * grow, turn, phase, dice, lod)
        return plant

    def twig_card(self, plant, name, p, outward, size, turn, phase, dice):
        grow = normal(outward + UP * 0.08)
        side = normal(np.cross(grow, UP)) if abs(grow[1]) < 0.94 else np.array([1.0, 0, 0])
        face = rotate(np.cross(side, grow), grow, turn * 0.3)
        plant.strip(name, p - grow * size * 0.62, grow, face, size, segs=2, cols=2, droop=0.5, phase=phase, mirror=dice * 97 % 1 > 0.5, flutter=(0.35, 1.0))

    def leaf_card(self, plant, name, p, face, size, turn, phase, dice, lod):
        side = normal(np.cross(UP, face)) if abs(face[1]) < 0.96 else np.array([1.0, 0, 0])
        v = np.cross(face, side)
        lean = turn * 0.38
        grow = v * math.cos(lean) + side * math.sin(lean)
        root = p - grow * size * 0.5
        plant.strip(name, root, rotate(grow, np.cross(grow, face), 0.26), face, size, segs=2, cols=2, droop=0.62, phase=phase, mirror=dice * 97 % 1 > 0.5, flutter=(0.35, 1.0))

    def normals(self, P, N, bent):
        crown = normal((P - self.center) / self.radii + UP * 0.12)
        best, local = np.full(len(P), 1e9), np.zeros_like(P)
        for pos, rad, _ in self.lumps:
            q = (P - pos) / rad
            d = np.linalg.norm(q, axis=1)
            near = d < best
            best = np.where(near, d, best)
            local[near] = normal(q[near] + 1e-6)
        return normal(crown * 0.44 + local * 0.56 + bent * 0.32 + N * np.sign((N * (local + crown)).sum(1, keepdims=True) + 1e-6) * 0.46)


class Birch:
    def __init__(self, seed, H, R, thick=0.105):
        self.seed, self.H, self.R, self.thick = seed, H, R, thick
        rng = np.random.default_rng(seed)
        self.path = trunk_path(rng, H, (rng.normal(0, 0.5), rng.normal(0, 0.5)), 0.12, 15)
        self.center = np.array([0, H * 0.62, 0])
        self.branches = []
        for i in range(34):
            t = (i / 33) ** 0.9
            y = H * (0.22 + 0.73 * t)
            L = R * (1.18 - 0.86 * t) * rng.uniform(0.72, 1.14) * (0.65 + 0.35 * min(1, t / 0.15))
            self.branches.append((y, i * GOLDEN + rng.normal(0, 0.3), L, t, rng.random()))

    def build(self, lod):
        plant = Plant(self.seed + 1)
        rng = plant.rng
        H, path = self.H, self.path
        shape = lambda ys: self.thick * (1 - np.clip(ys / H, 0, 1)) ** 0.8 + 0.01
        rect = atlas_rect('strip_birch')
        if lod == 0:
            plant.tube(path, shape(path[:, 1]), 8, 'birch', tile=0.72, flare=0.5 * np.exp(-np.clip(path[:, 1] + 0.1, 0, None) / 0.2), roots=5)
        else:
            sub = path[[0, 4, 9, 14]]
            plant.tube(sub, shape(sub[:, 1]) * 1.08, 4, None, part=plant.leaf, rect=rect, lit=0.66)
        for i, (y, az, L, t, dice) in enumerate(self.branches):
            p0 = along(path, y)
            out = polar(az)
            up = 0.95 + 0.35 * t
            ctrl = (p0, p0 + (out * 0.3 + UP * 0.36 * up) * L, p0 + (out * 0.72 + UP * 0.82 * up) * L, p0 + (out * 1.02 + UP * (0.98 * up - 0.12)) * L)
            if lod == 0:
                r = shape(np.array([y]))[0] * 0.44
                plant.tube(bezier(*ctrl, np.linspace(0, 1, 5)), np.linspace(r, 0.007, 5), 4, 'birch' if i % 2 == 0 else 'leafy', tile=0.9, phase=dice)
            else:
                r = shape(np.array([y]))[0] * 0.46
                plant.tube(bezier(*ctrl, np.array([0, 0.45, 0.94])), np.array([r, r * 0.62, 0.012]), 3, None, part=plant.leaf, rect=rect, lit=0.66, phase=dice)
            count = int(9 + 7 * L / self.R)
            for k in range(count):
                s = 0.2 + 0.8 * (k + rng.random() * 0.6) / count
                if lod == 1 and k % 2:
                    continue
                here, ahead = bezier(*ctrl, np.array([s, min(1.0, s + 0.04)]))
                forward = normal(ahead - here) if s < 0.97 else normal(ctrl[3] - ctrl[2])
                side = np.cross(forward, UP) * (1 if k % 2 else -1)
                d = normal(forward + side * rng.uniform(0.25, 0.9) + rng.normal(0, 0.16, 3))
                length = rng.uniform(0.95, 1.6) * (0.72 + 0.4 * L / self.R)
                plant.strip('birch', here, d, normal(rng.normal(0, 1, 3) + UP), length * (1.0 if lod == 0 else 1.16), width=1.15 if lod == 0 else 1.3, segs=2 if lod == 0 else 1, cols=2, droop=rng.uniform(0.35, 0.95), phase=dice, mirror=rng.random() < 0.5, flutter=(0.02, 0.6))
        for k in range(3):
            plant.strip('birch', along(path, H * 0.93), UP + polar(k * 2.1) * 0.22, polar(k * 2.1 + 1.2), 1.25, segs=1, cols=2, phase=0.5, flutter=(0.02, 0.5))
        return plant

    def normals(self, P, N, bent):
        return normal(normal((P - self.center) * np.array([1, 0.6, 1])) * 0.8 + bent * 0.4 + UP * 0.2)
