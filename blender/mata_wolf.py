import math
import numpy as np
from dragons_sculpt import around, carve, melt, melted, mirrored, rows, sculpted, slope, steps
from dragons_shape import SIDES, flow
from life_shape import unit
from mata_shape import Beastie, Seat, blend, cable, folded, hexed, lump, smooth

HEAD = Seat((0, 2.86, -2.3), 0, -0.1, 0, 1.0)
EYE = (0.188, 0.118, -0.6)
LOOK = unit((0.58, 0.02, -0.82))
BALL = 0.08
TRUNK = [
    (-1.75, 2.28, 0.22, 0.24, 0.34), (-1.42, 2.28, 0.44, 0.54, 0.62), (-0.98, 2.26, 0.53, 0.72, 0.74), (-0.5, 2.28, 0.48, 0.66, 0.66), (0.0, 2.38, 0.38, 0.42, 0.46),
    (0.45, 2.5, 0.27, 0.3, 0.27), (0.85, 2.54, 0.26, 0.3, 0.25), (1.3, 2.48, 0.34, 0.38, 0.35), (1.68, 2.34, 0.25, 0.32, 0.33), (1.88, 2.26, 0.12, 0.16, 0.16)]
NECK = ([(0, 2.3, -1.05), (0, 2.5, -1.5), (0, 2.68, -1.92), (0, 2.82, -2.26)], [0.6, 0.5, 0.41, 0.33])
FORE = ([(0.35, 2.3, -1.2), (0.42, 1.7, -0.86), (0.42, 1.1, -0.92), (0.42, 0.52, -0.98), (0.42, 0.24, -1.04)], [0.4, 0.25, 0.145, 0.102, 0.145])
HIND = ([(0.29, 2.4, 1.32), (0.42, 1.84, 0.96), (0.435, 1.46, 1.08), (0.43, 1.02, 1.62), (0.43, 0.5, 1.56), (0.43, 0.24, 1.46)], [0.43, 0.35, 0.21, 0.118, 0.1, 0.135])
PAWS = {'hand': (0.42, -1.2, 0.235, 0.34), 'foot': (0.43, 1.34, 0.21, 0.32)}
TOES = ((-0.165, 0.07), (-0.057, 0.0), (0.057, 0.0), (0.165, 0.07))
TAIL = ([(0, 2.44, 1.68), (0, 2.26, 2.14), (0, 1.86, 2.64), (0, 1.46, 3.18), (0, 1.26, 3.8), (0, 1.38, 4.4)], [0.18, 0.28, 0.37, 0.36, 0.25, 0.03])
SKULL = [
    (0.26, 0.0, 0.24, 0.26, 0.26), (0.0, 0.07, 0.375, 0.36, 0.33), (-0.22, 0.1, 0.4, 0.37, 0.33), (-0.41, 0.09, 0.355, 0.325, 0.31), (-0.55, 0.02, 0.27, 0.21, 0.25), (-0.66, -0.03, 0.17, 0.11, 0.17)]
MUZZLE = [(-0.4, -0.04, 0.19, 0.16, 0.2), (-0.58, -0.035, 0.182, 0.17, 0.2), (-0.78, -0.05, 0.152, 0.142, 0.172), (-0.98, -0.066, 0.13, 0.124, 0.146), (-1.09, -0.076, 0.112, 0.11, 0.122), (-1.16, -0.082, 0.072, 0.075, 0.08)]
JAW = [(-0.08, -0.19, 0.26, 0.12, 0.13), (-0.4, -0.235, 0.235, 0.11, 0.125), (-0.68, -0.22, 0.165, 0.1, 0.115), (-0.9, -0.2, 0.135, 0.09, 0.1), (-1.02, -0.187, 0.105, 0.075, 0.088), (-1.09, -0.178, 0.055, 0.045, 0.055)]
EARS = {
    'R': ((-0.2, 0.0), (-0.215, 0.17), (-0.155, 0.36), (-0.06, 0.5), (0.02, 0.585), (0.09, 0.43), (0.165, 0.25), (0.2, 0.09), (0.18, -0.03)),
    'L': ((-0.2, 0.0), (-0.215, 0.17), (-0.17, 0.33), (-0.11, 0.47), (-0.045, 0.31), (0.02, 0.43), (0.085, 0.27), (0.165, 0.25), (0.2, 0.09), (0.18, -0.03))
}
EAR = (0.235, 0.27, -0.06)
MANE = {
    'mane1': ((0, 3.2, -2.12), 'neck2'), 'mane2': ((0, 3.02, -1.86), 'neck1'), 'mane3': ((0, 2.96, -1.5), 'neck1'),
    'mane4': ((0, 2.94, -1.12), 'chest'), 'mane5': ((0, 2.9, -0.66), 'chest'), 'mane6': ((0, 2.74, -0.1), 'spine')
}


