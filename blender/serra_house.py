from serra_site import *


def fitted(length, half, rise, x, y, **kw):
    low = Roof(length, half, rise, 0.0, **kw).height(x)
    return Roof(length, half, rise, y - low, **kw)


def storybook(tall, swell=0.1, lean=(0.0, 0.0), twist=0.0, belly=0.03):
    def bend(p):
        q = np.clip(p[:, 1] / tall, 0, 1.4)
        k = 1 + swell * q ** 1.5 + belly * np.sin(np.pi * np.clip(q * 2.2, 0, 1))
        a = twist * q
        x, z = p[:, 0] * k, p[:, 2] * k
        return np.stack([x * np.cos(a) + z * np.sin(a) + lean[0] * tall * q ** 1.6, p[:, 1], z * np.cos(a) - x * np.sin(a) + lean[1] * tall * q ** 1.6], 1)
    return bend


def rail(c, a, b, h=0.95, step=1.5, m=TIMBER, bars=2, posts=(True, True), w=0.2, rope=False):
    a, b = np.asarray(a, float), np.asarray(b, float)
    size = np.linalg.norm(b - a)
    n = max(1, int(round(size / step)))
    for i in range(n + 1):
        if (i == 0 and not posts[0]) or (i == n and not posts[1]):
            continue
        p = a + (b - a) * i / n
        c.beam(p - (0, 0.1, 0), p + (0, h + 0.14, 0), w, w, m, 0.04, up=(0, 0, 1))
    if rope:
        for q in (0.5, 0.95):
            for i in range(n):
                p, r = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                c.tube(sag(p + (0, h * q, 0), r + (0, h * q, 0), 0.12, 4), 0.055, ROPE, 5, skew=0.6)
        return
    c.beam(a + (0, h, 0), b + (0, h, 0), 0.26, 0.18, m, 0.04, segments=n, wobble=0.05)
    for k in range(bars - 1):
        q = h * (k + 1) / bars
        c.beam(a + (0, q, 0), b + (0, q, 0), 0.11, 0.17, m, 0.02)


def framing(c, w, y0, y1, roof, u, seed, king=True, mid=None, sill=0.3, tie=0.36, m=TIMBER, braces=True, flip=1, peak=0.5):
    c.beam((-w / 2 - 0.15, y0 + 0.08, 0.1), (w / 2 + 0.15, y0 + 0.08, 0.1), 0.26, sill, m, 0.04)
    c.beam((-w / 2 - 0.45, y1, 0.14), (w / 2 + 0.45, y1, 0.14), 0.32, tie, m, 0.05, segments=2, wobble=0.03)
    for s in (-1, 1):
        x = s * (w / 2 + 0.52)
        c.lathe([(0.0, -0.1), (0.14, -0.08), (0.2, 0.0), (0.14, 0.08), (0.0, 0.1)], m, 8, (x, y1, 0.14))
    top = roof.height(0, u)
    if king:
        c.beam((0, y1 + 0.1, 0.13), (0, top - 0.25, 0.13), 0.26, 0.3, m, 0.04, up=(0, 0, 1))
    if mid:
        y = lerp(y1, top, mid)
        x = 0.0
        while roof.height(x, u) - 0.25 > y and x < w:
            x += 0.05
        c.beam((-x, y, 0.13), (x, y, 0.13), 0.24, 0.26, m, 0.035)
        if braces:
            for s in (-1, 1):
                brace(c, (s * 0.12, y1 + (y - y1) * 0.1, 0.12), (s * x * 0.72, y - 0.1, 0.12), 0.17, 0.5, m, 5, up=(-s * 0.7, 0.7, 0))
    if braces:
        for s in (-1, 1):
            brace(c, (s * (w / 2 - 0.05), y1 - 1.15, 0.13), (s * (w / 2 - 1.15), y1 - 0.12, 0.13), 0.18, 0.55, m, 5, up=(-s * 0.7, 0.7, 0))


