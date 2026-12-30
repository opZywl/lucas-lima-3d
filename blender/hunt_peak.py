import math
import numpy as np
from hunt_shape import TAU, flow, hashed, smooth, unit, vec

ZONES = ['rock', 'dark', 'snow', 'ice', 'wood', 'plank', 'rope', 'iron', 'bone', 'glow', 'cloth', 'ink']
ROOT = [('root', None, 0, 0, 0)]


def ringed(radius, sides, seed, rough=0.12, stretch=1.0, turn=0.0):
    spots = []
    for j in range(sides):
        a = (j + 0.42 * (hashed(seed, j) - 0.5)) * TAU / sides + turn
        r = radius * (1 + rough * (hashed(seed, j, 3) - 0.5) * 2)
        spots.append((math.cos(a) * r * stretch, math.sin(a) * r))
    return np.array(spots)


def rock(kit, at, radius, tall, seed, sides=9, taper=0.8, deep=1.0, lean=(0, 0), stretch=1.0, snow=0.2, rough=0.1):
    sides = sides if not kit.level else max(5, sides - 3)
    ox, oy, oz = at
    body = tall - snow
    foot = ringed(radius * 1.16, sides, seed, rough, stretch)
    head = ringed(radius * taper, sides, seed, rough * 0.8, stretch)
    levels = [(-deep, 1.06), (0.0, 1.0), (0.38, 0.56), (0.72, 0.2), (1.0, 0.0)] if not kit.level else [(-deep, 1.0), (1.0, 0.0)]
    rings = []
    for i, (v, w) in enumerate(levels):
        y = v if v < 0 else v * body
        flat = foot * w + head * (1 - w)
        jag = 1 + 0.09 * np.array([hashed(seed, i, j) - 0.5 for j in range(sides)]) * (0 < i < len(levels) - 1)
        k = max(0.0, v)
        rings.append([(ox + p[0] * q + lean[0] * k, oy + y + (0.16 * (hashed(seed, i, j, 7) - 0.5) if 0 < i < len(levels) - 1 else 0), oz + p[1] * q + lean[1] * k) for j, (p, q) in enumerate(zip(flat, jag))])
    kit.loft(rings, lambda t, a: 'dark' if hashed(seed, round(t * 9), round(a * 40)) > 0.66 else 'rock', 'root', (False, True), crease=24)
    crown(kit, (ox + lean[0], oy + body, oz + lean[1]), head, snow, seed)


def crown(kit, at, outline, thick, seed, hang=0.34):
    ox, oy, oz = at
    n = len(outline) * (2 if not kit.level else 1)
    own = flow(np.column_stack([outline, np.zeros(len(outline))]), n, closed=True)[:, :2] if not kit.level else outline
    low = np.array([hang * hashed(seed, j, 11) ** 1.6 for j in range(n)])
    rows = [(1.03, -0.05, 1), (1.1, 0.02, 0.5), (1.06, thick * 0.62, 0), (0.86, thick * 0.96, 0), (0.45, thick, 0)] if not kit.level else [(1.06, -0.12, 0), (1.04, thick * 0.6, 0), (0.75, thick, 0)]
    rings = [[(ox + p[0] * k, oy + y - drop * low[j], oz + p[1] * k) for j, p in enumerate(own)] for k, y, drop in rows]
    kit.loft(rings, 'snow', 'root', (False, True), crease=75)


def ledge(kit, wide, deep, tall, seed, ices):
    n = 8 if not kit.level else 5
    top = np.array([(math.cos(a) * wide * (1 + 0.16 * (hashed(seed, j) - 0.5)), math.sin(a) * (deep if math.sin(a) < 0 else deep + 0.35) * (1 + 0.16 * (hashed(seed, j, 2) - 0.5))) for j, a in enumerate(np.linspace(0, TAU, n, endpoint=False) + 0.2)])
    drops = [(0.0, 1.0, 0), (-0.42, 1.0, 0.06), (-1.25, 0.72, 0.5), (-2.5, 0.32, 1.2)] if not kit.level else [(0.0, 1.0, 0), (-0.7, 0.9, 0.2), (-2.3, 0.3, 1.1)]
    rings = [[(p[0] * k * (1 + 0.16 * (hashed(seed, i, j) - 0.5)), tall - 0.24 + y + 0.3 * (hashed(seed, i, j, 4) - 0.5) * (i > 0), p[1] * k + back) for j, p in enumerate(top)] for i, (y, k, back) in enumerate(drops)]
    kit.loft(rings, lambda t, a: 'dark' if t > 0.6 or hashed(seed, round(t * 7), round(a * 30)) > 0.72 else 'rock', 'root', (True, False), crease=24)
    crown(kit, (0, tall - 0.24, 0), top * 0.98, 0.24, seed + 9, 0.42)
    if not kit.level:
        for j in range(ices):
            a = math.pi * (1.18 + 0.64 * j / max(1, ices - 1) + 0.08 * hashed(seed, j, 8))
            x, z, long = math.cos(a) * wide * 0.93, math.sin(a) * deep * 0.9, 0.3 + 0.6 * hashed(seed, j, 6)
            kit.tube([(x, tall - 0.34, z), (x * 0.99, tall - 0.42 - long * 0.5, z * 0.985), (x * 0.985, tall - 0.42 - long, z * 0.975)], [0.09, 0.055, 0.008], 'ice', 'root', 5, caps=(False, False))