def joints():
    out, frames, index = [], {}, {}

    def bone(name, parent, spot, frame=None):
        index[name] = len(out)
        out.append([name, index[parent] if parent else -1, *(round(float(v), 4) for v in spot)])
        if frame is not None:
            frames[name] = [round(float(v), 5) for v in np.asarray(frame).ravel()]

    bone('hips', None, (0, 2.5, 1.28))
    bone('spine', 'hips', (0, 2.46, 0.4))
    bone('chest', 'spine', (0, 2.48, -0.55))
    bone('tail1', 'hips', TAIL[0][0])
    bone('tail2', 'tail1', TAIL[0][1])
    bone('tail3', 'tail2', TAIL[0][2])
    bone('tail4', 'tail3', TAIL[0][3])
    bone('tail5', 'tail4', TAIL[0][4])
    for s, n in SIDES:
        bone('blade' + n, 'chest', (0.24 * s, 2.55, -0.95))
        bone('arm' + n, 'blade' + n, (0.36 * s, 2.26, -1.22))
        bone('fore' + n, 'arm' + n, (0.4 * s, 1.66, -0.84))
        bone('hand' + n, 'fore' + n, (0.4 * s, 0.42, -1.0))
    for s, n in SIDES:
        bone('thigh' + n, 'hips', (0.3 * s, 2.36, 1.34))
        bone('shin' + n, 'thigh' + n, (0.43 * s, 1.62, 0.98))
        bone('foot' + n, 'shin' + n, (0.43 * s, 0.98, 1.68))
    bone('neck1', 'chest', (0, 2.44, -1.36))
    bone('neck2', 'neck1', (0, 2.64, -1.84))
    bone('head', 'neck2', HEAD.spot, HEAD.turn)
    bone('jaw', 'head', HEAD.put((0, -0.1, -0.16)), HEAD.turn)
    bone('tong', 'jaw', HEAD.put((0, -0.21, -0.65)), HEAD.turn)
    bone('fangs', 'head', HEAD.put((0, -0.12, -0.9)), HEAD.turn)
    bone('bite', 'jaw', HEAD.put((0, -0.25, -0.95)), HEAD.turn)
    for s, n in SIDES:
        bone('lip' + n, 'head', HEAD.put((0.17 * s, -0.08, -0.62)), HEAD.turn)
        base, along, _, _ = earframe(s)
        bone('earA' + n, 'head', HEAD.put(base), HEAD.turn)
        bone('earB' + n, 'earA' + n, HEAD.put(base + along * 0.27), HEAD.turn)
        out_, lat, up = eyeframe(s)
        turn = HEAD.turn @ np.stack([lat, up, -out_], 1)
        bone('lid' + n, 'head', HEAD.put(np.array(EYE) * (s, 1, 1)), turn)
        bone('low' + n, 'head', HEAD.put(np.array(EYE) * (s, 1, 1)), turn)
    for name, (spot, parent) in MANE.items():
        bone(name, parent, spot)
    bone('ruff1', 'neck2', (0, 2.46, -2.0))
    bone('ruff2', 'neck1', (0, 2.12, -1.66))
    return out, frames


def earframe(s):
    along = unit(np.array((0.34 * s, 1.0, 0.16)))
    ahead = np.array((0.42 * s, 0.0, -1.0))
    ahead = unit(ahead - along * (ahead @ along))
    across = np.cross(ahead, along)
    across = across if across[0] * s > 0 else -across
    return np.array(EAR) * (s, 1, 1), along, across, ahead


def eyeframe(s):
    out = LOOK * (s, 1, 1)
    lat = unit(np.cross(out, (0, 1, 0)))
    up = np.cross(lat, out)
    a = 0.36 * s
    return out, lat * math.cos(a) + up * math.sin(a), up * math.cos(a) - lat * math.sin(a)


def skull(p):
    q = folded(p)
    head = rows(q, SKULL, 2.2)
    head = melt(head, lump(q, (0.175, 0.262, -0.47), (0.17, 0.062, 0.15), around(0.42, -0.1, 0.36)), 0.08)
    head = melt(head, lump(q, (0.29, -0.07, -0.32), (0.14, 0.18, 0.26), around(0.2)), 0.12)
    head = melt(head, lump(q, (0.27, 0.02, -0.5), (0.1, 0.07, 0.14), around(0.45)), 0.07)
    head = carve(head, lump(q, (0, 0.5, -0.32), (0.05, 0.12, 0.3)), 0.12)
    nose = rows(q, MUZZLE, 3.4)
    nose = melt(nose, lump(q, (0, 0.055, -0.86), (0.062, 0.062, 0.3)), 0.05)
    nose = melt(nose, lump(q, (0.085, -0.11, -0.99), (0.075, 0.085, 0.13)), 0.05)
    nose = carve(nose, lump(q, (0.21, -0.0, -0.78), (0.045, 0.05, 0.2)), 0.07)
    head = melt(head, nose, 0.07)
    return carve(head, lump(q, np.array(EYE) + LOOK * 0.075, (0.125, 0.06, 0.085), around(0.55, 0, 0.4)), 0.05)


def chin(p):
    return rows(folded(p), JAW, 2.3)


def pawed(p, body, paw):
    x, z, wide, long = PAWS[paw]
    foot = lump(p, (x, 0.17, z + 0.03), (wide, 0.18, long))
    for dx, back in TOES:
        foot = melt(foot, lump(p, (x + dx, 0.13, z - long * 0.72 + back), (0.08, 0.135, 0.17)), 0.028)
    return melt(body, foot, 0.1)


def flesh(p):
    p = folded(p)
    body = rows(p, TRUNK, 2.15)
    body = melt(body, cable(p, *NECK, (0.84, 1, 1)), 0.3)
    body = melt(body, lump(p, (0.2, 1.98, -1.46), (0.27, 0.46, 0.34)), 0.2)
    body = melt(body, lump(p, (0.4, 2.2, -1.04), (0.19, 0.56, 0.32), around(0, -0.25)), 0.16)
    body = melt(body, lump(p, (0.2, 2.95, -0.86), (0.11, 0.24, 0.32), around(0, -0.2)), 0.14)
    body = melt(body, lump(p, (0.33, 2.02, 1.18), (0.19, 0.52, 0.42), around(0, 0.2)), 0.18)
    fore = melt(cable(p, *FORE), lump(p, (0.43, 1.7, -0.68), (0.11, 0.14, 0.16)), 0.12)
    body = melt(body, pawed(p, fore, 'hand'), 0.16)
    hind = melt(cable(p, *HIND), lump(p, (0.43, 1.05, 1.76), (0.075, 0.16, 0.11)), 0.09)
    body = melt(body, pawed(p, hind, 'foot'), 0.18)
    body = carve(body, lump(p, (0.56, 2.1, -0.58), (0.08, 0.6, 0.13)), 0.16)
    body = carve(body, lump(p, (0.42, 2.2, 0.72), (0.1, 0.42, 0.16)), 0.22)
    body = np.maximum(body, 0.008 - p[:, 1])
    ahead = p[:, 2] < -1.8
    if ahead.any():
        body[ahead] = melt(body[ahead], skull(HEAD.back(p[ahead])), 0.14)
    return body


