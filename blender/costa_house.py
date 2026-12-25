from costa_wood import *

DARK, PALE, WARM, SHINGLE = 'planks_dark', 'planks_weathered', 'planks_brown', 'roof_shingles'


class Roof:
    def __init__(self, half, length, eave, ridge, over=1.0, horn=1.3, belly=0.10, flare=1.45, cut=0.0):
        self.half, self.length, self.eave, self.ridge = half + over, length / 2 + over, eave, ridge
        self.horn, self.belly, self.flare, self.cut = horn, belly, flare, cut

    def point(self, s, u, side=1, lift=0.0):
        w = abs(u)
        top = self.ridge + self.horn * w ** 2.4
        low = self.eave + 0.32 * self.horn * w * w - 0.35
        x = self.half * (1 - self.belly * u * u) * s
        y = low + (top - low) * (1 - min(s, 1)) ** self.flare - max(0, s - 1) * 0.25 * self.half
        if lift:
            e = 0.02
            dy = (top - low) * ((1 - min(s, 1 - e)) ** self.flare - (1 - min(s + e, 1)) ** self.flare) / (e * self.half)
            n = math.hypot(dy, 1)
            x, y = x + lift * dy / n, y + lift / n
        return (x * side, y, u * self.length)

    def height(self, x, z=0.0):
        s = min(1, abs(x) / self.half)
        return self.point(s, z / self.length)[1]


def shingles(p, r, rows=8, segs=6, m=SHINGLE, lip=0.17, soffit=DARK):
    span = 1.0 - r.cut
    us = np.linspace(-1, 1, segs + 1)
    for side in (-1, 1):
        for i in range(rows):
            a, b = r.cut + span * i / rows, r.cut + span * (i + 1.12) / rows
            slip = [p.rng.uniform(-0.016, 0.016) for _ in us]
            high = [r.point(a, u, side, 0.03) for u in us]
            low = [r.point(min(b + q, 1.035), u, side, lip + p.rng.uniform(-0.02, 0.03)) for u, q in zip(us, slip)]
            under = [r.point(min(b + q, 1.035), u, side, 0.0) for u, q in zip(us, slip)]
            p.sheet(m, [high, low], flip=side < 0, along=1)
            p.sheet(m, [low, under], flip=side < 0, along=1)
        if soffit:
            under_ = [r.cut + (1.03 - r.cut) * q for q in (0, 0.3, 0.55, 0.75, 0.9, 1)]
            p.sheet(soffit, [[r.point(s, u, side, -0.12) for u in np.linspace(-1, 1, 4)] for s in under_], flip=side > 0, along=1)


def turfed(p, r, rows=5, segs=8, thick=0.42):
    us = np.linspace(-1, 1, segs + 1)
    span = 1.0 - r.cut
    for side in (-1, 1):
        skin = []
        for i in range(rows + 1):
            s = r.cut + span * i / rows * 1.02
            skin.append([r.point(s, u * 0.97, side, thick * (1 + p.rng.uniform(-0.28, 0.34)) * (0.75 if i == rows else 1)) for u in us])
        droop = [(x, y - thick * p.rng.uniform(0.8, 1.5), z) for x, y, z in skin[-1]]
        p.sheet('turf', skin + [droop], flip=side < 0)
        for k, turned in ((0, side > 0), (-1, side < 0)):
            edge = [row[k] for row in skin]
            base = [r.point(r.cut + span * i / rows * 1.02, us[k] * 0.97, side, -0.02) for i in range(rows + 1)]
            p.sheet('turf', [edge, base], flip=turned)
        p.sheet(DARK, [[r.point(s, u, side, 0.05) for u in np.linspace(-1, 1, 4)] for s in (0.9, 1.05)], flip=side < 0, along=1)
        p.sheet(DARK, [[r.point(r.cut + (1.05 - r.cut) * q, u, side, -0.12) for u in np.linspace(-1, 1, 4)] for q in (0, 0.3, 0.55, 0.75, 0.9, 1)], flip=side > 0, along=1)


