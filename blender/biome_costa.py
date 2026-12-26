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
from costa_landings import Landings
from costa_lanes import lanes
from costa_merge import merge

BASE = os.path.join(OUT, 'costa', 'base')
CELLS = {'0_0': '2_1', '0_-1': '2_1', '-1_0': '-1_1', '-1_-1': '-1_-1'}
fast = 'rapido' in args()


def coast():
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
    for kind in ('.glb', '.json'):
        os.replace(os.path.join(BIOMES_OUT, 'costa' + kind), BASE + kind)


def landings():
    b = Coast('rampas', (260, 390), half=1200, chunk=520, lit=False)
    cargo(b)
    lantern(b)
    build = Landings(b)
    build.build()
    patch = b.terrain.patch

    def floors(center, half, step=1.0, sink=0.0, name='chao'):
        made = [patch((float(w.spots[len(w.spots) // 5][0]), float(w.spots[len(w.spots) // 5][1])), 26, step, sink, f'{name}{k}') for k, w in enumerate(build.items)]
        return join(made, name)
    b.terrain.patch = floors
    b.finish(samples=8 if fast else 32, map_size=64)
    added, gone, count = merge(BASE, os.path.join(BIOMES_OUT, 'rampas'), os.path.join(BIOMES_OUT, 'costa'), CELLS.get, build.items, lanes(build.items))
    log(f'rampas somadas: {added} triangulos, {gone} enfeites tirados do caminho, {count} malhas')


if 'inteira' in args() or not os.path.exists(BASE + '.glb'):
    coast()
landings()
