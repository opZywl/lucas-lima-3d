from caminhos_craft import *


def solid_box(b, a, z, half_w, thick, surface='wood', extra=0.15, side=(1, 0, 0), drop=None):
    a, z = np.asarray(a, float), np.asarray(z, float)
    f = unit(z - a)
    right = unit(np.cross(f, (0, 1, 0)))
    up = np.cross(-f, right)
    mid = (a + z) / 2 - up * (thick / 2 if drop is None else drop)
    size = float(np.linalg.norm(z - a)) / 2 + extra
    m = np.stack([right, up, -f], 1)
    b.data['colliders'].append({'shape': 'box', 'at': rounded(mid), 'quat': quaternion(m), 'half': rounded((half_w, thick / 2, size)), 'surface': surface})


def deck_boxes(b, road, a, z, hw, step=4.6):
    ss = road.steps(a, z, step)
    for p, q in zip(ss, ss[1:]):
        solid_box(b, road.at(p), road.at(q), hw, 0.36, 'wood', 0.12)


def rail_boxes(b, road, a, z, u, height=1.15, thick=0.3, surface='wood', step=6.5):
    ss = road.steps(a, z, step)
    for p, q in zip(ss, ss[1:]):
        solid_box(b, road.at(p, u, height), road.at(q, u, height), thick / 2, height + 0.3, surface, 0.1)


def board(c, a, b, w, t, along, m=DECK, chamfer=0.018, dark=0.0):
    a, b, f = np.asarray(a, float), np.asarray(b, float), np.asarray(along, float)
    side = unit(b - a)
    up = unit(np.cross(side, f))
    if up[1] < 0:
        up = -up
    size = float(np.linalg.norm(b - a))
    e = chamfer
    top = [a + side * e - f * (w / 2 - e), b - side * e - f * (w / 2 - e), b - side * e + f * (w / 2 - e), a + side * e + f * (w / 2 - e)]
    mid = [a - f * w / 2 - up * e, b - f * w / 2 - up * e, b + f * w / 2 - up * e, a + f * w / 2 - up * e]
    low = [p - up * (t - e) for p in mid]
    verts = top + mid + low
    uv = c.grain(m, w)
    flat = [(e, e), (size - e, e), (size - e, w - e), (e, w - e), (0, 0), (size, 0), (size, w), (0, w), (0, -0.05), (size, -0.05), (size, w + 0.05), (0, w + 0.05)]
    faces = [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3), (8, 9, 5, 4), (9, 10, 6, 5), (10, 11, 7, 6), (11, 8, 4, 7)]
    c.emit(verts, faces, [[uv(*flat[i]) for i in face] for face in faces], m, dark)


def planking(c, road, a, z, hw, width=0.34, over=0.32, m=DECK, spare=PALE, seed=0, lift=0.012):
    r = random.Random(seed)
    s = a
    while s < z - width * 0.5:
        w = width * r.uniform(0.82, 1.18)
        mid = s + w / 2
        tx, tz = road.dir(mid)
        f = unit(road.at(min(mid + 0.6, z)) - road.at(max(mid - 0.6, a)))
        k = 0.004 * r.uniform(-1, 1)
        left = road.at(mid, -hw - over + r.uniform(-0.12, 0.12), lift + k)
        right = road.at(mid, hw + over + r.uniform(-0.12, 0.12), lift + k + r.uniform(-0.003, 0.003))
        left[1] = right[1] = road.y(mid) + lift + k
        board(c, left, right, w - 0.022, 0.1, f, spare if r.random() < 0.14 else m, dark=r.uniform(0, 0.28))
        s += w


def soffit(c, road, a, z, hw, depth=0.11, m=PALE):
    ss = road.steps(a, z, 4)
    g = [[road.at(s, -hw, -depth), road.at(s, hw, -depth)] for s in ss]
    c.sheet(g, m, uv=[[(-hw, s), (hw, s)] for s in ss], flip=True, dark=np.full((len(ss), 2), 0.5))


