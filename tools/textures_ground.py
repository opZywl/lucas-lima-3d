import inspect
import json
import os
import sys

import cv2
import numpy as np

import textures_strands
from textures_common import CACHE, PUBLIC, ROOT, SOURCE, digest, fresh, load, pool, quantize, remember, save, to_linear, to_srgb
from textures_encode import create, widened
from textures_fetch import fetch
from textures_field import blur, cells, encode_normal, fbm, grid_points, height_from_normal, jittered, luminance, mix, normal_from_height, normalized, occlusion, pack_normal, random_phase, rng, slopes, smoothstep, spectral
from textures_process import RAW, contrast, flatten, level, read, saturate
from textures_quilt import quilt
from textures_strands import facing, gather, leaflets, paint, ribbons

SIDE = 1024
STORE = os.path.join(CACHE, 'ground')
TARGET = os.path.join(PUBLIC, 'terrain')
TABLE = os.path.join(ROOT, 'shared', 'ground.json')
COLOR_CODEC = ('etc1s', 160)
NORMAL_CODEC = ('uastc', 2.5)
COLOR_SIDES = tuple(1024 >> step for step in range(11))
NORMAL_SIDES = tuple(768 >> step for step in range(7))


def photo(name):
    folder = os.path.join(RAW, name)
    return read(folder if os.path.exists(folder) else os.path.join(SOURCE, name))


def spread(name, own, tile, seed, patch=0.36, overlap=0.11, tries=220, dampen=0.06):
    side = round(SIDE * own / tile)
    color, normal, arm = (cv2.resize(image, (side, side), interpolation=cv2.INTER_AREA) for image in photo(name))
    color = flatten(color, dampen, 0.85)
    normal = normal / np.linalg.norm(normal, axis=2, keepdims=True)
    size = round(SIDE * patch)
    size -= size % 4
    reach = round(SIDE * overlap)
    reach -= reach % 4
    stack = quilt(np.dstack([to_srgb(color), normal, arm]).astype(np.float32), SIDE, (size, size), (reach, reach), seed, tries, guide=4)
    color, normal, arm = to_linear(stack[..., :3]), stack[..., 3:6], stack[..., 6:9]
    return flatten(color, dampen, 0.7), normal / np.linalg.norm(normal, axis=2, keepdims=True), arm


def relief(height, reach=0.07, span=0.82, middle=0.5):
    local = height - blur(height, SIDE * reach)
    low, high = np.percentile(local, [1.5, 98.5])
    center = np.median(local)
    return np.clip(middle + (local - center) / (high - low) * span, 0, 1)


def tinted(color, tone, spread_of_hue=1.0):
    goal = np.array(tone, np.float32)
    mean = color.reshape(-1, 3).mean(0)
    kept = color * (goal / luminance(goal) / (mean / luminance(mean))) ** spread_of_hue
    return level(kept, float(luminance(goal)))


