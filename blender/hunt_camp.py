import math, os
import numpy as np
from hunt_props import ROOT as SINGLE
from hunt_shape import TAU, flow, hashed, vec
from hunt_ships import SHIP, banner, barrel, coil, tower, turned

CENTRE = (-97, -272)
LEVEL = 45.75
RADIUS = 21.5
HEIGHTS = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'height.npy'))
WALLS = [(math.radians(a), math.radians(b)) for a, b in ((64, 84), (86, 106), (128, 147), (149, 168), (170, 189), (191, 210), (212, 231), (233, 252), (254, 273), (275, 294), (296, 315), (317, 336), (22, 33))]


def ground(x, z):
    u, v = x + CENTRE[0] + 512, z + CENTRE[1] + 512
    i, j = int(v), int(u)
    a, b = v - i, u - j
    h = HEIGHTS
    return float((h[i, j] * (1 - b) + h[i, j + 1] * b) * (1 - a) + (h[i + 1, j] * (1 - b) + h[i + 1, j + 1] * b) * a) - LEVEL


def around(angle, r=RADIUS):
    return math.sin(angle) * r, -math.cos(angle) * r


def wall_bones():
    bones = [('root', None, 0, 0, 0)]
    for i, (a, b) in enumerate(WALLS):
        x, z = around((a + b) / 2)
        bones.append((f'wall{i}', 'root', x, ground(x, z), z))
    return bones


def log(kit, x, z, y, tall, r, zone, bone, lean=(0, 0)):
    top = vec(x + lean[0], y + tall, z + lean[1])
    kit.tube([vec(x, y - 0.5, z), vec(x + lean[0] * 0.5, y + tall * 0.5, z + lean[1] * 0.5), top - vec(0, 0.42, 0)], [r * 1.08, r, r * 0.95], zone, bone, 6, caps=(False, False), far=4, crease=50)
    kit.tube([top - vec(0, 0.42, 0), top], [r * 0.95, 0.03], 'fresh', bone, 6, caps=(False, False), far=4, crease=50)


def tent(kit, x, z, yaw, zone, k=1.0):
    kit.push((x, ground(x, z), z), yaw, k=k)
    face = lambda *v: kit.frames[-1][0] @ vec(*v)
    half, long, tall = 1.75, 2.1, 2.45
    n = 4 if not kit.level else 1
    for s in (1, -1):
        rows = []
        for i in range(n + 1):
            v = i / n
            sag = 0.16 * math.sin(v * math.pi)
            rows.append([(s * half * v - s * sag * 0.4, tall * (1 - v) - sag, q) for q in (-long, -long / 3, long / 3, long)])
        p = np.array(rows).reshape(-1, 3)
        f, zones = [], []
        for i in range(n):
            for j in range(3):
                a, b, c, d = i * 4 + j, i * 4 + j + 1, (i + 1) * 4 + j + 1, (i + 1) * 4 + j
                f += [(a, b, c), (a, c, d)]
                own = ('patch' if zone == 'sail' else 'sail') if hashed(i, j, s, x) > 0.8 else zone
                zones += [own, own]
        turned(kit.add(p, f, zones, 'root', 70), face(s, 0.6, 0))
        turned(kit.add(p - vec(s * 0.03, 0.05, 0), f, 'ink', 'root', 70), face(-s, -0.6, 0))
    for q in (-long, long):
        for s in (1, -1):
            kit.tube([(s * (half + 0.1), -0.2, q * 0.99), (-s * 0.22, tall + 0.4, q * 0.99)], 0.06, 'plank', 'root', 5)
    turned(kit.add([(-half * 0.92, 0, long * 0.9), (half * 0.92, 0, long * 0.9), (0, tall * 0.93, long * 0.9)], [(0, 1, 2)], zone, 'root', 30), face(0, 0, 1))
    glowing = [(-0.5, 0.02, -long * 0.72), (0.55, 0.02, -long * 0.72), (0.1, 1.45, -long * 0.72)]
    turned(kit.add(glowing, [(0, 1, 2)], 'glow', 'root', 30), face(0, 0, -1))
    turned(kit.add([(-half * 0.92, 0, -long * 0.7), (half * 0.92, 0, -long * 0.7), (0, tall * 0.93, -long * 0.7)], [(0, 1, 2)], 'plank', 'root', 30), face(0, 0, -1))
    kit.lamps.append((kit.place((0, 0.9, -long * 1.1)), 0.9, 3.0))
    kit.pop()


