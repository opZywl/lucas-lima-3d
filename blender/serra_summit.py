from serra_village import *

TOP = 88.0
EDGE = -463.0
LAUNCH_Z = -108.6


def launch_curve(t):
    return TOP - 0.22 + 1.45 * t + 2.0 * t ** 2.4


def launch(b, c):
    x0, x1, half = -462.6, -480.6, 2.8
    n = 34
    pts = [(lerp(x0, x1, i / n), launch_curve(i / n)) for i in range(n + 1)]
    with c.at((0, 0, LAUNCH_Z)):
        for (xa, ya), (xb, yb) in zip(pts[:-1], pts[1:]):
            c.beam(((xa + xb) / 2, (ya + yb) / 2 - 0.045, -half - c.rng.uniform(0, 0.14)), ((xa + xb) / 2, (ya + yb) / 2 - 0.045, half + c.rng.uniform(0, 0.14)), math.hypot(xb - xa, yb - ya) - 0.012, 0.09, DECK, 0.0, up=unit((yb - ya, xa - xb, 0)), dark=c.rng.uniform(0, 0.24))
        for z in (-half + 0.15, -0.9, 0.9, half - 0.15):
            c.path_beam([(x, y - 0.3, z) for x, y in pts[::3]] + [(x1 - 0.3, pts[-1][1] - 0.24, z)], 0.24 if abs(z) < 2 else 0.34, 0.36, TIMBER, 0.05, up=(0, 1, 0))
        for s in (-1, 1):
            curb = [(x, y + 0.12, s * (half + 0.05)) for x, y in pts[1::3]]
            c.path_beam(curb, 0.22, 0.24, 'paint_white', 0.035, up=(0, 1, 0))
            for k in range(0, len(pts) - 3, 6):
                p, q = pts[k + 1], pts[k + 4]
                c.path_beam([(p[0], p[1] + 0.13, s * (half + 0.05)), (q[0], q[1] + 0.13, s * (half + 0.05))], 0.235, 0.245, 'matte_black', 0.02, up=(0, 1, 0))
            horn(c, (x1 - 0.2, pts[-1][1] - 0.2, s * (half - 0.15)), (-1, 0.32, 0), (0, 1, 0), size=2.1, w=0.36, h=0.42, n=14)
        for i, t in enumerate((0.3, 0.48, 0.66, 0.84, 0.98)):
            x, y = lerp(x0, x1, t), launch_curve(t) - 0.46
            c.beam((x, y, -half - 0.35), (x, y, half + 0.35), 0.28, 0.3, TIMBER, 0.045)
            foot = -467.6 - 0.9 * i * 0.5
            for s in (-1, 1):
                gx = foot - 0.5 * i
                gy = b.drop(gx, LAUNCH_Z + s * half * 0.8)
                c.beam((gx, gy - 0.6, s * half * 0.8), (x, y, s * half * 0.92), 0.34, 0.34, TIMBER, 0.05, segments=2, wobble=0.05)
                c.lashing((x, y, s * half * 0.92), (0, 0, 1), 0.42, 0.42, 4, 0.036, up=(0, 1, 0))
            if i < 4:
                x2, y2 = lerp(x0, x1, (0.3, 0.48, 0.66, 0.84, 0.98)[i + 1]), launch_curve((0.3, 0.48, 0.66, 0.84, 0.98)[i + 1]) - 0.5
                c.beam((x, y - 0.2, -half), (x2, y2, half), 0.16, 0.18, TIMBER, 0.02)
        for k in range(3):
            t = 0.36 + 0.2 * k
            x, y = lerp(x0, x1, t), launch_curve(t) + 0.015
            slope = math.atan2(launch_curve(t + 0.02) - launch_curve(t - 0.02), 0.04 * (x0 - x1))
            for s in (-1, 1):
                a, e = (x + 0.55, y - 0.55 * math.tan(slope), s * 1.5), (x - 0.55, y + 0.55 * math.tan(slope), 0.0)
                c.beam(a, e, 0.42, 0.03, 'paint_white', 0.0)
    line = [(lerp(x0, x1, t), launch_curve(t), 0) for t in np.linspace(0, 1, 15)]
    b.prism([(x, y, LAUNCH_Z + half) for x, y, _ in line], [(x, y, LAUNCH_Z - half) for x, y, _ in line], 0.35)
    b.point('ramp', (x1, launch_curve(1.0), LAUNCH_Z), RIGHT, width=5.6)
    with c.at((-461.2, b.drop(-461.2, LAUNCH_Z + 4.6), LAUNCH_Z + 4.6), yaw=-RIGHT + 0.45, roll=0.05):
        for x in (-0.95, 0.95):
            c.log((x, -0.4, 0), (x * 1.06, 2.5, 0), 0.12, 0.1, 'bark', 8, cap_m='wood_plain')
        for i, (w, y) in enumerate(((2.9, 1.95), (2.7, 1.52), (2.9, 1.09))):
            c.beam((-w / 2, y, -0.14), (w / 2, y + 0.03 * (i - 1), -0.14), 0.41, 0.09, (BRIGHT, PALE, BRIGHT)[i], 0.02, up=(0, 1, 0), segments=2, wobble=0.01)
        for x in (-0.95, 0.95):
            c.lashing((x, 1.98, -0.05), (0, 1, 0), 0.32, 0.34, 3, 0.028, up=(0, 0, 1))
            c.lashing((x, 1.08, -0.05), (0, 1, 0), 0.32, 0.34, 3, 0.028, up=(0, 0, 1))
    y = b.drop(-461.2, LAUNCH_Z + 4.6)
    dx, dz = front(-RIGHT + 0.45, 0.2)
    b.text('AT YOUR\nOWN RISK||POR SUA\nCONTA', (-461.2 + dx, y + 1.52, LAUNCH_Z + 4.6 + dz), -RIGHT + 0.45, 0.5, '#16130f', width=2.6)
    b.collider('box', (-461.2, y + 1.2, LAUNCH_Z + 4.6), half=(1.2, 1.2, 0.18), yaw=-RIGHT + 0.45, surface='wood')


