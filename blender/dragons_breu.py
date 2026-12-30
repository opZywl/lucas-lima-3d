import math
import numpy as np
from dragons_breu_wing import BONES, S, UPPER, poses, wings
from dragons_shape import SIDES, at, flow, nest, rig
from dragons_sculpt import around, blob, carve, hermite, melt, melted, mirrored, rope, rows, sculpted, set_in, slope, steps
from life_shape import ZONE, unit

HEAD = np.array((0, 2.35, -8.3))
SOLE = -3.9
BROW = [(0.1, -0.09, -1.98), (0.21, -0.01, -1.7), (0.4, 0.13, -1.34), (0.58, 0.27, -0.94), (0.72, 0.42, -0.5), (0.8, 0.6, -0.04)]
CHEEK = [(0.37, -0.27, -1.74), (0.5, -0.21, -1.42), (0.65, -0.15, -1.0), (0.76, -0.11, -0.56), (0.87, -0.04, -0.12)]
EYE = np.array((0.29, -0.02, -1.1))
LOOK = unit((0.6, -0.07, -0.8))
BALL = 0.3
LONG, HIGH, LOW, SLANT = math.radians(48), math.radians(9), math.radians(5), math.radians(27)
HORN = [(0.36, 0.2, -0.52), (0.55, 0.42, 0.02), (0.78, 0.62, 0.7), (1.0, 0.8, 1.46), (1.18, 1.08, 2.2), (1.34, 1.56, 2.82)]
SPUR = [(0.56, 0.06, -0.34), (0.82, 0.13, 0.14), (1.06, 0.22, 0.68), (1.24, 0.44, 1.2)]
JOINTS = [
    ('body', None, 0, 0, 0), ('chest', 'body', 0, 0.2, -0.7), ('hips', 'body', 0, 0.2, 1.1),
    ('neck1', 'chest', 0, 0.7, -2.9), ('neck2', 'neck1', 0, 1.3, -4.25), ('neck3', 'neck2', 0, 1.8, -5.6), ('neck4', 'neck3', 0, 2.12, -6.95), ('head', 'neck4', *HEAD),
    ('jaw', 'head', 0, HEAD[1] - 0.46, HEAD[2] - 0.42), ('nose', 'head', 0, HEAD[1] - 0.3, HEAD[2] - 2.7),
    ('brow?', 'head', 0.52, HEAD[1] + 0.2, HEAD[2] - 0.8), ('lidu?', 'head', *(HEAD + EYE)), ('lidd?', 'head', *(HEAD + EYE)), ('lip?', 'head', 0.36, HEAD[1] - 0.4, HEAD[2] - 1.5),
    ('cheek?', 'head', 0.6, HEAD[1] - 0.4, HEAD[2] - 0.5), ('tip?', 'head', *(HEAD + HORN[-1])),
    *BONES,
    ('fore1?', 'chest', 1.15, -0.35, -2.1), ('fore2?', 'fore1?', 1.95, -1.75, -1.35), ('fore3?', 'fore2?', 1.95, -3.3, -2.35),
    ('hind1?', 'hips', 1.0, 0.1, 2.5), ('hind2?', 'hind1?', 1.95, -1.55, 1.2), ('hind3?', 'hind2?', 1.9, -2.35, 3.3),
    ('tail1', 'hips', 0, 0.2, 3.5), ('tail2', 'tail1', 0, 0.14, 5.3), ('tail3', 'tail2', 0, 0.08, 7.1), ('tail4', 'tail3', 0, 0.03, 8.8), ('tail5', 'tail4', 0, 0.0, 10.3), ('blade', 'tail5', 0, 0.0, 11.6), ('end', 'blade', 0, 0.7, 13.5)
]
RIG = rig(*[(name, parent, x / S, y / S, z / S) for name, parent, x, y, z in JOINTS])
SPOT = {name.replace('?', side): np.array((x * s, y, z)) for name, parent, x, y, z in JOINTS for s, side in SIDES}

SPINE = [(2.42, -8.0), (2.14, -6.95), (1.78, -5.6), (1.3, -4.25), (0.82, -3.0), (0.48, -2.0), (0.32, -0.8), (0.3, 0.6), (0.3, 2.0), (0.24, 3.4), (0.16, 5.0), (0.08, 7.0), (0.03, 8.8), (0.0, 10.3), (0.0, 12.0)]
TRUNK = [
    (-3.9, 0.95, 1.2, 1.15, 1.45), (-3.2, 0.62, 1.5, 1.36, 1.92), (-2.4, 0.34, 1.74, 1.56, 2.2), (-1.5, 0.2, 1.8, 1.64, 2.22), (-0.6, 0.18, 1.58, 1.5, 1.88), (0.3, 0.22, 1.22, 1.24, 1.36),
    (1.1, 0.26, 0.96, 1.04, 0.94), (1.9, 0.26, 0.95, 1.0, 0.86), (2.7, 0.24, 1.02, 1.0, 0.92), (3.5, 0.2, 0.98, 0.93, 0.95), (4.5, 0.16, 0.85, 0.79, 0.81), (5.8, 0.11, 0.66, 0.62, 0.62), (7.2, 0.06, 0.48, 0.45, 0.45), (8.6, 0.02, 0.33, 0.32, 0.32)]
TAIL = [(7.9, 0.39), (8.8, 0.32), (9.7, 0.255), (10.5, 0.2), (11.2, 0.16), (11.9, 0.13)]
NECK = [(0, 0.45, -2.1), (0, 0.98, -3.55), (0, 1.52, -5.0), (0, 1.92, -6.4), (0, 2.16, -7.7), (0, 2.22, -8.45)]
SKULL = [
    (0.25, 0.0, 0.48, 0.36, 0.46), (-0.15, 0.02, 0.63, 0.38, 0.6), (-0.55, 0.0, 0.71, 0.37, 0.68), (-0.92, -0.04, 0.67, 0.34, 0.66), (-1.28, -0.12, 0.565, 0.29, 0.6), (-1.56, -0.2, 0.49, 0.25, 0.52), (-1.85, -0.255, 0.44, 0.21, 0.45),
    (-2.14, -0.295, 0.415, 0.2, 0.4), (-2.38, -0.32, 0.405, 0.205, 0.38), (-2.58, -0.345, 0.37, 0.195, 0.36), (-2.73, -0.38, 0.285, 0.165, 0.33), (-2.83, -0.43, 0.14, 0.11, 0.25)]
