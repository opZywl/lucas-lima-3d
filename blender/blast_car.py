import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blast_clay import *

BODY, TRIM = 0.5, 1.0
WHITE = '#ffffff'
RUBBER, TREAD, STEEL, DARK, GLASS = '#2f2942', '#453d5e', '#fff8ee', '#3b3356', '#bfcaff'
LAMP, RED, BRASS_TONE = '#ffe36b', '#ff5a38', '#ffc13d'


def wheel():
    c = Clay('wheel', half=[0.17, 0.42, 0.42])
    seg = 32
    lug = lambda j, i: 0.03 if 3 <= j <= 6 and (i // 2) % 2 == (0 if j < 5 else 1) else 0
    profile = [(0.245, 0.10), (0.29, 0.155), (0.36, 0.165), (0.398, 0.135), (0.41, 0.05), (0.41, 0.0), (0.41, -0.05), (0.398, -0.135), (0.36, -0.165), (0.29, -0.155), (0.245, -0.10)]
    side = lambda j, i: 1 if 3 <= j <= 6 else 0
    m = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    c.add(lathe(profile, seg, paint=side, swell=lug), [RUBBER, TREAD], matrix=m, angle=32)
    dish = [(0.258, 0.13), (0.25, 0.095), (0.215, 0.05), (0.12, 0.085), (0.085, 0.1), (0.08, 0.125), (0, 0.13)]
    c.add(lathe(dish, 24, paint=lambda j, i: 1 if j >= 4 else 0), [STEEL, DARK], matrix=m, angle=34)
    c.add(lathe([(0.258, -0.13), (0.25, -0.08), (0, -0.06)], 24), DARK, matrix=m, angle=34)
    for k in range(8):
        a = TAU * k / 8
        hole = globe((0.036, 0.014), [0, 90], 8)
        c.add(hole, DARK, matrix=m @ Matrix.Translation((math.cos(a) * 0.17, 0.066, math.sin(a) * 0.17)) @ Matrix.Rotation(a, 4, 'Y').inverted() @ Matrix.Rotation(0.32, 4, 'Z'), angle=60)
    return c


def bonnet():
    c = Clay('bonnet', half=[0.76, 0.1, 0.52])
    bend = lambda z: 0.11 * math.cos(z * 2.6) - 0.05
    rows = []
    zs = np.linspace(-0.52, 0.52, 9)
    for z in zs:
        y = bend(z)
        w = 0.74 + 0.02 * (z + 0.52)
        rows.append([(-w, y - 0.05, z), (-w - 0.02, y, z), (-w + 0.04, y + 0.055, z), (-0.5, y + 0.075, z), (0.5, y + 0.075, z), (w - 0.04, y + 0.055, z), (w + 0.02, y, z), (w, y - 0.05, z)])
    first = [tuple(np.mean(rows[0], 0))] * 8
    last = [tuple(np.mean(rows[-1], 0))] * 8
    bm = grid([first, *rows, last], paint=lambda j, i: 1 if i == 7 else 2 if i in (1, 5) else 0)
    c.add(bm, [WHITE, '#6b6490', WHITE], angle=36, mark=[BODY, 0, TRIM])
    for x in (-0.24, 0.24):
        for k in range(3):
            z = -0.05 + k * 0.1
            c.add(rbox((0.26, 0.03, 0.045), 0.012), DARK, at=(x, bend(z) + 0.082, z), angle=30)
    return c


def door():
    c = Clay('door', half=[0.09, 0.56, 0.5])
    low = [(-0.48, -0.55), (0.42, -0.55), (0.48, -0.49), (0.48, 0.06), (-0.5, 0.06), (-0.5, -0.5)]
    c.add(slab(low, 0.13, 0.028, 1, side=0), WHITE, turn=(0, math.pi / 2, 0), angle=34, mark=BODY)
    c.add(rbox((0.145, 0.05, 0.98), 0.012), WHITE, at=(0, 0.075, 0.01), angle=34, mark=TRIM)
    bar = lambda a, b, r=0.05: tube([(0, a[1], a[0]), (0, b[1], b[0])], r, 6, flat=0.8)
    for a, b in (((-0.46, 0.08), (-0.22, 0.54)), ((-0.24, 0.54), (0.45, 0.54)), ((0.45, 0.56), (0.45, 0.08))):
        c.add(bar(a, b), WHITE, angle=60, mark=BODY)
    glass = [(-0.42, 0.1), (0.43, 0.1), (0.43, 0.51), (-0.2, 0.51)]
    c.add(slab([(-x, y) for x, y in glass][::-1], 0.03, 0, side=0), GLASS, turn=(0, math.pi / 2, 0), angle=30)
    c.add(rbox((0.05, 0.045, 0.17), 0.015), DARK, at=(0.085, -0.03, 0.33), angle=30)
    c.add(rbox((0.05, 0.045, 0.17), 0.015), DARK, at=(-0.085, -0.03, 0.33), angle=30)
    c.add(rbox((0.2, 0.17, 0.1), 0.03), DARK, at=(0.17, 0.16, -0.36), angle=30)
    return c


def roof():
    c = Clay('roof', half=[0.78, 0.13, 1.12])
    c.add(rbox((1.52, 0.13, 2.24), 0.05, 2), WHITE, at=(0, -0.03, 0), angle=40, mark=TRIM)
    c.add(rbox((1.36, 0.04, 2.08), 0.0), '#6b6490', at=(0, -0.105, 0), angle=30)
    y = 0.12
    for x in (-0.58, 0.58):
        c.add(tube([(x, y, -0.95), (x, y, 0.95)], 0.032, 6), DARK, angle=80)
        for z in (-0.8, 0, 0.8):
            c.add(rbox((0.05, 0.12, 0.07), 0), DARK, at=(x, 0.07, z), angle=30)
    for z in np.linspace(-0.92, 0.92, 7):
        c.add(tube([(-0.6, y, z), (0.6, y, z)], 0.024, 5), DARK, angle=80)
    c.add(rbox((1.1, 0.1, 0.09), 0.025), DARK, at=(0, 0.17, -0.98), angle=30)
    for k in range(5):
        c.add(globe((0.045, 0.03), [0, 45, 90], 8), LAMP, matrix=Matrix.Translation((-0.42 + k * 0.21, 0.17, -1.024)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), angle=80)
    return c


def bumper():
    c = Clay('bumper', half=[0.9, 0.15, 0.16])
    outline = [(-0.9, 0.12), (-0.78, -0.12), (0.78, -0.12), (0.9, 0.12), (0.84, 0.16), (-0.84, 0.16)]
    m = Matrix.Rotation(-math.pi / 2, 4, 'X')
    c.add(slab(outline, 0.2, 0.035, 1, side=0), DARK, at=(0, -0.03, 0), matrix=Matrix.Translation((0, -0.03, 0)) @ m, angle=34)
    c.add(tube(curve([(-0.42, 0.02, -0.12), (-0.4, 0.3, -0.13), (-0.3, 0.38, -0.12), (0.3, 0.38, -0.12), (0.4, 0.3, -0.13), (0.42, 0.02, -0.12)], 14), 0.034, 6), '#51487a', angle=80)
    for x in (-0.62, 0.62):
        c.add(lathe([(0, 0.05), (0.07, 0.05), (0.09, 0.0), (0.075, -0.05)], 10), [LAMP], matrix=Matrix.Translation((x, 0.02, -0.15)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), angle=50)
        c.add(tube(curve([(x * 0.62 + math.cos(a) * 0.055, -0.13 + math.sin(a) * 0.07, -0.13) for a in np.linspace(0, TAU, 9)[:-1]], 10, closed=True), 0.02, 5, closed=True), STEEL, angle=80)
    return c


def steering():
    c = Clay('steering', half=[0.26, 0.05, 0.26])
    ring = [(math.cos(a) * 0.24, 0, math.sin(a) * 0.24) for a in np.linspace(0, TAU, 21)[:-1]]
    c.add(tube(ring, 0.036, 7, closed=True), DARK, angle=80)
    for k in range(3):
        a = math.pi / 2 + TAU * k / 3
        c.add(tube([(0, -0.02, 0), (math.cos(a) * 0.235, 0, math.sin(a) * 0.235)], 0.026, 6, flat=0.7), STEEL, angle=60)
    c.add(lathe([(0.075, -0.05), (0.08, 0.01), (0.05, 0.04), (0, 0.045)], 12), RED, angle=50)
    c.add(tube([(0, -0.05, 0), (0, -0.34, 0)], 0.032, 6), '#6b6490', angle=80)
    return c


def spring():
    c = Clay('spring', half=[0.12, 0.27, 0.12])
    turns = 4
    path = [(math.cos(a) * 0.105, -0.24 + 0.48 * a / (TAU * turns), math.sin(a) * 0.105) for a in np.linspace(0, TAU * turns, turns * 9 + 1)]
    c.add(tube(path, 0.03, 6), RED, angle=80)
    return c


PIECES = [wheel, bonnet, door, roof, bumper, steering, spring]

if __name__ == '__main__':
    made = [make().bake(reach=0.5, rays=32, power=0.75) for make in PIECES]
    write(os.path.join(OUT, 'car.glb'), made)
    if 'shot' in kit.args():
        for c in made:
            c.mesh['c'][:, :3] = np.where(c.mesh['w'][:, None] == 0.5, kit.linear('#2b2740'), c.mesh['c'][:, :3])
        spots = [(-3.4, 0.45, 0), (-2.0, 0.3, 0), (-0.5, 0.6, 0), (1.3, 0.3, 0), (3.4, 0.3, 0), (4.8, 0.4, 0), (5.6, 0.3, 0)]
        show(made, 'notes/bombas/m_car.jpg', spots, (0.8, 3.4, 9.5), (1.0, 0.35, 0), lens=42, size=(1700, 560), turns=[0.7, 0.5, 1.2, 0.6, 0.35, 0.2, 0])
