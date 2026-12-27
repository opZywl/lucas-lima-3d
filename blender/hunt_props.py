import math
import numpy as np
from hunt_shape import TAU, flow, hashed, unit, vec
from hunt_ships import SHIP, barrel, coil, pennant, sail, tower, turned

SIDE = 1.15
TALL = 2.15


def cage(kit):
    kit.into('body')
    for s in (1, -1):
        kit.bar((s * SIDE, 0.08, -SIDE - 0.1), (s * SIDE, 0.08, SIDE + 0.1), 0.26, 0.2, 'plank', 'base', 0.2)
    count = 6 if not kit.level else 3
    for i in range(count):
        z = -SIDE + 2 * SIDE * (i + 0.5) / count
        kit.bar((-SIDE - 0.08, 0.24, z), (SIDE + 0.08, 0.24, z), 2 * SIDE / count - 0.05, 0.11, 'deck' if i % 2 else 'plank', 'base', 0 if kit.level else 0.2)
    for name, sx, sz in (('front', 0, -1), ('back', 0, 1), ('left', -1, 0), ('right', 1, 0)):
        out = vec(sx, 0, sz)
        lat = vec(-sz, 0, sx)
        mid = out * SIDE
        for y, h in ((0.36, 0.18), (TALL - 0.12, 0.2)):
            kit.bar(mid - lat * SIDE * 1.02 + vec(0, y, 0), mid + lat * SIDE * 1.02 + vec(0, y + 0.03 * sx, 0), 0.18, h, 'plank', name, 0.2)
        bars = 5 if not kit.level else 3
        for i in range(bars):
            u = -SIDE + 2 * SIDE * (i + 0.5) / bars
            bend = 0.05 * (hashed(i, sx, sz) - 0.5)
            kit.tube([mid + lat * u + vec(0, 0.4, 0), mid + lat * (u + bend * 2) + vec(0, 1.2, 0) + out * bend, mid + lat * u + vec(0, TALL - 0.15, 0)], 0.055, 'cage', name, 5 if not kit.level else 3, caps=(False, False))
        if not kit.level:
            kit.tube([mid - lat * SIDE + vec(0, 1.22, 0), mid + lat * SIDE + vec(0, 1.2, 0)], 0.05, 'cage', name, 4, caps=(False, False))
        for q in (1, -1):
            kit.bar(mid + lat * q * SIDE * 0.99 + vec(0, 0.2, 0), mid + lat * q * SIDE * 0.99 + vec(0, TALL + 0.04, 0), 0.17, 0.17, 'plank', name, 0.2)
    for i in range(5 if not kit.level else 2):
        n = 5 if not kit.level else 2
        x = -SIDE - 0.12 + 2 * (SIDE + 0.12) * (i + 0.5) / n
        kit.bar((x, TALL + 0.09 + 0.04 * hashed(i, 3), -SIDE - 0.18), (x, TALL + 0.09 + 0.04 * hashed(i, 8), SIDE + 0.18), 2 * (SIDE + 0.12) / n - 0.05, 0.13, 'plank' if hashed(i, 4) > 0.3 else 'patch', 'roof', 0 if kit.level else 0.2)
    kit.ring((0, TALL + 0.32, 0), 0.2, 0.06, 'iron', 'roof', 9, 4, pitch=math.pi / 2)
    kit.box((0, 1.12, -SIDE - 0.13), (0.22, 0.26, 0.09), 'iron', 'lock', 0.2)
    kit.ring((0, 1.42, -SIDE - 0.12), 0.13, 0.045, 'iron', 'lock', 9, 4, pitch=math.pi / 2)
    kit.lathe((0, 1.14, -SIDE - 0.225), [(0.06, 0.0), (0.06, 0.01)], 'ink', 'lock', 6, pitch=-math.pi / 2)
    return {'reach': 0.7, 'detail': 90}


