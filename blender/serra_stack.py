from serra_works import *


def monolith(c, h, w, t, seed=0, m=ROCK, levels=11, sides=16, lean=0.0, scale=2.0, tip=0.45):
    rings = []
    for i in range(levels + 1):
        q = i / levels
        y = -0.6 + (h + 0.6) * q
        k = 1.06 - 0.16 * q if q < 1 - tip * 0.5 else (0.98 - 0.16 * q) * math.sqrt(max(0.0, 1 - ((q - 1 + tip * 0.5) / (tip * 0.5)) ** 2.4)) + 0.02
        ring = []
        for j in range(sides):
            a = -TAU * j / sides
            cx, cz = math.cos(a), math.sin(a)
            p = 0.46
            x = math.copysign(abs(cx) ** p, cx) * w / 2 * k
            z = math.copysign(abs(cz) ** 0.7, cz) * t / 2 * (0.75 + 0.25 * k)
            r = 1 + 0.07 * fractal(x * 1.7 + seed * 3, y * 1.3 + z * 2, 1.0, seed) + 0.05 * (noise.cell(Vector((x * 1.4 + seed, y * 1.1, z))) - 0.5)
            ring.append((x * r + lean * q, y, z * (r + 0.02)))
        rings.append(ring)
    v = np.concatenate([np.array(r) for r in rings])
    faces = []
    for i in range(levels):
        for j in range(sides):
            a, b_ = i * sides + j, i * sides + (j + 1) % sides
            faces.append((a, b_, b_ + sides, a + sides))
    faces.append(tuple(levels * sides + j for j in range(sides)))
    c.raw(v, faces, m, scale)


def emblem(c, kind, at, r=0.44, m='metal_gold'):
    x, y, z = at
    disc(c, (x, y, z + 0.05), r, TIMBER, 18)
    hoop(c, (x, y, z + 0.02), r, 0.1, 0.16, IRON, 18)
    z += 0.09
    k = r * 0.62
    line = lambda a, b, w=0.055: c.beam((x + a[0] * k, y + a[1] * k, z), (x + b[0] * k, y + b[1] * k, z), w, 0.05, m, 0.012, up=(0, 0, 1))
    if kind == 0:
        line((-0.35, 0.6), (-0.95, 0.0))
        line((-0.95, 0.0), (-0.35, -0.6))
        line((0.35, 0.6), (0.95, 0.0))
        line((0.95, 0.0), (0.35, -0.6))
        line((0.16, 0.75), (-0.16, -0.75))
    elif kind == 1:
        hoop(c, (x, y, z), k * 0.55, k * 0.3, 0.05, m, 16)
        for i in range(8):
            a = TAU * i / 8
            line((math.cos(a) * 0.68, math.sin(a) * 0.68), (math.cos(a) * 1.0, math.sin(a) * 1.0), 0.085)
    elif kind == 2:
        for i in range(3):
            hoop(c, (x, y + k * (0.56 - 0.56 * i), z), k * 0.74, 0.05, 0.05, m, 18, squash=0.36)
        for s in (-1, 1):
            line((s * 0.76, 0.56), (s * 0.76, -0.56), 0.045)
    elif kind == 3:
        p = [(math.cos(math.pi / 2 + TAU * i / 6), math.sin(math.pi / 2 + TAU * i / 6)) for i in range(6)]
        for i in range(6):
            line(p[i], p[(i + 1) % 6], 0.05)
        for i in (1, 3, 5):
            line((0, 0), p[i], 0.05)
    else:
        line((0, -0.7), (0, 0.55), 0.05)
        for s in (-1, 1):
            c.slab([(x + s * a * k, y + b * k) for a, b in ((0.02, 0.0), (0.45, 0.08), (0.85, 0.5), (0.9, 0.85), (0.45, 0.72), (0.12, 0.38))], 0.05, m, 0.012, origin=(0, 0, z))


