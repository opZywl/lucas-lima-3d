import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import serra_camp
import serra_cave
import serra_falls
import serra_life
import serra_mud
import serra_sky
import serra_spa
import serra_summit
import serra_toys
import serra_trees
from serra_village import *

PARTS = {
    'vila': village,
    'trilha': trail,
    'topo': serra_summit.summit,
    'camp': serra_camp.camp,
    'queda': serra_falls.falls,
    'arvores': serra_trees.trees,
    'baloes': serra_sky.sky_fleet,
    'fonte': serra_spa.spa,
    'lama': serra_mud.mud,
    'caverna': serra_cave.cave,
}


def report(b):
    points = {}
    for p in b.data['points']:
        points[p['name']] = points.get(p['name'], 0) + 1
    log(f'pontos {points}')
    log(f'{len(b.data["spots"])} poses, {sum(w["count"] for w in b.data["walks"])} andando, {len(b.data["loose"])} soltos, {len(b.data["movers"])} moveis, {len(b.data["colliders"])} colisores, {len(b.data["screens"])} telas')
    weight = {n: triangles([s['object']]) for n, s in b.protos.items()}
    placed = {n: weight[n] * (len(b.data['instances'][n]) + sum(1 for i in b.data['loose'] if i['proto'] == n)) for n in weight}
    log(f'estatico {sum(b.count[k] for k in b.count if not k.startswith("proto"))}, modelos {sum(weight.values())}, instancias {sum(placed.values())}')
    log('maiores: ' + ', '.join(f'{k} {v}' for k, v in sorted(b.count.items(), key=lambda i: -i[1])[:24]))
    log('instancias: ' + ', '.join(f'{k} {v}' for k, v in sorted(placed.items(), key=lambda i: -i[1])[:14]))


def assemble(only=(), lean=False):
    b = Serra(lean)
    protos(b)
    gear_protos(b)
    if 'trilha' not in (only or PARTS):
        trail_protos(b)
    if 'vila' not in (only or PARTS):
        village_protos(b)
    serra_mud.trunk_proto(b)
    made = {}
    for name, build in PARTS.items():
        if not only or name in only:
            made[name] = build(b)
            log(name)
    if made.get('vila'):
        serra_toys.toys(b, made['vila'])
    if not only:
        serra_life.life(b, made['camp'])
    b.point('spawn', (-282.0, 24.0, 8.0), RIGHT)
    return b


if __name__ == '__main__':
    argv = args()
    mode = argv[0] if argv else 'tudo'
    only = [a for a in argv[1:] if a in PARTS]
    b = assemble(only, mode in ('tudo', 'magro'))
    report(b)
    b.flush(b.lean)
    if mode == 'previa':
        views = json.load(open(os.path.join(ROOT, 'notes', 'serra', 'previews.json'), encoding='utf8'))
        for key in argv[1:]:
            if key in views:
                v = views[key]
                b.preview(os.path.join(ROOT, 'notes', 'serra', f'p_{key}.jpg'), v[0], v[1], v[2] if len(v) > 2 else 30, (1280, 720), 24)
                log(f'previa {key}')
    elif mode not in ('conta', 'magro'):
        b.finish(bake=mode != 'cru', samples=16)
