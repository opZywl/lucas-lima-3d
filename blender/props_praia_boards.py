import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['praia']
L = 2.1


def outline(t, wide, nose, tail, belly=0.46):
    t = np.asarray(t, float)
    a = np.clip(t / belly, 0, 1)
    b = np.clip((t - belly) / (1 - belly), 0, 1)
    rise = tail + (1 - tail) * np.sin(a * np.pi / 2) ** 0.85
    fall = (1 - b ** (2.15 + nose * 1.1)) ** (0.80 - nose * 0.95)
    return wide / 2 * np.where(t < belly, rise, fall)


def rocker(t):
    return 0.004 - 0.105 * np.clip((t - 0.55) / 0.45, 0, 1) ** 2.4 - 0.030 * np.clip((0.22 - t) / 0.22, 0, 1) ** 2


def cap(ring):
    near, far = ring[:12], [ring[0]] + ring[:10:-1]
    out, i, j = [], 0, 0
    while i < len(near) - 1 or j < len(far) - 1:
        take = j >= len(far) - 1 or (i < len(near) - 1 and near[i + 1].co.x >= far[j + 1].co.x)
        tri = (near[i], near[i + 1], far[j]) if take else (near[i], far[j + 1], far[j])
        if len(set(tri)) == 3:
            out.append(tri)
        i, j = (i + 1, j) if take else (i, j + 1)
    return out


