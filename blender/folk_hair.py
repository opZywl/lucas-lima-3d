import numpy as np
from folk_field import blend, bumpy, carve, chain, egg, grown, meet, mirror, pill, plane, ramp, size, slab, turned
from folk_frame import HEAD, pack, solid, tuft
from folk_mesh import Piece, cast

CORE = np.array((0, 1.415, 0.004), 'f8')
ROUND = np.array((0.208, 0.232, 0.204), 'f8')
SKULL = blend(0.06, egg(CORE, ROUND), egg((0, 1.325, -0.008), (0.196, 0.155, 0.186)))


def line(front, side, back):
    def f(p):
        h = np.interp(p[:, 2], (-0.22, -0.13, -0.02, 0.05, 0.20), (front, front - 0.01, (front + side) / 2 - 0.03, side - 0.06, back))
        return (h - p[:, 1]) * 0.82
    return f


def cover(thick, front=1.525, side=1.40, back=1.245, soft=0.026):
    return meet(soft, grown(SKULL, thick), line(front, side, back))


def under(p):
    way = p - CORE
    far = 1 / np.maximum(size(way / ROUND), 1e-6)
    brim = 1.488 - p[:, 2] * 0.10
    press = ramp(brim - 0.022, brim + 0.028, p[:, 1])
    fit = np.minimum(1, far * 1.02)
    return press * (1 - fit)


def inside(depth=-0.014):
    return lambda p: SKULL(p) < depth


def strands(key, field, low, high, targets, skin=None, zone='hair', tint=(1, 1, 1), symmetric=True, voxel=0.0085, shrink=under, hidden=True):
    def make(level):
        if targets[level] <= 0:
            return []
        points, faces, normals = cast(key, field, low, high, targets, level, voxel, symmetric, inside() if hidden else None)
        return [Piece(points, faces, normals, skin or solid('head'), zone, tint, None, shrink)]
    return make


LOW, HIGH = (-0.30, 1.16, -0.30), (0.30, 1.76, 0.30)



def lock(turn, up, reach, big, sweep=0.0, small=0.012, base=0.9):
    a, b = np.radians(turn), np.radians(up)
    way = np.array((np.sin(a) * np.cos(b), np.sin(b), -np.cos(a) * np.cos(b)))
    start = CORE + way * ROUND * base
    aside = np.array((np.cos(a), 0.0, np.sin(a)))
    middle = start + way * reach * 0.62 + aside * sweep * 0.45
    end = start + way * reach * 0.92 + aside * sweep + np.array((0, -0.30 * reach, 0))
    return chain([start, middle, end], [big, big * 0.86, small], 0.01)


SIDEBURN = mirror(egg((0.196, 1.375, -0.050), (0.022, 0.062, 0.034)))
crop = strands('crop', blend(0.018, blend(0.03, cover(0.030, 1.535, 1.39, 1.235), SIDEBURN), *[lock(t, u, r, b, s) for t, u, r, b, s in ((-34, 40, 0.075, 0.066, 0.045), (-8, 44, 0.085, 0.070, 0.05), (20, 42, 0.080, 0.066, 0.05), (44, 38, 0.060, 0.058, 0.04), (-20, 66, 0.07, 0.075, 0.04), (30, 68, 0.065, 0.075, 0.04), (150, 60, 0.055, 0.075, 0.03), (-150, 62, 0.05, 0.075, 0.03))]), LOW, HIGH, (380, 160, 48), symmetric=False)
quiff = strands('quiff', blend(0.022, blend(0.03, cover(0.024, 1.54, 1.39, 1.235), SIDEBURN), chain([(-0.12, 1.585, -0.135), (-0.03, 1.690, -0.185), (0.09, 1.735, -0.150), (0.150, 1.705, -0.085)], [0.055, 0.082, 0.072, 0.022], 0.03), chain([(0.12, 1.60, -0.12), (0.05, 1.690, -0.10), (-0.04, 1.725, -0.03), (-0.09, 1.700, 0.05)], [0.060, 0.080, 0.074, 0.040], 0.03), egg((0, 1.635, 0.05), (0.150, 0.060, 0.130))), LOW, (0.3, 1.86, 0.3), (420, 180, 54), symmetric=False)
side = strands('side', blend(0.018, blend(0.03, cover(0.028, 1.545, 1.37, 1.225), SIDEBURN), chain([(0.105, 1.630, -0.125), (0.0, 1.632, -0.185), (-0.115, 1.575, -0.185), (-0.196, 1.490, -0.110)], [0.060, 0.064, 0.056, 0.016], 0.03), chain([(0.12, 1.645, -0.05), (0.0, 1.680, -0.10), (-0.12, 1.645, -0.11), (-0.215, 1.560, -0.035)], [0.062, 0.066, 0.060, 0.020], 0.03), egg((0.03, 1.640, 0.055), (0.155, 0.056, 0.130))), LOW, (0.3, 1.80, 0.3), (440, 190, 56), symmetric=False)

