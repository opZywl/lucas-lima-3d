from lucas_site import *

RIM = 13.4
STAGE = 29.6
OUT = 116.7
LED = 0.065
AVENUES = (0, 90, 180, 270)
DIAGONALS = (45, 135, 225, 315)
RINGS = [
    (RIM + 0.11, 16.4, 16, BLACK), (16.4, 19.8, 24, BLACK), (19.8, 21.0, 32, ROUGH), (21.0, 25.2, 32, BLACK), (25.2, STAGE - 0.05, 40, BLACK),
    (STAGE + 0.05, 31.0, 48, ROUGH), (31.0, 35.0, 60, ROUGH), (35.0, 39.2, 64, ROUGH), (39.2, 40.2, 72, BLACK), (40.2, 44.4, 72, ROUGH),
    (44.4, 48.6, 80, ROUGH), (48.6, 49.8, 88, BLACK), (49.8, 54.0, 88, ROUGH), (54.0, 58.2, 92, ROUGH), (58.2, 62.4, 100, BLACK),
    (62.4, 63.4, 108, ROUGH), (63.4, 67.6, 112, BLACK), (67.6, 71.8, 116, ROUGH), (71.8, 76.0, 120, ROUGH), (76.0, 77.2, 128, BLACK), (77.2, 80.6, 128, ROUGH),
    (80.6, 82.95, 132, ROUGH), (83.05, 88.5, 120, BLACK), (88.5, 93.95, 128, BLACK), (94.05, 96.2, 148, ROUGH), (96.2, 100.4, 152, ROUGH),
    (100.4, 104.8, 156, ROUGH), (104.8, 109.4, 164, ROUGH), (109.4, 113.2, 172, ROUGH), (113.2, OUT, 176, ROUGH)
]


def half_plane(poly, normal, limit):
    out = []
    d = poly @ normal - limit
    for q in range(len(poly)):
        a, b, da, db = poly[q], poly[(q + 1) % len(poly)], d[q], d[(q + 1) % len(poly)]
        if da >= 0:
            out.append(a)
        if (da >= 0) != (db >= 0):
            out.append(a + (b - a) * da / (da - db))
    return np.array(out) if len(out) > 2 else None