def gable(p, r, end, w=0.24, h=0.62, reach=1.9, segs=7, m=DARK, curl=True, plain=False):
    segs, turns = (5, 4) if plain else (segs, 6)
    for side in (-1, 1):
        path, high = [], []
        for s in np.linspace(1.06, max(r.cut, 0.0), segs):
            x, y, z = r.point(s, end, side, 0.10)
            path.append((x, y, z + end * 0.10 + side * end * 0.07))
            high.append(h * (0.8 + 0.35 * s))
        if r.cut < 0.02 and reach:
            x0, y0, z0 = path[-1]
            slope = unit(np.array(path[-1]) - np.array(path[-2]))
            angle = math.atan2(slope[1], slope[0] * -side)
            size = reach / (turns - 1)
            x, y = x0, y0
            for k in range(turns if curl else 4):
                angle += (0.10 if k < turns / 2 else 0.75 if turns > 4 else 0.95) * (1 if curl else 0.5)
                x += -side * math.cos(angle) * size * (1 if k < turns / 2 else 0.55)
                y += math.sin(angle) * size * (1 if k < turns / 2 else 0.55)
                path.append((x, y, z0 + end * 0.035 * k))
                high.append(h * (1 - 0.63 * (k + 1) / turns) * (1 if k < turns - 1 else 0.6))
        p.timber(m, path, w, high, up=(0, 0, 1), turn=[math.pi / 2] * len(path))


def ridge(p, r, w=0.34, m=DARK, segs=6):
    us = np.linspace(-1.05, 1.05, segs + 1)
    path = [np.array(r.point(0, u)) + (0, 0.12, 0) for u in us]
    p.timber(m, path, w, w * 1.15)


def headed(p, a, b, w, h=None, m=DARK, plain=False):
    a, b = np.array(a, float), np.array(b, float)
    h = h or w
    d = unit(b - a)
    drop = np.array([0, 0.16 * h, 0])
    if plain:
        p.timber(m, [a - d * 0.55 * w + drop, a + d * 0.2 * w, b - d * 0.2 * w, b + d * 0.55 * w + drop], [w * 0.62, w * 1.08, w * 1.08, w * 0.62], [h * 0.55, h * 1.08, h * 1.08, h * 0.55])
        return
    path = [a - d * 0.55 * w, a - d * 0.1 * w, a + d * 0.35 * w, b - d * 0.35 * w, b + d * 0.1 * w, b + d * 0.55 * w]
    path[0] = path[0] + drop
    path[-1] = path[-1] + drop
    p.timber(m, path, [w * 0.62, w * 1.12, w, w, w * 1.12, w * 0.62], [h * 0.55, h * 1.1, h, h, h * 1.1, h * 0.55])


def profile_under(r, half, base, z, steps=7, sink=0.12):
    s_edge = half / r.half
    top = [r.point(s, z / r.length)[:2] for s in np.linspace(s_edge, max(r.cut, 0), steps)]
    right = [(x, y - sink) for x, y in top]
    left = [(-x, y) for x, y in right[::-1]]
    if r.cut < 0.02:
        left = left[1:]
    return [(half, base)] + right + left + [(-half, base)]


def trusses(p, r, half, level, end, z, lift=1.55, plain=False):
    crest = r.point(0, z / r.length)[1]
    tie = level + lift
    reach = half * 0.98
    while reach > 0.4 and r.height(reach, z) - 0.35 < tie:
        reach -= 0.1
    headed(p, (-reach, tie, z), (reach, tie, z), 0.3, 0.34, plain=plain)
    p.beam(DARK, (0, tie, z), (0, crest - 0.2, z), 0.32, 0.26, up=(0, 0, 1), caps=False)
    for side in (-1, 1):
        p.beam(DARK, (side * half * 0.80, level + 0.1, z), (side * min(reach * 0.8, half * 0.42), tie, z), 0.26, 0.24, up=(0, 0, 1), caps=False)
        p.beam(DARK, (0, tie + 0.5, z), (side * reach * 0.52, r.height(reach * 0.52, z) - 0.35, z), 0.24, 0.22, up=(0, 0, 1), caps=False)


