import math
import numpy as np
from dragons_shape import SIDES, at, flow, rig
from dragons_sculpt import around, blob, carve, hermite, melt, melted, mirrored, rope, rows, sculpted, set_in, steps
from life_shape import ZONE, unit

S = 3.0
JOINTS = [
    ('body', None, 0, 0, 0), ('chest', 'body', 0, 0.1, -0.35), ('hips', 'body', 0, 0.08, 0.45),
    ('neck1', 'chest', 0, 0.36, -1.6), ('neck2', 'neck1', 0, 0.64, -2.2), ('head', 'neck2', 0, 0.94, -2.8), ('jaw', 'head', 0, 0.8, -3.2), ('nose', 'head', 0, 0.93, -4.88),
    ('brow?', 'head', 0.52, 1.46, -3.5), ('lidu?', 'head', 0.54, 1.19, -3.77), ('lidd?', 'head', 0.54, 1.19, -3.77), ('lip?', 'head', 0.5, 0.86, -3.7),
    ('ant1?', 'head', 0.25, 1.56, -3.2), ('ant2?', 'ant1?', 0.42, 2.02, -2.72), ('ant3?', 'ant2?', 0.45, 2.27, -1.9), ('tip?', 'ant3?', 0.43, 2.3, -0.72),
    ('wing1?', 'chest', 0.5, 0.42, -1.05), ('wing2?', 'wing1?', 2.3, 0.72, -1.05), ('wing3?', 'wing2?', 4.4, 0.8, -1.15), ('wing4?', 'wing3?', 6.3, 0.7, -0.1),
    ('fore1?', 'chest', 0.56, -0.05, -1.15), ('fore2?', 'fore1?', 0.74, -0.86, -0.92), ('fore3?', 'fore2?', 0.74, -1.4, -1.26),
    ('hind1?', 'hips', 0.46, 0.0, 1.2), ('hind2?', 'hind1?', 0.72, -0.72, 0.82), ('hind3?', 'hind2?', 0.7, -1.3, 1.4),
    ('tail1', 'hips', 0, 0.07, 1.85), ('tail2', 'tail1', 0, 0.05, 2.65), ('tail3', 'tail2', 0, 0.03, 3.5), ('tail4', 'tail3', 0, 0.01, 4.3), ('tail5', 'tail4', 0, 0.0, 5.0), ('blade', 'tail5', 0, 0.0, 5.6), ('end', 'blade', 0, 0.0, 7.1)
]
RIG = rig(*[(name, parent, x / S, y / S, z / S) for name, parent, x, y, z in JOINTS])
SPOT = {name.replace('?', side): np.array((x * s, y, z)) for name, parent, x, y, z in JOINTS for s, side in SIDES}
EYE = SPOT['lidu' + 'R']
LOOK = unit((0.5, 0.13, -0.856))
BALL = 0.43
WIDE, NOSE, HIGH, LOW, CORNER, TWIST = 0.94, 0.8, 0.76, 0.72, 0.2, 0.15
SIDEWAYS = unit(np.cross((0, 1, 0), LOOK))
SIGHT = (SIDEWAYS if SIDEWAYS[0] > 0 else -SIDEWAYS, unit(np.cross(LOOK, np.cross((0, 1, 0), LOOK))))
GATHER = 4.5

