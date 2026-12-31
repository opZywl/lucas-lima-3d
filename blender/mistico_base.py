import natal_bake
import natal_clay
from natal_site import *

TIMBER = 'planks_brown'
INKWOOD = 'planks_dark'
PALEWOOD = 'planks_weathered'
LILAC = 'plaster_white'
BUTTER = 'plaster_warm'
ROSE = 'metal_rust'
MINT = 'asphalt'
SKY = 'concrete_dark'
TEAL = 'paint_blue'
PLUM = 'paint_red'
MOSS = 'paint_green'
INDIGO = 'rubber'
MIDNIGHT = 'matte_black'
AMBER = 'paint_yellow'
CREAM = 'paint_white'
BRASS = 'metal_gold'
IRONS = 'metal_black'
ROCKS = 'stone_wall'
BLOCKS = 'stone_blocks'
EARTH = 'bark'
LEAF = 'hedge'
STARRY = 'glow_star'
MINTY = 'glow_mint'
PINKY = 'glow_pink'
AMBERLIGHT = '#ffb95a'
MINTLIGHT = '#7fffd0'
VIOLET = '#b48cff'

natal_bake.LEAN = (0, 1, 0)
natal_bake.CASTERS = (TIMBER, INKWOOD, PALEWOOD, LILAC, BUTTER, ROSE, MINT, SKY, TEAL, PLUM, MOSS, INDIGO, MIDNIGHT, AMBER, CREAM, ROCKS, BLOCKS, EARTH, LEAF, 'roof_shingles', 'roof_planks', 'roof_clay', 'brick_red', 'cloth_red', 'cloth_green', 'cloth_blue', 'planks_red', 'planks_green', 'planks_blue', 'planks_yellow', 'concrete_light', 'concrete_floor')

LAYOUT = json.load(open(os.path.join(ROOT, 'shared', 'layout.json'), encoding='utf8'))


class Road:
    def __init__(self, name):
        road = LAYOUT['roads'][name]
        self.p = np.array([(x, z) for x, _, z in road['points']], float)
        self.half = road['width'] / 2
        self.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))]
        self.length = float(self.s[-1])

    def at(self, s):
        return np.array([np.interp(s, self.s, self.p[:, k]) for k in (0, 1)]).T

    def way(self, s):
        return unit(self.at(np.asarray(s) + 0.8) - self.at(np.asarray(s) - 0.8))

    def side(self, s, off):
        t = self.way(s)
        left = np.stack([t[..., 1], -t[..., 0]], -1)
        return self.at(s) - left * np.asarray(off)[..., None] if np.ndim(off) else self.at(s) - left * off

    def gap(self, x, z):
        a, b = self.p[:-1], self.p[1:]
        e = b - a
        t = np.clip(((np.array((x, z)) - a) * e).sum(1) / (e * e).sum(1), 0, 1)
        return float(np.linalg.norm(a + e * t[:, None] - (x, z), axis=1).min()) - self.half


ROW = Road('row')
GROVE = Road('grove')
CASTLE = Road('castle')
EAST = Road('east')
SHORE = Road('shore')
SQUARE = (260.0, -76.0)
MIRRORS = (254.0, -40.0)
NEIGHBOURS = ((180.0, -18.0, 26.0), (331.0, -82.0, 36.0), (223.0, -176.0, 18.0), (271.0, -143.0, 11.0), (252.0, -112.0, 14.0))


RUNWAY = (222.0, 292.0, -7.0, 4.0)
EVENTS = ((219.0, -11.0, 6.5), (258.0, -5.0, 10.5), (285.0, -32.0, 10.5))
RAILS = np.array(LAYOUT['rails'][0]['points'], float)[:, [0, 2]]
SPECIES = json.load(open(os.path.join(ROOT, 'shared', 'vegetation.json'), encoding='utf8'))['species']


def foreign(x, z, more=0.0):
    x0, x1, z0, z1 = RUNWAY
    return x0 - more < x < x1 + more and z0 - more < z < z1 + more or any(math.hypot(x - a, z - b) < r + more for a, b, r in NEIGHBOURS + EVENTS)


