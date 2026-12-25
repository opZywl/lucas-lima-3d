import cv2
import numpy as np

from textures_field import mix

FRACTION = 4


def ribbons(roots, heading, length, width, bend, base, lift, pieces=5, arch=1.0, tip=0.12):
    t = np.linspace(0, 1, pieces + 1, dtype=np.float32)
    angle = heading[:, None] + bend[:, None] * t[None]
    step = length[:, None] / pieces
    zero = np.zeros((len(roots), 1), np.float32)
    x = roots[:, :1] + np.concatenate([zero, np.cumsum(np.cos(angle[:, :-1]) * step, 1)], 1)
    y = roots[:, 1:] + np.concatenate([zero, np.cumsum(np.sin(angle[:, :-1]) * step, 1)], 1)
    half = width[:, None] / 2 * np.clip(1 - t[None] ** 2.6, tip, 1)
    ox, oy = -np.sin(angle) * half, np.cos(angle) * half
    left, right = np.stack([x + ox, y + oy], -1), np.stack([x - ox, y - oy], -1)
    quads = np.stack([left[:, :-1], left[:, 1:], right[:, 1:], right[:, :-1]], 2)
    height = base[:, None] + lift[:, None] * np.sin(np.pi / 2 * np.minimum(t[None] * (1 + arch), 2 - 1e-3))
    middle = (height[:, 1:] + height[:, :-1]) / 2
    pitch = (height[:, 1:] - height[:, :-1]) / step
    owner = np.repeat(np.arange(len(roots)), pieces)
    return dict(
        shapes=quads.reshape(-1, 4, 2),
        height=middle.ravel(),
        pitch=pitch.ravel(),
        heading=((angle[:, 1:] + angle[:, :-1]) / 2).ravel(),
        along=np.tile((t[1:] + t[:-1]) / 2, len(roots)),
        owner=owner
    )


def leaflets(centers, heading, length, width, base, tilt, corners=10):
    turn = np.linspace(0, 2 * np.pi, corners, endpoint=False, dtype=np.float32)
    along, across = np.cos(turn)[None] * length[:, None] / 2, np.sin(turn)[None] * width[:, None] / 2
    c, s = np.cos(heading)[:, None], np.sin(heading)[:, None]
    shapes = np.stack([centers[:, :1] + along * c - across * s, centers[:, 1:] + along * s + across * c], -1)
    count = len(centers)
    return dict(shapes=shapes, height=base, pitch=tilt, heading=heading, along=np.full(count, 0.7, np.float32), owner=np.arange(count))


def wrapped(piece, size):
    shapes = piece['shapes']
    low, high = shapes.min(1), shapes.max(1)
    keep, moved = [], []
    index = np.arange(len(shapes))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            offset = np.array([dx, dy], np.float32) * size
            seen = ((low + offset < size) & (high + offset > 0)).all(1)
            keep.append(index[seen])
            moved.append(shapes[seen] + offset)
    return np.concatenate(keep), np.concatenate(moved)


def paint(side, size, pieces):
    canvas = np.full((side, side), -1, np.float32)
    starts = np.cumsum([0] + [len(piece['shapes']) for piece in pieces])
    jobs = []
    for piece, start in zip(pieces, starts):
        index, shapes = wrapped(piece, size)
        points = np.round(shapes * side / size * 2 ** FRACTION - 2 ** (FRACTION - 1)).astype(np.int32)
        jobs.append((piece['height'][index], index + start, points))
    order = np.argsort(np.concatenate([job[0] for job in jobs]), kind='stable')
    numbers = np.concatenate([job[1] for job in jobs])
    bounds = np.cumsum([0] + [len(job[1]) for job in jobs])
    which = np.searchsorted(bounds, order, side='right') - 1
    for item, group in zip(order.tolist(), which.tolist()):
        cv2.fillConvexPoly(canvas, jobs[group][2][item - bounds[group]], float(numbers[item]), 8, FRACTION)
    return canvas.astype(np.int32)


def facing(piece, roll):
    pitch, heading = np.clip(piece['pitch'], -1.6, 1.6), piece['heading']
    x = -np.cos(heading) * pitch - np.sin(heading) * roll
    y = -np.sin(heading) * pitch + np.cos(heading) * roll
    length = np.sqrt(x * x + y * y + 1)
    return np.stack([x / length, -y / length, 1 / length], -1).astype(np.float32)


def gather(canvas, columns, factor, fallback):
    side = canvas.shape[0] // factor
    out = np.empty((side, side, columns.shape[1] + 1), np.float32)
    lookup = np.concatenate([columns, np.zeros((1, columns.shape[1]), np.float32)]).astype(np.float32)
    band = 256
    for start in range(0, side, band):
        rows = canvas[start * factor:(start + band) * factor]
        cover = (rows >= 0).astype(np.float32)[..., None]
        values = np.concatenate([lookup[rows] * cover, cover], -1)
        height = rows.shape[0] // factor
        out[start:start + band] = values.reshape(height, factor, side, factor, -1).mean((1, 3))
    share = out[..., -1:]
    return mix(fallback, out[..., :-1] / np.maximum(share, 1e-4), share), share[..., 0]