def slab(kit):
    kit.into('body')
    ledge(kit, 1.5, 1.25, 0.95, 3, 3)
    kit.mark('top', (0, 0.95, 0))


def shelf(kit):
    kit.into('body')
    ledge(kit, 2.35, 1.35, 0.95, 14, 5)
    kit.push((-2.3, -0.95, 0.35), 0.25)
    ledge(kit, 1.0, 0.85, 0.75, 25, 2)
    kit.pop()
    rock(kit, (1.5, 0.5, 1.15), 0.75, 1.5, 28, 7, 0.72, 0.9, snow=0.18)
    kit.mark('top', (0, 0.95, 0))


def stump(kit):
    kit.into('body')
    rock(kit, (0, 0, 0), 1.45, 1.2, 4, 8, 0.86, 1.1)
    if not kit.level:
        rock(kit, (1.45, -0.05, 0.75), 0.55, 0.62, 9, 6, 0.75, 0.6, snow=0.14)
    kit.mark('top', (0, 1.2, 0))


def block(kit):
    kit.into('body')
    rock(kit, (0, 0, 0), 1.85, 2.1, 12, 9, 0.84, 1.3, stretch=1.08)
    rock(kit, (-1.75, -0.1, 0.9), 0.95, 1.05, 17, 7, 0.8, 0.9)
    if not kit.level:
        rock(kit, (0.6, -0.1, 1.9), 0.5, 0.55, 23, 6, 0.75, 0.6, snow=0.14)
    kit.mark('top', (0, 2.1, 0))


def tower(kit):
    kit.into('body')
    rock(kit, (0, 0, 0), 1.6, 3.3, 31, 8, 0.8, 1.3, rough=0.13)
    rock(kit, (1.45, -0.05, -0.7), 1.0, 1.75, 37, 7, 0.78, 1.0)
    if not kit.level:
        rock(kit, (-1.35, -0.05, -0.95), 0.62, 0.8, 41, 6, 0.75, 0.7, snow=0.15)
    kit.mark('top', (0, 3.3, 0))


def den(kit):
    kit.into('body')
    rock(kit, (0, 0, 0), 2.65, 3.5, 51, 10, 0.8, 1.6, stretch=1.1, snow=0.28)
    rock(kit, (2.65, -0.1, 0.5), 1.4, 1.9, 57, 8, 0.8, 1.2, snow=0.22)
    rock(kit, (-2.5, -0.1, -0.5), 1.15, 1.3, 63, 7, 0.78, 1.0)
    kit.mark('top', (0, 3.5, 0))


def mound(kit, at, size, seed, tall=0.5, bone='root'):
    x, y, z = at
    n = 11 if not kit.level else 6
    rows = [(1.0, -0.25), (0.9, 0.12), (0.62, 0.62), (0.28, 0.94)] if not kit.level else [(1.0, -0.2), (0.6, 0.7)]
    rings = [[(x + math.cos(a) * size[0] * k * (1 + 0.16 * (hashed(seed, j) - 0.5)), y + tall * h, z + math.sin(a) * size[1] * k * (1 + 0.16 * (hashed(seed, j, 3) - 0.5))) for j, a in enumerate(np.linspace(0, TAU, n, endpoint=False))] for k, h in rows]
    kit.loft(rings, 'snow', bone, (False, True), crease=80)


def hide(kit):
    kit.into('body')
    count = 25 if not kit.level else 9
    notch = [0.62, 0.8, 0.98, 1.1, 1.16, 1.12, 0.84, 0.8, 0.86, 1.18, 1.26, 1.2, 0.86, 0.82, 0.88, 1.24, 1.28, 1.18, 0.84, 0.8, 0.9, 1.14, 1.1, 0.86, 0.6]
    rows = []
    for i in range(count):
        t = i / (count - 1)
        turn = (t - 0.5) * 1.36
        tall = float(np.interp(t, np.linspace(0, 1, len(notch)), notch)) if not kit.level else 0.62 + 0.5 * math.sin(math.pi * t) ** 0.4
        r = 5.2 + 0.1 * (hashed(i, 3) - 0.5)
        root = smooth(min(t, 1 - t) / 0.17)
        fat = (0.75 + 0.25 * math.sin(math.pi * t)) * (0.2 + 0.8 * root)
        tall *= 0.35 + 0.65 * root
        side, ahead = vec(math.sin(turn), 0, -math.cos(turn)), 0
        mid = vec(0, 0, 5.0) + side * r
        shape = [(1.25, -0.3), (0.95, 0.16), (0.46, tall * 0.62), (0.3, tall * 0.96), (-0.12, tall), (-0.3, tall * 0.8), (-0.36, -0.3)]
        rows.append([mid + side * (o * fat) + vec(0, y + (0.07 * (hashed(i, k, 9) - 0.5) if 0 < k < 6 else 0), 0) for k, (o, y) in enumerate(shape)])
    kit.loft(rows, 'snow', 'root', (True, True), crease=62)
    for i, turn in enumerate((-0.68, 0.67)):
        mound(kit, (math.sin(turn) * 5.2, 0, 5.0 - math.cos(turn) * 5.2), (1.12, 1.05), 80 + i, 0.8)
    if not kit.level:
        for i, turn in enumerate((-0.44, -0.1, 0.3)):
            x, z = math.sin(turn) * 5.55, 5.0 - math.cos(turn) * 5.55
            lean = 0.25 * (hashed(i, 5) - 0.5)
            tip = (x + lean, 1.75 + 0.3 * hashed(i), z - 0.15)
            kit.tube([(x, 0.1, z), (x + lean * 0.5, 0.95, z - 0.05), tip], [0.045, 0.035, 0.012], 'wood', 'root', 4)
            for k in range(3):
                h = 0.85 + 0.28 * k
                side = 1 if k % 2 else -1
                kit.tube([(x + lean * h * 0.5, h, z - 0.05), (x + lean * h * 0.5 + side * 0.34, h + 0.2, z - 0.1)], [0.026, 0.01], 'wood', 'root', 3)
                kit.bead((x + lean * h * 0.5 + side * 0.24, h + 0.17, z - 0.09), (0.12, 0.06, 0.08), 'snow', 'root', 5, 3)


