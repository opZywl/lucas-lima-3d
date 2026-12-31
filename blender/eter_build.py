import gzip
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eter_stag as stag
from eter_shape import ball, eased, flow, nets, seated, smoothed, spun, thinned, tube, unit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'ether')
SPAN = 48.0
FLIP = np.array((-1.0, 1, 1))

curve = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
root = lambda text: np.array([math.sqrt(curve(int(text[i:i + 2], 16) / 255)) for i in (1, 3, 5)])


class Beast:
    def __init__(self, bones):
        self.bones = bones
        self.index = {row[0]: i for i, row in enumerate(bones)}
        self.rows = []
        self.faces = []
        self.count = 0

    def add(self, points, faces, normals=None, *, first, second=None, share=1.0, tone='#ffffff', kind=0.0, glow=0.0, loose=0.0, swell=0.0, seed=0.0, lift=0.0):
        n = len(points)
        wide = lambda v, size=None: np.broadcast_to(np.asarray(v, float), (n,) if size is None else (n, size)).copy()
        ids = lambda v: np.full(n, self.index[v]) if isinstance(v, str) else np.asarray(v, int)
        a = ids(first)
        b = a if second is None else ids(second)
        normals = smoothed(points, faces) if normals is None else normals
        dye = wide(root(tone), 3) if isinstance(tone, str) else wide(tone, 3)
        self.rows.append(np.column_stack([points, normals, a, b, wide(share), wide(seed), dye, wide(kind), wide(glow), wide(loose), wide(swell), wide(lift)]))
        self.faces.append(np.asarray(faces, int) + self.count)
        self.count += n

    def packed(self):
        rows, faces = np.concatenate(self.rows), np.concatenate(self.faces)
        key = np.round(rows * 4096).astype(np.int64)
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        faces = back.reshape(-1)[faces]
        faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
        seen, start = np.unique(faces.ravel(), return_index=True)
        order = seen[np.argsort(start)]
        place = np.full(len(first), -1)
        place[order] = np.arange(len(order))
        return rows[first][order], place[faces]


def sheathed(points, faces, joints, reach, near, rounds, sharp=5.0):
    names = list(reach)
    raw = np.zeros((len(points), len(names)))
    for i, name in enumerate(names):
        for a, b, r in reach[name]:
            a, b = np.asarray(a, float), np.asarray(b, float)
            way = b - a
            t = np.clip(((points - a) @ way) / max(way @ way, 1e-9), 0, 1)
            away = np.linalg.norm(points - a - t[:, None] * way, axis=1) / r
            if name[-1] in 'RL' and len(name) > 3:
                side = 1 if name[-1] == 'R' else -1
                away = np.where(points[:, 0] * side < 0.02, 9.0, away)
            raw[:, i] = np.maximum(raw[:, i], 1 / np.maximum(away, 0.05) ** sharp)
    raw /= raw.sum(1, keepdims=True)
    raw = eased(raw, faces, rounds)
    first = raw.argmax(1)
    pair = np.zeros((len(names), len(names)), bool)
    for a, b in near:
        pair[names.index(a), names.index(b)] = pair[names.index(b), names.index(a)] = True
    rest = np.where(pair[first], raw, 0)
    second = rest.argmax(1)
    row = np.arange(len(points))
    a, b = raw[row, first], rest[row, second]
    share = a / np.maximum(a + b, 1e-9)
    ids = np.array([joints[name] for name in names])
    return ids[first], ids[second], share


