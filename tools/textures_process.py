import os
import shutil
import sys

import cv2
import numpy as np

from textures_common import SOURCE, digest, fresh, hex_linear, load, pool, quantize, remember, save, to_linear, to_srgb
from textures_field import blur, decode_normal, encode_normal, luminance, mix, pack_normal, slopes, smoothstep
from textures_recipes import RECIPES

RAW = os.path.join(SOURCE, '_raw')
MAPS = ('color.jpg', 'normal.jpg', 'arm.jpg')
SIDE = 2048


def read(folder):
    color, normal, arm = (load(os.path.join(folder, name)) for name in MAPS)
    return to_linear(color.astype(np.float32) / 255), decode_normal(normal), arm.astype(np.float32) / 255


def write(folder, color, normal, arm):
    save(os.path.join(folder, 'color.jpg'), quantize(to_srgb(np.clip(color, 0, 1))), 95)
    save(os.path.join(folder, 'normal.jpg'), encode_normal(normal), 96)
    save(os.path.join(folder, 'arm.jpg'), quantize(arm), 94)


def resize(image, side):
    if image.shape[0] == side and image.shape[1] == side:
        return image
    flag = cv2.INTER_AREA if image.shape[0] > side else cv2.INTER_CUBIC
    return cv2.resize(image, (side, side), interpolation=flag)


def flatten(color, sigma, strength):
    low = blur(color, sigma * color.shape[0])
    mean = color.reshape(-1, 3).mean(0)
    return color * (mean / np.maximum(low, mean * 0.12)) ** strength


def saturate(color, amount):
    grey = luminance(color)[..., None]
    return np.clip(grey + (color - grey) * amount, 0, None)


def toward(color, target, amount):
    goal = hex_linear(target)
    goal = goal / luminance(goal)
    mean = color.reshape(-1, 3).mean(0)
    mean = mean / luminance(mean)
    return color * (goal / mean) ** amount


def contrast(color, power):
    grey = np.maximum(luminance(color), 1e-4)
    mean = np.exp(np.log(grey).mean())
    return color * ((grey / mean) ** (power - 1))[..., None]


def level(color, target):
    scaled = color
    for _ in range(4):
        scaled = scaled * (target / luminance(scaled).mean())
        scaled = np.where(scaled > 0.8, 0.8 + 0.16 * np.tanh((scaled - 0.8) / 0.16), scaled)
    return scaled


def seam_path(cost):
    total = cost.copy()
    for row in range(1, len(total)):
        previous = total[row - 1]
        left = np.concatenate([[np.inf], previous[:-1]])
        right = np.concatenate([previous[1:], [np.inf]])
        total[row] += np.minimum(np.minimum(left, previous), right)
    path = np.zeros(len(total), int)
    path[-1] = int(np.argmin(total[-1]))
    for row in range(len(total) - 2, -1, -1):
        start = max(0, path[row + 1] - 1)
        path[row] = start + int(np.argmin(total[row, start:path[row + 1] + 2]))
    return path


def wrap_columns(stack, guide, overlap, feather):
    width = guide.shape[1]
    head, tail = guide[:, :overlap], guide[:, width - overlap:]
    cost = ((head - tail) ** 2).sum(-1)
    margin = np.abs(np.linspace(-1, 1, overlap)) ** 8 * cost.max()
    path = seam_path(cost + margin)
    axis = np.arange(overlap)[None]
    weight = np.clip((axis - path[:, None]) / feather + 0.5, 0, 1)[..., None].astype(np.float32)
    out = stack[:, :width - overlap].copy()
    out[:, :overlap] = stack[:, width - overlap:] * (1 - weight) + stack[:, :overlap] * weight
    return out


def tileable(stack, overlap=0.16, feather=6):
    guide = stack[..., :3]
    size = int(guide.shape[1] * overlap)
    stack = wrap_columns(stack, guide, size, feather)
    turned = np.swapaxes(stack, 0, 1)
    size = int(turned.shape[1] * overlap)
    return np.swapaxes(wrap_columns(turned, turned[..., :3], size, feather), 0, 1)


def quarter_turn(color, normal, arm, times):
    color, arm, normal = (np.rot90(image, times).copy() for image in (color, arm, normal))
    for _ in range(times % 4):
        normal = np.dstack([-normal[..., 1], normal[..., 0], normal[..., 2]])
    return color, normal, arm


def lifted(color, floor):
    grey = luminance(color)
    bottom = grey.mean() * floor
    raised = np.where(grey < bottom, bottom - (bottom - grey) * 0.12, grey)
    clean = color.reshape(-1, 3).mean(0) / grey.mean() * raised[..., None]
    return mix(color, clean, smoothstep(bottom * 1.05, bottom * 0.7, grey)[..., None])


def rough(arm, target, spread):
    channel = arm[..., 1]
    arm[..., 1] = np.clip(target + (channel - channel.mean()) * spread, 0.04, 1)
    return arm


def apply(recipe, color, normal, arm):
    if 'crop' in recipe:
        x0, y0, x1, y1 = recipe['crop']
        height, width = color.shape[:2]
        window = np.s_[int(y0 * height):int(y1 * height), int(x0 * width):int(x1 * width)]
        stack = tileable(np.dstack([color[window], normal[window], arm[window]]))
        color, normal, arm = stack[..., :3], stack[..., 3:6], stack[..., 6:9]
    if recipe.get('turn'):
        color, normal, arm = quarter_turn(color, normal, arm, recipe['turn'])
    color, normal, arm = (resize(image, SIDE) for image in (color, normal, arm))
    if 'flatten' in recipe:
        color = flatten(color, *recipe['flatten'])
    if 'saturation' in recipe:
        color = saturate(color, recipe['saturation'])
    if 'toward' in recipe:
        color = toward(color, *recipe['toward'])
    if 'contrast' in recipe:
        color = contrast(color, recipe['contrast'])
    if 'level' in recipe:
        color = level(color, recipe['level'])
    if 'lift' in recipe:
        color = lifted(color, recipe['lift'])
    sx, sy = slopes(normal)
    if 'calm' in recipe:
        sigma, strength = recipe['calm']
        sx, sy = (s - blur(s, sigma * SIDE) * strength for s in (sx, sy))
    normal = pack_normal(sx * recipe.get('bump', 1), sy * recipe.get('bump', 1))
    arm = arm.copy()
    if 'rough' in recipe:
        arm = rough(arm, *recipe['rough'])
    if 'metal' in recipe:
        arm[..., 2] = recipe['metal']
    return color, normal, np.clip(arm, 0, 1)


def process(name):
    folder = os.path.join(SOURCE, name)
    raw = os.path.join(RAW, name)
    if not os.path.exists(raw):
        staging = f'{raw}.{os.getpid()}'
        shutil.copytree(folder, staging)
        os.replace(staging, raw)
    stamp = digest(RECIPES[name], os.path.join(raw, 'color.jpg'), 'v1')
    target = os.path.join(folder, 'color.jpg')
    if fresh(target, stamp):
        return name, False
    write(folder, *apply(RECIPES[name], *read(raw)))
    remember(target, stamp)
    return name, True


def run(names=None):
    chosen = [name for name in RECIPES if not names or name in names]
    ready = [name for name in chosen if os.path.exists(os.path.join(RAW, name)) or os.path.exists(os.path.join(SOURCE, name, 'color.jpg'))]
    done = [name for name, changed in pool(process, ready, 4) if changed]
    print(f'processed {len(done)}: {" ".join(done)}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1:])