def stand(c, index):
    monolith(c, 4.75, 3.45, 1.05, index * 3 + 2, lean=(index - 2) * 0.05)
    c.boulder(0.62, MOSS, 2, (1.2, 0.6, 1), 0.25, (-1.55, 0.05, -0.25), scale=2.0)
    c.boulder(0.5, ROCK, 2, (1.1, 0.7, 1), 0.25, (1.6, 0.05, 0.1), scale=2.0)
    c.boulder(0.36, MOSS, 1, (1.1, 0.7, 1), 0.25, (1.25, 0.02, -0.65), scale=2.0)
    with c.at((0, 0, -0.52), yaw=FRONT):
        w, h, y = 2.2, 2.8, 2.22
        c.slab([(-w / 2 - 0.06, y - h / 2 - 0.06), (w / 2 + 0.06, y - h / 2 - 0.06), (w / 2 + 0.06, y + h / 2 + 0.06), (-w / 2 - 0.06, y + h / 2 + 0.06)], 0.1, BRIGHT, 0.01, origin=(0, 0, 0.0), back=False, grain='y')
        for s in (-1, 1):
            c.beam((s * (w / 2 + 0.13), y - h / 2 - 0.42, 0.06), (s * (w / 2 + 0.13), y + h / 2 + 0.42, 0.06), 0.25, 0.26, TIMBER, 0.04, up=(0, 0, 1), segments=2, wobble=0.03)
            c.beam((-w / 2 - 0.5, y + s * (h / 2 + 0.13), 0.1), (w / 2 + 0.5, y + s * (h / 2 + 0.13), 0.1), 0.26, 0.25, TIMBER, 0.04, segments=2, wobble=0.03)
            for q in (-1, 1):
                c.lashing((s * (w / 2 + 0.13), y + q * (h / 2 + 0.13), 0.1), (1, 1 * q * s, 0), 0.34, 0.36, 3, 0.03, up=(0, 0, 1))
        emblem(c, index, (0, y + h / 2 + 0.68, 0.06), 0.44)


def stack(b, center, radius=10.0, spread=33.0, opening=0.0):
    cx, cz = center
    y = b.drop(cx, cz)
    for i in range(5):
        a = 180.0 + (2 - i) * spread * -1 + opening
        x, z = around(a, radius, center)
        yaw = face(x, z, cx, cz)
        c = Clay(f'pedra {i}', 40 + i)
        with c.at((x, y, z), yaw=yaw):
            stand(c, i)
        b.clay(c)
        dx, dz = front(yaw, 0.60)
        b.screen(f'stack{i}', (x + dx, y + 2.22, z + dz), yaw, 2.2, 2.8, kind='stack', index=i, style='wood', lit=False)
        b.collider('box', (x, y + 2.2, z), half=(1.72, 2.4, 0.6), yaw=yaw, surface='stone')
    for i in range(4):
        a = 180.0 + (1.5 - i) * spread * -1 + opening
        x, z = around(a, radius + 0.35, center)
        b.place('fogareu', (x, y, z), math.radians(a))
        b.point('fire', (x, y + 1.42, z), size=0.62)
    for s in (-1, 1):
        a = 180.0 + s * (spread * 2 + 21) + opening
        x, z = around(a, radius - 0.4, center)
        b.place('fogareu', (x, y, z), 0.4 * s)
        b.point('fire', (x, y + 1.42, z), size=0.62)
    b.point('panel', (cx, y, cz), panel={'kind': 'stack'}, radius=7)


