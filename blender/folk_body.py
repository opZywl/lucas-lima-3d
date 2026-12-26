import numpy as np
from folk_field import blend, carve, dot, egg, grown, hoop, meet, mirror, pill, plane, ramp, size, slab, turned
from folk_frame import AT, arm, draped, leg, pack, solid, torso
from folk_mesh import Piece, cast, loft, skim

SIDES = (15, 11, 7)
LIMB = (9, 7, 5)
OUTLINE = np.array([
    (0.488, 0.050, 0.045), (0.505, 0.105, 0.088), (0.540, 0.150, 0.122), (0.590, 0.174, 0.143), (0.650, 0.182, 0.151),
    (0.720, 0.184, 0.155), (0.800, 0.179, 0.151), (0.880, 0.171, 0.143), (0.960, 0.160, 0.131), (1.020, 0.144, 0.118),
    (1.070, 0.120, 0.102), (1.110, 0.094, 0.087), (1.150, 0.076, 0.075)
])


def girth(y):
    return np.interp(y, OUTLINE[:, 0], OUTLINE[:, 1]), np.interp(y, OUTLINE[:, 0], OUTLINE[:, 2])


def wrap(steps, level, zone, skin, tint=(1, 1, 1), extra=0.0, power=2.25, sides=None):
    rings = []
    for y, grow, v, in skim(steps, level):
        a, b = girth(max(y, OUTLINE[0, 0]))
        rings.append(((0, y, 0), (a + grow + extra, b + grow + extra), v))
    points, faces, normals, uv = loft(rings, sides or SIDES[level], power=power)
    return Piece(points, faces, normals, skin, zone, tint, uv)


def head(level):
    skull = blend(0.06, egg((0, 1.415, 0.004), (0.208, 0.232, 0.204)), egg((0, 1.325, -0.008), (0.196, 0.155, 0.186)))
    field = blend(0.02, blend(0.014, skull, mirror(egg((0.208, 1.385, 0.018), (0.030, 0.056, 0.038)))), pill((0, 1.07, 0), (0, 1.23, 0), 0.066))
    points, faces, normals = cast('head', field, (-0.25, 1.0, -0.23), (0.25, 1.66, 0.23), (520, 240, 100), level)
    return [Piece(points, faces, normals, lambda p: pack({'head': ramp(1.10, 1.19, p[:, 1]), 'chest': 1 - ramp(1.10, 1.19, p[:, 1])}, len(p)), 'skin')]


def nose(center, radii):
    def make(level):
        points, faces, normals = cast(f'nose{center}{radii}', egg(center, radii), np.array(center) - 0.06, np.array(center) + 0.06, (70, 34, 14), level, 0.004)
        return [Piece(points, faces, normals, solid('head'), 'skin', (1.0, 0.9, 0.87))]
    return make


def hand(kind, side):
    sign = 1 if side == 'R' else -1
    if kind == 'open':
        palm = blend(0.026, egg((0.588, 1.053, 0.002), (0.062, 0.041, 0.056)), blend(0.016, pill((0.60, 1.052, -0.028), (0.672, 1.043, -0.032), 0.027, 0.024), pill((0.60, 1.052, 0.003), (0.688, 1.042, 0.003), 0.028, 0.025), pill((0.60, 1.052, 0.032), (0.668, 1.043, 0.037), 0.026, 0.023)))
        field = blend(0.018, palm, pill((0.572, 1.048, -0.036), (0.612, 1.040, -0.084), 0.026, 0.023), pill((0.50, 1.055, 0), (0.56, 1.055, 0), 0.036, 0.040))
        low, high, targets = (0.44, 0.96, -0.13), (0.74, 1.12, 0.09), (230, 100, 30)
    else:
        ball = blend(0.02, egg((0.592, 1.050, 0.002), (0.064, 0.054, 0.058)), pill((0.566, 1.030, -0.044), (0.612, 1.018, -0.056), 0.024, 0.022), pill((0.50, 1.055, 0), (0.56, 1.055, 0), 0.036, 0.042))
        field = ball if kind == 'fist' else blend(0.012, ball, pill((0.61, 1.066, -0.026), (0.722, 1.064, -0.030), 0.024, 0.021))
        low, high, targets = (0.44, 0.96, -0.12), (0.77, 1.13, 0.09), (190, 84, 26)
    points, faces, normals = cast(f'hand{kind}', field, low, high, targets, level_of(), 0.006, False)
    points, normals = points.copy(), normals.copy()
    if sign < 0:
        points[:, 0] *= -1
        normals[:, 0] *= -1
        faces = faces[:, ::-1]
    return Piece(points, faces, normals, arm(side), 'hand')


