import math
import os
import subprocess
import sys
import tempfile
import time

import numpy as np

import lair_chute as chute
import lair_dock
import lair_sculpt as s
from santuario_clay import ROOT, Dark, Piece, blend, grid, linear, merged, unit

OUT = os.path.join(ROOT, 'blender', 'out', 'lair')
FIELDS = ('snow', 'eye', 'lamp', 'bone')
BED = (0.0, -5.0)
STEP = (0.75, 0.26)


def store(name, piece, fields=FIELDS):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f'{name}.mesh'), 'wb') as f:
        f.write(np.array([len(piece.points), len(piece.tris)], '<u4').tobytes())
        for value in (piece.points, piece.normals, piece.tone, piece.shade[:, None], np.stack([piece.get(k) for k in fields], 1)):
            f.write(np.asarray(value, '<f4').tobytes())
        f.write(np.asarray(piece.tris, '<u4').tobytes())


def slim(piece, target, error=1.2, bend=0.5, dye=1.4, lock=None, fields=FIELDS):
    if len(piece.tris) <= target:
        return piece
    traits = np.concatenate([piece.normals, piece.tone, np.stack([piece.get(k) for k in fields], 1)], 1)
    weights = [bend] * 3 + [dye] * 3 + [dye * 0.8, dye, dye * 0.5, dye * 0.3]
    lock = np.zeros(len(piece.points), bool) if lock is None else lock
    with tempfile.TemporaryDirectory() as folder:
        spot = os.path.join(folder, 'mesh')
        with open(spot, 'wb') as f:
            f.write(np.array([len(piece.points), len(piece.tris), target, len(weights)], '<u4').tobytes())
            f.write(np.array([error], '<f4').tobytes() + np.array(weights, '<f4').tobytes())
            f.write(piece.points.astype('<f4').tobytes() + traits.astype('<f4').tobytes() + lock.astype('u1').tobytes() + piece.tris.astype('<u4').tobytes())
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'lair.mesh.mjs'), spot], check=True)
        tris = np.frombuffer(open(spot + '.out', 'rb').read(), '<u4').reshape(-1, 3).astype(int)
    kept = Piece(piece.points, tris, piece.normals, piece.tone)
    kept.shade, kept.glow, kept.extra = piece.shade, piece.glow, piece.extra
    return kept.take(np.ones(len(tris), bool))


def relief(points):
    high = np.fromfile(os.path.join(ROOT, 'notes', 'covil', 'alturas.f32'), '<f4').reshape(1024, 1024)
    turn = 2.234 - math.pi
    c, w = math.cos(turn), math.sin(turn)
    x, z = 782 + points[:, 0] * c + points[:, 2] * w, 180 - points[:, 0] * w + points[:, 2] * c
    i, j = np.clip(x.astype(int), 0, 1022), np.clip(z.astype(int), 0, 1022)
    a, b = x - i, z - j
    return (high[j, i] * (1 - a) + high[j, i + 1] * a) * (1 - b) + (high[j + 1, i] * (1 - a) + high[j + 1, i + 1] * a) * b


def buried(piece, deep=1.6):
    under = relief(piece.points) - piece.points[:, 1] > deep
    return under[piece.tris].all(1)


def calm(piece, value, rounds):
    edge = np.concatenate([piece.tris[:, [i, (i + 1) % 3]] for i in range(3)])
    edge = np.concatenate([edge, edge[:, ::-1]])
    many = np.maximum(np.bincount(edge[:, 0], minlength=len(value)), 1)
    for _ in range(rounds):
        value = value * 0.35 + 0.65 * np.bincount(edge[:, 0], value[edge[:, 1]], len(value)) / many
    return value


def islands(count, tris, rounds=600):
    label = np.arange(count)
    for _ in range(rounds):
        low = label[tris].min(1)
        before = label.copy()
        for k in range(3):
            np.minimum.at(label, tris[:, k], low)
        label = label[label]
        if (label == before).all():
            break
    return label


def cleared(piece, value, least):
    corners = piece.points[piece.tris]
    area = np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1) / 2
    for full in (True, False):
        own = (value > 0.46) == full
        held = piece.tris[own[piece.tris].all(1)]
        label = islands(len(value), held)
        size = np.bincount(label[held[:, 0]], area[own[piece.tris].all(1)], len(value))
        value = np.where(own & (size[label] < least * (1 if full else 0.4)), 0.0 if full else 0.75, value)
    return value


def within(x, y, z):
    ax = np.abs(x)
    return (np.minimum(s.cave(x, y, z), s.mouth(x, y, z)) < 1.8) & (z < 27.5) & (y > 82.5) & (y < 108)


