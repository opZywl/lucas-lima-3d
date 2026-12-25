import os
import sys

import cv2
import numpy as np

from textures_common import CACHE, ROOT, SOURCE, api, download, load, pool, save, table

THUMB = 'https://cdn.polyhaven.com/asset_img/thumbs/{}.png?width=256&height=256'


def label(tile, lines):
    for index, text in enumerate(lines):
        y = 16 + index * 16
        cv2.putText(tile, text, (6, y), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 0, 0), 3, cv2.LINE_AA)
        cv2.putText(tile, text, (6, y), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
    return tile


def grid(tiles, columns):
    height, width = tiles[0].shape[:2]
    rows = -(-len(tiles) // columns)
    sheet = np.full((rows * (height + 4), columns * (width + 4), 3), 24, np.uint8)
    for index, tile in enumerate(tiles):
        y, x = divmod(index, columns)
        sheet[y * (height + 4):y * (height + 4) + height, x * (width + 4):x * (width + 4) + width] = tile
    return sheet


def dimensions(name):
    size = api(f'/info/{name}').get('dimensions') or [0, 0]
    return size[0] / 1000


def thumb(name):
    path = os.path.join(CACHE, 'thumbs', f'{name}.png')
    try:
        download(THUMB.format(name), path)
        image = load(path)[..., :3]
    except Exception:
        image = np.zeros((256, 256, 3), np.uint8)
    canvas = np.full((256, 256, 3), 40, np.uint8)
    image = image[:256, :256]
    canvas[:image.shape[0], :image.shape[1]] = image
    return canvas.copy()


def candidates(words, output, columns=9, limit=63):
    assets = api('/assets?t=textures')
    found = []
    for name, info in assets.items():
        bag = ' '.join([name, info.get('name', ''), *info.get('categories', []), *info.get('tags', [])]).lower()
        if name not in words and any(all(part in bag for part in word.split('+')) for word in words if word not in assets):
            found.append(name)
    found = ([word for word in words if word in assets] + found)[:limit]
    tiles = pool(thumb, found, 10, threads=True)
    tiles = [label(tile, [name, f"{(assets[name].get('dimensions') or [0])[0] / 1000:.1f} m"]) for tile, name in zip(tiles, found)]
    save(output, grid(tiles, columns), 88)
    print(len(found), output)


def flat(name):
    from textures_fetch import COLOR, pick, url
    local = os.path.join(SOURCE, name, 'color.jpg')
    if os.path.exists(local):
        return load(local)
    path = os.path.join(CACHE, 'flat', f'{name}.jpg')
    download(url(pick(api(f'/files/{name}'), COLOR), '1k'), path)
    return load(path)


def window(name, metres=4.0, side=340):
    size = dimensions(name) or metres
    pixels = max(8, round(side * size / metres))
    image = cv2.resize(flat(name), (pixels, pixels), interpolation=cv2.INTER_AREA)
    repeat = -(-side // pixels)
    return label(np.ascontiguousarray(np.tile(image, (repeat, repeat, 1))[:side, :side]), [name, f'{size:.2f} m'])


def windows(names, output, metres=4.0, columns=7):
    tiles = pool(lambda name: window(name, metres), names, 8, threads=True)
    save(output, grid(tiles, columns), 90)
    print(len(tiles), output)


def lit(color, normal, arm, elevation=32, azimuth=135):
    from textures_common import to_linear, to_srgb
    from textures_field import decode_normal
    albedo = to_linear(color.astype(np.float32) / 255)
    n = decode_normal(normal)
    rough = arm[..., 1].astype(np.float32) / 255
    metal = (arm[..., 2].astype(np.float32) / 255)[..., None]
    ao = (arm[..., 0].astype(np.float32) / 255)[..., None]
    e, a = np.radians(elevation), np.radians(azimuth)
    light = np.array([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], np.float32)
    view = np.array([0, -0.5, 0.866], np.float32)
    half = (light + view) / np.linalg.norm(light + view)
    nl = np.clip(n @ light, 0, 1)
    nh = np.clip(n @ half, 0, 1)
    alpha = np.maximum(rough, 0.05) ** 2
    d = alpha ** 2 / (np.pi * (nh ** 2 * (alpha ** 2 - 1) + 1) ** 2)
    specular = 0.04 * (1 - metal) + albedo * metal
    shade = albedo * (1 - metal) * (nl[..., None] * 2.6 + ao * 0.75) + specular * (d * nl)[..., None] * 0.9 + specular * ao * 0.6
    shade = shade * 0.24 / np.percentile(shade.mean(-1), 60)
    return np.clip(to_srgb(shade / (1 + shade * 0.25)) * 255, 0, 255).astype(np.uint8)


def look(names, output, side=620, crop=620, at=0.3):
    tiles = []
    for name in names:
        color, normal, arm = (load(os.path.join(SOURCE, name, f'{part}.jpg')) for part in ('color', 'normal', 'arm'))
        start = int(color.shape[0] * at)
        window = np.s_[start:start + crop, start:start + crop]
        double = np.tile(cv2.resize(color, (side // 2, side // 2), interpolation=cv2.INTER_AREA), (2, 2, 1))
        pieces = [label(np.ascontiguousarray(double), [name]), color[window], lit(color[window], normal[window], arm[window]), normal[window]]
        tiles += [np.ascontiguousarray(cv2.resize(piece, (side, side))) for piece in pieces]
    save(output, grid(tiles, 4), 90)
    print(output)


def current(output, columns=8, side=300, tiled=2):
    tiles = []
    for name, spec in table().items():
        path = os.path.join(SOURCE, spec.get('tex', '-'), 'color.jpg')
        if not os.path.exists(path):
            continue
        image = cv2.resize(load(path), (side // tiled, side // tiled), interpolation=cv2.INTER_AREA)
        image = np.tile(image, (tiled, tiled, 1))
        tiles.append(label(np.ascontiguousarray(image), [name, spec['tex'], f"{dimensions(spec['tex']):.2f} m, table {spec.get('size')}"]))
    save(output, grid(tiles, columns), 88)
    print(len(tiles), output)


if __name__ == '__main__':
    target = os.path.join(ROOT, 'notes', 'tex')
    if sys.argv[1] == 'current':
        current(os.path.join(target, 'current.jpg'))
    elif sys.argv[1] == 'flat':
        windows(sys.argv[4:], os.path.join(target, f'{sys.argv[2]}.jpg'), float(sys.argv[3]))
    elif sys.argv[1] == 'look':
        look(sys.argv[3:], os.path.join(target, f'{sys.argv[2]}.jpg'))
    else:
        candidates(sys.argv[2:], os.path.join(target, f'{sys.argv[1]}.jpg'))
