import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vesper_life import life
from vesper_light import *
from vesper_room import star_hall
from vesper_terrace import jump, nest, plaza, roost, skybridge, telescope

OPEN = 'VESPER_B' in os.environ


def build(maker=Hub):
    k = maker('vesper', CENTER, half=72, chunk=40, lit=True, mood='mistico')
    bridge(k)
    s = {'vespera': vespera(k), 'dome': dome(k), 'owls': owls(k), **others(k)}
    curtains(k)
    gallery(k)
    ramp(k)
    drum(k)
    plaza(k)
    jump(k)
    s['eyrie'] = nest(k)
    s['gate'] = gatehouse(k)
    (star_hall if OPEN else hall)(k)
    lodgings(k)
    shore(k)
    cutting(k, OPEN)
    ground(k, OPEN)
    ward(k)
    pendant(k, s['vespera'][1])
    telescope(k, s['dome'][1])
    roost(k, s['owls'][0])
    skybridge(k, s['spire'][0], s['plum'][0], 45.2, name='ponte_ameixa')
    skybridge(k, s['gate'][1][0], s['spire'][0], 42.6, 2.2, 'ponte_agulha', SEA)
    skybridge(k, s['dome'][0], s['south'][0], 52.0, 2.4, 'ponte_sul', NIGHT)
    lights(k, s)
    life(k, s)
    return k
