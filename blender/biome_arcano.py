import importlib
import sys

sys.path.insert(0, __file__.replace('\\', '/').rsplit('/', 1)[0])
from arcano_den import pebbles
from arcano_timber import *

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = 'previa' in ARGS
ONLY = [a for a in ARGS if a != 'previa']
VIEWS = {
    'patio': ('mages', (193, 21, 8), (179, 28, -22), 24),
    'longe': ('mages', (214, 27, 62), (180, 27, -20), 38),
    'gelo': ('mages', (184, 20, -4), (195, 29, -22), 26),
    'toca': ('den', (239, 45.6, -167), (218, 46.5, -183), 24),
    'toca_alto': ('den', (236, 62, -156), (217, 46, -184), 30),
    'toca_pedra': ('den', (226, 44.2, -176), (215, 45.4, -181), 26),
    'porta': ('grove', (252, 30.6, -92), (252, 34.5, -108), 26),
    'porta_perto': ('grove', (254.5, 30.2, -99), (250.5, 34.5, -109), 24),
    'circulo': ('grove', (232, 47, -158), (220, 42.5, -149), 28),
    'capela': ('grove', (276.5, 43.6, -159.5), (272, 43.2, -166), 30),
    'curva': ('grove', (262, 33, -120.6), (272, 34, -128), 24),
    'alva': ('alva', (353, 35.5, -66), (333, 36.5, -82), 24),
    'alva_dentro': ('alva', (338.6, 34, -78.9), (320, 34.6, -88.6), 20),
    'alva_alto': ('alva', (357, 58, -50), (328, 33, -84), 30),
    'alva_leste': ('alva', (372, 33, -80), (336, 36, -84), 34),
    'cabana': ('hut', (258.5, 48.4, -136.5), (271, 47, -143.5), 28),
    'cabana_porta': ('hut', (260.5, 47.4, -148.5), (271, 47, -143), 28),
}
GROUPS = {'mages': ('volt', 'fire', 'ice', 'roots', 'yard'), 'den': ('den',), 'hut': ('hut',), 'grove': ('grove',), 'alva': ('alva', 'meadow')}

b = Arcane('arcano', center=(262, -96), half=112, chunk=4096, lit=True, mood='mistico')
start = time.time()
wanted = [g for g in GROUPS if g in ONLY or not ONLY]


def part(name, *more):
    out = getattr(importlib.import_module(f'arcano_{name}'), name)(b, *more)
    log(f'{name} pronto {time.time() - start:.0f}s')
    return out


lantern(b)
mushrooms(b)
foliage(b)
pebbles(b)
if 'mages' in wanted:
    books(b)
    volt, fire, ice = part('volt'), part('fire'), part('ice')
    part('roots', volt[0], fire, ice)
    part('yard')
if 'den' in wanted:
    part('den')
if 'hut' in wanted:
    part('hut')
if 'grove' in wanted:
    from arcano_grove import dark_lantern
    dark_lantern(b)
    part('grove')
    part('wire')
    part('beams')
if 'alva' in wanted:
    part('alva')
    part('meadow')
total = sorted(b.count.items(), key=lambda q: -q[1])
print('TRIANGULOS', sum(b.count.values()), dict(total[:18]))
if PREVIEW:
    for name, (group, eye, target, lens) in VIEWS.items():
        if group in wanted:
            b.preview(os.path.join(ROOT, 'notes', 'arcano', f'previa_{name}.jpg'), eye, target, lens, (1280, 860), 24, exposure=0.6)
else:
    b.finish(samples=48, map_size=1024)
