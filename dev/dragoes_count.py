import sys, os, traceback
sys.path.insert(0, 'blender')
from dragons_shape import Drake
from dragons_zoo import KINDS
kin = sys.argv[1]
rig, make = KINDS[kin]
for level in (0, 1):
    b = Drake(rig, level, 0.5)
    rows = {}
    add = b.add
    def spy(points, faces, *a, **k):
        frames = [f for f in traceback.extract_stack() if f.filename.endswith(f'dragons_{kin}.py')]
        key = frames[-1].lineno, frames[-1].line[:70]
        rows[key] = rows.get(key, 0) + len(faces)
        return add(points, faces, *a, **k)
    b.add = spy
    make(b)
    print('nivel', level, sum(rows.values()))
    for (line, text), count in sorted(rows.items(), key=lambda r: -r[1])[:14]:
        print('  ', count, line, text)
