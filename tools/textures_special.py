import inspect
import os
import sys

import cv2
import numpy as np
from scipy.spatial import cKDTree

from textures_common import SOURCE, digest, fresh, pool, remember
from textures_field import blur, cells, edge_distance, fbm, grid_points, jittered, luminance, mix, normal_from_height, normalized, occlusion, pack_normal, perlin, random_phase, rng, slopes, smoothstep, spectral
from textures_process import RAW, contrast, flatten, level, read, resize, saturate, toward, wrap_columns, write
from textures_quilt import quilt

SIDE = 2048


def grey(value):
    return np.dstack([value] * 3).astype(np.float32)


def crystals(size, spacing, seed, palette):
    count = int(size / spacing)
    x, y = grid_points(size, SIDE)
    points = jittered(count, seed, 0.62, size)
    _, index = cells(points, x, y, size, 1)
    index = index[..., 0] if index.ndim == 3 else index
    random = rng(seed + 1)
    kinds = random.choice(len(palette), len(points), p=[p[0] for p in palette])
    value = np.array([p[1] for p in palette])[kinds] * random.uniform(0.75, 1.3, len(points))
    return value[index].astype(np.float32), random.uniform(0, 1, len(points)).astype(np.float32)[index]


def granite_slabs():
    size, texel = 3.0, 3.0 / SIDE
    x, y = grid_points(size, SIDE)
    palette = [(0.52, 0.006), (0.3, 0.017), (0.14, 0.05), (0.04, 0.13)]
    coarse, tone = crystals(size, 0.0085, 11, palette)
    fine, _ = crystals(size, 0.0045, 12, palette)
    color = blur(coarse * 0.62 + fine * 0.38, 0.55)
    row_height, slab = 0.6, 1.0
    row = np.floor(y / row_height).astype(int)
    shifted = np.mod(x + (row % 3) * slab / 3, size)
    column = np.floor(shifted / slab).astype(int)
    code = (row * 3 + column) % 15
    random = rng(5)
    shade = random.uniform(0.8, 1.24, 15)[code]
    dy = np.minimum(np.mod(y, row_height), row_height - np.mod(y, row_height))
    dx = np.minimum(np.mod(shifted, slab), slab - np.mod(shifted, slab))
    edge = np.minimum(dx, dy)
    joint = 1 - smoothstep(0.0016, 0.0034, edge)
    bevel = smoothstep(0.0022, 0.0062, edge)
    cloud = fbm(SIDE, 3, 5, 21)
    wear = normalized(spectral(SIDE, 22, 3, 160, 1.25))
    smear = normalized(spectral(SIDE, 23, 2, 220, 1.0, (0.35, 1.6)))
    color = color * shade * (1 + 0.16 * cloud)
    color = mix(color, 0.011, joint)
    tilt_x, tilt_y = random.normal(0, 0.0024, 15)[code], random.normal(0, 0.0024, 15)[code]
    wave = spectral(SIDE, 24, 2, 14, 1.4) * 0.0009
    height = bevel * 0.0011 + wave * 0.35 - joint * 0.0014
    grain = spectral(SIDE, 25, 180, 1000, 0.2) * 0.0055
    sx, sy = slopes(normal_from_height(height, texel))
    normal = pack_normal(sx + tilt_x + grain, sy + tilt_y + np.roll(grain, 377, 1))
    gloss = random.uniform(-0.035, 0.05, 15)[code]
    roughness = 0.2 + gloss + 0.13 * smoothstep(0.42, 0.85, wear) + 0.07 * smoothstep(0.5, 0.9, smear) + 0.05 * tone * (coarse > 0.03)
    roughness = mix(roughness, 0.82, np.clip(joint + (1 - bevel) * 0.35, 0, 1))
    ao = 1 - 0.55 * joint
    return grey(color), normal, np.dstack([ao, roughness, np.zeros_like(ao)])


