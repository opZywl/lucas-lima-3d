import base64
import math
import time

import numpy as np

import eter_griffin as wild
from eter_build import FLIP, Beast, pack, root, sheathed
from eter_shape import flow, nets, seated, thinned, tube, unit

SPAN = 12.0
NIGHT, DEEP, INK, TEAL, SEA, MINT = '#2a3f92', '#1a2560', '#0f1540', '#1f7f92', '#36a9a8', '#8ff0d2'
CREAM, SAND, DUSK = '#fff0cf', '#e8c79a', '#6b4a7e'
BRASS, GILT, HAT = '#e9a93c', '#ffd977', '#5b3fb8'
LEVELS = ((3700, True), (1100, False))
LINE = 4.0


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    return a * (1 - k[:, None]) + b * k[:, None]


def reach_of(j):
    out = {
        'hips': [(j['hips'] + (0, 0, 0.6), j['hips'] + (0, 0, -0.5), 0.95)],
        'belly': [(j['belly'] + (0, 0, 0.35), j['belly'] + (0, 0, -0.45), 0.9)],
        'chest': [(j['chest'], j['neck'] + (0, -0.4, 0.15), 1.1)],
        'neck': [(j['neck'], j['neck2'], 0.84)],
        'neck2': [(j['neck2'], j['neck3'], 0.6)],
        'neck3': [(j['neck3'], j['head'] - (0, 0.12, 0), 0.46)],
        'head': [(j['head'] + (0, 0.12, 0), j['head'] + (0, 0.12, -0.7), 0.5)],
        'tail': [(j['tail'], j['tail2'], 0.22)],
        'tail2': [(j['tail2'], j['tail3'], 0.18)],
        'tail3': [(j['tail3'], j['tail4'], 0.18)],
        'tail4': [(j['tail4'], j['tuft'], 0.18)],
    }
    near = [('hips', 'belly'), ('belly', 'chest'), ('chest', 'neck'), ('neck', 'neck2'), ('neck2', 'neck3'), ('neck3', 'head'), ('hips', 'tail'), ('tail', 'tail2'), ('tail2', 'tail3'), ('tail3', 'tail4')]
    for side in 'RL':
        for a, b, r in (('arm', 'fore', 0.5), ('fore', 'shank', 0.3), ('shank', 'claw', 0.22), ('thigh', 'shin', 0.55), ('shin', 'hock', 0.32), ('hock', 'paw', 0.2)):
            out[a + side] = [(j[a + side], j[b + side], r)]
        out['claw' + side] = [(j['claw' + side], j['claw' + side] - (0, 0.1, 0.05), 0.26)]
        out['paw' + side] = [(j['paw' + side], j['paw' + side] - (0, 0.1, 0.5), 0.28)]
        near += [('chest', 'arm' + side), ('arm' + side, 'fore' + side), ('fore' + side, 'shank' + side), ('shank' + side, 'claw' + side), ('hips', 'thigh' + side), ('thigh' + side, 'shin' + side), ('shin' + side, 'hock' + side), ('hock' + side, 'paw' + side)]
    return out, near


