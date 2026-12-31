import gzip
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
from planes import store
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline, RBFInterpolator

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'public', 'assets', 'terrain')
OUT = os.path.join(ROOT, 'blender', 'out')
NOTES = os.path.join(ROOT, 'notes', 'terrain')
for folder in (DATA, OUT, NOTES):
    os.makedirs(folder, exist_ok=True)

SIZE = 1024
N = SIZE + 1
axis = np.linspace(-SIZE / 2, SIZE / 2, N, dtype=np.float32)
X, Z = np.meshgrid(axis, axis)
start = time.time()


def log(message):
    print(f'{time.time() - start:6.1f}s {message}', flush=True)


LEVEL = {'lucas': 14.0, 'natal': 36.0, 'serra': 24.0, 'praia': 5.0, 'mistico': 17.6}
CENTER = {'lucas': (0, 0), 'natal': (0, -330), 'praia': (20, 310), 'serra': (-318, 0), 'mistico': (262, 36)}
BIOMES = ('lucas', 'natal', 'praia', 'serra', 'mistico')

COAST = [(0, -492), (130, -486), (260, -456), (370, -384), (430, -272), (452, -150), (448, -30), (438, 80), (402, 180), (344, 264), (296, 318), (262, 366), (232, 372), (206, 352), (150, 342), (90, 350), (30, 360), (-40, 364), (-105, 358), (-160, 352), (-196, 372), (-238, 392), (-300, 372), (-370, 312), (-425, 222), (-462, 112), (-480, 0), (-484, -120), (-470, -240), (-420, -352), (-330, -436), (-200, -482)]

CONTROL = [
    (0, 0, 14), (90, 0, 14), (-90, 0, 14), (0, 90, 14), (0, -90, 14), (80, 80, 15), (-80, 80, 14), (80, -80, 17), (-80, -80, 17),
    (0, -330, 36), (80, -330, 37), (-80, -330, 36), (0, -390, 38), (0, -275, 36), (150, -310, 38), (-160, -300, 38), (120, -250, 38), (-120, -250, 37),
    (60, -165, 26), (-60, -165, 25), (120, -170, 30), (-130, -170, 29), (0, -150, 18),
    (-318, 0, 24), (-290, -60, 25), (-300, 70, 24), (-370, 0, 30), (-262, 0, 24), (-262, -80, 25), (-268, 90, 22), (-340, 140, 26),
    (-190, -60, 21), (-190, 60, 18), (-180, 160, 14), (-250, 230, 12), (-310, 260, 14), (-160, 240, 8),
    (20, 300, 4), (-90, 290, 4.5), (150, 285, 6), (0, 245, 7.5), (-60, 235, 10), (80, 235, 11), (0, 160, 13),
    (240, 330, 16), (250, 290, 13), (232, 352, 15),
    (384, 60, 25), (374, -80, 28), (320, -190, 33), (250, -250, 36), (300, 60, 24), (220, 0, 18), (240, -120, 30), (270, 190, 18), (180, 160, 18), (180, -110, 26), (330, 170, 20), (340, -300, 38),
]

PEAKS = [
    (-150, -452, 96, 92), (-40, -468, 128, 88), (72, -462, 152, 98), (186, -436, 112, 88), (292, -376, 74, 76), (-268, -404, 84, 86), (-364, -316, 72, 80),
    (-446, -196, 96, 80), (-452, -62, 104, 74), (-446, 96, 84, 82), (-398, 206, 44, 76),
    (100, -208, 24, 58), (-104, -204, 22, 58), (0, -211, 17, 40), (92, 196, 15, 50), (-88, 194, 12, 46), (3, 196, 13, 34), (420, -120, 14, 60), (410, 60, 8, 50),
]

SPIRES = [
    (-64, -424, 118, 15), (18, -436, 146, 17), (124, -440, 132, 19), (232, -396, 92, 17), (-208, -398, 104, 18), (-318, -352, 88, 17), (330, -326, 62, 15),
    (-404, -238, 108, 17), (-470, -130, 96, 14), (-398, -128, 92, 13), (-458, 24, 104, 16), (-410, 128, 86, 15), (-372, 238, 54, 13), (-432, 168, 62, 12),
]

LAKE = {'x': -92.0, 'z': -372.0, 'rx': 36.0, 'rz': 21.0, 'level': 35.35}

RIVER = [(-122, -360, 35.3, 3.0), (-150, -338, 35.1, 3.4), (-190, -312, 34.8, 4.0), (-236, -278, 34.3, 4.5), (-262, -238, 33.7, 5.0), (-271, -200, 33.0, 5.5), (-273, -193, 32.6, 5.6), (-274, -188, 19.7, 9.0), (-272, -170, 19.6, 14.0), (-256, -132, 19.3, 7.0), (-234, -82, 19.0, 6.4), (-225, -32, 18.7, 6.6), (-223, 10, 18.4, 7.0), (-230, 60, 17.0, 7.0), (-237, 110, 14.4, 7.0), (-228, 165, 10.6, 7.5), (-208, 222, 6.4, 8.0), (-197, 272, 3.0, 9.5), (-191, 322, 0.8, 13.0), (-194, 366, 0.0, 19.0), (-198, 402, -0.2, 26.0)]

MERE = {
    'level': 15.0, 'depth': 3.6,
    'shore': [(190, 34), (212, 27), (240, 24), (268, 26), (296, 30), (322, 38), (342, 54), (350, 78), (351, 104), (349, 130), (342, 152), (326, 172), (304, 184), (280, 187), (256, 182), (236, 172), (216, 158), (198, 140), (184, 118), (176, 94), (175, 70), (180, 50)],
    'beaches': [(204, 30, 15), (240, 176, 16), (322, 40, 13)],
}

ISLE = {
    'level': 31.0,
    'edge': [(268, 96), (284, 90), (302, 90), (318, 95), (330, 106), (335, 122), (334, 140), (326, 156), (310, 166), (292, 168), (274, 162), (262, 150), (257, 134), (259, 112)],
}

HAMLET = [(196, 6), (192, -20), (192, -48), (200, -76), (214, -98), (236, -106), (268, -106), (292, -96), (306, -70), (312, -40), (312, 6)]