def rack(kit, x, z, yaw):
    kit.push((x, ground(x, z), z), yaw)
    for s in (1, -1):
        kit.tube([(s * 1.9, -0.3, 0.35), (s * 1.75, 2.3, -0.1)], 0.09, 'plank', 'root', 5)
        kit.tube([(s * 1.9, -0.3, -0.45), (s * 1.75, 2.3, 0.05)], 0.09, 'plank', 'root', 5)
    kit.tube([(-2.2, 2.12, 0), (0, 2.0, 0), (2.25, 2.16, 0)], 0.08, 'deck', 'root', 5)
    columns = 9 if not kit.level else 4
    for i in range(columns):
        u = -1.55 + 3.1 * i / (columns - 1)
        drop = 1.25 + 0.35 * math.sin(i * 1.7)
        kit.tube([(u, 2.06, 0.02), (u + 0.12 * math.sin(i), 2.06 - drop, 0.05)], 0.028, 'rope', 'root', 3, caps=(False, False))
        if i and not kit.level:
            for v in (0.3, 0.62, 0.95):
                kit.tube([(u - 3.1 / 8, 2.06 - v, 0.05), (u, 2.02 - v, 0.05)], 0.024, 'rope', 'root', 3, caps=(False, False))
    for i in range(3 if not kit.level else 1):
        kit.bead((-1.3 + i * 1.25, 0.72, 0.07), 0.15, 'iron', 'root', 7, 4)
    kit.pop()


def lamp_post(kit, x, z, tall=3.3, yaw=0.0):
    y = ground(x, z)
    kit.push((x, y, z), yaw)
    kit.tube(flow([(0, -0.4, 0), (0.05, tall * 0.6, 0.05), (0, tall, -0.05), (0, tall + 0.25, -0.55)], 7), [0.12, 0.115, 0.11, 0.1, 0.09, 0.08, 0.06], 'plank', 'root', 6)
    spot = kit.lantern((0, tall + 0.1, -0.6), 1.35, 'root', 1.2, 5.0)
    kit.pop()
    return spot


def gate(kit, x, z, yaw, half, name, sign=True, tall=5.0):
    kit.push((x, ground(x, z), z), yaw)
    for s in (1, -1):
        lift = ground(*(kit.place((s * half, 0, 0))[[0, 2]])) - ground(x, z)
        kit.tube([(s * half, lift - 0.6, 0), (s * (half - 0.05), 2.4 + lift * 0.5, 0.06), (s * (half - 0.25), tall, 0)], [0.32, 0.28, 0.24], 'plank', 'root', 7)
        kit.bar((s * (half + 1.1), lift - 0.4, 0.5), (s * (half - 0.1), tall * 0.55, 0.05), 0.2, 0.2, 'plank', 'root', 0.2)
        kit.ring((s * (half - 0.08), 2.0 + lift, 0.04), 0.33, 0.09, 'rope', 'root', 9, 4)
    kit.tube([(-half - 0.8, tall - 0.2, 0), (0, tall + 0.1, 0), (half + 0.7, tall - 0.05, 0)], [0.2, 0.25, 0.2], 'plank', 'root', 7)
    if sign:
        banner(kit, ((-1.35, tall + 0.05, -0.28), (1.35, tall + 0.05, -0.28), (1.15, tall - 1.6, -0.3), (-1.2, tall - 1.45, -0.3)), 'root', 'sail', 0.42)
    kit.mark(name, (0, tall - 0.35, 0))
    kit.pop()


