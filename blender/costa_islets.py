from costa_gear import *
from costa_hull import *
from costa_plan import P, BY_NAME
from costa_mesh import stand

ISLETS = [
    dict(name='ilha_palmas', at=(-104, 474), seed=401, voxel=0.45, tris=(2400, 900), dip=(0.05, 0.04), beds=(1.6, 4), flute=(3.2, 0.9), strata=0.9, chip=(2.6, 0.5), deep=7, shelf=4.5, spill=9, boulders=26, boulder=2.4, turf=dict(thick=0.9, over=1.2, droop=0.8, low=2.4), pillars=[
        P(0, 0, 6.4, 9.5, 'mass', stretch=1.6, turn=0.4, sides=9, dome=1.6, broken=0.3, notch=0.25),
        P(11, 5, 3.6, 5.5, 'stub', broken=0.35, tilt=(-0.1, 0))]),
    dict(name='ilha_farol', at=(262, 452), seed=411, voxel=0.45, tris=(2400, 800), dip=(0.12, 0.04), beds=(1.6, 4.5), flute=(3.4, 1.0), strata=1.0, chip=(2.6, 0.5), deep=8, shelf=4, spill=8, boulders=26, boulder=2.6, turf=dict(thick=1.0, over=1.3, droop=0.9, low=3.0), pillars=[
        P(0, 0, 10.5, 8.0, 'tower', stretch=1.4, turn=2.2, sides=8, dome=1.0, broken=0.3, tilt=(0.12, 0.06), notch=0.24),
        P(-9, 5, 4.6, 5.0, 'stub', broken=0.3)]),
    dict(name='ilha_pinheiros', at=(74, -572), seed=421, voxel=0.5, tris=(2800, 900), dip=(-0.08, 0.05), beds=(2, 5), flute=(3.6, 1.1), strata=1.0, chip=(2.8, 0.55), deep=8, shelf=4, spill=8, boulders=26, boulder=2.8, turf=dict(thick=1.1, over=1.4, droop=1.0, low=3.0), pillars=[
        P(0, 0, 12.5, 10.5, 'mass', stretch=1.5, turn=0.2, sides=9, dome=1.6, broken=0.3, notch=0.24, tilt=(0.05, 0.1)),
        P(-13, 4, 6.5, 6, 'stub', broken=0.3)]),
    dict(name='ilha_neve', at=(-150, -596), seed=431, voxel=0.5, tris=(2200, 700), dip=(0.1, 0.05), beds=(2, 5), flute=(3.6, 1.1), strata=1.0, chip=(2.8, 0.55), deep=8, shelf=4, spill=8, boulders=22, boulder=2.6, turf=dict(thick=1.1, over=1.4, droop=1.0, low=3.0), pillars=[
        P(0, 0, 17, 7.5, 'tower', stretch=1.3, turn=1.2, sides=8, dome=1.0, broken=0.3, tilt=(-0.12, 0.1)),
        P(8, 6, 7, 5.5, 'stub', broken=0.3)]),
    dict(name='ilha_nascente', at=(520, -99), seed=481, voxel=0.42, tris=(3000, 900), dip=(-0.28, 0.1), beds=(1.7, 4.2), flute=(3.2, 0.9), strata=1.1, chip=(2.6, 0.55), deep=7, shelf=3.0, spill=7, boulders=22, boulder=2.4, turf=dict(thick=0.9, over=1.1, droop=0.8, low=3.0), pillars=[
        P(0, 0, 13, 6.2, 'club', lean=(5.0, -1.6), hook=(2.5, -0.8), stretch=1.5, turn=0.2, sides=7, tilt=(-0.24, 0.05), broken=0.16, dome=0.5),
        P(-8.5, 3, 7.5, 4.6, 'stub', lean=(1.5, 0), tilt=(-0.2, 0.05), broken=0.25),
        P(9.5, 5, 4.6, 3.6, 'stub', tilt=(-0.18, 0.1), broken=0.3),
        P(-1, -8.5, 5.4, 4.0, 'stub', tilt=(-0.2, 0), broken=0.3)]),
    dict(name='baleia', at=(300, 391), seed=441, form='whale', rock='rock_cliff', voxel=0.4, tris=(5600, 420), heading=(-0.62, 0.784), tail=-20.5, twist=0.95, dip=(0.05, 0.1), beds=(1.4, 3.6), flute=(3.0, 0.7), strata=0.7, chip=(2.4, 0.4), deep=6, shelf=0.5, spill=4, boulders=7, boulder=0.9, turf=dict(thick=0.5, over=0.4, droop=0.35, low=5.1, slope=0.75), pillars=[
        P(4.0, -5.0, 14, 14.5, 'mass')])]