def grass():
    tile, factor = 2.4, 4
    random = rng(701)
    base, base_normal, _ = spread('forrest_ground_01', 2.0, tile, 702)
    soil = tinted(saturate(base, 0.9), (0.052, 0.052, 0.022))
    count = 150000
    tufts = random.uniform(0, tile, (5200, 2)).astype(np.float32)
    tuft_way = random.uniform(0, 2 * np.pi, len(tufts))
    tuft_tone = random.normal(0, 1, len(tufts))
    tuft_dry = random.uniform(0, 1, len(tufts)) ** 2.2
    member = random.integers(0, len(tufts), count)
    away = random.uniform(0, 2 * np.pi, count)
    roots = tufts[member] + (np.stack([np.cos(away), np.sin(away)], -1) * np.abs(random.normal(0, 0.017, count))[:, None])
    loose = random.uniform(size=count) < 0.35
    roots[loose] = random.uniform(0, tile, (int(loose.sum()), 2))
    heading = np.where(loose, random.uniform(0, 2 * np.pi, count), away + random.normal(0, 0.55, count) + 0.35 * np.sin(tuft_way[member]))
    length = random.gamma(7, 0.0072, count).clip(0.018, 0.12)
    width = random.uniform(0.0019, 0.0039, count)
    lift = length * random.uniform(0.25, 0.75, count)
    blades = ribbons(roots.astype(np.float32), heading.astype(np.float32), length.astype(np.float32), width.astype(np.float32), random.normal(0, 0.55, count).astype(np.float32), random.uniform(-0.012, 0.012, count).astype(np.float32), lift.astype(np.float32), 5, 0.45)
    dry_chance = 0.05 + 0.3 * tuft_dry[member]
    dead = random.uniform(size=count) < dry_chance
    greens = np.array([[0.052, 0.088, 0.018], [0.082, 0.112, 0.026], [0.118, 0.142, 0.036], [0.064, 0.090, 0.030]], np.float32)
    straws = np.array([[0.255, 0.198, 0.092], [0.200, 0.142, 0.062], [0.330, 0.270, 0.140], [0.118, 0.080, 0.036]], np.float32)
    tone = np.where(dead[:, None], straws[random.choice(4, count, p=(0.42, 0.28, 0.16, 0.14))], greens[random.choice(4, count, p=(0.3, 0.36, 0.14, 0.2))])
    tone = tone * np.exp(random.normal(0, 0.2, count) + 0.12 * tuft_tone[member])[:, None]
    clumps = 420
    hub = random.uniform(0, tile, (clumps, 2)).astype(np.float32)
    stems = 5200
    parent = random.integers(0, clumps, stems)
    sprig = hub[parent] + random.normal(0, 0.022, (stems, 2)).astype(np.float32)
    turn = random.uniform(0, 2 * np.pi, stems)
    three = (turn[:, None] + np.array([0, 2.09, 4.19]) + random.normal(0, 0.15, (stems, 3))).ravel().astype(np.float32)
    size = np.repeat(random.uniform(0.0085, 0.0145, stems), 3).astype(np.float32)
    center = np.repeat(sprig, 3, 0) + np.stack([np.cos(three), np.sin(three)], -1) * size[:, None] * 0.52
    clover = leaflets(center.astype(np.float32), three, size, size * 0.82, np.repeat(random.uniform(0.004, 0.034, stems), 3).astype(np.float32), random.normal(0.05, 0.22, stems * 3).astype(np.float32))
    clover_tone = np.array([0.050, 0.098, 0.026], np.float32) * np.exp(np.repeat(random.normal(0, 0.2, stems), 3) + random.normal(0, 0.07, stems * 3))[:, None]
    canvas = paint(SIDE * factor, tile, [blades, clover])
    height = np.concatenate([blades['height'], clover['height']])
    shade = np.concatenate([0.42 + 0.72 * smoothstep(0, 0.75, blades['along']), np.ones(len(clover_tone), np.float32)])
    color = np.concatenate([tone[blades['owner']], clover_tone]) * shade[:, None]
    normal = np.concatenate([facing(blades, random.normal(0, 0.5, count)[blades['owner']]), facing(clover, random.normal(0, 0.2, len(clover_tone)))])
    rough = np.concatenate([np.where(dead, 0.82, 0.62)[blades['owner']], np.full(len(clover_tone), 0.55)])
    columns = np.concatenate([color, normal, height[:, None], rough[:, None]], 1).astype(np.float32)
    floor = np.dstack([soil * 0.6, base_normal, np.full((SIDE, SIDE), -0.012, np.float32), np.full((SIDE, SIDE), 0.92, np.float32)]).astype(np.float32)
    mixed, _ = gather(canvas, columns, factor, floor)
    color, normal, height, rough = mixed[..., :3], mixed[..., 3:6], mixed[..., 6], mixed[..., 7]
    depth = smoothstep(-0.02, 0.035, height - blur(height, 14))
    ao = 0.35 + 0.65 * depth
    color = flatten(color * (0.45 + 0.55 * ao[..., None]), 0.06, 0.8)
    return dict(tile=tile, color=tinted(color, (0.108, 0.118, 0.038)), normal=normal / np.linalg.norm(normal, axis=2, keepdims=True), height=relief(blur(height, 1.2)), rough=np.clip(rough + 0.1, 0, 1), ao=ao)


