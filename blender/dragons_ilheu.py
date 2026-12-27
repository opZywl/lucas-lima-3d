import json, math, os
import numpy as np
from life_shape import TAU, unit
from dragons_shape import SIDES, at, flow, ramp, rig

SIZE, SHIFT = 34.0, 2.0
EYE, GAZE, ROUND = (7.5, 4.5, -74.4), (0.8, 0.1, -0.6), 2.35
FALLS = ((1, 'R', 11.0), (-1, 'L', 6.0))
LAMP = (9.5, 3.0)
GROVES = {'tree1': (14.8, -9.5), 'tree2': (13.0, 20.5), 'tree3': (-14.5, 17.0)}

METRES = rig(
    ('body', None, 0, 0, 0),
    ('neck1', 'body', 0, 0.6, -33), ('neck2', 'neck1', 0, 0.8, -41), ('neck3', 'neck2', 0, 1.0, -49), ('neck4', 'neck3', 0, 1.3, -56), ('head', 'neck4', 0, 1.8, -62), ('jaw', 'head', 0, 0.2, -65),
    ('eye?', 'head', *EYE), ('lid?', 'head', *EYE), ('nose', 'head', 0, 4.2, -86.6),
    ('fallR', 'body', 0, 4, FALLS[0][2]), ('fallL', 'body', 0, 4, FALLS[1][2]),
    ('flip?', 'body', 17, 0.8, -23), ('hind?', 'body', 16, -1, 24),
    ('lamp', 'body', LAMP[0], 19.4, LAMP[1]),
    *((name, 'body', x, 8.3, z) for name, (x, z) in GROVES.items())
)
RIG = [[name, parent, round(x / SIZE, 5), round(y / SIZE, 5), round((z - SHIFT) / SIZE, 5)] for name, parent, x, y, z in METRES]

TAIL = [(-8.6, 91.0, -2.1, 7.6, 1.2), (-8.6, 86.5, -0.8, 7.7, 1.5), (-8.65, 81, 0.8, 7.0, 1.8), (-8.65, 75, 2.55, 6.4, 2.0), (-8.6, 69, 4.3, 6.1, 2.15), (-7.6, 63, 6.05, 5.9, 2.3), (-6.4, 57, 7.75, 5.8, 2.45), (-5.4, 52, 9.0, 5.8, 2.6), (-4.8, 47.5, 9.6, 5.9, 3.0), (-4.2, 43, 9.45, 6.2, 4.2), (-3.4, 38.5, 8.9, 6.6, 6.2), (-2.7, 34, 8.5, 6.6, 8.0)]
TRACK = [(-2.7, 34), (-2.0, 27), (-1.8, 18), (-3.0, 7), (-6.2, -4), (-10.4, -15), (-15.0, -27)]
LEVEL, KICK, RUN = 8.42, 3.1, 16.0


def tail(count):
    p = flow([(x, y, z) for x, z, y, _, _ in TAIL], count)
    own = np.linspace(0, len(TAIL) - 1, count)
    wide = np.interp(own, range(len(TAIL)), [r[3] for r in TAIL])
    thick = np.interp(own, range(len(TAIL)), [r[4] for r in TAIL])
    return p, wide, thick


def track(count=41):
    p = flow([(x, 0, z) for x, z in TRACK], 240)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    want = np.concatenate([np.linspace(0, run[-1] - RUN, count - 14, endpoint=False), np.linspace(run[-1] - RUN, run[-1], 14)])
    x, z = np.interp(want, run, p[:, 0]), np.interp(want, run, p[:, 2])
    up = np.clip((want - run[-1] + RUN) / RUN, 0, 1)
    y = LEVEL + 0.08 * (1 - np.clip(want / 6, 0, 1)) + KICK * up ** 1.75
    return np.stack([x, y, z], 1), up


LINE, LIFT = track()


def near_track(x, z):
    return float(np.hypot(LINE[:, 0] - x, LINE[:, 2] - z).min())


def coast(a):
    c, s = math.cos(a), math.sin(a)
    r = (abs(c / 21.0) ** 2.35 + abs(s / 36.5) ** 2.35) ** (-1 / 2.35)
    return r * (1 + 0.022 * math.sin(5 * a + 0.6) + 0.014 * math.sin(9 * a + 2.1))


def deck(x, z):
    base = LEVEL + 0.24 * math.sin(x * 0.33 + 1) * math.cos(z * 0.27)
    base += 3.7 * math.exp(-((x - LAMP[0]) / 7.2) ** 2 - ((z - LAMP[1]) / 8.4) ** 2) + 0.9 * math.exp(-((x + 13) / 6) ** 2 - ((z - 18) / 7) ** 2) + 0.8 * math.exp(-((x - 11) / 6) ** 2 - ((z - 22) / 6) ** 2)
    w = ramp(3.6, 7.5, near_track(x, z))
    return (LEVEL - 0.1) * (1 - w) + base * w


def lawn(f, a):
    r = coast(a) * f
    x, z = math.cos(a) * r, math.sin(a) * r
    return np.array((x, deck(x, z) - 1.5 * ramp(0.78, 1.02, f) ** 1.6, z))


