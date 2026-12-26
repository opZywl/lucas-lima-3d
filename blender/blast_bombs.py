import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blast_clay import *

ROPE = ['#fff0cf', '#e0a35c']
BRASS = ['#ffc13d', '#a8602c']
INK = '#43387a'
SPOT = '#a99cf2'
CHAR = '#3a3058'
FUSE_STEPS = 15


def fuse(clay, points, radius=0.062, collar=None):
    path = curve(points, FUSE_STEPS)
    clay.add(tube(path, radius, 8, paint=lambda j, i: int((i + j) % 4 == 0), wick=(0.02, 1.0)), ROPE, angle=70)
    tip = path[-1]
    away = path[-1] - path[-2]
    away /= np.linalg.norm(away)
    clay.add(tube([tip - away * 0.02, tip + away * 0.05], [radius * 1.22, radius * 0.9], 8, wick=(0.98, 1.0)), CHAR, angle=70)
    clay.extras['fuse'] = [[round(float(v), 4) for v in p] for p in curve(points, 8)]


def shine(clay, radius, facing=(-0.62, 0.62, 0.55), big=(0.2, 0.105), color=SPOT):
    f = np.array(facing) / np.linalg.norm(facing)
    clay.add(patch(oval(*big, 14, 2.4), radius, f, 0.012, rings=2), color, angle=80)
    aside = f + np.array((0.36, -0.2, 0.1))
    clay.add(patch(oval(big[1] * 0.52, big[1] * 0.52, 9), radius, aside, 0.012, rings=1), color, angle=80)


def bomb():
    c = Clay('bomb', rest=0.62)
    r = 0.62
    lats = [-90, -68, -46, -26, -13, -11, 11, 13, 26, 42, 56, 90]
    belt = lambda j: 0.034 if 5 <= j <= 6 else 0
    c.add(globe(r, lats, 28, paint=lambda j, i: int(4 <= j <= 6), swell=belt), [INK, '#ff5a38'], angle=30)
    for k in range(10):
        a = TAU * k / 10
        stud = globe((0.052, 0.036), [0, 34, 90], 8)
        m = Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, 0, r + 0.03)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        c.add(stud, BRASS[0], matrix=m, angle=80)
    neck = [(0.30, 0.50), (0.31, 0.60), (0.345, 0.635), (0.345, 0.735), (0.30, 0.79), (0.19, 0.79), (0.15, 0.74), (0, 0.735)]
    c.add(lathe(neck, 18, paint=lambda j, i: int(j >= 5)), BRASS, angle=38)
    shine(c, r)
    fuse(c, [(0, 0.72, 0), (0, 0.9, 0), (0.06, 1.05, 0.01), (0.19, 1.12, 0.03), (0.33, 1.08, 0.05), (0.45, 1.15, 0.06)], 0.068)
    return c


def keg():
    c = Clay('keg', rest=0.66)
    h = 0.66
    girth = lambda y: 0.45 + 0.12 * (1 - (y / h) ** 2)
    ys = [-h, -h + 0.035, -0.46, -0.24, 0, 0.24, 0.46, h - 0.035, h]
    profile = [(0, -h + 0.05), (0.36, -h + 0.05), (0.40, -h)] + [(girth(y) - (0.035 if abs(y) == h else 0), y) for y in ys] + [(0.40, h), (0.37, h - 0.06), (0, h - 0.06)]
    last = len(profile) - 2
    groove = lambda j, i: -0.022 if i % 3 == 0 and 3 < j < last - 2 else 0

    def stave(j, i):
        if j < 2 or j >= last:
            return 2
        return (i // 3) % 2

    c.add(lathe(profile, 30, paint=stave, swell=groove), ['#f7413c', '#fff3dc', '#df9450'], angle=36)
    for y in (-0.36, 0.36):
        r = girth(y)
        band = [(r - 0.03, y - 0.085), (r + 0.03, y - 0.07), (r + 0.045, y), (r + 0.03, y + 0.07), (r - 0.03, y + 0.085)]
        c.add(lathe(band, 30), '#54478f', angle=60)
        for k in range(6):
            a = TAU * (k + 0.5) / 6
            m = Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, y, r + 0.035)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
            c.add(globe((0.045, 0.032), [0, 36, 90], 7), BRASS[0], matrix=m, angle=80)
    c.add(lathe([(0.15, h - 0.07), (0.15, h + 0.0), (0.11, h + 0.035), (0, h + 0.035)], 12), BRASS[0], angle=40)
    fuse(c, [(0, h, 0), (0, h + 0.16, 0), (-0.07, h + 0.29, 0.03), (-0.2, h + 0.34, 0.07), (-0.33, h + 0.28, 0.1), (-0.44, h + 0.34, 0.12)], 0.064)
    return c


