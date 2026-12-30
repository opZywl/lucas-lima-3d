import math

import numpy as np

import lair_slide as slide
from costa_field import F4, Grid, facets, noise
from santuario_clay import cut, egg, join, limb, meet, shell

FLOOR = 84.0
TAU = math.tau
LOW, HIGH = (-100.0, 36.0, -98.0), (110.0, 204.0, 80.0)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def at(v, xs, ys):
    return np.interp(v, xs, ys).astype(F4)


def rope(x, y, z, path, radii, r=0.0):
    out = None
    for a, b, ra, rb in zip(path[:-1], path[1:], radii[:-1], radii[1:]):
        d = limb(x, y, z, a, b, ra, rb)
        out = d if out is None else (np.minimum(out, d) if not r else join(out, d, r))
    return out


def spun(x, y, spot, turn):
    c, s = math.cos(turn), math.sin(turn)
    u, v = x - spot[0], y - spot[1]
    return u * c + v * s, v * c - u * s


def slab(u, v, a, b, r):
    p, q = np.abs(u) - a + r, np.abs(v) - b + r
    return np.hypot(np.maximum(p, 0), np.maximum(q, 0)) + np.minimum(np.maximum(p, q), 0) - r


def super_(u, v, power):
    return (np.abs(u) ** power + np.abs(v) ** power) ** (1 / power)


LIFT = 2.5
HORNS = {
    1: ([(24, 146, -10), (36, 151, -10), (47, 159, -10), (54, 169, -11), (56.5, 178.5, -13)], [11.5, 10.0, 8.0, 6.0, 4.4]),
    -1: ([(-24, 146, -10), (-37, 150.5, -9), (-50, 158, -9), (-58, 169, -11), (-59.5, 181, -14), (-54.5, 192, -17), (-47, 200, -19)], [11.5, 10.2, 8.3, 6.3, 4.4, 2.6, 0.5])
}
CREST = [(90, 1.42), (47, 1.55), (4, 1.72), (-40, 2.0), (-88, 1.62), (-137, 2.1), (175, 1.66), (132, 1.55)]
PEAKS = [
    ((41, 153, -38), 6, (1.7, 2.3), 9, 0.8),
    ((-45, 150, -36), 6, (1.7, 2.3), 14, 0.1),
    ((-13, 168, -48), 6, (1.7, 2.2), 21, 0.5),
    ((26, 175, -28), 5, (1.8, 2.5), 33, 0.2)
]
RIDGES = [
    ((8, 192, -18), (56, 56, -82), 1.75),
    ((3, 190, -18), (-34, 66, -90), 1.75),
    ((41, 151, -38), (92, 48, -14), 1.7),
    ((37, 139, -12), (66, 48, 30), 1.75),
    ((35, 90, -2), (35, 50, 48), 1.9),
    ((-45, 148, -36), (-90, 82, -30), 1.6),
    ((-37, 137, -12), (-66, 56, 14), 1.75),
    ((-35, 90, -2), (-33, 52, 40), 1.9)
]
CRACKS = [
    ([(3.5, 160, 2), (8.5, 157, 12), (4.0, 151, 21), (10.0, 145, 25.5), (6.5, 139, 28), (12.0, 133.5, 30), (10.0, 126, 33)], 1.9),
    ([(10.0, 145, 25.5), (17, 142.5, 23), (20, 137, 24)], 1.2),
    ([(4.0, 151, 21), (-3, 147, 25), (-4.5, 142, 27)], 1.0)
]
SPLITS = [
    ([(-9.5, 84.5, 58.5), (-7.5, 80, 60.5), (-10.5, 76, 60), (-8.0, 71.5, 57)], 1.15),
    ([(15.5, 84.5, 51), (17.5, 79.5, 52), (15.0, 75, 51.5)], 0.95),
    ([(-22.5, 84.5, 33), (-24.5, 79.5, 31), (-23.5, 75, 34)], 0.95)
]


ARCH = [(54, 97, -14), (67, 92.5, -9), (79, 89.5, -4), (90, 83, 0.5), (97, 68, 3.5), (100, 46, 4.5)], [12.5, 10.0, 8.2, 7.2, 6.4, 7.5]


def flare(drop):
    return at(drop, [-20, 0, 60, 100, 135, 175, 240], [-20, 0, 61, 97, 124, 146, 170])