def camp(kit):
    kit.into('body')
    for i, (a, b) in enumerate(WALLS):
        steps = 11 if not kit.level else 4
        for k in range(steps):
            t = a + (b - a) * (k + 0.5) / steps
            x, z = around(t, RADIUS + 0.18 * math.sin(k * 2.1 + i))
            tall = 2.5 + 0.9 * hashed(i, k) + 0.25 * math.sin(k * 0.8 + i)
            out = around(t, 1.0)
            tip = 0.18 + 0.3 * (hashed(i, k, 3) - 0.4)
            side = 0.22 * (hashed(i, k, 5) - 0.5)
            pick = hashed(i, k, 7)
            log(kit, x, z, ground(x, z), tall, 0.27 if not kit.level else 0.7, 'plank' if pick > 0.5 else 'tar' if pick > 0.08 else 'patch', f'wall{i}', (out[0] * tip - out[1] * side, out[1] * tip + out[0] * side))
        if not kit.level:
            for h in (0.9, 1.9):
                line = []
                for k in range(5):
                    t = a + (b - a) * (0.03 + 0.94 * k / 4)
                    x, z = around(t, RADIUS - 0.3)
                    line.append((x, ground(x, z) + h + 0.12 * math.sin(k + i), z))
                kit.tube(line, 0.075, 'rope' if h > 1 else 'deck', f'wall{i}', 4)
        x0, z0 = around(a)
        x1, z1 = around(b)
        kit.marks[f'wall{i}'] = [round(v, 3) for v in (x0, z0, x1, z1)]
    for i in range(9):
        a = i * TAU / 9 + 0.2 * hashed(i)
        r = 1.15
        kit.box((math.cos(a) * r, ground(0, 0) + 0.12, math.sin(a) * r), (0.27, 0.22, 0.23), 'iron' if i % 3 else 'cage', 'root', 0.3, yaw=-a + 0.3 * hashed(i, 2))
    for i in range(4):
        a = i * TAU / 4 + 0.4
        kit.tube([(math.cos(a) * 0.95, ground(0, 0) + 0.08, math.sin(a) * 0.95), (-math.cos(a) * 0.12, ground(0, 0) + 0.62, -math.sin(a) * 0.12)], 0.12, 'plank' if i % 2 else 'fresh', 'root', 6)
    for i in range(3):
        a = i * TAU / 3 + 0.9
        kit.tube([(math.cos(a) * 1.7, ground(math.cos(a) * 1.7, math.sin(a) * 1.7) - 0.1, math.sin(a) * 1.7), (-math.cos(a) * 0.1, 3.15, -math.sin(a) * 0.1)], 0.07, 'plank', 'root', 5)
    kit.tube([(0, 3.0, 0), (0, 2.1, 0)], 0.025, 'rope', 'root', 3, caps=(False, False))
    kit.lathe((0, 1.28, 0), [(0.2, 0), (0.46, 0.16), (0.5, 0.42), (0.42, 0.62), (0.47, 0.7)], 'iron', 'root', 11, crease=60)
    kit.lathe((0, 1.28, 0), [(0.4, 0.645), (0.01, 0.65)], 'fresh', 'root', 9, caps=(False, False))
    kit.ring((0, 1.96, 0), 0.42, 0.028, 'iron', 'root', 10, 3, pitch=math.pi / 2, arc=0.5)
    kit.lamps.append((vec(0, 0.7, 0), 2.2, 8.5))
    kit.mark('fire', (0, ground(0, 0) + 0.25, 0))
    kit.mark('pot', (0, 2.05, 0))
    for i in range(3):
        a = 0.5 + i * 2.0
        x, z = math.cos(a) * 3.3, math.sin(a) * 3.3
        kit.push((x, ground(x, z), z), -a + math.pi / 2)
        kit.tube([(-1.0, 0.24, 0), (1.0, 0.27, 0.05)], 0.26, 'plank', 'root', 7)
        kit.pop()
    tent(kit, -9.5, -13.0, math.radians(208), 'sail', 1.15)
    tent(kit, 6.5, 15.0, math.radians(24), 'patch', 1.1)
    tent(kit, -16.0, 7.0, math.radians(-68), 'sail', 1.0)
    rack(kit, -17.0, -3.0, math.radians(82))
    rack(kit, 0.5, -16.2, math.radians(12))
    gate(kit, 14.3, -14.3, math.radians(-45), 4.1, 'trapA')
    gate(kit, 0.6, -23.2, math.radians(2), 3.9, 'trapB', False, 4.4)
    gate(kit, 20.4, -21.2, math.radians(-46), 4.3, 'trapC', False, 4.8)
    lamp_post(kit, 9.6, -17.6, yaw=math.radians(130))
    lamp_post(kit, -10.4, 10.2, yaw=math.radians(-60))
    lamp_post(kit, 17.4, 8.8, yaw=math.radians(60))
    coil(kit, (8.2, ground(8.2, 11.8), 11.8), 0.7, 3)
    coil(kit, (-14.6, ground(-14.6, -8.4), -8.4), 0.6, 3)
    for x, z, w in ((12.3, 11.6, 0.3), (13.4, 10.6, 1.2), (12.7, 11.0, 0.7)):
        lift = 0.45 if w != 0.7 else 1.35
        kit.box((x, ground(x, z) + lift, z), (0.55, 0.45, 0.5), 'deck' if w != 1.2 else 'plank', 'root', 0.14, yaw=w)
    for name, x, z, yaw in (('cageA', -11.6, -5.2, 0.9), ('cageB', -11.8, 5.0, 2.0), ('cageC', -2.8, 13.2, 3.0), ('cageD', 11.8, 5.6, -1.9)):
        kit.mark(name, (x, ground(x, z), z), yaw)
    kit.mark('watch', (15.0, ground(15.0, -4.6), -4.6), -0.6)
    kit.mark('flag', (3.9, ground(3.9, -8.6), -8.6))
    kit.tube([(3.9, ground(3.9, -8.6) - 0.4, -8.6), (3.95, 6.6, -8.6)], [0.13, 0.08], 'plank', 'root', 6)
    kit.bead((3.95, 6.65, -8.6), 0.15, 'glow', 'root', 7, 4)
    for i, (x, z) in enumerate(((14.6, 2.0), (15.4, 1.0), (-6.6, 16.0), (-7.6, 15.4), (-15.2, -10.0), (9.5, 14.0))):
        kit.mark(f'drum{i}', (x, ground(x, z) + 0.5, z))
    return {'reach': 1.3, 'detail': 250}


