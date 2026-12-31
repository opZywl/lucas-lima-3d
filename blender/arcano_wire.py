from arcano_grove import ROAD, gap, on, tilted
from arcano_timber import *

SHINE = light('#a8fff0', 1.5)
RUN = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ROAD[:, [0, 2]], axis=0), axis=1))])


def beside(s, off):
    p = np.array([np.interp(s, RUN, ROAD[:, k]) for k in range(3)])
    q = np.array([np.interp(s + 1.0, RUN, ROAD[:, k]) for k in range(3)])
    way = unit((q - p) * (1, 0, 1))
    return p + np.array((-way[2], 0.0, way[0])) * off, way


def tier(y, r, tall, n=6, turn=0.0):
    rim = [np.array((math.cos(turn + TAU * k / n) * r, y, math.sin(turn + TAU * k / n) * r)) for k in range(n)]
    tip = np.array((0.0, y + tall, 0.0))
    return [(rim[k], rim[(k + 1) % n]) for k in range(n)] + [(p, tip) for p in rim]


def trunk(r, y0, y1):
    foot = [np.array((s * r, 0.0, t * r)) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return [(p + UP * y0, p * 0.8 + UP * y1) for p in foot] + [(foot[k] * 0.8 + UP * y1, foot[(k + 1) % 4] * 0.8 + UP * y1) for k in range(4)]


def globe(at, r):
    g = (1 + 5 ** 0.5) / 2
    v = [np.array(q, float) for a in (-1, 1) for c in (-g, g) for q in ((0, a, c), (a, c, 0), (c, 0, a))]
    v = [unit(q) * r for q in v]
    side = min(np.linalg.norm(p - q) for i, p in enumerate(v) for q in v[:i])
    at = np.asarray(at, float)
    return [(at + p, at + q) for i, p in enumerate(v) for q in v[:i] if np.linalg.norm(p - q) < side * 1.05]


def drawn(b, name, edges, dots, r=0.05):
    line = Clay(name, 5)
    for p, q in edges:
        line.beam(p, q, r, r, 'cloth_white', 0)
    for x, y, z, s in dots:
        line.block((s, s, s), 'cloth_white', 0, 0, (x, y, z), stand(x * 3 + z))
    o = line.object()
    layer = o.data.color_attributes.new(name=EMBER, type='FLOAT_COLOR', domain='CORNER')
    layer.data.foreach_set('color', np.tile(np.r_[SHINE, 1.0], len(o.data.loops)).astype('f4'))
    b.count['proto ' + name] = line.triangles()
    b.proto(name, [o], slice=0, reach=190, shadow=False)


def wire(b):
    pine = trunk(0.2, -0.3, 1.4) + tier(1.3, 2.0, 2.6) + tier(2.9, 1.5, 2.3, turn=0.5) + tier(4.4, 1.05, 2.4)
    drawn(b, 'fio_pinheiro', pine, ((0.9, 6.3, 0.3, 0.2), (-0.5, 6.9, 0.5, 0.16), (0.3, 7.4, -0.5, 0.12), (-0.9, 5.7, -0.6, 0.22), (1.3, 5.2, -0.4, 0.14)))
    drawn(b, 'fio_copa', trunk(0.22, -0.3, 2.2) + globe((0, 3.7, 0), 1.9), ((1.6, 5.2, 0.4, 0.2), (-0.8, 5.9, 0.7, 0.16), (0.4, 6.3, -0.6, 0.12), (-1.8, 4.9, -0.6, 0.2)))
    for k, (x, z, kind, s) in enumerate(((243.0, -102.5, 'pinheiro', 1.05), (274.9, -113.7, 'pinheiro', 1.1), (303.6, -149.0, 'pinheiro', 1.0), (295.1, -162.5, 'copa', 1.0), (287.5, -167.4, 'pinheiro', 0.9), (246.8, -151.3, 'copa', 1.1), (238.0, -154.9, 'pinheiro', 1.15), (299.1, -196.9, 'pinheiro', 1.0))):
        q = on(b, x, z)
        b.place('fio_' + kind, rounded(q), 1.7 * k, s)
        b.collider('cylinder', rounded(q + UP * 1.2), radius=0.35, height=2.6)
        b.data['clear'].append([x, z, 3.2])
        print('FIO', rounded(q), 'rua', round(gap(x, z), 1))
    trim = Clay('fio_placas', 21)
    for s, off, w, body, size, seed in ((52, 4.7, 3.4, '404: TREE\nNOT FOUND||404: ÁRVORE\nNÃO ENCONTRADA', 0.4, 31), (139, -4.7, 3.2, 'CAUTION:\n3 HEADS AHEAD||CUIDADO:\n3 CABEÇAS À FRENTE', 0.36, 32)):
        p, way = beside(s, off)
        yaw = yaw_of(*(-way - np.array((-way[2], 0, way[0])) * 0.35 * np.sign(off))[[0, 2]])
        tilted(trim, b, (float(p[0]), float(p[2])), yaw, w, 1.25, body, size, 1.9, 0.05 * np.sign(off), seed)
        b.data['clear'].append([round(float(p[0]), 1), round(float(p[2]), 1), 2.4])
        print('PLACA', rounded(p), 'rua', round(gap(p[0], p[2]), 1))
    b.shed(trim)