SMALL = dict(at=(0, 0), form='shards', rock='rock_cliff', voxel=0.26, turf=False, beds=(0.7, 1.9), flute=(1.9, 0.5), strata=0.8, chip=(1.6, 0.4), deep=3.5, spill=3.0)

ROCKS = [
    dict(SMALL, name='pedra_mar_a', seed=451, tris=(760, 0), dip=(-0.12, 0.62), shelf=0.5, boulders=7, boulder=1.0, pillars=[P(0, 0, 5.5, 5.4, 'mass')], shards=[
        (0, 0.6, 0, 2.7, 1.9, 0.12, -0.62), (2.7, 0.2, 1.1, 1.9, 1.7, 0.1, -0.55), (-2.8, 0.1, 0.4, 1.7, 1.5, 0.05, -0.7), (0.8, -0.1, -2.6, 1.6, 1.3, 0.2, -0.6), (4.6, -0.2, -0.6, 1.2, 1.4, 0.0, -0.5)]),
    dict(SMALL, name='pedra_mar_b', seed=463, tris=(860, 0), dip=(0.5, 0.15), shelf=0.6, boulders=8, boulder=1.1, pillars=[P(0.8, 0, 9.0, 5.2, 'mass')], shards=[
        (0, 2.2, 0, 2.3, 3.2, 0.34, 0.08), (-1.9, 0.8, 1.7, 1.8, 2.6, 0.42, 0.05), (2.2, 0.4, -1.5, 1.7, 2.0, 0.3, 0.12), (1.4, 0, 2.5, 1.4, 1.6, 0.5, 0.0), (-2.6, -0.1, -1.6, 1.4, 1.3, 0.4, 0.2)]),
    dict(SMALL, name='pedra_mar_c', seed=479, tris=(860, 0), dip=(0.45, 0.35), shelf=0.6, boulders=9, boulder=1.1, pillars=[P(0.4, 0, 8.0, 5.6, 'mass')], shards=[
        (0.3, 1.0, 0.2, 2.35, 2.5, -0.62, -0.42), (2.9, 0.3, 1.6, 1.9, 1.9, -0.6, -0.3), (-3.1, 0.2, -1.0, 1.8, 1.3, -0.4, -0.36), (0.9, 0.0, -2.9, 1.5, 1.3, -0.35, -0.3), (-0.8, -0.1, 2.9, 1.4, 1.1, -0.5, -0.2)])]

for spec in ISLETS + ROCKS:
    BY_NAME[spec['name']] = spec

SCATTER = [
    ('pedra_mar_a', 214, 385, 0.4, 0.8), ('pedra_mar_c', 226, 372, 1.8, 1.0), ('pedra_mar_b', 236, 374, 2.9, 0.9), ('pedra_mar_c', 247, 371, 0.7, 1.2), ('pedra_mar_a', 262, 366, 5.0, 1.0), ('pedra_mar_b', 276, 355, 1.2, 1.1), ('pedra_mar_a', 288, 338, 3.3, 1.2), ('pedra_mar_c', 296, 325, 0.3, 1.2),
    ('pedra_mar_b', 306, 312, 2.2, 1.3), ('pedra_mar_a', 318, 299, 0.9, 1.3), ('pedra_mar_c', 344, 286, 4.0, 1.4), ('pedra_mar_b', 372, 262, 1.4, 1.5),
    ('pedra_mar_a', -166, 366, 2.6, 1.0), ('pedra_mar_c', -176, 380, 1.0, 1.2), ('pedra_mar_b', -160, 392, 3.6, 1.1), ('pedra_mar_a', -212, 394, 0.2, 1.4), ('pedra_mar_c', -228, 402, 2.0, 1.4), ('pedra_mar_b', -246, 398, 5.2, 1.5),
    ('pedra_mar_a', 92, 470, 1.1, 1.6), ('pedra_mar_c', 104, 462, 3.0, 1.5), ('pedra_mar_b', -120, 556, 0.6, 1.8), ('pedra_mar_a', -26, 640, 4.4, 1.8), ('pedra_mar_c', 210, 612, 2.5, 1.7), ('pedra_mar_a', 420, 484, 5.6, 1.7), ('pedra_mar_b', 430, 470, 0.5, 1.5),
    ('pedra_mar_b', 486, 118, 1.9, 1.7), ('pedra_mar_a', 474, 134, 3.8, 1.5), ('pedra_mar_c', 540, 104, 0.2, 1.7),
    ('pedra_mar_a', -540, -10, 1.3, 1.8), ('pedra_mar_c', -528, -120, 0.4, 1.6), ('pedra_mar_b', -546, 92, 2.7, 1.8), ('pedra_mar_a', -566, 214, 5.0, 1.8), ('pedra_mar_c', -300, -560, 3.1, 1.8), ('pedra_mar_b', 20, -590, 0.9, 1.7), ('pedra_mar_a', 130, -556, 4.2, 1.7), ('pedra_mar_c', 260, -580, 2.2, 1.8),
    ('pedra_mar_a', -473, 69, 0.7, 1.7), ('pedra_mar_b', -472, 85, 2.2, 2.6), ('pedra_mar_c', -469, 101.5, 0.5, 2.0), ('pedra_mar_a', -459, 127, 3.4, 1.6)]


