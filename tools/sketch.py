import json
import math
import os
import re
import sys

import cv2
import numpy as np

FOLDER = sys.argv[1]
OUT = 'src/opening/sketch.json'
UNIT = 10000
SHORT = 26
SLACK = 1.15
REACH = 3

view = json.load(open(os.path.join(FOLDER, 'view.json'), encoding='utf-8'))
colour = cv2.imread(os.path.join(FOLDER, 'colour.png'))
lines = cv2.imread(os.path.join(FOLDER, 'lines.png')).astype(np.float32)
side = view['side']
slope = math.tan(math.radians(view['fov'] / 2))

solid = (lines[..., 0] > 118).astype(np.uint8)
soft = colour.copy()
for _ in range(3):
    soft = cv2.bilateralFilter(soft, 7, 24, 5)
lab = cv2.cvtColor(soft, cv2.COLOR_BGR2LAB)
tones = np.zeros(solid.shape, np.uint8)
for channel, (low, high) in enumerate([(60, 150), (50, 120), (50, 120)]):
    tones |= (cv2.Canny(lab[..., channel], low, high) > 0).astype(np.uint8)
near = cv2.dilate(solid, np.ones((9, 9), np.uint8))
tones[near > 0] = 0
ink = cv2.morphologyEx(solid | tones, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))


def thin(mask):
    img = np.pad(mask.astype(np.uint8), 1)
    while True:
        gone = 0
        for step in (0, 1):
            p = [np.roll(img, shift, (0, 1)) for shift in ((1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1))]
            around = sum(q.astype(np.int16) for q in p)
            turns = sum(((p[i] == 0) & (p[(i + 1) % 8] == 1)).astype(np.int16) for i in range(8))
            if step == 0:
                rule = (p[0] * p[2] * p[4] == 0) & (p[2] * p[4] * p[6] == 0)
            else:
                rule = (p[0] * p[2] * p[6] == 0) & (p[0] * p[4] * p[6] == 0)
            drop = (img == 1) & (around >= 2) & (around <= 6) & (turns == 1) & rule
            gone += int(drop.sum())
            img[drop] = 0
        if not gone:
            return img[1:-1, 1:-1]


bone = thin(ink)
pixels = {(int(x), int(y)) for y, x in zip(*np.nonzero(bone))}
AROUND = [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (-1, -1), (1, -1)]


def beside(spot):
    x, y = spot
    found = [(x + dx, y + dy) for dx, dy in AROUND if (x + dx, y + dy) in pixels]
    straight = [q for q in found if q[0] == x or q[1] == y]
    return [q for q in found if q in straight or not any(abs(q[0] - s[0]) + abs(q[1] - s[1]) == 1 for s in straight)]


links = {spot: beside(spot) for spot in pixels}
knots = {spot for spot, found in links.items() if len(found) != 2}
used = set()
paths = []


def follow(start, step):
    path = [start, step]
    used.add((start, step))
    used.add((step, start))
    while path[-1] not in knots:
        ahead = [q for q in links[path[-1]] if q != path[-2]]
        if not ahead or (path[-1], ahead[0]) in used:
            break
        used.add((path[-1], ahead[0]))
        used.add((ahead[0], path[-1]))
        path.append(ahead[0])
        if path[-1] == start:
            break
    return path


for knot in sorted(knots):
    for step in links[knot]:
        if (knot, step) not in used:
            paths.append(follow(knot, step))
for spot in sorted(pixels - knots):
    if any((spot, step) in used for step in links[spot]):
        continue
    paths.append(follow(spot, links[spot][0]))


def heading(path, end):
    part = path[-9:] if end else path[8::-1]
    a, b = np.array(part[0], float), np.array(part[-1], float)
    way = b - a
    return way / max(np.linalg.norm(way), 1e-6)


