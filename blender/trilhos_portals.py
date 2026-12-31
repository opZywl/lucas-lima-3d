from trilhos_arches import *
from trilhos_bits import *

IN, OUT_ = 593.7, 629.2
HALF, RISE, SPRING_Y = 2.5, 3.3, 3.35


def frame(s, out):
    z = LINE.way(s) * out
    return LINE.at(s, 0, 0), facing(z)


def hole(c, half, spring, rise, keen, deep, back, m=MILD, rim=0.7, n=7, foot=-0.6, flip=1):
    curve = pointed(half, rise, keen, n) + np.array([0, spring])
    full = np.concatenate([[(-half, foot)], curve, [(half, foot)]])
    grid = np.stack([[(x, y, z) for x, y in full] for z in (deep, back)])
    middle = np.array([0, spring * 0.7, 0])
    want = middle - grid
    want[..., 2] = 0
    cloth(c, grid, m, want)
    return curve, full


def ring(c, half, spring, rise, keen, z, thick=0.75, n=7, out=0.2, foot=-0.5, pair=(PALE, MILD)):
    curve = pointed(half, rise, keen, n) + np.array([0, spring])
    outer = grown(curve, thick)
    for k in range(2 * n):
        m = pair[min(k, 2 * n - 1 - k) % 2]
        a = [(*curve[k], z + out), (*curve[k + 1], z + out)]
        d = [(*outer[k], z + out), (*outer[k + 1], z + out)]
        cloth(c, [a, d], m, (0, 0, 1))
    cloth(c, [[(*p, z + out) for p in outer], [(*p, z) for p in outer]], pair[0], np.stack([[(*(p - (0, spring)), 0) for p in outer]] * 2))
    cloth(c, [[(*p, z + out) for p in curve], [(*p, z - 0.1) for p in curve]], pair[0], np.stack([[(*((0, spring) - p), 0) for p in curve]] * 2))
    steps = np.linspace(foot, spring, 5)
    for sx in (-1, 1):
        for i in range(4):
            wide = thick * (1.25 if i % 2 else 1.0)
            c.block((wide, steps[i + 1] - steps[i] - 0.03, out + 0.5), pair[i % 2], 0.05, 0.0, (sx * (half + wide / 2), (steps[i] + steps[i + 1]) / 2, z + out / 2 - 0.05))
    c.block((thick * 1.05, thick * 1.7, 0.6), pair[0], 0.08, 0, (0, spring + rise + thick * 0.5, z + out * 0.8))