def ground(points):
    x, z = points[:, 0], points[:, 2]
    r, a = np.hypot(x - BED[0], z - BED[1]), np.arctan2(x - BED[0], z - BED[1])
    grain = np.clip(s.rough(x, np.full_like(x, 84), z, 5.5, 61, 1.0) * 1.2, -1, 1)
    ice = blend(linear('#1c2f86'), linear('#3f6cd8'), np.clip(0.42 + 0.42 * grain, 0, 1))
    snow = s.smooth(9.0, 21.0, z + 4.5 * np.sin(x * 0.34 + 0.6) - 0.036 * np.abs(x) ** 1.6 + 2.6 * grain)
    tone = blend(ice, np.array((0.86, 0.925, 1.0)), np.maximum(snow, s.smooth(19.0, 22.5, z)))
    star = 12.6 + 2.6 * np.cos(a * 7 + 0.8) + 1.7 * np.cos(a * 13 + 2.0) + 3.6 * np.clip(np.cos(a), 0, 1) ** 3
    return blend(tone, linear('#0b0a22'), s.smooth(star, star - 4.2, r) * 0.92)


def cavern(y, z, inset):
    lo, hi = np.zeros(np.shape(y)), np.full(np.shape(y), 26.0)
    for _ in range(24):
        mid = (lo + hi) / 2
        deep = s.cave(mid, y, z) < -inset
        lo, hi = np.where(deep, mid, lo), np.where(deep, hi, mid)
    return lo


def cheeks():
    out = []
    v, y = np.linspace(-8.2, 4.8, 9), np.array([83.0, 85.6, 88.2, 90.8, 93.4, 96.0, 98.4, 100.6])
    tall, along = np.meshgrid(y, v, indexing='ij')
    near = cavern(tall, along, -0.25)
    bone = np.interp(tall, [83, 86, 90, 95, 99, 101], [22.6, 22.8, 24.0, 25.2, 19, 15])
    for side in (-1, 1):
        rough = s.rough(near * side, tall, along, 5.0, 91, 0.55, 1.2)
        wide = near + 0.7 * s.smooth(-8.2, -10.5, along) + s.smooth(-5.0, -1.0, along) * (0.7 + rough) * s.smooth(100, 95, tall)
        wide = wide + (bone - wide) * s.smooth(0.6, 4.8, along)
        piece = Piece(*grid(np.stack([side * wide, tall, along], -1)))
        out.append(piece if piece.normals[:, 0].mean() * side < 0 else piece.flip())
    return merged(out)


def eye_of(x, y, z):
    u, v = s.spun(np.abs(x), y - s.LIFT, (14.6, 114.2), 0.22)
    return s.super_(u / 9.8, v / 8.6, 2.5)


def paint(piece):
    p, n = piece.points, piece.normals
    x, y, z = (k.astype('f4') for k in p.T)
    ax = np.abs(x)
    level = calm(piece, n[:, 1], 3)
    bone = np.minimum(np.minimum(s.skull(x, y, z), s.ramus(x, y, z)), s.mandible(x, y, z) + 0.4)
    spike = s.horns(x, y, z)
    rock = np.minimum(np.minimum(s.base(x, y, z), s.pillar(x, y, z)), spike)
    pale = s.smooth(1.1, -0.5, bone - rock)
    cell = s.rough(x, y, z, 24, 7, 1.0, 1.6)
    grain = np.clip(cell * 1.1, -1, 1)
    high = s.smooth(70, 190, y)
    tint = blend(linear('#12122c'), linear('#2f3a80'), np.clip(0.34 + 0.44 * grain + 0.18 * high, 0, 1))
    bony = blend(linear('#b3bdf0'), linear('#f1eeff'), np.clip(s.smooth(74, 126, y) + 0.12 * grain, 0, 1))
    tone = blend(tint, bony, pale)
    horn = s.smooth(1.0, -0.4, spike - np.minimum(np.minimum(s.base(x, y, z), s.pillar(x, y, z)), bone))
    reach = s.smooth(38, 60, ax + 0.5 * np.maximum(y - 168, 0))
    tone = blend(tone, blend(linear('#17173a'), linear('#d5dcff'), reach ** 1.3), horn)
    eye = eye_of(x, y, z)
    hole = s.smooth(1.12, 1.0, eye) * s.smooth(31.0, 26.5, z) * (z > 2)
    hole = np.maximum(hole, s.smooth(0.9, -0.2, s.nose(x, y - s.LIFT, z)) * s.smooth(33.0, 28.0, z) * (z > 10))
    hole = np.maximum(hole, s.smooth(1.4, 0.2, s.broken(x, y, z)) * (bone > -9) * 0.72)
    for path, wide in s.CRACKS + s.SPLITS:
        hole = np.maximum(hole, s.smooth(0.7, -0.2, s.rope(x, y, z, path, np.linspace(wide, wide * 0.42, len(path)))) * 0.9)
    inside = within(x, y, z)
    hole = np.where(inside, 0.0, hole)
    tone = blend(tone, linear('#100e30'), hole)
    need = np.interp(y, [50, 110, 160, 190], [0.60, 0.64, 0.58, 0.46])
    snow = s.smooth(need - 0.10, need + 0.10, level + 0.04 * grain) * (1 - s.smooth(0.2, 0.6, hole)) * ~inside
    level_ = (np.abs(y - s.FLOOR) < 0.35) & (n[:, 1] > 0.8)
    step = inside & level_
    tone[step] = ground(p[step])
    spill = level_ * s.smooth(3.6, 2.2, chute.spilled(p) + 0.7 * grain) * s.smooth(24.5, 29.0, z)
    piece.tone = blend(tone, linear('#5fb4f6'), spill)
    piece.set('snow', np.where(step, s.smooth(19.0, 23.0, z), cleared(piece, snow, 11.0)) * (1 - spill))
    piece.set('bone', np.maximum(pale, horn * reach) * (1 - hole) * ~inside)
    piece.set('core', np.where((z > 2) & (y > 100), s.smooth(0.95, 0.1, eye) * s.smooth(24.0, 12.0, z), 0.0))
    return piece


