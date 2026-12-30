import math
import numpy as np
from dragons_shape import at, flow
from life_shape import unit

S = 8.2
GAIN = 6.0
EASE = 0.02
SHOULDER, ELBOW, WRIST = (np.array(p) for p in ((1.15, 1.35, -1.75), (4.65, 1.95, -0.45), (9.3, 2.2, -3.0)))
UPPER = [(0.5, 0.95, -1.7), (1.6, 1.42, -1.7), (3.1, 1.72, -1.12), (4.65, 1.95, -0.45)]
FINGERS = [
    [WRIST, (11.9, 2.36, -3.45), (14.9, 2.22, -3.1), (17.7, 1.85, -1.3), (19.6, 1.2, 2.0)],
    [WRIST, (11.4, 2.3, -1.1), (13.6, 2.12, 1.2), (15.5, 1.7, 3.9), (16.7, 1.05, 6.8)],
    [WRIST, (10.2, 2.3, -0.2), (11.35, 2.1, 2.5), (12.2, 1.7, 5.3), (12.7, 1.05, 8.2)],
    [WRIST, (9.1, 2.25, -0.3), (8.95, 2.05, 2.3), (8.6, 1.7, 4.95), (8.1, 1.05, 7.5)]
]
FLANK = [(1.5, 1.05, -1.8), (1.62, 0.65, -0.7), (1.2, 0.5, 0.8), (1.02, 0.45, 2.3), (0.86, 0.34, 3.9)]
FRONT = [(1.45, 1.6, -3.0), (2.9, 1.86, -2.5), (5.6, 2.14, -1.95), (9.1, 2.3, -3.3)]
ARM = [('wing1', None, SHOULDER, ELBOW), ('wing2', 'wing1', ELBOW, WRIST)]
for i, (first, second) in enumerate((('wing3', 'wing4'), ('fin2', 'ray2'), ('fin3', 'ray3'), ('fin4', 'ray4'))):
    ARM += [(first, 'wing2', WRIST, np.array(FINGERS[i][2])), (second, first, np.array(FINGERS[i][2]), np.array(FINGERS[i][4]))]
BONES = [(name + '?', (parent or 'chest') + ('?' if parent else ''), *root) for name, parent, root, tip in ARM]
TIES = [('wing3', 'wing4'), ('fin2', 'ray2'), ('fin3', 'ray3'), ('fin4', 'ray4')]
ALONG = unit(WRIST - ELBOW)
ARMED = (11, 10)
DORSAL = unit(np.array((0, 1.0, 0)) - ALONG * ALONG[1])
AHEAD = np.cross(DORSAL, ALONG)

POSES = {
    'dive': (
        ((0.74, 0.14, 0.66), (0, 1, 0)), ((0.6, 0.05, -0.8), (0, 1, 0.05)),
        ((0.4, 0.0, 0.92), (0.1, 1, 0)), ((0.24, -0.08, 0.97), (0.15, 1, 0)),
        ((0.29, 0.0, 0.96), (0.1, 1, 0)), ((0.15, -0.09, 0.98), (0.15, 1, 0)),
        ((0.17, -0.02, 0.98), (0.1, 1, 0)), ((0.06, -0.1, 0.99), (0.1, 1, 0)),
        ((0.04, -0.04, 1.0), (0.1, 1, 0)), ((-0.04, -0.11, 0.99), (0.1, 1, 0))),
    'raise': (
        ((0.7, 0.64, 0.3), (-0.62, 0.7, 0.35)), ((0.55, 0.72, -0.42), (-0.6, 0.55, 0.58)),
        ((0.62, 0.77, 0.12), (-0.62, 0.42, 0.66)), ((0.86, 0.44, 0.24), (-0.52, 0.55, 0.66)),
        ((0.86, 0.38, 0.32), (-0.5, 0.45, 0.72)), ((0.93, -0.02, 0.36), (-0.4, 0.4, 0.8)),
        ((0.84, -0.1, 0.52), (-0.42, 0.45, 0.78)), ((0.76, -0.42, 0.5), (-0.3, 0.5, 0.8)),
        ((0.56, -0.5, 0.66), (-0.4, 0.5, 0.75)), ((0.42, -0.72, 0.55), (-0.2, 0.5, 0.8))),
    'flare': (
        ((0.82, 0.52, 0.1), (-0.45, 0.8, 0.3)), ((0.74, 0.4, -0.55), (-0.3, 0.8, 0.5)),
        ((0.93, 0.32, -0.16), (-0.25, 0.75, 0.6)), ((0.98, 0.1, 0.12), (-0.05, 0.8, 0.6)),
        ((0.84, -0.06, 0.52), (-0.2, 0.8, 0.55)), ((0.76, -0.3, 0.56), (0, 0.8, 0.6)),
        ((0.5, -0.32, 0.8), (-0.15, 0.85, 0.5)), ((0.4, -0.52, 0.74), (0, 0.8, 0.6)),
        ((0.08, -0.42, 0.9), (-0.1, 0.85, 0.5)), ((0.0, -0.6, 0.78), (0, 0.8, 0.6)))
}