RAIL = [(150, 4, 24.4), (152, 30, 24.6), (161, 56, 24.8), (182, 82, 24.9), (212, 108, 25.0), (242, 126, 25.0), (262, 133, 25.0), (296, 136, 25.0), (330, 132, 25.2), (348, 119, 25.9), (357, 96, 27.0), (358, 66, 28.6), (353, 38, 30.0), (346, 13, 30.9), (338, -14, 31.0), (326, -42, 30.4), (308, -68, 29.0), (286, -88, 27.4), (262, -96.5, 26.7), (238, -98, 26.6), (212, -95, 26.5), (190, -86, 26.2), (170, -70, 25.8), (156, -46, 25.2), (150, -20, 24.7)]
BORES = [((168, 216), (-100, -66)), ((256, 336), (120, 142))]

ROADS = {
    'castle': {'width': 7.0, 'surface': 'stone', 'points': [(250, 9.3, 19.35), (259, 18, 20.0), (266, 30, 21.0), (274, 50, 23.9), (281, 70, 27.0), (286, 86, 29.8), (289, 96, 31), (291, 108, 31)], 'bridges': [(264.5, 286.4)]},
    'row': {'width': 6.4, 'surface': 'stone', 'points': [(208, 5, 17.05), (204, -14, 17.6), (206, -32, 19.0), (216, -48, 20.7), (231, -61, 22.5), (246, -71, 24.1), (260, -78, 25.4), (276, -72, 25.8), (290, -56, 25.4), (298, -36, 24.3), (301, -14, 22.9), (299, 7, 21.9)]},
    'grove': {'width': 4.6, 'surface': 'dirt', 'points': [(258, -80, 25.5), (252, -96, 26.65), (252, -104, 26.9), (252, -112, 28), (264, -122, 30.4), (281, -127, 33.4), (293, -137, 36.2), (290, -152, 38.7), (274, -160, 40.4), (255, -161, 41.4), (240, -168, 41.8), (243, -183, 41.2), (262, -192, 38.4), (282, -198, 34.7), (292, -201, 33.4), (302, -204, 33.1)]},
    'haven': {'width': 5.4, 'surface': 'stone', 'points': [(378, -57, 27.15), (368, -58.5, 28.0), (357, -63.5, 29.2), (349, -70.5, 30.3), (344, -76, 30.5)]},
    'shore': {'width': 4.6, 'surface': 'dirt', 'points': [(180, 5, 15.6), (176, 20, 16.0), (171, 42, 16.8), (167, 64, 17.6), (162, 84, 18.6), (165, 106, 19.0), (174, 128, 18.6), (189, 149, 18.0), (209, 167, 17.6), (231, 182, 17.4), (256, 193, 17.4), (282, 198, 17.6), (307, 195, 18.2), (328, 187, 19.0), (342, 180, 19.6)]},
    'north': {'width': 9.0, 'surface': 'asphalt', 'points': [(0, -112, 14), (5, -138, 16.0), (8, -164, 18.8), (4, -188, 21.6), (-3, -212, 24.5), (-6, -235, 27.4), (0, -257, 30.4), (7, -276, 33.2), (5, -290, 35.2), (0, -300, 36)], 'tunnels': [(-188.5, -234.5)]},
    'south': {'width': 9.0, 'surface': 'asphalt', 'points': [(0, 112, 14), (-6, 143, 13.4), (-6, 171, 12.2), (1, 196, 10.8), (8, 219, 9.2), (14, 240, 7.2), (20, 258, 5.7), (22, 270, 5.05)], 'tunnels': [(172.5, 218.5)]},
    'west': {'width': 8.0, 'surface': 'asphalt', 'points': [(-112, 0, 14), (-142, -3, 16.4), (-172, -4, 20.0), (-200, -2, 23.0), (-223, 0, 23.6), (-246, 0, 23.9), (-262, 0, 24)], 'bridges': [(-204, -242)]},
    'east': {'width': 12.0, 'surface': 'asphalt', 'points': [(112, 0, 14), (170, 4, 15.2), (230, 8, 18.2), (300, 12, 22.0), (352, 14, 24.4), (383, 14, 25.1)]},
    'ring_nw': {'width': 7.0, 'surface': 'asphalt', 'points': [(-60, -326, 36), (-98, -318, 36.1), (-150, -300, 36.8), (-198, -286, 37.8), (-238, -273, 38.2), (-285, -262, 37.8), (-322, -230, 36.0), (-338, -182, 32.8), (-336, -132, 29.0), (-324, -84, 25.4), (-318, -52, 24)], 'bridges': [(-206, -262)]},
    'ring_sw': {'width': 7.0, 'surface': 'asphalt', 'points': [(-318, 52, 24), (-314, 98, 22.6), (-300, 145, 19.2), (-275, 185, 15.2), (-244, 212, 12.0), (-207, 226, 10.6), (-176, 242, 8.4), (-150, 260, 5.9), (-122, 270, 5.05)], 'bridges': [(-222, -192)]},
    'beach': {'width': 9.0, 'surface': 'asphalt', 'points': [(-122, 270, 5.05), (-90, 273, 5), (-30, 274, 5), (22, 274, 5), (80, 274, 5), (130, 272, 5.1), (170, 268, 6.0), (206, 266, 8.0)]},
    'ring_e': {'width': 8.0, 'surface': 'asphalt', 'points': [(206, 266, 8.0), (250, 256, 11.4), (294, 230, 15.0), (336, 188, 19.0), (368, 134, 22.2), (383, 70, 24.2), (383, 14, 25.1), (378, -60, 27.2), (354, -132, 30.2), (308, -196, 32.8), (250, -246, 34.8), (185, -286, 35.9), (120, -314, 36), (60, -326, 36)]},
    'lighthouse': {'width': 6.0, 'surface': 'dirt', 'points': [(222, 263, 9.2), (238, 286, 12.0), (244, 312, 14.6), (241, 330, 16)]},
    'summit': {'width': 5.0, 'surface': 'dirt', 'points': [(-338, -40, 24.4), (-342, -66, 29.6), (-346, -92, 34.8), (-351, -120, 40.4), (-358, -142, 45.0), (-367, -150, 47.5), (-376, -140, 50.2), (-377, -118, 54.4), (-377, -98, 58.2), (-380, -82, 61.3), (-390, -74, 63.8), (-400, -84, 66.6), (-411, -97, 70.0), (-421, -108, 73.0), (-432, -104, 75.4), (-437, -92, 78.0), (-443, -80, 80.6), (-452, -84, 82.6), (-455, -95, 85.2), (-456, -106, 88.0)]},
}