FLAME = [(0.0, -0.3), (0.15, -0.27), (0.245, -0.15), (0.255, 0.0), (0.2, 0.11), (0.155, 0.045), (0.13, 0.19), (0.04, 0.36), (0.015, 0.2), (-0.06, 0.12), (-0.11, 0.24), (-0.19, 0.1), (-0.25, -0.03), (-0.235, -0.17), (-0.14, -0.27)]
CORE = [(0.0, -0.25), (0.1, -0.22), (0.135, -0.12), (0.09, -0.01), (0.04, -0.04), (0.0, 0.1), (-0.06, 0.0), (-0.125, -0.08), (-0.115, -0.19)]


def crate():
    half = 0.56
    c = Clay('crate', rest=half)
    beam = 0.17
    tones = ['#ffb14a', '#f79a3a', '#ffbd60']
    sides = [(0, 0), (math.pi / 2, 0), (math.pi, 0), (-math.pi / 2, 0), (0, -math.pi / 2), (0, math.pi / 2)]
    wide = (half * 2 - beam) / 3
    for s, (yaw, pitch) in enumerate(sides):
        m = Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Translation((0, 0, half - 0.09))
        for k in range(3):
            c.add(rbox((wide - 0.012, half * 2 - 0.1, 0.09), 0.018), tones[(k + s) % 3], matrix=m @ Matrix.Translation(((k - 1) * wide, 0, 0)), angle=30)
        if s < 4:
            sign = m @ Matrix.Translation((0, 0, 0.055)) @ Matrix.Rotation(0.05 * (-1) ** s, 4, 'Z')
            c.add(slab(oval(0.36, 0.36, 16, 3.2), 0.05), ['#fff3dc', '#e8c79a'], matrix=sign, angle=30)
            c.add(slab([(x * 0.86, y * 0.86 - 0.02) for x, y in FLAME], 0.05), ['#ff3b30', '#c9203c'], matrix=sign @ Matrix.Translation((0, 0, 0.035)), angle=30)
            c.add(slab([(x * 0.86, y * 0.86 - 0.035) for x, y in CORE], 0.05), ['#ffdf3f', '#ff9a2a'], matrix=sign @ Matrix.Translation((0, 0, 0.055)), angle=30)
    edge = half - beam / 2 + 0.02
    for a in (-1, 1):
        for b in (-1, 1):
            c.add(rbox((half * 2 + 0.05, beam, beam), 0.034), '#d06d2c', at=(0, a * edge, b * edge), angle=30)
            c.add(rbox((beam, half * 2 + 0.05, beam), 0.034), '#c25f28', at=(a * edge, 0, b * edge), angle=30)
            c.add(rbox((beam, beam, half * 2 + 0.05), 0.034), '#d06d2c', at=(a * edge, b * edge, 0), angle=30)
    c.add(lathe([(0.17, half - 0.03), (0.17, half + 0.05), (0.13, half + 0.085), (0, half + 0.085)], 12), BRASS[0], angle=40)
    fuse(c, [(0, half, 0), (0, half + 0.18, 0), (0.05, half + 0.31, -0.03), (0.17, half + 0.38, -0.06), (0.3, half + 0.33, -0.1), (0.42, half + 0.38, -0.12)], 0.066)
    return c


