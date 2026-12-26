import numpy as np
from folk_field import blend, bumpy, chain, egg, hoop, meet, mirror, pill, plane, size, slab, turned
from folk_frame import solid, torso
from folk_hats import felt, group
from folk_mesh import Piece, ZONE, loft, unit

scarf = group(
    felt('scarf', blend(0.02, hoop((0, 1.142, -0.004), 0.104, 0.040, 1, (1.05, 1.0, 1.0)), egg((0.045, 1.095, -0.130), (0.042, 0.040, 0.034))), (-0.18, 1.04, -0.20), (0.18, 1.21, 0.17), (320, 150, 54), 'extra', torso, symmetric=False),
    felt('scarftail', blend(0.0, turned(slab((0.052, 0.985, -0.165), (0.034, 0.105, 0.013), 0.012), (0.052, 1.09, -0.15), (-7, 0, 6)), turned(slab((0.010, 1.010, -0.158), (0.030, 0.085, 0.012), 0.011), (0.03, 1.09, -0.15), (-7, 0, -12))), (-0.08, 0.85, -0.22), (0.12, 1.12, -0.11), (170, 80, 30), 'extra', torso, symmetric=False, voxel=0.006, tint=(0.92, 0.92, 0.92))
)
STRAP = mirror(chain([(0.088, 1.085, 0.130), (0.098, 1.128, 0.030), (0.100, 1.075, -0.095), (0.106, 0.96, -0.146), (0.120, 0.84, -0.142), (0.176, 0.80, -0.040), (0.170, 0.81, 0.120)], [0.017] * 7, 0.004))
backpack = group(
    felt('pack', blend(0.03, slab((0, 0.915, 0.240), (0.140, 0.165, 0.080), 0.055), egg((0, 1.055, 0.235), (0.125, 0.060, 0.075))), (-0.18, 0.72, 0.13), (0.18, 1.14, 0.35), (260, 120, 48), 'extra', torso),
    felt('pocket', slab((0, 0.845, 0.318), (0.096, 0.070, 0.036), 0.030), (-0.13, 0.75, 0.25), (0.13, 0.94, 0.38), (110, 50, 0), 'edge', torso),
    felt('roll', pill((-0.150, 1.120, 0.215), (0.150, 1.120, 0.215), 0.056), (-0.24, 1.04, 0.13), (0.24, 1.20, 0.30), (150, 70, 26), 'trim', torso),
    felt('packstrap', STRAP, (-0.22, 0.76, -0.19), (0.22, 1.17, 0.17), (360, 150, 0), 'edge', torso, voxel=0.007)
)
satchel = group(
    felt('satchel', slab((-0.232, 0.625, 0.010), (0.044, 0.085, 0.110), 0.030), (-0.30, 0.52, -0.12), (-0.17, 0.73, 0.14), (150, 70, 28), 'extra', solid('hips'), symmetric=False),
    felt('sling', chain([(-0.225, 0.70, 0.04), (-0.196, 0.80, -0.060), (-0.095, 0.965, -0.152), (0.055, 1.098, -0.096), (0.098, 1.128, 0.010), (0.045, 1.06, 0.118), (-0.095, 0.90, 0.168), (-0.200, 0.76, 0.095), (-0.225, 0.70, 0.04)], [0.015] * 9, 0.004), (-0.26, 0.66, -0.19), (0.14, 1.17, 0.21), (300, 130, 0), 'edge', torso, symmetric=False, voxel=0.007)
)


