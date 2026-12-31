import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vesper_life import colours, life
from vesper_light import *
from vesper_room import star_hall
from vesper_terrace import jump, nest, plaza, roost, skybridge, telescope

AROUND = ((0, 0), (2.4, 0), (-2.4, 0), (0, 2.4), (0, -2.4))


def unseen(k, p):
    x, y, z = p.T
    out = y < np.min([k.terrain.height(x + a, z + b) for a, b in AROUND], 0) - 0.4
    for t in Tower.made:
        cx, cz = t.middle(y)
        out |= (y > t.low + 0.2) & (y < t.high - 0.25) & (np.hypot(x - cx, z - cz) < t.radius(y) - 0.4)
    return out


def shave(k, c):
    p, loops, sizes = np.concatenate(c.xyz), np.concatenate(c.loops), np.concatenate(c.sizes)
    owner = np.repeat(np.arange(len(sizes)), sizes)
    middle = np.stack([np.bincount(owner, p[loops][:, q], len(sizes)) for q in range(3)], 1) / sizes[:, None]
    gone = (np.bincount(owner, unseen(k, p)[loops], len(sizes)) == sizes) & unseen(k, middle)
    corner = ~gone[owner]
    c.loops, c.uv = [loops[corner]], [np.concatenate(c.uv)[corner]]
    c.sizes, c.tags = [sizes[~gone]], [np.concatenate(c.tags)[~gone]]
    return int((sizes[gone] - 2).sum())


def build(maker=Hub):
    k = maker('vesper', CENTER, half=72, chunk=4096, lit=True, mood='mistico')
    k.detail = 110
    Tower.made.clear()
    seat_, stock = k.clay, []
    k.clay = lambda c, name, *a, **kw: stock.append((c, name, a, kw))
    bridge(k)
    s = {'vespera': vespera(k), 'dome': dome(k), 'owls': owls(k), **others(k)}
    curtains(k)
    gallery(k)
    ramp(k)
    s['drum'] = drum(k)
    plaza(k)
    jump(k)
    s['eyrie'] = nest(k)
    s['gate'] = gatehouse(k)
    star_hall(k)
    lodgings(k)
    shore(k)
    cutting(k, True)
    ground(k, True)
    ward(k)
    pendant(k, s['vespera'][1])
    telescope(k, s['dome'][1])
    roost(k, s['owls'][0])
    skybridge(k, s['spire'][0], s['plum'][0], 45.2, name='ponte_ameixa')
    skybridge(k, s['gate'][1][0], s['spire'][0], 42.6, 2.2, 'ponte_agulha', SEA)
    skybridge(k, s['dome'][0], s['south'][0], 52.0, 2.4, 'ponte_sul', NIGHT)
    lights(k, s)
    life(k, s)
    colours(k, s)
    k.clay = seat_
    print('faces escondidas tiradas', sum(shave(k, c) for c, *_ in stock if c.total), flush=True)
    for c, name, a, kw in stock:
        k.clay(c, name, *a, **kw)
    return k
