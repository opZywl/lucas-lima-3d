from serra_stack import *
from serra_house import rail


def small_roof(c, w, y, half=0.85, rise=0.95, kind='plank', horns=0.5, seed=0, z=0.0, skin='planks_red', edge=TIMBER):
    with c.at((0, y, z), yaw=RIGHT):
        roof = Roof(w, half, rise, 0.0, lift=0.24, flare=0.34, prow=0.28, tip=0.12)
        if kind == 'turf':
            turf(c, roof, 0.2, 3, seed)
        else:
            cover(c, roof, 4, 0.36, skin, 0.045, seed)
        lining(c, roof, nu=4, ns=3)
        trim(c, roof, edge, 0.24, 0.09, 0.2, horns, purlins=False, lean=False)
    return roof


def jobboard(c, style=0, seed=0, w=2.6, h=1.5, low=1.2):
    x = w / 2 + 0.34
    y = low + h / 2
    tall = low + h + 0.75
    if style == 1:
        for s in (-1, 1):
            c.log((s * x, -0.6, 0), (s * (x + 0.06), tall + 0.3, 0.02), 0.25, 0.19, 'bark', 9, 3, 0.09, cap_m='wood_plain')
            c.log((s * (x + 0.05), tall - 0.7, 0), (s * (x + 0.55), tall - 0.2, 0.1), 0.1, 0.05, 'bark', 6, lip=0.0)
            for q in (low - 0.02, low + h + 0.1):
                c.lashing((s * x, q, 0), (0, 1, 0), 0.5, 0.5, 4, 0.035, up=(0, 0, 1))
    elif style == 2:
        for s in (-1, 1):
            q = -0.4
            while q < tall - 0.15:
                k = c.rng.uniform(0.42, 0.58)
                g = lerp(1.05, 0.72, q / tall)
                c.block((g * c.rng.uniform(0.92, 1.06), k + 0.02, g * c.rng.uniform(0.9, 1.05)), ROCK if c.rng.random() < 0.55 else WARM, 0.08, 0.035, (s * (x + 0.12), q + k / 2, 0), rotation(c.rng.uniform(-0.12, 0.12)), scale=2.1, dark=c.rng.uniform(0, 0.2))
                q += k
    else:
        for s in (-1, 1):
            post(c, (s * x, 0, 0), tall, 0.36, 'knob' if style != 4 else 'spire', foot=0.34)
            carve(c, (s * x, 1.02, 0), [(0, 0.46), (0.2, 0.46)], GOLD if style != 4 else 'planks_red', caps=(True, True))
    with c.at((0, 0, 0), yaw=FRONT):
        boards(c, -w / 2 - 0.12, w / 2 + 0.12, low - 0.1, low + h + 0.1, 'planks_deck', 0.36, 0.08, seed, z=-0.05, jut=0.01)
        for q in (low - 0.14, low + h + 0.14):
            c.beam((-x - 0.25, q, 0.02), (x + 0.25, q, 0.02), 0.26, 0.24, TIMBER, 0.045, segments=2, wobble=0.03)
        for s in (-1, 1):
            c.beam((s * (w / 2 + 0.07), low - 0.05, 0.06), (s * (w / 2 + 0.07), low + h + 0.05, 0.06), 0.13, 0.15, TIMBER, 0.025, up=(0, 0, 1))
    with c.at((0, 0, 0.0), yaw=BACK):
        boards(c, -w / 2 - 0.12, w / 2 + 0.12, low - 0.1, low + h + 0.1, 'planks_deck', 0.45, 0.05, seed + 1, z=0.0, jut=0.01)
    if style in (0, 1, 2):
        small_roof(c, w + 1.7, tall - 0.12, 0.95, 1.0, 'turf' if style == 1 else 'plank', 0.55, seed, skin='planks_red' if style == 0 else 'planks_blue')
    elif style == 3:
        small_roof(c, w + 1.8, tall - 0.12, 1.05, 0.95, 'plank', 0.5, seed, skin='roof_shingles')
        for s in (-1, 1):
            c.beam((s * 0.8, tall + 0.5, 0), (s * 0.75, tall + 1.35, 0), 0.22, 0.22, 'planks_red', 0.03, up=(0, 0, 1))
        small_roof(c, w - 0.2, tall + 1.15, 0.72, 0.95, 'plank', 0.6, seed + 4, skin='roof_shingles')
    else:
        curve = [(q, tall - 0.05 + 0.6 * (1 - (q / (x + 0.5)) ** 2), 0) for q in np.linspace(-x - 0.5, x + 0.5, 11)]
        c.path_beam(curve, 0.32, 0.36, TIMBER, 0.05, up=(0, 0, 1))
        for s in (-1, 1):
            horn(c, (s * (x + 0.45), tall - 0.02, 0), (s, 0.1, 0), (0, 1, 0), size=0.8, w=0.3, h=0.3)
        shield(c, (0, tall + 0.72, -0.24), rotation(FRONT), 0.66, 'matte_black', 'matte_black', 'metal_gold', 4, False)
    return y