def torus(y, big, small, arcs, zones, skin):
    def make(level):
        turn, each = (9, 7, 5)[level], (3, 2, 1)[level]
        out = []
        for i in range(arcs):
            theta = np.linspace(i, i + 1, each + 1) / arcs * 2 * np.pi
            phi = np.linspace(0, 2 * np.pi, turn + 1)
            t, f = np.meshgrid(theta, phi, indexing='ij')
            way = np.stack([np.sin(t), np.zeros_like(t), np.cos(t)], -1)
            normals = way * np.cos(f)[..., None] + np.array([0, 1, 0]) * np.sin(f)[..., None]
            points = (way * big + normals * small).reshape(-1, 3) + (0, y, 0)
            w = turn + 1
            faces = [t for a in range(each) for b in range(turn) for t in ((a * w + b, (a + 1) * w + b + 1, (a + 1) * w + b), (a * w + b, a * w + b + 1, (a + 1) * w + b + 1))]
            out.append(Piece(points, right(points, faces, normals.reshape(-1, 3)), normals.reshape(-1, 3), skin, zones[i % len(zones)]))
        return out
    return make


def right(points, faces, normals):
    faces = np.array(faces)
    a, b, c = (points[faces[:, i]] for i in range(3))
    flat = np.cross(b - a, c - a)
    keep = np.linalg.norm(flat, axis=1) > 1e-10
    faces, flat = faces[keep], flat[keep]
    turned_over = (flat * normals[faces[:, 0]]).sum(1) < 0
    faces[turned_over] = faces[turned_over][:, ::-1]
    return faces


float_ring = torus(0.705, 0.228, 0.062, 8, ('extra', 'white'), torso)


def panels(radius, zones, bone='prop'):
    def make(level):
        rows, each = (8, 6, 4)[level], (2, 2, 1)[level]
        out = []
        for i in range(len(zones)):
            theta = np.linspace(i, i + 1, each + 1) / len(zones) * 2 * np.pi
            phi = np.linspace(0, np.pi, rows + 1)
            t, f = np.meshgrid(theta, phi, indexing='ij')
            normals = np.stack([np.sin(f) * np.cos(t), np.cos(f), np.sin(f) * np.sin(t)], -1).reshape(-1, 3)
            w = rows + 1
            faces = [t for a in range(each) for b in range(rows) for t in ((a * w + b, (a + 1) * w + b + 1, (a + 1) * w + b), (a * w + b, a * w + b + 1, (a + 1) * w + b + 1))]
            points = normals * radius
            out.append(Piece(points, right(points, faces, normals), normals, solid(bone), zones[i]))
        return out
    return make


def item(key, field, reach, targets, zone, tint=(1, 1, 1), voxel=0.005, symmetric=True, bone='prop'):
    low, high = reach
    return felt(key, field, low, high, targets, zone, solid(bone), tint, symmetric, voxel)


