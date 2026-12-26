import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from praia_wild import *
import praia_walk
import praia_pier
import praia_boards
import praia_kiosks
import praia_shade
import praia_life
import praia_sport
import praia_park
import praia_wild
import praia_ponta
import praia_gigante
import praia_sand
import praia_rock
import praia_ship
import praia_sails

argv = args()
mode = argv[0] if argv else 'tudo'
b = Beach()
walk = praia_walk.build(b)
praia_pier.build(b, walk)
praia_boards.socials(b, walk)
praia_kiosks.build(b, walk)
praia_shade.cabins(b, walk)
praia_rock.models(b)
praia_life.build(b, walk)
praia_sport.build(b)
praia_park.build(b)
praia_wild.build(b, walk)
praia_ponta.build(b)
praia_gigante.build(b)
praia_sand.scatter(b)
praia_rock.arch(b)
praia_ship.ship(b)
praia_sails.build(b, walk)
log(f'estatico {b.flush()} triangulos')
points = {}
for p in b.data['points']:
    points[p['name']] = points.get(p['name'], 0) + 1
log(f'pontos {points}')
log(f'{len(b.data["spots"])} poses, {sum(w["count"] for w in b.data["walks"])} andando, {len(b.data["loose"])} soltos, {len(b.data["movers"])} moveis, {len(b.data["colliders"])} colisores')
if mode == 'previa':
    views = json.load(open(os.path.join(ROOT, 'notes', 'praia', 'previews.json'), encoding='utf8'))
    for key in argv[1:]:
        v = views[key]
        b.preview(os.path.join(ROOT, 'notes', 'praia', f'p_{key}.jpg'), v[0], v[1], v[2] if len(v) > 2 else 30, (1280, 720), 24)
        log(f'previa {key}')
else:
    b.finish(bake=mode != 'cru', samples=16)