def bauble():
    r = 0.6
    c = Clay('bauble', rest=r)
    lats = [-90, -66, -46, -33, -17, -3, 11, 19, 27, 44, 60, 90]
    jag = lambda j, i: {3: 7, 4: 7, 5: 7, 6: 7}.get(j, 0) * (1 if i % 4 < 2 else -1)
    paint = lambda j, i: {3: 1, 5: 2, 7: 1}.get(j, 0)
    c.add(globe(r, lats, 32, paint=paint, sway=jag), ['#f5344a', '#fff6e6', '#ffc93f'], angle=60)
    crimp = lambda j, i: 0.03 * (1 if i % 2 else -1) if j < 3 else 0
    c.add(lathe([(0.26, r - 0.07), (0.25, r + 0.0), (0.235, r + 0.1), (0.2, r + 0.155), (0, r + 0.17)], 20, swell=crimp), BRASS[0], angle=34)
    ring = [(math.cos(a) * 0.115, r + 0.25 + math.sin(a) * 0.115, 0) for a in np.linspace(0, TAU, 14, endpoint=False)]
    c.add(tube(ring, 0.034, 6, closed=True), BRASS[0], angle=70)
    shine(c, r, color='#ffb3b8')
    top = r + 0.3
    fuse(c, [(0, top - 0.1, 0.0), (0.01, top + 0.06, 0.03), (0.09, top + 0.2, 0.05), (0.22, top + 0.26, 0.04), (0.35, top + 0.2, 0.02), (0.46, top + 0.27, 0.0)], 0.06)
    return c