def tatter(p, at, wide, drop, m='canvas', strips=6):
    x0, y0, z0 = at
    for u in range(strips):
        long_ = drop * p.rng.uniform(0.45, 1.1)
        rows = []
        for v in np.linspace(0, 1, 5):
            lean = 0.45 * math.sin(v * 2.6 + u * 1.3)
            pinch = 1 - 0.55 * v * p.rng.uniform(0.6, 1)
            middle = x0 + wide * ((u + 0.5) / strips - 0.5)
            half = wide / strips * 0.52 * pinch
            rows.append([(middle - half, y0 - long_ * v, z0 + lean * v), (middle + half, y0 - long_ * v - 0.12 * v, z0 + lean * v + 0.1)])
        for flip in (False, True):
            p.sheet(m, rows, flip=flip)


def wreck(b, at=(-143.0, 362.5), yaw=1.05):
    p = Pile(503)
    h = Hull(19.5, 5.6, 2.1, 1.0, bow=2.6, stern=1.6, rake=1.7, strakes=9, stations=16, lap=0.07, full=2.7)
    y = b.ground(*at) + 0.62
    with p.at((at[0], y, at[1]), yaw, 0.055, 0.36):
        ts, ss = np.linspace(0, 1, 17), np.linspace(0, 1, 10) ** 0.82
        for side in (-1, 1):
            for i in range(9):
                k = 0
                while k < 16:
                    run = p.rng.randint(2, 6)
                    bite = max(0.0, 1 - abs((k + run / 2) / 16 - (0.62 if side < 0 else 0.3)) / 0.2)
                    gone = 0.02 + 0.03 * i + bite * (0.95 if i > 3 else 0.25)
                    if p.rng.random() > gone:
                        part = ts[k:min(k + run, 16) + 1]
                        slip = p.rng.uniform(-0.03, 0.05)
                        low = [h.point(t, ss[i], side, 0.07 + slip) for t in part]
                        high = [h.point(t, min(ss[i + 1] * 1.015, 1), side, slip) for t in part]
                        for flip in (False, True):
                            p.sheet('planks_weathered', [low, high], flip=flip)
                        p.sheet('planks_weathered', [[h.point(t, ss[i], side, slip) for t in part], low], flip=side < 0)
                    k += run
        head, tail = h.spine(p, 0.38, 0.56)
        curl(p, head, size=1.55, w=0.38, thick=0.74, turns=1.1, steps=16)
        p.timber(DARK, [tail - (0, 0.6, 0), tail + (0, 0.6, 0.2), tail + (0.1, 1.5, 0.1)], [0.36, 0.3, 0.12], [0.5, 0.4, 0.16], up=(1, 0, 0))
        for t in np.linspace(0.09, 0.91, 15):
            for side in (-1, 1):
                top = p.rng.uniform(0.86, 1.24)
                path = [np.array(h.point(t, s, side, -0.13)) for s in np.linspace(0.05, top, 6)]
                p.timber(DARK, path, 0.2, [0.28, 0.28, 0.25, 0.22, 0.18, 0.12], up=(0, 0, 1))
        for t in (0.22, 0.38, 0.74):
            x, y_, z = h.point(t, 0.9)
            headed(p, (-x - 0.1, y_ * 0.86, z), (x + 0.1, y_ * 0.86, z), 0.26, 0.28)
        for t0, t1, x0, x1 in ((0.68, 0.9, -1.4, -0.9), (0.66, 0.92, -0.5, -0.2), (0.7, 0.93, 0.4, 0.3), (0.12, 0.3, -0.9, -1.0), (0.1, 0.33, 0.2, 0.1)):
            u, v = h.point(t0, 0.3), h.point(t1, 0.3)
            p.block('planks_weathered', (0.42, 0.08, abs(u[2] - v[2])), ((x0 + x1) / 2, 1.05, (u[2] + v[2]) / 2), p.rng.uniform(-0.06, 0.06), roll=p.rng.uniform(-0.1, 0.1), lids='tb')
        foot, knee, top = np.array((0.2, 0.2, 0.4)), np.array((-0.5, 5.4, 0.9)), np.array((-1.1, 10.2, 1.4))
        p.tube(DARK, [foot, (foot + knee) / 2, knee, top], [0.34, 0.32, 0.29, 0.2], 8, True)
        for y_ in (1.6, 1.9, 5.0):
            q = foot + (knee - foot) * (y_ - foot[1]) / (knee[1] - foot[1])
            with p.at(tuple(q)):
                p.lathe(ROPE, [(0.36, 0), (0.4, 0.08), (0.36, 0.17)], 8)
        a, c = np.array((-4.6, 8.0, 0.2)), np.array((2.9, 9.6, 2.2))
        p.tube(DARK, [a, (a + c) / 2 + (0, 0.12, 0), c], [0.09, 0.17, 0.09], 6, True)
        with p.at(tuple((a + c) / 2), -math.atan2(c[2] - a[2], c[0] - a[0]), roll=math.atan2(c[1] - a[1], math.hypot(c[0] - a[0], c[2] - a[2]))):
            tatter(p, (-0.3, -0.05, -0.12), 6.4, 4.4)
        for q, z in ((-2.2, 5.5), (2.3, 5.0), (2.2, -4.0)):
            p.rope(tuple(top - (0, 0.4, 0)), (q, 2.0, z), 0.5, 0.05, 3, 5)
    for x, z, turn, long_ in ((-133.4, 349.6, 0.7, 3.4), (-136.2, 351.6, 2.2, 2.4), (-131.0, 353.2, 1.4, 2.0)):
        p.block('planks_weathered', (0.36, 0.09, long_), (x, b.ground(x, z) + 0.03, z), turn, roll=p.rng.uniform(-0.12, 0.12), pitch=p.rng.uniform(-0.04, 0.04), lids='tb')
    b.add(p.objects('naufragio', 40), slice=0)
    b.collider('box', (at[0], b.ground(*at) + 1.2, at[1]), half=(2.6, 1.8, 8.6), yaw=yaw, surface='wood')
    return p.triangles