def forest():
    tile, factor = 2.6, 4
    random = rng(711)
    base, base_normal, arm = spread('forest_leaves_03', 2.3, tile, 712)
    litter = tinted(base, (0.105, 0.074, 0.042), 0.8)
    moss = smoothstep(0.56, 0.78, normalized(fbm(SIDE, 5, 5, 713)))[..., None] * smoothstep(0.2, 0.7, normalized(spectral(SIDE, 714, 30, 400, 0.7)))[..., None]
    litter = mix(litter, luminance(litter)[..., None] * np.array([0.72, 1.12, 0.32], np.float32), moss * 0.55)
    base_height = relief(height_from_normal(base_normal))
    pairs = 15000
    roots = np.repeat(random.uniform(0, tile, (pairs, 2)), 2, 0).astype(np.float32)
    way = random.uniform(0, 2 * np.pi, pairs)
    heading = (np.repeat(way, 2) + np.tile([-0.09, 0.09], pairs) + random.normal(0, 0.05, pairs * 2)).astype(np.float32)
    length = np.repeat(random.uniform(0.045, 0.095, pairs), 2).astype(np.float32)
    width = np.repeat(random.uniform(0.0014, 0.0022, pairs), 2).astype(np.float32)
    ground = np.repeat(random.uniform(0.0, 0.012, pairs), 2).astype(np.float32)
    needles = ribbons(roots, heading, length, width, np.repeat(random.normal(0, 0.18, pairs), 2).astype(np.float32), ground, np.repeat(random.normal(0, 0.004, pairs), 2).astype(np.float32), 4, 0.6, 0.3)
    tones = np.array([[0.200, 0.105, 0.045], [0.265, 0.165, 0.080], [0.130, 0.072, 0.036], [0.070, 0.085, 0.026]], np.float32)
    needle_tone = (tones[random.choice(4, pairs, p=(0.4, 0.28, 0.24, 0.08))] * np.exp(random.normal(0, 0.22, pairs))[:, None]).repeat(2, 0)
    sticks = 130
    stick_length = (random.gamma(3, 0.045, sticks) + 0.05).clip(0.05, 0.42).astype(np.float32)
    stick_width = (0.0028 + stick_length * random.uniform(0.012, 0.026, sticks)).astype(np.float32)
    twigs = ribbons(random.uniform(0, tile, (sticks, 2)).astype(np.float32), random.uniform(0, 2 * np.pi, sticks).astype(np.float32), stick_length, stick_width, random.normal(0, 0.35, sticks).astype(np.float32), random.uniform(0.006, 0.016, sticks).astype(np.float32), np.zeros(sticks, np.float32), 9, 0.0, 0.5)
    twig_tone = np.array([[0.150, 0.110, 0.078], [0.098, 0.068, 0.046], [0.205, 0.172, 0.135]], np.float32)[random.integers(0, 3, sticks)] * np.exp(random.normal(0, 0.18, sticks))[:, None]
    canvas = paint(SIDE * factor, tile, [needles, twigs])
    height = np.concatenate([needles['height'], twigs['height'] + 0.004])
    color = np.concatenate([needle_tone[needles['owner']], twig_tone[twigs['owner']] * random.uniform(0.8, 1.15, len(twigs['owner']))[:, None]])
    normal = np.concatenate([facing(needles, random.normal(0, 0.45, pairs * 2)[needles['owner']]), facing(twigs, random.normal(0, 0.35, sticks)[twigs['owner']])])
    rough = np.concatenate([np.full(len(needles['owner']), 0.68), np.full(len(twigs['owner']), 0.84)])
    columns = np.concatenate([color, normal, height[:, None], rough[:, None]], 1).astype(np.float32)
    floor = np.dstack([litter, base_normal, base_height * 0.014, arm[..., 1]]).astype(np.float32)
    mixed, share = gather(canvas, columns, factor, floor)
    color, normal, height, rough = mixed[..., :3], mixed[..., 3:6], mixed[..., 6], mixed[..., 7]
    contact = np.clip(blur(share, 2.2) - share, 0, 1)
    ao = np.clip(mix(arm[..., 0], 1.0, share) * (1 - 0.6 * contact), 0, 1)
    color = flatten(color * (0.35 + 0.65 * ao[..., None]), 0.07, 0.85)
    return dict(tile=tile, color=tinted(color, (0.112, 0.078, 0.044), 0.6), normal=normal / np.linalg.norm(normal, axis=2, keepdims=True), height=relief(blur(height, 1.0)), rough=np.clip(rough, 0.45, 1), ao=ao)