def coat(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    tone = mix(np.tile(root(DEEP), (len(p), 1)), np.tile(root(NIGHT), (len(p), 1)), smooth(1.2, 3.0, y))
    under = smooth(1.9, 1.5, y) * smooth(0.8, 0.4, x) * smooth(1.9, 1.4, z)
    tone = mix(tone, root(SAND), under * 0.75)
    front = smooth(-1.0, -1.5, z) * smooth(0.95, 0.5, x) * smooth(4.6, 4.2, y)
    tone = mix(tone, root(DUSK), front * 0.8)
    face = smooth(4.7, 4.86, y) * smooth(5.02, 4.93, y) * smooth(-2.2, -2.45, z)
    tone = mix(tone, root(GILT), face * 0.9)
    chin = smooth(4.86, 4.7, y) * smooth(4.4, 4.56, y) * smooth(-2.0, -2.3, z)
    tone = mix(tone, root(CREAM), chin * 0.85)
    crown = smooth(5.08, 5.2, y) * smooth(-1.7, -2.1, z)
    tone = mix(tone, root(TEAL), crown * 0.7)
    socket = np.exp(-((np.linalg.norm(np.abs(p * (1, 0, 0)) + p * (0, 1, 1) - wild.EYE, axis=1) / 0.24) ** 4))
    tone = mix(tone, root(INK), socket)
    scales = smooth(1.42, 1.26, y) * smooth(-0.5, -0.66, z)
    tone = mix(tone, root(BRASS), scales)
    socks = smooth(0.62, 0.4, y) * smooth(0.6, 0.8, z)
    tone = mix(tone, root(CREAM), socks)
    band = smooth(4.66, 4.74, z) * smooth(5.2, 5.12, z)
    return mix(tone, root(GILT), band * smooth(1.2, 1.4, y))


def eye(b, s, fine):
    spot, out = wild.EYE * (s, 1, 1), wild.GAZE * (s, 1, 1)
    lat = unit(np.cross((0, 1.0, 0), out)) * s
    high = unit(np.cross(out, lat)) * s
    rows, n = (4, 14) if fine else (2, 8)
    points, uv = [spot + out * 0.1], [(0.0, 0.0)]
    a = np.linspace(0, math.tau, n, endpoint=False)
    for i in range(1, rows + 1):
        q = i / rows
        for w in a:
            u, v = math.cos(w) * q, math.sin(w) * q
            points.append(spot + lat * u * 0.215 + high * v * 0.19 + out * (0.1 * (1 - q * q) - 0.02 * q * q))
            uv.append((u, v))
    points, uv = np.array(points), np.array(uv)
    faces = [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)]
    for i in range(1, rows):
        p, q = 1 + (i - 1) * n, 1 + i * n
        for j in range(n):
            faces += [(p + j, q + j, q + (j + 1) % n), (p + j, q + (j + 1) % n, p + (j + 1) % n)]
    faces = np.array(faces)
    flat = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    faces = np.where(((flat @ out) < 0)[:, None], faces[:, ::-1], faces)
    b.add(points, faces, np.broadcast_to(out, points.shape), first='head', tone=np.column_stack([uv * 0.5 + 0.5, np.full(len(uv), 1.0 if s > 0 else 0.0)]), kind=0.5)


def feather(b, s, bone, at, way, up, long, wide, low, high, rows, seed, bend=0.12, tip=0.0, loose=0.0, keel=0.26, kind=0.0, lift=0.0, fade=(0.3, 0.95), edge=None):
    p, f, along = wild.plume(at, way, up, long, wide, bend, rows, tip, keel)
    if s < 0:
        p, f = p * FLIP, f[:, ::-1]
    tone = mix(np.tile(root(low), (len(p), 1)), root(high), smooth(*fade, along))
    if edge:
        tone = mix(tone, root(edge), smooth(0.8, 0.97, along))
    rim = np.append(np.tile((1.0, 0.0, 1.0), len(rows)), 1.0) if kind else 0.0
    b.add(p, f, first=bone, tone=tone, glow=rim, loose=loose * along ** 1.5, seed=seed, kind=kind, lift=lift * along * long / 1.2)


COVERTS = (
    (0.56, 0.98, 0.1, ((NIGHT, '#2f78b8'), (DEEP, TEAL))),
    (0.37, 0.96, 0.18, ((INK, SEA), (DEEP, '#2f78b8'))),
    (0.21, 0.94, 0.25, ((DEEP, MINT), (INK, SEA))),
)