def ashes(kit):
    kit.into('body')
    for i in range(8):
        a = i * TAU / 8 + 0.2 * hashed(i)
        kit.box((math.cos(a) * 0.72, 0.08, math.sin(a) * 0.72), (0.2, 0.15, 0.16), 'rock' if i % 3 else 'dark', 'root', 0.3, yaw=-a)
        if i % 2 and not kit.level:
            kit.bead((math.cos(a) * 0.72, 0.24, math.sin(a) * 0.72), (0.17, 0.05, 0.13), 'snow', 'root', 6, 3)
    kit.lathe((0, 0, 0), [(0.62, 0.02), (0.4, 0.08), (0.05, 0.1)], 'dark', 'root', 9, caps=(False, True))
    for i in range(3):
        a = i * TAU / 3 + 0.5
        kit.tube([(math.cos(a) * 0.55, 0.12, math.sin(a) * 0.55), (-math.cos(a) * 0.16, 0.36, -math.sin(a) * 0.16)], [0.075, 0.06], 'ink', 'root', 5)
    kit.push((0.95, 0.05, 0.75), 0.6, 0, 1.15)
    kit.lathe((0, 0, 0), [(0.18, 0), (0.24, 0.12), (0.25, 0.34), (0.27, 0.36)], 'iron', 'root', 9, caps=(True, False), crease=50)
    kit.lathe((0, 0, 0), [(0.25, 0.35), (0.2, 0.06)], 'ink', 'root', 9, caps=(False, True))
    kit.pop()


def scope(kit):
    kit.into('body')
    for i in range(3):
        a = i * TAU / 3 + math.pi / 2
        kit.tube([(0, 1.18, 0), (math.cos(a) * 0.52, -0.08, math.sin(a) * 0.52)], [0.045, 0.032], 'plank', 'root', 5)
        kit.tube([(math.cos(a) * 0.24, 0.62, math.sin(a) * 0.24), (math.cos(a) * 0.2, 0.7, math.sin(a) * 0.2)], 0.06, 'iron', 'root', 5)
    kit.lathe((0, 1.13, 0), [(0.1, 0), (0.12, 0.05), (0.06, 0.12)], 'iron', 'root', 8)
    kit.tube([(0, 1.28, 0.52), (0, 1.28, 0.3), (0, 1.28, 0.28), (0, 1.28, -0.2), (0, 1.28, -0.22), (0, 1.28, -0.86)], [0.055, 0.055, 0.085, 0.085, 0.115, 0.125], 'rope', 'tube', 9, ref=(0, 1, 0), caps=(True, False))
    for z, r in ((0.52, 0.075), (0.28, 0.1), (-0.21, 0.13), (-0.86, 0.15)):
        kit.ring((0, 1.28, z), r, 0.022, 'iron', 'tube', 9, 4, pitch=math.pi / 2)
    piece = kit.lathe((0, 1.28, -0.84), [(0.12, 0.0), (0.01, 0.01)], 'ice', 'tube', 9, caps=(False, False), pitch=-math.pi / 2)
    kit.mark('eye', (0, 1.28, 0.62))


def sled(kit, broken=False):
    for s in (1, -1):
        if broken and s < 0:
            kit.tube([(-0.5, 0.05, 1.0), (-0.52, 0.06, 0.1), (-0.5, 0.12, -0.25)], [0.055, 0.055, 0.02], 'plank', 'root', 5)
        else:
            kit.tube(flow([(s * 0.5, 0.05, 1.15), (s * 0.5, 0.05, 0), (s * 0.5, 0.07, -1.0), (s * 0.48, 0.3, -1.42), (s * 0.45, 0.62, -1.38)], 8 if not kit.level else 4), 0.055, 'plank', 'root', 5)
        for z in (-0.75, 0, 0.8):
            kit.bar((s * 0.5, 0.06, z), (s * 0.44, 0.42, z), 0.07, 0.07, 'wood', 'root', 0)
    kit.tube([(-0.47, 0.56, -1.36), (0.47, 0.56, -1.36)], 0.04, 'plank', 'root', 5)
    for i in range(5 if not kit.level else 2):
        x = -0.42 + 0.21 * i if not kit.level else -0.22 + 0.44 * i
        if broken and i == 1:
            continue
        kit.box((x, 0.45, -0.02 + 0.06 * hashed(i)), (0.095 if not kit.level else 0.21, 0.035, 1.05), 'wood' if i % 2 else 'plank', 'root', 0.1 if not kit.level else 0)