TRUNK = [(-3.3, 0.98, 0.4, 0.34, 0.34), (-2.9, 0.92, 0.45, 0.37, 0.4), (-2.5, 0.76, 0.48, 0.4, 0.46), (-2.1, 0.55, 0.55, 0.44, 0.56), (-1.7, 0.35, 0.69, 0.5, 0.68), (-1.3, 0.2, 0.84, 0.54, 0.8), (-0.9, 0.13, 0.91, 0.55, 0.86), (-0.4, 0.1, 0.85, 0.53, 0.8), (0.1, 0.08, 0.74, 0.5, 0.68), (0.6, 0.08, 0.65, 0.47, 0.57), (1.1, 0.08, 0.64, 0.47, 0.53), (1.5, 0.08, 0.58, 0.44, 0.47), (1.9, 0.07, 0.46, 0.36, 0.39), (2.4, 0.06, 0.345, 0.28, 0.29), (3.0, 0.04, 0.265, 0.22, 0.225), (3.7, 0.02, 0.21, 0.175, 0.175), (4.5, 0.0, 0.17, 0.14, 0.14), (5.2, 0.0, 0.15, 0.115, 0.115), (5.8, 0.0, 0.14, 0.09, 0.09), (6.3, 0.0, 0.1, 0.05, 0.05)]
SKULL = [(-2.6, 1.0, 0.38, 0.34, 0.27), (-2.85, 1.05, 0.62, 0.48, 0.32), (-3.15, 1.1, 0.86, 0.55, 0.35), (-3.5, 1.11, 0.98, 0.54, 0.37), (-3.85, 1.03, 0.84, 0.4, 0.34), (-4.12, 0.95, 0.56, 0.24, 0.285), (-4.38, 0.925, 0.44, 0.215, 0.25), (-4.6, 0.91, 0.34, 0.2, 0.22), (-4.78, 0.89, 0.25, 0.15, 0.18), (-4.9, 0.875, 0.13, 0.08, 0.11)]
MOUTH = [(-5.2, 0.8), (-4.9, 0.775), (-4.6, 0.745), (-4.25, 0.735), (-3.95, 0.765), (-3.7, 0.84), (-3.5, 0.92), (-3.3, 0.95), (-2.6, 0.95)]
JAW = [(-2.95, 0.72, 0.3, 0.06, 0.2), (-3.2, 0.72, 0.5, 0.1, 0.27), (-3.5, 0.7, 0.62, 0.12, 0.28), (-3.8, 0.68, 0.56, 0.1, 0.245), (-4.1, 0.67, 0.43, 0.075, 0.205), (-4.4, 0.68, 0.32, 0.06, 0.165), (-4.62, 0.7, 0.235, 0.05, 0.125), (-4.76, 0.725, 0.15, 0.04, 0.08), (-4.83, 0.74, 0.07, 0.03, 0.045)]
FORE = [(0.5, 0.05, -1.12), (0.66, -0.45, -1.02), (0.74, -0.86, -0.92), (0.75, -1.14, -1.1), (0.74, -1.4, -1.27)]
HIND = [(0.4, 0.05, 1.2), (0.6, -0.36, 1.0), (0.72, -0.72, 0.82), (0.72, -1.02, 1.12), (0.7, -1.32, 1.4)]
LEAD = [(0.3, 0.4, -1.5), (0.9, 0.54, -1.6), (1.6, 0.65, -1.62), (2.4, 0.73, -1.58), (3.3, 0.79, -1.6), (4.3, 0.82, -1.52), (5.3, 0.8, -1.1), (6.2, 0.74, -0.46), (7.0, 0.66, 0.36), (7.6, 0.58, 1.12), (8.0, 0.5, 1.95)]
TRAIL = [(0.12, 0.2, 2.62), (0.8, 0.34, 2.3), (1.65, 0.45, 2.14), (2.6, 0.56, 1.98), (3.5, 0.64, 1.72), (4.4, 0.68, 1.52), (5.3, 0.68, 1.46), (6.2, 0.65, 1.56), (7.0, 0.6, 1.76), (7.6, 0.55, 1.92), (8.0, 0.5, 2.05)]
THICK = [0.26, 0.23, 0.185, 0.17, 0.14, 0.15, 0.105, 0.08, 0.055, 0.035, 0.012]
OWN = [0, 0.7, 1.05, 1.5, 2.0, 2.5, 3.0, 3.45, 3.9, 4, 4]


def mouth(z):
    return hermite(np.clip(z, MOUTH[0][0], MOUTH[-1][0]), np.array([m[0] for m in MOUTH]), np.array([m[1] for m in MOUTH]))