def driftwood(b):
    p = Pile(511)
    path = curve([(-2.6, 0.18, 0.1), (-1.0, 0.24, -0.12), (0.8, 0.2, 0.1), (2.4, 0.42, 0.35), (3.1, 0.9, 0.6)], 3)
    p.tube('wood_plain', path, np.linspace(0.27, 0.09, len(path)), 7, True)
    for a, c, r in (((-0.6, 0.3, -0.1), (-0.2, 1.05, -0.75), 0.09), ((1.2, 0.3, 0.12), (1.9, 0.75, -0.6), 0.08), ((-2.5, 0.2, 0.1), (-3.1, 0.75, -0.3), 0.12), ((-2.5, 0.2, 0.1), (-3.2, 0.35, 0.55), 0.11), ((-2.4, 0.15, 0.1), (-3.0, -0.1, 0.0), 0.12)):
        p.tube('wood_plain', [a, (np.array(a) + c) / 2 + (0, 0.05, 0), c], [r, r * 0.7, r * 0.3], 5)
    b.proto('tronco_mar', p.objects('tronco_mar', 60), reach=220, slice=0)
    for x, z, yaw, scale in ((-170, 341, 0.5, 1.0), (-138, 346, 2.7, 1.15), (-126, 344, 1.4, 0.8), (150, 345, 3.0, 1.0), (178, 341, 0.9, 1.2), (190, 344, 2.2, 0.8), (-158, 347, 4.4, 0.9)):
        b.place('tronco_mar', (x, b.ground(x, z) - 0.04, z), yaw, scale)


def islets(b):
    for spec in ISLETS:
        b.add(stand(spec), slice=0)
    for spec in ROCKS:
        b.proto(spec['name'], stand(spec), slice=0)
    for name, x, z, yaw, scale in SCATTER:
        b.place(name, (x, 0, z), yaw, scale)
    log(f'naufragio {wreck(b)} triangulos')
    driftwood(b)
    b.point('smoke', (296.7, 6.5, 395.2), size=0.6, kind='spout')
    b.point('spark', b.on(244.5, 357.0, 1.0))
    b.point('spark', b.on(-152.0, 343.5, 1.0))
    b.point('spark', b.on(341.0, 236.0, 1.0))
