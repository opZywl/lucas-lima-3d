import math, os, re, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, geometry

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K

LOD = 0
STATIC = []
NODES = {}

FINISH = {
    'paint_black': ('paint', '#131112', 0.40, 0.0, 0.0),
    'paint_white': ('paint', '#eceae4', 0.38, 0.0, 0.0),
    'stripe_white': ('paint', '#f4f3ef', 0.40, 0.0, 0.0),
    'shell': ('trim', '#050505', 0.95, 0.0, 0.0),
    'plastic': ('trim', '#151516', 0.62, 0.0, 1.0),
    'plastic_smooth': ('trim', '#121213', 0.42, 0.0, 0.25),
    'powder': ('trim', '#131314', 0.50, 0.25, 0.7),
    'rubber': ('trim', '#0d0d0d', 0.82, 0.0, 0.4),
    'liner': ('trim', '#0b0b0b', 0.92, 0.0, 0.8),
    'steel': ('trim', '#8f9093', 0.36, 1.0, 0.15),
    'steel_dark': ('trim', '#3a3a3c', 0.48, 1.0, 0.3),
    'aluminium': ('trim', '#c3c4c6', 0.34, 1.0, 0.35),
    'chrome': ('trim', '#dfe0e2', 0.08, 1.0, 0.0),
    'mirror': ('trim', '#f2f4f6', 0.02, 1.0, 0.0),
    'cast': ('trim', '#2b2b2c', 0.70, 0.55, 0.9),
    'galvanised': ('trim', '#77797c', 0.55, 0.85, 0.6),
    'exhaust': ('trim', '#6f6a64', 0.42, 0.95, 0.4),
    'spring': ('trim', '#b9b9bb', 0.35, 0.3, 0.0),
    'shock': ('trim', '#d9d8d4', 0.35, 0.1, 0.0),
    'rope_white': ('trim', '#cfcdc6', 0.85, 0.0, 0.6),
    'gloss_black': ('trim', '#070708', 0.10, 0.0, 0.0),
    'mark_white': ('trim', '#f3f2ee', 0.45, 0.0, 0.0),
    'mark_black': ('trim', '#0c0c0c', 0.45, 0.0, 0.0),
    'amber': ('trim', '#c4600c', 0.25, 0.0, 0.0),
    'cab_dark': ('cabin', '#17171a', 0.72, 0.0, 1.0),
    'cab_mid': ('cabin', '#2b2b2e', 0.70, 0.0, 1.0),
    'cab_soft': ('cabin', '#232326', 0.80, 0.0, 0.8),
    'cab_carpet': ('cabin', '#121213', 0.97, 0.0, 1.0),
    'cab_roof': ('cabin', '#a9a7a2', 0.92, 0.0, 0.8),
    'cab_leather': ('cabin', '#8d8880', 0.58, 0.0, 0.9),
    'cab_leather_dark': ('cabin', '#1a1a1c', 0.55, 0.0, 0.9),
    'cab_metal': ('cabin', '#b9babd', 0.34, 1.0, 0.1),
    'cab_gloss': ('cabin', '#09090a', 0.16, 0.0, 0.0),
    'cab_belt': ('cabin', '#0e0e0f', 0.75, 0.0, 0.5),
    'glass': ('glass', '#0a0c0d', 0.02, 0.0, 0.40),
    'lens_clear': ('glass', '#dfe6e8', 0.02, 0.0, 0.10),
    'lens_smoke': ('glass', '#1a0506', 0.03, 0.0, 0.34),
    'light': ('light', '#ffffff', 0.4, 0.0, 0.0),
}
NAMES = list(FINISH)
INDEX = {n: i for i, n in enumerate(NAMES)}


def unit(a):
    a = np.asarray(a, float)
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def quads(faces):
    out = np.full((len(faces), 4), -1, int)
    for i, f in enumerate(faces):
        out[i, :len(f)] = f
    return out


class Part:
    def __init__(s, v, f, n=None, vn=None, uv=None, fin='plastic'):
        s.v = np.asarray(v, float).reshape(-1, 3)
        s.f = np.asarray(f, int).reshape(-1, 4) if not isinstance(f, list) else quads(f)
        s.n = n
        if vn is not None:
            s.n = np.asarray(vn, float)[s.f]
        s.uv = uv
        s.fin = np.full(len(s.f), INDEX[fin] if isinstance(fin, str) else fin, int)

    def copy(s):
        p = Part(s.v.copy(), s.f.copy())
        p.n = None if s.n is None else s.n.copy()
        p.uv = None if s.uv is None else s.uv.copy()
        p.fin = s.fin.copy()
        return p

    def paint(s, fin):
        s.fin[:] = INDEX[fin]
        return s

    def move(s, x=0, y=0, z=0):
        s.v = s.v + np.array([x, y, z], float)
        return s

    def matrix(s, m, pivot=(0, 0, 0)):
        m = np.asarray(m, float)
        pivot = np.asarray(pivot, float)
        s.v = (s.v - pivot) @ m.T + pivot
        if s.n is not None:
            s.n = unit(s.n @ np.linalg.inv(m))
        if np.linalg.det(m) < 0:
            s.flip(False)
        return s

    def rot(s, axis, angle, pivot=(0, 0, 0)):
        return s.matrix(rotation(axis, angle), pivot)

    def scale(s, x, y=None, z=None, pivot=(0, 0, 0)):
        return s.matrix(np.diag([x, x if y is None else y, x if z is None else z]), pivot)

    def flip(s, normals=True):
        tri = s.f[:, 3] < 0
        order = np.where(tri[:, None], [2, 1, 0, 3], [3, 2, 1, 0])
        s.f = np.take_along_axis(s.f, order, 1)
        if s.n is not None:
            s.n = np.take_along_axis(s.n, order[:, :, None], 1)
            if normals:
                s.n = -s.n
        if s.uv is not None:
            s.uv = np.take_along_axis(s.uv, order[:, :, None], 1)
        return s

    def mirror(s):
        return s.copy().matrix(np.diag([-1.0, 1.0, 1.0]))

    def tris(s):
        return int((s.f[:, 3] >= 0).sum() * 2 + (s.f[:, 3] < 0).sum())