LEVEL = [0]


def level_of():
    return LEVEL[0]


def hands(kind, side):
    def make(level):
        LEVEL[0] = level
        return [hand(kind, side)]
    return make


HEM = [(0.640, -0.016, 0.640), (0.606, -0.010, 0.606, 1), (0.592, 0.004, 0.592, 0), (0.590, 0.014, 0.590), (0.602, 0.020, 0.602, 1)]
TOP = [(0.650, 0.019, 0.650), (0.720, 0.017, 0.720, 1), (0.840, 0.014, 0.840, 1), (0.930, 0.012, 0.930, 2), (0.990, 0.011, 0.990, 1), (1.035, 0.010, 1.035), (1.070, 0.009, 1.070, 1), (1.108, 0.008, 1.108), (1.140, 0.007, 1.140, 1), (1.152, 0.002, 1.152)]


def ringed(y, big, small, zone, level, tint=(1, 1, 1), name='head', depth=1.0):
    sides, turn = (13, 9, 6)[level], (5, 4, 3)[level]
    rows = []
    for i in range(turn + 1):
        a = i / turn * 2 * np.pi + np.pi / 2
        rows.append(((0, y + small * np.sin(a), 0), (big + small * np.cos(a), (big + small * np.cos(a)) * depth), y))
    points, faces, normals, uv = loft(rows, sides)
    out = points - np.stack([points[:, 0], np.full(len(points), y), points[:, 2]], 1) * (big / np.maximum(np.hypot(points[:, 0], points[:, 2]), 1e-6))[:, None] * np.array([1, 0, 1]) - np.array([0, y, 0])
    if (normals * out).sum() < 0:
        faces, normals = faces[:, ::-1], -normals
    return Piece(points, faces, normals, torso if name == 'torso' else solid(name), zone, tint, uv)


def shirt(level):
    out = [wrap(HEM + TOP, level, 'top', torso)]
    if level < 2:
        out.append(ringed(1.138, 0.082, 0.013, 'trim', level, name='torso'))
    return out


def turtleneck(level):
    out = [wrap(HEM + TOP, level, 'top', torso)]
    points, faces, normals, uv = loft([((0, y, 0), (r, r), y) for y, r in ((1.08, 0.080), (1.13, 0.098), (1.165, 0.102), (1.195, 0.094), (1.198, 0.08), (1.17, 0.062))], (13, 9, 6)[level])
    out.append(Piece(points, faces, normals, lambda p: pack({'chest': 1 - 0.5 * ramp(1.12, 1.2, p[:, 1]), 'head': 0.5 * ramp(1.12, 1.2, p[:, 1])}, len(p)), 'top', (0.93, 0.93, 0.93), uv))
    return out


def bare(level):
    return [wrap([(0.560, 0.0, 0.56), (0.62, 0.0, 0.62, 1), (0.70, 0.001, 0.70), (0.78, 0.0, 0.78, 1), (0.86, 0.002, 0.86), (0.94, 0.006, 0.94, 1), (0.99, 0.005, 0.99), (1.035, 0.002, 1.035, 1), (1.075, 0.0, 1.075), (1.115, -0.002, 1.115, 1), (1.150, -0.006, 1.150)], level, 'skin', torso)]