MOUTH = [(-3.0, -0.64), (-2.75, -0.64), (-2.56, -0.6), (-2.36, -0.535), (-2.12, -0.585), (-1.84, -0.52), (-1.46, -0.61), (-1.16, -0.6), (-0.9, -0.7), (-0.66, -0.82), (0.3, -0.95)]
JAW = [
    (-0.12, -0.8, 0.4, 0.2, 0.42), (-0.42, -0.84, 0.57, 0.24, 0.62), (-0.72, -0.84, 0.59, 0.3, 0.6), (-1.05, -0.78, 0.52, 0.3, 0.46), (-1.45, -0.72, 0.45, 0.3, 0.38), (-1.85, -0.7, 0.4, 0.3, 0.35), (-2.15, -0.71, 0.375, 0.28, 0.35),
    (-2.42, -0.72, 0.335, 0.24, 0.35), (-2.6, -0.74, 0.25, 0.18, 0.31), (-2.72, -0.77, 0.12, 0.11, 0.19)]
FORE = [(1.15, -0.35, -2.1), (1.62, -1.1, -1.8), (1.95, -1.75, -1.35), (1.98, -2.5, -1.85), (1.95, -3.3, -2.4)]
HIND = [(1.0, 0.1, 2.5), (1.55, -0.75, 1.9), (1.95, -1.55, 1.2), (1.93, -1.95, 2.3), (1.9, -2.35, 3.3), (1.9, -3.1, 2.95), (1.9, -3.6, 2.6)]
FEET = ((1.95, -3.42, -2.55, 0.0), (1.9, -3.46, 2.65, 1.0))
OWN = 12
HOOK, BENDS, WRAP = 0.5, 0.55, 1.45
REST, SOFT = -0.75, 0.73


def on(p):
    return HEAD + np.asarray(p, float)


def mouth(z):
    return hermite(np.clip(z, MOUTH[0][0], MOUTH[-1][0]), np.array([m[0] for m in MOUTH]), np.array([m[1] for m in MOUTH]))


def sides(out, roll):
    lat = unit(np.cross((0, 1, 0), out))
    up = np.cross(out, lat)
    c, s = math.cos(roll), math.sin(roll)
    return lat * c - up * s, up * c + lat * s


LAT, UP = sides(LOOK, SLANT)
ORBIT = np.stack([LAT, UP, LOOK], 1)
NARE = around(0.42, -0.62, 0.0)


def close(p, path, r, f):
    path = np.asarray(path, float)
    out = np.full(len(p), 9.0)
    own = ((p > path.min(0) - r) & (p < path.max(0) + r)).all(1)
    if own.any():
        out[own] = f(p[own])
    return out


def cable(p, path, radii, flat=(1, 1, 1), room=0.9):
    return close(p, path, max(radii) + room, lambda q: rope(q, path, radii, 4, flat))


def lump(p, spot, r, turn=None, room=0.9):
    return close(p, [spot], max(r) + room, lambda q: blob(q, spot, r, turn))


def crown(z):
    table = np.array(SKULL)[::-1]
    return np.array([np.interp(z, table[:, 0], table[:, i]) for i in range(1, 5)])


def creases():
    out = []
    for z in (-2.06, -1.9, -1.73, -1.55):
        yc, w, up, dn = crown(z)
        line = []
        for a, back_ in ((22, -0.1), (48, 0.0), (74, 0.09), (100, 0.2), (122, 0.27)):
            yc, w, up, dn = crown(z + back_)
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            k = (abs(c) ** 2.9 + abs(s) ** 2.9) ** (-1 / 2.9)
            line.append((w * s * k, yc + (up if c > 0 else dn) * c * k, z + back_))
        out.append(line)
    return out


CREASES = creases()


def lips():
    out = []
    for z in np.linspace(-2.66, -0.72, 13):
        yc, w, up, dn = crown(z)
        y = float(mouth(np.array([z]))[0]) + 0.05
        out.append((w * max(0.0, 1 - min(1, abs(y - yc) / dn) ** 2.9) ** (1 / 2.9) + 0.005, y, z))
    return out


def skull(p):
    p = np.column_stack([np.abs(p[:, 0]), p[:, 1:]])
    head = rows(p, SKULL, 2.9)
    head = melt(head, cable(p, [(0.46, -0.27, -1.6), (0.62, -0.18, -1.2), (0.73, -0.14, -0.8), (0.75, -0.14, -0.4)], [0.03, 0.07, 0.1, 0.09], (1, 0.8, 1), 0.4), 0.12)
    head = melt(head, lump(p, (0.56, -0.56, -0.26), (0.27, 0.46, 0.42), around(0, 0.25, 0), 0.5), 0.16)
    head = melt(head, cable(p, [(0, -0.17, -2.5), (0, -0.1, -2.0), (0, 0.06, -1.5), (0, 0.3, -0.92)], [0.035, 0.055, 0.075, 0.075], (1.3, 1, 1), 0.4), 0.09)
    head = carve(head, lump(p, (0.7, -0.42, -1.18), (0.21, 0.1, 0.38), around(0.15, -0.2, 0), 0.4), 0.08)
    head = carve(head, lump(p, (0, 0.48, -0.3), (0.17, 0.13, 0.62), None, 0.4), 0.12)
    for line in CREASES:
        head = melt(head, cable(p, line, [0.02, 0.045, 0.05, 0.04, 0.015], (1, 1, 1), 0.25), 0.06)
    head = melt(head, lump(p, (0.25, -0.2, -2.43), (0.14, 0.12, 0.22), around(0.25, 0.1, 0), 0.4), 0.07)
    head = carve(head, lump(p, EYE + LOOK * BALL * 1.12, (0.36, 0.11, 0.25), ORBIT, 0.35), 0.05)
    head = carve(head, lump(p, (0.45, -0.15, -1.6), (0.075, 0.05, 0.26), around(0.2, 0.35, 0), 0.3), 0.06)
    head = carve(head, lump(p, (0.3, -0.185, -2.58), (0.075, 0.055, 0.16), around(0.55, -0.35, 0.5), 0.3), 0.03)
    head = melt(head, cable(p, LIPS, [0.045, 0.055, 0.06, 0.06, 0.05], (1, 1, 1), 0.25), 0.045)
    head = carve(head, np.maximum(p[:, 1] - mouth(p[:, 2]), p[:, 2] + 0.62), 0.02)
    return head