def porch(c, x, y, w=1.9, reach=1.35, h=2.55, seed=0, m=TIMBER, cover_m=(PALE, BRIGHT), rows=4, rise=1.15, edge=None):
    with c.at((x, y, 0)):
        roof = Roof(reach + 0.35, w / 2 + 0.4, rise, h - 0.15, lift=0.25, flare=0.34, tip=0.12, prow=0.25)
        with c.at((0, 0, reach / 2 + 0.05)):
            cover(c, roof, rows, 0.4, cover_m, 0.045, seed)
            lining(c, roof, nu=2, ns=4)
            trim(c, roof, edge or m, 0.24, 0.09, 0.2, 0.5, ends=(1,), purlins=False)
        for s in (-1, 1):
            c.beam((s * w / 2, -0.4, reach), (s * w / 2, h + 0.05, reach), 0.3, 0.3, m, 0.05, up=(0, 0, 1), taper=0.86)
            c.beam((s * w / 2, h + 0.02, -0.05), (s * w / 2, h + 0.02, reach + 0.3), 0.2, 0.2, m, 0.03)
            brace(c, (s * (w / 2 - 0.04), h - 0.8, reach), (s * (w / 2 - 0.62), h - 0.02, reach), 0.13, 0.5, m, 4, up=(-s * 0.7, 0.7, 0))
        c.beam((-w / 2 - 0.2, h + 0.02, reach), (w / 2 + 0.2, h + 0.02, reach), 0.2, 0.22, m, 0.03)


def dormer(c, roof, side_, u, s, w=1.35, h=1.15, rise=1.0, paint=None, seed=0, cover_m=(PALE,), wall=BRIGHT, edge=TIMBER, frame=TIMBER):
    p = roof.at(side_, u, s)
    yaw = RIGHT if side_ > 0 else LEFT
    inner = roof.at(side_, u, max(0.02, s - 0.45))
    depth = abs(p[0] - inner[0]) + 0.3
    with c.at((p[0], p[1] - 0.1, p[2]), yaw=yaw):
        top = Roof(depth + 0.55, w / 2 + 0.28, rise, h - 0.05, lift=0.15, flare=0.3, tip=0.08, prow=0.2)
        with c.at((0, 0, -depth / 2 + 0.3)):
            cover(c, top, 4, 0.38, cover_m, 0.04, seed)
            trim(c, top, edge, 0.2, 0.08, 0.17, 0.35, ends=(1,), purlins=False)
        boards(c, -w / 2, w / 2, -0.5, lambda x: top.height(x) - 0.08, wall, 0.3, 0.06, seed, peak=0)
        window(c, 0, h * 0.48, w * 0.52, h * 0.66, paint, frame, z=0.06, arch=w * 0.24, seed=seed)
        for x in (-1, 1):
            c.sheet([[(x * w / 2, -0.4, 0.05), (x * w / 2, h, 0.05)], [(x * w / 2, 0.6, -depth), (x * w / 2, h, -depth)]], wall if isinstance(wall, str) else wall[0], flip=x < 0)


