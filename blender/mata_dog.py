import math
import numpy as np
from dragons_sculpt import around, carve, melt, melted, mirrored, rows, sculpted, steps
from dragons_shape import SIDES, flow
from life_shape import unit
from mata_shape import Beastie, Seat, blend, cable, folded, hexed, lump, smooth, word

NAMES = {'R': 'try', 'M': 'catch', 'L': 'finally'}
IRIS = {'R': '#ffb02e', 'M': '#5dffc0', 'L': '#ff7fb6'}
BAND = {'R': '#c25a2a', 'M': '#1f9a86', 'L': '#c23d7f'}
SEATS = {'M': Seat((0, 5.2, -2.78), 0, -0.03, 0, 1.0), 'R': Seat((2.02, 4.02, -2.82), -0.36, -0.05, -0.05, 0.94), 'L': Seat((2.02, 4.02, -2.82), -0.36, -0.05, -0.05, 0.94, -1)}
NECKS = {
    'M': ([(0, 3.2, -1.5), (0, 3.95, -2.2), (0, 4.7, -2.56), (0, 5.15, -2.66)], [1.05, 0.84, 0.68, 0.62]),
    'R': ([(0.62, 3.1, -1.55), (1.18, 3.42, -2.2), (1.68, 3.76, -2.52), (1.98, 3.98, -2.66)], [1.0, 0.8, 0.66, 0.6])
}
EYE = (0.41, 0.33, -1.03)
LOOK = unit((0.24, 0.02, -0.97))
BALL = 0.275
BROW = (0.42, 0.62, -0.62)
EARS = {
    'flop': ([(0.46, 0.6, -0.1), (0.72, 0.86, -0.14), (0.98, 0.78, -0.24), (1.16, 0.44, -0.38), (1.26, 0.02, -0.5), (1.26, -0.38, -0.58)], [0.28, 0.42, 0.52, 0.54, 0.44, 0.1]),
    'up': ([(0.44, 0.56, -0.1), (0.54, 0.86, -0.1), (0.62, 1.14, -0.1), (0.72, 1.36, -0.16), (0.88, 1.4, -0.36), (1.0, 1.2, -0.56)], [0.36, 0.43, 0.4, 0.33, 0.24, 0.04])
}
SKULL = [
    (0.5, 0.06, 0.42, 0.42, 0.36), (0.2, 0.14, 0.76, 0.66, 0.6), (-0.2, 0.19, 0.9, 0.75, 0.72), (-0.6, 0.2, 0.9, 0.72, 0.74), (-0.9, 0.12, 0.83, 0.58, 0.68), (-1.16, -0.02, 0.71, 0.37, 0.57),
    (-1.48, -0.07, 0.65, 0.33, 0.5), (-1.8, -0.08, 0.63, 0.33, 0.47), (-2.02, -0.1, 0.54, 0.28, 0.42), (-2.15, -0.12, 0.3, 0.17, 0.28)]
JAW = [(-0.4, -0.52, 0.42, 0.2, 0.2), (-0.8, -0.62, 0.55, 0.2, 0.25), (-1.3, -0.68, 0.56, 0.2, 0.26), (-1.75, -0.69, 0.55, 0.22, 0.26), (-2.1, -0.66, 0.52, 0.24, 0.24), (-2.3, -0.64, 0.34, 0.17, 0.19)]
TRUNK = [
    (-2.75, 3.3, 0.6, 0.6, 0.7), (-2.2, 3.18, 1.22, 1.0, 1.2), (-1.4, 3.1, 1.52, 1.22, 1.46), (-0.6, 3.05, 1.46, 1.14, 1.38), (0.3, 3.02, 1.2, 0.98, 1.06),
    (1.1, 3.0, 1.12, 0.96, 0.94), (1.9, 2.98, 1.14, 1.0, 0.98), (2.55, 2.95, 0.9, 0.82, 0.85), (2.95, 2.95, 0.42, 0.45, 0.45)]