def swimsuit(level):
    out = [wrap([(0.488, 0.006, 0.488), (0.505, 0.008, 0.505, 1), (0.54, 0.008, 0.54), (0.59, 0.008, 0.59, 1), (0.66, 0.008, 0.66), (0.74, 0.008, 0.74, 1), (0.82, 0.008, 0.82), (0.90, 0.010, 0.90, 1), (0.955, 0.014, 0.955), (0.985, 0.013, 0.985, 0), (0.992, 0.006, 0.992, 1), (0.980, -0.006, 0.98)], level, 'top', torso)]
    if level < 2:
        for sign in (1, -1):
            line = pill((sign * 0.070, 0.975, -0.125), (sign * 0.086, 1.085, -0.062), 0.014)
            back = pill((sign * 0.086, 1.085, -0.062), (sign * 0.074, 0.985, 0.118), 0.014)
            over = blend(0.01, line, pill((sign * 0.086, 1.085, -0.062), (sign * 0.092, 1.098, 0.03), 0.014), pill((sign * 0.092, 1.098, 0.03), (sign * 0.074, 0.985, 0.122), 0.014))
            points, faces, normals = cast(f'strap{sign}', over, (sign * 0.09 - 0.06, 0.94, -0.16), (sign * 0.09 + 0.06, 1.13, 0.16), (110, 50, 20), level, 0.006, False)
            out.append(Piece(points, faces, normals, torso, 'top'))
    return out


def coat(level):
    low = [(0.440, 0.020, 0.44), (0.405, 0.034, 0.405, 1), (0.392, 0.046, 0.392, 0), (0.390, 0.058, 0.390), (0.402, 0.066, 0.402, 1), (0.46, 0.060, 0.46), (0.52, 0.050, 0.52, 1), (0.58, 0.036, 0.58)]
    rows = []
    for y, grow, v in skim(low, level):
        rows.append(((0, y, 0), (0.172 + grow, 0.142 + grow), v))
    for y, grow, v in skim(TOP, level):
        a, b = girth(y)
        rows.append(((0, y, 0), (a + grow + 0.008, b + grow + 0.008), v))
    points, faces, normals, uv = loft(rows, SIDES[level], power=2.25)
    return [Piece(points, faces, normals, draped(0.62, 0.42, 0.62), 'top', (1, 1, 1), uv), *collar(level)]


def collar(level):
    if level == 2:
        return []
    flaps = mirror(turned(slab((0.052, 1.118, -0.080), (0.040, 0.030, 0.012), 0.010), (0.052, 1.118, -0.080), (-28, -26, 24)))
    field = blend(0.012, flaps, meet(0.01, hoop((0, 1.135, 0.004), 0.086, 0.018), plane((0, 1.12, -0.03), (0, 0, -1))))
    points, faces, normals = cast('collar', field, (-0.13, 1.06, -0.14), (0.13, 1.18, 0.13), (300, 130, 40), level, 0.005)
    return [Piece(points, faces, normals, torso, 'top', (0.9, 0.9, 0.9), np.full((len(points), 2), 0.0))]


def buttoned(level):
    return [wrap(HEM + TOP, level, 'top', torso), *collar(level)]


def puffer(level):
    rows = []
    top, low, count = 1.10, 0.585, 4
    steps = [((0, 0.62, 0), (0.17, 0.14), 0.62)]
    each = (4, 3, 2)[level]
    for i in range(count):
        for j in range(each):
            t = (i + j / each) / count
            y = low + (top - low) * t
            a, b = girth(y)
            puff = 0.017 + 0.026 * np.sqrt(max(0, np.sin(np.pi * (j / each if each > 2 else (0.18, 0.62)[j]))))
            rows.append(((0, y, 0), (a + puff, b + puff), y))
    rows = steps + rows + [((0, 1.112, 0), (0.108, 0.102), 1.112), ((0, 1.150, 0), (0.112, 0.108), 1.15), ((0, 1.192, 0), (0.110, 0.108), 1.192), ((0, 1.205, 0), (0.098, 0.096), 1.205), ((0, 1.170, 0), (0.074, 0.074), 1.17)]
    points, faces, normals, uv = loft(rows, SIDES[level], power=2.2)
    return [Piece(points, faces, normals, torso, 'top', (1, 1, 1), uv)]


def hood(level):
    field = carve(0.03, blend(0.05, egg((0, 1.135, 0.085), (0.135, 0.070, 0.085)), hoop((0, 1.128, 0.012), 0.092, 0.024)), egg((0, 1.185, 0.075), (0.095, 0.055, 0.060)))
    points, faces, normals = cast('hood', field, (-0.18, 1.03, -0.15), (0.18, 1.23, 0.2), (300, 140, 60), level, 0.007)
    return [Piece(points, faces, normals, torso, 'top', (0.94, 0.94, 0.94), np.full((len(points), 2), 0.0))]