def rotation(axis, a):
    if isinstance(axis, str):
        axis = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]
    x, y, z = unit(axis)
    c, s = math.cos(a), math.sin(a)
    t = 1 - c
    return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])


def flat(items):
    for it in items:
        if it is None:
            continue
        if isinstance(it, Part):
            yield it
        else:
            yield from flat(it)


def join(*items):
    parts = [ensure(p) for p in flat(items)]
    if not parts:
        return None
    off, v, f = 0, [], []
    for p in parts:
        f.append(np.where(p.f < 0, -1, p.f + off))
        v.append(p.v)
        off += len(p.v)
    out = Part(np.concatenate(v), np.concatenate(f))
    out.n = np.concatenate([p.n for p in parts])
    out.fin = np.concatenate([p.fin for p in parts])
    if any(p.uv is not None for p in parts):
        out.uv = np.concatenate([p.uv if p.uv is not None else np.full((len(p.f), 4, 2), np.nan) for p in parts])
    return out


def both(*items):
    p = join(*items)
    return [p, p.mirror()]


def add(*items):
    for p in flat(items):
        STATIC.append(ensure(p))


def total():
    return sum(p.tris() for p in STATIC) + sum(n[0].tris() for n in NODES.values())


def run(*jobs):
    log = []
    for job in jobs:
        fn, a = (job[0], job[1:]) if isinstance(job, tuple) else (job, ())
        before = total()
        fn(*a)
        log.append((total() - before, fn.__name__))
    print('  ' + ' '.join(f'{n}:{t}' for t, n in sorted(log, reverse=True)))


def node(name, *items, pivot=None, rot=None):
    p = join(*items)
    if p is None:
        return
    old = NODES.get(name)
    NODES[name] = (join(old[0], p) if old else p, pivot, rot)


def orient(p, direction):
    d = np.asarray(direction, float)
    fn, area = face_area_normals(p)
    c = np.array([p.v[f[f >= 0]].mean(0) for f in p.f]) @ d
    pick = c > c.max() - 0.04 * max(c.max() - c.min(), 1e-6)
    if ((fn[pick] @ d) * area[pick]).sum() < 0:
        p.flip()
    return p


def wrap(p, surf):
    e = 1e-3
    a, b, h = p.v[:, 0], p.v[:, 1], p.v[:, 2]
    q, n = surf(a, b)
    ta = unit(surf(a + e, b)[0] - q)
    tb = unit(np.cross(n, ta))
    flip = ((surf(a, b + e)[0] - q) * tb).sum(1) < 0
    tb[flip] *= -1
    m = p.n
    p.v = q + n * h[:, None]
    f = np.where(p.f < 0, 0, p.f)
    if m is not None:
        p.n = unit(ta[f] * m[..., :1] + tb[f] * m[..., 1:2] + n[f] * m[..., 2:3])
        if flip.mean() > 0.5:
            pass
    if flip.mean() > 0.5:
        p.flip(False)
    return p


def ribbon(path, w):
    pts = np.asarray(path, float)
    t = np.empty_like(pts)
    t[1:-1] = unit(unit(pts[2:] - pts[1:-1]) + unit(pts[1:-1] - pts[:-2]))
    t[0], t[-1] = unit(pts[1] - pts[0]), unit(pts[-1] - pts[-2])
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    e = unit(np.diff(pts, axis=0))
    ne = np.stack([-e[:, 1], e[:, 0]], 1)
    k = np.ones(len(pts))
    k[:-1] = 1 / np.maximum((n[:-1] * ne).sum(1), 0.5)
    a, b = pts + n * (w / 2 * k)[:, None], pts - n * (w / 2 * k)[:, None]
    return np.concatenate([a, b[::-1]])


def cup(surf, outline, d0, d1, fin='plastic_smooth', floor=True, al=(), bl=(), longest=None):
    r = densify(ccw(outline), al, bl, longest)
    p, n = surf(r[:, 0], r[:, 1])
    a, b = p - n * d0, p - n * d1
    wall = loft([a, b], fin, ring=True, caps=False, angle=50)
    fn, area = face_area_normals(wall)
    mid = np.array([wall.v[f[f >= 0]].mean(0) for f in wall.f])
    if (((mid - p.mean(0)) * fn).sum(1) * area).sum() > 0:
        wall.flip()
    if not floor:
        return wall
    return join(wall, panel(sunk(surf, d1), outline, fin=fin, lip=0, walls=False, al=al, bl=bl, longest=longest))


def weld(p, eps=1e-5):
    key = np.round(p.v / eps).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    p.v = p.v[first]
    p.f = np.where(p.f < 0, -1, inv[p.f])
    return p


def face_area_normals(p):
    a, b, c = p.v[p.f[:, 0]], p.v[p.f[:, 1]], p.v[p.f[:, 2]]
    d = np.where((p.f[:, 3] < 0)[:, None], c, p.v[p.f[:, 3]])
    cr = np.cross(c - a, d - b)
    area = np.linalg.norm(cr, axis=1) / 2
    return unit(cr), area


