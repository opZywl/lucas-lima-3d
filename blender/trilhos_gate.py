from trilhos_arches import *
from trilhos_bits import *


SIGNALS = ((GATE - 15.5, 2.32, 0.85, 0), (498.0, 4.2, 0, 1), (583.0, 3.4, 0, 1))


def letters(b, c):
    o = text('MÍSTICO.', 4.286, 0.55, bevel=0.05, res=4)
    me = o.data
    v = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    x, y, z = v[:, 0], v[:, 2], -v[:, 1]
    tall = y[x < x.min() + 0.6]
    k = 3.0 / (tall.max() - tall.min())
    x, y = (x - (x.min() + x.max()) / 2) * k, (y - tall.min()) * k
    p = LINE.at(GATE + x, 2.62 + z, level=float(LINE.high(GATE)) + 1.42 + y)
    normal = np.array([q.normal[:] for q in me.polygons])
    front = -normal[:, 1] > 0.8
    faces = [tuple(q.vertices) for q in me.polygons]
    c.raw(p, [f for f, on in zip(faces, front) if on], 'glow_star')
    c.raw(p, [f for f, on in zip(faces, front) if not on], NIGHT)
    bpy.data.objects.remove(o)
    for dot in np.linspace(-8.4, 8.4, 5):
        b.lamp(LINE.at(GATE + dot, 3.9, 2.4), '#ffd08a', 46.0, 0.4)
    return float(np.ptp(x))


def build(b):
    c = Clay('portico', 5)
    rail = float(LINE.high(GATE))
    wide = letters(b, c)
    s = np.linspace(GATE - 9.9, GATE + 9.9, 9)
    for u0, u1, y0, y1, m in ((2.1, 3.2, 0.8, 1.06, PALE), (2.2, 3.08, 1.06, 1.42, NIGHT)):
        shape = [(u0, y0), (u1, y0), (u1, y1), (u0, y1), (u0, y0)]
        grid = np.stack([LINE.at(s, u, y) for u, y in shape])
        for k, out in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
            cloth(c, grid[k:k + 2], m, LINE.side(GATE) * out[0] + np.array([0, out[1], 0]))
    for sign in (-1, 1):
        for side in (-1, 1):
            q = GATE + REACH * sign
            at = LINE.at(q, side * 3.45)
            low = min(float(ground(b, q + e, side * u)) for e in (-1.4, 1.4) for u in (2.2, 4.8))
            out, way = LINE.side(q) * side, LINE.way(q) * sign
            looks = [(rail - 2.6, out, 0.7, 1.7), (rail + 1.6, out, 0.8, 1.9), (low + 3.0, -way, 0.6, 1.3)]
            tower(c, at, 1.35, low, rail + 5.0, 5.4, math.atan2(way[2], way[0]), looks=looks)
            b.collider('cylinder', (at[0], (low + rail + 5) / 2, at[2]), radius=1.5, height=rail + 5 - low)
            b.lamp(LINE.at(q - sign * 1.7, side * 4.6, level=low + 4.4), AMBER, 60, 0.3)
            b.lamp(at + out * 2.6 + np.array([0, 3.2, 0]), AMBER, 50, 0.3)
    b.collider('box', LINE.at(GATE, 2.65, 2.5), half=(0.45, 1.9, wide / 2 + 0.4), yaw=LINE.yaw(GATE))
    b.add(c.object(), slice=0)
    for s, u, y, way in SIGNALS:
        out = LINE.side(s) if way == 0 else -LINE.way(s)
        at = LINE.at(s, u, y)
        if way:
            at[1] = b.terrain.height(at[0], at[2])
        yaw = math.atan2(out[0], out[2])
        b.place('sinal', at, yaw)
        b.point('signal', at, yaw, s=round(s % LINE.long, 2))
    log(f'portico: {c.triangles()} triangulos, letras {wide:.1f} m')