def wheel_guard(c, road, a, z, u, w=0.26, h=0.26, step=4.2, m=TIMBER, lift=0.1):
    ss = road.steps(a, z, step)
    for p, q in zip(ss, ss[1:]):
        c.beam(road.at(p + 0.02, u, lift + h / 2), road.at(q - 0.02, u, lift + h / 2), w, h, m, 0.04, wobble=0.03, tip=False)
    for s in road.steps(a + 0.5, z - 0.5, 3.0):
        c.block((w * 0.8, lift + 0.04, 0.34), m, 0.02, 0.0, road.at(s, u, lift / 2), road.basis(s), bottom=False)


def rail_post(c, road, s, u, h=1.35, w=0.26, style='knob', m=TIMBER, lean=0.05, tall=0.5):
    p = road.at(s, u, -tall)
    side = 1 if u > 0 else -1
    b = road.basis(s)
    up = unit(b[:, 1] + b[:, 0] * side * lean)
    x = unit(np.cross(up, b[:, 2]))
    basis = np.stack([x, up, np.cross(x, up)], 1)
    q = tall
    levels = [(0, w)] + head(w * 0.92, q + h * 0.86, style)
    carve(c, p, levels, m, 0.18, basis, caps=(False, True))
    return p + up * (q + h * 0.8), p + up * (q + h * 0.42)


def gate(c, b, road, s, reach, h=7.0, w=0.62, style='knob', snow=0.0, roof_half=1.75, seed=0, double=True, shingle=PALE, over=1.5):
    base = road.basis(s)
    o = road.at(s)
    with c.at(o, basis=base):
        for side in (-1, 1):
            x = side * reach
            foot = float(road.ground(s, x)[1] - o[1])
            foot = min(foot, 0.0)
            with c.at((x, foot, 0)):
                for i in range(2):
                    c.block((w * 2.3 - i * 0.3, 0.55, w * 2.5 - i * 0.3), MOSS if i else ROCK, 0.09, 0.04, (0, 0.1 + i * 0.5 - 0.15, 0), scale=2, bottom=False)
            y0 = foot + 0.4
            carve(c, (x, y0, 0), [(0, w * 1.05), (1.16 - y0, w), (1.26 - y0, w * 0.82), (1.36 - y0, w), (h * 0.62, w * 0.93), (h * 0.635, w * 0.76), (h * 0.65, w * 0.93), (h - y0 + 0.3, w * 0.9)], TIMBER, 0.16, caps=(False, False))
            for q in (0.75, 2.4):
                carve(c, (x, y0 + q, 0), [(0, w * 1.03), (0.09, w * 1.03)], IRON, 0.16, caps=(True, True))
            for d in (-1, 1):
                brace(c, (x, h - 2.0, d * w * 0.3), (x, h - 0.1, d * (roof_half * 0.72)), 0.2, -0.5, TIMBER, 4, 0.24, up=(0, 0.4, d))
            brace(c, (x - side * w * 0.3, h - 2.1, 0), (x - side * 1.75, h - 0.42, 0), 0.3, -0.55, TIMBER, 5, 0.3, up=(-side, 0.7, 0))
            horn(c, (x + side * (over - 0.35), h - 0.12, 0), (side, 0, 0), size=0.95, w=0.36, h=0.34)
        c.beam((-reach - over + 0.3, h - 0.12, 0), (reach + over - 0.3, h - 0.12, 0), 0.42, 0.56, TIMBER, 0.06, segments=4, wobble=0.02, bow=0.12)
        for d in (-1, 1):
            c.beam((-reach - 0.9, h + 0.32, d * roof_half * 0.7), (reach + 0.9, h + 0.32, d * roof_half * 0.7), 0.24, 0.26, TIMBER, 0.04, segments=2, wobble=0.02)
        for x in np.linspace(-reach, reach, 5):
            c.beam((x, h + 0.2, -roof_half * 0.95), (x, h + 0.2, roof_half * 0.95), 0.2, 0.2, TIMBER, 0.03)
        turn = rotation(math.pi / 2)
        roof(c, roof_half, 1.35, 2 * reach + 2.6, 4, 0.62, shingle, TIMBER, PALE, turn, (0, h + 0.3, 0), seed, 1.05, snow, 0.3)
        if double:
            c.block((reach * 1.15, 0.7, 0.9), TIMBER, 0.05, 0.0, (0, h + 1.75, 0))
            roof(c, roof_half * 0.72, 1.05, reach * 1.3 + 1.0, 3, 0.58, shingle, TIMBER, PALE, turn, (0, h + 1.95, 0), seed + 5, 0.9, snow, 0.26)
    return o