LIPS = lips()


def torso(p):
    body = np.full(len(p), 9.0)
    own = p[:, 2] > -4.6
    body[own] = rows(p[own], TRUNK, 2.1)
    body = melt(body, cable(p, NECK, [1.98, 1.76, 1.46, 1.18, 0.94, 0.78], (0.88, 1, 1)), 0.6)
    body = melt(body, cable(p, [(0.5, 1.96, -8.0), (0.84, 1.42, -6.3), (1.2, 0.8, -4.4), (1.42, 0.2, -2.8)], [0.2, 0.34, 0.48, 0.52]), 0.26)
    return melt(body, cable(p, [(0, -0.95, -3.4), (0, -2.02, -2.4), (0, -2.24, -1.25), (0, -1.54, 0.1), (0, -0.62, 1.2)], [0.22, 0.32, 0.3, 0.22, 0.1]), 0.46)


def flesh(p):
    p = np.column_stack([np.abs(p[:, 0]), p[:, 1:]])
    body = torso(p)
    body = melt(body, lump(p, (1.2, 1.5, -1.45), (0.84, 1.12, 1.75), around(0, 0.16, -0.32)), 0.34)
    body = melt(body, lump(p, (1.25, -0.3, -2.25), (0.96, 1.52, 1.22)), 0.36)
    body = melt(body, lump(p, (1.12, -0.15, 2.3), (0.8, 1.42, 1.5), around(0, -0.42, 0)), 0.36)
    body = melt(body, cable(p, UPPER, [1.2, 1.12, 0.78, 0.6]), 0.44)
    body = melt(body, cable(p, [(1.5, 0.75, -2.35), (2.7, 1.2, -1.8), (3.9, 1.6, -1.1)], [0.52, 0.5, 0.24]), 0.3)
    fore = cable(p, FORE, [1.0, 0.95, 0.63, 0.5, 0.36])
    fore = melt(fore, cable(p, [(2.22, -1.75, -1.5), (2.26, -2.4, -1.95), (2.03, -3.1, -2.35)], [0.27, 0.25, 0.15]), 0.16)
    hind = cable(p, HIND, [1.15, 1.16, 0.74, 0.46, 0.29, 0.25, 0.31])
    hind = melt(hind, cable(p, [(1.94, -1.6, 1.75), (1.92, -1.9, 2.7), (1.9, -2.26, 3.42)], [0.36, 0.25, 0.14]), 0.18)
    for x, y, z, rear in FEET:
        foot = np.full(len(p), 9.0)
        for out in (-1, 0, 1):
            toe = [(x, y, z), (x + out * 0.42, SOLE + 0.3, z - 0.66 + abs(out) * 0.12), (x + out * 0.76, SOLE + 0.19, z - 1.28 + abs(out) * 0.3)]
            foot = melt(foot, cable(p, toe, [0.38, 0.31, 0.215]), 0.14)
        if rear:
            hind = melt(hind, foot, 0.18)
        else:
            fore = melt(fore, foot, 0.18)
    body = melt(body, fore, 0.34)
    body = melt(body, hind, 0.36)
    own = p[:, 2] < HEAD[2] + 0.75
    if own.any():
        body[own] = melt(body[own], skull(p[own] - HEAD), 0.16)
    return body


def chin(p):
    p = np.column_stack([np.abs(p[:, 0]), p[:, 1:]])
    low = rows(p, JAW, 3.0)
    low = melt(low, rope(p, [(0.42, -1.28, -0.3), (0.5, -1.3, -0.62), (0.4, -1.1, -1.2), (0.32, -1.0, -1.9), (0.2, -1.0, -2.46), (0.03, -0.98, -2.6)], [0.09, 0.12, 0.085, 0.075, 0.075, 0.07]), 0.08)
    low = carve(low, blob(p, (0.6, -0.98, -1.5), (0.13, 0.09, 0.5)), 0.08)
    return np.maximum(low, p[:, 1] - mouth(p[:, 2]) - 0.02)


def hooked(p, z):
    rise, run = p[:, 1] - SOLE, z - p[:, 2] - HOOK
    turn = np.clip(run / BENDS, 0, 1) * WRAP
    big, rest = BENDS / WRAP, np.maximum(run - BENDS, 0)
    ahead = HOOK + big * np.sin(turn) + rest * math.cos(WRAP) + rise * np.sin(turn)
    up = SOLE - big * (1 - np.cos(turn)) - rest * math.sin(WRAP) + rise * np.cos(turn)
    out = np.column_stack([p[:, 0], up, z - ahead])
    return np.where((run > 0)[:, None], out, p)


def grip(piece, own=None):
    p = piece.points * S
    shut = np.zeros_like(p)
    for paw, (side, (x, y, z, rear)) in enumerate((s, foot) for foot in FEET for s, n in SIDES):
        if own is not None and own != paw:
            continue
        mine = (p[:, 0] * side > 0.7) & (p[:, 1] < SOLE + 1.05) & (z - p[:, 2] < 2.6) & (z - p[:, 2] > HOOK)
        shut[mine] = hooked(p[mine], z) - p[mine]
        piece.zones[mine[piece.faces].any(1)] = OWN + 2 * paw + (piece.zones[0] == ZONE['horn'])
    piece.shut = shut / S


def snarled(piece):
    p = piece.points * S - HEAD
    z = p[:, 2]
    line = mouth(z)
    along = np.clip((z + 2.95) / 0.35, 0, 1) * np.clip((-0.95 - z) / 0.7, 0, 1)
    band = np.clip(1 - np.abs(p[:, 1] - line - 0.02) / 0.3, 0, 1) * along * (p[:, 1] > line - 0.12)
    band = band * band * (3 - 2 * band)
    move = np.column_stack([np.sign(p[:, 0]) * 0.03 * np.minimum(1, np.abs(p[:, 0]) / 0.1), np.full(len(p), 0.12), np.full(len(p), 0.03)]) * band[:, None]
    lifted = band > 0.02
    piece.shut[lifted] = move[lifted] / S
    piece.zones[lifted[piece.faces].any(1)] = OWN + 8