def netroll(kit, at, long, r, yaw=0.0):
    kit.push(at, yaw)
    kit.tube([(-long / 2, 0, 0), (-long * 0.2, 0.01, 0), (long * 0.2, -0.01, 0), (long / 2, 0, 0)], [r * 0.9, r, r * 1.02, r * 0.88], 'rope', 'root', 8, ref=(0, 1, 0))
    if not kit.level:
        for i in range(4):
            x = -long / 2 + long * (i + 0.5) / 4
            kit.ring((x, 0, 0), r * 0.98, 0.022, 'plank', 'root', 7, 3, roll=math.pi / 2 + (0.4 if i % 2 else -0.4))
    for x in (-long * 0.3, long * 0.3):
        kit.ring((x, 0, 0), r * 1.02, 0.035, 'cloth', 'root', 8, 3, roll=math.pi / 2)
    kit.pop()


def sledge(kit):
    kit.into('body')
    sled(kit)
    kit.box((-0.14, 0.72, 0.62), (0.3, 0.24, 0.34), 'plank', 'root', 0.12, yaw=0.12)
    kit.box((0.25, 0.64, 0.72), (0.17, 0.16, 0.22), 'wood', 'root', 0.12, yaw=-0.2)
    netroll(kit, (0, 0.68, -0.15), 1.25, 0.19)
    netroll(kit, (0.05, 0.66, -0.58), 1.1, 0.17, 0.08)
    kit.box((0, 0.98, 0.6), (0.36, 0.045, 0.42), 'cloth', 'root', 0.4, yaw=0.12, roll=0.05)
    mound(kit, (-0.1, 0.99, 0.62), (0.34, 0.36), 5, 0.12)
    kit.tube([(0.44, 0.45, 1.0), (0.46, 1.35, 1.05), (0.44, 1.5, 0.86)], [0.035, 0.03, 0.025], 'wood', 'root', 4)
    kit.lantern((0.44, 1.46, 0.84), 0.55, 'root', 0.6, 1.6)
    kit.mark('lamp', (0.44, 1.18, 0.84))


def lost(kit):
    kit.into('body')
    kit.push((0, -0.05, 0), 0.0, 0.34, 0.5)
    sled(kit, True)
    netroll(kit, (0.1, 0.66, 0.3), 1.0, 0.18, 0.3)
    kit.pop()
    mound(kit, (0.55, 0, 0.75), (1.15, 0.95), 31, 0.62)
    mound(kit, (-0.35, 0, 0.9), (0.9, 0.7), 33, 0.42)
    kit.push((-1.5, 0.02, -0.9), 0.7, 0.1, 0.0)
    kit.box((0, 0.1, 0), (0.12, 0.04, 0.85), 'plank', 'root', 0.1)
    kit.pop()
    kit.tube([(1.45, -0.3, -0.7), (1.52, 1.0, -0.72), (1.66, 2.05, -0.8)], [0.055, 0.05, 0.035], 'wood', 'root', 5)
    rag = [(1.64, 1.95, -0.8), (1.6, 1.45, -0.77), (2.15, 1.72, -0.62), (2.3, 1.4, -0.72), (2.55, 1.66, -0.5), (2.2, 2.0, -0.7)]
    kit.add(rag, [(0, 1, 2), (0, 2, 5), (1, 3, 2), (2, 3, 4), (2, 4, 5)], 'cloth', 'root', 60)
    kit.add(rag, [(0, 2, 1), (0, 5, 2), (1, 2, 3), (2, 4, 3), (2, 5, 4)], 'cloth', 'root', 60)
    kit.push((-0.9, 0.12, -1.35), 0.4, 0.5, 2.5)
    kit.lathe((0, 0, 0), [(0.29, 0), (0.27, 0.12), (0.22, 0.4)], 'iron', 'root', 10, caps=(False, True), crease=50)
    kit.pop()


def beam(kit, a, b, r, zone='wood', n=6, wave=0.05):
    a, b = np.array(a, float), np.array(b, float)
    mid = (a + b) / 2 + vec(0, wave, 0)
    kit.tube([a, mid, b], [r * 1.06, r, r * 0.92], zone, 'root', n, far=4)


def bell(kit, at, r=0.12, bone='root'):
    kit.lathe(at, [(r * 1.05, -r * 1.7), (r * 0.85, -r * 1.35), (r * 0.62, -r * 0.6), (r * 0.42, -r * 0.18), (r * 0.1, 0)], 'rope', bone, 8, caps=(False, True), least=5)
    if not kit.level:
        kit.bead((at[0], at[1] - r * 1.75, at[2]), r * 0.26, 'iron', bone, 5, 3)


