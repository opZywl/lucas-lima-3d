import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['praia']


def teak(name='teak', color='#a4703f', **kw):
    return wood(name, 'oak_veneer_01', 0.85, color, 1.05, **{**dict(vary=0.2, worn=0.55, dirt=0.45, rough=0.6, bump=1.0), **kw})


def beach_umbrella():
    ivory, coral = '#efe6d3', '#bb3a22'
    n, R, top, low = 8, 1.40, 2.36, 1.98

    def canvas(g):
        x, y, z = g.xyz(g.loc())
        ang = g.math('ARCTAN2', y, x) / (2 * math.pi) + 0.5
        t = g.math('PINGPONG', ang * n * 1.0 + 0.25, 0.5)
        c = g.mix(ivory, coral, t.step(0.2485, 0.2515))
        rad = g.math('SQRT', x * x + y * y)
        hem = g.math('ABSOLUTE', rad - R * 0.985).step(0.006, 0.004)
        seam = g.math('PINGPONG', ang * n, 0.5) * 2 * math.pi / n * rad
        return g.shade(c, 1 - (hem * 0.18 + seam.step(0.0075, 0.0055) * 0.22).clamp())

    cloth = fabric('umbrella_cloth', canvas, 'rough_linen', 0.30, rough=0.92, contrast=0.6, dirt=0.25, fade=0.07)
    pole_m = teak('umbrella_pole', '#b98a55')
    rib_m = coated('umbrella_rib', '#e4e1da', 0.35, 0.1, chips=0.25, rust=0.3, dirt=0.3)
    brass = coated('umbrella_brass', '#a98545', 0.32, 0.9, chips=0.1, rust=0, dirt=0.4)
    per = 5
    rings = np.array([0.02, 0.16, 0.36, 0.58, 0.79, 0.94, 1.0])
    pts = np.zeros((n * per, len(rings), 3))
    for i in range(n * per):
        a = 2 * math.pi * i / (n * per)
        s = (i % per) / per
        sag = 4 * s * (1 - s)
        for j, q in enumerate(rings):
            r = R * q * (1 - 0.035 * sag * q)
            y = low + (top - low) * (1 - q ** 1.75) - 0.045 * sag * q ** 1.3
            pts[i, j] = (math.cos(a) * r, y, math.sin(a) * r)
    skirt = np.zeros((n * per, 3, 3))
    for i in range(n * per):
        a = 2 * math.pi * i / (n * per)
        s = (i % per) / per
        sag = 4 * s * (1 - s)
        r0 = R * (1 - 0.035 * sag)
        for j, t in enumerate((0.0, 0.5, 1.0)):
            flare = 0.012 * t * math.sin(a * 13)
            skirt[i, j] = (math.cos(a) * (r0 + 0.004 + flare), low - 0.045 * sag - t * (0.135 + 0.028 * sag), math.sin(a) * (r0 + 0.004 + flare))
    roof = outward(grid(pts, cloth, closed_u=True, angle=80))
    roof = up_facing(roof)
    under = copy(roof, linked=False)
    flip(under)
    each_vertex(under, lambda v: v - np.array([0, 0.004, 0]))
    hem = grid(skirt, cloth, closed_u=True, angle=80)
    hem_in = copy(hem, linked=False)
    flip(hem_in)
    each_vertex(hem_in, lambda v: v * np.array([0.997, 1, 0.997]))
    parts = [roof, under, hem, hem_in]
    parts.append(rod((0, 0.0, 0), (0, top + 0.02, 0), 0.0225, pole_m, 14, bevel=0.003))
    parts.append(lathe([(0.0, 0.13), (0.013, 0.125), (0.026, 0.105), (0.030, 0.085), (0.024, 0.066), (0.012, 0.056), (0.016, 0.046), (0.034, 0.030), (0.040, 0.0), (0.0, -0.002)][::-1], at=(0, top - 0.012, 0), m=brass, seg=16))
    parts.append(lathe([(0.023, 0.0), (0.042, 0.004), (0.046, 0.018), (0.046, 0.050), (0.040, 0.064), (0.023, 0.068)], at=(0, 1.80, 0), m=brass, seg=16))
    parts.append(lathe([(0.0230, 0.0), (0.030, 0.003), (0.030, 0.090), (0.0230, 0.093)], at=(0, 1.02, 0), m=brass, seg=14))
    for i in range(n):
        a = 2 * math.pi * i / n
        path = [(math.cos(a) * R * q, low + (top - low) * (1 - q ** 1.75) - 0.016, math.sin(a) * R * q) for q in (0.02, 0.2, 0.42, 0.64, 0.84, 0.995)]
        parts.append(pipe(path, 0.0062, rib_m, 5, caps=False))
        parts.append(rod((math.cos(a) * 0.042, 1.835, math.sin(a) * 0.042), (math.cos(a) * R * 0.50, low + (top - low) * (1 - 0.5 ** 1.75) - 0.024, math.sin(a) * R * 0.50), 0.0055, rib_m, 5, caps=False))
    return Item('beach_umbrella', parts, sharp=80, density=0.82, **phys(9, 'cylinder', 'soft', dynamic=False, friction=0.7, biomes=HERE, radius=0.03, height=2.45, solids=[dict(shape='cylinder', radius=0.03, height=2.4, center=[0, 1.2, 0]), dict(shape='cylinder', radius=1.36, height=0.42, center=[0, 2.12, 0])]))