def on_track(name, x, z, scale):
    return float(np.hypot(RAILS[:, 0] - x, RAILS[:, 1] - z).min()) < 2.6 + SPECIES[name].get('crownRadius', 0.5) * scale


def facing_to(x, z, tx, tz):
    return math.atan2(tx - x, tz - z)


def crook(high, wall, belly=0.0, lean=(0.0, 0.0), twist=0.0, power=1.5, waist=None):
    def flex(p):
        y = p[..., 1]
        t = np.clip(y / high, 0, 1.4)
        k = 1 + belly * np.sin(math.pi * np.clip(y / wall, 0, 1)) ** 0.9
        if waist is not None:
            k = k * np.interp(y, waist[0], waist[1])
        a = twist * t
        x, z = p[..., 0] * k, p[..., 2] * k
        cx, sx = np.cos(a), np.sin(a)
        g = t ** power
        return np.stack([x * cx + z * sx + lean[0] * g, y, -x * sx + z * cx + lean[1] * g], -1)
    return flex


def few(r, steps=((0.03, 3), (0.06, 4), (0.11, 5), (0.2, 6), (0.5, 7), (0.7, 9), (1.05, 11), (1.6, 14), (3.2, 20))):
    return next((n for far, n in steps if r < far), 30)


def thin(p, size, tol, far=2.4):
    p = np.asarray(p, float)
    n = len(p)
    p = p.reshape(n, -1, 3)
    if n < 3:
        return np.arange(n)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=2).max(1))]
    keep, a = [0], 0
    while a < n - 1:
        best = a + 1
        for b in range(a + 2, n):
            if s[b] - s[a] > far:
                break
            k = (s[a + 1:b] - s[a]) / max(s[b] - s[a], 1e-9)
            off = np.linalg.norm(p[a + 1:b] - p[a] - (p[b] - p[a]) * k[:, None, None], axis=2).max()
            swell = 0.0 if size is None else np.abs(size[a + 1:b] - size[a] - (size[b] - size[a]) * k[:, None]).max()
            if off > tol or swell > tol:
                break
            best = b
        keep.append(best)
        a = best
    return np.array(keep)


