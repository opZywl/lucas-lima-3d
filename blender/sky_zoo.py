import math
import numpy as np
from life_shape import TAU, Beast, unit

SIDES = ((1, 'R'), (-1, 'L'))


def rig(*rows):
    out, index = [], {}
    for name, parent, *at in rows:
        for s, side in (SIDES if name.endswith('?') else ((1, ''),)):
            own = name.replace('?', side)
            index[own] = len(out)
            out.append([own, index[parent.replace('?', side)] if parent else -1, round(at[0] * s, 4), at[1], at[2]])
    return out


def bird_rig(neck, head, jaw, tail, arm, hand, leg, fold):
    return rig(('body', None, 0, 0, 0), ('neck', 'body', *neck), ('head', 'neck', *head), ('jaw', 'head', *jaw), ('tail', 'body', *tail), ('arm?', 'body', *arm), ('hand?', 'arm?', *hand), ('leg?', 'body', *leg), ('fold?', 'body', *fold))


RIGS = {
    'gull': bird_rig((0, 0.04, -0.12), (0, 0.12, -0.18), (0, 0.118, -0.29), (0, 0.025, 0.2), (0.085, 0.06, -0.05), (0.31, 0.075, -0.09), (0.05, -0.1, 0.02), (0.11, 0.05, -0.09)),
    'dove': bird_rig((0, 0.05, -0.085), (0, 0.12, -0.125), (0, 0.125, -0.215), (0, 0.02, 0.145), (0.07, 0.045, -0.035), (0.2, 0.05, -0.06), (0.04, -0.085, 0.01), (0.09, 0.03, -0.07)),
    'toucan': bird_rig((0, 0.06, -0.11), (0, 0.13, -0.155), (0, 0.105, -0.27), (0, 0.01, 0.18), (0.075, 0.05, -0.05), (0.22, 0.055, -0.08), (0.045, -0.095, 0.01), (0.1, 0.035, -0.085)),
    'macaw': bird_rig((0, 0.06, -0.12), (0, 0.13, -0.165), (0, 0.095, -0.26), (0, 0.005, 0.19), (0.08, 0.05, -0.055), (0.28, 0.06, -0.09), (0.045, -0.1, 0.01), (0.105, 0.035, -0.09)),
    'owl': bird_rig((0, 0.06, -0.09), (0, 0.13, -0.125), (0, 0.105, -0.27), (0, -0.01, 0.17), (0.1, 0.05, -0.05), (0.28, 0.06, -0.08), (0.055, -0.125, 0.005), (0.13, 0.03, -0.08)),
    'goose': bird_rig((0, 0.02, -0.19), (0, 0.085, -0.52), (0, 0.075, -0.63), (0, 0.02, 0.26), (0.09, 0.055, -0.07), (0.38, 0.07, -0.12), (0.05, -0.1, 0.08), (0.12, 0.04, -0.1)),
    'penguin': bird_rig((0, 0.13, 0), (0, 0.2, -0.01), (0, 0.235, -0.13), (0, -0.14, 0.13), (0.145, 0.105, 0), (0.24, -0.02, 0), (0.07, -0.2, 0), (0.15, 0.1, 0)),
    'dolphin': rig(('body', None, 0, 0, 0), ('chest', 'body', 0, 0, -0.32), ('head', 'chest', 0, 0.02, -0.68), ('jaw', 'head', 0, -0.06, -0.86), ('tail1', 'body', 0, 0, 0.32), ('tail2', 'tail1', 0, 0, 0.68), ('fluke', 'tail2', 0, 0, 1.02), ('fin?', 'chest', 0.26, -0.13, -0.38)),
    'whale': rig(('body', None, 0, 0, 0), ('chest', 'body', 0, 0, -0.6), ('head', 'chest', 0, 0.05, -1.05), ('jaw', 'head', 0, -0.16, -1.0), ('tail1', 'body', 0, 0.02, 0.65), ('tail2', 'tail1', 0, 0.05, 1.25), ('fluke', 'tail2', 0, 0.08, 1.82), ('fin?', 'chest', 0.62, -0.28, -0.62), ('tip?', 'fin?', 1.15, -0.4, -0.28)),
    'turtle': rig(('body', None, 0, 0, 0), ('neck', 'body', 0, 0.01, -0.38), ('head', 'neck', 0, 0.05, -0.52), ('jaw', 'head', 0, 0.02, -0.62), ('tail', 'body', 0, -0.02, 0.44), ('fin?', 'body', 0.3, -0.02, -0.26), ('tip?', 'fin?', 0.56, -0.03, -0.2), ('hind?', 'body', 0.24, -0.03, 0.32)),
    'dragon': rig(('body', None, 0, 0, 0), ('chest', 'body', 0, 0.04, -0.3), ('neck1', 'chest', 0, 0.16, -0.58), ('neck2', 'neck1', 0, 0.34, -0.82), ('head', 'neck2', 0, 0.52, -1.0), ('jaw', 'head', 0, 0.42, -1.12), ('ear?', 'head', 0.27, 0.62, -1.0), ('tail1', 'body', 0, 0.02, 0.5), ('tail2', 'tail1', 0, 0.02, 0.86), ('tail3', 'tail2', 0, 0.02, 1.22), ('tail4', 'tail3', 0, 0.02, 1.56), ('tail5', 'tail4', 0, 0.02, 1.88), ('fan', 'tail5', 0, 0.02, 2.1), ('wing1?', 'chest', 0.22, 0.22, -0.3), ('wing2?', 'wing1?', 0.78, 0.36, -0.42), ('wing3?', 'wing2?', 1.3, 0.36, -0.46), ('wing4?', 'wing3?', 1.78, 0.32, -0.3), ('arm?', 'chest', 0.24, -0.14, -0.36), ('leg?', 'body', 0.25, -0.12, 0.3))
}


def at(s, *p):
    return np.array((p[0] * s, p[1], p[2]), float)


def lerp(a, b, t):
    return np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * t


def split(top, low, a=0.02, c=0.48, start=-1.0, stop=2.0):
    return lambda t, k: top if a <= k <= c and start <= t <= stop else low


def cheeks(b, p, r, out, tie='head', zone='blush'):
    if b.level:
        return
    for s, _ in SIDES:
        b.bead(at(s, *p), r, zone, tie, 9, 4, (1, 0.34, 0.8), up=at(s, *out))


def smile(b, path, r, tie='head', zone='ink'):
    if b.level:
        return
    left = [at(1, *p) for p in path]
    b.tube([*(at(-1, *p) for p in path[::-1]), *left[1:]] if path[0][0] == 0 else left, r, zone, tie, n=5)