def snowman():
    c = Clay('snowman', rest=0.86)
    low = -0.86
    body, head = low + 0.5, low + 1.22
    soft = lambda r: lambda j, i: 0.0
    c.add(globe((0.58, 0.54), [-90, -58, -36, -14, 8, 30, 52, 74, 90], 22), '#fbfdff', at=(0, body, 0), angle=80)
    c.add(globe((0.41, 0.385), [-90, -56, -30, -6, 18, 42, 66, 90], 20), '#fbfdff', at=(0, head, 0), angle=80)
    ring = [(math.cos(a) * 0.36, low + 0.93 + 0.03 * math.sin(a * 2), math.sin(a) * 0.36) for a in np.linspace(0, TAU, 18, endpoint=False)]
    c.add(tube(ring, 0.1, 7, closed=True, paint=lambda j, i: (j // 3) % 2), ['#ff3f4d', '#fff0dc'], angle=80)
    for k, (x, drop) in enumerate(((0.16, 0.42), (0.02, 0.34))):
        tail = [(x, low + 0.92, 0.36), (x + 0.03, low + 0.78, 0.55), (x + 0.05 - k * 0.12, low + 0.92 - drop, 0.62)]
        c.add(tube(curve(tail, 6), [0.075, 0.08, 0.088, 0.096, 0.1, 0.1], 8, flat=0.42, up=(0, 0.2, 1), paint=lambda j, i: int(j == 3)), ['#ff3f4d', '#fff0dc'], angle=70)
    dark = '#3a3060'
    for x in (-0.14, 0.14):
        c.add(globe((0.058, 0.066), [-90, -20, 25, 90], 8), dark, at=(x, head + 0.08, 0.365), angle=80)
    for k in range(5):
        a = math.radians(-42 + 21 * k)
        c.add(globe(0.03, [-90, 0, 90], 6), dark, at=(math.sin(a) * 0.2, head - 0.08 - math.cos(a) * 0.075, 0.352), angle=80)
    for y, z in ((0.2, 0.545), (0.0, 0.585), (-0.2, 0.545)):
        c.add(globe(0.06, [-90, -15, 25, 90], 8), dark, at=(0, body + y, z * 0.99), angle=80)
    c.add(tube([(0, head, 0.36), (0.01, head - 0.005, 0.52), (0.035, head + 0.02, 0.72)], [0.085, 0.06, 0.018], 8, paint=lambda j, i: 0), '#ff8a2b', angle=70)
    for side in (-1, 1):
        arm = curve([(side * 0.5, body + 0.12, 0), (side * 0.72, body + 0.3, 0.04), (side * 0.86, body + 0.55, 0.02)], 5)
        c.add(tube(arm, [0.05, 0.046, 0.042, 0.04, 0.034], 6), '#a75d3a', angle=70)
        c.add(tube([arm[3], arm[3] + (side * 0.14, 0.05, 0.05)], 0.032, 6), '#a75d3a', angle=70)
    top = head + 0.3
    hat = [(0.40, 0.0), (0.42, 0.035), (0.40, 0.07), (0.275, 0.085), (0.27, 0.2), (0.285, 0.36), (0.265, 0.4), (0, 0.405)]
    c.add(lathe([(r, y) for r, y in hat], 20, paint=lambda j, i: int(j == 3)), ['#4a3f86', '#ffc13d'], at=(0, top - 0.02, 0), turn=(0, 0, 0.1), angle=40)
    peak = top + 0.36
    fuse(c, [(-0.03, peak, 0), (-0.03, peak + 0.16, 0), (0.03, peak + 0.29, 0.02), (0.15, peak + 0.33, 0.04), (0.27, peak + 0.27, 0.05), (0.36, peak + 0.33, 0.05)], 0.06)
    return c


def melon():
    r = (0.63, 0.57)
    c = Clay('melon', rest=0.57)
    lats = [-90, -72, -54, -38, -22, -6, 10, 26, 42, 58, 74, 90]
    wave = lambda j, i: 0.085 * (1 if j % 2 else -1) * (0 if j in (0, len(lats) - 1) else 1)
    stripes = [0, 0, 1, 1, 1, 0, 1, 1]
    c.add(globe(r, lats, 32, paint=lambda j, i: stripes[i % 8], twist=wave), ['#17884a', '#a4e455'], angle=70)
    window = [(-0.2, 0.13), (0.0, 0.17), (0.2, 0.13), (0.1, -0.05), (0.0, -0.23), (-0.1, -0.05)]
    face = (0.18, 0.16, 1)
    c.add(patch([(x * 1.28, y * 1.28 - 0.0) for x, y in window], r, face, 0.012, rings=3), '#f4ffd8', angle=80)
    c.add(patch(window, r, face, 0.024, rings=3), '#ff4a55', angle=80)
    for x, y in ((-0.075, 0.07), (0.075, 0.07), (0.0, -0.04)):
        c.add(patch([(x + u, y + v) for u, v in oval(0.02, 0.034, 6)], r, face, 0.034, rings=1), '#3a2a4c', angle=80)
    c.add(lathe([(0.19, 0.53), (0.16, 0.585), (0.1, 0.62), (0.085, 0.7), (0, 0.71)], 10, swell=lambda j, i: 0.05 * (i % 2) if j == 0 else 0), '#6fae3c', angle=40)
    shine(c, 0.6, facing=(-0.7, 0.6, 0.3), color='#e4ffb0')
    fuse(c, [(0, 0.67, 0), (0, 0.84, 0), (-0.05, 0.97, 0.01), (-0.17, 1.04, 0.03), (-0.31, 1.0, 0.05), (-0.42, 1.07, 0.06)], 0.062)
    return c


def chunk():
    c = Clay('chunk')
    c.add(rbox((1, 1, 1), 0.2, 1, taper=0.86), '#ffffff', turn=(0.1, 0.2, 0.05), angle=30)
    return c


def star():
    c = Clay('star')
    points = []
    for k in range(5):
        a = math.pi / 2 + TAU * k / 5
        for shift, r in ((-0.13, 0.94), (0.13, 0.94)):
            points.append((math.cos(a + shift) * r, math.sin(a + shift) * r))
        b = a + TAU / 10
        points.append((math.cos(b) * 0.5, math.sin(b) * 0.5))
    c.add(slab(points, 0.36, 0.11, 2, side=0), '#ffffff', angle=34)
    return c


KINDS = [bomb, keg, crate, bauble, snowman, melon]


def build():
    made = []
    for make in KINDS:
        c = make().bake(reach=0.7, rays=36, power=0.85)
        made.append(c)
    made += [chunk().bake(rays=8, power=0), star().bake(rays=8, power=0)]
    write(os.path.join(OUT, 'bombs.glb'), made)
    return made


if __name__ == '__main__':
    made = build()
    if 'shot' in kit.args():
        spots = [((k - 2.5) * 1.9, c.extras.get('rest', 0.6), 0) for k, c in enumerate(made[:6])]
        show(made[:6], 'notes/bombas/m_bombs.jpg', spots, (0, 2.6, 11.5), (0, 0.72, 0), lens=58, size=(1700, 560))