def balcony(b, c):
    y = TOP + 0.05
    x0, x1 = -465.4, -472.6
    for s, z0, z1 in ((-1, -117.6, LAUNCH_Z - 3.3), (1, LAUNCH_Z + 3.3, -98.8)):
        n = int(round((z1 - z0) / 0.36))
        for i in range(n):
            z = lerp(z0, z1, (i + 0.5) / n)
            ex = x1 + 0.9 * (abs(z - LAUNCH_Z) / 9.0) ** 2 * 2.2
            c.beam((x0 + c.rng.uniform(-0.15, 0.15), y - 0.045, z), (ex - c.rng.uniform(0, 0.2), y - 0.045, z), (z1 - z0) / n - 0.014, 0.09, DECK, 0.0, dark=c.rng.uniform(0, 0.24))
        for q in (0.06, 0.5, 0.94):
            z = lerp(z0, z1, q)
            ex = x1 + 0.9 * (abs(z - LAUNCH_Z) / 9.0) ** 2 * 2.2
            c.beam((x0 + 0.6, y - 0.26, z), (ex - 0.6, y - 0.26, z), 0.3, 0.34, TIMBER, 0.05)
            horn(c, (ex - 0.6, y - 0.26, z), (-1, 0, 0), (0, -1, 0), size=0.6, w=0.26, h=0.3, n=9)
            for run in (0.55, 0.95):
                px = lerp(x0, ex, run)
                gx = -468.4 - 1.6 * run
                gy = b.drop(gx, z)
                c.beam((gx, gy - 0.5, z), (px, y - 0.42, z), 0.3, 0.3, TIMBER, 0.045, segments=2, wobble=0.05)
        pts = []
        for q in np.linspace(0, 1, 6):
            z = lerp(z0, z1, q)
            pts.append((x1 + 0.9 * (abs(z - LAUNCH_Z) / 9.0) ** 2 * 2.2 + 0.12, y, z))
        for a, e in zip(pts[:-1], pts[1:]):
            rail(c, a, e, 1.05, 2.0, rope=True, posts=(True, a is pts[-2]))
        rail(c, (x0 - 0.3, y, z0 if s < 0 else z1), pts[0] if s < 0 else pts[-1], 1.05, 1.9, rope=True, posts=(True, False))
        rail(c, (x0 - 1.0, y, z1 if s < 0 else z0), pts[-1] if s < 0 else pts[0], 1.05, 1.9, rope=True, posts=(True, False))
        cz, hz = (z0 + z1) / 2, abs(z1 - z0) / 2
        b.collider('box', ((x0 + x1) / 2 + 0.3, y - 0.2, cz), half=(3.4, 0.2, hz), surface='wood')
        b.collider('box', (x1 + 0.7, y + 0.6, cz), half=(0.2, 0.6, hz), surface='wood')