def window(p, w=0.95, h=1.15, m='window_warm', deep=0.16, bars=True, plain=False):
    if plain:
        p.sheet(m, [[(-w / 2, 0, -0.04), (w / 2, 0, -0.04)], [(-w / 2, h, -0.04), (w / 2, h, -0.04)]], flip=True)
        for y, wide in ((-0.2, 0.62), (h, 0.5)):
            p.block(DARK, (w + wide, 0.22, 0.34), (0, y, -0.12), lids='t' if y < 0 else '')
        for side in (-1, 1):
            p.sheet(DARK, [[(side * (w / 2 + 0.2), 0, -0.14), (side * (w / 2 - 0.02), 0, -0.14)], [(side * (w / 2 + 0.2), h, -0.14), (side * (w / 2 - 0.02), h, -0.14)]], flip=side < 0)
        return
    p.sheet(m, [[(-w / 2, 0, -0.03), (w / 2, 0, -0.03)], [(-w / 2, h, -0.03), (w / 2, h, -0.03)]], flip=True)
    t = 0.17
    p.block(DARK, (w + 0.62, t, deep * 1.7), (0, -t, -deep * 0.6), lids='tb')
    p.block(DARK, (w + 0.5, t * 1.15, deep * 1.6), (0, h, -deep * 0.55), lids='tb')
    for side in (-1, 1):
        p.block(DARK, (t, h, deep * 1.3), (side * (w + t) / 2, 0, -deep * 0.5), lids='')
    if bars:
        p.block(DARK, (0.07, h, 0.07), (0, 0, -0.06), lids='')
        p.block(DARK, (w, 0.07, 0.07), (0, h * 0.52, -0.06), lids='')


def door(p, w=1.35, h=2.3, m=WARM, plain=False):
    arch = [(-w / 2, 0), (-w / 2, h * 0.72), (-w * 0.32, h * 0.92), (0, h), (w * 0.32, h * 0.92), (w / 2, h * 0.72), (w / 2, 0)]
    p.wall(m, arch, -0.08)
    path = [(x * 1.13, y * (1.03 if y > 0 else 1), -0.12) for x, y in arch]
    p.timber(DARK, path, 0.26, 0.26, up=(0, 0, 1))
    for y in () if plain else (0.45, 1.35):
        p.block('metal_black', (w * 0.82, 0.10, 0.05), (0, y, -0.11), lids='')
    p.block('stone_wall', (w + 0.7, 0.28, 0.9), (0, -0.26, -0.55), taper=0.94, lids='t')


def chimney(p, x, z, top, base=0.0, w=1.15, plain=False):
    h = top - base
    p.block('stone_wall', (w, h, w), (x, base, z), taper=0.8, cells=1 if plain else 2, lids='')
    p.block('stone_wall', (w * 1.05, 0.26, w * 1.05), (x, top, z), taper=0.92, lids='tb')
    for sx, sz in () if plain else ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        p.block('stone_wall', (0.22, 0.32, 0.22), (x + sx * w * 0.34, top + 0.26, z + sz * w * 0.34), lids='')
    if plain:
        p.block(DARK, (w * 0.5, 0.32, w * 0.5), (x, top + 0.26, z), lids='')
    p.block('stone_wall', (w * 1.0, 0.14, w * 1.0), (x, top + 0.56, z), taper=0.86, lids='tb')
    return p.world((x, top + 0.9, z))


class House:
    def __init__(self):
        self.smoke, self.lamps, self.doors = [], [], []


def seen(p, side):
    toward = getattr(p, 'toward', None)
    if toward is None:
        return True
    n = p.frame[0] @ np.array(side, float)
    return float(n @ toward) / max(float(np.linalg.norm(n)), 1e-6) > -0.3