def sleeve(b, s, side, line, thick, owner, count=17):
    gap = 0.93 / count
    for row, (angle, size) in enumerate(((0.95, 1.0), (0.3, 0.74))):
        for i in range(count):
            t = 0.04 + gap * (i + 0.5 * row)
            k = t * (len(line) - 1)
            a = int(k)
            at = line[a] + (line[a + 1] - line[a]) * (k - a)
            r = np.interp(k, np.arange(len(line)), thick)
            along = unit(line[a + 1] - line[a])
            bone = ('wing', 'elbow', 'wrist')[owner[a]] + side
            for face in (1, -1):
                start = at + np.array((0, face * 0.8 * math.sin(angle), -math.cos(angle))) * r
                way = unit(along * 0.42 + (0, face * 0.1, 1))
                low, high = ((INK, SEA), (DEEP, TEAL))[(i + row) % 2] if face > 0 else (DEEP, NIGHT)
                feather(b, s, bone, start, way, (0, face, -0.5), (0.92 - 0.42 * t) * size, 0.23 - 0.1 * t, low, high, wild.SCALE, (i * 0.37 + row * 0.5) % 1, 0.16, kind=0.25 if face > 0 else 1.0)


def wings(b, s, side, fine):
    line = flow([wild.S, wild.E, wild.W, wild.H + (0.35, 0, 0.1)], 12 if fine else 6)
    owner = np.searchsorted([wild.E[0] - 0.02, wild.W[0] - 0.02], line[:, 0])
    n = 6 if fine else 4
    thick = np.interp(np.linspace(0, 1, len(line)), (0, 0.15, 0.5, 0.8, 1), (0.36, 0.34, 0.23, 0.18, 0.05))
    p, f = tube(line, thick, n, flat=0.8)
    ids = [b.index[name + side] for name in ('wing', 'elbow', 'wrist')]
    first = np.array([ids[o] for o in np.repeat(owner, n)] + [ids[2]])
    p, f = (p, f) if s > 0 else (p * FLIP, f[:, ::-1])
    b.add(p, f, first=first, tone=NIGHT)
    up = np.array((0.0, 1, 0))
    if fine:
        sleeve(b, s, side, line, thick, owner)
    for i, (name, base, at, way, long, wide, _) in enumerate(wild.QUILLS):
        hand = name.startswith('prime')
        hue = (('#2f5fae', INK) if i % 2 else (TEAL, DEEP)) if hand else ((DEEP, TEAL) if i % 2 else (NIGHT, SEA))
        rows = (wild.FINGER if hand else wild.BLADE) if fine else wild.SCALE
        feather(b, s, name + side, at + up * (0.012 * i - 0.04), way, up, long, wide if fine or not hand else wide * 0.75, *hue, rows, i / 18, 0.02 if hand else 0.05, 0.06 if hand else 0.02, kind=0.25, edge=GILT if hand and fine else None)
        for reach, k, lift, hues in COVERTS if fine else COVERTS[:1]:
            feather(b, s, name + side, at + up * (lift + 0.01 * i) - way * 0.1, way, up, long * reach, min(0.36, wide * 1.12) * k, *hues[i % 2], wild.SCALE, i / 18, 0.1, kind=0.25)
        if fine:
            feather(b, s, name + side, at - up * (0.1 + 0.01 * i) - way * 0.05, way, -up, long * 0.5, wide * 0.98, DEEP, NIGHT, wild.SCALE, i / 18, 0.05, kind=1.0)
    if fine:
        feather(b, s, 'wrist' + side, wild.W + (0.05, 0.14, -0.1), unit(np.array((0.92, 0.12, 0.2))), up, 0.95, 0.14, NIGHT, MINT, wild.BLADE, 0.4, 0.1, kind=0.25)


def ring(f, centre, axis, turn):
    axis = unit(np.asarray(axis, float))
    front = unit(np.array((0, 0, -1.0)) + axis * axis[2])
    out = front * math.cos(turn) + np.array((1.0, 0, 0)) * math.sin(turn)
    at = wild.shore(f, centre, out)
    n = wild.leaning(f, at)
    return at, n, unit(-axis + n * (axis @ n))


MANE = (
    (0.05, 0.86, 0.19, 8, 0.4), (0.17, 0.92, 0.18, 8, 0.42), (0.29, 0.96, 0.175, 7, 0.44), (0.41, 0.98, 0.165, 7, 0.46), (0.53, 0.94, 0.15, 6, 0.48), (0.65, 0.86, 0.14, 6, 0.5), (0.77, 0.74, 0.13, 6, 0.52), (0.88, 0.6, 0.12, 5, 0.5),
)
BREAST = ((1.72, 0.6, 0.2, 5, 1.0), (1.96, 0.66, 0.2, 6, 1.18), (2.2, 0.7, 0.2, 6, 1.3), (2.44, 0.72, 0.2, 6, 1.36), (2.68, 0.72, 0.2, 6, 1.4))