def house(c, spec):
    g = {'w': 6.2, 'd': 7.4, 'base': 0.75, 'wall': 2.5, 'rise': 4.9, 'eave': 0.95, 'gable': 1.05, 'lift': 0.8, 'flare': 0.27, 'prow': 0.7, 'tip': 0.25, 'cover': 'plank', 'rows': 9, 'tile': 0.52, 'walls': 'boards', 'tone': (BRIGHT, TIMBER), 'skin': (PALE, BRIGHT), 'door': (0.0, 'planks_red'), 'windows': (), 'horns': 0.8, 'curls': 0.0, 'cross': 0.0, 'mid': 0.45, 'seed': 1, 'chimney': None, 'porch': False, 'dormers': (), 'balcony': None, 'other': None, 'drop': 0.0, 'back': True, 'tails': 6, 'king': True, 'stairs': None, 'edge': TIMBER, 'frame': TIMBER, 'bend': {}}
    g.update(spec)
    first = len(c.co)
    w, d, base, seed = g['w'], g['d'], g['base'], g['seed']
    y0, y1 = base, base + g['wall']
    roof = fitted(d + 2 * g['gable'], w / 2 + g['eave'], g['rise'], w / 2, y1 + 0.12, lift=g['lift'], flare=g['flare'], prow=g['prow'], tip=g['tip'], other=g['other'], drop=g['drop'])
    u = d / roof.length
    plinth(c, w + 0.35, d + 0.35, base, seed=seed)
    dx, paint = g['door']
    if any(i[0] == 'front' and abs(i[2]) < 0.3 and i[3] > y1 for i in g['windows']):
        g['king'] = False
    dw, dh = g.get('door_size', (1.2, 2.2))
    hole = (dx - dw / 2 - 0.05, dx + dw / 2 + 0.05, y0, y0 + dh - 0.1)
    with c.at((0, 0, -d / 2), yaw=FRONT):
        if g['walls'] == 'logs':
            logs(c, -w / 2, w / 2, y0, y1, 0.17, seed=seed, holes=(hole,))
            boards(c, -w / 2 - 0.1, w / 2 + 0.1, y1, lambda x: roof.height(-x, u) - 0.12, g['tone'], 0.34, 0.07, seed, peak=0)
        else:
            boards(c, -w / 2, w / 2, y0, lambda x: roof.height(-x, u) - 0.12, g['tone'], 0.36, 0.07, seed, holes=(hole,), peak=0)
        framing(c, w, y0, y1, roof, u, seed, g['king'], g['mid'])
        door(c, dx, y0, dw, dh, paint, seed=seed, z=0.12)
        if g['porch']:
            porch(c, dx, y0, seed=seed, cover_m=g['skin'] if g['cover'] == 'plank' else (PALE, BRIGHT), edge=g['edge'])
        n = max(1, int(math.ceil(base / 0.2)))
        steps(c, dw + 0.9, n, base / n, 0.34, seed=seed, z=0.32 + (1.3 if g['porch'] else 0))
        if g['porch']:
            c.block((2.7, base, 1.5), WARM, 0.08, 0.02, (dx, base / 2 - 0.02, 0.85), bottom=False, scale=1.6)
        for item in g['windows']:
            if item[0] == 'front':
                pane(c, item, seed, g['frame'])
        if g['balcony']:
            by, reach = g['balcony']
            k = w * 0.36
            for x in (-k, 0, k):
                c.beam((x, by - 0.12, -0.4), (x, by - 0.12, reach + 0.12), 0.2, 0.22, TIMBER, 0.03)
                brace(c, (x, by - 1.0, 0.1), (x, by - 0.2, reach * 0.8), 0.15, 0.4, TIMBER, 4, up=(0, 0.6, 0.8))
            for i in range(5):
                z = 0.12 + (reach - 0.05) * (i + 0.5) / 5
                c.beam((-k - 0.35, by + 0.02, z), (k + 0.35, by + 0.02, z), reach / 5 * 0.94, 0.06, DECK, 0.0)
            rail(c, (-k - 0.25, by, reach), (k + 0.25, by, reach), 0.9, 1.3)
            for x in (-1, 1):
                rail(c, (x * (k + 0.25), by, 0.2), (x * (k + 0.25), by, reach), 0.9, 1.3, posts=(False, False))
    with c.at((0, 0, d / 2), yaw=BACK):
        boards(c, -w / 2, w / 2, y0, lambda x: roof.height(x, u) - 0.12, g['tone'], 0.5, 0.07, seed + 5, peak=0)
        framing(c, w, y0, y1, roof, u, seed, True, None, braces=False)
        for item in g['windows']:
            if item[0] == 'back':
                pane(c, item, seed, g['frame'])
    for yaw, name in ((RIGHT, 'right'), (LEFT, 'left')):
        with c.at((w / 2 if yaw > 0 else -w / 2, 0, 0), yaw=yaw):
            top = y1 + 0.05 if yaw > 0 or not g['drop'] else y1
            if g['walls'] == 'logs':
                logs(c, -d / 2, d / 2, y0, top, 0.17, seed=seed + 3)
            else:
                boards(c, -d / 2, d / 2, y0, top, g['tone'], 0.46, 0.07, seed + 3)
                c.beam((-d / 2, y0 + 0.08, 0.08), (d / 2, y0 + 0.08, 0.08), 0.2, 0.26, TIMBER, 0.03)
            for item in g['windows']:
                if item[0] == name:
                    pane(c, item, seed, g['frame'])
    if g['walls'] != 'logs':
        for x in (-1, 1):
            for z in (-1, 1):
                c.beam((x * w / 2, y0 - 0.1, z * d / 2), (x * (w / 2 + 0.1), y1 + 0.3, z * (d / 2 + 0.04)), 0.4, 0.4, TIMBER, 0.07, up=(0, 0, 1))
    if g['cover'] == 'turf':
        turf(c, roof, 0.3, seed=seed)
        trim(c, roof, TIMBER, 0.42, 0.12, 0.3, g['horns'], g['cross'], g['tails'], g['curls'])
    else:
        cover(c, roof, g['rows'], g['tile'], g['skin'], 0.055, seed)
        trim(c, roof, g['edge'], 0.38, 0.12, 0.3, g['horns'], g['cross'], g['tails'], g['curls'])
    lining(c, roof)
    for i, item in enumerate(g['dormers']):
        dormer(c, roof, *item, seed=seed + i, cover_m=g['skin'] if g['cover'] == 'plank' else (PALE, BRIGHT), wall=g['tone'], edge=g['edge'], frame=g['frame'])
    spots = {'roof': roof, 'top': roof.top}
    if g['chimney']:
        x, z = g['chimney']
        y = roof.height(x, z / (roof.length / 2))
        spots['smoke'] = (x, chimney(c, x, z, y - 0.7, roof.top + roof.lift * 0.3 + 0.75, 0.95, seed), z)
    bend = storybook(roof.top, **{'swell': 0.1, 'lean': (0.02 * math.sin(seed), 0.02 * math.cos(seed * 2.3)), 'twist': 0.05 * math.sin(seed * 1.7), **g['bend']})
    c.warp(first, bend)
    if 'smoke' in spots:
        spots['smoke'] = tuple(float(v) for v in bend(np.array([spots['smoke']]))[0])
    return spots


