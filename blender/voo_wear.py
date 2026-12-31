import numpy as np
from folk_body import SIDES, SLEEVE, TOP, flared, girth, limb, ringed
from folk_field import blend, carve, chain, egg, grown, hoop, meet, mirror, pill, plane, ramp, turned
from folk_frame import draped, pack, solid, torso, trunk
from folk_hair import CHIN, MOUTH, SKULL, strands
from folk_hats import DOME, HIGH, LOW, UP, disc, felt, group, tipped
from folk_mesh import Piece, facing, skim, unit

GOLD = (1.0, 0.80, 0.36)


def swung(start, end, most=1.0, tilt=True):
    line = np.array([start, end], 'f8')
    if tilt:
        line = tipped(line)
    a, way = line[0], line[1] - line[0]
    square = float(way @ way)

    def f(p):
        t = most * ramp(0, 1, np.clip((p - a) @ way / square, 0, 1))
        return pack({'head': 1 - t, 'tuft': t}, len(p))
    return f


def badge(c, big, small, thick, lean, turn, skin, both=False, tilt=True):
    def make(level):
        count = 10
        way = np.arange(count) * np.pi / 5
        r = np.where(np.arange(count) % 2 == 0, big, small)
        flat = np.stack([np.sin(way) * r, np.cos(way) * r], 1)
        front, sides = thick / 2, thick / 2 * (0.35 if level < 2 else 0.0)
        points, normals, faces = [], [], []

        def fan(sign):
            base = len(points)
            points.append((0, 0, -sign * front))
            normals.append((0, 0, -sign))
            for x, y in flat:
                points.append((x, y, -sign * sides))
                normals.append((x * 7, y * 7, -sign))
            for i in range(count):
                a, b = base + 1 + i, base + 1 + (i + 1) % count
                faces.append((base, a, b) if sign > 0 else (base, b, a))
        fan(1)
        if both:
            fan(-1)
        if level < 2:
            base = len(points)
            for x, y in flat:
                for z in (-sides, front):
                    points.append((x, y, z))
                    normals.append((x, y, 0))
            for i in range(count):
                a, b = base + i * 2, base + ((i + 1) % count) * 2
                faces.extend([(a, a + 1, b), (b, a + 1, b + 1)])
        q, n = np.array(points, 'f8'), unit(np.array(normals, 'f8'))
        f = np.array(faces)
        a, b, d = (q[f[:, i]] for i in range(3))
        over = (np.cross(b - a, d - a) * n[f].mean(1)).sum(1) < 0
        f[over] = f[over][:, ::-1]
        x, y = np.radians(lean), np.radians(turn)
        m = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]]) @ np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
        q, n = q @ m.T + c, n @ m.T
        if tilt:
            q, n = tipped(q), tipped(n, False)
        return [Piece(q, f, n, skin, 'plain', GOLD)]
    return make


def coin(c, big, thick, soft):
    def f(p):
        flat = np.hypot(p[:, 0] - c[0], p[:, 1] - c[1]) - big + soft
        deep = np.abs(p[:, 2] - c[2]) - thick / 2 + soft
        return np.hypot(np.maximum(flat, 0), np.maximum(deep, 0)) + np.minimum(np.maximum(flat, deep), 0) - soft
    return f


def brim(c, big, thick, soft, fall, wave, oval=1.0, inner=0.19):
    def f(p):
        x, y, z = p[:, 0] - c[0], p[:, 1] - c[1], (p[:, 2] - c[2]) / oval
        r, turn = np.hypot(x, z), np.arctan2(x, -z)
        out = np.maximum(r - inner, 0)
        y = y - wave(turn) * (out / (big - inner)) ** 1.4 + fall * out
        a, b = r - big + soft, np.abs(y) - thick / 2 + soft
        return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - soft
    return f


