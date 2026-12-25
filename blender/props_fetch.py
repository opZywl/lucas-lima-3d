import concurrent.futures as futures
import json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, 'assets-src', 'props')
API = 'https://api.polyhaven.com'

MODELS = {
    '2k': [
        'wooden_crate_01', 'wooden_crate_02', 'Barrel_01', 'barrel_03', 'concrete_road_barrier_02', 'metal_trash_can', 'street_lamp_01',
        'modular_street_seating', 'painted_wooden_bench', 'planter_box_01', 'planter_box_02', 'fire_hydrant', 'outdoor_table_chair_set_01', 'CoffeeCart_01',
        'wine_barrel_01', 'wooden_lantern_01', 'stone_fire_pit', 'wicker_basket_01', 'lifebuoy', 'ocean_buoy', 'life_jacket', 'wooden_barrels_01',
        'treasure_chest', 'football', 'dirty_football', 'fishermans_hat', 'boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_03',
        'namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_moss_set_01', 'tree_stump_01', 'tree_stump_02', 'dead_tree_trunk', 'dead_tree_trunk_02',
        'dry_branches_medium_01', 'wooden_picnic_table', 'wooden_axe', 'wooden_axe_02', 'old_tyre', 'Camera_01', 'standing_chalkboard_01', 'Lantern_01'
    ]
}

TEXTURES = [
    'rough_linen', 'cotton_jersey', 'knitted_fleece', 'terry_cloth', 'crepe_satin', 'velour_velvet', 'hessian_230', 'waffle_pique_cotton', 'stretch_poplin',
    'brown_leather', 'wool_boucle', 'caban', 'rough_wood', 'oak_veneer_01', 'weathered_planks', 'brown_planks_05', 'coated_pine', 'stained_pine', 'kitchen_wood',
    'plywood', 'wood_table_worn', 'dark_wood', 'black_painted_planks', 'granite_tile_02', 'granite_tile_03', 'granite_tile_04', 'marble_01', 'snow_02', 'snow_03',
    'snow_field_aerial', 'damp_sand', 'dense_sand', 'coast_sand_01', 'reed_roof_03', 'riet_01', 'pine_bark', 'bark_willow', 'palm_tree_bark', 'blue_metal_plate',
    'green_metal_rust', 'rusty_metal_02', 'metal_plate', 'concrete_wall_008', 'brushed_concrete_03', 'rubber_tiles', 'wood_peeling_paint_weathered', 'worn_corrugated_iron'
]

HDRIS = ['studio_small_08', 'kloofendal_48d_partly_cloudy_puresky', 'christmas_photo_studio_04']


def request(url):
    return urllib.request.Request(url, headers={'User-Agent': 'props-fetch/1.0'})


def read(url, tries=4):
    for i in range(tries):
        try:
            return urllib.request.urlopen(request(url), timeout=60).read()
        except Exception as error:
            if i == tries - 1:
                raise error
            time.sleep(1.5 * (i + 1))


def info(name):
    path = os.path.join(BASE, 'api', f'{name}.json')
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(read(f'{API}/files/{name}'))
    return json.load(open(path, encoding='utf8'))


def save(url, path, size=None):
    if os.path.exists(path) and (size is None or os.path.getsize(path) == size):
        return 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = read(url)
    open(path, 'wb').write(data)
    return len(data)


def model_jobs(name, res):
    files = info(name)['gltf']
    entry = files.get(res) or files['1k']
    entry = entry['gltf']
    folder = os.path.join(BASE, 'ph', name)
    jobs = [(entry['url'], os.path.join(folder, f'{name}.gltf'), entry['size'])]
    for rel, item in entry['include'].items():
        jobs.append((item['url'], os.path.join(folder, rel), item['size']))
    return jobs


def texture_jobs(name, res='1k'):
    files = info(name)
    folder = os.path.join(BASE, 'tex', name)
    jobs = []
    for key, out in (('Diffuse', 'color'), ('nor_gl', 'normal'), ('arm', 'arm'), ('Displacement', 'height')):
        item = files.get(key) or files.get(key.lower())
        if not item:
            continue
        pick = item[res].get('jpg') or item[res].get('png')
        jobs.append((pick['url'], os.path.join(folder, f'{out}.jpg'), pick['size']))
    return jobs


def hdri_jobs(name, res='1k'):
    pick = info(name)['hdri'][res]['hdr']
    return [(pick['url'], os.path.join(BASE, 'hdr', f'{name}.hdr'), pick['size'])]


def main():
    only = set(sys.argv[1:])
    wanted = [(model_jobs, n, r) for r, names in MODELS.items() for n in names] + [(texture_jobs, n, '1k') for n in TEXTURES] + [(hdri_jobs, n, '1k') for n in HDRIS]
    wanted = [w for w in wanted if not only or w[1] in only]
    jobs = []
    with futures.ThreadPoolExecutor(8) as pool:
        for spec, result in zip(wanted, pool.map(lambda w: attempt(*w), wanted)):
            if isinstance(result, Exception):
                print('sem', spec[1], repr(result)[:120])
            else:
                jobs += result
        total = sum(pool.map(lambda j: save(*j), jobs))
    print(f'{len(wanted)} itens, {len(jobs)} arquivos, baixados {total / 1e6:.1f} MB')


def attempt(make, name, res):
    try:
        return make(name, res)
    except Exception as error:
        return error


main()