def pane(c, item, seed, frame=TIMBER):
    kind, x, y = item[1], item[2], item[3]
    extra = item[4] if len(item) > 4 else {}
    if kind == 'round':
        porthole(c, x, y, z=0.09, **{'frame': frame, **extra})
    else:
        window(c, x, y, z=0.09, seed=seed, **{'frame': frame, **extra})


def storehouse(c, seed=0, w=4.2, d=4.6, legs=1.35):
    first = len(c.co)
    for x in (-1, 1):
        for z in (-1, 0, 1):
            p = (x * (w / 2 - 0.45), 0, z * (d / 2 - 0.5))
            c.block((0.7, 0.55, 0.7), WARM, 0.1, 0.05, (p[0], 0.1, p[2]), rotation(0.3 * x + z))
            carve(c, p, [(0.3, 0.34), (legs * 0.6, 0.3), (legs - 0.2, 0.34), (legs - 0.08, 0.5), (legs, 0.5)], TIMBER)
            c.block((0.95, 0.16, 0.95), ROCK, 0.05, 0.03, (p[0], legs + 0.07, p[2]), rotation(z * 0.4 + x), scale=2)
    y = legs + 0.17
    for x in (-1, 1):
        c.beam((x * (w / 2 - 0.45), y + 0.14, -d / 2 - 0.75), (x * (w / 2 - 0.45), y + 0.14, d / 2 + 0.75), 0.3, 0.32, TIMBER, 0.05)
    low, mid, high = y + 0.3, y + 2.35, y + 3.7
    ow, od = w + 1.3, d + 1.3
    logs(c, -w / 2, w / 2, low, mid, 0.18, seed=seed, z=-d / 2, holes=((-0.65, 0.65, low, low + 1.95),))
    logs(c, -w / 2, w / 2, low, mid, 0.18, seed=seed + 1, z=d / 2)
    for x in (-1, 1):
        with c.at((x * w / 2, 0, 0), yaw=RIGHT):
            logs(c, -d / 2, d / 2, low + 0.05, mid, 0.18, seed=seed + 2 + x)
    for q in np.linspace(-1, 1, 4):
        c.beam((q * (w / 2), mid + 0.12, -od / 2 - 0.25), (q * (w / 2), mid + 0.12, od / 2 + 0.25), 0.26, 0.28, TIMBER, 0.04)
    roof = fitted(od + 2.0, ow / 2 + 0.85, 3.9, ow / 2, high + 0.1, lift=0.85, prow=0.7, flare=0.28)
    u = od / roof.length
    for yaw, wide, deep in ((FRONT, ow, od), (BACK, ow, od), (RIGHT, od, ow), (LEFT, od, ow)):
        ends = yaw in (FRONT, BACK)
        with c.at((0, 0, 0), yaw=yaw):
            top = (lambda x: roof.height(-x if yaw == FRONT else x, u) - 0.12) if ends else high + 0.05
            boards(c, -wide / 2, wide / 2, mid + 0.2, top, 'planks_white', 0.34, 0.07, seed + int(yaw * 3), z=deep / 2, peak=0 if ends else None)
            c.beam((-wide / 2 - 0.2, mid + 0.3, deep / 2 + 0.08), (wide / 2 + 0.2, mid + 0.3, deep / 2 + 0.08), 0.22, 0.24, TIMBER, 0.04)
            if ends:
                c.beam((-wide / 2 - 0.4, high, deep / 2 + 0.1), (wide / 2 + 0.4, high, deep / 2 + 0.1), 0.26, 0.28, TIMBER, 0.04)
            with c.at((0, 0, deep / 2)):
                if yaw == FRONT:
                    window(c, 0, high + 1.0, 0.8, 1.2, 'planks_yellow', arch=0.4, z=0.08, seed=seed)
                    for x in (-1.45, 1.45):
                        porthole(c, x, lerp(mid, high, 0.6), 0.34, z=0.08)
                elif not ends:
                    window(c, 0, lerp(mid, high, 0.62), 0.9, 0.7, None, z=0.08, seed=seed)
    with c.at((0, 0, -d / 2), yaw=FRONT):
        door(c, 0, low - 0.02, 1.15, 1.95, 'planks_green', z=0.16, seed=seed)
        for i in range(5):
            t = (i + 0.6) / 5
            c.beam((-0.62, y * t + 0.1, 2.2 - 1.55 * t), (0.62, y * t + 0.1, 2.2 - 1.55 * t), 0.34, 0.09, DECK, 0.02)
        for x in (-0.68, 0.68):
            c.beam((x, -0.15, 2.35), (x, y + 0.15, 0.6), 0.14, 0.3, TIMBER, 0.02)
    cover(c, roof, 8, 0.5, 'planks_red', 0.055, seed)
    lining(c, roof)
    trim(c, roof, TIMBER, 0.38, 0.12, 0.28, 0.85, 0.0, 5, 0.0)
    c.warp(first, storybook(roof.top, 0.12, (0.02, -0.015), 0.05))
    return roof