def rock():
    tile = 8.0
    color, normal, arm = read(os.path.join(SOURCE, 'marble_cliff_06'))
    color, normal, arm = (cv2.resize(image, (SIDE, SIDE), interpolation=cv2.INTER_AREA) for image in (color, normal, arm))
    normal = normal / np.linalg.norm(normal, axis=2, keepdims=True)
    color = flatten(color, 0.07, 0.75) * (0.45 + 0.55 * arm[..., :1])
    return dict(tile=tile, color=tinted(contrast(color, 0.92), (0.182, 0.170, 0.152), 0.75), normal=normal, height=relief(height_from_normal(normal), 0.09), rough=np.clip(0.84 + (arm[..., 1] - arm[..., 1].mean()) * 0.9, 0.5, 1), ao=arm[..., 0])


def snow():
    tile = 3.0
    color, normal, arm = read(os.path.join(SOURCE, 'snow_soft'))
    color, normal, arm = (cv2.resize(image, (SIDE, SIDE), interpolation=cv2.INTER_AREA) for image in (color, normal, arm))
    normal = normal / np.linalg.norm(normal, axis=2, keepdims=True)
    color = flatten(color, 0.05, 0.6)
    return dict(tile=tile, color=tinted(color, (0.775, 0.795, 0.83), 0.8), normal=normal, height=relief(height_from_normal(normal), 0.12, 0.55), rough=np.clip(arm[..., 1], 0.5, 1), ao=arm[..., 0])


def grains(name, own, tile, seed, clean=26):
    side = round(SIDE * own / tile)
    color, normal, arm = (cv2.resize(image, (side, side), interpolation=cv2.INTER_AREA) for image in photo(name))
    sx, sy = slopes(normal)
    stack = np.dstack([color, sx, sy, arm[..., 1]]).astype(np.float32)
    stack = np.dstack([stack[..., i] - blur(stack[..., i], clean) + stack[..., i].mean() for i in range(6)])
    out = random_phase(stack, SIDE, seed)
    return np.clip(out[..., :3], 0.002, 1), out[..., 3] - out[..., 3].mean(), out[..., 4] - out[..., 4].mean(), out[..., 5]


def pits(count, seed, soft):
    x, y = grid_points(1.0, SIDE)
    wx, wy = (fbm(SIDE, 9, 3, seed + i) * 0.03 for i in (1, 2))
    points = jittered(count, seed, 0.55)
    distance, index = cells(points, x + wx, y + wy, 1.0, 1)
    depth = rng(seed + 3).uniform(0.15, 1, len(points)).astype(np.float32)[index[..., 0]]
    return blur(np.clip(distance[..., 0] * count, 0, 1) ** 1.6 * depth, soft)


def dry_sand():
    tile, texel = 3.2, 3.2 / SIDE
    color, gx, gy, rough = grains('sandy_gravel', 2.1, tile, 731)
    trampled = pits(15, 732, 9) + pits(27, 738, 6) * 0.45
    warp = fbm(SIDE, 4, 4, 733) * 0.34
    x, y = grid_points(1.0, SIDE)
    phase = 2 * np.pi * (30 * y + 5 * x + warp * 5.2)
    comb = 0.5 + 0.5 * np.sin(phase + 0.55 * np.sin(phase))
    zone = smoothstep(0.42, 0.8, normalized(fbm(SIDE, 3, 4, 734)))
    height = trampled * 0.03 * (1 - zone * 0.85) + comb * 0.0042 * zone + spectral(SIDE, 735, 26, 130, 1.3) * 0.0007
    bx, by = slopes(normal_from_height(height, texel))
    ao = occlusion(height, texel, (5, 14, 34), 0.9)
    shell = smoothstep(3.5, 4.0, spectral(SIDE, 737, 120, 380, 0.3))[..., None]
    dark = smoothstep(2.7, 3.6, spectral(SIDE, 736, 260, 512, 0.0))[..., None]
    color = flatten(color, 0.02, 0.8) * (0.72 + 0.28 * ao[..., None]) * (1 - 0.45 * dark)
    color = mix(color, np.array([0.78, 0.72, 0.62], np.float32), shell * 0.7)
    color = flatten(color, 0.05, 0.8)
    return dict(tile=tile, color=tinted(color, (0.585, 0.452, 0.262), 0.85), normal=pack_normal(bx + gx * 0.8, by + gy * 0.8), height=relief(height, 0.09, 0.7), rough=np.clip(0.93 + (rough - rough.mean()), 0.7, 1), ao=ao)


