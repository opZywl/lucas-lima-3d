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


def shaft(name, high, low, n=16, tall=20.0, tilt=15.0):
    lean = MOON * math.tan(math.radians(tilt)) * tall
    rows = [(low, -lean * 0.015 - UP * 0.3), (high, lean + UP * tall)]
    points = np.array([at + (r * math.cos(TAU * k / n), 0, r * math.sin(TAU * k / n)) for r, at in rows for k in range(n)])
    tris = [t for k in range(n) for t in ((k, n + k, (k + 1) % n), ((k + 1) % n, n + k, n + (k + 1) % n))]
    heap = Heap(name)
    heap.put(Piece(points, tris), 'moonbeam')
    return heap


def beams(b):
    b.model('raio_lua', shaft('raio_lua', 1.2, 2.5), reach=150, shadow=False)
    b.model('clarao', shaft('clarao', 3.0, 5.6, 22), reach=150, shadow=False)
    for name, x, z, s in SPOTS:
        b.place(name, rounded((x, float(b.ground(x, z)), z)), 0.0, s)
