import importlib, os, sys, time
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import car_lib as L
import car_preview as P

argv = K.args()
prefix = argv[0]
views = argv[1].split(',')
modules = argv[2].split(',') if len(argv) > 2 else ['car_body']
options = dict(a.split('=') for a in argv[3:])
K.reset(7)
L.LOD = int(options.get('lod', 0))
start = time.time()
for name in modules:
    m = importlib.import_module(name)
    before = sum(p.tris() for p in L.STATIC)
    t = time.time()
    m.build()
    print(f'{name}: {sum(p.tris() for p in L.STATIC) - before} tris em {time.time() - t:.1f}s')
body = L.join(L.STATIC)
print('total', body.tris(), 'tris', len(body.v), 'verts')
L.preview_slots(L.to_object(body, 'body'))
on = options.get('on', 'ring,tail').split(',')
P.place_nodes(on, options.get('hide', '').split(','))
P.studio(float(options.get('light', 1)), floor=options.get('floor', '1') == '1')
print(f'montado em {time.time() - start:.1f}s')
size = tuple(int(x) for x in options.get('size', '960x540').split('x'))
P.shoot(views, prefix, int(options.get('samples', 32)), size)