def wing(b, s, n, root, wrist, tip, half, inner, hand, thick=0.021, long=0.2, many=4, few=3, wide=0.052, fan=(8, 62), camber=0.012, second=None, bows=0.012):
    root, wrist, tip = at(s, *root), at(s, *wrist), at(s, *tip)
    tie = (f'arm{n}', f'hand{n}')
    end = lerp(wrist, tip, 0.42)
    back = 0.02 if not b.level else half * 0.5
    half *= 1.4 if b.level else 1
    stations = [(root, half * 1.02, 0), (lerp(root, wrist, 0.55), half, 0.05), (wrist, half * 0.9, 0.5), (lerp(wrist, end, 0.6), half * 0.66, 0.95), (end, half * 0.36, 1)]
    a = np.linspace(0, TAU, b.few(10, 6), endpoint=False)
    rings, ties = [], []
    for c, h, own in stations:
        bow = camber * (1 - np.cos(a) ** 2 * 1.4)
        rings.append(np.stack([np.full(len(a), c[0]), c[1] + np.sin(a) * thick * (0.5 + 0.5 * h / half) + bow, c[2] + back + np.cos(a) * h], 1))
        ties.append(own)
    b.loft(rings, inner, tie, ties)
    second = second or inner
    for t in np.linspace(0.12, 0.96, few + 1) if not b.level else ():
        c = lerp(root, wrist, t) + (0, -0.004, half * 0.62)
        b.leaf(c, c + np.array((s * 0.03 * t, -0.012, long * (0.62 + 0.16 * t))), wide * 1.12, thick * 0.62, second, tie, facing=(0, 1, 0), n=6, bow=bows)
    far = float(np.linalg.norm(tip - wrist))
    count, shape = (many, {}) if not b.level else (3, {'shape': ((0, 0.6), (0.5, 1.15), (1, 0.15))})
    for i in range(count):
        q = i / (count - 1)
        angle = math.radians(fan[0] + (fan[1] - fan[0]) * q)
        way = np.array((s * math.cos(angle), (tip[1] - wrist[1]) / far * (1 - q * 0.6), math.sin(angle)))
        base = lerp(end, wrist, q * 0.75) + (0, -0.002 * i, half * 0.25 * q)
        b.leaf(base - way * 0.03, base + way * far * (0.62 - 0.12 * q), wide, thick * 0.6, hand, tie, facing=(0, 1, 0), n=6, bow=bows, **shape)


def fold(b, s, n, root, tip, wide, thick, zone, tuck=(1, 0.25, 0), drop=0.0):
    root, tip = at(s, *root), at(s, *tip)
    b.leaf(root, tip, wide, thick, zone, f'fold{n}', facing=at(s, *tuck), shape=((0, 0.5), (0.16, 0.92), (0.4, 1.0), (0.68, 0.72), (0.88, 0.36), (1, 0.06)), n=9, bow=0.03)
    if not b.level:
        low = at(s, 0.004, -wide * 0.42, 0.02)
        b.leaf(lerp(root, tip, 0.2) + low, lerp(root, tip, 0.9) + low + (0, -drop, 0), wide * 0.6, thick * 0.9, zone, f'fold{n}', facing=at(s, *tuck), shape=((0, 0.5), (0.3, 1.0), (0.65, 0.75), (1, 0.08)), n=7, bow=0.024)


def feet(b, s, n, hip, foot, r=0.012, size=0.034, zone='horn', web=False):
    hip, foot = at(s, *hip), at(s, *foot)
    b.tube([hip, lerp(hip, foot, 0.5) + (0, 0, 0.008), foot], [r * 1.6, r, r], zone, f'leg{n}', n=6)
    if web:
        b.leaf(foot + (0, 0.0, 0.02), foot + (0, -0.004, -0.09), size * 1.25, 0.01, zone, f'leg{n}', facing=(0, 1, 0), shape=((0, 0.35), (0.4, 0.8), (0.8, 1.05), (1, 0.7)), n=7)
        return
    for turn in ((-0.55, 0, 0.55) if not b.level else (0,)):
        way = np.array((math.sin(turn), 0, -math.cos(turn)))
        b.tube([foot, foot + way * size * 1.5 + (0, -0.004, 0)], [r * 1.05, r * 0.7], zone, f'leg{n}', n=5)


def tailed(b, root, tips, wide, thick, zone, tie='tail'):
    for x, y, z in tips[:: 1 + b.level]:
        b.leaf(root, (x, y, z), wide, thick, zone, tie, facing=(0, 1, 0), shape=((0, 0.5), (0.35, 0.9), (0.72, 1.0), (0.92, 0.62), (1, 0.2)), n=6)


def gull(b):
    b.loaf([(0.275, 0.035, 0.015, 0.012), (0.23, 0.03, 0.056, 0.042), (0.13, 0.006, 0.114, 0.104), (0.0, -0.012, 0.146, 0.138), (-0.1, 0.004, 0.136, 0.132), (-0.165, 0.035, 0.1, 0.104), (-0.2, 0.05, 0.04, 0.045)], split('fur', 'soft', 0.06, 0.44, 0.0, 0.62), 'body', 16)
    b.tube([(0, 0.02, -0.08), (0, 0.075, -0.14), (0, 0.14, -0.19)], [0.112, 0.103, 0.1], 'soft', ('body', 'neck', 'head'), [0, 1, 2], n=12)
    b.bead((0, 0.168, -0.205), 0.12, 'soft', 'head', 14, 9, (1, 0.95, 1.04))
    b.tube([(0, 0.155, -0.29), (0, 0.158, -0.36), (0, 0.142, -0.425), (0, 0.118, -0.448)], [0.045, 0.04, 0.027, 0.012], 'horn', 'head', n=9, flat=0.9)
    b.tube([(0, 0.122, -0.285), (0, 0.118, -0.345), (0, 0.112, -0.395)], [0.034, 0.028, 0.012], 'horn', 'jaw', n=8, flat=0.7)
    b.bead((0, 0.104, -0.372), 0.017, 'gear', 'jaw', 7, 4)
    cheeks(b, (0.102, 0.135, -0.258), 0.021, (0.9, 0, -0.42))
    tailed(b, (0, 0.034, 0.18), ((0, 0.03, 0.42), (0.085, 0.024, 0.395), (-0.085, 0.024, 0.395)), 0.052, 0.014, 'soft')
    tip = lambda t, k: 'dark' if t > 0.5 else 'fur'
    for s, n in SIDES:
        b.eye(at(s, 0.088, 0.196, -0.262), 0.032, at(s, 0.74, 0.1, -0.66))
        wing(b, s, n, (0.07, 0.062, -0.05), (0.31, 0.078, -0.09), (0.74, 0.05, 0.0), 0.1, 'fur', tip, long=0.17, fan=(-2, 48), wide=0.056)
        fold(b, s, n, (0.115, 0.055, -0.13), (0.07, 0.03, 0.34), 0.098, 0.03, lambda t, k: 'dark' if t > 0.74 else 'fur')
        feet(b, s, n, (0.052, -0.09, 0.02), (0.055, -0.225, 0.02), web=True)
    b.part = 'crown'
    b.tube([(0, 0.262, -0.185), (0, 0.287, -0.182)], [0.07, 0.074], 'white', 'head', n=12)
    b.bead((0, 0.296, -0.18), 0.082, 'white', 'head', 12, 5, (1, 0.4, 1))
    b.ring((0, 0.268, -0.185), 0.07, 0.012, 'bell', 'head', 14, 5)


