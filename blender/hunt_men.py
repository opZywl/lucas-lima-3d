import math
import numpy as np
from hunt_props import bucket
from hunt_shape import TAU, flow, vec

ZONES = ['coat', 'trim', 'skin', 'hair', 'scarf', 'nose', 'boots', 'helmet', 'ink', 'white', 'wood', 'glow']
BONES = [
    ('hips', None, 0, 0.66, 0),
    ('chest', 'hips', 0, 0.78, 0),
    ('head', 'chest', 0, 1.3, 0),
    ('hat', 'head', 0, 1.58, 0),
    ('stache', 'head', 0, 1.36, -0.24),
    ('scarfA', 'chest', 0.12, 1.24, 0.2),
    ('scarfB', 'scarfA', 0.16, 0.98, 0.32),
    ('armL', 'chest', -0.31, 1.15, 0),
    ('handL', 'armL', -0.43, 0.88, -0.02),
    ('armR', 'chest', 0.31, 1.15, 0),
    ('handR', 'armR', 0.43, 0.88, -0.02),
    ('legL', 'hips', -0.14, 0.6, 0),
    ('footL', 'legL', -0.15, 0.32, 0),
    ('legR', 'hips', 0.14, 0.6, 0),
    ('footR', 'legR', 0.15, 0.32, 0),
    ('hem', 'hips', 0, 0.74, 0)
]
NECK = 1.3


def ovals(rows, n, turn=0.0):
    a = np.linspace(0, TAU, n, endpoint=False) + turn
    return np.array([[(math.cos(w) * rx + x, y, math.sin(w) * rz + z) for w in a] for y, rx, rz, x, z in rows])