CAGE = [('base', None, 0, 0, 0), ('front', 'base', 0, 0.3, -SIDE), ('back', 'base', 0, 0.3, SIDE), ('left', 'base', -SIDE, 0.3, 0), ('right', 'base', SIDE, 0.3, 0), ('roof', 'base', 0, TALL, 0), ('lock', 'front', 0, 1.2, -SIDE - 0.13)]

SPOKES = 8
WEB = 3.0


MESHES = {
    0: ((0.24, (0.5,)), (0.43, (0.0,)), (0.62, (0.25, 0.75)), (0.8, (0.0, 0.5)), (1.0, (0.25, 0.75))),
    1: ((0.34, (0.5,)), (0.67, (0.0,)), (1.0, (0.5,))),
}


def knotted(u, r):
    k, f = int(math.floor(u + 1e-6)), u - math.floor(u + 1e-6)
    a = TAU * u / SPOKES
    at = vec(math.cos(a) * r * WEB, 0, math.sin(a) * r * WEB)
    here, there = k % SPOKES, (k + 1) % SPOKES
    if r <= 1e-6:
        return at, ('mid', 0.0, 'mid')
    if r >= 1:
        return at, (f'rim{here}', f, f'rim{there}')
    if r <= 0.5:
        return at, ('mid', r / 0.5, f'ring{here if f < 0.75 else there}')
    t = (r - 0.5) / 0.5
    if f < 1e-6:
        return at, (f'ring{here}', t, f'rim{here}')
    return at, (f'ring{here}', t, f'rim{there}') if f <= 0.5 else (f'ring{there}', t, f'rim{here}')


def netting(kit):
    kit.into('body')
    rows = [(r, [k + f for k in range(SPOKES) for f in own]) for r, own in MESHES[kit.level]]
    thin, wide = (0.04, 0.085) if not kit.level else (0.066, 0.12)
    cords = [((0.0, 0.0), (u, rows[0][0]), thin, 3) for u in rows[0][1]]
    for (r0, inner), (r1, outer) in zip(rows, rows[1:]):
        gap = min(abs((a - b + SPOKES / 2) % SPOKES - SPOKES / 2) for a in inner for b in outer)
        cords += [((a, r0), (b, r1), thin, 3) for a in inner for b in outer if abs((a - b + SPOKES / 2) % SPOKES - SPOKES / 2) < gap + 0.02]
    edge = sorted({float(k) for k in range(SPOKES)} | set(rows[-1][1]))
    cords += [((a, 1.0), (b, 1.0), wide, 4) for a, b in zip(edge, edge[1:] + [edge[0] + SPOKES])]
    for a, b, r, sides in cords:
        (p, tp), (q, tq) = knotted(*a), knotted(*b)
        way = unit(q - p)
        side = np.cross(way, (0, 1, 0))
        points, ties = [], []
        for v, tie in ((p, tp), (q, tq)):
            for j in range(sides):
                w = TAU * j / sides + 0.5
                points.append(v + (side * math.cos(w) + vec(0, 1, 0) * math.sin(w)) * r)
                ties.append(tie)
        f = [t for j in range(sides) for t in ((j, (j + 1) % sides, sides + (j + 1) % sides), (j, sides + (j + 1) % sides, sides + j))]
        piece = kit.facing(kit.add(points, f, 'rope' if sides > 3 else 'bone', 'mid', 80))
        piece.ties = np.array([[kit.index[x], kit.index[y], 1 - s] for x, s, y in ties], float)
    if not kit.level:
        for r, own in rows[:-1]:
            for u in own:
                at, (x, s, y) = knotted(u, r)
                size = 0.095
                points = [at + vec(*d) * size for d in ((1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1), (0, 0.9, 0), (0, -0.9, 0))]
                piece = kit.facing(kit.add(points, [t for j in range(4) for t in ((j, (j + 1) % 4, 4), ((j + 1) % 4, j, 5))], 'rope', 'mid', 80))
                piece.ties = np.tile([kit.index[x], kit.index[y], 1 - s], (6, 1)).astype(float)
    for k in range(SPOKES):
        a = TAU * k / SPOKES
        kit.bead((math.cos(a) * WEB * 1.04, 0, math.sin(a) * WEB * 1.04), 0.2, 'iron', f'rim{k}', 7, 5)
    return {'reach': 0.3, 'detail': 60}


