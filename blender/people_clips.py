import json, math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people_rig import BONES, INDEX, PARENT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, 'assets-src', 'people')
OUT = os.path.join(ROOT, 'public', 'assets', 'people')
FLIP = np.diag([-1.0, 1.0, -1.0])
MAJOR = [INDEX[b] for b in BONES if not b.startswith(('thumb', 'index', 'fingers', 'toe'))]


def quat(m):
    m = np.asarray(m, 'f8')
    out = np.empty(m.shape[:-2] + (4,))
    k = np.stack([
        m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], m[..., 1, 1] - m[..., 0, 0] - m[..., 2, 2],
        m[..., 2, 2] - m[..., 0, 0] - m[..., 1, 1], m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1)
    best = np.argmax(k, -1)
    s = np.sqrt(np.maximum(1 + np.take_along_axis(k, best[..., None], -1)[..., 0], 1e-12)) / 2
    f = 0.25 / s
    a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]
    d, e, g = m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1]
    options = np.stack([
        np.stack([s, d * f, e * f, a * f], -1), np.stack([d * f, s, g * f, b * f], -1),
        np.stack([e * f, g * f, s, c * f], -1), np.stack([a * f, b * f, c * f, s], -1)], -2)
    out = np.take_along_axis(options, best[..., None, None], -2)[..., 0, :]
    return out / np.linalg.norm(out, axis=-1, keepdims=True)


def mat(q):
    x, y, z, w = np.moveaxis(np.asarray(q), -1, 0)
    return np.stack([
        np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1),
        np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1),
        np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def axis(direction, degrees):
    d = np.asarray(direction, 'f8') / np.linalg.norm(direction)
    a = math.radians(degrees)
    k = np.array([[0, -d[2], d[1]], [d[2], 0, -d[0]], [-d[1], d[0], 0]])
    return np.eye(3) + math.sin(a) * k + (1 - math.cos(a)) * k @ k


