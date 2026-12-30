import json
import math
import os
import sys

import numpy as np

import lair_chute as chute
import lair_dock
import lair_sculpt as s
from lair_build import OUT, buried, cheeks, largest, opened, relief, slim, teeth, within
from santuario_clay import Piece

CENTRE = (270.0, 120.0, -332.0)
TURN = 2.234 - math.pi
STONE, WOOD, METAL = 0, 1, 2
ORIGIN = (156, -448)
STEP, NODES = 2.0, 115
CELL, CELLS = 4.0, 57


def world(p):
    c, t = math.cos(TURN), math.sin(TURN)
    return np.stack([p[:, 0] * c + p[:, 2] * t, p[:, 1] - CENTRE[1], -p[:, 0] * t + p[:, 2] * c], 1)


def local(x, z):
    c, t = math.cos(TURN), math.sin(TURN)
    return x * c - z * t, x * t + z * c


def spec(points, tris=None, surface=STONE, slender=0):
    flat = np.round(world(np.asarray(points, float)) * 100).astype(int)
    return {'mesh': int(tris is not None), 'surface': surface, 'slender': slender, 'points': flat.ravel().tolist(), 'indices': [] if tris is None else np.asarray(tris, int).ravel().tolist()}


def slabs():
    a = np.linspace(0, math.pi, 26)
    half, deep = 22.6, 38.0
    x = half * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / 2.5)
    z = 22 + deep * np.abs(np.sin(a)) ** (2 / 2.5)
    rim = np.concatenate([np.stack([x, z], 1), [(-22.6, 1.0), (22.6, 1.0)]])
    b = np.linspace(0, math.tau, 30, endpoint=False)
    hall = np.stack([20.4 * np.sign(np.cos(b)) * np.abs(np.cos(b)) ** 0.8, -2 + 26.0 * np.sign(np.sin(b)) * np.abs(np.sin(b)) ** 0.8], 1)
    out = []
    for ring in (rim, hall):
        top = np.column_stack([ring[:, 0], np.full(len(ring), s.FLOOR), ring[:, 1]])
        low = np.column_stack([ring[:, 0] * 0.96, np.full(len(ring), s.FLOOR - 3.2), ring[:, 1]])
        out.append(np.vstack([top, low]))
    return out


def cut(piece, keep):
    part = piece.take(keep)
    return part.points, part.tris


def shell(h):
    raw = np.load(os.path.join(OUT, f'casca{h}.npz'))
    piece = Piece(raw['points'], raw['tris'], raw['normals'])
    piece = opened(largest(piece.take(~buried(piece, 1.2)), 0.02))
    x, y, z = piece.points[piece.tris].mean(1).T
    up = piece.normals[piece.tris].mean(1)[:, 1]
    floor = (np.abs(y - s.FLOOR) < 0.5) & (up > 0.8) & (np.abs(x) < 23) & (z < 61) & (z > -29)
    inner = within(x, y, z)
    return piece.take(~floor), inner[~floor]


def walls(h):
    piece, inner = shell(h)
    hall = slim(piece.take(inner), 1500, 0.55, bend=0, dye=0)
    rind = piece.take(~inner)
    y = rind.points[rind.tris][:, :, 1].mean(1)
    seam = np.zeros(len(rind.points), int)
    for k in range(3):
        np.bitwise_or.at(seam, rind.tris[:, k], np.where(y > 128, 2, 1))
    top, low = rind.take(y > 128), rind.take(y <= 128)
    lock = lambda own: seam[np.unique(rind.tris[own])] == 3
    parts = [slim(low, 4200, 0.8, bend=0, dye=0, lock=lock(y <= 128)), slim(top, 1100, 1.6, bend=0, dye=0, lock=lock(y > 128))]
    print('pedra na calha', [chute.freed(one) for one in parts])
    return hall, parts


def sectors(piece, count, spin=0.0):
    x, _, z = piece.points[piece.tris].mean(1).T
    own = np.floor((np.arctan2(x, z) + spin) / math.tau * count).astype(int) % count
    for k in range(count):
        if (own == k).any():
            yield cut(piece, own == k)


def bites():
    piece = teeth()
    label = np.arange(len(piece.points))
    for _ in range(60):
        low = label[piece.tris].min(1)
        for k in range(3):
            np.minimum.at(label, piece.tris[:, k], low)
        label = label[label]
    for root in np.unique(label):
        yield piece.points[label == root]