def soft(p, angle=42, weighted=True):
    fn, area = face_area_normals(p)
    mask = p.f >= 0
    rows, cols = np.nonzero(mask)
    verts = p.f[rows, cols]
    order = np.argsort(verts, kind='stable')
    rows, cols, verts = rows[order], cols[order], verts[order]
    start = np.searchsorted(verts, np.arange(len(p.v)))
    count = np.bincount(verts, minlength=len(p.v))
    deg = count[verts]
    i = np.repeat(np.arange(len(verts)), deg)
    j = start[verts].repeat(deg) + (np.arange(len(i)) - np.repeat(np.cumsum(deg) - deg, deg))
    ok = np.einsum('ij,ij->i', fn[rows[i]], fn[rows[j]]) > math.cos(math.radians(angle))
    w = (area[rows[j]] if weighted else np.ones(len(j))) * ok
    acc = np.zeros((len(verts), 3))
    np.add.at(acc, i, fn[rows[j]] * w[:, None])
    p.n = np.zeros((len(p.f), 4, 3))
    p.n[rows, cols] = unit(acc)
    return p


def ensure(p):
    return p if p.n is not None else soft(p)


def ccw(r):
    r = np.asarray(r, float)
    a, b = r, np.roll(r, -1, 0)
    return r if (a[:, 0] * b[:, 1] - b[:, 0] * a[:, 1]).sum() > 0 else r[::-1]


def fine(far, near):
    return far if LOD else near