phone = group(
    item('phone', slab((0, 0, 0), (0.040, 0.076, 0.012), 0.011), ((-0.06, -0.09, -0.03), (0.06, 0.09, 0.03)), (110, 50, 20), 'item'),
    item('screen', slab((0, 0.002, 0.008), (0.033, 0.066, 0.007), 0.005), ((-0.05, -0.08, -0.01), (0.05, 0.08, 0.03)), (60, 24, 0), 'plain', (0.72, 0.92, 1.0), 0.004)
)
camera = group(
    item('camera', blend(0.01, slab((0, 0, 0), (0.088, 0.056, 0.036), 0.018), slab((0.018, 0.058, 0), (0.034, 0.022, 0.026), 0.012)), ((-0.11, -0.08, -0.06), (0.11, 0.1, 0.06)), (170, 80, 28), 'item', symmetric=False),
    item('lens', meet(0.006, lambda p: np.hypot(p[:, 0], p[:, 1]) - 0.040, lambda p: np.abs(p[:, 2] + 0.048) - 0.034), ((-0.06, -0.06, -0.10), (0.06, 0.06, 0.0)), (120, 56, 0), 'ink'),
    item('flash', egg((-0.056, 0.030, -0.036), (0.016, 0.012, 0.010)), ((-0.08, 0.01, -0.06), (-0.03, 0.05, -0.02)), (30, 0, 0), 'white', voxel=0.004, symmetric=False)
)
icecream = group(
    item('cone', pill((0, -0.105, 0), (0, 0.010, 0), 0.010, 0.044), ((-0.07, -0.13, -0.07), (0.07, 0.07, 0.07)), (90, 44, 18), 'plain', (0.86, 0.52, 0.20)),
    item('scoop', bumpy(egg((0, 0.040, 0), (0.056, 0.050, 0.056)), 0.003, 80), ((-0.08, -0.03, -0.08), (0.08, 0.11, 0.08)), (120, 56, 20), 'item'),
    item('scoop2', bumpy(egg((0.006, 0.106, 0), (0.047, 0.044, 0.047)), 0.003, 80), ((-0.07, 0.04, -0.07), (0.07, 0.17, 0.07)), (100, 46, 0), 'edge', symmetric=False)
)
cup = group(
    item('cup', meet(0.008, lambda p: np.hypot(p[:, 0], p[:, 2]) - 0.040 - 0.10 * p[:, 1], lambda p: np.abs(p[:, 1]) - 0.066), ((-0.07, -0.09, -0.07), (0.07, 0.09, 0.07)), (120, 56, 24), 'item'),
    item('lid', meet(0.006, lambda p: np.hypot(p[:, 0], p[:, 2]) - 0.053, lambda p: np.abs(p[:, 1] - 0.072) - 0.010), ((-0.07, 0.05, -0.07), (0.07, 0.10, 0.07)), (90, 40, 0), 'white'),
    item('sip', pill((0.010, 0.07, 0), (0.030, 0.165, 0), 0.008), ((-0.02, 0.05, -0.03), (0.06, 0.19, 0.03)), (50, 20, 0), 'edge', voxel=0.004, symmetric=False)
)
gift = group(
    item('gift', slab((0, 0, 0), (0.175, 0.140, 0.150), 0.022), ((-0.2, -0.17, -0.18), (0.2, 0.17, 0.18)), (150, 80, 36), 'item', voxel=0.009),
    item('ribbon', blend(0.0, slab((0, 0, 0), (0.032, 0.147, 0.157), 0.010), slab((0, 0, 0), (0.182, 0.147, 0.030), 0.010)), ((-0.2, -0.17, -0.18), (0.2, 0.17, 0.18)), (220, 110, 0), 'edge', voxel=0.007),
    item('giftbow', mirror(blend(0.01, egg((0.052, 0.180, 0), (0.050, 0.036, 0.030)), egg((0, 0.162, 0), (0.026, 0.026, 0.026)))), ((-0.12, 0.12, -0.05), (0.12, 0.23, 0.05)), (160, 70, 0), 'edge', voxel=0.006)
)
sheet = item('sheet', lambda p: slab((0, 0, 0), (0.190, 0.125, 0.009), 0.006)(p + np.stack([p[:, 0] * 0, p[:, 1] * 0, 0.028 * np.abs(((p[:, 0] / 0.127 + 0.5) % 1) - 0.5) * 2], 1)), ((-0.21, -0.14, -0.05), (0.21, 0.14, 0.03)), (160, 80, 30), 'item', voxel=0.006, symmetric=False)
stick = group(
    item('stick', pill((0, 0.0, 0.14), (0, 0.20, -0.66), 0.009, 0.007), ((-0.03, -0.05, -0.70), (0.03, 0.25, 0.18)), (60, 30, 14), 'plain', (0.50, 0.25, 0.12), 0.0055),
    item('marsh', slab((0, 0.205, -0.68), (0.034, 0.034, 0.042), 0.022), ((-0.06, 0.15, -0.75), (0.06, 0.26, -0.61)), (100, 46, 18), 'white')
)
rod = group(
    item('rod', pill((0, -0.04, 0.24), (0, 0.62, -1.25), 0.015, 0.006), ((-0.03, -0.08, -1.29), (0.03, 0.66, 0.28)), (80, 40, 20), 'plain', (0.55, 0.28, 0.13), 0.009),
    item('line', blend(0.0, pill((0, 0.62, -1.25), (0, -0.95, -1.42), 0.005), egg((0, -0.95, -1.42), (0.030, 0.040, 0.030))), ((-0.05, -1.02, -1.48), (0.05, 0.66, -1.2)), (70, 30, 0), 'white', voxel=0.010)
)
guitar = group(
    item('guitar', blend(0.05, egg((0, 0, 0), (0.165, 0.150, 0.050)), egg((0.185, 0.0, 0), (0.125, 0.115, 0.046))), ((-0.2, -0.18, -0.08), (0.34, 0.18, 0.08)), (260, 120, 44), 'item', voxel=0.008, symmetric=False),
    item('neck', blend(0.004, slab((0.46, 0.0, -0.030), (0.200, 0.022, 0.014), 0.010), slab((0.70, 0.004, -0.028), (0.055, 0.034, 0.014), 0.010)), ((0.24, -0.05, -0.06), (0.78, 0.05, 0.0)), (140, 60, 24), 'edge', voxel=0.006, symmetric=False),
    item('hole', egg((0.105, 0.0, -0.046), (0.046, 0.046, 0.010)), ((0.04, -0.06, -0.07), (0.17, 0.06, -0.03)), (60, 24, 0), 'ink', voxel=0.005, symmetric=False)
)
ball = panels(0.150, ('item', 'white', 'edge', 'white', 'trim', 'white'))
snowball = item('snowball', bumpy(egg((0, 0, 0), 0.066), 0.004, 60), ((-0.09, -0.09, -0.09), (0.09, 0.09, 0.09)), (90, 44, 16), 'white', voxel=0.006)
flag = group(
    item('pole', pill((0, -0.10, 0), (0, 0.42, 0), 0.010), ((-0.03, -0.13, -0.03), (0.03, 0.45, 0.03)), (50, 24, 10), 'white', voxel=0.005),
    item('flag', lambda p: slab((0.120, 0.33, 0), (0.115, 0.075, 0.014), 0.012)(p + np.stack([p[:, 0] * 0, p[:, 1] * 0, 0.018 * np.sin(p[:, 0] * 26)], 1)), ((-0.02, 0.23, -0.06), (0.26, 0.43, 0.06)), (140, 60, 20), 'item', voxel=0.005, symmetric=False)
)