def opening(turn):
    flat = 1 / np.sqrt((np.cos(turn) / np.where(np.cos(turn) > 0, WIDE, NOSE)) ** 2 + (np.sin(turn) / np.where(np.sin(turn) > 0, HIGH, LOW)) ** 2)
    return flat + CORNER * np.maximum(0, np.cos(turn - 0.16)) ** 5


def polar(p):
    q = p - EYE
    away = np.linalg.norm(q, axis=1)
    lat, up = SIGHT
    a, c = q @ lat, q @ up
    turn = np.arctan2(c, a) - TWIST
    return away, np.arccos(np.clip(q @ LOOK / np.maximum(away, 1e-6), -1, 1)), turn


def skin(p):
    p = np.column_stack([np.abs(p[:, 0]), p[:, 1:]])
    head = rows(p, SKULL, 2.4)
    head = melt(head, blob(p, (0.56, 0.9, -3.42), (0.36, 0.27, 0.46)), 0.2)
    head = melt(head, blob(p, (0, 0.94, -4.62), (0.27, 0.17, 0.27)), 0.12)
    head = melt(head, blob(p, (0.12, 1.0, -4.68), (0.09, 0.07, 0.13)), 0.09)
    head = melt(head, np.linalg.norm(p - EYE, axis=1) - BALL * 1.12, 0.2)
    head = melt(head, rope(p, [(0.2, 1.46, -4.0), (0.42, 1.6, -3.88), (0.7, 1.58, -3.62), (0.92, 1.4, -3.3)], [0.05, 0.1, 0.1, 0.05]), 0.22)
    head = melt(head, rope(p, [(0.22, 1.42, -3.3), (0.27, 1.62, -3.12)], [0.2, 0.15]), 0.2)
    head = carve(head, np.maximum(p[:, 1] - mouth(p[:, 2]), p[:, 2] + 3.5), 0.05)
    return melt(head, rope(p, [(0.68, 0.95, -3.58), (0.585, 0.84, -3.8), (0.45, 0.785, -4.12), (0.315, 0.77, -4.44), (0.18, 0.788, -4.72), (0, 0.812, -4.84)], [0.06, 0.068, 0.064, 0.06, 0.055, 0.05]), 0.1)


def flesh(p):
    p = np.column_stack([np.abs(p[:, 0]), p[:, 1:]])
    body = rows(p, TRUNK, 2.2)
    body = melt(body, blob(p, (0.62, 0.22, -1.05), (0.44, 0.44, 0.62)), 0.3)
    body = melt(body, rope(p, [(0.45, 0.36, -1.16), (1.0, 0.52, -1.3), (1.7, 0.64, -1.36)], [0.31, 0.24, 0.14]), 0.32)
    fore = rope(p, FORE, [0.4, 0.33, 0.235, 0.185, 0.175])
    fore = melt(fore, blob(p, (0.75, -1.53, -1.44), (0.25, 0.185, 0.36)), 0.16)
    hind = rope(p, HIND, [0.44, 0.4, 0.25, 0.165, 0.15])
    hind = melt(hind, blob(p, (0.7, -1.54, 1.24), (0.235, 0.175, 0.38)), 0.16)
    for x in (-0.17, 0.0, 0.17):
        fore = melt(fore, blob(p, (0.75 + x, -1.59, -1.76 + abs(x) * 0.55), (0.105, 0.115, 0.17)), 0.07)
        hind = melt(hind, blob(p, (0.7 + x, -1.59, 0.9 + abs(x) * 0.5), (0.1, 0.11, 0.165)), 0.07)
    body = melt(body, fore, 0.3)
    body = melt(body, hind, 0.34)
    away, wide, turn = polar(p)
    head = carve(skin(p), np.maximum(np.maximum((wide - opening(turn) - 0.08) * np.maximum(away, 0.2), BALL * 0.9 - away), away - BALL * 1.42), 0.03)
    return melt(body, head, 0.24)