def up_facing(o):
    total = sum(p.normal.z * p.area for p in o.data.polygons)
    return flip(o) if total < 0 else o


def beach_chair():
    navy, ivory = '#17334a', '#ece4d2'

    def lines(g):
        v = g.xyz(g.uv(1.0))[1]
        a = g.math('PINGPONG', v + 5.0, 0.050)
        return g.mix(ivory, navy, a.step(0.0245, 0.0255))

    cloth = fabric('chair_cloth', lines, 'rough_linen', 0.22, rough=0.93, contrast=0.8, dirt=0.4, fade=0.09)
    m = teak('chair_teak', '#a87545')
    bolt = coated('chair_bolt', '#8d8a84', 0.4, 0.8, chips=0.2, rust=0.5, dirt=0.4)
    W = 0.58
    parts = []
    back = ((0.26, 0.018, -0.50), (0.26, 0.985, 0.395))
    seat_ = ((0.225, 0.018, 0.47), (0.225, 0.395, -0.535))
    for sx in (-1, 1):
        a, b = back
        parts.append(beam((sx * a[0], a[1], a[2]), (sx * b[0], b[1], b[2]), 0.024, 0.046, m, bevel=0.004))
        a, b = seat_
        parts.append(beam((sx * a[0], a[1], a[2]), (sx * b[0], b[1], b[2]), 0.024, 0.044, m, bevel=0.004))
        parts.append(beam((sx * 0.293, 0.600, 0.075), (sx * 0.293, 0.105, 0.605), 0.020, 0.036, m, bevel=0.003))
    d_back = np.array(back[1]) - np.array(back[0])
    on = lambda t: tuple(np.array(back[0]) + d_back * t)
    for t, w, r in ((0.975, W, 0.0165), (0.075, W - 0.03, 0.014)):
        p = on(t)
        parts.append(rod((-w / 2, p[1], p[2]), (w / 2, p[1], p[2]), r, m, 12, bevel=0.002))
    ds = np.array(seat_[1]) - np.array(seat_[0])
    for t, r in ((0.985, 0.0165), (0.05, 0.014)):
        p = np.array(seat_[0]) + ds * t
        parts.append(rod((-0.245, p[1], p[2]), (0.245, p[1], p[2]), r, m, 12, bevel=0.002))
    parts.append(rod((-0.305, 0.110, 0.598), (0.305, 0.110, 0.598), 0.0125, m, 10, bevel=0.002))
    parts.append(rod((-0.305, 0.590, 0.085), (0.305, 0.590, 0.085), 0.0125, m, 10, bevel=0.002))
    for x, y, z in ((0.247, 0.212, -0.045), (0.281, 0.585, 0.090)):
        for sx in (-1, 1):
            parts.append(rod((sx * (x - 0.030), y, z), (sx * (x + 0.030), y, z), 0.0085, bolt, 8, bevel=0.0015))
    p0, p1 = np.array(on(0.985)), np.array(seat_[0]) + ds * 0.995
    path = [(0, p0[1] + 0.0225, p0[2] + 0.004), (0, p0[1] + 0.012, p0[2] - 0.018), (0, p0[1] - 0.10, p0[2] - 0.115), (0, 0.66, 0.045), (0, 0.44, -0.090), (0, 0.305, -0.215), (0, 0.268, -0.330), (0, 0.312, -0.445), (0, p1[1] + 0.010, p1[2] + 0.020), (0, p1[1] + 0.0225, p1[2] - 0.002)]
    cloth_path = catmull(path, 3)
    parts.append(strip(cloth_path, 0.452, cloth, 0.0035, 6, cup=0.026, ups=np.cross(np.tile([1.0, 0, 0], (len(cloth_path), 1)), np.gradient(np.array(cloth_path), axis=0)) / np.linalg.norm(np.gradient(np.array(cloth_path), axis=0), axis=1)[:, None], ripple=lambda t, v: np.sin(t * 3.1) * 0.0))
    for p in ((0, p0[1], p0[2]), (0, p1[1], p1[2])):
        parts.append(place(rod((-0.226, 0, 0), (0.226, 0, 0), 0.0190, cloth, 12), tuple(p)))
    return Item('beach_chair', parts, sharp=45, density=1.05, **phys(5.5, 'box', 'wood', friction=0.6, restitution=0.1, biomes=['praia'], box=(0.62, 0.98, 1.10)))


