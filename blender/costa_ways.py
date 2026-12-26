import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SIZE = 1024
RAIL = 0.95
THICK = 0.35
UNDER = 0.55
STEP = 0.25
BAY = 5.6
LAKE = (-92.0, -372.0, 36.0, 21.0, 35.35)


class Land:
    def __init__(self):
        self.grid = np.load(os.path.join(HERE, 'out', 'height.npy'), mmap_mode='r')

    def height(self, x, z):
        x, z = np.asarray(x, float), np.asarray(z, float)
        px, pz = x + SIZE / 2, z + SIZE / 2
        inside = (px >= 0) & (pz >= 0) & (px < SIZE - 1e-3) & (pz < SIZE - 1e-3)
        px, pz = np.clip(px, 0, SIZE - 1e-3), np.clip(pz, 0, SIZE - 1e-3)
        i, j = px.astype(int), pz.astype(int)
        u, v = px - i, pz - j
        g = self.grid
        out = (g[j, i] * (1 - u) + g[j, i + 1] * u) * (1 - v) + (g[j + 1, i] * (1 - u) + g[j + 1, i + 1] * u) * v
        ice = np.hypot((x - LAKE[0]) / LAKE[2], (z - LAKE[1]) / LAKE[3]) < 1.02
        out = np.where(ice, np.maximum(out, LAKE[4]), out)
        out = np.where(inside, out, -15.0)
        return float(out) if out.ndim == 0 else out


LAND = Land()


def heading(deg):
    a = math.radians(deg)
    return np.array([math.sin(a), -math.cos(a)])


