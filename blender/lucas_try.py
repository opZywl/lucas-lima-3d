import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lucas_view import *
from lucas_house import *


def main():
    hub = Hub('lucas', (0, 0), half=128, chunk=128, lit=True)
    windmill_sails(hub)
    clock_hands(hub)
    makers = [
        ('casa', lambda s: cottage(s), dict(lean=(0.25, 0.1), flare=0.05)),
        ('trio', lambda s: townhouse(s, 7.6, 10, 3, 4.0, 7.0, CREAM, PEACH, INDIGO, boxes=HONEY), dict(lean=(0.35, 0.1))),
        ('torre', lambda s: tower(s), dict(lean=(0.2, 0.0))),
        ('moinho', lambda s: windmill(s), dict()),
        ('relogio', lambda s: clock_tower(s), dict(lean=(-0.12, 0.0))),
        ('celeiro', lambda s: barn(s), dict(flare=0.04)),
        ('cupula', lambda s: observatory(s), dict()),
        ('cogu', lambda s: mushroom(s), dict()),
        ('foguete', lambda s: rocket(s), dict())
    ]
    views = []
    for q, (name, make, extra) in enumerate(makers):
        x = -80 + q * 26
        s = Site(hub, name, at=(x, 20), yaw=0.0, seed=q + 3, **extra)
        make(s)
        s.done()
        tall = 26 if name in ('torre', 'moinho', 'relogio', 'foguete') else 18
        views.append((f'notes/lucas/t{q}.jpg', (x + 9, FLOOR + 7, 20 + tall * 1.5), (x, FLOOR + tall * 0.4, 18), 34))
    for name, n in hub.count.items():
        print(name, n)
    look(hub, views, (760, 620), 10)
    sheet([v[0] for v in views], 'notes/lucas/try1.jpg', 3)


main()
