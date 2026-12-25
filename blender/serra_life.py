from serra_spa import *
from serra_mud import ROUTE, WIDE
from serra_trees import OUT, TREES

LIBRARY_AT = around(127, 36)
MARKET = ((-289.0, -13.0, (-304, -4)), (-292.6, -17.2, (-305, -6)), (-285.4, -8.8, (-300, -1)))


def ringed(r, n, center=VILLAGE, start=0.0, sweep=360.0, close=True):
    m = n if close else n - 1
    return [around(start + sweep * i / m, r, center) for i in range(n)]


def stay(b, x, z, look, pose, seat=None, y=None, out=0.0):
    yaw = look if isinstance(look, (int, float)) else face(x, z, *look)
    fx, fz = front(yaw, out)
    b.spot((x + fx, b.drop(x, z) if y is None else y, z + fz), yaw, pose, seat)


def pair(b, x, z, angle, gap=1.15, poses=('talk', 'listen'), y=None):
    dx, dz = math.cos(angle) * gap / 2, math.sin(angle) * gap / 2
    stay(b, x - dx, z - dz, (x + dx, z + dz), poses[0], y=y)
    stay(b, x + dx, z + dz, (x - dx, z - dz), poses[1], y=y)


def walkers(b):
    loop = [p for p in ringed(26.6, 40)]
    b.walk(loop, 5, True, 'stroll')
    b.walk(ringed(12.4, 22), 2, True, 'stroll')
    b.walk([(-262.5, 5.6), (-272, 5.8), (-281, 6.6), (-289.5, 8.6), (-293.0, 13.0)], 2, False, 'walk')
    b.walk([(-303.8, 27.6), (-309.6, 37.0), (-312.0, 47.0), (-311.6, 54.0), (-313.6, 62.0), (-308.0, 66.4), (-303.4, 66.4)], 2, False, 'stroll')
    side_ = [b.trail.xz(s, 1.7) for s in np.arange(16, 118, 6)]
    b.walk(side_, 2, False, 'walk')
    side_ = [b.trail.xz(s, -1.6) for s in np.arange(176, 288, 6)]
    b.walk(side_, 1, False, 'walk')
    b.walk(ringed(6.4, 18, SUMMIT), 1, True, 'stroll')
    b.walk([(-289.0, -22.0), (-283.0, -21.4), (-279.6, -24.6), (-280.4, -31.0), (-279.0, -36.0), (-289.4, -40.4)], 1, False, 'stroll')


def crowd(b, seats):
    for i, (x, z, look) in enumerate(MARKET):
        yaw = face(x, z, *look)
        fx, fz = front(yaw)
        sx, sz = side(yaw)
        if i != 1:
            stay(b, x - fx * 1.25 + sx * 0.4, z - fz * 1.25 + sz * 0.4, yaw, ('talk', 'idle', 'wave')[i])
        if i != 2:
            stay(b, x + fx * 2.3 - sx * 0.5, z + fz * 2.3 - sz * 0.5, yaw + math.pi, ('listen', 'photo')[i])
    stay(b, -297.8, -9.6, (-296.0, -8.0), 'idle')
    fyaw = face(*around(52, 36), *VILLAGE)
    fx, fz = around(52, 36)
    dx, _, dz = turned(fyaw, -0.7, 0, -1.75)
    stay(b, fx + dx, fz + dz, (fx, fz), 'listen')
    pair(b, -311.2, 5.2, 0.7, 1.2)
    stay(b, -305.4, -3.4, (-326, 0), 'photo')
    stay(b, -346.4, -11.6, (-346.0, -19.0), 'idle')
    lx, lz = LIBRARY_AT
    lyaw = face(lx, lz, *VILLAGE)
    for x, z, turn, pose in ((-3.9, -1.1 - 0.95, math.pi, 'sit'), (2.6, -1.1 + 0.95, 0.0, 'sit')):
        dx, _, dz = turned(lyaw, x, 0, z)
        b.spot((lx + dx, FLOOR + 0.36, lz + dz), lyaw + turn, pose, 0.46)
    dx, _, dz = turned(lyaw, 0.6, 0, 2.05)
    b.spot((lx + dx, FLOOR + 0.36, lz + dz), lyaw + math.pi, 'idle')
    for (x, z, yaw), poses in zip(seats, (('sit', 'sit'), ('sit',), ('clap',), ('sit', 'sit'))):
        for k, pose in enumerate(poses):
            u = (k - (len(poses) - 1) / 2) * 1.05 + (0.3 if len(poses) == 1 else 0)
            sx, sz = side(yaw, u)
            if pose == 'clap':
                ex, ez = front(yaw, -0.75)
                b.spot((x + sx + ex, b.drop(x, z), z + sz + ez), yaw, 'clap')
            else:
                b.spot((x + sx, b.drop(x, z), z + sz), yaw, 'sit', 0.47)
    for x, z, pose in ((-292.0, 74.2, 'dance'), (-304.6, 62.6, 'talk')):
        stay(b, x, z, (-297.5, 66.5), pose)
    deck = 33.24
    stay(b, -284.6, -190.0, (-273.5, -191.0), 'photo', y=deck)
    pair(b, -291.8, -184.6, 1.1, 1.15, ('talk', 'listen'), y=deck)
    tx, tz = TREES[0]['at']
    b.spot((tx + math.sin(2.6) * 3.0, TREES[0]['deck'], tz + math.cos(2.6) * 3.0), 2.6 + math.pi, 'wave')
    tx, tz = TREES[2]['at']
    b.spot((tx + 2.1, TREES[2]['deck'], tz + 0.9), face(tx + 2.1, tz + 0.9, -224, 0), 'idle')
    sx, sz = SUMMIT
    stay(b, sx + 2.6, sz - 7.6, (-452, -140), 'photo', y=88.02)
    stay(b, sx - 3.6, sz + 6.6, (-500, -80), 'cheer', y=88.02)
    b.spot((-446.8 + 0.0, 88.0, -108.4), 1.57, 'sit', 0.47)


