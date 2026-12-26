from lucas_toys import *

SPARKS = [(-54.0, -52.4, 1.3), (-52.8, 58.2, 1.3), (51.4, 56.6, 1.3), (57.6, -54.4, 1.3), (-53.0, -69.0, 1.4), (105.0, 14.9, 1.3), (-88.0, -14.4, 1.3), (14.4, -103.2, 1.4)]


def streets(hub):
    for z in (47.0, 63.5, 79.0, -40.0, -56.0, -72.0):
        for sx in (-1, 1):
            lamp_post(hub, sx * 8.3, z, -sx * math.pi / 2)
    for q, (x, z, yaw) in enumerate(((-28.2, -7.4, 0.0), (-28.2, 7.4, math.pi), (84.6, 7.6, math.pi), (-85.4, -7.6, 0.0), (-85.4, 7.6, math.pi))):
        lamp_post(hub, x, z, yaw)
    for a in (30, 60, 120, 150, 212, 238, 300, 330):
        x, z = ray(32.6, math.radians(a))
        lamp_post(hub, float(x), float(z), heading(a), 850)
    for a in (199.5, 213, 238.6, 252.4, 287.5, 300.4, 313.6, 327, 340.4, 19.8, 32.4, 45, 58.6, 71.6, 108.3, 121.6, 134.6, 147.8, 160.8):
        x, z = ray(95.6, math.radians(a))
        lamp_post(hub, float(x), float(z), heading(a), 850)


def dressing(hub):
    for sx in (-1, 1):
        for q, z in enumerate((50.4, 59.6, 74.6, -44.0, -60.0, -76.4)):
            hub.loose('vaso_' + 'ab'[q % 2], on(sx * 8.5, z), q)
        for z, yaw in ((55.0, 0), (71.2, 0), (-48.0, 0), (-64.0, 0)):
            hub.loose('banco', on(sx * 9.2, z), -sx * math.pi / 2)
    for x, z, yaw in ((-24.0, 9.4, math.pi), (-24.0, -9.4, 0), (24.4, -9.4, 0), (24.4, 9.4, math.pi)):
        hub.loose('banco', on(x, z), yaw)
    for sx in (-1, 1):
        for z in (44.0, -36.6):
            stamp(hub, 'mastro', on(sx * 12.4, z), 0)
            hub.point('flag', on(sx * 12.4, z, 10.2), sx * 0.4, width=2.8, height=1.7, color=('#ff5a4a', '#ffd24a')[sx > 0], style='flag', emblem='dot')
    hub.mover('fita_n', ['fita_b'], 'swing', at=rounded(on(0, -36.6, 9.3)), yaw=0.0, axis='x', angle=0.06, period=3.4, scale=1.5)
    for sx in (-1, 1):
        a, b = np.array([sx * 12.4, 44.0]), np.array([sx * 28.0, 41.0])
        stamp(hub, 'mastro', on(float(b[0]), float(b[1])), 0)
        hub.point('flag', on(float(b[0]), float(b[1]), 10.2), sx * 0.9, width=2.8, height=1.7, color='#44adf4', style='flag', emblem='dot')
        mid = (a + b) / 2
        hub.mover(f'fita_s{sx}', ['fita_a'], 'swing', at=rounded(on(float(mid[0]), float(mid[1]), 9.6)), yaw=round(math.atan2(-(b[1] - a[1]), b[0] - a[0]), 4), axis='x', angle=0.06, period=3.1 + sx * 0.3)


def greens(hub):
    trees = [(-15.0, 62.0, 1.0), (16.0, 57.8, 1.1), (15.4, 76.4, 0.95), (-13.6, 79.0, 0.9), (-61.6, 27.0, 1.05), (-72.0, 33.0, 0.95), (62.0, 28.0, 0.95), (56.0, 60.0, 1.0),
             (-16.4, -66.0, 1.05), (-34.0, -68.0, 1.0), (-70.0, -22.0, 0.95), (35.0, -64.0, 1.0), (66.0, -27.0, 1.05), (70.0, -40.0, 0.9), (-58.0, 58.0, 1.0)]
    for q, (x, z, k) in enumerate(trees):
        hub.plant('ipe_white', x, z, q * 1.7, k)
        for n in range(3):
            a = q + n * 2.1
            hub.plant('flower_' + ('white', 'yellow', 'pink')[(q + n) % 3], x + math.cos(a) * 1.6, z + math.sin(a) * 1.6, a, 1.1)
        if q % 2 == 0:
            hub.plant('bush_flower', x + 2.1, z - 1.4, q, 0.9)
    for q in range(26):
        a = q * TAU / 26 + 0.1
        x, z = ray(112.5, a)
        if min(abs(x), abs(z)) < 13:
            continue
        hub.plant(('fir_small', 'leafy_a', 'fir_small', 'ipe_white')[q % 4], float(x), float(z), q, 1.0)


def people(hub):
    ring_ = [tuple(float(v) for v in ray(32.4, math.radians(a))) for a in range(0, 360, 15)]
    hub.walk(ring_, 4)
    for a0, a1, n in ((198, 256, 2), (284, 342, 2), (18, 76, 2), (104, 162, 2)):
        path = [tuple(float(v) for v in ray(56.8, math.radians(a))) for a in np.linspace(a0, a1, 8)]
        hub.walk(path + path[::-1][1:-1], n, True, 'stroll')
    hub.walk([(8.0, 38.0), (8.0, 60.0), (8.0, 80.0), (7.2, 60.0)], 1)
    hub.walk([(-8.0, -36.0), (-8.0, -60.0), (-8.0, -80.0), (-7.2, -60.0)], 2)
    spots = [
        (-38.6, 40.6, 2.4, 'talk'), (-37.2, 41.8, -0.9, 'listen'), (-49.0, 41.2, 1.2, 'wave'),
        (36.8, 40.2, 2.9, 'phone'), (39.0, 38.6, 2.4, 'idle'),
        (27.4, -19.4, 3.1, 'photo'), (21.6, -22.0, 2.2, 'cheer'), (35.0, -20.2, 3.8, 'clap'),
        (-33.4, -20.6, 3.0, 'cheer'), (-20.4, -33.8, 0.8, 'wave'),
        (36.0, 80.4, 0.3, 'dance'), (39.4, 78.6, 0.1, 'dance'), (33.0, 82.0, 0.5, 'clap'),
        (-40.4, -47.4, 1.0, 'photo'), (-52.4, -39.2, 2.6, 'talk'), (-53.6, -40.4, 0.4, 'listen'),
        (24.2, -66.6, 3.0, 'cheer'), (13.2, -70.8, 2.6, 'clap'),
        (-20.2, 78.6, 1.4, 'call'), (12.0, 36.0, 2.6, 'photo')
    ]
    for x, z, yaw, pose in spots:
        hub.spot(on(x, z), yaw, pose)
    for x, z, lift in SPARKS:
        hub.point('spark', on(x, z, lift), 0)


def crowd(hub):
    streets(hub)
    dressing(hub)
    greens(hub)
    people(hub)