def lined(b, s, n):
    far = b.level
    turns = 26 if not far else 12
    lat, up = SIGHT
    turn = np.linspace(0, math.tau, turns, endpoint=False)
    gap = opening(turn)
    rings = [(0.0, None, 1.012), (0.012, None, 1.075), (0.09, 0.012, 0), (0.2, 0.017, 0), (0.3, -0.006, 0), (0.37, -0.06, 0)]
    if far:
        rings = [rings[0], rings[1], rings[3], rings[5]]
    points = []
    for more, lift, flat in rings:
        wide = np.minimum(gap + more, 2.2)
        way = np.cos(wide)[:, None] * LOOK + np.sin(wide)[:, None] * (np.cos(turn + TWIST)[:, None] * lat + np.sin(turn + TWIST)[:, None] * up)
        if lift is None:
            points.append(EYE + way * BALL * flat)
            continue
        reach = np.linspace(BALL * 0.95, BALL * 1.8, 90)
        field = np.array([skin(EYE + way * r) for r in reach])
        outside = field > 0
        first = np.argmax(outside, axis=0)
        first = np.where(outside.any(0), np.maximum(first, 1), len(reach) - 1)
        col = np.arange(turns)
        a, c = field[first - 1, col], field[first, col]
        r = reach[first - 1] + (reach[first] - reach[first - 1]) * np.clip(a / np.minimum(a - c, -1e-9), 0, 1)
        points.append(EYE + way * (r + lift)[:, None])
    points = np.array(points)
    for i in range(2, len(points) - 1):
        points[i] = points[i] * 0.5 + (np.roll(points[i], 1, 0) + np.roll(points[i], -1, 0)) * 0.25
    many = len(points)
    faces = []
    for i in range(many - 1):
        for j in range(turns):
            k = (j + 1) % turns
            faces += [(i * turns + j, i * turns + k, (i + 1) * turns + k), (i * turns + j, (i + 1) * turns + k, (i + 1) * turns + j)]
    spots = points.reshape(-1, 3)
    piece = b.add(spots * (s, 1, 1) / S, faces, 'fur', 'head')
    piece.keep = np.concatenate([np.full(turns, 0.1), np.full(turns, 0.24)] + [np.full(turns, v) for v in (0.42, 0.7, 1.0, 1.0)][-(many - 2):])
    face_out(piece, SPOT['lidu' + n] / S)
    return piece


def chin(p):
    p = np.column_stack([np.abs(p[:, 0]), p[:, 1:]])
    low = rows(p, JAW, 2.3)
    return carve(low, mouth(p[:, 2]) + 0.012 - p[:, 1], 0.03)


def limbs(b):
    j = SPOT
    out = {
        'hips': [((0, 0.08, 0.5), (0, 0.08, 1.6), 0.6)], 'body': [((0, 0.1, -0.25), (0, 0.08, 0.4), 0.72)], 'chest': [((0, 0.25, -1.5), (0, 0.1, -0.5), 0.85)],
        'neck1': [(j['neck1'], j['neck2'], 0.55)], 'neck2': [(j['neck2'], j['head'], 0.46)], 'head': [((0, 1.0, -3.0), (0, 0.95, -4.6), 0.72)]
    }
    for i in range(1, 6):
        out[f'tail{i}'] = [(j[f'tail{i}'], j[f'tail{i + 1}'] if i < 5 else j['blade'], 0.42 - 0.05 * i)]
    out['blade'] = [((0, 0, 5.7), (0, 0, 6.6), 0.15)]
    for s, n in SIDES:
        side = lambda *p: (p[0] * s, p[1], p[2])
        out[f'wing1{n}'] = [(side(0.95, 0.5, -1.25), side(2.2, 0.7, -1.2), 0.3)]
        out[f'fore1{n}'] = [(side(0.62, -0.3, -1.08), j[f'fore2{n}'], 0.33)]
        out[f'fore2{n}'] = [(j[f'fore2{n}'], j[f'fore3{n}'], 0.2)]
        out[f'fore3{n}'] = [(side(0.75, -1.5, -1.36), side(0.75, -1.55, -1.8), 0.21)]
        out[f'hind1{n}'] = [(side(0.54, -0.22, 1.08), j[f'hind2{n}'], 0.38)]
        out[f'hind2{n}'] = [(j[f'hind2{n}'], j[f'hind3{n}'], 0.18)]
        out[f'hind3{n}'] = [(side(0.7, -1.46, 1.34), side(0.7, -1.55, 0.9), 0.2)]
        out[f'brow{n}'] = [(side(0.36, 1.6, -3.92), side(0.76, 1.58, -3.58), 0.15)]
        out[f'lip{n}'] = [(side(0.64, 0.82, -3.66), side(0.6, 0.78, -3.95), 0.11)]
    near = {name: [] for name in out}
    for a, c in (('hips', 'body'), ('body', 'chest'), ('chest', 'neck1'), ('neck1', 'neck2'), ('neck2', 'head'), ('hips', 'tail1'), ('tail1', 'tail2'), ('tail2', 'tail3'), ('tail3', 'tail4'), ('tail4', 'tail5'), ('tail5', 'blade')):
        near[a].append(c)
    for n in 'RL':
        for a, c in (('chest', 'wing1'), ('chest', 'fore1'), ('fore1', 'fore2'), ('fore2', 'fore3'), ('hips', 'hind1'), ('hind1', 'hind2'), ('hind2', 'hind3'), ('head', 'brow'), ('head', 'lip')):
            near[a if a in out else a + n].append(c + n)
    return out, near


