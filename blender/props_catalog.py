import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BAKE = os.path.join(ROOT, 'assets-src', 'props', 'bake')
PACKS = ['common', 'lucas', 'natal', 'praia', 'serra']
H = round(math.sqrt(0.5), 5)
TURN = {'x': [0, 0, H, H], 'z': [H, 0, 0, H]}
FLOAT = {
    'beach_ball': 0.08, 'football': 0.12, 'volleyball': 0.10, 'lifebuoy': 0.18, 'ocean_buoy': 0.45, 'life_jacket': 0.15, 'Barrel_01': 0.18, 'barrel_03': 0.18,
    'cooler_box': 0.2, 'coconut': 0.6, 'coconut_open': 0.75, 'surfboard_a': 0.14, 'surfboard_b': 0.14, 'surfboard_c': 0.14, 'surfboard_d': 0.14, 'surfboard_e': 0.14,
    'rowing_boat': 0.28, 'fishing_boat': 0.45, 'canoe': 0.2, 'paddle': 0.55, 'wooden_barrels_01': 0.35, 'wine_barrel_01': 0.35, 'treasure_chest': 0.7, 'wicker_basket_01': 0.4,
    'traffic_cone': 0.85, 'hay_bale': 0.45, 'old_tyre': 0.8, 'tyre_stack': 0.8, 'bauble_a': 0.1, 'bauble_b': 0.1, 'bauble_c': 0.1, 'snow_pin': 0.92, 'candy_cane': 1.3,
    'backpack': 0.6, 'sleeping_mat': 0.12, 'fishermans_hat': 0.4, 'metal_trash_can': 1.6, 'cocoa_mug': 1.4, 'cocoa_sign': 0.6, 'jet_ski': 0.42
}
CHALK = [dict(center=[0, 0.881, side * 0.183], normal=[0, 0.208, side * 0.978], width=0.70, height=1.03, tone='dark') for side in (-1, 1)]
BOX = lambda half, center: dict(shape='box', half=half, center=center)
BALL = lambda radius, y: dict(shape='ball', radius=radius, center=[0, y, 0])
TUBE = lambda radius, height, center, axis='y': dict(shape='cylinder', radius=radius, height=height, center=center, axis=axis)
EXTRA = {
    'snowman_base': dict(stack=0.93, radius=0.465, center=[0, 0.465, 0], solids=[BALL(0.465, 0.465), TUBE(0.33, 0.93, [0, 0.465, 0])]),
    'snowman_torso': dict(stack=0.68, radius=0.335, center=[0, 0.34, 0], solids=[BALL(0.335, 0.34), TUBE(0.24, 0.68, [0, 0.34, 0])]),
    'snowman_head': dict(radius=0.27, center=[0, 0.27, 0], solids=[BALL(0.27, 0.27), TUBE(0.17, 0.50, [0, 0.25, 0]), TUBE(0.16, 0.34, [0, 0.61, 0])]),
    'cocoa_sign': dict(blank=CHALK[0], blanks=CHALK),
    'cocoa_mug': dict(center=[0, 0.355, 0], radius=0.36, height=0.71),
    'lamp_post': dict(center=[0, 3.0, 0], height=6.0),
    'capybara_stand': dict(shape='capsule', axis='z', radius=0.185, length=0.88, center=[0, 0.36, 0.06], solids=[TUBE(0.185, 0.88, [0, 0.36, 0.06], 'z'), BOX([0.15, 0.10, 0.36], [0, 0.10, 0.05]), BOX([0.09, 0.09, 0.16], [0, 0.50, -0.56])]),
    'capybara_lie': dict(solids=[BOX([0.21, 0.17, 0.48], [0, 0.18, 0.06]), BOX([0.12, 0.10, 0.15], [0, 0.33, -0.50])]),
    'fishing_boat': dict(solids=[BOX([1.0, 0.60, 2.90], [0, 0.60, 0.10]), BOX([0.60, 0.65, 0.62], [0, 1.50, 1.42])])
}
TONES = {'surfboard_a': 'light', 'signpost': 'mixed', 'trail_sign': 'light', 'fishing_boat': 'light', 'rowing_boat': 'light', 'cocoa_sign': 'dark'}
SKIP = {'group', 'box', 'net', 'solids', 'blank', 'blanks', 'mass', 'shape', 'impact', 'dynamic', 'friction', 'restitution', 'biomes', 'radius', 'height', 'length', 'center', 'axis'}


def r3(v, n=3):
    if isinstance(v, (list, tuple)):
        return [r3(x, n) for x in v]
    if isinstance(v, dict):
        return {k: r3(x, n) for k, x in v.items()}
    if isinstance(v, float):
        v = round(v, n)
        return int(v) if v == int(v) else v
    return v


