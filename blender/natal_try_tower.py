import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from natal_try import *
from natal_tower import *

v = Village('natal', (0, -330), half=128, chunk=64, lit=True)
small_protos(v)
hands(v)
tower(v, (0, 0), 0.0)
for s in SITES:
    s.y = 0.0
    s.m = frame(s.x, 0.0, s.z, s.yaw)
print({q.name: (q.c.triangles, q.d.triangles) for q in SITES}, flush=True)
v.data['movers'] = [{**m, 'at': [m['at'][0], m['at'][1] - LEVEL, m['at'][2]]} for m in v.data['movers']]
for lamp in v.lamps:
    lamp['at'] = (lamp['at'][0], lamp['at'][1] - LEVEL, lamp['at'][2])
    if lamp['aim']:
        lamp['aim'] = (lamp['aim'][0], lamp['aim'][1] - LEVEL, lamp['aim'][2])
stage(v, [('b1', (10, 3, 36), (0, 15.5, 0), 27, (900, 1300)), ('b2', (6, 1.8, 13), (0, 8, -2), 20, (1000, 900))], 20)
