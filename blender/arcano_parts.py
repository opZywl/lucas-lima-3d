from arcano_clay import *

COVERS = ('cloth_red', 'cloth_blue', 'paint_yellow', 'cloth_green', 'planks_brown', 'paint_red')


def yaw_of(dx, dz):
    return math.atan2(-dx, -dz)


def way_of(yaw):
    return np.array((-math.sin(yaw), 0.0, -math.cos(yaw)))


def stand(yaw, pitch=0.0, roll=0.0):
    out = way_of(yaw)
    side = np.cross(UP, out)
    up = UP
    if pitch:
        out, up = out * math.cos(pitch) + up * math.sin(pitch), up * math.cos(pitch) - out * math.sin(pitch)
    if roll:
        side, up = side * math.cos(roll) + up * math.sin(roll), up * math.cos(roll) - side * math.sin(roll)
    return np.stack([side, up, out], 1)


def arch(w, h, n=6, base=0.0):
    r = w / 2
    a = np.linspace(0, math.pi, n + 1)
    return [(-r, base), (r, base)] + [(r * math.cos(q), h - r + r * math.sin(q)) for q in a]


def circle(r, n=14, squash=1.0):
    a = np.linspace(0, TAU, n, endpoint=False)
    return [(r * math.cos(q), r * squash * math.sin(q)) for q in a]


def heart(r, n=13):
    t = np.linspace(0, TAU, n, endpoint=False)
    return [(r * 1.05 * math.sin(q) ** 3, r * (0.82 * math.cos(q) - 0.33 * math.cos(2 * q) - 0.13 * math.cos(3 * q) - 0.05 * math.cos(4 * q))) for q in t][::-1]


def moon(r, n=7):
    a = np.linspace(-2.1, 2.1, n)
    outer = [(r * math.cos(q), r * math.sin(q)) for q in a]
    b = np.linspace(1.25, -1.25, n - 2)
    inner = [(r * (-0.55 + 0.72 * math.cos(q) * 0.82), r * 0.9 * math.sin(q)) for q in b]
    return outer + inner


def star(r, points=5, inner=0.46, turn=math.pi / 2):
    return [((r if k % 2 == 0 else r * inner) * math.cos(turn + math.pi * k / points), (r if k % 2 == 0 else r * inner) * math.sin(turn + math.pi * k / points)) for k in range(points * 2)]


def lifted(p, frame, flat, z=0.0):
    return [np.asarray(p) + frame[:, 0] * x + frame[:, 1] * y + frame[:, 2] * z for x, y in flat]


def pane(clay, p, frame, flat, m, z=0.15):
    x, y = np.array(flat).T
    whole = lifted(p, frame, flat if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() > 0 else flat[::-1], z)
    clay.raw(whole, [tuple(range(len(whole)))], m)


def window(clay, spot, w=1.2, h=2.0, light_m='window_warm', frame_m='planks_dark', sill='stone_wall', kind='arch', bars=True, thick=0.2, deep=0.4, n=5):
    p, frame = spot
    if kind == 'arch':
        flat = [(x, y - h / 2) for x, y in arch(w, h, n)]
        run = flat[1:] + flat[:1]
    else:
        flat = {'round': circle, 'heart': heart, 'moon': moon}[kind](w / 2)
        run = flat + flat[:1]
    pane(clay, p, frame, flat, light_m)
    size = np.array(flat)
    grown = [(x * (1 + thick / w), y * (1 + thick / h)) for x, y in run]
    clay.path_beam(lifted(p, frame, grown, 0.12), thick, deep, frame_m, 0.05 if thick > 0.2 else 0, up=frame[:, 2], closed_ends=kind == 'arch')
    if kind == 'arch':
        clay.block((w + thick * 2.6, 0.26, deep + 0.34), sill, 0, 0.0, np.asarray(p) + frame[:, 1] * (-h / 2 - 0.12) + frame[:, 2] * 0.2, frame)
    if bars:
        clay.block((0.1, float(np.ptp(size[:, 1])), 0.1), frame_m, 0, 0.0, np.asarray(p) + frame[:, 2] * 0.18, frame)
        clay.block((float(np.ptp(size[:, 0])), 0.1, 0.1), frame_m, 0, 0.0, np.asarray(p) + frame[:, 2] * 0.18 + frame[:, 1] * (h * 0.06 if kind == 'arch' else 0), frame)