def sagged(b):
    worth = np.zeros(len(b.index))
    for name, share in (('chest', 1), ('body', 1), ('hips', 1), ('neck1', 0.8), ('neck2', 0.3)):
        worth[b.index[name]] = share
    for piece in b.pieces:
        p = piece.points * S
        own = piece.weights * worth[piece.joints[:, 0]] + (1 - piece.weights) * worth[piece.joints[:, 1]]
        deep = np.maximum(REST - p[:, 1], 0)
        lift = (deep - SOFT * (1 - np.exp(-deep / SOFT))) * own
        wide = p[:, 0] * 0.15 * np.clip((0.7 - p[:, 1]) / 1.4, 0, 1) * np.clip((3.2 - p[:, 2]) / 1.5, 0, 1) * own
        moved = np.maximum(np.abs(lift), np.abs(wide)) > 0.012
        soft = np.isin(piece.zones, (ZONE['fur'], ZONE['bell'])) & moved[piece.faces].any(1)
        if not soft.any():
            continue
        piece.shut[moved] = np.column_stack([wide, lift, np.zeros(len(p))])[moved] / S
        piece.zones[soft] = np.where(piece.zones[soft] == ZONE['bell'], OWN + 10, OWN + 9)


def hits(f, inner, ways, far=3.4, count=140):
    inner, ways = np.asarray(inner, float), unit(np.asarray(ways, float))
    t = np.linspace(far, 0, count)
    v = f((inner[:, None] + ways[:, None] * t[None, :, None]).reshape(-1, 3)).reshape(len(inner), count)
    i = np.maximum(np.argmax(v < 0, axis=1), 1)
    row = np.arange(len(inner))
    a, c = v[row, i - 1], v[row, i]
    run = t[i - 1] + (t[i] - t[i - 1]) * np.clip(a / np.where(a - c == 0, 1, a - c), 0, 1)
    return inner + ways * np.where((v < 0).any(1), run, 0)[:, None]


def hit(f, inner, way, far=3.4):
    return hits(f, [inner], [way], far)[0]


def sharpness(f, p, e):
    out = np.zeros(len(p))
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        out += unit(slope(f, p + d, 0.02))[:, i] - unit(slope(f, p - d, 0.02))[:, i]
    return out / (2 * e)


def limbs():
    j = SPOT
    out = {
        'hips': [((0, 0.2, 1.4), (0, 0.2, 3.2), 1.25)], 'body': [((0, 0.2, -0.4), (0, 0.22, 1.0), 1.5)], 'chest': [((0, 0.5, -2.7), (0, -0.2, -1.0), 2.1)],
        'neck1': [(j['neck1'], j['neck2'], 1.75)], 'neck2': [(j['neck2'], j['neck3'], 1.45)], 'neck3': [(j['neck3'], j['neck4'], 1.18)], 'neck4': [(j['neck4'], j['head'], 0.9)],
        'head': [(on((0, -0.1, -0.35)), on((0, -0.35, -2.5)), 0.72)]
    }
    for i in range(1, 6):
        out[f'tail{i}'] = [(j[f'tail{i}'], j[f'tail{i + 1}'] if i < 5 else j['blade'], 1.0 - 0.15 * i)]
    for s, n in SIDES:
        side = lambda *p: (p[0] * s, p[1], p[2])
        out[f'wing1{n}'] = [(side(*UPPER[1]), side(*UPPER[3]), 0.86)]
        out[f'fore1{n}'] = [(side(1.45, -0.85, -1.95), j[f'fore2{n}'], 0.9)]
        out[f'fore2{n}'] = [(j[f'fore2{n}'], j[f'fore3{n}'], 0.54)]
        out[f'fore3{n}'] = [(side(1.95, -3.5, -2.6), side(1.95, -3.75, -3.7), 0.54)]
        out[f'hind1{n}'] = [(side(1.25, -0.3, 2.2), j[f'hind2{n}'], 1.12)]
        out[f'hind2{n}'] = [(j[f'hind2{n}'], j[f'hind3{n}'], 0.54)]
        out[f'hind3{n}'] = [(j[f'hind3{n}'], side(1.9, -3.5, 2.6), 0.38), (side(1.9, -3.6, 2.5), side(1.9, -3.75, 1.4), 0.54)]
    near = {name: [] for name in out}
    chain = ('hips', 'body', 'chest', 'neck1', 'neck2', 'neck3', 'neck4', 'head')
    for a, c in (*zip(chain, chain[1:]), ('hips', 'tail1'), ('tail1', 'tail2'), ('tail2', 'tail3'), ('tail3', 'tail4'), ('tail4', 'tail5')):
        near[a].append(c)
    for n in 'RL':
        for a, c in (('chest', 'wing1'), ('chest', 'fore1'), ('fore1', 'fore2'), ('fore2', 'fore3'), ('hips', 'hind1'), ('hind1', 'hind2'), ('hind2', 'hind3')):
            near[a if a in out else a + n].append(c + n)
    return out, near


def chained(points, first, second, weight):
    joints = [SPOT[name] for name in ('neck1', 'neck2', 'neck3', 'neck4', 'head')]
    names = ('neck1', 'neck2', 'neck3', 'neck4', 'head')
    first, second, weight = list(first), list(second), np.array(weight, float)
    ways = [unit(joints[min(k + 1, 4)] - joints[k - 1]) for k in range(1, 5)]
    ways[-1] = unit(joints[4] - joints[3])
    past = np.array([np.clip(((points - joints[k]) @ ways[k - 1]) / 0.72, -1, 1) for k in range(1, 5)]) * 0.5 + 0.5
    past = past * past * (3 - 2 * past)
    for i in np.nonzero((points[:, 2] < -3.75) & (past[0] > 0))[0]:
        k = int(np.nonzero(past[:, i] > 0)[0][-1])
        first[i], second[i], weight[i] = names[k + 1], names[k], past[k, i]
    return first, second, weight