def boards_at(b, index, at, yaw, style, reach=4.0, panel=None):
    c = Clay(f'parada {index}', 60 + index)
    with c.at(at, yaw=yaw):
        y = jobboard(c, style, index * 5 + 1)
    b.clay(c)
    dx, dz = front(yaw, 0.125)
    b.screen(f'emprego{index}', (at[0] + dx, at[1] + y, at[2] + dz), yaw, 2.6, 1.5, kind='job', index=index, style='wood', lit=False)
    b.collider('box', (at[0], at[1] + 1.6, at[2]), half=(1.9, 1.7, 0.3), yaw=yaw, surface='wood')
    q = panel or (at[0] + front(yaw, reach)[0], at[2] + front(yaw, reach)[1])
    b.point('panel', (q[0], b.drop(*q), q[1]), yaw + math.pi, panel={'kind': 'jobs', 'index': index}, radius=6)


def deck(c, b, center, yaw, w, d, y, seed=0, rails=(), step=2.6, stairs=None, deep=9.0):
    cx, cz = center
    rnd = random.Random(seed)
    with c.at((cx, y, cz), yaw=yaw):
        n = max(3, int(round(d / 0.52)))
        for i in range(n):
            z = -d / 2 + d * (i + 0.5) / n
            c.beam((-w / 2 - rnd.uniform(0, 0.12), -0.05, z), (w / 2 + rnd.uniform(0, 0.12), -0.05, z), d / n - 0.02, 0.11, DECK, 0.0, dark=rnd.uniform(0, 0.12))
        nx, nz = max(1, int(round(w / step))), max(1, int(round(d / step)))
        for i in range(nx + 1):
            x = -w / 2 + 0.15 + (w - 0.3) * i / nx
            c.beam((x, -0.22, -d / 2 - 0.15), (x, -0.22, d / 2 + 0.15), 0.24, 0.27, TIMBER, 0.04)
            for j in range(nz + 1):
                z = -d / 2 + 0.2 + (d - 0.4) * j / nz
                px, _, pz = turned(yaw, x, 0, z)
                low = b.drop(cx + px, cz + pz) - y
                if low < -0.45:
                    low = max(low - 0.4, -deep)
                    c.log((x, low, z), (x, -0.3, z), 0.17, 0.14, TIMBER, 8, 1, 0.05, lip=0.0)
                    if low < -2.2 and i < nx:
                        x1 = -w / 2 + 0.15 + (w - 0.3) * (i + 1) / nx
                        c.beam((x, low * 0.7, z), (x1, -0.4, z), 0.13, 0.15, TIMBER, 0.0)
        for name in rails:
            a, e = {'front': ((-w / 2, -d / 2), (w / 2, -d / 2)), 'back': ((-w / 2, d / 2), (w / 2, d / 2)), 'left': ((-w / 2, -d / 2), (-w / 2, d / 2)), 'right': ((w / 2, -d / 2), (w / 2, d / 2))}[name]
            rail(c, (a[0], 0, a[1]), (e[0], 0, e[1]), 0.98, 1.7, rope=True)