def arc_steps(rad, turn, step=None):
    deg = math.degrees(abs(turn))
    if step and step < 0:
        return max(1, -step // (2 if LOD else 1))
    if step:
        k = math.ceil(deg / step)
    else:
        per = 1 if rad < 0.0055 else 2 if rad < 0.014 else 3 if rad < 0.034 else 4 if rad < 0.075 else 5
        k = max(1, round(per * deg / 90))
    if LOD:
        k = max(1, k // 2)
    return int(max(1, k))


def rnd(points, r=0.02, step=None):
    pts = [(p[0], p[1], p[2] if len(p) > 2 else r) for p in points]
    n = len(pts)
    out = []
    for i in range(n):
        p = np.array(pts[i][:2], float)
        a = np.array(pts[i - 1][:2], float) - p
        b = np.array(pts[(i + 1) % n][:2], float) - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        rad = pts[i][2]
        a, b = a / la, b / lb
        turn = math.pi - math.acos(max(-1, min(1, float(a @ b))))
        if rad <= 0 or turn < 0.02:
            out.append(p)
            continue
        t = min(rad * math.tan(turn / 2), la * 0.499, lb * 0.499)
        rad = t / math.tan(turn / 2)
        bis = unit(a + b)
        c = p + bis * math.hypot(t, rad)
        p0, p1 = p + a * t, p + b * t
        a0 = math.atan2(*(p0 - c)[::-1])
        a1 = math.atan2(*(p1 - c)[::-1])
        d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        k = arc_steps(rad, d, step)
        out += [c + rad * np.array([math.cos(a0 + d * j / k), math.sin(a0 + d * j / k)]) for j in range(k + 1)]
    return np.array(out)


def rect(w, h, r=0.01, at=(0, 0), step=None):
    x, y = at
    return rnd([(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)], r, step)


def circle(r, n, at=(0, 0), phase=0.0):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False) + phase
    return np.stack([at[0] + r * np.cos(a), at[1] + r * np.sin(a)], 1)


def inset(r, d):
    e = np.roll(r, -1, 0) - r
    left = unit(np.stack([-e[:, 1], e[:, 0]], 1))
    prev = np.roll(left, 1, 0)
    m = unit(left + prev)
    return r + m * (d / np.maximum((m * left).sum(1), 0.4))[:, None], m


def inside(poly, pts):
    x, y = pts[:, 0][:, None], pts[:, 1][:, None]
    a, b = poly, np.roll(poly, -1, 0)
    cond = (a[:, 1] > y) != (b[:, 1] > y)
    with np.errstate(divide='ignore', invalid='ignore'):
        xi = (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
    return (cond & (x < xi)).sum(1) % 2 == 1


def distance(poly, pts):
    a = poly[None]
    d = np.roll(poly, -1, 0)[None] - a
    t = np.clip(((pts[:, None] - a) * d).sum(2) / np.maximum((d * d).sum(2), 1e-12), 0, 1)
    return np.linalg.norm(pts[:, None] - a - d * t[..., None], axis=2).min(1)


def densify(r, al=(), bl=(), longest=None):
    out = []
    n = len(r)
    for i in range(n):
        p, q = r[i], r[(i + 1) % n]
        ts = [0.0]
        for axis, lines in ((0, al), (1, bl)):
            d = q[axis] - p[axis]
            if abs(d) > 1e-7:
                ts += [t for t in ((v - p[axis]) / d for v in lines) if 0 < t < 1]
        length = np.linalg.norm(q - p)
        ts = sorted(ts)
        keep = [0.0]
        for t in ts[1:]:
            if (t - keep[-1]) * length > 0.0015 and (1 - t) * length > 0.0015:
                keep.append(t)
        if longest:
            more = []
            for t0, t1 in zip(keep, keep[1:] + [1.0]):
                k = int((t1 - t0) * length // longest)
                more += [t0 + (t1 - t0) * j / (k + 1) for j in range(k + 1)]
            keep = more
        out += [p + (q - p) * t for t in keep]
    return np.array(out)


def fill(rings, pts=None, rows=()):
    chunks = list(rings) + ([pts] if pts is not None and len(pts) else [])
    verts = np.concatenate(chunks)
    edges, off = [], 0
    for r in rings:
        n = len(r)
        edges += [(off + i, off + (i + 1) % n) for i in range(n)]
        off += n
    for row in rows:
        ids = np.nonzero(np.abs(verts[:, 1] - row) < 0.0022)[0]
        ids = ids[np.argsort(verts[ids, 0])]
        for i, j in zip(ids, ids[1:]):
            m = (verts[i] + verts[j])[None] / 2
            if abs(verts[i][0] - verts[j][0]) > 1e-5 and inside(rings[0], m)[0] and not any(inside(h, m)[0] for h in rings[1:]):
                edges.append((int(i), int(j)))
    vo, _, fo, orig, _, _ = geometry.delaunay_2d_cdt([Vector(map(float, v)) for v in verts], edges, [], 0, 1e-7, True)
    remap = [o[0] if o else -1 for o in orig]
    tri = np.array([[remap[i] for i in f] for f in fo], int).reshape(-1, 3)
    tri = tri[(tri >= 0).all(1)]
    c = verts[tri].mean(1)
    ok = inside(rings[0], c)
    for h in rings[1:]:
        ok &= ~inside(h, c)
    tri = tri[ok]
    a, b, d = verts[tri[:, 0]], verts[tri[:, 1]], verts[tri[:, 2]]
    area = (b[:, 0] - a[:, 0]) * (d[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (d[:, 0] - a[:, 0])
    tri[area < 0] = tri[area < 0][:, ::-1]
    return verts, tri[np.abs(area) > 1e-10]


class Plane:
    def __init__(s, o, a, b):
        s.o, s.a, s.b = np.asarray(o, float), unit(a), unit(b)
        s.n = unit(np.cross(s.a, s.b))

    def __call__(s, a, b):
        a, b = np.asarray(a, float), np.asarray(b, float)
        return s.o + a[:, None] * s.a + b[:, None] * s.b, np.tile(s.n, (len(a), 1))


def explicit(fn, axis, eps=1e-3):
    k = {'x': 0, 'y': 1, 'z': 2, '-x': 0, '-y': 1, '-z': 2}[axis]
    sign = -1.0 if axis[0] == '-' else 1.0

    def surf(a, b):
        a, b = np.asarray(a, float), np.asarray(b, float)
        c = fn(a, b)
        da = (fn(a + eps, b) - fn(a - eps, b)) / (2 * eps)
        db = (fn(a, b + eps) - fn(a, b - eps)) / (2 * eps)
        one = np.ones_like(a)
        if k == 0:
            p, n = np.stack([c, b, a], 1), np.stack([one, -db, -da], 1)
        elif k == 1:
            p, n = np.stack([a, c, b], 1), np.stack([-da, one, -db], 1)
        else:
            p, n = np.stack([a, b, c], 1), np.stack([-da, -db, one], 1)
        return p, unit(n) * sign
    return surf


def sunk(surf, d):
    def s(a, b):
        p, n = surf(a, b)
        return p - n * d, n
    return s


def flipped(surf):
    def s(a, b):
        p, n = surf(a, b)
        return p, -n
    return s


def panel(surf, outline, holes=(), fin='paint_black', lip=0.003, depth=0.014, al=(), bl=(), longest=None, seg=1, back=False, clear=0.012, pts=None, walls=True, side=None, marks=()):
    rings = [ccw(outline)] + [ccw(h)[::-1] for h in holes]
    al, bl = np.asarray(al, float), np.asarray(bl, float)
    rings = [densify(r, al, bl, longest) for r in rings]
    if LOD:
        lip = min(lip, 0.0)
    tops = [inset(r, lip)[0] if lip > 0 else r for r in rings]
    grid = []
    if len(al) and len(bl):
        grid.append(np.stack(np.meshgrid(al, bl), -1).reshape(-1, 2))
    if pts is not None and len(pts):
        grid.append(np.asarray(pts, float))
    g = None
    if grid:
        g = np.concatenate(grid)
        ok = inside(tops[0], g) & (distance(tops[0], g) > clear)
        for h in tops[1:]:
            ok &= ~inside(h, g) & (distance(h, g) > clear)
        g = g[ok]
    uv, tri = fill(tops, g, sorted({v for m in marks for v in m[:2]}))
    p, n = surf(uv[:, 0], uv[:, 1])
    mid = uv[tri].mean(1)[:1]
    e = 1e-3
    c0 = surf(mid[:, 0], mid[:, 1])
    da = surf(mid[:, 0] + e, mid[:, 1])[0] - c0[0]
    db = surf(mid[:, 0], mid[:, 1] + e)[0] - c0[0]
    sgn = float(np.sign((np.cross(da, db) * c0[1]).sum()))
    verts, norms, faces = [p], [n], [quads([tuple(t) for t in tri])]
    off = len(p)
    if walls:
        base = 0
        for r, t in zip(rings, tops):
            k = len(r)
            _, m = inset(r, 0.0)
            pr, nr = surf(r[:, 0], r[:, 1])
            o = surf(r[:, 0] - m[:, 0] * 1e-3, r[:, 1] - m[:, 1] * 1e-3)[0] - pr
            o = unit(o - (o * nr).sum(1, keepdims=True) * nr)
            idx = np.arange(k)
            prev = base + idx
            layers = []
            if lip > 0:
                for q in range(1, seg):
                    a = math.pi / 2 * q / seg
                    ri = inset(r, lip * (1 - math.sin(a)))[0]
                    pi_, ni = surf(ri[:, 0], ri[:, 1])
                    layers.append((pi_ - ni * lip * (1 - math.cos(a)), unit(ni * math.cos(a) + o * math.sin(a))))
                layers.append((pr - nr * lip, o))
            else:
                layers.append((pr, o))
            if depth > lip:
                layers.append((pr - nr * depth, o))
            for q, (pp, nn) in enumerate(layers):
                verts.append(pp)
                norms.append(nn)
                cur = off + idx
                off += k
                if not (q == 0 and lip <= 0):
                    faces.append(np.stack([prev, cur, np.roll(cur, -1), np.roll(prev, -1)], 1))
                prev = cur
            base += k
    f = np.concatenate(faces)
    part = Part(np.concatenate(verts), f, vn=np.concatenate(norms), fin=fin)
    if side and walls:
        part.fin[len(faces[0]):] = INDEX[side]
    if marks:
        mb = uv[tri].mean(1)[:, 1]
        for lo, hi, name in marks:
            part.fin[:len(tri)][(mb > lo) & (mb < hi)] = INDEX[name]
    if sgn < 0:
        part.flip(False)
    if back:
        vb, tb = fill(rings)
        pb, nb = surf(vb[:, 0], vb[:, 1])
        bp = Part(pb - nb * depth, quads([tuple(t[::-1]) for t in tb]), vn=-nb, fin=fin)
        if sgn < 0:
            bp.flip(False)
        part = join(part, bp)
    return part


def plate(o, a, b, outline, depth=0.01, lip=0.002, fin='plastic', holes=(), back=True, seg=1, longest=None):
    return panel(Plane(o, a, b), outline, holes, fin, lip, depth, seg=seg, back=back, longest=longest)


def frame_of(axis):
    w = unit(axis)
    h = np.array([0, 1, 0]) if abs(w[1]) < 0.9 else np.array([1.0, 0, 0])
    u = unit(np.cross(h, w))
    return u, np.cross(w, u), w


def revolve(profile, seg=24, at=(0, 0, 0), axis=(0, 1, 0), fin='plastic', smooth=48, arc=None, fins=None):
    if LOD:
        seg = max(6, int(seg * 0.45))
    pr = np.asarray(profile, float)
    u, v, w = frame_of(axis)
    d = pr[1:] - pr[:-1]
    ln = np.linalg.norm(d, axis=1)
    nn = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(ln, 1e-12)[:, None]
    a0, a1 = arc or (0, 2 * math.pi)
    full = arc is None
    ang = np.linspace(a0, a1, seg, endpoint=False) if full else np.linspace(a0, a1, seg + 1)
    er = np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * v
    m = len(ang)
    pts = np.asarray(at, float) + pr[:, 0][:, None, None] * er[None] + pr[:, 1][:, None, None] * w[None, None]
    verts = pts.reshape(-1, 3)
    faces, norms, fi = [], [], []
    cosm = math.cos(math.radians(smooth))
    count = m if full else m - 1
    i = np.arange(count)
    j = (i + 1) % m
    for k in range(len(d)):
        if ln[k] < 1e-9:
            continue

        def blend(o):
            if 0 <= o < len(d) and ln[o] > 1e-9 and nn[k] @ nn[o] > cosm:
                return unit(nn[k] * ln[k] + nn[o] * ln[o])
            return nn[k]
        na, nb = blend(k - 1), blend(k + 1)
        A, B = k * m, (k + 1) * m
        n0 = na[0] * er + na[1] * w
        n1 = nb[0] * er + nb[1] * w
        if pr[k, 0] < 1e-6:
            faces.append(np.stack([A + i, B + j, B + i, np.full(count, -1)], 1))
            norms.append(np.stack([np.tile(nn[k][1] * w, (count, 1)) if abs(nn[k][0]) < 0.2 else unit(n0[i] + n0[j]), n1[j], n1[i], np.zeros((count, 3))], 1))
        elif pr[k + 1, 0] < 1e-6:
            faces.append(np.stack([A + i, A + j, B + i, np.full(count, -1)], 1))
            norms.append(np.stack([n0[i], n0[j], np.tile(nn[k][1] * w, (count, 1)) if abs(nn[k][0]) < 0.2 else unit(n1[i] + n1[j]), np.zeros((count, 3))], 1))
        else:
            faces.append(np.stack([A + i, A + j, B + j, B + i], 1))
            norms.append(np.stack([n0[i], n0[j], n1[j], n1[i]], 1))
        fi.append(np.full(count, INDEX[fins[k]] if fins else INDEX[fin]))
    p = Part(verts, np.concatenate(faces))
    p.n = np.concatenate(norms)
    p.fin = np.concatenate(fi)
    return p


def disc_profile(r, h, c=0.002, y0=0.0):
    return [(0, y0), (r - c, y0), (r, y0 + c), (r, y0 + h - c), (r - c, y0 + h), (0, y0 + h)]


def cylinder(r, h, at=(0, 0, 0), axis=(0, 1, 0), seg=16, c=0.002, fin='plastic', bottom=True, center=False):
    y0 = -h / 2 if center else 0.0
    prof = disc_profile(r, h, min(c, r * 0.45, h * 0.45), y0)
    return revolve(prof if bottom else prof[2:], seg, at, axis, fin)


def pipe(r0, r1, h, at=(0, 0, 0), axis=(0, 1, 0), seg=16, c=0.0015, fin='plastic'):
    prof = [(r0, c), (r0 + c, 0), (r1 - c, 0), (r1, c), (r1, h - c), (r1 - c, h), (r0 + c, h), (r0, h - c), (r0, c)]
    return revolve(prof, seg, at, axis, fin)


def cbox(size, at=(0, 0, 0), c=0.004, fin='plastic', rot=None, taper=None):
    if sorted(size)[1] < 0.0205 and not taper:
        return slab(size, at, fin, rot)
    h = np.asarray(size, float) / 2
    c = min(c, *(h * 0.49))
    verts, norms, key = [], [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                s = np.array([sx, sy, sz], float)
                for ax in range(3):
                    p = s * (h - c)
                    p[ax] = s[ax] * h[ax]
                    n = np.zeros(3)
                    n[ax] = s[ax]
                    key[(sx, sy, sz, ax)] = len(verts)
                    verts.append(p)
                    norms.append(n)
    V, N = np.array(verts), np.array(norms)
    faces = []

    def emit(ids):
        q = V[ids]
        n = np.cross(q[1] - q[0], q[2] - q[0])
        faces.append(tuple(ids) if n @ q.mean(0) > 0 else tuple(ids[::-1]))
    for ax in range(3):
        o = [a for a in range(3) if a != ax]
        for s in (-1, 1):
            ids = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]
                k[ax], k[o[0]], k[o[1]] = s, a, b
                ids.append(key[(*k, ax)])
            emit(ids)
        for a in (-1, 1):
            for b in (-1, 1):
                k0, k1 = [0, 0, 0], [0, 0, 0]
                k0[ax], k1[ax] = -1, 1
                k0[o[0]] = k1[o[0]] = a
                k0[o[1]] = k1[o[1]] = b
                emit([key[(*k0, o[0])], key[(*k1, o[0])], key[(*k1, o[1])], key[(*k0, o[1])]])
    if not LOD:
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    emit([key[(sx, sy, sz, 0)], key[(sx, sy, sz, 1)], key[(sx, sy, sz, 2)]])
    if taper:
        ax, k0, k1 = taper
        ax = 'xyz'.index(ax)
        t = V[:, ax] / h[ax] * 0.5 + 0.5
        for i, o in enumerate([a for a in range(3) if a != ax]):
            V[:, o] *= k0[i] + (k1[i] - k0[i]) * t
    p = Part(V, quads(faces), vn=N, fin=fin)
    if LOD:
        p = lowbox(size, fin, taper)
    if rot is not None:
        p.matrix(rot)
    return p.move(*at)


def lowbox(size, fin, taper=None):
    h = np.asarray(size, float) / 2
    V = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * h
    if taper:
        ax, k0, k1 = taper
        ax = 'xyz'.index(ax)
        t = V[:, ax] / h[ax] * 0.5 + 0.5
        for i, o in enumerate([a for a in range(3) if a != ax]):
            V[:, o] *= k0[i] + (k1[i] - k0[i]) * t
    return soft(Part(V, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], fin=fin), 20)


def rbox(size, at=(0, 0, 0), r=0.03, seg=3, fin='plastic', rot=None, warp=None, cuts=0):
    if LOD:
        seg = 1
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    r = min(r, min(size) * 0.49)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    if cuts and not LOD:
        for ax in range(3):
            for k in range(1, cuts + 1):
                co = [0, 0, 0]
                no = [0, 0, 0]
                co[ax] = (k / (cuts + 1) - 0.5) * (size[ax] - 2 * r)
                no[ax] = 1
                bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=co, plane_no=no)
    p = from_bmesh(bm, fin)
    if warp:
        p.v = warp(p.v.copy())
    soft(p, 60, weighted=not (cuts or warp))
    if rot is not None:
        p.matrix(rot)
    return p.move(*at)


def from_bmesh(bm, fin='plastic'):
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.verts.index_update()
    p = Part(np.array([v.co[:] for v in bm.verts]), [tuple(v.index for v in f.verts) for f in bm.faces], fin=fin)
    bm.free()
    return p


def loft(rings, fin='plastic', ring=True, path=False, caps=True, angle=42, weighted=True):
    rings = np.asarray(rings, float)
    m, k = rings.shape[:2]
    faces = []
    for i in range(m if path else m - 1):
        a, b = i * k, ((i + 1) % m) * k
        for j in range(k if ring else k - 1):
            q = (j + 1) % k
            faces.append((a + j, a + q, b + q, b + j))
    v = rings.reshape(-1, 3)
    if caps and ring and not path:
        for base, rev in ((0, True), ((m - 1) * k, False)):
            r = v[base:base + k]
            n = unit(sum(np.cross(r[i] - r[0], r[(i + 1) % k] - r[0]) for i in range(1, k - 1)))
            u, w, _ = frame_of(n)
            flat2 = np.stack([(r - r[0]) @ u, (r - r[0]) @ w], 1)
            area = (flat2[:, 0] * np.roll(flat2[:, 1], -1) - np.roll(flat2[:, 0], -1) * flat2[:, 1]).sum()
            _, tri = fill([flat2])
            for t in tri:
                t = [int(base + x) for x in t]
                if (area < 0):
                    t = t[::-1]
                faces.append(tuple(t[::-1]) if rev else tuple(t))
    p = Part(v, faces, fin=fin)
    weld(p)
    same = np.array([len(set(x for x in f if x >= 0)) >= 3 for f in p.f])
    p.f, p.fin = p.f[same], p.fin[same]
    for i, f in enumerate(p.f):
        ids = [x for x in f if x >= 0]
        uniq = list(dict.fromkeys(ids))
        if len(uniq) != len(ids):
            p.f[i] = uniq + [-1] * (4 - len(uniq))
    return soft(p, angle, weighted)


def outward(p, center=None):
    fn, area = face_area_normals(p)
    c = p.v.mean(0) if center is None else np.asarray(center, float)
    mids = p.v[p.f[:, 0]]
    if ((mids - c) * fn * area[:, None]).sum() < 0:
        p.flip()
    return p


def fillet(path, r=0.05, seg=4):
    pts = [np.asarray(p, float) for p in path]
    if LOD:
        seg = 2
    out = [pts[0]]
    for a, p, b in zip(pts, pts[1:], pts[2:]):
        rr = r
        d1, d2 = unit(p - a), unit(b - p)
        turn = math.acos(max(-1, min(1, float(d1 @ d2))))
        if turn < 0.03:
            out.append(p)
            continue
        t = min(rr * math.tan(turn / 2), np.linalg.norm(p - a) * 0.49, np.linalg.norm(b - p) * 0.49)
        rr = t / math.tan(turn / 2)
        c = p + unit(d2 - d1) * math.hypot(t, rr)
        e0 = unit(p - d1 * t - c)
        k = max(2, int(round(seg * turn / (math.pi / 2))) if seg > 2 else 2)
        for j in range(k + 1):
            f = turn * j / k
            out.append(c + rr * (e0 * math.cos(f) + d1 * math.sin(f)))
    out.append(pts[-1])
    return np.array(out)


def tube(path, r, seg=8, fin='powder', caps=True, closed=False, squash=1.0, up=None, uvlen=False):
    pts = np.asarray(path, float)
    if LOD:
        seg = 4 if seg < 10 else 5
    n = len(pts)
    rr = np.broadcast_to(np.asarray(r, float), (n,))
    if closed:
        t = unit(np.roll(pts, -1, 0) - np.roll(pts, 1, 0))
    else:
        t = np.empty_like(pts)
        t[1:-1] = unit(unit(pts[2:] - pts[1:-1]) + unit(pts[1:-1] - pts[:-2]))
        t[0], t[-1] = unit(pts[1] - pts[0]), unit(pts[-1] - pts[-2])
    u = np.asarray(up, float) if up is not None else frame_of(t[0])[0]
    u = unit(u - (u @ t[0]) * t[0])
    ang = np.linspace(0, 2 * math.pi, seg, endpoint=False) + (math.pi / seg if seg <= 6 else 0)
    verts, norms = [], []
    for i in range(n):
        if i:
            u = unit(u - (u @ t[i]) * t[i])
        w = np.cross(t[i], u)
        e = np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * w * squash
        verts.append(pts[i] + e * rr[i])
        norms.append(unit(np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * w / squash))
    faces = []
    for i in range(n if closed else n - 1):
        a, b = i * seg, ((i + 1) % n) * seg
        for j in range(seg):
            q = (j + 1) % seg
            faces.append((a + j, a + q, b + q, b + j))
    v, vn = np.concatenate(verts), np.concatenate(norms)
    p = Part(v, faces, vn=vn, fin=fin)
    if caps and not closed:
        for end, s in ((0, -1), (n - 1, 1)):
            base = end * seg
            ids = [base + j for j in range(seg)]
            if s < 0:
                ids = ids[::-1]
            cf = [(ids[0], ids[j], ids[j + 1]) for j in range(1, seg - 1)]
            cp = Part(v, cf, fin=fin)
            cp.n = np.tile(t[end] * s, (len(cf), 4, 1))
            p = join(p, cp)
    return p


def spring(at, r, h, turns, wire, seg=6, per=12, fin='spring'):
    if LOD:
        per, turns = 6, max(2, turns * 0.6)
    a = np.linspace(0, turns * 2 * math.pi, int(turns * per) + 1)
    y = np.linspace(0, h, len(a))
    path = np.stack([at[0] + r * np.cos(a), at[1] + y, at[2] + r * np.sin(a)], 1)
    return tube(path, wire, seg, fin)


def bolt(at, n, r=0.008, h=0.005, fin='steel_dark', seg=6):
    if LOD:
        return None
    return revolve([(r, 0), (r * 0.80, h), (0, h)], seg, at, n, fin, smooth=20)


def washer_bolt(at, n, r=0.008, h=0.005, fin='steel_dark'):
    if LOD:
        return None
    return revolve([(r * 1.35, 0), (r * 1.15, h * 0.5), (r * 0.72, h), (0, h * 1.02)], 7, at, n, fin, smooth=35)


def slab(size, at=(0, 0, 0), fin='plastic', rot=None):
    p = lowbox(size, fin)
    if rot is not None:
        p.matrix(rot)
    return p.move(*at)


def text_mesh(body, size, o, a, b, depth=0.004, bevel=0.0008, fin='mark_white', font='Bold', align='CENTER', res=3, spacing=1.0):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = body
    cu.font = bpy.data.fonts.load(os.path.join(K.FONTS, f'SpaceGrotesk-{font}.ttf'), check_existing=True)
    cu.size = size
    cu.space_character = spacing
    cu.extrude = max(depth / 2 - bevel, 0)
    cu.bevel_depth = bevel if not LOD else 0
    cu.bevel_resolution = 0
    cu.resolution_u = 1 if LOD else res
    cu.align_x = align
    cu.align_y = 'CENTER'
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    low = min((v.co.z for v in bm.verts), default=0)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < low + 1e-6 for v in f.verts)], context='FACES')
    if LOD:
        top = max((v.co.z for v in bm.verts), default=0)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(v.co.z < top - 1e-6 for v in f.verts)], context='FACES')
    p = from_bmesh(bm, fin)
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    a, b = unit(a), unit(b)
    n = np.cross(a, b)
    v = p.v
    p.v = np.asarray(o, float) + v[:, :1] * a + v[:, 1:2] * b + (v[:, 2:3] + depth / 2) * n
    return soft(p, 35)