TOPS = (0.17, 0.33, 0.48, 0.61, 0.73, 0.84, 0.93, 1.0)
SIDE = ((0.985, 6.2), (1.03, 4.7), (1.075, 2.9), (1.1, 1.2), (1.11, -0.5), (1.07, -3.2), (0.86, -6.2), (0.45, -8.0))


def meadow(n):
    angle = np.linspace(0, TAU, n, endpoint=False)
    points = [lawn(0, 0)]
    for f in TOPS:
        points += [lawn(f, a) for a in angle]
    faces = [(0, 1 + (j + 1) % n, 1 + j) for j in range(n)]
    for i in range(len(TOPS) - 1):
        p, q = 1 + i * n, 1 + (i + 1) * n
        for j in range(n):
            k = (j + 1) % n
            faces += [(p + j, q + k, q + j), (p + j, p + k, q + k)]
    return np.array(points), np.array(faces), angle


def flank(n, folds=1.0):
    angle = np.linspace(0, TAU, n, endpoint=False)
    rings = []
    for f, y in SIDE:
        ring = []
        for a in angle:
            fold = 1 + folds * (0.016 * math.sin(11 * a + 0.4 * y) + 0.011 * math.sin(19 * a - 0.3 * y)) * ramp(-7, 0, y)
            r = coast(a) * f * fold
            ring.append((math.cos(a) * r, y, math.sin(a) * r))
        rings.append(ring)
    return np.array(rings)


def gutter(count):
    p, wide, thick = tail(count)
    way = unit(np.gradient(p * (1, 0, 1), axis=0))
    out = np.stack([way[:, 2], 0 * way[:, 0], -way[:, 0]], 1)
    rings = []
    for i in range(count):
        f = i / (count - 1)
        rim = (0.5 + 0.34 * (i % 2)) * ramp(0.05, 0.16, f) * (1 - ramp(0.84, 0.95, f))
        t = thick[i]
        profile = [(0.8, 0), (0.27, 0), (-0.27, 0), (-0.8, 0), (-0.91, rim), (-1.0, rim * 0.5), (-1.05, -0.4 * t), (-0.72, -0.86 * t), (0, -t), (0.72, -0.86 * t), (1.05, -0.4 * t), (1.0, rim * 0.5), (0.91, rim)]
        rings.append([p[i] + out[i] * u * wide[i] + np.array((0, v, 0)) for u, v in profile])
    return np.array(rings), p, wide, out


def ribbon(line, half, lift=0.0, wave=0.0):
    way = unit(np.gradient(line * (1, 0, 1), axis=0))
    out = np.stack([-way[:, 2], 0 * way[:, 0], way[:, 0]], 1)
    half = np.broadcast_to(np.asarray(half, float), len(line))
    a, b = [], []
    for i in range(len(line)):
        w = half[i] * (1 + wave * math.sin(i * 1.9))
        a.append(line[i] + out[i] * w + (0, lift, 0))
        b.append(line[i] - out[i] * half[i] * (1 + wave * math.sin(i * 2.3 + 2)) + (0, lift, 0))
    return np.array(a), np.array(b)


def strip(a, b):
    n = len(a)
    faces = []
    for i in range(n - 1):
        faces += [(i, n + i, n + i + 1), (i, n + i + 1, i + 1)]
    points, faces = np.vstack([a, b]), np.array(faces)
    t = points[faces[0]]
    return points, faces if np.cross(t[1] - t[0], t[2] - t[0])[1] > 0 else faces[:, ::-1]


def shoulder():
    keep = np.nonzero(LIFT > 0)[0]
    first = keep[0] - 1
    line = LINE[first:]
    a, b = ribbon(line, 4.3)
    way = unit(np.gradient(line * (1, 0, 1), axis=0))
    out = np.stack([-way[:, 2], 0 * way[:, 0], way[:, 0]], 1)
    rings = []
    for i in range(len(line)):
        low = LEVEL - 1.6
        tall = line[i][1] - LEVEL
        spread = 1.2 + tall * 0.75
        rings.append([a[i], b[i], b[i] - out[i] * spread * 0.55 + (0, -0.5 - tall * 0.35, 0), np.array((b[i][0], low, b[i][2])) - out[i] * spread, np.array((a[i][0], low, a[i][2])) + out[i] * spread, a[i] + out[i] * spread * 0.55 + (0, -0.5 - tall * 0.35, 0)])
    return np.array(rings)


def put(b, points, faces, zone, tie='body'):
    piece = b.add(points, faces, zone, tie)
    return piece


def sheet(b, points, faces, zone, tie='body', up=(0, 1, 0)):
    piece = b.add(points, faces, zone, tie)
    if (piece.normals @ np.asarray(up, float)).sum() < 0:
        piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
    return piece


def barnacle(b, spot, out, r, tie):
    out = unit(out)
    side = unit(np.cross(out, (0.3, 1, 0.2)))
    up = np.cross(side, out)
    n = 5 if b.level else 6
    a = np.linspace(0, TAU, n, endpoint=False)
    spot = np.asarray(spot, float)
    rows = ((1.0, -0.3), (0.62, 0.75)) if b.level else ((1.0, -0.3), (0.86, 0.4), (0.52, 0.85), (0.3, 0.55))
    rings = [spot + (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up) * r * k + out * r * h for k, h in rows]
    b.loft(rings, lambda t, _: 'ink' if t > 0.9 and not b.level else 'horn', tie, caps=(False, True))