def hut(p, w=6.4, l=8.0, wall=2.7, rise=5.2, cover='shingle', base=0.7, horn=1.3, skin='log_wall', smoke=True, windows=2, depth=3.0, porch=False, reach=1.9, rows=7, plain=False, over=1.05):
    out = House()
    half, long_ = w / 2, l / 2
    r = Roof(half, l, base + wall, base + wall + rise, over=over, horn=horn)
    if base:
        p.block('stone_wall', (w + 0.7, base + depth, l + 0.7), (0, -depth, 0), taper=0.93, cells=1 if plain else 2, lids='t')
    for side in (-1, 1):
        top = r.height(half) - 0.02
        rowsof = [[(side * half, y, z) for z in np.linspace(-long_, long_, 2 if plain else 3)] for y in (base, base + wall * 0.5, top)]
        p.sheet(skin, rowsof, flip=side > 0, along=1)
    for end in (-1, 1):
        p.wall(skin, profile_under(r, half, base, long_ * end, 5 if plain else 7), end * long_, back=end > 0)
        for x in (-half, half):
            p.beam(DARK, (x, base - 0.2, end * long_), (x * 1.045, r.height(half) + 0.12, end * long_ * 1.02), 0.46, taper=0.94, caps=False)
        level = base + wall
        headed(p, (-half - 0.75, level, end * (long_ + 0.12)), (half + 0.75, level, end * (long_ + 0.12)), 0.42, 0.46, plain=plain)
        if not plain or seen(p, (0, 0, end)):
            trusses(p, r, half, level, end, end * (long_ + 0.1), 1.55 if windows else 0.4, plain)
    for side in (-1, 1):
        headed(p, (side * (half + 0.1), base + wall * 0.97, -long_ - 0.8), (side * (half + 0.1), base + wall * 0.97, long_ + 0.8), 0.36, 0.4, plain=plain)
        if not plain or seen(p, (side, 0, 0)):
            p.beam(DARK, (side * (half + 0.06), base + 0.12, -long_ - 0.4), (side * (half + 0.06), base + 0.12, long_ + 0.4), 0.4, 0.34)
    if cover == 'turf':
        turfed(p, r, 4, 6) if plain else turfed(p, r)
    else:
        shingles(p, r, rows=min(rows, 6) if plain else rows, segs=4 if plain else 6, m={'shingle': SHINGLE, 'thatch': 'thatch'}.get(cover, cover))
    for end in (-1, 1):
        gable(p, r, end, reach=reach, plain=plain)
    ridge(p, r, segs=4 if plain else 6)
    with p.at((0, base, -long_)):
        door(p, plain=plain)
        out.doors.append(p.world((0, 0, -0.8)))
    panes = []
    if windows:
        panes += [((0, base + wall + 0.5, end * (long_ + 0.02)), 0 if end < 0 else math.pi, (0, 0, end), 0.95, 0.95) for end in (-1, 1)]
        panes.append(((0, base + 0.95, long_), math.pi, (0, 0, 1), 1.3, 1.1))
    for side in (-1, 1):
        panes += [((side * half, base + 0.95, (k - (windows - 1) / 2) * l * 0.42), -side * math.pi / 2, (side, 0, 0), 0.95, 1.15) for k in range(windows)]
    for at, turn, way, wide, tall in panes:
        if not plain or seen(p, way):
            with p.at(at, yaw=turn):
                window(p, wide, tall, plain=plain)
    if smoke:
        side = 1 if p.rng.random() < 0.5 else -1
        out.smoke.append(chimney(p, side * half * 0.52, long_ * 0.45, base + wall + rise + 1.2, base + wall * 0.6, plain=plain))
    if porch:
        for side in (-1, 1):
            p.beam(DARK, (side * half * 0.8, 0, -long_ - 1.7), (side * half * 0.8, base + wall + 0.3, -long_ - 1.5), 0.34, caps=False)
    out.roof = r
    return out


