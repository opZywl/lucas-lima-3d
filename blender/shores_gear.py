import gzip, json, math, os, struct, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from happenings_clay import TAU, Clay, curve, globe, grid, lathe, oval, patch, rbox, show, slab, tube, write

OUT = os.path.join(kit.OUT, 'shores')
os.makedirs(OUT, exist_ok=True)
NOTES = os.path.join(kit.ROOT, 'notes', 'balao')
TINT = '#ff00ff'
CREAM = '#fff3dc'
CORAL = '#ff6048'
SUN = '#ffc83a'
TEAL = '#1fb8b0'
PLUM = '#5b4a9c'
INK = '#332b55'
STEEL = '#c3c8e4'
WOOD = '#e2a05c'
BARK = '#a8643a'
ROPE = '#f1d59c'
PINK = '#ff9a94'
BLUSH = '#ff7d86'
SNOW = '#fffaf2'

DOCK, FREE, KEEL = 4.4, 0.72, -0.98
SKIRT = DOCK + (FREE - KEEL) / math.tan(math.radians(16))
DECK = 4.7


def rad(*degrees):
    return tuple(math.radians(d) for d in degrees)


def polar(radius, degree, y=0.0):
    a = math.radians(degree)
    return (math.sin(a) * radius, y, math.cos(a) * radius)