def cast(dark, piece, spot, reach, wrap=0.2, rounds=2):
    way = np.asarray(spot, float) - piece.points
    far = np.linalg.norm(way, axis=1)
    facing = np.clip((piece.normals * way).sum(1) / np.maximum(far, 1e-6) * (1 - wrap) + wrap, 0, 1)
    seen = np.zeros(len(far))
    near = far < reach * 7
    seen[near] = dark.sees(piece.points[near], piece.normals[near], spot)
    return calm(piece, seen, rounds) * facing / (1 + (far / reach) ** 2)


def lit(dark, piece):
    eyes = sum(cast(dark, piece, (side * 14.8, 116.4, 20.5), 7.0) for side in (-1, 1))
    piece.set('eye', np.clip(0.62 * eyes + 0.62 * piece.get('core') ** 1.4, 0, 1))
    piece.set('lamp', np.clip(cast(dark, piece, (0, 92, 13), 13.0, 0.35), 0, 1))
    return piece


def fang(at, way, long, wide, thick, seed, bend=(0, 0, 0), snap=0.0, turn=0.0, tone=None):
    dice = np.random.default_rng(seed)
    at, way = np.asarray(at, float), unit(np.asarray(way, float))
    side = np.array((math.cos(turn), 0, math.sin(turn)))
    side = unit(side - way * (side @ way))
    tall = np.cross(way, side)
    k = np.array([0, 0.14, 0.38, 0.62, 0.84, 1.0]) * (1 - snap)
    size = np.interp(k, [0, 0.14, 0.38, 0.62, 0.84, 1], [0.86, 1.0, 0.80, 0.52, 0.25, 0.02])
    path = at + way * (k * long)[:, None] + np.asarray(bend, float) * (k ** 2)[:, None]
    a = np.arange(7) * math.tau / 7 + dice.uniform(0, 1)
    ridge = 1 + 0.13 * np.cos(a * 3 + dice.uniform(0, 6))
    rows = path[:, None] + side * (np.cos(a) * ridge)[None, :, None] * (size * wide / 2)[:, None, None] + tall * (np.sin(a) * ridge)[None, :, None] * (size * thick / 2)[:, None, None]
    if snap:
        rows[-1] += way * (np.cos(a - dice.uniform(0, 6)) * 0.42 * wide * size[-1] + dice.uniform(-0.35, 0.35, 7) * wide * size[-1])[:, None]
    points, tris = grid(rows, True, (False, True))
    piece = Piece(points, tris)
    if piece.normals[7] @ (rows[1, 0] - path[1]) < 0:
        piece.flip()
    along = np.clip((piece.points - at) @ way / long, 0, 1)
    low, high = tone or ('#8d95dc', '#fbf8ff')
    piece.tone = blend(linear(low), linear(high), np.clip(along * 1.5, 0, 1) ** 0.9)
    piece.set('bone', np.clip(0.35 + along, 0, 1))
    return piece


