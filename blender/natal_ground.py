from natal_life import *
import natal_plan as plan

PAVE = 'cobble'


def drape(v, xz, lift=0.0):
    xz = np.asarray(xz, float)
    y = v.terrain.height(xz[..., 0].ravel(), xz[..., 1].ravel()).reshape(xz.shape[:-1])
    return np.stack([xz[..., 0], y + lift, xz[..., 1]], -1)


def ribbon_ground(v, c, points, half, m, lift, seed=1, step=1.6, cols=5, rough=0.16, cap=0.0):
    p = plan.spline([(x, z) for x, z in points], step) if len(points) > 2 else np.linspace(points[0], points[1], max(2, int(math.dist(*points[:2]) / step) + 1))
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    wob = Wobble(seed)
    if cap:
        along = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        round_ = np.sort(np.concatenate([cap * (1 - np.cos(np.linspace(0.12, 1, 6) * math.pi / 2)), along[along > cap * 1.15]]))
        p = np.stack([np.interp(round_, along, p[:, i]) for i in (0, 1)], 1)
        n = np.stack([np.interp(round_, along, n[:, i]) for i in (0, 1)], 1)
        half = half * np.sqrt(1 - (1 - np.minimum(1, round_ / cap)) ** 2)
    half = np.broadcast_to(np.asarray(half, float), len(p))
    k = np.linspace(-1, 1, cols)
    rows = []
    for i, q in enumerate(p):
        edge = np.array([half[i] * (1 + rough * float(wob(i * step * 0.9, s * 3))) for s in (-1, 1)])
        off = np.where(k < 0, k * edge[0], k * edge[1])
        rows.append(q + n[i] * off[:, None])
    g = drape(v, np.array(rows), lift)
    g[:, 0, 1] -= 0.05
    g[:, -1, 1] -= 0.05
    c.sheet(g, m, (0, 1, 0))
    return p


def paving(v):
    c = Clay(300)
    a = np.linspace(0, TAU, 97)
    wob = Wobble(8)
    radii = [7.9, 9.6, 12.0, 14.6, 17.2, 19.8, 22.4, 24.6]
    grid = []
    for q, r in enumerate(radii):
        rr = r + (0.45 * wob(np.cos(a) * 5, np.sin(a) * 5) if q == len(radii) - 1 else 0)
        grid.append(np.stack([np.sin(a) * rr, np.full(97, LEVEL + 0.045 - (0.06 if q == len(radii) - 1 else 0)), HEART[1] + np.cos(a) * rr], 1))
    c.sheet(np.array(grid), PAVE, (0, 1, 0))
    ways = plan.lanes()
    way = [(0.0, -307.4), (0.0, -300.0), (2.0, -296.5), (3.8, -292.9), (5.3, -289.1), (6.4, -285.2), (7.0, -281.1), (7.1, -277.1), (6.5, -273.2), (5.4, -269.4), (4.0, -265.6), (2.3, -261.9)]
    ribbon_ground(v, c, way, 4.8, PAVE, 0.035, 3, 1.3, 7, 0.07)
    for name, seed in (('oeste', 5), ('leste', 6)):
        pts, half = ways[name]
        side = 1 if pts[0][0] > 0 else -1
        ribbon_ground(v, c, pts[:3] + [(side * 66.0, -324.9)], half + 0.25, PAVE, 0.034, seed, 2.0)
    for name, seed in (('salao', 9), ('torre', 10), ('estacao', 11), ('patio', 12)):
        pts, half = ways[name]
        ribbon_ground(v, c, pts, half + 0.2, PAVE, 0.030 if name != 'patio' else 0.024, seed, 2.0)
    v.clay(c, 'chao', floor=True, shadow=False)
    c = Clay(301)
    pts, half = ways['lago']
    ribbon_ground(v, c, pts, half + 0.2, PACKED, 0.034, 21, 2.0)
    pts, half = ways['norte']
    ribbon_ground(v, c, pts, half, PACKED, 0.03, 22, 2.0)
    pts, half = ways['boliche']
    ribbon_ground(v, c, [(8.9, -292.2)] + pts[1:], half, PACKED, 0.05, 23, 1.6, cap=2.4)
    return c