def dove(b):
    b.loaf([(0.2, 0.03, 0.012, 0.01), (0.165, 0.026, 0.045, 0.036), (0.09, 0.0, 0.092, 0.086), (-0.005, -0.012, 0.12, 0.118), (-0.08, 0.008, 0.108, 0.112), (-0.125, 0.035, 0.078, 0.082), (-0.15, 0.05, 0.03, 0.034)], 'fur', 'body', 15)
    b.tube([(0, 0.02, -0.06), (0, 0.07, -0.1), (0, 0.125, -0.135)], [0.09, 0.078, 0.074], lambda t, k: 'mark' if 0.4 < t < 0.62 else 'fur', ('body', 'neck', 'head'), [0, 1, 2], n=12)
    b.bead((0, 0.152, -0.145), 0.092, 'fur', 'head', 13, 8, (1, 0.97, 1.02))
    b.tube([(0, 0.142, -0.22), (0, 0.137, -0.262), (0, 0.122, -0.284)], [0.022, 0.018, 0.007], 'horn', 'head', n=7)
    b.tube([(0, 0.126, -0.215), (0, 0.122, -0.256)], [0.017, 0.008], 'horn', 'jaw', n=6)
    b.bead((0, 0.156, -0.228), 0.0155, 'soft', 'head', 8, 4, (1.35, 0.8, 0.9))
    cheeks(b, (0.08, 0.128, -0.186), 0.017, (0.9, 0, -0.42))
    tailed(b, (0, 0.028, 0.12), ((0, 0.03, 0.34), (0.062, 0.026, 0.325), (-0.062, 0.026, 0.325), (0.118, 0.02, 0.29), (-0.118, 0.02, 0.29)), 0.04, 0.011, lambda t, k: 'soft' if t > 0.66 else 'fur')
    for s, n in SIDES:
        b.eye(at(s, 0.07, 0.172, -0.186), 0.0265, at(s, 0.76, 0.1, -0.64))
        wing(b, s, n, (0.055, 0.048, -0.035), (0.2, 0.055, -0.06), (0.43, 0.05, 0.02), 0.085, 'fur', lambda t, k: 'mark' if t > 0.6 else 'fur', long=0.14, fan=(4, 66), wide=0.046, thick=0.018)
        fold(b, s, n, (0.092, 0.04, -0.1), (0.055, 0.03, 0.25), 0.08, 0.026, lambda t, k: 'mark' if 0.5 < t < 0.72 else 'fur')
        feet(b, s, n, (0.04, -0.075, 0.01), (0.042, -0.148, 0.005), 0.0095, 0.026, 'gear')


def toucan(b):
    chest = lambda t, k: 'soft' if t > 0.5 and (k > 0.56 and k < 0.94) else 'fur'
    b.loaf([(0.24, 0.015, 0.015, 0.012), (0.2, 0.012, 0.055, 0.045), (0.11, -0.004, 0.105, 0.1), (0.0, -0.012, 0.132, 0.13), (-0.09, 0.01, 0.12, 0.124), (-0.15, 0.045, 0.088, 0.094), (-0.18, 0.065, 0.034, 0.038)], chest, 'body', 16)
    b.tube([(0, 0.03, -0.075), (0, 0.085, -0.125), (0, 0.14, -0.165)], [0.1, 0.094, 0.094], lambda t, k: 'soft' if 0.02 < (k + 0.25) % 1 < 0.48 else 'fur', ('body', 'neck', 'head'), [0, 1, 2], n=12, out=(1, 0, 0))
    b.bead((0, 0.168, -0.175), 0.11, 'fur', 'head', 14, 9)
    b.bead((0, 0.125, -0.212), 0.088, 'soft', 'head', 12, 7, (0.98, 0.86, 0.8))
    b.tube([(0, 0.168, -0.255), (0, 0.186, -0.33), (0, 0.186, -0.42), (0, 0.16, -0.505), (0, 0.118, -0.55)], [0.062, 0.07, 0.066, 0.05, 0.022], lambda t, k: 'dark' if t > 0.8 else 'horn', 'head', n=11, flat=0.98)
    b.tube([(0, 0.122, -0.25), (0, 0.118, -0.34), (0, 0.112, -0.44), (0, 0.098, -0.5)], [0.045, 0.043, 0.032, 0.012], lambda t, k: 'dark' if t > 0.82 else 'bell', 'jaw', n=9, flat=0.62)
    tailed(b, (0, 0.012, 0.16), ((0, -0.01, 0.42), (0.058, -0.012, 0.4), (-0.058, -0.012, 0.4)), 0.042, 0.012, 'fur')
    b.bead((0, -0.03, 0.2), 0.05, 'gear', 'body', 9, 5, (0.9, 0.7, 1.1))
    for s, n in SIDES:
        out = at(s, 0.86, 0.12, -0.48)
        b.bead(at(s, 0.082, 0.196, -0.222), 0.039, 'mark', 'head', 11, 5, (1, 0.36, 1.1), up=out)
        b.eye(at(s, 0.092, 0.197, -0.227), 0.0255, out, tall=1.12)
        wing(b, s, n, (0.06, 0.05, -0.05), (0.22, 0.056, -0.08), (0.5, 0.05, 0.0), 0.095, 'fur', 'fur', long=0.15, fan=(6, 68), wide=0.052)
        fold(b, s, n, (0.1, 0.045, -0.12), (0.06, -0.01, 0.27), 0.09, 0.028, 'fur')
        feet(b, s, n, (0.045, -0.085, 0.01), (0.048, -0.165, 0.0), 0.0115, 0.031, 'mark')