def wing(b, s, n):
    count = 20
    lead, trail = flow(LEAD, count), flow(TRAIL, count)
    f = np.linspace(0, len(OWN) - 1, count)
    thick, own = np.interp(f, range(len(OWN)), THICK), np.interp(f, range(len(OWN)), OWN)
    stops = [0.0, 0.04, 0.15, 0.34, 0.6, 0.86, 1.0] if not b.level else [0.0, 0.12, 0.5, 1.0]
    columns = range(count) if not b.level else [0, 3, 6, 9, 12, 14, 16, 18, 19]
    rings, gone = [], []
    for u in columns:
        p, q, r = lead[u], trail[u], thick[u]
        spot = lambda t, side: p + (q - p) * t + np.array((0, math.sin(t * math.pi) * 0.17 + side * (r * 2.1 * math.sqrt(t) * (1 - t) ** 1.25 + 0.014 * (t < 1)), 0))
        ring = [spot(t, 1) for t in stops] + [spot(t, -1) for t in stops[-2:0:-1]]
        rings.append([at(s, *v) / S for v in ring])
        gone.append([at(s, *((p - v) * 0.7 * min(1, max(0, (np.hypot(*(p - v)[1:]) - 0.1) / 0.5)))) / S / GATHER for v in ring])
    m = len(stops)
    piece = b.loft(np.array(rings), lambda t, k: 'mark' if k * (2 * m - 2) < m - 1 else 'soft', ('chest', f'wing1{n}', f'wing2{n}', f'wing3{n}', f'wing4{n}'), [own[u] for u in columns])
    shift = np.array(gone).reshape(-1, 3)
    piece.shut = np.vstack([shift, np.zeros((len(piece.points) - len(shift), 3))])
    chord = np.array(stops + stops[-2:0:-1])
    piece.keep = np.concatenate([np.tile(chord, len(columns)), np.full(len(piece.points) - len(shift), 0.5)])
    return piece


def ball(b, s):
    out, lat, up = b.frame(LOOK)
    spot = EYE
    turns, marks = (18, [0, 16, 32, 48, 64, 82]) if not b.level else (10, [0, 38, 80])
    points = [spot + out * BALL]
    a = np.linspace(0, math.tau, turns, endpoint=False)
    for m in marks[1:]:
        q = math.radians(m)
        points += list(spot + ((np.cos(a)[:, None] * lat + np.sin(a)[:, None] * up) * math.sin(q) + out * math.cos(q)) * BALL)
    faces = [(0, 1 + j, 1 + (j + 1) % turns) for j in range(turns)]
    for i in range(len(marks) - 2):
        p, q = 1 + i * turns, 1 + (i + 1) * turns
        for j in range(turns):
            k = (j + 1) % turns
            faces += [(p + j, q + j, q + k), (p + j, q + k, p + k)]
    points = np.array(points)
    piece = b.add(points * (s, 1, 1) / S, faces, 'gear', 'head')
    face_out(piece, SPOT['lidu' + ('R' if s > 0 else 'L')] / S)