SPIKES = [(0, 58, 0.115), (38, 52, 0.105), (-38, 52, 0.105), (90, 48, 0.105), (-90, 48, 0.105), (140, 40, 0.11), (-140, 40, 0.11), (180, 44, 0.115), (0, 88, 0.11), (180, 74, 0.11), (62, 22, 0.085), (-62, 22, 0.085)]


def spike(turn, up, reach):
    a, b = np.radians(turn), np.radians(up)
    way = np.array((np.sin(a) * np.cos(b), np.sin(b), -np.cos(a) * np.cos(b)))
    start = CORE + way * ROUND * 0.86
    lean = np.array((0, 0.35, 0.18))
    way = way + lean * 0.5
    return pill(start, start + way / np.linalg.norm(way) * (reach + 0.05), 0.072, 0.010)


spiky = strands('spiky', blend(0.022, cover(0.018), *[spike(*s) for s in SPIKES]), LOW, (0.32, 1.84, 0.32), (440, 220, 64))
afro = strands('afro', meet(0.04, bumpy(egg((0, 1.500, 0.035), (0.315, 0.290, 0.285)), 0.012, 34.0), line(1.525, 1.30, 1.235)), (-0.36, 1.16, -0.32), (0.36, 1.84, 0.36), (440, 200, 60), voxel=0.011)


def fibonacci(count):
    i = np.arange(count) + 0.5
    y = 1 - 2 * i / count
    r = np.sqrt(1 - y * y)
    a = i * 2.399963
    return np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)


KNOTS = [CORE + w * (ROUND + 0.012) for w in fibonacci(58)]
KNOTS = [k for k in KNOTS if line(1.545, 1.33, 1.235)(k[None])[0] < 0.004]
curls = strands('curls', blend(0.012, cover(0.012), *[egg(k, 0.050 + 0.010 * np.sin(i * 2.3)) for i, k in enumerate(KNOTS)]), LOW, (0.32, 1.78, 0.32), (560, 240, 60), symmetric=False)

FACE = egg((0, 1.345, -0.235), (0.150, 0.200, 0.135))


def curtain(low, wide=0.246, deep=0.236, fringe=1.525):
    body = blend(0.05, egg((0, 1.425, 0.020), (wide, 0.262, deep)), meet(0.03, egg((0, 1.31, 0.045), (wide + 0.006, 0.24, deep - 0.02)), plane((0, low, 0), (0, -1, 0))))
    return carve(0.028, meet(0.03, body, plane((0, low, 0), (0, -1, 0))), blend(0.03, FACE, slab((0, 1.24, -0.22), (0.135, 0.22, 0.16), 0.04)))


bob = strands('bob', blend(0.03, curtain(1.205), turned(egg((0, 1.560, -0.165), (0.175, 0.060, 0.060)), (0, 1.56, -0.165), (10, 0, 0))), (-0.32, 1.12, -0.28), (0.32, 1.74, 0.3), (420, 190, 60))
long = strands('long', blend(0.05, curtain(1.17), meet(0.04, egg((0, 1.16, 0.128), (0.205, 0.30, 0.070)), plane((0, 0.96, 0), (0, -1, 0)))), (-0.32, 0.90, -0.28), (0.32, 1.74, 0.3), (460, 200, 64), skin=lambda p: pack({'head': 1 - 0.55 * ramp(1.18, 0.98, p[:, 1]), 'tuft': 0.30 * ramp(1.18, 0.98, p[:, 1]), 'chest': 0.25 * ramp(1.18, 0.98, p[:, 1])}, len(p)))