def flared(steps, level, zone, top, low, amount, wave, skin=None):
    rows = [((0, y, 0), (a, b), v) for y, a, b, v in [s[:4] for s in steps if len(s) < 5 or s[4] >= level]]
    points, faces, normals, uv = loft(rows, (20, 12, 7)[level], power=2.1)
    fall = 1 - ramp(low, top, points[:, 1])
    turn = np.arctan2(points[:, 0], points[:, 2])
    points[:, [0, 2]] *= (1 + wave * fall * np.cos(turn * 8))[:, None]
    return Piece(points, faces, normals, skin or draped(top, low, amount), zone, (1, 1, 1), uv)


def dress(level):
    a, b = girth(0.80)
    steps = [(0.400, 0.215, 0.185, 0.40), (0.352, 0.252, 0.222, 0.352, 1), (0.344, 0.264, 0.234, 0.344), (0.356, 0.270, 0.240, 0.356, 1), (0.42, 0.254, 0.224, 0.42), (0.50, 0.234, 0.204, 0.50, 1), (0.60, 0.212, 0.182, 0.60), (0.70, 0.196, 0.168, 0.70, 1), (0.78, a + 0.012, b + 0.012, 0.78), (0.80, a + 0.010, b + 0.010, 0.80, 0)]
    for y, grow, v, in skim([s for s in TOP if s[0] > 0.84], level):
        c, d = girth(y)
        steps.append((y, c + grow, d + grow, v))
    return [flared(steps, level, 'top', 0.66, 0.36, 0.55, 0.035)]


def skirt(level):
    steps = [(0.440, 0.200, 0.172, 0.44), (0.392, 0.226, 0.198, 0.392, 1), (0.384, 0.238, 0.210, 0.384), (0.396, 0.244, 0.216, 0.396, 1), (0.47, 0.230, 0.200, 0.47), (0.56, 0.208, 0.176, 0.56, 1), (0.64, 0.194, 0.163, 0.64), (0.69, 0.188, 0.158, 0.69, 1), (0.71, 0.180, 0.150, 0.71)]
    return [flared(steps, level, 'bottom', 0.64, 0.40, 0.55, 0.04)]


def pelvis(level):
    return [wrap([(0.488, 0.0, 0.488), (0.505, 0.006, 0.505, 1), (0.54, 0.008, 0.54), (0.59, 0.008, 0.59, 1), (0.65, 0.006, 0.65), (0.70, 0.003, 0.70, 1), (0.71, -0.012, 0.71)], level, 'bottom', torso)]


def limb(steps, level, axis, side, zone, tint=(1, 1, 1), sides=None, power=2.0):
    sign = 1 if side == 'R' else -1
    rows = []
    for at, r, v in skim(steps, level):
        rows.append(((sign * at, 1.055, 0), (r, r), v) if axis == 'x' else ((sign * 0.09, at, 0), (r, r), v))
    points, faces, normals, uv = loft(rows, sides or LIMB[level], axis, power=power)
    return Piece(points, faces, normals, (arm if axis == 'x' else leg)(side), zone, tint, uv)


ARM = [(0.120, 0.0, 0.12), (0.126, 0.036, 0.126, 1), (0.150, 0.054, 0.150), (0.20, 0.056, 0.20, 1), (0.275, 0.053, 0.275, 1), (0.318, 0.050, 0.318), (0.352, 0.050, 0.352, 1), (0.386, 0.050, 0.386), (0.43, 0.048, 0.43, 1), (0.545, 0.038, 0.545, 1)]
SLEEVE = [(0.092, 0.0, 0.092), (0.098, 0.044, 0.098, 1), (0.120, 0.068, 0.120), (0.158, 0.078, 0.158, 1), (0.215, 0.076, 0.215), (0.275, 0.070, 0.275, 1), (0.318, 0.068, 0.318), (0.352, 0.068, 0.352, 1), (0.386, 0.068, 0.386), (0.430, 0.067, 0.430, 1), (0.490, 0.068, 0.490)]
CUFF = [(0.500, 0.074, 0.500, 1), (0.518, 0.074, 0.518), (0.523, 0.058, 0.523, 1), (0.505, 0.044, 0.505)]
SHORT = [(0.092, 0.0, 0.092), (0.098, 0.044, 0.098, 1), (0.120, 0.068, 0.120), (0.158, 0.079, 0.158, 1), (0.225, 0.082, 0.225, 1), (0.284, 0.086, 0.284), (0.293, 0.074, 0.293, 1), (0.270, 0.054, 0.270)]