class Clay(natal_clay.Clay):
    def tube(self, path, r, m='metal_black', n=6, caps=(True, True), out=None):
        p = np.asarray(path, float)
        r = np.broadcast_to(np.asarray(r, float), len(p)).astype(float)
        fat = float(r.max())
        keep = thin(p, r[:, None], 0.006 + 0.04 * fat)
        if len(keep) > 6 or not np.allclose(p[0], p[-1]):
            p, r = p[keep], r[keep]
        t = unit(np.vstack([p[1] - p[0], p[2:] - p[:-2], p[-1] - p[-2]]))
        ref = np.asarray(out if out is not None else (0.0, 1.0, 0.0) if abs(t[0][1]) < 0.8 else (0.0, 0.0, 1.0), float)
        side = np.empty_like(p)
        for q in range(len(p)):
            ref = unit(ref - t[q] * (ref @ t[q]))
            side[q] = ref
        n = min(n, few(fat))
        super().rail(p, r, r, m, side, caps=caps, profile=natal_clay.circle(1.0, n, math.pi / n))

    def rail(self, path, w, h, m, out=(0, 0, 1), c=0.03, caps=(True, True), skip=(), bevel=False, profile=None, cap_m=None):
        p = np.asarray(path, float)
        n = len(p)
        w, h = (np.broadcast_to(np.asarray(q, float), n).astype(float) for q in (w, h))
        o = np.broadcast_to(np.asarray(out, float), (n, 3))
        slim = float(min(w.max(), h.max()))
        if n > 2:
            keep = thin(p, np.stack([w, h], 1), 0.006 + 0.04 * slim)
            p, w, h, o = p[keep], w[keep], h[keep], o[keep]
        if profile is None and not bevel and slim < 0.24:
            profile, skip = FLAT, (3,) if 7 in skip else ()
        super().rail(p, w, h, m, o, c, caps, skip, bevel, profile, cap_m)

    def box(self, size, at=(0, 0, 0), m='planks_dark', c=0.03, yaw=0.0, pitch=0.0, roll=0.0, along='y', bottom=False, step=9.0):
        low, high = min(size), max(size)
        if low >= 0.42 and high >= 0.9:
            return super().box(size, at, m, c, yaw, pitch, roll, along, bottom, step)
        sx, sy, sz = size
        with self.at(*at, yaw, pitch, roll):
            a, b, w, h, out, caps = {
                'y': ((0, 0, 0), (0, sy, 0), sx, sz, (0, 0, 1), (bottom, True)),
                'x': ((-sx / 2, sy / 2, 0), (sx / 2, sy / 2, 0), sz, sy, (0, 1, 0), (True, True)),
                'z': ((0, sy / 2, -sz / 2), (0, sy / 2, sz / 2), sx, sy, (0, 1, 0), (True, True))
            }[along]
            super().rail(self._line(a, b, step), w, h, m, out, c, caps, profile=FLAT if low < 0.17 or high < 0.5 or c <= 0.0 else None)

    def lathe(self, profile, m='planks_dark', n=12, start=0.0, sweep=TAU, caps=(False, False)):
        pr = np.asarray(profile, float)
        if abs(sweep - TAU) < 1e-6:
            n = min(n, few(float(np.abs(pr[:, 0]).max())))
        if len(pr) > 2:
            pr = pr[thin(np.c_[pr, np.zeros(len(pr))], None, 0.004 + 0.012 * float(np.abs(pr[:, 0]).max()))]
        super().lathe(pr, m, n, start, sweep, caps)

    def loft(self, rings, m, closed=True, caps=(True, True), skip=(), along=None, facing=None, cap_m=None):
        r = np.asarray(rings, float)
        if len(r) > 2 and along is None:
            r = r[thin(r, None, min(0.012, 0.004 + 0.004 * float(np.ptp(r, axis=(0, 1)).max())), 1.5)]
        return super().loft(r, m, closed, caps, skip, along, facing, cap_m)

    def disc(self, r, at=(0, 0, 0), m='screen', n=20, out=(0, 0, 1), inner=0.0):
        super().disc(r, at, m, min(n, few(r) + 3), out, inner)

    def sheet(self, grid, m, facing, *rest, **more):
        g = np.asarray(grid, float)
        want = np.asarray(facing(g) if callable(facing) else facing, float)
        tol = min(0.01, 0.003 + 0.003 * float(np.ptp(g, axis=(0, 1)).max()))
        g = g[thin(g, None, tol, 1.3)]
        g = g[:, thin(g.transpose(1, 0, 2), None, tol, 1.3)]
        sides = np.cross(g[:-1, 1:] - g[:-1, :-1], g[1:, :-1] - g[:-1, :-1])
        votes = sides @ want
        whole, first = float(votes.sum()), float(votes[0, 0])
        sure = abs(first) > 0.1 * float(np.linalg.norm(sides[0, 0]) * np.linalg.norm(want)) > 0
        if abs(whole) > 0.15 * float(np.abs(votes).sum()) and not (sure and callable(facing)):
            way = whole
        else:
            way = first if sure else float(votes.ravel()[np.abs(votes).argmax()])
        super().sheet(g, m, (0.0, 0.0, 0.0), *rest, **more)
        if way < 0:
            self.loops[-1] = self.loops[-1].reshape(-1, 4)[:, ::-1].ravel()
            self.uv[-1] = self.uv[-1].reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)


def ball_(c, at, r, m, n=7, rows=4):
    rows = min(rows, 3 if r < 0.12 else 4 if r < 0.3 else 5 if r < 0.6 else 7 if r < 1.2 else 10)
    a = np.linspace(0.0, math.pi, rows + 1)
    with c.at(*at, yaw=c.rng.random() * TAU):
        c.lathe(np.stack([np.maximum(np.sin(a) * r, 0.002), -np.cos(a) * r], 1), m, n)