def bundle(upper, lower, near, tail, up, wide=0.36, slim=0.07):
    near, tail, up = unit(near), unit(tail), np.asarray(up, float)
    long = [(float(np.linalg.norm(np.array(f[2]) - WRIST)), float(np.linalg.norm(np.array(f[4]) - np.array(f[2])))) for f in FINGERS]
    knee = near * long[0][0]
    rise = unit(np.cross(near, up))
    out = [upper, lower]
    for i, (one, two) in enumerate(long):
        first = unit(near * one + rise * wide * i)
        far = one + two
        rest = far - long[0][0]
        goal = knee + tail * rest + rise * slim * i
        out += [(first, up), (unit(goal - first * one), up)]
    return tuple(out)


def bent(way, one, two, pole):
    far = min(float(np.linalg.norm(way)), (one + two) * 0.995)
    way, pole = unit(way), np.asarray(pole, float)
    along = (one ** 2 + far ** 2 - two ** 2) / (2 * far)
    return way * along + unit(pole - way * (way @ pole)) * math.sqrt(max(0, one ** 2 - along ** 2)), way * far


def fan(wrist, tips, pole=(0.25, -0.2, 1.0), up=(1, 0.14, 0.1), bulge=(0.35, 1.0, 0.1)):
    wrist = np.array(wrist, float)
    knee, whole = bent(wrist - SHOULDER, float(np.linalg.norm(ELBOW - SHOULDER)), float(np.linalg.norm(WRIST - ELBOW)), pole)
    out = [(unit(knee), (0.93, 0.1, -0.35)), (unit(whole - knee), (1, 0.14, 0.04))]
    for i, (row, tip) in enumerate(zip(FINGERS, tips)):
        first, second = np.array(row[2]) - WRIST, np.array(row[4]) - np.array(row[2])
        knee, whole = bent(np.array(tip, float) - wrist, float(np.linalg.norm(first)), float(np.linalg.norm(second)), np.broadcast_to(bulge, (4, 3))[i])
        out += [(unit(knee), up), (unit(whole - knee), up)]
    return tuple(out)


POSES['fold'] = fan((3.7, 5.4, -1.9), ((1.7, 1.65, 9.9), (2.45, 0.05, 9.1), (2.9, -1.15, 7.65), (3.05, -1.6, 5.9)))
POSES['nest'] = fan((3.5, 3.5, -2.6), ((2.1, 1.5, 9.7), (3.0, 0.35, 9.3), (3.6, -0.8, 8.0), (4.0, -1.7, 6.4)))
POSES['drape'] = fan((2.7, 1.4, -3.0), ((0.9, 0.1, 9.4), (2.3, -0.7, 9.2), (3.6, -1.15, 8.0), (4.4, -1.35, 6.2)), bulge=((0.1, 1, 0.1), (0.5, 0.8, 0.1), (0.9, 0.5, 0.1), (1, 0.25, 0.1)))
POSES['cloak'] = bundle(((0.87, 0.37, 0.18), (0.1, 0.7, -0.6)), ((0.17, -0.905, -0.39), (1, 0.12, 0.02)), (0.34, 0.33, 0.88), (0.2, 0.24, 0.95), (0.92, 0.05, -0.38), 0.46, 0.05)


def frame(way, up):
    way = unit(way)
    up = unit(np.asarray(up, float) - way * (np.asarray(up, float) @ way))
    return np.stack([way, up, np.cross(way, up)], 1)


def turned(name):
    out = {}
    for (bone, parent, root, tip), (way, up) in zip(ARM, POSES[name]):
        turn = frame(way, up) @ frame(tip - root, (0, 1, 0)).T
        held, moved = out[parent] if parent else (np.eye(3), np.zeros(3))
        out[bone] = (turn, held @ root + moved - turn @ root)
    return out