def beacon(b, c, at):
    x, y, z = at
    with c.at(at):
        ring_stones(c, 2.35, -0.3, 0.55, (0.85, 0.42), 3, 0.15, bulge=0.12)
        ring_stones(c, 1.7, 0.45, 1.45, (0.75, 0.4), 4, 0.25, bulge=0.12)
        pave(c, (0, 0), 0.52, 1.5, 2.3, 5, size=0.5)
        pave(c, (0, 0), 1.42, 0.0, 1.5, 6, size=0.55)
        for i in range(6):
            a = TAU * i / 6
            p = lambda r, h: (math.cos(a) * r, h, math.sin(a) * r)
            c.path_beam([p(1.35, 1.2), p(1.05, 2.3), p(1.2, 3.3), p(1.75, 4.25), p(1.95, 5.0)], 0.3, 0.3, TIMBER, 0.045, up=(-math.sin(a), 0, math.cos(a)))
            horn(c, p(1.95, 5.0), (math.cos(a) * 0.5, 1, math.sin(a) * 0.5), (math.cos(a), 0, math.sin(a)), size=0.75, w=0.24, h=0.24, n=10)
            c.lashing(p(1.12, 3.1), (0, 1, 0), 0.46, 0.46, 4, 0.04, up=(-math.sin(a), 0, math.cos(a)))
        c.lathe([(0.35, 2.75), (0.85, 2.95), (1.3, 3.4), (1.52, 3.95), (1.6, 4.0), (1.6, 4.12), (1.42, 4.12), (1.2, 3.6), (0.7, 3.3), (0.0, 3.25)], IRON, 18)
        hoop(c, (0, 3.45, 0), 1.38, 0.1, 0.12, 'metal_rust', 18, rotation(0, -math.pi / 2))
        for i in range(12):
            a = TAU * i / 12
            q = 0.95 if i % 2 else 0.6
            c.log((math.cos(a) * q, 3.65, math.sin(a) * q), (math.cos(a + 2.7) * 0.42, 5.1 + 0.25 * (i % 3), math.sin(a + 2.7) * 0.42), 0.14, 0.09, 'bark', 7, cap_m='wood_plain', dark=0.35)
    b.point('fire', (x, y + 4.15, z), size=1.7)
    b.point('sound', (x, y + 4.0, z), kind='fire', radius=30)
    b.collider('cylinder', (x, y + 0.6, z), radius=2.4, height=1.8, surface='stone')
    b.collider('cylinder', (x, y + 3.0, z), radius=1.6, height=3.4, surface='wood')