CONE = [(0, 1.500, 0.006), (0, 1.620, 0.012), (0.010, 1.770, 0.034), (0.052, 1.905, 0.068), (0.128, 2.010, 0.108), (0.224, 2.044, 0.142), (0.306, 1.986, 0.160)]
FOLDS = blend(0.020, turned(hoop((0.006, 1.732, 0.028), 0.130, 0.025, 1), (0.006, 1.732, 0.028), (10, 0, -9)), turned(hoop((0.046, 1.876, 0.060), 0.094, 0.022, 1), (0.046, 1.876, 0.060), (14, 0, -26)))
BENT = swung((0.004, 1.700, 0.024), (0.290, 2.020, 0.155), 0.85)
pointed = group(
    felt('pointed', blend(0.024, blend(0.03, DOME, chain(CONE, [0.212, 0.182, 0.138, 0.104, 0.075, 0.050, 0.025], 0.02)), FOLDS), LOW, (0.38, 2.14, 0.31), (440, 186, 62), 'extra', BENT, symmetric=False, hidden=True, tilt=True),
    felt('pointedband', hoop((0, 1.540, 0.004), 0.203, 0.027, 1, (1, 1.35, 0.99)), (-0.26, 1.47, -0.26), (0.26, 1.62, 0.26), (160, 96, 0), 'edge', tilt=True),
    felt('pointedbrim', brim((0, 1.500, 0.004), 0.352, 0.034, 0.015, 0.10, lambda a: 0.034 * np.cos(a) + 0.020 * np.cos(2 * a + 0.7)), (-0.40, 1.38, -0.40), (0.40, 1.62, 0.40), (290, 140, 50), 'extra', symmetric=False, tint=(0.94, 0.94, 0.94), tilt=True),
    badge((0, 1.668, -0.166), 0.084, 0.041, 0.056, 13, 0, solid('head')),
    felt('pointedstring', pill((0.306, 1.980, 0.160), (0.311, 1.905, 0.163), 0.008), (0.27, 1.88, 0.13), (0.34, 2.01, 0.19), (30, 12, 0), 'edge', BENT, voxel=0.005, symmetric=False, tilt=True),
    badge((0.313, 1.862, 0.164), 0.062, 0.031, 0.050, 0, 0, BENT, True)
)

SLOUCH = blend(0.05, DOME, egg((0.004, 1.625, 0.016), (0.186, 0.205, 0.186)), egg((-0.03, 1.735, 0.035), (0.125, 0.105, 0.135)))
DENT = turned(egg((0.045, 1.868, -0.015), (0.062, 0.088, 0.190)), (0.045, 1.868, -0.015), (6, 24, -14))
FEATHER = turned(blend(0.010, egg((0.226, 1.700, 0.070), (0.017, 0.170, 0.062)), pill((0.226, 1.50, 0.050), (0.226, 1.62, 0.060), 0.011)), (0.226, 1.53, 0.055), (30, 0, -24))
slouch = group(
    felt('slouch', meet(0.016, carve(0.045, SLOUCH, DENT), UP(1.488, 0.10)), LOW, (0.27, 1.90, 0.27), (320, 140, 46), 'extra', symmetric=False, hidden=True, tilt=True),
    felt('slouchband', hoop((0, 1.546, 0.004), 0.204, 0.029, 1, (1, 1.45, 0.99)), (-0.26, 1.47, -0.26), (0.26, 1.63, 0.26), (170, 96, 0), 'edge', tilt=True),
    felt('slouchbrim', brim((0, 1.502, 0.004), 0.430, 0.032, 0.014, 0.20, lambda a: 0.052 * np.cos(a) + 0.034 * np.cos(2 * a - 0.9), 0.97), (-0.47, 1.32, -0.46), (0.47, 1.62, 0.46), (360, 164, 56), 'extra', symmetric=False, tint=(0.93, 0.93, 0.93), tilt=True),
    felt('slouchfeather', FEATHER, (0.14, 1.44, -0.02), (0.46, 1.92, 0.34), (120, 54, 20), 'edge', symmetric=False, voxel=0.006, tint=(1.0, 0.97, 0.92), tilt=True),
    felt('slouchmoon', turned(carve(0.004, coin((0, 1.585, -0.218), 0.072, 0.040, 0.013), coin((0.040, 1.604, -0.218), 0.056, 0.12, 0.002)), (0, 1.585, -0.218), (8, 0, 0)), (-0.10, 1.49, -0.27), (0.10, 1.68, -0.16), (110, 50, 16), 'plain', voxel=0.0045, tint=GOLD, symmetric=False, tilt=True)
)

