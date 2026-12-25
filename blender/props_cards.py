import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *


def quad_card(kind, w, h, m, origin=(0.0, 0.0)):
    x0, z0 = origin
    q = grid([[(x, 0.0, z) for z in (z0, z0 + h)] for x in (x0, x0 + w)], m, uvs=[[(x, z) for z in (z0, z0 + h)] for x in (x0, x0 + w)])
    if q.data.polygons[0].normal.z < 0:
        flip(q)
    return lay(q)


def sheet(cards, m, name='sheet'):
    verts, faces, uvs, kinds = [], [], [], []
    for pts, uv, kind in cards:
        i = len(verts)
        nu, nv = len(pts), len(pts[0])
        verts += [tuple(P(*p)) for row in pts for p in row]
        flat_ = [q for row in uv for q in row]
        for a in range(nu - 1):
            for b in range(nv - 1):
                q = (a * nv + b, a * nv + b + 1, (a + 1) * nv + b + 1, (a + 1) * nv + b)
                faces.append(tuple(i + k for k in q))
                uvs += [flat_[k] for k in q]
                kinds.append(kind)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(uvs, 'f4').ravel())
    me.attributes.new('sprig', 'INT', 'FACE').data.foreach_set('value', kinds)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o


def net_tile(kind, size, cells, m, r=0.0021):
    step_ = size / cells
    rng = np.random.default_rng(kind)
    parts = []
    for i in range(cells):
        c = step_ * (i + 0.5)
        wave = lambda s, p: 0.0016 * math.sin(s / size * 2 * math.pi * 2 + p)
        p = rng.uniform(0, 6)
        for flip_ in (0, 1):
            path = [((s, 0.002 * math.sin(s / step_ * math.pi + flip_), c + wave(s, p)) if not flip_ else (c + wave(s, p + 1), 0.002 * math.sin(s / step_ * math.pi + 1), s)) for s in np.linspace(0, size, cells * 4 + 1)]
            parts.append(pipe(path, r, m, 6, caps=False))
        for j in range(cells):
            parts.append(ball(r * 1.9, (c + wave(step_ * (j + 0.5), p + 1), 0, step_ * (j + 0.5) + wave(c, p)), m, seg=8, scale=(1.15, 0.8, 1)))
    high = join(parts, f'net_{kind}_high')
    return Item(f'net_{kind}', quad_card(kind, size, size, m), high, uv='keep', extrude=0.02, ghost=kind, weighted=False, density=4.0)


def net_surface(fn, nu, nv, kind, size):
    cards = []
    for i in range(nu):
        for j in range(nv):
            pts = [[fn((i + a) / nu, (j + b) / nv) for b in (0, 1)] for a in (0, 1)]
            cards.append((pts, [[(a * size, b * size) for b in (0, 1)] for a in (0, 1)], kind))
    return cards