def macaw(b):
    b.loaf([(0.25, 0.01, 0.015, 0.012), (0.21, 0.01, 0.055, 0.045), (0.12, -0.004, 0.105, 0.1), (0.0, -0.012, 0.13, 0.13), (-0.1, 0.01, 0.12, 0.124), (-0.16, 0.045, 0.088, 0.094), (-0.19, 0.065, 0.034, 0.038)], split('fur', 'soft', 0.0, 0.5), 'body', 16)
    b.tube([(0, 0.03, -0.08), (0, 0.085, -0.13), (0, 0.14, -0.17)], [0.1, 0.095, 0.096], lambda t, k: 'soft' if 0.05 < (k + 0.25) % 1 < 0.45 else 'fur', ('body', 'neck', 'head'), [0, 1, 2], n=12, out=(1, 0, 0))
    b.bead((0, 0.172, -0.18), 0.114, 'fur', 'head', 14, 9)
    b.tube([(0, 0.186, -0.262), (0, 0.18, -0.32), (0, 0.142, -0.362), (0, 0.092, -0.364)], [0.05, 0.052, 0.036, 0.013], 'dark', 'head', n=10, out=(0, 1, 0))
    b.tube([(0, 0.115, -0.258), (0, 0.096, -0.3), (0, 0.092, -0.322)], [0.038, 0.03, 0.014], 'dark', 'jaw', n=8)
    for x, z, zone, wide in ((0, 0.78, 'fur', 0.036), (0.045, 0.7, 'gear', 0.034), (-0.045, 0.7, 'gear', 0.034), (0.08, 0.56, 'gear', 0.032), (-0.08, 0.56, 'gear', 0.032)):
        b.leaf((x * 0.4, 0.008, 0.17), (x, -0.045, z), wide, 0.011, zone, 'tail', facing=(0, 1, 0), shape=((0, 0.7), (0.3, 1.0), (0.7, 0.85), (1, 0.12)), n=6)
    band = lambda t, k: 'bell' if t < 0.34 else 'gear'
    for s, n in SIDES:
        out = at(s, 0.84, 0.06, -0.54)
        b.bead(at(s, 0.08, 0.17, -0.232), 0.05, 'white', 'head', 11, 5, (1, 0.34, 1.12), up=out)
        b.eye(at(s, 0.09, 0.19, -0.24), 0.025, out, tall=1.12)
        wing(b, s, n, (0.06, 0.05, -0.055), (0.28, 0.062, -0.09), (0.66, 0.05, 0.0), 0.1, 'fur', band, long=0.17, fan=(2, 58), wide=0.054, second='bell')
        fold(b, s, n, (0.1, 0.045, -0.13), (0.055, -0.03, 0.36), 0.092, 0.028, lambda t, k: 'fur' if t < 0.42 else 'bell' if t < 0.62 else 'gear')
        feet(b, s, n, (0.045, -0.09, 0.01), (0.048, -0.17, 0.0), 0.012, 0.031, 'dark')


def owl(b):
    b.loaf([(0.215, -0.005, 0.02, 0.02), (0.185, -0.006, 0.075, 0.07), (0.1, -0.012, 0.14, 0.135), (0.0, -0.015, 0.168, 0.165), (-0.085, 0.0, 0.158, 0.16), (-0.145, 0.03, 0.118, 0.122), (-0.175, 0.05, 0.05, 0.055)], split('fur', 'soft', -0.01, 0.51), 'body', 17)
    b.tube([(0, 0.04, -0.06), (0, 0.1, -0.1), (0, 0.15, -0.13)], [0.14, 0.135, 0.13], 'fur', ('body', 'neck', 'head'), [0, 1, 2], n=12)
    b.bead((0, 0.185, -0.14), 0.165, 'fur', 'head', 16, 10, (1.06, 0.9, 0.96))
    if not b.level:
        for i, (x, z) in enumerate(((0, -0.1), (0.055, -0.07), (-0.055, -0.07), (0.028, -0.02), (-0.028, -0.02), (0.075, 0.0), (-0.075, 0.0), (0, 0.045))):
            y = -0.015 - 0.86 * 0.158 * math.sqrt(max(0.05, 1 - (x / 0.165) ** 2 - ((z + 0.01) / 0.21) ** 2))
            b.bead((x, y, z), 0.02, 'mark', 'body', 7, 4, (0.8, 0.3, 1.2))
    b.tube([(0, 0.17, -0.3), (0, 0.155, -0.327), (0, 0.128, -0.326)], [0.024, 0.02, 0.008], 'horn', 'head', n=7)
    b.bead((0, 0.126, -0.283), 0.02, 'horn', 'jaw', 7, 4, (0.9, 0.6, 0.9))
    tailed(b, (0, -0.008, 0.15), ((0, -0.03, 0.33), (0.07, -0.032, 0.31), (-0.07, -0.032, 0.31)), 0.05, 0.013, lambda t, k: 'dark' if t > 0.7 else 'fur')
    for s, n in SIDES:
        out = at(s, 0.36, 0.06, -0.93)
        b.bead(at(s, 0.068, 0.198, -0.262), 0.082, 'soft', 'head', 13, 5, (1, 0.3, 1.04), up=out)
        b.eye(at(s, 0.071, 0.2, -0.284), 0.042, out, tall=1.1, deep=0.45)
        b.leaf(at(s, 0.085, 0.29, -0.15), at(s, 0.142, 0.405, -0.15), 0.045, 0.026, 'dark', 'head', facing=(0, 0, -1), shape=((0, 1.0), (0.4, 0.72), (0.75, 0.38), (1, 0.06)), n=7)
        wing(b, s, n, (0.08, 0.05, -0.05), (0.28, 0.062, -0.08), (0.62, 0.05, 0.01), 0.115, 'fur', lambda t, k: 'dark' if t > 0.62 else 'fur', long=0.17, fan=(2, 64), wide=0.064, thick=0.023)
        fold(b, s, n, (0.13, 0.05, -0.1), (0.08, -0.02, 0.27), 0.11, 0.032, lambda t, k: 'dark' if t > 0.76 else 'fur')
        feet(b, s, n, (0.055, -0.12, 0.0), (0.058, -0.2, -0.005), 0.016, 0.034, 'horn')
    b.part = 'crown'
    for s, n in SIDES:
        out = at(s, 0.36, 0.06, -0.93)
        b.ring(at(s, 0.072, 0.2, -0.302), 0.064, 0.0085, 'gear', 'head', 18, 5, out)
    b.tube([(0.018, 0.206, -0.327), (0, 0.212, -0.331), (-0.018, 0.206, -0.327)], 0.0075, 'gear', 'head', n=5)


def goose(b):
    b.loaf([(0.35, 0.03, 0.015, 0.012), (0.3, 0.025, 0.06, 0.045), (0.18, 0.004, 0.118, 0.106), (0.02, -0.012, 0.15, 0.142), (-0.12, -0.004, 0.142, 0.136), (-0.22, 0.02, 0.1, 0.102), (-0.27, 0.035, 0.04, 0.045)], 'fur', 'body', 16)
    b.tube([(0, 0.015, -0.18), (0, 0.035, -0.3), (0, 0.06, -0.42), (0, 0.085, -0.52)], [0.1, 0.066, 0.056, 0.062], 'fur', ('body', 'neck', 'head'), [0.2, 1, 1.5, 2], n=11)
    b.loaf([(-0.47, 0.095, 0.03, 0.03), (-0.49, 0.095, 0.066, 0.064), (-0.54, 0.1, 0.082, 0.08), (-0.6, 0.095, 0.07, 0.068), (-0.63, 0.09, 0.035, 0.035)], 'fur', 'head', 12)
    b.tube([(0, 0.095, -0.62), (0, 0.082, -0.69), (0, 0.07, -0.74)], [0.04, 0.034, 0.02], 'horn', 'head', n=8, flat=0.7)
    b.tube([(0, 0.066, -0.62), (0, 0.055, -0.7)], [0.03, 0.018], 'horn', 'jaw', n=7, flat=0.6)
    tailed(b, (0, 0.03, 0.26), ((0, 0.04, 0.46), (0.07, 0.036, 0.43), (-0.07, 0.036, 0.43)), 0.048, 0.013, 'fur')
    for s, n in SIDES:
        b.eye(at(s, 0.066, 0.122, -0.57), 0.022, at(s, 0.88, 0.12, -0.46))
        wing(b, s, n, (0.07, 0.058, -0.07), (0.38, 0.075, -0.12), (0.92, 0.06, 0.0), 0.12, 'fur', lambda t, k: 'dark' if t > 0.4 else 'fur', long=0.19, fan=(-2, 46), wide=0.066, many=5)
        fold(b, s, n, (0.12, 0.05, -0.16), (0.07, 0.03, 0.4), 0.105, 0.03, lambda t, k: 'dark' if t > 0.76 else 'fur')
        feet(b, s, n, (0.05, -0.09, 0.08), (0.052, -0.21, 0.08), web=True)