def tree(b, x, z, tall, wide, zone, tie='body', seed=0, trunk='gear'):
    y = deck(x, z) - 0.3
    lean = math.sin(seed * 2.4) * 0.5
    top = np.array((x + lean, y + tall * 0.55, z + math.cos(seed * 1.7) * 0.4))
    b.tube([(x, y, z), ((x + top[0]) / 2 + lean * 0.2, y + tall * 0.3, z), top], [0.42, 0.32, 0.26], trunk, tie, n=5, ends=(False, False))
    blobs = ((0, 0.16, 0, 1.0), (0.62, -0.06, 0.3, 0.68), (-0.55, 0.0, -0.36, 0.72), (-0.1, 0.62, 0.12, 0.62))
    for i, (u, v, w, k) in enumerate(blobs[:2] if b.level else blobs):
        q = seed * 1.3 + i
        b.bead(top + np.array((u * math.cos(q) - w * math.sin(q), v, u * math.sin(q) + w * math.cos(q))) * wide, wide * k, zone, tie, n=8, rows=5, k=(1, 0.82, 1), yaw=q)


def lighthouse(b):
    x, z = LAMP
    y = deck(x, z) - 0.4
    n = b.few(12, 7)
    rows = [(0, 1.95, 'horn'), (0.7, 1.9, 'white'), (0.71, 1.6, 'white'), (2.6, 1.42, 'blush'), (4.2, 1.28, 'white'), (5.8, 1.14, 'blush'), (6.7, 1.08, 'white'), (6.72, 1.62, 'horn'), (7.05, 1.62, 'horn'), (7.06, 0.85, 'bell'), (8.5, 0.85, 'blush'), (8.5, 1.35, 'blush'), (9.7, 0.2, 'blush')]
    a = np.linspace(0, TAU, n, endpoint=False)
    rings = [np.stack([x + np.cos(a) * r, np.full(n, y + h), z + np.sin(a) * r], 1) for h, r, _ in rows]
    zones = [zone for _, _, zone in rows]
    b.loft(rings, lambda t, _: zones[min(len(zones) - 2, int(round(t * (len(rows) - 2))))], 'body')
    b.bead((x, y + 9.95, z), 0.32, 'bell', 'body', n=6, rows=4)
    if not b.level:
        b.leaf((x - 1.62, y + 0.7, z + 0.1), (x - 1.55, y + 2.4, z + 0.1), 0.52, 0.12, 'gear', 'body', facing=(-1, 0, 0))
        for h, turn in ((3.4, 2.6), (5.0, 3.4)):
            way = np.array((math.cos(turn), 0, math.sin(turn)))
            b.dot(np.array((x, y + h, z)) + way * 1.33, 0.32, way, 'ink', 'body')
    lens = np.array((x, y + 7.8, z))
    for s in (1, -1):
        b.spike(lens + (0, 0, 0.7 * s), (0, 0, s), 1.6, 0.62, 'bell', 'lamp', n=6)


def falls(b):
    period, bands = math.radians(3.6), 8
    for s, side, z in FALLS:
        r = coast(math.atan2(z, 21 * s)) if s > 0 else coast(math.pi - math.atan2(z, 21))
        reach = r * 1.115 + 0.5
        columns = 5 if not b.level else 3
        lows = -5.0 * period
        for i in range(bands * 2):
            low, high = lows + i * period / 2, lows + (i + 1) * period / 2
            pts = []
            for level in (low, high):
                for j in range(columns):
                    u = j / (columns - 1) * 2 - 1
                    q = level + (0.28 if j % 2 else -0.28) * period
                    swell = reach + 0.5 * (1 - u * u) + 0.22 * math.sin(q * TAU / period)
                    pts.append((s * swell * math.cos(q), 4 + swell * math.sin(q), z + u * 2.9))
            faces = []
            for j in range(columns - 1):
                faces += [(j, j + 1, columns + j + 1), (j, columns + j + 1, columns + j)]
            sheet(b, pts, faces, 'white' if i % 2 else 'mark', f'fall{side}', (s, 0.15, 0))
        edge = np.array((s * (reach + 0.2), 7.55, z))
        b.bead(edge + (-s * 1.15, 0.55, 0), 1.0, 'fur', 'body', n=10, rows=6, k=(2.3, 1.35, 4.2))
        for w in (-1, 1):
            b.bead(edge + (-s * 0.5, 1.3, w * 3.5), 1.0, 'fur', 'body', n=7, rows=4, k=(1.2, 0.9, 0.9), yaw=w)
        for k in range(3 if b.level else 6):
            turn = k * 1.9
            b.bead((s * (reach + 0.5 + 0.8 * math.sin(turn)), 0.05, z + (k - 2.5) * 1.15), 1.0 + 0.3 * math.cos(turn * 1.7), 'white', 'body', n=7, rows=4, k=(1, 0.62, 1))
        start = np.array((LAMP[0] - 4.2, 0, LAMP[1] + 6.2))
        if s > 0:
            way = [start, (10.5, 0, 12.5), (15.5, 0, 12.0), (r - 1.2, 0, z)]
        else:
            way = [start, (-1.5, 0, 9.0), (-9.5, 0, 8.4), (-(r - 1.2), 0, z)]
        line = flow(way, 13 if not b.level else 7)
        for p in line:
            p[1] = deck(p[0], p[2]) - 1.5 * ramp(0.78, 1.02, math.hypot(p[0], p[2]) / coast(math.atan2(p[2], p[0]))) ** 1.6 + (0.24 if near_track(p[0], p[2]) < 6 else 0.17)
        line = np.vstack([line, (s * (r - 0.4), 9.25, z), (s * (reach + 0.1), 9.2, z), (s * (reach + 0.75), 8.5, z), (s * (reach + 0.85), 7.5, z)])
        half = np.interp(np.linspace(0, 1, len(line)), (0, 0.4, 0.75, 1), (0.9, 1.5, 2.4, 2.7))
        points, faces = strip(*ribbon(line, half, 0, 0.12))
        sheet(b, points, faces, 'mark')
        if not b.level:
            for k in range(1, len(line) - 4, 2):
                way = unit(line[k + 1] - line[k - 1])
                side_ = np.array((-way[2], 0, way[0]))
                mid = line[k] + side_ * math.sin(k * 2.2) * half[k] * 0.5 + (0, 0.06, 0)
                sheet(b, [mid - way * 1.1, mid + side_ * 0.24, mid + way * 1.1, mid - side_ * 0.24], [(0, 1, 2), (0, 2, 3)], 'white')
    pond = np.array((LAMP[0] - 4.4, 0, LAMP[1] + 5.8))
    a = np.linspace(0, TAU, b.few(12, 7), endpoint=False)
    rim = [(pond[0] + math.cos(q) * 1.9, deck(pond[0], pond[2]) + 0.24, pond[2] + math.sin(q) * 1.6) for q in a]
    sheet(b, [(pond[0], deck(pond[0], pond[2]) + 0.26, pond[2])] + rim, [(0, 1 + j, 1 + (j + 1) % len(a)) for j in range(len(a))], 'mark')
    for k in range(3 if b.level else 5):
        q = k * 1.25 + 0.4
        b.bead((pond[0] + math.cos(q) * 2.1, deck(pond[0], pond[2]) + 0.1, pond[2] + math.sin(q) * 1.8), 0.62, 'fur', 'body', n=6, rows=4, k=(1, 0.7, 1), yaw=q)