def hall(p, w=11.0, l=18.0, wall=3.2, base=1.0, cover='shingle', depth=4.0, horn=1.9, plain=False, skin='log_wall', porch=True):
    out = House()
    half, long_ = w / 2, l / 2
    p.block('stone_wall', (w + 1.0, base + depth, l + 1.0), (0, -depth, 0), taper=0.94, cells=1 if plain else 2, lids='t')
    skirt = Roof(half, l, base + wall, base + wall + 6.8, over=1.35, horn=horn * 0.55, cut=0.46)
    inner = half * 0.60
    step = skirt.point(0.46, 0)[1]
    second = Roof(inner, l * 0.80, step + 1.5, step + 1.5 + 5.4, over=1.0, horn=horn)
    for side in (-1, 1):
        top = skirt.height(half)
        show = not plain or seen(p, (side, 0, 0))
        p.sheet(skin, [[(side * half, y, z) for z in np.linspace(-long_, long_, 3 if plain else 5)] for y in (base, base + wall * 0.5, top)], flip=side > 0)
        p.sheet(WARM, [[(side * inner, y, z) for z in np.linspace(-long_ * 0.8, long_ * 0.8, 3)] for y in (step - 1.0, second.height(inner))], flip=side > 0)
        for z in np.linspace(-long_, long_, 6) if show else (-long_, long_):
            p.beam(DARK, (side * (half + 0.05), base - 0.3, z), (side * (half + 0.16), top - 0.22, z), 0.5, taper=0.92, caps=False)
        for z in np.linspace(-long_ * 0.72, long_ * 0.72, 5) if show else ():
            with p.at((side * inner, step + 0.35, z), yaw=-side * math.pi / 2):
                window(p, 0.95, 0.85, bars=False, plain=plain)
        for z in np.linspace(-long_ * 0.62, long_ * 0.62, 4) if show else ():
            with p.at((side * half, base + 1.05, z), yaw=-side * math.pi / 2):
                window(p, 1.05, 1.35, plain=plain)
        headed(p, (side * (half + 0.12), base + wall, -long_ - 1.0), (side * (half + 0.12), base + wall, long_ + 1.0), 0.46, 0.5, plain=plain)
    for end in (-1, 1):
        show = not plain or seen(p, (0, 0, end))
        crown = skirt.point(0.46, end * long_ / skirt.length)
        shape = [(half, base)] + [(x, y - 0.12) for x, y in (skirt.point(s, end * long_ / skirt.length)[:2] for s in np.linspace(half / skirt.half, 0.46, 5))]
        p.wall(skin, shape + [(-x, y) for x, y in shape[::-1]], end * long_, back=end > 0)
        z2 = end * long_ * 0.8
        p.wall(WARM, profile_under(second, inner, step - 1.0, z2), z2, back=end > 0)
        p.sheet(SHINGLE, [[(-crown[0], crown[1] + 0.05, end * skirt.length), (crown[0], crown[1] + 0.05, end * skirt.length)], [(-crown[0], crown[1] + 1.1, z2), (crown[0], crown[1] + 1.1, z2)]], flip=end < 0)
        headed(p, (-half - 0.9, base + wall, end * (long_ + 0.15)), (half + 0.9, base + wall, end * (long_ + 0.15)), 0.52, 0.56, plain=plain)
        headed(p, (-inner - 0.8, step + 1.45, z2 + end * 0.14), (inner + 0.8, step + 1.45, z2 + end * 0.14), 0.42, 0.46, plain=plain)
        if show:
            trusses(p, second, inner, step + 1.45, end, z2 + end * 0.12, 2.5, plain)
        for side in (-1, 1):
            for x in (half, half * 0.36):
                p.beam(DARK, (side * x, base - 0.3, end * (long_ + 0.08)), (side * x, base + wall + 0.2, end * (long_ + 0.08)), 0.5, caps=False)
        if show:
            with p.at((0, step + 2.0, end * (long_ * 0.8 + 0.02)), yaw=0 if end < 0 else math.pi):
                window(p, 1.2, 1.75, plain=plain)
    if cover == 'turf':
        turfed(p, skirt, 3, 6)
    else:
        shingles(p, skirt, rows=4 if plain else 5, segs=6 if plain else 8)
    shingles(p, second, rows=6 if plain else 7, segs=6 if plain else 8)
    for end in (-1, 1):
        gable(p, skirt, end, h=0.7, reach=0, plain=plain)
        gable(p, second, end, h=0.78, w=0.32, reach=3.1)
    ridge(p, second, 0.42)
    with p.at((0, base, -long_), scale=(1.5, 1.35, 1)):
        door(p, 1.6, 2.5, plain=plain)
    if porch:
        gate = Roof(2.3, 3.4, base + 4.0, base + 6.4, over=0.7, horn=0.7)
        with p.at((0, 0, -long_ - 1.6)):
            for side in (-1, 1):
                p.beam(DARK, (side * 2.3, base - 0.4, -1.5), (side * 2.45, base + 4.3, -1.6), 0.5, taper=0.9, caps=False)
                headed(p, (side * 2.4, base + 4.0, -2.4), (side * 2.4, base + 4.0, 1.7), 0.36, 0.42, plain=plain)
            headed(p, (-3.1, base + 4.0, -1.7), (3.1, base + 4.0, -1.7), 0.42, 0.46, plain=plain)
            shingles(p, gate, rows=4, segs=2)
            gable(p, gate, -1, h=0.5, w=0.24, reach=1.7, plain=plain)
            for k in range(3):
                p.block('stone_wall', (5.2 + 0.7 * k, 0.34 + (2.0 if k == 2 else 0), 0.7), (0, base - 0.34 * (k + 1) - (2.0 if k == 2 else 0), -1.7 - 0.6 * k), lids='t')
    out.doors.append(p.world((0, base, -long_ - 4.2)))
    out.smoke.append(chimney(p, half * 0.30, long_ * 0.35, second.ridge + 1.3, step, 1.5, plain=plain))
    out.roof = second
    out.skirt = skirt
    return out