def bell(b, c, at, yaw):
    with c.at(at, yaw=yaw):
        for s in (-1, 1):
            for z in (-1, 1):
                c.beam((s * 1.75, -0.4, z * 0.95), (s * 1.45, 3.7, z * 0.12), 0.3, 0.3, TIMBER, 0.05, up=(0, 0, 1), segments=2, wobble=0.03)
            c.beam((s * 1.68, 0.9, -0.75), (s * 1.68, 0.9, 0.75), 0.2, 0.22, TIMBER, 0.03)
            brace(c, (s * 1.5, 2.6, 0), (s * 0.7, 3.62, 0), 0.18, 0.5, TIMBER, 5, up=(-s * 0.7, 0.7, 0))
        c.beam((-2.2, 3.72, 0), (2.2, 3.72, 0), 0.4, 0.42, TIMBER, 0.06, bow=0.12, segments=4)
        for s in (-1, 1):
            horn(c, (s * 2.2, 3.72, 0), (s, 0.1, 0), (0, 1, 0), size=0.8, w=0.3, h=0.32)
            c.lashing((s * 0.35, 3.72, 0), (1, 0, 0), 0.46, 0.46, 4, 0.04)
        small_roof(c, 4.2, 4.15, 0.95, 0.95, 'plank', 0.6, 5)
    p = Clay('sino', 41)
    p.tube([(0, 0, 0), (0, -0.62, 0)], 0.06, ROPE, 6, skew=0.6)
    hoop(p, (0, -0.72, 0), 0.13, 0.05, 0.06, 'metal_gold', 10)
    p.lathe([(0.0, -0.84), (0.2, -0.86), (0.34, -0.98), (0.42, -1.25), (0.5, -1.65), (0.66, -1.98), (0.78, -2.12), (0.78, -2.2), (0.68, -2.2), (0.42, -1.7), (0.34, -1.2), (0.0, -1.0)], 'metal_gold', 20)
    for q, r in ((-1.22, 0.425), (-1.72, 0.54), (-1.95, 0.665)):
        hoop(p, (0, q, 0), r, 0.03, 0.05, 'metal_gold', 20, rotation(0, -math.pi / 2))
    p.log((0, -1.2, 0), (0, -2.2, 0), 0.05, 0.05, IRON, 6)
    orb(p, (0, -2.25, 0), 0.13, IRON, 8)
    b.proto('sino', p, reach=160)
    b.mover('sino', ['sino'], 'swing', at=(at[0], at[1] + 3.52, at[2]), yaw=yaw, angle=0.22, period=2.9, axis='x', steady=True, solid=[{'shape': 'cylinder', 'at': (0, -1.7, 0), 'radius': 0.62, 'height': 1.1}], surface='metal')
    for s in (-1, 1):
        b.wall(at, yaw, s * 1.62, 1.8, 0, (0.22, 1.9, 0.8))


def pennants(b, c, posts, drop=1.3, names=(0, 1)):
    for a, e in zip(posts[:-1], posts[1:]):
        bunting(b, c, a, e, drop, names)