def scatter(b, piece, count, seed, r, zone, tie, keep, apart=1.6):
    dice = np.random.default_rng(seed)
    mids = piece.points[piece.faces].mean(1)
    flat = np.cross(piece.points[piece.faces[:, 1]] - piece.points[piece.faces[:, 0]], piece.points[piece.faces[:, 2]] - piece.points[piece.faces[:, 0]])
    size = np.linalg.norm(flat, axis=1)
    good = np.array([keep(p) for p in mids]) & (size > 1e-6)
    odds = np.where(good, size, 0)
    if odds.sum() <= 0:
        return
    done = []
    for i in dice.choice(len(mids), count * 5, p=odds / odds.sum()):
        u, v = dice.random(2)
        if u + v > 1:
            u, v = 1 - u, 1 - v
        t = piece.points[piece.faces[i]]
        p = t[0] + (t[1] - t[0]) * u + (t[2] - t[0]) * v
        k = r * (0.55 + dice.random() * 0.75)
        if any(np.linalg.norm(p - q) < (k + s) * apart for q, s in done):
            continue
        done.append((p, k))
        yield_ = flat[i] / size[i]
        if zone == 'barnacle':
            barnacle(b, p, yield_, k, tie(p) if callable(tie) else tie)
        else:
            b.dot(p + yield_ * k * 0.02, k, yield_, zone, tie(p) if callable(tie) else tie, n=5 if b.level else 7)
        if len(done) >= count:
            break


HEAD = [(-57.5, 1.4, 5.7, 4.6), (-61, 2.4, 7.2, 5.6), (-65.5, 3.1, 8.6, 6.3), (-70, 3.2, 9.0, 6.1), (-74.5, 2.9, 8.8, 5.3), (-78.5, 2.5, 8.3, 4.7), (-82.3, 2.1, 7.4, 4.1), (-85.2, 1.7, 5.9, 3.3), (-87.0, 1.35, 3.9, 2.2), (-87.8, 1.15, 1.8, 1.0)]
JAW = [(-60.5, -1.3, 5.6, 2.6), (-65, -1.1, 7.7, 3.0), (-70, -0.8, 8.2, 2.9), (-75, -0.5, 7.9, 2.6), (-79.5, -0.2, 7.2, 2.3), (-83.4, 0.0, 5.8, 1.9), (-85.8, 0.15, 3.6, 1.2)]


def cap(center, r, out, low, high, span, n, rows, k=1.0):
    out = unit(out)
    lat = unit(np.cross((0, 1, 0), out))
    up = np.cross(out, lat)
    points = []
    for i in range(rows + 1):
        e = math.radians(low + (high - low) * i / rows)
        for q in np.radians(np.linspace(-span, span, n)):
            points.append(np.asarray(center, float) + (out * math.cos(e) * math.cos(q) + up * math.sin(e) * math.cos(q) + lat * math.sin(q)) * r * k)
    faces = []
    for i in range(rows):
        for j in range(n - 1):
            a, b_, c, d = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j
            faces += [(a, b_, c), (a, c, d)]
    return points, faces


