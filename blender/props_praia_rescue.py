import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['praia']


def rescue():
    return [
        scanned('lifebuoy', 'lifebuoy', phys(4.5, 'cylinder', 'plastic', friction=0.6, restitution=0.25, biomes=['praia'], axis='z'), tris=1500, extrude=0.006),
        scanned('ocean_buoy', 'ocean_buoy', phys(260, 'hull', 'metal', friction=0.5, biomes=['praia']), tris=2600, extrude=0.012, density=0.7),
        scanned('life_jacket', 'life_jacket', phys(1.2, 'box', 'soft', friction=0.7, biomes=['praia']), tris=1800, extrude=0.008),
        wrapped('wooden_barrels_01', 'wooden_barrels_01', phys(42, 'cylinder', 'wood', friction=0.55, restitution=0.1, biomes=['praia', 'natal']), 0.0125, 0.018, 0.0155, 1900, 0.022, parts=['wooden_barrels_01_barrel01']),
        wrapped('treasure_chest', 'treasure_chest', phys(38, 'box', 'wood', friction=0.7, biomes=['praia']), 0.0085, 0.0115, 0.0105, 2900, 0.016, density=1.1),
        scanned('fishermans_hat', 'fishermans_hat', phys(0.25, 'cylinder', 'soft', friction=0.7, restitution=0.05, biomes=['praia', 'serra']), tris=900, extrude=0.004, density=1.4)
    ]


run({'praia_rescue': (rescue, dict(size=1024))})