SWAY = swung((0.110, 1.720, -0.090), (0.168, 1.500, -0.176), 0.9)
tassel = group(
    felt('tasselcap', meet(0.012, blend(0.03, DOME, disc((0, 1.612, 0.010), 0.186, 0.200, 0.072)), UP(1.492, 0.10)), LOW, (0.27, 1.78, 0.27), (240, 104, 36), 'extra', hidden=True, tilt=True),
    felt('tasselband', hoop((0, 1.528, 0.004), 0.202, 0.023, 1, (1, 1.8, 0.99)), (-0.26, 1.46, -0.26), (0.26, 1.61, 0.26), (200, 90, 34), 'edge', tilt=True),
    felt('tasselcord', blend(0.006, egg((0, 1.718, 0.008), (0.036, 0.020, 0.036)), chain([(0, 1.722, 0.008), (0.060, 1.730, -0.048), (0.126, 1.708, -0.116), (0.160, 1.640, -0.160)], [0.013, 0.013, 0.013, 0.014])), (-0.06, 1.60, -0.20), (0.20, 1.76, 0.07), (110, 50, 0), 'edge', SWAY, symmetric=False, voxel=0.0055, tilt=True),
    felt('tasseltail', blend(0.008, egg((0.162, 1.628, -0.163), 0.030), pill((0.163, 1.600, -0.166), (0.170, 1.462, -0.180), 0.022, 0.048)), (0.08, 1.38, -0.27), (0.26, 1.68, -0.09), (120, 60, 24), 'edge', SWAY, symmetric=False, voxel=0.007, tint=(0.95, 0.92, 0.88), tilt=True)
)

PEAK = chain([(0, 1.500, 0.040), (0, 1.650, 0.110), (0, 1.752, 0.205), (0, 1.772, 0.310), (0, 1.722, 0.390)], [0.200, 0.142, 0.082, 0.045, 0.020], 0.03)
COWL = blend(0.05, grown(SKULL, 0.050), PEAK, egg((0, 1.185, 0.014), (0.168, 0.098, 0.150)), egg((0, 1.120, 0.010), (0.215, 0.066, 0.160)))
FACE = egg((0, 1.372, -0.290), (0.208, 0.226, 0.296))


def hooded(p):
    low = 1 - ramp(1.10, 1.24, p[:, 1])
    back = 0.8 * ramp(0.16, 0.40, p[:, 2]) * ramp(1.50, 1.66, p[:, 1])
    return pack({'head': (1 - low) * (1 - back), 'tuft': (1 - low) * back, 'chest': low}, len(p))


hood = group(
    felt('hood', carve(0.016, COWL, blend(0.02, FACE, egg((0, 1.02, 0.0), (0.150, 0.110, 0.115)))), (-0.30, 1.02, -0.27), (0.30, 1.88, 0.45), (620, 270, 88), 'extra', hooded, hidden=True, voxel=0.0085),
    felt('hoodrim', meet(0.008, meet(0.008, grown(COWL, 0.013), plane((0, 0, -0.05), (0, 0, 1))), lambda p: np.abs(FACE(p)) - 0.014), (-0.28, 1.12, -0.29), (0.28, 1.66, -0.02), (300, 130, 0), 'edge', solid('head'), voxel=0.007)
)

HATS = {'pointed': pointed, 'slouch': slouch, 'tassel': tassel, 'hood': hood}

