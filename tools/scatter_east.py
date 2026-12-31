import glob
import json
import os
import re
import time

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'blender', 'out')
DATA = os.path.join(ROOT, 'public', 'assets', 'terrain')
SIZE = 1024
CELL = 4.0
ROW = np.dtype([('x', '<u2'), ('z', '<u2'), ('yaw', 'u1'), ('scale', 'u1'), ('tint', 'u1'), ('free', 'u1')])
start = time.time()

load = lambda name: np.load(os.path.join(OUT, f'{name}.npy'))
height, slope = load('height'), load('slope')
water = load('water') > -500
mist = load('weights').astype(np.float32)[4] / 255
kept = load('kept').astype(np.float32) / 255
clear = load('clear').astype(np.float32) / 255
layout = json.load(open(os.path.join(ROOT, 'shared', 'layout.json')))
axis = np.linspace(-SIZE / 2, SIZE / 2, SIZE + 1)
X, Z = np.meshgrid(axis, axis)
index_of = lambda values: np.clip(np.round(values + SIZE / 2).astype(int), 0, SIZE)

lake = np.zeros_like(height, np.uint8)
for mere in layout['meres']:
    cv2.fillPoly(lake, [np.round((np.array(mere['shore']) + SIZE / 2)).astype(np.int32)], 1)
pool = (lake == 1) & (height < layout['meres'][0]['level'] + 0.05)
near_lake = cv2.distanceTransform((~pool).astype(np.uint8), cv2.DIST_L2, 5)
near_road = cv2.distanceTransform((clear < 0.4).astype(np.uint8), cv2.DIST_L2, 5)
zone = mist > 0.25
packs = [json.load(open(path, encoding='utf8')) for path in glob.glob(os.path.join(ROOT, 'public', 'assets', 'biomes', '*.json')) if not path.endswith('index.json')]
fair = json.load(open(os.path.join(ROOT, 'shared', 'happenings.json')))
rooms = [[*bell['at'][::2], 6] for bell in fair['bells'].values()] + [[x, z, 10] for spots in fair['boxes'].values() for x, _, z in spots]
rooms = np.array(rooms + [spot[:3] for pack in packs for spot in pack.get('clear', [])], float)
lanes = np.array([[p['at'][0], p['at'][2], -np.sin(p['yaw']), -np.cos(p['yaw'])] for pack in packs for p in pack.get('points', []) if p['name'] == 'ramp'], float).reshape(-1, 4)

flights = np.array([[float(v) for v in found] for found in re.findall(r'dock: \[([-\d.]+), ([-\d.]+)\],\s*sea: [-\d.]+,\s*pad: \[([-\d.]+), [-\d.]+, ([-\d.]+)\]', open(os.path.join(ROOT, 'src', 'shores', 'rules', 'exits.ts'), encoding='utf8').read())])

flora = json.load(open(os.path.join(ROOT, 'shared', 'vegetation.json'), encoding='utf8'))['species']
rides = [np.array([spot[:3] for spot in ride['points']], float) for ride in json.load(open(os.path.join(ROOT, 'src', 'skies', 'ways.json')))['rides'].values()]
trail = np.concatenate([a + (b - a) * np.linspace(0, 1, 2 + int(np.linalg.norm(b - a)))[:, None] for ride in rides for a, b in zip(ride, ride[1:])])


def aloft(x, z, name, most=1.5, room=3.0):
    tall, wide = flora[name]['height'] * most, flora[name]['crownRadius'] * most
    over = trail[np.hypot(trail[:, 0] - x, trail[:, 2] - z) < wide + room, 1]
    return tall > 4 and bool((over - room < height[index_of(z), index_of(x)] + tall).any())


def below(x, z, room=11, long=75):
    for sx, sz, px, pz in flights:
        size = np.hypot(sx - px, sz - pz)
        t = min(long, max(0, ((x - px) * (sx - px) + (z - pz) * (sz - pz)) / size)) / size
        if np.hypot(px + (sx - px) * t - x, pz + (sz - pz) * t - z) < room:
            return True
    return False