def pave(c, center, y, r0, r1, seed=0, m=(ROCK, WARM), size=0.72, lift=0.035, sweep=TAU, start=0.0):
    rnd = random.Random(seed)
    cx, cz = center
    r = r0
    while r < r1 - 0.1:
        d = min(size * rnd.uniform(0.8, 1.2), r1 - r)
        n = max(3, int(round((r + d / 2) * sweep / (size * 1.35))))
        shift = rnd.uniform(0, 1)
        for i in range(n):
            a0, a1 = start + sweep * (i + shift) / n, start + sweep * (i + 1 + shift) / n
            g = 0.03
            rr0, rr1 = r + g, r + d - g
            e0, e1 = g / max(rr0, 0.2), g / rr1
            up = lift * rnd.uniform(0.6, 1.2)
            j = lambda: rnd.uniform(-0.03, 0.03)
            pts = [(a0 + e0, rr0), (a1 - e0, rr0), (a1 - e1, rr1), ((a0 + a1) / 2, rr1 + 0.02), (a0 + e1, rr1)]
            v = [(cx + math.cos(a) * (q + j()), y + up, cz + math.sin(a) * (q + j())) for a, q in pts]
            low = [(p[0] + (p[0] - cx) * 0.004, y - 0.05, p[2] + (p[2] - cz) * 0.004) for p in v]
            faces = [(0, 1, 2, 3, 4)] + [(k, k + 5, (k + 1) % 5 + 5, (k + 1) % 5) for k in range(5)]
            c.raw(v + low, faces, m[0] if rnd.random() < 0.6 else m[1], 1.8, dark=rnd.uniform(0, 0.2))
        r += d