def west(b, net, c):
    road = net['west']
    a, z = road.spans[0]
    hw = road.half(a)
    edge = hw + 0.62
    head, tail = road.landfall(a, -1), road.landfall(z, 1)
    planking(c, road, head, tail, hw, seed=2)
    soffit(c, road, a - 0.6, z + 0.6, hw + 0.3)
    deck_boxes(b, road, head - 1.0, tail + 1.0, hw + 0.4)
    first = next(s for s in np.arange(a, z, 0.25) if road.ground(s)[1] < road.deck(s) - 2.6)
    last = next(s for s in np.arange(z, a, -0.25) if road.ground(s)[1] < road.deck(s) - 2.6)
    for s in (head - 0.12, tail + 0.12):
        ends = [road.at(s, u, -0.12) for u in (-hw - 0.5, hw + 0.5)]
        c.beam(ends[0], ends[1], 0.42, 0.3, TIMBER, 0.03, segments=3, wobble=0.02)
    for u in (-hw - 0.05, -hw * 0.5, 0, hw * 0.5, hw + 0.05):
        cuts = [a - 0.4, (first + last) / 2 - 3.4, (first + last) / 2 + 3.4, z + 0.4]
        for p, q in zip(cuts, cuts[1:]):
            c.log(road.at(p, u, -0.36), road.at(q, u, -0.36), 0.25, 0.23, 'log_wall', 8, 1, 0.05, lip=0)
    for s, way in ((first, 1), (last, -1)):
        abutment(c, road, s, way, hw + 0.75)
        for k in range(4):
            y = -0.78 - k * 0.44
            out = 3.3 - k * 0.85
            for u in (-hw - 0.05, -hw * 0.5, 0, hw * 0.5, hw + 0.05):
                p, q = road.at(s - way * 1.4, u, y), road.at(s + way * out, u, y)
                q[1] = p[1] = road.y(s) + y
                c.log(p, q, 0.21, 0.2, 'log_wall', 8, 1, 0.05, lip=0)
            if k < 3:
                s2 = s + way * (out - 0.55)
                c.beam(road.at(s2, -hw - 0.75, y + 0.0 - 0.22), road.at(s2, hw + 0.75, y - 0.22), 0.26, 0.24, TIMBER, 0.04)
    mid = (first + last) / 2
    for s in (mid - 4.6, mid + 4.6):
        trestle(c, road, s, hw, -0.6)
    pts = {}
    low, high = a + 1.6, z - 1.6
    for side in (-1, 1):
        u = side * edge
        n = 18
        path = []
        for i in range(n + 1):
            t = i / n
            s = lerp(low + 0.4, high - 0.4, t)
            path.append(road.at(s, u, 0.35 + 4.3 * (1 - (2 * t - 1) ** 2) ** 0.82))
        c.path_beam(path, 0.44, 0.56, TIMBER, 0.06)
        c.path_beam([p + np.array([0, 0.34, 0]) for p in path[1:-1]], 0.54, 0.1, PALE, 0.02)
        spots = np.linspace(low + 1.9, high - 1.9, 11)
        for i, s in enumerate(spots):
            t = (s - low - 0.4) / (high - low - 0.8)
            top = 0.35 + 4.3 * (1 - (2 * t - 1) ** 2) ** 0.82
            tips = rail_post(c, road, s, u, 1.25, 0.28, 'knob' if i % 2 else 'spire')
            pts.setdefault(side, []).append(tips)
            if top > 1.7:
                c.tube([road.at(s, u, 1.35), road.at(s, u, top - 0.2)], 0.045, ROPE, 5, skew=0.7)
                band(c, road.at(s, u, top), road.at(s + 1, u) - road.at(s, u), 0.46, 0.58, 0.2)
            c.beam(road.at(s, side * (hw - 0.4), -0.68), road.at(s, side * (hw + 1.15), -0.62), 0.24, 0.26, TIMBER, 0.04)
            brace(c, road.at(s, side * (hw + 1.1), -0.55), road.at(s, side * (hw + 0.72), 0.7), 0.13, 0.4, TIMBER, 3)
        for k, (w, h) in ((0, (0.17, 0.2)), (1, (0.13, 0.17))):
            line = [p[k] for p in pts[side]]
            for p, q in zip(line, line[1:]):
                d = unit(q - p) * 0.2
                c.beam(p - d, q + d, w, h, TIMBER, 0.025, wobble=0.04)
        wheel_guard(c, road, a - 0.8, z + 0.8, side * (hw + 0.14))
        rail_boxes(b, road, a + 0.6, z - 0.6, side * (edge - 0.02), 1.2, 0.5)
    for s in (a + 0.9, z - 0.9):
        gate(c, b, road, s, edge + 0.35, 6.75, seed=int(s))
        for side in (-1, 1):
            p = road.at(s, side * (edge + 0.35), 3.4)
            b.data['colliders'].append({'shape': 'box', 'at': rounded(p), 'quat': quaternion(road.basis(s)), 'half': [0.42, 3.4, 0.42], 'surface': 'wood'})
            b.hang.append(('lantern_big', road.at(s, side * 2.5, 6.42), road.yaw(s)))
            for d, face in ((-0.42, 0), (0.42, math.pi)):
                b.point('flag', road.at(s + d, side * (edge + 1.0), 6.2), road.yaw(s) + face, width=0.75, height=2.6, color='#7a1f1c', style='banner')
    b.data['clear'].append(rounded((*road.xz((a + z) / 2), 21)))
    return c