NET = [('mid', None, 0, 0, 0)] + [(f'ring{k}', None, math.cos(TAU * k / SPOKES) * WEB * 0.5, 0, math.sin(TAU * k / SPOKES) * WEB * 0.5) for k in range(SPOKES)] + [(f'rim{k}', None, math.cos(TAU * k / SPOKES) * WEB, 0, math.sin(TAU * k / SPOKES) * WEB) for k in range(SPOKES)]

LINKS = 9


def cord(kit):
    kit.into('body')
    for i in range(LINKS - 1):
        kit.tube([(0, 0, i), (0, 0, i + 1)], 0.05, 'rope', (f'k{i}', f'k{i + 1}'), 4, share=[0, 1], caps=(False, False), ref=(0, 1, 0))
    return {'reach': 0.2, 'detail': 60}


CORD = [(f'k{i}', None, 0, 0, i) for i in range(LINKS)]


def drum(kit):
    kit.into('body')
    barrel(kit, (0, -0.5, 0), 0.42, 1.0, 'root')
    return {'reach': 0.4, 'detail': 50}


def debris(kit):
    kit.into('plank')
    kit.bar((-0.95, 0, 0), (0.9, 0.05, 0.05), 0.34, 0.1, 'plank', 'root', 0.15)
    kit.tube([(0.9, 0.05, 0.05), (1.2, 0.06, 0.12)], [0.14, 0.02], 'fresh', 'root', 4, flat=0.35)
    kit.into('splinter')
    kit.bar((-0.5, 0, 0), (0.42, 0.04, 0.05), 0.2, 0.09, 'fresh', 'root', 0)
    kit.tube([(0.42, 0.04, 0.05), (0.75, 0.05, 0.02)], [0.1, 0.01], 'fresh', 'root', 3, flat=0.5)
    kit.into('board')
    kit.bar((-0.7, 0, 0), (0.7, 0, 0.04), 0.5, 0.1, 'deck', 'root', 0.15)
    kit.bar((-0.55, 0.07, -0.2), (-0.5, 0.07, 0.22), 0.14, 0.05, 'iron', 'root', 0)
    kit.into('plate')
    kit.loft([[(-0.7, -0.03, -0.42), (0.66, -0.03, -0.46), (0.7, -0.03, 0.4), (-0.66, -0.03, 0.44)], [(-0.66, 0.05, -0.38), (0.62, 0.05, -0.42), (0.66, 0.05, 0.36), (-0.62, 0.05, 0.4)]], 'iron', 'root', crease=30)
    kit.into('bucket')
    bucket(kit, 'root', (0, -0.18, 0), 1.25)
    kit.into('spoon')
    spoon(kit, 'root', (0, 0, 0))
    kit.into('bar')
    kit.tube([(-0.8, 0, 0), (0, 0.12, 0), (0.8, 0, 0)], 0.055, 'cage', 'root', 5)
    kit.into('ball')
    kit.bead((0, 0, 0), 0.2, 'iron', 'root', 8, 5)
    kit.into('rag')
    rag = [(-0.6, 0, -0.4), (0.5, 0.06, -0.5), (0.7, 0, 0.3), (-0.2, 0.05, 0.55)]
    for way in (1, -1):
        turned(kit.add(rag, [(0, 1, 2), (0, 2, 3)], 'sail', 'root', 80, belly=[0.3 * way] * 4), vec(0, way, 0))
    return {'reach': 0.4, 'detail': 60}


SNAPPED = [(0.52, 0.42, 1.24, 0.56), (0.14, 0.74, 1.6, 0.6), (-0.26, 0.5, 1.52, 0.82), (-0.6, 0.66, 1.2, 0.44)]