def taken(x, z, room=0.6):
    if len(rooms) and (np.hypot(rooms[:, 0] - x, rooms[:, 1] - z) < rooms[:, 2] + room).any():
        return True
    along = (x - lanes[:, 0]) * lanes[:, 2] + (z - lanes[:, 1]) * lanes[:, 3]
    aside = np.abs((z - lanes[:, 1]) * lanes[:, 2] - (x - lanes[:, 0]) * lanes[:, 3])
    return bool(((along > -31) & (along < 49) & (aside < 2.8 + room + np.maximum(along, 0) * 0.06)).any())


def soft(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


rng = np.random.default_rng(1307)
blur = lambda sigma, seed: (lambda n: (n - n.min()) / (n.max() - n.min()))(cv2.GaussianBlur(np.random.default_rng(seed).random((SIZE + 1, SIZE + 1)).astype(np.float32), (0, 0), sigma))
clump, thicket, meadow = blur(20, 11), blur(8, 12), blur(28, 13)
dry = (~water) & (~pool) & (height > 1.6)
free = zone * dry * np.clip((near_road - 2.5) / 2, 0, 1) * (1 - kept)
low = zone * dry * np.clip((near_road - 0.8) / 1.2, 0, 1)
gentle, climb = 1 - soft(30, 42, slope), 1 - soft(40, 52, slope)
ascent = soft(18, 34, height)
grove = np.clip(soft(0.42, 0.56, clump) + soft(-70, -120, Z) * 0.55 + ascent * 0.35, 0, 1)
open_view = 1 - soft(26, 12, near_lake) * 0.75
bank = soft(16, 5, near_lake) * soft(0.2, 1.2, near_lake)
dusk = np.zeros_like(height, np.uint8)
cv2.fillPoly(dusk, [np.round((np.array(layout['woods'], float) + SIZE / 2)).astype(np.int32)], 1)
dusk = soft(-5, 7, cv2.distanceTransform(dusk, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - dusk, cv2.DIST_L2, 5))
light = 1 - dusk
for pad in layout['pads']:
    if pad['name'] in ('haven', 'den', 'hut', 'mages', 'mirrors'):
        free *= soft(pad['radius'] - 3, pad['radius'] + 1.5, np.hypot(X - pad['x'], Z - pad['z']))
        low *= soft(pad['radius'] - 5, pad['radius'] - 1, np.hypot(X - pad['x'], Z - pad['z']))

RULES = [
    ('fir_a', 6.6, np.maximum(grove * open_view * 0.8, dusk * 0.95) * climb),
    ('fir_b', 6.2, np.maximum(soft(0.36, 0.52, thicket) * grove * open_view * 0.8, dusk * 0.6) * climb),
    ('fir_c', 7.4, soft(0.42, 0.6, 1 - clump) * climb * open_view * 0.55),
    ('fir_small', 3.7, soft(0.5, 0.64, thicket) * climb * open_view * 0.45 * (1 - dusk * 0.6)),
    ('leafy_a', 9.6, np.maximum(soft(0.46, 0.6, meadow) * 0.75, dusk * 0.4) * gentle),
    ('leafy_b', 9.0, soft(0.44, 0.58, 1 - meadow) * gentle * 0.7 * light),
    ('birch_bare', 7.0, soft(0.52, 0.64, 1 - thicket) * gentle * 0.75 * light),
    ('bush_a', 3.2, soft(0.5, 0.64, thicket) * gentle * 0.6),
    ('bush_b', 3.2, soft(0.54, 0.68, 1 - thicket) * gentle * 0.55),
    ('bush_flower', 3.4, (soft(0.52, 0.66, meadow) * 0.6 + bank * 0.35) * gentle * light),
    ('fern', 1.8, (grove * soft(0.48, 0.6, thicket) * 0.5 + bank * 0.55 + dusk * 0.12) * gentle),
    ('reed', 1.2, soft(3.2, 1.0, near_lake) * soft(0.44, 0.56, clump)),
]

DARK = {'fir_a': 0.6, 'fir_b': 0.6, 'fir_c': 0.6, 'fir_small': 0.55, 'leafy_a': 0.74, 'fern': 0.35}
TALL = {'fir_a': 0.32, 'fir_b': 0.32, 'leafy_a': 0.15}
names = json.load(open(os.path.join(DATA, 'plants.json')))
rows = np.fromfile(os.path.join(DATA, 'plants.bin'), dtype=ROW)
stay, at = {}, 0
for name, count in names['species']:
    part = rows[at:at + count]
    at += count
    x, z = part['x'] / 65535 * SIZE - SIZE / 2, part['z'] / 65535 * SIZE - SIZE / 2
    stay[name] = part[~zone[index_of(z), index_of(x)]]

grid, made = {}, {}
for name, gap, density in sorted(RULES, key=lambda rule: -rule[1]):
    density = np.clip(density * (low if gap < 2 else free), 0, 1)
    pick = np.argwhere(density > 0.03)
    tries = min(len(pick), int(density.sum() / (gap * gap) * 5) + 200)
    kinds = []
    for iz, ix in pick[rng.choice(len(pick), tries, replace=False)] if len(pick) else []:
        if rng.random() > density[iz, ix]:
            continue
        x, z = ix - SIZE / 2 + rng.random() - 0.5, iz - SIZE / 2 + rng.random() - 0.5
        cx, cz, reach = int(x // CELL), int(z // CELL), int(np.ceil(gap / CELL))
        near = (spot for dz in range(-reach, reach + 1) for dx in range(-reach, reach + 1) for spot in grid.get((cx + dx, cz + dz), ()))
        limit = lambda other: max(gap * 0.6, other * 0.22) if other > gap * 1.6 else gap if other >= gap * 0.8 else max(gap * 0.9, other * 0.32)
        if any((ox - x) ** 2 + (oz - z) ** 2 < limit(og) ** 2 for ox, oz, og in near) or taken(x, z) or below(x, z) or aloft(x, z, name):
            continue
        grid.setdefault((cx, cz), []).append((x, z, gap))
        shade = 1 - dusk[iz, ix] * DARK.get(name, 0.5)
        kinds.append((x, z, rng.random(), rng.normal(1, 0.14) * (1 + dusk[iz, ix] * TALL.get(name, 0)), rng.normal(1, 0.1) * shade))
    fresh = np.zeros(len(kinds), dtype=ROW)
    if kinds:
        table = np.array(kinds)
        fresh['x'], fresh['z'] = (np.round((table[:, k] + SIZE / 2) / SIZE * 65535) for k in (0, 1))
        fresh['yaw'] = np.floor(table[:, 2] * 256)
        fresh['scale'] = np.round(np.clip(table[:, 3], 0.7, 1.75) * 128)
        fresh['tint'] = np.round(np.clip(table[:, 4], 0.2, 1.25) * 128)
    made[name] = fresh

whole = {name: np.concatenate([part, made.pop(name, part[:0])]) for name, part in stay.items()}
whole.update(made)
kinds = [name for name, part in whole.items() if len(part)]
open(os.path.join(DATA, 'plants.bin'), 'wb').write(b''.join(whole[name].tobytes() for name in kinds))
json.dump({'size': SIZE, 'species': [[name, len(whole[name])] for name in kinds]}, open(os.path.join(DATA, 'plants.json'), 'w'), separators=(',', ':'))
total = sum(map(len, whole.values()))
print(f'{time.time() - start:.1f}s {total} plantas, {sum(map(len, stay.values()))} ficaram iguais, {total - sum(map(len, stay.values()))} novas no leste')
print(', '.join(f'{name} {len(whole[name]) - len(stay.get(name, []))}' for name, *_ in RULES))