def penguin(b):
    rings = [(-0.235, 0.0, 0.07, 0.07), (-0.225, 0.0, 0.135, 0.13), (-0.15, 0.004, 0.178, 0.168), (-0.04, 0.004, 0.186, 0.172), (0.06, 0.0, 0.168, 0.155), (0.14, -0.004, 0.142, 0.134), (0.2, -0.008, 0.122, 0.118)]
    a = np.linspace(0, TAU, b.few(17, 9), endpoint=False)
    front = lambda t, k: 'soft' if 0.57 < k < 0.93 and t < 0.84 else 'fur'
    b.loft([np.stack([np.cos(a) * w, np.full(len(a), y), z + np.sin(a) * d], 1) for y, z, w, d in rings], front, ('body', 'neck'), [0, 0, 0, 0, 0.2, 0.6, 1])
    b.bead((0, 0.268, -0.012), 0.15, 'fur', 'head', 16, 10, (1.03, 0.94, 0.98))
    b.bead((0, 0.225, -0.075), 0.085, 'soft', 'head', 11, 6, (1.1, 0.8, 0.85))
    b.tube([(0, 0.247, -0.135), (0, 0.243, -0.185), (0, 0.232, -0.212)], [0.034, 0.026, 0.01], 'horn', 'head', n=8, flat=0.62)
    b.tube([(0, 0.222, -0.135), (0, 0.22, -0.176)], [0.026, 0.012], 'horn', 'jaw', n=7, flat=0.5)
    b.leaf((0, -0.17, 0.12), (0, -0.215, 0.235), 0.062, 0.03, 'fur', 'tail', facing=(0, 1, 0), shape=((0, 1), (0.5, 0.7), (1, 0.1)), n=7)
    cheeks(b, (0.098, 0.222, -0.112), 0.022, (0.7, 0, -0.7))
    for s, n in SIDES:
        out = at(s, 0.5, 0.06, -0.86)
        b.bead(at(s, 0.066, 0.29, -0.132), 0.052, 'soft', 'head', 11, 5, (1, 0.34, 1.2), up=out)
        b.eye(at(s, 0.07, 0.293, -0.144), 0.031, out, tall=1.2)
        b.leaf(at(s, 0.145, 0.12, 0), at(s, 0.31, -0.12, 0.0), 0.062, 0.022, 'fur', (f'arm{n}', f'hand{n}'), facing=at(s, 0.8, 0.55, 0), shape=((0, 0.6), (0.3, 1.0), (0.65, 0.86), (0.9, 0.5), (1, 0.14)), n=8)
        b.leaf(at(s, 0.07, -0.222, 0.05), at(s, 0.085, -0.228, -0.16), 0.056, 0.022, 'horn', f'leg{n}', facing=(0, 1, 0), shape=((0, 0.5), (0.35, 0.8), (0.8, 1.05), (1, 0.62)), n=8)
        b.bead(at(s, 0.072, -0.2, 0.0), 0.05, 'fur', f'leg{n}', 9, 5, (1, 0.7, 1))
    b.part = 'crown'
    b.ring((0, 0.155, -0.004), 0.133, 0.034, 'gear', 'neck', 18, 7)
    b.leaf((0.085, 0.13, -0.13), (0.1, -0.035, -0.17), 0.042, 0.016, 'gear', 'neck', facing=(0.2, 0, -1), shape=((0, 0.8), (0.5, 0.95), (1, 1.0)), n=7)
    b.tube([(0, 0.375, -0.005), (0, 0.455, 0.012), (0.03, 0.515, 0.05), (0.075, 0.525, 0.1)], [0.1, 0.068, 0.04, 0.016], 'gear', 'head', n=11, ends=(False, True))
    b.ring((0, 0.375, -0.008), 0.102, 0.028, 'white', 'head', 16, 6, (0, 1, 0.04))
    b.bead((0.085, 0.518, 0.115), 0.034, 'white', 'head', 9, 6)


def fluke(b, z, y, wide, deep, thick, zone, tie, curl=0.0):
    for s, _ in SIDES:
        b.leaf((s * wide * 0.02, y, z), (s * wide, y + curl, z + deep), deep * 0.62, thick, zone, tie, facing=(0, 1, 0), shape=((0, 0.62), (0.25, 0.95), (0.55, 1.0), (0.8, 0.66), (1, 0.12)), n=8, bow=thick * 0.6)


def dolphin(b):
    spine = ('fluke', 'tail2', 'tail1', 'body', 'chest', 'head')
    share = [0, 0, 1, 1.7, 2.4, 3.2, 4, 4.7, 5, 5, 5]
    rows = [(1.08, 0, 0.03, 0.04), (0.98, 0, 0.055, 0.075), (0.72, 0, 0.12, 0.145), (0.45, 0, 0.215, 0.23), (0.15, 0, 0.3, 0.305), (-0.18, 0, 0.335, 0.335), (-0.48, 0.005, 0.315, 0.315), (-0.74, 0.03, 0.262, 0.262), (-0.9, 0.04, 0.2, 0.2), (-0.99, 0.03, 0.13, 0.13), (-1.02, 0.02, 0.06, 0.06)]
    n = b.few(17, 9)
    a = np.linspace(0, TAU, n, endpoint=False)
    pick = range(len(rows)) if not b.level else (0, 2, 3, 5, 7, 8, 10)
    b.loft([np.stack([np.cos(a) * rows[i][2], rows[i][1] + np.sin(a) * rows[i][3], np.full(n, rows[i][0])], 1) for i in pick], lambda t, k: 'soft' if abs(k - 0.75) < 0.21 * min(1, max(0, t - 0.12) * 3) else 'fur', spine, [share[i] for i in pick])
    b.tube([(0, -0.02, -0.93), (0, -0.035, -1.08), (0, -0.04, -1.24), (0, -0.035, -1.3)], [0.115, 0.088, 0.075, 0.05], 'fur', 'head', n=10, flat=0.72)
    b.tube([(0, -0.09, -0.86), (0, -0.108, -1.05), (0, -0.105, -1.225)], [0.115, 0.082, 0.052], 'soft', 'jaw', n=9, flat=0.55)
    smile(b, ((0, -0.078, -1.312), (0.066, -0.075, -1.2), (0.09, -0.07, -1.05), (0.135, -0.045, -0.93), (0.182, 0.012, -0.87)), 0.0095)
    cheeks(b, (0.2, -0.012, -0.8), 0.04, (0.92, -0.1, -0.36))
    b.leaf((0, 0.28, 0.0), (0, 0.6, 0.26), 0.15, 0.036, 'fur', 'body', facing=(1, 0, 0), shape=((0, 1.05), (0.35, 0.8), (0.7, 0.5), (1, 0.1)), n=8)
    fluke(b, 0.98, 0, 0.42, 0.3, 0.032, 'fur', 'fluke')
    for s, side in SIDES:
        b.eye(at(s, 0.228, 0.075, -0.835), 0.062, at(s, 0.9, 0.12, -0.4), tall=1.2)
        b.leaf(at(s, 0.22, -0.13, -0.42), at(s, 0.58, -0.32, -0.12), 0.12, 0.034, 'fur', f'fin{side}', facing=(0, 1, 0.2), shape=((0, 0.7), (0.3, 1.0), (0.65, 0.78), (1, 0.12)), n=8)