def guard(b, c, track, s0, s1, side_, u=3.25, step=2.3, solid=True):
    n = max(1, int(round((s1 - s0) / step)))
    pts = [track.at(s0 + (s1 - s0) * i / n, side_ * u) for i in range(n + 1)]
    for i, p in enumerate(pts):
        c.log(p - (0, 0.4, 0), p + (0, 0.62, 0), 0.13, 0.12, 'bark', 6, lip=0.02, cap_m='wood_plain')
    for a, e in zip(pts[:-1], pts[1:]):
        f = unit(e - a)
        c.log(a + (0, 0.5, 0) - f * 0.12, e + (0, 0.5, 0) + f * 0.12, 0.13, 0.12, 'bark', 7, lip=0.02, cap_m='wood_plain', dark=c.rng.uniform(0, 0.15))
    if solid:
        b.barrier(pts, 0.75, 0.15)


def gate(b, at, yaw, title, half=4.0, h=5.3, name='portal', banners=('#f0463a', '#ffcf46'), seed=0, size=0.42, light=1.15):
    x, y, z = at
    c = Clay(name, 70 + seed)
    foot = [b.drop(x + side(yaw, q * half)[0], z + side(yaw, q * half)[1]) - y for q in (-1, 1)]
    with c.at((x, y, z), yaw=yaw):
        for q, low in zip((-1, 1), foot):
            carve(c, (q * half, min(low, 0) - 0.6, 0), [(0, 1.15), (0.6 - min(low, 0) + 0.4, 1.1)], TIMBER, caps=(False, False))
            carve(c, (q * half, -0.6, 0), [(1.0, 1.25), (1.16, 0.96), (h - 0.7, 0.72), (h - 0.6, 0.98), (h - 0.2, 0.98), (h - 0.1, 0.74), (h + 0.5, 0.74)], TIMBER)
            for yy, k, m in ((0.9, 1.06, GOLD), (1.35, 1.0, 'planks_red'), (h - 1.7, 0.92, GOLD)):
                carve(c, (q * half, yy, 0), [(0, k), (0.3, k * 0.985)], m, caps=(True, True))
            for z_ in (-1, 1):
                brace(c, (q * half, h - 1.5, z_ * 0.2), (q * (half - 1.5), h - 0.1, z_ * 0.16), 0.28, 0.55, TIMBER, 5, up=(-q * 0.7, 0.7, 0))
            for k in range(5):
                a = c.rng.uniform(0, TAU)
                c.boulder(c.rng.uniform(0.28, 0.5), MOSS if k % 2 else ROCK, 1, (1.1, 0.75, 1), 0.25, (q * half + math.cos(a) * 0.7, low - 0.05, math.sin(a) * 0.7), scale=2.0)
        for lift, k, w, m in ((0.0, 1.0, 0.62, TIMBER), (1.05, 0.82, 0.46, 'planks_red')):
            curve = [(q * (half + 1.2) * k, h + lift + 0.55 * abs(q) ** 2.4, 0) for q in np.linspace(-1, 1, 11)]
            c.path_beam(curve, w, w * 1.1, m, w * 0.2, up=(0, 0, 1))
            for q in (-1, 1):
                horn(c, (q * (half + 1.2) * k, h + lift + 0.55, 0), (q, 0.35, 0), (0, 1, 0), size=1.15 * k, w=w * 0.92, h=w * 0.9, m=m)
        for q in (-0.45, 0, 0.45):
            c.beam((q * half, h + 0.2, 0), (q * half, h + 1.0, 0), 0.34, 0.34, GOLD, 0.05, up=(0, 0, 1))
        for q in (-1.35, 1.35):
            c.tube([(q, h - 0.2, 0), (q, h - 0.62, 0)], 0.03, ROPE, 5, skew=0.6)
        with c.at((0, h - 0.98, 0)):
            plaque(c, 4.5, 1.16, GOLD, 0.16, 0.3, (0, 0, 0))
            plaque(c, 4.2, 0.88, 'planks_red', 0.26, 0.24, (0, 0, 0))
    b.clay(c)
    for way in (0, math.pi):
        dx, dz = front(yaw + way, 0.165)
        b.text(title, (x + dx, y + h - 0.98, z + dz), yaw + way, size, '#fff8ee', width=3.8)
    for i, q in enumerate((-1, 1)):
        dx, dz = side(yaw, q * half)
        b.collider('cylinder', (x + dx, y + 2.4, z + dz), radius=0.55, height=5.6, surface='wood')
        ex, ez = side(yaw, q * (half - 1.0))
        b.place('lanterna', (x + ex, y + h - 0.28, z + ez), yaw, light)
        if banners:
            fx, fz = front(yaw, -0.62)
            b.point('flag', (x + dx + fx, y + h - 0.35, z + dz + fz), yaw + math.pi, width=0.95, height=3.0, color=banners[i], style='banner')
    return x, y, z, yaw