FORE = ([(1.04, 3.0, -1.5), (1.28, 2.15, -1.28), (1.34, 1.3, -1.34), (1.34, 0.62, -1.5)], [0.98, 0.76, 0.6, 0.57])
HIND = ([(0.9, 2.85, 1.75), (1.16, 2.15, 1.35), (1.27, 1.55, 1.42), (1.3, 1.0, 1.96), (1.3, 0.5, 1.92)], [1.02, 0.9, 0.68, 0.48, 0.5])
PAWS = {'hand': (1.38, -1.86, 0.8, 0.9), 'foot': (1.34, 1.5, 0.74, 0.84)}
TOES = ((-0.55, 0.12), (-0.19, 0.0), (0.19, 0.0), (0.55, 0.12))
TAIL = ([(0, 3.42, 2.55), (0, 3.78, 3.04), (0, 4.2, 3.32), (0, 4.64, 3.32), (0, 5.0, 3.08)], [0.34, 0.26, 0.21, 0.17, 0.05])


def joints():
    out, frames = [], {}
    index = {}

    def bone(name, parent, spot, frame=None):
        index[name] = len(out)
        out.append([name, index[parent] if parent else -1, *(round(float(v), 4) for v in spot)])
        if frame is not None:
            frames[name] = [round(float(v), 5) for v in np.asarray(frame).ravel()]

    bone('hips', None, (0, 2.95, 1.7))
    bone('spine', 'hips', (0, 3.02, 0.5))
    bone('chest', 'spine', (0, 3.1, -0.8))
    bone('tail1', 'hips', TAIL[0][0])
    bone('tail2', 'tail1', TAIL[0][1])
    bone('tail3', 'tail2', TAIL[0][3])
    for s, n in SIDES:
        bone('arm' + n, 'chest', (1.08 * s, 2.95, -1.5))
        bone('fore' + n, 'arm' + n, (1.34 * s, 1.85, -1.2))
        bone('hand' + n, 'fore' + n, (1.34 * s, 0.74, -1.46))
    for s, n in SIDES:
        bone('thigh' + n, 'hips', (0.94 * s, 2.8, 1.75))
        bone('shin' + n, 'thigh' + n, (1.24 * s, 1.85, 1.2))
        bone('foot' + n, 'shin' + n, (1.3 * s, 0.98, 2.0))
    for tag, seat in SEATS.items():
        side = -1 if tag == 'L' else 1
        path = np.array(NECKS['M' if tag == 'M' else 'R'][0]) * (side, 1, 1)
        bone('neckA' + tag, 'chest', path[0] * 0.45 + path[1] * 0.55, seat.turn)
        bone('neckB' + tag, 'neckA' + tag, path[1] * 0.2 + path[2] * 0.8, seat.turn)
        bone('head' + tag, 'neckB' + tag, seat.spot, seat.turn)
        bone('jaw' + tag, 'head' + tag, seat.put((0, -0.34, -0.5)), seat.turn)
        bone('tong' + tag, 'jaw' + tag, seat.put((0, -0.5, -1.62)), seat.turn)
        for s, n in SIDES:
            ear = np.array(EARS['up' if tag == 'M' and s < 0 else 'flop'][0]) * (s, 1, 1)
            bone(f'earA{tag}{n}', 'head' + tag, seat.put(ear[0] * 0.4 + ear[1] * 0.6), seat.turn)
            bone(f'earB{tag}{n}', f'earA{tag}{n}', seat.put(ear[2] * 0.5 + ear[3] * 0.5), seat.turn)
            out_, lat, up = eyeframe(s)
            turn = seat.turn @ np.stack([lat, up, -out_], 1)
            bone(f'eye{tag}{n}', 'head' + tag, seat.put(np.array(EYE) * (s, 1, 1)), turn)
            bone(f'lid{tag}{n}', 'head' + tag, seat.put(np.array(EYE) * (s, 1, 1)), turn)
            bone(f'brow{tag}{n}', 'head' + tag, seat.put(np.array(BROW) * (s, 1, 1)), seat.turn)
        bone('tag' + tag, 'neckB' + tag, collar(tag)[3], seat.turn)
    return out, frames


def eyeframe(s):
    out = LOOK * (s, 1, 1)
    lat = unit(np.cross(out, (0, 1, 0)))
    return out, lat, np.cross(lat, out)