def reach_of(spot):
    j = spot
    nose = stag.up(0, 30.0, -18.2)
    out = {
        'hips': [(j['hips'] + (0, 0, 3.0), j['hips'] + (0, 0, -1.4), 3.0)],
        'loin': [(j['loin'] + (0, 0, 1.0), j['loin'] + (0, 0, -3.0), 2.9)],
        'chest': [(j['chest'], j['neck'] + (0, -0.8, 0.6), 4.2)],
        'neck': [(j['neck'] + (0, 0.2, -0.6), j['neck2'], 3.4)],
        'neck2': [(j['neck2'], j['neck3'], 2.6)],
        'neck3': [(j['neck3'], j['neck4'], 2.0)],
        'neck4': [(j['neck4'], j['head'] + (0, -0.6, 0), 1.7)],
        'head': [(j['head'] + (0, 0.4, 0), nose, 1.6)],
        'tail': [(j['tail'], j['tail2'], 1.0)],
    }
    for side in 'RL':
        out['arm' + side] = [(j['arm' + side] + (0, 1.6, 0.6), j['fore' + side], 1.55)]
        out['fore' + side] = [(j['fore' + side], j['shank' + side], 1.35)]
        out['shank' + side] = [(j['shank' + side], j['hoof' + side], 0.8)]
        out['hoof' + side] = [(j['hoof' + side], j['hoof' + side] * (1, 0, 1) + (0, 0.6, -0.8), 0.8)]
        out['thigh' + side] = [(j['thigh' + side] + (0, -0.6, 0), j['shin' + side], 2.0)]
        out['shin' + side] = [(j['shin' + side], j['hock' + side], 1.35)]
        out['hock' + side] = [(j['hock' + side], j['toe' + side], 0.85)]
        out['toe' + side] = [(j['toe' + side], j['toe' + side] * (1, 0, 1) + (0, 0.6, -0.8), 0.8)]
    near = [('hips', 'loin'), ('loin', 'chest'), ('chest', 'neck'), ('neck', 'neck2'), ('neck2', 'neck3'), ('neck3', 'neck4'), ('neck4', 'head'), ('hips', 'tail')]
    for side in 'RL':
        near += [('chest', 'arm' + side), ('arm' + side, 'fore' + side), ('fore' + side, 'shank' + side), ('shank' + side, 'hoof' + side), ('hips', 'thigh' + side), ('thigh' + side, 'shin' + side), ('shin' + side, 'hock' + side), ('hock' + side, 'toe' + side), ('neck', 'arm' + side)]
    return out, near


GOLD, IVORY = '#ffd98a', '#fff0cc'