def swell(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def glide(points, first):
    ends = np.vstack([points[0] - heading(first) * 6, points, 2 * points[-1] - points[-2]])
    fine = []
    for k in range(1, len(ends) - 2):
        a, b, c, d = ends[k - 1:k + 3]
        for t in np.linspace(0, 1, 40, endpoint=False):
            fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    fine = np.array(fine + [ends[-2]])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    marks = np.arange(1, int(run[-1] / STEP) + 1) * STEP
    path = np.stack([np.interp(marks, run, fine[:, 0]), np.interp(marks, run, fine[:, 1])], 1)
    step = np.gradient(path, axis=0)
    turns = np.degrees(np.unwrap(np.arctan2(step[:, 0], -step[:, 1])))
    turns += 360 * round((first - turns[0]) / 360)
    return list(zip(path, turns))


class Way:
    def __init__(self, name, top, turn, moves, grade=16.0, wide=7.4, deep=1.55, level=0.0, crest=8.0, inland=6.0, mouth=2.0, flare=9.0, lift=0.04, rail=RAIL, big=True, bank=0.09, **more):
        self.name, self.top, self.turn, self.moves = name, np.array(top, float), turn, moves
        self.grade, self.wide, self.deep, self.level = math.tan(math.radians(grade)), wide, deep, level
        self.crest, self.inland, self.mouth, self.flare, self.lift, self.rail, self.big, self.bank = crest, inland, mouth, flare, lift, rail, big, bank
        self.more = more
        self._trace()
        self._climb()
        self._warp()

    def _trace(self):
        p, a = self.top.copy(), float(self.turn)
        spots, turns, kinds, flats = [p.copy()], [a], ['line'], []

        def go(step, kind):
            nonlocal p
            p = p + step
            spots.append(p.copy())
            turns.append(a)
            kinds.append(kind)
        for move in self.moves:
            kind = move[0]
            if kind == 'line':
                for _ in range(max(1, int(round(move[1] / STEP)))):
                    go(heading(a) * STEP, 'line')
            elif kind == 'arc':
                radius, deg = move[1], move[2]
                n = max(2, int(round(abs(math.radians(deg)) * radius / STEP)))
                for _ in range(n):
                    step = heading(a + deg / n / 2) * (2 * radius * math.sin(abs(math.radians(deg)) / n / 2))
                    a += deg / n
                    go(step, 'arc')
            elif kind == 'path':
                for q, turn in glide(np.vstack([p, move[1]]), a):
                    a = turn
                    go(q - p, 'arc')
            elif kind == 'deck':
                side, deg = move[1], move[2] if len(move) > 2 else 0
                start, half = len(spots) - 1, side / 2
                n = int(round(half / STEP))
                for _ in range(n):
                    go(heading(a) * (half / n), 'deck')
                centre, before = p.copy(), a
                a += deg
                for _ in range(n):
                    go(heading(a) * (half / n), 'deck')
                flats.append({'from': start, 'to': len(spots) - 1, 'at': centre, 'side': side, 'in': before, 'out': a})
        self.spots, self.turns, self.kinds, self.flats = np.array(spots), np.array(turns), np.array(kinds), flats
        self.along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.spots, axis=0), axis=1))])

    def across(self, i, offsets):
        side = heading(self.turns[i] + 90)
        return self.spots[i][0] + side[0] * offsets, self.spots[i][1] + side[1] * offsets

    def _rim(self, i, back):
        offsets = np.linspace(-self.wide / 2, self.wide / 2, 9)
        rim = LAND.height(*self.across(i, offsets))
        fit = np.polyfit(offsets, rim, 1)
        tilt = float(np.clip(fit[0], -self.bank, self.bank))
        y = float((rim - tilt * offsets).max()) + self.lift
        behind = LAND.height(self.spots[i][0] - back[0] * 3, self.spots[i][1] - back[1] * 3)
        return tilt, y, float((behind - rim.mean()) / 3)

    def _climb(self):
        self.tilt, start, ground = self._rim(0, heading(self.turn))
        ground = float(self.more.get('ground', np.clip(ground, -0.06, self.grade)))
        y = self.more.get('start', start)
        slope = np.zeros(len(self.along))
        for i, s in enumerate(self.along):
            g = ground + (self.grade - ground) * float(swell((s - self.more.get('wait', 0.0)) / self.crest))
            for flat in self.flats:
                a, b = self.along[flat['from']], self.along[flat['to']]
                g *= float(swell(max(a - s, s - b, 0.0) / 3.5))
            slope[i] = g
        high = y - np.concatenate([[0], np.cumsum((slope[1:] + slope[:-1]) / 2 * np.diff(self.along))])
        for flat in self.flats:
            flat['y'] = float(high[(flat['from'] + flat['to']) // 2])
        end = np.nonzero(high <= self.level - self.deep)[0]
        self.short = len(end) == 0
        last = int(end[0]) if len(end) else len(high) - 1
        for key in ('spots', 'turns', 'kinds', 'along'):
            setattr(self, key, getattr(self, key)[:last + 1])
        self.high, self.slope = high[:last + 1], slope[:last + 1]
        self.length = float(self.along[-1])

    def _warp(self):
        s = self.along
        left = self.length - s
        self.half = self.wide / 2 + self.mouth * np.clip(1 - left / self.flare, 0, 1) ** 2 + 0.9 * np.clip(1 - s / 5.0, 0, 1) ** 2
        self.roll = self.tilt * (1 - swell(s / 14.0))

    def at(self, s):
        return int(np.clip(np.searchsorted(self.along, s), 0, len(self.along) - 1))

    def row(self, i, offsets):
        offsets = np.asarray(offsets, float)
        x, z = self.across(i, offsets)
        return np.stack([x, self.high[i] + self.roll[i] * offsets, z], -1)

    def _tail(self, i, turn, half0):
        rows, back, side = [], heading(turn), heading(turn + 90)
        top, sill = self.spots[i], float(self.high[i])
        for k in range(1, int(self.inland / 1.5) + 1):
            d = k * 1.5
            half = half0 + 0.12 * d
            offsets = np.linspace(-half, half, 7)
            at = top - back * d
            ground = LAND.height(at[0] + side[0] * offsets, at[1] + side[1] * offsets)
            fit = np.polyfit(offsets, ground, 1)
            low = float((ground - fit[0] * offsets).min())
            rows.append((d, half, max(low + self.lift * max(0.0, 1 - d / 1.5) - 0.05 * d, sill - 0.24 * d), float(fit[0]), at, side))
        return rows

    def tail(self):
        return self._tail(0, self.turn, self.half[0])

    def toe(self):
        return []

    def picks(self, chord=3.6, bend=0.03):
        keep, last = [0], 0
        marks = set() if isinstance(self, Span) else {int(np.argmin(np.abs(self.high - self.level - y))) for y in (1.9, 0.75)} | {self.gate_at}
        for i in range(1, len(self.along) - 1):
            run = self.along[i] - self.along[last]
            turned = abs(self.turns[i] - self.turns[last])
            bent = abs(self.slope[i] - self.slope[last])
            wide = abs(self.half[i] - self.half[last])
            rolled = abs(self.roll[i] - self.roll[last])
            edge = self.kinds[i] != self.kinds[i - 1] or self.kinds[i] != self.kinds[i + 1]
            if (turned > 0.01 and run >= chord) or bent > 0.075 or wide > 0.6 or rolled > bend or (edge and run > 0.6) or i in marks:
                keep.append(i)
                last = i
        return keep + [len(self.along) - 1]

    def clash(self):
        worst = []
        for i in range(0, len(self.along), 4):
            p = self.row(i, np.linspace(-self.half[i], self.half[i], 9))
            worst.append((float(self.along[i]), float((LAND.height(p[:, 0], p[:, 2]) - p[:, 1]).max())))
        return worst

    def runs(self):
        decks = [(f['from'], f['to']) for f in self.flats]
        runs, run = [], []
        for i in self.picks():
            if any(a < i < b for a, b in decks):
                continue
            run.append(i)
            if any(i == a for a, _ in decks):
                runs.append(run)
                run = []
        return runs + [run]

    def bents(self):
        out = []
        decks = [(self.along[f['from']], self.along[f['to']]) for f in self.flats]
        edges = [0.0] + [v for pair in decks for v in pair] + [self.length]
        for k in range(0, len(edges), 2):
            a, b = edges[k], edges[k + 1]
            first, last = k == 0, k + 2 >= len(edges)
            a, b = a + (3.4 if first else 2.2), b - (self.flare - 1.0 if last else 2.2)
            n = max(1, int(round((b - a) / BAY)))
            out += [a + (b - a) * j / n for j in range(n + 1)]
        return [s for s in out if self.high[self.at(s)] - self.level > 1.75]

    def solids(self):
        parts = []
        runs = self.runs()
        for k, run in enumerate(runs):
            parts.append(self._trough(run, k == 0, k == len(runs) - 1))
        for f in self.flats:
            parts += self._square(f)
        return parts + self.posts() + self.bed()

    def bed(self):
        out = []
        for start, stop, top in self.more.get('bed', ()):
            n = int(math.ceil((stop - start) / 4.0))
            for k in range(n):
                i = self.at(start + (stop - start) * (k + 0.5) / n)
                spin = -math.radians(self.turns[i])
                x, z = self.spots[i]
                out.append({'shape': 'box', 'at': [round(float(x), 2), round(self.level + (top - 1.6) / 2, 2), round(float(z), 2)], 'quat': [0, round(math.sin(spin / 2), 4), 0, round(math.cos(spin / 2), 4)], 'half': [round(float(self.half[i]) + 1.1, 2), round((top + 1.6) / 2, 2), round((stop - start) / n / 2 + 0.6, 2)], 'surface': 'stone'})
        return out

    def posts(self):
        out = []
        size = (self.wide / 2 + THICK * 0.7) / (3.7 + THICK * 0.7)

        def pile(x, z, low, top):
            out.append({'shape': 'cylinder', 'at': [round(float(x), 2), round((top + low) / 2, 2), round(float(z), 2)], 'radius': 0.4, 'height': round(top - low, 2), 'surface': 'wood', 'friction': 0.2})
        for s in self.bents():
            i = self.at(s)
            under = self.high[i] - UNDER - self.level
            half = self.half[i] + THICK * 0.7
            if under < 1.2:
                continue
            spread = 0.097 * max(0.0, under)
            wet = [LAND.height(*self.across(i, q * (half + spread))) < self.level - 0.6 for q in (-1, 1)]
            if not any(wet):
                continue
            if under < 10.6 * size:
                spin = -math.radians(self.turns[i])
                x, z = self.spots[i]
                top = min(under - 0.1, 2.6)
                out.append({'shape': 'box', 'at': [round(float(x), 2), round(self.level + (top - 1.6) / 2, 2), round(float(z), 2)], 'quat': [0, round(math.sin(spin / 2), 4), 0, round(math.cos(spin / 2), 4)], 'half': [round(half + spread + 0.3, 2), round((top + 1.6) / 2, 2), 0.3], 'surface': 'wood', 'friction': 0.2})
                continue
            for q, sunk in zip((-1, 1), wet):
                if sunk:
                    pile(*self.across(i, q * (half + spread)), self.level - 1.6, self.level + 2.4)
        for f in self.flats:
            for k in range(4):
                x, z = f['at'] + (heading(f['in'] + 90 * k) + heading(f['in'] + 90 * k + 90)) * (f['side'] / 2 + THICK * 0.4)
                if LAND.height(x, z) < self.level - 0.6:
                    pile(x, z, self.level - 1.6, self.level + 2.4)
        return out

    def _section(self, at, side, half, y, tilt, rail):
        offsets = np.array([-half - THICK, -half, -half, half, half, half + THICK, half + THICK, -half - THICK])
        floor = self.level + 0.2 - y
        under = floor if -1.75 < floor < -UNDER else -UNDER
        ups = np.array([rail, rail, 0, 0, rail, rail, under, under])
        return [[at[0] + side[0] * o, y + tilt * o + u, at[1] + side[1] * o] for o, u in zip(offsets, ups)]

    def _trough(self, run, first, last):
        rows = []
        if first:
            rows += [self._section(at, side, half, y, tilt, 0.0) for _, half, y, tilt, at, side in reversed(self.tail())]
        for i in run:
            rail = 0.0 if first and self.along[i] < 1.2 else 0.3 if last and i > self.gate_at and not isinstance(self, Span) else self.rail
            rows.append(self._section(self.spots[i], heading(self.turns[i] + 90), self.half[i], self.high[i], self.roll[i], rail))
        if last:
            rows += [self._section(at, side, half, y, tilt, 0.0) for _, half, y, tilt, at, side in self.toe()]
        P = np.round(np.array(rows), 2)
        n, k = len(P), 8
        faces = []
        for i in range(n - 1):
            for j in range(k):
                a, b, c, d = i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j
                faces += [(a, b, c), (a, c, d)]
        for base in (0, (n - 1) * k):
            faces += [(base + a, base + b, base + c) for a, b, c in ((0, 1, 7), (1, 2, 7), (2, 3, 7), (3, 6, 7), (3, 4, 6), (4, 5, 6))]
        return {'shape': 'mesh', 'points': P.reshape(-1).tolist(), 'indices': [int(v) for f in faces for v in f], 'surface': 'wood', 'friction': 0.35}

    def _square(self, flat):
        at, side, y = flat['at'], flat['side'], flat['y']
        half, rail = side / 2, self.rail

        def box(c, deg, size, lift, **more):
            spin = -math.radians(deg)
            return {'shape': 'box', 'at': [round(float(c[0]), 3), round(y + lift, 3), round(float(c[1]), 3)], 'quat': [0, round(math.sin(spin / 2), 5), 0, round(math.cos(spin / 2), 5)], 'half': [round(v, 3) for v in size], 'surface': 'wood', **more}
        out = [box(at, flat['in'], (half + THICK, UNDER / 2, half), -UNDER / 2)]
        ways = {round(flat['in'] + 180) % 360, round(flat['out']) % 360}
        for k in range(4):
            deg = flat['in'] + 90 * k
            if round(deg) % 360 not in ways:
                out.append(box(at + heading(deg) * (half + THICK / 2), deg, (half + THICK, (rail + UNDER) / 2, THICK / 2), (rail - UNDER) / 2, friction=0.35))
        for deg in ways:
            gap = (half - self.wide / 2) / 2
            for q in (-1, 1):
                c = at + heading(deg) * (half + THICK / 2) + heading(deg + 90) * q * (self.wide / 2 + gap + THICK / 2)
                out.append(box(c, deg, (gap + THICK / 2, (rail + UNDER) / 2, THICK / 2), (rail - UNDER) / 2, friction=0.35))
        return out

    @property
    def mouth_at(self):
        i = len(self.along) - 1
        return self.spots[i], self.turns[i]

    @property
    def gate_at(self):
        i = self.at(self.length - 2.6)
        return i

    def landing(self):
        i = self.gate_at
        turn = -math.radians(self.turns[i] + 180)
        return {'name': 'landing', 'id': self.name, 'at': [round(float(self.spots[i][0]), 2), round(self.level, 2), round(float(self.spots[i][1]), 2)], 'yaw': round(math.atan2(math.sin(turn), math.cos(turn)), 4), 'big': self.big}


class Span(Way):
    def __init__(self, name, a, b, piers, sag=0.0, **kw):
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        self.to, self.piers, self.sag = b, piers, sag
        super().__init__(name, a, math.degrees(math.atan2(d[0], -d[1])), [('line', float(np.linalg.norm(d)))], big=False, **kw)

    def _climb(self):
        n = len(self.along) - 1
        self.length = float(self.along[-1])
        self.tilt, ya, _ = self._rim(0, heading(self.turn))
        self.end, yb, _ = self._rim(n, heading(self.turn))
        t = self.along / self.length
        self.high = ya + (yb - ya) * swell(t) + self.sag * 4 * t * (1 - t)
        self.slope = -np.gradient(self.high, self.along)
        self.short = False

    def _warp(self):
        s, left = self.along, self.length - self.along
        self.half = self.wide / 2 + 0.9 * np.clip(1 - s / 5.0, 0, 1) ** 2 + 0.9 * np.clip(1 - left / 5.0, 0, 1) ** 2
        self.roll = self.tilt * (1 - swell(s / 14.0)) + self.end * (1 - swell(left / 14.0))

    def toe(self):
        n = len(self.along) - 1
        return [(d, half, y, -tilt, at, -side) for d, half, y, tilt, at, side in self._tail(n, self.turns[n] + 180, self.half[n])]

    def bents(self):
        return list(self.piers)

    def landing(self):
        return None


RIVER = dict(big=False, deep=0.95, wide=4.6, mouth=0.7, rail=0.6)
WAYS = [
    lambda: Way('mirante', (410, 95), 92.5, [('line', 40), ('deck', 13), ('line', 27), ('arc', 21, 72.5), ('line', 60)]),
    lambda: Way('curva', (394, 152), 113, [('line', 16), ('arc', 46, 48), ('line', 60)]),
    lambda: Way('guindaste', (347, 222), 124, [('line', 30), ('deck', 13), ('line', 70)]),
    lambda: Way('lanternas', (281.3, 304), 148, [('line', 16.5), ('arc', 34, -48), ('arc', 34, 24), ('line', 60)], bed=[(17, 36, 2.9)]),
    lambda: Way('porto', (171.5, 330.5), 194, [('line', 50)], grade=11, wait=9.0, start=1.35, ground=0.0, bank=0.0, crest=6, deep=1.3, flare=8),
    lambda: Way('foz', (-265.5, 363), 181, [('line', 110)]),
    lambda: Way('cordas', (-316, 334.4), 197.5, [('line', 110)]),
    lambda: Way('farolete', (-349.5, 318), 241, [('line', 37.5), ('deck', 13, 90), ('line', 23.5), ('arc', 36, -17.5), ('line', 80)]),
    lambda: Way('lago', (-117.3, -363.7), 231, [('line', 26)], level=35.24, start=35.47, wait=12.4, crest=2.5, flare=4, **{**RIVER, 'wide': 4.0, 'mouth': 0.3}),
    lambda: Way('poco', (-223.9, -110.8), 300.3, [('path', [(-231.1, -115.0), (-237.6, -121.7), (-244.2, -131.2), (-248.8, -138.8), (-252.1, -144.2), (-257.8, -157.4), (-270.8, -181.0)]), ('line', 12)], level=19.55, flare=6, crest=7, bank=0.12, **RIVER),
    lambda: Way('barra', (-172, 341.5), 270, [('line', 24)], level=0.36, start=1.2, ground=0.0, wait=5.0, flare=4, crest=3, bank=0.0, **RIVER),
    lambda: Span('ponte', (-218, 310), (-174, 302), [6.5, 17.5, 35.0, 41.0]),
]


def ways():
    return [make() for make in WAYS]


def table(items):
    for w in items:
        c = w.clash()
        bad = [(round(s, 1), round(o, 2)) for s, o in c if o > 0.0 and s > 0.3]
        p, t = w.mouth_at
        print(f'{w.name:10s} topo {w.high[0]:5.1f} comp {w.length:5.0f} {"CURTA" if w.short else ""} fim ({p[0]:.0f},{w.high[-1]:.1f},{p[1]:.0f}) rumo {t % 360:.0f} inclinacao lateral {w.tilt:.3f} bate {bad[:5]} apoios {len(w.bents())} linhas {len(w.picks())}', [f'patamar y {f["y"]:.1f}' for f in w.flats])


if __name__ == '__main__':
    table(ways())
