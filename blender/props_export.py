import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json
import struct
from props_lib import *

PACKS = {
    'common': ['common_crates', 'common_metal', 'common_street', 'common_garden'],
    'lucas': ['lucas_plaza', 'lucas_cart', 'lucas_statue', 'lucas_capybara'],
    'natal': ['natal_gifts', 'natal_snow', 'natal_wood', 'natal_yard', 'natal_greens'],
    'praia': ['praia_rescue', 'praia_boards', 'praia_toys', 'praia_shade', 'praia_sport', 'praia_boats', 'praia_jet'],
    'serra': ['serra_rocks_a', 'serra_rocks_b', 'serra_rocks_moss', 'serra_trunks', 'serra_stumps', 'serra_camp', 'serra_farm', 'serra_tents', 'serra_trail', 'serra_balloon']
}


def bring(group):
    path = os.path.join(BAKE, f'{group}.blend')
    if not os.path.exists(path):
        print(f'[export] falta {group}')
        return []
    before = set(bpy.data.materials)
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = list(src.objects)
    out = []
    for o in dst.objects:
        bpy.context.scene.collection.objects.link(o)
        o.matrix_world = Matrix.Identity(4)
        for i, m in enumerate(o.data.materials):
            base = bpy.data.materials.get(m.name.split('.')[0])
            if base and base is not m:
                o.data.materials[i] = base
        layers = o.data.uv_layers
        for name in [l.name for l in layers if l.name != 'UVMap']:
            layers.remove(layers[name])
        before_faces = len(o.data.polygons)
        if o.data.validate(clean_customdata=False):
            print(f'[export] {o.name}: {before_faces - len(o.data.polygons)} faces invalidas removidas')
        out.append(o)
    for m in set(bpy.data.materials) - before:
        if not m.users:
            bpy.data.materials.remove(m)
    return out


def measure(o):
    lo, hi = bounds([o])
    return dict(lo=[round(float(v), 4) for v in lo], hi=[round(float(v), 4) for v in hi], triangles=triangles([o]), materials=[m.name for m in o.data.materials])


def patch(path, looks):
    raw = open(path, 'rb').read()
    size = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + size])
    for m in doc.get('materials', []):
        look = looks.get(m['name'])
        for k in ('alphaMode', 'alphaCutoff', 'extras'):
            m.pop(k, None)
        if look:
            m['alphaMode'] = look
            m['doubleSided'] = True
            if look == 'MASK':
                m['alphaCutoff'] = 0.4
    doc['asset'] = {'version': '2.0', 'generator': 'props'}
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    rest = raw[20 + size:]
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 20 + len(text) + len(rest)) + struct.pack('<I4s', len(text), b'JSON') + text + rest)


for pack in [a for a in args() if not a.startswith('-')] or list(PACKS):
    reset(1)
    objs = [o for group in PACKS[pack] for o in bring(group)]
    looks = {}
    for m in bpy.data.materials:
        if m.get('blend'):
            looks[m.name] = 'BLEND'
        elif m.get('masked'):
            looks[m.name] = 'MASK'
    path = os.path.join(OUT, f'props_{pack}.glb')
    export(path, objs, images=True)
    patch(path, looks)
    json.dump({o.name: measure(o) for o in objs}, open(os.path.join(BAKE, f'_{pack}.json'), 'w'), indent=1)
    print(f'[export] {pack} {len(objs)} props', looks)