PADS = [
    ('lucas', 0, 0, 119, 14.0, 26), ('natal', 0, -330, 66, 36.0, 24), ('serra', -318, 0, 54, 24.0, 22), ('lighthouse', 240, 342, 15, 16.0, 9), ('summit', -456, -108, 11, 88.0, 9),
    ('lookout', 392, 6, 15, 25.2, 9), ('station', 74, -352, 24, 36.0, 14), ('camp', -300, 66, 20, 23.4, 12), ('falls', -306, -182, 11, 33.2, 7),
    ('haven', 331, -82, 21, 30.5, 9), ('den', 223, -176, 16, 41.6, 7), ('hut', 271, -143, 7, 44.6, 5),
]

TERRACES = [('mages', 180, -14, 12, 16.25, 7), ('mirrors', 254, -40, 14, 22.3, 7)]

WOODS = [(203, -113), (228, -117), (250, -122), (300, -114), (345, -112), (352, -126), (330, -160), (306, -190), (292, -216), (196, -216), (190, -160)]

ANCHORS = {
    'lucas': [(0, 0), (0, -152), (0, 150), (-160, 0), (112, 0), (95, 95), (-95, 95), (95, -95), (-95, -95)],
    'natal': [(0, -330), (-3, -270), (-190, -318), (200, -312), (0, -450), (-330, -420), (330, -350), (110, -262), (-110, -262), (-270, -300)],
    'praia': [(20, 330), (11, 241), (-140, 285), (95, 245), (-80, 245), (250, 262), (0, 480), (300, 330), (-150, 420), (446, 0), (446, -110), (438, 100), (400, 200)],
    'mistico': [(190, 0), (190, -90), (176, 60), (190, 130), (262, 40), (340, 60), (340, -60), (232, -160), (310, -140), (296, 128), (230, 170), (300, 180)],
    'serra': [(-318, 0), (-286, 0), (-330, -165), (-300, 130), (-262, 190), (-440, -80), (-430, 120), (-262, -110), (-262, 90), (-360, 260)],
}


def noise(x, z, seed):
    rng = np.random.default_rng(seed)
    perm = np.concatenate([p := rng.permutation(256), p]).astype(np.int32)
    ang = rng.random(256) * 2 * np.pi
    gx, gz = np.cos(ang).astype(np.float32), np.sin(ang).astype(np.float32)
    xi, zi = np.floor(x).astype(np.int32), np.floor(z).astype(np.int32)
    xf, zf = x - xi, z - zi
    u, v = xf * xf * xf * (xf * (xf * 6 - 15) + 10), zf * zf * zf * (zf * (zf * 6 - 15) + 10)

    def g(ix, iz, dx, dz):
        h = perm[(perm[ix & 255] + iz) & 255]
        return gx[h] * dx + gz[h] * dz

    a = g(xi, zi, xf, zf)
    b = g(xi + 1, zi, xf - 1, zf)
    c = g(xi, zi + 1, xf, zf - 1)
    d = g(xi + 1, zi + 1, xf - 1, zf - 1)
    return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * 1.5


def fbm(scale, octaves=5, seed=0, ridged=False, x=X, z=Z, gain=0.5):
    total, amp, weight = np.zeros_like(x), 1.0, 1.0
    norm = 0
    for o in range(octaves):
        f = 2.0 ** o / scale
        n = noise(x * f + 31.7 * o, z * f - 17.3 * o, seed + o)
        if ridged:
            n = (1 - np.abs(n) * 1.6).clip(0) ** 2 * weight
            weight = (n * 1.8).clip(0, 1)
        total += n * amp
        norm += amp
        amp *= gain
    return total / norm


def cells(scale, seed, x, z):
    rng = np.random.default_rng(seed)
    table = rng.random((256, 256, 3)).astype(np.float32)
    px, pz = x / scale, z / scale
    ix, iz = np.floor(px).astype(np.int32), np.floor(pz).astype(np.int32)
    first = np.full(px.shape, 9, np.float32)
    second = np.full(px.shape, 9, np.float32)
    value = np.zeros(px.shape, np.float32)
    for dz in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cell = table[(iz + dz) & 255, (ix + dx) & 255]
            d = np.hypot(ix + dx + cell[..., 0] - px, iz + dz + cell[..., 1] - pz).astype(np.float32)
            closer = d < first
            second = np.where(closer, first, np.minimum(second, d))
            value = np.where(closer, cell[..., 2], value)
            first = np.where(closer, d, first)
    return first, second - first, value


def crags(scale, seed, x, z, crack=0.16):
    near, gap, tone = cells(scale, seed, x, z)
    return (tone * 1.25 - near * 0.35) * (0.45 + 0.55 * step(0.0, crack, gap)), gap


def ledges(h, spacing, sharp, wobble):
    t = (h + wobble) / spacing
    k = np.floor(t)
    f = t - k
    return (k + np.where(f < 0.5, 0.5 * (2 * f) ** sharp, 1 - 0.5 * (2 - 2 * f) ** sharp)) * spacing - wobble


def step(a, b, t):
    t = ((t - a) / (b - a)).clip(0, 1)
    return t * t * (3 - 2 * t)


def spline(points, spacing=2.0, closed=False):
    p = np.array(points, float)
    if closed:
        p = np.vstack([p, p[:1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))])
    s = np.linspace(0, d[-1], max(2, int(d[-1] / spacing) + 1))
    xy = CubicSpline(d, p[:, :2], bc_type='periodic' if closed else 'natural')(s)
    if p.shape[1] == 2:
        return xy
    from scipy.interpolate import PchipInterpolator
    return np.hstack([xy, PchipInterpolator(d, p[:, 2:])(s)])


def pixels(xz):
    return np.round((np.asarray(xz)[:, :2] + SIZE / 2) * 16).astype(np.int32).reshape(-1, 1, 2)


