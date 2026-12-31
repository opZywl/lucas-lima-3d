from trilhos_form import *

WIDE = 2.25
TOP = -0.95
LIP = 0.16
GATE = -1.4
REACH = 11.2


def spread(a, b, n):
    return [a + (b - a) * i / n for i in range(1, n)]


SPECIAL = ((GATE, dict(rise=6.0, apex=-1.5, keen=0.34)), (64.3, dict(rise=3.4, apex=-1.5, keen=0.3)), (383.0, dict(rise=2.4, apex=-1.25, keen=0.15)))


def between(piers, first, last):
    marks = [first, *piers, last]
    out = []
    for i in range(len(marks) - 1):
        a, b = marks[i][0] + marks[i][1], marks[i + 1][0] - marks[i + 1][1]
        kind = next((k for s, k in SPECIAL if abs((a + b) / 2 - s) < 1.2), dict(rise=6.0, apex=-1.8, keen=0.5))
        out.append(dict(a=a, b=b, **kind))
    return out


SLIM = 0.8
WEST_PIERS = [(-21.9, SLIM), (GATE - REACH, 1.3), (GATE + REACH, 1.3), *[(s, SLIM) for s in spread(GATE + REACH, 59.4, 5)], (59.4, SLIM), (69.2, SLIM), *[(s, SLIM) for s in spread(69.2, 176.3, 11)]]
EAST_PIERS = [*[(s, SLIM) for s in spread(259.1, 372.8, 12)], (372.8, 1.0), (393.2, 1.0), *[(s, SLIM) for s in spread(393.2, 450.5, 6)]]
RUNS = [
    dict(name='poente', piers=WEST_PIERS, first=(-31.2, SLIM), last=(176.3, SLIM), head=-44.0, tail=179.2),
    dict(name='nascente', piers=EAST_PIERS, first=(259.1, SLIM), last=(450.5, SLIM), head=256.8, tail=453.4)
]


def ground(b, s, u=0.0):
    p = LINE.at(s, u)
    return np.vectorize(b.terrain.height)(p[..., 0], p[..., 2])


def wall(c, s0, s1, low, side, m=WALL, rows=3, cols=2, top=TOP):
    s = np.linspace(s0, s1, cols)
    high = LINE.high(s) + top
    base = np.broadcast_to(np.asarray(low, float), s.shape)
    y = base + (high - base) * np.linspace(0, 1, rows)[:, None]
    ss = np.broadcast_to(s, y.shape)
    cloth(c, LINE.at(ss, side * WIDE, level=y), m, LINE.side(ss) * side, uv=np.stack([ss, y], 2))


def opening(c, span, n=5, thick=0.62):
    a, b, rise, keen = span['a'], span['b'], span['rise'], span['keen']
    mid, half = (a + b) / 2, (b - a) / 2
    spring = float(LINE.high(mid)) + span['apex'] - rise
    curve = pointed(half, rise, keen, n)
    outer = grown(curve, thick)
    s, y = mid + curve[:, 0], spring + curve[:, 1]
    so, yo = mid + outer[:, 0], spring + outer[:, 1]
    top = LINE.high(s) + TOP
    for side in (-1, 1):
        out = LINE.side(s) * side
        lines = y + (np.maximum(top, y + 0.05) - y) * np.array([0, 0.5, 1])[:, None]
        ss = np.broadcast_to(s, lines.shape)
        cloth(c, LINE.at(ss, side * WIDE, level=lines), WALL, np.broadcast_to(out, (*lines.shape, 3)), uv=np.stack([ss, lines], 2))
        face = side * (WIDE + LIP)
        near, far = LINE.at(s, face, level=y), LINE.at(so, face, level=yo)
        for k in range(2 * n):
            m = PALE if min(k, 2 * n - 1 - k) % 2 == 0 else MILD
            cloth(c, [[near[k], near[k + 1]], [far[k], far[k + 1]]], m, out[k])
        back = LINE.at(so, side * WIDE, level=yo)
        cloth(c, [far, back], PALE, np.stack([far - LINE.at(np.full_like(s, mid), face, level=spring)] * 2))
        key = LINE.at(mid, side * (WIDE + 0.12), level=spring + rise + thick * 0.45)
        c.block((0.52, thick * 1.75, thick * 1.1), PALE, 0.08, 0.0, key, frame_at(mid))
    us = np.array([-(WIDE + LIP), 0, WIDE + LIP])
    under = np.stack([LINE.at(s, u, level=y) for u in us])
    middle = LINE.at(np.full_like(s, mid), 0, level=spring)
    cloth(c, under, MILD, middle - under, uv=np.stack(np.meshgrid(np.cumsum(np.r_[0, np.hypot(np.diff(s), np.diff(y))]), us), 2))
    return spring


def frame_at(s):
    w = LINE.way(float(s))
    x = LINE.side(float(s))
    return np.stack([x, np.array([0, 1.0, 0]), -w], 1)


def plan_of(s, half, grow=0.0, nose=0.85):
    t, u = half + grow, WIDE + grow
    return [(-t, -u), (0, -u - nose), (t, -u), (t, u), (0, u + nose), (-t, u)]