def pyramid(x, z, spot, sides, slopes, seed, spin):
    dice = np.random.default_rng(seed)
    cx, top, cz = spot
    dx, dz = x - cx, z - cz
    drop = None
    for j in range(sides):
        a = (j + dice.uniform(-0.28, 0.28)) * TAU / sides + spin
        steep = dice.uniform(*slopes)
        one = (dx * F4(math.cos(a)) + dz * F4(math.sin(a))) * F4(steep)
        drop = one if drop is None else np.maximum(drop, one)
    return top - flare(drop)


def arete(x, z, a, b, slope):
    ax, ay, az = a
    bx, by, bz = b
    way = (bx - ax, bz - az)
    long = way[0] ** 2 + way[1] ** 2
    t = ((x - ax) * way[0] + (z - az) * way[1]) / long
    s = np.clip(t, 0, 1)
    away = np.hypot(x - ax - way[0] * s, z - az - way[1] * s)
    sag = 1.16 * s - 0.16 * s * s
    return ay + (by - ay) * sag - away * slope


def crest(x, z):
    dx, dz = x - 5, z + 7
    drop = None
    for deg, steep in CREST:
        one = (dx * F4(math.cos(math.radians(deg))) + dz * F4(math.sin(math.radians(deg)))) * F4(steep)
        drop = one if drop is None else np.maximum(drop, one)
    high = 200.5 - flare(drop)
    edge = 26.5 - 0.0125 * x * x + 1.8 * np.sin(x * 0.36 + 0.6) + 1.1 * np.sin(x * 0.85 + 2)
    return np.minimum(high, 151.5 + (np.maximum(edge + 1.5, -14) - z) * 5.0)


def massif(x, z):
    high = crest(x, z)
    for spot, sides, slopes, seed, spin in PEAKS:
        high = np.maximum(high, pyramid(x, z, spot, sides, slopes, seed, spin))
    for a, b, slope in RIDGES:
        high = np.maximum(high, arete(x, z, a, b, slope))
    turn = np.degrees(np.arctan2(x, z))
    reach = at(turn, [-180, -160, -140, -95, -55, -25, 0, 25, 55, 90, 130, 160, 180], [77, 79, 80, 86, 66, 56, 66, 60, 58, 78, 86, 82, 77])
    return np.minimum(high, 86 + (reach - np.hypot(x, z)) * 2.4)


def bare(x, y, z):
    ax = np.abs(x)
    wide = at(y, [60, 78, 88, 100, 113, 126, 141, 146, 152], [24, 25, 28.5, 32, 36.5, 36, 36.5, 33, 26])
    top = 149.0 - 0.0085 * x * x + 1.5 * np.sin(x * 0.36 + 0.6) + 1.0 * np.sin(x * 0.85 + 2)
    back = at(ax, [0, 26, 33, 38], [-8, -6, -1, 3])
    return meet(meet((ax - wide) * 0.9, back - z, 2), np.maximum(y - top, 66 - y), 2)


def ledges(x, y, z):
    calm = noise(x, y * 0.4, z, 46, 5)
    level = y + 0.24 * x - 0.13 * z + 7.0 * calm
    much = np.clip(0.55 + 1.1 * noise(x + 70, y * 0.5, z, 30, 9), 0, 1.15)
    turn = level * TAU / 15.5
    return (np.sin(turn) + 0.32 * np.sin(2 * turn + 0.9)) * much * 1.55 * at(y, [50, 160, 182, 200], [1, 1, 0.55, 0.1])


def verge(x, y, z):
    turn = np.degrees(np.arctan2(x, z))
    edge = at(turn, [-180, -165, -150, -135, -122, -100, -40, -22, -8, 0, 15, 30, 46, 58, 70, 90, 140, 155, 165, 180], [92, 90, 92, 90, 100, 130, 130, 84, 66, 60, 58, 62, 59, 68, 82, 100, 104, 101, 99, 92])
    lean = at(np.abs(turn - 12), [0, 60, 100], [0.55, 0.5, 0.12])
    drop = 52 - y
    return (np.hypot(x, z) - edge - np.where(drop > 0, drop * lean, drop * 0.1)) * 0.8


def base(x, y, z):
    return meet(cut((y - massif(x, z)) * 0.42, bare(x, y, z), 2.5), verge(x, y, z), 2.0)


