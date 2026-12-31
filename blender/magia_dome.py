import math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
import shores_gear as gear
from happenings_clay import place
from magia_shape import *

LEAF = '#35b98a'
STEM = '#2aa57e'
HEART = '#ffb43c'
CORE = '#ff8a4a'
LIGHT = '#fff3dc'


def stalk(clay, tall, lean):
    path = curve([(0, -0.12, 0), (lean * 0.2, tall * 0.4, 0), (lean, tall, 0)], 4)
    clay.add(tube(path, [0.075, 0.06, 0.052, 0.06], 6, tips=(0.1, 0.1)), STEM, angle=80)


def blade(clay, turn, long, wide, rise, color=LEAF):
    steps = np.linspace(0, 1, 5)
    middle = [(math.sin(k * 1.5) * long * 0.72, 0.03 + rise * math.sin(k * 2.2), 0) for k in steps]
    half = [wide * w for w in (0.35, 0.95, 1.0, 0.62, 0.04)]
    for face in (1, -1):
        rows = [[(x, y + 0.045 * w / wide, -w), (x, y + (0.0 if face > 0 else -0.035 * w / wide), 0), (x, y + 0.045 * w / wide, w)] for (x, y, _), w in zip(middle, half)]
        bm = grid(rows, loop=False)
        bm.normal_update()
        if sum(f.normal.y for f in bm.faces) * face < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        clay.add(bm, color if face > 0 else STEM, turn=(0, turn, 0), angle=60)


def daisy():
    c = Clay('daisy')
    stalk(c, 0.98, 0.1)
    blade(c, 0.5, 0.56, 0.13, 0.26)
    blade(c, 3.4, 0.48, 0.12, 0.2)
    face = place((0.1, 1.02, 0.05), (0.72, 0, 0))
    petals = 6
    for i in range(petals):
        a = TAU * i / petals
        out = place((math.sin(a) * 0.3, 0.0, math.cos(a) * 0.3), (0, a, 0)) @ place((0, 0.02, 0), (-0.16, 0, 0), (0.185, 0.075, 0.245))
        c.add(globe(1.0, (-90, -28, 32, 90), 7), TINT, matrix=face @ out, angle=80)
    c.add(globe((0.2, 0.15), (-30, 12, 50, 90), 9, lambda j, i: 0 if j < 1 else 1), [CORE, HEART], matrix=face @ place((0, 0.05, 0)), angle=80)
    return c


def tulip():
    c = Clay('tulip')
    stalk(c, 0.86, 0.0)
    blade(c, 0.2, 0.42, 0.13, 0.62)
    blade(c, 2.5, 0.38, 0.12, 0.5)
    seg = 12
    peak = lambda j, i: (0.11 if i % 4 == 0 else -0.05 if i % 4 == 2 else 0.03) if j == 4 else 0.0
    cup = [(0.0, 0.0), (0.2, 0.05), (0.3, 0.24), (0.27, 0.46), (0.2, 0.6)]
    c.add(lathe(cup, seg, lambda j, i: 1 if j == 0 else 0, lift=peak), [TINT, LIGHT], at=(0, 0.84, 0), angle=60)
    inner = [(0.185, 0.6), (0.2, 0.42), (0.0, 0.3)]
    c.add(lathe(inner, seg, lift=lambda j, i: peak(4, i) if j == 0 else 0.0), HEART, at=(0, 0.84, 0), angle=60)
    return c


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kit.reset()
    made = [daisy().bake(0.35, 32, 0.55, 0.0), tulip().bake(0.35, 32, 0.55, 0.0)]
    print({c.name: c.triangles for c in made}, sum(c.triangles for c in made), flush=True)
    gear.save(os.path.join(SPELLS, 'bloom.bin'), made)
    if 'ver' in args:
        by = {c.name: c for c in made}
        rows = [('daisy', (-1.3, 0, 0), 0), ('tulip', (0, 0, 0), 0), ('daisy', (1.3, 0, 0.2), 0.7), ('tulip', (2.3, 0, 0), 1.2)]
        show([by[k] for k, _, _ in rows], os.path.join(VIEW, 'flores.jpg'), [p for _, p, _ in rows], (0.5, 2.2, 5.0), (0.5, 0.75, 0), 50, (1300, 700), 24, '#4a4680', turns=[t for _, _, t in rows])