def limbs():
    out = {
        'hips': [((0, 2.36, 1.8), (0, 2.4, 1.0), 0.55)], 'spine': [((0, 2.42, 0.7), (0, 2.4, -0.1), 0.5)], 'chest': [((0, 2.4, -0.45), (0, 2.3, -1.3), 0.62)],
        'neck1': [((0, 2.5, -1.46), (0, 2.62, -1.76), 0.5)], 'neck2': [((0, 2.68, -1.92), (0, 2.78, -2.14), 0.42)], 'head': [(HEAD.put((0, 0.05, -0.1)), HEAD.put((0, -0.04, -1.15)), 0.4)]
    }
    close = {'hips': ('spine', 'thighR', 'thighL'), 'spine': ('chest',), 'chest': ('bladeR', 'bladeL', 'armR', 'armL', 'neck1'), 'neck1': ('neck2',), 'neck2': ('head',), 'head': ()}
    for s, n in SIDES:
        at = lambda *q: (q[0] * s, q[1], q[2])
        out['blade' + n] = [(at(0.22, 2.96, -0.86), at(0.32, 2.5, -1.02), 0.24)]
        out['arm' + n] = [(at(0.38, 2.14, -1.12), at(0.4, 1.8, -0.9), 0.28)]
        out['fore' + n] = [(at(0.4, 1.5, -0.86), at(0.4, 0.62, -0.97), 0.2)]
        out['hand' + n] = [(at(0.4, 0.3, -1.04), at(0.4, 0.1, -1.3), 0.17)]
        out['thigh' + n] = [(at(0.33, 2.15, 1.3), at(0.41, 1.72, 1.04), 0.34)]
        out['shin' + n] = [(at(0.42, 1.42, 1.1), at(0.42, 1.12, 1.5), 0.2)]
        out['foot' + n] = [(at(0.42, 0.86, 1.68), at(0.42, 0.12, 1.36), 0.16)]
        close['blade' + n], close['arm' + n], close['fore' + n] = ('arm' + n,), ('fore' + n,), ('hand' + n,)
        close['thigh' + n], close['shin' + n], close['hand' + n], close['foot' + n] = ('shin' + n,), ('foot' + n,), (), ()
    return out, close


NIGHT, FUR, BLUE, ICE = hexed('#060815'), hexed('#0b1029'), hexed('#17204a'), hexed('#a9d8ff')
SILVER, PALE, MOUTH, GUM = hexed('#c6d8f4'), hexed('#8494c4'), hexed('#2a0d28'), hexed('#6a2752')


def coat(points, normals):
    p = folded(points)
    tone = blend(FUR, NIGHT, smooth(-0.1, 0.9, normals[:, 1]) * smooth(1.6, 2.6, p[:, 1]))
    tone = blend(tone, BLUE, smooth(-0.2, -0.95, normals[:, 1]) * 0.6)
    tone = blend(tone, NIGHT, smooth(1.3, 0.5, p[:, 1]) * 0.8)
    q = folded(HEAD.back(p))
    own = smooth(0.3, 0.2, q[:, 2]) * smooth(-0.62, -0.5, q[:, 1])
    side = smooth(0.05, 0.13, q[:, 0])
    tone = blend(tone, BLUE, own * smooth(-0.5, -0.8, q[:, 2]) * side * 0.75)
    tone = blend(tone, NIGHT, own * smooth(-0.35, -0.6, q[:, 2]) * smooth(0.0, 0.07, q[:, 1]) * 0.85)
    tone = blend(tone, PALE, own * smooth(-0.5, -0.74, q[:, 2]) * smooth(-0.1, -0.17, q[:, 1]) * 0.5)
    tone = blend(tone, PALE, own * smooth(0.2, 0.34, q[:, 0]) * smooth(0.02, -0.14, q[:, 1]) * smooth(-0.6, -0.3, q[:, 2]) * 0.5)
    r = (q - np.array(EYE)) @ around(0.5, 0, 0.4)
    ring = np.linalg.norm((r - (0.03, 0, 0)) / (0.21, 0.115, 0.26), axis=1)
    tone = blend(tone, PALE, smooth(1.1, 0.84, ring) * smooth(0.1, 0.16, q[:, 0]) * 0.85)
    return blend(tone, NIGHT * 0.6, smooth(0.62, 0.48, ring))


