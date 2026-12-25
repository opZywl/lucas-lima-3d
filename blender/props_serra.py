import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import *

STONE = dict(uv='box', sharp=70, cull=False)
ROCK = dict(impact='stone', dynamic=False, friction=0.85, restitution=0.02, biomes=['serra', 'praia'])


def rocks_a():
    return [
        scanned('boulder_01', 'boulder_01', phys(2600, 'hull', **ROCK), tris=2600, extrude=0.05, drop=0.08, **STONE),
        scanned('namaqualand_boulder_02', 'namaqualand_boulder_02', phys(3200, 'hull', **ROCK), tris=3000, extrude=0.05, drop=0.07, uv='box', sharp=60, cull=False)
    ]


def rocks_b():
    return [
        scanned('namaqualand_boulder_03', 'namaqualand_boulder_03', phys(12000, 'hull', **ROCK), tris=2400, extrude=0.06, drop=0.12, **STONE),
        scanned('namaqualand_boulder_04', 'namaqualand_boulder_04', phys(11000, 'hull', **ROCK), tris=2400, extrude=0.06, drop=0.12, **STONE),
        scanned('namaqualand_boulder_05', 'namaqualand_boulder_05', phys(650, 'hull', **ROCK), tris=1500, extrude=0.03, drop=0.05, **STONE)
    ]


def rocks_moss():
    return [scanned(f'rock_moss_{c}', 'rock_moss_set_01', phys(m, 'hull', **ROCK), parts=[f'rock_moss_set_01_rock0{n}'], tris=2200, extrude=0.06, drop=0.2, **STONE) for c, n, m in (('a', 1, 7000), ('b', 3, 4200), ('c', 4, 6500), ('d', 6, 6000))]


def trunks():
    return [
        scanned('dead_tree_trunk', 'dead_tree_trunk', phys(70, 'hull', 'wood', biomes=['serra']), tris=1400, extrude=0.02),
        scanned('dead_tree_trunk_02', 'dead_tree_trunk_02', phys(420, 'hull', 'wood', dynamic=False, biomes=['serra', 'praia']), tris=2800, extrude=0.03),
        *[scanned(f'dry_branch_{c}', 'dry_branches_medium_01', phys(m, 'hull', 'wood', biomes=['serra', 'praia']), parts=[f'dry_branches_medium_01_{c}'], tris=600, extrude=0.008) for c, m in (('a', 3), ('b', 2), ('c', 2.5))]
    ]


def stumps():
    return [
        scanned('tree_stump_01', 'tree_stump_01', phys(500, 'hull', 'wood', dynamic=False, biomes=['serra']), tris=2600, extrude=0.03, drop=0.12),
        scanned('tree_stump_02', 'tree_stump_02', phys(500, 'hull', 'wood', dynamic=False, biomes=['serra']), tris=2200, extrude=0.03, drop=0.16)
    ]


run({
    'serra_rocks_a': (rocks_a, dict(size=1024)),
    'serra_rocks_b': (rocks_b, dict(size=1024)),
    'serra_rocks_moss': (rocks_moss, dict(size=1024)),
    'serra_trunks': (trunks, dict(size=1024)),
    'serra_stumps': (stumps, dict(size=1024))
})
