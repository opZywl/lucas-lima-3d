import numpy as np
from folk_field import blend, bumpy, carve, chain, egg, grown, hoop, meet, mirror, pill, plane, slab, turned
from folk_frame import pack, solid, tuft
from folk_hair import SKULL, inside
from folk_mesh import Piece, cast

OVAL = (1.0, 1.0, 0.98)


TIP = np.radians(-11)
HINGE = np.array((0, 1.49, 0.02))


def tipped(v, pivot=True):
    base = HINGE if pivot else 0
    q = v - base
    c, s = np.cos(-TIP), np.sin(-TIP)
    return np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1) + base + ((0, 0.022, 0) if pivot else 0)


def felt(key, field, low, high, targets, zone, skin=None, tint=(1, 1, 1), symmetric=True, voxel=0.0075, hidden=False, tilt=False):
    def make(level):
        if targets[level] <= 0:
            return []
        points, faces, normals = cast(key, field, low, high, targets, level, voxel, symmetric, inside(-0.03 if tilt else -0.012) if hidden else None)
        if tilt:
            points, normals = tipped(points), tipped(normals, False)
        return [Piece(points, faces, normals, skin or solid('head'), zone, tint)]
    return make


def group(*makers):
    return lambda level: [piece for maker in makers for piece in maker(level)]


def disc(c, big, thick, soft, bend=0.0, fall=0.0, oval=1.0):
    def f(p):
        x, y, z = p[:, 0] - c[0], p[:, 1] - c[1], (p[:, 2] - c[2]) / oval
        r = np.hypot(x, z)
        y = y + bend * x * x + fall * np.maximum(r - 0.19, 0)
        a, b = r - big + soft, np.abs(y) - thick / 2 + soft
        return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - soft
    return f


LOW, HIGH = (-0.27, 1.40, -0.27), (0.27, 1.76, 0.27)
UP = lambda y, lean=0.0: plane((0, y, 0), (0, -1, -lean))
DOME = meet(0.012, grown(SKULL, 0.034), UP(1.488, 0.10))

