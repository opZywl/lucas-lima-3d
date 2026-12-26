import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blast_clay import *

MID = 0.5
BASE = 0.4
COLUMNS = 76
ROWS = 17
RIBS = 46
CREAM, LIP, UNDER = '#fff1da', '#ffdcae', '#f2b98a'
KNIT = ['#3a3450', '#9a96b6', '#d6d3e6', '#ff4f2b', '#29233f']
PATTERN = [4, 0, 1, 0, 0, 2, 0, 3, 3, 0, 1, 0, 2, 0, 0, 1, 4]
OUTLINE = [(0, 1.42), (0.29, 1.3), (0.42, 0.95), (0.4, 0.42), (0.47, -0.1), (0.56, -0.62), (0.5, -1.08), (0.27, -1.42), (-0.05, -1.52), (-0.35, -1.32), (-0.49, -0.9), (-0.47, -0.4), (-0.37, 0.12), (-0.37, 0.6), (-0.41, 1.0), (-0.28, 1.3)]
COLLAR = [(0, 1.24, 1.25), (0.17, 1.16, 1.1), (0.255, 1.02, 0.74), (0.21, 1.06, 0.34), (0, 1.15, 0.1), (-0.21, 1.06, 0.34), (-0.255, 1.02, 0.74), (-0.17, 1.16, 1.1)]