def arch(b, s, track, title, **kw):
    x, z = track.xz(s)
    return gate(b, (x, b.drop(x, z), z), track.yaw(s), title, **kw)


def cairns(c, b, center, count, spread=2.6, seed=0, big=1.0):
    rnd = random.Random(seed)
    for i in range(count):
        a, r = rnd.uniform(0, TAU), spread * math.sqrt(rnd.uniform(0.05, 1))
        x, z = center[0] + math.cos(a) * r, center[1] + math.sin(a) * r
        k = big * rnd.uniform(0.55, 1.15)
        cairn(c, (x, b.drop(x, z) - 0.08, z), tuple(q * k for q in (0.5, 0.4, 0.31, 0.22, 0.14, 0.08)[:rnd.randint(4, 6)]))


def swing_seat(c, drop=2.6, w=0.62):
    for x in (-1, 1):
        c.rope([(x * w / 2, 0, 0), (x * w / 2, -drop + 0.02, 0)], 0.028, step=0.1)
    c.beam((-w / 2 - 0.12, -drop, 0), (w / 2 + 0.12, -drop, 0), 0.3, 0.06, BRIGHT, 0.015)


def telescope(c, at, yaw, tilt=0.15):
    with c.at(at, yaw=yaw):
        for i in range(3):
            a = TAU * i / 3 + 0.5
            c.beam((math.cos(a) * 0.55, -0.1, math.sin(a) * 0.55), (math.cos(a) * 0.06, 1.35, math.sin(a) * 0.06), 0.07, 0.07, TIMBER, 0.012)
        c.lathe([(0.1, 1.28), (0.12, 1.34), (0.07, 1.42), (0.06, 1.5)], 'metal_gold', 9)
        d = np.array([0, math.sin(tilt), -math.cos(tilt)])
        p = np.array([0, 1.56, 0])
        for a, e, r, m in ((-0.62, 0.1, 0.055, 'metal_gold'), (0.08, 0.62, 0.075, TIMBER), (0.6, 0.95, 0.092, 'metal_gold'), (-0.7, -0.6, 0.075, 'metal_gold')):
            c.log(p + d * a, p + d * e, r, r, m, 10, lip=0.008, wobble=0.0)


def chime(c, n=6, r=0.16, m='bamboo'):
    c.tube([(0, 0, 0), (0, -0.25, 0)], 0.01, ROPE, 4)
    c.lathe([(0.03, -0.24), (r + 0.05, -0.27), (r + 0.05, -0.3), (0.03, -0.3)], TIMBER, 10)
    for i in range(n):
        a = TAU * i / n
        k = 0.42 + 0.09 * i
        x, z = math.cos(a) * r, math.sin(a) * r
        c.tube([(x, -0.3, z), (x, -0.42, z)], 0.006, ROPE, 3)
        c.log((x, -0.42, z), (x, -0.42 - k, z), 0.032, 0.032, m, 7, lip=0.0, wobble=0.0)
    c.tube([(0, -0.3, 0), (0, -1.05, 0)], 0.006, ROPE, 3)
    c.slab([(-0.07, -0.1), (0.07, -0.1), (0.05, 0.1), (-0.05, 0.1)], 0.02, PALE, 0.004, origin=(0, -1.12, 0))


