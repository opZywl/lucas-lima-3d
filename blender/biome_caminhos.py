import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from caminhos_base import *
import caminhos_roads as roads
import caminhos_bridges as bridges
import caminhos_hall as hall
import caminhos_tunnels as tunnels
import caminhos_props as props
import caminhos_signs as signs
import caminhos_life as life
import caminhos_stops as stops
import caminhos_race as race

mode = args() or ['tudo']
b = Paths()
net = b.net
props.register(b)
pavement = roads.Pavement(b, net)
surface, marks = pavement.build()
log(f'pistas {sum(triangles([o]) for o in surface)} marcas {triangles(marks)}')
b.add(surface, shadow=False, slice=0)
b.add(marks, shadow=False, detail=True, slice=0)
b.pavement = pavement
for clay in bridges.build(b, net) + hall.build(b, net) + tunnels.build(b, net):
    b.lay(clay)
extra = {}
for name, make in (('placas', signs.signs), ('paradas', stops.build), ('corrida', race.build), ('beira', lambda b, net, c: life.build(b, net, pavement, c))):
    extra[name] = Clay(name, len(extra) * 31 + 7)
    make(b, net, extra[name])
    log(f'{name}: {extra[name].triangles()} triangulos')
    b.lay(extra[name])
b.lay(b.paint)
b.suspend()
b.mover('lanterns', ['lantern_big', 'lantern_white', 'lantern_road'], 'swing', angle=0.07)
total = 0
for name, rows in b.data['instances'].items():
    if rows:
        total += b.sizes[name] * len(rows)
        log(f'{name}: {len(rows)} x {b.sizes[name]} = {b.sizes[name] * len(rows)}')
log(f'instancias {total} triangulos, soltos {len(b.data["loose"])}, textos {len(b.data["texts"])}, colisores {len(b.data["colliders"])}, pontos {len(b.data["points"])}')
b.finish(bake='cru' not in mode, samples=16)