def abutment(c, road, s, way, half, m=(ROCK, MOSS), flanks=True):
    base = road.basis(s)
    o = road.at(s, 0, 0)
    deep = min(float(road.ground(s + way * d, u)[1]) for d in (0.6, 1.8) for u in (-half, 0, half)) - 0.8
    tall = o[1] - 0.95 - deep
    f = np.array([-base[0, 2], 0, -base[2, 2]]) * way
    r = np.array([base[0, 0], 0, base[2, 0]]) * -way
    face = lambda a, y, d: o + r * (a - half) * (1 + (tall - y) * 0.02) + f * (0.35 + d + (tall - y) * 0.12) + np.array([0, deep - o[1] + y, 0])
    stones(c, face, half * 2, tall, (1.15, 0.64), m, 0.1, seed=int(s * 3))
    backing(c, face, half * 2, tall)
    for side in (-1, 1) if flanks else ():
        n = r * side
        flank = lambda a, y, d, side=side, n=n: o + n * (half + d + (tall - y) * 0.1) - f * ((a - 0.35 - (tall - y) * 0.12) if side > 0 else (3.4 - a - 0.35 - (tall - y) * 0.12)) + np.array([0, deep - o[1] + y, 0])
        stones(c, flank, 3.4, tall, (1.15, 0.64), m, 0.1, seed=int(s * 5) + side)
        backing(c, flank, 3.4, tall, cols=3)
    top = [o + r * x + f * y + np.array([0, -0.95, 0]) for x, y in ((-half, 0.35), (half, 0.35), (half, -3.0), (-half, -3.0))]
    c.patch(top, MOSS)


def trestle(c, road, s, hw, top, foot='pier', legs=4, m='log_wall'):
    o = road.at(s)
    base = road.basis(s)
    ground = [float(road.ground(s, u)[1]) for u in np.linspace(-hw - 1.4, hw + 1.4, 7)]
    low = min(ground) - o[1]
    with c.at(o, basis=base):
        c.beam((-hw - 1.15, top - 0.28, 0), (hw + 1.15, top - 0.28, 0), 0.44, 0.5, TIMBER, 0.06, segments=3, wobble=0.02)
        for side in (-1, 1):
            horn(c, (side * (hw + 1.05), top - 0.3, 0), (side, 0, 0), size=0.62, w=0.3, h=0.34)
        stand = low + (1.9 if foot == 'pier' else -0.8)
        xs = np.linspace(-1, 1, legs)
        for x in xs:
            c.log((x * (hw + 0.9 + abs(x) * 0.5), stand, 0), (x * (hw - 0.15), top - 0.4, 0), 0.24, 0.2, m, 8, 1, 0.05, lip=0, caps=(False, False))
        mid = (stand + top) / 2
        c.beam((-hw - 1.3, stand + 0.7, 0.24), (hw + 1.3, stand + 0.7, 0.24), 0.18, 0.28, TIMBER, 0.03)
        for d, sg in ((0.3, 1), (-0.3, -1)):
            c.beam((-hw * sg - 0.7 * sg, stand + 0.8, d), (hw * 0.86 * sg, top - 0.7, d), 0.13, 0.24, TIMBER, 0.02)
        for x in xs:
            band(c, (x * (hw + 0.5), mid, 0), (0, 1, 0), 0.5, 0.62, 0.2)
        if foot == 'pier':
            tall = stand - low + 0.9
            pier(c, hw + 1.9, 1.15, low - 0.9, tall)


