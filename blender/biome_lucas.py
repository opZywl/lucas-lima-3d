import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lucas_crowd import *


def build():
    hub = Hub('lucas', (0, 0), half=128, chunk=4096, lit=True)
    gear(hub)
    paving(hub)
    monument(hub)
    toys(hub)
    boards(hub)
    gates(hub)
    ring(hub)
    crowd(hub)
    hub.clay(hub.extra, 'mobilia')
    hub.point('spawn', (0, FLOOR, 62), 0)
    log(f'{len(SITES)} construcoes')
    return hub


def account(hub):
    for name, n in sorted(hub.count.items(), key=lambda v: -v[1])[:60]:
        print(f'{name}={n}', end=' ')
    models = {n: triangles([s['object']]) for n, s in hub.protos.items()}
    print('\nmodelos', models)
    print('estatico', sum(hub.count.values()), 'modelos', sum(models.values()), 'colisores', len(hub.data['colliders']), 'movers', len(hub.data['movers']), 'lampadas', len(hub.lamps), 'soltos', len(hub.data['loose']), 'materiais', len({m.name for o, _ in hub.statics for m in o.data.materials}), flush=True)


if __name__ == '__main__':
    b = build()
    account(b)
    if 'previa' in args():
        from lucas_view import look, sheet
        shots = {
            'spawn': ((0, 17.1, 69.6), (0, 15.9, 62), 21.7),
            'alto': ((-34, 58, 112), (0, 12, -6), 26),
            'norte': ((0, 24, 34), (0, 22, -90), 24),
            'noroeste': ((-30, 20, -20), (-78, 22, -62), 24),
            'nordeste': ((26, 20, -26), (70, 22, -66), 24),
            'sudeste': ((28, 20, 22), (70, 20, 66), 24),
            'sudoeste': ((-28, 20, 22), (-72, 20, 64), 24),
            'projetos': ((22, 17.4, 1), (60, 18.4, 0), 26),
            'social': ((-22, 17.4, 1), (-60, 18.4, 0), 26),
            'cafe': ((-24, 18, 27), (-44, 19, 48), 28),
            'agora': ((27, 17.6, 29), (43, 18.4, 47), 30),
            'piano': ((12, 22, 20), (34, 13, 27), 24),
            'cans': ((-4, 17, 52), (-22, 15, 36), 28),
            'pista': ((-60, 18, 66), (-86, 18, 24), 24),
            'topo': ((0, 210, 30), (0, 14, 0), 28)
        }
        chosen = [a for a in args() if a in shots] or list(shots)
        views = [(f'notes/lucas/_{n}.jpg', *shots[n]) for n in chosen]
        look(b, views, (960, 540), 8, lamps='sem' not in args())
        sheet([v[0] for v in views], 'notes/lucas/previa.jpg', 2 if len(views) > 1 else 1)
    else:
        b.finish(samples=16 if 'rapido' in args() else 56, map_size=1024)
