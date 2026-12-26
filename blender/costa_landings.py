from costa_wood import *
from costa_gear import crane, rack
from costa_lanes import lanes
from costa_light import light, light_post
from costa_ways import LAND, THICK, UNDER, Span, ways

DARK, PALE, WARM, ROPE = 'planks_dark', 'planks_weathered', 'planks_brown', 'rope'
EAST = ('wood_plain', 'planks_deck', 'wood_plain', 'planks_deck')
WEST = ('planks_weathered', 'planks_brown', 'planks_weathered', 'planks_brown', 'planks_brown')
RED, WHITE, YELLOW, BLUE, BULB = 'cloth_red', 'cloth_white', 'paint_yellow', 'paint_blue', 'bulb_warm'
FLAT = {RED, WHITE, YELLOW, BLUE, BULB}
KERB = 0.3
MAST = 23.0
REACH = 6.0
BOARD = 1.55
ROUND = 80
TUCK = 0.1
SMALL = 0.6
TRAIL = ('foz', 'cordas', 'farolete', 'ponte', 'poco')
FLAG = '#ffe45e'


def turned(deg):
    return -math.radians(deg)


class Painted(Pile):
    swap = {}

    def put(self, m, points, tri, uv):
        m = self.swap.get(m, m)
        super().put(m, points, tri, np.zeros((len(np.asarray(tri).reshape(-1, 3)), 3, 2)) if m in FLAT else uv)


