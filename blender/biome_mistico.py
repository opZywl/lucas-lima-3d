import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mistico_gallery import *
from mistico_spa import *

MODE = args()
QUICK = 'rapido' in MODE


def build():
    v = Avesso('mistico', (262, 36), half=118, chunk=4096, lit=True, mood='mistico')
    protos(v)
    more_protos(v)
    ends = street(v)
    plaza(v, (ROW, GROVE))
    west(v)
    books(v)
    pumpkin_house(v)
    square(v)
    station(v)
    shore(v)
    garden(v)
    for house in (owl, teapot, clock, carpets, flask, boot, gallery, snail):
        house(v)
    south(v)
    beach(v)
    spa(v)
    moonbath(v)
    critters(v)
    lamps_street(v, *ends)
    lanterns(v, *ends)
    dressing(v)
    greens(v)
    v.point('spawn', (193.0, v.ground(193.0, 5.4), 5.4), -2.443)
    for s in SITES:
        s.done()
    print(v.count, sum(v.count.values()), 'colisores', len(v.data['colliders']), flush=True)
    return v


if __name__ == '__main__':
    v = build()
    if 'previa' in MODE:
        views = json.load(open(os.path.join(ROOT, 'notes', 'vila', 'previews.json'), encoding='utf8'))
        for key, item in views.items():
            if len(MODE) > MODE.index('previa') + 1 and key not in MODE:
                continue
            v.preview(os.path.join(ROOT, 'notes', 'vila', f'p_{key}.jpg'), item[0], item[1], item[2] if len(item) > 2 else 30, (1280, 720), 20)
            log(f'previa {key}')
    else:
        v.finish(samples=16 if QUICK else 48, map_size=1400, map_half=170)
