import json
import os
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

import toy_neat as N
import toy_parts as T
import toy_shade as S
import toy_store as D
import toy_view as V
from toy_sdf import F, compact, surface

BY = {p.name: p for p in T.PARTS}
HOME = (-1.35, -0.12, -2.25), (1.35, 3.45, 2.25)
LOOSE = ('coil', 'axle', 'steering', 'sleeve', 'forearm', 'hand')
BROAD = ('shell', 'door', 'hood', 'roof', 'stripe', 'stripe_door')
SMALL = ('seal', 'seam', 'wiper', 'mirror', 'handle', 'lens', 'badge', 'whip', 'flap', 'knobs', 'strings', 'phones', 'snorkel', 'rack', 'bar')
WHOLE = ('tyre', 'damper')
INKED = ('badge', 'cover_mark', 'cargo_lucas_mark', 'charm_mark', 'cargo_lucas_dust')
SOFT = np.array([0.08, 0.13, 0.2, 0.3, 0.45])


def group(part):
    return 'wheel' if part.bone in ('wheel', 'coil', 'axle') else part.name.split('_')[1] if part.name.startswith('cargo_') else 'car'


def hidden(part, v):
    lo, hi = np.array(part.lo), np.array(part.hi)
    p = tuple(v[:, k] for k in range(3))
    under = np.zeros(len(v), bool)
    for q in T.PARTS:
        if q.f is None or q.name in INKED or q.name == part.name or q.bone != part.bone or q.keep is not None or q.name.startswith('lens') or q.name == 'shell' and part.name == 'engine':
            continue
        if group(q) != group(part) or (np.array(q.hi) < lo).any() or (np.array(q.lo) > hi).any():
            continue
        near = ((v > np.array(q.lo)) & (v < np.array(q.hi))).all(1)
        if near.any():
            under[near] |= q.f(tuple(c[near] for c in p)) < -0.005
    return under


def make(name, coarse=1.0):
    part = BY[name]
    total = 0
    D.drop('raw', name)
    D.drop('neat', name)
    if part.f is not None:
        v, t, n = surface(part.f, part.lo, part.hi, part.h * coarse)
        n = N.smoothed(name, v, n)
        drop = np.zeros(len(t), bool) if part.keep is None else ~part.keep(tuple(v[:, k] for k in range(3)))[t].all(1)
        drop |= hidden(part, v)[t].all(1)
        v, t, n = compact(v, t[~drop], n)
        D.save('raw', name, v, t, n)
        total = len(t)
    clean = N.neat(name)
    if clean:
        v, t, n = clean
        if name not in WHOLE:
            v, t, n = compact(v, t[~hidden(part, v)[t].all(1)], n)
        D.save('neat', name, v, t, n)
        total = len(t)
    return name, total


def air_of(kind, broad=False):
    if kind == 'wheel':
        air = S.Air((-0.75, -0.7, -0.7), (0.75, 0.7, 0.7), 0.018)
        for p in T.PARTS:
            if p.bone == 'wheel':
                air.add(p.f, p.lo, p.hi)
        return air
    air = S.Air(*HOME)
    air.floor(0.0)
    for p in T.PARTS:
        if p.f is None or p.keep is not None or group(p) not in ('car', kind) or p.bone in LOOSE or (broad and p.name.startswith(SMALL)):
            continue
        air.add(p.f, p.lo, p.hi)
    for x in (-T.SEAT, T.SEAT):
        for z in (-T.AXLE, T.AXLE):
            air.add(T.W.tyre, *T.RIM, (x, T.R, z))
    return air


def shade(kind):
    air = air_of(kind)
    wide = air_of(kind, True) if kind == 'car' else air
    for p in T.PARTS:
        if group(p) != kind:
            continue
        for folder in ('raw', 'neat'):
            if not D.has(folder, p.name):
                continue
            v, t, n, _ = D.load(folder, p.name)
            if p.bone in LOOSE or p.keep is not None:
                ao = np.ones(len(v), F)
            elif kind == 'wheel':
                ao = S.openness(air, v, n, S.REACH * 0.55, 1.15, 0.01)
            elif N.base_of(p.name) in BROAD:
                ao = S.openness(wide, v, n, SOFT, 1.25, 0.02)
            else:
                ao = S.openness(air, v, n, power=1.25)
            D.save(folder, p.name, v, t, n, ao ** 1.15)
    return kind