def cone_roof(p, radius, low, high, sides=8, rows=6, m=SHINGLE, flare=1.5, tip=1.6):
    angles = np.linspace(0, 2 * math.pi, sides, endpoint=False) + math.pi / sides
    radius_at = lambda s: radius * s
    level = lambda s: low + (high - low) * (1 - s) ** flare
    for i in range(rows):
        a, b = i / rows, min(1.02, (i + 1.15) / rows)
        lip = 0.16
        top = [(radius_at(a) * math.cos(t), level(a) + 0.02, radius_at(a) * math.sin(t)) for t in angles]
        out = [(radius_at(b) * math.cos(t) * 1.01, level(min(b, 1)) + lip + p.rng.uniform(-0.03, 0.03), radius_at(b) * math.sin(t) * 1.01) for t in angles]
        under = [(x, y - lip, z) for x, y, z in out]
        p.sheet(m, [top, out], loop=True, flip=True)
        p.sheet(m, [out, under], loop=True, flip=True)
    p.sheet(DARK, [[(radius_at(q) * math.cos(t), level(q) - 0.1, radius_at(q) * math.sin(t)) for t in angles] for q in (0.05, 0.6, 0.85, 1)], loop=True)
    p.beam(DARK, (0, high - 0.3, 0), (0, high + tip, 0), 0.34, taper=0.35)


def tower(p, h=11.0, foot=4.6, head=3.4, depth=3.0, sides=8, cabin=2.7, bell=True, plain=False):
    out = House()
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for sx, sz in corners:
        p.beam(DARK, (sx * foot / 2, -depth, sz * foot / 2), (sx * head / 2, h + 0.4, sz * head / 2), 0.55, taper=0.85)
        p.block('stone_wall', (1.1, 0.8, 1.1), (sx * foot / 2, -0.5, sz * foot / 2), taper=0.85, lids='t')
    levels = [0.8, h * 0.5, h * 0.93]
    ring = lambda y: foot / 2 + (head - foot) / 2 * (y / h)
    for y0, y1 in zip(levels, levels[1:]):
        for k in range(4):
            a, b = corners[k], corners[(k + 1) % 4]
            r0, r1 = ring(y0), ring(y1)
            p.beam(DARK, (a[0] * r0, y0, a[1] * r0), (b[0] * r1, y1, b[1] * r1), 0.26, 0.2, caps=False)
            p.beam(DARK, (b[0] * r0, y0, b[1] * r0), (a[0] * r1, y1, a[1] * r1), 0.26, 0.2, caps=False)
            headed(p, np.array((a[0] * r1, y1, a[1] * r1)) * (1.15, 1, 1.15), np.array((b[0] * r1, y1, b[1] * r1)) * (1.15, 1, 1.15), 0.32, plain=plain)
    deck = head / 2 + 1.15
    p.block(PALE, (deck * 2, 0.24, deck * 2), (0, h, 0), lids='tb')
    for k in range(4):
        a, b = np.array(corners[k]), np.array(corners[(k + 1) % 4])
        for f in (0.0, 0.5):
            q = a + (b - a) * f
            p.beam(DARK, (q[0] * deck * 0.95, h - 0.2, q[1] * deck * 0.95), (q[0] * deck * 1.02, h + 1.2, q[1] * deck * 1.02), 0.22, caps=not plain)
        p.beam(DARK, (a[0] * deck, h + 1.08, a[1] * deck), (b[0] * deck, h + 1.08, b[1] * deck), 0.18, 0.16, caps=False)
        p.beam(DARK, (a[0] * deck, h + 0.62, a[1] * deck), (b[0] * deck, h + 0.62, b[1] * deck), 0.13, 0.12, caps=False)
        q = a * head * 0.42
        p.beam(DARK, (q[0], h + 0.2, q[1]), (q[0] * 1.06, h + cabin + 0.4, q[1] * 1.06), 0.32, caps=False)
    with p.at((0, h + cabin, 0), yaw=math.pi / 8):
        cone_roof(p, deck * 1.32, 0.0, 4.4, sides, 5)
    if bell:
        p.lathe(WARM if plain else 'metal_gold', [(0.02, h + cabin - 0.35), (0.22, h + cabin - 0.42), (0.3, h + cabin - 0.85), (0.46, h + cabin - 1.12)], 10)
    out.lamps.append(p.world((deck * 0.9, h + 1.5, deck * 0.9)))
    out.top = p.world((0, h + cabin + 4.4 + 1.5, 0))
    return out


