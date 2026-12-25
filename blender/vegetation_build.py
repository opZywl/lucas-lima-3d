import json, math, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vegetation_mesh import Shade, finish, write_glb
from vegetation_plants import Agave, Banana, Bush, Clump, Fern, Palm
from vegetation_sprites import ROOT, SRC
from vegetation_trees import Araucaria, Birch, Broadleaf, Fir

RAW = os.path.join(SRC, 'glb')
SPECIES = {
    'fir_a': ('conifer', 'tree', lambda: Fir(11, 14.2, 3.15, base=0.9, whorls=30)),
    'fir_b': ('conifer', 'tree', lambda: Fir(27, 15.2, 2.75, base=1.7, whorls=32, ragged=0.24, sag=1.25, shape=0.78, lean=0.35)),
    'fir_c': ('conifer', 'tree', lambda: Fir(43, 10.0, 2.65, base=0.5, whorls=23, ragged=0.12, sag=0.8, shape=0.92)),
    'fir_small': ('conifer', 'tree', lambda: Fir(58, 4.5, 1.5, base=0.18, whorls=14, thick=0.013, ragged=0.1, sag=0.5, shape=0.95, lean=0.08)),
    'araucaria_a': ('conifer', 'tree', lambda: Araucaria(61, 16.6, 5.7, crown=0.735, whorls=4, arms=7, mature=True)),
    'araucaria_b': ('conifer', 'tree', lambda: Araucaria(77, 14.2, 4.3, crown=0.54, whorls=5, arms=5, flat=0.75)),
    'leafy_a': ('broadleaf', 'tree', lambda: Broadleaf(81, 9.6, 3.9, 2.3, ('leafy_a1', 'leafy_a2', 'leafy_a3'), 'leafy', lumps=10, size=1.2, cards=78)),
    'leafy_b': ('broadleaf', 'tree', lambda: Broadleaf(97, 11.6, 5.0, 4.0, ('leafy_b1', 'leafy_b2', 'leafy_b3'), 'leafy', lumps=11, size=1.26, cards=86, lump=0.4, flat=0.66, thick=0.23, low=-0.12, limb=0.7)),
    'ipe_white': ('broadleaf', 'tree', lambda: Broadleaf(113, 6.7, 2.95, 1.75, ('ipe_1', 'ipe_2', 'ipe_3'), 'ipe', lumps=15, size=0.8, cards=36, lump=0.3, thick=0.155, limb=0.7, twigs=7, lean=0.35)),
    'birch_bare': ('broadleaf', 'tree', lambda: Birch(131, 11.4, 2.7)),
    'palm_a': ('tropical', 'tree', lambda: Palm(141, 8.6, 2.1)),
    'palm_b': ('tropical', 'tree', lambda: Palm(157, 10.6, 1.2, fronds=27, L=4.7, bend=0.2)),
    'palm_c': ('tropical', 'tree', lambda: Palm(173, 6.9, 3.2, fronds=23, L=4.2, bend=0.62, coconuts=6)),
    'bush_a': ('broadleaf', 'bush', lambda: Bush(181, ('bush_a1', 'bush_a2'), 1.3, 1.0, cards=44)),
    'bush_b': ('broadleaf', 'bush', lambda: Bush(193, ('bush_b',), 1.9, 1.15, cards=46, arch=0.8, width=0.95)),
    'bush_flower': ('broadleaf', 'bush', lambda: Bush(211, ('bush_flower1', 'bush_flower2'), 1.05, 0.9, cards=42, width=1.05)),
    'banana_plant': ('tropical', 'bush', lambda: Banana(223)),
    'agave': ('tropical', 'bush', lambda: Agave(227)),
    'fern': ('tropical', 'plant', lambda: Fern(229)),
    'reed': ('tropical', 'plant', lambda: Clump(233, ('reed',), 2.15, cards=7, spread=0.3, open_=0.2, droop=0.35)),
    'beach_grass': ('tropical', 'plant', lambda: Clump(239, ('beach_a', 'beach_b'), 0.8, cards=7, spread=0.14, open_=0.42, droop=0.55, segs=2)),
    'grass_tuft': ('tropical', 'plant', lambda: Clump(241, ('tuft_a', 'tuft_b'), 0.36, cards=5, spread=0.16, open_=0.35, droop=0.4, segs=2)),
    'flower_white': ('tropical', 'plant', lambda: Clump(251, ('flower_white',), 0.38, cards=5, spread=0.14, open_=0.3, droop=0.2, segs=2)),
    'flower_yellow': ('tropical', 'plant', lambda: Clump(257, ('flower_yellow',), 0.34, cards=5, spread=0.14, open_=0.3, droop=0.2, segs=2)),
    'flower_pink': ('tropical', 'plant', lambda: Clump(263, ('flower_pink',), 0.36, cards=5, spread=0.14, open_=0.3, droop=0.2, segs=2))
}


def crown_of(P, H):
    high = P[P[:, 1] > H * 0.3]
    return float(np.percentile(np.hypot(high[:, 0], high[:, 2]), 97)) if len(high) else 0.3


def build(name):
    group, kind, make = SPECIES[name]
    model = make()
    meshes, info = {}, {'group': group, 'kind': kind}
    shade = None
    tris = []
    for lod in (0, 1):
        plant = model.build(lod)
        if shade is None and kind != 'plant':
            shade = Shade(plant.leaf, cell=0.28 if kind == 'tree' else 0.12, cover=0.5 if name != 'birch_bare' else 0.08)
        top = max(float(np.concatenate(plant.leaf.P)[:, 1].max()), 0.1)
        parts = finish(plant, shade, top, model.normals) if kind == 'tree' else finish(plant, shade, top, model.normals, ao_floor=0.3, sway_power=1.3)
        if kind == 'plant':
            for P, N, UV, C, I in parts.values():
                C[:, 0] = np.clip(90 + 165 * np.clip(P[:, 1] / (top * 0.55), 0, 1), 0, 255).astype(np.uint8)
        for key, mesh in parts.items():
            meshes[f'{name}_{lod}_{key}'] = mesh
        tris.append(sum(len(m[4]) for m in parts.values()))
        if lod == 0:
            everything = np.concatenate([m[0] for m in parts.values()])
            info['height'] = round(top, 2)
            info['crown'] = round(crown_of(everything, top), 2)
            low = everything[(everything[:, 1] > 0.35) & (everything[:, 1] < 1.3)]
            center = low[:, [0, 2]].mean(0) if len(low) else np.zeros(2)
            info['trunk'] = round(float(getattr(model, 'r0', getattr(model, 'thick', 0.0))) * (1.12 if kind == 'tree' else 1), 3)
            info['box'] = [[round(float(v), 3) for v in everything.min(0)], [round(float(v), 3) for v in everything.max(0)]]
    info['triangles'] = tris
    write_glb(os.path.join(RAW, name + '.glb'), meshes)
    json.dump(info, open(os.path.join(RAW, name + '.json'), 'w'))
    print(name, info['height'], 'm copa', info['crown'], 'triangulos', tris, flush=True)


if __name__ == '__main__':
    for name in sys.argv[1:] or SPECIES:
        build(name)