def mane(b, f, fine):
    spine = flow(wild.NAPE, 101)
    way = unit(np.gradient(spine, axis=0))
    for k, (t, long, wide, half, flare) in enumerate(MANE if fine else MANE[::2]):
        k = k if fine else k * 2
        half = half if fine else half - 2
        wide = wide if fine else wide * 1.7
        i0 = int(t * 100)
        bone = 'chest' if t < 0.1 else 'neck' if t < 0.35 else 'neck2' if t < 0.6 else 'neck3' if t < 0.86 else 'head'
        count = half * 2 + 1
        for i in range(count):
            turn = ((i + (0.5 if k % 2 else 0.0)) / count * 2 - 1) * math.pi
            at, n, down = ring(f, spine[i0], way[i0], turn)
            front = abs(turn) < 0.82
            back = smooth(1.2, 2.6, np.array([abs(turn)]))[0]
            size = long * (0.72 if front else 1 + 0.16 * back)
            hue = (DUSK, CREAM) if front else ((INK, TEAL), (INK, NIGHT), (DEEP, SEA))[(i + k) % 3]
            feather(b, 1, bone, at - n * 0.04 - down * 0.08, unit(down + n * flare), n, size, wide, *hue, wild.LANCE, (i * 0.31 + k * 0.17) % 1, 0.16, 0, 0.35, 0.42, lift=0.35 if front else 0.75 + 0.25 * back, fade=(0.1, 0.78), edge=GILT if not front and (i + k) % 3 != 1 and fine else None)


def breast(b, f, fine):
    for k, (y, long, wide, half, reach) in enumerate(BREAST if fine else BREAST[::2]):
        half = half if fine else half - 2
        count = half * 2 + (k % 2)
        for i in range(count):
            turn = ((i + 0.5) / count * 2 - 1) * reach * 1.45
            at, n, down = ring(f, (0, y, -0.95), (0, 1, 0), turn)
            front = abs(turn) < 0.95
            hue = (DUSK, CREAM) if front else ((INK, TEAL), (DEEP, SEA), (INK, '#2f78b8'))[(i + k) % 3]
            feather(b, 1, 'chest', at - n * 0.05 - down * 0.12, unit(down + n * (0.4 if front else 0.26)), n, long, wide if fine else wide * 1.6, *hue, wild.LANCE if front else wild.SCALE, (i * 0.31 + k * 0.23) % 1, 0.18, 0, 0.3, 0.45, lift=0.25, fade=(0.08, 0.72))


def crest(b, s, side, fine):
    rows = wild.BLADE if fine else wild.SCALE
    for i, (long, rise, lean, wide) in enumerate(((1.16, 0.78, 0.78, 0.105), (0.78, 0.36, 1.0, 0.09))):
        feather(b, s, 'ear' + side, (0.3, 5.18 - 0.05 * i, -1.98 + 0.1 * i), unit(np.array((0.3, rise, lean))), (0.75, 0.35, -0.55), long, wide, DEEP, TEAL, rows, 0.2 * i, -0.2, edge=GILT)
    for i in range(5 if fine else 2):
        t = i / 4
        at = np.array((0.08 + 0.37 * t, 5.08 + 0.13 * math.sin(t * 2.2), -2.86 + 0.95 * t))
        feather(b, s, 'brow' + side, at, unit(np.array((0.42 + 0.2 * t, 0.3 + 0.14 * t, 0.8))), (0.2, 1, -0.35), 0.4 + 0.1 * t, 0.09, INK, NIGHT if i % 2 else TEAL, wild.LANCE, t, -0.05)
    for i in range(3 if fine else 1):
        feather(b, s, 'head', np.array((0.1 + 0.09 * i, 5.24 - 0.03 * i, -2.2 + 0.18 * i)), unit(np.array((0.12 + 0.1 * i, 0.32, 0.9))), (0, 1, -0.3), 0.74 - 0.1 * i, 0.11, DEEP, SEA if i % 2 else TEAL, wild.LANCE, i * 0.3, -0.12, lift=0.9, edge=GILT)
    for i in range(4 if fine else 1):
        a = i / 3
        feather(b, s, 'head', np.array((0.34 + 0.05 * a, 4.98 - 0.3 * a, -2.06 - 0.06 * a)), unit(np.array((0.42, 0.1 - 0.7 * a, 0.8))), (1, 0.1, -0.35), 0.46, 0.1, DEEP, TEAL if i % 2 else NIGHT, wild.LANCE, i * 0.2, 0.05, lift=0.4)