def arms(side):
    return lambda level: [limb(ARM, level, 'x', side, 'skin')]


def sleeves(kind, side):
    def make(level):
        if kind == 'short':
            return [limb(SHORT, level, 'x', side, 'top')]
        if kind == 'long':
            return [limb(SLEEVE + CUFF, level, 'x', side, 'top')]
        rows = [(0.088, 0.0, 0.088), (0.096, 0.058, 0.096, 1)]
        each, count = (4, 3, 2)[level], 4
        for i in range(count):
            for j in range(each):
                s = 0.118 + (i + j / each) / count * 0.385
                rows.append((s, 0.070 + 0.026 * np.sqrt(max(0, np.sin(np.pi * (j / each if each > 2 else (0.18, 0.62)[j])))), s))
        rows += [(0.518, 0.070, 0.518), (0.524, 0.056, 0.524, 1), (0.505, 0.042, 0.505)]
        return [limb(rows, level, 'x', side, 'top')]
    return make


SHANK = [(0.600, 0.0, 0.60), (0.592, 0.050, 0.592, 1), (0.560, 0.078, 0.56), (0.500, 0.084, 0.50, 1), (0.420, 0.077, 0.42), (0.365, 0.071, 0.365, 1), (0.325, 0.069, 0.325), (0.285, 0.069, 0.285, 1), (0.180, 0.059, 0.18), (0.120, 0.049, 0.12, 1), (0.060, 0.044, 0.06, 1)]
PANTS = [(0.612, 0.0, 0.612), (0.604, 0.060, 0.604, 1), (0.570, 0.094, 0.57), (0.510, 0.104, 0.51, 1), (0.430, 0.098, 0.43), (0.368, 0.091, 0.368, 1), (0.325, 0.089, 0.325), (0.282, 0.087, 0.282, 1), (0.200, 0.086, 0.20, 1), (0.145, 0.087, 0.145)]
TURNUP = [(0.128, 0.095, 0.128, 1), (0.094, 0.096, 0.094), (0.088, 0.078, 0.088, 1), (0.112, 0.056, 0.112)]
SHORTS = [(0.612, 0.0, 0.612), (0.604, 0.062, 0.604, 1), (0.570, 0.097, 0.57), (0.510, 0.108, 0.51, 1), (0.450, 0.109, 0.45), (0.400, 0.111, 0.40, 1), (0.368, 0.114, 0.368), (0.361, 0.098, 0.361, 1), (0.385, 0.072, 0.385)]
SOCKS = [(0.205, 0.050, 0.205, 1), (0.214, 0.062, 0.214), (0.198, 0.067, 0.198, 1), (0.150, 0.060, 0.15, 1), (0.100, 0.055, 0.10), (0.060, 0.052, 0.06, 1)]


def both(steps, zone, tint=(1, 1, 1)):
    return lambda level: [limb(steps, level, 'y', side, zone, tint) for side in 'RL']


def tread(low, high, wide=0.0, soft=0.012):
    a, b, ra, rb = np.array((0.09, 0.046)), np.array((0.09, -0.108)), 0.056 + wide, 0.072 + wide
    line = b - a
    square = float(line @ line)

    def f(p):
        q = p[:, [0, 2]]
        t = np.clip(dot(q - a, line) / square, 0, 1)
        flat = size(q - a - t[:, None] * line) - (ra + (rb - ra) * t) + soft
        tall = np.abs(p[:, 1] - (low + high) / 2) - (high - low) / 2 + soft
        both = np.stack([flat, tall], 1)
        return size(np.maximum(both, 0)) + np.minimum(both.max(1), 0) - soft
    return f


def twin(key, field, low, high, targets, zone, tint=(1, 1, 1), voxel=0.006):
    def make(level):
        if targets[level] <= 0:
            return []
        out = []
        points, faces, normals = cast(key, field, low, high, targets, level, voxel, False)
        for side, sign in (('R', 1), ('L', -1)):
            p, n = points.copy(), normals.copy()
            if sign < 0:
                p[:, 0] *= -1
                n[:, 0] *= -1
            out.append(Piece(p, faces if sign > 0 else faces[:, ::-1], n, solid(f'foot{side}'), zone, tint))
        return out
    return make


