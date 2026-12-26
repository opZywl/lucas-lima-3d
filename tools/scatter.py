import json
import os
import time

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'blender', 'out')
DATA = os.path.join(ROOT, 'public', 'assets', 'terrain')
SIZE = 1024
start = time.time()

height = np.load(os.path.join(OUT, 'height.npy'))
layers = np.load(os.path.join(OUT, 'layers.npy')).astype(np.float32) / 255
water = np.load(os.path.join(OUT, 'water.npy')) > -500
clear = np.load(os.path.join(OUT, 'clear.npy')).astype(np.float32) / 255
slope = np.load(os.path.join(OUT, 'slope.npy'))
lucas, natal, praia, serra = np.load(os.path.join(OUT, 'weights.npy')).astype(np.float32) / 255
layout = json.load(open(os.path.join(ROOT, 'shared', 'layout.json')))
axis = np.linspace(-SIZE / 2, SIZE / 2, SIZE + 1)
X, Z = np.meshgrid(axis, axis)
grass, forest, rock, snow, sand, wetsand, dirt, gravel = layers

near_water = cv2.distanceTransform((~water).astype(np.uint8), cv2.DIST_L2, 5)
near_road = cv2.distanceTransform((clear < 0.4).astype(np.uint8), cv2.DIST_L2, 5)
free = ((~water) & (height > 1.6)).astype(np.float32) * np.clip((near_road - 2.5) / 2, 0, 1)
for pad in layout['pads']:
    free *= np.hypot(X - pad['x'], Z - pad['z']) > pad['radius'] + (1 if pad['name'] in ('camp', 'falls', 'summit') else 4)
free *= ~((X > -142) & (X < 170) & (Z > 258) & (Z < 292))
course = np.array(layout['river'], np.float32)
stream = np.zeros_like(height, np.uint8)
for x, _, z, width in course:
    cv2.circle(stream, (round((x + SIZE / 2) * 8), round((z + SIZE / 2) * 8)), round((width + 1.5) * 8), 1, -1, cv2.LINE_8, 3)
free *= stream == 0
channel = np.zeros_like(height, np.uint8)
for x, _, z, width in course:
    cv2.circle(channel, (round((x + SIZE / 2) * 8), round((z + SIZE / 2) * 8)), round(min(3.4, width * 0.8) * 8), 1, -1, cv2.LINE_8, 3)
free *= np.hypot((X - layout['lake']['x']) / layout['lake']['rx'], (Z - layout['lake']['z']) / layout['lake']['rz']) > 1.08