def castle(c, b, s, out, wing=5.5, top=8.9):
    o, basis = frame(s, out)
    rail = float(o[1])
    half, spring, rise, keen = 2.35, 2.35, 3.35, 0.5
    lows = {}
    for sx in (-1, 1):
        spots = [o + basis @ np.array([sx * x, 0, z]) for x in (3.2, 4.4, 5.6, 6.8) for z in (-1.4, 0, 1.4)]
        lows[sx] = min(b.terrain.height(p[0], p[2]) for p in spots) - rail
    with c.at(o, basis=basis):
        curve, full = hole(c, half, spring, rise, keen, 1.0, -1.4)
        for z, way in ((1.0, 1), (-1.4, -1)):
            x, y = curve[:, 0], curve[:, 1]
            grid = np.stack([np.stack([x, y + (top - y) * t, np.full_like(x, z)], 1) for t in (0, 0.5, 1)])
            cloth(c, grid, WALL, (0, 0, way))
            for sx in (-1, 1):
                xs = np.linspace(half, wing, 4) * sx
                ys = np.linspace(lows[sx] - 1, top, 7)
                grid = np.array([[(u, v, z) for u in xs] for v in ys])
                cloth(c, grid, WALL, (0, 0, way))
        ring(c, half, spring, rise, keen, 1.0)
        for sx in (-1, 1):
            c.block((0.5, 0.5, 2.9), PALE, 0.06, 0, (sx * wing, top - 0.6, -0.2))
        c.block((wing * 2, 0.4, 3.0), PALE, 0.08, 0, (0, top - 0.25, -0.2))
        c.block((wing * 2 - 0.2, 0.3, 2.6), PALE, 0.06, 0, (0, top + 0.05, -0.2))
        for k in range(6):
            x = lerp(-wing + 1.6, wing - 1.6, k / 5)
            c.block((0.95, 1.0, 0.6), WALL, 0.07, 0, (x, top + 0.68, 0.85))
        with c.at((0, spring + rise + 1.75, 1.28)):
            turned_disc(c, 0.92)
        for sx in (-1, 1):
            c.beam((sx * 3.55, 4.15, 0.9), (sx * 3.55, 4.4, 1.95), 0.13, 0.16, NIGHT, 0.02)
            lantern(c, (sx * 3.55, 3.1, 1.85), 1.25)
    for sx in (-1, 1):
        at = o + basis @ np.array([sx * (wing + 0.35), 0, -0.2])
        low = rail + lows[sx]
        face = basis[:, 2]
        looks = [(rail + 5.6, face, 0.7, 1.7), (rail + 0.8, face, 0.6, 1.4)] + ([(rail - 5.0, face, 0.6, 1.4)] if lows[sx] < -7 else [])
        tower(c, at, 1.35, low, rail + top + 1.6, 5.8, math.atan2(basis[2, 0] * sx, basis[0, 0] * sx), looks=looks)
        b.collider('cylinder', (at[0], (low + rail + top) / 2, at[2]), radius=1.45, height=rail + top - low)
        b.lamp(o + basis @ np.array([sx * 3.5, 3.4, 2.3]), AMBER, 70, 0.25)
        b.lamp(o + basis @ np.array([sx * 4.4, 8.0, 3.6]), AMBER, 50, 0.3)
        b.collider('box', o + basis @ np.array([sx * (half + wing) / 2, (top + lows[sx]) / 2, -0.2]), half=((wing - half) / 2, (top - lows[sx]) / 2, 1.15), yaw=math.atan2(basis[0, 2], basis[2, 2]))
    b.collider('box', o + basis @ np.array([0, (top + 5.6) / 2 + 0.1, -0.2]), half=(half, (top - 5.6) / 2, 1.15), yaw=math.atan2(basis[0, 2], basis[2, 2]))


def turned_disc(c, r):
    with c.at((0, 0, 0), pitch=math.pi / 2):
        turned(c, [(r, -0.05), (r, 0.12), (r * 0.86, 0.16)], GOLD, 14)
        turned(c, [(r * 0.87, 0.1), (r * 0.02, 0.11)], NIGHT, 14)
    star(c, r * 0.7, 'glow_star', (0, 0, 0.17), None, 0.08)


def lining(c, b):
    s = np.linspace(IN - 0.6, OUT_ + 0.4, 15)
    curve = pointed(HALF, RISE, 0.42, 6) + np.array([0, SPRING_Y])
    full = np.concatenate([[(-HALF, -0.6), (-HALF, 1.2)], curve, [(HALF, 1.2), (HALF, -0.6)]])
    grid = np.stack([LINE.at(s, x, y) for x, y in full])
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(full, axis=0).T))]
    want = LINE.at(s, 0, 2.6)[None] - grid
    cloth(c, grid, MILD, want, uv=np.stack(np.meshgrid(s, run), 2), dark=0.15)
    for k, q in enumerate(np.arange(IN + 3.4, OUT_ - 1, 5.6)):
        o, basis = frame(float(q), 1)
        with c.at(o, basis=basis):
            inner = pointed(HALF - 0.2, RISE - 0.16, 0.42, 6) + np.array([0, SPRING_Y])
            path = np.concatenate([[(-HALF + 0.2, -0.3)], inner, [(HALF - 0.2, -0.3)]])
            for z, way in ((0.3, 1), (-0.3, -1)):
                outer = np.concatenate([[(-HALF - 0.05, -0.3)], pointed(HALF + 0.05, RISE + 0.05, 0.42, 6) + np.array([0, SPRING_Y]), [(HALF + 0.05, -0.3)]])
                cloth(c, [[(*p, z) for p in path], [(*p, z) for p in outer]], PALE, (0, 0, way))
            band = np.stack([[(*p, z) for p in path] for z in (0.3, -0.3)])
            middle = np.array([0, 2.6, 0]) - band
            middle[..., 2] = 0
            cloth(c, band, PALE, middle)
            side = -1 if k % 2 else 1
            lantern(c, (side * (HALF - 0.42), 2.75, 0), 0.75, NIGHT, 'bulb_blue')
            c.beam((side * (HALF - 0.1), 2.68, 0), (side * (HALF - 0.6), 2.72, 0), 0.1, 0.1, NIGHT, 0.02)
        b.lamp(LINE.at(q, side * (HALF - 0.75), 3.0), '#7aa8ff', 46, 0.2)