BRACES = ('M73.6 175.1Q68.2 175.1 64.7 171.6Q61.2 168.2 61.2 162.7V124.9Q61.2 121.3 57.9 121.3H43.9V106.7H57.9Q61.2 106.7 61.2 103.1V65.3Q61.2 59.8 64.7 56.4Q68.2 52.9 73.6 52.9H94.4V66.1H79.4Q76.1 66.1 76.1 69.7V103.1Q76.1 107.3 73.5 110.1Q70.8 112.9 66.6 112.9H64.6V115.1H66.6Q70.8 115.1 73.5 117.9Q76.1 120.7 76.1 124.9V158.3Q76.1 161.9 79.4 161.9H94.4V175.1Z',
          'M161.6 175.1V161.9H176.6Q179.9 161.9 179.9 158.3V124.9Q179.9 120.7 182.5 117.9Q185.2 115.1 189.4 115.1H191.4V112.9H189.4Q185.2 112.9 182.5 110.1Q179.9 107.3 179.9 103.1V69.7Q179.9 66.1 176.6 66.1H161.6V52.9H182.4Q187.8 52.9 191.3 56.4Q194.8 59.8 194.8 65.3V103.1Q194.8 106.7 198.1 106.7H212.1V121.3H198.1Q194.8 121.3 194.8 124.9V162.7Q194.8 168.2 191.3 171.6Q187.8 175.1 182.4 175.1Z',
          'M128.1 146.8Q123.1 146.8 119.8 143.6Q116.4 140.3 116.4 135.2Q116.4 130.1 119.8 126.9Q123.1 123.6 128.1 123.6Q133 123.6 136.3 126.9Q139.6 130.2 139.6 135.3Q139.6 140.4 136.3 143.6Q133 146.8 128.1 146.8Z')