class Floor:
    def __init__(self, hub):
        self.hub, self.c, self.rng = hub, Clay(11), random.Random(8)
        self.strips = [(a, 5.045, STAGE + 0.03, 200.0) for a in AVENUES] + [(a, 0.86, 31.0, 80.6) for a in DIAGONALS]

    def height(self, p):
        r = np.hypot(p[:, 0], p[:, 1])
        far = np.asarray(self.hub.terrain.height(p[:, 0], p[:, 1]), float)
        return np.where(r > 104, np.maximum(far, FLOOR - 0.25), FLOOR)

    def cell(self, poly, m, along, tilt=0.0011):
        mid = poly.mean(0)
        span = np.linalg.norm(poly - mid, axis=1).max()
        area = 0.5 * abs(np.sum(poly[:, 0] * np.roll(poly[:, 1], -1) - poly[:, 1] * np.roll(poly[:, 0], -1)))
        if area < 0.05:
            return
        p = mid + (poly - mid) * (1 - 0.011 / max(0.3, span))
        lean = np.array([self.rng.uniform(-tilt, tilt), self.rng.uniform(-tilt, tilt)])
        y = self.height(p) + (p - mid) @ lean
        a = along if self.rng.random() < 0.7 else np.array([-along[1], along[0]])
        self.c.face(np.stack([p[:, 0], y, p[:, 1]], 1), m, (0, 1, 0), (a[0], 0, a[1]))

    def carve(self, poly, m, along):
        parts = [poly]
        mid = poly.mean(0)
        reach = np.linalg.norm(poly - mid, axis=1).max()
        for angle, half, r0, r1 in self.strips:
            a = math.radians(angle)
            d, n = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
            if mid @ d < 0 or abs(mid @ n) > half + reach or not r0 - 0.2 <= np.hypot(*mid) <= r1:
                continue
            parts = [q for p in parts for q in (half_plane(p, n, half), half_plane(p, -n, half)) if q is not None]
        for p in parts:
            self.cell(p, m, along)

    def rings(self):
        for index, (r0, r1, n, m) in enumerate(RINGS):
            shift = (index % 2) * 0.5
            for q in range(n):
                a, b = (q + shift) * TAU / n, (q + 1 + shift) * TAU / n
                poly = np.array([(math.cos(t) * r, math.sin(t) * r) for r, t in ((r0, a), (r1, a), (r1, b), (r0, b))])
                mid = (a + b) / 2
                self.carve(poly, m, np.array([-math.sin(mid), math.cos(mid)]))

    def strip(self, angle, columns, r0, r1, length, m, band=None):
        a = math.radians(angle)
        d, n = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        for q, (x0, x1) in enumerate(columns):
            r = r0
            index = q % 2
            while r < r1 - 0.05:
                size = length * (0.5 if r == r0 and q % 2 else 1.0)
                kind = m
                if band and index % band == band - 1:
                    size, kind = 1.1, ROUGH
                e = min(r + size, r1)
                if r1 - e < length * 0.35:
                    e = r1
                self.cell(np.array([d * u + n * v for u, v in ((r, x0), (e, x0), (e, x1), (r, x1))]), kind, d)
                r = e
                index += 1

    def line(self, path, width, closed=False, power=5.0, glow=True):
        p = np.asarray(path, float)
        y = self.height(p) + 0.003
        q = np.stack([p[:, 0], y, p[:, 1]], 1)
        if closed:
            q = np.vstack([q, q[:1]])
        t = np.gradient(q, axis=0)
        if closed:
            t[0] = t[-1] = q[1] - q[-2]
        s = unit(np.cross(t, (0, 1, 0))) * width / 2
        self.c.sheet(np.stack([q - s, q + s]), LINE, (0, 1, 0))
        if glow:
            self.hub.glow(q, power, 0.07, 0.07)

    def circle(self, r, width, power=5.0, n=120, avoid=5.3):
        gaps = [0, 90, 180, 270] if avoid and r > STAGE else []
        if not gaps:
            a = np.linspace(0, TAU, n, endpoint=False)
            self.line(np.stack([np.cos(a) * r, np.sin(a) * r], 1), width, True, power)
            return
        cut = math.asin(avoid / r)
        for g in gaps:
            a = np.linspace(math.radians(g) + cut, math.radians(g + 90) - cut, n // 4)
            self.line(np.stack([np.cos(a) * r, np.sin(a) * r], 1), width, False, power)

    def ray(self, angle, offset, r0, r1, width, power=5.0, n=None):
        a = math.radians(angle)
        d, s = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        r = np.linspace(r0, r1, n or max(2, int((r1 - r0) / 3) + 1))
        self.line(r[:, None] * d + s * offset, width, False, power)

    def tick(self, angle, r0, r1, width=0.1):
        a = math.radians(angle)
        d, s = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        p = np.stack([r0 * d - s * width / 2, r1 * d - s * width / 2, r1 * d + s * width / 2, r0 * d + s * width / 2])
        y = self.height(p) + 0.009
        self.c.face(np.stack([p[:, 0], y, p[:, 1]], 1), LINE, (0, 1, 0), (d[0], 0, d[1]))

    def border(self):
        n = 120
        for q in range(n):
            a, b = q * TAU / n + 0.001, (q + 1) * TAU / n - 0.001
            mid = (a + b) / 2
            if min(abs((mid - g + math.pi) % TAU - math.pi) for g in (0, math.pi / 2, math.pi, 1.5 * math.pi)) < 5.2 / 116:
                continue
            p = np.array([(math.cos(t) * 117.0, math.sin(t) * 117.0) for t in (a, mid, b)])
            y = np.maximum(self.height(p), FLOOR - 0.05) + 0.02
            self.c.rail(np.stack([p[:, 0], y - 0.11, p[:, 1]], 1), 0.3, 0.72, ROUGH, (math.cos(mid), 0, math.sin(mid)), 0.05, caps=(False, False), skip=(5, 6, 7))

    def build(self):
        self.rings()
        wide = [(-4.955, -3.1), (-3.1, 0.0), (0.0, 3.1), (3.1, 4.955)]
        for a in AVENUES:
            self.strip(a, wide, STAGE + 0.05, 111.9 if a in (90, 0) else 112.4, 3.7, BLACK, 4)
            for side in (-5.0, 5.0):
                self.ray(a, side, STAGE + 0.05, 111.9, LED, 2.6)
        for a in DIAGONALS:
            self.strip(a, [(-0.84, -0.045), (0.045, 0.84)], 31.0, 80.6, 2.2, BLACK)
            self.ray(a, 0.0, 31.0, 80.6, LED, 2.2)
        self.circle(RIM + 0.06, 0.07, 2.6, 96)
        self.circle(STAGE, 0.08, 3.4, 96)
        self.circle(83.0, 0.08, 2.4, 120)
        self.circle(94.0, 0.08, 2.4, 120)
        for q in range(48):
            a = q * 7.5
            long = q % 6 == 0
            if q % 12 == 0:
                continue
            self.tick(a, 26.4 if long else 28.1, 29.1, 0.07 if long else 0.045)
        for q in range(0, 360, 5):
            if min(abs((q - g + 180) % 360 - 180) for g in AVENUES) > 5:
                self.tick(q, 88.46, 88.54, 1.5 if q % 15 == 0 else 0.7)
        self.border()
        self.hub.clay(self.c, 'piso', shadow=False, floor=True, wobble=1.0)
        self.drains()

    def drains(self):
        c = Clay(2)
        for z in np.linspace(-0.62, 0.62, 12):
            c.slab((0.46, 0.012, 0.055), (0, 0, z), IRON, skip=('bottom',))
        for x in (-0.27, 0.27):
            c.slab((0.08, 0.014, 1.36), (x, 0, 0), IRON, skip=('bottom',))
        for z in (-0.66, 0.66):
            c.slab((0.6, 0.014, 0.07), (0, 0, z), IRON, skip=('bottom',))
        c.face([(-0.25, 0.004, -0.66), (0.25, 0.004, -0.66), (0.25, 0.004, 0.66), (-0.25, 0.004, 0.66)], 'matte_black', (0, 1, 0))
        self.hub.proto('ralo', c, shadow=False, reach=70)
        for a in AVENUES:
            t = math.radians(a)
            for r in (38, 52, 66, 78, 100):
                for side in (-5.75, 5.75):
                    x, z = math.cos(t) * r - math.sin(t) * side, math.sin(t) * r + math.cos(t) * side
                    self.hub.place('ralo', (x, FLOOR + 0.002, z), -t + math.pi / 2)
        for q in range(8):
            t = math.radians(22.5 + q * 45)
            self.hub.place('ralo', (math.cos(t) * 24.4, FLOOR + 0.002, math.sin(t) * 24.4), -t)