def fence(kit, seed, lamp):
    kit.into('body')
    half = 1.55
    for s in (1, -1):
        lean = 0.32 * (hashed(seed, s) - 0.5)
        tall = 1.55 + 0.5 * hashed(seed, s, 2)
        kit.tube([(s * half, -0.7, 0), (s * half + lean * 0.5, tall * 0.55, 0.05), (s * half + lean, tall, 0.02)], [0.14, 0.125, 0.115], 'wood', 'root', 6, far=4)
        mound(kit, (s * half, 0, 0), (0.42, 0.4), seed + s, 0.24)
        kit.bead((s * half + lean, tall + 0.02, 0.02), (0.16, 0.09, 0.16), 'snow', 'root', 7, 4)
    for k, y in enumerate((0.5, 0.98)):
        a, b = 0.3 * (hashed(seed, k, 5) - 0.5), 0.3 * (hashed(seed, k, 6) - 0.5)
        kit.bar((-half - 0.25, y + a, -0.13), (half + 0.25, y + b, -0.13), 0.2 if k else 0.23, 0.06, 'plank', 'root', 0.2, ref=(0, 0, 1))
        if not kit.level:
            kit.bar((-half * 0.8, y + a * 0.8 + 0.12, -0.13), (half * 0.55, y + b * 0.6 + 0.12, -0.13), 0.12, 0.06, 'snow', 'root', 0.3)
    if lamp:
        kit.push((half - 0.1, 1.72, -0.12))
        kit.tube([(0, 0, 0.12), (0, 0.22, -0.1), (0, 0.16, -0.32)], [0.045, 0.04, 0.03], 'wood', 'root', 4)
        kit.lantern((0, 0.14, -0.34), 0.62, 'root', 0.9, 2.6)
        kit.pop()
        kit.mark('lamp', (half - 0.1, 1.56, -0.46))


def fenceA(kit):
    fence(kit, 3, True)


def fenceB(kit):
    fence(kit, 8, False)


def garland(kit):
    kit.into('body')
    line = [(x, 1.42 - 0.34 * (1 - (x / 1.6) ** 2), 0) for x in np.linspace(-1.6, 1.6, 9 if not kit.level else 4)]
    kit.tube(line, 0.022, 'rope', 'root', 4, far=3, caps=(False, False))
    for i, x in enumerate((-1.15, -0.62, -0.1, 0.45, 1.0)):
        y = 1.42 - 0.34 * (1 - (x / 1.6) ** 2)
        if i % 2 == 0:
            bell(kit, (x, y - 0.02, 0), 0.13)
        elif not kit.level:
            kit.add([(x - 0.13, y, 0), (x + 0.13, y, 0), (x + 0.02, y - 0.34, 0.02)], [(0, 1, 2), (0, 2, 1)], 'cloth', 'root', 40)


def warn(kit):
    kit.into('body')
    for s in (1, -1):
        kit.tube([(s * 1.02, -0.8, 0.06), (s * 1.0, 1.2, 0.05), (s * (0.98 + 0.06 * s), 2.42 + 0.12 * s, 0.08)], [0.13, 0.12, 0.1], 'wood', 'root', 6, far=4)
        kit.bead((s * (0.98 + 0.06 * s), 2.46 + 0.12 * s, 0.08), (0.17, 0.09, 0.17), 'snow', 'root', 7, 4)
        mound(kit, (s * 1.02, 0, 0.05), (0.5, 0.44), 44 + s, 0.28)
    for k, (y, tilt, wide) in enumerate(((2.02, 0.02, 1.42), (1.6, -0.025, 1.5), (1.19, 0.015, 1.38))):
        kit.bar((-wide, y - tilt * 2, -0.06), (wide, y + tilt * 2, -0.06), 0.4, 0.08, 'plank' if k % 2 else 'wood', 'root', 0.12, ref=(0, 0, 1))
    kit.bar((-1.45, 2.27, -0.05), (1.45, 2.31, -0.05), 0.09, 0.2, 'snow', 'root', 0.4, ref=(0, 0, 1))
    if not kit.level:
        for i in range(3):
            x = 1.02 + 0.15 * i
            kit.tube([(x + 0.05, 2.1, -0.105), (x, 1.75, -0.112), (x - 0.11, 1.28 + 0.06 * i, -0.105)], [0.006, 0.04, 0.006], 'ink', 'root', 5, flat=0.5, ref=(0, 0, 1))
    kit.mark('text', (-0.2, 1.62, -0.125))


ROPE = 5.65
GATE = [('root', None, 0, 0, 0), ('swing', 'root', 0, ROPE, 0), ('north', 'swing', 3.1, ROPE - 0.35, 0), ('south', 'swing', -3.1, ROPE - 0.35, 0)]


def sagging(x, half=4.6, sag=0.62):
    return ROPE + 0.12 * x / half - sag * (1 - (x / half) ** 2)


