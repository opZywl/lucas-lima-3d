import math
import numpy as np
from life_shape import TAU, ZONE, unit
from dragons_shape import SIDES, at, flow, rig

NECKS = (
    ('a', (-0.17, 0.36, -0.7), (-0.14, 0.9, -0.36), 2.02, 0.155, 1.16, 'friend'),
    ('b', (0.24, 0.35, -0.64), (0.26, 0.92, -0.26), 1.72, 0.145, 1.02, 'envy'),
    ('c', (-0.54, 0.27, -0.36), (-0.52, 0.82, -0.24), 1.36, 0.12, 0.86, 'copy'),
    ('d', (0.58, 0.27, -0.28), (0.54, 0.8, -0.26), 1.52, 0.14, 1.06, 'bite'),
    ('e', (-0.26, 0.42, 0.08), (-0.4, 0.86, 0.2), 1.14, 0.135, 0.98, 'sleep')
)


def marulho_rig():
    rows = [('body', None, 0, 0, 0), ('tail', 'body', 0, 0.0, 1.0)]
    for key, root, way, long, _, _, _ in NECKS:
        way = unit(np.asarray(way, float))
        last = 'body'
        for i in range(5):
            name = f'{key}{i + 1}' if i < 4 else f'{key}H'
            spot = np.asarray(root) + way * long * i / 4
            rows.append((name, last, *spot))
            last = name
        rows.append((f'{key}J', last, *(np.asarray(root) + way * long + np.array((0, -0.05, -0.05)))))
    return rig(*rows)


MARULHO_RIG = marulho_rig()
FOSSA_RIG = rig(
    ('body', None, 0, 0, 0),
    ('legA1?', 'body', 0.84, 0.0, -0.42), ('legA2?', 'legA1?', 1.6, 0.76, -0.78), ('legA3?', 'legA2?', 2.2, -0.26, -1.04),
    ('legB1?', 'body', 0.96, 0.0, 0.04), ('legB2?', 'legB1?', 1.76, 0.9, 0.06), ('legB3?', 'legB2?', 2.4, -0.2, 0.08),
    ('legC1?', 'body', 0.82, 0.0, 0.46), ('legC2?', 'legC1?', 1.56, 0.8, 0.88), ('legC3?', 'legC2?', 2.12, -0.24, 1.2),
    ('arm1?', 'body', 0.5, -0.02, -0.66), ('arm2?', 'arm1?', 1.0, 0.16, -1.08), ('fist?', 'arm2?', 0.74, 0.02, -1.6),
    ('stalk1', 'body', 0, 0.42, -0.42), ('stalk2', 'stalk1', 0, 1.0, -0.5), ('stalk3', 'stalk2', 0, 1.42, -0.86), ('lamp', 'stalk3', 0, 1.42, -1.36),
    ('jaw?', 'body', 0.15, -0.1, -0.8)
)


def facet(b, points, faces, zone, tie):
    points, faces = np.asarray(points, float), np.asarray(faces, int).reshape(-1, 3)
    flat = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    flat = np.round(flat / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-12), 2)
    zones = zone if isinstance(zone, np.ndarray) else np.zeros(len(faces), int)
    seen, spots, out = {}, [], []
    for face, way, own in zip(faces, flat, zones):
        row = []
        for corner in face:
            key = (int(corner), *way, int(own))
            if key not in seen:
                seen[key] = len(spots)
                spots.append(points[corner])
            row.append(seen[key])
        out.append(row)
    return b.add(np.array(spots), np.array(out), zone, tie)


def prism(b, foot, up, r, tall, side, top, tie, turn=0.0, n=6, lean=0.94, chip=0.0, plain=False):
    foot, up = np.asarray(foot, float), unit(np.asarray(up, float))
    lat = unit(np.cross(up, (0.0, 0.0, 1.0) if abs(up[2]) < 0.9 else (1.0, 0.0, 0.0)))
    way = np.cross(lat, up)
    a = np.linspace(0, TAU, n, endpoint=False) + turn
    disc = np.cos(a)[:, None] * lat + np.sin(a)[:, None] * way
    slope = (np.cos(a - turn * 1.7) * chip)[:, None] * up
    low, high = foot + disc * r - up * tall * 0.3, foot + disc * r * lean + up * tall + slope
    j = np.arange(n)
    k = (j + 1) % n
    if b.level or plain:
        points = np.vstack([low, high, high.mean(0)])
        faces = [np.stack([j, k, n + k], 1), np.stack([j, n + k, n + j], 1), np.stack([n + j, n + k, np.full(n, 2 * n)], 1)]
        zones = [side] * (2 * n) + [top] * n
    else:
        crown = foot + disc * r * lean * 0.78 + up * (tall + r * 0.1) + slope
        points = np.vstack([low, high, crown, crown.mean(0)])
        faces = [np.stack([j, k, n + k], 1), np.stack([j, n + k, n + j], 1), np.stack([n + j, n + k, 2 * n + k], 1), np.stack([n + j, 2 * n + k, 2 * n + j], 1), np.stack([2 * n + j, 2 * n + k, np.full(n, 3 * n)], 1)]
        zones = [side] * (2 * n) + [top] * (3 * n)
    return facet(b, points, np.concatenate(faces), np.array([ZONE[z] for z in zones]), tie)