def path_points(d, steps=3):
    out, cur = [], np.zeros(2)
    for cmd, body in re.findall(r'([MQHVLZ])([^MQHVLZ]*)', d):
        nums = [float(x) for x in re.findall(r'-?\d+\.?\d*', body)]
        if cmd in 'ML':
            cur = np.array(nums[:2])
            out.append(cur)
        elif cmd == 'H':
            cur = np.array([nums[0], cur[1]])
            out.append(cur)
        elif cmd == 'V':
            cur = np.array([cur[0], nums[0]])
            out.append(cur)
        elif cmd == 'Q':
            for i in range(0, len(nums), 4):
                c, e = np.array(nums[i:i + 2]), np.array(nums[i + 2:i + 4])
                for k in range(1, steps + 1):
                    t = k / steps
                    out.append((1 - t) ** 2 * cur + 2 * t * (1 - t) * c + t * t * e)
                cur = e
    keep = [out[0]]
    for p in out[1:]:
        if np.linalg.norm(p - keep[-1]) > 0.4:
            keep.append(p)
    if np.linalg.norm(keep[0] - keep[-1]) < 0.4:
        keep.pop()
    return np.array(keep)


def logo(width, o, a, b, depth=0.003, lip=0.0006, fin='mark_white', bar=False, steps=2, walls=True):
    s = width / 168.2
    mid = np.array([128.0, 114.0 if not bar else 126.0])
    surf = Plane(o, a, b)
    parts = []
    if LOD:
        steps, walls, lip = 1, False, 0
    for d in BRACES:
        pts = (path_points(d, steps) - mid) * [s, -s]
        parts.append(panel(sunk(surf, -depth), pts, fin=fin, lip=lip, depth=depth, walls=walls))
    if bar:
        parts.append(panel(sunk(surf, -depth), (rect(134.6, 9, 4.4, (128, 194.6)) - mid) * [s, -s], fin=fin, lip=lip, depth=depth, walls=walls))
    return join(parts)


