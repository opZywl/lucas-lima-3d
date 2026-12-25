import math
import numpy as np
from costa_field import F4, Cells, Grid, blur, coarse, facets, noise, smooth
from costa_turf import Turf

PROFILES = {
    'tower': [(-0.2, 1.45), (0.0, 1.12), (0.04, 1.0), (0.14, 0.95), (0.34, 0.9), (0.55, 0.82), (0.70, 0.84), (0.82, 0.95), (0.9, 0.98), (0.945, 1.12), (1.0, 1.16), (1.3, 1.1)],
    'anvil': [(-0.2, 1.3), (0.0, 1.0), (0.05, 0.84), (0.16, 0.72), (0.32, 0.66), (0.5, 0.72), (0.68, 0.88), (0.82, 1.02), (0.9, 1.02), (0.945, 1.2), (1.0, 1.26), (1.3, 1.2)],
    'needle': [(-0.2, 1.7), (0.0, 1.3), (0.05, 1.12), (0.2, 1.0), (0.4, 0.84), (0.6, 0.68), (0.78, 0.55), (0.88, 0.5), (0.95, 0.52), (1.0, 0.5), (1.3, 0.45)],
    'club': [(-0.2, 1.5), (0.0, 1.16), (0.05, 0.98), (0.2, 0.84), (0.42, 0.7), (0.6, 0.72), (0.75, 0.92), (0.85, 1.04), (0.9, 1.0), (0.95, 1.12), (1.0, 1.1), (1.3, 1.0)],
    'mass': [(-0.2, 1.3), (0.0, 1.1), (0.05, 1.0), (0.3, 0.97), (0.6, 0.93), (0.8, 0.95), (0.9, 0.96), (0.95, 1.04), (1.0, 1.05), (1.3, 1.0)],
    'stub': [(-0.3, 1.5), (0.0, 1.15), (0.1, 1.0), (0.5, 0.92), (0.85, 0.9), (1.0, 0.95), (1.3, 0.9)]
}


def bands(rng, low, high, thin, thick):
    edges = [low]
    while edges[-1] < high:
        edges.append(edges[-1] + rng.uniform(thin, thick))
    return np.array(edges, F4)


def ogive(u, v, wide, spring, crown):
    side = np.abs(u) - wide
    arch = (np.sqrt((u / wide) ** 2 + (np.maximum(v - spring, 0) / max(crown - spring, 0.1)) ** 2) - 1) * wide
    return np.where(v < spring, side, arch)