def stand(s, shape, level):
    return np.array([LINE.at(s + a, u, level=level) for a, u in shape])


def pier(c, b, s, half, spring):
    around = [float(ground(b, s + a, u)) for a in (-1.4, 0, 1.4) for u in (-3.4, 0, 3.4)]
    floor, crest = min(around), max(around)
    wet = floor < MERE - 0.2
    level = MERE if wet else crest
    base = min(floor, level) - 1.0
    fat = lambda y: 0.035 * max(0.0, spring - y)
    marks = [spring + 0.6, spring - 0.35]
    drop = marks[-1] - base
    if drop < 0.4:
        base = marks[-1] - 0.4
        drop = 0.4
    steps = max(1, int(round(drop / 2.6)))
    marks += [marks[1] - drop * (i + 1) / steps for i in range(steps)]
    rings = [stand(s, plan_of(s, half, 0 if i == 0 else fat(y), 0.02 if i == 0 else 0.85), y) for i, y in enumerate(marks)]
    loop_cloth(c, rings, WALL)
    if level + 1.0 < spring:
        loop_cloth(c, [stand(s, plan_of(s, half, e), spring - y) for y, e in ((0.86, 0.02), (0.72, 0.2), (0.42, 0.2), (0.3, 0.02))], PALE)
    if level + 0.6 < spring + 0.6:
        e = fat(level)
        loop_cloth(c, [stand(s, plan_of(s, half, e + g, 1.0), level + y) for y, g in ((-1.8, 0.62), (0.24, 0.55), (0.52, 0.34))], DARK)
        loop_cloth(c, [stand(s, plan_of(s, half, e + g, 1.0), level + y) for y, g in ((0.5, 0.36), (0.62, 0.0))], MOSS)
        skirt(c, s, half, e, level, spring - 0.9)
    else:
        loop_cloth(c, [stand(s, plan_of(s, half, g, 0.22), level + y) for y, g in ((-1.8, 0.5), (0.3, 0.44), (0.56, 0.24))], DARK)
        loop_cloth(c, [stand(s, plan_of(s, half, g, 0.22), level + y) for y, g in ((0.54, 0.26), (0.66, 0.0))], MOSS)
    return dict(s=s, half=half, base=base, level=level, wet=wet, spring=spring)


def skirt(c, s, half, e, level, roof):
    if roof - level < 0.9:
        return
    shape = np.array(plan_of(s, half, e + 0.05, 0.87))
    ring = np.concatenate([shape, shape[:1]])
    at = np.linspace(0, 6, 19)
    flat = np.stack([np.interp(at, range(7), ring[:, k]) for k in (0, 1)], 1)
    r = random.Random(int(s * 10))
    tall = [min(roof - level, r.uniform(0.9, 1.5) if i % 2 else r.uniform(1.7, 2.7)) for i in range(18)]
    tall.append(tall[0])
    low = np.array([LINE.at(s + a, u, level=level + 0.5) for a, u in flat])
    high = np.array([LINE.at(s + a * 0.99, u * 0.995, level=level + t) for (a, u), t in zip(flat, tall)])
    out = low - LINE.at(s, 0, level=level + 0.5)
    cloth(c, [low, high], MOSS, np.stack([out, out]))


OUTER = [(2.2, -0.98), (2.62, -0.72), (2.62, -0.42), (2.42, -0.28), (2.42, 0.5), (2.54, 0.58), (2.54, 0.76), (2.42, 0.86), (2.0, 0.86), (1.96, 0.74), (1.96, -0.26)]


def parapet(c, s0, s1, step=2.4):
    n = max(1, int(round((s1 - s0) / step)))
    s = np.linspace(s0, s1, n + 1)
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(OUTER), axis=0).T))]
    for side in (-1, 1):
        grid = np.stack([LINE.at(s, side * u, y) for u, y in OUTER])
        out = np.stack([LINE.side(s) * side * o + np.array([0, h, 0]) for o, h in ((1, -1), (1, -1), (1, 0.4), (1, 0.5), (1, 0), (1, 0), (1, 0.6), (0.2, 1), (0, 1), (-1, 0), (-1, 0))])
        for i in range(len(OUTER) - 1):
            m = WALL if i in (3, 9) else PALE
            piece = grid[i:i + 2]
            cloth(c, piece, m, out[i:i + 2] if i not in (8,) else np.stack([np.tile([0, 1.0, 0], (len(s), 1))] * 2), uv=np.stack(np.meshgrid(s, run[i:i + 2]), 2))


def hull(s0, s1, step=2.4):
    section = [(-2.42, -1.0), (-2.42, 0.86), (-1.98, 0.86), (-1.98, -0.2), (1.98, -0.2), (1.98, 0.86), (2.42, 0.86), (2.42, -1.0)]
    n = max(1, int(round((s1 - s0) / step)))
    s = np.linspace(s0, s1, n + 1)
    p = np.stack([LINE.at(s, u, y) for u, y in section], 1)
    k = len(section)
    faces = []
    for i in range(n):
        for j in range(k):
            a, b, d, e = i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j
            faces += [a, b, d, a, d, e]
    for i in (0, n):
        o = i * k
        faces += [o, o + 1, o + 2, o, o + 2, o + 3, o, o + 3, o + 4, o, o + 4, o + 7, o + 4, o + 5, o + 6, o + 4, o + 6, o + 7]
    return {'shape': 'mesh', 'points': np.round(p.reshape(-1, 3), 3).ravel().tolist(), 'indices': faces, 'surface': 'stone'}