def orb(b, kind, at, long, r, bone, fine):
    top = np.asarray(at, float)
    spot = top - (0, long, 0)
    n, m = (14, 9) if fine else (8, 5)
    if kind != 'moon':
        b.add(*tube(np.array([top, (top + spot) / 2, spot + (0, r * 0.9, 0)]), [0.07, 0.06, 0.06], 4 if fine else 3, False), first=bone, tone=GOLD, glow=0.5)
    points, faces = ball(spot, r, n, m, turn=spun(roll=0.35))
    local = (points - spot) / r
    if kind == 'moon':
        lit = np.clip((local[:, 0] * 0.8 - local[:, 2] * 0.6 + 0.3) * 6, 0, 1)[:, None]
        holes = np.zeros(len(points))
        tone = root('#fff3d0') * lit + root('#33408f') * (1 - lit)
        b.add(points, faces, local, first=bone, tone=tone, glow=0.12 + 0.88 * lit[:, 0])
        b.add(*tube(np.array([top, (top + spot) / 2 + (0, r * 0.4, 0), spot + (0, r, 0)]), [0.07, 0.07, 0.07], 4 if fine else 3, False), first='head', tone=GOLD, glow=0.5)
        return
    if kind == 'sun':
        b.add(points, faces, local, first=bone, tone='#ffc247', glow=0.75)
        count = 8
        for i in range(count):
            a = i / count * math.tau
            way = np.array((math.cos(a), math.sin(a), 0))
            side = np.array((-math.sin(a), math.cos(a), 0))
            p = np.array([spot + way * r * 1.12 + side * 0.24, spot + way * r * 1.12 - side * 0.24, spot + way * r * 1.75, spot + way * r * 1.12 + (0, 0, 0.16), spot + way * r * 1.12 - (0, 0, 0.16)])
            f = np.array([(0, 2, 3), (3, 2, 1), (1, 2, 4), (4, 2, 0)])
            flat = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
            f = np.where(((flat * (p[f].mean(1) - (spot + way * r * 1.3))).sum(1) < 0)[:, None], f[:, ::-1], f)
            b.add(p, f, first=bone, tone='#ff9d3c', glow=0.6)
        return
    if kind == 'comet':
        b.add(points, faces, local, first=bone, tone='#e6fff6', glow=0.85)
        for lift, wide, far, hue in ((0.0, 0.5, 4.2, '#7fffd0'), (0.22, 0.3, 3.2, '#b48cff'), (-0.2, 0.3, 3.0, '#8fd8ff')):
            path = flow([spot + (0, lift, 0), spot + (0, lift * 1.6 + 0.35, far * 0.5), spot + (0, lift * 2.4 + 0.2, far)], 5)
            b.add(*tube(path, np.linspace(wide, 0.03, 5), 6 if fine else 4), first=bone, tone=hue, glow=0.6)
        return
    if kind == 'giant':
        bands = [('#ffd9a8', -1.1), ('#ff9f7a', -0.52), ('#fff0c8', -0.2), ('#f2708c', 0.16), ('#ffc58a', 0.42), ('#ff9f7a', 0.74)]
        axis = local @ spun(roll=0.35)[:, 1]
        hue = np.array([root(next(name for name, low in reversed(bands) if v >= low)) for v in axis])
        b.add(points, faces, local, first=bone, tone=hue, glow=0.22)
        return
    if kind == 'ring':
        b.add(points, faces, local, first=bone, tone='#7fd4ff', glow=0.25)
        a = np.linspace(0, math.tau, 24 if fine else 14, endpoint=False)
        tilt = spun(roll=0.42, pitch=0.25)
        for low, high, hue in ((1.42, 1.78, '#ffd773'), (1.86, 2.16, '#f2a7ff')):
            rim = []
            for k, y in ((low, 0.03), (high, 0.03), (high, -0.03), (low, -0.03)):
                rim.append(np.stack([np.cos(a) * r * k, np.full(len(a), y * r), np.sin(a) * r * k], 1) @ tilt.T + spot)
            p = np.concatenate(rim)
            m_ = len(a)
            f = []
            for q in range(4):
                for j in range(m_):
                    A, B, C, D = q * m_ + j, q * m_ + (j + 1) % m_, ((q + 1) % 4) * m_ + (j + 1) % m_, ((q + 1) % 4) * m_ + j
                    f += [(A, B, C), (A, C, D)]
            f = np.array(f)
            core = np.repeat(np.stack([np.cos(a), np.zeros(m_), np.sin(a)], 1)[None], 4, 0).reshape(-1, 3) * r * (low + high) / 2 @ tilt.T + spot
            flat = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
            f = np.where(((flat * (p[f].mean(1) - core[f].mean(1))).sum(1) < 0)[:, None], f[:, ::-1], f)
            b.add(p, f, first=bone, tone=hue, glow=0.45)
        return
    if kind == 'home':
        wave = np.sin(local[:, 0] * 4.1 + 1.3) + np.sin(local[:, 1] * 5.2 + local[:, 2] * 3.1) + np.cos(local[:, 2] * 4.7 - 0.6)
        hue = np.where((wave > 0.75)[:, None], root('#6fdc6a'), root('#3d8bff'))
        hue = np.where((np.abs(local[:, 1]) > 0.86)[:, None], root('#ffffff'), hue)
        b.add(points, faces, local, first=bone, tone=hue, glow=0.22)
        return
    b.add(points, faces, local, first=bone, tone='#c07bff', glow=0.22)
    b.add(*ball(spot + (r * 1.75, r * 0.5, 0), r * 0.34, 8, 5), first=bone, tone='#fff0c8', glow=0.5)


LEAVES = [((2.4, 35.2, -16.6), 0.9), ((3.7, 38.6, -13.2), 0.8), ((6.9, 39.6, -11.0), 0.9), ((9.7, 39.9, -9.9), 0.85), ((5.6, 36.9, -8.2), 0.8), ((8.2, 37.0, -10.8), 0.7), ((11.9, 40.6, -13.0), 0.8), ((3.0, 35.8, -11.8), 0.7), ((11.2, 38.7, -11.9), 0.7)]


def leaf(at, long, way, wide=0.34):
    at, way = np.asarray(at, float), unit(way)
    side = unit(np.cross(way, (0.2, 0.3, 1.0)))
    front = np.cross(way, side)
    p = np.array([at, at + way * long * 0.45 + side * wide * long, at + way * long, at + way * long * 0.45 - side * wide * long, at + way * long * 0.42 + front * 0.12 * long, at + way * long * 0.42 - front * 0.12 * long])
    f = np.array([(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)])
    flat = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    f = np.where(((flat * (p[f].mean(1) - p.mean(0))).sum(1) < 0)[:, None], f[:, ::-1], f)
    return p, f