def roof(u):
    return 7.7 - 0.045 * u * u - max(0.0, abs(u) - 3.8) * 1.15


def mound(c, b):
    uncut = np.load(os.path.join(OUT, 'uncut.npy'), mmap_mode='r')
    us = np.array([-15, -12, -9.5, -7.6, -6, -4.6, -3.2, -1.6, 0, 1.6, 3.2, 4.6, 6, 7.6, 9.5, 12, 15.0])
    ss = np.linspace(IN, OUT_, 19)

    def high(s, u, far=True):
        p = LINE.at(s, u)
        rail = float(LINE.high(s))
        wild = float(b.terrain._sample(uncut, p[0], p[2])) - rail
        n = noise.fractal(Vector((p[0] / 4.6, p[2] / 4.6, 3.7)), 1.0, 2.0, 3) * 0.5
        cover = roof(u) + n
        k = float(smoothstep(15.2, 9.5, abs(u))) if far else 1
        body = max(wild + 0.12, cover) + 0.3 * math.exp(-abs(wild - cover))
        return p[0], rail + lerp(wild - 0.8, body, k), p[2]
    top = [[high(s, u) for u in us] for s in ss]

    def face(s, out):
        rows = []
        rail = float(LINE.high(s))
        for t in np.linspace(0, 1, 7):
            row = []
            for u in us:
                x, y, z = high(s, u)
                p = LINE.at(s + out * 1.2, u)
                low = min(b.terrain.height(p[0], p[2]), b.terrain.height(x, z)) - 0.9
                if abs(u) < 3.0:
                    low = rail + SPRING_Y + 0.4 + RISE * math.sqrt(max(0, 1 - (u / 3.05) ** 2))
                q = LINE.at(s + out * 1.7 * (1 - t) ** 1.3 * float(smoothstep(2.9, 6, abs(u))), u)
                row.append((q[0], lerp(min(low, y - 0.3), y, t), q[2]))
            rows.append(row)
        return rows
    grid = np.array(face(IN, -1) + top[1:-1] + face(OUT_, 1)[::-1])
    keep = [[True] * (len(us) - 1) for _ in range(len(grid) - 1)]
    mids = np.diff(us) / 2 + us[:-1]
    del mids
    c.sheet(grid, 'cliff', keep=keep)
    points, faces = [], []
    n = len(us)
    rows = [top[i] for i in range(0, len(ss), 3)]
    for row in rows:
        for p in row:
            points += [round(float(v), 3) for v in p]
    for i in range(len(rows) - 1):
        for j in range(n - 1):
            q = i * n + j
            faces += [q, q + 1, q + n + 1, q, q + n + 1, q + n]
    b.data['colliders'].append({'shape': 'mesh', 'points': points, 'indices': faces, 'surface': 'grass'})
    for side in (-1, 1):
        for a, z in zip(np.linspace(IN - 0.5, OUT_ + 0.3, 7)[:-1], np.linspace(IN - 0.5, OUT_ + 0.3, 7)[1:]):
            mid = (a + z) / 2
            b.collider('box', LINE.at(mid, side * (HALF + 0.45), 2.0), half=(0.45, 2.6, (z - a) / 2 + 0.2), yaw=LINE.yaw(mid))