class Sculpt:
    def __init__(self, spec, field=None):
        self.spec = spec
        self.seed = spec['seed']
        self.rng = np.random.default_rng(self.seed)
        self.dip = spec.get('dip', (0.06, -0.04))
        reach, tall = self._extent()
        base = -spec.get('deep', 9.0)
        self.g = Grid((reach[0], base, reach[2]), (reach[1], tall, reach[3]), spec.get('voxel', 0.6))
        self.beds = bands(self.rng, base - 40, tall + 40, *spec.get('beds', (2.6, 7.5)))
        self.hard = self.rng.random(len(self.beds) + 2).astype(F4)
        self.field = self.build() if field is None else field
        self.turf = Turf(self.g, self.field, spec) if spec.get('turf', True) else None

    def _extent(self):
        lo_x, hi_x, lo_z, hi_z, tall = 1e9, -1e9, 1e9, -1e9, 0
        for p in self.spec['pillars']:
            r = p['r'] * p.get('stretch', 1.0) ** 0.5 * 1.42 + 5
            lean = [a + b for a, b in zip(p.get('lean', (0, 0)), p.get('hook', (0, 0)))]
            lo_x, hi_x = min(lo_x, p['x'] - r + min(0, lean[0])), max(hi_x, p['x'] + r + max(0, lean[0]))
            lo_z, hi_z = min(lo_z, p['z'] - r + min(0, lean[1])), max(hi_z, p['z'] + r + max(0, lean[1]))
            slope = math.hypot(*p.get('tilt', (0, 0)))
            tall = max(tall, p['h'] * (1 + p.get('jag', 0) * 0.3) + slope * p['r'] * 1.3 + 5)
        return (lo_x, hi_x, lo_z, hi_z), tall

    def _strata(self, x, y, z):
        return (y + self.dip[0] * x + self.dip[1] * z + noise(x, y * 0.4, z, 34, self.seed + 3) * 1.6).astype(F4)

    def pillar(self, p, index):
        g, rng = self.g, np.random.default_rng(self.seed * 91 + index * 7)
        H, R = p['h'], p['r']
        seed = self.seed + index * 5
        t = g.y / H
        bend = np.clip(t, 0, 1.4) ** p.get('bend', 1.5)
        lean, hook, sway = p.get('lean', (0, 0)), p.get('hook', (0, 0)), p.get('sway', 0.06) * R
        tip_over = smooth(0.62, 0.98, t)
        phase = rng.uniform(0, 6.28, 2)
        px = g.x - p['x'] - lean[0] * bend - hook[0] * tip_over - sway * np.sin(t * 5.2 + phase[0])
        pz = g.z - p['z'] - lean[1] * bend - hook[1] * tip_over - sway * np.sin(t * 4.4 + phase[1])
        px, pz, y = (np.broadcast_to(q, g.n).astype(F4) for q in (px, pz, g.y))
        rough = coarse(lambda a, b, c: noise(a, b * 0.55, c, R * 0.95, seed, 2), (px, y, pz))
        curve = coarse(lambda a, b, c: noise(a + 90, b * 0.55, c - 40, R * 0.95, seed + 50, 2), (px, y, pz))
        rolling = coarse(lambda a, b, c: noise(a, b * 0.4, c, 34, self.seed + 3), (px, y, pz))
        layered = y + F4(self.dip[0]) * px + F4(self.dip[1]) * pz + rolling * F4(1.6)
        near = np.sqrt(px * px + pz * pz) < R * p.get('stretch', 1.0) ** 0.5 * 1.45 + 4
        px, pz, y, rough, curve, layered = (q[near] for q in (px, pz, y, rough, curve, layered))
        twist = p.get('twist', 0.0) * y / H
        px, pz = px * np.cos(twist) - pz * np.sin(twist), px * np.sin(twist) + pz * np.cos(twist)
        qx, qz = px + rough * F4(R * 0.09), pz + curve * F4(R * 0.09)

        edges = bands(rng, -40, H * 1.5 + 60, H * p.get('band', (0.1, 0.22))[0], H * p.get('band', (0.1, 0.22))[1])
        band = np.searchsorted(edges, layered).astype('i4')
        many = len(edges) + 2
        sides, ragged = p.get('sides', 8), p.get('ragged', 1.0)
        face = (np.arange(sides) + rng.uniform(-0.32, 0.32, sides)) * 2 * math.pi / sides + rng.uniform(0, 6.28)
        size = rng.uniform(0.86, 1.14, sides)
        calm = (0.4 + 0.6 * smooth(0.08, 0.42, np.concatenate([edges, edges[-2:]]) / H))[:, None]
        turn = face[None, :] + rng.uniform(-0.14, 0.14, (many, 1)) * ragged * calm + rng.uniform(-0.07, 0.07, (many, sides))
        grow = 1 + rng.uniform(-0.1, 0.1, (many, sides)) * ragged * calm
        shift = rng.uniform(-0.06, 0.06, (many, 2)) * R * ragged * calm
        stretch, angle = p.get('stretch', 1.0), p.get('turn', 0.0)
        support = np.sqrt(stretch * np.cos(face - angle) ** 2 + np.sin(face - angle) ** 2 / stretch)
        tip = rng.uniform(-0.05, 0.05, sides) * p.get('splay', 1.0)
        lip = rng.uniform(-0.06, 0.02, (many, sides)) * p.get('splay', 1.0)
        shape = np.array(p['profile'] if isinstance(p.get('profile'), list) else PROFILES[p.get('profile', 'tower')])
        notch = 1 - p.get('notch', 0.18) * np.exp(-((y - 3.2) / 3.0) ** 2) + 0.18 * smooth(0.5, -7, y)
        radius = (np.interp(y / H, shape[:, 0], shape[:, 1]).astype(F4) * notch * R).astype(F4)
        start = np.concatenate([[edges[0] - 9], edges, [edges[-1] + 9]]).astype(F4)
        rise = layered - start[band]
        side = np.full(px.shape, -1e9, F4)
        for k in range(sides):
            c, s = np.cos(turn[:, k]).astype(F4)[band], np.sin(turn[:, k]).astype(F4)[band]
            reach = (size[k] * support[k] * grow[:, k]).astype(F4)[band]
            d = (qx - shift[:, 0].astype(F4)[band]) * c + (qz - shift[:, 1].astype(F4)[band]) * s - radius * reach
            side = np.maximum(side, d + F4(tip[k]) * (y - H * F4(0.5)) + lip[:, k].astype(F4)[band] * rise)

        blocks = p.get('blocks', (0.46, 0.11))
        rim = np.abs(side + 0.18 * R) < 0.42 * R + 3
        rx, rz, rb, ra, rc = px[rim], pz[rim], band[rim], rough[rim], curve[rim]
        cells = Cells(rx + ra * 1.6, rz + rc * 1.6, blocks[0] * R, self.seed * 13 + index)
        out = np.sqrt((cells.u * math.cos(angle) + cells.v * math.sin(angle)) ** 2 / stretch + (cells.v * math.cos(angle) - cells.u * math.sin(angle)) ** 2 * stretch) / R
        outer = smooth(0.38, 0.86, out)
        step = blocks[1] * R
        push = (cells.pick(2, rb // 2) - 0.5) * 2 * step + (cells.pick(7, rb) - 0.5) * 0.55 * (rx - cells.u) + (cells.pick(8, rb) - 0.5) * 0.55 * (rz - cells.v)
        groove = np.clip(1 - cells.edge / (0.1 * blocks[0] * R + 0.4), 0, 1)
        side[rim] += push * outer + step * 0.85 * groove
        drop, lift = np.zeros(px.shape, F4), np.zeros(px.shape, F4)
        drop[rim] = p.get('broken', 0.35) * outer * cells.pick(1) ** 1.5 * 1.35
        lift[rim] = p.get('jag', 0.0) * (cells.pick(4) - 0.5) * 2 * (1 - 0.4 * outer)
        tilt = p.get('tilt', (0, 0))
        dome = p.get('dome', 1.0) * (1 - (px * px + pz * pz) / (R * R))
        top = y - H * (1 - np.clip(drop, 0, 0.88) + lift) - tilt[0] * px - tilt[1] * pz - dome - rough * 0.8

        body = np.maximum(side, top)
        close = np.abs(body) < 5.0
        side[close] += self._carve(px[close], y[close], pz[close], layered[close], index)
        field = g.full(9.0)
        field[near] = np.minimum(np.maximum(side, top), 9.0)
        return field

    def _carve(self, x, y, z, layered, index=0, flutes=True):
        spec, seed = self.spec, self.seed
        bed = np.searchsorted(self.beds, layered).astype('i4')
        low = self.beds[np.clip(bed - 1, 0, len(self.beds) - 1)]
        high = self.beds[np.clip(bed, 0, len(self.beds) - 1)]
        tall = np.maximum(high - low, 0.1)
        u = np.clip((layered - low) / tall, 0, 1)
        strata = spec.get('strata', 1.0)
        size, depth = spec.get('flute', (4.4, 1.5))
        cells = Cells(x + 0.5 * np.sin(y * 0.19 + z * 0.13), z + 0.5 * np.sin(y * 0.16 + x * 0.17 + 2), size, seed * 17 + index * 3)
        loose = cells.pick(7, bed)
        ledge = 0.55 + 0.9 * cells.pick(11, bed // 2)
        run = np.clip(0.42 + 1.5 * noise(x, y * 0.3, z, 12, seed + 33), 0.05, 1.2)
        out = strata * run * (1.35 * (self.hard[bed] - 0.5) + (0.95 * (1 - u) - 0.42) * ledge)
        out += np.where(loose > 0.84, depth * 0.95 * np.minimum((loose - 0.84) * 9, 1.15), 0) - np.where(loose < 0.18, depth * 0.45, 0)
        out += (cells.pick(8, bed) - 0.5) * 0.6 * (x - cells.u) + (cells.pick(9, bed) - 0.5) * 0.6 * (z - cells.v)
        if flutes:
            layer = (bed + (cells.pick(5) * 3).astype('i4')) // 3
            out += depth * (cells.pick(6, layer) - 0.5) * 1.3
            out += depth * 0.95 * np.clip(1 - cells.edge / (0.1 * size + 0.22), 0, 1) * (0.35 + 0.65 * cells.pick(12, layer))
        chip, chunk = spec.get('chip', (3.8, 0.7))
        return out + chunk * facets(x, y, z, chip, seed + 71, 1.2)

    def beam(self, b, index):
        g = self.g
        a, c = np.array(b['a'], F4), np.array(b['b'], F4)
        span = c - a
        flat = math.hypot(span[0], span[2])
        ux, uz = span[0] / flat, span[2] / flat
        dx, dz = g.x - a[0], g.z - a[2]
        along = np.broadcast_to((dx * ux + dz * uz) / flat, g.n)
        across = np.broadcast_to(dz * ux - dx * uz, g.n)
        s = np.clip(along, 0, 1)
        middle = a[1] + span[1] * s + b.get('rise', 4) * 4 * s * (1 - s)
        ends = np.abs(2 * s - 1) ** 3
        y = np.broadcast_to(g.y, g.n)
        tall, wide = b.get('tall', 5) * (1 + b.get('flare', 1.6) * ends), b.get('wide', 5) * (1 + 0.5 * ends)
        keel = np.where(y < middle, tall, tall * 0.55)
        side = np.maximum(np.abs(across) + (middle - y) * 0.25 - wide, np.abs(y - middle) - keel)
        side = np.maximum(side, np.maximum(-along, along - 1) * flat - 2)
        close = np.abs(side) < 5
        x, z = np.broadcast_to(g.x, g.n)[close], np.broadcast_to(g.z, g.n)[close]
        side = side.astype(F4)
        side[close] += self._carve(x, y[close], z, self._strata(x, y[close], z), index + 40, False)
        return np.minimum(side, 9)

    def hole(self, field, h, index):
        g = self.g
        x0, y0, z0 = h['at']
        c, s = math.cos(h.get('yaw', 0)), math.sin(h.get('yaw', 0))
        u = np.broadcast_to((g.x - x0) * c - (g.z - z0) * s, g.n)
        v = np.broadcast_to(g.y - y0, g.n)
        w = np.broadcast_to((g.x - x0) * s + (g.z - z0) * c, g.n)
        bend = h.get('skew', 0) * np.clip(v / h['crown'], 0, 1) ** 2
        flare = 1 + h.get('flare', 0.0) * np.abs(w) / 20
        d = ogive(u - bend, v, h['wide'] * flare, h.get('spring', h['crown'] * 0.45), h['crown'])
        if h.get('depth'):
            d = np.maximum(d, np.abs(w) - h['depth'])
        close = np.abs(d) < 5
        x, y, z = (np.broadcast_to(q, g.n)[close] for q in (g.x, g.y, g.z))
        d = d.astype(F4)
        d[close] -= self._carve(x, y, z, self._strata(x, y, z), index + 60, False) * 0.8
        return np.maximum(field, -d)

    def cleft(self, field, c):
        g = self.g
        a = c['yaw']
        d = np.abs((g.x - c['at'][0]) * math.cos(a) + (g.z - c['at'][1]) * math.sin(a) + noise(np.broadcast_to(g.x, g.n), np.broadcast_to(g.y, g.n), np.broadcast_to(g.z, g.n), 14, self.seed + 77) * c.get('wander', 1.4))
        open_ = c['wide'] * smooth(c['from'], c['to'], g.y) ** 0.8 - 0.4
        return np.maximum(field, open_ - d)

    def feet(self, field):
        g, spec, rng = self.g, self.spec, np.random.default_rng(self.seed + 500)
        level = int(round((1.2 - g.lo[1]) / g.voxel))
        foot = blur(field[:, level, :], 1, (0, 1))
        x, z = np.broadcast_to(g.ax[0][:, None], foot.shape), np.broadcast_to(g.ax[2][None, :], foot.shape)
        flat = np.zeros_like(foot)
        wide = np.maximum(spec.get('shelf', 3.4) * (1 + 1.1 * noise(x, flat, z, 12, self.seed + 61)), 0.4)
        ground = -1.75 - 2.4 * smooth(0.0, 1.0, foot / wide) + 1.2 * noise(x, flat, z, 4.4, self.seed + 62, 2) + 0.7 * noise(x, flat, z, 10, self.seed + 63)
        shelf = np.maximum(foot - wide, 0)[:, None, :] * 0.8 + (g.y - ground[:, None, :]) * 0.8
        field = np.minimum(field, np.maximum(shelf, (foot - wide - 1.5)[:, None, :]))
        spots = np.argwhere((foot > 0.1) & (foot < spec.get('spill', 8.0)))
        if not len(spots):
            return field
        piles = spots[rng.integers(len(spots), size=spec.get('piles', 4))]
        for _ in range(spec.get('boulders', 26)):
            heap = rng.random() < 0.74
            near = spots
            if heap:
                centre = piles[rng.integers(len(piles))]
                near = spots[np.abs(spots - centre).max(1) * g.voxel < 7.5]
            i, k = near[rng.integers(len(near))]
            away = foot[i, k]
            r = rng.uniform(0.75, 1.6) + rng.random() ** 3.2 * spec.get('boulder', 4.0) * max(0.4, 1 - 0.06 * away)
            y = rng.uniform(-0.65, 0.4) * r - away * 0.12 + (1.7 * max(0, 1 - away / 2.6) if heap else 0)
            field = self.rubble(field, (g.ax[0][i], y, g.ax[2][k]), r, rng, rng.uniform(0.65, 1.35))
        return field

    def rubble(self, field, at, r, rng, tall=1.0):
        g = self.g
        window = tuple(slice(max(0, int((at[i] - r * 1.8 * (tall if i == 1 else 1) - g.lo[i]) / g.voxel)), max(1, int((at[i] + r * 1.8 * (tall if i == 1 else 1) - g.lo[i]) / g.voxel) + 2)) for i in range(3))
        x, y, z = (g.ax[i][window[i]].reshape([-1 if j == i else 1 for j in range(3)]) - at[i] for i in range(3))
        d = -99.0
        for _ in range(rng.integers(13, 19)):
            n = rng.normal(size=3)
            n[1] *= 0.8
            n /= np.linalg.norm(n)
            d = np.maximum(d, n[0] * x + n[1] * y / tall + n[2] * z - r * rng.uniform(0.74, 1.0))
        field[window] = np.minimum(field[window], d)
        return field

    def build(self):
        spec = self.spec
        field = None
        for i, p in enumerate(spec['pillars']):
            one = self.pillar(p, i)
            field = one if field is None else np.minimum(field, one)
        for i, b in enumerate(spec.get('beams', [])):
            field = np.minimum(field, self.beam(b, i))
        for i, h in enumerate(spec.get('holes', [])):
            field = self.hole(field, h, i)
        for c in spec.get('clefts', []):
            field = self.cleft(field, c)
        field = self.feet(field.astype(F4))
        return (field * 0.45 + blur(field, 1) * 0.55).astype(F4)

    def occlusion(self, points, normals, distances=(1.4, 3.5, 8, 16), weights=(0.2, 0.28, 0.3, 0.22)):
        dark = np.zeros(len(points), F4)
        for d, w in zip(distances, weights):
            near = self.g.sample(self.field, points + normals * d, 99.0)
            if self.turf is not None:
                near = np.minimum(near, self.turf.at(points + normals * d))
            dark += w * np.clip(1 - near / (d * 0.8), 0, 1)
        return np.clip(dark, 0, 1)