LOW, HIGH = (-0.01, -0.03, -0.21), (0.19, 0.18, 0.13)
UPPER = blend(0.045, egg((0.09, 0.078, 0.040), (0.057, 0.066, 0.068)), egg((0.09, 0.056, -0.088), (0.069, 0.058, 0.098)), pill((0.09, 0.08, 0.022), (0.09, 0.128, 0.020), 0.050, 0.052))
SHOE = meet(0.006, UPPER, plane((0, 0.022, 0), (0, -1, 0)))
FOOT = meet(0.006, blend(0.03, egg((0.09, 0.052, 0.034), (0.045, 0.048, 0.056)), egg((0.09, 0.040, -0.070), (0.055, 0.034, 0.086)), pill((0.09, 0.05, 0.018), (0.09, 0.14, 0.012), 0.040, 0.043), blend(0.01, egg((0.066, 0.030, -0.150), (0.023, 0.022, 0.026)), egg((0.099, 0.027, -0.148), (0.018, 0.018, 0.022)), egg((0.129, 0.025, -0.134), (0.017, 0.017, 0.021)))), plane((0, 0.006, 0), (0, -1, 0)))


def group(*makers):
    return lambda level: [piece for maker in makers for piece in maker(level)]


sneaker = group(
    twin('shoe', SHOE, LOW, HIGH, (200, 90, 34), 'shoe'),
    twin('sole', tread(0.0, 0.042, 0.004), LOW, HIGH, (110, 50, 18), 'sole'),
    twin('lace', blend(0, *[pill((0.063, 0.112 - i * 0.011, -0.030 - i * 0.030), (0.117, 0.112 - i * 0.011, -0.030 - i * 0.030), 0.009) for i in range(3)]), (0.03, 0.06, -0.13), (0.15, 0.15, 0.02), (72, 0, 0), 'sole', voxel=0.004)
)
boot = group(
    twin('boot', meet(0.006, blend(0.04, UPPER, pill((0.09, 0.09, 0.016), (0.09, 0.205, 0.010), 0.066, 0.076)), plane((0, 0.022, 0), (0, -1, 0))), LOW, (0.19, 0.31, 0.13), (220, 96, 36), 'shoe', voxel=0.007),
    twin('bootsole', tread(-0.002, 0.046, 0.007), LOW, HIGH, (100, 48, 18), 'ink')
)
bootcuff = twin('bootcuff', hoop((0.09, 0.222, 0.010), 0.068, 0.025), LOW, (0.21, 0.28, 0.13), (130, 60, 24), 'edge')
barefoot = twin('barefoot', FOOT, LOW, HIGH, (300, 130, 40), 'skin')
sandal = group(
    twin('barefoot', FOOT, LOW, HIGH, (300, 130, 40), 'skin'),
    twin('flip', tread(-0.018, 0.014, -0.004, 0.008), LOW, HIGH, (120, 60, 24), 'shoe'),
    twin('strap', blend(0.01, pill((0.083, 0.052, -0.118), (0.040, 0.050, -0.045), 0.011), pill((0.083, 0.052, -0.118), (0.140, 0.046, -0.045), 0.011)), LOW, HIGH, (100, 40, 0), 'shoe', voxel=0.005)
)
skate = group(
    twin('skate', meet(0.006, blend(0.04, UPPER, pill((0.09, 0.09, 0.016), (0.09, 0.185, 0.010), 0.062, 0.070)), plane((0, 0.018, 0), (0, -1, 0))), LOW, (0.19, 0.29, 0.13), (280, 120, 44), 'shoe', voxel=0.007),
    twin('skatecuff', hoop((0.09, 0.200, 0.010), 0.060, 0.020), LOW, (0.21, 0.26, 0.13), (160, 70, 0), 'edge'),
    twin('blade', blend(0.006, slab((0.09, -0.038, -0.030), (0.007, 0.020, 0.150), 0.006), slab((0.09, -0.006, 0.045), (0.022, 0.026, 0.020), 0.008), slab((0.09, -0.006, -0.095), (0.024, 0.026, 0.020), 0.008)), (0.04, -0.08, -0.21), (0.14, 0.04, 0.15), (160, 70, 24), 'metal', voxel=0.005)
)
