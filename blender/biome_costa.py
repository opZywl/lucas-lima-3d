import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from costa_mesh import Coast, stand
from costa_plan import STACKS
from costa_villages import *
from costa_light import headland
from costa_harbour import boats, fleet, harbour
from costa_islets import islets
from costa_green import flora, perches

fast = 'rapido' in args()
b = Coast('costa', (0, 0), half=1200, chunk=256, lit=False)
patch = b.terrain.patch
b.terrain.patch = lambda center, half, step=1.0, sink=0.0, name='chao': patch((222, 356), 58, 1.0, sink, name)

for spec in STACKS:
    b.add(stand(spec), slice=0)
log(f'{len(STACKS)} pedras')
cargo(b)
lantern(b)
mill_sails(b)
sites = settle(b, STACKS)
boats(b)
headland(b)
start, end, centre = harbour(b)
fleet(b, start, end, centre)
islets(b)
flora(b, STACKS, sites)
perches(b, STACKS, sites)
b.finish(samples=8 if fast else 32, map_size=64)
