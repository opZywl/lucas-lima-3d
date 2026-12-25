import cv2
import numpy as np

from textures_field import rng


def cut(cost, soft):
    rows, columns = cost.shape
    total = cost.copy()
    for row in range(1, rows):
        previous = total[row - 1]
        left = np.concatenate([[np.inf], previous[:-1]])
        right = np.concatenate([previous[1:], [np.inf]])
        total[row] += np.minimum(np.minimum(left, previous), right)
    path = np.zeros(rows, int)
    path[-1] = int(np.argmin(total[-1]))
    for row in range(rows - 2, -1, -1):
        start = max(0, path[row + 1] - 1)
        path[row] = start + int(np.argmin(total[row, start:path[row + 1] + 2]))
    return np.clip((np.arange(columns)[None] - path[:, None]) / soft + 0.5, 0, 1).astype(np.float32)


def side_masks(error, shape, overlap, sides, soft):
    height, width = shape
    oy, ox = overlap
    mask = np.ones(shape, np.float32)
    if 'left' in sides:
        mask[:, :ox] = np.minimum(mask[:, :ox], cut(error[:, :ox], soft))
    if 'right' in sides:
        mask[:, width - ox:] = np.minimum(mask[:, width - ox:], cut(error[:, ::-1][:, :ox], soft)[:, ::-1])
    if 'top' in sides:
        mask[:oy] = np.minimum(mask[:oy], cut(error[:oy].T, soft).T)
    if 'bottom' in sides:
        mask[height - oy:] = np.minimum(mask[height - oy:], cut(error[::-1][:oy].T, soft).T[::-1])
    return mask


def holds(feature, y, x, patch, shape):
    fy, fx, radius, _ = feature
    reach = radius * shape[0]
    dy, dx = (fy * shape[0] - y + reach) % shape[0], (fx * shape[1] - x + reach) % shape[1]
    return dy < patch[0] + 2 * reach and dx < patch[1] + 2 * reach


def quilt(source, size, patch, overlap, seed=1, tries=140, soft=5, limits=None, guide=4, rare=()):
    random = rng(seed)
    ph, pw = patch
    oy, ox = overlap
    rows, columns = round(size / (ph - oy)), round(size / (pw - ox))
    tops = np.round(np.arange(rows) * size / rows).astype(int)
    lefts = np.round(np.arange(columns) * size / columns).astype(int)
    height, width, channels = source.shape
    wrapped = np.pad(source, ((0, ph), (0, pw), (0, 0)), mode='wrap') if limits is None else source
    y_max, x_max = (height, width) if limits is None else (height - ph, width - pw)
    small = cv2.resize(wrapped[..., :3], None, fx=1 / guide, fy=1 / guide, interpolation=cv2.INTER_AREA)
    out = np.zeros((size, size, channels), np.float32)
    known = np.zeros((size, size), np.float32)
    used = []
    spent = [0] * len(rare)
    for r, top in enumerate(tops):
        for c, left in enumerate(lefts):
            ys, xs = (top + np.arange(ph)) % size, (left + np.arange(pw)) % size
            window = np.ix_(ys, xs)
            here, mask = out[window], known[window]
            sides = set()
            if c > 0:
                sides.add('left')
            if c == columns - 1:
                sides.add('right')
            if r > 0:
                sides.add('top')
            if r == rows - 1:
                sides.add('bottom')
            if mask.any():
                low = cv2.resize(here[..., :3], (pw // guide, ph // guide), interpolation=cv2.INTER_AREA)
                weight = cv2.resize(mask, (pw // guide, ph // guide), interpolation=cv2.INTER_AREA)[..., None]
                best, position = np.inf, (0, 0)
                for _ in range(tries):
                    y, x = int(random.integers(0, y_max)), int(random.integers(0, x_max))
                    if any(spent[i] >= f[3] and holds(f, y, x, patch, (height, width)) for i, f in enumerate(rare)):
                        continue
                    piece = small[y // guide:y // guide + ph // guide, x // guide:x // guide + pw // guide]
                    if piece.shape != low.shape:
                        continue
                    score = float((((piece - low) ** 2) * weight).sum() / weight.sum())
                    for uy, ux in used:
                        dy, dx = abs(uy - y), abs(ux - x)
                        if limits is None:
                            dy, dx = min(dy, height - dy), min(dx, width - dx)
                        if dy < ph * 0.3 and dx < pw * 0.5:
                            score *= 2.2
                    if score < best:
                        best, position = score, (y, x)
            else:
                position = (int(random.integers(0, y_max)), int(random.integers(0, x_max)))
            used.append(position)
            for i, feature in enumerate(rare):
                spent[i] += holds(feature, *position, patch, (height, width))
            y, x = position
            piece = wrapped[y:y + ph, x:x + pw]
            error = ((piece[..., :3] - here[..., :3]) ** 2).sum(-1)
            blend = side_masks(error, (ph, pw), overlap, sides, soft)
            blend = np.where(mask > 0, blend, 1)[..., None]
            out[window] = here * (1 - blend) + piece * blend
            known[window] = 1
    return out