def lather(p):
    a = np.arctan2(p[:, 0], p[:, 2])
    r = np.hypot(p[:, 0], p[:, 2])
    big = 0.385 + 0.030 * np.sin(a * 7) + 0.018 * np.sin(a * 4 + 1)
    return np.hypot(r - big, p[:, 1] * 2.6) - (0.056 + 0.016 * np.sin(a * 9 + 2))


foam = item('foam', lather, ((-0.52, -0.04, -0.52), (0.52, 0.04, 0.52)), (256, 128, 64), 'white', voxel=0.010, symmetric=False)
GEAR = {'scarf': scarf, 'backpack': backpack, 'satchel': satchel, 'float': float_ring}
ITEMS = {'phone': phone, 'camera': camera, 'icecream': icecream, 'cup': cup, 'gift': gift, 'sheet': sheet, 'stick': stick, 'rod': rod, 'guitar': guitar, 'ball': ball, 'snowball': snowball, 'flag': flag, 'foam': foam}


def star(points, spin):
    n = 10
    a = np.arange(n) * np.pi / 5 + np.pi / 2
    r = np.where(np.arange(n) % 2 == 0, 0.062, 0.030)
    rim = np.stack([np.cos(a) * r, np.sin(a) * r, np.zeros(n)], 1)
    rows = [rim * 0.94 + (0, 0, 0.013), rim * 1.0, rim * 0.94 - (0, 0, 0.013)]
    front, back = np.array([[0, 0, -0.026]]), np.array([[0, 0, 0.026]])
    verts, faces, normals = [], [], []

    def add(tri, normal):
        base = len(verts)
        verts.extend(tri)
        normals.extend([normal] * 3)
        faces.append((base, base + 1, base + 2))
    for i in range(n):
        j = (i + 1) % n
        for tri in ((front[0], rows[2][i], rows[2][j]), (back[0], rows[0][j], rows[0][i]), (rows[2][i], rows[1][i], rows[1][j]), (rows[2][i], rows[1][j], rows[2][j]), (rows[1][i], rows[0][i], rows[0][j]), (rows[1][i], rows[0][j], rows[1][j])):
            tri = [np.array(v) for v in tri]
            flat = np.cross(tri[1] - tri[0], tri[2] - tri[0])
            middle = sum(tri) / 3
            if flat @ middle < 0:
                tri, flat = tri[::-1], -flat
            add(tri, flat / max(np.linalg.norm(flat), 1e-9))
    verts, normals = np.array(verts), np.array(normals)
    c, s = np.cos(spin), np.sin(spin)
    m = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return verts @ m.T + points, np.array(faces), normals @ m.T