def collar(tag):
    side = -1 if tag == 'L' else 1
    path, radii = NECKS['M' if tag == 'M' else 'R']
    path = np.array(path) * (side, 1, 1)
    spot = path[1] * 0.3 + path[2] * 0.7
    axis = unit(path[2] - path[1])
    r = radii[1] * 0.3 + radii[2] * 0.7
    ahead = SEATS[tag].way((0, 0, -1))
    down = unit(ahead + np.array((0, -0.5, 0)) - axis * ((ahead + np.array((0, -0.5, 0))) @ axis))
    return spot, axis, r, spot + down * (r + 0.12)


def skull(p):
    q = folded(p)
    head = rows(q, SKULL, 2.5)
    head = melt(head, lump(q, (0.4, 0.5, -0.9), (0.42, 0.24, 0.28), around(0.1, 0.1, 0.25)), 0.2)
    head = melt(head, lump(q, (0.62, -0.24, -0.86), (0.36, 0.44, 0.5)), 0.2)
    head = melt(head, lump(q, (0.37, -0.34, -1.76), (0.33, 0.36, 0.4)), 0.12)
    head = melt(head, lump(q, (0, 0.05, -1.5), (0.4, 0.34, 0.6)), 0.2)
    head = carve(head, lump(q, (0, 0.98, -0.45), (0.12, 0.2, 0.75)), 0.24)
    head = carve(head, lump(q, np.array(EYE) + LOOK * 0.2, (0.27, 0.24, 0.2)), 0.12)
    head = carve(head, lump(q, (0, -0.36, -2.3), (0.05, 0.4, 0.2)), 0.1)
    return head


def chin(p):
    q = folded(p)
    low = rows(q, JAW, 2.6)
    return carve(low, lump(q, (0, -0.42, -1.4), (0.34, 0.1, 0.7)), 0.1)


def pawed(p, body, paw):
    x, z, wide, long = PAWS[paw]
    foot = lump(p, (x, 0.42, z), (wide, 0.5, long))
    for dx, back in TOES:
        foot = melt(foot, lump(p, (x + dx * 1.02, 0.32, z - long * 0.72 + back), (0.27, 0.36, 0.42)), 0.07)
    return melt(body, foot, 0.2)


def flesh(p):
    p = folded(p)
    body = np.full(len(p), 9.0)
    own = p[:, 2] > -3.6
    body[own] = rows(p[own], TRUNK, 2.2)
    body = melt(body, lump(p, (0.62, 2.1, -1.9), (0.72, 0.85, 0.8)), 0.4)
    body = melt(body, cable(p, *NECKS['R']), 0.42)
    body = melt(body, cable(p, *NECKS['M']), 0.42)
    body = melt(body, pawed(p, cable(p, *FORE), 'hand'), 0.38)
    body = melt(body, pawed(p, cable(p, *HIND), 'foot'), 0.4)
    body = np.maximum(body, 0.015 - p[:, 1])
    ahead = p[:, 2] < -1.9
    if ahead.any():
        q = p[ahead]
        head = np.full(len(q), 9.0)
        for tag in ('M', 'R'):
            seat = SEATS[tag]
            local = seat.back(q)
            close = (np.abs(local) < (1.7, 1.7, 3.0)).all(1)
            if close.any():
                head[close] = np.minimum(head[close], skull(local[close]) * seat.size)
        body[ahead] = melt(body[ahead], head, 0.24)
    return body


