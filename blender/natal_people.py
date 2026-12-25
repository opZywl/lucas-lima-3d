from natal_scenes import *
from natal_hall import brazier


def ring_path(r, n, start=0.0):
    return [polar(start + q * 360 / n, r) for q in range(n)]


def beside(points, off):
    p = np.asarray(points, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    there, back = p + n * off, (p - n * off)[::-1]
    return [tuple(q) for q in np.vstack([there, back])]


def walks(v):
    v.walk(ring_path(24.05, 30), 4)
    v.walk(ring_path(23.5, 30, 6.0)[::-1], 3)
    v.walk(beside([(-25.0, -327.2), (-36.0, -327.0), (-50.0, -326.5), (-60.0, -326.0)], 3.0), 3)
    v.walk(beside([(25.0, -327.2), (36.0, -327.0), (50.0, -326.5), (59.0, -326.0)], 3.0), 2)
    v.walk(beside([polar(-126, 24.5), polar(-126, 36), polar(-126, 48), (-52.0, -367.4)], 2.9), 2)
    v.walk(beside([polar(109, 24.5), polar(109, 34), polar(109, 45), (53.0, -347.8)], 2.1), 2)


def brazier_proto(v):
    c = Clay(63)
    brazier(c, 0, 0, 1.0, 0.52)
    mound(c, 0, 0, 0, 0.8, 0.75, 0.12, n=8, rings=2, seed=3)
    v.proto('braseiro', c, reach=120, solids=[{'shape': 'cylinder', 'at': (0, 0.55, 0), 'radius': 0.5, 'height': 1.1, 'surface': 'metal'}])


def braziers(v):
    for q, (x, z) in enumerate((polar(-34, 27.6), polar(33, 27.6), (-59.2, -363.2), (54.6, -340.4), (-6.8, -297.0))):
        y = v.terrain.height(x, z)
        v.place('braseiro', (x, y, z), q)
        v.point('fire', (x, y + 0.95, z), size=0.7)
        v.lamp((x, y + 1.75, z), FLAME, 130, 0.3)
        for a, pose in (((0.4, 'talk'), (2.3, 'listen')), ((1.1, 'idle'), (3.4, 'talk')), ((4.2, 'idle'),), ((2.0, 'phone'), (4.4, 'idle')), ((5.0, 'talk'), (0.6, 'idle')))[q]:
            px, pz = x + math.sin(a) * 1.35, z + math.cos(a) * 1.35
            v.spot((px, v.terrain.height(px, pz), pz), facing(px, pz, x, z) + math.pi, pose)


def animals(v):
    for x, z, kind, pose, r in (
        (-15.6, -300.6, 'dog', 'sit', 3.0), (22.4, -318.0, 'dog', 'stand', 6.0), (-30.6, -352.6, 'cat', 'sit', 2.0), (35.0, -340.5, 'cat', 'stand', 4.0), (24.0, -381.5, 'reindeer', 'graze', 7.0),
        (31.0, -384.0, 'reindeer', 'graze', 6.0), (-61.0, -341.0, 'hare', 'stand', 8.0), (43.0, -383.5, 'hare', 'stand', 8.0), (-24.0, -266.0, 'hare', 'stand', 8.0), (30.0, -268.5, 'fox', 'stand', 9.0)
    ):
        v.point('animal', (x, v.terrain.height(x, z), z), v.rng.uniform(0, TAU), kind=kind, pose=pose, radius=r)
    for x, y, z in ((12.5, 39.1, -303.4), (-6.5, 42.9, -300.8), (6.5, 42.9, -300.8), (-6.7, 39.5, -356.7), (7.7, 43.2, -361.0)):
        v.point('perch', (x, y, z), v.rng.uniform(0, TAU))


def scatter(v, room):
    rng = random.Random(91)
    lane = plan.spline([(2.0, -296.5), (3.8, -292.9), (5.3, -289.1), (6.4, -285.2), (7.0, -281.1), (7.1, -277.1), (6.5, -273.2), (5.4, -269.4), (4.0, -265.6)], 4.0)
    t = np.gradient(lane, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    for q, (p, w) in enumerate(zip(lane, t)):
        side = 1 if q % 2 else -1
        x, z = p + np.array((-w[1], w[0])) * side * 5.35
        v.prop('candy_cane', (x, v.terrain.height(x, z) + 0.25, z), math.atan2(w[0], w[1]) + (math.pi if side > 0 else 0), 1.15, dynamic=True)
    kinds = ('gift_a', 'gift_b', 'gift_c', 'gift_d', 'gift_e', 'gift_f')
    made = 0
    for q in range(400):
        a, r = rng.uniform(0, 360), rng.uniform(8.9, 10.2)
        x, z = polar(a, r)
        if room.gap(x, z, False) < 0.5 or min(math.hypot(x - g[0], z - g[1]) for g in plan.PRESENTS) < 3.0:
            continue
        v.prop(kinds[made % 6], (x, LEVEL + 0.1, z), rng.uniform(0, TAU), 1.0, dynamic=True)
        room.take(x, z, 0.5)
        made += 1
        if made >= 10:
            break
    yaw = plan.HALL['yaw']
    for sx in (-1, 1):
        x = plan.HALL['at'][0] + math.cos(yaw) * sx * 5.6 + math.sin(yaw) * 2.6
        z = plan.HALL['at'][1] - math.sin(yaw) * sx * 5.6 + math.cos(yaw) * 2.6
        v.prop('nutcracker', (x, LEVEL + 0.06, z), yaw + math.pi, 1.0, dynamic=True)
    for x, z, name, k in ((-2.6, -304.6, 'bauble_a', 1.1), (4.6, -304.4, 'bauble_b', 1.0), (19.8, -311.0, 'bauble_c', 1.1), (-18.6, -311.6, 'bauble_b', 1.0), (12.6, -354.6, 'bauble_a', 1.0), (-11.6, -274.8, 'sled', 1.0), (-22.6, -281.0, 'sled', 1.0), (28.2, -353.4, 'sled', 1.0)):
        v.prop(name, (x, v.terrain.height(x, z) + 0.08, z), rng.uniform(0, TAU), k, dynamic=True)
    for name, long, k in (('barril', 25.6, 0.85), ('caixote', 26.0, 0.9)):
        px, pz = polar(-54.3 if name == 'barril' else 54.4, long + 1.2)
        v.loose(name, (px, LEVEL + 0.06, pz), rng.uniform(0, TAU), k)


def treasure(v, tip, yaw):
    x, y, z = tip
    v.point('spark', (x - math.sin(yaw) * 5.5, y + 1.5, z - math.cos(yaw) * 5.5))
    v.point('spark', (33.5, v.terrain.height(33.5, -381.5) + 0.9, -381.5))
    v.point('spark', (-52.4, v.terrain.height(-52.4, -302.4) + 0.9, -302.4))


def life(v, room, tip, yaw):
    brazier_proto(v)
    braziers(v)
    walks(v)
    animals(v)
    scatter(v, room)
    treasure(v, tip, yaw)
    v.point('sound', (0, LEVEL + 2, -330), kind='crowd', radius=30)
