import os
import sys

import cv2
import numpy as np

from textures_common import ROOT, api, download, pool, quantize, save, to_srgb

STORE = os.path.join(ROOT, 'assets-src', 'sky')


def path_of(name, size):
    return os.path.join(STORE, f'{name}_{size}.hdr')


def grab(name, size='4k'):
    entry = api(f'/files/{name}')['hdri'][size]['hdr']
    path = path_of(name, size)
    download(entry['url'], path)
    return path


def radiance(name, size='4k'):
    image = cv2.imdecode(np.fromfile(grab(name, size), np.uint8), cv2.IMREAD_UNCHANGED)
    return image[..., ::-1].astype(np.float32)


def names(words, limit=40):
    found = []
    for name, info in api('/assets?t=hdris').items():
        bag = ' '.join([name, *info.get('categories', []), *info.get('tags', [])]).lower()
        if any(all(part in bag for part in word.split('+')) for word in words):
            found.append(name)
    return found[:limit]


def tile(name, width=620):
    try:
        image = radiance(name, '1k')
    except Exception as error:
        print(name, error)
        return None
    small = cv2.resize(image, (width, width // 2), interpolation=cv2.INTER_AREA)
    light = small @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    peak = np.unravel_index(np.argmax(image.sum(-1)), image.shape[:2])
    exposed = small * (0.32 / max(np.percentile(light[: width // 4], 60), 1e-6))
    picture = np.ascontiguousarray(quantize(to_srgb(exposed / (1 + exposed * 0.35))))
    elevation = 90 - (peak[0] + 0.5) / image.shape[0] * 180
    text = f'{name}  sun el {elevation:.0f}  max {image.max():.0f}  med {np.median(light):.3f}'
    cv2.putText(picture, text, (6, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 0, 0), 3, cv2.LINE_AA)
    cv2.putText(picture, text, (6, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
    return picture


def sheet(output, chosen, columns=3):
    tiles = [t for t in pool(tile, chosen, 6, threads=True) if t is not None]
    height, width = tiles[0].shape[:2]
    rows = -(-len(tiles) // columns)
    board = np.full((rows * (height + 4), columns * (width + 4), 3), 24, np.uint8)
    for index, picture in enumerate(tiles):
        y, x = divmod(index, columns)
        board[y * (height + 4):y * (height + 4) + height, x * (width + 4):x * (width + 4) + width] = picture
    save(output, board, 88)
    print(len(tiles), output)


if __name__ == '__main__':
    if sys.argv[1] == 'find':
        print(' '.join(names(sys.argv[2:], 200)))
    else:
        sheet(os.path.join(ROOT, 'notes', 'tex', f'{sys.argv[1]}.jpg'), sys.argv[2:])