def ripple(f, amount, pitch):
    return lambda p: f(p) - amount * np.sin(p[:, 1] * pitch + 2.2 * np.cos(np.arctan2(p[:, 0], p[:, 2]) * 3))


wavy = strands('wavy', ripple(blend(0.05, curtain(1.10, 0.262, 0.245), meet(0.04, egg((0, 1.17, 0.125), (0.235, 0.26, 0.085)), plane((0, 0.99, 0), (0, -1, 0))), egg((0.05, 1.645, -0.05), (0.17, 0.05, 0.13))), 0.010, 62.0), (-0.34, 0.92, -0.28), (0.34, 1.76, 0.32), (560, 240, 64), symmetric=False, skin=lambda p: pack({'head': 1 - 0.5 * ramp(1.18, 1.0, p[:, 1]), 'tuft': 0.28 * ramp(1.18, 1.0, p[:, 1]), 'chest': 0.22 * ramp(1.18, 1.0, p[:, 1])}, len(p)))

TIGHT = blend(0.02, cover(0.024, 1.555, 1.39, 1.235), chain([(-0.02, 1.615, -0.145), (-0.115, 1.580, -0.150), (-0.196, 1.470, -0.075)], [0.040, 0.046, 0.018], 0.02), chain([(0.02, 1.615, -0.145), (0.115, 1.580, -0.150), (0.196, 1.470, -0.075)], [0.040, 0.046, 0.018], 0.02))
TIE = (0, 1.545, 0.205)
tail = chain([TIE, (0, 1.545, 0.285), (0, 1.44, 0.345), (0, 1.30, 0.330), (0, 1.215, 0.300)], [0.042, 0.062, 0.068, 0.050, 0.014], 0.02)
pony = [
    strands('tight', TIGHT, LOW, HIGH, (240, 100, 36)),
    strands('pony', tail, (-0.10, 1.14, 0.12), (0.10, 1.66, 0.45), (170, 80, 30), skin=tuft((0, 1.545, 0.20), (0, 1.28, 0.34)), shrink=None, hidden=False),
    strands('ponytie', egg((0, 1.545, 0.222), (0.052, 0.052, 0.022)), (-0.08, 1.47, 0.18), (0.08, 1.62, 0.26), (70, 30, 0), zone='trim', shrink=None, hidden=False, voxel=0.006)
]
twist = mirror(chain([(0.205, 1.43, 0.055), (0.262, 1.40, 0.070), (0.285, 1.31, 0.060), (0.275, 1.215, 0.040)], [0.036, 0.056, 0.056, 0.012], 0.02))
pigtails = [
    strands('fringe', blend(0.03, cover(0.020, 1.52, 1.38, 1.235), turned(egg((0, 1.572, -0.150), (0.165, 0.055, 0.062)), (0, 1.572, -0.15), (8, 0, 0))), LOW, HIGH, (300, 130, 44)),
    strands('pigtails', twist, (-0.36, 1.15, -0.05), (0.36, 1.50, 0.16), (260, 120, 44), skin=lambda p: pack({'head': 1 - 0.7 * ramp(1.44, 1.24, p[:, 1]), 'tuft': 0.7 * ramp(1.44, 1.24, p[:, 1])}, len(p)), shrink=None, hidden=False),
    strands('pigties', mirror(egg((0.226, 1.425, 0.060), (0.020, 0.044, 0.044))), (-0.27, 1.36, 0), (0.27, 1.49, 0.12), (110, 50, 0), zone='trim', shrink=None, hidden=False, voxel=0.006)
]
buns = [strands('fringe', blend(0.03, cover(0.020, 1.52, 1.38, 1.235), turned(egg((0, 1.572, -0.150), (0.165, 0.055, 0.062)), (0, 1.572, -0.15), (8, 0, 0))), LOW, HIGH, (300, 130, 44)), strands('buns', mirror(egg((0.150, 1.655, 0.040), (0.082, 0.078, 0.082))), (-0.26, 1.54, -0.08), (0.26, 1.76, 0.16), (220, 100, 40), hidden=False)]
topbun = [strands('tight', TIGHT, LOW, HIGH, (240, 100, 36)), strands('topbun', blend(0.02, egg((0, 1.715, 0.070), (0.090, 0.080, 0.088)), egg((0, 1.655, 0.062), (0.060, 0.030, 0.060))), (-0.12, 1.58, -0.05), (0.12, 1.83, 0.19), (150, 70, 26), hidden=False)]
bowl = strands('bowl', blend(0.014, meet(0.022, grown(SKULL, 0.044), line(1.500, 1.42, 1.27)), *[lock(t, 33, 0.055, 0.050, 0.0, 0.020) for t in (-48, -16, 16, 48)]), LOW, HIGH, (340, 150, 46))
ring = strands('ring', carve(0.03, blend(0.03, cover(0.022, 1.60, 1.335, 1.235), mirror(egg((0.205, 1.42, 0.06), (0.046, 0.085, 0.095)))), blend(0.03, egg((0, 1.66, -0.03), (0.175, 0.165, 0.205)), slab((0, 1.60, -0.20), (0.30, 0.19, 0.14), 0.03))), LOW, HIGH, (300, 130, 40))
crest = strands('crest', blend(0.02, cover(0.010, 1.53, 1.39, 1.245), chain([(0, 1.605, -0.150), (0, 1.690, -0.085), (0, 1.715, 0.02), (0, 1.660, 0.135), (0, 1.52, 0.205)], [0.046, 0.066, 0.070, 0.062, 0.040], 0.02)), LOW, (0.3, 1.82, 0.3), (360, 160, 50))
braid = [strands('tight', TIGHT, LOW, HIGH, (240, 100, 36)), strands('braid', blend(0.006, *[egg((0.012 * (-1) ** i, 1.36 - i * 0.056, 0.232 - 0.006 * i), (0.050 - 0.003 * i, 0.040, 0.044 - 0.003 * i)) for i in range(7)]), (-0.10, 0.94, 0.12), (0.10, 1.44, 0.30), (240, 100, 34), symmetric=False, skin=tuft((0, 1.38, 0.22), (0, 1.04, 0.20)), shrink=None, hidden=False)]