def soft(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def rise(z):
    return 0.13 * soft(-0.75, -1.55, z) ** 1.2 + 0.05 * soft(1.05, 1.5, z)


def around(count):
    return curve([(x, 0, z) for x, z in OUTLINE], count, closed=True)


def facing(loop):
    ahead = np.roll(loop, -1, 0) - np.roll(loop, 1, 0)
    out = np.stack([ahead[:, 2], np.zeros(len(loop)), -ahead[:, 0]], 1)
    out /= np.linalg.norm(out, axis=1)[:, None]
    if (out * (loop - loop.mean(0))).sum() < 0:
        out = -out
    return out


def upper():
    low = around(COLUMNS)
    top = curve(COLLAR, COLUMNS, closed=True)
    out = facing(low)
    rows = []
    for j in range(ROWS + 1):
        row = []
        for i in range(COLUMNS):
            o, q, n = low[i], top[i], out[i]
            u = i / COLUMNS
            sway = 0.021 * math.sin(TAU * u * 9 + j * 0.9) + 0.012 * math.sin(TAU * u * 4 - j * 0.6)
            v = j / ROWS + sway * math.sin(math.pi * j / ROWS)
            toe, heel = soft(0.15, -1.15, o[2]), soft(0.8, 1.35, o[2])
            y = BASE + rise(o[2])
            a = np.array((o[0] - n[0] * 0.02, y, o[2] - n[2] * 0.02))
            b = a + np.array((n[0] * (0.1 - 0.05 * toe), 0.36 + 0.07 * toe - 0.05 * heel, n[2] * (0.1 - 0.04 * toe + 0.03 * heel)))
            side = q + np.array((n[0] * 0.13, -0.22, n[2] * 0.13))
            slope = np.array((q[0] + o[0] * 0.42, 0.83, -0.62 + (q[2] - 0.1) * 0.4))
            c = side + (slope - side) * toe
            k = 1 - v
            p = a * k ** 3 + b * 3 * k * k * v + c * 3 * k * v * v + q * v ** 3
            tone = tone_at(j, low[i][2])
            puff = 0.012 if tone in (1, 2, 3) else 0
            row.append(p + n * puff * math.sin(math.pi * min(1, v * 1.2)))
        rows.append(row)
    mids = [(low[i][2] + low[(i + 1) % COLUMNS][2]) / 2 for i in range(COLUMNS)]
    return grid(rows, lambda j, i: tone_at(j, mids[i]))


def tone_at(j, z):
    tone = PATTERN[min(j, ROWS - 1)]
    if tone == 3 and z < (-0.62 if j == 7 else -0.3):
        return 0
    return tone


def sole():
    count = RIBS * 2
    low = around(count)
    out = facing(low)
    level = [(0.0, -0.09, 0), (0.035, 0.012, 0.5), (0.08, 0.06, 1), (0.31, 0.075, 1), (0.355, 0.085, 0), (0.43, 0.09, 0), (0.468, 0.05, 0), (0.47, -0.05, 0)]
    rows = [[(0, 0.012, 0)] * count]
    for y, push, rib in level:
        row = []
        for i in range(count):
            z = low[i][2]
            k = push + rib * (0.026 if i % 2 else -0.02)
            row.append((low[i][0] + out[i][0] * k, y + rise(z), z + out[i][2] * k))
        rows.append(row)
    return grid(rows, lambda j, i: 2 if j < 2 else 1 if j >= 5 else 0)


def lining():
    top = curve(COLLAR, 32, closed=True)
    middle = np.array((0, 0, 0.68))
    rows = []
    for y, k in ((None, 1.0), (0.9, 0.86), (0.62, 0.92)):
        rows.append([(middle[0] + (p[0] - middle[0]) * k, p[1] - 0.02 if y is None else y, middle[2] + (p[2] - middle[2]) * k) for p in top])
    rows.append([(0, 0.6, 0.68)] * 32)
    bm = grid(rows)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def cord(points, count=6, radius=0.042, seg=6):
    return tube(curve(points, count), radius, seg)


def shoe():
    c = Clay('shoe')
    body = upper()
    tree = BVHTree.FromBMesh(body)

    def skin(x, z, off=0.0):
        hit = tree.ray_cast(Vector((x, 4, z)), Vector((0, -1, 0)))
        return (hit[0].y if hit[0] is not None else 1.1) + off

    c.add(body, KNIT, angle=64)
    c.add(sole(), [CREAM, LIP, UNDER], angle=33)
    c.add(lining(), '#352c50', angle=60)
    c.add(tube(curve(COLLAR, 34, closed=True), 0.066, 8, closed=True), KNIT[4], angle=80)

    tongue = curve([(0, skin(0, -0.3, -0.01), -0.3), (0, 1.13, 0.02), (0, 1.32, 0.12), (0, 1.47, 0.14)], 8)
    c.add(tube(tongue, [0.15, 0.17, 0.18, 0.19, 0.195, 0.195, 0.185, 0.16], 12, flat=0.34, up=(0, 0.35, -0.94), paint=lambda j, i: 1 if j >= 6 else 0), [KNIT[1], KNIT[3]], angle=60)

    steps = [-0.86, -0.69, -0.52, -0.35, -0.18]
    wide = [0.165, 0.18, 0.195, 0.205, 0.21]

    def eye(k, s, off=0.012):
        x = s * wide[k]
        return (x, skin(x, steps[k], off), steps[k])

    def over(a, b):
        spots = []
        for t in (0, 0.25, 0.5, 0.75, 1):
            x, z = a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t
            spots.append((x, skin(x, z, 0.012 + 0.04 * math.sin(math.pi * t)), z))
        return spots

    c.add(cord(over(eye(0, -1), eye(0, 1))), CREAM, angle=80)
    for k in range(4):
        c.add(cord(over(eye(k, -1), eye(k + 1, 1))), CREAM, angle=80)
        c.add(cord(over(eye(k, 1), eye(k + 1, -1))), CREAM, angle=80)
    for k in range(5):
        for s in (-1, 1):
            x, y, z = eye(k, s, 0)
            c.add(globe((0.056, 0.03), [0, 45, 90], 8), KNIT[3], at=(x, y, z), turn=(-0.5, 0, -s * 0.5), angle=80)

    knot = (0, skin(0, -0.1, 0.06), -0.1)
    c.add(globe((0.075, 0.06), [-90, -35, 10, 50, 90], 8), CREAM, at=knot, angle=80)
    for s in (-1, 1):
        x, y, z = knot
        loop = [(x + s * 0.03, y, z), (s * 0.2, y + 0.1, z - 0.12), (s * 0.42, y + 0.02, z - 0.13), (s * 0.46, y - 0.09, z - 0.0), (s * 0.28, y + 0.0, z + 0.05), (x + s * 0.03, y, z)]
        c.add(cord(loop, 12, 0.036), CREAM, angle=80)
        tail = [(x + s * 0.02, y, z), (s * 0.13, y + 0.02, z - 0.16), (s * 0.27, skin(s * 0.27, z - 0.3, 0.05), z - 0.3), (s * 0.4, skin(s * 0.38, z - 0.36, 0.0), z - 0.36)]
        c.add(cord(tail, 7, 0.033), CREAM, angle=80)
        c.add(tube([tail[-1], (s * 0.47, tail[-1][1] - 0.075, z - 0.38)], 0.04, 6), KNIT[3], angle=80)

    pull = curve([(0, 0.88, 1.37), (0, 1.02, 1.56), (0, 1.26, 1.6), (0, 1.4, 1.46), (0, 1.3, 1.26)], 10)
    c.add(tube(pull, 0.085, 8, flat=0.36, up=[p - np.array((0, 1.12, 1.34)) for p in pull]), KNIT[3], angle=60)

    ring = around(18)
    out = facing(ring)
    under = [[p[0] + n[0] * 0.0, rise(p[2]), p[2]] for p, n in zip(ring, out)]
    rim = [[p[0] + n[0] * 0.08, 0.46 + rise(p[2]), p[2] + n[2] * 0.08] for p, n in zip(ring, out)]
    front = [[p[0] * 0.98, 0.46 + rise(p[2]), p[2]] for p in ring if p[2] < 0.3] + [[x, skin(x, z), z] for z in (-1.2, -0.7, -0.2) for x in (-0.22, 0, 0.22)]
    back = [[p[0] * 0.98, 0.46, p[2]] for p in ring if p[2] > -0.35] + [list(p) for p in curve(COLLAR, 10, closed=True)]
    flat = lambda points: [round(float(v) - (MID if i % 3 == 1 else 0), 3) for i, v in enumerate(np.array(points).ravel())]
    c.extras.update(rest=MID, hulls=[flat(under + rim), flat(front), flat(back)])
    c.corners = [(co - np.array((0, MID, 0)), n, k, w) for co, n, k, w in c.corners]
    return c.bake(reach=0.42, rays=40, power=0.8)


if __name__ == '__main__':
    made = shoe()
    write(os.path.join(OUT, 'shoe.glb'), [made])
    if 'shot' in kit.args():
        show([made] * 3, 'notes/bombas/m_shoe.jpg', [(-2.3, MID, 0), (1.6, MID, 0.4), (5.4, MID, -0.2)], (0.6, 2.7, 7.4), (0.9, 0.55, 0), lens=36, size=(1700, 640), turns=[0.9, 2.5, -1.35])
