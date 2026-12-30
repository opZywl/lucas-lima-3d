import json
import math
import os

import numpy as np

from lair_shape import box, facing, lathe, plate, rod, turned
from santuario_clay import ROOT, Piece, merged, unit

with open(os.path.join(ROOT, 'shared', 'lair.json'), encoding='utf8') as f:
    LAIR = json.load(f)
TURN = LAIR['yaw'] - math.pi
WOOD, DARK, PALE = ('#b9784a', '#a4633f', '#c98a55'), '#6e4436', '#d8a56c'
IRON, ROPE, BONE, GLASS = '#4d3640', '#c9a878', '#fff3dc', '#fff0c8'
REST = -5.4
POLE = (13.9, 51.8)


def local(x, z):
    c, w = math.cos(TURN), math.sin(TURN)
    dx, dz = x - LAIR['centre'][0], z - LAIR['centre'][1]
    return dx * c - dz * w, dx * w + dz * c


def deck():
    x, y, z = LAIR['lift']['deck']
    u, v = local(x, z)
    return np.array((u, y, v))


def lying(piece, much=0.75):
    piece.set('snow', np.where(piece.normals[:, 1] > 0.8, much, 0.0))
    return piece


def lantern(at, lean=0.0):
    glass = lathe([(0.17, -0.44), (0.27, -0.3), (0.27, 0.0), (0.2, 0.12)], 6, tones=GLASS)
    glass.set('lamp', np.ones(len(glass.points)))
    top = lying(lathe([(0.0, 0.5), (0.13, 0.32), (0.37, 0.1), (0.2, 0.08)], 6, tones=IRON), 0.0)
    low = lathe([(0.2, -0.42), (0.17, -0.52), (0.0, -0.54)], 6, tones=IRON)
    return merged([glass, top, low]).turn(turned(0.3, 0.0, lean)).move(*at)


def sprung(foot, high, way, arm, seed):
    foot, way = np.asarray(foot, float), unit(np.asarray(way, float))
    top = foot + (0, high, 0) + way * 0.16
    post = rod([foot - (0, 0.7, 0), foot + (0, high * 0.5, 0) - way * 0.12, top], [0.17, 0.14, 0.11], 5, WOOD[1], DARK, seed=seed)
    tip = top + way * arm + (0, 0.16, 0)
    hook = rod([top - (0, 0.42, 0), top + way * arm * 0.45 + (0, 0.3, 0), tip], [0.07, 0.06, 0.05], 4, IRON, IRON, caps=(False, True))
    return [post, hook], tip - (0, 0.62, 0)


def warmed(piece, lamps, reach):
    glow = piece.get('lamp')
    for spot in lamps:
        way = np.asarray(spot, float) - piece.points
        far = np.maximum(np.linalg.norm(way, axis=1), 1e-3)
        facing_ = np.clip((piece.normals * way).sum(1) / far * 0.7 + 0.3, 0, 1)
        glow = np.maximum(glow, np.clip(0.95 * facing_ / (1 + (far / reach) ** 2), 0, 0.8))
    piece.set('lamp', glow)
    return piece


SKULL = [(-0.52, 0.42), (-0.60, 0.72), (-0.50, 1.04), (-0.24, 1.26), (0.08, 1.30), (0.40, 1.16), (0.58, 0.86), (0.60, 0.56), (0.48, 0.38), (0.34, 0.30), (0.33, 0.02), (0.12, -0.04), (-0.14, -0.02), (-0.34, 0.06), (-0.34, 0.32)]
ARROW = [(0.0, 0.62), (-0.42, 0.08), (-0.17, 0.10), (-0.15, -0.56), (0.16, -0.52), (0.15, 0.11), (0.43, 0.10)]


def flat(outline, z, tone, at=(0, 0), size=1.0):
    points = np.array([(at[0] + x * size, at[1] + y * size, 0) for x, y in outline])
    piece = plate(points[:, :2], 0.02, np.eye(3), (0, 0, 0), tone, None, None)
    piece.points[:, 2] = z
    return facing(piece, (0, 0, -1))