def face_out(piece, middle):
    tri = piece.points[piece.faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (flat * (tri.mean(1) - middle)).sum() < 0:
        piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals


def tied(piece, pair):
    piece.joints = np.repeat(pair[0][None], len(piece.points), 0)
    piece.weights = np.full(len(piece.points), pair[1])
    return piece


def on_ball(aside, lift, r):
    return EYE + ((np.cos(aside)[..., None] * LOOK + np.sin(aside)[..., None] * LAT) * np.cos(lift)[..., None] + np.sin(lift)[..., None] * UP) * r


def sheet(b, points, s, zone, tie, middle):
    m, n = points.shape[:2]
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij')
    a, c, d, e = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j
    faces = np.concatenate([np.stack([a, c, d], -1), np.stack([a, d, e], -1)], 2).reshape(-1, 3)
    piece = b.add(points.reshape(-1, 3) * (s, 1, 1) / S, faces, zone, tie)
    face_out(piece, middle / S)
    piece.keep = np.ones(len(piece.points))
    return piece


def eyes(b, s, n):
    far = b.level
    middle = on(EYE) * (s, 1, 1)
    grown = 1.0 if not far else 1.35
    a = np.linspace(-LONG, LONG, 15 if not far else 5)
    ahead = np.clip(a / LONG, -1, 1)
    round_ = np.sqrt(np.maximum(0, 1 - ahead ** 2))
    t = np.linspace(0, 1, 4 if not far else 2)
    high, low = HIGH * round_ ** 0.8 * grown, -LOW * round_ ** 1.4 * grown
    lift = low[None, :] + (high - low)[None, :] * t[:, None]
    sheet(b, HEAD + on_ball(np.broadcast_to(a, lift.shape), lift, BALL), s, 'gear', 'head', middle)
    wide = np.linspace(-LONG - 0.16, LONG + 0.16, 11 if not far else 4)
    for name, first, last in (('lidu', HIGH * grown + 0.02, HIGH + 0.42), ('lidd', -LOW * grown - 0.02, -LOW - 0.42)):
        rise = np.array([first, first + (last - first) * 0.45, last] if not far else [first, last])
        rise = np.broadcast_to(rise[:, None], (len(rise), len(wide)))
        sheet(b, HEAD + on_ball(np.broadcast_to(wide, rise.shape), rise, BALL * 1.05), s, 'dark', name + n, middle)


def blade(b, root, way, up, long, wide, thick, hook, pair):
    way = unit(way - up * (way @ up))
    side = np.cross(way, up)
    run = [(0.0, -0.5, 0.52), (0.3, -0.37, 0.44), (0.64, -0.1, 0.34), (1.0, 0.24, 0.27)] if not b.level else [(0.0, -0.5, 0.5), (1.0, 0.2, 0.26)]
    rings = []
    for t, back, front in run:
        mid = root + up * long * t + way * long * hook * t * t
        flat = thick * (1 - 0.86 * t)
        ridge = (back * 0.62 + front * 0.38)
        rings.append([mid + way * wide * back, mid + side * flat + way * wide * ridge, mid + way * wide * front, mid - side * flat + way * wide * ridge])
    return tied(worn(b.loft(np.array(rings) / S, 'horn', 'chest', caps=(False, True)), len(rings)), pair)


def spike(b, path, radii, tie, zone='horn', n=6, far=3, flat=1.0, count=5):
    count = count if not b.level else 3
    line = flow(path, count)
    r = np.interp(np.linspace(0, 1, count), np.linspace(0, 1, len(radii)), radii)
    return worn(b.cord(line / S, r / S, zone, tie, n=n, far=far, flat=flat), count)


def worn(piece, count, start=0.45):
    long = np.linspace(0, 1, count).repeat(len(piece.points) // count)
    piece.ridge = np.append(long, np.ones(len(piece.points) - len(long)))
    piece.ridge = np.clip((piece.ridge - start) / (1 - start), 0, 1) ** 1.5
    return piece


def horn(b, path, root, tip, ridges, n=9, broken=None):
    line = flow(path, 121)
    if b.level:
        marks, swell = [0, 0.35, 0.7, 1], np.ones(4)
    else:
        marks, swell = [0.0], [1.0]
        for k in range(ridges):
            spot = 0.05 + 0.6 * k / ridges
            marks += [spot, spot + 0.6 / ridges * 0.74]
            swell += [0.94, 1.08]
        marks += [0.7, 0.78, 0.86, 0.94, 1.0]
        swell += [0.97, 1, 1, 1, 1]
    marks, swell = np.array(marks), np.array(swell)
    if broken:
        stay = marks < broken - 0.02
        marks, swell = np.append(marks[stay], broken), np.append(swell[stay], 0.9)
    r = tip + (root - tip) * (1 - marks) ** 0.8
    piece = b.cord(line[np.round(marks * 120).astype(int)] / S, r * swell / S, 'horn', 'head', n=n, far=5, caps=(False, bool(broken)))
    worn(piece, len(marks), 0.5)
    if broken:
        count = n if not b.level else 5
        way = unit(line[int(broken * 120)] - line[int(broken * 120) - 4])
        jag = np.array([0.34, -0.1, 0.12, -0.22, 0.05, 0.26, -0.16, 0.02, 0.2])[:count]
        piece.points[(len(marks) - 1) * count:len(marks) * count] += way * jag[:, None] / S
        piece.points[-1] -= way * 0.16 / S
    return piece


def spine():
    line = flow([(0, y, z) for y, z in SPINE], 160)
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])

    def seat(step):
        mid = np.array([np.interp(step, long, line[:, k]) for k in range(3)])
        way = unit(np.array([np.interp(step + 0.3, long, line[:, k]) - np.interp(step - 0.3, long, line[:, k]) for k in range(3)]) + (0, 0, 1e-9))
        return mid, way, unit(np.array((0, way[2], -way[1])))
    return seat, long[-1]


def crest(b, held):
    seat, long = spine()
    step, k = 0.35, 0
    while step < long - 0.5:
        tall = float(np.interp(step, [0, 1.5, 4.0, 6.2, 7.6, 9.5, 12.0, 15.0, 18.0, long], [0.36, 0.66, 0.86, 1.3, 1.24, 0.86, 0.72, 0.52, 0.34, 0.2]))
        if not (b.level and k % 2):
            mid, way, up = seat(step)
            root = hit(flesh, mid, up) if mid[2] < 8.0 else mid + up * float(np.interp(mid[2], [t[0] for t in TAIL], [t[1] for t in TAIL])) * 0.8
            blade(b, root - up * 0.2, way, up, tall + 0.2, tall * 0.86 * (1.7 if b.level else 1), 0.1 + tall * 0.09, 0.72, held(root))
        step += 0.26 + tall * 0.62
        k += 1