def library(b, at, yaw):
    c = Clay('biblioteca', 51)
    w, d, y = 16.4, 7.2, 0.36
    wall = 4.0
    with c.at(at, yaw=yaw):
        plinth(c, w + 0.6, d + 0.6, y, (0.9, 0.42), 11, 0.09, deep=0.25, faces=(BACK, RIGHT, LEFT), top=False)
        with c.at((0, 0, -d / 2 - 0.05), yaw=FRONT):
            steps(c, w + 0.4, 2, y / 2, 0.5, seed=12)
        n = 16
        for i in range(n):
            z = -d / 2 - 0.2 + (d + 0.3) * (i + 0.5) / n
            c.beam((-w / 2 - 0.2, y - 0.03, z), (w / 2 + 0.2, y - 0.03, z), (d + 0.3) / n - 0.014, 0.08, DECK, 0.0, dark=c.rng.uniform(0, 0.2))
        with c.at((0, 0, 0), yaw=RIGHT):
            roof = fitted(w + 3.0, d / 2 + 1.35, 4.7, d / 2, y + wall, lift=1.25, flare=0.3, prow=1.0, tip=0.45, power=2.6)
            turf(c, roof, 0.34, 7, 13)
            lining(c, roof, nu=10)
            trim(c, roof, TIMBER, 0.46, 0.14, 0.36, 1.35, 0.0, 12, 0.7, lean=False)
            u = w / roof.length
            for yy, s in ((FRONT, -1), (BACK, 1)):
                with c.at((0, 0, s * w / 2), yaw=yy):
                    boards(c, -d / 2, d / 2, y + wall - 0.35, lambda x: roof.height(-x, u) - 0.13, 'planks_white', 0.36, 0.07, 14, peak=0)
                    c.beam((-d / 2 - 0.35, y + wall - 0.3, 0.05), (d / 2 + 0.35, y + wall - 0.3, 0.05), 0.34, 0.38, TIMBER, 0.05)
                    porthole(c, 0, y + wall + 1.35, 0.55, z=0.08, spokes=3)
                    boards(c, -d / 2 + 0.02, 0.4, y, y + 1.15, 'planks_blue', 0.4, 0.06, 15)
                    rail(c, (-d / 2, y + 1.0, 0), (0.4, y + 1.0, 0), 0.25, 2.0)
        with c.at((0, 0, d / 2), yaw=FRONT):
            boards(c, -w / 2, w / 2, y, y + wall - 0.1, 'planks_deck', 0.55, 0.07, 16)
            for q in (0.62, 1.96, 3.3):
                c.beam((-5.35, y + q, 0.1), (5.35, y + q, 0.1), 0.1, 0.13, TIMBER, 0.02)
            for i in range(12):
                x, h = -4.05 + (i % 6) * 1.62, y + 2.63 - 1.34 * (i // 6)
                c.beam((x - 0.72, h, 0.17), (x + 0.72, h, 0.17), 0.03, 1.04, 'planks_dark', 0.0)
                for s in (-1, 1):
                    c.beam((x + s * 0.7, h - 0.55, 0.19), (x + s * 0.7, h + 0.55, 0.19), 0.09, 0.07, 'metal_gold' if i in (0, 5, 8) else BRIGHT, 0.012, up=(0, 0, 1))
                    c.beam((x - 0.745, h + s * 0.525, 0.19), (x + 0.745, h + s * 0.525, 0.19), 0.07, 0.09, 'metal_gold' if i in (0, 5, 8) else BRIGHT, 0.012)
        with c.at((0, 0, d / 2 + 0.05), yaw=BACK):
            boards(c, -w / 2, w / 2, y, y + wall - 0.1, 'planks_deck', 0.6, 0.08, 17)
            for x in np.linspace(-w / 2, w / 2, 6):
                c.beam((x, y - 0.2, 0.1), (x, y + wall, 0.1), 0.34, 0.34, TIMBER, 0.05, up=(0, 0, 1))
        for i, x in enumerate(np.linspace(-w / 2, w / 2, 6)):
            h = wall - 0.15
            p = (x, y - 0.1, -d / 2 + 0.05)
            carve(c, p, [(0, 0.56), (0.35, 0.56), (0.4, 0.42), (1.1, 0.4), (1.16, 0.5), (1.32, 0.5), (1.38, 0.4), (h - 0.8, 0.36), (h - 0.74, 0.48), (h - 0.5, 0.5), (h - 0.42, 0.38), (h, 0.4)], TIMBER)
            plait(c, (x, y + 1.42, -d / 2 - 0.15), (x, y + h - 0.95, -d / 2 - 0.13), (0, 0, -1), 0.24, 2.2, 0.036, PALE, 2, 6)
        with c.at((0, 0, -d / 2 + 0.05), yaw=FRONT):
            c.beam((-w / 2 - 0.7, y + wall - 0.05, 0), (w / 2 + 0.7, y + wall - 0.05, 0), 0.4, 0.44, TIMBER, 0.06, segments=5, wobble=0.02)
            xs = np.linspace(-w / 2, w / 2, 6)
            for x0, x1 in zip(xs[:-1], xs[1:]):
                mid = (x0 + x1) / 2
                curve = [(lerp(x0 + 0.15, x1 - 0.15, t), y + wall - 1.05 + 0.86 * math.sin(math.pi * t) ** 0.6, 0) for t in np.linspace(0, 1, 11)]
                c.path_beam(curve, 0.2, 0.24, TIMBER, 0.03, up=(0, 0, 1))
        for x in np.linspace(-w / 2, w / 2, 6)[1:-1]:
            c.beam((x, y + wall - 0.05, -d / 2), (x, y + wall - 0.05, d / 2), 0.26, 0.3, TIMBER, 0.04, bow=0.2, segments=4)
        for s in (-1, 1):
            with c.at((s * (w / 2 - 0.42), y, 1.7), yaw=LEFT if s > 0 else RIGHT):
                for x in (-1.55, 0, 1.55):
                    c.beam((x, 0, 0), (x, 2.75, 0), 0.09, 0.42, TIMBER, 0.015, up=(1, 0, 0))
                for k in range(5):
                    c.beam((-1.6, 0.12 + k * 0.62, 0), (1.6, 0.12 + k * 0.62, 0), 0.42, 0.06, BRIGHT, 0.012)
                horn(c, (-1.55, 2.75, 0), (-1, 0.3, 0), (0, 1, 0), size=0.35, w=0.1, h=0.1)
                horn(c, (1.55, 2.75, 0), (1, 0.3, 0), (0, 1, 0), size=0.35, w=0.1, h=0.1)
        for i, x in enumerate((-3.4, 3.0)):
            with c.at((x, y, -1.1), yaw=0.06 - 0.1 * i):
                table(c, 2.7, 1.05, 0.8, i)
                open_book(c, (-0.6, 0.82, -0.2), 0.3)
                open_book(c, (0.65, 0.82, 0.18), math.pi - 0.2, 0.26)
                candle(c, (0.05, 0.82, 0.05))
                candle(c, (0.22, 0.82, -0.12), 0.1)
                for s in (-1, 1):
                    with c.at((0, 0, s * 0.95)):
                        bench(c, 2.2)
        ladder(c, (6.35, y, 0.55), (7.6, y + 2.85, 1.05), 0.5)
        ladder(c, (-5.9, y, 1.9), (-5.75, y + 3.4, 3.35), 0.55)
        with c.at((6.1, y, -1.9)):
            c.block((0.7, 0.75, 0.7), TIMBER, 0.05, 0.0, (0, 0.37, 0))
            hoop(c, (0, 1.32, 0), 0.5, 0.05, 0.05, IRON, 20, rotation(0.5, 0.4))
            hoop(c, (0, 1.32, 0), 0.47, 0.04, 0.05, 'metal_gold', 20, rotation(-0.7, 1.3))
            c.boulder(0.38, 'paint_blue', 2, (1, 1, 1), 0.0, (0, 1.32, 0))
            c.lathe([(0.2, 0.75), (0.08, 0.8), (0.06, 0.9)], IRON, 8)
    b.clay(c)
    place = lambda x, y_, z: (at[0] + turned(yaw, x, y_, z)[0], at[1] + y_, at[2] + turned(yaw, x, y_, z)[2])
    for i in range(12):
        x, h = 4.05 - (i % 6) * 1.62, y + 2.63 - 1.34 * (i // 6)
        b.screen(f'certificado{i}', place(x, h, d / 2 - 0.215), yaw, 1.3, 0.95, kind='certificate', index=i, style='paper', lit=True, glow=0.35)
    for s in (-1, 1):
        for k in range(4):
            for q in (-0.78, 0.78):
                b.place('livros' if (k + int(q > 0)) % 2 else 'livros2', place(s * (w / 2 - 0.42), y + 0.15 + k * 0.62, 1.7 + q), yaw + (LEFT if s > 0 else RIGHT), 1.35)
    for x, z, k in ((-3.0, -1.0, 0.82), (3.6, -0.95, 0.82), (-6.6, -0.6, 0), (-6.2, -1.1, 0), (5.2, 2.9, 0), (0.2, 2.6, 0), (-0.3, 2.9, 0), (4.6, 2.7, 0), (-5.0, 2.9, 0)):
        b.place('pilha', place(x, y + k, z), x)
    for x in (-6.56, -3.28, 0, 3.28, 6.56):
        b.place('lanterna', place(x, y + wall - 0.3, -d / 2 + 0.05), yaw, 1.05)
    b.wall(at, yaw, 0, y / 2 - 0.1, 0, (w / 2 + 0.3, y / 2 + 0.1, d / 2 + 0.25))
    b.wall(at, yaw, 0, 2.3, d / 2 + 0.05, (w / 2, 2.2, 0.3))
    for s in (-1, 1):
        b.wall(at, yaw, s * (w / 2 - 0.3), 1.6, 1.6, (0.55, 1.6, 2.0))
    for x in np.linspace(-w / 2, w / 2, 6):
        b.collider('cylinder', place(x, 2.1, -d / 2 + 0.05), radius=0.31, height=3.9, surface='wood')
    for x in (-3.4, 3.0):
        b.wall(at, yaw, x, y + 0.4, -1.1, (1.35, 0.42, 0.55))
    q = place(0, 0, -d / 2 - 5.4)
    b.point('panel', (q[0], b.drop(q[0], q[2]), q[2]), yaw + math.pi, panel={'kind': 'certificates'}, radius=6)
    return roof, place


def sample(b):
    protos(b)
    stack(b, (0, 0))
    c = Clay('piso', 3)
    pave(c, (0, 0), 0.0, 0.5, 6.4, 5)
    b.clay(c)
    library(b, (26, 0, 4), 0.0)
    return [('a', (17, 4.5, 6), (-6, 2.6, -1), 24), ('b', (27, 3.4, -18), (26, 3.2, 2), 24), ('c', (-1.5, 2.2, -1), (-9.5, 2.4, 0.4), 28)]