def soft(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


rng = np.random.default_rng(77)
blur = lambda sigma, seed: (lambda n: (n - n.min()) / (n.max() - n.min()))(cv2.GaussianBlur(np.random.default_rng(seed).random((SIZE + 1, SIZE + 1)).astype(np.float32), (0, 0), sigma))
clump, thicket, meadow = blur(22, 1), blur(9, 2), blur(30, 3)
gentle = 1 - soft(30, 42, slope)
climb = 1 - soft(38, 50, slope)
treeline = 1 - soft(95, 135, height)
ring_natal = soft(70, 92, np.hypot(X, Z + 330))
night = lucas * soft(128, 142, np.hypot(X, Z))
dune = (praia > 0.4) & (Z > 288) & (Z < 316)
back = (praia > 0.4) & (Z > 236) & (Z < 262)
hills = np.clip(praia + serra * 0.5, 0, 1) * (Z < 262)

RULES = [
    ('fir_a', 6.4, natal * climb * treeline * ring_natal * soft(0.36, 0.52, clump) * 0.95 + serra * climb * treeline * soft(0.5, 0.62, clump) * 0.6 + night * climb * soft(0.5, 0.62, clump) * 0.6),
    ('fir_b', 6.0, natal * climb * treeline * ring_natal * soft(0.42, 0.56, thicket) * 0.9 + serra * climb * treeline * soft(0.52, 0.66, thicket) * 0.55),
    ('fir_c', 7.2, natal * climb * treeline * ring_natal * soft(0.4, 0.6, 1 - clump) * 0.7 + serra * climb * soft(0.5, 0.7, 1 - thicket) * 0.4 + night * climb * soft(0.52, 0.68, 1 - clump) * 0.45),
    ('fir_small', 3.6, natal * climb * ring_natal * soft(0.5, 0.64, thicket) * 0.7 + serra * climb * soft(0.6, 0.72, thicket) * 0.35 + night * climb * soft(0.58, 0.7, thicket) * 0.4),
    ('araucaria_a', 12.5, serra * gentle * treeline * soft(0.34, 0.5, meadow)),
    ('araucaria_b', 13.5, serra * gentle * treeline * soft(0.36, 0.52, 1 - meadow) * 0.9),
    ('leafy_a', 9.5, (serra * soft(0.44, 0.58, clump) + hills * soft(0.5, 0.62, clump) * 0.9) * gentle),
    ('leafy_b', 9.0, (serra * soft(0.46, 0.6, 1 - clump) + hills * soft(0.52, 0.64, 1 - clump) * 0.8) * gentle),
    ('birch_bare', 7.5, (natal * soft(0.54, 0.66, 1 - thicket) * ring_natal * 0.6 + night * soft(0.48, 0.6, 1 - thicket) * 0.75) * gentle),
    ('palm_a', 8.0, dune * 0.62 + back * 0.55 + praia * (Z < 250) * soft(0.6, 0.7, thicket) * gentle * 0.4),
    ('palm_b', 8.5, dune * 0.55 + back * 0.5 + praia * (Z < 250) * soft(0.6, 0.72, 1 - thicket) * gentle * 0.35),
    ('palm_c', 9.0, dune * 0.4 + back * 0.4),
    ('banana_plant', 5.5, back * 0.6 + praia * (Z < 262) * soft(0.62, 0.72, thicket) * gentle * 0.35),
    ('bush_a', 3.0, (serra * 0.8 + hills * 0.6 + night * 0.4) * gentle * soft(0.5, 0.64, thicket)),
    ('bush_b', 3.0, (serra * 0.7 + hills * 0.6) * gentle * soft(0.52, 0.66, 1 - thicket)),
    ('bush_flower', 3.6, (serra * 0.45 + hills * 0.6 + night * 0.35) * gentle * soft(0.56, 0.68, meadow)),
    ('fern', 1.7, (serra * (soft(26, 6, near_water) * 0.9 + forest * soft(0.5, 0.62, thicket) * 0.55) + night * forest * soft(0.5, 0.62, thicket) * 0.4) * gentle),
    ('reed', 1.3, (serra + praia * (Z < 340)) * soft(4.5, 1.5, near_water) * (height > 0.4) * (height < 25) * soft(0.45, 0.55, clump)),
    ('agave', 3.4, praia * (dune * 0.5 + back * 0.3 + rock * 0.4) * gentle),
    ('beach_grass', 1.5, praia * (sand > 0.35) * (Z > 288) * (Z < 318) * soft(0.45, 0.6, thicket)),
]

CELL = 4.0
grid = {}
result = {}
order = np.argsort([-r[1] for r in RULES])
for index in order:
    name, gap, density = RULES[index]
    density = np.clip(density * free, 0, 1)
    if name == 'reed':
        density = np.clip(RULES[index][2] * (near_road > 1) * (channel == 0), 0, 1)
    pick = np.argwhere(density > 0.03)
    tries = min(len(pick), int(density.sum() / (gap * gap) * 5) + 200)
    rows = pick[rng.choice(len(pick), tries, replace=False)] if len(pick) else []
    kept = []
    for iz, ix in rows:
        if rng.random() > density[iz, ix]:
            continue
        x, z = ix - SIZE / 2 + rng.random() - 0.5, iz - SIZE / 2 + rng.random() - 0.5
        cx, cz = int(x // CELL), int(z // CELL)
        reach = int(np.ceil(gap / CELL))
        blocked = False
        for dz in range(-reach, reach + 1):
            for dx in range(-reach, reach + 1):
                for ox, oz, og in grid.get((cx + dx, cz + dz), ()):
                    limit = gap if og >= gap * 0.8 else max(gap * 0.9, og * 0.32)
                    if og > gap * 1.6:
                        limit = max(gap * 0.6, og * 0.22)
                    if (ox - x) ** 2 + (oz - z) ** 2 < limit * limit:
                        blocked = True
                        break
                if blocked:
                    break
            if blocked:
                break
        if blocked:
            continue
        grid.setdefault((cx, cz), []).append((x, z, gap))
        kept.append((x, z, rng.random(), rng.normal(1, 0.13), rng.normal(1, 0.09)))
    result[name] = kept

names = [r[0] for r in RULES if result[r[0]]]
blob = bytearray()
for name in names:
    rows = np.array(result[name])
    packed = np.zeros(len(rows), dtype=[('x', '<u2'), ('z', '<u2'), ('yaw', 'u1'), ('scale', 'u1'), ('tint', 'u1'), ('free', 'u1')])
    packed['x'] = np.round((rows[:, 0] + SIZE / 2) / SIZE * 65535)
    packed['z'] = np.round((rows[:, 1] + SIZE / 2) / SIZE * 65535)
    packed['yaw'] = np.floor(rows[:, 2] * 256)
    packed['scale'] = np.clip(np.round(np.clip(rows[:, 3], 0.7, 1.35) * 128), 0, 255)
    packed['tint'] = np.clip(np.round(np.clip(rows[:, 4], 0.75, 1.25) * 128), 0, 255)
    blob += packed.tobytes()
open(os.path.join(DATA, 'plants.bin'), 'wb').write(blob)
json.dump({'size': SIZE, 'species': [[n, len(result[n])] for n in names]}, open(os.path.join(DATA, 'plants.json'), 'w'), separators=(',', ':'))
print(f'{time.time() - start:.1f}s {sum(map(len, result.values()))} plantas, {len(blob) // 1024} KB')
print(', '.join(f'{n} {len(result[n])}' for n in names))

picture = cv2.cvtColor(cv2.imread(os.path.join(DATA, 'map.webp')), cv2.COLOR_BGR2RGB)
picture = cv2.resize(picture, (1536, 1536))
tones = {'fir': (30, 90, 50), 'ara': (20, 140, 60), 'lea': (120, 190, 60), 'bir': (230, 230, 230), 'pal': (240, 220, 40), 'ban': (190, 230, 40), 'bus': (200, 120, 60), 'fer': (90, 230, 150), 'ree': (240, 120, 220), 'aga': (90, 220, 230), 'bea': (250, 250, 160)}
for name in names:
    for x, z, *_ in result[name]:
        r = 3 if name[:3] in ('fir', 'ara', 'lea', 'pal', 'bir') else 1
        cv2.circle(picture, (int((x + 512) * 1.5), int((z + 512) * 1.5)), r, tones[name[:3]], -1, cv2.LINE_AA)
cv2.imwrite(os.path.join(ROOT, 'notes', 'terrain', 'plants.jpg'), cv2.cvtColor(picture, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 86])