def quat_x(a):
    return [math.sin(a / 2), 0, 0, math.cos(a / 2)]


def part(solid):
    out = dict(shape=solid['shape'], at=solid.get('center', [0, 0, 0]))
    for k in ('half', 'radius', 'height', 'points'):
        if k in solid:
            out[k] = solid[k]
    if solid.get('axis') in TURN:
        out['quat'] = TURN[solid['axis']]
    elif 'pitch' in solid:
        out['quat'] = r3(quat_x(solid['pitch']), 5)
    return out


def wedges(profile, half):
    out = []
    for (z0, y0), (z1, y1) in zip(profile, profile[1:]):
        out.append(dict(shape='hull', at=[0, 0, 0], points=[v for x in (-half, half) for z, y in ((z0, y0), (z1, y1)) for q in (0, y) for v in (x, q, z)]))
    return out


def body(name, meta, seen):
    lo, hi = seen['lo'], seen['hi']
    size = [b - a for a, b in zip(lo, hi)]
    mid = [(a + b) / 2 for a, b in zip(lo, hi)]
    shape, axis = meta['shape'], meta.get('axis', 'y')
    out = dict(shape=shape)
    if shape == 'box':
        box = meta.get('box')
        half = [v / 2 for v in (box or size)]
        center = meta.get('center') or ([0, half[1], 0] if box else mid)
        out.update(half=half, center=center)
        base = [dict(shape='box', half=half, center=center)]
    elif shape == 'ball':
        radius = meta['radius']
        center = meta.get('center') or [0, size[1] / 2, 0]
        out.update(radius=radius, center=center)
        base = [dict(shape='ball', radius=radius, center=center)]
    elif shape in ('cylinder', 'capsule'):
        i = 'xyz'.index(axis)
        side = [size[k] for k in range(3) if k != i]
        radius = meta.get('radius') or sum(side) / 4
        height = meta.get('length') or meta.get('height') or size[i]
        center = meta.get('center') or [mid[0] if abs(mid[0]) > 0.02 else 0, height / 2 if axis == 'y' else mid[1], mid[2] if abs(mid[2]) > 0.02 else 0]
        out.update(radius=radius, height=height, center=center, axis=axis)
        base = [dict(shape='cylinder', radius=radius, height=height, center=center, axis=axis)]
    else:
        out.update(half=[v / 2 for v in size], center=mid)
        base = None
    solids = meta.get('solids')
    parts = [part(s) for s in (solids or base or [])]
    if 'profile' in meta:
        parts = wedges(meta['profile'], size[0] / 2)
    if parts:
        out['parts'] = parts
    return size, out


def blank(b, name):
    b = dict(b)
    b.setdefault('tone', TONES.get(name, 'light'))
    return b


def build():
    out = {}
    for pack in PACKS:
        path = os.path.join(BAKE, f'_{pack}.json')
        if not os.path.exists(path):
            print('falta', pack)
            continue
        seen = json.load(open(path))
        meta = {}
        for f in os.listdir(BAKE):
            if f.endswith('.json') and not f.startswith('_'):
                meta.update(json.load(open(os.path.join(BAKE, f))))
        for name in sorted(seen, key=str.lower):
            m = {**meta[name], **EXTRA.get(name, {})}
            size, shape = body(name, m, seen[name])
            item = dict(pack=pack, file=pack, node=name, size=size, triangles=seen[name]['triangles'], dynamic=m['dynamic'], mass=m['mass'], **shape, friction=m['friction'], restitution=m['restitution'], impact=m['impact'], biomes=m['biomes'])
            if name in FLOAT:
                item['sinkRatio'] = FLOAT[name]
            if 'net' in m:
                item['nets'] = [part(s) for s in m['net']]
            if 'blank' in m:
                item['blank'] = blank(m['blank'], name)
            if 'blanks' in m:
                item['blanks'] = [blank(b, name) for b in m['blanks']]
            for k, v in m.items():
                if k not in SKIP:
                    item[k] = v
            lit = [x for x in seen[name]['materials'] if not x.startswith('props_')]
            if lit:
                item['glow'] = lit
            out[name] = r3(item)
    text = '{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v, separators=(", ", ": "))}' for k, v in out.items()) + '\n}\n'
    open(os.path.join(ROOT, 'shared', 'props.json'), 'w', encoding='utf8', newline='\n').write(text)
    print(len(out), 'props,', len(text) // 1024, 'KB,', sum(v['triangles'] for v in out.values()), 'triangulos')


build()
