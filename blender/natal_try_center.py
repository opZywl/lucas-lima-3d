import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from natal_try import *
from natal_tree import *
from natal_gifts import *

v = Village('natal', (0, -330), half=128, chunk=64, lit=True)
small_protos(v)
tree_protos(v)
tree(v)
gifts(v)
print({q.name: (q.c.triangles, q.d.triangles) for q in SITES}, flush=True)


def moved():
    box((400, 0.1, 400), (0, LEVEL - 0.1, -330), 'snow_fresh')


if __name__ == '__main__':
    moved()
    stage(v, [('a1', (0, 38.5, -290), (0, 45, -330), 28, (1000, 1100)), ('a2', (7, 38.2, -308), (3, 37.6, -322), 26, (1280, 760)), ('a3', (-10, 38.4, -353), (-7, 37.8, -338), 24, (1280, 760))], 24)