def mask(c, inner, outer, m, zs, ts, back, extra=1.0):
    inner, outer = np.asarray(inner, float), np.asarray(outer, float)
    rows = [np.concatenate([inner + (outer - inner) * t, np.full((len(inner), 1), z)], 1) for t, z in zip(ts, zs)]
    mid = outer.mean(0)
    for z, k in back:
        rows.append(np.concatenate([mid + (outer - mid) * k, np.full((len(inner), 1), z)], 1))
    grid = np.stack(rows)
    want = np.zeros_like(grid)
    want[:len(ts), :, 2] = 1
    want[len(ts):, :, :2] = grid[len(ts):, :, :2] - mid
    cloth(c, grid, m, want)
    return grid


def rim(half, spring, rise, keen, n, foot):
    curve = pointed(half, rise, keen, n) + np.array([0, spring])
    return np.concatenate([[(-half, foot), (-half, lerp(foot, spring, 0.5))], curve, [(half, lerp(foot, spring, 0.5)), (half, foot)]])


def shape_of(n, points):
    p = np.asarray(points, float)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    t = np.linspace(0, d[-1], n)
    return np.stack([np.interp(t, d, p[:, k]) for k in (0, 1)], 1)


def feather(c, x, y, z, size, turn, m, lean=0.35):
    with c.at((x, y, z), roll=turn):
        with c.at(pitch=-lean):
            c.slab(feather_shape(size), 0.2 * size, m, 0.05 * size, back=False)


def owl(c, b):
    o, basis = frame(IN, -1)
    foot = -3.6
    with c.at(o, basis=basis):
        inner = rim(HALF, SPRING_Y, RISE, 0.42, 8, foot)
        outline_ = [(-6.6, foot), (-6.9, 1.5), (-7.0, 5.0), (-6.7, 8.4), (-6.2, 11.0), (-5.9, 13.6), (-4.6, 13.0), (-3.2, 12.75), (0, 12.9), (3.2, 12.75), (4.6, 13.0), (5.9, 13.6), (6.2, 11.0), (6.7, 8.4), (7.0, 5.0), (6.9, 1.5), (6.6, foot)]
        outer = shape_of(len(inner), outline_)
        mask(c, inner, outer, MILD, (0.5, 1.15, 1.5, 1.3, 0.75, -0.5), (0, 0.1, 0.3, 0.62, 0.88, 1.0), ((-3.2, 1.0), (-7.5, 0.86)))
        hole(c, HALF, SPRING_Y, RISE, 0.42, 0.55, -1.2, MILD, n=8)
        ring(c, HALF, SPRING_Y, RISE, 0.42, 0.95, 0.8, 8, 0.35, foot=-0.6)
        for sx in (-1, 1):
            ex, ey = sx * 3.05, 9.35
            for k in range(15):
                a = TAU * k / 15 + 0.1
                r = 2.45
                feather(c, ex + math.cos(a) * r, ey + math.sin(a) * r, 1.55, 1.12, a + math.pi / 2, PALE if k % 2 else WALL, -0.25)
            with c.at((ex, ey, 1.3), pitch=math.pi / 2):
                turned(c, [(2.15, 0), (2.15, 0.55), (1.86, 0.72), (1.72, 0.6)], GOLD, 20)
                turned(c, [(1.74, 0.5), (1.3, 0.72), (0.6, 0.86), (0.02, 0.9)], 'glow_star', 18)
                turned(c, [(0.8, 0.78), (0.7, 0.98), (0.02, 1.04)], NIGHT, 12)
            orb(c, 0.2, 'led_white', (ex + 0.32, ey + 0.36, 2.3), 6, 4)
            brow = [(sx * 0.5, 10.6, 2.2), (sx * 1.9, 11.7, 2.3), (sx * 3.6, 12.5, 2.0), (sx * 5.3, 13.6, 1.3), (sx * 6.7, 15.6, 0.4)]
            c.path_beam(brow, 0.95, 0.75, PALE, 0.16, up=(0, 0, 1), width_at=lambda t: (1.0 - 0.72 * t, 1.0 - 0.5 * t))
            for k, (x, y, s_) in enumerate(((5.0, 5.6, 1.3), (4.1, 4.5, 1.15), (5.5, 4.0, 1.25), (4.6, 2.9, 1.25), (5.7, 2.2, 1.2), (4.2, 1.4, 1.15), (5.2, 0.6, 1.2), (6.0, 6.9, 1.15), (4.4, -0.3, 1.1), (5.6, -1.1, 1.1))):
                feather(c, sx * x, y, 1.42 - 0.12 * max(0, x - 4.6), s_, 0, (WALL, PALE, MILD)[k % 3], 0.12)
            bent(c, [(sx * 5.1, 12.2, -0.6), (sx * 5.7, 13.9, -0.7), (sx * 6.5, 15.4, -0.9), (sx * 7.6, 16.4, -1.1)], [1.35, 1.0, 0.55, 0.08], HAT, 7)
        beak = [(0, 9.9, 1.6), (0, 8.9, 2.5), (0, 7.8, 3.0), (0, 6.7, 2.95), (0, 5.85, 2.5)]
        c.path_beam(beak, 2.3, 1.5, GOLD, 0.45, up=(0, 0, 1), width_at=lambda t: (1.0 - 0.9 * t ** 1.5, 1.0 - 0.75 * t))
        for k in range(5):
            feather(c, (k - 2) * 0.95, 12.35 - abs(k - 2) * 0.1, 1.45, 1.15, 0, PALE if k % 2 else WALL, 0.15)
        for sx in (-1, 1):
            lantern(c, (sx * 3.75, 2.6, 1.95), 1.3)
            c.beam((sx * 3.75, 3.95, 1.3), (sx * 3.75, 3.95, 2.1), 0.14, 0.14, NIGHT, 0.02)
    for sx in (-1, 1):
        b.lamp(o + basis @ np.array([sx * 3.4, 3.2, 3.0]), AMBER, 80, 0.3)
        b.lamp(o + basis @ np.array([sx * 3.0, 9.4, 5.2]), '#ffc46a', 90, 0.5)
        b.collider('box', o + basis @ np.array([sx * 4.8, 4.6, -1.6]), half=(2.15, 8.3, 2.8), yaw=math.atan2(basis[0, 2], basis[2, 2]))
    b.collider('box', o + basis @ np.array([0, 9.9, -1.6]), half=(6.4, 3.0, 2.8), yaw=math.atan2(basis[0, 2], basis[2, 2]))
    b.point('perch', o + basis @ np.array([0, 13.0, -0.8]), math.atan2(-basis[0, 2], -basis[2, 2]), kind='owl')