def uv_box(p):
    fn, _ = face_area_normals(p)
    ax = np.argmax(np.abs(fn) + [0, 1e-4, 0], axis=1)
    q = p.v[p.f]
    pick = np.where((ax == 0)[:, None, None], q[:, :, [2, 1]], np.where((ax == 1)[:, None, None], q[:, :, [0, 2]], q[:, :, [0, 1]]))
    if p.uv is None:
        return pick
    miss = np.isnan(p.uv)
    return np.where(miss, pick, p.uv)


def to_object(p, name, coll=None, pivot=None, uv=None):
    p = ensure(p)
    me = bpy.data.meshes.new(name)
    v = p.v if pivot is None else p.v - np.asarray(pivot, float)
    co = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype('f4')
    mask = p.f >= 0
    total = mask.sum(1)
    loops = p.f[mask]
    me.vertices.add(len(co))
    me.vertices.foreach_set('co', co.ravel())
    me.loops.add(len(loops))
    me.loops.foreach_set('vertex_index', loops.astype('i4'))
    me.polygons.add(len(p.f))
    me.polygons.foreach_set('loop_start', (np.cumsum(total) - total).astype('i4'))
    me.polygons.foreach_set('loop_total', total.astype('i4'))
    me.polygons.foreach_set('use_smooth', np.ones(len(p.f), bool))
    me.update(calc_edges=True)
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', uv_box(p)[mask].astype('f4').ravel())
    att = me.attributes.new('fin', 'INT', 'FACE')
    att.data.foreach_set('value', p.fin.astype('i4'))
    n = p.n[mask]
    n = unit(np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1))
    me.normals_split_custom_set(n.tolist())
    o = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(o)
    if pivot is not None:
        o.location = K.P(*pivot)
    return o


