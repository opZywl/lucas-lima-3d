import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

PH = os.path.join(SRC, 'props', 'ph')


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH, name, f'{name}.gltf'))
    return [o for o in bpy.data.objects if o not in before]


def bounds(objs):
    bpy.context.view_layer.update()
    pts = np.array([list(o.matrix_world @ Vector(c)) for o in objs if o.type == 'MESH' for c in o.bound_box])
    return pts.min(0), pts.max(0)


for name in args():
    reset()
    objs = load(name)
    lo, hi = bounds(objs)
    size = hi - lo
    mid = (hi + lo) / 2
    r = float(np.linalg.norm(size)) / 2
    print(name, 'size', np.round(size, 2).tolist(), 'min', np.round(lo, 2).tolist())
    for o in objs:
        if o.type == 'MESH':
            a, b = bounds([o])
            print('  ', o.name, len(o.data.polygons), 'dim', np.round(b - a, 2).tolist(), 'at', np.round((a + b) / 2, 2).tolist(), [m.name for m in o.data.materials])
    box((60, .1, 60), (0, float(lo[2]) - .1, 0), material('chao', '#6f6f6f', 0.9), name='chao')
    sky('studio', 0.9)
    sun(45, 35, 3)
    c = (float(mid[0]), float(mid[2]), -float(mid[1]))
    d = r * 2.6
    shot(os.path.join(OUT, 'scan', f'{name}.jpg'), (c[0] + d * .62, c[1] + d * .5, c[2] + d * .78), c, lens=48, size=(480, 400), samples=16)