def sign(kit):
    kit.into('body')
    kit.tube([(0, -0.5, 0), (0.06, 1.6, 0), (0.0, 3.3, 0.04)], [0.16, 0.15, 0.13], 'plank', 'root', 7)
    kit.loft([[(-1.1, 2.1, q), (1.0, 2.2, q), (1.65, 2.68, q), (1.02, 3.12, q), (-1.05, 3.02, q)] for q in (0.18, 0.3)], 'deck', 'root', crease=30)
    from hunt_ships import hook_line
    ribs = [(0.35 - y * 0.36, 2.52 + x * 0.3, 0.33) for x, y in hook_line(0.8)]
    kit.tube(ribs, [0.075] * 13 + [0.065, 0.055, 0.04, 0.01], 'bone', 'root', 4, flat=0.4, ref=(0, 0, 1))
    ribs = [(0.35 - y * 0.36, 2.52 + x * 0.3, 0.15) for x, y in hook_line(0.8)]
    kit.tube(ribs, [0.075] * 13 + [0.065, 0.055, 0.04, 0.01], 'bone', 'root', 4, flat=0.4, ref=(0, 0, 1))
    kit.tube([(0, 3.2, 0.04), (0, 3.4, -0.55)], 0.05, 'iron', 'root', 5)
    kit.lantern((0, 3.35, -0.5), 1.2, 'root', 1.3, 4.5)
    kit.mark('lamp', (0, 2.75, -0.5))
    return {'reach': 0.7, 'detail': 80}


CAMP = {'camp': (SHIP, wall_bones(), camp), 'sign': (SHIP, SINGLE, sign)}
