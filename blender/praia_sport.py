from praia_life import *

PITCH = (-39.0, 326.0, 23.0, 14.0)


def goal(b, c, x, z, yaw):
    g = b.ground(x, z)
    w, h, d = 7.32, 2.44, 2.0
    r = 0.075
    with c.at((x, g, z), yaw=yaw):
        for s in (-1, 1):
            c.log((s * (w / 2 + r), -0.7, 0), (s * (w / 2 + r), h + r, 0), r, r, 'paint_white', 10, 1, 0.0)
            c.log((s * (w / 2 + r), h + r, 0.0), (s * (w / 2 + r), h - 0.05, 0.75), 0.04, 0.04, 'paint_white', 7, 1, 0.0)
            c.log((s * (w / 2 + r), h - 0.05, 0.75), (s * (w / 2 + r), -0.6, d + 0.25), 0.045, 0.045, TIMBER, 7, 1)
            c.lashing((s * (w / 2 + r), h - 0.02, 0), (0, 1, 0.001), 0.17, 0.17, 4, 0.018, up=(0, 0, 1))
        c.log((-w / 2 - r * 2, h + r, 0), (w / 2 + r * 2, h + r, 0), r, r, 'paint_white', 10, 2, 0.0)
        c.log((-w / 2 - r, h - 0.05, 0.75), (w / 2 + r, h - 0.05, 0.75), 0.035, 0.035, 'paint_white', 6, 2, 0.0)
        low = lambda px, pz: b.ground(*np.add((x, z), (rotation(yaw) @ np.array([px, 0, pz]))[[0, 2]])) - g
        a, q = np.array([-w / 2, h - 0.08, 0.75]), np.array([w / 2, h - 0.08, 0.75])
        net(c, a, q, (-w / 2, low(-w / 2, d) + 0.02, d), (w / 2, low(w / 2, d) + 0.02, d), 18, 6, 0.26, 0.02)
        net(c, (-w / 2, h, 0.02), (w / 2, h, 0.02), a, q, 18, 2, 0.05, 0.02)
        for s in (-1, 1):
            e = s * w / 2
            rows = []
            for t in np.linspace(0, 1, 6):
                rows.append([(e + 0.12 * math.sin(math.pi * t) * s, h * (1 - t) + low(e, 0) * t, 0.02), (e + 0.1 * math.sin(math.pi * t) * s, (h - 0.04) * (1 - t) + low(e, 0.7) * t, 0.75 * 0.5 + 0.2 * t), (e, (h - 0.08) * (1 - t) + low(e, d) * t, 0.75 + (d - 0.75) * t)])
            for row in rows:
                c.tube(row, 0.019, 'cloth_white', 3)
            for k in range(3):
                c.tube([row[k] for row in rows], 0.019, 'cloth_white', 3)
            for k in (0.25, 0.5, 0.75):
                c.tube([tuple(np.array(row[1]) * (1 - k) + np.array(row[2]) * k) for row in rows], 0.019, 'cloth_white', 3)
    for s in (-1, 1):
        p = rotation(yaw) @ np.array([s * (w / 2 + r), 0, 0]) + (x, g, z)
        b.collider('cylinder', (p[0], g + h / 2, p[2]), radius=0.08, height=h + 0.1, surface='metal')
        p = rotation(yaw) @ np.array([s * (w / 2 + 0.05), 0, d * 0.55]) + (x, g, z)
        b.collider('box', (p[0], g + 1.0, p[2]), half=(0.05, 1.1, d * 0.52), yaw=yaw, surface='grass')
    p = rotation(yaw) @ np.array([0, 0, 0]) + (x, g, z)
    b.collider('box', (p[0], g + h + r, p[2]), half=(w / 2 + 0.15, 0.075, 0.075), yaw=yaw, surface='metal')
    p = rotation(yaw) @ np.array([0, 0, d * 0.72]) + (x, g, z)
    b.collider('box', (p[0], g + 1.1, p[2]), half=(w / 2 + 0.1, 1.35, 0.06), yaw=yaw, pitch=-0.48, surface='grass')
    b.point('goal', (x, g, z), yaw, width=7.3, height=2.44)