UPPER = [
    (-1.36, 7.4, 3.0, 0), (-1.08, 4.6, 2.7, 0), (-0.80, 6.4, 3.3, 0), (-0.53, 11.2, 4.7, 0), (-0.29, 4.0, 2.7, 0), (-0.09, 5.4, 3.2, 0),
    (0.14, 3.4, 2.6, 0), (0.36, 5.0, 3.0, 0), (0.60, 11.6, 4.9, 0.46), (0.86, 6.8, 3.2, 0), (1.12, 5.2, 2.8, 0), (1.38, 7.8, 3.0, 0)
]
LOWER = {
    -1: [(0.50, 4.6, 2.7, 0), (0.72, 8.8, 4.2, 0), (0.98, 5.2, 3.1, 0), (1.25, 7.0, 3.6, 0), (1.52, 4.4, 2.8, 0)],
    1: [(0.52, 7.6, 3.9, 0), None, (1.02, 9.4, 4.4, 0.42), None, (1.54, 7.0, 3.4, 0)]
}


def teeth():
    out = []
    for i, (a, long, wide, snap) in enumerate(UPPER):
        x, z = 16.6 * math.sin(a) / math.sin(1.2), 11.5 + 19.6 * math.cos(a)
        x = math.copysign(min(abs(x), 17.2), x)
        out.append(fang((x, 97.2 + s.LIFT, z), (0.02 * x, -1, 0.10), long + 1.4, wide, wide * 0.92, 40 + i, (-0.045 * x, 0, -1.6), snap, -a * 0.8))
    for side, list_ in LOWER.items():
        for i, own in enumerate(list_):
            if own is None:
                continue
            a, long, wide, snap = own
            x, z = side * 20.4 * math.sin(a) ** 0.8, 24 + 34.0 * math.cos(a) ** 0.85
            out.append(fang((x, 82.6, z), (0.012 * x, 1, 0.16), long + 1.4, wide, wide * 0.9, 80 + i + 10 * (side > 0), (-0.05 * x, 0, -1.2), snap, -side * a * 0.8))
    return merged(out)


def icicles(piece):
    p, n = piece.points, piece.normals
    x, y, z = p.T
    good = (n[:, 1] < -0.25) & (z > 2) & (y > 70) & (y < 152) & (np.abs(x) < 42)
    good &= ~within(*(k.astype('f4') for k in p.T)) & ~((eye_of(x, y, z) < 1.0) & (z < 24)) & ~((np.abs(x) < 9) & (y > 97) & (y < 116))
    good &= ~((np.abs(x) < 15) & (y < 101) & (y > 84))
    spots = np.nonzero(good)[0]
    dice = np.random.default_rng(12)
    dice.shuffle(spots)
    taken, out = [], []
    for i in spots:
        if len(out) >= 46:
            break
        if any(np.linalg.norm(p[i] - q) < 2.5 for q in taken):
            continue
        taken.append(p[i])
        long = dice.uniform(1.6, 3.4) + 3.6 * dice.random() ** 3
        r = 0.32 + 0.09 * long
        a = np.arange(5) * math.tau / 5 + dice.uniform(0, 1)
        ring = p[i] + np.stack([np.cos(a) * r, np.full(5, 0.5), np.sin(a) * r], 1)
        points = np.vstack([ring, p[i] + (0, -long, 0)])
        tris = np.array([[k, (k + 1) % 5, 5] for k in range(5)])
        one = Piece(points, tris)
        if one.normals[0] @ (points[0] - p[i]) < 0:
            one.flip()
        one.tone = np.vstack([np.tile(linear('#a9ccff'), (5, 1)), linear('#f2fbff')[None]])
        one.set('bone', np.full(6, 0.7))
        out.append(one)
    return merged(out)


def sunk(piece, deep=0.35):
    spots = np.concatenate([piece.points[piece.tris], piece.points[piece.tris].mean(1)[:, None]], 1)
    under = s.outside(*(k.astype('f4') for k in spots.reshape(-1, 3).T)).reshape(-1, 4) < -deep
    return under.all(1)


def largest(piece, least=0.2):
    label = islands(len(piece.points), piece.tris)
    size = np.bincount(label[piece.tris[:, 0]], minlength=len(label))
    return piece.take(size[label[piece.tris[:, 0]]] > least * size.max())


def opened(piece):
    piece = piece.take(~chute.hidden(piece))
    chute.parted(piece)
    return piece


