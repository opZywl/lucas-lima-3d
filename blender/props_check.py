import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import *
from mathutils.bvhtree import BVHTree

RAYS = 10
SAMPLE = 900
SKIP = ('greens', 'sheer')


def cone(n, rng):
    d = Vector(rng.normal(size=3)).normalized()
    return (n + d * 0.96).normalized()


def openness(tree, at, n, rng, lift):
    free = 0
    for _ in range(RAYS):
        d = cone(n, rng)
        free += d.z > -0.02 and tree.ray_cast(at + n * lift, d, 40.0)[0] is None
    return free / RAYS


def inspect(o):
    me = o.data
    me.calc_loop_triangles()
    tris = me.loop_triangles
    names = [m.name if m else '' for m in me.materials]
    pts = [v.co.copy() for v in me.vertices]
    tree = BVHTree.FromPolygons(pts, [tuple(t.vertices) for t in tris])
    area = np.array([t.area for t in tris])
    usable = np.array([not any(s in names[t.material_index] for s in SKIP) if names else True for t in tris])
    weight = area * usable
    if weight.sum() <= 0:
        return None
    rng = np.random.default_rng(4)
    count = min(SAMPLE, int((weight > 0).sum()))
    picks = rng.choice(len(tris), count, replace=False, p=weight / weight.sum())
    lo, hi = bounds([o])
    lift = float(np.linalg.norm(hi - lo)) * 2e-4
    wrong, twisted, total = [], 0.0, 0.0
    for i in picks:
        t = tris[int(i)]
        total += area[i]
        mean = Vector((0, 0, 0))
        for k in t.split_normals:
            mean += Vector(k)
        if mean.dot(t.normal) < 0:
            twisted += area[i]
        if openness(tree, t.center, t.normal, rng, lift) == 0 and openness(tree, t.center, -t.normal, rng, lift) >= 0.3:
            wrong.append((float(area[i]), tuple(t.center)))
    flat = float((area < 1e-10).sum())
    return total, wrong, twisted, flat


for pack in args() or ['common', 'lucas', 'natal', 'praia', 'serra']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f'props_{pack}.glb'))
    for o in sorted((x for x in bpy.data.objects if x.type == 'MESH'), key=lambda x: x.name):
        r = inspect(o)
        if not r:
            continue
        total, wrong, twisted, flat = r
        share = sum(a for a, _ in wrong) / total
        if share > 0.002 or twisted / total > 0.004 or flat:
            spots = ' '.join('({:.2f},{:.2f},{:.2f})'.format(c[0], c[2], -c[1]) for _, c in sorted(wrong, reverse=True)[:4])
            print(f'[check] {pack} {o.name}: avesso {share * 100:.1f}% normal torta {twisted / total * 100:.1f}% nulos {int(flat)} {spots}')
    print(f'[check] {pack} ok')
