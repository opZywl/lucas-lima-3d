import json
import math
import os

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEART = (0.0, -330.0)
LEVEL = 36.0
RAIL = 43.0
WATER = 35.35
LAKE = (-92.0, -372.0, 36.0, 21.0)
LOOP = (15.0, 23.0)
TREE = 8.0


def polar(angle, radius):
    a = math.radians(angle)
    return HEART[0] + math.sin(a) * radius, HEART[1] + math.cos(a) * radius


def facing(x, z, tx=HEART[0], tz=HEART[1]):
    return math.atan2(tx - x, tz - z)


def spline(points, step=1.0, closed=False):
    p = np.asarray(points, float)
    e = np.vstack([p[-1:], p, p[:2]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        n = max(2, int(np.linalg.norm(c - b) / 0.25))
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    path = np.vstack(out + [p[:1] if closed else p[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    n = max(2, int(round(s[-1] / step)) + 1)
    k = np.linspace(0, s[-1], n)
    return np.stack([np.interp(k, s, path[:, i]) for i in range(path.shape[1])], 1)


TRACK_POINTS = [
    (74.4, 41.8, -344.0), (74.6, 41.8, -354.0), (73.4, 41.8, -365.0), (68.6, 42.2, -377.0), (61.0, 42.7, -386.0), (52.0, 43.0, -390.4), (42.0, 43.0, -391.6),
    (30.0, 43.0, -391.6), (18.0, 43.0, -391.0), (8.0, 43.0, -387.6), (1.4, 43.0, -380.0), (-2.6, 43.0, -370.0), (-7.4, 43.0, -361.0), (-14.8, 43.0, -353.8),
    (-22.0, 43.0, -347.0), (-26.6, 43.0, -338.4), (-28.4, 43.0, -328.4), (-29.4, 43.0, -317.5), (-31.6, 43.0, -306.0), (-33.6, 43.0, -295.0), (-32.8, 43.0, -283.0),
    (-27.4, 43.0, -271.4), (-18.0, 43.0, -262.0), (-6.0, 43.0, -256.4), (7.0, 43.0, -254.4), (20.0, 43.0, -255.2), (32.4, 43.0, -258.6), (45.0, 43.0, -264.2),
    (55.0, 43.0, -273.6), (61.0, 43.0, -285.2), (63.4, 43.0, -298.0), (65.0, 43.0, -311.0), (68.4, 42.9, -324.0), (72.4, 42.3, -334.0)
]


def track(step=1.0):
    return spline([(x, y, z) for x, y, z in TRACK_POINTS], step, True)


def layout():
    with open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8') as f:
        return json.load(f)


def road(name):
    return np.array(layout()['roads'][name]['points'], float)


def lanes():
    a, b = polar(-126, 23), polar(-126, 60)
    h0, h1 = polar(-152, 23), polar(-152, 37)
    t0, t1 = polar(150, 23), polar(150, 36)
    entry = [(0.0, -307.0), (0.0, -300.0), (2.9, -294.7), (6.4, -285.0), (7.1, -279.0), (6.0, -271.0), (3.1, -263.7), (0.5, -258.0), (-1.9, -252.5), (-4.4, -244.7), (-6.0, -234.8)]
    return {
        'entrada': (entry, 4.6),
        'oeste': ([(-22.0, -327.4), (-40.0, -327.0), (-60.0, -326.0), (-80.0, -322.0), (-100.0, -317.6)], 4.0),
        'leste': ([(22.0, -327.4), (40.0, -327.0), (60.0, -326.0), (80.0, -322.8), (100.0, -319.0)], 4.2),
        'lago': ([a, polar(-126, 40), b, (-55.5, -369.6)], 3.9),
        'salao': ([h0, h1], 3.4),
        'torre': ([t0, t1], 2.4),
        'estacao': ([polar(109, 23), polar(109, 45), (54.0, -348.5)], 3.0),
        'patio': ([(56.5, -329.0), (57.4, -340.0), (55.6, -349.0)], 2.8),
        'boliche': ([(5.0, -291.0), (12.0, -293.2), (18.0, -294.4)], 2.6),
        'norte': ([polar(180, 23), polar(180, 44)], 2.4)
    }


HALL = dict(at=polar(-152, 36.6), yaw=facing(*polar(-152, 36.6)))
TOWER = dict(at=polar(150, 39.0), yaw=facing(*polar(150, 39.0)))
BOWL = dict(start=(18.6, -294.6), end=(52.5, -297.6))
STATION = dict(at=(66.6, -352.0), yaw=-math.pi / 2, w=25.0, d=6.0, level=42.5)
RAMP = polar(-126, 65.0)

HOUSES = {
    'h1': dict(at=polar(-97.5, 45.5), w=8.4, d=9.6),
    'h2': dict(at=polar(-113, 46.5), w=7.6, d=9.0),
    'h3': dict(at=polar(-138.6, 47.6), w=6.0, d=8.0),
    'h4': dict(at=(-41.5, -314.4), w=8.0, d=9.0),
    'h5': dict(at=(-43.0, -300.0), w=9.6, d=7.6),
    'h6': dict(at=(-41.5, -285.4), w=7.4, d=8.6),
    'h7': dict(at=(-59.0, -290.5), w=8.0, d=8.6),
    'h8': dict(at=(-62.0, -307.0), w=7.0, d=8.0),
    'h9': dict(at=polar(133.5, 47.0), w=8.0, d=9.0),
    'h10': dict(at=polar(118.5, 46.0), w=7.6, d=9.0),
    'h11': dict(at=polar(99.0, 45.0), w=7.4, d=8.8),
    'h12': dict(at=(41.0, -313.0), w=9.0, d=8.6),
    'h13': dict(at=(-6.6, -384.6), w=6.6, d=8.0),
    'h14': dict(at=(27.0, -284.0), w=7.8, d=8.6),
    'h15': dict(at=(45.0, -285.5), w=6.8, d=8.2),
    'h16': dict(at=(74.0, -304.5), w=8.0, d=8.6)
}
AIM = {'h5': (0, -300), 'h6': (0, -300), 'h8': (-40, -330), 'h13': (0, -330), 'h14': (12, -305), 'h15': (22, -310), 'h16': (50, -330)}

STALLS = [polar(a, r) + (a,) for a, r in ((-101.2, 28.2), (-112.4, 28.2), (-139.6, 28.2), (97.4, 28.4), (120.4, 28.4), (131.2, 28.4), (141.8, 28.4), (-60.5, 28.4), (-48.0, 28.4), (48.0, 28.4), (60.5, 28.4))]
STAND = polar(166, 32.0)
FIRE = (-20.5, -298.5)
SIGN = (12.5, -303.4)
SLEIGH = (-12.4, -291.0)
IGLOO = (-24.5, -285.5)
FORT = (-14.0, -274.5)
WELL = polar(-166, 27.5)
HUT = (-55.0, -359.0)
LOGO = (-5.8, -290.2)
CRYSTALS = (31.5, -308.2)
HOOP = (-57.0, -315.6)
SWIRL = (29.6, -357.6)
RING = (15, 43.5, 72, 93.4, 125.8, 144, 165, 194, 225, 243, 265, 288, 316, 345)
TOPS = []
PRESENTS = [polar(a, 11.0) for a in (-38, -88, -141, 141, 88, 38)]


def to_segment(p, a, b):
    p, a, b = (np.asarray(q, float) for q in (p, a, b))
    t = np.clip(((p - a) @ (b - a)) / max(1e-9, (b - a) @ (b - a)), 0, 1)
    return float(np.linalg.norm(p - a - (b - a) * t))


_SEGMENTS = {}


def lane_field(x, z, skip=(), ring=True):
    x, z = np.asarray(x, float), np.asarray(z, float)
    best = np.full(np.broadcast(x, z).shape, 99.0)
    if not _SEGMENTS:
        for name, (points, half) in lanes().items():
            _SEGMENTS[name] = [(np.array(a, float), np.array(b, float), half) for a, b in zip(points, points[1:])]
    for name, parts in _SEGMENTS.items():
        if name in skip:
            continue
        for a, b, half in parts:
            d = b - a
            t = np.clip(((x - a[0]) * d[0] + (z - a[1]) * d[1]) / (d @ d), 0, 1)
            best = np.minimum(best, np.hypot(x - a[0] - d[0] * t, z - a[1] - d[1] * t) - half)
    if ring:
        r = np.hypot(x - HEART[0], z - HEART[1])
        inner, outer = LOOP[0] - r, r - LOOP[1]
        best = np.minimum(best, np.where(r < LOOP[0], inner, np.where(r > LOOP[1], outer, -np.minimum(-inner, -outer))))
    return best


def lane_gap(x, z, skip=()):
    return float(lane_field(x, z, skip))


def footprint(spec, yaw, grow=0.0):
    (x, z), w, d = spec['at'], spec['w'] / 2 + grow, spec['d']
    s, c = math.sin(yaw), math.cos(yaw)
    out = []
    for lx, lz in ((-w, grow), (w, grow), (w, -d - grow), (-w, -d - grow)):
        out.append((x + lx * c + lz * s, z - lx * s + lz * c))
    return out


def house_yaw(name):
    spec = HOUSES[name]
    return facing(*spec['at'], *(AIM.get(name, HEART)))


def bents(gap=5.4, room=2.4):
    p = track(0.25)
    q = p[:-1, [0, 2]]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    way = np.roll(q, -4, 0) - np.roll(q, 4, 0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    side = np.stack([-way[:, 1], way[:, 0]], 1)
    free = np.min([lane_field(*(q[::2] + side[::2] * k).T) for k in (-2.0, 0.0, 2.0)], axis=0) > 0.7
    free = np.repeat(free, 2)[:len(q)]
    out, last = [], None
    total = len(q)
    i = int(np.nonzero(free)[0][0])
    stop = i + total
    want = int(gap / 0.25)
    while i < stop:
        k = i % total
        if free[k]:
            out.append(k)
            nxt = i + want
            back = nxt
            while back > i + want // 2 and not free[back % total]:
                back -= 1
            if back > i + want // 2:
                i = back
                continue
            i = nxt
            while not free[i % total]:
                i += 1
        else:
            i += 1
    return p, s, way, side, out


def quad(at, yaw, w, d, front=0.0, grow=0.0):
    s, c = math.sin(yaw), math.cos(yaw)
    return [(at[0] + lx * c + lz * s, at[1] - lx * s + lz * c) for lx, lz in ((-w / 2 - grow, front + grow), (w / 2 + grow, front + grow), (w / 2 + grow, -d - grow), (-w / 2 - grow, -d - grow))]


def inside(p, poly):
    x, z = p
    hit = False
    for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0:
            hit = not hit
    return hit


def poly_gap(p, poly):
    d = min(to_segment(p, a, b) for a, b in zip(poly, poly[1:] + poly[:1]))
    return -d if inside(p, poly) else d


def spread(mask, step):
    big = 1e6
    f = np.where(mask, 0.0, big)
    for axis in (0, 1):
        f = np.moveaxis(f, axis, 0)
        n = len(f)
        k = np.arange(n, dtype=float)
        cost = (k[:, None] - k[None, :]) ** 2
        out = np.empty_like(f)
        for i in range(n):
            out[i] = np.min(f + cost[i][:, None], axis=0)
        f = np.moveaxis(out, 0, axis)
    return np.sqrt(f) * step


class Room:
    X0, X1, Z0, Z1, STEP = -80.0, 104.0, -404.0, -252.0, 0.5

    def __init__(self):
        self.polys, self.discs, self.extra = [], [], []
        for name, spec in HOUSES.items():
            self.polys.append(footprint(spec, house_yaw(name)))
        self.polys.append(quad(HALL['at'], HALL['yaw'], 16.6, 26.0))
        self.polys.append(quad(TOWER['at'], TOWER['yaw'], 9.4, 9.0))
        self.polys.append(quad(STATION['at'], STATION['yaw'], STATION['w'], STATION['d'], 9.4))
        for x, z, a in STALLS:
            self.polys.append(quad((x, z), facing(x, z), 4.2, 2.8, 1.4))
        a, b = np.array(BOWL['start']), np.array(BOWL['end'])
        self.polys.append(quad(tuple(a), math.atan2(*(a - b)), 6.0, float(np.linalg.norm(b - a)) + 5.0, 1.0))
        for at, r in ((STAND, 4.4), (FIRE, 4.6), (SIGN, 2.6), (IGLOO, 3.6), (FORT, 5.2), (WELL, 1.6), (HUT, 4.0), (LOGO, 3.0), ((LOGO[0] + 3.4, LOGO[1] + 3.0), 2.6), (CRYSTALS, 2.6), (HOOP, 2.2), (SWIRL, 2.2)):
            self.discs.append((at, r))
        for a in RING:
            self.discs.append((polar(a, 25.4), 0.9))
        self.polys.append(quad(SLEIGH, math.pi, 3.6, 11.0, 2.0))
        p, _, _, side, picks = bents()
        self.legs = [(float(p[k, 0]), float(p[k, 2])) for k in picks]
        for at in self.legs:
            self.discs.append((at, 1.6))
        self.rail = p[::8, [0, 2]]
        xs = np.arange(self.X0, self.X1 + 1e-6, self.STEP)
        zs = np.arange(self.Z0, self.Z1 + 1e-6, self.STEP)
        self.gx, self.gz = np.meshgrid(xs, zs)
        solid = np.zeros(self.gx.shape, bool)
        for q in self.polys:
            hit = np.zeros(self.gx.shape, bool)
            for (x0, z0), (x1, z1) in zip(q, q[1:] + q[:1]):
                if z0 == z1:
                    continue
                cross = ((z0 > self.gz) != (z1 > self.gz)) & (self.gx < (x1 - x0) * (self.gz - z0) / (z1 - z0) + x0)
                hit ^= cross
            solid |= hit
        for at, r in self.discs:
            solid |= np.hypot(self.gx - at[0], self.gz - at[1]) < r
        road = lane_field(self.gx, self.gz) < 0
        self.solid, self.road = spread(solid, self.STEP), spread(road, self.STEP)

    def _look(self, grid, x, z):
        i = int(round((z - self.Z0) / self.STEP))
        j = int(round((x - self.X0) / self.STEP))
        if 0 <= i < grid.shape[0] and 0 <= j < grid.shape[1]:
            return float(grid[i, j])
        return 0.0

    def gap(self, x, z, lanes_=True):
        best = self._look(self.solid, x, z)
        for at, r in self.extra:
            best = min(best, math.hypot(x - at[0], z - at[1]) - r)
        return min(best, self._look(self.road, x, z)) if lanes_ else best

    def under_rail(self, x, z):
        return float(np.min(np.hypot(self.rail[:, 0] - x, self.rail[:, 1] - z)))

    def take(self, x, z, r):
        self.extra.append(((x, z), r))
