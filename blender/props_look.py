import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import *

group, name = args()[:2]
views = [tuple(float(x) for x in a.split(',')) for a in args()[2:]] or [(0.62, 0.42, -0.78), (-0.7, 0.3, -0.7), (0.0, 0.25, -1.0), (0.3, 0.5, 1.0)]
with bpy.data.libraries.load(os.path.join(BAKE, f'{group}.blend')) as (a, b):
    b.objects = [name]
o = b.objects[0]
bpy.context.scene.collection.objects.link(o)
lo, hi = bounds([o])
for i, v in enumerate(views):
    zoom = v[3] if len(v) > 3 else 1.0
    at = tuple(lo + (hi - lo) * np.array(v[4:7])) if len(v) > 6 else None
    portrait(o, os.path.join(VIEW, 'look', f'{i}.jpg'), size=(640, 540), angle=v[:3], zoom=zoom, at=at)