def man(kit):
    kit.into('body')
    n = 12 if not kit.level else 7
    rows = [(0.36, 0.45, 0.4, 0, 0.02), (0.42, 0.44, 0.39, 0, 0.02), (0.74, 0.36, 0.31, 0, 0.0)]
    kit.loft(ovals(rows, n), lambda t, a: 'trim' if t < 0.4 else 'coat', ('hem', 'hem', 0), (False, False), crease=70)
    kit.loft(ovals([(0.73, 0.36, 0.31, 0, 0), (0.95, 0.345, 0.29, 0, 0), (1.12, 0.33, 0.265, 0, 0), (1.24, 0.24, 0.21, 0, 0), (1.3, 0.13, 0.13, 0, 0)], n), 'coat', ('hips', 'chest', 1), (False, True), crease=70, share=[0, 0.55, 1, 1, 1])
    under = ovals([(0.37, 0.42, 0.37, 0, 0.02), (0.6, 0.16, 0.14, 0, 0)], n)
    piece = kit.loft(under, 'ink', 'hem', (False, False))
    piece.faces = piece.faces[:, ::-1]
    kit.ring((0, 0.76, 0), 0.345, 0.045, 'boots', 'hips', 12, 5, stretch=(1.03, 0.89), tall=1.5)
    if not kit.level:
        kit.box((0, 0.76, -0.345), (0.07, 0.065, 0.03), 'trim', 'hips', 0.2)
        for y in (0.95, 1.1):
            kit.bead((0.02, y, -0.295 + (y - 0.95) * 0.1), (0.035, 0.035, 0.025), 'trim', 'chest', 6, 3)
        kit.bar((0.0, 0.42, -0.375), (0.01, 0.73, -0.32), 0.03, 0.03, 'trim', 'hem', 0)
    kit.ring((0, 1.255, 0), 0.215, 0.092, 'scarf', 'chest', 12, 6, tall=0.95, pitch=0.12)
    kit.tube([(0.1, 1.24, 0.24), (0.15, 1.1, 0.33), (0.17, 0.92, 0.36), (0.2, 0.72, 0.42)], [0.1, 0.11, 0.115, 0.12], 'scarf', ('scarfA', 'scarfB', 0), 6, flat=0.4, share=[0, 0.35, 0.8, 1], ref=(0, 0, 1))
    for s, side in ((-1, 'L'), (1, 'R')):
        leg, foot, arm, hand = f'leg{side}', f'foot{side}', f'arm{side}', f'hand{side}'
        kit.tube([(s * 0.14, 0.66, 0), (s * 0.145, 0.36, 0), (s * 0.15, 0.18, 0.01)], [0.125, 0.115, 0.11], 'boots', (leg, foot, 0), 7, share=[0, 0.5, 1], caps=(False, False))
        kit.lathe((s * 0.15, 0.0, 0.0), [(0.13, 0.12), (0.135, 0.3), (0.16, 0.34), (0.15, 0.36)], 'boots', foot, 8, caps=(False, True))
        kit.loft(np.array([[(s * 0.15 + math.cos(w) * 0.125 * k, y, math.sin(w) * 0.2 * k - 0.075) for w in np.linspace(0, TAU, 8 if not kit.level else 6, endpoint=False)] for y, k in ((0.0, 1.0), (0.09, 1.04), (0.17, 0.62))]), 'boots', foot, crease=60)
        kit.tube([(s * 0.25, 1.17, 0), (s * 0.35, 1.05, 0), (s * 0.43, 0.88, -0.02), (s * 0.47, 0.72, -0.05)], [0.12, 0.125, 0.125, 0.15], 'coat', (arm, hand, 0), 8 if not kit.level else 5, share=[0, 0.12, 0.5, 1], caps=(True, True), ref=(0, 0, 1))
        kit.tube([(s * 0.462, 0.745, -0.045), (s * 0.476, 0.69, -0.055)], [0.162, 0.168], 'trim', hand, 8, caps=(False, False), ref=(0, 0, 1))
        kit.bead((s * 0.485, 0.62, -0.06), (0.1, 0.115, 0.115), 'boots', hand, 8, 5)
        if not kit.level:
            kit.bead((s * 0.415, 0.65, -0.1), (0.045, 0.07, 0.05), 'boots', hand, 6, 4)
    kit.bead((0, 1.46, 0), (0.235, 0.245, 0.23), 'skin', 'head', 12, 8)
    kit.bead((0, 1.425, -0.255), (0.085, 0.08, 0.1), 'nose', 'head', 9, 6)
    for s in (1, -1):
        if not kit.level:
            kit.bead((s * 0.235, 1.44, 0.0), (0.045, 0.065, 0.05), 'skin', 'head', 6, 4)
        kit.bead((s * 0.098, 1.515, -0.185), (0.062, 0.066, 0.05), 'white', 'head', 8, 5)
        kit.bead((s * 0.09, 1.508, -0.228), (0.027, 0.032, 0.018), 'ink', 'head', 6, 4)
        kit.bar((s * 0.03, 1.548, -0.225), (s * 0.175, 1.592, -0.17), 0.05, 0.045, 'hair', 'head', 0, taper=0.6)
    kit.into('bucket')
    kit.push((0, 1.55, 0.01), pitch=0.06, roll=0.05)
    bucket(kit, 'hat', (0, 0, 0), 0.92, ('helmet', 'ink', 'trim'))
    kit.pop()
    kit.into('kettle')
    kit.lathe((0, 1.54, 0), [(0.3, 0.0), (0.285, 0.06), (0.29, 0.16), (0.24, 0.27), (0.08, 0.33)], 'helmet', 'hat', 11, caps=(False, True), least=7, crease=60)
    kit.bead((0, 1.9, 0), 0.055, 'trim', 'hat', 7, 4)
    kit.tube(flow([(0.27, 1.63, 0), (0.42, 1.68, 0), (0.47, 1.82, 0.0)], 5), [0.07, 0.055, 0.045, 0.045, 0.05], 'helmet', 'hat', 6)
    kit.ring((0, 1.555, 0), 0.295, 0.03, 'trim', 'hat', 12, 4)
    kit.into('pan')
    kit.lathe((0, 1.57, 0), [(0.33, 0.0), (0.34, 0.03), (0.3, 0.13), (0.1, 0.17)], 'helmet', 'hat', 11, caps=(False, True), least=7, crease=40)
    kit.tube([(0.05, 1.62, 0.3), (0.1, 1.64, 0.82)], [0.045, 0.035], 'wood', 'hat', 5)
    kit.lathe((0, 1.57, 0), [(0.3, 0.0), (0.27, 0.1)], 'ink', 'hat', 9, caps=(False, True))
    piece = kit.parts['pan'][-1]
    piece.faces = piece.faces[:, ::-1]
    kit.into('walrus')
    for s in (1, -1):
        kit.tube(flow([(0.0, 1.385, -0.29), (s * 0.13, 1.365, -0.285), (s * 0.27, 1.26, -0.23), (s * 0.31, 1.08, -0.24)], 7), [0.05, 0.075, 0.08, 0.07, 0.055, 0.04, 0.012], 'hair', 'stache', 6)
    kit.into('curl')
    for s in (1, -1):
        kit.tube(flow([(0.0, 1.37, -0.29), (s * 0.15, 1.33, -0.3), (s * 0.32, 1.36, -0.24), (s * 0.38, 1.47, -0.2), (s * 0.31, 1.51, -0.2)], 9), [0.045, 0.06, 0.06, 0.052, 0.045, 0.038, 0.032, 0.025, 0.01], 'hair', 'stache', 6)
    kit.into('beard')
    kit.loft(ovals([(1.4, 0.2, 0.1, 0, -0.16), (1.28, 0.21, 0.12, 0, -0.2), (1.1, 0.15, 0.1, 0.01, -0.27), (0.92, 0.03, 0.03, 0.03, -0.31)], 8 if not kit.level else 5), 'hair', 'stache', crease=70)
    kit.into('spoon')
    kit.tube([(0.485, 0.62, 0.3), (0.485, 0.66, -0.62)], [0.035, 0.032], 'wood', 'handR', 5)
    kit.bead((0.485, 0.67, -0.86), (0.17, 0.07, 0.25), 'wood', 'handR', 9, 4)
    kit.into('pole')
    kit.tube([(0.485, 0.0, -0.06), (0.485, 1.2, -0.07), (0.49, 2.3, -0.02)], [0.04, 0.037, 0.034], 'wood', 'handR', 5)
    kit.tube(flow([(0.49, 2.28, -0.02), (0.49, 2.46, -0.2), (0.49, 2.42, -0.46)], 5), 0.03, 'wood', 'handR', 5)
    kit.push((0.49, 2.38, -0.46), k=0.62)
    kit.lathe((0, 0, 0), [(0.1, 0.02), (0.15, -0.08), (0.34, -0.2), (0.32, -0.27)], 'helmet', 'handR', 6, crease=30)
    kit.lathe((0, 0, 0), [(0.23, -0.27), (0.31, -0.45), (0.29, -0.66), (0.2, -0.76)], 'glow', 'handR', 6, caps=(False, False))
    kit.lathe((0, 0, 0), [(0.27, -0.74), (0.27, -0.84), (0.12, -0.92)], 'helmet', 'handR', 6, caps=(False, True), crease=30)
    kit.pop()
    kit.into('scoop')
    kit.tube([(0.485, 0.62, 0.35), (0.485, 0.7, -1.35)], [0.036, 0.032], 'wood', 'handR', 5)
    kit.ring((0.485, 0.72, -1.72), 0.38, 0.035, 'wood', 'handR', 12, 4, pitch=0.1)
    if not kit.level:
        for i in range(6):
            a = i * TAU / 6
            kit.tube(flow([(0.485 + math.cos(a) * 0.38, 0.72, -1.72 + math.sin(a) * 0.38), (0.485 + math.cos(a) * 0.3, 0.4, -1.66 + math.sin(a) * 0.3), (0.5, 0.05, -1.55)], 4), 0.018, 'white', 'handR', 3, caps=(False, False))
        for y, r in ((0.5, 0.33), (0.27, 0.21)):
            kit.ring((0.49, y, -1.66), r, 0.016, 'white', 'handR', 10, 3)
    else:
        kit.lathe((0.485, 0.05, -1.6), [(0.04, 0.0), (0.3, 0.35), (0.38, 0.66)], 'white', 'handR', 5, caps=(False, False))
    kit.into('cone')
    kit.tube([(0.485, 0.62, -0.02), (0.485, 0.62, -0.2), (0.485, 0.62, -0.56)], [0.05, 0.075, 0.2], 'helmet', 'handR', 9, caps=(False, False), ref=(0, 1, 0))
    kit.tube([(0.485, 0.62, -0.56), (0.485, 0.62, -0.2)], [0.19, 0.06], 'ink', 'handR', 9, caps=(False, True), ref=(0, 1, 0))
    piece = kit.parts['cone'][-1]
    piece.faces = piece.faces[:, ::-1]
    kit.into('roll')
    kit.tube([(-0.52, 1.02, 0.37), (-0.2, 1.04, 0.39), (0.2, 1.02, 0.39), (0.52, 1.05, 0.37)], [0.13, 0.15, 0.15, 0.13], 'wood', 'chest', 8, ref=(0, 1, 0))
    for x in (-0.3, 0.3):
        kit.ring((x, 1.03, 0.385), 0.152, 0.028, 'white', 'chest', 8, 3, roll=math.pi / 2)
        kit.tube([(x, 1.17, 0.36), (x * 0.86, 1.27, 0.12), (x * 0.84, 1.18, -0.2), (x * 0.95, 0.86, -0.27)], 0.026, 'trim', 'chest', 4, caps=(False, False))
    if not kit.level:
        for i in range(4):
            kit.ring((-0.42 + 0.28 * i, 1.03, 0.385), 0.148, 0.014, 'white', 'chest', 7, 3, roll=math.pi / 2 + (0.45 if i % 2 else -0.45))
    kit.into('glass')
    kit.push((0.485, 0.62, -0.06), pitch=-2.72)
    kit.tube([(0, 0, 0.2), (0, 0, 0.02), (0, 0, 0.0), (0, 0, -0.24), (0, 0, -0.26), (0, 0, -0.56)], [0.045, 0.045, 0.06, 0.06, 0.077, 0.085], 'hair', 'handR', 8, ref=(0, 1, 0))
    for z, r in ((0.2, 0.055), (0.0, 0.068), (-0.25, 0.085), (-0.56, 0.1)):
        kit.ring((0, 0, z), r, 0.016, 'trim', 'handR', 8, 3, pitch=math.pi / 2)
    kit.pop()
    kit.into('board')
    kit.push((-0.485, 0.62, -0.06), pitch=-1.62)
    kit.box((0.06, 0.09, -0.14), (0.24, 0.018, 0.3), 'wood', 'handL', 0.2, pitch=0.42)
    kit.box((0.06, 0.112, -0.145), (0.2, 0.008, 0.25), 'white', 'handL', 0, pitch=0.42)
    if not kit.level:
        for a, b in (((-0.08, -0.02), (0.02, -0.22)), ((0.02, -0.22), (0.17, -0.2)), ((0.17, -0.2), (0.2, -0.04)), ((0.2, -0.04), (-0.08, -0.02)), ((0.0, -0.13), (0.05, -0.14)), ((0.11, -0.14), (0.15, -0.13))):
            lift = lambda x, z: (x, 0.125 - (z + 0.14) * math.tan(0.42), z - 0.005)
            kit.tube([lift(*a), lift(*b)], 0.009, 'ink', 'handL', 3, caps=(False, False))
    kit.pop()
    kit.push((0.485, 0.6, -0.1), pitch=-1.7)
    kit.tube([(0, 0.12, 0.06), (0, -0.06, -0.06)], [0.018, 0.012], 'trim', 'handR', 4)
    kit.pop()
    return {'reach': 0.42, 'detail': 110, 'hearth': 0.24}


MEN = {'man': (ZONES, BONES, man)}