def wound(kit):
    kit.into('body')
    n = 14 if not kit.level else 8
    a = np.linspace(0, TAU, n, endpoint=False)
    rim = [(math.cos(w) * (1.3 + 0.2 * hashed(i, 3)), math.sin(w) * (0.66 + 0.12 * hashed(i, 8)), -0.05) for i, w in enumerate(a)]
    turned(kit.add([(0, 0, -0.05), *rim], [(0, i + 1, (i + 1) % n + 1) for i in range(n)], 'ink', 'root', 30), vec(0, 0, -1))
    for row, (y, left, long, right) in enumerate(SNAPPED):
        for s, tip in ((-1, left), (1, right)):
            tall = 0.34 - 0.05 * hashed(row, s, 4)
            back, bent = long + 0.12 * hashed(row, s), 0.16 + 0.24 * hashed(row, s, 9)
            path = [(s * back, y, -0.03), (s * (tip + 0.5), y + 0.02 * s, -0.1), (s * (tip + 0.16), y + 0.05 * s, -0.1 - bent * 0.6), (s * tip * 0.6, y + (hashed(row, s, 2) - 0.5) * 0.3, -0.1 - bent)]
            kit.tube(path, [tall * 0.68, tall * 0.7, tall * 0.5, 0.03], lambda t, a: 'plank' if t < 0.2 else 'fresh', 'root', 4, caps=(False, False), flat=0.24, ref=(0, 1, 0), far=4)
    if not kit.level:
        kit.bar((-0.86, 0.66, -0.16), (-0.5, -0.8, -0.44), 0.3, 0.08, 'deck', 'root', 0.15, ref=(0, 0, 1))
        kit.bar((0.5, -0.7, -0.14), (1.24, 0.34, -0.36), 0.22, 0.07, 'fresh', 'root', 0.15, ref=(0, 0, 1))
        for x, y in ((-0.83, 0.55), (0.58, -0.6)):
            kit.bead((x, y, -0.24), 0.06, 'iron', 'root', 6, 3)
    kit.lamps.append((vec(0.05, 0.05, -0.5), 1.0, 0.9))
    return {'reach': 0.5, 'detail': 90}


def bucket(kit, bone, at, k=1.0, tones=('iron', 'ink', 'rope')):
    kit.push(at, k=k)
    kit.lathe((0, 0, 0), [(0.335, 0.0), (0.345, 0.05), (0.315, 0.06), (0.262, 0.4), (0.24, 0.43)], tones[0], bone, 12, caps=(False, True), crease=36, least=7)
    kit.lathe((0, 0, 0), [(0.3, 0.02), (0.25, 0.36)], tones[1], bone, 9, caps=(False, True))
    piece = kit.parts[kit.part][-1]
    piece.faces = piece.faces[:, ::-1]
    if not kit.level:
        kit.ring((0, 0.2, 0), 0.3, 0.022, tones[1], bone, 12, 4)
        kit.ring((0, 0.06, 0.0), 0.33, 0.028, tones[2], bone, 9, 3, pitch=0.15, roll=math.pi / 2, arc=0.5)
    for piece in kit.parts[kit.part][-(4 if not kit.level else 2):]:
        p = piece.points
        q = kit.place((0.24, 0.27, -0.16))
        d = np.linalg.norm(p - q, axis=1)
        p += (kit.place((0, 0.25, 0)) - q) * np.clip(1 - d / (0.24 * k), 0, 1)[:, None] * 0.34
    kit.pop()


def spoon(kit, bone, at):
    kit.push(at)
    kit.tube([(0, 0, 0.5), (0, 0.02, -0.25)], [0.045, 0.04], 'fresh', bone, 5)
    kit.bead((0, 0.02, -0.45), (0.17, 0.06, 0.24), 'fresh', bone, 9, 4)
    kit.pop()


ROOT = [('root', None, 0, 0, 0)]


