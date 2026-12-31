from arcano_timber import *

MOON = np.array((math.sin(math.radians(140)), 0.0, -math.cos(math.radians(140))))
SPOTS = (
    ('clarao', 220.0, -149.5, 1.0),
    ('raio_lua', 271.8, -166.4, 0.9),
    ('raio_lua', 268.4, -130.4, 1.0),
    ('raio_lua', 301.9, -139.0, 0.95),
    ('raio_lua', 284.9, -150.6, 1.0),
    ('raio_lua', 253.4, -123.6, 1.1),
    ('raio_lua', 285.6, -119.0, 1.0),
    ('raio_lua', 263.4, -186.0, 1.0),
    ('raio_lua', 256.2, -196.6, 1.1))


def shaft(name, low, thin, n=14, tall=28.0, tilt=15.0):
    lean = MOON * math.tan(math.radians(tilt))
    heap = Heap(name)
    for part in (1.0, 0.7, 0.42):
        rows = [(low * part, -lean * 0.3 - UP * 0.3), ((low - thin * tall) * part, lean * tall + UP * tall)]
        points = np.array([at + (r * math.cos(TAU * k / n), 0, r * math.sin(TAU * k / n)) for r, at in rows for k in range(n)])
        tris = [t for k in range(n) for t in ((k, n + k, (k + 1) % n), ((k + 1) % n, n + k, n + (k + 1) % n))]
        heap.put(Piece(points, tris), 'moonbeam')
    return heap


def beams(b):
    b.model('raio_lua', shaft('raio_lua', 2.5, 0.065), reach=150, shadow=False)
    b.model('clarao', shaft('clarao', 5.6, 0.13, 20), reach=150, shadow=False)
    up = 12.0
    for name, x, z, s in SPOTS:
        q = np.array((x, float(b.ground(x, z)), z))
        b.place(name, rounded(q), 0.0, s)
        wide = 2 * math.degrees(math.atan((5.6 if name == 'clarao' else 2.5) * s / up * 0.97)) + 3
        b.lamp(q + MOON * math.tan(math.radians(15)) * up + UP * up, '#9fc0ff', 1500, 0.3, angle=wide, aim=q)