def trails(v, c, room):
    for q, name in enumerate(plan.HOUSES):
        spec, yaw = plan.HOUSES[name], plan.house_yaw(name)
        s, k = math.sin(yaw), math.cos(yaw)
        x, z = spec['at'][0] + s * 1.6, spec['at'][1] + k * 1.6
        way = [(x, z)]
        px, pz = x, z
        for _ in range(26):
            if plan.lane_gap(px, pz) < 0.4:
                break
            best = None
            for turn_ in np.linspace(-1.0, 1.0, 9):
                a = math.atan2(s, k) + turn_ if len(way) < 3 else math.atan2(way[-1][0] - way[-3][0], way[-1][1] - way[-3][1]) + turn_ * 0.7
                nx, nz = px + math.sin(a) * 1.5, pz + math.cos(a) * 1.5
                block = room.gap(nx, nz, False)
                cost = plan.lane_gap(nx, nz) + (6 if block < 0.7 else 0) + abs(turn_) * 0.3
                if best is None or cost < best[0]:
                    best = (cost, nx, nz)
            px, pz = best[1], best[2]
            way.append((px, pz))
        if len(way) > 2:
            ribbon_ground(v, c, way[::2] + ([way[-1]] if len(way) % 2 == 0 else []), 0.85, PACKED, 0.02 + q * 0.0004, 400 + q, 1.3, 3, 0.3)
    v.clay(c, 'trilhas', floor=True, shadow=False)


def edges(v, room):
    c = Clay(302)
    rng = random.Random(9)
    runs = []
    for name, (pts, half) in plan.lanes().items():
        if name == 'entrada':
            pts = [q for q in pts if q[1] > -303 and q[1] < -266]
        p = plan.spline(pts, 1.5) if len(pts) > 2 else np.linspace(pts[0], pts[1], max(2, int(math.dist(*pts[:2]) / 1.5) + 1))
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        n = np.stack([-t[:, 1], t[:, 0]], 1)
        for side in (-1, 1):
            run = []
            for q, w in zip(p, n):
                x, z = q + w * side * (half + 0.75)
                far = math.hypot(x, z + 330) > 25.6
                if far and abs(x) < 70 and plan.lane_gap(x, z, (name,)) > 0.9 and room.gap(x, z, False) > 0.55:
                    run.append((x, z))
                else:
                    runs.append(run)
                    run = []
            runs.append(run)
    run = []
    for a in np.linspace(0, TAU, 113):
        x, z = math.sin(a) * 25.5, -330 + math.cos(a) * 25.5
        if min(plan.lane_field(x, z, ring=False).item(), 9) > 0.9 and room.gap(x, z, False) > 0.4:
            run.append((x, z))
        else:
            runs.append(run)
            run = []
    runs.append(run)
    count = 0
    for run in runs:
        while len(run) >= 3:
            cut = min(len(run), rng.randint(5, 9))
            piece, run = run[:cut], run[cut + (1 if rng.random() < 0.6 else 0):]
            if len(piece) >= 3:
                bank(c, drape(v, piece), rng.uniform(1.15, 1.6), rng.uniform(0.34, 0.62), seed=rng.randrange(9999))
                count += 1
    v.clay(c, 'beiras')
    return count


def drifts(v, room):
    c = Clay(303)
    rng = random.Random(21)
    made = 0
    for _ in range(2600):
        x, z = rng.uniform(-66, 72), rng.uniform(-396, -266)
        g = room.gap(x, z)
        if g < 1.0 or g > 4.2 or v.terrain.slope(x, z) > 22:
            continue
        r = min(g * 0.95, rng.uniform(1.1, 2.6))
        mound(c, x, v.terrain.height(x, z), z, r * rng.uniform(1.0, 1.5), r * rng.uniform(0.7, 0.95), r * rng.uniform(0.2, 0.34), rng.uniform(0, TAU), 9, 2, rng.randrange(9999))
        room.take(x, z, r * 0.9)
        made += 1
        if made >= 110:
            break
    v.clay(c, 'montes')
    return made