def door(clay, spot, w=1.7, h=2.9, m='planks_brown', frame_m='stone_wall', iron='metal_gold', peep='window_warm', thick=0.42):
    p, frame = spot
    p = np.asarray(p)
    clay.slab(arch(w, h, 7), 0.22, m, 0.03, frame, p + frame[:, 2] * 0.06, grain='y', back=False)
    flat = arch(w + thick * 0.8, h + thick * 0.4, 7, -0.05)
    clay.path_beam(lifted(p, frame, flat[1:] + flat[:1], 0.1), thick, 0.62, frame_m, 0.09, up=frame[:, 2])
    for y in (h * 0.2, h * 0.58):
        clay.block((w * 0.62, 0.17, 0.08), iron, 0.03, 0.0, p + frame @ (-w * 0.16, y, 0.2), frame)
    clay.block((0.2, 0.2, 0.26), iron, 0.07, 0.0, p + frame @ (w * 0.33, h * 0.4, 0.26), frame)
    if peep:
        clay.slab([(x, y + h * 0.72) for x, y in circle(w * 0.19, 10)], 0.12, peep, 0.02, frame, p + frame[:, 2] * 0.16, back=False)
        ring = circle(w * 0.23, 10)
        clay.path_beam(lifted(p, frame, [(x, y + h * 0.72) for x, y in ring + ring[:1]], 0.2), 0.12, 0.14, iron, 0.02, up=frame[:, 2], closed_ends=False)


def board(clay, at, frame, w, h, m='planks_brown', trim='planks_dark', thick=0.16, seed=0, nails='metal_gold'):
    dice = random.Random(seed)
    rows = max(1, round(h / 0.62))
    for k in range(rows):
        y = -h / 2 + h * (k + 0.5) / rows
        a, b = dice.uniform(-0.16, 0.16), dice.uniform(-0.16, 0.16)
        clay.block((w + a + b, h / rows - 0.03, thick), m, 0.03, 0.012, np.asarray(at) + frame @ ((b - a) / 2, y, -thick / 2), frame)
    for x in (-w * 0.38, w * 0.38):
        clay.block((0.2, h * 1.08, 0.12), trim, 0.03, 0.0, np.asarray(at) + frame @ (x, 0, -thick - 0.05), frame)
        for y in (-h * 0.3, h * 0.3):
            clay.block((0.1, 0.1, 0.06), nails, 0, 0.0, np.asarray(at) + frame @ (x, y, 0.02), frame)


def letters(b, body, at, yaw, size, m, depth=0.16, tilt=0.0, wave=0.0, font='Bold'):
    frame = stand(yaw, 0, tilt)
    o = text(body, size, depth, (0, 0, 0), m, 0.0, font, 0.0, res=2)
    me = o.data
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    x, y, z = co[:, 0], co[:, 2] - size * 0.35, -co[:, 1]
    y = y + wave * np.sin(x * 1.1)
    p = np.asarray(at) + np.stack([x, y, z], 1) @ frame.T
    me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f4').ravel())
    me.update()
    b.count['letras'] = b.count.get('letras', 0) + triangles([o])
    b.add(o, slice=0, shadow=False)
    return o


def spire(clay, at, r, h, m, sides=7, lean=(0, 0), curve=0.0, rows=5):
    at = np.asarray(at, float)
    path = [at + np.array((lean[0] * t * h + curve * math.sin(t * 3) * h * 0.1, h * t, lean[1] * t * h)) for t in np.linspace(0, 1, rows)]
    clay.tube(path, lambda t: max(0.015, r * (1 - t) ** 0.85), m, sides)