def blend(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    q = a * (1 - t) + b * t
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def load(name):
    z = np.load(os.path.join(BASE, 'clips', name + '.npz'))
    keep = [i for i in range(z['rot'].shape[1]) if i != 6] if z['rot'].shape[1] != len(BONES) else list(range(len(BONES)))
    rot = FLIP @ z['rot'][:, keep].astype('f8')
    hips = (z['pos'][:, keep[0]] - z['move'] * np.array([1, 0, 1])) @ FLIP
    step = (z['move'][-1] - z['move'][0]) @ FLIP
    return quat(rot), hips.astype('f8'), step, float(z['fps'])


def distance(q, hips, i, j):
    dot = np.abs((q[i][MAJOR] * q[j][MAJOR]).sum(-1)).clip(0, 1)
    a = 2 * np.arccos(dot)
    step = lambda k: np.abs((q[k][MAJOR] * q[min(k + 2, len(q) - 1)][MAJOR]).sum(-1)).clip(0, 1)
    drift = np.abs(np.arccos(step(i)) - np.arccos(step(j))) * 4
    return float((a ** 2).sum() + (drift ** 2).sum() + 30 * ((hips[i] - hips[j]) ** 2).sum())


def cut(q, hips, fps, first, last, short, long, fade=14):
    lo, hi = int(first * fps), min(int(last * fps), len(q) - 1)
    best = None
    for i in range(max(lo, fade), hi, 3):
        for j in range(i + int(short * fps), min(hi, i + int(long * fps)) + 1, 3):
            d = distance(q, hips, i, j)
            if best is None or d < best[0]:
                best = (d, i, j)
    _, i, j = best
    out, root = q[i:j].copy(), hips[i:j].copy()
    n = j - i
    for k in range(fade):
        t = (k + 1) / (fade + 1)
        t = t * t * (3 - 2 * t)
        out[n - fade + k] = blend(out[n - fade + k], q[i - fade + k], t)
        root[n - fade + k] = root[n - fade + k] * (1 - t) + hips[i - fade + k] * t
    return out, root, (round(i / fps, 2), round(j / fps, 2), round(best[0], 3))


def resample(q, hips, fps, rate, loop):
    n = len(q)
    span = n / fps if loop else (n - 1) / fps
    count = max(2, int(round(span * rate)) + (0 if loop else 1))
    at = np.arange(count) * (n / count if loop else (n - 1) / (count - 1))
    a = np.floor(at + 1e-9).astype(int)
    t = (at - a)[:, None, None]
    b = (a + 1) % n if loop else np.minimum(a + 1, n - 1)
    a = np.minimum(a, n - 1)
    return blend(q[a], q[b], t), hips[a] * (1 - t[:, 0]) + hips[b] * t[:, 0], count / span if loop else (count - 1) / span


def rig(name):
    z = np.load(os.path.join(BASE, 'bake', name, 'mesh.npz'))
    return dict(place=z['place'], turn=z['turn'], head=z['head'])


def frame(direction, hint):
    x = np.asarray(direction, 'f8') / np.linalg.norm(direction)
    y = np.asarray(hint, 'f8') - x * (x @ np.asarray(hint, 'f8'))
    y /= np.linalg.norm(y)
    return np.stack([x, y, np.cross(x, y)], -1)


class Body:
    def __init__(self, rig, rest):
        self.place, self.turn, self.rest = rig['place'], rig['turn'], mat(rest)
        self.r = [None] * len(BONES)
        self.p = np.zeros((len(BONES), 3))

    def at(self, bone):
        return self.p[INDEX[bone]]

    def offset(self, bone, parent):
        i, j = INDEX[bone], INDEX[parent]
        return self.r[j] @ self.turn[j].T @ (self.place[i] - self.place[j])

    def put(self, bone, rotation, position=None):
        i = INDEX[bone]
        self.r[i] = rotation
        self.p[i] = position if position is not None else self.at(PARENT[bone]) + self.offset(bone, PARENT[bone])

    def tilt(self, bone, world, position=None):
        self.put(bone, world @ self.turn[INDEX[bone]], position)

    def aim(self, bone, direction, hint, rest_direction, rest_hint):
        i = INDEX[bone]
        self.put(bone, frame(direction, hint) @ frame(rest_direction, rest_hint).T @ self.turn[i])

    def limb(self, upper, lower, end, target, pole):
        base = self.at(PARENT[upper]) + self.offset(upper, PARENT[upper])
        i, j, k = INDEX[upper], INDEX[lower], INDEX[end]
        a, b = np.linalg.norm(self.place[j] - self.place[i]), np.linalg.norm(self.place[k] - self.place[j])
        reach = np.asarray(target, 'f8') - base
        d = min(np.linalg.norm(reach), (a + b) * 0.998)
        reach = reach / np.linalg.norm(reach)
        cosine = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1)
        side = np.asarray(pole, 'f8') - reach * (reach @ np.asarray(pole, 'f8'))
        side /= np.linalg.norm(side)
        middle = base + reach * a * cosine + side * a * math.sqrt(1 - cosine ** 2)
        tip = base + reach * d
        up, low = self.place[j] - self.place[i], self.place[k] - self.place[j]
        bend = low - up * (low @ up) / (up @ up)
        leg = upper.startswith('thigh')
        rest_hint = np.array([(-0.12 if upper[-1] == 'L' else 0.12), 0, -1.0]) if leg else -bend
        self.aim(upper, middle - base, side, up, rest_hint)
        self.aim(lower, tip - middle, side, low, rest_hint)
        return tip

    def hand(self, side, direction, palm):
        i = INDEX['hand' + side]
        rest = self.place[INDEX['fingers' + side]] - self.place[i]
        self.aim('hand' + side, direction, palm, rest, self.turn[i][:, 1])
        for bone in BONES:
            if bone.endswith(side) and bone.startswith(('thumb', 'index', 'fingers')):
                j = INDEX[bone]
                self.put(bone, self.r[i] @ self.rest[i].T @ self.rest[j])

    def foot(self, side, forward, up=(0, 1, 0)):
        i, j = INDEX['foot' + side], INDEX['toe' + side]
        rest = self.place[j] - self.place[i]
        rest = np.array([rest[0], 0, rest[2]])
        world = frame(forward, up) @ frame(rest, (0, 1, 0)).T
        self.put('foot' + side, world @ self.turn[i])
        self.put('toe' + side, world @ self.turn[j])

    def spine(self, *angles):
        for bone, world in zip(('spine', 'spine1', 'chest', 'neck', 'head'), angles):
            self.tilt(bone, world)
        for side in 'LR':
            self.tilt('clavicle' + side, angles[2])

    def result(self):
        return quat(np.stack(self.r)), self.at('hips').copy()


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def sit_knees(rig, rest, frames=72):
    out = []
    for f in range(frames):
        w = 2 * math.pi * f / frames
        breath, look = math.sin(2 * w), 13 * math.sin(w) + 5 * math.sin(2 * w + 1)
        b = Body(rig, rest)
        b.tilt('hips', axis(X, 24), (0, 0.135, 0))
        b.spine(axis(X, 14), axis(X, -2 + 0.6 * breath), axis(X, -14 + 1.2 * breath), axis(X, -16), axis(Y, look) @ axis(X, -8 + 3 * math.sin(w + 2)))
        for side, s in (('L', -1), ('R', 1)):
            b.limb('thigh' + side, 'calf' + side, 'foot' + side, (s * 0.15, rig['place'][INDEX['foot' + side], 1], -0.44), (s * 0.18, 1, -0.3))
            b.foot(side, (s * 0.16, 0, -1))
            sway = 0.006 * math.sin(w + s)
            b.limb('arm' + side, 'fore' + side, 'hand' + side, (s * 0.07, 0.47 + sway, -0.44), (s * 1, -0.55, 0.35))
            b.hand(side, (-s * 0.35, -0.75, -0.45), (-s * 0.8, 0.1, 0.6))
        out.append(b.result())
    return np.stack([o[0] for o in out]), np.stack([o[1] for o in out])