class Nook(Site):
    def __init__(self, v, name, at, yaw=0.0, seed=1, y=None, flex=None):
        super().__init__(v, name, at, yaw, seed, y)
        self.c, self.d = Clay(seed), Clay(seed + 700)
        self.flex = flex

    def bend(self, p):
        p = np.array(p, float)
        return self.flex(p) if self.flex else p

    def shadowless(self):
        return self.d

    def clear(self, radius, at=(0, 0, 0)):
        x, _, z = self.to(*at)
        self.v.data['clear'].append(rounded((x, z, radius)))

    def mown(self, half_x, half_z, at=(0, 0, 0)):
        x, _, z = self.to(*at)
        self.v.data['mown'].append(rounded((x, z, half_x, half_z, self.yaw)))


class Avesso(Village):
    def __init__(self, *args, **kw):
        super().__init__(*args, **kw)
        self.data['clear'] = []
        self.data['mown'] = []

    def _roofs(self, *_):
        return None

    def _light_scene(self, glow):
        for m in bpy.data.materials:
            for node in m.node_tree.nodes if m.use_nodes else ():
                if node.type == 'BSDF_PRINCIPLED':
                    node.inputs['Metallic'].default_value = 0
        super()._light_scene(glow)

    def _hidden(self, me, ao, start, size, vi, co, whole):
        out = super()._hidden(me, ao, start, size, vi, co, whole)
        if not whole:
            return out
        polys = [tuple(int(q) for q in vi[a:a + n]) for a, n in zip(start, size)]
        solid = [Vector(p) for p in co]
        if self.patch_:
            first = len(solid)
            solid += [w.co.copy() for w in self.patch_[0].data.vertices]
            polys += [tuple(first + int(q) for q in p.vertices) for p in self.patch_[0].data.polygons]
        tree = BVHTree.FromPolygons(solid, polys)
        ways = [Vector(w) for w in dome(16)]
        round_ = [Vector(w) for w in dome(12)] + [Vector((math.sin(a), math.cos(a), -0.05)).normalized() for a in np.arange(6) * TAU / 6]
        known = {}

        def outside(p):
            key = (round(p.x * 1.6), round(p.y * 1.6), round(p.z * 1.6))
            if key not in known:
                known[key] = any(tree.ray_cast(p, w, 26.0)[0] is None for w in round_)
            return known[key]

        def seen(at, n):
            s = n.cross(Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((1, 0, 0))).normalized()
            t = n.cross(s)
            for w in ways:
                d = s * w.x + t * w.y + n * w.z
                if tree.ray_cast(at, d, 2.6)[0] is None and outside(at + d * 2.5):
                    return True
            return False

        gone = 0
        for f in np.nonzero(~out & (np.minimum.reduceat(ao, start) < 0.9))[0]:
            face = me.polygons[int(f)]
            n, middle = face.normal, face.center
            spots_ = [middle] + [middle.lerp(solid[v], k) for k in ((0.86, 0.45) if face.area > 0.1 else (0.86,)) for v in face.vertices]
            if not any(seen(p + n * 0.006, n) for p in spots_):
                out[f] = True
                gone += 1
        log(f'mais {gone} faces que ninguem ve')
        back = []
        for f in np.nonzero(out)[0]:
            face = me.polygons[int(f)]
            if face.area < 0.04:
                continue
            n = face.normal
            if any(seen(p + n * 0.006, n) for p in grains([solid[v] for v in face.vertices])):
                out[f] = False
                back.append((face.area, face.center.copy(), n.z))
        back.sort(key=lambda q: -q[0])
        log(f'{len(back)} faces grandes devolvidas porque uma beirada aparece, {sum(q[0] for q in back):.1f} m2, {sum(q[2] > 0.7 for q in back)} de piso')
        for area, p, up in back[:60]:
            log(f'  devolvida {area:.2f} m2 em ({p.x:.1f}; {p.z:.1f}; {-p.y:.1f}) {"piso" if up > 0.7 else "lado"}')
        return out

    def carved(self, clay, name, at, yaw=0.0, **kw):
        out = Clay(1)
        out.merge(clay, frame(*at, yaw))
        self.clay(out, name, **kw)


