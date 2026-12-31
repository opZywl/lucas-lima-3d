from mathutils.geometry import tessellate_polygon
from praia_icon import icon_shapes
from mistico_houses import *
from mistico_props import *


class Blob:
    def __init__(self, rows, power=2.2, at=(0.0, 0.0), fine=5):
        p = smooth_path([(w, y, d) for y, w, d in rows], fine)
        self.y = np.maximum.accumulate(p[:, 1] + np.arange(len(p)) * 1e-6)
        self.w, self.d = np.maximum(p[:, 0], 0.02), np.maximum(p[:, 2], 0.02)
        self.p, self.x, self.z = power, *at

    def at(self, a, y, out=0.0):
        a, y, out = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(out, float))
        w, d = np.interp(y, self.y, self.w), np.interp(y, self.y, self.d)
        s, k = np.sin(a), np.cos(a)
        r = (np.abs(s / w) ** self.p + np.abs(k / d) ** self.p) ** (-1 / self.p) + out
        return np.stack([self.x + s * r, y, self.z + k * r], -1)

    def angle(self, x, y):
        a = np.linspace(-1.5, 1.5, 121)
        return float(np.interp(x, self.at(a, y)[:, 0], a))

    def skin(self, a, y):
        e = 0.05
        p = self.at(a, y)
        n = unit(np.cross(self.at(a + e, y) - self.at(a - e, y), self.at(a, y + e) - self.at(a, y - e)))
        return tuple(float(q) for q in p), math.atan2(n[0], n[2]), -math.asin(float(np.clip(n[1], -1, 1)))

    def loft(self, c, m, ys=None, n=26, caps=(False, True), out=0.0):
        ys = self.y if ys is None else ys
        a = np.linspace(0, TAU, n, endpoint=False)
        mid = np.array((self.x, float(np.mean(ys)), self.z))
        c.loft([self.at(a, y, out) for y in ys], m, True, caps, facing=self.at(0.0, ys[len(ys) // 2]) - mid * (1, 0, 1) - (0, ys[len(ys) // 2], 0))

    def ring(self, c, y, r, m, out=0.02, n=23, sides=6):
        a = np.linspace(0, TAU, n)
        c.tube(self.at(a, y, out), r, m, sides, caps=(False, False))

    def rib(self, c, a, y0, y1, r, m, out=0.0, n=9, sides=5):
        c.tube(self.at(np.full(n, a), np.linspace(y0, y1, n), out), r, m, sides, caps=(False, False))


def port(c, blob, x, y, w, h, style='round', glass=GLOW, m=TIMBER, bars=(1, 1), frame_=0.2, deep=0.26, box_=None, shut=None, sill=True, sink=0.03, a=None):
    a = blob.angle(x, y + h / 2) if a is None else a
    p, yaw, pitch = blob.skin(a, y + h / 2)
    with c.at(*p, yaw, pitch):
        pane(c, 0, -h / 2, w, h, -sink, style, glass, m, bars, frame_, deep, box_, shut, sill)


def portal(c, r, sunk=0.4, glass=GLOW, m=TIMBER, bars=2, spin=0.0, rim_=0.24, n=16):
    with c.at(pitch=math.pi / 2):
        c.lathe([(r + rim_ * 0.9, -sunk), (r + rim_, 0.16), (r + rim_ * 0.7, 0.26), (r, 0.285), (r, 0.03)], m, n)
    c.disc(r + 0.02, (0, 0, 0.05), glass, n, (0, 0, 1))
    for q in range(bars):
        with c.at(roll=spin + q * math.pi / 2):
            c.face([(-0.035, -r, 0.08), (0.035, -r, 0.08), (0.035, r, 0.08), (-0.035, r, 0.08)], m, (0, 0, 1))


def porch(c, x, y, z0, z1, w, h, wall_m, roof_m, door_m, over=0.42, lite=True, trim_=0.24):
    with c.at(x, y, 0):
        shape = outline(w + 0.9, h + 0.5, 'arch', 6)
        rows = [np.c_[shape, np.full(len(shape), z)] for z in (z0, z1)]
        c.sheet(np.stack(rows), wall_m, (0, 1, 0))
        c.face(rows[1], wall_m, (0, 0, 1))
        up = outline(w + 1.45, h + 0.84, 'arch', 6)[1:-1]
        a = np.c_[up, np.zeros(len(up))]
        c.sheet(np.stack([a + (0, -0.03, z1 + over), a * (1.03, 1, 1) + (0, 0.12, z1 + over * 1.05), a + (0, 0.12, z0)]), roof_m, (0, 1, 0))
        c.sheet(np.stack([a + (0, -0.03, z1 + over), a * (0.93, 0.97, 1) + (0, -0.03, lerp(z0, z1, 0.6))]), INKWOOD, (0, -1, 0))
    door(c, x, y, w, h, door_m, z1 + 0.02, trim_, 1, True, False, lite)


def feathers(c, blob, a0, a1, y0, y1, rows, wide, tones, out=0.1, long=1.5, tip=0.35, lift=0.12):
    for r in range(rows):
        top = lerp(y1, y0, r / max(1, rows - 1))
        tall = (y1 - y0) / max(1, rows - 1) * long
        mid = blob.at((a0 + a1) / 2, top)
        reach = math.hypot(mid[0] - blob.x, mid[2] - blob.z)
        n = max(1, int(round(abs(a1 - a0) * reach / wide)))
        step = (a1 - a0) / n
        u = a0 + (np.arange(n + r % 2) + (0.0 if r % 2 else 0.5)) * step
        half = abs(step) * 0.54
        low = top - tall * (1 - tip)
        p = np.stack([
            blob.at(u - half, top, out * 0.25), blob.at(u, top + 0.04, out * 0.4), blob.at(u + half, top, out * 0.25),
            blob.at(u + half * 0.94, low, out + lift * 0.4), blob.at(u, top - tall, out + lift), blob.at(u - half * 0.94, low, out + lift * 0.4),
            blob.at(u, low + tall * 0.12, out + lift * 1.15)], 1)
        k = len(u)
        for name in dict.fromkeys(tones):
            pick = np.array([tones[(q + r) % len(tones)] == name for q in range(k)])
            if not pick.any():
                continue
            start = c.put(p[pick])
            ids = start + np.arange(int(pick.sum()))[:, None] * 7
            quads = np.array([[0, 5, 6, 1], [1, 6, 3, 2], [5, 4, 3, 6]])
            index = (ids[:, None] + quads[None]).reshape(-1, 4)
            a, b, d = p[0, 0], p[0, 5], p[0, 1]
            flip = np.cross(b - a, d - a) @ (p[0, 6] - (blob.x, p[0, 6, 1], blob.z)) < 0
            c.quads(index[:, ::-1] if flip else index, np.zeros((len(index), 4, 2)), name)


def glyph(c, file, size, m, z=0.03):
    fills, strokes = icon_shapes(file)
    if fills:
        loops = [p[np.linalg.norm(p - np.roll(p, 1, 0), axis=1) > 1e-4] * size for p in fills]
        flat = np.vstack(loops)
        start = c.put(np.c_[flat, np.full(len(flat), z)])
        for i, j, k in tessellate_polygon([[(float(x), float(y), 0.0) for x, y in p] for p in loops]):
            a, b, d = flat[i], flat[j], flat[k]
            turn_ = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
            c.ngon([start + i, start + j, start + k] if turn_ > 0 else [start + i, start + k, start + j], [(0, 0), (0.1, 0), (0, 0.1)], m)
    for p, closed in strokes:
        path = p * size
        if closed:
            path = np.vstack([(path[0] + path[-1]) / 2, path, (path[0] + path[-1]) / 2])
        c.rail(np.c_[path, np.full(len(path), z)], size * 2 / 24, 0.03, m, (0, 0, 1), profile=FLAT, caps=(False, False), skip=(3,))


def joke(s, body, x, z, w=2.4, h=1.0, size=0.26, m='planks_yellow', ink='#2b1c4a', yaw=0.0, y=None):
    g = s.ground(x, z) if y is None else y
    with s.k.at(x, g, z, yaw):
        for sx in (-w * 0.36, w * 0.36):
            s.k.tube([(sx, -0.3, -0.05), (sx * 1.04, 1.2 + h * 0.6, -0.05)], 0.075, TIMBER, 5, caps=(False, True))
        s.k.box((w, h, 0.12), (0, 0.95, 0.03), m, c=0.04, along='x')
        for q in (0.92, 0.92 + h):
            s.k.box((w + 0.12, 0.09, 0.18), (0, q, 0.03), TIMBER, c=0.02, along='x')
    n = (math.sin(yaw) * 0.105, math.cos(yaw) * 0.105)
    keep, s.flex = s.flex, None
    s.text(body, (x + n[0], g + 0.98 + h / 2, z + n[1]), yaw, size=size, color=ink, width=w * 0.92, glow=0.35)
    s.solid((w * 0.9, 1.0 + h, 0.24), (x, g - 0.1, z), yaw, 'wood')
    s.lamp((x + n[0] * 10, g + 1.5 + h, z + n[1] * 10), 7, AMBERLIGHT, 0.4)
    s.flex = keep


def sign_post(s, x, z, proto, high=5.3, reach=1.7, angle=0.14, period=3.7):
    g = s.ground(x, z)
    s.k.tube(smooth_path([(x, g - 0.3, z), (x + 0.1, high * 0.38, z), (x - 0.1, high * 0.76, z), (x, high + 0.1, z)], 3), 0.13, IRONS, 7, caps=(False, True))
    s.k.lathe_at((x, g, z), [(0.42, -0.2), (0.44, 0.1), (0.24, 0.26)], BLOCKS, 9)
    arm(s.k, x, high - 0.1, z, reach + 0.6)
    s.drum(0.24, high, (x, g, z), 'metal')
    s.mover(f'{s.name}:{proto}', [proto], 'swing', (x, high - 0.16, z + reach), 0.0, axis='z', angle=angle, period=period)


def smoke(s, tip, size=0.8):
    s.point('smoke', tip, size=size)