def flame(kit):
    kit.into('body')
    n = 7 if not kit.level else 4
    for tone, k, lift in (('sail', 1.0, 0.0), ('fresh', 0.68, 0.0), ('glow', 0.42, 0.0)):
        rows = [(0.0, 0.3, 0), (0.22, 0.52, 0), (0.62, 0.46, 0.25), (1.05, 0.3, 0.7), (1.5, 0.12, 1.0)]
        a = np.linspace(0, TAU, n, endpoint=False)
        push = {'sail': 0.0, 'fresh': -0.16, 'glow': -0.3}[tone]
        for quarter in (0,):
            rings = [[(math.cos(w) * r * k, y * (0.78 + 0.22 * k) + lift, math.sin(w) * r * k + push) for w in a] for y, r, _ in rows]
            m = len(rows)
            points = np.array(rings).reshape(-1, 3)
            points = np.vstack([points, [(0.05, 1.95 * (0.78 + 0.22 * k), push)]])
            faces = []
            for i in range(m - 1):
                for j in range(n):
                    p, q, r2, s = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
                    faces += [(p, q, r2), (p, r2, s)]
            faces += [((m - 1) * n + j, (m - 1) * n + (j + 1) % n, m * n) for j in range(n)]
            share = np.concatenate([np.repeat([s for _, _, s in rows], n), [1.0]])
            kit.facing(kit.add(points, faces, tone, ('base', 'tip', share), 80))
    return {'reach': 0.01, 'detail': 20}


FLAME = [('base', None, 0, 0, 0), ('tip', 'base', 0, 0.55, 0)]
FIRE = ['tar', 'plank', 'iron', 'deck', 'sail', 'patch', 'bone', 'glow', 'rope', 'fresh', 'cage', 'ink']


def truce(kit):
    kit.into('body')
    corners = ((0.02, 1.35, 0), (0.02, 1.32, 1.9), (0.02, 0.1, 1.95), (0.02, 0.0, 0))
    grid = []
    nu, nv = 6, 3
    for side in (1, -1):
        p, b = [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                p.append((0.015 * side, 1.35 - 1.3 * v + 0.05 * math.sin(u * 9), 1.95 * u))
                b.append(side * u * 0.75)
        f = []
        for j in range(nv):
            for i in range(nu):
                a, c, d, e = j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i
                f += [(a, c, d), (a, d, e)]
        turned(kit.add(p, f, 'bone', 'root', 80, belly=b), vec(side, 0, 0))
        for i, (u, v) in enumerate(((0.3, 0.35), (0.62, 0.6), (0.8, 0.25))):
            q = [(0.03 * side, 1.35 - 1.3 * (v + y), 1.95 * (u + x)) for x, y in ((-0.07, -0.09), (0.07, -0.08), (0.06, 0.1), (-0.06, 0.08))]
            turned(kit.add(q, [(0, 1, 2), (0, 2, 3)], 'patch' if i == 1 else 'rope', 'root', 80, belly=[side * u * 0.75] * 4), vec(side, 0, 0))
    return {'reach': 0.3, 'detail': 40}


def watch(kit):
    kit.into('body')
    tower(kit, 0, 0, (0.03, -0.045), 'root', 'nest', 8.6, 0.92, 0.0)
    pennant(kit, (0, 9.4, 0), 1.9, 0.55, 'flag')
    return {'reach': 1.4, 'detail': 120}


PROPS = {
    'cage': (SHIP, CAGE, cage),
    'net': (SHIP, NET, netting),
    'cord': (SHIP, CORD, cord),
    'drum': (SHIP, ROOT, drum),
    'debris': (SHIP, ROOT, debris),
    'wound': (SHIP, ROOT, wound),
    'flame': (FIRE, FLAME, flame),
    'truce': (SHIP, ROOT, truce),
    'watch': (SHIP, [('root', None, 0, 0, 0), ('flag', 'root', 0, 9.4, 0)], watch)
}