def gate(kit):
    kit.into('body')
    half = 4.7
    for s in (1, -1):
        tall, lean = 6.35 + 0.22 * s, 0.24 * s
        kit.tube([(s * half, -0.9, 0), (s * half + lean * 0.2, 1.9, 0.09 * s), (s * half + lean * 0.8, 4.4, 0.02), (s * half + lean, tall, -0.08 * s)], [0.24, 0.21, 0.18, 0.15], 'wood', 'root', 7, far=4)
        kit.bead((s * half + lean, tall + 0.03, -0.08 * s), (0.25, 0.16, 0.25), 'snow', 'root', 7, 4)
        kit.tube([(s * (half + 1.05), -0.3, 0.12), (s * (half + 0.5), 0.9, 0.1), (s * (half + 0.04), 2.05, 0.06)], [0.11, 0.1, 0.085], 'plank', 'root', 6, far=4)
        mound(kit, (s * half, 0, 0), (0.8, 0.72), 101 + s, 0.42)
        if not kit.level:
            mound(kit, (s * (half + 1.0), 0, 0.12), (0.45, 0.42), 105 + s, 0.24)
            for y in (2.02, ROPE + 0.12 * s):
                for k in range(2):
                    kit.ring((s * half + lean * y / 6.2, y + 0.09 * k, 0.03 * s), 0.205, 0.045, 'rope', 'root', 7, 3, pitch=0.14 * (k - 0.5))
        x = s * (half - 0.72)
        kit.tube([(s * half + lean * 0.6, 3.05, 0.02), (s * (half - 0.35), 3.5, -0.03), (x, 3.52, -0.05)], [0.085, 0.07, 0.05], 'wood', 'root', 5, far=4)
        kit.lantern((x, 3.44, -0.05), 0.82, 'root', 1.0, 3.2)
        kit.mark('lamp0' if s > 0 else 'lamp1', (x, 3.04, -0.05))
    line = [(x, sagging(x), 0) for x in np.linspace(-4.85, 4.85, 13 if not kit.level else 7)]
    kit.tube(line, 0.05, 'rope', 'swing', 4, far=3, caps=(False, False))
    for s, bone in ((1, 'north'), (-1, 'south')):
        for i, x in enumerate((2.75, 3.12, 3.48, 3.85, 4.22)):
            y = sagging(s * x)
            if i % 2 == 0:
                bell(kit, (s * x, y - 0.03, 0), 0.22 - 0.02 * i, bone)
            elif not kit.level:
                kit.add([(s * x - 0.2, y, 0), (s * x + 0.2, y, 0), (s * x + 0.03, y - 0.52, 0.03)], [(0, 1, 2), (0, 2, 1)], 'cloth' if i == 1 else 'plank', bone, 40)
    tilt = 0.045
    for s in (1, -1):
        y = 4.76 + s * 2.0 * tilt
        kit.tube([(s * 2.0, sagging(s * 2.0), 0), (s * 1.96, y, 0)], 0.035, 'rope', 'swing', 4, far=3, caps=(False, False))
        kit.bar((s * 1.85, y + 0.06, 0.085), (s * 1.8, y - 1.36, 0.085), 0.2, 0.07, 'wood', 'swing', 0.1, ref=(0, 0, 1))
    for k, (y, wide, own) in enumerate(((4.46, 2.9, 0.0), (3.8, 2.76, -0.014))):
        kit.bar((-wide, y - wide * (tilt + own), 0), (wide, y + wide * (tilt + own), 0), 0.62, 0.1, 'plank' if k == 0 else 'wood', 'swing', 0.12, ref=(0, 0, 1))
    kit.bar((-2.8, 4.81 - 2.8 * tilt, 0), (2.75, 4.81 + 2.75 * tilt, 0), 0.13, 0.25, 'snow', 'swing', 0.4, ref=(0, 0, 1))
    if not kit.level:
        for i in range(3):
            x = 2.3 + 0.17 * i
            kit.tube([(x + 0.08, 4.72, -0.057), (x, 4.2, -0.068), (x - 0.18, 3.6 + 0.07 * i, -0.057)], [0.006, 0.048, 0.006], 'ink', 'swing', 5, flat=0.5, ref=(0, 0, 1))
    kit.mark('text', (-0.22, 4.14, -0.08))
    return {'reach': 0.7, 'detail': 90}


def skullpost(kit):
    kit.into('body')
    kit.tube([(0, -0.7, 0), (0.05, 0.9, 0.02), (-0.03, 1.75, 0)], [0.12, 0.1, 0.08], 'wood', 'root', 6, far=4)
    mound(kit, (0, 0, 0), (0.45, 0.42), 91, 0.26)
    goatskull(kit, (0, 1.9, -0.08), 0.9)


def goatskull(kit, at, k=1.0, pitch=0.0, yaw=0.0, roll=0.0):
    kit.push(at, yaw, pitch, roll, k)
    kit.loft([[(math.cos(a) * w, y + math.sin(a) * h, z) for a in np.linspace(0, TAU, 9 if not kit.level else 5, endpoint=False)] for z, y, w, h in ((0.22, 0.02, 0.1, 0.1), (0.1, 0.04, 0.21, 0.2), (-0.08, 0.02, 0.2, 0.18), (-0.24, -0.05, 0.13, 0.12), (-0.46, -0.13, 0.1, 0.075), (-0.52, -0.15, 0.06, 0.04))], 'bone', 'root', crease=60)
    for s in (1, -1):
        kit.bead((s * 0.165, 0.05, -0.12), (0.055, 0.07, 0.07), 'ink', 'root', 7, 4)
        kit.tube(flow([(s * 0.1, 0.18, 0.05), (s * 0.24, 0.42, 0.14), (s * 0.44, 0.46, 0.3), (s * 0.58, 0.24, 0.34), (s * 0.56, 0.02, 0.22)], 9 if not kit.level else 4), np.linspace(0.085, 0.015, 9 if not kit.level else 4), 'plank', 'root', 6, far=4)
    kit.pop()