def face_out(piece, middle):
    tri = piece.points[piece.faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (flat * (tri.mean(1) - middle)).sum() < 0:
        piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals


def shell(b, s, n, low, first, last, span, puff):
    out, lat, up = b.frame(LOOK)
    rows_, turns = (4, 9) if not b.level else (2, 6)
    points = []
    for i, k in [(i / rows_, puff) for i in range(rows_ + 1)] + [(1, 1.0)]:
        rise = math.radians(first + (last - first) * i) * (-1 if low else 1)
        for q in np.radians(np.linspace(-span, span, turns)):
            points.append(EYE + (lat * math.sin(q) + (out * math.cos(rise) + up * math.sin(rise)) * math.cos(q)) * BALL * k)
    faces = []
    for i in range(rows_ + 1):
        for j in range(turns - 1):
            a, c, d, e = i * turns + j, i * turns + j + 1, (i + 1) * turns + j + 1, (i + 1) * turns + j
            faces += [(a, c, d), (a, d, e)]
    piece = b.add(np.array(points) * (s, 1, 1) / S, faces, 'dark', ('lidd' if low else 'lidu') + n)
    piece.keep = np.concatenate([np.full(rows_ * turns, 0.5), np.ones(2 * turns)])
    face_out(piece, SPOT['lidu' + n] / S)


def fin(b, root, tip, r, tie, own):
    lean = tip - root
    run = [(0.0, -0.75, 0.72), (0.45, -0.52, 0.8), (0.8, -0.12, 0.72), (1.0, 0.18, 0.44)] if not b.level else [(0.0, -0.75, 0.72), (1.0, -0.1, 0.5)]
    rings = []
    for t, back, front in run:
        mid = root + lean * np.array((0, t, 0.55 * t))
        thick = 0.05 * (1 - 0.72 * t)
        rings.append([mid + np.array(v) for v in ((thick, 0, (back + front) * 0.5 * r), (0, 0, front * r), (-thick, 0, (back + front) * 0.5 * r), (0, 0, back * r))])
    b.loft(np.array(rings) / S, 'bell', tie, None if own is None else [own] * len(run), caps=(False, True))


def tooth(b, spot, way, long, r, tie):
    spot, way = np.asarray(spot, float), unit(way)
    b.cord([spot / S, (spot + way * long * 0.55) / S, (spot + way * long) / S], np.array([r, r * 0.8, r * 0.16]) / S, 'white', tie, n=5)


def breu(b):
    b.detail, b.reach = 170, 0.12
    far = b.level
    bones, near = limbs(b)
    face = lambda p: np.where(p[:, 2] < -3.2, 1.0 + 2.5 * np.exp(-(((np.linalg.norm(p - (EYE + LOOK * 0.2), axis=1) - 0.42) / 0.14) ** 2)), 0.5)
    limb = lambda p: np.where(p[:, 1] < -0.9, 1.6, 1.0)
    fine, wide = (0.08, 0.14) if not far else (0.12, 0.2)
    head = (mirrored(steps((0, fine), (1.15, fine))), steps((0.35, fine), (1.95, fine)), steps((-5.05, fine), (-3.2, fine), (-2.05, fine * 1.8)))
    body = (mirrored(steps((0, wide), (1.9, wide))), steps((-1.95, wide * 0.85), (-1.2, wide), (1.3, wide)), steps((-2.85, wide * 1.3), (-1.9, wide), (2.4, wide), (6.6, wide * 2)))
    for grid, goal, care, rounds in ((head, 1940 if not far else 500, face, 2), (body, 2098 if not far else 760, limb, 3)):
        points, faces, normals = sculpted(flesh, grid, goal, care)
        first, second, weight = melted(points, faces, bones, near, rounds)
        set_in(b, points, faces, normals, 'fur', first, second, weight, S)
    points, faces, normals = sculpted(chin, (mirrored(steps((0, 0.09), (0.8, 0.09))), steps((0.3, 0.08), (1.05, 0.08)), steps((-4.95, 0.09), (-2.8, 0.12))), 420 if not far else 130)
    middle = points[faces].mean(1)
    zones = np.where((normals[faces].mean(1)[:, 1] > 0.7) & (middle[:, 1] > 0.66), ZONE['ink'], ZONE['fur'])
    set_in(b, points, faces, normals, zones, ['jaw'] * len(points), ['jaw'] * len(points), np.ones(len(points)), S)
    tongue = [(-3.2, 0.79, 0.16, 0.05), (-3.6, 0.79, 0.23, 0.055), (-3.95, 0.755, 0.22, 0.05), (-4.25, 0.735, 0.16, 0.042), (-4.45, 0.745, 0.08, 0.025)]
    b.loaf([tuple(v / S for v in row) for row in tongue], 'blush', 'jaw', 10)
    ridge = [(-2.72, 0.2), (-2.42, 0.23), (-2.1, 0.26), (-1.76, 0.29), (-1.4, 0.31), (-1.02, 0.32), (-0.63, 0.32), (-0.24, 0.31), (0.15, 0.3), (0.54, 0.29), (0.92, 0.28), (1.29, 0.27), (1.65, 0.26), (2.0, 0.24), (2.34, 0.225), (2.67, 0.21), (2.99, 0.195), (3.3, 0.18), (3.6, 0.165), (3.89, 0.15), (4.17, 0.135), (4.44, 0.12)]
    table = np.array(sorted(TRUNK))
    spine = [('neck2', 'head'), ('neck1', 'neck2'), ('neck1', 'neck2'), ('chest', 'neck1'), 'chest', 'chest', 'chest', ('chest', 'body'), 'body', 'hips', 'hips', 'hips', ('hips', 'tail1'), 'tail1', 'tail1', ('tail1', 'tail2'), 'tail2', 'tail2', 'tail3', 'tail3', 'tail3', 'tail4']
    lean = [0.3, 0.85, 0.35, 0.7, None, None, None, 0.6, None, None, None, None, 0.6, None, None, 0.5, None, None, None, None, None, None]
    for i, ((z, r), tie, own) in enumerate(zip(ridge, spine, lean)):
        if far and i % 2:
            continue
        top = float(np.interp(z, table[:, 0], table[:, 1] + table[:, 3]))
        rise = float(np.interp(z + 0.1, table[:, 0], table[:, 1] + table[:, 3])) - top
        root = np.array((0, top - 0.05, z))
        tip = root + np.array((0, r * 0.8 + rise * 0.8, r * 1.1))
        fin(b, root, tip, r, tie, own)
    for s, n in SIDES:
        if not far:
            b.bead(at(s, 0.145, 1.035, -4.775) / S, 0.045 / S, 'ink', 'head', 9, 5, (0.95, 0.62, 1.25), up=at(s, 0.55, 0.55, -0.62))
        wing(b, s, n)
        ball(b, s)
        lined(b, s, n)
        shell(b, s, n, False, 150, 56, 86, 1.045)
        shell(b, s, n, True, 150, 58, 86, 1.035)
        path = [(0.24, 1.5, -3.26), (0.32, 1.78, -3.02), (0.4, 1.99, -2.76), (0.44, 2.15, -2.36), (0.455, 2.25, -1.92), (0.45, 2.3, -1.36), (0.43, 2.3, -0.72)]
        stem = flow(path, 14 if not far else 7)
        t = np.linspace(0, 1, len(stem))
        radii = np.interp(t, [0, 0.12, 0.35, 0.7, 0.9, 0.97, 1], [0.17, 0.135, 0.112, 0.1, 0.105, 0.075, 0.02])
        whip = ('head', f'ant1{n}', f'ant2{n}', f'ant3{n}')
        own = np.interp(t, [0, 0.1, 0.26, 0.42, 0.6, 0.74, 1], [0.4, 1, 1.15, 1.9, 2.2, 3, 3])
        b.cord([at(s, *p) / S for p in stem], radii / S, 'fur', whip, own, n=8 if not far else 5)
        if not far:
            inner = [p + np.array((-0.046, 0.018, 0.012)) * min(1, (len(stem) - 1 - i) / 2.5) for i, p in enumerate(stem) if i > 3]
            b.cord([at(s, *p) / S for p in inner], np.array([0.02, 0.06, 0.074, 0.076, 0.076, 0.078, 0.08, 0.07, 0.04, 0.01][:len(inner)]) / S, 'bell', whip, own[4:], n=6)
        for x in (-0.17, 0.0, 0.17):
            if far:
                break
            for zone_, spot, way in ((f'fore3{n}', (0.75 + x, -1.6, -1.88 + abs(x) * 0.55), (x * 0.9, -0.5, -1)), (f'hind3{n}', (0.7 + x, -1.6, 0.78 + abs(x) * 0.5), (x * 0.9, -0.5, -1))):
                root = at(s, *spot)
                b.cord([(root + at(s, *way) * q) / S for q in (0, 0.07, 0.15)], np.array([0.055, 0.042, 0.006]) / S, 'horn', zone_, n=4)
        if not far:
            for z, x, r in ((-4.62, 0.19, 0.055), (-4.44, 0.27, 0.047), (-4.24, 0.34, 0.042), (-4.04, 0.41, 0.038), (-3.86, 0.46, 0.034)):
                tooth(b, at(s, x, float(mouth(np.array([z]))[0]) + 0.05, z), at(s, 0.05, -1, 0.05), r * 2.4, r, 'head')
            for z, x, r in ((-4.52, 0.2, 0.042), (-4.32, 0.28, 0.038), (-4.12, 0.35, 0.034)):
                tooth(b, at(s, x, float(mouth(np.array([z]))[0]) - 0.05, z), at(s, 0.05, 1, 0.05), r * 2.4, r, 'jaw')
    lead = [(0.0, 0.0, 5.5), (0.22, 0.01, 5.62), (0.52, 0.03, 5.86), (0.74, 0.04, 6.2), (0.8, 0.04, 6.56), (0.68, 0.03, 6.9), (0.4, 0.01, 7.1), (0.0, 0.0, 7.16)]
    m = 8 if not far else 5
    edge = flow(lead, 13 if not far else 7)
    rings = []
    for p in edge:
        k = np.linspace(-1, 1, m)
        top = [(p[0] * q, p[1] * abs(q) + 0.05 * (1 - q * q) + 0.012, p[2] - 0.06 * (1 - abs(q))) for q in k]
        low = [(p[0] * q, p[1] * abs(q) - 0.05 * (1 - q * q) - 0.012, p[2] - 0.06 * (1 - abs(q))) for q in k[::-1]]
        rings.append(np.array(top + low) / S)
    share = [0.35 if q == 0 else 1 for q in range(len(edge))]
    last = b.loft(np.array(rings), lambda t, k: 'mark' if k * 2 * m < m - 0.5 or k * 2 * m > 2 * m - 1 else 'soft', ('tail5', 'blade'), share)
    round_ = np.abs(np.concatenate([np.linspace(-1, 1, m), np.linspace(1, -1, m)]))
    run = np.linspace(0, 1, len(edge))
    last.keep = np.concatenate([0.5 + 0.5 * np.maximum(round_[None, :] ** 2.2, np.clip((run[:, None] - 0.72) / 0.28, 0, 1) ** 1.5).ravel(), np.full(len(last.points) - 2 * m * len(edge), 1.0)])
    b.tips = {'eye': [round(float(v), 4) for v in (*(EYE / S), *LOOK, BALL / S)]}
