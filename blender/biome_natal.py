import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from natal_homes import *
from natal_ground import *
from natal_tree import *
from natal_gifts import *
from natal_hall import *
from natal_tower import *
from natal_train import *
from natal_station import *
from natal_people import *
from natal_toys import *

QUICK = 'rapido' in args()


def build():
    v = Village('natal', (0, -330), half=128, chunk=64, lit=True)
    for make in (small_protos, post_protos, lamp_protos, crown, hands, tree_protos, bench_proto, mast_proto, pin_protos, gate_proto, toy_protos):
        make(v)
    tree(v)
    gifts(v)
    homes(v)
    hall(v, plan.HALL['at'], plan.HALL['yaw'])
    tower(v, plan.TOWER['at'], plan.TOWER['yaw'])
    railway(v)
    train(v)
    station(v)
    market(v)
    rink(v)
    bowling(v)
    scenes(v)
    log('construcoes')
    room = plan.Room()
    gates(v)
    masts(v)
    street_lamps(v)
    trails(v, paving(v), room)
    threshold(v)
    edges(v, room)
    slope, tip = jump(v)
    firs(v, room)
    life(v, room, tip, slope.yaw + math.pi)
    drifts(v, room)
    v.point('spawn', (7.1, v.ground(7.1, -277.1), -277.1), yaw=0.36)
    for s in SITES:
        s.done()
    print(v.count, sum(v.count.values()), flush=True)
    return v


if __name__ == '__main__':
    v = build()
    v.finish(samples=16 if QUICK else 48, map_size=1024)