def limbs():
    out = {
        'hips': [((0, 2.95, 2.5), (0, 2.95, 1.3), 1.0)],
        'spine': [((0, 3.0, 0.95), (0, 3.05, 0.0), 1.1)],
        'chest': [((0, 3.05, -0.4), (0, 3.05, -1.9), 1.35)]
    }
    close = {'hips': ('spine', 'thighR', 'thighL'), 'spine': ('chest',), 'chest': ('armR', 'armL', 'neckAM', 'neckAR', 'neckAL')}
    for s, n in SIDES:
        at = lambda *q: (q[0] * s, q[1], q[2])
        out['arm' + n] = [(at(1.15, 2.7, -1.45), at(1.34, 1.95, -1.25), 0.7)]
        out['fore' + n] = [(at(1.34, 1.65, -1.25), at(1.34, 0.95, -1.42), 0.55)]
        out['hand' + n] = [(at(1.34, 0.5, -1.6), at(1.34, 0.35, -2.4), 0.6)]
        out['thigh' + n] = [(at(1.0, 2.6, 1.7), at(1.2, 2.0, 1.35), 0.8)]
        out['shin' + n] = [(at(1.24, 1.7, 1.35), at(1.29, 1.15, 1.8), 0.55)]
        out['foot' + n] = [(at(1.3, 0.75, 1.95), at(1.3, 0.35, 1.0), 0.55)]
        close['arm' + n], close['fore' + n], close['thigh' + n], close['shin' + n] = ('fore' + n,), ('hand' + n,), ('shin' + n,), ('foot' + n,)
        close['hand' + n] = close['foot' + n] = ()
    for tag, seat in SEATS.items():
        side = -1 if tag == 'L' else 1
        path = np.array(NECKS['M' if tag == 'M' else 'R'][0]) * (side, 1, 1)
        out['neckA' + tag] = [(path[0] * 0.35 + path[1] * 0.65, path[1] * 0.3 + path[2] * 0.7, 0.72)]
        out['neckB' + tag] = [(path[2], path[2] * 0.4 + path[3] * 0.6, 0.6)]
        out['head' + tag] = [(seat.put((0, 0.1, -0.35)), seat.put((0, 0, -2.0)), 0.86)]
        close['neckA' + tag], close['neckB' + tag], close['head' + tag] = ('neckB' + tag,), ('head' + tag,), ()
    return out, close


INK, FUR, BACK, BELLY = hexed('#17112c'), hexed('#392a60'), hexed('#291e4a'), hexed('#59468a')
MASK, PATCH, SOCK, MOUTH = hexed('#564487'), hexed('#a593da'), hexed('#7d6bb8'), hexed('#5a1838')


def coat(points, normals):
    p = folded(points)
    tone = blend(FUR, BACK, smooth(0.1, 0.9, normals[:, 1]))
    tone = blend(tone, BELLY, smooth(0.0, -0.8, normals[:, 1]) * smooth(2.6, 1.8, p[:, 1]) * smooth(1.1, 0.6, p[:, 0]))
    tone = blend(tone, PATCH, smooth(1.06, 0.86, np.sqrt((p[:, 0] / 0.7) ** 2 + ((p[:, 1] - 2.35) / 0.95) ** 2)) * smooth(-1.7, -2.2, p[:, 2]))
    tone = blend(tone, SOCK, smooth(0.86, 0.6, p[:, 1] + 0.1 * np.sin(p[:, 0] * 9) + 0.08 * np.sin(p[:, 2] * 7)))
    for tag in ('M', 'R'):
        q = folded(SEATS[tag].back(p))
        muzzle = smooth(-1.0, -1.3, q[:, 2]) * smooth(1.2, 0.8, q[:, 0]) * smooth(1.3, 0.8, np.abs(q[:, 1]))
        tone = blend(tone, MASK, muzzle)
        way = np.asarray(normals) * np.where(points[:, :1] < 0, (-1, 1, 1), (1, 1, 1))
        low = (way @ SEATS[tag].turn)[:, 1]
        tone = blend(tone, MOUTH, smooth(-0.55, -0.8, low) * smooth(-0.8, -1.0, q[:, 2]) * smooth(0.5, 0.4, q[:, 0]) * smooth(-0.22, -0.32, q[:, 1]) * smooth(0.9, 0.7, np.abs(q[:, 1])))
    return tone