def heights(h):
    raw = np.load(os.path.join(OUT, f'casca{h}.npz'))
    p = world(raw['points'])
    grid = np.zeros((NODES, NODES))
    i, j = (np.round((p[:, k] + CENTRE[k] - ORIGIN[k // 2]) / STEP).astype(int) for k in (0, 2))
    good = (i >= 0) & (j >= 0) & (i < NODES) & (j < NODES)
    np.maximum.at(grid, (j[good], i[good]), raw['points'][good, 1])
    pad = np.pad(grid, 1)
    around = np.stack([pad[1 + b:NODES + 1 + b, 1 + a:NODES + 1 + a] for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b])
    grid = np.where((grid == 0) & ((around > 0).sum(0) >= 5), around.max(0), grid)
    return np.round(np.clip(grid, 0, 210) * 2).astype(int)


def voxels():
    many = 3
    line = (np.arange(CELLS * many) + 0.5) * CELL / many
    tall = (np.arange(40 * many) + 0.5) * CELL / many
    x, z = np.meshgrid(line + ORIGIN[0] - CENTRE[0], line + ORIGIN[1] - CENTRE[2], indexing='ij')
    u, v = (w.astype('f4') for w in local(x, z))
    full = np.zeros((40, CELLS, CELLS))
    for k, y in enumerate(tall):
        if y < 48:
            continue
        at = (u, np.full_like(u, y), v)
        d = np.maximum(s.plain(*at), -s.hollow(*at))
        full[k // many] += (d < -0.2).reshape(CELLS, many, CELLS, many).sum((1, 3))
    solid = full >= 0.2 * many ** 3
    rows = world(chute.line.trough()[1].reshape(-1, 3))
    cells = np.floor(np.stack([rows[:, 1] + CENTRE[1], rows[:, 0] + CENTRE[0] - ORIGIN[0], rows[:, 2] + CENTRE[2] - ORIGIN[1]], 1) / CELL).astype(int)
    cells = cells[((cells >= 0) & (cells < (40, CELLS, CELLS))).all(1)]
    solid[tuple(cells.T)] = True
    runs = []
    for i in range(CELLS):
        for j in range(CELLS):
            edge = np.flatnonzero(np.diff(np.concatenate([[0], solid[:, i, j].astype(int), [0]])))
            runs += [[i, j, int(a), int(b) - 1] for a, b in edge.reshape(-1, 2)]
    return runs


def main(h):
    hall, rind = walls(h)
    groups = {
        'floor': [spec(p) for p in slabs()],
        'hall': [spec(p, t) for p, t in sectors(hall, 3, 0.4)] + [spec(p, t) for p, t in sectors(cheeks(), 2)],
        'flank': [spec(p, t) for p, t in sectors(rind[0], 7, 0.45)] + [spec(p, t) for p, t in sectors(rind[1], 2, 0.8)],
        'teeth': [spec(p, slender=1) for p in bites()]
    }
    with open(os.path.join(OUT, 'den.json')) as f:
        den = json.load(f)
    groups['den'] = [spec(p, surface=kind, slender=1) for kind, name in ((STONE, 'stone'), (WOOD, 'wood'), (METAL, 'metal')) for p in den[name]] + [spec(*den['dish'], surface=WOOD, slender=1)]
    groups['dock'] = [spec(p, surface=WOOD, slender=1) for p in (*lair_dock.bodies(), *chute.posts())]
    ice, rails, legs = chute.solids(relief)
    groups['chute'] = [spec(p, t) for p, t in ice]
    groups['rail'] = [spec(p, t, slender=1) for p, t in rails]
    groups['legs'] = [spec(p) for p in legs]
    air = voxels()
    with open(os.path.join(OUT, 'solid.json'), 'w') as f:
        json.dump({'solids': groups, 'heights': {'x': ORIGIN[0], 'z': ORIGIN[1], 'step': STEP, 'count': NODES, 'list': heights(h).ravel().tolist()}, 'air': {'x': ORIGIN[0], 'z': ORIGIN[1], 'cell': CELL, 'runs': air}}, f)
    print({name: [len(list_), sum(len(one['indices']) // 3 for one in list_)] for name, list_ in groups.items()}, 'ar', len(air))


if __name__ == '__main__':
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 1.1)