def plates(b, held):
    seat, long = spine()
    step, k = 0.5, 0
    while step < 14.6:
        size = float(np.interp(step, [0, 3.0, 5.5, 8.0, 11.5, 14.6], [0.62, 0.92, 1.28, 1.24, 1.08, 0.72]))
        spread = float(np.interp(step, [0, 5.0, 6.5, 14.6], [0.36, 0.33, 0.27, 0.36]))
        turns = ((0.5, 1.16) if k % 2 else (0.83, 1.5)) if step < 5.0 else ((0.44, 1.0) if k % 2 else (0.72, 1.26))
        for turn in turns:
            for s, _ in SIDES:
                skin, outs = [], []
                for along, over in ((-0.52, -0.86), (-0.56, 0.0), (-0.52, 0.86), (0.12, -1.0), (0.08, 0.0), (0.12, 1.0), (0.66, 0.0)):
                    mid, way, up = seat(step + along * size)
                    angle = turn + over * spread
                    outs.append(unit(up * math.cos(angle) + np.array((s, 0, 0)) * math.sin(angle)))
                    skin.append(mid)
                outs = np.array(outs)
                middle = np.array(skin)
                skin = hits(flesh, middle, outs)
                deep = np.linalg.norm(skin - middle, axis=1)
                if deep.max() > 2.5 or np.ptp(deep) > 0.62:
                    continue
                grown = size / 0.9
                top = skin + outs * (np.array([-0.05, -0.02, -0.05, 0.05, 0.1, 0.05, 0.13]) * grown)[:, None]
                pair = held(skin[4])
                piece = b.add(top / S, [(0, 3, 1), (1, 3, 4), (1, 4, 5), (1, 5, 2), (3, 6, 4), (4, 6, 5)], 'fur', 'chest')
                face_out(piece, middle[4] / S)
                tied(piece, pair)
                piece.ridge = np.array([0, 0.1, 0, 0.62, 0.5, 0.62, 1.0])
                rim = np.concatenate([top[[3, 6, 5]], (skin - outs * 0.06)[[3, 6, 5]]])
                wall = b.add(rim / S, [(0, 1, 3), (1, 4, 3), (1, 2, 4), (2, 5, 4)], 'fur', 'chest')
                face_out(wall, middle[4] / S)
                tied(wall, pair)
                wall.ridge = np.array([0.4, 0.6, 0.4, 0, 0, 0])
        step += size * 0.68
        k += 1


def belly(p):
    return torso(np.column_stack([np.abs(p[:, 0]), p[:, 1:]]))


def bands(b, held):
    seat, _ = spine()
    many = 9 if not b.level else 4
    size = 0.62 if not b.level else 1.6
    for step in np.arange(0.55, 13.6, size):
        turn = np.linspace(-1, 1, many) * float(np.interp(step, [0.5, 3.0, 6.0, 9.5, 13.6], [0.92, 0.8, 0.6, 0.66, 0.6]))
        points = []
        for more, lift in ((0.0, -0.05), (size * 0.55, 0.05), (size * 1.06, 0.1), (size * 1.12, -0.07)) if not b.level else ((0.0, -0.05), (size * 1.02, 0.1), (size * 1.1, -0.06)):
            mid, way, up = seat(step + more)
            ways = -up * np.cos(turn)[:, None] + np.array((1.0, 0, 0)) * np.sin(turn)[:, None]
            points.append(hits(belly, np.repeat(mid[None], many, 0), ways) + ways * (lift * (1 - 0.8 * np.abs(np.linspace(-1, 1, many)) ** 3))[:, None])
        points = np.array(points)
        i, j = np.meshgrid(np.arange(len(points) - 1), np.arange(many - 1), indexing='ij')
        a, c, d, e = i * many + j, i * many + j + 1, (i + 1) * many + j + 1, (i + 1) * many + j
        piece = b.add(points.reshape(-1, 3) / S, np.concatenate([np.stack([a, c, d], -1), np.stack([a, d, e], -1)], 2).reshape(-1, 3), 'bell', 'chest')
        face_out(piece, seat(step + size / 2)[0] / S)
        pairs = [held(p) for p in points.reshape(-1, 3)]
        piece.joints, piece.weights = np.array([q[0] for q in pairs]), np.array([q[1] for q in pairs])
        piece.ridge = np.concatenate([np.zeros(many), np.full(many, 0.25), np.full(many, 0.9), np.zeros(many)] if not b.level else [np.zeros(many), np.full(many, 0.8), np.zeros(many)])