def hull_house(c, seed=0, w=5.4, d=9.4, wall=1.35):
    base = 0.45
    first = len(c.co)
    plinth(c, w + 0.5, d + 0.3, base, seed=seed)
    roof = fitted(d + 1.8, w / 2 + 0.45, 4.3, w / 2, base + wall, lift=1.5, prow=1.15, flare=0.5, sharp=0.62, belly=0.14, tip=0.5, power=2.6)
    r = random.Random(seed)
    rows, cols = 7, 4
    for side_ in (1, -1):
        for k in range(rows):
            s0, s1 = k / rows, (k + 1.25) / rows
            for q in range(cols):
                shift = 0.5 / cols if k % 2 else 0
                a, b = max(-1, -1 + 2 * (q / cols - shift)), min(1, -1 + 2 * ((q + 1) / cols - shift))
                if q == cols - 1:
                    b = 1
                n = 4
                us = np.linspace(a, b - 0.006, n + 1)
                end_ = min(s1, 1.03)
                top = [roof.at(side_, u, s0, 0.02) for u in us]
                low = [roof.at(side_, u, end_ - 0.022, 0.17) for u in us]
                lip = [roof.at(side_, u, end_, 0.1) for u in us]
                butt = [roof.at(side_, u, end_ - 0.006, 0.0) for u in us]
                m = ('planks_red', 'planks_white', 'planks_blue', 'planks_blue', 'planks_blue', 'planks_white', 'planks_blue')[k]
                uv = c.grain(m, (s1 - s0) * roof.slope[side_])
                run = us * roof.length / 2
                h = (s1 - s0) * roof.slope[side_]
                tex = [[uv(x, y) for x in run] for y in (0, h, h + 0.1, h + 0.2)]
                c.sheet([top, low, lip, butt], m, uv=tex, flip=side_ < 0, dark=np.full((4, n + 1), r.uniform(0, 0.12)))
    lining(c, roof, nu=8)
    keel = [roof.raw(1, u, 0) + (0, 0.08, 0) for u in np.linspace(-1, 1, 15)]
    c.path_beam(keel, 0.3, 0.42, TIMBER, 0.05)
    for end in (-1, 1):
        tip = roof.raw(1, end, 0)
        horn(c, tip + (0, 0.05, 0), (0, 0.55, end), (0, 1, 0), size=1.25, w=0.3, h=0.36, turn=420)
        for s in (1, -1):
            pts = [roof.at(s, end, q, 0.02) for q in np.linspace(0, 1, 8)]
            c.path_beam(pts, 0.14, 0.3, TIMBER, 0.03)
    for side_ in (1, -1):
        for u in np.linspace(-0.72, 0.72, 5):
            pts = [roof.at(side_, u, q, 0.1) for q in np.linspace(0, 1.02, 7)]
            c.path_beam(pts, 0.17, 0.14, TIMBER, 0.03)
            p = pts[-1]
            c.beam((p[0] + side_ * 0.15, -0.2, p[2]), (p[0] - side_ * 0.1, p[1] + 0.1, p[2]), 0.24, 0.26, TIMBER, 0.04, up=(0, 0, 1))
        with c.at((side_ * (w / 2 * 0.9 - 0.12), 0, 0), yaw=RIGHT if side_ > 0 else LEFT):
            logs(c, -d / 2 + 0.3, d / 2 - 0.3, base, base + wall - 0.1, 0.17, over=0.05, seed=seed + side_)
    u = d / roof.length
    for yaw, z in ((FRONT, -d / 2 + 0.25), (BACK, d / 2 - 0.25)):
        with c.at((0, 0, z), yaw=yaw):
            hole = (-0.7, 0.7, base, base + 2.0) if yaw == FRONT else (9, 9, 0, 0)
            k = roof.half[1] * (1 - roof.belly * u * u) - 0.35
            boards(c, -k, k, base, lambda x: max(base + 0.1, roof.height(x, u) - 0.15), ('plaster_warm',), 0.4, 0.07, seed, holes=(hole,), peak=0)
            c.beam((-k, base + 2.25, 0.12), (k, base + 2.25, 0.12), 0.24, 0.28, TIMBER, 0.04)
            porthole(c, 0, base + 3.1, 0.42, z=0.09, spokes=3)
            if yaw == FRONT:
                door(c, 0, base, 1.25, 2.1, 'planks_yellow', z=0.12, seed=seed)
                steps(c, 2.0, 2, base / 2, 0.36, z=0.3, seed=seed)
    c.warp(first, storybook(roof.top, 0.06, (0.012, 0.02), 0.03))
    return roof