def shard(b, spots, wides, tall, out, tie, share=None, tip=0.34, tone=(NIGHT, BLUE, SILVER), lit=0.4, thin=False):
    far = b.level > 0
    spots = np.asarray(spots, float)
    if far and len(spots) > 3:
        spots, wides = spots[[0, len(spots) // 2, -1]], [wides[0], wides[len(wides) // 2], wides[-1]]
        share = None if share is None else [share[0], share[len(share) // 2], share[-1]]
    count = len(spots)
    way = unit(np.gradient(spots, axis=0))
    out = np.asarray(out, float)
    left, ridge, right = [], [], []
    for i in range(count):
        up = unit(out - way[i] * (out @ way[i]))
        side = np.cross(way[i], up)
        left.append(spots[i] - side * wides[i])
        right.append(spots[i] + side * wides[i])
        ridge.append(spots[i] + up * wides[i] * tall)
    left, ridge, right = (np.array(row) for row in (left, ridge, right))
    points, faces, along = [], [], []
    t = np.linspace(0, 1, count)
    for a, c in ((left, ridge), (ridge, right), (right, left))[:2 if thin else 3]:
        base = len(points)
        for i in range(count - 1):
            points += [a[i], c[i]]
            along += [t[i], t[i]]
        points.append(spots[-1])
        along.append(1.0)
        for i in range(count - 2):
            k = base + i * 2
            faces += [(k, k + 2, k + 3), (k, k + 3, k + 1)]
        k = base + (count - 2) * 2
        faces.append((k, k + 2, k + 1))
    along = np.array(along)
    weights = None
    if share is not None:
        weights = np.interp(along, t, share)
    piece = b.add(points, faces, 'fur', tie, weights)
    middle = piece.points.mean(0)
    tri = piece.points[piece.faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    inside = (flat * (tri.mean(1) - middle)).sum(1)
    if inside.sum() < 0:
        piece.faces = piece.faces[:, ::-1]
        flat = -flat
    normal = np.zeros((len(points), 3))
    for k in range(3):
        np.add.at(normal, piece.faces[:, k], flat)
    piece.normals = unit(normal)
    low, mid, high = tone
    piece.tone = blend(blend(np.broadcast_to(low, (len(points), 3)), mid, smooth(0.2, 0.8, along)), high, smooth(1 - tip, 1.0, along) * 0.8)
    piece.ember = smooth(0.7, 1.0, along) * lit
    piece.group = 'locks'
    return piece


def tuft(b, root, way, long, wide, out, tie, share=None, curl=0.25, tall=0.4, deep=0.14, droop=0.0, turn=0.0, **more):
    root, way, out = np.asarray(root, float), unit(np.asarray(way, float)), unit(np.asarray(out, float))
    fall = np.array((0, -droop * long, 0))
    path = [root - way * deep, root + way * long * 0.3 + out * long * curl * 0.3 + fall * 0.08, root + way * long * 0.66 + out * long * curl * 0.3 + fall * 0.42, root + way * long + fall]
    if turn:
        out = out * math.cos(turn) + np.cross(way, out) * math.sin(turn)
    return shard(b, path, [wide * 0.92, wide, wide * 0.6, 0.0], tall, out, tie, share, **more)


def wreath(b, spot, axis, radius, angles, long, wide, rise, tie, dice, flat=0.84, droop=0.0, lean=0.0, curl=0.25, **more):
    axis = unit(np.asarray(axis, float))
    up = unit(np.array((0, 1.0, 0)) - axis * axis[1])
    for i, a in enumerate(angles):
        a = a + dice.uniform(-0.1, 0.1)
        radial = up * math.cos(a) + np.array((math.sin(a), 0, 0))
        root = np.asarray(spot, float) + up * math.cos(a) * radius + np.array((math.sin(a) * radius * flat, 0, 0))
        top = 0.5 + 0.5 * math.cos(a)
        way = axis + radial * (rise * (0.35 + 0.65 * top)) + np.array((lean * math.sin(a), 0, 0)) + np.array((0, -(1 - top) * 0.75, 0))
        tuft(b, root, way, long * (0.72 + 0.28 * top) * dice.uniform(0.86, 1.12), wide * dice.uniform(0.9, 1.1), radial, tie, droop=droop * (1 - top) + 0.1, curl=curl, turn=smooth(0.72, 1.0, top) * (1.05 if i % 2 else -1.05), **more)


def wolf(level):
    rig, frames = joints()
    b = Beastie(rig, level, {'fur': FUR, 'night': NIGHT, 'ink': '#05060f', 'tooth': '#f4f8ff', 'claw': '#a9bbe4', 'tongue': '#a03c70', 'eye': '#dff2ff', 'ice': ICE, 'gum': GUM})
    b.frames, b.rig = frames, rig
    far = level > 0
    bones, close = limbs()
    fine, wide = (0.045, 0.085) if not far else (0.075, 0.13)
    face_at = HEAD.put((0, 0, -0.7))
    grid = (
        mirrored(steps((0, fine), (0.62, fine), (0.8, wide))),
        steps((-0.03, fine * 0.8), (0.44, fine), (1.2, wide * 0.8), (2.0, wide), (2.4, fine), (3.45, fine)),
        steps((-3.7, fine), (-1.8, fine), (-1.2, wide * 0.8), (1.0, wide), (1.95, wide * 0.8), (2.1, wide * 0.8))
    )
    care = lambda p: 0.7 + 2.6 * np.exp(-(np.linalg.norm((p - face_at) / (0.5, 0.42, 0.72), axis=1)) ** 2) + 0.6 * smooth(0.5, 0.2, p[:, 1])
    points, faces, normals = sculpted(flesh, grid, 2900 if not far else 1000, care)
    first, second, weight = melted(points, faces, bones, close, 3 if not far else 1)
    q = HEAD.back(points)
    curl = smooth(-0.55, -0.72, q[:, 2]) * smooth(-0.045, -0.13, q[:, 1]) * smooth(0.05, 0.12, np.abs(q[:, 0])) * smooth(-0.6, -0.4, q[:, 1])
    for i in np.nonzero(curl > 0.02)[0]:
        first[i], second[i], weight[i] = 'head', 'lipR' if q[i, 0] > 0 else 'lipL', 1 - curl[i]
    body = b.skin(points, faces, normals, first, second, weight, coat)
    cracks(b, body)
    points, faces, normals = sculpted(chin, (mirrored(steps((0, 0.045), (0.3, 0.045))), steps((-0.44, 0.04), (-0.05, 0.04)), steps((-1.26, 0.045), (0.0, 0.07))), 230 if not far else 80)
    inner = smooth(0.35, 0.7, normals[:, 1])
    chin_tone = blend(blend(np.broadcast_to(FUR, points.shape), PALE, smooth(-0.55, -0.85, points[:, 2]) * 0.4), MOUTH, inner)
    b.skin(HEAD.put(points), faces, HEAD.way(normals), ['jaw'] * len(points), ['jaw'] * len(points), np.ones(len(points)), lambda p, n: chin_tone)
    face(b)
    claws(b)
    tail(b)
    locks(b)
    pelt(b, body)
    return b


def cracks(b, body):
    if b.level:
        return
    lines = (
        (((2.62, -0.98), (2.44, -0.88), (2.3, -1.02), (2.08, -0.9), (1.9, -1.02), (1.66, -0.92), (1.44, -0.96)), 0.05),
        (((2.3, -1.02), (2.22, -1.2), (2.02, -1.28)), 0.034),
        (((2.08, -0.9), (2.0, -0.74), (1.84, -0.7)), 0.036),
        (((2.44, 1.14), (2.26, 1.02), (2.1, 1.16), (1.9, 1.06), (1.7, 1.12), (1.5, 1.04)), 0.042),
        (((2.1, 1.16), (2.0, 1.34), (1.84, 1.38)), 0.03)
    )
    for s in (1, -1):
        for line, wide in lines:
            path = []
            for (y0, z0), (y1, z1) in zip(line[:-1], line[1:]):
                path += [(y0, z0), ((y0 + y1) / 2 + 0.015, (z0 + z1) / 2)]
            path = np.array(path + [line[-1]])
            spots = np.column_stack([np.full(len(path), 1.1), path])
            for _ in range(40):
                spots[:, 0] -= np.clip(flesh(spots), -0.2, 0.2) * 0.8
            normal = slope(flesh, spots)
            spots = spots * (s, 1, 1)
            normal = unit(normal) * (s, 1, 1)
            way = unit(np.gradient(spots, axis=0))
            side = np.cross(way, normal)
            t = np.linspace(0, 1, len(spots))
            half = wide * 0.5 * np.minimum(1, np.minimum(t * 5 + 0.25, (1 - t) * 3))[:, None]
            points = np.concatenate([spots - side * half + normal * 0.012, spots + side * half + normal * 0.012])
            n = len(spots)
            faces = []
            for i in range(n - 1):
                faces += [(i, i + 1, n + i + 1), (i, n + i + 1, n + i)]
            piece = b.add(points, faces, 'fur', 'chest')
            tri = piece.points[piece.faces[0]]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ normal[0] < 0:
                piece.faces = piece.faces[:, ::-1]
            near = np.linalg.norm(body.points[None] - points[:, None], axis=2).argmin(1)
            piece.joints, piece.weights = body.joints[near], body.weights[near]
            piece.normals = np.concatenate([normal, normal])
            piece.tone = np.broadcast_to(ICE * 0.8, (len(points), 3)).copy()
            piece.ember = np.ones(len(points))
            piece.group = 'cracks'


def face(b):
    far = b.level > 0
    with b.on(HEAD), b.dyed(group='face'):
        with b.dyed('ink'):
            front = ((-0.08, 0.03), (-0.046, 0.06), (0.046, 0.06), (0.08, 0.03), (0.05, -0.032), (0.0, -0.066), (-0.05, -0.032))
            layers = ((-1.08, 0.66, 0.016), (-1.155, 0.94, 0.012), (-1.2, 0.86, 0.0), (-1.216, 0.48, -0.004))
            b.loft([[(x * k, -0.03 + y * k + rise, z) for x, y in front] for z, k, rise in (layers if not far else layers[1:3])], 'fur', 'head', None, (False, True))
        with b.dyed('tongue'):
            run = [(-0.35, -0.235, 0.1), (-0.6, -0.232, 0.115), (-0.8, -0.22, 0.1), (-0.95, -0.215, 0.05)]
            b.loft([[(math.cos(a) * w, y + math.sin(a) * 0.022, z) for a in np.linspace(0, math.tau, 6 if not far else 4, endpoint=False)] for z, y, w in run], 'fur', ('jaw', 'tong'), [0, 0.2, 1, 1])
        for s, n in SIDES:
            eye(b, s, n)
            ear(b, s, n)
            with b.dyed('gum'):
                b.cord([(0.036 * s, -0.135, -1.09), (0.082 * s, -0.13, -1.02), (0.115 * s, -0.135, -0.83), (0.145 * s, -0.14, -0.6)], [0.028, 0.042, 0.034, 0.03], 'fur', 'fangs', n=5, far=3, caps=(True, True))
            with b.dyed('tooth'):
                b.cord([(0.084 * s, -0.11, -1.0), (0.1 * s, -0.23, -1.03), (0.088 * s, -0.37, -0.99)], [0.047, 0.038, 0.005], 'fur', 'fangs', n=6, far=3, caps=(False, True))
                b.cord([(0.062 * s, -0.24, -1.02), (0.072 * s, -0.13, -1.055), (0.066 * s, -0.01, -1.03)], [0.04, 0.031, 0.005], 'fur', 'bite', n=5, far=3, caps=(False, True))
                if far:
                    continue
                for x, z, long, r in ((0.028, -1.105, 0.1, 0.025), (0.118, -0.85, 0.16, 0.046), (0.14, -0.69, 0.14, 0.046)):
                    b.cord([(x * s, -0.12, z), (x * s, -0.13 - long * 0.55, z - 0.01), (x * s * 0.97, -0.13 - long, z + 0.014)], [r, r * 0.8, r * 0.12], 'fur', 'fangs', n=4, caps=(False, True))
                for x, z, long, r in ((0.024, -1.07, 0.09, 0.022), (0.1, -0.93, 0.14, 0.038), (0.125, -0.77, 0.12, 0.038)):
                    b.cord([(x * s, -0.24, z), (x * s, -0.22 + long * 0.55, z), (x * s, -0.22 + long, z)], [r, r * 0.8, r * 0.12], 'fur', 'bite', n=4, caps=(False, True))


def eye(b, s, n):
    far = b.level > 0
    out, lat, up = eyeframe(s)
    spot = np.array(EYE) * (s, 1, 1)

    def disc(rings, count, wide, tall, swell, tone, glow):
        with b.dyed(tone, glow, 1):
            points, faces = [spot + out * BALL * swell * 0.8], []
            for ring in rings:
                for a in np.linspace(0, math.tau, count, endpoint=False):
                    x, y = math.cos(a) * math.sin(ring) * wide, math.sin(a) * math.sin(ring) * tall
                    points.append(spot + (lat * x * 1.32 + up * y * 0.8 + out * math.sqrt(max(0.0, 1 - min(0.99, x * x + y * y))) * 0.8) * BALL * swell)
            for j in range(count):
                k = (j + 1) % count
                faces.append((0, 1 + j, 1 + k))
                for i in range(len(rings) - 1):
                    p, q = 1 + i * count, 1 + (i + 1) * count
                    faces += [(p + j, q + j, q + k), (p + j, q + k, p + k)]
            piece = b.add(points, faces, 'fur', 'head')
            tri = piece.points[piece.faces[0]]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ HEAD.way(out) < 0:
                piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals

    disc((0.62, 1.28), 10 if not far else 6, 1, 1, 1, 'eye', 1.0)
    if not far:
        disc((1.2,), 6, 0.13, 0.8, 1.035, 'ink', 0.0)
    cols, rounds = (7, 4) if not far else (5, 3)
    for name, start, end in (('lid', 160, 13), ('low', -160, -15)):
        points, faces = [], []
        for shell in (1.13, 1.03):
            for f in np.linspace(0, 1, rounds):
                phi = math.radians(start + (end - start) * f)
                for lam in np.radians(np.linspace(-86, 86, cols)):
                    points.append(spot + (lat * math.sin(lam) * 1.36 + (out * math.cos(phi) + up * math.sin(phi)) * math.cos(lam) * 0.82) * BALL * shell)
        for i in range(rounds - 1):
            for j in range(cols - 1):
                a, c = i * cols + j, (i + 1) * cols + j
                faces += [(a, c, c + 1), (a, c + 1, a + 1)]
        rim, inside = (rounds - 1) * cols, (2 * rounds - 1) * cols
        for j in range(cols - 1):
            faces += [(rim + j, inside + j, inside + j + 1), (rim + j, inside + j + 1, rim + j + 1)]
        with b.dyed(lambda p, n_: np.broadcast_to(NIGHT * 0.6, p.shape)):
            piece = b.add(points, faces, 'fur', name + n)
            mid = piece.points[piece.faces[0]].mean(0) - b.stool.put([spot])[0]
            tri = piece.points[piece.faces[0]]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ mid < 0:
                piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals


def ear(b, s, n):
    far = b.level > 0
    base, along, across, ahead = earframe(s)
    line = np.array(EARS[n])
    count = len(line)
    middle = np.array((-0.01, 0.17))
    where = lambda p, back: base + across * p[0] + along * p[1] + ahead * (abs(p[0]) * 0.42 - back)
    rings = [line] if far else [middle + (line - middle) * 0.55, line]
    for face_, deep in ((1, 0.05), (-1, 0.13)):
        points, share, rise = [where(middle, deep)], [middle[1]], [0.0]
        for i, ring in enumerate(rings):
            for q in ring:
                points.append(where(q, deep * (0.62 if i < len(rings) - 1 else 0)))
                share.append(q[1])
                rise.append(0.4 if i < len(rings) - 1 else 1)
        faces = [(0, 1 + j, 1 + (j + 1) % count) for j in range(count)]
        for i in range(len(rings) - 1):
            p, q = 1 + i * count, 1 + (i + 1) * count
            for j in range(count):
                k = (j + 1) % count
                faces += [(p + j, q + j, q + k), (p + j, q + k, p + k)]
        share, rise = np.array(share), np.array(rise)
        with b.dyed(lambda p, n_: np.broadcast_to(NIGHT if face_ < 0 else BLUE, p.shape)):
            piece = b.add(points, faces, 'fur', ('head', 'earA' + n, 'earB' + n), np.interp(share, [-0.03, 0.08, 0.25, 0.5], [0.35, 1, 1.3, 2]))
        flat = np.cross(piece.points[piece.faces[:, 1]] - piece.points[piece.faces[:, 0]], piece.points[piece.faces[:, 2]] - piece.points[piece.faces[:, 0]]).sum(0)
        if flat @ (HEAD.way(ahead) * face_) < 0:
            piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
        high = smooth(0.2, 0.5, share)
        if face_ > 0:
            piece.tone = blend(piece.tone, NIGHT, (1 - rise) * 0.8)
        piece.tone = blend(piece.tone, SILVER, smooth(0.6, 1.0, rise) * (0.25 + 0.5 * high))
        piece.ember = smooth(0.7, 1.0, rise) * high * 0.4
    if far:
        return
    for x, y, long, wide in ((-0.1, -0.02, 0.3, 0.05), (0.02, -0.03, 0.34, 0.055), (0.11, -0.02, 0.26, 0.045)):
        tuft(b, base + across * x + along * y + ahead * 0.03, along + ahead * 0.25 + across * x * 1.2, long, wide, ahead, 'earA' + n, curl=0.12, deep=0.03, tall=0.3, lit=0.2, tone=(NIGHT, BLUE, PALE))


def claws(b):
    if b.level:
        return
    for paw in PAWS:
        x, z, wide, long = PAWS[paw]
        for s, n in SIDES:
            for dx, back in TOES:
                tip = np.array((x + dx, 0.13, z - long * 0.72 + back - 0.13))
                with b.dyed('claw'):
                    b.cord(np.array([tip, tip + (dx * 0.1, 0.0, -0.1), tip + (dx * 0.15, -0.095, -0.19)]) * (s, 1, 1), [0.042, 0.033, 0.005], 'fur', paw + n, n=4, caps=(False, True))


def tail(b):
    far = b.level > 0
    dice = np.random.default_rng(8)
    count = 10 if not far else 6
    path = flow(TAIL[0], count)
    t = np.linspace(0, 1, count)
    radii = np.interp(t, np.linspace(0, 1, len(TAIL[1])), TAIL[1])
    names = ('hips', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5')
    share = np.interp(t, [0, 0.1, 0.26, 0.48, 0.7, 0.88, 1], [0.4, 1, 2, 3, 4, 5, 5])
    with b.dyed(lambda p, n: np.broadcast_to(NIGHT, p.shape)):
        b.cord(path, radii * 0.62, 'fur', names, share, n=6, far=4, caps=(False, True))
    way = unit(np.gradient(path, axis=0))
    rows_ = ((0.04, 0.95, 5), (0.15, 1.2, 6), (0.27, 1.4, 7), (0.4, 1.5, 7), (0.53, 1.5, 7), (0.66, 1.35, 6)) if not far else ((0.1, 1.3, 4), (0.36, 1.6, 4), (0.62, 1.4, 4))
    for k, (u, long, many) in enumerate(rows_):
        spot = np.array([np.interp(u, t, path[:, i]) for i in range(3)])
        d = unit(np.array([np.interp(u, t, way[:, i]) for i in range(3)]))
        r = float(np.interp(u, t, radii))
        mine = float(np.interp(u, t, share))
        for a in np.linspace(0, math.tau, many, endpoint=False) + k * 0.5:
            up = unit(np.array((0, 1.0, 0)) - d * d[1])
            side = np.cross(d, up)
            out = up * math.cos(a) + side * math.sin(a)
            long_ = long * dice.uniform(0.82, 1.15)
            end = float(np.interp(min(1, u + long_ / 3.4), t, share))
            bend = unit(np.array([np.interp(min(1, u + long_ / 3.4), t, way[:, i]) for i in range(3)]))
            tuft(b, spot + out * r * 0.55, d * 0.55 + bend * 0.6 + out * dice.uniform(0.1, 0.24), long_, 0.19 * (1.4 if far else 1), out, names, [mine, mine * 0.7 + end * 0.3, mine * 0.3 + end * 0.7, end], curl=0.5, tall=0.34, droop=-0.06, lit=0.3, tip=0.32)


def locks(b):
    far = b.level > 0
    dice = np.random.default_rng(21)
    deg = lambda *q: np.radians(np.array(q, float))
    fan = lambda wide, many: np.linspace(-wide, wide, many if not far else max(3, many // 2)) * math.pi / 180
    fat = 1.5 if far else 1
    with b.on(HEAD):
        for x, y, z, long, wide, rise in ((0, 0.34, -0.1, 0.5, 0.085, 0.75), (0.13, 0.33, -0.02, 0.52, 0.085, 0.6), (-0.13, 0.33, -0.02, 0.52, 0.085, 0.6), (0.06, 0.32, 0.1, 0.62, 0.1, 0.55), (-0.08, 0.32, 0.1, 0.62, 0.1, 0.55))[:5 if not far else 3]:
            tuft(b, (x, y, z), (x * 0.6, rise, 1.0), long, wide * fat, (x, 1, -0.2), 'mane1', curl=0.3, droop=0.1, lit=0.5)
    layers = (
        (-2.16, 2.78, 0.35, 118, 7, 0.62, 0.13, 0.9, 'mane1'), (-2.0, 2.73, 0.39, 116, 8, 0.78, 0.145, 0.95, 'mane1'), (-1.82, 2.66, 0.44, 112, 7, 0.92, 0.16, 0.95, 'mane2'), (-1.64, 2.6, 0.48, 110, 8, 1.02, 0.17, 0.95, 'mane2'),
        (-1.45, 2.55, 0.51, 106, 7, 1.12, 0.18, 0.92, 'mane3'), (-1.24, 2.52, 0.54, 96, 8, 1.18, 0.185, 0.88, 'mane4'), (-1.02, 2.49, 0.56, 84, 7, 1.18, 0.185, 0.8, 'mane4'), (-0.78, 2.45, 0.57, 72, 6, 1.1, 0.18, 0.68, 'mane5'),
        (-0.52, 2.42, 0.55, 58, 5, 0.98, 0.165, 0.55, 'mane5'), (-0.24, 2.38, 0.48, 46, 4, 0.86, 0.15, 0.42, 'mane6'), (0.06, 2.38, 0.42, 34, 3, 0.72, 0.135, 0.32, 'mane6'))
    for k, (z, y, r, wide_, many, long, wide, rise, tie) in enumerate(layers if not far else layers[1::2]):
        shift = 0.5 * wide_ / many * (1 if k % 2 else -1)
        u = np.linspace(-1, 1, many if not far else max(3, many // 2)) + shift / wide_
        angles = np.radians(wide_ * np.sign(u) * np.abs(u) ** 1.35)
        wreath(b, (0, y, z), (0, 0.03, 1), r, angles, long, wide * (1.45 if far else 1), rise, tie, dice, lean=0.3, droop=0.3, curl=0.42)
    hang = lambda x, y, z, long, wide, tie, ahead=0.12: tuft(b, (x, y, z), (x * 0.5, -1.0, 0.3), long * dice.uniform(0.9, 1.1), wide * fat, (x * 1.4, 0.0, -1), tie, curl=ahead * 2.2, droop=0.0, lit=0.42)
    for x, y, z, long, wide in ((0, 2.42, -2.12, 0.66, 0.11), (0.17, 2.46, -2.08, 0.66, 0.11), (-0.17, 2.46, -2.08, 0.66, 0.11), (0.3, 2.56, -2.02, 0.6, 0.1), (-0.3, 2.56, -2.02, 0.6, 0.1))[:5 if not far else 3]:
        hang(x, y, z, long, wide, 'ruff1')
    for x, y, z, long, wide in ((0.1, 2.24, -1.9, 0.86, 0.14), (-0.1, 2.24, -1.9, 0.86, 0.14), (0.28, 2.3, -1.82, 0.8, 0.13), (-0.28, 2.3, -1.82, 0.8, 0.13), (0, 2.02, -1.8, 0.76, 0.14), (0.2, 1.98, -1.74, 0.72, 0.13), (-0.2, 1.98, -1.74, 0.72, 0.13))[:7 if not far else 3]:
        hang(x, y, z, long, wide, 'ruff2')
    for s, n in SIDES:
        with b.on(HEAD):
            cheeks = (
                (0.36, 0.13, -0.14, 0.46, 0.095, 0.85, 0.14), (0.38, 0.02, -0.18, 0.54, 0.105, 0.85, -0.1), (0.38, -0.1, -0.22, 0.56, 0.105, 0.75, -0.42), (0.34, -0.21, -0.26, 0.52, 0.1, 0.55, -0.75), (0.25, -0.3, -0.3, 0.46, 0.09, 0.3, -1.1),
                (0.4, 0.07, -0.33, 0.36, 0.075, 0.55, 0.02), (0.415, -0.04, -0.37, 0.38, 0.08, 0.5, -0.25), (0.39, -0.15, -0.4, 0.38, 0.078, 0.42, -0.55), (0.32, -0.25, -0.43, 0.34, 0.07, 0.3, -0.85),
                (0.385, -0.02, -0.5, 0.26, 0.055, 0.35, -0.12), (0.36, -0.12, -0.54, 0.27, 0.055, 0.3, -0.35))
            for x, y, z, long, wide, side, drop in cheeks if not far else cheeks[1:4]:
                tuft(b, (x * s, y, z), (side * s, drop, 0.8), long * dice.uniform(0.92, 1.08), wide * fat, (s, 0.3, -0.5), 'head', curl=0.16, deep=0.07, droop=0.08, tall=0.3, lit=0.35)
            for x, y, z, long, wide in ((0.1, 0.4, -0.36, 0.26, 0.055), (0.22, 0.38, -0.26, 0.28, 0.06), (0.32, 0.3, -0.24, 0.28, 0.06)) if not far else ():
                tuft(b, (x * s, y, z), (x * s * 0.9, 0.32, 1.0), long, wide, (x * s, 1, 0), 'head', curl=0.14, deep=0.05, tall=0.3, lit=0.3)
            if not far:
                tuft(b, (0.05 * s, -0.3, -0.9), (0.1 * s, -0.42, 0.9), 0.17, 0.042, (0, -1, -0.2), 'jaw', curl=0.12, deep=0.04, lit=0.3)
        feather = (
            ((0.45, 1.76, -0.62), (0.1, -0.5, 1), 0.46, 0.11, 'fore' + n), ((0.46, 1.52, -0.7), (0.1, -0.8, 1), 0.42, 0.1, 'fore' + n), ((0.41, 1.3, -0.78), (0.0, -1.1, 1), 0.34, 0.08, 'fore' + n),
            ((0.44, 1.16, 1.76), (0.06, -0.6, 1), 0.4, 0.09, 'foot' + n), ((0.43, 0.98, 1.7), (0.0, -0.9, 1), 0.36, 0.08, 'foot' + n), ((0.44, 1.46, 1.36), (0.05, -0.7, 1), 0.4, 0.1, 'shin' + n))
        for (x, y, z), way, long, wide, tie in feather if not far else feather[:1] + feather[3:4]:
            tuft(b, (x * s, y, z), (way[0] * s, way[1], way[2]), long, wide * fat, (0.4 * s, 0.4, 1), tie, curl=0.2, deep=0.1, droop=0.12, lit=0.3, tip=0.34)
    belly = ((0, 1.62, -0.95, 0.44, 0.13, 'chest'), (0.14, 1.64, -0.62, 0.46, 0.13, 'chest'), (-0.14, 1.68, -0.42, 0.46, 0.13, 'spine'), (0.05, 1.94, -0.02, 0.42, 0.11, 'spine'))
    for x, y, z, long, wide, tie in belly if not far else ():
        tuft(b, (x, y, z), (0, -0.4, 1), long, wide, (0, -1, 0), tie, curl=0.25, droop=0.08, lit=0.2, tip=0.26)


def pelt(b, body):
    far = b.level > 0
    dice = np.random.default_rng(5)
    p, n = body.points, body.normals
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    q = HEAD.back(p)
    head = body.joints[:, 0] == b.index['head']
    brow = head & (q[:, 2] > -0.5) & (q[:, 1] > 0.17) & (np.linalg.norm((np.abs(q) - np.abs(np.array(EYE))) / (1.1, 1, 1), axis=1) > 0.15)
    trunk = ~head
    regions = [
        (trunk & (z > 0.5) & (y > 1.72), 0.25, 0.5, 0.115, (0.06, -0.4, 1.0)), (trunk & (z > -0.15) & (z < 0.5) & (y > 2.1), 0.28, 0.52, 0.115, (0.06, -0.22, 1.0)),
        (trunk & (z > -1.3) & (z < -0.15) & (y > 1.62) & (y < 2.72), 0.29, 0.58, 0.125, (0.12, -0.42, 1.0)), (trunk & (z > -1.3) & (z < -0.4) & (y > 1.32) & (y < 1.62) & (x > 0.2), 0.21, 0.32, 0.08, (0.0, -0.9, 0.6)),
        (trunk & (z > 0.6) & (y > 1.4) & (y < 1.72), 0.22, 0.34, 0.085, (0.05, -0.75, 0.8))]
    if not far:
        regions.append((brow, 0.118, 0.25, 0.06, HEAD.way((0.3, 0.26, 1.0))))
    grow = 1 if not far else 2.0
    for own, gap, long, wide, flow_ in regions:
        chosen = []
        gap = gap * grow
        for i in dice.permutation(np.nonzero(own & (p[:, 0] > -0.02))[0]):
            if 0.05 < x[i] < gap * 0.45 or any(np.linalg.norm(p[i] - p[j]) < gap for j in chosen):
                continue
            chosen.append(i)
        for i in chosen:
            for s in (1, -1) if x[i] > 0.05 else (1,):
                m = n[i] * (s, 1, 1)
                way = np.asarray(flow_, float) * (s, 1, 1)
                way = way - m * (way @ m)
                if np.linalg.norm(way) < 0.45:
                    way = way + np.array((0, -0.9, 0.1)) + m * (0.9 * m[1])
                way = unit(way) + m * dice.uniform(0.1, 0.2)
                piece = tuft(b, p[i] * (s, 1, 1) - m * 0.03, way, long * dice.uniform(0.85, 1.12), wide * (1 if not far else 1.7), m, 'chest', curl=0.15, deep=0.06, tall=0.3, droop=0.07, lit=0.22, tip=0.28, tone=(body.tone[i], blend(body.tone[i], BLUE, 0.55), SILVER), thin=True)
                near_ = i if s > 0 else int(np.linalg.norm(p - p[i] * (-1, 1, 1), axis=1).argmin())
                piece.joints[:], piece.weights[:] = body.joints[near_], body.weights[near_]


def finish(b):
    for piece in b.pieces:
        if piece.group == 'cracks':
            piece.shade = np.ones(len(piece.points))


VIEWS = [((4.6, 2.9, -9.0), (0, 2.2, -0.6)), ((0.5, 2.6, -9.6), (0, 2.3, -0.5)), ((11.5, 2.6, 0.4), (0, 2.05, 0.4)), ((-6.5, 4, 8), (0, 2.1, 0.4)), ((1.7, 2.9, -5.6), (0.05, 2.72, -2.6))]