ROWS = [
    (1.232, 0.150, 0.142, 0.010, 104, 1),
    (1.196, 0.130, 0.122, 0.008, 126, 0),
    (1.152, 0.128, 0.118, 0.004, 148, 2),
    (1.112, 0.186, 0.136, 0.004, 150, 1),
    (1.078, 0.244, 0.152, 0.008, 138, 2),
    (1.020, 0.276, 0.168, 0.016, 112, 1),
    (0.930, 0.288, 0.186, 0.026, 90, 0),
    (0.800, 0.302, 0.206, 0.034, 82, 2),
    (0.650, 0.322, 0.230, 0.040, 82, 0),
    (0.480, 0.346, 0.268, 0.050, 86, 1),
    (0.330, 0.368, 0.304, 0.056, 90, 0),
    (0.235, 0.386, 0.328, 0.058, 93, 2)
]
COLUMNS = (17, 11, 7)


def gown(top, low, leg, shin, knee, soft):
    def f(p):
        out = trunk(p)
        fall = leg * (1 - ramp(low, top, p[:, 1]))
        lower = shin * (1 - ramp(low, knee, p[:, 1]))
        right = ramp(-soft, soft, p[:, 0])
        out['hips'] = out['hips'] * (1 - fall)
        for side, share in (('R', right), ('L', 1 - right)):
            out[f'leg{side}'] = fall * share * (1 - lower)
            out[f'shin{side}'] = fall * share * lower
        return pack(out, len(p))
    return f


falling = gown(0.72, 0.24, 0.62, 0.55, 0.50, 0.14)


def sheet(rows, columns, inset=0.0):
    points = np.zeros((len(rows), columns + 1, 3))
    for i, (y, wide, deep, back, open_, _) in enumerate(rows):
        turn = np.radians(np.linspace(-open_, open_, columns + 1))
        fall = 1 - ramp(0.40, 1.02, y)
        fold = 1 + 0.052 * fall * np.cos(turn * 6.4)
        points[i, :, 0] = np.sin(turn) * (wide * fold - inset)
        points[i, :, 1] = y + 0.012 * fall * np.cos(turn * 6.4 + 1.2)
        points[i, :, 2] = back + np.cos(turn) * (deep * fold - inset)
    return points


def net(rows, columns, flip):
    w = columns + 1
    faces = []
    for a in range(rows - 1):
        for b in range(columns):
            i, j, k, m = a * w + b, a * w + b + 1, (a + 1) * w + b, (a + 1) * w + b + 1
            faces += [(i, m, j), (i, k, m)] if flip else [(i, j, m), (i, m, k)]
    return np.array(faces)


def cloak(level):
    rows = [row for row in ROWS if row[5] >= level]
    columns = COLUMNS[level]
    outer = sheet(rows, columns)
    out = []
    flat = outer.reshape(-1, 3)
    way = np.stack([flat[:, 0] / 0.09, np.zeros(len(flat)), (flat[:, 2] - 0.02) / 0.05], 1)
    faces = net(len(rows), columns, False)
    normals = facing(flat, faces, len(flat))
    if (normals * way).sum() < 0:
        faces, normals = faces[:, ::-1], -normals
    out.append(Piece(flat, faces, normals, falling, 'extra'))
    lining = sheet(rows, columns, 0.016).reshape(-1, 3)
    out.append(Piece(lining, faces[:, ::-1], -normals, falling, 'edge', (0.92, 0.92, 0.92)))
    if level < 2:
        w, h = columns + 1, len(rows)
        ring = [i * w for i in range(h)] + [(h - 1) * w + j for j in range(1, w)] + [i * w + columns for i in range(h - 2, -1, -1)]
        a, b = flat[ring], lining[ring]
        count = len(ring)
        band = np.concatenate([a, b])
        strip = np.array([t for i in range(count - 1) for t in ((i, i + 1, count + i + 1), (i, count + i + 1, count + i))])
        middle = np.array((0, 0.75, 0.16))
        edge = facing(band, strip, len(band))
        if (edge * (band - middle)).sum() < 0:
            strip, edge = strip[:, ::-1], -edge
        out.append(Piece(band, strip, edge, falling, 'edge'))
    out += CLASP(level)
    return out