def sun_lounger():
    m = teak('lounger_teak', '#a06c3c')
    steel_ = coated('lounger_bolt', '#8d8a84', 0.4, 0.8, chips=0.2, rust=0.4, dirt=0.4)
    tyre = rubber('lounger_tyre', '#1a1a1a')
    ivory, ink = '#eee7d8', '#18181a'

    def lines(g):
        u, v, _ = g.xyz(g.uv(1.0))
        a = g.math('PINGPONG', v + 6.0, 0.055)
        k = a.step(0.0375, 0.0385)
        ends = g.math('ABSOLUTE', u - 0.86)
        return g.mix(ivory, ink, k)

    towel_m = fabric('lounger_towel', lines, 'terry_cloth', 0.16, rough=0.97, contrast=1.0, bump=1.8, dirt=0.3, fade=0.05)
    parts = []
    H, W = 0.32, 0.66
    hinge = 0.16
    ang = math.radians(33)
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.018)
        parts.append(beam((x, H - 0.035, -0.98), (x, H - 0.035, 0.94), 0.030, 0.062, m, bevel=0.004))
        parts.append(plank((0.052, H - 0.062, 0.052), (sx * (W / 2 - 0.046), 0, -0.84), m, bevel=0.004))
        parts.append(plank((0.052, H - 0.150, 0.052), (sx * (W / 2 - 0.046), 0.090, 0.74), m, bevel=0.004))
        wheel = lathe([(0.0, -0.014), (0.022, -0.017), (0.030, -0.010), (0.070, -0.009), (0.078, -0.013), (0.078, 0.013), (0.070, 0.009), (0.030, 0.010), (0.022, 0.017), (0.0, 0.014)], m=m, seg=20)
        tyre_ = lathe([(0.076, -0.015), (0.086, -0.012), (0.090, 0.0), (0.086, 0.012), (0.076, 0.015)], m=tyre, seg=20)
        for o in (wheel, tyre_):
            parts.append(place(o, (sx * (W / 2 + 0.004), 0.090, 0.74), roll=math.pi / 2))
        parts.append(beam((sx * 0.262, H - 0.005, hinge + 0.03), (sx * 0.262, H - 0.005 + math.sin(ang) * 0.76, hinge + math.cos(ang) * 0.76), 0.026, 0.040, m, bevel=0.003))
        parts.append(beam((sx * 0.232, H - 0.045, 0.72), (sx * 0.232, H - 0.02 + math.sin(ang) * 0.50, hinge + math.cos(ang) * 0.50), 0.020, 0.028, m, bevel=0.003))
    parts.append(rod((-W / 2, 0.090, 0.74), (W / 2, 0.090, 0.74), 0.0105, steel_, 8))
    parts.append(beam((-(W / 2 - 0.03), H - 0.035, -0.965), (W / 2 - 0.03, H - 0.035, -0.965), 0.030, 0.055, m, bevel=0.004))
    parts.append(beam((-(W / 2 - 0.03), H - 0.035, 0.925), (W / 2 - 0.03, H - 0.035, 0.925), 0.030, 0.055, m, bevel=0.004))
    for i in range(13):
        z = -0.955 + i * (hinge + 0.945) / 13 + 0.036
        parts.append(plank((W - 0.002, 0.016, 0.062), (0, H - 0.004, z), m, bevel=0.0035))
    for i in range(9):
        s = 0.048 + i * 0.0855
        o = plank((W - 0.034, 0.016, 0.062), (0, 0, 0), m, bevel=0.0035)
        parts.append(place(o, (0, H + 0.012 + math.sin(ang) * s, hinge + math.cos(ang) * s), pitch=-ang))
    line = [(-0.985, -0.235), (-0.978, -0.10), (-0.972, 0.012)]
    prof = []
    top = H + 0.014
    prof += [(top - 0.19, -0.995), (top - 0.08, -0.992), (top - 0.012, -0.982), (top + 0.008, -0.955), (top + 0.007, -0.80), (top + 0.009, -0.58), (top + 0.007, -0.34), (top + 0.008, -0.10), (top + 0.010, 0.08)]
    for s in (0.06, 0.18, 0.32, 0.46, 0.60, 0.72, 0.785):
        prof.append((top + 0.018 + math.sin(ang) * s + 0.008, hinge + math.cos(ang) * s))
    s = 0.800
    prof += [(top + 0.012 + math.sin(ang) * s, hinge + math.cos(ang) * s + 0.018), (top - 0.06 + math.sin(ang) * s, hinge + math.cos(ang) * s + 0.030), (top - 0.17 + math.sin(ang) * s, hinge + math.cos(ang) * s + 0.026)]
    path = catmull([(0, y, z) for y, z in prof], 2)
    n = len(path)
    rng = np.random.default_rng(4)
    ph = rng.uniform(0, 6, 5)

    def ripple(t, v):
        return 0.0045 * np.sin(t * 34 + v * 1.6 + ph[0]) * np.sin(v * 3 + ph[1] + t * 5) + 0.006 * np.sin(t * 13 + v * 2.4 + ph[2]) ** 2 * (0.4 + abs(v) * 0.6)

    tan = np.gradient(np.array(path), axis=0)
    ups = np.cross(np.tile([1.0, 0, 0], (n, 1)), tan)
    ups /= np.linalg.norm(ups, axis=1, keepdims=True)
    parts.append(strip(path, 0.575, towel_m, 0.006, 8, ups=ups, ripple=ripple))
    pillow_m = fabric('lounger_pillow', ivory, 'terry_cloth', 0.16, rough=0.97, bump=1.6, dirt=0.35)
    roll_ = pipe([(-0.215, 0, 0), (-0.195, 0, 0), (-0.10, 0, 0), (0.0, 0.002, 0), (0.10, 0, 0), (0.195, 0, 0), (0.215, 0, 0)], 0.055, pillow_m, 12, radii=[0.030, 0.052, 0.058, 0.057, 0.058, 0.052, 0.030])
    parts.append(place(roll_, (0.0, top + 0.072 + math.sin(ang) * 0.66, hinge + math.cos(ang) * 0.66 - 0.034)))
    return Item('sun_lounger', parts, sharp=45, density=0.95, **phys(17, 'box', 'wood', friction=0.6, restitution=0.06, biomes=['praia'], box=(0.70, 0.42, 1.95)))


