import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import people_build as pb
from people_build import *

for name in args():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(BASE, 'bake', name, 'body.blend'))
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    me = body.data
    place, turn, eyes = rig_data(rig)
    weights = reduce_groups(body)
    normal, uv, vertex = corner_data(me)
    co = positions(me) @ AXES.T
    co[:, 1] -= co[:, 1].min()
    tri = vertex.reshape(-1, 3)
    whole = dict(co=co, tri=tri, uv=uv.reshape(-1, 3, 2), weights=weights, zone=np.zeros(len(tri), 'i4'))
    face = weights[:, INDEX['head']] * np.clip((place[INDEX['head'], 2] + 0.02 - co[:, 2]) / 0.05, 0, 1) * np.clip((eyes['L'][1] + 0.05 - co[:, 1]) / 0.03, 0, 1)
    for factor in (None, 0.02, 0.05, 0.1, 0.2, 0.4):
        for level in (1, 2):
            pb.GUARD = factor or 0
            piece = simplify(whole, LODS[level], None if factor is None else np.clip(1 - face, 0, 1))
            seen = (piece['weights'][piece['tri']][:, :, INDEX['head']].min(1) > 0.6).sum()
            print('sonda', name, factor, 'lod', level, len(piece['tri']), 'cabeca', seen)