def quaternion(m):
    w = math.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    x = math.copysign(math.sqrt(max(0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2, m[2, 1] - m[1, 2])
    y = math.copysign(math.sqrt(max(0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2, m[0, 2] - m[2, 0])
    z = math.copysign(math.sqrt(max(0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2, m[1, 0] - m[0, 1])
    return x, y, z, w


def poses():
    out = {}
    for name in POSES:
        turns = turned(name)
        row = []
        for bone, parent, root, tip in ARM:
            held = turns[parent][0] if parent else np.eye(3)
            row += [round(v, 5) for v in quaternion(held.T @ turns[bone][0])]
        out[name] = row
    return out


def finger(i, t):
    path = np.array(FINGERS[i], float)
    q = np.vstack([2 * path[0] - path[1], path, 2 * path[-1] - path[-2]])
    v = np.clip(np.asarray(t, float), 0, 1) * (len(path) - 1)
    k = np.minimum(v.astype(int), len(path) - 2)
    f = (v - k)[..., None]
    a, b, c, d = q[k], q[k + 1], q[k + 2], q[k + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)


def carried(turns, bone, p):
    turn, move = turns[bone]
    return p @ turn.T + move


def gathered(turns, first, second, weight, p, goal):
    hold = lambda name: turns.get(name, (np.eye(3), np.zeros(3)))
    out = np.zeros_like(p)
    for i in range(len(p)):
        a, c = hold(first[i]), hold(second[i])
        m = weight[i] * a[0] + (1 - weight[i]) * c[0]
        out[i] = np.linalg.solve(m.T @ m + np.eye(3) * EASE, m.T @ (goal[i] - weight[i] * a[1] - (1 - weight[i]) * c[1] - m @ p[i]))
    return out


def lay(b, s, n, grid, first, second, weight, keep, goal=None, turns=None, gone=(), zones=('mark', 'soft')):
    rows, cols = grid.shape[:2]
    p = grid.reshape(-1, 3)
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols - 1), indexing='ij')
    a, c, d, e = i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j
    diagonal = np.linalg.norm(p[a] - p[d], axis=-1) <= np.linalg.norm(p[c] - p[e], axis=-1)
    faces = np.where(diagonal[..., None, None], np.stack([np.stack([a, c, d], -1), np.stack([a, d, e], -1)], 2), np.stack([np.stack([a, c, e], -1), np.stack([c, d, e], -1)], 2))
    whole = np.ones(faces.shape[:3], bool)
    for row, col, half in gone:
        whole[row, col, half] = False
    faces = faces[whole]
    tri = p[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    faces = faces[np.linalg.norm(flat, axis=1) > 1e-4]
    shift = np.zeros_like(p) if goal is None else gathered(turns, first, second, weight, p, goal.reshape(-1, 3))
    index = b.index
    named = lambda name: index[name + n] if name + n in index else index[name]
    pairs = np.array([[named(x), named(y)] for x, y in zip(first, second)])
    normal = np.zeros_like(p)
    flat = np.cross(p[faces[:, 1]] - p[faces[:, 0]], p[faces[:, 2]] - p[faces[:, 0]])
    flat *= np.sign(flat[:, 1:2] + 1e-12)
    for k in range(3):
        np.add.at(normal, faces[:, k], flat)
    normal = unit(normal)
    for up, zone in zip((1, -1), zones):
        spots = (p + normal * 0.02 * up) * (s, 1, 1)
        piece = b.add(spots / S, faces, zone if isinstance(zone, str) else np.full(len(faces), zone), 'chest')
        piece.joints, piece.weights = pairs.copy(), np.asarray(weight, float).copy()
        want = normal * (s, 1, 1) * up
        q = piece.points[piece.faces]
        out = (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) * want[piece.faces].mean(1)).sum(1) < 0
        piece.faces = np.where(out[:, None], piece.faces[:, ::-1], piece.faces)
        piece.normals = want.copy()
        piece.shut = shift * (s, 1, 1) / S / GAIN
        piece.keep = np.asarray(keep, float).ravel().copy()
    return np.abs(shift).max()


HOLES = {(1, 1): ((3, 7, 0), (3, 7, 1), (3, 8, 1)), (0, -1): ((4, 5, 0), (4, 5, 1), (5, 5, 0))}
TEARS = {(0, 1): ((8, 0.2),), (2, 1): ((5, 0.14),), (1, -1): ((8, 0.21),)}


def web(b, s, n, turns):
    far = b.level
    most = 0
    for i in range(3):
        across = np.array([0, 0.05, 0.13, 0.22, 0.31, 0.4, 0.5, 0.6, 0.69, 0.78, 0.87, 0.95, 1.0]) if not far else np.array([0, 0.2, 0.5, 0.8, 1.0])
        along = np.array([0.03, 0.17, 0.31, 0.45, 0.57, 0.69, 0.8, 0.91, 1.0]) if not far else np.array([0.04, 0.5, 1.0])
        bay = (4 * across * (1 - across)) ** 0.62
        reach = 0.985 - (0.34, 0.36, 0.37)[i] * bay
        if not far:
            rng = np.random.default_rng(17 * i + (5 if s > 0 else 9))
            fray = rng.uniform(0.2, 1.0, len(across)) * np.where(np.arange(len(across)) % 2, 0.02, 0.004)
            fray[[0, -1]] = 0
            reach -= fray
            for spot, deep in TEARS.get((i, s), ()):
                reach[spot] -= deep
        q, t = np.meshgrid(across, along)
        run = t * reach[None, :]
        one, two = finger(i, run), finger(i + 1, run)
        grid = one * (1 - q[..., None]) + two * q[..., None]
        belly = 4 * q * (1 - q)
        grid[..., 1] += 0.48 * belly * np.sin(np.minimum(1, run * 1.15) * math.pi) ** 0.8
        first = [TIES[i][int(v > 0.5)] for v in run.ravel()]
        second = [TIES[i + 1][int(v > 0.5)] for v in run.ravel()]
        weight = (1 - q).ravel()
        for k, (u, v) in enumerate(zip(q.ravel(), run.ravel())):
            if u in (0.0, 1.0):
                tie = TIES[i + int(u)]
                first[k], second[k], weight[k] = tie[0], tie[1], 1 - np.clip((v - 0.42) / 0.16, 0, 1)
        keep = np.minimum(0.7 * belly, 0.7) * np.clip(t * 2.2, 0, 1)
        keep[-1] = np.where((across > 0) & (across < 1), 1.0, 0.72)
        late = t * (0.985 - 0.13 * bay - 0.4 * (0.985 - (0.34, 0.36, 0.37)[i] * bay - reach))[None, :]
        fold = lambda k: np.where((late <= 0.5)[..., None], carried(turns, TIES[k][0], finger(k, late)), carried(turns, TIES[k][1], finger(k, late)))
        goal = fold(i) * (1 - q[..., None]) + fold(i + 1) * q[..., None]
        hang = belly * np.clip(late / 0.42, 0, 1) ** 1.2 * (1 - 0.45 * np.clip((late - 0.6) / 0.4, 0, 1))
        wave = np.sin(late * 13 + i * 1.7)
        drop = np.array(((-0.8, -0.2, 0), (-0.66, -0.25, 0), (-0.52, -0.25, 0))[i])
        goal += (drop * (1 + 0.22 * wave)[..., None] + np.array((0.16, 0, 0)) * wave[..., None]) * hang[..., None]
        most = max(most, lay(b, s, n, grid, first, second, weight, keep, goal, turns, () if far else HOLES.get((i, s), ())))
    return most


def coons(top, low, one, two, q, t):
    corner = (1 - q) * (1 - t) * top[0] + q * (1 - t) * top[-1] + (1 - q) * t * low[0] + q * t * low[-1]
    return (1 - t) * top[None] + t * low[None] + (1 - q) * one[:, None] + q * two[:, None] - corner


def sail(b, s, n, turns):
    far = b.level
    across = np.array([0, 0.06, 0.15, 0.25, 0.34, 0.43, 0.52, 0.61, 0.7, 0.79, 0.88, 0.95, 1.0]) if not far else np.array([0, 0.25, 0.52, 0.76, 1.0])
    along = np.array([0, 0.13, 0.27, 0.41, 0.55, 0.68, 0.8, 0.91, 1.0]) if not far else np.array([0, 0.45, 1.0])
    q, t = np.meshgrid(across, along)
    bay = (4 * across * (1 - across)) ** 0.62
    bend = 0.52
    arm = lambda a, c, d: np.where((across < bend)[:, None], a + (c - a) * np.clip(across / bend, 0, 1)[:, None], c + (d - c) * np.clip((across - bend) / (1 - bend), 0, 1)[:, None])
    flank = flow(FLANK, 41)[np.round(along * 40).astype(int)]
    tip, hip = finger(3, 0.985), flank[-1]
    hem = tip + (hip - tip) * across[:, None]
    deep = 0.36 * bay
    if not far:
        rng = np.random.default_rng(3 if s > 0 else 8)
        deep = deep + rng.uniform(0.2, 1.0, len(across)) * np.where(np.arange(len(across)) % 2, 0.024, 0.005) * (bay > 0)
    hem = hem + (ELBOW + (0.7, 0, 0.9) - hem) * deep[:, None]
    grid = coons(arm(WRIST, ELBOW, flank[0]), hem, finger(3, along * 0.985), flank, q[..., None], t[..., None])
    grid[..., 1] += 0.38 * np.sin(q * math.pi) * np.sin(np.minimum(1, t * 1.1) * math.pi) ** 0.8
    first, second, weight = [], [], []
    for u, v, z in zip(q.ravel(), t.ravel(), grid[..., 2].ravel()):
        trunk = 'chest' if z < -0.5 else 'body' if z < 1.0 else 'hips'
        hand = 'fin4' if v * 0.985 <= 0.5 else 'ray4'
        held = min(1, v / 0.22)
        if u < 0.3:
            pair = (hand, 'wing2', (1 - u / 0.3) * (held if u else 1))
            if u == 0:
                pair = ('fin4', 'ray4', 1 - np.clip((v * 0.985 - 0.42) / 0.16, 0, 1))
        elif u < 0.66:
            share = 1 - (u - 0.3) / 0.36
            pair = ('wing2', 'wing1', share * held + (1.0 if u < bend else 0.0) * (1 - held))
        else:
            share = 1 - (u - 0.66) / 0.34
            pair = ('wing1', trunk, share if u == 1 else share * held + (1 - held) * min(1, share * 2.5))
        first.append(pair[0]), second.append(pair[1]), weight.append(pair[2])
    keep = np.minimum(0.7, 0.7 * np.sin(q * math.pi) ** 0.8 * np.clip(t * 1.8, 0, 1))
    keep[-1] = np.where((across > 0) & (across < 1), 1.0, 0.72)
    elbow, wrist = carried(turns, 'wing1', ELBOW), carried(turns, 'wing2', WRIST)
    hand = np.array([carried(turns, 'fin4' if v * 0.985 <= 0.5 else 'ray4', finger(3, v * 0.985)) for v in along])
    low = hand[-1] + (hip - hand[-1]) * across[:, None] + np.array((-0.1, 0.75, -1.9)) * bay[:, None]
    goal = coons(arm(wrist, elbow, flank[0]), low, hand, flank, q[..., None], t[..., None])
    goal += np.array((-0.2, -0.3, 0)) * (np.sin(q * math.pi) * np.sin(t * math.pi))[..., None]
    return lay(b, s, n, grid, first, second, np.array(weight), keep, goal, turns, (), ARMED)


def fore(b, s, n, turns):
    far = b.level
    across = np.linspace(0, 1, 11 if not far else 4)
    along = np.array([0, 0.5, 1.0]) if not far else np.array([0, 1.0])
    q, t = np.meshgrid(across, along)
    front = flow(FRONT, len(across))
    root = np.array((1.2, 1.4, -1.95))
    long = np.where((across < 0.45)[:, None], root + (ELBOW - root) * (across / 0.45)[:, None], ELBOW + (WRIST - ELBOW) * ((across - 0.45) / 0.55)[:, None])
    grid = long[None] * (1 - t[..., None]) + front[None] * t[..., None]
    grid[..., 1] += 0.14 * np.sin(t * math.pi) * np.sin(q * math.pi)
    first, second, weight = [], [], []
    for u, v in zip(q.ravel(), t.ravel()):
        if u < 0.2:
            pair = ('wing1', 'chest', u / 0.2 if v else min(1, u / 0.1))
        else:
            pair = ('wing2', 'wing1', np.clip((u - 0.28) / 0.34, 0, 1) if v else float(u >= 0.45))
        first.append(pair[0]), second.append(pair[1]), weight.append(pair[2])
    keep = np.full(q.shape, 0.2)
    keep[-1] = 0.86
    line = lambda u: carried(turns, 'wing1', root + (ELBOW - root) * u / 0.45) if u < 0.45 else carried(turns, 'wing2', ELBOW + (WRIST - ELBOW) * (u - 0.45) / 0.55)
    goal = np.array([[line(u) + np.array((-0.12, 0.05 + 0.24 * v, 0)) for u in across] for v in along])
    return lay(b, s, n, grid, first, second, np.array(weight), keep, goal, turns, (), ARMED)


def hand(a, ahead, up=0.0):
    return WRIST + ALONG * a + AHEAD * ahead + DORSAL * up


def bones(b, s, n):
    far = b.level
    t = np.linspace(0, 1, 11 if not far else 4)
    path = [ELBOW + (WRIST - ELBOW) * v + np.array((0, 0.07, -0.12)) * math.sin(v * math.pi) for v in t]
    thick = np.interp(t, [0, 0.08, 0.25, 0.5, 0.8, 0.94, 1.0], [0.5, 0.63, 0.65, 0.5, 0.38, 0.42, 0.44])
    b.cord([at(s, *p) / S for p in path], thick / S, 'fur', (f'wing1{n}', f'wing2{n}', f'wing3{n}'), np.interp(t, [0, 0.12, 0.92, 1], [0.6, 1, 1, 1.2]), n=12 if not far else 6, far=6, flat=0.86, caps=(True, True))
    if not far:
        for lift, back_, r in ((0.3, 0.26, 0.17), (-0.18, -0.3, 0.2)):
            line = flow([ELBOW + ALONG * a + DORSAL * lift * k - AHEAD * back_ * k for a, k in ((0.1, 0.7), (1.4, 1.05), (2.9, 0.75), (4.3, 0.4))], 8)
            b.cord([at(s, *p) / S for p in line], np.array([0.1, 0.9, 1.15, 1.1, 0.9, 0.6, 0.42, 0.2]) * r / S, 'fur', f'wing2{n}', n=6)
    b.bead(at(s, *(WRIST + (-0.03, 0.03, -0.02))) / S, 0.44 / S, 'fur', f'wing2{n}', 8, 5, (1.2, 0.82, 1.0))
    spur = [ELBOW + v for v in ((-0.05, 0.1, 0.1), (-0.1, 0.24, 0.62), (-0.12, 0.5, 1.1), (-0.1, 0.92, 1.5))]
    b.cord([at(s, *p) / S for p in flow(spur, 5 if not far else 3)], np.interp(np.linspace(0, 1, 5 if not far else 3), [0, 0.5, 1], [0.3, 0.19, 0.015]) / S, 'horn', f'wing2{n}', n=6)
    for line, r in (([hand(-0.62, 0.16, 0.02), hand(-0.12, 0.62, 0.1), hand(0.32, 1.18, 0.07), hand(0.92, 1.5, -0.02), hand(1.6, 1.42, -0.08)], 0.44), ([hand(-0.05, 0.02, -0.22), hand(0.42, 0.5, -0.34), hand(0.88, 0.76, -0.37), hand(1.36, 0.74, -0.34)], 0.32)):
        if far and r < 0.3:
            continue
        count = 8 if not far else 4
        b.cord([at(s, *p) / S for p in flow(line, count)], np.interp(np.linspace(0, 1, count), [0, 0.16, 0.4, 0.72, 1], [0.86, 1.0, 0.72, 0.38, 0.03]) * r / S, 'horn', f'wing2{n}', n=7, far=4)
    for i, (first, second) in enumerate(TIES):
        t = np.linspace(0, 1, 13 if not far else 4)
        path = finger(i, t) + np.array((0, 0.03, 0))
        big = (1.3, 1.02, 1.0, 1.08)[i]
        thick = np.interp(t, [0, 0.1, 0.3, 0.45, 0.5, 0.56, 0.8, 1.0], [0.34, 0.27, 0.195, 0.2, 0.25, 0.185, 0.125, 0.015]) * big * (1 if not far else 1.25)
        b.cord([at(s, *p) / S for p in path], thick / S, 'fur', (first + n, second + n), np.clip((t - 0.42) / 0.16, 0, 1), n=7 if i == 0 else 6, far=3)


def wings(b, s, n):
    turns = turned('fold')
    most = [web(b, s, n, turns), sail(b, s, n, turns), fore(b, s, n, turns)]
    bones(b, s, n)
    if s > 0 and not b.level:
        print('dobra', [round(float(v), 2) for v in most], 'limite', round(127 / 560 * GAIN * S, 2))
