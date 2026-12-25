import json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vegetation_build import RAW, SPECIES
from vegetation_mesh import write_glb
from vegetation_sprites import ROOT

SHARED = os.path.join(ROOT, 'shared', 'vegetation.json')
PUBLIC = os.path.join(ROOT, 'public', 'assets', 'vegetation')
NAMES = {
    'fir_a': ('Tall fir', 'Pinheiro alto'), 'fir_b': ('Slender fir', 'Pinheiro esguio'), 'fir_c': ('Young fir', 'Pinheiro jovem'), 'fir_small': ('Fir sapling', 'Muda de pinheiro'),
    'araucaria_a': ('Araucaria', 'Araucária'), 'araucaria_b': ('Young araucaria', 'Araucária jovem'), 'leafy_a': ('Highland laurel', 'Canela da serra'), 'leafy_b': ('Highland jacaranda', 'Jacarandá da serra'),
    'ipe_white': ('White ipe', 'Ipê-branco'), 'birch_bare': ('Winter birch', 'Bétula no inverno'), 'palm_a': ('Coconut palm', 'Coqueiro'), 'palm_b': ('Tall coconut palm', 'Coqueiro alto'), 'palm_c': ('Leaning coconut palm', 'Coqueiro inclinado'),
    'bush_a': ('Shrub', 'Arbusto'), 'bush_b': ('Willow shrub', 'Arbusto de folha fina'), 'bush_flower': ('Flowering shrub', 'Arbusto florido'), 'banana_plant': ('Banana plant', 'Bananeira'), 'agave': ('Agave', 'Agave'),
    'fern': ('Fern', 'Samambaia'), 'reed': ('Reed', 'Junco'), 'beach_grass': ('Beach grass', 'Capim de praia'), 'grass_tuft': ('Grass tuft', 'Touceira de capim'),
    'flower_white': ('White daisies', 'Margaridas'), 'flower_yellow': ('Yellow flowers', 'Flores amarelas'), 'flower_pink': ('Pink flowers', 'Flores rosadas')
}
LOD = {'tree': (30, 95), 'bush': (26, 120), 'plant': (16, 70)}


def read_glb(path):
    data = open(path, 'rb').read()
    n = int.from_bytes(data[12:16], 'little')
    doc = json.loads(data[20:20 + n])
    blob = data[28 + n:]
    kinds = {5126: np.float32, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32}
    width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def get(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        out = np.frombuffer(blob, kinds[a['componentType']], a['count'] * width[a['type']], v['byteOffset'])
        return out.reshape(-1, width[a['type']])

    out = {}
    for mesh in doc['meshes']:
        p = mesh['primitives'][0]
        t = p['attributes']
        out[mesh['name']] = (get(t['POSITION']), get(t['NORMAL']), get(t['TEXCOORD_0']), get(t['COLOR_0']), get(p['indices']).reshape(-1, 3))
    return out


def pack():
    meshes, table = {}, {}
    impostors = os.path.join(RAW, 'impostors.json')
    frames = json.load(open(impostors)) if os.path.exists(impostors) else {}
    for name, (group, kind, _) in SPECIES.items():
        info = json.load(open(os.path.join(RAW, name + '.json')))
        meshes.update(read_glb(os.path.join(RAW, name + '.glb')))
        reach = LOD[kind]
        factor = max(0.4, min(1.5, info['height'] / 11)) if kind == 'tree' else max(0.6, min(1.6, info['height'] / 1.3))
        table[name] = {
            'name': dict(zip(('en', 'pt'), NAMES[name])),
            'group': group,
            'kind': kind,
            'height': info['height'],
            'crownRadius': info['crown'],
            'trunkRadius': info['trunk'],
            'box': info['box'],
            'lod': {'near': round(reach[0] * factor, 1), 'far': round(reach[1] * factor, 1), 'triangles': info['triangles'], **({'impostor': frames[name]} if name in frames else {})}
        }
    raw = os.path.join(ROOT, 'blender', 'out', 'vegetation.glb')
    write_glb(raw, meshes)
    subprocess.run(['node', 'tools/pack.mjs', raw, 'public/assets/vegetation/plants.glb'], cwd=ROOT, check=True)
    json.dump({'atlas': {'groups': ['conifer', 'broadleaf', 'tropical'], **({'impostor': frames['atlas']} if 'atlas' in frames else {})}, 'species': table}, open(SHARED, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=2)
    total = sum(os.path.getsize(os.path.join(PUBLIC, f)) for f in os.listdir(PUBLIC))
    print(f'[total] public/assets/vegetation {total / 1e6:.2f} MB')


if __name__ == '__main__':
    pack()