def pillar(x, y, z):
    wide = at(y, [36, 50, 58, 66, 73, 80], [44, 35, 28.5, 23.5, 20.5, 19.5])
    front = at(y, [36, 44, 50, 58, 66, 73, 80], [74, 68, 63, 58.5, 55.5, 53, 53])
    turn = np.arctan2(x, z - 16)
    ribs = 1 - np.abs(np.sin(turn * 4.5 + 0.4 + y * 0.02))
    d = (super_(x / wide, (z - 6) / (front - 6), 2.3) - 1) * 20 - 3.0 * ribs ** 1.3 + 1.2
    return meet(d * 0.8, y - 80, 1)


def mandible(x, y, z):
    ax = np.abs(x)
    tall = smooth(70, 84, y)
    u = ax / (21.5 + 1.5 * tall)
    v = (z - 22) / (36.0 + 2.5 * tall)
    outer = (super_(u, np.maximum(v, 0), 2.5) - 1) * 21
    turn = np.arctan2(x, z - 20)
    outer = outer + 0.55 * np.cos(turn * 12.5) * smooth(74.5, 80, y) - 0.9 * smooth(79, 76, np.abs(y - 77) + 75)
    under = at(z, [6, 22, 38, 52, 62], [80, 76.5, 75, 71.5, 71]) - y
    d = meet(outer, under, 2.2)
    d = join(d, egg(ax - 5.4, y - 74.2, z - 55.8, (6.4, 6.0, 5.6)), 1.6)
    d = join(d, egg(ax - 18.8, y - 77, z - 30, (6.2, 6.0, 9.0)), 2.0)
    d = np.maximum(d, 2 - z)
    return meet(d, y - FLOOR, 0.7)


def ramus(x, y, z):
    ax = np.abs(x)
    middle = at(y, [74, 84, 96, 110], [20, 14, 5, 1])
    d = slab(ax - at(y, [74, 84, 96, 110], [21.5, 23.5, 27.5, 30]), z - middle, 3.0, at(y, [74, 84, 96, 110], [12, 8.4, 6.4, 5.0]), 1.8)
    return meet(d * 0.9, np.abs(y - 93) - 18, 1.5)


def brow(x, y, z):
    ax = np.abs(x)
    high = at(ax, [0, 5, 12, 22, 33, 38], [121.2, 121.8, 125.2, 131.4, 138.0, 139.5])
    ahead = at(ax, [0, 5, 14, 24, 31, 36], [26.6, 27.6, 26.2, 21.2, 12.6, 4])
    tall = at(ax, [0, 6, 20, 34], [3.4, 4.3, 4.4, 3.2])
    p, q = y - high, z - ahead
    under = -p - tall + 0.10 * q
    front = q - 7.2 + 0.16 * p
    roof = p * 0.86 + q * 0.51 - 4.6
    d = meet(meet(under, front, 1.4), roof, 2.0)
    return np.maximum(np.maximum(d * 0.86, -q - 9), ax - 36)


def cranium(x, y, z):
    ax = np.abs(x)
    up = smooth(112, 142, y)
    k = ((ax / (31.5 + 3.0 * up)) ** 2.3 + (np.abs(y - 131) / 31.0) ** 2.3 + (np.abs(z + 5) / 33.0) ** 2.3) ** (1 / 2.3)
    return (k - 1) * 30


def sockets(x, y, z):
    ax = np.abs(x)
    u, v = spun(ax, y, (14.6, 114.2), 0.22)
    front = (super_(u / 9.8, v / 8.6, 2.5) - 1) * 8.6
    d = np.maximum(front + smooth(20, 34, z) * -0.6, 9.5 - z)
    u, v = spun(ax, y, (15.4, 113.8), 0.18)
    return np.minimum(d, egg(u, v, z - 14.5, (11.2, 9.2, 8.5)))


def nose(x, y, z):
    left = (x + 0.2) * -0.90 + (y - 112.6) * 0.436
    right = (x - 0.2) * 0.92 + (y - 113.4) * 0.39
    low = 101.4 - y + 0.12 * x
    d = np.maximum(np.maximum(left, right), low)
    d = np.minimum(d, np.maximum(np.hypot(x - 4.6, y - 102.2) - 2.6, -99))
    septum = np.maximum(np.abs(x + 0.35) - 0.75, y - 105.8)
    d = np.maximum(d, -septum)
    return np.maximum(d, 17 - z)