def head(b):
    n = 18
    skull = b.loaf(HEAD, 'fur', 'head', n=n, under=0.5, power=2.25)
    chin = b.loaf([(z, y, w, h) for z, y, w, h in JAW], lambda t, u: 'blush' if 0.02 < u < 0.48 else 'horn', 'jaw', n=14, under=1.05, power=2.2)
    chin.points[:, 1] = np.where(chin.points[:, 1] > np.interp(-chin.points[:, 2], [-r[0] for r in JAW], [r[1] for r in JAW]) + 0.01, np.interp(-chin.points[:, 2], [-r[0] for r in JAW], [r[1] for r in JAW]) + 0.35, chin.points[:, 1])
    b.bead((0, -0.55, -73.5), 1.0, 'blush', 'jaw', n=10, rows=5, k=(3.6, 0.9, 8.0))
    b.bead((0, 0.2, -63.5), 1.0, 'ink', 'head', n=8, rows=5, k=(4.6, 1.9, 2.4))
    lip = []
    zs = [-r[0] for r in HEAD]
    for z, y in ((-66.8, 3.0), (-68.2, 2.1), (-71, 1.35), (-75, 1.05), (-79, 1.0), (-82.3, 1.05), (-85.2, 1.1), (-86.9, 1.1)):
        mid, w, h = (np.interp(-z, zs, [r[i] for r in HEAD]) for i in (1, 2, 3))
        off = min(0.98, abs(y - mid) / (h * (0.5 if y < mid else 1)))
        lip.append((w * (1 - off ** 2.25) ** (1 / 2.25) + 0.05, y, z))
    whole = [at(1, *p) for p in lip] + [np.array((0, 1.1, -87.95))] + [at(-1, *p) for p in lip[::-1]]
    b.cord(flow(whole, 25 if not b.level else 11), 0.3, 'ink', 'head', n=5, far=3)
    for s, side in SIDES:
        out = unit(at(s, *GAZE))
        spot = at(s, *EYE)
        ball = b.bead(spot, ROUND, 'horn', f'eye{side}', n=14, rows=10, up=out)
        lay = np.degrees(np.arccos(np.clip((ball.points[ball.faces].mean(1) - spot) @ out / np.linalg.norm(ball.points[ball.faces].mean(1) - spot, axis=1), -1, 1)))
        for p, turn in (('mark', 46), ('ink', 27)):
            a = np.linspace(0, TAU, b.few(16, 9), endpoint=False)
            _, lat, up = b.frame(out)
            e = math.radians(turn)
            k = 1.012 if p == 'mark' else 1.024
            rim = [spot + (out * math.cos(e) + (lat * math.cos(q) + up * math.sin(q)) * math.sin(e)) * ROUND * k for q in a]
            half = [spot + (out * math.cos(e * 0.55) + (lat * math.cos(q) + up * math.sin(q)) * math.sin(e * 0.55)) * ROUND * k for q in a]
            m = len(a)
            faces = [(0, 1 + j, 1 + (j + 1) % m) for j in range(m)] + [f for j in range(m) for f in ((1 + j, 1 + m + j, 1 + m + (j + 1) % m), (1 + j, 1 + m + (j + 1) % m, 1 + (j + 1) % m))]
            sheet(b, [spot + out * ROUND * k] + half + rim, faces, p, f'eye{side}', out)
        if not b.level:
            _, lat, up = b.frame(out)
            ahead = 1.0 if lat[2] < 0 else -1.0
            for u, v, r in ((0.3, 0.32, 0.46), (-0.26, -0.24, 0.22)):
                way = unit(out + lat * u * ahead + up * v)
                b.dot(spot + way * ROUND * 1.02, r, way, 'white', f'eye{side}')
        points, faces = cap(spot, ROUND * 1.1, out, 44, 176, 86, 11 if not b.level else 7, 6 if not b.level else 3)
        sheet(b, points, faces, 'fur', f'lid{side}', unit(out + (0, 1, 0)))
        points, faces = cap(spot, ROUND * 1.11, out, 38, 47, 84, 11 if not b.level else 7, 1)
        sheet(b, points, faces, 'ink', f'lid{side}', out)
        points, faces = cap(spot, ROUND * 1.08, out, -110, -34, 86, 11 if not b.level else 7, 4 if not b.level else 2)
        sheet(b, points, faces, 'fur', 'head', unit(out - (0, 0.8, 0)))
        b.bead(spot + (-s * 1.7, 2.55, 1.2), 1.0, 'fur', 'head', n=10, rows=6, k=(2.5, 1.0, 3.6), yaw=s * 0.55, roll=s * -0.24)
        way = unit(at(s, 0.95, 0.12, -0.3))
        b.dot(at(s, 8.05, 3.1, -79.6), 1.25, way, 'blush', 'head', n=9)
        b.dot(at(s, 1.9, 4.05, -85.9), 0.62, unit(at(s, 0.3, 0.55, -0.78)), 'ink', 'head', n=8)
    b.bead((0, 8.35, -66.5), 1.0, 'soft', 'head', n=12, rows=6, k=(5.2, 1.15, 5.6))
    if not b.level:
        for k in range(9):
            q = k * TAU / 9 + 0.2
            b.leaf((math.cos(q) * 4.7, 8.45, -66.5 + math.sin(q) * 5.0), (math.cos(q) * 5.75, 7.1 - 0.5 * (k % 2), -66.5 + math.sin(q) * 6.1), 0.95, 0.3, 'soft', 'head', facing=(math.cos(q), 0.5, math.sin(q)), n=6)
        for k in range(5):
            q = k * 2.4 + 0.5
            b.dot((math.cos(q) * 3.2, 9.25, -66.8 + math.sin(q) * 3.4), 0.34, (0.05, 1, 0.03), 'white' if k % 2 else 'bell', 'head')
    b.tube([(-0.6, 9.0, -65.6), (-0.4, 10.6, -65.5), (0.2, 11.6, -65.4)], [0.36, 0.28, 0.22], 'gear', 'head', n=5, ends=(False, False))
    for p, r in (((0.2, 12.5, -65.4), 1.75), ((1.4, 11.9, -64.9), 1.15), ((-1.0, 12.0, -66.1), 1.2)):
        b.bead(p, r, 'blush', 'head', n=8, rows=5, k=(1, 0.84, 1))
    return skull


