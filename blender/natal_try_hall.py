import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from natal_try import *
from natal_hall import *

v = Village('natal', (0, -330), half=128, chunk=64, lit=True)
small_protos(v)
lamp_protos(v)
crown(v)
hall(v, (0, -330), 0.0)
print({q.name: (q.c.triangles, q.d.triangles) for q in SITES}, flush=True)
box((400, 0.1, 400), (0, LEVEL - 0.1, -330), 'snow_fresh')
stage(v, [('h1', (9, LEVEL + 3, -298), (0, LEVEL + 7.5, -334), 28, (1100, 1100)), ('h2', (0.5, LEVEL + 2.6, -322), (0, LEVEL + 3.2, -345), 22, (1280, 800)), ('h3', (0.5, LEVEL + 2.4, -333), (0, LEVEL + 3.0, -356), 20, (1280, 800))], 24)