def wet_sand():
    tile, texel = 3.0, 3.0 / SIDE
    color, gx, gy, rough = grains('damp_beach_sand', 2.0, tile, 741, 8)
    x, y = grid_points(1.0, SIDE)
    phase = 2 * np.pi * (17 * y + 2 * x + fbm(SIDE, 4, 3, 742) * 2.1)
    crest = 0.5 + 0.5 * np.sin(phase + 0.6 * np.sin(phase))
    zone = smoothstep(0.3, 0.8, normalized(fbm(SIDE, 3, 4, 746)))
    height = crest * 0.0034 * (0.12 + 0.88 * zone) + spectral(SIDE, 743, 3, 16, 1.8) * 0.0022 + spectral(SIDE, 744, 20, 120, 1.5) * 0.00022
    pores = smoothstep(3.5, 4.0, spectral(SIDE, 745, 60, 220, 0.4))
    height = blur(height, 2.0) - pores * 0.0012
    bx, by = slopes(normal_from_height(height, texel))
    ao = occlusion(height, texel, (5, 14, 34), 0.7) * (1 - 0.4 * pores)
    hollow = smoothstep(0.2, 0.8, normalized(-blur(height, 5)))
    color = flatten(flatten(color, 0.02, 0.9) * (0.75 + 0.25 * ao[..., None]) * (1.05 - 0.12 * hollow[..., None]), 0.05, 0.5)
    return dict(tile=tile, color=tinted(color, (0.268, 0.195, 0.110), 0.85), normal=pack_normal(bx + gx * 0.5, by + gy * 0.5), height=relief(height, 0.1, 0.6), rough=np.clip(0.52 + (rough - rough.mean()) * 0.8 - 0.16 * hollow, 0.24, 0.8), ao=ao)


def dirt():
    tile = 2.8
    color, normal, arm = spread('rocky_trail', 2.0, tile, 751, 0.34, 0.1)
    color = saturate(color, 0.85) * (0.5 + 0.5 * arm[..., :1])
    return dict(tile=tile, color=tinted(color, (0.186, 0.140, 0.098), 0.8), normal=normal, height=relief(height_from_normal(normal)), rough=np.clip(0.88 + (arm[..., 1] - arm[..., 1].mean()) * 0.8, 0.6, 1), ao=arm[..., 0])


def lava():
    tile = 2.4
    color, normal, arm = spread('gravel_stones', 2.0, tile, 761, 0.34, 0.1)
    color = saturate(color, 0.0) * (0.45 + 0.55 * arm[..., :1])
    color = contrast(np.minimum(color, np.percentile(color, 97)), 0.85)
    return dict(tile=tile, color=tinted(color, (0.0325, 0.0315, 0.0325), 0.0), normal=normal, height=relief(height_from_normal(normal)), rough=np.clip(0.74 + (arm[..., 1] - arm[..., 1].mean()) * 0.8, 0.45, 1), ao=arm[..., 0])


LAYERS = (('grass', grass), ('forest', forest), ('rock', rock), ('snow', snow), ('sand', dry_sand), ('wetsand', wet_sand), ('dirt', dirt), ('gravel', lava))
PHOTOS = ('forrest_ground_01', 'forest_leaves_03', 'marble_cliff_06', 'sandy_gravel', 'damp_beach_sand', 'rocky_trail', 'gravel_stones')
SHARED = (photo, spread, relief, tinted, grains, pits)


def files(name):
    return os.path.join(STORE, f'{name}_c.png'), os.path.join(STORE, f'{name}_n.png'), os.path.join(STORE, f'{name}.json')