def beasts(b):
    rows = (
        ('dog', -300.6, 11.4, 2.2, 'stand', 5.0), ('dog', -304.2, 60.2, 3.6, 'rest', 3.0), ('cat', -332.0, 24.6, 0.4, 'sit', 2.0),
        ('cat', -282.8, -14.6, 1.0, 'sit', 1.5), ('hare', -330.5, -66.0, 0.3, 'graze', 6.0), ('hare', -262.0, -88.0, 2.0, 'graze', 6.0),
        ('hare', -309.0, -170.0, 1.2, 'graze', 5.0), ('fox', -289.0, -72.0, 4.0, 'stand', 8.0), ('fox', -345.0, 58.0, 1.0, 'rest', 6.0),
        ('sheep', -362.0, -96.0, 1.0, 'graze', 6.0), ('sheep', -358.5, -99.0, 2.6, 'graze', 6.0), ('sheep', -365.0, -100.0, 4.0, 'rest', 4.0),
    )
    for kind, x, z, yaw, pose, r in rows:
        b.point('animal', (x, b.drop(x, z), z), yaw, kind=kind, pose=pose, radius=r)
    lx, lz = LIBRARY_AT
    lyaw = face(lx, lz, *VILLAGE)
    dx, _, dz = turned(lyaw, 5.6, 0, -1.9)
    x, z = TREES[1]['at']
    for turn, kind, spec in ((1.75, 'toucan', TREES[1]), (4.1, 'toucan', TREES[0]), (0.5, 'owl', TREES[2])):
        tx, tz = spec['at']
        b.point('animal', (tx + math.sin(turn) * (OUT - 0.16), spec['deck'] + 1.0, tz + math.cos(turn) * (OUT - 0.16)), turn + math.pi, kind=kind, pose='perch', radius=0.0)


def treasures(b):
    x, z = -470.6, -102.0
    b.point('spark', (x if False else -447.6, 88.9, -115.4))
    b.point('spark', (-238.4, b.drop(-238.4, -166.2) + 0.9, -166.2))
    b.point('spark', (-256.5 + 2.9, b.drop(-253.6, -72.0) + 0.9, -72.0))
    b.point('spark', (-345.4, b.drop(-345.4, 34.6) + 0.9, 34.6))
    b.point('spark', (-242.0, b.drop(-242.0, -7.0) + 0.9, -7.0))
    b.point('spark', (-313.8, b.drop(-313.8, 54.6) + 0.9, 54.6))
    x, z = Track(ROUTE, WIDE, b.terrain).xz(100.0, 0.0)
    b.point('spark', (x, b.drop(x, z) + 1.0, z))


def life(b, seats=()):
    walkers(b)
    crowd(b, seats)
    beasts(b)
    treasures(b)