def skull(x, y, z):
    ax = np.abs(x)
    y = y - LIFT
    d = cranium(x, y, z)
    wide = at(y, [94, 100, 106, 112, 124, 130], [17.5, 18.5, 24.5, 26.5, 27.5, 27])
    face = (super_(ax / wide, (z - 6) / 22.0, 2.7) - 1) * 21
    face = meet(face * 0.9, np.abs(y - 111.5) - 17.5, 2)
    d = join(d, face, 5)
    cheek = rope(ax, y, z, [(8, 107.2, 27.5), (19, 105.4, 25), (28.5, 107.5, 15.5), (33.0, 113.5, 4), (32.5, 121, -8)], [3.2, 4.8, 5.2, 4.2, 3.6], 1.2)
    d = join(d, cheek, 2.4)
    d = cut(d, egg(ax - 35.5, y - 123.5, z - 10, (7.5, 7.5, 9.5)), 2.2)
    d = cut(d, egg(ax - 28.5, y - 97.2, z - 21, (9.8, 5.6, 14)), 2.5)
    gum = (super_(ax / 18.2, (z - 12) / 21.4, 2.4) - 1) * 18
    gum = meet(gum + 0.38 * np.cos(x * TAU / 4.35), np.abs(y - 100.6) - 6.0, 1.6)
    d = join(d, gum, 2.4)
    d = cut(d, sockets(x, y, z), 0.9)
    d = join(d, brow(x, y, z), 2.6)
    d = np.maximum(d, -(sockets(x, y, z) + 1.6 + 0.35 * np.maximum(y - 117, 0)))
    d = join(d, rope(x, y, z, [(0, 122, 30.0), (0, 112.6, 33.0)], [4.2, 2.6]), 1.6)
    d = cut(d, nose(x, y, z), 0.5)
    return d


def broken(x, y, z):
    a = (x + 22) * -0.35 + (y - 151) * 0.72 + (z - 15) * 0.6
    b = (x + 20) * 0.8 + (y - 151) * 0.45 - (z - 12) * 0.15 - 6.0
    c = -(x + 26) * 0.55 - (y - 148) * 0.65 + (z - 10) * 0.1 - 5.5
    e = -(z - 6) * 0.9 - (y - 150) * 0.1 - 6.0
    return np.maximum(np.maximum(-a - 3.2, b), np.maximum(c, e))


def horns(x, y, z):
    out = None
    for side, (path, radii) in HORNS.items():
        d = rope(x, y, z, path, radii, 1.0)
        if side > 0:
            d = np.maximum(d, (x - 55) * 0.42 + (y - 176.5) * 0.9 + 1.3 * np.sin(x * 1.1 + z * 0.9))
        out = d if out is None else np.minimum(out, d)
    lift = (y * 0.75 + 0.8 * np.abs(x)) / 4.4 + 0.3 * np.sin(z * 0.45 + y * 0.12)
    step = lift - np.floor(lift)
    return out + (0.85 * step - 0.3) * smooth(-2, 1, out + 2.5)


def rough(x, y, z, size, seed, much, squash=1.25):
    return much * facets(np.asarray(x, F4), np.asarray(y, F4), np.asarray(z, F4), size, seed, squash)


def mouth(x, y, z):
    ax = np.abs(x)
    high = 95.6 + LIFT - 2.4 * (ax / 15.5) ** 2
    gap = meet(np.maximum(ax - 15.5, y - high), FLOOR - y, 0.2)
    return np.maximum(gap, np.maximum(6 - z, z - 70))


def cave(x, y, z):
    ax = np.abs(x)
    flat = super_(ax / 19.4, (z + 2) / 25.0, 2.5)
    v = np.maximum(y - FLOOR, 0) / 21.0
    d = (super_(flat, v, 2.2) - 1) * 18
    return d + 0.9 * np.sin(z * 0.42 + y * 0.18) * np.sin(y * 0.33 + ax * 0.2)


def sill(x, y, z):
    d = (super_(np.abs(x) / 22.0, (z + 2) / 27.5, 2.5) - 1) * 20
    return np.maximum(np.maximum(d, y - FLOOR), 74 - y)


def mass(x, y, z):
    d = join(base(x, y, z), pillar(x, y, z), 3)
    d = join(d, np.where(x > 20, slide.shelf(x, y, z), 40).astype(F4), 2.5)
    return join(d, rope(x, y, z, *ARCH, 2.5), 3)