def ribs(kit):
    kit.into('body')
    count = 6 if not kit.level else 3
    spine = [(0, 0.55 + 1.1 * math.sin(math.pi * (0.12 + 0.76 * t)), -2.2 + 4.4 * t) for t in np.linspace(0, 1, 8 if not kit.level else 4)]
    kit.tube(spine, [0.1, 0.13, 0.15, 0.16, 0.16, 0.15, 0.13, 0.1] if not kit.level else [0.12, 0.16, 0.16, 0.12], 'bone', 'root', 6, far=4)
    for i in range(count):
        t = (i + 0.7) / (count + 0.4)
        y, z = 0.55 + 1.1 * math.sin(math.pi * (0.12 + 0.76 * t)), -2.2 + 4.4 * t
        big = 0.75 + 0.5 * math.sin(math.pi * t)
        for s in (1, -1):
            cut_ = 0.62 if (i == 2 and s > 0) else 1.0
            path = flow([(0, y, z), (s * 0.75 * big, y + 0.12, z + 0.04), (s * 1.18 * big, y - 0.65, z + 0.1), (s * 0.95 * big, -0.35, z + 0.16)], 8 if not kit.level else 4)
            many = max(3, int(len(path) * cut_))
            kit.tube(path[:many], np.linspace(0.1, 0.045, many), 'bone', 'root', 5, far=3)
        if not kit.level:
            kit.bead((0, y + 0.13, z), (0.1, 0.14, 0.13), 'bone', 'root', 6, 4)
    mound(kit, (0.4, 0, 1.3), (1.5, 1.25), 71, 0.55)
    mound(kit, (-0.8, 0, -1.2), (1.0, 1.1), 73, 0.4)
    for x, z, w in ((0.25, -0.3, 0.6), (-0.1, 0.8, 0.5)):
        kit.bead((x * 0.2, 1.72 if z < 0 else 1.6, z), (0.26, 0.08, w), 'snow', 'root', 7, 4)


def bones(kit):
    kit.into('body')
    for (a, b, r) in (((-0.9, 0.12, 0.3), (0.5, 0.2, 0.75), 0.085), ((0.2, -0.15, -0.5), (0.95, 0.95, -0.75), 0.1)):
        a, b = np.array(a), np.array(b)
        kit.tube([a, (a + b) / 2, b], [r, r * 0.72, r], 'bone', 'root', 6, far=4)
        for end in (a, b):
            side = unit(np.cross(b - a, (0, 1, 0.2))) * r * 0.9
            for s in (1, -1):
                kit.bead(end + side * s, r * 1.25, 'bone', 'root', 7, 4)
    goatskull(kit, (-0.35, 0.3, -0.55), 1.25, -0.25, 0.6, 0.18)
    mound(kit, (0.1, 0, 0.15), (1.15, 0.8), 77, 0.24)
    mound(kit, (-0.75, 0, -0.3), (0.6, 0.55), 79, 0.26)


def snapped(kit):
    kit.into('body')
    n = 9 if not kit.level else 5
    kit.tube([(0, -0.8, 0), (0.02, 0.7, 0), (0.06, 1.9, 0.02)], [0.5, 0.4, 0.36], 'wood', 'root', n, caps=(False, False), far=5, crease=40)
    jag = np.array([(math.cos(a) * 0.36 + 0.06, 1.9, math.sin(a) * 0.36 + 0.02) for a in np.linspace(0, TAU, n, endpoint=False) + math.pi / n])
    for j in range(n):
        a, b = jag[j], jag[(j + 1) % n]
        tip = (a + b) / 2 * vec(0.86, 1, 0.86) + vec(0, 0.35 + 0.85 * hashed(j, 5), 0)
        kit.add([a, b, tip, (0.06, 1.95, 0.02)], [(0, 1, 2), (1, 0, 2), (1, 3, 2), (3, 0, 2)], ['wood', 'plank', 'plank', 'plank'], 'root', 20)
    kit.push((0.3, 0, 0), 0.35)
    kit.tube([(0.35, 1.55, 0), (1.6, 1.0, 0.1), (3.6, 0.38, 0.05), (6.4, 0.22, -0.1)], [0.33, 0.31, 0.24, 0.1], 'wood', 'root', 8, far=5, crease=40)
    for i in range(6 if not kit.level else 3):
        t = (i + 0.6) / (6 if not kit.level else 3)
        x, y = 2.2 + 3.9 * t, 0.75 - 0.5 * t
        wide = 1.55 * (1 - t * 0.72)
        turn = np.linspace(0, TAU, 9 if not kit.level else 5, endpoint=False)
        ring = [(x + 0.55 * wide * 0.5, y + math.sin(a) * wide * 0.72 * (1 if math.sin(a) > 0 else 0.35), math.cos(a) * wide * (1 + 0.14 * (hashed(i, k) - 0.5))) for k, a in enumerate(turn)]
        core = [(x - 0.55 * wide, y + math.sin(a) * 0.16, math.cos(a) * 0.16) for a in turn]
        inner = [(x + 0.2 * wide, y + math.sin(a) * 0.1, math.cos(a) * 0.1) for a in turn]
        kit.loft([core, ring, inner], lambda t_, a_: 'snow' if 0.04 < a_ < 0.46 else 'cloth', 'root', (False, False), crease=28)
    kit.pop()
    mound(kit, (0, 0, 0), (1.0, 0.95), 83, 0.4)


