import json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vegetation_mesh import write_glb
from vegetation_plants import Araucaria, Banana, Birch, Bush, Fir, Flowers, Fountain, Leafy, Palm, Reed, blade, sword
from vegetation_shapes import ROOT, draw

TABLE = os.path.join(ROOT, 'shared', 'vegetation.json')
RAW = os.path.join(ROOT, 'blender', 'out', 'vegetation.glb')
ROUND = ('clump_a', 'clump_b', 'clump_c')
SPECIES = {
    'fir_a': (('Tall fir', 'Pinheiro alto'), 'tree', Fir(11, 14.6, 3.3, 7, 1.2, 12, 0.26)),
    'fir_b': (('Slender fir', 'Pinheiro esguio'), 'tree', Fir(27, 15.6, 2.8, 8, 1.7, 11, 0.24, 0.4, 0.84)),
    'fir_c': (('Young fir', 'Pinheiro jovem'), 'tree', Fir(43, 10.4, 2.8, 6, 0.8, 11, 0.2)),
    'fir_small': (('Fir sapling', 'Muda de pinheiro'), 'tree', Fir(58, 4.9, 1.65, 4, 0.34, 9, 0.11, 0.1)),
    'araucaria_a': (('Araucaria', 'Araucária'), 'tree', Araucaria(61, 17.4, 5.2, ((0.8, 7, 1.0), (0.885, 6, 0.66)), 0.46, 1.42)),
    'araucaria_b': (('Young araucaria', 'Araucária jovem'), 'tree', Araucaria(77, 16.0, 4.2, ((0.56, 6, 1.0), (0.7, 5, 0.84), (0.83, 5, 0.6)), 0.38, 1.12)),
    'leafy_a': (('Highland laurel', 'Canela da serra'), 'tree', Leafy(81, 9.9, 3.9, 3.0, 6, ROUND, thick=0.4)),
    'leafy_b': (('Highland jacaranda', 'Jacarandá da serra'), 'tree', Leafy(97, 11.0, 5.1, 4.8, 8, ROUND, thick=0.44, flat=0.7, swell=0.42, size=1.0, droop=0.02)),
    'ipe_white': (('White ipe', 'Ipê-branco'), 'tree', Leafy(113, 6.9, 3.1, 2.3, 6, ('clump_a', 'clump_b', 'bloom'), thick=0.28, extra=('bloom', 9, 0.95, 'bloom'))),
    'birch_bare': (('Winter birch', 'Bétula no inverno'), 'tree', Birch(131, 11.8, 2.5)),
    'palm_a': (('Coconut palm', 'Coqueiro'), 'tree', Palm(141, 8.6, 2.1, 15, 4.7)),
    'palm_b': (('Tall coconut palm', 'Coqueiro alto'), 'tree', Palm(157, 10.6, 1.2, 16, 4.8, 0.2)),
    'palm_c': (('Leaning palm', 'Coqueiro inclinado'), 'tree', Palm(173, 6.9, 3.2, 14, 4.4, 0.62)),
    'bush_a': (('Shrub', 'Arbusto'), 'bush', Bush(181, ((0, 0.5, 0, 0.72), (0.62, 0.3, 0.22, 0.52), (-0.5, 0.34, 0.36, 0.55), (-0.1, 0.28, -0.56, 0.48)), ROUND)),
    'bush_b': (('Willow shrub', 'Arbusto de folha fina'), 'bush', Fountain(193, 'long', 15, 1.5, 1.6, (1.42, 0.36), 0.55, 0.12, core=(0.42, 0.5, 0.42))),
    'bush_flower': (('Flowering shrub', 'Arbusto florido'), 'bush', Bush(211, ((0, 0.42, 0, 0.62), (0.5, 0.28, -0.26, 0.46), (-0.44, 0.3, 0.3, 0.5)), ('clump_a', 'clump_c'), 26, 1.05, ('bloom', 7, 0.92, 'bloom'))),
    'banana_plant': (('Banana plant', 'Bananeira'), 'bush', Banana(223, 'banana', 9, 2, 1)),
    'agave': (('Agave', 'Agave'), 'bush', Fountain(227, 'solid', 17, 1.12, 0.27, (1.42, 0.3), 0.3, 0.6, (4, 2), 0.65, None, 'leaf', sword, 0.5, 0.1, (0.5, 1.0), (3, 3))),
    'fern': (('Fern', 'Samambaia'), 'plant', Fountain(229, 'fern', 11, 1.0, 0.42, (1.3, 0.62), 1.2, 0.3, (4, 2), 0.6)),
    'reed': (('Reed', 'Junco'), 'plant', Reed(233, 'solid', 11, 1.75, 0.085, (1.5, 1.18), 0.5, 0.3, (3, 1), 0.5, shape=blade, spread=0.24, cols=(2, 2))),
    'beach_grass': (('Beach grass', 'Capim de praia'), 'plant', Fountain(239, 'solid', 13, 0.78, 0.07, (1.45, 0.7), 1.0, 0.3, (3, 1), 0.5, shape=blade, spread=0.16, cols=(2, 2))),
    'grass_tuft': (('Grass tuft', 'Touceira de capim'), 'plant', Fountain(241, 'solid', 10, 0.38, 0.055, (1.45, 0.75), 0.8, 0.3, (2, 1), 0.5, shape=blade, spread=0.16, cols=(2, 2))),
    'flower_white': (('White daisies', 'Margaridas'), 'plant', Flowers(251, 'white')),
    'flower_yellow': (('Yellow flowers', 'Flores amarelas'), 'plant', Flowers(257, 'yellow', 6, 0.3, 0.19)),
    'flower_pink': (('Pink flowers', 'Flores rosadas'), 'plant', Flowers(263, 'pink', 5, 0.36, 0.22))
}
LOD = {'tree': (30, 88), 'bush': (24, 120), 'plant': (14, 70)}


def build():
    meshes, table = {}, {}
    for name, (words, kind, model) in SPECIES.items():
        levels = [model.build(lod) for lod in range(3 if kind == 'tree' else 2)]
        everything = np.concatenate(levels[0].P)
        height = round(float(everything[:, 1].max()), 2)
        parts = [one.finish(height, 1.8 if kind == 'tree' else 1.3) for one in levels]
        for lod, part in enumerate(parts):
            meshes[f'{name}_{lod}'] = part
        high = everything[everything[:, 1] > height * 0.3]
        near, far = LOD[kind]
        factor = max(0.4, min(1.5, height / 11)) if kind == 'tree' else max(0.6, min(1.6, height / 1.3))
        table[name] = {
            'name': dict(zip(('en', 'pt'), words)),
            'kind': kind,
            'height': height,
            'crownRadius': round(float(np.percentile(np.hypot(high[:, 0], high[:, 2]), 97)), 2),
            'trunkRadius': round(getattr(model, 'thick', 0) or (0.2 if name.startswith('birch') else 0), 3),
            'box': [[round(float(v), 3) for v in everything.min(0)], [round(float(v), 3) for v in everything.max(0)]],
            'lod': {'near': round(near * factor, 1), 'far': round(far * factor, 1), 'triangles': [one.triangles for one in levels]}
        }
        print(f"{name:14} {height:5} m copa {table[name]['crownRadius']:4} triangulos {table[name]['lod']['triangles']}", flush=True)
    write_glb(RAW, meshes)
    subprocess.run(['node', 'tools/pack.mjs', RAW, 'public/assets/vegetation/plants.glb'], cwd=ROOT, check=True)
    json.dump({'species': table}, open(TABLE, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    if 'folhas' in sys.argv:
        draw()
    build()