RED = {'w': 6.4, 'd': 7.6, 'wall': 2.6, 'rise': 5.4, 'door': (-1.35, 'planks_yellow'), 'balcony': (4.15, 1.25), 'seed': 3, 'chimney': (1.7, 1.6), 'mid': None, 'king': False, 'tone': ('planks_red',), 'skin': ('planks_blue',), 'edge': 'planks_white', 'frame': 'planks_white',
       'windows': [('front', 'box', 1.4, 2.15, {'w': 1.1, 'h': 1.1, 'paint': 'planks_blue', 'box': True}), ('front', 'arch', 0.0, 5.1, {'w': 1.15, 'h': 1.6, 'arch': 0.57}), ('front', 'round', 0.0, 7.15, {'r': 0.34}), ('right', 'box', -1.7, 2.2, {'paint': 'planks_blue'}), ('right', 'box', 1.7, 2.2, {'paint': 'planks_blue'}), ('left', 'box', 0.0, 2.2, {'paint': 'planks_blue'}), ('back', 'round', 0, 4.6, {})]}
TURF = {'w': 6.6, 'd': 8.4, 'wall': 2.1, 'rise': 4.2, 'base': 0.55, 'cover': 'turf', 'walls': 'logs', 'door': (0.0, 'planks_blue'), 'horns': 0.0, 'cross': 0.75, 'seed': 5, 'porch': True, 'chimney': (-1.5, 1.8), 'curls': 0.0, 'tails': 5,
        'windows': [('front', 'round', -2.25, 1.75, {'r': 0.46}), ('front', 'round', 2.25, 1.75, {'r': 0.46}), ('front', 'round', 0.0, 4.45, {'r': 0.5, 'spokes': 3}), ('right', 'box', 0.0, 1.75, {'paint': 'planks_blue'}), ('left', 'box', 0.0, 1.75, {'paint': 'planks_blue'})]}