def nearest(points, reach):
    seeds = np.ones((N, N), np.uint8)
    label = np.zeros((N, N), np.int32)
    ij = np.round(points[:, :2] + SIZE / 2).astype(int)
    ok = ((ij >= 0) & (ij < N)).all(1)
    idx = np.nonzero(ok)[0]
    seeds[ij[ok, 1], ij[ok, 0]] = 0
    label[ij[ok, 1], ij[ok, 0]] = idx
    dist, (iz, ix) = ndi.distance_transform_edt(seeds, return_indices=True)
    k = label[iz, ix]
    near = dist < reach + 4
    best = np.full((N, N), 1e6, np.float32)
    t = np.zeros((N, N), np.float32)
    kk, px, pz = k[near], X[near], Z[near]
    bd, bt = np.full(kk.shape, 1e6), np.zeros(kk.shape)
    for off in range(-3, 3):
        a = np.clip(kk + off, 0, len(points) - 2)
        ax, az = points[a, 0], points[a, 1]
        ex, ez = points[a + 1, 0] - ax, points[a + 1, 1] - az
        q = (((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez + 1e-9)).clip(0, 1)
        dd = np.hypot(px - ax - ex * q, pz - az - ez * q)
        better = dd < bd
        bd[better], bt[better] = dd[better], (a + q)[better]
    best[near], t[near] = bd, bt
    return best, t


def within(outline, soft=0.0):
    mask = np.zeros((N, N), np.uint8)
    cv2.fillPoly(mask, [pixels(spline(outline, 1, True))], 1, lineType=cv2.LINE_8, shift=4)
    depth = (cv2.distanceTransform(mask, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5)).astype(np.float32)
    return ndi.gaussian_filter(depth, soft) if soft else depth


def along(points, t, column):
    i = np.floor(t).astype(int).clip(0, len(points) - 2)
    f = t - i
    return points[i, column] * (1 - f) + points[i + 1, column] * f


def sample_at(field, line):
    return ndi.map_coordinates(field, [line[:, 1] + SIZE / 2, line[:, 0] + SIZE / 2], order=1, mode='nearest')


log('costa')
mask = np.zeros((N, N), np.uint8)
coast_line = spline(COAST, 4, True)
wobble = np.stack([noise(coast_line[:, 0] / 34, coast_line[:, 1] / 34, 91), noise(coast_line[:, 0] / 34 + 50, coast_line[:, 1] / 34, 92)], 1)
beach_part = step(-175, -140, coast_line[:, 0]) * (1 - step(170, 200, coast_line[:, 0])) * (coast_line[:, 1] > 200)
coast_line = coast_line + wobble * (13 * (1 - beach_part) + 2.5 * beach_part)[:, None]
cv2.fillPoly(mask, [pixels(coast_line)], 1, lineType=cv2.LINE_8, shift=4)
shore = (cv2.distanceTransform(mask, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5)).astype(np.float32)
shore = ndi.gaussian_filter(shore, 1.2)
sandy = step(-186, -150, X) * (1 - step(176, 214, X)) * step(170, 230, Z)
sandy = ndi.gaussian_filter(np.where(Z > 150, sandy, 0).astype(np.float32), 6)

log('altura base')
coarse = np.linspace(-SIZE / 2, SIZE / 2, 65)
cx, cz = np.meshgrid(coarse, coarse)
c = np.array(CONTROL, float)
base = RBFInterpolator(c[:, :2], c[:, 2], kernel='thin_plate_spline', smoothing=30)(np.stack([cx.ravel(), cz.ravel()], 1)).reshape(65, 65)
base = cv2.resize(base.astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC).clip(3, 60)

warp_x = X + fbm(90, 4, 11) * 30
warp_z = Z + fbm(90, 4, 12) * 30
near_x = X + fbm(22, 4, 13) * 7
near_z = Z + fbm(22, 4, 14) * 7
ridges = fbm(140, 7, 21, True, warp_x, warp_z, 0.54)
rolls = fbm(120, 5, 31)
detail = fbm(26, 5, 41)
mountain = np.zeros((N, N), np.float32)
for px, pz, ph, pr in PEAKS:
    d = np.hypot(warp_x - px, warp_z - pz) / pr
    mountain = np.logaddexp(mountain / 5, ph * np.exp(-1.0 * d ** 1.9) / 5) * 5 - 5 * np.log(2) * (mountain < 1e-3)
mountain = mountain.clip(0)
wild = step(10, 58, mountain)
big, big_gap = crags(52, 51, near_x + warp_x - X, near_z + warp_z - Z)
mid, _ = crags(21, 52, near_x, near_z)
small, _ = crags(8.5, 53, X + detail * 5, Z - detail * 5, 0.2)
for px, pz, ph, pr in SPIRES:
    d = np.hypot(near_x - px, near_z - pz) / pr
    spire = ph * (1 - step(0.62, 1.12, d)) * (0.9 + 0.1 * mid)
    mountain = np.maximum(mountain, spire)
    wild = np.maximum(wild, 1 - step(0.9, 1.5, d))
height = base + mountain * (0.5 + 0.8 * ridges) + rolls * 3.2 + detail * 1.1
height = height + wild * (big * 24 + mid * 11 + small * 3.4 - 12)
height = height * (1 - wild * 0.62) + ledges(height, 11, 3.2, rolls * 9 + detail * 3) * wild * 0.62

log('erosao')


def erode(h, drops, steps, seed, strength=0.35):
    rng = np.random.default_rng(seed)
    h = h.astype(np.float64).copy()
    n = h.shape[0]
    x, z = rng.random(drops) * (n - 3) + 1, rng.random(drops) * (n - 3) + 1
    vx, vz = np.zeros(drops), np.zeros(drops)
    speed, water, load = np.ones(drops), np.ones(drops), np.zeros(drops)
    for _ in range(steps):
        ix, iz = x.astype(int), z.astype(int)
        fx, fz = x - ix, z - iz
        k = iz * n + ix
        flat = h.ravel()
        a, b, cc, d = flat[k], flat[k + 1], flat[k + n], flat[k + n + 1]
        gx = (b - a) * (1 - fz) + (d - cc) * fz
        gz = (cc - a) * (1 - fx) + (d - b) * fx
        here = a * (1 - fx) * (1 - fz) + b * fx * (1 - fz) + cc * (1 - fx) * fz + d * fx * fz
        vx, vz = vx * 0.12 - gx * 0.88, vz * 0.12 - gz * 0.88
        ln = np.hypot(vx, vz) + 1e-9
        vx, vz = vx / ln, vz / ln
        nx, nz = (x + vx).clip(1, n - 3), (z + vz).clip(1, n - 3)
        jx, jz = nx.astype(int), nz.astype(int)
        ex, ez = nx - jx, nz - jz
        m = jz * n + jx
        there = flat[m] * (1 - ex) * (1 - ez) + flat[m + 1] * ex * (1 - ez) + flat[m + n] * (1 - ex) * ez + flat[m + n + 1] * ex * ez
        drop = there - here
        capacity = np.maximum(-drop, 0.01) * speed * water * 5
        up = drop > 0
        excess = load > capacity
        put = np.where(up, np.minimum(drop, load), np.where(excess, (load - capacity) * 0.3, 0))
        take = np.where(~up & ~excess, np.minimum((capacity - load) * strength, -drop), 0).clip(0, 0.35)
        delta = put - take
        load += -delta
        for kk, w in ((k, (1 - fx) * (1 - fz)), (k + 1, fx * (1 - fz)), (k + n, (1 - fx) * fz), (k + n + 1, fx * fz)):
            h += np.bincount(kk, delta * w, n * n).reshape(n, n)
        speed = np.sqrt((speed * speed - drop * 4).clip(0.01, 40))
        water *= 0.985
        x, z = nx, nz
    return h


half = cv2.resize(height.astype(np.float32), (513, 513), interpolation=cv2.INTER_AREA)
worn = half.astype(np.float64)
for i in range(3):
    worn = erode(worn, 24000, 46, 100 + i, 0.3)
delta = cv2.resize((worn - half).astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC).clip(-7, 5)
height = height + delta * step(1, 14, mountain + 2) * 0.85
height += fbm(6, 3, 43) * 0.7 * wild

log('litoral')
cliff = 1 - sandy
beach_profile = np.where(shore > 0, 0.052 * shore + 1.6 * step(46, 78, shore), np.where(shore > -60, 0.06 * shore, -3.6 + 0.09 * (shore + 60))).clip(-13, 40)
beach_profile += (noise(X / 21, Z / 9, 71) * 0.14 + noise(X / 60, Z / 34, 72) * 0.35) * step(14, 40, shore) * (1 - step(56, 74, shore))
inland = step(62, 118, shore)
beach_height = beach_profile * (1 - inland) + height * inland
rocky = height * step(-1, 20 + 8 * rolls, shore + detail * 7) + np.where(shore < 6, (shore - 2) * 0.55, 0).clip(-15, 0)
height = (beach_height * sandy + rocky * cliff).astype(np.float32)
height = np.where(shore < -4, np.minimum(height, -0.8 + (shore + 4) * 0.05), height)

log('platos')
for name, px, pz, radius, level, blend in PADS:
    w = 1 - step(radius, radius + blend, np.hypot(X - px, Z - pz))
    height = height * (1 - w) + level * w
village = (1 - step(66, 112, np.hypot(X, Z + 330))) * step(60, 72, np.hypot(X, Z + 330))
height = height * (1 - village * 0.55) + (36 + rolls * 1.2) * village * 0.55
esplanade = (step(-140, -118, X) * (1 - step(140, 165, X))) * step(262, 266, Z) * (1 - step(287, 291, Z))
height = height * (1 - esplanade) + 5.0 * esplanade

log('rio e lago')
river = spline([(x, z, y, w) for x, z, y, w in RIVER], 2)
river[:, 2] = np.interp(np.arange(len(river)), np.arange(len(river)), river[:, 2])
distance, t = nearest(river, 40)
level, width = along(river, t, 2), along(river, t, 3)
lake = np.hypot((X - LAKE['x']) / LAKE['rx'], (Z - LAKE['z']) / LAKE['rz'])
bed = level - 1.15 - 0.35 * noise(X / 7, Z / 7, 55)
inside = 1 - step(0.55, 1.0, distance / (width + 0.01))
bank = 1 - step(width, width + 13, distance)
near_fall = np.exp(-((X + 273) ** 2 + (Z + 190) ** 2) / 500)
height = np.where(distance < width + 13, height * (1 - bank) + np.minimum(height, level + 0.75 + (distance - width).clip(0) * 0.42) * bank, height)
height = height * (1 - inside) + np.minimum(height, bed) * inside
frozen = 1 - step(0.86, 1.0, lake)
height = height * (1 - step(0, 1, 1.35 - lake) * (lake < 1.35)) + np.where(lake < 1.35, (LAKE['level'] + 0.45) * step(0, 1, 1.35 - lake), 0)
height = height * (1 - frozen) + (LAKE['level'] - 0.6) * frozen
water = np.full((N, N), -1000, np.float32)
water = np.where((distance < width + 2.5) & (height < level + 0.05), level, water)
water = np.where((shore < 30) & (height < 0.6), np.maximum(water, 0), water)
water = np.where(shore < 0, 0, water)

log('lago do castelo')
hamlet = step(-15, 1, within(HAMLET, 2))
street = 16.55 + (X - 200) * 0.055 + (-Z - 4) * 0.075
height = height * (1 - hamlet) + (street + detail * 0.12) * hamlet
for name, px, pz, radius, level_y, blend in TERRACES:
    w = 1 - step(radius, radius + blend, np.hypot(X - px, Z - pz))
    height = height * (1 - w) + level_y * w
isle = within(ISLE['edge'], 1) + detail * 1.3 + noise(X / 5, Z / 5, 57) * 0.9
mere = within(MERE['shore'], 1.5) + rolls * 1.6 + detail * 0.8
bay = np.max([1 - step(size * 0.35, size, np.hypot(X - x, Z - z)) for x, z, size in MERE['beaches']], axis=0)
rise = 0.42 - 0.27 * bay
off = (-mere).clip(0)
bankside = MERE['level'] + 0.3 + off * rise + (off - 12).clip(0) * 0.55 + (off - 26).clip(0) * 1.5
height = np.where(mere < 0, np.minimum(height, bankside), height)
height = np.where((mere < 0) & (mere > -9), np.maximum(height, MERE['level'] + 0.25 + off * 0.12), height)
floor_ = MERE['level'] + 0.3 - (mere * (0.34 - 0.16 * bay) + 0.25).clip(0, MERE['depth'] + 0.3) - 0.25 * noise(X / 9, Z / 9, 58)
height = np.where(mere >= 0, floor_, height)
height = height + 8 * np.exp(-((X - 186) ** 2 + (Z + 84) ** 2) / 420) * (1 - hamlet)
crown = step(-3.6, 2.2, isle)
height = height * (1 - crown) + (ISLE['level'] + detail.clip(-1, 1) * 0.05) * crown
water = np.where((mere > -2) & (height < MERE['level'] + 0.02), MERE['level'], water)

log('estradas')
uncut = height.copy()
roads, bridges, tunnels = {}, [], []
road_mask, dirt_mask = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
road_y = np.zeros((N, N), np.float32)
paved, paving = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
trodden, treading = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
for name, road in sorted(ROADS.items(), key=lambda item: item[1]['surface'] == 'asphalt'):
    line = spline([(x, z, y) for x, z, y in road['points']], 2)
    line[:, 2] = ndi.gaussian_filter1d(line[:, 2], 4, mode='nearest')
    dist, t = nearest(line, 34)
    y = along(line, t, 2)
    span = np.zeros((N, N), bool)
    for a, b in road.get('bridges', []):
        coord = along(line, t, 0)
        span |= (coord > min(a, b)) & (coord < max(a, b))
        sel = (line[:, 0] >= min(a, b)) & (line[:, 0] <= max(a, b))
        assert sel.sum() > 4, f'ponte vazia em {name}'
        bridges.append({'road': name, 'width': road['width'], 'points': [[round(float(v), 3) for v in (p[0], p[2], p[1])] for p in line[sel]]})
    reach = 13 if road['surface'] == 'asphalt' else 6
    tunnel = np.zeros((N, N), bool)
    for a, b in road.get('tunnels', []):
        coord = along(line, t, 1)
        tunnel |= (coord > min(a, b) - 3) & (coord < max(a, b) + 3)
        sel = (line[:, 1] >= min(a, b)) & (line[:, 1] <= max(a, b))
        assert sel.sum() > 4, f'tunel vazio em {name}'
        tunnels.append({'road': name, 'width': road['width'], 'points': [[round(float(v), 3) for v in (p[0], p[2], p[1])] for p in line[sel]]})
    edge = road['width'] / 2 + (1.6 if road['surface'] == 'asphalt' else 0.6)
    grow = np.where(tunnel, 5.0, reach)
    w = np.where(span | (dist > 40), 0, 1 - step(edge, edge + grow, dist))
    height = height * (1 - w) + y * w
    if span.any():
        gap = y - 1.3 + (dist - road['width'] / 2 - 1.6).clip(0) * 2.2 + detail.clip(-1, 1) * 0.5 * step(road['width'] / 2 + 2, road['width'] / 2 + 5, dist)
        height = np.where(span & (dist < 20), np.minimum(height, gap), height)
    if road['surface'] == 'asphalt':
        core = np.where(span, 0, 1 - step(road['width'] / 2 - 1.2, road['width'] / 2 + 1.2, dist))
        paved += core * y
        paving += core
    else:
        core = np.where(span, 0, 1 - step(road['width'] / 2 + 0.4, road['width'] / 2 + 3.4, dist))
        trodden += core * y
        treading += core
    drop = np.where(span, 0, 1 - step(road['width'] / 2 - 0.4, road['width'] / 2 + 0.2, dist))
    if road['surface'] == 'asphalt':
        road_mask = np.maximum(road_mask, drop)
    else:
        if road['surface'] == 'dirt':
            dirt_mask = np.maximum(dirt_mask, np.where(span, 0, 1 - step(road['width'] / 2 - 1, road['width'] / 2 + 1.2, dist + detail * 1.6)))
    roads[name] = {'width': road['width'], 'surface': road['surface'], 'points': [[round(float(v), 3) for v in (p[0], p[2], p[1])] for p in line]}
roads = {name: roads[name] for name in ROADS}
stone_mask = np.zeros((N, N), np.float32)
for name, road in ROADS.items():
    if road['surface'] == 'stone':
        line = np.array([(q[0], q[2]) for q in roads[name]['points']])
        dist, t = nearest(line, 12)
        coord = along(line, t, 0)
        lane = 1 - step(road['width'] / 2 - 0.3, road['width'] / 2 + 0.7, dist + detail * 0.5)
        for a, b in road.get('bridges', []):
            lane = np.where((coord > min(a, b)) & (coord < max(a, b)), 0, lane)
        stone_mask = np.maximum(stone_mask, lane)
joint = step(0.0, 1.0, treading) * (1 - step(0.0, 0.3, paving))
height = height * (1 - joint) + trodden / np.maximum(treading, 1e-4) * joint
joint = step(0.0, 0.3, paving)
height = height * (1 - joint) + paved / np.maximum(paving, 1e-4) * joint

log('trilhos')
rail = spline([(x, z, y) for x, z, y in RAIL], 1.5, True)
rail[:, 2] = ndi.gaussian_filter1d(rail[:, 2], 5, mode='wrap')
away, t = nearest(rail, 30)
deck = along(rail, t, 2)
under = sample_at(uncut, rail)
gap = rail[:, 2] - sample_at(height, rail)
bored = np.zeros(len(rail), bool)
for (x0, x1), (z0, z1) in BORES:
    bored |= (rail[:, 0] > x0) & (rail[:, 0] < x1) & (rail[:, 1] > z0) & (rail[:, 1] < z1)
kind = np.where(bored & (gap < -4.6), 2, np.where(gap > 2.0, 1, 0))
for _ in range(2):
    for value in (1, 2, 0):
        run = ndi.binary_opening(ndi.binary_closing(np.tile(kind == value, 3), iterations=4), iterations=3)[len(rail):2 * len(rail)]
        kind = np.where(run, value, np.where(kind == value, 0, kind))
kinds = kind[np.floor(t).astype(int).clip(0, len(rail) - 1)]
ballast = 1 - step(3.0, 3.0 + np.where(kinds == 2, 1.4, 5.5), away)
height = np.where(kinds == 1, np.minimum(height, deck - 2.2 + (away - 3.6).clip(0) * 1.4), height * (1 - ballast) + (deck - 0.22) * ballast)
track_mask = np.where(kinds == 1, 0, 1 - step(2.3, 3.1, away + detail * 0.3))
stretches = []
edges = np.flatnonzero(np.diff(kind)) + 1
for a, b in zip([0, *edges], [*edges, len(rail)]):
    stretches.append({'kind': ('land', 'air', 'bore')[kind[a]], 'from': int(a), 'to': int(b - 1)})
for name, px, pz, radius, level_y, blend in PADS[:3]:
    if name == 'lucas':
        d = np.hypot(X - px, Z - pz)
        height = np.where(d < radius - 3, level_y, height)

clearance = level + 0.75 + (distance - width).clip(0) * 0.8
height = np.where(distance < width + 5, np.minimum(height, clearance), height)
height = height * (1 - inside) + np.minimum(height, bed) * inside
height = height.astype(np.float32)
for name, road in roads.items():
    spans = [sorted((bridge['points'][0][0], bridge['points'][-1][0])) for bridge in bridges if bridge['road'] == name]
    for point in road['points']:
        if not any(a - 3 < point[0] < b + 3 for a, b in spans):
            u, v = np.clip(point[0] + SIZE / 2, 0, SIZE - 1e-3), np.clip(point[2] + SIZE / 2, 0, SIZE - 1e-3)
            i, j = int(u), int(v)
            f, g = u - i, v - j
            point[1] = round(float((height[j, i] * (1 - f) + height[j, i + 1] * f) * (1 - g) + (height[j + 1, i] * (1 - f) + height[j + 1, i + 1] * f) * g), 3)

log('luz do relevo')


def sample(field, u, v):
    return cv2.remap(field.astype(np.float32), u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def shadow(elevation, azimuth, softness=0.05):
    el, az = np.radians(elevation), np.radians(azimuth)
    dx, dz = np.sin(az), -np.cos(az)
    lift = np.tan(el)
    top = height.copy()
    lit = np.ones((N, N), np.float32)
    dist = 1.5
    while dist < 420 and dist * lift < 190:
        sx, sz = X + dx * dist + SIZE / 2, Z + dz * dist + SIZE / 2
        s = sample(top, sx, sz)
        lit = np.minimum(lit, (((height + 0.4 + dist * lift) - s) / (dist * softness + 0.15) * 0.5 + 0.5).clip(0, 1))
        dist *= 1.09
        dist += 0.6
    return ndi.gaussian_filter(lit, 0.7)


SUN = (38, 140)
ORBS = {'lucas': 38, 'natal': 14, 'praia': 50, 'serra': 16, 'mistico': 20}


def horizon(a):
    best = np.zeros((N, N), np.float32)
    for dist in (2, 4, 7, 12, 20, 34, 58, 95, 150):
        s = sample(height, X + np.sin(np.radians(a)) * dist + SIZE / 2, Z - np.cos(np.radians(a)) * dist + SIZE / 2)
        best = np.maximum(best, (s - height) / np.hypot(dist, s - height + 1e-3))
    return 1 - best ** 2


with ThreadPoolExecutor(6) as pool:
    cast = pool.submit(shadow, *SUN)
    around = [pool.submit(horizon, a) for a in np.linspace(0, 360, 12, endpoint=False)]
    sunlit = cast.result()
    sky = (sum(v.result() for v in around) / 12).clip(0, 1)

log('clima e camadas')
score = np.stack([np.min([np.hypot(X - ax, Z - az) for ax, az in ANCHORS[b]], axis=0) for b in BIOMES])
weights = np.exp(-(score - score.min(0)) / 16)
weights /= weights.sum(0)
wl, wn, wp, ws, wm = weights
gz, gx = np.gradient(ndi.gaussian_filter(height, 0.8))
slope = np.degrees(np.arctan(np.hypot(gx, gz)))
curve = ndi.gaussian_filter(height, 6) - height
patch = fbm(48, 4, 61)
fine = fbm(9, 3, 62)
woods = step(-4, 6, within(WOODS, 1) + detail * 3)
moist = np.exp(-((distance - width).clip(0)) / 16) * (distance < 60)
rock = step(41 - 5 * wn, 54 - 5 * wn, slope + patch * 9 + fine * 7)
high = step(52 + 50 * ws, 84 + 46 * ws, height + patch * 16)
snow = (np.clip(wn * 1.35 - 0.12, 0, 1) + high * (1 - wp) * 0.9).clip(0, 1) * (1 - step(42, 56, slope + fine * 8))
sand = sandy * (1 - step(58, 84, shore + patch * 14 + fine * 5)) * (shore > -90)
sand = np.maximum(sand, step(0, 1, 1 - np.abs(shore) / 9) * (height < 2.2) * wp)
wet = sand * (1 - step(0.35, 0.95, height + fine * 0.22))
forest = (ws * step(0.02, 0.42, patch + 0.04) * 0.62 + moist * ws * 0.3 + wl * step(-0.1, 0.35, -patch) * 0.45 + np.maximum(wm * step(0.0, 0.4, patch) * 0.7, wm * woods * 0.95)).clip(0, 1)
outer = np.hypot(X, Z) + patch * 20
gravel = (wl * (1.1 * (1 - step(122, 150, outer)) + 0.8 * step(0.42, 0.7, patch) * step(0.0, 0.5, fine + 0.3)) + (height < -0.5) * 0.4).clip(0, 1)
yard = step(1.5, 4.0, isle) * (height > ISLE['level'] - 2)
square = 1 - step(12, 13.6, np.hypot(X - 260, Z + 76) + detail * 0.8)
strand = step(-3.6, -1.6, mere + fine * 0.8) * (1 - crown)
gravel = np.maximum.reduce([gravel, stone_mask, yard, square, track_mask, strand * 0.85])
dirt = np.maximum(dirt_mask, (1 - step(width + 1, width + 5, distance)) * (distance < 40) * (1 - snow))
layers = np.zeros((8, N, N), np.float32)
free = np.ones((N, N), np.float32)
for index, value in ((3, snow), (5, wet), (2, rock), (4, sand), (6, dirt * (1 - snow * 0.55)), (7, gravel), (1, forest)):
    layers[index] = free * value.clip(0, 1)
    free = free - layers[index]
layers[0] = free
layers = np.stack([ndi.gaussian_filter(v, 0.8) for v in layers])
layers /= layers.sum(0)
clear = np.maximum.reduce([road_mask, dirt_mask, stone_mask, yard, square, track_mask])
clear = ndi.gaussian_filter(np.maximum(clear, (np.hypot(X, Z) < 119).astype(np.float32)), 1.2)
grass = ((layers[0] + layers[1] * 0.45 + layers[4] * 0.0) * (1 - step(26, 38, slope)) * (1 - clear) * (height > 1.4) * (water < -500) * step(-0.62, -0.1, patch + fine * 0.5)).clip(0, 1)

log('arquivos')
low, top = float(np.floor(height.min())), float(np.ceil(height.max()))
q = np.round((height - low) / (top - low) * 65535).astype(np.int64)
coded = q.copy()
coded[:, 1:] -= q[:, :-1]
coded[1:] -= q[:-1]
coded[1:, 1:] += q[:-1, :-1]
coded = ((coded + 32768) & 0xFFFF) - 32768
coded = ((coded << 1) ^ (coded >> 63)).astype('<u2')
packed = np.concatenate([(coded & 255).astype(np.uint8).ravel(), (coded >> 8).astype(np.uint8).ravel()]).tobytes()
with open(os.path.join(DATA, 'relief.bin'), 'wb') as f:
    f.write(gzip.compress(packed, 9, mtime=0))


def picture(name, r, g, b, size=SIZE):
    img = np.stack([b, g, r], -1).clip(0, 1)
    img = cv2.resize(img.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(DATA, name), np.round(img * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])


def weather(name, *planes):
    img = np.stack([planes[2], planes[1], planes[0], planes[3]], -1).clip(0, 1)
    img = cv2.resize(img.astype(np.float32), (256, 256), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(DATA, name), np.round(img * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])


def soil(name, *planes):
    store(os.path.join(DATA, name), [[cv2.resize(plane.clip(0, 1).astype(np.float32), (SIZE, SIZE), interpolation=cv2.INTER_AREA)] for plane in planes], 80)


soil('soil_a.webp', layers[0], layers[1], layers[2])
soil('soil_b.webp', layers[3], layers[4], layers[5])
soil('soil_c.webp', layers[6], layers[7], grass)
soil('sunlight.webp', sunlit, sky, (snow * 0.9 + wn * 0.1).clip(0, 1))
weather('climate.webp', wn, wp, ws, 1 - wm)

np.save(os.path.join(OUT, 'height.npy'), height)
np.save(os.path.join(OUT, 'uncut.npy'), uncut.astype(np.float32))
np.save(os.path.join(OUT, 'layers.npy'), (layers * 255).astype(np.uint8))
np.save(os.path.join(OUT, 'water.npy'), water)
np.save(os.path.join(OUT, 'clear.npy'), (clear * 255).astype(np.uint8))
np.save(os.path.join(OUT, 'slope.npy'), slope.astype(np.float32))
np.save(os.path.join(OUT, 'weights.npy'), (weights * 255).astype(np.uint8))
sight = (X > 184) & (X < 256) & (Z > 8) & (Z < 36)
kept = np.maximum.reduce([hamlet, 1 - step(4.6, 6.2, away), step(-9, -6, isle), step(-5, -3, mere), sight.astype(np.float32), 1 - step(19, 21, np.hypot(X - 243, Z + 172))])
np.save(os.path.join(OUT, 'kept.npy'), (kept * 255).astype(np.uint8))

layout = {
    'size': SIZE, 'samples': N, 'height': {'min': low, 'max': top}, 'sea': 0,
    'biomes': {k: {'center': [CENTER[k][0], LEVEL[k], CENTER[k][1]]} for k in BIOMES},
    'suns': {k: {'elevation': v, 'azimuth': SUN[1]} for k, v in ORBS.items()},
    'pads': [{'name': n, 'x': x, 'z': z, 'radius': r, 'y': y} for n, x, z, r, y, _ in PADS + TERRACES],
    'woods': WOODS,
    'lake': LAKE,
    'meres': [{'name': 'vesper', 'level': MERE['level'], 'shore': [[round(float(v), 2) for v in p] for p in spline(MERE['shore'], 6, True)[:-1]]}],
    'rails': [{'name': 'night', 'points': [[round(float(v), 3) for v in (p[0], p[2], p[1])] for p in rail[:-1]], 'stretches': stretches}],
    'river': [[round(float(v), 3) for v in (p[0], p[2], p[1], p[3])] for p in river],
    'roads': roads, 'bridges': bridges, 'tunnels': tunnels,
}
json.dump(layout, open(os.path.join(ROOT, 'shared', 'layout.json'), 'w'), separators=(',', ':'))

log('mapa')
palette = np.array([[92, 112, 58], [70, 74, 42], [112, 108, 102], [238, 242, 248], [226, 204, 160], [176, 148, 108], [134, 108, 80], [66, 64, 66]], np.float32)
color = np.tensordot(layers, palette, axes=(0, 0))
light = (0.55 + 0.75 * ((-gx * -0.6 + -gz * -0.6 + 1) / np.sqrt(gx * gx + gz * gz + 1) - 0.62)).clip(0.25, 1.35)
picture_map = color * light[..., None] * (0.55 + 0.45 * sky)[..., None]
deep = np.exp(height.clip(-12, 0) / 3.2)[..., None]
sea = np.array([34, 96, 122], np.float32) * (1 - deep) + np.array([92, 190, 190], np.float32) * deep
picture_map = np.where((water > -500)[..., None], picture_map * 0.25 + sea * 0.75, picture_map)
picture_map = np.where(road_mask[..., None] > 0.5, [58, 58, 60], picture_map)
picture_map = picture_map.clip(0, 255).astype(np.uint8)[..., ::-1]
big = cv2.resize(picture_map, (1600, 1600), interpolation=cv2.INTER_CUBIC)
k = 1600 / SIZE
for v in range(-500, 501, 50):
    p = int((v + SIZE / 2) * k)
    strong = v % 100 == 0
    layer = big.copy()
    cv2.line(layer, (p, 0), (p, 1600), (255, 255, 255), 1)
    cv2.line(layer, (0, p), (1600, p), (255, 255, 255), 1)
    big = cv2.addWeighted(layer, 0.34 if strong else 0.13, big, 0.66 if strong else 0.87, 0)
    if strong:
        cv2.putText(big, f'x{v}', (p + 3, 14), 0, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
        cv2.putText(big, f'z{v}', (3, p - 4), 0, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
for n, x, z, r, y, _ in PADS:
    cv2.circle(big, (int((x + 512) * k), int((z + 512) * k)), int(r * k), (80, 220, 255), 1, cv2.LINE_AA)
    cv2.putText(big, f'{n} y{y:g}', (int((x + 512) * k) - 34, int((z + 512) * k)), 0, 0.5, (255, 255, 255), 2, cv2.LINE_AA)
    cv2.putText(big, f'{n} y{y:g}', (int((x + 512) * k) - 34, int((z + 512) * k)), 0, 0.5, (0, 0, 0), 1, cv2.LINE_AA)
for name, road in roads.items():
    x, y, z = road['points'][len(road['points']) // 2]
    cv2.putText(big, name, (int((x + 512) * k) + 8, int((z + 512) * k) - 8), 0, 0.45, (60, 60, 255), 1, cv2.LINE_AA)
cv2.imwrite(os.path.join(NOTES, 'map.jpg'), big, [cv2.IMWRITE_JPEG_QUALITY, 88])
worst = {n: max(abs(b[1] - a[1]) / max(np.hypot(b[0] - a[0], b[2] - a[2]), 0.01) for a, b in zip(r['points'], r['points'][1:])) for n, r in roads.items()}
log('rampa maxima ' + ', '.join(f'{n} {v * 100:.0f}%' for n, v in worst.items()))
log(f'altura {height.min():.1f} a {height.max():.1f}; arquivos ' + ', '.join(f'{f} {os.path.getsize(os.path.join(DATA, f)) // 1024}KB' for f in sorted(os.listdir(DATA)) if f.endswith(('.bin', '.webp'))))