def bones_of():
    bones = stag.rig()
    index = {row[0]: i for i, row in enumerate(bones)}
    for kind, at, long, r in stag.WORLDS:
        name = 'world_' + kind
        parent = 'head' if at[0] == 0 else 'hornR' if at[0] > 0 else 'hornL'
        spot = np.asarray(at, float) - ((0, long, 0) if kind == 'moon' else (0, 0, 0))
        bones.append([name, index[parent], *[round(float(v), 4) for v in spot]])
    return bones


def make(body, fine):
    bones = bones_of()
    b = Beast(bones)
    spot = {row[0]: np.array(row[2:], float) for row in bones}
    points, faces, normals = body
    reach, near = reach_of(spot)
    first, second, share = sheathed(points, faces, b.index, reach, near, 5 if fine else 3)
    chest = np.exp(-(((points - (0, 18.6, -4.5)) / (4.5, 4.5, 5.5)) ** 2).sum(1)) * np.clip((points[:, 1] - 13.5) / 2, 0, 1)
    b.add(points, faces, normals, first=first, second=second, share=share, kind=1.0, swell=chest, tone='#24358a')
    tree = points
    for at, way, long, wide, curl in stag.LOCKS:
        for s in (1, -1) if at[0] else (1,):
            p, f, t = stag.lock(np.array(at, float), way, long, wide, curl, 7 if fine else 5, 5 if fine else 4)
            if s < 0:
                p, f = p * FLIP, f[:, ::-1]
            seat = np.argmin(((tree - np.array(at, float) * (s, 1, 1)) ** 2).sum(1))
            b.add(p, f, first=np.full(len(p), first[seat]), second=np.full(len(p), second[seat]), share=share[seat], kind=1.0, loose=t ** 1.6, seed=(at[1] * 0.37 + s * 0.2) % 1, tone='#2b3f8f')
    sides = ((1, 'R'), (-1, 'L'))
    for s, side in sides:
        turn = lambda m: m if s > 0 else (m[0] * FLIP, m[1][:, ::-1])
        for i, piece in enumerate(stag.antlers()):
            p, f = turn(piece)
            if not fine and i:
                path, r = stag.TINES[i - 1] if i <= len(stag.TINES) else (None, None)
                p, f = turn(tube(flow(path, 4), r * np.linspace(1, 0.18, 4) ** 0.8, 4)) if path else turn(ball((0.8, 33.0, -13.7), 1.0, 6, 3, (1, 0.5, 1)))
            elif not fine:
                p, f = turn(tube(flow(stag.BEAM, 8), np.interp(np.linspace(0, 1, 8), (0, 0.15, 0.5, 0.8, 1), (0.82, 0.7, 0.58, 0.38, 0.08)), 5))
            high = np.clip((p[:, 1] - 33) / 9, 0, 1)
            hue = root('#ffcb78') * (1 - high[:, None]) + root('#fff6de') * high[:, None]
            b.add(p, f, first='horn' + side, tone=hue, glow=0.34 + 0.4 * high ** 1.2)
        for at, size in stag_leaves(fine):
            way = np.array((at[0] * 0.04, 0.8, 0.25))
            b.add(*turn(leaf(at, size * 1.25, way)), first='horn' + side, tone='#7fffd0', glow=0.7, loose=0.15, seed=(at[0] * 0.31) % 1)
        p, f = turn(stag.ear())
        inner = np.clip(-smoothed(p, f)[:, 2] * 1.6 - 0.3, 0, 1)[:, None]
        b.add(p, f, first='ear' + side, kind=1.0, tone='#2b3f8f')
        for bone, (x, z) in zip(('hoof', 'toe'), stag.HOOVES):
            p, f = turn(stag.hoof(x, z, 14 if fine else 8))
            low = np.clip(1 - p[:, 1] / 2.1, 0, 1)[:, None]
            b.add(p, f, first=bone + side, tone=root('#8f7fe0') * (1 - low) + root(IVORY) * low, glow=0.08 + 0.6 * low[:, 0] ** 1.4)
        eye(b, s, side, fine)
    crown = np.array(stag.CROWN)
    chain = flow([crown * (-1, 1, 1), crown * (-0.5, 1, 1) - (0, 1.15, 0), crown * (0, 1, 1) - (0, 1.75, 0.25), crown * (0.5, 1, 1) - (0, 1.15, 0), crown], 13 if fine else 7)
    b.add(*tube(chain, np.full(len(chain), 0.075), 4 if fine else 3, False), first='head', tone=GOLD, glow=0.6)
    for kind, at, long, r in stag.WORLDS:
        orb(b, kind, at, long, r, 'world_' + kind, fine)
    return b


