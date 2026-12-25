import re

from lucas_site import *

ICONS = os.path.join(ROOT, 'public', 'assets', 'icons')


def arc_points(p, rx, ry, turn_, large, sweep, q, n=10):
    phi = math.radians(turn_)
    dx, dy = (p[0] - q[0]) / 2, (p[1] - q[1]) / 2
    x = math.cos(phi) * dx + math.sin(phi) * dy
    y = -math.sin(phi) * dx + math.cos(phi) * dy
    grow = max(1, math.sqrt(x * x / (rx * rx) + y * y / (ry * ry)))
    rx, ry = rx * grow, ry * grow
    k = max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x))
    k = math.sqrt(k) * (-1 if large == sweep else 1)
    cx, cy = k * rx * y / ry, -k * ry * x / rx
    ox = math.cos(phi) * cx - math.sin(phi) * cy + (p[0] + q[0]) / 2
    oy = math.sin(phi) * cx + math.cos(phi) * cy + (p[1] + q[1]) / 2
    a = math.atan2((y - cy) / ry, (x - cx) / rx)
    b = math.atan2((-y - cy) / ry, (-x - cx) / rx)
    d = b - a
    if sweep and d < 0:
        d += TAU
    if not sweep and d > 0:
        d -= TAU
    m = max(2, int(math.ceil(abs(d) / (TAU / (n * 2.4)))) + 1)
    t = a + d * np.linspace(0, 1, m)[1:]
    return [(ox + rx * math.cos(v) * math.cos(phi) - ry * math.sin(v) * math.sin(phi), oy + rx * math.cos(v) * math.sin(phi) + ry * math.sin(v) * math.cos(phi)) for v in t]


def trace(d, n=6):
    tokens = re.findall(r'[A-Za-z]|-?(?:\d+\.\d*|\.\d+|\d+)(?:e-?\d+)?', d)
    paths, now, at, start, kind, last = [], [], (0.0, 0.0), (0.0, 0.0), None, None
    q = 0
    need = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6, 'S': 4, 'A': 7, 'Z': 0}
    while q < len(tokens):
        if tokens[q].isalpha():
            kind = tokens[q]
            q += 1
        up, rel = kind.upper(), kind.islower()
        if up == 'Z':
            paths.append((np.array(now), True))
            now, at, last = [], start, None
            continue
        v = [float(x) for x in tokens[q:q + need[up]]]
        q += need[up]
        ox, oy = at if rel else (0.0, 0.0)
        if up == 'M':
            if len(now) > 1:
                paths.append((np.array(now), False))
            at = start = (v[0] + ox, v[1] + oy)
            now, last = [at], None
            kind = 'l' if rel else 'L'
            continue
        if not now:
            now = [at]
        if up == 'L':
            new = [(v[0] + ox, v[1] + oy)]
        elif up == 'H':
            new = [(v[0] + ox, at[1])]
        elif up == 'V':
            new = [(at[0], v[0] + oy)]
        elif up == 'A':
            new = arc_points(at, abs(v[0]), abs(v[1]), v[2], v[3] > 0.5, v[4] > 0.5, (v[5] + ox, v[6] + oy))
        else:
            if up == 'S':
                first = (2 * at[0] - last[0], 2 * at[1] - last[1]) if last else at
                v = [first[0] - ox, first[1] - oy] + v
            c1, c2, end = (v[0] + ox, v[1] + oy), (v[2] + ox, v[3] + oy), (v[4] + ox, v[5] + oy)
            new = [tuple(p) for p in bezier(at, c1, c2, end, n)[1:]]
        last = c2 if up in 'CS' else None
        now += new
        at = now[-1]
    if len(now) > 1:
        paths.append((np.array(now), False))
    return paths


def icon_shapes(file):
    svg = open(os.path.join(ICONS, file), encoding='utf8').read()
    fills, strokes = [], []
    for tag in re.findall(r'<(?:path|rect|circle)[^>]*>', svg):
        solid = 'fill="#fff"' in tag
        if tag.startswith('<rect'):
            g = {k: float(re.search(rf'\b{k}="([^"]+)"', tag).group(1)) for k in ('x', 'y', 'width', 'height', 'rx')}
            x, y, w, h, r = g['x'], g['y'], g['width'], g['height'], g['rx']
            d = f'M{x + r} {y}H{x + w - r}A{r} {r} 0 0 1 {x + w} {y + r}V{y + h - r}A{r} {r} 0 0 1 {x + w - r} {y + h}H{x + r}A{r} {r} 0 0 1 {x} {y + h - r}V{y + r}A{r} {r} 0 0 1 {x + r} {y}Z'
            strokes += trace(d)
        elif tag.startswith('<circle'):
            continue
        else:
            d = re.search(r'\bd="([^"]+)"', tag).group(1)
            (fills if solid else strokes).extend(trace(d))
    turned = lambda p: np.stack([(p[:, 0] - 12) / 24, (12 - p[:, 1]) / 24], 1)
    return [turned(p) for p, _ in fills], [(turned(p), closed) for p, closed in strokes]


def filled(loops, size, depth, m, name='icone', bevel=0.0):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = depth / 2
    cu.bevel_depth = bevel
    for loop in loops:
        p = loop[np.linalg.norm(loop - np.roll(loop, 1, 0), axis=1) > 1e-5] * size
        sp = cu.splines.new('POLY')
        sp.points.add(len(p) - 1)
        sp.points.foreach_set('co', np.c_[p, np.zeros(len(p)), np.ones(len(p))].astype('f4').ravel())
        sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    me.materials.clear()
    return obj(name, me, m)


def icon(c, objs, file, size, at, m, depth=0.1):
    fills, strokes = icon_shapes(file)
    x, y, z = at
    if fills:
        o = filled(fills, size, depth, m)
        o.data.transform(Matrix.Translation(P(x, y, z)))
        objs.append(o)
    for p, closed in strokes:
        path = np.vstack([p, p[:1]]) if closed else p
        c.rail(np.c_[path * size + (x, y), np.full(len(path), z)], size * 2 / 24, depth, m, (0, 0, 1), 0.01, skip=(0, 7, 6), caps=(not closed, not closed))


def plate(body, size, offset, depth, m, align='CENTER', name='placa'):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.font = bpy.data.fonts.load(os.path.join(FONTS, 'SpaceGrotesk-Bold.ttf'), check_existing=True)
    cu.size, cu.extrude, cu.offset, cu.align_x, cu.resolution_u = size, depth / 2, offset, align, 5
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    me.materials.clear()
    return obj(name, me, m)
