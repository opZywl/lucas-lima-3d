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
RAILS = np.array(LAYOUT['rails'][0]['points'], float)[:, [0, 2]]
SPECIES = json.load(open(os.path.join(ROOT, 'shared', 'vegetation.json'), encoding='utf8'))['species']


def foreign(x, z, more=0.0):
    x0, x1, z0, z1 = RUNWAY
    return x0 - more < x < x1 + more and z0 - more < z < z1 + more or any(math.hypot(x - a, z - b) < r + more for a, b, r in NEIGHBOURS)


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


class Clay(natal_clay.Clay):
    def sheet(self, grid, m, facing, *rest, **more):
        g = np.asarray(grid, float)
        want = np.asarray(facing(g) if callable(facing) else facing, float)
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

    def carved(self, clay, name, at, yaw=0.0, **kw):
        out = Clay(1)
        out.merge(clay, frame(*at, yaw))
        self.clay(out, name, **kw)


def star_points(r, inner=0.46, points=5, spin=0.0):
    a = np.arange(points * 2) * math.pi / points + math.pi / 2 + spin
    k = np.where(np.arange(points * 2) % 2 == 0, r, r * inner)
    return np.stack([np.cos(a) * k, np.sin(a) * k], 1)


def star(c, at, r, m=STARRY, deep=0.32, yaw=0.0, pitch=0.0, roll=0.0, points=5, inner=0.5):
    with c.at(*at, yaw, pitch, roll):
        p = star_points(r, inner, points)
        n = len(p)
        ring = np.c_[p, np.zeros(n)]
        start = c.put(np.vstack([ring, [(0, 0, r * deep), (0, 0, -r * deep)]]))
        for q in range(n):
            i, j = start + q, start + (q + 1) % n
            c.ngon([i, j, start + n], [(0, 0), (r, 0), (r / 2, r)], m)
            c.ngon([j, i, start + n + 1], [(0, 0), (r, 0), (r / 2, r)], m)


def moon(c, at, r, m=STARRY, deep=0.16, yaw=0.0, roll=0.0, bite=0.62):
    a = np.linspace(-2.25, 2.25, 13)
    outer = np.stack([-np.cos(a) * r, np.sin(a) * r], 1)
    tip = outer[-1]
    b = np.linspace(-1, 1, 13)
    inner = np.stack([outer[0, 0] - (1 - b * b) * r * bite, b * tip[1]], 1)
    with c.at(*at, yaw, 0, roll):
        for s in (-1, 1):
            c.sheet(np.stack([np.c_[outer, np.full(13, s * deep * r * 0.4)], np.c_[(outer + inner) / 2, np.full(13, s * deep * r)], np.c_[inner, np.full(13, s * deep * r * 0.4)]]), m, (0, 0, s))
        c.sheet(np.stack([np.c_[outer, np.full(13, -deep * r * 0.4)], np.c_[outer, np.full(13, deep * r * 0.4)]]), m, lambda g: g[0, 6] * (1, 0, 0) + (-1e-3, 0, 0))
        c.sheet(np.stack([np.c_[inner, np.full(13, -deep * r * 0.4)], np.c_[inner, np.full(13, deep * r * 0.4)]]), m, (1, 0, 0))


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