def dog(level):
    rig, frames = joints()
    b = Beastie(rig, level, {
        'fur': FUR, 'back': BACK, 'ink': INK, 'tooth': '#fff3dc', 'claw': '#e4d6ff', 'tongue': '#ff6f96', 'pink': '#b4557f', 'white': '#ffffff', 'stud': '#ffd98a', 'plate': '#ffe2a0', 'ring': '#e8b04e', 'text': '#2b1c4e',
        **{'iris' + tag: tone for tag, tone in IRIS.items()}, **{'band' + tag: tone for tag, tone in BAND.items()}
    })
    b.frames = frames
    b.rig = rig
    far = level > 0
    bones, close = limbs()
    fine, wide = (0.085, 0.15) if not far else (0.15, 0.24)
    faces_at = [SEATS['M'].put((0, 0, -1.5)), SEATS['R'].put((0, 0, -1.5))]
    heed = lambda p: 0.6 + 1.6 * np.exp(-np.minimum(*(np.linalg.norm((folded(p) - at) / (0.95, 0.8, 1.1), axis=1) for at in faces_at)) ** 2)
    limb = lambda p: np.where((p[:, 1] < 0.9), 1.9, 1.0)
    grid = (
        mirrored(steps((0, fine), (3.35, fine))),
        steps((-0.05, wide * 0.6), (1.0, wide * 0.7), (2.6, wide * 0.8), (3.1, fine), (6.35, fine)),
        steps((-5.2, fine), (-2.5, fine), (-1.7, wide), (3.2, wide))
    )
    points, faces, normals = sculpted(flesh, grid, 5300 if not far else 1900, lambda p: np.where(p[:, 2] < -2.3, np.where(p[:, 1] > 2.9, heed(p), 1.2), limb(p)))
    first, second, weight = melted(points, faces, bones, close, 3 if not far else 1)
    b.skin(points, faces, normals, first, second, weight, coat).folds = True
    points, faces, normals = sculpted(chin, (mirrored(steps((0, 0.09), (0.66, 0.09))), steps((-1.0, 0.09), (-0.36, 0.09)), steps((-2.4, 0.09), (-0.3, 0.12))), 260 if not far else 96)
    for tag, seat in SEATS.items():
        face(b, tag, seat, (points, faces, normals))
    if not far:
        for paw in PAWS:
            x, z, wide_, long = PAWS[paw]
            for s, n in SIDES:
                for dx, back in TOES:
                    tip = np.array((x + dx * 1.04, 0.3, z - long * 0.72 + back - 0.3))
                    path = [tip, tip + (dx * 0.08, -0.03, -0.17), tip + (dx * 0.12, -0.18, -0.29)]
                    with b.dyed('claw'):
                        b.cord(np.array(path) * (s, 1, 1), [0.115, 0.095, 0.02], 'fur', paw + n, n=5, caps=(False, True))
    path = flow(TAIL[0], 9 if not far else 5)
    radii = np.interp(np.linspace(0, 1, len(path)), np.linspace(0, 1, len(TAIL[1])), TAIL[1])
    with b.dyed(lambda p, n: blend(blend(FUR, BACK, smooth(0, 0.8, n[:, 1])), PATCH, smooth(4.45, 4.72, p[:, 1]))):
        b.cord(path, radii, 'fur', ('hips', 'tail1', 'tail2', 'tail3'), np.interp(path[:, 1], [3.42, 3.7, 4.2, 4.7], [0.5, 1.4, 2.4, 3.0]), n=9, far=5, caps=(False, True))
    tufts(b)
    return b


def tufts(b):
    if b.level:
        return
    with b.dyed(lambda p, n: blend(BACK, FUR, smooth(0.2, 0.9, n[:, 1]))):
        for x, y, z, wide, long, lean, tie in ((0, 4.5, -1.5, 0.34, 0.5, 0, 'chest'), (0.3, 4.38, -1.1, 0.26, 0.42, 0.3, 'chest'), (-0.3, 4.38, -1.1, 0.26, 0.42, -0.3, 'chest'), (0, 4.24, -0.6, 0.3, 0.44, 0, 'chest'), (0.12, 4.06, 0.05, 0.24, 0.36, 0.1, 'spine')):
            b.lock([(x, y - 0.42, z - 0.16), (x, y - 0.1, z + 0.1), (x + lean * 0.3, y + 0.0, z + long * 0.8), (x + lean * 0.6, y - 0.1, z + long * 1.5)], [wide * 0.7, wide, wide * 0.6, 0.02], 0.5, tie, n=5, out=(0, 1, -0.4))
    quiff = {
        'R': ((0, 0.93, -0.75, 0.34, -0.34, 0), (0, 0.95, -0.4, 0.4, -0.1, 0), (0, 0.92, -0.05, 0.36, 0.16, 0)),
        'M': ((0.1, 0.94, -0.5, 0.3, 0.1, 0.25), (-0.12, 0.93, -0.35, 0.36, 0.15, -0.2)),
        'L': ((-0.14, 0.92, -0.72, 0.5, -0.5, -0.16), (0.08, 0.93, -0.6, 0.4, -0.42, 0.12))
    }
    for tag, locks in quiff.items():
        with b.on(SEATS[tag]), b.dyed(lambda p, n: blend(FUR, BELLY, smooth(0.1, 0.9, n[:, 1]) * 0.6), group='face'):
            for x, y, z, long, lean, side in locks:
                b.lock([(x, y - 0.2, z), (x, y + 0.02, z + lean * 0.1), (x + side * 0.6, y + long * 0.55, z + lean * 0.6), (x + side * 1.3, y + long * (0.8 if abs(lean) < 0.4 else 0.35), z + lean * 1.4)], [0.12, 0.15, 0.11, 0.015], 0.7, 'head' + tag, n=5, out=(0, 0, 1))