def surfboard(name, art, wide=0.53, nose=0.0, tail=0.42, thick=0.064, swallow=0.0, belly=0.46, fins=3, wood_fins=False, mass=3.4):
    skin = plastic(f'{name}_skin', art, 0.16, scuff=0.55, dirt=0.35, grain=0.06, fade=0.04, low=0.0, edge=0.1)
    ts = np.concatenate([[0.0, 0.004, 0.018, 0.05], np.linspace(0.1, 0.9, 11), [0.94, 0.965, 0.982, 0.993, 0.9985, 1.0]])
    prof = [(1.0, 0.02), (0.975, -0.40), (0.90, -0.72), (0.74, -0.92), (0.48, -1.0), (0.16, -1.0), (-0.16, -1.0), (-0.48, -1.0), (-0.74, -0.92), (-0.90, -0.72), (-0.975, -0.40), (-1.0, 0.02), (-0.955, 0.50), (-0.80, 0.86), (-0.45, 0.97), (0.0, 1.0), (0.45, 0.97), (0.80, 0.86), (0.955, 0.50)]
    k = len(prof)
    half = outline(ts, wide, nose, tail, belly)
    half[0] *= 0.90
    half[-1] = max(half[-1], 0.004)
    h = thick / 2 * np.clip(np.minimum(np.sqrt(np.clip(ts / 0.16, 0, 1)) * 0.75 + 0.25, np.sqrt(np.clip((1 - ts) / 0.22, 0, 1)) * 0.80 + 0.12), 0, 1)
    pts = np.zeros((len(ts), k, 3))
    for i, t in enumerate(ts):
        for j, (x, z) in enumerate(prof):
            y = t * L
            if swallow and t < 0.10:
                y += swallow * (1 - t / 0.10) ** 1.5 * (1 - abs(x)) ** 1.0
            pts[i, j] = (x * half[i], y, rocker(t) + z * h[i])
    layout = []
    girth = np.array([p[0] for p in prof])
    for i in range(len(ts)):
        row = []
        for j, (x, z) in enumerate(prof):
            row.append((x * half[i], ts[i] * L))
        layout.append(row)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new('UVMap')
    verts = [[bm.verts.new(P(*pts[i, j])) for j in range(k)] for i in range(len(ts))]
    for i in range(len(ts) - 1):
        for j in range(k):
            jj = (j + 1) % k
            f = bm.faces.new((verts[i][j], verts[i + 1][j], verts[i + 1][jj], verts[i][jj]))
            back = j >= 11
            for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, jj), (i, jj))):
                u, v = layout[a][b]
                edge = 0.0
                loop[layer].uv = (u + (3.0 if back else 0.0), v)
    for i, ring in ((0, verts[0]), (len(ts) - 1, verts[-1])):
        for tri in cap(ring):
            f = bm.faces.new(tri)
            for loop in f.loops:
                loop[layer].uv = (loop.vert.co.x + 6.0, loop.vert.co.y + i)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = lay(kit.from_bm(name, bm, skin, uv=False, angle=70))
    parts = [body]
    fin_m = wood('board_fin_wood', 'oak_veneer_01', 0.4, '#8a5a30', rough=0.3, dirt=0.2, worn=0.2) if wood_fins else plastic('board_fin', '#141416', 0.24, scuff=0.4, dirt=0.3)
    where = [(0.0, 0.17, 1.0)] if fins == 1 else [(0.0, 0.10, 0.82), (-0.150, 0.265, 0.80), (0.150, 0.265, 0.80)]
    for x, y, s in where:
        t = y / L
        z0 = float(rocker(np.array(t))) + float(np.interp(t, ts, h)) * 0.90 - 0.004
        side = [(0.0, 0.0), (0.112, 0.0), (0.088, 0.034), (0.060, 0.070), (0.022, 0.104), (-0.018, 0.122), (-0.030, 0.116), (-0.022, 0.088), (-0.010, 0.050)]
        size_ = s * (1.35 if fins == 1 else 1.0)
        bm = bmesh.new()
        inner = [(p[0] * 0.80 + 0.006, p[1] * 0.94) for p in side]
        rims = [[bm.verts.new(P(dx, py * size_ * 1.0 + y - 0.02, z0 + pz * size_)) for py, pz in ring] for dx, ring in ((0.0045 * size_, inner), (0.0, side), (-0.0045 * size_, inner))]
        n = len(side)
        for a, b in zip(rims, rims[1:]):
            for q in range(n):
                bm.faces.new((a[q], a[(q + 1) % n], b[(q + 1) % n], b[q]))
        bm.faces.new(rims[0][::-1])
        bm.faces.new(rims[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        fin = kit.from_bm('fin', bm, fin_m, angle=50)
        if x:
            place(fin, (0, 0, 0), yaw=-0.0)
            fin.data.transform(Matrix.Translation((x, 0, 0)))
        parts.append(fin)
    plug = rubber('board_plug', '#19191b', 0.6, dirt=0.3)
    parts.append(place(cyl(0.013, 0.004, (0, 0, 0), plug, seg=12, bevel=0.001), (0, 0.075, float(rocker(np.array(0.036))) - float(np.interp(0.036, ts, h)) * 0.985), pitch=-math.pi / 2))
    face = float(rocker(np.array(0.56))) - thick / 2
    blank = dict(center=[0.0, 1.18, round(face - 0.004, 4)], normal=[0, 0, -1], width=0.34, height=0.78)
    return Item(name, parts, sharp=60, density=1.0, **phys(mass, 'box', 'plastic', friction=0.35, restitution=0.2, biomes=HERE, blank=blank))


def zone(g):
    x, _, y = g.xyz(g.loc())
    return x, y


def line(g, v, at, w, soft=0.0012):
    return g.math('ABSOLUTE', v - at).step(w / 2 + soft, w / 2 - soft)


def rail_line(g, inset, w, wide, nose, tail, belly=0.46):
    n = g.new('ShaderNodeFloatCurve')
    x, y = zone(g)
    curve = n.mapping.curves[0]
    ts = np.linspace(0, 1, 24)
    ys = outline(ts, wide, nose, tail, belly) / 0.4
    while len(curve.points) < len(ts):
        curve.points.new(0.5, 0.5)
    for p, t, v in zip(curve.points, ts, ys):
        p.location = (float(t), float(v))
    n.mapping.update()
    g.put(n.inputs['Value'], y / L)
    edge = Sock(g, n.outputs[0]) * 0.4
    d = edge - g.math('ABSOLUTE', x)
    return line(g, d, inset, w), d


def front(g):
    return g.xyz(g.geo('Normal'))[1].step(-0.02, 0.02)


def art_a(g):
    x, y = zone(g)
    ivory, ink = '#efe8d8', '#121214'
    pin, d = rail_line(g, 0.030, 0.0065, 0.53, 0.0, 0.42)
    dip = y.step(0.565, 0.5625)
    c = g.mix(ivory, ink, dip)
    c = g.mix(c, ink, line(g, y, 0.600, 0.010) + line(g, y, 0.628, 0.005))
    c = g.mix(c, ink, pin * y.step(0.60, 0.602))
    c = g.mix(c, ivory, pin * y.step(0.5625, 0.5605))
    return g.mix(c, '#9a7446', line(g, x, 0.0, 0.0032) * y.step(0.60, 0.602) * (1 - y.step(0.72, 0.74) * y.step(1.64, 1.62)))


def art_b(g):
    x, y = zone(g)
    ink, ivory = '#141416', '#ece5d6'
    diag = y - x * 0.72
    k = (line(g, diag, 0.470, 0.090) + line(g, diag, 0.372, 0.034) + line(g, diag, 0.318, 0.014)).clamp()
    k2 = (line(g, diag, 1.840, 0.040) + line(g, diag, 1.790, 0.012)).clamp()
    pin, d = rail_line(g, 0.022, 0.004, 0.52, 0.0, 0.55)
    return g.mix(ink, ivory, (k + k2 + pin * 0.9).clamp())


def art_c(g):
    x, y = zone(g)
    cream, rust, amber, brown = '#eadcc0', '#a8381d', '#cf8328', '#4a2214'
    d = g.math('SQRT', x * x + (y - 0.22) * (y - 0.22))
    c = g.mix(cream, brown, d.step(0.432, 0.4300))
    c = g.mix(c, rust, d.step(0.386, 0.384))
    c = g.mix(c, amber, d.step(0.318, 0.316))
    c = g.mix(c, cream, d.step(0.250, 0.248))
    c = g.mix(c, rust, d.step(0.182, 0.180))
    pin, _ = rail_line(g, 0.020, 0.0045, 0.56, 0.30, 0.55, 0.50)
    return g.mix(c, brown, pin * d.step(0.430, 0.432))


def art_d(g):
    x, y = zone(g)
    sage, deep, sand = '#5f8f8a', '#173f45', '#eadfc6'
    wave = g.math('SINE', x * 15.0 + 0.6) * 0.030
    c = g.mix(sage, deep, (y + wave).step(0.505, 0.5030))
    c = g.mix(c, sand, line(g, y + wave, 0.520, 0.020))
    c = g.mix(c, sand, line(g, y + wave, 0.440, 0.006))
    c = g.mix(c, deep, (y - wave).step(1.800, 1.802))
    c = g.mix(c, sand, line(g, y - wave, 1.785, 0.012))
    pin, _ = rail_line(g, 0.018, 0.0036, 0.54, 0.0, 0.48)
    return g.mix(c, sand, pin)


def art_e(g):
    x, y = zone(g)
    t, r, n, _ = g.tex('oak_veneer_01', 1.0, False, 0)
    base = g.shade('#b98d5b', g.relative(t, 'oak_veneer_01', 1.1))
    strip_ = g.math('FLOOR', x / 0.066 + 0.5)
    vary = g.noise(1.0, 0, 0.5, vector=g.vec(strip_ * 3.7, 0.0, 0.0), seed=3.0)
    c = g.hsv(base, 0.5, 1.0, vary.line(0.3, 0.7, 0.72, 1.18))
    seam = g.math('PINGPONG', x + 0.033 + 6.6, 0.033)
    dark = '#3b2211'
    c = g.mix(c, dark, seam.step(0.0016, 0.0006) * 0.9)
    c = g.mix(c, dark, (line(g, g.math('ABSOLUTE', x), 0.110, 0.020)) * 0.92)
    c = g.mix(c, '#e8d9b8', line(g, x, 0.0, 0.0060))
    pin, d = rail_line(g, 0.012, 0.010, 0.55, 0.34, 0.5, 0.5)
    nose = y.step(1.86, 1.862) * 0.92
    return g.mix(g.mix(c, dark, nose), dark, pin * 0.9)


def boards():
    return [
        surfboard('surfboard_a', art_a, 0.53, 0.0, 0.42),
        surfboard('surfboard_b', art_b, 0.52, 0.0, 0.55, swallow=0.085),
        surfboard('surfboard_c', art_c, 0.56, 0.30, 0.55, belly=0.50, fins=1, mass=4.6),
        surfboard('surfboard_d', art_d, 0.54, 0.0, 0.48),
        surfboard('surfboard_e', art_e, 0.55, 0.34, 0.5, belly=0.50, fins=1, wood_fins=True, mass=6.2)
    ]


run({'praia_boards': (boards, dict(size=1024, over=2))})
