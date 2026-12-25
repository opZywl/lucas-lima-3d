import os
import sys

import numpy as np

from textures_common import SOURCE, api, download, load, pool, save, tex_ids

GENERATED = {
    'granite_slabs': None,
    'granite_flamed': None,
    'mosaic_wave': None,
    'ice_rink': None,
    'hedge_box': None,
    'snow_soft': 'snow_02',
    'road_snow': 'asphalt_04',
    'log_cabin': 'wooden_rough_planks',
    'timber': 'rough_wood',
    'straw_thatch': 'reed_roof_04',
    'striped_planks': 'white_planks_clean',
}
COLOR = ('Diffuse', 'diffuse', 'Color', 'col', 'col_1', 'col1', 'coll1', 'diff', 'Diffuse_1', 'col_01')


def pick(files, names):
    for name in names:
        if name in files:
            return files[name]
    return None


def url(entry, size='2k'):
    sizes = [size, '4k', '1k'] if size == '2k' else [size, '2k', '1k']
    for candidate in sizes:
        for extension in ('jpg', 'png'):
            if candidate in entry and extension in entry[candidate]:
                return entry[candidate][extension]['url']
    raise KeyError(size)


def grab(entry, path):
    link = url(entry)
    if link.endswith('.jpg'):
        return download(link, path)
    if os.path.exists(path):
        return False
    raw = path + '.png'
    download(link, raw)
    save(path, load(raw), 96)
    os.remove(raw)
    return True


def assemble(files, folder):
    target = os.path.join(folder, 'arm.jpg')
    if os.path.exists(target):
        return
    channels = []
    for names, fallback in ((('AO', 'ao'), 255), (('Rough', 'rough'), 200), (('Metal', 'metal'), 0)):
        entry = pick(files, names)
        if entry:
            part = os.path.join(folder, f'_{names[0].lower()}.jpg')
            grab(entry, part)
            channels.append(load(part)[..., 0])
            os.remove(part)
        else:
            channels.append(fallback)
    shape = next(c.shape for c in channels if not isinstance(c, int))
    save(target, np.dstack([np.full(shape, c, np.uint8) if isinstance(c, int) else c for c in channels]), 95)


def fetch(name):
    folder = os.path.join(SOURCE, name)
    if all(os.path.exists(os.path.join(folder, f)) for f in ('color.jpg', 'normal.jpg', 'arm.jpg')):
        return name, 'cached'
    files = api(f'/files/{name}')
    color = pick(files, COLOR)
    if color is None:
        return name, f'no colour map: {sorted(files)}'
    grab(color, os.path.join(folder, 'color.jpg'))
    grab(files['nor_gl'], os.path.join(folder, 'normal.jpg'))
    if 'arm' in files:
        grab(files['arm'], os.path.join(folder, 'arm.jpg'))
    else:
        assemble(files, folder)
    return name, 'downloaded'


def run(names=None):
    names = sorted({GENERATED.get(name, name) for name in (names or tex_ids())} - {None})
    for name, state in pool(fetch, names, 8, threads=True):
        if state != 'cached':
            print(f'{name}: {state}', flush=True)
    print(f'{len(names)} texture sets in {SOURCE}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1:])