def face(b, tag, seat, jaw):
    far = b.level > 0
    head, low = 'head' + tag, 'jaw' + tag
    points, faces, normals = jaw
    inner = lambda q, n: smooth(0.35, 0.7, n[:, 1]) * smooth(0.5, 0.4, np.abs(q[:, 0]))
    made = b.skin(seat.put(points), faces, seat.way(normals), [low] * len(points), [low] * len(points), np.ones(len(points)), lambda p, n: blend(np.broadcast_to(MASK * 0.92, p.shape), MOUTH, inner(points, normals)))
    made.ember = inner(points, normals) * smooth(-2.0, -1.0, points[:, 2])
    made.group = 'face'
    with b.on(seat), b.dyed(group='face'):
        with b.dyed('ink'):
            b.ball((0, 0.13, -2.1), 0.3, head, (1.06, 0.68, 0.6), 10, 5, pitch=0.25)
        with b.dyed('tongue'):
            run = [(-0.75, -0.5, 0.2), (-1.15, -0.46, 0.27), (-1.55, -0.45, 0.28), (-1.9, -0.47, 0.25), (-2.1, -0.52, 0.13)]
            b.loft([[(math.cos(a) * w, y + math.sin(a) * 0.075 - 0.05 * math.cos(a * 2) * (w > 0.2), z) for a in np.linspace(0, math.tau, 8 if not far else 5, endpoint=False)] for z, y, w in run], 'fur', (low, 'tong' + tag), [0, 0, 0.35, 1, 1])
        for s, n in SIDES:
            eye(b, tag, s, n)
            ear(b, tag, s, n)
            with b.dyed('tooth'):
                b.cord(flow([(0.38 * s, -0.62, -2.12), (0.43 * s, -0.36, -2.28), (0.45 * s, -0.06, -2.25)], 5 if not far else 3), np.interp(np.linspace(0, 1, 5 if not far else 3), [0, 0.5, 1], [0.118, 0.104, 0.022]), 'fur', low, n=6, far=4, caps=(False, True))
                if far:
                    continue
                for x, y, long, r in ((0.085, -0.5, 0.16, 0.07), (0.235, -0.5, 0.14, 0.066)):
                    b.cord([(x * s, y, -2.26), (x * s, y + long * 0.6, -2.28), (x * s, y + long, -2.27)], [r, r * 0.94, r * 0.4], 'fur', low, n=4, caps=(False, True))
                for x, z, long, r in ((0.42, -1.86, 0.3, 0.085), (0.5, -1.5, 0.18, 0.07)):
                    b.cord([(x * s, -0.4, z), (x * s, -0.42 - long * 0.6, z - 0.02), (x * s, -0.42 - long, z + 0.02)], [r, r * 0.86, r * 0.2], 'fur', head, n=4, caps=(False, True))
    neckband(b, tag, seat)