def stars(level):
    out = []
    for i in range(5 if level < 2 else 4):
        a = i / (5 if level < 2 else 4) * 2 * np.pi
        points, faces, normals = star(np.array([np.sin(a) * 0.27, 0.0, np.cos(a) * 0.27]), a)
        out.append(Piece(points, faces, normals, solid('halo'), 'plain', (1.0, 0.74, 0.10)))
    return out


def mark(key, field, reach, targets, tint, symmetric=True):
    return item(key, field, reach, targets, 'plain', tint, 0.0065, symmetric, 'halo')


ZED = [((-0.045, 0.045), (0.045, 0.045)), ((0.045, 0.045), (-0.045, -0.045)), ((-0.045, -0.045), (0.045, -0.045))]


def zeds():
    parts = []
    for scale, x, y in ((0.62, 0.02, 0.0), (0.92, 0.12, 0.13), (1.25, 0.25, 0.29)):
        parts += [pill((x + a[0] * scale, y + a[1] * scale, 0), (x + b[0] * scale, y + b[1] * scale, 0), 0.015 * scale) for a, b in ZED]
    return blend(0.0, *parts)


bang = mark('bang', blend(0.0, pill((0, 0.085, 0), (0, 0.235, 0), 0.026, 0.042), egg((0, 0.012, 0), 0.036)), ((-0.07, -0.05, -0.07), (0.07, 0.30, 0.07)), (190, 84, 40), (1.0, 0.24, 0.10))
heart = mark('love', mirror(pill((0.0, -0.030, 0), (0.044, 0.050, 0), 0.026, 0.050)), ((-0.12, -0.08, -0.07), (0.12, 0.13, 0.07)), (200, 90, 40), (1.0, 0.16, 0.30))
note = mark('note', blend(0.0, turned(egg((-0.030, -0.030, 0), (0.046, 0.034, 0.032)), (-0.03, -0.03, 0), (0, 0, 20)), pill((0.010, -0.022, 0), (0.010, 0.150, 0), 0.013), chain([(0.010, 0.150, 0), (0.060, 0.118, 0), (0.072, 0.070, 0)], [0.018, 0.017, 0.008])), ((-0.1, -0.08, -0.05), (0.1, 0.19, 0.05)), (220, 96, 44), (0.22, 0.75, 1.0), False)
sleep = mark('sleep', zeds(), ((-0.06, -0.06, -0.04), (0.36, 0.40, 0.04)), (420, 180, 60), (0.85, 0.92, 1.0), False)
drops = mark('drops', blend(0.0, *[pill((np.sin(a) * 0.20, 0.03 + np.cos(a) * 0.10, -0.02), (np.sin(a) * 0.27, 0.06 + np.cos(a) * 0.15, -0.02), 0.026, 0.006) for a in (-1.0, 0.0, 1.0)]), ((-0.28, -0.02, -0.06), (0.28, 0.26, 0.04)), (200, 90, 40), (0.35, 0.80, 1.0))
EMOTES = {'stars': stars, 'bang': bang, 'heart': heart, 'note': note, 'sleep': sleep, 'drops': drops}