def sit_lean(rig, rest, frames=72):
    out = []
    for f in range(frames):
        w = 2 * math.pi * f / frames
        breath, look = math.sin(2 * w), 16 * math.sin(w + 0.5) + 5 * math.sin(3 * w)
        b = Body(rig, rest)
        b.tilt('hips', axis(X, 30), (0, 0.125, 0))
        b.spine(axis(X, 30), axis(X, 25 + 0.5 * breath), axis(X, 17 + 1.1 * breath), axis(X, 2), axis(Y, look) @ axis(X, -3 + 2 * math.sin(w)))
        for side, s in (('L', -1), ('R', 1)):
            up = 0.1 if side == 'R' else 0.0
            b.limb('thigh' + side, 'calf' + side, 'foot' + side, (s * 0.075, 0.075 + up * 0.2, -0.76 + up), (s * 0.15, 1, 0))
            b.foot(side, (s * 0.3, 0.86, -0.5 + up), (0, 0.55, 0.85))
            b.limb('arm' + side, 'fore' + side, 'hand' + side, (s * 0.31, 0.055, 0.34), (s * 0.8, 0.1, 0.7))
            b.hand(side, (s * 0.75, -0.12, 0.6), (0, -1, 0))
        out.append(b.result())
    return np.stack([o[0] for o in out]), np.stack([o[1] for o in out])


def lie(rig, rest, frames=60):
    out = []
    head = rig['place'][INDEX['head'], 1] - rig['place'][INDEX['hips'], 1]
    for f in range(frames):
        w = 2 * math.pi * f / frames
        breath = math.sin(w)
        b = Body(rig, rest)
        b.tilt('hips', axis(X, 90), (0, 0.112, 0))
        b.spine(axis(X, 89 + 0.4 * breath), axis(X, 87 + 0.8 * breath), axis(X, 87 + 0.4 * breath), axis(X, 74), axis(Y, 7) @ axis(X, 71))
        b.limb('thighL', 'calfL', 'footL', (-0.13, 0.075, -0.83), (-0.5, 1, 0))
        b.foot('L', (-0.45, 0.86, -0.25), (0.1, 0.25, 0.95))
        b.limb('thighR', 'calfR', 'footR', (0.17, rig['place'][INDEX['footR'], 1], -0.41), (0.12, 1, -0.2))
        b.foot('R', (0.2, 0, -1))
        b.limb('armL', 'foreL', 'handL', (-0.1, 0.075, head + 0.13), (-1, -0.12, 0.15))
        b.hand('L', (0.95, 0.1, 0.1), (0, 1, -0.1))
        b.limb('armR', 'foreR', 'handR', (0.09, 0.232 + 0.004 * breath, 0.2), (1, -0.62, 0.05))
        b.hand('R', (-0.95, 0.05, -0.25), (0, -1, 0))
        out.append(b.result())
    return np.stack([o[0] for o in out]), np.stack([o[1] for o in out])