def bleachers(b):
    c = b.clay('arquibancada', 71)
    cx, cz = -39.5, 307.4
    w, tiers = 10.5, 4
    base = b.ground(cx, cz + 1.4)
    tops = []
    tones = ('planks_red', 'planks_white', 'planks_blue', 'planks_white')
    for i in range(tiers):
        z = cz + 1.9 - i * 0.92
        y = base + 0.42 + i * 0.44
        tops.append((y, z))
        for k in range(3):
            q = z + 0.3 - k * 0.31
            plank(c, (cx - w / 2, y + 0.04, q), (cx + w / 2, y + 0.04, q), (0, 0, 1), 0.29, PALE if k else tones[i], 0.07, 0.012, dark=c.rng.uniform(0, 0.12))
        low = base - 0.5 if i == 0 else y - 0.44
        panel(c, [(-w / 2, low), (w / 2, low), (w / 2, y), (-w / 2, y)], tones[(i + 1) % 4] if i else 'planks_striped', None, (cx, 0, z + 0.4))
    for s in (-1, 1):
        pts = [(tops[0][1] + 0.4, base - 0.6)]
        for y, z in tops:
            pts += [(z + 0.4, y), (z - 0.52, y)]
        pts.append((tops[-1][1] - 0.52, base - 0.6))
        flat = [(-z * s, y) for z, y in pts]
        panel(c, flat, 'planks_white', rotation(s * math.pi / 2), (cx + s * w / 2, 0, 0))
        for y, z in tops:
            c.beam((cx + s * (w / 2 + 0.04), y + 0.01, z + 0.42), (cx + s * (w / 2 + 0.04), y + 0.01, z - 0.5), 0.12, 0.12, TIMBER, 0.02)
    y_back, z_back = tops[-1]
    peaks = []
    for px in (cx - w / 2 + 0.1, cx, cx + w / 2 - 0.1):
        g = b.ground(px, z_back - 0.9)
        tall = 4.6 + (0.9 if px == cx else 0)
        c.log((px, g - 0.5, z_back - 0.9), (px, y_back + tall - 1.3, z_back - 0.5), 0.16, 0.11, TIMBER, 8, 2)
        horn(c, (px, y_back + tall - 1.35, z_back - 0.5), (0, 1, 0.3), (0, 0, 1), 0.62, 0.17, 0.19, TIMBER, 380, 13)
        peaks.append(np.array([px, y_back + tall - 1.5, z_back - 0.45]))
        b.collider('cylinder', (px, g + 1.4, z_back - 0.9), radius=0.2, height=2.8, surface='wood')
    fronts = []
    for px in (cx - w / 2 - 0.4, cx + w / 2 + 0.4):
        g = b.ground(px, cz + 3.0)
        c.log((px, g - 0.4, cz + 3.0), (px * 1.0, g + 2.75, cz + 3.15), 0.12, 0.09, TIMBER, 7, 2)
        fronts.append(np.array([px, g + 2.65, cz + 3.13]))
        c.tube([fronts[-1], (px + (0.9 if px > cx else -0.9), g, cz + 4.6)], 0.022, ROPE, 5, skew=0.7)
    n, k = 16, 8
    grid = []
    for i in range(k + 1):
        t = i / k
        row = []
        for j in range(n + 1):
            u = j / n
            top = peaks[0] * (1 - u) + peaks[2] * u + (0, 0.95 * (1 - abs(2 * u - 1)) ** 1.4, 0)
            low = fronts[0] * (1 - u) + fronts[1] * u + (0, 0.5 * math.sin(math.pi * u), 0.0)
            p = top * (1 - t) + low * t
            p[1] -= 0.55 * math.sin(math.pi * t) * (0.55 + 0.45 * math.cos(4 * math.pi * u) ** 2)
            row.append(p)
        grid.append(row)
    g = np.array(grid)
    for j in range(0, n, 2):
        part = g[:, j:j + 3]
        m = INK if (j // 2) % 2 == 0 else CREAM
        c.sheet(part, m, flip=True)
        c.sheet(part - (0, 0.02, 0), m, dark=np.full(part.shape[:2], -0.7))
    c.tube([g[0, j] for j in range(n + 1)], 0.035, ROPE, 5, skew=0.7)
    c.tube([g[-1, j] for j in range(n + 1)], 0.035, ROPE, 5, skew=0.7)
    for i in (0, 2):
        y, z = tops[i]
        b.collider('box', (cx, y - 0.1, z - 0.46), half=(w / 2, 0.54, 0.9), surface='wood')
    mid = (fronts[0] + fronts[1]) / 2 + (0, 0.44, 0.06)
    c.slab([(-2.3, -0.34), (2.3, -0.34), (2.55, 0.0), (2.3, 0.34), (-2.3, 0.34), (-2.55, 0.0)], 0.1, 'planks_white', 0.02, None, tuple(mid))
    for q in (-1.7, 1.7):
        c.tube([mid + (q, 0.3, 0), mid + (q * 0.9, 1.1, -0.9)], 0.024, ROPE, 5, skew=0.7)
    for turn, push in ((math.pi, 0.06), (0.0, -0.06)):
        b.text('BEACH FOOTBALL||FUTEBOL DE AREIA', (mid[0], mid[1] - 0.02, mid[2] + push), turn, 0.36, '#141414', width=4.0)
    for s in (-1, 1):
        last = fronts[0 if s < 0 else 1] + (0, 0.05, 0)
        for k in (1, 2) if s > 0 else (1,):
            px, pz = cx + s * (w / 2 + 0.4 + 8.0 * k), 310.6 + 0.2 * k
            g = b.ground(px, pz)
            top = g + 3.5
            painted(c, (px, g, pz), [(-0.6, 0.8, 1.05, 1.0, TIMBER), (0.8, 1.0, 1.12, 1.12, 'planks_white'), (1.0, 1.35, 1.0, 1.0, 'planks_red' if k % 2 else 'planks_blue'), (1.35, 1.55, 1.12, 1.12, 'planks_white'), (1.55, 3.5, 0.94, 0.8, TIMBER)], 0.24)
            carve(c, (px, top, pz), head(0.2, 0, 'knob'), 'planks_yellow', caps=(True, True))
            b.collider('cylinder', (px, g + 1.2, pz), radius=0.17, height=2.4, surface='wood')
            hang(b, 'bandeirolas', tuple(last), (px, top - 0.12, pz), 8)
            last = np.array([px, top - 0.12, pz])
    fans = [(-3.6, 0, 'sit'), (-2.7, 1, 'sit'), (0.4, 1, 'cheer'), (1.4, 0, 'sit'), (3.3, 2, 'clap')]
    for dx, i, pose in fans:
        y, z = tops[i]
        if pose == 'sit':
            b.spot((cx + dx, y - 0.42, z + 0.02), math.pi, 'sit', 0.46)
        else:
            b.spot((cx + dx, y + 0.04, z), math.pi, pose)
    b.point('sound', (cx, base + 2, cz), kind='crowd', radius=34)


def boards(b):
    c = b.clay('placas', 72)
    cx, cz, hx, hz = PITCH
    z = cz + hz + 1.5
    n = 9
    x0, x1 = cx - 18.9, cx + 18.9
    w = (x1 - x0) / n
    for i in range(n):
        a = x0 + w * i
        g = b.ground(a + w / 2, z)
        m = ('planks_white', INK_WOOD, 'planks_white', 'planks_blue', 'planks_white', INK_WOOD, 'planks_white', 'planks_red', 'planks_white')[i]
        with c.at((a + w / 2, g, z), yaw=math.pi, pitch=-0.06):
            for k in range(3):
                c.beam((-w / 2 + 0.03, 0.14 + k * 0.29, 0), (w / 2 - 0.03, 0.14 + k * 0.29, 0), 0.05, 0.28, m, 0.01, dark=c.rng.uniform(0, 0.15))
            for s in (-0.4, 0.4):
                c.log((s * w, -0.5, -0.09), (s * w, 0.98, -0.09), 0.055, 0.05, TIMBER, 6)
        if m == 'planks_white' and i in (2, 6):
            b.text('{.}', (a + w / 2, g + 0.46, z - 0.05), 0.0, 0.72, '#141414', 0.06)
        elif m == 'planks_white':
            b.text('LUCAS LIMA', (a + w / 2, g + 0.45, z - 0.05), 0.0, 0.42, '#141414', 0.06, width=w * 0.86)
    g = b.ground(cx, z)
    b.collider('box', (cx, g + 0.35, z), half=((x1 - x0) / 2, 0.55, 0.07), surface='wood')


INK_WOOD = 'planks_dark'


def build(b):
    cx, cz, hx, hz = PITCH
    c = b.clay('futebol', 70)
    goal(b, c, cx - hx, cz, -math.pi / 2)
    goal(b, c, cx + hx, cz, math.pi / 2)
    line = b.clay('linhas do campo', 73, shadow=False, detail=True)
    pts = [(cx - hx, cz - hz), (cx + hx, cz - hz), (cx + hx, cz + hz), (cx - hx, cz + hz), (cx - hx, cz - hz)]
    tape(b, line, pts, 'cloth_blue', 0.15, 0.07)
    tape(b, line, [(cx, cz - hz), (cx, cz + hz)], 'cloth_blue', 0.15, 0.07)
    tape(b, line, [(cx + math.cos(a) * 4.2, cz + math.sin(a) * 4.2) for a in np.linspace(0, TAU, 25)], 'cloth_blue', 0.15, 0.07)
    for s in (-1, 1):
        tape(b, line, [(cx + s * hx, cz - 7.5), (cx + s * (hx - 7), cz - 7.5), (cx + s * (hx - 7), cz + 7.5), (cx + s * hx, cz + 7.5)], 'cloth_blue', 0.15, 0.07)
        for sz in (-1, 1):
            x, z = cx + s * hx, cz + sz * hz
            g = b.ground(x, z)
            for k in range(4):
                c.log((x, g - 0.3 + k * 0.62, z), (x, g + 0.32 + k * 0.62, z), 0.045, 0.045, 'paint_white' if k % 2 else 'paint_red', 7, lip=0, caps=(False, k == 3))
            b.point('flag', (x, g + 2.16, z), 0.3, width=0.9, height=0.6, color='#e2a92b' if s * sz > 0 else '#c9281f', style='pennant')
    b.point('ball', level(b, cx, cz), 0, radius=0.9)
    b.point('ball', level(b, cx + 9, cz - 5), 0, radius=0.9)
    bleachers(b)
    boards(b)
    for dx, dz, turn, pose in ((-6.5, -hz - 1.6, math.pi, 'cheer'), (-5.2, -hz - 1.8, math.pi - 0.2, 'clap'), (9.0, -hz - 1.4, math.pi, 'clap'), (hx + 4.5, 5.0, math.pi / 2, 'photo'), (-hx + 1.2, 1.0, -math.pi / 2, 'idle'), (hx - 1.2, -0.8, math.pi / 2, 'idle')):
        b.spot(level(b, cx + dx, cz + dz), turn, pose)
    for x, z in ((cx - 19, cz - 11.5), (cx - 18.4, cz - 12.2), (cx + 19.4, cz + 11.6)):
        b.loose('bola', level(b, x, z), 0, 1.0)
