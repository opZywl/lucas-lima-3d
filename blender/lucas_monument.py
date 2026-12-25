from lucas_floor import *

BASIN = 10.9
TALL = 14.0
INNER = 2.55
GLYPHS = {
    'L': [((-0.36, 0.5), (0.2, 0.5)), ((0.1, 0.1), (0.36, 0.1))],
    'U': [((-0.38, 0.55), (0.15, 0.45)), ((0.38, 0.55), (0.15, 0.45)), ((0.0, 0.1), (0.42, 0.1))],
    'C': [((-0.36, 0.5), (0.16, 0.4)), ((0.06, 0.9), (0.38, 0.1)), ((0.06, 0.1), (0.38, 0.1))],
    'A': [((-0.3, 0.3), (0.17, 0.3)), ((0.3, 0.3), (0.17, 0.3)), ((0.0, 0.76), (0.24, 0.24)), ((0.0, 0.28), (0.3, 0.09))],
    'S': [((0.0, 0.9), (0.42, 0.1)), ((0.0, 0.5), (0.36, 0.12)), ((0.0, 0.1), (0.42, 0.1)), ((-0.32, 0.72), (0.15, 0.14)), ((0.32, 0.28), (0.15, 0.14))],
    'I': [((0.0, 0.5), (0.5, 0.5))],
    'M': [((-0.38, 0.5), (0.12, 0.5)), ((0.38, 0.5), (0.12, 0.5)), ((-0.14, 0.68), (0.14, 0.24)), ((0.14, 0.68), (0.14, 0.24))]
}


def brace_side(side, n=46):
    p = brace_path(TALL, 6)
    step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.linspace(0, step[-1], n)
    x, y = np.interp(s, step, p[:, 0]), np.interp(s, step, p[:, 1])
    return np.stack([side * (INNER + x), y + TALL / 2, np.zeros(n)], 1), step[-1]