GLOSS = {'main': 0.5, 'trim': 0.5, 'steel': 0.45, 'glass': 0.2, 'shine': 0.2, 'red': 0.3, 'amber': 0.3, 'lens': 0.3}


def spun(v, n, x, y, z, flip=False, turn=0.0, lie=False):
    def go(q):
        c, s = np.cos(turn), np.sin(turn)
        q = np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1)
        if flip:
            q = q * np.array([-1, 1, -1], F)
        if lie:
            q = np.stack([-q[:, 2], q[:, 1], q[:, 0]], 1)
        return q
    return (go(v) + np.array([x, y, z], F)).astype(F), go(n).astype(F)


def posed(v, n, where, lean):
    c, s = np.cos(lean), np.sin(lean)
    go = lambda q: np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1).astype(F)
    return go(v) + np.array(where, F), go(n)


def arm(v, n, bone, side):
    shoulder = np.array([T.I.SIT[0] + side * 0.17, T.I.SIT[1] + 0.35, T.I.SIT[2] - 0.03])
    grip = np.array([side * 0.13, 0.1, 0.03])
    c, s = np.cos(T.I.LEAN), np.sin(T.I.LEAN)
    hand = np.array(T.I.WHEEL) + np.array([grip[0], grip[1] * c - grip[2] * s, grip[1] * s + grip[2] * c])
    line = hand - shoulder
    reach = np.linalg.norm(line)
    half = min(reach, 2 * T.I.ARM * 0.995) / 2
    out = np.array([side * 0.7, -0.7, 0.1])
    out -= line * (out @ line) / reach ** 2
    out /= np.linalg.norm(out)
    elbow = shoulder + line / 2 + out * np.sqrt(max(T.I.ARM ** 2 - half ** 2, 0))
    a, b = {'sleeve': (shoulder, elbow), 'forearm': (elbow, hand), 'hand': (hand, hand + (hand - elbow))}[bone]
    down = (a - b) / np.linalg.norm(b - a)
    x = np.cross(down, [0, 0, 1.0])
    x /= np.linalg.norm(x)
    m = np.stack([x, down, np.cross(x, down)], 1)
    return (v @ m.T + a).astype(F), (n @ m.T).astype(F)


def scene(folder, cargo=None, glow=False, only=None, skip=(), glass=0.5):
    s = V.Scene()
    for p in T.PARTS:
        if (only and not p.name.startswith(only)) or p.name.startswith(tuple(skip) or '~') or (p.name.startswith('cargo_') and group(p) != cargo):
            continue
        v, t, n, ao = D.load(folder, p.name)
        ink = V.linear(T.INKS[p.ink])
        shine = ink * 1.6 if glow and p.name.startswith('lens') else ink * 0.25 if p.name.startswith('lens') else None
        spots = [(v, n)]
        if p.bone == 'wheel':
            spots = [spun(v, n, x * T.SEAT, T.R, z * T.AXLE, x < 0, 0.3 + 0.5 * z) for x in (-1, 1) for z in (-1, 1)]
            if p.name in ('tyre', 'tread'):
                spots.append(spun(v * np.array(T.SPARE_SIZE, F), n, *T.G.SPARE, lie=True, turn=0.2))
        if p.bone == 'coil':
            spots = [(v + np.array([x * 0.5, 0.78, z * T.AXLE], F), n) for x in (-1, 1) for z in (-1, 1)]
        if p.bone == 'axle':
            spots = [(v + np.array([0, T.R, z * T.AXLE], F), n) for z in (-1, 1)]
        if p.bone == 'steering':
            spots = [posed(v, n, T.I.WHEEL, T.I.LEAN)]
        if p.bone in ('sleeve', 'forearm', 'hand'):
            spots = [arm(v, n, p.bone, side) for side in (-1, 1)]
        for a, b in spots:
            s.add(a, t, b, ink, ao, shine, GLOSS.get(p.ink, 0.85), glass if p.ink == 'glass' else 1.0)
    return s.close()


