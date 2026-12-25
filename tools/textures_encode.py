import os
import subprocess
import sys
import time

import cv2
import numpy as np

from textures_common import CACHE, PUBLIC, SOURCE, digest, fresh, load, pool, quantize, remember, save, tex_ids, to_linear, to_srgb
from textures_field import decode_normal, encode_normal

TARGET = os.path.join(PUBLIC, 'tex')
WORK = os.path.join(CACHE, 'png')
SMOOTH = dict(color=1024, quality=112, normal=512, slack=3.0, boost=1.0, arm=256, looseness=2.5)
CARVED = {**SMOOTH, 'quality': 118, 'slack': 3.2}
GRAINY = {**SMOOTH, 'quality': 84, 'normal': 256, 'slack': 1.0, 'boost': 1.2, 'arm': 128, 'looseness': 1.5}
SMALL = dict(color=512, quality=160, normal=256, slack=2.0, boost=1.0, arm=128, looseness=1.5)
CLASSES = (
    (CARVED, ('broken_wall', 'stone_wall_05', 'brick_wall_006', 'cobblestone_floor_08', 'roof_slates_02', 'clay_roof_tiles_02', 'straw_thatch', 'pine_bark', 'marble_cliff_06', 'bamboo_wall', 'old_planks_02')),
    (GRAINY, ('rocky_trail', 'ganges_river_pebbles', 'gravel_floor_02', 'brown_mud_02', 'snow_01', 'snow_soft', 'mossy_rock', 'sandy_gravel', 'damp_beach_sand', 'plastered_wall', 'white_stucco', 'concrete_wall_008', 'concrete_floor_worn_001', 'rust_coarse_01', 'hedge_box')),
    (SMALL, ('rough_linen', 'knitted_fleece', 'metal_plate')),
)
SPECIFIC = {
    'mosaic_wave': dict(color=2048, quality=116, normal=512, slack=1.5, boost=1.45, arm=256, looseness=1.5),
    'granite_slabs': dict(quality=170, arm=512, looseness=2.0),
    'granite_flamed': dict(quality=95, normal=256, slack=1.0, boost=1.3),
    'hedge_box': dict(quality=112),
    'plank_flooring_03': dict(quality=130),
    'asphalt_04': dict(quality=90, arm=128, slack=4.0),
    'road_snow': dict(slack=5.0),
}


def spec_of(name):
    base = next((kind for kind, names in CLASSES if name in names), SMOOTH)
    return {**base, **SPECIFIC.get(name, {})}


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


def widened(rough, normal, side):
    average = shrink(normal, side)
    length = np.clip(np.linalg.norm(average, axis=2), 1e-3, 0.99999)
    concentration = (3 * length - length ** 3) / (1 - length ** 2)
    return np.clip((np.clip(rough, 0, 1) ** 4 + 1 / concentration) ** 0.25, 0, 1)


def color_map(name, spec):
    image = to_linear(load(os.path.join(SOURCE, name, 'color.jpg')).astype(np.float32) / 255)
    file = os.path.join(WORK, f'{name}_c.png')
    save(file, quantize(to_srgb(shrink(image, spec['color']))))
    create([file], os.path.join(TARGET, f'{name}_c.ktx2'), ('etc1s', spec['quality']), True)


def normal_map(name, spec):
    image = shrink(decode_normal(load(os.path.join(SOURCE, name, 'normal.jpg'))), spec['normal'])
    image = np.dstack([image[..., :2] * spec['boost'], image[..., 2:]])
    file = os.path.join(WORK, f'{name}_n.png')
    save(file, encode_normal(image / np.linalg.norm(image, axis=2, keepdims=True)))
    create([file], os.path.join(TARGET, f'{name}_n.ktx2'), ('uastc', spec['slack']), False)


def arm_map(name, spec):
    arm = load(os.path.join(SOURCE, name, 'arm.jpg')).astype(np.float32) / 255
    if arm[..., 2].mean() < 0.03:
        arm[..., 2] = 0
    normal = decode_normal(load(os.path.join(SOURCE, name, 'normal.jpg')))
    files, side = [], spec['arm']
    while side >= 1:
        level = shrink(arm, side)
        level = level[..., None] if level.ndim == 2 else level
        level = level.copy()
        level[..., 1] = widened(level[..., 1], normal, side)
        file = os.path.join(WORK, f'{name}_a_{side}.png')
        save(file, quantize(level))
        files.append(file)
        side //= 2
    create(files, os.path.join(TARGET, f'{name}_a.ktx2'), ('uastc', spec['looseness']), False, levels=len(files))
    for file in files:
        os.remove(file)


BUILDERS = {'c': color_map, 'n': normal_map, 'a': arm_map}
SOURCES = {'c': ('color.jpg',), 'n': ('normal.jpg',), 'a': ('arm.jpg', 'normal.jpg')}
KEYS = {'c': ('color', 'quality'), 'n': ('normal', 'slack', 'boost'), 'a': ('arm', 'looseness')}


def encode(job):
    name, kind = job
    spec = spec_of(name)
    output = os.path.join(TARGET, f'{name}_{kind}.ktx2')
    stamp = digest('v2', kind, [spec[key] for key in KEYS[kind]], *[os.path.join(SOURCE, name, file) for file in SOURCES[kind]])
    if fresh(output, stamp):
        return name, kind, False
    BUILDERS[kind](name, spec)
    remember(output, stamp)
    return name, kind, True


def prune(names):
    keep = {f'{name}_{kind}.ktx2' for name in names for kind in 'cna'} | {'water_n.ktx2', 'foam.ktx2', 'noise.webp'}
    for file in os.listdir(TARGET):
        if file not in keep and file.endswith(('_c.ktx2', '_n.ktx2', '_a.ktx2')):
            os.remove(os.path.join(TARGET, file))
            print(f'removed {file}')


def report(names):
    rows = {name: [os.path.getsize(os.path.join(TARGET, f'{name}_{kind}.ktx2')) / 1024 if os.path.exists(os.path.join(TARGET, f'{name}_{kind}.ktx2')) else 0 for kind in 'cna'] for name in names}
    for name, sizes in sorted(rows.items(), key=lambda row: -sum(row[1])):
        print(f'{name:26s} c {sizes[0]:5.0f}  n {sizes[1]:5.0f}  a {sizes[2]:5.0f}  = {sum(sizes):5.0f} KB')
    total = sum(os.path.getsize(os.path.join(TARGET, file)) for file in os.listdir(TARGET)) / 1048576
    print(f'{len(rows)} sets, folder {total:.2f} MB')


def run(names=None):
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    chosen = names or tex_ids()
    done = [job for job in pool(encode, [(name, kind) for name in chosen for kind in 'cna'], 3) if job[2]]
    print(f'encoded {len(done)} files')
    if not names:
        prune(chosen)
    report(chosen)


if __name__ == '__main__':
    run(sys.argv[1:])