def stag_leaves(fine):
    return LEAVES if fine else LEAVES[::2]


def eye(b, s, side, fine):
    spot = stag.EYE * (s, 1, 1)
    out = unit(np.array((s * 1.0, 0.1, -0.42)))
    lat = unit(np.cross((0, 1.0, 0), out)) * s
    high = np.cross(out, lat) * s
    rows, n = (4, 14) if fine else (2, 8)
    points, uv = [spot + out * 0.36], [(0.0, 0.0)]
    a = np.linspace(0, math.tau, n, endpoint=False)
    for i in range(1, rows + 1):
        q = i / rows
        for w in a:
            u, v = math.cos(w) * q, math.sin(w) * q
            points.append(spot + lat * u * 1.05 + high * v * 0.86 + out * (0.36 * (1 - q * q) - 0.1 * q * q))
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
    tone = np.column_stack([uv * 0.5 + 0.5, np.full(len(uv), 1.0 if s > 0 else 0.0)])
    b.add(points, faces, np.broadcast_to(out, points.shape), first='head', tone=tone, kind=0.5, glow=0.0)


def pack(name, levels, bones, meta, span=SPAN):
    parts, blobs = [], []
    for rows, faces in levels:
        n = len(rows)
        place = np.zeros((n, 4), '<i2')
        place[:, :3] = np.round(np.clip(rows[:, :3] / span, -1, 1) * 32767)
        turn = np.zeros((n, 4), 'i1')
        turn[:, :3] = np.round(np.clip(rows[:, 3:6], -1, 1) * 127)
        skin = np.stack([rows[:, 6], rows[:, 7], np.round(np.clip(rows[:, 8], 0, 1) * 255), np.round(rows[:, 9] * 255)], 1).astype('u1')
        dye = np.round(np.clip(np.column_stack([rows[:, 10:13], rows[:, 14]]), 0, 1) * 255).astype('u1')
        coat = np.round(np.clip(rows[:, [13, 15, 16, 17]], 0, 1) * 255).astype('u1')
        assert n < 65536, n
        index = faces.astype('<u2').ravel()
        parts.append({'vertices': n, 'indices': len(index)})
        blobs += [place.tobytes(), turn.tobytes(), skin.tobytes(), dye.tobytes(), coat.tobytes(), index.tobytes()]
    head = json.dumps({'span': span, 'bones': bones, 'levels': parts, **meta}, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    raw = np.uint32(len(head)).tobytes() + head
    for blob in blobs:
        raw += blob + b'\0' * (-len(blob) % 4)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + '.bin'), 'wb') as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    print(name, [(p['vertices'], p['indices'] // 3) for p in parts], 'KB', os.path.getsize(os.path.join(OUT, name + '.bin')) // 1024)


def care(points):
    return np.where(points[:, 1] > 28.5, 5.0, 1.0) * np.where(points[:, 1] < 12, 1.6, 1.0)


def aetherion():
    start = time.time()
    f = stag.form()
    raw = nets(f, *stag.grid(0.36), 4)
    points, faces = raw[0], raw[1]
    points[np.abs(points[:, 0]) < 1e-3, 0] = 0
    print('molde', len(faces), round(time.time() - start, 1), 's', flush=True)
    levels = []
    for goal, fine in ((7600, True), (2700, False)):
        p, q = thinned(points, faces, goal, care)
        p, n = seated(f, p, q)
        flat = np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]])
        q = np.where(((flat * n[q].mean(1)).sum(1) < 0)[:, None], q[:, ::-1], q)
        b = make((p, q, n), fine)
        levels.append(b.packed())
        print('nivel', len(levels[-1][1]), 'triangulos', round(time.time() - start, 1), 's', flush=True)
    pack('stag', levels, bones_of(), {})
    return levels


if __name__ == '__main__':
    aetherion()