def brace(sign):
    x = lambda v: sign * v
    return chain([(x(0.017), 1.146, -0.1625), (x(0.024), 1.140, -0.1625), (x(0.024), 1.127, -0.1625), (x(0.032), 1.120, -0.1625), (x(0.024), 1.113, -0.1625), (x(0.024), 1.100, -0.1625), (x(0.017), 1.094, -0.1625)], [0.0036] * 7)


CLASP = group(
    felt('clasp', turned(coin((0, 1.120, -0.150), 0.046, 0.024, 0.010), (0, 1.120, -0.150), (-6, 0, 0)), (-0.06, 1.06, -0.18), (0.06, 1.18, -0.12), (70, 30, 0), 'plain', torso, voxel=0.004, tint=GOLD),
    felt('claspmark', turned(blend(0.0, brace(1), brace(-1), egg((0, 1.120, -0.1625), (0.0062, 0.0062, 0.0045))), (0, 1.120, -0.150), (-6, 0, 0)), (-0.05, 1.07, -0.18), (0.05, 1.17, -0.14), (130, 0, 0), 'ink', torso, voxel=0.0022),
    felt('claspchain', mirror(chain([(0.036, 1.122, -0.146), (0.085, 1.118, -0.140), (0.118, 1.122, -0.098)], [0.010, 0.011, 0.010])), (-0.15, 1.08, -0.17), (0.15, 1.16, -0.07), (90, 0, 0), 'edge', torso, voxel=0.004)
)

GEAR = {'cloak': cloak}


def robe(level):
    a, b = girth(0.80)
    steps = [(0.176, 0.240, 0.226, 0.176), (0.128, 0.274, 0.260, 0.128, 1), (0.119, 0.287, 0.274, 0.119), (0.131, 0.294, 0.281, 0.131, 1), (0.200, 0.278, 0.264, 0.200), (0.330, 0.256, 0.240, 0.330, 1), (0.480, 0.234, 0.214, 0.480), (0.640, 0.209, 0.183, 0.640, 1), (0.760, a + 0.016, b + 0.016, 0.760), (0.800, a + 0.012, b + 0.012, 0.800, 0)]
    for y, grow, v, in skim([s for s in TOP if s[0] > 0.84], level):
        c, d = girth(y)
        steps.append((y, c + grow + 0.003, d + grow + 0.003, v))
    out = [flared(steps, level, 'top', 0.70, 0.16, 0.60, 0.040, gown(0.70, 0.14, 0.72, 0.60, 0.40, 0.08))]
    if level < 2:
        belt = ringed(0.782, 0.190, 0.021, 'trim', level, name='torso', depth=0.86)
        out.append(belt)
        out.append(ringed(1.138, 0.084, 0.017, 'trim', level, name='torso'))
    return out


BELL = [step for step in SLEEVE if step[0] < 0.37] + [(0.386, 0.071, 0.386), (0.428, 0.083, 0.428, 1), (0.478, 0.104, 0.478)]
MOUTHS = [(0.478, 0.105, 0.478), (0.498, 0.117, 0.498, 1), (0.520, 0.124, 0.520), (0.527, 0.112, 0.527, 1), (0.500, 0.092, 0.500, 1), (0.452, 0.046, 0.452)]


def bell(level):
    return [piece for side in 'RL' for piece in (limb(BELL, level, 'x', side, 'top'), limb(MOUTHS, level, 'x', side, 'trim'))]


FLOW = blend(0.035, CHIN, egg((0, 1.195, -0.124), (0.112, 0.080, 0.084)), chain([(0, 1.180, -0.142), (0.004, 1.060, -0.176), (0.012, 0.950, -0.184), (0.030, 0.862, -0.176)], [0.092, 0.080, 0.052, 0.018], 0.02))


def flowing(p):
    low = 0.62 * (1 - ramp(0.90, 1.18, p[:, 1]))
    return pack({'head': 1 - low, 'chest': low}, len(p))


flow = strands('flow', carve(0.012, FLOW, MOUTH), (-0.27, 0.82, -0.29), (0.27, 1.47, 0.08), (420, 190, 60), flowing, shrink=None)
BEARDS = {'flow': flow}