cap = group(
    felt('cap', blend(0.02, DOME, meet(0.012, egg((0, 1.53, 0.0), (0.216, 0.168, 0.214)), UP(1.488, 0.10))), LOW, HIGH, (260, 110, 40), 'extra', hidden=True, tilt=True),
    felt('visor', turned(disc((0, 1.512, -0.200), 0.150, 0.026, 0.012, 1.5, 0.0, 1.0), (0, 1.512, -0.2), (9, 0, 0)), (-0.18, 1.42, -0.38), (0.18, 1.56, -0.03), (170, 80, 26), 'edge', tilt=True),
    felt('button', egg((0, 1.690, 0.004), (0.022, 0.014, 0.022)), (-0.04, 1.66, -0.04), (0.04, 1.72, 0.05), (50, 0, 0), 'edge', voxel=0.005, tilt=True)
)
KNIT = blend(0.03, DOME, egg((0, 1.605, 0.008), (0.172, 0.125, 0.170)))
FOLD = hoop((0, 1.512, 0.004), 0.196, 0.031, 1, (1, 1.25, 0.98))
beanie = group(
    felt('beanie', KNIT, LOW, HIGH, (240, 100, 36), 'extra', hidden=True),
    felt('fold', FOLD, (-0.26, 1.45, -0.26), (0.26, 1.57, 0.26), (260, 110, 40), 'edge'),
    felt('pompom', bumpy(egg((0, 1.775, 0.012), 0.062), 0.006, 90.0), (-0.09, 1.69, -0.08), (0.09, 1.86, 0.10), (150, 60, 20), 'edge', solid('tuft'))
)
skullcap = group(felt('beanie', KNIT, LOW, HIGH, (240, 100, 36), 'extra', hidden=True), felt('fold', FOLD, (-0.26, 1.45, -0.26), (0.26, 1.57, 0.26), (260, 110, 40), 'extra', tint=(0.86, 0.86, 0.86)))
flaps = group(
    felt('beanie', KNIT, LOW, HIGH, (240, 100, 36), 'extra', hidden=True),
    felt('fur', blend(0.035, FOLD, turned(egg((0, 1.572, -0.196), (0.128, 0.066, 0.036)), (0, 1.572, -0.196), (-10, 0, 0)), mirror(egg((0.226, 1.385, 0.020), (0.036, 0.112, 0.074)))), (-0.30, 1.23, -0.28), (0.30, 1.68, 0.26), (420, 190, 64), 'edge')
)
straw = group(
    felt('strawtop', meet(0.02, egg((0, 1.530, 0.004), (0.216, 0.178, 0.212)), UP(1.490, 0.06)), LOW, HIGH, (190, 84, 30), 'extra', hidden=True, tilt=True),
    felt('strawband', hoop((0, 1.528, 0.004), 0.196, 0.024, 1, (1, 1.2, 0.98)), (-0.25, 1.48, -0.25), (0.25, 1.58, 0.25), (200, 90, 0), 'edge', tilt=True),
    felt('strawbrim', disc((0, 1.500, 0.004), 0.355, 0.026, 0.012, 0.75, 0.0, 0.97), (-0.40, 1.36, -0.38), (0.40, 1.54, 0.38), (300, 140, 50), 'extra', tint=(0.96, 0.96, 0.96), tilt=True)
)
bucket = group(
    felt('bucket', meet(0.02, blend(0.02, DOME, meet(0.03, egg((0, 1.50, 0.004), (0.220, 0.24, 0.216)), plane((0, 1.695, 0), (0, 1, 0)))), UP(1.49)), LOW, HIGH, (220, 96, 34), 'extra', hidden=True, tilt=True),
    felt('bucketbrim', disc((0, 1.512, 0.004), 0.292, 0.030, 0.012, 0.0, 0.5, 0.98), (-0.34, 1.38, -0.34), (0.34, 1.56, 0.34), (300, 140, 48), 'extra', tint=(0.9, 0.9, 0.9), tilt=True)
)
ranger = group(
    felt('rangertop', meet(0.02, carve(0.04, blend(0.04, egg((0, 1.55, 0.004), (0.202, 0.205, 0.206)), egg((0, 1.66, 0.02), (0.13, 0.085, 0.16))), egg((0, 1.785, -0.01), (0.040, 0.055, 0.17))), UP(1.490)), LOW, (0.27, 1.80, 0.27), (280, 120, 40), 'extra', hidden=True, tilt=True),
    felt('rangerband', hoop((0, 1.530, 0.004), 0.197, 0.022, 1, (1, 1.3, 0.99)), (-0.25, 1.48, -0.25), (0.25, 1.58, 0.25), (200, 90, 0), 'edge', tilt=True),
    felt('rangerbrim', lambda p: disc((0, 1.498, 0.004), 0.330, 0.028, 0.013, -0.85, 0.0, 1.06)(p + np.stack([p[:, 0] * 0, 0.9 * np.minimum(p[:, 2], 0) ** 2, p[:, 2] * 0], 1)), (-0.38, 1.40, -0.40), (0.38, 1.66, 0.40), (320, 150, 52), 'extra', tint=(0.94, 0.94, 0.94), tilt=True)
)
HOOD = [(0, 1.52, 0.004), (0, 1.63, 0.012), (0.035, 1.735, 0.050), (0.120, 1.775, 0.105), (0.205, 1.715, 0.150)]
gorro = group(
    felt('gorro', blend(0.03, DOME, chain(HOOD, [0.198, 0.158, 0.105, 0.062, 0.030], 0.03)), LOW, (0.29, 1.86, 0.30), (320, 140, 48), 'extra', tuft((0, 1.62, 0.01), (0.20, 1.72, 0.15)), symmetric=False, hidden=True),
    felt('gorrotrim', bumpy(FOLD, 0.004, 70.0), (-0.26, 1.45, -0.26), (0.26, 1.57, 0.26), (300, 130, 44), 'white'),
    felt('gorropom', bumpy(egg((0.222, 1.688, 0.158), 0.052), 0.005, 95.0), (0.14, 1.60, 0.08), (0.30, 1.77, 0.24), (130, 56, 18), 'white', solid('tuft'), symmetric=False)
)
band = felt('band', hoop((0, 1.520, 0.004), 0.196, 0.023, 1, (1, 1.45, 0.98)), (-0.25, 1.46, -0.25), (0.25, 1.58, 0.25), (260, 120, 44), 'extra')
ARC = meet(0.01, hoop((0, 1.415, 0.01), 0.244, 0.017, 2, (0.97, 1.08, 1.4)), UP(1.40))
muffs = group(
    felt('arc', ARC, (-0.28, 1.36, -0.05), (0.28, 1.72, 0.07), (170, 80, 30), 'edge', voxel=0.006),
    felt('pads', mirror(blend(0.01, egg((0.236, 1.388, 0.014), (0.040, 0.072, 0.070)), egg((0.262, 1.388, 0.014), (0.026, 0.046, 0.044)))), (-0.31, 1.29, -0.08), (0.31, 1.48, 0.11), (280, 120, 44), 'extra')
)
PETALS = [(0.178 + 0.040 * np.cos(a) * 0.45, 1.545 + 0.040 * np.sin(a), -0.125 - 0.040 * np.cos(a) * 0.8) for a in np.arange(5) * 2 * np.pi / 5 + 0.3]
flower = group(
    felt('petals', blend(0.004, *[egg(p, (0.022, 0.030, 0.028)) for p in PETALS]), (0.08, 1.45, -0.22), (0.27, 1.64, -0.04), (240, 100, 30), 'extra', symmetric=False, voxel=0.005),
    felt('heart', egg((0.194, 1.545, -0.135), (0.020, 0.020, 0.020)), (0.15, 1.50, -0.18), (0.24, 1.59, -0.09), (50, 24, 0), 'edge', symmetric=False, voxel=0.005)
)
bow = group(
    felt('bow', mirror(turned(blend(0.02, egg((0.070, 1.690, -0.02), (0.060, 0.048, 0.030)), egg((0.040, 1.684, -0.02), (0.030, 0.026, 0.024))), (0.05, 1.69, -0.02), (0, 0, 14))), (-0.16, 1.61, -0.08), (0.16, 1.77, 0.05), (220, 96, 34), 'extra', voxel=0.006),
    felt('knot', egg((0, 1.683, -0.024), (0.026, 0.028, 0.028)), (-0.05, 1.63, -0.07), (0.05, 1.73, 0.03), (60, 28, 0), 'edge', voxel=0.005)
)
cook = group(
    felt('cookband', meet(0.01, grown(hoop((0, 1.545, 0.004), 0.170, 0.036, 1, (1, 1.7, 0.98)), 0.0), UP(1.485)), (-0.25, 1.45, -0.25), (0.25, 1.64, 0.25), (240, 110, 40), 'white'),
    felt('cookpuff', bumpy(egg((0, 1.690, 0.006), (0.245, 0.105, 0.238)), 0.010, 26.0), (-0.29, 1.55, -0.28), (0.29, 1.84, 0.29), (300, 130, 44), 'white')
)
HATS = {'cap': cap, 'beanie': beanie, 'skullcap': skullcap, 'flaps': flaps, 'straw': straw, 'bucket': bucket, 'ranger': ranger, 'gorro': gorro, 'cook': cook, 'band': band, 'muffs': muffs, 'flower': flower, 'bow': bow}

EYE = (0.084, 1.414, -0.207)
rims = mirror(blend(0.004, hoop(EYE, 0.060, 0.0095, 2), pill((0, 1.424, -0.222), (0.030, 1.420, -0.215), 0.0075), chain([(0.130, 1.424, -0.196), (0.196, 1.412, -0.110), (0.219, 1.405, 0.006)], [0.0075, 0.0075, 0.007])))
glasses = felt('glasses', rims, (-0.25, 1.33, -0.25), (0.25, 1.49, 0.04), (420, 170, 0), 'edge', voxel=0.005)
shades = felt('shades', mirror(blend(0.006, slab(EYE, (0.068, 0.050, 0.016), 0.016), pill((0, 1.430, -0.220), (0.030, 1.426, -0.214), 0.009), chain([(0.128, 1.430, -0.198), (0.198, 1.414, -0.110), (0.221, 1.405, 0.006)], [0.012, 0.010, 0.007]))), (-0.25, 1.33, -0.25), (0.25, 1.49, 0.04), (320, 150, 44), 'ink', voxel=0.0055)
FACE = {'glasses': glasses, 'shades': shades}