def whale(b):
    spine = ('fluke', 'tail2', 'tail1', 'body', 'chest', 'head')
    rows = [(1.98, 0.09, 0.05, 0.05), (1.8, 0.085, 0.09, 0.1), (1.45, 0.065, 0.19, 0.2), (1.0, 0.035, 0.4, 0.4), (0.5, 0.01, 0.63, 0.62), (-0.05, 0.0, 0.78, 0.74), (-0.6, 0.0, 0.83, 0.77), (-1.1, 0.0, 0.8, 0.73), (-1.55, -0.02, 0.68, 0.62), (-1.85, -0.05, 0.5, 0.47), (-2.02, -0.07, 0.28, 0.28), (-2.07, -0.08, 0.1, 0.1)]
    share = [0, 0.1, 0.75, 1.4, 2.2, 3, 3.9, 4.7, 5, 5, 5, 5]
    n = b.few(24, 12)
    a = np.linspace(0, TAU, n, endpoint=False)
    pick = range(len(rows)) if not b.level else (0, 2, 3, 5, 7, 8, 9, 11)
    b.loft([np.stack([np.cos(a) * rows[i][2], rows[i][1] + np.sin(a) * rows[i][3], np.full(n, rows[i][0])], 1) for i in pick], lambda t, k: 'soft' if abs(k - 0.75) < 0.22 * min(1, max(0, t - 0.1) * 2.6) else 'fur', spine, [share[i] for i in pick])
    if not b.level:
        for q in np.linspace(-0.8, 0.8, 9):
            path = []
            for z in np.linspace(0.35, -1.8, 8):
                w = np.interp(-z, [-r[0] for r in rows], [r[2] for r in rows])
                h = np.interp(-z, [-r[0] for r in rows], [r[3] for r in rows])
                y = np.interp(-z, [-r[0] for r in rows], [r[1] for r in rows])
                angle = -math.pi / 2 + q * 1.12
                path.append((math.cos(angle) * w * 1.002, y + math.sin(angle) * h * 1.002, z))
            b.tube(path, [0.006, 0.012, 0.0135, 0.0135, 0.0135, 0.0135, 0.012, 0.006], 'mark', ('body', 'chest', 'head'), n=5)
    smile(b, ((0, -0.1, -2.085), (0.24, -0.095, -2.0), (0.46, -0.085, -1.82), (0.62, -0.06, -1.55), (0.705, 0.0, -1.32), (0.72, 0.09, -1.2)), 0.017)
    cheeks(b, (0.72, 0.02, -1.02), 0.1, (0.95, -0.05, -0.25))
    for x, z, r in ((0.16, -1.5, 0.05), (-0.2, -1.62, 0.04), (0.02, -1.76, 0.036), (-0.1, -1.36, 0.032)):
        if not b.level:
            w, h = np.interp(-z, [-q[0] for q in rows], [q[2] for q in rows]), np.interp(-z, [-q[0] for q in rows], [q[3] for q in rows])
            b.bead((x, h * math.sqrt(1 - (x / w) ** 2) - 0.03, z), r, 'mark', 'head', 8, 4, (1, 0.6, 1))
    b.leaf((0, 0.5, 0.62), (0, 0.78, 0.96), 0.17, 0.06, 'fur', 'tail1', facing=(1, 0, 0), shape=((0, 1.1), (0.4, 0.8), (0.75, 0.45), (1, 0.1)), n=8)
    fluke(b, 1.8, 0.08, 0.86, 0.42, 0.055, 'fur', 'fluke', 0.04)
    for s, side in SIDES:
        b.eye(at(s, 0.75, 0.18, -1.2), 0.1, at(s, 0.96, 0.08, -0.26), tall=1.2)
        b.leaf(at(s, 0.6, -0.28, -0.66), at(s, 1.5, -0.5, 0.02), 0.24, 0.06, lambda t, k: 'soft' if 0.52 < k < 0.98 else 'fur', (f'fin{side}', f'tip{side}'), facing=(0, 1, 0.1), shape=((0, 0.75), (0.25, 1.0), (0.55, 0.92), (0.82, 0.62), (1, 0.14)), n=10)


