import importlib, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import car_lib as L

argv = K.args()
K.reset(7)
L.LOD = int(argv[1]) if len(argv) > 1 else 0
for name in argv[0].split(','):
    before = L.total()
    importlib.import_module(name).build()
    print(name, L.total() - before)
print('total', L.total(), 'static', sum(p.tris() for p in L.STATIC), 'verts', sum(len(p.v) for p in L.STATIC))