def limbs(b):
    for s, side in SIDES:
        path = flow([at(s, 15.5, 1.6, -26.5), at(s, 20.5, 0.9, -20.5), at(s, 23.8, 0.2, -12), at(s, 24.4, -0.5, -3.5), at(s, 23.4, -1.3, 3.5)], 9 if not b.level else 5)
        run = np.linspace(0, 1, len(path))
        wide = np.interp(run, (0, 0.3, 0.6, 0.85, 1), (3.8, 3.6, 3.5, 2.6, 0.8))
        tall = np.interp(run, (0, 0.3, 0.6, 1), (3.4, 2.1, 1.5, 0.5))
        b.trunk(path, np.stack([wide, tall], 1), 'fur', f'flip{side}', None, n=10)
        path = flow([at(s, 15, -1.2, 22), at(s, 20, -1.6, 28), at(s, 23, -2.4, 35), at(s, 23.5, -3.2, 41)], 7 if not b.level else 4)
        run = np.linspace(0, 1, len(path))
        b.trunk(path, np.stack([np.interp(run, (0, 0.5, 1), (3.6, 3.2, 0.7)), np.interp(run, (0, 0.5, 1), (2.8, 1.4, 0.4))], 1), 'fur', f'hind{side}', None, n=8)


def ilheu(b):
    b.reach, b.detail = 0.05, 300
    real = b.joint
    b.joint = {name: np.array((x, y, z), float) for name, _, x, y, z in METRES}
    far = b.level
    n = 44 if not far else 24
    points, faces, angle = meadow(n)
    sheet(b, points, faces, 'soft')
    fringe = []
    for f, drop in ((1.0, 0.0), (1.032, -0.55), (1.04, None)):
        ring = []
        for j, a in enumerate(angle):
            p = lawn(1.0, a) * (f, 1, f)
            p[1] += (-1.35 - 0.95 * (j % 2) - 0.5 * math.sin(a * 7)) if drop is None else drop
            ring.append(p)
        fringe.append(ring)
    fringe.append([p * (0.965, 1, 0.965) + (0, 0.5, 0) for p in np.array(fringe[-1])])
    b.loft(fringe, 'soft', 'body', caps=(False, False))
    skin = b.loft(flank(n), lambda t, _: 'fur' if t < 0.72 else 'horn', 'body', caps=(False, True))
    rings, line, wide, out = gutter(24 if not far else 12)
    spine = b.loft(rings, 'fur', 'body')
    steps = range(3, 20, 2) if not far else range(2, 10, 2)
    for i in steps:
        way = line[i + 1] - line[i]
        way = way / np.linalg.norm(way)
        up = unit(np.cross(way, out[i])) if np.cross(way, out[i])[1] > 0 else -unit(np.cross(way, out[i]))
        mid = (line[i] + line[i + 1]) / 2 + up * 0.09
        w = wide[i] * 0.52
        pts = [mid + way * 1.5, mid + way * 0.45, mid - way * 1.0 + out[i] * w, mid - way * 2.0 + out[i] * w, mid - way * 1.0 - out[i] * w, mid - way * 2.0 - out[i] * w]
        sheet(b, pts, [(0, 2, 3), (0, 3, 1), (0, 1, 5), (0, 5, 4)], 'horn')
    b.loft(shoulder(), lambda t, u: 'fur' if t > 0.97 or u < 0.17 else 'soft', 'body')
    a, c = ribbon(LINE[:: 1 if not far else 3] if not far else np.vstack([LINE[::3], LINE[-1:]]), 3.5, 0.0, 0.03)
    points, faces = strip(a, c)
    points[:, 1] += 0.06
    sheet(b, points, faces, 'gear')
    if not far:
        for i in range(30, 40, 3):
            way = unit(LINE[i + 1] - LINE[i])
            o = np.array((-way[2], 0, way[0]))
            mid = LINE[i] + (0, 0.16, 0)
            sheet(b, [mid + way * 1.2, mid + way * 0.3, mid - way * 0.7 + o * 2.2, mid - way * 1.6 + o * 2.2, mid - way * 0.7 - o * 2.2, mid - way * 1.6 - o * 2.2], [(0, 2, 3), (0, 3, 1), (0, 1, 5), (0, 5, 4)], 'horn')
    for x, z, tall, wide_, zone, tie in PLANTS:
        tree(b, x, z, tall, wide_, zone, tie, seed=x + z)
    for x, z, r in ROCKS:
        b.bead((x, deck(x, z) + r * 0.2, z), r, 'fur', 'body', n=7, rows=4, k=(1.15, 0.8, 1), yaw=x)
    dice = np.random.default_rng(4)
    if not far:
        spots = 0
        while spots < 34:
            a, f = dice.random() * TAU, math.sqrt(dice.random()) * 0.86
            p = lawn(f, a)
            if near_track(p[0], p[2]) < 4.6 or math.hypot(p[0] - LAMP[0], p[2] - LAMP[1]) < 3:
                continue
            spots += 1
            if spots % 3 == 0:
                b.bead(p + (0, 0.25, 0), 0.55 + dice.random() * 0.5, 'dark', 'body', n=6, rows=4, k=(1.2, 0.8, 1.2))
            else:
                b.dot(p + (0, 0.1, 0), 0.3 + dice.random() * 0.16, (0.05, 1, 0.03), ('white', 'blush', 'bell')[spots % 3 if spots % 3 < 3 else 0], 'body', n=5)
    lighthouse(b)
    falls(b)
    rows = [(-27.5, 0.6, 9.4, 6.2), (-32, 0.7, 8.2, 5.6), (-36, 0.75, 7.0, 5.1), (-40, 0.8, 6.9, 5.0), (-44, 0.9, 6.2, 4.7), (-48, 1.0, 6.3, 4.7), (-52, 1.1, 5.8, 4.5), (-56, 1.3, 6.0, 4.7), (-60, 1.8, 6.2, 4.9)]
    chain = ('body', 'neck1', 'neck2', 'neck3', 'neck4', 'head')
    neck = b.loaf([row for i, row in enumerate(rows) if not far or i % 2 == 0], 'fur', chain, n=14, under=0.95)
    skull = head(b)
    limbs(b)
    names = ('neck1', 'neck2', 'neck3', 'neck4', 'head')
    close = lambda p: names[int(np.argmin([abs(b.joint[name][2] - 4 - p[2]) for name in names]))]
    dots = 1 if not far else 0.4
    for piece, count, seed, r, tie, keep in (
        (skin, 30, 1, 0.8, 'body', lambda p: 1.6 < p[1] < 5.6 and p[2] > -30),
        (spine, 26, 2, 0.55, 'body', lambda p: p[1] > 0.8 and p[2] > 41 and near_tail(p) > 0.99),
        (neck, 16, 3, 0.7, close, lambda p: p[1] > 2.2 and p[2] < -36),
        (skull, 24, 4, 0.72, 'head', lambda p: p[1] > 2.0 and p[2] < -60 and abs(p[2] + 74.4) > 1.5 and math.hypot(p[0], p[2] + 66.5) > 5.5 and math.hypot(abs(p[0]) - 7.5, p[1] - 4.5, p[2] + 74.4) > 3.4)
    ):
        scatter(b, piece, int(count * dots), seed, r, 'mark', tie, keep)
    for piece, count, seed, r, tie, keep in (
        (skin, 40, 11, 0.85, 'body', lambda p: -1.2 < p[1] < 2.4 and abs(p[2] - 11) > 3.6 and abs(p[2] - 6) > 3.6),
        (spine, 16, 12, 0.6, 'body', lambda p: -1 < p[1] < 5.5 and p[2] > 60 and near_tail(p) > 0.86),
        (neck, 8, 13, 0.6, close, lambda p: 0.2 < p[1] < 3 and p[2] < -36),
        (skull, 7, 14, 0.55, 'head', lambda p: p[2] > -68 and 1 < p[1] < 6)
    ):
        scatter(b, piece, int(count * dots), seed, r, 'barnacle', tie, keep, 0.9)
    for piece in b.pieces:
        piece.points = (piece.points - (0, 0, SHIFT)) / SIZE
        piece.shut = piece.shut / SIZE
    b.joint = real