def sleeper(c, b):
    o, basis = frame(OUT_, 1)
    foot = -1.6
    with c.at(o, basis=basis):
        inner = rim(HALF, SPRING_Y, RISE, 0.42, 8, foot)
        outer = shape_of(len(inner), [(-5.9, foot), (-6.5, 1.0), (-6.7, 3.6), (-6.4, 6.6), (-5.7, 9.0), (-4.4, 10.9), (-2.4, 12.0), (0, 12.3), (2.4, 12.0), (4.4, 10.9), (5.7, 9.0), (6.4, 6.6), (6.7, 3.6), (6.5, 1.0), (5.9, foot)])
        mask(c, inner, outer, WALL, (0.5, 1.3, 1.6, 1.35, 0.7, -0.6), (0, 0.1, 0.3, 0.62, 0.88, 1.0), ((-3.0, 1.0), (-7.0, 0.8)))
        hole(c, HALF, SPRING_Y, RISE, 0.42, 0.55, -1.2, MILD, n=8)
        lip = pointed(HALF + 0.32, RISE + 0.3, 0.3, 8) + np.array([0, SPRING_Y])
        lip = np.concatenate([[(-HALF - 0.32, -0.4), (-HALF - 0.34, 1.6)], lip, [(HALF + 0.34, 1.6), (HALF + 0.32, -0.4)]])
        c.tube([(x, y, 1.35) for x, y in lip], 0.5, PALE, 7)
        orb(c, 1.25, PALE, (0, 8.0, 2.2), 10, 7, (1.0, 0.92, 1.0))
        for sx in (-1, 1):
            orb(c, 0.62, PALE, (sx * 1.05, 7.65, 1.95), 8, 5)
            orb(c, 1.35, WALL, (sx * 4.15, 5.5, 1.2), 10, 6, (1, 0.85, 0.6))
            lid = [(sx * (2.95 + 1.35 * math.cos(a)), 9.55 - 0.72 * math.sin(a), 1.85 - 0.25 * abs(math.cos(a))) for a in np.linspace(0.05, math.pi - 0.05, 9)]
            orb(c, 1.25, PALE, (sx * 2.95, 9.6, 1.05), 10, 6, (1.12, 0.72, 0.62))
            c.tube(lid, lambda t: 0.13 + 0.05 * math.sin(math.pi * t), NIGHT, 6)
            for a in (0.75, 1.35, 1.95):
                p = np.array([sx * (2.95 + 1.38 * math.cos(a)), 9.5 - 0.76 * math.sin(a), 1.92])
                c.beam(p, p + np.array([sx * 0.22 * math.cos(a), -0.42, 0.16]), 0.12, 0.09, NIGHT, 0.02, taper=0.4)
            bent(c, [(sx * 1.5, 10.75, 1.5), (sx * 2.7, 11.25, 1.55), (sx * 4.0, 10.95, 1.2), (sx * 4.9, 10.1, 0.6)], [0.3, 0.44, 0.4, 0.12], MOSS, 7)
            for k in range(4):
                x = 0.75 + k * 0.92
                bent(c, [(sx * (x - 0.3), 6.95 - k * 0.16, 1.9), (sx * x, 6.75 - k * 0.32, 2.15), (sx * (x + 0.42), 6.05 - k * 0.5, 1.9)], [0.3, 0.4, 0.06], MOSS, 6)
        turned(c, [(3.4, 11.25), (5.3, 10.95), (5.75, 11.15), (5.75, 12.35), (4.9, 12.65)], 'cloth_white', 16, (0, 0, -1.9), squash=0.66)
        cap = [(0, 12.3, -1.9), (0.4, 14.0, -1.9), (1.7, 15.9, -1.8), (3.9, 16.9, -1.4), (6.0, 16.1, -0.6), (7.3, 14.0, 0.2)]
        bent(c, cap, [4.95, 4.1, 2.9, 1.8, 1.05, 0.4], HAT, 12, squash=0.64)
        orb(c, 0.85, 'cloth_white', (7.45, 13.3, 0.25), 9, 6)
        for k, (x, y, z, q) in enumerate(((-1.9, 13.55, 0.62, 0.7), (1.2, 14.5, 0.72, 0.6), (3.2, 15.9, 0.02, 0.55))):
            star(c, q, GOLD, (x, y, z), rotation(0, -0.45, 0.3 * k), 0.12)
        for sx in (-1, 1):
            lantern(c, (sx * 4.3, 1.9, 2.05), 1.3)
            c.beam((sx * 4.3, 3.25, 1.2), (sx * 4.3, 3.25, 2.2), 0.14, 0.14, NIGHT, 0.02)
    for sx in (-1, 1):
        b.lamp(o + basis @ np.array([sx * 4.0, 2.6, 3.2]), AMBER, 80, 0.3)
        b.lamp(o + basis @ np.array([sx * 2.6, 9.4, 5.6]), AMBER, 90, 0.5)
        b.collider('box', o + basis @ np.array([sx * 4.6, 4.8, -1.6]), half=(2.0, 7.0, 2.7), yaw=math.atan2(basis[0, 2], basis[2, 2]))
    b.collider('box', o + basis @ np.array([0, 9.9, -1.6]), half=(5.8, 2.9, 2.7), yaw=math.atan2(basis[0, 2], basis[2, 2]))
    b.point('snore', o + basis @ np.array([0, 5.2, 2.4]), math.atan2(-basis[0, 2], -basis[2, 2]))


def build(b):
    c = Clay('portais', 6)
    castle(c, b, 179.3, -1)
    castle(c, b, 256.7, 1)
    log(f'portais do castelo: {c.triangles()} triangulos')
    lining(c, b)
    owl(c, b)
    sleeper(c, b)
    log(f'com o tunel: {c.triangles()} triangulos')
    b.add(c.object(), slice=0)
    m = Clay('monte', 7)
    mound(m, b)
    b.add(m.object(), slice=0)