def pier(c, half, thick, low, tall):
    nose = 1.5
    plan = [(-half - nose, 0), (-half, -thick), (half, -thick), (half + nose, 0), (half, thick), (-half, thick)]
    for (x0, z0), (x1, z1) in zip(plan, plan[1:] + plan[:1]):
        size = math.hypot(x1 - x0, z1 - z0)
        tx, tz = (x1 - x0) / size, (z1 - z0) / size
        nx, nz = tz, -tx
        place = lambda a, y, d, x0=x0, z0=z0, tx=tx, tz=tz, nx=nx, nz=nz: (shift(x0, tx, a) + nx * (d + (tall - y) * 0.1), low + y, shift(z0, tz, a) + nz * (d + (tall - y) * 0.1))
        flip = lambda a, y, d, place=place, size=size: place(size - a, y, d)
        stones(c, flip, size, tall, (1.15, 0.64), (ROCK, MOSS), 0.1, seed=int(size * 10 + x0 * 3 + z0))
        backing(c, flip, size, tall, cols=3)
    c.patch([(x * 0.99, low + tall, z * 0.99) for x, z in plan], MOSS)


def shift(start, slope, a):
    return start + slope * a


def southwest(b, net, c):
    road = net['coast']
    a, z = road.spans[0]
    hw = road.half(a)
    head, tail = road.landfall(a, -1), road.landfall(z, 1)
    planking(c, road, head, tail, hw, 0.32, 0.4, seed=5)
    soffit(c, road, a - 0.6, z + 0.6, hw + 0.3)
    deck_boxes(b, road, head - 1.0, tail + 1.0, hw + 0.4)
    for s in (head - 0.12, tail + 0.12):
        c.beam(road.at(s, -hw - 0.5, -0.12), road.at(s, hw + 0.5, -0.12), 0.42, 0.3, TIMBER, 0.03, segments=3, wobble=0.02)
    marks = [a + k * (z - a) for k in (0.08, 0.18, 0.31, 0.445, 0.58, 0.706, 0.812, 0.92)]
    channel = (a + 0.2 * (z - a), a + 0.7 * (z - a))
    for u in (-hw + 0.1, -hw * 0.36, hw * 0.36, hw - 0.1):
        cuts = [a - 0.4] + marks[1::2] + [z + 0.4]
        for p, q in zip(cuts, cuts[1:]):
            c.log(road.at(p, u, -0.35), road.at(q, u, -0.35), 0.25, 0.23, 'log_wall', 8, 1, 0.05, lip=0)
    for s in marks:
        if road.ground(s)[1] < road.deck(s) - 1.7 and not channel[0] < s < channel[1]:
            trestle(c, road, s, hw, -0.58, 'log', 4)
        else:
            c.beam(road.at(s, -hw - 0.7, -0.72), road.at(s, hw + 0.7, -0.72), 0.34, 0.3, TIMBER, 0.04)
    masts = (a + 3.2, z - 3.2)
    for s in masts:
        base = road.basis(s)
        with c.at(road.at(s), basis=base):
            for side in (-1, 1):
                foot = min(0.0, float(road.ground(s, side * (hw + 1.0))[1] - road.y(s)))
                c.log((side * (hw + 1.0), foot - 0.6, side * 0.16), (-side * 1.15, 8.1, side * 0.16), 0.27, 0.17, 'log_wall', 9, 4, 0.05)
                c.log((side * (hw + 1.0), foot - 0.6, side * 0.16 + 0.5), (side * (hw + 0.95), 1.0, side * 0.16 + 0.1), 0.2, 0.16, 'log_wall', 7, 1, 0.05)
                band(c, (side * (hw + 0.62), 0.75, side * 0.16 + 0.1), (0, 1, 0), 0.62, 0.8, 0.36, ridges=4)
            cross = 8.1 - 1.15 / (hw + 2.15) * 8.1
            band(c, (0, cross + 0.1, 0), (0, 1, 0), 0.6, 0.76, 0.62, ridges=6)
            c.log((-hw * 0.62, 5.62, 0), (hw * 0.62, 5.62, 0), 0.15, 0.13, 'log_wall', 8, 2, 0.05)
            for side in (-1, 1):
                band(c, (side * hw * 0.42, 5.62, 0), (1, 0, 0), 0.42, 0.42, 0.3, ridges=3)
        b.hang.append(('lantern_big', road.at(s, 0, 5.46), road.yaw(s)))
        way = 1 if s < (a + z) / 2 else -1
        crown = road.at(s, 0, cross + 0.1)
        for side in (-1, 1):
            for k, reach in enumerate((6.5, 11.0)):
                end = road.at(s + way * reach, side * (hw + 0.5), 1.25)
                c.tube(sag(crown + np.array([0, 0.12 * k, 0]), end, 0.35, 8), 0.055, ROPE, 5, skew=0.7)
            end = road.at(s - way * 4.6, side * (hw + 1.6), 0)
            end[1] = float(road.ground(s - way * 4.6, side * (hw + 1.6))[1]) + 0.3
            c.tube(sag(crown, end, 0.3, 7), 0.055, ROPE, 5, skew=0.7)
            c.log(end - np.array([0, 1.0, 0]), end + np.array([0, 0.5, 0]), 0.15, 0.12, 'log_wall', 7, 1, 0.05)
    for side in (-1, 1):
        spots = road.steps(a + 0.2, z - 0.2, 3.3)
        tips = [rail_post(c, road, s, side * (hw + 0.45), 1.3, 0.32, 'knob', PALE, 0.1) for s in spots]
        for (p0, p1), (q0, q1) in zip(tips, tips[1:]):
            c.tube(sag(p0, q0, 0.2, 6), 0.1, ROPE, 6, skew=0.7)
            c.tube(sag(p1, q1, 0.14, 4), 0.06, ROPE, 5, skew=0.7)
        for p0, p1 in tips:
            band(c, p0, (0, 1, 0), 0.33, 0.33, 0.24)
        wheel_guard(c, road, a - 0.8, z + 0.8, side * (hw + 0.1), m=PALE)
        rail_boxes(b, road, a + 0.2, z - 0.2, side * (hw + 0.42), 1.2, 0.4)
    b.data['clear'].append(rounded((*road.xz((a + z) / 2), 18)))