def cap(b, spot, r, frame, wide, tie, rings=3, n=12, tall=1.0, shift=(0, 0)):
    out, lat, up = frame
    n = b.few(n, 7)
    points = [(0, 0)] + [(wide * k / rings, a) for k in range(1, rings + 1) for a in np.linspace(0, math.tau, n, endpoint=False)]
    where = []
    for t, a in points:
        x, y = math.sin(t) * math.cos(a) + shift[0], math.sin(t) * math.sin(a) * tall + shift[1]
        where.append(np.asarray(spot) + (lat * x + up * y + out * math.sqrt(max(0.0, 1 - min(0.98, x * x + y * y)))) * r)
    faces = [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)]
    for i in range(rings - 1):
        p, q = 1 + i * n, 1 + (i + 1) * n
        for j in range(n):
            k = (j + 1) % n
            faces += [(p + j, q + j, q + k), (p + j, q + k, p + k)]
    piece = b.add(where, faces, 'fur', tie)
    middle = piece.points.mean(0) - (b.stool.put([spot])[0] if b.stool else np.asarray(spot))
    if np.cross(piece.points[piece.faces[0][1]] - piece.points[piece.faces[0][0]], piece.points[piece.faces[0][2]] - piece.points[piece.faces[0][0]]) @ middle < 0:
        piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
    return piece


def eye(b, tag, s, n):
    far = b.level > 0
    frame = eyeframe(s)
    out, lat, up = frame
    spot = np.array(EYE) * (s, 1, 1)
    tie = f'eye{tag}{n}'
    with b.dyed('iris' + tag, 1.0, 1):
        cap(b, spot, BALL, frame, 1.5, tie, 3 if not far else 2, 12)
    with b.dyed('ink', 0.0, 1):
        cap(b, spot, BALL * 1.03, frame, 0.6, tie, 2 if not far else 1, 10, 1.12)
    if not far:
        with b.dyed('white', 1.2, 1):
            cap(b, spot, BALL * 1.045, frame, 0.2, tie, 1, 7, 1, (0.2 * (1 if s * lat[0] > 0 else -1) * s, 0.3))
    cols, rounds = (7, 5) if not far else (5, 3)
    points = []
    for shell in (1.19, 1.02):
        for f in np.linspace(0, 1, rounds):
            phi = math.radians(165 + (46 - 165) * f)
            for lam in np.radians(np.linspace(-86, 86, cols)):
                points.append(spot + (lat * math.sin(lam) + (out * math.cos(phi) + up * math.sin(phi)) * math.cos(lam)) * BALL * shell)
    faces = []
    for i in range(rounds - 1):
        for j in range(cols - 1):
            a, c = i * cols + j, (i + 1) * cols + j
            faces += [(a, c, c + 1), (a, c + 1, a + 1)]
    rim, inside = (rounds - 1) * cols, (2 * rounds - 1) * cols
    for j in range(cols - 1):
        faces += [(rim + j, inside + j, inside + j + 1), (rim + j, inside + j + 1, rim + j + 1)]
    with b.dyed(lambda p, n_: np.broadcast_to(FUR * 1.12, p.shape)):
        piece = b.add(points, faces, 'fur', f'lid{tag}{n}')
        mid = piece.points[piece.faces[0]].mean(0) - b.stool.put([spot])[0]
        tri = piece.points[piece.faces[0]]
        if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ mid < 0:
            piece.faces, piece.normals = piece.faces[:, ::-1], -piece.normals
    with b.dyed(lambda p, n_: blend(FUR * 1.05, BACK, smooth(0.2, 0.9, n_[:, 1]))):
        path = [(0.1, 0.5, -1.2), (0.26, 0.6, -1.3), (0.48, 0.7, -1.28), (0.68, 0.68, -1.08), (0.8, 0.56, -0.86)]
        b.cord(flow(np.array(path) * (s, 1, 1), 6 if not far else 4), np.interp(np.linspace(0, 1, 6 if not far else 4), [0, 0.3, 0.7, 1], [0.08, 0.17, 0.17, 0.06]), 'fur', f'brow{tag}{n}', n=6, far=4, caps=(True, True), flat=0.8)