MOUTH = egg((0, 1.302, -0.195), (0.066, 0.030, 0.10))
CHIN = meet(0.02, meet(0.02, grown(SKULL, 0.026), lambda p: p[:, 1] - np.interp(np.abs(p[:, 0]), (0, 0.10, 0.17, 0.21), (1.342, 1.335, 1.372, 1.43))), lambda p: p[:, 2] - 0.015)
beard = strands('beard', carve(0.012, blend(0.03, CHIN, egg((0, 1.205, -0.120), (0.115, 0.070, 0.085))), MOUTH), (-0.27, 1.08, -0.28), (0.27, 1.47, 0.08), (340, 150, 48), shrink=None)
goatee = strands('goatee', carve(0.010, blend(0.02, egg((0, 1.232, -0.165), (0.062, 0.050, 0.042)), mirror(pill((0.0, 1.335, -0.200), (0.072, 1.310, -0.176), 0.017, 0.013))), egg((0, 1.300, -0.19), (0.050, 0.022, 0.10))), (-0.13, 1.14, -0.26), (0.13, 1.38, -0.08), (170, 80, 26), shrink=None, voxel=0.006)
moustache = strands('moustache', mirror(chain([(0.0, 1.334, -0.208), (0.048, 1.330, -0.200), (0.094, 1.342, -0.176)], [0.022, 0.024, 0.009], 0.01)), (-0.13, 1.27, -0.25), (0.13, 1.38, -0.12), (140, 64, 24), shrink=None, hidden=False, voxel=0.005)


def joined(parts):
    return (lambda level: [piece for part in parts for piece in part(level)]) if isinstance(parts, list) else parts


STYLES = {name: joined(part) for name, part in {
    'crop': crop, 'quiff': quiff, 'sweep': side, 'spiky': spiky, 'afro': afro, 'curls': curls, 'bob': bob, 'long': long, 'wavy': wavy, 'pony': pony,
    'pigtails': pigtails, 'buns': buns, 'topbun': topbun, 'bowl': bowl, 'ring': ring, 'crest': crest, 'braid': braid
}.items()}
BEARDS = {'beard': beard, 'goatee': goatee, 'moustache': moustache}