def parapet(c, b, road, a, z, side, hw, face):
    inner, outer, h = hw + 0.12, face, 0.86
    size = z - a

    def inside(k, y, d, side=side):
        s = z - k if side > 0 else a + k
        p = road.flat(s, side * (inner - d))
        return np.array([p[0], road.deck(s) + y - 0.06, p[1]])

    def outside(k, y, d, side=side):
        s = a + k if side > 0 else z - k
        p = road.flat(s, side * (outer + d))
        return np.array([p[0], road.deck(s) + y - 0.08, p[1]])
    for place, seed in ((inside, 41), (outside, 42)):
        stones(c, place, size, h, (0.95, 0.46), (ROCK, MOSS), 0.06, seed=seed + side)
        backing(c, place, size, h, cols=int(size / 3.5), rows=1)
    r = random.Random(50 + side)
    s = a
    top = []
    while s < z - 0.3:
        w = min(z - s, r.uniform(0.8, 1.35))
        m = s + w / 2
        p = road.flat(m, side * (inner + outer) / 2)
        y = road.deck(m) + h - 0.02
        c.block((outer - inner + 0.34, 0.24, w - 0.03), ROCK if r.random() < 0.6 else MOSS, 0.06, 0.025, (p[0], y + 0.1, p[1]), road.basis(m), scale=2, bottom=False)
        top.append((m, y + 0.2))
        s += w
    rows = []
    for i, s in enumerate(road.steps(a, z, 0.62)):
        x, q = road.flat(s, side * (inner + outer) / 2)
        n1, n2 = fractal(x, q, 1.1, 61, 3), fractal(x, q, 3.3, 62, 2)
        tall = max(0.0, 0.17 + n2 * 0.16 + n1 * 0.07)
        y = road.deck(s) + h + 0.2
        row = []
        for u, l in ((inner - 0.17, -0.12), (inner - 0.13 - n1 * 0.06, tall * 0.62), ((inner + outer) / 2, tall + 0.03), (outer + 0.13 + n2 * 0.06, tall * 0.6), (outer + 0.17, -0.12)):
            p = road.flat(s, side * u)
            row.append((p[0], y + l, p[1]))
        rows.append(row)
    c.sheet(rows, SNOW, flip=side < 0)
    rail_boxes(b, road, a, z, side * (inner + outer) / 2, 1.1, outer - inner + 0.1, 'stone', 7)


