import json
import os

from textures_common import SOURCE, TABLE

TEXTURED = {
    'granite_black': dict(tex='granite_slabs', size=3, surface='stone'),
    'granite_rough': dict(tex='granite_flamed', size=1.5, surface='stone'),
    'concrete_light': dict(tex='concrete_wall_008', size=2.71, surface='stone'),
    'concrete_dark': dict(tex='concrete_wall_008', size=2.71, tint='#6b6b6d', surface='stone'),
    'concrete_panels': dict(tex='concrete_panels', size=8, tint='#a3a3a5', surface='stone'),
    'concrete_floor': dict(tex='concrete_floor_worn_001', size=3, surface='stone'),
    'asphalt': dict(tex='asphalt_04', size=4, surface='asphalt'),
    'asphalt_snow': dict(tex='road_snow', size=4, surface='snow'),
    'cobble': dict(tex='cobblestone_floor_08', size=2, surface='stone'),
    'cobble_snow': dict(tex='cobblestone_floor_08', size=2, snow=0.45, surface='snow'),
    'snow_fresh': dict(tex='snow_soft', size=3, surface='snow'),
    'snow_packed': dict(tex='snow_01', size=2.5, surface='snow'),
    'ice': dict(tex='ice_rink', size=5, surface='ice'),
    'log_wall': dict(tex='log_cabin', size=2, surface='wood'),
    'planks_dark': dict(tex='dark_wooden_planks', size=2, surface='wood'),
    'planks_weathered': dict(tex='old_planks_02', size=2, surface='wood'),
    'planks_brown': dict(tex='wood_planks', size=1.5, surface='wood'),
    'planks_deck': dict(tex='plank_flooring_03', size=2.25, surface='wood'),
    'wood_plain': dict(tex='timber', size=1, surface='wood'),
    'bark': dict(tex='pine_bark', size=2, surface='wood'),
    'bamboo': dict(tex='bamboo_wall', size=2, surface='wood'),
    'thatch': dict(tex='straw_thatch', size=2, surface='grass'),
    'roof_shingles': dict(tex='roof_slates_02', size=3, surface='stone'),
    'roof_planks': dict(tex='roof_planks', size=1.5, surface='wood'),
    'roof_clay': dict(tex='clay_roof_tiles_02', size=2.5, surface='stone'),
    'stone_wall': dict(tex='broken_wall', size=3, surface='stone'),
    'stone_blocks': dict(tex='stone_wall_05', size=2.06, surface='stone'),
    'brick_red': dict(tex='brick_wall_006', size=3, surface='stone'),
    'rock_cliff': dict(tex='marble_cliff_06', size=8, surface='stone'),
    'rock_moss': dict(tex='mossy_rock', size=3, surface='stone'),
    'plaster_white': dict(tex='white_stucco', size=2, surface='stone'),
    'plaster_warm': dict(tex='plastered_wall', size=2, surface='stone'),
    'terracotta': dict(tex='terracotta_floor_tiles', size=2.08, surface='stone'),
    'mosaic_wave': dict(tex='mosaic_wave', size=6, surface='stone'),
    'sand_dry': dict(tex='sandy_gravel', size=2.1, surface='sand'),
    'sand_wet': dict(tex='damp_beach_sand', size=2, surface='wetsand'),
    'dirt': dict(tex='rocky_trail', size=2, surface='dirt'),
    'mud': dict(tex='brown_mud_02', size=1.3, rough=0.7, surface='mud'),
    'gravel': dict(tex='gravel_floor_02', size=2, surface='dirt'),
    'pebbles': dict(tex='ganges_river_pebbles', size=2.16, surface='dirt'),
    'hedge': dict(tex='hedge_box', size=2, surface='grass'),
    'metal_plate': dict(tex='metal_plate', size=0.5, metal=1, surface='metal'),
    'metal_corrugated': dict(tex='corrugated_iron_02', size=2.7, metal=1, surface='metal'),
    'metal_shutter': dict(tex='painted_metal_shutter', size=2, metal=0, surface='metal'),
    'metal_rust': dict(tex='rust_coarse_01', size=2.2, metal=0, surface='metal'),
    'canvas': dict(tex='rough_linen', size=0.27, tint='#e6dcc6', surface='grass'),
    'knit': dict(tex='knitted_fleece', size=0.27, tint='#8b7a68', surface='grass'),
    'cloth_red': dict(tex='rough_linen', size=0.27, tint='#b0201f', surface='grass'),
    'cloth_green': dict(tex='rough_linen', size=0.27, tint='#1d5a37', surface='grass'),
    'cloth_blue': dict(tex='rough_linen', size=0.27, tint='#2b6ea8', surface='grass'),
    'cloth_white': dict(tex='rough_linen', size=0.27, surface='grass'),
    'cloth_black': dict(tex='rough_linen', size=0.27, tint='#1f1f20', surface='grass'),
    'planks_white': dict(tex='white_planks_clean', size=1.8, surface='wood'),
    'planks_red': dict(tex='white_planks_clean', size=1.8, tint='#c02a24', surface='wood'),
    'planks_green': dict(tex='white_planks_clean', size=1.8, tint='#2a6a48', surface='wood'),
    'planks_blue': dict(tex='white_planks_clean', size=1.8, tint='#3f86b5', surface='wood'),
    'planks_yellow': dict(tex='white_planks_clean', size=1.8, tint='#eab33c', surface='wood'),
    'planks_striped': dict(tex='striped_planks', size=1.72, surface='wood'),
}
FALLBACK = {
    'granite_slabs': dict(tex='granite_tile_04', size=2, tint='#2a2a2c', rough=0.35),
    'granite_flamed': dict(tex='granite_wall', size=1.9, tint='#4a4a4c'),
    'road_snow': dict(tex='asphalt_snow', size=2),
    'snow_soft': dict(tex='snow_02', size=2),
    'ice_rink': dict(tex='snow_02', size=6, tint='#b9d3dd', rough=0.12),
    'log_cabin': dict(tex='wood_trunk_wall', size=1.25),
    'timber': dict(tex='rough_wood', size=0.5),
    'straw_thatch': dict(tex='reed_roof_03', size=2.5),
}