def turtle(b):
    n = b.few(16, 9)
    a = np.linspace(0, TAU, n, endpoint=False)
    dome = [(0.0, 1.0), (0.055, 1.02), (0.12, 0.93), (0.19, 0.72), (0.235, 0.44), (0.25, 0.14)]
    egg = lambda q: np.stack([np.cos(a) * 0.36 * q, np.zeros(n), np.sin(a) * 0.45 * q - 0.02 * np.sin(a)], 1)
    b.loft([egg(q) + (0, y - 0.02, 0) for y, q in dome], 'gear', 'body', caps=(True, True))
    b.loft([egg(q) + (0, y, 0) for y, q in ((-0.105, 0.5), (-0.095, 0.82), (-0.05, 0.96), (-0.015, 0.97))], 'soft', 'body')
    b.loft([egg(q) + (0, y, 0) for y, q in ((-0.045, 1.0), (-0.035, 1.09), (0.0, 1.11), (0.032, 1.05), (0.038, 0.98))], 'mark', 'body')
    if not b.level:
        lift = lambda x, z: float(np.interp(min(1.0, math.hypot(x / 0.36, z / 0.45)), [q for _, q in dome[::-1]], [y for y, _ in dome[::-1]])) - 0.016
        for x, z, r in ((0, -0.2, 0.082), (0, 0.0, 0.09), (0, 0.205, 0.08), (0.165, -0.105, 0.07), (-0.165, -0.105, 0.07), (0.165, 0.115, 0.07), (-0.165, 0.115, 0.07)):
            up = unit((x * 3.4, 1, z * 2.4))
            b.bead((x, lift(x, z) - 0.004, z), r, 'bell', 'body', 6, 4, (1, 0.24, 1.1), up=up)
    b.tube([(0, 0.0, -0.32), (0, 0.025, -0.43), (0, 0.055, -0.5)], [0.1, 0.09, 0.092], 'fur', ('body', 'neck', 'head'), [0.3, 1, 2], n=10)
    b.bead((0, 0.08, -0.565), 0.125, 'fur', 'head', 14, 9, (1, 0.94, 1.1))
    b.bead((0, 0.036, -0.625), 0.085, 'fur', 'jaw', 10, 5, (1, 0.5, 0.9))
    smile(b, ((0, 0.045, -0.708), (0.05, 0.043, -0.692), (0.085, 0.056, -0.652), (0.104, 0.074, -0.61)), 0.0062)
    cheeks(b, (0.108, 0.062, -0.582), 0.023, (0.9, -0.05, -0.42))
    b.leaf((0, -0.03, 0.42), (0, -0.045, 0.56), 0.05, 0.03, 'fur', 'tail', facing=(0, 1, 0), shape=((0, 1), (0.5, 0.7), (1, 0.1)), n=6)
    for s, side in SIDES:
        b.eye(at(s, 0.092, 0.118, -0.632), 0.034, at(s, 0.72, 0.14, -0.66), tall=1.2)
        b.leaf(at(s, 0.26, -0.03, -0.27), at(s, 0.79, -0.05, -0.05), 0.12, 0.03, 'fur', (f'fin{side}', f'tip{side}'), facing=(0, 1, 0), shape=((0, 0.62), (0.28, 0.95), (0.6, 0.92), (0.85, 0.58), (1, 0.14)), n=9, bow=0.02)
        b.leaf(at(s, 0.2, -0.035, 0.32), at(s, 0.4, -0.05, 0.54), 0.085, 0.028, 'fur', f'hind{side}', facing=(0, 1, 0), shape=((0, 0.7), (0.4, 1.0), (0.75, 0.8), (1, 0.2)), n=8)