def lantern(b, name='lampiao', pane='window_warm', iron='metal_black', cap='metal_gold', scale=1.0):
    c = Clay(name, 3)
    c.tube([(0, 0, 0), (0, -0.36, 0)], 0.035, iron, 5)
    c.lathe([(0.02, -0.3), (0.13, -0.36), (0.34, -0.55), (0.37, -0.6), (0.3, -0.62)][::-1], cap, 8)
    c.lathe([(0.19, -1.14), (0.27, -1.04), (0.29, -0.82), (0.23, -0.6)], pane, 8)
    c.lathe([(0.03, -1.3), (0.1, -1.26), (0.27, -1.17), (0.27, -1.1)], cap, 8)
    for k in range(4):
        a = TAU * k / 4 + 0.4
        x, z = math.cos(a), math.sin(a)
        c.beam((x * 0.25, -1.14, z * 0.25), (x * 0.27, -0.58, z * 0.27), 0.055, 0.055, iron, 0, up=(x, 0, z))
    return b.model(name, c, reach=130, shadow=False)


def books(b):
    names = []
    for kind, (count, seed) in enumerate(((3, 4), (5, 9), (2, 21))):
        c = Clay(f'livros_{kind}', seed)
        dice, y = random.Random(seed), 0.0
        for k in range(count):
            w, d, h = dice.uniform(0.78, 1.05), dice.uniform(0.56, 0.72), dice.uniform(0.17, 0.27)
            cover = COVERS[(k * 2 + kind) % len(COVERS)]
            with c.at((dice.uniform(-0.09, 0.09), y, dice.uniform(-0.07, 0.07)), dice.uniform(-0.5, 0.5)):
                c.block((w, 0.045, d), cover, 0, 0, (0, 0.022, 0))
                c.block((w, 0.045, d), cover, 0, 0, (0, h - 0.022, 0))
                c.block((0.06, h - 0.02, d), cover, 0, 0, (-w / 2 + 0.03, h / 2, 0))
                c.block((w - 0.12, h - 0.08, d - 0.09), 'cloth_white', 0, 0, (0.02, h / 2, 0))
            y += h
        b.model(f'livros_{kind}', c, reach=75, shadow=False)
        names.append((f'livros_{kind}', y))
    return names


def mushrooms(b):
    for tone, glow, skirt in (('menta', 'glow_mint', 'cloth_green'), ('rosa', 'glow_pink', 'paint_red')):
        c = Clay(f'cogu_{tone}', 5)
        c.lathe([(0.17, -0.12), (0.13, 0.12), (0.1, 0.42), (0.13, 0.62)], 'cloth_white', 7)
        c.lathe([(0.1, 0.6), (0.34, 0.585), (0.56, 0.55)], skirt, 11)
        c.lathe([(0.56, 0.55), (0.58, 0.61), (0.5, 0.79), (0.33, 0.95), (0.12, 1.03), (0.0, 1.04)], glow, 11)
        dice = random.Random(8)
        for k in range(5):
            a, t = TAU * k / 5 + dice.uniform(-0.3, 0.3), dice.uniform(0.35, 0.75)
            r, y = 0.56 * math.sin(t * 1.5), 0.6 + 0.44 * math.cos(t * 1.5)
            out = unit((math.cos(a) * r * 1.3, y - 0.45, math.sin(a) * r * 1.3))
            side = unit(np.cross(UP, out))
            frame = np.stack([side, np.cross(out, side), out], 1)
            c.slab(circle(0.075, 6), 0.035, 'cloth_white', 0.01, frame, (math.cos(a) * r, y + 0.015, math.sin(a) * r), back=False)
        b.model(f'cogu_{tone}', c, reach=170, shadow=False)