def oval(cx, cy, a, b, tilt, n=7):
    t = np.arange(n) * math.tau / n
    x, y = np.cos(t) * a, np.sin(t) * b
    return [(cx + p * math.cos(tilt) - q * math.sin(tilt), cy + p * math.sin(tilt) + q * math.cos(tilt)) for p, q in zip(x, y)]


def sign():
    out = []
    for side, lean in ((-1, 0.05), (1, -0.035)):
        out.append(rod([(side * 1.42, -0.9, 0.12), (side * 1.42 + lean, 1.6, 0.14), (side * 1.42 + lean * 2.4, 3.72, 0.1)], [0.17, 0.15, 0.13], 5, WOOD[1], DARK, seed=3 + side))
    for k, (y, wide, tall, roll, shift) in enumerate(((1.78, 1.98, 0.30, 0.012, 0.04), (2.42, 2.12, 0.31, -0.022, -0.05), (3.07, 1.90, 0.31, 0.026, 0.08))):
        out.append(lying(box((shift, y, -0.02), (wide, tall, 0.06), turned(0, 0, roll), WOOD[k]), 0.8 if k == 2 else 0.0))
    face = lying(plate(SKULL, 0.14, turned(math.pi), (0.1, 3.42, -0.03), BONE, BONE, BONE), 0.0)
    face.set('bone', np.full(len(face.points), 0.9))
    out.append(face)
    for q, tilt in ((-0.24, -0.25), (0.27, 0.22)):
        out.append(flat(oval(0.1 + q, 4.10, 0.185, 0.16, tilt), -0.115, '#14103a'))
        spark = flat(oval(0.1 + q * 0.98, 4.09, 0.115, 0.10, tilt, 6), -0.13, '#2b6f8a')
        spark.set('eye', np.full(len(spark.points), 0.95))
        out.append(spark)
    out.append(flat([(0.03, 3.72), (0.19, 3.73), (0.11, 3.92)], -0.115, '#14103a'))
    for x in (-0.04, 0.12, 0.28):
        out.append(flat([(x - 0.02, 3.42), (x + 0.025, 3.42), (x + 0.03, 3.60), (x - 0.03, 3.60)], -0.115, '#5a55a0'))
    out.append(lying(plate(np.array(ARROW) * 1.62, 0.12, turned(0, 0, 0.09), (2.42, 2.52, -0.2), WOOD[1], '#ffc83a', WOOD[1]), 0.6))
    out[-1].set('lamp', np.full(len(out[-1].points), 0.34))
    arm, spot = [], np.array((-2.42, 2.78, -0.06))
    arm.append(rod([(-1.34, 3.5, 0.1), (-1.95, 3.78, 0.02), (-2.42, 3.42, -0.06)], [0.07, 0.06, 0.05], 4, IRON, IRON, caps=(False, True)))
    piece = warmed(merged(out + arm), [spot + (0.05, -0.1, -0.25)], 1.5)
    return merged([piece, lantern(spot, 0.06)])


def planted():
    spec = LAIR['sign']
    x, y, z = spec['at']
    u, v = local(x, z)
    return sign().turn(turned(spec['yaw'] - TURN, 0, spec['roll'])).move(u, y, v)


def sagging(a, b, drop, n=6):
    t = np.linspace(0, 1, n + 1)[:, None]
    a, b = np.asarray(a, float), np.asarray(b, float)
    path = a + (b - a) * t
    path[:, 1] -= (4 * t * (1 - t))[:, 0] * drop
    return path


def struck(rock, at, way):
    a, b, c = (rock.points[rock.tris[:, k]] for k in range(3))
    e1, e2 = b - a, c - a
    h = np.cross(way, e2)
    det = (e1 * h).sum(1)
    flat = np.abs(det) < 1e-9
    inv = np.where(flat, 0, 1 / np.where(flat, 1, det))
    s = at - a
    u = (s * h).sum(1) * inv
    q = np.cross(s, e1)
    v = (q * way).sum(1) * inv
    t = (e2 * q).sum(1) * inv
    hit = ~flat & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-3)
    return at + way * t[hit].min()