def skin(piece, x, y):
    a, b, c = (piece.points[piece.faces[:, k]] for k in range(3))
    size = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    size = np.where(np.abs(size) < 1e-9, 1e9, size)
    u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / size
    v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / size
    z = a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2])
    return z[(u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)].min(initial=0.0)


def scratch(kit, stone, x, top, long, lean, bend, seed):
    n = 11 if not kit.level else 5
    rows = []
    for i, t in enumerate(np.linspace(0, 1, n)):
        wide = 0.145 * math.sin(math.pi * (0.02 + 0.96 * t ** 0.8)) ** 0.7 * (0.82 + 0.4 * hashed(seed, i))
        mid = x + lean * t + bend * math.sin(math.pi * t) + 0.07 * (hashed(seed, i, 4) - 0.5) * math.sin(math.pi * t)
        y = top - long * t
        rows.append([(q, y, skin(stone, q, y) - out) for q, out in ((mid - wide, 0.014), (mid + wide * 0.4, 0.014), (mid + wide, 0.014), (mid + wide + 0.045 * math.sin(math.pi * t) ** 0.5, 0.02))])
    spots = np.array(rows).reshape(-1, 3)
    faces, zones = [], []
    for i in range(n - 1):
        for k, zone in enumerate(('ink', 'dark', 'ice')):
            a, b = i * 4 + k, i * 4 + k + 1
            faces += [(a, a + 4, b), (b, a + 4, b + 4)]
            zones += [zone, zone]
    q = spots[list(faces[len(faces) // 2])]
    if np.cross(q[1] - q[0], q[2] - q[0])[2] > 0:
        faces = [face[::-1] for face in faces]
    kit.add(spots, faces, zones, 'root', 60)


def claws(kit):
    kit.into('body')
    rock(kit, (0, 0, 0), 2.0, 3.1, 95, 8, 0.78, 1.4, stretch=1.25, snow=0.26)
    stone = kit.parts['body'][0]
    for i, (long, lean, bend) in enumerate(((1.12, -0.32, 0.05), (1.55, -0.26, -0.08), (1.4, -0.2, 0.09), (0.86, -0.1, -0.05))):
        scratch(kit, stone, -0.72 + 0.5 * i, 2.42 - (0.18, 0, 0.1, 0.34)[i], long, lean, bend, 31 + i)


RIM = [(0.0, 1.3), (0.44, 1.08), (0.6, 0.5), (0.56, 0.05), (0.98, -0.38), (1.12, -0.95), (0.72, -1.12), (0.44, -0.86), (0.36, -1.45), (0.0, -1.72), (-0.36, -1.45), (-0.44, -0.86), (-0.72, -1.12), (-1.12, -0.95), (-0.98, -0.38), (-0.56, 0.05), (-0.6, 0.5), (-0.44, 1.08)]


def print_(kit):
    kit.into('body')
    many = 36 if not kit.level else 18
    line = flow([(x, 0.0, z) for x, z in RIM], many, closed=True)
    kit.add(np.vstack([line * vec(0.98, 0, 0.98) + vec(0, 0.045, 0), [(0, 0.045, 0)]]), [(j, many, (j + 1) % many) for j in range(many)], 'rock', 'root', 80)
    for x, z, r, long in ((0, 0.62, 0.34, 0.62), (-0.68, -0.62, 0.2, 0.4), (0, -0.92, 0.22, 0.52), (0.68, -0.62, 0.2, 0.4)):
        way = unit(vec(x * 0.75, 0, z)) if z < 0 else vec(0, 0, -1)
        side = vec(-way[2], 0, way[0])
        spots = [vec(x, 0.066, z) + side * math.cos(a) * r + way * math.sin(a) * long * (1.35 if math.sin(a) > 0 and z < 0 else 1) for a in np.linspace(0, TAU, 9 if not kit.level else 5, endpoint=False)]
        kit.add(spots + [vec(x, 0.066, z)], [(j, len(spots), (j + 1) % len(spots)) for j in range(len(spots))], 'dark', 'root', 80)
    if not kit.level:
        whole = np.vstack([line, line[:2]])
        kit.tube(whole + vec(0, 0.035, 0), 0.085 + 0.05 * np.array([hashed(i % many, 3) for i in range(many + 2)]), 'snow', 'root', 5, ref=(0, 1, 0), caps=(False, False), crease=80)
    for piece in kit.parts['body'][:5]:
        q = piece.points[piece.faces[0]]
        if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0:
            piece.faces = piece.faces[:, ::-1]


SCOPE = [('root', None, 0, 0, 0), ('tube', 'root', 0, 1.24, 0)]
SHAPES = (('slab', slab), ('shelf', shelf), ('stump', stump), ('block', block), ('tower', tower), ('den', den), ('hide', hide), ('ashes', ashes), ('scope', scope), ('sledge', sledge), ('lost', lost), ('fenceA', fenceA), ('fenceB', fenceB), ('garland', garland), ('gate', gate), ('warn', warn), ('skullpost', skullpost), ('ribs', ribs), ('bones', bones), ('snapped', snapped), ('claws', claws), ('print', print_))
BONES = {'scope': SCOPE, 'gate': GATE}
PEAK = {name: (ZONES, BONES.get(name, ROOT), make) for name, make in SHAPES}