def by_group(p):
    p = ensure(p)
    groups = np.array([FINISH[n][0] for n in NAMES])[p.fin]
    out = {}
    for g in dict.fromkeys(groups):
        out[g] = subset(p, groups == g)
    return out


def subset(p, mask):
    f = p.f[mask]
    used = np.unique(f[f >= 0])
    remap = np.full(len(p.v) + 1, -1)
    remap[used] = np.arange(len(used))
    q = Part(p.v[used], remap[f])
    q.n, q.fin = p.n[mask], p.fin[mask]
    q.uv = None if p.uv is None else p.uv[mask]
    return q


def preview_material(name):
    group, color, rough, metal, grain = FINISH[name]
    if group == 'glass':
        return K.material('fin_' + name, color, rough, metal, opacity=grain)
    m = K.material('fin_' + name, color, rough, metal, coat=1.0 if group == 'paint' else 0.0)
    if group == 'paint':
        K.principled(m).inputs['Coat Roughness'].default_value = 0.05
    return m


def preview_slots(o):
    for n in NAMES:
        o.data.materials.append(preview_material(n))
    idx = np.empty(len(o.data.polygons), 'i4')
    o.data.attributes['fin'].data.foreach_get('value', idx)
    o.data.polygons.foreach_set('material_index', idx)
    return o