def braces(hub, c, y0):
    wide, deep = 1.78, 1.6
    for side in (-1, 1):
        path, length = brace_side(side)
        path = path + (0, y0, 0)
        t = unit(np.gradient(path, axis=0))
        inward = np.stack([-t[:, 1], t[:, 0], np.zeros(len(t))], 1)
        if (inward[len(t) // 2 + 2] @ (-side, 0, 0)) < 0:
            inward = -inward
        count = 15
        cuts = np.linspace(0, len(path) - 1, count + 1)
        rows = np.arange(len(path))
        slim = lambda q: np.interp(q, [0, 1.2, count - 1.2, count], [0.72, 1, 1, 0.72])
        along = lambda at: np.stack([np.interp(at, rows, path[:, k]) for k in range(3)], 1)
        for q in range(count):
            k = c.rng.uniform(0.95, 1.05)
            grow = slim(np.linspace(q, q + 1, 4))
            c.rail(along(np.linspace(cuts[q] + 0.07, cuts[q + 1] - 0.07, 4)), wide * k * grow, deep * c.rng.uniform(0.95, 1.04) * grow, BLACK, (0, 0, 1), 0.22, bevel=True, caps=(q == 0, q == count - 1))
        c.rail(path[2:-2:2], wide * 0.8, deep * 0.8, IRON, (0, 0, 1), 0.1)
        for q in range(1, count, 2):
            grow = float(slim(q))
            pts = along(np.array([cuts[q] - 0.6, cuts[q] + 0.6]))
            c.rail(pts, wide * grow + 0.16, deep * grow + 0.16, IRON, (0, 0, 1), 0.2)
            k = int(round(cuts[q]))
            for z in (-1, 1):
                for w in (-0.5, 0, 0.5):
                    c.stud(pts.mean(0) + inward[k] * w * wide * 0.72 + (0, 0, z * (deep * grow / 2 + 0.08)), 0.11, IRON, (0, 0, z))
        for z in (-1, 1):
            grow = slim(np.linspace(0, count, len(path)))[:, None]
            edge = path + inward * (wide / 2 - 0.02) * grow + np.array((0, 0, z)) * (deep / 2 - 0.02) * grow
            out = unit(inward + np.array((0, 0, z)))
            led(c, edge[1:-1], 0.1, 0.2, out[1:-1])
            across = unit(np.cross(t, out))
            for shift in (-0.13, 0.13):
                trim(c, (edge + across * shift + out * 0.03)[1:-1], 0.11, 0.22, IRON, out[1:-1])
        hub.glow((path + inward * (wide / 2 + 0.25))[1:-1:3], 4.0, 0.2, 0.25)
        foot = path[0] if path[0][1] < path[-1][1] else path[-1]
        c.box((3.1, 1.05, 2.8), (foot[0] + side * 0.1, FLOOR - 0.05, 0), BLACK, c=0.24)
        c.box((2.5, 0.5, 2.3), (foot[0] + side * 0.1, FLOOR + 0.96, 0), IRON, c=0.14)
        for x in (-0.95, 0.95):
            for z in (-0.85, 0.85):
                c.stud((foot[0] + side * 0.1 + x, FLOOR + 1.46, z), 0.14, IRON, (0, 1, 0))


def basin(hub, c):
    a = np.linspace(0, TAU, 49)
    ring = lambda r, y: np.stack([np.cos(a) * r, np.full(49, y), np.sin(a) * r], 1)
    w = Clay(1)
    w.sheet(np.stack([ring(r, FLOOR + 0.27) for r in (0.0, 5.4, BASIN + 0.1)]), 'glass_dark', (0, 1, 0))
    hub.add(w.build('agua'), shadow=False, floor=True)
    c.sheet(np.stack([ring(r, FLOOR + 0.02) for r in (0.0, BASIN + 0.3)]), 'matte_black', (0, 1, 0))
    n = 26
    for q in range(n):
        t = np.linspace(q, q + 1, 3) * TAU / n + np.array([0.0022, 0, -0.0022])
        out = (math.cos(t[1]), 0, math.sin(t[1]))
        path = lambda r, y: np.stack([np.cos(t) * r, np.full(3, y), np.sin(t) * r], 1)
        lift = c.rng.uniform(-0.012, 0.012)
        c.rail(path(12.15, FLOOR + 0.43 + lift), 0.2, 2.1, BLACK, out, 0.06, bevel=True, caps=(False, False))
        c.rail(path(12.0, FLOOR + 0.17), 0.36, 1.62, ROUGH, out, 0.05, caps=(False, False), skip=(4, 5, 6, 7))
        c.rail(path(11.05, FLOOR + 0.38 + lift), 0.4, 0.36, BLACK, out, 0.06, caps=(False, False), skip=(0, 1, 7))
    b = np.linspace(0, TAU, 73)
    lip = np.stack([np.cos(b) * 13.12, np.full(73, FLOOR + 0.27), np.sin(b) * 13.12], 1)
    led(c, lip, 0.05, 0.06, unit(lip * (1, 0, 1)))
    hub.glow(np.stack([np.cos(b[:-1]) * 13.18, np.full(72, FLOOR + 0.2), np.sin(b[:-1]) * 13.18], 1), 9.0, 0.06, 0.08, closed=True)
    hub.collider('cylinder', (0, FLOOR + 0.25, 0), radius=13.15, height=0.5)
    for sx in (-1, 1):
        hub.collider('box', (sx * 5.9, FLOOR + 7, 0), half=(1.1, 7, 0.95))


def monument(hub):
    c = Clay(21)
    basin(hub, c)
    braces(hub, c, FLOOR + 0.9)
    hub.clay(c, 'monumento')
    dot = Clay(3)
    t = np.linspace(0, math.pi, 11)
    dot.lathe(np.stack([np.sin(t) * 1.3 + 1e-4, -np.cos(t) * 1.3], 1), SPARK, 20)
    hub.proto('ponto', dot, shadow=False)
    hub.mover('ponto', ['ponto'], 'bob', at=[0, FLOOR + 7.55, 0], lift=0.45, roll=0.0, period=6.5)
    hub.lamp((0, FLOOR + 7.55, 0), WHITE, 9000, 1.3)
    for sx in (-1, 1):
        for sz in (-1, 1):
            hub.lamp((sx * 9.2, FLOOR + 0.5, sz * 4.6), WHITE, 5200, 0.2, angle=70, aim=(sx * 6.0, FLOOR + 8, 0))


def glyph(char, size):
    cu = bpy.data.curves.new('letra', 'FONT')
    cu.body = char
    cu.font = bpy.data.fonts.load(os.path.join(FONTS, 'SpaceGrotesk-Bold.ttf'), check_existing=True)
    cu.size = size
    cu.align_x = 'CENTER'
    o = bpy.data.objects.new('letra', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    curve = o.to_curve(bpy.context.evaluated_depsgraph_get())
    loops = []
    for sp in curve.splines:
        pts = [np.array(p.co[:2]) for p in sp.bezier_points] if sp.type == 'BEZIER' else [np.array(p.co[:2]) for p in sp.points]
        if sp.type == 'BEZIER':
            ring = []
            m = len(sp.bezier_points)
            for q in range(m):
                a, b = sp.bezier_points[q], sp.bezier_points[(q + 1) % m]
                straight = a.handle_right_type == 'VECTOR' and b.handle_left_type == 'VECTOR' or (Vector(a.handle_right) - a.co).cross(b.co - a.co).length < 1e-5 and (Vector(b.handle_left) - b.co).cross(b.co - a.co).length < 1e-5
                seg = bezier(a.co[:2], a.handle_right[:2], b.handle_left[:2], b.co[:2], 2 if straight else 6)
                ring += list(seg[:-1])
            pts = ring
        loops.append(np.array(pts))
    o.to_curve_clear()
    bpy.data.objects.remove(o)
    return loops


def inset(loop, d):
    p = loop[np.linalg.norm(loop - np.roll(loop, 1, 0), axis=1) > 1e-4]
    e = unit(np.roll(p, -1, 0) - p)
    n = np.stack([e[:, 1], -e[:, 0]], 1)
    m = n + np.roll(n, 1, 0)
    k = np.clip((m * m).sum(1), 0.7, 4)
    return p + 2 * m * (d / k)[:, None]


def ribbon(c, loop, d0, d1, z, m, shift, low):
    a, b = inset(loop, d0), inset(loop, d1)
    grid = np.stack([np.c_[p[:, 0] + shift, p[:, 1] - low, np.full(len(p), z)] for p in (np.vstack([a, a[:1]]), np.vstack([b, b[:1]]))])
    c.sheet(grid, m, (0, 0, 1 if z > 0 else -1))


def letter_proto(hub, name, char, tall, deep):
    size = tall / 0.7
    o = text(char, size, deep, m='matte_white', bevel=0.05, res=5, name='letra')
    low = np.array([v[:] for v in o.bound_box]).min(0)
    high = np.array([v[:] for v in o.bound_box]).max(0)
    shift = -(low[0] + high[0]) / 2
    o.data.transform(Matrix.Translation((shift, 0, -low[2])))
    o.data.materials.append(mat('metal_black'))
    side = len(o.data.materials) - 1
    for p in o.data.polygons:
        if abs(p.normal.y) < 0.2:
            p.material_index = side
    c = Clay(2)
    for loop in glyph(char, size):
        for z in (1, -1):
            ribbon(c, loop, 0.075, 0.165, z * (deep / 2 + 0.008), 'matte_black', shift, low[2])
            ribbon(c, loop, 0.1, 0.14, z * (deep / 2 + 0.018), LINE, shift, low[2])
    hub.proto(name, [o, c.build('linha')])
    return float(high[0] - low[0]), float(high[2] - low[2])


def letters(hub, tall=3.2, deep=0.9, z=22.5, bow=70.0, gap=0.5):
    sizes = {}
    for char in 'LUCASIM':
        name = f'letra_{char.lower()}'
        w, h = letter_proto(hub, name, char, tall, deep)
        sizes[char] = w
        parts = [{'shape': 'box', 'at': rounded((x * w if char != 'I' else 0, y * h, 0)), 'half': rounded((min(hx, 0.5) * w, hy * h, deep / 2))} for (x, y), (hx, hy) in GLYPHS[char]]
        hub.body(name, 260, 'stone', parts, friction=0.6)
    word = 'LUCAS LIMA'
    total = sum(sizes.get(ch, 1.7) for ch in word) + gap * (len(word) - 1)
    x = -total / 2
    for ch in word:
        w = sizes.get(ch, 1.7)
        if ch != ' ':
            a = (x + w / 2) / bow
            px, pz = math.sin(a) * bow, z + bow - math.cos(a) * bow
            hub.loose(f'letra_{ch.lower()}', (px, FLOOR, pz), -a, group='nome')
            hub.lamp((px, FLOOR + 0.12, pz + 2.5), WHITE, 240, 0.15, angle=80, aim=(px, FLOOR + 2.2, pz))
            hub.wash((px, FLOOR + 4.4, pz + 0.4), (px, FLOOR, pz + 0.3), 90, (w, 1.2), WHITE, 120)
        x += w + gap
    spots(hub, total, z, bow)
    return total


def spots(hub, total, z, bow):
    c = Clay(6)
    c.box((0.5, 0.05, 0.42), (0, 0, 0), IRON, c=0.02)
    with c.at(0, 0.2, 0.02, pitch=0.75):
        c.tube([(0, 0, 0.18), (0, 0, -0.16)], [0.17, 0.2], IRON, 10)
        c.disc(0.16, (0, 0, -0.17), LINE, 10, (0, 0, -1))
    for sx in (-0.21, 0.21):
        c.box((0.04, 0.26, 0.1), (sx, 0.03, 0.02), IRON, c=0.01)
    hub.proto('holofote', c, reach=90)
    for x in np.linspace(-total / 2 + 1, total / 2 - 1, 9):
        a = x / bow
        hub.place('holofote', (math.sin(a) * bow, FLOOR, z + bow - math.cos(a) * bow + 2.7), -a)