def trail_protos(b):
    for name, build in (('balanco', swing_seat), ('sino_vento', chime)):
        p = Clay(name, 5)
        build(p)
        b.proto(name, p, reach=90)
    p = Clay('sino_vento_ferro', 6)
    chime(p, 5, 0.13, 'metal_brushed')
    b.proto('sino_vento_ferro', p, reach=80)
    b.mover('sinos', ['sino_vento'], 'swing', angle=0.12, period=2.2, axis='x')
    b.mover('sinos_ferro', ['sino_vento_ferro'], 'swing', angle=0.14, period=1.8, axis='z')


def trail(b):
    t = b.trail
    trail_protos(b)
    c = Clay('trilha', 71)
    arch(b, 15.5, t, 'CAREER TRAIL||TRILHA DA CARREIRA', seed=1)
    x, z = t.xz(6.5, -6.4)
    boards_at(b, 0, (x, b.drop(x, z) - 0.05, z), face(x, z, *t.xz(-1.0, 1.0)), 0, panel=t.xz(4.5, -1.2))
    cairns(c, b, t.xz(11, -8), 4, 1.8, 4)
    b.place('banco', tuple(t.at(1.5, -6.6)), t.yaw(1.5) + LEFT)
    b.place('fogareu', tuple(t.at(10.5, -5.0, -0.05)), 0.3)
    b.point('fire', tuple(t.at(10.5, -5.0, 1.38)), size=0.6)

    s = 139.0
    yaw = t.yaw(s)
    y = float(t.at(s)[1]) + 0.05
    cx, cz = t.xz(s, -6.9)
    deck(c, b, (cx, cz), yaw, 6.8, 9.0, y, 3, ('left', 'front', 'back'))
    x, z = t.xz(s + 3.9, -5.6)
    boards_at(b, 1, (x, y, z), face(x, z, *t.xz(s - 5, 1.2)), 1, panel=t.xz(s - 1.5, 0.0))
    b.collider('box', (cx, y - 0.6, cz), half=(3.4, 0.6, 4.5), yaw=yaw, surface='wood')
    with c.at((cx, y, cz), yaw=yaw):
        for q in (-1, 1):
            for r in (-1, 1):
                c.log((-2.4 + r * 0.62, -0.05, 1.2 + q * 1.35), (-2.4 + r * 0.08, 3.3, 1.2 + q * 1.2), 0.12, 0.1, 'bark', 7, lip=0.0)
            c.lashing((-2.4, 3.2, 1.2 + q * 1.2), (0, 1, 0), 0.34, 0.24, 4, 0.03)
        c.log((-2.4, 3.28, -0.35), (-2.4, 3.28, 2.75), 0.13, 0.12, 'bark', 8, cap_m='wood_plain')
    q = turned(yaw, -2.4, 3.2, 1.2)
    b.mover('balanco1', ['balanco'], 'swing', at=(cx + q[0], y + q[1], cz + q[2]), yaw=yaw + RIGHT, angle=0.42, period=3.1, axis='x', steady=True)
    q = turned(yaw, 1.4, 0.0, 3.3)
    b.point('flag', tuple(t.at(s - 4.6, -3.9, 4.6)), yaw + math.pi, width=0.9, height=2.6, color='#44adf4', style='banner')
    pole(c, t.at(s - 4.6, -3.9, -0.3), 5.1, t.yaw(s) + 0.0, 1.1)
    b.place('fogareu', (cx + turned(yaw, 2.6, 0, 3.6)[0], y, cz + turned(yaw, 2.6, 0, 3.6)[2]), 0.3)
    b.point('fire', (cx + turned(yaw, 2.6, 0, 3.6)[0], y + 1.42, cz + turned(yaw, 2.6, 0, 3.6)[2]), size=0.55)
    x, z = t.xz(118, -7.5)
    along = lambda turn: [(x + k * math.cos(turn), z - k * math.sin(turn)) for k in (-3.0, -1.0, 1.0, 3.0)]

    def tilt(turn):
        lies = [b.drop(*p) for p in along(turn)]
        return abs(lies[0] - lies[3]) + 2 * max(abs(lies[1] - (2 * lies[0] + lies[3]) / 3), abs(lies[2] - (lies[0] + 2 * lies[3]) / 3))
    turn = min((i * math.pi / 18 for i in range(18)), key=tilt)
    ends = along(turn)
    lies = [b.drop(*p) for p in ends]
    fallen(c, (ends[0][0], lies[0] + 0.42, ends[0][1]), (ends[3][0], lies[3] + 0.36, ends[3][1]), 0.52, 6, True, 4)
    for q in range(3):
        px, pz = (ends[q][0] + ends[q + 1][0]) / 2, (ends[q][1] + ends[q + 1][1]) / 2
        b.collider('box', (px, (lies[0] * (2.5 - q) + lies[3] * (q + 0.5)) / 3 + 0.4, pz), half=(1.0, 0.5, 0.46), yaw=turn, surface='wood')

    s = 200.5
    yaw = t.yaw(s)
    y = float(t.at(s + 2)[1]) + 0.05
    cx, cz = t.xz(s, -6.2)
    deck(c, b, (cx, cz), yaw, 5.6, 8.4, y, 5, ('left', 'front', 'back'))
    b.collider('box', (cx, y - 0.6, cz), half=(2.8, 0.6, 4.2), yaw=yaw, surface='wood')
    x, z = t.xz(s + 3.2, -4.9)
    boards_at(b, 2, (x, y, z), face(x, z, *t.xz(s - 6.5, 1.0)), 2, panel=t.xz(s - 1.0, 0.2))
    q = turned(yaw, -1.7, 0, -1.4)
    telescope(c, (cx + q[0], y, cz + q[2]), LEFT + yaw + math.pi * 0 + 0.5, -0.1)
    q = turned(yaw, -0.9, 0, 1.6)
    b.place('banco', (cx + q[0], y, cz + q[2]), yaw + RIGHT)
    cairns(c, b, t.xz(s - 10, -5.6), 3, 1.0, 9, 0.8)
    pole(c, t.at(s - 5.0, -3.8, -0.3), 5.1, yaw, 1.1)
    b.point('flag', tuple(t.at(s - 5.0, -3.8, 4.6)), yaw + math.pi, width=0.9, height=2.6, color='#ffcf46', style='banner')
    b.place('sino_vento', tuple(t.at(s + 3.2, -4.9, 3.3)), yaw)

    s = 249.0
    yaw = t.yaw(s)
    x, z = t.xz(s + 4.0, 5.0)
    boards_at(b, 3, (x, b.drop(x, z) - 0.05, z), face(x, z, *t.xz(s - 6.0, -1.0)), 3, panel=t.xz(s - 1.5, 0.4))
    x, z = t.xz(s - 2.5, 6.6)
    spring(b, c, (x, b.drop(x, z), z), face(x, z, *t.xz(s - 2.5, 0)))
    pole(c, t.at(s - 7.0, 4.2, -0.3), 5.1, yaw, -1.1)
    b.point('flag', tuple(t.at(s - 7.0, 4.2, 4.6)), yaw + math.pi, width=0.9, height=2.6, color='#f0463a', style='banner')
    b.place('fogareu', tuple(t.at(s + 8.2, 4.4, -0.05)), 0.7)
    b.point('fire', tuple(t.at(s + 8.2, 4.4, 1.38)), size=0.55)

    s = 316.0
    yaw = t.yaw(s)
    x, z = t.xz(s + 1.5, 6.0)
    boards_at(b, 4, (x, b.drop(x, z) - 0.05, z), face(x, z, *t.xz(s - 6.5, -0.5)), 4, panel=t.xz(s - 2.5, 0.6))
    cairns(c, b, t.xz(s - 3.5, 6.5), 3, 1.2, 14, 0.9)
    b.clay(c)

    c = Clay('trilha: guarda', 72)
    for s0, s1, k in ((55, 76, 1), (80, 100, 1), (104, 112, -1), (146, 158, -1), (166, 192, -1), (206, 222, 1), (225, 236, 1), (222, 236, -1), (256, 262, -1)):
        guard(b, c, t, s0, s1, k)
    b.clay(c, detail=False)