def breeches(b, s, side, fine):
    if not fine:
        return
    for row, (y, size, z) in enumerate(((1.86, 0.42, -0.9), (1.62, 0.31, -0.88))):
        for i in range(8):
            a = (i + 0.5 * row) / 8 * math.tau
            out = np.array((math.cos(a), 0, math.sin(a)))
            feather(b, s, ('arm' if row == 0 else 'fore') + side, np.array((0.94, y, z)) + out * size * 0.8, unit(np.array((out[0] * 0.24, -1, out[2] * 0.24 - 0.12))), out, 0.56, 0.17, INK if i % 2 else DEEP, TEAL if (i + row) % 2 else NIGHT, wild.LANCE, i / 8, 0.05, 0, 0.3, fade=(0.1, 0.8))


def cuffs(b, fine):
    for y, r in ((1.06, 0.29), (0.94, 0.28)):
        a = np.linspace(0, math.tau, 13 if fine else 7)
        path = np.stack([0.905 + np.cos(a) * r, y + 0.03 * np.sin(a), -1.07 + np.sin(a) * r], 1)
        p, f = tube(path, np.full(len(a), 0.045), 5 if fine else 3, False)
        b.add(p, f, first='shankR', tone=GILT, glow=0.25)


def tuft(b, fine):
    j = np.array((0, 2.55, 5.3))
    path = flow([j - (0, 0.16, 0.1), j + (0, 0.24, 0.16), j + (0, 0.66, 0.3), j + (0, 0.98, 0.62), j + (0, 0.94, 1.0)], 9 if fine else 5)
    n = 9 if fine else 5
    p, f = tube(path, np.interp(np.linspace(0, 1, len(path)), (0, 0.16, 0.3, 0.7, 1), (0.13, 0.36, 0.31, 0.14, 0.03)), n)
    k = np.concatenate([np.repeat(np.linspace(0, 1, len(path)), n), [1.0]])
    b.add(p, f, first='tuft', tone=mix(np.tile(root(HAT), (len(p), 1)), root('#8a6bff'), k))
    brim, g = tube([j + (0, 0.02, 0.03), j + (0, 0.12, 0.09)], [0.42, 0.37], 10 if fine else 6, False)
    b.add(brim, g, first='tuft', tone=GILT, glow=0.35)
    star = j + (0, 0.76, 1.16)
    a = np.linspace(0, math.tau, 10, endpoint=False) + math.pi / 2
    r = np.where(np.arange(10) % 2, 0.1, 0.24)
    rim = star + np.stack([np.cos(a) * r, np.sin(a) * r, np.zeros(10)], 1)
    points = np.vstack([rim, star + (0, 0, 0.09), star - (0, 0, 0.09)])
    faces = np.array([(i, (i + 1) % 10, 10) for i in range(10)] + [((i + 1) % 10, i, 11) for i in range(10)])
    b.add(points, faces, first='tuft', tone='#ffe9a0', glow=1.0)


def saddle(b, f, fine):
    for i in range(7 if fine else 3):
        t = i / (6 if fine else 2)
        for s in (1, -1):
            x = 0.2 + 0.16 * t
            at = wild.shore(f, (x, 2.3, -0.6 + 1.5 * t), (0.12, 1, 0))
            n = wild.leaning(f, at)
            back = unit(np.array((0.25, 0, 1.0)) - n * (np.array((0.25, 0, 1.0)) @ n))
            feather(b, s, 'chest' if t < 0.5 else 'belly', at - back * 0.12, unit(back + n * 0.2), n, 0.8, 0.24, INK, TEAL if i % 2 else NIGHT, wild.SCALE, t, 0.08, 0, 0.3, 0.4, lift=0.5, fade=(0.1, 0.85))