BACKBONE = ('tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'body', 'chest', 'neck1')


def brace(s, base, tall, bulge):
    q = np.linspace(0, 1, 13)
    out = []
    for t in q:
        cusp = math.exp(-((t - 0.5) / 0.085) ** 2)
        ends = 1 - smoothstep(0.0, 0.2, t) + smoothstep(0.8, 1.0, t)
        x = base[0] + bulge * (0.62 + 0.5 * cusp - 0.62 * ends)
        out.append((s * x, base[1] + tall * t, base[2] + 0.16 * tall * t + 0.1 * tall * t * t))
    return out


def smoothstep(a, c, v):
    v = min(1, max(0, (v - a) / (c - a)))
    return v * v * (3 - 2 * v)


LEAD = [(0.14, 0.2, -0.38), (0.48, 0.3, -0.46), (0.82, 0.38, -0.54), (1.1, 0.4, -0.6), (1.38, 0.39, -0.62), (1.68, 0.36, -0.54), (1.98, 0.32, -0.38), (2.24, 0.28, -0.14), (2.47, 0.24, 0.17)]
TRAIL = [(0.14, 0.06, 0.5), (0.42, 0.14, 0.44), (0.72, 0.22, 0.72), (1.0, 0.27, 0.52), (1.32, 0.26, 0.86), (1.62, 0.28, 0.58), (1.94, 0.24, 0.76), (2.2, 0.26, 0.44), (2.48, 0.236, 0.2)]
OWN = [0, 0.2, 0.55, 1.1, 1.6, 2.1, 2.6, 3, 3]


def sail(u, t, lift=0.0):
    lead, trail = np.array(LEAD), np.array(TRAIL)
    steps = np.arange(len(lead))
    p, q = (np.array([np.interp(u, steps, side[:, i]) for i in range(3)]) for side in (lead, trail))
    spot = p + (q - p) * t
    spot[1] += math.sin(t * math.pi) * 0.1 + lift
    return spot


def membrane(b, s, n):
    tie = tuple(f'wing{i}{n}' for i in (1, 2, 3, 4))
    keep = (0, 2, 3, 4, 5, 6, 7, 8) if b.level else range(9)
    a = np.linspace(0, TAU, b.few(14, 8), endpoint=False)
    rings = [np.array([at(s, *sail(u, 0.5 - 0.5 * math.cos(w), math.sin(w) * 0.017)) for w in a]) for u in keep]
    b.loft(rings, 'gear', tie, [OWN[u] for u in keep])
    radii = [0.15, 0.115, 0.098, 0.082, 0.08, 0.06, 0.048, 0.037, 0.02]
    pick = (0, 2, 4, 6, 8) if b.level else range(9)
    b.tube([at(s, LEAD[u][0], LEAD[u][1] + 0.01, LEAD[u][2] + 0.02) for u in pick], [radii[u] for u in pick], 'fur', tie, [OWN[u] for u in pick], n=8)
    b.tube([at(s, 1.38, 0.42, -0.62), at(s, 1.42, 0.49, -0.75), at(s, 1.51, 0.49, -0.85)], [0.06, 0.048, 0.016], 'horn', f'wing3{n}', n=7)
    for start, end, r in ((4, 4, 0.036), (4.1, 6, 0.034), (2, 2, 0.036)):
        steps = np.linspace(0.03, 0.985, 4 if b.level else 6)
        across = [start + (end - start) * min(1, t * 1.5) ** 0.8 for t in steps]
        b.tube([at(s, *sail(u, t, 0.004)) for u, t in zip(across, steps)], np.linspace(r, r * 0.45, len(steps)), 'fur', tie, [float(np.interp(u, np.arange(9), OWN)) for u in across], n=6)


def dragon(b):
    rows = [(0.6, 0.02, 0.22, 0.21), (0.42, 0.0, 0.31, 0.3), (0.16, -0.01, 0.37, 0.355), (-0.12, 0.0, 0.385, 0.37), (-0.38, 0.045, 0.35, 0.345), (-0.56, 0.11, 0.27, 0.28), (-0.66, 0.16, 0.14, 0.15)]
    belly = lambda t, k: 'soft' if 0.57 < k < 0.93 else 'fur'
    b.loaf(rows, belly, ('tail1', 'body', 'chest', 'neck1'), 18, under=1.0)
    tail = [(0.5, 0.235), (0.86, 0.185), (1.22, 0.142), (1.56, 0.106), (1.88, 0.078), (2.12, 0.058)]
    b.tube([(0, 0.02, z) for z, _ in tail], [r for _, r in tail], lambda t, k: 'soft' if abs(k - 0.75) < 0.14 and t < 0.8 else 'fur', ('body', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'fan'), [0.8, 1.6, 2.6, 3.6, 4.6, 5.6], n=12, ends=(False, True), out=(0, 1, 0))
    b.tube([(0, 0.1, -0.5), (0, 0.23, -0.7), (0, 0.38, -0.87), (0, 0.5, -0.97)], [0.24, 0.2, 0.18, 0.18], lambda t, k: 'soft' if abs(k - 0.75) < 0.14 else 'fur', ('chest', 'neck1', 'neck2', 'head'), [0.4, 1.2, 2.2, 3], n=14, out=(0, 1, 0))
    b.loaf([(-0.72, 0.62, 0.07, 0.07), (-0.75, 0.62, 0.21, 0.2), (-0.86, 0.64, 0.335, 0.3), (-1.02, 0.635, 0.375, 0.32), (-1.17, 0.6, 0.345, 0.285), (-1.3, 0.555, 0.275, 0.215), (-1.41, 0.535, 0.24, 0.18), (-1.49, 0.53, 0.185, 0.135), (-1.53, 0.53, 0.09, 0.068)], 'fur', 'head', 20)
    b.loaf([(-1.0, 0.425, 0.215, 0.1), (-1.15, 0.415, 0.25, 0.125), (-1.32, 0.425, 0.23, 0.11), (-1.44, 0.445, 0.17, 0.08), (-1.49, 0.455, 0.075, 0.036)], 'soft', 'jaw', 14)
    smile(b, ((0, 0.463, -1.515), (0.14, 0.458, -1.47), (0.225, 0.455, -1.35), (0.288, 0.47, -1.2), (0.335, 0.53, -1.08)), 0.0125)
    cheeks(b, (0.312, 0.52, -1.15), 0.062, (0.92, -0.08, -0.38))
    for q, (y, z, r) in enumerate(((0.545, -0.66, 0.05), (0.44, -0.52, 0.062), (0.41, -0.32, 0.075), (0.385, -0.1, 0.08), (0.36, 0.14, 0.078), (0.31, 0.38, 0.07), (0.25, 0.62, 0.06), (0.21, 0.86, 0.052), (0.17, 1.1, 0.045), (0.135, 1.34, 0.038), (0.11, 1.58, 0.032))):
        if b.level and q % 2:
            continue
        tie = ('neck1', 'chest', 'chest', 'body', 'body', 'body', 'tail1', 'tail2', 'tail2', 'tail3', 'tail4')[q]
        b.leaf((0, y - r * 0.55, z - r * 0.3), (0, y + r * 1.5, z + r * 1.2), r * 1.15, r * 0.62, 'mark', tie, facing=(1, 0, 0), shape=((0, 1.0), (0.4, 0.86), (0.75, 0.5), (1, 0.16)), n=7)
    for s, _ in SIDES:
        b.leaf((0, 0.02, 2.02), (s * 0.46, 0.03, 2.5), 0.23, 0.022, 'gear', 'fan', facing=(0, 1, 0), shape=((0, 0.5), (0.3, 0.96), (0.62, 1.0), (0.86, 0.6), (1, 0.1)), n=9)
        b.tube([(0, 0.022, 2.05), (s * 0.2, 0.045, 2.22), (s * 0.4, 0.034, 2.43)], [0.042, 0.028, 0.014], 'fur', 'fan', n=6)
    b.bead((0, 0.862, -1.12), 0.068, 'bell', 'head', 12, 7, (1, 0.86, 1), up=(0, 0.72, -0.7))
    for s, n in SIDES:
        path = brace(s, (0.135, 0.84, -0.9), 0.62, 0.17)
        radii = [0.066, 0.066, 0.063, 0.06, 0.057, 0.06, 0.062, 0.055, 0.049, 0.046, 0.043, 0.038, 0.026]
        pick = range(13) if not b.level else (0, 3, 5, 6, 7, 9, 12)
        b.tube([path[i] for i in pick], [radii[i] for i in pick], 'horn', 'head', None, n=8, out=(0, 0, 1))
        b.leaf(at(s, 0.28, 0.66, -0.94), at(s, 0.7, 0.76, -0.74), 0.13, 0.038, 'fur', f'ear{n}', facing=(0.1 * s, 0.35, -1), shape=((0, 0.5), (0.3, 1.0), (0.62, 0.84), (0.86, 0.45), (1, 0.08)), n=9)
        if not b.level:
            b.leaf(at(s, 0.325, 0.675, -0.965), at(s, 0.64, 0.75, -0.785), 0.08, 0.029, 'gear', f'ear{n}', facing=(0.1 * s, 0.35, -1), shape=((0, 0.5), (0.3, 1.0), (0.62, 0.84), (1, 0.1)), n=7)
        b.eye(at(s, 0.232, 0.715, -1.235), 0.118, at(s, 0.56, 0.24, -0.79), tall=1.22, deep=0.42, fine=(18, 9))
        b.bead(at(s, 0.088, 0.682, -1.432), 0.034, 'dark', 'head', 9, 4, (1, 0.5, 0.8), up=at(s, 0.25, 0.8, -0.55))
        if not b.level:
            b.leaf(at(s, 0.13, 0.47, -1.475), at(s, 0.135, 0.395, -1.487), 0.03, 0.022, 'white', 'head', facing=(0, 0, -1), shape=((0, 1), (0.5, 0.7), (1, 0.08)), n=6)
        membrane(b, s, n)
        b.bead(at(s, 0.24, -0.12, -0.34), 0.13, 'fur', f'arm{n}', 10, 6, (0.8, 1.1, 1))
        b.tube([at(s, 0.26, -0.16, -0.36), at(s, 0.28, -0.32, -0.32), at(s, 0.25, -0.4, -0.42)], [0.1, 0.082, 0.078], 'fur', f'arm{n}', n=8)
        b.bead(at(s, 0.27, -0.1, 0.3), 0.18, 'fur', f'leg{n}', 11, 6, (0.72, 1.05, 1.1))
        b.tube([at(s, 0.28, -0.16, 0.34), at(s, 0.3, -0.33, 0.44), at(s, 0.28, -0.42, 0.36)], [0.13, 0.1, 0.09], 'fur', f'leg{n}', n=8)
        for foot, tie in (((0.25, -0.43, -0.45), f'arm{n}'), ((0.28, -0.45, 0.32), f'leg{n}')):
            b.bead(at(s, *foot), 0.09, 'fur', tie, 10, 5, (1, 0.62, 1.25))
            for x in ((-0.05, 0, 0.05) if not b.level else ()):
                b.bead(at(s, foot[0] + x, foot[1] - 0.015, foot[2] - 0.105 + abs(x) * 0.3), 0.026, 'horn', tie, 7, 4, (0.9, 0.8, 1.3))


ZOO = {'gull': gull, 'dove': dove, 'toucan': toucan, 'macaw': macaw, 'owl': owl, 'goose': goose, 'penguin': penguin, 'dolphin': dolphin, 'whale': whale, 'turtle': turtle, 'dragon': dragon}


def bones(name):
    return RIGS[name]


def beast(name, level=0):
    b = Beast(RIGS[name], level, 0.5)
    b.id = name
    ZOO[name](b)
    return b


def faces(b):
    return {part: sum(len(p.faces) for p in b.pieces if p.part == part) for part in ('body', 'plain', 'crown')}
