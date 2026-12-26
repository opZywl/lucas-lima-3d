from lucas_gear import *

FIELD, BURST, AVENUE, TRACK, LAWN, EDGE, WALK, CARPET = 'floor_sun', 'floor_ember', 'floor_cream', 'floor_road', 'floor_lawn', 'paint_white', 'floor_walk', 'floor_road'
QUADS = ((0, 13.4, 8.4), (90, 8.4, 13.4), (180, 13.4, 8.4), (270, 8.4, 13.4))


def ray(r, a):
    return np.stack([np.cos(a) * r, np.sin(a) * r], -1)


TILTED = {FIELD, BURST}


def flat(c, xz, y, m):
    grid = np.stack([xz[..., 0], np.full(xz.shape[:-1], y), xz[..., 1]], -1)
    before = len(c.uv)
    c.sheet(grid, m, (0, 1, 0))
    points = np.concatenate(c.xyz)
    for k in range(before, len(c.uv)):
        at = points[c.loops[k]][:, [0, 2]]
        c.uv[k] = np.stack([at[:, 0] - at[:, 1], at[:, 0] + at[:, 1]], 1) * math.sqrt(0.5) if m in TILTED else at


def sector(c, r0, r1, a0, a1, y, m, step=4.0, rows=1):
    a = np.radians(np.linspace(a0, a1, max(2, int(math.ceil(abs(a1 - a0) / step)) + 1)))
    flat(c, np.stack([ray(r, a) for r in np.linspace(r0, r1, rows + 1)]), y, m)


def quad(c, r0, r1, q, y, m, rows=4, cols=11, inset=0.0):
    base, ma, mb = QUADS[q]
    out = []
    for r in np.linspace(r0 + inset, r1 - inset, rows + 1):
        a0 = math.radians(base) + math.asin(min(0.99, (ma + inset) / r))
        a1 = math.radians(base + 90) - math.asin(min(0.99, (mb + inset) / r))
        out.append(ray(r, np.linspace(a0, a1, cols + 1)))
    flat(c, np.stack(out), y, m)


def ribbon(c, a, b, w, y, m, n=1):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = unit(b - a)
    s = np.array([-d[1], d[0]]) * w / 2
    t = np.linspace(0, 1, n + 1)[:, None]
    p = a + (b - a) * t
    flat(c, np.stack([p - s, p + s]), y, m)


def blot(c, x, z, rx, rz, y, m, n=28, yaw=0.0, inner=0.0):
    a = np.linspace(0, TAU, n + 1)
    k, s = math.cos(yaw), math.sin(yaw)
    rings = []
    for f in (inner, 1.0):
        u, v = np.cos(a) * rx * f, np.sin(a) * rz * f
        rings.append(np.stack([x + u * k + v * s, z - u * s + v * k], -1))
    if inner:
        flat(c, np.stack(rings), y, m)
    else:
        p = rings[1][:-1]
        c.face(np.stack([p[:, 0], np.full(n, y), p[:, 1]], 1), m, (0, 1, 0))


def paving(hub):
    c = Clay(71)
    c.frames[0] = frame(0, FLOOR, 0)
    sector(c, 0.02, 30.5, 0, 360, 0.0, FIELD, 5)
    n = 24
    for q in range(n):
        if q % 2 == 0:
            a = q * 360 / n
            sector(c, 12.0, 30.4, a, a + 360 / n, 0.018, BURST, 5)
    sector(c, 30.4, 34.0, 0, 360, 0.0, AVENUE, 5)
    for q in range(4):
        quad(c, 34.0, 50.6, q, 0.0, FIELD, 2)
        quad(c, 59.4, 82.6, q, 0.0, EDGE, 2)
        quad(c, 59.4, 82.6, q, 0.02, LAWN, 3, inset=0.55)
    sector(c, 34.0, 83.0, -24, 24, -0.012, AVENUE, 4, 3)
    sector(c, 34.0, 83.0, 66, 114, -0.012, AVENUE, 4, 3)
    sector(c, 34.0, 83.0, 156, 204, -0.012, AVENUE, 4, 3)
    sector(c, 34.0, 83.0, 246, 294, -0.012, AVENUE, 4, 3)
    for q in range(4):
        sector(c, 50.6, 59.4, q * 90 + 24, q * 90 + 66, -0.006, AVENUE, 4)
        quad(c, 50.2, 50.9, q, 0.02, EDGE, 1, 11)
    sector(c, 82.6, 94.6, 0, 360, 0.0, TRACK, 4)
    for r in (82.7, 94.4):
        sector(c, r - 0.28, r + 0.28, 0, 360, 0.022, EDGE, 4)
    for q in range(48):
        if q % 12 in (0, 11):
            continue
        sector(c, 88.35, 88.75, q * 7.5 + 1.9, q * 7.5 + 5.6, 0.022, EDGE, 4)
    sector(c, 94.6, 100.5, 0, 360, 0.0, WALK, 4)
    sector(c, 100.5, 118.0, 0, 360, 0.0, LAWN, 4)
    for a in (0, 90, 180, 270):
        d = ray(1.0, math.radians(a))
        wide = 13.0 if a == 0 else 10.6
        ribbon(c, d * 94.6, d * 118.4, wide, 0.02, AVENUE, 4)
        for s in (-1, 1):
            side = np.array([-d[1], d[0]]) * s * 6.1
            for u, v in ((35.0, 82.4), (94.8, 118.2)):
                if a == 0 and u > 90:
                    side = side * 1.07
                ribbon(c, d * u + side, d * v + side, 0.42, 0.024, BURST, 6)
    stripes(c)
    carpet(c)
    dots(c)
    hub.clay(c, 'praca', shadow=False, floor=True)


def stripes(c):
    for a in (0, 90, 180, 270):
        d = ray(1.0, math.radians(a))
        s = np.array([-d[1], d[0]])
        for q in range(7):
            k = (q - 3) * 1.5
            ribbon(c, d * 79.6 + s * k, d * 82.2 + s * k, 0.8, 0.028, EDGE)


def carpet(c):
    ribbon(c, (-22.6, 22.5), (22.6, 22.5), 13.2, 0.03, EDGE, 10)
    ribbon(c, (-22.1, 22.5), (22.1, 22.5), 12.2, 0.044, CARPET, 10)


def dots(c):
    spots = []
    for a in (0, 90, 180, 270):
        d = ray(1.0, math.radians(a))
        s = np.array([-d[1], d[0]])
        for r in np.arange(38, 80, 5.2):
            for k in (-1, 1):
                spots.append(d * r + s * k * 6.1)
    for q in range(32):
        a = math.radians(q * 360 / 32 + 5.6)
        spots.append(ray(32.2, a))
    for x, z in spots:
        if abs(x) < 23.5 and 15 < z < 30.4:
            continue
        with c.at(float(x), 0, float(z)):
            c.lathe([(0.36, 0.0), (0.33, 0.05), (0.25, 0.062)], GOLD, 10)
            c.disc(0.27, (0, 0.06, 0), GLOW, 10, (0, 1, 0))