def summit(b):
    c = Clay('topo', 74)
    b.clearing(SUMMIT[0], SUMMIT[1], 14)
    pave(c, (-455.6, -108.6), TOP - 0.0, 0.0, 1.8, 3, ('granite_rough', ROCK), size=0.7, lift=0.05)
    grounded(b, c, (-455.6, -108.6), 1.85, 9.6, 4)
    launch(b, c)
    balcony(b, c)
    beacon(b, c, (-451.2, b.drop(-451.2, -115.2), -115.2))
    bell(b, c, (-459.9, b.drop(-459.9, -100.2), -100.2), 0.35)
    telescope(c, (-470.0, TOP + 0.05, -115.6), RIGHT + 0.3, -0.12)
    b.place('banco', (-466.8, TOP + 0.05, -115.4), RIGHT)
    b.place('banco', (-467.2, TOP + 0.05, -101.0), RIGHT)
    b.place('banco', (-446.8, b.drop(-446.8, -108.4), -108.4), RIGHT)
    tall = []
    for i, (x, z, yaw) in enumerate(((-463.4, -118.0, 0.2), (-463.6, -98.4, math.pi - 0.2), (-444.9, -113.4, -RIGHT), (-445.4, -102.6, -RIGHT))):
        y = b.drop(x, z)
        yaw = face(x, z, -455.6, -108.6)
        mast(c, (x, y, z), yaw, 9.6, 0.95)
        fx, fz = front(yaw, 0.24)
        b.point('flag', (x + fx, y + 9.2, z + fz), yaw + math.pi, width=1.5, height=5.6, color='#111111' if i % 2 == 0 else '#f2efe6', style='banner', emblem='dot')
        b.collider('cylinder', (x, y + 2, z), radius=0.3, height=4.2, surface='wood')
        tall.append(np.array((x, y + 8.4, z)))
    ring = lambda p, k: tuple(p + (0, k, 0))
    bunting(b, c, ring(tall[0], 0), ring(tall[1], 0), 2.2)
    bunting(b, c, ring(tall[1], 0), ring(tall[3], 0), 2.0)
    bunting(b, c, ring(tall[0], -0.6), ring(tall[2], 0), 1.4)
    bunting(b, c, ring(tall[2], 0), ring(tall[3], 0), 1.0)
    with c.at((-468.6, TOP + 0.05, -99.8), yaw=0.2):
        for s in (-1, 1):
            c.log((s * 1.1, -0.1, 0), (s * 1.0, 2.7, 0), 0.1, 0.09, 'bark', 7)
        c.log((-1.4, 2.65, 0), (1.4, 2.65, 0), 0.1, 0.1, 'bark', 8, cap_m='wood_plain')
    for i, q in enumerate((-0.7, 0.0, 0.7)):
        dx, dz = side(0.2, q)
        b.place('sino_vento' if i % 2 else 'sino_vento_ferro', (-468.6 + dx, TOP + 2.62, -99.8 + dz), 0.2, 1.1)
    for x, z in ((-458.4, -117.4), (-453.5, -100.6)):
        b.place('fogareu', (x, b.drop(x, z), z), 0.4)
        b.point('fire', (x, b.drop(x, z) + 1.42, z), size=0.6)
    cairns(c, b, (-446.5, -98.6), 3, 1.2, 21)
    for x, z in ((-448.0, -117.4), (-447.0, -116.4)):
        b.loose('barril', (x, b.drop(x, z), z), 0.3)
    b.clay(c)


def grounded(b, c, center, r0, r1, seed):
    rnd = random.Random(seed)
    cx, cz = center
    r = r0
    while r < r1 - 0.1:
        d = min(0.8 * rnd.uniform(0.85, 1.25), r1 - r)
        n = max(3, int(round((r + d / 2) * TAU / 1.05)))
        shift = rnd.uniform(0, 1)
        for i in range(n):
            if rnd.random() < 0.06 + 0.22 * smoothstep(r1 - 2.6, r1, r):
                continue
            a0, a1 = TAU * (i + shift) / n, TAU * (i + 1 + shift) / n
            e0, e1 = 0.03 / max(r, 0.2), 0.03 / (r + d)
            pts = [(a0 + e0, r + 0.03), (a1 - e0, r + 0.03), (a1 - e1, r + d - 0.03), ((a0 + a1) / 2, r + d - 0.01), (a0 + e1, r + d - 0.03)]
            up = rnd.uniform(0.03, 0.06)
            v = []
            for a, q in pts:
                q += rnd.uniform(-0.03, 0.03)
                x, z = cx + math.cos(a) * q, cz + math.sin(a) * q
                v.append((x, b.drop(x, z) + up, z))
            low = [(p[0], p[1] - 0.14, p[2]) for p in v]
            faces = [(0, 1, 2, 3, 4)] + [(k, k + 5, (k + 1) % 5 + 5, (k + 1) % 5) for k in range(5)]
            c.raw(v + low, faces, ROCK if rnd.random() < 0.55 else MOSS, 1.8, dark=rnd.uniform(0, 0.2))
        r += d


def sample(b):
    protos(b)
    trail_protos(b)
    village_protos(b)
    summit(b)
    return [('a', (-440, 95, -98), (-462, 90, -110), 22), ('b', (-505, 96, -90), (-466, 88, -108), 26), ('c', (-446, 90.5, -108.6), (-475, 90, -108.6), 24)]
