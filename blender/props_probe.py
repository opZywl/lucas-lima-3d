import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

name = args()[0]
target = args()[1]
with bpy.data.libraries.load(os.path.join(BAKE, f'{name}.blend')) as (a, b):
    b.objects = a.objects
size = 1024
cover = np.zeros((size, size), 'i4')
owner = np.full((size, size), -1)
clash = 0
count = 0
info = []
for o in b.objects:
    co = props_pack.read_uv(o, 'UVMap')
    for loops, tris in props_pack.islands(o, co):
        t = co[tris] * size
        m = np.zeros((size, size), bool)
        for tri in t:
            lo, hi = np.floor(tri.min(0)).astype(int).clip(0, size - 1), np.ceil(tri.max(0)).astype(int).clip(0, size - 1)
            xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
            e = np.roll(tri, -1, 0) - tri
            s = np.sign(e[0, 0] * e[1, 1] - e[0, 1] * e[1, 0]) or 1
            ok = np.ones(xs.shape, bool)
            for k in range(3):
                ok &= s * (e[k, 0] * (ys - tri[k, 1]) - e[k, 1] * (xs - tri[k, 0])) >= 0
            m[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1] |= ok
        hit = m & (owner >= 0)
        if hit.any():
            clash += int(hit.sum())
            info.append((o.name, count, int(hit.sum()), int(m.sum())))
        if m.sum() == 0:
            info.append((o.name, count, 'vazia', [round(float(x), 2) for x in np.ptp(t.reshape(-1, 2), axis=0)]))
        owner[m] = count
        count += 1
print('ilhas', count, 'px em conflito', clash)
for i in info[:30]:
    print(i)
img = bpy.data.images.load(os.path.join(BAKE, f'{name}_color.png'))
px = pixels(img)
o = next(x for x in b.objects if x.name == target)
co = props_pack.read_uv(o, 'UVMap')
me = o.data
vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi)
vc = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', vc); vc = vc.reshape(-1, 3)
rows = []
for loops, tris in props_pack.islands(o, co):
    p = co[loops] * size
    c = p - p.mean(0)
    w, v = np.linalg.eigh(c.T @ c / len(c))
    r = c @ v
    ext = np.ptp(r, axis=0)
    q = vc[vi[loops]]
    at = np.clip((co[tris].mean(1) * size).astype(int), 0, size - 1)
    colors = px[at[:, 1], at[:, 0], :3]
    rows.append((float(ext.min()), float(ext.max()), len(tris), [round(float(x), 2) for x in q.min(0)], [round(float(x), 2) for x in q.max(0)], [[round(float(x), 2) for x in y] for y in colors[:4]]))
for r in sorted(rows)[:26]:
    print(r)
