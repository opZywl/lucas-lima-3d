import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lucas_ring import *


def build():
    hub = Hub('lucas', (0, 0), half=128, chunk=64, lit=True)
    log('cena vazia')
    Floor(hub).build()
    monument(hub)
    letters(hub)
    log('praca')
    life(hub)
    gates(hub)
    projects(hub)
    corners(hub)
    log('vida, portoes e telas')
    ring(hub)
    for site in SITES:
        site.done()
    hub.point('spawn', (0, FLOOR, 62), 0)
    log(f'{len(SITES)} construcoes')
    for name, n in sorted(hub.count.items(), key=lambda v: -v[1]):
        print(f'  {name:18s} {n}')
    print('  total estatico', sum(hub.count.values()), 'colisores', len(hub.data['colliders']), 'movers', len(hub.data['movers']), 'lampadas', len(hub.lamps), 'soltos', len(hub.data['loose']), flush=True)
    return hub


if __name__ == '__main__':
    b = build()
    if 'previa' in args():
        b.preview('notes/lucas/p1.jpg', (0, 17.1, 69.6), (0, 15.9, 62), 26, (1600, 900), 24, exposure=1.2)
    else:
        quick = 'rapido' in args()
        b.finish(samples=16 if quick else 56, map_size=1024)