def granite_flamed():
    size, texel = 1.5, 1.5 / SIDE
    palette = [(0.46, 0.022), (0.32, 0.05), (0.18, 0.1), (0.04, 0.19)]
    coarse, relief = crystals(size, 0.0085, 31, palette)
    fine, chips = crystals(size, 0.0036, 32, palette)
    color = blur(coarse * 0.6 + fine * 0.4, 0.8) * (1 + 0.12 * fbm(SIDE, 3, 5, 33))
    height = (blur(relief, 1.6) * 0.0012 + blur(chips, 1.0) * 0.0005 + spectral(SIDE, 34, 6, 400, 1.15) * 0.00042)
    normal = normal_from_height(height, texel)
    ao = occlusion(height, texel, (3, 9, 24), 2.2)
    roughness = 0.76 + 0.12 * normalized(height) - 0.1 * (coarse > 0.09)
    return grey(color * (0.72 + 0.28 * ao)), normal, np.dstack([ao, roughness, np.zeros_like(ao)])


def wave_line(x, size=6.0):
    phase = 2 * np.pi * x * 2 / size
    return 0.67 * np.sin(phase) + 0.05 * np.sin(2 * phase + 0.4)


def mosaic_points(size, spacing, band):
    count = 3000
    s = np.arange(count) * size / count
    line = wave_line(s, size)
    length = np.concatenate([[0], np.cumsum(np.hypot(np.diff(s), np.diff(line)))])
    steps = int(length[-1] / (spacing * 1.02))
    random = rng(61)
    border = []
    for level_index in range(int(round(size / band))):
        offset = (np.arange(steps) + random.uniform(-0.16, 0.16, steps) + random.uniform()) * length[-1] / steps
        px = np.interp(offset % length[-1], length, s)
        slope = (wave_line(px + 1e-3, size) - wave_line(px - 1e-3, size)) / 2e-3
        norm = np.hypot(slope, 1)
        base = np.stack([px, wave_line(px, size) + level_index * band], -1)
        axis = np.stack([-slope / norm, 1 / norm], -1)
        reach = spacing * random.uniform(0.44, 0.54, steps)[:, None]
        border += [base + axis * reach, base - axis * reach]
    border = np.mod(np.concatenate(border), size)
    inner = jittered(round(size / spacing), 62, 0.27, size)
    wobble = np.stack([np.interp(inner[:, 1], np.linspace(0, size, 9), random.normal(0, 0.03, 9)[[0, 1, 2, 3, 4, 5, 6, 7, 0]]), wave_line(inner[:, 0], size) * 0.5], -1)
    inner = np.mod(inner + wobble, size)
    distance, _ = cKDTree(border, boxsize=size).query(inner)
    inner = inner[distance > spacing * 0.72]
    points = np.concatenate([border, inner])
    for _ in range(3):
        tree = cKDTree(points, boxsize=size)
        near, index = tree.query(inner, k=7)
        push = inner[:, None] - points[index[:, 1:]]
        push -= size * np.round(push / size)
        strength = np.clip(spacing * 0.97 - near[:, 1:], 0, None)[..., None]
        inner = np.mod(inner + (push / np.maximum(near[:, 1:, None], 1e-6) * strength * 0.4).sum(1), size)
        points = np.concatenate([border, inner])
    return points