def boulder(b, spot, r, zone, tie, seed, k=(1, 1, 1), n=8, rows=5, rough=0.13):
    dice = np.random.default_rng(seed)
    n, rows = b.few(n), b.few(rows, 3)
    t, a = np.linspace(0, math.pi, rows + 1), np.linspace(0, TAU, n, endpoint=False)
    points = [(0, -1, 0)] + [(math.sin(q) * math.cos(w + q), -math.cos(q), math.sin(q) * math.sin(w + q)) for q in t[1:-1] for w in a] + [(0, 1, 0)]
    points = np.array(points) * (1 - rough + dice.random((len(points), 1)) * rough * 2)
    last, faces = len(points) - 1, []
    for j in range(n):
        j2 = (j + 1) % n
        faces += [(0, 1 + j, 1 + j2), (last, last - n + j2, last - n + j)]
        for i in range(rows - 2):
            p, q = 1 + i * n, 1 + (i + 1) * n
            faces += [(p + j, q + j, q + j2), (p + j, q + j2, p + j2)]
    return facet(b, points * np.asarray(k) * r + np.asarray(spot, float), faces, zone, tie)


def surface(rows, under=1.0):
    zs = np.array([r[0] for r in rows])
    order = np.argsort(zs)

    def on(x, z):
        y, w, h = (np.interp(z, zs[order], np.array([r[i] for r in rows])[order]) for i in (1, 2, 3))
        return y + h * math.sqrt(max(0.0, 1 - min(1, abs(x) / max(w, 1e-6)) ** 2)), w, h
    return on


def branches(b, spot, up, size, zone, tie, seed, count=4, thick=0.1):
    dice = np.random.default_rng(seed)
    spot, up = np.asarray(spot, float), unit(np.asarray(up, float))
    if b.level:
        side = unit(np.cross(up, (0.3, 0.1, 1)))
        for k in (-1, 1):
            b.leaf(spot, spot + (up + side * k * 0.45) * size, size * 0.12, size * 0.09, zone, tie, n=5, shape=((0, 0.7), (0.6, 0.8), (1, 0.2)))
        return
    lat = unit(np.cross(up, (0.3, 0.1, 1)))
    way = np.cross(lat, up)
    for i in range(count):
        a = i * TAU / count + dice.random()
        out = lat * math.cos(a) + way * math.sin(a)
        long = size * (0.72 + dice.random() * 0.4)
        path = [spot, spot + up * long * 0.35 + out * long * 0.16, spot + up * long * 0.72 + out * long * 0.42, spot + up * long + out * long * 0.48]
        b.cord(path, [size * thick * k for k in (1.15, 0.95, 0.8, 0.55)], zone, tie, n=4)
        knot = path[2]
        b.cord([knot, knot + up * long * 0.12 + out * long * 0.22, knot + up * long * 0.34 + out * long * 0.3], [size * thick * k for k in (0.8, 0.66, 0.44)], zone, tie, n=4)


