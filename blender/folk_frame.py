import numpy as np
from folk_field import ramp

BONES = [
    ('hips', None, (0, 0.60, 0)),
    ('spine', 'hips', (0, 0.72, 0)),
    ('chest', 'spine', (0, 0.90, 0)),
    ('head', 'chest', (0, 1.165, 0)),
    ('tuft', 'head', (0, 1.50, 0.12)),
    ('armR', 'chest', (0.158, 1.055, 0)),
    ('elbowR', 'armR', (0.352, 1.055, 0)),
    ('foreR', 'armR', (0.352, 1.055, 0)),
    ('handR', 'foreR', (0.525, 1.055, 0)),
    ('armL', 'chest', (-0.158, 1.055, 0)),
    ('elbowL', 'armL', (-0.352, 1.055, 0)),
    ('foreL', 'armL', (-0.352, 1.055, 0)),
    ('handL', 'foreL', (-0.525, 1.055, 0)),
    ('legR', 'hips', (0.09, 0.55, 0)),
    ('kneeR', 'legR', (0.09, 0.325, 0)),
    ('shinR', 'legR', (0.09, 0.325, 0)),
    ('footR', 'shinR', (0.09, 0.10, 0)),
    ('legL', 'hips', (-0.09, 0.55, 0)),
    ('kneeL', 'legL', (-0.09, 0.325, 0)),
    ('shinL', 'legL', (-0.09, 0.325, 0)),
    ('footL', 'shinL', (-0.09, 0.10, 0)),
    ('prop', None, (0, 0, 0)),
    ('halo', None, (0, 0, 0))
]
INDEX = {name: i for i, (name, _, _) in enumerate(BONES)}
AT = {name: np.array(at, 'f8') for name, _, at in BONES}
SHOULDER, ELBOW, WRIST = 0.158, 0.352, 0.525
HIP, KNEE, ANKLE = 0.55, 0.325, 0.10
HEAD = np.array((0, 1.405, 0), 'f8')
SKULL = np.array((0.212, 0.238, 0.205), 'f8')
SLOTS = 4


def pack(shares, count):
    names = [name for name in shares]
    table = np.stack([np.broadcast_to(np.asarray(shares[name], 'f8'), (count,)) for name in names], 1)
    order = np.argsort(-table, 1)[:, :SLOTS]
    weights = np.take_along_axis(table, order, 1)
    joints = np.array([INDEX[name] for name in names])[order]
    if weights.shape[1] < SLOTS:
        pad = SLOTS - weights.shape[1]
        weights = np.pad(weights, ((0, 0), (0, pad)))
        joints = np.pad(joints, ((0, 0), (0, pad)))
    weights = np.maximum(weights, 0)
    weights[weights < 0.02] = 0
    weights /= np.maximum(weights.sum(1, keepdims=True), 1e-9)
    joints = np.where(weights > 0, joints, joints[:, :1])
    return joints.astype('u1'), weights


def solid(name):
    return lambda p: pack({name: 1.0}, len(p))


def trunk(p, reach=0.0):
    y = p[:, 1]
    hips = 1 - ramp(0.60, 0.76, y)
    chest = ramp(0.80, 0.97, y)
    spine = np.clip(1 - hips - chest, 0, 1)
    out = {'hips': hips, 'spine': spine, 'chest': chest}
    for side, sign in (('R', 1), ('L', -1)):
        far = np.sqrt((p[:, 0] - sign * SHOULDER) ** 2 + (y - 1.055) ** 2 + p[:, 2] ** 2)
        lift = 0.34 * (1 - ramp(0.03, 0.12, far))
        out[f'arm{side}'] = lift
        out['chest'] = np.maximum(out['chest'] - lift, 0)
    return out


def torso(p):
    return pack(trunk(p), len(p))


def draped(top, low, amount):
    def f(p):
        out = trunk(p)
        fall = amount * (1 - ramp(low, top, p[:, 1]))
        right = ramp(-0.06, 0.06, p[:, 0])
        out['hips'] = out['hips'] * (1 - fall)
        out['legR'] = fall * right
        out['legL'] = fall * (1 - right)
        return pack(out, len(p))
    return f


def arm(side):
    sign = 1 if side == 'R' else -1

    def f(p):
        s = p[:, 0] * sign
        upper = 1 - ramp(ELBOW - 0.075, ELBOW + 0.004, s)
        lower = ramp(ELBOW - 0.004, ELBOW + 0.075, s)
        middle = np.clip(1 - upper - lower, 0, 1)
        hand = ramp(WRIST - 0.028, WRIST + 0.02, s)
        return pack({f'arm{side}': upper, f'elbow{side}': middle, f'fore{side}': lower * (1 - hand), f'hand{side}': lower * hand}, len(p))
    return f


def leg(side):
    def f(p):
        y = p[:, 1]
        upper = ramp(KNEE - 0.004, KNEE + 0.085, y)
        lower = 1 - ramp(KNEE - 0.085, KNEE + 0.004, y)
        middle = np.clip(1 - upper - lower, 0, 1)
        foot = 1 - ramp(ANKLE - 0.015, ANKLE + 0.035, y)
        return pack({f'leg{side}': upper, f'knee{side}': middle, f'shin{side}': lower * (1 - foot * 0.5), f'foot{side}': lower * foot * 0.5}, len(p))
    return f


def tuft(start, end, axis=None):
    start, end = np.array(start, 'f8'), np.array(end, 'f8')
    line = end - start
    square = float(line @ line)

    def f(p):
        t = ramp(0, 1, np.clip((p - start) @ line / square, 0, 1))
        return pack({'head': 1 - t, 'tuft': t}, len(p))
    return f