PLANTS = [(14.8, -9.5, 6.4, 3.3, 'dark', 'tree1'), (9.0, -19.5, 5.0, 2.5, 'blush', 'tree1'), (3.4, -13.5, 4.2, 2.1, 'dark', 'tree1'), (16.6, 1.6, 4.0, 1.9, 'dark', 'tree1'), (13.0, 20.5, 6.8, 3.4, 'dark', 'tree2'), (6.8, 26.0, 5.0, 2.5, 'blush', 'tree2'), (15.4, 27.0, 3.8, 1.8, 'dark', 'tree2'), (-14.5, 17.0, 6.2, 3.1, 'dark', 'tree3'), (-11.4, 25.0, 4.6, 2.3, 'blush', 'tree3'), (-16.8, -3.5, 4.4, 2.2, 'dark', 'tree3'), (3.2, -28.0, 4.6, 2.2, 'dark', 'body')]
ROCKS = [(-9.5, 31.0, 1.3), (17.8, -16.0, 1.5), (-17.5, 9.8, 1.1), (6.0, -24.0, 0.9), (10.5, 31.0, 1.2), (-1.5, -31.0, 1.4)]


def near_tail(p):
    line, wide, _ = tail(40)
    i = int(np.argmin(np.hypot(line[:, 0] - p[0], line[:, 2] - p[2])))
    return math.hypot(line[i][0] - p[0], line[i][2] - p[2]) / wide[i]