def petal(b, root, tip, wide, thick, zone, tie, share=None, facing=(0, 1, 0), shape=((0, 0.5), (0.5, 1.0), (1, 0.25)), bow=0.0):
    few = b.few
    b.few = lambda n, least=5: 4
    b.leaf(root, tip, wide, thick, zone, tie, share, facing=facing, shape=shape if not b.level else (shape[0], shape[len(shape) // 2], shape[-1]), n=4, bow=bow)
    b.few = few


def tooth(b, spot, way, long, r, tie):
    way = unit(np.asarray(way, float))
    lat = unit(np.cross(way, (0.2, 0.3, 1.0)))
    side = np.cross(way, lat)
    foot = np.array([np.asarray(spot) + (lat * math.cos(a) + side * math.sin(a)) * r for a in np.arange(4) * TAU / 4])
    waist = np.array([np.asarray(spot) + way * long * 0.6 + (lat * math.cos(a) + side * math.sin(a)) * r * 0.62 for a in np.arange(4) * TAU / 4])
    b.loft([foot, waist, np.repeat((np.asarray(spot) + way * long)[None], 4, 0)], 'horn', tie, caps=(False, False))


def barnacle(b, spot, up, r, tie):
    prism(b, spot, up, r, r * 1.1, 'white', 'ink', tie, n=5, lean=0.52, plain=True)


def ribbon(b, root, fall, wide, zone, tie, share=None, facing=(0, 0, -1), bow=0.05):
    petal(b, root, np.asarray(root, float) + fall, wide, wide * 0.18, zone, tie, share, facing, ((0, 0.7), (0.35, 1.0), (0.72, 0.7), (1, 0.12)), bow)


SKULL = [(0.13, 0.0, 0.1, 0.1), (0.04, 0.045, 0.172, 0.155), (-0.1, 0.075, 0.206, 0.172), (-0.24, 0.062, 0.196, 0.15), (-0.37, 0.026, 0.17, 0.108), (-0.49, -0.002, 0.156, 0.086), (-0.59, -0.012, 0.132, 0.07), (-0.655, -0.02, 0.08, 0.044)]
CHIN = [(0.0, -0.075, 0.12, 0.05), (-0.16, -0.105, 0.158, 0.062), (-0.36, -0.108, 0.146, 0.054), (-0.52, -0.098, 0.122, 0.044), (-0.615, -0.09, 0.07, 0.028)]


def face(b, key, spot, k, kind):
    head, jaw = f'{key}H', f'{key}J'
    spot = np.asarray(spot, float)
    big = {'bite': 1.22, 'copy': 0.92}.get(kind, 1.0)
    put = lambda x, y, z: spot + np.array((x, y, z)) * k
    rows = [(spot[2] + z * k, spot[1] + y * k, w * k, h * k) for z, y, w, h in SKULL]
    b.loaf(rows, lambda t, u: 'dark' if 0.17 < u < 0.33 and t > 0.1 else ('soft' if 0.56 < u < 0.94 else 'fur'), head, n=12, x=spot[0], under=0.72, power=2.35)
    low = 0.0 if kind != 'bite' else -0.012
    rows = [(spot[2] + (z * (1.0 if kind != 'bite' else 1.08)) * k, spot[1] + (y + low) * k, w * k * big, h * k * big) for z, y, w, h in CHIN]
    b.loaf(rows, lambda t, u: 'blush' if 0.08 < u < 0.42 else 'soft', jaw, n=9, x=spot[0], under=1.1, power=2.2)
    sleepy, cross = kind == 'sleep', kind == 'envy'
    for s, _ in SIDES:
        wide = {'friend': 0.082, 'copy': 0.078}.get(kind, 0.066) * k
        eye, look = put(0.146 * s, 0.158, -0.205), at(s, 0.7, 0.4, -0.6)
        b.orb(eye, wide, look, tie=head, hole=0.5 if kind != 'friend' else 0.62, wide=0.86, tall=1.08, deep=0.66, spark=0.3 if not cross else 0.2, n=12)
        rest = {'sleep': 1, 'envy': 28, 'bite': 34, 'friend': 58, 'copy': 52}[kind]
        b.lid(eye, wide, look, 'fur', tie=head, tall=1.08, deep=0.66, rest=rest, shut=rest - 6, tilt=24 if cross else (12 if kind == 'bite' else (-14 if kind == 'friend' else -5)), puff=1.13, n=7, rows=2)
        if not b.level:
            b.lid(eye, wide, look, 'fur', tie=head, tall=1.08, deep=0.66, rest=44 if not sleepy else 24, shut=40, low=True, puff=1.1, n=6, rows=1)
        if not b.level:
            b.bead(put(0.05 * s, 0.045, -0.615), 0.017 * k, 'ink', head, 6, 4, (1, 0.7, 1.3), up=at(s, 0.5, 0.8, -0.3))
        fins = ((0.36, 0.13, 0.2), (0.42, -0.02, 0.26), (0.32, -0.15, 0.2)) if not b.level else ((0.42, 0.02, 0.26),)
        for i, (x, y, z) in enumerate(fins):
            petal(b, put(0.15 * s, 0.03 - i * 0.03, 0.0), put(x * s, y + 0.03, z), 0.055 * k * (1.5 if b.level else 1), 0.016 * k, 'blush' if kind != 'envy' else 'gear', head, facing=at(s, 0.2, 1, 0.4), shape=((0, 0.5), (0.55, 1.0), (1, 0.3)), bow=0.02 * k)
        up_teeth = ((0.1, -0.05, -0.6, 0.075), (0.14, -0.05, -0.48, 0.055), (0.155, -0.05, -0.36, 0.045)) if not b.level else ((0.1, -0.05, -0.58, 0.085),)
        for x, y, z, r in up_teeth:
            tooth(b, put(x * s, y + 0.012, z), at(s, 0.1, -1, 0.05), r * k * 1.4, r * k * 0.4, head)
        if kind == 'bite':
            for x, z, r in ((0.13, -0.62, 0.15), (0.17, -0.48, 0.1), (0.185, -0.34, 0.075)) if not b.level else ((0.14, -0.6, 0.16),):
                tooth(b, put(x * s, -0.085, z), at(s, 0.24, 1, -0.05), r * k * 1.15, r * k * 0.32, jaw)
    if kind == 'friend':
        count = 9 if not b.level else 5
        for i in range(count):
            a = i * TAU / count
            mid = put(math.cos(a) * 0.06, 0.225, -0.06 + math.sin(a) * 0.06)
            petal(b, mid, mid + np.array((math.cos(a) * 0.17, 0.085, math.sin(a) * 0.17)) * k, 0.05 * k, 0.022 * k, 'gear' if i % 2 else 'blush', head, facing=(0, 1, 0), shape=((0, 0.5), (0.6, 1.0), (1, 0.4)), bow=0.03 * k)
        b.bead(put(0, 0.25, -0.06), 0.075 * k, 'mark', head, n=8, rows=4, k=(1, 0.6, 1))
    elif kind == 'envy':
        for i, (x, z, size) in enumerate(((0.0, -0.02, 0.4), (0.09, 0.04, 0.3), (-0.09, 0.04, 0.3))):
            branches(b, put(x, 0.2, z), (x * 2.4, 1, 0.35), size * k, 'blush', head, 31 + i, count=3)
    elif kind == 'copy':
        for s, _ in SIDES:
            path = flow([put(0.07 * s, 0.2, -0.04), put(0.1 * s, 0.36, 0.0), put(0.17 * s, 0.47, -0.05), put(0.22 * s, 0.5, -0.15)], 6 if not b.level else 4)
            b.tube(path, np.linspace(0.034, 0.026, len(path)) * k, 'mark', head, n=6)
            b.bead(put(0.225 * s, 0.5, -0.17), 0.055 * k, 'gear', head, n=7, rows=5)
    elif kind == 'bite':
        for x, z, r in ((0.05, 0.02, 0.05), (-0.07, -0.02, 0.042), (0.0, -0.1, 0.036), (-0.03, 0.08, 0.05)):
            barnacle(b, put(x, 0.215, z), (x, 1, 0.1), r * k, head)
        b.leaf(put(-0.05, 0.16, -0.52), put(-0.02, 0.32, -0.42), 0.05 * k, 0.045 * k, 'horn', head, facing=(0, 0, 1), n=6, shape=((0, 1.0), (0.55, 0.7), (1, 0.35)))
    else:
        locks = ((-0.13, 0.17, 0.0, -0.3), (-0.06, 0.21, 0.07, -0.38), (0.03, 0.22, 0.09, -0.4), (0.12, 0.18, 0.05, -0.34), (0.16, 0.12, -0.04, -0.26), (0.05, 0.225, -0.12, -0.2)) if not b.level else ((-0.1, 0.2, 0.05, -0.36), (0.08, 0.21, 0.05, -0.38))
        for x, y, z, fall in locks:
            ribbon(b, put(x, y, z), np.array((x * 1.4, fall, 0.05)) * k, 0.055 * k, 'mark', head, facing=(x, 0.2, 0.4), bow=0.06 * k)
        barnacle(b, put(0.1, 0.2, -0.16), (0.4, 1, 0), 0.04 * k, head)


def neck(b, key, root, way, long, thick, k, kind):
    root, way = np.asarray(root, float), unit(np.asarray(way, float))
    tie = ('body', f'{key}1', f'{key}2', f'{key}3', f'{key}4', f'{key}H')
    count = 12 if not b.level else 6
    run = np.linspace(-0.1, 1.0, count)
    path = [root + way * long * d for d in run]
    path[-1] = root + way * long + np.array((0, 0.0, -0.02))
    share = np.clip(0.5 + run * 4, 0, 5)
    share[-1] = 4.9
    radii = np.interp(run, (-0.1, 0.0, 0.2, 0.5, 0.8, 1.0), np.array((1.9, 1.42, 1.02, 0.84, 0.8, 0.94)) * thick)
    swell = radii * (1 + 0.05 * (np.arange(count) % 2))
    b.tube(path, swell, lambda t, u: 'soft' if 0.6 < u < 0.9 else ('dark' if 0.17 < u < 0.33 else 'fur'), tie, share, n=10, ends=(False, True), out=(0, 0.1, 1))
    fins = 7 if not b.level else 3
    for i in range(fins):
        d = 0.08 + i * 0.82 / (fins - 1)
        spot = root + way * long * d
        back = unit(np.array((0, 0.0, 1.0)) - way * way[2])
        r = float(np.interp(d, run, radii))
        size = r * (1.35 - 0.5 * abs(d - 0.4))
        petal(b, spot + back * r * 0.8, spot + back * (r + size) + way * size * 0.7, r * 0.66 * (1.5 if b.level else 1), r * 0.19, ('blush', 'gear')[i % 2], tie, ([0, 1], [0.5 + d * 4] * 2), facing=(1, 0, 0), shape=((0, 0.8), (0.55, 1.0), (1, 0.2)))
    dice = np.random.default_rng(ord(key))
    for i in range(3 if not b.level else 1):
        d = 0.2 + i * 0.24 + dice.random() * 0.06
        side = 1 if (i + ord(key)) % 2 else -1
        r = float(np.interp(d, run, radii))
        ribbon(b, root + way * long * d + np.array((side * r * 0.86, 0, 0)), np.array((side * 0.04, -0.34 - dice.random() * 0.12, -0.02)), 0.045, 'mark', tie, ([0, 1], [0.5 + d * 4] * 2), facing=(side, 0, 0))
    if not b.level:
        for i in range(4):
            d, a = 0.06 + dice.random() * 0.7, dice.random() * TAU
            out = unit(np.array((math.cos(a), 0, math.sin(a))) - way * (np.array((math.cos(a), 0, math.sin(a))) @ way))
            r = float(np.interp(d, run, radii))
            before = len(b.pieces)
            barnacle(b, root + way * long * d + out * r * 0.93, out, 0.032 + dice.random() * 0.018, tie[1 + min(3, int(d * 4))])
            b.pieces[before].joints[:], b.pieces[before].weights[:] = b.bones(tie, b.pieces[before].points, [0.5 + d * 4] * len(b.pieces[before].points))
    face(b, key, root + way * long, k, kind)


REEF = [(-1.0, 0.0, 0.36, 0.16), (-0.86, 0.05, 0.6, 0.29), (-0.6, 0.08, 0.8, 0.39), (-0.28, 0.09, 0.9, 0.45), (0.06, 0.08, 0.92, 0.47), (0.4, 0.05, 0.84, 0.42), (0.72, 0.0, 0.68, 0.33), (1.0, -0.05, 0.47, 0.24), (1.24, -0.1, 0.3, 0.17)]


def marulho(b):
    b.reach, b.detail = 0.1, 190
    b.loaf(REEF, lambda t, u: 'dark' if 0.12 < u < 0.38 else ('soft' if u > 0.55 else 'fur'), ('body', 'tail'), n=18, under=0.9)
    on = surface(REEF)
    for z, wide in ((-0.52, 0.2), (-0.24, 0.24), (0.08, 0.26), (0.4, 0.25), (0.7, 0.21), (0.96, 0.16))[:: 2 if b.level else 1]:
        for x in (-1, 0, 1) if not b.level else (0,):
            px = x * wide * 1.7
            y, w, h = on(px, z)
            up = unit(np.array((px / w ** 2, (y - 0.06) / h ** 2, 0.0)) if abs(px) > 1e-6 else np.array((0, 1.0, 0)))
            b.scute((px, y - 0.012, z + (0.12 if x else 0)), up, (0, 0, 1), wide * (0.86 if x else 1.0) * (2.0 if b.level else 1), wide * 0.92, 0.075, 'dark' if (x == 0) else 'fur', 'body' if z < 0.8 else ('body', 'tail'), n=7)
    dice = np.random.default_rng(12)
    growth = ((0.42, 0.24, 0.42, 'blush'), (-0.5, 0.36, 0.36, 'gear'), (0.06, 0.3, 0.3, 'blush'), (-0.16, 0.66, 0.34, 'blush'), (0.3, 0.7, 0.28, 'gear'), (0.66, 0.02, 0.3, 'gear'), (-0.7, 0.04, 0.28, 'blush'))
    for i, (x, z, size, zone) in enumerate(growth[: 7 if not b.level else 5]):
        y, w, h = on(x, z)
        branches(b, (x, y - 0.03, z), (x * 0.7, 1, 0.12), size, zone, 'body', 60 + i, count=4 if i < 4 else 3)
    for x, z, r, zone in ((0.18, 0.02, 0.15, 'gear'), (-0.34, -0.06, 0.12, 'mark'), (0.52, 0.5, 0.13, 'mark'), (-0.42, 0.78, 0.12, 'gear'), (0.74, -0.3, 0.1, 'mark')):
        y, _, _ = on(x, z)
        b.bead((x, y, z), r, zone, 'body', n=8, rows=4, k=(1, 0.72, 1))
    for x, z, count in ((0.62, 0.26, 4), (-0.66, 0.24, 3), (-0.02, 0.86, 4)):
        for i in range(count if not b.level else 1):
            a = i * TAU / count
            px, pz = x + math.cos(a) * 0.075, z + math.sin(a) * 0.075
            y, _, _ = on(px, pz)
            tall = 0.16 + dice.random() * 0.16
            path = [(px, y - 0.04, pz), (px + math.cos(a) * 0.02, y + tall * 0.6, pz), (px + math.cos(a) * 0.05, y + tall, pz + math.sin(a) * 0.03)]
            b.tube(path, [0.042, 0.046, 0.055], 'soft', 'body', n=7, ends=(False, False))
    count = 24 if not b.level else 9
    for i in range(count):
        a = i * TAU / count + 0.1
        z = 0.1 + math.sin(a) * 0.98
        y, w, h = on(0, z)
        x = math.cos(a) * 0.99 * w if abs(math.cos(a)) > 0.25 else math.cos(a) * w
        out = np.array((math.cos(a), 0, math.sin(a)))
        ribbon(b, (x, 0.13 + 0.05 * (i % 3), z), out * 0.06 + np.array((0, -0.32 - 0.08 * (i % 2), 0)), 0.062 if not b.level else 0.13, 'mark', ('body', 'tail'), facing=out, bow=0.05)
    for i in range(26 if not b.level else 0):
        x, z = (dice.random() * 2 - 1) * 0.8, dice.random() * 1.6 - 0.72
        y, w, h = on(x, z)
        if abs(x) > w * 0.94:
            continue
        up = unit(np.array((x / w ** 2, (y - 0.06) / h ** 2, 0.0)))
        barnacle(b, (x, y - 0.005, z), up, 0.036 + dice.random() * 0.03, 'body')
    tail = flow([(0, -0.06, 1.08), (0, 0.0, 1.36), (0, 0.16, 1.62), (0.05, 0.44, 1.82), (0.1, 0.74, 1.86)], 10 if not b.level else 5)
    b.tube(tail, np.linspace(0.2, 0.05, len(tail)), lambda t, u: 'dark' if 0.17 < u < 0.33 else 'fur', 'tail', n=9)
    for i, (x, z, y) in enumerate(((0.0, 0.1, 0.42), (0.17, 0.02, 0.36), (-0.15, 0.03, 0.36), (0.28, -0.04, 0.22), (-0.26, -0.03, 0.22))):
        root = np.array((0.09, 0.68, 1.86))
        petal(b, root, root + (x * 1.2, y, z), 0.08, 0.026, ('blush', 'gear')[i % 2], 'tail', facing=(0, 0, 1), shape=((0, 0.4), (0.62, 1.0), (1, 0.4)))
    for row in NECKS:
        neck(b, *row)


SHELL = [(-0.88, -0.01, 0.42, 0.13), (-0.78, 0.03, 0.68, 0.24), (-0.56, 0.07, 0.92, 0.34), (-0.26, 0.09, 1.06, 0.4), (0.06, 0.09, 1.1, 0.41), (0.38, 0.07, 1.0, 0.37), (0.64, 0.03, 0.78, 0.28), (0.82, 0.0, 0.48, 0.16), (0.9, -0.01, 0.24, 0.07)]


def crack(b, points, r, tie, out, share=None):
    b.cord(points if not b.level else points[::2], r if not b.level else r * 1.3, 'mark', tie, share, n=4, far=3, out=out, flat=0.6)


def limb(b, name, s, side, hip, knee, ankle, tip, thick, seed):
    ties = tuple(f'{name}{i}{side}' for i in (1, 2, 3))
    hip, knee, ankle, tip = (at(s, *p) for p in (hip, knee, ankle, tip))
    mid = (hip + knee) / 2 + np.array((0, 0.1, 0))
    b.tube([hip - (knee - hip) * 0.12, hip + (mid - hip) * 0.5, mid, knee + (mid - knee) * 0.3, knee], [thick * 1.05, thick, thick * 0.88, thick * 0.84, thick * 0.9], 'fur', ties[0], n=7)
    b.tube([knee, knee + (ankle - knee) * 0.3, knee + (ankle - knee) * 0.7, ankle], [thick * 0.86, thick * 0.92, thick * 0.74, thick * 0.6], 'fur', ties[1], n=7)
    b.tube([ankle, ankle + (tip - ankle) * 0.5, tip], [thick * 0.6, thick * 0.46, thick * 0.14], 'dark', ties[2], n=6)
    out = unit(np.array((s * 0.7, 0.8, 0.0)))
    dice = np.random.default_rng(seed)
    crown = ((0.0, 0.0, 1.15, 0.27), (0.09, 0.1, 0.8, 0.2), (0.02, -0.11, 0.82, 0.17), (-0.13, 0.03, 0.8, 0.14)) if not b.level else ((0.0, 0.0, 1.2, 0.27), (-0.1, 0.05, 0.8, 0.16))
    for x, z, r, tall in crown:
        prism(b, knee + np.array((x * s, 0.0, z)), out + np.array((x * s * 1.8, 0, z * 2.0)), thick * r * 0.8, tall, 'fur', 'dark', ties[0], turn=dice.random(), chip=0.02)
    shin = unit(ankle - knee)
    front = unit(np.array((s * 1.0, 0.25, 0.0)) - shin * (np.array((s * 1.0, 0.25, 0.0)) @ shin))
    for i, d in enumerate((0.26, 0.5, 0.74) if not b.level else (0.4,)):
        spot = knee + (ankle - knee) * d
        prism(b, spot + front * thick * 0.5, front - shin * 0.75, thick * (0.62 - i * 0.07), thick * 0.75, 'fur', 'dark' if i % 2 else 'soft', ties[1], turn=0.4 * i, chip=0.015)
    thigh = unit(knee - hip)
    for z in (1, -1):
        wing = np.array((0, 0, z * thick * 0.93))
        crack(b, [hip + (mid - hip) * d + wing + np.array((0, 0.045 * (-1) ** i, 0)) for i, d in enumerate((0.25, 0.5, 0.75, 1.0, 1.2))], 0.018, ties[0], (0, 0, z))
        crack(b, [knee + (ankle - knee) * d + wing * (0.96 - d * 0.2) + thigh * 0.05 * (-1) ** i for i, d in enumerate((0.12, 0.3, 0.46, 0.62, 0.8))], 0.018, ties[1], (0, 0, z))


def fossa(b):
    b.reach, b.detail = 0.12, 170
    b.loaf(SHELL, lambda t, u: 'mark' if 0.05 < u < 0.45 and 0.1 < t < 0.88 else 'fur', 'body', n=18, under=0.86, power=2.2)
    on = surface(SHELL)
    dice = np.random.default_rng(5)
    step = 0.205 if not b.level else 0.38
    for j in range(-8, 9):
        z = j * step * 0.866 - 0.02
        for i in range(-8, 9):
            x = i * step + (j % 2) * step / 2
            y, w, h = on(x, z)
            if abs(x) > w * 0.94 or z < -0.8 or z > 0.9:
                continue
            edge = math.hypot(x / 1.1, z / 0.84)
            peak = max(math.exp(-((x - 0.42) ** 2 + (z - 0.14) ** 2) * 9) * 0.34, math.exp(-((x + 0.36) ** 2 + (z - 0.28) ** 2) * 10) * 0.28, math.exp(-((x + 0.05) ** 2 + (z + 0.1) ** 2) * 14) * 0.12)
            tall = 0.045 + peak + dice.random() * 0.06
            up = unit(np.array((x * 0.75, 1.0, z * 0.55)))
            top = 'soft' if peak > 0.17 and dice.random() < 0.6 else 'dark'
            prism(b, (x, y - 0.03, z), up, step * 0.535, tall, 'fur', top, 'body', turn=TAU / 12, chip=0.014, lean=0.95)
    rim = 16 if not b.level else 8
    for i in range(rim):
        a = (i + 0.5) * TAU / rim
        if abs(math.sin(a) + 1) < 0.12:
            continue
        x, z = math.cos(a) * 1.08, math.sin(a) * 0.84
        prism(b, (x * 0.95, -0.03, z * 0.95), (math.cos(a), 0.22, math.sin(a)), 0.17 if not b.level else 0.27, 0.12 + 0.05 * (i % 3), 'fur', 'dark', 'body', turn=i * 0.7, chip=0.03)
    b.loaf([(-0.62, 0.17, 0.5, 0.15), (-0.8, 0.15, 0.46, 0.13), (-0.94, 0.11, 0.34, 0.085), (-1.02, 0.08, 0.16, 0.04)], 'fur', 'body', n=10, power=2.6)
    b.bead((0, -0.06, -0.8), 1.0, 'ink', 'body', n=10, rows=5, k=(0.34, 0.13, 0.12))
    crack(b, [(x, 0.155 - abs(x) * 0.12, -0.945 + abs(x) * 0.34) for x in (-0.4, -0.26, -0.13, 0.0, 0.13, 0.26, 0.4)], 0.014, 'body', (0, 0.4, -1))
    for s, side in SIDES:
        for x, y, z, r in ((0.075, 0.055, -0.95, 0.03), (0.17, 0.05, -0.915, 0.04), (0.275, 0.03, -0.85, 0.03)):
            b.bead(at(s, x, y, z), r, 'white', 'body', n=7, rows=5)
        b.leaf(at(s, 0.17, -0.06, -0.8), at(s, 0.04, -0.4, -1.0), 0.105, 0.055, 'dark', f'jaw{side}', facing=(0, 0.1, -1), n=7, shape=((0, 0.8), (0.4, 1.0), (0.8, 0.7), (1, 0.2)), bow=0.05)
        b.leaf(at(s, 0.3, -0.06, -0.72), at(s, 0.2, -0.34, -0.92), 0.08, 0.05, 'fur', f'jaw{side}', facing=(0, 0.1, -1), n=6, shape=((0, 0.8), (0.5, 1.0), (1, 0.25)), bow=0.04)
        limb(b, 'legA', s, side, (0.84, 0.0, -0.42), (1.6, 0.76, -0.78), (2.2, -0.26, -1.04), (2.42, -1.3, -1.2), 0.17, 1)
        limb(b, 'legB', s, side, (0.96, 0.0, 0.04), (1.76, 0.9, 0.06), (2.4, -0.2, 0.08), (2.62, -1.3, 0.1), 0.18, 2)
        limb(b, 'legC', s, side, (0.82, 0.0, 0.46), (1.56, 0.8, 0.88), (2.12, -0.24, 1.2), (2.32, -1.3, 1.36), 0.17, 3)
        shoulder, elbow, fist = at(s, 0.5, -0.02, -0.66), at(s, 1.0, 0.16, -1.08), at(s, 0.74, 0.02, -1.6)
        b.tube([shoulder - (elbow - shoulder) * 0.15, (shoulder + elbow) / 2 + (0, 0.05, 0), elbow], [0.18, 0.165, 0.16], 'fur', f'arm1{side}', n=7)
        b.tube([elbow, (elbow + fist) / 2 + at(s, 0.05, 0.03, 0), fist], [0.17, 0.155, 0.17], 'fur', f'arm2{side}', n=7)
        boulder(b, elbow, 0.2, 'fur', f'arm1{side}', 7, (1, 0.95, 1))
        prism(b, elbow + (0, 0.05, 0), at(s, 0.7, 0.8, 0.1), 0.13, 0.22, 'fur', 'dark', f'arm1{side}', turn=0.4, chip=0.02)
        boulder(b, fist + at(s, -0.03, 0.0, -0.14), 0.33, 'fur', f'fist{side}', 9, (1.0, 0.86, 1.12), n=9, rows=6)
        for x, y, r, tall in ((0.0, 0.05, 0.14, 0.2), (0.17, 0.02, 0.12, 0.15), (-0.17, 0.02, 0.12, 0.16), (0.08, -0.13, 0.11, 0.13), (-0.09, -0.13, 0.11, 0.14)) if not b.level else ((0.0, 0.0, 0.2, 0.2),):
            prism(b, fist + at(s, -0.03 + x, y, -0.36), at(s, x * 1.6, y * 1.2, -1), r, tall, 'fur', 'dark', f'fist{side}', turn=x * 5, chip=0.02)
        crack(b, [fist + at(s, -0.03 + math.cos(a) * 0.33, 0.27 * math.sin(a) + 0.02, -0.12 + 0.05 * (-1) ** i) for i, a in enumerate(np.linspace(-0.5, 2.9, 7))], 0.02, f'fist{side}', at(s, 0.2, 1, 0))
        crack(b, [elbow + (fist - elbow) * d + np.array((0, 0.155, 0.04 * (-1) ** i)) for i, d in enumerate((0.1, 0.3, 0.5, 0.7, 0.86))], 0.017, f'arm2{side}', (0, 1, 0))
    joints = [np.array(p, float) for p in ((0, 0.3, -0.42), (0, 0.42, -0.42), (0, 0.74, -0.42), (0, 1.0, -0.5), (0, 1.25, -0.64), (0, 1.42, -0.86), (0, 1.49, -1.12), (0, 1.42, -1.36))]
    path = flow(joints, 14 if not b.level else 7)
    run = np.linspace(0, 7, len(path))
    share = np.interp(run, (0, 1, 2, 3, 4, 5, 6, 7), (0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.6))
    b.tube(path, np.interp(run, (0, 1, 3, 5, 7), (0.13, 0.085, 0.06, 0.05, 0.036)), lambda t, u: 'mark' if int(t * 16) in (5, 9, 12) and 0.55 < u < 0.95 else 'fur', ('body', 'stalk1', 'stalk2', 'stalk3', 'lamp'), share, n=7)
    lamp = np.array((0, 1.2, -1.42))
    b.cord([(0, 1.42, -1.36), (0, 1.38, -1.42), (0, 1.33, -1.42)], [0.034, 0.03, 0.04], 'fur', 'lamp', n=5, out=(0, 0, 1))
    b.bead(lamp, 0.17, 'bell', 'lamp', n=12, rows=8, k=(1, 1.12, 1))
    petals = 6 if not b.level else 4
    for i in range(petals):
        a = i * TAU / petals
        out = np.array((math.cos(a), 0, math.sin(a)))
        b.leaf(lamp + (0, 0.2, 0) + out * 0.03, lamp + out * 0.23 + (0, -0.2, 0), 0.05, 0.024, 'dark', 'lamp', facing=out, n=5, shape=((0, 0.7), (0.5, 0.8), (1, 0.2)), bow=0.12)
    for i in range(3 if not b.level else 0):
        a = i * TAU / 3 + 0.4
        spot = lamp + np.array((math.cos(a) * 0.1, -0.3 - 0.05 * i, math.sin(a) * 0.1))
        b.cord([lamp + (math.cos(a) * 0.08, -0.14, math.sin(a) * 0.08), spot], [0.01, 0.008], 'fur', 'lamp', n=3, out=(1, 0, 0))
        b.bead(spot, 0.042, 'bell', 'lamp', n=6, rows=4)