def ease(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def skate(rig, rest, frames=66):
    out = []
    tall = rig['place'][INDEX['hips'], 1]
    ankle = rig['place'][INDEX['footL'], 1]
    for f in range(frames):
        s = f / frames
        w = 2 * math.pi * s
        b = Body(rig, rest)
        side = -math.cos(w - 0.5)
        b.tilt('hips', axis(Y, 7 * math.sin(w)) @ axis(Z, -3.5 * side) @ axis(X, -14), (0.065 * side, tall * 0.9 + 0.016 * math.cos(2 * w - 1), 0.02))
        turn = axis(Y, -9 * math.sin(w))
        b.spine(axis(X, -19), turn @ axis(X, -22), turn @ axis(X, -21), axis(X, -10), axis(Y, 3 * math.sin(w)) @ axis(X, -4))
        for name, m, phase in (('L', -1, s), ('R', 1, (s + 0.5) % 1)):
            push = ease(0.36, 0.6, phase) * (1 - ease(0.62, 0.95, phase))
            lift = math.sin(math.pi * min(max((phase - 0.58) / 0.38, 0), 1)) ** 2
            foot = (m * (0.07 + 0.27 * push), ankle + 0.1 * lift + 0.03 * push, -0.03 + 0.42 * push + 0.05 * ease(0, 0.36, phase) * (1 - push))
            b.limb('thigh' + name, 'calf' + name, 'foot' + name, foot, (m * (0.12 + 0.35 * push), 0.15, -1))
            b.foot(name, (m * (0.1 + 0.55 * push), -0.45 * push * (1 - 0.4 * lift), -1))
            swing = math.sin(w - 0.35) * m
            b.limb('arm' + name, 'fore' + name, 'hand' + name, b.at('hips') + np.array([m * (0.36 + 0.05 * abs(swing)), 0.16 + 0.07 * abs(swing), -0.12 - 0.26 * swing]), (m * 0.8, -0.35, 0.8))
            b.hand(name, (m * 0.05, -0.35, -0.55 - 0.3 * swing), (-m * 0.75, -0.6, 0.1))
        out.append(b.result())
    return np.stack([o[0] for o in out]), np.stack([o[1] for o in out])


def startle(rig, rest, frames=44):
    out = []
    tall = rig['place'][INDEX['hips'], 1]
    ankle = rig['place'][INDEX['footL'], 1]
    q0 = rest
    for f in range(frames):
        t = f / (frames - 1) * 1.45
        e = ease(0, 0.17, t) * (1 - ease(0.72, 1.4, t))
        shake = 0.012 * math.sin(t * 38) * e
        b = Body(rig, rest)
        b.tilt('hips', axis(Y, -7 * e) @ axis(X, 5 * e), (0.02 * e, tall - 0.012 - 0.075 * e, 0.11 * e))
        b.spine(axis(X, 8 * e), axis(X, 9 * e), axis(X, 8 * e), axis(X, -4 * e), axis(X, -5 * e))
        for name, m in (('L', -1), ('R', 1)):
            back = 0.3 * e if name == 'R' else 0.03 * e
            hop = 0.07 * math.sin(math.pi * min(max(t / 0.2, 0), 1)) + 0.05 * math.sin(math.pi * min(max((t - 0.75) / 0.5, 0), 1)) * (name == 'R')
            b.limb('thigh' + name, 'calf' + name, 'foot' + name, (m * (0.1 + 0.05 * e), ankle + hop, 0.015 + back), (m * 0.22, 0, -1))
            b.foot(name, (m * (0.2 + 0.1 * e), 0, -1))
            low = b.at('hips') + np.array([m * 0.27, -0.06, -0.06])
            high = b.at('hips') + np.array([m * 0.24, 0.47 + shake, -0.34])
            arc = np.array([m * 0.16, 0.02, -0.08]) * math.sin(math.pi * e)
            b.limb('arm' + name, 'fore' + name, 'hand' + name, low * (1 - e) + high * e + arc, (m * (0.45 + 0.5 * e), -0.6, 0.75))
            b.hand(name, np.array([m * 0.05, -1, -0.12]) * (1 - e) + np.array([m * 0.2, 1, -0.22]) * e + np.array([m * 0.4, 0, -0.6]) * math.sin(math.pi * e), np.array([-m, 0, 0.1]) * (1 - e) + np.array([0, 0.15, -1]) * e)
        out.append(b.result())
    q, hips = np.stack([o[0] for o in out]), np.stack([o[1] for o in out])
    for f in range(frames):
        t = f / (frames - 1) * 1.45
        near = min(1, t / 0.1) * (1 - ease(1.1, 1.45, t))
        q[f] = blend(q0, q[f], near)
    return q, hips


PLAN = [
    ('walk', 30, True, ('m_walk_neutral',), ('f_walk_neutral',)),
    ('stroll', 30, True, ('m_walk_stroll_01',), ('f_walk_stroll_01',)),
    ('brisk', 30, True, ('m_walk_fast_01',), ('f_walk_fast_01',)),
    ('run', 30, True, ('m_run_neutral',), ('f_run_neutral',)),
    ('idle', 12, True, ('m_idle_neutral_04', 0, 37, 6, 9), ('f_idle_neutral_05', 0, 32, 6, 9)),
    ('wait', 12, True, ('m_idle_waiting_01', 13, 20.5, 4.5, 7), ('f_idle_waiting_01', 18, 31, 5, 8)),
    ('look', 15, True, ('m_idle_look_around_03', 0, 0, 0, 0), ('f_idle_look_around_03', 0, 0, 0, 0)),
    ('talk', 15, True, ('m_gestic_talk_neutral_02', 1, 24, 7, 9.5), ('f_gestic_talk_neutral_01', 5, 25, 7, 9.5)),
    ('chat', 15, True, ('m_gestic_talk_excited_01', 2, 25, 6, 9), ('f_gestic_talk_excited_01', 2, 27, 6, 9)),
    ('listen', 12, True, ('m_gestic_listen_relaxed_01', 3, 25, 6, 9), ('f_gestic_listen_relaxed_01', 2, 26, 6, 9)),
    ('nod', 12, True, ('m_gestic_listen_accept_05', 0, 0, 0, 0), ('f_gestic_listen_accept_05', 0, 15, 6, 9)),
    ('wave', 20, False, ('m_wave_01', 0, 0, 0, 0), ('f_wave_01', 0, 3.9, 0, 0)),
    ('signal', 20, False, ('m_wave_02', 0.5, 6.2, 0, 0), ('f_wave_02', 1, 7.6, 0, 0)),
    ('cheer', 20, True, ('m_cheer_04', 0, 0, 0, 0), ('f_cheer_05', 0, 0, 0, 0)),
    ('clap', 24, True, ('m_claphands_02', 1.5, 12, 2.2, 4), ('f_claphands_01', 1.5, 13, 2.2, 4)),
    ('phone', 12, True, ('m_cell_phone_textmessage', 4, 31, 6, 9), ('f_cell_phone_textmessage', 2, 18, 6, 9)),
    ('call', 12, True, ('m_cell_phone_talk_01', 4, 29, 7, 10), ('f_cell_phone_talk_01', 5, 36, 7, 10)),
    ('photo', 15, True, ('m_take_picture', 0, 0, 0, 0), ('f_take_picture', 0, 0, 0, 0)),
    ('sit', 12, True, ('m_sit_chair_idle_neutral_01', 1, 17, 6, 9), ('f_sit_chair_idle_neutral_01', 1, 17, 6, 9)),
    ('sitCross', 12, True, ('m_sit_chair_idle_relaxed_01', 4.5, 26, 7, 10), ('f_sit_chair_idle_neutral_02', 14, 24, 5, 8)),
    ('sitLean', 12, True, ('m_sit_chair_idle_neutral_02', 6, 18, 5, 8), ('f_sit_chair_idle_relaxed_01', 6, 28, 5, 8)),
    ('sitGround', 12, True, sit_knees, sit_lean),
    ('lie', 12, True, lie, lie),
    ('skate', 25, True, skate, skate),
    ('dance', 20, True, ('m_dancing_neutral', 2, 20, 5, 9), ('f_dancing_neutral', 3, 22, 5, 9)),
    ('startle', 30, False, startle, startle),
]
SPEED = {'skate': 2.3}


def encode(q):
    big = np.argmax(np.abs(q), -1)
    sign = np.sign(np.take_along_axis(q, big[..., None], -1))
    sign[sign == 0] = 1
    q = q * sign
    rest = np.stack([np.take_along_axis(q, ((big + k) % 4)[..., None], -1)[..., 0] for k in (1, 2, 3)], -1)
    packed = np.round((rest * math.sqrt(2) * 0.5 + 0.5) * 32767).clip(0, 32767).astype('u2')
    packed[..., 0] |= ((big & 1) << 15).astype('u2')
    packed[..., 1] |= ((big >> 1) << 15).astype('u2')
    return packed


def make(source, body, rest):
    if callable(source):
        q, hips = source(body, rest)
        return q, hips, None, None
    name, *span = source
    q, hips, step, fps = load(name)
    if not span:
        speed = np.linalg.norm(step) / ((len(q) - 1) / fps)
        return q[:-1], hips[:-1], fps, speed
    first, last, short, long = span
    if long:
        q, hips, info = cut(q, hips, fps, first, last, short, long)
        print(f'   {name}: laco {info}')
        return q, hips, fps, None
    if last:
        q, hips = q[int(first * fps):int(last * fps) + 1], hips[int(first * fps):int(last * fps) + 1]
    return q, hips, fps, None


def build():
    os.makedirs(OUT, exist_ok=True)
    rigs = {'man': rig('polo'), 'woman': rig('curls')}
    for name, who in (('boy', 'boy'), ('girl', 'girl')):
        if os.path.exists(os.path.join(BASE, 'bake', who, 'mesh.npz')):
            rigs[name] = rig(who)
    blob = bytearray()
    clips = []
    for sex, body, idle in (('m', rigs['man'], 'm_idle_neutral_04'), ('f', rigs['woman'], 'f_idle_neutral_05')):
        q, hips, _, _ = load(idle)
        rest, tall = q[0], hips[0, 1]
        for name, rate, loop, male, female in PLAN:
            q, hips, fps, speed = make(male if sex == 'm' else female, body, rest)
            if fps:
                if loop and speed is None and len(q) > 2 and np.abs((q[0] * q[-1]).sum(-1)).min() > 0.9999:
                    q, hips = q[:-1], hips[:-1]
                q, hips, rate = resample(q, hips, fps, rate, loop)
                hips = hips / tall
            else:
                hips = hips / body['place'][INDEX['hips'], 1]
            for f in range(1, len(q)):
                q[f] = np.where((q[f] * q[f - 1]).sum(-1, keepdims=True) < 0, -q[f], q[f])
            entry = dict(name=name, set=sex, fps=round(float(rate), 4), frames=len(q), loop=loop, speed=round(float(speed or SPEED.get(name, 0)), 4), at=len(blob))
            root = np.round(hips * 16000).clip(-32767, 32767).astype('<i2')
            for f in range(len(q)):
                blob.extend(root[f].tobytes())
                blob.extend(encode(q[f]).astype('<u2').tobytes())
            clips.append(entry)
            print(sex, name, entry['frames'], 'quadros', entry['fps'], 'fps', entry['speed'], 'm/s')
    meta = dict(bones=BONES, parents=[-1 if PARENT[b] is None else INDEX[PARENT[b]] for b in BONES], clips=clips, rigs={
        name: dict(place=np.round(r['place'], 5).reshape(-1).tolist(), turn=np.round(quat(r['turn']), 6).reshape(-1).tolist(), head=np.round(r['head'], 4).tolist()) for name, r in rigs.items()})
    json.dump(meta, open(os.path.join(OUT, 'clips.json'), 'w'), separators=(',', ':'))
    open(os.path.join(OUT, 'clips.bin'), 'wb').write(blob)
    print(f'clips.bin {len(blob) / 1024:.0f} KB, {sum(c["frames"] for c in clips)} quadros')


if __name__ == '__main__':
    build()