def waist(rock, u, v, y, reach, n=10, loose=0.07):
    own = rock.points[rock.tris]
    own = own[(np.abs(own[:, :, 0] - u).max(1) < reach) & (np.abs(own[:, :, 2] - v).max(1) < reach)]
    cut = []
    for k in range(3):
        a, b = own[:, k], own[:, (k + 1) % 3]
        over = (a[:, 1] - y) * (b[:, 1] - y) < 0
        a, b = a[over], b[over]
        cut.append(a + (b - a) * ((y - a[:, 1]) / (b[:, 1] - a[:, 1]))[:, None])
    cut = np.concatenate(cut)[:, [0, 2]]
    middle = (cut.min(0) + cut.max(0)) / 2
    turn = np.arange(n) * math.tau / n
    ways = np.stack([np.cos(turn), np.sin(turn)], 1)
    far = ((cut - middle) @ ways.T).max(0) + loose
    return np.array([(middle[0] + w[0] * r, y + 0.05 * math.sin(a * 2 + 1), middle[1] + w[1] * r) for w, r, a in zip(ways, far, turn)])


PROPS = {0: (14.2, 71.4, 49.6), 1: (14.2, 71.8, 48.0), 2: (14.4, 72.6, 46.4), 3: (15.4, 74.2, 46.2), 4: (16.6, 73.0, 48.0), 6: (14.8, 76.2, 52.0), 7: (13.8, 74.6, 52.8), 8: (13.8, 73.0, 52.2), 9: (13.8, 71.8, 51.2)}


def station(rock):
    x, y, z = deck()
    out = []
    for k, goal in PROPS.items():
        a = math.radians(36 * (k + 0.5) + 1.13) - TURN
        top = np.array((x + math.sin(a) * 3.95, y + REST + 0.3, z + math.cos(a) * 3.95))
        way = unit(np.array(goal, float) - top)
        foot = struck(rock, top, way) + way * 0.9
        out.append(rod([foot, top], [0.25, 0.23], 5, WOOD[k % 3], DARK, seed=k))
    for u, v, high, reach in ((17.95, 43.6, 86.7, 3.4), (11.7, 54.1, 86.9, 2.6)):
        coil = waist(rock, u, v, high, reach)
        out.append(rod(np.vstack([coil, coil[:1]]), [0.1, 0.1], 4, ROPE, ROPE, caps=(False, False)))
        near = coil[np.argmin(np.hypot(coil[:, 0] - x, coil[:, 2] - z))]
        way = unit((near - (x, y, z)) * (1, 0, 1))
        out.append(rod(sagging(near, np.array((x, y - 0.12, z)) + way * 4.62, 0.5), [0.09, 0.09], 4, ROPE, ROPE, caps=(False, False)))
    way = np.array((x - POLE[0], 0, z - POLE[1]))
    pole, spot = sprung((POLE[0], 84.0, POLE[1]), 3.7, way, 1.05, 11)
    piece = warmed(merged(out + pole), [spot], 1.8)
    return merged([piece, lantern(spot, -0.05)])


def bodies():
    spec = LAIR['sign']
    x, y, z = spec['at']
    u, v = local(x, z)
    spun = turned(spec['yaw'] - TURN, 0, spec['roll'])
    beam = lambda cx, cy, half: (np.array([(cx + a * half[0], cy + b * half[1], 0.05 + c * half[2]) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]) @ spun.T + (u, y, v)).round(3)
    high = lambda px, pz, r, top: np.array([(px + math.cos(a) * r, q, pz + math.sin(a) * r) for q in (83.4, 84 + top) for a in np.arange(5) * math.tau / 5]).round(3)
    return [beam(-1.42, 1.5, (0.17, 2.2, 0.17)), beam(1.42, 1.5, (0.17, 2.2, 0.17)), beam(0, 2.5, (2.1, 1.0, 0.1)), high(POLE[0], POLE[1], 0.2, 3.7)]


def dock(rock):
    return planted(), station(rock)