def ear(b, tag, s, n):
    far = b.level > 0
    up = tag == 'M' and s < 0
    path, wides = EARS['up' if up else 'flop']
    count = 8 if not far else 5
    path = flow(np.array(path) * (s, 1, 1), count)
    t = np.linspace(0, 1, count)
    wides = np.interp(t, np.linspace(0, 1, len(wides)), wides)
    way = unit(np.gradient(path, axis=0))
    across = np.array((0.25 * s, 0, -1.0)) if not up else np.array((1.0 * s, -0.2, -0.35))
    rings, inner = [], []
    n_ = 6 if not far else 5
    angle = np.linspace(0, math.tau, n_, endpoint=False)
    for i in range(count):
        flat = unit(across - way[i] * (across @ way[i]))
        out = np.cross(way[i], flat)
        out = out if (out[1] if not up else -out[2]) > 0 else -out
        rings.append(path[i] + np.cos(angle)[:, None] * flat * wides[i] + np.sin(angle)[:, None] * out * (0.075 + 0.05 * wides[i]))
        inner.append(np.sin(angle) * (1 if up else -1))
    with b.dyed(lambda p, n__: np.broadcast_to(BACK * 1.05, p.shape)):
        piece = b.loft(np.array(rings), 'fur', ('head' + tag, f'earA{tag}{n}', f'earB{tag}{n}'), np.interp(t, [0, 0.2, 0.5, 0.72, 1], [0, 1, 1.5, 2, 2]), (False, True))
    inner = np.append(np.concatenate(inner), 0) if len(piece.points) > count * n_ else np.concatenate(inner)
    piece.tone = blend(piece.tone, hexed('#a8507c'), smooth(0.5, 0.85, inner) * np.append(np.repeat(smooth(1.0, 0.8, t) * smooth(0.0, 0.2, t), n_), [0] * (len(piece.points) - count * n_)))


def neckband(b, tag, seat):
    far = b.level > 0
    spot, axis, r, hang = collar(tag)
    tie = 'neckB' + tag
    with b.dyed('band' + tag, 0.12):
        b.ring(spot, r + 0.02, 0.15, 'fur', tie, 16 if not far else 10, 4 if not far else 3, axis, (1.0, 1.0))
    side = unit(np.cross(axis, (0, 1, 0)))
    ahead = np.cross(side, axis)
    if not far:
        with b.dyed('stud', 0.25):
            for k in range(8):
                a = (k + 0.5) / 8 * math.tau
                out = side * math.cos(a) + ahead * math.sin(a)
                b.cord([spot + out * (r + 0.1), spot + out * (r + 0.34)], [0.115, 0.012], 'fur', tie, n=4, caps=(False, False))
    plate = Seat(hang, *(0, 0, 0))
    plate.turn = seat.turn
    with b.on(plate):
        with b.dyed('ring', 0.1):
            b.ring((0, -0.05, -0.02), 0.13, 0.04, 'fur', 'tag' + tag, 9, 3, (0, 0, 1))
        text, faces, wide = word(NAMES[tag])
        size = min(0.98 / wide, 0.29)
        lobes, half, tall = 0.24, 0.56, 0.2
        rim = []
        for cx, cy, a0, a1 in ((half, tall, -60, 170), (-half, tall, 10, 240), (-half, -tall, 120, 350), (half, -tall, -170, 60)):
            for a in np.radians(np.linspace(a0, a1, 7 if not far else 4)):
                rim.append((cx + math.cos(a) * lobes, cy + math.sin(a) * lobes))
        rim = np.array(rim)
        count = len(rim)
        middle = np.array((0, -0.56, -0.06))
        front = np.column_stack([rim, np.full(count, -0.05)]) + middle
        back = np.column_stack([rim, np.full(count, 0.05)]) + middle
        points = np.vstack([front, back, [middle + (0, 0, -0.05)], [middle + (0, 0, 0.05)]])
        shell = []
        for j in range(count):
            k = (j + 1) % count
            shell += [(2 * count, k, j), (2 * count + 1, count + j, count + k), (j, k, count + k), (j, count + k, count + j)]
        with b.dyed('plate', 0.16):
            piece = b.add(points, shell, 'fur', 'tag' + tag)
        with b.dyed('text'):
            flat = np.column_stack([-text[:, 0] * size, text[:, 1] * size, np.full(len(text), -0.065)]) + middle
            letters = b.add(flat, faces, 'fur', 'tag' + tag)
            normal = seat.way((0, 0, -1))
            tri = letters.points[letters.faces]
            wrong = (np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]) @ normal) < 0
            letters.faces[wrong] = letters.faces[wrong][:, ::-1]
            letters.normals = np.broadcast_to(normal, letters.points.shape).copy()
