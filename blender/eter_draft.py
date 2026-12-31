import sys, time, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import eter_stag as stag
from eter_shape import nets, ball
from eter_view import sheet
t = time.time()
cell = float(sys.argv[1]) if len(sys.argv) > 1 else 0.5
out = sys.argv[2] if len(sys.argv) > 2 else 'notes/eter/rascunho.jpg'
f = stag.form()
points, faces, normals = nets(f, *stag.grid(cell), 3)
print('corpo', len(points), len(faces), round(time.time() - t, 1), 's')
flip = lambda m: (m[0] * (-1, 1, 1), m[1][:, ::-1])
NIGHT, GOLD, HOOF = (150, 74, 44), (120, 215, 255), (235, 225, 200)
meshes = [(points, faces, NIGHT, 'night')]
for m in stag.antlers():
    meshes += [(*m, GOLD, 'plain'), (*flip(m), GOLD, 'plain')]
e = stag.ear()
meshes += [(*e, NIGHT, 'night'), (*flip(e), NIGHT, 'night')]
for x, z in stag.HOOVES:
    h = stag.hoof(x, z)
    meshes += [(*h, HOOF, 'plain'), (*flip(h), HOOF, 'plain')]
for s in (1, -1):
    b = ball(stag.EYE * (s, 1, 1), 0.72, 12, 8, (0.55, 1, 1.05))
    meshes.append((*b, (255, 250, 235), 'dark'))
VIEWS = [(90, 3), (0, 3), (35, 3), (62, 8), (150, 5), (-20, -6)]
sheet(meshes, VIEWS, out)
if len(sys.argv) > 3:
    sheet([(p, fc, (40, 20, 12), 'dark') for p, fc, *_ in meshes], VIEWS, sys.argv[3], sky=(235, 225, 215), ground=False)
print(out, round(time.time() - t, 1), 's')