MINE = ('tex', 'size', 'tint', 'rough', 'metal', 'snow', 'surface')
ORDER = ('kind', 'tex', 'color', 'size', 'tint', 'rough', 'metal', 'emissive', 'power', 'lit', 'opacity', 'snow', 'shine', 'surface')


def ready(name):
    return os.path.exists(os.path.join(SOURCE, name, 'color.jpg'))


def resolve(spec):
    if ready(spec['tex']):
        return spec
    if spec['tex'] in FALLBACK:
        return {**{k: v for k, v in spec.items() if k not in ('tint', 'rough')}, **FALLBACK[spec['tex']]}
    return None


def merged(name, current):
    if name not in TEXTURED:
        return current.get(name)
    spec = resolve(TEXTURED[name])
    return {**{key: value for key, value in current.get(name, {}).items() if key not in MINE}, **spec} if spec else current.get(name)


def run():
    with open(TABLE, encoding='utf8') as source:
        before = source.read()
    current = json.loads(before)
    names = list(current) + [name for name in TEXTURED if name not in current]
    rows = {name: row for name in names if (row := merged(name, current))}
    lines = []
    for name, spec in rows.items():
        keys = sorted(spec, key=lambda key: ORDER.index(key) if key in ORDER else len(ORDER))
        lines.append(f'  {json.dumps(name)}: {{ ' + ', '.join(f'{json.dumps(key)}: {json.dumps(spec[key])}' for key in keys) + ' }')
    text = '{\n' + ',\n'.join(lines) + '\n}\n'
    json.loads(text)
    if text != before:
        partial = f'{TABLE}.part'
        with open(partial, 'w', encoding='utf8', newline='\n') as out:
            out.write(text)
        os.replace(partial, TABLE)
    waiting = [name for name, spec in TEXTURED.items() if not ready(spec['tex'])]
    print(f'{sum("tex" in spec for spec in rows.values())} textured, {sum("tex" not in spec for spec in rows.values())} plain, waiting for {waiting}')


if __name__ == '__main__':
    run()