def star_points(r, inner=0.46, points=5, spin=0.0):
    a = np.arange(points * 2) * math.pi / points + math.pi / 2 + spin
    k = np.where(np.arange(points * 2) % 2 == 0, r, r * inner)
    return np.stack([np.cos(a) * k, np.sin(a) * k], 1)


def star(c, at, r, m=STARRY, deep=0.32, yaw=0.0, pitch=0.0, roll=0.0, points=5, inner=0.5, back=True):
    with c.at(*at, yaw, pitch, roll):
        p = star_points(r, inner, points)
        n = len(p)
        ring = np.c_[p, np.zeros(n)]
        start = c.put(np.vstack([ring, [(0, 0, r * deep), (0, 0, -r * deep)]]))
        for q in range(n):
            i, j = start + q, start + (q + 1) % n
            c.ngon([i, j, start + n], [(0, 0), (r, 0), (r / 2, r)], m)
            if back and abs(pitch + math.pi / 2) > 0.01:
                c.ngon([j, i, start + n + 1], [(0, 0), (r, 0), (r / 2, r)], m)


def moon(c, at, r, m=STARRY, deep=0.16, yaw=0.0, roll=0.0, bite=0.62):
    n = 9 if r < 0.75 else 13
    a = np.linspace(-2.25, 2.25, n)
    outer = np.stack([-np.cos(a) * r, np.sin(a) * r], 1)
    tip = outer[-1]
    b = np.linspace(-1, 1, n)
    inner = np.stack([outer[0, 0] - (1 - b * b) * r * bite, b * tip[1]], 1)
    with c.at(*at, yaw, 0, roll):
        for s in (-1, 1):
            c.sheet(np.stack([np.c_[outer, np.full(n, s * deep * r * 0.4)], np.c_[(outer + inner) / 2, np.full(n, s * deep * r)], np.c_[inner, np.full(n, s * deep * r * 0.4)]]), m, (0, 0, s))
        c.sheet(np.stack([np.c_[outer, np.full(n, -deep * r * 0.4)], np.c_[outer, np.full(n, deep * r * 0.4)]]), m, lambda g: g[0, n // 2] * (1, 0, 0) + (-1e-3, 0, 0))
        c.sheet(np.stack([np.c_[inner, np.full(n, -deep * r * 0.4)], np.c_[inner, np.full(n, deep * r * 0.4)]]), m, (1, 0, 0))


def grains(corners, step=0.1):
    for q in range(1, len(corners) - 1):
        a, b, c = corners[0], corners[q], corners[q + 1]
        n = max(2, min(24, int(max((b - a).length, (c - a).length, (c - b).length) / step) + 1))
        for i in range(n):
            for j in range(n - i):
                u, w = (i + 1 / 3) / n, (j + 1 / 3) / n
                yield a + (b - a) * u + (c - a) * w


def dome(n):
    k = (np.arange(n) + 0.5) / n
    a = np.arange(n) * 2.399963
    r = np.sqrt(1 - k * k)
    return np.stack([np.cos(a) * r, np.sin(a) * r, k], 1)


def twofold(c, grid, m, facing, gap=0.012):
    g = np.asarray(grid, float)
    out = unit(np.asarray(facing, float))
    c.sheet(g, m, out)
    c.sheet(g - out * gap, m, -out)


def drape_on(v, xz, lift=0.0):
    xz = np.asarray(xz, float)
    y = v.terrain.height(xz[..., 0].ravel(), xz[..., 1].ravel()).reshape(xz.shape[:-1])
    return np.stack([xz[..., 0], y + lift, xz[..., 1]], -1)


def hose(c, path, r, m, n=6, caps=(False, False)):
    c.tube(smooth_path(path, 4), r, m, n, caps=caps)