class Landings:
    def __init__(self, b):
        self.b, self.p = b, Painted(977)
        self.items = ways()
        self.rng = random.Random(77)

    def world(self, at):
        return self.p.world(at)

    def on(self, w, s, lift=0.0):
        i = w.at(s)
        return self.p.at((w.spots[i][0], w.high[i] + lift, w.spots[i][1]), turned(w.turns[i]))

    def flag(self, at, width, height, style='flag', color=FLAG, yaw=0.0):
        self.b.point('flag', self.world(at), yaw + self.p.yaw, width=width, height=height, color=color, style=style)

    def lantern(self, at, scale=1.0):
        self.b.place('lanterna', self.world(at), self.p.yaw, scale)

    def body(self, shape, at, **more):
        self.b.collider(shape, self.world(at), yaw=self.p.yaw, **more)

    def boards(self, w, start, stop, dry):
        n = max(1, int(round((stop - start) / BOARD)))
        marks = [w.at(start + (stop - start) * k / n) for k in range(n + 1)]
        k = 0
        while k < n:
            a, take = marks[k], 1
            painted = w.high[marks[k + 1]] < w.level + dry
            if not painted:
                for more in range(2, self.rng.choice((2, 3, 3, 4)) + 1):
                    c = marks[min(k + more, n)]
                    if k + more > n or w.high[c] < w.level + dry or abs(w.slope[c] - w.slope[a]) > 0.035 or abs(w.turns[c] - w.turns[a]) > 8 or abs(w.half[c] - w.half[a]) > 0.08:
                        break
                    take = more
            c = marks[k + take]
            if c > a:
                m = (RED, WHITE)[k % 2] if painted else self.rng.choice(self.tones(w))
                self.p.sheet(m, [w.row(i, (-w.half[i] - TUCK, w.half[i] + TUCK)) for i in (a, c)])
            k += take

    def edges(self, w, run, rail):
        p = self.p
        last = 0
        for k in range(1, len(run)):
            if w.along[run[k]] - w.along[run[last]] > 34 and k < len(run) - 1:
                self.edges(w, run[last:k + 1], rail)
                last = k
        run = run[last:]
        for q in (-1, 1):
            rows = []
            for i in run:
                inner, outer = q * w.half[i], q * (w.half[i] + THICK)
                rows.append(w.row(i, (inner, inner, outer, outer)) + np.array([(0, -0.1, 0), (0, KERB, 0), (0, KERB, 0), (0, -UNDER, 0)]))
            p.sheet(DARK, rows, flip=q < 0)
            if rail:
                thin, tall = 0.1 * self.size(w), 0.13 * self.size(w)
                bar = []
                for i in run:
                    if isinstance(w, Span) or i <= w.gate_at:
                        mid = w.half[i] + THICK * 0.55
                        bar.append(w.row(i, (q * (mid - thin), q * (mid - thin), q * (mid + thin), q * (mid + thin))) + np.array([(0, w.rail - 0.12 + v * tall, 0) for v in (-1, 1, 1, -1)]))
                if len(bar) > 1:
                    reach = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff([r[0] for r in bar], axis=0), axis=1))])
                    low = p.rng.randrange(8) * SEAMED[WARM]
                    grain = np.array([[(s, low + SEAMED[WARM] * (0.06 + 0.29 * j)) for j in range(4)] for s in reach])
                    p.sheet(WARM, bar, flip=q < 0, uv=grain)
                    for end, turn in ((bar[0], q > 0), (bar[-1], q < 0)):
                        p.sheet(WARM, [[end[0], end[3]], [end[1], end[2]]], flip=turn)
        p.sheet(DARK, [w.row(i, (-w.half[i] - THICK, w.half[i] + THICK)) - (0, UNDER, 0) for i in run], flip=True)

    def size(self, w):
        return 1.0 if w.wide > 6 else 0.72

    def tones(self, w):
        return EAST if w.top[0] > 0 else WEST

    def deck(self, w):
        runs = w.runs()
        for k, run in enumerate(runs):
            self.boards(w, float(w.along[run[0]]), float(w.along[run[-1]]), 1.3 if w.big else 0.55)
            self.edges(w, run, True)
        for rows, i in ((w.tail(), 0), (w.toe(), len(w.along) - 1)):
            if not rows:
                continue
            sheet = [w.row(i, (-w.half[i], w.half[i]))]
            for _, wide, y, tilt, at, side in rows:
                sheet.append([(at[0] - side[0] * wide, y - tilt * wide, at[1] - side[1] * wide), (at[0] + side[0] * wide, y + tilt * wide, at[1] + side[1] * wide)])
            self.p.sheet(PALE, sheet, flip=i == 0)
        for f in w.flats:
            self.square(w, f)

    def square(self, w, f):
        p, half, rail = self.p, f['side'] / 2, w.rail
        with p.at((f['at'][0], f['y'], f['at'][1]), turned(f['in'])):
            n = 10
            for k in range(n):
                z0, z1 = half - 2 * half * k / n, half - 2 * half * (k + 1) / n
                p.sheet(self.rng.choice(self.tones(w)), [[(-half, 0, z0), (half, 0, z0)], [(-half, 0, z1), (half, 0, z1)]])
            p.sheet(DARK, [[(-half - THICK, -UNDER, z), (half + THICK, -UNDER, z)] for z in (half + THICK, -half - THICK)], flip=True)
            out = round(f['out'] - f['in'])
            gates = {180, out % 360}
            for deg in (0, 90, 180, 270):
                with p.at((0, 0, 0), turned(deg)):
                    spans = [(-half - THICK, -w.wide / 2 - THICK * 0.2), (w.wide / 2 + THICK * 0.2, half + THICK)] if deg in gates else [(-half - THICK, half + THICK)]
                    p.sheet(DARK, [[(-half - THICK, -UNDER, -half - THICK), (half + THICK, -UNDER, -half - THICK)], [(-half - THICK, 0, -half - THICK), (half + THICK, 0, -half - THICK)]], flip=True)
                    for a, c in spans:
                        p.sheet(DARK, [[(a, y, z), (c, y, z)] for y, z in ((0, -half - THICK), (KERB, -half - THICK), (KERB, -half), (-0.1, -half))], flip=True)
                        p.beam(WARM, (a, rail - 0.12, -half - THICK * 0.5), (c, rail - 0.12, -half - THICK * 0.5), 0.2, 0.26)
                        for x in (a, c):
                            if abs(x) < half:
                                self.stub((x, 0, -half - THICK * 0.5))
                    with p.at((half + THICK * 0.4, 0, -half - THICK * 0.4)):
                        p.tube(WARM, [(0, -min(30, f['y'] + 9), 0), (0, 1.2, 0)], (0.42, 0.36), 7)
                        p.lathe(WHITE, [(0.42, 1.12), (0.42, 1.36), (0.0, 1.5)], 7)
                    deep = -min(8.5, f['y'] + 1.5)
                    for a, c in ((-1, 1), (1, -1)):
                        p.beam(DARK, (a * half, -UNDER - 0.2, -half - 0.1), (c * half, deep, -half - 0.1), 0.26, 0.3, caps=False)

    def stub(self, at):
        self.p.block(WARM, (0.36, 1.24, 0.36), (at[0], at[1] - 0.1, at[2]), lids='')
        self.p.block(WHITE, (0.44, 0.2, 0.44), (at[0], at[1] + 1.12, at[2]), lids='t')

    def arrows(self, w):
        step = 15.0 if w.big else 11.0
        gate = w.length - w.flare * 0.5
        decks = [(w.along[f['from']], w.along[f['to']]) for f in w.flats]
        reach, arm = w.wide * 0.27, w.wide * 0.2
        broad = 1.05 * self.size(w)
        s = gate - 9.0
        while s > 5.0:
            tip, foot = s - arm, s + arm * 0.7
            bent = abs(w.slope[w.at(foot + broad)] - w.slope[w.at(tip)]) > 0.02
            if bent or any(a - 4 < s < c + 4 for a, c in decks):
                s -= 1.0
                continue
            for q in (-1, 1):
                P = [[w.row(w.at(tip + d), [0])[0], w.row(w.at(foot + d), [q * reach])[0]] for d in (0.0, broad)]
                self.p.sheet(YELLOW if w.big else WHITE, np.array(P) + (0, 0.06, 0), flip=q < 0)
            s -= step

    def bents(self, w):
        if isinstance(w, Span):
            return
        scale = 1.0 if w.wide > 6 else round((w.wide / 2 + THICK * 0.7) / (3.7 + THICK * 0.7), 3)
        i = w.at(w.length - w.flare + 0.6)
        with self.on(w, float(w.along[i])):
            for q in (-1, 1):
                self.stub((q * (w.half[i] + THICK * 0.55), w.rail - 0.95, 0))
        for s in w.bents():
            i = w.at(s)
            fits = (w.half[i] + THICK * 0.7) / (3.7 + THICK * 0.7)
            self.b.place('cavalete', (float(w.spots[i][0]), float(w.high[i]), float(w.spots[i][1])), turned(w.turns[i]), scale if abs(fits - scale) < 0.03 else round(float(fits), 3))

    def gate(self, w):
        i = w.gate_at
        k = 1.0 if w.big else SMALL
        at = (float(w.spots[i][0]), w.level, float(w.spots[i][1]))
        yaw = turned(w.turns[i] + 180)
        self.b.place('portico', at, yaw, k)
        with self.p.at(at, yaw, scale=k):
            for q in (-1, 1):
                self.flag((q * (REACH + 2.5), MAST - 2.45, 0), 3.7 * k, 7.6 * k, 'banner')
                self.flag((q * REACH, MAST - 0.15, 0), 7.6 * k, 1.9 * k, 'pennant')
                self.lantern((q * 4.3, 7.5, 0), 1.6 * k)
                self.b.lamp(self.world((q * 4.3, 6.7, 0)), '#ffcf87', 64 * k * k, real=True, reach=15 * k)
                self.b.lamp(self.world((q * REACH, MAST + 1.0, 0)), '#ff7a3c', 110 * k, real=True, reach=2)
                self.b.collider('cylinder', self.world((q * REACH, 3.0, 0)), radius=round(0.6 * k, 2), height=round(14 * k, 2), surface='wood')

    def sill(self, w, s, tall=True):
        with self.on(w, s):
            i = w.at(s)
            for q in (-1, 1):
                x = q * (w.half[i] + 0.95 * self.size(w))
                k = self.size(w)
                self.p.block('stone_blocks' if w.big else DARK, (1.5 * k, 2.6 * k, 1.7 * k), (x, -1.7 * k, 0.4 * k), self.rng.uniform(-0.1, 0.1), taper=0.9, soft=0.16, lids='t')
                self.body('box', (x, -0.4 * k, 0.4 * k), half=(0.7 * k, 1.3 * k, 0.8 * k), surface='stone')
                if tall:
                    for j in range(3):
                        self.p.tube((RED, WHITE)[j % 2], [(x, 0.85 * k + j * 1.27 * k, 0.4 * k), (x, 0.85 * k + (j + 1) * 1.27 * k, 0.4 * k)], 0.18 * k, 5, caps=j == 2)
                    self.flag((x, 4.75 * k, 0.4 * k), 2.6 * k, 1.1 * k, 'pennant')

    def build(self):
        self.moulds()
        for w in self.items:
            self.p.swap = {PALE: 'wood_plain', ROPE: 'wood_plain'} if w.top[0] > 0 else {}
            self.deck(w)
            self.bents(w)
            if isinstance(w, Span):
                self.trestle(w)
                self.sill(w, 0.4, False)
                continue
            self.arrows(w)
            self.gate(w)
            if w.name not in ('lago', 'barra'):
                self.sill(w, 0.6)
            getattr(self, w.name)(w)
        self.b.add(self.p.objects('rampas', ROUND), slice=0)
        self.notes()
        self.trail()

    def moulds(self):
        p = Painted(978)
        for q in (-1, 1):
            x = q * (3.7 + THICK * 0.7)
            p.tube(WARM, [(x + q * 2.3, -24, 0), (x, -0.4, 0), (x, 1.12, 0)], (0.36, 0.33, 0.31), 7)
            with p.at((x, 0, 0)):
                p.lathe(WHITE, [(0.38, 1.02), (0.38, 1.28), (0.0, 1.42)], 7)
            p.beam(DARK, (x + q * 0.28, -1.0, 0.0), (-(x + q * 0.95), -8.2, 0.0), 0.24, 0.28, caps=False)
        p.beam(DARK, (-4.7, -0.82, 0), (4.7, -0.82, 0), 0.44, 0.5)
        p.beam(DARK, (-5.2, -8.4, 0), (5.2, -8.4, 0), 0.3, 0.36)
        self.b.proto('cavalete', p.objects('cavalete', ROUND), slice=0, shadow=False)
        sign, bulbs = self.sign()
        self.b.proto('portico', sign.objects('portico', ROUND) + bulbs.objects('lampadas', 180), slice=0)

    def sign(self):
        p = Painted(979)
        bands, foot = 10, -5.0
        size = [0.6 - 0.016 * j for j in range(bands + 1)]
        marks = [foot + (MAST - foot) * j / bands for j in range(bands + 1)]
        for q in (-1, 1):
            for j in range(bands):
                p.tube((WHITE, RED)[j % 2], [(q * REACH, marks[j], 0), (q * REACH, marks[j + 1], 0)], (size[j], size[j + 1]), 8)
            with p.at((q * REACH, MAST, 0)):
                p.lathe(YELLOW, [(0.3, -0.1), (0.86, 0.4), (0.86, 1.0), (0.0, 1.7)], 8)
            p.beam(WARM, (q * (REACH - 1.0), MAST - 2.3, 0), (q * (REACH + 4.8), MAST - 2.3, 0), 0.36, 0.4)
            p.beam(WARM, (q * REACH, MAST - 0.7, 0), (q * (REACH + 3.6), MAST - 2.2, 0), 0.2, caps=False)
            p.beam(WARM, (q * REACH, 5.6, 0), (q * 4.1, 7.6, 0), 0.3, caps=False)
        p.beam(WARM, (-7.0, 7.85, 0), (7.0, 7.85, 0), 0.5, 0.6, soft=0.2)
        p.beam(WARM, (-6.8, 13.75, 0), (6.8, 13.75, 0), 0.44, 0.5)
        wide, tall = 4.7, 4.9
        with p.at((0, 8.4, 0)):
            p.block(WHITE, (2 * wide, tall, 0.26), (0, 0, 0), lids='')
            for y in (0, tall - 0.34):
                p.block(RED, (2 * wide + 0.4, 0.42, 0.5), (0, y, 0), lids='tb')
            for x in (-wide, wide):
                p.block(RED, (0.42, tall, 0.5), (x, 0, 0), lids='')
            for side in (1, -1):
                with p.at((0, 0, side * 0.15), 0 if side > 0 else math.pi):
                    p.wall(RED, [(-0.72, 0.95), (0.72, 0.95), (0.72, 2.5), (1.9, 2.5), (0, 4.3), (-1.9, 2.5), (-0.72, 2.5)], 0.02, back=True)
                    for x in (-3.05, 3.05):
                        for y in (1.55, 2.65):
                            p.wall(YELLOW, [(x - 0.95, y), (x, y + 0.85), (x + 0.95, y), (x + 0.95, y + 0.62), (x, y + 1.47), (x - 0.95, y + 0.62)], 0.02, back=True)
                    crest = [(-4.45 + 8.9 * k / 20, 0.72 + 0.16 * math.sin(k * math.pi / 2)) for k in range(21)]
                    p.sheet(BLUE, [[(x, h - 0.17, 0.02), (x, h + 0.17, 0.02)] for x, h in crest], flip=True)
            frame = [(wide * (k / 5 - 1), y) for k in range(11) for y in (0.05, tall - 0.12)] + [(x, tall * k / 5) for k in range(1, 5) for x in (-wide, wide)]
            arrow = [(0, 1.3), (0, 2.1), (0, 2.9), (0, 3.75), (-0.62, 3.15), (0.62, 3.15), (-1.24, 2.72), (1.24, 2.72)]
        bulbs = Painted(980)
        for spots, z in ((frame, 0.3), (arrow, 0.22)):
            for x, y in spots:
                with bulbs.at((x, 8.4 + y, z)):
                    bulbs.lathe(BULB, [(0.0, -0.12), (0.12, 0.0), (0.0, 0.12)], 4)
        return p, bulbs

    def trail(self):
        light_post(self.b)
        paths = lanes(self.items)
        stood = []
        for name in TRAIL:
            path = paths[name]
            side, k = 1, 10
            while k < len(path) - 9:
                along = path[k + 2] - path[k - 2]
                along /= np.hypot(*along)
                for q in (side, -side):
                    x, z = path[k] + np.array([-along[1], along[0]]) * 4.0 * q
                    y = LAND.height(x, z)
                    level = abs(LAND.height(x + 1, z) - LAND.height(x - 1, z)) + abs(LAND.height(x, z + 1) - LAND.height(x, z - 1)) < 1.3
                    alone = all(math.hypot(x - a, z - c) > 17 for a, c in stood)
                    free = all(np.hypot(p[:, 0] - x, p[:, 1] - z).min() > 3.4 for p in paths.values())
                    if level and alone and free and abs(y - LAND.height(*path[k])) < 1.2:
                        light(self.b, float(x), float(z), math.atan2(x - path[k][0], z - path[k][1]), y=y - 0.05)
                        self.b.data['clear'].append([round(float(x), 1), round(float(z), 1), 1.6])
                        stood.append((x, z))
                        side = -q
                        k += 21
                        break
                k += 3

    def notes(self):
        data = self.b.data
        data['mown'], data['clear'], data['solids'] = [], [], []
        paths = lanes(self.items)
        for w in self.items:
            data['solids'] += w.solids()
            mark = w.landing()
            if mark:
                data['points'].append(mark)
            path = paths[w.name]
            reach = 7
            for k in range(0, len(path) - 1, reach):
                a, c = path[k], path[min(k + reach, len(path) - 1)]
                d = c - a
                long_ = float(np.hypot(*d))
                data['mown'].append([round(float((a[0] + c[0]) / 2), 1), round(float((a[1] + c[1]) / 2), 1), 2.3, round(long_ / 2 + 0.8, 2), round(math.atan2(-d[0], -d[1]), 3)])
            for k in range(0, len(path), 5):
                data['clear'].append([round(float(path[k][0]), 1), round(float(path[k][1]), 1), 4.6])
            for i in range(0, len(w.along), 20):
                x, z = w.spots[i]
                ground = LAND.height(x, z)
                if w.level + 0.4 < ground and ground > w.high[i] - 6:
                    data['clear'].append([round(float(x), 1), round(float(z), 1), round(float(w.half[i]) + 2.4, 1)])
                if w.level + 0.4 < ground and ground > w.high[i] - 1.6:
                    data['mown'].append([round(float(x), 1), round(float(z), 1), round(float(w.half[i]) + 0.4, 1), 2.8, round(turned(w.turns[i]), 3)])

    def mirante(self, w):
        p, f = self.p, w.flats[0]
        with p.at((f['at'][0], f['y'], f['at'][1]), turned(f['in'])):
            for x in (-6.7, 6.7):
                for z in (-6.7, 6.7):
                    p.beam(WARM, (x, -0.4, z), (x, 6.0, z), 0.5, soft=0.25, caps=False)
                p.beam(DARK, (x, 5.9, -7.6), (x, 5.9, 7.6), 0.42, 0.5)
                for z in (-6.7, 6.7):
                    p.beam(DARK, (x, 4.2, z), (x, 5.7, z * 0.72), 0.24, caps=False)
            for z in (-6.7, 0, 6.7):
                p.beam(DARK, (-7.0, 6.1, z), (7.0, 6.1, z), 0.36, 0.42)
                p.beam(DARK, (0, 6.1, z), (0, 10.4, z), 0.3, caps=False)
            for q in (-1, 1):
                tiles = [[(q * (8.4 - 8.4 * t), 5.75 + 4.95 * t + 0.35 * math.sin(math.pi * t), z) for z in (8.3, 0, -8.3)] for t in np.linspace(0, 1, 6)]
                p.sheet('planks_blue', tiles, flip=q < 0)
                p.sheet(DARK, np.array(tiles) - (0, 0.22, 0), flip=q > 0)
                for z in (-8.3, 8.3):
                    p.beam(WHITE, (q * 8.5, 5.62, z), (0, 10.75, z), 0.2, 0.5)
            p.beam(WHITE, (0, 10.8, -8.6), (0, 10.8, 8.6), 0.4, 0.4)
            for z in (8.3, -8.3):
                with p.at((0, 0, z), 0 if z > 0 else math.pi):
                    p.wall(PALE, [(-3.6, 7.75), (3.6, 7.75), (0, 10.2)], -0.1, back=True)
            self.rowboat((0, 6.9, 0), True)
            self.flag((0, 13.2, -8.4), 4.2, 2.2)
            p.beam(WHITE, (0, 10.8, -8.4), (0, 13.4, -8.4), 0.2)
            for z in (-7.4, 7.4):
                for x in (-3.0, 3.0):
                    self.lantern((x, 5.75, z), 1.35)

    def rowboat(self, at, hung=False, hull_paint='planks_blue'):
        p = self.p
        with p.at(at, 0.12):
            hull = []
            for t in np.linspace(-1, 1, 7):
                wide = 1.15 * (1 - abs(t) ** 2.6) + 0.04
                keel = 0.42 * abs(t) ** 2.4
                hull.append([(wide * u, keel + v, 3.1 * t) for u, v in ((-1.0, 0.95), (-0.86, 0.36), (0, 0.0), (0.86, 0.36), (1.0, 0.95))])
            p.sheet(hull_paint, hull)
            p.sheet(PALE, [[(x * 0.93, y + 0.06, z) for x, y, z in row] for row in hull], flip=True)
            for q in (0, -1):
                p.timber(WHITE, [row[q] for row in hull], 0.14, 0.16)
            for z in (-1.9, 1.9) if hung else ():
                p.rope((-0.9, 0.9, z), (-0.5, 3.0, z), 0, 0.05, 4, 1)
                p.rope((0.9, 0.9, z), (0.5, 3.0, z), 0, 0.05, 4, 1)

    def curva(self, w):
        p = self.p
        s0 = 9.0
        with self.on(w, s0):
            x0 = -(w.half[w.at(s0)] + THICK)
            y1 = -float(w.high[w.at(s0)] - w.high[w.at(s0 + 6)]) * 0.5 - 0.15
            with p.at((x0 - 2.3, y1, -1.0)):
                for k in range(8):
                    z = 6.0 - 1.5 * k
                    p.sheet(self.rng.choice(EAST), [[(-2.2, 0, z), (2.2, 0, z)], [(-2.2, 0, z - 1.42), (2.2, 0, z - 1.42)]])
                p.sheet(DARK, [[(-2.3, -0.4, z), (2.3, -0.4, z)] for z in (6.1, -6.1)], flip=True)
                for a, c in (((-2.3, 6.1), (-2.3, -6.1)), ((-2.3, -6.1), (2.3, -6.1)), ((2.3, 6.1), (-2.3, 6.1))):
                    p.beam(DARK, (a[0], -0.2, a[1]), (c[0], -0.2, c[1]), 0.24, 0.44)
                for z in (-5.6, 0, 5.6):
                    p.tube(WARM, [(-2.0, -14, z), (-2.0, 0.9, z)], 0.28, 6)
                    with p.at((-2.0, 0, z)):
                        p.lathe(WHITE, [(0.33, 0.8), (0.33, 1.02), (0.0, 1.12)], 6)
                for z in (-3.6, 0.2, 4.0):
                    self.fishes((-0.1, 0.05, z), 3.1)
        for s in (30.0, 44.0, 58.0):
            with self.on(w, s):
                self.buoys(-(w.half[w.at(s)] + THICK + 0.18))

    def fishes(self, at, w):
        p = self.p
        with p.at(at):
            for x in (-w / 2, w / 2):
                for q in (-1, 1):
                    p.beam(DARK, (x, -0.1, q * 1.0), (x, 3.3, -q * 0.15), 0.2, caps=False)
            for y, z in ((2.95, 0.0), (1.95, 0.42), (1.95, -0.42)):
                p.beam(PALE, (-w / 2 - 0.45, y, z), (w / 2 + 0.45, y, z), 0.13, caps=False)
                for k in range(4):
                    x = -w / 2 + 0.44 + (w - 0.88) * k / 3
                    size = p.rng.uniform(0.85, 1.05)
                    body = [(0, 0), (0.2, -0.16), (0.07, -0.3), (0.25, -0.62), (0, -1.0), (-0.25, -0.62), (-0.07, -0.3), (-0.2, -0.16)]
                    with p.at((x, y - 0.04, z), math.pi / 2 + p.rng.uniform(-0.35, 0.35), scale=size):
                        p.wall(WHITE, body, 0.0)
                        p.wall(WHITE, body, 0.0, back=True)

    def buoys(self, x):
        p = self.p
        for k, (z, m) in enumerate(((-1.1, RED), (0.0, YELLOW), (1.1, RED))):
            with p.at((x, -0.42 - 0.18 * (k % 2), z)):
                p.lathe(m, [(0.0, -0.42), (0.36, -0.2), (0.42, 0.06), (0.24, 0.36), (0.07, 0.42)], 6)

    def guindaste(self, w):
        p, f = self.p, w.flats[0]
        with p.at((f['at'][0], f['y'], f['at'][1]), turned(f['in'])):
            for z in (-5.2,):
                crane(self, (5.2, 0, z), -math.pi / 2 - 0.35, 7.2, 8.2, 2.6, 6.0, 'rede_carga')
                self.body('cylinder', (5.2, 3.4, z), radius=0.55, height=7.0, surface='wood')
            goods = ((-5.3, 4.9, 1.7, 1.45), (-5.4, 2.9, 1.3, 1.15), (5.3, 5.0, 1.6, 1.4))
            for x, z, wide, tall in goods:
                p.block(PALE, (wide, tall, wide), (x, 0, z), self.rng.uniform(-0.2, 0.2), lids='t')
                p.block(DARK, (wide * 1.08, 0.2, wide * 1.08), (x, tall * 0.8, z), lids='tb')
                self.body('box', (x, tall / 2, z), half=(wide / 2, tall / 2, wide / 2), surface='wood')
            p.block(PALE, (1.1, 0.95, 1.1), (-5.2, 1.45, 4.8), 0.5, lids='t')
            for x in (-5.0, -5.8):
                with p.at((x, 0, -5.2)):
                    p.lathe(WARM, [(0.4, 0), (0.52, 0.42), (0.52, 0.78), (0.42, 1.2), (0.0, 1.2)], 8)
                    p.lathe(YELLOW, [(0.54, 0.5), (0.54, 0.7)], 8)
            self.body('box', (-5.4, 0.6, -5.2), half=(0.9, 0.6, 0.5), surface='wood')
            p.beam(WHITE, (5.2, 7.0, -5.2), (5.2, 9.4, -5.2), 0.16)
            self.flag((5.2, 9.3, -5.2), 3.2, 1.3, 'pennant')

    def lanternas(self, w):
        p = self.p
        for s in (7.0, 24.0, 41.0):
            with self.on(w, s):
                half = w.half[w.at(s)] + THICK * 0.55
                for q in (-1, 1):
                    p.tube(RED, [(q * (half + 0.25), -0.5, 0), (q * half, 3.4, 0), (q * (half - 0.35), 6.9, 0)], (0.36, 0.33, 0.3), 7)
                    with p.at((q * (half + 0.2), 0, 0)):
                        p.lathe(WHITE, [(0.42, 0.9), (0.42, 1.3), (0.3, 1.36)], 7)
                arc = [(x, 7.1 + 0.55 * (abs(x) / (half + 1.4)) ** 2 * 1.6, 0) for x in np.linspace(-half - 1.4, half + 1.4, 7)]
                p.timber(RED, arc, 0.44, 0.5)
                p.beam(DARK, (-half - 0.4, 6.05, 0), (half + 0.4, 6.05, 0), 0.26, 0.34)
                for x in (-2.7, -0.9, 0.9, 2.7):
                    self.lantern((x, 6.05, 0), 1.5)

    def porto(self, w):
        p = self.p
        with self.on(w, 6.0):
            x = w.half[w.at(6.0)] + 2.3
            with p.at((x, -0.75, 0)):
                p.lathe('stone_blocks', [(1.25, -0.6), (1.2, 0.35), (0.0, 0.35)], 9)
                p.lathe(WARM, [(0.62, 0.35), (0.5, 0.8), (0.5, 1.25), (0.68, 1.6), (0.68, 1.85), (0.0, 1.95)], 9)
                p.lathe(ROPE, [(0.6, 0.72), (0.66, 0.9), (0.6, 1.12)], 9)
                for k in range(4):
                    a = k * math.pi / 2 + 0.35
                    p.beam(PALE, (0.4 * math.cos(a), 1.7, 0.4 * math.sin(a)), (1.9 * math.cos(a), 1.74, 1.9 * math.sin(a)), 0.15, caps=False)
            self.body('cylinder', (x, 0.2, 0), radius=1.2, height=2.0, surface='stone')
        with self.on(w, 9.0):
            x = -(w.half[w.at(9.0)] + 2.4)
            with p.at((x, -0.95, 0), 0.1):
                for z in (-1.6, 1.6):
                    p.beam(DARK, (-1.3, 0.16, z), (1.3, 0.16, z), 0.34)
                self.rowboat((0, 0.32, 0))
            self.body('box', (x, 0, 0), half=(1.2, 0.9, 3.0), surface='wood')

    def foz(self, w):
        p = self.p
        for k, s in enumerate((9.0, 17.5, 26.0, 34.5, 43.0)):
            with self.on(w, s):
                half = w.half[w.at(s)] + THICK + 0.15
                tall = 7.4 - 0.32 * abs(k - 1.5)
                for q in (-1, 1):
                    path = [(q * (half + 0.55 * math.sin(t * 2.4)) * (1 - 0.86 * max(0, t - 0.36) ** 1.35 * 1.72), -0.7 + (tall + 0.7) * math.sin(t * math.pi / 2) ** 0.92, -1.1 * t) for t in np.linspace(0, 1, 7)]
                    p.tube(WHITE, path, (0.46, 0.47, 0.44, 0.38, 0.31, 0.22, 0.1), 5)
        spine = [w.row(w.at(s + 1.1), [0])[0] + (0, 7.5 - 0.32 * abs(k - 1.5), 0) for k, s in enumerate((9.0, 17.5, 26.0, 34.5, 43.0))]
        p.tube(WHITE, spine, (0.3, 0.3, 0.27, 0.24, 0.2), 5)
        for s in (13.2, 21.7, 30.2):
            with self.on(w, s):
                self.lantern((0, 7.0, -1.1), 1.5)

    def cordas(self, w):
        p = self.p
        towers = (13.0, 44.0)
        ends = []
        for s in towers:
            i = w.at(s)
            half = w.half[i] + THICK * 0.55
            with self.on(w, s):
                for q in (-1, 1):
                    p.tube(WARM, [(q * (half + 0.9), -5.0, 0), (q * (half + 0.12), 0.4, 0), (q * (half - 0.5), 9.2, 0)], (0.5, 0.46, 0.36), 7)
                    with p.at((q * (half - 0.5), 9.2, 0)):
                        p.lathe(YELLOW, [(0.16, -0.05), (0.5, 0.25), (0.5, 0.55), (0.0, 0.85)], 7)
                p.beam(DARK, (-half - 0.4, 6.6, 0), (half + 0.4, 6.6, 0), 0.42, 0.5)
                p.beam(DARK, (-half, 8.5, 0), (half, 8.5, 0), 0.34, 0.4)
                for a in (-1, 1):
                    p.beam(DARK, (a * (half - 0.3), 6.7, 0), (-a * (half - 0.45), 8.4, 0), 0.2, caps=False)
                for x in (-2.0, 2.0):
                    self.lantern((x, 6.4, 0), 1.4)
                ends.append([np.array(self.world((q * (half - 0.5), 9.0, 0))) for q in (-1, 1)])
        marks = [0.8, *towers, w.length - 9.0]
        for side, q in enumerate((-1, 1)):
            for a, c in zip(marks, marks[1:]):
                A = ends[towers.index(a)][side] if a in towers else w.row(w.at(a), [q * (w.half[w.at(a)] + THICK * 0.5)])[0] + (0, 0.6, 0)
                C = ends[towers.index(c)][side] if c in towers else w.row(w.at(c), [q * (w.half[w.at(c)] + THICK * 0.5)])[0] + (0, 0.6, 0)
                both = a in towers and c in towers
                line = sagging(A, C, 4.6 if both else 1.6, 12)
                for k in range(0, 12, 4):
                    p.tube(ROPE, line[k:k + 5], 0.13, 5)
                n = int((c - a) / 4.4)
                for k in range(1, n):
                    t = k / n
                    i = w.at(a + (c - a) * t)
                    foot = w.row(i, [q * (w.half[i] + THICK * 0.5)])[0] + (0, 0.2, 0)
                    head = A + (C - A) * t
                    head[1] -= (4.6 if both else 1.6) * 4 * t * (1 - t)
                    if head[1] - foot[1] > 0.9:
                        p.rope(foot, (foot[0], head[1], foot[2]), 0, 0.06, 5, 1)

    def farolete(self, w):
        p, f = self.p, w.flats[0]
        with p.at((f['at'][0], f['y'], f['at'][1]), turned(f['in'])):
            with p.at((-5.0, 0, -5.0)):
                n, tall = 6, 9.6
                for j in range(n):
                    r0, r1 = 1.55 - 0.5 * j / n, 1.55 - 0.5 * (j + 1) / n
                    p.lathe((RED, WHITE)[j % 2], [(r0, tall * j / n), (r1, tall * (j + 1) / n)], 9)
                p.lathe(DARK, [(1.1, tall - 0.1), (1.9, tall + 0.35), (1.9, tall + 0.6), (0.0, tall + 0.6)], 9)
                p.lathe(DARK, [(0.5, tall + 0.6), (0.95, tall + 1.25), (0.95, tall + 1.45), (0.7, tall + 1.3)], 9)
                for k in range(4):
                    a = k * math.pi / 2 + math.pi / 4
                    x, z = 1.55 * math.cos(a), 1.55 * math.sin(a)
                    p.beam(WARM, (x, tall + 0.5, z), (x * 0.92, tall + 3.6, z * 0.92), 0.22, caps=False)
                p.lathe(RED, [(2.35, tall + 3.35), (1.3, tall + 4.3), (0.0, tall + 5.4)], 9)
                p.lathe(DARK, [(2.35, tall + 3.35), (0.0, tall + 3.5)], 9)
                with p.at((0, tall + 5.3, 0)):
                    p.lathe(YELLOW, [(0.1, 0), (0.34, 0.25), (0.0, 0.62)], 7)
                with p.at((0, 0, 0), -math.pi * 0.75):
                    p.wall(DARK, [(-0.55, 0), (0.55, 0), (0.55, 1.7), (0.3, 2.1), (-0.3, 2.1), (-0.55, 1.7)], 1.5, back=True)
                self.b.point('fire', self.world((0, tall + 1.35, 0)), size=1.5)
                self.body('cylinder', (0, 4.5, 0), radius=1.5, height=9.0, surface='wood')

    def lago(self, w):
        for s in (3.0, 12.4):
            self.lamps(w, s, 1)

    def poco(self, w):
        for s, q in ((16.0, -1), (36.0, -1), (54.0, -1)):
            self.lamps(w, s, q)

    def lamps(self, w, s, q):
        p = self.p
        with self.on(w, s):
            x = q * (w.half[w.at(s)] + THICK + 0.1)
            p.beam(WARM, (x, -0.7, 0), (x, 3.7, 0), 0.26, soft=0.2, caps=False)
            p.beam(DARK, (x + q * 0.35, 3.45, 0), (x - q * 1.15, 3.45, 0), 0.18, 0.22)
            p.beam(DARK, (x, 2.5, 0), (x - q * 0.75, 3.35, 0), 0.13, caps=False)
            with p.at((x, 3.7, 0)):
                p.lathe(WHITE, [(0.2, -0.06), (0.2, 0.12), (0.0, 0.2)], 6)
            self.lantern((x - q * 0.9, 3.36, 0), 1.25)

    def barra(self, w):
        p = self.p
        with self.on(w, 2.5):
            x = w.half[w.at(2.5)] + 1.9
            with p.at((x, -0.85, 0), -0.12):
                for z in (-1.5, 1.5):
                    p.beam(DARK, (-1.2, 0.16, z), (1.2, 0.16, z), 0.3)
                self.rowboat((0, 0.28, 0), hull_paint=RED)
            self.body('box', (x, 0, 0), half=(1.15, 0.9, 2.9), surface='wood')

    def trestle(self, w):
        p = self.p
        for s in w.piers:
            i = w.at(s)
            with self.on(w, s):
                half = w.half[i] + THICK * 0.55
                floor = LAND.height(*w.spots[i]) - w.high[i] - 1.0
                for q in (-1, 1):
                    p.tube(WARM, [(q * (half + 1.3), min(floor, -4.0), 0), (q * half, -0.5, 0), (q * half, 1.15, 0)], (0.46, 0.42, 0.36), 7)
                    with p.at((q * half, 0, 0)):
                        p.lathe(WHITE, [(0.42, 1.05), (0.42, 1.32), (0.0, 1.46)], 7)
                    p.beam(DARK, (q * half, -1.1, 0), (-q * (half + 0.9), max(floor + 2.6, -5.4), 0), 0.24, 0.3, caps=False)
                    self.body('cylinder', (q * (half + 0.7), floor / 2, 0), radius=0.6, height=round(-floor, 2), surface='wood')
                p.beam(DARK, (-half - 0.8, -0.82, 0), (half + 0.8, -0.82, 0), 0.46, 0.5)
        a, c = w.piers[1], w.piers[2]
        middle = (a + c) / 2
        for q in (-1, 1):
            foot = [w.row(w.at(s), [q * (w.half[w.at(s)] + THICK * 0.5)])[0] for s in (a, (a + middle) / 2, middle, (c + middle) / 2, c)]
            peak = foot[2] + (0, 4.6, 0)
            shoulders = [(foot[0] + peak) / 2, (foot[4] + peak) / 2]
            p.beam(RED, foot[0] + (0, 0.3, 0), peak, 0.4, 0.44)
            p.beam(RED, foot[4] + (0, 0.3, 0), peak, 0.4, 0.44)
            p.beam(RED, foot[2] - (0, 0.4, 0), peak + (0, 0.5, 0), 0.38, 0.38)
            p.beam(DARK, foot[1], shoulders[0], 0.24, caps=False)
            p.beam(DARK, foot[3], shoulders[1], 0.24, caps=False)
            low = [w.row(w.at(s), [q * (w.half[w.at(s)] - 0.3)])[0] - (0, 0.7, 0) for s in (a, a + 4.5, c - 4.5, c)]
            p.beam(DARK, low[0] - (0, 4.4, 0), low[1], 0.32, 0.36, caps=False)
            p.beam(DARK, low[3] - (0, 4.4, 0), low[2], 0.32, 0.36, caps=False)
            self.flag(tuple(peak + (0, 2.6, 0)), 3.0, 1.2, 'pennant')
            p.beam(WHITE, peak + (0, 0.4, 0), peak + (0, 2.8, 0), 0.16)
