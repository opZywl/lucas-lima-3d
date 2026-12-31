import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vesper_build import *


def account(k):
    for name, n in sorted(k.count.items(), key=lambda v: -v[1]):
        print(f'{name}={n}', end=' ')
    models = {n: triangles([s['object']]) for n, s in k.protos.items()}
    print('\nmodelos', models)
    print('estatico', sum(k.count.values()), 'modelos', sum(models.values()), 'colisores', len(k.data['colliders']), 'movers', len(k.data['movers']), 'lampadas', len(k.lamps), 'banhos', len(k.washes), 'pontos', len(k.data['points']), flush=True)


if __name__ == '__main__':
    b = build()
    account(b)
    b.finish(samples=48, map_size=1024)