VIEWS = {
    'rear34': ((-3.9, 2.5, 6.2), (0, 1.1, 0), 27),
    'chase': ((0.0, 2.6, 7.6), (0, 1.2, 0), 26),
    'front34': ((-4.4, 1.7, -5.6), (0, 1.12, 0), 27),
    'front': ((0, 1.3, -8), (0, 1.15, 0), 22),
    'side': ((-9, 1.4, 0), (0, 1.2, 0), 23),
    'top34': ((4.2, 5.0, 4.6), (0, 1.0, 0), 27),
    'right34': ((4.8, 1.6, -4.8), (0, 1.12, 0), 27),
    'low': ((-3.0, 0.5, -4.6), (0, 1.0, -0.2), 32),
    'under': ((-3.0, -3.2, 3.6), (0, 0.8, 0), 32),
    'driver': ((-0.36, 1.62, 0.12), (-0.25, 1.25, -1.6), 70),
    'inside': ((0.75, 1.72, 0.35), (-0.3, 1.25, -0.3), 60),
    'nose': ((-1.5, 1.4, -3.9), (0, 1.0, -1.4), 34),
    'tail': ((-1.4, 1.5, 3.9), (0, 1.0, 1.4), 34),
    'wheel': ((-2.6, 0.8, -2.2), (-0.8, 0.55, -1.3), 30),
    'load': ((0.9, 3.5, 5.2), (0.05, 2.62, 0.7), 24),
    'load_side': ((-4.6, 3.6, 2.6), (0.0, 2.62, 0.6), 24),
}


def pictures(names, folder, mood='lucas', size=(640, 420), path='toy.jpg', columns=2, **more):
    s = scene(folder, **more)
    moods = mood.split(',')
    jobs = [(s, one, *VIEWS[name], size, 1.4, name != 'under') for one in moods for name in names]
    with ProcessPoolExecutor(min(4, len(jobs))) as pool:
        shots = list(pool.map(V.shot, jobs))
    V.sheet(shots, columns, os.path.join(D.NOTES, path))
    return len(s.t)


if __name__ == '__main__':
    args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
    on = lambda key, default='1': args.get(key, default) == '1'
    only = args.get('only')
    names = [p.name for p in T.PARTS if not only or any(p.name.startswith(k) for k in only.split(','))]
    if on('mesh'):
        start = time.time()
        with ProcessPoolExecutor(int(args.get('jobs', 5))) as pool:
            rows = list(pool.map(make, names, [float(args.get('coarse', 1))] * len(names)))
        print(f'{len(rows)} pecas, {sum(r[1] for r in rows)} triangulos, {time.time() - start:.1f}s')
    if on('shade'):
        start = time.time()
        kinds = sorted({group(BY[n]) for n in names})
        with ProcessPoolExecutor(3) as pool:
            print('sombra', list(pool.map(shade, kinds)), f'{time.time() - start:.1f}s')
    os.makedirs(D.OUT, exist_ok=True)
    with open(os.path.join(D.OUT, 'parts.json'), 'w') as f:
        json.dump({'parts': [{'name': p.name, 'ink': p.ink, 'bone': p.bone} for p in T.PARTS], 'inks': list(T.INKS), 'colours': T.INKS, 'places': T.PLACES}, f)
    if on('slim'):
        subprocess.run(['node', os.path.join(D.ROOT, 'dev', 'carro.slim.mjs')], check=True)
    if on('pack', '0'):
        subprocess.run(['node', os.path.join(D.ROOT, 'dev', 'carro.pack.mjs')], check=True)
    if args.get('view'):
        start = time.time()
        count = pictures(args['view'].split(','), args.get('from', 'slim'), args.get('mood', 'lucas'), path=args.get('out', 'toy.jpg'), columns=int(args.get('cols', 2)), glow=on('glow', '0'), cargo=args.get('cargo'), skip=tuple(filter(None, args.get('skip', '').split(','))))
        print(f'{count} triangulos na cena, vistas {time.time() - start:.1f}s')