def solid_pier(b, one):
    s, half, base, spring = one['s'], one['half'], one['base'], one['spring']
    top = float(LINE.high(s)) - 1.0
    at = LINE.at(s, 0, level=(base + top) / 2)
    b.collider('box', at, half=(WIDE + 0.55, (top - base) / 2, half + 0.12), yaw=LINE.yaw(s))


def jamb(c, s, way, low, high):
    grid = np.array([[LINE.at(s, -WIDE, level=y), LINE.at(s, WIDE, level=y)] for y in (low, high)])
    cloth(c, grid, WALL, LINE.way(s) * way)


def crest(b, a, z):
    return max(float(ground(b, s, u)) for s in np.linspace(a, z, 6) for u in (-2.2, 0, 2.2))


def closed(c, b, s0, s1):
    n = max(2, int((s1 - s0) / 2.4) + 2)
    s = np.linspace(s0, s1, n)
    for side in (-1, 1):
        low = np.array([min(float(ground(b, q, side * u)) for u in (1.8, 2.3, 2.9)) for q in s]) - 0.7
        wall(c, s0, s1, low, side, cols=n, rows=3)


MEND = 398.4


def build(b, mend=None):
    made = []
    for run in RUNS:
        c = Clay(run['name'], 3)
        spans = between(run['piers'], run['first'], run['last'])
        springs = []
        for span in spans:
            long = span['b'] - span['a']
            if mend and abs((span['a'] + span['b']) / 2 - MEND) < 2:
                mend(b, span)
                span['timber'] = True
                springs.append(float(LINE.high((span['a'] + span['b']) / 2)) + TOP)
                continue
            top = float(LINE.high((span['a'] + span['b']) / 2)) + span['apex']
            if top - crest(b, span['a'] + long * 0.3, span['b'] - long * 0.3) < 2.3:
                closed(c, b, span['a'], span['b'])
                springs.append(None)
                continue
            springs.append(opening(c, span, 8 if long > 14 else 5, 0.95 if long > 18 and span['rise'] > 5 else 0.62))
        feet = []
        marks = [run['first'], *run['piers'], run['last']]
        for i, (s, half) in enumerate(marks):
            near = [springs[k] if 0 <= k < len(springs) else None for k in (i - 1, i)]
            alive = [y for y in near if y is not None]
            if 0 < i < len(marks) - 1:
                if not alive:
                    closed(c, b, s - half, s + half)
                    continue
                spring = min(alive)
                for side in (-1, 1):
                    wall(c, s - half, s + half, spring, side)
                one = pier(c, b, s, half, spring)
                feet.append(one)
                solid_pier(b, one)
                for y, way in zip(near, (-1, 1)):
                    if y is not None and y > spring + 0.01:
                        jamb(c, s + half * way, way, spring - 0.1, y)
        for s0, s1, edge in ((run['head'], run['first'][0] + run['first'][1], 1), (run['last'][0] - run['last'][1], run['tail'], -1)):
            closed(c, b, s0, s1)
            s = s1 if edge > 0 else s0
            low = min(float(ground(b, s + edge * e, u)) for e in (0, 0.8, 1.6) for u in (-2.4, 0, 2.4)) - 1.0
            high = float(LINE.high(s)) + TOP
            y = np.linspace(low, high, 5)
            grid = np.stack([LINE.at(np.full(3, s), np.array([-WIDE, 0, WIDE]), level=v) for v in y])
            cloth(c, grid, WALL, LINE.way(s) * edge)
            for side in (-1, 1):
                strip = np.array([[LINE.at(q, side * WIDE, level=v) for q in (s - edge * 1.2, s)] for v in y])
                cloth(c, strip, WALL, LINE.side(s) * side)
            b.collider('box', LINE.at((s0 + s1) / 2, 0, level=(low + high) / 2), half=(WIDE, (high - low) / 2, (s1 - s0) / 2), yaw=LINE.yaw((s0 + s1) / 2))
        gaps = [(q['a'], q['b']) for q in spans if q.get('timber')]
        marks = [run['head'], *[e for gap in gaps for e in gap], run['tail']]
        for s0, s1 in zip(marks[::2], marks[1::2]):
            parapet(c, s0, s1)
        b.data['colliders'].append(hull(run['head'], run['tail']))
        b.add(c.object(), slice=0)
        log(f"{run['name']}: {c.triangles()} triangulos, {len(feet)} pilares, {sum(y is not None for y in springs)} arcos")
        made.append(dict(run=run, feet=feet, spans=[(q, y) for q, y in zip(spans, springs) if y is not None and not q.get('timber')]))
    return made