def rope_bridge(clay, a, b, sag=1.2, wide=1.5, plank='planks_deck', rope='rope', post='planks_dark', posts=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    way = unit((b - a) * (1, 0, 1))
    side = np.cross(way, UP)
    long = np.linalg.norm(b - a)
    spot = lambda t: a + (b - a) * t - UP * (sag * 4 * t * (1 - t))
    count = int(long / 0.62)
    for k in range(count):
        t = (k + 0.5) / count
        p = spot(t)
        f = unit(spot(min(1, t + 0.02)) - spot(max(0, t - 0.02)))
        up = np.cross(side, f)
        jig = clay.rng.uniform(-0.05, 0.05)
        clay.block((wide + clay.rng.uniform(-0.1, 0.12), 0.11, 0.46), plank, 0, 0.0, p + UP * jig * 0.5, np.stack([side, up, -f], 1))
    ts = np.linspace(0, 1, 11)
    for s in (-1, 1):
        clay.tube([spot(t) + side * s * wide * 0.46 - UP * 0.07 for t in ts], 0.05, rope, 5)
        clay.tube([spot(t) + side * s * wide * 0.52 + UP * (0.95 - 0.12 * math.sin(math.pi * t)) for t in ts], 0.05, rope, 5)
        for t in np.linspace(0.1, 0.9, 7):
            p = spot(t)
            clay.tube([p + side * s * wide * 0.46, p + side * s * wide * 0.52 + UP * 0.86], 0.03, rope, 4)
        if posts:
            for p in (a, b):
                clay.log(p + side * s * wide * 0.52 - UP * 0.3, p + side * s * wide * 0.55 + UP * 1.2, 0.11, 0.09, post, 7)


def steps(clay, path, wide, rise, m='stone_wall', deep=0.62, base=None, turn=None):
    path = np.asarray(path, float)
    for k, p in enumerate(path):
        way = unit((path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]) * (1, 0, 1)) if turn is None else turn(k)
        frame = np.stack([np.cross(way, UP), UP, -way], 1)
        low = p[1] - rise * 1.5 if base is None else base(p)
        tall = p[1] - low
        clay.block((wide * clay.rng.uniform(0.94, 1.06), tall, deep), m, 0.09, 0.02, (p[0], p[1] - tall / 2, p[2]), frame)


def podium(b, clay, trunk, face, floor, wide=1.75, away=0.85, m='stone_wall', top='concrete_floor'):
    low = trunk.centre(1.0) * (1, 0, 1)
    wall = trunk.reach(3.0, face - trunk.spin(3.0))
    spot = low + np.array((math.cos(face), 0, math.sin(face))) * (wall + away)
    base = float(b.ground(spot[0], spot[2]))
    clay.lathe([(wide + 0.45, base - 0.5), (wide + 0.4, base + 0.3), (wide + 0.05, base + 0.55), (wide - 0.05, floor - 0.5), (wide + 0.22, floor - 0.34), (wide + 0.24, floor - 0.06), (wide + 0.12, floor)], m, 16, spot)
    clay.lathe([(wide - 0.02, floor), (wide - 0.12, floor + 0.05), (0.02, floor + 0.05)], top, 16, spot)
    b.collider('cylinder', (spot[0], (base + floor) / 2, spot[2]), radius=round(wide + 0.1, 2), height=round(floor - base, 2))
    return np.array((spot[0], floor + 0.05, spot[2]))


def stair(clay, centre, radius, a0, a1, y0, y1, count, wide=1.55, m='stone_wall', base=None):
    for k in range(count):
        q = a0 + (a1 - a0) * k / max(1, count - 1)
        top = y0 + (y1 - y0) * (k + 1) / count
        p = np.array((centre[0] + math.cos(q) * radius, top, centre[2] + math.sin(q) * radius))
        out = np.array((math.cos(q), 0, math.sin(q)))
        frame = np.stack([out, UP, np.cross(out, UP)], 1)
        tall = (top - y0 + 0.7) if base is None else base
        deep = abs(a1 - a0) * radius / max(1, count - 1) * 1.22
        clay.block((wide, tall, deep), m, 0.1, 0.03, p - UP * tall / 2, frame)