def ringed(radius, tube_radius, seg=28, sides=10, stripes=0, squash=1.0):
    rows = []
    for j in range(sides + 1):
        t = TAU * j / sides
        rows.append([(math.sin(-TAU * i / seg) * (radius + math.cos(t) * tube_radius), math.sin(t) * tube_radius * squash, math.cos(-TAU * i / seg) * (radius + math.cos(t) * tube_radius)) for i in range(seg)])
    bm = grid(rows, (lambda j, i: (i * stripes // seg) % 2) if stripes else None)
    import bmesh
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def target(clay, y, edge, colors):
    radii = [0.0, 0.85, 1.75, 2.65, 3.55]
    profile = [(0, y)] + [(r, y) for r in radii[1:]] + [(edge - 0.16, y), (edge, y - 0.14), (edge, y - 0.42), (edge - 0.3, y - 0.5)]
    clay.add(lathe(profile, 40, lambda j, i: min(j, 5)), colors, angle=30)


def balloon():
    c = Clay('balloon')
    profile = [(1.02, 0), (1.3, 0.32), (2.0, 1.05), (2.95, 2.05), (3.72, 3.2), (4.18, 4.4), (4.3, 5.5), (4.1, 6.55), (3.55, 7.55), (2.65, 8.35), (1.55, 8.9), (0.62, 9.12), (0, 9.16)]
    gores, seg = 14, 42

    def swell(j, i):
        r = profile[j][0]
        return 0.052 * r * (1 if i % 3 else -0.55)

    def paint(j, i):
        gore = i // 3
        if j == 0:
            return 2
        if j >= 10:
            return 2
        if j in (5, 6):
            return (gore + 1) % 2
        return gore % 2

    c.add(lathe(profile, seg, paint, swell=swell), [TINT, CREAM, SUN], angle=62)
    c.add(lathe([(0.98, 0.02), (0.96, 0.5), (0, 0.56)], 18), INK)
    c.add(ringed(1.05, 0.12, 28, 8), PLUM)
    c.add(globe((0.34, 0.3), [-50, -20, 10, 45, 90], 12), SUN, at=(0, 9.28, 0))
    return c.bake(1.4, power=0.55)


def winch():
    c = Clay('winch')
    staves = 12
    c.add(lathe([(0, 0.06), (0.62, 0.06), (0.78, 0.16), (0.96, 0.5), (1.0, 0.82), (0.96, 1.12), (0.82, 1.42), (0.7, 1.44), (0.66, 1.3), (0, 1.28)], staves * 2, lambda j, i: 2 if j >= 7 else (i // 2) % 2), [WOOD, '#d28a48', BARK], angle=36)
    for y, r in ((0.36, 0.9), (1.24, 0.915)):
        c.add(ringed(r, 0.085, 20, 5, squash=1.2), CORAL, at=(0, y, 0))
    for k in range(4):
        a = polar(0.78, 45 + 90 * k, 1.4)
        b = polar(1.02, 45 + 90 * k, 3.12)
        c.add(tube([a, b], 0.055, 6), ROPE)
    c.add(lathe([(0, 1.3), (0.3, 1.34), (0.34, 1.62), (0.2, 1.72), (0, 1.7)], 12), STEEL)
    for side in (-1, 1):
        c.add(lathe([(0, 0), (0.24, 0), (0.24, 0.16), (0, 0.18)], 12), INK, at=(side * 0.95, 0.82, 0), turn=rad(0, 0, -90 * side))
    return c.bake(0.8, power=0.8)


def cog():
    c = Clay('cog')
    teeth = 9
    outline = []
    for k in range(teeth):
        for part, r in ((-0.36, 0.6), (-0.2, 0.8), (0.2, 0.8), (0.36, 0.6)):
            a = TAU * (k + part) / teeth
            outline.append((math.cos(a) * r, math.sin(a) * r))
    c.add(slab(outline, 0.2, 0.035, 1), [SUN, '#ee9f22'], turn=rad(0, 90, 0))
    c.add(lathe([(0, 0.15), (0.2, 0.14), (0.24, 0), (0.2, -0.14), (0, -0.15)], 12), CORAL, turn=rad(0, 0, 90))
    c.add(tube([(0.12, 0, 0), (0.12, 0.46, 0)], 0.07, 6), INK)
    c.add(globe(0.12, [-90, -40, 0, 40, 90], 8), CREAM, at=(0.16, 0.46, 0))
    return c.bake(0.4)


def flame():
    c = Clay('flame')
    lean = lambda j, i: 0
    c.add(lathe([(0, 0), (0.24, 0.12), (0.34, 0.42), (0.26, 0.86), (0.1, 1.3), (0, 1.5)], 10), '#ff7a26', angle=80)
    c.add(lathe([(0, 0.02), (0.15, 0.1), (0.21, 0.34), (0.14, 0.66), (0, 0.95)], 8), '#ffe27a', angle=80, at=(0, 0, 0.17))
    c.add(lathe([(0, 0.02), (0.15, 0.1), (0.21, 0.34), (0.14, 0.66), (0, 0.95)], 8), '#ffe27a', angle=80, at=(0, 0, -0.17))
    return c.bake(0.1, power=0.0)


def cable():
    c = Clay('cable')
    rows = 12
    c.add(grid([[(math.cos(t) * 0.085, y, math.sin(t) * 0.085) for t in np.linspace(0, -TAU, 7, endpoint=False)] for y in np.linspace(0, 1, rows + 1)], lambda j, i: j % 2), [CREAM, CORAL], angle=70)
    return c.bake(0.1, power=0.0)


def hub():
    c = Clay('hub')
    c.add(lathe([(0, 0.02), (0.16, 0.0), (0.2, -0.16), (0.46, -0.24), (0.7, -0.46), (0.76, -0.74), (0.6, -0.98), (0.3, -1.08), (0, -1.1)], 24, lambda j, i: 1 if j < 2 else 2 if j == 5 else 0), [SUN, INK, '#ee9f22'], angle=40)
    c.add(ringed(0.2, 0.065, 14, 6), STEEL, at=(0, 0.1, 0), turn=rad(90, 0, 0))
    for x in (-0.27, 0.27):
        c.add(globe((0.235, 0.27), [-90, -45, 0, 45, 90], 14), SNOW, at=(x, -0.42, 0.56))
        c.add(globe((0.12, 0.145), [-90, -30, 30, 90], 10), INK, at=(x * 0.86, -0.44, 0.735))
        c.add(globe(0.04, [-90, 0, 90], 6), SNOW, at=(x * 0.86 + 0.05, -0.38, 0.845))
    return c.bake(0.4, power=0.7)


def arm():
    c = Clay('arm')
    path = curve([(0.12, 0.02, 0), (0.7, 0.3, 0), (1.45, 0.06, 0), (1.86, -0.72, 0), (1.92, -1.55, 0), (1.62, -2.28, 0)], 13)
    c.add(tube(path, [0.15, 0.2, 0.23, 0.235, 0.23, 0.225, 0.22, 0.21, 0.205, 0.2, 0.19, 0.18, 0.17], 9, lambda j, i: 1 if j in (0, 1, 7, 8) else 0), [SUN, INK], angle=50)
    c.add(globe((0.3, 0.36), [-90, -62, -34, -8, 18, 44, 68, 90], 16), CORAL, at=(1.5, -2.44, 0), turn=rad(0, 0, -24), scale=(0.72, 1, 1.25))
    c.add(globe(0.27, [-90, -40, 0, 40, 90], 12), INK, at=(0.12, 0.02, 0))
    return c.bake(0.5, power=0.7)


def dock():
    c = Clay('dock')
    target(c, FREE, DOCK, [TINT, CREAM, TINT, CREAM, WOOD, BARK])
    c.add(ringed(DOCK - 0.05, 0.52, 24, 6, stripes=12), [SUN, CREAM], at=(0, -0.08, 0))
    count = 12
    for k in range(count):
        a, b = DOCK + 0.1, SKIRT
        gap = 0.17
        wa, wb = 2 * a * math.tan(math.pi / count) - gap, 2 * b * math.tan(math.pi / count) - gap
        steps = 4
        far = math.hypot(b - a, FREE - KEEL)
        tilt = -math.atan2(FREE - 0.03 - KEEL, b - a)
        plank = slab([(-wa / 2, 0), (wa / 2, 0), (wb / 2, far), (-wb / 2, far)], 0.16, 0.035, 1)
        turn = (math.pi / 2 - tilt, TAU * k / count, 0)
        from happenings_clay import place, spin
        from mathutils import Matrix
        base = Matrix.Rotation(TAU * (k + 0.5) / count, 4, 'Y')
        lay = base @ Matrix.Translation((0, FREE - 0.11, a)) @ Matrix.Rotation(math.pi / 2 - tilt, 4, 'X')
        c.add(plank, [CREAM if k % 2 else TINT, WOOD], matrix=lay)
        for s in range(1, steps):
            v = far * s / steps * 0.86
            w = wa + (wb - wa) * v / far - 0.5
            c.add(rbox((w, 0.12, 0.07), 0), WOOD if k % 2 else CREAM, matrix=lay @ Matrix.Translation((0, v, -0.1)))
    return c.bake(1.1, power=0.8)


def pad():
    c = Clay('pad')
    target(c, 0, DECK, [TINT, CREAM, TINT, CREAM, WOOD, BARK])
    c.add(lathe([(DECK - 0.35, -0.5), (0, -0.52)], 30), BARK)
    c.add(ringed(DECK - 0.02, 0.17, 36, 6, squash=1.3), CORAL, at=(0, -0.24, 0))
    posts = 10
    for k in range(posts):
        x, _, z = polar(3.95, 360 * (k + 0.5) / posts)
        c.add(lathe([(0.24, -5.4), (0.24, -0.45)], 9), WOOD if k % 2 else '#d28a48', at=(x, 0, z))
        x2, _, z2 = polar(3.95, 360 * (k + 1.5) / posts)
        c.add(tube([(x, -0.75, z), (x2, -2.3, z2)], 0.1, 5), BARK)
    c.add(ringed(3.95, 0.14, 20, 5), BARK, at=(0, -2.4, 0))
    return c.bake(1.4, power=0.85)


def ramp():
    c = Clay('ramp')
    rows = 12
    half = 1.86
    lines = []
    for j in range(rows + 1):
        z = -j / rows
        lines.append([(-half, 0, z), (0, 0, z + 0.0), (half, 0, z)])
    bm = grid(lines, lambda j, i: (j // 2) % 2, loop=False)
    bm.normal_update()
    import bmesh
    if sum(f.normal.y for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    c.add(bm, [CREAM, TINT])
    c.add(rbox((3.7, 0.5, 1.0), 0), WOOD, at=(0, -0.27, -0.5))
    for x in (-1.92, 1.92):
        c.add(rbox((0.2, 0.62, 1.0), 0), CORAL, at=(x, -0.21, -0.5))
    return c.bake(0.6, power=0.5)


def whip():
    c = Clay('whip')
    c.add(tube([(0, 0, 0), (0, 0.9, 0), (0, 1.75, 0)], [0.075, 0.055, 0.04], 6), CREAM)
    c.add(globe((0.15, 0.1), [-90, 0, 50, 90], 8), INK)
    flag = [(0.02, 1.72), (0.4, 1.66), (0.86, 1.44), (0.42, 1.2), (0.02, 1.12)]
    c.add(slab(flag, 0.06, 0.012, 1), TINT)
    c.add(globe(0.09, [-90, -30, 30, 90], 8), SUN, at=(0, 1.8, 0))
    return c.bake(0.3, power=0.5)


def sign():
    c = Clay('sign')
    c.add(ringed(1.02, 0.46, 24, 9, stripes=8, squash=0.92), [TINT, CREAM], at=(0, 0.12, 0))
    c.add(lathe([(1.0, 0.1), (0.86, 0.5), (0.4, 0.95), (0.2, 1.25), (0.17, 2.55), (0, 2.6)], 14, lambda j, i: 1 if j < 2 else 0), [CREAM, INK], angle=48)
    c.add(lathe([(0.9, -0.2), (0.35, -0.95), (0, -1.0)], 12), INK)
    return c.bake(0.8, power=0.75)


def arrow():
    c = Clay('arrow')
    shape = [(0, -2.1), (0.3, -2.06), (0.43, -1.92), (0.43, -1.45), (0.43, -0.95), (0.43, -0.45), (0.43, 0.1), (1.02, 0.0), (1.16, 0.1), (1.1, 0.32), (0.6, 1.12), (0.18, 1.82), (0, 1.9)]
    c.add(lathe(shape, 16, lambda j, i: (0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0)[j]), [TINT, CREAM], turn=rad(-90, 0, 0), angle=40)
    return c.bake(0.5, power=0.5)


def marker():
    c = Clay('marker')
    c.add(ringed(2.1, 0.8, 20, 8, stripes=10, squash=0.9), [CORAL, CREAM], at=(0, 0.1, 0))
    c.add(lathe([(2.0, 0.3), (1.8, 0.95), (1.32, 2.2), (0.94, 3.4), (0.72, 4.3), (0.5, 4.6), (0, 4.66)], 22, lambda j, i: (0, 1, 0, 1, 2, 2)[j]), [CORAL, CREAM, INK], angle=46)
    loop = [(math.cos(t) * 0.72, 0.5 + math.sin(t) * 0.72, 0) for t in np.linspace(0, math.pi, 9)]
    path = [(-0.72, -0.75, 0), (-0.72, -0.1, 0)] + loop[::-1] + [(0.72, 0.1, 0)]
    c.add(lathe([(0, 0.13), (1.55, 0.13), (1.68, 0.0), (1.55, -0.13), (0, -0.13)], 28, lambda j, i: 0), [SNOW], at=(0, 6.0, 0), turn=rad(90, 0, 0), angle=30)
    c.add(ringed(1.6, 0.15, 24, 5), CORAL, at=(0, 6.0, 0), turn=rad(90, 0, 0))
    for side in (-1, 1):
        c.add(tube([(x * side, 6.0 + y, side * 0.17) for x, y, _ in path], 0.17, 6), INK)
        c.add(slab([(-0.5, 0.18), (0.5, 0.18), (0, -0.55)], 0.2, 0.03, 1), INK, at=(0.72 * side, 5.95, side * 0.17))
    c.add(lathe([(1.6, -0.3), (0.6, -1.5), (0, -1.6)], 14), INK)
    return c.bake(1.2, power=0.75)


def pin():
    c = Clay('pin')
    c.add(lathe([(0, -0.34), (0.62, -0.32), (0.86, -0.08), (0.88, 0.24), (0.7, 0.62), (0.5, 1.2), (0.42, 1.8), (0.4, 2.3), (0.28, 2.62), (0, 2.72)], 16, lambda j, i: 1 if j in (5, 6) else 2 if j < 2 else 0), [TINT, CREAM, INK], angle=60)
    c.add(ringed(0.86, 0.13, 18, 6), CREAM, at=(0, 0.1, 0))
    c.add(globe((0.17, 0.12), [-20, 20, 60, 90], 8), SUN, at=(0, 2.7, 0))
    return c.bake(0.6, power=0.7)


def arch():
    c = Clay('arch')
    half, high = 5.4, 5.6
    path = curve([(-half, -0.5, 0), (-half, 1.6, 0), (-half * 0.93, 3.7, 0), (-half * 0.56, high - 0.35, 0), (0, high, 0), (half * 0.56, high - 0.35, 0), (half * 0.93, 3.7, 0), (half, 1.6, 0), (half, -0.5, 0)], 29)
    c.add(tube(path, 0.62, 10, lambda j, i: (j // 2) % 2), [CORAL, CREAM], angle=70)
    for x in (-half, half):
        c.add(ringed(0.95, 0.42, 18, 8, stripes=6), [SUN, CREAM], at=(x, 0.0, 0))
    for side in (-1, 1):
        rows = [[(x * side, y, side * 0.06) for x in np.linspace(-3.1, 3.1, 11)] for y in np.linspace(high - 0.8, high - 2.06, 4)]
        bm = grid(rows, lambda j, i: (i + j) % 2, loop=False)
        bm.normal_update()
        if sum(f.normal.z for f in bm.faces) * side < 0:
            import bmesh
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.add(bm, [INK, SNOW])
    c.add(rbox((6.3, 0.1, 0.16), 0), SUN, at=(0, high - 2.1, 0))
    return c.bake(1.0, power=0.6)


def kicker():
    c = Clay('kicker')
    wide, long_, lift = 3.0, 8.6, 2.05
    front, back = -long_ / 2, long_ / 2
    rows = 14
    lines = []
    for j in range(rows + 1):
        t = j / rows
        z = back + (front - back) * t
        y = -0.95 + (lift + 0.95) * (t ** 1.18)
        lines.append([(x, y + 0.02 * math.cos(x / wide * 1.4), z) for x in np.linspace(-wide, wide, 7)])

    def paint(j, i):
        v = abs(i - 2.5)
        return 1 if (j + int(v)) % 4 < 2 else 0

    bm = grid(lines, paint, loop=False)
    bm.normal_update()
    import bmesh
    if sum(f.normal.y for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    c.add(bm, [CREAM, CORAL], angle=60)
    for side in (-1, 1):
        path = [(side * (wide + 0.12), y + 0.04, z) for (_, y, z) in [line[0] for line in lines]]
        c.add(tube(path, 0.42, 9, lambda j, i: (j // 2) % 2), [SUN, CREAM], angle=70)
        c.add(tube([(side * (wide - 0.2), lift - 0.2, front + 0.32), (side * (wide - 0.2), -0.7, front + 0.32)], 0.5, 9), TEAL, angle=70)
    c.add(tube([(-wide, lift - 0.12, front - 0.02), (0, lift - 0.1, front - 0.02), (wide, lift - 0.12, front - 0.02)], 0.36, 9), SUN, angle=70)
    c.add(rbox((wide * 2 - 0.5, 1.5, 0.5), 0.2, 2), TEAL, at=(0, 0.85, front + 0.45))
    c.add(rbox((wide * 2 - 0.4, 0.6, long_ * 0.72), 0.22, 2), TEAL, at=(0, -0.55, front + long_ * 0.38))
    return c.bake(1.2, power=0.75)


def hoop():
    c = Clay('hoop')
    c.add(ringed(4.4, 0.36, 32, 7, stripes=16), [CORAL, CREAM], turn=rad(90, 0, 0), at=(0, 5.6, 0), angle=70)
    for side in (-1, 1):
        c.add(tube([(side * 4.5, 5.0, 0), (side * 4.95, 2.6, 0), (side * 5.0, -0.4, 0)], 0.3, 8), TEAL, angle=70)
        c.add(ringed(0.95, 0.44, 18, 8, stripes=6), [SUN, CREAM], at=(side * 5.0, 0.0, 0))
    c.add(rbox((9.6, 0.3, 0.5), 0.1), INK, at=(0, -0.9, 0))
    return c.bake(0.9, power=0.6)


def sparks():
    c = Clay('sparks')
    count = 16
    for k in range(count):
        a = TAU * k / count
        long_ = (1.55, 0.95, 1.25, 0.85)[k % 4]
        out, side = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
        path = [(out[0] * (4.62 + t * long_) + side[0] * t * t * 0.62 * long_, out[1] * (4.62 + t * long_) + side[1] * t * t * 0.62 * long_, 0) for t in (0, 0.22, 0.48, 0.76, 1.0)]
        c.add(tube(path, [r * (0.7 + long_ * 0.3) for r in (0.2, 0.36, 0.3, 0.16, 0.03)], 7, lambda j, i: 0 if j < 1 else 1 if j < 3 else 2), ['#ff5a1f', '#ff9a24', '#ffe25a'], angle=80)
    return c.bake(0.1, power=0.0)


def ball():
    c = Clay('ball')
    seg = 24
    paints = [0, 1, 0, 2, 0, 3]
    c.add(globe(1.5, [-90, -72, -54, -36, -18, 0, 18, 36, 54, 72, 90], seg, lambda j, i: 0 if j in (0, 9) else paints[(i // 4) % 6]), [CREAM, CORAL, TEAL, SUN], angle=80)
    return c.bake(0.1, power=0.0)


def tumbler():
    c = Clay('tumbler')
    c.add(lathe([(0, -0.95), (0.75, -0.82), (1.22, -0.36), (1.32, 0.2), (1.12, 0.8), (0.86, 1.3), (0.8, 1.7), (0.92, 2.15), (0.86, 2.6), (0.5, 2.95), (0, 3.05)], 20, lambda j, i: 1 if j in (4, 5) else 2 if j < 2 else 0), [TINT, CREAM, SUN], angle=80)
    for x in (-0.3, 0.3):
        c.add(globe((0.2, 0.25), [-90, -40, 0, 40, 90], 10), SNOW, at=(x, 2.28, 0.76))
        c.add(globe((0.1, 0.14), [-90, -20, 20, 90], 8), INK, at=(x * 0.95, 2.26, 0.9))
    c.add(patch(oval(0.26, 0.13, 12), 0.98, (0, -0.35, 1), 0.02), INK, at=(0, 2.12, 0.0))
    c.add(ringed(0.86, 0.16, 18, 6), CORAL, at=(0, 1.66, 0))
    return c.bake(0.7, power=0.6)


def roller():
    c = Clay('roller')
    rows = 13
    path = [(x, 0, 0) for x in np.linspace(-2.5, 2.5, rows)]
    c.add(tube(path, [0.86] + [0.95] * (rows - 2) + [0.86], 14, lambda j, i: (j // 2) % 2, tips=(0.35, 0.35)), [TEAL, CREAM], angle=70)
    return c.bake(0.1, power=0.0)


def donut():
    c = Clay('donut')
    c.add(ringed(1.45, 0.66, 28, 10, squash=0.95), [WOOD], angle=80)
    seg, sides = 28, 6
    rows = []
    for j in range(sides + 1):
        t = math.radians(8 + 164 * j / sides)
        rows.append([(math.sin(-TAU * i / seg) * (1.45 + math.cos(t) * (0.7 + (0.06 * math.sin(i * TAU / seg * 5) if j in (0, sides) else 0))), math.sin(t) * 0.7 - (0.12 * math.sin(i * TAU / seg * 7) if j in (0, sides) else 0), math.cos(-TAU * i / seg) * (1.45 + math.cos(t) * 0.7)) for i in range(seg)])
    bm = grid(rows)
    bm.normal_update()
    import bmesh
    if sum(f.normal.y for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    c.add(bm, PINK, angle=80)
    rng = np.random.default_rng(4)
    for k in range(18):
        a, t = TAU * k / 18 + rng.uniform(-0.1, 0.1), math.radians(rng.uniform(50, 130))
        r = 1.45 + math.cos(t) * 0.72
        c.add(rbox((0.24, 0.07, 0.08), 0), [SUN, TEAL, CREAM, PLUM][k % 4], at=(math.sin(a) * r, math.sin(t) * 0.72, math.cos(a) * r), turn=(0, rng.uniform(0, TAU), 0))
    return c.bake(0.4, power=0.5)


def bouncer():
    c = Clay('bouncer')
    c.add(ringed(4.6, 0.85, 36, 10, stripes=12, squash=0.85), [CORAL, CREAM], at=(0, 0.1, 0), angle=70)
    profile = [(0, 0.52), (1.1, 0.5), (2.2, 0.46), (3.2, 0.42), (4.05, 0.44)]
    c.add(lathe(profile, 36, lambda j, i: j % 2 if j < 3 else 2), [SUN, CREAM, TEAL], angle=60)
    return c.bake(1.0, power=0.6)


def beast():
    c = Clay('beast')
    rows = []
    stations = [(-4.3, 0.0, 0.05, 0.05), (-4.15, 0.02, 0.62, 0.5), (-3.7, 0.08, 1.12, 0.92), (-3.0, 0.18, 1.5, 1.22), (-2.1, 0.26, 1.78, 1.46), (-1.0, 0.3, 2.0, 1.66), (0.2, 0.28, 2.06, 1.7), (1.3, 0.18, 1.86, 1.5), (2.3, 0.02, 1.42, 1.12), (3.1, -0.14, 0.92, 0.72), (3.7, -0.24, 0.56, 0.42), (3.9, -0.26, 0.05, 0.05)]
    seg = 22
    for z, y, rx, ry in stations:
        row = []
        for i in range(seg):
            t = -TAU * i / seg
            s, k = math.sin(t), math.cos(t)
            row.append((s * rx, y + (k if k > 0 else k * 0.78) * ry, z))
        rows.append(row)

    def paint(j, i):
        k = math.cos(TAU * (i + 0.5) / seg)
        if j < 1 or (j < 2 and k < 0.3):
            return 2
        return 1 if k < -0.42 else 0

    c.add(grid(rows, paint), [PINK, CREAM, BLUSH], angle=80)
    for x in (-0.62, 0.62):
        c.add(globe((0.68, 0.56), [-90, -55, -20, 15, 50, 90], 14), BLUSH, at=(x, -0.02, -4.12), scale=(1, 1, 0.8))
        c.add(globe((0.12, 0.09), [-90, 0, 90], 8), INK, at=(x * 0.8, 0.36, -4.52))
        for k in range(3):
            c.add(globe(0.055, [-90, 0, 90], 6), INK, at=(x * 1.35 + (k - 1) * 0.16 * np.sign(x), -0.12 - (k % 2) * 0.14, -4.6 + abs(k - 1) * 0.05))
        c.add(globe((0.36, 0.4), [-90, -50, -10, 30, 60, 90], 14), SNOW, at=(x * 1.62, 0.92, -3.38), turn=rad(-18, 28 * np.sign(x), 0), scale=(1, 1, 0.62))
        c.add(globe((0.19, 0.24), [-90, -30, 30, 90], 10), INK, at=(x * 1.72, 0.94, -3.6), turn=rad(-18, 28 * np.sign(x), 0), scale=(1, 1, 0.6))
        c.add(globe((0.42, 0.3), [-90, -40, 0, 40, 90], 12), '#ff6f7d', at=(x * 2.2, 0.28, -3.35), scale=(0.5, 0.8, 1))
        fin = [(0, -0.42), (0.9, -0.62), (1.75, -0.42), (2.0, 0.1), (1.5, 0.52), (0.7, 0.55), (0, 0.42)]
        c.add(slab([(a * np.sign(x), b) for a, b in fin], 0.44, 0.17, 2), [PINK, BLUSH], at=(np.sign(x) * 1.62, -0.52, -1.6), turn=rad(-78, 0, -20 * np.sign(x)))
    c.add(tube([(0, 1.98, -0.2), (0, 2.12, -0.2)], 0.2, 8), CREAM)
    for z in (-2.1, 0.6, 1.8):
        pass
    return c.bake(1.0, power=0.6)


def lids():
    c = Clay('lids')
    for x in (-0.62, 0.62):
        c.add(globe((0.44, 0.47), [-60, -30, 0, 30, 60, 90], 14), BLUSH, at=(x * 1.63, 0.92, -3.39), turn=rad(-18, 28 * np.sign(x), 0), scale=(1, 1, 0.66))
        lash = [(math.cos(t) * 0.4, -0.12 + math.sin(t) * 0.2, 0.31 - 0.18 * abs(math.cos(t)) ** 2) for t in np.linspace(math.pi * 1.08, math.pi * 1.92, 8)]
        from happenings_clay import place
        from mathutils import Matrix
        c.add(tube([(a, b, -d) for a, b, d in lash], 0.045, 5), INK, matrix=place((x * 1.63, 0.92, -3.39), rad(-18, 28 * np.sign(x), 0)))
    return c.bake(0.2, power=0.3)


def tail():
    c = Clay('tail')
    outline = [(0.3, 0), (0.55, 0.5), (1.35, 1.0), (1.72, 1.7), (1.4, 2.3), (0.5, 2.42), (0, 2.3), (-0.5, 2.42), (-1.4, 2.3), (-1.72, 1.7), (-1.35, 1.0), (-0.55, 0.5), (-0.3, 0)]
    c.add(slab(outline, 0.5, 0.2, 2), [PINK, BLUSH], turn=rad(90, 0, 0))
    return c.bake(0.6, power=0.5)


def cap():
    c = Clay('cap')
    path = curve([(0, 0, 0), (0, 0.75, 0.1), (0.1, 1.35, 0.5), (0.3, 1.45, 1.15), (0.5, 0.95, 1.65)], 13)
    c.add(tube(path, np.linspace(1.02, 0.16, 13), 14, lambda j, i: (j // 2) % 2, tips=(0.05, 0.4)), [TEAL, CREAM], angle=70)
    c.add(ringed(1.0, 0.24, 20, 8), SNOW, at=(0, 0.02, 0))
    c.add(globe(0.36, [-90, -50, -10, 30, 60, 90], 12), SNOW, at=(0.55, 0.78, 1.78))
    return c.bake(0.6, power=0.6)


def bubble():
    c = Clay('bubble')
    c.add(globe(1.0, [-90, -60, -35, -10, 15, 40, 65, 90], 16), '#bfeaff', angle=80)
    c.add(patch(oval(0.2, 0.34, 10), 1.0, (-0.5, 0.6, 0.62), 0.02), SNOW)
    c.add(patch(oval(0.2, 0.34, 10), 1.0, (0.5, 0.6, -0.62), 0.02), SNOW)
    return c.bake(0.1, power=0.0)


def folded(n):
    n = n / np.abs(n).sum(1, keepdims=True)
    x, y, z = n.T
    fold = z < 0
    fx = np.where(fold, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x)
    fy = np.where(fold, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.round(np.stack([fx, fy], 1) * 127).astype(int)


def steps(values, bits):
    d = np.diff(np.r_[0, values]).astype(np.int64)
    if bits == 8:
        return (d & 255).astype(np.uint8).tobytes()
    d = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.uint32) & 65535
    return (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()


def save(path, clays):
    inks, parts = {}, []
    lists = {key: [] for key in ('x', 'y', 'z', 'u', 'v', 'ink', 'ao', 'index')}
    for clay in clays:
        m = clay.mesh
        order = []
        seen = np.full(len(m['p']), -1)
        for v in m['index'].reshape(-1):
            if seen[v] < 0:
                seen[v] = len(order)
                order.append(v)
        order = np.array(order)
        p, n, c = m['p'][order], m['n'][order], m['c'][order]
        size = float(np.abs(p).max())
        q = np.round(p / size * 8191).astype(int)
        o = folded(n)
        tones = []
        for r, g, b in np.round(c[:, :3], 4).tolist():
            tones.append(inks.setdefault((r, g, b), len(inks)))
        for key, value in zip(('x', 'y', 'z', 'u', 'v', 'ink', 'ao', 'index'), (q[:, 0], q[:, 1], q[:, 2], o[:, 0], o[:, 1], tones, np.round(c[:, 3] * 63).astype(int), seen[m['index'].reshape(-1)])):
            lists[key].append(np.asarray(value, int))
        parts.append([clay.name, len(order), len(m['index']) * 3, round(size, 5)])
    head = json.dumps({'parts': parts, 'inks': [list(k) for k in inks]}, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    body = b''.join(steps(np.concatenate(lists[key]), bits) for key, bits in (('x', 16), ('y', 16), ('z', 16), ('u', 8), ('v', 8), ('ink', 8), ('ao', 8), ('index', 16)))
    packed = gzip.compress(struct.pack('<I', len(head)) + head + body, 9, mtime=0)
    with open(path, 'wb') as f:
        f.write(packed)
    print(f'gear.bin {len(packed) / 1024:.0f} KB, {sum(p[1] for p in parts)} vertices, {sum(p[2] for p in parts) // 3} triangulos, {len(inks)} tintas')


PARTS = [balloon, winch, cog, flame, cable, hub, arm, dock, pad, ramp, whip, sign, arrow, marker, pin, arch, kicker, hoop, sparks, ball, tumbler, roller, donut, bouncer, beast, lids, tail, cap, bubble]

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kit.reset()
    clays = {make.__name__: make() for make in PARTS}
    write(os.path.join(OUT, 'gear.glb'), list(clays.values()))
    save(os.path.join(kit.ROOT, 'public', 'assets', 'shores', 'gear.bin'), list(clays.values()))
    if 'look' in args:
        def sheet(name, rows, eye, target_, lens=40, size=(1500, 760)):
            show([clays[n] for n, _, _ in rows], os.path.join(NOTES, name + '.jpg'), [at for _, at, _ in rows], eye, target_, lens=lens, size=size, samples=16, floor='#3aa5d8', turns=[t for _, _, t in rows])
        claw = [('hub', (0, 5.2, 0), 0.5)] + [('arm', (0, 4.65, 0), math.radians(a)) for a in (54, 126, 234, 306)]
        sheet('modelos_a', [('balloon', (0, 12.3, 0), 0), ('winch', (0, 9.2, 0), 0), ('cog', (1.05, 10.0, 0), 0), ('cog', (-1.05, 10.0, 0), 0), ('flame', (0, 10.8, 0), 0), ('cable', (0, 5.2, 0), 0), *claw, ('dock', (0, 0.95, 0), 0), ('pad', (14, 1.6, 0), 0), ('ramp', (14, 1.6, 4.4), math.pi), ('sign', (-11, 1.0, 5), 0), ('arrow', (-11, 4.6, 5), 0.9), ('marker', (-15, 1.6, -4), 0.3), ('whip', (5, 1.4, 1), 0)], (6, 13, 34), (0, 8.5, 0), 34)
        sheet('modelos_b', [('kicker', (-13, 1.0, 0), 2.6), ('hoop', (-14, 0.9, -13), 0.2), ('sparks', (-14, 6.5, -13), 0.2), ('arch', (0, 0.6, -10), 0.0), ('pin', (-4, 0.4, 0), 0), ('pin', (3, 0.4, -3), 0), ('ball', (7, 1.5, 4), 0), ('tumbler', (2, 1.0, 5), 0.3), ('roller', (12, 0.9, 6), 0.5), ('donut', (-3, 0.7, 7), 0), ('bouncer', (15, 0.7, -5), 0), ('beast', (6, 1.2, -2), 2.2), ('lids', (6, 1.2, -2), 2.2)], (0, 12, 34), (0, 2.5, 0), 34)