TALL = {'w': 5.4, 'd': 6.4, 'wall': 4.9, 'rise': 5.6, 'base': 0.9, 'eave': 0.85, 'door': (0.0, 'planks_red'), 'porch': True, 'seed': 9, 'chimney': (1.4, -0.4), 'lift': 1.1, 'prow': 1.0, 'horns': 1.1, 'mid': 0.42, 'tone': ('plaster_warm',), 'skin': ('planks_green',), 'bend': {'swell': 0.16},
        'windows': [('front', 'arch', -1.65, 2.2, {'w': 0.75, 'h': 1.25, 'arch': 0.37}), ('front', 'arch', 1.65, 2.2, {'w': 0.75, 'h': 1.25, 'arch': 0.37}), ('front', 'box', -1.35, 4.75, {'paint': 'planks_red', 'box': True}), ('front', 'box', 1.35, 4.75, {'paint': 'planks_red', 'box': True}), ('front', 'round', 0, 7.0, {'r': 0.46}), ('right', 'box', -1.4, 4.6, {'paint': 'planks_red'}), ('right', 'box', 1.4, 2.4, {}), ('left', 'box', 1.4, 4.6, {'paint': 'planks_red'}), ('left', 'box', -1.4, 2.4, {})],
        'dormers': [(1, 0.25, 0.62, 1.4, 1.15, 1.0, 'planks_red')]}
LEAN = {'w': 6.0, 'd': 8.6, 'wall': 2.7, 'rise': 5.0, 'other': 5.4, 'drop': 1.0, 'door': (0.7, 'planks_yellow'), 'seed': 13, 'skin': ('roof_clay',), 'tone': ('planks_blue',), 'edge': 'planks_white', 'frame': 'planks_white', 'chimney': (1.5, 2.2), 'horns': 0.0, 'cross': 0.8,
        'windows': [('front', 'box', -1.65, 2.1, {'paint': 'planks_yellow', 'box': True}), ('front', 'arch', 0, 4.75, {'w': 1.05, 'h': 1.45, 'arch': 0.52}), ('right', 'box', -2.3, 2.2, {'paint': 'planks_yellow'}), ('right', 'box', 0.6, 2.2, {'paint': 'planks_yellow'}), ('back', 'round', 0, 4.7, {})],
        'dormers': [(1, -0.25, 0.6, 1.6, 1.2, 1.05, 'planks_yellow')]}
SPECS = {
    'red': RED,
    'turf': TURF,
    'tall': TALL,
    'lean': LEAN,
    'plum': {**TALL, 'seed': 17, 'tone': ('planks_yellow',), 'skin': ('roof_shingles',), 'edge': 'planks_white', 'frame': 'planks_white', 'door': (0.0, 'planks_blue'), 'lift': 0.9, 'bend': {'swell': 0.15},
             'windows': [(a, k, x, y, {**e, **({'paint': 'planks_blue'} if 'paint' in e else {})}) for a, k, x, y, e in TALL['windows']], 'dormers': [(-1, 0.2, 0.62, 1.4, 1.15, 1.0, 'planks_blue')]},
}


def sample(b):
    x = -27
    for name in ('red', 'turf', 'tall', 'lean', 'plum'):
        c = Clay(f'casa {name}', 3)
        with c.at((x, 0, 0)):
            house(c, SPECS[name])
        b.clay(c)
        print(name, c.triangles(), flush=True)
        x += 12
    c = Clay('estabulo', 4)
    with c.at((x, 0, 0)):
        storehouse(c, 21)
    b.clay(c)
    print('storehouse', c.triangles(), flush=True)
    c = Clay('casco', 5)
    with c.at((x + 12, 0, 0)):
        hull_house(c, 31)
    b.clay(c)
    print('hull', c.triangles(), flush=True)
    return [('a', (-9, 6, -33), (-9, 4.6, 0), 32), ('b', (33, 6, -30), (33, 4.4, 0), 32), ('c', (-12, 11, 30), (-6, 4, 0), 34)]
