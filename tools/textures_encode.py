import os
import subprocess
import sys
import time

import cv2
import numpy as np

from textures_common import CACHE, PUBLIC, SOURCE, digest, fresh, load, pool, quantize, remember, save, tex_ids, to_linear, to_srgb

TARGET = os.path.join(PUBLIC, 'tex')
WORK = os.path.join(CACHE, 'png')
SIDE = 512
QUALITY = {
    **dict.fromkeys(('broken_wall', 'stone_wall_05', 'brick_wall_006', 'cobblestone_floor_08', 'roof_slates_02', 'clay_roof_tiles_02', 'straw_thatch', 'pine_bark', 'marble_cliff_06', 'bamboo_wall', 'old_planks_02'), 118),
    **dict.fromkeys(('rocky_trail', 'ganges_river_pebbles', 'gravel_floor_02', 'brown_mud_02', 'snow_01', 'snow_soft', 'mossy_rock', 'sandy_gravel', 'damp_beach_sand', 'plastered_wall', 'white_stucco', 'concrete_wall_008', 'concrete_floor_worn_001', 'rust_coarse_01'), 84),
    **dict.fromkeys(('rough_linen', 'knitted_fleece', 'metal_plate'), 160),
    'mosaic_wave': 116,
    'granite_slabs': 170,
    'granite_flamed': 95,
    'plank_flooring_03': 130,
    'asphalt_04': 90,
}
WIDE = {'mosaic_wave': 2048}


def create(images, output, codec, srgb, extra=(), layers=0, levels=0, alpha=False):
    channels = 'R8G8B8A8' if alpha else 'R8G8B8'
    command = ['ktx', 'create', '--format', f'{channels}_{"SRGB" if srgb else "UNORM"}', '--assign-tf', 'srgb' if srgb else 'linear', '--assign-primaries', 'bt709' if srgb else 'none', '--threads', '2']
    if codec[0] == 'etc1s':
        command += ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', str(codec[1])]
    else:
        command += ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', str(codec[1]), '--uastc-rdo-d', '8192', '--zstd', '19']
    command += ['--layers', str(layers)] if layers else []
    command += ['--levels', str(levels)] if levels else ['--generate-mipmap']
    os.makedirs(os.path.dirname(output), exist_ok=True)
    partial = f'{output}.{os.getpid()}.part'
    for attempt in range(4):
        result = subprocess.run([*command, *extra, *images, partial], capture_output=True, text=True)
        if not result.returncode:
            os.replace(partial, output)
            return
        time.sleep(4 * (attempt + 1))
    raise RuntimeError(f'{output}: exit {result.returncode} {result.stderr or result.stdout}')


def shrink(image, side):
    return image if image.shape[0] == side else cv2.resize(image, (side, side), interpolation=cv2.INTER_AREA)


def encode(name):
    side, quality = WIDE.get(name, SIDE), QUALITY.get(name, 112)
    source = os.path.join(SOURCE, name, 'color.jpg')
    output = os.path.join(TARGET, f'{name}_c.ktx2')
    stamp = digest('v3', side, quality, source)
    if fresh(output, stamp):
        return name, False
    image = to_linear(load(source).astype(np.float32) / 255)
    file = os.path.join(WORK, f'{name}_c.png')
    save(file, quantize(to_srgb(shrink(image, side))))
    create([file], output, ('etc1s', quality), True)
    remember(output, stamp)
    return name, True


def prune(names):
    keep = {f'{name}_c.ktx2' for name in names}
    for file in os.listdir(TARGET):
        if file.endswith('_c.ktx2') and file not in keep:
            os.remove(os.path.join(TARGET, file))
            print(f'removed {file}')


def report(names):
    rows = {name: os.path.getsize(os.path.join(TARGET, f'{name}_c.ktx2')) / 1024 for name in names if os.path.exists(os.path.join(TARGET, f'{name}_c.ktx2'))}
    for name, size in sorted(rows.items(), key=lambda row: -row[1]):
        print(f'{name:26s} {size:5.0f} KB')
    total = sum(os.path.getsize(os.path.join(TARGET, file)) for file in os.listdir(TARGET)) / 1048576
    print(f'{len(rows)} sets, folder {total:.2f} MB')


def run(names=None):
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    chosen = names or tex_ids()
    done = [name for name, changed in pool(encode, chosen, 3) if changed]
    print(f'encoded {len(done)} files')
    if not names:
        prune(chosen)
    report(chosen)


if __name__ == '__main__':
    run(sys.argv[1:])