def plain(x, y, z):
    bone = np.minimum(join(skull(x, y, z), ramus(x, y, z), 1.6), mandible(x, y, z))
    d = np.minimum(np.minimum(mass(x, y, z), bone), horns(x, y, z))
    return np.minimum(np.maximum(d, -slide.gorge(x, y, z)), sill(x, y, z))


def outside(x, y, z):
    rock = mass(x, y, z)
    calm = at(y, [40, 56, 72], [0.25, 0.45, 1.0])
    rock = rock + calm * (ledges(x, y, z) * smooth(20, 34, np.hypot(x, z - 30)) + rough(x, y, z, 24, 7, 2.3, 1.6)) + rough(x, y, z, 12, 11, 0.5, 1.4)
    rock = np.maximum(rock, verge(x, y, z) + 1.2 + rough(x, y, z, 12, 11, 0.8, 1.4))
    bone = join(skull(x, y, z), ramus(x, y, z), 1.6)
    bone = bone + rough(x, y, z, 9.5, 23, 0.62)
    bone = cut(bone, broken(x, y, z) + rough(x, y, z, 5, 29, 0.8), 0.3)
    for path, wide in CRACKS:
        bone = cut(bone, rope(x, y, z, path, np.linspace(wide, wide * 0.42, len(path))), 0.3)
    spike = horns(x, y, z) + rough(x, y, z, 6.0, 31, 0.7)
    lip = mandible(x, y, z)
    for path, wide in SPLITS:
        lip = cut(lip, rope(x, y, z, path, np.linspace(wide, wide * 0.4, len(path))), 0.25)
    lip = np.maximum(lip + rough(x, y, z, 7.0, 41, 0.9) * smooth(83.6, 81.0, y), y - FLOOR)
    d = join(rock, bone, 0.9)
    d = cut(join(d, spike, 2.0), slide.gorge(x, y, z) + rough(x, y, z, 8, 67, 0.55), 0.5)
    d = np.minimum(d, sill(x, y, z))
    return np.maximum(np.minimum(d, lip), -np.maximum(np.maximum(np.abs(x) - 21, FLOOR - y), np.maximum(24 - z, y - 95)))


def hollow(x, y, z):
    return np.maximum(np.minimum(cave(x, y, z), mouth(x, y, z)), FLOOR - y)


def air(x, y, z):
    d = join(cave(x, y, z), mouth(x, y, z), 2.0)
    d = d + rough(x, y, z, 6.0, 53, 0.7) * smooth(FLOOR + 0.6, FLOOR + 2.6, y)
    return np.maximum(d, FLOOR - y)


def field(h, inner=True, low=LOW, high=HIGH):
    rough_ = Grid(low, high, h * 2)
    wide = rough_.full(9.0)
    for i in range(0, rough_.n[0], 8):
        x, y, z = (np.broadcast_to(v, (len(rough_.ax[0][i:i + 8]),) + rough_.n[1:]).astype(F4) for v in (rough_.x[i:i + 8], rough_.y, rough_.z))
        d = plain(x, y, z).astype(F4)
        if inner:
            d = np.maximum(d, -hollow(x, y, z))
        wide[i:i + 8] = np.clip(d, -40, 40)
    g = Grid(low, np.array(low) + (np.array(rough_.n) - 1) * h * 2, h)
    out = g.full(9.0)
    for i in range(0, g.n[0], 6):
        shape = (len(g.ax[0][i:i + 6]),) + g.n[1:]
        x, y, z = (np.broadcast_to(v, shape).astype(F4) for v in (g.x[i:i + 6], g.y, g.z))
        p = np.stack([x.ravel(), y.ravel(), z.ravel()], 1)
        d = rough_.sample(wide, np.minimum(p, rough_.lo + (np.array(rough_.n) - 1) * rough_.voxel - 1e-3).astype(F4), 9.0).reshape(shape).astype(F4)
        near = np.abs(d) < 5.0 + h
        q = (x[near], y[near], z[near])
        own = outside(*q)
        if inner:
            own = np.maximum(own, -air(*q))
        d[near] = own
        out[i:i + 6] = np.clip(d, -9, 9)
    return g, out


def surface(g, values, relax=2):
    def f(x, y, z):
        p = np.stack([np.ravel(x), np.ravel(y), np.ravel(z)], 1).astype(F4)
        return g.sample(values, p, 9.0).reshape(np.shape(x))
    lo = g.lo.astype(float)
    hi = lo + (np.array(g.n) - 1) * g.voxel - 1e-3
    return shell(f, lo, hi, g.voxel, relax)