def mill(p, h=9.5, foot=3.6, head=2.4, depth=3.0):
    out = House()
    p.lathe('stone_wall', [(foot * 1.12, -depth), (foot * 1.06, 0.6), (foot, 1.6)], 10, 0.02)
    p.lathe(PALE, [(foot, 1.6), (foot * 0.86, h * 0.5), (head * 1.04, h * 0.86), (head, h)], 10)
    for y, r in ((1.7, foot * 1.03), (h * 0.5, foot * 0.89), (h, head * 1.06)):
        ring = [(r * math.cos(a), y, r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 11)]
        p.timber(DARK, ring, 0.3, 0.34, caps=False)
    for a in np.linspace(0, 2 * math.pi, 5, endpoint=False) + 0.3:
        c, s = math.cos(a), math.sin(a)
        p.beam(DARK, (c * foot * 1.02, 1.4, s * foot * 1.02), (c * head * 1.02, h + 0.1, s * head * 1.02), 0.3, 0.24, up=(c, 0, s), caps=False)
    with p.at((0, h, 0), yaw=math.pi / 10):
        cone_roof(p, head * 1.62, 0.1, 5.2, 10, 6)
    with p.at((0, 0.35, -foot * 1.02), pitch=0.10):
        door(p)
    for a, y in ((0.9, h * 0.42), (-1.0, h * 0.55), (2.6, h * 0.5)):
        r = foot + (head - foot) * (y / h) ** 0.9 + 0.05
        with p.at((-math.sin(a) * r, y, -math.cos(a) * r), yaw=a, pitch=0.12):
            window(p, 0.8, 1.0)
    p.beam(DARK, (0, h - 0.7, -head * 0.5), (0, h - 0.4, -head - 1.35), 0.5, soft=0.5)
    out.axle = p.world((0, h - 0.4, -head - 1.45))
    out.top = p.world((0, h + 6.5, 0))
    return out


def sails(p, blades=6, reach=5.6, cloth='canvas'):
    p.tube(DARK, [(0, 0, 0.7), (0, 0, -0.45)], [0.42, 0.34], 8, True)
    for k in range(blades):
        with p.at(roll=2 * math.pi * k / blades):
            p.beam(DARK, (0, 0, -0.1), (0, reach, -0.1), 0.22, 0.2, taper=0.55)
            rows = []
            for t in np.linspace(0.22, 0.97, 4):
                y, deep = reach * t, 0.42 * math.sin(math.pi * t)
                rows.append([(0.05, y, -0.12), (0.75 + 0.35 * t, y - 0.1, -0.12 - deep * 0.6), (1.35 + 0.35 * t, y - 0.3, 0.12)])
            p.sheet(cloth, rows, flip=True)
            p.sheet(cloth, [[(x, y, z + 0.02) for x, y, z in r] for r in rows])
            p.beam(DARK, (0, reach * 0.95, -0.1), (1.7, reach * 0.9, 0.14), 0.1, caps=False)