def layer(name):
    maker = dict(LAYERS)[name]
    color_file, normal_file, note = files(name)
    parts = [inspect.getsource(part) for part in (maker, *SHARED)]
    if name in ('grass', 'forest'):
        parts.append(inspect.getsource(textures_strands))
    stamp = digest(name, *parts)
    if fresh(color_file, stamp) and os.path.exists(normal_file) and os.path.exists(note):
        return name, False
    made = maker()
    height = np.clip(made['height'], 0, 1)
    save(color_file, quantize(np.dstack([to_srgb(np.clip(made['color'], 0, 1)), height])))
    save(normal_file, np.dstack([encode_normal(made['normal'])[..., :2], quantize(made['rough']), quantize(made['ao'])]))
    mean = made['color'].reshape(-1, 3).mean(0)
    with open(note, 'w', encoding='utf8') as out:
        json.dump(dict(size=made['tile'], color=[round(float(v), 4) for v in mean], rough=round(float(made['rough'].mean()), 3), height=[round(float(height.mean()), 3), round(float(height.std()), 3)]), out)
    remember(color_file, stamp)
    return name, True


def pyramid(name, normal):
    image = load(files(name)[1 if normal else 0], cv2.IMREAD_UNCHANGED)[..., [2, 1, 0, 3]].astype(np.float32) / 255
    if normal:
        x, y = image[..., 0] * 2 - 1, image[..., 1] * 2 - 1
        vector = np.dstack([x, y, np.sqrt(np.clip(1 - x * x - y * y, 1e-4, 1))])
        vector /= np.linalg.norm(vector, axis=2, keepdims=True)
        rough, ao = image[..., 2], image[..., 3]
    else:
        color, height = to_linear(image[..., :3]), image[..., 3]
    written = []
    for side in NORMAL_SIDES if normal else COLOR_SIDES:
        shrink = lambda data: cv2.resize(data, (side, side), interpolation=cv2.INTER_AREA).reshape(side, side, -1)
        if normal:
            average = shrink(vector)
            unit = average / np.maximum(np.linalg.norm(average, axis=2, keepdims=True), 1e-4)
            level_map = np.dstack([encode_normal(unit)[..., :2], quantize(widened(shrink(rough)[..., 0], vector, side) if side < SIDE else rough), quantize(shrink(ao))])
        else:
            level_map = quantize(np.dstack([to_srgb(shrink(color)), shrink(height)]))
        file = os.path.join(STORE, f'{name}_{"n" if normal else "c"}_{side}.png')
        save(file, level_map)
        written.append(file)
    return written


def array(normal):
    names = [name for name, _ in LAYERS]
    output = os.path.join(TARGET, 'ground_n.ktx2' if normal else 'ground_c.ktx2')
    codec = NORMAL_CODEC if normal else COLOR_CODEC
    stamp = digest('v4', codec, NORMAL_SIDES if normal else COLOR_SIDES, inspect.getsource(pyramid), *[files(name)[1 if normal else 0] for name in names])
    if fresh(output, stamp):
        return os.path.basename(output), False
    stacks = [pyramid(name, normal) for name in names]
    create([stack[step] for step in range(len(stacks[0])) for stack in stacks], output, codec, not normal, layers=len(names), levels=len(stacks[0]), alpha=True)
    for stack in stacks:
        for file in stack:
            os.remove(file)
    remember(output, stamp)
    return os.path.basename(output), True


def describe():
    layers = []
    for name, _ in LAYERS:
        with open(files(name)[2], encoding='utf8') as source:
            note = json.load(source)
        layers.append(f'    {{ "id": "{name}", "size": {note["size"]}, "color": {json.dumps(note["color"])}, "rough": {note["rough"]} }}')
    text = '{\n  "layers": [\n' + ',\n'.join(layers) + '\n  ]\n}\n'
    json.loads(text)
    partial = f'{TABLE}.part'
    with open(partial, 'w', encoding='utf8', newline='\n') as out:
        out.write(text)
    os.replace(partial, TABLE)


def run(names=None):
    os.makedirs(STORE, exist_ok=True)
    pool(fetch, PHOTOS, 4, threads=True)
    chosen = [name for name, _ in LAYERS if not names or name in names]
    done = [name for name, changed in pool(layer, chosen, 3) if changed]
    print(f'layers made {len(done)}: {" ".join(done)}', flush=True)
    if all(os.path.exists(files(name)[1]) for name, _ in LAYERS):
        packed = [name for name, changed in pool(array, (False, True), 2) if changed]
        describe()
        for file in ('ground_c.ktx2', 'ground_n.ktx2'):
            print(f'{file}: {os.path.getsize(os.path.join(TARGET, file)) / 1048576:.2f} MB', flush=True)
        print(f'packed {" ".join(packed)}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1:])