def arrow_plate(w, h, t, m, tip=0.10, notch=0.05, both=False):
    pts = [(-w / 2, -h / 2), (w / 2 - tip, -h / 2), (w / 2, 0), (w / 2 - tip, h / 2), (-w / 2, h / 2), (-w / 2 + notch, 0)]
    bm = bmesh.new()
    front = [bm.verts.new((x, -t / 2 * -1, y)) for x, y in pts]
    back = [bm.verts.new((x, t / 2 * -1, y)) for x, y in pts]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    k = len(pts)
    for i in range(k):
        bm.faces.new((front[i], back[i], back[(i + 1) % k], front[(i + 1) % k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    kit._bevel(bm, 0.005, 1, 30)
    o = kit.from_bm('arrow', bm, m)
    return grain(o, 0)


def signpost():
    post_m = wood('sign_post', 'rough_wood', 0.8, '#8c6f4e', 1.1, worn=0.4, dirt=0.6, rough=0.85, bump=1.6, low=0.25)
    tones = [('sign_ivory', '#e7dcc4'), ('sign_coral', '#b13a23'), ('sign_sea', '#1d5670'), ('sign_sun', '#d39a2e')]
    nail = coated('sign_nail', '#6b655c', 0.5, 0.8, chips=0.2, rust=0.8, dirt=0.4)
    parts = [rod((0, -0.10, 0), (0.004, 2.55, 0.004), 0.048, post_m, 14, r2=0.040, bevel=0.006)]
    line_ = rope('sign_rope', '#b79a6b', 3, 0.024, 0.008)
    for y in (0.46, 0.476, 0.492):
        parts.append(pipe([(math.cos(a) * 0.053, y + 0.008 * a / 6.28, math.sin(a) * 0.053) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 0.0085, line_, 6, closed=True))
    blanks = []
    for i, (y, yaw, w, h) in enumerate(((2.28, 0.30, 0.98, 0.205), (2.00, math.pi - 0.42, 0.90, 0.195), (1.735, -0.16, 0.84, 0.190), (1.475, math.pi + 0.24, 0.94, 0.195))):
        name, tone = tones[i]
        m = painted(name, tone, 'weathered_planks', 0.55, rough=0.62, chips=0.62, dirt=0.45, bump=1.4, under_color='#9c7d57')
        o = arrow_plate(w, h, 0.024, m, tip=0.115, notch=0.045)
        flipx = math.cos(yaw) < 0
        shift = 0.20
        lean = (0.035, -0.045, 0.02, -0.03)[i]
        local = Matrix.Translation(P(shift, 0, -0.058))
        base = Matrix.Translation(P(0, y, 0)) @ Matrix.Rotation(yaw if not flipx else yaw - math.pi, 4, 'Z')
        if flipx:
            o.data.transform(Matrix.Rotation(math.pi, 4, 'Y'))
            local = Matrix.Translation(P(-shift, 0, -0.058))
        tilt = Matrix.Rotation(lean, 4, 'Y')
        o.matrix_world = base @ local @ tilt
        freeze(o)
        parts.append(o)
        c = base @ local @ Vector(P((0.028 if flipx else -0.028) * 1.0, 0, -0.0125))
        nrm = (base.to_3x3() @ Vector(P(0, 0, -1))).normalized()
        yaw_text = yaw if not flipx else yaw - math.pi
        blanks.append(dict(center=[round(c.x, 4), round(c.z, 4), round(-c.y, 4)], normal=[round(nrm.x, 4), round(nrm.z, 4), round(-nrm.y, 4)], width=round(w - 0.24, 3), height=round(h - 0.05, 3), roll=round((-lean if not flipx else -lean), 3), points='left' if flipx else 'right'))
        for q in (-0.030, 0.030):
            s = screw((0, 0, 0), nail, 0.0085, 'y', 0.004)
            s.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
            s.matrix_world = base @ Matrix.Translation(P(0, q, -0.0715))
            freeze(s)
            parts.append(s)
    return Item('signpost', parts, sharp=40, density=1.05, **phys(28, 'cylinder', 'wood', dynamic=False, friction=0.7, biomes=['praia', 'serra'], radius=0.06, height=2.55, blank=blanks[0], blanks=blanks))


def shade_():
    return [beach_umbrella(), beach_chair(), sun_lounger(), signpost()]


run({'praia_shade': (shade_, dict(size=1024, over=2))})