RIBBON, SEAL, PUFF, DREAM, STAR, GLANCE = (k / 5 for k in range(6))


def runes(body, bones):
    points, first, second, share, f = body
    glow = Beast(bones)
    turn = [0]
    square = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)], float)
    up = np.array((0.0, 1, 0))
    chart = np.array([(0, 1, 2), (0, 2, 3)])

    def seal(at, high, side, size, phase, kind=SEAL, sign=None, n=None, **more):
        sign = turn[0] % 14 if sign is None else sign
        turn[0] += 5
        p = np.asarray(at, float) + (square[:, :1] * side + square[:, 1:] * high) * size
        glow.add(p, chart, np.tile(np.cross(side, high) if n is None else n, (4, 1)), tone=np.column_stack([square * 0.5 + 0.5, np.full(4, sign / 15)]), glow=phase, kind=kind, **more)

    longest = np.linalg.norm(wild.H - wild.W) + np.linalg.norm(wild.W - wild.E) + np.linalg.norm(wild.E - wild.S) + 2.6
    before = {'wing': (wild.S, 0.0), 'elbow': (wild.E, np.linalg.norm(wild.E - wild.S)), 'wrist': (wild.W, np.linalg.norm(wild.E - wild.S) + np.linalg.norm(wild.W - wild.E))}
    for s, side in wild.SIDES:
        flip = np.array((s, 1, 1))
        for i, (name, base, at, way, long, wide, _) in enumerate(wild.QUILLS):
            hand = name.startswith('prime')
            across = np.cross(way, up)
            start, run = before[base]
            run += np.linalg.norm(at - start)
            tip = 0.06 if hand else 0.02
            bend = 0.02 if hand else 0.05
            t = np.linspace(0.02 if i % 2 else 0.1, 0.95, 5)
            line = at + up * (0.012 * i - 0.04) + way * long * t[:, None] - up * (bend * long * t * t)[:, None] + across * (tip * long * t * t)[:, None]
            for face, high in ((1, np.interp(t, (0, 0.2, 0.22, 0.36, 0.38, 0.55, 0.6, 1), (0.42, 0.42, 0.33, 0.33, 0.25, 0.25, 0.13, 0.07)) + 0.008 * i), (-1, np.interp(t, (0, 0.5, 0.56, 1), (0.24, 0.24, 0.05, 0.05)) + 0.01 * i)):
                spine = line + up * (high * face)[:, None]
                p = np.stack([spine - across * 0.17, spine + across * 0.17], 1).reshape(-1, 3) * flip
                q = np.array([v for k in range(4) for v in ((k * 2, k * 2 + 1, k * 2 + 3), (k * 2, k * 2 + 3, k * 2 + 2))])
                tone = np.column_stack([np.repeat(t * long / LINE, 2), np.tile((0.0, 1.0), 5), np.full(10, (i * 0.381 + 0.13 * face) % 1)])
                glow.add(p, q, np.tile(up * face, (10, 1)), first=name + side, tone=tone, glow=np.repeat((run + t * long) / longest, 2) * 0.96, kind=RIBBON, seed=i / 18)
        for y, z, size in ((2.56, -0.2, 0.2), (2.2, 0.16, 0.17), (2.62, 0.5, 0.18), (2.3, 0.9, 0.17), (2.44, 1.42, 0.22), (1.74, 1.12, 0.17), (2.0, 1.78, 0.16)):
            at = wild.shore(f, (0, y, z), (1, 0, 0))
            n = wild.leaning(f, at)
            high = unit(up - n * n[1])
            near = np.argmin(((points - at * flip) ** 2).sum(1))
            seal((at + n * 0.03) * flip, high * flip, unit(np.cross(high, n)) * flip * s, size, 0.12 + 0.14 * (z + 0.3), first=np.full(4, first[near]), second=np.full(4, second[near]), share=share[near])
        seal(wild.EYE * flip + wild.GAZE * flip * 0.16, up, (1, 0, 0), 0, 0, GLANCE, 14, wild.GAZE * flip, first='head')
    for i in range(16):
        seal((0, 0, 0), up, (1, 0, 0), 0, (i * 0.618) % 1, PUFF, first='head', seed=(i * 0.414 + 0.2) % 1)
    for i in range(5):
        seal((0, 0, 0), up, (1, 0, 0), 0, i / 5, DREAM, first='head', seed=(i * 0.732) % 1)
    seal(np.array((0, 3.31, 6.46)), up, (1, 0, 0), 0, 0, STAR, 14, first='tuft')
    return glow