def mosaic_wave():
    size, spacing, band, scale = 6.0, 0.05, 1.0, 1
    side = SIDE * 2
    texel = size / side
    points = mosaic_points(size, spacing, band)
    level_of = np.floor(np.mod(points[:, 1] - wave_line(points[:, 0], size), size) / band).astype(int)
    dark = (level_of % 2).astype(np.float32)
    random = rng(63)
    total = len(points)
    pick = dict(
        shade=random.normal(1, 0.13, total),
        warm=random.uniform(-1, 1, total),
        tilt_x=random.normal(0, 0.034, total),
        tilt_y=random.normal(0, 0.034, total),
        lift=random.normal(0, 0.0011, total),
        gloss=random.uniform(-0.09, 0.1, total)
    )
    bands = []
    warp_x, warp_y = fbm(side // 2, 60, 3, 71), fbm(side // 2, 60, 3, 72)
    warp_x, warp_y = (cv2.resize(np.pad(w, 1, mode='wrap'), None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)[2:-2, 2:-2] for w in (warp_x, warp_y))
    axis = (np.arange(side, dtype=np.float32) + 0.5) * texel
    for start in range(0, side, 512):
        rows = np.s_[start:start + 512]
        x, y = np.meshgrid(axis, axis[rows])
        x, y = x + warp_x[rows] * 0.0045, y + warp_y[rows] * 0.0045
        _, index = cells(points, x, y, size, 6)
        edge = edge_distance(points, x, y, index, size)
        first = index[..., 0]
        offset = np.stack([x, y], -1) - points[first]
        offset -= size * np.round(offset / size)
        plane = offset[..., 0] * pick['tilt_x'][first] + offset[..., 1] * pick['tilt_y'][first]
        gap = 0.002 + 0.0013 * perlin_rows(side, start, 512)
        dome = smoothstep(0, 1, np.clip((edge - gap) / 0.0095, 0, 1))
        stone = smoothstep(0, 0.0022, edge - gap)
        bands.append(np.dstack([dark[first], stone, dome, plane + pick['lift'][first], pick['shade'][first], pick['warm'][first], pick['gloss'][first]]).astype(np.float32))
    data = np.concatenate(bands)
    halve = lambda image: cv2.resize(image, (SIDE, SIDE), interpolation=cv2.INTER_AREA)
    black, stone, dome, plane, shade, warm, gloss = (halve(data[..., i]) for i in range(7))
    del data, bands
    texel = size / SIDE
    chips = spectral(SIDE, 64, 120, 900, 0.7)
    veins = normalized(spectral(SIDE, 65, 30, 700, 1.1))
    stain = fbm(SIDE, 3, 6, 66)
    white_tone = np.array([0.63, 0.60, 0.535], np.float32)
    white_warm = np.array([0.035, 0.0, -0.05], np.float32)
    black_tone = np.array([0.030, 0.031, 0.034], np.float32)
    white = (white_tone + white_warm * warm[..., None]) * shade[..., None] * (0.8 + 0.34 * veins[..., None])
    coal = black_tone * (shade[..., None] ** 1.9) * (0.7 + 0.62 * veins[..., None])
    face = mix(white, coal, black[..., None]) * (1 + 0.1 * stain[..., None])
    sand = mix(np.array([0.19, 0.16, 0.115], np.float32), np.array([0.062, 0.055, 0.045], np.float32), blur(black, 5)[..., None]) * (0.8 + 0.35 * normalized(chips)[..., None]) * (1 + 0.25 * stain[..., None])
    color = mix(sand, face * (0.8 + 0.2 * dome[..., None]), stone[..., None])
    height = dome * 0.0042 + plane * stone + chips * 0.00022 * stone + (1 - stone) * chips * 0.0002
    normal = normal_from_height(height, texel)
    ao = np.clip(0.52 + 0.48 * dome, 0, 1) * occlusion(height, texel, (3, 8), 0.8)
    roughness = mix(0.94, mix(0.5, 0.44, black) + gloss + 0.14 * (1 - dome) + 0.08 * (veins - 0.5), stone)
    return color, normal, np.dstack([ao, roughness, np.zeros_like(ao)])


def perlin_rows(side, start, count):
    if not hasattr(perlin_rows, 'field'):
        half = perlin(side // 4, 128, 73)
        perlin_rows.field = cv2.resize(half, (side, side), interpolation=cv2.INTER_LINEAR)
    return perlin_rows.field[start:start + count]


def raw(name):
    folder = os.path.join(RAW, name)
    return read(folder if os.path.exists(folder) else os.path.join(SOURCE, name))


def calmest(color, side):
    detail = np.abs(luminance(color) - blur(luminance(color), 40))
    score = blur(detail ** 2, side / 3)
    margin = side // 2
    inner = score[margin:-margin, margin:-margin]
    row, column = np.unravel_index(np.argmin(inner), inner.shape)
    return np.s_[row:row + side, column:column + side]


def snow_soft():
    size, texel = 3.0, 3.0 / SIDE
    color, normal, arm = raw('snow_02')
    window = calmest(color, 760)
    sx, sy = slopes(normal)
    stack = np.dstack([luminance(color), sx, sy, arm[..., 1]])[window]
    stack = stack - cv2.GaussianBlur(stack, (0, 0), 60) + stack.reshape(-1, 4).mean(0)
    grain = random_phase(stack.astype(np.float32), SIDE, 41)
    tone, gx, gy, roughness = (grain[..., i] - grain[..., i].mean() for i in range(4))
    drift = spectral(SIDE, 42, 2, 14, 1.9) * 0.0062 + spectral(SIDE, 43, 5, 44, 2.0, (0.6, 1.5)) * 0.0019
    crust = np.maximum(spectral(SIDE, 44, 24, 220, 1.3), 0.6) * 0.0005
    crumbs = smoothstep(2.7, 3.7, spectral(SIDE, 45, 60, 260, 0.6)) * 0.0035
    height = drift + crust + crumbs
    bx, by = slopes(normal_from_height(height, texel))
    ao = occlusion(height, texel, (6, 20, 60), 1.0)
    shade = 1 + tone / luminance(color)[window].mean() * 0.9
    hollow = normalized(-blur(height, 10))[..., None]
    base = mix(np.array([0.83, 0.84, 0.855], np.float32), np.array([0.72, 0.755, 0.81], np.float32), hollow * 0.6)
    tinted = np.clip(base * np.clip(shade, 0.82, 1.1)[..., None] * (0.86 + 0.14 * ao[..., None]), 0, 0.92)
    return tinted, pack_normal(bx + gx * 0.75, by + gy * 0.75), np.dstack([ao, np.clip(0.74 + roughness * 1.2 + 0.08 * hollow[..., 0], 0.5, 1), np.zeros_like(ao)])


def strokes(count, seed, reach, bend, width, strength):
    random = rng(seed)
    total = np.zeros((SIDE, SIDE), np.float32)
    layers = 10
    for layer in range(layers):
        canvas = np.zeros((SIDE, SIDE), np.uint8)
        for _ in range(count // layers):
            start = random.uniform(0, SIDE, 2)
            angle, length = random.uniform(0, 2 * np.pi), random.uniform(*reach)
            curve = random.normal(0, bend) / length
            t = np.linspace(0, length, max(6, int(length / 26)))
            heading = angle + curve * t
            step = t[1] - t[0]
            path = start + np.stack([np.cumsum(np.cos(heading)), np.cumsum(np.sin(heading))], -1) * step
            low, high = np.floor(path.min(0) / SIDE).astype(int), np.floor(path.max(0) / SIDE).astype(int)
            value = int(random.uniform(60, 255))
            for ty in range(low[1], high[1] + 1):
                for tx in range(low[0], high[0] + 1):
                    points = np.round((path - np.array([tx, ty]) * SIDE) * 16).astype(np.int32)
                    cv2.polylines(canvas, [points], False, value, width, cv2.LINE_AA, 4)
        total += canvas.astype(np.float32) / 255
    return total * strength


def ice_rink():
    size, texel = 5.0, 5.0 / SIDE
    fine = strokes(1500, 51, (90, 620), 0.55, 1, 0.42)
    deep = strokes(90, 52, (300, 1100), 0.7, 2, 0.55)
    hair = strokes(1100, 53, (30, 200), 0.9, 1, 0.22)
    scratch = np.clip(fine + deep + hair, 0, 1.6)
    dust = blur(scratch, 5)
    cloud = normalized(spectral(SIDE, 54, 1, 40, 1.7))
    haze = normalized(spectral(SIDE, 55, 6, 500, 1.35))
    x, y = grid_points(1.0, SIDE)
    points = jittered(5, 56, 0.6)
    warp = 0.022 * spectral(SIDE, 57, 2, 14, 1.5)
    _, index = cells(points, x + warp, y + np.roll(warp, 700, 0), 1.0, 4)
    border = edge_distance(points, x + warp, y + np.roll(warp, 700, 0), index)
    crack = np.exp(-(border / 0.0007) ** 2) * smoothstep(0.3, 0.6, normalized(spectral(SIDE, 58, 1, 8, 1.2)))
    bubbles = smoothstep(3.1, 3.9, spectral(SIDE, 59, 150, 700, 0.2)) * smoothstep(0.5, 0.8, haze)
    deepness = np.array([0.33, 0.46, 0.52], np.float32)
    milky = np.array([0.70, 0.765, 0.79], np.float32)
    color = mix(deepness, milky, (0.12 + 0.62 * cloud + 0.26 * haze)[..., None])
    frost = np.clip(scratch * 0.55 + dust * 0.75 + crack * 0.5 + bubbles * 0.4, 0, 1)[..., None]
    color = mix(color, np.array([0.80, 0.84, 0.87], np.float32), frost)
    height = -np.clip(scratch, 0, 1) * 0.00055 + spectral(SIDE, 60, 2, 12, 1.5) * 0.0004 + blur(scratch, 2) * 0.0003
    roughness = np.clip(0.07 + 0.5 * scratch + 0.4 * dust + 0.05 * haze, 0.05, 0.75)
    ao = np.ones_like(scratch)
    return color, normal_from_height(height, texel), np.dstack([ao, roughness, np.zeros_like(ao)])


def road_snow():
    size, texel = 4.0, 4.0 / SIDE
    road, road_normal, road_arm = read(os.path.join(SOURCE, 'asphalt_04'))
    snow, snow_normal, snow_arm = snow_soft()
    field = spectral(SIDE, 81, 2, 26, 1.0) * 0.55 + spectral(SIDE, 82, 4, 300, 1.05, (1.2, 0.85)) * 0.5
    grit = luminance(road)
    grit = (grit - blur(grit, 12)) / grit.std()
    amount = field + 0.46 - np.clip(grit, -2, 2.5) * 0.11
    cover = smoothstep(-0.06, 0.2, amount)
    depth = smoothstep(0.0, 1.5, amount)
    slush = np.exp(-((amount + 0.12) / 0.2) ** 2)
    thickness = blur(depth, 6) * 0.02 + cover * 0.004
    ex, ey = slopes(normal_from_height(blur(thickness, 1.6), texel))
    rx, ry = slopes(road_normal)
    qx, qy = slopes(snow_normal)
    weight = cover[..., None]
    dirty = mix(np.array([0.56, 0.57, 0.59], np.float32), snow, smoothstep(0.1, 0.75, amount)[..., None])
    wet = road * mix(1.0, 0.52, np.clip(slush + 0.25, 0, 1))[..., None]
    color = mix(wet, dirty, weight)
    normal = pack_normal(mix(rx * (1 - slush * 0.6), qx, cover) + ex, mix(ry * (1 - slush * 0.6), qy, cover) + ey)
    roughness = mix(road_arm[..., 1] - 0.5 * np.clip(slush, 0, 1), np.clip(snow_arm[..., 1] - 0.12 * slush, 0.3, 1), cover)
    ao = mix(road_arm[..., 0], snow_arm[..., 0], cover) * (1 - 0.18 * slush * (1 - cover))
    return color, normal, np.dstack([ao, np.clip(roughness, 0.18, 1), np.zeros_like(ao)])


def log_cabin():
    color, normal, arm = raw('wooden_rough_planks')
    green = color[..., 1] - np.maximum(color[..., 0], color[..., 2]) * 0.82
    moss = blur(smoothstep(0.0, 0.055, green), 3)[..., None]
    tone = luminance(color)
    local = tone / np.maximum(blur(tone, 90), 0.02)
    local = np.clip(local, 0, 2.6) ** 0.9
    plank = np.array([0.255, 0.150, 0.078], np.float32) * local[..., None]
    aged = np.array([0.235, 0.165, 0.105], np.float32) * local[..., None]
    drift = normalized(spectral(SIDE, 91, 1, 30, 1.3, (0.5, 2.0)))[..., None]
    wood = mix(plank, aged, drift)
    kept = mix(toward(saturate(color, 0.55), '#8a6a49', 0.9), wood, np.clip(moss + 0.55, 0, 1))
    gaps = smoothstep(0.10, 0.42, blur(arm[..., 0], 2))[..., None]
    return level(kept * (0.35 + 0.65 * gaps), 0.135), normal, np.dstack([arm[..., 0], np.clip(0.8 + (arm[..., 1] - arm[..., 1].mean()) * 0.8, 0.4, 1), np.zeros_like(tone)])


def stack_of(maps):
    return np.dstack(maps).astype(np.float32)


def unstack(stack):
    return stack[..., :3], stack[..., 3:6] / np.linalg.norm(stack[..., 3:6], axis=2, keepdims=True), stack[..., 6:9]


def timber():
    color, normal, arm = raw('rough_wood')
    color = contrast(flatten(color, 0.1, 0.55), 0.92)
    half = [resize(image, SIDE // 2) for image in (color, normal, arm)]
    color, normal, arm = unstack(quilt(stack_of(half), SIDE, (620, 260), (200, 80), 92, 320, rare=((0.56, 0.14, 0.05, 1), (0.06, 0.74, 0.05, 1), (0.37, 0.38, 0.03, 1), (0.92, 0.44, 0.03, 1), (0.52, 0.47, 0.03, 2))))
    color = level(toward(saturate(color, 0.6), '#9a7247', 0.95), 0.17)
    return color, normal, np.dstack([arm[..., 0], np.clip(0.74 + (arm[..., 1] - arm[..., 1].mean()) * 0.7, 0.35, 1), np.zeros(color.shape[:2], np.float32)])


def straw_thatch():
    color, normal, arm = raw('reed_roof_04')
    window = np.s_[190:2040]
    scale = 1.25 * SIDE / 2048
    pieces = [cv2.resize(image[window], None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC) for image in (color, normal, arm)]
    color, normal, arm = unstack(quilt(stack_of(pieces), SIDE, (860, 620), (240, 170), 93, 200, limits=True))
    color = level(toward(flatten(color, 0.03, 0.8), '#b89a63', 0.55), 0.24)
    return color, normal, np.dstack([arm[..., 0], np.clip(0.9 + (arm[..., 1] - arm[..., 1].mean()) * 0.6, 0.5, 1), np.zeros(color.shape[:2], np.float32)])


def striped_planks():
    color, normal, arm = read(os.path.join(SOURCE, 'white_planks_clean'))
    joints = np.linspace(5, 1958, 21)
    first, last = int(joints[0]), int(joints[-1])
    span = last - first
    color, normal, arm = (image[:, first:last] for image in (color, normal, arm))
    stack = np.swapaxes(stack_of((color, normal, arm)), 0, 1)
    overlap = SIDE - span
    stack = np.swapaxes(wrap_columns(stack, stack[..., :3], overlap, 8), 0, 1)
    color, normal, arm = unstack(cv2.resize(stack, (SIDE, SIDE), interpolation=cv2.INTER_CUBIC))
    board = np.floor(np.arange(SIDE) / SIDE * 20).astype(int)
    painted = ((board // 2) % 2 == 1).astype(np.float32)[None, :, None]
    painted = cv2.GaussianBlur(np.repeat(painted, SIDE, 0), (0, 0), 0.8)[..., None]
    wear = smoothstep(1.7, 2.9, spectral(SIDE, 95, 8, 500, 0.95, (0.35, 2.2)))[..., None]
    random = rng(96)
    shade = random.uniform(0.9, 1.07, 20)[board][None, :, None]
    red = color / 0.72 * np.array([0.50, 0.026, 0.022], np.float32) * shade
    white = color * shade
    color = mix(mix(white, red, painted), np.array([0.42, 0.33, 0.24], np.float32), wear * 0.55)
    arm = np.dstack([arm[..., 0], np.clip(arm[..., 1] + 0.25 * wear[..., 0], 0, 1), np.zeros((SIDE, SIDE), np.float32)])
    return color, normal, arm


def leaf_sprites(random, count):
    sprites = []
    for _ in range(count):
        length, width = random.uniform(11, 17), random.uniform(6.0, 9.0)
        angle = random.uniform(0, 2 * np.pi)
        reach = int(np.ceil(length)) + 2
        y, x = np.mgrid[-reach:reach + 1, -reach:reach + 1].astype(np.float32)
        along = x * np.cos(angle) + y * np.sin(angle)
        across = -x * np.sin(angle) + y * np.cos(angle)
        taper = 1 + 0.22 * along / length
        inside = 1 - np.sqrt((along / length) ** 2 + (across / (width * taper)) ** 2)
        alpha = np.clip(inside * 7, 0, 1)
        rib = np.exp(-(across / 0.9) ** 2)
        side = np.tanh(across / 1.6)
        fold = random.uniform(0.18, 0.42)
        pitch = random.normal(0, 0.3)
        slope_along, slope_across = pitch - 0.35 * along / length, -side * fold
        nx = -(slope_along * np.cos(angle) - slope_across * np.sin(angle))
        ny = (slope_along * np.sin(angle) + slope_across * np.cos(angle))
        sprites.append((reach, alpha, rib, nx, ny, inside))
    return sprites


def hedge_box():
    random = rng(97)
    relief = normalized(spectral(SIDE, 98, 3, 22, 1.2))
    count = 62000
    position = random.uniform(0, SIDE, (count, 2)).astype(int)
    depth = random.uniform(0, 1, count) ** 0.8 * 0.55 + relief[position[:, 0], position[:, 1]] * 0.45
    order = np.argsort(depth)
    sprites = leaf_sprites(random, 260)
    pad = 2 * max(sprite[0] for sprite in sprites) + 2
    full = SIDE + 2 * pad
    state = np.zeros((full, full, 7), np.float32)
    state[..., 0], state[..., 4] = 0.0, 0.0
    choice = random.integers(0, len(sprites), count)
    young = random.uniform(0, 1, count) ** 5
    bright = random.uniform(0.7, 1.3, count)
    for item in order:
        reach, alpha, rib, nx, ny, inside = sprites[choice[item]]
        cy, cx = position[item]
        packed = np.dstack([np.full_like(alpha, depth[item]), nx, ny, rib, np.full_like(alpha, young[item]), np.full_like(alpha, bright[item]), np.clip(inside, 0, 1)])
        for oy in ((0, SIDE) if cy < reach else (0, -SIDE) if cy >= SIDE - reach else (0,)):
            for ox in ((0, SIDE) if cx < reach else (0, -SIDE) if cx >= SIDE - reach else (0,)):
                y, x = cy + oy + pad, cx + ox + pad
                if y - reach < 0 or x - reach < 0 or y + reach + 1 > full or x + reach + 1 > full:
                    continue
                window = np.s_[y - reach:y + reach + 1, x - reach:x + reach + 1]
                state[window] += (packed - state[window]) * alpha[..., None]
    state = state[pad:-pad, pad:-pad]
    level_map, nx, ny, rib, fresh_leaf, brightness, _ = (state[..., i] for i in range(7))
    shade = smoothstep(0.12, 0.85, level_map)
    local = np.clip(0.5 + (level_map - blur(level_map, 9)) * 2.4, 0, 1)
    ao = np.clip((0.25 + 0.75 * shade) * (0.45 + 0.55 * local), 0.05, 1)
    mature = np.array([0.036, 0.075, 0.018], np.float32)
    tender = np.array([0.16, 0.235, 0.045], np.float32)
    color = mix(mature, tender, np.clip(fresh_leaf * 0.9 + 0.08 * shade, 0, 1)[..., None])
    color = mix(color, np.array([0.12, 0.17, 0.05], np.float32), (rib * 0.45)[..., None])
    color = color * brightness[..., None] * (0.3 + 0.7 * ao[..., None])
    return color, pack_normal(nx, ny), np.dstack([ao, np.clip(0.42 + 0.35 * (1 - shade), 0, 1), np.zeros_like(ao)])


GENERATORS = {
    'granite_slabs': granite_slabs,
    'granite_flamed': granite_flamed,
    'mosaic_wave': mosaic_wave,
    'snow_soft': snow_soft,
    'ice_rink': ice_rink,
    'road_snow': road_snow,
    'log_cabin': log_cabin,
    'timber': timber,
    'straw_thatch': straw_thatch,
    'striped_planks': striped_planks,
    'hedge_box': hedge_box,
}


HELPERS = {
    'granite_slabs': (crystals, grey),
    'granite_flamed': (crystals, grey),
    'mosaic_wave': (mosaic_points, wave_line, perlin_rows),
    'snow_soft': (calmest,),
    'ice_rink': (strokes,),
    'road_snow': (snow_soft, calmest),
    'timber': (quilt,),
    'straw_thatch': (quilt,),
    'hedge_box': (leaf_sprites,),
}


def stamp_of(name):
    return digest(name, *[inspect.getsource(part) for part in (GENERATORS[name], *HELPERS.get(name, ()))])


def build(name):
    folder = os.path.join(SOURCE, name)
    target = os.path.join(folder, 'color.jpg')
    stamp = stamp_of(name)
    if fresh(target, stamp):
        return name, False
    write(folder, *GENERATORS[name]())
    remember(target, stamp)
    return name, True


def run(names=None):
    chosen = [name for name in GENERATORS if not names or name in names]
    done = [name for name, changed in pool(build, chosen, 3) if changed]
    print(f'generated {len(done)}: {" ".join(done)}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1:])