def breu(b):
    far = b.level
    bones, near = limbs()
    fine, wide = (0.056, 0.2) if not far else (0.13, 0.36)
    eye = on(EYE + LOOK * BALL)
    care = lambda p: 1.0 + 1.6 * np.exp(-((np.linalg.norm(p - eye, axis=1) / 0.42) ** 2)) + 1.0 * (p[:, 2] < HEAD[2] - 2.1) - 0.55 * (p[:, 2] > HEAD[2] + 0.1)
    limb = lambda p: np.where((p[:, 1] < -2.4) & (np.abs(p[:, 0]) > 1.0), 1.7, 1.0)
    x, y, z = HEAD
    head = (mirrored(steps((0, fine), (1.0, fine))), steps((y - 1.15, fine), (y + 0.5, fine), (y + 1.1, fine * 1.6)), steps((z - 3.0, fine), (z - 1.3, fine), (z + 0.55, fine * 1.7)))
    body = (mirrored(steps((0, wide), (2.4, wide), (5.0, wide * 1.6))), steps((-4.1, wide * 0.8), (-2.6, wide), (3.5, wide)), steps((z - 0.02, wide), (3.9, wide), (8.7, wide * 1.4)))
    skins = []
    for grid, goal, heed, rounds, e, low, span in ((head, 4650 if not far else 560, care, 1, 0.05, 4, 9), (body, 4920 if not far else 1300, limb, 3, 0.12, 1.6, 4)):
        points, faces, normals = sculpted(flesh, grid, goal, heed)
        first, second, weight = chained(points, *melted(points, faces, bones, near, rounds))
        zones = np.full(len(faces), ZONE['fur'])
        piece = set_in(b, points, faces, normals, zones, first, second, weight, S)
        piece.ridge = np.clip((sharpness(flesh, points, e) - low) / span, 0, 1)
        skins.append(piece)
    joints, weights, cloud = (np.concatenate([getattr(p, key) for p in skins]) for key in ('joints', 'weights', 'points'))
    grip(skins[1])
    snarled(skins[0])

    def held(spot):
        spot = np.asarray(spot, float)
        if spot[2] > 8.2:
            tie = 'tail3' if spot[2] < 8.8 else 'tail4' if spot[2] < 10.3 else 'tail5' if spot[2] < 11.6 else 'blade'
            return np.array([b.index[tie]] * 2), 1.0
        i = int(np.argmin(((cloud - spot / S) ** 2).sum(1)))
        return joints[i], weights[i]

    points, faces, normals = sculpted(chin, (mirrored(steps((0, 0.068), (0.78, 0.068))), steps((-1.6, 0.068), (-0.4, 0.068)), steps((-2.88, 0.07), (0.1, 0.1))), 1000 if not far else 140)
    middle = points[faces].mean(1)
    zones = np.where((normals[faces].mean(1)[:, 1] > 0.75) & (middle[:, 1] > -0.82), ZONE['ink'], ZONE['fur'])
    ridge = np.clip((sharpness(chin, points, 0.05) - 5) / 10, 0, 1)
    jaw = set_in(b, points + HEAD, faces, normals, zones, ['jaw'] * len(points), ['jaw'] * len(points), np.ones(len(points)), S)
    jaw.ridge = ridge
    tongue = [(-0.7, -0.84, 0.14, 0.06), (-1.1, -0.72, 0.2, 0.065), (-1.5, -0.62, 0.17, 0.06), (-1.85, -0.6, 0.12, 0.05), (-2.12, -0.64, 0.05, 0.03)]
    b.loaf([((v[0] + z) / S, (v[1] + y) / S, v[2] / S, v[3] / S) for v in tongue], 'blush', 'jaw', 8)
    own = np.array([row[0] for row in TAIL])
    b.cord(np.column_stack([np.zeros(len(own)), np.zeros(len(own)), own]) / S, np.array([row[1] for row in TAIL]) / S, 'fur', ('tail3', 'tail4', 'tail5', 'blade'), np.interp(own, [7.4, 8.2, 8.8, 9.6, 10.3, 11.0, 11.6, 12.0], [0, 0, 0.5, 1, 1.5, 2, 2.5, 3]), n=9, far=5)
    crest(b, held)
    if not far:
        plates(b, held)
    bands(b, held)
    sagged(b)
    mark = len(b.pieces)
    for s, n in SIDES:
        eyes(b, s, n)
        horn(b, [at(s, *on(p)) for p in HORN], 0.255, 0.01, 9, broken=None if s > 0 else 0.76)
        horn(b, [at(s, *on(p)) for p in SPUR], 0.15, 0.008, 3, 7)
        for spot, way, size, r in (((0.66, -0.16, -0.46), (0.52, 0.14, 0.84), 0.86, 0.125), ((0.64, -0.44, -0.46), (0.5, -0.1, 0.86), 0.76, 0.115), ((0.54, -0.72, -0.48), (0.4, -0.34, 0.85), 0.62, 0.1)):
            spot, way = np.array(spot), unit(way)
            path = [spot - way * 0.12, spot + way * size * 0.5 + (0.03, 0.0, 0.0), spot + way * size + (-0.06, 0.08, 0.08)]
            spike(b, [at(s, *on(p)) for p in path], [r, r * 0.74, 0.006], f'cheek{n}', flat=0.62)
        for spot, way, size, r in (((0.5, -1.3, -0.5), (0.24, -0.34, 0.9), 0.66, 0.125), ((0.4, -1.12, -1.16), (0.18, -0.55, 0.8), 0.44, 0.095)):
            spot, way = np.array(spot), unit(way)
            spike(b, [at(s, *on(p)) for p in (spot - way * 0.1, spot + way * size * 0.5, spot + way * size + (0, 0.06, 0.03))], [r, r * 0.74, 0.006], 'jaw', count=4)
        ridge_of(b, s, f'brow{n}', BROW, (0.05, 0.19, 0.27, 0.16, 0.012), (0.05, 0.1, 0.14, 0.1, 0.012), 15, 4)
        ridge_of(b, s, f'cheek{n}', CHEEK, (0.03, 0.12, 0.16, 0.13, 0.012), (0.03, 0.065, 0.085, 0.07, 0.012), 11, 9)
        fangs(b, s)
        if not far:
            cutters(b, s)
            gums(b, s)
    spike(b, [on(p) for p in ((0, -1.0, -2.42), (0, -1.2, -2.26), (0, -1.4, -1.98))], [0.12, 0.085, 0.006], 'jaw', count=4)
    near_head = b.pieces[mark:] + [skins[0], jaw]
    for s, n in SIDES:
        for x, y, z, rear in FEET:
            for out in (-1, 0, 1):
                if far and out:
                    continue
                root = np.array((x + out * 0.76, SOLE + 0.19, z - 1.24 + abs(out) * 0.3))
                way = np.array((out * 0.32, 0, -1.0))
                path = [root - way * 0.14, root + way * 0.26 + (0, 0.19, 0), root + way * 0.66 + (0, 0.16, 0), root + way * 0.98 + (0, -0.19, 0)]
                grip(spike(b, [at(s, *p) for p in path], [0.225, 0.205, 0.13, 0.01], f'hind3{n}' if rear else f'fore3{n}', n=7), 2 * int(rear) + (s < 0))
        spike(b, [at(s, *p) for p in ((2.0, -1.68, -1.35), (2.12, -1.5, -0.8), (2.14, -1.18, -0.24))], [0.32, 0.22, 0.012], f'fore2{n}')
        spike(b, [at(s, *p) for p in ((1.9, -2.35, 3.35), (1.92, -2.18, 3.86), (1.92, -1.84, 4.28))], [0.22, 0.155, 0.012], f'hind3{n}', count=4)
        wings(b, s, n)
    halberd(b)
    b.tips = {'eye': [round(float(v), 4) for v in (*(on(EYE) / S), *LOOK, BALL / S, SLANT)], **poses()}
    own = [p for p in b.pieces if not hasattr(p, 'keep')]
    size = float(np.ptp(np.concatenate([p.points for p in b.pieces])[:, 2]))
    nest(b.pieces, 0.075 * size, detail=230 if not far else 120, count=32 if not far else 20)
    coarse = [p.shade for p in near_head]
    nest(near_head, 0.55 / S, detail=130 if not far else 60, count=32 if not far else 20)
    for piece, shade in zip(near_head, coarse):
        piece.shade = np.minimum(piece.shade, 0.35 + 0.65 * shade)
    for piece in own:
        piece.keep = piece.shade * 0.5 + 0.5 * getattr(piece, 'ridge', np.zeros(len(piece.points)))
    b.detail, b.reach = 40, 0.01


