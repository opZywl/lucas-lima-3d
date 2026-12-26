def P(x, z, h, r, profile='tower', **more):
    return {'x': x, 'z': z, 'h': h, 'r': r, 'profile': profile, **more}


HERO, GOOD, MID, FAR = (9600, 2200), (7500, 1650), (6200, 1200), (3100, 650)

STACKS = [
    dict(name='vila_a', at=(112, 548), seed=101, tris=HERO, dip=(0.09, 0.03), beds=(3.2, 9.5), flute=(5.2, 1.7), strata=1.2, turf=dict(thick=1.7, over=2.4, droop=1.9), pillars=[
        P(0, 0, 86, 16.5, 'club', lean=(-5, -5), hook=(-3, -5), stretch=1.35, turn=0.1, sides=7, tilt=(0.03, 0.09), broken=0.12, dome=0.6),
        P(-19, -5, 47, 10.5, 'tower', lean=(-3, -4), stretch=1.2, tilt=(-0.04, 0.08), broken=0.12, dome=0.4),
        P(17, -9, 27, 9, 'tower', lean=(3, -3), tilt=(0.1, 0.14), broken=0.3)]),
    dict(name='vila_b', at=(163, 574), seed=117, tris=GOOD, dip=(0.09, 0.03), beds=(3, 8), flute=(4.6, 1.5), strata=1.15, turf=dict(thick=1.6, over=2.2, droop=1.8), pillars=[
        P(0, 0, 63, 11.5, 'anvil', lean=(-5, -4), hook=(4, -3), sides=7, stretch=1.2, turn=0.9, tilt=(0.05, 0.10), broken=0.12, dome=0.5),
        P(13, 6, 34, 7.5, 'needle', lean=(5, 1), tilt=(0.5, 0.2), broken=0.4)]),
    dict(name='portal', at=(-66, 596), seed=131, tris=(8800, 1900), dip=(-0.14, 0.02), beds=(3, 8), flute=(4.8, 1.4), strata=1.3, turf=dict(thick=1.7, over=2.2, droop=1.9), pillars=[
        P(0, 0, 57, 21, 'mass', stretch=2.7, turn=0.06, lean=(-6, -3), sides=9, tilt=(-0.24, 0.06), broken=0.28, dome=0, band=(0.14, 0.26))],
        holes=[dict(at=(5, -2, 0), yaw=0.1, wide=12.5, spring=20, crown=39, skew=-5, flare=0.12)]),
    dict(name='agulhas', at=(38, 772), seed=145, tris=MID, dip=(0.16, 0.05), beds=(4, 11), flute=(5.2, 1.7), strata=1.2, pillars=[
        P(0, 0, 126, 15, 'needle', lean=(11, 4), sides=6, tilt=(0.7, 0.2), broken=0.55, blocks=(0.5, 0.13)),
        P(-18, 4, 78, 10.5, 'needle', lean=(-7, 3), tilt=(-0.6, 0.3), broken=0.5),
        P(17, -7, 58, 10, 'needle', lean=(7, -2), tilt=(0.6, 0.1), broken=0.4),
        P(-34, 9, 30, 8, 'needle', lean=(-3, 0), tilt=(-0.5, 0.3))]),
    dict(name='gigante_sul', at=(-92, 1010), seed=152, voxel=0.8, tris=FAR, dip=(-0.1, 0.03), beds=(6, 15), flute=(7.5, 2.4), strata=1.8, chip=(6, 1.1), turf=dict(thick=2.4, over=3.2, droop=2.6), pillars=[
        P(0, 0, 148, 25, 'club', lean=(14, -5), hook=(8, -6), stretch=1.3, turn=0.2, sides=7, tilt=(0.16, 0.12), broken=0.3),
        P(-30, 3, 74, 15, 'needle', lean=(-8, 0), tilt=(-0.5, 0.2), broken=0.5)]),
    dict(name='gigante_se', at=(338, 872), seed=163, voxel=0.8, tris=FAR, dip=(0.3, 0.04), beds=(6, 14), flute=(7, 2.1), strata=1.7, chip=(6, 1.0), turf=dict(thick=2.2, over=3.0, droop=2.4), pillars=[
        P(0, 0, 124, 23, 'mass', stretch=1.9, turn=0.35, lean=(16, 2), tilt=(0.72, 0.12), sides=8, broken=0.4, dome=0),
        P(40, 14, 52, 12, 'needle', lean=(4, 2), tilt=(0.5, 0.2))]),
    dict(name='bigorna', at=(-212, 648), seed=11, tris=MID, dip=(-0.12, 0.05), beds=(3, 9), flute=(5, 1.6), strata=1.2, turf=dict(thick=1.8, over=2.4, droop=2.0), pillars=[
        P(0, 0, 70, 17, 'anvil', lean=(-6, -3), hook=(8, -4), sides=7, broken=0.22, tilt=(0.06, 0.12)),
        P(-19, 5, 25, 8.5, 'stub', tilt=(-0.3, 0.2), broken=0.4)]),
    dict(name='foz', at=(-322, 500), seed=172, tris=GOOD, dip=(0.1, -0.06), beds=(3, 8), flute=(4.6, 1.5), strata=1.2, turf=dict(thick=1.6, over=2.2, droop=1.8), pillars=[
        P(0, 0, 55, 14.5, 'club', lean=(6, -5), hook=(4, -4), stretch=1.25, turn=2.4, sides=7, tilt=(-0.06, 0.08), broken=0.14, dome=0.5),
        P(17, 9, 31, 8.5, 'tower', lean=(3, 1), tilt=(0.12, 0.05), broken=0.25)]),
    dict(name='foz_dentes', at=(-398, 452), seed=181, tris=MID, dip=(0.2, 0.1), beds=(3, 8), flute=(4.4, 1.5), strata=1.1, pillars=[
        P(0, 0, 78, 11.5, 'needle', lean=(8, 4), sides=6, tilt=(0.6, 0.1), broken=0.5),
        P(16, 12, 50, 9, 'needle', lean=(6, 4), tilt=(0.5, 0.3), broken=0.4),
        P(-13, -6, 33, 8, 'stub', lean=(-3, 0), tilt=(-0.4, 0.1), broken=0.4)]),
    dict(name='sudoeste', at=(-452, 706), seed=190, voxel=0.8, tris=FAR, dip=(-0.16, 0.05), beds=(5, 13), flute=(6.6, 2.1), strata=1.6, chip=(5.4, 1.0), turf=dict(thick=2.2, over=3.0, droop=2.4), pillars=[
        P(0, 0, 118, 20, 'tower', lean=(12, -8), hook=(7, -5), sides=7, stretch=1.3, tilt=(0.2, 0.15), broken=0.35),
        P(26, 8, 60, 12, 'needle', lean=(8, 0), tilt=(0.4, 0.2), broken=0.4)]),
    dict(name='pescador', at=(388, 520), seed=202, tris=GOOD, dip=(-0.08, 0.06), beds=(2.8, 7.5), flute=(4.4, 1.5), strata=1.15, turf=dict(thick=1.6, over=2.2, droop=1.8), pillars=[
        P(0, 0, 43, 12.5, 'anvil', lean=(-5, -5), hook=(-4, -3), sides=7, stretch=1.2, turn=2.2, tilt=(0.05, 0.09), broken=0.12, dome=0.5),
        P(-15, -8, 18, 7.5, 'stub', tilt=(-0.1, 0.1), broken=0.2)]),
    dict(name='quilha', at=(470, 436), seed=211, tris=MID, dip=(0.34, 0.0), beds=(3, 8), flute=(4.6, 1.4), strata=1.3, turf=dict(thick=1.7, over=2.2, droop=1.8), pillars=[
        P(0, 0, 70, 16, 'mass', stretch=2.1, turn=2.5, lean=(-9, 6), sides=8, tilt=(-0.62, 0.36), broken=0.4, dome=0)]),
    dict(name='mirante_mesa', at=(518, 42), seed=223, tris=HERO, dip=(-0.07, 0.05), beds=(2.8, 7.5), flute=(4.6, 1.5), strata=1.2, turf=dict(thick=1.6, over=2.2, droop=1.8), pillars=[
        P(0, 0, 31, 21, 'mass', stretch=1.45, turn=1.25, lean=(-3, 1), sides=9, tilt=(0.05, 0.0), broken=0.16, dome=1.2, notch=0.22),
        P(17, -21, 45, 10, 'club', lean=(3, -3), tilt=(0.1, 0.05), broken=0.2),
        P(-13, 25, 17, 9, 'stub', tilt=(-0.1, 0.1), broken=0.3)]),
    dict(name='torre', at=(578, -28), seed=239, tris=HERO, dip=(-0.07, 0.05), beds=(4.5, 13), flute=(5, 1.7), strata=1.25, turf=dict(thick=1.7, over=2.4, droop=1.9), pillars=[
        P(0, 0, 82, 14, 'club', lean=(-7, 4), hook=(-5, 3), sides=7, stretch=1.25, turn=1.4, tilt=(0.09, 0.0), broken=0.12, dome=0.5),
        P(3, -17, 52, 9.5, 'tower', lean=(-3, -3), tilt=(0.1, -0.1), broken=0.25)]),
    dict(name='ponte', at=(616, 236), seed=245, voxel=0.72, tris=(9400, 1900), dip=(-0.1, 0.12), beds=(4, 11), flute=(6, 2.0), strata=1.5, chip=(4.6, 0.9), turf=dict(thick=2.0, over=2.6, droop=2.2), pillars=[
        P(22.3, -18.6, 132, 17, 'tower', lean=(-5, 5), sides=7, tilt=(0.1, 0.1), broken=0.25, stretch=1.2, turn=0.7),
        P(-22.3, 18.6, 112, 16, 'tower', lean=(6, -4), sides=7, tilt=(0.1, -0.15), broken=0.25, stretch=1.2, turn=1.2)],
        beams=[dict(a=(18, 84, -15), b=(-17, 80, 14), rise=10, tall=8, wide=7.5, flare=1.9)]),
    dict(name='orgao', at=(652, -138), seed=256, tris=MID, dip=(0.08, 0.16), beds=(5, 13), flute=(5.4, 2.0), strata=0.9, pillars=[
        P(0, 0, 122, 14, 'needle', lean=(5, -9), sides=6, tilt=(0.2, -0.6), broken=0.5, jag=0.05),
        P(-5, 18, 92, 11, 'needle', lean=(-3, 6), tilt=(0.1, 0.6), broken=0.5),
        P(6, -19, 74, 10.5, 'needle', lean=(3, -8), tilt=(0.1, -0.6), broken=0.45),
        P(-10, 34, 44, 9, 'needle', lean=(-3, 4), tilt=(0.2, 0.5), broken=0.4)]),
    dict(name='vela', at=(566, -196), seed=267, tris=MID, dip=(0.02, 0.32), beds=(3.4, 9), flute=(4.8, 1.5), strata=1.3, turf=dict(thick=1.8, over=2.4, droop=2.0), pillars=[
        P(0, 0, 94, 18, 'mass', stretch=2.0, turn=1.5, lean=(2, 13), sides=8, tilt=(-0.1, 0.78), broken=0.38, dome=0)]),
    dict(name='gigante_leste', at=(1010, -40), seed=278, voxel=0.8, tris=FAR, dip=(-0.05, -0.12), beds=(6, 15), flute=(7.5, 2.4), strata=1.8, chip=(6, 1.1), turf=dict(thick=2.4, over=3.2, droop=2.6), pillars=[
        P(0, 0, 150, 26, 'club', lean=(-6, 14), hook=(-5, 9), stretch=1.3, turn=1.4, sides=7, tilt=(0.12, 0.16), broken=0.3),
        P(4, -34, 82, 15, 'needle', lean=(0, -9), tilt=(0.1, -0.5), broken=0.5)]),
    dict(name='salao', at=(-508, -408), seed=289, tris=HERO, dip=(0.06, -0.08), beds=(3.4, 9.5), flute=(5.2, 1.8), strata=1.25, turf=dict(thick=1.8, over=2.5, droop=2.0), pillars=[
        P(0, 0, 80, 18, 'club', lean=(6, -3), hook=(5, 0), sides=8, stretch=1.35, turn=1.5, tilt=(-0.07, 0.03), broken=0.10, dome=0.6),
        P(14, 22, 49, 10.5, 'tower', lean=(3, 4), tilt=(-0.1, 0.06), broken=0.14),
        P(15, -20, 30, 9.5, 'stub', lean=(2, -3), tilt=(-0.1, -0.1), broken=0.3)]),
    dict(name='moinho', at=(-556, -474), seed=295, tris=GOOD, dip=(0.06, -0.08), beds=(3.2, 9), flute=(4.8, 1.6), strata=1.2, turf=dict(thick=1.7, over=2.3, droop=1.9), pillars=[
        P(0, 0, 92, 12.5, 'club', lean=(6, 6), hook=(4, 3), sides=7, stretch=1.2, turn=0.6, tilt=(-0.05, -0.04), broken=0.12, dome=0.5),
        P(-6, -15, 56, 9, 'needle', lean=(-3, -5), tilt=(0.1, -0.5), broken=0.4)]),
    dict(name='arco_oeste', at=(-598, 158), seed=307, tris=(7200, 1500), dip=(0.05, 0.16), beds=(3, 8.5), flute=(4.8, 1.5), strata=1.3, turf=dict(thick=1.7, over=2.2, droop=1.9), pillars=[
        P(0, 0, 60, 20, 'mass', stretch=2.8, turn=1.45, lean=(3, 5), sides=9, tilt=(0.05, 0.3), broken=0.3, dome=0, band=(0.14, 0.26))],
        holes=[dict(at=(0, -2, 8), yaw=1.45, wide=10.5, spring=17, crown=37, skew=4, flare=0.1), dict(at=(0, -2, -21), yaw=1.6, wide=5.5, spring=7, crown=17, flare=0.1)]),
    dict(name='gigante_oeste', at=(-742, 62), seed=318, voxel=0.7, tris=(4800, 900), dip=(0.12, 0.04), beds=(5, 13), flute=(6.4, 2.1), strata=1.6, chip=(5.2, 1.0), turf=dict(thick=2.2, over=3.0, droop=2.4), pillars=[
        P(0, 0, 128, 20, 'anvil', lean=(8, -6), hook=(9, -4), sides=7, stretch=1.25, turn=1.4, tilt=(-0.14, 0.05), broken=0.28),
        P(6, 26, 58, 12, 'needle', lean=(3, 5), tilt=(-0.1, 0.5), broken=0.45)]),
    dict(name='vulto_oeste', at=(-930, -214), seed=329, voxel=0.8, tris=FAR, dip=(-0.06, 0.12), beds=(6, 15), flute=(7.5, 2.4), strata=1.8, chip=(6, 1.1), turf=dict(thick=2.4, over=3.2, droop=2.6), pillars=[
        P(0, 0, 146, 22, 'needle', lean=(6, 16), sides=6, tilt=(-0.1, 0.8), broken=0.5),
        P(4, -30, 96, 15, 'needle', lean=(3, -9), tilt=(0.1, -0.7), broken=0.5),
        P(-2, 30, 60, 13, 'needle', lean=(0, 8), tilt=(0.1, 0.6), broken=0.45)]),
    dict(name='noroeste', at=(-566, -262), seed=340, tris=MID, dip=(0.14, -0.05), beds=(4, 11), flute=(5.2, 1.8), strata=1.2, turf=dict(thick=1.8, over=2.4, droop=2.0), pillars=[
        P(0, 0, 104, 15, 'tower', lean=(8, -6), hook=(5, -4), sides=7, tilt=(0.2, -0.25), broken=0.4, stretch=1.3, turn=0.5),
        P(-12, 17, 66, 10, 'needle', lean=(-4, 6), tilt=(-0.4, 0.5), broken=0.5)]),
    dict(name='norte_a', at=(-352, -604), seed=351, voxel=0.7, tris=(4200, 900), dip=(0.1, 0.05), beds=(5, 12), flute=(6, 2.0), strata=1.5, chip=(5, 0.9), turf=dict(thick=2.0, over=2.8, droop=2.2), pillars=[
        P(0, 0, 112, 18, 'tower', lean=(-8, 6), hook=(-6, 5), sides=7, tilt=(0.2, -0.2), broken=0.4, stretch=1.2),
        P(20, 6, 62, 11, 'needle', lean=(6, 2), tilt=(0.5, 0.1), broken=0.5)]),
    dict(name='nordeste', at=(556, -346), seed=362, tris=(7200, 1600), dip=(-0.1, 0.06), beds=(3.2, 9), flute=(5, 1.6), strata=1.2, turf=dict(thick=1.8, over=2.5, droop=2.0), pillars=[
        P(0, 0, 74, 14, 'club', lean=(-7, 3), hook=(-4, 4), sides=7, stretch=1.25, turn=1.5, tilt=(0.06, 0.0), broken=0.14, dome=0.5),
        P(14, -15, 46, 9.5, 'needle', lean=(4, -5), tilt=(0.4, -0.4), broken=0.4)])
]

BY_NAME = {s['name']: s for s in STACKS}
