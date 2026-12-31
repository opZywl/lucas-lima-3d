import math, os, sys
import bpy, bmesh
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from happenings_clay import TAU, Clay, curve, frames, globe, grid, lathe, oval, patch, rbox, show, slab, tube

SPELLS = os.path.join(kit.ROOT, 'public', 'assets', 'spells')
VIEW = os.path.join(kit.ROOT, 'notes', 'magia', 'ver')
os.makedirs(SPELLS, exist_ok=True)
os.makedirs(VIEW, exist_ok=True)

TINT = '#ff00ff'
VEIN = '#00ff00'
BARK = '#9a68c4'
RIDGE = '#c493ea'
GROOVE = '#5f3f9c'
KNOT = '#7c50ae'
CUT = '#f3cfa6'
BRASS = '#e8b04e'
GOLD = '#ffd04a'
CREAM = '#fff0d2'
NAVY = '#1d2c66'


def rng(seed):
    return np.random.default_rng(seed)


def smooth(k):
    k = np.clip(k, 0, 1)
    return k * k * (3 - 2 * k)


def root(path, radius, strands=3, depth=0.2, twist=5.0, sides_=4, knots=(), phase=0.0, flare=0.0, tips=(0.4, 0.5)):
    p, t, sides = frames(path)
    n = len(p)
    walked = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    share = walked / walked[-1]
    radii = np.interp(share, np.linspace(0, 1, len(radius)), radius) if np.ndim(radius) else np.full(n, radius)
    for at, size, wide in knots:
        radii = radii * (1 + size * np.exp(-((share - at) / wide) ** 2))
    if flare:
        radii = radii * (1 + flare * np.exp(-share / 0.07))
    seg = strands * sides_
    angles = np.linspace(0, TAU, seg, endpoint=False)
    waves = np.cos(strands * angles)

    def ring(k, size, push):
        a, b = sides[k]
        c = p[k] + t[k] * push
        rows = []
        for q, w in zip(angles, waves):
            r = radii[k] * size * (1 + depth * (w - 0.25))
            q = q - twist * walked[k] / 3 - phase
            rows.append(c + a * math.cos(q) * r + b * math.sin(q) * r)
        return rows

    rows = [[p[0] - t[0] * radii[0] * tips[0]] * seg, ring(0, 0.72, -radii[0] * tips[0] * 0.6)]
    rows += [ring(k, 1, 0) for k in range(n)]
    rows += [ring(n - 1, 0.72, radii[-1] * tips[1] * 0.6), [p[-1] + t[-1] * radii[-1] * tips[1]] * seg]

    def paint(j, i):
        w = (waves[i] + waves[(i + 1) % seg]) / 2
        return 2 if w < -0.4 else 1 if w > 0.4 and i % 2 == 0 else 0

    bm = grid(rows, paint)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def groove(path, radius, strands=3, depth=0.2, twist=5.0, phase=0.0, which=0, span=(0.04, 0.9), count=30, thick=0.028, lift=0.6, seg=4):
    p, t, sides = frames(path)
    walked = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    share = walked / walked[-1]
    line = []
    for s in np.linspace(*span, count):
        k = np.searchsorted(share, s) - 1
        k = min(max(k, 0), len(p) - 2)
        f = (s - share[k]) / max(1e-9, share[k + 1] - share[k])
        c = p[k] * (1 - f) + p[k + 1] * f
        a = sides[k][0] * (1 - f) + sides[k + 1][0] * f
        b = sides[k][1] * (1 - f) + sides[k + 1][1] * f
        q = math.pi / strands - twist * s * walked[-1] / 3 - phase + TAU * which / strands
        r = np.interp(s, np.linspace(0, 1, len(radius)), radius) if np.ndim(radius) else radius
        r = r * (1 - depth * 1.25) + thick * lift
        line.append(c + a * math.cos(q) * r + b * math.sin(q) * r)
    sizes = thick * np.minimum(1, np.minimum(np.linspace(0, 6, count), np.linspace(5, 0, count)) + 0.25)
    return tube(line, sizes, seg)


def stub(clay, at, way, long, thick, colors=(KNOT, CUT)):
    way = np.asarray(way, float)
    way /= np.linalg.norm(way)
    at = np.asarray(at, float)
    path = [at - way * thick * 0.6, at + way * long * 0.5, at + way * long]
    clay.add(tube(path, [thick * 1.25, thick, thick * 0.86], 9, tips=(0.4, 0.12)), colors[0])
    cap = [at + way * (long + thick * 0.02), at + way * (long + thick * 0.16)]
    clay.add(tube(cap, thick * 0.6, 9, tips=(0.1, 0.12)), colors[1])


def orb(clay, at, radius, seg=12, color=TINT):
    clay.add(globe(radius, np.linspace(-90, 90, seg // 2 + 1), seg), color, at=at, angle=80)


def band(clay, at, radius, thick, color=BRASS, turn=(0, 0, 0), seg=16, squash=1.0):
    ring = [(math.cos(a) * radius, 0, math.sin(a) * radius) for a in np.linspace(0, TAU, seg, endpoint=False)]
    clay.add(tube(ring, thick, 6, closed=True, flat=squash), color, at=at, turn=turn, angle=80)


def words(body, size):
    kit.text(body, size, 0.0, bevel=0, name='palavra', res=2, flat=True, m='matte_white', uv=False, angle=None)
    o = bpy.data.objects['palavra']
    me = o.data
    me.calc_loop_triangles()
    points = np.array([v.co[:] for v in me.vertices])
    faces = [tuple(t.vertices[:]) for t in me.loop_triangles]
    bpy.data.objects.remove(o)
    points[:, 0] -= points[:, 0].min()
    points[:, 1] -= (points[:, 1].min() + points[:, 1].max()) / 2
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, 0)) for x, y, _ in points]
    for a, b, c in faces:
        (ax, ay, _), (bx, by, _), (cx, cy, _) = points[a], points[b], points[c]
        order = (a, b, c) if (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0 else (a, c, b)
        bm.faces.new([verts[i] for i in order])
    return bm