merged = True
while merged:
    merged = False
    ends = {}
    for index, path in enumerate(paths):
        if path and path[0] != path[-1]:
            ends.setdefault((path[0][0] // REACH, path[0][1] // REACH), []).append((index, 0))
            ends.setdefault((path[-1][0] // REACH, path[-1][1] // REACH), []).append((index, 1))
    for index, path in enumerate(paths):
        if not path or path[0] == path[-1]:
            continue
        best = None
        cx, cy = path[-1][0] // REACH, path[-1][1] // REACH
        for gx in (-1, 0, 1):
            for gy in (-1, 0, 1):
                for other, end in ends.get((cx + gx, cy + gy), []):
                    if other == index or not paths[other]:
                        continue
                    fit = -float(heading(path, 1) @ heading(paths[other], end))
                    if fit > 0.82 and (best is None or fit > best[0]):
                        best = (fit, other, end)
        if best:
            _, other, end = best
            paths[index] = path + (paths[other][::-1] if end else paths[other])
            paths[other] = []
            merged = True
            break
    paths = [path for path in paths if path]


def length(path):
    spots = np.array(path, float)
    return float(np.hypot(*np.diff(spots, axis=0).T).sum())


def smooth(path):
    spots = np.array(path, float)
    if len(spots) < 9:
        return spots
    kernel = np.array([1, 2, 3, 4, 3, 2, 1], float)
    kernel /= kernel.sum()
    closed = path[0] == path[-1]
    padded = np.concatenate([spots[-4:-1], spots, spots[1:4]]) if closed else np.concatenate([2 * spots[0] - spots[3:0:-1], spots, 2 * spots[-1] - spots[-2:-5:-1]])
    return np.stack([np.convolve(padded[:, axis], kernel, 'valid') for axis in (0, 1)], 1)


violet = (np.abs(colour.astype(int) - np.array([0xe0, 0x18, 0xa8])).sum(-1) < 90).astype(np.uint8)
violet[:, side // 2:] = 0
count, _, stats, centres = cv2.connectedComponentsWithStats(cv2.morphologyEx(violet, cv2.MORPH_CLOSE, np.ones((61, 61), np.uint8)))
badge = centres[1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))]

strokes = []
for path in paths:
    if length(path) < SHORT:
        continue
    spots = cv2.approxPolyDP(smooth(path).astype(np.float32).reshape(-1, 1, 2), SLACK, False).reshape(-1, 2)
    if np.hypot(*(spots[0] - badge)) > np.hypot(*(spots[-1] - badge)):
        spots = spots[::-1]
    heavy = np.mean([near[y, x] > 0 for x, y in path]) > 0.5
    strokes.append((float(np.hypot(*(spots[0] - badge))), bool(heavy), spots))
strokes.sort(key=lambda stroke: stroke[0])

body = (np.abs(colour.astype(int) - np.array([0x10, 0x0F, 0x11])).sum(-1) > 60).astype(np.uint8)
body = cv2.morphologyEx(body, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
shells, _ = cv2.findContours(body, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
cv2.drawContours(body, [shell for shell in shells if cv2.contourArea(shell) > 4000], -1, 1, -1)
cover = cv2.dilate(body, np.ones((7, 7), np.uint8))


def clear(x, y):
    px, py = int(round(x)), int(round(y))
    return not (0 <= px < side and 0 <= py < side) or cover[py, px] == 0


for line in view['floor']:
    spots = np.array([[side / 2 + x / slope * side / 2, side / 2 - y / slope * side / 2] for x, y in line])
    fine = np.concatenate([np.linspace(a, b, 9)[:-1] for a, b in zip(spots[:-1], spots[1:])] + [spots[-1:]])
    open_ = [clear(x, y) for x, y in fine]
    start = next((i for i, free in enumerate(open_) if not free), 0)
    if start and np.allclose(fine[0], fine[-1]):
        fine = np.concatenate([fine[start:-1], fine[: start + 1]])
        open_ = open_[start:-1] + open_[: start + 1]
    run = []
    for spot, free in [*zip(fine, open_), (None, False)]:
        if free:
            run.append(spot)
            continue
        if len(run) > 6:
            part = cv2.approxPolyDP(np.array(run, np.float32).reshape(-1, 1, 2), 0.9, False).reshape(-1, 2)
            if np.hypot(*(part[0] - badge)) > np.hypot(*(part[-1] - badge)):
                part = part[::-1]
            strokes.append((float(np.hypot(*(part[0] - badge))), 2, part))
        run = []

drawn = []
for _, kind, spots in strokes:
    flat = np.stack([(spots[:, 0] - side / 2) / (side / 2) * slope, (side / 2 - spots[:, 1]) / (side / 2) * slope], 1)
    whole = np.round(flat * UNIT).astype(int)
    steps = np.diff(whole, axis=0, prepend=np.zeros((1, 2), int))
    drawn.append([int(kind), *steps.ravel().tolist()])

core = [round((badge[0] - side / 2) / (side / 2) * slope * UNIT), round((side / 2 - badge[1]) / (side / 2) * slope * UNIT)]
with open(OUT, 'w', encoding='utf-8', newline='\n') as file:
    file.write(json.dumps({'unit': UNIT, 'core': core, 'strokes': drawn}, separators=(',', ':')) + '\n')

preview = np.full((side, side, 3), (0x10, 0x0F, 0x11), np.uint8)
for _, kind, spots in strokes:
    cv2.polylines(preview, [np.round(spots * 8).astype(np.int32)], False, (250, 139, 167), 4 if kind == 1 else 2, cv2.LINE_AA, 3)
cv2.circle(preview, tuple(int(v) for v in badge), 9, (255, 255, 255), -1)
cv2.imwrite(os.path.join(FOLDER, 'sketch.png'), preview)
print(f'{len(strokes)} tracos, {sum(len(spots) for *_, spots in strokes)} pontos, {os.path.getsize(OUT) // 1024} KB')