def pillar(c, b, road, s, u, h=1.75, w=0.92):
    base = road.basis(s)
    o = road.at(s, u, 0)
    with c.at(o, basis=base):
        y = -0.3
        for i in range(5):
            t = (h + 0.3) / 5
            k = w * (1.06 - 0.03 * i)
            c.block((k, t - 0.02, k), ROCK if i % 2 else MOSS, 0.08, 0.03, (0, y + t / 2, 0), rotation(c.rng.uniform(-0.05, 0.05)), scale=2)
            y += t
        c.block((w * 1.3, 0.2, w * 1.3), ROCK, 0.07, 0.02, (0, h + 0.1, 0), scale=2)
        for x in (-1, 1):
            for q in (-1, 1):
                c.beam((x * 0.3, h + 0.15, q * 0.3), (x * 0.25, h + 1.05, q * 0.25), 0.11, 0.11, TIMBER, 0.02)
        lantern(c, (0, h + 1.12, 0), 1.35, cage=False)
        tier(c, 0.72, 0.62, h + 1.0, 0.13)
    b.data['colliders'].append({'shape': 'box', 'at': rounded(o + np.array([0, 1.2, 0])), 'quat': quaternion(base), 'half': [w / 2 + 0.03, 1.5, w / 2 + 0.03], 'surface': 'stone'})


def tier(c, half, rise, y, snow=0.0, m=TIMBER, sides=4, n=4, tip=0.16):
    rings = []
    for i in range(n + 1):
        t = i / n
        r = half * (1 - t) ** 1.25 + 0.05
        q = y + rise * t ** 0.9 - 0.05 * (1 - t) ** 3
        rings.append((r, q))
    turn = math.pi / 4

    def ring(r, q, d=0.0):
        pts = []
        for k in range(sides):
            a = -TAU * k / sides + turn
            b = -TAU * (k + 1) / sides + turn
            p0 = np.array([math.cos(a), math.sin(a)]) * r * math.sqrt(2)
            p1 = np.array([math.cos(b), math.sin(b)]) * r * math.sqrt(2)
            pts.append((p0[0], q + d + 0.05 * (r / half) ** 2, p0[1]))
            pts.append(((p0[0] + p1[0]) / 2, q + d, (p0[1] + p1[1]) / 2))
        return pts
    c.rings([ring(half * 0.94, y - 0.1), ring(half + 0.05, y - 0.08), ring(half + 0.05, y)] + [ring(r, q) for r, q in rings[1:]], m, caps=(True, True), faces_per_side=[[2 * k, 2 * k + 1] for k in range(sides)])
    c.lathe([(0.05, y + rise - 0.02), (0.09, y + rise + 0.05), (0.05, y + rise + 0.11), (0.0, y + rise + 0.11 + tip)], m, 6)
    if snow:
        c.rings([ring(rings[0][0] * 0.99, rings[0][1], 0.0)] + [ring(r * 0.98 + 0.02, q, snow * (0.8 if i == 0 else 1.0)) for i, (r, q) in enumerate(rings[:-1])] + [ring(0.1, y + rise * 0.98, snow * 0.7)], SNOW, caps=(False, True), faces_per_side=[list(range(sides * 2))])


def build(b, net):
    out = []
    for name, f in (('west', west), ('southwest', southwest)):
        c = Clay(f'ponte_{name}', len(name))
        f(b, net, c)
        log(f'ponte {name}: {c.triangles()} triangulos')
        out.append(c)
    return out