def pole(c, at, h, yaw, arm=1.1):
    x, y, z = at
    with c.at((x, y, z), yaw=yaw):
        c.log((0, 0, 0), (0, h, 0), 0.11, 0.085, TIMBER, 8, lip=0.0)
        knob(c, (0, h, 0), 0.12)
        c.log((-abs(arm) * 0.62, h - 0.2, -0.12), (abs(arm) * 0.62, h - 0.2, -0.12), 0.05, 0.05, TIMBER, 6, lip=0.01)
        c.block((0.7, 0.4, 0.7), WARM, 0.09, 0.04, (0, 0.2, 0), rotation(0.4), scale=2.0)


def spring(b, c, at, yaw):
    with c.at(at, yaw=yaw):
        for i, (x, y, z, r) in enumerate(((-1.3, 0.4, 1.2, 1.0), (0.2, 0.8, 1.6, 1.3), (1.5, 0.35, 1.3, 0.95), (0.9, 1.7, 1.9, 0.9), (-0.6, 1.8, 2.0, 0.85))):
            c.boulder(r, MOSS if i % 2 == 0 else ROCK, 2, (1.1, 0.9, 1), 0.3, (x, y, z), scale=2.0)
        c.log((0.05, 1.42, 0.9), (0.0, 1.28, -0.35), 0.13, 0.12, 'bark', 9, cap_m='wood_plain')
        g = [[(x, y, z) for x in (-0.09, 0.09)] for y, z in ((1.3, -0.36), (1.18, -0.47), (0.9, -0.55), (0.55, -0.58))]
        c.sheet(g, 'ice', flip=True)
        c.sheet(g, 'ice')
        with c.at((0, 0, -0.75)):
            ring_stones(c, 0.85, -0.15, 0.58, (0.46, 0.26), 8, 0.05)
            for i in range(8):
                a = TAU * i / 8
                c.block((0.62, 0.15, 0.34), WARM if i % 2 else ROCK, 0.05, 0.02, (math.sin(a) * 0.78, 0.6, math.cos(a) * 0.78), rotation(a), scale=2.0)
            disc(c, (0, 0.52, 0), 0.72, 'glass_dark', 14, rotation(0, -math.pi / 2))
        for i in range(5):
            candle(c, (-1.0 + 0.16 * i, 0.98 + 0.12 * math.sin(i * 2.0), 0.35 + 0.05 * (i % 2)), 0.12 + 0.03 * (i % 3), 0.035)
    b.collider('cylinder', (at[0] + front(yaw, 0.75)[0], at[1] + 0.3, at[2] + front(yaw, 0.75)[1]), radius=0.95, height=0.9, surface='stone')


def sample(b):
    protos(b)
    trail(b)
    t = b.trail
    return [('a', tuple(t.at(-6, 1, 3)), tuple(t.at(14, -2, 3)), 22), ('b', tuple(t.at(120, 2, 4)), tuple(t.at(142, -4, 2)), 24), ('c', tuple(t.at(184, 1, 4)), tuple(t.at(203, -3, 2)), 24), ('d', tuple(t.at(236, -1, 4)), tuple(t.at(254, 3, 2)), 24)]