def solids(folder):
    def mesh(points, faces, surface, up=None):
        points, faces = np.asarray(points, float), np.asarray(faces, int)
        t = points[faces]
        flat = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        if (flat[:, 1].sum() if up else (flat * (t.mean(1) - points.mean(0))).sum()) < 0:
            faces = faces[:, ::-1]
        return {'surface': surface, 'points': [round(float(v), 2) for p in points for v in (p[0], p[1], p[2] - SHIFT)], 'indices': faces.ravel().tolist()}

    def tube(rings, caps=True):
        rings = np.asarray(rings, float)
        m, n = rings.shape[:2]
        points = rings.reshape(-1, 3)
        faces = []
        for i in range(m - 1):
            for j in range(n):
                k = (j + 1) % n
                faces += [(i * n + j, i * n + k, (i + 1) * n + k), (i * n + j, (i + 1) * n + k, (i + 1) * n + j)]
        if caps:
            for end in (0, m - 1):
                points = np.vstack([points, rings[end].mean(0)])
                faces += [(end * n + j, end * n + (j + 1) % n, len(points) - 1) for j in range(n)]
        return points, faces

    n = 44
    points, faces, angle = meadow(n)
    rim = len(points) - n
    wall = flank(n, 0.4)
    skirt = np.vstack([points[rim:], wall.reshape(-1, 3)])
    sides = []
    for i in range(len(wall)):
        for j in range(n):
            k = (j + 1) % n
            sides += [(i * n + j, i * n + k, (i + 1) * n + k), (i * n + j, (i + 1) * n + k, (i + 1) * n + j)]
    a, c = ribbon(LINE, 3.6)
    out = {
        'meshes': [
            mesh(points, faces, 'grass', True),
            mesh(skirt, sides, 'stone'),
            mesh(*tube(gutter(24)[0]), 'stone'),
            mesh(*tube(shoulder()), 'stone'),
            mesh(*strip(a, c), 'sand', True)
        ],
        'posts': [[round(v, 2) for v in (x, deck(x, z) + tall * 0.32, z - SHIFT, 0.5, tall * 0.36, 0.5)] for x, z, tall, *_ in PLANTS] + [[LAMP[0], round(deck(*LAMP) + 4, 2), LAMP[1] - SHIFT, 1.45, 4.4, 1.45]] + [[x, round(deck(x, z) + r * 0.2, 2), z - SHIFT, r * 0.85, r * 0.7, r * 0.8] for x, z, r in ROCKS],
        'hulls': {}
    }

    def hull(name, joint, points):
        out['hulls'][name] = [round(float(v), 2) for p in points for v in np.asarray(p, float) - joint]

    joints = {name: np.array((x, y, z), float) for name, _, x, y, z in METRES}
    a = np.linspace(0, TAU, 10, endpoint=False)

    def loop(rows, under=1.0):
        return [(math.cos(q) * w, y + math.sin(q) * h * (under if math.sin(q) < 0 else 1), z) for z, y, w, h in rows for q in a]

    hull('neck1', joints['neck1'], loop([(-33, 0.7, 7.6, 5.4), (-41, 0.8, 6.7, 4.9)]))
    hull('neck2', joints['neck2'], loop([(-41, 0.8, 6.7, 4.9), (-49, 1.0, 6.2, 4.7)]))
    hull('neck3', joints['neck3'], loop([(-49, 1.0, 6.2, 4.7), (-56, 1.3, 6.0, 4.7)]))
    hull('neck4', joints['neck4'], loop([(-56, 1.3, 6.0, 4.7), (-63, 2.0, 6.6, 5.0)]))
    hull('head', joints['head'], loop([HEAD[0], HEAD[2], HEAD[3], HEAD[5], HEAD[7], HEAD[8]], 0.6) + loop([JAW[1], JAW[3], JAW[5]]))
    for s, side in SIDES:
        rows = [(at(s, 15.5, 1.6, -26.5), 3.4, 3.2), (at(s, 20.5, 0.9, -20.5), 3.5, 2.1), (at(s, 23.8, 0.2, -12), 3.5, 1.6), (at(s, 24.4, -0.5, -3.5), 2.6, 1.0), (at(s, 23.4, -1.3, 3.5), 0.8, 0.5)]
        hull(f'flip{side}', joints[f'flip{side}'], [p + np.array((w * math.cos(q), h * math.sin(q), 0)) for p, w, h in rows for q in a[::2]])
    path = os.path.join(folder, 'ilheu.json')
    with open(path, 'w') as f:
        json.dump({'size': SIZE, 'joints': {name: [round(float(v), 2) for v in (p[0], p[1], p[2] - SHIFT)] for name, p in joints.items()}, 'line': [[round(float(v), 2) for v in (p[0], p[1], p[2] - SHIFT)] for p in np.vstack([tail(24)[0], LINE])], **out}, f, separators=(',', ':'))
    print('ilheu.json', os.path.getsize(path) // 1024, 'KB', sum(len(m['indices']) // 3 for m in out['meshes']), 'triangulos solidos')