def zones(piece):
    x, y, z = piece.points[piece.tris].mean(1).T
    hollow = within(x, y, z) & (z < 24)
    front = (z > -14) & (y > 66) & (np.abs(x) < 44) & (y < 156)
    zone = np.where(hollow, 2, np.where(front, 1, 0))
    first = np.full(len(piece.points), 9)
    last = np.full(len(piece.points), -1)
    for k in range(3):
        np.minimum.at(first, piece.tris[:, k], zone)
        np.maximum.at(last, piece.tris[:, k], zone)
    return zone, first != last


def stepped(piece):
    x, y, z = piece.points.T
    own = (np.abs(y - s.FLOOR) < 0.35) & (piece.normals[:, 1] > 0.8) & (np.abs(x) < 23) & (z > 20)
    k = own * s.smooth(29.0, 25.6, z)
    piece.shade = piece.shade * (1 - k) + STEP[0] * k
    piece.set('lamp', piece.get('lamp') * (1 - k) + STEP[1] * k)
    piece.normals[own & (z < 25.6)] = (0, 1, 0)
    return piece


def crust(h):
    raw = np.load(os.path.join(OUT, f'casca{h}.npz'))
    piece = Piece(raw['points'], raw['tris'], raw['normals'])
    return largest(piece.take(~buried(piece)), 0.02)


def gate():
    u, y = np.linspace(-21, 21, 7), np.array([80.0, 84.6, 90, 101])
    points = np.stack([np.tile(u, 4), np.repeat(y, 7), np.full(28, 14.0)], 1)
    tris = [t for j in range(3) for i in range(6) for t in ((j * 7 + i, j * 7 + i + 1, j * 7 + i + 8), (j * 7 + i, j * 7 + i + 8, j * 7 + i + 7))]
    piece = Piece(points, np.array(tris))
    glow = np.clip(1 - np.abs(points[:, 0]) / 15, 0, 1) * np.interp(points[:, 1], [80, 84.6, 90, 101], [1, 0.9, 0.34, 0])
    piece.tone = blend(linear('#0d0b26'), linear('#2b4fa8'), glow)
    piece.set('lamp', glow * 0.5)
    return piece


def main(h):
    t = time.time()
    kept = os.path.join(OUT, f'casca{h}.npz')
    if 'again' in sys.argv or not os.path.exists(kept):
        g, values = s.field(h)
        print('campo', values.shape, round(time.time() - t, 1), flush=True)
        piece = largest(s.surface(g, values))
        os.makedirs(OUT, exist_ok=True)
        np.savez(kept, points=piece.points, tris=piece.tris, normals=piece.normals)
    piece = paint(opened(crust(h)))
    ice, trim, drift = chute.chute(relief, s.outside)
    print('casca', len(piece.tris), 'escorregador', len(ice.tris), 'pernas e enfeites', len(trim.tris), 'monte', len(drift.tris), round(time.time() - t, 1), flush=True)
    dark = Dark([piece, ice, trim], 1.2)
    dark.shade(piece, 20, 20, 0.2, 1.1)
    stepped(chute.glowing(lit(dark, piece)))
    for own in (ice, trim):
        dark.shade(own, 9, 14, 0.45, 0.75, 1.6)
    bite = teeth()
    dark.shade(bite, 10, 14, 0.5, 0.7)
    lit(dark, bite)
    zone, seam = zones(piece)
    parts = []
    for own, goal, error in ((0, 5650, 90), (1, 8240, 90)):
        mine = piece.take(zone == own)
        used = np.unique(piece.tris[zone == own])
        parts.append(slim(mine, goal, error, lock=seam[used]))
        print('pedra na calha', chute.freed(parts[-1]), flush=True)
    ice = ice.take(~sunk(ice))
    hung = icicles(parts[1])
    dark.shade(hung, 6, 8, 0.6, 0.5)
    lit(dark, hung)
    low, high = lair_dock.dock(merged([parts[0], parts[1], bite]))
    dark.shade(high, 6, 10, 0.55, 0.6)
    outer = merged([parts[0], parts[1], bite, hung, low, high, ice, trim, drift, gate()])
    store('near', outer)
    print('perto', len(outer.tris), 'placa', len(low.tris), 'estacao', len(high.tris), 'gelo', len(ice.tris), round(time.time() - t, 1), flush=True)
    far = []
    for own, goal in ((0, 1110), (1, 1710)):
        mine = piece.take(zone == own)
        used = np.unique(piece.tris[zone == own])
        far.append(slim(mine, goal, 90, bend=0.8, dye=1.8, lock=None))
    far = merged(far + [slim(bite, 440, 90), chute.ribbon(relief), gate()])
    dark.shade(far, 20, 12, 0.3, 0.9)
    store('far', far)
    print('longe', len(far.tris), round(time.time() - t, 1), flush=True)


if __name__ == '__main__':
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 1.0)