def ridge_of(b, s, tie, line, wides, talls, count, seed):
    count = count if not b.level else 4
    path = flow(line, count)
    t = np.linspace(0, 1, count)
    rock = 1 + np.random.default_rng(seed).uniform(-0.19, 0.19, count) * (t > 0.08) * (t < 0.8) if not b.level else np.ones(count)
    wide, tall = np.interp(t, [0, 0.22, 0.55, 0.8, 1], wides) * rock, np.interp(t, [0, 0.22, 0.55, 0.8, 1], talls) * rock[::-1]
    way = unit(np.gradient(path, axis=0))
    rings = []
    for p, d, w, h in zip(path, way, wide, tall):
        out = unit(np.array((1.0, 0.0, -0.55)) - d * (np.array((1.0, 0.0, -0.55)) @ d))
        up = np.cross(out, d)
        up = up if up[1] > 0 else -up
        rings.append([at(s, *on(p + out * w * a + up * h * c)) / S for a, c in ((-0.8, 0.5), (-0.1, 0.8), (0.5, 0.35), (0.8, -0.22), (0.62, -0.5), (0.1, -0.5), (-0.8, -0.8))])
    return b.loft(np.array(rings), 'horn', tie, caps=(False, True))


def fangs(b, s):
    upper = [(-2.68, 0.15, 0.045), (-2.5, 0.24, 0.055), (-2.33, 0.13, 0.042), (-2.12, 0.46, 0.082), (-1.92, 0.19, 0.05), (-1.76, 0.13, 0.042), (-1.6, 0.21, 0.05), (-1.43, 0.32, 0.064), (-1.26, 0.17, 0.047), (-1.11, 0.21, 0.048), (-0.97, 0.12, 0.04)]
    lower = [(-2.4, 0.27, 0.06), (-2.24, 0.14, 0.044), (-2.02, 0.15, 0.046), (-1.84, 0.23, 0.054), (-1.68, 0.14, 0.044), (-1.51, 0.12, 0.042), (-1.34, 0.17, 0.046), (-1.18, 0.12, 0.042), (-1.03, 0.14, 0.04)]
    if b.level:
        upper, lower = [upper[3], upper[7]], []
    for own, table, tie, sign in ((skull, upper, 'head', -1), (chin, lower, 'jaw', 1)):
        for z, long, r in table:
            bold = long > 0.3
            y = float(mouth(np.array([z]))[0])
            x = hit(own, (0, y - sign * 0.07, z), (1, 0, 0), 1.0)[0]
            x = x - r * 0.75 if sign < 0 or long > 0.25 else x - r * 1.9
            root = np.array((x - 0.02, y - sign * 0.08, z))
            tip = np.array((x + 0.03, y + sign * long, z + 0.18 * long))
            mid = (root + tip) / 2 + np.array((0.03, 0, -0.12 * long))
            count = 5 if bold and not b.level else 3
            b.cord([at(s, *on(p)) / S for p in flow([root, mid, tip], count)], np.interp(np.linspace(0, 1, count), [0, 0.5, 1], [r, r * 0.76, r * 0.05]) / S, 'white', tie, n=6 if bold else 4)


def gums(b, s):
    for own, tie, sign, run in ((skull, 'head', -1, np.linspace(-2.72, -0.8, 13)), (chin, 'jaw', 1, np.linspace(-2.56, -0.9, 9))):
        line = []
        for z in run:
            y = float(mouth(np.array([z]))[0])
            line.append(at(s, *on((hit(own, (0, y - sign * 0.06, z), (1, 0, 0), 1.0)[0] - 0.035, y + sign * 0.012, z))))
        b.cord(np.array(line) / S, 0.038 / S, 'blush', tie, n=4)


def cutters(b, s):
    for x, long, r, low in ((0.075, 0.13, 0.042, 0), (0.205, 0.2, 0.05, 0), (0.12, 0.13, 0.04, 1)):
        own, tie, sign = (chin, 'jaw', 1) if low else (skull, 'head', -1)
        y = float(mouth(np.array([-2.8]))[0])
        z = hit(own, (x, y - sign * 0.06, -2.2), (0, 0, -1), 1.0)[2] + r * (0.7 if not low else 2.2)
        root, tip = np.array((x, y - sign * 0.08, z)), np.array((x + 0.02, y + sign * long, z - 0.02))
        b.cord([at(s, *on(p)) / S for p in flow([root, (root + tip) / 2 + (0, 0, -0.03), tip], 3)], np.array([r, r * 0.76, r * 0.05]) / S, 'white', tie, n=4)


def halberd(b):
    count = 13 if not b.level else 5
    line = flow([(0, 0.0, 11.4), (0, 0.06, 11.9), (0, 0.24, 12.45), (0, 0.6, 12.98), (0, 1.12, 13.42)], count)
    t = np.linspace(0, 1, count)
    way = unit(np.gradient(line, axis=0))
    up = np.column_stack([np.zeros(count), way[:, 2], -way[:, 1]])
    back = np.interp(t, [0, 0.25, 0.55, 0.85, 1], [0.12, 0.1, 0.12, 0.08, 0.0])
    edge = np.interp(t, [0, 0.16, 0.4, 0.7, 1], [0.12, 0.3, 0.44, 0.33, 0.0])
    thick = np.interp(t, [0, 0.3, 1], [0.12, 0.085, 0.006])
    rings = [[p + u * a, p + (h, 0, 0) + u * (a - c) * 0.2, p - u * c, p - (h, 0, 0) + u * (a - c) * 0.2] for p, u, a, c, h in zip(line, up, back, edge, thick)]
    b.loft(np.array(rings) / S, 'horn', 'blade')
    if b.level:
        return
    spike(b, [(0, 0.05, 11.75), (0, 0.42, 11.98), (0, 0.72, 12.02)], [0.13, 0.08, 0.006], 'blade', flat=1.4, count=4)
    for z, r, tie in ((8.7, 0.46, 'tail3'), (9.55, 0.44, 'tail4'), (10.35, 0.4, 'tail5'), (11.05, 0.35, 'tail5')):
        wide = float(np.interp(z, [row[0] for row in TAIL], [row[1] for row in TAIL]))
        for s, n in SIDES:
            spot = at(s, wide * 0.7, 0.03, z)
            spike(b, [spot, spot + at(s, 0.75, 0.14, 0.75) * r * 0.6, spot + at(s, 0.92, 0.2, 1.25) * r], [0.1, 0.07, 0.006], tie, n=4, count=3)