def make(f, body, fine):
    b = Beast(wild.rig())
    j = {row[0]: np.array(row[2:], float) for row in b.bones}
    points, faces, normals = body
    reach, near = reach_of(j)
    first, second, share = sheathed(points, faces, b.index, reach, near, 5 if fine else 3)
    chest = np.exp(-(((points - (0, 2.2, -0.8)) / (1.3, 1.3, 1.5)) ** 2).sum(1))
    b.add(points, faces, normals, first=first, second=second, share=share, swell=chest, tone=coat(points))
    top, low = wild.beak(fine)
    down = smooth(-2.9, -3.2, top[0][:, 2]) * smooth(5.0, 4.7, top[0][:, 1])
    b.add(*top, first='head', tone=mix(mix(np.tile(root(GILT), (len(top[0]), 1)), root(BRASS), smooth(-2.62, -2.86, top[0][:, 2])), root('#3a2016'), down), glow=0.05)
    b.add(*low, first='jaw', tone=BRASS, glow=0.04)
    for s, side in wild.SIDES:
        eye(b, s, fine)
        crest(b, s, side, fine)
        breeches(b, s, side, fine)
        wings(b, s, side, fine)
        for (p, q), hard in wild.talons(s, fine):
            b.add(p, q, first='toes' + side, tone='#2c1b33' if hard else BRASS)
    mane(b, f, fine)
    breast(b, f, fine)
    saddle(b, f, fine)
    cuffs(b, fine)
    tuft(b, fine)
    return b, runes((points, first, second, share, f), b.bones) if fine else None


def care(points):
    return np.where((points[:, 1] > 4.5) & (points[:, 2] < -1.6), 5.0, 1.0) * np.where(points[:, 1] < 0.6, 2.2, 1.0)


def griffin():
    start = time.time()
    f = wild.form()
    points, faces = nets(f, *wild.grid(0.075), 4)[:2]
    points[np.abs(points[:, 0]) < 1e-4, 0] = 0
    print('molde', len(faces), round(time.time() - start, 1), 's', flush=True)
    levels, glow = [], None
    for goal, fine in LEVELS:
        p, q = thinned(points, faces, goal, care)
        p, n = seated(f, p, q)
        flat = np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]])
        q = np.where(((flat * n[q].mean(1)).sum(1) < 0)[:, None], q[:, ::-1], q)
        b, seals = make(f, (p, q, n), fine)
        glow = seals or glow
        levels.append(b.packed())
        print('nivel', len(levels[-1][1]), 'triangulos', round(time.time() - start, 1), 's', flush=True)
    names = {row[0]: i for i, row in enumerate(wild.rig())}
    fold = []
    for name, (x, y, z, w) in wild.folded().items():
        for s, side in wild.SIDES:
            fold.append([names[name + side], *[round(v, 5) for v in (x, y * s, z * s, w)]])
    pack('griffin', levels + [glow.packed()], wild.rig(), {'fold': fold, 'quills': [[names[name + side], *[round(float(v), 4) for v in way * (s, 1, 1)], round(long, 2)] for name, _, _, way, long, *_ in wild.QUILLS for s, side in wild.SIDES], 'signs': base64.b64encode(wild.alphabet().tobytes()).decode()}, SPAN)


if __name__ == '__main__':
    griffin()
