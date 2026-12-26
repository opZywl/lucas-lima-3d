import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from costa_ways import LAND, ROOT, Span, heading, ways

BRIDGE = [(-238, 317), (-228, 312), (-218.5, 309.9)]
LANES = {
    'mirante': [(403, 95.6), (396, 96.6), (388, 96), (380, 94)],
    'curva': [(387, 149), (381, 143), (375, 137), (371, 132)],
    'guindaste': [(341, 218), (335, 212), (329, 205), (325, 199)],
    'lanternas': [(277.5, 299), (271, 296.4), (262, 296.6), (252, 299), (243, 300)],
    'porto': [(170, 324), (165.8, 316.5), (161.5, 308), (160, 298), (157, 287), (153, 279), (152, 270)],
    'foz': [(-264.6, 356.5), (-259, 349.5), (-249, 344), (-240.5, 337), (-235.5, 326), (-229, 314.5), (-218.5, 309.9)],
    'cordas': [(-313.6, 328.6), (-307, 324), (-296, 323.6), (-283, 322), (-268, 318), (-252, 320)] + BRIDGE,
    'farolete': [(-343, 315.4), (-336, 317.5), (-327, 321.5), (-315, 323.4), (-300, 324), (-286, 322.6), (-268, 318), (-252, 320)] + BRIDGE,
    'ponte': [(-167, 300.9), (-160, 299), (-152.5, 291.5), (-147.5, 282.5), (-145, 273), (-144, 263)],
    'lago': [(-111, -365.6), (-100, -366.4), (-88, -366.2), (-78, -364.8), (-70.5, -362.8), (-65.6, -358.8), (-63.2, -352), (-60.6, -344), (-58.6, -336.5), (-58.4, -326)],
    'poco': [(-218.5, -108.2), (-212, -110), (-205, -116.5), (-197, -121.5), (-187, -123), (-178, -120.5), (-171, -115), (-167, -106.5), (-164.8, -97), (-162.4, -88), (-163.8, -80), (-167.2, -72), (-170.5, -64), (-172, -55), (-176, -46), (-181.5, -37.5), (-187, -32), (-192.5, -29.3), (-197, -26.2), (-198.3, -22), (-198.2, -18), (-199.5, -13.5), (-201.5, -8), (-202, -2)],
    'barra': [(-166, 340), (-158, 333), (-148, 322), (-137, 311), (-126, 300), (-118.5, 290), (-116, 280), (-116, 271)],
}
OVER = {'foz', 'cordas', 'farolete'}


def curve(points, step=1.0):
    P = np.array(points, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    fine = []
    for k in range(1, len(P) - 2):
        a, b, c, d = P[k - 1:k + 3]
        for t in np.linspace(0, 1, 24, endpoint=False):
            fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    fine = np.array(fine + [P[-2]])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    marks = np.linspace(0, run[-1], max(2, int(round(run[-1] / step)) + 1))
    return np.stack([np.interp(marks, run, fine[:, 0]), np.interp(marks, run, fine[:, 1])], 1)


def lanes(items):
    out = {}
    for w in items:
        start = w.to if isinstance(w, Span) else w.top
        out[w.name] = curve([tuple(start)] + LANES[w.name])
    return out


def plan(items):
    paths = lanes(items)
    bridge = next(w for w in items if w.name == 'ponte')
    exits, links = [], []
    for w in items:
        solids = w.solids()
        if isinstance(w, Span):
            links.append({'id': w.name, 'solids': solids})
            continue
        up = [w.spots[i] for i in range(len(w.along) - 1, 0, -4)] + list(paths[w.name])
        if w.name in OVER:
            up += [bridge.spots[i] for i in range(0, len(bridge.along), 4)] + list(paths['ponte'])
        at = w.landing()['at']
        exits.append({'id': w.name, 'big': w.big, 'level': w.level, 'mouth': at, 'bearing': round((w.turns[w.gate_at] + 180) % 360, 2), 'out': 45 if w.big else 24 if w.name == 'poco' else 14, 'up': [[round(float(x), 2), round(float(z), 2)] for x, z in up], 'solids': solids})
    return {'exits': exits, 'links': links}


def brief(exits):
    out = []
    for item in exits:
        keep = {key: item[key] for key in ('id', 'big', 'level', 'mouth', 'bearing', 'out')}
        keep['up'] = [[round(x, 1), round(z, 1)] for x, z in item['up'][::2] + item['up'][-1:]]
        out.append(json.dumps(keep, separators=(',', ':')))
    return '[\n' + ',\n'.join(out) + '\n]\n'


if __name__ == '__main__':
    items = ways()
    made = plan(items)
    with open(os.path.join(ROOT, 'dev', 'margens.lanes.json'), 'w', encoding='utf-8', newline='\n') as out:
        out.write(brief(made['exits']))
    if os.path.isdir(os.path.join(ROOT, 'notes', 'margens')):
        with open(os.path.join(ROOT, 'notes', 'margens', 'ways.json'), 'w', encoding='utf-8') as out:
            json.dump(made, out)
    for name, path in lanes(items).items():
        y = LAND.height(path[:, 0], path[:, 1])
        slope = np.degrees(np.arctan(np.abs(np.gradient(y))))
        print(f'{name:10s} {len(path) - 1:4d} m  y {y[0]:.1f} a {y[-1]:.1f}  rampa max {slope.max():.0f}')
